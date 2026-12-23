// The timetable of the lifts' and sledge runs' hours (web/assets/hours.js).
import assert from "node:assert/strict";
import { test } from "node:test";
import { axis, dayRuns, heldOn, hoursOn, localNow, span, timetable } from "../web/assets/hours.js";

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
});
