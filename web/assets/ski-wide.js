// The pistes as shapes (DEVELOPMENT.md "Pistes as shapes"): each as its area on the map or, where it has none, as a
// band about as wide as a piste. Filled when open, striped when closed, pale without a known status. Further out than
// zoom 13, where such a band is a few pixels or less, a line of about that width in the same colours, dashed across when
// closed. Off-piste runs, tunnels and the trails that aren't pistes stay the lines of assets/ski-style.json. The phone
// apps read only that file, so they draw lines at every zoom.

export const FROM_ZOOM = 13;
const WIDE = ["all", "@downhill", ["!", "@offPiste"], ["!", "@tunnel"]];
const LINES = ["ski-runs-black", "ski-runs-shared", "ski-runs-open", "ski-runs", "ski-runs-dashed"];
const AREAS = ["ski-run-areas", "ski-run-area-edges"];
// A snow park's line is a band too, from FROM_ZOOM on, drawn as the style draws a park's area: a copy of each of these.
const PARK_LINES = ["ski-parks-casing", "ski-parks", "ski-parks-dashed"];
const PARK_AREAS = ["ski-park-areas", "ski-park-area-casing", "ski-park-area-edges", "ski-park-area-edges-closed"];
// What the pointer finds, besides the style's own layers: the shapes (open first) and the lines among them.
export const WIDE_HIT = [
  "ski-wide-open-band",
  "ski-park-areas-band",
  ...["open", "closed", "pale"].flatMap((look) => [`ski-wide-${look}`, `ski-far-${look}`, `ski-far-${look}-line`]),
];

const edge = { "line-join": "round", "line-cap": "round" };
const is = (look) => ["==", "@look", look];
const COLOURS = ["grey", "piste-green", "piste-blue", "piste-red", "piste-black", "piste-other"];
// The shapes look see-through but aren't, as see-through ones add up to a darker colour where two pistes overlap: they
// are opaque, in their colour mixed with the land's, and lie under the map's relief (`under-relief`), whose shading and
// contours show on them. And a closed one's stripes and edge in dark mode, lighter to stand out from the land.
const mixed = (colour, share) => ["interpolate", ["linear"], ["*", share, 1], 0, colour, 1, "#fff"];
const LAND = { light: "#f1f2ee", dark: "#3b4562" };
const onLand = (theme, colour, share) => ["interpolate", ["linear"], ["*", share, 1], 0, colour, 1, LAND[theme]];
const OPEN_LAND = { light: 0.14, dark: 0 }; // a black one unmixed, or it would be grey
// An open black piste's edge: in dark mode light, to keep it apart from the land, and solid, as the relief's shading over
// it darkens it. The style's own is half see-through, for lines over the relief.
const BLACK_EDGE = { light: "@piste-black-edge", dark: "#eef1f7" };
const openEdge = (theme) => ["case", ["all", "@blackPiste", ["!", "@unlisted"]], BLACK_EDGE[theme], "@casing"];
const STRIPES_LIGHTER = { light: 0, dark: 0.35 };
const stripes = (theme, resolved) => `stripes-${theme}-${resolved}`;

/** The style with the shapes' layers in it (assets/ski-style.json's form, its "@names" still in it). */
export function wideStyle(style, theme) {
  const layers = [];
  for (const layer of style.layers) {
    if (layer.id === "ski-lifts-open") {
      const colors = style.colors[theme];
      layers.push(...farLayers(theme, colors, style.minZoom), ...wideLayers(theme, colors));
    }
    if (layer.id === "ski-lifts-open") {
      layers.push(liftEdge(layer, theme));
      continue;
    }
    if (PARK_LINES.includes(layer.id)) {
      layers.push({ ...layer, maxzoom: FROM_ZOOM });
      continue;
    }
    if (PARK_AREAS.includes(layer.id)) {
      layers.push(layer, { ...layer, id: `${layer.id}-band`, source: "ski-wide", minzoom: FROM_ZOOM });
      continue;
    }
    // The style's own lines and areas only for what isn't drawn as shapes.
    const others = [...LINES, ...AREAS].includes(layer.id);
    layers.push(others ? { ...layer, filter: ["all", layer.filter, ["!", WIDE]] } : layer);
  }
  return { ...style, layers };
}

