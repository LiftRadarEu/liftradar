// area.html?g=<group>: a group of resorts from json/groups.json as one place. A linked ski area (kind "linked",
// Les 3 Vallées) is one ski area sold as one: how much of it is open, and what each resort adds. A pass or regional
// operator (kind "region", Zillertal) is resorts that share a pass: which of them is the most open today. Both: the
// key numbers across the group, its resorts on the map, its lifts and slopes, and its season so far. A linked area's
// also has its resorts side by side (area-strip.js, as on their pages), what isn't running today, their snow, hours
// and forecasts, and its 3D map.

// Lift types and slope difficulties, as on the resort page.

import * as maplibregl from "maplibre-gl";
import { areaStrip } from "./area-strip.js";
import { baseMap, cssColor, firstLabel } from "./basemap.js";
import { loadRecent, recentCard } from "./changes.js";
import { chart } from "./chart.js";
import { historyPath, loadGroups, loadIndex, resortKey, resortPath, weatherPath } from "./data.js";
import { closeOnOutside, el } from "./dom.js";
import { capitalized, kmPair, number, pair, present } from "./format.js";
import { hoursOn } from "./hours.js";
import { countryName, LANG, t } from "./i18n.js";
import { LIFT_TYPE } from "./lifts.js";
import { areaPage, backLink, comparePage, countryPagePath, moveTo, rememberBack, resortPage } from "./pages.js";
import { defaultPoint, weatherCard, weekSnow } from "./resort-weather.js";
import { addPistes, geometryBounds, loadSki, SKI_MIN_ZOOM, skiPoint } from "./ski.js";
import {
  dangerName,
  highest,
  kmApprox,
  mainCountry,
  openTotals,
  orderedMembers,
  SLOPE_BLACK,
  STATUS_COLORS,
  STATUS_LABELS,
  statusKey,
} from "./status.js";
import { LEDE_TIME, lede, liftLoader, map3dLink, meter, sourceItem, tile, updatedPill } from "./widgets.js";
// The header's pin ("My region"), on every page.
import "./home-place.js";

const LIFT_TYPES = {
  gondola: t("Gondolas"),
  cable_car: t("Cable cars"),
  chairlift: t("Chairlifts"),
  drag_lift: t("Drag lifts"),
  carpet: t("Carpets"),
  funicular: t("Funiculars"),
  metro: t("Metros"),
  railway: t("Railways"),
  other: t("Other"),
};
const DIFFICULTIES = {
  easy: [t("Easy"), "#2a6fdb"],
  intermediate: [t("Intermediate"), "#d62828"],
  difficult: [t("Difficult"), SLOPE_BLACK],
  ski_route: [t("Ski routes"), "#f2b705"],
  other: [t("Other"), "var(--muted)"],
};

const page = /** @type {HTMLElement} */ (document.getElementById("page"));
const label = (text) => text.replaceAll("_", " ");

/** @param {string} message */
function fail(message) {
  page.replaceChildren(el("p", {}, message, " ", el("a", { href: "./" }, t("See all resorts"))));
}

// Drawn at build time (scripts/areas.mjs, DEVELOPMENT.md "Area pages"): the page as it is, without the map and the
// charts, which the browser draws.
const PRERENDERING = Boolean(window.PRERENDER);

// /area/sella-ronda (the page built for it) or area.html?g=sella-ronda; anything else isn't a group's id.
function requested() {
  const path = location.pathname.match(/\/area\/([^/.]+)(?:\.html|\/)?$/)?.[1];
  const id = path ?? new URLSearchParams(location.search).get("g") ?? "";
  return /^[a-z0-9][a-z0-9-]*$/.test(id) ? id : null;
}

