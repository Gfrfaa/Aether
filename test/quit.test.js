// Closing Aether ends every helper it owns (app/resources.js): main.js with
// fake helpers, and a check of the source that every child process and
// worker the app starts is owned or is short-lived on purpose.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {
  loadMain,
  untilEnded,
  desk,
  fakeClient,
} = require("./fixtures/main-harness");
const { Access } = require("../app/controls/platform");

const app = path.join(__dirname, "../app");
const source = (name) => fs.readFileSync(path.join(app, name), "utf8");

// Every kind of helper Aether starts, and what main.js owns it as.
const owned = {
  speech: "the packaged Whisper server (app/whisper.js)",
  "on-device": "the on-device model server, llama (app/on-device.js)",
  "windows-helper":
    "the Windows UI Automation and keyboard helpers, the Mac worker (app/controls/platform.js)",
  claude:
    "the `claude -p` round and a waiting sign-in (app/intelligence/claude-code.js)",
  "claude-spare":
    "the warm spare Claude Code process, D18 (app/intelligence/claude-code.js)",
  "ocr-worker": "the OCR label workers (app/pointing.js)",
  "model-client":
    "the AI in use, the Codex app-server, a ChatGPT sign-in (app/codex.js)",
  "desktop-helper": "GNOME's screen-sharing helper (app/gnome.js)",
  "device-helper": "the Windows device facts helper (app/controls/device.js)",
  "device-changer":
    "the Windows Tier 1 change helper (app/controls/device-change.js)",
  "device-tier2": "the Windows Tier 2 helper (app/controls/device-tier2.js)",
  recording: "the Windows recording helper (app/record/watch.js)",
  mcp: "the MCP servers the person added, one per call (app/mcp/local.js)",
};

test("quitting ends every helper Aether owns, all in the first tick", async (t) => {
  const driver = desk();
  const record = {};
  const main = loadMain(t, {
    platform: "win32",
    driver,
    client: fakeClient(async () => "Done", record),
  });
  const ended = { speech: 0, local: 0 };
  main.inside.ownWhisper({ close: () => ended.speech++ });
  main.inside.ownOnDevice({ close: () => ended.local++ });
  // A request makes the AI client, as the app does.
  main.command("Hello there");
  await untilEnded(main);
  assert.deepEqual(
    [...main.inside.resources.list()].sort(),
    Object.keys(owned).sort(),
  );
  const before = {
    claude: main.claude.closes,
    labels: main.labelWorkers.closes,
    desktop: driver.log.closes,
  };
  main.appEvents.emit("will-quit");
  // No await: each stop ran in the quit handler itself.
  assert.equal(ended.speech, 1);
  assert.equal(ended.local, 1);
  assert.ok(main.helpers.disposes >= 1, "the Windows helpers");
  assert.ok(main.claude.closes > before.claude, "Claude");
  assert.ok(main.labelWorkers.closes > before.labels, "the OCR workers");
  assert.ok(record.closes >= 1, "the AI client");
  assert.ok(driver.log.closes > before.desktop, "the desktop helper");
  assert.deepEqual(main.inside.resources.list(), []);
  // A helper that starts while quitting is ended at once.
  main.inside.ownWhisper({ close: () => ended.speech++ });
  assert.equal(ended.speech, 2);
});

// Fifth review, item 5: a stop that throws doesn't keep the others, or the
// release of the global shortcuts, from running.
test("quitting lets go of the shortcuts even when a stop throws", async (t) => {
  let quitting = false,
    thrown = 0;
  const driver = desk({
    // Only while quitting: the test's own Stop afterwards closes it again.
    close() {
      if (!quitting) return;
      thrown++;
      throw Error("The desktop helper is gone.");
    },
  });
  const main = loadMain(t, { platform: "win32", driver });
  const ended = { speech: 0 };
  main.inside.ownWhisper({
    close() {
      ended.speech++;
      throw Error("Whisper is gone.");
    },
  });
  const labels = main.labelWorkers.closes;
  quitting = true;
  assert.doesNotThrow(() => main.appEvents.emit("will-quit"));
  quitting = false;
  assert.equal(main.shortcuts.unregisteredAll, 1);
  // The stops after the one that threw still ran.
  assert.ok(main.labelWorkers.closes > labels, "the OCR workers");
  assert.ok(ended.speech >= 1);
  // Its owner's stop and cleanup() both called it, and both threw.
  assert.ok(thrown >= 2, "the desktop helper's stop was called");
});

