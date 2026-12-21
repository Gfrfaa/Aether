// The app half of the first-hour kit. scripts/first-hour.js starts this
// with Electron; it runs the real app with a fresh test profile, like
// scripts/bench.js, and answers a few fixed requests through files in a
// control folder (cmd-<n>.json in, res-<n>.json out). It only:
//   - reports whether the bar loaded and which emergency stop keys it holds,
//   - saves one picture of the pill over a synthetic test background,
//   - types one of the fixed commands in ALLOWED_COMMANDS into the pill,
//   - says yes or no to a fixed question about the pill's text (the text
//     itself never leaves this process),
//   - shows one test notification through the app's own notifier,
//   - reads the app's own CPU and memory, as scripts/bench.js does, and the
//     numbers the Device sheet reads (no names),
//   - lists the journal's outcome codes for the volume change (no values),
//   - for the voice check, keeps the last words Whisper heard in memory only
//     and returns their word error rate against the words the person typed,
//     with the voice timings (app/voice-timing.js). No audio, and no words
//     leave this process.
// It opens no network connection of its own, and your settings, prompts and
// windows are never read.
const {
  app,
  BrowserWindow,
  Notification,
  desktopCapturer,
  globalShortcut,
  screen,
} = require("electron");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { setTimeout: wait } = require("node:timers/promises");
const { ALLOWED_COMMANDS, voiceRow } = require("./first-hour-lib");

const argv = process.argv.slice(2);
const option = (name) => {
  const i = argv.indexOf(name);
  return i >= 0 ? argv[i + 1] : undefined;
};
const control = option("--control");
if (!control || !fs.existsSync(control)) {
  console.error("first-hour-app: no control folder.");
  process.exit(2);
}

const profile = fs.mkdtempSync(path.join(os.tmpdir(), "first-hour-profile-"));
app.setPath("userData", profile);
fs.writeFileSync(
  path.join(profile, "preferences.json"),
  JSON.stringify({
    onboarded: true,
    setupStep: "ready",
    automaticUpdates: false,
    reviewMode: "matters",
  }),
  { mode: 0o600 },
);

// Count presses of every global shortcut the app registers, so the kit can
// tell that the emergency stop keys reached the app. The app's own callback
// still runs first, unchanged.
const presses = new Map();
const register = globalShortcut.register.bind(globalShortcut);
globalShortcut.register = (accelerator, callback) =>
  register(accelerator, (...args) => {
    try {
      return callback(...args);
    } finally {
      presses.set(accelerator, (presses.get(accelerator) || 0) + 1);
    }
  });

// The last transcript, for the voice check. Memory only, and cleared once read.
let lastHeard;
const { Speech } = require("../app/speech");
const transcript = Speech.prototype.transcript;
Speech.prototype.transcript = async function (...args) {
  const text = await transcript.apply(this, args);
  lastHeard = text;
  return text;
};

require("../app/main");
const { readMetrics, summary, perf } = require("../app/perf");
const { defaultModel } = require("../app/whisper");
const { defaults: stopKeys } = require("../app/emergency");
const { normalise } = require("../app/hotkey");
const { createNotifier } = require("../app/notify");
const { createDevice } = require("../app/controls/device");
const { createStore } = require("../app/store");

let bar = null;
const findBar = async () => {
  for (let i = 0; i < 300 && !bar; i++) {
    bar =
      BrowserWindow.getAllWindows().find(
        (w) =>
          w.webContents.getURL().endsWith("bar.html") &&
          !w.webContents.isLoading(),
      ) || null;
    if (!bar) await wait(100);
  }
  return bar;
};
const run = (js) => {
  if (!bar || bar.isDestroyed()) throw Error("The bar never loaded.");
  return bar.webContents.executeJavaScript(js, true);
};

// The emergency stop keys the app holds now: one of its defaults.
function heldStopKeys() {
  const wanted = new Set(stopKeys.map(normalise));
  return (
    stopKeys.find(
      (key) => wanted.has(normalise(key)) && globalShortcut.isRegistered(key),
    ) || null
  );
}
const stopPresses = () =>
  [...presses.entries()]
    .filter(([key]) => stopKeys.some((k) => normalise(k) === normalise(key)))
    .reduce((sum, [, n]) => sum + n, 0);

// Fixed questions about the pill's text. Only yes or no comes back.
const patterns = {
  stopped: /\bStopped\b/i,
  recording: /\bRecording\b/i,
  watchPrompt: /Click the window to watch/i,
  numbers: /\d+(?:\.\d+)?\s*(?:%|GB|MB)/,
  volume: /\b30\b/,
};
async function says(key) {
  const pattern = patterns[key];
  if (!pattern) throw Error("Unknown question.");
  const text = await run(
    `(document.body.innerText || "") + " " + (document.getElementById("live")?.textContent || "")`,
  );
  return pattern.test(String(text));
}

