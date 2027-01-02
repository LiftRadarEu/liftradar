// Shared by the map and the resort page: each resort's outline and map point, and the pistes and
// lifts drawn over the map, from the ski tiles (SKI_URL in data.js, built weekly from OpenSkiData by
// .github/workflows/ski.yml; DEVELOPMENT.md "Ski tiles"). Without them (not built yet, or locally) the
// pages show the resorts at their location, without outlines, pistes or lifts.

import * as maplibregl from "maplibre-gl";
import { darkMode, firstLabel, hoverTip } from "./basemap.js";
import { loadIndex, resortKey, SKI_URL } from "./data.js";
import { el } from "./dom.js";
import { capitalized } from "./format.js";
import { t } from "./i18n.js";
import { drawMarks, MARKS, withMarks } from "./lift-marks.js";
import { SKI_LIFT_TYPES } from "./lifts.js";
import { linkParks, sameName } from "./park-links.js";
import { addArrows, withArrows } from "./ski-arrows.js";
import { addLamp, LAMPS, lampPoints, withLights, wronglyLit } from "./ski-lit.js";
import { isPark, isPiste } from "./ski-shapes.js";
import { shapeThread } from "./ski-thread.js";
import { trailStyle } from "./ski-trails.js";
import { addStripes, dimRoads, FROM_ZOOM, WIDE_HIT, wideStyle } from "./ski-wide.js";

/** @typedef {NonNullable<Resort["sled_runs"]>[number]} SledRun */

const SKI_ATTRIBUTION =
  '<a href="https://openskimap.org">OpenSkiData</a> (ODbL, © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors)';
// How the maps draw the tiles, here and in the apps: colours, layers and what decides them (DEVELOPMENT.md "Ski map
// style"). This file only turns the tiles into features for them, and adds the lifts' and pistes' statuses.
const SKI_STYLE_URL = "/assets/ski-style.json";
// Pistes and lifts appear from this zoom (the style's minZoom): below it they're only clutter, and many tiles.
export const SKI_MIN_ZOOM = 11;

// { build, resorts: Map of "<country>/<id>" to its feature, style: assets/ski-style.json }, or null
// without the tiles (or that file).
export async function loadSki() {
  try {
    const [meta, style] = await Promise.all(
      [`${SKI_URL}/meta.json`, SKI_STYLE_URL].map(async (url) => (await fetch(url, { cache: "no-cache" })).json()),
    );
    const response = await fetch(`${SKI_URL}/${meta.resorts}?b=${meta.build}`);
    const collection = await response.json();
    return { build: meta.build, resorts: new Map(collection.features.map((f) => [f.properties.id, f])), style };
  } catch {
    return null;
  }
}

// The resort's point on the map, [lon, lat]: in its ski area when the tiles have one.
export function skiPoint(r, ski) {
  const point = ski?.resorts.get(resortKey(r))?.properties.point;
  if (point) return point;
  return r.location ? [r.location.lon, r.location.lat] : null;
}

// The bounds of a GeoJSON geometry, for fitBounds.
export function geometryBounds(geometry) {
  const bounds = new maplibregl.LngLatBounds();
  const walk = (c) => (typeof c[0] === "number" ? bounds.extend(c) : c.forEach(walk));
  walk(geometry.coordinates);
  return bounds;
}

// Experimental: the status of a lift or piste linked to its resort's details file (`item`), in its tooltip.
export const SKI_STATES = { open: t("open"), closed: t("closed"), preparation: t("in preparation") };
export const SKI_DIFFICULTIES = {
  novice: t("novice"),
  easy: t("easy"),
  intermediate: t("intermediate"),
  advanced: t("advanced"),
  expert: t("expert"),
  freeride: t("freeride"),
  extreme: t("extreme"),
};
// A run's use on the map, the first of these it has; runs with none of them aren't drawn (cross-country trails among
// them: there are more of those than of pistes).
const SKI_USES = ["downhill", "snow_park", "skitour", "sled"];

