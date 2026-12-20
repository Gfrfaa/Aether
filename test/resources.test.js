const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {
  createPolicy,
  createRegistry,
  decide,
  kinds,
  mode,
  modes,
  permissions,
} = require("../app/resources");

test("the four modes and what each allows", () => {
  assert.deepEqual([...modes], ["idle", "active", "background", "gaming"]);
  const expect = {
    idle: {
      facts: {},
      animations: false,
      warmHelpers: true,
      proactiveChecks: true,
      takeFocus: false,
      movePointer: false,
      showOverFullScreen: false,
      showBarUnprompted: true,
      voiceWithoutPushToTalk: true,
    },
    active: {
      facts: { task: true },
      animations: true,
      warmHelpers: true,
      proactiveChecks: true,
      takeFocus: true,
      movePointer: true,
      showOverFullScreen: true,
      showBarUnprompted: true,
      voiceWithoutPushToTalk: true,
    },
    background: {
      facts: { voice: true, barVisible: false },
      animations: false,
      warmHelpers: true,
      proactiveChecks: true,
      takeFocus: false,
      movePointer: false,
      showOverFullScreen: false,
      showBarUnprompted: false,
      voiceWithoutPushToTalk: true,
    },
    gaming: {
      facts: { lowResource: true },
      animations: false,
      warmHelpers: false,
      proactiveChecks: false,
      takeFocus: false,
      movePointer: false,
      showOverFullScreen: false,
      showBarUnprompted: false,
      voiceWithoutPushToTalk: false,
    },
  };
  assert.deepEqual(Object.keys(expect), [...modes]);
  for (const [name, { facts, ...allowed }] of Object.entries(expect)) {
    const decision = decide(facts);
    assert.equal(decision.mode, name);
    assert.deepEqual(Object.keys(allowed).sort(), [...permissions].sort());
    for (const key of permissions)
      assert.equal(decision[key], allowed[key], `${name}.${key}`);
    assert.ok(Object.isFrozen(decision));
  }
});

test("idle has no animation and background never takes focus, moves the pointer or covers a full-screen app", () => {
  for (const facts of [{}, { barVisible: true }])
    assert.equal(decide(facts).animations, false);
  const background = decide({ voice: true });
  assert.equal(background.mode, "background");
  assert.equal(background.takeFocus, false);
  assert.equal(background.movePointer, false);
  assert.equal(background.showOverFullScreen, false);
});

test("a full-screen exclusive app in front means gaming, as the setting does", () => {
  for (const facts of [
    { fullScreen: true },
    { lowResource: true },
    { fullScreen: true, voice: true, barVisible: true },
    { lowResource: true, voice: true },
  ]) {
    const decision = decide(facts);
    assert.equal(decision.mode, "gaming", JSON.stringify(facts));
    assert.equal(decision.gaming, true);
    assert.equal(decision.voiceWithoutPushToTalk, false);
    assert.equal(decision.showBarUnprompted, false);
  }
});

test("a task the person asked for runs in gaming conditions, with the gaming limits kept", () => {
  const decision = decide({ task: true, fullScreen: true });
  assert.equal(decision.mode, "active");
  assert.equal(decision.gaming, true);
  assert.equal(decision.takeFocus, true);
  assert.equal(decision.movePointer, true);
  assert.equal(decision.animations, false);
  assert.equal(decision.warmHelpers, false);
  assert.equal(decision.proactiveChecks, false);
  assert.equal(decision.voiceWithoutPushToTalk, false);
});

test("voice with the bar on screen is active", () => {
  assert.equal(mode({ voice: true, barVisible: true }), "active");
  assert.equal(mode({ voice: true }), "background");
  assert.equal(mode({ barVisible: true }), "idle");
});

test("only an exact true counts as a fact", () => {
  for (const value of [1, "true", {}, [], null, undefined])
    assert.equal(
      mode({
        task: value,
        voice: value,
        lowResource: value,
        fullScreen: value,
      }),
      "idle",
    );
  assert.equal(mode(), "idle");
});

