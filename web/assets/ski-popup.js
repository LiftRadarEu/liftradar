// A lift's or piste's popup, on the map of all resorts (map.js) and on a resort's or an area's (resort-map.js).

import { el } from "./dom.js";
import { capitalized } from "./format.js";
import { t } from "./i18n.js";
import { SKI_STATES, skiFacts, statusUnknown } from "./ski.js";

const LISTED = 8;
// A snow park's entries on its resort's list, or all of the list's where it isn't clear which it is.
/** @param {[string, "open" | "closed" | "unknown"][]} entries */
const listed = (entries) =>
  el(
    "div",
    { class: "listed" },
    el("div", { class: "label" }, t("On the resort's list")),
    ...entries
      .slice(0, LISTED)
      .map(([name, status]) =>
        el(
          "div",
          {},
          el("span", {}, name),
          el("b", { "data-status": status }, SKI_STATES[status] ?? t("Status not known")),
        ),
      ),
    entries.length > LISTED ? "…" : "",
  );

// Its name (or number) and status, what it is, its heights and what else is known of it, then the ways on to its resort
// (actions), or only that resort's name.
/** @param {Record<string, any>} p its properties (skiFeatures) @param {HTMLElement[]} actions */
export function skiPopup(p, ...actions) {
  const state = { open: "open", closed: "closed", preparation: "closed" }[p.state];
  const head = el("div", { class: "head" }, el("span", { class: "name" }, p.name || p.ref || p.kind));
  if (state) {
    head.append(
      el("span", { class: "status-pill status-badge", "data-status": state }, capitalized(SKI_STATES[p.state])),
    );
  } else if (statusUnknown(p)) {
    head.append(el("span", { class: "status-pill status-badge", "data-status": "no_report" }, t("Status not known")));
  }
  const content = el("div", { class: "popup" }, head);
  const what = [p.name && p.ref !== p.name ? p.ref : "", p.kind].filter(Boolean).join(" · ");
  content.append(el("div", { class: "where" }, what));
  if (p.bottom != null && p.top != null) content.append(el("div", { class: "where" }, `${p.bottom} → ${p.top} m`));
  if (p.parks) content.append(listed(JSON.parse(p.parks)));
  const { values, notes, osm } = skiFacts(p);
  if (notes.length) content.append(el("div", { class: "where" }, notes.join(" · ")));
  if (values.length) {
    content.append(
      el(
        "div",
        { class: "values wide" },
        ...values.map(([label, value]) => el("div", {}, el("div", { class: "label" }, label), el("b", {}, value))),
      ),
    );
  }
  if (osm) content.append(el("div", { class: "foot" }, t("Details from OpenStreetMap")));
  if (actions.length) content.append(el("div", { class: "actions resort" }, ...actions));
  else if (p.resort) content.append(el("div", { class: "foot" }, p.resort));
  return content;
}
