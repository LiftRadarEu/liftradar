#!/usr/bin/env node
// Builds the night skiing pages (DEVELOPMENT.md "Night skiing pages"): one for all of Europe, /night-skiing,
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

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { dayRuns, hourOf, hoursOn, timetable, WEEK } from "../web/assets/hours.js";
import { escaped, glued, prefix, translator } from "./countries.mjs";
import { holidayTemplate } from "./holidays.mjs";
import { absoluteLinks, reader, sampleReader } from "./prerender.mjs";
import { countrySlugs, languages } from "./translate.mjs";

const SITE = "https://liftradar.eu";
// The time zone the data's day is told in, as on the other pages; a resort's hours are its own local time.
const ZONE = "Europe/Vienna";
// The evenings shown, from the data's day.
const EVENINGS = 7;
// A resort's slopes or lifts named in the tables; more are counted.
const NAMED = 4;
const LINK_TEXT = "Who has it tonight and on the next evenings: {n} resorts, with their days and hours.";

/**
 * The languages with the pages: their address in it, and whether search engines may index them: only once someone who
 * speaks the language has read the text through (as HOLIDAY_PAGES). Until then nothing links to them either.
 * @type {Record<string, { slug: string, indexed: boolean }>}
 */
export const EVENING_PAGES = {
  en: { slug: "night-skiing", indexed: false },
  de: { slug: "nachtskilauf", indexed: false },
  pl: { slug: "jazda-nocna", indexed: false },
};

// The countries with a page of their own: those with 8 resorts or more, and Poland, the site's home market. Listed
// rather than counted, so that a page doesn't come and go with the data: its address stays. The others' resorts are on
// the page for Europe.
export const EVENING_COUNTRIES = ["at", "ch", "cz", "de", "fr", "it", "no", "pl", "se", "sk"];

/** @typedef {import("../web/assets/hours.js").Row} Row */
/** @typedef {import("../web/assets/hours.js").AnySession} AnySession */
/**
 * A resort with night skiing: its rows of the timetable, and its sessions on each of the next evenings.
 * @typedef {{ r: Resort, rows: Row[], evenings: AnySession[][] }} Night
 */

/** @param {string} language @param {string | null} code null: the page for Europe */
const pagePath = (language, code) =>
  `${prefix(language)}/${code ? `${countrySlugs()[code][language]}/` : ""}${EVENING_PAGES[language].slug}`;

// Every page: its language, country (null: Europe) and address (without .html), for the sitemap and the dev server.
export function eveningPaths() {
  return Object.entries(EVENING_PAGES).flatMap(([language, { indexed }]) =>
    [null, ...EVENING_COUNTRIES].map((code) => ({ language, code, indexed, path: pagePath(language, code) })),
  );
}

const day = (/** @type {string} */ text) => new Date(`${text}T12:00:00Z`);
const addDays = (/** @type {string} */ text, /** @type {number} */ n) =>
  new Date(day(text).getTime() + n * 864e5).toISOString().slice(0, 10);

/** @param {AnySession} s */
const isEvening = (s) => s.kind === "evening";

/**
 * The resorts with evenings from today on, and today: the data's day.
 * @param {(path: string) => any} read @returns {{ today: string, updated: string, nights: Night[] }}
 */