test("the policy follows changes and reports each change of mode once", () => {
  const heard = [];
  const policy = createPolicy({
    onChange: (next, previous) => heard.push([previous.mode, next.mode]),
  });
  assert.equal(policy.mode, "idle");
  policy.update({ voice: true });
  assert.equal(policy.mode, "background");
  policy.update({ barVisible: true });
  assert.equal(policy.mode, "active");
  policy.update({ barVisible: true });
  policy.update({ task: true });
  assert.equal(policy.mode, "active");
  policy.update({ fullScreen: true });
  assert.equal(policy.mode, "active");
  assert.equal(policy.allows("animations"), false);
  assert.equal(policy.allows("movePointer"), true);
  policy.update({ task: false });
  assert.equal(policy.mode, "gaming");
  policy.update({ fullScreen: false, voice: false });
  assert.equal(policy.mode, "idle");
  assert.deepEqual(heard, [
    ["idle", "background"],
    ["background", "active"],
    ["active", "gaming"],
    ["gaming", "idle"],
  ]);
  assert.equal(policy.allows("nonsense"), false);
  assert.equal(policy.current.mode, "idle");
});

test("a throwing listener can't break the policy", () => {
  const policy = createPolicy({
    onChange: () => {
      throw new Error("boom");
    },
  });
  assert.equal(policy.update({ task: true }).mode, "active");
  assert.equal(policy.mode, "active");
});

test("every kind of child process is ended on quit", async () => {
  assert.deepEqual([...kinds].sort(), [
    "claude",
    "claude-spare",
    "desktop-helper",
    "device-changer",
    "device-helper",
    "device-tier2",
    "mcp",
    "model-client",
    "ocr-worker",
    "on-device",
    "recording",
    "speech",
    "windows-helper",
  ]);
  const registry = createRegistry();
  const ended = [];
  for (const kind of kinds) registry.own(kind, () => ended.push(kind));
  assert.deepEqual(registry.list(), [...kinds]);
  const report = await registry.closeAll();
  assert.deepEqual(ended, [...kinds].reverse());
  assert.deepEqual(report.stopped, [...kinds].reverse());
  assert.deepEqual(report.failed, []);
  assert.deepEqual(registry.list(), []);
  assert.equal(registry.closed, true);
});

