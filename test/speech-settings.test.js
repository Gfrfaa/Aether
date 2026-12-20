const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { listModels } = require("../app/whisper");
const { build } = require("../app/setup-items");
const { translate } = require("../app/i18n");

const read = (...parts) =>
  fs.readFileSync(path.join(__dirname, "..", ...parts), "utf8");

test("the model list says which models have a pinned digest, and only those can be chosen", () => {
  assert.deepEqual(listModels(), [
    { name: "base", available: true },
    { name: "small", available: false },
    { name: "medium", available: false },
  ]);
});

test("Settings tells the page the four voice values, and nothing it could use to widen them", () => {
  const main = read("app", "main.js");
  for (const line of [
    /speechWords: config\.speechWords \?\? \[\]/,
    /speechModel: config\.speechModel \?\? "base"/,
    /speechPause: config\.speechPause \?\? 900/,
    /speechModels: listModels\(\)/,
  ])
    assert.match(main, line);
});

test("the Voice page has the new rows and pages, built from the existing builders", () => {
  const page = read("app", "settings.js");
  for (const name of ["speechwords", "speechmodel", "speechpause"]) {
    assert.match(page, new RegExp(`${name}: \\["`), name + " has a title");
    assert.match(
      page,
      new RegExp(`\\b${name}\\(\\) \\{`),
      name + " has a page",
    );
  }
  assert.match(page, /set\("readBack"/);
  assert.match(page, /set\("speechWords"/);
  assert.match(page, /set\("speechModel"/);
  assert.match(page, /set\(\s*"speechPause"/);
  // Pause: 500 to 900 in 20 ms steps, as the Setting's own check says.
  assert.match(page, /pauseMin = 500/);
  assert.match(page, /pauseMax = 900/);
  assert.match(page, /pauseStep = 20/);
  // Only the fixed list opens a page; nothing builds an address.
  assert.match(page, /"setupItems", "open", "whisperModels"/);
  assert.doesNotMatch(page, /https:\/\/huggingface/);
});

test("Word hints in the Set up page opens the word list", () => {
  const page = read("app", "settings.js");
  assert.match(page, /item\.id === "hints" \? "speechwords"/);
  assert.ok(build({ platform: "win32" }).some((r) => r.id === "hints"));
});

test("every new word is translated into Korean and both Chinese scripts", () => {
  const words = [
    "Word hints",
    "Speech model",
    "Pause before sending",
    "Read it back before sending",
    "Did Aether hear you right?",
    "Cancelled. Nothing was sent.",
    "Nothing to send. Type what you want, or cancel.",
    "That’s too long to send. Shorten it.",
    "Add a name or word",
    "Add",
    "Remove",
    "Shorter",
    "Longer",
    "Send",
    "No words yet. Whisper hears as it did before.",
    "Open the download page",
  ];
  for (const locale of ["ko", "zh-Hans", "zh-Hant"])
    for (const word of words)
      assert.notEqual(translate(locale, word), word, locale + ": " + word);
});
