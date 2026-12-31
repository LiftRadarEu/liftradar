// Has the pistes' shapes and chevrons worked out for a map, in a worker (ski-worker.js) or, where that can't run, here on
// the page's thread (DEVELOPMENT.md "Pistes as shapes").

import { shapeMaker } from "./ski-chevrons.js";

/** @typedef {import("./ski-chevrons.js").Box} Box */
/** @typedef {{ wide: any[], arrows: any[] }} Shapes */

// The build puts the worker's built name here (scripts/build.mjs).
const start = () => new Worker(new URL("./ski-worker.js", import.meta.url), { type: "module" });

const same = (a, b) => {
  const names = Object.keys(a);
  return names.length === Object.keys(b).length && names.every((name) => a[name] === b[name]);
};

/**
 * `ask(runs, box)`: the shapes of these runs (always the same list, which only grows, though its features' properties
 * change), those in the box; `draw` gets them. One ask at a time: of those that come meanwhile only the last is kept,
 * and what was being worked out isn't drawn then, being out of date.
 * @param {(shapes: Shapes, box: Box) => void} draw
 * @param {() => Worker} [startWorker]
 */
export function shapeThread(draw, startWorker = start) {
  /** @type {Worker | null} */
  let worker = null;
  /** @type {ReturnType<typeof shapeMaker> | null} */
  let here = null; // without a worker
  let stopped = false;
  let id = 0;
  let doing = /** @type {{ runs: any[], box: Box } | null} */ (null);
  let next = /** @type {{ runs: any[], box: Box } | null} */ (null);
  /** @type {any[]} the properties each run was last sent with */
  let sent = [];

  const changes = (runs) => {
    /** @type {[number, any][]} */
    const change = [];
    sent.forEach((properties, i) => {
      if (same(properties, runs[i].properties)) return;
      sent[i] = { ...runs[i].properties };
      change.push([i, runs[i].properties]);
    });
    const add = runs.slice(sent.length);
    for (const f of add) sent.push({ ...f.properties });
    return { add, change };
  };

  const run = () => {
    if (stopped || doing || !next) return;
    const { runs, box } = next;
    if (!worker && !here) {
      try {
        worker = startWorker();
        worker.onmessage = answer;
        worker.onerror = worker.onmessageerror = instead;
      } catch {
        here = shapeMaker();
      }
    }
    if (here) {
      next = null;
      draw(here({ ...changes(runs), box }), box);
      return;
    }
    doing = next;
    next = null;
    const { add, change } = changes(runs);
    // Only what the shapes need: the page keeps notes of its own on a feature.
    const plain = add.map(({ type, id: way, geometry, properties }) => ({ type, id: way, geometry, properties }));
    worker?.postMessage({ id: ++id, ask: { add: plain, change, box } });
  };

  const answer = ({ data }) => {
    if (stopped || !doing || data.id !== id) return;
    const { box } = doing;
    doing = null;
    if (next) run();
    else draw({ wide: data.wide, arrows: data.arrows }, box);
  };

  // It didn't load, or failed: from the start again, here.
  const instead = (event) => {
    event.preventDefault?.();
    if (stopped || here) return;
    worker?.terminate();
    worker = null;
    here = shapeMaker();
    sent = [];
    next ??= doing;
    doing = null;
    run();
  };

  return {
    ask(/** @type {any[]} */ runs, /** @type {Box} */ box) {
      next = { runs, box };
      run();
    },
    stop() {
      stopped = true;
      doing = null;
      next = null;
      worker?.terminate();
    },
  };
}
