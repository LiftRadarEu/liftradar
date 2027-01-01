"""Make extra_railways.geojson: the railways in resorts' lists of lifts that OpenSkiData leaves out.

    uv run --no-project --with mapbox-vector-tile --with pillow python3 ski-tiles/extra_railways.py

OpenSkiData only has a railway that OpenStreetMap puts in a ski area's relation: not the Gornergrat Bahn, say. This takes the
tracks between the stations below from OpenStreetMap's data in OpenFreeMap's tiles (the base map's) and their heights
from Mapterhorn, as OpenSkiData does, and writes each section as a lift in OpenSkiData's form, which ski_tiles.py adds to
its lifts. Run it by hand when a line is added or a track changes, and commit the file: the weekly build doesn't need
either site. A section OpenSkiData gets by itself is to be taken out here (ski_tiles.py says so).
"""

from __future__ import annotations

import heapq
import io
import itertools
import json
import math
import urllib.request
from collections import Counter, defaultdict
from pathlib import Path

import mapbox_vector_tile
from lift_links import metres
from PIL import Image

OUT = Path(__file__).with_name("extra_railways.geojson")
OPENFREEMAP = "https://tiles.openfreemap.org/planet"
MAPTERHORN = "https://tiles.mapterhorn.com/{z}/{x}/{y}.webp"
TRACK_ZOOM, HEIGHT_ZOOM = 14, 12
STEP_M = 5
JOIN_M = 10  # a track's pieces, cut at the tiles' edges or joined by OpenFreeMap, meet within this
STATION_M = 150
SIDING = 4  # a siding is this much longer than it is, so the way goes along the main track
SIMPLE_M = 1.5

# resort -> the sections, named as in its list of lifts, and the stations each goes between, the lower first ([lon, lat]).
GORNERGRAT = {
    "Zermatt": [7.748623, 46.023936],
    "Riffelalp": [7.75396, 46.004806],
    "Riffelberg": [7.755082, 45.992944],
    "Rotenboden": [7.765236, 45.984513],
    "Gornergrat": [7.782188, 45.983242],
}
SECTIONS = {
    "ch/zermatt": [(f"{a} - {b}", GORNERGRAT[a], GORNERGRAT[b]) for a, b in itertools.pairwise(GORNERGRAT)],
    "ch/villars": [
        ("BVB Villars - Col de Soud", [7.056259, 46.295902], [7.069573, 46.30489]),
        ("BVB Col de Soud - Bretaye", [7.069573, 46.30489], [7.073168, 46.321886]),
    ],
    "fr/chamonix": [("Train Montenvers Mer de Glace", [6.875333, 45.922632], [6.917417, 45.931729])],
    "at/serfaus-fiss-ladis": [("U-Bahn Serfaus", [10.613785, 47.03831], [10.597719, 47.040654])],
}


def get(url: str) -> bytes:
    request = urllib.request.Request(url, headers={"User-Agent": "liftradar-ski-tiles"})
    with urllib.request.urlopen(request, timeout=30) as response:
        return response.read()


