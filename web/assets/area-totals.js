// A linked ski area's resorts added up as if they were one: its counts on its own page (area.js), and all of it for a
// column of the comparison (compare.js).

import { present } from "./format.js";
import { kmApprox, openTotals, statusKey } from "./status.js";

/** @import { Elevations, Profile } from "./compare.js" */

// Lifts by type and slopes by difficulty across the group, from the reports that give them, as one resort's counts; the
// km only when every resort that has such slopes gives theirs.
/** @param {Iterable<Resort>} reports @returns {Pick<Resort, "lifts_by_type" | "slopes_by_difficulty">} */
export function addedCounts(reports) {
  const list = [...reports];
  /** @param {(r: Resort) => Record<string, any> | null | undefined} of */
  const add = (of) => {
    /** @type {Record<string, any>} */
    const sums = {};
    for (const r of list) {
      const open = statusKey(r) === "open";
      for (const [key, c] of Object.entries(of(r) ?? {})) {
        sums[key] ??= { open: 0, total: 0, open_km: 0, total_km: 0, open_km_estimated: false };
        const s = sums[key];
        s.open += open ? (c.open ?? 0) : 0;
        s.total += c.total ?? 0;
        const km = open ? c.open_km : 0;
        s.open_km = present(s.open_km) && present(km) ? Math.round((s.open_km + km) * 10) / 10 : null;
        s.total_km = present(s.total_km) && present(c.total_km) ? s.total_km + c.total_km : null;
        s.open_km_estimated ||= Boolean(c.open_km_estimated);
      }
    }
    return Object.keys(sums).length ? sums : null;
  };
  return { lifts_by_type: add((r) => r.lifts_by_type), slopes_by_difficulty: add((r) => r.slopes_by_difficulty) };
}

/** @template T @param {T[]} list @param {(item: T) => number | null | undefined} of the one with the most */
const most = (list, of) =>
  list.filter((item) => present(of(item))).toSorted((a, b) => Number(of(b)) - Number(of(a)))[0];

// The area as a resort of the index: open while any of its resorts is, its lifts, slopes and km summed, the most snow
// and the highest avalanche danger of them, in their middle, and checked when the first of them was. Its km only where
// enough of them give theirs (openTotals).
/** @param {string} id @param {string} name @param {IndexResort[]} members at least one @returns {IndexResort} */
export function areaAsResort(id, name, members) {
  const s = openTotals(members);
  const snow = (/** @type {"mountain_cm" | "valley_cm" | "fresh_cm"} */ key) =>
    most(members, (r) => r.snow[key])?.snow[key] ?? null;
  const places = members.flatMap((r) => r.location ?? []);
  const middle = (/** @type {"lat" | "lon"} */ key) => places.reduce((sum, p) => sum + p[key], 0) / places.length;
  const passes = new Set(members.map((r) => r.ski_region ?? null));
  const sources = (/** @type {"conditions" | "resort_info"} */ key) => members.flatMap((r) => r.source_details[key]);
  return {
    ...members[0],
    id,
    name,
    aliases: [],
    region: [...new Set(members.map((r) => r.region).filter(Boolean))].join(", "),
    status: s.open ? "open" : members.some((r) => statusKey(r) === "closed") ? "closed" : "no_report",
    checked_at: members.map((r) => r.checked_at).toSorted((a, b) => Date.parse(a) - Date.parse(b))[0],
    location: places.length ? { ...places[0], lat: middle("lat"), lon: middle("lon") } : null,
    lifts: s.lifts ? { ...members[0].lifts, open: s.liftsOpen, total: s.lifts } : null,
    slopes:
      s.slopes || s.km
        ? {
            ...members[0].slopes,
            open: s.slopesOpen,
            total: s.slopes,
            open_km: s.kmFull ? Math.round(s.kmOpen * 10) / 10 : null,
            total_km: s.km,
            open_km_estimated: Boolean(kmApprox(s, 0)),
          }
        : null,
    snow: {
      ...members[0].snow,
      mountain_cm: snow("mountain_cm"),
      valley_cm: snow("valley_cm"),
      fresh_cm: snow("fresh_cm"),
    },
    avalanche: most(members, (r) => r.avalanche?.danger_level)?.avalanche ?? null,
    linked_area: undefined,
    // The pass all of them are on.
    ski_region: passes.size === 1 ? ([...passes][0] ?? undefined) : undefined,
    source_details: {
      ...members[0].source_details,
      conditions: sources("conditions"),
      resort_info: sources("resort_info"),
    },
  };
}

