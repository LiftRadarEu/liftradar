// Which snow park on the map is which of its resort's list (`snow_parks`), for its status (DEVELOPMENT.md "Ski map style").
// They share no id, only names, which the two often give differently or not at all: what isn't clear stays unlinked, as
// no status is better than another park's. Nothing of the page here: the tests load it.

/** @typedef {NonNullable<Resort["snow_parks"]>[number]} SnowPark */
/** @typedef {"park" | "fun_slope" | "cross" | null} Kind */
/** @typedef {{ status: "open" | "closed" | "unknown", entries: SnowPark[], sure: boolean }} Link */

// What a name says a park is, the first that fits.
/** @type {[Kind, RegExp][]} */
const KINDS = [
  ["cross", /cross|boarder|\bborder\b/],
  ["fun_slope", /fun ?(slope|line|ride)|\bslope\b|welle/],
  ["park", /park|pipe|freestyle|jib|kicker|rail|big ?air|fun ?zone/],
];
// Parts of a name that tell no park from another.
const GENERIC =
  /snow|fun|park(?:en|s)?\b|park|terr(?:ain|eng)|freestyle|boarder|border|cross|ski\b|slope|lines?\b|lignes?\b|parcours|zones?\b|areas?\b|run\b|piste|espace\b|strecke/g;
const SMALL = new Set(
  "a an and the de des du d la le les un der die das am im in und et e di da del della x n".split(" "),
);
// A line of a park, by its size, level or colour: "LIGNE XL", "Medium Area", "Spark (ligne verte)".
const LEVELS = new Set(
  (
    "xs s m l xl xxl mini small medium large big easy pro beginner advanced expert experts debutant debutants confirme confirmes " +
    "vert verte bleu bleue rouge noir noire green blue red black jaune gelb"
  ).split(" "),
);
// Mapped as parks, but not what the lists' are: timed and filmed courses, trails through the wood, and
// children's areas.
const OTHER = /speed|slalom|stade|zeitmess|vitesse|movie|film|\brtl\b|trail|trap\b|ballet|barne|kinder|tusse|\blek/;
const FAR_M = 1000; // pieces of one name further apart are two parks
const NEAR_M = 150; // pieces without a name this close are one

