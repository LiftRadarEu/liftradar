"""Tests of lift_links.py's matching, on names from the resorts' lists and OpenStreetMap (`npm run check`):

python3 ski-tiles/lift_links_test.py
"""

import json
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory

from lift_links import (
    join_funiculars,
    line_metres,
    link,
    link_funicular,
    link_items,
    link_plain_funicular,
    name_similarity,
    one_track,
    score,
)


class SameNumber(unittest.TestCase):
    """A number on both sides, next to the names."""

    def test_name_of_only_a_lift_type(self):
        item = {"name": "D9 3S-Bahn", "ref": None, "type": "gondola", "length_m": 3642}
        line = {"name": "3S Bahn", "ref": "D9", "type": "cable_car", "c": [[12.34695, 47.38924], [12.38056, 47.3656]]}
        self.assertIsNotNone(score(item, line, "lifts"))
        self.assertIsNone(score(item, {**line, "ref": "D8"}, "lifts"))

    def test_another_section(self):
        item = {"name": "2 Hoadl I", "ref": None, "difficulty": "intermediate"}
        line = {"name": "Hoadl II", "ref": "2", "difficulty": "intermediate"}
        self.assertIsNone(score(item, line, "slopes"))
        self.assertIsNotNone(score(item, {**line, "name": "Hoadl I"}, "slopes"))

    def test_section_after_a_letter(self):
        """Les 2 Alpes' two sections, "Jandri I" and "II" in OSM."""
        item = {"name": "TBD JANDRI T1", "ref": None, "type": "cable_car"}
        self.assertIsNotNone(score(item, {"name": "Jandri I", "type": "gondola"}, "lifts"))
        self.assertIsNone(score(item, {"name": "Jandri II", "type": "gondola"}, "lifts"))

    def test_unrelated_names(self):
        item = {"name": "D9 3S-Bahn", "ref": None, "type": "gondola"}
        self.assertIsNone(score(item, {"name": "Fleckalmbahn", "ref": "D9", "type": "gondola"}, "lifts"))


class NumberNames(unittest.TestCase):
    """Names of which only a number tells them apart."""

    def test_same_number(self):
        for item, line in (
            ("B3 12er Express", "12er Express"),
            ("TK 3000", "3000"),
            ("TAPIS 3200", "3200"),
            ("2300", "2300"),
        ):
            self.assertEqual(name_similarity(item, line), 1.0, item)

    def test_another_number_or_a_place(self):
        for item, line in (
            ("B3 12er Express", "8er Express"),
            ("TK 3000", "2300"),
            ("Golf 1850", "1850"),
        ):
            self.assertLess(name_similarity(item, line), 0.6, item)

    def test_another_type(self):
        """Val d'Isère's drag lift isn't the chairlift of the same altitude."""
        item = {"name": "TK 3000", "ref": None, "type": "drag_lift"}
        self.assertIsNotNone(score(item, {"name": "3000", "type": "platter"}, "lifts"))
        self.assertIsNone(score(item, {"name": "3000", "type": "chair_lift"}, "lifts"))

    def test_another_code(self):
        """Lifts named only by their type, with different codes, are different lifts."""
        for name, line in (
            ("B3 12er Express", {"name": "12er Express", "ref": "B7"}),
            ("A1 8er Sesselbahn", {"name": "C4 8er Sesselbahn"}),
            ("B2 6er Sesselbahn", {"name": "B5 6er Sesselbahn", "ref": "B5"}),
        ):
            self.assertIsNone(score({"name": name, "ref": None, "type": "chairlift"}, line, "lifts"), name)
        item = {"name": "B3 12er Express", "ref": None, "type": "chairlift"}
        self.assertIsNotNone(score(item, {"name": "12er Express", "ref": "B3"}, "lifts"))
        self.assertIsNotNone(score(item, {"name": "12er Express"}, "lifts"))


class Namesakes(unittest.TestCase):
    """Two slopes of one name in a resort's list, in different sectors."""

    def test_each_in_its_sector(self):
        names = ["Serre", "Chalp", "Ourson", "Lauzes", "Combe", "Chamois"]
        names += ["Rhodos", "Ribettes", "Girardin", "Fontette", "Alpage", "Chamois"]
        items = [
            {"id": str(i), "name": name, "ref": None, "difficulty": "intermediate", "status": "open", "length_m": None}
            for i, name in enumerate(names)
        ]
        # Two sectors 10 km apart, the first six slopes in one. The first "Chamois" is the longer: without the sectors
        # the two change places.
        places = [(6.75 if i < 6 else 6.88, 0.02 if i == 5 else 0.01) for i in range(12)]
        for order in (1, -1):
            runs = [
                {"name": name, "lr": "fr/queyras", "difficulty": "intermediate", "c": [[x, 44.7], [x, 44.7 + length]]}
                for name, (x, length) in zip(names, places, strict=True)
            ]
            link_items(items, runs[::order], "slopes", "fr/queyras", {"fr/queyras"}, False, set())
            self.assertEqual([f["item"] for f in runs], [f"fr/queyras/{i}" for i in range(12)])