/** @param {Groups["groups"][string]} group @param {IndexResort[]} members */
function tiles(group, members) {
  const s = openTotals(members);
  // The number of slopes when under 55% of the open resorts give their km open.
  const km = s.kmFull ? s.km : null;
  const share = (open, total) =>
    s.open && total ? t("{share}% open", { share: Math.round((100 * open) / total) }) : null;
  const snow = highest(members, (r) => r.snow.mountain_cm, true);
  const fresh = highest(members, (r) => r.snow.fresh_cm, true);
  const danger = members.reduce((most, r) => Math.max(most, r.avalanche?.danger_level ?? 0), 0);
  const dangerOf = members.find((r) => r.avalanche?.danger_level === danger)?.avalanche;
  // A linked area leads with its km, as it sells itself; a pass with how many of its resorts are open.
  const slopes = tile(
    t("Slopes"),
    km ? [kmApprox(s, 0) + pair(s.kmOpen, km), el("small", {}, " km")] : pair(s.slopesOpen, s.slopes),
    s.open ? meter(km ? s.kmOpen : s.slopesOpen, km ?? s.slopes) : null,
    share(km ? s.kmOpen : s.slopesOpen, km ?? s.slopes),
  );
  const lifts = tile(
    t("Lifts"),
    pair(s.liftsOpen, s.lifts),
    s.open ? meter(s.liftsOpen, s.lifts) : null,
    share(s.liftsOpen, s.lifts),
  );
  const resorts = tile(t("Resorts open"), pair(s.open, members.length));
  return el(
    "div",
    { class: "summary" },
    el("div", { class: "tiles key" }, ...(group.kind === "linked" ? [slopes, lifts] : [resorts, slopes])),
    el(
      "div",
      { class: "tiles" },
      group.kind === "linked" ? resorts : lifts,
      tile(t("Mountain"), snow ? [String(snow.v), el("small", {}, " cm")] : "–", snow?.r.name ?? null),
      tile(
        t("Fresh snow"),
        fresh ? el("span", { class: "fresh" }, `+${fresh.v}`, el("small", {}, " cm")) : "–",
        fresh?.r.name ?? null,
      ),
      tile(
        t("Avalanche danger"),
        danger && dangerOf?.danger
          ? [
              el("span", { class: `badge lvl${danger}` }, String(danger)),
              el(
                "span",
                { class: "danger", style: `--chars:${dangerName(dangerOf.danger).length}` },
                dangerName(dangerOf.danger),
              ),
            ]
          : "–",
        danger ? t("highest in the area") : null,
      ),
    ),
  );
}

// The regions and countries the group's resorts are in: a region to the list of all resorts filtered to it, a
// country to its own page.
/** @param {IndexResort[]} members */
function places(members) {
  const filterLink = (text, params) =>
    el("a", { class: "where", href: `resorts.html?${new URLSearchParams(params)}` }, text);
  const countries = [...new Set(members.map((r) => r.country))];
  const regions = [...new Map(members.filter((r) => r.region).map((r) => [`${r.country}/${r.region}`, r])).values()];
  return [
    ...regions.map((r) =>
      filterLink(/** @type {string} */ (r.region), { country: r.country, region: /** @type {string} */ (r.region) }),
    ),
    ...countries.map((c) => el("a", { class: "where", href: countryPagePath(c) }, countryName(c))),
  ].flatMap((link, i) => (i ? [" · ", link] : [link]));
}

/** @param {Groups["groups"][string]} group @param {IndexResort[]} members @param {Index} index */
function header(group, members, index) {
  const kind = group.kind === "linked" ? t("Linked ski area") : t("Ski region");
  return el(
    "header",
    { class: "resort-head" },
    backLink(),
    el("div", { class: "title-row" }, el("h1", {}, group.name), updatedPill(index)),
    el(
      "div",
      { class: "facts" },
      el("span", { class: "kind" }, kind),
      el("span", {}, t("{n} resorts", { n: group.members.length })),
      el("span", {}, ...places(members)),
    ),
    group.kind === "linked" ? areaLede(group, members, index.generated_at) : "",
    el(
      "p",
      { class: "meta" },
      group.kind === "linked"
        ? t("One ski area: its resorts are linked by lifts and runs, and sold as one.")
        : t("Resorts that share a ski pass or an operator, but aren't linked by lifts."),
    ),
  );
}

// The linked area's state in one sentence, as a resort's page has its own.
/** @param {Groups["groups"][string]} group @param {IndexResort[]} members @param {string} time */
function areaLede(group, members, time) {
  const s = openTotals(members);
  /** @param {string[]} facts */
  const say = (facts) =>
    lede(
      t("As of {time}, {name}: {facts}.", {
        time: LEDE_TIME,
        name: group.name,
        facts: new Intl.ListFormat(LANG).format(facts),
      }),
      time,
    );
  if (!s.open) return say([STATUS_LABELS[members.some((r) => statusKey(r) === "closed") ? "closed" : "no_report"]]);
  const facts = [
    s.lifts ? t("{open} of {total} lifts", { open: s.liftsOpen, total: s.lifts }) : null,
    s.kmFull && s.km
      ? t("{open} of {total} km of slopes", {
          open: kmApprox(s, 0) + number(Math.round(s.kmOpen)),
          total: number(Math.round(s.km)),
        })
      : s.slopes
        ? t("{open} of {total} slopes", { open: s.slopesOpen, total: s.slopes })
        : null,
  ].filter((fact) => fact !== null);
  return say(facts.length ? facts : [STATUS_LABELS.open]);
}

