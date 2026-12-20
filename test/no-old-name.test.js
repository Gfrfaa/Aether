"use strict";

// The app was called SkyFall until DECISIONS D23. Nothing may say so again
// except what still has to know the old name. Every allowed place is listed
// here with the reason; a new one needs a reason too.

const test = require("node:test");
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");

// Whole files: the migration code and its tests, the spoken-prefix and
// temp-folder compatibility tests, and the owner's prompts saved as pasted.
const ALLOWED_FILES = [
  /^app\/migrate\.js$/,
  /^test\/migrate\.test\.js$/,
  /^test\/claude-request\.test\.js$/,
  /^test\/level1-commands\.test\.js$/,
  /^test\/no-old-name\.test\.js$/,
  /^docs\/prompts\//,
];

// Single lines elsewhere: [file, text the line must contain].
const ALLOWED_LINES = [
  ["app/intelligence/claude-code.js", "skyfall"], // old temp-folder sweep
  ["app/main.js", "SkyFall folder"], // comment on the migration call
  ["AGENTS.md", "called SkyFall until"],
  ["README.md", "called SkyFall until"],
  ["docs/overnight/REPORT-DRAFT.md", "called SkyFall until"],
  ["ARCHITECTURE.md", "SkyFall data folder"], // migration docs
  ["PRODUCT.md", "SkyFall"], // the data folder section (migration docs)
  ["docs/INSTALL-WINDOWS.md", "SkyFall"], // moving over from the old install
  ["DECISIONS.md", "old SkyFall folder"], // D23
  ["docs/COORDINATION.md", "skyfall-continuation"], // a real branch name
  ["docs/overnight/REPORT.md", "skyfall-local-verification"], // a real branch
];

function trackedFiles() {
  return execFileSync("git", ["ls-files", "-z"], {
    cwd: root,
    encoding: "utf8",
  })
    .split("\0")
    .filter(Boolean);
}

test("the old name appears only where it is allowed", () => {
  const offenders = [];
  for (const file of trackedFiles()) {
    if (ALLOWED_FILES.some((re) => re.test(file))) continue;
    const full = path.join(root, file);
    if (!fs.existsSync(full)) continue;
    const buf = fs.readFileSync(full);
    if (buf.includes(0)) continue; // images and other binaries
    const lines = buf.toString("utf8").split("\n");
    lines.forEach((line, i) => {
      if (!/skyfall/i.test(line)) return;
      const ok = ALLOWED_LINES.some(
        ([f, text]) => f === file && line.includes(text),
      );
      if (!ok) offenders.push(`${file}:${i + 1}: ${line.slice(0, 100)}`);
    });
    if (/skyfall/i.test(file)) offenders.push(`${file}: file name`);
  }
  assert.deepEqual(offenders, []);
});
