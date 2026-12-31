// The pistes as shapes (DEVELOPMENT.md "Pistes as shapes"): each as its area on the map or, where it has none, as a
// band about as wide as a piste. Filled when open, striped when closed, pale without a known status. Further out than
// zoom 13, where such a band is a few pixels or less, a line of about that width in the same colours, dashed across when
// closed. Off-piste runs, tunnels and the trails that aren't pistes stay the lines of assets/ski-style.json. The phone
// apps read only that file, so they draw lines at every zoom.

export const FROM_ZOOM = 13;
const BAND_M = 30;
const HALF_M = BAND_M / 2;
const CURVE_STEP_M = 10; // the pieces a bend is drawn in, no shorter
const CURVE_TURN = 0.15; // nor turning less, in radians
const CORNER_M = 25; // how far from an area's corner it starts to round
const TAPER_M = 60; // a band gets as narrow as its piste's area over this length
const CELLS = 200; // per degree
const STEP_M = 10; // a line is cut where it enters an area in steps of this length
const MIN_PIECE_M = 40; // what's left of a line outside its area, when shorter, isn't drawn, unless it leads to another piste
const M_PER_DEG = 111_320;

const WIDE = ["all", "@downhill", ["!", "@offPiste"], ["!", "@tunnel"]];
const LINES = ["ski-runs-black", "ski-runs-shared", "ski-runs-open", "ski-runs", "ski-runs-dashed"];
const AREAS = ["ski-run-areas", "ski-run-area-edges"];
// What the pointer finds, besides the style's own layers: the shapes (open first) and the lines among them.
export const WIDE_HIT = [
  "ski-wide-open-band",
  ...["open", "closed", "pale"].flatMap((look) => [`ski-wide-${look}`, `ski-far-${look}`, `ski-far-${look}-line`]),
];

const edge = { "line-join": "round", "line-cap": "round" };
const is = (look) => ["==", "@look", look];
const COLOURS = ["grey", "piste-green", "piste-blue", "piste-red", "piste-black", "piste-other"];
// The shapes look see-through but aren't, as see-through ones add up to a darker colour where two pistes overlap: they
// are opaque, in their colour mixed with the land's, and lie under the map's relief (`under-relief`), whose shading and
// contours show on them. And a closed one's stripes and edge in dark mode, lighter to stand out from the land.
const mixed = (colour, share) => ["interpolate", ["linear"], ["*", share, 1], 0, colour, 1, "#fff"];
const LAND = { light: "#f1f2ee", dark: "#3b4562" };
const onLand = (theme, colour, share) => ["interpolate", ["linear"], ["*", share, 1], 0, colour, 1, LAND[theme]];
const OPEN_LAND = { light: 0.14, dark: 0 }; // a black one unmixed, or it would be grey
// An open black piste's edge: in dark mode light, to keep it apart from the land, and solid, as the relief's shading over
// it darkens it. The style's own is half see-through, for lines over the relief.
const BLACK_EDGE = { light: "@piste-black-edge", dark: "#eef1f7" };
const openEdge = (theme) => ["case", ["all", "@blackPiste", ["!", "@unlisted"]], BLACK_EDGE[theme], "@casing"];
const STRIPES_LIGHTER = { light: 0, dark: 0.35 };
const stripes = (theme, resolved) => `stripes-${theme}-${resolved}`;

/** The style with the shapes' layers in it (assets/ski-style.json's form, its "@names" still in it). */
export function wideStyle(style, theme) {
  const layers = [];
  for (const layer of style.layers) {
    if (layer.id === "ski-lifts-open") {
      const colors = style.colors[theme];
      layers.push(...farLayers(theme, colors, style.minZoom), ...wideLayers(theme, colors));
    }
    if (layer.id === "ski-lifts-open") {
      layers.push(liftEdge(layer, theme));
      continue;
    }
    // The style's own lines and areas only for what isn't drawn as shapes.
    const others = [...LINES, ...AREAS].includes(layer.id);
    layers.push(others ? { ...layer, filter: ["all", layer.filter, ["!", WIDE]] } : layer);
  }
  return { ...style, layers };
}

