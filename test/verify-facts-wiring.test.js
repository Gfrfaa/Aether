// The verifier's Windows UI Automation facts (app/controls/windows.js facts())
// as main.js asks them: only for a model's steps on Windows, only before
// typing or scrolling and after a step, and never in a way that can stop or
// slow the input. The helper is a fake; nothing real is started or typed.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {
  loadMain,
  until,
  untilEnded,
  lastEnd,
  desk,
  fakeClient,
} = require("./fixtures/main-harness");

// A fake helper. `made` counts facts() calls, `asked` each fact read, in order
// with the input in `order`.
function helper(answers = {}, order = []) {
  const log = { made: 0, asked: [], order };
  const windows = () => {
    log.made++;
    const facts = {};
    for (const name of [
      "frontWindow",
      "fieldId",
      "scrollPosition",
      "fieldValue",
    ])
      facts[name] = async () => {
        log.asked.push(name);
        order.push(name);
        const answer = answers[name];
        return typeof answer === "function" ? answer(order) : (answer ?? null);
      };
    return facts;
  };
  return { log, windows };
}
const lastTask = (main) => main.tasks.current;
const scrollBy = (dy) =>
  fakeClient(async (client) => {
    await client.observe("frame 0");
    return client.act([{ action: "scroll", dy }]);
  });

test("Windows: a model's scroll is verified from UI Automation, read around the input", async (t) => {
  const order = [];
  const { log, windows } = helper(
    { scrollPosition: (seen) => (seen.includes("scroll") ? 40 : 10) },
    order,
  );
  const driver = desk({ scroll: async () => order.push("scroll") });
  const main = loadMain(t, {
    platform: "win32",
    driver,
    client: scrollBy(300),
    windows,
  });
  main.command("Look further down");
  await untilEnded(main);
  assert.ok(log.made >= 2);
  // Read before the input and after it, never between.
  assert.deepEqual(
    order.filter((x) => x === "scroll" || x === "scrollPosition"),
    ["scrollPosition", "scroll", "scrollPosition"],
  );
  const task = lastTask(main);
  assert.equal(task.steps[0].outcome, "verified");
});

test("Windows: a model's typing is verified from the focused field", async (t) => {
  const order = [];
  const { log, windows } = helper(
    {
      fieldValue: (seen) => (seen.includes("typed") ? "say hello" : "say "),
      fieldId: "field-1",
    },
    order,
  );
  const driver = desk({
    type: async () => order.push("typed"),
    press: async () => {},
  });
  const main = loadMain(t, {
    platform: "win32",
    driver,
    client: fakeClient(async (client) => {
      await client.observe("frame");
      return client.act([{ action: "type", text: "hello" }]);
    }),
    windows,
  });
  main.command("Say hello in the box");
  await untilEnded(main);
  assert.ok(order.includes("typed"), JSON.stringify(lastEnd(main)));
  const typed = order.indexOf("typed");
  assert.ok(order.slice(0, typed).includes("fieldValue"));
  assert.ok(order.slice(typed).includes("fieldValue"));
  assert.ok(log.asked.includes("fieldId"));
  assert.equal(lastTask(main).steps[0].outcome, "verified");
});

test("Windows: the person's own command never asks the helper", async (t) => {
  const { log, windows } = helper({ scrollPosition: 10 });
  const driver = desk();
  const main = loadMain(t, { platform: "win32", driver, windows });
  main.command("scroll down");
  await untilEnded(main);
  assert.deepEqual(driver.log.scrolls, [600]);
  assert.equal(log.made, 0);
  assert.deepEqual(log.asked, []);
  assert.deepEqual(lastEnd(main), { kind: "done", text: "Done" });
});

for (const platform of ["linux", "darwin"])
  test(`${platform}: a model's step never asks the Windows helper`, async (t) => {
    const { log, windows } = helper({ scrollPosition: 10 });
    const main = loadMain(t, {
      platform,
      driver: desk(),
      client: scrollBy(300),
      windows,
    });
    main.command("Look further down");
    await untilEnded(main);
    assert.equal(log.made, 0);
    assert.notEqual(lastTask(main).steps[0].outcome, "verified");
  });

