#!/usr/bin/env node
// The data for running the site locally (DEVELOPMENT.md "Running locally"): the archive every deploy puts beside the
// site (build.mjs), downloaded and unpacked into .data/ (git-ignored). `npm run dev` does it when it has no other
// data; by itself:
//
//   node scripts/data.mjs [--from <url>]      npm run data
//
// --from: another address of the archive, such as a preview's; liftradar.eu's when left out.
// Only a newer archive is downloaded (its ETag, kept in .data/). When that fails, the last one stays in use.

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
export const ARCHIVE = "data.tar.gz";
export const LOCAL_DATA = join(root, ".data");
const ARCHIVE_URL = `https://liftradar.eu/${ARCHIVE}`;
const TIMEOUT_MS = 120_000;
// Which archive is unpacked: { url, etag }.
const SOURCE = join(LOCAL_DATA, "source.json");

function unpacked() {
  try {
    return existsSync(join(LOCAL_DATA, "json", "index.json")) ? JSON.parse(readFileSync(SOURCE, "utf8")) : null;
  } catch {
    return null;
  }
}

/** Downloads the data into .data/ unless it's there already; throws when it can't. */
export async function downloadData(url = ARCHIVE_URL) {
  const last = unpacked();
  /** @type {Record<string, string>} */
  const headers = last?.etag && last.url === url ? { "If-None-Match": last.etag } : {};
  const response = await fetch(url, { headers, signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (response.status === 304) return console.log(`The data in ${LOCAL_DATA} is the latest`);
  if (!response.ok) throw new Error(`${url} gave ${response.status}`);
  // Unpacked beside .data/ first, so a download cut short leaves the last data as it was.
  const scratch = mkdtempSync(`${LOCAL_DATA}-`);
  try {
    const archive = join(scratch, ARCHIVE);
    const fresh = join(scratch, "data");
    writeFileSync(archive, Buffer.from(await response.arrayBuffer()));
    mkdirSync(fresh);
    execFileSync("tar", ["-xzf", archive, "-C", fresh]);
    if (!existsSync(join(fresh, "json", "index.json"))) throw new Error(`no json/index.json in ${url}`);
    writeFileSync(join(fresh, "source.json"), `${JSON.stringify({ url, etag: response.headers.get("etag") })}\n`);
    rmSync(LOCAL_DATA, { recursive: true, force: true });
    renameSync(fresh, LOCAL_DATA);
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
  console.log(`The data from ${url} is in ${LOCAL_DATA}`);
}

/** The folder with the latest data, for the dev server: the last download when there's no newer one to be had. */
export async function localData() {
  try {
    await downloadData();
  } catch (error) {
    const reason = error instanceof Error ? error.message : error;
    console.warn(`Couldn't download the data (${reason})${unpacked() ? `: using the last, in ${LOCAL_DATA}` : ""}`);
  }
  return LOCAL_DATA;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { values } = parseArgs({ options: { from: { type: "string" } } });
  await downloadData(values.from);
}
