// The bar's screen stream as main.js opens and releases it: the real request
// path, a fake bar that answers capture requests, and a fake AI. The stream
// is opened by the first capture of a task or voice session and released on
// every way a request can end. Nothing real is captured.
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
const frames = require("../app/frames");
const { perf } = require("../app/perf");

const names = (main) => on(main.sent, "ui").map(([name]) => name);
const captures = (main) =>
  on(main.sent, "ui").filter(([name]) => name === "media");
// The bar lets go of the stream on "release", and on "reset" (app/bar.js
// reset() calls release()).
const releases = ["release", "reset"];
function releasedAfterLastCapture(main) {
  const list = names(main);
  const last = list.lastIndexOf("media");
  assert.ok(last >= 0, "a capture was asked for");
  const after = list.slice(last + 1);
  assert.ok(
    after.some((name) => releases.includes(name)),
    "released after the last capture: " + after.join(", "),
  );
}
const count = (name) => perf.stats(name).count ?? 0;
const never = () => new Promise(() => {});

// A request that looked at the screen once, then does `then`.
function looking(then = async () => "Done", record = {}) {
  return fakeClient(async (client) => {
    await client.frame();
    return then(client);
  }, record);
}

test("the capture request carries today's size and quality, from app/frames.js", async (t) => {
  const main = loadMain(t, {
    platform: "linux",
    driver: desk(),
    client: looking(),
  });
  main.command("What is this?");
  await untilEnded(main);
  const [[, request]] = captures(main);
  assert.equal(request.kind, "frame");
  assert.deepEqual(request.frame, {
    maxEdge: frames.limits.default.maxEdge,
    quality: frames.limits.default.quality / 100,
  });
  assert.deepEqual(request.frame, { maxEdge: 1440, quality: 0.78 });
});

test("finishing a request releases the stream, and times opening and release", async (t) => {
  const opens = count("capture.open"),
    closes = count("capture.release");
  const main = loadMain(t, {
    platform: "linux",
    driver: desk(),
    client: looking(),
  });
  main.command("What is this?");
  await untilEnded(main);
  releasedAfterLastCapture(main);
  assert.ok(names(main).includes("release"));
  assert.equal(count("capture.open"), opens + 1);
  assert.equal(count("capture.release"), closes + 1);
});

for (const [path, end] of [
  ["Stop", (main) => main.send("stop")],
  ["the emergency stop", (main) => main.hooks.emergencyStop()],
])
  test(`${path} releases the stream`, async (t) => {
    const main = loadMain(t, {
      platform: "linux",
      driver: desk(),
      client: looking(never),
    });
    main.command("What is this?");
    await until(() => captures(main).length);
    await until(() => main.inside.now().busy);
    await new Promise((resolve) => setTimeout(resolve, 10));
    end(main);
    releasedAfterLastCapture(main);
  });

test("a provider error releases the stream", async (t) => {
  const main = loadMain(t, {
    platform: "linux",
    driver: desk(),
    client: looking(async () => {
      throw Error("The provider stopped answering.");
    }),
  });
  main.command("What is this?");
  await untilEnded(main);
  assert.equal(lastEnd(main).kind, "notice");
  releasedAfterLastCapture(main);
});

test("a capture that times out releases the stream", async (t) => {
  const main = loadMain(t, {
    platform: "linux",
    driver: desk(),
    client: looking(),
    media: () => undefined,
  });
  main.inside.setCaptureTimeout(20);
  main.command("What is this?");
  await untilEnded(main);
  assert.equal(lastEnd(main).kind, "notice");
  releasedAfterLastCapture(main);
});

test("quitting releases the stream and withdraws a share being answered", async (t) => {
  let found;
  const main = loadMain(t, {
    platform: "linux",
    driver: desk(),
    client: looking(never),
    sources: () => new Promise((resolve) => (found = resolve)),
  });
  main.command("What is this?");
  await until(() => captures(main).length);
  let answer = "none";
  main.inside.sharing.answer((value) => (answer = value));
  await until(() => found);
  main.appEvents.emit("will-quit");
  found([{ id: "screen:0:0", display_id: "" }]);
  await until(() => answer !== "none");
  assert.equal(answer, null);
  releasedAfterLastCapture(main);
});

test("a voice session keeps the stream between requests and releases it on Stop", async (t) => {
  const main = loadMain(t, {
    platform: "linux",
    driver: desk(),
    client: looking(),
  });
  assert.deepEqual(await main.invoke("voice"), { capture: true, rate: 24000 });
  main.command("What is this?");
  await untilEnded(main);
  const list = names(main);
  assert.ok(!list.slice(list.lastIndexOf("media")).includes("release"));
  main.send("stop");
  releasedAfterLastCapture(main);
});

