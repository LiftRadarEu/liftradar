#!/usr/bin/env node
// Builds the night skiing pages (DEVELOPMENT.md "Night skiing and toboggan pages"): one for all of Europe, /night-skiing,
// /de/nachtskilauf…, and one for each country with enough resorts, /austria/night-skiing, /de/oesterreich/nachtskilauf…,
// from the holiday pages' template (scripts/holiday.html) and the resorts' files: who has it tonight, on the next
// evenings, on an axis of the evening's hours, and every resort's week. Drawn here, in Node, as plain HTML: no script of
// its own (the evening is chosen by radio buttons and holidays.css), nothing drawn in the browser.
//
//   node scripts/evenings.mjs <site directory>            from <dir>/json/, in the build (build.mjs)
//   node scripts/evenings.mjs <directory> --sample        from made-up resorts, for npm run check
//
// The dev server (serve.mjs) builds a page as it's asked for, with eveningPageFor. eveningLink() is the link to a
// country's page that the country pages (countries.mjs) show.

import { fileURLToPath } from "node:url";
import { hoursOn, span } from "../web/assets/hours.js";
import { escaped, glued, translator } from "./countries.mjs";
import { choices } from "./look.mjs";
import { addDays, framed, fromEach, readResorts, rowsFrom, subjectPages, writing } from "./subject.mjs";

// The evenings shown, from the data's day.
const EVENINGS = 7;
// A resort's slopes or lifts named beside its hours; more are counted.
const NAMED = 3;
// The hours an evening is drawn from and to, unless one starts earlier or ends later.
const AXIS = [16, 24];
// Many resorts give one session from the morning into the evening (Białka: 9:00-22:00): a day that ends then or later
// has night skiing too.
const LATE = 19;
const LINK_TEXT = "Who has it tonight and on the next evenings: {n} resorts, with their days and hours.";

/** @type {import("./subject.mjs").Pages} */
export const EVENING_PAGES = {
  en: { slug: "night-skiing", indexed: true },
  de: { slug: "nachtskilauf", indexed: true },
  pl: { slug: "jazda-nocna", indexed: true },
  cs: { slug: "vecerni-lyzovani", indexed: true },
  es: { slug: "esqui-nocturno", indexed: true },
  fr: { slug: "ski-nocturne", indexed: true },
  it: { slug: "sci-notturno", indexed: true },
  nl: { slug: "avondskien", indexed: true },
};

// The countries with a page of their own: those with 8 resorts or more, and Poland, the site's home market. Listed
// rather than counted, so that a page doesn't come and go with the data: its address stays. The others' resorts are on
// the page for Europe.
export const EVENING_COUNTRIES = ["at", "ch", "cz", "de", "fr", "it", "no", "pl", "se", "sk"];

/** @typedef {import("./subject.mjs").Row} Row */
/** @typedef {import("./subject.mjs").AnySession} AnySession */
/**
 * A resort with night skiing: its rows of the timetable, and its sessions on each of the next evenings: those it holds,
 * and those it holds only sometimes.
 * @typedef {{ r: Resort, rows: Row[], evenings: AnySession[][], maybe: AnySession[][] }} Night
 */

/** @param {AnySession} s */
const isLongDay = (s) => s.kind === "day" && (span(s).to ?? 0) >= LATE;
/** @param {AnySession} s */
const isEvening = (s) => s.kind === "evening" || isLongDay(s);
/** An evening's sessions: a long day only without an evening of its own. @param {AnySession[]} sessions */
const eveningsOf = (sessions) => {
  const own = sessions.filter((s) => s.kind === "evening");
  return own.length ? own : sessions.filter(isLongDay);
};

/**
 * The resorts with evenings from today on, and today: the data's day.
 * @param {(path: string) => any} read @returns {{ today: string, updated: string, nights: Night[] }}
 */