// A lift's edge says its status, as its stations do: green for an open one, and red under a closed one's dashes. In
// livelier colours than theirs, as it's thin and beside a black line, or in dark mode a white one.
const LIFT_EDGE = { light: ["#16a34a", "#e02424"], dark: ["#16a34a", "#e5484d"] };
const liftEdge = (layer, theme) => ({
  ...layer,
  filter: "@known",
  paint: {
    ...layer.paint,
    "line-color": ["match", "@look", "open", LIFT_EDGE[theme][0], "closed", LIFT_EDGE[theme][1], "@casing"],
    "line-width": ["+", "@liftWidth", 4],
  },
});

// Further out: the areas as from close up, and the lines about as wide as the bands are at FROM_ZOOM, thinner from
// further away. The areas of a look over its lines, as most areas have a line in them.
function farLayers(theme, colors, minZoom) {
  const base = { source: "ski-runs", minzoom: minZoom, maxzoom: FROM_ZOOM, metadata: { "under-relief": true } };
  /** @param {number | any[]} extra wider by this */
  const width = (extra = 0) => {
    const at = (w) => ["+", w, extra];
    return ["interpolate", ["linear"], ["zoom"], 9, at(2.8), 11, at(3.3), 12, at(3.8), FROM_ZOOM, at(4.6)];
  };
  const wide = Object.fromEntries(wideLayers(theme, colors).map((layer) => [layer.id.replace("ski-wide-", ""), layer]));
  const area = (name) => ({
    ...wide[name],
    ...base,
    id: `ski-far-${name}`,
    filter: ["all", wide[name].filter, WIDE, ["!", "@isLine"]],
  });
  const line = (name, filter, paint, cap = "round") => ({
    ...base,
    id: `ski-far-${name}`,
    type: "line",
    filter: ["all", filter, WIDE, "@isLine"],
    layout: { "line-join": "round", "line-cap": cap },
    paint: { "line-opacity": "@fade", "line-width": width(), ...paint },
  });
  const colour = (name) => wide[name].paint["fill-color"];
  return [
    line("pale-line", wide.pale.filter, { "line-color": colour("pale") }),
    area("pale"),
    line("closed-line", "@closed", { "line-color": colour("closed") }),
    line(
      "closed-dashes",
      "@closed",
      { "line-color": mixed("@areaEdge", STRIPES_LIGHTER[theme]), "line-dasharray": [0.6, 0.9] },
      "butt",
    ),
    area("closed"),
    area("stripes"),
    area("closed-edge"),
    area("open-edge"),
    line("open-line-edge", is("open"), {
      "line-color": wide["open-edge"].paint["line-color"],
      "line-width": width(["case", ["has", "shared"], 3, 1.6]),
    }),
    line("open-line", is("open"), { "line-color": colour("open") }),
    area("open"),
  ];
}

