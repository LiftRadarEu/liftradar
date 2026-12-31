// The layers that mark one lift or piste on the map (resort-map.js), over all the others and under the names: a glow, a
// white edge, and the lift's or piste's own.

import { cssColor } from "./basemap.js";
import { FROM_ZOOM } from "./ski-wide.js";

// `shape`: round an area, half of it inside, under the area itself.
const GLOW = { lift: 18, piste: 20, shape: 18 };
const LINE = 6.5; // a piste's, while it's drawn as a line
const EDGE = { lift: 9, piste: 11, shape: 6 };
// What draws a piste, without its edges in the style: it has the white one instead.
const OWN =
  /^(ski-wide-(pale|closed|stripes|closed-edge|open|open-band|arrows-.*)|ski-far-(?!open-(line-)?edge).*|ski-runs|ski-runs-dashed|ski-run-areas|ski-parks|ski-parks-dashed|ski-park-areas(-band)?|ski-park-area-edges(-closed)?(-band)?)$/;

/** @typedef {import("maplibre-gl").FilterSpecification} Filter */

/**
 * Adds them, showing nothing yet. `filter`: what each draws, to add the one marked to; `glow`: the glow's width.
 * @param {import("maplibre-gl").Map} map @returns {{ id: string, filter: any[], glow?: number }[]}
 */
export function markLayers(map) {
  const marks = [];
  const over = ["ski-run-arrows", "ski-run-names"].find((id) => map.getLayer(id));
  const add = (layer, glow) => {
    const filter = layer.filter ? [layer.filter] : [];
    map.addLayer({ ...layer, filter: ["all", ...filter, false] }, over);
    marks.push({ id: layer.id, filter, glow });
  };
  const styled = /** @type {any[]} */ (map.getStyle().layers);
  const colour = styled.find(({ id }) => id === "ski-runs")?.paint["line-color"];
  const layout = { "line-cap": "round", "line-join": "round" };
  const line = (id, source, rest, color, width, glows) =>
    add(
      {
        id: `marked-${id}-${glows ? "glow" : "edge"}`,
        type: "line",
        source,
        layout,
        paint: { "line-color": color, "line-width": width, ...(glows && { "line-opacity": 0.45, "line-blur": 4 }) },
        ...rest,
      },
      glows ? width : undefined,
    );

  if (colour) {
    // From FROM_ZOOM on the pistes are shapes, as are the snow parks that are lines; the other runs are still lines.
    const isLine = ["==", ["geometry-type"], "LineString"];
    const other = [
      "all",
      ["!", ["all", ["==", ["get", "use"], "snow_park"], isLine]],
      [
        "any",
        ["!=", ["get", "use"], "downhill"],
        ["has", "tunnel"],
        ["in", ["get", "difficulty"], ["literal", ["freeride", "extreme"]]],
      ],
    ];
    for (const glows of [true, false]) {
      const width = glows ? GLOW : EDGE;
      const color = glows ? colour : "#fff";
      line("far", "ski-runs", { maxzoom: FROM_ZOOM, filter: isLine }, color, width.piste, glows);
      line("far-area", "ski-runs", { maxzoom: FROM_ZOOM, filter: ["!", isLine] }, color, width.shape, glows);
      line("other", "ski-runs", { minzoom: FROM_ZOOM, filter: other }, color, width.piste, glows);
      if (map.getSource("ski-wide")) line("wide", "ski-wide", { minzoom: FROM_ZOOM }, color, width.shape, glows);
    }
    for (const layer of styled.filter(({ id }) => OWN.test(id))) {
      const wider = /^ski-(far-.*-(line|dashes)|(runs|parks)(-dashed)?)$/.test(layer.id) && { "line-width": LINE };
      add({ ...layer, id: `marked-${layer.id}`, paint: { ...layer.paint, ...wider } });
    }
  }
  if (map.getSource("ski-lifts")) {
    const accent = cssColor("--accent");
    line("lift", "ski-lifts", {}, accent, GLOW.lift, true);
    line("lift", "ski-lifts", {}, "#fff", EDGE.lift, false);
    add({
      id: "marked-lift",
      type: "line",
      source: "ski-lifts",
      layout,
      paint: { "line-color": accent, "line-width": 5 },
    });
  }
  return marks;
}
