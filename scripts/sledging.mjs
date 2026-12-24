#!/usr/bin/env node
// Builds the toboggan run pages (DEVELOPMENT.md "Night skiing and toboggan pages"): one for all of Europe,
// /toboggan-runs, /de/rodelbahnen…, and one for each country with enough resorts, /austria/toboggan-runs…, from the
// resorts' files (`sled_runs`): a card a run, with its shape from the ski tiles where the map has it, and buttons for
// the ones open today, for the evening, long or all. Drawn here, in Node, as plain HTML: the buttons are radio buttons
// and holidays.css. subject.mjs has what they share with the night skiing pages.
//
//   node scripts/sledging.mjs <site directory>            from <dir>/json/, in the build (build.mjs)
//   node scripts/sledging.mjs <directory> --sample        from made-up resorts, for npm run check
//
// The dev server (serve.mjs) builds a page as it's asked for, with sledPageFor. sledLink() is the link to a country's
// page that the country pages (countries.mjs) show.

import { fileURLToPath } from "node:url";
import { escaped, glued, translator } from "./countries.mjs";
import { choices } from "./look.mjs";
import { framed, fromEach, readResorts, rowsFrom, statusDay, subjectPages, writing } from "./subject.mjs";

// The longest runs shown on the page for Europe.
const LONGEST = 12;
// Shorter ones (children's areas) aren't among them.
const LONG_FROM_M = 500;
// "From 3 km", one of the buttons.
const LONG_KM = 3;
// A run's drawing: its box and the space around the line, in units of its viewBox; a step shorter than STEP is left out.
const [WIDTH, HEIGHT, PAD, STEP] = [320, 170, 22, 2];
// A line of fewer points is a stray piece of the run, not its shape.
const MIN_POINTS = 12;
// Pieces of a run this close to each other join.
const TOUCH_M = 60;
// Around a resort's point, the ski tiles looked at for its runs: a tile is about 27 km wide in the Alps.
const ZOOM = 10;
const LINK_TEXT = "Which are open, which are for the evening and the longest ones: {n} runs.";

/** @type {import("./subject.mjs").Pages} */
export const SLED_PAGES = {
  en: { slug: "toboggan-runs", indexed: true },
  de: { slug: "rodelbahnen", indexed: true },
  pl: { slug: "tory-saneczkowe", indexed: true },
  cs: { slug: "sankarske-drahy", indexed: true },
  es: { slug: "pistas-de-trineo", indexed: true },
  fr: { slug: "pistes-de-luge", indexed: true },
  it: { slug: "piste-da-slittino", indexed: true },
  nl: { slug: "rodelbanen", indexed: true },
};

// The countries with a page of their own: those with 8 resorts or more. Listed rather than counted, so that a page's
// address stays. The others' runs are on the page for Europe.
export const SLED_COUNTRIES = ["at", "ch", "de", "fr", "it"];

/** @typedef {import("./subject.mjs").Row} Row */
/**
 * A run, with its rows of the timetable from today on, and its shape on the map (an SVG path, or null).
 * @typedef {{ r: Resort, run: NonNullable<Resort["sled_runs"]>[number], rows: Row[], shape: string | null }} Sled
 */

/**
 * The runs' lines on the map, by "<country>/<id>/<name>", from the ski tiles around their resorts; none where the tiles
 * aren't there (locally, unless --data has them).
 * @param {(path: string) => any} read @param {Resort[]} resorts @returns {Map<string, [number, number][][]>}
 */
function mapLines(read, resorts) {
  /** @type {Map<string, Map<string, [number, number][]>>} */
  const found = new Map();
  if (!read("ski/v1/meta.json")) return new Map();
  const tiles = new Set();
  for (const { sled_runs, location } of resorts) {
    if (!sled_runs?.length || !location) continue;
    const n = 2 ** ZOOM;
    const x = Math.floor(((location.lon + 180) / 360) * n);
    const y = Math.floor(((1 - Math.asinh(Math.tan((location.lat * Math.PI) / 180)) / Math.PI) / 2) * n);
    for (const dx of [-1, 0, 1]) for (const dy of [-1, 0, 1]) tiles.add(`${x + dx}/${y + dy}`);
  }
  for (const tile of tiles)
    for (const run of read(`ski/v1/${ZOOM}/${tile}.json`)?.runs ?? []) {
      if (!run.sled || !run.c) continue;
      const pieces = found.get(run.sled) ?? new Map();
      // The whole line is in every tile it crosses.
      pieces.set(JSON.stringify([run.osm, run.c[0], run.c.length]), run.c);
      found.set(run.sled, pieces);
    }
  return new Map([...found].map(([key, pieces]) => [key, [...pieces.values()]]));
}

