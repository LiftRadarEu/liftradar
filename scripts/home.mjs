#!/usr/bin/env node
// Draws the home page (index.html, "/", DEVELOPMENT.md "Home page") in each language at build time, with home.js as in
// a browser (prerender.mjs): what's the same for everyone (the day's news, the countries, the sparklines, the update
// time) is then in the HTML, for search engines and a page that shows at once. The browser adds only what's the
// visitor's own (the favourites) and what needs the whole index (the search's results, the small map).
//
//   node scripts/home.mjs <site directory>     draws <dir>/index.html and <dir>/<language>/index.html, translated already
//                                              (the build, build.mjs, after translate.mjs and changes.mjs), from
//                                              <dir>/json/ and <dir>/experimental/changes/
//
// The dev server (serve.mjs) draws the page as it's asked for, with homePage. A page that fails to draw goes out as it
// is, drawn in the browser.

import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { builtPage } from "./changes.mjs";
import { dataDay, escaped } from "./countries.mjs";
import { holidayLink } from "./holidays.mjs";
import { drawer, reader } from "./prerender.mjs";
import { languages } from "./translate.mjs";

/**
 * The page drawn from html (index.html in the language), with the data read by read (reader() of a site or data
 * directory); null when it couldn't be drawn.
 * @param {string} html @param {string} language @param {(path: string) => any} read @returns {Promise<string | null>}
 */
export async function homePage(html, language, read) {
  const draw = drawer(html, read);
  const result = await draw(`${language === "en" ? "" : `/${language}`}/`);
  if (!result) return null;
  // The data's update time in the Dataset's JSON-LD, for search engines and AI assistants that weigh how fresh it is.
  const updated = read("json/index.json")?.generated_at;
  const dated = updated
    ? html.replace('"@type": "Dataset", ', `"@type": "Dataset", "dateModified": ${JSON.stringify(updated)}, `)
    : html;
  return withHolidays(builtPage(dated, result), language, read("json/index.json"));
}

// The language's holiday page (holidays.mjs) beside the trip finder's link, while its holidays are near.
/** @param {string} html @param {string} language @param {any} index */
function withHolidays(html, language, index) {
  const strings = languages().find((l) => l.language === language)?.strings ?? {};
  const link = holidayLink(language, dataDay(index), strings);
  if (!link) return html;
  const icon =
    '<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>';
  const card = [
    `<a class="trip-finder holidays-link" href="${link.href}">`,
    `<span class="icon">${icon}</span>`,
    `<span class="text"><b>${escaped(link.title)}</b><span class="muted">${escaped(link.text)}</span></span>`,
    '<span class="go">→</span>',
    "</a>",
  ].join("");
  return html.replace(
    /(<a class="trip-finder" href="[^"]*">[\s\S]*?<\/a>)/,
    `<div class="trip-links">\n  $1\n  ${card}\n  </div>`,
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const out = process.argv[2];
  if (!out || !existsSync(join(out, "index.html"))) {
    console.error("Usage: home.mjs <site directory with json/ and the translated index.html>");
    process.exit(2);
  }
  const languages = [
    "en",
    ...readdirSync(out).filter((f) => /^[a-z]{2}$/.test(f) && existsSync(join(out, f, "index.html"))),
  ];
  const read = reader(out);
  const failed = [];
  for (const language of languages) {
    const file = join(language === "en" ? out : join(out, language), "index.html");
    try {
      const page = await homePage(readFileSync(file, "utf8"), language, read);
      if (page) writeFileSync(file, page);
      else failed.push(language);
    } catch (error) {
      failed.push(language);
      console.warn(`home: ${language} not drawn: ${error instanceof Error ? (error.stack ?? error.message) : error}`);
    }
  }
  // Every language failing is a bug in home.js, not in the data: stop, as the other pages do.
  if (failed.length === languages.length) throw new Error("home: no language drawn");
  console.log(`Home page: drawn in ${languages.length - failed.length} of ${languages.length} languages`);
}
