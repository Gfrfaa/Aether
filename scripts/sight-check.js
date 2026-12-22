#!/usr/bin/env node
// One check the owner runs once, on their own Claude plan:
//
//   node scripts/sight-check.js --yes-use-my-subscription --turn-on-pictures
//
//   1. Sight: the colour check of scripts/claude-probe.js. A right answer
//      turns on pictures for Claude in Aether (DECISIONS D24); without
//      --turn-on-pictures nothing is written. Anything but a right answer
//      ends the check.
//   2. Speed: does the fast tier, or the words of a page instead of a
//      picture, answer sooner and just as well?
//   3. Video: does Claude follow a clip better from 4 or from 9 moments?
//
// It sends only the made-up pictures and page in scripts/sight-check/
// (draw.js there draws them) and never looks at the real screen. No request
// is sent twice. Claude's words are marked here and then dropped: only
// numbers are printed and saved.
const fs = require("node:fs");
const path = require("node:path");
const { spawn: spawnProcess } = require("node:child_process");
const { performance } = require("node:perf_hooks");
const { setTimeout: wait } = require("node:timers/promises");
const { ClaudeCode, finalError } = require("../app/intelligence/claude-code");
const { errors, ProviderError } = require("../app/intelligence/provider");
const { Perf } = require("../app/perf");
const {
  probe,
  consent,
  turnOnPictures,
  pictureConsent,
  pictureSave,
} = require("./claude-probe");
const { stamp } = require("./first-hour-lib");

const folder = path.join(__dirname, "sight-check");
const command = `node scripts/sight-check.js ${consent} ${turnOnPictures}`;
const triesEach = 8;
const arms = Object.freeze([
  {
    id: "P1",
    name: "picture, standard, waiting",
    tier: "standard",
    warm: true,
  },
  { id: "P2", name: "picture, fast, waiting", tier: "fast", warm: true },
  { id: "P3", name: "picture, fast, cold", tier: "fast" },
  { id: "W", name: "words, fast, cold", tier: "fast", words: true },
]);
const sheets = Object.freeze(["2x2", "3x3"]);
const total = 1 + arms.length * triesEach + sheets.length;
// Reading a page on this laptop, measured on made-up pages: 169 to 259 ms.
const readingMs = 200;
// What a change has to save to be worth making.
const worthMs = 500;
const outages = [errors.unavailable, errors.offline, errors.crashed];

const questions = Object.freeze([
  { ask: "How many crates did Osterwick ship in week 3?", want: "417" },
  { ask: "Who leads the repair of the tide gate?", want: "Ilsa Venn" },
  { ask: "Which code do you ask for to claim the green bag?", want: "KT-5829" },
  { ask: "How many seats are left on the Saturday trip?", want: "37" },
]);
const sheetQuestion = (sheet) =>
  `The picture is a ${sheet} sheet of moments from one 8 second clip, in reading order, evenly spaced from its start to its end. ` +
  "Put exactly these five parts in answer, separated by |, and give no steps. " +
  "FIRST: the first score | LAST: the last score | SUBTITLE: the subtitle, word for word | " +
  "MOVED: which shape moved, from which side to which side | " +
  "ORDER: the words lamp, score and subtitle in the order in which the lamp changed colour, the score changed and the subtitle appeared";

// Letters and numbers only, with a space at both ends, so that "17 9" is
// not found in "117 9".
const plain = (text) =>
  ` ${text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()} `;
const has = (answer, want) => plain(answer).includes(plain(want));

// The five parts by their labels, or by their places when a label is missing.
function markSheet(answer) {
  const label = /\b(?:first|last|subtitle|moved|order)(?: score)?\W*:/i;
  const labelled = answer.split(label).slice(1);
  const parts =
    labelled.length === 5
      ? labelled
      : answer.split(/[|\n]/).filter((part) => part.trim());
  const [first, last, subtitle, moved, order] = Array.from(
    { length: 5 },
    (_, i) => plain(parts[i] ?? ""),
  );
  // The first two numbers, so team names or "to" can stand between them.
  const score = (part) => (part.match(/\d+/g) ?? []).slice(0, 2).join(":");
  // What comes before the first "left" names the shape that moved.
  const [mover, path = ""] = moved.split(" left");
  return {
    first: score(first) === "14:9",
    last: score(last) === "17:9",
    subtitle: has(subtitle, "meet me at the old lamp house after nine"),
    moved:
      mover.includes(" triangle") &&
      !/ circle| right/.test(mover) &&
      path.includes(" right"),
    order: / subtitle .*score .*lamp /.test(order),
  };
}

