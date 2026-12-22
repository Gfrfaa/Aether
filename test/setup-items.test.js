// S-SETUP: the Setup page's items, links and downloads (app/setup-items.js).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const items = require("../app/setup-items");
const { model, total } = require("../app/on-device");
const read = (...p) =>
  fs.readFileSync(path.join(__dirname, "..", ...p), "utf8");

const ready = {
  claude: "ready",
  microphone: "ready",
  whisper: "base",
  platform: "win32",
  device: {
    supported: true,
    state: "idle",
    done: 0,
    total,
    memory: 16,
    storage: 100,
    needs: { memory: 8, storage: 3 },
  },
};
const rows = (facts = {}) =>
  Object.fromEntries(
    items.build({ ...ready, ...facts }).map((row) => [row.id, row]),
  );

test("links are a fixed list of https pages and Windows settings pages", () => {
  assert.ok(Object.isFrozen(items.links));
  for (const [id, { url }] of Object.entries(items.links))
    assert.match(url, /^(https:\/\/[a-z.-]+\/[^\s]*|ms-settings:[a-z-]+)$/, id);
  assert.equal(items.linkFor("ollama").url, "https://ollama.com/download");
  for (const bad of ["nope", "__proto__", "constructor", "", 5, null, {}, []])
    assert.throws(() => items.linkFor(bad), /isn’t a setup link/);
  // Nothing in the module builds an address from text it is given.
  assert.doesNotMatch(read("app", "setup-items.js"), /\$\{|\+ *(url|id|text)/);
});

test("every row is done, missing, optional, not available yet or a download state", () => {
  const states = new Set([
    "done",
    "missing",
    "optional",
    "unavailable",
    "getting",
    "checking",
    "cancelled",
    "failed",
  ]);
  for (const row of items.build(ready)) {
    assert.ok(states.has(row.state), row.id + " " + row.state);
    assert.ok(row.title && row.detail, row.id);
    if (row.link) assert.ok(items.links[row.link], row.id);
  }
});

test("Claude Code, microphone and Whisper show what was found", () => {
  assert.equal(rows().claude.state, "done");
  assert.equal(rows({ claude: "notInstalled" }).claude.state, "missing");
  assert.equal(rows({ claude: "notInstalled" }).claude.action, "claudeInstall");
  assert.equal(rows({ microphone: "settings" }).microphone.state, "missing");
  assert.equal(rows().microphone.state, "done");
  assert.equal(rows().speech.state, "done");
  assert.match(rows().speech.detail, /base/);
});

test("each row has its own title, so no model is listed twice", () => {
  const titles = items.build(ready).map((r) => r.title);
  assert.deepEqual(titles, [...new Set(titles)]);
});

test("a model whose file is not pinned has no download, only a page", () => {
  for (const id of ["speechMore", "backup"]) {
    const row = rows()[id];
    assert.ok(row, id);
    assert.notEqual(row.action, "download", id);
    assert.ok(["unavailable", "optional"].includes(row.state), id);
  }
  assert.equal(rows().speechMore.state, "unavailable");
  assert.equal(rows().backup.link, "backupBrain");
  // Only rows backed by a pinned file may offer Download.
  const downloads = items.build(ready).filter((r) => r.action === "download");
  assert.deepEqual(
    downloads.map((r) => r.id),
    ["eyes"],
  );
  assert.ok(model.files.every((f) => f.digest && f.size));
  assert.equal(downloads[0].size, total);
});

test("the pinned eyes model shows its size, progress, cancel and failure", () => {
  assert.equal(rows().eyes.state, "missing");
  assert.equal(rows().eyes.size, total);
  const device = (state, done = 0) => ({ ...ready.device, state, done });
  assert.equal(rows({ device: device("getting", 5) }).eyes.state, "getting");
  assert.equal(rows({ device: device("getting", 5) }).eyes.action, "cancel");
  assert.equal(
    rows({ device: device("checking", total) }).eyes.state,
    "checking",
  );
  assert.equal(rows({ device: device("idle", 5) }).eyes.state, "cancelled");
  for (const kind of ["failed", "stopped", "changed", "space"]) {
    const row = rows({ device: device(kind, 5) }).eyes;
    assert.equal(row.state, "failed", kind);
    assert.equal(row.action, "download");
  }
  assert.match(
    rows({ device: device("changed") }).eyes.detail,
    /threw it away/,
  );
  assert.match(rows({ device: device("space") }).eyes.detail, /space/);
  assert.equal(rows({ device: device("ready", total) }).eyes.state, "done");
  assert.equal(rows({ device: device("ready", total) }).eyes.action, undefined);
});

test("too little memory or space says so and offers no download", () => {
  const low = { ...ready.device, memory: 4 };
  assert.equal(rows({ device: low }).eyes.action, undefined);
  assert.match(rows({ device: low }).eyes.detail, /memory/);
  const full = { ...ready.device, storage: 1 };
  assert.equal(rows({ device: full }).eyes.action, undefined);
  assert.match(rows({ device: full }).eyes.detail, /space/);
  const none = { ...ready.device, supported: false };
  assert.equal(rows({ device: none }).eyes.state, "unavailable");
});

test("the runner row never starts or depends on Magnitude", () => {
  assert.match(rows().runner.detail, /Magnitude/);
  assert.match(rows().runner.detail, /isn’t used/);
  assert.doesNotMatch(read("package.json"), /magnitude/i);
});

test("acts: only a download of the pinned model, a cancel or a fixed link", async () => {
  const calls = [];
  const deps = {
    device: {
      download: () => calls.push("download"),
      cancel: () => calls.push("cancel"),
      state: () => ready.device,
    },
    open: (target) => calls.push(["open", target]),
  };
  await items.act("download", "eyes", deps);
  await items.act("cancel", "eyes", deps);
  await items.act("open", "ollama", deps);
  await items.act("open", "ocrLanguage", deps);
  assert.deepEqual(calls, [
    "download",
    "cancel",
    ["open", items.links.ollama.url],
    ["open", items.links.ocrLanguage.url],
  ]);
  for (const id of ["eyes4b", "backup", "speechMore", "x", "__proto__"])
    await assert.rejects(items.act("download", id, deps), /can’t download/);
  await assert.rejects(items.act("open", "https://evil.example", deps));
  await assert.rejects(items.act("run", "eyes", deps), /Unknown/);
  assert.equal(calls.length, 4);
});

test("the Setup call is wired narrowly: Settings pages, bar preload, sender check", () => {
  const host = require("../app/settings-host");
  assert.ok(host.calls.includes("setupItems"));
  assert.ok(host.pages.includes("setup"));
  assert.match(read("app", "settings-preload.js"), /"setupItems"/);
  assert.match(read("app", "preload.js"), /"setupItems"/);
  const main = read("app", "main.js");
  assert.match(main, /handle\("setupItems", /);
  assert.match(main, /require\("\.\/setup-items"\)/);
  // Links open through the fixed list only.
  assert.doesNotMatch(
    main.match(/handle\("setupItems"[\s\S]*?\n\}\);/)[0],
    /openLink|URL\.parse/,
  );
});

test("Korean and Chinese words exist for the Setup page", () => {
  const i18n = read("app", "i18n.js");
  for (const text of ["Set up", "Not available yet", "Download {size}"])
    assert.equal(
      (i18n.match(new RegExp(`"${text.replace(/[{}]/g, "\\$&")}":`, "g")) || [])
        .length,
      3,
      text,
    );
});
