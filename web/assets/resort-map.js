// The resort page's map (resort.html, with resort.js): the resort's area, and the lists' lifts and slopes on it.

// The resort map's lifts, pistes and sledge runs linked to the lists (their `item` or `sled`), once drawn, and how to
// show one of them there: null without a map or ski tiles.

import * as maplibregl from "maplibre-gl";
import { baseMap, cssColor, firstLabel } from "./basemap.js";
import { resortKey } from "./data.js";
import { el } from "./dom.js";
import { t } from "./i18n.js";
import { addPistes, geometryBounds, liftEnds, loadSki, SKI_MIN_ZOOM } from "./ski.js";
import { liftLoader } from "./widgets.js";
/**
 * @typedef {{ items: Set<string>, show: (key: string, button: HTMLElement) => void, clear: () => void,
 *   rise: (key: string) => number | null } | null} MapItems
 */
/** @type {(value: MapItems) => void} */
export let mapItemsReady = () => {};
/** @type {Promise<MapItems>} */
export const mapItems = new Promise((resolve) => {
  mapItemsReady = resolve;
});

/** @param {string} key an `item` or `sled` @returns {import("maplibre-gl").ExpressionFilterSpecification} */
const keyed = (key) => ["any", ["==", ["get", "item"], key], ["==", ["get", "sled"], key]];

/**
 * A name as a button that shows it on the map, pressed again to stop.
 * @param {NonNullable<MapItems>} onMap @param {string} key @param {string} name
 */
export function mapButton(onMap, key, name) {
  const button = el("button", { type: "button", class: "on-map", "aria-pressed": "false" }, name);
  button.addEventListener("click", () => onMap.show(key, button));
  return button;
}

/**
 * The point halfway along a line, by its length (a lift can be its two ends alone), and that length in metres.
 * @param {number[][]} line
 */
function halfway(line) {
  const points = line.map(([lon, lat]) => new maplibregl.LngLat(lon, lat));
  const steps = points.slice(1).map((point, i) => point.distanceTo(points[i]));
  const length = steps.reduce((sum, step) => sum + step, 0);
  let left = length / 2;
  let i = 0;
  while (i < steps.length - 1 && left > steps[i]) left -= steps[i++];
  const [a, b] = [points[i], points[i + 1] ?? points[i]];
  const share = steps[i] ? left / steps[i] : 0;
  return { at: new maplibregl.LngLat(a.lng + (b.lng - a.lng) * share, a.lat + (b.lat - a.lat) * share), length };
}

// A lift or piste picked in a list: a wide glowing band under its line, which pulses as it's picked, the line itself
// drawn again over all the others in the accent colour (on a casing), its name by it, and the map moved onto it.
// From the features of every tile loaded (skiLayers), not those the map has in view: one picked out of view
// wouldn't be found, and one partly in view only partly.
/**
 * @param {import("maplibre-gl").Map} map @param {HTMLElement} container
 * @param {{ runs: import("geojson").Feature[], lifts: import("geojson").Feature[] } | null} features
 * @returns {MapItems}
 */
