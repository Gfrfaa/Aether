const { createHash } = require("node:crypto");
const { powerOk, batteryLevel } = require("./schedule");

// Offers (Phase 9, PRODUCT.md PROACT-1 to PROACT-15, DECISIONS D80 to D83): the
// rules, with nothing of the screen, a window or a model in them.
//
// Off until the person's own yes (the `offers` setting is exactly true). Until
// they answered, there is only the question whether they want offers, "hello".
// Off, no rule runs, nothing is read and no timer exists. The rules here read only
// Aether's own local store (app/store.js): task history as tool codes and
// times, paused checkpoints, learned procedures' steps and names, and earlier
// offers. What other parts of Aether know (`others`: app/offer-sources.js,
// app/habits.js) comes in as a kind, a code and values for Aether's own
// sentences. Never the screen, a file, the clipboard, a browser, a notification or
// a model: no text from outside can make an offer.
//
// An offer is only shown. An answer needs the person's own click
// (`origin: "owner"`) on one they have had in front of them for half a
// second; what comes back is a hand-off naming what to start, which main.js
// starts as the person's own request, with every review it always has. No
// timer, look, event or model reply reaches answer().
//
// One waits at a time, at most ten a day, and only at a good moment (hold()).
// A held offer records nothing and uses nothing up.

const MINUTE = 60e3;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
// What there is to offer, the most useful first.
const KINDS = Object.freeze([
  "battery",
  "disk",
  // The person said yes to its time, so it comes before the rest.
  "habit",
  "missed",
  "back",
  "brief",
  "usual",
  "resume",
  "spot",
  "repeat",
]);
const WARNINGS = new Set(["battery", "disk"]);
// The first question (PROACT-14): on this many days at most.
const HELLO = Object.freeze({ kind: "hello", about: digest("hello", "") });
const HELLO_DAYS = 3;
const DEFAULT_DAILY = 10;
// The last two of the day are kept for warnings.
const ORDINARY_DAILY = 8;
const IN_A_ROW = 3;
const GAP = HOUR;
// For a warning, and for a habit, which has its own time.
const SHORT_GAP = 10 * MINUTE;
// A little more than GAP: an offer is recorded a moment after its look began,
// and the next look must not come too early by that moment.
const TICK = GAP + MINUTE;
// Later looks at something that is due but held. Then the next moment.
const RETRIES = [1, 2, 5, 10, 15].map((minutes) => minutes * MINUTE);
const UNANSWERED_REST = 14 * DAY;
// How long an answer has to be on screen before a click on it counts.
const SETTLE = 500;
// Seconds without a key or the mouse, and how far the pointer is from where the
// line will be, in DIP.
const STILL = 3;
const NEAR = 60;
const HISTORY_DAYS = 30;
const USUAL_DAYS = 21;
const USUAL_RUNS = 3;
const USUAL_WINDOW = 45 * MINUTE;
// A run this recent was the usual one, also from before midnight.
const USUAL_AGAIN = 12 * HOUR;
const RESUME_AFTER = HOUR;

function dailyLimit(value) {
  return Number.isInteger(value) && value >= 1 && value <= 10
    ? value
    : DEFAULT_DAILY;
}

// A short code for what an offer is about; the store keeps this, never the
// steps or a name.
function digest(kind, key) {
  return createHash("sha256")
    .update(kind + "\u0000" + key)
    .digest("hex")
    .slice(0, 16);
}

// Step codes as history keeps them ("click") and as a learned procedure
// names them ("desktop.click"; a click by name, "workflow.click_named", runs
// as a click, Phase 8D).
const bare = (tool) =>
  typeof tool !== "string"
    ? ""
    : tool === "workflow.click_named"
      ? "click"
      : tool.replace(/^desktop\./, "");
function sequence(tools) {
  return Array.isArray(tools) ? tools.map(bare).filter(Boolean) : [];
}
function procedureSteps(procedure) {
  if (Array.isArray(procedure?.plan))
    return sequence(procedure.plan.map((row) => row?.tool));
  return sequence(procedure?.tools);
}
const keyOf = (steps) => steps.join(">");
function startOfDay(time) {
  const d = new Date(time);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}