// What isn't running today, by resort: the lifts, and the slopes folded, from the details files of the open resorts
// that list them with their status. Null when none does.
/** @param {IndexResort[]} members in order @param {Map<string, ResortDetails>} details */
function closedCard(members, details) {
  const open = members.filter((r) => statusKey(r) === "open");
  /**
   * @template {DetailsLift | DetailsSlope} T
   * @param {(d: ResortDetails) => T[]} of @param {(item: T) => (HTMLElement | string)[]} show
   */
  const part = (of, show) => {
    let closed = 0;
    const rows = open.flatMap((r) => {
      const d = details.get(resortKey(r));
      const known = (d ? of(d) : []).filter((item) => item.status);
      if (!known.length) return [];
      const off = known.filter((item) => item.status === "closed");
      closed += off.length;
      return [
        el(
          "li",
          {},
          el(
            "div",
            { class: "who" },
            el("a", { href: resortPage(r) }, r.name),
            " ",
            el("span", { class: "meta" }, t("{shown} of {total}", { shown: off.length, total: known.length })),
          ),
          off.length
            ? el("ul", { class: "off" }, ...off.map((item) => el("li", {}, ...show(item))))
            : el("p", { class: "meta" }, t("All running")),
        ),
      ];
    });
    return { closed, rows };
  };
  const nameOf = (/** @type {DetailsLift | DetailsSlope} */ item) => item.name ?? item.ref ?? "–";
  const lifts = part(
    (d) => d.lifts ?? [],
    (lift) => [nameOf(lift), " ", el("small", {}, LIFT_TYPE[lift.type ?? ""] ?? "")],
  );
  const slopes = part(
    (d) => d.slopes ?? [],
    (slope) => {
      const colour = DIFFICULTIES[slope.difficulty ?? ""]?.[1];
      return [colour ? el("span", { class: "diff", style: `--c:${colour}` }) : "", nameOf(slope)];
    },
  );
  /** @param {string} title @param {{ closed: number, rows: HTMLElement[] }} p @param {boolean} unfolded */
  const fold = (title, p, unfolded) =>
    p.rows.length
      ? el(
          "details",
          unfolded ? { open: "" } : {},
          el("summary", {}, title, " ", el("span", { class: "count" }, String(p.closed))),
          el("ul", { class: "by-resort" }, ...p.rows),
        )
      : "";
  if (!lifts.rows.length && !slopes.rows.length) return null;
  return el(
    "section",
    { class: "card not-running" },
    el("h2", {}, t("Not running today")),
    fold(t("Lifts"), lifts, true),
    fold(t("Slopes"), slopes, false),
  );
}

// The resorts' snow, the forecast's new snow and the lifts' hours, a row each, the most snow first.
/** @param {IndexResort[]} members @param {Map<string, Resort>} reports @param {Map<string, ResortWeather>} weather */
function snowCard(members, reports, weather) {
  const open = members.filter((r) => statusKey(r) === "open");
  if (!open.length) return null;
  const cm = (/** @type {number | null | undefined} */ v) => (present(v) ? `${v} cm` : "–");
  /** @param {IndexResort} r */
  const hours = (r) => {
    const report = reports.get(resortKey(r));
    // On the day of the report: its hours can be for that day alone.
    const held = report?.hours ? hoursOn(report.hours, report.fetched_at.slice(0, 10)) : null;
    return (held ?? []).flatMap((s) => (s.from && s.to ? `${s.from}–${s.to}` : [])).join(", ") || "–";
  };
  /** @param {IndexResort} r */
  const week = (r) => {
    const w = weather.get(resortKey(r));
    return w?.points.length ? cm(weekSnow(defaultPoint(w))) : "–";
  };
  /** @type {[string, (r: IndexResort) => HTMLElement | string][]} */
  const columns = [
    [t("Mountain"), (r) => cm(r.snow.mountain_cm)],
    [t("Valley"), (r) => cm(r.snow.valley_cm)],
    [t("Fresh"), (r) => (r.snow.fresh_cm ? el("span", { class: "fresh" }, `+${r.snow.fresh_cm} cm`) : "–")],
    [t("Forecast, 7 days"), week],
    [t("Lifts today"), hours],
  ];
  const rows = [...open].sort((a, b) => (b.snow.mountain_cm ?? -1) - (a.snow.mountain_cm ?? -1));
  return el(
    "section",
    { class: "card area-snow" },
    el("h2", {}, t("Snow and hours by resort")),
    el(
      "div",
      { class: "scroll" },
      el(
        "table",
        {},
        el(
          "thead",
          {},
          el(
            "tr",
            {},
            el("th", { scope: "col" }, t("Resort")),
            ...columns.map(([title]) => el("th", { scope: "col" }, title)),
          ),
        ),
        el(
          "tbody",
          {},
          ...rows.map((r) =>
            el(
              "tr",
              {},
              el("th", { scope: "row" }, el("a", { href: resortPage(r) }, r.name)),
              ...columns.map(([, value]) => el("td", {}, value(r))),
            ),
          ),
        ),
      ),
    ),
    weather.size
      ? el(
          "p",
          { class: "meta credit" },
          el("a", { href: "https://open-meteo.com/", rel: "noopener" }, t("Weather data by Open-Meteo.com")),
        )
      : "",
  );
}