const BAND_WIDTH = 18;
const PULSE_MS = 1400;
// How much of the map's own place has to be in view for the map to be there rather than pinned.
const PLACE_SEEN = 0.6;
// The map's buttons at its right edge, with their margins.
const BUTTONS_WIDTH = 50;
const NONE = keyed("");
function pickOnMap(map, container, features) {
  if (!features) return null;
  const sources = ["ski-runs", "ski-lifts"].filter((id) => map.getSource(id));
  const keys = (/** @type {import("geojson").Feature} */ f) =>
    [f.properties?.item, f.properties?.sled].filter((key) => key);
  const all = () => [...features.lifts, ...features.runs];
  /** @type {Set<string>} */
  const items = new Set(all().flatMap(keys));
  if (!items.size) return null;
  const accent = cssColor("--accent");
  const layers = [];
  for (const id of sources) {
    const filter = NONE;
    const layout = { "line-cap": "round", "line-join": "round" };
    map.addLayer(
      {
        id: `picked-${id}`,
        type: "line",
        source: id,
        filter,
        layout,
        paint: { "line-color": accent, "line-width": BAND_WIDTH, "line-opacity": 0.45, "line-blur": 4 },
      },
      // Under the lifts and pistes themselves.
      map.getLayer("ski-run-areas") ? "ski-run-areas" : undefined,
    );
    // Over them, under the names (so its own stays readable).
    const over = map.getLayer("ski-run-names") ? "ski-run-names" : undefined;
    map.addLayer(
      {
        id: `picked-${id}-casing`,
        type: "line",
        source: id,
        filter,
        layout,
        paint: { "line-color": cssColor("--bg"), "line-width": 9 },
      },
      over,
    );
    map.addLayer(
      {
        id: `picked-${id}-line`,
        type: "line",
        source: id,
        filter,
        layout,
        paint: { "line-color": accent, "line-width": 5 },
      },
      over,
    );
    layers.push(`picked-${id}`, `picked-${id}-casing`, `picked-${id}-line`);
  }
  const setFilter = (filter) => {
    for (const id of layers) map.setFilter(id, filter);
  };
  const tag = new maplibregl.Popup({
    closeButton: false,
    closeOnClick: false,
    className: "map-tip",
    offset: 10,
    // Clear of the map's buttons on the right.
    padding: { top: 0, bottom: 0, left: 0, right: BUTTONS_WIDTH },
  });
  // The band swells and settles twice as it's picked, so the eye finds it.
  let pulse = 0;
  const swell = () => {
    const start = performance.now();
    const frame = (now) => {
      const t = (now - start) / PULSE_MS;
      const width = t >= 1 ? BAND_WIDTH : BAND_WIDTH + 14 * Math.sin(t * Math.PI * 2) ** 2;
      for (const id of layers) if (!/-(casing|line)$/.test(id)) map.setPaintProperty(id, "line-width", width);
      if (t < 1) pulse = requestAnimationFrame(frame);
    };
    cancelAnimationFrame(pulse);
    pulse = requestAnimationFrame(frame);
  };
  /** @type {HTMLElement | null} */
  let picked = null;
  // On a narrow screen the map is after the lists: while something is picked it's pinned to the top of the window, over
  // the list, except while its own place is in view. Beside the lists (a wide screen) it's always in sight.
  const place = /** @type {HTMLElement} */ (container.parentElement);
  let pinned = false;
  const narrow = matchMedia("(max-width: 860px)");
  const pin = () => {
    const { top, bottom, height } = place.getBoundingClientRect();
    const seen = Math.min(bottom, innerHeight) - Math.max(top, 0);
    const on = picked !== null && narrow.matches && seen < height * PLACE_SEEN;
    if (on === pinned) return;
    pinned = on;
    container.classList.toggle("pinned", on);
    map.resize();
  };
  new IntersectionObserver(pin, { threshold: PLACE_SEEN }).observe(place);
  narrow.addEventListener("change", pin);
  return {
    items,
    // How far a lift climbs on the map: from the lowest to the highest end of its lines. A lift with a middle
    // station can be two lines (its sections) linked to the one item, as its length is their sum.
    rise(key) {
      const ends = features.lifts
        .filter((f) => f.properties?.item === key && f.geometry.type === "LineString")
        .map((f) => liftEnds(/** @type {import("geojson").LineString} */ (f.geometry).coordinates))
        .filter((e) => e !== null);
      if (!ends.length) return null;
      return Math.max(...ends.map((e) => e[1])) - Math.min(...ends.map((e) => e[0]));
    },
    clear() {
      picked?.setAttribute("aria-pressed", "false");
      picked = null;
      setFilter(NONE);
      tag.remove();
      pin();
    },
    show(key, button) {
      const off = picked === button;
      picked?.setAttribute("aria-pressed", "false");
      picked = off ? null : button;
      button.setAttribute("aria-pressed", String(!off));
      const lines = all().filter((f) => keys(f).includes(key));
      // Its areas (`poly`) have the item of the line along them: only the line is drawn over, if it has one.
      const line = lines.some((f) => f.geometry.type === "LineString");
      setFilter(off ? NONE : line ? ["all", keyed(key), ["==", ["geometry-type"], "LineString"]] : keyed(key));
      tag.remove();
      pin();
      if (off) return;
      const bounds = new maplibregl.LngLatBounds();
      for (const f of lines) bounds.extend(geometryBounds(f.geometry));
      if (bounds.isEmpty()) return;
      const space = pinned ? 45 : 60;
      const padding = { top: space, bottom: space, left: space, right: space + BUTTONS_WIDTH / 2 };
      map.fitBounds(bounds, { padding, maxZoom: 14 });
      // Its name at the middle of its longest line (a piste can be many pieces), once the map is there.
      const [longest] = lines
        .flatMap((f) =>
          f.geometry.type === "LineString" ? [{ ...halfway(f.geometry.coordinates), p: f.properties }] : [],
        )
        .sort((a, b) => b.length - a.length);
      // One drawn only as an area has no line: the middle of it all.
      const p = longest?.p ?? lines[0].properties ?? {};
      map.once("moveend", () => {
        swell();
        tag
          .setLngLat(longest?.at ?? bounds.getCenter())
          .setDOMContent(el("b", {}, p.name || p.ref || p.kind))
          .addTo(map);
      });
      // Pinned, the name must not be under it (the page's scroll-padding).
      (pinned ? button : container).scrollIntoView({ behavior: "smooth", block: "nearest" });
    },
  };
}

