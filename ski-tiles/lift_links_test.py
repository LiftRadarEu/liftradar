"""Tests of lift_links.py's matching, on names from the resorts' lists and OpenStreetMap (`npm run check`):

python3 ski-tiles/lift_links_test.py
"""

import unittest

from lift_links import link_items, name_similarity, score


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


if __name__ == "__main__":
    unittest.main()
