// The pure parts of the first-hour laptop kit (scripts/first-hour.js,
// docs/FIRST-HOUR.md): the list of checks, how a check's evidence becomes
// pass, fail or skipped, the scrubbing of anything written to the results
// file, and the results file itself. Nothing here starts a process, reads the
// screen or touches the network.
const fs = require("node:fs");
const path = require("node:path");
const { summary } = require("../app/perf");
const { wordErrors } = require("./voice-wer");

// Riskiest first (docs/prompts/15-prove-then-finish.md, step 7).
const CHECKS = [
  {
    id: "start",
    title: "App starts, pill appears, glass renders",
    steps: [
      "The app starts with a fresh test profile. Your own settings are left alone.",
      "A colourful test background opens behind the pill and a picture of the pill is saved for you to send back.",
    ],
  },
  {
    id: "stop",
    title: "Emergency stop works",
    steps: [
      "Press the emergency stop keys shown below, then look at the pill.",
    ],
  },
  {
    id: "claude-detect",
    title: "Claude Code detected",
    steps: [
      "Runs scripts/claude-detect.js: only `claude --version` and `claude auth status`.",
      "Only the state and the version go in the results file.",
    ],
  },
  {
    id: "claude-request",
    title: "One real Claude request",
    steps: [
      "Runs scripts/claude-probe.js once: one small, harmless request on your subscription.",
      "Only runs if you started the kit with --yes-use-my-subscription and answer yes again.",
      "Asks separately whether a right answer may turn on pictures of your screen for Claude, in your own Aether.",
    ],
  },
  {
    id: "uia",
    title: "UI Automation helper starts and reads a window",
    steps: [
      "A small test form opens. Click it so it is in front.",
      "The helper reads the form's controls. Only counts are kept.",
    ],
  },
  {
    id: "tier1",
    title: "One Tier 1 change (volume) and its undo",
    steps: [
      "Open Settings > System > Sound so you can watch the volume slider.",
      'The kit types "set volume to 30" in the pill, then "undo that change".',
    ],
  },
  {
    id: "notify",
    title: "A Windows notification",
    steps: [
      "The app shows one test notification. Turn Do Not Disturb off first.",
    ],
  },
  {
    id: "record",
    title: "Start and stop a recording",
    steps: [
      'The kit types "watch how I do this" in the pill.',
      "Click the test form, type a few letters in its box, then press Stop in the pill.",
    ],
  },
  {
    id: "device",
    title: "The Device screen shows real numbers",
    steps: [
      "Open Task Manager on its Performance tab.",
      'The kit types "device" in the pill. Compare its numbers with Task Manager.',
      "The kit also writes down the machine's own numbers (memory, processor, the app's own memory) so you don't have to compare by eye. Your y or n stays.",
    ],
  },
  {
    id: "voice",
    title: "Voice: five phrases, time and words heard",
    steps: [
      "This check needs your microphone and takes about 3 minutes. Press s to skip it if you can't speak now.",
      "For each of five phrases: click the microphone in the pill, say the phrase shown, and wait for the reply.",
      "Then type what you really said (Enter if it was the phrase as shown). Only the times and the word error rate are kept: no audio and no words.",
    ],
  },
  {
    id: "idle",
    title: "Idle CPU and memory after 5 minutes",
    steps: [
      "Close Task Manager. Leave the computer alone while the app sits idle.",
      "Target (ROADMAP Phase 10): CPU below 1% of one core, memory below 300 MB.",
    ],
  },
];

// The only words the kit ever types into the pill.
const ALLOWED_COMMANDS = [
  "set volume to 30",
  "undo that change",
  "watch how I do this",
  "device",
];

