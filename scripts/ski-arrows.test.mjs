// The chevrons across a piste's shape (web/assets/ski-chevrons.js).
import assert from "node:assert/strict";
import { test } from "node:test";
import { arrowFeatures as features, shapeMaker } from "../web/assets/ski-chevrons.js";

// Each chevron on its own, from the lowest rank up: they come as one feature for each rank.
const arrowFeatures = (runs, shapes) =>
  features(runs, shapes).flatMap((f) =>
    f.geometry.coordinates.map((coordinates) => ({ ...f, geometry: { type: "Polygon", coordinates } })),
  );

const DEG = 111_320;
const piste = (type, coordinates, more = {}) => ({
  type: "Feature",
  properties: { use: "downhill", lr: "at/a", item: "at/a/1", difficulty: "easy", ...more },
  geometry: { type, coordinates },
});
// On the equator, where a degree is as long both ways.
const metres = (points) => points.map(([x, y]) => [x / DEG, y / DEG]);
const area = (width) =>
  piste("Polygon", [
    metres([
      [0, 0],
      [600, 0],
      [600, width],
      [0, width],
      [0, 0],
    ]),
  ]);
const line = (y, from = 0, to = 600) =>
  piste(
    "LineString",
    metres([
      [from, y],
      [to, y],
    ]),
  );
const corners = (f) => f.geometry.coordinates[0].map(([x, y]) => [Math.round(x * DEG), Math.round(y * DEG)]);

test("they reach from one edge to the other, though the line is by one of them", () => {
  const arrows = arrowFeatures([line(10)], [area(40)]);
  assert.ok(arrows.length > 4);
  for (const f of arrows) {
    const ys = corners(f).map(([, y]) => y);
    assert.equal(Math.min(...ys), 0);
    assert.equal(Math.max(...ys), 40);
  }
});

test("they point the way the line goes", () => {
  const [tip, end] = corners(arrowFeatures([line(20)], [area(40)])[1]);
  assert.ok(tip[0] > end[0]);
  const [back, side] = corners(arrowFeatures([line(20, 600, 0)], [area(40)])[1]);
  assert.ok(back[0] < side[0]);
});

test("two lines side by side in an area have one row of them", () => {
  assert.equal(arrowFeatures([line(15), line(25)], [area(40)]).length, arrowFeatures([line(15)], [area(40)]).length);
});

test("a line with no status has its area's look", () => {
  const plain = { ...line(20), properties: { use: "downhill", lr: "at/a", difficulty: "intermediate" } };
  const arrows = arrowFeatures([plain], [{ ...area(40), properties: { ...area(40).properties, state: "open" } }]);
  assert.ok(arrows.length > 4);
  for (const { properties: p } of arrows) assert.deepEqual([p.difficulty, p.state], ["easy", "open"]);
});

test("none without a shape of the same piste", () => {
  const other = { ...area(40), properties: { lr: "at/a", item: "at/a/2" } };
  assert.deepEqual(arrowFeatures([line(20)], [other]), []);
});

test("only a piste's line has them, not a trail, an off-piste run or a tunnel in its area", () => {
  const shapes = [{ ...area(40), properties: { ...area(40).properties, state: "open" } }];
  const plain = (more) => ({ ...line(20), properties: { use: "downhill", lr: "at/a", difficulty: "easy", ...more } });
  assert.ok(arrowFeatures([plain({})], shapes).length > 4);
  for (const more of [
    { use: "skitour" },
    { use: "nordic" },
    { use: "sled" },
    { use: "snow_park" },
    { difficulty: "freeride" },
    { difficulty: "extreme" },
    { tunnel: true },
  ]) {
    assert.deepEqual(arrowFeatures([plain(more)], shapes), [], JSON.stringify(more));
    // Nor does it keep the piste's own away.
    const own = arrowFeatures([plain({})], shapes);
    assert.deepEqual(arrowFeatures([plain(more), plain({})], shapes), own, JSON.stringify(more));
  }
});

test("a snow park's line has them on its own shape, not on a piste's", () => {
  const run = (use) => ({
    type: "Feature",
    geometry: {
      type: "LineString",
      coordinates: [
        [0, 0],
        [0.006, 0],
      ],
    },
    properties: { use, lr: "at/x", difficulty: "easy" },
  });
  const { arrows } = shapeMaker()({ add: [run("downhill"), run("snow_park")], change: [], box: [-1, -1, 1, 1] });
  assert.deepEqual([...new Set(arrows.map((f) => f.properties.use))], ["downhill", "snow_park"]);
});
