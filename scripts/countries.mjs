#!/usr/bin/env node
// Builds each country's page from scripts/country.html, at its own address in each language (DEVELOPMENT.md "Country pages"):
// /austria, /de/oesterreich, /fr/autriche… (web/assets/countries.js). Each page comes with its title, description,
// language alternates and what search engines read without running scripts (the country's resorts, region by
// region), from json/index.json; web/assets/country.js then draws the page from the data.
//
//   node scripts/countries.mjs <site directory>            from <dir>/json/index.json, in the build (build.mjs)
//   node scripts/countries.mjs <directory> --sample        from made-up resorts, for npm run check (English in en/)
//
// The dev server (serve.mjs) builds a page as it's asked for, with countryPageFor.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { eveningLink, readNights } from "./evenings.mjs";
import { HOLIDAY_PAGES } from "./holiday-dates.mjs";
import { holidayLink } from "./holidays.mjs";
import { drawer, reader, sampleReader } from "./prerender.mjs";
import { readSleds, sledLink } from "./sledging.mjs";
import { countrySlugs, languages, translatePage } from "./translate.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const SITE = "https://liftradar.eu";
const TEMPLATE = "scripts/country.html";

export const escaped = (text) =>
  String(text).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
// A number kept on the line of what follows it ("293 km"), as country.js does.
export const glued = (text) => String(text).replace(/(\d) /g, "$1\u00a0");
export const prefix = (language) => (language === "en" ? "" : `/${language}`);

// English texts written for many, for a count of 1 (as ENGLISH_ONE in web/assets/i18n.js).
/** @type {Record<string, string>} */
const ENGLISH_ONE = {
  "Who has it tonight and on the next evenings: {n} resorts, with their days and hours.":
    "Who has it tonight and on the next evenings: {n} resort, with its days and hours.",
  "Of the next {days} evenings, {date}: {n} resorts.": "Of the next {days} evenings, {date}: {n} resort.",
  "Which are open, which are for the evening and the longest ones: {n} runs.":
    "Whether it's open, its evening hours and its length: {n} run.",
  "{country}, {date}: {n} toboggan runs at ski resorts. Reported open today: {open}.":
    "{country}, {date}: {n} toboggan run at a ski resort. Reported open today: {open}.",
  "{date}: {n} toboggan runs at ski resorts in Europe. Reported open today: {open}.":
    "{date}: {n} toboggan run at a ski resort in Europe. Reported open today: {open}.",
  "{n} runs, {open} open today": "{n} run, {open} open today",
  "{n} resorts tonight": "{n} resort tonight",
};

// As t() in web/assets/i18n.js: the translation, its plural form chosen by {n}, with its {names} filled in.
export function translator(language, strings, seen) {
  return (text, values = {}) => {
    seen?.used.add(text);
    if (language !== "en" && !(text in strings)) seen?.missing.add(text);
    const one = language === "en" && values.n === 1 ? ENGLISH_ONE[text] : null;
    const found = (language === "en" ? one : strings[text]) ?? text.split("|")[0];
    const chosen =
      typeof found === "string" ? found : (found[new Intl.PluralRules(language).select(values.n)] ?? found.other);
    return chosen.replace(/\{(\w+)\}/g, (_, name) => values[name]);
  };
}

// Every country page: its country, language and address (without .html), for the sitemap and the dev server.
export function countryPaths() {
  const all = ["en", ...languages().map((l) => l.language)];
  return Object.entries(countrySlugs()).flatMap(([code, slugs]) =>
    all.map((language) => ({ code, language, path: `${prefix(language)}/${slugs[language]}` })),
  );
}

/**
 * The page in the language for the country's resorts (those of the index in it), drawn by draw (a drawer() of the
 * template in the language, prerender.mjs); codes: the countries with a page, for the list of the others; today: the
 * data's day, for the link to the language's holiday page while its holidays are near (holidays.mjs); nights: how many
 * of its resorts have night skiing, sleds: how many toboggan runs they have, for the links to their pages (evenings.mjs, sledging.mjs).
 * @param {string} code @param {string} language @param {Record<string, any>} strings @param {any[]} resorts
 * @param {{ draw: import("./prerender.mjs").Draw, seen?: any, codes?: string[], today?: string, nights?: number, sleds?: number }} options
 */
