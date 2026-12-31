#!/usr/bin/env node
// Builds the site as it's deployed: the pages and the data, combined into one folder (DEVELOPMENT.md "Running locally").
// pages.yml runs it before uploading the folder to Cloudflare; locally, `npm run build` (then `npm run preview`):
//
//   node scripts/build.mjs [--data <dir>] [--sources <file>] [--out <dir>] [--images <dir>] [--image-cache <dir>]
//   node scripts/build.mjs --check      the links the build stops on, in web/ as it is (npm run check)
//
// --data: where json/, history/ and schema/ are (the data repo, or npm run data's .data/), with ski/ if the ski tiles are there too
//         (DEVELOPMENT.md "Ski tiles"); web/ when left out, where DEVELOPMENT.md "Running locally" links them.
// --sources: liftradar-fetcher's data/sources_page.json, the sources page's descriptions (not in the data); its
//         checkout next to this repo when left out (sources-page.mjs).
// --out:  the folder to build into, emptied first; _site when left out, as wrangler.jsonc reads it.
// --images: the folder to draw the resort images into, emptied first, for their own Worker (images/wrangler.jsonc, at
//         img.liftradar.eu; DEVELOPMENT.md "Social preview"), not the site's 20,000 files; _images when left out.
// --image-cache: the resort images of the last build, which og.mjs draws only when they change; .cache/og when left out.
//
// The steps that only make the site smaller or faster (the 3D engine, minifying, compacting the index) warn and
// go on when they fail, as the site works without them; the others stop the build.

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { ARCHIVE } from "./data.mjs";
import { FETCHER_SOURCES_PAGE } from "./sources-page.mjs";
import { moduleFiles, PAGES } from "./translate.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const web = join(root, "web");
const { values } = parseArgs({
  options: {
    data: { type: "string" },
    sources: { type: "string" },
    out: { type: "string" },
    check: { type: "boolean" },
    images: { type: "string" },
    "image-cache": { type: "string" },
  },
});
const data = resolve(values.data ?? web);
const out = resolve(values.out ?? join(root, "_site"));
const images = resolve(values.images ?? join(root, "_images"));
const sourcesPage = resolve(values.sources ?? FETCHER_SOURCES_PAGE);

// What the site takes from the data. The site itself is all of web/, but for what DEVELOPMENT.md "Running locally"
// links or unpacks there (git-ignored): the data, the ski tiles and the 3D engine, which come in below.
const DATA_PARTS = ["json", "history", "schema"];
const LOCAL = [...DATA_PARTS, "ski", "engine", "engine.json"];

const node = (script, ...args) =>
  execFileSync(process.execPath, [join(root, "scripts", script), ...args], { stdio: "inherit" });
function optional(step, run) {
  try {
    run();
  } catch (error) {
    console.warn(`${step} failed, going on without it: ${error.message}`);
  }
}
// The pages, the translated ones (one folder down) and, for some steps, the scripts.
const files = (dir, test) =>
  existsSync(dir)
    ? readdirSync(dir)
        .filter(test)
        .map((file) => join(dir, file))
    : [];
// Every .html under dir, however deep.
const htmlUnder = (dir) =>
  files(dir, () => true).flatMap((path) =>
    statSync(path).isDirectory() ? htmlUnder(path) : path.endsWith(".html") ? [path] : [],
  );
// The resort pages (resorts.mjs) are two folders further down: resort/<country>/<id>.html, in each language; the
// area pages (areas.mjs) area/<id>.html.
const html = () => [
  ...files(out, (f) => f.endsWith(".html")),
  ...files(out, (f) => statSync(join(out, f)).isDirectory()).flatMap((dir) => files(dir, (f) => f.endsWith(".html"))),
  ...[out, ...files(out, (f) => /^[a-z]{2}$/.test(f))].flatMap((dir) => htmlUnder(join(dir, "resort"))),
  ...files(out, (f) => /^[a-z]{2}$/.test(f)).flatMap((dir) => htmlUnder(join(dir, "area"))),
  // The countries' night skiing and toboggan run pages (evenings.mjs, sledging.mjs), /pl/austria/jazda-nocna: English's
  // are one folder down already.
  ...files(out, (f) => /^[a-z]{2}$/.test(f)).flatMap((dir) =>
    files(dir, (f) => !["resort", "area", "changes"].includes(f) && statSync(join(dir, f)).isDirectory()).flatMap(
      htmlUnder,
    ),
  ),
  // Each day's page of the Today page (changes.mjs), changes/<day>.html: English's are one folder down already.
  ...files(out, (f) => /^[a-z]{2}$/.test(f)).flatMap((dir) => files(join(dir, "changes"), (f) => f.endsWith(".html"))),
];
const rewrite = (paths, change) => {
  for (const path of paths) writeFileSync(path, change(readFileSync(path, "utf8")));
};

