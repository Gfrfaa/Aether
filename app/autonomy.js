// Autonomous mode (Q29, PRODUCT.md AUTO-1 to AUTO-10). A pure policy: it
// decides, for one desktop step at a time, whether the question the guard
// would ask may be skipped. It sends nothing and opens nothing; main.js asks
// it and still runs every step through the registry, the batch check, the
// lease, the locator and the recheck just before input.
//
// Only the person turns it on, by typing in the bar (start() needs the
// origin "typed", which only main.js's "command" handler passes). A timer,
// a model reply, screen text, voice, a schedule or a suggestion can't create
// the mode object: nothing else calls start(). It lives in memory only, so a
// restart always finds it off.
//
// A decision that skips a question is an object only this module makes,
// recorded in a private WeakSet for the run it was made in; main.js accepts
// no other. Unknown means ask.
//
// Tier 2 (Q29 owner choice, 2026-12-21, AUTO-10): decideTier2() may let one
// operation go without its question, closing one ordinary app, judged from
// the plan app/device/tier2.js made (its tool name and the app's display
// name), never from a model's words. Everything else at Tier 2 asks.

const { registry: tools } = require("./tools/registry");
const { tools: tier2Tools } = require("./device/tier2");
const exclusions = require("./exclusions");

const limits = Object.freeze({
  defaultMinutes: 30,
  maxMinutes: 240,
  defaultSends: 20,
  maxSends: 100,
});

// What the guard's cost() found a mistake would do (controls/cost.js). Only
// a send goes ahead; every other kind asks, in any mode.
const askKinds = new Set(["pay", "delete", "run", "agree", "record"]);
const goKinds = new Set(["send", "move"]);
// The keys a desktop step may carry besides its tool's own input.
const planKeys = new Set(["action", "target", "expect"]);
// Field words that mean a password or another secret: never typed here.
const secret =
  /pass(?:word|code|phrase)?|\bpin\b|one[- ]time code|verification code|security code|\bcvv\b|\bcvc\b|密码|口令|비밀번호|암호|passwort|contraseña|mot de passe|senha|пароль/i;
// Apps that hold or ask for credentials, and the ones for money.
const guardedApps =
  /password|keychain|1password|bitwarden|lastpass|dashlane|keepass|credential|consent|windows security|securityhealth|bank|wallet|paypal/i;

// The only Tier 2 operation autonomous mode may do without its question.
const tier2Go = Object.freeze({ "apps.close": "closeapp" });
// Apps a close never skips the question for, by their display name:
// Aether itself (and the names it had), Windows' own tools and shell,
// security and antivirus programs, installers and updates. The helper
// already never lists Windows' own programs or Aether's own process; this
// is the second line, and it asks rather than refuses.
const neverClose =
  /aether|opensky|security|defender|antivirus|anti-virus|anti-malware|malware|firewall|norton|mcafee|kaspersky|avast|\bavg\b|bitdefender|\beset\b|sophos|webroot|trend ?micro|crowdstrike|sentinel|task manager|registry editor|command prompt|powershell|terminal|\bcmd\b|explorer|^settings$|control panel|account control|installer|^setup$|\bsetup\b|windows update|update assistant/i;
// A display name as the Tier 2 helper gives it: no path, no control
// characters, at most 64 characters.
const appName = (name) =>
  typeof name === "string" &&
  name.trim().length > 0 &&
  /^[^\p{C}\p{Zl}\p{Zp}\\/:]{1,64}$/u.test(name);
// Whether an excluded app (a program file or a bundle id) may be this one,
// by its display name. Unsure counts as excluded.
function excludedName(name, list) {
  const squash = (v) =>
    String(v)
      .normalize("NFKC")
      .toLowerCase()
      .replace(/[\s._-]+/g, "");
  const shown = squash(name);
  for (const entry of Array.isArray(list) ? list : []) {
    if (typeof entry !== "string") return true;
    const plain = entry.toLowerCase();
    const stem = squash(
      plain.endsWith(".exe") ? plain.slice(0, -4) : plain.split(".").at(-1),
    );
    const label = Object.hasOwn(exclusions.known, plain)
      ? squash(exclusions.known[plain])
      : "";
    if (!stem && !label) continue;
    if (stem && (shown.includes(stem) || stem.includes(shown))) return true;
    if (label && (shown.includes(label) || label.includes(shown))) return true;
  }
  return false;
}

