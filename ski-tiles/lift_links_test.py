"""Tests of lift_links.py's matching, on names from the resorts' lists and OpenStreetMap (`npm run check`):

python3 ski-tiles/lift_links_test.py
"""

import io
import json
import unittest
from contextlib import redirect_stdout
from pathlib import Path
from tempfile import TemporaryDirectory

from lift_links import (
    along_track,
    check_railways,
    join_funiculars,
    line_metres,
    link,
    link_funicular,
    link_items,
    link_plain_funicular,
    link_railways,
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


class ExtraRailways(unittest.TestCase):
    """extra_railways.geojson's lines go to their sections of the resort's list."""

    def test_sections(self):
        names = {
            "ch/zermatt": [
                "N1 • Zermatt - Riffelalp",
                "N2 • Riffelalp - Riffelberg",
                "N3 • Riffelberg - Rotenboden",
                "N4 • Rotenboden - Gornergrat",
            ],
            "ch/villars": ["BVB Villars - Col de Soud", "BVB Col de Soud - Bretaye"],
            "fr/chamonix": ["TRAIN MONTENVERS MER DE GLACE"],
            "at/serfaus-fiss-ladis": ["U-Bahn Serfaus"],
        }
        features = json.loads(Path(__file__).with_name("extra_railways.geojson").read_text(encoding="utf-8"))[
            "features"
        ]
        for key, listed in names.items():
            kind = "metro" if "U-Bahn" in listed[0] else "railway"
            items = [{"id": n, "name": n, "ref": None, "type": kind, "status": "open"} for n in listed]
            lines = [
                {"type": "railway", "name": f["properties"]["name"], "lr": key, "c": f["geometry"]["coordinates"]}
                for f in features
                if f["properties"]["resort"] == key
            ]
            link_items(items, lines[::-1], "lifts", key, {key}, False, set())
            self.assertEqual([f.get("item") for f in lines], [f"{key}/{n}" for n in listed])
            for f in lines:
                self.assertLess(f["c"][0][2], f["c"][-1][2], f["name"])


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


class Railways(unittest.TestCase):
    """Rack railways, nameless on the map and in dozens of pieces (Wengen's, 1.1.2027)."""

    def track(self, way, *c, **more):
        return {"type": "railway", "osm": f"way/{way}", "lr": "ch/a", "c": [list(p) for p in c], **more}

    def setUp(self):
        """Lauterbrunnen (0), Wengen's passing loop (1, 2), Kleine Scheidegg (3) and on down to Grindelwald (4), with a
        branch up to the Eigergletscher (5)."""
        wengen, above, top = (7.920, 46.605), (7.924, 46.605), (7.960, 46.585)
        self.tracks = [
            self.track(0, (7.908, 46.598), wengen),
            self.track(1, wengen, above),
            self.track(2, wengen, (7.922, 46.60505), above),
            self.track(3, above, top),
            self.track(4, (8.033, 46.624), top),
            self.track(5, top, (7.975, 46.575)),
        ]
        self.stations = {"Up": [[7.908, 46.598], [7.9605, 46.5852]], "Down": [[8.033, 46.624], [7.9605, 46.5852]]}
        self.items = [{"id": "up", "name": "Up", "type": "railway"}, {"id": "down", "name": "Down", "type": "railway"}]

    def test_each_between_its_stations(self):
        again = dict(self.tracks[3])  # in a second tile
        done = set()
        link_railways(self.items, [*self.tracks, again], "ch/a", done, self.stations)
        self.assertEqual([f.get("item") for f in self.tracks], ["ch/a/up"] * 4 + ["ch/a/down", None])
        self.assertEqual((again["item"], done), ("ch/a/up", {0, 1}))
        # The passing loop isn't counted twice.
        self.assertEqual(len(one_track(self.tracks[:4])), 3)

    def test_renamed(self):
        """A railway whose name in the list changed is warned of, with the names it could have now."""
        self.items[0]["name"] = "Upwards"
        out = io.StringIO()
        with redirect_stdout(out):
            link_railways(self.items, self.tracks, "ch/a", set(), self.stations)
        self.assertRegex(out.getvalue(), r"^::warning::ch/a: the railway 'Up' .*'Upwards'\n$")

    def test_added_renamed(self):
        """Also one of extra_railways.geojson's, and a resort whose list is gone; not those that are linked."""
        out = io.StringIO()
        with TemporaryDirectory() as folder, redirect_stdout(out):
            (Path(folder) / "ch").mkdir()
            details = {"country": "ch", "id": "a", "lifts": self.items, "slopes": []}
            (Path(folder) / "ch" / "a.details.json").write_text(json.dumps(details), encoding="utf-8")
            added = [("ch/a", {"name": "Up", "item": "ch/a/up"}), ("ch/a", {"name": "Old"})]
            check_railways(Path(folder), added, {"ch/a": {}, "ch/b": {}})
        first, second = out.getvalue().splitlines()
        self.assertRegex(first, r"^::warning::ch/a: the railway 'Old' .*so far: 'Down'$")
        self.assertRegex(second, r"^::warning::ch/b: no list")

    def test_a_gap(self):
        """With a piece missing, or a station away from the track, nothing is a guess."""
        self.assertEqual(along_track([self.tracks[0], self.tracks[3]], *self.stations["Up"]), [])
        self.assertEqual(along_track(self.tracks, [7.9, 46.7], [7.96, 46.585]), [])

    def test_not_a_carpet(self):
        """Sudelfeld's 150 m carpet isn't a piece of the Wendelsteinbahn of that length."""
        item = {"name": "N Kinderland", "ref": None, "type": "carpet", "length_m": 150}
        line = self.track(6, (12.01509, 47.70285, 1670), (12.01409, 47.70209, 1708), name="Wendelsteinbahn")
        line["c"] = [[12.01509, 47.70285, 1670], [12.0142, 47.7017, 1708]]
        self.assertIsNone(score(item, line, "lifts"))


if __name__ == "__main__":
    unittest.main()