test("Windows: a helper that throws reads as unavailable and the step still runs", async (t) => {
  const driver = desk();
  const main = loadMain(t, {
    platform: "win32",
    driver,
    client: scrollBy(300),
    windows: () => {
      throw Error("no helper");
    },
  });
  main.command("Look further down");
  await untilEnded(main);
  assert.deepEqual(driver.log.scrolls, [300]);
  assert.ok(
    ["unverified", "changed"].includes(lastTask(main).steps[0].outcome),
  );
});

test("Windows: facts that throw read as unavailable", async (t) => {
  const driver = desk();
  const { windows } = helper({
    scrollPosition: () => {
      throw Error("UIA failed");
    },
  });
  const main = loadMain(t, {
    platform: "win32",
    driver,
    client: scrollBy(300),
    windows,
  });
  main.command("Look further down");
  await untilEnded(main);
  assert.deepEqual(driver.log.scrolls, [300]);
  assert.ok(
    ["unverified", "changed"].includes(lastTask(main).steps[0].outcome),
  );
});

test("Windows: a fact that never answers gives up after the wait, and the input still goes out", async (t) => {
  const order = [];
  const driver = desk({ scroll: async () => order.push("scroll") });
  const windows = () => ({
    scrollPosition: () => {
      order.push("asked");
      return new Promise(() => {});
    },
  });
  const main = loadMain(t, {
    platform: "win32",
    driver,
    client: scrollBy(300),
    windows,
  });
  main.inside.setFactWait(20);
  const began = Date.now();
  main.command("Look further down");
  await untilEnded(main);
  assert.ok(Date.now() - began < 3000);
  // The capture gave up, and the scroll went out after it. With no position
  // from before, the verifier doesn't ask again afterwards.
  assert.deepEqual(order.slice(0, 2), ["asked", "scroll"]);
  assert.ok(
    ["unverified", "changed"].includes(lastTask(main).steps[0].outcome),
  );
});

