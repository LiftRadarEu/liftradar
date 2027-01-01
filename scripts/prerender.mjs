// Draws a page by its own scripts at build time (DEVELOPMENT.md "Resort pages"): the resort, area and country pages
// (resorts.mjs, areas.mjs, countries.mjs). The page's scripts run once per language in Node, on a DOM of its HTML
// (linkedom), and what they fetch is read from the data's files; each page is then drawn by the script's prerender(),
// which returns the page's content as HTML. The map and the charts aren't drawn here: the browser draws them.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createContext, runInContext } from "node:vm";
import { parseHTML } from "linkedom";
import { bundled } from "./bundle.mjs";
import { CHANGES_DIR, changesFile } from "./changes.mjs";

export const SITE = "https://liftradar.eu";
// Where the resort images are served (imagePath()): a Worker of their own (images/wrangler.jsonc), as the site may hold
// only 20,000 files (DEVELOPMENT.md "Social preview").
export const IMAGES = "https://img.liftradar.eu";

/** @typedef {(path: string, ...args: any[]) => Promise<any>} Draw */

// The page's module (its <script type="module">), with everything it imports, as one script (bundle.mjs); not lang.js
// (which sends visitors to their language) nor what comes from a CDN (MapLibre: there's no map at build time).
const pageScript = (/** @type {string} */ html) => {
  const entry = html.match(/<script type="module" src="\/assets\/([a-z0-9-]+\.js)"/)?.[1];
  if (!entry) throw new Error('The page has no <script type="module"> of its own');
  return { entry, code: bundled({ entry, name: "page" }) };
};

/**
 * Draws pages from html (the page, translated): its scripts, run once on a DOM of it, each page then drawn by the
 * script's prerender(...args) at its address path ("/resort/at/soelden"). read(path) gives a data file
 * ("json/index.json") as parsed JSON, or null when there's none, for what the scripts fetch.
 * @param {string} html @param {(path: string) => any} read @returns {Draw}
 */
export function drawer(html, read) {
  const { document } = parseHTML(html);
  // Nothing is clicked here: listeners would only pile up, page after page (closeOnOutside's on the document).
  let target = Object.getPrototypeOf(document);
  while (target && !Object.hasOwn(target, "addEventListener")) target = Object.getPrototypeOf(target);
  if (target) target.addEventListener = () => {};
  const strings = html.match(/<script>window\.STRINGS = (.*);<\/script>/)?.[1];
  // Nothing kept in this browser: no favourites, no list filters to go back to.
  const storage = { getItem: () => null, setItem() {}, removeItem() {} };
  const context = createContext({
    document,
    console,
    URL,
    URLSearchParams,
    setTimeout,
    clearTimeout,
    navigator: { languages: [document.documentElement.getAttribute("lang")], userAgent: "", maxTouchPoints: 0 },
    localStorage: storage,
    sessionStorage: storage,
    matchMedia: () => ({ matches: false }),
    // Nothing happens here after the page is drawn: no clicks, no other tabs.
    addEventListener() {},
    location: new URL(`${SITE}/`),
    PRERENDER: true,
    STRINGS: strings ? JSON.parse(strings) : {},
    fetch: async (/** @type {string} */ url) => {
      const value = read(new URL(url, SITE).pathname.slice(1));
      return { ok: value !== null, status: value === null ? 404 : 200, json: async () => value };
    },
  });
  context.window = context;
  const { entry, code } = pageScript(html);
  runInContext(code, context, { filename: entry });
  return async (path, ...args) => {
    context.location = new URL(`${SITE}${path}`);
    return context.page.prerender(...args);
  };
}

// Shared by every page: read once, not per page.
const SHARED = new Set(["json/index.json", "json/groups.json", "ski/v1/meta.json"]);

// The data's files under dir as read(path) for drawer(): those every page reads (the index, the groups) parsed once.
/** @param {string} dir */
export function reader(dir) {
  /** @type {Map<string, any>} */
  const shared = new Map();
  return (/** @type {string} */ path) => {
    if (shared.has(path)) return shared.get(path);
    let value = null;
    try {
      value = JSON.parse(readFileSync(join(dir, path), "utf8"));
    } catch {
      // The data repo has no day files: the build writes them (changes.mjs), the dev server makes them.
      if (path.startsWith(`${CHANGES_DIR}/`)) {
        const text = changesFile(path.slice(CHANGES_DIR.length + 1), dir);
        value = text === null ? null : JSON.parse(text);
      }
    }
    if (SHARED.has(path) || path.startsWith("ski/v1/elevations")) shared.set(path, value);
    return value;
  };
}

// A page whose scripts throw is left out with a warning rather than stopping the build, and the deploy of the data
// with it (DEVELOPMENT.md "Resort pages"): an unusual report shouldn't keep json/ from going out. Many failing at
// once is a bug in the scripts, not in a report: that stops the build. Returns the page's HTML, or null.
/** @param {string} what @param {() => Promise<string | null>} draw @param {{ failed: number }} count */
export async function tolerant(what, draw, count) {
  try {
    return await draw();
  } catch (error) {
    count.failed++;
    console.warn(`No page for ${what}: ${error instanceof Error ? (error.stack ?? error.message) : error}`);
    return null;
  }
}

// The share of pages that may fail (tolerant()) before the build stops.
const MAX_FAILED = 0.05;
/** @param {string} kind @param {number} failed @param {number} total */
export function checkFailed(kind, failed, total) {
  if (failed > Math.max(1, total * MAX_FAILED)) {
    throw new Error(`${failed} of ${total} ${kind} pages failed: a bug in their scripts, not in a report`);
  }
}

