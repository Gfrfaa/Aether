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
  const set = smoke.indexOf('$("settings").style.maxHeight = "296px"');
  const wait = smoke.indexOf(
    'getComputedStyle($("settings")).maxHeight === "296px"',
    set,
  );
  const scroll = smoke.indexOf('$("settings").scrollTop = $("settings")', set);
  assert(set > 0 && scroll > set, "the short-display step moved");
  assert(wait > set && wait < scroll, "measure only after the limit applied");
});
