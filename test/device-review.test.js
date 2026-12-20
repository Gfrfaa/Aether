const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { question } = require("../app/controls/question");

const tr = (text, values = {}) =>
  text.replace(/\{([a-z]+)\}/g, (token, key) =>
    Object.hasOwn(values, key) ? String(values[key]) : token,
  );

test("a device question shows SkyFall's own words, its own buttons and never takes a voice yes", () => {
  const words = question(
    {
      step: {
        action: "device",
        title: "Keep this display setting?",
        details:
          "1920 × 1080 now. SkyFall puts back 2560 × 1600 in 15 seconds unless you keep it.",
        yes: "Keep",
        no: "Put back",
      },
    },
    tr,
    { voice: true, keys: "Ctrl + Shift + Enter", platform: "win32" },
  );
  assert.equal(words.title, "Keep this display setting?");
  assert.match(words.details, /^1920 × 1080 now\./);
  assert.equal(words.yes, "Keep");
  assert.equal(words.no, "Put back");
  assert.equal(
    words.spoken,
    false,
    "voice can't keep or allow a device change",
  );
  assert.match(words.how, /Voice can’t approve this/);
  // A network name with hidden characters is shown, not hidden.
  const named = question(
    {
      step: {
        action: "device",
        title: "Connect to the saved Wi-Fi network “Cafe\u202eX”?",
        details: "",
      },
    },
    tr,
  );
  assert.match(named.title, /\[U\+202E\]/);
  assert.equal(named.yes, "Allow");
  assert.equal(named.no, "Don’t change");
});

test("the review window waits 24 seconds, or less for a display to keep, never more", () => {
  const { reviewWait } = require("../app/controls/review-wait");
  assert.equal(reviewWait(), 24000);
  assert.equal(reviewWait(15000), 15000);
  for (const odd of [60000, 0, -1, NaN, "15000", 999])
    assert.equal(reviewWait(odd), 24000, String(odd));
  const source = fs.readFileSync(
    path.join(__dirname, "..", "app", "controls", "review.js"),
    "utf8",
  );
  assert.match(
    source,
    /setTimeout\(\(\) => finish\(false, "timeout"\), reviewWait\(wait\)\)/,
  );
});