const plan = (turnOn) => [
  "Aether sight check",
  "",
  `This sends ${total} requests to Claude through Claude Code, on the`,
  "subscription Claude Code is signed in with: 1 to see whether Claude gets a",
  `picture, ${arms.length * triesEach} to time its answers and ${sheets.length} about a made-up clip. It uses some of`,
  "your usage. Claude gets no tools, and no request is sent twice.",
  "Nothing on your real screen is captured. Only made-up pictures and a",
  "made-up page from this folder are sent.",
  ...(turnOn
    ? pictureConsent
    : ["Pictures for Claude in Aether are left as they are."]),
  "It stops at a usage limit, at a sign-in problem, when Claude can't be",
  "reached twice in a row, after 15 minutes or when you press Ctrl+C. Only",
  "numbers are saved, never Claude's words.",
  "",
];

function spread(values) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const half = sorted.length / 2;
  return {
    median: (sorted[Math.ceil(half) - 1] + sorted[Math.floor(half)]) / 2,
    min: sorted[0],
    max: sorted.at(-1),
  };
}
const seconds = (ms) => (ms / 1000).toFixed(1) + " s";
const shown = (stats) =>
  stats
    ? `${seconds(stats.median)} (${seconds(stats.min)} to ${seconds(stats.max)})`
    : "not seen";

// arms by id: { tries, right, waiting, whole: median ms }. The rules of the saved
// design (docs: LAPTOP row 109), in plain words.
function verdict({ P1, P2, P3, W }) {
  if ([P1, P2, P3, W].some((arm) => arm.tries < triesEach))
    return ["No verdict: not every try was made."];
  const waited = Math.min(P1.waiting, P2.waiting);
  if (waited < triesEach)
    return [
      `No verdict: a waiting process was used only ${waited} of ${triesEach} times.`,
    ];
  const accurate = (arm) => arm.right > 0 && arm.right >= P1.right;
  const wins = [
    [P2, "with a waiting process"],
    [P3, "from a cold start"],
  ].filter(([arm]) => accurate(arm) && P1.whole - arm.whole >= worthMs);
  const lines = wins.length
    ? [
        "The fast tier with a picture wins: " +
          wins
            .map(
              ([arm, how]) => `${seconds(P1.whole - arm.whole)} sooner ${how}`,
            )
            .join(", ") +
          ", with at least as many right answers as the standard tier.",
      ]
    : [];
  const pictures = [P1, P2, P3].filter(accurate);
  const saved =
    Math.min(...pictures.map((arm) => arm.whole)) - (W.whole + readingMs);
  if (
    pictures.length &&
    pictures.every((arm) => W.right >= arm.right) &&
    saved >= worthMs
  )
    lines.push(
      `Words win: ${seconds(saved)} sooner than the best picture with as many right answers, with the time to read the page counted.`,
    );
  return lines.length
    ? lines
    : [
        "Keep it as it is: nothing was at least 0.5 s sooner with as many right answers.",
      ];
}

