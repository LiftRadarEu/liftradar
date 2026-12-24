// The cards under the home page's search (DEVELOPMENT.md "Home page"): the ways to a resort for those who don't have one
// in mind. The finder's is in index.html; the build (home.mjs) adds its number and the cards of the language's holiday
// page while its holidays are near (holidays.mjs), of night skiing (evenings.mjs) and of the toboggan runs
// (sledging.mjs), each with a number from the data.

import { dataDay, escaped, prefix, translator } from "./countries.mjs";
import { EVENING_PAGES, readNights, tonight } from "./evenings.mjs";
import { HOLIDAY_PAGES, SEASON } from "./holiday-dates.mjs";
import { holidayLink, nextStart } from "./holidays.mjs";
import { isRunOpen, readSleds, SLED_PAGES } from "./sledging.mjs";

const icon = (/** @type {string} */ shapes, filled = false) =>
  `<span class="icon"><svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true" ${filled ? 'fill="currentColor"' : 'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"'}>${shapes}</svg></span>`;
const CALENDAR = icon('<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>');
const MOON = icon('<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/>', true);
const SLED = icon('<path d="M3 11h14M6 11v6M14 11v6M3 17h14a4 4 0 0 0 4-4"/>');

/**
 * What the cards count: the data's day, the resorts, those with night skiing at all and open for it this evening, the
 * toboggan runs and those reported open today.
 * @typedef {{ today: string, resorts: number, nights: number, tonight: number, sleds: number, sledsOpen: number }} Counts
 */

// Read once for all the languages.
/** @type {WeakMap<object, Counts>} */
const known = new WeakMap();

/** @param {(path: string) => any} read @returns {Counts} */
export function readCounts(read) {
  const before = known.get(read);
  if (before) return before;
  const index = read("json/index.json");
  const { nights } = readNights(read);
  const { sleds } = readSleds(read, { shapes: false });
  const counts = {
    today: dataDay(index),
    resorts: index?.resorts?.length ?? 0,
    nights: nights.length,
    tonight: tonight(nights).length,
    sleds: sleds.length,
    sledsOpen: sleds.filter(isRunOpen).length,
  };
  known.set(read, counts);
  return counts;
}

/**
 * The finder card's number, and the other cards, as HTML.
 * @param {string} language @param {Record<string, any>} strings @param {Counts} counts @param {any} [seen]
 */
export function wayCards(language, strings, counts, seen = null) {
  const t = translator(language, strings, seen);
  const locale = language === "en" ? "en-GB" : language;
  // A card's last line, its number (or day) large: nothing when it has none to give.
  const line = (/** @type {string} */ text, /** @type {string} */ value, shown = value) =>
    `<span class="number">${escaped(text).replace(escaped(value), `<b>${escaped(shown)}</b>`)}</span>`;
  const count = (/** @type {string} */ key, /** @type {number} */ n) =>
    n ? line(t(key, { n }), String(n), new Intl.NumberFormat(locale).format(n)) : "";
  const card = (
    /** @type {string} */ href,
    /** @type {string} */ image,
    /** @type {string} */ title,
    /** @type {string} */ text,
    /** @type {string} */ number,
  ) =>
    `<a class="way" href="${href}">${image}<b>${escaped(title)}</b><span class="muted">${escaped(text)}</span>${number}</a>`;

  const cards = [];
  const holidays = holidayLink(language, counts.today, strings, seen);
  if (holidays) {
    const next = nextStart(language, counts.today);
    const day =
      next &&
      new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", timeZone: "UTC" }).format(
        new Date(`${next}T12:00:00Z`),
      );
    cards.push(
      card(
        holidays.href,
        CALENDAR,
        t(HOLIDAY_PAGES[language].card ?? "School winter holidays {year}|card", { year: SEASON }),
        t("The dates, and where the most slopes are open now."),
        day ? line(t("{date} next start|holidays", { date: day }), day) : "",
      ),
    );
  }
  if (counts.nights)
    cards.push(
      card(
        `${prefix(language)}/${EVENING_PAGES[language].slug}`,
        MOON,
        t("Night skiing"),
        t("Where to ski tonight and on the next evenings."),
        count("{n} resorts tonight", counts.tonight),
      ),
    );
  if (counts.sleds)
    cards.push(
      card(
        `${prefix(language)}/${SLED_PAGES[language].slug}`,
        SLED,
        t("Toboggan runs"),
        t("The open, the lit and the longest ones."),
        count("{n} open today|toboggan runs", counts.sledsOpen),
      ),
    );
  return { finder: count("{n} resorts to choose from", counts.resorts), cards };
}

/**
 * The home page with the cards after the finder's.
 * @param {string} html @param {string} language @param {Record<string, any>} strings @param {(path: string) => any} read
 */
export function withWays(html, language, strings, read) {
  const { finder, cards } = wayCards(language, strings, readCounts(read));
  return html.replace(/(<a class="way" href="[^"]*">[\s\S]*?)(\s*<\/a>)/, (_, card, end) =>
    [`${card}${finder}${end}`, ...cards].join("\n    "),
  );
}