function wideLayers(theme, colors) {
  const base = { source: "ski-wide", minzoom: FROM_ZOOM, metadata: { "under-relief": true } };
  const colour = "@runColor";
  // The stripes of each colour; a closed black piste's are light in dark mode, as its edge is.
  const images = COLOURS.flatMap((c) => [colors[c], stripes(theme, c === "piste-black" ? "piste-black-area-edge" : c)]);
  return [
    {
      ...base,
      id: "ski-wide-pale",
      type: "fill",
      filter: ["any", is("unknown"), is("")],
      paint: {
        "fill-color": onLand(theme, "@areaEdge", ["case", is("unknown"), 0.7, 0.45]),
        "fill-opacity": "@fade",
      },
    },
    {
      ...base,
      id: "ski-wide-closed",
      type: "fill",
      filter: "@closed",
      paint: {
        "fill-color": onLand(theme, "@areaEdge", 0.85),
        "fill-opacity": "@fade",
      },
    },
    {
      ...base,
      id: "ski-wide-stripes",
      type: "fill",
      filter: "@closed",
      paint: {
        "fill-pattern": ["match", ["to-string", ["to-color", colour]], ...keyed(images), stripes(theme, "piste-other")],
        "fill-opacity": "@fade",
      },
    },
    {
      ...base,
      id: "ski-wide-closed-edge",
      type: "line",
      filter: "@closed",
      layout: edge,
      paint: {
        "line-color": mixed("@areaEdge", STRIPES_LIGHTER[theme]),
        "line-opacity": ["*", "@fade", 0.65],
        "line-width": 1,
      },
    },
    // The open ones' edges under all their fills, so that pistes that meet run into each other.
    {
      ...base,
      id: "ski-wide-open-edge",
      type: "line",
      filter: is("open"),
      layout: edge,
      paint: {
        "line-color": [
          "case",
          ["has", "shared"],
          ["let", "difficulty", ["get", "shared"], "@pisteColor"],
          openEdge(theme),
        ],
        "line-opacity": "@fade",
        "line-width": ["case", ["has", "shared"], 5, 3],
      },
    },
    {
      ...base,
      id: "ski-wide-open",
      type: "fill",
      filter: ["all", is("open"), ["!", ["has", "band"]]],
      paint: {
        "fill-color": onLand(theme, colour, ["case", "@blackPiste", 0, OPEN_LAND[theme]]),
        "fill-opacity": "@fade",
      },
    },
    // Where two areas meet, a thin line between them, but not between two of one piste (`joined`); not round the bands, which cross each other at every junction.
    {
      ...base,
      id: "ski-wide-open-between",
      type: "line",
      filter: ["all", is("open"), ["!", ["has", "band"]], ["!", ["has", "joined"]]],
      layout: edge,
      paint: { "line-color": openEdge(theme), "line-opacity": ["*", "@fade", 0.75], "line-width": 1 },
    },
    // The bands over that line, which would cut off one that comes out of an area.
    {
      ...base,
      id: "ski-wide-open-band",
      type: "fill",
      filter: ["all", is("open"), ["has", "band"]],
      paint: {
        "fill-color": onLand(theme, colour, ["case", "@blackPiste", 0, OPEN_LAND[theme]]),
        "fill-opacity": "@fade",
      },
    },
  ];
}

// "#1f6fd1" as the style's to-string gives a colour, "rgba(31,111,209,1)", each once.
export function keyed(pairs) {
  const out = [];
  const seen = new Set();
  for (let i = 0; i < pairs.length; i += 2) {
    const hex = pairs[i].length === 4 ? pairs[i].replace(/[^#]/g, "$&$&") : pairs[i];
    const [r, g, b] = [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16));
    const key = `rgba(${r},${g},${b},1)`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(key, pairs[i + 1]);
  }
  return out;
}

// The stripes' images: 2 px of colour and 5 of nothing, slanting up to the right.
export function addStripes(map, style, theme) {
  const ratio = 2;
  const size = 10 * ratio;
  for (const name of ["grey", "piste-green", "piste-blue", "piste-red", "piste-black-area-edge", "piste-other"]) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext("2d"));
    ctx.lineWidth = 2 * ratio;
    const draw = (colour, share) => {
      ctx.strokeStyle = colour;
      ctx.globalAlpha = share;
      for (const x of [-size, 0, size]) {
        ctx.beginPath();
        ctx.moveTo(x - size / 2, size * 1.5);
        ctx.lineTo(x + size * 1.5, -size / 2);
        ctx.stroke();
      }
    };
    draw(style.colors[theme][name], 1);
    draw("#fff", STRIPES_LIGHTER[theme]);
    map.addImage(stripes(theme, name), ctx.getImageData(0, 0, size, size), { pixelRatio: ratio });
  }
}

// The base map's paths, tracks and small roads, faint on the pistes and only a little fainter elsewhere: the layers go under the
// pistes (before these are added), and faint copies of them stay where they were.
const ROADS = ["highway_path", "highway_minor"];
const ROADS_ON_PISTES = 0.5;
export function dimRoads(map) {
  if (!map.getLayer("hillshade")) return;
  const layers = map.getStyle().layers;
  for (const id of ROADS) {
    const at = layers.findIndex((l) => l.id === id);
    if (at < 0) continue;
    const layer = layers[at];
    const copy = { ...layer, id: `${id}-faint`, paint: { ...layer.paint, "line-opacity": ROADS_ON_PISTES } };
    map.addLayer(copy, id);
    map.moveLayer(id, "hillshade");
  }
}

