// The names of lifts and slopes as they read best in a list: some resorts give theirs in capitals ("MONT DE LA CHAMBRE")
// or with a full stop after them ("Ariondaz.").

// Written small inside a name: articles and prepositions of the Alps' and the Pyrenees' languages.
const SMALL = new Set(
  "de du des la le les et au aux en sur di da del della dei delle do dos das e i y el los las am an im in der die das den dem und zu zum zur a al".split(
    " ",
  ),
);
const ROMAN = /^[IVX]+$/;
// A lift's type before its name ("TSF SERRIOU", "SL HOCHLEITEN"), or which side ("SC FRAITEVE SX"): never a word.
const ABBREVIATIONS = new Set("TK TS TSF TSD TC TCD TP TPH TMX TBD TLC TR SL SC CS DX SX".split(" "));
// Shorter words can be an abbreviation (COS, FIS, TSF): in a name of only such words the capitals stay.
const LONG = 5;

/** @param {string} word in capitals @param {boolean} first */
function lower(word, first) {
  if (ROMAN.test(word) || ABBREVIATIONS.has(word)) return word;
  const small = word.toLocaleLowerCase();
  if (!first && SMALL.has(small)) return small;
  // A letter after the start or an apostrophe: "L'ÉTALE" as "L'Étale".
  return small.replace(/(^|['’])(\p{L})/gu, (_, before, letter) => before + letter.toLocaleUpperCase());
}

/** @param {string} name */
export function tidyName(name) {
  const text = name
    .trim()
    .replace(/(?<=[\p{L}\d]{3})\.$/u, "")
    .replace(/\s+/g, " ");
  if (text !== text.toLocaleUpperCase() || !new RegExp(`\\p{L}{${LONG},}`, "u").test(text)) return text;
  let first = true;
  return text.replace(/[\p{L}\d'’]+/gu, (word) => {
    const said = lower(word, first);
    first = false;
    return said;
  });
}
