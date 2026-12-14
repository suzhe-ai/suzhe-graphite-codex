#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const srcDir = path.join(root, "src");
const outDir = path.join(root, "theme");
const checkOnly = process.argv.includes("--check");

const manifest = JSON.parse(fs.readFileSync(path.join(srcDir, "manifest.json"), "utf8"));

const assemble = (list) => {
  const parts = [];
  for (const rel of list) {
    const full = path.join(srcDir, rel);
    const raw = fs.readFileSync(full, "utf8").replace(/\r\n/g, "\n");
    parts.push(raw.endsWith("\n") ? raw : raw + "\n");
  }
  return parts.join("\n");
};

const cssOut = assemble(manifest.css);
const jsOut = assemble(manifest.js);

const cssTarget = path.join(outDir, "custom.css");
const jsTarget = path.join(outDir, "custom.js");

if (checkOnly) {
  const curCss = fs.existsSync(cssTarget) ? fs.readFileSync(cssTarget, "utf8") : "";
  const curJs = fs.existsSync(jsTarget) ? fs.readFileSync(jsTarget, "utf8") : "";
  if (curCss !== cssOut || curJs !== jsOut) {
    console.error("[build:check] theme/ is out of sync with src/. Run `node scripts/build.mjs`.");
    process.exit(1);
  }
  console.log("[build:check] OK — theme/custom.css and theme/custom.js match src/.");
  process.exit(0);
}

fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(cssTarget, cssOut, "utf8");
fs.writeFileSync(jsTarget, jsOut, "utf8");
console.log(
  `[build] Built theme/custom.css (${Buffer.byteLength(cssOut, "utf8")} bytes) & theme/custom.js (${Buffer.byteLength(jsOut, "utf8")} bytes).`
);
