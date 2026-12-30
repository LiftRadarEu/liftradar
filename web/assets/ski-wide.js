// A PROTOTYPE, only with ?wide=stripes or ?wide=hollow in the page's address: from zoom 13 the pistes without
// lines, each as its area on the map or, where it has none, as a band about as wide as a piste. Filled when open; when
// closed striped (`stripes`) or only outlined (`hollow`); pale without a known status. Further out, the lines as ever.
// Off-piste runs, tunnels and the trails that aren't pistes stay lines.

const FROM_ZOOM = 13;
const BAND_M = 30;
const STEP_M = 10; // a line is cut where it enters an area in steps of this length
const MIN_PIECE_M = 40; // what's left of a line outside its area, when shorter, isn't drawn
const M_PER_DEG = 111_320;

/** @returns {"stripes" | "hollow" | null} */
export function wideVariant() {
  const wide = new URLSearchParams(location.search).get("wide");
  return wide === "stripes" || wide === "hollow" ? wide : null;
}

const WIDE = ["all", "@downhill", ["!", "@offPiste"], ["!", "@tunnel"]];
const FAR_LINES = ["ski-runs-black", "ski-runs-shared", "ski-runs-open", "ski-runs", "ski-runs-dashed"];
const AREAS = ["ski-run-areas", "ski-run-area-edges"];
export const WIDE_HOVER = ["ski-wide-pale", "ski-wide-closed", "ski-wide-open"];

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
const STRIPES_LIGHTER = { light: 0, dark: 0.35 };
const stripes = (theme, resolved) => `stripes-${theme}-${resolved}`;

/** The style with the prototype's layers in it (assets/ski-style.json's form, its "@names" still in it). */
export function wideStyle(style, variant, theme) {
  const layers = [];
  for (const layer of style.layers) {
    if (layer.id === "ski-lifts-open") layers.push(...wideLayers(variant, theme, style.colors[theme]));
    if (![...FAR_LINES, ...AREAS].includes(layer.id)) {
      layers.push(layer);
      continue;
    }
    // Further out as it is; from FROM_ZOOM only what isn't drawn wide.
    if ((layer.minzoom ?? 0) < FROM_ZOOM) layers.push({ ...layer, maxzoom: FROM_ZOOM });
    layers.push({
      ...layer,
      id: `${layer.id}-near`,
      minzoom: FROM_ZOOM,
      filter: ["all", layer.filter, ["!", WIDE]],
    });
  }
  return { ...style, layers };
}

function wideLayers(variant, theme, colors) {
  const base = { source: "ski-wide", minzoom: FROM_ZOOM, metadata: { "under-relief": true } };
  const colour = "@runColor";
  // A closed black piste is drawn light in dark mode, as its edge is.
  /** @type {any[]} */
  const layers = [
    {
      ...base,
      id: "ski-wide-pale",
      type: "fill",
      filter: ["any", is("unknown"), is("")],
      paint: {
        "fill-color": onLand(theme, colour, ["case", is("unknown"), 0.7, 0.45]),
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
        "fill-opacity": ["*", "@fade", variant === "stripes" ? 1 : 0.01],
      },
    },
  ];
  if (variant === "stripes") {
    const names = COLOURS.flatMap((c) => {
      const drawn = c === "piste-black" ? "piste-black-area-edge" : c;
      return [colors[c], stripes(theme, drawn)];
    });
    layers.push({
      ...base,
      id: "ski-wide-stripes",
      type: "fill",
      filter: "@closed",
      paint: {
        "fill-pattern": ["match", ["to-string", ["to-color", colour]], ...keyed(names), stripes(theme, "piste-other")],
        "fill-opacity": "@fade",
      },
    });
  }
  layers.push(
    {
      ...base,
      id: "ski-wide-closed-edge",
      type: "line",
      filter: "@closed",
      layout: variant === "stripes" ? edge : { "line-join": "round" },
      paint: {
        "line-color": mixed("@areaEdge", STRIPES_LIGHTER[theme]),
        "line-opacity": ["*", "@fade", variant === "stripes" ? 0.65 : 0.9],
        "line-width": variant === "stripes" ? 1 : 1.4,
        ...(variant === "hollow" && { "line-dasharray": [3, 2] }),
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
          "@runCasing",
        ],
        "line-opacity": "@fade",
        "line-width": ["case", ["has", "shared"], 5, 3],
      },
    },
    {
      ...base,
      id: "ski-wide-open",
      type: "fill",
      filter: is("open"),
      paint: {
        "fill-color": onLand(theme, colour, ["case", "@blackPiste", 0, OPEN_LAND[theme]]),
        "fill-opacity": "@fade",
      },
    },
    // Where two areas meet, a thin line between them; not round the bands, which cross each other at every junction.
    {
      ...base,
      id: "ski-wide-open-between",
      type: "line",
      filter: ["all", is("open"), ["!", ["has", "band"]]],
      layout: edge,
      paint: { "line-color": "@runCasing", "line-opacity": ["*", "@fade", 0.75], "line-width": 1 },
    },
  );
  return layers;
}

