#!/usr/bin/env node
// Builds the holiday pages (DEVELOPMENT.md "Holiday pages"): one per language that has one (HOLIDAY_PAGES in
// holiday-dates.mjs), /pl/ferie-zimowe…, from scripts/holiday.html and json/index.json. Each is about its country's
// school winter holidays and where the snow is for them now, in the countries its people go to ski, with every
// country's holidays week by week (when the slopes are busiest) and a few questions answered. Drawn here, in Node,
// as plain HTML: no script of its own, nothing drawn in the browser.
//
//   node scripts/holidays.mjs <site directory>            from <dir>/json/index.json, in the build (build.mjs)
//   node scripts/holidays.mjs <directory> --sample        from made-up resorts, for npm run check
//
// The dev server (serve.mjs) builds a page as it's asked for, with holidayPageFor. holidayLink() is the link to the
// language's page that the home page (home.mjs) and the country pages (countries.mjs) show while its holidays are near.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { escaped, glued, prefix, translator } from "./countries.mjs";
import { HOLIDAY_PAGES, HOLIDAYS, SEASON } from "./holiday-dates.mjs";
import { hero, withLook } from "./look.mjs";
import { reader, sampleReader } from "./prerender.mjs";
import { countrySlugs, languages, translatePage } from "./translate.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const SITE = "https://liftradar.eu";
const TEMPLATE = "scripts/holiday.html";
// The resorts shown for each country: the open ones with the most km of slopes open.
const SHOWN = 8;
// The time zone the data's times are told in, as on the other pages.
const ZONE = "Europe/Vienna";

const ALL = () => ["en", ...languages().map((l) => l.language)];
const pageUrl = (/** @type {string} */ language) => `${SITE}${prefix(language)}/${HOLIDAY_PAGES[language].slug}`;

// Every holiday page: its language and address (without .html), for the sitemap and the dev server.
export function holidayPaths() {
  return Object.entries(HOLIDAY_PAGES).map(([language, page]) => ({
    language,
    path: `${prefix(language)}/${page.slug}`,
    indexed: page.indexed,
  }));
}

// A day ("2027-01-18") as a Date at its noon, so that formatting it in UTC gives that day anywhere.
const day = (/** @type {string} */ text) => new Date(`${text}T12:00:00Z`);
const isoDay = (/** @type {Date} */ date) => date.toISOString().slice(0, 10);
const addDays = (/** @type {string} */ text, /** @type {number} */ n) =>
  isoDay(new Date(day(text).getTime() + n * 864e5));

// The last day of the language's holidays: until then, the home page and the country pages link to its page.
/** @param {string} language */
const lastDay = (language) =>
  HOLIDAY_PAGES[language].home
    .flatMap((c) => HOLIDAYS[c]?.periods ?? [])
    .map((p) => p.to)
    .sort()
    .at(-1);

/** The next day some of the language's holidays start, after today; null once the last ones have. @param {string} language @param {string} today */
export const nextStart = (language, today) =>
  HOLIDAY_PAGES[language].home
    .flatMap((c) => HOLIDAYS[c]?.periods ?? [])
    .map((p) => p.from)
    .filter((from) => from > today)
    .sort()[0] ?? null;

/**
 * The link to the language's holiday page, from November before its holidays to their last day (today: the data's day,
 * "2026-12-21"), or null: its address and its words, translated (seen collects the strings, as translate.mjs does).
 * @param {string} language @param {string} today @param {Record<string, any>} strings @param {any} [seen]
 */
export function holidayLink(language, today, strings, seen = null) {
  const page = HOLIDAY_PAGES[language];
  // Not before search engines may index it: until then, its text hasn't been read through.
  const last = page?.indexed && lastDay(language);
  if (!last || today < `${SEASON - 1}-11-01` || today > last) return null;
  const t = translator(language, strings, seen);
  return {
    href: `${prefix(language)}/${page.slug}`,
    title: t(page.title ?? "School winter holidays {year}: snow conditions and open slopes", { year: SEASON }),
    text: t("The holidays' dates and the resorts with the most open slopes now, country by country."),
  };
}

/**
 * The page in the language, from the data read by read (reader() of a site or data directory).
 * @param {string} language @param {Record<string, any>} strings @param {(path: string) => any} read
 * @param {{ seen?: any }} [options]
 */