// What the voice check asks the person to say: two built-in commands, one
// English question and two in Hinglish written in Latin letters.
const VOICE_PHRASES = [
  "scroll down",
  "open notepad",
  "what can you do",
  "volume thoda kam karo",
  "mujhe aaj ka din batao",
];
// The voice check's result: counts, word error rate over all words heard,
// and the times in milliseconds. Only numbers are read from each row.
function voiceSummary(rows) {
  const heard = rows.filter((r) => Number.isFinite(r?.words));
  const words = heard.reduce((n, r) => n + r.words, 0);
  const errors = heard.reduce((n, r) => n + (r.errors || 0), 0);
  const times = (key) => {
    const s = summary(
      heard.map((r) => r[key]).filter((v) => Number.isFinite(v)),
    );
    return s.count ? [Math.round(s.median), Math.round(s.max)] : [null, null];
  };
  const [endToTextMedianMs, endToTextMaxMs] = times("endToText");
  const [endToFirstWordMedianMs, endToFirstWordMaxMs] = times("endToFirstWord");
  return {
    phrases: rows.length,
    heard: heard.length,
    words,
    wer: words ? Math.round((errors / words) * 1000) / 1000 : null,
    endToTextMedianMs,
    endToTextMaxMs,
    endToFirstWordMedianMs,
    endToFirstWordMaxMs,
  };
}

// One phrase of the voice check, from the words heard (kept only in the app
// half's memory) and the voice timings recorded since `since` (counts per
// name). Only numbers come back.
function voiceRow({ reference, heard, series, since = {} }) {
  if (typeof heard !== "string") return { heard: false };
  const { errors, words } = wordErrors(reference, heard);
  const latest = (name) => {
    const list = series.get(name) || [];
    return list.length > (since[name] || 0) ? Math.round(list.at(-1)) : null;
  };
  return {
    heard: true,
    errors,
    words,
    endToText: latest("voice.endToText"),
    endToFirstWord: latest("voice.endToFirstWord"),
  };
}

class Quit extends Error {
  constructor() {
    super("You stopped the kit.");
    this.name = "Quit";
  }
}
// r at any prompt: run this check again from its start.
class Retry extends Error {
  constructor() {
    super("You asked to run this check again.");
    this.name = "Retry";
  }
}

function parseAnswer(text) {
  if (typeof text !== "string") return null;
  const word = text.trim().toLowerCase();
  if (word === "y" || word === "yes") return "yes";
  if (word === "n" || word === "no") return "no";
  if (word === "s" || word === "skip") return "skip";
  if (word === "r" || word === "retry") return "retry";
  if (word === "q" || word === "quit") return "quit";
  return null;
}

// One strict reader for both kinds of prompt. "enter": Enter, s, r or q
// only. "yn": y, n, s, r or q only. Anything else is null: the kit asks
// again and never guesses what a key meant.
function parseChoice(text, kind) {
  if (typeof text !== "string") return null;
  if (kind === "yn") return parseAnswer(text);
  const word = text.trim().toLowerCase();
  if (word === "") return "enter";
  if (word === "s" || word === "skip") return "skip";
  if (word === "r" || word === "retry") return "retry";
  if (word === "q" || word === "quit") return "quit";
  return null;
}

const ENTER_HELP =
  "Enter = continue, s = skip this check, r = run this check again, q = stop the kit.";
const YN_HELP =
  "y = yes, n = no, s = skip this check, r = run this check again, q = stop the kit.";

// Shows the reminder, asks, and asks again on anything it doesn't know.
// Returns "enter", "yes", "no" or "skip"; q throws Quit, r throws Retry.
// `read(prompt)` gives the person's line and `say(text)` prints one.
async function askChoice(kind, text, { read, say }) {
  const yn = kind === "yn";
  say("  " + (yn ? YN_HELP : ENTER_HELP));
  for (;;) {
    const choice = parseChoice(
      await read(`  ${text} ${yn ? "[y/n/s/r/q]" : "[Enter / s / r / q]"} `),
      kind,
    );
    if (choice === "quit") throw new Quit();
    if (choice === "retry") throw new Retry();
    if (choice) return choice;
    say(
      yn
        ? "  Not understood. Type y, n, s, r or q."
        : "  Not understood. Press Enter to continue, or type s, r or q.",
    );
  }
}

// Evidence to a status. A fail beats a skip, a skip beats a pass, and a
// check with no evidence at all is skipped: nothing passes unless it ran.
function decide({ skipped, error, automatic, why, person = [] } = {}) {
  if (skipped) return { status: "skipped", reason: String(skipped) };
  if (error) return { status: "fail", reason: String(error) };
  const no = person.find((p) => p.answer === "no");
  if (no)
    return { status: "fail", reason: `You answered no to: "${no.question}"` };
  if (automatic === false)
    return { status: "fail", reason: why || "The automatic check failed." };
  const skip = person.find((p) => p.answer !== "yes");
  if (skip)
    return { status: "skipped", reason: `You skipped: "${skip.question}"` };
  if (automatic !== true && !person.length)
    return { status: "skipped", reason: "Nothing was checked." };
  return { status: "pass" };
}

