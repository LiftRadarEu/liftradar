// Every lift and slope of a resort, or of a linked area's resorts (the experimental details files), on the resort's and
// the area's pages: resort-lists.js puts them under the counts by type and difficulty, folded until those are pressed. A
// few are listed with their type, length and vertical; many as names in columns by type, a linked area's by resort, each folded, with a
// search and a filter. A name pressed shows it on the page's map with its length and vertical: beside the lists, or on a
// narrow screen under the name, where the map itself moves meanwhile. The lists are the same built (scripts/resorts.mjs
// and areas.mjs) and drawn in the browser; wireBoard() makes either work.

import { el } from "./dom.js";
import { fold, number, pair } from "./format.js";
import { t } from "./i18n.js";
import { LIFT_TYPE, liftIcon } from "./lifts.js";
import { tidyName } from "./names.js";
import { resortPage } from "./pages.js";
import { MOON } from "./resort-hours.js";
import { mapItems } from "./resort-map.js";
import { SLOPE_BLACK } from "./status.js";
/** @import { MapItems } from "./resort-map.js" */
/** @import { DetailsLift } from "../../types/resort-details" */

/** One of several resorts' details, with what the index says of it: a linked area's lists.
 * @typedef {{ resort: IndexResort, details: ResortDetails }} Member */
/** @typedef {"lifts" | "slopes"} What */

// A value of the data as words: "chair_lift" as "chair lift".
export const label = (text) => text.replaceAll("_", " ");

export const LIFT_TYPES = {
  gondola: t("Gondolas"),
  cable_car: t("Cable cars"),
  chairlift: t("Chairlifts"),
  drag_lift: t("Drag lifts"),
  carpet: t("Carpets"),
  funicular: t("Funiculars"),
  metro: t("Metros"),
  railway: t("Railways"),
  other: t("Other"),
};
// Piste colours as on slope maps; ski routes yellow.
export const DIFFICULTIES = {
  easy: [t("Easy"), "#2a6fdb"],
  intermediate: [t("Intermediate"), "#d62828"],
  difficult: [t("Difficult"), SLOPE_BLACK],
  ski_route: [t("Ski routes"), "#f2b705"],
  other: [t("Other"), "var(--muted)"],
};
// A slope's own colour, where its source gives one (experimental `colour` in the details file): green for the very
// easy slopes of France, Spain and the Nordic countries, yellow and orange Swiss runs, two-colour slopes split.
export const SLOPE_COLOURS = {
  green: [t("Green"), "#2e9e3f"],
  blue: [t("Blue"), "#2a6fdb"],
  red: [t("Red"), "#d62828"],
  black: [t("Black"), SLOPE_BLACK],
  yellow: [t("Yellow"), "#f2b705"],
  orange: [t("Orange"), "#f07c0c"],
};

// The very easy slopes, where the source marks them green, are a group of their own before the easy ones.
const GREEN = "green";
/** @param {DetailsLift | DetailsSlope} item */
const groupOf = (item) =>
  "type" in item ? item.type : item.difficulty === "easy" && item.colour === GREEN ? GREEN : item.difficulty;
const GROUPS = { lifts: Object.keys(LIFT_TYPES), slopes: [GREEN, ...Object.keys(DIFFICULTIES)] };
/** @param {What} what @param {string} group @returns {string} */
const groupName = (what, group) =>
  what === "lifts"
    ? (LIFT_TYPES[group] ?? label(group))
    : group === GREEN
      ? t("Very easy")
      : (DIFFICULTIES[group]?.[0] ?? label(group));

// Where key comes in order (the keys of a list of labels), unknown keys last.
/** @param {string} key @param {string[]} order */
export const rank = (key, order) => (order.includes(key) ? order.indexOf(key) : order.length);

const COLOUR_ORDER = ["green", "blue", "yellow", "orange", "red", "black"];
/** @param {DetailsSlope} s */
const colourRank = (s) => {
  const i = COLOUR_ORDER.indexOf((s.colour ?? "").split("_")[0]);
  return i === -1 ? COLOUR_ORDER.length : i;
};

// Open first (then in preparation, closed, unknown), and within each by type, or the easiest first (green before
// blue), then by name.
const STATUSES = ["open", "preparation", "closed", "unknown"];
/** @template {DetailsLift | DetailsSlope} T @param {T[]} items @param {What} what @returns {T[]} */
const sorted = (items, what) =>
  items.toSorted(
    (a, b) =>
      rank(a.status, STATUSES) - rank(b.status, STATUSES) ||
      rank(groupOf(a), GROUPS[what]) - rank(groupOf(b), GROUPS[what]) ||
      ("type" in a || "type" in b ? 0 : colourRank(a) - colourRank(b)) ||
      a.name.localeCompare(b.name, undefined, { numeric: true }),
  );