/** @param {number[]} point @param {number[][][]} rings */
export function inside([x, y], rings) {
  let odd = false;
  for (const ring of rings) {
    for (let i = 1; i < ring.length; i++) {
      const [a, b] = [ring[i - 1], ring[i]];
      if (a[1] > y !== b[1] > y && x < a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0])) odd = !odd;
    }
  }
  return odd;
}

export const boxOf = (points) => {
  const box = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, y] of points) {
    box[0] = Math.min(box[0], x);
    box[1] = Math.min(box[1], y);
    box[2] = Math.max(box[2], x);
    box[3] = Math.max(box[3], y);
  }
  return box;
};

const flat = (a, b, k) => Math.hypot((b[0] - a[0]) * k, b[1] - a[1]) * M_PER_DEG;

const lengthOf = (line, k) => line.slice(1).reduce((sum, p, i) => sum + flat(line[i], p, k), 0);

/** The parts of a line outside the areas. */
function outside(line, areas, k) {
  if (!areas.length) return [line];
  const pieces = [];
  let piece = [line[0]];
  let out = !areas.some((rings) => inside(line[0], rings));
  const close = () => {
    if (out && piece.length > 1) pieces.push(piece);
  };
  for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1], line[i]];
    const n = Math.max(1, Math.ceil(flat(a, b, k) / STEP_M));
    for (let s = 1; s <= n; s++) {
      const p = [a[0] + ((b[0] - a[0]) * s) / n, a[1] + ((b[1] - a[1]) * s) / n];
      const now = !areas.some((rings) => inside(p, rings));
      if (now !== out) {
        piece.push(p);
        close();
        piece = [p];
        out = now;
      } else if (s === n) piece.push(p);
    }
  }
  close();
  const isEnd = (c) => c[0] === line[0] || c[c.length - 1] === line[line.length - 1];
  return pieces.filter((c) => lengthOf(c, k) >= (isEnd(c) ? 3 : MIN_PIECE_M));
}

/** How much a line turns at b, in radians. */
function bend(a, b, c, k) {
  const [ux, uy, vx, vy] = [(b[0] - a[0]) * k, b[1] - a[1], (c[0] - b[0]) * k, c[1] - b[1]];
  return Math.abs(Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy));
}

// The tiles' lines are cut down to corners: a curve through the same points (centripetal Catmull-Rom, which doesn't
// swing out beside a short piece next to a long one). Only its shape is made up: every point of the tile is on it.
function curve(line, k) {
  const p = line.filter((q, i) => !i || flat(line[i - 1], q, k) > 1);
  if (p.length < 3) return p;
  const beyond = (a, b) => [2 * a[0] - b[0], 2 * a[1] - b[1]];
  const at = (i) => (i < 0 ? beyond(p[0], p[1]) : i < p.length ? p[i] : beyond(p[i - 1], p[i - 2]));
  const mix = (a, b, ta, tb, t) => a.map((v, d) => (v * (tb - t) + b[d] * (t - ta)) / (tb - ta));
  const out = [p[0]];
  for (let i = 1; i < p.length; i++) {
    const c = [at(i - 2), p[i - 1], p[i], at(i + 1)];
    const t = [0];
    for (let j = 1; j < 4; j++) t.push(t[j - 1] + Math.sqrt(Math.max(flat(c[j - 1], c[j], k), 1)));
    const turn = bend(c[0], c[1], c[2], k) + bend(c[1], c[2], c[3], k);
    const n = Math.min(12, Math.ceil(flat(c[1], c[2], k) / CURVE_STEP_M), Math.ceil(turn / CURVE_TURN));
    for (let s = 1; s < n; s++) {
      const u = t[1] + ((t[2] - t[1]) * s) / n;
      const a = [0, 1, 2].map((j) => mix(c[j], c[j + 1], t[j], t[j + 1], u));
      const b = [0, 1].map((j) => mix(a[j], a[j + 1], t[j], t[j + 2], u));
      out.push(mix(b[0], b[1], t[1], t[2], u));
    }
    out.push(p[i]);
  }
  return out;
}

