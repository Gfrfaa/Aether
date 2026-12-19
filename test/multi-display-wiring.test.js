// The multiDisplay setting as main.js runs it: the display a model's task
// works on, and that turning the setting on changes no number while that
// display is the primary one. main.js is loaded with fake Electron, a fake
// `screen` holding made-up displays, fake drivers and a fake AI, pretending
// to be Linux, Windows and macOS in turn. Nothing real is captured or clicked.
const test = require("node:test");
const assert = require("node:assert/strict");
const {
  loadMain,
  on,
  lastEnd,
  until,
  untilEnded,
  desk,
  fakeClient,
} = require("./fixtures/main-harness");
const displays = require("../app/displays");
const frames = require("../app/frames");
const { setOption } = require("../app/options");

const platforms = ["linux", "win32", "darwin"];
const scales = [1, 1.25, 1.5, 1.75, 2];

// A display as Electron describes it, sized from its physical pixels.
function display(id, x, y, width, height, scaleFactor = 1) {
  const bounds = {
    x,
    y,
    width: Math.round(width / scaleFactor),
    height: Math.round(height / scaleFactor),
  };
  return {
    id,
    bounds,
    workArea: { ...bounds },
    size: { width: bounds.width, height: bounds.height },
    scaleFactor,
    rotation: 0,
  };
}
// A fake `screen` with these displays, the first one primary. Physical rects
// are DIP times the display's scale factor, as `dipToScreenRect` would give
// them on a single display. `cursor` is where the pointer is, in DIP.
function screenOf(list, { cursor = { x: 10, y: 10 }, nearest } = {}) {
  const fake = {
    list,
    cursor,
    getPrimaryDisplay: () => fake.list[0],
    getAllDisplays: () => fake.list,
    getCursorScreenPoint: () => ({ ...fake.cursor }),
    getDisplayNearestPoint: (point) =>
      nearest
        ? nearest(point)
        : (displays.displayAt(fake.list, point) ?? fake.list[0]),
    dipToScreenRect(_, rect) {
      const d =
        displays.displayAt(fake.list, rect) ??
        fake.list.find((item) => item.bounds.x === rect.x) ??
        fake.list[0];
      const s = d.scaleFactor;
      return {
        x: Math.round(rect.x * s),
        y: Math.round(rect.y * s),
        width: Math.round(rect.width * s),
        height: Math.round(rect.height * s),
      };
    },
  };
  return fake;
}

// A desktop whose pointer goes where it is moved, so on Linux, where SkyFall
// moves the only pointer there is, nobody seems to take over.
const follows = (screen, extra = {}) =>
  desk({
    move: async (point) => {
      screen.cursor = { ...point };
    },
    ...extra,
  });

// main.js's arithmetic before multiDisplay, copied word for word: grid to a
// DIP point, and the pointer to the grid.
function oldPoint(bounds, s) {
  return {
    x:
      bounds.x +
      Math.min(bounds.width - 1, Math.round((s.x * bounds.width) / 1000)),
    y:
      bounds.y +
      Math.min(bounds.height - 1, Math.round((s.y * bounds.height) / 1000)),
  };
}
function oldGrid(bounds, last) {
  const x = ((last.x - bounds.x) * 1000) / bounds.width,
    y = ((last.y - bounds.y) * 1000) / bounds.height;
  if (!(x >= 0 && y >= 0 && x < 1000 && y < 1000))
    throw Error("Pointer outside the primary display.");
  return { x, y };
}
// The old guard bounds, for each platform.
function oldGuardBounds(platform, screen) {
  const display = screen.getPrimaryDisplay();
  if (platform === "darwin") return display.bounds;
  if (platform === "linux" && display.scaleFactor !== 1) return null;
  return platform === "linux"
    ? display.bounds
    : screen.dipToScreenRect(null, display.bounds);
}