test("main.js never logs, stores or sends a field's value", () => {
  const source = fs.readFileSync(
    path.join(__dirname, "..", "app", "main.js"),
    "utf8",
  );
  // It is named only in the list of observations and of UI Automation facts.
  const lines = source
    .split("\n")
    .filter((line) => /fieldValue|\.typed\b/.test(line));
  for (const line of lines)
    assert.match(
      line.trim(),
      /^"fieldValue",$|^const uiaFactNames = \[.*"fieldValue"\];$/,
      line,
    );
  // Each fact's answer goes back to the verifier and nowhere else: the only
  // thing checkStep keeps of a value is whether one came back.
  const check = source.slice(
    source.indexOf("async function checkStep"),
    source.indexOf("// D5: a step Claude proposes"),
  );
  assert.match(check, /const value = await facts\[name\]\(\.\.\.args\);/);
  assert.doesNotMatch(
    check,
    /(console\.|perf\.|ui\(|send\(|log\(|config\b|writeFile).*value/,
  );
  const uia = source.slice(
    source.indexOf("function uiaFacts"),
    source.indexOf("// `fromModel` is false"),
  );
  assert.doesNotMatch(uia, /console\.|perf\.|ui\(|send\(|log\(|config\b/);
});

test("waiting for a fact never holds a quit open", () => {
  // The wait's timer is unref'd, so a fact left hanging can't keep the
  // process alive; checked here by reading the source.
  const source = fs.readFileSync(
    path.join(__dirname, "..", "app", "main.js"),
    "utf8",
  );
  const uia = source.slice(source.indexOf("function uiaFacts"));
  assert.match(uia, /timer\.unref\?\.\(\)/);
});

for (const change of ["field", "pixels", "click", "keystroke"]) {
  test(
    change === "keystroke"
      ? "Windows looks again after a key pressed during verification, then types (D31)"
      : "Windows rejects a stale typing target during verification: " + change,
    async (t) => {
      let field = "first",
        frame = "frame",
        clicks = 0,
        strokes = 0;
      const driver = desk({ clicks: () => clicks, strokes: () => strokes });
      let read = false;
      const { windows } = helper({
        fieldValue: () => {
          const first = !read;
          read = true;
          if (change === "field") field = "second";
          if (change === "pixels") frame = "edited";
          if (change === "click") clicks++;
          if (change === "keystroke" && first) strokes++;
          return "sample";
        },
        fieldId: () => field,
      });
      const main = loadMain(t, {
        platform: "win32",
        driver,
        windows,
        client: fakeClient(async (client) => {
          main.guard.saw(frame, main.guard.hands());
          await client.observe(frame);
          return client.act([{ action: "type", text: "hello" }]);
        }),
      });
      main.helpers.focus = async () => ({
        window: "window",
        frame: { x: 0, y: 0, width: 800, height: 600 },
        field: { id: field, x: 100, y: 100, width: 200, height: 40 },
      });
      main.guard.read = async () => frame;
      main.command("Fill in the greeting");
      await untilEnded(main);
      assert.equal(read, true);
      if (change === "keystroke")
        return assert.equal(driver.log.typed.join(""), "hello");
      assert.deepEqual(driver.log.typed, []);
      const end = lastEnd(main);
      if (change === "field" || change === "pixels")
        assert.equal(end.notice?.title, "Paused");
      else assert.equal(end.kind, "paused");
    },
  );
}

test("Windows never reads a field value when the person declines typing", async (t) => {
  const { log, windows } = helper({ fieldValue: "sample", fieldId: "first" });
  const driver = desk();
  const main = loadMain(t, {
    platform: "win32",
    driver,
    windows,
    approve: () => false,
    client: fakeClient(async (client) => {
      await client.observe("frame");
      return client.act([{ action: "type", text: "hello" }]);
    }),
  });
  main.inside.setConfig({ reviewMode: "all" });
  await main.command("Fill in the greeting");
  assert.deepEqual(main.approvals, ["type"]);
  assert.deepEqual(driver.log.typed, []);
  assert.deepEqual(log.asked, []);
});

test("Windows doesn't scroll another window after waiting for scroll facts", async (t) => {
  let active = "first";
  const driver = desk({ active: () => active });
  const { windows } = helper({
    scrollPosition: () => {
      active = "second";
      return 10;
    },
  });
  const main = loadMain(t, {
    platform: "win32",
    driver,
    windows,
    client: scrollBy(300),
  });
  main.command("Look further down");
  await heldBack(main);
  assert.deepEqual(driver.log.scrolls, []);
});
// Another window holds the scroll back until the first one is back (D31).
async function heldBack(main) {
  const words = "Waiting until you go back to your app…";
  await until(() =>
    main.sent.some(([, name, text]) => name === "status" && text === words),
  );
  main.send("stop");
}

test("Windows checks the foreground again after moving the pointer for a scroll", async (t) => {
  let active = "first";
  const driver = desk({
    active: () => active,
    move: async () => {
      active = "second";
    },
  });
  const { windows } = helper({ scrollPosition: 10 });
  const main = loadMain(t, {
    platform: "win32",
    driver,
    windows,
    client: fakeClient(async (client) => {
      await client.observe("frame");
      return client.act([{ action: "scroll", x: 500, y: 500, dy: 300 }]);
    }),
  });
  main.command("Look further down");
  await heldBack(main);
  assert.equal(active, "second");
  assert.deepEqual(driver.log.scrolls, []);
});

test("Windows Stop during a pending verifier read cannot type a first character", async (t) => {
  const pending = Promise.withResolvers(),
    started = Promise.withResolvers();
  const { windows } = helper({
    fieldValue: () => {
      started.resolve();
      return pending.promise;
    },
  });
  const driver = desk();
  const main = loadMain(t, {
    platform: "win32",
    driver,
    windows,
    client: fakeClient(async (client) => {
      await client.observe("frame");
      return client.act([{ action: "type", text: "hello" }]);
    }),
  });
  const request = main.command("Fill in the greeting");
  await started.promise;
  main.inside.stop();
  pending.resolve("sample");
  await request;
  assert.deepEqual(driver.log.typed, []);
});