const busyPage = `<!doctype html><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<style>
html,body{margin:0;height:100%;overflow:hidden;font:700 28px/1.2 sans-serif}
body{background:
 repeating-linear-gradient(45deg,#ff3b30 0 40px,#ffcc00 40px 80px,#34c759 80px 120px,#007aff 120px 160px,#af52de 160px 200px)}
.t{position:absolute;inset:0;display:flex;flex-wrap:wrap;gap:12px;padding:12px;color:#000;mix-blend-mode:difference}
.t span{background:#fff;padding:4px 10px}
</style><div class="t">${"<span>Synthetic test background</span>".repeat(120)}</div>`;

async function shot(file) {
  if (!file) throw Error("No picture path.");
  if (!bar || bar.isDestroyed()) throw Error("The bar never loaded.");
  const display = screen.getDisplayMatching(bar.getBounds());
  const page = path.join(profile, "first-hour-background.html");
  fs.writeFileSync(page, busyPage);
  const busy = new BrowserWindow({
    ...display.bounds,
    show: false,
    frame: false,
    focusable: false,
    skipTaskbar: true,
    webPreferences: { sandbox: true, contextIsolation: true },
  });
  try {
    await busy.loadFile(page);
    busy.showInactive();
    if (!bar.isVisible()) bar.showInactive();
    bar.moveTop();
    await wait(1500);
    const scale = display.scaleFactor || 1;
    const sources = await desktopCapturer.getSources({
      types: ["screen"],
      thumbnailSize: {
        width: Math.round(display.size.width * scale),
        height: Math.round(display.size.height * scale),
      },
    });
    const source =
      sources.find((s) => s.display_id === String(display.id)) || sources[0];
    if (!source || source.thumbnail.isEmpty())
      throw Error("Windows gave no picture of the screen.");
    // The pill and a margin of the test background, inside the work area,
    // so nothing of your own desktop or taskbar is in the picture.
    const b = bar.getBounds();
    const area = display.workArea;
    const margin = 32;
    const left = Math.max(area.x, b.x - margin);
    const top = Math.max(area.y, b.y - margin);
    const right = Math.min(area.x + area.width, b.x + b.width + margin);
    const bottom = Math.min(area.y + area.height, b.y + b.height + margin);
    if (right <= left || bottom <= top)
      throw Error("The pill is outside the screen's work area.");
    const size = source.thumbnail.getSize();
    const ratio = size.width / display.size.width;
    const crop = source.thumbnail.crop({
      x: Math.round((left - display.bounds.x) * ratio),
      y: Math.round((top - display.bounds.y) * ratio),
      width: Math.round((right - left) * ratio),
      height: Math.round((bottom - top) * ratio),
    });
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, crop.toPNG());
    const saved = crop.getSize();
    return { saved: true, width: saved.width, height: saved.height };
  } finally {
    if (!busy.isDestroyed()) busy.destroy();
  }
}

async function idle(seconds) {
  const total = Math.max(10, Math.min(3600, Number(seconds) || 300));
  // Readings over the last minute (or the last half for short runs).
  const window = Math.min(60, Math.floor(total / 2));
  readMetrics(app);
  await wait((total - window) * 1000);
  readMetrics(app);
  const readings = [];
  for (let t = 0; t < window; t += 5) {
    await wait(5000);
    readings.push(readMetrics(app));
  }
  const memory = readings.map((r) => r.privateMB ?? r.workingSetMB);
  return {
    seconds: total,
    cpu: summary(readings.map((r) => r.cpu)),
    memoryMB: summary(memory),
    workingSetMB: summary(readings.map((r) => r.workingSetMB)),
    memoryKind: readings[0]?.privateMB ? "private" : "working set",
    processes: readings.at(-1)?.processes ?? null,
    barVisible: !!bar && !bar.isDestroyed() && bar.isVisible(),
  };
}

