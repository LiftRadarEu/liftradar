"""Tests of joints.py: which ends of a railway's pieces get no station's dot (`npm run check`):

python3 ski-tiles/joints_test.py
"""

import unittest

from joints import mark


def at(n, east=0.0):
    return [7.9 + east, 46.6 + n / 1000]


def piece(*c, kind="railway", item="ch/a/1", **more):
    return {"type": kind, "status": "operating", "item": item, "c": list(c), **more}


class Joints(unittest.TestCase):
    def joined(self, *lifts):
        mark(list(lifts))
        return [f.get("joined", []) for f in lifts]

    def test_pieces(self):
        """Only the line's two ends stay, one piece drawn the other way."""
        pieces = piece(at(0), at(1)), piece(at(2), at(1)), piece(at(2), at(3))
        self.assertEqual(self.joined(*pieces), [["end"], ["start", "end"], ["start"]])

    def test_sections(self):
        """Two sections of the resort's list meet at a station."""
        self.assertEqual(self.joined(piece(at(0), at(1)), piece(at(1), at(2), item="ch/a/2")), [[], []])

    def test_unlisted(self):
        """Without an item, by the name."""
        pieces = [piece(at(i), at(i + 1), item=None, name=name) for i, name in enumerate("AAB")]
        self.assertEqual(self.joined(*pieces), [["end"], ["start"], []])

    def test_gondola(self):
        """Its middle station."""
        pieces = [piece(at(0), at(1), kind="gondola"), piece(at(1), at(2), kind="gondola")]
        self.assertEqual(self.joined(*pieces), [[], []])

    def test_passing_loop(self):
        loop = piece(at(1), at(1.5), at(2)), piece(at(1), at(1.5, 0.0003), at(2))
        both = ["start", "end"]
        self.assertEqual(self.joined(piece(at(0), at(1)), *loop, piece(at(2), at(3))), [["end"], both, both, ["start"]])

    def test_loop_at_the_station(self):
        """Two tracks into the top station: its dot stays."""
        loop = piece(at(1), at(1.5), at(2)), piece(at(1), at(1.5, 0.0003), at(2))
        self.assertEqual(self.joined(piece(at(0), at(1)), *loop), [["end"], ["start"], ["start"]])

    def test_switch(self):
        """A track that leaves another between its ends, and ends beside it in the station."""
        pieces = piece(at(0), at(3)), piece(at(2), at(2.5, 0.00005), at(3, 0.00005))
        self.assertEqual(self.joined(*pieces), [[], ["start"]])


if __name__ == "__main__":
    unittest.main()
