#!/usr/bin/env node
// One real, harmless Claude request with exactly the flags Aether uses, to
// check on the owner's own laptop what the documentation leaves open
// (docs/prompts/02-phase-1b.md sections 01 and 07):
//
//   node scripts/claude-probe.js --yes-use-my-subscription
//   node scripts/claude-probe.js --yes-use-my-subscription --text
//   node scripts/claude-probe.js --yes-use-my-subscription --text --tier fast
//   node scripts/claude-probe.js --yes-use-my-subscription --text --warm
//   node scripts/claude-probe.js --yes-use-my-subscription --turn-on-pictures
//
// --turn-on-pictures is a consent of its own (DECISIONS D24): when Claude
// names all four colours right, it leaves a small record in Aether's data
// folder (app/intelligence/image-proof.js), and from then on Aether sends
// Claude a picture of the screen with each request. A wrong answer removes
// the record. An error, a limit or --text leaves it as it was, and without
// the flag nothing is ever written or removed.
// --tier fast|standard|strongest asks with that tier's documented alias
// (app/model-choice.js) and prints which model family answered, read from
// the result's modelUsage names (haiku, sonnet, opus, fable or other; never
// the full name). Run once per tier to confirm the names (LAPTOP row 47).
// --warm starts the warm spare first (D18), waits 3 seconds, then sends the
// request to it, and prints whether the spare was used and how long it
// took to be ready (LAPTOP row 48).
//
// With an image (the default) it sends a 64x64 picture over stdin: a 2x2
// grid of four different colours, drawn at random on each run from six named
// colours, and asks for the four names in reading order. "Image seen: yes"
// is printed only when the structured answer names all four in that order,
// so a blind guess passes one time in 360 and a reply alone never counts as
// the image being seen. With --text it sends "Reply with the single word
// ready" and no image.
//
// Like Aether, it first runs `claude --version` and `claude auth status`
// (the subscription guard) and prints only the resulting state, never that
// output. It never signs in or out and never reads Claude Code's files.
// It prints only: whether the flags were accepted, the event types seen, the
// field NAMES of the init and result messages that are on a known list (any
// other name is only counted, as scripts/claude-detect.js does, since a
// value such as an address could arrive as a name), a few fixed category values
// (such as apiKeySource) when they are on a known list, how many tools the
// run reported and whether each is on Aether's allow-list, whether the
// image was seen, and the three timings. It never prints account values
// (address, organisation, ids, tokens), tool names other than the allowed
// StructuredOutput, the full path of claude, or the reply itself.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const zlib = require("node:zlib");
const {
  ClaudeCode,
  claudeArgs,
  findClaude,
  allowedTools,
  run,
} = require("../app/intelligence/claude-code");
const {
  proofFile,
  minorOf,
  recordProof,
  forgetProof,
} = require("../app/intelligence/image-proof");
const { states } = require("../app/intelligence/provider");
const { Perf } = require("../app/perf");
const { tiers, modelFor } = require("../app/model-choice");
const { spawn: spawnProcess } = require("node:child_process");

