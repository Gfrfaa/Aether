#!/usr/bin/env node
// One real, harmless Claude request with exactly the flags SkyFall uses, to
// check on the owner's own laptop what the documentation leaves open
// (docs/prompts/02-phase-1b.md sections 01 and 07):
//
//   node scripts/claude-probe.js --yes-use-my-subscription
//   node scripts/claude-probe.js --yes-use-my-subscription --text
//
// It sends "Reply with the single word ready" once, with a 1x1 pixel image
// over stdin (or text only with --text), on the subscription Claude Code is
// signed in with. It prints only: whether the flags were accepted, the event
// types seen, the field NAMES of the init and result messages, a few fixed
// category values (such as apiKeySource) when they are on a known list,
// whether the image block was accepted, and the three timings. It never
// prints account values (address, organisation, ids, tokens) or the reply.
// Like SkyFall, it first runs `claude --version` and `claude auth status`
// (the subscription guard) and prints only the resulting state, never that
// output. It never signs in or out and never reads Claude Code's files.
const {
  ClaudeCode,
  claudeArgs,
  findClaude,
  run,
} = require("../app/intelligence/claude-code");
const { Perf } = require("../app/perf");
const { spawn: spawnProcess } = require("node:child_process");

const consent = "--yes-use-my-subscription";
const pixel =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";
const objective = "Reply with the single word ready";
const safeName = /^[A-Za-z_][A-Za-z0-9_]{0,39}$/;
// Fixed categories, printed only when the value is one of these.
const known = {
  apiKeySource: [
    "none",
    "user",
    "project",
    "org",
    "temporary",
    "oauth",
    "claude.ai",
    "ANTHROPIC_API_KEY",
    "apiKeyHelper",
  ],
  permissionMode: [
    "default",
    "acceptEdits",
    "plan",
    "dontAsk",
    "auto",
    "bypassPermissions",
  ],
  subtype: [
    "success",
    "error_max_turns",
    "error_during_execution",
    "error_max_structured_output_retries",
  ],
};

function names(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const all = Object.keys(value);
  const shown = all.filter((name) => safeName.test(name)).slice(0, 60);
  return (
    (shown.join(", ") || "(none)") +
    (all.length > shown.length
      ? " and " + (all.length - shown.length) + " other"
      : "")
  );
}
const category = (field, value) =>
  value === undefined
    ? "absent"
    : known[field].includes(value)
      ? value
      : "not recognised (value not shown)";

function plan(mode) {
  return [
    "SkyFall Claude probe",
    "",
    "This sends ONE short request to Claude through Claude Code, on the",
    "subscription Claude Code is signed in with. It uses a little of your",
    "usage. The request is: " + JSON.stringify(objective) + ".",
    mode === "image"
      ? "A 1x1 pixel image is sent over stdin to test the image path."
      : "Text only (--text): no image is sent.",
    "Claude gets no tools. Nothing on this computer is changed.",
    "Only field names, event types, known categories and timings are",
    "printed, never account details or the reply itself.",
    "",
  ];
}

async function probe({
  argv = process.argv.slice(2),
  env = process.env,
  find = findClaude,
  spawn = spawnProcess,
  exec = run,
} = {}) {
  const mode = argv.includes("--text") ? "text" : "image";
  const lines = plan(mode);
  if (!argv.includes(consent)) {
    lines.push(
      "Not run. To run it, add " + consent + ":",
      "  node scripts/claude-probe.js " +
        consent +
        (mode === "text" ? " --text" : ""),
    );
    return { code: 2, lines };
  }
  const found = find({ env });
  if (!found.file) {
    lines.push("Claude Code:     not found. Nothing was sent.");
    return { code: 1, lines };
  }
  const flags = claudeArgs({ mode }).filter((arg) => arg.startsWith("-"));
  const rejected = new Set();
  const tapped = (file, args, options) => {
    const child = spawn(file, args, options);
    child.stderr?.on("data", (chunk) => {
      // Only a flag SkyFall itself passed is ever named.
      for (const match of String(chunk).matchAll(/option '([^']{1,60})'/g))
        if (flags.includes(match[1].split("=")[0]))
          rejected.add(match[1].split("=")[0]);
    });
    return child;
  };
  const perf = new Perf();
  const claude = new ClaudeCode({
    env,
    find: () => found,
    exec,
    spawn: tapped,
    perf,
    imageVerified: mode === "image",
  });
  const types = new Map();
  const deltas = new Set();
  let init = null;
  let result = null;
  const onEvent = (event) => {
    const key =
      typeof event.subtype === "string" && safeName.test(event.subtype)
        ? event.type + "/" + event.subtype
        : event.type;
    if (safeName.test(event.type)) types.set(key, (types.get(key) || 0) + 1);
    if (event.type === "system" && event.subtype === "init") init = event;
    if (event.type === "result") result = event;
    const delta = event.event?.delta?.type;
    if (typeof delta === "string" && safeName.test(delta)) deltas.add(delta);
  };
  let reply = null;
  let failure = null;
  try {
    reply = await claude.request(
      { objective, ...(mode === "image" && { screenshot: pixel }) },
      { onEvent },
    );
  } catch (error) {
    failure = error;
  } finally {
    claude.close();
  }
  const ms = (name) => {
    const stats = perf.stats(name);
    return stats.count ? Math.round(stats.median) + " ms" : "not reached";
  };
  const tools = Array.isArray(init?.tools)
    ? init.tools.filter(
        (name) => typeof name === "string" && safeName.test(name),
      )
    : null;
  lines.push(
    "Claude Code:     " + found.file,
    "Input mode:      " + mode,
    "Flags accepted:  " +
      (rejected.size
        ? "no, rejected: " + [...rejected].join(", ")
        : init
          ? "yes (the run started)"
          : "unknown (no init event)"),
    "Event types:     " +
      ([...types].map(([key, count]) => key + " ×" + count).join(", ") ||
        "(none)"),
    "Delta types:     " + ([...deltas].join(", ") || "(none)"),
    "Init fields:     " + (names(init) || "no init event"),
    "  apiKeySource:  " +
      (init ? category("apiKeySource", init.apiKeySource) : "-"),
    "  permissionMode:" +
      " " +
      (init ? category("permissionMode", init.permissionMode) : "-"),
    "  tools:         " + (tools ? tools.join(", ") || "(none)" : "-"),
    "Result fields:   " + (names(result) || "no result event"),
    "  subtype:       " + (result ? category("subtype", result.subtype) : "-"),
    "  is_error:      " + (result ? String(result.is_error === true) : "-"),
    "  structured_output: " +
      (result ? ("structured_output" in result ? "present" : "absent") : "-"),
    "Reply was ready: " +
      (reply ? String(/^ready\.?$/i.test(reply.answer.trim())) : "no reply"),
    "Outcome:         " +
      (failure
        ? "error " +
          (failure.code || "unknown") +
          ": " +
          (failure.code ? failure.message : "")
        : "ok"),
    "Image accepted:  " +
      (mode === "text"
        ? "not tested (--text)"
        : reply
          ? "yes"
          : "no, or not reached (see Outcome; try again with --text)"),
    "claude.start:      " + ms("claude.start"),
    "claude.firstToken: " + ms("claude.firstToken"),
    "claude.total:      " + ms("claude.total"),
  );
  return { code: failure ? 1 : 0, lines };
}

if (require.main === module)
  probe().then(
    ({ code, lines }) => {
      console.log(lines.join("\n"));
      process.exitCode = code;
    },
    (error) => {
      console.error("Probe failed: " + (error.code || error.name));
      process.exitCode = 1;
    },
  );

module.exports = { probe, consent };
