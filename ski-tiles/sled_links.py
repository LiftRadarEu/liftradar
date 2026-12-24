"""Link the ski tiles' sledge runs to the experimental `sled_runs` of the resorts' files, so the map can say whether
they are open. Each linked run gets `sled`, "<country>/<id>/<the run's name there>": they have no id.

OpenSkiData has the sledge runs among its runs (`uses` has "sled"), often in pieces, some without a name. A resort's
run is looked for among those given to the resort (`lr`), and those no resort has within NEAR_M of one of its lifts'
stations:

- by name, without the words for a sledge run in the Alps' languages (`words`): the same words, or most of the shorter
  name's, at least one of them not the resort's own name, as every run of a village may carry that. Two different numbers never match, nor lengths far apart.
- a resort with one run, on its list and on the map: that one, unless their names or lengths say otherwise.

A run takes every piece with the matched name, then the pieces without a name or number that touch them. What isn't
clear stays unlinked: a missing status is better than another run's.

ski_tiles.py calls `link` while it builds the tiles, after lift_links.py's. It returns the runs' lengths on the map,
for lengths.json, which liftradar-fetcher reads as `map_length_m`.
"""

import json
import math
import re
from collections import defaultdict
from difflib import SequenceMatcher
from pathlib import Path

from lift_links import TOUCH_M, fold, leading_number, line_metres, metres, osm_refs

NEAR_M = 1500  # a run without a resort starts or ends this close to one of the resort's lift stations
ENOUGH = 0.6  # of the shorter name's words
CLOSE = 0.75  # and of its words when both names have others too
SAME_LENGTH = (0.6, 1.6)  # the map's length to the resort's, for a run matched as the only one
OTHER_LENGTH = (0.2, 2.1)  # beyond these it's another run, whatever its name (pieces may be missing on the map)
FREE = 0.7  # of a name's length on the map, not taken by a run that fits better (two may share a stretch)
MIN_PIECE_M = 100  # a length below this is a stray piece of the run, not its length

# The words for a sledge run, also at the end of a compound ("Hexenrodelbahn").
SLED = (
    r"(?:natur|winter|nacht|sport|familien|kinder|ersatz)*(?:rodel|schlitten|schlittel)"
    r"(?:bahn|bahnen|weg|piste|strecke|abfahrt|hang|spass|wiese)?|rodeln|schlitteln|toboggan(?:ing)?|"
    r"sled(?:ge|ging|ding)?|luge|luges|slitt(?:e|a|ino|ini|ovia)|pista|piste|pistes"
)
COMPOUND = re.compile(rf"(?:{SLED})\b")
GENERIC = {
    "abends", "abschnitt", "auf", "aus", "bahn", "beleuchtet", "beleuchtete", "bergstation", "bis", "by",
    "dal", "das", "de", "del", "della", "der", "des", "di", "die", "du", "ein", "eine", "espace", "familien", "for",
    "from", "für", "fur", "gondelbahn", "inkl", "km", "la", "le", "les", "lift", "mit", "mittelstation", "nach", "nacht",
    "night", "nocturne", "ohne", "per", "run", "runs", "schneeschuhweg", "skiweg", "sesselbahn", "sul", "talabfahrt",
    "talstation", "the", "to", "track", "uhr", "und", "vom", "von", "weg", "winter", "winterwanderweg", "zone", "zum",
    "zur", "berg", "tal", "mitte", "station", "route", "natur", "sport", "kinder", "enfants", "front", "neige", "parc",
    "area", "snow", "park", "col", "alm", "alp", "alpe",
}  # fmt: skip


def words(name: str | None) -> set[str]:
    """The words that tell a run from another, without accents."""
    text = COMPOUND.sub(" ", fold(name))
    return {w for w in re.findall(r"[a-z]{3,}", text) if w not in GENERIC}


def alike(a: str, b: str) -> bool:
    short, long_ = sorted((a, b), key=len)
    return a == b or (len(short) >= 5 and (long_.startswith(short) or SequenceMatcher(None, a, b).ratio() >= 0.85))


