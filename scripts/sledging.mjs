#!/usr/bin/env node
// Builds the toboggan run pages (DEVELOPMENT.md "Night skiing and toboggan pages"): one for all of Europe,
// /toboggan-runs, /de/rodelbahnen…, and one for each country with enough resorts, /austria/toboggan-runs…, from the
// resorts' files (`sled_runs`): the runs open today, those for the evening, the longest, and every run by region.
// Drawn here, in Node, as plain HTML. subject.mjs has what they share with the night skiing pages.
//
//   node scripts/sledging.mjs <site directory>            from <dir>/json/, in the build (build.mjs)
//   node scripts/sledging.mjs <directory> --sample        from made-up resorts, for npm run check
//
// The dev server (serve.mjs) builds a page as it's asked for, with sledPageFor. sledLink() is the link to a country's
// page that the country pages (countries.mjs) show.

import { fileURLToPath } from "node:url";
import { escaped, glued, translator } from "./countries.mjs";
import { framed, fromEach, readResorts, rowsFrom, statusDay, subjectPages, writing } from "./subject.mjs";

// The longest runs shown.
const LONGEST = 10;
// Shorter ones (children's areas) aren't among them.
const LONG_FROM_M = 500;
const LINK_TEXT = "Which are open, which are for the evening and the longest ones: {n} runs.";

/** @type {import("./subject.mjs").Pages} */
export const SLED_PAGES = {
  en: { slug: "toboggan-runs", indexed: false },
  de: { slug: "rodelbahnen", indexed: false },
  pl: { slug: "tory-saneczkowe", indexed: false },
};

// The countries with a page of their own: those with 8 resorts or more. Listed rather than counted, so that a page's
// address stays. The others' runs are on the page for Europe.
export const SLED_COUNTRIES = ["at", "ch", "de", "fr", "it"];

/** @typedef {import("./subject.mjs").Row} Row */
/**
 * A run, with its rows of the timetable from today on, and those of them in the evening.
 * @typedef {{ r: Resort, run: NonNullable<Resort["sled_runs"]>[number], rows: Row[], evenings: Row[] }} Sled
 */

/** Every resort's runs. @param {(path: string) => any} read */
export function readSleds(read) {
  const { today, updated, resorts } = readResorts(read);
  /** @type {Sled[]} */
  const sleds = fromEach(resorts, (r) =>
    (r.sled_runs ?? []).map((given) => {
      // Open or closed another day (a report kept from the last run, or not read yet this morning) says nothing of today.
      const current = statusDay(r) === today;
      const run = current ? given : { ...given, status: /** @type {const} */ ("unknown") };
      // Hours that are only the report's day's: not from an older report, nor of a run it says is closed.
      const reported = current && run.status !== "closed";
      const sessions = (run.sessions ?? []).filter((s) => reported || !s.report_day);
      const evenings = sessions.filter((s) => s.kind === "evening");
      return { r, run, rows: rowsFrom(sessions, today), evenings: rowsFrom(evenings, today) };
    }),
  );
  return { today, updated, sleds };
}

/**
 * The link to a country's page, for its country page: only where search engines may index it, and while it has runs.
 * @param {string} language @param {string} code @param {Record<string, any>} strings @param {number} n its runs
 * @param {any} [seen]
 */
export function sledLink(language, code, strings, n, seen = null) {
  if (!SLED_PAGES[language]?.indexed || !SLED_COUNTRIES.includes(code) || !n) return null;
  const t = translator(language, strings, seen);
  return { href: PATHS.path(language, code), title: t("Toboggan runs"), text: t(LINK_TEXT, { n }) };
}

/**
 * The page in the language, for a country (or null: all of Europe).
 * @param {string} language @param {string | null} code @param {Record<string, any>} strings
 * @param {ReturnType<typeof readSleds>} data @param {{ seen?: any }} [options]
 */