// The forecast of one of the area's resorts, as on its page, and a button for each to see its own.
/** @param {IndexResort[]} members in order @param {HTMLElement} card */
async function forecasts(members, card) {
  const body = el("section", { class: "weather" });
  let asked = 0;
  /** @param {IndexResort} r */
  const choose = async (r) => {
    const mine = ++asked;
    const drawn = el("section", { class: "weather" });
    await weatherCard(r, drawn);
    // Another resort chosen meanwhile.
    if (mine === asked) body.replaceChildren(...drawn.childNodes);
  };
  const buttons = members.map((r) => {
    const button = el("button", { type: "button", "aria-pressed": "false" }, r.name);
    button.addEventListener("click", () => {
      for (const other of buttons) other.setAttribute("aria-pressed", String(other === button));
      choose(r).catch(() => body.replaceChildren(el("p", { class: "empty" }, "–")));
    });
    return button;
  });
  await choose(members[0]);
  buttons[0].setAttribute("aria-pressed", "true");
  card.replaceChildren(el("div", { class: "choose", role: "group", "aria-label": t("Resort") }, ...buttons), body);
  card.hidden = false;
}

// A resort's lifts and slopes in the list, each over a bar of how much of it is open (empty unless the resort is):
// two columns that line up from one resort to the next.
/** @param {IndexResort} r */
function memberStats(r) {
  const open = statusKey(r) === "open";
  const { lifts, slopes } = r;
  /** @param {string} text @param {number | null | undefined} part @param {number | null | undefined} whole */
  const stat = (text, part, whole) =>
    el("div", { class: "stat" }, el("span", { class: "n" }, text), meter(open ? part : 0, whole));
  const liftsText = lifts?.total ? t("{n} lifts", { n: open ? pair(lifts.open, lifts.total) : lifts.total }) : "–";
  const slopesText = slopes?.total_km
    ? open
      ? kmPair(slopes)
      : t("{km} km of slopes", { km: slopes.total_km })
    : slopes?.total
      ? t("{n} slopes", { n: open ? pair(slopes.open, slopes.total) : slopes.total })
      : "–";
  return [
    stat(liftsText, lifts?.open, lifts?.total),
    slopes?.total_km
      ? stat(slopesText, slopes.open_km, slopes.total_km)
      : stat(slopesText, slopes?.open, slopes?.total),
  ];
}

// A pass's resorts, the open ones first and the most open slopes first (as the resort page's group cards and the apps).
/** @param {Groups["groups"][string]} group @param {Map<string, IndexResort>} resorts */
function memberCard(group, resorts) {
  const ordered = orderedMembers(group.members, resorts);
  const main = mainCountry(group.members, ordered[0]?.split("/")[0] ?? "");
  const known = ordered.map((key) => resorts.get(key)).filter((r) => r !== undefined);
  const items = ordered.map((key) => {
    const [country, id] = key.split("/");
    const r = resorts.get(key);
    const status = r ? statusKey(r) : "no_report";
    const flag =
      country === main
        ? ""
        : el("span", { class: "flag", "data-country": country, title: countryName(country), role: "img" });
    if (flag) flag.setAttribute("aria-label", countryName(country));
    return el(
      "li",
      {},
      el("span", {
        class: "dot",
        style: `--c:${STATUS_COLORS[status]}`,
        title: STATUS_LABELS[status],
        role: "img",
        "aria-label": STATUS_LABELS[status],
      }),
      el(
        "div",
        { class: "who" },
        el("div", { class: "name" }, el("a", { href: resortPage({ country, id }) }, r?.name ?? id), flag),
        el("div", { class: "meta" }, capitalized(STATUS_LABELS[status])),
      ),
      ...(r ? memberStats(r) : []),
    );
  });
  return el(
    "section",
    { class: "card group-members" },
    el("h2", {}, t("Where to ski today")),
    // A ranking, the most open first.
    el("ol", { class: "members" }, ...items),
    known.length > 1
      ? el(
          "a",
          { class: "compare-members", href: comparePage(known.slice(0, 4).map(resortKey)) },
          known.length > 4 ? t("Compare the first four →") : t("Compare them side by side →"),
        )
      : "",
  );
}

