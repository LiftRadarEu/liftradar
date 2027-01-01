// The pistes' shapes worked out from the tiles' lines and areas (DEVELOPMENT.md "Pistes as shapes"): ski-wide.js draws
// them. Only the sums, with nothing of the page, as they run in a worker (ski-worker.js).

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
  let [west, south, east, north] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const p of points) {
    if (p[0] < west) west = p[0];
    if (p[0] > east) east = p[0];
    if (p[1] < south) south = p[1];
    if (p[1] > north) north = p[1];
  }
  return [west, south, east, north];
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
// and its pieces outside its areas, by the areas loaded that could cover it; and each shape's rings, by what
// they depend on (`made`).
/** @type {WeakMap<object, { areas: string, whole: number[][], pieces: number[][][] }>} */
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
/** @type {WeakMap<object, number[]>} */
const boxes = new WeakMap();
const knownBox = (points) => {
  const box = boxes.get(points) ?? boxOf(points);
  boxes.set(points, box);
  return box;
};
/** @type {WeakMap<object, string[]>} */
const cornerNames = new WeakMap();
// Whether a line's end is in an area, or how far it is from another line, by the two: neither moves.
/** @type {WeakMap<object, WeakMap<object, any>[]>} */
const ends = new WeakMap();
function between(line, end, other, make) {
  const known = ends.get(line) ?? [new WeakMap(), new WeakMap()];
  ends.set(line, known);
  const what = known[end].get(other) ?? make();
  known[end].set(other, what);
  return what;
}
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

/** Whether a run is a snow park. */
export const isPark = ({ properties: p }) => p.use === "snow_park";

/** What the lines and areas of one piste share. A park has no `item`: its name, so that a named line in another's stays. */
export const same = (/** @type {any} */ f) =>
  `${f.properties.lr}|${isPark(f) ? f.properties.name : f.properties.item}|${f.properties.difficulty}`;

/**
 * The snow parks as shapes, as the pistes, apart from them so that neither changes the other's.
 * @param {any[]} runs the ski-runs source's features
 */
export const parkFeatures = (runs) => wideFeatures(runs, isPark);

/**
 * The pistes as shapes. A line isn't drawn inside an area that is the same piste (its `item` and difficulty); one in an
 * area of several pistes, which has no status, is a band on it. One that comes out of another piste starts at its edge.
 * @param {any[]} runs the ski-runs source's features
 * @param {(f: any) => boolean} which the runs to make shapes of
 */
export function wideFeatures(runs, which = isPiste) {
  const pistes = runs.filter(which);
  const looks = ({ properties: p }) => `${p.state}|${p.difficulty}|${p.conv}|${!p.lr}`;
  const scale = (line) => Math.cos((line[0][1] * Math.PI) / 180);
  // How many areas have each corner, and how many of the same piste.
  const corners = new Map();
  const ownCorners = new Map();
  const cornersOf = (f) => {
    const known = cornerNames.get(f);
    if (known) return known;
    const names = f.geometry.coordinates.flatMap((ring) => ring.slice(1).map(String));
    cornerNames.set(f, names);
    return names;
  };
  for (const f of pistes) {
    if (f.geometry.type !== "Polygon") continue;
    const mine = ownCorners.get(same(f)) ?? new Map();
    ownCorners.set(same(f), mine);
    for (const p of cornersOf(f)) {
      corners.set(p, (corners.get(p) ?? 0) + 1);
      mine.set(p, (mine.get(p) ?? 0) + 1);
    }
  }
  const areas = new Map();
  const out = [];
  /** @type {{ shape: any, made: any }[]} */
  const drawnAreas = [];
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
    const shape = { f, look: looks(f), box: knownBox(rings[0]), rings };
    list.push(shape);
    if (["open", "closed", "preparation"].includes(f.properties.state)) place(shape);
    const joined = own.filter((p) => ownCorners.get(same(f)).get(p) > 1).length > 1;
    const drawn = {
      ...f,
      properties: joined ? { ...f.properties, joined } : f.properties,
      geometry: { type: "Polygon", coordinates: rings },
    };
    out.push(drawn);
    drawnAreas.push({ shape, made: drawn });
  }
  const lines = [];
  for (const f of pistes) {
    if (f.geometry.type !== "LineString") continue;
    const k = scale(f.geometry.coordinates);
    const [x0, y0, x1, y1] = knownBox(f.geometry.coordinates);
    const covering = (areas.get(same(f)) ?? [])
      .filter(({ box }) => box[0] < x1 && box[2] > x0 && box[1] < y1 && box[3] > y0)
      .map(({ rings }) => rings);
    let known = curves.get(f);
    const areasOver = covering.map(numberOf).join(" ");
    if (!known || known.areas !== areasOver) {
      const whole = curve(f.geometry.coordinates, k);
      known = { areas: areasOver, whole, pieces: outside(whole, covering, k) };
      curves.set(f, known);
    }
    // For the areas' lights: the length in each, by the line's middle.
    if (covering.length) {
      const middle = f.geometry.coordinates[f.geometry.coordinates.length >> 1];
      const over = (areas.get(same(f)) ?? []).find(({ rings }) => inside(middle, rings));
      if (over) {
        const length = lengthOf(f.geometry.coordinates, k);
        over.length = (over.length ?? 0) + length;
        if (f.properties.lit) over.lit = (over.lit ?? 0) + length;
      }
    }
    for (const line of known.pieces) {
      const margin = HALF_M / M_PER_DEG / k;
      const [west, south, east, north] = knownBox(line);
      const shape = {
        f,
        look: looks(f),
        k,
        line,
        whole: known.whole,
        own: covering,
        box: [west - margin, south - margin, east + margin, north + margin],
      };
      lines.push(shape);
      place(shape);
    }
  }
  // An area is lit as most of its piste's lines in it are: often only they are mapped so.
  for (const { shape, made: drawn } of drawnAreas)
    if (!drawn.properties.lit && shape.lit > shape.length / 2) drawn.properties = { ...drawn.properties, lit: true };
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
        const like = other.look === shape.look;
        const alike = !closed && like;
        if (other.rings) {
          if (alike || !between(line, end, other.rings, () => inside(p, other.rings))) continue;
          into.push(other);
          continue;
        }
        const { off, fromEnd } = between(line, end, other.line, () => near(p, other.line, k));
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
    // Shorter than it is wide: a blot, unless it joins two that look the same. A park (a single jump) stays, small as it is.
    if (!cut && !isPark(f) && length < BAND_M && !(goesOn[0] && goesOn[1])) continue;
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