let voiceSince = {};
const handlers = {
  async status() {
    const gpu = await app
      .getGPUInfo("basic")
      .then((g) => (g.gpuDevice || []).map((d) => d.deviceString || null))
      .catch(() => []);
    return {
      barLoaded: !!bar,
      barVisible: !!bar?.isVisible(),
      stopKeys: heldStopKeys(),
      version: app.getVersion(),
      electron: process.versions.electron,
      gpu: gpu.filter(Boolean),
    };
  },
  shot: ({ file }) => shot(file),
  stopCount: () => ({ presses: stopPresses() }),
  async command({ text }) {
    if (!ALLOWED_COMMANDS.includes(text))
      throw Error("Not an allowed command.");
    if (bar && !bar.isDestroyed() && !bar.isVisible()) bar.showInactive();
    await run(`sky.send("command", ${JSON.stringify(text)}); void 0`);
    return { sent: true };
  },
  says: async ({ key }) => ({ yes: await says(key) }),
  notify() {
    const notifier = createNotifier({
      create: (options) => new Notification(options),
      supported: () => !!Notification?.isSupported?.(),
    });
    return {
      result: notifier.show({
        title: "First hour check",
        body: "If you can read this, Windows notifications work.",
      }),
    };
  },
  idle: ({ seconds }) => idle(seconds),
  // The app's own processes (main, renderers and helpers), numbers only.
  metrics() {
    const m = readMetrics(app);
    return { workingSetMB: m.workingSetMB, processes: m.processes };
  },
  // What the Device sheet reads: the same helper and the same two kinds,
  // as numbers only (no process names).
  async deviceFacts() {
    const helper = createDevice();
    try {
      const [cpu, memory] = [
        await helper.read("cpu"),
        await helper.read("memory"),
      ];
      const total = Number(memory?.total);
      const free = Number(memory?.free);
      return {
        cpuPercent: Number.isFinite(cpu?.load) ? cpu.load : null,
        memoryUsedPercent:
          total > 0 && Number.isFinite(free)
            ? ((total - free) / total) * 100
            : null,
        memoryTotalGB: total > 0 ? total / 2 ** 30 : null,
      };
    } finally {
      helper.close();
    }
  },
  // The device journal's outcome codes for the volume change: codes only,
  // never a value. A fresh read of the profile's store; nothing is written.
  journal() {
    const entries = createStore({ dir: profile }).list("journal");
    return {
      outcomes: entries
        .filter((e) => e?.tool === "sound.set_volume")
        .map((e) => e.outcome)
        .filter((o) => typeof o === "string")
        .slice(0, 20),
    };
  },
  // Before each phrase: forget the last words and note how many times exist.
  voiceMark() {
    lastHeard = undefined;
    voiceSince = Object.fromEntries(
      [...perf.series].map(([name, list]) => [name, list.length]),
    );
    return { model: defaultModel };
  },
  voiceResult({ reference, final }) {
    const row = voiceRow({
      reference: String(reference ?? ""),
      heard: lastHeard,
      series: perf.series,
      since: voiceSince,
    });
    if (final) lastHeard = undefined;
    return row;
  },
  quit: () => ({ quitting: true }),
};

function write(name, value) {
  const file = path.join(control, name);
  fs.writeFileSync(file + ".tmp", JSON.stringify(value));
  fs.renameSync(file + ".tmp", file);
}

let last = Date.now();
let busy = false;
async function poll() {
  if (busy) return;
  busy = true;
  try {
    const names = fs
      .readdirSync(control)
      .filter((n) => /^cmd-\d+\.json$/.test(n))
      .sort();
    for (const name of names) {
      const id = name.slice(4, -5);
      const file = path.join(control, name);
      let request;
      try {
        request = JSON.parse(fs.readFileSync(file, "utf8"));
      } finally {
        fs.rmSync(file, { force: true });
      }
      last = Date.now();
      let reply;
      try {
        const handler = handlers[request.action];
        if (!handler) throw Error("Unknown request.");
        reply = { ok: true, value: await handler(request) };
      } catch (error) {
        reply = { ok: false, error: String(error?.message || error) };
      }
      write(`res-${id}.json`, reply);
      if (request.action === "quit") return finish(0);
    }
    // Left alone for half an hour: the kit is gone, so go too.
    if (Date.now() - last > 30 * 60_000) finish(0);
  } catch {
    // The control folder went away: the kit ended.
    finish(0);
  } finally {
    busy = false;
  }
}

function finish(code) {
  setTimeout(() => {
    try {
      fs.rmSync(profile, { recursive: true, force: true });
    } catch {
      // Best effort: a temp folder.
    }
    app.exit(code);
  }, 200);
}

app.whenReady().then(async () => {
  await findBar();
  // Let start-up work finish, as scripts/bench.js does.
  await wait(3000);
  write("ready.json", { barLoaded: !!bar });
  setInterval(poll, 200);
});
process.on("uncaughtException", (error) => {
  try {
    write("crash.json", { error: String(error?.message || error) });
  } catch {
    // Nothing more to tell.
  }
});
