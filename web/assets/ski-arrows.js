// Which way a piste and a lift go: chevrons along a piste, across its whole width in a shade of its colour or, further
// out than its shape is drawn (FROM_ZOOM), small white ones, arrowheads along a lift. A piste's line
// is drawn the way it's skied in OpenStreetMap (of those that drop 8 m or more, about 98% go down, the rest are short
// links), a lift's is turned to go up (skiFeatures). On the site's 2D maps only, as the shapes are
// (ski-wide.js).

import { boxOf, FROM_ZOOM, inside, isPiste, keyed } from "./ski-wide.js";

const COLOURS = ["grey", "piste-green", "piste-blue", "piste-red", "piste-black", "piste-other"];
const HEADS = ["ink", "status-open", "status-closed"];
const FROM = 12;
const SIZE = 16; // px, at icon-size 1
const SHADE = { light: 0.5, dark: 0.38 }; // how much lighter than its piste
const image = (theme, colour) => `arrow-${theme}-${colour}`;

/** The style with their layers in it, under the names (assets/ski-style.json's form, its "@names" still in it). */
export function withArrows(style, theme) {
  const colors = style.colors[theme];
  const layer = (id, source, spacing, sizes, filter, icon, opacity) => ({
    id,
    type: "symbol",
    source,
    minzoom: FROM,
    filter,
    layout: {
      "symbol-placement": "line",
      "symbol-spacing": spacing,
      "icon-image": icon,
      "icon-size": ["interpolate", ["linear"], ["zoom"], ...sizes],
      "icon-rotation-alignment": "map",
      // Wherever they fall, and in no name's way.
      "icon-allow-overlap": true,
      "icon-ignore-placement": true,
      "icon-padding": 0,
    },
    paint: { "icon-opacity": opacity },
  });
  const chevrons = COLOURS.flatMap((c) => [colors[c], image(theme, c)]);
  const arrows = [
    layer(
      "ski-run-arrows",
      "ski-runs",
      60,
      [FROM, 0.5, 14, 0.75, 16, 1.1],
      ["all", "@isLine", "@downhill", ["!", "@offPiste"], ["!", "@tunnel"], ["!", "@unlisted"]],
      ["match", ["to-string", ["to-color", "@runColor"]], ...keyed(chevrons), image(theme, "piste-other")],
      "@fade",
    ),
    layer(
      "ski-lift-arrows",
      "ski-lifts",
      90,
      [FROM, 0.6, 14, 0.8, 16, 1],
      ["all", ["!", "@gone"], ["!", "@tunnel"], ["!", "@unlisted"]],
      [
        "match",
        "@look",
        "open",
        image(theme, "status-open"),
        "closed",
        image(theme, "status-closed"),
        image(theme, "ink"),
      ],
      "@liftBase",
    ),
  ];
  arrows[0].maxzoom = FROM_ZOOM;
  // Those across a piste right over the shapes that look as its own, as an open piste covers a closed one, and under the
  // relief as they are: more of them from closer up (`rank`).
  const across = (look, filter, colour, opacity) => ({
    id: `ski-wide-arrows-${look}`,
    type: "fill",
    source: "ski-wide-arrows",
    minzoom: FROM_ZOOM,
    filter: ["all", filter, ["<=", ["get", "rank"], ["step", ["zoom"], 0, 13.6, 1, 14.8, 2]]],
    metadata: { "under-relief": true },
    paint: { "fill-color": colour, "fill-opacity": opacity },
  });
  const lighter = ["interpolate", ["linear"], ["case", "@blackPiste", 0.45, SHADE[theme]], 0, "@runColor", 1, "#fff"];
  const layers = style.layers.flatMap((layer) => {
    if (layer.id === "ski-run-names") return [...arrows, layer];
    if (layer.id === "ski-wide-pale")
      return [layer, across("pale", ["any", ["==", "@look", "unknown"], ["==", "@look", ""]], lighter, "@fade")];
    if (layer.id === "ski-wide-closed-edge")
      return [layer, across("closed", "@closed", "@areaEdge", ["*", "@fade", 0.5])];
    if (layer.id === "ski-wide-open-band") return [layer, across("open", ["==", "@look", "open"], lighter, "@fade")];
    return [layer];
  });
  return { ...style, layers };
}