test("every kind main.js owns is listed in kinds, and every listed kind is owned", () => {
  const source = fs.readFileSync(
    path.join(__dirname, "..", "app", "main.js"),
    "utf8",
  );
  const owned = new Set(
    [...source.matchAll(/resources\.own\(\s*"([^"]+)"/g)].map((m) => m[1]),
  );
  assert.ok(owned.size >= 7);
  assert.deepEqual([...owned].sort(), [...kinds].sort());
});

test("closeAll calls each stop exactly once, however often it is called", async () => {
  const registry = createRegistry();
  let calls = 0;
  registry.own("speech", () => calls++);
  const [a, b] = await Promise.all([registry.closeAll(), registry.closeAll()]);
  const c = await registry.closeAll();
  assert.equal(calls, 1);
  assert.equal(a, b);
  assert.equal(a, c);
});

test("closeAll keeps going after a stop that throws or rejects, and reports it without its message", async () => {
  const registry = createRegistry();
  const ended = [];
  registry.own("speech", () => ended.push("speech"));
  registry.own("claude", () => {
    throw new Error("secret detail");
  });
  registry.own("ocr-worker", async () => {
    throw new Error("secret detail");
  });
  registry.own("windows-helper", () => ended.push("windows-helper"));
  const report = await registry.closeAll();
  assert.deepEqual(ended, ["windows-helper", "speech"]);
  assert.deepEqual(report.stopped, ["windows-helper", "speech"]);
  assert.deepEqual(report.failed, [
    { kind: "ocr-worker", reason: "failed" },
    { kind: "claude", reason: "failed" },
  ]);
  assert.ok(!JSON.stringify(report).includes("secret"));
});

test("an async stop is awaited, and one that hangs times out without holding the rest", async () => {
  const registry = createRegistry({ timeout: 30 });
  const ended = [];
  registry.own("speech", async () => {
    await new Promise((resolve) => setTimeout(resolve, 5));
    ended.push("speech");
  });
  registry.own("claude", () => new Promise(() => {}));
  registry.own("ocr-worker", () => ended.push("ocr-worker"));
  const began = Date.now();
  const report = await registry.closeAll();
  assert.ok(Date.now() - began < 1000);
  assert.deepEqual(ended, ["ocr-worker", "speech"]);
  assert.deepEqual(report.stopped, ["ocr-worker", "speech"]);
  assert.deepEqual(report.failed, [{ kind: "claude", reason: "timeout" }]);
});

// Third review, item 3: in will-quit the process can exit before a later
// stop is reached, so every stop is called in the first tick.
test("closeAll calls every stop synchronously, newest first, before it returns", () => {
  const registry = createRegistry({ timeout: 20 });
  const ended = [];
  registry.own("speech", () => ended.push("speech"));
  registry.own("claude", () => {
    ended.push("claude");
    return new Promise(() => {});
  });
  registry.own("windows-helper", async () => {
    ended.push("windows-helper");
    await new Promise(() => {});
  });
  registry.own("ocr-worker", () => {
    ended.push("ocr-worker");
    throw new Error("x");
  });
  const closing = registry.closeAll();
  assert.deepEqual(ended, ["ocr-worker", "windows-helper", "claude", "speech"]);
  assert.ok(closing instanceof Promise);
  return closing.then((report) => {
    assert.deepEqual(report.stopped, ["speech"]);
    assert.deepEqual(report.failed, [
      { kind: "ocr-worker", reason: "failed" },
      { kind: "windows-helper", reason: "timeout" },
      { kind: "claude", reason: "timeout" },
    ]);
  });
});

test("hanging stops time out together, not one after another", async () => {
  const registry = createRegistry({ timeout: 150 });
  for (const kind of ["speech", "claude", "windows-helper", "ocr-worker"])
    registry.own(kind, () => new Promise(() => {}));
  const began = Date.now();
  const report = await registry.closeAll();
  const took = Date.now() - began;
  assert.equal(report.failed.length, 4);
  // One after another would take at least 600 ms.
  assert.ok(took < 450, `${took} ms`);
});

test("a stop that rejects after its timeout raises no unhandled rejection", async () => {
  const unhandled = [];
  const listen = (e) => unhandled.push(e);
  process.on("unhandledRejection", listen);
  try {
    const registry = createRegistry({ timeout: 5 });
    registry.own(
      "claude",
      () =>
        new Promise((_, reject) =>
          setTimeout(() => reject(new Error("late")), 20),
        ),
    );
    const report = await registry.closeAll();
    assert.deepEqual(report.failed, [{ kind: "claude", reason: "timeout" }]);
    await new Promise((resolve) => setTimeout(resolve, 40));
    assert.deepEqual(unhandled, []);
  } finally {
    process.off("unhandledRejection", listen);
  }
});

test("a disposer forgets a resource without stopping it", async () => {
  const registry = createRegistry();
  const ended = [];
  const forget = registry.own("speech", () => ended.push("speech"));
  registry.own("claude", () => ended.push("claude"));
  assert.equal(forget(), true);
  assert.equal(forget(), false);
  assert.deepEqual(registry.list(), ["claude"]);
  await registry.closeAll();
  assert.deepEqual(ended, ["claude"]);
});

test("a resource owned while quitting is ended straight away", async () => {
  const registry = createRegistry();
  const ended = [];
  registry.own("speech", () => ended.push("speech"));
  const closing = registry.closeAll();
  const late = registry.own("claude", () => ended.push("claude"));
  await closing;
  registry.own("ocr-worker", () => ended.push("ocr-worker"));
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(ended.sort(), ["claude", "ocr-worker", "speech"]);
  assert.equal(late(), false);
  assert.deepEqual(registry.list(), []);
});

test("own() refuses a resource without a kind or a stop function", () => {
  const registry = createRegistry();
  assert.throws(() => registry.own("", () => {}), TypeError);
  assert.throws(() => registry.own("speech"), TypeError);
  assert.throws(() => registry.own(undefined, () => {}), TypeError);
});

test("the module has no Electron or child_process import", () => {
  const text = fs.readFileSync(
    path.join(__dirname, "..", "app", "resources.js"),
    "utf8",
  );
  assert.ok(!/require\(/.test(text));
});
