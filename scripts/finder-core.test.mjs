// The resort finder's core (web/assets/finder-core.js) against its cases (scripts/finder-cases.mjs): run alone, as the
// apps run it, each case's ranking, scores and whys are the ones in expected.json. After a change to the rules, run
// node scripts/finder-cases.mjs and check its diff. npm run check runs it (node --test).

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { CASES_DIR, loadCore, readCases, runCase } from "./finder-cases.mjs";

const core = loadCore();
const { data, cases } = readCases();
const expected = JSON.parse(readFileSync(join(CASES_DIR, "expected.json"), "utf8"));

test("every case has its expected results", () => assert.equal(expected.length, cases.length));

for (const [i, c] of cases.entries())
  test(c.name, () =>
    assert.deepEqual(runCase(core, data, c), expected[i], "node scripts/finder-cases.mjs, then its diff"),
  );

test("the core needs nothing from a page: no window, document, fetch or clock", () => {
  const code = readFileSync(join(CASES_DIR, "..", "..", "web", "assets", "finder-core.js"), "utf8");
  for (const word of ["window.", "document.", "fetch(", "Date.now(", "new Date()", "localStorage", "navigator."])
    assert.ok(!code.includes(word), word);
});

test("a weekend is the next one not yet begun, a trip starts tomorrow", () => {
  assert.equal(core.nextSaturday("2026-12-04"), "2026-12-05"); // Friday
  assert.equal(core.nextSaturday("2026-12-05"), "2026-12-12"); // Saturday
  assert.equal(core.nextSaturday("2026-12-06"), "2026-12-12"); // Sunday
  assert.equal(core.firstDay("2026-12-31"), "2027-01-01");
});

test("at most two resorts of one pass among the first ten, unless what's left is much worse or regions are picked", () => {
  const ranked = (/** @type {[string, number, string?][]} */ rows) =>
    rows.map(([key, score, pass]) => ({ c: { key, pass: pass ? { name: pass, others: [] } : null }, score }));
  const keys = (/** @type {any[]} */ list, regions = /** @type {string[]} */ ([])) =>
    [...core.spread(list, { regions })].map((x) => x.c.key).join("");
  const others = /** @type {[string, number][]} */ ([..."efghijklm"].map((key, i) => [key, 0.89 - i / 1000]));
  const pass = /** @type {[string, number, string][]} */ ([..."abcd"].map((key, i) => [key, 0.95 - i / 100, "P"]));
  assert.equal(keys(ranked([...pass, ...others])), "abefghijklcdm");
  assert.equal(keys(ranked([...pass, ...others]), ["it:Trentino"]), "abcdefghijklm");
  assert.equal(keys(ranked([...pass, ["z", 0.5]])), "abcdz");
});