// Cloudflare redirects about.html to /about (307), and search engines report every page reached through one: the
// links go straight to the address it serves (index.html is "/", and 404.html is never linked). Quoted names only, so
// comments and other sites' links stay. Locally, `npm run dev` serves the .html as it is in the repo.
const linked = PAGES.map((page) => page.replace(/\.html$/, "")).filter((name) => name !== "index" && name !== "404");
const pageLink = new RegExp(`(["\`](/([a-z]{2}/)?)?)(${linked.join("|")})\\.html`, "g");
// A link to an .html page that isn't one of PAGES, once theirs are rewritten.
const pageLinkLeft = (text) => /["`](\/([a-z]{2}\/)?)?[a-z0-9]+\.html/.test(text.replace(pageLink, "$1$4"));
// The pages' scripts and styles with ?v=<commit>, and a link this pattern doesn't reach (a name with "_", say).
const versioned = (text, version) => text.replace(/(assets\/[a-z0-9-]+\.(js|css))"/g, `$1?v=${version}"`);
const unversionedLeft = (text) => /assets\/[^"?]+\.(js|css)"/.test(versioned(text, "check"));

// Both stop the build below, and a deploy after every data update with it: `npm run check` finds them first, in
// the files as they are (the pages, their scripts, and the country and holiday pages' templates).
if (values.check) {
  const pages = [
    ...files(web, (f) => f.endsWith(".html")),
    join(root, "scripts", "country.html"),
    join(root, "scripts", "holiday.html"),
  ];
  const sources = [...pages, ...files(join(web, "assets"), (f) => f.endsWith(".js"))];
  const problems = [
    ...sources
      .filter((path) => pageLinkLeft(readFileSync(path, "utf8")))
      .map((p) => `a link to an .html page that isn't in PAGES: ${p}`),
    ...pages
      .filter((path) => unversionedLeft(readFileSync(path, "utf8")))
      .map((p) => `an asset link ?v= wouldn't reach: ${p}`),
  ];
  for (const problem of problems) console.error(problem);
  process.exit(problems.length ? 1 : 0);
}

// The site and the data in one folder. cpSync follows the links DEVELOPMENT.md "Running locally" makes.
// The folder is emptied first: never one holding the repo or the data, and in the repo only _site.
const holds = (dir, inner) => inner === dir || inner.startsWith(dir + sep);
if (holds(out, root) || holds(out, data) || (holds(root, out) && out !== join(root, "_site"))) {
  throw new Error(`--out ${out} would empty the repo or the data: give a folder of its own`);
}
// The same for the images' folder (in the repo only _images), apart from the site's.
if (
  holds(images, root) ||
  holds(images, data) ||
  holds(images, out) ||
  holds(out, images) ||
  (holds(root, images) && images !== join(root, "_images"))
) {
  throw new Error(`--images ${images} would empty the repo, the data or the site: give a folder of its own`);
}
for (const part of DATA_PARTS) {
  if (!existsSync(join(data, part)))
    throw new Error(`No ${part}/ in ${data}: give the data's folder with --data (npm run data)`);
}
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
rmSync(images, { recursive: true, force: true });
mkdirSync(images, { recursive: true });
for (const file of readdirSync(web)) {
  if (LOCAL.includes(file) || (file.startsWith(".") && file !== ".well-known")) continue;
  cpSync(join(web, file), join(out, file), { recursive: true });
}
for (const part of DATA_PARTS) cpSync(join(data, part), join(out, part), { recursive: true, dereference: true });
// Older data still has the sources described, which aren't published any more (DEVELOPMENT.md "Sources page").
for (const left of ["json/sources.json", "schema/sources.schema.json"]) rmSync(join(out, left), { force: true });
// The ski tiles, only for the build to read (their elevations, for the country pages and the resort images): they're
// served from their own Worker (DEVELOPMENT.md "Ski tiles"), so they're taken out again below. Without them (not built
// yet, or GitHub failing) those pages go without the elevations.
if (existsSync(join(data, "ski"))) cpSync(join(data, "ski"), join(out, "ski"), { recursive: true, dereference: true });
else console.warn(`No ski/ in ${data}: the pages go without the ski tiles' elevations`);

