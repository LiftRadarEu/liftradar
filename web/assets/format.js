// Values as the pages show them, and names as a search compares them. No page or language here: Node and the
// Worker (worker/mcp.js) run it too.

/** @typedef {import("../../types/index").IndexResort} IndexResort */

// Lowercase without accents, so "Sölden" sorts and matches like "solden".
// Letters of their own that NFD doesn't take apart into a letter and its mark: "Białka" is found as "bialka".
/** @type {Record<string, string>} */
const LETTERS = { ł: "l", ø: "o", đ: "d", ß: "ss", æ: "ae", œ: "oe", ı: "i", ħ: "h", þ: "th" };
export const fold = (text) =>
  text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[łøđßæœıħþ]/g, (c) => LETTERS[c]);

// The words of a search, folded: punctuation only parts them, so "st joha" is looked for as "St. Joha" is.
/** @param {string} query @returns {string[]} */
export const searchWords = (query) => fold(query).match(/[\p{L}\p{N}]+/gu) ?? [];

// "St. Gervais", "Saint-Gervais" and "Sankt Johann": whichever a name has, any of them finds it.
const SAINTS = ["st", "ste", "saint", "sainte", "sankt"];
const SAINT = new RegExp(`\\b(${SAINTS.join("|")})\\b`);
const bare = (/** @type {string} */ text) => text.replace(/['’]/g, "");

// Whether a folded text has every one of the search's words, in any order, as in the apps; "disere" finds "d'Isère".
/** @param {string} text @param {string[]} words */
export const matchesAll = (text, words) =>
  words.every((w) => text.includes(w) || bare(text).includes(w) || (SAINTS.includes(w) && SAINT.test(text)));

// How well a name matches a search, the best first: 0 it starts with it, 1 each word starts one of the name's, 2 the
// words are somewhere in it, 3 they aren't all in it.
/** @param {string} name @param {string[]} words */
export function matchRank(name, words) {
  const text = fold(name);
  if (!matchesAll(text, words)) return 3;
  const parts = [...searchWords(text), ...searchWords(bare(text))];
  if (searchWords(text).join(" ").startsWith(words.join(" "))) return 0;
  const starts = (/** @type {string} */ w) =>
    parts.some((part) => part.startsWith(w) || (SAINTS.includes(w) && SAINTS.includes(part)));
  return words.every(starts) ? 1 : 2;
}

// What a search looks in for a resort, folded: its name, the other names it's searched by (`aliases`: villages,
// sectors, former names) and the names of its groups (linked ski area, ski region; without `groups`, not those). The
// MCP server's search_resorts looks in the same (worker/mcp.js).
/** @param {IndexResort} r @param {Record<string, { name: string }>} [groups] */
export const resortSearchText = (r, groups = {}) =>
  fold(
    [r.name, ...(r.aliases ?? []), ...[r.linked_area, r.ski_region].map((id) => (id && groups[id]?.name) || "")].join(
      "\n",
    ),
  );

// The alias a search found the resort by, when its name doesn't have every word: shown with the result, so "planai"
// finding Schladming makes sense. It has every word that neither the name nor the place (the region, and the country's
// name where given) has: "st gallen" finds a resort by its region, not by its village St. Johann. Of several, the one
// with the most of the search's words.
/** @param {IndexResort} r @param {string[]} words searchWords() @param {string} [country] its name */
export function matchedAlias(r, words, country = "") {
  const shown = fold(`${r.name}\n${r.region ?? ""}\n${country}`);
  const missing = words.filter((w) => !matchesAll(shown, [w]));
  if (!missing.length) return null;
  const count = (/** @type {string} */ alias) => words.filter((w) => matchesAll(fold(alias), [w])).length;
  /** @type {string | null} */
  let best = null;
  for (const alias of r.aliases ?? [])
    if (matchesAll(fold(alias), missing) && (best === null || count(alias) > count(best))) best = alias;
  return best;
}

/** @template T @param {T} v @returns {v is NonNullable<T>} */
export const present = (v) => v !== null && v !== undefined;
export const dash = (value, unit = "") => (value === null || value === undefined ? "–" : `${value}${unit}`);

// A number as the page's language writes it: "105,7" on a Polish page, "105.7" on an English one (at most one
// decimal, as the data has, and no thousands separator: "1234 m"). The page's language from its <html lang>, read
// when called, so that format.js still needs no page: elsewhere (Node) it's English.
/** @type {Map<string, Intl.NumberFormat>} */
const NUMBER_FORMATS = new Map();
/** @param {number} v */
export function number(v) {
  const lang = globalThis.document?.documentElement?.lang || "en";
  let format = NUMBER_FORMATS.get(lang);
  if (!format) {
    format = new Intl.NumberFormat(lang, { maximumFractionDigits: 1, useGrouping: false });
    NUMBER_FORMATS.set(lang, format);
  }
  return format.format(v);
}

export function pair(a, b, unit = "") {
  const missing = (v) => v === null || v === undefined;
  const shown = (v) => (missing(v) ? "–" : typeof v === "number" ? number(v) : String(v));
  return missing(a) && missing(b) ? "–" : `${shown(a)}/${shown(b)}${unit}`;
}

// A resort's open and total km, "≈" in front where the open km are our estimate (`open_km_estimated`: the open slopes'
// share of their lengths on the map, where the resort gives no open km).
/** @param {{ open_km?: number | null, total_km?: number | null, open_km_estimated?: boolean } | null | undefined} slopes */
export function kmPair(slopes) {
  const text = pair(slopes?.open_km, slopes?.total_km, " km");
  return slopes?.open_km_estimated && text !== "–" ? `≈${text}` : text;
}

export const capitalized = (text) => text[0].toUpperCase() + text.slice(1);