export function holidayPage(language, strings, read, { seen = null } = {}) {
  const page = HOLIDAY_PAGES[language];
  const t = translator(language, strings, seen);
  /** @type {Index} */
  const index = read("json/index.json");
  const resorts = index?.resorts ?? [];
  const updated = index?.generated_at ?? new Date().toISOString();
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: ZONE }).format(new Date(updated));
  // English dates and times as in the UK, whose half term the English page is about.
  const locale = language === "en" ? "en-GB" : language;
  const regionName = new Intl.DisplayNames([locale], { type: "region" });
  const countryName = (/** @type {string} */ code) => regionName.of(code.toUpperCase()) ?? code;
  const dates = new Intl.DateTimeFormat(locale, { day: "numeric", month: "long", timeZone: "UTC" });
  // Italian writes a range's days with two digits ("06–10 febbraio"): days are written without their zero.
  const range = (/** @type {string} */ from, /** @type {string} */ to) =>
    dates.formatRange(day(from), day(to)).replace(/\b0(\d)/g, "$1");
  const when = new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: ZONE,
  }).format(new Date(updated));
  const number = new Intl.NumberFormat(locale);
  const regions = (/** @type {Record<string, string>} */ names) => names[language] ?? names.en;
  const slugs = countrySlugs();
  // style.css has the flags of the countries with resorts and of those whose holidays the pages name.
  const flag = (/** @type {string} */ code) => `<span class="flag" data-country="${code}" aria-hidden="true"></span>`;
  const countryPage = (/** @type {string} */ code) =>
    slugs[code]?.[language] ? `${prefix(language)}/${slugs[code][language]}` : null;

  // The top of each resort, from the ski tiles (ski/v1/elevations.json), when they're there.
  const meta = read("ski/v1/meta.json");
  const elevations = (meta?.elevations && read(`ski/v1/${meta.elevations}`)?.resorts) || {};
  const top = (/** @type {IndexResort} */ r) => elevations[`${r.country}/${r.id}`]?.top?.[2] ?? null;

  const homes = page.home;
  const year = SEASON;
  // A page can name its holidays in its own words (title, heading): English, which has nothing to translate them to.
  const title = t(page.title ?? "School winter holidays {year}: snow conditions and open slopes", { year });

  // Each destination's resorts: how many are open, and the open ones with the most km of slopes open.
  const byCountry = page.destinations.map((code) => {
    const here = resorts.filter((r) => r.country === code);
    const open = here.filter((r) => r.status === "open");
    const ranked = [...open]
      .sort(
        (a, b) =>
          (b.slopes?.open_km ?? -1) - (a.slopes?.open_km ?? -1) ||
          (b.lifts?.open ?? -1) - (a.lifts?.open ?? -1) ||
          (b.snow.mountain_cm ?? -1) - (a.snow.mountain_cm ?? -1),
      )
      .slice(0, SHOWN);
    return { code, here, open, ranked };
  });
  const deepest = byCountry
    .flatMap((c) => c.open)
    .filter((r) => r.snow.mountain_cm !== null)
    .sort((a, b) => (b.snow.mountain_cm ?? 0) - (a.snow.mountain_cm ?? 0))[0];

  // The answer first, as a sentence with the numbers: what search engines and assistants quote.
  const counts = byCountry
    .filter((c) => c.here.length)
    .map((c) => t("{country} {open} of {n}", { country: countryName(c.code), open: c.open.length, n: c.here.length }))
    .join(", ");
  const answer = [
    t("As of {time}, ski resorts open: {counts}.", { time: when, counts }),
    deepest
      ? t("The most snow on the mountain: {resort} ({country}), {cm} cm.", {
          resort: deepest.name,
          country: countryName(deepest.country),
          cm: deepest.snow.mountain_cm,
        })
      : "",
  ]
    .filter(Boolean)
    .join(" ");
  const description = `${title} ${answer}`;

  // The home countries' holidays: a card a period, the one on now (or next) marked, each a link to the trip finder for
  // its dates.
  const finderCountries = page.destinations.join(",");
  const states = { over: t("over"), now: t("on now"), next: t("next") };
  const homePeriods = homes.map((code) => {
    let marked = false;
    const items = HOLIDAYS[code].periods.map((p) => {
      let state = "";
      if (p.to < today) state = "over";
      else if (p.from <= today) state = "now";
      else if (!marked) state = "next";
      if (state === "now" || state === "next") marked = true;
      // The trip finder plans up to 14 days, from today at the earliest.
      const from = p.from < today ? today : p.from;
      const to = p.to < addDays(from, 13) ? p.to : addDays(from, 13);
      const about = [
        `<b class="period-dates">${escaped(glued(range(p.from, p.to)))}</b>`,
        state ? ` <span class="state ${state === "now" ? "current" : state}">${escaped(states[state])}</span>` : "",
        `<span class="period-regions">${escaped(regions(p.regions))}</span>`,
      ].join("");
      return p.to < today
        ? `<li class="over"><div>${about}</div></li>`
        : `<li><a href="finder.html?from=${from}&amp;to=${to}&amp;country=${finderCountries}">${about}<span class="period-find">${escaped(t("Find a resort for these dates"))}&nbsp;→</span></a></li>`;
    });
    return [
      homes.length > 1 ? `<h3>${flag(code)}${escaped(countryName(code))}</h3>` : "",
      `<ul class="periods">${items.join("")}</ul>`,
    ].join("\n");
  });

  // A section a destination: its open resorts with the most km of slopes open.
  const km = (/** @type {number | null | undefined} */ n) =>
    n === null || n === undefined ? "–" : glued(`${number.format(n)} km`);
  // How much of the resort's slopes that is, as a bar.
  const meter = (/** @type {IndexResort} */ r) => {
    const { open_km: open, total_km: total } = r.slopes ?? {};
    if (typeof open !== "number" || !total) return "";
    return `<span class="open-share" aria-hidden="true"><span style="width: ${Math.min(100, Math.round((open / total) * 100))}%"></span></span>`;
  };
  // Asked for here, so that the check counts it even when its made-up resorts are all open.
  const none = t("No resort there is open yet.");
  const sections = byCountry.map(({ code, here, open, ranked }) => {
    const name = countryName(code);
    // Each number with its column's name, which a phone shows beside it in place of the table's heading.
    const labels = [t("Slopes open"), t("Lifts open"), t("Snow on the mountain"), t("Top of the slopes")].map(escaped);
    const rows = ranked.map((r) =>
      [
        "<tr>",
        `<th scope="row"><a href="resort/${r.country}/${r.id}">${escaped(r.name)}</a>${r.region ? `<span class="meta">${escaped(r.region)}</span>` : ""}</th>`,
        `<td data-label="${labels[0]}">${km(r.slopes?.open_km)}${meter(r)}</td>`,
        `<td data-label="${labels[1]}">${r.lifts ? `${r.lifts.open}/${r.lifts.total}` : "–"}</td>`,
        `<td data-label="${labels[2]}">${r.snow.mountain_cm === null ? "–" : glued(`${r.snow.mountain_cm} cm`)}</td>`,
        `<td data-label="${labels[3]}">${top(r) === null ? "–" : glued(`${number.format(top(r))} m`)}</td>`,
        "</tr>",
      ].join(""),
    );
    const all = countryPage(code);
    return [
      `<section class="card destination" id="${code}" aria-labelledby="${code}-title">`,
      `<h2 id="${code}-title">${flag(code)}${escaped(t("{country}: where the snow is now", { country: name }))}</h2>`,
      `<p class="meta">${escaped(t("Resorts open: {open} of {n}", { open: open.length, n: here.length }))}</p>`,
      ranked.length
        ? [
            '<div class="table-wrap"><table class="resorts">',
            `<thead><tr><th scope="col">${escaped(t("Resort"))}</th>${labels.map((l) => `<th scope="col">${l}</th>`).join("")}</tr></thead>`,
            `<tbody>${rows.join("")}</tbody>`,
            "</table></div>",
          ].join("")
        : `<p>${escaped(none)}</p>`,
      all ? `<a class="more" href="${all}">${escaped(t("All ski resorts: {country}", { country: name }))} →</a>` : "",
      "</section>",
    ].join("\n");
  });

  // Every country's holidays, a week a row (Monday to Sunday): when the slopes are busiest.
  const periods = Object.entries(HOLIDAYS).flatMap(([code, h]) => h.periods.map((p) => ({ code, ...p })));
  const first = periods.map((p) => p.from).sort()[0];
  const last =
    periods
      .map((p) => p.to)
      .sort()
      .at(-1) ?? first;
  let monday = addDays(first, -((day(first).getUTCDay() + 6) % 7));
  const weeks = [];
  const mondays = [];
  while (monday <= last) {
    const sunday = addDays(monday, 6);
    const off = periods.filter((p) => p.from <= sunday && p.to >= monday);
    const items = off.map(
      (p) =>
        `<li${homes.includes(p.code) ? ' class="home"' : ""}>${flag(p.code)}<b>${escaped(countryName(p.code))}</b>: ${escaped(regions(p.regions))}</li>`,
    );
    weeks.push(
      `<tr${today >= monday && today <= sunday ? ' class="this-week"' : ""}><th scope="row">${escaped(glued(range(monday, sunday)))}</th><td><ul>${items.join("")}</ul></td></tr>`,
    );
    mondays.push(monday);
    monday = addDays(monday, 7);
  }
  // The same as a calendar: a country a row, the page's own first, a week a column, coloured when its schools, or
  // some of them, are off.
  const monthDay = new Intl.DateTimeFormat(locale, { day: "numeric", month: "numeric", timeZone: "UTC" });
  const isThisWeek = (/** @type {string} */ from) => today >= from && today <= addDays(from, 6);
  const calendar = [
    '<div class="table-wrap"><table class="school-weeks">',
    `<thead><tr><th scope="col">${escaped(t("Country"))}</th>${mondays.map((m) => `<th scope="col"${isThisWeek(m) ? ' class="this-week"' : ""}>${escaped(monthDay.format(day(m)))}</th>`).join("")}</tr></thead>`,
    "<tbody>",
    ...Object.entries(HOLIDAYS)
      .map(([code, h]) => ({ code, name: countryName(code), home: homes.includes(code), h }))
      .sort((a, b) => Number(b.home) - Number(a.home) || a.name.localeCompare(b.name, language))
      .map(({ code, name, home, h }) => {
        const cells = mondays.map((m) => {
          const off = h.periods.filter((p) => p.from <= addDays(m, 6) && p.to >= m);
          const names = off.map((p) => regions(p.regions)).join("; ");
          return off.length
            ? `<td class="off" title="${escaped(names)}"><span class="sr-only">${escaped(names)}</span></td>`
            : "<td></td>";
        });
        return `<tr${home ? ' class="home"' : ""}><th scope="row">${flag(code)}${escaped(name)}</th>${cells.join("")}</tr>`;
      }),
    "</tbody></table></div>",
  ].join("");
  const partial = Object.entries(HOLIDAYS)
    .filter(([, h]) => h.partial)
    .map(([code]) => countryName(code));

  const faq = [
    [
      t("Will there be snow during the holidays?"),
      t(
        "No one can tell weeks ahead. This page shows what the resorts report today, and each resort's page has the weather for the next 14 days. Higher-altitude resorts keep their snow longer: in late February, look at the top of the slopes.",
      ),
    ],
    [
      t("Where do these numbers come from?"),
      t(
        "From the resorts' own reports, read three times a day, at about 8:20, 9:40 and 13:40 CET. LiftRadar isn't an official source: check the resort's website before you go.",
      ),
    ],
    [
      t("Which slopes are open today?"),
      t("Every resort open today, with its lifts and slopes, is in the table of all resorts."),
    ],
  ];

  const content = [
    hero(
      '<header class="resort-head">',
      `<h1>${escaped(title)}</h1>`,
      `<p class="intro">${escaped(glued(answer))}</p>`,
      "</header>",
      '<section id="dates" aria-labelledby="dates-title">',
      `<h2 id="dates-title">${escaped(
        page.heading
          ? t(page.heading, { year })
          : homes.length === 1
            ? t("School winter holidays {year} in {country}", { year, country: countryName(homes[0]) })
            : t("School winter holidays {year}", { year }),
      )}</h2>`,
      ...homePeriods,
      "</section>",
    ),
    '<div class="stack">',
    '<section class="card crowds" id="crowds" aria-labelledby="crowds-title">',
    `<h2 id="crowds-title">${escaped(t("When the slopes are busiest: school holidays across Europe"))}</h2>`,
    `<p class="meta">${escaped(t("Week by week, whose schools are off. The Alps are busiest when several countries' holidays meet."))}</p>`,
    calendar,
    `<details><summary>${escaped(t("Week by week, with the regions"))}</summary>`,
    `<div class="table-wrap"><table class="stacked"><thead><tr><th scope="col">${escaped(t("Week"))}</th><th scope="col">${escaped(t("Holidays"))}</th></tr></thead><tbody>${weeks.join("")}</tbody></table></div></details>`,
    partial.length
      ? `<p class="meta">${escaped(t("{countries}: only some regions; the others have other dates or no break then.", { countries: partial.join(", ") }))}</p>`
      : "",
    "</section>",
    ...sections,
    '<section class="card faq" id="faq" aria-labelledby="faq-title">',
    `<h2 id="faq-title">${escaped(t("Questions"))}</h2>`,
    ...faq.map(([q, a]) => `<h3>${escaped(q)}</h3>\n<p>${escaped(a)}</p>`),
    `<p><a href="resorts.html?status=open">${escaped(t("All open resorts"))} →</a> · <a href="about.html">${escaped(t("About the data"))} →</a></p>`,
    "</section>",
    "</div>",
  ].join("\n");

  // Where the page is, for search engines: the site, then the page; and the page itself, with when its data is from.
  const url = pageUrl(language);
  const ld = [
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "LiftRadar", item: `${SITE}${prefix(language)}/` },
        { "@type": "ListItem", position: 2, name: title, item: url },
      ],
    },
    {
      "@context": "https://schema.org",
      "@type": "WebPage",
      name: title,
      description: answer,
      url,
      inLanguage: language,
      dateModified: updated,
    },
  ];
  // The pages search engines may index, for each other's alternates: a page kept from them has none.
  const others = page.indexed ? Object.keys(HOLIDAY_PAGES).filter((l) => HOLIDAY_PAGES[l].indexed) : [];
  const head = [
    ...(page.indexed ? [] : ['<meta name="robots" content="noindex">']),
    `<title>${escaped(`${title} – LiftRadar`)}</title>`,
    `<meta name="description" content="${escaped(description)}">`,
    `<meta property="og:title" content="${escaped(title)}">`,
    `<meta property="og:description" content="${escaped(answer)}">`,
    `<meta property="og:url" content="${url}">`,
    `<link rel="canonical" href="${url}">`,
    // Each language's page is about its own country's holidays, but answers the same question.
    ...others.map((l) => `<link rel="alternate" hreflang="${l}" href="${pageUrl(l)}">`),
    ...(page.indexed && HOLIDAY_PAGES.en?.indexed
      ? [`<link rel="alternate" hreflang="x-default" href="${pageUrl("en")}">`]
      : []),
    ...ld.map(
      (value) => `<script type="application/ld+json">${JSON.stringify(value).replaceAll("<", "\\u003c")}</script>`,
    ),
  ].join("\n");

  let html = withLook(holidayTemplate(language, strings, seen), "snow");
  // The language menu: each language's holiday page, or its home page where it has none.
  for (const l of ALL()) {
    html = html.replace(
      `href="%${l}%"`,
      `href="${HOLIDAY_PAGES[l] ? `${prefix(l)}/${HOLIDAY_PAGES[l].slug}` : `${prefix(l)}/`}"`,
    );
  }
  return html.replace("<!--HEAD-->", () => head).replace("<!--PAGE-->", () => content);
}

