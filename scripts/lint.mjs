#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, "..");
const errors = [];
const fail = (msg) => errors.push(msg);
const readUtf8 = (rel) => fs.readFileSync(path.join(repoRoot, rel), "utf8");

for (const rel of ["package.json", "src/manifest.json", "theme/config.recommended.json"]) {
  try {
    JSON.parse(readUtf8(rel));
  } catch (err) {
    fail(`${rel}: invalid JSON (${err.message})`);
  }
}

try {
  execFileSync(process.execPath, [path.join(here, "build.mjs"), "--check"], { stdio: "pipe", encoding: "utf8" });
} catch (err) {
  fail(`build --check failed: ${(err.stderr || err.stdout || err.message).trim()}`);
}

const jsTargets = [
  "theme/custom.js",
  "scripts/build.mjs",
  "scripts/lint.mjs",
  "scripts/daemon.mjs",
  "scripts/install.mjs",
  "scripts/uninstall.mjs",
  "scripts/launch-codex.mjs",
  "scripts/update.mjs",
  "tools/perf/bench.mjs"
];
const testDir = path.join(repoRoot, "tests");
if (fs.existsSync(testDir)) {
  for (const name of fs.readdirSync(testDir)) {
    if (name.endsWith(".mjs")) jsTargets.push(`tests/${name}`);
  }
}
for (const rel of jsTargets) {
  try {
    execFileSync(process.execPath, ["--check", path.join(repoRoot, rel)], { stdio: "pipe" });
  } catch (err) {
    fail(`${rel}: JS syntax error (${(err.stderr || err.message).toString().trim()})`);
  }
}

const css = readUtf8("theme/custom.css");
const js = readUtf8("theme/custom.js");

