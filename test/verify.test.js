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

test("type: a field without the text fails", async () => {
  const step = { action: "type", text: "hello" };
  let value = "";
  const facts = { changed: true, fieldValue: () => value };
  const before = await capture(step, facts);
  value = "help";
  const r = await verify(step, { before, facts });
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
    ["verified", "failed", "unverified", "failed", "failed"],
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

test("type: a field that doesn't hold the text after the step fails", async () => {
  const { result } = await typed("hello", "", "help", { changed: true });
  assert.equal(result.verdict, "failed");
});

test("type: unreadable before or after is unverified", async () => {
  const before = await typed("hi", null, "hi");
  assert.equal(before.result.verdict, "unverified");
  const after = await typed("hi", "", null);
  assert.equal(after.result.verdict, "unverified");
});

test("capture keeps only a count and a length, never the value", async () => {
  const secret = "correct horse";
  const { captured } = await typed("horse", secret, secret + " horse");
  assert.deepEqual(captured, { field: { count: 1, length: 13 } });
  assert.doesNotMatch(JSON.stringify(captured), /horse|correct/);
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
  const dir = mkdtempSync(join(tmpdir(), "skyfall-verify-"));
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
