// What the pages about one subject share (night skiing: evenings.mjs, toboggan runs: sledging.mjs; DEVELOPMENT.md
// "Night skiing and toboggan pages"): a page for Europe and one for each country with enough to say, in the languages
// that have them, their addresses, their head and frame (scripts/holiday.html), and how days and hours are written.

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { dayRuns, timetable, WEEK } from "../web/assets/hours.js";
import { escaped, glued, prefix, translator } from "./countries.mjs";
import { holidayTemplate } from "./holidays.mjs";
import { hero, withLook } from "./look.mjs";
import { absoluteLinks, reader, sampleReader } from "./prerender.mjs";
import { countrySlugs, languages } from "./translate.mjs";

const SITE = "https://liftradar.eu";
// The time zone the data's day is told in, as on the other pages; a resort's hours are its own local time.
const ZONE = "Europe/Vienna";

/** @typedef {import("../web/assets/hours.js").Row} Row */
/** @typedef {import("../web/assets/hours.js").AnySession} AnySession */
/**
 * The languages with the pages: their address in it, and whether search engines may index them: only once someone who
 * speaks the language has read the text through (as HOLIDAY_PAGES). Until then nothing links to them either.
 * @typedef {Record<string, { slug: string, indexed: boolean }>} Pages
 */

const day = (/** @type {string} */ text) => new Date(`${text}T12:00:00Z`);
export const addDays = (/** @type {string} */ text, /** @type {number} */ n) =>
  new Date(day(text).getTime() + n * 864e5).toISOString().slice(0, 10);

/** Every resort's own file, with the data's time and day. @param {(path: string) => any} read */
export function readResorts(read) {
  /** @type {Index} */
  const index = read("json/index.json");
  const updated = index?.generated_at ?? new Date().toISOString();
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: ZONE }).format(new Date(updated));
  /** @type {Resort[]} */
  const resorts = (index?.resorts ?? []).map((r) => read(`json/${r.country}/${r.id}.json`)).filter((r) => r);
  return { today, updated, resorts };
}

/** The day a resort's status is from: an earlier one than its file's when that run couldn't read it. @param {Resort} r */
export const statusDay = (r) => (r.status_from ?? r.fetched_at).slice(0, 10);

/**
 * What `find` finds in each resort's file; one it can't read is left out, as the site must go out without it.
 * @template Found
 * @param {Resort[]} resorts @param {(r: Resort) => Found[]} find
 */
export const fromEach = (resorts, find) =>
  resorts.flatMap((r) => {
    try {
      return find(r);
    } catch (error) {
      console.warn(`${r.country}/${r.id} left out: ${error instanceof Error ? error.message : error}`);
      return [];
    }
  });

/** The sessions' rows from today on. @param {readonly AnySession[]} sessions @param {string} today */
export function rowsFrom(sessions, today) {
  const { now, later } = timetable(sessions, today);
  return [...now, ...later];
}

/**
 * A subject's pages: their addresses, and writing them.
 * @template Data
 * @param {{ pages: Pages, countries: string[], read: (read: (path: string) => any) => Data, link: string[],
 *   draw: (language: string, code: string | null, strings: Record<string, any>, data: Data, options: { seen?: any }) => string }} subject
 *   countries: those with a page of their own; link: the strings of the link to a page, for the check to count
 */
export function subjectPages({ pages, countries, read, link, draw }) {
  /** @param {string} language @param {string | null} code null: the page for Europe */
  const path = (language, code) =>
    `${prefix(language)}/${code ? `${countrySlugs()[code][language]}/` : ""}${pages[language].slug}`;
  // Every page: its language, country and address (without .html), for the sitemap and the dev server.
  const paths = () =>
    Object.entries(pages).flatMap(([language, { indexed }]) =>
      [null, ...countries].map((code) => ({ language, code, indexed, path: path(language, code) })),
    );
  return {
    path,
    paths,
    // The page at an address (/pl/austria/jazda-nocna, with or without .html) from the data in dir, or null.
    pageFor(/** @type {string} */ address, /** @type {string} */ dir) {
      const found = paths().find((p) => p.path === address.replace(/\.html$/, ""));
      if (!found) return null;
      const strings = languages().find((l) => l.language === found.language)?.strings ?? {};
      return draw(found.language, found.code, strings, read(reader(dir)), {});
    },
    // Every page, for the build or the check (from made-up resorts); seen collects the strings used, by language, as
    // translate.mjs does.
    write(
      /** @type {string | null} */ out,
      /** @type {string | null} */ dir,
      { sample: made = false, seen = /** @type {Record<string, any>} */ ({}) } = {},
    ) {
      const data = read(made ? sampleReader(Object.keys(countrySlugs())) : reader(/** @type {string} */ (dir)));
      let written = 0;
      for (const { language, strings } of [{ language: "en", strings: {} }, ...languages()]) {
        // The link's strings are shown only once the pages are indexed.
        if (made && pages[language])
          for (const text of link) translator(language, strings, seen[language])(text, { n: 1 });
        for (const { code, path: address } of paths().filter((p) => p.language === language)) {
          const html = draw(language, code, strings, data, { seen: seen[language] });
          if (!out) continue;
          // The check validates pages one folder down: there each page is in its language's folder, its country before it.
          const name = address.slice(prefix(language).length + 1);
          const file = made ? join(out, language, `${name.replace("/", "-")}.html`) : join(out, `${address}.html`);
          mkdirSync(dirname(file), { recursive: true });
          writeFileSync(file, html);
          written++;
        }
      }
      return written;
    },
  };
}

