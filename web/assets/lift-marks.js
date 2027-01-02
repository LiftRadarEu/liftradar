// What kind of lift each is: a badge on its line with the kind's icon and, where OpenStreetMap has it, how many people ride
// together, in its status's colours (DEVELOPMENT.md "Lifts' badges"). On the site's 2D maps only, as the arrows are
// (ski-arrows.js): the phone apps read only assets/ski-style.json.

export const MARKS = "ski-lift-marks"; // the source's id, and the layer's

// On 24×24: "line" stroked, "fill" filled, "cut" in the badge's colour over them (a cabin's windows).
/** @type {Record<string, ["line" | "fill" | "cut", string][]>} */
const ICONS = {
  chair: [
    ["line", "M5 2V17H14M10.5 11V13.5H17L18 19.5M13.5 21.5 22 19.5"],
    ["fill", "M11.5 3.5a2.5 2.5 0 1 1 0 5a2.5 2.5 0 0 1 0-5z"],
  ],
  // The same under its bubble.
  bubble: [
    ["line", "M5 2V17H14M10.5 12V13.5H16L17 19M13 21.5 21 19.5M5 2Q19.5 1.5 20.5 14"],
    ["fill", "M11.5 5a2.3 2.3 0 1 1 0 4.6a2.3 2.3 0 0 1 0-4.6z"],
  ],
  gondola: [
    ["line", "M5 3.5H19M12 3.5V9"],
    ["fill", "M8 8h8a3 3 0 0 1 3 3v6a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4v-6a3 3 0 0 1 3-3z"],
    ["cut", "M7.5 11h3.6v4H7.5zM12.9 11h3.6v4h-3.6z"],
  ],
  cable_car: [
    ["line", "M2 2.8H22M8 3 12 8 16 3"],
    ["fill", "M3 8h18a1 1 0 0 1 1 1v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a1 1 0 0 1 1-1z"],
    ["cut", "M4.2 10.8h4v4.4h-4zM10 10.8h4v4.4h-4zM15.8 10.8h4v4.4h-4z"],
  ],
  mixed: [
    ["line", "M4 3H20M8 3V14H13.5M17 3v4"],
    ["fill", "M14 7h7v9a2 2 0 0 1-2 2h-5z"],
  ],
  "t-bar": [
    ["fill", "M12 1a2.3 2.3 0 1 1 0 4.6a2.3 2.3 0 0 1 0-4.6z"],
    ["line", "M12 3V19.5M4.5 19.5H19.5"],
  ],
  platter: [
    [
      "fill",
      "M12 1a2.3 2.3 0 1 1 0 4.6a2.3 2.3 0 0 1 0-4.6zM12 14.5c4.8 0 8 1.5 8 3.6S16.8 21.7 12 21.7s-8-1.5-8-3.6S7.2 14.5 12 14.5z",
    ],
    ["line", "M12 3V16"],
  ],
  "j-bar": [
    ["fill", "M15 1a2.3 2.3 0 1 1 0 4.6a2.3 2.3 0 0 1 0-4.6z"],
    ["line", "M15 3V16Q15 20.5 10.5 20.5Q6 20.5 6 16.5"],
  ],
  drag: [
    ["fill", "M15.5 1a2.3 2.3 0 1 1 0 4.6a2.3 2.3 0 0 1 0-4.6z"],
    ["line", "M15.5 3 9 20.5"],
  ],
  rope: [["line", "M2 7.5H22M12 7.5V12a4.2 4.2 0 1 1 0 8.4a4.2 4.2 0 0 1 0-8.4"]],
  carpet: [
    ["fill", "M12 2.2a2.3 2.3 0 1 1 0 4.6a2.3 2.3 0 0 1 0-4.6zM4.5 15h15a3 3 0 0 1 0 6h-15a3 3 0 0 1 0-6z"],
    ["line", "M12 8V13"],
    ["cut", "M5 17h2.2v2H5zM10.9 17h2.2v2h-2.2zM16.8 17H19v2h-2.2z"],
  ],
  rail: [
    ["line", "M8 18 5.5 21.5M16 18l2.5 3.5"],
    ["fill", "M7 3h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"],
    ["cut", "M7.2 5.5h9.6V10H7.2zM7.5 12.5h2v2h-2zM14.5 12.5h2v2h-2z"],
  ],
};
// The icon of each of the map's lift types (SKI_LIFT_TYPES in lifts.js).
/** @type {Record<string, string>} */
const KINDS = {
  chair_lift: "chair",
  mixed_lift: "mixed",
  drag_lift: "drag",
  rope_tow: "rope",
  magic_carpet: "carpet",
  funicular: "rail",
  railway: "rail",
};
const LINE = 2.4; // the icons' lines, on their 24
const COUNTED = ["chair_lift", "gondola", "mixed_lift"];
const MOST = 40; // people together: more is a mistake on the map
// How far up its line a badge is: halfway it took the place of most lifts' names.
const SHARE = 0.7;