const fold = (/** @type {string} */ name) =>
  name
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/\bl['’]/g, "");
const single = (/** @type {string} */ word) => (word.length > 4 ? word.replace(/s$/, "") : word);
const kindOf = (/** @type {string} */ text) => KINDS.find(([, words]) => words.test(text))?.[0] ?? null;

/** The words of a name that tell it from another (`own`), with the resort's own name's (`all`), and a line's (`levels`). */
function read(/** @type {string} */ name, /** @type {Set<string>} */ place = new Set()) {
  const text = fold(name);
  const words = text
    .replace(GENERIC, " ")
    .split(/[^a-z0-9]+/)
    .filter((w) => w && !SMALL.has(w))
    .map(single);
  const all = new Set(words.filter((w) => !LEVELS.has(w)));
  return {
    text,
    kind: kindOf(text),
    all,
    own: new Set([...all].filter((w) => !place.has(w))),
    levels: new Set(words.filter((w) => LEVELS.has(w))),
  };
}

const equal = (/** @type {Set<string>} */ a, /** @type {Set<string>} */ b) => within(a, b) && within(b, a);
const within = (/** @type {Set<string>} */ a, /** @type {Set<string>} */ b) =>
  a.size > 0 && [...a].every((w) => b.has(w));
const alike = (/** @type {Kind} */ a, /** @type {Kind} */ b) => !a || !b || a === b;
const M_PER_DEG = 111_320;
const apart = (/** @type {number[]} */ a, /** @type {number[]} */ b) =>
  Math.hypot((a[0] - b[0]) * Math.cos((a[1] * Math.PI) / 180), a[1] - b[1]) * M_PER_DEG;
const points = (/** @type {any} */ f) =>
  f.geometry.type === "Polygon" ? f.geometry.coordinates[0] : f.geometry.coordinates;
const distance = (/** @type {any} */ f, /** @type {any} */ g) =>
  Math.min(...points(f).flatMap((a) => points(g).map((b) => apart(a, b))));

const squeezed = (/** @type {string} */ name) => fold(name).replace(/[^a-z0-9]/g, "");
export const sameName = (/** @type {string} */ a, /** @type {string} */ b) => squeezed(a) === squeezed(b);

/** The pieces that are one park: of one name, or without a name and together. Of a name twice in the resort, two. */
function grouped(/** @type {any[]} */ shapes) {
  /** @type {{ name: string, shapes: any[] }[]} */
  const groups = [];
  for (const f of shapes) {
    const name = f.properties.name ?? "";
    const near = groups.filter(
      (g) => sameName(g.name, name) && g.shapes.some((s) => distance(f, s) < (name ? FAR_M : NEAR_M)),
    );
    if (!near.length) {
      groups.push({ name, shapes: [f] });
      continue;
    }
    near[0].shapes.push(f);
    for (const g of near.slice(1)) {
      near[0].shapes.push(...g.shapes);
      groups.splice(groups.indexOf(g), 1);
    }
  }
  return groups;
}

/** A park's status by its entries, the lines of it the resort lists: open when one is. */
const statusOf = (/** @type {SnowPark[]} */ entries) =>
  entries.some((e) => e.status === "open")
    ? "open"
    : entries.every((e) => e.status === "closed")
      ? "closed"
      : "unknown";

/**
 * The resort's parks on the map (its ski-runs features with `use` snow_park) by its list: each one's entries there,
 * and its status by them; not `sure` where nothing in their names says it, only
 * that it's the one left, or that all the list's have that status. Left out of the answer where it isn't clear.
 * @param {SnowPark[]} list @param {any[]} shapes @param {string[]} [place] the resort's names, which tell its parks not apart
 * @param {boolean} [complete] whether these are all its parks on the map: without some, only by name
 * @returns {Map<any, Link>}
 */
export function linkParks(list, shapes, place = [], complete = true) {
  const here = new Set(place.flatMap((name) => fold(name).split(/[^a-z0-9]+/)).map(single));
  const entries = list.map((entry) => {
    const { text, all, own, levels, kind } = read(entry.name, here);
    return {
      entry,
      all,
      own,
      levels,
      kind: entry.kind ?? kind,
      says: KINDS.filter(([, words]) => words.test(text)).map(([k]) => k),
    };
  });
  const groups = grouped(shapes).map((g) => ({ ...g, ...read(g.name, here) }));
  /** @type {Map<any, Link>} */
  const links = new Map();
  const left = new Set(groups);
  const free = new Set(entries);
  const link = (/** @type {typeof groups[number]} */ group, /** @type {typeof entries} */ found, sure = true) => {
    const all = found.map((e) => e.entry);
    for (const f of group.shapes) links.set(f, { status: statusOf(all), entries: all, sure });
    left.delete(group);
    for (const e of found) free.delete(e);
  };

  // By name: the same words, or all of the shorter name's. Each entry for the group it fits best.
  /** @type {Map<typeof groups[number], typeof entries>} */
  const named = new Map();
  for (const e of entries) {
    const fits = groups
      .filter((g) => alike(g.kind, e.kind))
      .map((g) => {
        const fit = within(g.own, e.own) || within(e.own, g.own);
        const level = !g.own.size && !e.own.size && g.kind === e.kind && within(g.levels, e.levels);
        const shared = [...g.own].filter((w) => e.own.has(w)).length;
        return { g, score: fit ? 2 * shared - Math.abs(g.own.size - e.own.size) / 10 : level ? 1 : 0 };
      })
      .filter(({ score }) => score > 0);
    const best = Math.max(...fits.map(({ score }) => score));
    for (const { g, score } of fits) if (score === best) named.set(g, [...(named.get(g) ?? []), e]);
  }
  // The one of the very name alone ("Pampeago Boardercross", not "Easy Boardercross Pampeago" too), else all: its parts.
  for (const [g, found] of named) {
    const same = found.filter(
      (e) => equal(e.own, g.own) && e.levels.size === g.levels.size && [...e.levels].every((w) => g.levels.has(w)),
    );
    link(g, same.length ? same : found);
  }
  // The rest go by what's left, so only with all the resort's parks there.
  if (!complete) return links;
  // The same name for another kind, as the lists' kinds are loose ("Fruttlicross", a fun slope).
  for (const g of [...left]) {
    const found = [...free].filter((e) => equal(g.own, e.own));
    if (found.length === 1) link(g, found);
  }
  // Or by the resort's own name, when it's in one of each only ("PenkenPark" and "Vans Penken Park").
  const byPlace = (/** @type {typeof groups[number]} */ g, /** @type {typeof entries[number]} */ e) =>
    g.kind === e.kind && e.all.size > e.own.size && !e.own.size && g.own.size > 0 && within(e.all, g.all);
  for (const g of [...left]) {
    const found = [...free].filter((e) => byPlace(g, e));
    if (found.length === 1 && groups.filter((other) => byPlace(other, found[0])).length === 1) link(g, found);
  }
  // What follows goes by the kind alone, so only for what is a park.
  for (const g of groups) if (OTHER.test(fold(g.name))) left.delete(g);

  // Without a name of its own ("Snowpark", "Boardercross"): the entry, or the lines, without one of theirs of the same kind.
  const plain = (/** @type {{ own: Set<string>, levels: Set<string> }} */ x) => !x.own.size && !x.levels.size;
  // Two of the same name that differ: which one it is isn't known.
  const differ = (/** @type {typeof entries} */ some) =>
    new Set(some.filter(plain).map((e) => e.entry.status)).size > 1;
  for (const g of [...left]) {
    if (!g.name || !plain(g) || !g.kind) continue;
    if ([...left].some((other) => other !== g && plain(other) && other.name && other.kind === g.kind)) continue;
    const found = [...free].filter((e) => !e.own.size && e.kind === g.kind);
    const whole = found.filter(plain);
    if (!found.length || differ(whole)) continue;
    link(g, whole.length ? whole : found);
  }

  // The only one left on both, unless each has a name of its own. One with a name goes before those without.
  // Not where the entry's name says another kind than its list does ("FUNNY SLOPE", a cross there); and one without a name
  // is a park, when there's nothing else left on the list, unless the resort has only the one.
  const alone = entries.length === 1 && groups.length === 1;
  const fits = (/** @type {typeof groups[number]} */ g, /** @type {typeof entries[number]} */ e) =>
    g.name
      ? g.kind === e.kind && g.kind !== null && (!e.says.length || e.says.includes(g.kind))
      : alone || alike(e.kind, "park");
  for (const g of [...left].sort((a, b) => Number(!a.name) - Number(!b.name))) {
    const theirs = [...free].filter((e) => fits(g, e));
    const rivals = [...left].filter((other) => other !== g && (other.name || !g.name));
    if (!theirs.length || rivals.some((other) => theirs.some((e) => fits(other, e)))) continue;
    if (differ(theirs) || (!g.name && theirs.length < free.size)) continue;
    const parks = new Set(theirs.map((e) => [...e.own].sort().join(" ")));
    if (parks.size === 1 && (!g.own.size || !theirs[0].own.size)) link(g, theirs, alone);
  }

  // Any of several, when all of them are open, or closed; one without a name can be any of the list's.
  for (const g of [...left]) {
    if (g.own.size) continue;
    const theirs = g.name ? [...free].filter((e) => fits(g, e)) : entries;
    const [status, ...others] = new Set(theirs.map((e) => e.entry.status));
    if (theirs.length < 2 || others.length || status === "unknown") continue;
    for (const f of g.shapes) links.set(f, { status, entries: theirs.map((e) => e.entry), sure: false });
  }
  return links;
}
