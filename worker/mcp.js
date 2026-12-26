// The MCP server at https://liftradar.eu/mcp (DEVELOPMENT.md "MCP"), for AI assistants: a few tools over the same JSON
// files the site and the API serve. The rest of the site stays static: wrangler.jsonc sends only /mcp here
// (assets.run_worker_first), and the tools read the files from the assets (env.ASSETS), so they always match
// the site's data. Stateless: every request gets a new server, with no sessions to keep.
// The Worker's script also answers /webhooks/ (worker/webhooks.js and subscribe.js, DEVELOPMENT.md "Webhooks").

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { CfWorkerJsonSchemaValidator } from "@modelcontextprotocol/sdk/validation/cfworker";
import { z } from "zod";
import { handleSubscriptions } from "./subscribe.js";
import { changeEntry, handleDispatch } from "./webhooks.js";

/** @typedef {import("./webhooks.js").WebhookEnv} Env */
/** @typedef {import("../types/index").SnowConditionsForAllResorts} Index */
/** @typedef {import("../types/index").IndexResort} IndexResort */
/** @typedef {import("../types/history").PastRunsOfOneResortForGraphs} ResortHistory */
/** @typedef {import("../types/stats").DailyTotalsPerCountryAndRegion} Stats */
/** @typedef {import("../types/groups").GroupsOfResortsListedSeparately} Groups */
/** @typedef {import("../types/resort-details").ExperimentalEveryLiftAndSlopeOfOneResort} Details */
/** @typedef {import("../types/resort-weather").ExperimentalTheWeatherForecastForOneResort} Weather */
/** @typedef {import("../types/lift-history").ExperimentalWhenEachLiftOfOneResortOpenedAndClosed} LiftHistory */
/** @typedef {import("../types/changes-day").ChangesDay} ChangesDay */
/** @typedef {import("../types/changes-day").ChangesEvent} ChangesEvent */
/** @typedef {import("../types/changes-days").ChangesDays} ChangesDays */

const INSTRUCTIONS = `LiftRadar: ski and snowboard conditions at ski resorts across Europe (which are open, ski lifts and slopes \
running, the snow report, avalanche danger), from the resorts' own reports, updated three times a day \
(about 08:20, 09:40 and 13:40 CET; avalanche bulletins also about 19:10), and Open-Meteo's weather forecast for each (get_resort_weather). null means the source doesn't publish the value; status is open, closed or \
no_report. Times are ISO 8601 with the Central European offset (+01:00, +02:00 in summer), the forecast's with the resort's own. LiftRadar is not an official source: reports can be late or \
wrong, so tell users to check the resort's own website before they go. What the values mean: \
https://liftradar.eu/about.html. Start with search_resorts: its country and id address a resort in the other tools.`;

// Browser-based clients (the MCP Inspector, web apps) call from other origins, as with the JSON files.
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Accept, Mcp-Protocol-Version, Mcp-Session-Id, Last-Event-ID",
  "Access-Control-Expose-Headers": "Mcp-Session-Id, Mcp-Protocol-Version",
  "Access-Control-Max-Age": "86400",
};

// Links to the resorts' pages, the same from liftradar.liftradar.workers.dev or wrangler dev.
const SITE = "https://liftradar.eu";

const READ_ONLY = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };

const country = z
  .string()
  .regex(/^[a-z]{2}$/)
  .describe("ISO country code in lower case, e.g. at, ch, fr");
const resortId = z
  .string()
  .regex(/^[a-z0-9-]+$/)
  .describe("The resort's id from search_resorts, e.g. hintertux");

export default {
  /**
   * @param {Request} request
   * @param {Env} env
   */
  async fetch(request, env) {
    const url = new URL(request.url);
    // The webhooks (DEVELOPMENT.md "Webhooks"): the dispatch, called by pages.yml after each deploy (webhooks.js), and
    // subscribing at the address we give out (subscribe.js). Any other /webhooks/ address is a missing file.
    if (url.pathname === "/webhooks/dispatch") return handleDispatch(request, env);
    if (url.pathname.startsWith("/webhooks/")) {
      const [part, ...rest] = url.pathname.slice("/webhooks/".length).split("/");
      return (await handleSubscriptions(request, env, part, rest)) ?? env.ASSETS.fetch(request);
    }
    if (url.pathname !== "/mcp") return env.ASSETS.fetch(request);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
    // Someone opening the address in a browser: the docs.
    if (request.method === "GET" && request.headers.get("Accept")?.includes("text/html")) {
      return Response.redirect(new URL("/api#mcp", url).href, 302);
    }
    const server = createServer(env, url.origin);
    const transport = new WebStandardStreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
    });
    await server.connect(transport);
    const response = await transport.handleRequest(request);
    const headers = new Headers(response.headers);
    for (const [name, value] of Object.entries(CORS)) headers.set(name, value);
    return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
  },
};