/** Their images: a piste's chevron white on an edge in its colour, a lift's arrowhead in its status's. */
export function addArrows(map, style, theme) {
  const ratio = 3;
  const colors = style.colors[theme];
  for (const name of [...COLOURS, ...HEADS]) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = SIZE * ratio;
    const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext("2d"));
    ctx.scale(ratio, ratio);
    ctx.lineCap = ctx.lineJoin = "round";
    const stroke = (/** @type {string} */ colour, /** @type {number} */ width) => {
      ctx.strokeStyle = colour;
      ctx.lineWidth = width;
      ctx.stroke();
    };
    ctx.beginPath();
    if (HEADS.includes(name)) {
      ctx.moveTo(2.5, 3.5);
      ctx.lineTo(14, 8);
      ctx.lineTo(2.5, 12.5);
      ctx.lineTo(5.5, 8);
      ctx.closePath();
      stroke(colors.casing, 3.5);
      ctx.fillStyle = colors[name];
      ctx.fill();
      stroke(colors[name], 1);
    } else {
      ctx.moveTo(5.5, 3.5);
      ctx.lineTo(10.5, 8);
      ctx.lineTo(5.5, 12.5);
      stroke(colors[name], 5);
      stroke("#fff", 2.2);
    }
    map.addImage(image(theme, name), ctx.getImageData(0, 0, canvas.width, canvas.height), { pixelRatio: ratio });
  }
}

const M_PER_DEG = 111_320;
const EVERY_M = 70; // from FROM_ZOOM every fourth, a zoom on every other
const LOOK_M = 20; // its direction, between the points this far before and after
const ARM_M = 70; // no longer, on a very wide piste
const CROOKED = 1.5; // an arm this many times as long as it would be on a straight piste
const THICK_M = [8, 20];
const [BACK, OUT] = [0.62, 0.78]; // the arms' direction: back along the piste, out to its sides

/** @typedef {[number, number]} XY metres east and north of a corner of the map */

/** The edges of an area an arm could reach from a point. @param {XY} p @param {XY[][]} rings @returns {[XY, XY][]} */
function edgesNear([x, y], rings) {
  const far = 2 * ARM_M;
  const near = [];
  for (const ring of rings) {
    for (let i = 1; i < ring.length; i++) {
      const [a, b] = [ring[i - 1], ring[i]];
      if (a[0] < x - far && b[0] < x - far) continue;
      if (a[0] > x + far && b[0] > x + far) continue;
      if (a[1] < y - far && b[1] < y - far) continue;
      if (a[1] > y + far && b[1] > y + far) continue;
      near.push(/** @type {[XY, XY]} */ ([a, b]));
    }
  }
  return near;
}

/** How far to the edge of an area, from inside it. @param {XY} from @param {XY} way @param {[XY, XY][]} edges */
function toEdge(from, way, edges) {
  let least = Infinity;
  for (const [a, b] of edges) {
    const [ax, ay] = [a[0] - from[0], a[1] - from[1]];
    const [ex, ey] = [b[0] - a[0], b[1] - a[1]];
    const cross = way[0] * ey - way[1] * ex;
    if (!cross) continue;
    const along = (ax * ey - ay * ex) / cross;
    const on = (ax * way[1] - ay * way[0]) / cross;
    if (along >= 0 && on >= 0 && on <= 1 && along < least) least = along;
  }
  return least;
}

/**
 * The chevrons across the pistes, as areas from one edge of the piste's shape to the other, in that shape's look. Most
 * lines in an area have no status of their own, and not always its difficulty either: theirs is the area's on top.
 * @param {any[]} runs the tiles' (skiFeatures) @param {any[]} shapes theirs (wideFeatures)
 */
export function arrowFeatures(runs, shapes) {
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
  const out = [];
  /** @type {Map<any, XY[]>} */
  const placed = new Map();
  for (const f of runs) {
    if (f.geometry.type !== "LineString" || !isPiste(f)) continue;
    const all = byResort.get(f.properties.lr ?? "") ?? [];
    const key = same(f);
    const mine = all.filter((s) => s.key === key || (!f.properties.item && !s.shape.properties.band));
    if (!mine.length) continue;
    const line = f.geometry.coordinates;
    const points = line.map(metres);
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
      out.push({
        type: "Feature",
        properties: {
          ...under.shape.properties,
          rank: (i - (count >> 1)) % 4 === 0 ? 0 : (i - (count >> 1)) % 2 === 0 ? 1 : 2,
        },
        geometry: {
          type: "Polygon",
          coordinates: [ring.map(degrees)],
        },
      });
    }
  }
  return out;
}