// A resort's preview image (og.mjs), for its pages' og:image in the language, at IMAGES and in the build's images
// folder: /og/ for English and /<language>/og/ for the others (/og/pl/ is Poland's).
/** @param {{ country: string, id: string }} r @param {string} language */
export const imagePath = (r, language = "en") =>
  `${language === "en" ? "" : `/${language}`}/og/${r.country}/${r.id}.png`;

// A page served one folder or more down (/resort/at/soelden, /area/…, /changes/<day>) with its links as from the
// language's folder, absolute: its <base> says so to browsers, but some crawlers (Bing's) read href="map" there as
// /resort/at/map. Links with a scheme, from the root or to a fragment are left as they are.
/** @param {string} html @param {string} language */
export const absoluteLinks = (html, language) =>
  html.replace(
    /(\shref=")(?![a-z][a-z0-9+.-]*:|\/|#|")(?:\.\/)?([^"]*)"/g,
    (_, start, link) => `${start}${language === "en" ? "" : `/${language}`}/${link}"`,
  );

// Data for <script type="application/json">: no "</script>" inside.
export const embedded = (value) => JSON.stringify(value).replaceAll("<", "\\u003c");

// Made-up resorts, for npm run check: the pages' HTML and their strings, without the data.
export const sampleResort = (id, name, open, country = "at") => ({
  $schema: "https://liftradar.eu/schema/resort.schema.json",
  id,
  country,
  name,
  region: open ? "Region" : null,
  location: open ? { lat: 47, lon: 11 } : { lat: 47.1, lon: 11.1 },
  website: open ? "https://example.com" : null,
  linked_area: open ? "sample-area" : null,
  ski_region: open ? null : "sample-area",
  status: open ? "open" : "closed",
  fetched_at: "2026-11-29T08:40:00+01:00",
  status_from: null,
  snow: { mountain_cm: open ? 80 : null, valley_cm: null, fresh_cm: open ? 5 : null, stations: [] },
  lifts: { open: open ? 10 : 0, total: 20 },
  slopes: { open: open ? 10 : 0, total: 30, open_km: open ? 40 : null, total_km: 90 },
  lifts_by_type: { chairlift: { open: open ? 4 : 0, total: 8 } },
  slopes_by_difficulty: { easy: { open: open ? 3 : 0, total: 10, open_km: null, total_km: null } },
  avalanche: null,
  hours: open
    ? {
        sessions: [
          { kind: "day", days: null, from: "09:00", to: "16:00", starts: null, ends: null, varies: false },
          {
            kind: "evening",
            days: ["wed", "sun"],
            from: "18:00",
            to: "21:00",
            starts: null,
            ends: null,
            varies: false,
          },
        ],
        special_days: [],
        checked: "2026-11-29",
      }
    : null,
  snow_parks: [
    { name: "Sample park", kind: "park", status: open ? "open" : "closed" },
    { name: "Sample slope", kind: "fun_slope", status: "unknown" },
    { name: "Sample cross", kind: "cross", status: "closed" },
  ],
  sled_runs: open
    ? [
        {
          name: "Sample run",
          status: "open",
          length_m: 3200,
          lit: true,
          sessions: [
            { kind: "day", days: null, from: "09:00", to: "16:00", starts: null, ends: null, varies: false },
            { kind: "evening", days: ["fri"], from: "18:00", to: null, starts: null, ends: null, varies: true },
          ],
          checked: "2026-11-29",
        },
        { name: "Other run", status: "closed", length_m: 800, lit: null, sessions: null, checked: null },
      ]
    : null,
  night_skiing: open ? { slopes: ["1 Sample slope"], lifts: [], checked: "2026-11-29" } : null,
  source_details: { conditions: [{ url: "https://example.com/", attribution_required: null }], resort_info: [] },
});

// The data's files for the made-up resorts: an open and a closed one in each of the countries (Austria alone by
// default), in one group, with the ski tiles' elevations, as read(path).
/** @param {string[]} countries */
export function sampleReader(countries = ["at"]) {
  const resorts = countries.flatMap((c) => [
    sampleResort("sample", "Sample", true, c),
    sampleResort("other", "Other", false, c),
  ]);
  /** @type {Record<string, any>} */
  const files = {
    "json/index.json": { generated_at: "2026-11-29T08:40:00+01:00", resorts },
    "json/groups.json": {
      groups: {
        "sample-area": {
          name: "Sample area",
          kind: "linked",
          website: "https://example.com",
          members: ["at/sample", "at/other"],
        },
        "sample-pass": { name: "Sample pass", kind: "region", website: null, members: ["at/sample"] },
      },
    },
    "ski/v1/meta.json": { build: "1", elevations: "elevations.json" },
    "ski/v1/elevations.json": {
      resorts: {
        ...Object.fromEntries(
          resorts.map((r) => [`${r.country}/${r.id}`, { bottom: [11, 47, 1000], top: [11, 47, 2100] }]),
        ),
        // The tiles' file also has entries of another shape, which the readers skip.
        "at/sample/lift": { items: [] },
      },
    },
    ...Object.fromEntries(resorts.map((r) => [`json/${r.country}/${r.id}.json`, r])),
  };
  return (/** @type {string} */ path) => files[path] ?? null;
}