def name_fit(item: str, theirs: str, place: set[str]) -> float:
    """How much of the shorter name the two share, 0 to 1. 0 when all they share is the resort's name (`place`),
    unless the names are the same."""
    mine, other = words(item), words(theirs)
    if not mine or not other:
        return 0.0
    shared = {w for w in mine if any(alike(w, o) for o in other)}
    if mine != other and all(any(alike(w, p) for p in place) for w in shared):
        return 0.0
    fit = len(shared) / min(len(mine), len(other))
    # Each with a word of its own: two runs from one place ("Maria Waldrast - Matrei" and "... - Mieders").
    return fit if fit == 1 or fit >= CLOSE else 0.0


def numbers(feature: dict) -> set[str]:
    refs = {r for r in osm_refs(feature) if r[0].isdigit()}
    return refs or {n for n in [leading_number(feature.get("name"))] if n}


def parts(feature: dict) -> list[str]:
    """OpenSkiData joins the names of a line's routes with commas: each by itself, without a
    cross-country trail's."""
    return [p.strip() for p in (feature.get("name") or "").split(",") if p.strip() and "loipe" not in p.lower()]


def length(lines: list[dict]) -> float:
    return sum(line_metres(f["c"]) for f in lines)


def within(value: float, item: dict, limits: tuple[float, float]) -> bool:
    stated = item.get("length_m")
    return not stated or limits[0] <= value / stated <= limits[1]


def own_pieces(group: list[dict], item: dict) -> list[dict]:
    """The pieces of a name without those it shares with another route ("Hexenritt, Mondrodelbahn"), when that's
    nearer the resort's length: OpenSkiData draws a stretch of two runs over each run's own line."""
    alone = [f for f in group if len(parts(f)) < 2]
    if not (stated := item.get("length_m")) or not alone:
        return group
    off = lambda lines: abs(math.log(max(length(lines), 1) / stated))
    return alone if off(alone) < off(group) else group


def candidates(items: list[dict], lines: list[dict], place: set[str]) -> list[tuple[float, int, list[dict]]]:
    """(score, the item's index, its lines) of every pair that fits by name or number."""
    named = defaultdict(list)  # (number, name) -> the pieces
    for f in lines:
        for number in numbers(f) or {""}:
            for part in parts(f) or [""]:
                if number or part:
                    named[(number, part)].append(f)
    found = []
    for i, item in enumerate(items):
        mine = leading_number(item["name"]) or ""
        for (number, part), pieces in named.items():
            group = own_pieces(pieces, item)
            if mine and number and mine != number:
                continue
            fit = name_fit(item["name"], part, place)
            same_number = bool(mine) and mine == number
            # The same number is enough when the names don't say otherwise.
            if same_number and not fit:
                a, b = words(item["name"]), words(part)
                fit = 0.5 if not a or not b or any(alike(w, o) for w in a for o in b) else 0.0
            score = fit + (0.5 if same_number else 0)
            if fit and score >= ENOUGH and within(length(group), item, OTHER_LENGTH):
                closer = 0.1 if item.get("length_m") and within(length(group), item, SAME_LENGTH) else 0
                found.append((score + closer, i, group))
    return found


def the_only_run(items: list[dict], lines: list[dict]) -> list[dict] | None:
    """The map's lines when the resort has one run on both, and nothing in their names or lengths against it."""
    if len(items) != 1 or not lines or not within(length(lines), items[0], SAME_LENGTH):
        return None
    named = [set(parts(f)) for f in lines if f.get("name")]
    if named and not set.intersection(*named):
        return None  # several runs
    if not connected(lines):
        return None
    theirs = set().union(*(words(f.get("name")) for f in lines))
    mine = words(items[0]["name"])
    # Two names with nothing in common are two runs, unless the resort gives the very length.
    if mine and theirs and not any(alike(a, b) for a in mine for b in theirs):
        return None
    return lines


def touch(a: dict, b: dict) -> bool:
    ends = lambda f: (f["c"][0], f["c"][-1])
    return any(metres(p, q) < TOUCH_M for p in ends(a) for q in b["c"]) or any(
        metres(p, q) < TOUCH_M for p in ends(b) for q in a["c"]
    )


def grown(start: list[dict], free: list[dict]) -> list[dict]:
    """The lines, and those of `free` that touch them or one another."""
    out, left = list(start), [f for f in free if not any(f is s for s in start)]
    while more := [f for f in left if any(touch(f, g) for g in out)]:
        out += more
        left = [f for f in left if not any(f is m for m in more)]
    return out