/** Whether the lines all join, end to line: with a piece missing on the map the drawing would mislead. @param {[number, number][][]} lines */
function inOnePiece(lines) {
  const narrow = Math.cos((lines[0][0][1] * Math.PI) / 180);
  const near = (/** @type {[number, number]} */ a, /** @type {[number, number]} */ b) =>
    Math.hypot((a[0] - b[0]) * narrow, a[1] - b[1]) * 111_000 < TOUCH_M;
  const meet = (/** @type {[number, number][]} */ a, /** @type {[number, number][]} */ b) =>
    [a[0], a[a.length - 1]].some((end) => b.some((p) => near(end, p)));
  const joined = [lines[0]];
  let left = lines.slice(1);
  for (;;) {
    const next = left.filter((a) => joined.some((b) => meet(a, b) || meet(b, a)));
    if (!next.length) return !left.length;
    joined.push(...next);
    left = left.filter((a) => !next.includes(a));
  }
}

/** The lines as an SVG path in the drawing's box, north up. @param {[number, number][][] | undefined} lines */
function shapeOf(lines) {
  const points = lines?.flat() ?? [];
  if (!lines || points.length < MIN_POINTS || !inOnePiece(lines)) return null;
  const narrow = Math.cos((points[0][1] * Math.PI) / 180);
  const xs = points.map(([lon]) => lon * narrow);
  const ys = points.map(([, lat]) => -lat);
  const [left, top] = [Math.min(...xs), Math.min(...ys)];
  const [w, h] = [Math.max(...xs) - left, Math.max(...ys) - top];
  const scale = Math.min((WIDTH - 2 * PAD) / (w || 1e-9), (HEIGHT - 2 * PAD) / (h || 1e-9));
  const [dx, dy] = [(WIDTH - w * scale) / 2, (HEIGHT - h * scale) / 2];
  return lines
    .map((line) => {
      const drawn = line.map(([lon, lat]) => [(lon * narrow - left) * scale + dx, (-lat - top) * scale + dy]);
      /** @type {number[][]} */
      const kept = [];
      drawn.forEach((p, i) => {
        const before = kept.at(-1);
        if (!before || i === drawn.length - 1 || Math.hypot(p[0] - before[0], p[1] - before[1]) >= STEP) kept.push(p);
      });
      return `M${kept.map((p) => p.map(Math.round).join(" ")).join("L")}`;
    })
    .join("");
}

/**
 * Every resort's runs; without their shapes where nothing draws them (the home page's count).
 * @param {(path: string) => any} read @param {{ shapes?: boolean }} [options]
 */
export function readSleds(read, { shapes = true } = {}) {
  const { today, updated, resorts } = readResorts(read);
  const lines = shapes ? mapLines(read, resorts) : new Map();
  /** @type {Sled[]} */
  const sleds = fromEach(resorts, (r) =>
    (r.sled_runs ?? []).map((given) => {
      // Open or closed another day (a report kept from the last run, or not read yet this morning) says nothing of today.
      const current = statusDay(r) === today;
      const run = current ? given : { ...given, status: /** @type {const} */ ("unknown") };
      // Hours that are only the report's day's: not from an older report, nor of a run it says is closed.
      const reported = current && run.status !== "closed";
      const sessions = (run.sessions ?? []).filter((s) => reported || !s.report_day);
      const shape = shapeOf(lines.get(`${r.country}/${r.id}/${run.name}`));
      return { r, run, rows: rowsFrom(sessions, today), shape };
    }),
  );
  return { today, updated, sleds };
}

/** Whether it's reported open today. @param {Sled} x */
export const isRunOpen = (x) => x.run.status === "open";

