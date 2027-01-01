// The resort page's card of its snow parks (experimental `snow_parks`): what its source lists, apart from the slopes, as
// they aren't counted among them.

import { el } from "./dom.js";
import { t } from "./i18n.js";
import { linkParks } from "./park-links.js";
import { mapButton, mapItems } from "./resort-map.js";
import { STATUS_LABELS } from "./status.js";

const KINDS = { park: t("Snowpark"), fun_slope: t("Fun slope"), cross: t("Ski or boarder cross") };
const ORDER = ["open", "unknown", "closed"];

/** @param {Resort} r */
export function parksCard(r) {
  const parks = r.snow_parks ?? [];
  if (!parks.length) return null;
  /** @type {Map<typeof parks[number], HTMLElement>} */
  const names = new Map();
  const rows = [...parks]
    .sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status))
    .map((park) => {
      const name = el("h3", {}, park.name);
      names.set(park, name);
      return el(
        "article",
        { class: "park-row run-head" },
        name,
        park.kind ? el("span", { class: "run-facts" }, KINDS[park.kind]) : "",
        el(
          "span",
          { class: "status status-badge", "data-status": park.status === "unknown" ? "no_report" : park.status },
          park.status === "unknown" ? t("Status not known") : STATUS_LABELS[park.status],
        ),
      );
    });
  // The names of those found on the map show them there.
  mapItems.then((onMap) => {
    if (!onMap) return;
    for (const [shape, { entries, sure }] of linkParks(parks, onMap.parks(), [r.name, ...(r.aliases ?? [])])) {
      if (!sure) continue;
      for (const park of entries) {
        const name = names.get(park);
        const key = shape.properties.park ?? shape.properties.way;
        if (name && key && !name.querySelector("button")) name.replaceChildren(mapButton(onMap, key, park.name));
      }
    }
  });
  return el("section", { class: "card parks", id: "snowparks" }, el("h2", {}, t("Snowparks")), ...rows);
}
