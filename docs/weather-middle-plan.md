# Weather: a third forecast point, in the middle

- **Status:** plan, made 2026-12-24. Steps 1 and 3 merged on 24 December (liftradar#300, fetcher#230); step 2 open.
- **Repos:** liftradar (ski tiles, site), the mobile app, the fetcher.

Large resorts get a third forecast point, where most of the skiing is, and it's the one shown first. Bottom and top
stay as they are.

## Decisions

### Which resorts

A resort gets `middle` when its top is at least **700 m** above its bottom (`MIN_MIDDLE_SPREAD_M`), and the middle is
at least **150 m** from both (`MIN_MIDDLE_GAP_M`): closer, it repeats one of them. Today that's 418 resorts by the first
rule, **409** by both.

### What the middle is

**The median elevation of the downhill runs, weighed by their length**: half the kilometres of slopes are above it, half
below. The ski tiles already compute it (`runs.median` in `elevations.json`); the lifts' median stands in where the runs
have none (1 of the 418).

Not half way between bottom and top: one long access lift moves that far from the skiing. Of the 417 with a runs' median,
it's typically 110 m from half way, and over 343 m for one in ten.

| Resort        | Bottom | Top  | Half way | Median of the runs |
| ------------- | ------ | ---- | -------- | ------------------ |
| Sölden        | 1346   | 3247 | 2297     | 2373               |
| Kitzsteinhorn | 765    | 3026 | 1896     | 2432               |
| Val Thorens   | 885    | 3221 | 2053     | 2519               |
| Chamonix      | 996    | 3768 | 2382     | 1867               |

### Where it is

A real place on a run, not the middle of the map: the wind and snow depend on the model's grid cell. Of the points on the
resort's runs within 50 m of the median elevation, the one nearest to those points' centre, weighed by length. The
forecast is asked for that place, at the median elevation.

### What's shown

- **`middle` is the default** where there is one; otherwise the top, as now. The order stays top, middle, bottom.
- **The wind warning stays on the top's gusts**, whichever point is chosen, the bottom too: the lifts there may stop, and the
  weaker gusts lower down would hide it. It says "at the top", as the gusts in the days' table are the chosen point's.
- **The week's snow outside the forecast card** (a closed resort's card, the app's Overview) uses the default point too, so
  one page doesn't give two different numbers.
- **The trip finder stays on the top** (and the bottom for kids): its scores and test cases don't change.

## Limits

Open-Meteo's free plan, checked on 2026-12-24; 1.1 calls a point, three runs a day:

|                                 | Now     | With the middle | Limit         |
| ------------------------------- | ------- | --------------- | ------------- |
| Points                          | 1,754   | 2,163           |               |
| Calls a run                     | 1,929   | 2,379           | 5,000 an hour |
| Calls a day                     | 5,788   | 7,138           | 10,000        |
| Calls a day with one full rerun | 7,718   | 9,517           | 10,000        |
| Calls in 31 days                | 179,000 | 221,000         | 300,000       |

The room for a rerun runs out about 37 three-point resorts from now: then raise `MIN_MIDDLE_SPREAD_M` (1,000 m: 263 resorts before
the gap rule).

## Steps

### 1. liftradar: the ski tiles and the site

- [x] `ski-tiles/lift_links.py`: `middle: [lon, lat, m]` for each resort in `elevations.json`, for every resort with a
      median: the 700 m and 150 m rules are the fetcher's. DEVELOPMENT.md "Ski tiles"
- [x] `resort-weather.js`: the name "Middle", translated; an unknown name shows as its elevation alone (it broke the
      card); `defaultPoint()` (middle, else the highest), for the card and `closedSnow()` in `resort.js`; the windy days
      in `weekSummary()` from the top
- [x] Three tabs on a phone: the height under the name
- [x] `openapi.json` said 30 hours and 7 days: 72 and 14
- [x] Merged on 24 December (#300), which built the tiles: 1,013 of 1,014 resorts have `middle`, 409 of them by the rules

The types and the public descriptions wait for step 3: `npm run check` compares the types with the fetcher's published
schema, and `about.html` and `api.html` describe the data as it is.

### 2. The mobile app (iOS and Android)

- [ ] `weather_middle` in the 9 languages; the name in `PointChoice` (`Weather.swift`) and `pointNames` (`Weather.kt`)
- [ ] `Forecast.defaultPoint`: middle, else the highest. In the forecast's panel (`chosen` starts there, not at 0), the
      Overview's conditions (`ResortCards`) and the closed card (`ResortOverview`)
- [ ] `Forecast.summary` and `windWarning` take the gusts from the top
- [ ] Three segments on the smallest phones and with large text: iOS's `PointChoice` is `.fixedSize()`, so it may run off
      the screen
- [ ] The schema copy in `shared/schema`, tests with two and three points, README
- [ ] Release both

**Versions already installed** keep the top as the default and show the middle as "2373 m", with no name. Check them on a
small iPhone with a three-point file.

Checked on 24 December: on iPhones up to about 402 pt wide, in some languages, the Conditions tab shifts off the screen's
edge; on narrow Android phones the text wraps. Published all the same (decided that day), so the new version is due soon.

### 3. The fetcher

Last: the site has to know the name first, and the tiles have to publish `middle`.

- [x] `PointName` gets `"middle"` in `core/models/weather.py`; the schema
- [x] `enrich/elevations.py` reads `middle`; `points_of()` in `enrich/weather.py` adds it by the two rules; `order` gets
      bottom, middle, top. No `middle` in the tiles: two points, as now
- [x] Tests: 699 and 700 m, 149 and 150 m from an end, no `middle`
- [x] README, `docs/sources/shared.md` (points, calls), `data/sources.json`
- [ ] After merging: the 08:20 report run publishes the points, the 12:12 weather run fetches them. Look at its log for
      about 2,163 points, 429s and how long it took (about 4 minutes expected, the job's limit is 10). No `fetch.yml` by
      hand in the evening: many resorts then report their lifts closed

A resort that a report run doesn't read keeps its two points until it's next read.

Then, in liftradar:

- [x] `npm run types` with the new schema, and the cast in `defaultPoint()` goes
- [x] `about.html`, `api.html`, `openapi.json` and DEVELOPMENT.md "Ski tiles" say there's a middle; the 7 translations

## Undoing it

Set `MIN_MIDDLE_SPREAD_M` out of reach and run `fetch.yml` and `weather.yml`: the site and the app go back to the top.
Not in the evening, and don't revert the fetcher's code: its older models reject files with `middle`.