export function readNights(read) {
  /** @type {Index} */
  const index = read("json/index.json");
  const updated = index?.generated_at ?? new Date().toISOString();
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: ZONE }).format(new Date(updated));
  const nights = (index?.resorts ?? []).flatMap((entry) => {
    /** @type {Resort | null} */
    const r = read(`json/${entry.country}/${entry.id}.json`);
    const sessions = (r?.hours?.sessions ?? []).filter(isEvening);
    if (!r?.hours || !sessions.length) return [];
    const { now, later } = timetable(sessions, today);
    const rows = [...now, ...later];
    if (!rows.length) return [];
    const hours = r.hours;
    // Not the ones held only sometimes: nobody can count on them.
    const evenings = Array.from({ length: EVENINGS }, (_, i) => {
      const date = addDays(today, i);
      const inSeason =
        !(r.season?.opens && date < r.season.opens.date) && !(r.season?.closes && date > r.season.closes.date);
      return inSeason ? (hoursOn(hours, date) ?? []).filter((s) => isEvening(s) && !s.varies) : [];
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
    href: pagePath(language, code),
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
  const t = translator(language, strings, seen);
  const locale = language === "en" ? "en-GB" : language;
  const regionName = new Intl.DisplayNames([locale], { type: "region" });
  const countryName = (/** @type {string} */ c) => regionName.of(c.toUpperCase()) ?? c;
  /** @param {Intl.DateTimeFormatOptions} options */
  const dates = (options) => new Intl.DateTimeFormat(locale, { timeZone: "UTC", ...options });
  const longDay = dates({ weekday: "long", day: "numeric", month: "long" });
  const shortDay = dates({ day: "numeric", month: "short" });
  const weekdayName = dates({ weekday: "short" });
  const short = (/** @type {string} */ date) => glued(shortDay.format(day(date)));
  // 21 December 2026 was a Monday.
  const dayName = (/** @type {string} */ name) => weekdayName.format(day(addDays("2026-12-21", WEEK.indexOf(name))));
  const flag = (/** @type {string} */ c) => `<span class="flag" data-country="${c}" aria-hidden="true"></span>`;

  const clock = (/** @type {string} */ time) => (time === "00:00" ? "24:00" : time.replace(/^0/, ""));
  /** @param {AnySession} s */
  const times = (s) => {
    if (s.from && s.to) return `${clock(s.from)}–${clock(s.to)}`;
    if (s.from) return t("from {time}", { time: clock(s.from) });
    return s.to ? t("until {time}|hours", { time: clock(s.to) }) : t("in the evening");
  };
  const allTimes = (/** @type {readonly AnySession[]} */ sessions) => sessions.map(times).join(", ");
  // A row's days and its dates in the season: "Wed, Fri · until 12 Mar".
  /** @param {Row} row */
  const days = (row) => {
    if (row.dates) return row.dates.map(short).join(", ");
    const week =
      !row.days || row.days.length === 7
        ? t("Every day")
        : dayRuns(row.days)
            .map((run) => run.map(dayName).join("–"))
            .join(", ");
    const starts = row.starts && row.starts > today ? row.starts : null;
    let period = null;
    if (starts && row.ends) period = `${short(starts)} – ${short(row.ends)}`;
    else if (starts) period = t("from {date}", { date: short(starts) });
    else if (row.ends) period = t("until {date}", { date: short(row.ends) });
    return [week, period, row.varies ? t("only sometimes") : null].filter(Boolean).join(" · ");
  };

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
  // A table of resorts, laid out anew on a phone (holidays.css .stacked), its cells then named by their data-label.
  /** @param {string[]} heads @param {string[]} rows */
  const table = (heads, rows) =>
    [
      '<div class="table-wrap"><table class="stacked nights">',
      `<thead><tr>${heads.map((h) => `<th scope="col">${escaped(h)}</th>`).join("")}</tr></thead>`,
      `<tbody>${rows.join("")}</tbody>`,
      "</table></div>",
    ].join("");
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
      list.map(({ r, rows }) => {
        const lines = rows.map(
          (row) => `<li>${escaped(days(row))} <b>${escaped(glued(allTimes(row.sessions)))}</b></li>`,
        );
        return `<tr>${rowHead(r)}<td><ul class="plan">${lines.join("")}</ul></td><td>${where(r)}</td></tr>`;
      }),
    );

  // Tonight's list: the open ones, then the ones that sent no report today, marked and not counted.
  const silent = (/** @type {Night} */ x) => Number(x.r.status !== "open");
  const tonight = planned(here, 0)
    .filter((x) => x.r.status !== "closed")
    .sort((a, b) => silent(a) - silent(b) || starts(a, 0) - starts(b, 0) || byName(a, b));
  const date = glued(longDay.format(day(today)));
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

  // A sentence that starts with the day has it in lower case in some languages.
  const answer = sentence[0].toLocaleUpperCase(language) + sentence.slice(1);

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
      row: `<tr><th scope="row">${escaped(glued(longDay.format(day(addDays(today, i)))))}</th><td>${cell}</td></tr>`,
    };
  });
  const most = evenings.reduce((a, b) => (b.n > a.n ? b : a));

  // The country page's cards: tonight, the next evenings, every resort by region.
  const none = t("None of the resorts we know has night skiing planned for this evening.");
  const card = (/** @type {string} */ id, /** @type {string} */ heading, /** @type {string[]} */ ...inside) =>
    [
      `<section class="card" id="${id}" aria-labelledby="${id}-title">`,
      `<h2 id="${id}-title">${heading}</h2>`,
      ...inside,
      "</section>",
    ].join("\n");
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
  const codes = [...new Set(here.map((x) => x.r.country))].sort((a, b) =>
    countryName(a).localeCompare(countryName(b), language),
  );
  const allCountries = t("Night skiing by country");
  const countriesCard = () =>
    card(
      "countries",
      escaped(allCountries),
      `<ul class="by-country">${codes
        .filter((c) => EVENING_COUNTRIES.includes(c))
        .map((c) => {
          const list = here.filter((x) => x.r.country === c);
          return `<li><a href="${pagePath(language, c)}">${flag(c)}<b>${escaped(countryName(c))}</b></a> <span class="muted">${escaped(t("this evening {open} of {n}", { open: counted(list, 0).length, n: list.length }))}</span></li>`;
        })
        .join("")}</ul>`,
    );
  const noRegion = t("Other resorts");
  const regions = [...new Set(here.map((x) => x.r.region ?? ""))].sort(
    (a, b) => Number(!a) - Number(!b) || a.localeCompare(b, language),
  );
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
            date: glued(longDay.format(day(most.date))),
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

  const europe = pagePath(language, null);
  const content = [
    '<header class="resort-head">',
    `<div class="title-row"><h1>${escaped(title)}</h1></div>`,
    `<p class="intro">${escaped(answer)}</p>`,
    "</header>",
    '<div class="stack">',
    ...cards,
    '<section class="card faq" id="faq" aria-labelledby="faq-title">',
    `<h2 id="faq-title">${escaped(t("Questions"))}</h2>`,
    ...faq.map(([q, a]) => `<h3>${escaped(q)}</h3>\n<p>${escaped(a)}</p>`),
    `<p>${
      code
        ? `<a href="${europe}">${escaped(allCountries)} →</a> · <a href="${prefix(language)}/${countrySlugs()[code][language]}">${escaped(t("All ski resorts: {country}", { country }))} →</a>`
        : `<a href="resorts.html?status=open">${escaped(t("All open resorts"))} →</a>`
    } · <a href="about.html">${escaped(t("About the data"))} →</a></p>`,
    "</section>",
    "</div>",
  ].join("\n");

  const url = `${SITE}${pagePath(language, code)}`;
  const crumbs = [
    { name: "LiftRadar", item: `${SITE}${prefix(language)}/` },
    ...(code ? [{ name: t("Night skiing"), item: `${SITE}${europe}` }] : []),
    { name: code ? country : t("Night skiing"), item: url },
  ];
  const ld = [
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: crumbs.map((c, i) => ({ "@type": "ListItem", position: i + 1, ...c })),
    },
    {
      "@context": "https://schema.org",
      "@type": "WebPage",
      name: title,
      description: answer,
      url,
      inLanguage: language,
      dateModified: updated,
      ...(code
        ? {
            mainEntity: {
              "@type": "ItemList",
              numberOfItems: here.length,
              itemListElement: here.map(({ r }, i) => ({
                "@type": "ListItem",
                position: i + 1,
                name: r.name,
                url: `${SITE}${prefix(language)}/resort/${r.country}/${r.id}`,
              })),
            },
          }
        : {}),
    },
  ];
  // An indexed page's alternates are the indexed ones; a page kept from search engines names them all, only for
  // lang.js, which sends a visitor to their language's version by them.
  const indexed = EVENING_PAGES[language].indexed;
  const others = Object.keys(EVENING_PAGES).filter((l) => !indexed || EVENING_PAGES[l].indexed);
  const head = [
    ...(indexed ? [] : ['<meta name="robots" content="noindex">']),
    `<title>${escaped(`${title} – LiftRadar`)}</title>`,
    `<meta name="description" content="${escaped(answer)}">`,
    `<meta property="og:title" content="${escaped(title)}">`,
    `<meta property="og:description" content="${escaped(answer)}">`,
    `<meta property="og:url" content="${url}">`,
    `<link rel="canonical" href="${url}">`,
    ...others.map((l) => `<link rel="alternate" hreflang="${l}" href="${SITE}${pagePath(l, code)}">`),
    ...(others.includes("en")
      ? [`<link rel="alternate" hreflang="x-default" href="${SITE}${pagePath("en", code)}">`]
      : []),
    ...ld.map(
      (value) => `<script type="application/ld+json">${JSON.stringify(value).replaceAll("<", "\\u003c")}</script>`,
    ),
  ].join("\n");

  let html = holidayTemplate(language, strings, seen);
  // The language menu: the same page, else the country's page or the home page.
  for (const l of ["en", ...languages().map((x) => x.language)]) {
    const other = code ? `${prefix(l)}/${countrySlugs()[code][l]}` : `${prefix(l)}/`;
    html = html.replace(`href="%${l}%"`, `href="${EVENING_PAGES[l] ? pagePath(l, code) : other}"`);
  }
  html = html.replace("<!--HEAD-->", () => head).replace("<!--PAGE-->", () => content);
  // A country's page is one folder down.
  return code ? absoluteLinks(html, language) : html;
}

