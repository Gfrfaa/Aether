#!/usr/bin/env node
// The first-hour laptop kit (docs/FIRST-HOUR.md). Windows 11 only.
//
//   node scripts/first-hour.js
//   node scripts/first-hour.js --yes-use-my-subscription   also one real Claude request
//   node scripts/first-hour.js --only stop,notify          some checks only
//   node scripts/first-hour.js --idle-minutes 5            the idle check's length
//
// It runs the riskiest checks first, prints what to do for each, waits for
// your y, n, s (skip this check), r (run it again) or q where a person has to look, and writes one results file
// (results/first-hour-<time>.json and a readable .txt beside it, plus a
// picture of the pill). A check that didn't run is "skipped", never "pass".
// The app runs with a fresh test profile; your own settings are left alone,
// unless you say yes to turning on pictures for Claude in the Claude check.
// The kit types only the fixed commands in ALLOWED_COMMANDS into the pill and
// sends nothing anywhere itself. No window title, typed text or path outside
// the app's folder goes in the results file.
const { spawn, execFile, execFileSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const readline = require("node:readline");
const { setTimeout: wait } = require("node:timers/promises");
const {
  CHECKS,
  Quit,
  askChoice,
  ENTER_HELP,
  YN_HELP,
  uiaVerdict,
  tier1Evidence,
  cpuLoadPercent,
  machineReading,
  memorySplit,
  pickLines,
  idleVerdict,
  runChecks,
  buildResults,
  resultNames,
  writeResults,
  scrub,
  VOICE_PHRASES,
  voiceSummary,
} = require("./first-hour-lib");

const root = path.resolve(__dirname, "..");
const argv = process.argv.slice(2);
const option = (name) => {
  const i = argv.indexOf(name);
  return i >= 0 ? argv[i + 1] : undefined;
};
const consentFlag = "--yes-use-my-subscription";
// A consent of its own (DECISIONS D24): only a yes to this question adds it.
const picturesFlag = "--turn-on-pictures";
const picturesQuestion =
  "Also turn on pictures if Claude names the colours right? Aether will then send a picture of your screen to Claude (Anthropic) with each request to Claude, until you delete %APPDATA%\\Aether\\claude-image.json, which takes up to a minute to work. The picture is of the whole screen, so a window of an app Aether leaves alone is in it when it can be seen behind the app in front. Claude can then also propose clicks and typing, with the same checks and questions as any AI. This changes your own Aether, not the test profile. Answer n to leave it as it is.";
const idleMinutes = Math.max(
  1,
  Math.min(30, Number(option("--idle-minutes")) || 5),
);
const only = option("--only")?.split(",").filter(Boolean) ?? null;
const where = {
  home: os.homedir(),
  user: (() => {
    try {
      return os.userInfo().username;
    } catch {
      return "";
    }
  })(),
  root,
};

// ---- Talking to the person -------------------------------------------------

const lines = [];
let waiting = null;
let closed = false;
const rl = readline.createInterface({ input: process.stdin });
rl.on("line", (line) => {
  if (waiting) {
    const resolve = waiting;
    waiting = null;
    resolve(line);
  } else lines.push(line);
});
const end = () => {
  closed = true;
  if (waiting) waiting("q");
  waiting = null;
};
rl.on("close", end);
rl.on("SIGINT", end);
const readLine = (prompt) => {
  process.stdout.write(prompt);
  if (lines.length) return Promise.resolve(lines.shift());
  if (closed) return Promise.resolve("q");
  return new Promise((resolve) => (waiting = resolve));
};
const say = (text = "") => console.log(text);

// y, n, s (skip this check), r (run it again) or q (stop the kit): nothing else.
async function ask(question) {
  return askChoice("yn", question, { read: readLine, say });
}
// Enter to go on. Returns false for s (skip this check); r and q throw.
async function ready(text) {
  return (await askChoice("enter", text, { read: readLine, say })) === "enter";
}
const skippedByYou = { skipped: "You skipped this check." };

// ---- The app ---------------------------------------------------------------

let control = null;
let child = null;
let exited = null;
let stderr = "";
let count = 0;

async function startApp() {
  // Run again (r): end the app from the last try first.
  if (child) await stopApp();
  child = null;
  exited = null;
  stderr = "";
  control = fs.mkdtempSync(path.join(os.tmpdir(), "first-hour-control-"));
  const env = { ...process.env };
  delete env.ELECTRON_RUN_AS_NODE;
  child = spawn(
    require("electron"),
    [path.join(__dirname, "first-hour-app.js"), "--control", control],
    { cwd: root, env, stdio: ["ignore", "ignore", "pipe"], windowsHide: false },
  );
  child.stderr.setEncoding("utf8").on("data", (chunk) => {
    stderr = (stderr + chunk).slice(-2000);
  });
  child.once("exit", (code) => (exited = { code }));
  child.once("error", (error) => (exited = { code: null, error }));
  const file = path.join(control, "ready.json");
  for (const deadline = Date.now() + 90_000; Date.now() < deadline;) {
    if (exited) throw Error(gone());
    if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, "utf8"));
    await wait(200);
  }
  throw Error("The app didn't get ready within 90 seconds.");
}
function gone() {
  const crash = control && path.join(control, "crash.json");
  const detail =
    crash && fs.existsSync(crash)
      ? JSON.parse(fs.readFileSync(crash, "utf8")).error
      : stderr.trim().split(/\r?\n/).slice(-3).join(" | ");
  return (
    `The app exited${exited?.code != null ? ` (code ${exited.code})` : ""}` +
    (detail ? ": " + detail : ".")
  );
}
async function call(action, args = {}, timeout = 30_000) {
  if (!child || exited) throw Error(exited ? gone() : "The app isn't running.");
  const id = String(++count).padStart(4, "0");
  const file = path.join(control, `cmd-${id}.json`);
  fs.writeFileSync(file + ".tmp", JSON.stringify({ action, ...args }));
  fs.renameSync(file + ".tmp", file);
  const answer = path.join(control, `res-${id}.json`);
  for (const deadline = Date.now() + timeout; Date.now() < deadline;) {
    if (fs.existsSync(answer)) {
      const reply = JSON.parse(fs.readFileSync(answer, "utf8"));
      fs.rmSync(answer, { force: true });
      if (!reply.ok) throw Error(reply.error);
      return reply.value;
    }
    if (exited) throw Error(gone());
    // Ctrl+C or the end of input stops the kit, even mid-check.
    if (closed && action !== "quit") throw new Quit();
    await wait(150);
  }
  throw Error(`The app didn't answer "${action}" in time.`);
}
async function stopApp() {
  if (child && !exited) {
    await call("quit", {}, 10_000).catch(() => {});
    for (let i = 0; i < 50 && !exited; i++) await wait(100);
    if (!exited) child.kill();
  }
  if (control) fs.rmSync(control, { recursive: true, force: true });
  child = null;
  control = null;
}