/** @param {string} status @param {What} what */
function statusName(status, what) {
  if (status === "open") return what === "lifts" ? t("open") : t("open|slope");
  if (status === "closed") return what === "lifts" ? t("closed") : t("closed|slope");
  return status === "preparation" ? t("in preparation") : t("unknown");
}

// A slope's colours: its own when the source gives them, else its difficulty's.
/** @param {DetailsSlope} s @returns {string[]} */
function slopeColours(s) {
  const own = (s.colour ?? "").split("_").map((c) => SLOPE_COLOURS[c]?.[1]);
  return s.colour && own.every(Boolean) ? own : [DIFFICULTIES[s.difficulty]?.[1] ?? "var(--muted)"];
}
/** @param {string[]} colours */
const swatch = ([a, b]) =>
  el("span", { class: "diff", style: `--c:${b ? `linear-gradient(135deg, ${a} 50%, ${b} 50%)` : a}` });

// Before a name: a lift's dot in its status's colour, a slope's square in its own; a closed one's hollow.
/** @param {DetailsLift | DetailsSlope} item */
function mark(item) {
  const attributes = { class: `mark ${item.status}`, "aria-hidden": "true" };
  if ("type" in item) return el("span", attributes);
  const [a, b] = slopeColours(item);
  const fill = b ? `;--fill:linear-gradient(135deg, ${a} 50%, ${b} 50%)` : "";
  return el("span", { ...attributes, class: `${attributes.class} square`, style: `--c:${a}${fill}` });
}

// The number the resort's map gives a lift or slope ("7a", "C30"), before its name, unless the name starts with it
// ("35 - Rot").
/** @param {{ name: string, ref?: string | null }} item */
function itemRef(item) {
  const ref = item.ref?.trim();
  if (!ref) return [];
  const start = item.name
    .trim()
    .toLowerCase()
    .match(/^[a-z]{0,2}\d{1,3}[a-z]?\b/)?.[0];
  return start === ref.toLowerCase() ? [] : [el("span", { class: "ref" }, ref)];
}

// A moon after the name of a slope with lights, which the resort or OpenStreetMap says it has: not that it's open tonight.
/** @param {{ lit?: true | null, map_lit?: true | null }} item */
function lights(item) {
  if (!item.lit && !item.map_lit) return [];
  const title = item.lit ? t("Has lights for night skiing") : t("Has lights, by OpenStreetMap");
  const moon = el("span", { class: "moon", role: "img", "aria-label": title, title });
  moon.innerHTML = MOON;
  return [moon];
}

// The source's length, or else the one measured on the map (OpenStreetMap, by the weekly ski tiles), with "≈", and how
// far it climbs: by its stations' heights where the source gives them (few do), else ≈ by its line on the map.
/** @param {DetailsLift | DetailsSlope} item */
function measures(item) {
  const metres = (/** @type {number} */ m, /** @type {boolean} */ map) => `${map ? "≈ " : ""}${number(m)} m`;
  const length = item.length_m ?? item.map_length_m;
  const own = "type" in item && item.bottom_m && item.top_m ? Math.abs(item.top_m - item.bottom_m) : null;
  const map = item.map_bottom_m != null && item.map_top_m != null ? Math.abs(item.map_top_m - item.map_bottom_m) : null;
  const rise = own ?? map;
  return {
    length: length ? metres(length, !item.length_m) : null,
    rise: rise ? metres(rise, own === null) : null,
  };
}
const FROM_MAP = () => t("≈ length and height difference on the OpenStreetMap map, where the resort gives none");
const FROM_MAP_NOTE = () =>
  t(
    "The resort doesn't list its lifts. These are from OpenStreetMap: some may be missing, and it doesn't say if they run.",
  );