/** How a page in the language writes its days, hours and parts. @param {string} language @param {Record<string, any>} strings @param {any} seen @param {string} today */
export function writing(language, strings, seen, today) {
  const t = translator(language, strings, seen);
  const locale = language === "en" ? "en-GB" : language;
  const regionName = new Intl.DisplayNames([locale], { type: "region" });
  const countryName = (/** @type {string} */ c) => regionName.of(c.toUpperCase()) ?? c;
  /** @param {Intl.DateTimeFormatOptions} options */
  const dates = (options) => new Intl.DateTimeFormat(locale, { timeZone: "UTC", ...options });
  const longDay = dates({ weekday: "long", day: "numeric", month: "long" });
  const shortDay = dates({ day: "numeric", month: "short" });
  const weekdayName = dates({ weekday: "short" });
  const numericDay = dates({ day: "numeric", month: "numeric" });
  const short = (/** @type {string} */ date) => glued(shortDay.format(day(date)));
  // 21 December 2026 was a Monday.
  const dayName = (/** @type {string} */ name) => weekdayName.format(day(addDays("2026-12-21", WEEK.indexOf(name))));
  const clock = (/** @type {string} */ time) => (time === "00:00" ? "24:00" : time.replace(/^0/, ""));
  /** @param {AnySession} s */
  const times = (s) => {
    if (s.from && s.to) return `${clock(s.from)}–${clock(s.to)}`;
    if (s.from) return t("from {time}", { time: clock(s.from) });
    if (s.to) return t("until {time}|hours", { time: clock(s.to) });
    return s.kind === "evening" ? t("in the evening") : t("in the daytime");
  };
  // A row's days and its dates in the season: "Wed, Fri · until 12 Mar".
  /** @param {Row} row */
  const days = (row) => {
    if (row.sessions[0].report_day) return t("Today");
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
  const allTimes = (/** @type {readonly AnySession[]} */ sessions) => sessions.map(times).join(", ");
  return {
    t,
    countryName,
    allTimes,
    /** A row's days: "Wed, Fri · until 12 Mar". */
    days,
    /** "Wed" @param {string} date */
    weekday: (date) => weekdayName.format(day(date)),
    /** "23/12" @param {string} date */
    numeric: (date) => numericDay.format(day(date)),
    /** A number's words with the number large: "<b>12</b> resorts". @param {string} text @param {number} n */
    large: (text, n) => escaped(text).replace(String(n), `<b>${n}</b>`),
    /** "Wednesday 23 December" @param {string} date */
    long: (date) => glued(longDay.format(day(date))),
    flag: (/** @type {string} */ c) => `<span class="flag" data-country="${c}" aria-hidden="true"></span>`,
    /** A sentence that starts with the day has it in lower case in some languages. @param {string} text */
    capital: (text) => text[0].toLocaleUpperCase(language) + text.slice(1),
    /** @param {{ country: string }[]} resorts the countries of them, by name */
    countriesOf: (resorts) =>
      [...new Set(resorts.map((r) => r.country))].sort((a, b) =>
        countryName(a).localeCompare(countryName(b), language),
      ),
    /** The regions of them, by name; "" (none given) last. @param {{ region: string | null }[]} resorts */
    regionsOf: (resorts) =>
      [...new Set(resorts.map((r) => r.region ?? ""))].sort(
        (a, b) => Number(!a) - Number(!b) || a.localeCompare(b, language),
      ),
    card: (/** @type {string} */ id, /** @type {string} */ heading, /** @type {string[]} */ ...inside) =>
      [
        `<section class="card" id="${id}" aria-labelledby="${id}-title">`,
        `<h2 id="${id}-title">${heading}</h2>`,
        ...inside,
        "</section>",
      ].join("\n"),
  };
}

/**
 * The page around its cards: the heading and the answer in a sentence, the questions, the links, the head with its
 * structured data, and the language menu.
 * @param {{ language: string, code: string | null, strings: Record<string, any>, seen: any, pages: Pages,
 *   path: (language: string, code: string | null) => string, words: ReturnType<typeof writing>, updated: string,
 *   name: string, heading: string, title: string, answer: string, look: "night" | "snow", top: string[],
 *   cards: string[], faq: string[][], byCountry: string,
 *   resorts: Resort[] }} page name: the subject's; heading: the page's own, shorter than its title; top: what follows
 *   the answer, over the look's background; byCountry: the name of the link to the page for Europe; resorts:
 *   those on the page, for its structured data
 */
export function framed(page) {
  const { language, code, strings, seen, pages, path, words, updated, name, title, answer, cards, faq, byCountry } =
    page;
  const { t } = words;
  const country = code ? words.countryName(code) : "";
  const europe = path(language, null);
  const content = [
    hero(
      '<header class="resort-head">',
      `<h1>${escaped(page.heading)}</h1>`,
      `<p class="intro">${escaped(answer)}</p>`,
      "</header>",
      ...page.top,
    ),
    '<div class="stack">',
    ...cards,
    '<section class="card faq" id="faq" aria-labelledby="faq-title">',
    `<h2 id="faq-title">${escaped(t("Questions"))}</h2>`,
    ...faq.map(([q, a]) => `<h3>${escaped(q)}</h3>\n<p>${escaped(a)}</p>`),
    `<p>${
      code
        ? `<a href="${europe}">${escaped(byCountry)} →</a> · <a href="${prefix(language)}/${countrySlugs()[code][language]}">${escaped(t("All ski resorts: {country}", { country }))} →</a>`
        : `<a href="resorts.html?status=open">${escaped(t("All open resorts"))} →</a>`
    } · <a href="about.html">${escaped(t("About the data"))} →</a></p>`,
    "</section>",
    "</div>",
  ].join("\n");

  const url = `${SITE}${path(language, code)}`;
  const crumbs = [
    { name: "LiftRadar", item: `${SITE}${prefix(language)}/` },
    ...(code ? [{ name, item: `${SITE}${europe}` }] : []),
    { name: code ? country : name, item: url },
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
              numberOfItems: page.resorts.length,
              itemListElement: page.resorts.map((r, i) => ({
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
  const { indexed } = pages[language];
  const others = Object.keys(pages).filter((l) => !indexed || pages[l].indexed);
  const head = [
    ...(indexed ? [] : ['<meta name="robots" content="noindex">']),
    `<title>${escaped(`${title} – LiftRadar`)}</title>`,
    `<meta name="description" content="${escaped(answer)}">`,
    `<meta property="og:title" content="${escaped(title)}">`,
    `<meta property="og:description" content="${escaped(answer)}">`,
    `<meta property="og:url" content="${url}">`,
    `<link rel="canonical" href="${url}">`,
    ...others.map((l) => `<link rel="alternate" hreflang="${l}" href="${SITE}${path(l, code)}">`),
    ...(others.includes("en") ? [`<link rel="alternate" hreflang="x-default" href="${SITE}${path("en", code)}">`] : []),
    ...ld.map(
      (value) => `<script type="application/ld+json">${JSON.stringify(value).replaceAll("<", "\\u003c")}</script>`,
    ),
  ].join("\n");

  let html = withLook(holidayTemplate(language, strings, seen), page.look);
  // The language menu: the same page, else the country's page or the home page.
  for (const l of ["en", ...languages().map((x) => x.language)]) {
    const other = code ? `${prefix(l)}/${countrySlugs()[code][l]}` : `${prefix(l)}/`;
    html = html.replace(`href="%${l}%"`, `href="${pages[l] ? path(l, code) : other}"`);
  }
  html = html.replace("<!--HEAD-->", () => head).replace("<!--PAGE-->", () => content);
  // A country's page is one folder down.
  return code ? absoluteLinks(html, language) : html;
}
