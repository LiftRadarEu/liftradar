// The resort page's lists (resort.html, with resort.js): lifts by type and slopes by difficulty with every lift and slope
// (resort-board.js), and the stations.

import { el } from "./dom.js";
import { dash, pair, present } from "./format.js";
import { t } from "./i18n.js";
import { liftIcon } from "./lifts.js";
import {
  DIFFICULTIES,
  has,
  isBig,
  LIFT_TYPES,
  label,
  longList,
  rank,
  SLOPE_COLOURS,
  shortList,
  wireBoard,
} from "./resort-board.js";
import { snowCondition } from "./status.js";
import { liftLoader, meter } from "./widgets.js";

/** @import { Member } from "./resort-board.js" */

export { label };

/** @param {Station[]} list */
export function stations(list) {
  if (!list.length) return null;
  const rows = list.map((s) =>
    el(
      "tr",
      {},
      el("td", {}, s.name),
      el("td", { class: "num" }, dash(s.elevation_m, " m")),
      el("td", { class: "num" }, dash(s.depth_cm, " cm")),
      el("td", { class: "num" }, dash(s.fresh_cm, " cm")),
      el("td", { class: "num" }, dash(s.temperature_c, " °C")),
      el("td", s.condition ? { title: s.condition } : {}, dash(snowCondition(s))),
    ),
  );
  return el(
    "section",
    { class: "card stations" },
    el("h2", {}, t("Measuring points")),
    el(
      "div",
      { class: "scroll" },
      el(
        "table",
        {},
        el(
          "thead",
          {},
          el(
            "tr",
            {},
            ...[t("Station"), t("Elevation"), t("Depth"), t("Fresh"), t("Temp."), t("Condition")].map((h, i) =>
              el("th", { class: i && i < 5 ? "num" : "" }, h),
            ),
          ),
        ),
        el("tbody", {}, ...rows),
      ),
    ),
  );
}

// The counts of some slopes from the details file, as in the resort's slopes_by_difficulty; km only when every one
// of them has its length.
/** @param {DetailsSlope[]} slopes @returns {SlopeCounts} */
function colourCount(slopes) {
  const open = slopes.filter((s) => s.status === "open");
  /** @param {DetailsSlope[]} list */
  const km = (list) => Math.round(list.reduce((sum, s) => sum + (s.length_m ?? 0), 0) / 100) / 10;
  const lengths = slopes.every((s) => s.length_m);
  return {
    open: open.length,
    total: slopes.length,
    open_km: lengths ? km(open) : null,
    total_km: lengths ? Math.ceil(km(slopes)) : null,
    open_km_estimated: false, // the source's own lengths
  };
}

/** @typedef {Pick<Resort, "lifts_by_type" | "slopes_by_difficulty"> & {
 *   lifts?: { open: number | null, total: number | null } | null,
 *   slopes?: { open: number | null, total: number | null } | null, details?: string | null }} Counted */

/** @param {Counted["lifts_by_type"]} counts */
function liftRows(counts) {
  // In the order of LIFT_TYPES, as the list of every lift: the file's is by the type's key, carpets first.
  const types = Object.keys(LIFT_TYPES);
  return Object.entries(counts ?? {})
    .toSorted(([a], [b]) => rank(a, types) - rank(b, types))
    .flatMap(([type, c]) => [
      el("span", { class: "lift" }, liftIcon(type), LIFT_TYPES[type] ?? label(type)),
      el("span", { class: "n" }, pair(c.open, c.total)),
      meter(c.open, c.total),
    ]);
}

// Easiest first and ski routes last, as the list of every slope: the file's order varies by source. Where the source
// marks the very easy slopes green (France, Spain, Andorra, the Nordic countries), the easy ones split into green and
// blue, counted from the details files: only when their counts match the resort's.
/** @param {Counted["slopes_by_difficulty"]} counts @param {ResortDetails[]} ds */
function slopeRows(counts, ds) {
  /** @param {string} name @param {string} colour @param {SlopeCounts} c */
  const row = (name, colour, c) => {
    const km =
      present(c.open_km) || present(c.total_km) ? el("div", { class: "km" }, pair(c.open_km, c.total_km, " km")) : "";
    return [
      el("span", {}, el("span", { class: "diff", style: `--c:${colour}` }), name, km),
      el("span", { class: "n" }, pair(c.open, c.total)),
      meter(c.open, c.total),
    ];
  };
  const order = Object.keys(DIFFICULTIES);
  return Object.entries(counts ?? {})
    .toSorted(([a], [b]) => rank(a, order) - rank(b, order))
    .flatMap(([difficulty, c]) => {
      const [name, colour] = DIFFICULTIES[difficulty] ?? [label(difficulty), "var(--muted)"];
      if (difficulty === "easy") {
        const easy = ds.flatMap((d) => d.slopes ?? []).filter((s) => s.difficulty === "easy" && s.status !== "unknown");
        const green = easy.filter((s) => s.colour === "green");
        const open = easy.filter((s) => s.status === "open").length;
        if (green.length && easy.length === c.total && open === c.open)
          return [
            ...row(t("Very easy"), SLOPE_COLOURS.green[1], colourCount(green)),
            ...row(name, SLOPE_COLOURS.blue[1], colourCount(easy.filter((s) => s.colour !== "green"))),
          ];
      }
      return row(name, colour, c);
    });
}

