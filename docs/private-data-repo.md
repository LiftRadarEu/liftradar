# Plan: the data in a repo of its own, and a site that runs without it

Plan from 22 December 2026, simplified on 23 December. Step 1 is live, the data repo
exists with a copy of the branch (step 2, without its keys), and the pull requests of step 3 are open.

The goal is a simpler setup: one repo for the site, one for the fetcher's code, one for the data, each with only its
`main`, and anyone can run the site locally with one command. The `data` branch moves from here to a private repo,
`LiftRadarEu/data`. Every address on liftradar.eu stays as it is.

## What changes for whom

| Data | Today | After |
| --- | --- | --- |
| `json/`, `history/`, `schema/` | on GitHub and on the site | on the site, also as one archive |
| `archive/`, `logs/`, `weather-points.json`, earlier versions | on GitHub | private, in the data repo |

The data isn't sensitive: what was public may stay in others' copies, and nothing is done about those.

## The design

```
fetcher (private) ── data ──> data (private)
        │                       │ json/, history/, schema/ (read-only key)
        └── "deploy" ──> liftradar-trigger (Worker) ──> liftradar (public): pages.yml ──> liftradar.eu
                                                                                             │ data.tar.gz
                                                                                        npm run dev
```

1. **The data repo** has only `main`: what the `data` branch holds today, with its whole history (it backs up the
   archive, and `publish/lift_backfill.py` reads it). No workflows and no code.
2. **The fetcher** reads the previous data from there and publishes there, with a write deploy key.
3. **Starting the deploy.** Today the push to `data` does it, by a workflow kept on that branch. Instead, once the data
   is out, the fetcher asks the Worker `liftradar-trigger` (`POST /v1/deploy`), which starts `pages.yml`. The Worker
   already has a GitHub token that may start this repo's workflows (it starts `ski.yml`), and the fetcher already
   calls it with `WEATHER_TOKEN`. So there's no branch kept just to start a deploy, and no new token.
4. **`pages.yml`** stays here, where Actions minutes are free, and checks the data out with a read-only deploy key, as
   it does the fetcher's `sources_page.json`.
5. **`https://liftradar.eu/data.tar.gz`**: the build packs the data it publishes into one file (4.5 MB on 23 December;
   Cloudflare's limit is 25 MB a file). `npm run dev` runs on it.

### Keys

| Secret | In | Opens |
| --- | --- | --- |
| `DATA_WRITE_KEY` (new, in place of `DATA_DEPLOY_KEY`) | fetcher | the data repo, write |
| `DATA_READ_KEY` (new) | liftradar | the data repo, read |

The fetcher's write key on this repo (`DATA_DEPLOY_KEY`) goes: nothing outside it pushes here any more.

*Alternative:* a `data` branch in the fetcher's repo. No new keys, but a branch unrelated to the code beside it, and
that repo growing by the data's history (about 420 MB now).

## Running the site locally

`npm run dev`, with nothing else, downloads the current data from liftradar.eu and serves the site with it:

- The data goes to `.data/` (git-ignored). Each start asks whether there's a newer archive (its `ETag`) and downloads
  it only then; offline, it uses the last one.
- It's everything the pages read, so all of them work: the table, the resorts' own pages, Today, the country pages.
- The archive also holds the ski tiles' `meta.json` and elevations, which some pages are drawn with. The map's tiles
  come from tiles.liftradar.eu, as on the site.
- `npm run data` only downloads, for `npm run build -- --data .data` or for looking at the files.
- `--data <dir>` still serves a folder, such as a local fetch run's `public/`; the links in `web/` still work too, and
  come before the download.

An archive rather than the site's files one by one: the pages drawn on request read many of them (Today reads every
resort's history), and that would be thousands of requests.

## Changes in liftradar

- **`scripts/data.mjs`** (new): the download, used by `serve.mjs` and `npm run data`.
- **`serve.mjs`**: uses it when there's no `--data` and no data in `web/`.
- **`build.mjs`**: writes `data.tar.gz`.
- **`pages.yml`**: checks out `LiftRadarEu/data` with `DATA_READ_KEY`, only `json`, `history` and `schema`.
- **`ski.yml`, `ski-assign.yml`**: read only `json/index.json`, so they download it from liftradar.eu. No key, as pull
  requests from forks get none.
- **Text**: README.md ("Running it locally" becomes `npm install`, `npm run dev`), DEVELOPMENT.md, CLAUDE.md, the
  comments naming the data branch, and [raspberry-pi-fetch.md](raspberry-pi-fetch.md) (the Pi would push to the
  data repo, then ask the Worker for the deploy).

## Changes in liftradar-fetcher

- **`fetch.yml`, `weather.yml`, `avalanche.yml`** (all three publish): check out and publish `LiftRadarEu/data`, branch
  `main`; the last step asks the Worker for the deploy (`deploy/start-deploy.sh`: retried, and failing the
  run if it can't). "Add the deploy trigger" goes.
- **`deploy/trigger/index.js`**: `POST /v1/deploy`, only with `WEATHER_TOKEN`, starts `pages.yml` on `main` and nothing
  else. Deployed by hand (`npx wrangler deploy`) before the switch.
- **`checks.yml`**: reads the last published `json/` from the data repo; Dependabot's pull requests need the key among
  the Dependabot secrets too.
- **`deploy/data-branch-deploy.yml`**: deleted.
- **Text**: README.md (its link to the public archive goes), DEVELOPMENT.md, CLAUDE.md, `docs/sources/shared.md` and
  the clone command in `publish/lift_backfill.py`.

## Steps

1. **Local running first**: `data.tar.gz`, `npm run data` and the new `npm run dev`. It's useful by itself and doesn't
   depend on the move. The archive has to be deployed once before the download works.
2. **Create the data repo** and its two keys, and copy the branch with its history:

   ```sh
   git fetch origin data
   git push git@github.com:LiftRadarEu/data.git origin/data:refs/heads/main
   ```

3. **Prepare** a pull request in each repo and deploy the Worker. Test liftradar's with `pages.yml`'s `preview` on its
   branch, and `/v1/deploy` by hand (it only deploys the site again).
4. **Switch** in the evening, after the avalanche run (19:12 Vienna time) has deployed and before the weather run at
   05:12 UTC: copy the branch again, merge liftradar's pull request and check the deploy, merge the
   fetcher's, run `weather.yml` by hand and check that the new forecast reaches the site.
5. **After a week of good runs**: protect the data repo's `main` from deletion and force pushes, then remove here the
   "Protect data" rule, the `data` branch and `DATA_DEPLOY_KEY`.

**Going back**, until step 5: revert both pull requests and push the data repo's `main` to `data` here. It's a
fast-forward, so no run is lost.

## Risks

- **The data goes out but the deploy isn't started**: the site stays on the last data until the next run. The run shows as
  failed; starting `pages.yml` by hand fixes it.
- **The history keeps growing**, wherever it is: about 420 MB in the first two months, so about 2.5 GB a year at this
  pace. It will need trimming some day.
- **The Worker's GitHub token** now starts every deploy, not only the runs. It already has to work for the fetch to run
  at all, so this adds no new way to stop.