// Grid points: a coarse grid, both edges and points between whole units.
const gridPoints = [];
for (let x = 0; x <= 1000; x += 37)
  for (let y = 0; y <= 1000; y += 41) gridPoints.push({ x, y });
for (const v of [0, 0.4, 0.5, 0.6, 1, 499.5, 500, 998.9, 999.5, 1000])
  gridPoints.push({ x: v, y: 1000 - v }, { x: v, y: v });

// A primary display with a neighbour on each side, at this scale.
const arrangementAt = (scale) => [
  display(1, 0, 0, 1920, 1080, scale),
  display(2, -1280, 0, 1280, 1024, 1),
  display(3, Math.round(1920 / scale), -200, 2560, 1440, 2),
];

test("off, and on with the primary display as the target, the grid maths is the old maths", async (t) => {
  for (const scale of scales) {
    const list = arrangementAt(scale);
    const main = loadMain(t, {
      platform: "linux",
      driver: desk(),
      screen: screenOf(list),
    });
    const { gridPoint, pointerGrid } = main.inside;
    const area = displays.frame(list[0]);
    const bounds = list[0].bounds;
    for (const g of gridPoints)
      assert.deepEqual(
        gridPoint(area, g),
        oldPoint(bounds, g),
        `scale ${scale}, ${g.x},${g.y}`,
      );
    // Every pixel along both axes, and the pixels just off the display.
    for (let px = bounds.x - 2; px <= bounds.x + bounds.width + 1; px++)
      for (const py of [
        bounds.y - 1,
        0,
        17,
        bounds.height - 1,
        bounds.height,
      ]) {
        const p = { x: px, y: py };
        let old;
        try {
          old = oldGrid(bounds, p);
        } catch {
          old = null;
        }
        assert.deepEqual(
          pointerGrid(area, p),
          old,
          `scale ${scale}, ${px},${py}`,
        );
        // And back to the very same pixel.
        if (old) assert.deepEqual(gridPoint(area, old), p);
      }
  }
});

// A model asks for a click at each point. `on` turns multiDisplay on; the
// pointer and the window in front stay on the primary display.
async function clicksFor(t, platform, scale, on, points) {
  const list = arrangementAt(scale);
  const screen = screenOf(list);
  const driver = follows(screen);
  const record = { bounds: [], aims: [] };
  let next = 0;
  const main = loadMain(t, {
    platform,
    driver,
    screen,
    // One click per request, each a task of its own.
    client: fakeClient(async (client) => {
      record.bounds.push(main.guard.bounds());
      record.aims.push(main.inside.aim()?.display.id ?? null);
      await client.act([{ action: "click", ...points[next++] }]);
    }),
  });
  main.inside.setConfig({ multiDisplay: on });
  for (let i = 0; i < points.length; i++) {
    main.command("Click the point");
    // Linux's verifier sees the same fake picture after the click and says
    // it can't tell; the click was sent all the same, which is what counts.
    await untilEnded(main, i + 1);
  }
  assert.deepEqual(new Set(record.aims), new Set([on ? 1 : null]));
  return { clicks: driver.log.clicks, bounds: record.bounds, screen, main };
}

for (const platform of platforms)
  test(`${platform}: a model's clicks and the guard bounds are the same off and on, on the primary display`, async (t) => {
    // The dense grid is checked above, on main.js's own functions. Through
    // the whole request path, the corners, the centre and points between
    // whole units.
    const points = [
      { x: 0, y: 0 },
      { x: 1000, y: 1000 },
      { x: 500, y: 500 },
      { x: 0.5, y: 999.5 },
      { x: 333, y: 667 },
      { x: 999.5, y: 0.4 },
    ];
    for (const scale of scales) {
      const off = await clicksFor(t, platform, scale, false, points);
      const on = await clicksFor(t, platform, scale, true, points);
      const expected = points.map((g) =>
        oldPoint(off.screen.getPrimaryDisplay().bounds, g),
      );
      // The fake dipToScreenPoint returns the DIP point as it is.
      assert.deepEqual(off.clicks, expected, `off, scale ${scale}`);
      assert.deepEqual(on.clicks, expected, `on, scale ${scale}`);
      const guard = points.map(() => oldGuardBounds(platform, off.screen));
      assert.deepEqual(off.bounds, guard, `off bounds, scale ${scale}`);
      assert.deepEqual(on.bounds, guard, `on bounds, scale ${scale}`);
    }
  });

