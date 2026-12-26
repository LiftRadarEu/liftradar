// The lifts' and sledge runs' hours (`hours`, `sled_runs` of a resort's file) as rows of a timetable. No page or
// language here: Node can run it too (scripts/hours.test.mjs). resort-hours.js draws them.

/** @typedef {NonNullable<Resort["hours"]>["sessions"][number]} LiftSession */
/** @typedef {NonNullable<NonNullable<Resort["sled_runs"]>[number]["sessions"]>[number]} SledSession */
/** @typedef {LiftSession | SledSession} AnySession */
/**
 * A line of the timetable: the sessions held on the same days. `dates`: the single dates they're held on, for ones
 * without days of the week.
 * @typedef {{ days: string[] | null, starts: string | null, ends: string | null, dates: string[] | null,
 *   varies: boolean, sessions: AnySession[] }} Row
 */

export const WEEK = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
// How far ahead a session's first date is still worth showing at once; later ones are folded.
const SOON_DAYS = 14;
const DAY_MS = 864e5;
// A session of its own that starts then or later is an evening, as the fetcher has it (core/hours.py).
const EVENING = "15:30";

// Countries an hour ahead of Central Europe, and the United Kingdom, an hour behind: the hours are the resort's local time.
const EASTERN = ["bg", "fi", "gr", "ro"];
/** @param {string} country */
export const timeZone = (country) =>
  country === "gb" ? "Europe/London" : EASTERN.includes(country) ? "Europe/Helsinki" : "Europe/Vienna";

// The date and the hour (13.5 for 13:30) at the resort.
/** @param {string} country @param {Date} [at] */
export function localNow(country, at = new Date()) {
  const text = at.toLocaleString("sv-SE", { timeZone: timeZone(country) }); // 2026-12-23 13:30:00
  return { date: text.slice(0, 10), hour: hourOf(text.slice(11, 16)) };
}

/** @param {string} clock "13:30" */
export const hourOf = (clock) => Number(clock.slice(0, 2)) + Number(clock.slice(3, 5)) / 60;