function minuteOfDay(time) {
  const d = new Date(time);
  return d.getHours() * 60 + d.getMinutes();
}

// Every offer the store has a reason for now. Pure: the records come from the
// store and nothing else. `canRun`: a learned procedure can run here.
// `canResume(id)`: Aether still has the words of that paused task.
function candidates({
  tasks = [],
  procedures = [],
  now,
  canRun = false,
  canResume = () => false,
  hours = 24,
}) {
  const out = [];
  const finished = tasks.filter(
    (task) =>
      task?.status === "done" &&
      Number.isSafeInteger(task.startedAt) &&
      task.startedAt <= now &&
      now - task.startedAt <= HISTORY_DAYS * DAY,
  );
  const learned = procedures
    .filter((p) => p?.approved === true && typeof p.id === "string")
    .map((p) => ({ id: p.id, name: p.name, steps: procedureSteps(p) }))
    .filter((p) => p.steps.length >= 2 && typeof p.name === "string");
  const covered = new Set(learned.map((p) => keyOf(p.steps)));

  const paused = tasks
    .filter(
      (task) =>
        task?.status === "paused" &&
        typeof task.id === "string" &&
        Number.isSafeInteger(task.pausedAt) &&
        now - task.pausedAt >= RESUME_AFTER &&
        now - task.pausedAt <= hours * 3600e3 &&
        canResume(task.id) === true,
    )
    .sort((a, b) => b.pausedAt - a.pausedAt);
  for (const task of paused)
    out.push({
      kind: "resume",
      about: digest("resume", task.id),
      ref: task.id,
      values: { hours: Math.floor((now - task.pausedAt) / 3600e3) },
    });

  if (canRun) {
    const recent = Math.min(startOfDay(now), now - USUAL_AGAIN);
    const minute = minuteOfDay(now);
    for (const p of learned) {
      // Only runs of the procedure itself: 8D names it as the task's
      // parent. A task without one is never counted.
      const runs = finished.filter(
        (task) =>
          task.parent === p.id && now - task.startedAt <= USUAL_DAYS * DAY,
      );
      if (runs.some((task) => task.startedAt >= recent)) continue;
      const days = new Set(
        runs
          .filter((task) => {
            const gap = Math.abs(minuteOfDay(task.startedAt) - minute);
            return Math.min(gap, 1440 - gap) * 60e3 <= USUAL_WINDOW;
          })
          .map((task) => startOfDay(task.startedAt)),
      );
      if (days.size >= USUAL_RUNS)
        out.push({
          kind: "usual",
          about: digest("usual", p.id),
          ref: p.id,
          values: { name: p.name, days: days.size },
        });
    }
  }

  const groups = new Map();
  for (const task of finished) {
    const steps = sequence(task.tools);
    if (steps.length < 2) continue;
    const key = keyOf(steps);
    if (covered.has(key)) continue;
    const group = groups.get(key) ?? { steps: steps.length, count: 0 };
    group.count++;
    groups.set(key, group);
  }
  const repeated = [...groups.entries()]
    .filter(([, group]) => group.count >= 3)
    .sort((a, b) => b[1].count - a[1].count);
  for (const [key, group] of repeated)
    out.push({
      kind: "repeat",
      about: digest("repeat", key),
      values: { count: group.count, steps: group.steps },
    });
  return out;
}

const isWarning = (kind) => WARNINGS.has(kind);
// How many in a row without an answer before that offer rests.
const patience = (kind) =>
  isWarning(kind) ? Infinity : kind === "brief" || kind === "habit" ? 5 : 2;

