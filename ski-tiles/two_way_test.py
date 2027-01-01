"""Tests of two_way.py: which lifts get arrows both ways (`npm run check`):

python3 ski-tiles/two_way_test.py
"""

import unittest
from pathlib import Path
from unittest import mock

from two_way import mark

TOP, BOTTOM = [12.0, 47.02, 1900], [12.0, 47.0, 1200]


def lift(*c, kind="gondola", **more):
    return {"type": kind, "status": "operating", "lr": "at/a", "c": list(c), **more}


def piste(*c):
    return {"uses": ["downhill"], "c": list(c)}


class TwoWay(unittest.TestCase):
    def marked(self, lifts, runs=(), oneway=None):
        mark(lifts, list(runs), {id(f): oneway for f in lifts}, {id(r): r["c"] for r in runs if "c" in r})
        return [f.get("two_way", False) for f in lifts]

    def test_no_way_down(self):
        self.assertEqual(self.marked([lift(BOTTOM, TOP)]), [True])
        aside = piste(TOP, [12.05, 47.01, 1300])
        self.assertEqual(self.marked([lift(BOTTOM, TOP)], [aside]), [True])

    def test_pistes_down(self):
        """One after another, the second drawn the wrong way in OpenStreetMap."""
        middle = [12.01, 47.01, 1500]
        for lower in (piste(middle, BOTTOM), piste(BOTTOM, middle)):
            self.assertEqual(self.marked([lift(BOTTOM, TOP)], [piste(TOP, middle), lower]), [False])

    def test_pistes_only_from_the_middle(self):
        """Down to the bottom, but not from the top: one that joins it from above doesn't help."""
        middle = [12.01, 47.01, 1500]
        other = piste([12.03, 47.02, 1950], middle)
        below = piste([12.01, 47.015, 1700], TOP)  # up to the top: skied down from it, to a dead end
        self.assertEqual(self.marked([lift(BOTTOM, TOP)], [piste(middle, BOTTOM), other, below]), [True])

    def test_level(self):
        """The Auenfeldjet: nearly level, with a way round on the pistes."""
        top = [12.0, 47.02, 1230]
        self.assertEqual(self.marked([lift(BOTTOM, top)], [piste(top, BOTTOM)]), [True])

    def test_kinds(self):
        self.assertEqual(self.marked([lift(BOTTOM, TOP)], oneway=True), [False])
        for kind, oneway, both in (
            ("chair_lift", None, False),
            ("chair_lift", False, True),
            ("t-bar", False, False),
            ("cable_car", None, True),
        ):
            self.assertEqual(self.marked([lift(BOTTOM, TOP, kind=kind)], oneway=oneway), [both], kind)

    def test_a_train(self):
        """Always, with pistes down beside it too (the Gornergrat Bahn)."""
        self.assertEqual(self.marked([lift(BOTTOM, TOP, kind="railway")], [piste(TOP, BOTTOM)]), [True])

    def test_overridden(self):
        """ski_overrides.json's "no" goes before every rule, the trains' too."""
        train = lift(BOTTOM, TOP, kind="railway", osm="way/1")
        with mock.patch.object(Path, "read_text", return_value='{"two_way": {"no": {"way/1": "A"}}}'):
            self.assertEqual(self.marked([train]), [False])

    def test_short(self):
        self.assertEqual(self.marked([lift(BOTTOM, [12.0, 47.001, 1250])]), [False])

    def test_a_funicular_in_pieces(self):
        """Val d'Isère's Funival: no piste joins the ends of a piece, one joins the whole's."""
        middle = [12.0, 47.005, 1350]
        pieces = [lift(BOTTOM, middle, kind="funicular", name="F"), lift(middle, TOP, kind="funicular", name="F")]
        self.assertEqual(self.marked(pieces, [piste(TOP, [12.02, 47.01, 1500], BOTTOM)]), [False, False])
        self.assertEqual(self.marked(pieces), [True, True])


if __name__ == "__main__":
    unittest.main()
