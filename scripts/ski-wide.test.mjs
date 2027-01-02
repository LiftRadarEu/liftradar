// The pistes' shapes (web/assets/ski-shapes.js): what a band does at a bend, and where it comes out of another piste.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { featureFilter } from "@maplibre/maplibre-gl-style-spec";
import { withArrows } from "../web/assets/ski-arrows.js";
import { lampPoints, withLights, wronglyLit } from "../web/assets/ski-lit.js";
import { isPiste, parkFeatures, wideFeatures } from "../web/assets/ski-shapes.js";
import { trailStyle } from "../web/assets/ski-trails.js";
import { WIDE_HIT, wideStyle } from "../web/assets/ski-wide.js";

// Metres east and north of a place on the equator, where a degree is as long both ways.
const DEG = 111_320;
const at = (points) => points.map(([x, y]) => [x / DEG, y / DEG]);
const metres = (ring) => ring.map(([x, y]) => [x * DEG, y * DEG]);
const piste = (item, difficulty, points, more = {}) => ({
  type: "Feature",
  geometry: { type: "LineString", coordinates: at(points) },
  properties: { use: "downhill", lr: "at/x", item, difficulty, state: "open", ...more },
});
const area = (item, difficulty, points, more = {}) => ({
  ...piste(item, difficulty, [], more),
  geometry: { type: "Polygon", coordinates: [at([...points, points[0]])] },
});
const ringOf = (features, item, band = true) =>
  metres(features.find(({ properties: p }) => p.item === item && Boolean(p.band) === band).geometry.coordinates[0]);
function inside([x, y], ring) {
  let odd = false;
  for (let i = 1; i < ring.length; i++) {
    const [a, b] = [ring[i - 1], ring[i]];
    if (a[1] > y !== b[1] > y && x < a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0])) odd = !odd;
  }
  return odd;
}
const MAIN = [
  [-500, 0],
  [500, 0],
];
const BRANCH = [
  [0, 0],
  [0, 300],
];

test("a bend is a curve through the tile's points", () => {
  const bend = [
    [0, 0],
    [200, 0],
    [200, 200],
  ];
  const ring = ringOf(wideFeatures([piste("a", "easy", bend)]), "a");
  assert.ok(ring.length > 20);
  for (const p of bend) assert.ok(inside([p[0] + 0.1, p[1] + 0.1], ring), `${p} is in the band`);
  const turns = ring.slice(1, -1).map((b, i) => {
    const [a, c] = [ring[i], ring[i + 2]];
    const turn = Math.atan2(c[1] - b[1], c[0] - b[0]) - Math.atan2(b[1] - a[1], b[0] - a[0]);
    return Math.abs(((turn + 3 * Math.PI) % (2 * Math.PI)) - Math.PI);
  });
  assert.ok(Math.max(...turns) < 0.8, `no corner: ${Math.max(...turns)}`);
});

test("a hairpin's inner side has no loop", () => {
  const ring = ringOf(
    wideFeatures([
      piste("a", "easy", [
        [0, 0],
        [200, 0],
        [212, 8],
        [200, 16],
        [0, 60],
      ]),
    ]),
    "a",
  );
  assert.ok(ring.flat().every(Number.isFinite));
  assert.ok(Math.max(...ring.map(([x]) => x)) < 240);
});

test("a piste of another colour comes out of the edge of the one it starts on", () => {
  const ring = ringOf(wideFeatures([piste("main", "easy", MAIN), piste("branch", "intermediate", BRANCH)]), "branch");
  const lowest = Math.min(...ring.map(([, y]) => y));
  assert.ok(lowest > 11 && lowest <= 15, `starts at ${lowest} m of 15`);
});

test("the one it starts on may be two lines that meet there", () => {
  const halves = [MAIN[0], [0, 0], MAIN[1]];
  const mains = [piste("main", "easy", halves.slice(0, 2)), piste("main", "easy", halves.slice(1))];
  const ring = ringOf(wideFeatures([...mains, piste("branch", "intermediate", BRANCH)]), "branch");
  assert.ok(Math.min(...ring.map(([, y]) => y)) > 11);
});

