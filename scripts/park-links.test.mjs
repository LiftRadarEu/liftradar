// Which snow park on the map is which on its resort's list (web/assets/park-links.js). The names are real ones.
import assert from "node:assert/strict";
import { test } from "node:test";
import { linkParks } from "../web/assets/park-links.js";

const M = 1 / 111_320;
// Each on the map 300 m from the last, unless told where.
const shape = (name, at) => ({
  geometry: {
    type: "LineString",
    coordinates: [
      [0, at * M],
      [100 * M, at * M],
    ],
  },
  properties: { ...(name && { name }) },
});
/** The statuses of the map's parks by the list's: "open", …, or null where it isn't linked. */
function statuses(onMap, list, place = []) {
  const shapes = onMap.map((name, i) => (typeof name === "object" && name ? name : shape(name, i * 300)));
  const links = linkParks(
    list.map(([name, kind, status]) => ({ name, kind, status })),
    shapes,
    place,
  );
  return shapes.map((f) => links.get(f)?.status ?? null);
}

test("by name, whatever the words every park has, the accents and the resort's own name", () => {
  assert.deepEqual(
    statuses(
      ["Funpark Hesisbol"],
      [
        ["NBC Snowpark Hesisbol", "park", "open"],
        ["Skicross", "cross", "closed"],
      ],
    ),
    ["open"],
  );
  assert.deepEqual(
    statuses(
      ["Boardercross des Charmettes"],
      [
        ["BOARDER DES PIRATES", "cross", "open"],
        ["BOARDER CHARMETTES", "cross", "closed"],
      ],
    ),
    ["closed"],
  );
  assert.deepEqual(
    statuses(
      ["Vans Penken Park"],
      [
        ["PenkenPark", "park", "open"],
        ["KidsPark", "park", "closed"],
      ],
      ["Mayrhofen", "Penken"],
    ),
    ["open"],
  );
  assert.deepEqual(
    statuses(
      ["Fruttlicross Vogelbüel", "Wellenmuldenbahn"],
      [
        ["Fruttlicross Vogelbüel", "fun_slope", "closed"],
        ["Wellenmuldenbahn", "fun_slope", "open"],
      ],
    ),
    ["closed", "open"],
  );
});

test("a cross isn't the park of its name, nor a park another's", () => {
  const list = [
    ["Kicker Line - Absolut Park", "park", "open"],
    ["Cross Run - Absolut Park", "cross", "closed"],
  ];
  assert.deepEqual(statuses(["Absolut Park"], list), ["open"]);
  assert.deepEqual(statuses(["Pine Park"], [["Goldpark Slope Style", "park", "closed"]]), [null]);
  assert.deepEqual(statuses(["Snowpark Ils Plauns"], [["Snowpark Curnius", "park", "open"]]), [null]);
});

test("its lines are one park, open when one is", () => {
  const lines = (...all) =>
    all.map((status, i) => [`Ligne Snowpark ${["Verte", "Bleue", "Rouge"][i]}`, "park", status]);
  assert.deepEqual(
    statuses(["snow park"], [["Boardercross", "cross", "closed"], ...lines("closed", "open", "closed")]),
    ["open"],
  );
  assert.deepEqual(statuses(["snow park"], lines("closed", "closed")), ["closed"]);
  assert.deepEqual(statuses(["snow park"], lines("closed", "unknown")), ["unknown"]);
});

test("one without a name of its own: the list's of its kind, and not when two differ", () => {
  const list = [
    ["MINI PARK SORBIER", "park", "open"],
    ["SNOWPARK", "park", "closed"],
    ["BOARDERCROSS", "cross", "open"],
  ];
  assert.deepEqual(statuses(["Snowpark", "Boarder cross"], list), ["closed", "open"]);
  const twice = [
    ["BOARDERCROSS", "cross", "closed"],
    ["BOARDER CROSS", "cross", "open"],
  ];
  assert.deepEqual(statuses(["Boardercross"], twice), [null]);
  // Two of the name on the map, far from each other.
  assert.deepEqual(statuses([shape("Snowpark", 0), shape("Snowpark", 5000)], [["SNOWPARK", "park", "open"]]), [
    null,
    null,
  ]);
  assert.deepEqual(statuses([shape("Snowpark", 0), shape("SnowPark", 200)], [["SNOWPARK", "park", "open"]]), [
    "open",
    "open",
  ]);
});

