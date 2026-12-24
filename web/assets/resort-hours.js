// The resort page's cards of the lifts' hours and of the sledge runs (experimental `hours` and `sled_runs`): what the
// resort plans, as rows on a day's axis. hours.js makes the rows.

import { el } from "./dom.js";
import { number, present } from "./format.js";
import { axis, dayRuns, heldToday, hoursOn, localNow, seasonOf, span, timetable, WEEK } from "./hours.js";
import { dateFormat, LANG, t } from "./i18n.js";
import { mapButton, mapItems } from "./resort-map.js";
import { STATUS_LABELS, statusKey } from "./status.js";

/** @typedef {import("./hours.js").AnySession} AnySession */
/** @typedef {import("./hours.js").Row} Row */
/** @typedef {{ from: number, to: number }} Axis */

// More runs than this are behind a button.
const RUNS_SHOWN = 5;
export const MOON =
  '<svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/></svg>';

const clock = (/** @type {string} */ time) => (time === "00:00" ? "24:00" : time.replace(/^0/, ""));

/** @param {AnySession} s */
function times(s) {
  if (s.from && s.to) return `${clock(s.from)}–${clock(s.to)}`;
  if (s.from) return t("from {time}", { time: clock(s.from) });
  if (s.to) return t("until {time}|hours", { time: clock(s.to) });
  return s.kind === "evening" ? t("in the evening") : t("in the daytime");
}

/** @param {AnySession} s */
function timesOf(s) {
  const text = el("span", { class: `time ${s.kind}` });
  if (s.kind === "evening") {
    const moon = el("span", { class: "moon", role: "img", "aria-label": t("Evening") });
    moon.innerHTML = MOON;
    text.append(moon);
  }
  text.append(times(s));
  return text;
}

// 21 December 2026 was a Monday.
const dayName = (/** @type {string} */ day) =>
  dateFormat(LANG === "en" ? "en-GB" : LANG, { weekday: "short", timeZone: "UTC" }).format(
    new Date(Date.UTC(2026, 11, 21 + WEEK.indexOf(day))),
  );
const shortDate = (/** @type {string} */ date) =>
  dateFormat(LANG === "en" ? "en-GB" : LANG, { day: "numeric", month: "short", timeZone: "UTC" }).format(
    new Date(`${date}T00:00:00Z`),
  );

/** @param {Row} row @param {string} today @param {string} reported the report's date, for hours that are only that day's */
function rowDays(row, today, reported) {
  if (row.dates) return row.dates.map(shortDate).join(", ");
  if (!row.days || row.days.length === 7) {
    if (!row.sessions[0].report_day) return t("Every day");
    return reported === today ? t("Today") : shortDate(reported);
  }
  return dayRuns(row.days)
    .map((run) => run.map(dayName).join("–"))
    .join(", ");
}

/** @param {Row} row @param {string} today */
function rowPeriod(row, today) {
  if (row.dates) return null;
  const starts = row.starts && row.starts > today ? row.starts : null;
  if (starts && row.ends) return `${shortDate(starts)} – ${shortDate(row.ends)}`;
  if (starts) return t("from {date}", { date: shortDate(starts) });
  return row.ends ? t("until {date}", { date: shortDate(row.ends) }) : null;
}

// The sessions as bars on the axis: one end fades where the resort doesn't give it. For the eye only: the hours are
// beside it as text.
/** @param {Row} row @param {Axis} hours @param {number | null} now */
function track(row, hours, now) {
  const at = (/** @type {number} */ hour) =>
    `${((100 * (Math.min(Math.max(hour, hours.from), hours.to) - hours.from)) / (hours.to - hours.from)).toFixed(2)}%`;
  const line = el("div", { class: "track", "aria-hidden": "true" });
  for (const s of row.sessions) {
    const { from, to } = span(s);
    const left = from ?? (s.kind === "evening" ? Math.min(16, (to ?? 24) - 2) : hours.from);
    const right = to ?? (s.kind === "evening" ? hours.to : Math.max(16, left + 2));
    const open = `${from === null ? " open-start" : ""}${to === null ? " open-end" : ""}`;
    line.append(
      el("span", {
        class: `bar ${s.kind}${row.varies ? " varies" : ""}${open}`,
        style: `left:${at(left)};right:calc(100% - ${at(right)})`,
      }),
    );
  }
  if (now !== null && now >= hours.from && now <= hours.to) line.append(el("i", { style: `left:${at(now)}` }));
  return line;
}

/** @param {Axis} hours */
function scale(hours) {
  const step = hours.to - hours.from > 12 ? 4 : 2;
  const marks = el("div", { class: "scale" });
  for (let hour = Math.ceil(hours.from / step) * step; hour <= hours.to; hour += step)
    marks.append(
      el("span", { style: `left:${(100 * (hour - hours.from)) / (hours.to - hours.from)}%` }, String(hour % 24 || 24)),
    );
  return el("div", { class: "row axis", "aria-hidden": "true" }, el("span"), marks, el("span"));
}