test("one that looks the same runs into it", () => {
  const ring = ringOf(wideFeatures([piste("main", "easy", MAIN), piste("branch", "easy", BRANCH)]), "branch");
  assert.ok(Math.min(...ring.map(([, y]) => y)) < 0);
});

test("a status that comes in changes how they meet", () => {
  const main = piste("main", "easy", MAIN);
  const branch = piste("branch", "easy", BRANCH);
  const lowest = () => Math.min(...ringOf(wideFeatures([main, branch]), "branch").map(([, y]) => y));
  assert.ok(lowest() < 0);
  branch.properties.state = "closed";
  assert.ok(lowest() > 11);
});

test("a band gets as narrow as its piste's own area where it enters it", () => {
  const narrow = area("a", "easy", [
    [200, -5],
    [400, -5],
    [400, 5],
    [200, 5],
  ]);
  const line = piste("a", "easy", [
    [0, 0],
    [300, 0],
  ]);
  const ring = ringOf(wideFeatures([narrow, line]), "a");
  const width = (from, to) => Math.max(...ring.filter(([x]) => x >= from && x <= to).map(([, y]) => Math.abs(y)));
  assert.ok(width(195, 215) < 8, `${width(195, 215)} m at the area`);
  assert.ok(width(-20, 20) > 14);
});

test("two areas of one piste have no line between them, two pistes' have", () => {
  const square = (item, x) =>
    area(item, "easy", [
      [x, 0],
      [x + 100, 0],
      [x + 100, 100],
      [x, 100],
    ]);
  const joined = (features) => wideFeatures(features).map(({ properties: p }) => Boolean(p.joined));
  assert.deepEqual(joined([square("a", 0), square("a", 100)]), [true, true]);
  assert.deepEqual(joined([square("a", 0), square("b", 100)]), [false, false]);
});

test("a short piece between its area and another piste is drawn, one that ends nowhere isn't", () => {
  const own = area("branch", "intermediate", [
    [-20, 25],
    [20, 25],
    [20, 300],
    [-20, 300],
  ]);
  const bands = (features) => wideFeatures(features).filter(({ properties: p }) => p.item === "branch" && p.band);
  const branch = piste("branch", "intermediate", BRANCH);
  assert.equal(bands([piste("main", "easy", MAIN), own, branch]).length, 1);
  assert.equal(bands([own, branch]).length, 0);
});

test("a short one that never leaves another piste isn't drawn on it, nor a blot on its own", () => {
  const along = piste("branch", "intermediate", [
    [0, 0],
    [60, 8],
  ]);
  assert.equal(wideFeatures([piste("main", "easy", MAIN), along]).length, 1);
  const blot = piste("blot", "easy", [
    [0, 0],
    [0, 20],
  ]);
  assert.equal(wideFeatures([blot]).length, 0);
});

test("a snow park isn't a piste: no shape, nor any change to those of the pistes round it", () => {
  const main = piste("a", "easy", MAIN);
  const parks = [
    piste(undefined, "easy", BRANCH, { use: "snow_park" }),
    area(undefined, "easy", [...MAIN, [0, 200]], { use: "snow_park" }),
  ];
  for (const park of parks) assert.equal(isPiste(park), false);
  assert.deepEqual(wideFeatures(parks), []);
  assert.deepEqual(wideFeatures([main, ...parks]), wideFeatures([main]));
});

test("a snow park's line is a band, however short, but not in its own park's area; the pistes don't change it", () => {
  const park = (line, name) => piste(undefined, "easy", line, { use: "snow_park", name });
  const line = park(MAIN, "Kangaroo");
  const [band] = parkFeatures([line]);
  assert.ok(band.properties.band && band.geometry.type === "Polygon");
  assert.deepEqual(parkFeatures([line, piste("a", "intermediate", BRANCH)]), [band]);
  const short = [MAIN[0], [MAIN[0][0] + 12, MAIN[0][1]]];
  assert.equal(parkFeatures([park(short, "Jump")]).length, 1);
  const [[x0, y0], [x1, y1]] = [MAIN[0], MAIN.at(-1)];
  const round = [
    [Math.min(x0, x1) - 100, Math.min(y0, y1) - 100],
    [Math.max(x0, x1) + 100, Math.min(y0, y1) - 100],
    [Math.max(x0, x1) + 100, Math.max(y0, y1) + 100],
    [Math.min(x0, x1) - 100, Math.max(y0, y1) + 100],
  ];
  const own = (name) => area(undefined, "easy", round, { use: "snow_park", name });
  const bands = (runs) => parkFeatures(runs).filter((f) => f.properties.band).length;
  assert.equal(bands([line, own("Kangaroo")]), 0);
  assert.equal(bands([line, own("Viper")]), 1);
});

