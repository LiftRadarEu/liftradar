// The table's and the map's filters of what a resort has (web/assets/filters.js).
import assert from "node:assert/strict";
import { test } from "node:test";

// What i18n.js reads of the page as it loads.
Object.assign(globalThis, { window: globalThis, document: { documentElement: { lang: "en" } } });
const { filterQuery, hasChosen, hasFilters, readHas, writeFilters } = await import("../web/assets/filters.js");

const resort = (has_night_skiing, has_sled_runs) => ({ has_night_skiing, has_sled_runs });
const params = (filters) => filters.map((f) => f.param);

test("a filter is offered only while some resort has it", () => {
  assert.deepEqual(params(hasFilters([resort(true, false), resort(false, true)])), ["night", "sledging"]);
  assert.deepEqual(params(hasFilters([resort(false, true)])), ["sledging"]);
  assert.deepEqual(params(hasFilters([{}])), []); // data from before the fields
});

test("the address: only 1 turns one on, and one that isn't offered is ignored", () => {
  const read = (query, resorts) => [...readHas(hasFilters(resorts), new URLSearchParams(query))];
  assert.deepEqual(read("night=1&sledging=1", [resort(true, true)]), ["night", "sledging"]);
  assert.deepEqual(read("night=0&sledging=", [resort(true, true)]), []);
  assert.deepEqual(read("night=1&sledging=1", [resort(false, true)]), ["sledging"]);
  const written = new URLSearchParams("night=1&q=x");
  writeFilters(written, { status: [], countries: [], regions: [], has: new Set(["sledging"]), ranges: new Map() });
  assert.equal(filterQuery(written), "q=x&sledging=1");
});

test("both chosen keep the resorts with both; a chip's count leaves its own out", () => {
  const both = new Set(["night", "sledging"]);
  assert.deepEqual(
    [resort(true, true), resort(true, false), resort(false, true)].map((r) => hasChosen(both, r)),
    [true, false, false],
  );
  assert.ok(hasChosen(both, resort(false, true), "night"));
  assert.ok(hasChosen(new Set(), resort(false, false)));
});
