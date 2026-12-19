#!/usr/bin/env node
// One real, harmless Claude request with exactly the flags SkyFall uses, to
// check on the owner's own laptop what the documentation leaves open
// (docs/prompts/02-phase-1b.md sections 01 and 07):
//
//   node scripts/claude-probe.js --yes-use-my-subscription
//   node scripts/claude-probe.js --yes-use-my-subscription --text
//
// With an image (the default) it sends a 64x64 picture of one solid colour,
// chosen at random from red, green and blue on each run, over stdin, and
// asks which colour it is. "Image seen: yes" is printed only when the
// structured answer names that colour, so a reply alone never counts as
// the image being seen. With --text it sends "Reply with the single word
// ready" and no image.
//
// Like SkyFall, it first runs `claude --version` and `claude auth status`
// (the subscription guard) and prints only the resulting state, never that
// output. It never signs in or out and never reads Claude Code's files.
// It prints only: whether the flags were accepted, the event types seen, the
// field NAMES of the init and result messages, a few fixed category values
// (such as apiKeySource) when they are on a known list, how many tools the
// run reported and whether each is on SkyFall's allow-list, whether the
// image was seen, and the three timings. It never prints account values
// (address, organisation, ids, tokens), tool names other than the allowed
// StructuredOutput, the full path of claude, or the reply itself.
const path = require("node:path");
const zlib = require("node:zlib");
const {
  ClaudeCode,
  claudeArgs,
  findClaude,
  allowedTools,
  run,
} = require("../app/intelligence/claude-code");
const { Perf } = require("../app/perf");
const { spawn: spawnProcess } = require("node:child_process");

const consent = "--yes-use-my-subscription";
const colours = Object.freeze({
  red: [220, 30, 30],
  green: [30, 180, 60],
  blue: [30, 60, 220],
});
const textObjective = "Reply with the single word ready";
const imageObjective =
  "The attached image is filled with one solid colour. Is it red, green or blue? Put only that one colour word in answer, and give no steps.";

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buffer) {
  let c = 0xffffffff;
  for (const byte of buffer) c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
}
// A PNG of one solid colour, made here so nothing is read from disk.
function solidPng([r, g, b], size = 64) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header[8] = 8; // bit depth
  header[9] = 2; // truecolour RGB
  const row = Buffer.alloc(1 + size * 3);
  for (let x = 0; x < size; x++) row.set([r, g, b], 1 + x * 3);
  const pixels = Buffer.concat(Array.from({ length: size }, () => row));
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", zlib.deflateSync(pixels)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}
// Whether an answer names exactly the colour that was sent.
function namesColour(answer, colour) {
  const words = new Set(
    String(answer)
      .toLowerCase()
      .match(/[a-z]+/g) || [],
  );
  return (
    words.has(colour) &&
    Object.keys(colours).every((name) => name === colour || !words.has(name))
  );
}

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
    "usage. Claude gets no tools. Nothing on this computer is changed.",
    mode === "image"
      ? "It sends a small picture of one solid colour over stdin and asks which colour it is."
      : "Text only (--text): no image is sent. The request is: " +
        JSON.stringify(textObjective) +
        ".",
    "Before it, it checks the sign-in the way SkyFall does (claude auth status)",
    "and prints only the resulting state.",
    "Only field names, event types, known categories, counts and timings are",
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
  random = Math.random,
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
  const choices = Object.keys(colours);
  const colour =
    choices[Math.floor(random() * choices.length) % choices.length];
  const screenshot =
    "data:image/png;base64," + solidPng(colours[colour]).toString("base64");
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
      mode === "image"
        ? { objective: imageObjective, screenshot }
        : { objective: textObjective },
      { onEvent },
    );
  } catch (error) {
    failure = error;
  } finally {
    claude.close();
  }
  const signIn = claude.checked?.status?.state;
  const ms = (name) => {
    const stats = perf.stats(name);
    return stats.count ? Math.round(stats.median) + " ms" : "not reached";
  };
  // Only the count, and whether each is on SkyFall's allow-list. No tool
  // name is printed except the allowed StructuredOutput.
  const tools = Array.isArray(init?.tools) ? init.tools : null;
  const outside = tools
    ? tools.filter((name) => !allowedTools.includes(name)).length
    : 0;
  const toolLine = !tools
    ? "-"
    : tools.length +
      " (StructuredOutput: " +
      (tools.includes("StructuredOutput") ? "yes" : "no") +
      "; " +
      (outside
        ? outside + " not on the allow-list, names not shown"
        : "all on the allow-list") +
      ")";
  const maxTurns = failure?.detail?.reason === "maxTurns";
  lines.push(
    "Claude Code:     " + path.basename(found.file),
    "Sign-in check:   " + (typeof signIn === "string" ? signIn : "not run"),
    "Input mode:      " + mode,
    "Turn limit:      " + claude.maxTurns,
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
    "  tools:         " + toolLine,
    "Result fields:   " + (names(result) || "no result event"),
    "  subtype:       " + (result ? category("subtype", result.subtype) : "-"),
    "  is_error:      " + (result ? String(result.is_error === true) : "-"),
    "  structured_output: " +
      (result ? ("structured_output" in result ? "present" : "absent") : "-"),
    ...(mode === "text"
      ? [
          "Reply was ready: " +
            (reply
              ? String(/^ready\.?$/i.test(reply.answer.trim()))
              : "no reply"),
          "Image seen:      not tested (--text)",
        ]
      : [
          "Image colour:    " + colour,
          "Image seen:      " +
            (reply && namesColour(reply.answer, colour) ? "yes" : "no") +
            (reply ? "" : " (no reply; see Outcome, or try again with --text)"),
        ]),
    "Outcome:         " +
      (failure
        ? "error " +
          (failure.code || "unknown") +
          (maxTurns ? " (turn limit reached, maxTurns)" : "") +
          ": " +
          (failure.code ? failure.message : "")
        : "ok"),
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

module.exports = { probe, consent, solidPng, namesColour, colours };
