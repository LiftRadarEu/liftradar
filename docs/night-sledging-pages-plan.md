# Plan: pages for night skiing and sledge runs

23.12.2026. Status: the night skiing and the toboggan run pages are built in English, German and Polish,
indexed from 24.12.2026 (`DEVELOPMENT.md` "Night skiing and toboggan pages"). For people who search for "Nachtskilauf Tirol", "jazda nocna na nartach",
"Rodelbahn beleuchtet heute": the resort page answers it for one resort, no page answers it for a country.

## What we have

From the fetcher's `hours`, `night_skiing` and `sled_runs` (a run over saved responses, 23.12.2026):

| | Night skiing: resorts (slopes or lifts named) | Sledge runs: resorts (runs) | With hours | Lit or open in the evening |
|---|---|---|---|---|
| Austria | 23 (18) | 77 (138) | 31 | 37 |
| Switzerland | 14 (12) | 72 (150) | 21 | 15 |
| France | 9 (2) | 89 (170) | 44 | 5 |
| Italy | 9 (9) | 23 (29) | 11 | 6 |
| Germany | 12 (7) | 20 (30) | 8 | 3 |
| Czechia | 22 (13) | 1 | 1 | 1 |
| Norway | 32 (0) | 1 | 1 | 1 |
| Slovakia | 10 (7) | 2 | 1 | 1 |
| Sweden | 10 (2) | 3 | 1 | 1 |
| Poland | 6 (4) | 2 | 1 | 1 |
| Others (bg, es, fi, si) | 5 (3) | 10 | 4 | 2 |

These are only what the resorts' sources and sites tell us. A page says "the resorts we know of", never "all".

## The pages

Two subjects, each with one page for all of Europe and a page for each country with enough to say, in every language
at an address in that language, under the country's own:

- `/night-skiing`, `/de/nachtskilauf`, `/pl/jazda-nocna`, `/cs/vecerni-lyzovani`, `/fr/ski-nocturne`,
  `/it/sci-notturno`, `/es/esqui-nocturno`, `/nl/avondskien`
- `/toboggan-runs`, `/de/rodelbahnen`, `/pl/tory-saneczkowe`, `/cs/sankarske-drahy`, `/fr/pistes-de-luge`,
  `/it/piste-da-slittino`, `/es/pistas-de-trineo`, `/nl/rodelbanen`
- a country's: `/austria/night-skiing`, `/de/oesterreich/nachtskilauf`…

The words are first guesses: check each against what people search for (Search Console, autocomplete) before any
address goes out, as addresses stay.

**A country gets a page only from 8 resorts up**, so a page is never a stub: at first night skiing in at, ch, fr, it, de,
cz, no, sk, se; sledging in at, ch, fr, it, de. The others are sections of the Europe page. A country that drops under
the limit keeps its page (the address is out). No page per region at first: only Tyrol, Graubünden and Savoie might
have enough. Decide after a month of search data.

## What a page shows

Drawn at build time as plain HTML, as the holiday pages are, so search engines read all of it:

1. A sentence with the day's numbers: "Tonight 14 of the 23 Austrian resorts we know of have night skiing."
2. **Tonight** (evening sessions held on the day's date, resort open): resort, region, hours, its slopes or lifts,
   status. For sledging: the runs open now, then the lit ones and those open in the evening.
3. **By day of the week**: who has it on Monday, on Tuesday…: the question no resort's own site answers.
4. Every resort by region: days, hours, slopes, season dates, "only sometimes" (`varies`), length and lights for a run.
   Each links to the resort page's card (`#hours`, `#sledging`).
5. Three questions with answers from the data (which days most have it, the longest lit sledge run, where in the
   holidays). In the text only: no `FAQPage`, which search engines no longer show for sites like ours.

"Tonight" ages: the pages are built with the deploys, three times a day, so the heading names the date, and the
sentence is written so that it stays true ("On 26 December"). It says the hours are the resorts' plans and to check
before going; a slope that only has lights isn't listed as night skiing.

## How

- `scripts/evenings.mjs`, on the model of `holidays.mjs` and `countries.mjs` (template, `translator`, `escaped`,
  `--sample` for `npm run check`), with `timetable`, `heldOn` and `dayRuns` from `web/assets/hours.js`.
- It reads every resort's own file: `json/index.json` has neither the hours nor the runs. The build has the files on
  disk, so the index needn't grow.
- Title, description with numbers, canonical, `hreflang` between the languages of the same page, `BreadcrumbList` and
  `ItemList` as JSON-LD; the sitemap (`lastmod` = the day the list changed); the dev server's route.
- Links in: the country page (a line with the count), the resort page's cards ("More night skiing in Austria"), the
  holiday pages, `llms.txt`. Without them the pages are orphans.
- Translations: `indexed: false` for a language until someone has read it through, as for the holiday pages.

## Order

1. [ ] The data live (fetcher: `night_skiing`, `report_day`; the resort page's cards), and looked at for some days.
2. [x] Words per language, checked against what resorts and articles call it (web search, 23.12.2026): the ones above are
   in use. Not checked: how often each is searched for (Search Console).
3. [x] Night skiing: Europe and the ten countries, in English, German and Polish.
   [x] `indexed: true` (all three languages, 24.12.2026) and `llms.txt`.
   [ ] A link from the resort page's hours card.
4. [ ] The other languages of both: cs, es, fr, it, nl.
5. [x] Toboggan runs: Europe, at, ch, de, fr and it, in English, German and Polish.
   [x] Indexed as above.
   [ ] A link from the resort page's toboggan card. More hours are worth collecting (Switzerland has them for 21 of 72).
6. [ ] After a month: Search Console; regions or not.

In summer the pages stay, but nearly empty: the data drops the days and hours read by hand on 1 June, until they're read
again in autumn.

## Open

- Decided: Poland (6 resorts) has its own page, under the limit of 8, as the site's home market. Its page is thin until
  more hours are read.
- One "evening" page for both subjects would be fuller, but answers neither search well: two pages proposed.
- `day` sessions that run into the evening (Norway 10:00-20:00) count as night skiing or not. Proposed: a separate
  list, "open until 19:00 or later".