// Lifts by type and slopes by difficulty across the group, from the reports that give them.
/** @param {Map<string, Resort>} reports */
function breakdown(reports) {
  /**
   * @param {(r: Resort) => Record<string, { open?: number | null, total?: number | null }> | null | undefined} of
   * @returns {Map<string, { open: number, total: number }>}
   */
  const add = (of) => {
    const sums = new Map();
    for (const r of reports.values()) {
      const counts = of(r);
      if (!counts) continue;
      const open = statusKey(r) === "open";
      for (const [key, c] of Object.entries(counts)) {
        const s = sums.get(key) ?? { open: 0, total: 0 };
        s.open += open ? (c.open ?? 0) : 0;
        s.total += c.total ?? 0;
        sums.set(key, s);
      }
    }
    return sums;
  };
  const parts = [];
  const lifts = add((r) => r.lifts_by_type);
  if (lifts.size) {
    const rows = [...lifts]
      .sort((a, b) => b[1].total - a[1].total)
      .flatMap(([type, c]) => [
        el("span", {}, LIFT_TYPES[type] ?? label(type)),
        el("span", { class: "n" }, pair(c.open, c.total)),
        meter(c.open, c.total),
      ]);
    parts.push(el("div", {}, el("h2", {}, t("Lifts by type")), el("div", { class: "bars" }, ...rows)));
  }
  const slopes = add((r) => r.slopes_by_difficulty);
  if (slopes.size) {
    const order = Object.keys(DIFFICULTIES);
    const rank = (key) => (order.includes(key) ? order.indexOf(key) : order.length);
    const rows = [...slopes]
      .sort((a, b) => rank(a[0]) - rank(b[0]))
      .flatMap(([difficulty, c]) => {
        const [name, colour] = DIFFICULTIES[difficulty] ?? [label(difficulty), "var(--muted)"];
        return [
          el("span", {}, el("span", { class: "diff", style: `--c:${colour}` }), name),
          el("span", { class: "n" }, pair(c.open, c.total)),
          meter(c.open, c.total),
        ];
      });
    parts.push(el("div", {}, el("h2", {}, t("Slopes by difficulty")), el("div", { class: "bars" }, ...rows)));
  }
  return parts.length ? el("section", { class: "card breakdown" }, ...parts) : null;
}

// The season so far: open lifts and km across the group, a point a day, from the members' history files. Each resort
// counts by its day's run with the most lifts open (one in the evening finds them stopped), or its last day's before
// that (a run missed); its open lifts and km only while open.
// The season starts on 1 September (glaciers open in the autumn), and ends with the day of the latest run.
/** @param {Groups["groups"][string]} group @param {HTMLElement} container @param {string} until the latest run */
async function seasonCharts(group, container, until) {
  const histories = (
    await Promise.all(
      group.members.map(async (key) => {
        const [country, id] = key.split("/");
        const response = await fetch(historyPath({ country, id }), { cache: "no-cache" });
        return response.ok ? /** @type {ResortHistory} */ (await response.json()).runs : null;
      }),
    )
  ).filter((runs) => runs !== null);
  const day = (/** @type {string | Date} */ time) =>
    new Date(time).toLocaleDateString("en-CA", { timeZone: "Europe/Vienna" });
  const now = new Date(until);
  const start = new Date(Date.UTC(now.getUTCMonth() < 8 ? now.getUTCFullYear() - 1 : now.getUTCFullYear(), 8, 1, 12));
  /** @type {string[]} */
  const days = [];
  // By date, not time: the morning run (07:40 UTC) is before the 12:00 these days are counted at.
  for (let d = start; day(d) <= day(now); d = new Date(d.getTime() + 864e5)) days.push(day(d));
  // Per resort, its values by day (the day's run with the most lifts open, the later of two as many).
  const byDay = histories.map((runs) => {
    /** @type {Map<string, { lifts: number, km: number | null }>} */
    const values = new Map();
    runs.time.forEach((time, i) => {
      const open = runs.status[i] === "open";
      const lifts = open ? (runs.lifts_open[i] ?? 0) : 0;
      if (lifts < (values.get(day(time))?.lifts ?? 0)) return;
      values.set(day(time), {
        lifts,
        km: open ? (runs.slopes_open_km[i] ?? null) : 0,
      });
    });
    return values;
  });
  /** @type {{ t: Date, v: number | null }[]} */
  const lifts = [];
  /** @type {{ t: Date, v: number | null }[]} */
  const km = [];
  /** @type {({ lifts: number, km: number | null } | undefined)[]} */
  const last = byDay.map(() => undefined);
  for (const d of days) {
    for (const [i, values] of byDay.entries()) last[i] = values.get(d) ?? last[i];
    const known = last.filter((v) => v !== undefined);
    const time = new Date(`${d}T12:00:00Z`);
    lifts.push({ t: time, v: known.length ? known.reduce((n, v) => n + v.lifts, 0) : null });
    const kms = known.map((v) => v.km);
    km.push({ t: time, v: known.length && kms.every(present) ? kms.reduce((n, v) => n + (v ?? 0), 0) : null });
  }
  // From the first day any resort has a run.
  const first = lifts.findIndex((p) => present(p.v));
  if (first < 0) return container.replaceChildren(el("p", { class: "empty" }, t("Not enough runs yet.")));
  container.replaceChildren(
    chart(t("Open lifts"), "", "var(--open)", lifts.slice(first)),
    chart(t("Open slopes (km)"), "km", "var(--open)", km.slice(first)),
  );
}

