// The look the holiday pages (holidays.mjs), the night skiing pages (evenings.mjs) and the toboggan run pages
// (sledging.mjs) share, styled by assets/holidays.css: a heading across the window, and buttons that work without a script.

import { escaped } from "./countries.mjs";

// The page's look: "night" is dark behind its heading, "snow" light.
/** @param {string} html @param {"night" | "snow"} look */
export const withLook = (html, look) => html.replace("<body>", `<body class="look ${look}">`);
/** The heading's part of the page. @param {string[]} inside */
export const hero = (...inside) => ['<div class="hero">', ...inside, "</div>"].join("\n");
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
