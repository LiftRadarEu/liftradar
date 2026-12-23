#!/usr/bin/env node
// Finds each resort's Wikidata item, and its Wikipedia articles in the site's languages, for the resort pages'
// JSON-LD (sameAs, scripts/resorts.mjs; DEVELOPMENT.md "AI assistants"), and writes them to wikidata.json. Run by hand
// now and then (new resorts, new Wikidata items), and the result reviewed and committed:
//
//   node scripts/wikidata.mjs --data ../liftradar-data
//
// The items: Wikidata's ski resorts and ski areas (Q130003, Q3034650, and their subclasses) with a location in Europe.
// A resort takes the item one of whose labels or aliases, in any language, is its name (accents, case and punctuation
// aside), the nearest within 25 km. Only its name: its aliases are often its villages and sectors. An item that several
// resorts take goes to none of them. Strict on purpose: sameAs says the page is about that very thing, and a wrong one
// is worse than none, and an item that's also a village or commune is left out. wikidata.json's "fixed" (a resort's item, or null for none) wins over what's found, and is kept.

import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const FILE = join(root, "wikidata.json");
const ENDPOINT = "https://query.wikidata.org/sparql";
const AGENT = "liftradar-wikidata/1.0 (+https://liftradar.eu)";
const KM = 25;
// The languages whose labels and aliases name the resorts: Europe's, for the resorts' local names.
const NAME_LANGUAGES = ["en", "de", "fr", "it", "pl", "cs", "sk", "sl", "es", "ca", "nl", "sv", "nb", "nn", "no", "fi"];
const MORE_NAMES = ["ro", "bg", "el", "hr", "sr", "bs", "mk", "tr", "uk", "lt", "lv", "et", "hu", "pt", "da"];

const dataAt = process.argv.indexOf("--data");
const data = dataAt >= 0 ? process.argv[dataAt + 1] : null;
if (!data || !existsSync(join(data, "json", "index.json"))) {
  console.error("Usage: wikidata.mjs --data <the data's folder>");
  process.exit(2);
}
const site = ["en", ...readdirSync(join(root, "i18n")).map((f) => f.replace(/\.json$/, ""))];

/** @param {string} query @returns {Promise<Record<string, { value: string }>[]>} */
async function sparql(query) {
  const response = await fetch(ENDPOINT, {
    method: "POST",
    headers: {
      Accept: "application/sparql-results+json",
      "Content-Type": "application/x-www-form-urlencoded",
      "User-Agent": AGENT,
    },
    body: new URLSearchParams({ query }),
    signal: AbortSignal.timeout(180_000),
  });
  if (!response.ok) throw new Error(`Wikidata: ${response.status} ${(await response.text()).slice(0, 500)}`);
  return (await response.json()).results.bindings;
}

// Each class on its own: Wikidata's query service times out on both in one.
const CLASSES = ["Q130003", "Q3034650"];
const itemsOf = (/** @type {string} */ c) => `{
  ?class wdt:P279* wd:${c} .
  ?item wdt:P31 ?class ;
    p:P625/psv:P625 [ wikibase:geoLatitude ?lat ; wikibase:geoLongitude ?lon ] .
  FILTER(?lat > 34 && ?lat < 72 && ?lon > -12 && ?lon < 45)
}`;
const id = (/** @type {string} */ uri) => uri.slice(uri.lastIndexOf("/") + 1);