/** An area with its corners cut round, but not those it shares with another (`fixed`), or there'd be gaps between them. */
function rounded(rings, k, fixed) {
  return rings.map((ring) => {
    const p = ring.slice(0, -1);
    if (p.length < 4) return ring;
    const out = [];
    p.forEach((b, i) => {
      const [a, c] = [p.at(i - 1), p[(i + 1) % p.length]];
      const [before, after] = [flat(a, b, k), flat(b, c, k)];
      if (fixed(b) || before < 2 || after < 2) {
        out.push(b);
        return;
      }
      const from = (q, length) => {
        const share = Math.min(0.5, CORNER_M / length);
        return [b[0] + (q[0] - b[0]) * share, b[1] + (q[1] - b[1]) * share];
      };
      const [start, end] = [from(a, before), from(c, after)];
      for (const t of [0, 0.25, 0.5, 0.75, 1]) {
        const [u, v, w] = [(1 - t) ** 2, 2 * t * (1 - t), t * t];
        out.push([u * start[0] + v * b[0] + w * end[0], u * start[1] + v * b[1] + w * end[1]]);
      }
    });
    return [...out, out[0]];
  });
}

/** How far a point is from a line, in metres, and how far along the line the nearest place is, from its nearer end. */
function near(point, line, k) {
  let best = Infinity;
  let along = 0;
  let place = 0;
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1];
    const dx = (line[i][0] - a[0]) * k;
    const dy = line[i][1] - a[1];
    const px = (point[0] - a[0]) * k;
    const py = point[1] - a[1];
    const square = dx * dx + dy * dy;
    const t = Math.max(0, Math.min(1, (px * dx + py * dy) / (square || 1)));
    const off = (px - t * dx) ** 2 + (py - t * dy) ** 2;
    const length = Math.sqrt(square);
    if (off < best) {
      best = off;
      place = along + t * length;
    }
    along += length;
  }
  best = Math.sqrt(best) * M_PER_DEG;
  place *= M_PER_DEG;
  along *= M_PER_DEG;
  return { off: best, fromEnd: Math.min(place, along - place) };
}

/** Whether a point is nearer than this to a line, round its i-th point. @param {number[]} point */
function within(point, line, i, metres, k) {
  const [x, y] = point;
  const most = (metres / M_PER_DEG) ** 2;
  for (let j = Math.max(1, i - 11); j <= Math.min(line.length - 1, i + 12); j++) {
    const a = line[j - 1];
    const dx = (line[j][0] - a[0]) * k;
    const dy = line[j][1] - a[1];
    const px = (x - a[0]) * k;
    const py = y - a[1];
    const t = Math.max(0, Math.min(1, (px * dx + py * dy) / (dx * dx + dy * dy || 1)));
    if ((px - t * dx) ** 2 + (py - t * dy) ** 2 < most) return true;
  }
  return false;
}

/** The two sides of a band along a line, without the loops of the inner one at a bend tighter than the band is wide.
 *  `widths`: the half widths it goes over to at its start and end, left and right. */