def place(lon: float, lat: float, zoom: int) -> tuple[float, float]:
    """Where a point is among a zoom's tiles."""
    return (lon + 180) / 360 * 2**zoom, (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * 2**zoom


def tracks(template: str, stations: list[list]) -> list[dict]:
    """The railway tracks of the tiles around the stations: {way, slow, tunnel, c}."""
    spots = [place(*s, TRACK_ZOOM) for s in stations]
    (x0, x1), (y0, y1) = ((int(min(v) - 0.3), int(max(v) + 0.3)) for v in zip(*spots, strict=True))
    found = []
    for x, y in itertools.product(range(x0, x1 + 1), range(y0, y1 + 1)):
        url = template.replace("{z}", str(TRACK_ZOOM)).replace("{x}", str(x)).replace("{y}", str(y))
        layer = mapbox_vector_tile.decode(get(url), default_options={"y_coord_down": True}).get("transportation")
        for f in layer["features"] if layer else []:
            p, g = f["properties"], f["geometry"]
            if p.get("class") not in ("rail", "transit"):
                continue
            # Planetiler's ids: ten times OpenStreetMap's, and 2 for a way. None for ways it joined.
            way, kind = divmod(f.get("id") or 0, 10)
            for line in [g["coordinates"]] if g["type"] == "LineString" else g["coordinates"]:
                coords = []
                for px, py in line:
                    n = math.pi * (1 - 2 * (y + py / layer["extent"]) / 2**TRACK_ZOOM)
                    lat = math.degrees(math.atan(math.sinh(n)))
                    coords.append([(x + px / layer["extent"]) / 2**TRACK_ZOOM * 360 - 180, lat])
                tunnel = p.get("brunnel") == "tunnel"
                found.append({"way": way if kind == 2 else None, "slow": "service" in p, "tunnel": tunnel, "c": coords})
    return found


def way_between(lines: list[dict], start: list, end: list) -> list[tuple[list, dict]]:
    """The shortest way along the tracks between two stations: its points, each with its track."""
    points, near = [], defaultdict(list)
    for line in lines:
        previous = None
        for a, b in itertools.pairwise(line["c"]):
            n = max(1, math.ceil(metres(a, b) / STEP_M))
            for i in range(n + 1):
                points.append(([a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n], line, previous))
                previous = len(points) - 1
    k = math.cos(math.radians(start[1]))

    def cell(p):
        return int(p[0] * k * 111_320 // JOIN_M), int(p[1] * 111_320 // JOIN_M)

    edges = defaultdict(list)
    for i, (p, line, previous) in enumerate(points):
        if previous is not None:
            m = metres(p, points[previous][0]) * (SIDING if line["slow"] else 1)
            edges[i].append((previous, m))
            edges[previous].append((i, m))
        x, y = cell(p)
        for dx, dy in itertools.product((-1, 0, 1), repeat=2):
            for j in near[x + dx, y + dy]:
                if (m := metres(p, points[j][0])) <= JOIN_M:
                    edges[i].append((j, m + 1))
                    edges[j].append((i, m + 1))
        near[x, y].append(i)
    first, last = (min(range(len(points)), key=lambda i: metres(points[i][0], s)) for s in (start, end))
    for i, s in ((first, start), (last, end)):
        if metres(points[i][0], s) > STATION_M:
            raise SystemExit(f"no track at the station {s}")
    far, back, todo = {first: 0.0}, {}, [(0.0, first)]
    while todo:
        m, i = heapq.heappop(todo)
        if i == last:
            break
        if m > far[i]:
            continue
        for j, step in edges[i]:
            if m + step < far.get(j, math.inf):
                far[j], back[j] = m + step, i
                heapq.heappush(todo, (m + step, j))
    if last not in far:
        raise SystemExit(f"the track between {start} and {end} has a gap")
    way = [last]
    while way[-1] != first:
        way.append(back[way[-1]])
    return [points[i][:2] for i in reversed(way)]


def simple(points: list) -> list[int]:
    """The indexes Douglas–Peucker keeps."""
    k = math.cos(math.radians(points[0][1])) * 111_320
    xy = [(p[0] * k, p[1] * 111_320) for p in points]
    keep, todo = {0, len(xy) - 1}, [(0, len(xy) - 1)]
    while todo:
        i, j = todo.pop()
        (ax, ay), (bx, by) = xy[i], xy[j]
        length = math.hypot(bx - ax, by - ay) or 1
        off = [(abs((bx - ax) * (ay - y) - (ax - x) * (by - ay)) / length, m) for m, (x, y) in enumerate(xy[i:j], i)]
        best, m = max(off, default=(0, 0))
        if best > SIMPLE_M:
            keep.add(m)
            todo += [(i, m), (m, j)]
    return sorted(keep)


class Heights:
    def __init__(self):
        self.tiles = {}

    def at(self, lon: float, lat: float) -> float:
        x, y = place(lon, lat, HEIGHT_ZOOM)
        key = int(x), int(y)
        if key not in self.tiles:
            url = MAPTERHORN.format(z=HEIGHT_ZOOM, x=key[0], y=key[1])
            self.tiles[key] = Image.open(io.BytesIO(get(url))).convert("RGB")
        image = self.tiles[key]
        px, py = (x - key[0]) * image.width - 0.5, (y - key[1]) * image.height - 0.5
        x0, y0 = (min(max(int(v), 0), image.width - 2) for v in (px, py))
        total = 0.0
        for dx, dy in itertools.product((0, 1), repeat=2):
            r, g, b = image.getpixel((x0 + dx, y0 + dy))
            weight = abs(1 - dx - (px - x0)) * abs(1 - dy - (py - y0))
            total += weight * (r * 256 + g + b / 256 - 32768)
        return total


def main() -> None:
    template = json.loads(get(OPENFREEMAP))["tiles"][0]
    heights, features = Heights(), []
    for resort, sections in SECTIONS.items():
        lines = tracks(template, [s for _, *ends in sections for s in ends])
        taken: set[int] = set()
        for name, start, end in sections:
            way = way_between(lines, start, end)
            kept = [way[i] for i in simple([p for p, _ in way])]
            coords = [[round(p[0], 6), round(p[1], 6), heights.at(*p)] for p, _ in kept]
            # In a tunnel the land's height isn't the track's: a straight slope from one portal to the other.
            inside = [line["tunnel"] for _, line in kept]
            for tunnel, run in itertools.groupby(range(len(kept)), key=lambda i: inside[i]):
                run = list(run)
                a, b = max(run[0] - 1, 0), min(run[-1] + 1, len(kept) - 1)
                if tunnel:
                    at = [0.0, *itertools.accumulate(metres(p, q) for p, q in itertools.pairwise(coords[a : b + 1]))]
                    for i in range(a, b + 1):
                        coords[i][2] = coords[a][2] + (coords[b][2] - coords[a][2]) * at[i - a] / (at[-1] or 1)
            for c in coords:
                c[2] = round(c[2], 1)
            # The ways it's on, the one most of it is first: a lift's id, so not one that another section has.
            ways = [w for w, _ in Counter(line["way"] for _, line in way if line["way"]).most_common()]
            ways = [w for w in ways if w not in taken]
            taken.update(ways)
            properties = {
                "type": "lift",
                "liftType": "railway",
                "name": name,
                "status": "operating",
                "resort": resort,
                "skiAreas": [],
                "sources": [{"type": "openstreetmap", "id": f"way/{w}"} for w in ways],
            }
            if all(inside):
                properties["tunnel"] = True
            geometry = {"type": "LineString", "coordinates": coords}
            features.append({"type": "Feature", "properties": properties, "geometry": geometry})
            length = sum(metres(p, q) for p, q in itertools.pairwise(coords))
            print(f"{resort} {name}: {length:.0f} m, {coords[0][2]:.0f} to {coords[-1][2]:.0f} m, {len(coords)} points")
    body = ",\n".join(json.dumps(f, ensure_ascii=False, separators=(",", ":")) for f in features)
    OUT.write_text(f'{{"type":"FeatureCollection","features":[\n{body}\n]}}\n', encoding="utf-8")


if __name__ == "__main__":
    main()
