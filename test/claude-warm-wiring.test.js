// D18 in main.js: which events wake a spare Claude process, and which end
// it. Fake drivers and a fake ClaudeCode only.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { loadMain, desk } = require("./fixtures/main-harness");

const source = fs.readFileSync(path.join(__dirname, "../app/main.js"), "utf8");

test("opening the pill wakes a spare only with Claude chosen and outside gaming", async (t) => {
  const cases = [
    [{ provider: "claude" }, 1],
    [{ provider: "claude", lowResource: true }, 0],
    [{ provider: "claude", warmMinutes: 0 }, 0],
    [{ provider: "claude", claudeDisconnected: true }, 0],
    [{ provider: "chatgpt" }, 0],
  ];
  for (const [config, warms] of cases) {
    const main = loadMain(t, { platform: "win32", driver: desk() });
    main.inside.setConfig(config);
    main.bar.visible = false;
    await main.inside.show({ listen: false });
    assert.equal(main.claude.warms.length, warms, JSON.stringify(config));
  }
});

test("the wait is the owner's warmMinutes, 5 when unset; the first tier follows brainTier", async (t) => {
  const main = loadMain(t, { platform: "win32", driver: desk() });
  main.inside.setConfig({ provider: "claude" });
  main.inside.wakeClaude();
  assert.equal(main.claude.warms[0].warmMs, 5 * 60 * 1000);
  assert.equal(main.claude.warms[0].tier, "standard");
  main.inside.setConfig({ warmMinutes: 2, brainTier: "fast" });
  main.inside.wakeClaude();
  assert.equal(main.claude.warms[1].warmMs, 2 * 60 * 1000);
  assert.equal(main.claude.warms[1].tier, "fast");
});

test("a full-screen game in front ends the spare instead of starting one", async (t) => {
  const main = loadMain(t, {
    platform: "win32",
    driver: desk({ fullScreen: () => true }),
  });
  main.inside.setConfig({ provider: "claude" });
  main.inside.wakeClaude();
  assert.equal(main.claude.warms.length, 0);
  assert.equal(main.claude.drops.length, 1);
});

test("lowResource and warmMinutes 0 end the spare at once", async (t) => {
  const main = loadMain(t, { platform: "win32", driver: desk() });
  await main.invoke("set", "lowResource", true);
  assert.equal(main.claude.drops.length, 1);
  await main.invoke("set", "warmMinutes", 0);
  assert.equal(main.claude.drops.length, 2);
  await main.invoke("set", "warmMinutes", 3);
  assert.equal(main.claude.drops.length, 2);
});

test("the emergency stop ends the spare through cancel()", async (t) => {
  const main = loadMain(t, { platform: "win32", driver: desk() });
  const before = main.claude.cancels;
  main.hooks.emergencyStop();
  assert.ok(main.claude.cancels > before);
});

test("speech starting, a crash and an exit are wired to the spare", () => {
  assert.match(
    source,
    /if \(text === "Listening…"\) \{\s*handBack\(\);\s*\/\/[^\n]*\n\s*wakeClaude\(\);/,
  );
  assert.match(
    source,
    /uncaughtExceptionMonitor", \(\) => \{\s*quietly\(\(\) => inputLease\.revoke\("crash"\)\);\s*quietly\(\(\) => claude\.dropSpare\(\)\);/,
  );
  assert.match(
    source,
    /process\.on\("exit", \(\) => \{\s*quietly\(\(\) => inputLease\.revoke\("exit"\)\);\s*quietly\(\(\) => claude\.dropSpare\(\)\);/,
  );
  // Quit: owned under its own kind, ended with every other helper.
  assert.match(
    source,
    /resources\.own\("claude-spare", \(\) => claude\.dropSpare\(\)\)/,
  );
  // Gaming mode, which holds lowResource, ends it too.
  assert.match(
    source,
    /if \(modeHolds\(\)\.lowResource\) claude\.dropSpare\(\);/,
  );
});