def connected(lines: list[dict]) -> bool:
    return len(grown(lines[:1], lines[1:])) == len(lines)


def near_stations(lines: list[dict], stations: list[list]) -> list[dict]:
    pad = NEAR_M / 60_000  # degrees: more than enough in both directions up to 57° N, as a first cut
    west, east = min(p[0] for p in stations) - pad, max(p[0] for p in stations) + pad
    south, north = min(p[1] for p in stations) - pad, max(p[1] for p in stations) + pad
    return [
        f
        for f in lines
        if any(
            west < e[0] < east and south < e[1] < north and any(metres(e, s) < NEAR_M for s in stations)
            for e in (f["c"][0], f["c"][-1])
        )
    ]


def load(folder: Path) -> dict[str, tuple[str, list[dict]]]:
    """{"<country>/<id>": (the resort's names, its sledge runs)} of the resorts' files with any."""
    out = {}
    for path in sorted(Path(folder).glob("*/*.json")):
        if path.name.count(".") > 1:  # .details.json, .lifts.json
            continue
        resort = json.loads(path.read_text(encoding="utf-8"))
        if resort.get("sled_runs"):
            names = " ".join([resort["name"], *(resort.get("aliases") or [])])
            out[f"{resort['country']}/{resort['id']}"] = (names, resort["sled_runs"])
    return out


def link(folder: Path, lifts: list[dict], runs: list[dict], measured: dict[int, float] | None = None) -> dict:
    """Set `sled` on the runs that are a resort's sledge run. Returns {"<country>/<id>": {the run's name: metres on the
    map, rounded to 10}}, None for a stray
    piece or pieces apart. `measured`: as in lift_links.lengths."""
    measured = measured or {}
    sled = [f for f in runs if "sled" in (f.get("uses") or []) and f.get("c")]
    own, stations = defaultdict(list), defaultdict(list)
    for f in sled:
        own[f.get("lr")].append(f)
    for lift in lifts:
        if lift.get("lr") and lift.get("c"):
            stations[lift["lr"]] += [lift["c"][0], lift["c"][-1]]
    out: dict[str, dict[str, int | None]] = {}
    for key, (names, items) in load(folder).items():
        around = near_stations(own[None], stations[key]) if stations[key] else []
        lines = own[key] + [f for f in around if not f.get("sled")]
        found: dict[int, list[dict]] = {}
        taken: set[int] = set()
        for _, i, group in sorted(candidates(items, lines, words(names)), key=lambda c: -c[0]):
            free = [f for f in group if id(f) not in taken]
            if i not in found and length(free) >= FREE * length(group) and within(length(free), items[i], OTHER_LENGTH):
                found[i] = free
                taken |= {id(f) for f in free}
        if not found and (only := the_only_run(items, own[key])):
            found[0] = only
        unnamed = [f for f in lines if not f.get("name") and not f.get("ref") and id(f) not in taken]
        for i, group in found.items():
            others = [f for j, g in found.items() if j != i for f in g]
            # A nameless piece two runs meet at is neither's.
            whole = grown(group, [f for f in unnamed if not f.get("sled") and not any(touch(f, o) for o in others)])
            for f in whole:
                f["sled"] = f"{key}/{items[i]['name']}"
            metres_ = sum(measured.get(id(f)) or line_metres(f["c"]) for f in whole)
            out.setdefault(key, {})[items[i]["name"]] = (
                int(round(metres_, -1)) if metres_ >= MIN_PIECE_M and connected(whole) else None
            )
    return out


def add_lengths(measured: dict, linked: dict) -> None:
    """The runs' lengths in lengths.json's `resorts` (lift_links.lengths): `sled_runs`, {the run's name: metres}."""
    for key, items in linked.items():
        if lengths := {name: m for name, m in items.items() if m}:
            measured.setdefault(key, {"lifts": {}, "slopes": {}})["sled_runs"] = lengths


def summary(folder: Path, linked: dict) -> str:
    total = sum(len(items) for _, items in load(folder).values())
    return f"linked {sum(map(len, linked.values()))} of {total} sledge runs, of {len(linked)} resorts"