// A lift or slope: a button that shows it on the map, with what the map's facts say of it as its data. `long`: its type,
// length and vertical under its name.
/** @param {ResortDetails} d @param {DetailsLift | DetailsSlope} item @param {What} what @param {boolean} long @param {string} of its resort, in an area */
function entry(d, item, what, long, of) {
  const { length, rise } = measures(item);
  const kind = "type" in item ? (LIFT_TYPE[item.type] ?? label(item.type)) : groupName(what, groupOf(item));
  const status = statusName(item.status, what);
  const data = {
    "data-key": `${d.country}/${d.id}/${item.id}`,
    "data-kind": of ? `${kind} · ${of}` : kind,
    "data-status": status,
    ...(length ? { "data-length": length } : {}),
    ...(rise ? { "data-rise": rise } : {}),
  };
  const shown = item.status === "closed" || item.status === "preparation" ? status : null;
  const facts = [kind, length, rise && `↑ ${rise}`, shown].filter((fact) => fact);
  return el(
    "li",
    { class: item.status },
    el(
      "button",
      { type: "button", class: "item", "aria-pressed": "false", title: status, ...data },
      mark(item),
      el(
        "span",
        { class: "name" },
        ...itemRef(item),
        tidyName(item.name),
        ...("type" in item ? [] : lights(item)),
        el("span", { class: "sr-only" }, ` (${status})`),
        long ? el("span", { class: "meta" }, facts.join(" · ")) : "",
      ),
    ),
  );
}

/** @param {ResortDetails} d @param {(DetailsLift | DetailsSlope)[]} items @param {What} what @param {boolean} long @param {string} of */
const list = (d, items, what, long, of = "") =>
  el(
    "ul",
    { class: long ? "items long" : "items" },
    ...sorted(items, what).map((item) => entry(d, item, what, long, of)),
  );

// Whether the resort says which run: a list from the map, or a source without them, has no status to count or filter by.
const said = (/** @type {{ status: string }[]} */ items) => items.some((i) => i.status !== "unknown");
/** @param {{ status: string }[]} items */
const count = (items) =>
  said(items) ? pair(items.filter((i) => i.status === "open").length, items.length) : String(items.length);

/** @param {ResortDetails} d @param {What} what @returns {(DetailsLift | DetailsSlope)[]} */
const itemsOf = (d, what) => d[what] ?? [];

// The items by type or difficulty, in the order of the counts.
/** @param {(DetailsLift | DetailsSlope)[]} items @param {What} what */
function grouped(items, what) {
  /** @type {Map<string, (DetailsLift | DetailsSlope)[]>} */
  const groups = new Map();
  for (const item of items) groups.set(groupOf(item), [...(groups.get(groupOf(item)) ?? []), item]);
  return [...groups].toSorted(([a], [b]) => rank(a, GROUPS[what]) - rank(b, GROUPS[what]));
}

/** @param {ResortDetails} d @param {What} what @param {string} of */
const byGroup = (d, what, of = "") =>
  grouped(itemsOf(d, what), what).map(([group, items]) =>
    el(
      "section",
      { class: "of-type" },
      el(
        "h4",
        {},
        what === "lifts" ? liftIcon(group) : "",
        groupName(what, group),
        " ",
        el("span", { class: "n" }, count(items)),
      ),
      list(d, items, what, false, of),
    ),
  );

// A linked area's resort, folded: its name, how many are open, and so by type, in the same columns for each resort.
/** @param {Member} member @param {What} what @param {string[]} groups those the area has */
function resortFold({ resort, details }, what, groups) {
  const items = itemsOf(details, what);
  const own = new Map(grouped(items, what));
  const total = resort[what];
  const cells = groups.map((group) => {
    const of = own.get(group);
    if (!of) return el("span", { class: "none" });
    return el(
      "span",
      { title: groupName(what, group) },
      what === "lifts"
        ? liftIcon(group)
        : swatch([group === GREEN ? SLOPE_COLOURS.green[1] : (DIFFICULTIES[group]?.[1] ?? "var(--muted)")]),
      el("span", { class: "sr-only" }, `${groupName(what, group)} `),
      count(of),
    );
  });
  return el(
    "details",
    { class: "of-resort" },
    el(
      "summary",
      {},
      el("span", { class: "who" }, resort.name),
      el("span", { class: "n" }, total?.total && said(items) ? pair(total.open, total.total) : count(items)),
      el("span", { class: "cells" }, ...cells),
    ),
    what === "lifts" && details.lifts_from_map ? el("p", { class: "meta" }, FROM_MAP_NOTE()) : "",
    ...byGroup(details, what, resort.name),
    el("a", { class: "to-resort", href: resortPage(resort) }, `${resort.name} →`),
  );
}

// More than these are names in columns, with a search; fewer are listed with their length and vertical.
const FEW = { lifts: 15, slopes: 30 };
/** @param {ResortDetails} d */
export const isBig = (d) => itemsOf(d, "lifts").length > FEW.lifts || itemsOf(d, "slopes").length > FEW.slopes;