// The layers a lift or piste is found in by the pointer.
export const SKI_HIT = [
  "ski-runs",
  "ski-runs-dashed",
  "ski-run-areas",
  "ski-lifts",
  "ski-lifts-dashed",
  MARKS,
  ...WIDE_HIT,
];

// The length of a line on the map, in metres.
/** @param {number[][]} c */
const lineLength = (c) =>
  c.slice(1).reduce((sum, [lon, lat], i) => {
    const x = (lon - c[i][0]) * Math.cos((lat * Math.PI) / 180);
    return sum + Math.hypot(x, lat - c[i][1]) * 111_320;
  }, 0);

// Whether a lift's or piste's status is one the map could say, and it isn't known (a trail's or a touring route's
// nobody reports, and a lift out of service says so itself).
export const statusUnknown = (p) =>
  !SKI_STATES[p.state] &&
  (p.type ? !p.status || p.status === "operating" : ["downhill", "sled", "snow_park"].includes(p.use));

// What's known of a lift or piste besides its status: `values`, each a name and its value, and `notes`. Its length as
// the resort gives it, or with "≈" as measured on the map; the rest from OpenStreetMap (`osm`: whether any is). Its
// odd values (a ride of 18 hours) are left out.
/** @returns {{ values: [string, string][], notes: string[], osm: boolean }} */
export function skiFacts(p) {
  /** @type {[string, string][]} */
  const values = [];
  const measured = p.map_length_m ?? p.osm_length_m;
  if (p.length_m) values.push([t("Length"), `${p.length_m} m`]);
  else if (measured) values.push([t("Length"), `≈ ${measured} m`]);
  if (p.bottom != null && p.top != null) values.push([t("Vertical"), `${p.top - p.bottom} m`]);
  const before = values.length;
  const within = (v, from, to) => v >= from && v <= to;
  if (within(p.duration, 20, 3600)) {
    values.push([t("Ride time"), p.duration < 90 ? `${p.duration} s` : `${Math.round(p.duration / 60)} min`]);
  }
  if (within(p.capacity, 50, 10_000)) values.push([t("Capacity"), t("{n} people/h", { n: p.capacity })]);
  if (SEATED.includes(p.type) && within(p.occupancy, 1, 250)) values.push([t("Seats"), String(p.occupancy)]);
  const notes = [
    p.use === "downhill" && GROOMING[p.grooming],
    p.lit && t("Lit|a piste"),
    // As on the resort pages, heating only of lifts with seats and a bubble only of chairs: on a carpet or a gondola the
    // map's tags say nothing.
    p.heating && SEATED.includes(p.type) && t("Heated seats"),
    p.bubble && CHAIRS.includes(p.type) && t("Weather bubble"),
  ].filter(Boolean);
  const osm = values.length > before || notes.length > 0 || Boolean(!p.length_m && !p.map_length_m && p.osm_length_m);
  return { values, notes, osm };
}
const CHAIRS = ["chair_lift", "mixed_lift"];
const SEATED = ["chair_lift", "gondola", "cable_car", "mixed_lift"];
const GROOMING = {
  classic: t("Groomed"),
  "classic+skating": t("Groomed"),
  skating: t("Groomed"),
  scooter: t("Groomed"),
  mogul: t("Moguls"),
  backcountry: t("Not groomed"),
};

// The style's layers with its names ("@ink", "@runColor") replaced by the theme's colours and its
// definitions, the minZoom of those that start with the pistes (the style's minZoom) set to minZoom.
function skiStyleLayers(style, minZoom) {
  const names = { ...style.defs, ...style.colors[darkMode() ? "dark" : "light"] };
  const resolve = (v) =>
    typeof v === "string" && v.startsWith("@") && v.slice(1) in names
      ? resolve(names[v.slice(1)])
      : Array.isArray(v)
        ? v.map(resolve)
        : v && typeof v === "object"
          ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, resolve(x)]))
          : v;
  return style.layers.map((layer) => {
    const resolved = resolve(layer);
    if (resolved.minzoom === style.minZoom) resolved.minzoom = minZoom;
    return resolved;
  });
}

// Without the keys whose value is missing: the style's ["has", …] would take them for set.
const skiProperties = (properties) =>
  Object.fromEntries(Object.entries(properties).filter(([, v]) => v != null && v !== false));

