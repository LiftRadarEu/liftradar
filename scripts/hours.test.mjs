// The timetable of the lifts' and sledge runs' hours (web/assets/hours.js).
import assert from "node:assert/strict";
import { test } from "node:test";
import { axis, dayRuns, heldOn, heldToday, hoursOn, localNow, seasonOf, span, timetable } from "../web/assets/hours.js";
import { readNights } from "./evenings.mjs";
import { readSleds, sledPage } from "./sledging.mjs";

const TODAY = "2026-12-23"; // a Wednesday
const session = (values) => ({
  kind: "day",
  days: null,
  from: "09:00",
  to: "16:00",
  starts: null,
  ends: null,
  varies: false,
  ...values,
});

test("days in a row become a run, over Sunday too", () => {
  assert.deepEqual(dayRuns(["mon", "tue", "wed", "thu", "fri"]), [["mon", "fri"]]);
  assert.deepEqual(dayRuns(["sat", "sun"]), [["sat"], ["sun"]]);
  assert.deepEqual(dayRuns(["mon", "tue", "sat", "sun"]), [["sat", "tue"]]);
  assert.deepEqual(dayRuns(["tue", "thu"]), [["tue"], ["thu"]]);
});

test("a session is held on its days, between its dates", () => {
  const tuesdays = session({ days: ["tue"], starts: "2026-12-29", ends: "2027-03-12" });
  assert.ok(heldOn(tuesdays, "2026-12-29") && !heldOn(tuesdays, "2026-12-22") && !heldOn(tuesdays, "2026-12-30"));
});

test("the hours of the report's day alone aren't the next day's", () => {
  const todays = session({ report_day: true });
  assert.ok(heldToday(todays, TODAY, TODAY) && !heldToday(todays, "2026-12-24", TODAY));
  assert.ok(heldToday(session({}), "2026-12-24", TODAY));
});

test("rows: past ones left out, the same days together, single dates in one, far ones later", () => {
  const evening = { kind: "evening", from: "18:00", to: "21:00" };
  const { now, later } = timetable(
    [
      session({ starts: "2026-12-05", ends: "2026-12-19" }),
      session({ from: "13:30", to: "17:00" }),
      session({ from: "10:00", to: "12:30" }),
      session({ ...evening, starts: "2027-01-02", ends: "2027-01-02" }),
      session({ ...evening, starts: "2026-12-26", ends: "2026-12-26" }),
      session({ ...evening, days: ["fri"], starts: "2027-02-01", ends: "2027-03-01" }),
    ],
    TODAY,
  );
  assert.deepEqual(
    now.map((row) => row.sessions.map((s) => s.from)),
    [["10:00", "13:30"], ["18:00"]],
  );
  assert.deepEqual(now[1].dates, ["2026-12-26", "2027-01-02"]);
  assert.deepEqual(
    later.map((row) => row.starts),
    ["2027-02-01"],
  );
});

test("only sessions far ahead: the first is shown", () => {
  const { now, later } = timetable([session({ starts: "2027-02-01" }), session({ starts: "2027-03-01" })], TODAY);
  assert.deepEqual([now.length, later.length], [1, 1]);
});

test("an evening past midnight goes on after 24, and the axis holds it", () => {
  const late = session({ kind: "evening", from: "19:00", to: "02:00" });
  assert.deepEqual(span(late), { from: 19, to: 26 });
  assert.deepEqual(span(session({ kind: "evening", from: null, to: "00:00" })), { from: null, to: 24 });
  assert.deepEqual(axis([late]), { from: 8, to: 26 });
});

test("a date's own hours replace the day's sessions", () => {
  const hours = {
    sessions: [session({})],
    special_days: [
      { date: "2026-12-24", from: "09:00", to: "13:00" },
      { date: "2026-12-25", from: null, to: null },
    ],
    checked: null,
  };
  assert.equal(hoursOn(hours, TODAY)?.[0].to, "16:00");
  assert.equal(hoursOn(hours, "2026-12-24")?.[0].to, "13:00");
  assert.deepEqual(hoursOn(hours, "2026-12-25"), []);
  assert.equal(hoursOn({ ...hours, sessions: [session({ days: ["sat"] })] }, TODAY), null);
});

test("the time at the resort", () => {
  const at = new Date("2026-12-23T22:30:00Z");
  assert.deepEqual(localNow("at", at), { date: "2026-12-23", hour: 23.5 });
  assert.deepEqual(localNow("fi", at), { date: "2026-12-24", hour: 0.5 });
  assert.deepEqual(localNow("gb", at), { date: "2026-12-23", hour: 22.5 });
});

test("a special day from 15:30 on is an evening", () => {
  const regular = [
    session({ days: ["sat"], report_day: true }),
    session({ kind: "evening", days: ["tue"], from: "17:30", to: "20:30" }),
  ];
  const special_days = [
    { date: "2026-12-29", from: "17:30", to: "20:30" },
    { date: "2026-12-30", from: "11:00", to: "16:00" },
    { date: "2026-12-31", from: null, to: null },
  ];
  const on = (date) => hoursOn({ sessions: regular, special_days, checked: null }, date);
  assert.deepEqual(
    on("2026-12-29").map((s) => [s.kind, s.from, s.report_day]),
    [["evening", "17:30", false]],
  );
  assert.deepEqual(
    on("2026-12-30").map((s) => s.kind),
    ["day"],
  );
  assert.deepEqual(on("2026-12-31"), []);
});

