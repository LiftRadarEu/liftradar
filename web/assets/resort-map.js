// The resort page's map (resort.html, with resort.js): the resort's area, and the lists' lifts and slopes on it.

// The resort map's lifts, pistes and sledge runs linked to the lists (their `item` or `sled`), once drawn, and how to
// show one of them there: null without a map or ski tiles.

import * as maplibregl from "maplibre-gl";
import { baseMap, cssColor, firstLabel } from "./basemap.js";
import { resortKey } from "./data.js";
import { el } from "./dom.js";
import { t } from "./i18n.js";
import { enlargeable, inPage } from "./map-size.js";
import { addPistes, geometryBounds, loadSki, SKI_MIN_ZOOM } from "./ski.js";
import { liftLoader, map3dLink } from "./widgets.js";
/**
 * In show(), `slot`: where the map goes on a narrow screen while it's shown, rather than pinned; `gone`: called once it's
 * no longer shown.
 * @typedef {{ items: Set<string>, clear: () => void,
 *   show: (key: string, button: HTMLElement, inList?: { slot: HTMLElement, gone: () => void }) => void } | null} MapItems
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
 * @param {import("maplibre-gl").Map} map @param {HTMLElement} container @param {() => void} whole back to all of it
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
function pickOnMap(map, container, whole, features) {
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
  // Or, for a list with a place for it by the name (resort-board.js), moved there meanwhile.
  let moved = false;
  /** @type {(() => void) | undefined} */
  let gone;
  // Its own place, empty meanwhile, has a button that brings it back.
  const here = el("button", { type: "button", class: "map-here" });
  here.innerHTML =
    '<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor"' +
    ' stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2zM9 4v14M15 6v14"/></svg>';
  here.append(t("Show the map here"));
  here.addEventListener("click", () => {
    const { top } = place.getBoundingClientRect();
    clear();
    whole();
    // The list above is shorter without the map: its place stays where it was pressed.
    scrollTo({ top: scrollY + place.getBoundingClientRect().top - top, behavior: "instant" });
  });
  const home = () => {
    if (!moved) return;
    moved = false;
    here.remove();
    place.append(inPage(container));
    map.resize();
  };
  const narrow = matchMedia("(max-width: 860px)");
  const pin = () => {
    const { top, bottom, height } = place.getBoundingClientRect();
    const seen = Math.min(bottom, innerHeight) - Math.max(top, 0);
    const on = picked !== null && !moved && narrow.matches && seen < height * PLACE_SEEN;
    if (on === pinned) return;
    pinned = on;
    container.classList.toggle("pinned", on);
    map.resize();
  };
  new IntersectionObserver(pin, { threshold: PLACE_SEEN }).observe(place);
  narrow.addEventListener("change", () => {
    if (moved) clear();
    pin();
  });
  const clear = () => {
    picked?.setAttribute("aria-pressed", "false");
    picked = null;
    home();
    setFilter(NONE);
    tag.remove();
    pin();
    const told = gone;
    gone = undefined;
    told?.();
  };
  return {
    items,
    clear,
    show(key, button, inList) {
      const off = picked === button;
      clear();
      if (off) return;
      picked = button;
      button.setAttribute("aria-pressed", "true");
      gone = inList?.gone;
      if (inList && narrow.matches) {
        moved = true;
        inList.slot.append(container);
        place.append(here);
        map.resize();
      }
      const lines = all().filter((f) => keys(f).includes(key));
      // Its areas (`poly`) have the item of the line along them: only the line is drawn over, if it has one.
      const line = lines.some((f) => f.geometry.type === "LineString");
      setFilter(line ? ["all", keyed(key), ["==", ["geometry-type"], "LineString"]] : keyed(key));
      pin();
      const bounds = new maplibregl.LngLatBounds();
      for (const f of lines) bounds.extend(geometryBounds(f.geometry));
      if (bounds.isEmpty()) return;
      const space = pinned || moved ? 45 : 60;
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

// The lists' lifts and slopes on a map, the resort's or a linked area's, and its buttons: back to where it opened, and
// the × while it's pinned. Called with the map as it opened; what it returns, with the lifts and pistes once drawn.
/** @param {import("maplibre-gl").Map} map @param {HTMLElement} container @param {string} label the way back's */
export function pickFromLists(map, container, label) {
  /** @type {MapItems} */
  let onMap = null;
  // Back to the view the map opened at, once it has moved (zoomed, dragged, or onto a lift picked in a list),
  // and nothing picked.
  const { home, away } = enlargeable(map, container);
  const reset = el("button", { type: "button", class: "map-reset", title: label, "aria-label": label });
  reset.innerHTML =
    '<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor"' +
    ' stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 4v6h6M4.6 10a8 8 0 1 1-.4 4.5"/></svg>';
  const resetBox = el("div", { class: "maplibregl-ctrl maplibregl-ctrl-group", hidden: "" }, reset);
  map.addControl({ onAdd: () => resetBox, onRemove: () => resetBox.remove() }, "top-right");
  // Pinned over a list, a × in its place: it lets go of the map, which goes back to its own place.
  const close = el("button", { type: "button", class: "map-close", title: t("Close"), "aria-label": t("Close") }, "×");
  resetBox.append(close);
  for (const button of [reset, close]) {
    button.addEventListener("click", () => {
      onMap?.clear();
      map.easeTo(home());
    });
  }
  map.on("moveend", () => {
    resetBox.hidden = !away();
  });
  /** @param {Parameters<typeof pickOnMap>[3]} features */
  return (features) => {
    onMap = pickOnMap(map, container, () => map.jumpTo(home()), features);
    mapItemsReady(onMap);
  };
}

// Resort map: only this resort's area (or point), with its pistes and lifts strong and the
// neighbours' faded; "Map of all resorts" shows the other resorts. Shown once it has drawn the base map, the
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
    container.parentElement?.before(map3dLink(`3d.html?r=${resortKey(r)}`, t("See the resort in 3D")));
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
  const picking = pickFromLists(map, container, t("Show the whole resort"));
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
  Promise.all([pistes, drawn]).then(([features]) => picking(features));
  await Promise.race([drawn, new Promise((resolve) => setTimeout(resolve, 4000))]);
  container.classList.remove("loading");
  loader.remove();
}
