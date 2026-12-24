// The look the holiday pages (holidays.mjs), the night skiing pages (evenings.mjs) and the toboggan run pages
// (sledging.mjs) share, styled by assets/holidays.css: a heading over ridges, and buttons that work without a script.

import { escaped } from "./countries.mjs";

// The ridges at the foot of the pages' heading, in the colours of holidays.css.
const RIDGE =
  '<svg class="ridge" viewBox="0 0 1200 120" preserveAspectRatio="none" aria-hidden="true"><path d="M0 120V74l150-36 110 30 130-40 150 52 120-34 150 44 160-58 230 42v46z"/><path d="M0 120V96l190-50 120 44 70-14 170 44 150-36 150 36h350z"/><path d="M700 120l250-104 70 58 180 30v16z"/></svg>';
// The page's look: "night" is dark behind its heading, "snow" light.
/** @param {string} html @param {"night" | "snow"} look */
export const withLook = (html, look) => html.replace("<body>", `<body class="look ${look}">`);
/** The heading's part of the page, over its ridges. @param {string[]} inside */
export const hero = (...inside) => ['<div class="hero">', ...inside, RIDGE, "</div>"].join("\n");
/**
 * A row of choices (radio buttons), with which holidays.css shows parts of the page: no script.
 * @param {string} name @param {string} legend @param {{ id: string, html: string }[]} options @param {string} chosen
 */
export const choices = (name, legend, options, chosen) =>
  [
    `<fieldset class="choices by-${name}"><legend class="sr-only">${escaped(legend)}</legend>`,
    ...options.map(
      ({ id, html }) =>
        `<label><input type="radio" class="sr-only" name="${name}" id="${name}-${id}"${id === chosen ? " checked" : ""}><span>${html}</span></label>`,
    ),
    "</fieldset>",
  ].join("");