// What the person's earlier choices say about one offer now: null when it may
// be shown, or why not. choose() looks at every Never. `since` is when what it
// is about began: a time on battery, a habit's time today, a check's last run,
// or a drive with still less room.
function stateOf(records, { kind, about, since }, now) {
  const mine = records
    .filter((r) => r.about === about)
    .sort((a, b) => a.createdAt - b.createdAt);
  const last = mine.at(-1);
  if (!last) return null;
  // Once for each time the laptop runs on battery. Without knowing when that
  // began it rests.
  if (kind === "battery") return last.createdAt < since ? null : "discharge";
  // Unanswered: shown, and the next thing about it was another showing, or
  // nothing at all. A long rest starts the count again.
  let row = 0;
  for (const [i, record] of mine.entries()) {
    if (record.outcome !== "shown") row = 0;
    else if (
      mine[i - 1]?.outcome === "shown" &&
      record.createdAt - mine[i - 1].createdAt >= UNANSWERED_REST
    )
      row = 1;
    else row++;
  }
  const age = now - last.createdAt;
  const today = last.createdAt >= startOfDay(now);
  if (row >= patience(kind) && age < UNANSWERED_REST) return "ignored";
  if (kind === "habit") return last.createdAt >= since ? "today" : null;
  // Once a day. A full drive is never given up, but it must leave room for the
  // others and one of the day's last two for the battery.
  if (today && ["brief", "disk", "missed"].includes(kind)) return "today";
  if (kind === "brief") return null;
  // Whatever became of it was about the run before.
  if (kind === "missed") return last.createdAt >= since ? "today" : null;
  if (kind === "disk")
    return last.createdAt >= (since ?? 0) &&
      age < (last.outcome === "accepted" ? 7 : 3) * DAY
      ? "rests"
      : null;
  if (last.outcome === "snoozed" && age < DAY) return "snoozed";
  if (
    last.outcome === "accepted" &&
    (kind === "repeat" ? age < 7 * DAY : today)
  )
    return "accepted";
  return null;
}

// Whether today still has room for one of this kind (PROACT-4). The store
// counts, so Aether starting again changes nothing.
function room(records, kind, now, daily) {
  const today = records.filter((r) => r.createdAt >= startOfDay(now));
  const shown = today.filter((r) => r.outcome === "shown");
  const latest = records.findLast((r) => r.outcome === "shown");
  if (shown.length >= daily) return false;
  const gap = isWarning(kind) || kind === "habit" ? SHORT_GAP : GAP;
  if (latest && now - latest.createdAt < gap) return false;
  if (isWarning(kind)) return true;
  const ordinary = today.filter((r) => !isWarning(r.kind));
  // The brief is there to be read: closing it refuses nothing.
  let row = 0;
  for (const { kind: each, outcome } of ordinary)
    if (each === "brief") continue;
    else if (outcome === "shown") row++;
    else if (outcome === "accepted") row = 0;
  if (kind === "spot" && shown.some((r) => r.kind === "spot")) return false;
  return (
    row < IN_A_ROW &&
    shown.filter((r) => !isWarning(r.kind)).length < ORDINARY_DAILY
  );
}

// When an offer nobody answered leaves.
function lasts(kind, now) {
  if (kind === "brief") return new Date(now).setHours(14, 0, 0, 0);
  return now + (kind === "habit" || kind === "usual" ? 45 * MINUTE : 2 * HOUR);
}

// How far a point is from a rectangle.
const distance = (point, box) =>
  Math.hypot(
    Math.max(box.x - point.x, 0, point.x - box.x - box.width),
    Math.max(box.y - point.y, 0, point.y - box.y - box.height),
  );

// Why now is not a good moment, or null (PROACT-5, PROACT-6). Every fact must
// say so plainly; a missing or unclear one holds. A warning may come on a low
// battery.
function hold(facts, { warn = false } = {}) {
  if (!facts || typeof facts !== "object") return "unknown";
  if (facts.busy !== false) return "busy";
  if (facts.resting !== true) return "open";
  if (facts.typing !== false || !(facts.idle >= STILL)) return "typing";
  if (facts.here !== "active") return "away";
  if (
    !facts.pointer ||
    !facts.line ||
    !(distance(facts.pointer, facts.line) >= NEAR)
  )
    return "pointer";
  if (facts.front !== "no") return "excluded";
  if (facts.quiet !== false) return "quiet";
  if (facts.fullScreen !== false) return "full-screen";
  if (facts.mode != null || facts.lowResource !== false) return "mode";
  if (!warn && !powerOk(facts.power, batteryLevel(facts.level)))
    return "battery";
  if (facts.game !== "no") return "game";
  if (facts.call !== "no") return "call";
  return null;
}

