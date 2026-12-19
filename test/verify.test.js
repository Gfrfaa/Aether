const test = require("node:test");
const assert = require("node:assert/strict");
const { mkdtempSync, writeFileSync, utimesSync, rmSync } = require("node:fs");
const { tmpdir } = require("node:os");
const { join } = require("node:path");
const { verify, capture, expectedApp, factsFor } = require("../app/verify");

const throws = () => {
  throw Error("unavailable");
};

test("open: the expected app in front is verified", async () => {
  const win = await verify(
    { action: "open", text: "notes" },
    { facts: { platform: "win32", frontApp: () => ({ id: "Notepad.exe" }) } },
  );
  assert.equal(win.verdict, "verified");
  const mac = await verify(
    { action: "open", text: "chrome" },
    {
      facts: {
        platform: "darwin",
        frontApp: async () => ({ id: "x", file: "Google Chrome.app" }),
      },
    },
  );
  assert.equal(mac.verdict, "verified");
});

test("open: another app in front fails, even when the screen changed", async () => {
  const r = await verify(
    { action: "open", text: "calculator" },
    {
      facts: {
        platform: "win32",
        changed: true,
        frontApp: () => ({ id: "explorer.exe" }),
      },
    },
  );
  assert.equal(r.verdict, "failed");
  assert.match(r.reason, /Another app/);
});

test("open: no front app fact gives changed or unverified, never verified", async () => {
  for (const frontApp of [undefined, () => null, throws]) {
    const changed = await verify(
      { action: "open", text: "notes" },
      { facts: { platform: "win32", changed: true, frontApp } },
    );
    assert.equal(changed.verdict, "changed");
    const still = await verify(
      { action: "open", text: "notes" },
      { facts: { platform: "win32", changed: false, frontApp } },
    );
    assert.equal(still.verdict, "unverified");
  }
});

test("open: an app the table can't name a process for is not verified", async () => {
  // "ms-settings:" opens some process SkyFall can't predict.
  const r = await verify(
    { action: "open", text: "settings" },
    {
      facts: {
        platform: "win32",
        changed: true,
        frontApp: () => ({ id: "SystemSettings.exe" }),
      },
    },
  );
  assert.equal(r.verdict, "changed");
  assert.equal(expectedApp("settings", "win32"), null);
  assert.equal(expectedApp("notes", "linux"), null);
  assert.equal(expectedApp("unknown", "darwin"), null);
  assert.deepEqual(expectedApp("downloads", "darwin"), { file: "Finder.app" });
  assert.deepEqual(expectedApp("calculator", "win32"), { id: "calc.exe" });
});

test("open: expect.app overrides the table", async () => {
  const r = await verify(
    { action: "open", text: "edge" },
    {
      expect: { app: { id: "msedge.exe" } },
      facts: { frontApp: () => ({ id: "MSEDGE.EXE" }) },
    },
  );
  assert.equal(r.verdict, "verified");
});

test("switch window: compares the foreground window token", async () => {
  const facts = { frontWindow: () => "w2" };
  const step = { action: "press", text: "alt+tab" };
  assert.equal(
    (await verify(step, { expect: { window: "w2" }, facts })).verdict,
    "verified",
  );
  assert.equal(
    (await verify(step, { expect: { window: "w1" }, facts })).verdict,
    "failed",
  );
  const unknown = await verify(step, {
    expect: { window: "w2" },
    facts: { frontWindow: () => null, changed: true },
  });
  assert.equal(unknown.verdict, "changed");
});

test("type: the field containing the text is verified", async () => {
  const r = await verify(
    { action: "type", text: "line one\nline two" },
    { facts: { fieldValue: () => "before line one\r\nline two after" } },
  );
  assert.equal(r.verdict, "verified");
});

test("type: a field without the text fails", async () => {
  const r = await verify(
    { action: "type", text: "hello" },
    { facts: { changed: true, fieldValue: () => "help" } },
  );
  assert.equal(r.verdict, "failed");
});

test("type: an unreadable field is unverified, even when pixels changed", async () => {
  for (const fieldValue of [undefined, () => null, throws, () => 42]) {
    const r = await verify(
      { action: "type", text: "hello" },
      { facts: { changed: true, fieldValue } },
    );
    assert.equal(r.verdict, "unverified");
  }
});

test("reasons never repeat the text, the value, the window or the path", async () => {
  const secret = "s3cret-words";
  const results = [
    await verify(
      { action: "type", text: secret },
      { facts: { fieldValue: () => secret } },
    ),
    await verify(
      { action: "type", text: secret },
      { facts: { fieldValue: () => "other " + secret.slice(1) } },
    ),
    await verify(
      { action: "press", text: "alt+tab" },
      { expect: { window: secret }, facts: { frontWindow: () => "x" } },
    ),
    await verify(
      { action: "press", text: "primary+s" },
      {
        startedAt: 1,
        expect: { file: "/home/" + secret },
        facts: { fileStat: () => ({ exists: false }) },
      },
    ),
  ];
  for (const r of results) assert.doesNotMatch(r.reason, /s3cret|ecret/);
});

test("save: a file written after the start is verified", async () => {
  const seen = [];
  const r = await verify(
    { action: "press", text: "primary+s" },
    {
      startedAt: 1000,
      expect: { file: "C:\\notes.txt" },
      facts: {
        fileStat: (path) => (seen.push(path), { exists: true, mtimeMs: 1500 }),
      },
    },
  );
  assert.equal(r.verdict, "verified");
  assert.deepEqual(seen, ["C:\\notes.txt"]);
});

test("save: a missing or older file fails", async () => {
  const run = (stat) =>
    verify(
      { action: "press", text: "primary+s" },
      {
        startedAt: 1000,
        expect: { file: "a.txt" },
        facts: { changed: true, fileStat: () => stat },
      },
    );
  assert.equal((await run({ exists: false })).verdict, "failed");
  assert.equal((await run({ exists: true, mtimeMs: 999 })).verdict, "failed");
});

