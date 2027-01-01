// Every lift and slope of a resort, or of a linked area's resorts (the experimental details files), on the resort's and
// the area's pages, as in the apps: resort-lists.js puts each list in its card, folded until the card's counts are
// pressed. A section for each type or difficulty (a linked area's by resort first, each folded), narrowed by Open / All,
// a chip for each type or difficulty and one for the slopes with lights, and in a long one a search. A row with a pin is
// on the page's map, which it shows it on: beside the lists, or on a narrow screen under the row, where the map itself
// moves meanwhile. One with an arrow isn't, and opens what the resort says of it under the row. The lists are the same
// built (scripts/resorts.mjs and areas.mjs) and drawn in the browser; wireBoard() makes either work.

import { el } from "./dom.js";
import { fold, number, pair, present } from "./format.js";
import { t } from "./i18n.js";
import { LIFT_TYPE, liftIcon, SKI_LIFT_TYPES } from "./lifts.js";
import { tidyName } from "./names.js";
import { resortPage } from "./pages.js";
import { MOON } from "./resort-hours.js";
import { mapItems } from "./resort-map.js";
import { SLOPE_BLACK } from "./status.js";
import { chevron } from "./widgets.js";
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

/** @param {string} group a difficulty, or GREEN */
const groupSwatch = (group) =>
  swatch([group === GREEN ? SLOPE_COLOURS.green[1] : (DIFFICULTIES[group]?.[1] ?? "var(--muted)")]);
/** @param {What} what @param {string} group */
const groupIcon = (what, group) => (what === "lifts" ? liftIcon(group) : groupSwatch(group));

// Before a name: a dot in its status's colour, and a slope's own colour where the source gives one.
/** @param {DetailsLift | DetailsSlope} item */
const mark = (item) => [
  el("span", { class: `mark ${item.status}`, "aria-hidden": "true" }),
  ...("colour" in item && item.colour ? [swatch(slopeColours(item))] : []),
];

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

// A lift's type on the map where it says more than the resort's ("T-bar" of a drag lift), and its seats there,
// with a bubble or heated where the map says so (`false` is said, `null` isn't known: neither is shown).
// `?? null`: a details file from before they were added hasn't them.
/** @param {DetailsLift | DetailsSlope} item */
function onMapAs(item) {
  if (!("type" in item)) return [];
  const type = SKI_LIFT_TYPES[item.map_type ?? ""] ?? null;
  const seats = item.map_seats ?? null;
  return [
    type === LIFT_TYPE[item.type] ? null : type,
    seats === null ? null : t("{n} seats", { n: seats }),
    item.map_bubble ? t("Weather bubble") : null,
    item.map_heating ? t("Heated seats") : null,
  ].filter((fact) => fact !== null);
}

// What only a press shows of a lift: how many it carries, and its stations' heights.
/** @param {DetailsLift | DetailsSlope} item */
function more(item) {
  if (!("type" in item)) return [];
  const { capacity_per_hour: capacity, bottom_m: bottom, top_m: top } = item;
  return [
    capacity ? t("{n} people/h", { n: number(capacity) }) : null,
    present(bottom) && present(top) ? `${number(bottom)} → ${number(top)} m` : null,
  ].filter((fact) => fact !== null);
}

const isLit = (/** @type {DetailsLift | DetailsSlope} */ item) =>
  !("type" in item) && Boolean(item.lit || item.map_lit);

// A lift or slope: a button with what's said of it once pressed as its data, and a place at its end for the pin or the
// arrow, which wireBoard() puts there once the map says what's on it.
/** @param {ResortDetails} d @param {DetailsLift | DetailsSlope} item @param {What} what @param {string} of its resort, in an area */
function entry(d, item, what, of) {
  const { length, rise } = measures(item);
  const kind = "type" in item ? (LIFT_TYPE[item.type] ?? label(item.type)) : groupName(what, groupOf(item));
  const status = statusName(item.status, what);
  const as = onMapAs(item).join(" · ");
  const facts = more(item).join(" · ");
  const data = {
    "data-key": `${d.country}/${d.id}/${item.id}`,
    "data-kind": of ? `${kind} · ${of}` : kind,
    "data-status": status,
    ...(length ? { "data-length": length } : {}),
    ...(rise ? { "data-rise": rise } : {}),
    ...(as ? { "data-as": as } : {}),
    ...(facts ? { "data-more": facts } : {}),
  };
  return el(
    "li",
    { class: isLit(item) ? `${item.status} lit` : item.status },
    el(
      "button",
      { type: "button", class: "item", title: status, ...data },
      ...mark(item),
      el(
        "span",
        { class: "what" },
        el(
          "span",
          { class: "name" },
          ...itemRef(item),
          tidyName(item.name),
          ...("type" in item ? [] : lights(item)),
          el("span", { class: "sr-only" }, ` (${status})`),
        ),
        as ? el("span", { class: "as" }, as) : "",
      ),
      length ? el("span", { class: "length" }, length) : "",
      el("span", { class: "act", "aria-hidden": "true" }),
    ),
  );
}

