const exclusions = require("../exclusions");

// One recording of the person showing SkyFall how they do something (Phase
// 8A, PRODUCT.md LEARN-1 to LEARN-9). It is the only place recorded events
// are held, and it holds them in memory only:
//
// - It starts only from the person's own command (`origin: "owner"`, which
//   main.js passes from the bar's typed command and nowhere else). It is not a
//   registry tool, so no model reply, screen text or saved procedure can
//   start one.
// - The person picks what is watched: the first window they bring to the
//   front. An excluded app is refused before anything is watched.
// - Events come from the helper (./watch.js), checked there and again here:
//   only from the watched process tree, never while paused, never with
//   characters, titles, paths or addresses in them.
// - It pauses by itself, and says why, for an excluded app, UAC and sign-in
//   prompts, a moment nothing can be named in front, and a password field.
// - Stop, the emergency stop, quitting, the length limit and a broken helper
//   end it, and the raw events are wiped at once. Stop and the limit hand
//   back a draft (the meaning of what was done, no process ids, no timings
//   finer than a tenth of a second) for the person to review; nothing here
//   saves it, and there is no way to save from this module (8C does that in
//   ./procedures.js, only after the person has seen it).
// - No picture is ever taken unless the person switched pictures on for this
//   one recording, and then they live and die with the raw events.

// Programs whose prompt is Windows asking for consent or a sign-in.
const secure = new Set([
  "consent.exe",
  "credentialuibroker.exe",
  "logonui.exe",
  "lockapp.exe",
]);
const pauses = Object.freeze(["owner", "excluded", "secure", "password"]);
const kept = new Set([
  "focus",
  "invoke",
  "select",
  "typed",
  "opened",
  "closed",
]);

// The person's own words that start a recording. Recognised here, never by a
// model, and never a desktop step. Korean and Chinese spellings too.
const startWords = new Set([
  "watch how i do this",
  "watch me do this",
  "watch me",
  "learn this",
  "learn how i do this",
  "record what i do",
  "내가 하는 걸 봐",
  "내가 하는 것을 봐",
  "이거 배워",
  "看我怎么做",
  "看我怎麼做",
  "学这个",
  "學這個",
]);
function recordCommand(input) {
  if (typeof input !== "string" || input.length > 200) return null;
  const words = input
    .normalize("NFKC")
    .toLowerCase()
    .trim()
    .replace(/[.!?。！？]+$/u, "")
    .replace(/\s+/g, " ");
  return startWords.has(words) ? "start" : null;
}