// The night skiing and toboggan run pages' data, from made-up files.
const files = (resort) => (path) =>
  path === "json/index.json"
    ? { generated_at: "2026-12-24T08:20:00+01:00", resorts: [{ country: "at", id: "x" }] }
    : { country: "at", id: "x", name: "X", status: "open", status_from: null, season: null, ...resort };
const run = (values) => ({
  name: "A",
  status: "open",
  length_m: null,
  lit: null,
  sessions: null,
  checked: null,
  ...values,
});

test("a run open another day isn't open today", () => {
  const status = (resort) => readSleds(files({ sled_runs: [run({})], ...resort })).sleds[0].run.status;
  const today = "2026-12-24T08:20:00+01:00";
  const before = "2026-12-23T13:40:00+01:00";
  assert.equal(status({ fetched_at: today }), "open");
  assert.equal(status({ fetched_at: before }), "unknown");
  assert.equal(status({ fetched_at: today, status_from: before }), "unknown");
});

test("evenings: a day's own hours only that day, special ones too, and a broken file left out", () => {
  const evening = { kind: "evening", from: "17:00", to: "20:00" };
  const evenings = (hours, fetched_at = "2026-12-24T08:20:00+01:00") =>
    readNights(files({ fetched_at, hours })).nights.map((x) => x.evenings.map((held) => held.length));
  const todays = { sessions: [session({ ...evening, report_day: true })], special_days: [], checked: null };
  assert.deepEqual(evenings(todays), [[1, 0, 0, 0, 0, 0, 0]]);
  assert.deepEqual(evenings(todays, "2026-12-23T13:40:00+01:00"), []);
  const tuesdays = {
    sessions: [session({ ...evening, days: ["tue"] })],
    special_days: [{ date: "2026-12-27", from: "17:30", to: "20:30" }],
    checked: null,
  };
  assert.deepEqual(evenings(tuesdays), [[0, 0, 0, 1, 0, 1, 0]]);
  assert.deepEqual(evenings({ special_days: [] }), []);
});

test("evenings: only on dates with hours of their own", () => {
  const nights = (...special_days) =>
    readNights(
      files({
        fetched_at: "2026-12-24T08:20:00+01:00",
        hours: { sessions: [session({ days: ["sat"] })], special_days, checked: null },
      }),
    ).nights.map((x) => [x.rows.map((r) => r.dates), x.evenings.map((held) => held.length)]);
  assert.deepEqual(
    nights({ date: "2026-12-26", from: "09:30", to: "21:00" }, { date: "2027-01-02", from: "09:30", to: "21:00" }),
    [[[["2026-12-26", "2027-01-02"]], [0, 0, 1, 0, 0, 0, 0]]],
  );
  assert.deepEqual(nights({ date: "2026-12-26", from: "09:30", to: "16:00" }), []);
  assert.deepEqual(nights({ date: "2026-12-23", from: "09:30", to: "21:00" }), []);
  assert.deepEqual(nights({ date: "2026-12-26", from: null, to: null }), []);
});

test("evenings: a day that ends at 19:00 or later is one, but not beside an evening of its own", () => {
  const evenings = (...sessions) =>
    readNights(
      files({ fetched_at: "2026-12-24T08:20:00+01:00", hours: { sessions, special_days: [], checked: null } }),
    ).nights.map((x) => x.evenings.map((held) => held.map((s) => `${s.from}-${s.to}`).join()));
  // Białka: a short Christmas Eve, then long days.
  const eve = session({ starts: "2026-12-24", ends: "2026-12-24" });
  const long = session({ to: "22:00", starts: "2026-12-25" });
  assert.deepEqual(evenings(eve, long), [["", ...Array(6).fill("09:00-22:00")]]);
  assert.deepEqual(evenings(session({ to: "18:59" })), []);
  const thursdays = session({ kind: "evening", days: ["thu"], from: "19:30", to: "21:30" });
  assert.deepEqual(evenings(session({ to: "19:00" }), thursdays), [["19:30-21:30", ...Array(6).fill("09:00-19:00")]]);
});

test("English has its singular for one run", () => {
  const page = sledPage(
    "en",
    "at",
    {},
    readSleds(files({ fetched_at: "2026-12-24T08:20:00+01:00", sled_runs: [run({})] })),
  );
  assert.match(page, /1 toboggan run at a ski resort\. Reported open today: 1\./);
});

test("the season of a date ends on 31 May", () => {
  assert.deepEqual(["2026-12-23", "2027-05-31", "2027-06-01"].map(seasonOf), ["2026/27", "2026/27", "2027/28"]);
});

test("a run's shape comes from the map, unless a piece of it is missing there", () => {
  const line = (from) => Array.from({ length: 8 }, (_, i) => [11 + (from + i) / 1000, 47]);
  const shape = (...lines) => {
    const read = files({
      fetched_at: "2026-12-24T08:20:00+01:00",
      location: { lat: 47, lon: 11 },
      sled_runs: [run({})],
    });
    const { r } = readSleds(read).sleds[0];
    const runs = lines.map((c, i) => ({ sled: `${r.country}/${r.id}/${r.sled_runs[0].name}`, osm: i, c }));
    // The same line in every tile it crosses is drawn once.
    return readSleds((path) =>
      path === "ski/v1/meta.json" ? {} : path.startsWith("ski/v1/10/") ? { runs } : read(path),
    ).sleds[0].shape;
  };
  assert.equal(shape(), null);
  assert.equal(shape(line(0), line(7))?.match(/M/g)?.length, 2);
  assert.equal(shape(line(0), line(20)), null);
});
