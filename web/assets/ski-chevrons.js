// The chevrons across the pistes' shapes (ski-shapes.js), worked out: ski-arrows.js draws them. Like the shapes, in a
// worker (ski-worker.js).

import { boxOf, inside, isPark, isPiste, parkFeatures, wideFeatures } from "./ski-shapes.js";

const M_PER_DEG = 111_320;
const EVERY_M = 70; // from FROM_ZOOM every fourth, a zoom on every other
const LOOK_M = 20; // its direction, between the points this far before and after
const ARM_M = 70; // no longer, on a very wide piste
const CROOKED = 1.5; // an arm this many times as long as it would be on a straight piste
const THICK_M = [8, 20];
const [BACK, OUT] = [0.62, 0.78]; // the arms' direction: back along the piste, out to its sides

// What the style and the marked one's layers (ski-mark.js) read of a shape: no more, as there are many chevrons.
const LOOK = ["use", "difficulty", "conv", "lr", "state", "item", "sled", "way"];

/** @typedef {[number, number]} XY metres east and north of a corner of the map */

/** The edges of an area an arm could reach from a point, each as four numbers in a row. @param {XY} p @param {XY[][]} rings */
function edgesNear([x, y], rings) {
  const far = 2 * ARM_M;
  const [x0, y0, x1, y1] = [x - far, y - far, x + far, y + far];
  const near = [];
  for (const ring of rings) {
    for (let i = 1; i < ring.length; i++) {
      const a = ring[i - 1];
      const b = ring[i];
      if (a[0] < x0 && b[0] < x0) continue;
      if (a[0] > x1 && b[0] > x1) continue;
      if (a[1] < y0 && b[1] < y0) continue;
      if (a[1] > y1 && b[1] > y1) continue;
      near.push(a[0], a[1], b[0], b[1]);
    }
  }
  return near;
}

/** How far to the edge of an area, from inside it. @param {XY} from @param {XY} way @param {number[]} edges */
function toEdge(from, way, edges) {
  const x = from[0];
  const y = from[1];
  const dx = way[0];
  const dy = way[1];
  let least = Infinity;
  for (let i = 0; i < edges.length; i += 4) {
    const ax = edges[i] - x;
    const ay = edges[i + 1] - y;
    const ex = edges[i + 2] - edges[i];
    const ey = edges[i + 3] - edges[i + 1];
    const cross = dx * ey - dy * ex;
    if (!cross) continue;
    const along = (ax * ey - ay * ex) / cross;
    const on = (ax * dy - ay * dx) / cross;
    if (along >= 0 && on >= 0 && on <= 1 && along < least) least = along;
  }
  return least;
}

/**
 * The chevrons across the pistes, as areas from one edge of the piste's shape to the other, in that shape's look: a feature
 * for all of a shape's with the same `rank`, by which they show from further out or only from closer up. Most
 * lines in an area have no status of their own, and not always its difficulty either: theirs is the area's on top.
 * @param {any[]} runs the tiles' (skiFeatures) @param {any[]} shapes theirs (wideFeatures)
 * @param {(f: any) => boolean} which the runs to make them for
 */