function createRecording({
  watch,
  self = process.pid,
  excludedList = () => exclusions.defaults,
  platform = "win32",
  limit = 10 * 60_000,
  most = 2000,
  refusals = 20,
  pictures = 20,
  capture = null,
  clock = Date.now,
  timers = { setTimeout, clearTimeout },
  onChange = () => {},
  // Stop and the time limit hand the draft here too (8C's preview), so a
  // recording that ends by itself is not lost before the person sees it.
  onDraft = () => {},
} = {}) {
  let phase = "idle",
    app = null,
    helper = null,
    timer = null,
    startedAt = 0,
    refused = 0,
    shots = false,
    tree = new Set(),
    raw = [],
    taken = [],
    paused = new Map();

  const changed = (extra) => {
    try {
      onChange({ ...view(), ...extra });
    } catch {}
  };
  function view() {
    const reason = paused.size ? [...paused.keys()].sort(order)[0] : null;
    return Object.freeze({
      state: phase === "watching" ? (reason ? "paused" : "recording") : phase,
      reason,
      ...(reason === "excluded" ? { name: paused.get("excluded") } : {}),
      app: app?.name ?? null,
      seconds:
        phase === "watching" ? Math.floor((clock() - startedAt) / 1000) : 0,
      limit: Math.floor(limit / 1000),
    });
  }
  // The reason shown first: the person's own pause, then the safety ones.
  function order(a, b) {
    return pauses.indexOf(a) - pauses.indexOf(b);
  }

  function wipe() {
    raw.length = 0;
    raw = [];
    taken.length = 0;
    taken = [];
    tree = new Set();
    paused = new Map();
    refused = 0;
  }

  // What the person did, in the order they did it, without anything that
  // could name a process or what was typed. A burst of typing in one field
  // is one entry.
  function draftOf() {
    const events = [];
    for (const e of raw) {
      if (!kept.has(e.event)) continue;
      const last = events.at(-1);
      if (
        e.event === "typed" &&
        last?.kind === "typed" &&
        last.role === e.role &&
        last.name === e.name
      )
        continue;
      const entry = { kind: e.event, at: e.at, role: e.role };
      if (e.event !== "opened" && e.event !== "closed") entry.name = e.name;
      if (e.auto) entry.id = e.auto;
      events.push(Object.freeze(entry));
    }
    const draft = {
      app: app.file,
      seconds: Math.floor((clock() - startedAt) / 1000),
      events: Object.freeze(events),
    };
    // Pictures, only when switched on for this recording, are never part of
    // what is serialised.
    if (shots)
      Object.defineProperty(draft, "pictures", {
        value: Object.freeze([...taken]),
        enumerable: false,
      });
    return Object.freeze(draft);
  }

  // Ends the recording. The raw events are gone when this returns.
  function finish(cause) {
    if (phase === "idle") return null;
    const keep =
      (cause === "stop" || cause === "limit") && phase === "watching";
    const draft = keep && raw.length ? draftOf() : null;
    phase = "idle";
    if (timer) timers.clearTimeout(timer);
    timer = null;
    const h = helper;
    helper = null;
    wipe();
    try {
      h?.end(cause);
    } catch {}
    app = null;
    changed({ ended: cause, steps: draft ? draft.events.length : 0 });
    if (draft)
      try {
        onDraft(draft);
      } catch {}
    return draft;
  }

  function pause(reason, on, name) {
    const before = view();
    if (on) paused.set(reason, name ?? true);
    else paused.delete(reason);
    const after = view();
    if (before.state !== after.state || before.reason !== after.reason)
      changed();
  }

  function front(event) {
    if (event.app === "skyfall") return;
    if (event.app === null) {
      pause("excluded", false);
      return pause("secure", true);
    }
    if (secure.has(event.app)) {
      pause("excluded", false);
      return pause("secure", true);
    }
    pause("secure", false);
    const result = exclusions.excluded(
      { id: event.app },
      excludedList(),
      platform,
    );
    if (result.excluded) pause("excluded", true, result.name);
    else pause("excluded", false);
  }

  function hear(event) {
    if (phase !== "watching") return;
    if (event.event === "front") return front(event);
    if (event.event === "password") return pause("password", event.on);
    if (event.event === "tree") {
      tree.add(event.pid);
      return;
    }
    // Only the watched process tree, never while paused.
    if (!tree.has(event.pid) || paused.size) return;
    raw.push({ ...event, at: Math.round((clock() - startedAt) / 100) * 100 });
    if (shots && capture && event.event === "invoke" && taken.length < pictures)
      Promise.resolve()
        .then(() => capture())
        .then((picture) => {
          if (phase === "watching" && picture && taken.length < pictures)
            taken.push(picture);
        })
        .catch(() => {});
    if (raw.length >= most) finish("limit");
  }

  async function start({ origin, screenshots = false } = {}) {
    if (origin !== "owner") return { ok: false, reason: "not-owner" };
    if (phase !== "idle") return { ok: false, reason: "busy" };
    if (typeof watch !== "function")
      return { ok: false, reason: "unavailable" };
    wipe();
    shots = screenshots === true && typeof capture === "function";
    phase = "choosing";
    let opened;
    try {
      opened = watch({
        self,
        onEvent: (event) => helper === opened && hear(event),
        onRefused: () => {
          if (helper !== opened) return;
          if (++refused >= refusals) finish("protocol");
        },
        onEnd: (cause) => {
          if (helper === opened) finish(cause === "end" ? "stop" : "lost");
        },
      });
    } catch {
      opened = null;
    }
    if (!opened) {
      phase = "idle";
      return { ok: false, reason: "unavailable" };
    }
    helper = opened;
    changed();
    const chosen = await opened.begun;
    if (helper !== opened || phase !== "choosing") {
      try {
        opened.end("stop");
      } catch {}
      return { ok: false, reason: "stopped" };
    }
    if (!chosen) {
      finish("none");
      return { ok: false, reason: "none" };
    }
    const file = chosen.app;
    const result = exclusions.excluded({ id: file }, excludedList(), platform);
    if (result.excluded || secure.has(file)) {
      finish("excluded");
      return {
        ok: false,
        reason: "excluded",
        name: result.name || file.replace(/\.exe$/, ""),
      };
    }
    app = { file, name: file.replace(/\.exe$/, "") };
    tree.add(chosen.pid);
    phase = "watching";
    startedAt = clock();
    timer = timers.setTimeout(() => finish("limit"), limit);
    timer?.unref?.();
    changed();
    return { ok: true, app: app.name };
  }

  return {
    start,
    // Stop: the person's own. Hands back the draft (or null), raw wiped.
    stop: () => finish("stop"),
    // The emergency stop, quitting, a closed bar: nothing is kept.
    cancel: (cause = "emergency") =>
      finish(cause === "stop" || cause === "limit" ? "emergency" : cause),
    // The person's own pause and carry on. Carrying on never clears a pause
    // SkyFall made for safety.
    pause: () => phase === "watching" && pause("owner", true),
    resume: () => phase === "watching" && pause("owner", false),
    active: () => phase !== "idle",
    view,
    // Serialising the session gives its state and nothing it heard.
    toJSON: () => view(),
  };
}

module.exports = { createRecording, recordCommand, pauses, secure };
