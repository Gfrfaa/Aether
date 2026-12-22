const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

// Reduced motion turns every style change into a 0.01 ms transition, so a new
// max-height reaches layout one frame late. On Windows the smoke test measured
// the scroll before that and saw a page that never scrolled.
test("the short-display smoke waits for the height limit to apply", () => {
  const smoke = fs.readFileSync(
    path.join(__dirname, "../scripts/smoke.js"),
    "utf8",
  );
  const set = smoke.indexOf("value: 320 }); setRoom()");
  const wait = smoke.indexOf(
    'parseFloat(getComputedStyle($("settings")).maxHeight) <= 296',
    set,
  );
  const scroll = smoke.indexOf('$("settings").scrollTop = $("settings")', set);
  assert(set > 0 && scroll > set, "the short-display step moved");
  assert(wait > set && wait < scroll, "measure only after the limit applied");
});

// The gear opens the separate Settings window on Windows, so the compact-bar
// step must expect that window there and in-bar Settings elsewhere.
test("the compact-bar smoke expects the Settings window on Windows", () => {
  const smoke = fs.readFileSync(
    path.join(__dirname, "../scripts/smoke.js"),
    "utf8",
  );
  const start = smoke.indexOf("Compact bar, long reply");
  const win = smoke.lastIndexOf('process.platform === "win32"', start);
  const title = smoke.indexOf('"/settings.html"', win);
  const other = smoke.indexOf("innerWidth === 352 && page ===", win);
  assert(win > 0 && title > win && title < start, "no Windows branch");
  assert(other > title && other < start, "the in-bar path is still checked");
});

// The log of a run needs a sign-in; an annotation on the run's page doesn't.
test("the smoke's own error becomes one GitHub annotation", () => {
  const { smokeError } = require("../scripts/ci-reporter");
  const error = Error("Timeout: 5% done\r\nBar: idle" + "x".repeat(2000));
  error.stack = "Error: …\n at check (a/smoke.js:186:13)\n at b/smoke.js:806:5";
  const line = smokeError(error);
  assert.match(
    line,
    /^::error title=smoke::smoke\.js:186 smoke\.js:806 Timeout: 5%25 done%0D%0ABar: idlex+$/,
  );
  assert(line.length < 1000);
  assert.equal(smokeError("gone"), "::error title=smoke::gone");
});