/** Its icon, or null for a type without one. @param {Record<string, any>} p a lift's properties (skiFeatures) */
export function kindOf(p) {
  if (p.type === "chair_lift" && p.bubble) return "bubble";
  const kind = KINDS[p.type] ?? p.type;
  return kind in ICONS ? kind : null;
}

/** How many ride together, or 0 where it isn't said. @param {Record<string, any>} p */
const peopleOf = (p) => (COUNTED.includes(p.type) && p.occupancy >= 1 && p.occupancy <= MOST ? p.occupancy : 0);

/** @param {string | undefined} state */
const lookOf = (state) =>
  state === "open" ? "open" : state === "closed" || state === "preparation" ? "closed" : "none";

/** @param {number[][]} line */
const steps = (line) => {
  const k = Math.cos((line[0][1] * Math.PI) / 180);
  return line.slice(1).map((b, i) => Math.hypot((b[0] - line[i][0]) * k, b[1] - line[i][1]));
};
/** @param {number[][]} line */
const lengthOf = (line) => steps(line).reduce((sum, s) => sum + s, 0);

/** The point a share of the way along a line. @param {number[][]} line @param {number} share */
function pointAlong(line, share) {
  let left = lengthOf(line) * share;
  for (const [i, step] of steps(line).entries()) {
    if (left <= step && step) {
      const [a, b] = [line[i], line[i + 1]];
      return [0, 1].map((n) => a[n] + ((b[n] - a[n]) * left) / step);
    }
    left -= step;
  }
  return line[0].slice(0, 2);
}

const STRAIGHT = 150; // degrees between two pieces at the end they share, at least, for one to go on as the other
/** Which way a line leaves its end, in degrees. @param {number[][]} line @param {boolean} start */
const leaves = (line, start) => {
  const [a, b] = start ? line : line.toReversed();
  return (Math.atan2((b[0] - a[0]) * Math.cos((a[1] * Math.PI) / 180), b[1] - a[1]) * 180) / Math.PI;
};

/**
 * Which lift each line is a piece of. OpenStreetMap cuts some at bridges, tunnels and crossings, each piece a way of its
 * own: a railway's or funicular's are told by what the resort calls them, a lift's without a name by going straight on
 * from a shared end. The named sections of a gondola stay apart.
 * @param {any[]} lifts @returns {(f: any) => any}
 */
function pieces(lifts) {
  /** @type {Map<any, any>} */
  const parent = new Map();
  const first = (x) => {
    while (parent.has(x)) x = parent.get(x);
    return x;
  };
  /** @type {Map<string, { f: any, way: number }[]>} */
  const ends = new Map();
  for (const f of lifts) {
    const { item, name, type, lr, ref } = f.properties;
    if (item || name) continue;
    const line = f.geometry.coordinates;
    for (const start of [true, false]) {
      const [lon, lat] = start ? line[0] : line[line.length - 1];
      const end = [type, lr, ref, lon.toFixed(5), lat.toFixed(5)].join("/");
      const way = leaves(line, start);
      const met = ends.get(end) ?? [];
      for (const other of met) {
        const turn = Math.abs(way - other.way);
        const [a, b] = [first(f), first(other.f)];
        if (Math.min(turn, 360 - turn) >= STRAIGHT && a !== b) parent.set(a, b);
      }
      ends.set(end, [...met, { f, way }]);
    }
  }
  return (f) => {
    const { item, name, ref, type, lr } = f.properties;
    const called = item ?? name ?? ref;
    return KINDS[type] === "rail" && called ? `${lr ?? ""}/${called}` : first(f);
  };
}

/**
 * The badges' points, each with its lift's properties and its image (`mark`). Of a lift's pieces only the longest has
 * one; a lift out of service or in a tunnel has none.
 * @param {any[]} lifts the source ski-lifts' features, drawn from the bottom up
 */