// "autonomous", "autonomous 45m", "autonomous for 2 hours", "autonomous for
// this task", "autonomous off". Typed words only; anything else is null.
function parseCommand(text) {
  if (typeof text !== "string" || text.length > 80) return null;
  const words = text
    .trim()
    .toLowerCase()
    .replace(/[.!]+$/, "");
  const head = /^(?:autonomous|autonomous mode|auto mode)(?:\s+(.*))?$/u.exec(
    words,
  );
  if (!head) return null;
  const rest = (head[1] ?? "").trim();
  if (!rest || rest === "on")
    return { act: "start", minutes: limits.defaultMinutes };
  if (["off", "stop", "end"].includes(rest)) return { act: "end" };
  if (/^(?:for )?(?:this|one|the next) task$/u.test(rest))
    return { act: "start", task: true, minutes: limits.maxMinutes };
  const time =
    /^(?:for )?(\d{1,3})\s*(m|min|mins|minutes?|h|hr|hrs|hours?)$/u.exec(rest);
  if (!time) return { act: "invalid" };
  const hours = /^(?:h|hr|hrs|hours?)$/u.test(time[2]);
  const minutes = Number(time[1]) * (hours ? 60 : 1);
  if (minutes < 1 || minutes > limits.maxMinutes) return { act: "invalid" };
  return { act: "start", minutes };
}

// Settings that lower consent: never changed while a task runs or the mode
// is on (final review 2, high 1).
function lowersConsent(name, before, value) {
  const order = ["all", "matters", "never"];
  const list = (v) => (Array.isArray(v) ? v : []);
  switch (name) {
    case "reviewMode":
      return order.indexOf(value) > order.indexOf(before ?? "all");
    case "deviceAllow":
    case "excludedAppsRemoved":
      return list(value).some((item) => !list(before).includes(item));
    case "excludedApps":
      return list(before).some((item) => !list(value).includes(item));
    case "autonomous":
      return true;
    case "shareVideo":
    case "offers":
      return value === true && before !== true;
    // On when unset (D30).
    case "searchWeb":
      return value === true && before === false;
    default:
      return false;
  }
}