/** @type {Map<string, { points: [number, number][], names: Set<string>, wiki: Record<string, string>, place?: boolean }>} */
const items = new Map();
const item = (/** @type {string} */ q) => {
  if (!items.has(q)) items.set(q, { points: [], names: new Set(), wiki: {} });
  return /** @type {{ points: [number, number][], names: Set<string>, wiki: Record<string, string>, place?: boolean }} */ (
    items.get(q)
  );
};
for (const c of CLASSES) {
  for (const b of await sparql(`SELECT DISTINCT ?item ?lat ?lon WHERE ${itemsOf(c)}`)) {
    item(id(b.item.value)).points.push([Number(b.lat.value), Number(b.lon.value)]);
  }
}
// The names and articles of the items found, by their ids, 200 at a time: asked with the classes again, the service
// times out.
const languages = [...NAME_LANGUAGES, ...MORE_NAMES].map((l) => `"${l}"`).join(", ");
const ids = [...items.keys()];
for (let i = 0; i < ids.length; i += 200) {
  const values = `VALUES ?item { ${ids
    .slice(i, i + 200)
    .map((q) => `wd:${q}`)
    .join(" ")} }`;
  for (const b of await sparql(`SELECT ?item ?name WHERE {
    ${values}
    { ?item rdfs:label ?name } UNION { ?item skos:altLabel ?name }
    FILTER(LANG(?name) IN (${languages}))
  }`)) {
    item(id(b.item.value)).names.add(b.name.value);
  }
  // Villages and communes that Wikidata also calls a ski resort: their item is the place, not the resort.
  for (const b of await sparql(`SELECT DISTINCT ?item WHERE {
    ${values}
    VALUES ?place { wd:Q486972 wd:Q56061 }
    ?item wdt:P31 ?class .
    ?class wdt:P279* ?place .
    FILTER NOT EXISTS { ?class wdt:P279* wd:Q130003 }
    FILTER NOT EXISTS { ?class wdt:P279* wd:Q3034650 }
  }`)) {
    item(id(b.item.value)).place = true;
  }
  for (const b of await sparql(`SELECT ?item ?article ?lang WHERE {
    ${values}
    ?article schema:about ?item ; schema:inLanguage ?lang .
    FILTER(?lang IN (${site.map((l) => `"${l}"`).join(", ")}) && CONTAINS(STR(?article), ".wikipedia.org/"))
  }`)) {
    item(id(b.item.value)).wiki[b.lang.value] = b.article.value;
  }
}
console.log(`Wikidata: ${items.size} ski resorts and areas in Europe`);

// A name compared: lower case, without accents, punctuation as spaces.
const plain = (/** @type {string} */ s) =>
  ` ${s
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()} `;
const km = (/** @type {[number, number]} */ [lat1, lon1], /** @type {[number, number]} */ [lat2, lon2]) => {
  const rad = Math.PI / 180;
  const a =
    Math.sin(((lat2 - lat1) * rad) / 2) ** 2 +
    Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(((lon2 - lon1) * rad) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(a));
};
const candidates = [...items]
  .filter(([, { place }]) => !place)
  .map(([q, { points, names, wiki }]) => ({ q, points, wiki, names: [...names].map(plain) }));

/** @type {{ resorts: { country: string, id: string, name: string, aliases?: string[], location?: { lat: number, lon: number } | null }[] }} */
const index = JSON.parse(readFileSync(join(data, "json", "index.json"), "utf8"));
/** @type {Map<string, { key: string, q: string, distance: number }[]>} */
const byItem = new Map();
for (const r of index.resorts) {
  if (!r.location) continue;
  const here = /** @type {[number, number]} */ ([r.location.lat, r.location.lon]);
  // Its name alone: its aliases are often its villages and sectors, whose items aren't the resort.
  const own = plain(r.name);
  let best = null;
  for (const c of candidates) {
    if (!c.names.includes(own)) continue;
    const distance = Math.min(...c.points.map((p) => km(here, p)));
    if (distance <= KM && (!best || distance < best.distance)) best = { key: `${r.country}/${r.id}`, q: c.q, distance };
  }
  if (best) byItem.set(best.q, [...(byItem.get(best.q) ?? []), best]);
}

const previous = existsSync(FILE) ? JSON.parse(readFileSync(FILE, "utf8")) : {};
/** @type {Record<string, string | null>} */
const fixed = previous.fixed ?? {};
/** @type {Record<string, { q: string, wiki?: Record<string, string> }>} */
const resorts = {};
const wikiOf = (/** @type {string} */ q) => {
  const wiki = items.get(q)?.wiki ?? {};
  return Object.keys(wiki).length ? { wiki: Object.fromEntries(Object.entries(wiki).sort()) } : {};
};
// An item matching several resorts is none of them (a name shared by an area and its sector, say).
for (const [q, matches] of byItem) if (matches.length === 1) resorts[matches[0].key] = { q, ...wikiOf(q) };
for (const [key, q] of Object.entries(fixed)) {
  if (q) resorts[key] = { q, ...wikiOf(q) };
  else delete resorts[key];
}
const sorted = Object.fromEntries(Object.entries(resorts).sort(([a], [b]) => a.localeCompare(b)));
writeFileSync(
  FILE,
  `${JSON.stringify(
    {
      about:
        "Each resort's Wikidata item and Wikipedia articles, for its page's JSON-LD sameAs (scripts/resorts.mjs), found by scripts/wikidata.mjs (run by hand; it keeps fixed). fixed: a resort's item set by hand, or null for none, over what the script finds.",
      fixed,
      resorts: sorted,
    },
    null,
    2,
  )}\n`,
);
console.log(`wikidata.json: ${Object.keys(sorted).length} of ${index.resorts.length} resorts`);
