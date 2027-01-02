# Developing liftradar

How the site is built, deployed and checked, for whoever changes it (people and agents alike). What the project is,
and the short way to run it, is in the [README](README.md).

## What's where


- **Data** (`main` of the private repo `LiftRadarEu/data`): published by the fetcher three times a day (08:20, 09:40, 13:40), the avalanche bulletins alone at 19:10 too. Don't edit it by hand: every publish replaces
  it. What each file holds, and its format, is in liftradar-fetcher's README
  ([Output](https://github.com/LiftRadarEu/fetcher#output) and "Data details"), with a JSON Schema for each in
  `schema/`; here only what the site reads it for:
  - `json/index.json`: every resort, with only what the table, map, sources, area and country pages read; the full
    report is `json/<country>/<resort>.json`, with the experimental `.details.json` (every lift and slope) and
    `.weather.json` beside it, for the resort page.
  - `history/<country>/<resort>.json`: the resort page's graphs and its "Change history" timeline
    (`assets/resort-timeline.js`, worked out day by day), and the Today page's news (see [Today page](#today-page));
    the experimental `history/<country>/<resort>.lifts.json` beside it (when each lift opened and closed, where the
    source lists its lifts; the resort file's `lift_history` names it, and a resort without it has none) adds the
    lift rows to that timeline, the resort page's "Lifts this season" card (a cell
    per lift and day, drawn in the browser only: too big for every page's HTML) and the Today page's "Lift by lift";
    `json/stats.json`: `stats.html`; `json/groups.json`: the
    resort page's group cards and the area pages. The sources described on `sources.html` aren't in the data
    (see [Sources page](#sources-page)).
  - `archive/` (every run's report) and `logs/` (each run's log) are in the data repo but not served by the site.
  - Villages merged into one ski area on 26 October 2026 keep their old links, e.g.
    `json/at/soell-skiwelt.json`, as copies of the area's report with its `id` (not in
    `index.json`); new links should use the area's, `json/at/skiwelt.json`. Their archives
    stop at that date, and they have no history. Ski Arlberg's three areas became one resort
    on 7 November 2026, `json/at/ski-arlberg.json`, before their season opened: the old files
    (`st-anton-am-arlberg`, `lech-zuers`, `warth-schroecken`) are gone.
- **Website** (branch `main`, this): `index.html` (the home page, `/`: see [Home page](#home-page)), `resorts.html`
  (`/resorts`, the table of every resort, "Resorts" in the menu, with its "More filters": see
  [Filters](#filters)),
  `finder.html` (in beta: the resorts ranked for a trip, linked from the home page: see [Resort finder](#resort-finder)),
  `map.html` (map),
  `/resort/<country>/<resort>` (one resort: all its data, its area on the map and
  its history, as graphs and as a timeline of what changed; a page built for each resort, see
  [Resort pages](#resort-pages); the old `resort.html?r=<country>/<resort>` sends the visitor there),
  `/area/<group>` (built the same way; `area.html?g=<group>` sends the visitor there: a linked ski area or a pass from `json/groups.json`: its totals, its
  resorts ranked and on the map, its lifts and slopes, and its season so far, summed from the members' files; a linked area's
  also every lift and slope by resort, as on a resort's page, each resort's snow, hours and forecast, and the way to its 3D map),
  each country's page (`/austria`, `/de/oesterreich`…, a country at a glance; see [Country pages](#country-pages)),
  each language's holiday page where it has one (`/pl/ferie-zimowe`: its country's school winter holidays and where the
  snow is for them; see [Holiday pages](#holiday-pages)),
  `/today` (`today.html`: what changed since the day before in every resort, and `/changes/<day>` for each earlier day;
  see [Today page](#today-page)),
  `compare.html?r=<country>/<resort>,area/<group>,…` (two to four resorts or linked ski areas side by side, an area's
  resorts added up as one by `assets/area-totals.js`; `assets/compare.js`, drawn in the browser
  only: today's numbers from `json/index.json`, then each resort's file and history and the ski tiles' `elevations.json`
  for its lifts by type, slopes by difficulty, elevations, steepness and season so far; linked from the resort page's
  and the linked area page's "Compare", the area page's resorts, the table's favourites and the table's "Compare" column: its toggles choose up to
  four resorts, kept in `localStorage` (`compare`) like the favourites, and while any are chosen a bar held at the
  bottom of the window names them, each a link to its page with a × to take it out, and opens the comparison),
  `3d.html?r=<country>/<resort>` (the resort in 3D, as a diorama), `api.html` (the JSON files, for developers: each file, its main fields and an example, then the experimental files
  (`.details.json`, `.weather.json`, `.lifts.json`, `experimental/changes/`), which can change without notice; with
  `openapi.json`: the same in OpenAPI 3.1, the experimental ones tagged "Experimental" and `x-experimental`, referring to
  the JSON Schemas by URL, so keep its paths and descriptions in step with `api.html`; its "API changes" lists, with the
  date, every change to what it documents: add one there with the change, and before changing or removing anything,
  write to the users who told us they use the API; its "Licence" puts the data under CC BY 4.0 as far as the rights are ours, as `about.html` and `openapi.json` say too), `sources.html` (data sources, incl. every website in the
  current data), `about.html` (what the values mean, and their caveats) and `privacy.html` (the privacy policy
  of the site and the phone apps, the URL the app stores ask for: keep it in step with what they download), plain
  static pages that load the JSON in the browser. No build step locally. Everything the site serves is in `web/`
  (the pages, `assets/`, `.well-known/`, `_headers`, `robots.txt`, `openapi.json`), at the address it has there:
  `about.html` and `assets/…` below are `web/about.html` and `web/assets/…` in the repo.
  The ski-area outlines, the resorts' points and the pistes and lifts on the map come from the ski
  tiles at `https://tiles.liftradar.eu/ski/`, built weekly and not kept in git; see [Ski tiles](#ski-tiles).
  `assets/mini-europe-light.webp`, `mini-europe-dark.webp` and `mini-europe.svg` are the shaded relief
  and country borders of Europe for the small map on the home page's map card, drawn by
  `scripts/mini_map.py` from Terrain Tiles and Natural Earth (see the script) in Europe's equal-area projection
  (Lambert, as ETRS89-LAEA); the page adds the resort dots from the data in the same projection, each sized by its
  km of slopes and with a halo that keeps it apart from its neighbours. On a computer the card shows all of it, on a
  phone the part around the Alps. Redraw them only if resorts appear outside their frame.

`.github/workflows/pages.yml` checks the data out with a read-only deploy key (the secret `DATA_READ_KEY`), combines both with `scripts/build.mjs` (as `npm run build` does locally, see [Running locally](#running-locally)), which adds the 3D engine, generates the translated pages (see [Translations](#translations)), the sources page's list (see [Sources page](#sources-page)) and the sitemap, minifies `assets/*.js` and `*.css` with esbuild, compacts `json/index.json` and versions the asset links, and deploys to the Cloudflare Worker `liftradar`, after the resort images to theirs (see [Social preview](#social-preview))
(the files, plus the MCP server at `/mcp`, see [MCP](#mcp); `wrangler.jsonc`; needs the `CLOUDFLARE_API_TOKEN` and
`CLOUDFLARE_ACCOUNT_ID` secrets), on every push to `main` and after every data update (the fetcher's workflows ask the Worker `liftradar-trigger`,
which starts it). It's
also at <https://liftradar.liftradar.workers.dev>. `_headers` lets any origin read `json/`,
`history/`, `schema/`, `experimental/` and `openapi.json`, and `404.html` is served for missing files (its lost skier is an inline SVG in
the colours of the footer's `assets/author.svg`; `assets/notfound.js` suggests the resorts the address looks most like,
from `json/index.json`, and searches them). Cloudflare redirects `about.html` to `/about` (and so on), keeping the query string: the deploy rewrites
the links to the pages without `.html`, so search engines don't reach them through a redirect. Every page but
`404.html` has a canonical address on liftradar.eu (the resort and area pages have theirs from the build; the 3D page's is its resort's page, set by `canonicalTo()`, so it isn't indexed as a page of its own), so the copy on
workers.dev and the addresses with filters aren't taken for duplicates.

## Filters

The table (`resorts.html`, `assets/table.js`, `assets/resorts.css`) and the map (`map.html`, `assets/map.js`) have the same filters, as the
apps do: status, country and region, night skiing and sledge runs, and a slider with two handles for each of the ski area's size (km of slopes), all
its lifts, all its slopes, its open lifts, its open km of slopes, the snow on the mountain, the fresh snow, its highest
point and its vertical drop (`RANGE_FILTERS` in `assets/filters.js`; the table's "More filters", the map's "Size of the
area" and "Today"). The sliders (`.range` in `style.css`) go by uneven steps, the last one "no upper limit", and a
resort without the value is left out while its filter is set. The highest point and the vertical drop are its highest
and lowest lift or slope from the ski tiles' `elevations.json` (see [Ski tiles](#ski-tiles)), loaded after the page;
without the tiles, those two filters leave nothing. The table also searches by name (`q`), with the
linked ski areas of that name over the resorts (`areaRow()`: their resorts added up), and keeps its order
(`sort`); the map keeps its markers' number in `localStorage`, not in the address.

Both keep the filters in the address in the same form (`readPlaces()`, `writeFilters()` and `withFilters()` in
`filters.js`), so a link to either can be shared, and each page links to the other with its filters: the table's
"Show them on the map →" beside the count, the map's header link to the table and its "Show them in the table →"
under the filters.

- `status=open,closed`: the statuses shown.
- `country=at,ch`: whole countries.
- `region=it:Lombardia`: a region, with its country's code (`at:` alone is the resorts without a region), once for each
  region. A country with only some of its regions chosen is in `region=` only, not in `country=`.
- `night=1&sledging=1`: only the resorts with night skiing, with sledge runs (`HAS_FILTERS`; both: those that have
  both), from the index's `has_night_skiing` and `has_sled_runs`. They say that the resort has it, as far as we know,
  not that it's on today. While no resort in the data has the field, its chip isn't shown and its param is ignored.
- `km=100-&lifts=-30&snow=50-100`: a slider's range, from-to on its steps, either end left out when open. The names
  are `km`, `lifts`, `slopes`, `lifts_open`, `km_open`, `snow`, `fresh`, `top` and `drop`.

The table's country menu and region list show one country, or one region of it; more (from the map) show as one
chip over the table naming them, which choosing a country replaces. Older addresses still open with the same filters:
the table's `?country=at&region=Tirol` reads as `?region=at:Tirol` (and is rewritten so), and the map's are the
form above. The filters set show as chips over the table and over the map, each with its ×. With `#filters` the
table's panel opens; with `#results` (the home page's quick searches and its search's Enter) the page starts at the
toolbar, past its title.

## My region

A visitor can make one place their region: a country, or one region of it, with the pin ("Set as my region") beside
the place filter of the table, the map (in its bar of active filters, while one place is chosen), Today and Stats.
It's kept only in the browser, like the favourites (`localStorage` `home-place`, `{"country": "at", "region":
"Tirol"}`, `region` empty for a whole country), and the pin, filled ("My region"), forgets it again. The code is in
`home-place.js` (`homePlace()`, `addHomePlace()`, `chosePlace()`, `homePlaceButton()`, `homePlaceMenu()`).

- Those four pages open with it when their address names no place (`country=`, `region=`): it's put in their
  params as `?country=at&region=Tirol` and so in the address, as if chosen there. An address with a place always
  wins, so a shared link shows the same everywhere; the map opened on a resort (`?r=`) leaves it out, and so do the
  pages the build draws (`window.PRERENDER`).
- On every page, a filled pin in the header names it (before the links; on phones, where they fill the row, in a row
  of its own under them, and on the map beside the update time); its menu turns it off for the visit ("See all of Europe on this
  visit", `sessionStorage` `home-place-off`) or on again, and forgets it. Choosing "All countries" (or clearing the
  map's places, or the table's "Show all") also turns it off for the visit, and choosing the region itself turns it
  back on; another place changes nothing. Off, the header's pin stays, greyed and crossed out.
- The home page stays about all of Europe, with a card for the region at the top ("Your region today", `home.js`
  `showRegion()`: its totals, its biggest resorts, links to the table, Today and the map there). Its other links to
  the table and Today, and its search, carry `country=all` while the region is on, which no page takes as a place, so
  they show all of Europe as the page does.
- The table, searching, offers the matches the place leaves out ("3 more outside Tirol →"), which shows all places.

## Home page

`index.html` (`assets/home.js`, `assets/home.css`) is the first page, `/` in each language (`/pl/`). Until December
2026 that was the table, now at `/resorts`: the home page sends its old addresses there, those with the table's
filters or `#filters`/`#results` (`/?country=at`, a script in its `<head>`, before `lang.js`); `/home`, where the home
page's draft was, sends to `/` (`_redirects`). Its title row is the other
pages' (`.title-row` with `h1.page`, the update time on the right, and a `.lede` under it, as on Today and Stats).
It has a search that stays at
the top of the window as the page scrolls (the resorts by their names, aliases and groups as the table's, and the
countries, to their pages; the best matching names first, `matchRank()`; Enter opens the table with the search at its results, or the one result there is or that's clearly meant, `directMatch()`), quick
searches (the table with its filters set), cards for those without a resort in mind (the finder, the language's holiday
page while its holidays are near, night skiing and the toboggan runs, each with a number from the data: `scripts/ways.mjs`
adds all but the finder's at build time), the day's news from the Today page's latest day file
(`experimental/changes/<day>.json`, see [Today page](#today-page)): its totals against the day before and a few of
its notable events (`notable()` in `assets/changes.js`, at most four of a kind), the map, the comparison (the
visitor's favourites, else the two biggest open areas), the stats and the API (a resort's file as it is now, cut
short: the first favourite, else the biggest open area), and the biggest countries (each one's open
resorts, lifts and km, and its open resorts over the last 30 days from `json/stats.json`), the biggest resorts
today (the most open km, then the biggest of the others when fewer are open), every ski region
(a shared pass) from `json/groups.json` (each to its page, with how many of its resorts are open) and where the data comes from. On
a phone it shows less: fewer tiles and big resorts, and the countries as rows without graphs. It draws the small map with
`miniMap()` in `assets/home.js`.

The build draws it in each language (`scripts/home.mjs`, after `changes.mjs`, with `home.js` run as for the other
drawn pages, [Resort pages](#resort-pages)): what's the same for everyone (`drawPage()`: the update time, the day's
news, the countries and their graphs, the biggest resorts, the ski areas, the comparison and the API's sample for a
visitor without favourites) is in
the HTML, marked `main[data-built]`, with today's numbers in its description. In the browser `home.js` doesn't draw
those again: it reads the index and the groups (`loadData()`) once the page is shown, or at once for a visitor with
favourites, for what's the visitor's own (the favourites, and the comparison and the sample from them), the small
map, and the search's results (which wait for it the first time). Unbuilt (a page that failed to draw goes out as it
is) it draws everything itself. The dev server draws it as it's asked for. It has a `WebSite` and a `Dataset` (the
API) in JSON-LD.

## Resort finder

`finder.html` (`assets/finder-core.js`, `assets/finder.js`, `assets/finder.css`) is in beta ("Beta" by its title and on
the home page's banner): the resorts ranked for a trip, at `/finder` in each language, linked from the home page's
banner under the quick searches ("Not sure where to go yet?") and in the sitemap. Drawn in the browser only, from
`json/index.json`, `json/groups.json` and the ski tiles' `elevations.json` (see [Ski tiles](#ski-tiles)); then the
resort file (`json/<country>/<id>.json`, for its `season`) and, for a last-minute trip or one that starts within the
forecast's 14 days, the `.weather.json` of every resort left when the places chosen leave 150 or fewer, else of the
best 100 (last minute) or 60 (or of all those shown, if more), which are ranked again with them, before the rest,
those closed on all of the trip's days by their season left out (the count says how many). It shows 20 at first, and 20 more at each "Show more". Last minute (the
default) has no date, and a trip starts tomorrow at the earliest (`firstDay()`: nobody looks for today any more): a
weekend is the next one not yet begun (`nextSaturday()`: Saturday and Sunday; on a Saturday or a Sunday, the following
one); for a day or a week, for each resort it takes the days of the forecast from tomorrow (among those its season, when announced, has it open on) whose weather suits the trip best (`weatherScore()`: fresh snow
and sunshine as much as the visitor weighed them, the wind, and with kids mild weather), the earliest of equals, and
shows them on its card. Otherwise the trip is a range of
dates, from one day to another (at most 14 days, a weekend at first), each end keeping the other on its side.

No resort is ranked until two questions are answered (`questions()`): when (last minute with a day, a weekend or a
week, or dates) and who skis (a level at least). A visitor without them in the address gets the questions first, one
at a time in place of the panel and the results (`questionsFirst()`): when (a day, the weekend, a week, or dates), who's
going (a kind of trip from `GROUPS`, or the levels picked one by one), what matters (the priorities, the size and "only open now", set by who's going: a group's own, or `levelDefaults()` for the levels, as the group they're nearest) and where (all of Europe, or countries picked, each with its regions under it: the whole country or some of them),
then the results, the panel changing the answers ("Start over", beside its first heading, forgets them and asks again) (on a phone closed, its button showing them). An address with both (a
shared link) ranks at once; one with only when (a holiday page's link, with the period's dates) starts at who's going,
the dates shown over it and "Back" leading to them; a visitor who unpresses every level in the panel gets the two questions, ticked as
they're answered, in the results' place, and on a phone a disabled "Show the resorts".

The filters are the map's (see `filterPanel()` in `assets/map.js`), in a panel beside the results (over them on a
phone, closed, its button showing the answers): rows of buttons for when, how long (last minute), the resort's size and each priority, two
dates for a range, chips for who's going (`GROUPS`: with kids, a mixed group, advanced friends, each setting the
levels, the size and the priorities, pressed while the levels and size are its own; with kids also `kids=1`, pressed
while it's set, and pressed again unsets it), for who skis and for the
status, and the countries with a count each and their regions under them, a search over both (the
places and status chosen aren't repeated over the results: they're the panel's, and on a phone its button shows them). Its styles are a copy of `map.css`'s, laid out on the
page rather than over a map. They're kept in the address by the map's names where they're the same
(`?days=3&level=beginner,advanced&size=small&country=at&region=fr:Savoie&status=open&snow=2` for last minute;
`from=2026-12-12&to=2026-12-15` instead of `days` for a range of dates).

The ranking is `assets/finder-core.js` (`FinderCore`), on its own so the apps run the same file (JavaScriptCore on
iOS, QuickJS on Android) and get the same results: no page, no fetching, no clock, no language. The page (`finder.js`)
fetches, asks and draws, and passes it today's date in Vienna (as the Today page); the core gives the resorts ranked,
each criterion's score and its whys as `{key, params}`, the key the English the translations know (the core's `t()`
only makes them, so `translate.mjs` finds its strings), the params numbers, days (`yyyy-mm-dd`) or whys of their own,
which the page formats (`say()`). A run, as the page and the apps do it: `candidates()` once, then for the answers
`tripOf()`, `shortlist()`, `toCheck()` (whose forecast and resort file to read) and `rankAgain()` with them; equals are
ordered by their key, so every engine sorts them alike. Its cases are in `scripts/finder-cases/`: the data of 26
resorts of a day (`data.json`, with three made-up seasons), six trips (`cases.json`) and their results
(`expected.json`, scores rounded to 10 decimals), which `scripts/finder-core.test.mjs` checks (`npm run check`) and
the apps' tests check too. After a change to the rules, `node scripts/finder-cases.mjs` writes the results again: their
diff is what the change does; `--from <data dir>` takes the data again from a data folder (with `ski/v1/`).

Each criterion scores a resort 0 to 1, and its score is their mean, weighed by what the visitor chose ("doesn't
matter" 0, "matters" 1, "very important" 2.5); a criterion without data counts 0.4, and the card says so.

- Slopes for you (1.5, with a level chosen): the map's km of each difficulty (`gradient_by_difficulty`) and how steep
  the runs are (`gradient.km_by_band`), against what each level wants; for a mixed group the level it suits least counts.
- Sure snow: the runs' km above the snow line (`snowLine()`), both as a share and in km (60 km is the most: a big
  area with a third of it high has more good snow than a small one all high; a 500 m band the line crosses counts for
  its part above it), and their median elevation against the line; from November to April's ends of the season, the
  share facing north too; for a trip within 14 days, the snow on the mountain now as much. The line goes by the
  resort's latitude, 1500 m at 46° (the middle of the Alps) and 100 m lower for each degree north (at least 300 m), higher
  to the south (1850 m in the Pyrenees, 2400 m in the Sierra Nevada), and by the month: as it is in January and
  February, 150 m higher in December and March, 450 m in November and April, 800 m in October and May.
- Size (1, or 1.5 for cozy or big): the km of slopes, the whole linked area's for one of its members. Enough (the
  default): against what the trip's length wants (20 km for a day, 50 for two or three, 100 for four and more). Big:
  the more the better (10 km none of it, all from 150 km for a day, 200 for two or three, 300 for longer). Cozy: all
  of it from 10 to 40 km for a day, 20 to 40 for two or three, 40 to 60 for longer; with fewer less, down to half, with
  more less, none 110 km further. Only the best member of a linked area is listed.
- Not too high (1.5, with kids): high up it's cold and windy, and glaciers are up there. By the share of the runs'
  km above 2500 m (up to 20% is fine, 60% none of it) and, half as much again for each 10%, above 3000 m.
- Weather for kids (1.5, with kids, only with the forecast): mild days. The mean of the days' highest temperatures at
  the bottom and the top (-2 °C is fine, -12 °C none of it, 0.35 of it), the mean of the days' strongest gusts at the
  top (30 km/h fine, 70 km/h none, 0.25), the rain or snow a day at both (10 mm is none, 0.25), the sun (6 h, 0.15).
- Fresh snow (for those who want powder; only with the forecast): the snow forecast at the top in the 3 days before
  and during the trip, and for a trip that starts today or tomorrow the fresh snow reported now; each cm a little less
  than the one before, with no most (20 cm is half of it, 40 cm three quarters, 80 cm nearly all).
- Sunshine: the forecast's mean hours of sun on the trip's days at the top (8 h is the most), and a quarter the share
  of slopes facing south; without the forecast, that share alone, at 0.4 of the weight chosen (`SUN_UNFORECAST`).
- Open now (for a trip within 7 days, last minute from the days chosen for the resort; 2 within 2 days, else 1): the
  mean of the share of lifts open and of the slopes open (in km, else counted), none when closed, 0.15 without a
  report from the resort.
- Season (2, where the resort announced its first or last day, `season` in its file): the share of the trip's days
  (last minute, the days chosen for the resort) between them, an unknown one left open; none, and the resort is left
  out.
- Wind (1, for everyone, only with the forecast): the strongest gusts at the top on the trip's days, from 50 km/h
  (none) to 100 (all), times how high the top is (a third at 1000 m and under, all of it from 2500 m), so a strong wind
  ranks a high resort a little lower, as its upper lifts are the first to stop.

On top of that mean comes a bonus for a shared ski pass (`PASS_BONUS`, at most 0.05 and half of what the score lacks to 1), so a resort
without one loses nothing: the other resorts of its `region` group in `json/groups.json` (Galtür, Kappl and See for
Ischgl), except those of its own linked area, whose km its size counts already. By their km, each one's by its distance
in a straight line (all of it up to 15 km, none from 30: Aramón's areas are 300 km apart, and a road round the
mountains can be longer than it looks), 50 km half of it and 100 km three quarters; and by the trip's length, none for
two days, half for four, all from six. For a trip within 7 days, without those closed now.

So that one big pass doesn't fill the top of the list (Dolomiti Superski had four of the first five for a holiday with
kids), at most two resorts of one shared pass are among the first ten (`PASS_LIMIT`, `spread()`): the next in line takes
the place of a third when its score is at most 0.1 lower. The scores stay, so one further down can have a higher one.
Not when the visitor picked regions, often a single pass.

The score shows in a ring that fills as far as it goes.

## App links

The phone apps (the liftradar-mobile repo) open the site's pages they can show, when the site vouches for
them: the first page (`/`), `/resort?r=<country>/<id>[&view=3d]` and `/resort/<country>/<id>` (the apps read the
resort from the path from their next version on; the one before opens its first screen), the 3D page (`/3d?r=…`), the map (`/map[?r=…]`,
with the filters of [Filters](#filters): a link with them replaces the app's), the table (`/resorts`, with its filters: the
apps' Resorts tab, on the same filters as their map; an app from before it: on Android the browser, on iOS the app as it was)
and the Today page (`/today`, each day's `/changes/<day>`, but not the feeds beside them, `/changes/<country>.xml`; the
apps' Today tab; an app from before it: on Android the browser, on iOS the app as it was), the stats page (`/stats`: the
apps' Today tab, on its Stats), the resort finder (`/finder`, with its answers, `?days=3&level=beginner&country=at…`:
the apps' "Where to go" tab with them; an app from before them: on Android the browser, on iOS the app as it was) and a
ski area's page (`/area/<id>`, `/area?g=<id>`: the apps' area page from their next version on; one before opens its
first screen), in each language (`/pl/`, `/pl/resort`, `/pl/resort/<country>/<id>`…) and as `.html`. Not the site's
other pages (about, the API, the JSON files), which a link still opens in the browser. `.well-known/apple-app-site-association` does it for iOS (the company team's app
ID, `85CCW66723.eu.liftradar.app`; `_headers` serves it as JSON), once the app has the Associated Domains
capability. Android's `.well-known/assetlinks.json` names the app (`eu.liftradar.app`) by the SHA-256 fingerprint of
the key Google Play signs it with (Play Console, the app signing key's certificate); Android checks it when the app
is installed or updated, and then opens those links in the app without asking. A build signed with another key
(the upload key, a debug build) isn't covered and opens them in the browser.

## Sitemap

`scripts/sitemap.mjs` writes `sitemap.xml` on deploy, from the site as it goes out: every page in every language,
each resort's own page (`/resort/<country>/<id>`; not its 3D map, whose canonical address is the resort's page), and each group's
own page (`/area/<id>`), each day's page of the Today page (`/changes/<day>`), the holiday, night skiing and toboggan pages that may be indexed
(with the data's day as `lastmod`; see [Holiday pages](#holiday-pages)), at the addresses without `.html`, the
resort and area pages only where the build wrote them. A resort's page has a `lastmod`: the day of the last run whose
status or numbers (open lifts, slopes, km, snow) differ from the run before, from its `history/` file, not the time
of every run, which would make it worthless to search engines.
Translations with `noindex` (still partly in English) are left out, and so are the resort and area pages built from them. `robots.txt` points to it; Cloudflare adds its own lines to it.

## AI assistants

The site is meant to be read and cited by AI assistants (ChatGPT, Gemini, Perplexity, Claude) as by search engines:
what it does for them:

- `robots.txt` lets every crawler read everything, and names the AI assistants' search and on-demand crawlers
  (`OAI-SearchBot`, `ChatGPT-User`, `Claude-SearchBot`, `Claude-User`, `PerplexityBot`, `Perplexity-User`) so the
  intent is plain. Cloudflare's AI Crawl Control (Bot Preference Sync) may add its own lines.
- `llms.txt` (written by hand: keep its addresses in step with the site's) sums up the site, the data and the MCP
  server for agents.
- A resort's page says its status in one sentence with when it was read (`summary()` in `resort.js`, the `.lede`
  under the status row, in a `<time datetime>`), names each lift's, slope's and group member's status as hidden
  text (`.sr-only`) beside its coloured dot, and links its JSON file in `<head>` (`rel="alternate"`,
  `type="application/json"`). Its JSON-LD has a `WebPage` with `dateModified` (when the report was read) besides the
  `SkiResort`.
- The home page's JSON-LD has the `Organization` (with its GitHub and app store links as `sameAs`) and the `Dataset`
  with `dateModified` (the index's `generated_at`, set by `scripts/home.mjs`); `api.html` has a `WebAPI`.
- A resort page's `SkiResort` has `sameAs`: its Wikidata item and its Wikipedia articles (in the page's language and
  in English), from `wikidata.json`, which `scripts/wikidata.mjs` writes (run by hand now and then, with
  `--data ../liftradar-data`; it reads Wikidata's query service, so Node needs `NODE_USE_ENV_PROXY=1` behind a proxy).
  It matches strictly (the resort's own name, the nearest ski resort or area item within 25 km, not a village's,
  not one several resorts share): about a fifth of the resorts. Fix a wrong or missing one in the file's `fixed`
  (an item, or `null` for none), which the script keeps; review the diff before committing.
- IndexNow: after a data deploy (dispatched by `liftradar-trigger`), `scripts/indexnow.mjs` sends Bing (whose index
  ChatGPT's and Copilot's search read) and the other engines that take IndexNow the resort pages whose status or
  numbers changed since the data deployed before (its `generated_at`, read from the live site before the deploy),
  in every language, with the home and Today pages. The key is public by design: IndexNow checks it at
  `/<key>.txt` (`web/`). `--dry-run` lists the addresses without sending them. A failure doesn't stop the deploy.

## Social preview

Each page's `<head>` has a `description` and Open Graph tags, for the card a link shows on social media and in
chats; the translations get theirs from `i18n/<language>.json`, and `og:url` follows the canonical. Crawlers don't
run scripts, so `area?g=…` and `resort?r=…` (which send the visitor on) show the site's card; the country pages and the
resorts' and areas' own pages ([Resort pages](#resort-pages)) have their own texts. Each resort's own pages also have
an image of their own in each language, `og/<country>/<id>.png` in English and `<language>/og/<country>/<id>.png`
(`imagePath()` in `scripts/prerender.mjs`) on `https://img.liftradar.eu` (`IMAGES` there): `scripts/og.mjs` draws them on deploy, before the pages, in the site
image's look, with the resort's name, region and country (`Intl`'s name in the language), and its size (lifts, km of
slopes, its lowest and highest lift from the ski tiles' elevations; the words from `i18n/`, which `npm run check`
checks as the pages'), with SVG to PNG by [resvg](https://github.com/thx/resvg-js) and the Inter font (both npm
packages, only in the build). Drawing them all takes about 95 s, so the build keeps them in a cache (`--image-cache`,
`.cache/og` locally; `pages.yml` keeps it between deploys with `actions/cache`), each named by a hash of what it shows
(the drawing code, the fonts and the texts): it draws only those that changed, usually a few. They're six files per
resort (about 6,000), so they're not in the site, which Cloudflare limits to 20,000 files: the build draws them into a
folder of their own (`--images`, `_images/` when left out, git-ignored), and `pages.yml` deploys it, before the site,
to a Worker of their own, `liftradar-images` (`images/wrangler.jsonc`, no script), with 20,000 files of its own. It
deploys them only when they changed (about a third of the deploys): the build writes a hash of every image and its
address to `build.txt` beside them, once they're all drawn, and `pages.yml` compares it with
`https://img.liftradar.eu/build.txt`; without it, the deployed images stay as they are. Its
domain is attached in Cloudflare by hand (Workers & Pages → liftradar-images → Settings → Domains & Routes → Custom
domain: `img.liftradar.eu`). The images were on the site at `/og/` and `/<language>/og/` until December 2026:
`web/_redirects` sends those addresses there, for the cards social networks keep. Each language still adds about 1,050
files to the site (its page per resort, its area and day pages) and about 1,000 images; the site is about 13,500 files
in December 2026. Nothing of today goes in the images: social networks and chats keep an image for days, so today's numbers are in
`og:description`; an image that doesn't change isn't uploaded again on deploy. Without it (the build goes on if it
fails, and `npm run dev` doesn't draw them) a page has the site's image. The site's image,
`assets/og.png` (1200×630, also the README's header), is drawn in `scripts/og-image.svg`; after changing it:

```bash
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless --hide-scrollbars --window-size=1200,630 --screenshot="$PWD/web/assets/og.png" "file://$PWD/scripts/og-image.svg"
```

## About the data

What readers need to know (timing, status, snow, lifts and slopes, avalanche danger, the map,
history, and a section for developers) is on the site: [About the data](https://liftradar.eu/about.html)
(`about.html`). It keeps to what matters to a reader: how each value is computed per source is in
`../liftradar-fetcher/README.md`, "Data details". Keep both up to date with the fetcher. The format is defined by the JSON Schema in `schema/`
(`resort.schema.json`, `index.schema.json`, `history.schema.json`, `stats.schema.json`).

Where each resort's data comes from is on [Sources](https://liftradar.eu/sources.html) (`sources.html`, which lists
every website in the current data) and, with what isn't covered yet, in `../liftradar-fetcher/docs/sources/` (one file per country).

Each file's `source_details` lists the sources used for that report, each once, by its website's home page (never the
addresses the fetcher reads: an API, a JSON file; a page only for credit and licence pages and the resort's Fnugg page),
as sources with current conditions and sources with the resort's fixed information, each with `attribution_required` (`true` for Fnugg and the data providers such as Lumiplan or Intermaps, `null`, not checked, for the rest; `api.html` asks to credit both);
the site shows them on `sources.html`, the resort page and the area page. The index's deprecated `sources` (the same
URLs, plain) isn't read by the site; the reports' was removed on 19 December 2026, with their `errors`.

### Areas

Each resort's outline and point on the map are made weekly from OpenSkiData's lifts and pistes
(see [Ski tiles](#ski-tiles)): a new resort gets them with the next build, or straight away by
running `ski.yml` by hand. Nearly every resort has one (`counts.areas` in the ski tiles' `meta.json`
says how many areas); the others are a marker at their `location`, with no OpenSkiData lift within 3 km.

## Running locally

```sh
npm install   # once
npm run dev   # http://localhost:8000
```

The pages need data, and `npm run dev` gets the site's: `https://liftradar.eu/data.tar.gz`, which every build makes
(`json/`, `history/`, `schema/`, and the ski tiles' `meta.json` and elevations, which some pages are drawn with),
unpacked into `.data/` (git-ignored) by `scripts/data.mjs`. Each start downloads it again only when there's a newer one
(its `ETag`); when it can't, it goes on with the last. `npm run data` only downloads it, and `npm run data -- --from
<url>` takes another address, such as a preview's, until the next start. The build leaves the archive out, with a
warning, if it nears Cloudflare's 25 MiB a file (it's about 5 MB).

It serves `web/` as it is (`scripts/serve.mjs`): an edit shows on reload, `/cs/`, `/de/`, `/es/`, `/fr/`, `/it/`, `/nl/` and `/pl/`
translated as they're asked for, `/about` as `about.html` and missing addresses as `404.html`, as on Cloudflare.
It unpacks the 3D engine first if it isn't here yet (see [3D engine](#3d-engine)). 
To use other data, such as a fetch's `public/` or, with access to it, a clone of the data repo (`git clone
https://github.com/LiftRadarEu/data.git ../liftradar-data`), give its folder: `npm run dev -- --data ../liftradar-data`. Or link its `json/`, `history/`, `schema/` and
`ski/` in `web/` (git-ignored), which come before the download:
`for part in json history schema; do ln -sfn ../../liftradar-data/$part web/; done`. With them there, any static
server works too, without the translations (`python3 -m http.server -d web`). The ski tiles the data doesn't have are
read from tiles.liftradar.eu; to work on them, build them as in [Ski tiles](#ski-tiles), or unpack them from the
release `ski-latest`, into the data's `ski/`.

To see exactly what's deployed, build it, then serve the build with the MCP server, as Cloudflare does:

```sh
npm run data                     # the site's current data, into .data/
npm run build -- --data .data    # into _site/ and _images/ (git-ignored), as pages.yml does
npm run preview                  # http://localhost:8787, /mcp included
```

Static checks, also run on every push (`.github/workflows/checks.yml`):

```sh
npm install        # once
npm run check      # Biome (JS, CSS), the links the build stops on, html-validate (translated pages too), the type check, the MCP test, the lift matching's test, ruff (scripts/, ski-tiles/)
npm run format     # format the JS, the CSS and the Python (scripts/, ski-tiles/); HTML is validated but not formatted
```

### Type check

`npm run check` also runs TypeScript over `assets/*.js`, so a field the data doesn't have, or a value that
can be `null` used as if it couldn't, fails the check. Only checked: the pages still load the plain `.js`
files, with no build step (the deploy bundles them, see [Scripts](#scripts)). Types go in JSDoc comments, e.g.
`/** @param {IndexResort} r */`, and a type another module defines comes with `/** @import { Place } from
"./home-place.js" */`.

- `types/*.d.ts` other than `globals.d.ts` are the data's types, generated by `npm run types` from the
  fetcher's JSON Schemas in `schema/`, the ski tiles' `ski-tiles/ski-tile.schema.json` and the Today page's
  `scripts/changes-*.schema.json` (whose tuples carry a `tsType`, as the generator doesn't read `prefixItems`). Its schemas list
  every field it writes as required (a missing value is `null`), all but the snow's
  `condition_type`, written but optional so it can be dropped later: read it with a fallback (`condition`). Run it
  after a schema change; `npm run check` fails while they differ (with `schema/` linked, as above).
- `types/globals.d.ts` gives them short names (`Index`, `IndexResort`, `Resort`, `ResortHistory`, `Stats`,
  `SkiTile`, `SkiLift`, ...), and declares `mlcontour`, which the map pages load from a CDN (MapLibre's types come
  with its import).
  The pages' own elements (`getElementById`, `querySelector`) are typed `any`: the check is for the data.
- `jsconfig.json` checks every script in `assets/` (`types/pages/site.json`: modules, each with its imports) and
  the Worker's (`types/pages/mcp.json`). A new script is checked as it is.

## Sources page

`sources.html` describes every source the data comes from, and lists every website in the current data. The
descriptions are liftradar-fetcher's, and aren't published: the site's build reads them from that private repo, its
`src/liftradar_fetcher/data/sources_page.json` (sections, each source's name, links, what it gives and a caveat;
Markdown links in the text), so a new or changed source needs no change here and shows with the next deploy. The
fetcher writes that file from its `data/sources.json` with every link by its site's home page, as `source_details` does
(a licence or credit page whole): the pages it reads aren't shown.

On deploy `scripts/lists.mjs` draws them into every language's page (by `assets/sources.js`'s `prerender()`, as the
[Resort pages](#resort-pages)), and the build stops without the file: `--sources <file>`, the fetcher's checkout next
to this repo when left out (`scripts/sources-page.mjs`). `pages.yml` checks out only that file, with
`FETCHER_DEPLOY_KEY`, the private half of a read-only deploy key on liftradar-fetcher. Unbuilt (`npm run dev`, which
takes `--sources` too), `assets/sources.js` fetches them from `/sources_page.json`, which only the dev server answers.
The build also leaves out `json/sources.json` and its schema, which older data still has. They stay in English
(`<div lang="en">`), as the fetcher writes them. The page's own part, the map's sources (OpenStreetMap, OpenSkiData,
the map's libraries and terrain), is written in `sources.html`.

## Translations

The site is written in English; `/cs/`, `/de/`, `/es/`, `/fr/`, `/it/`, `/nl/` and `/pl/` are generated from it on deploy by
`scripts/translate.mjs`, from `i18n/<language>.json`, which map English to each language. The data stays at the root, and isn't translated (`condition`
is in the source's language). What can be translated:

- In the HTML, an element marked `data-i18n` (its inner HTML is the key, or the name it's given), and
  `aria-label`, `placeholder`, `title` and `alt`.
- In the scripts, `t("…")`, with a literal string, `{names}` for values, and an object of plural forms in the
  dictionary. English has no dictionary, so a count that can be 1 has its singular in `ENGLISH_ONE` in
  `assets/i18n.js` ("1 lift"), used when `{n}` is 1; a count given as text ("9/22") takes the plural form `other`. Text after a `|` isn't shown in English: it tells apart words that need two translations.
- `<div lang="en">` marks what stays English for now (the source lists in `sources.html`).

Always edit the English; never the generated pages. Each marked block's English text is its key in the
dictionary, so a changed block shows in English until it's translated, and can't show an outdated translation.
`npm run check` lists what's missing and what's no longer used (the old text's entry, to replace), and fails
if a translation loses a `{name}` or a tag. Only a link to avalanches.org may have a
different address in a translation (the avalanche danger scale's PDF in each language, in `about.html`): open it after a change.

A block over 200 characters (the long paragraphs of the text pages) has a name instead, `data-i18n="about-sources"`
(the page and what the block is about), so a small edit doesn't mean pasting the whole paragraph again in each
dictionary. Its translation records the English it was made from, as a fingerprint:
`"about-sources": {"text": "Jede Zahl …", "en": "46873d6a"}`. After the English changes, the old translation
still shows, and `npm run check` lists it as outdated: update the translation and its `en` (or, when the change
doesn't touch the meaning, a typo, say, `node scripts/translate.mjs --accept about-sources` updates the
fingerprints in every language). `npm run check` fails on a block over 200 characters without a name, and on a
named block's translation without `en`. It also generates the translated pages (as below) and validates them
with the English ones.

`assets/lang.js` sends visitors arriving on an English page to the translation their browser prefers. The
language menu in the header overrides that, and the choice is remembered in `localStorage`. Links to a
translation always stay there.

Another language needs its own `i18n/<language>.json`, an entry in `LANGUAGES` in `assets/lang.js`, a link in
the language menu of each page's header (and of `scripts/country.html`), its `hreflang` alternates, its flag in
`assets/style.css` (`.lang-menu a[hreflang]`), its country slugs in `assets/countries.js`, and its paths in
`.well-known/apple-app-site-association` once the app knows the language (`languages` in its `DeepLink.swift`: until
then, its links would open an app that can't read them; the apps read `/cs/` from 1.7.0 on, and don't know `/es/` and `/nl/` yet); `<html lang>` then sets the dates, numbers and country names. Each language
adds about 1,050 files to the site, which Cloudflare limits to 20,000, and about 1,000 to the resort images' Worker
(see the resort images above).

## Country pages

Each country has a page of its own in each language, at an address in that language: `/austria`, `/de/oesterreich`,
`/cs/rakousko`, `/fr/autriche`, `/it/austria`, `/pl/austria` (the slugs are in `assets/countries.js`, which the pages load to link to
them and the scripts read: a new country needs its line there). `scripts/countries.mjs` builds them on deploy, after
the translations, from `scripts/country.html` (the template, translated as the other pages) and `json/index.json`:
each with its title and description (the country's name, how many resorts, how many open), its canonical address,
language alternates and `x-default` (before `lang.js`, which sends a visitor to their language's version by them), its
breadcrumbs as JSON-LD, the header's Table, Map and Stats links filtered to the country, the other countries' pages,
and the page itself, drawn by `assets/country.js` at build time as the resort pages are (see [Resort pages](#resort-pages)):
how much is open, a resort of the day (one of the open resorts, else of all, picked by a hash of the day in Vienna
and the country: the build's day, until the next build), the records (the biggest ski area, the most lifts, the
highest lift and the biggest vertical drop, the last two from the ski tiles' `elevations.json`, left out when the
build has no ski tiles), the country in numbers (totals and medians of the resorts we follow), the regions with their
resorts, and the linked areas and passes from
`json/groups.json`. `<main data-built>` tells `country.js` in the browser that it's drawn: it draws only the map (from
`json/index.json`) and the season so far (from `json/stats.json`). `npm run dev` builds a page as it's asked for;
`npm run check` builds them from made-up resorts, to validate them and count their strings. The sitemap lists them,
and the table, the resort and area pages, the home page and the table's list of countries link to them. That list
(`#country-pages` in `resorts.html`) is every country in `assets/countries.js`, by its name in the page's language: drawn
on deploy by `scripts/lists.mjs`, and by `assets/table.js` when the page wasn't built. A link to
`/<English slug>` in a page goes to the country's page in the page's language once translated (`translate.mjs`).

## Holiday pages

A language can have a page about its countries' school winter holidays (`/pl/ferie-zimowe`, Poland's ferie;
`/de/winterferien`, Germany's, Austria's and Switzerland's; `/cs/jarni-prazdniny`, Czechia's;
`/nl/voorjaarsvakantie`, the Netherlands' and Belgium's; `/fr/vacances-d-hiver`, France's, Belgium's and
Switzerland's; `/it/settimana-bianca`, Italy's Carnevale and Easter; `/es/semana-blanca`, Spain's semana blanca and
Semana Santa; `/half-term-skiing`, the UK's half term, with dates as written there): when they
are, region by region, then every country's holidays week by week (when the slopes are busiest), where the snow is for
them now, in the countries its people go to ski, and three questions answered. It's for the searches around the
holidays ("ferie 2027 gdzie jest śnieg"), which a country page doesn't answer.

`scripts/holiday-dates.mjs` holds what's set by hand: each country's holidays in the season (`HOLIDAYS`: the periods
with their regions, named in the pages' languages, the source (or a list of them) and the day it was checked, for whoever updates them, not shown on the pages; `partial` where only some
regions are listed), and the pages (`HOLIDAY_PAGES`: by language, the address in its folder, the countries whose
holidays it's about, the countries whose resorts it shows, in its sections' order, `indexed`, and a `title` and
`heading` of its own where the holidays have a name the translations can't give, as English's half term). A language without
a line there has no page. Update the dates once a year, when the ministries publish them (September), and `SEASON`
with them; the addresses stay, the year is only in the titles.

`scripts/holidays.mjs` builds the pages on deploy, after the country pages, from `scripts/holiday.html` (the site's
header and footer, translated as the other pages) and `json/index.json` (with the ski tiles' `elevations.json` for the
top of each resort, left out without them): drawn in Node as plain HTML, with no script of its own. The text is in
`t("…")` there, translated in `i18n/<language>.json` as the other pages'. Each page has its title and description (the
day's numbers in a sentence), its canonical address, the other languages' holiday pages as alternates (each about its
own country's holidays, for the same question), and `BreadcrumbList` and `WebPage` (with the data's time as
`dateModified`) as JSON-LD. Its dates table marks the period on now or next, each with a link to the trip finder for
its dates (up to 14 days) in the countries the page shows; each country shows its open resorts with the most km of
slopes open (`SHOWN`).

A new language's page goes in with `indexed: false` (`noindex`, out of the sitemap) until someone other than whoever
wrote it has read its text through: search engines take machine-written translations no one has checked for spam.
Until then nothing links to it and it has no alternates; the indexed pages are each other's alternates.
`holidayLink()` is an indexed page's link that the home page (`ways.mjs`, a card beside the finder's) and the pages of the
countries it shows (`countries.mjs`, above the other countries) carry from November until its holidays' last day: its
words are translated once the page is indexed (`npm run check` asks for them then).
`npm run dev` builds a page as it's asked for; `npm run check` builds them from made-up resorts, to validate them and
count their strings. The sitemap lists the indexed ones, with the data's day.

## Night skiing and toboggan pages

Who has night skiing, tonight and on the next evenings: a page for all of Europe (`/night-skiing`, `/de/nachtskilauf`,
`/pl/jazda-nocna`) and one for each country in `EVENING_COUNTRIES` (`/austria/night-skiing`,
`/de/oesterreich/nachtskilauf`), in every language (`EVENING_PAGES`), both in `scripts/evenings.mjs`. Toboggan runs have the
same (`/toboggan-runs`, `/de/oesterreich/rodelbahnen`, `/pl/austria/tory-saneczkowe`): `SLED_PAGES` and `SLED_COUNTRIES` in
`scripts/sledging.mjs`. What both share (addresses, head, frame, days and hours in words) is in `scripts/subject.mjs`. The build draws them
with every data update, as plain HTML in the holiday pages' template (`scripts/holiday.html`, `assets/holidays.css`), from
each resort's own file: `hours.sessions` (the evenings) and `night_skiing` (its slopes or lifts), or `sled_runs`,
of which `json/index.json` has only whether there are any (`has_night_skiing`, `has_sled_runs`). The timetable is `assets/hours.js`'s, as on the resort page.

The look (`scripts/look.mjs`, `assets/holidays.css`) is shared with the holiday pages: a heading across the window,
dark for night skiing. There's no script: the evenings and the toboggan runs' buttons are radio buttons, and
`:has()` shows what the chosen one names; a browser without it shows everything. A whole row or card is one link, to the
resort's page. `holidays.css` comes after `style.css` and `resort.css`: check a new class name isn't in them.

Night skiing:

- A resort is listed only when it gives its evening hours: a session of the kind `evening`, or a `day` one that ends at
  19:00 or later (`LATE`; Białka: 9:00-22:00), on days without an evening session; also when it has them only on
  special days (Hovden, in the holidays). The index's `has_night_skiing` goes by the same rule. A long day is written
  with its whole hours and drawn from the axis's start. A slope that has lights (`lit`) isn't enough.
- Tonight counts the resorts open today. One without a report today is listed, marked and not counted. On the next
  evenings a resort closed today is listed last, marked and not counted: its season may not have started. Evenings
  outside `season` aren't listed there, and a special day has its own hours in place of the week's. Those held only sometimes (`varies`) aren't counted or
  drawn on the axis: dashed in the week of every resort.
- A resort with none of the next evenings has its days and hours in words in that week. An evening whose end the resort
  doesn't give is drawn two hours long, fading out.

Toboggan runs:

- Open or closed is only what the resort reports that day; a run without a status (`unknown`), or with another day's (a
  report kept from the last run: `status_from`, or `fetched_at`), has no mark and isn't counted as open.
- Hours that are only the report's day's (`report_day`, most of France's) are left out of an older report and for a
  closed run.
- "For the evening" shows the runs with lights or evening hours, and says that lights alone don't mean it's open. The
  buttons with no run to show are left out, and the first one left is chosen.
- A run's shape is its line in the ski tiles (`sled`; [Ski tiles](#ski-tiles)), read at build time from the tiles around
  the resort's point; only when its pieces join. The others are under "Others". Locally the shapes need `--data` with
  `ski/v1/10/`, else no run has one. They come from OpenStreetMap, credited under the cards.
- The longest runs (on the page for Europe) are those from 500 m by the resort's own length.
- The countries without a page of their own are sections of the page for Europe.

Both:

- A resort's file that can't be read is left out with a warning, and the site goes out without these pages if they fail.
- The days and hours read by hand end with their season (31 May) in the data itself, so nothing here checks their age.
- The countries are listed by hand, not counted, so that a page's address stays: from 8 resorts up, and Poland for night
  skiing.
- Every language is indexed (24.12.2026); no speaker of Czech, Spanish, French, Italian or Dutch has read theirs yet. `indexed: false` keeps a new language's pages from search engines, the sitemap and the country pages' links until
  someone who speaks it has read them. To index a language: read its pages, set `indexed: true`, and add them to
  `llms.txt`. To add a language: its line in `EVENING_PAGES` or `SLED_PAGES`, then the strings `npm run check` names.
- `lang.js` sends a visitor to their language's version by the `hreflang` links; a page that names some languages but
  not theirs stays in English.

The plan they were made by: `docs/night-sledging-pages-plan.md`.

## Resort pages

Each resort has a page of its own in each language, at `/resort/<country>/<id>` (`/pl/resort/at/soelden`; the
word `resort` isn't translated): `scripts/resorts.mjs` builds them on deploy, after the country pages, as files
`resort/<country>/<id>.html`, from `web/resort.html` (translated as the other pages) and the resort's files in
`json/`. Each has its own head: the title and description (the resort, its region and country, its status and
today's numbers, when it was checked), its canonical address, language alternates and `x-default`, a `<base>` (the
page's relative links as from its language's folder, for its scripts; in the built HTML they're written absolute,
`/pl/map`, by `absoluteLinks()` in `prerender.mjs`, as some crawlers, Bing's, ignore the `<base>` and asked for
`/resort/ch/map`), the language menu's links to the resort in each language, and
JSON-LD (`SkiResort`, with the resort's `aliases` as its `alternateName`, the `WebPage` with `dateModified`, and
breadcrumbs), and a link to its JSON file (see [AI assistants](#ai-assistants)).

The page itself is drawn by its own module (`assets/resort.js` and what it imports, bundled, see [Scripts](#scripts)), run in Node on a DOM of the page
([linkedom](https://github.com/WebReflection/linkedom), only in the build: the pages load no npm package), with
`window.PRERENDER` set and `fetch` reading the data's files. Everything but the map and the charts is in the HTML
(the lifts and slopes by type, their full lists from the details file, the forecast, the stations, the avalanche
bulletin, the change history, the change since yesterday (from the history: the run nearest to 24 hours before), the groups, or the resorts nearby (up to 8, within 150 km) for a resort in no group, which only these pages have), so the page shows at
once, before its scripts run and without fetching the data, and link previews have it too. The page carries the files it was drawn from (the resort, its
details and forecast, `<script type="application/json" id="resort-data">`): in the browser `resort.js` draws it again
from them, the same, rather than reading them again, with what only works there (the map, the charts, the
favourite's star, the back link (to the page the visitor came from in this tab: the table with its filters, the home page, Today, a country's, an area's or the map, each of which calls `rememberBack()` in `pages.js`), the buttons, the forecast for the hour), and keeps the cards that needed
more files (the groups, the resorts nearby, the change history until the history is in, and the hidden "Lifts this
season" card it fills then). `resort?r=…` (the old
address, in links and bookmarks) reads the resort and sends the visitor to its page (`moveTo()` in `pages.js`), with
the rest of the query (`?tab=`, `?view=3d`); a village merged into an area goes to the area's, the `id` in its file. What runs at build time can't wait for a click or a map: `mapItemsReady(null)`, listeners are
dropped, and `render()` resolves once everything else is drawn. The drawn HTML has inline styles (`--c` and the
like), as the scripts make it: `npm run check` validates the sample pages (and the translated ones, whose English is
validated as it is) with `scripts/drawn.htmlvalidate.json`, which allows them. About 40 s for the 4,660 pages; `npm run dev` builds a page as it's asked for.
A resort whose file can't be read, or whose page's scripts throw, goes without a page (a warning in the build's log;
the 404 page guesses it), so that one unusual report doesn't stop the deploy, and `json/` with it; more than 5% of
the pages failing (`tolerant()` and `checkFailed()` in `prerender.mjs`) is a bug in the scripts, and stops the build.
The area pages the same.

Each linked ski area and pass (`json/groups.json`) has one too, at `/area/<id>` (`/pl/area/sella-ronda`):
`scripts/areas.mjs` builds them the same way from `web/area.html`, drawn by `assets/area.js`, with their head (the
title, a description with the kind, the resorts and what's open, breadcrumbs). They carry only what the map and the
charts need (the group, its resorts from the index, the index's time: `id="area-data"`), and `area.js` keeps the page
as it is and draws those two, and a linked area's forecast (one resort's at a time, `weatherCard()` as on its page). The lists of its lifts
and slopes work as built (`wireLists()`): what the page says of one pressed is in its button's data.
A linked area's resorts stand side by side over its page and over each of theirs, the page it's on marked: the same
strip, `areaStrip()` in `assets/area-strip.js` (a pass's stay a card beside the resort's map). The home page's search
lists the areas and passes whose name matches over the resorts, the linked areas first (`matchedGroups()`), and before them the
regions (Tirol, Savoie: `matchedRegions()`), each to the table of its resorts; `area?g=…` sends the visitor to the group's page. The country pages are drawn the same way
(see [Country pages](#country-pages)). The shared part, running a page's scripts on a DOM, is
`scripts/prerender.mjs`, with the made-up data `npm run check` draws the sample pages from.

The site links to these pages (`resortPage()` and `areaPage()` in `pages.js`, relative to the language's folder:
`resort/at/soelden`), the sitemap lists them, and the build doesn't go out without them. A resort whose file can't be
read gets no page (a warning in the build). `INDEXED` in `resorts.mjs` and `areas.mjs` can make them `noindex` again.
To check a change before it goes out: run "Deploy site" (`pages.yml`) by hand on the branch, with "preview": the version is
uploaded to Cloudflare without being deployed, at <https://preview-liftradar.liftradar.workers.dev> and an address
of its own (both in the run's summary), while liftradar.eu keeps serving the deployed one. The resort images aren't
uploaded with it: its pages name those on `img.liftradar.eu`.

## Today page

`/today` (`today.html`, `assets/today.js`) is the day's news: which resorts opened for the season, opened again or
closed, where more or fewer lifts and slopes are open, where fresh snow fell and which resorts are new in the data,
with the day's totals and, where the source lists its lifts, each lift that started or stopped, filtered by country,
region and favourites. `/changes/<day>` (`/pl/changes/2026-11-26`) is the
same page for each day of the season, with links to the day before and after and a date input.

- **The day's files**: `scripts/changes.mjs` works them out at the build, after the translated pages, from every
  `history/<country>/<resort>.json` and `json/index.json`, with the rules of the resort page's "Change history":
  it runs `assets/resort-timeline.js` in Node (`timelineDays()`, `timelineEvents()`; each event's `what` says what
  happened, without words), so both pages say the same. A day is Vienna's calendar day, its events from each resort's run with the
  most open; the morning's runs (08:20, 09:40) write the day and the 13:40 one writes it again. An event the
  morning's runs (before noon) didn't give has `pm` (the page marks it 13:40). A resort whose report the fetcher left
  as it was (closed at 08:20; until 26.12.2026 also the same at 09:40) has no run then in its history, so a day has one to three. The
  day's totals (the home page's tiles too) count each resort by its last run up to the end of the day, by the same rule
  as `json/stats.json`, so they agree with `/stats`: a resort open in the morning and closed at 13:40 isn't open in
  them, and one without a run that day counts as its run before, so the morning's totals aren't short of the closed
  resorts. It writes `experimental/changes/<day>.json` (the day's events, and its
  totals by region against the day before) and `experimental/changes/days.json` (the days there are, the latest
  last), and for each country `experimental/changes/recent/<country>.json` (its entries of the last 7 days, newest
  first, each with its `day`), which the country and area pages read for their "Latest changes" card
  (`assets/changes.js`, which also puts each entry in words: `changeText()`). **Experimental**: `api.html` and
  `openapi.json` list them under "Experimental", with the other experimental files. The site, the MCP server's `get_changes` and the LiftRadar app (the
  liftradar-mobile repo, its "Today" tab) read the day's file and `days.json`, so they keep to their JSON Schemas,
  `scripts/changes-day.schema.json` and `scripts/changes-days.schema.json`: fields may be added, one there keeps its
  meaning, and a change of format is a new file name (an app in the store reads them for months). The build puts
  them next to the files, as `experimental/changes/day.schema.json` and `days.schema.json`, and stops when a file it
  writes doesn't match (`checked()`; the dev server checks the same); `scripts/changes.test.mjs` checks the files of a
  few made-up resorts, every kind of entry. The page's and the MCP server's types come from them (`npm run types`:
  `ChangesDay`, `ChangesEvent`, … in `types/globals.d.ts`). A reader skips an entry whose `what` it doesn't know.
  The recent files have no schema yet: only the site reads them; their type is in `assets/changes.js`.
- **Feeds**: each country's changes are an Atom feed in English, `changes/<country>.xml` (`feeds()`): an entry per day
  of the last 14 with changes, its id the country and day, so the afternoon's run updates the day's entry rather than
  adding one. The country pages name it in their `<head>` and in "Latest changes"; `api.html` ("Feeds") lists it.
- **The pages**: the same script writes `changes/<day>.html` in each language from the translated `today.html`,
  with the day's canonical address, alternates and language menu, and a `<base>` (its relative links as from the
  language's folder; written absolute in the HTML as on the resort pages); `today.js` reads the day from the address. Each is drawn at build time as the resort pages
  are (`today.js`'s `prerender(day)`, run on a DOM by `prerender.mjs`): the day's news, its own title and a
  description with the day's numbers are in the HTML, `<main data-built>`, and in the browser `today.js` draws the
  same again over it, with the filters in the address. `/today` is the latest day's page, drawn the same. A page that
  fails to draw goes out as it is, drawn in the browser (many failing stop the build). Every day's page is in the
  sitemap. `npm run dev` makes the files, the feeds and the pages as they're asked for (`changesFile()`,
  `feedFile()`, `dayPage()`), the pages drawn in the browser only.
- **Lift by lift**: where the fetcher publishes a resort's lift history (`history/<country>/<resort>.lifts.json`,
  experimental, from the details files since 21 November 2026), the day's file also has an entry per resort with
  `what: "lifts"`: the lifts that `started` (open on the day, not the day before) and `stopped`, each `[name, type]`,
  with a third `1` when it started only in the afternoon's run. The rules are `liftDays()` and `liftEvents()` in
  `assets/resort-timeline.js`: a lift is open on a day when any run had it open, as a resort, and a change counts
  at the run that saw it (the history filled in from the data repo's commits has the commit's time, a few minutes later).
  A lift's first day is how it was found, not a change. The page shows them in the "Lift by lift" card and the
  "Lifts started / stopped" tile, with the lift types' icons and names from `assets/lifts.js`.

## MCP

`https://liftradar.eu/mcp` is an [MCP](https://modelcontextprotocol.io) server for AI assistants, with no key
(Streamable HTTP, stateless): `worker/mcp.js`, the Worker's only script. `wrangler.jsonc` runs it for `/mcp`
alone (`assets.run_worker_first`); every other address is served from the files as before, without it. Its
tools read the same files through the assets binding (`env.ASSETS`), so they always match the site:

- `search_resorts`: `json/index.json`, filtered by country, status, name (also its `aliases`, its region's, and its
  linked ski area's and ski region's from `json/groups.json`, as the site's search: `resortSearchText` and
  `matchesAll` in `format.js`), snow, open lifts, night skiing, sledge runs (the index's `has_night_skiing` and `has_sled_runs`, whose
  false may be unknown: the tool gives true or null) or distance from a point, and sorted. A resort found by an alias alone says which
  (`matched_alias`).
- `get_resort`: `json/<country>/<id>.json`.
- `get_resort_lifts`: `json/<country>/<id>.details.json` (only resorts whose source lists every lift and slope),
  with its fields copied one by one, so that the tool's output stays the same when that file changes:
  `api.html` lists the file as experimental, so only the tool is stable.
- `get_resort_weather`: `json/<country>/<id>.weather.json`, the days from today and, on request, the hours from now,
  copied field by field too. Its credit (`source`, `attribution`, `license`, `changes`) is what Open-Meteo's
  [CC BY 4.0](https://open-meteo.com/en/licence) asks for: keep it in the answer. Our free use of their API is for
  [non-commercial use](https://open-meteo.com/en/terms) only: no ads or subscriptions.
- `get_resort_history`: `history/<country>/<id>.json`, as rows, for the last days, and where there's one, the lift
  history (`history/<country>/<id>.lifts.json`) as `lift_changes`: each lift's status when first listed and each
  change, in those days.
- `get_stats`: `json/stats.json`, for a country or region and the last days.
- `get_changes`: a day's file of the Today page (`experimental/changes/<day>.json`, the latest by default; see
  [Today page](#today-page)), for a country, region or kind of change, with each resort's name and page. Experimental,
  as the file: the tool says so.

Unlike the pages, it uses npm packages (`dependencies` in `package.json`: the MCP SDK, zod, and
`@cfworker/json-schema`, as Workers can't run the SDK's default validator), which wrangler bundles at the deploy.
It reads the data with the same types as the pages, so `npm run check` fails when it reads a field that's gone.
`worker/mcp.test.js` calls each tool as a client does, on a few made-up resorts served as its assets, and checks
what it finds (`npm run check` runs it, or `node --test worker/mcp.test.js`): a tool's change goes there too.
After a fetcher change, check its tools too; `api.html` documents it ("MCP").

`server.json` describes it for the [official MCP registry](https://registry.modelcontextprotocol.io) (a remote
server, `eu.liftradar/liftradar`), which MCP clients' catalogues read. It's published by hand with
[`mcp-publisher`](https://modelcontextprotocol.io/registry/quickstart), signed in for the domain by a DNS TXT record
on liftradar.eu (`mcp-publisher login dns`); after a change to the tools that's worth announcing, raise its
`version` and publish again (`mcp-publisher publish`). The private key stays out of the repo.

It's also in Claude's connectors directory, whose listing is edited by hand at
[claude.ai/directory/manage](https://claude.ai/directory/manage) and reviewed before it's live: `docs/mcp-listing.md` has
its texts, and the words its search has to find it by.

To try it locally, on a build as in [Running locally](#running-locally):

```sh
npm run data && npm run build -- --data .data && npm run preview
npx @modelcontextprotocol/inspector   # then connect to http://localhost:8787/mcp (Streamable HTTP)
```

## Webhooks

Projects can be told which resorts changed rather than polling: one signed `POST` per deploy with the resorts that
have a change of the [Today page](#today-page) they haven't had, each with the address of its JSON file and nothing
more (`worker/webhooks.js`), so what they read is the resorts' files, a public contract, not the Today page's
experimental events. Not on the site yet: `docs/webhooks.md` describes it for subscribers (subscribing, what they
get, the signature), a draft that goes on `api.html` once the webhooks are ready. They subscribe themselves at an
address we give out on request (`worker/subscribe.js`; `GET` on it gives the whole process in short, as JSON: `guide()`, kept in step with `docs/webhooks.md`), or we add them by hand. The
kinds of change (`what`, their filter) are those of `experimental/changes/<day>.json`: a kind added or renamed there
goes in `docs/webhooks.md` too.

- Subscribing: `POST https://liftradar.eu/webhooks/<WEBHOOK_PATH>/subscriptions` with `{"url", "countries"?,
  "resorts"?, "what"?}`. `WEBHOOK_PATH` is a Worker secret, so the address is neither on the site nor in this public
  repo; any other `/webhooks/<…>/` is the 404 page. Before adding it, the Worker `POST`s `{"type": "verify",
  "challenge"}` to the url, which has to answer 2xx with the challenge: an address can't be subscribed without its
  owner. The answer gives the subscription's id and secret; with the secret (`Authorization: Bearer`), `GET` and
  `DELETE …/subscriptions/<id>` show and end it. Limits: https addresses with a domain name only (no IPs, ports,
  `localhost`, `.local` and the like, nor liftradar.eu), 3 subscriptions per domain, 200 in all, 10 attempts an
  hour from one IP address (counted in KV, `ip:<address>`, for an hour). A Cloudflare rate-limiting rule on
  `/webhooks/` would stop a flood before it costs KV writes (the free plan has one rule).
- The subscribers are in the Worker's KV namespace `WEBHOOKS` (`wrangler.jsonc`), each under `sub:<id>`, with
  `url:<hash of its url>` holding its id (KV's `list` can miss a new key for a minute, `get` doesn't: that's what stops
  the same url subscribing twice), and what each has been sent on the latest day under `state`: a hash of each event,
  keyed `<country>/<id>/<what>`, with `/2` for a resort's second event of a kind (`list` has one for lifts and one for
  slopes).
- `pages.yml` calls `POST https://liftradar.eu/webhooks/dispatch` after each deploy (no cron: the free plan's five
  are the fetch trigger's), with the token in `WEBHOOK_DISPATCH_TOKEN`: a GitHub secret of this repo and a Worker
  secret of the same value. Without the GitHub secret the step is skipped. The Worker reads the day's file as just
  deployed and sends each subscriber, in one `POST`, the resorts with events (filtered by its countries, resorts and
  kinds) it hasn't had: a resort comes again when a later run of the day changes its event or adds one. A failed `POST` (not 2xx, a
  redirect, or no answer in 10 s) is tried again at the next deploy; a subscriber whose `POST`s have all failed for
  3 days (`FAIL_DAYS`) is removed. The step's log shows what each was sent.
- `node scripts/webhooks.mjs` lists, adds (without the challenge: we know them), removes and pings them, with
  wrangler (logged in as for a deploy):

  ```sh
  node scripts/webhooks.mjs list      # every subscriber, self-made too, with its last delivery and failures
  node scripts/webhooks.mjs add skiclub https://example.com/hook --country at,ch --note "Ski club app"
  node scripts/webhooks.mjs ping skiclub
  node scripts/webhooks.mjs remove skiclub
  ```

  `add` prints the subscriber's secret (it can't be shown again: to change it, remove and add it). A new subscriber
  gets the day's changes so far at the next deploy.
- `worker/webhooks.test.js` checks the deliveries on a made-up day and the subscribing (`npm run check` runs it). To
  try it for real, on a build as in [MCP](#mcp): put `WEBHOOK_DISPATCH_TOKEN=…` and `WEBHOOK_PATH=…` in `.dev.vars`,
  `npm run preview`, subscribe a receiver (or `node scripts/webhooks.mjs add test <url> --local`), then
  `curl -X POST -H "Authorization: Bearer $TOKEN" http://localhost:8787/webhooks/dispatch`.

Setting it up (once): `npx wrangler kv namespace create WEBHOOKS` and its id in `wrangler.jsonc`; two random values
(`openssl rand -hex 32`, `openssl rand -hex 12`) for `npx wrangler secret put WEBHOOK_DISPATCH_TOKEN` (and the
GitHub secret of that name) and `npx wrangler secret put WEBHOOK_PATH`. Check the first deploy after: if Cloudflare
refuses the KV binding, the CI token needs Workers KV Storage: Edit too. To move the address once it's spread too
far, put a new `WEBHOOK_PATH`: subscriptions stay.

## Ski tiles

`https://tiles.liftradar.eu/ski/` has the lifts, pistes and ski areas of [OpenSkiData](https://openskidata.org) cut
into static tiles, and each resort's outline and map point. The map and resort pages draw them (`assets/ski.js`, from
`SKI_URL` in `assets/data.js`: `/ski/v1` on localhost, where `npm run dev` serves them with
the data, or sends to tiles.liftradar.eu for those it doesn't have),
and apps use the tiles to recognise lifts in a GPS track (TrailRider). They aren't in git:
`.github/workflows/ski.yml` builds them on Mondays at 03:00 UTC (started by the Cloudflare Worker
`liftradar-trigger`, in liftradar-fetcher's `deploy/trigger/`, as GitHub's own schedule skips runs),
and when the scripts or their fixes change, with `ski-tiles/ski_tiles.py`, and publishes one archive,
`ski.tar.gz`, on the release `ski-latest`. They're served from a Worker of their own, `liftradar-tiles`
(`ski-tiles/wrangler.jsonc`, their headers in `ski-tiles/_headers`), which `ski.yml` deploys after each build, so they
don't count against the site's 20,000 files; its domain is attached in Cloudflare by hand (Workers & Pages →
liftradar-tiles → Settings → Domains & Routes). Each site deploy unpacks the archive too, only for the build to read (the
elevations of the country pages and the resort images), and leaves it out of the site: `/ski/` on liftradar.eu redirects
to `tiles.liftradar.eu/ski/` (`web/_redirects`), for apps released before the move. The build id is a
hash of the files, so a week without changes publishes nothing. OpenSkiData may be downloaded at most
once a day; its own vector tiles may not be used directly.

- `ski/v1/meta.json`: `build` (add `?b=<build>` to the other URLs, to skip stale caches), `built_at`,
  `data_time` (OpenSkiData's build), `zoom`, `resorts`, `lengths` and `elevations` (the files below), the counts, the
  attribution and the license.
- `ski/v1/lengths.json` (experimental): `data_time`, and `resorts`, `{"<country>/<id>": {"lifts": {<item id>:
  metres}, "slopes": {…}}}`, the length on the map of each lift and slope of the details files that
  `lift_links.py` matched (below), rounded to 10 m. liftradar-fetcher reads it every run, as the details' `map_length_m`.
  With them, `lift_types`: `{<item id>: OpenSkiData's liftType}` of each matched lift (the type of most of its
  lines' length; none when its sections differ by halves), which liftradar-fetcher gives the lifts whose source has
  no type (`other`) and publishes as `map_type`; and `lift_seats`, `{<item id>: people per chair or cabin}`
  (`occupancy`) of those of its lines of that type, its `map_seats`;
  `lift_bubble` and `lift_heating`, `{<item id>: true or false}`, left out where OpenStreetMap doesn't say, its
  `map_bubble` and `map_heating`. And `lit`: the ids of the slopes mapped as lit (`piste:lit`) on at least half of their length,
  left out without any; liftradar-fetcher reads it as the details' `map_lit`.
- `ski/v1/elevations.json` (experimental): `data_time`, and `resorts`, `{"<country>/<id>": {"bottom": [lon, lat,
  elevation], "top": […]}}`, the lowest and highest point of the resort's lifts (`lr`, disused and abandoned ones
  and rack railways left out), from OpenSkiData's elevations. liftradar-fetcher reads it every run, for the details' `bottom` and
  `top` and the weather forecast's points: `bottom`, `top` and, where they're at least 700 m apart and it's at least
  150 m from both, `middle` (`docs/weather-middle-plan.md`). `middle` (`[lon, lat, elevation]`) is where most of the skiing is: a place on the
  resort's downhill runs (on its lifts, where the runs have no elevations) at their median elevation, below; of those
  within 50 m of it, the nearest to their centre. With them, `lifts` and `runs` (`lift_links.profiles`): the
  same lifts, and the resort's downhill runs drawn as lines (not those made from route relations), each by elevation
  along their full lines, weighed by length along the slope: `min` and `max` (`[lon, lat, elevation]`), `median` (half
  of the km lie above it) and `mean` (m), `km`, `km_by_band` (km in each 500 m band, by its lower bound: `"1500"`
  is 1500–1999 m) and, for the runs, `km_by_aspect` (km facing `n`, `ne`, … `nw`: the way a stretch descends,
  left out when it drops less than 3%). The runs also have `gradient`: how steep they are (%, read every 25 m
  over 100 m stretches, which smooths the terrain model's noise), its `median`, `mean`, `p90` and `max` (the steepest
  100 m, which can be an error of the map), `km_by_band` (under 15%, 15–25%, 25–40%, 40% and over, by the lower
  bound), and `gradient_by_difficulty` (`median`, `p90` and `km` for each difficulty OpenSkiData gives). Bands and
  aspects under 50 m are left out; a resort without elevations on either has no entry for it. And `items`: the
  bottom and top (m) of each lift and slope of its details file linked to the map (below), `{"lifts": {<item id>:
  [bottom, top]}, "slopes": {…}}`, on the same lines as `lengths.json`; liftradar-fetcher reads them as the details'
  `map_bottom_m` and `map_top_m`, apart from the source's `bottom_m` and `top_m`. Beside `resorts`, `areas` has the
  `lifts` and `runs` of each linked ski area by its id, from all its resorts' lines together (`Profile.pool`): their
  medians can't be had from the resorts' own. The comparison page
  (`assets/compare.js`) reads `lifts` and `runs`, and until the tiles have an area's, adds up its resorts' without the
  medians; the site doesn't read `items` yet.
- `ski/v1/resorts.geojson`: a feature per liftradar resort with lifts there, `id` `<country>/<id>`:
  its outline (the geometry), `point` (`[lon, lat]`, its marker), and `lifts`, `runs` (downhill),
  `km` (of downhill runs drawn as lines) and `areas` (the OpenSkiData areas' names) as OpenSkiData
  has them, which may differ from the resort's own counts; `links`, when the outline has several parts,
  the stretches of its lifts outside it that join two of them (`[[lon, lat], …]` each), which the map
  draws in the area's colour until the lifts show, so a cable car across a valley doesn't leave two patches.
- `ski/v1/10/{x}/{y}.json`: XYZ tiles at zoom 10 (about 25–40 km), only those with a lift or a downhill
  run (a 404 means none: a tile with only cross-country, ski-touring or sledging trails isn't written, as those were a
  third of the files, and the site is limited to 20,000). `areas`: the OpenSkiData areas touching the tile (`name`, `lr`: the liftradar
  resort most of its lifts belong to, `osm`, `wd`, `p`: a point in it, `outline`). `lifts`: all but
  proposed, planned and under construction (disused and abandoned ones stay, for old tracks), with
  `type`, `name`, `ref`, `status`, `capacity`, `duration`, `occupancy`, `heating`, `bubble`, `tunnel`,
  `two_way` (people ride it both ways; see below), `osm`, `lr`, `item` (experimental: the lift in a resort's details file, `<country>/<id>/<item id>`, for its
  status; see below), `areas` (indexes in this tile's `areas`) and `c`, the line simplified to 5 m as
  `[lon, lat, elevation]`. `runs`: every piste and trail, with `uses` (downhill, nordic, skitour,
  sled…), `difficulty`, `conv` (the colour convention when not European: `north_america`, `japan`),
  `name`, `ref`, `grooming`, `lit`, `oneway`, `gladed`, `patrolled`, `tunnel`, `shared` (on a stretch two pistes
  share, numbered for both and as hard as the easier: the harder one's difficulty, whose colour edges it on the maps),
  `osm` (its way's, also when OpenSkiData lists a ski route relation first, as on every piste of Saalbach's "The
  Challenge"; not unique: OpenSkiData splits some ways into several runs), `lr`, `areas`, and `c`
  (`[lon, lat]`) or, for a piste drawn as an area, `poly` (polygon rings). Empty values are left out. `sled`
  (experimental): the sledge run of a resort's file that it is, `<country>/<id>/<its name there>`, for its status.
  OpenSkiData makes runs of a ski route relation's members, the lifts the route rides included (Saalbach's
  "The Challenge", the Sellaronda): a run made only from relations loses each segment lying along a lift
  (both ends and its middle within 10 m), and is split there.
  The schema is `ski/v1/tile.schema.json` (`ski-tiles/ski-tile.schema.json`).

Runs get `item` too. `ski-tiles/lift_links.py` sets it during the build: it matches the lifts and slopes of each
`json/<country>/<id>.details.json` (experimental) to the lines in and around that resort by number, name, type
and, for lifts, length and altitudes, as there's no shared id; about 82% of lifts and 73% of slopes match. `ski.yml`
downloads those files from the site, the ones the index names, and a build that finds fewer than `MIN_LIFTS_LINKED` lifts
or `MIN_SLOPES_LINKED` slopes isn't published (on 23.12.2026 two went out with none, built without the files). Lifts
whose details have `stations` (Dolomiti Superski and South Tyrol's LTS, from the Open Data Hub) also go by those: an
OSM lift with both ends within 100 m of them is the lift (unless its section differs: "Cherz II" isn't "Cherz 1",
side by side), and one whose nearer end is over 1 km from both never is, whatever its name. By name, a section
numeral goes with the words before it: "Jandri T2" (a French tronçon) is "Jandri II", "Bärgji 1 Sektion" is "Bärgji
1", and with a numeral on both sides one name only part of the other doesn't count unless it ends the other
("Matterhorn Express 2" isn't "Matterhorn Glacier Ride II"). A line without a numeral goes rather to the first section
than to a later one, and the same numeral fits better than one on one side only (all since 13.12.2026: of the 500
lifts linked around Zermatt and Les 2 Alpes, 11 changed, Zermatt's and Les 2 Alpes' put right). 387 of Dolomiti Superski's
415 lifts and 43 of LTS's 48 match so (3.12.2026; by name alone 377 and 37), and the misses are mostly lifts whose
points the fetcher left out as wrong. A lift with names in several languages ("Eagle 1, Iolaire 1") is compared by each of
them too, unless the numbers differ, and a resort's only funicular takes all its pieces on the map when they join up and
one has its name (both since 26.12.2026: 69 more lifts, in 18 resorts, none lost). Since 1.1.2027 a funicular's other
pieces take its item too, those of the same name that meet it (Val d'Isère's Funival: the track was linked, its tunnel
not; 14 resorts had one linked in part), and one the list only calls "FUNICULAIRE" or "Standseilbahn" is the resort's
longest (Les Arcs, Les 2 Alpes, Seefeld). Parsenn's two sections, of one name in OSM, go by
their `ref` from the bottom up. A passing loop's second track isn't counted in its length. A railway the map has in dozens of pieces, nameless or of one name
for several of the list's sections (Wengen's, the Zugspitzbahn), takes the track between its two stations, which
`ski_overrides.json` has by its name in the list (`railways`); the build warns when it finds none. Only a railway,
metro or funicular in the list is linked to a railway's track. A lift's code is
the same with a hyphen or a name after it: "BX-1" is "BX1", "K1 - Koljevka" is "K1". A resort's
own lines go to its own list first, and a neighbour's list (SkiWelt's map also shows KitzSki's lifts, without a
status) gets only those left unlinked, and only its items with a known status. A slope's OSM segments with one name
and number are split where they lie over 1 km apart, as villages that number their slopes each from 1 (Hochzillertal
and Hochfügen) give OpenSkiData several "13"s; where a resort has two slopes with one number, one named after a lift
("13 8er Jet Berg zu Tal") takes only lines within 800 m of that lift. Between equally good matches, the one whose
length is nearer the slope's wins. A slope's number counts from its name too where OSM gives another as its `ref`
("10-Issental", ref 5), besides the ref, as "2-Länder-Piste" is the Kanzelwand's 12 (since 26.12.2026: 4 more slopes, in 3
resorts, none lost). A number shared by two unrelated names doesn't count, but the same name on both sides keeps it
even when only a lift type's digits are left of it ("D9 3S-Bahn" is "3S Bahn", ref D9), unless the section differs. A name that is only
an altitude but for its type is compared by it ("TK 3000" is "3000"), and one that is only a number and a type without
its code ("B3 12er Express" is "12er Express"). Of several slopes with the very same name and neither number nor
length (Queyras' two "Chamois"), each takes the line in the sector of its neighbours in the list, when the lines are
over 4 km apart. The map
and resort pages load the details of the resorts in view: open lifts and pistes wide on a light edge, closed ones thin and
dashed, lines without a known status thin and faint, and a green or red dot on each lift station ([Ski map style](#ski-map-style)), and the
pistes as shapes ([Pistes as shapes](#pistes-as-shapes)); the map's options panel then shows a legend. Run it on built tiles
with `python3 ski-tiles/lift_links.py ../liftradar-data/json ski`.

A piste drawn as an area as well as a line in OSM often has its name and number on the line only. `area_items` gives
the area the `item` of the line along it, so both have one status: a line of the same resort and difficulty, with at
least two thirds of the metres of piste lines in the area and half as long there as the area is, so one with several pistes
(Lech has a dozen in one, open and closed) gets none. The line's item goes before one `link` found by the area's own
name or number, which can be a neighbouring resort's piste (Kotelnica's closed 2c was drawn open). On
27.12.2026 that gave 3,411 more areas an item (1,951 of 8,656 had one) and another to 79, 20 of them with another
status.

OpenSkiData leaves out the railways OpenStreetMap doesn't put in a ski area's relation (`site=piste`). Those in a resort's list
(the Gornergrat Bahn, Villars – Bretaye, the Train du Montenvers, Serfaus' U-Bahn) are added from
`ski-tiles/extra_railways.geojson`, one line for each section of the list, named as it is there. `ski-tiles/extra_railways.py` makes
it, by hand when a line changes: tracks from OpenStreetMap's data in OpenFreeMap's tiles, heights from Mapterhorn. The
build leaves out a line when OpenSkiData has most of its track by then, and says so. A line that
got no status, as when the resort renamed it in its list, is a warning on the "Ski tiles" run's page on GitHub, with the
names it could have now: change it in `extra_railways.py` or `ski_overrides.json`.

A lift people ride both ways has `two_way` (`ski-tiles/two_way.py`, since 1.1.2027): every train, one with no way down the pistes from its
top station to its bottom one (KitzSki's 3S-Bahn, Saalbach's Reckmoos Nord I, a gondola up from a village without a run
back), or nearly level (under 5%). Only lifts of 200 m or more, with cabins or a funicular, that OpenStreetMap doesn't say
go one way, and chairlifts it says go both; a funicular's pieces as one. OpenStreetMap's `oneway=no` alone
isn't enough: half the gondolas have it. A gap between two pistes on the map can look like no way down: list a lift it
gets wrong by its OSM id in `two_way` of `ski_overrides.json`, under `yes` or `no`, with its name.

OpenStreetMap cuts a railway's or funicular's track at bridges, tunnels and switches. The ends where another piece of the
same line (`item`, else the name) goes on are in a piece's `joined` (`ski-tiles/joints.py`), and get no station's dot.
Two sections of a resort's list keep the dot between them; a halt inside a section has none.

Sledge runs are matched by `ski-tiles/sled_links.py`, to the `sled_runs` of the resorts' own files, which `ski.yml`
downloads too: by name without the words for a sledge run, number and length, or as the only run of both. A stretch two
runs share is left out of both where each run's own line is nearer the length the resort gives. It leaves out
what isn't clear: on 24.12.2026 it found about 80 of the 465 runs, and over a third have no line on the map at all. Where
the resort gives a length too, the map's was within 20% for two in three (median 0.92). The map draws an open or closed
one as it does the pistes, reading those resorts' files, and `lengths.json` has their lengths (`sled_runs`: {name: metres},
only of runs drawn without a gap), which liftradar-fetcher publishes as `map_length_m`. The number found isn't checked
before publishing: outside the season the files list hardly any.

It then measures the lifts and slopes, for `lengths.json`: a lift is its OSM lines (its sections) along the slope; a slope its
linked segments, and those joined to them (ends within 25 m) that carry its number or one of their names in the
same resort, as OpenSkiData cuts a piste into pieces named differently ("Hochalmkar", only "52", none, "42, 43, 40");
pieces with a number only that slope of the resort has also join across gaps up to 400 m (Gerlos' 31, whose lines
a piste area separates), and a piece linked to another slope joins only when it carries several numbers, this one's
among them (two slopes with one number keep their own);
runs made from route relations alone are left out, their members being runs too, and so are pistes drawn only as areas.
A ski route's name and number, which OpenSkiData adds to its pistes' ("The Challenge, Tirol-Runde, 146"), join
nothing: a name or number on pieces of three or more numbered slopes of the resort is taken for a route's. Many of
Saalbach's slopes came out at a tenth of their length before (7.12.2026: 58 at 100 m of 1,480 m, now 1,400 m).
The segments a slope is measured on get its `item` too (a shared one keeps the first), so the map draws its status
all along it, not only on the pieces matched by name and number.
Against the lengths the sources give, lifts agree within 20% nine times in ten (median 1.01); slopes come out a
fifth shorter at the median, by resort much as the resorts' advertised km against OpenSkiData's (Pitztal and the
Stubaier Gletscher about half, Saalbach's certified lengths and Tarvisio about the same). The resort page shows
a map length, with "≈", only where the source has none.

`ski-tiles/ski_resorts.py` gives OpenSkiData's areas to liftradar's resorts. A resort claims the areas
within 8 km whose name matches its own best (and other matching ones within 3 km), and the nearest
area with a lift within 3 km unless another resort claimed that one by name. A lift or piste then goes
to the smallest of its areas that a resort claimed, so a sector keeps its own resort inside a bigger
linked area, and an area grouping a ski pass (Ski amadé, Les Portes du Soleil) only counts when a
resort claims it. An area claimed by several resorts is split between them by nearest point (lifts)
and nearest lift (pistes). A lift without an area goes to a resort within 1 km. A lift whose areas no
resort claimed (only a wider area, such as "Stubai" around the Stubaier Gletscher, has it) joins the
resort with a lift station within 200 m of its own, and such a piste the resort with a lift or piste
end within 50 m (two rounds, for a piste leading to another). Rack railways (the Bayerische Zugspitzbahn,
the Tramway du Mont-Blanc, the Wendelsteinbahn) keep their resort in the tiles but aren't counted among its
lifts or drawn in its outline: they're mapped as dozens of segments, mostly far below the area. The outline is the
resort's lifts and downhill pistes widened, merged and smoothed, without strips narrower than 140 m
(a lone cable car across a valley: such a lift becomes one of its `links`) or pieces under 0.05 km²; the point is the resort's `location`
when that's inside, and otherwise the bottom station nearest to it. Wrong matches are fixed in
`ski-tiles/ski_overrides.json`: `claims` and `ignore` add or remove a resort's areas (by an OSM id of
their sources, Wikidata id or exact name), and `points` move the point a shared area is split by
(Samoëns: its ski area, not its village). `features` gives single lifts and runs (by their OSM id) to a
resort, for one OpenSkiData puts in the wrong area (a run along Kompleks Narciarski Słotwiny's chairlift,
in Słotwiny Arena's, drew Arena's outline over Kompleks; `ski_split_check.py --assign` applies it to
lifts only). `clip` keeps a resort's lifts and runs inside a box `[west, south, east, north]`, for a resort that is
only part of its area (Wierchomla: OpenSkiData's "Dwie Doliny" also has the Szczawnik side, closed since 2019). Check a change on the map, with the tiles built locally.
`ski-tiles/ski_split_check.py` finds wrong splits and checks a fix without the download: from built tiles
(the release `ski-latest`) and `json/index.json`, it lists the resorts whose lift count on the map is far
from their report's and the areas several resorts share; `--lifts <country>/<id>` lists a resort's lifts
by name; `--assign` runs the assignment again on the tiles' lifts with the current overrides
(`--before <overrides.json>` compares with a run on others, e.g. `main`'s). Lifts only: check the map once
the tiles are built. A pull request changing `ski_resorts.py` or `ski_overrides.json` runs `--assign` with
the base's rules and with its own (`.github/workflows/ski-assign.yml`), and lists the resorts whose lift
count changes in the run's summary.

The script fails, keeping the last tiles, if the lifts, runs, areas or assigned lifts or runs drop by
more than 15%, or below the `MIN_*` floors in `ski_tiles.py` (all that's checked when the last build can't be read: the
run warns). To build the tiles locally (about 290 MB to download, a minute and 3.5 GB of memory)
and see them on the map:

```sh
mkdir -p ../osd
for f in lifts runs ski_areas; do
  curl --compressed -o ../osd/$f.geojson https://tiles.openskimap.org/geojson/$f.geojson
done
uv run --no-project --with shapely --with ijson python3 ski-tiles/ski_tiles.py ../osd/ski_areas.geojson \
  ../osd/lifts.geojson ../osd/runs.geojson ../liftradar-data/json/index.json ../osd/ski
ln -sfn ../../osd/ski web/   # git-ignored, like the data links
```

Without `ski/`, the pages show the markers at the resorts' locations, without outlines, pistes or
lifts. `npm run preview` (the built site) has no `ski/`: there the pages read `/ski/v1` on localhost and find none.

Lifts, pistes and ski areas: data from OpenSkiData / OpenSkiMap.org, © OpenStreetMap contributors (ODbL),
Skimap.org, Who's On First, © Mapterhorn. The tiles are a derived database under the
[ODbL](https://opendatacommons.org/licenses/odbl/), as public as the rest of the data.
They aren't in `api.html` or `openapi.json`, though: they're made for the site's maps and our apps, and change with
them.

## Terrain packs

The resorts are drawn in 3D on their real land with their real forest: each has a pack, made by liftradar-engine's `tools/alpine/pack.py` (its `docs/alpine-plan.md` says how it works)
from Mapterhorn's heights and ESA WorldCover. `assets/scene.js` gives the engine their address (`TERRAIN_URL` in
`assets/data.js`), and the engine asks there for `<country>/<id>/meta.json`: a 404 (a resort without a pack) means the land as before, from Terrain Tiles. `onInfo` says which it was (`alpine`), for the credits.

They're served from a Worker of their own, `liftradar-terrain` (`terrain/wrangler.jsonc`, headers in `terrain/_headers`),
at `https://terrain.liftradar.eu/terrain/v1/` (the domain is attached in Cloudflare by hand: Workers & Pages →
liftradar-terrain → Settings → Domains & Routes). A file's name has a hash of its content, so it's cached
for good; only `meta.json` is asked for again. The packs aren't in git. To make them, in liftradar-engine:

1. `python tools/alpine/pack.py --all --out <this repo>/_terrain/terrain/v1` (git-ignored; about 40 minutes for all of
   them). It makes those that are missing or whose outline has moved, so with the last set there it's quick.
   `_terrain/` must hold every pack, as a deploy replaces them all.
2. `cp terrain/_headers _terrain/ && npx wrangler deploy --config terrain/wrangler.jsonc`.
3. For a country not yet in `sources.html` ("Map", Mapterhorn), add the surveys its land comes from (Mapterhorn's
   [attribution.json](https://download.mapterhorn.com/attribution.json)): their licences ask for it.

## Ski map style

`assets/ski-style.json` is how the maps draw the ski tiles, on the site (`assets/ski.js`) and in the phone apps
(the liftradar-mobile repo), which fetch it from `https://liftradar.eu/assets/ski-style.json`: change the
look there and the apps follow, without a release of their own. It holds MapLibre layers whose values may name
`colors` (one set per theme) and `defs` (expressions, which may name others) as `"@name"`; a client replaces each with
its value, the theme's colours first, then adds the layers under the base map's labels (those with
`metadata["above-labels"]` on top). `sources` lists the GeoJSON sources the client fills, and with which
properties: the resorts' outlines and their links, and the tiles' runs, lifts and lift stations with their fields as
the tiles have them, plus `state`, the status from the details file, or for a sledge run (`sled`) from its resort's
file, an open one drawn solid (`unknown` for the others of a resort with
statuses; the site asks only for the details files the index names, its resorts' `details`). Two values come from the client as MapLibre's global state: `picked`, the resort hovered or tapped,
and `highlight`, the resort of a resort page or 3D view (its lines strong, the others faded), or the resorts of a ski
area's page as `|at/a|at/b|` (each found in it, so a single key works as before). `minZoom` is
where the pistes and lifts start; the site's resort page draws them from further out. Names go along the lines once zoomed
in: the lifts' from zoom 12.5 (bold), the downhill pistes' from 13 (not those of areas liftradar has no resort for),
each its `ref` when it has no name.

Piste colours mean the same in both themes: a black piste is black in dark mode too, with a light edge there that
keeps it apart from the dark land (`piste-black-edge` in place of an open one's casing, `piste-black-outline`, the
layer `ski-runs-black`, under the others and those shared with a black one).

A piste drawn as an area (`poly`) is filled in its colour under the lines (`ski-run-areas`), more from further in, and
has a thin edge from zoom 13 (`ski-run-area-edges`; a black one's is light in dark mode, `piste-black-area-edge`):
further out the two would make a closed piste's dashes look like a solid line. A closed one is paler, as is
one without a status in a resort with statuses, and an off-piste one is half as strong. Its status is mostly that of the line
along it (`area_items`, [Ski tiles](#ski-tiles)).

Snow parks (a tile's runs with `snow_park` in `uses`, fun slopes and boardercross tracks among them, as OpenStreetMap
has them) are drawn as the pistes are, in turquoise (`snow-park`, chosen to be apart from the pistes' colours for the
colour-blind too). By `state` as the pistes, from their resort's `snow_parks`
(below). A run
that's a piste too (`downhill` in its `uses`) stays a piste. The site draws them as shapes with arrows, worked out apart
from the pistes' (`parkFeatures`) and in copies of their layers (`ski-park-wide-*`, `ski-park-far-*`) over them, as
many parks lie on a piste; one without a known status goes under the pistes that have theirs, and a click there finds the
piste first. However short, one keeps its band. The apps up to now leave out runs that are only parks, so
nothing changes there until an app gives them `use` `snow_park`.

Which park on the map is which on the resort's list isn't in the tiles: the browser finds it (`linkParks` in
`assets/park-links.js`, for `ski.js` and the resort page's card, `resort-parks.js`), so a change there needs no new tiles. They
share only names, without the words every park has and the resort's own: by what's left of them; then one without a name of
its own with the list's of its kind; then the only ones left on both; and a park of which that says nothing gets the status
all the list's have, if they have one. The lines of a park ("Ligne Snowpark Bleue") are all its entries, and it's open when one
is. All but the names needs every park
of the resort, so the map loads the other tiles its outline is in (up to four) first. What isn't clear stays "not known",
and its popup lists the resort's. On 1.1.2027, of the 91 resorts with parks on both, 69 had
one on the map with a known status; 61 more only list them.

### Pistes as shapes

The site (`assets/ski-wide.js`, not the apps) draws the downhill pistes as shapes instead of lines: a piste's area, or a
band 30 m wide along its line where it has none. Open ones are filled, closed ones striped, those without a known
status pale. A line isn't drawn inside an area that is the same piste (its `item` and difficulty); in an area of
several pistes, which has no status, each is a band on it. Off-piste runs, tunnels, sledge runs and ski tours stay
lines (below). The 3D page without WebGPU keeps the lines for all (`shapes: false`).

The tiles' lines are simplified to corners, so a band follows a curve through their points, and an area's corners are
cut round, but not those it shares with another. A band that comes out of another piste starts at that one's edge, or runs
into it when the two look the same; one that goes on as its piste's own area gets as narrow as that. A line
shorter than a band is wide isn't drawn, unless it joins two that look the same. `wideFeatures` (`assets/ski-shapes.js`) keeps
what it made of each piste, as it is asked again with every tile and every resort's statuses; its cases are in
`scripts/ski-wide.test.mjs`.

Working them out takes seconds in a big area on a phone, so a worker does it (`assets/ski-worker.js`, started and asked by
`assets/ski-thread.js`), and it does the chevrons with them. It's sent each run once and after that only the properties
that change (a status, mostly), as it keeps what it made by the run. One ask at a time: of those that come meanwhile the last waits, and an
answer that's out of date by then isn't drawn. Shapes and chevrons are drawn together. MapLibre copies what it's
given on the page's own thread, which took as long as the sums, so the worker only answers with what's round the view
(`around` in `ski.js`), and the map asks again when it leaves that; the chevrons come as one feature for each shape and rank. Where
the worker doesn't start or fails, the same is worked out on the page's thread. Neither `ski-shapes.js` nor
`ski-chevrons.js` may use the page (`document`), as the worker loads them. `scripts/ski-thread.test.mjs` has the
order of asks and answers.

Further out than zoom 13 a band would be a few pixels or less, so there the pistes are lines about as wide (the layers
`ski-far-*`), in the same colours, with dashes across a closed one, and the areas over them.

All are opaque and lie under the hillshading and contours, so the land shows on them while two that overlap stay
one colour. The base map's paths and small roads go under them, with faint copies above. The bands are made in the
browser from the tiles' runs, once the map is near zoom 13. On the same maps a lift's edge says its status, green or red (`liftEdge`;
the apps' stays white, and only an open one's), and from zoom 12 small arrows say which way each goes (`assets/ski-arrows.js`): a piste's
chevrons the way its line is drawn, as OpenStreetMap has it, and where it's drawn as a shape across all of it, in a shade of its colour
(`arrowFeatures` in `assets/ski-chevrons.js`), a lift's arrowheads up, its line turned by its stations' heights where
it's drawn down, or both ways (`two_way`). The apps would need the same shapes, and the stripes'
images, in a version of their own: `ski-style.json` has no place for either.

**Lifts' badges** (`assets/lift-marks.js`, from zoom 12, on the same maps): what kind each lift is, as an icon, with how many people
ride together (`occupancy`, for chairs and gondolas), in its status's colours, 70% of the way up its line: halfway, they took the place of
most lifts' names (Sölden at zoom 13.25: 4 of 10 left, against 9). T-bars, platters, J-bars and rope tows have icons of their own,
a drag lift of no known kind a plain one, and a chair with a bubble an arc over it. On 2.1.2027, in a sample of the tiles, 97% of chairlifts and 94% of gondolas
had their number; 42% of chairlifts didn't say whether they have a bubble, and get the plain chair, as the legend
says. Of a railway's pieces, and of an unnamed lift's that go straight on from a shared end (each has an OSM way of its own), only the longest has one; where there's no room, the longer lift's stays. A
resort's or area's page has only its own lifts'. A press anywhere on one is on its lift (`nearest` in `map-hit.js`).
The apps need their own.

A piste or snow park with lights has a yellow frame with a dark rim under its shape from zoom 13, and from 14 a lamp halfway
along its line, or in its area (`assets/ski-lit.js`); lit ones side by side share one frame. It's lit where OpenStreetMap has its line or area so (an area also where most of its piste's lines in it are), or
where the details file has the slope so (`lit`, `map_lit`), as often only one of the two is mapped. An
area mapped as lit whose piste's lines are all mapped as not isn't (`wronglyLit`; 9 on 1.1.2027). It doesn't say that
it's open tonight.

A click on a lift or piste (`skiPopup` in `ski-popup.js`), on the map of all resorts and on a resort's or an area's, says its status, or that it isn't known, and what the tiles have of it
from OpenStreetMap (`skiFacts` in `ski.js`): its length where the resort gives none, a piste's grooming and lights,
a lift's ride time, capacity, seats, heating and bubble. On the resort and area pages
it's also marked, as one picked in the list (`pickOnMap` in `resort-map.js`), one at a time: a lift in the accent colour, a piste as it is
with a white edge and a glow in its colour, over the others (`ski-mark.js`). The pointer finds
the nearest within 6 px, a finger within 14, a lift before the piste it crosses (`nearest` in `map-hit.js`).

### Sledge and off-piste runs

Also on the site only (`assets/ski-trails.js`, over the style's own look, `shapes: false` too): a sledge run is a magenta line, a
colour apart from the pistes' for the colour-blind too, with its name from zoom 13. Open it's solid and closed dashed, both with
a white edge; without a known status it's solid and paler. Off-piste runs stay orange dashes, wider and stronger than
in the apps. Cross-country trails aren't drawn, and ski tours and off-piste runs only where the tile has them as a
resort's (`lr`; `skiFeatures` in `ski.js`). A sledge run linked to a resort (`sled`) counts as that resort's where the tile has no
`lr`, as many start or end outside its area.

### The apps and the checks

The apps put their own roads under the first layer whose id starts with `ski-` (and their town names between the
ski style and the basemap's labels): keep that prefix on every layer. `node scripts/ski-style-check.mjs` (in `npm run check`) checks every name and that the result is a valid
style. Keep to expressions MapLibre Native supports as well as MapLibre GL JS, and to the properties `sources`
lists: the apps fill only those. A change that older apps can't draw needs a new file (and `version`), not an edit.

## 3D engine

liftradar-engine's resort viewer (https://github.com/LiftRadarEu/liftradar-engine, a public repo; its
`web/src/viewer.ts`) draws `3d.html` where the browser has WebGPU (`assets/scene.js` loads the version
`/engine.json` pins). It isn't in git: each engine release `v<version>` carries it as `viewer-<version>.tar.gz`
(`viewer.js`, the engine's WebAssembly beside it, and its types, `viewer.d.ts`), with the archives' sums in
`SHA256SUMS`. `engine.json` pins one by its `tag` (`v<version>`) and the archive's `sha256`; `scripts/engine.mjs`
downloads that, checks it and unpacks it into `web/engine/<tag>/`, with a copy of the pin in `web/engine.json`
(both git-ignored), and every deploy does the same into the site, so each version has its own address, cached for
good (`_headers`). A new engine reaches the site only when the pin moves. Without it (GitHub failing) the deploy
goes on without `/engine/`.

To move the site to a newer engine:

1. Pick the engine's release (`gh release list -R LiftRadarEu/liftradar-engine`; liftradar-engine's
   `tools/release.sh` makes them) and take its viewer's sum:
   `gh release download v<version> -R LiftRadarEu/liftradar-engine -p SHA256SUMS -O - | grep viewer`.
2. Put `v<version>` and that sum in `engine.json`, and run `node scripts/engine.mjs` to fetch it into
   `web/engine/<tag>/`.
3. Compare the new `web/engine/<tag>/viewer.d.ts` with `types/viewer.d.ts`, the copy `assets/scene.js` is type
   checked against: if they differ, copy it over (keeping its header), and `npm run check` points at what in
   `scene.js` no longer fits the viewer's options or calls.
4. Open `3d.html?r=<country>/<id>` in a browser with WebGPU, with the data from liftradar.eu (`json/`,
   `history/` and `ski/` aren't on `main`), `npm run check`, and commit `engine.json` ("3D map: liftradar-engine
   <version>", what changed in it), with `types/viewer.d.ts` if it changed. The deploy fetches the engine; the
   old versions stay on GitHub, so moving the pin back is a revert. Old `web/engine/<tag>/` folders here can be
   deleted. The engines before 0.1.0 came from TrailRider, as this repo's pre-releases `viewer-<commit>`.

## Scripts

The site's scripts in `assets/` are ES modules, each importing what it uses: a page loads one, its own (`<script
type="module" src="/assets/<page>.js">`), and the browser loads what it imports. Two are classic scripts, sharing
nothing but a global: `lang.js`, in the head, which sends a visitor to their language before anything else runs, and
`finder-core.js` (`FinderCore`, see [Resort finder](#resort-finder)), which the apps run as it is and the finder page
loads before its module. `npm run dev` serves the modules as they are; the build bundles them (below).

The modules several pages share:

- `i18n.js`: the page's language, its translations (`t()`), dates (`viennaTime()`, `dateFormat()`), country names.
- `dom.js`: `el()`, `closeOnOutside()` for a popover, and `raiseOnFocus()` for the home page's and the table's search on
  a phone: tapped, it goes to the top of the window, so the results show above the keyboard (the table's filters hide
  meanwhile, and come back once the keyboard is put away).
- `data.js`: the data's addresses and loading them (`loadIndex()`, `loadGroups()`, `loadElevations()`, `SKI_URL`), a
  resort's files and its key (`resortKey()`, "country/id").
- `pages.js`: the site's own pages' addresses (`resortPage()`, `areaPage()`, `countryPagePath()`, ...), and the back
  link (`rememberBack()`, `backLink()`).
- `format.js`: values as shown (`present()`, `dash()`, `pair()`, `capitalized()`) and names as searched (`fold()`,
  `searchWords()`, `matchesAll()`, `matchRank()`, `resortSearchText()`): every word typed has to be found, in any order,
  punctuation left out, as in the apps ("st joha" finds St. Johann), and St., Saint and Sankt find each other.
- `status.js`: a resort's status, its colour and label, the avalanche danger, a stale report, its lifts and slopes in
  words, a group's members in order, the resorts' totals.
- `filters.js`: the filters the table and the map share, in the address (see [Filters](#filters)).
- `favorites.js`: the favourites, and their star.
- `widgets.js`: the small parts of several pages: the time of the data, the country menu, the loader, sources and
  credits, the key numbers' tiles, a group member's line, the link to compare.
- `chart.js`: the step charts.
- `home-place.js`: the visitor's region (see [My region](#my-region)), and its pin in the header, drawn as it loads:
  every page with the header imports it, those that use nothing of it with `import "./home-place.js"`.

`format.js` and `status.js` make no elements: they're the place for what isn't about the page. The resort page's
module, `resort.js`, shows the resort (its `show()` runs as it loads) with `resort-lists.js` (lifts by type, slopes by
difficulty) and `resort-board.js` in the same two cards (every lift and slope, in place of the counts
once those are pressed, as in the apps: a section for each type or difficulty, in two columns or on a phone one; filters
for Open / All, the types or difficulties and the slopes with lights, and over 15 a search; an area's resorts folded in
`<details>`; a pin on the rows the map has, an arrow on those it lacks that have more to say; the names tidied by `names.js`, capitals and full stops), `resort-hours.js` (the lifts' hours and the sledge runs, as rows on a day's axis; the
rows are made in `hours.js`, which needs no page), `resort-map.js` (its `mapButton` makes a lift's, slope's or sledge
run's name show it on the map: night skiing's by the same name in the details file, a sledge run's by the tiles' `sled`; up to 860 px wide, where the map comes after the lists, it moves under a lift's or slope's name pressed, leaving in its place a button that brings it back, and for the others it's pinned to the top
of the window until the name is pressed again or × is, except while the map's own place is in view), `map-size.js` (the button that enlarges the resort's, an area's or a country's map to the whole window, in a `<dialog>`), `resort-weather.js` and `resort-timeline.js`, and `lifts.js` (the
lift types' icons and names, which the Today page imports too). A page the build draws (resort, area, country, home,
sources, Today's days) exports its `prerender()`.

The map pages (map, resort, area, country, 3D) import MapLibre GL JS 6 (jsDelivr) as `maplibre-gl`, which their import
map resolves; maplibre-contour (jsDelivr, the global `mlcontour`) is a classic script with `defer` before the page's
module, so it has run when the module does. `assets/basemap.js` draws the base map (OpenFreeMap's Positron, or Fiord
in dark mode, with labels in the page's language, peaks, and hillshading and contours from Terrain Tiles) and
`assets/ski.js` the outlines, points, pistes and lifts from the ski tiles. Each file from a CDN carries its
`integrity` hash (MapLibre's module and the `maplibre-gl-shared.mjs` it imports, and on `3d.html` three.js's and the
`three.core.js` it imports, in the page's import map), so the browser refuses anything else; MapLibre's worker,
`maplibre-gl-worker.mjs`, loads from beside its module, outside the import map's reach. A new version needs its new
hashes, from cdnjs's page of the file or
`curl -s <url> | openssl dgst -sha384 -binary | openssl base64 -A`.

The build (`scripts/build.mjs`) bundles each page's module with esbuild into one file in its place, minified, and
what several pages import into chunks of their own (`assets/chunk-<hash>.js`, cached once for all of them); MapLibre
and three.js stay on their CDN. The one worker (`ski-worker.js`) is bundled on its own first, as `assets/ski-worker-<hash>.js`, and that name
put where `ski-thread.js` starts it. The modules no page loads itself are then left out of the site. The build's own runs
of the pages in Node (`prerender.mjs`, and `changes.mjs` for the change history's rules) bundle them the same way, as
one classic script (`scripts/bundle.mjs`), without MapLibre. `translate.mjs` gives a page the translations of every
module it imports, in `window.STRINGS`, before its module.

`3d.html`'s module is `assets/scene.js`. `3d.html?g=<group>` is a linked ski area as one, every lift and slope of its
resorts, by the engine (its `area`, from 0.10.0) or as one diorama, whose cabins and chairs are drawn from zoom 12.5 only
and stand still at first (there are thousands of them); where neither can be drawn, it links the resorts' own 3D
maps. `3d.html?r=<country>/<resort>` is one resort. Where the browser
has WebGPU it draws the resort with liftradar-engine (see "3D engine"): the realistic map from the
Terrain Tiles' elevation (or the resort's own terrain pack, [below](#terrain-packs)) and this site's ski tiles, every lift as what it is, the villages round it with
their houses, roads and names, and the huts and restaurants along the pistes (OpenFreeMap's tiles, the engine
fetches them; the page writes the names it gives, `onLabels`, a hut's after its mark, and credits OpenFreeMap when it
drew them), a ball over each lift station, green where
the lift runs and red where it doesn't (the page passes the details files of the resort and of its linked area's
members, `details`, and which of them are closed, `closed`, whose lifts are all red and stand still, as the
apps do), the pistes in their status from the same files as on the 2D maps (open filled, with chevrons the way they
go, closed or in preparation striped, the rest pale) and the snow parks in turquoise, a card for a clicked lift or
piste with its status, and + and − and a compass. The status can be turned off in the map's settings (`setStatus`, from
0.12.0: every lift runs and every piste is filled); on a closed resort, or an area with none open, it's off at first.
The choice is kept in the browser, apart for open and closed ones. Elsewhere, or when the engine can't load or draw the resort, it draws a
diorama with three.js (cdnjs): it cuts a box around the resort out of [Mapterhorn](https://mapterhorn.com)'s terrain
(0.5–10 m in the Alps; the elevation tiles go through a MapLibre protocol that flattens everything
outside the box, and the sky, base and the cut's slopes are in the page's background colour, so
the box floats). Only the resort's own pistes and lifts are drawn (`lr`). The lifts are models in a
three.js custom layer, in the map's WebGL context so the terrain hides them: pylons placed where the
cable, sagging 1.5% of its span, would come closer to the ground (read every 10 m from Mapterhorn
at zoom 13) than the lift type allows, or where a span would be too long; stations, the cable on
two tracks, and carriers sized by `occupancy`, moving at the speed from `duration` and spaced by
`capacity` when the data has them. The camera starts over the box, looking the way the lifts go
up; `#view=zoom/lat/lon/bearing/pitch` in the URL keeps a view.
