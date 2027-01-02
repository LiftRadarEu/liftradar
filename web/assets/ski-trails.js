// The runs the site draws as lines, clearer than assets/ski-style.json has them (DEVELOPMENT.md "Sledge and off-piste
// runs"): sledge runs in a colour of their own, with their names, and off-piste runs wider. The phone apps read only that file.

// Chosen to be apart from the pistes' colours for the colour-blind too: violet is as blue to many of them.
const SLED = { light: "#d6249f", dark: "#f04bb5" };
const OPACITY = ["match", "@look", "open", 1, "closed", 0.9, 0.7];

/** The style with them in it (assets/ski-style.json's form, its "@names" still in it). */
export function trailStyle(style) {
  const { defs, colors } = style;
  const layers = style.layers.flatMap((layer) => {
    // A white edge under a closed one's dashes too, as it often lies on a piste.
    if (layer.id === "ski-runs-open")
      return [{ ...layer, filter: ["any", layer.filter, ["all", "@isLine", "@sledRun", "@closed"]] }];
    if (layer.id === "ski-park-names")
      return [layer, { ...layer, id: "ski-sled-names", filter: ["all", "@isLine", "@sledRun", ["!", "@unlisted"]] }];
    return [layer];
  });
  return {
    ...style,
    colors: {
      light: { ...colors.light, sled: SLED.light },
      dark: { ...colors.dark, sled: SLED.dark },
    },
    defs: {
      ...defs,
      sledRun: ["==", ["get", "use"], "sled"],
      runColor: ["case", ["all", "@sledRun", ["!", "@unlisted"]], "@sled", defs.runColor],
      // Only a closed sledge run is dashed: one without a known status is solid and pale.
      runDashed: ["case", "@sledRun", ["any", "@closed", "@tunnel"], defs.runDashed],
      runBase: ["case", "@sledRun", "@fade", defs.runBase],
      runOpacity: ["case", ["any", "@sledRun", "@offPiste"], ["*", "@fade", OPACITY], defs.runOpacity],
      runWidth: ["case", "@sledRun", 3.5, "@offPiste", 3, defs.runWidth],
    },
    layers,
  };
}
