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

test("opening the pill refreshes the app list, but not over a full-screen game", async (t) => {
  for (const [fullScreen, reads] of [
    [false, 1],
    [true, 0],
  ]) {
    const main = loadMain(t, {
      platform: "win32",
      driver: { ...desk(), fullScreen: () => fullScreen },
    });
    main.bar.visible = false;
    await main.inside.show({ listen: false });
    assert.equal(main.menuReads.length, reads, "full screen " + fullScreen);
  }
});

test("the wait is the owner's warmMinutes, 5 when unset; the first tier follows brainTier", async (t) => {
  const main = loadMain(t, { platform: "win32", driver: desk() });
  main.inside.setConfig({ provider: "claude" });
  main.inside.wakeClaude();
  assert.equal(main.claude.warms[0].warmMs, 5 * 60 * 1000);
  assert.equal(main.claude.warms[0].tier, "fast");
  main.inside.setConfig({ warmMinutes: 2, brainTier: "fast" });
  main.inside.wakeClaude();
  assert.equal(main.claude.warms[1].warmMs, 2 * 60 * 1000);
  assert.equal(main.claude.warms[1].tier, "fast");
});

// request() takes a spare only when its model matches exactly, so one
// started for another tier is a process nobody uses.
test("the spare from opening the pill is the tier a short first request asks for", async (t) => {
  const cases = [
    [{ provider: "claude" }, false, "fast"],
    [{ provider: "claude" }, true, "standard"],
    [{ provider: "claude", brainTier: "strongest" }, false, "strongest"],
  ];
  for (const [config, sees, tier] of cases) {
    const main = loadMain(t, { platform: "win32", driver: desk() });
    main.inside.setConfig(config);
    main.claude.instance.imageVerified = sees;
    main.inside.wakeClaude();
    await main.command("Describe what is on my screen");
    assert.equal(main.claude.requests[0].options.tier, tier);
    assert.equal(main.claude.warms[0].tier, tier);
  }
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
    /process\.on\("uncaughtExceptionMonitor", \(\) =>\s*quietly\(\(\) => claude\.dropSpare\(\)\),?\s*\);/,
  );
  assert.match(
    source,
    /process\.on\("exit", \(\) => quietly\(\(\) => claude\.dropSpare\(\)\)\);/,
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