// ---- The synthetic test form -----------------------------------------------

// A small WinForms window with synthetic text only. It answers "front" with
// whether it is the window in front, and "activate" by trying to come to
// the front for five seconds. Any other line, or stdin closing, closes it.
// Nothing typed into it is ever read.
const formScript = String.raw`
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
Add-Type -Namespace FirstHour -Name Front -MemberDefinition '[DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow(); [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr window);'
$out = [IO.StreamWriter]::new([Console]::OpenStandardOutput(), [Text.UTF8Encoding]::new($false))
$out.AutoFlush = $true
$in = [IO.StreamReader]::new([Console]::OpenStandardInput())
function Say($value) { $out.WriteLine((ConvertTo-Json -InputObject $value -Compress)) }
$form = [Windows.Forms.Form]::new()
$form.Text = 'First hour test form'
$form.TopMost = $true
$form.StartPosition = [Windows.Forms.FormStartPosition]::CenterScreen
$form.ClientSize = [Drawing.Size]::new(440, 180)
$label = [Windows.Forms.Label]::new()
$label.Text = 'Synthetic test form. Type anything in the box.'
$label.Location = [Drawing.Point]::new(20, 20)
$label.Width = 400
$box = [Windows.Forms.TextBox]::new()
$box.Location = [Drawing.Point]::new(20, 55)
$box.Width = 400
$button = [Windows.Forms.Button]::new()
$button.Text = 'First hour button'
$button.Location = [Drawing.Point]::new(20, 100)
$button.Width = 200
$form.Controls.AddRange(@($label, $box, $button))
$state = @{ task = $null; activate = 0 }
$timer = [Windows.Forms.Timer]::new()
$timer.Interval = 100
$timer.Add_Tick({
  try {
    if ($state.activate -gt 0) {
      $state.activate--
      if ([FirstHour.Front]::GetForegroundWindow() -ne $form.Handle) {
        $form.Activate()
        [void][FirstHour.Front]::SetForegroundWindow($form.Handle)
      }
    }
    if ($null -eq $state.task) { $state.task = $in.ReadLineAsync() }
    if (!$state.task.IsCompleted) { return }
    $line = $state.task.Result
    $state.task = $null
    if ($line -ceq 'front') { Say @{ front = ([FirstHour.Front]::GetForegroundWindow() -eq $form.Handle) }; return }
    if ($line -ceq 'activate') { $state.activate = 50; Say @{ ok = $true }; return }
    $timer.Stop()
    $form.Close()
  } catch {
    $timer.Stop()
    $form.Close()
  }
})
$form.Add_Shown({ Say @{ shown = $true }; $timer.Start() })
[Windows.Forms.Application]::Run($form)
`;