// The group's resorts on the map: their areas' outlines and pistes, and a dot in each resort's colour, to its page.
/** @param {IndexResort[]} members @param {HTMLElement} container @param {boolean} linked */
async function areaMap(members, container, linked) {
  container.classList.add("loading");
  const loader = liftLoader();
  container.append(loader);
  const loading = loadSki();
  const view = loading.then((ski) => {
    const bounds = new maplibregl.LngLatBounds();
    for (const r of members) {
      const area = ski?.resorts.get(resortKey(r));
      if (area) bounds.extend(geometryBounds(area.geometry));
      else if (r.location) bounds.extend([r.location.lon, r.location.lat]);
    }
    return bounds.isEmpty()
      ? { center: [11.9, 47.25], zoom: 6 }
      : // Room on the right for the names, which start at the dots.
        { bounds, fitBoundsOptions: { padding: { top: 40, bottom: 40, left: 40, right: 170 }, maxZoom: 13 } };
  });
  const [map, ski] = await Promise.all([
    baseMap(
      container,
      view.then((v) => ({ ...v, scrollZoom: false })),
      { controls: "top-right" },
    ),
    loading,
  ]);
  map.once("click", () => map.scrollZoom.enable());
  const areas = members.map((r) => ski?.resorts.get(resortKey(r))).filter((area) => area !== undefined);
  if (areas.length) {
    map.addSource("areas", { type: "geojson", data: { type: "FeatureCollection", features: areas } });
    map.addLayer(
      {
        id: "areas",
        type: "line",
        source: "areas",
        paint: { "line-color": cssColor("--boundary"), "line-width": 2, "line-dasharray": [3, 2] },
      },
      firstLabel(map),
    );
  }
  const pistes = addPistes(map, ski, {
    // The group's resorts strong, their neighbours faded, as the resort page's map does with its resort.
    highlight: members.map(resortKey),
    names: new Map(members.map((r) => [resortKey(r), r.name])),
    // From the zoom the map opens at, down to 10: a large pass's whole map would be many tiles.
    // A linked area is small enough for 8.
    minZoom: Math.max(linked ? 8 : 10, Math.min(SKI_MIN_ZOOM, Math.floor(map.getZoom()))),
  });
  for (const r of members) {
    const point = skiPoint(r, ski);
    if (!point) continue;
    const status = statusKey(r);
    const marker = el(
      "a",
      {
        class: "area-marker",
        href: resortPage(r),
        title: `${r.name}: ${STATUS_LABELS[status]}`,
        style: `--c:${STATUS_COLORS[status]}`,
      },
      el("span", { class: "dot" }),
      el("span", { class: "name" }, r.name),
    );
    new maplibregl.Marker({ element: marker, anchor: "left", offset: [-7, 0] }).setLngLat(point).addTo(map);
    // MapLibre makes a marker a button named "Map marker": this one stays a link, named by its resort and status.
    marker.removeAttribute("role");
    marker.setAttribute("aria-label", `${r.name}: ${STATUS_LABELS[status]}`);
  }
  const drawn = pistes.then(() => !map.loaded() && new Promise((resolve) => map.once("idle", resolve)));
  await Promise.race([drawn, new Promise((resolve) => setTimeout(resolve, 4000))]);
  container.classList.remove("loading");
  loader.remove();
}