// What the maps draw a run with, of a source's layers of the style, by their filters.
const style = JSON.parse(readFileSync(new URL("../web/assets/ski-style.json", import.meta.url), "utf8"));
function drawnBy(layers, source, properties, type, zoom = 14, defs = style.defs) {
  const names = { ...defs, ...style.colors.light };
  const resolve = (v) =>
    typeof v === "string" && v.startsWith("@") ? resolve(names[v.slice(1)]) : Array.isArray(v) ? v.map(resolve) : v;
  const feature = { type: { LineString: 2, Polygon: 3 }[type], properties, geometry: [] };
  return layers
    .filter((l) => l.source === source && zoom >= (l.minzoom ?? 0) && zoom < (l.maxzoom ?? 24))
    .filter((l) => featureFilter(resolve(l.filter), "filter").filter({ zoom, globalState: { highlight: "" } }, feature))
    .map((l) => l.id);
}

test("a snow park is drawn as a piste is, over the pistes when its status is known", () => {
  const { layers } = withArrows(wideStyle(style, "light"), "light");
  const piste = { use: "downhill", lr: "at/x", difficulty: "easy", rank: 0 };
  const park = { ...piste, use: "snow_park" };
  const over = (ids) => ids.map((id) => id.replace(/^ski-(wide|far)-/, "ski-park-$1-"));
  for (const state of [undefined, "unknown", "open", "closed"]) {
    const look = state && { state };
    for (const [source, type, zoom] of [
      ["ski-wide", "Polygon", 14],
      ["ski-wide-arrows", "Polygon", 14],
      ["ski-runs", "LineString", 12],
      ["ski-runs", "Polygon", 12],
    ]) {
      const as = drawnBy(layers, source, { ...piste, ...look }, type, zoom);
      assert.ok(as.length);
      assert.deepEqual(drawnBy(layers, source, { ...park, ...look }, type, zoom), over(as));
    }
    // Close up only its name is of the runs themselves.
    assert.deepEqual(drawnBy(layers, "ski-runs", { ...park, ...look }, "LineString"), ["ski-park-names"]);
    assert.deepEqual(drawnBy(layers, "ski-runs", { ...park, ...look }, "Polygon"), ["ski-park-area-names"]);
  }
  const ids = layers.map((l) => l.id);
  assert.equal(new Set(ids).size, ids.length);
  // One without a known status hides no piste's, nor its place under the pointer, which finds the one on top.
  const inOrder = (...some) =>
    assert.deepEqual(
      some,
      ids.filter((id) => some.includes(id)),
    );
  inOrder("ski-wide-arrows-pale", "ski-park-wide-pale", "ski-wide-closed", "ski-wide-open", "ski-park-wide-closed");
  inOrder("ski-far-pale-line", "ski-park-far-pale-line", "ski-far-closed-line", "ski-park-far-closed-line");
  assert.ok(WIDE_HIT.every((id) => ids.includes(id)));
});

test("a sledge run is a line with its name: dashed only when closed, with an edge when its status is known", () => {
  const trails = trailStyle(style);
  const { layers } = wideStyle(trails, "light");
  const drawn = (more) =>
    drawnBy(layers, "ski-runs", { use: "sled", lr: "at/x", ...more }, "LineString", 14, trails.defs);
  const name = "ski-sled-names";
  assert.deepEqual(drawn({ state: "open" }), ["ski-runs-open", "ski-runs", name]);
  assert.deepEqual(drawn({ state: "closed" }), ["ski-runs-open", "ski-runs-dashed", name]);
  assert.deepEqual(drawn({ state: "unknown" }), ["ski-runs", name]);
  assert.deepEqual(drawn({}), ["ski-runs", name]);
  assert.deepEqual(drawn({ lr: undefined }), ["ski-runs"]);
  // An off-piste run stays dashed, and has no edge when closed.
  assert.deepEqual(drawn({ use: "downhill", difficulty: "freeride", state: "closed" }), [
    "ski-runs-dashed",
    "ski-run-names",
  ]);
});