test("save: no file fact or no start time is never verified", async () => {
  const step = { action: "press", text: "primary+s" };
  const expect = { file: "a.txt" };
  for (const fileStat of [undefined, () => null, throws, () => ({})]) {
    const r = await verify(step, {
      startedAt: 1000,
      expect,
      facts: { changed: true, fileStat },
    });
    assert.equal(r.verdict, "changed");
  }
  const noTime = await verify(step, {
    startedAt: 1000,
    expect,
    facts: { fileStat: () => ({ exists: true }) },
  });
  assert.equal(noTime.verdict, "unverified");
  const noStart = await verify(step, {
    expect,
    facts: { fileStat: () => ({ exists: true, mtimeMs: 5 }) },
  });
  assert.equal(noStart.verdict, "unverified");
});

test("scroll: a moved position is verified, an unmoved one fails", async () => {
  const step = { action: "scroll", dy: 300 };
  let at = 10;
  const facts = { scrollPosition: () => at };
  const before = await capture(step, facts);
  at = 40;
  assert.equal((await verify(step, { before, facts })).verdict, "verified");
  const same = await capture(step, facts);
  assert.equal(
    (await verify(step, { before: same, facts: { ...facts, changed: true } }))
      .verdict,
    "failed",
  );
  const xy = { scrollPosition: () => ({ x: 0, y: 5 }) };
  const start = await capture(step, xy);
  const moved = await verify(step, {
    before: start,
    facts: { scrollPosition: () => ({ x: 3, y: 5 }) },
  });
  assert.equal(moved.verdict, "verified");
});

test("scroll: without a position it falls back to the pixel check as changed", async () => {
  const step = { action: "scroll", dy: -200 };
  for (const scrollPosition of [undefined, () => null, throws]) {
    const facts = { scrollPosition };
    const before = await capture(step, facts);
    assert.equal(
      (await verify(step, { before, facts: { ...facts, changed: true } }))
        .verdict,
      "changed",
    );
    assert.equal(
      (await verify(step, { before, facts: { ...facts, changed: false } }))
        .verdict,
      "unverified",
    );
  }
  // Readable after but not before is still unknown.
  const late = await verify(step, {
    before: {},
    facts: { scrollPosition: () => 5, changed: true },
  });
  assert.equal(late.verdict, "changed");
});

test("capture only reads for scrolling", async () => {
  let reads = 0;
  const facts = { scrollPosition: () => ++reads };
  assert.deepEqual(await capture({ action: "click" }, facts), {});
  assert.equal(reads, 0);
});

test("other actions are changed or unverified, never verified", async () => {
  for (const action of ["click", "press", "move", "wait", "double_click"]) {
    for (const changed of [true, () => true]) {
      const r = await verify({ action }, { facts: { changed } });
      assert.equal(r.verdict, "changed");
    }
    for (const changed of [false, undefined, throws, () => "yes"]) {
      const r = await verify({ action }, { facts: { changed } });
      assert.equal(r.verdict, "unverified");
    }
  }
  assert.equal((await verify(null)).verdict, "unverified");
  assert.equal((await verify({ action: "click" })).verdict, "unverified");
});

test("a pixel change alone never yields verified", async () => {
  const facts = { platform: "linux", changed: true };
  const steps = [
    [{ action: "open", text: "notes" }, {}],
    [{ action: "type", text: "hi" }, {}],
    [{ action: "scroll", dy: 100 }, {}],
    [{ action: "press", text: "alt+tab" }, { window: "w" }],
    [{ action: "press", text: "primary+s" }, { file: "a" }],
    [{ action: "click", x: 1, y: 1 }, {}],
  ];
  for (const [step, expect] of steps) {
    const r = await verify(step, { startedAt: 1, expect, facts });
    assert.notEqual(r.verdict, "verified", step.action);
    assert.ok(typeof r.reason === "string" && r.reason.length > 0);
  }
});

test("the verifier never calls anything but fact readers", async () => {
  // Facts carrying input methods are ignored: only the documented readers run.
  const called = [];
  const facts = new Proxy(
    { frontApp: () => ({ id: "notepad.exe" }), platform: "win32" },
    {
      get(target, key) {
        if (typeof key === "string") called.push(key);
        return target[key];
      },
    },
  );
  await verify({ action: "open", text: "notes" }, { facts });
  await verify({ action: "click" }, { facts });
  const allowed = [
    "platform",
    "frontApp",
    "frontWindow",
    "fileStat",
    "fieldValue",
    "scrollPosition",
    "changed",
  ];
  for (const key of called) assert.ok(allowed.includes(key), key);
});

test("factsFor reads files from disk and leaves unreadable facts out", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "skyfall-verify-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, "saved.txt");
  writeFileSync(file, "x");
  utimesSync(file, 2000, 2000);
  const facts = factsFor({ platform: "linux", changed: false });
  assert.equal(facts.fieldValue, undefined);
  assert.equal(facts.scrollPosition, undefined);
  assert.equal(facts.frontWindow, undefined);
  assert.equal(facts.frontApp(), null);
  assert.deepEqual(await facts.fileStat(join(dir, "missing")), {
    exists: false,
  });
  assert.equal(await facts.fileStat(""), null);
  const step = { action: "press", text: "primary+s" };
  const newer = await verify(step, {
    startedAt: 1_000_000,
    expect: { file },
    facts,
  });
  assert.equal(newer.verdict, "verified");
  const older = await verify(step, {
    startedAt: 3_000_000,
    expect: { file },
    facts,
  });
  assert.equal(older.verdict, "failed");
});