export function readNights(read) {
  const { today, updated, resorts } = readResorts(read);
  const nights = fromEach(resorts, (r) => {
    if (!r.hours) return [];
    // Hours that are only the report's day's (`report_day`) say nothing of another day.
    const reported = r.fetched_at.slice(0, 10);
    const holds = (/** @type {AnySession} */ s, /** @type {string} */ date) => !s.report_day || date === reported;
    const hours = r.hours;
    // A resort can have evenings only on dates with hours of their own (Hovden: to 21:00 in the holidays).
    const special = hours.special_days
      .filter((day) => day.date >= today)
      .flatMap(({ date }) => (hoursOn(hours, date) ?? []).map((s) => ({ ...s, days: null, starts: date, ends: date })));
    const rows = rowsFrom(
      [...hours.sessions, ...special].filter((s) => isEvening(s) && holds(s, today)),
      today,
    );
    if (!rows.length) return [];
    const held = Array.from({ length: EVENINGS }, (_, i) => {
      const date = addDays(today, i);
      const inSeason =
        !(r.season?.opens && date < r.season.opens.date) && !(r.season?.closes && date > r.season.closes.date);
      return inSeason ? eveningsOf((hoursOn(hours, date) ?? []).filter((s) => holds(s, date))) : [];
    });
    // The ones held only sometimes apart: nobody can count on them.
    const evenings = held.map((sessions) => sessions.filter((s) => !s.varies));
    return [{ r, rows, evenings, maybe: held.map((sessions) => sessions.filter((s) => s.varies)) }];
  });
  return { today, updated, nights };
}

/** Those with night skiing this evening: open today, and not only sometimes. @param {Night[]} nights */
export const tonight = (nights) => nights.filter((x) => x.r.status === "open" && x.evenings[0].length);

/**
 * The link to a country's page, for its country page: only where search engines may index it, and while it has
 * resorts to show.
 * @param {string} language @param {string} code @param {Record<string, any>} strings @param {number} n its resorts
 * @param {any} [seen]
 */
export function eveningLink(language, code, strings, n, seen = null) {
  if (!EVENING_PAGES[language]?.indexed || !EVENING_COUNTRIES.includes(code) || !n) return null;
  const t = translator(language, strings, seen);
  return {
    href: PATHS.path(language, code),
    title: t("Night skiing"),
    text: t(LINK_TEXT, { n }),
  };
}

/**
 * The page in the language, for a country (or null: all of Europe).
 * @param {string} language @param {string | null} code @param {Record<string, any>} strings
 * @param {ReturnType<typeof readNights>} data @param {{ seen?: any }} [options]
 */