function openForm() {
  const dir = path.win32.join(
    process.env.SystemRoot || "C:\\Windows",
    "System32",
    "WindowsPowerShell",
    "v1.0",
  );
  const form = spawn(
    path.win32.join(dir, "powershell.exe"),
    [
      "-NoLogo",
      "-NoProfile",
      "-NonInteractive",
      "-STA",
      "-Command",
      formScript,
    ],
    { cwd: dir, stdio: ["pipe", "pipe", "ignore"] },
  );
  const queue = [];
  let pending = null;
  let buffer = "";
  let ended = false;
  form.stdin.on("error", () => {});
  form.stdout.setEncoding("utf8").on("data", (chunk) => {
    buffer += chunk;
    const parts = buffer.split("\n");
    buffer = parts.pop();
    for (const part of parts)
      if (part.trim()) {
        if (pending) pending(JSON.parse(part));
        else queue.push(JSON.parse(part));
        pending = null;
      }
  });
  form.once("close", () => {
    ended = true;
    pending?.(null);
  });
  const next = (ms = 30_000) =>
    queue.length
      ? Promise.resolve(queue.shift())
      : ended
        ? Promise.resolve(null)
        : new Promise((resolve) => {
            const timer = setTimeout(() => {
              pending = null;
              resolve(null);
            }, ms);
            pending = (value) => {
              clearTimeout(timer);
              resolve(value);
            };
          });
  return {
    shown: () => next(60_000),
    async ask(line) {
      if (ended) return null;
      form.stdin.write(line + "\n");
      return next(5000);
    },
    open: () => !ended,
    close() {
      if (!ended) {
        form.stdin.end();
        setTimeout(() => !ended && form.kill(), 5000).unref();
      }
    },
  };
}
async function testForm(ctx) {
  if (ctx.form?.open()) return ctx.form;
  ctx.form = openForm();
  if (!(await ctx.form.shown())?.shown)
    throw Error("The test form didn't open.");
  return ctx.form;
}
async function countdown(seconds, text) {
  for (let s = seconds; s > 0; s--) {
    if (closed) throw new Quit();
    process.stdout.write(`\r  ${text} ${s} `);
    await wait(1000);
  }
  process.stdout.write("\r" + " ".repeat(text.length + 8) + "\r");
}