export function markFeatures(lifts) {
  const running = lifts.filter(({ properties: p }) => kindOf(p) && (!p.status || p.status === "operating"));
  const liftOf = pieces(running);
  const longest = new Map();
  for (const f of running) {
    if (f.properties.tunnel) continue;
    const lift = liftOf(f);
    const length = lengthOf(f.geometry.coordinates);
    if (!longest.has(lift) || longest.get(lift).length < length) longest.set(lift, { f, length });
  }
  return [...longest.values()].map(({ f }) => {
    const p = f.properties;
    return {
      type: "Feature",
      id: f.id,
      geometry: { type: "Point", coordinates: pointAlong(f.geometry.coordinates, SHARE) },
      properties: { ...p, mark: [MARKS, kindOf(p), lookOf(p.state), peopleOf(p)].join("/") },
    };
  });
}

/** The style with their layer in it, over the lifts' names (assets/ski-style.json's form, its "@names" still in it). */
export function withMarks(style) {
  const layer = {
    id: MARKS,
    type: "symbol",
    source: MARKS,
    minzoom: 12,
    metadata: { "above-labels": true },
    // On a resort's or an area's page only its own.
    filter: ["all", ["!", "@unlisted"], ["!", "@other"]],
    layout: {
      "icon-image": ["get", "mark"],
      "icon-size": ["interpolate", ["linear"], ["zoom"], 12, 0.62, 14, 0.85, 16, 1.05],
      "icon-padding": 0,
      // Where there's no room for all, the longest lifts'.
      "symbol-sort-key": ["-", 0, ["get", "osm_length_m"]],
    },
  };
  return {
    ...style,
    layers: style.layers.flatMap((l) => (l.id === "ski-lift-names" ? [l, layer] : [l])),
  };
}

const HIGH = 26; // px, at icon-size 1
/** @param {number} people */
const wide = (people) => (people > 9 ? 43 : people ? 35 : HIGH);

/** Draws the lifts' badges, and the images they need that the map hasn't yet. */
export function drawMarks(map, style, theme, lifts) {
  const source = map.getSource(MARKS);
  if (!source) return;
  const features = markFeatures(lifts);
  for (const { mark } of features.map((f) => f.properties)) {
    if (map.hasImage(mark)) continue;
    const [, kind, look, people] = mark.split("/");
    map.addImage(mark, badge(style.colors[theme], kind, look, Number(people)), { pixelRatio: RATIO });
  }
  source.setData({ type: "FeatureCollection", features });
}

const RATIO = 3;
/** Open filled, closed pale with an edge, as the lifts' stations are. */
function badge(colors, kind, look, people) {
  const canvas = document.createElement("canvas");
  canvas.width = wide(people) * RATIO;
  canvas.height = HIGH * RATIO;
  const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext("2d"));
  ctx.scale(RATIO, RATIO);
  const closed = look === "closed";
  const ink = closed ? colors["status-closed"] : colors.casing;
  const paper = closed ? colors["station-closed-fill"] : look === "open" ? colors["status-open"] : colors.grey;
  ctx.beginPath();
  ctx.roundRect(1.5, 1.5, wide(people) - 3, HIGH - 3, 7.5);
  ctx.fillStyle = paper;
  ctx.fill();
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = ink;
  ctx.stroke();
  if (people) {
    ctx.fillStyle = ink;
    ctx.font = "bold 13px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(String(people), people > 9 ? 30 : 26, 17.6);
  }
  const size = 18.4;
  ctx.translate((HIGH - size) / 2, (HIGH - size) / 2);
  ctx.scale(size / 24, size / 24);
  ctx.lineCap = ctx.lineJoin = "round";
  ctx.lineWidth = LINE;
  for (const [how, d] of ICONS[kind]) {
    const path = new Path2D(d);
    ctx.fillStyle = how === "cut" ? paper : ink;
    if (how === "line") ctx.stroke(path);
    else ctx.fill(path);
  }
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}

/** The icon for the legend, in the text's colour on `--mark`. @param {string} kind */
export const markIcon = (kind) =>
  `<svg viewBox="0 0 24 24" aria-hidden="true" stroke-width="${LINE}" stroke-linecap="round" stroke-linejoin="round">${ICONS[
    kind
  ]
    .map(([how, d]) =>
      how === "line"
        ? `<path d="${d}" fill="none" stroke="currentColor"/>`
        : `<path d="${d}" fill="${how === "cut" ? "var(--mark)" : "currentColor"}"/>`,
    )
    .join("")}</svg>`;