test("the setting is a validated boolean, off by default, in the settings data", async (t) => {
  assert.equal(setOption({}, "multiDisplay", true).multiDisplay, true);
  assert.equal(setOption({}, "multiDisplay", false).multiDisplay, false);
  for (const value of ["true", 1, null, {}])
    assert.throws(() => setOption({}, "multiDisplay", value));
  const main = loadMain(t, { platform: "linux", driver: desk() });
  assert.equal(main.inside.settings().multiDisplay, false);
  const data = await main.invoke("set", "multiDisplay", true);
  assert.equal(data.multiDisplay, true);
});

// Display 2 is to the left of the primary display, with a negative origin.
const pair = () => [
  display(1, 0, 0, 1920, 1080, 1.5),
  display(2, -1280, 0, 1280, 1024, 1),
];
const second = { x: -1280, y: 0, width: 1280, height: 1024 };

// A request whose script runs `then` while its task is under way.
async function during(
  t,
  { platform, on = true, screen, access, sources, driver, then, first },
) {
  const seen = {};
  driver ??= follows(screen);
  const main = loadMain(t, {
    platform,
    driver,
    screen,
    access,
    sources,
    client: fakeClient(async (client) => {
      // Synchronously inside ask(), as Realtime's own interrupt() is.
      first?.(client);
      seen.aim = main.inside.aim()?.display.id ?? null;
      seen.bounds = main.guard.bounds();
      if (then) await then(client, seen, main);
    }),
  });
  main.inside.setConfig({ multiDisplay: on });
  main.command("Do it there");
  await untilEnded(main);
  return { main, driver, seen };
}

for (const platform of ["linux", "darwin"])
  test(`${platform}: the target is the display nearest the pointer`, async (t) => {
    const screen = screenOf(pair(), { cursor: { x: -100, y: 300 } });
    const { seen, driver, main } = await during(t, {
      platform,
      screen,
      then: (client) => client.act([{ action: "click", x: 500, y: 500 }]),
    });
    assert.equal(seen.aim, 2);
    assert.deepEqual(driver.log.clicks, [{ x: -640, y: 512 }]);
    assert.deepEqual(seen.bounds, second);
    // It held only for that task.
    assert.equal(main.inside.aim(), null);
  });

// Realtime's ask() interrupts itself first, which calls main.js's cancel().
// The target picked just before must survive it, for that task only.
for (const platform of ["linux", "darwin"])
  test(`${platform}: a client that cancels as it starts still works on the target display`, async (t) => {
    const screen = screenOf(pair(), { cursor: { x: -100, y: 300 } });
    const { seen, driver, main } = await during(t, {
      platform,
      screen,
      then: (client) => client.act([{ action: "click", x: 500, y: 500 }]),
      first: (client) => client.cancel(),
    });
    assert.equal(seen.aim, 2);
    assert.deepEqual(driver.log.clicks, [{ x: -640, y: 512 }]);
    assert.deepEqual(seen.bounds, second);
    assert.equal(main.inside.aim(), null, "it held only for that task");
  });