function sides(points, k, widths) {
  const half = HALF_M / M_PER_DEG;
  const normals = points.slice(1).map((p, i) => {
    const [dx, dy] = [(p[0] - points[i][0]) * k, p[1] - points[i][1]];
    const length = Math.hypot(dx, dy) || 1;
    return [-dy / length, dx / length];
  });
  const along = [0];
  points.slice(1).forEach((p, i) => {
    along.push(along[i] + flat(points[i], p, k));
  });
  const total = along[along.length - 1];
  const turning = points.some((p, i) => i > 1 && bend(points[i - 2], points[i - 1], p, k) > 0.1);
  return [1, -1].map((side, hand) =>
    points.flatMap((p, i) => {
      const [m, n] = [normals[Math.max(0, i - 1)], normals[Math.min(i, normals.length - 1)]];
      const [x, y] = [m[0] + n[0], m[1] + n[1]];
      const square = x * x + y * y;
      // Mitred, but no further out than 1.5 times the half width at a sharp bend.
      const scale = square < 0.01 ? 0 : Math.min(2 / square, 1.5 / Math.sqrt(square));
      const [ox, oy] = scale ? [x * scale, y * scale] : n;
      const share = [along[i], total - along[i]].reduce((least, from, end) => {
        const to = widths[end]?.[hand] ?? HALF_M;
        const wider = total < MIN_PIECE_M ? 0 : Math.min(1, from / TAPER_M);
        return Math.min(least, (to + (HALF_M - to) * wider) / HALF_M);
      }, 1);
      const q = [p[0] + (side * ox * half * share) / k, p[1] + side * oy * half * share];
      return turning && within(q, points, i, HALF_M * share * 0.96, k) ? [] : [q];
    }),
  );
}

/** How far an area goes to the left and right of the line that ends at its edge, up to half a band. */
function widthAt(points, last, areas, k) {
  const [p, from] = last ? [points[points.length - 1], points[points.length - 2]] : points;
  const length = flat(from, p, k) || 1;
  const [dx, dy] = [((p[0] - from[0]) * k) / length, (p[1] - from[1]) / length]; // into the area, a metre long
  const reach = (side) => {
    for (let m = 1; m < HALF_M; m++) {
      const q = [p[0] + (dx * 4 - dy * side * m) / k, p[1] + dy * 4 + dx * side * m];
      if (!areas.some((rings) => inside(q, rings))) return m;
    }
    return HALF_M;
  };
  return last ? [reach(1), reach(-1)] : [reach(-1), reach(1)];
}

/** A side from where it leaves what it starts in (a little before), or null when it never does. */
function leaving(side, covers, k) {
  // At a slant, a corner of the end can lie beyond the far edge of what it starts in.
  let entered = covers(side[0]);
  let gone = 0;
  for (let i = 1; i < side.length; i++) {
    const [a, b] = [side[i - 1], side[i]];
    const n = Math.ceil(flat(a, b, k) / 2) || 1;
    for (let s = 1; s <= n; s++) {
      const on = (step) => [a[0] + ((b[0] - a[0]) * step) / n, a[1] + ((b[1] - a[1]) * step) / n];
      if (covers(on(s))) entered = true;
      else if (entered) return [on(s - 1), ...side.slice(i)];
    }
    gone += flat(a, b, k);
    if (!entered && gone > BAND_M * 2) return side;
  }
  return null;
}

/**
 * A line as a band BAND_M wide: its ring, along one side and back along the other. Its ends: "round", "flat", or what
 * tells whether a point is in the piste it comes out of, to end at that one's edge, or the piste's own area, to go over
 * to its width there.
 * @param {number[][]} points @param {number} k @param {("round" | "flat" | ((p: number[]) => boolean) | number[][][][])[]} ends
 */
function band(points, k, ends) {
  if (points.length < 2) return null;
  const widths = ends.map((end, last) => Array.isArray(end) && widthAt(points, last, end, k));
  let [left, right] = sides(points, k, widths);
  if (left.length < 2 || right.length < 2) return null;
  const caps = ends.map((end, last) => {
    if (typeof end === "function") {
      const turn = (side) => (last ? [...side].reverse() : side);
      const cut = [left, right].map((side) => leaving(turn(side), end, k));
      if (cut[0] && cut[1]) [left, right] = cut.map(turn);
      // One that hardly leaves the other piste: only the part that does.
      else if (lengthOf(points, k) < MIN_PIECE_M * 2.5) {
        if (!cut[0] && !cut[1]) return null;
        [left, right] = cut.map((side, i) => turn(side ?? turn([left, right][i]).slice(-1)));
      }
      return [];
    }
    if (end !== "round") return [];
    const [p, from] = last ? [points[points.length - 1], left[left.length - 1]] : [points[0], right[0]];
    const [x, y] = [(from[0] - p[0]) * k, from[1] - p[1]];
    return [1, 2, 3, 4, 5].map((step) => {
      const [cos, sin] = [Math.cos((step * Math.PI) / 6), -Math.sin((step * Math.PI) / 6)];
      return [p[0] + (x * cos - y * sin) / k, p[1] + x * sin + y * cos];
    });
  });
  if (!caps[0] || !caps[1]) return null;
  return [...left, ...caps[1], ...[...right].reverse(), ...caps[0], left[0]];
}