// ---- The checks ------------------------------------------------------------

const appNeeded = (ctx) =>
  ctx.appRunning ? null : "Not run: the app isn't running (see check 1).";
const run = {
  async start(ctx) {
    const readyNote = await startApp();
    ctx.appRunning = true;
    const status = await call("status");
    ctx.machine.gpu = status.gpu;
    ctx.machine.electron = status.electron;
    const person = [];
    const question1 =
      "Do you see the pill (the small bar) on screen? If not, press your open shortcut or click the tray icon first.";
    person.push({ question: question1, answer: await ask(question1) });
    let picture = null;
    let pictureError = null;
    try {
      picture = await call("shot", { file: ctx.files.png }, 30_000);
      say(`  Picture of the pill saved: ${path.relative(root, ctx.files.png)}`);
    } catch (error) {
      pictureError = error.message;
    }
    const question2 =
      "Look at the pill over the striped test background. Does it look like glass: the stripes show through it and bend at its edge?";
    if (picture)
      person.push({ question: question2, answer: await ask(question2) });
    return {
      automatic: readyNote.barLoaded === true && !!picture,
      why: !readyNote.barLoaded
        ? "The bar never loaded."
        : "No picture of the pill: " + pictureError,
      person,
      measurements: {
        barLoaded: readyNote.barLoaded === true,
        barVisibleOnItsOwn: status.barVisible,
        picture: picture ? path.basename(ctx.files.png) : null,
        pictureSize: picture ? `${picture.width}x${picture.height}` : null,
      },
    };
  },

  async stop() {
    const { stopKeys } = await call("status");
    if (!stopKeys)
      return {
        automatic: false,
        why: "The app holds no emergency stop keys: every default was taken.",
      };
    const keys = stopKeys.replace(/\+/g, " + ").replace("Control", "Ctrl");
    const before = (await call("stopCount")).presses;
    say(`  The emergency stop keys are: ${keys}`);
    if (!(await ready(`Press ${keys} now, then press Enter here.`)))
      return skippedByYou;
    const after = (await call("stopCount")).presses;
    const stopped = (await call("says", { key: "stopped" })).yes;
    const question =
      "Did the pill show Stopped (or close) right after the keys?";
    return {
      automatic: after > before,
      why: "The key press never reached the app.",
      person: [{ question, answer: await ask(question) }],
      measurements: {
        keys: stopKeys,
        pressReached: after > before,
        pillSaysStopped: stopped,
      },
    };
  },

  async "claude-detect"(ctx) {
    const { code, stdout } = await node(["scripts/claude-detect.js"], 60_000);
    const found = pickLines(
      stdout,
      ["Version", "State", "Sign-in method"],
      where,
    );
    ctx.claudeState = found.State;
    return {
      automatic: found.State === "ready",
      why: found.State
        ? `Claude Code's state is "${found.State}", not ready.`
        : `claude-detect.js printed no state (exit code ${code}).`,
      measurements: { exitCode: code, ...found },
    };
  },

  async "claude-request"() {
    const question =
      "Send ONE real Claude request now? It uses a little of your subscription.";
    if ((await ask(question)) !== "yes")
      return { skipped: "You chose not to send the request." };
    const pictures = await ask(picturesQuestion);
    const { code, stdout } = await node(
      [
        "scripts/claude-probe.js",
        consentFlag,
        ...(pictures === "yes" ? [picturesFlag] : []),
      ],
      240_000,
    );
    const found = pickLines(
      stdout,
      [
        "Sign-in check",
        "Flags accepted",
        "subtype",
        "is_error",
        "structured_output",
        "Image seen",
        "Pictures",
        "Outcome",
        "claude.start",
        "claude.firstToken",
        "claude.total",
      ],
      where,
    );
    return {
      automatic: code === 0 && found.Outcome === "ok",
      why: `The request didn't finish: ${found.Outcome || `exit code ${code}`}.`,
      measurements: { exitCode: code, ...found },
    };
  },

  async uia(ctx) {
    const form = await testForm(ctx);
    if (
      !(await ready(
        "Press Enter, then click the test form within 5 seconds so it is in front.",
      ))
    )
      return skippedByYou;
    await form.ask("activate");
    await countdown(5, "Reading the test form in");
    const before = (await form.ask("front"))?.front === true;
    if (!before) {
      return {
        ...uiaVerdict({ before }),
        measurements: { formInFront: false },
      };
    }
    // The app's own UI Automation helper, as scripts/check-locate.js uses it.
    const windows = require("../app/controls/windows");
    let seen = null;
    try {
      seen = await windows.snapshot({ wide: true });
    } finally {
      windows.close?.();
    }
    const after = (await form.ask("front"))?.front === true;
    const roles = {};
    for (const { role } of seen?.controls ?? [])
      roles[role] = (roles[role] || 0) + 1;
    const named = (seen?.controls ?? []).some(
      (c) => c.role === "button" && c.name === "First hour button",
    );
    // Scored from what the helper returned (counts), not from any key.
    return {
      ...uiaVerdict({ answered: seen !== null, before, after, roles }),
      measurements: {
        helperAnswered: seen !== null,
        formInFront: after,
        controls: seen?.controls?.length ?? 0,
        roles,
        namedButtonFound: named,
      },
    };
  },

  async tier1() {
    if (
      !(await ready(
        'Open Settings > System > Sound so you can see the volume slider. The kit then types "set volume to 30" in the pill.',
      ))
    )
      return skippedByYou;
    await call("command", { text: "set volume to 30" });
    await wait(3000);
    // What the pill said is written down as a fact. It never decides the
    // result: the person's answers do.
    const pillMentioned30 = (await call("says", { key: "volume" })).yes;
    const person = [];
    const q1 = "Did the volume move to 30?";
    person.push({ question: q1, answer: await ask(q1) });
    if (!(await ready('The kit now types "undo that change" in the pill.')))
      return { ...skippedByYou, ...tier1Evidence({ person, pillMentioned30 }) };
    await call("command", { text: "undo that change" });
    await wait(3000);
    const q2 = "Is the volume back where it was before?";
    person.push({ question: q2, answer: await ask(q2) });
    const journal = await call("journal").then(
      (r) => r.outcomes,
      () => [],
    );
    return tier1Evidence({ person, pillMentioned30, journal });
  },

  async notify() {
    if (!(await ready("Turn Do Not Disturb off, then press Enter.")))
      return skippedByYou;
    const { result } = await call("notify");
    const question =
      'Did a Windows notification titled "First hour check" appear (bottom right, or in the notification centre)?';
    return {
      automatic: result === "shown",
      why: `The app's notifier said "${result}".`,
      person: [{ question, answer: await ask(question) }],
      measurements: { notifier: result },
    };
  },

  async record(ctx) {
    await testForm(ctx);
    if (
      !(await ready(
        'Press Enter (not s: s skips this check) and the kit types "watch how I do this". Then, within 15 seconds, click the test form and type a few letters in its box.',
      ))
    )
      return skippedByYou;
    await call("command", { text: "watch how I do this" });
    await wait(1000);
    const asked = (await call("says", { key: "watchPrompt" })).yes;
    await countdown(15, "Click the test form and type a few letters:");
    const recording = (await call("says", { key: "recording" })).yes;
    const person = [];
    const q1 = "Does the pill say Recording, in red, with a time counting up?";
    person.push({ question: q1, answer: await ask(q1) });
    if (
      !(await ready(
        "Now press Stop in the pill, then press Enter here (s skips the rest of this check).",
      ))
    )
      return { ...skippedByYou, person };
    const q2 = "Did the recording stop (the pill left Recording)?";
    person.push({ question: q2, answer: await ask(q2) });
    return {
      automatic: recording,
      why: "The pill never said Recording.",
      person,
      measurements: { pillAskedForWindow: asked, pillSaidRecording: recording },
    };
  },

  async device(ctx) {
    ctx.form?.close();
    if (
      !(await ready(
        'Open Task Manager on its Performance tab. Press Enter and the kit types "device" in the pill.',
      ))
    )
      return skippedByYou;
    await call("command", { text: "device" });
    await wait(5000);
    const numbers = (await call("says", { key: "numbers" })).yes;
    // The machine's own readings, the app's own and the sheet's, side by
    // side: numbers only. The person's y or n below still decides.
    const before = os.cpus();
    const sheet = await call("deviceFacts").catch(() => ({}));
    await wait(2000);
    const cpuPercent = cpuLoadPercent(before, os.cpus());
    const mine = await call("metrics").catch(() => ({}));
    const reading = machineReading({
      totalBytes: os.totalmem(),
      freeBytes: os.freemem(),
      cpuPercent,
      appWorkingSetMB: mine.workingSetMB,
      appProcesses: mine.processes,
      sheet,
    });
    const question =
      "Does the Device sheet show CPU, memory, disk and battery numbers close to Task Manager's (within about 10%)?";
    return {
      automatic: numbers,
      why: "The Device sheet showed no numbers.",
      person: [{ question, answer: await ask(question) }],
      measurements: { sheetShowedNumbers: numbers, ...reading },
    };
  },

  // Five phrases through the real microphone and the bundled Whisper. The
  // times and the word error rate against what the person typed are kept;
  // the audio and the words are not (scripts/first-hour-app.js).
  async voice() {
    const rows = [];
    let model = null;
    if (
      !(await ready(
        "This check needs your microphone and takes about 3 minutes. Press Enter to start it (s skips it).",
      ))
    )
      return skippedByYou;
    for (const [i, phrase] of VOICE_PHRASES.entries()) {
      if (
        !(await ready(
          `Phrase ${i + 1} of ${VOICE_PHRASES.length}. Press Enter (s skips the rest), then click the microphone in the pill and say: "${phrase}". Wait for the reply.`,
        ))
      )
        return rows.length
          ? { ...skippedByYou, measurements: voiceSummary(rows) }
          : skippedByYou;
      model = (await call("voiceMark")).model;
      let heard = false;
      for (let t = 0; t < 60 && !heard; t++) {
        await wait(500);
        heard = (await call("voiceResult", { reference: "" })).heard;
      }
      // Give a spoken reply a few seconds to start.
      if (heard) await wait(4000);
      const typed = await readLine(
        `  Type what you really said, or press Enter if it was "${phrase}": `,
      );
      if (closed) throw new Quit();
      const reference = typed.trim() || phrase;
      rows.push(await call("voiceResult", { reference, final: true }));
    }
    const result = voiceSummary(rows);
    return {
      automatic: result.heard === rows.length,
      why: `Whisper heard ${result.heard} of ${rows.length} phrases.`,
      measurements: { model, ...result },
    };
  },

  async idle(ctx) {
    ctx.form?.close();
    if (
      !(await ready(
        `Close Task Manager. Press Enter, then leave the computer alone for ${idleMinutes} minutes.`,
      ))
    )
      return skippedByYou;
    say(`  Measuring. Back in ${idleMinutes} minutes.`);
    const r = await call(
      "idle",
      { seconds: idleMinutes * 60 },
      idleMinutes * 60_000 + 60_000,
    );
    // The machine's memory and the app's own processes, kept apart.
    const split = memorySplit({
      totalBytes: os.totalmem(),
      freeBytes: os.freemem(),
      appWorkingSetMB: r.workingSetMB?.median,
    });
    return {
      ...idleVerdict({ cpu: r.cpu.median, memoryMB: r.memoryMB.median }),
      measurements: {
        ...split,
        minutes: idleMinutes,
        cpuMedianPercent: r.cpu.median,
        cpuP95Percent: r.cpu.p95,
        memoryMedianMB: r.memoryMB.median,
        memoryKind: r.memoryKind,
        processes: r.processes,
        barVisible: r.barVisible,
      },
    };
  },
};

