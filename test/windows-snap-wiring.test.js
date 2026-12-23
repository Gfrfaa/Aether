// The Windows bar setup in main.js: it hands the bar, the screen and the
// layout to snapOnRelease once, after the bar is first placed, and only on
// Windows. main.js is loaded with fake Electron; nothing real is moved.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { loadMain } = require("./fixtures/main-harness");
const { BarBounds } = require("../app/bar-bounds");

// Records each snapOnRelease call and the bar's bounds at that moment.
function recordSnaps(t) {
  const id = require.resolve("../app/windows-snap");
  const original = require.cache[id];
  const calls = [];
  require.cache[id] = {
    loaded: true,
    exports: {
      snapOnRelease: (bar, screen, layout) =>
        calls.push({ bar, screen, layout, placed: layout.last }),
    },
  };
  t.after(() => {
    if (original) require.cache[id] = original;
    else delete require.cache[id];
  });
  return calls;
}

function place(t, platform) {
  const calls = recordSnaps(t);
  const main = loadMain(t, { platform });
  const writes = [];
  main.bar.setBounds = (bounds) => writes.push(bounds);
  main.inside.placeBar();
  return { calls, main, writes };
}

test("Windows hands the placed bar to snapOnRelease once", (t) => {
  const { calls, main, writes } = place(t, "win32");
  assert.equal(calls.length, 1);
  const [call] = calls;
  assert.equal(call.bar, main.bar);
  assert.ok(call.layout instanceof BarBounds);
  assert.equal(call.layout, main.inside.layout);
  // Electron's screen, which the harness has replaced for this test.
  assert.equal(call.screen, require("electron").screen);
  // Initial placement comes first: top center of the primary work area.
  assert.deepEqual(writes, [{ x: 380, y: 7, width: 240, height: 42 }]);
  assert.deepEqual(call.placed, writes[0]);
});

for (const platform of ["linux", "darwin"])
  test(`${platform} places the bar without Windows snapping`, (t) => {
    const { calls, writes } = place(t, platform);
    assert.equal(calls.length, 0);
    assert.deepEqual(writes, [{ x: 380, y: 7, width: 240, height: 42 }]);
  });

test("main.js places the bar once at startup", () => {
  const source = fs.readFileSync(require.resolve("../app/main"), "utf8");
  // Its definition and the one call in the startup block.
  assert.equal(source.match(/\bplaceBar\(\)/g).length, 2);
  assert.equal(source.match(/\bsnapOnRelease\(/g).length, 1);
});