/** @param {ResortDetails} d @param {(DetailsLift | DetailsSlope)[]} items @param {What} what @param {string} of */
const list = (d, items, what, of) =>
  el("ul", { class: "items" }, ...sorted(items, what).map((item) => entry(d, item, what, of)));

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
      { class: "of-type", "data-group": group },
      el("h4", {}, groupIcon(what, group), groupName(what, group), " ", el("span", { class: "n" }, count(items))),
      list(d, items, what, of),
      el("p", { class: "meta none-open", hidden: "" }, t("None open|list")),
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
      groupIcon(what, group),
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

/** @param {ResortDetails[]} ds @param {What} what */
export const has = (ds, what) => ds.some((d) => itemsOf(d, what).length > 0);

/** @param {(DetailsLift | DetailsSlope)[]} items */
const mapNote = (items) =>
  items.some((i) => measures(i).length?.startsWith("≈")) ? el("p", { class: "meta note" }, FROM_MAP()) : "";

/** A button of the filters. @param {string} name data-status-filter, or data-group-filter @param {string} value
 * @param {boolean} on @param {(HTMLElement | string)[]} content */
const filterButton = (name, value, on, ...content) =>
  el("button", { type: "button", [name]: value, "aria-pressed": String(on) }, ...content);

// The chip of the slopes with lights, among those of the difficulties.
const LIT = "lit";
// With more than this in a list, a search over it.
const FEW = 15;

/** Every lift or slope, with its filters. @param {ResortDetails[]} ds @param {Member[] | null} members @param {What} what */
export function fullList(ds, members, what) {
  const items = ds.flatMap((d) => itemsOf(d, what));
  const groups = grouped(items, what);
  const lit = items.filter(isLit).length;
  const find = what === "lifts" ? t("Find a lift") : t("Find a slope");
  // The open ones first of all; everything where none is.
  const open = items.some((i) => i.status === "open");
  const n = (/** @type {number} */ of) => el("span", { class: "n" }, String(of));
  const moon = el("span", { class: "moon" });
  moon.innerHTML = MOON;
  return [
    el(
      "div",
      { class: "tools" },
      el("h3", {}, count(items), " ", el("span", {}, what === "lifts" ? t("Lifts") : t("Slopes"))),
      said(items)
        ? el(
            "div",
            { class: "filter", role: "group", "aria-label": t("Status") },
            filterButton("data-status-filter", "open", open, t("Open|list")),
            filterButton("data-status-filter", "", !open, t("All|list")),
          )
        : "",
      items.length > FEW
        ? el("input", { type: "search", placeholder: find, "aria-label": find, autocomplete: "off" })
        : "",
    ),
    groups.length > 1 || lit
      ? el(
          "div",
          {
            class: "chips",
            role: "group",
            "aria-label": what === "lifts" ? t("Lifts by type") : t("Slopes by difficulty"),
          },
          filterButton("data-group-filter", "", true, t("All|list"), n(items.length)),
          lit ? filterButton("data-group-filter", LIT, false, moon, t("Lit|list"), n(lit)) : "",
          ...groups.map(([group, of]) =>
            filterButton(
              "data-group-filter",
              group,
              false,
              groupIcon(what, group),
              groupName(what, group),
              n(of.length),
            ),
          ),
        )
      : "",
    ...(members
      ? members
          .filter(({ details }) => has([details], what))
          .map((m) =>
            resortFold(
              m,
              what,
              groups.map(([group]) => group),
            ),
          )
      : [
          what === "lifts" && ds[0].lifts_from_map ? el("p", { class: "meta" }, FROM_MAP_NOTE()) : "",
          ...byGroup(ds[0], what),
        ]),
    el("p", { class: "empty", hidden: "" }, t("Nothing matches.")),
    mapNote(items),
  ];
}

const PIN =
  '<svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2C8.1 2 5 5.1 5 9c0 5.3 7 13 7 13s7-7.7 7-13' +
  'c0-3.9-3.1-7-7-7zm0 9.5a2.5 2.5 0 1 1 0-5 2.5 2.5 0 0 1 0 5z"/></svg>';

// Narrow: the map comes after the lists (resort.css), so what's pressed shows it under the name.
const NARROW = "(max-width: 860px)";

