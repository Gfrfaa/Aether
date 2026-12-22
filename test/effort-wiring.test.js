// The effort modes in main.js (D29, PRODUCT.md TIER-1 to TIER-4): Settings,
// typed and spoken words. Fake drivers and a fake ClaudeCode only.
const test = require("node:test");
const assert = require("node:assert/strict");
const { loadMain, desk, ended, lastEnd } = require("./fixtures/main-harness");

const start = (t, config = {}) => {
  const main = loadMain(t, { platform: "win32", driver: desk() });
  main.inside.setConfig({ provider: "claude", ...config });
  return main;
};
const said = (main) => JSON.stringify(lastEnd(main));

test("typed effort words change the mode here, and nothing goes to Claude", async (t) => {
  const main = start(t);
  assert.equal(main.inside.settings().brainTier, "standard");
  for (const [text, tier, name] of [
    ["effort quick", "fast", "Quick"],
    ["Effort smart", "strongest", "Smart"],
    ["effort normal", "standard", "Normal"],
  ]) {
    await main.command(text);
    assert.equal(main.inside.settings().brainTier, tier);
    assert.match(said(main), new RegExp(`Effort is ${name}\\.`));
  }
  await main.command("effort");
  assert.match(said(main), /Effort is Normal\./);
  assert.equal(main.claude.requests.length, 0);
  // The next request uses it, and so does the process that waits for it.
  await main.command("effort smart");
  main.inside.wakeClaude();
  await main.command("Which character should I play?");
  assert.equal(main.claude.warms.at(-1).tier, "strongest");
  assert.equal(main.claude.requests[0].options.tier, "strongest");
});

test("a change of mode ends a process that waits for the old one", async (t) => {
  const main = start(t);
  const ends = [];
  main.claude.instance.cancel = (options) => ends.push(options);
  await main.command("effort smart");
  assert.equal(ends.length, 1);
  assert.notEqual(ends[0]?.keepSpare, true);
  // Chosen already: nothing is stopped.
  await main.command("effort smart");
  assert.match(said(main), /Effort is Smart\./);
  assert.equal(ends.length, 1);
  await main.invoke("set", "brainTier", "fast");
  assert.equal(ends.length, 2);
});

test("spoken effort words work too, and no model hears them", async (t) => {
  const main = start(t);
  // The real client over a fake recording: what the speech model wrote.
  for (const [words, tier, name] of [
    ["Effort smart.", "strongest", "Smart"],
    ["Effort.", "strongest", "Smart"],
    ["effort quick", "fast", "Quick"],
  ]) {
    await main.command("Hello");
    const { live } = main.inside.now();
    const asked = main.claude.requests.length;
    const before = ended(main.sent).length;
    live.speech.transcript = async () => words;
    await live.ask(null, Buffer.alloc(10));
    assert.equal(main.inside.settings().brainTier, tier);
    // One note, and no empty reply over it.
    assert.equal(ended(main.sent).length, before + 1, words);
    assert.match(said(main), new RegExp(`Effort is ${name}\\.`));
    assert.equal(main.claude.requests.length, asked);
  }
});

test("old saved values load as a mode, and another AI is told plainly", async (t) => {
  const main = start(t, { brainTier: "auto" });
  assert.equal(main.inside.settings().brainTier, "standard");
  main.inside.setConfig({ provider: "chatgpt" });
  await main.command("effort smart");
  assert.match(said(main), /Effort is only for Claude/);
  assert.equal(main.inside.settings().brainTier, "standard");
});

test("words Claude writes, or a queued request, never change the mode", async (t) => {
  const main = loadMain(t, {
    platform: "win32",
    driver: desk(),
    request: () => ({
      answer: "effort smart",
      steps: [],
      sawScreen: false,
      brainTier: "strongest",
      tier: "strongest",
    }),
  });
  main.inside.setConfig({ provider: "claude", brainTier: "fast" });
  await main.command("Say something");
  assert.equal(main.inside.settings().brainTier, "fast");
  await main.command("Say more");
  assert.equal(main.claude.requests.at(-1).options.tier, "fast");
});