test("the only one left on both, or any of several with one status", () => {
  assert.deepEqual(statuses([null], [["Snowpark Großarltal", "park", "open"]]), ["open"]);
  assert.deepEqual(statuses(["Snowpark Scuol"], [["Snowpark Motta Naluns", "park", "open"]], ["Scuol"]), ["open"]);
  assert.deepEqual(
    statuses(
      [null, null],
      [
        ["A-Park", "park", "closed"],
        ["B-Park", "park", "closed"],
      ],
    ),
    ["closed", "closed"],
  );
  assert.deepEqual(
    statuses(
      [null, null],
      [
        ["A-Park", "park", "closed"],
        ["B-Park", "park", "open"],
      ],
    ),
    [null, null],
  );
  assert.deepEqual(statuses([null, null], [["A-Park", "park", "open"]]), [null, null]);
  // Not a timed course, mapped as a park.
  assert.deepEqual(statuses(["Speedmessstrecke"], [["Snowpark", "park", "open"]]), [null]);
});

test("any of several isn't one of them for sure: the card's names don't lead there", () => {
  const list = [
    { name: "A-Park", kind: "park", status: "closed" },
    { name: "B-Park", kind: "park", status: "closed" },
  ];
  const unnamed = shape(null, 0);
  assert.equal(linkParks(list, [unnamed]).get(unnamed).sure, false);
  const curnius = shape("Curnius Park", 900);
  assert.equal(
    linkParks([{ name: "Snowpark Curnius", kind: "park", status: "open" }], [curnius]).get(curnius).sure,
    true,
  );
});

test("the one of the very name alone, and the parts of one of no very name", () => {
  const list = (easy, exact) => [
    ["Easy Boardercross Pampeago", "cross", easy],
    ["Pampeago Boardercross", "cross", exact],
  ];
  assert.deepEqual(statuses(["Pampeago Boarder Cross"], list("open", "closed")), ["closed"]);
  assert.deepEqual(statuses(["Pampeago Boarder Cross"], list("closed", "open")), ["open"]);
  const parts = [
    ["Mini Playground Westendorf", null, "closed"],
    ["Big Playground", null, "open"],
  ];
  assert.deepEqual(statuses(["Funpark - boarders playground"], parts, ["Westendorf"]), ["open"]);
});

test("a Nordic ending isn't a name", () => {
  assert.deepEqual(statuses(["Barneparken"], [["Parken", "park", "open"]]), [null]);
  assert.deepEqual(statuses(["Tusseparken", "Snowpark"], [["Geiloparken", "park", "open"]], ["Geilo"]), [null, "open"]);
  assert.deepEqual(statuses(["Terrengparken"], [["Terreng park", "park", "closed"]]), ["closed"]);
});

test("a name that says another kind than its list isn't taken, nor an unnamed one for a cross among others", () => {
  assert.deepEqual(
    statuses(
      ["Boardercross"],
      [
        ["FUNNY SLOPE", "cross", "closed"],
        ["QUARTZ PARK", "park", "open"],
      ],
    ),
    [null],
  );
  assert.deepEqual(
    statuses(
      ["Hafjell Main Park", null],
      [
        ["Skicross", "cross", "open"],
        ["Hafjell Main Park", "park", "closed"],
      ],
      ["Hafjell"],
    ),
    ["closed", null],
  );
  assert.deepEqual(statuses([null], [["Boardercross", "cross", "closed"]]), ["closed"]);
});

test("without all the resort's parks there, only by name", () => {
  const list = [{ name: "Piste Fun Slope", kind: "fun_slope", status: "closed" }];
  const galzig = shape("Funslope Galzig", 0);
  assert.equal(linkParks(list, [galzig], [], false).size, 0);
  const named = shape("Snowpark Hohbiel", 0);
  assert.equal(
    linkParks([{ name: "Snowpark Hohbiel", kind: "park", status: "open" }], [named], [], false).get(named).status,
    "open",
  );
});
