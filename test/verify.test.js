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
  // Review fix 7: Calculator is a Store app hosted by another process, so it
  // can't fail on the process name; Notepad owns its window.
  const r = await verify(
    { action: "open", text: "notes" },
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
  // "ms-settings:" opens some process Aether can't predict.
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

// Review fix 6: typing is only verified against a capture() from before the
// step, so these read the field before and after.
test("type: the field containing the text is verified", async () => {
  const step = { action: "type", text: "line one\nline two" };
  let value = "before  after";
  const facts = { fieldValue: () => value };
  const before = await capture(step, facts);
  value = "before line one\r\nline two after";
  const r = await verify(step, { before, facts });
  assert.equal(r.verdict, "verified");
});

// Second review, item 2: this used to assert that "" -> "help" fails. A field
// that changed may have taken the typing in another form (auto-capitalise,
// autocorrect), so failing it made recovery type the text twice. Only a field
// that didn't change at all fails now.
test("type: a field without the text that didn't change fails", async () => {
  const step = { action: "type", text: "hello" };
  let value = "";
  // Fourth review: "failed" needs the same known field before and after.
  const facts = {
    changed: true,
    fieldValue: () => value,
    fieldId: () => "box",
  };
  const before = await capture(step, facts);
  value = "help";
  const r = await verify(step, { before, facts });
  assert.equal(r.verdict, "unverified");
  value = "";
  const still = await capture(step, facts);
  assert.equal(
    (await verify(step, { before: still, facts })).verdict,
    "failed",
  );
});

// Lead's follow-up to the third review: this used to assert "unverified"
// even when pixels changed. An unreadable field now falls back like any
// other action: changed with a pixel change, unverified without.
test("type: an unreadable field falls back to the pixel check, never verified", async () => {
  for (const fieldValue of [undefined, () => null, throws, () => 42])
    for (const [changed, want] of [
      [true, "changed"],
      [() => true, "changed"],
      [false, "unverified"],
      [undefined, "unverified"],
    ]) {
      const r = await verify(
        { action: "type", text: "hello" },
        { facts: { changed, fieldValue } },
      );
      assert.equal(r.verdict, want);
    }
});

test("type: unreadable before or after falls back to the pixel check", async () => {
  const step = { action: "type", text: "hello" };
  for (const [changed, want] of [
    [true, "changed"],
    [false, "unverified"],
  ]) {
    // Readable after, but no capture from before.
    const facts = { changed, fieldValue: () => "hello" };
    assert.equal((await verify(step, { facts })).verdict, want);
    assert.equal((await verify(step, { before: {}, facts })).verdict, want);
    // Readable before, unreadable after.
    let value = "";
    const live = { changed, fieldValue: () => value };
    const before = await capture(step, live);
    value = null;
    assert.equal((await verify(step, { before, facts: live })).verdict, want);
  }
  // A press without a structured fact follows the same fallback.
  const press = { action: "press", text: "enter" };
  assert.equal(
    (await verify(press, { facts: { changed: true } })).verdict,
    "changed",
  );
  assert.equal((await verify(press, { facts: {} })).verdict, "unverified");
});

test("type: a readable field decides, and pixels never upgrade it", async () => {
  // Fourth review: "failed" needs the same known field before and after.
  const changed = { changed: true, fieldId: () => "box" };
  assert.equal(
    (await typed("hello", "", "", changed)).result.verdict,
    "failed",
  );
  assert.equal(
    (await typed("hello", "hello", "hello", changed)).result.verdict,
    "unverified",
  );
  assert.equal(
    (await typed("HELLO", "abcde", "hello", changed)).result.verdict,
    "unverified",
  );
  assert.equal(
    (await typed("hello", "", "hello", changed)).result.verdict,
    "verified",
  );
});

test("reasons never repeat the text, the value, the window or the path", async () => {
  const secret = "s3cret-words";
  const typeStep = { action: "type", text: secret };
  const empty = await capture(typeStep, { fieldValue: () => "" });
  const already = await capture(typeStep, { fieldValue: () => secret });
  const results = [
    await verify(typeStep, {
      before: empty,
      facts: { fieldValue: () => secret },
    }),
    await verify(typeStep, {
      before: empty,
      facts: { fieldValue: () => "other " + secret.slice(1) },
    }),
    await verify(typeStep, {
      before: already,
      facts: { fieldValue: () => secret },
    }),
    await verify(
      { action: "press", text: "alt+tab" },
      { expect: { window: secret }, facts: { frontWindow: () => "x" } },
    ),
    await verify(
      { action: "press", text: "primary+s" },
      {
        startedAt: 1,
        expect: { file: "/home/" + secret },
        facts: { platform: "linux", fileStat: () => ({ exists: false }) },
      },
    ),
  ];
  assert.deepEqual(
    results.map((r) => r.verdict),
    // The second used to read "failed": the field changed without the text,
    // which is "unverified" since the second review (item 2).
    ["verified", "unverified", "unverified", "failed", "failed"],
  );
  for (const r of results) assert.doesNotMatch(r.reason, /s3cret|ecret/);
});

test("save: a file written after the start is verified", async () => {
  const seen = [];
  const r = await verify(
    { action: "press", text: "primary+s" },
    {
      startedAt: 1000,
      expect: { file: "C:\\notes.txt" },
      // Review fix 6b: absolute path, regular file.
      facts: {
        platform: "win32",
        fileStat: (path) => (
          seen.push(path),
          { exists: true, isFile: true, mtimeMs: 1500 }
        ),
      },
    },
  );
  assert.equal(r.verdict, "verified");
  assert.deepEqual(seen, ["C:\\notes.txt"]);
});

// Third review, item 2: a time far in the future proves nothing.
test("save: an mtime more than two minutes after now is unverified", async () => {
  const at = (mtimeMs, now) =>
    verify(
      { action: "press", text: "primary+s" },
      {
        startedAt: 1000,
        expect: { file: "C:\\notes.txt" },
        facts: {
          platform: "win32",
          now: () => now,
          fileStat: () => ({ exists: true, isFile: true, mtimeMs }),
        },
      },
    );
  assert.equal((await at(1000 + 3 * 60_000, 2000)).verdict, "unverified");
  assert.equal((await at(1e15, 2000)).verdict, "unverified");
  assert.equal((await at(2000 + 119_000, 2000)).verdict, "verified");
  assert.equal((await at(1500, 2000)).verdict, "verified");
  // Without a now fact, the real clock is used.
  const real = await verify(
    { action: "press", text: "primary+s" },
    {
      startedAt: 1000,
      expect: { file: "C:\\notes.txt" },
      facts: {
        platform: "win32",
        fileStat: () => ({
          exists: true,
          isFile: true,
          mtimeMs: Date.now() + 10 * 60_000,
        }),
      },
    },
  );
  assert.equal(real.verdict, "unverified");
});

test("save: a missing or older file fails", async () => {
  // Review fixes 6b and 7b: an absolute path, and "older" now means more than
  // 2.5 s before the start (999 vs 1000 is unverified, tested below).
  const run = (stat) =>
    verify(
      { action: "press", text: "primary+s" },
      {
        startedAt: 10_000,
        expect: { file: "/tmp/a.txt" },
        facts: { platform: "linux", changed: true, fileStat: () => stat },
      },
    );
  assert.equal((await run({ exists: false })).verdict, "failed");
  assert.equal(
    (await run({ exists: true, isFile: true, mtimeMs: 999 })).verdict,
    "failed",
  );
});

test("save: no file fact or no start time is never verified", async () => {
  const step = { action: "press", text: "primary+s" };
  const expect = { file: "/tmp/a.txt" };
  for (const fileStat of [undefined, () => null, throws, () => ({})]) {
    const r = await verify(step, {
      startedAt: 1000,
      expect,
      facts: { platform: "linux", changed: true, fileStat },
    });
    assert.equal(r.verdict, "changed");
  }
  const noTime = await verify(step, {
    startedAt: 1000,
    expect,
    facts: {
      platform: "linux",
      fileStat: () => ({ exists: true, isFile: true }),
    },
  });
  assert.equal(noTime.verdict, "unverified");
  const noStart = await verify(step, {
    expect,
    facts: {
      platform: "linux",
      fileStat: () => ({ exists: true, isFile: true, mtimeMs: 5 }),
    },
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

test("capture reads nothing for actions it doesn't check", async () => {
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
    "editing",
    "scrollPosition",
    "changed",
  ];
  for (const key of called) assert.ok(allowed.includes(key), key);
});

test("factsFor reads files from disk and leaves unreadable facts out", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "aether-verify-"));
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
  // A relative path is never resolved against the working folder.
  assert.equal(await facts.fileStat("saved.txt"), null);
  // The platform label is for app identity; the disk is this machine's.
  assert.equal(facts.filePlatform, process.platform);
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

// Review fixes (Phase 1B-3): facts that don't prove the outcome never give
// "verified", and facts that don't prove a failure never give "failed".

async function typed(text, before, after, extra = {}) {
  const step = { action: "type", text };
  let value = before;
  const facts = { fieldValue: () => value, ...extra };
  const captured = await capture(step, facts);
  value = after;
  return { result: await verify(step, { before: captured, facts }), captured };
}

test("type: text that was already in the field isn't proof", async () => {
  const { result } = await typed("a", "banana", "banana");
  assert.notEqual(result.verdict, "verified");
  assert.equal(result.verdict, "unverified");
  const added = await typed("a", "banana", "bananaa");
  assert.equal(added.result.verdict, "verified");
});

test("type: without a capture from before the step it is unverified", async () => {
  const r = await verify(
    { action: "type", text: "hello" },
    { facts: { fieldValue: () => "hello" } },
  );
  assert.equal(r.verdict, "unverified");
  const empty = await verify(
    { action: "type", text: "hello" },
    { before: {}, facts: { fieldValue: () => "hello" } },
  );
  assert.equal(empty.verdict, "unverified");
});

test("type: the field growing by the text and holding it is verified", async () => {
  // Typed into the middle: the count of the text stays the same.
  const { result } = await typed("aba", "aba", "aababa");
  assert.equal(result.verdict, "verified");
});

// Second review, item 2: this used to expect "failed" for "" -> "help".
test("type: a field that changed without holding the text is unverified", async () => {
  const { result } = await typed("hello", "", "help", { changed: true });
  assert.equal(result.verdict, "unverified");
  const same = await typed("hello", "abc", "abc", {
    changed: true,
    fieldId: () => "box",
  });
  assert.equal(same.result.verdict, "failed");
});

test("type: a field that transformed the text is unverified, not failed", async () => {
  for (const [before, after] of [
    ["", "Hello"],
    ["Dear Sam, ", "Dear Sam, Hello"],
    ["", "hellp"],
    ["", "h e l l o"],
  ]) {
    const { result } = await typed("hello", before, after, { changed: true });
    assert.equal(result.verdict, "unverified", after);
  }
});

test("type: only an unchanged field fails, and text already there isn't proof", async () => {
  // Same length and count, text absent, same field: nothing was typed.
  // Fourth review: that needs a known field identity (fieldId).
  const box = { fieldId: () => "box" };
  assert.equal((await typed("hello", "", "", box)).result.verdict, "failed");
  assert.equal(
    (await typed("hello", "abc", "abc", box)).result.verdict,
    "failed",
  );
  // Same length and count, text present: it may have replaced a selection
  // of the same words, so Aether can't tell.
  assert.equal(
    (await typed("hello", "hello", "hello")).result.verdict,
    "unverified",
  );
});

// Second review, item 4: the desktop shell is in front whenever the desktop is.
test("open: a folder on macOS is never verified from Finder alone", async () => {
  for (const text of ["files", "downloads", "documents", "desktop"])
    for (const changed of [true, false]) {
      const r = await verify(
        { action: "open", text },
        {
          facts: {
            platform: "darwin",
            changed,
            frontApp: () => ({
              id: "com.apple.finder",
              name: "Finder",
              file: "Finder.app",
            }),
          },
        },
      );
      assert.equal(r.verdict, changed ? "changed" : "unverified", text);
    }
  // Another app in front isn't proof the folder didn't open either.
  const other = await verify(
    { action: "open", text: "downloads" },
    {
      facts: {
        platform: "darwin",
        frontApp: () => ({ id: "com.apple.Safari", file: "Safari.app" }),
      },
    },
  );
  assert.equal(other.verdict, "unverified");
});

test("open: the shell rule holds however expect.app names the shell", async () => {
  const cases = [
    ["win32", { file: "explorer.exe" }, { id: "explorer.exe" }],
    [
      "win32",
      { file: "EXPLORER.EXE" },
      { id: "explorer.exe", file: "explorer.exe" },
    ],
    ["win32", { name: "explorer" }, { id: "explorer.exe", name: "explorer" }],
    ["win32", { id: "Explorer.EXE" }, { id: "explorer.exe" }],
    ["darwin", { file: "Finder.app" }, { file: "Finder.app" }],
    ["darwin", { id: "com.apple.finder" }, { id: "com.apple.finder" }],
    ["darwin", { name: "Finder" }, { name: "Finder" }],
  ];
  for (const [platform, app, front] of cases) {
    const r = await verify(
      { action: "open", text: "downloads" },
      { expect: { app }, facts: { platform, frontApp: () => front } },
    );
    assert.equal(r.verdict, "unverified", JSON.stringify(app));
  }
});

test("type: unreadable before or after is unverified", async () => {
  const before = await typed("hi", null, "hi");
  assert.equal(before.result.verdict, "unverified");
  const after = await typed("hi", "", null);
  assert.equal(after.result.verdict, "unverified");
});

// Third review, item 1: capture now also keeps a keyed hash of the value
// (this used to pin exactly { count, length }).
test("capture keeps a count, a length and a keyed hash, never the value", async () => {
  const { createHash } = require("node:crypto");
  const secret = "correct horse";
  const { captured } = await typed("horse", secret, secret + " horse");
  assert.deepEqual(Object.keys(captured.field).sort(), [
    "count",
    "hash",
    "length",
  ]);
  assert.equal(captured.field.count, 1);
  assert.equal(captured.field.length, 13);
  assert.match(captured.field.hash, /^[0-9a-f]{64}$/);
  assert.doesNotMatch(JSON.stringify(captured), /horse|correct/);
  // Keyed: not a plain hash anyone could recompute from a guess.
  for (const algorithm of ["sha256", "sha1", "md5"])
    assert.notEqual(
      captured.field.hash,
      createHash(algorithm).update(secret).digest("hex"),
    );
  // The same value gives the same hash within the process.
  const again = await typed("horse", secret, secret);
  assert.equal(again.captured.field.hash, captured.field.hash);
});

test("type: a field that changed at the same length and count is unverified, not failed", async () => {
  // All of "abcde" selected, "HELLO" typed into a field that lower-cases.
  const { result } = await typed("HELLO", "abcde", "hello");
  assert.equal(result.verdict, "unverified");
  assert.equal(
    (await typed("hello", "world", "hellp")).result.verdict,
    "unverified",
  );
  // Only the very same value in the same known field fails.
  assert.equal(
    (await typed("HELLO", "abcde", "abcde", { fieldId: () => "box" })).result
      .verdict,
    "failed",
  );
  // A capture without a hash can't prove nothing changed.
  const step = { action: "type", text: "hello" };
  const r = await verify(step, {
    before: { field: { count: 0, length: 3 } },
    facts: { fieldValue: () => "abc" },
  });
  assert.equal(r.verdict, "unverified");
});

test("save: a directory at the path fails, a relative path is unverified", async () => {
  const step = { action: "press", text: "primary+s" };
  const dir = await verify(step, {
    startedAt: 1000,
    expect: { file: "/home/user/Documents" },
    facts: {
      platform: "linux",
      fileStat: () => ({ exists: true, isFile: false, mtimeMs: 2000 }),
    },
  });
  assert.equal(dir.verdict, "failed");
  for (const file of ["notes.txt", "./notes.txt", "Documents\\a.txt"]) {
    let asked = 0;
    const r = await verify(step, {
      startedAt: 1000,
      expect: { file },
      facts: {
        platform: "win32",
        changed: true,
        fileStat: () => (
          asked++,
          { exists: true, isFile: true, mtimeMs: 2000 }
        ),
      },
    });
    assert.equal(r.verdict, "unverified", file);
    assert.equal(asked, 0);
  }
  const unknownKind = await verify(step, {
    startedAt: 1000,
    expect: { file: "/tmp/a.txt" },
    facts: {
      platform: "linux",
      changed: true,
      fileStat: () => ({ exists: true, mtimeMs: 2000 }),
    },
  });
  assert.equal(unknownKind.verdict, "changed");
});

test("save: an mtime just before the start is unverified, not failed", async () => {
  const run = (mtimeMs) =>
    verify(
      { action: "press", text: "primary+s" },
      {
        startedAt: 10_000,
        expect: { file: "C:\\notes.txt" },
        facts: {
          platform: "win32",
          fileStat: () => ({ exists: true, isFile: true, mtimeMs }),
        },
      },
    );
  assert.equal((await run(10_000)).verdict, "verified");
  assert.equal((await run(9_999)).verdict, "unverified");
  assert.equal((await run(7_501)).verdict, "unverified");
  assert.equal((await run(7_500)).verdict, "failed");
  assert.equal((await run(1_000)).verdict, "failed");
});

test("open: a Store app hosted by another process is not failed", async () => {
  for (const id of ["ApplicationFrameHost.exe", "CalculatorApp.exe"]) {
    const r = await verify(
      { action: "open", text: "calculator" },
      { facts: { platform: "win32", changed: true, frontApp: () => ({ id }) } },
    );
    assert.equal(r.verdict, "changed", id);
  }
});

test("open: only apps known to own their window can fail", async () => {
  const chrome = await verify(
    { action: "open", text: "chrome" },
    { facts: { platform: "win32", frontApp: () => ({ id: "explorer.exe" }) } },
  );
  assert.equal(chrome.verdict, "failed");
  const edge = await verify(
    { action: "open", text: "edge" },
    {
      expect: { app: { id: "msedge.exe" } },
      facts: { platform: "win32", frontApp: () => ({ id: "chrome.exe" }) },
    },
  );
  assert.equal(edge.verdict, "failed");
  const other = await verify(
    { action: "open", text: "thing" },
    {
      expect: { app: { id: "thing.exe" } },
      facts: { platform: "win32", frontApp: () => ({ id: "chrome.exe" }) },
    },
  );
  assert.equal(other.verdict, "unverified");
});

test("open: a folder on Windows is never verified from explorer.exe alone", async () => {
  for (const text of ["files", "downloads", "documents"]) {
    for (const changed of [true, false]) {
      const r = await verify(
        { action: "open", text },
        {
          facts: {
            platform: "win32",
            changed,
            frontApp: () => ({ id: "explorer.exe" }),
          },
        },
      );
      assert.equal(r.verdict, changed ? "changed" : "unverified", text);
    }
  }
  const windowed = await verify(
    { action: "open", text: "downloads" },
    {
      expect: { window: 77 },
      facts: {
        platform: "win32",
        frontApp: () => ({ id: "explorer.exe" }),
        frontWindow: () => 77,
      },
    },
  );
  assert.equal(windowed.verdict, "verified");
  const elsewhere = await verify(
    { action: "open", text: "downloads" },
    {
      expect: { window: 77 },
      facts: {
        platform: "win32",
        changed: true,
        frontApp: () => ({ id: "explorer.exe" }),
        frontWindow: () => 78,
      },
    },
  );
  assert.equal(elsewhere.verdict, "changed");
});

test("factsFor: no window token on macOS, and files report whether they are files", async (t) => {
  const mac = factsFor({ platform: "darwin" });
  assert.equal(mac.frontWindow, undefined);
  assert.equal("frontWindow" in mac, false);
  const dir = mkdtempSync(join(tmpdir(), "aether-verify-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, "a.txt");
  writeFileSync(file, "x");
  const facts = factsFor({ platform: "linux" });
  assert.equal((await facts.fileStat(file)).isFile, true);
  assert.equal((await facts.fileStat(dir)).isFile, false);
  const r = await verify(
    { action: "press", text: "primary+s" },
    { startedAt: 0, expect: { file: dir }, facts },
  );
  assert.equal(r.verdict, "failed");
});

// Windows CI: factsFor({ platform: "linux" }) on a Windows host reads C:\ paths
// from the real disk. Both path styles are covered here without the disk.
test("saveFile judges a path by the rules of the disk the facts read", async () => {
  const step = { action: "press", text: "primary+s" };
  const fileStat = () => ({ exists: true, isFile: true, mtimeMs: 5000 });
  const check = (file, facts) =>
    verify(step, { startedAt: 1000, expect: { file }, facts });
  const win = "C:\\Users\\me\\Documents\\saved.txt";
  const unc = "\\\\server\\share\\saved.txt";
  const posix = "/home/me/saved.txt";
  for (const file of [win, unc]) {
    const onWindows = { platform: "linux", filePlatform: "win32", fileStat };
    assert.equal((await check(file, onWindows)).verdict, "verified", file);
    const onPosix = { platform: "win32", filePlatform: "linux", fileStat };
    assert.equal((await check(file, onPosix)).verdict, "unverified", file);
  }
  for (const filePlatform of ["linux", "darwin"]) {
    const facts = { platform: "win32", filePlatform, fileStat };
    assert.equal((await check(posix, facts)).verdict, "verified", filePlatform);
  }
  const winDisk = { platform: "darwin", filePlatform: "win32", fileStat };
  assert.equal((await check(posix, winDisk)).verdict, "unverified");
  assert.equal((await check("\\saved.txt", winDisk)).verdict, "unverified");
  assert.equal((await check("C:saved.txt", winDisk)).verdict, "unverified");
  // Without filePlatform the platform label decides, as before.
  assert.equal(
    (await check(win, { platform: "win32", fileStat })).verdict,
    "verified",
  );
  assert.equal(
    (await check(win, { platform: "linux", fileStat })).verdict,
    "unverified",
  );
});

// Fourth independent review: typing "failed" needs the same field before and
// after, and a just-opened app isn't "failed" yet.

test("type: an unchanged field without a known identity is never failed", async () => {
  for (const fieldId of [undefined, () => null, () => "", throws, () => 42]) {
    const extra = fieldId ? { fieldId } : {};
    for (const [before, after] of [
      ["", ""],
      ["abc", "abc"],
    ]) {
      const { result } = await typed("hello", before, after, extra);
      assert.equal(result.verdict, "unverified", `${before} ${fieldId}`);
      assert.match(result.reason, /same box/);
    }
  }
  // Known before, unknown after (or the reverse): still never failed.
  const step = { action: "type", text: "hello" };
  let id = "box";
  const facts = { fieldValue: () => "abc", fieldId: () => id };
  const before = await capture(step, facts);
  id = null;
  assert.equal((await verify(step, { before, facts })).verdict, "unverified");
  const blind = await capture(step, { fieldValue: () => "abc" });
  assert.equal(
    (
      await verify(step, {
        before: blind,
        facts: { ...facts, fieldId: () => "box" },
      })
    ).verdict,
    "unverified",
  );
});

test("type: focus moved to another field after sending is never failed", async () => {
  // The text went into the chat box and was sent; focus is now in an empty
  // search box whose value happens to hash like the box before.
  const step = { action: "type", text: "hello" };
  let id = "chat";
  const facts = { changed: true, fieldValue: () => "", fieldId: () => id };
  const before = await capture(step, facts);
  id = "search";
  const r = await verify(step, { before, facts });
  assert.equal(r.verdict, "unverified");
  assert.match(r.reason, /another text box/);
  assert.doesNotMatch(r.reason, /chat|search/);
  // Even text present in the other field isn't proof of the typing.
  let value = "";
  id = "chat";
  const live = { fieldValue: () => value, fieldId: () => id };
  const start = await capture(step, live);
  value = "hello";
  id = "search";
  assert.equal(
    (await verify(step, { before: start, facts: live })).verdict,
    "unverified",
  );
  // The same known field still decides as before.
  id = "chat";
  value = "";
  const same = await capture(step, live);
  assert.equal(
    (await verify(step, { before: same, facts: live })).verdict,
    "failed",
  );
  value = "hello";
  assert.equal(
    (await verify(step, { before: same, facts: live })).verdict,
    "verified",
  );
});

test("capture keeps only a keyed hash of the field identity", async () => {
  const { createHash } = require("node:crypto");
  const step = { action: "type", text: "hi" };
  const captured = await capture(step, {
    fieldValue: () => "",
    fieldId: () => "Password box Q",
  });
  assert.match(captured.field.id, /^[0-9a-f]{64}$/);
  assert.doesNotMatch(JSON.stringify(captured), /Password|box Q/);
  assert.notEqual(
    captured.field.id,
    createHash("sha256").update("Password box Q").digest("hex"),
  );
  const unknown = await capture(step, { fieldValue: () => "" });
  assert.equal("id" in unknown.field, false);
});

test("open: an app opened less than settleMs ago is not failed yet", async () => {
  const { settleMs } = require("../app/verify");
  assert.equal(typeof settleMs, "number");
  assert.ok(settleMs >= 1000 && settleMs <= 5000);
  const check = (startedAt, now) =>
    verify(
      { action: "open", text: "notes" },
      {
        startedAt,
        facts: {
          platform: "win32",
          now: () => now,
          frontApp: () => ({ id: "explorer.exe" }),
        },
      },
    );
  const early = await check(10_000, 10_000 + settleMs - 1);
  assert.equal(early.verdict, "unverified");
  assert.match(early.reason, /just opened/);
  assert.equal((await check(10_000, 10_000)).verdict, "unverified");
  assert.equal((await check(10_000, 10_000 + settleMs)).verdict, "failed");
  assert.equal((await check(10_000, 10_000 + 60_000)).verdict, "failed");
  // The right app in front is verified at once.
  const right = await verify(
    { action: "open", text: "notes" },
    {
      startedAt: 10_000,
      facts: {
        platform: "win32",
        now: () => 10_001,
        frontApp: () => ({ id: "notepad.exe" }),
      },
    },
  );
  assert.equal(right.verdict, "verified");
});
