// Run with node scripts/start.js scripts/check-windows-snap.js. This exercises
// Electron's actual DIP conversions on each connected display. No renderer,
// screen capture or pointer input. Only the Windows drag events are synthetic.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { app, BrowserWindow, screen } = require("electron");
const { BarBounds, compact } = require("../app/bar-bounds");
const { snapOnRelease } = require("../app/windows-snap");

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "skyfall-placement-"));
app.setPath("userData", dir);
app.on("quit", () => {
  try {
    fs.rmSync(dir, { recursive: true, force: true });
  } catch {
    // Windows can still have Chromium files open as the process exits.
  }
});

function check(display, bar, layout) {
  const area = display.workArea;
  const right = area.x + area.width;
  const bottom = area.y + area.height;
  function expect(expected) {
    const actual = bar.getBounds();
    assert.equal(screen.getDisplayMatching(actual).id, display.id);
    for (const key of ["x", "y", "width", "height"]) {
      // A rounded-out rectangle can gain a DIP at either edge.
      const tolerance = key === "x" || key === "y" ? 1 : 2;
      assert.ok(
        Math.abs(actual[key] - expected[key]) <= tolerance,
        `${key} expected ${expected[key]}, got ${actual[key]}`,
      );
    }
  }
  function drop(x, y) {
    const near = { ...compact, x, y };
    bar.setBounds(near);
    expect(near);
    bar.emit("will-move", {}, near);
    bar.emit("moved");
  }
  function resize(size) {
    bar.setBounds(layout.fit(screen, bar.getBounds(), size));
  }

  drop(area.x + 2, area.y + 2);
  expect({ ...compact, x: area.x + 7, y: area.y + 7 });
  drop(right - compact.width - 2, bottom - compact.height - 2);
  const corner = {
    ...compact,
    x: right - compact.width - 7,
    y: bottom - compact.height - 7,
  };
  expect(corner);
  const sheet = {
    width: Math.min(352, area.width - 14),
    height: Math.min(408, area.height - 24),
  };
  for (let i = 0; i < 100; i++) {
    resize(sheet);
    expect({
      ...sheet,
      x: right - sheet.width - 7,
      y: bottom - sheet.height - 7,
    });
    resize(compact);
    expect(corner);
  }
  const center = area.x + Math.round((area.width - compact.width) / 2);
  drop(center + 10, area.y + 2);
  expect({ ...compact, x: center, y: area.y + 7 });
}

app
  .whenReady()
  .then(() => {
    const layout = new BarBounds();
    const initial = layout.place(screen.getPrimaryDisplay().workArea, null);
    const bar = new BrowserWindow({
      ...initial,
      show: false,
      frame: false,
      transparent: true,
      resizable: false,
      skipTaskbar: true,
      webPreferences: { sandbox: true, contextIsolation: true },
    });
    snapOnRelease(bar, screen, layout);
    for (const [index, display] of screen.getAllDisplays().entries()) {
      console.log(
        `Checking display ${index + 1} at ${display.scaleFactor * 100}%`,
      );
      check(display, bar, layout);
    }
    bar.destroy();
    console.log("Pill placement passed with simulated drag releases.");
    app.quit();
  })
  .catch((error) => {
    console.error(error);
    app.exit(1);
  });
