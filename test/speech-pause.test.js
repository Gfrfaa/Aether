const test = require("node:test");
const assert = require("node:assert/strict");
const { setImmediate: tick } = require("node:timers/promises");
const { Speech, useSpeechPause, pauseBlocksFor } = require("../app/speech");
const { setOption } = require("../app/options");

test("the pause after a sentence stays 0.9 s unless the person chose one", () => {
  assert.equal(pauseBlocksFor(undefined), 45);
  assert.equal(pauseBlocksFor(900), 45);
  assert.equal(pauseBlocksFor(600), 30);
  assert.equal(pauseBlocksFor(500), 25);
  // Anything else, from a hand-edited file too, keeps the default.
  for (const bad of [400, 1000, 610, "600", null, NaN, 1.5])
    assert.equal(pauseBlocksFor(bad), 45, String(bad));
});

test("speechPause is a checked setting", () => {
  assert.equal(setOption({}, "speechPause", 600).speechPause, 600);
  for (const bad of [400, 1000, 610, "600", null])
    assert.throws(() => setOption({}, "speechPause", bad));
});

async function waitedBlocks(pause) {
  useSpeechPause(() => pause);
  try {
    let ended = null;
    const speech = new Speech(
      () => {},
      () => (ended = quiet),
      undefined,
      16000,
    );
    // Never a whole command, and an early transcript with words.
    speech.useLocalTranscription(async () => "and then");
    const loud = Buffer.alloc(16000 / 25, 20);
    const silent = Buffer.alloc(16000 / 25, 0);
    for (let i = 0; i < 20; i++) speech.push(loud);
    let quiet = 0;
    while (ended === null && quiet < 100) {
      quiet++;
      speech.push(silent);
      await tick();
    }
    return ended;
  } finally {
    useSpeechPause(() => undefined);
  }
}

test("a chosen pause ends the request sooner, the default as before", async () => {
  assert.equal(await waitedBlocks(undefined), 45);
  assert.equal(await waitedBlocks(600), 30);
  assert.equal(await waitedBlocks(1234), 45);
});