// The other groups that share resorts with this one: the pass a linked area is part of (Sella Ronda in Dolomiti
// Superski), or the linked areas inside a pass.
/** @param {string} id @param {Groups["groups"]} groups */
function relatedCard(id, groups) {
  const own = new Set(groups[id].members);
  const related = Object.entries(groups)
    .filter(([other]) => other !== id)
    .map(([other, g]) => ({ other, g, shared: g.members.filter((key) => own.has(key)).length }))
    .filter(({ shared }) => shared)
    .sort((a, b) => b.shared - a.shared);
  if (!related.length) return null;
  return el(
    "section",
    { class: "card group" },
    el("h2", {}, t("Related areas")),
    el(
      "ul",
      { class: "members" },
      ...related.map(({ other, g, shared }) =>
        el(
          "li",
          {},
          el(
            "div",
            {},
            el("div", { class: "name" }, el("a", { href: areaPage(other) }, g.name)),
            el(
              "div",
              { class: "meta numbers" },
              `${g.kind === "linked" ? t("Linked ski area") : t("Ski region")} · ${t("{n} of these resorts", { n: shared })}`,
            ),
          ),
        ),
      ),
    ),
  );
}

// The pages the resorts' reports were built from, as on the resort page: each page once.
/** @param {IndexResort[]} members in the order the list shows them */
function sourcesCard(members) {
  /** @type {[string, "conditions" | "resort_info"][]} */
  const kinds = [
    [t("Current conditions"), "conditions"],
    [t("Resort information"), "resort_info"],
  ];
  const parts = kinds.flatMap(([title, kind], i) => {
    /** @type {Map<string, SourceRef>} */
    const pages = new Map(members.flatMap((r) => r.source_details[kind].map((ref) => [ref.url, ref])));
    if (!pages.size) return [];
    return [
      el("div", i ? { class: "meta", style: "margin-top:12px" } : { class: "meta" }, title),
      el("ul", { class: "sources" }, ...[...pages.values()].map((ref) => sourceItem(ref))),
    ];
  });
  return parts.length ? el("section", { class: "card data" }, el("h2", {}, t("Sources")), ...parts) : null;
}

// What a page built at build time carries for the browser: the group, its resorts from the index, and the time of
// the index, for the map and the charts; or null on area.html?g=…, which draws it all.
/** @returns {{ id: string, group: Groups["groups"][string], members: IndexResort[], generated_at: string } | null} */
function builtWith() {
  const data = document.getElementById("area-data");
  return data ? JSON.parse(data.textContent ?? "null") : null;
}

// The page for the group id, but for the map and the charts: their boxes, and what they're drawn from. Null when
// there's no such group (the page then says so).
/** @param {string} id */
async function draw(id) {
  page.replaceChildren(liftLoader());
  const [groups, index] = await Promise.all([loadGroups(), loadIndex()]);
  const group = groups[id];
  if (!group) {
    fail(t("There's no such ski area."));
    return null;
  }
  /** @type {Map<string, IndexResort>} */
  const resorts = new Map(
    index.resorts.filter((r) => group.members.includes(resortKey(r))).map((r) => [resortKey(r), r]),
  );
  const members = [...resorts.values()];
  // The members' changes of the last days; without them, no card.
  const recent = await loadRecent([...new Set(members.map((r) => r.country))]).catch(() => null);
  // The members' own reports: their lifts by type and slopes by difficulty. A missing one is left out.
  /** @type {Map<string, Resort>} */
  const reports = new Map(
    (
      await Promise.all(
        members.map(async (r) => {
          const response = await fetch(resortPath(r), { cache: "no-cache" });
          return response.ok ? /** @type {[string, Resort]} */ ([resortKey(r), await response.json()]) : null;
        }),
      )
    ).filter((entry) => entry !== null),
  );

  const linked = group.kind === "linked";
  const ordered = orderedMembers(group.members, resorts).flatMap((key) => resorts.get(key) ?? []);
  /** @type {Map<string, ResortDetails>} */
  const details = new Map();
  /** @type {Map<string, ResortWeather>} */
  const weather = new Map();
  if (linked) {
    const read = async (/** @type {string} */ path) => {
      const response = await fetch(path, { cache: "no-cache" }).catch(() => null);
      return response?.ok ? await response.json() : null;
    };
    await Promise.all(
      ordered.flatMap((r) => {
        const file = reports.get(resortKey(r))?.details;
        return [
          file ? read(`/${file}`).then((d) => d && details.set(resortKey(r), d)) : null,
          read(weatherPath(r)).then((w) => w && weather.set(resortKey(r), w)),
        ];
      }),
    );
  }

  const mapBox = el("div", { id: "map", role: "region", "aria-label": t("Map of {name}", { name: group.name }) });
  const chartsBox = el("div", { class: "charts" }, liftLoader({ small: true }));
  page.replaceChildren(
    header(group, members, index),
    el(
      "div",
      { class: "layout" },
      linked ? areaStrip(id, group, resorts) : "",
      el(
        "div",
        { class: "stack" },
        tiles(group, members),
        ...(linked
          ? [closedCard(ordered, details), el("section", { class: "card area-weather", hidden: "" })]
          : [memberCard(group, resorts)]
        ).filter((card) => card !== null),
        ...[
          recent &&
            recentCard(
              recent.events.filter((e) => e.what !== "list"),
              resorts,
              { link: "today.html", linkText: t("Every resort's changes today →") },
            ),
        ].filter((card) => card !== null && card !== undefined),
        ...[breakdown(reports), linked ? snowCard(ordered, reports, weather) : null].filter((card) => card !== null),
        el("section", { class: "card" }, el("h2", {}, t("This season")), chartsBox),
      ),
      el(
        "aside",
        { class: "side" },
        el(
          "div",
          { class: "map-box" },
          linked ? map3dLink(`3d.html?g=${id}`, t("See the whole area in 3D")) : "",
          mapBox,
          el("a", { class: "map-link", href: "map.html" }, t("Map of all resorts →")),
        ),
        ...[relatedCard(id, groups)].filter((card) => card !== null),
        ...(group.website
          ? [
              el(
                "section",
                { class: "card" },
                el("h2", {}, t("Official website")),
                el("a", { class: "external", href: group.website, rel: "noopener" }, group.website),
              ),
            ]
          : []),
        ...[sourcesCard(ordered)].filter((card) => card !== null),
      ),
    ),
  );
  return { id, group, members, generated_at: index.generated_at, mapBox, chartsBox };
}