const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// A folder as a pattern that matches either slash and any letter case.
const folder = (dir) =>
  new RegExp(
    dir
      .split(/[\\/]+/)
      .filter((part, i) => part || i === 0)
      .map(escape)
      .join("[\\\\/]+"),
    "gi",
  );

// Anything written to the results file goes through here: the app's own
// folder becomes <app>, the home folder ~, other people's profile folders,
// emails and the user name are removed, control characters go and the text
// is cut to 500 characters.
function scrub(value, { home, user, root } = {}) {
  if (value === undefined || value === null) return "";
  let text = value instanceof Error ? value.message : String(value);
  text = text.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, " ");
  if (root && root.length > 3) text = text.replace(folder(root), "<app>");
  if (home && home.length > 3) text = text.replace(folder(home), "~");
  text = text
    .replace(/([A-Za-z]:[\\/]+Users[\\/]+)[^\\/\s"']+/gi, "$1<user>")
    .replace(/(\/(?:home|Users)\/)[^/\s"']+/g, "$1<user>")
    .replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, "<email>");
  if (user && user.length >= 3)
    text = text.replace(
      new RegExp(`(?<![\\w])${escape(user)}(?![\\w])`, "gi"),
      "<user>",
    );
  return text.slice(0, 500);
}

// "Label:   value" lines from a script's output, only for the labels named.
function pickLines(output, labels, where) {
  const wanted = new Set(labels);
  const found = {};
  for (const line of String(output ?? "").split(/\r?\n/)) {
    const match = /^\s*([^:]+?):\s*(.*)$/.exec(line);
    if (match && wanted.has(match[1].trim()))
      found[match[1].trim()] = scrub(match[2].trim(), where);
  }
  return found;
}

// ROADMAP Phase 10 targets: idle CPU below 1% (of one core, as
// scripts/bench.js reads it) and memory below 300 MB.
function idleVerdict({ cpu, memoryMB } = {}) {
  if (!Number.isFinite(cpu) || !Number.isFinite(memoryMB))
    return { automatic: false, why: "No readings were taken." };
  const over = [];
  if (cpu >= 1) over.push(`Idle CPU was ${cpu}% (target below 1%).`);
  if (memoryMB >= 300)
    over.push(`Idle memory was ${memoryMB} MB (target below 300 MB).`);
  return over.length
    ? { automatic: false, why: over.join(" ") }
    : { automatic: true };
}

// Numbers, yes or no and scrubbed short text only.
function clean(value, where, depth = 0) {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "boolean" || value === null) return value;
  if (typeof value === "string") return scrub(value, where);
  if (depth > 2) return null;
  if (Array.isArray(value))
    return value.slice(0, 20).map((v) => clean(v, where, depth + 1));
  if (typeof value === "object")
    return Object.fromEntries(
      Object.entries(value)
        .slice(0, 40)
        .map(([k, v]) => [k, clean(v, where, depth + 1)]),
    );
  return null;
}

// UI Automation check: scored from what the helper returned (control
// counts by role), never from the person pressing keys.
function uiaVerdict({ answered, before, after, roles = {} } = {}) {
  if (before !== true)
    return {
      automatic: false,
      why: "The test form wasn't in front, so nothing was read.",
    };
  if (!answered)
    return {
      automatic: false,
      why: "The UI Automation helper gave no answer.",
    };
  if (after === false)
    return {
      automatic: false,
      why: "The test form left the front while it was read, so the read doesn't count.",
    };
  if (!(roles.button >= 1 && roles.edit >= 1))
    return {
      automatic: false,
      why: "The helper didn't find the form's button and text box.",
    };
  return { automatic: true };
}

// Volume check: the person's two answers decide. The pill's own words and
// the journal's outcome codes are written beside them as separate facts and
// never override a yes. Journal values are outcome codes only.
const JOURNAL_CODES = [
  "intended",
  "done",
  "failed",
  "refused",
  "undone",
  "asked",
  "skipped",
  "unknown",
];
function tier1Evidence({ person = [], pillMentioned30, journal = [] } = {}) {
  return {
    person,
    measurements: {
      personSaysVolumeMoved: person[0]?.answer ?? null,
      personSaysVolumeBack: person[1]?.answer ?? null,
      pillMentioned30: pillMentioned30 ?? null,
      journalOutcomes: journal.filter((c) => JOURNAL_CODES.includes(c)),
    },
  };
}

// Busy share of the processor between two os.cpus() readings, in percent.
function cpuLoadPercent(before, after) {
  let idle = 0;
  let total = 0;
  after.forEach((cpu, i) => {
    const a = before[i]?.times;
    if (!a) return;
    for (const key of Object.keys(cpu.times)) {
      const d = cpu.times[key] - (a[key] || 0);
      total += d;
      if (key === "idle") idle += d;
    }
  });
  return total > 0 ? Math.round(((total - idle) / total) * 1000) / 10 : null;
}

const round1 = (v) => (Number.isFinite(v) ? Math.round(v * 10) / 10 : null);
const GB = 2 ** 30;
// The machine's own numbers (Node's os module) next to the app's own, for the
// Device check. Numbers only.
function machineReading({
  totalBytes,
  freeBytes,
  cpuPercent,
  appWorkingSetMB,
  appProcesses,
  sheet = {},
} = {}) {
  const ok =
    Number.isFinite(totalBytes) && totalBytes > 0 && Number.isFinite(freeBytes);
  return {
    machineMemoryUsedPercent: ok
      ? round1(((totalBytes - freeBytes) / totalBytes) * 100)
      : null,
    machineMemoryTotalGB: ok ? round1(totalBytes / GB) : null,
    machineMemoryFreeGB: ok ? round1(freeBytes / GB) : null,
    machineCpuPercent: round1(cpuPercent),
    deviceSheetCpuPercent: round1(sheet.cpuPercent),
    deviceSheetMemoryUsedPercent: round1(sheet.memoryUsedPercent),
    deviceSheetMemoryTotalGB: round1(sheet.memoryTotalGB),
    appWorkingSetMB: round1(appWorkingSetMB),
    appProcesses: Number.isFinite(appProcesses) ? appProcesses : null,
  };
}

// Idle check: system memory and the app's own processes, kept apart, with
// a plain reading of which one is high.
function memorySplit({ totalBytes, freeBytes, appWorkingSetMB } = {}) {
  const ok =
    Number.isFinite(totalBytes) && totalBytes > 0 && Number.isFinite(freeBytes);
  const app = Number.isFinite(appWorkingSetMB) ? appWorkingSetMB : null;
  if (!ok)
    return {
      systemMemoryUsedPercent: null,
      appWorkingSetMB: round1(app),
      appShareOfSystemPercent: null,
      reading: "System memory wasn't read.",
    };
  const usedMB = (totalBytes - freeBytes) / 2 ** 20;
  const system = round1((usedMB / (totalBytes / 2 ** 20)) * 100);
  const share =
    app === null ? null : round1((app / (totalBytes / 2 ** 20)) * 100);
  let reading = "System memory use looks normal.";
  if (system >= 90)
    reading =
      app !== null && (app >= 1500 || app >= usedMB / 2)
        ? "System memory is high and Aether's own processes are a large part of it."
        : "System memory is high, but Aether's own processes are a small part of it: the machine's other programs use it.";
  return {
    systemMemoryUsedPercent: system,
    appWorkingSetMB: round1(app),
    appShareOfSystemPercent: share,
    reading,
  };
}

async function runChecks(list, ctx = {}) {
  const results = [];
  let quit = false;
  for (const check of list) {
    const base = { id: check.id, title: check.title };
    if (quit) {
      results.push({
        ...base,
        status: "skipped",
        reason: "You stopped the kit before this check.",
      });
      continue;
    }
    const missing = check.needs?.(ctx);
    if (missing) {
      results.push({ ...base, status: "skipped", reason: missing });
      continue;
    }
    let outcome;
    try {
      for (;;) {
        try {
          outcome = (await check.run(ctx)) || {};
          break;
        } catch (error) {
          if (!(error instanceof Retry)) throw error;
        }
      }
    } catch (error) {
      if (error instanceof Quit) {
        quit = true;
        results.push({
          ...base,
          status: "skipped",
          reason: "You stopped the kit at this check.",
        });
        continue;
      }
      outcome = { error: scrub(error, ctx.where) || "Unknown error." };
    }
    const { status, reason } = decide({
      ...outcome,
      why: outcome.why && scrub(outcome.why, ctx.where),
    });
    const row = { ...base, status };
    if (reason) row.reason = reason;
    if (outcome.person?.length)
      row.answers = outcome.person.map(({ question, answer }) => ({
        question,
        answer,
      }));
    if (outcome.measurements)
      row.measurements = clean(outcome.measurements, ctx.where);
    results.push(row);
    ctx.after?.(row);
  }
  return results;
}

function buildResults({ started, finished, app, machine, checks, options }) {
  const byId = new Map(checks.map((c) => [c.id, c]));
  const all = CHECKS.map(
    (c) =>
      byId.get(c.id) || {
        id: c.id,
        title: c.title,
        status: "skipped",
        reason: "Not run.",
      },
  );
  const summary = { pass: 0, fail: 0, skipped: 0 };
  for (const c of all) summary[c.status]++;
  return {
    kit: 1,
    started: started.toISOString(),
    finished: finished.toISOString(),
    app,
    machine,
    options,
    summary,
    checks: all,
  };
}

function renderText(results) {
  const { app = {}, machine = {} } = results;
  const lines = [
    "First hour results",
    `Started   ${results.started}`,
    `Finished  ${results.finished}`,
    `App       ${app.name || "?"} ${app.version || "?"}, commit ${app.commit || "unknown"}${app.dirty ? " (with local changes)" : ""}`,
    `Windows   ${machine.windows || "?"} (build ${machine.build || "?"}) ${machine.arch || ""}`.trimEnd(),
    `CPU       ${machine.cpu || "?"}, ${machine.cores || "?"} cores, ${machine.memoryGB || "?"} GB`,
    `GPU       ${(machine.gpu || []).join("; ") || "?"}`,
    `Summary   ${results.summary.pass} pass, ${results.summary.fail} fail, ${results.summary.skipped} skipped`,
    "",
  ];
  results.checks.forEach((c, i) => {
    lines.push(`${c.status.toUpperCase().padEnd(8)} ${i + 1}. ${c.title}`);
    if (c.reason) lines.push(`         ${c.reason}`);
    for (const a of c.answers || [])
      lines.push(`         ${a.question} ${a.answer}`);
    for (const [key, value] of Object.entries(c.measurements || {}))
      lines.push(
        `         ${key}: ${typeof value === "object" ? JSON.stringify(value) : value}`,
      );
  });
  return lines.join("\n") + "\n";
}

const stamp = (date) =>
  date
    .toISOString()
    .replace(/\.\d+Z$/, "Z")
    .replace(/:/g, "-");

function resultNames(dir, started) {
  const base = path.join(dir, "first-hour-" + stamp(started));
  return { json: base + ".json", txt: base + ".txt", png: base + "-pill.png" };
}

function writeResults(dir, results) {
  fs.mkdirSync(dir, { recursive: true });
  const names = resultNames(dir, new Date(results.started));
  fs.writeFileSync(names.json, JSON.stringify(results, null, 2) + "\n");
  fs.writeFileSync(names.txt, renderText(results));
  return { json: names.json, txt: names.txt };
}

module.exports = {
  CHECKS,
  ALLOWED_COMMANDS,
  VOICE_PHRASES,
  voiceSummary,
  voiceRow,
  Quit,
  Retry,
  parseAnswer,
  parseChoice,
  askChoice,
  ENTER_HELP,
  YN_HELP,
  uiaVerdict,
  tier1Evidence,
  cpuLoadPercent,
  machineReading,
  memorySplit,
  decide,
  scrub,
  pickLines,
  idleVerdict,
  runChecks,
  buildResults,
  renderText,
  stamp,
  resultNames,
  writeResults,
};