function node(args, timeout) {
  return new Promise((resolve) =>
    execFile(
      process.execPath,
      args,
      { cwd: root, timeout, windowsHide: true, maxBuffer: 1 << 20 },
      (error, stdout) =>
        resolve({
          code: error ? (typeof error.code === "number" ? error.code : 1) : 0,
          stdout: String(stdout || ""),
        }),
    ),
  );
}

function appFacts() {
  const pkg = JSON.parse(
    fs.readFileSync(path.join(root, "package.json"), "utf8"),
  );
  const git = (...a) =>
    execFileSync("git", a, {
      cwd: root,
      encoding: "utf8",
      windowsHide: true,
    }).trim();
  let commit = "unknown";
  let dirty = null;
  try {
    commit = git("rev-parse", "HEAD");
    dirty = git("status", "--porcelain", "--untracked-files=no") !== "";
  } catch {
    // Not a git checkout.
  }
  return {
    name: pkg.productName || pkg.name,
    version: pkg.version,
    commit,
    dirty,
  };
}
function machineFacts() {
  const release = os.release();
  return {
    windows: release,
    build: release.split(".")[2] || null,
    arch: os.arch(),
    cpu: os.cpus()[0]?.model?.trim() || null,
    cores: os.cpus().length,
    memoryGB: Math.round(os.totalmem() / 2 ** 30),
    node: process.version,
  };
}