export function tileOf([lon, lat]) {
  const n = 1024; // zoom 10
  const rad = (lat * Math.PI) / 180;
  return [Math.floor(((lon + 180) / 360) * n), Math.floor(((1 - Math.asinh(Math.tan(rad)) / Math.PI) / 2) * n)];
}

// A lift's stations' heights, lowest first (not every lift is drawn from its bottom station), and the difference:
// "2668 → 2751 m (83 m)", or null without them.
/** @param {number[][]} c */
function liftHeights(c) {
  const ends = liftEnds(c);
  return ends && `${ends[0]} → ${ends[1]} m (${ends[1] - ends[0]} m)`;
}

// The heights of a lift's line's two ends, lowest first, or null without them.
/** @param {number[][]} c @returns {[number, number] | null} */
export function liftEnds(c) {
  const [a, b] = [c[0][2], c[c.length - 1][2]];
  return a === undefined || b === undefined ? null : [Math.round(Math.min(a, b)), Math.round(Math.max(a, b))];
}

// A tile's runs and lifts as GeoJSON features, with the properties assets/ski-style.json reads (its
// "sources"), and for the tooltips their kind, heights and resort's name.
/** @param {SkiTile} tile @param {Map<string, string>} names */
function skiFeatures(tile, names) {
  for (const area of tile.areas) if (area.lr && !names.has(area.lr.id)) names.set(area.lr.id, area.lr.name);
  const runs = [];
  const lifts = [];
  const stations = [];
  for (const run of tile.runs) {
    // A resort's sledge run is often outside its area, so that the tile doesn't say whose it is (`lr`).
    const lr = run.lr ?? run.sled?.split("/").slice(0, 2).join("/");
    // Ski tours and off-piste runs only where they're a resort's.
    const first = SKI_USES.find((u) => run.uses?.includes(u) && (lr || u !== "skitour"));
    if (!lr && first === "downhill" && ["freeride", "extreme"].includes(run.difficulty ?? "")) continue;
    // A trail that's also a resort's sledge run is drawn as that: it has a status.
    const use = run.sled && first !== "downhill" ? "sled" : first;
    if (!use) continue;
    const kind =
      use === "downhill"
        ? [t("Piste"), SKI_DIFFICULTIES[run.difficulty]].filter(Boolean).join(", ")
        : use === "skitour"
          ? t("Ski touring route")
          : use === "snow_park"
            ? t("Snowpark")
            : t("Sledding run");
    runs.push({
      type: "Feature",
      id: run.osm,
      osmLit: run.lit,
      geometry: run.c ? { type: "LineString", coordinates: run.c } : { type: "Polygon", coordinates: run.poly },
      properties: skiProperties({
        use,
        difficulty: run.difficulty,
        conv: run.conv,
        name: run.name,
        ref: run.ref,
        lr,
        item: run.item,
        sled: use === "sled" ? run.sled : null,
        // A park's pieces share it, to be marked together (ski-mark.js).
        park: use === "snow_park" && run.name ? `${lr ?? ""}/${run.name}` : null,
        tunnel: run.tunnel,
        shared: run.shared,
        grooming: run.grooming,
        lit: run.lit,
        way: run.osm,
        kind: run.tunnel ? `${kind}, ${t("in a tunnel")}` : kind,
        resort: lr && names.get(lr),
      }),
    });
  }
  for (const lift of tile.lifts) {
    const gone = Boolean(lift.status && lift.status !== "operating");
    const properties = skiProperties({
      type: lift.type,
      name: lift.name,
      ref: lift.ref,
      status: lift.status,
      tunnel: lift.tunnel,
      two_way: lift.two_way,
      lr: lift.lr,
      item: lift.item,
      way: lift.osm,
      osm_length_m: Math.round(lineLength(lift.c) / 10) * 10,
      duration: lift.duration,
      capacity: lift.capacity,
      occupancy: lift.occupancy,
      heating: lift.heating,
      bubble: lift.bubble,
      kind: [
        SKI_LIFT_TYPES[lift.type] ?? t("Lift"),
        gone ? t("out of service") : "",
        lift.tunnel ? t("in a tunnel") : "",
      ]
        .filter(Boolean)
        .join(", "),
      heights: liftHeights(lift.c),
      bottom: liftEnds(lift.c)?.[0],
      top: liftEnds(lift.c)?.[1],
      resort: lift.lr && names.get(lift.lr),
    });
    // From the bottom up, for the arrows (ski-arrows.js): a few are drawn the other way.
    const [from, to] = [lift.c[0][2], lift.c[lift.c.length - 1][2]];
    const down = from !== undefined && to !== undefined && from > to;
    const line = { type: "LineString", coordinates: down ? lift.c.toReversed() : lift.c };
    lifts.push({ type: "Feature", id: lift.osm, geometry: line, properties });
    // A station at each end, but where a railway's next piece goes on: the style draws the top one only when the
    // lift's status is known.
    if (!lift.joined?.includes("start")) {
      const start = { type: "Point", coordinates: lift.c[0] };
      stations.push({ type: "Feature", id: lift.osm, geometry: start, properties: { ...properties } });
    }
    if (!lift.joined?.includes("end")) {
      const top = { type: "Point", coordinates: lift.c.at(-1) };
      stations.push({ type: "Feature", id: lift.osm, geometry: top, properties: { ...properties, top: true } });
    }
  }
  return { runs, lifts, stations };
}