export async function countryPage(
  code,
  language,
  strings,
  resorts,
  { draw, seen = null, codes = [], today = "", nights = 0, sleds = 0 },
) {
  const t = translator(language, strings, seen);
  const allSlugs = countrySlugs();
  const slugs = allSlugs[code];
  const all = ["en", ...languages().map((l) => l.language)];
  const url = (l) => `${SITE}${prefix(l)}/${slugs[l]}`;
  const names = new Intl.DisplayNames([language], { type: "region" });
  const country = names.of(code.toUpperCase());
  const open = resorts.filter((r) => r.status === "open").length;
  // Without the site's name where a long country name ("Bosnien und Herzegowina") would take it over 70 characters.
  const heading = t("{country}: ski resorts, open lifts and snow", { country });
  const title = `${heading} – LiftRadar`.length > 70 ? heading : `${heading} – LiftRadar`;
  // The same sentence as under the page's heading (country.js).
  const intro = t(
    "{country}: {n} ski resorts, {open} of them open today. Open lifts and slopes, the records and every resort, region by region, updated three times a day.",
    { country, n: resorts.length, open },
  );
  // Where the page is, for search results: the site, then the country.
  const breadcrumbs = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "LiftRadar", item: `${SITE}${prefix(language)}/` },
      { "@type": "ListItem", position: 2, name: country, item: url(language) },
    ],
  };
  const head = [
    `<title>${escaped(title)}</title>`,
    `<meta name="description" content="${escaped(intro)}">`,
    `<meta property="og:title" content="${escaped(title)}">`,
    `<meta property="og:description" content="${escaped(intro)}">`,
    `<meta property="og:url" content="${url(language)}">`,
    `<link rel="canonical" href="${url(language)}">`,
    // Before lang.js, which sends a visitor to their language's version by them.
    ...all.map((l) => `<link rel="alternate" hreflang="${l}" href="${url(l)}">`),
    `<link rel="alternate" hreflang="x-default" href="${url("en")}">`,
    // The country's changes day by day (changes.mjs), in English.
    `<link rel="alternate" type="application/atom+xml" title="${escaped(`LiftRadar: ${new Intl.DisplayNames(["en"], { type: "region" }).of(code.toUpperCase())}, day by day`)}" href="/changes/${code}.xml">`,
    `<script type="application/ld+json">${JSON.stringify(breadcrumbs).replaceAll("<", "\\u003c")}</script>`,
  ].join("\n");

  // The page as country.js draws it, but for the map and the charts, which it draws in the browser.
  const content = await draw(`${prefix(language)}/${slugs[language]}`, code);
  if (content === null) return null;

  // The other countries' pages, under the page: a flag and the name each, in this language.
  const others = codes
    .filter((c) => c !== code && allSlugs[c])
    .map((c) => ({ c, name: names.of(c.toUpperCase()) }))
    .sort((a, b) => a.name.localeCompare(b.name, language));
  const countries = others.length
    ? [
        `<nav class="countries" aria-label="${escaped(t("Countries"))}">`,
        `    <h2>${escaped(t("Ski resorts by country"))}</h2>`,
        "    <ul>",
        ...others.map(
          ({ c, name }) =>
            `      <li><a class="country" href="${prefix(language)}/${allSlugs[c][language]}"><span class="flag" data-country="${c}" aria-hidden="true"></span>${escaped(name)}</a></li>`,
        ),
        "    </ul>",
        "  </nav>",
      ].join("\n")
    : "";

  // The language's holiday page, on the pages of the countries it shows, while its holidays are near.
  const link = HOLIDAY_PAGES[language]?.destinations.includes(code) && holidayLink(language, today, strings, seen);
  // And the country's night skiing and toboggan run pages.
  const links = [
    link,
    eveningLink(language, code, strings, nights, seen),
    sledLink(language, code, strings, sleds, seen),
  ]
    .filter((l) => l)
    .map(
      (l) =>
        `<a class="holiday-link" href="${l.href}"><span><b>${escaped(l.title)}</b> <span class="muted">${escaped(l.text)}</span></span> <span class="go">→</span></a>\n  `,
    )
    .join("");

  let html = template(language, strings, seen);
  // The language menu after the translation, which would send its English link to this language's page.
  for (const l of all) html = html.replace(`href="%${l}%"`, `href="${prefix(l)}/${slugs[l]}"`);
  return html
    .replaceAll("%CODE%", code)
    .replace("<main ", "<main data-built ")
    .replace("<!--HEAD-->", head)
    .replace("<!--PAGE-->", content)
    .replace("<!--COUNTRIES-->", links + countries);
}

