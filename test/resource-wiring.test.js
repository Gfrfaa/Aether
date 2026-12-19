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