function skiLabel({ properties: p }) {
  const box = el("div", {}, el("b", {}, p.name || p.kind));
  const state = SKI_STATES[p.state] ?? (statusUnknown(p) ? t("Status not known") : "");
  const said = [p.name ? p.kind : "", capitalized(state)].filter(Boolean);
  if (said.length) box.append(el("div", {}, said.join(" · ")));
  if (p.heights) box.append(el("div", {}, p.heights));
  // Its vertical is in its heights.
  const { values, notes } = skiFacts(p);
  const facts = [...values.filter(([name]) => name !== t("Vertical")).map(([name, v]) => `${name}: ${v}`), ...notes];
  if (facts.length) box.append(el("div", {}, facts.join(" · ")));
  if (p.resort) box.append(el("div", { class: "sub" }, p.resort));
  return box;
}

const SHAPES_ZOOM = FROM_ZOOM - 0.5; // from here on the shapes are worked out, a little before they show

// The box the shapes are asked for: half as much again each way as the map shows at SHAPES_ZOOM, so that zooming out or
// a short way along finds them there.
/** @returns {import("./ski-chevrons.js").Box} */
function around(map) {
  const bounds = map.getBounds();
  const [w, s, e, n] = [bounds.getWest(), bounds.getSouth(), bounds.getEast(), bounds.getNorth()];
  const more = (1.5 * 2 ** Math.max(0, map.getZoom() - SHAPES_ZOOM)) / 2;
  const [x, y] = [(w + e) / 2, (s + n) / 2];
  return [x - (e - w) * more, y - (n - s) * more, x + (e - w) * more, y + (n - s) * more];
}

/** @param {number[]} box @param {import("maplibre-gl").LngLatBounds} bounds */
const holds = ([w, s, e, n], bounds) =>
  bounds.getWest() >= w && bounds.getSouth() >= s && bounds.getEast() <= e && bounds.getNorth() <= n;