// "#1f6fd1" as the style's to-string gives a colour, "rgba(31,111,209,1)", each once.
function keyed(pairs) {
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
function inside([x, y], rings) {
  let odd = false;
  for (const ring of rings) {
    for (let i = 1; i < ring.length; i++) {
      const [a, b] = [ring[i - 1], ring[i]];
      if (a[1] > y !== b[1] > y && x < a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0])) odd = !odd;
    }
  }
  return odd;
}

const boxOf = (points) => {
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
  return pieces.filter((c) => c.slice(1).reduce((sum, p, i) => sum + flat(c[i], p, k), 0) >= MIN_PIECE_M);
}

/** A line as a band BAND_M wide: its ring, along one side and back along the other. */
function band(line, k) {
  const points = line.filter((p, i) => !i || flat(line[i - 1], p, k) > 1);
  if (points.length < 2) return null;
  const half = BAND_M / 2 / M_PER_DEG;
  const normals = points.slice(1).map((p, i) => {
    const [dx, dy] = [(p[0] - points[i][0]) * k, p[1] - points[i][1]];
    const length = Math.hypot(dx, dy);
    return [-dy / length, dx / length];
  });
  const left = [];
  const right = [];
  points.forEach((p, i) => {
    const [m, n] = [normals[Math.max(0, i - 1)], normals[Math.min(i, normals.length - 1)]];
    const [x, y] = [m[0] + n[0], m[1] + n[1]];
    const square = x * x + y * y;
    // Mitred, but no further out than 1.5 times the half width at a sharp bend.
    const scale = square < 0.01 ? 0 : Math.min(2 / square, 1.5 / Math.sqrt(square));
    const [ox, oy] = scale ? [x * scale * half, y * scale * half] : [n[0] * half, n[1] * half];
    left.push([p[0] + ox / k, p[1] + oy]);
    right.push([p[0] - ox / k, p[1] - oy]);
  });
  return [...left, ...right.reverse(), left[0]];
}

/**
 * The pistes as shapes. A line isn't drawn inside an area that is the same piste (its `item` and difficulty); one in an
 * area of several pistes, which has no status, is a band on it.
 * @param {any[]} runs the ski-runs source's features
 */
export function wideFeatures(runs) {
  const pistes = runs.filter(
    ({ properties: p }) => p.use === "downhill" && !p.tunnel && !["freeride", "extreme"].includes(p.difficulty),
  );
  const same = ({ properties: p }) => `${p.lr}|${p.item}|${p.difficulty}`;
  const areas = new Map();
  const out = [];
  for (const f of pistes) {
    if (f.geometry.type !== "Polygon") continue;
    const list = areas.get(same(f)) ?? areas.set(same(f), []).get(same(f));
    list.push({ box: boxOf(f.geometry.coordinates[0]), rings: f.geometry.coordinates });
    out.push(f);
  }
  for (const f of pistes) {
    if (f.geometry.type !== "LineString") continue;
    const line = f.geometry.coordinates;
    const box = boxOf(line);
    const k = Math.cos((line[0][1] * Math.PI) / 180);
    const covering = (areas.get(same(f)) ?? [])
      .filter(({ box: b }) => b[0] < box[2] && b[2] > box[0] && b[1] < box[3] && b[3] > box[1])
      .map(({ rings }) => rings);
    const rings = outside(line, covering, k)
      .map((piece) => band(piece, k))
      .filter((ring) => ring !== null);
    for (const ring of rings) {
      out.push({
        ...f,
        properties: { ...f.properties, band: true },
        geometry: { type: "Polygon", coordinates: [ring] },
      });
    }
  }
  return out;
}