test("a lit piste or snow park has a frame under every shape, one without lights neither", () => {
  const { layers } = withLights(withArrows(wideStyle(style, "light"), "light"));
  const ids = layers.map((l) => l.id);
  const lights = (properties) =>
    drawnBy(layers, "ski-wide", { lr: "at/x", ...properties }, "Polygon").filter((id) => id.startsWith("ski-lit"));
  for (const use of ["downhill", "snow_park"]) {
    assert.deepEqual(lights({ use, lit: true }), ["ski-lit-rim", "ski-lit-frame"]);
    assert.deepEqual(lights({ use }), []);
  }
  const shapes = ids.filter((id) => /^ski-(park-)?(far|wide)-/.test(id));
  assert.ok(shapes.every((id) => ids.indexOf(id) > ids.indexOf("ski-lit-frame")));
  assert.ok(ids.indexOf("ski-lit-lamps") < ids.indexOf("ski-run-names"));
});

test("the lamps: halfway along each lit line, none for the others, nor two side by side", () => {
  const places = (...runs) => lampPoints(runs).map((f) => metres([f.geometry.coordinates])[0].map(Math.round));
  const lit = (item, points, more) => piste(item, "easy", points, { lit: true, ...more });
  assert.deepEqual(places(lit("a", MAIN), piste("b", "easy", BRANCH)), [[0, 0]]);
  const beside = MAIN.map(([x, y]) => [x, y + 50]);
  assert.equal(places(lit("a", MAIN), lit("b", beside), lit("c", BRANCH, { use: "snow_park" })).length, 2);
  const square = [
    [-50, 100],
    [150, 100],
    [150, 200],
    [-50, 200],
  ];
  assert.deepEqual(places(area("a", "easy", square, { lit: true })), [[50, 150]]);
  assert.equal(places(area("a", "easy", square, { lit: true }), lit("b", BRANCH)).length, 1);
  assert.equal(places(lit("a", MAIN, { use: "nordic" }), lit("b", MAIN, { lr: undefined })).length, 0);
});

test("an area is lit when most of its piste's lines in it are", () => {
  const round = [
    [-600, -100],
    [600, -100],
    [600, 100],
    [-600, 100],
  ];
  const short = [
    [-100, 50],
    [100, 50],
  ];
  const isLit = (...lines) => Boolean(wideFeatures([area("a", "easy", round), ...lines])[0].properties.lit);
  assert.equal(isLit(piste("a", "easy", MAIN, { lit: true }), piste("a", "easy", short)), true);
  assert.equal(isLit(piste("a", "easy", MAIN), piste("a", "easy", short, { lit: true })), false);
  assert.equal(isLit(piste("b", "easy", MAIN, { lit: true })), false);
});

test("an area mapped as lit isn't when all its piste's lines are mapped as not", () => {
  const of = (feature, osmLit) => ({ ...feature, osmLit });
  const square = [
    [0, 0],
    [100, 0],
    [100, 100],
  ];
  const lit = of(area("a", "easy", square), true);
  const line = (osmLit, item = "a") => of(piste(item, "easy", MAIN), osmLit);
  assert.deepEqual(wronglyLit([lit, line(false), line(false)]), [lit]);
  for (const lines of [
    [],
    [line(undefined)],
    [line(false), line(undefined)],
    [line(false), line(true)],
    [line(false, "b")],
  ])
    assert.deepEqual(wronglyLit([lit, ...lines]), []);
  assert.deepEqual(wronglyLit([of(area("a", "easy", square), undefined), line(false)]), []);
});

test("a lift people ride both ways has arrowheads both ways", () => {
  const { layers } = withArrows(wideStyle(style, "light"), "light");
  const icon = JSON.stringify(layers.find((l) => l.id === "ski-lift-arrows").layout["icon-image"]);
  for (const name of ["ink", "status-open", "status-closed"])
    assert.ok(
      icon.includes(`[["get","two_way"],true],"arrow-light-${name}-two-way","arrow-light-${name}"]`.slice(1)),
      name,
    );
});