async function check({
  argv = process.argv.slice(2),
  env = process.env,
  find,
  exec,
  spawn = spawnProcess,
  random,
  pause = wait,
  save = pictureSave(argv),
  say = console.log,
  signal,
  limitMs = 15 * 60 * 1000,
  timeoutMs, // Of one request: Aether's own, except in tests.
  dir = path.join(__dirname, "..", "results"),
} = {}) {
  const agreed = argv.includes(consent);
  // The command printed below has both flags, so its plan does too.
  for (const line of plan(!agreed || argv.includes(turnOnPictures))) say(line);
  if (!agreed) {
    say("Not run. Nothing was sent. To run it:");
    say("  " + command);
    return 2;
  }
  const read = (name, how) => fs.readFileSync(path.join(folder, name), how);
  const picture = (name) =>
    "data:image/jpeg;base64," + read(name).toString("base64");
  const page = picture("page.jpg");
  const words = read("page.txt", "utf8");
  const clips = sheets.map((sheet) => picture(`sheet-${sheet}.jpg`));

  const limit = AbortSignal.timeout(limitMs);
  const stop = signal ? AbortSignal.any([signal, limit]) : limit;
  const started = new Date();
  const tries = [];
  const video = [];
  let sent = 0;
  let sight = false;
  let stopped = null;
  const claude = new ClaudeCode({
    env,
    find,
    exec,
    spawn,
    timeoutMs,
    imageVerified: true,
  });

  let down = false; // The request before this one never got through.
  // One request, sent as the app sends one, and timed. An unusable or late
  // answer is a wrong answer. One request that Claude can't take is a failed
  // try without a time; a second in a row, or any other error, ends the check.
  async function ask(input, { tier, warm }) {
    const perf = (claude.perf = new Perf());
    // Aether asks for the sign-in again after a minute. Asked before every
    // try instead, so that no single try pays for it.
    claude.forget();
    await claude.requireReady({ signal: stop });
    if (warm) {
      await claude.warm({ tier, signal: stop });
      await pause(3000, undefined, { signal: stop });
    }
    stop.throwIfAborted();
    let first = null;
    let answer = "";
    let failed;
    let lastRetry = null;
    sent++;
    const began = performance.now();
    const passed = () => Math.round(performance.now() - began);
    try {
      const onText = () => (first ??= passed());
      // As openRound() does: output after a retry means the retry is over.
      const onEvent = ({ type, subtype, error }) => {
        if (type === "system" && subtype === "api_retry") lastRetry = { error };
        else if (type === "stream_event" || type === "assistant")
          lastRetry = null;
      };
      ({ answer } = await claude.request(input, {
        tier,
        signal: stop,
        onText,
        onEvent,
      }));
    } catch (caught) {
      // A time-out during Claude Code's own retries is what it retried for:
      // a usage limit, or Claude being busy.
      const error =
        (caught.code === errors.timeout && finalError("", lastRetry)) || caught;
      if (outages.includes(error.code)) {
        if (down) throw error;
        failed = error.code;
        // A broken process turns waiting ones off until Aether restarts
        // (WARM-4). Here every other try still needs its own.
        claude.warmOff = false;
        say("  One request failed: " + error.message);
      } else if (![errors.badReply, errors.timeout].includes(error.code))
        throw error;
    }
    down = !!failed;
    const whole = failed ? null : passed();
    const waiting = perf.stats("claude.warm.used").median === 1;
    return { answer, times: { first, whole, waiting, failed } };
  }

  try {
    say("1. Sight");
    const { lines } = await probe({
      argv: argv.filter((arg) => [consent, turnOnPictures].includes(arg)),
      env,
      find,
      exec,
      random,
      // Stop wins over an answer that was already on its way.
      save: save && {
        ...save,
        record: (version) => {
          if (stop.aborted)
            throw new ProviderError(errors.cancelled, "Stopped.");
          save.record(version);
        },
      },
      tell: () => {}, // The plan above already said it.
      spawn: (...args) => {
        stop.throwIfAborted();
        const child = spawn(...args);
        sent++;
        stop.addEventListener("abort", () => child.kill(), { once: true });
        return child;
      },
    });
    sight = lines.some((line) => /^Image seen: +yes$/.test(line));
    // Said before anything can end the check: what Aether sends from now on.
    const pictures = (line) => line.startsWith("Pictures:");
    for (const line of lines.filter(pictures)) say("  " + line);
    stop.throwIfAborted();
    if (!sight) {
      for (const line of lines) if (!pictures(line)) say("  " + line);
      stopped = "sight";
      say("Claude didn’t show that it sees a picture. Nothing more was sent.");
    } else {
      say("  Claude named all four colours right: it gets the picture.");

      say("2. Speed");
      for (let round = 0; round < triesEach; round++) {
        const { ask: question, want } = questions[round % questions.length];
        for (let i = 0; i < arms.length; i++) {
          // Every arm in each round, starting with another one each time.
          const arm = arms[(round + i) % arms.length];
          // The number makes each request new, so that Claude never
          // reuses its work on the same words and picture.
          const objective = `${question} Put only that in answer and give no steps. (Check ${tries.length + 1}.)`;
          const { answer, times } = await ask(
            arm.words
              ? {
                  objective: `${objective}\n\nThe words on the page:\n${words}`,
                }
              : { objective, screenshot: page },
            arm,
          );
          tries.push({
            arm: arm.id,
            question: (round % questions.length) + 1,
            ...times,
            right: has(answer, want),
          });
        }
        say(`  ${tries.length} of ${arms.length * triesEach} done`);
      }

      say("3. Video");
      for (const [i, sheet] of sheets.entries()) {
        const { answer, times } = await ask(
          { objective: sheetQuestion(sheet), screenshot: clips[i] },
          { tier: "standard" },
        );
        video.push({
          sheet,
          ...times,
          parts: answer ? markSheet(answer) : null,
        });
        say(`  ${i + 1} of ${sheets.length} done`);
      }
    }
  } catch (error) {
    const late = limit.aborted && !signal?.aborted;
    stopped = late
      ? "timeLimit"
      : stop.aborted
        ? errors.cancelled
        : error.code || error.name;
    say(
      late
        ? "Stopped: the 15 minutes are over."
        : stop.aborted
          ? "Stopped by you."
          : // Only Aether's own fixed words: another error can hold a path.
            "Stopped: " +
            (error instanceof ProviderError ? error.message : stopped),
    );
  } finally {
    claude.close();
  }

  say("");
  say(`Results: ${sent} of ${total} requests sent`);
  const byArm = {};
  for (const { id, name } of arms) {
    const rows = tries.filter((row) => row.arm === id);
    const first = spread(
      rows.map((row) => row.first).filter((ms) => ms !== null),
    );
    const whole = spread(
      rows.map((row) => row.whole).filter((ms) => ms !== null),
    );
    const right = rows.filter((row) => row.right).length;
    const waiting = rows.filter((row) => row.waiting).length;
    const failed = rows.filter((row) => row.failed).length;
    byArm[id] = { tries: rows.length, right, failed, waiting, first, whole };
    if (rows.length)
      say(
        `  ${id} ${name}: first words ${shown(first)}, whole answer ${shown(whole)}, right ${right} of ${rows.length}` +
          (failed ? `, ${failed} not answered` : "") +
          (arms.find((arm) => arm.id === id).warm
            ? `, waiting process used ${waiting} times`
            : ""),
      );
  }
  let decided = [];
  if (tries.length) {
    say(
      "  Reading a page on this laptop adds about 0.2 s to W (measured earlier on made-up pages: 169 to 259 ms).",
    );
    decided = verdict(
      Object.fromEntries(
        Object.entries(byArm).map(([id, arm]) => [
          id,
          { ...arm, whole: arm.whole?.median },
        ]),
      ),
    );
    for (const line of decided) say("  " + line);
  }
  const score = ({ parts }) => Object.values(parts).filter(Boolean).length;
  for (const clip of video)
    say(
      clip.parts
        ? `  ${clip.sheet}: ${score(clip)} of 5 right in ${seconds(clip.whole)} (` +
            Object.entries(clip.parts)
              .map(([part, right]) => `${part} ${right ? "right" : "wrong"}`)
              .join(", ") +
            ")"
        : `  ${clip.sheet}: no answer`,
    );
  if (video.filter((clip) => clip.parts).length === sheets.length) {
    const [four, nine] = video.map(score);
    say(
      four === nine
        ? "  Both sheets did equally well."
        : `  The ${four > nine ? sheets[0] : sheets[1]} sheet did better.`,
    );
  }

  const name = `sight-check-${stamp(started)}.json`;
  try {
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(
      path.join(dir, name),
      JSON.stringify(
        {
          started,
          finished: new Date(),
          claudeCode: claude.checked?.status?.version ?? null,
          sent,
          total,
          stopped,
          sight,
          arms: byArm,
          verdict: decided,
          video,
          tries,
        },
        null,
        2,
      ) + "\n",
    );
    say(`Send back this file: results/${name}`);
  } catch (error) {
    // The code only: a file error's message holds the full path.
    say(`The results couldn’t be saved (${error.code || error.name}).`);
  }
  return stopped ? 1 : 0;
}

if (require.main === module) {
  const controller = new AbortController();
  process.once("SIGINT", () => controller.abort());
  check({ signal: controller.signal }).then(
    (code) => (process.exitCode = code),
    (error) => {
      console.error("The check failed: " + (error.code || error.name));
      process.exitCode = 1;
    },
  );
}

module.exports = { check, folder, markSheet, questions, total, verdict };
