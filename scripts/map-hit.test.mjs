// What a tap on a map finds (web/assets/map-hit.js).
import assert from "node:assert/strict";
import { test } from "node:test";
import { distanceTo } from "../web/assets/map-hit.js";

const REACH = 14;
const at = ([x, y]) => ({ x, y });
const far = (point, type, coordinates) => distanceTo(at(point), { type, coordinates }, at, REACH);
const lift = [
  [0, 0],
  [100, 0],
];
const piste = [
  [
    [0, -20],
    [100, -20],
    [100, 20],
    [0, 20],
    [0, -20],
  ],
];

test("the distance to a line is to its nearest point, its ends included", () => {
  assert.equal(far([50, 5], "LineString", lift), 5);
  assert.equal(far([103, 4], "LineString", lift), 5);
  assert.equal(far([50, 5], "MultiLineString", [[[0, 50], [100, 50]], lift]), 5); // biome-ignore format: short
});

test("a lift across a piste wins near its line, the piste further from it", () => {
  const inPiste = (y) => far([50, y], "Polygon", piste);
  assert.ok(far([50, 5], "LineString", lift) < inPiste(5));
  assert.ok(far([50, 9], "LineString", lift) > inPiste(9));
});

test("beside an area it's the distance to its edge", () => {
  assert.equal(far([50, 32], "Polygon", piste), 12);
  assert.equal(far([50, 32], "MultiPolygon", [piste]), 12);
});