// A lift's edge says its status, as its stations do: green for an open one, and red under a closed one's dashes. In
// livelier colours than theirs, as it's thin and beside a black line, or in dark mode a white one.
const LIFT_EDGE = { light: ["#16a34a", "#e02424"], dark: ["#16a34a", "#e5484d"] };
const liftEdge = (layer, theme) => ({
  ...layer,
  filter: "@known",
  paint: {
    ...layer.paint,
    "line-color": ["match", "@look", "open", LIFT_EDGE[theme][0], "closed", LIFT_EDGE[theme][1], "@casing"],
    "line-width": ["+", "@liftWidth", 4],
  },
});

// Further out: the areas as from close up, and the lines about as wide as the bands are at FROM_ZOOM, thinner from
// further away. The areas of a look over its lines, as most areas have a line in them.
function farLayers(theme, colors, minZoom) {
  const base = { source: "ski-runs", minzoom: minZoom, maxzoom: FROM_ZOOM, metadata: { "under-relief": true } };
  /** @param {number | any[]} extra wider by this */
  const width = (extra = 0) => {
    const at = (w) => ["+", w, extra];
    return ["interpolate", ["linear"], ["zoom"], 9, at(2.8), 11, at(3.3), 12, at(3.8), FROM_ZOOM, at(4.6)];
  };
  const wide = Object.fromEntries(wideLayers(theme, colors).map((layer) => [layer.id.replace("ski-wide-", ""), layer]));
  const area = (name) => ({
    ...wide[name],
    ...base,
    id: `ski-far-${name}`,
    filter: ["all", wide[name].filter, WIDE, ["!", "@isLine"]],
  });
  const line = (name, filter, paint, cap = "round") => ({
    ...base,
    id: `ski-far-${name}`,
    type: "line",
    filter: ["all", filter, WIDE, "@isLine"],
    layout: { "line-join": "round", "line-cap": cap },
    paint: { "line-opacity": "@fade", "line-width": width(), ...paint },
  });
  const colour = (name) => wide[name].paint["fill-color"];
  return [
    line("pale-line", wide.pale.filter, { "line-color": colour("pale") }),
    area("pale"),
    line("closed-line", "@closed", { "line-color": colour("closed") }),
    line(
      "closed-dashes",
      "@closed",
      { "line-color": mixed("@areaEdge", STRIPES_LIGHTER[theme]), "line-dasharray": [0.6, 0.9] },
      "butt",
    ),
    area("closed"),
    area("stripes"),
    area("closed-edge"),
    area("open-edge"),
    line("open-line-edge", is("open"), {
      "line-color": wide["open-edge"].paint["line-color"],
      "line-width": width(["case", ["has", "shared"], 3, 1.6]),
    }),
    line("open-line", is("open"), { "line-color": colour("open") }),
    area("open"),
  ];
}

// Not the parks' bands, which are in the same source.
function wideLayers(theme, colors) {
  return shapeLayers(theme, colors).map((layer) => ({ ...layer, filter: ["all", layer.filter, ["!", "@park"]] }));
}

