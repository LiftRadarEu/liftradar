"""Which ends of a railway's pieces are no station, for the map's dots (`joined` in the tiles; DEVELOPMENT.md "Ski tiles").

OpenStreetMap cuts a track at every bridge, tunnel and switch, and a lift gets a dot at each end: the Wengernalpbahn had
dozens. An end where another piece of the same lift goes on is a joint. Two sections of the resort's list meet at a
station, so their dots stay. Only railways and funiculars: a gondola's pieces meet at its middle station.
"""

from __future__ import annotations

import itertools
import math
from collections import defaultdict

from lift_links import metres

TYPES = {"railway", "funicular"}
MEET_M = 1  # two pieces' ends at one place
SWITCH_M = 8  # an end at a switch along another piece, whose line is simplified
ALONG_M = 20  # and this far from that piece's own ends: two tracks side by side in a station both end there


def same_end(a: list, b: list) -> bool:
    return metres(a, b) <= MEET_M


def on_the_way(p: list, c: list) -> bool:
    """Whether a point is along a line, not at its ends."""
    if min(metres(p, c[0]), metres(p, c[-1])) < ALONG_M:
        return False
    k = math.cos(math.radians(p[1])) * 111_320
    for a, b in itertools.pairwise(c):
        ax, ay, bx, by = (a[0] - p[0]) * k, (a[1] - p[1]) * 111_320, (b[0] - p[0]) * k, (b[1] - p[1]) * 111_320
        dx, dy = bx - ax, by - ay
        t = max(0, min(1, -(ax * dx + ay * dy) / ((dx * dx + dy * dy) or 1)))
        if math.hypot(ax + t * dx, ay + t * dy) <= SWITCH_M:
            return True
    return False


def goes_on(p: list, lift: dict, other: dict) -> bool:
    c, d = lift["c"], other["c"]
    if same_end(p, d[0]) or same_end(p, d[-1]):
        # Two tracks between the same two places, a passing loop's, aren't each other's next piece.
        loop = (same_end(c[0], d[0]) and same_end(c[-1], d[-1])) or (same_end(c[0], d[-1]) and same_end(c[-1], d[0]))
        return not loop
    return on_the_way(p, d)


def mark(lifts: list[dict]) -> int:
    """Set `joined` on the pieces (tile dicts, each once, with their `item`); returns how many ends are joints."""
    lines = defaultdict(list)
    for f in lifts:
        if f.get("type") in TYPES and len(f.get("c") or []) > 1:
            name = f.get("item") or (f.get("lr"), f.get("name"), f.get("ref"))
            lines[f["type"], f.get("status"), name].append(f)
    count = 0
    for line in lines.values():
        for f in line:
            ends = {"start": f["c"][0], "end": f["c"][-1]}
            joined = [end for end, p in ends.items() if any(goes_on(p, f, o) for o in line if o is not f)]
            if joined:
                f["joined"] = joined
                count += len(joined)
    return count