test("each helper is owned once, however many requests there are", async (t) => {
  const main = loadMain(t, {
    platform: "linux",
    driver: desk(),
    client: fakeClient(async () => "Done"),
  });
  const kinds = main.inside.resources.list().length;
  for (let n = 1; n <= 3; n++) {
    main.command("Hello there " + n);
    await untilEnded(main, n);
  }
  assert.equal(main.inside.resources.list().length, kinds);
});

test("disposing the platform access ends the keyboard helper that close() keeps", () => {
  const log = [];
  const adapter = (name) => ({
    close: () => log.push(name + ".close"),
    dispose: () => log.push(name + ".dispose"),
  });
  const keys = new Access(adapter("keys"), 100);
  const access = new Access(adapter("main"), 100, keys);
  access.close();
  assert.deepEqual(log, ["main.close", "keys.close"]);
  log.length = 0;
  access.dispose();
  assert.deepEqual(log, [
    "main.close",
    "keys.close",
    "main.dispose",
    "keys.close",
    "keys.dispose",
  ]);
  // Twice is safe, and an access with no helper has nothing to end.
  access.dispose();
  new Access(null).dispose();
});

// Files that start a child process or a worker, and why each one ends.
const starts = {
  "whisper.js": { owned: "speech" },
  "on-device.js": { owned: "on-device" },
  "controls/windows.js": { owned: "windows-helper" },
  "controls/platform.js": { owned: "windows-helper" },
  "controls/device.js": { owned: "device-helper" },
  "controls/device-change.js": { owned: "device-changer" },
  "controls/device-tier2.js": { owned: "device-tier2" },
  "record/watch.js": { owned: "recording" },
  "mcp/local.js": { owned: "mcp" },
  "intelligence/claude-code.js": {
    owned: "claude",
    // `claude --version` and `claude auth status` run with a time limit.
    short: true,
  },
  "pointing.js": { owned: "ocr-worker" },
  "codex.js": { owned: "model-client" },
  "gnome.js": { owned: "desktop-helper" },
  // A helper per key press or click, with a time limit.
  "linux.js": { short: true },
  "controls/linux.js": { short: true },
  // Reads the system's own shortcuts once, with a time limit.
  "hotkey.js": { short: true },
  // Reads one value from the system, with a time limit.
  "permissions.js": { short: true },
  // Opens an app the person asked for. It is theirs, not Aether's.
  "windows-apps.js": { short: true },
  "main.js": { short: true },
  // Code that runs inside a worker, not something that starts one.
  "controls/worker.js": { short: true },
  "label-worker.js": { short: true },
  // The command-line tools in app/headless are not part of the app.
  "headless/capture.js": { short: true },
  "headless/open.js": { short: true },
};

function scripts(dir = app) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) return scripts(file);
    return entry.name.endsWith(".js")
      ? [path.relative(app, file).split(path.sep).join("/")]
      : [];
  });
}

test("every child process and worker in app/ is owned, or short-lived on purpose", () => {
  const starting = scripts().filter((name) => {
    const text = source(name);
    return (
      /node:child_process|"child_process"|node:worker_threads|"worker_threads"|utilityProcess/.test(
        text,
      ) || /extends PackagedServer/.test(text)
    );
  });
  assert.deepEqual(
    starting.sort(),
    Object.keys(starts).sort(),
    "a file that starts a process must be listed here",
  );
  const main = source("main.js");
  for (const [file, { owned: kind }] of Object.entries(starts)) {
    if (!kind) continue;
    assert.ok(Object.hasOwn(owned, kind), file);
    assert.ok(main.includes(`own("${kind}"`), `main.js owns ${kind} (${file})`);
  }
  // Where each one starts, it is owned.
  assert.match(main, /usePackagedWhisper\(server\);\s*ownWhisper\(server\);/);
  assert.match(
    main,
    /onDevice = new OnDevice\([\s\S]*?\}\);\s*ownOnDevice\(onDevice\);/,
  );
  // Quit ends them all, before anything else.
  assert.match(
    main,
    /app\.on\("will-quit", \(\) => \{[^}]*resources\.closeAll\(\);/,
  );
});
