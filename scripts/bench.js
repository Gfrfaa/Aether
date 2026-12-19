// Resource benchmark: runs the real app through each state and records CPU,
// memory and event-loop delay per state, plus the timing spans the app keeps.
//
//   npm run bench                      every state, 20 s each
//   npm run bench -- --seconds 60      longer states
//   npm run bench -- --setup           the first-run setup window only
//   npm run bench -- --out result.json
//
// It uses a temporary profile and leaves your own settings alone. "Executing"
// sends the local commands "scroll down" and "scroll up" to whatever window
// is in front, so keep a harmless page or an empty document open.
// Nothing is sent anywhere. The result stays in the file you choose.
process.env.SKYFALL_PERF = "1";
const { app, BrowserWindow } = require("electron");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFile } = require("node:child_process");
const { setTimeout: wait } = require("node:timers/promises");

const argv = process.argv.slice(2);
const option = (name, fallback) => {
  const i = argv.indexOf(name);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : fallback;
};
const seconds = Math.max(5, Number(option("--seconds", 20)) || 20);
const setupOnly = argv.includes("--setup");
// --skip capture,listening leaves states out, to see what each one costs.
const skipped = new Set(option("--skip", "").split(",").filter(Boolean));
const out = path.resolve(
  option(
    "--out",
    "skyfall-bench-" + new Date().toISOString().replace(/[:.]/g, "-") + ".json",
  ),
);

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "skyfall-bench-"));
app.setPath("userData", dir);
if (!setupOnly)
  fs.writeFileSync(
    path.join(dir, "preferences.json"),
    JSON.stringify({
      onboarded: true,
      setupStep: "ready",
      automaticUpdates: false,
      reviewMode: "matters",
    }),
    { mode: 0o600 },
  );

require("../app/main");
const { perf, readMetrics } = require("../app/perf");
let state = "starting";
const notes = {};
const gpu = {};
const processes = {};

// Windows only: the GPU engines' utilisation for SkyFall's processes, read
// from the system's performance counters for five seconds. Untested until it
// runs on the target laptop; a failure is recorded, never fatal.
function gpuUtilisation() {
  if (process.platform !== "win32") return Promise.resolve(null);
  const pids = app.getAppMetrics().map((m) => m.pid);
  const script =
    "$p=@(" +
    pids.map(Number).filter(Number.isInteger).join(",") +
    ");" +
    "$s=Get-Counter '\\GPU Engine(*)\\Utilization Percentage' -SampleInterval 1 -MaxSamples 5 -ErrorAction Stop;" +
    "$t=0;foreach($x in $s){foreach($c in $x.CounterSamples){" +
    "if($c.InstanceName -match 'pid_(\\d+)_' -and $p -contains [int]$Matches[1]){$t+=$c.CookedValue}}};" +
    "[math]::Round($t/5,2)";
  return new Promise((resolve) =>
    execFile(
      path.join(
        process.env.SystemRoot || "C:\\Windows",
        "System32\\WindowsPowerShell\\v1.0\\powershell.exe",
      ),
      ["-NoProfile", "-NonInteractive", "-Command", script],
      { timeout: 15000, windowsHide: true },
      (error, stdout) =>
        resolve(error ? { error: error.message } : Number(stdout.trim())),
    ),
  );
}

async function hold(name, ms = seconds * 1000) {
  state = name;
  await wait(Math.max(0, ms - 5000));
  gpu[name] = await gpuUtilisation();
  await wait(process.platform === "win32" ? 0 : Math.min(5000, ms));
  // Which processes were running at the end of the state, and their share.
  // Name each window's renderer by its page, so a busy one can be found.
  const pages = new Map();
  for (const w of BrowserWindow.getAllWindows())
    pages.set(
      w.webContents.getOSProcessId(),
      path.basename(w.webContents.getURL()) +
        (w.isVisible() ? "" : " (hidden)"),
    );
  processes[name] = app.getAppMetrics().map((m) => ({
    type: m.type,
    ...(pages.has(m.pid) && { page: pages.get(m.pid) }),
    ...(m.serviceName && { service: m.serviceName }),
    cpu: Math.round((m.cpu?.percentCPUUsage || 0) * 10) / 10,
    workingSetMB: Math.round((m.memory?.workingSetSize || 0) / 1024),
  }));
}