// Resort map: only this resort's area (or point), with its pistes and lifts strong and the
// neighbours' faded; "Map of all resorts" shows the other resorts. The wheel zooms it only
// once it has been clicked, so the page scrolls past it. Shown once it has drawn the base map, the
// relief and the pistes (or after a few seconds), rather than each as it comes.
/** @param {Resort} r */
export async function resortMap(r, container) {
  container.classList.add("loading");
  const loader = liftLoader();
  container.append(loader);
  const start = r.location
    ? { center: [r.location.lon, r.location.lat], zoom: 12 }
    : { center: [11.9, 47.25], zoom: 6 };
  const loading = loadSki();
  // Above the map, as soon as the ski tiles say the resort has an area (the 3D map needs it, which the resorts
  // without one lack), rather than once the map has drawn.
  loading.then((ski) => {
    if (!ski?.resorts.has(resortKey(r))) return;
    // A block of land cut out with its peaks, seen from above at an angle: the 3D map's diorama. The block's
    // sides in two shades, the ridges in the accent.
    const icon = el("span", { class: "icon", "aria-hidden": "true" });
    icon.innerHTML =
      '<svg width="28" height="28" viewBox="0 0 24 24"><path fill="currentColor" opacity=".45" d="M2 15.5v2.5l10 5v-2.5z"/><path fill="currentColor" opacity=".7" d="M22 15.5v2.5l-10 5v-2.5z"/><path fill="currentColor" d="M2 15.5 7.5 9l3 3.2L14.5 5l4 6 3.5 4.5-10 5z"/><path fill="none" stroke="var(--accent)" stroke-width="1.2" stroke-linejoin="round" d="M14.5 5 13.5 11l2.4 2.6M7.5 9l.2 4.3"/></svg>';
    container.parentElement?.before(
      el(
        "a",
        { class: "map-3d", href: `3d.html?r=${resortKey(r)}` },
        icon,
        el(
          "span",
          { class: "text" },
          el("b", {}, t("See the resort in 3D")),
          t("Every lift and piste on the real terrain"),
        ),
        el("span", { class: "go", "aria-hidden": "true" }, "→"),
      ),
    );
  });
  // Opened on the area when there is one, rather than moving there once it's known.
  const view = loading.then((ski) => {
    const area = ski?.resorts.get(resortKey(r));
    if (!area) return start;
    return { bounds: geometryBounds(area.geometry), fitBoundsOptions: { padding: 20, maxZoom: 14 } };
  });
  const [map, ski] = await Promise.all([
    baseMap(
      container,
      view.then((v) => ({ ...v, scrollZoom: false })),
      { controls: "top-right" },
    ),
    loading,
  ]);
  map.once("click", () => map.scrollZoom.enable());
  /** @type {MapItems} */
  let onMap = null;
  // Back to the view the map opened at, once it has moved (zoomed, dragged, or onto a lift picked in a list),
  // and nothing picked.
  const home = { center: map.getCenter(), zoom: map.getZoom() };
  const label = t("Show the whole resort");
  const reset = el("button", { type: "button", class: "map-reset", title: label, "aria-label": label });
  reset.innerHTML =
    '<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor"' +
    ' stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>';
  const resetBox = el("div", { class: "maplibregl-ctrl maplibregl-ctrl-group", hidden: "" }, reset);
  map.addControl({ onAdd: () => resetBox, onRemove: () => resetBox.remove() }, "top-right");
  // Pinned over a list, a × in its place: it lets go of the map, which goes back to its own place.
  const close = el("button", { type: "button", class: "map-close", title: t("Close"), "aria-label": t("Close") }, "×");
  resetBox.append(close);
  for (const button of [reset, close]) {
    button.addEventListener("click", () => {
      onMap?.clear();
      map.easeTo(home);
    });
  }
  map.on("moveend", () => {
    const off = map.project(home.center).dist(map.project(map.getCenter()));
    resetBox.hidden = Math.abs(map.getZoom() - home.zoom) < 0.05 && off < 20;
  });
  const area = ski?.resorts.get(resortKey(r));
  if (area) {
    map.addSource("area", { type: "geojson", data: area });
    map.addLayer(
      {
        id: "area",
        type: "line",
        source: "area",
        // Dashed: a boundary, not one more piste.
        paint: { "line-color": cssColor("--boundary"), "line-width": 2, "line-dasharray": [3, 2] },
      },
      firstLabel(map),
    );
  }
  const pistes = addPistes(map, ski, {
    highlight: resortKey(r),
    names: new Map([[resortKey(r), r.name]]),
    // From the zoom the map opens at, however large the resort: its lifts and pistes are always shown.
    minZoom: Math.min(SKI_MIN_ZOOM, Math.floor(map.getZoom())),
  });
  const drawn = pistes.then(() => !map.loaded() && new Promise((resolve) => map.once("idle", resolve)));
  Promise.all([pistes, drawn]).then(([features]) => {
    onMap = pickOnMap(map, container, features);
    mapItemsReady(onMap);
  });
  await Promise.race([drawn, new Promise((resolve) => setTimeout(resolve, 4000))]);
  container.classList.remove("loading");
  loader.remove();
}