/**
 * The link to a country's page, for its country page: only where search engines may index it, and while it has runs.
 * @param {string} language @param {string} code @param {Record<string, any>} strings @param {number} n its runs
 * @param {any} [seen]
 */
export function sledLink(language, code, strings, n, seen = null) {
  if (!SLED_PAGES[language]?.indexed || !SLED_COUNTRIES.includes(code) || !n) return null;
  const t = translator(language, strings, seen);
  return { href: PATHS.path(language, code), title: t("Toboggan runs"), text: t(LINK_TEXT, { n }) };
}

/**
 * The page in the language, for a country (or null: all of Europe).
 * @param {string} language @param {string | null} code @param {Record<string, any>} strings
 * @param {ReturnType<typeof readSleds>} data @param {{ seen?: any }} [options]
 */
export function sledPage(language, code, strings, { today, updated, sleds }, { seen = null } = {}) {
  const words = writing(language, strings, seen, today);
  const { t, countryName, flag, long } = words;
  const number = new Intl.NumberFormat(language === "en" ? "en-GB" : language, { maximumFractionDigits: 1 });
  const length = (/** @type {number} */ m) => glued(m < 1000 ? `${m} m` : `${number.format(m / 1000)} km`);

  const byName = (/** @type {Sled} */ a, /** @type {Sled} */ b) =>
    a.r.name.localeCompare(b.r.name, language) || a.run.name.localeCompare(b.run.name, language, { numeric: true });
  const here = sleds.filter((x) => !code || x.r.country === code).sort(byName);
  const open = here.filter(isRunOpen);
  const lit = here.filter((x) => x.run.lit);

  const openText = t("open today|run");
  const closedText = t("closed today|run");
  const litText = t("has lights|run");
  /** The metres to sort by: the resort's length, or else the map's. @param {Sled} x */
  const metres = (x) => x.run.length_m ?? x.run.map_length_m ?? 0;
  const byLength = (/** @type {Sled} */ a, /** @type {Sled} */ b) => metres(b) - metres(a) || byName(a, b);
  const isEvening = (/** @type {Row} */ row) => row.sessions.some((s) => s.kind === "evening");
  const forEvening = (/** @type {Sled} */ x) => Boolean(x.run.lit) || x.rows.some(isEvening);

  // The buttons, each with the runs it shows.
  const filters = [
    { id: "open", text: t("Open today|toboggan runs"), fits: isRunOpen },
    { id: "evening", text: t("For the evening|toboggan runs"), fits: forEvening },
    {
      id: "long",
      text: t("From {length}|a run's", { length: `${LONG_KM} km` }),
      fits: (/** @type {Sled} */ x) => metres(x) >= LONG_KM * 1000,
    },
    { id: "all", text: t("All|toboggan runs"), fits: () => true },
  ].map((f) => ({ ...f, n: here.filter(f.fits).length }));
  const classes = (/** @type {Sled[]} */ list) =>
    filters
      .filter((f) => list.some(f.fits))
      .map((f) => `for-${f.id}`)
      .join(" ");

  /** @param {Sled["run"]} run */
  const statusMark = (run) =>
    run.status === "unknown"
      ? ""
      : `<span class="mark ${run.status}">${escaped(run.status === "open" ? openText : closedText)}</span>`;
  /** A run's card, all of it its link: its shape, length, status, place, days and hours. @param {Sled} x */
  const runCard = (x) => {
    const { r, run, shape, rows } = x;
    // As on the resort page: the resort's length, or else the map's.
    const long = run.length_m ? length(run.length_m) : run.map_length_m ? `≈ ${length(run.map_length_m)}` : "";
    const mark = statusMark(run);
    const place = [r.name, r.region].filter(Boolean).join(", ");
    const hours = rows.map(
      (row) =>
        `<span class="run-hours${isEvening(row) ? " late" : ""}">${escaped(words.days(row))} <b>${escaped(glued(words.allTimes(row.sessions)))}</b></span>`,
    );
    // Evening hours say it already.
    if (run.lit && !rows.some(isEvening))
      hours.push(`<span class="run-hours late">${escaped(words.capital(litText))}</span>`);
    return [
      `<li class="run ${classes([x])}${run.status === "closed" ? " shut" : ""}"><a href="resort/${r.country}/${r.id}#sledging">`,
      shape ? `<svg viewBox="0 0 ${WIDTH} ${HEIGHT}" aria-hidden="true"><path d="${shape}"/></svg>` : "",
      '<span class="run-about">',
      long || mark
        ? `<span class="run-top">${long ? `<b class="run-length">${escaped(long)}</b>` : ""}${mark}</span>`
        : "",
      `<b class="run-name">${escaped(run.name)}</b><span class="about-place">${code ? "" : flag(r.country)}${escaped(place)}</span>`,
      ...hours,
      "</span></a></li>",
    ].join("");
  };
  /** The runs with a drawing, then the others smaller. @param {Sled[]} list */
  const runCards = (list) => {
    const drawn = list.filter((x) => x.shape);
    const plain = list.filter((x) => !x.shape);
    return [
      drawn.length ? `<ul class="runs ${classes(drawn)}">${drawn.map(runCard).join("")}</ul>` : "",
      drawn.length && plain.length ? `<h3 class="${classes(plain)}">${escaped(otherRuns)}</h3>` : "",
      plain.length ? `<ul class="runs plain ${classes(plain)}">${plain.map(runCard).join("")}</ul>` : "",
      drawn.length ? `<p class="map-credit ${classes(drawn)}">${credit}</p>` : "",
    ];
  };
  const otherRuns = t("Other toboggan runs");
  const credit = `${escaped(t("Drawings:|of the toboggan runs"))} © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>, <a href="https://openskimap.org">OpenSkiMap.org</a>`;

  const date = long(today);
  const country = code ? countryName(code) : "";
  const litTitle = t("Toboggan runs: {country}, open today and lit", { country });
  const longTitle = t("Toboggan runs: {country}, open today and the longest", { country });
  const title = code ? (lit.length ? litTitle : longTitle) : t("Toboggan runs in Europe: open today, lit, the longest");
  // The answer first, with its day, so that it stays true once the page is older.
  const counts = { date, n: here.length, open: open.length };
  const sentence = words.capital(
    code
      ? t("{country}, {date}: {n} toboggan runs at ski resorts. Reported open today: {open}.", {
          country,
          ...counts,
        })
      : t("{date}: {n} toboggan runs at ski resorts in Europe. Reported open today: {open}.", counts),
  );

  // Only where a resort says it: most don't say that a run has no lights.
  const litSentence = t("With lights: {n}.|toboggan runs", { n: lit.length });
  const answer = lit.length ? `${sentence} ${litSentence}` : sentence;

  const byCountry = t("Toboggan runs by country");
  const heading = code ? longTitle : t("Toboggan runs in Europe");
  const measured = here
    .filter((x) => x.run.length_m)
    .sort((a, b) => (b.run.length_m ?? 0) - (a.run.length_m ?? 0) || byName(a, b));
  const longest = measured.filter((x) => (x.run.length_m ?? 0) >= LONG_FROM_M);
  const countries = words.countriesOf(here.map((x) => x.r));
  const none = t("No resort reports an open toboggan run today.");
  // Shown with the runs for the evening.
  const aboutLights = t("Runs with lights or evening hours. Lights alone don't mean the run is open every evening.");
  const everyRun = t("Every toboggan run");
  const longestTitle = t("The longest toboggan runs");
  /** One of the longest runs, its length as a bar beside the others'. @param {Sled} x */
  const lengthRow = (x) => {
    const { r, run } = x;
    const text = escaped(length(run.length_m ?? 0));
    const share = Math.round(((run.length_m ?? 0) / (longest[0].run.length_m ?? 1)) * 100);
    const place = [r.name, r.region].filter(Boolean).join(", ");
    return `<li${run.status === "closed" ? ' class="uncounted"' : ""}><a href="resort/${r.country}/${r.id}#sledging"><span class="axis-who"><b>${escaped(run.name)}</b> ${statusMark(run)}<span class="about-place">${flag(r.country)}${escaped(place)}</span></span><b class="axis-when">${text}</b><span class="axis-track" aria-hidden="true"><span class="axis-bar" style="left: 0%; width: ${share}%"><span>${text}</span></span></span></a></li>`;
  };
  // A country's page: every run, and the buttons over it. Those with none have no button.
  const shown = filters.filter((f) => f.n);
  const top = code
    ? [
        open.length ? "" : `<p>${escaped(none)}</p>`,
        choices(
          "runs",
          t("Toboggan runs"),
          shown.map(({ id, text, n }) => ({ id, html: `${escaped(text)} <b>${n}</b>` })),
          shown[0]?.id ?? "all",
        ),
      ]
    : [
        `<ul class="by-country" aria-label="${escaped(byCountry)}">${countries
          .map((c) => {
            const list = here.filter((x) => x.r.country === c);
            const href = SLED_COUNTRIES.includes(c) ? PATHS.path(language, c) : `#${c}`;
            return `<li><a href="${href}">${flag(c)}<b>${escaped(countryName(c))}</b> <span class="muted">${escaped(t("{n} runs, {open} open today", { n: list.length, open: list.filter(isRunOpen).length }))}</span></a></li>`;
          })
          .join("")}</ul>`,
      ];
  /** @param {string} id @param {string} title @param {string[]} runs */
  const section = (id, title, runs) =>
    [`<section class="run-list" id="${id}" aria-labelledby="${id}-title">`, title, ...runs, "</section>"]
      .filter(Boolean)
      .join("\n");
  const cards = code
    ? [
        section(
          "list",
          `<h2 class="sr-only" id="list-title">${escaped(everyRun)}</h2>\n<p class="map-credit lights">${escaped(aboutLights)}</p>`,
          runCards([...here].sort(byLength)),
        ),
      ]
    : [
        ...(longest.length
          ? [
              section("longest", `<h2 id="longest-title">${escaped(longestTitle)}</h2>`, [
                `<ul class="card axis">${longest.slice(0, LONGEST).map(lengthRow).join("")}</ul>`,
              ]),
            ]
          : []),
        ...countries
          .filter((c) => !SLED_COUNTRIES.includes(c))
          .map((c) =>
            section(
              c,
              `<h2 id="${c}-title">${flag(c)}${escaped(countryName(c))}</h2>`,
              runCards(here.filter((x) => x.r.country === c).sort(byLength)),
            ),
          ),
      ];

  const named = (/** @type {Sled} */ x) => `${x.run.name} (${x.r.name}), ${length(x.run.length_m ?? 0)}`;
  const longestLit = measured.find((x) => x.run.lit);
  const sameLit = t("It has lights.|toboggan run");
  const otherLit = t("The longest with lights: {run}.", { run: longestLit ? named(longestLit) : "" });
  const longestText = [
    measured[0] ? t("Of those we know, {run}.", { run: named(measured[0]) }) : t("The resorts don't say."),
    longestLit && longestLit !== measured[0] ? otherLit : longestLit ? sameLit : "",
  ];
  const faq = [
    [t("Which toboggan run is the longest?"), longestText.filter(Boolean).join(" ")],
    [
      t("Is every toboggan run here?"),
      t(
        "No: only those the ski resorts list in their reports or on their websites. Many villages and mountain huts have a run of their own that isn't here.",
      ),
    ],
    [
      t("Is the run really open?"),
      t(
        "“Open today” is what the resort reported. Many resorts don't report their runs, and the hours are their plans: snow and weather can close a run at any time, so check with the resort before you go.",
      ),
    ],
  ];

  return framed({
    language,
    code,
    strings,
    seen,
    pages: SLED_PAGES,
    path: PATHS.path,
    words,
    updated,
    name: t("Toboggan runs"),
    heading,
    title,
    answer,
    look: "snow",
    top,
    cards,
    faq,
    byCountry,
    resorts: [...new Set(here.map((x) => x.r))],
  });
}

const PATHS = subjectPages({
  pages: SLED_PAGES,
  countries: SLED_COUNTRIES,
  read: readSleds,
  link: [LINK_TEXT],
  draw: sledPage,
});
export const { paths: sledPaths, pageFor: sledPageFor, write: writeSledPages } = PATHS;

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const out = process.argv[2];
  if (!out) {
    console.error("Usage: sledging.mjs <site directory> [--sample]");
    process.exit(2);
  }
  console.log(`Toboggan run pages: ${writeSledPages(out, out, { sample: process.argv[3] === "--sample" })}`);
}
