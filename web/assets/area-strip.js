// A linked ski area's resorts side by side, with the whole area first: each one's open lifts and slopes and its snow,
// and a link to its page. The same strip on the area's page (area.js) and on each of its resorts' (resort.js), where
// the visitor's place in it is marked, so one goes from one to another as between the parts of one place.

import { resortKey } from "./data.js";
import { el } from "./dom.js";
import { kmPair, number, pair, present } from "./format.js";
import { t } from "./i18n.js";
import { areaPage, resortPage } from "./pages.js";
import { kmApprox, openTotals, orderedMembers, STATUS_COLORS, STATUS_LABELS, statusKey } from "./status.js";
import { chevron } from "./widgets.js";

/** @param {IndexResort} r the resort's lifts, slopes and snow while it's open, else its status */
function memberFacts(r) {
  if (statusKey(r) !== "open") return [STATUS_LABELS[statusKey(r)]];
  const { lifts, slopes, snow } = r;
  return [
    lifts?.total ? t("{n} lifts", { n: pair(lifts.open, lifts.total) }) : null,
    slopes?.total_km && present(slopes.open_km)
      ? kmPair(slopes)
      : slopes?.total
        ? t("{n} slopes", { n: pair(slopes.open, slopes.total) })
        : null,
    present(snow.mountain_cm) ? t("{cm} cm of snow", { cm: snow.mountain_cm }) : null,
  ].filter((fact) => fact !== null);
}

// An area's open km of all, where enough of its resorts give theirs.
/** @param {ReturnType<typeof openTotals>} s */
export const areaKm = (s) =>
  s.kmFull && s.km ? `${kmApprox(s, 0)}${pair(number(Math.round(s.kmOpen)), number(Math.round(s.km)))} km` : null;

/** @param {IndexResort[]} members */
function areaFacts(members) {
  const s = openTotals(members);
  return [
    s.lifts ? t("{n} lifts", { n: pair(s.liftsOpen, s.lifts) }) : null,
    areaKm(s) ?? (s.slopes ? t("{n} slopes", { n: pair(s.slopesOpen, s.slopes) }) : null),
  ].filter((fact) => fact !== null);
}

/**
 * The strip of the linked area `id`; `current`: the resort (country/id) whose page it's on, or null on the area's.
 * @param {string} id @param {Groups["groups"][string]} group @param {Map<string, IndexResort>} resorts
 * @param {string | null} [current]
 */
export function areaStrip(id, group, resorts, current = null) {
  const members = orderedMembers(group.members, resorts).flatMap((key) => resorts.get(key) ?? []);
  /** @param {string} href @param {boolean} here @param {(HTMLElement | string)[]} name @param {string[]} facts */
  const part = (href, here, name, facts) =>
    el(
      "li",
      {},
      el(
        // Where the visitor is leads nowhere.
        here ? "div" : "a",
        here ? { class: "part", "aria-current": "page" } : { class: "part", href },
        el("span", { class: "name" }, ...name),
        here ? "" : chevron(),
        ...facts.map((fact) => el("span", { class: "fact" }, fact)),
      ),
    );
  return el(
    "nav",
    { class: "card area-strip", "aria-label": group.name },
    current
      ? el(
          "p",
          { class: "part-of" },
          t("Part of the linked ski area"),
          " ",
          el("a", { href: areaPage(id) }, group.name),
        )
      : "",
    el(
      "ul",
      // Up to six in a row; more in two rows, as even as they go.
      { style: `--columns:${members.length < 6 ? members.length + 1 : Math.ceil((members.length + 1) / 2)}` },
      part(areaPage(id), !current, [t("The whole area")], areaFacts(members)),
      ...members.map((r) =>
        part(
          resortPage(r),
          resortKey(r) === current,
          [
            el("span", { class: "dot", style: `--c:${STATUS_COLORS[statusKey(r)]}`, "aria-hidden": "true" }),
            el("span", { class: "sr-only" }, `${STATUS_LABELS[statusKey(r)]}: `),
            r.name,
          ],
          memberFacts(r),
        ),
      ),
    ),
  );
}
