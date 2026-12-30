import assert from "node:assert/strict";
import { test } from "node:test";
import { tidyName } from "../web/assets/names.js";

test("names in capitals are written as names", () => {
  assert.equal(tidyName("MONT DE LA CHAMBRE"), "Mont de la Chambre");
  assert.equal(tidyName("L'ÉTALE"), "L'Étale");
  assert.equal(tidyName("LA MASSE II"), "La Masse II");
  assert.equal(tidyName("PAS-DES-CHÈVRES 2"), "Pas-des-Chèvres 2");
});

test("abbreviations and names already written so stay", () => {
  for (const name of ["FIS COS", "COS DOLINY - Skrzyczne", "TSF 4", "3-Tre var. agonistica", "Mt. 7", "Nr."])
    assert.equal(tidyName(name), name);
});

test("a lift's type before its name stays in capitals", () => {
  assert.equal(tidyName("TSF SERRIOU"), "TSF Serriou");
  assert.equal(tidyName("TC DE L'ESSERT"), "TC de L'Essert");
  assert.equal(tidyName("SC FRAITEVE SX"), "SC Fraiteve SX");
});

test("the full stop after a name goes", () => {
  assert.equal(tidyName("Ariondaz."), "Ariondaz");
  assert.equal(tidyName("Plein Sud."), "Plein Sud");
});
