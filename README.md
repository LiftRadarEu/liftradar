[![LiftRadar: status of ski resorts across Europe](web/assets/og.png)](https://liftradar.eu)

# liftradar

The website of [liftradar.eu](https://liftradar.eu): which ski resorts are open, and how much of each (lifts, slopes,
snow, avalanche danger), across Europe: the countries are listed on the site. The data comes from the resorts' own reports and the regional snow reports,
three times a day, about 08:20, 09:40 and 13:40 CET. It's not an official source: check the resort's own site before you go.

The site is in English, Czech, German, Spanish, French, Italian, Dutch and Polish.

## What's here

- **The site** (branch `main`): plain static pages that load the data in the browser. There's no framework and no
  build step to work on them.
  - The [table](https://liftradar.eu/) and [map](https://liftradar.eu/map) of every resort
  - A page for each resort (its lifts and slopes, snow, weather, history) and its ski area in 3D
  - A page for each country ([Austria](https://liftradar.eu/austria)…) and for linked ski areas and passes
  - [Today](https://liftradar.eu/today): what changed since yesterday (openings, closings, more lifts, fresh snow, lift by lift), and
    each earlier day of the season, with an Atom feed per country
  - [Stats](https://liftradar.eu/stats) for the season so far, and [what the numbers mean](https://liftradar.eu/about)
- **The data** isn't in this repository: the JSON files the site reads are published three times a day by
  liftradar-fetcher, a separate one that reads the sources. They're on the site (below).

## Using the data

The data is free to use, with no key:

- `https://liftradar.eu/json/index.json`: every resort, with its status and key numbers
- `https://liftradar.eu/json/<country>/<id>.json`: one resort's full report
- `https://liftradar.eu/mcp`: an [MCP](https://modelcontextprotocol.io) server for AI assistants

The [API page](https://liftradar.eu/api) documents every file and field (also as
[OpenAPI](https://liftradar.eu/openapi.json) and JSON Schema), and [Sources](https://liftradar.eu/sources) lists
where each resort's report comes from.

## Running it locally

You need Node.js 24:

```sh
npm install
npm run dev   # http://localhost:8000
```

It downloads the site's current data (about 5 MB) when there's something newer. An edit shows on reload. Before committing, run `npm run check` (`npm run format` fixes the formatting).

How the site is built, deployed and translated, and everything else you need to change it, is in
[DEVELOPMENT.md](DEVELOPMENT.md).

## Credits

Data © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors; map tiles from
[OpenFreeMap](https://openfreemap.org) © [OpenMapTiles](https://openmaptiles.org); relief from
[Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) (Mapzen); the 3D terrain from Terrain Tiles with WebGPU,
else from [Mapterhorn](https://mapterhorn.com/attribution/), as in the resorts drawn with their real land, whose forest
is from [ESA WorldCover](https://esa-worldcover.org); ski areas, pistes and lifts from
[OpenSkiData](https://openskidata.org) (ODbL). Each resort's sources are credited on its page and on
[Sources](https://liftradar.eu/sources).
