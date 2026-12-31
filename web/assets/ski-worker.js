// The pistes' shapes and chevrons, worked out away from the page's own thread: a big area's take seconds on a phone.
// ski-thread.js starts this and asks. The build gives it a name of its own (scripts/build.mjs).

import { shapeMaker } from "./ski-chevrons.js";

const make = shapeMaker();

self.onmessage = ({ data: { id, ask } }) => self.postMessage({ id, ...make(ask) });
