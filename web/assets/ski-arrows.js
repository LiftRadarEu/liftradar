// Which way a piste and a lift go: small chevrons along a piste, arrowheads along a lift. A piste's line
// is drawn the way it's skied in OpenStreetMap (of those that drop 8 m or more, about 98% go down, the rest are short
// links), a lift's is turned to go up (skiFeatures). On the site's 2D maps only, as the shapes are
// (ski-wide.js).

import { keyed } from "./ski-wide.js";

const COLOURS = ["grey", "piste-green", "piste-blue", "piste-red", "piste-black", "piste-other"];
const HEADS = ["ink", "status-open", "status-closed"];
const FROM = 12;
const SIZE = 16; // px, at icon-size 1
const image = (theme, colour) => `arrow-${theme}-${colour}`;

/** The style with their layers in it, under the names (assets/ski-style.json's form, its "@names" still in it). */
export function withArrows(style, theme) {
  const colors = style.colors[theme];
  const layer = (id, source, spacing, sizes, filter, icon, opacity) => ({
    id,
    type: "symbol",
    source,
    minzoom: FROM,
    filter,
    layout: {
      "symbol-placement": "line",
      "symbol-spacing": spacing,
      "icon-image": icon,
      "icon-size": ["interpolate", ["linear"], ["zoom"], ...sizes],
      "icon-rotation-alignment": "map",
      // Wherever they fall, and in no name's way.
      "icon-allow-overlap": true,
      "icon-ignore-placement": true,
      "icon-padding": 0,
    },
    paint: { "icon-opacity": opacity },
  });
  const chevrons = COLOURS.flatMap((c) => [colors[c], image(theme, c)]);
  const arrows = [
    layer(
      "ski-run-arrows",
      "ski-runs",
      60,
      [FROM, 0.5, 14, 0.75, 16, 1.1],
      ["all", "@isLine", "@downhill", ["!", "@offPiste"], ["!", "@tunnel"], ["!", "@unlisted"]],
      ["match", ["to-string", ["to-color", "@runColor"]], ...keyed(chevrons), image(theme, "piste-other")],
      "@fade",
    ),
    layer(
      "ski-lift-arrows",
      "ski-lifts",
      90,
      [FROM, 0.6, 14, 0.8, 16, 1],
      ["all", ["!", "@gone"], ["!", "@tunnel"], ["!", "@unlisted"]],
      [
        "match",
        "@look",
        "open",
        image(theme, "status-open"),
        "closed",
        image(theme, "status-closed"),
        image(theme, "ink"),
      ],
      "@liftBase",
    ),
  ];
  const names = style.layers.findIndex(({ id }) => id === "ski-run-names");
  return { ...style, layers: style.layers.toSpliced(names, 0, ...arrows) };
}

/** Their images: a piste's chevron white on an edge in its colour, a lift's arrowhead in its status's. */
export function addArrows(map, style, theme) {
  const ratio = 3;
  const colors = style.colors[theme];
  for (const name of [...COLOURS, ...HEADS]) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = SIZE * ratio;
    const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext("2d"));
    ctx.scale(ratio, ratio);
    ctx.lineCap = ctx.lineJoin = "round";
    const stroke = (/** @type {string} */ colour, /** @type {number} */ width) => {
      ctx.strokeStyle = colour;
      ctx.lineWidth = width;
      ctx.stroke();
    };
    ctx.beginPath();
    if (HEADS.includes(name)) {
      ctx.moveTo(2.5, 3.5);
      ctx.lineTo(14, 8);
      ctx.lineTo(2.5, 12.5);
      ctx.lineTo(5.5, 8);
      ctx.closePath();
      stroke(colors.casing, 3.5);
      ctx.fillStyle = colors[name];
      ctx.fill();
      stroke(colors[name], 1);
    } else {
      ctx.moveTo(5.5, 3.5);
      ctx.lineTo(10.5, 8);
      ctx.lineTo(5.5, 12.5);
      stroke(colors[name], 5);
      stroke("#fff", 2.2);
    }
    map.addImage(image(theme, name), ctx.getImageData(0, 0, canvas.width, canvas.height), { pixelRatio: ratio });
  }
}