export function arrowFeatures(runs, shapes, which = isPiste) {
  const same = ({ properties: p }) => `${p.lr}|${p.item}|${p.difficulty}`;
  // An area before a band, and the one drawn on top before the others.
  const onTop = ({ properties: p }) => (p.band ? 0 : 10) + (p.state === "open" ? 2 : p.item ? 1 : 0);
  // In metres, as if all were at one latitude: near enough for what one map shows.
  const k = Math.cos(((shapes[0]?.geometry.coordinates[0][0][1] ?? 0) * Math.PI) / 180);
  const metres = (/** @type {number[]} */ [lon, lat]) => /** @type {XY} */ ([lon * M_PER_DEG * k, lat * M_PER_DEG]);
  const degrees = (/** @type {number[]} */ [x, y]) => [x / M_PER_DEG / k, y / M_PER_DEG];
  /** @type {Map<string, { shape: any, key: string, box: number[], rings: XY[][] }[]>} */
  const byResort = new Map();
  for (const shape of shapes.toSorted((a, b) => onTop(b) - onTop(a))) {
    const rings = shape.geometry.coordinates.map((ring) => ring.map(metres));
    const lr = shape.properties.lr ?? "";
    const list = byResort.get(lr) ?? byResort.set(lr, []).get(lr);
    list?.push({ shape, key: same(shape), box: boxOf(rings[0]), rings });
  }
  /** @type {Map<any, number[][][][][]>} */
  const made = new Map();
  /** @type {Map<any, XY[]>} */
  const placed = new Map();
  for (const f of runs) {
    if (f.geometry.type !== "LineString" || !which(f)) continue;
    const all = byResort.get(f.properties.lr ?? "") ?? [];
    const key = same(f);
    /** @type {XY[]} */
    const points = f.geometry.coordinates.map(metres);
    const [x0, y0, x1, y1] = boxOf(points);
    const mine = all.filter(
      ({ shape, key: k, box }) =>
        box[0] < x1 &&
        box[2] > x0 &&
        box[1] < y1 &&
        box[3] > y0 &&
        (k === key || (!f.properties.item && !shape.properties.band)),
    );
    if (!mine.length) continue;
    const ends = [0];
    for (let i = 1; i < points.length; i++)
      ends.push(ends[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
    const length = ends[ends.length - 1];
    /** @returns {XY} */
    const at = (/** @type {number} */ m) => {
      const i = Math.max(
        1,
        ends.findIndex((end) => end >= Math.min(m, length)),
      );
      const share = (Math.max(0, Math.min(m, length)) - ends[i - 1]) / (ends[i] - ends[i - 1] || 1);
      const [a, b] = [points[i - 1], points[i]];
      return [a[0] + (b[0] - a[0]) * share, a[1] + (b[1] - a[1]) * share];
    };
    const count = Math.round(length / EVERY_M);
    for (let i = 0; i < count; i++) {
      const m = ((i + 0.5) * length) / count;
      const on = at(m);
      const [a, b] = [at(m - LOOK_M), at(m + LOOK_M)];
      const step = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (!step) continue;
      const way = [(b[0] - a[0]) / step, (b[1] - a[1]) / step];
      const [x, y] = on;
      const under = mine.find(
        ({ box, rings }) => x > box[0] && x < box[2] && y > box[1] && y < box[3] && inside(on, rings),
      );
      if (!under) continue;
      const edges = edgesNear(on, under.rings);
      // In the middle of the piste, which its line often isn't.
      const [left, right] = [1, -1].map((side) => Math.min(ARM_M, toEdge(on, [-way[1] * side, way[0] * side], edges)));
      const aside = (left - right) / 2;
      const tip = /** @type {XY} */ ([on[0] - way[1] * aside, on[1] + way[0] * aside]);
      const others = placed.get(under.shape) ?? placed.set(under.shape, []).get(under.shape) ?? [];
      // Two lines side by side in one area, or one going on from another: not one chevron on the other.
      if (others.some((p) => Math.hypot(p[0] - tip[0], p[1] - tip[1]) < EVERY_M * 0.6)) continue;
      const arms = [1, -1].map(
        (side) => /** @type {XY} */ ([-way[0] * BACK - way[1] * OUT * side, -way[1] * BACK + way[0] * OUT * side]),
      );
      const reach = (/** @type {XY} */ from) => arms.map((arm) => Math.min(ARM_M, toEdge(from, arm, edges)));
      const front = reach(tip);
      // Not where the piste bends, widens or meets another, which would leave it crooked.
      if (Math.max(...front) > (CROOKED * (left + right)) / 2 / OUT) continue;
      const thick = Math.max(THICK_M[0], Math.min(THICK_M[1], (front[0] + front[1]) * 0.17));
      const notch = /** @type {XY} */ ([tip[0] - way[0] * thick, tip[1] - way[1] * thick]);
      if (!inside(notch, under.rings)) continue;
      const back = reach(notch);
      const end = (/** @type {XY} */ from, /** @type {number} */ side, /** @type {number} */ far) => [
        from[0] + arms[side][0] * far,
        from[1] + arms[side][1] * far,
      ];
      const ring = [
        tip,
        end(tip, 0, front[0]),
        end(notch, 0, back[0]),
        notch,
        end(notch, 1, back[1]),
        end(tip, 1, front[1]),
        tip,
      ];
      others.push(tip);
      const rank = (i - (count >> 1)) % 4 === 0 ? 0 : (i - (count >> 1)) % 2 === 0 ? 1 : 2;
      const ranks = made.get(under.shape) ?? made.set(under.shape, [[], [], []]).get(under.shape);
      ranks?.[rank].push([ring.map(degrees)]);
    }
  }
  return [...made].flatMap(([shape, ranks]) => {
    const look = Object.fromEntries(
      LOOK.filter((name) => name in shape.properties).map((n) => [n, shape.properties[n]]),
    );
    return ranks.flatMap((coordinates, rank) =>
      coordinates.length
        ? [{ type: "Feature", properties: { ...look, rank }, geometry: { type: "MultiPolygon", coordinates } }]
        : [],
    );
  });
}

/** @typedef {[number, number, number, number]} Box west, south, east, north */
/**
 * What a map asks for: the runs new to it since the last time, those whose properties have changed (by their number, in
 * the order they came), and the box to answer for.
 * @typedef {{ add: any[], change: [number, any][], box: Box }} Ask
 */

/**
 * The shapes and chevrons of a map's pistes, and those of its snow parks, kept from one ask to the next. All are worked out, as each depends on
 * those round it, but only those in the box are given: MapLibre copies what it's given on the page's own thread.
 * @returns {(ask: Ask) => { wide: any[], arrows: any[] }}
 */
export function shapeMaker() {
  /** @type {any[]} */
  const runs = [];
  /** @type {{ wide: [any, number[]][], arrows: [any, number[]][] } | null} */
  let known = null;
  return ({ add, change, box }) => {
    for (const f of add) runs.push(f);
    for (const [i, properties] of change) runs[i].properties = properties;
    if (!known || add.length || change.length) {
      const wide = wideFeatures(runs);
      const boxed = (/** @type {any} */ f) => {
        const { type, coordinates } = f.geometry;
        return /** @type {[any, number[]]} */ ([f, boxOf(type === "Polygon" ? coordinates[0] : coordinates.flat(2))]);
      };
      const parks = parkFeatures(runs);
      const arrows = [...arrowFeatures(runs, wide), ...arrowFeatures(runs, parks, isPark)];
      known = { wide: [...wide, ...parks].map(boxed), arrows: arrows.map(boxed) };
    }
    const near = (/** @type {[any, number[]][]} */ all) =>
      all.filter(([, b]) => b[0] < box[2] && b[2] > box[0] && b[1] < box[3] && b[3] > box[1]).map(([f]) => f);
    return { wide: near(known.wide), arrows: near(known.arrows) };
  };
}