export function eveningPage(language, code, strings, { today, updated, nights }, { seen = null } = {}) {
  const words = writing(language, strings, seen, today);
  const { t, countryName, flag, allTimes, long, card } = words;

  const byName = (/** @type {Night} */ a, /** @type {Night} */ b) => a.r.name.localeCompare(b.r.name, language);
  const here = nights.filter((x) => !code || x.r.country === code).sort(byName);
  // Held on an evening by the plan, and the ones of them to count: tonight the open ones, later any that isn't closed
  // now, as a closed one may not have started its season.
  const planned = (/** @type {Night[]} */ list, /** @type {number} */ i) => list.filter((x) => x.evenings[i].length);
  const isCounted = (/** @type {Night} */ x, /** @type {number} */ i) =>
    x.r.status === "open" || (i > 0 && x.r.status !== "closed");
  const counted = (/** @type {Night[]} */ list, /** @type {number} */ i) =>
    planned(list, i).filter((x) => isCounted(x, i));

  const resortHref = (/** @type {Resort} */ r) => `resort/${r.country}/${r.id}#hours`;
  /** The slopes or lifts the resort names. @param {Resort} r */
  const where = (r) => {
    const names = r.night_skiing?.slopes?.length ? r.night_skiing.slopes : (r.night_skiing?.lifts ?? []);
    const left = names.length - NAMED;
    return names.slice(0, NAMED).join(", ") + (left > 0 ? ` +${left}` : "");
  };
  // What the plan doesn't say: that the resort is closed today, or sent no report.
  const closedText = t("closed today|resort");
  const silentText = t("no report today");
  const note = (/** @type {Resort} */ r) =>
    r.status === "open" ? "" : ` <span class="mark">${escaped(r.status === "closed" ? closedText : silentText)}</span>`;

  const date = long(today);
  const country = code ? countryName(code) : "";
  const title = code
    ? t("Night skiing: {country}, resorts, days and hours", { country })
    : t("Night skiing in Europe: resorts, days and hours");
  const heading = code ? t("Night skiing: {country}", { country }) : t("Night skiing in Europe");
  // The answer first, as a sentence with the numbers: what search engines and assistants quote. It names its day, so
  // that it stays true once the page is older.
  const counts = { date, open: counted(here, 0).length, n: here.length };
  const sentence = code
    ? t("{country}, {date}: night skiing this evening in {open} of the {n} resorts we know to have it.", {
        country,
        ...counts,
      })
    : t("{date}: night skiing this evening in {open} of the {n} resorts in Europe we know to have it.", counts);
  const answer = words.capital(sentence);
  const none = t("None of the resorts we know has night skiing planned for this evening.");

  const evenings = Array.from({ length: EVENINGS }, (_, i) => ({
    date: addDays(today, i),
    n: counted(here, i).length,
  }));
  const most = evenings.reduce((a, b) => (b.n > a.n ? b : a));
  const dayName = (/** @type {number} */ i) => (i ? words.weekday(evenings[i].date) : t("Today"));

  // The hours of an evening's axis: from 16 to 24, further when a session needs it. An end the resort doesn't give is
  // drawn as two hours after the start, fading out; a long day only from the axis's start.
  const bar = (/** @type {AnySession} */ s) => {
    const { from, to } = span(s);
    const start = isLongDay(s) ? Math.max(from ?? 0, AXIS[0]) : (from ?? AXIS[0]);
    return { from: start, to: to ?? start + 2, openEnd: to === null };
  };
  const bars = here.flatMap((x) => x.evenings.flat().map(bar));
  const [first, last] = [
    Math.floor(Math.min(AXIS[0], ...bars.map((b) => b.from))),
    Math.ceil(Math.max(AXIS[1], ...bars.map((b) => b.to))),
  ];
  const at = (/** @type {number} */ hour) => `${Math.round(((hour - first) / (last - first)) * 1000) / 10}%`;
  const ticks = Array.from({ length: last - first + 1 }, (_, k) => first + k).filter((hour) => hour % 2 === 0);
  const scale = `<div class="axis-hours" aria-hidden="true"><span></span><div>${ticks
    .map((hour) => `<span style="left: ${at(hour)}">${hour > 24 ? hour - 24 : hour}</span>`)
    .join("")}</div></div>`;

  /** A resort's evening as a row of the axis: the whole row is its link. @param {Night} x @param {number} i */
  const axisRow = (x, i) => {
    const text = glued(allTimes(x.evenings[i]));
    const place = [x.r.region, where(x.r)].filter(Boolean).join(" · ");
    const drawn = x.evenings[i]
      .map((s) => {
        const { from, to, openEnd } = bar(s);
        return `<span class="axis-bar${openEnd ? " open-end" : ""}" style="left: ${at(from)}; width: ${Math.round(((to - from) / (last - first)) * 1000) / 10}%"><span>${escaped(allTimes([s]))}</span></span>`;
      })
      .join("");
    return `<li${isCounted(x, i) ? "" : ' class="uncounted"'}><a href="${resortHref(x.r)}"><span class="axis-who"><b>${escaped(x.r.name)}</b>${note(x.r)}<span class="about-place">${escaped(place)}</span></span><b class="axis-when">${escaped(text)}</b><span class="axis-track" aria-hidden="true">${drawn}</span></a></li>`;
  };
  // The countries of the page for Europe: how many resorts each has on an evening, as bars.
  const codes = words.countriesOf(here.map((x) => x.r));
  const countryRows = (/** @type {number} */ i) => {
    const rows = codes
      .map((c) => ({ c, n: counted(here, i).filter((x) => x.r.country === c).length }))
      .filter(({ n }) => n)
      .sort((a, b) => b.n - a.n || countryName(a.c).localeCompare(countryName(b.c), language));
    const top = Math.max(
      1,
      ...evenings.map((_, k) =>
        Math.max(...codes.map((c) => counted(here, k).filter((x) => x.r.country === c).length)),
      ),
    );
    return rows.map(({ c, n }) => {
      const text = t("{n} resorts", { n });
      const href = EVENING_COUNTRIES.includes(c) ? PATHS.path(language, c) : `#${c}`;
      return `<li><a href="${href}"><span class="axis-who">${flag(c)}<b>${escaped(countryName(c))}</b></span><b class="axis-when">${escaped(glued(text))}</b><span class="axis-track" aria-hidden="true"><span class="axis-bar" style="left: 0%; width: ${Math.round((n / top) * 100)}%"><span>${escaped(text)}</span></span></span></a></li>`;
    });
  };

  // One evening at a time, chosen by its button; the earliest first, those not counted last.
  const panels = evenings.map((evening, i) => {
    const uncounted = (/** @type {Night} */ x) => Number(!isCounted(x, i));
    const rows = code
      ? planned(here, i)
          .filter((x) => i > 0 || x.r.status !== "closed")
          .sort(
            (a, b) =>
              uncounted(a) - uncounted(b) || bar(a.evenings[i][0]).from - bar(b.evenings[i][0]).from || byName(a, b),
          )
          .map((x) => axisRow(x, i))
      : countryRows(i);
    return [
      `<section class="evening evening-${i}" aria-labelledby="evening-title-${i}">`,
      `<h2 class="sr-only" id="evening-title-${i}">${escaped(t("Night skiing: {country}", { country: long(evening.date) }))}</h2>`,
      rows.length ? `${code ? scale : ""}<ul class="axis">${rows.join("")}</ul>` : `<p>${escaped(none)}</p>`,
      "</section>",
    ].join("\n");
  });
  const top = [
    choices(
      "evening",
      t("Evening|a day's"),
      evenings.map(({ date: on, n }, i) => ({
        id: String(i),
        html: `<span>${escaped(dayName(i))} ${escaped(words.numeric(on))}</span> <span class="n">${words.large(t("{n} resorts", { n }), n)}</span>`,
      })),
      "0",
    ),
    `<div class="evenings${code ? "" : " of-countries"}" style="--step: ${Math.round((2 / (last - first)) * 1000) / 10}%">`,
    ...panels,
    "</div>",
  ];

  // Every resort with its next evenings side by side; one with none of them has its days and hours in words.
  const sometimes = t("only sometimes");
  /** @param {Night[]} list @param {boolean} byRegion */
  const week = (list, byRegion) => {
    const cell = (/** @type {Night} */ x, /** @type {number} */ i) => {
      const kind = x.evenings[i].length
        ? x.r.status === "closed"
          ? "closed"
          : "held"
        : x.maybe[i].length
          ? "maybe"
          : "";
      const text = glued(allTimes(kind === "maybe" ? x.maybe[i] : x.evenings[i]));
      const more = kind === "maybe" ? ` <span class="sr-only">(${escaped(sometimes)})</span>` : "";
      return `<td${kind ? ` class="${kind}"><span>${escaped(text)}${more}</span>` : ">"}</td>`;
    };
    const row = (/** @type {Night} */ x) => {
      const any = x.evenings.some((s) => s.length) || x.maybe.some((s) => s.length);
      const plan = x.rows.map((r) => `${words.days(r)} ${glued(allTimes(r.sessions))}`).join("; ");
      return `<tr><th scope="row"><a href="${resortHref(x.r)}">${escaped(x.r.name)}</a>${note(x.r)}${any ? "" : `<span class="meta">${escaped(plan)}</span>`}</th>${evenings.map((_, i) => cell(x, i)).join("")}</tr>`;
    };
    const regions = byRegion ? words.regionsOf(list.map((x) => x.r)) : [];
    const groups =
      regions.length > 1
        ? regions.map(
            (region) =>
              `<tbody><tr class="region"><th scope="rowgroup" colspan="${EVENINGS + 1}">${escaped(region || noRegion)}</th></tr>${list
                .filter((x) => (x.r.region ?? "") === region)
                .map(row)
                .join("")}</tbody>`,
          )
        : [`<tbody>${list.map(row).join("")}</tbody>`];
    const heads = evenings.map(
      ({ date: on }, i) =>
        `<th scope="col"><span>${escaped(words.weekday(on).replace(/\.$/, ""))}</span> <span class="on">${escaped(words.numeric(on))}</span>${i ? "" : ` <span class="sr-only">(${escaped(t("Today"))})</span>`}</th>`,
    );
    return `<div class="table-wrap"><table class="week"><thead><tr><th scope="col">${escaped(t("Resort"))}</th>${heads.join("")}</tr></thead>${groups.join("")}</table></div>`;
  };
  const noRegion = t("Other resorts");
  // What the cells' looks mean, for those there are.
  const legend = (/** @type {Night[]} */ list) => {
    const kinds = [
      list.some((x) => x.r.status === "closed" && x.evenings.flat().length) ? ["closed", closedText] : null,
      list.some((x) => x.maybe.some((s, i) => s.length && !x.evenings[i].length)) ? ["maybe", sometimes] : null,
    ].filter((kind) => kind !== null);
    return kinds.length
      ? `<p class="legend">${kinds.map(([kind, text]) => `<span class="${kind}">${escaped(text)}</span>`).join("")}</p>`
      : "";
  };

  const allCountries = t("Night skiing by country");
  const everyResort = t("Every resort, evening by evening");
  const cards = code
    ? here.length
      ? [card("resorts", escaped(everyResort), legend(here), week(here, true))]
      : []
    : codes
        .filter((c) => !EVENING_COUNTRIES.includes(c))
        .map((c) => {
          const list = here.filter((x) => x.r.country === c);
          return card(c, `${flag(c)}${escaped(countryName(c))}`, legend(list), week(list, false));
        });
  if (!code)
    cards.unshift(
      card(
        "countries",
        escaped(allCountries),
        `<ul class="by-country">${codes
          .filter((c) => EVENING_COUNTRIES.includes(c))
          .map((c) => {
            const list = here.filter((x) => x.r.country === c);
            return `<li><a href="${PATHS.path(language, c)}">${flag(c)}<b>${escaped(countryName(c))}</b> <span class="muted">${escaped(t("this evening {open} of {n}", { open: counted(list, 0).length, n: list.length }))}</span></a></li>`;
          })
          .join("")}</ul>`,
      ),
    );

  const faq = [
    [
      t("Which evening has the most night skiing?"),
      most.n
        ? t("Of the next {days} evenings, {date}: {n} resorts.", {
            days: EVENINGS,
            date: long(most.date),
            n: most.n,
          })
        : none,
    ],
    [
      t("Is every resort with night skiing here?"),
      t(
        "No: only those whose hours we have found, on their own websites or in the reports we read. A slope that has lights isn't enough: we list a resort only when it gives evening hours, or runs its lifts until 19:00 or later.",
      ),
    ],
    [
      t("Will the lifts really run?"),
      t(
        "These hours are the resorts' plans. Wind, warm weather, too few skiers or a holiday can cancel an evening, and it often needs a separate ticket: check the resort's website before you go.",
      ),
    ],
  ];

  return framed({
    language,
    code,
    strings,
    seen,
    pages: EVENING_PAGES,
    path: PATHS.path,
    words,
    updated,
    name: t("Night skiing"),
    heading,
    title,
    answer,
    look: "night",
    top,
    cards,
    faq,
    byCountry: allCountries,
    resorts: here.map((x) => x.r),
  });
}

const PATHS = subjectPages({
  pages: EVENING_PAGES,
  countries: EVENING_COUNTRIES,
  read: readNights,
  link: [LINK_TEXT],
  draw: eveningPage,
});
export const { paths: eveningPaths, pageFor: eveningPageFor, write: writeEveningPages } = PATHS;

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const out = process.argv[2];
  if (!out) {
    console.error("Usage: evenings.mjs <site directory> [--sample]");
    process.exit(2);
  }
  console.log(`Night skiing pages: ${writeEveningPages(out, out, { sample: process.argv[3] === "--sample" })}`);
}