// What the page says of the lift or slope pressed: under its row with a place for the map on a narrow screen, or without
// the map (`off`: it isn't on it); else under the map beside the lists.
/** @param {HTMLElement} button @param {boolean} off @param {boolean} hasMap */
function factsOf(button, off, hasMap) {
  const { kind, status, length, rise, as, more } = button.dataset;
  const name = /** @type {HTMLElement} */ (button.querySelector(".name")?.cloneNode(true));
  name.querySelector(".sr-only")?.remove();
  const lit = name.querySelector(".moon")?.getAttribute("title");
  const measure = (/** @type {string} */ title, /** @type {string | undefined} */ value) =>
    value ? [el("div", {}, el("dt", {}, title), el("dd", {}, value))] : [];
  return el(
    off || matchMedia(NARROW).matches ? "li" : "div",
    { class: "picked" },
    off ? "" : el("div", { class: "map-slot" }),
    el(
      "div",
      { class: "head" },
      /** @type {HTMLElement} */ (button.querySelector(".mark")).cloneNode(true),
      el("b", {}, ...name.childNodes),
      el("span", { class: "said" }, status ?? ""),
    ),
    el("div", { class: "meta" }, [kind, as, more].filter(Boolean).join(" · ")),
    lit ? el("div", { class: "meta" }, lit) : "",
    length || rise ? el("dl", {}, ...measure(t("Length"), length), ...measure(t("Vertical"), rise)) : "",
    [length, rise].some((m) => m?.startsWith("≈")) ? el("p", { class: "meta note" }, FROM_MAP()) : "",
    off && hasMap ? el("p", { class: "meta note" }, t("We don't have it on the map")) : "",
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
  // Whether the map has said what's on it: until then nothing is known not to be.
  let known = false;
  const isOff = (/** @type {HTMLElement} */ button) => known && !onMap?.items.has(button.dataset.key ?? "");
  // Pressed on the map, or its facts unfolded under it.
  const turn = (/** @type {HTMLElement} */ button, /** @type {boolean} */ on) =>
    button.setAttribute(isOff(button) ? "aria-expanded" : "aria-pressed", String(on));
  const drop = () => {
    if (current) turn(current, false);
    facts?.remove();
    current = facts = null;
  };
  const show = () => {
    const key = current?.dataset.key ?? "";
    const slot = /** @type {HTMLElement | null | undefined} */ (facts?.querySelector(".map-slot"));
    if (current && slot && onMap?.items.has(key)) onMap.show(key, current, { slot, gone: drop });
  };
  // A pin on what's on the map; an arrow on what isn't but has more to say; the rest can't be pressed.
  mapItems.then((ready) => {
    const pressed = current;
    drop();
    onMap = ready;
    known = true;
    for (const button of /** @type {HTMLButtonElement[]} */ (all(".item"))) {
      const act = /** @type {HTMLElement} */ (button.querySelector(".act"));
      if (!isOff(button)) act.innerHTML = PIN;
      else if (button.dataset.more || button.querySelector(".moon")) act.append(chevron());
      else {
        button.disabled = true;
        continue;
      }
      turn(button, false);
    }
    if (pressed && !(/** @type {HTMLButtonElement} */ (pressed).disabled)) pick(pressed);
  });
  /** @param {HTMLElement} button */
  const pick = (button) => {
    const again = button === current;
    onMap?.clear();
    drop();
    if (again) return;
    current = button;
    turn(button, true);
    const said = factsOf(button, isOff(button), Boolean(onMap));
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

  // What's left of a list by its search and filters. While it's searched, or one type is shown, a linked area's resorts
  // with any are unfolded, and folded back after as they were.
  /** @param {HTMLElement} list */
  const narrow = (list) => {
    const input = /** @type {HTMLInputElement | null} */ (list.querySelector("input"));
    const query = fold(input?.value.trim() ?? "");
    const open = Boolean(list.querySelector("[data-status-filter='open'][aria-pressed='true']"));
    const only =
      list.querySelector("[data-group-filter][aria-pressed='true']")?.getAttribute("data-group-filter") ?? "";
    let any = false;
    for (const group of all(".of-type", list)) {
      const resort = group.closest(".of-resort");
      const wanted = !only || only === LIT || group.dataset.group === only;
      let left = 0;
      for (const item of all("li:not(.picked)", group)) {
        // Without its status, there for screen readers.
        const own = item.querySelector(".name")?.textContent?.replace(/\([^(]*\)$/, "") ?? "";
        // In an area by the resort's name too: all of its own.
        const name = `${own}\n${resort?.querySelector(".who")?.textContent ?? ""}`;
        item.hidden =
          !wanted ||
          (open && !item.matches(".open, .preparation")) ||
          (only === LIT && !item.matches(".lit")) ||
          Boolean(query && !fold(name).includes(query));
        if (!item.hidden) left++;
      }
      // A type with none open says so, where its resort is the page's.
      const none = !left && wanted && open && !query && only !== LIT && !resort;
      /** @type {HTMLElement} */ (group.querySelector(".none-open")).hidden = !none;
      group.hidden = !left && !none;
      any ||= !group.hidden;
    }
    const search = Boolean(query || only);
    for (const resort of /** @type {HTMLDetailsElement[]} */ (all(".of-resort", list))) {
      // With none open it stays, to be seen by its counts.
      resort.hidden = search && !resort.querySelector(".of-type:not([hidden])");
      any ||= !resort.hidden;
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
  for (const list of all(".all")) narrow(list);

  board.addEventListener("click", (event) => {
    const button = /** @type {HTMLElement | null} */ (/** @type {HTMLElement} */ (event.target).closest("button"));
    if (!button) return;
    if (button.matches(".item")) pick(button);
    else if (button.matches(".unfold"))
      unfold(button.getAttribute("aria-controls") === "all-lifts" ? "lifts" : "slopes");
    else if (button.matches("[data-status-filter], [data-group-filter]")) {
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
