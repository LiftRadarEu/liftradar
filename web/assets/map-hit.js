// What the pointer is on, on a map: the nearest within reach rather than only what's exactly under it, as a lift is a
// line 3 px wide. A finger reaches further than a mouse.

import { MARKS } from "./lift-marks.js";

const REACH = { mouse: 6, finger: 14 };

// A tap sends mouse events too, after its own pointer events: those say what it was.
let finger = false;
if (globalThis.window && !window.PRERENDER) {
  for (const type of ["pointerdown", "pointermove"])
    addEventListener(type, (e) => (finger = /** @type {PointerEvent} */ (e).pointerType !== "mouse"), true);
}
export const byFinger = () => finger;

/** @typedef {{ x: number, y: number }} XY */

/** @param {XY} p @param {XY} a @param {XY} b the distance from p to the line from a to b */
export function toSegment(p, a, b) {
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const along = ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1);
  const share = Math.max(0, Math.min(1, along));
  return Math.hypot(p.x - a.x - share * dx, p.y - a.y - share * dy);
}

/** @param {XY} p @param {XY[]} line */
const toLine = (p, line) =>
  line.length < 2
    ? Math.hypot(p.x - line[0].x, p.y - line[0].y)
    : Math.min(...line.slice(1).map((b, i) => toSegment(p, line[i], b)));

/** @param {XY} p @param {XY[][]} rings */
const inside = (p, rings) =>
  rings.reduce(
    (odd, ring) =>
      ring.reduce((o, a, i) => {
        const b = ring[(i + 1) % ring.length];
        return a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x ? !o : o;
      }, odd),
    false,
  );

/**
 * How far p is from a geometry on the screen, in px. An area counts as at least half the reach away, so that a lift
 * across a piste can be picked from beside its line.
 * @param {XY} p @param {import("geojson").Geometry} geometry @param {(at: number[]) => XY} project
 * @param {number} reach @returns {number}
 */
export function distanceTo(p, geometry, project, reach) {
  const line = (/** @type {number[][]} */ c) => c.map(project);
  const area = (/** @type {number[][][]} */ c) => {
    const rings = c.map(line);
    return inside(p, rings) ? reach / 2 : Math.max(reach / 2, Math.min(...rings.map((ring) => toLine(p, ring))));
  };
  switch (geometry.type) {
    case "Point":
      return toLine(p, [project(geometry.coordinates)]);
    case "LineString":
      return toLine(p, line(geometry.coordinates));
    case "MultiLineString":
      return Math.min(...geometry.coordinates.map((c) => toLine(p, line(c))));
    case "Polygon":
      return area(geometry.coordinates);
    case "MultiPolygon":
      return Math.min(...geometry.coordinates.map(area));
    default:
      return reach;
  }
}

/**
 * The feature of these layers nearest to the point, or null with none within reach; of two as near, the one on top. A
 * lift's badge comes first anywhere on it, as it covers what's under it.
 * @param {import("maplibre-gl").Map} map @param {string[]} layers @param {import("maplibre-gl").Point} point
 */
export function nearest(map, layers, point, reach = finger ? REACH.finger : REACH.mouse) {
  const shown = layers.filter((id) => map.getLayer(id));
  if (shown.includes(MARKS)) {
    const [badge] = map.queryRenderedFeatures(point, { layers: [MARKS] });
    if (badge) return badge;
  }
  const box = /** @type {[[number, number], [number, number]]} */ ([
    [point.x - reach, point.y - reach],
    [point.x + reach, point.y + reach],
  ]);
  const project = (/** @type {number[]} */ [lon, lat]) => map.project([lon, lat]);
  /** @type {import("maplibre-gl").MapGeoJSONFeature | null} */
  let best = null;
  let least = Infinity;
  for (const f of map.queryRenderedFeatures(box, { layers: shown })) {
    const distance = distanceTo(point, f.geometry, project, reach);
    if (distance < least) [best, least] = [f, distance];
  }
  return best;
}
