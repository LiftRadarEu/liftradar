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
  listTitle,
  longList,
  rank,
  SLOPE_COLOURS,
  shortList,
  wireBoard,
} from "./resort-board.js";
import { snowCondition } from "./status.js";
import { chevron, liftLoader, meter } from "./widgets.js";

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

// The counts by type and by difficulty side by side; once their files are there, each opens its list of every lift or
// slope, folded at first, under them.
/** @param {Counted} r @param {ResortDetails[]} ds @param {Member[] | null} members */
function content(r, ds, members) {
  /** @type {["lifts" | "slopes", string, string, HTMLElement[]][]} */
  const every = [
    ["lifts", r.lifts_by_type ? t("Lifts by type") : t("Lifts"), t("All lifts"), liftRows(r.lifts_by_type)],
    [
      "slopes",
      r.slopes_by_difficulty ? t("Slopes by difficulty") : t("Slopes"),
      t("All slopes"),
      slopeRows(r.slopes_by_difficulty, ds),
    ],
  ];
  const long = Boolean(members) || ds.some(isBig);
  return every.flatMap(([what, title, all, rows]) => {
    const listed = has(ds, what);
    if (!rows.length && !listed) return [];
    const id = `all-${what}`;
    const head = listed
      ? el(
          "button",
          { type: "button", class: "unfold", "aria-expanded": "false", "aria-controls": id, title: all },
          title,
          chevron(),
        )
      : title;
    return [
      el(
        "div",
        { class: listed ? "part listed" : "part", ...(what === "slopes" ? { id: "slopes" } : {}) },
        el("h2", {}, head),
        rows.length ? el("div", { class: "bars" }, ...rows) : "",
      ),
      ...(listed
        ? [
            el(
              "div",
              { class: "all", id, hidden: "" },
              listTitle(ds, what, all),
              ...(long ? longList(ds, members, what) : shortList(ds[0], what)),
            ),
          ]
        : []),
    ];
  });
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