test("nothing asks the bar for a frame at idle", async (t) => {
  const record = {};
  const main = loadMain(t, {
    platform: "linux",
    driver: desk(),
    client: looking(undefined, record),
  });
  main.command("What is this?");
  await untilEnded(main);
  const before = captures(main).length;
  // A model client asking for a frame after the request ended gets none.
  assert.equal(await record.instance.frame(true), "");
  assert.equal(await record.instance.frame(), "");
  assert.equal(captures(main).length, before);
  // And none is asked for while nothing runs.
  await new Promise((resolve) => setTimeout(resolve, 50));
  assert.equal(captures(main).length, before);
});

// The compositor path (Hyprland, GNOME) captures in the main process.
function compositor(t, size, images) {
  return loadMain(t, {
    platform: "linux",
    images,
    driver: desk({
      hypr: {},
      monitor: async () => ({
        name: "DP-1",
        x: 0,
        y: 0,
        width: 1000,
        height: 800,
      }),
      screenshot: async () => size,
      cursor: async () => ({ x: 0, y: 0 }),
    }),
  });
}

test("a compositor frame is resized and encoded as before", async (t) => {
  for (const [size, resize, sent] of [
    [
      { width: 2880, height: 1800 },
      { width: 1440 },
      { width: 1440, height: 900 },
    ],
    [
      { width: 1800, height: 2880 },
      { height: 1440 },
      { width: 900, height: 1440 },
    ],
    [{ width: 1280, height: 800 }, null, { width: 1280, height: 800 }],
    [{ width: 1440, height: 1440 }, null, { width: 1440, height: 1440 }],
  ]) {
    const images = [];
    const main = compositor(t, size, images);
    assert.match(await main.inside.media("frame"), /^data:image\/jpeg;base64,/);
    assert.deepEqual(images, [
      ...(resize ? [["resize", resize]] : []),
      ["jpeg", 78, sent],
    ]);
  }
});

// What takeMedia() did for a crop before it used frames.region().
function before({ width, height }, arg) {
  const x = Math.floor((width * arg.x) / 1000),
    y = Math.floor((height * arg.y) / 1000);
  return {
    x,
    y,
    width: Math.max(1, Math.floor((width * arg.w) / 1000)),
    height: Math.max(1, Math.floor((height * arg.h) / 1000)),
  };
}

test("a compositor crop is the same rectangle as before, at full resolution", async (t) => {
  const size = { width: 2880, height: 1800 };
  const images = [];
  const main = compositor(t, size, images);
  const arg = { x: 100, y: 200, w: 300, h: 400 };
  assert.equal(
    await main.inside.media("crop", arg),
    "data:image/png;base64,AAAA",
  );
  assert.deepEqual(images, [
    ["crop", before(size, arg)],
    ["png", { width: 864, height: 720 }],
  ]);
});

test("frames.region() gives the old crop for every region inside the screen", () => {
  const sizes = [
    { width: 2880, height: 1800 },
    { width: 1920, height: 1080 },
    { width: 1366, height: 768 },
    { width: 1080, height: 1920 },
    { width: 3440, height: 1440 },
    { width: 7, height: 5 },
  ];
  for (const size of sizes)
    for (let x = 0; x < 1000; x += 37)
      for (let w = 1; x + w <= 1000; w += 53) {
        const arg = {
          x,
          y: (x * 7) % 1000,
          w,
          h: Math.min(w, 1000 - ((x * 7) % 1000)),
        };
        if (arg.h < 1) continue;
        const { x: rx, y: ry, width, height } = frames.region(arg, size);
        assert.deepEqual(
          { x: rx, y: ry, width, height },
          before(size, arg),
          JSON.stringify([size, arg]),
        );
      }
});

// Fifth review, item 4: the access check lets go of the stream however the
// picture turns out.
for (const [name, dataImage] of [
  [
    "can't be read",
    () => ({
      isEmpty: () => {
        throw Error("Bad image");
      },
    }),
  ],
  ["is empty", () => ({ isEmpty: () => true })],
])
  test(`the access check releases the stream when the picture ${name}`, async (t) => {
    const main = loadMain(t, { platform: "linux", driver: desk(), dataImage });
    await assert.rejects(main.invoke("testAccess"));
    releasedAfterLastCapture(main);
  });

test("the access check releases the stream when the capture fails", async (t) => {
  const main = loadMain(t, {
    platform: "linux",
    driver: desk(),
    media: () => undefined,
  });
  main.inside.setCaptureTimeout(20);
  await assert.rejects(main.invoke("testAccess"), /timed out/);
  releasedAfterLastCapture(main);
});
