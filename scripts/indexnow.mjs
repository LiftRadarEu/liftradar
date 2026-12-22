#!/usr/bin/env node
// Tells the search engines that take IndexNow (Bing, which ChatGPT's and Copilot's search read, Yandex, Seznam, Naver)
// which pages changed, after a data deploy (pages.yml; DEVELOPMENT.md "AI assistants"), so they read them again soon
// rather than when they next happen to come by:
//
//   node scripts/indexnow.mjs _site [--since <time>] [--dry-run]
//
// The pages: each resort's own page, in every language the build wrote it in, whose status or numbers changed in a run
// after --since (the generated_at of the index deployed before; without it, the latest run), as its history says
// (history/<country>/<id>.json, the values the sitemap's lastmod compares); and the home and Today pages, when any did.
// A deploy without a new run (the site's own changes, a weather update) sends nothing. --dry-run lists them instead.
//
// The key is public by design: IndexNow checks that the site serves it, at /<key>.txt (web/).

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const SITE = "https://liftradar.eu";
const KEY = "826713cf0d70964d5d4a28b4be05556f";
const ENDPOINT = "https://api.indexnow.org/indexnow";
// IndexNow takes at most 10,000 addresses a request.
const BATCH = 10_000;
// As sitemap.mjs's lastmod: a run whose values differ from the run before.
const COMPARED = ["status", "lifts_open", "slopes_open", "slopes_open_km", "mountain_cm", "fresh_cm"];

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const out = args.find((a) => !a.startsWith("--"));
const sinceAt = args.indexOf("--since");
const since = sinceAt >= 0 ? Date.parse(args[sinceAt + 1] ?? "") : Number.NaN;
const dry = args.includes("--dry-run");
if (!out || !existsSync(join(out, "json", "index.json"))) {
  console.error("Usage: indexnow.mjs <site directory> [--since <time>] [--dry-run]");
  process.exit(2);
}
if (readFileSync(join(root, "web", `${KEY}.txt`), "utf8").trim() !== KEY)
  throw new Error(`web/${KEY}.txt isn't the key`);

/**
 * Whether a resort's history has a run, after since (or the latest run, without it), whose values differ from the run
 * before it.
 * @param {Record<string, any[]>} runs @param {number} since
 */
function changedSince(runs, since) {
  const times = runs?.time ?? [];
  const differs = (/** @type {number} */ i) =>
    i > 0 && COMPARED.some((name) => runs[name]?.[i] !== runs[name]?.[i - 1]);
  if (Number.isNaN(since)) return differs(times.length - 1);
  for (let i = times.length - 1; i > 0 && Date.parse(times[i]) > since; i--) if (differs(i)) return true;
  return false;
}

/** @type {{ generated_at: string, resorts: { country: string, id: string }[] }} */
const index = JSON.parse(readFileSync(join(out, "json", "index.json"), "utf8"));
if (!Number.isNaN(since) && Date.parse(index.generated_at) <= since) {
  console.log(`IndexNow: no run since the last deploy (${index.generated_at}), nothing sent.`);
  process.exit(0);
}
const languages = ["en", ...readdirSync(join(root, "i18n")).map((file) => file.replace(/\.json$/, ""))];
const prefix = (/** @type {string} */ language) => (language === "en" ? "" : `/${language}`);

const changed = index.resorts.filter(({ country, id }) => {
  const file = join(out, "history", country, `${id}.json`);
  if (!existsSync(file)) return false;
  try {
    return changedSince(JSON.parse(readFileSync(file, "utf8")).runs, since);
  } catch {
    return false;
  }
});
/** @type {string[]} */
const urls = [];
for (const language of languages) {
  for (const { country, id } of changed) {
    if (existsSync(join(out, prefix(language), "resort", country, `${id}.html`)))
      urls.push(`${SITE}${prefix(language)}/resort/${country}/${id}`);
  }
  if (changed.length) urls.push(`${SITE}${prefix(language)}/`, `${SITE}${prefix(language)}/today`);
}
console.log(`IndexNow: ${changed.length} resorts changed, ${urls.length} addresses`);
if (dry) {
  for (const url of urls) console.log(url);
  process.exit(0);
}

let failed = false;
for (let i = 0; i < urls.length; i += BATCH) {
  const response = await fetch(ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify({
      host: new URL(SITE).host,
      key: KEY,
      keyLocation: `${SITE}/${KEY}.txt`,
      urlList: urls.slice(i, i + BATCH),
    }),
    signal: AbortSignal.timeout(30_000),
  });
  // 200: taken; 202: taken, the key not checked yet. Anything else says why in its body.
  console.log(`IndexNow: ${response.status} ${response.statusText} ${(await response.text()).slice(0, 300)}`);
  if (response.status !== 200 && response.status !== 202) failed = true;
}
if (failed) process.exit(1);