// The template in the language (evenings.mjs draws its pages in it too).
export function holidayTemplate(language, strings, seen = null) {
  const html = readFileSync(join(root, TEMPLATE), "utf8").replace(/^<!--[^\n]*-->\n/, "");
  return language === "en" ? html : translatePage(TEMPLATE, language, strings, seen ?? undefined, html);
}

// The page at an address (/pl/ferie-zimowe, with or without .html) from the data in dir, or null.
/** @param {string} path @param {string} dir */
export function holidayPageFor(path, dir) {
  const found = holidayPaths().find((p) => p.path === path.replace(/\.html$/, ""));
  if (!found) return null;
  const strings = languages().find((l) => l.language === found.language)?.strings ?? {};
  return holidayPage(found.language, strings, reader(dir));
}

// Every page, for the build or the check (from made-up resorts); seen collects the strings used, by language, as
// translate.mjs does.
/** @param {string | null} out @param {string | null} dir */
export function writeHolidayPages(out, dir, { sample: made = false, seen = {} } = {}) {
  const read = made ? sampleReader(Object.keys(countrySlugs())) : reader(/** @type {string} */ (dir));
  let written = 0;
  for (const { language, strings } of [{ language: "en", strings: {} }, ...languages()]) {
    if (!HOLIDAY_PAGES[language]) continue;
    const html = holidayPage(language, strings, read, { seen: seen[language] });
    if (!out) continue;
    // The check validates pages one folder down: English goes in en/.
    const base = language === "en" ? (made ? join(out, "en") : out) : join(out, language);
    mkdirSync(base, { recursive: true });
    writeFileSync(join(base, `${HOLIDAY_PAGES[language].slug}.html`), html);
    written++;
  }
  return written;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const out = process.argv[2];
  if (!out) {
    console.error("Usage: holidays.mjs <site directory> [--sample]");
    process.exit(2);
  }
  console.log(`Holiday pages: ${writeHolidayPages(out, out, { sample: process.argv[3] === "--sample" })}`);
}