// The ski style's sources and layers (assets/ski-style.json), under the labels, and the pistes and lifts
// of the tiles in view in them. With highlight (a resort's key, or several, as a ski area's page has), those
// resorts' are drawn strong and the others faded, and without, those of areas liftradar has no resort for are grey; names maps resort keys
// to the names shown in the tooltips (otherwise those the tiles give); minZoom, from where they're drawn;
// tips: false for no tooltips (the map page, where a click on the area shows the resort), "hover" for the
// name alone, and none on a tap (the resort and area pages, where a press opens its popup: resort-map.js). The resorts'
// outlines go in the source "ski-areas" and their links in "ski-links" (the map page fills them).
// Resolves once the tiles of the first view are drawn, with the features of every tile loaded (it grows as more load).
// onStates: called when the statuses of a resort in view have loaded (for a legend). index: the page's, when it has
// it (otherwise it's loaded here), for which resorts have a details file to ask for. within: the tiles of these bounds,
// all at once, whatever the zoom and the view (the 3D page's diorama, seen whole from afar).
// shapes: false for lines at every zoom, without ski-wide.js.
function skiLayers(
  map,
  ski,
  {
    highlight = /** @type {string | string[] | null} */ (null),
    names = new Map(),
    minZoom = SKI_MIN_ZOOM,
    tips = /** @type {boolean | "hover"} */ (true),
    onStates = /** @type {(() => void) | null} */ (null),
    index = /** @type {Index | Promise<Index> | null} */ (null),
    within = /** @type {import("maplibre-gl").LngLatBounds | null} */ (null),
    shapes = true,
  } = {},
) {
  const empty = { type: "FeatureCollection", features: [] };
  for (const id of Object.keys(ski.style.sources)) {
    map.addSource(id, { type: "geojson", data: empty, ...(id === "ski-runs" && { attribution: SKI_ATTRIBUTION }) });
  }
  // Several resorts as "|at/a|at/b|", which the style finds each of in (DEVELOPMENT.md "Ski map style").
  map.setGlobalStateProperty(
    "highlight",
    Array.isArray(highlight) ? (highlight.length ? `|${highlight.join("|")}|` : "") : (highlight ?? ""),
  );
  map.setGlobalStateProperty("picked", "");
  const before = firstLabel(map);
  // The pistes are shapes (ski-wide.js), under the map's relief.
  const theme = darkMode() ? "dark" : "light";
  const trails = trailStyle(ski.style);
  if (shapes) {
    map.addSource("ski-wide", { type: "geojson", data: empty });
    map.addSource("ski-wide-arrows", { type: "geojson", data: empty });
    map.addSource(MARKS, { type: "geojson", data: empty });
    map.addSource(LAMPS, { type: "geojson", data: empty });
    addStripes(map, ski.style, theme);
    addArrows(map, ski.style, theme);
    addLamp(map);
    dimRoads(map);
  }
  for (const layer of skiStyleLayers(
    shapes ? withMarks(withLights(withArrows(wideStyle(trails, theme), theme))) : trails,
    minZoom,
  )) {
    const relief = layer.metadata?.["under-relief"] && map.getLayer("hillshade") ? "hillshade" : null;
    map.addLayer(layer, relief ?? (layer.metadata?.["above-labels"] ? undefined : before));
  }
  if (tips) {
    // The one marked (resort-map.js) has its own.
    const marked = ({ properties: p }) => {
      const key = map.getGlobalState().marked;
      return key && [p.item, p.sled, p.park, p.way].includes(key);
    };
    const name = ({ properties: p }) => el("b", {}, p.name || p.ref || p.kind);
    const label = tips === "hover" ? name : skiLabel;
    hoverTip(map, SKI_HIT, (f) => (marked(f) ? null : label(f)), { taps: tips !== "hover" });
  }

  /** @type {Record<"runs" | "lifts" | "stations", any[]>} */
  const data = { runs: [], lifts: [], stations: [] };
  const sources = { runs: "ski-runs", lifts: "ski-lifts", stations: "ski-stations" };
  const loaded = new Set();
  const drawn = new Set();
  const draw = (key) => {
    map.getSource(sources[key]).setData({ type: "FeatureCollection", features: data[key] });
    if (shapes && key === "lifts") drawMarks(map, ski.style, theme, data.lifts);
    if (shapes && key === "runs") {
      shapesOld = true;
      drawShapes();
    }
  };
  // The shapes, only once the map is about where they show, once for what comes in together, and only those round the
  // view: more of them when the map leaves where they are (`shapesIn`).
  let shapesOld = false;
  let shapesSoon = 0;
  /** @type {import("./ski-chevrons.js").Box | null} */
  let shapesIn = null;
  /** @type {any[]} */
  const pistes = [];
  let seen = 0;
  const thread = shapeThread(({ wide, arrows }) => {
    map.getSource("ski-wide")?.setData({ type: "FeatureCollection", features: wide });
    map.getSource("ski-wide-arrows")?.setData({ type: "FeatureCollection", features: arrows });
  });
  const drawShapes = () => {
    if (!shapes || shapesSoon || map.getZoom() < SHAPES_ZOOM) return;
    if (!shapesOld && (!shapesIn || holds(shapesIn, map.getBounds()))) return;
    shapesSoon = window.setTimeout(() => {
      shapesSoon = 0;
      shapesOld = false;
      for (; seen < data.runs.length; seen++) {
        const run = data.runs[seen];
        if (isPiste(run) || isPark(run)) pistes.push(run);
      }
      map.getSource(LAMPS)?.setData({ type: "FeatureCollection", features: lampPoints(pistes) });
      shapesIn = around(map);
      thread.ask(pistes, shapesIn);
    }, 50);
  };
  map.on("remove", () => {
    window.clearTimeout(shapesSoon);
    shapesSoon = -1;
    thread.stop();
  });
  map.on("moveend", drawShapes);
  map.on("zoom", drawShapes);

  // Experimental: lifts and pistes linked to a resort's details file get its status (`state`), and the
  // others of a resort with statuses "unknown"; the style draws each by it. They also get its length (`length_m`,
  // or `map_length_m`, measured on the map, when the source has none) and, for pistes (whose lines in the tiles have
  // no elevation), their bottom and top on the map (`bottom`, `top`, `heights`, as the lifts have from their lines).
  const states = new Map(); // "<country>/<id>/<item id>" -> status
  /** @type {Map<string, DetailsLift | DetailsSlope>} */
  const items = new Map();
  // The sledge runs linked to one of a resort's file (`sled`), by their status there.
  /** @type {Map<string, SledRun>} */
  const sledRuns = new Map(); // "<country>/<id>/<name>"
  const withStates = new Set(); // the resorts whose details are loaded
  /** @type {Map<string, Resort>} */
  const parkLists = new Map(); // the resorts' files that list snow parks
  /** @type {WeakMap<any, string>} */
  const parkStates = new WeakMap(); // a park's feature -> its status there
  const asked = new Set();
  const restyle = (f) => {
    const p = f.properties;
    const sled = sledRuns.get(p.sled);
    const state =
      (sled?.status === "unknown" ? null : sled?.status) ??
      (parkStates.get(f) === "unknown" ? null : parkStates.get(f)) ??
      states.get(p.item) ??
      parkStates.get(f) ??
      (withStates.has(p.lr) ? "unknown" : null);
    if (state) p.state = state;
    else delete p.state;
    if (sled?.length_m) p.length_m = sled.length_m;
    else if (sled?.map_length_m) p.map_length_m = sled.map_length_m;
    const item = items.get(p.item);
    if (!item) return;
    // The whole slope's: its area and its lines on the map don't always both say so.
    if ("difficulty" in item && (item.lit || item.map_lit)) p.lit = true;
    if (item.length_m) p.length_m = item.length_m;
    else if (item.map_length_m) p.map_length_m = item.map_length_m;
    if (p.bottom == null && item.map_bottom_m != null && item.map_top_m != null) {
      Object.assign(p, { bottom: item.map_bottom_m, top: item.map_top_m });
      p.heights = `${p.bottom} → ${p.top} m (${p.top - p.bottom} m)`;
    }
  };
  // The resorts with a details file that lists their lifts and slopes (the index's `details`), so that only theirs
  // are asked for; null when the index can't be read, or is older than `details` in it: every resort's then.
  const listed = Promise.resolve(index ?? loadIndex())
    .then((i) => (i.resorts.some((r) => r.details) ? new Set(i.resorts.filter((r) => r.details).map(resortKey)) : null))
    .catch(() => null);
  /** @param {SkiTile} tile */
  const loadStates = async (tile) => {
    const keys = await listed;
    for (const f of [...tile.lifts, ...tile.runs]) {
      const resort = f.item?.split("/").slice(0, 2).join("/");
      if (!resort || asked.has(resort)) continue;
      asked.add(resort);
      if (keys && !keys.has(resort)) continue;
      fetch(`/json/${resort}.details.json`, { cache: "no-cache" })
        .then((response) => (response.ok ? /** @type {Promise<ResortDetails>} */ (response.json()) : null))
        .then((details) => {
          if (!details) return;
          // Files with only the resort's bottom and top have no lists.
          for (const i of [...(details.lifts ?? []), ...(details.slopes ?? [])]) {
            if (i.status) states.set(`${resort}/${i.id}`, i.status);
            items.set(`${resort}/${i.id}`, i);
          }
          withStates.add(resort);
          for (const key of Object.keys(data)) {
            data[key].forEach(restyle);
            draw(key);
          }
          onStates?.();
        })
        .catch(() => asked.delete(resort));
    }
  };

  // The tiles a resort's parks can be in: those of its outline, and a little round it.
  /** @type {Map<string, string[]>} */
  const tilesOf = new Map();
  const resortTiles = (/** @type {string} */ resort) => {
    const known = tilesOf.get(resort);
    if (known) return known;
    const area = ski.resorts.get(resort);
    const paths = [];
    if (area) {
      const box = geometryBounds(area.geometry);
      const pad = 0.01;
      const [x0, y0] = tileOf([box.getWest() - pad, box.getNorth() + pad]);
      const [x1, y1] = tileOf([box.getEast() + pad, box.getSouth() - pad]);
      for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) paths.push(`${x}/${y}`);
    }
    tilesOf.set(resort, paths);
    return paths;
  };
  const arrived = new Set(); // the tiles that have loaded, or aren't there
  // Whether all its parks are in: until then they're told only by name, as "the only one" may not be.
  const complete = (/** @type {string} */ resort) => {
    const paths = resortTiles(resort);
    return paths.length > 0 && paths.every((path) => arrived.has(path));
  };

  // The snow parks' statuses by their resort's list, for its popup too (`parks`): the entries that are this one, where
  // that says more than its name, or all of them where it isn't clear which is.
  const linkLists = (/** @type {Iterable<string>} */ resorts) => {
    for (const resort of resorts) {
      const report = parkLists.get(resort);
      if (!report) continue;
      const list = report.snow_parks ?? [];
      const shapes = data.runs.filter((f) => isPark(f) && f.properties.lr === resort);
      const links = linkParks(list, shapes, [report.name, ...(report.aliases ?? [])], complete(resort));
      for (const f of shapes) {
        const link = links.get(f);
        parkStates.set(f, link?.status ?? "unknown");
        const own = link?.entries.length === 1 && sameName(link.entries[0].name, f.properties.name ?? "");
        const told = own ? [] : (link?.entries ?? list);
        if (told.length) f.properties.parks = JSON.stringify(told.map(({ name, status }) => [name, status]));
        else delete f.properties.parks;
        restyle(f);
      }
    }
  };

  // The resorts' own files, for their sledge runs and snow parks.
  const askedReports = new Set();
  /** @param {SkiTile} tile */
  const loadReports = (tile) => {
    for (const run of tile.runs) {
      const park = run.uses?.includes("snow_park") && !run.uses.includes("downhill");
      const resort = run.sled?.split("/").slice(0, 2).join("/") ?? (park ? run.lr : null);
      if (!resort || askedReports.has(resort)) continue;
      askedReports.add(resort);
      fetch(`/json/${resort}.json`, { cache: "no-cache" })
        .then((response) => (response.ok ? /** @type {Promise<Resort>} */ (response.json()) : null))
        .then((report) => {
          for (const sled of report?.sled_runs ?? []) sledRuns.set(`${resort}/${sled.name}`, sled);
          const parks = Boolean(report?.snow_parks?.length);
          if (!report || (!parks && !report.sled_runs?.length)) return;
          if (parks) {
            parkLists.set(resort, report);
            linkLists([resort]);
            loadRest();
          }
          data.runs.forEach(restyle);
          draw("runs");
          if (parks) onStates?.();
        })
        .catch(() => askedReports.delete(resort));
    }
  };

  // The pistes' lengths on the map (`osm_length_m`), for those whose resort gives none: of all the runs OpenSkiData split
  // a way into (they share its id), and an area's of the lines of the same name in its resort.
  const measure = () => {
    const named = ({ properties: p }) =>
      p.lr && (p.name || p.ref) ? `${p.lr}|${p.name}|${p.ref}|${p.difficulty}` : null;
    const sums = new Map();
    for (const f of data.runs) {
      if (f.geometry.type !== "LineString") continue;
      f.metres ??= lineLength(f.geometry.coordinates);
      for (const key of [f.id, named(f)]) if (key) sums.set(key, (sums.get(key) ?? 0) + f.metres);
    }
    for (const f of data.runs) {
      const metres = sums.get(f.geometry.type === "LineString" ? f.id : named(f));
      if (metres) f.properties.osm_length_m = Math.round(metres / 10) * 10;
    }
  };

  const add = (tile) => {
    loadStates(tile);
    loadReports(tile);
    for (const [key, list] of Object.entries(skiFeatures(tile, names))) {
      for (const f of list) {
        // A line crossing tiles is in each of them, whole. Its OSM id alone isn't enough:
        // OpenSkiData splits some ways into several runs, which share it.
        const line = f.geometry.type === "Polygon" ? f.geometry.coordinates[0] : f.geometry.coordinates;
        const id = `${key}:${f.id}:${line[0]}:${line.length}:${f.properties.top ?? ""}`;
        if (drawn.has(id)) continue;
        drawn.add(id);
        restyle(f);
        data[key].push(f);
      }
      if (key === "runs") {
        measure();
        // But for what the resort says itself.
        for (const f of wronglyLit(data.runs)) {
          const slope = items.get(f.properties.item);
          if (!(slope && "lit" in slope && slope.lit)) delete f.properties.lit;
        }
        linkLists(new Set(list.filter(isPark).map((f) => f.properties.lr)));
      }
      draw(key);
    }
  };
  /** @param {string} path a tile's @param {boolean} [seen] whether the view has it, rather than only a resort in it */
  const loadTile = (path, seen = true) => {
    if (seen) inView.add(path);
    if (loaded.has(path)) return null;
    loaded.add(path);
    // 404: nothing there.
    return fetch(`${SKI_URL}/10/${path}.json?b=${ski.build}`)
      .then((response) => (response.ok ? /** @type {Promise<SkiTile>} */ (response.json()) : null))
      .then((tile) => {
        arrived.add(path);
        if (tile) add(tile);
        const ready = [...parkLists.keys()].filter((resort) => resortTiles(resort).includes(path));
        if (!ready.length) return;
        linkLists(ready);
        draw("runs");
      })
      .catch(() => {
        arrived.delete(path);
        loaded.delete(path);
      });
  };
  // The other tiles of the resorts with parks in the view's, for their parks: not those of the resorts that come with them.
  const inView = new Set();
  const loadRest = () => {
    if (within) return; // all at once, and only those
    for (const resort of parkLists.keys()) {
      const paths = resortTiles(resort);
      if (paths.length <= 4 && paths.some((path) => inView.has(path))) for (const path of paths) loadTile(path, false);
    }
  };
  const update = () => {
    const fetches = [];
    if (!within && map.getZoom() < minZoom) return fetches;
    const bounds = within ?? map.getBounds();
    const [x0, y0] = tileOf([bounds.getWest(), bounds.getNorth()]);
    const [x1, y1] = tileOf([bounds.getEast(), bounds.getSouth()]);
    if (!within && (x1 - x0 + 1) * (y1 - y0 + 1) > 16) return fetches;
    for (let x = x0; x <= x1; x++) {
      for (let y = y0; y <= y1; y++) {
        const fetching = loadTile(`${x}/${y}`);
        if (fetching) fetches.push(fetching);
      }
    }
    loadRest();
    return fetches;
  };
  map.on("moveend", update);
  return Promise.all(update()).then(() => data);
}

// The pistes and lifts over the map, when there are ski tiles. Resolves once those in view are drawn (see skiLayers).
export function addPistes(map, ski, options = {}) {
  return ski ? skiLayers(map, ski, options) : Promise.resolve(null);
}
