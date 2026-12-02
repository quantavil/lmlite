#!/usr/bin/env node
// One-off: download creator logos from Artificial Analysis.
//
// The API's model_creator object has no logo, but AA's leaderboard page embeds
// {modelCreatorName, modelCreatorLogo} pairs. One page request gives the whole
// name -> logo path map; then one request per logo we actually use.
// Does not touch the API key or its 100-request quota.
//
//   node scripts/fetch-logos.mjs            # creators found in docs/sample-free-all.json
//   node scripts/fetch-logos.mjs --all      # every creator AA lists
//
// Writes src/assets/logos/<file> and src/assets/logos/index.json ({ "Anthropic": "anthropic.svg" }).
// Creators AA has no logo for can be dropped into src/assets/logos by hand and listed in index.json;
// re-running this script keeps them. Creators with no logo at all are listed in index.json under "missing" so the UI falls back to text.

import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join, basename } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "src/assets/logos");
const ORIGIN = "https://artificialanalysis.ai";
const PAGE = `${ORIGIN}/leaderboards/models`;
const UA = "Mozilla/5.0 (lmlite logo fetch)";
const all = process.argv.includes("--all");

const get = (url) => fetch(url, { headers: { "user-agent": UA } });

// 1. name -> logo path, from the page's embedded JSON (quotes are backslash-escaped there).
const html = await (await get(PAGE)).text();
const pairs = new Map();
const re = /modelCreatorName\\":\\"([^"\\]+)\\",\\"modelCreatorColor\\":\\"[^"\\]*\\",\\"modelCreatorLogo\\":\\"([^"\\]+)\\"/g;
for (const [, name, logo] of html.matchAll(re)) pairs.set(name, logo);
if (!pairs.size) throw new Error("No creator/logo pairs found: AA page layout changed");

// 2. which creators do we need?
let wanted;
if (all) {
  wanted = [...pairs.keys()];
} else {
  const raw = JSON.parse(await readFile(join(ROOT, "docs/sample-free-all.json"), "utf8"));
  const rows = Array.isArray(raw) ? raw : raw.data;
  wanted = [...new Set(rows.map((r) => r.model_creator.name))];
}

// 3. download
await mkdir(OUT, { recursive: true });
// Logos AA lacks are added by hand (see below). Keep any whose file is still on disk.
let previous = {};
try { previous = JSON.parse(await readFile(join(OUT, "index.json"), "utf8")).logos ?? {}; } catch {}
const index = {};
const missing = [];
for (const name of wanted.sort()) {
  const path = pairs.get(name);
  if (!path) { missing.push(name); continue; }
  const file = basename(path);
  const res = await get(ORIGIN + path);
  const buf = Buffer.from(await res.arrayBuffer());
  const isSvg = buf.subarray(0, 512).toString("utf8").includes("<svg");
  const magic = buf.subarray(0, 4).toString("hex");
  const isRaster = magic === "89504e47" /* png */ || magic.startsWith("ffd8ff") /* jpg */ || magic === "52494646" /* webp (RIFF) */;
  if (!res.ok || !(isSvg || isRaster)) { missing.push(name); console.warn(`skip ${name}: ${res.status} ${path}`); continue; }
  await writeFile(join(OUT, file), buf);
  index[name] = file;
  console.log(`ok   ${name.padEnd(32)} ${file}`);
}
for (const name of [...missing]) {
  const file = previous[name];
  if (file && existsSync(join(OUT, file))) { index[name] = file; missing.splice(missing.indexOf(name), 1); }
}
await writeFile(join(OUT, "index.json"), JSON.stringify({ logos: index, missing }, null, 2) + "\n");
console.log(`\n${Object.keys(index).length} logos, ${missing.length} missing: ${missing.join(", ") || "none"}`);
