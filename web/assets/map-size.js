// The maps on the resort, area and country pages, enlarged to the whole window and back: a button on the map moves it
// into a dialog, which Esc and Android's back close too, and which works where a phone has no full screen for a page's
// part (iPhone).

import { el } from "./dom.js";
import { t } from "./i18n.js";

const ENLARGE =
  '<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor"' +
  ' stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7"/></svg>';

/**
 * What stands for the map in the page: its container or, while that's enlarged, what keeps its place there.
 * @param {HTMLElement} container @returns {HTMLElement}
 */
export const inPage = (container) => document.querySelector(".map-stand") ?? container;

/**
 * Called with the map as it opened. `home`: the view of all it opened on, at its size now; `away`: whether it has left
 * that view. The wheel zooms the map in the page only once it has been clicked, so the page scrolls past it; enlarged,
 * always.
 * @param {import("maplibre-gl").Map} map @param {HTMLElement} container
 */
export function enlargeable(map, container) {
  const opened = { center: map.getCenter(), zoom: map.getZoom() };
  const bounds = map.getBounds();
  let big = false;
  const home = () => {
    const camera = big ? map.cameraForBounds(bounds) : undefined;
    return { center: camera?.center ?? opened.center, zoom: camera?.zoom ?? opened.zoom };
  };
  const away = () => {
    const { center, zoom } = home();
    return Math.abs(map.getZoom() - zoom) >= 0.05 || map.project(center).dist(map.project(map.getCenter())) >= 20;
  };
  const wheelOnClick = () => map.once("click", () => map.scrollZoom.enable());
  wheelOnClick();

  const enlarge = el("button", { type: "button", class: "map-enlarge" });
  enlarge.innerHTML = ENLARGE;
  enlarge.append(t("Enlarge the map"));
  const box = el("div", { class: "maplibregl-ctrl" }, enlarge);
  map.addControl({ onAdd: () => box, onRemove: () => box.remove() }, "bottom-left");

  // At its new size: all of it again if that's what it showed, or the same place as much closer or farther.
  /** @param {() => void} move */
  const resize = (move) => {
    const from = away() ? { center: map.getCenter(), zoom: map.getZoom() - home().zoom } : null;
    move();
    map.resize();
    map.jumpTo(from ? { center: from.center, zoom: home().zoom + from.zoom } : home());
  };

  enlarge.addEventListener("click", () => {
    const close = el("button", { type: "button", class: "map-shrink" }, el("span", { "aria-hidden": "true" }, "×"));
    close.append(t("Close"));
    const dialog = /** @type {HTMLDialogElement} */ (
      el("dialog", { class: "map-big", "aria-label": container.getAttribute("aria-label") ?? "" }, close)
    );
    const stand = el("div", { class: "map-stand" });
    const wheel = map.scrollZoom.isEnabled();
    close.addEventListener("click", () => dialog.close());
    dialog.addEventListener("close", () => {
      resize(() => {
        stand.replaceWith(container);
        big = false;
      });
      dialog.remove();
      if (!wheel) {
        map.scrollZoom.disable();
        wheelOnClick();
      }
      enlarge.focus({ preventScroll: true });
    });
    document.body.append(dialog);
    dialog.showModal();
    resize(() => {
      container.replaceWith(stand);
      dialog.append(container);
      big = true;
    });
    map.scrollZoom.enable();
  });
  return { home, away };
}
