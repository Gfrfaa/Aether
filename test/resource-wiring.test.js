// The resource policy (app/resources.js) as main.js uses it for now: the mode
// in the settings data and resource samples, and the low-resource setting,
// which skips the optional warm-ups. Fake drivers and a fake AI only.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { loadMain, desk, fakeClient } = require("./fixtures/main-harness");
const { setOption } = require("../app/options");

test("the resource mode is in the settings data and the resource samples", async (t) => {
  const main = loadMain(t, { platform: "linux", driver: desk() });
  let data = main.inside.settings();
  assert.equal(data.lowResource, false);
  assert.equal(data.resourceMode, "idle");
  assert.equal(main.inside.perfState(), "idle/idle");
  data = await main.invoke("set", "lowResource", true);
  assert.equal(data.lowResource, true);
  assert.equal(data.resourceMode, "gaming");
  main.bar.visible = false;
  assert.equal(main.inside.perfState(), "hidden/gaming");
  assert.equal(main.inside.resourceState().warmHelpers, false);
});

test("the low-resource setting is validated like other settings", () => {
  assert.equal(setOption({}, "lowResource", true).lowResource, true);
  for (const value of ["true", 1, null, {}])
    assert.throws(
      () => setOption({}, "lowResource", value),
      /couldn’t be changed/,
    );
});

test("with it on, typing doesn't start the AI early", async (t) => {
  for (const lowResource of [false, true]) {
    let made = 0;
    const Client = fakeClient(async () => "Done");
    const main = loadMain(t, {
      platform: "linux",
      driver: desk(),
      client: class extends Client {
        constructor(...args) {
          super(...args);
          made++;
        }
      },
    });
    main.inside.setConfig({ lowResource });
    main.send("warm");
    assert.equal(made, lowResource ? 0 : 1, `lowResource ${lowResource}`);
  }
});

test("with it on, opening the bar doesn't warm the keyboard helper", async (t) => {
  for (const lowResource of [false, true]) {
    const main = loadMain(t, { platform: "win32", driver: desk() });
    main.inside.setConfig({ lowResource });
    main.bar.visible = false;
    await main.inside.show({ listen: false });
    assert.equal(
      main.helpers.warms,
      lowResource ? 0 : 1,
      `lowResource ${lowResource}`,
    );
  }
});

test("with it on, Claude isn't checked at start", () => {
  const main = fs.readFileSync(path.join(__dirname, "../app/main.js"), "utf8");
  assert.match(
    main,
    /claudeWanted\(\) && resourceState\(\)\.proactiveChecks\)\s*setTimeout\(\(\) => checkClaude\(\)/,
  );
});

test("Windows checks for a full-screen game before taking focus and skips optional work", async (t) => {
  let game = true;
  const main = loadMain(t, {
    platform: "win32",
    driver: desk({ fullScreen: () => game }),
    client: fakeClient(async () => "Done"),
  });
  main.bar.visible = false;
  assert.equal(main.inside.perfState(), "hidden/gaming");
  main.bar.focus = () => {
    main.bar.focused = true;
    game = false;
  };
  main.bar.blur = () => {
    main.bar.focused = false;
  };
  await main.inside.show();
  assert.equal(main.helpers.warms, 0);
  main.send("warm");
  assert.ok(!main.inside.now().live);
  assert.equal(await main.invoke("voice", true), undefined);
  assert.equal(main.inside.now().voice, false);
  assert.equal((await main.invoke("voice", false)).capture, true);
  main.inside.stop();
  main.bar.focused = false;
  assert.equal(main.inside.settings().resourceMode, "idle");
  main.send("warm");
  assert.ok(main.inside.now().live);
});

test("A full-screen game during the startup delay blocks only the automatic Claude check", async (t) => {
  let game = false,
    checks = 0;
  const main = loadMain(t, {
    platform: "win32",
    driver: desk({ fullScreen: () => game }),
  });
  main.claude.instance.status = async () => {
    checks++;
    return { state: "ready" };
  };
  assert.equal(main.inside.resourceState().proactiveChecks, true);
  game = true;
  await main.inside.checkClaude();
  assert.equal(checks, 0);
  assert.deepEqual(await main.invoke("intelligence"), { state: "ready" });
  assert.equal(checks, 1);
  game = false;
  await main.inside.checkClaude();
  assert.equal(checks, 2);
  main.inside.setConfig({ lowResource: true });
  await main.inside.checkClaude();
  assert.equal(checks, 2);
});

test("Full-screen detection never prevents a requested Windows command", async (t) => {
  const driver = desk({ fullScreen: () => true });
  const main = loadMain(t, { platform: "win32", driver });
  const pending = main.command("scroll down");
  const active = main.inside.resourceState();
  await pending;
  assert.equal(active.mode, "active");
  assert.equal(active.warmHelpers, false);
  assert.deepEqual(driver.log.scrolls, [600]);
  assert.equal(main.inside.resourceState().mode, "gaming");
  driver.fullScreen = () => {
    throw Error("Shell unavailable");
  };
  assert.equal(main.inside.resourceState().mode, "idle");
});

test("A game starting during Windows voice preparation cancels automatic listening", async (t) => {
  let game = false;
  class Client extends fakeClient(async () => "Done") {
    async voiceReady() {
      game = true;
    }
  }
  const main = loadMain(t, {
    platform: "win32",
    driver: desk({ fullScreen: () => game }),
    client: Client,
  });
  assert.equal(await main.invoke("voice", true), undefined);
  assert.equal(main.inside.now().voice, false);
  assert.equal(main.inside.now().busy, false);
  assert.equal(main.inside.now().live, null);
});

// The low-resource setting reaches the same gate as a game, on every system:
// opening the bar doesn't start listening, and a request the person makes
// still does.
for (const platform of ["linux", "darwin", "win32"])
  test(`${platform}: the low-resource setting keeps automatic listening off`, async (t) => {
    class Client extends fakeClient(async () => "Done") {
      async voiceReady() {}
    }
    for (const lowResource of [true, false]) {
      const main = loadMain(t, { platform, driver: desk(), client: Client });
      main.inside.setConfig({ lowResource });
      const session = await main.invoke("voice", true);
      if (lowResource) {
        assert.equal(session, undefined);
        assert.equal(main.inside.now().voice, false);
        // Asked for by the person, it listens.
        assert.ok(await main.invoke("voice", false));
        assert.equal(main.inside.now().voice, true);
      } else {
        assert.ok(session, `${platform} listens when the bar opens`);
        assert.equal(main.inside.now().voice, true);
      }
    }
  });