/** @param {Row} row @param {Axis} hours @param {{ date: string, hour: number }} now @param {string} reported the report's date */
function drawRow(row, hours, now, reported) {
  const today = row.dates ? row.dates.includes(now.date) : row.sessions.some((s) => heldToday(s, now.date, reported));
  const notes = [rowPeriod(row, now.date), row.varies ? t("only sometimes") : null].filter((note) => note !== null);
  return el(
    "li",
    { class: today ? "row today" : "row" },
    el(
      "div",
      { class: "days" },
      rowDays(row, now.date, reported),
      notes.length ? el("small", {}, notes.join(" · ")) : "",
    ),
    track(row, hours, today ? now.hour : null),
    el("div", { class: "times" }, ...row.sessions.map(timesOf)),
  );
}

/**
 * The rows for now, and the ones later in the season folded under them.
 * @param {readonly AnySession[]} sessions @param {Axis} hours @param {{ date: string, hour: number }} now
 * @param {string} reported the report's date
 */
function table(sessions, hours, now, reported) {
  const rows = timetable(sessions, now.date);
  const list = (/** @type {Row[]} */ some) =>
    el("ul", { class: "timetable" }, ...some.map((row) => drawRow(row, hours, now, reported)));
  return [
    list(rows.now),
    rows.later.length
      ? el("details", { class: "fold later" }, el("summary", {}, t("Later in the season")), list(rows.later))
      : "",
  ];
}

// Under a card with sessions held only sometimes: where to ask.
/** @param {Resort} r */
const askResort = (r) =>
  el(
    "p",
    { class: "ask" },
    t("Only sometimes: on request, on selected dates or when there's enough snow."),
    " ",
    r.website
      ? el("a", { href: r.website, rel: "noopener" }, t("Check with the resort ↗"))
      : t("Check with the resort."),
  );

// What we read by hand is the resort's for the whole season, and the data drops it after 31 May: the season says more
// than the day we read it, which would make it look old.
/** @param {string | null | undefined} checked */
const forSeason = (checked) =>
  checked ? ` ${t("From the resort's website, for the {season} season.", { season: seasonOf(checked) })}` : "";

/** @param {Resort} r */
const reportDate = (r) => r.fetched_at.slice(0, 10);

/** @param {Resort} r @returns {Promise<ResortDetails | null>} */
const loadDetails = (r) =>
  r.details
    ? fetch(`/${r.details}`)
        .then((response) => (response.ok ? response.json() : null))
        .catch(() => null)
    : Promise.resolve(null);

// The night skiing's slopes or lifts as buttons that show them on the map, once it has drawn: those the resort's list
// has by the same name, and the map too.
/** @param {Resort} r @param {"slopes" | "lifts"} list @param {HTMLElement[]} places @param {ResortDetails | null} given */
async function placesOnMap(r, list, places, given) {
  const onMap = await mapItems;
  if (!onMap) return;
  const details = given ?? (await loadDetails(r));
  for (const place of places) {
    const name = place.textContent ?? "";
    const key = (details?.[list] ?? [])
      .filter((item) => item.name.toLowerCase() === name.toLowerCase())
      .map((item) => `${r.country}/${r.id}/${item.id}`)
      .find((id) => onMap.items.has(id));
    if (key) place.replaceChildren(mapButton(onMap, key, name));
  }
}

// Where the night skiing is, as the resort names it: its slopes, else its lifts.
/** @param {Resort} r @param {readonly AnySession[]} sessions @param {ResortDetails | null} details */
function nightSkiing(r, sessions, details) {
  const night = r.night_skiing;
  if (!night || !sessions.some((s) => s.kind === "evening")) return "";
  const slopes = night.slopes ?? [];
  const names = slopes.length ? slopes : (night.lifts ?? []);
  const places = names.map((name) => el("span", { class: "place" }, name));
  placesOnMap(r, slopes.length ? "slopes" : "lifts", places, details);
  const moon = el("span", { class: "moon", "aria-hidden": "true" });
  moon.innerHTML = MOON;
  return el(
    "p",
    { class: "special night" },
    el("b", {}, moon, slopes.length ? t("Night skiing on the slopes:") : t("Night skiing at the lifts:")),
    ...places,
  );
}

