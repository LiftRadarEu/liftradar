"""Which lifts people ride both ways, for the map's arrows (`two_way` in the tiles; DEVELOPMENT.md "Ski tiles").

A lift with no piste from its top to its bottom has to carry people down too: a link between two mountains (KitzSki's
3S-Bahn, Saalbach's Reckmoos Nord I) or one up from a village without a run back to it. So has a nearly level one,
whose ends are often joined by a roundabout way (the Auenfeldjet between Warth and Lech). OpenStreetMap's `oneway` is
no help alone: it says "no" of half the gondolas, as they'd take one down, and nothing of the Vanoise Express.

A train always runs both ways. Otherwise only lifts with cabins, unless OpenStreetMap says one way; a chairlift only
when it says both. ski_overrides.json's "two_way" has the ones this gets wrong.
"""

from __future__ import annotations

import json
import math
from collections import defaultdict, deque
from itertools import pairwise
from pathlib import Path

from lift_links import line_metres, meet

OVERRIDES = Path(__file__).with_name("ski_overrides.json")
CABINS = {"gondola", "cable_car", "funicular", "mixed_lift"}
RAILS = {"funicular", "railway"}  # OpenStreetMap has them in pieces
MIN_M = 200  # a shorter one is a village's or a hotel's
LEVEL = 0.05  # height over length
STATION_M = 200  # a piste starts or ends at a station within this: in a village often some way from it
JOIN_M = 30  # and goes over into another within this
STEP_M = 25  # a piste as points this far apart
DROP_M = 8  # a piste drawn up by more than this is skied the other way, and one that drops less is skied both ways
REGION = 0.25  # degrees: the lifts of a square this big are looked at together,
MARGIN = 0.12  # with the pistes up to this far around it
M_PER_DEG = 111_320


class Pistes:
    """The pistes of a region as points, and from which one can ski to which."""

    def __init__(self, runs: list[tuple[list, bool]], lat: float):
        self.k = M_PER_DEG * math.cos(math.radians(lat))
        self.points: list[tuple[float, float]] = []
        self.next: list[list[int]] = []
        self.grid: dict[tuple[int, int], list[int]] = defaultdict(list)
        for coords, area in runs:
            self.add(coords, area)

    def xy(self, c) -> tuple[float, float]:
        return c[0] * self.k, c[1] * M_PER_DEG

    def add(self, coords: list, area: bool) -> None:
        drop = 0
        if not area and len(coords[0]) > 2 and len(coords[-1]) > 2:
            drop = (coords[0][2] or 0) - (coords[-1][2] or 0)
        if drop < -DROP_M:
            coords = coords[::-1]
        line = [self.xy(c) for c in coords]
        points = line[:1]
        for a, b in pairwise(line):
            n = max(1, math.ceil(math.dist(a, b) / STEP_M))
            points += [(a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n) for i in range(1, n + 1)]
        first = len(self.points)
        both = area or abs(drop) < DROP_M
        for i, p in enumerate(points, first):
            self.points.append(p)
            self.next.append([i + 1] if i + 1 < first + len(points) else [])
            if both and i > first:
                self.next[i].append(i - 1)
            self.grid[int(p[0] // JOIN_M), int(p[1] // JOIN_M)].append(i)
        if area:  # across it from any point of its edge to any other
            self.next[first] += range(first + 1, first + len(points))
            for i in range(first + 1, first + len(points)):
                self.next[i].append(first)

    def near(self, p: tuple[float, float], m: float) -> list[int]:
        x, y, r = int(p[0] // JOIN_M), int(p[1] // JOIN_M), math.ceil(m / JOIN_M)
        cells = (self.grid.get((i, j), ()) for i in range(x - r, x + r + 1) for j in range(y - r, y + r + 1))
        return [i for cell in cells for i in cell if math.dist(p, self.points[i]) <= m]

    def down(self, top, bottom) -> bool:
        """Whether one can ski from one station to the other, without a lift."""
        goal = set(self.near(self.xy(bottom), STATION_M))
        todo = deque(self.near(self.xy(top), STATION_M)) if goal else deque()
        seen = set(todo)
        while todo:
            i = todo.popleft()
            if i in goal:
                return True
            for j in (*self.next[i], *self.near(self.points[i], JOIN_M)):
                if j not in seen:
                    seen.add(j)
                    todo.append(j)
        return False


def whole(lifts: list[dict]) -> list[list[dict]]:
    """The lifts, a railway's or funicular's pieces together: those of one name that meet."""
    groups, rails = [], defaultdict(list)
    for lift in lifts:
        if lift.get("type") in RAILS:
            rails[lift["type"], lift.get("name"), lift.get("ref"), lift.get("lr")].append(lift)
        else:
            groups.append([lift])
    for left in rails.values():
        while left:
            group = [left.pop()]
            for f in group:  # grows
                group += [g for g in left if meet(f["c"], g["c"])]
                left[:] = [g for g in left if not any(g is h for h in group)]
            groups.append(group)
    return groups


def mark(lifts: list[dict], runs: list[dict], oneway: dict[int, bool | None], full: dict[int, list]) -> int:
    """Set `two_way` on the lifts (tile dicts, each once) people ride both ways; returns how many. `oneway`: id() of a
    lift -> what OpenStreetMap says; `full`: id() of a run -> its line with its heights, where there is one."""
    overrides = json.loads(OVERRIDES.read_text(encoding="utf-8")).get("two_way", {})
    regions = defaultdict(list)
    count = 0

    def set_both(group: list[dict]) -> None:
        nonlocal count
        count += len(group)
        for f in group:
            f["two_way"] = True

    for group in whole([f for f in lifts if f.get("lr") and f.get("status", "operating") == "operating"]):
        ways = {f.get("osm") for f in group}
        if ways & overrides.get("no", {}).keys():
            continue
        if group[0].get("type") == "railway" or ways & overrides.get("yes", {}).keys():
            set_both(group)
            continue
        said = {oneway.get(id(f)) for f in group}
        kind = group[0].get("type")
        fits = True not in said if kind in CABINS else kind == "chair_lift" and said == {False}
        ends = [c for f in group for c in (f["c"][0], f["c"][-1])]
        length = sum(line_metres(f["c"]) for f in group)
        if not fits or length < MIN_M or any(len(c) < 3 for c in ends):
            continue
        bottom, top = min(ends, key=lambda c: c[2]), max(ends, key=lambda c: c[2])
        if (top[2] - bottom[2]) / length < LEVEL:
            set_both(group)
        else:
            regions[int(top[0] // REGION), int(top[1] // REGION)].append((group, top, bottom))

    squares = defaultdict(list)  # the pistes by the squares they touch, margin included
    for run in runs:
        uses = run.get("uses") or ["downhill"]
        if "downhill" not in uses and "connection" not in uses:
            continue
        line = full.get(id(run)) or run.get("c")
        coords = line or run["poly"][0]
        lons, lats = [c[0] for c in coords], [c[1] for c in coords]
        for x in range(int((min(lons) - MARGIN) // REGION), int((max(lons) + MARGIN) // REGION) + 1):
            for y in range(int((min(lats) - MARGIN) // REGION), int((max(lats) + MARGIN) // REGION) + 1):
                if (x, y) in regions:
                    squares[x, y].append((coords, line is None))
    for (x, y), found in regions.items():
        pistes = Pistes(squares[x, y], (y + 0.5) * REGION)
        for group, top, bottom in found:
            if not pistes.down(top, bottom):
                set_both(group)
    return count