/** @param {string} date */
const weekday = (date) => WEEK[(new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7];

/** @param {string} date @param {number} days */
const addDays = (date, days) => new Date(Date.parse(date) + days * DAY_MS).toISOString().slice(0, 10);

/** The season a date is in, "2026/27": to 31 May, as the fetcher has it (core/hours.py). @param {string} date */
export function seasonOf(date) {
  const first = Number(date.slice(0, 4)) - (date.slice(5) <= "05-31" ? 1 : 0);
  return `${first}/${String(first + 1).slice(2)}`;
}

/** Whether a session is held on a date. @param {AnySession} s @param {string} date */
export const heldOn = (s, date) =>
  (!s.starts || s.starts <= date) &&
  (!s.ends || date <= s.ends) &&
  (!s.days || /** @type {readonly string[]} */ (s.days).includes(weekday(date)));

/**
 * Whether a session is held today; the hours of the report's day alone (`report_day`) only when that's today.
 * @param {AnySession} s @param {string} today @param {string} reported the report's date
 */
export const heldToday = (s, today, reported) => (!s.report_day || reported === today) && heldOn(s, today);

// The hours a session's bar covers, from 0 to 30 (past midnight, it goes on after 24); an end the resort doesn't
// give is null.
/** @param {AnySession} s @returns {{ from: number | null, to: number | null }} */
export function span(s) {
  const from = s.from ? hourOf(s.from) : null;
  const to = s.to ? hourOf(s.to) : null;
  const pastMidnight = to !== null && (from !== null ? to <= from : s.kind === "evening" && to <= 6);
  return { from, to: pastMidnight ? to + 24 : to };
}

const start = (/** @type {AnySession} */ s) => span(s).from ?? (s.kind === "evening" ? 16 : 0);

// The sessions as rows: those of the same days and dates together (a day with a lunch break, or its evening), single
// dates with the same hours too. Every day first, then by the day of the week; the ones still to come after, by date.
/** @param {readonly AnySession[]} sessions @param {string} today @returns {{ now: Row[], later: Row[] }} */
export function timetable(sessions, today) {
  /** @type {Map<string, Row>} */
  const rows = new Map();
  for (const s of sessions) {
    if (s.ends && s.ends < today) continue;
    const single = s.starts && s.starts === s.ends ? s.starts : null;
    const key = JSON.stringify(
      single ? [s.kind, s.from, s.to, s.varies] : [s.days, s.starts, s.ends, s.varies, s.report_day, "days"],
    );
    const row = rows.get(key);
    if (!row)
      rows.set(key, {
        days: single ? null : (s.days ?? null),
        starts: s.starts ?? null,
        ends: s.ends ?? null,
        dates: single ? [single] : null,
        varies: s.varies ?? false,
        sessions: [s],
      });
    else if (single) row.dates?.push(single);
    else row.sessions.push(s);
  }
  const soon = addDays(today, SOON_DAYS);
  const first = (/** @type {Row} */ row) => (row.starts && row.starts > today ? row.starts : "");
  const firstDay = (/** @type {Row} */ row) => (row.days ? WEEK.indexOf(row.days[0]) + 1 : 0);
  const all = [...rows.values()];
  for (const row of all) {
    row.dates?.sort();
    row.sessions.sort((a, b) => start(a) - start(b));
  }
  all.sort(
    (a, b) =>
      first(a).localeCompare(first(b)) || start(a.sessions[0]) - start(b.sessions[0]) || firstDay(a) - firstDay(b),
  );
  const now = all.filter((row) => first(row) <= soon);
  // Nothing for the next two weeks: what comes first.
  if (!now.length) now.push(...all.filter((row) => first(row) === first(all[0])));
  return { now, later: all.filter((row) => !now.includes(row)) };
}

// The days of the week as runs: [["mon", "fri"], ["sun"]] for Monday to Friday and Sunday. Two days in a row stay
// apart ("Sat, Sun"), and a run can go over Sunday (Saturday to Tuesday).
/** @param {readonly string[]} days */
export function dayRuns(days) {
  const held = WEEK.map((day) => days.includes(day));
  const from = held.findIndex((on, i) => on && !held[(i + 6) % 7]);
  /** @type {string[][]} */
  const runs = [];
  for (let k = 0; k < 7; k++) {
    const i = (Math.max(from, 0) + k) % 7;
    if (!held[i]) continue;
    if (k && held[(i + 6) % 7]) runs[runs.length - 1].push(WEEK[i]);
    else runs.push([WEEK[i]]);
  }
  return runs
    .flatMap((run) => (run.length > 2 ? [[run[0], run[run.length - 1]]] : run.map((day) => [day])))
    .sort((a, b) => WEEK.indexOf(a[0]) - WEEK.indexOf(b[0]));
}

// The hours the timetable's axis runs over: 8 to 17 at least, whole hours.
/** @param {readonly AnySession[]} sessions */
export function axis(sessions) {
  let [from, to] = [8, 17];
  for (const s of sessions) {
    const hours = span(s);
    if (hours.from !== null) from = Math.min(from, Math.floor(hours.from));
    to = Math.max(to, Math.ceil(hours.to ?? (s.kind === "evening" ? Math.max(20, (hours.from ?? 0) + 2) : 0)));
  }
  return { from, to };
}

// What the lifts keep to on a date: its own hours when it has some (a holiday), else the day's sessions. Null when
// the resort says nothing for it; `sessions` empty when it's closed that day.
/** @param {NonNullable<Resort["hours"]>} hours @param {string} date @returns {AnySession[] | null} */
export function hoursOn(hours, date) {
  const special = hours.special_days.find((day) => day.date === date);
  if (special && !(special.from && special.to)) return [];
  const held = hours.sessions.filter((s) => heldOn(s, date));
  if (special?.from) {
    const kind = special.from >= EVENING ? "evening" : "day";
    return [/** @type {AnySession} */ ({ ...hours.sessions[0], ...special, kind, varies: false, report_day: false })];
  }
  return held.length ? held.sort((a, b) => start(a) - start(b)) : null;
}