function shapeLayers(theme, colors) {
  const base = { source: "ski-wide", minzoom: FROM_ZOOM, metadata: { "under-relief": true } };
  const colour = "@runColor";
  // The stripes of each colour; a closed black piste's are light in dark mode, as its edge is.
  const images = COLOURS.flatMap((c) => [colors[c], stripes(theme, c === "piste-black" ? "piste-black-area-edge" : c)]);
  return [
    {
      ...base,
      id: "ski-wide-pale",
      type: "fill",
      filter: ["any", is("unknown"), is("")],
      paint: {
        "fill-color": onLand(theme, "@areaEdge", ["case", is("unknown"), 0.7, 0.45]),
        "fill-opacity": "@fade",
      },
    },
    {
      ...base,
      id: "ski-wide-closed",
      type: "fill",
      filter: "@closed",
      paint: {
        "fill-color": onLand(theme, "@areaEdge", 0.85),
        "fill-opacity": "@fade",
      },
    },
    {
      ...base,
      id: "ski-wide-stripes",
      type: "fill",
      filter: "@closed",
      paint: {
        "fill-pattern": ["match", ["to-string", ["to-color", colour]], ...keyed(images), stripes(theme, "piste-other")],
        "fill-opacity": "@fade",
      },
    },
    {
      ...base,
      id: "ski-wide-closed-edge",
      type: "line",
      filter: "@closed",
      layout: edge,
      paint: {
        "line-color": mixed("@areaEdge", STRIPES_LIGHTER[theme]),
        "line-opacity": ["*", "@fade", 0.65],
        "line-width": 1,
      },
    },
    // The open ones' edges under all their fills, so that pistes that meet run into each other.
    {
      ...base,
      id: "ski-wide-open-edge",
      type: "line",
      filter: is("open"),
      layout: edge,
      paint: {
        "line-color": [
          "case",
          ["has", "shared"],
          ["let", "difficulty", ["get", "shared"], "@pisteColor"],
          openEdge(theme),
        ],
        "line-opacity": "@fade",
        "line-width": ["case", ["has", "shared"], 5, 3],
      },
    },
    {
      ...base,
      id: "ski-wide-open",
      type: "fill",
      filter: ["all", is("open"), ["!", ["has", "band"]]],
      paint: {
        "fill-color": onLand(theme, colour, ["case", "@blackPiste", 0, OPEN_LAND[theme]]),
        "fill-opacity": "@fade",
      },
    },
    // Where two areas meet, a thin line between them, but not between two of one piste (`joined`); not round the bands, which cross each other at every junction.
    {
      ...base,
      id: "ski-wide-open-between",
      type: "line",
      filter: ["all", is("open"), ["!", ["has", "band"]], ["!", ["has", "joined"]]],
      layout: edge,
      paint: { "line-color": openEdge(theme), "line-opacity": ["*", "@fade", 0.75], "line-width": 1 },
    },
    // The bands over that line, which would cut off one that comes out of an area.
    {
      ...base,
      id: "ski-wide-open-band",
      type: "fill",
      filter: ["all", is("open"), ["has", "band"]],
      paint: {
        "fill-color": onLand(theme, colour, ["case", "@blackPiste", 0, OPEN_LAND[theme]]),
        "fill-opacity": "@fade",
      },
    },
  ];
}

// "#1f6fd1" as the style's to-string gives a colour, "rgba(31,111,209,1)", each once.
export function keyed(pairs) {
  const out = [];
  const seen = new Set();
  for (let i = 0; i < pairs.length; i += 2) {
    const hex = pairs[i].length === 4 ? pairs[i].replace(/[^#]/g, "$&$&") : pairs[i];
    const [r, g, b] = [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16));
    const key = `rgba(${r},${g},${b},1)`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(key, pairs[i + 1]);
  }
  return out;
}

// The stripes' images: 2 px of colour and 5 of nothing, slanting up to the right.
export function addStripes(map, style, theme) {
  const ratio = 2;
  const size = 10 * ratio;
  for (const name of ["grey", "piste-green", "piste-blue", "piste-red", "piste-black-area-edge", "piste-other"]) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = size;
    const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext("2d"));
    ctx.lineWidth = 2 * ratio;
    const draw = (colour, share) => {
      ctx.strokeStyle = colour;
      ctx.globalAlpha = share;
      for (const x of [-size, 0, size]) {
        ctx.beginPath();
        ctx.moveTo(x - size / 2, size * 1.5);
        ctx.lineTo(x + size * 1.5, -size / 2);
        ctx.stroke();
      }
    };
    draw(style.colors[theme][name], 1);
    draw("#fff", STRIPES_LIGHTER[theme]);
    map.addImage(stripes(theme, name), ctx.getImageData(0, 0, size, size), { pixelRatio: ratio });
  }
}

// The base map's paths, tracks and small roads, faint on the pistes and only a little fainter elsewhere: the layers go under the
// pistes (before these are added), and faint copies of them stay where they were.
const ROADS = ["highway_path", "highway_minor"];
const ROADS_ON_PISTES = 0.5;
export function dimRoads(map) {
  if (!map.getLayer("hillshade")) return;
  const layers = map.getStyle().layers;
  for (const id of ROADS) {
    const at = layers.findIndex((l) => l.id === id);
    if (at < 0) continue;
    const layer = layers[at];
    const copy = { ...layer, id: `${id}-faint`, paint: { ...layer.paint, "line-opacity": ROADS_ON_PISTES } };
    map.addLayer(copy, id);
    map.moveLayer(id, "hillshade");
  }
}