// Whether `reg query … /s /v LastUsedTimeStop` says a microphone or camera
// is in use: Windows writes 0 there while an app holds it. "unknown" when
// the output isn't a finished search.
function inUse(output) {
  if (typeof output !== "string" || !/End of search:/i.test(output))
    return "unknown";
  return /LastUsedTimeStop\s+REG_QWORD\s+0x0+\s*$/im.test(output)
    ? "yes"
    : "no";
}
const consentStore =
  "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\CapabilityAccessManager\\ConsentStore\\";
const regExe = (root) => root.replace(/\\+$/, "") + "\\System32\\reg.exe";
// A call or a shared screen, as near as Windows tells (Q15): a microphone or
// camera in use. `run(file, args)` resolves to reg.exe's output; main.js
// starts it with an argv array, no shell. Anything else is "unknown".
async function callFact({
  run,
  platform = process.platform,
  root = "C:\\Windows",
}) {
  if (platform !== "win32" || typeof run !== "function") return "unknown";
  const reg = regExe(root);
  let answer = "no";
  for (const device of ["microphone", "webcam"]) {
    let output;
    try {
      output = await run(reg, [
        "query",
        consentStore + device,
        "/s",
        "/v",
        "LastUsedTimeStop",
      ]);
    } catch {
      return "unknown";
    }
    const said = inUse(output);
    if (said === "unknown") return "unknown";
    if (said === "yes") answer = "yes";
  }
  return answer;
}

// Whether the program in front (`program`, its file name) is a game by
// Windows' own list, which also names games that run in a window. Roblox
// Studio is on that list, but it is where the person works.
async function gameFact({
  run,
  program,
  platform = process.platform,
  root = "C:\\Windows",
}) {
  if (platform !== "win32" || typeof run !== "function" || !program)
    return "unknown";
  const name = program.toLowerCase();
  if (name === "robloxstudiobeta.exe") return "no";
  let output;
  try {
    output = await run(regExe(root), [
      "query",
      "HKCU\\System\\GameConfigStore\\Children",
      "/s",
      "/v",
      "MatchedExeFullPath",
    ]);
  } catch {
    return "unknown";
  }
  if (typeof output !== "string" || !/End of search:/i.test(output))
    return "unknown";
  const games = output.matchAll(
    /MatchedExeFullPath\s+REG_SZ\s+(?:.*\\)?([^\\\r\n]+?)\s*$/gim,
  );
  return [...games].some(([, file]) => file.toLowerCase() === name)
    ? "yes"
    : "no";
}

const choices = { accept: "accepted", later: "snoozed", never: "never" };