// What was made of each feature, as they are asked for again with every tile and every resort's statuses: a line's curve
// and its pieces outside its areas, by how many areas were loaded that could cover it; and each shape's rings, by what
// they depend on (`made`).
/** @type {WeakMap<object, { areas: number, whole: number[][], pieces: number[][][] }>} */
const curves = new WeakMap();
/** @type {WeakMap<object, { key: string, rings: any }>} */
const shapes = new WeakMap();
function made(of, key, make) {
  const known = shapes.get(of);
  if (known && known.key === key) return known.rings;
  const rings = make();
  shapes.set(of, { key, rings });
  return rings;
}
/** @type {WeakMap<object, string[]>} */
const cornerNames = new WeakMap();
let count = 0;
/** @type {WeakMap<object, number>} */
const numbers = new WeakMap();
const numberOf = (thing) => {
  if (!numbers.has(thing)) numbers.set(thing, ++count);
  return numbers.get(thing);
};

/** Whether a run is drawn as a shape: a downhill piste, not off-piste and not in a tunnel (WIDE, for the features). */
export const isPiste = ({ properties: p }) =>
  p.use === "downhill" && !p.tunnel && !["freeride", "extreme"].includes(p.difficulty);

/**
 * The pistes as shapes. A line isn't drawn inside an area that is the same piste (its `item` and difficulty); one in an
 * area of several pistes, which has no status, is a band on it. One that comes out of another piste starts at its edge.
 * @param {any[]} runs the ski-runs source's features
 */
