// Which pistes and snow parks have lights (DEVELOPMENT.md "Pistes as shapes"): a yellow frame round their shapes, and from
// closer up a lamp halfway along each line. On the site's maps only, as the shapes are (ski-wide.js). Lights say nothing of whether it's
// open tonight.

import { boxOf, inside, isPark, isPiste } from "./ski-shapes.js";
import { FROM_ZOOM } from "./ski-wide.js";

const LAMP_ZOOM = 14;
// The frame's dark rim keeps it apart from light land, also for those who hardly see the yellow. Widths are in px, half
// of each under the shape.
const FRAME = [
  { id: "ski-lit-rim", colour: "#4a3b00", width: 11.5 },
  { id: "ski-lit-frame", colour: "#ffc800", width: 9 },
];
const LAMP = "ski-lamp";
export const LAMPS = "ski-lamps"; // their source
const APART_M = 70;
const M_PER_DEG = 111_320;
const SIZE = 20; // px

/** The style with their layers in it (assets/ski-style.json's form, its "@names" still in it). */
export function withLights(style) {
  const lit = ["all", ["==", ["get", "lit"], true], ["!", "@unlisted"]];
  // Under all the shapes, so that lit ones side by side have one frame round them.
  const frames = FRAME.map(({ id, colour, width }) => ({
    id,
    type: "line",
    source: "ski-wide",
    filter: lit,
    minzoom: FROM_ZOOM,
    metadata: { "under-relief": true },
    layout: { "line-join": "round", "line-cap": "round" },
    paint: { "line-color": colour, "line-width": width, "line-opacity": "@fade" },
  }));
  const lamps = {
    id: "ski-lit-lamps",
    type: "symbol",
    source: LAMPS,
    minzoom: LAMP_ZOOM,
    layout: {
      "icon-image": LAMP,
      // In no name's way.
      "icon-allow-overlap": true,
      "icon-ignore-placement": true,
    },
    paint: { "icon-opacity": "@fade" },
  };
  const first = style.layers.findIndex((layer) => /^ski-(far|wide)-/.test(layer.id));
  const layers = style.layers.toSpliced(first, 0, ...frames);
  layers.splice(
    layers.findIndex((layer) => layer.id === "ski-run-names"),
    0,
    lamps,
  );
  return { ...style, layers };
}

/**
 * The areas mapped as lit whose piste's own lines are all mapped as not: the lines decide, being drawn where it goes, and
 * the two contradict each other on a few (SkiWelt's Gampenkogelabfahrt II). A line that doesn't say contradicts nothing.
 * @param {any[]} runs the ski-runs source's features, with `osmLit`: OpenStreetMap's own, true, false or undefined
 */
export function wronglyLit(runs) {
  const key = ({ properties: p }) => p.item ?? (p.lr && p.name ? `${p.lr}|${p.name}` : null);
  /** @type {Map<string, boolean>} */
  const dark = new Map(); // by its piste: whether all its lines are
  for (const f of runs) {
    const piste = f.geometry.type === "LineString" && isPiste(f) ? key(f) : null;
    if (piste) dark.set(piste, (dark.get(piste) ?? true) && f.osmLit === false);
  }
  return runs.filter((f) => f.geometry.type === "Polygon" && f.osmLit && dark.get(key(f)));
}

/**
 * Where the lamps are: halfway along each lit line, but not right beside another's, and in each lit area without one. Worked out here, as MapLibre cuts a
 * line at its tiles' edges and leaves some without.
 * @param {any[]} runs the ski-runs source's features
 */
export function lampPoints(runs) {
  const lit = runs.filter((f) => f.properties.lit && f.properties.lr && (isPiste(f) || isPark(f)));
  const out = [];
  const cells = new Map();
  const place = (/** @type {number[]} */ at, /** @type {any} */ f) => {
    const k = Math.cos((at[1] * Math.PI) / 180);
    const [x, y] = [(at[0] * k * M_PER_DEG) / APART_M, (at[1] * M_PER_DEG) / APART_M];
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++)
        for (const [u, v] of cells.get(`${Math.floor(x) + i},${Math.floor(y) + j}`) ?? [])
          if (Math.hypot(u - x, v - y) < 1) return;
    const key = `${Math.floor(x)},${Math.floor(y)}`;
    cells.set(key, [...(cells.get(key) ?? []), [x, y]]);
    out.push({ type: "Feature", geometry: { type: "Point", coordinates: at }, properties: { lr: f.properties.lr } });
  };
  for (const f of lit) if (f.geometry.type === "LineString") place(halfway(f.geometry.coordinates), f);
  for (const f of lit) {
    if (f.geometry.type !== "Polygon") continue;
    const rings = f.geometry.coordinates;
    const [west, south, east, north] = boxOf(rings[0]);
    const has = out.some(({ geometry: { coordinates: p } }) => {
      return p[0] > west && p[0] < east && p[1] > south && p[1] < north && inside(p, rings);
    });
    if (!has) place(within(rings, (south + north) / 2), f);
  }
  return out;
}

/** The middle of an area's widest part at this latitude. @param {number[][][]} rings @param {number} y */
function within(rings, y) {
  const crossed = rings
    .flatMap((ring) =>
      ring.slice(1).flatMap((b, i) => {
        const a = ring[i];
        return a[1] > y !== b[1] > y ? [a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0])] : [];
      }),
    )
    .sort((a, b) => a - b);
  let best = [rings[0][0][0], rings[0][0][0]];
  for (let i = 1; i < crossed.length; i += 2)
    if (crossed[i] - crossed[i - 1] > best[1] - best[0]) best = [crossed[i - 1], crossed[i]];
  return [(best[0] + best[1]) / 2, y];
}

/** @param {number[][]} line */
export function halfway(line) {
  const k = Math.cos((line[0][1] * Math.PI) / 180);
  const steps = line.slice(1).map((b, i) => Math.hypot((b[0] - line[i][0]) * k, b[1] - line[i][1]));
  let left = steps.reduce((sum, s) => sum + s, 0) / 2;
  for (const [i, step] of steps.entries()) {
    if (left <= step && step) {
      const [a, b] = [line[i], line[i + 1]];
      return [0, 1].map((n) => a[n] + ((b[n] - a[n]) * left) / step);
    }
    left -= step;
  }
  return line[0].slice(0, 2);
}

/** The lamp's image: a bulb on a dark disc, the same in both themes. */
export function addLamp(map) {
  const ratio = 3;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIZE * ratio;
  const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext("2d"));
  ctx.scale(ratio, ratio);
  const disc = (/** @type {string} */ colour, /** @type {number} */ y, /** @type {number} */ radius) => {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.arc(SIZE / 2, y, radius, 0, 2 * Math.PI);
    ctx.fill();
  };
  disc("#fff", 10, 9);
  disc("#1e2a44", 10, 8);
  disc("#ffd84d", 8.6, 3.7);
  ctx.fillRect(8.3, 11.4, 3.4, 2);
  ctx.fillStyle = "#fff";
  ctx.fillRect(8.5, 14, 3, 1.3);
  map.addImage(LAMP, ctx.getImageData(0, 0, canvas.width, canvas.height), { pixelRatio: ratio });
}