async function findBar() {
  for (let i = 0; i < 200; i++) {
    const bar = BrowserWindow.getAllWindows().find((w) =>
      w.webContents.getURL().endsWith("bar.html"),
    );
    if (bar && !bar.webContents.isLoading()) return bar;
    await wait(100);
  }
  throw Error("The bar never loaded.");
}

app.whenReady().then(async () => {
  // The app's own sampler labels states by guesswork. Here each state is set
  // on purpose, so replace it.
  perf.stopSampling();
  perf.startSampling(() => readMetrics(app), { label: () => state });
  try {
    if (setupOnly) {
      await wait(3000);
      await hold("setup");
      return;
    }
    const bar = await findBar();
    const run = (js) => bar.webContents.executeJavaScript(js, true);
    // Let start-up work finish before calling anything idle.
    state = "settling";
    await wait(5000);
    if (!bar.isVisible()) bar.showInactive();
    await hold("idle");
    await run('sky.send("hide"); void 0');
    await wait(500);
    await hold("hidden");
    bar.showInactive();

    // Listening needs a voice provider. Without one, say so instead of
    // recording a listening state that never happened.
    await run("startVoice(false).catch(() => {}); void 0");
    await wait(1500);
    if (skipped.has("listening")) notes.listening = "skipped: --skip";
    else if ((await run("mode")) === "listening") await hold("listening");
    else notes.listening = "skipped: no voice provider is set up";
    await run('sky.send("stop"); void 0');
    await wait(500);

    // An open display stream, as during a voice or screen task.
    const shared = skipped.has("capture")
      ? "--skip"
      : await run(`navigator.mediaDevices
      .getDisplayMedia({ video: { frameRate: 24 } })
      .then((s) => { window.benchStream = s; return true; }, (e) => e.message)`);
    if (shared === true) {
      await hold("capture");
      await run("benchStream.getTracks().forEach((t) => t.stop()); void 0");
    } else notes.capture = "skipped: " + shared;

    const task = (i) =>
      run(
        `sky.send("command", ${JSON.stringify(i % 2 ? "scroll up" : "scroll down")}); void 0`,
      );
    state = "executing";
    const until = Date.now() + seconds * 1000;
    for (let i = 0; Date.now() < until; i++) {
      await task(i);
      await wait(1500);
    }
    await hold("executing", 5000);
    // Without input access the app opens setup to ask for it, and that
    // window's animation would be counted as the cost of executing.
    if (
      BrowserWindow.getAllWindows().some(
        (w) => w.isVisible() && w.webContents.getURL().endsWith("setup.html"),
      )
    )
      notes.executing =
        "invalid: desktop input isn't available here, so setup opened to ask for it";
    await hold("afterTask");
    for (let i = 0; i < 10; i++) {
      await task(i);
      await wait(1200);
    }
    await hold("extendedIdle", seconds * 2000);
  } catch (error) {
    notes.error = error.message;
  } finally {
    perf.stopSampling();
    const report = {
      when: new Date().toISOString(),
      seconds,
      machine: {
        platform: process.platform,
        release: os.release(),
        arch: process.arch,
        cpu: os.cpus()[0]?.model,
        cores: os.cpus().length,
        memoryGB: Math.round(os.totalmem() / 2 ** 30),
        electron: process.versions.electron,
      },
      gpuDevice: await app
        .getGPUInfo("basic")
        .then((g) => g.gpuDevice?.map((d) => d.deviceString || d.deviceId))
        .catch(() => null),
      gpuUtilisationPercent: gpu,
      processes,
      notes,
      ...perf.report(),
    };
    fs.writeFileSync(out, JSON.stringify(report, null, 1));
    console.log("Benchmark written to " + out);
    for (const [name, fields] of Object.entries(report.states))
      console.log(
        name.padEnd(13),
        "cpu% median",
        fields.cpu?.median,
        "p95",
        fields.cpu?.p95,
        "| MB",
        (fields.privateMB || fields.workingSetMB)?.median,
        fields.privateMB ? "private" : "working set",
        "| loop p95 ms",
        fields.loopP95?.median,
      );
    fs.rmSync(dir, { recursive: true, force: true });
    app.exit(0);
  }
});