test("win32: the focus helper's window decides, and the guard gets its physical rect", async (t) => {
  const screen = screenOf(pair(), { cursor: { x: 100, y: 100 } });
  const access = {
    warm() {},
    close() {},
    dispose() {},
    run: async () => null,
    // Physical pixels: the window sits on display 2.
    focus: async () => ({
      window: "w",
      frame: { x: -1200, y: 100, width: 800, height: 600 },
    }),
  };
  const { seen, driver } = await during(t, {
    platform: "win32",
    screen,
    access,
    then: (client) => client.act([{ action: "click", x: 0, y: 1000 }]),
  });
  assert.equal(seen.aim, 2);
  assert.deepEqual(seen.bounds, screen.dipToScreenRect(null, second));
  assert.deepEqual(driver.log.clicks, [{ x: -1280, y: 1023 }]);
});

test("win32: without the focus helper's answer, the pointer's display; without either, the primary", async (t) => {
  const quiet = {
    warm() {},
    close() {},
    dispose() {},
    run: async () => null,
    focus: async () => null,
  };
  let { seen } = await during(t, {
    platform: "win32",
    screen: screenOf(pair(), { cursor: { x: -10, y: 10 } }),
    access: quiet,
  });
  assert.equal(seen.aim, 2);
  // A display nobody listed, then no answer at all.
  for (const nearest of [
    () => display(9, 5000, 0, 100, 100),
    () => {
      throw Error("no");
    },
  ]) {
    ({ seen } = await during(t, {
      platform: "win32",
      screen: screenOf(pair(), { nearest }),
      access: quiet,
    }));
    assert.equal(seen.aim, 1);
  }
});

for (const platform of platforms)
  test(`${platform}: off, the primary display, wherever the pointer and the window are`, async (t) => {
    const screen = screenOf(pair(), { cursor: { x: -100, y: 300 } });
    const { seen, driver } = await during(t, {
      platform,
      on: false,
      screen,
      then: (client) => client.act([{ action: "click", x: 500, y: 500 }]),
    });
    assert.equal(seen.aim, null);
    assert.deepEqual(driver.log.clicks, [
      oldPoint(screen.getPrimaryDisplay().bounds, { x: 500, y: 500 }),
    ]);
    assert.deepEqual(seen.bounds, oldGuardBounds(platform, screen));
  });

for (const platform of platforms)
  test(`${platform}: a Level 1 command stays on the primary display with the setting on`, async (t) => {
    const screen = screenOf(pair(), { cursor: { x: -100, y: 300 } });
    const driver = desk();
    const main = loadMain(t, { platform, driver, screen });
    main.inside.setConfig({ multiDisplay: true });
    main.command("scroll down");
    await untilEnded(main);
    assert.ok(driver.log.scrolls.length, "it scrolled");
    assert.equal(main.inside.aim(), null);
    assert.deepEqual(main.guard.bounds(), oldGuardBounds(platform, screen));
  });

test("the pointer-outside message names the primary display only when it is the target", async (t) => {
  const tryClick = async (client, seen) => {
    try {
      await client.act([{ action: "click" }]);
    } catch (error) {
      seen.error = error.message;
    }
  };
  // The pointer is on the primary display; the target is display 2.
  let screen = screenOf(pair(), {
    cursor: { x: 100, y: 100 },
    nearest: () => pair()[1],
  });
  let { seen } = await during(t, { platform: "linux", screen, then: tryClick });
  assert.equal(seen.aim, 2);
  assert.equal(
    seen.error,
    "Pointer outside the display SkyFall is working on.",
  );
  assert.doesNotMatch(seen.error, /primary/);
  // The pointer is on display 2; the target is the primary display.
  screen = screenOf(pair(), {
    cursor: { x: -100, y: 100 },
    nearest: () => pair()[0],
  });
  ({ seen } = await during(t, { platform: "linux", screen, then: tryClick }));
  assert.equal(seen.aim, 1);
  assert.equal(seen.error, "Pointer outside the primary display.");
});