// The map and the charts, in their boxes on the page.
/**
 * @param {{ group: Groups["groups"][string], members: IndexResort[], generated_at: string }} data
 * @param {HTMLElement} mapBox @param {HTMLElement} chartsBox
 */
function drawLive({ group, members, generated_at }, mapBox, chartsBox) {
  areaMap(members, mapBox, group.kind === "linked").catch(() => {
    mapBox.classList.remove("loading");
    mapBox.replaceChildren(el("p", { class: "empty" }, t("The map could not load.")));
  });
  const weatherBox = /** @type {HTMLElement | null} */ (page.querySelector(".area-weather"));
  if (weatherBox) {
    const resorts = new Map(members.map((r) => [resortKey(r), r]));
    const ordered = orderedMembers(group.members, resorts).flatMap((key) => resorts.get(key) ?? []);
    forecasts(ordered, weatherBox).catch(() => weatherBox.remove());
  }
  seasonCharts(group, chartsBox, generated_at).catch((error) =>
    chartsBox.replaceChildren(el("p", { class: "empty" }, t("No history ({message}).", error))),
  );
}

// The page drawn in Node (scripts/areas.mjs), as HTML, and what the browser needs of the data, or null.
/** @param {string} id */
export async function prerender(id) {
  const drawn = await draw(id);
  if (!drawn) return null;
  const { group, members, generated_at } = drawn;
  return { html: page.innerHTML, data: { id, group, members, generated_at } };
}

async function show() {
  const built = builtWith();
  if (built) {
    // Drawn already: what the page does in the browser, and the map and the charts.
    page.querySelector(".pill.back")?.replaceWith(backLink());
    const menu = page.querySelector(".updated-menu");
    if (menu) closeOnOutside(/** @type {HTMLDetailsElement} */ (menu));
    const mapBox = /** @type {HTMLElement} */ (page.querySelector("#map"));
    const chartsBox = /** @type {HTMLElement} */ (page.querySelector(".charts"));
    return drawLive(built, mapBox, chartsBox);
  }
  const id = requested();
  if (!id) return fail(t("No ski area given."));
  const drawn = await draw(id);
  if (!drawn) return;
  // area?g=…: the group's own page instead.
  if (!location.pathname.includes("/area/")) return moveTo(areaPage(id));
  document.title = `${drawn.group.name} – LiftRadar`;
  drawLive(drawn, drawn.mapBox, drawn.chartsBox);
}

// The resort pages' back link returns here, called by the heading (the area's name).
rememberBack(() => document.querySelector("main h1")?.textContent?.trim() || t("All resorts"));
if (!PRERENDERING) show().catch((error) => fail(t("Could not load the ski area ({message}).", error)));