const hasCount = (css.match(/:has\s*\(/g) || []).length;
const blurCount = (css.match(/backdrop-filter\s*:[^;]*blur\s*\(/gi) || []).length;
const halfPxFontCount = (css.match(/font-size\s*:\s*\d+\.5px\b/gi) || []).length;
const fw450Count = (css.match(/font-weight\s*:\s*450\b/gi) || []).length;
const cssCommentCount = (css.match(/\/\*|\*\//g) || []).length;
const badStepsCount = (css.match(/\bsteps\(\s*\d+\s*,\s*end\s*\)/gi) || []).length;

if (hasCount > 0) fail(`theme/custom.css: found ${hasCount} forbidden :has() selector(s)`);
if (blurCount > 0) fail(`theme/custom.css: found ${blurCount} forbidden backdrop-filter: blur()`);
if (halfPxFontCount > 0) fail(`theme/custom.css: found ${halfPxFontCount} forbidden .5px font-size(s)`);
if (fw450Count > 0) fail(`theme/custom.css: found ${fw450Count} forbidden font-weight: 450`);
if (cssCommentCount > 0) fail(`theme/custom.css: found ${cssCommentCount} forbidden CSS comment token(s)`);
if (badStepsCount > 0) fail(`theme/custom.css: sprite animation must use steps(N, jump-none) instead of end`);

let braceDepth = 0;
let minBraceDepth = 0;
for (let i = 0; i < css.length; i++) {
  if (css[i] === "{") braceDepth++;
  else if (css[i] === "}") {
    braceDepth--;
    if (braceDepth < minBraceDepth) minBraceDepth = braceDepth;
  }
}
if (braceDepth !== 0 || minBraceDepth < 0) {
  fail(`theme/custom.css: unbalanced braces (depth=${braceDepth}, min=${minBraceDepth})`);
}

const hasJsCommentOutsideStrings = (source) => {
  const s = source.replace(/"data:image\/webp;base64,[^"]+"/g, '""');
  let i = 0;
  let quote = "";
  let inRegex = false;
  let inCharClass = false;
  let prevSig = "";
  const regexAllowedAfter = new Set(["", "(", "[", "{", ",", ";", "=", ":", "!", "?", "&", "|", "^", "~", "+", "-", "*", "%", "<", ">", "\n"]);
  while (i < s.length) {
    const ch = s[i];
    const next = s[i + 1] || "";
    if (quote) {
      if (ch === "\\") {
        i += 2;
        continue;
      }
      if (ch === quote) quote = "";
      i++;
      continue;
    }
    if (inRegex) {
      if (ch === "\\") {
        i += 2;
        continue;
      }
      if (ch === "[") inCharClass = true;
      else if (ch === "]") inCharClass = false;
      else if (ch === "/" && !inCharClass) inRegex = false;
      else if (ch === "\n") {
        inRegex = false;
        inCharClass = false;
      }
      i++;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") {
      quote = ch;
      prevSig = ch;
      i++;
      continue;
    }
    if (ch === "/" && next === "*") {
      return `block comment (/*) near offset ${i}`;
    }
    if (ch === "/" && next === "/") {
      const lineNo = s.slice(0, i).split("\n").length;
      return `line comment (//) at line ${lineNo}`;
    }
    if (ch === "/" && regexAllowedAfter.has(prevSig)) {
      inRegex = true;
      inCharClass = false;
      i++;
      continue;
    }
    if (!/[ \t\r]/.test(ch)) prevSig = ch;
    i++;
  }
  return "";
};

const jsCommentHit = hasJsCommentOutsideStrings(js);
if (jsCommentHit) fail(`theme/custom.js: forbidden JS ${jsCommentHit}`);

const moCount = (js.match(/\bnew\s+MutationObserver\s*\(/g) || []).length;
const ivCount = (js.match(/\bsetInterval\s*\(/g) || []).length;
if (moCount > 1) fail(`theme/custom.js: found ${moCount} MutationObservers (max 1)`);
if (ivCount > 1) fail(`theme/custom.js: found ${ivCount} setIntervals (max 1)`);

try {
  new vm.Script(js, { filename: "theme/custom.js" });
} catch (err) {
  fail(`theme/custom.js: syntax error (${err.message})`);
}

const manifest = JSON.parse(readUtf8("src/manifest.json"));
for (const sub of ["css", "js"]) {
  const diskFiles = fs.readdirSync(path.join(repoRoot, "src", sub)).sort();
  const listed = manifest[sub].map((p) => p.replace(`${sub}/`, "")).sort();
  for (const f of diskFiles) {
    if (!listed.includes(f)) fail(`src/${sub}/${f}: orphan module not referenced in src/manifest.json`);
  }
}

const extractConstObj = (src, varName) => {
  const marker = `const ${varName} = {`;
  const start = src.indexOf(marker);
  if (start < 0) return null;
  let i = src.indexOf("{", start);
  let depth = 0;
  let quote = null;
  for (; i < src.length; i++) {
    const ch = src[i];
    if (quote) {
      if (ch === "\\") {
        i++;
        continue;
      }
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") {
      quote = ch;
      continue;
    }
    if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (depth === 0) {
        const body = src.slice(src.indexOf("{", start), i + 1);
        return vm.runInNewContext(`(${body})`, Object.create(null), { timeout: 200 });
      }
    }
  }
  return null;
};

const expectedLocales = ["en", "zh-CN", "zh-TW", "ja", "ko"];
const verifyDictParity = (rel, varName) => {
  const obj = extractConstObj(readUtf8(rel), varName);
  if (!obj) {
    fail(`${rel}: failed to extract ${varName} for L10n parity check`);
    return 0;
  }
  const baseKeys = Object.keys(obj.en || {}).sort();
  for (const loc of expectedLocales) {
    if (!obj[loc]) {
      fail(`${rel}: ${varName} missing locale "${loc}"`);
      continue;
    }
    if (typeof obj[loc] === "string") {
      if (!obj[loc].trim()) fail(`${rel}: ${varName}.${loc} must be non-empty`);
      continue;
    }
    const curKeys = Object.keys(obj[loc]).sort();
    const missing = baseKeys.filter((k) => !curKeys.includes(k));
    const extra = curKeys.filter((k) => !baseKeys.includes(k));
    if (missing.length) fail(`${rel}: ${varName}.${loc} missing keys: ${missing.join(", ")}`);
    if (extra.length) fail(`${rel}: ${varName}.${loc} extra keys: ${extra.join(", ")}`);
    for (const k of curKeys) {
      if (typeof obj[loc][k] !== "string" || !obj[loc][k].trim()) {
        fail(`${rel}: ${varName}.${loc}.${k} must be a non-empty string`);
      } else if (loc !== "en" && typeof obj.en[k] === "string") {
        const enPh = [...obj.en[k].matchAll(/\{[a-zA-Z0-9_]+\}/g)].map((m) => m[0]).sort().join(",");
        const curPh = [...obj[loc][k].matchAll(/\{[a-zA-Z0-9_]+\}/g)].map((m) => m[0]).sort().join(",");
        if (enPh !== curPh) {
          fail(`${rel}: ${varName}.${loc}.${k} placeholder mismatch (en="${enPh}", ${loc}="${curPh}")`);
        }
      }
    }
  }
  return baseKeys.length;
};

const dictKeysPerLocale = verifyDictParity("src/js/20-composer-and-paste.js", "PASTE_I18N");
verifyDictParity("src/js/30-messages-and-motion.js", "I18N");
verifyDictParity("src/js/45-status-sprites-engine.js", "WORKING_LABELS");
verifyDictParity("src/js/50-new-divider.js", "LABEL");

const binaryExt = /\.(png|jpe?g|webp|gif|ico|woff2?|ttf|otf|zip|gz)$/i;
const privacyRules = [
  ["user-home-win", /C:[\\/]Users[\\/][A-Za-z0-9._-]+/i],
  ["user-home-mac", /\/Users\/[A-Za-z0-9._-]+\//],
  ["token", /\b(ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|gho_[A-Za-z0-9]{20,}|sk-[A-Za-z0-9]{20,}|xox[baprs]-[A-Za-z0-9-]{10,}|AKIA[0-9A-Z]{16})\b/],
  ["private-key", /-----BEGIN (?:RSA |OPENSSH |EC |DSA )?PRIVATE KEY-----/],
  ["personal-email", /[A-Za-z0-9._%+-]+@(?!example\.com|suzhe\.ai)[A-Za-z0-9.-]+\.[A-Za-z]{2,}/]
];

const mdFiles = [];
const walk = (dir) => {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ent.name === ".git" || ent.name === "node_modules") continue;
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) {
      walk(full);
      continue;
    }
    if (binaryExt.test(ent.name)) continue;
    const rel = path.relative(repoRoot, full).replace(/\\/g, "/");
    if (ent.name.endsWith(".md")) mdFiles.push(rel);
    const raw = fs.readFileSync(full, "utf8");
    if (ent.name.endsWith(".bat")) {
      if (!raw.includes("\r\n")) fail(`${rel}: .bat file must use CRLF line endings`);
    } else if (raw.includes("\r")) {
      fail(`${rel}: contains CRLF line endings (expected LF per .gitattributes)`);
    }
    if (rel !== "scripts/lint.mjs") {
      for (const [label, re] of privacyRules) {
        if (re.test(raw)) fail(`${rel}: privacy pattern matched (${label})`);
      }
    }
  }
};
walk(repoRoot);

for (const mdRel of mdFiles) {
  const full = path.join(repoRoot, mdRel);
  const txt = fs.readFileSync(full, "utf8");
  const baseDir = path.dirname(full);
  const refs = [
    ...[...txt.matchAll(/\]\(([^)#\s]+)(?:#[^)]*)?\)/g)].map((m) => m[1].trim()),
    ...[...txt.matchAll(/(?:src|href)="([^"#]+)(?:#[^"]*)?"/g)].map((m) => m[1].trim())
  ];
  for (const ref of refs) {
    if (!ref || /^(https?:|mailto:|data:)/i.test(ref)) continue;
    const resolved = path.resolve(baseDir, ref);
    if (!fs.existsSync(resolved)) fail(`${mdRel}: broken relative link "${ref}"`);
  }
}

console.log(
  JSON.stringify(
    {
      cssModules: manifest.css.length,
      jsModules: manifest.js.length,
      cssLines: css.split("\n").length,
      cssBytes: Buffer.byteLength(css, "utf8"),
      jsLines: js.split("\n").length,
      jsBytes: Buffer.byteLength(js, "utf8"),
      l10n: { locales: expectedLocales, dictKeysPerLocale },
      invariants: {
        hasSelectors: hasCount,
        activeBackdropBlur: blurCount,
        halfPxFontSize: halfPxFontCount,
        fontWeight450: fw450Count,
        cssComments: cssCommentCount,
        jsComments: jsCommentHit ? 1 : 0,
        braceDepth,
        mutationObservers: moCount,
        setIntervals: ivCount
      }
    },
    null,
    2
  )
);

if (errors.length > 0) {
  console.error(`\n[lint] FAIL (${errors.length}):`);
  for (const e of errors) console.error("  - " + e);
  process.exit(1);
}
console.log("\n[lint] All checks passed.");
