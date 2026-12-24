#!/usr/bin/env node
// Builds the night skiing pages (DEVELOPMENT.md "Night skiing and toboggan pages"): one for all of Europe, /night-skiing,
// /de/nachtskilauf…, and one for each country with enough resorts, /austria/night-skiing, /de/oesterreich/nachtskilauf…,
// from the holiday pages' template (scripts/holiday.html) and the resorts' files: who has it tonight, on the next
// evenings, and every resort's days, hours, slopes and lifts. Drawn here, in Node, as plain HTML: no script of its own,
// nothing drawn in the browser.
//
//   node scripts/evenings.mjs <site directory>            from <dir>/json/, in the build (build.mjs)
//   node scripts/evenings.mjs <directory> --sample        from made-up resorts, for npm run check
//
// The dev server (serve.mjs) builds a page as it's asked for, with eveningPageFor. eveningLink() is the link to a
// country's page that the country pages (countries.mjs) show.

import { fileURLToPath } from "node:url";
import { hourOf, hoursOn } from "../web/assets/hours.js";
import { escaped, glued, translator } from "./countries.mjs";
import { addDays, framed, fromEach, readResorts, rowsFrom, subjectPages, writing } from "./subject.mjs";

// The evenings shown, from the data's day.
const EVENINGS = 7;
// A resort's slopes or lifts named in the tables; more are counted.
const NAMED = 4;
const LINK_TEXT = "Who has it tonight and on the next evenings: {n} resorts, with their days and hours.";

/** @type {import("./subject.mjs").Pages} */
export const EVENING_PAGES = {
  en: { slug: "night-skiing", indexed: false },
  de: { slug: "nachtskilauf", indexed: false },
  pl: { slug: "jazda-nocna", indexed: false },
};

// The countries with a page of their own: those with 8 resorts or more, and Poland, the site's home market. Listed
// rather than counted, so that a page doesn't come and go with the data: its address stays. The others' resorts are on
// the page for Europe.
export const EVENING_COUNTRIES = ["at", "ch", "cz", "de", "fr", "it", "no", "pl", "se", "sk"];

/** @typedef {import("./subject.mjs").Row} Row */
/** @typedef {import("./subject.mjs").AnySession} AnySession */
/**
 * A resort with night skiing: its rows of the timetable, and its sessions on each of the next evenings.
 * @typedef {{ r: Resort, rows: Row[], evenings: AnySession[][] }} Night
 */