// The data as one file, /data.tar.gz, for running the site locally (scripts/data.mjs; DEVELOPMENT.md "Running locally"):
// with the ski tiles' elevations, which pages are drawn with, not the tiles. Left out before it reaches Cloudflare's
// 25 MiB a file, which would stop the deploy.
const ARCHIVE_LIMIT = 24 * 1024 * 1024;
optional(`Packing ${ARCHIVE}`, () => {
  const archive = join(out, ARCHIVE);
  try {
    const meta = join("ski", "v1", "meta.json");
    const ski = existsSync(join(out, meta))
      ? [meta, join("ski", "v1", JSON.parse(readFileSync(join(out, meta), "utf8")).elevations)]
      : [];
    // COPYFILE_DISABLE: without macOS's own ._ files.
    const env = { ...process.env, COPYFILE_DISABLE: "1" };
    execFileSync("tar", ["-czf", archive, "-C", out, ...DATA_PARTS, ...ski], { env });
    const { size } = statSync(archive);
    if (size > ARCHIVE_LIMIT) throw new Error(`${size} bytes, over the ${ARCHIVE_LIMIT} it may have`);
  } catch (error) {
    rmSync(archive, { force: true });
    throw error;
  }
});

// The 3D engine (DEVELOPMENT.md "3D engine"), into /engine/<tag>/: the pinned one copied when it's unpacked here already,
// else downloaded. Without it, 3d.html shows the diorama it falls back to.
const engine = join("engine", JSON.parse(readFileSync(join(root, "engine.json"), "utf8")).tag);
if (existsSync(join(web, engine))) cpSync(join(web, engine), join(out, engine), { recursive: true });
optional("The 3D engine", () => node("engine.mjs", out));

// Before the asset links are versioned: these pages have the same links.
node("translate.mjs", out);
// The Today page's day files and each day's page (DEVELOPMENT.md "Today page"), from the history files and the
// translated today.html.
node("changes.mjs", out);
// The home page drawn in each language (DEVELOPMENT.md "Home page"), from the data and the day files just written.
node("home.mjs", out);
// Each country's page in each language, from the data's index (DEVELOPMENT.md "Country pages").
node("countries.mjs", out);
// Each language's holiday page, where it has one (DEVELOPMENT.md "Holiday pages").
node("holidays.mjs", out);
// The night skiing pages, for Europe and by country (DEVELOPMENT.md "Night skiing and toboggan pages").
optional("The night skiing pages", () => node("evenings.mjs", out));
// The toboggan run pages, likewise.
optional("The toboggan run pages", () => node("sledging.mjs", out));
// Each resort's page in each language, at /resort/<country>/<id> (DEVELOPMENT.md "Resort pages"), and each ski
// area's, at /area/<id>. The site links to them: without them it doesn't go out.
// Each resort's preview image (og.mjs), before its pages, which name it as their og:image when it's there: in their own
// folder (--images), which pages.yml deploys to their own Worker.
// With --expose-gc, og.mjs frees resvg's pixels as it goes; it draws only the images not in the cache (--image-cache,
// .cache/og when left out), which pages.yml keeps between deploys.
const imageCache = resolve(values["image-cache"] ?? join(root, ".cache", "og"));
optional("The resort images", () => {
  execFileSync(
    process.execPath,
    ["--expose-gc", join(root, "scripts", "og.mjs"), out, "--images", images, "--cache", imageCache],
    { stdio: "inherit" },
  );
  // A hash of every image and its address, in build.txt beside them: pages.yml deploys them only when the deployed
  // one differs (DEVELOPMENT.md "Social preview"). Written only once they're all drawn: without it (og.mjs failed),
  // pages.yml leaves the deployed images as they are rather than replace them with a part of them.
  const hash = createHash("sha256");
  for (const file of readdirSync(images, { recursive: true, encoding: "utf8" }).sort()) {
    const path = join(images, file);
    if (statSync(path).isFile()) hash.update(`${file.split(sep).join("/")}\0`).update(readFileSync(path));
  }
  writeFileSync(join(images, "build.txt"), `${hash.digest("hex").slice(0, 32)}\n`);
});
node("resorts.mjs", out, "--images", images);
node("areas.mjs", out);
// After the translated pages, the country pages and the ski tiles: it lists them (DEVELOPMENT.md "Sitemap").
node("sitemap.mjs", out);
// Read: the tiles are at tiles.liftradar.eu, and /ski/ sends there (web/_redirects).
rmSync(join(out, "ski"), { recursive: true, force: true });

