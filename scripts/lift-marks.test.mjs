// The lifts' badges on the map (web/assets/lift-marks.js).
import assert from "node:assert/strict";
import { test } from "node:test";
import { kindOf, MARKS, markFeatures, markIcon, withMarks } from "../web/assets/lift-marks.js";

const TYPES =
  "chair_lift gondola cable_car mixed_lift funicular railway t-bar j-bar platter drag_lift rope_tow magic_carpet";
const lift = (properties, length = 0.01) => ({
  type: "Feature",
  properties: { lr: "at/a", type: "chair_lift", ...properties },
  geometry: { type: "LineString", coordinates: [[0, 0, 1000], [length / 4, 0, 1100], [length, 0, 1500]] }, // biome-ignore format: short
});
const marks = (...lifts) => markFeatures(lifts).map((f) => f.properties.mark.replace(`${MARKS}/`, ""));

test("every type of the tiles has an icon, one it doesn't know none", () => {
  for (const type of TYPES.split(" ")) assert.ok(markIcon(kindOf({ type })).includes("<path"), type);
  assert.equal(kindOf({ type: "zip_line" }), null);
  assert.deepEqual(marks(lift({ type: undefined })), []);
});

test("it says the kind, the status and how many ride together", () => {
  assert.deepEqual(marks(lift({ occupancy: 6, bubble: true, state: "open" })), ["bubble/open/6"]);
  assert.deepEqual(marks(lift({ occupancy: 4, state: "preparation" })), ["chair/closed/4"]);
  assert.deepEqual(marks(lift({ type: "gondola", occupancy: 10, state: "unknown" })), ["gondola/none/10"]);
  // No number on a drag lift, nor one that's a mistake.
  assert.deepEqual(marks(lift({ type: "t-bar", occupancy: 2 }), lift({ occupancy: 2400 })), [
    "t-bar/none/0",
    "chair/none/0",
  ]);
});

test("none out of service or in a tunnel", () => {
  assert.deepEqual(marks(lift({ status: "abandoned" }), lift({ tunnel: true })), []);
  assert.equal(marks(lift({ status: "operating" })).length, 1);
});

test("one for a railway's pieces, on the longest; one for each section of a gondola", () => {
  const rail = { type: "funicular", name: "Bahn" };
  const [only, ...more] = markFeatures([lift(rail, 0.01), lift(rail, 0.03), lift(rail, 0.02)]);
  assert.equal(more.length, 0);
  assert.ok(Math.abs(only.geometry.coordinates[0] - 0.021) < 1e-9);
  const gondola = { type: "gondola", name: "Bahn" };
  assert.equal(marks(lift(gondola), lift(gondola)).length, 2);
});

test("one for an unnamed lift's pieces, which go straight on from a shared end", () => {
  const piece = (way, from, to, more = {}) => ({
    ...lift({ type: "drag_lift", way, ...more }),
    geometry: { type: "LineString", coordinates: [from, to] },
  });
  const [a, b, c] = [
    [0, 0],
    [0.001, 0],
    [0.004, 0.0002],
  ];
  // Drawn either way, and through a tunnel in the middle.
  assert.equal(marks(piece(1, a, b), piece(2, b, c)).length, 1);
  assert.equal(marks(piece(1, a, b), piece(2, c, b)).length, 1);
  assert.equal(marks(piece(1, a, b), piece(2, b, c, { tunnel: true }), piece(3, c, [0.007, 0.0004])).length, 1);
  // Two from the same station, side by side or on round a corner, two kinds, two refs, and two named sections are two.
  assert.equal(marks(piece(1, a, b), piece(2, a, [0.001, 0.0001])).length, 2);
  assert.equal(marks(piece(1, a, b), piece(2, b, [0.001, 0.002])).length, 2);
  assert.equal(marks(piece(1, a, b), piece(2, b, c, { type: "platter" })).length, 2);
  assert.equal(marks(piece(1, a, b, { ref: "1" }), piece(2, b, c, { ref: "2" })).length, 2);
  assert.equal(marks(piece(1, a, b, { name: "I" }), piece(2, b, c, { name: "I" })).length, 2);
});

test("their layer is over the lifts' names, which give way to it", () => {
  const ids = withMarks({ layers: [{ id: "ski-lifts" }, { id: "ski-lift-names" }] }).layers.map((l) => l.id);
  assert.deepEqual(ids, ["ski-lifts", "ski-lift-names", MARKS]);
});