test("a change of arrangement during the task stops it, as a display change does", async (t) => {
  const screen = screenOf(pair(), { cursor: { x: -100, y: 300 } });
  const { main, driver, seen } = await during(t, {
    platform: "linux",
    screen,
    then: async (client, seen) => {
      // The person plugs in a third display.
      screen.list = [...pair(), display(3, 1280, 0, 800, 600)];
      try {
        await client.act([{ action: "click", x: 500, y: 500 }]);
      } catch (error) {
        seen.error = error.message;
      }
    },
  });
  assert.equal(seen.aim, 2);
  assert.equal(seen.error, "Cancelled");
  assert.deepEqual(driver.log.clicks, []);
  const shown = on(main.sent, "ui").filter(([name]) => name === "end");
  assert.ok(
    shown.some(([, data]) =>
      JSON.stringify(data).includes("Display changed. Ask again."),
    ),
    JSON.stringify(shown),
  );
});

test("a display added stops a task with a target, and nothing else", async (t) => {
  const screen = screenOf(pair(), { cursor: { x: -100, y: 300 } });
  // Nothing under way: the event is ignored, as before.
  const idle = loadMain(t, { platform: "linux", driver: desk(), screen });
  idle.inside.displayAdded({}, display(3, 1280, 0, 800, 600));
  assert.equal(
    on(idle.sent, "ui").some(([name]) => name === "reset"),
    false,
  );
  const stopped = {};
  await during(t, {
    platform: "linux",
    screen,
    then: async (_client, _seen, main) => {
      const before = main.sent.length;
      try {
        main.inside.displayAdded({}, display(3, 1280, 0, 800, 600));
      } catch (error) {
        // position() needs the real bar; stopping came first.
        stopped.error = error.message;
      }
      stopped.reset = main.sent
        .slice(before)
        .some(([channel, name]) => channel === "ui" && name === "reset");
    },
  });
  assert.equal(stopped.reset, true, stopped.error);
});

for (const [name, on, expected] of [
  ["off", false, 1],
  ["on", true, 2],
])
  test(`the screen shared and the overlay are the target display (${name})`, async (t) => {
    const screen = screenOf(pair(), { cursor: { x: -100, y: 300 } });
    const placed = [];
    const overlay = {
      isDestroyed: () => false,
      isVisible: () => false,
      setBounds: (bounds) => placed.push(bounds),
      showInactive() {},
      hide() {},
      setContentProtection() {},
      webContents: { send() {} },
    };
    const sources = async () => [
      { id: "screen:1:0", display_id: "1" },
      { id: "screen:2:0", display_id: "2" },
    ];
    const driver = desk();
    let shared;
    const main = loadMain(t, {
      platform: "linux",
      driver,
      screen,
      sources,
      client: fakeClient(async () => {
        main.inside.mark({ action: "box", x: 1, y: 1, w: 2, h: 2 });
        shared = await new Promise((resolve) =>
          main.inside.sharing.answer(resolve),
        );
      }),
    });
    main.inside.setOverlay(overlay);
    main.inside.setConfig({ multiDisplay: on });
    main.command("Show me there");
    await untilEnded(main);
    assert.equal(shared?.video?.id, `screen:${expected}:0`);
    assert.deepEqual(placed[0], screen.list[expected - 1].bounds);
  });

for (const [name, on, expected] of [
  ["off", false, []],
  ["on", true, [pair()[1].bounds]],
])
  test(`an overlay already showing moves to the target display only with the setting on (${name})`, async (t) => {
    const screen = screenOf(pair(), { cursor: { x: -100, y: 300 } });
    const placed = [];
    const overlay = {
      isDestroyed: () => false,
      isVisible: () => true,
      getBounds: () => ({ ...screen.list[0].bounds }),
      setBounds: (bounds) => placed.push(bounds),
      showInactive() {},
      hide() {},
      setContentProtection() {},
      webContents: { send() {} },
    };
    const main = loadMain(t, {
      platform: "linux",
      driver: desk(),
      screen,
      client: fakeClient(async () => {
        main.inside.mark({ action: "box", x: 1, y: 1, w: 2, h: 2 });
      }),
    });
    main.inside.setOverlay(overlay);
    main.inside.setConfig({ multiDisplay: on });
    main.command("Show me there");
    await untilEnded(main);
    assert.deepEqual(placed, expected);
  });