// The data's day ("2026-12-21"), in the time zone the pages tell its times in.
/** @param {any} index */
export const dataDay = (index) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Vienna" }).format(new Date(index?.generated_at ?? Date.now()));

// The template in the language, as the drawer and the pages start from it.
function template(language, strings, seen = null) {
  const html = readFileSync(join(root, TEMPLATE), "utf8").replace(/^<!--[^\n]*-->\n/, "");
  return language === "en" ? html : translatePage(TEMPLATE, language, strings, seen ?? undefined, html);
}

// The page at an address (/austria, /de/oesterreich, with or without .html) from the data in dir, or null.
/** @param {string} path @param {string} dir */
export async function countryPageFor(path, dir) {
  const found = countryPaths().find((p) => p.path === path.replace(/\.html$/, ""));
  if (!found) return null;
  const read = reader(dir);
  const index = read("json/index.json");
  const resorts = (index?.resorts ?? []).filter((r) => r.country === found.code);
  if (!resorts.length) return null;
  const strings = languages().find((l) => l.language === found.language)?.strings ?? {};
  const codes = [...new Set(index.resorts.map((r) => r.country))];
  const draw = drawer(template(found.language, strings), read);
  return countryPage(found.code, found.language, strings, resorts, {
    draw,
    codes,
    today: dataDay(index),
    nights: readNights(read).nights.filter((x) => x.r.country === found.code).length,
    sleds: readSleds(read).sleds.filter((x) => x.r.country === found.code).length,
  });
}

// Every page, for the build or the check (from made-up resorts in every country); seen collects the strings used, by
// language, as translate.mjs does.
/** @param {string | null} out @param {string | null} dir */
export async function writeCountryPages(out, dir, { sample: made = false, seen = {} } = {}) {
  const codes = Object.keys(countrySlugs());
  const read = made ? sampleReader(codes) : reader(/** @type {string} */ (dir));
  const index = read("json/index.json");
  const shown = [...new Set((index?.resorts ?? []).map((r) => r.country))];
  for (const code of shown.filter((c) => !codes.includes(c))) {
    console.warn(`No page for ${code}: add its addresses to web/assets/countries.js`);
  }
  const { nights } = readNights(read);
  const { sleds } = readSleds(read);
  let written = 0;
  for (const { language, strings } of [{ language: "en", strings: {} }, ...languages()]) {
    const draw = drawer(template(language, strings, seen[language]), read);
    for (const code of codes) {
      const resorts = (index?.resorts ?? []).filter((r) => r.country === code);
      if (!resorts.length) continue;
      const html = await countryPage(code, language, strings, resorts, {
        draw,
        seen: seen[language],
        codes: shown,
        today: dataDay(index),
        nights: nights.filter((x) => x.r.country === code).length,
        sleds: sleds.filter((x) => x.r.country === code).length,
      });
      if (!out || html === null) continue;
      // The check validates pages one folder down: English goes in en/.
      const base = language === "en" ? (made ? join(out, "en") : out) : join(out, language);
      mkdirSync(base, { recursive: true });
      writeFileSync(join(base, `${countrySlugs()[code][language]}.html`), html);
      written++;
    }
  }
  return written;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const out = process.argv[2];
  const made = process.argv[3] === "--sample";
  if (!out) {
    console.error("Usage: countries.mjs <site directory> [--sample]");
    process.exit(2);
  }
  console.log(`Country pages: ${await writeCountryPages(out, out, { sample: made })}`);
}