async function main() {
  if (process.platform !== "win32") {
    say("The first-hour kit is for Windows 11. Nothing was run.");
    process.exitCode = 2;
    return;
  }
  const started = new Date();
  const dir = path.join(root, "results");
  const ctx = {
    ask,
    where,
    appRunning: false,
    app: appFacts(),
    machine: machineFacts(),
    files: resultNames(dir, started),
    after: (row) =>
      say(
        `  -> ${row.title}: ${row.status.toUpperCase()}${row.reason ? ". " + row.reason : ""}`,
      ),
  };
  const list = CHECKS.map((check, i) => ({
    ...check,
    needs: (c) => {
      if (only && !only.includes(check.id)) return "Left out with --only.";
      if (check.id === "claude-request" && !argv.includes(consentFlag))
        return `Not run: start the kit with ${consentFlag} to include it.`;
      if (check.id === "claude-request" && c.claudeState !== "ready")
        return "Not run: Claude Code isn't ready (see the check before).";
      if (["claude-detect", "claude-request"].includes(check.id)) return null;
      if (check.id === "start" || check.id === "uia") return null;
      return appNeeded(c);
    },
    run: async (c) => {
      say(`\n${i + 1}. ${check.title}`);
      for (const step of check.steps) say("   " + step);
      return run[check.id](c);
    },
  }));
  say("First hour kit. Two kinds of question, each with a reminder above it:");
  say("  " + ENTER_HELP);
  say("  " + YN_HELP);
  say("Quit any copy of the app that is already running before you go on.");
  let checks = [];
  try {
    checks = await runChecks(list, ctx);
  } finally {
    ctx.form?.close();
    await stopApp();
    const results = buildResults({
      started,
      finished: new Date(),
      app: ctx.app,
      machine: ctx.machine,
      checks,
      options: {
        idleMinutes,
        claudeRequest: argv.includes(consentFlag),
        only,
      },
    });
    const files = writeResults(dir, results);
    say(
      `\nDone: ${results.summary.pass} pass, ${results.summary.fail} fail, ${results.summary.skipped} skipped.`,
    );
    say("Send back these files from the results folder:");
    for (const file of [files.json, files.txt, ctx.files.png])
      if (fs.existsSync(file)) say("  " + path.relative(root, file));
    rl.close();
  }
}

main().catch((error) => {
  console.error("The kit stopped: " + scrub(error, where));
  process.exitCode = 1;
  rl.close();
});