export function sledPage(language, code, strings, { today, updated, sleds }, { seen = null } = {}) {
  const words = writing(language, strings, seen, today);
  const { t, countryName, flag, long, card, table, plan } = words;
  const number = new Intl.NumberFormat(language === "en" ? "en-GB" : language, { maximumFractionDigits: 1 });
  const length = (/** @type {number} */ m) => glued(m < 1000 ? `${m} m` : `${number.format(m / 1000)} km`);

  const byName = (/** @type {Sled} */ a, /** @type {Sled} */ b) =>
    a.r.name.localeCompare(b.r.name, language) || a.run.name.localeCompare(b.run.name, language, { numeric: true });
  const here = sleds.filter((x) => !code || x.r.country === code).sort(byName);
  const isOpen = (/** @type {Sled} */ x) => x.run.status === "open";
  const open = here.filter(isOpen);
  const lit = here.filter((x) => x.run.lit);

  const labels = {
    run: t("Toboggan run"),
    length: t("Length|of a run"),
    hours: t("Hours"),
    evenings: t("Evening hours"),
  };
  const openText = t("open today|run");
  const closedText = t("closed today|run");
  const litText = t("has lights|run");
  // The run, marked with its status where the resort says it, over its resort and region. The status is left out where
  // the table is of the open ones, the region under its own heading.
  /** @param {Sled} x @param {{ status?: boolean, region?: boolean }} [show] */
  const head = ({ r, run }, { status = true, region = true } = {}) => {
    const marks =
      status && run.status !== "unknown"
        ? ` <span class="mark ${run.status}">${escaped(run.status === "open" ? openText : closedText)}</span>`
        : "";
    const place = [r.name, region ? r.region : null].filter(Boolean).join(", ");
    return `<th scope="row">${code ? "" : flag(r.country)}<a href="resort/${r.country}/${r.id}#sledging">${escaped(run.name)}</a>${marks}<span class="meta">${escaped(place)}</span></th>`;
  };
  /** @param {Sled} x */
  const facts = ({ run }) =>
    escaped(
      [
        // As on the resort page: the resort's length, or else the map's.
        run.length_m ? length(run.length_m) : run.map_length_m ? `≈ ${length(run.map_length_m)}` : null,
        run.lit ? litText : null,
      ]
        .filter(Boolean)
        .join(" · "),
    );
  /** @param {Sled[]} list @param {{ status?: boolean, region?: boolean }} [show] */
  const runs = (list, show) =>
    table(
      [labels.run, labels.length, labels.hours],
      list.map((x) => `<tr>${head(x, show)}<td>${facts(x)}</td><td>${plan(x.rows)}</td></tr>`),
    );

  const date = long(today);
  const country = code ? countryName(code) : "";
  const litTitle = t("Toboggan runs: {country}, open today and lit", { country });
  const longTitle = t("Toboggan runs: {country}, open today and the longest", { country });
  const title = code ? (lit.length ? litTitle : longTitle) : t("Toboggan runs in Europe: open today, lit, the longest");
  // The answer first, with its day, so that it stays true once the page is older.
  const counts = { date, n: here.length, open: open.length };
  const sentence = words.capital(
    code
      ? t("{country}, {date}: {n} toboggan runs at ski resorts. Reported open today: {open}.", {
          country,
          ...counts,
        })
      : t("{date}: {n} toboggan runs at ski resorts in Europe. Reported open today: {open}.", counts),
  );

  // Only where a resort says it: most don't say that a run has no lights.
  const litSentence = t("With lights: {n}.|toboggan runs", { n: lit.length });
  const answer = lit.length ? `${sentence} ${litSentence}` : sentence;

  const none = t("No resort reports an open toboggan run today.");
  const openCard = card(
    "open",
    escaped(t("Open today, {date}", { date })),
    open.length ? runs(open, { status: false }) : `<p>${escaped(none)}</p>`,
  );
  // For the evening: with lights or evening hours; those with hours first.
  const evening = here
    .filter((x) => x.run.lit || x.evenings.length)
    .sort((a, b) => Number(!a.evenings.length) - Number(!b.evenings.length) || byName(a, b));
  const eveningText = t("Runs with lights or evening hours. Lights alone don't mean the run is open every evening.");
  const eveningCard = card(
    "evening",
    escaped(t("Tobogganing in the evening")),
    `<p class="meta">${escaped(eveningText)}</p>`,
    table(
      [labels.run, labels.length, labels.evenings],
      evening.map((x) => `<tr>${head(x)}<td>${facts(x)}</td><td>${plan(x.evenings)}</td></tr>`),
    ),
  );
  const measured = here
    .filter((x) => x.run.length_m)
    .sort((a, b) => (b.run.length_m ?? 0) - (a.run.length_m ?? 0) || byName(a, b));
  const longest = measured.filter((x) => (x.run.length_m ?? 0) >= LONG_FROM_M);
  const longestCard = card("longest", escaped(t("The longest toboggan runs")), runs(longest.slice(0, LONGEST)));

  const regions = words.regionsOf(here.map((x) => x.r));
  const noRegion = t("Other resorts");
  const allRuns = t("Every toboggan run, by region");
  const byCountry = t("Toboggan runs by country");
  const countries = words.countriesOf(here.map((x) => x.r));
  const cards = code
    ? [
        openCard,
        ...(evening.length ? [eveningCard] : []),
        ...(longest.length ? [longestCard] : []),
        card(
          "runs",
          escaped(allRuns),
          ...regions.map(
            (region) =>
              `<h3>${escaped(region || noRegion)}</h3>\n${runs(
                here.filter((x) => (x.r.region ?? "") === region),
                { region: false },
              )}`,
          ),
        ),
      ]
    : [
        card(
          "countries",
          escaped(byCountry),
          `<ul class="by-country">${countries
            .filter((c) => SLED_COUNTRIES.includes(c))
            .map((c) => {
              const list = here.filter((x) => x.r.country === c);
              return `<li><a href="${PATHS.path(language, c)}">${flag(c)}<b>${escaped(countryName(c))}</b></a> <span class="muted">${escaped(t("{n} runs, {open} open today", { n: list.length, open: list.filter(isOpen).length }))}</span></li>`;
            })
            .join("")}</ul>`,
        ),
        ...(longest.length ? [longestCard] : []),
        ...countries
          .filter((c) => !SLED_COUNTRIES.includes(c))
          .map((c) =>
            card(
              c,
              `${flag(c)}${escaped(countryName(c))}`,
              runs(here.filter((x) => x.r.country === c)).replaceAll(flag(c), ""),
            ),
          ),
      ];

  const named = (/** @type {Sled} */ x) => `${x.run.name} (${x.r.name}), ${length(x.run.length_m ?? 0)}`;
  const longestLit = measured.find((x) => x.run.lit);
  const sameLit = t("It has lights.|toboggan run");
  const otherLit = t("The longest with lights: {run}.", { run: longestLit ? named(longestLit) : "" });
  const longestText = [
    measured[0] ? t("Of those we know, {run}.", { run: named(measured[0]) }) : t("The resorts don't say."),
    longestLit && longestLit !== measured[0] ? otherLit : longestLit ? sameLit : "",
  ];
  const faq = [
    [t("Which toboggan run is the longest?"), longestText.filter(Boolean).join(" ")],
    [
      t("Is every toboggan run here?"),
      t(
        "No: only those the ski resorts list in their reports or on their websites. Many villages and mountain huts have a run of their own that isn't here.",
      ),
    ],
    [
      t("Is the run really open?"),
      t(
        "“Open today” is what the resort reported. Many resorts don't report their runs, and the hours are their plans: snow and weather can close a run at any time, so check with the resort before you go.",
      ),
    ],
  ];

  return framed({
    language,
    code,
    strings,
    seen,
    pages: SLED_PAGES,
    path: PATHS.path,
    words,
    updated,
    name: t("Toboggan runs"),
    title,
    answer,
    cards,
    faq,
    byCountry,
    resorts: [...new Set(here.map((x) => x.r))],
  });
}

const PATHS = subjectPages({
  pages: SLED_PAGES,
  countries: SLED_COUNTRIES,
  read: readSleds,
  link: [LINK_TEXT],
  draw: sledPage,
});
export const { paths: sledPaths, pageFor: sledPageFor, write: writeSledPages } = PATHS;

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const out = process.argv[2];
  if (!out) {
    console.error("Usage: sledging.mjs <site directory> [--sample]");
    process.exit(2);
  }
  console.log(`Toboggan run pages: ${writeSledPages(out, out, { sample: process.argv[3] === "--sample" })}`);
}
