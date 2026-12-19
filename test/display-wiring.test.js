const test = require("node:test");
const assert = require("node:assert/strict");
const {
  loadMain,
  desk,
  fakeClient,
  untilEnded,
} = require("./fixtures/main-harness");

const primary = {
  id: 1,
  bounds: { x: 0, y: 0, width: 1920, height: 1080 },
  scaleFactor: 1,
};
const left = {
  id: 2,
  bounds: { x: -1200, y: 0, width: 1200, height: 800 },
  scaleFactor: 1.5,
};
const physical = { x: -1800, y: 0, width: 1800, height: 1200 };
const sources = [
  { id: "screen:0:0", display_id: "1" },
  { id: "screen:1:0", display_id: "2" },
];

function setup(
  t,
  script,
  { enabled = true, capture = async () => sources, approve, media } = {},
) {
  const saved = process.env.SKYFALL_FOLLOW_WINDOW;
  process.env.SKYFALL_FOLLOW_WINDOW = enabled ? "1" : "0";

  const state = { displays: [primary, left], rect: physical };
  const driver = desk({ foregroundBounds: () => state.rect });
  const main = loadMain(t, {
    platform: "win32",
    driver,
    approve,
    media,
    screen: {
      getPrimaryDisplay: () => primary,
      getAllDisplays: () => state.displays,
      dipToScreenRect: (_, r) => (r.x < 0 ? physical : r),
      getCursorScreenPoint: () => ({ x: 55, y: 100 }),
    },
    sources: capture,
    client: fakeClient((client) => script(client, state, main)),
  });
  if (saved === undefined) delete process.env.SKYFALL_FOLLOW_WINDOW;
  else process.env.SKYFALL_FOLLOW_WINDOW = saved;
  return { main, driver, state };
}
const video = (main) =>
  new Promise((resolve) =>
    main.inside.sharing.answer((answer) => resolve(answer?.video ?? null)),
  );
const click = { action: "click", x: 500, y: 500 };
test("Windows pins capture, UI Automation and physical input to the foreground display for one request", async (t) => {
  const seen = [];
  const { main, driver, state } = setup(t, async (client, state, main) => {
    seen.push([await video(main), main.guard.bounds()]);
    await client.observe("frame");
    return client.act([click]);
  });
  main.command("Choose the centre");
  await untilEnded(main);
  assert.deepEqual(seen, [[sources[1], physical]]);
  assert.deepEqual(driver.log.clicks, [{ x: -900, y: 600 }]);
  state.rect = primary.bounds;
  main.command("Choose the centre again");
  await untilEnded(main, 2);
  assert.deepEqual(seen[1], [sources[0], primary.bounds]);
  assert.deepEqual(driver.log.clicks[1], { x: 960, y: 540 });
});
test("Windows keeps primary capture by default", async (t) => {
  let source;
  const { main } = setup(
    t,
    async (client, state, main) => {
      source = await video(main);
    },
    { enabled: false },
  );
  main.command("Describe what you see");
  await untilEnded(main);
  assert.equal(source, sources[0]);
});
test("Windows never guesses a secondary source from a lone or duplicate entry", async (t) => {
  for (const entries of [
    [sources[0]],
    [sources[1], sources[1]],
    [{ id: "screen:0:0", display_id: "" }],
  ]) {
    let source;
    const { main } = setup(
      t,
      async (client, state, main) => {
        source = await video(main);
      },
      { capture: async () => entries },
    );
    main.command("Describe what you see");
    await untilEnded(main);
    assert.equal(source, null);
  }
});
for (const change of ["layout", "foreground"])
  test("Windows refuses a stale " + change + " before input", async (t) => {
    const { main, driver } = setup(t, async (client, state) => {
      await client.observe("frame");
      if (change === "layout")
        state.displays = [primary, { ...left, rotation: 90 }];
      else state.rect = primary.bounds;
      return client.act([click]);
    });
    main.command("Choose the centre");
    await untilEnded(main);
    assert.deepEqual(driver.log.clicks, []);
  });

test("A tie, missing window or off-screen window cannot pick a display", async (t) => {
  let calls = 0;
  const { main, state } = setup(t, async () => {
    calls++;
  });
  for (const [i, rect] of [
    null,
    { x: -100, y: 30, width: 200, height: 60 },
    { x: 3000, y: 100, width: 200, height: 200 },
  ].entries()) {
    state.rect = rect;
    main.command("Describe the screen");
    await untilEnded(main, i + 1);
  }
  assert.equal(calls, 0);
});

test("An implicit scroll on another monitor sends no input", async (t) => {
  const { main, driver } = setup(t, async (client) =>
    client.act([{ action: "scroll", dy: 400 }]),
  );
  main.command("Read further down");
  await untilEnded(main);
  assert.deepEqual(driver.log.scrolls, []);
});

test("A display change during approval cancels the click", async (t) => {
  const { main, driver, state } = setup(
    t,
    async (client) => {
      await client.observe("frame");
      return client.act([click]);
    },
    {
      approve: () => {
        state.displays = [primary];
        return true;
      },
    },
  );
  main.inside.setConfig({ reviewMode: "all" });
  main.command("Choose the centre");
  await untilEnded(main);
  assert.deepEqual(main.approvals, ["click"]);
  assert.deepEqual(driver.log.clicks, []);
});

test("A stale picture is discarded when focus changes while the bar captures it", async (t) => {
  let result = "discarded";
  const { main, state } = setup(
    t,
    async (client) => {
      result = await client.frame();
    },
    {
      media: () => {
        state.rect = primary.bounds;
        return "data:image/jpeg;base64,AAAA";
      },
    },
  );
  main.command("Describe the screen");
  await untilEnded(main);
  assert.equal(result, "discarded");
});

test("Stop rejects pending source selection and releases the pinned monitor", async (t) => {
  const started = Promise.withResolvers(),
    ready = Promise.withResolvers();
  let answer;
  const { main } = setup(
    t,
    async (client, state, main) => {
      answer = video(main);
      await answer;
    },
    {
      capture: () => {
        started.resolve();
        return ready.promise;
      },
    },
  );
  main.command("Describe the screen");
  await started.promise;
  main.inside.stop();
  ready.resolve(sources);
  assert.equal(await answer, null);
  assert.deepEqual(main.guard.bounds(), primary.bounds);
});

test("Voice sharing stays on the primary display with foreground targeting enabled", async (t) => {
  let source;
  const { main } = setup(t, async (client, state, main) => {
    source = await video(main);
  });
  const session = await main.invoke("voice");
  assert.equal(session.capture, true);
  main.command("Describe the screen");
  await untilEnded(main);
  assert.equal(source, sources[0]);
  assert.equal(main.inside.now().voice, true);
});

test("A numbered choice stays on the display that provided its control map", async (t) => {
  const { main, state, driver } = setup(
    t,
    async () => "Unexpected model request",
  );
  main.helpers.run = async (method) =>
    method === "snapshot"
      ? {
          window: "window",
          controls: [
            {
              id: "go",
              role: "button",
              name: "Go",
              x: -960,
              y: 570,
              width: 120,
              height: 60,
            },
          ],
        }
      : true;
  main.command("show numbers");
  await untilEnded(main);
  assert.deepEqual(main.guard.bounds(), physical);
  state.rect = primary.bounds;
  main.command("click 1");
  await untilEnded(main, 2);
  assert.deepEqual(driver.log.clicks, []);
  assert.deepEqual(main.approvals, []);
  assert.deepEqual(main.guard.bounds(), primary.bounds);
});