// The counts, and under them every lift and slope once their files are there: a few of them all at once, many (or a
// linked area's) a tab for the lifts and one for the slopes.
/** @param {Counted} r @param {ResortDetails[]} ds @param {Member[] | null} members */
function content(r, ds, members) {
  const lifts = liftRows(r.lifts_by_type);
  const slopes = slopeRows(r.slopes_by_difficulty, ds);
  const bars = (/** @type {HTMLElement[]} */ rows) => el("div", { class: "bars" }, ...rows);
  const listed = { lifts: has(ds, "lifts"), slopes: has(ds, "slopes") };
  if (!(members ? ds.length : ds.some(isBig))) {
    const part = (/** @type {string} */ title, /** @type {HTMLElement[]} */ rows) =>
      rows.length ? [el("div", {}, el("h2", {}, title), bars(rows))] : [];
    const parts = [...part(t("Lifts by type"), lifts), ...part(t("Slopes by difficulty"), slopes)];
    return [
      ...(parts.length ? [el("div", { class: "breakdown" }, ...parts)] : []),
      ...(listed.lifts ? [shortList(ds[0], "lifts")] : []),
      ...(listed.slopes ? [shortList(ds[0], "slopes")] : []),
    ];
  }
  /** @type {["lifts" | "slopes", string, HTMLElement[]][]} */
  const every = [
    ["lifts", t("Lifts"), lifts],
    ["slopes", t("Slopes"), slopes],
  ];
  const tabs = every.filter(([what, , rows]) => rows.length || listed[what]);
  const total = (/** @type {"lifts" | "slopes"} */ what) => {
    const c = r[what];
    return present(c?.total) ? pair(c?.open, c?.total) : String(ds.reduce((n, d) => n + (d[what]?.length ?? 0), 0));
  };
  const [[only, title]] = tabs;
  return [
    // One alone has nothing to switch to.
    tabs.length === 1
      ? el("h2", {}, title, " ", el("span", { class: "n" }, total(only)))
      : el(
          "div",
          { class: "tabs", role: "group", "aria-label": t("Lifts and slopes") },
          ...tabs.map(([what, title], i) =>
            el(
              "button",
              {
                type: "button",
                "data-tab": what,
                "aria-pressed": String(i === 0),
                ...(what === "slopes" ? { id: "slopes" } : {}),
              },
              el("span", { class: "label" }, title),
              " ",
              el("span", { class: "value" }, total(what)),
            ),
          ),
        ),
    ...tabs.map(([what, , rows], i) =>
      el(
        "div",
        { "data-panel": what, ...(i ? { hidden: "" } : {}) },
        rows.length ? bars(rows) : "",
        listed[what] ? longList(ds, members, what) : "",
      ),
    ),
  ];
}

// The page built for a linked area has its lists: only what they do in a browser.
/** @param {HTMLElement} page */
export function wireLists(page) {
  const board = /** @type {HTMLElement | null} */ (page.querySelector(".board"));
  if (board) wireBoard(board);
}

// The card of the lifts by type and slopes by difficulty, with every lift and slope for a resort with a `details` file:
// `given` (a built page has it), or else read now; without it, the counts stand. For a linked area, r is its resorts'
// counts added up, and `members` their files: the lists are then by resort. Null when there's nothing to show.
/** @param {Counted} r @param {ResortDetails | null} [given] @param {Member[] | null} [members] */
export function breakdown(r, given = null, members = null) {
  const board = el("div", { class: "board" });
  const ready = members ? members.map((m) => m.details) : given ? [given] : [];
  board.append(...content(r, ready, members));
  if (!ready.length && r.details) {
    const loader = liftLoader({ small: true });
    board.append(loader);
    fetch(`/${r.details}`, { cache: "no-cache" })
      .then(async (response) => {
        if (!response.ok) throw new Error(response.statusText);
        board.replaceChildren(...content(r, [await response.json()], null));
        wireBoard(board);
      })
      .catch(() => loader.replaceWith(el("p", { class: "empty" }, t("The list could not load."))));
  } else if (ready.length) wireBoard(board);
  if (!board.childNodes.length) return null;
  return el("section", { class: "card", id: "breakdown" }, board);
}