function createAutonomy({ now = Date.now, onEnd = () => {} } = {}) {
  let live = null;
  // Each decision this module made, and the run it belongs to.
  const issued = new WeakMap();
  const ask = (why) => Object.freeze({ go: false, why });
  const end = (reason) => {
    const run = live;
    if (!run) return null;
    live = null;
    run.ended = reason;
    run.journal.push(Object.freeze({ at: now(), outcome: "ended", reason }));
    const summary = Object.freeze({
      reason,
      steps: run.journal.filter((e) => e.tool).length,
      sends: run.sends,
    });
    try {
      onEnd(summary);
    } catch {
      // Ending never depends on who listens.
    }
    return summary;
  };
  const alive = () => {
    if (live && now() >= live.endsAt) end("limit");
    return live;
  };
  return Object.freeze({
    limits,
    // The only way the mode starts.
    start({ origin, minutes = limits.defaultMinutes, task = false, sends }) {
      if (origin !== "typed") throw Error("Only the person turns it on.");
      if (!Number.isInteger(minutes) || minutes < 1)
        throw Error("Choose a time.");
      const cap = Number.isInteger(sends) ? sends : limits.defaultSends;
      if (cap < 0 || cap > limits.maxSends) throw Error("Choose a cap.");
      if (live) end("replaced");
      const at = now();
      live = {
        startedAt: at,
        endsAt: at + Math.min(minutes, limits.maxMinutes) * 60_000,
        task: task === true,
        cap,
        sends: 0,
        journal: [],
      };
      return this.view();
    },
    stop: end,
    // A thrown step error ends the run and says why.
    failed(error) {
      if (!live) return null;
      const message = String(error?.message ?? "");
      return end(
        /took control|took over/i.test(message)
          ? "takeover"
          : /^Cancelled$|Stopped/i.test(message)
            ? "stop"
            : "error",
      );
    },
    active: () => !!alive(),
    view() {
      const run = alive();
      if (!run) return null;
      return Object.freeze({
        endsAt: run.endsAt,
        left: Math.max(0, Math.ceil((run.endsAt - now()) / 60_000)),
        task: run.task,
        sends: run.sends,
        cap: run.cap,
      });
    },
    // One step, as the guard was about to ask about it. Returns a decision
    // made here or an ask; never throws.
    decide(proposal) {
      try {
        const run = alive();
        if (!run) return ask("off");
        const {
          step,
          kind = null,
          item = null,
          app = null,
          words,
        } = proposal ?? {};
        if (
          !step ||
          typeof step !== "object" ||
          typeof step.action !== "string"
        )
          return ask("unknown");
        const tool = "desktop." + step.action;
        const view = tools.get(tool);
        // The tier comes from the registry by name, never from the step.
        if (!view || !["read", "1"].includes(view.tier)) return ask("tier");
        for (const key of Object.keys(step))
          if (!planKeys.has(key) && !Object.hasOwn(view.schema, key))
            return ask("unknown");
        const checked = tools.check(
          tool,
          { effect: "none", ...plain(step) },
          step,
        );
        if (!checked.ok) return ask("unknown");
        if (kind !== null && !goKinds.has(kind)) return ask(kind);
        if (askKinds.has(step.effect)) return ask(step.effect);
        // A control nobody on this computer can name, or a question that
        // needs a real hand, is never skipped.
        if (proposal.hand === true) return ask("hand");
        // A numbered choice is the person's own and keeps its preview.
        if (item?.number != null) return ask("numbered");
        if (guardedApps.test(String(app?.name ?? app?.id ?? "")))
          return ask("guarded");
        if (step.action === "type" && secret.test(String(words ?? "")))
          return ask("secret");
        let recipient = null;
        if (kind === "send") {
          if (run.sends >= run.cap) return ask("cap");
          run.sends++;
          recipient = recipientName(proposal.recipient);
        }
        const decision = Object.freeze({
          go: true,
          why: "autonomous: allowed by policy",
          tool,
          tier: view.tier,
        });
        issued.set(decision, run);
        run.journal.push(
          Object.freeze({
            at: now(),
            tool,
            tier: view.tier,
            outcome: "allowed",
            ...(kind === "send" ? { send: true, recipient } : {}),
          }),
        );
        return decision;
      } catch {
        return ask("unknown");
      }
    },
    // One Tier 2 plan, as app/device/tier2.js planned() describes it:
    // { tool, name, count }. Only closing one window of one ordinary app
    // goes (AUTO-10); anything else, any other key and any doubt asks.
    // `excluded` is the excluded-apps list in effect.
    decideTier2(plan, { excluded = [] } = {}) {
      try {
        const run = alive();
        if (!run) return ask("off");
        if (!plan || typeof plan !== "object" || Array.isArray(plan))
          return ask("unknown");
        const keys = Object.keys(plan).sort().join();
        if (keys !== "count,name,tool") return ask("unknown");
        const { tool, name, count } = plan;
        if (typeof tool !== "string" || !Object.hasOwn(tier2Go, tool))
          return ask("tier2");
        // The tier comes from the registry, the helper kind from the Tier 2
        // table, both by name.
        const view = tools.get(tool);
        if (!view || view.tier !== "2") return ask("tier");
        if (tier2Tools[tool]?.kind !== tier2Go[tool]) return ask("unknown");
        if (count !== 1) return ask("ambiguous");
        if (!appName(name)) return ask("unknown");
        if (guardedApps.test(name) || neverClose.test(name))
          return ask("guarded");
        if (excludedName(name, excluded)) return ask("excluded");
        const decision = Object.freeze({
          go: true,
          why: "autonomous: allowed by policy",
          tool,
          tier: view.tier,
        });
        issued.set(decision, run);
        run.journal.push(
          Object.freeze({
            at: now(),
            tool,
            tier: view.tier,
            outcome: "allowed",
            app: name.trim(),
          }),
        );
        return decision;
      } catch {
        return ask("unknown");
      }
    },
    // Whether main.js may skip the question: only a live run, and only a
    // decision this module made in that same run.
    allows(decision) {
      const run = alive();
      return (
        !!run &&
        typeof decision === "object" &&
        decision !== null &&
        issued.get(decision) === run &&
        decision.go === true
      );
    },
    // A step that still asked, or how one ended.
    note(entry) {
      const run = alive();
      if (!run || !entry || typeof entry !== "object") return;
      const tool = String(entry.tool ?? "");
      if (!/^[a-z][a-z0-9_]*(?:\.[a-z][a-z0-9_]*)+$/.test(tool)) return;
      const outcome = [
        "asked",
        "done",
        "failed",
        "refused",
        "skipped",
      ].includes(entry.outcome)
        ? entry.outcome
        : "unknown";
      run.journal.push(
        Object.freeze({ at: now(), tool, tier: entry.tier ?? null, outcome }),
      );
    },
    journal: () => (live ? [...live.journal] : []),
  });
}

function plain(step) {
  const { action: _a, target: _t, expect: _e, ...rest } = step;
  for (const key of Object.keys(rest))
    if (rest[key] === undefined) delete rest[key];
  return rest;
}
// A name only: no address, no number, no body.
function recipientName(value) {
  if (typeof value !== "string") return null;
  const name = value.trim().slice(0, 60);
  if (!name || /@|\d{4,}|https?:/i.test(name)) return null;
  return name;
}

module.exports = { createAutonomy, parseCommand, lowersConsent, limits };