class Funiculars(unittest.TestCase):
    """Funiculars OSM has in pieces, one line for the track and another for the tunnel (1.1.2027)."""

    def line(self, name, c, lr="fr/val-d-isere", **more):
        return {"name": name, "type": "funicular", "lr": lr, "osm": f"way/{name}{c[0]}", "c": c, **more}

    def link(self, items, lines):
        with TemporaryDirectory() as folder:
            file = Path(folder, "fr", "val-d-isere.details.json")
            file.parent.mkdir()
            file.write_text(json.dumps({"country": "fr", "id": "val-d-isere", "lifts": items, "slopes": []}))
            return link(Path(folder), lines, [])

    def test_the_tunnel_after_the_track(self):
        """Val d'Isère's Funival: the track below is its own match, the tunnel had no status."""
        item = {"id": "5411", "name": "FUNIVAL", "ref": None, "type": "funicular", "status": "open"}
        track = self.line("Funival", [[6.96425, 45.45914, 1799], [6.9609, 45.45535, 1930]], duration=60)
        tunnel = self.line("Funival", [[6.9609, 45.45535, 1930], [6.95013, 45.4432, 2691]], tunnel=True)
        lines = [dict(tunnel), tunnel, track]  # the tunnel in two tiles
        counts = self.link([item], lines)
        self.assertEqual(counts["lifts"], [1, 1])
        self.assertEqual({f.get("item") for f in lines}, {"fr/val-d-isere/5411"})

    def test_another_funicular_beside(self):
        """St. Moritz's two sections meet at Chantarella; a line of the same name elsewhere isn't a piece either."""
        upper = self.line("Chantarella–Corviglia", [[9.835, 46.501], [9.819, 46.507]], item="upper")
        lower = self.line("St.Moritz-Chantarella", [[9.838, 46.498], [9.835, 46.501]])
        away = self.line("Chantarella–Corviglia", [[9.85, 46.501], [9.86, 46.507]])
        join_funiculars([upper, lower, away])
        self.assertNotIn("item", lower)
        self.assertNotIn("item", away)

    def test_only_called_funicular(self):
        """Les Arcs: the long one from the valley, not a short lift that is "Funiculaire 1" in OSM."""
        items = [{"id": "3862", "name": "FUNICULAIRE", "ref": None, "type": "funicular", "status": "open"}]
        short = self.line("Funiculaire 1", [[6.77982, 45.60441], [6.78245, 45.60401]])
        long = self.line("Funiculaire Les Arcs' Express", [[6.7743, 45.61395], [6.79501, 45.59735]])
        self.assertEqual(self.link(items, [short, long])["lifts"], [1, 1])
        self.assertEqual((long.get("item"), short.get("item")), ("fr/val-d-isere/3862", None))
        # Two about as long: neither.
        twin = self.line("Funiculaire 2", [[6.8, 45.61395], [6.82, 45.59735]])
        del long["item"]
        link_plain_funicular(items, [long, twin], "fr/val-d-isere", set())
        self.assertNotIn("item", long)

    def test_the_only_one_left(self):
        """Val Gardena lists two: with the other linked, all the pieces left are Raschötz's."""
        items = [
            {"id": "a", "name": "Gherdeina Ronda", "ref": None, "type": "funicular"},
            {"id": "b", "name": "Raschötz", "ref": None, "type": "funicular"},
        ]
        ronda = self.line("Gardena Ronda Express", [[11.7368, 46.5656], [11.7314, 46.5573]], item="fr/val-d-isere/a")
        pieces = [
            self.line("Raschötz", [[11.6722, 46.578], [11.6736, 46.5819]]),
            self.line("Raschötz", [[11.6736, 46.5819], [11.6794, 46.5979]]),
        ]
        link_funicular(items, [ronda, *pieces], "fr/val-d-isere", {0})
        self.assertEqual([f.get("item") for f in pieces], ["fr/val-d-isere/b"] * 2)

    def test_sections_by_their_ref(self):
        """Parsenn's two sections: one name in OSM, and only E1 and E2 tell them apart."""
        items = [
            {"id": "97", "name": "Davos – Höhenweg | 1. Sektion Standseilbahn", "ref": None, "type": "funicular"},
            {
                "id": "99",
                "name": "Höhenweg – Weissfluhjoch | 2. Sektion Standseilbahn",
                "ref": None,
                "type": "funicular",
            },
        ]
        items = [{**i, "status": "open"} for i in items]
        # The upper one starts where the lower ends.
        upper = self.line("Parsennbahn", [[9.82358, 46.81932, 2214], [9.80582, 46.83293, 2662]], ref="E2")
        lower = [
            self.line("Parsennbahn", [[9.82661, 46.81536, 1998], [9.82363, 46.81949, 2217]], ref="E1"),
            self.line("Parsennbahn", [[9.83844, 46.80838, 1560], [9.82661, 46.81536, 1998]], ref="E1"),
        ]
        self.assertEqual(self.link(items, [upper, *lower])["lifts"], [2, 2])
        found = [f.get("item") for f in (upper, *lower)]
        self.assertEqual(found, ["fr/val-d-isere/99", "fr/val-d-isere/97", "fr/val-d-isere/97"])
        # A piece doesn't pass its item on to another section.
        del upper["item"]
        join_funiculars([upper, *lower])
        self.assertNotIn("item", upper)
        # Without the refs neither is clear.
        lines = [{k: v for k, v in f.items() if k not in ("ref", "item")} for f in (upper, *lower)]
        self.assertEqual(self.link(items, lines)["lifts"], [0, 2])

    def test_passing_loop_measured_once(self):
        main = self.line("Perce-Neige", [[6.9, 45.45], [6.9, 45.48]])
        loop = self.line("Perce-Neige", [[6.9, 45.465], [6.9001, 45.4655], [6.9, 45.466]], item="x")
        after = self.line("Perce-Neige", [[6.9, 45.48], [6.9, 45.481]])
        join_funiculars([main, loop, after])
        self.assertEqual({f.get("item") for f in (main, loop, after)}, {"x"})
        self.assertEqual(one_track([loop, after, main]), [main, after])
        self.assertGreater(line_metres(loop["c"]), 100)


if __name__ == "__main__":
    unittest.main()
