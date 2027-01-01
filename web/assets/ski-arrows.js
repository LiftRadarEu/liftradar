// Which way a piste and a lift go: chevrons along a piste, across its whole width in a shade of its colour or, further
// out than its shape is drawn (FROM_ZOOM), small white ones, arrowheads along a lift. A piste's line
// is drawn the way it's skied in OpenStreetMap (of those that drop 8 m or more, about 98% go down, the rest are short
// links), a lift's is turned to go up (skiFeatures), and one people ride both ways (`two_way`) has heads both ways.
// On the site's 2D maps only, as the shapes are (ski-wide.js). The chevrons across a piste are worked out in ski-chevrons.js.

import { FROM_ZOOM, keyed, ofParks } from "./ski-wide.js";

const COLOURS = ["grey", "piste-green", "piste-blue", "piste-red", "piste-black", "piste-other", "snow-park"];
const HEADS = ["ink", "status-open", "status-closed"];
const TWO_WAY = "-two-way";
const FROM = 12;
const SIZE = 16; // px, at icon-size 1
const SHADE = { light: 0.5, dark: 0.38 }; // how much lighter than its piste
const image = (theme, colour) => `arrow-${theme}-${colour}`;
const ways = (name) => ["case", ["==", ["get", "two_way"], true], name + TWO_WAY, name];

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
      ["all", "@isLine", "@slope", ["!", "@offPiste"], ["!", "@tunnel"], ["!", "@unlisted"]],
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
        ways(image(theme, "status-open")),
        "closed",
        ways(image(theme, "status-closed")),
        ways(image(theme, "ink")),
      ],
      "@liftBase",
    ),
  ];
  arrows[0].maxzoom = FROM_ZOOM;
  // Those across a piste right over the shapes that look as its own, as an open piste covers a closed one, and under the
  // relief as they are: more of them from closer up (`rank`).
  const across = (look, filter, colour, opacity) => ({
    id: `ski-wide-arrows-${look}`,
    type: "fill",
    source: "ski-wide-arrows",
    minzoom: FROM_ZOOM,
    filter: ["all", filter, ["<=", ["get", "rank"], ["step", ["zoom"], 0, 13.6, 1, 14.8, 2]]],
    metadata: { "under-relief": true },
    paint: { "fill-color": colour, "fill-opacity": opacity },
  });
  const lighter = ["interpolate", ["linear"], ["case", "@blackPiste", 0.45, SHADE[theme]], 0, "@runColor", 1, "#fff"];
  // By the layer each comes after.
  const over = {
    "ski-wide-pale": across("pale", ["any", ["==", "@look", "unknown"], ["==", "@look", ""]], lighter, "@fade"),
    "ski-wide-closed-edge": across("closed", "@closed", "@areaEdge", ["*", "@fade", 0.5]),
    "ski-wide-open-band": across("open", ["==", "@look", "open"], lighter, "@fade"),
  };
  const both = new Map(
    Object.entries(over).flatMap(([id, l]) => [
      [id, { ...l, filter: ["all", l.filter, ["!", "@park"]] }],
      [ofParks(id), { ...l, id: ofParks(l.id), filter: ["all", l.filter, "@park"] }],
    ]),
  );
  const layers = style.layers.flatMap((layer) => {
    if (layer.id === "ski-run-names") return [...arrows, layer];
    const chevronsOver = both.get(layer.id);
    return chevronsOver ? [layer, chevronsOver] : [layer];
  });
  return { ...style, layers };
}

/** Their images: a piste's chevron white on an edge in its colour, a lift's arrowhead in its status's, or two. */
export function addArrows(map, style, theme) {
  const ratio = 3;
  const colors = style.colors[theme];
  for (const name of [...COLOURS, ...HEADS, ...HEADS.map((head) => head + TWO_WAY)]) {
    const canvas = document.createElement("canvas");
    const both = name.endsWith(TWO_WAY);
    canvas.width = SIZE * ratio * (both ? 2 : 1);
    canvas.height = SIZE * ratio;
    const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext("2d"));
    ctx.scale(ratio, ratio);
    ctx.lineCap = ctx.lineJoin = "round";
    const stroke = (/** @type {string} */ colour, /** @type {number} */ width) => {
      ctx.strokeStyle = colour;
      ctx.lineWidth = width;
      ctx.stroke();
    };
    ctx.beginPath();
    const head = name.replace(TWO_WAY, "");
    if (HEADS.includes(head)) {
      // [where its tip is, which way it points]
      for (const [tip, way] of both
        ? [
            [30, 1],
            [2, -1],
          ]
        : [[14, 1]]) {
        ctx.moveTo(tip - 11.5 * way, 3.5);
        ctx.lineTo(tip, 8);
        ctx.lineTo(tip - 11.5 * way, 12.5);
        ctx.lineTo(tip - 8.5 * way, 8);
        ctx.closePath();
      }
      stroke(colors.casing, 3.5);
      ctx.fillStyle = colors[head];
      ctx.fill();
      stroke(colors[head], 1);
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