const consent = "--yes-use-my-subscription";
const turnOnPictures = "--turn-on-pictures";
// Never the full path: it holds the person's name.
const shownFile = "%APPDATA%\\Aether\\" + proofFile;
// Six colours far apart, so a model that sees the image can't confuse them.
const colours = Object.freeze({
  red: Object.freeze([220, 30, 30]),
  green: Object.freeze([30, 180, 60]),
  blue: Object.freeze([30, 60, 220]),
  yellow: Object.freeze([240, 220, 30]),
  black: Object.freeze([0, 0, 0]),
  white: Object.freeze([255, 255, 255]),
});
const textObjective = "Reply with the single word ready";
const imageObjective =
  "The attached image is a 2 by 2 grid of four squares, each one solid colour: " +
  Object.keys(colours).join(", ") +
  ". Name the colour of each square in reading order (top left, top right, bottom left, bottom right). Put only those four colour words in answer, separated by commas, and give no steps.";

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
// Four different colour names in random order, from the six.
function pickColours(random = Math.random) {
  const left = Object.keys(colours);
  const four = [];
  while (four.length < 4) {
    const at = Math.min(left.length - 1, Math.floor(random() * left.length));
    four.push(...left.splice(Math.max(0, at), 1));
  }
  return four;
}
// A PNG of a 2x2 grid, cells in reading order, made here so nothing is read
// from disk.
function gridPng(names, size = 64) {
  if (
    !Array.isArray(names) ||
    names.length !== 4 ||
    !names.every((name) => Object.hasOwn(colours, name))
  )
    throw Error("Expected four colour names.");
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header[8] = 8; // bit depth
  header[9] = 2; // truecolour RGB
  const half = size / 2;
  const rows = [0, 2].map((first) => {
    const row = Buffer.alloc(1 + size * 3);
    for (let x = 0; x < size; x++)
      row.set(colours[names[first + (x < half ? 0 : 1)]], 1 + x * 3);
    return row;
  });
  const pixels = Buffer.concat(
    Array.from({ length: size }, (_, y) => rows[y < half ? 0 : 1]),
  );
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", zlib.deflateSync(pixels)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}
// Whether an answer names exactly the four colours sent, in reading order,
// and no other colour.
function namesColours(answer, sent) {
  const said = (
    String(answer)
      .toLowerCase()
      .match(/[a-z]+/g) || []
  ).filter((word) => Object.hasOwn(colours, word));
  return (
    said.length === sent.length && said.every((name, i) => name === sent[i])
  );
}

const safeName = /^[A-Za-z_][A-Za-z0-9_]{0,39}$/;
// Field names Claude Code is known to send in the init and result messages.
// Only these are printed; any other name is counted.
const initFields = Object.freeze([
  "type",
  "subtype",
  "cwd",
  "session_id",
  "uuid",
  "tools",
  "mcp_servers",
  "model",
  "permissionMode",
  "slash_commands",
  "apiKeySource",
  "claude_code_version",
  "output_style",
  "agents",
  "skills",
  "plugins",
  "betas",
]);
const resultFields = Object.freeze([
  "type",
  "subtype",
  "is_error",
  "duration_ms",
  "duration_api_ms",
  "num_turns",
  "result",
  "session_id",
  "uuid",
  "total_cost_usd",
  "usage",
  "modelUsage",
  "permission_denials",
  "structured_output",
  "stop_reason",
  "errors",
]);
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

function names(value, list) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const all = Object.keys(value);
  const shown = all.filter((name) => list.includes(name));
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

// Aether's data folder, where the app looks for the record. Windows only,
// and only once Aether has made it.
function dataFolder({
  platform = process.platform,
  env = process.env,
  home = os.homedir(),
} = {}) {
  if (platform !== "win32") return null;
  const dir = path.join(
    env.APPDATA || path.join(home, "AppData", "Roaming"),
    require("../package.json").productName,
  );
  return fs.statSync(dir, { throwIfNoEntry: false })?.isDirectory()
    ? dir
    : null;
}

// How the record is kept when the person asked for it, or null.
function pictureSave(argv) {
  const dir = argv.includes(turnOnPictures) ? dataFolder() : null;
  return (
    dir && {
      record: (version) => recordProof(dir, version),
      forget: () => forgetProof(dir),
    }
  );
}

// What --turn-on-pictures says yes to. Shown before anything is sent, here
// and by scripts/sight-check.js.
const pictureConsent = Object.freeze([
  "If Claude names the colours right, Aether will from then on send a",
  "picture of your screen to Claude (Anthropic) with each request to",
  "Claude. Deleting " + shownFile + " turns it off.",
  "That takes up to a minute to work. The picture is of the whole screen,",
  "so a window of an app Aether leaves alone is in it when it can be seen",
  "behind the app in front. Claude can then also propose clicks and typing,",
  "with the same checks and questions as any AI.",
]);

function plan(mode, turnOn) {
  return [
    "Aether Claude probe",
    "",
    "This sends ONE short request to Claude through Claude Code, on the",
    "subscription Claude Code is signed in with. It uses a little of your",
    ...(turnOn
      ? ["usage. Claude gets no tools.", ...pictureConsent]
      : ["usage. Claude gets no tools. Nothing on this computer is changed."]),
    mode === "image"
      ? "It sends a small picture of four coloured squares over stdin and asks for their colours."
      : "Text only (--text): no image is sent. The request is: " +
        JSON.stringify(textObjective) +
        ".",
    "Before it, it checks the sign-in the way Aether does (claude auth status)",
    "and prints only the resulting state.",
    "Only field names, event types, known categories, counts and timings are",
    "printed, never account details or the reply itself.",
    "",
  ];
}

// Which family a model name in modelUsage belongs to. Only the family is
// printed: a full name is never shown.
function family(name) {
  const found = ["haiku", "sonnet", "opus", "fable"].filter((word) =>
    String(name).toLowerCase().includes(word),
  );
  return found.length === 1 ? found[0] : "other";
}
function answeredBy(result) {
  const usage = result?.modelUsage;
  if (!usage || typeof usage !== "object" || Array.isArray(usage))
    return "not reported";
  const families = [...new Set(Object.keys(usage).map(family))].sort();
  return families.join(", ") || "not reported";
}

// save: how the record is kept, { record(version), forget() }. Without it,
// as in the tests, there is nothing this could write or remove.
// tell: is handed the plan before anything is sent. Without it the plan is
// the first of the returned lines.
async function probe({
  argv = process.argv.slice(2),
  env = process.env,
  find = findClaude,
  spawn = spawnProcess,
  exec = run,
  random = Math.random,
  pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  save,
  tell,
} = {}) {
  const mode = argv.includes("--text") ? "text" : "image";
  const warm = argv.includes("--warm");
  const at = argv.indexOf("--tier");
  const tier = at >= 0 ? argv[at + 1] : undefined;
  const asked = argv.includes(turnOnPictures);
  const turnOn = asked && mode === "image";
  const lines = plan(mode, turnOn);
  if (tell) tell(lines.splice(0));
  const pictures = (text) => "Pictures:        " + text;
  const asBefore = "left as they were. ";
  const untouched = asked ? [pictures(asBefore + "Nothing was sent.")] : [];
  if (tier !== undefined && !tiers.includes(tier)) {
    lines.push(
      "Not run. --tier must be one of: " + tiers.join(", ") + ".",
      ...untouched,
    );
    return { code: 2, lines };
  }
  if (!argv.includes(consent)) {
    lines.push(
      "Not run. To run it, add " + consent + ":",
      "  node scripts/claude-probe.js " +
        consent +
        (asked ? " " + turnOnPictures : "") +
        (mode === "text" ? " --text" : ""),
      ...untouched,
    );
    return { code: 2, lines };
  }
  if (turnOn && !save) {
    lines.push(
      "Not run. Aether’s data folder isn’t on this computer. Open Aether once,",
      "then run this again. Pictures can be turned on on Windows only.",
      ...untouched,
    );
    return { code: 2, lines };
  }
  const found = find({ env });
  if (!found.file) {
    lines.push("Claude Code:     not found. Nothing was sent.", ...untouched);
    return { code: 1, lines };
  }
  const flags = claudeArgs({ mode }).filter((arg) => arg.startsWith("-"));
  const rejected = new Set();
  const tapped = (file, args, options) => {
    const child = spawn(file, args, options);
    child.stderr?.on("data", (chunk) => {
      // Only a flag Aether itself passed is ever named.
      for (const match of String(chunk).matchAll(/option '([^']{1,60})'/g))
        if (flags.includes(match[1].split("=")[0]))
          rejected.add(match[1].split("=")[0]);
    });
    return child;
  };
  const perf = new Perf();
  const sent = pickColours(random);
  const screenshot =
    "data:image/png;base64," + gridPng(sent).toString("base64");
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
  let spare = "not asked (no --warm)";
  try {
    if (warm) {
      spare = (await claude.warm({ tier })) ? "ready" : "not started";
      await pause(3000);
    }
    reply = await claude.request(
      mode === "image"
        ? { objective: imageObjective, screenshot }
        : { objective: textObjective },
      { onEvent, ...(tier ? { tier } : {}) },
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
  // Only the count, and whether each is on Aether's allow-list. No tool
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
  const seen = mode === "image" && !!reply && namesColours(reply.answer, sent);
  // Whether this run changes what Aether sends, and what to say about it.
  const settle = () => {
    if (!asked)
      return mode === "image"
        ? "not changed. To turn them on, add " + turnOnPictures + "."
        : "not changed.";
    if (!turnOn) return asBefore + "--text sends no picture.";
    if (failure || !reply) return asBefore + "The check didn’t finish.";
    try {
      if (!seen) {
        save.forget();
        return "off. Claude didn’t name the colours right.";
      }
      const version = claude.checked?.status?.version;
      if (signIn !== states.ready || !minorOf(version))
        return asBefore + "The sign-in or version isn’t known.";
      if (rejected.size || !tools || outside)
        return asBefore + "Claude Code didn’t start the way Aether needs.";
      save.record(version);
      return (
        "on. Aether now sends Claude a picture of your screen with each " +
        "request to Claude. Delete " +
        shownFile +
        " to turn it off."
      );
    } catch (error) {
      // The code only: a file error's message holds the full path.
      return (
        "not changed. " +
        shownFile +
        " couldn’t be " +
        (seen ? "written" : "removed. Delete it yourself") +
        " (" +
        (error.code || error.name) +
        ")."
      );
    }
  };
  const maxTurns = failure?.detail?.reason === "maxTurns";
  const used = perf.stats("claude.warm.used");
  if (warm && spare === "ready")
    spare = used.count && used.median === 1 ? "used" : "ready, not used";
  lines.push(
    "Claude Code:     " + path.basename(found.file),
    "Sign-in check:   " + (typeof signIn === "string" ? signIn : "not run"),
    "Input mode:      " + mode,
    "Turn limit:      " + claude.maxTurns,
    "Model asked:     " +
      (tier ? tier + " (" + modelFor(tier) + ")" : "default"),
    "Model answered:  " + answeredBy(result),
    "Warm spare:      " + spare,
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
    "Init fields:     " + (names(init, initFields) || "no init event"),
    "  apiKeySource:  " +
      (init ? category("apiKeySource", init.apiKeySource) : "-"),
    "  permissionMode:" +
      " " +
      (init ? category("permissionMode", init.permissionMode) : "-"),
    "  tools:         " + toolLine,
    "Result fields:   " + (names(result, resultFields) || "no result event"),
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
          "Image colours:   " + sent.join(", "),
          "Image seen:      " +
            (seen ? "yes" : "no") +
            (reply ? "" : " (no reply; see Outcome, or try again with --text)"),
        ]),
    pictures(settle()),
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
    ...(warm ? ["claude.warm.ready: " + ms("claude.warm.ready")] : []),
  );
  return { code: failure ? 1 : 0, lines };
}

if (require.main === module) {
  probe({
    tell: (lines) => console.log(lines.join("\n")),
    save: pictureSave(process.argv),
  }).then(
    ({ code, lines }) => {
      console.log(lines.join("\n"));
      process.exitCode = code;
    },
    (error) => {
      console.error("Probe failed: " + (error.code || error.name));
      process.exitCode = 1;
    },
  );
}

module.exports = {
  probe,
  answeredBy,
  consent,
  turnOnPictures,
  dataFolder,
  pictureConsent,
  pictureSave,
  gridPng,
  pickColours,
  namesColours,
  colours,
  initFields,
  resultFields,
};