/** @param {ResortDetails[]} ds @param {What} what */
export const has = (ds, what) => ds.some((d) => itemsOf(d, what).length > 0);

/** @param {(DetailsLift | DetailsSlope)[]} items */
const mapNote = (items) =>
  items.some((i) => Object.values(measures(i)).some((m) => m?.startsWith("≈")))
    ? el("p", { class: "meta note" }, FROM_MAP())
    : "";

/** @param {ResortDetails[]} ds @param {What} what @param {string} title */
export const listTitle = (ds, what, title) =>
  el("h3", {}, title, " ", el("span", { class: "n" }, count(ds.flatMap((d) => itemsOf(d, what)))));

// A small resort's lifts or slopes, all of them.
/** @param {ResortDetails} d @param {What} what */
export const shortList = (d, what) => [
  what === "lifts" && d.lifts_from_map ? el("p", { class: "meta" }, FROM_MAP_NOTE()) : "",
  list(d, itemsOf(d, what), what, true),
  mapNote(itemsOf(d, what)),
];

// A big resort's or a linked area's, with a search, and a filter where the resorts say what's open.
/** @param {ResortDetails[]} ds @param {Member[] | null} members @param {What} what */
export function longList(ds, members, what) {
  const items = ds.flatMap((d) => itemsOf(d, what));
  const of = (/** @type {string} */ status) => items.filter((i) => i.status === status).length;
  const find = what === "lifts" ? t("Find a lift") : t("Find a slope");
  /** @type {[string, string, number][]} */
  const filters = [
    ["", t("All|list"), items.length],
    ["open", t("Open|list"), of("open")],
    ["closed", t("Closed|list"), of("closed")],
  ];
  const groups = grouped(items, what).map(([group]) => group);
  return [
    el(
      "div",
      { class: "tools" },
      el("input", { type: "search", placeholder: find, "aria-label": find, autocomplete: "off" }),
      said(items)
        ? el(
            "div",
            { class: "filter", role: "group", "aria-label": t("Status") },
            ...filters.map(([status, name, n]) =>
              el(
                "button",
                { type: "button", "data-filter": status, "aria-pressed": String(!status) },
                name,
                " ",
                el("span", { class: "n" }, String(n)),
              ),
            ),
          )
        : "",
    ),
    ...(members
      ? members.filter(({ details }) => has([details], what)).map((m) => resortFold(m, what, groups))
      : [
          what === "lifts" && ds[0].lifts_from_map ? el("p", { class: "meta" }, FROM_MAP_NOTE()) : "",
          ...byGroup(ds[0], what),
        ]),
    el("p", { class: "empty", hidden: "" }, t("Nothing matches.")),
  ];
}

// Narrow: the map comes after the lists (resort.css), so what's pressed shows it under the name.
const NARROW = "(max-width: 860px)";

// What the page says of the lift or slope pressed, with a place for the map in it on a narrow screen.
/** @param {HTMLElement} button */
function factsOf(button) {
  const { kind, status, length, rise } = button.dataset;
  const name = /** @type {HTMLElement} */ (button.querySelector(".name")?.cloneNode(true));
  for (const extra of name.querySelectorAll(".sr-only, .meta")) extra.remove();
  const measure = (/** @type {string} */ title, /** @type {string | undefined} */ value) =>
    value ? [el("div", {}, el("dt", {}, title), el("dd", {}, value))] : [];
  return el(
    matchMedia(NARROW).matches ? "li" : "div",
    { class: "picked" },
    el("div", { class: "map-slot" }),
    el(
      "div",
      { class: "head" },
      /** @type {HTMLElement} */ (button.querySelector(".mark")).cloneNode(true),
      el("b", {}, ...name.childNodes),
      el("span", { class: "said" }, status ?? ""),
    ),
    el("div", { class: "meta" }, kind ?? ""),
    length || rise ? el("dl", {}, ...measure(t("Length"), length), ...measure(t("Vertical"), rise)) : "",
    [length, rise].some((m) => m?.startsWith("≈")) ? el("p", { class: "meta note" }, FROM_MAP()) : "",
  );
}

