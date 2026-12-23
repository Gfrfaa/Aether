// D18 in main.js: which events wake a spare Claude process, and which end
// it. Fake drivers and a fake ClaudeCode only.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { loadMain, desk, until } = require("./fixtures/main-harness");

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

test("the wait is the owner's warmMinutes, 5 when unset; the mode follows brainTier", async (t) => {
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

// request() takes a spare only when its model matches exactly, so one
// started for another tier is a process nobody uses.
test("the spare from opening the pill is the mode the first request asks for", async (t) => {
  const cases = [
    [{ provider: "claude" }, false, "standard"],
    [{ provider: "claude", brainTier: "auto" }, false, "standard"],
    [{ provider: "claude", brainTier: "fast" }, true, "fast"],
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

// Every claude.cancel() main.js and the client make, in order: true for one
// that keeps the waiting spare, false for one that ends it too.
function keeps(main) {
  const list = [];
  main.claude.instance.cancel = (options) =>
    list.push(options?.keepSpare === true);
  return list;
}

test("a follow-up request keeps the spare; Stop, the emergency stop, hiding the bar and Disconnect end it", async (t) => {
  for (const [name, end] of Object.entries({
    stop: (main) => main.send("stop"),
    typedStop: (main) => main.command("stop"),
    emergency: (main) => main.hooks.emergencyStop(),
    hide: (main) => main.send("hide"),
    disconnect: (main) => main.invoke("disconnectClaude"),
  })) {
    const pending = Promise.withResolvers();
    const main = loadMain(t, {
      platform: "win32",
      driver: desk(),
      request: (input, options, count) =>
        count === 1
          ? { answer: "A page.", steps: [], sawScreen: false }
          : pending.promise,
    });
    main.inside.setConfig({ provider: "claude" });
    const kept = keeps(main);
    await main.command("Describe what is on my screen");
    const asked = main.command("Describe it in one word");
    await until(() => main.claude.requests.length === 2);
    assert.deepEqual(kept.slice(), [true], name + ": the follow-up kept it");
    assert.equal(main.claude.drops.length, 0, name);
    await end(main);
    assert.ok(kept.slice(1).includes(false), name + ": ended");
    pending.resolve({ answer: "Late", steps: [], sawScreen: false });
    await asked;
  }
  // The harness never registers Escape: its handler is the person's Stop,
  // the first press and the second.
  assert.match(
    source,
    /register\("Escape", \(\) => \{[^}]*personStop\(\);[^}]*\} else \{\s*personStop\(\);/,
  );
});

// On Windows typing while an AI thinks ends nothing (D32, test/keep-going.test.js).
test("taking over while Claude thinks ends the spare too", async (t) => {
  let typing = false;
  const pending = Promise.withResolvers();
  const main = loadMain(t, {
    platform: "darwin",
    driver: desk({ typing: () => typing }),
    request: () => pending.promise,
  });
  main.inside.setConfig({ provider: "claude" });
  const kept = keeps(main);
  const asked = main.command("Describe what is on my screen");
  await until(() => main.claude.requests.length === 1);
  typing = true;
  await until(() => kept.length > 0);
  assert.deepEqual(kept, [false]);
  pending.resolve({ answer: "Late", steps: [], sawScreen: false });
  await asked;
});

test("taking over while Aether looks for something to point at ends the spare and the request", async (t) => {
  let typing = false;
  const looking = Promise.withResolvers();
  const main = loadMain(t, {
    platform: "darwin",
    driver: desk({ typing: () => typing }),
    access: {
      run: () => looking.promise,
      warm() {},
      close() {},
      dispose() {},
    },
  });
  main.inside.setConfig({ provider: "claude" });
  const kept = keeps(main);
  const said = (text) => JSON.stringify(main.sent).includes(text);
  // Pointing works before any Claude client exists.
  const asked = main.command("Point to the Save button");
  await until(() => said("Looking at your screen"));
  assert.deepEqual(kept, []);
  typing = true;
  await until(() => said("You took over"));
  assert.deepEqual(kept, [false]);
  // What it was looking for arrives late: nothing goes to Claude.
  looking.resolve(null);
  await asked;
  assert.equal(main.claude.requests.length, 0);
});

test("speech starting, a crash and an exit are wired to the spare", () => {
  assert.match(
    source,
    /if \(text === "Listening…"\) \{\s*handBack\(\);\s*\/\/[^\n]*\n\s*wakeClaude\(\);/,
  );
  assert.match(
    source,
    /const dropSpares = \(\) =>\s*quietly\(\(\) => everyClaude\(\(each\) => each\.dropSpare\(\)\)\);\s*process\.on\("uncaughtExceptionMonitor", dropSpares\);/,
  );
  assert.match(source, /process\.on\("exit", dropSpares\);/);
  // Quit: owned under its own kind, ended with every other helper.
  assert.match(
    source,
    /resources\.own\("claude-spare", \(\) => everyClaude\(\(each\) => each\.dropSpare\(\)\)\)/,
  );
  // Gaming mode, which holds lowResource, ends it too.
  assert.match(
    source,
    /if \(modeHolds\(\)\.lowResource\) everyClaude\(\(each\) => each\.dropSpare\(\)\);/,
  );
});