/**
 * @param {Env} env
 * @param {string} origin
 */
function createServer(env, origin) {
  const server = new McpServer(
    { name: "liftradar", title: "LiftRadar", version: "1.0.0", websiteUrl: "https://liftradar.eu" },
    { instructions: INSTRUCTIONS, jsonSchemaValidator: new CfWorkerJsonSchemaValidator() },
  );

  /**
   * A data file, or null when there's none at that address.
   * @param {string} path
   */
  async function read(path) {
    const response = await env.ASSETS.fetch(new URL(path, origin));
    if (response.status === 404) return null;
    if (!response.ok) throw new Error(`${path}: HTTP ${response.status}`);
    return response.json();
  }

  server.registerTool(
    "search_resorts",
    {
      title: "Search ski resorts",
      description:
        "Find where to go skiing or snowboarding in Europe: ski resorts by country, status, snow depth, open ski lifts, " +
        "night skiing, sledge (toboggan) runs, name or distance from a point, with their current ski conditions: status, snow depths, open lifts and slopes " +
        "(pistes), avalanche danger, and whether they have night skiing and sledge runs (null: not known). Sorted by distance when near is given, otherwise " +
        "by mountain snow depth. Returns country and id for the other tools.",
      inputSchema: {
        country: country.optional(),
        status: z.enum(["open", "closed", "no_report"]).optional().describe("open: the resort reports lifts running"),
        name: z
          .string()
          .min(2)
          .optional()
          .describe(
            "Part of the resort's name, of another name it goes by (a village, sector or former name: Planai finds Schladming), of its region, or of its linked ski area or ski region (e.g. Dolomiti Superski); any case, accents optional",
          ),
        min_snow_cm: z.number().min(0).optional().describe("Minimum snow depth on the mountain, in cm"),
        min_lifts_open: z.number().int().min(0).optional(),
        night_skiing: z
          .boolean()
          .optional()
          .describe(
            "true: only resorts known to have night skiing (evening sessions still to come this season, not necessarily tonight: get_resort has their days and hours)",
          ),
        sled_runs: z
          .boolean()
          .optional()
          .describe(
            "true: only resorts known to have sledge (toboggan) runs, open or not: get_resort has each run's status, length and hours",
          ),
        near: z
          .object({
            lat: z.number().min(-90).max(90),
            lon: z.number().min(-180).max(180),
            radius_km: z.number().positive().max(2000).default(100),
          })
          .optional()
          .describe("Only resorts within radius_km of this point, closest first"),
        sort: z.enum(["distance", "snow", "lifts_open", "slopes_open_km", "name"]).optional(),
        limit: z.number().int().min(1).max(200).default(25),
      },
      annotations: READ_ONLY,
    },
    async ({ country, status, name, min_snow_cm, min_lifts_open, night_skiing, sled_runs, near, sort, limit }) => {
      const index = /** @type {Index} */ (await read("/json/index.json"));
      const words = name && fold(name);
      // As the site's search (resortSearchText in web/assets/format.js): its aliases and the names of its linked ski
      // area and ski region too, so "planai" finds Schladming and "3 Vallées" its resorts. Without groups.json, only the
      // resort's own names.
      const file = /** @type {Groups | null} */ (words ? await read("/json/groups.json").catch(() => null) : null);
      const groups = file?.groups ?? {};
      /** @param {IndexResort} r */
      const searched = (r) =>
        [
          r.name,
          ...(r.aliases ?? []),
          r.region,
          ...[r.linked_area, r.ski_region].map((id) => id && groups[id]?.name),
        ].join("\n");
      // The alias a name search found the resort by, when its name doesn't match.
      /** @param {IndexResort} r */
      const matchedAlias = (r) =>
        words && !fold(r.name).includes(words) ? (r.aliases ?? []).find((a) => fold(a).includes(words)) : undefined;
      let found = index.resorts
        .filter((r) => !country || r.country === country)
        .filter((r) => !status || r.status === status)
        .filter((r) => !words || fold(searched(r)).includes(words))
        .filter((r) => min_snow_cm === undefined || (r.snow.mountain_cm ?? -1) >= min_snow_cm)
        .filter((r) => min_lifts_open === undefined || (r.lifts?.open ?? -1) >= min_lifts_open)
        // The index's false is also "we don't know", so false here leaves nothing out.
        .filter((r) => !night_skiing || r.has_night_skiing)
        .filter((r) => !sled_runs || r.has_sled_runs)
        .map((r) => ({ r, km: near && r.location ? distanceKm(near, r.location) : null }))
        .filter(({ km }) => !near || (km !== null && km <= near.radius_km));
      const by = sort ?? (near ? "distance" : "snow");
      /** @type {Record<string, (a: {r: IndexResort, km: number | null}) => number | string>} */
      const keys = {
        distance: ({ km }) => km ?? Infinity,
        snow: ({ r }) => -(r.snow.mountain_cm ?? -1),
        lifts_open: ({ r }) => -(r.lifts?.open ?? -1),
        slopes_open_km: ({ r }) => -(r.slopes?.open_km ?? -1),
        name: ({ r }) => r.name,
      };
      const key = keys[by];
      found.sort((a, b) => {
        const x = key(a);
        const y = key(b);
        return typeof x === "string" ? x.localeCompare(String(y)) : x - Number(y);
      });
      const matches = found.length;
      found = found.slice(0, limit);
      return json({
        generated_at: index.generated_at,
        matches,
        shown: found.length,
        resorts: found.map(({ r, km }) => ({
          country: r.country,
          id: r.id,
          name: r.name,
          ...(matchedAlias(r) && { matched_alias: matchedAlias(r) }),
          region: r.region,
          status: r.status,
          ...(km !== null && { distance_km: Math.round(km * 10) / 10 }),
          snow_cm: r.snow,
          lifts: r.lifts,
          slopes: r.slopes,
          avalanche: r.avalanche,
          // True or null, as false in the index is also "we don't know".
          night_skiing: r.has_night_skiing || null,
          sled_runs: r.has_sled_runs || null,
          location: r.location,
          checked_at: r.checked_at,
          page: `${SITE}/resort/${r.country}/${r.id}`,
        })),
      });
    },
  );

  server.registerTool(
    "get_resort",
    {
      title: "One ski resort's report",
      description:
        "One ski resort's full snow report: status, snow depths and snow stations, ski lifts by type, slopes (pistes) by " +
        "difficulty, opening hours, night skiing and sledge (toboggan) runs where known, the avalanche bulletin, the resort's website and the reports it was built from.",
      inputSchema: { country, id: resortId },
      annotations: READ_ONLY,
    },
    async ({ country, id }) => {
      const resort = await read(`/json/${country}/${id}.json`);
      if (!resort) return notFound(country, id);
      return json({ ...resort, page: `${SITE}/resort/${country}/${id}` });
    },
  );

  server.registerTool(
    "get_resort_lifts",
    {
      title: "One ski resort's lifts and slopes",
      description:
        "Every ski lift (gondola, chairlift, drag lift) and slope (piste) of one ski resort, one by one, as its source lists them: name, status, lift type or slope " +
        "difficulty, and length, capacity and altitudes where the source gives them; map_length_m is the length on " +
        "the OpenStreetMap map where it's matched there (resorts' slopes often run longer than their map's). A slope's lit is true when the resort says it has lights, map_lit when OpenStreetMap does (null: not known; neither means it's open tonight). Only " +
        "for resorts whose source lists them one by one; get_resort has the totals for all. lifts_from_map true: the " +
        "source lists no lifts, and these are those with a name on OpenStreetMap, whose status isn't known.",
      inputSchema: {
        country,
        id: resortId,
        status: z
          .enum(["open", "closed", "preparation", "unknown"])
          .optional()
          .describe("Only lifts and slopes with this status"),
      },
      annotations: READ_ONLY,
    },
    async ({ country, id, status }) => {
      const details = /** @type {Details | null} */ (await read(`/json/${country}/${id}.details.json`));
      // Every resort the ski tiles know has a details file, with lists only when its sources give them.
      if (!details?.lifts && !details?.slopes) {
        if (!(await read(`/json/${country}/${id}.json`))) return notFound(country, id);
        return {
          isError: true,
          content: [
            {
              type: /** @type {const} */ ("text"),
              text: `${country}/${id}'s source doesn't list its lifts and slopes one by one. get_resort has its totals.`,
            },
          ],
        };
      }
      /** @param {{status: string}} item */
      const shown = (item) => !status || item.status === status;
      return json({
        country,
        id,
        fetched_at: details.fetched_at,
        updated_at: details.updated_at,
        source: details.source,
        lifts_from_map: details.lifts_from_map ?? null,
        lifts:
          details.lifts?.filter(shown).map((l) => ({
            name: l.name,
            ref: l.ref,
            type: l.type,
            status: l.status,
            length_m: l.length_m,
            map_length_m: l.map_length_m ?? null,
            capacity_per_hour: l.capacity_per_hour,
            bottom_m: l.bottom_m,
            top_m: l.top_m,
          })) ?? null,
        slopes:
          details.slopes?.filter(shown).map((s) => ({
            name: s.name,
            ref: s.ref,
            difficulty: s.difficulty,
            colour: s.colour ?? null,
            status: s.status,
            length_m: s.length_m,
            map_length_m: s.map_length_m ?? null,
            lit: s.lit ?? null,
            map_lit: s.map_lit ?? null,
          })) ?? null,
        page: `${SITE}/resort/${country}/${id}`,
      });
    },
  );

  server.registerTool(
    "get_resort_weather",
    {
      title: "One ski resort's weather forecast",
      description:
        "The weather forecast for one ski resort, at its bottom and top (and middle, in a large one), each at its " +
        "elevation: day by day the high and low, snowfall, precipitation, gusts, sunshine and freezing level, and on " +
        "request hour by hour temperature, wind and freezing level. weather_code is a WMO code. Open-Meteo's model " +
        "forecast, updated about 06:00, 12:00 and 18:00 CET, not the resort's report: get_resort has the snow measured " +
        "there. The result's attribution is the credit its licence asks for wherever the forecast is shown.",
      inputSchema: {
        country,
        id: resortId,
        days: z.number().int().min(1).max(14).default(7).describe("How many days, from today"),
        hours: z
          .number()
          .int()
          .min(0)
          .max(72)
          .default(0)
          .describe("How many hours one by one, from now; 0: only the days"),
      },
      annotations: READ_ONLY,
    },
    async ({ country, id, days, hours }) => {
      const weather = /** @type {Weather | null} */ (await read(`/json/${country}/${id}.weather.json`));
      if (!weather) {
        if (!(await read(`/json/${country}/${id}.json`))) return notFound(country, id);
        return {
          isError: true,
          content: [
            { type: /** @type {const} */ ("text"), text: `There's no current weather forecast for ${country}/${id}.` },
          ],
        };
      }
      // The file can be hours old: the hours that are over, and yesterday, are left out. Its times are local to the resort,
      // and so is today, by the offset they have.
      const now = Date.now();
      /** @param {string} date */
      const over = (date) =>
        Date.parse(`${date}T24:00:00${weather.fetched_at.match(/[+-]\d\d:\d\d$/)?.[0] ?? "Z"}`) <= now;
      return json({
        country,
        id,
        fetched_at: weather.fetched_at,
        source: weather.source,
        attribution: weather.attribution,
        license: "https://creativecommons.org/licenses/by/4.0/",
        changes: "Selected values; the days' freezing levels are LiftRadar's, from the hourly forecast.",
        points: weather.points.map((p) => ({
          name: p.name,
          lat: p.lat,
          lon: p.lon,
          elevation_m: p.elevation_m,
          days: p.days
            .filter((d) => !over(d.date))
            .slice(0, days)
            .map((d) => ({
              date: d.date,
              weather_code: d.weather_code,
              temperature_max_c: d.temperature_max_c,
              temperature_min_c: d.temperature_min_c,
              snowfall_cm: d.snowfall_cm,
              precipitation_mm: d.precipitation_mm,
              wind_gusts_max_kmh: d.wind_gusts_max_kmh,
              sunshine_h: d.sunshine_h,
              freezing_level_day_min_m: d.freezing_level_day_min_m,
              freezing_level_day_max_m: d.freezing_level_day_max_m,
              freezing_level_night_min_m: d.freezing_level_night_min_m,
            })),
          ...(hours > 0 && {
            hours: p.hours
              .filter((h) => Date.parse(h.time) + 36e5 > now)
              .slice(0, hours)
              .map((h) => ({
                time: h.time,
                temperature_c: h.temperature_c,
                weather_code: h.weather_code,
                wind_kmh: h.wind_kmh,
                freezing_level_m: h.freezing_level_m,
              })),
          }),
        })),
        page: `${SITE}/resort/${country}/${id}`,
      });
    },
  );

  server.registerTool(
    "get_resort_history",
    {
      title: "One ski resort's history",
      description:
        "The key numbers of one ski resort over the last days, one row per run (up to three a day): status, open and total " +
        "lifts and slopes, open km (slopes_open_km_estimated: our estimate from the slopes' lengths on the map) and " +
        "snow depths. Collected since 24 October 2026. Where its source lists the " +
        "lifts one by one (since 21 November 2026), lift_changes has each lift's openings and closings in those " +
        "days: its status when first listed, then each change.",
      inputSchema: {
        country,
        id: resortId,
        days: z.number().int().min(1).max(365).default(30).describe("How many days back"),
      },
      annotations: READ_ONLY,
    },
    async ({ country, id, days }) => {
      const history = /** @type {ResortHistory | null} */ (await read(`/history/${country}/${id}.json`));
      if (!history) return notFound(country, id);
      const runs = history.runs;
      const since = Date.now() - days * 86400000;
      const rows = runs.time
        .map((time, i) => ({
          time,
          status: runs.status[i],
          lifts_open: runs.lifts_open[i],
          lifts_total: runs.lifts_total[i],
          slopes_open: runs.slopes_open[i],
          slopes_total: runs.slopes_total[i],
          slopes_open_km: runs.slopes_open_km[i],
          slopes_open_km_estimated: runs.slopes_open_km_estimated?.[i] ?? false,
          mountain_cm: runs.mountain_cm[i],
          valley_cm: runs.valley_cm[i],
          fresh_cm: runs.fresh_cm[i],
        }))
        .filter((row) => Date.parse(row.time) >= since);
      // Experimental: each lift's changes, where the source lists them.
      const lifts = /** @type {LiftHistory | null} */ (
        await read(`/history/${country}/${id}.lifts.json`).catch(() => null)
      );
      const byId = new Map((lifts?.lifts ?? []).map((l) => [l.id, l]));
      const liftChanges = lifts
        ? lifts.changes.time
            .map((time, i) => {
              const lift = byId.get(lifts.changes.lift[i]);
              return {
                time,
                lift: lift?.name ?? lifts.changes.lift[i],
                ref: lift?.ref ?? null,
                type: lift?.type ?? null,
                status: lifts.changes.status[i],
              };
            })
            .filter((row) => Date.parse(row.time) >= since)
        : undefined;
      return json({ country, id, name: history.name, runs: rows, ...(liftChanges && { lift_changes: liftChanges }) });
    },
  );

  server.registerTool(
    "get_changes",
    {
      title: "What changed on a day",
      description:
        "Experimental: what changed at the ski resorts on one day (Vienna's calendar day) against the day before, as on " +
        "https://liftradar.eu/today: what is season (opened for the season), reopen, closed, closed_day (closed for " +
        "a day between open days), change (more or fewer open lifts and slopes: change, and best when it's the " +
        "season's most), list (the resort lists more or fewer lifts or slopes), snow (cm of fresh snow, from 10 cm), " +
        "new (new in LiftRadar) or lifts (the lifts that started and stopped, where the source lists them one by " +
        "one). lifts and slopes are [open, total] that day; afternoon marks what only the afternoon's read showed. With the day's totals per region against the day " +
        "before. The latest day when no day is given; days lists them all.",
      inputSchema: {
        day: z
          .string()
          .regex(/^\d{4}-\d\d-\d\d$/)
          .optional()
          .describe("YYYY-MM-DD; the latest day when left out"),
        country: country.optional(),
        region: z.string().optional().describe("Region name as in search_resorts, e.g. Tirol"),
        what: z
          .array(z.enum(["new", "season", "reopen", "closed", "closed_day", "change", "list", "snow", "lifts"]))
          .optional()
          .describe("Only these kinds of change"),
      },
      annotations: READ_ONLY,
    },
    async ({ day, country, region, what }) => {
      const list = /** @type {ChangesDays | null} */ (await read("/experimental/changes/days.json"));
      const wanted = day ?? list?.latest;
      if (!list || !wanted || !list.days.includes(wanted)) {
        return {
          isError: true,
          content: [
            {
              type: /** @type {const} */ ("text"),
              text: `No changes for ${wanted ?? "any day"}. Days with changes: ${list?.days[0] ?? "none"} to ${list?.latest ?? "none"}.`,
            },
          ],
        };
      }
      const [file, index] = await Promise.all([
        /** @type {Promise<ChangesDay>} */ (read(`/experimental/changes/${wanted}.json`)),
        /** @type {Promise<Index>} */ (read("/json/index.json")),
      ]);
      const resorts = new Map(index.resorts.map((r) => [`${r.country}/${r.id}`, r]));
      const inRegion = (/** @type {string | null | undefined} */ name) =>
        !region || name?.toLowerCase() === region.toLowerCase();
      /** @type {any[]} */
      const events = file.events.flatMap((/** @type {ChangesEvent} */ e) => {
        const r = resorts.get(`${e.c}/${e.id}`);
        if (!r || (country && e.c !== country) || !inRegion(r.region) || (what && !what.includes(e.what))) return [];
        return [changeEntry(e, r)];
      });
      return json({
        experimental: true,
        day: file.day,
        prev: file.prev,
        next: file.next,
        updated: file.updated,
        runs: file.runs,
        regions: file.regions
          .filter((/** @type {any} */ r) => (!country || r.c === country) && inRegion(r.region))
          .map(({ c, ...r }) => ({ country: c, ...r })),
        events,
        page: `${SITE}/changes/${file.day}`,
      });
    },
  );

  server.registerTool(
    "get_stats",
    {
      title: "Daily totals per country and region",
      description:
        "Daily totals over the last days, per country and region: ski resorts tracked and open, and their open lifts, " +
        "slopes and km. One row per region, with one value per day in the order of days.",
      inputSchema: {
        country: country.optional(),
        region: z.string().optional().describe("Region name as in search_resorts, e.g. Tirol"),
        days: z.number().int().min(1).max(365).default(14).describe("How many days back"),
      },
      annotations: READ_ONLY,
    },
    async ({ country, region, days }) => {
      const stats = /** @type {Stats} */ (await read("/json/stats.json"));
      const from = Math.max(0, stats.days.length - days);
      const regions = stats.regions
        .filter((r) => !country || r.country === country)
        .filter((r) => !region || r.region?.toLowerCase() === region.toLowerCase())
        .map((r) => ({
          country: r.country,
          region: r.region,
          tracked: r.tracked.slice(from),
          open: r.open.slice(from),
          lifts_open: r.lifts_open.slice(from),
          slopes_open: r.slopes_open.slice(from),
          slopes_open_km: r.slopes_open_km.slice(from),
        }));
      return json({ generated_at: stats.generated_at, days: stats.days.slice(from), regions });
    },
  );

  return server;
}

/** @param {unknown} data */
function json(data) {
  return { content: [{ type: /** @type {const} */ ("text"), text: JSON.stringify(data) }] };
}

/**
 * @param {string} country
 * @param {string} id
 */
function notFound(country, id) {
  return {
    isError: true,
    content: [
      {
        type: /** @type {const} */ ("text"),
        text: `No resort ${country}/${id}. search_resorts gives each resort's country and id.`,
      },
    ],
  };
}

// Names compared without case and marks, as the site's search does (fold() in web/assets/format.js): "bialka" finds
// "Białka Tatrzańska". The letters NFD doesn't take apart are mapped by hand.
/** @type {Record<string, string>} */
const LETTERS = { ł: "l", ø: "o", đ: "d", ß: "ss", æ: "ae", œ: "oe", ı: "i", ħ: "h", þ: "th" };
/** @param {string} text */
const fold = (text) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[łøđßæœıħþ]/g, (c) => LETTERS[c]);

/**
 * Great-circle distance in km.
 * @param {{lat: number, lon: number}} a
 * @param {{lat: number, lon: number}} b
 */
function distanceKm(a, b) {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lon - a.lon) * rad) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}
