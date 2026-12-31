import assert from "node:assert/strict";
import { test } from "node:test";
import { fold, matchedAlias, matchesAll, matchRank, searchWords } from "../web/assets/format.js";

const finds = (query, name) => matchesAll(fold(name), searchWords(query));

test("every word has to be found, in any order, punctuation left out", () => {
  assert.deepEqual(searchWords("  St.  Joha "), ["st", "joha"]);
  assert.deepEqual(searchWords(" . "), []);
  assert.ok(finds("st joha", "St. Johann in Tirol"));
  assert.ok(finds("vallees les 3", "Les 3 Vallées"));
  assert.ok(finds("saint gervais", "Saint-Gervais Mont-Blanc"));
  assert.ok(!finds("st joha", "St. Jakob in Haus"));
});

test("an apostrophe may be left out", () => {
  for (const query of ["val d'isère", "val d isere", "val disere", "val d’isere"])
    assert.ok(finds(query, "Val d'Isère"));
});

test("St., Saint and Sankt find each other", () => {
  assert.ok(finds("sankt joha", "St. Johann in Tirol"));
  assert.ok(finds("st gervais", "Saint-Gervais Mont-Blanc"));
  assert.ok(!finds("saint johann", "Johannesberg"));
});

test("the names that start with the search come first, then those whose words do", () => {
  const rank = (query, name) => matchRank(name, searchWords(query));
  assert.equal(rank("st joha", "St. Johann in Tirol"), 0);
  assert.equal(rank("st joha", "Alt St. Johann"), 1);
  assert.equal(rank("alpes 2", "Les 2 Alpes"), 1);
  assert.equal(rank("den", "Sölden"), 2);
  assert.equal(rank("st joha", "Chäserrugg"), 3);
});

test("the alias shown is the one with the most of the search's words", () => {
  const r = /** @type {any} */ ({
    name: "Snow Space Salzburg",
    aliases: ["Alpendorf", "Johannland", "St. Johann im Pongau"],
  });
  assert.equal(matchedAlias(r, searchWords("st joha")), "St. Johann im Pongau");
  assert.equal(matchedAlias(r, searchWords("salzburg snow")), null);
  assert.equal(matchedAlias(r, []), null);
});

test("no alias is shown for words the region or the country has", () => {
  const r = /** @type {any} */ ({ name: "Chäserrugg", region: "St. Gallen", aliases: ["Alt St. Johann"] });
  assert.equal(matchedAlias(r, searchWords("st gallen")), null);
  assert.equal(matchedAlias(r, searchWords("st joha gallen")), "Alt St. Johann");
  assert.equal(matchedAlias(r, searchWords("johann switzerland"), "Switzerland"), "Alt St. Johann");
});

test("a country is found without its &", () => {
  assert.equal(matchRank("Bosnia & Herzegovina", searchWords("bosnia herzegovina")), 0);
});