// Its resorts' runs in one history: the fetcher reads them all in the same run, so a time has the lifts open at once in
// all of them. Only what the season's rows read.
/** @param {(ResortHistory | null)[]} histories
 * @returns {{ runs: Pick<ResortHistory["runs"], "time" | "status" | "lifts_open"> } | null} */
export function addedHistory(histories) {
  /** @type {Map<string, { open: boolean, lifts: number | null }>} */
  const runs = new Map();
  for (const h of histories) {
    if (!h) continue;
    const { time, status, lifts_open } = h.runs;
    time.forEach((at, i) => {
      const run = runs.get(at) ?? { open: false, lifts: null };
      runs.set(at, run);
      if (status[i] !== "open") return;
      // One said to be open with no lift running isn't, as for a resort (seasonOf).
      if (lifts_open[i] !== 0) run.open = true;
      if (present(lifts_open[i])) run.lifts = (run.lifts ?? 0) + Number(lifts_open[i]);
    });
  }
  if (!runs.size) return null;
  const time = [...runs.keys()].toSorted((a, b) => Date.parse(a) - Date.parse(b));
  const at = time.map((key) => /** @type {{ open: boolean, lifts: number | null }} */ (runs.get(key)));
  return {
    runs: { time, status: at.map((run) => (run.open ? "open" : "closed")), lifts_open: at.map((run) => run.lifts) },
  };
}

/** @param {(Record<string, number> | undefined)[]} all */
function added(all) {
  /** @type {Record<string, number>} */
  const sums = {};
  for (const one of all) for (const [key, km] of Object.entries(one ?? {})) sums[key] = (sums[key] ?? 0) + km;
  return sums;
}

/** @param {(Profile | undefined)[]} all @returns {Profile | undefined} */
function addedProfile(all) {
  const known = all.filter((p) => p !== undefined);
  if (!known.length) return undefined;
  const km = known.reduce((sum, p) => sum + p.km, 0);
  const mean = (/** @type {(p: Profile) => number} */ of) =>
    Math.round(known.reduce((sum, p) => sum + of(p) * p.km, 0) / (km || 1));
  const sloping = known.flatMap((p) => p.gradient ?? []);
  return {
    min: known.map((p) => p.min).toSorted((a, b) => a[2] - b[2])[0],
    max: known.map((p) => p.max).toSorted((a, b) => b[2] - a[2])[0],
    mean: mean((p) => p.mean),
    km,
    km_by_band: added(known.map((p) => p.km_by_band)),
    ...(known.some((p) => p.km_by_aspect) ? { km_by_aspect: added(known.map((p) => p.km_by_aspect)) } : {}),
    ...(sloping.length
      ? {
          gradient: {
            max: Math.max(...sloping.map((g) => g.max)),
            km_by_band: added(sloping.map((g) => g.km_by_band)),
          },
        }
      : {}),
  };
}

// For ski tiles from before they had the areas' own (`areas` in elevations.json): what its resorts' add up to, without
// the medians, which only all their lines together give.
/** @param {(Elevations | undefined)[]} all @returns {Elevations | null} */
export function addedElevations(all) {
  const lifts = addedProfile(all.map((e) => e?.lifts));
  const runs = addedProfile(all.map((e) => e?.runs));
  return lifts || runs ? { ...(lifts ? { lifts } : {}), ...(runs ? { runs } : {}) } : null;
}