/** @param {HTMLElement} board the card's content, drawn or built */
export function wireBoard(board) {
  if (window.PRERENDER) return;
  const all = (/** @type {string} */ selector, /** @type {ParentNode} */ root = board) =>
    /** @type {HTMLElement[]} */ ([...root.querySelectorAll(selector)]);

  /** @type {HTMLElement | null} */
  let current = null;
  /** @type {HTMLElement | null} */
  let facts = null;
  /** @type {MapItems} */
  let onMap = null;
  const drop = () => {
    current?.setAttribute("aria-pressed", "false");
    facts?.remove();
    current = facts = null;
  };
  const show = () => {
    const key = current?.dataset.key ?? "";
    if (!current || !facts || !onMap?.items.has(key)) return;
    onMap.show(key, current, {
      slot: /** @type {HTMLElement} */ (facts.querySelector(".map-slot")),
      gone: drop,
    });
  };
  mapItems.then((ready) => {
    onMap = ready;
    show();
  });
  /** @param {HTMLElement} button */
  const pick = (button) => {
    const again = button === current;
    onMap?.clear();
    drop();
    if (again) return;
    current = button;
    button.setAttribute("aria-pressed", "true");
    const said = factsOf(button);
    facts = said;
    if (said.localName === "li") button.parentElement?.after(said);
    else document.querySelector(".map-box .map-place")?.after(said);
    show();
  };

  // Nothing stays picked in a list folded or narrowed away.
  const dropHidden = () => {
    if (!current || current.checkVisibility()) return;
    onMap?.clear();
    drop();
  };
  /** @param {What} what @param {boolean} [open] turned over when left out */
  const unfold = (what, open) => {
    const list = all(`#all-${what}`)[0];
    if (!list) return;
    list.hidden = open === undefined ? !list.hidden : !open;
    all(`[aria-controls="${list.id}"]`)[0]?.setAttribute("aria-expanded", String(!list.hidden));
    dropHidden();
  };

  // What's left of a list by its search and filter. While it's searched, or only the closed are shown, the resorts with
  // any are unfolded, and folded back after as they were.
  /** @param {HTMLElement} list */
  const narrow = (list) => {
    const query = fold(/** @type {HTMLInputElement} */ (list.querySelector("input")).value.trim());
    const status = list.querySelector(".filter [aria-pressed='true']")?.getAttribute("data-filter") ?? "";
    let any = false;
    for (const group of all(".of-type", list)) {
      let left = 0;
      for (const item of all("li:not(.picked)", group)) {
        // Without its status, there for screen readers.
        const own = item.querySelector(".name")?.textContent?.replace(/\([^(]*\)$/, "") ?? "";
        // In an area by the resort's name too: all of its own.
        const name = `${own}\n${group.closest(".of-resort")?.querySelector(".who")?.textContent ?? ""}`;
        item.hidden = Boolean((status && !item.classList.contains(status)) || (query && !fold(name).includes(query)));
        if (!item.hidden) left++;
      }
      group.hidden = !left;
      any ||= left > 0;
    }
    const search = Boolean(query) || status === "closed";
    for (const resort of /** @type {HTMLDetailsElement[]} */ (all(".of-resort", list))) {
      resort.hidden = !resort.querySelector(".of-type:not([hidden])");
      if (search) {
        resort.dataset.was ??= String(resort.open);
        resort.open = true;
      } else if (resort.dataset.was) {
        resort.open = resort.dataset.was === "true";
        delete resort.dataset.was;
      }
    }
    /** @type {HTMLElement} */ (list.querySelector(".empty")).hidden = any;
    dropHidden();
  };

  board.addEventListener("click", (event) => {
    const button = /** @type {HTMLElement | null} */ (/** @type {HTMLElement} */ (event.target).closest("button"));
    if (!button) return;
    if (button.matches(".item")) pick(button);
    else if (button.matches(".unfold"))
      unfold(button.getAttribute("aria-controls") === "all-lifts" ? "lifts" : "slopes");
    else if (button.dataset.filter !== undefined) {
      for (const other of all("button", button.parentElement ?? board))
        other.setAttribute("aria-pressed", String(other === button));
      narrow(/** @type {HTMLElement} */ (button.closest(".all")));
    }
  });
  board.addEventListener("input", (event) =>
    narrow(/** @type {HTMLElement} */ (/** @type {HTMLElement} */ (event.target).closest(".all"))),
  );
  // The page's tiles of the lifts and slopes lead here, to their lists unfolded, as does an address to the slopes.
  if (location.hash === "#slopes") unfold("slopes", true);
  document.addEventListener("click", (event) => {
    const link = /** @type {HTMLElement} */ (event.target).closest?.("a.tile-link");
    if (link) unfold(link.getAttribute("href")?.endsWith("#slopes") ? "slopes" : "lifts", true);
  });
}