export function wideFeatures(runs) {
  const pistes = runs.filter(isPiste);
  const same = ({ properties: p }) => `${p.lr}|${p.item}|${p.difficulty}`;
  const looks = ({ properties: p }) => `${p.state}|${p.difficulty}|${p.conv}|${!p.lr}`;
  const scale = (line) => Math.cos((line[0][1] * Math.PI) / 180);
  // How many areas have each corner, and how many of the same piste.
  const corners = new Map();
  const cornersOf = (f) => {
    const known = cornerNames.get(f);
    if (known) return known;
    const names = f.geometry.coordinates.flatMap((ring) => ring.slice(1).map(String));
    cornerNames.set(f, names);
    return names;
  };
  for (const f of pistes) {
    if (f.geometry.type !== "Polygon") continue;
    for (const p of cornersOf(f)) {
      for (const key of [p, `${same(f)}|${p}`]) corners.set(key, (corners.get(key) ?? 0) + 1);
    }
  }
  const areas = new Map();
  const out = [];
  // What a line can come out of, by cells of about 500 m: the areas with a status and the other lines.
  const grid = new Map();
  const cell = (x, y) => `${Math.floor(x * CELLS)},${Math.floor(y * CELLS)}`;
  const place = (shape) => {
    const [x0, y0, x1, y1] = shape.box;
    for (let x = Math.floor(x0 * CELLS); x <= Math.floor(x1 * CELLS); x++) {
      for (let y = Math.floor(y0 * CELLS); y <= Math.floor(y1 * CELLS); y++) {
        const key = `${x},${y}`;
        grid.get(key)?.push(shape) ?? grid.set(key, [shape]);
      }
    }
  };
  for (const f of pistes) {
    if (f.geometry.type !== "Polygon") continue;
    const list = areas.get(same(f)) ?? areas.set(same(f), []).get(same(f));
    const k = scale(f.geometry.coordinates[0]);
    const own = cornersOf(f);
    const shared = own.map((p) => (corners.get(p) > 1 ? 1 : 0)).join("");
    const rings = made(f, shared, () => rounded(f.geometry.coordinates, k, (p) => corners.get(String(p)) > 1));
    const shape = { f, box: boxOf(rings[0]), rings };
    list.push(shape);
    if (["open", "closed", "preparation"].includes(f.properties.state)) place(shape);
    const joined = own.filter((p) => corners.get(`${same(f)}|${p}`) > 1).length > 1;
    out.push({
      ...f,
      properties: joined ? { ...f.properties, joined } : f.properties,
      geometry: { type: "Polygon", coordinates: rings },
    });
  }
  const lines = [];
  for (const f of pistes) {
    if (f.geometry.type !== "LineString") continue;
    const k = scale(f.geometry.coordinates);
    const box = boxOf(f.geometry.coordinates);
    const covering = (areas.get(same(f)) ?? [])
      .filter(({ box: b }) => b[0] < box[2] && b[2] > box[0] && b[1] < box[3] && b[3] > box[1])
      .map(({ rings }) => rings);
    let known = curves.get(f);
    if (!known || known.areas !== covering.length) {
      const whole = curve(f.geometry.coordinates, k);
      known = { areas: covering.length, whole, pieces: outside(whole, covering, k) };
      curves.set(f, known);
    }
    for (const line of known.pieces) {
      const margin = HALF_M / M_PER_DEG / k;
      const [x0, y0, x1, y1] = boxOf(line);
      const shape = {
        f,
        k,
        line,
        whole: known.whole,
        own: covering,
        box: [x0 - margin, y0 - margin, x1 + margin, y1 + margin],
      };
      lines.push(shape);
      place(shape);
    }
  }
  for (const shape of lines) {
    const { f, k, line, whole, own } = shape;
    const closed = ["closed", "preparation"].includes(f.properties.state);
    let key = ""; // what its ends come out of
    const meets = [false, false]; // another piste
    const goesOn = [false, false]; // in one that looks the same
    const ends = [line[0], line[line.length - 1]].map((p, end) => {
      if (p !== whole[0] && p !== whole[whole.length - 1]) return own; // cut there, by outside()
      const into = [];
      key += "|";
      const ending = [];
      for (const other of grid.get(cell(p[0], p[1])) ?? []) {
        const [x0, y0, x1, y1] = other.box;
        if (other === shape || p[0] < x0 || p[0] > x1 || p[1] < y0 || p[1] > y1) continue;
        // A closed one's edge is drawn over the others, so it doesn't run into one that looks the same.
        const like = looks(other.f) === looks(f);
        const alike = !closed && like;
        if (other.rings) {
          if (alike || !inside(p, other.rings)) continue;
          into.push(other);
          continue;
        }
        const { off, fromEnd } = near(p, other.line, k);
        if (off >= HALF_M) continue;
        meets[end] = true;
        goesOn[end] ||= like;
        if (alike) continue;
        if (fromEnd > HALF_M) into.push(other);
        else ending.push(other);
      }
      // Two that look the same and end here are one that goes on.
      into.push(...ending.filter((a) => ending.some((b) => a !== b && looks(a.f) === looks(b.f))));
      key += into.length ? into.map((other) => numberOf(other.rings ?? other.line)).join(" ") : ending.length && "-";
      if (!into.length) return ending.length ? "flat" : "round";
      return (q) => into.some((other) => (other.rings ? inside(q, other.rings) : near(q, other.line, k).off < HALF_M));
    });
    const length = lengthOf(line, k);
    const cut = line !== whole;
    if (cut && length < MIN_PIECE_M && !meets[0] && !meets[1]) continue;
    // Shorter than it is wide: a blot, unless it joins two that look the same.
    if (!cut && length < BAND_M && !(goesOn[0] && goesOn[1])) continue;
    const ring = made(line, key, () => band(line, k, ends));
    if (!ring) continue;
    out.push({
      ...f,
      properties: { ...f.properties, band: true },
      geometry: { type: "Polygon", coordinates: [ring] },
    });
  }
  return out;
}