/** @param {AnySession} s */
const isEvening = (s) => s.kind === "evening";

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
    const rows = rowsFrom(
      hours.sessions.filter((s) => isEvening(s) && holds(s, today)),
      today,
    );
    if (!rows.length) return [];
    // Not the ones held only sometimes: nobody can count on them.
    const evenings = Array.from({ length: EVENINGS }, (_, i) => {
      const date = addDays(today, i);
      const inSeason =
        !(r.season?.opens && date < r.season.opens.date) && !(r.season?.closes && date > r.season.closes.date);
      return inSeason ? (hoursOn(hours, date) ?? []).filter((s) => isEvening(s) && !s.varies && holds(s, date)) : [];
    });
    return [{ r, rows, evenings }];
  });
  return { today, updated, nights };
}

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
  const { t, countryName, flag, allTimes, long, card, table } = words;

  const byName = (/** @type {Night} */ a, /** @type {Night} */ b) => a.r.name.localeCompare(b.r.name, language);
  const here = nights.filter((x) => !code || x.r.country === code).sort(byName);
  // Held on an evening by the plan, and the ones of them to count: tonight the open ones, later any that isn't closed
  // now, as a closed one may not have started its season.
  const planned = (/** @type {Night[]} */ list, /** @type {number} */ i) => list.filter((x) => x.evenings[i].length);
  const counted = (/** @type {Night[]} */ list, /** @type {number} */ i) =>
    planned(list, i).filter((x) => x.r.status === "open" || (i > 0 && x.r.status !== "closed"));
  const starts = (/** @type {Night} */ x, /** @type {number} */ i) => {
    const from = x.evenings[i][0].from;
    return from ? hourOf(from) : 24;
  };

  const resortLink = (/** @type {Resort} */ r) => `<a href="resort/${r.country}/${r.id}#hours">${escaped(r.name)}</a>`;
  /** The slopes or lifts the resort names. @param {Resort} r */
  const where = (r) => {
    const names = r.night_skiing?.slopes?.length ? r.night_skiing.slopes : (r.night_skiing?.lifts ?? []);
    const left = names.length - NAMED;
    return (
      escaped(names.slice(0, NAMED).join(", ")) + (left > 0 ? ` <span class="muted">${escaped(`+${left}`)}</span>` : "")
    );
  };
  const labels = {
    resort: t("Resort"),
    hours: t("Hours"),
    days: t("Days|of the week"),
    where: t("Slopes or lifts"),
  };
  // What the plan doesn't say: that the resort is closed today, or sent no report.
  const closedText = t("closed today|resort");
  const silentText = t("no report today");
  const note = (/** @type {Resort} */ r) =>
    r.status === "open" ? "" : ` <span class="mark">${escaped(r.status === "closed" ? closedText : silentText)}</span>`;
  const closedNow = (/** @type {Night} */ x) => Number(x.r.status === "closed");
  const rowHead = (/** @type {Resort} */ r) =>
    `<th scope="row">${code ? "" : flag(r.country)}${resortLink(r)}${note(r)}${r.region ? `<span class="meta">${escaped(r.region)}</span>` : ""}</th>`;

  /** Every resort's days, hours and places. @param {Night[]} list */
  const plans = (list) =>
    table(
      [labels.resort, labels.days, labels.where],
      list.map(({ r, rows }) => `<tr>${rowHead(r)}<td>${words.plan(rows)}</td><td>${where(r)}</td></tr>`),
    );

  // Tonight's list: the open ones, then the ones that sent no report today, marked and not counted.
  const silent = (/** @type {Night} */ x) => Number(x.r.status !== "open");
  const tonight = planned(here, 0)
    .filter((x) => x.r.status !== "closed")
    .sort((a, b) => silent(a) - silent(b) || starts(a, 0) - starts(b, 0) || byName(a, b));
  const date = long(today);
  const country = code ? countryName(code) : "";
  const title = code
    ? t("Night skiing: {country}, resorts, days and hours", { country })
    : t("Night skiing in Europe: resorts, days and hours");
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

  // Each of the next evenings: on a country's page its resorts (tonight's are in the card above), on Europe's how many in each country.
  const evenings = Array.from({ length: EVENINGS }, (_, i) => {
    const held = counted(here, i);
    const items = code
      ? planned(here, i)
          .sort((a, b) => closedNow(a) - closedNow(b) || byName(a, b))
          .map(
            (x) =>
              `<li>${resortLink(x.r)} <span class="muted time">${escaped(allTimes(x.evenings[i]))}</span>${closedNow(x) ? note(x.r) : ""}</li>`,
          )
      : [...new Set(held.map((x) => x.r.country))]
          .map((c) => ({ name: countryName(c), c, n: held.filter((x) => x.r.country === c).length }))
          .sort((a, b) => b.n - a.n || a.name.localeCompare(b.name, language))
          .map(({ name, c, n }) => `<li>${flag(c)}${escaped(name)} <b>${n}</b></li>`);
    const cell = items.length ? `<ul>${items.join("")}</ul>` : `<span class="muted">${escaped(t("None"))}</span>`;
    return {
      n: held.length,
      date: addDays(today, i),
      row: `<tr><th scope="row">${escaped(long(addDays(today, i)))}</th><td>${cell}</td></tr>`,
    };
  });
  const most = evenings.reduce((a, b) => (b.n > a.n ? b : a));

  // The country page's cards: tonight, the next evenings, every resort by region.
  const none = t("None of the resorts we know has night skiing planned for this evening.");
  const tonightCard = card(
    "tonight",
    escaped(t("This evening, {date}", { date })),
    tonight.length
      ? table(
          [labels.resort, labels.hours, labels.where],
          tonight.map(
            (x) =>
              `<tr>${rowHead(x.r)}<td><b>${escaped(glued(allTimes(x.evenings[0])))}</b></td><td>${where(x.r)}</td></tr>`,
          ),
        )
      : `<p>${escaped(none)}</p>`,
  );
  const eveningsCard = card(
    "evenings",
    escaped(t("The next evenings")),
    `<div class="table-wrap"><table class="stacked evenings"><thead><tr><th scope="col">${escaped(t("Evening|a day's"))}</th><th scope="col">${escaped(t("Resorts"))}</th></tr></thead><tbody>${evenings
      .slice(code ? 1 : 0)
      .map((e) => e.row)
      .join("")}</tbody></table></div>`,
  );

  // The countries of the page for Europe: those with a page of their own as a list, the others' resorts here.
  const codes = words.countriesOf(here.map((x) => x.r));
  const allCountries = t("Night skiing by country");
  const countriesCard = () =>
    card(
      "countries",
      escaped(allCountries),
      `<ul class="by-country">${codes
        .filter((c) => EVENING_COUNTRIES.includes(c))
        .map((c) => {
          const list = here.filter((x) => x.r.country === c);
          return `<li><a href="${PATHS.path(language, c)}">${flag(c)}<b>${escaped(countryName(c))}</b></a> <span class="muted">${escaped(t("this evening {open} of {n}", { open: counted(list, 0).length, n: list.length }))}</span></li>`;
        })
        .join("")}</ul>`,
    );
  const noRegion = t("Other resorts");
  const regions = words.regionsOf(here.map((x) => x.r));
  const cards = code
    ? [
        tonightCard,
        eveningsCard,
        card(
          "resorts",
          escaped(t("Every resort: days, hours and slopes")),
          ...(regions.length > 1
            ? regions.map(
                (region) =>
                  `<h3>${escaped(region || noRegion)}</h3>\n${plans(here.filter((x) => (x.r.region ?? "") === region)).replace(/<span class="meta">[^<]*<\/span>/g, "")}`,
              )
            : [here.length ? plans(here) : `<p>${escaped(none)}</p>`]),
        ),
      ]
    : [
        countriesCard(),
        eveningsCard,
        ...codes
          .filter((c) => !EVENING_COUNTRIES.includes(c))
          .map((c) =>
            card(
              c,
              `${flag(c)}${escaped(countryName(c))}`,
              plans(here.filter((x) => x.r.country === c)).replaceAll(flag(c), ""),
            ),
          ),
      ];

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
        "No: only those whose hours we have found, on their own websites or in the reports we read. A slope that has lights isn't enough: we list a resort only when it gives its evening hours.",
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
    title,
    answer,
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
