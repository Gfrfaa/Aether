const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { tr, replyRule } = require("../app/i18n");
const { fromFile, saveConfig } = require("../app/providers");
const { setOption } = require("../app/options");

test("tr() fills the gaps in a sentence and never reads a value as another gap", () => {
  assert.equal(tr("Start listening"), "Start listening");
  assert.equal(
    tr("Your voice and screen go to {service} until you stop.", {
      service: "Google",
    }),
    "Your voice and screen go to Google until you stop.",
  );
  assert.equal(
    tr("{service} didn’t accept your key", {
      service: "NotAllowedError {service}",
    }),
    "NotAllowedError {service} didn’t accept your key",
  );
  // A gap with no value stays as it is, and only an own value fills one.
  assert.equal(
    tr("{count} words, {constructor}", {}),
    "{count} words, {constructor}",
  );
  assert.equal(tr(undefined), undefined);
});

test("every request asks for English, and a request for other text still counts", () => {
  assert.match(replyRule, /^Reply in English/);
  assert.match(replyRule, /Honor explicit language requests/);
  assert.match(replyRule, /Preserve literal text, names and UI labels/);
});

test("a saved file that names a language loads, and only that value is dropped", () => {
  const rest = {
    provider: "claude",
    voice: false,
    speechVoice: "Heera",
    preferences: "Reply in Korean.",
    reviewMode: "never",
    asksLess: true,
    somethingNewer: { kept: true },
  };
  for (const language of ["auto", "ko", "zh-Hant", "nonsense", 7, null, {}])
    assert.deepEqual(fromFile({ ...rest, language }), rest);
  assert.deepEqual(fromFile(rest), rest);
  // The old switches for suggestions go too: they are no Yes to offers
  // (PROACT-1).
  assert.deepEqual(fromFile({ ...rest, suggestKinds: ["repeat"] }), rest);
  assert.deepEqual(fromFile({}), {});
  // main.js reads the file this way at start.
  assert.match(
    fs.readFileSync(path.join(__dirname, "../app/main.js"), "utf8"),
    /readJson\(configPath\);[\s\S]{0,120}config = waylandOnly \? \{\} : fromFile\(saved\)/,
  );
  // Neither Settings nor connecting an AI can bring it back.
  assert.throws(() => setOption({}, "language", "ko"), /couldn’t be changed/);
  const saved = saveConfig(rest, {
    provider: "chatgpt",
    model: "test",
    language: "ko",
    preferences: "Keep it short.",
  });
  assert.ok(!Object.hasOwn(saved, "language"));
  assert.equal(saved.preferences, "Keep it short.");
});