// The page at an address (/pl/austria/jazda-nocna, with or without .html) from the data in dir, or null.
/** @param {string} path @param {string} dir */
export function eveningPageFor(path, dir) {
  const found = eveningPaths().find((p) => p.path === path.replace(/\.html$/, ""));
  if (!found) return null;
  const strings = languages().find((l) => l.language === found.language)?.strings ?? {};
  return eveningPage(found.language, found.code, strings, readNights(reader(dir)));
}

// Every page, for the build or the check (from made-up resorts); seen collects the strings used, by language, as
// translate.mjs does.
/** @param {string | null} out @param {string | null} dir */
export function writeEveningPages(out, dir, { sample: made = false, seen = {} } = {}) {
  const read = made ? sampleReader(Object.keys(countrySlugs())) : reader(/** @type {string} */ (dir));
  const data = readNights(read);
  let written = 0;
  for (const { language, strings } of [{ language: "en", strings: {} }, ...languages()]) {
    if (!EVENING_PAGES[language]) continue;
    for (const { code, path } of eveningPaths().filter((p) => p.language === language)) {
      const html = eveningPage(language, code, strings, data, { seen: seen[language] });
      // The check counts the link's strings too, shown only once the pages are indexed.
      if (made) translator(language, strings, seen[language])(LINK_TEXT, { n: 1 });
      if (!out) continue;
      // The check validates pages one folder down: there each page is in its language's folder, its country before it.
      const name = path.slice(prefix(language).length + 1);
      const file = made ? join(out, language, `${name.replace("/", "-")}.html`) : join(out, `${path}.html`);
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, html);
      written++;
    }
  }
  return written;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const out = process.argv[2];
  if (!out) {
    console.error("Usage: evenings.mjs <site directory> [--sample]");
    process.exit(2);
  }
  console.log(`Night skiing pages: ${writeEveningPages(out, out, { sample: process.argv[3] === "--sample" })}`);
}