const scripts = files(join(out, "assets"), (f) => f.endsWith(".js"));
rewrite([...html(), ...scripts], (text) => text.replace(pageLink, "$1$4"));
const left = [...html(), ...scripts].filter((path) => pageLinkLeft(readFileSync(path, "utf8")));
if (left.length) throw new Error(`Links to .html pages left in ${left.join(", ")}: add the page to PAGES`);

// The lists that follow the data, in every language (scripts/lists.mjs): the sources described (--sources) in
// sources.html, the countries in resorts.html. Without them the pages lack them, so the site doesn't go out.
node("lists.mjs", out, sourcesPage);

// Each page's module (its <script type="module">) with what it imports, as one file in its place, minified; what
// several pages import goes in chunks of its own (assets/chunk-<hash>.js), cached once for all of them (DEVELOPMENT.md
// "Scripts"). MapLibre and three.js stay where the import map and the address put them, on their CDN. Not optional:
// the modules as they are import each other without ?v=, which _headers would keep for a year. The modules no page
// loads itself any more go: everything in them is in the bundles.
const esbuild = join(root, "node_modules", ".bin", "esbuild");
const entries = [
  ...new Set(
    html().flatMap((path) =>
      [...readFileSync(path, "utf8").matchAll(/<script type="module" src="\/assets\/([a-z0-9-]+\.js)"/g)].map(
        (m) => m[1],
      ),
    ),
  ),
];
const imported = new Set(entries.flatMap((entry) => moduleFiles(entry)));
// The worker no page's <script> names (ski-thread.js starts it): a file of its own, named by what's in it, as _headers
// keeps it for a year. Before the pages' modules, so that the chunk with its name in it gets a new name with it.
const WORKER = "ski-worker.js";
const worker = execFileSync(esbuild, [join(out, "assets", WORKER), "--bundle", "--format=esm", "--minify"]);
const workerName = `ski-worker-${createHash("sha256").update(worker).digest("hex").slice(0, 8)}.js`;
writeFileSync(join(out, "assets", workerName), worker);
rmSync(join(out, "assets", WORKER));
const starter = join(out, "assets", "ski-thread.js");
const starts = readFileSync(starter, "utf8");
if (!starts.includes(`"./${WORKER}"`)) throw new Error(`ski-thread.js doesn't start ./${WORKER}`);
writeFileSync(starter, starts.replace(`"./${WORKER}"`, `"./${workerName}"`));
execFileSync(
  esbuild,
  [
    ...entries.map((entry) => join(out, "assets", entry)),
    "--bundle",
    "--splitting",
    "--format=esm",
    "--minify",
    "--external:maplibre-gl",
    "--external:https://*",
    "--entry-names=[name]",
    "--chunk-names=chunk-[hash]",
    `--outdir=${join(out, "assets")}`,
    "--allow-overwrite",
    "--log-level=warning",
  ],
  { stdio: "inherit" },
);
for (const file of imported) if (!entries.includes(file)) rmSync(join(out, "assets", file));

// The other scripts (lang.js, finder-core.js: classic, on their own) and the styles. A failure here only costs a few
// kilobytes: the unminified files stay valid.
optional("Minifying", () => {
  const styles = files(join(out, "assets"), (f) => f.endsWith(".css"));
  const classic = scripts.filter((path) => existsSync(path) && !imported.has(path.slice(path.lastIndexOf(sep) + 1)));
  execFileSync(esbuild, [...classic, ...styles, "--minify", `--outdir=${join(out, "assets")}`, "--allow-overwrite"], {
    stdio: "inherit",
  });
});

// The same data without its indentation; only the built copy, the data repo's stays readable. Only the whitespace
// between values goes, so the values stay as the fetcher wrote them (JSON.stringify would turn 0.0 into 0).
optional("Compacting the resort index", () => {
  const index = join(out, "json", "index.json");
  const text = readFileSync(index, "utf8");
  JSON.parse(text);
  writeFileSync(index, `${text.replace(/"(?:[^"\\]|\\.)*"|\s+/g, (match) => (match[0] === '"' ? match : ""))}\n`);
});

// Without a version in the URL, a new page can run with the previous version's scripts from a cache on the way.
// _headers caches them for a year, so a link left without one would keep a file frozen: stop instead.
const version = execFileSync("git", ["-C", root, "rev-parse", "--short", "HEAD"], { encoding: "utf8" }).trim();
rewrite(html(), (text) => versioned(text, version));
const unversioned = html().filter((path) => unversionedLeft(readFileSync(path, "utf8")));
if (unversioned.length) throw new Error(`Asset links without ?v= in ${unversioned.join(", ")}: widen the pattern`);
console.log(`Built ${out} (assets ?v=${version})`);