test("Windows names only the primary display's number: another target without names isn't shared", async (t) => {
  const sources = async () => [
    { id: "screen:1:0", display_id: "" },
    { id: "screen:2:0", display_id: "" },
  ];
  for (const [on, expected] of [
    [false, "screen:1:0"],
    [true, null],
  ]) {
    const screen = screenOf(pair(), { cursor: { x: -100, y: 300 } });
    let shared;
    await during(t, {
      platform: "win32",
      on,
      screen,
      sources,
      driver: follows(screen, { primaryScreen: () => 1 }),
      access: { warm() {}, close() {}, dispose() {}, run: async () => null },
      then: async (_client, _seen, main) => {
        shared = await new Promise((resolve) =>
          main.inside.sharing.answer(resolve),
        );
      },
    });
    assert.equal(shared?.video?.id ?? null, expected, `on ${on}`);
  }
});

test("the capture's quality is chosen for the target display", async (t) => {
  const list = [
    display(1, 0, 0, 3840, 2160, 1),
    display(2, -1280, 0, 1280, 1024, 1),
  ];
  const screen = screenOf(list, { cursor: { x: -100, y: 300 } });
  const asked = [];
  const main = loadMain(t, {
    platform: "linux",
    driver: desk(),
    screen,
    media: (data) => (asked.push(data), "data:image/jpeg;base64,AAAA"),
    client: fakeClient(async (client) => {
      await client.frame();
    }),
  });
  main.inside.setConfig({ multiDisplay: true });
  main.command("What is this?");
  await untilEnded(main);
  await until(() => asked.length);
  assert.equal(asked[0].frame.quality, frames.quality(list[1].size) / 100);
});

test("a stream open on the primary display is let go before the task's first picture of another", async (t) => {
  const screen = screenOf(pair(), { cursor: { x: -100, y: 300 } });
  const asked = [];
  const main = loadMain(t, {
    platform: "linux",
    driver: follows(screen),
    screen,
    client: fakeClient(async (client) => {
      asked.push(main.inside.aim()?.display.id ?? null);
      await client.frame();
      await client.frame();
    }),
  });
  main.inside.setConfig({ multiDisplay: true });
  // A picture of the primary display, with no task's target: the stream
  // stays open.
  await main.inside.media("frame");
  const names = () => on(main.sent, "ui").map(([name]) => name);
  const before = names().length;
  main.command("What is on that screen?");
  await untilEnded(main);
  assert.deepEqual(asked, [2]);
  const after = names().slice(before);
  const first = after.indexOf("media");
  assert.ok(first > 0, after.join(", "));
  assert.ok(after.slice(0, first).includes("release"), after.join(", "));
  // Not again between the task's own pictures.
  const second = after.indexOf("media", first + 1);
  assert.ok(second > first, after.join(", "));
  assert.ok(!after.slice(first, second).includes("release"), after.join(", "));
});

test("off, a stream already open is kept for the next request's pictures, as before", async (t) => {
  const screen = screenOf(pair(), { cursor: { x: -100, y: 300 } });
  const main = loadMain(t, {
    platform: "linux",
    driver: follows(screen),
    screen,
    client: fakeClient(async (client) => {
      await client.frame();
    }),
  });
  await main.inside.media("frame");
  const names = () => on(main.sent, "ui").map(([name]) => name);
  const before = names().length;
  main.command("What is on that screen?");
  await untilEnded(main);
  const after = names().slice(before);
  const first = after.indexOf("media");
  assert.ok(first > 0, after.join(", "));
  assert.ok(!after.slice(0, first).includes("release"), after.join(", "));
});
