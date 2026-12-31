// The pistes' shapes in a worker (web/assets/ski-thread.js): what it's sent, which answers are drawn, and without one.
import assert from "node:assert/strict";
import { test } from "node:test";
import { shapeMaker } from "../web/assets/ski-chevrons.js";
import { shapeThread } from "../web/assets/ski-thread.js";

const DEG = 111_320;
const ALL = [-180, -90, 180, 90];
const piste = (item, y, state) => ({
  type: "Feature",
  id: `way/${item}`,
  geometry: {
    type: "LineString",
    coordinates: [
      [0, y / DEG],
      [600 / DEG, y / DEG],
    ],
  },
  properties: { use: "downhill", lr: "at/a", item, difficulty: "easy", ...(state && { state }) },
});

// A worker that answers only when told to, with everything copied on the way as a real one's is.
function fake() {
  const make = shapeMaker();
  const worker = {
    asked: [],
    answers: [],
    stopped: false,
    postMessage(message) {
      const got = structuredClone(message);
      this.asked.push(structuredClone(got));
      this.answers.push(structuredClone({ id: got.id, ...make(got.ask) }));
    },
    answer(i = this.asked.length - 1) {
      this.onmessage({ data: this.answers[i] });
    },
    terminate() {
      this.stopped = true;
    },
  };
  return worker;
}
const start = (worker) => {
  const drawn = [];
  const thread = shapeThread(
    (shapes) => drawn.push(shapes),
    () => worker,
  );
  return { drawn, thread };
};
const states = ({ wide }) => wide.map((f) => f.properties.state);

test("a run is sent once, then only its changed properties", () => {
  const worker = fake();
  const { drawn, thread } = start(worker);
  const runs = [piste("a", 0), piste("b", 200)];
  thread.ask(runs, ALL);
  worker.answer();
  runs[1].properties.state = "open";
  runs.push(piste("c", 400));
  thread.ask(runs, ALL);
  const { ask } = worker.asked[1];
  assert.deepEqual(
    ask.add.map((f) => f.properties.item),
    ["c"],
  );
  assert.deepEqual(
    ask.change.map(([i, p]) => [i, p.state]),
    [[1, "open"]],
  );
  worker.answer();
  delete runs[1].properties.state;
  thread.ask(runs, ALL);
  worker.answer();
  assert.deepEqual(drawn.map(states), [
    [undefined, undefined],
    [undefined, "open", undefined],
    [undefined, undefined, undefined],
  ]);
});

test("one ask at a time, the last waits, and an answer out of date isn't drawn", () => {
  const worker = fake();
  const { drawn, thread } = start(worker);
  const runs = [piste("a", 0, "closed")];
  thread.ask(runs, ALL);
  thread.ask(runs, ALL);
  runs[0].properties.state = "open";
  thread.ask(runs, ALL);
  assert.equal(worker.asked.length, 1);
  worker.answer();
  assert.equal(drawn.length, 0);
  assert.equal(worker.asked.length, 2);
  worker.answer(0); // an old one, again
  assert.equal(drawn.length, 0);
  worker.answer(1);
  assert.deepEqual(drawn.map(states), [["open"]]);
  assert.ok(drawn[0].arrows.length > 0);
});

test("only what's in the box", () => {
  const worker = fake();
  const { drawn, thread } = start(worker);
  thread.ask([piste("a", 0), piste("b", 5000)], [-1, -100 / DEG, 1, 100 / DEG]);
  worker.answer();
  assert.deepEqual(
    drawn[0].wide.map((f) => f.properties.item),
    ["a"],
  );
  assert.ok(drawn[0].arrows.every((f) => f.properties.item === "a"));
});

test("nothing is drawn once stopped", () => {
  const worker = fake();
  const { drawn, thread } = start(worker);
  thread.ask([piste("a", 0)], ALL);
  thread.stop();
  worker.answer();
  thread.ask([piste("a", 0)], ALL);
  assert.ok(worker.stopped);
  assert.deepEqual([drawn.length, worker.asked.length], [0, 1]);
});

test("without a worker, or when it fails, the same here", () => {
  const runs = [piste("a", 0, "open"), piste("b", 20)];
  const worker = fake();
  const well = start(worker);
  well.thread.ask(runs, ALL);
  worker.answer();

  const none = [];
  shapeThread(
    (shapes) => none.push(shapes),
    () => {
      throw new Error("no workers");
    },
  ).ask(runs, ALL);

  const broken = fake();
  const failed = start(broken);
  failed.thread.ask(runs, ALL);
  broken.onerror({});
  assert.ok(broken.stopped);
  // Later changes too.
  runs[0].properties.state = "closed";
  failed.thread.ask(runs, ALL);

  const plain = (shapes) => JSON.parse(JSON.stringify(shapes));
  assert.equal(failed.drawn.length, 2);
  assert.deepEqual(states(failed.drawn[1]), ["closed", undefined]);
  runs[0].properties.state = "open";
  assert.deepEqual(plain(none[0]), plain(well.drawn[0]));
});