// `on` is the person's yes, exactly true. `asks`: they haven't answered the
// first question yet, and it may be asked. `others(fresh)` are the offers other
// parts of Aether have a reason for: `{ kind, about, ref?, values?, since?,
// until?, later? }`; `later`: true, but not shown yet. `fresh` when the person
// has clicked.
// `facts({ warn })` is what hold() reads, asked only when one is due.
// `changed()` says that what waits came, left or was answered. `looked(again)`
// comes after each look; `again`: another one follows for what was held.
// `uptime()` is a clock nobody can set back, for the half second.
function createSuggester({
  store,
  now = Date.now,
  uptime = () => performance.now(),
  on = () => false,
  asks = () => false,
  daily = () => undefined,
  canRun = () => false,
  canResume = () => false,
  hours = () => 24,
  others = () => [],
  facts = async () => null,
  changed = () => {},
  looked = () => {},
  setTimer = setTimeout,
  clearTimer = clearTimeout,
}) {
  // In memory only: the one offer that waits, with the store record of its
  // showing, and the last reason one was held.
  let waiting = null;
  let held = null;
  let serial = 0;
  let running = false;
  let tries = 0;
  // Raised by stop() and forget(): a look that began before then shows nothing.
  let round = 0;
  // Three timers at most, and none while offers are off.
  const timers = { hourly: null, again: null, leave: null };

  const ask = (fn, fallback) => {
    try {
      return fn();
    } catch {
      return fallback;
    }
  };
  const enabled = () => ask(on, false) === true;
  const active = () => enabled() || ask(asks, false) === true;
  function end(name) {
    if (timers[name]) clearTimer(timers[name]);
    timers[name] = null;
  }
  function after(name, ms, fn) {
    end(name);
    timers[name] = setTimer(() => {
      timers[name] = null;
      fn();
    }, ms);
    timers[name]?.unref?.();
  }
  function leave() {
    end("leave");
    waiting = null;
  }
  function stop() {
    round++;
    for (const name of Object.keys(timers)) end(name);
  }
  // The offer that waits, unless offers are off, its time is over or the
  // person deleted the history.
  function current() {
    if (
      waiting &&
      (!active() ||
        now() >= waiting.until ||
        !store.get("suggestions", waiting.record))
    )
      leave();
    return waiting;
  }

  const same = (offer) => (each) =>
    each.kind === offer.kind && each.about === offer.about;
  // Everything there is a reason for now, the most useful first.
  const due = (time, fresh = false) =>
    !enabled()
      ? [HELLO]
      : [
          ...ask(() => others(fresh), []),
          ...candidates({
            tasks: store.list("tasks"),
            procedures: store.list("procedures"),
            now: time,
            canRun: ask(canRun, false) === true,
            canResume: (id) => ask(() => canResume(id), false),
            hours: ask(hours, 24),
          }),
        ].sort((a, b) => KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind));
  // The one to show now, or why there is none.
  function choose(time) {
    const answers = store.list("suggestions");
    // A paused task is gone within days, so its Never stays in the history and
    // takes no place in the list.
    const never = new Set(
      [
        ...store.list("offersOff"),
        ...answers.filter((r) => r.kind === "resume" && r.outcome === "never"),
      ].map((r) => r.about),
    );
    // A record from the future was made while the clock was wrong. It holds
    // nothing back.
    const history = answers.filter((r) => r.createdAt <= time);
    if (!enabled()) {
      const days = new Set(
        history
          .filter((r) => r.about === HELLO.about)
          .map((r) => startOfDay(r.createdAt)),
      );
      return days.size < HELLO_DAYS && !days.has(startOfDay(time))
        ? { offer: HELLO }
        : { reason: "none" };
    }
    // A damaged store file took every Never and today's count with it.
    const lost = store.aside()?.at;
    if (lost >= startOfDay(time) && lost <= time) return { reason: "lost" };
    const limit = dailyLimit(ask(daily, undefined));
    let reason = "none";
    for (const offer of due(time)) {
      if (
        offer.later ||
        never.has(offer.about) ||
        offer.about === waiting?.about ||
        stateOf(history, offer, time)
      )
        continue;
      // Only a more important warning takes a waiting warning's place.
      if (
        waiting &&
        isWarning(waiting.kind) &&
        KINDS.indexOf(offer.kind) >= KINDS.indexOf(waiting.kind)
      )
        reason = "waiting";
      else if (room(history, offer.kind, time, limit)) return { offer };
      else reason = "budget";
    }
    return { reason };
  }

  // What waits leaves once it isn't true any more.
  function renew() {
    const before = waiting;
    if (current() && !due(now()).some(same(waiting))) leave();
    if (before && !waiting) ask(changed);
  }

  // One look. Nothing is recorded or counted unless an offer is shown.
  async function look() {
    renew();
    const found = choose(now());
    if (!found.offer) return found;
    const warn = isWarning(found.offer.kind);
    const began = round;
    let read = null;
    try {
      read = await facts({ warn });
    } catch {
      // Unknown holds.
    }
    if (!active()) return { reason: "off" };
    if (began !== round) return { reason: "stopped" };
    const reason = hold(read, { warn });
    if (reason) {
      held = { reason, at: now() };
      return { reason, held: true };
    }
    // Rechecked after the wait: something else may be due, or nothing.
    const { offer } = choose(now());
    if (!offer || !same(offer)(found.offer)) return { reason: "none" };
    const added = store.add("suggestions", {
      kind: offer.kind,
      about: offer.about,
      outcome: "shown",
    });
    if (!added.ok) return { reason: "store" };
    const until = Math.min(lasts(offer.kind, now()), offer.until ?? Infinity);
    waiting = { ...offer, id: "sug-" + ++serial, record: added.id, until };
    after("leave", until - now(), () => {
      leave();
      ask(changed);
    });
    ask(changed);
    return { shown: offer.kind };
  }

  // Something happened that makes this a moment to look: a start, a wake, a
  // task that ended, the hourly look.
  async function poke(event = "tick") {
    if (!active()) {
      stop();
      leave();
      return { reason: "off" };
    }
    if (running) return { reason: "running" };
    running = true;
    if (event !== "again" && !timers.again) tries = 0;
    let out;
    try {
      out = await look();
    } finally {
      running = false;
    }
    if (!out.held) end("again");
    else if (!timers.again && tries < RETRIES.length)
      after("again", RETRIES[tries++], () => poke("again").catch(() => {}));
    ask(() => looked(!!timers.again));
    return out;
  }

  // One hourly look, only while offers are on.
  function start() {
    if (timers.hourly || !enabled()) return;
    after("hourly", TICK, () => {
      start();
      poke("tick").catch(() => {});
    });
  }

  return {
    enabled,
    active,
    poke,
    start,
    stop,
    renew,
    // The caller says so each time the offer comes in front of the person,
    // and with an empty list when it no longer is. The card then says what is
    // so now, such as how much is left in the battery. What isn't true any more
    // leaves.
    seen(ids) {
      if (!current()) return;
      const open = Array.isArray(ids) && ids.includes(waiting.id);
      waiting.seen = open ? uptime() : undefined;
      if (!open) return;
      const latest = due(now(), true).find(same(waiting));
      if (latest) return void (waiting.values = latest.values);
      leave();
      ask(changed);
    },
    // The person's choice. Only their own click passes `origin: "owner"`.
    answer(id, choice, { origin } = {}) {
      const item = current();
      if (!item || item.id !== id) return { ok: false, reason: "not-found" };
      if (
        !Object.hasOwn(choices, choice) ||
        (choice === "never" && item.kind === "hello")
      )
        return { ok: false, reason: "choice" };
      if (origin !== "owner") return { ok: false, reason: "not-owner" };
      if (item.seen === undefined) return { ok: false, reason: "unseen" };
      if (!(uptime() - item.seen >= SETTLE))
        return { ok: false, reason: "early" };
      const { kind, about } = item;
      if (choice === "accept" && !due(now(), true).some(same(item))) {
        leave();
        ask(changed);
        return { ok: false, reason: "untrue" };
      }
      const listed =
        choice === "never" && kind !== "resume"
          ? store.add("offersOff", { kind, about })
          : null;
      // A Never the list couldn't take still rests a day, like Not now.
      const added = store.add("suggestions", {
        kind,
        about,
        outcome: listed?.ok === false ? "snoozed" : choices[choice],
      });
      leave();
      ask(changed);
      // A Never in its list is what counts. Anything else that couldn't be
      // written starts nothing.
      const kept = listed ?? added;
      if (!kept.ok)
        return { ok: false, reason: kept.reason === "full" ? "full" : "store" };
      if (choice !== "accept") return { ok: true };
      const handoff = { kind };
      if (item.ref) handoff.ref = item.ref;
      if (item.values?.name) handoff.name = item.values.name;
      return { ok: true, handoff };
    },
    // What waits (one or none), the stored id it is about, and why the last one
    // was held. Values are counts, times, Aether's own words and the owner's own
    // names of procedures and workflows, never what they asked; the caller puts
    // them into fixed sentences.
    view() {
      const item = current();
      return {
        pending: item
          ? [
              {
                id: item.id,
                kind: item.kind,
                ref: item.ref,
                values: { ...item.values },
              },
            ]
          : [],
        held,
      };
    },
    // The emergency stop: nothing stays offered. The hourly look goes on.
    forget() {
      round++;
      end("again");
      const had = waiting;
      leave();
      if (had) ask(changed);
    },
  };
}

module.exports = {
  KINDS,
  WARNINGS,
  SHORT_GAP,
  createSuggester,
  candidates,
  stateOf,
  hold,
  inUse,
  callFact,
  gameFact,
  dailyLimit,
  digest,
};