/** @param {Resort} r @param {ResortDetails | null} [details] the page's, when it was built with them */
export function hoursCard(r, details = null) {
  const { hours } = r;
  if (!hours) return null;
  const now = localNow(r.country);
  const sessions = hours.sessions.filter((s) => !s.ends || s.ends >= now.date);
  if (!sessions.length) return null;
  // Today's hours in large, unless the one row below says the same.
  const special = hours.special_days.filter((day) => day.date >= now.date);
  const same = timetable(sessions, now.date).now.length === 1 && special[0]?.date !== now.date;
  const held = /** @type {typeof hours.sessions} */ (
    hours.sessions.filter((s) => heldToday(s, now.date, reportDate(r)))
  );
  const today = statusKey(r) === "open" && !same ? hoursOn({ ...hours, sessions: held }, now.date) : null;
  return el(
    "section",
    { class: "card hours", id: "hours" },
    el("h2", {}, t("Lift hours")),
    today
      ? el(
          "p",
          { class: "today-hours" },
          el("span", { class: "label" }, t("Today")),
          ...(today.length ? today.map(timesOf) : [el("span", { class: "time" }, t("closed today"))]),
        )
      : "",
    scale(axis(sessions)),
    ...table(sessions, axis(sessions), now, reportDate(r)),
    nightSkiing(r, sessions, details),
    special.length
      ? el(
          "p",
          { class: "special" },
          el("b", {}, t("Other hours:")),
          ...special.map((day) =>
            el(
              "span",
              {},
              `${shortDate(day.date)} `,
              day.from && day.to ? `${clock(day.from)}–${clock(day.to)}` : t("closed|day"),
            ),
          ),
        )
      : "",
    sessions.some((s) => s.varies) ? askResort(r) : "",
    el(
      "p",
      { class: "meta" },
      t("The resort's plan, not whether the lifts are running now."),
      forSeason(hours.checked),
    ),
  );
}

// A run's sessions still to come; not the day's hours the source gives a run it says is closed.
/** @param {NonNullable<Resort["sled_runs"]>[number]} run @param {string} today */
const runSessions = (run, today) =>
  (run.sessions ?? []).filter((s) => (!s.ends || s.ends >= today) && !(run.status === "closed" && s.report_day));

/**
 * @param {Resort} r @param {NonNullable<Resort["sled_runs"]>[number]} run @param {Axis} hours @param {{ date: string, hour: number }} now
 * @param {string} day the report's
 */
function sledRun(r, run, hours, now, day) {
  // The resort's length, or else the one measured on the map, with "≈".
  const metres = run.length_m ?? run.map_length_m;
  const facts = [
    present(metres)
      ? `${present(run.length_m) ? "" : "≈ "}${metres < 1000 ? `${metres} m` : `${number(metres / 1000)} km`}`
      : null,
    run.lit ? t("lit|sledge run") : null,
  ].filter((fact) => fact !== null);
  const sessions = runSessions(run, now.date);
  const name = el("h3", {}, run.name);
  mapItems.then((onMap) => {
    const key = `${r.country}/${r.id}/${run.name}`;
    if (onMap?.items.has(key)) name.replaceChildren(mapButton(onMap, key, run.name));
  });
  return el(
    "article",
    { class: "sled-run" },
    el(
      "div",
      { class: "run-head" },
      name,
      facts.length ? el("span", { class: "run-facts" }, facts.join(" · ")) : "",
      run.status === "unknown"
        ? ""
        : el("span", { class: "status status-badge", "data-status": run.status }, STATUS_LABELS[run.status]),
    ),
    ...(sessions.length ? table(sessions, hours, now, day) : []),
  );
}

/** @param {Resort} r */
export function sledCard(r) {
  const runs = r.sled_runs ?? [];
  if (!runs.length) return null;
  const now = localNow(r.country);
  const sessions = runs.flatMap((run) => runSessions(run, now.date));
  const hours = axis(sessions);
  // The ones we know the hours of first, under the axis; the open ones first among each.
  const rank = (/** @type {typeof runs[number]} */ run) =>
    (runSessions(run, now.date).length ? 0 : 3) + (run.status === "open" ? 0 : run.status === "unknown" ? 1 : 2);
  const drawn = [...runs].sort((a, b) => rank(a) - rank(b)).map((run) => sledRun(r, run, hours, now, reportDate(r)));
  const checked = runs.map((run) => run.checked).find((date) => date);
  return el(
    "section",
    { class: "card hours sledging", id: "sledging" },
    el("h2", {}, t("Sledge runs")),
    sessions.length ? scale(hours) : "",
    ...drawn.slice(0, RUNS_SHOWN),
    drawn.length > RUNS_SHOWN
      ? el(
          "details",
          { class: "fold" },
          el("summary", {}, t("{n} more sledge runs", { n: drawn.length - RUNS_SHOWN })),
          ...drawn.slice(RUNS_SHOWN),
        )
      : "",
    sessions.some((s) => s.varies) ? askResort(r) : "",
    sessions.length || checked
      ? el("p", { class: "meta" }, sessions.length ? t("The hours are the resort's plan.") : "", forSeason(checked))
      : "",
  );
}
