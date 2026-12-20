// Playbooks (DM6, PRODUCT.md DEVICE-21 to DEVICE-26): named, fixed lists of
// device steps, such as "Free up space" or "Quiet mode". A playbook is data:
// each step is a registry tool from a short closed list with at most one
// typed value. Built-in ones ship here, reviewed with the code; the person's
// own are made, changed and deleted only by them, from the bar's typed words
// or the Device sheet's Delete button. Nothing a model, a screen or a file
// says can make, change or start one: there is no registry tool for any of
// that, and save() and edit() refuse every origin but "typed".
//
// A run shows the whole list in the approval window first, in SkyFall's own
// words. Only its Allow starts it. Then each step still goes its own way:
// reads read, Tier 1 changes through app/device/changes.js, and Tier 2
// operations show their own frozen plan and ask again (app/device/tier2.js).
// A step that doesn't happen, a no or Stop ends the run; nothing is tried
// again. Pure: main hands in the functions that read, change and ask.

const { registry: builtinRegistry } = require("../tools/registry");
const { deviceChange } = require("./words");
const { tier2Words } = require("./tier2");
const { deviceQuestion, spoken } = require("../commands");

// The only tools a step may use, with the one input each takes. No tool that
// carries a name, a path or a page; no keep-or-revert display change; no
// power, sign-out or undo operation; nothing of tier 3 or never.
const stepTools = Object.freeze({
  "device.cpu": { tier: "read" },
  "device.memory": { tier: "read" },
  "device.gpu": { tier: "read" },
  "device.disks": { tier: "read" },
  "device.battery": { tier: "read" },
  "device.uptime": { tier: "read" },
  "sound.set_volume": { tier: "1", arg: "level" },
  "sound.set_mute": { tier: "1", arg: "on" },
  "sound.set_mic_mute": { tier: "1", arg: "on" },
  "display.set_brightness": { tier: "1", arg: "level" },
  "network.set_wifi": { tier: "1", arg: "on" },
  "bluetooth.set_radio": { tier: "1", arg: "on" },
  "network.set_hotspot": { tier: "1", arg: "on" },
  "power.set_plan": { tier: "1", arg: "plan" },
  // Locking ends what anyone can see, so it may only be the last step.
  "session.lock": { tier: "1", last: true },
  "temp.clean": { tier: "2" },
  "recyclebin.empty": { tier: "2" },
});
const maxSteps = 12;

const freeze = (book) =>
  Object.freeze({
    ...book,
    builtin: true,
    steps: Object.freeze(book.steps.map((step) => Object.freeze(step))),
  });
// Shipped with SkyFall: observe, make the smallest change, check again.
const builtins = Object.freeze(
  [
    {
      id: "builtin-free-up-space",
      name: "Free up space",
      steps: [
        { tool: "device.disks" },
        { tool: "temp.clean" },
        { tool: "recyclebin.empty" },
        { tool: "device.disks" },
      ],
    },
    {
      id: "builtin-quiet-mode",
      name: "Quiet mode",
      steps: [
        { tool: "sound.set_mute", on: true },
        { tool: "sound.set_mic_mute", on: true },
      ],
    },
    {
      id: "builtin-sound-back",
      name: "Sound back on",
      steps: [
        { tool: "sound.set_mute", on: false },
        { tool: "sound.set_mic_mute", on: false },
      ],
    },
    {
      id: "builtin-save-battery",
      name: "Save battery",
      steps: [
        { tool: "device.battery" },
        { tool: "power.set_plan", plan: "saver" },
        { tool: "display.set_brightness", level: 40 },
      ],
    },
    {
      id: "builtin-quick-check",
      name: "Quick check",
      steps: [
        { tool: "device.cpu" },
        { tool: "device.memory" },
        { tool: "device.disks" },
        { tool: "device.battery" },
      ],
    },
  ].map(freeze),
);

const plainObject = (value) =>
  value !== null &&
  typeof value === "object" &&
  !Array.isArray(value) &&
  Object.getPrototypeOf(value) === Object.prototype;

// A step as stored ({ tool, level | on | plan }) to a registry call.
function callOf(step) {
  const spec = stepTools[step.tool];
  return {
    tool: step.tool,
    args: spec.arg ? { [spec.arg]: step[spec.arg] } : {},
  };
}

// The whole list, checked against the short list and the registry. Returns
// { ok, steps } with fresh plain copies, or { ok: false }.
function checkSteps(steps, registry = builtinRegistry) {
  if (!Array.isArray(steps) || !steps.length || steps.length > maxSteps)
    return { ok: false };
  const clean = [];
  for (const [index, step] of steps.entries()) {
    if (!plainObject(step) || typeof step.tool !== "string")
      return { ok: false };
    if (!Object.hasOwn(stepTools, step.tool)) return { ok: false };
    const spec = stepTools[step.tool];
    const keys = Object.keys(step);
    const allowed = spec.arg ? ["tool", spec.arg] : ["tool"];
    if (
      keys.length !== allowed.length ||
      !keys.every((k) => allowed.includes(k))
    )
      return { ok: false };
    if (spec.last && index !== steps.length - 1) return { ok: false };
    const call = callOf(step);
    const checked = registry.check(call.tool, call.args);
    if (!checked.ok || checked.tier !== spec.tier) return { ok: false };
    clean.push(
      spec.arg
        ? { tool: step.tool, [spec.arg]: checked.args[spec.arg] }
        : { tool: step.tool },
    );
  }
  return { ok: true, steps: clean };
}

// A short plain name: letters and numbers first, then spaces, hyphens and
// apostrophes. Returns it trimmed, or null.
const namePattern = /^[\p{L}\p{N}][\p{L}\p{N} '-]{0,39}$/u;
function checkName(name) {
  if (typeof name !== "string") return null;
  const trimmed = name.trim().replace(/\s+/g, " ");
  return namePattern.test(trimmed) ? trimmed : null;
}

// The person's own typed words: "new playbook <name>: <step>, <step>",
// "edit playbook <name>: …" and "delete playbook <name>".
const makeWords =
  /^(new|make|create|edit|change) (?:a )?playbook (.+?)\s*:\s*(.+)$/i;
const deleteWords = /^(?:delete|remove) (?:the )?playbook (.+)$/i;
function playbookCommand(input) {
  if (typeof input !== "string" || input.length > 600) return undefined;
  const text = input.trim().replace(/[.!]+$/, "");
  let match = makeWords.exec(text);
  if (match) {
    const name = match[2].trim();
    const phrases = match[3]
      .split(/\s*(?:[,;]|\bthen\b)\s*/i)
      .map((p) => p.trim())
      .filter(Boolean);
    if (!name || !phrases.length) return undefined;
    const act = /^(edit|change)$/i.test(match[1]) ? "edit" : "new";
    return { act, name, phrases };
  }
  match = deleteWords.exec(text);
  if (match) return { act: "delete", name: match[1].trim() };
  return undefined;
}
// "run playbook <name>" or "run the <name> playbook".
const runWords =
  /^(?:run|start) (?:the )?playbook (.+)$|^(?:run|start) (?:the )?(.+?) playbook$/i;
function playbookRun(input) {
  if (typeof input !== "string" || input.length > 200) return undefined;
  const match = runWords.exec(input.trim().replace(/[.!]+$/, ""));
  if (!match) return undefined;
  const name = (match[1] ?? match[2]).trim();
  return name ? { name } : undefined;
}

// Short words that mean one step here. "mute" on its own presses the mute
// key elsewhere; in a playbook it is the setting.
const shortWords = [
  [
    /^(?:mute|sound off|mute (?:the )?sound)$/,
    { tool: "sound.set_mute", on: true },
  ],
  [
    /^(?:unmute|sound on|unmute (?:the )?sound)$/,
    { tool: "sound.set_mute", on: false },
  ],
  [/^(?:mic|microphone) off$/, { tool: "sound.set_mic_mute", on: true }],
  [/^(?:mic|microphone) on$/, { tool: "sound.set_mic_mute", on: false }],
  [
    /^(?:lock|lock (?:the |my )?(?:computer|pc|screen))$/,
    { tool: "session.lock" },
  ],
  [
    /^(?:power saver|battery saver plan)$/,
    { tool: "power.set_plan", plan: "saver" },
  ],
  [
    /^balanced(?: power)?(?: plan)?$/,
    { tool: "power.set_plan", plan: "balanced" },
  ],
  [
    /^high performance(?: power)?(?: plan)?$/,
    { tool: "power.set_plan", plan: "performance" },
  ],
];
// One step from the person's words, or null. Only the fixed device phrases
// count, and only those that land on the short list.
function stepFrom(phrase, language = "en") {
  if (typeof phrase !== "string" || !phrase.trim() || phrase.length > 120)
    return null;
  const text = spoken(phrase.replaceAll("’", "'"));
  for (const [pattern, step] of shortWords)
    if (pattern.test(text)) return { ...step };
  const call =
    deviceChange(phrase, language) ||
    tier2Words(phrase, language) ||
    deviceQuestion(phrase, language);
  if (!call || typeof call.tool !== "string") return null;
  if (!Object.hasOwn(stepTools, call.tool) || call.unsupported) return null;
  const spec = stepTools[call.tool];
  const args = call.args ?? {};
  const keys = Object.keys(args);
  if (spec.arg ? keys.length !== 1 || keys[0] !== spec.arg : keys.length)
    return null;
  const step = spec.arg
    ? { tool: call.tool, [spec.arg]: args[spec.arg] }
    : { tool: call.tool };
  return checkSteps([step]).ok ? step : null;
}

const planNames = {
  balanced: "Balanced",
  performance: "High performance",
  saver: "Power saver",
};
// Each step in SkyFall's own words. One sentence per value, so every one can
// be translated whole.
function describeStep(step, tr) {
  switch (step.tool) {
    case "device.cpu":
      return tr("Check how busy the processor is");
    case "device.memory":
      return tr("Check memory");
    case "device.gpu":
      return tr("Check the graphics processor");
    case "device.disks":
      return tr("Check disk space");
    case "device.battery":
      return tr("Check the battery");
    case "device.uptime":
      return tr("Check how long Windows has been on");
    case "sound.set_volume":
      return tr("Set the volume to {level}%", { level: step.level });
    case "sound.set_mute":
      return step.on ? tr("Turn sound mute on") : tr("Turn sound mute off");
    case "sound.set_mic_mute":
      return step.on
        ? tr("Turn microphone mute on")
        : tr("Turn microphone mute off");
    case "display.set_brightness":
      return tr("Set the screen brightness to {level}%", { level: step.level });
    case "network.set_wifi":
      return step.on ? tr("Turn Wi-Fi on") : tr("Turn Wi-Fi off");
    case "bluetooth.set_radio":
      return step.on ? tr("Turn Bluetooth on") : tr("Turn Bluetooth off");
    case "network.set_hotspot":
      return step.on
        ? tr("Turn the mobile hotspot on")
        : tr("Turn the mobile hotspot off");
    case "power.set_plan":
      return tr("Switch to the {plan} power plan", {
        plan: tr(planNames[step.plan] ?? "Balanced"),
      });
    case "session.lock":
      return tr("Lock the computer");
    case "temp.clean":
      return tr("Clean temporary files (shown first)");
    case "recyclebin.empty":
      return tr("Empty the Recycle Bin (shown first)");
  }
  return tr("A device step");
}

const sameName = (a, b) => a.toLocaleLowerCase() === b.toLocaleLowerCase();
const origins = Object.freeze({ typed: true });

function createPlaybooks({ store, registry = builtinRegistry }) {
  // The person's own, as stored. One that no longer checks out (a hand-edited
  // file, a step this build doesn't allow) is left out, never repaired.
  const own = () => {
    const found = [];
    for (const record of store.list("playbooks")) {
      const name = checkName(record.name);
      const checked = checkSteps(record.steps, registry);
      if (name && checked.ok)
        found.push(
          Object.freeze({
            id: record.id,
            name,
            builtin: false,
            steps: Object.freeze(checked.steps.map(Object.freeze)),
          }),
        );
    }
    return found;
  };
  const list = () => [...builtins, ...own()];
  const steps = (phrases) => {
    if (!Array.isArray(phrases) || !phrases.length) return { reason: "steps" };
    if (phrases.length > maxSteps) return { reason: "many" };
    const made = [];
    for (const phrase of phrases) {
      const step = stepFrom(phrase);
      if (!step) return { reason: "step", phrase: String(phrase).slice(0, 60) };
      made.push(step);
    }
    const checked = checkSteps(made, registry);
    return checked.ok ? { steps: checked.steps } : { reason: "order" };
  };
  return Object.freeze({
    list,
    find: (id) =>
      typeof id === "string"
        ? list().find((book) => book.id === id)
        : undefined,
    byName: (name) =>
      typeof name === "string"
        ? list().find((book) => sameName(book.name, name.trim()))
        : undefined,
    // The person's own typed "new playbook <name>: <steps>".
    save({ name, phrases, origin } = {}) {
      if (!Object.hasOwn(origins, origin ?? ""))
        return { ok: false, reason: "origin" };
      const clean = checkName(name);
      if (!clean) return { ok: false, reason: "name" };
      if (list().some((book) => sameName(book.name, clean)))
        return { ok: false, reason: "taken" };
      const made = steps(phrases);
      if (!made.steps) return { ok: false, ...made };
      const added = store.add("playbooks", { name: clean, steps: made.steps });
      if (!added.ok)
        return {
          ok: false,
          reason: added.reason === "full" ? "full" : "store",
        };
      return { ok: true, id: added.id, name: clean, count: made.steps.length };
    },
    // The person's own typed "edit playbook <name>: <steps>": new steps for
    // one of theirs. A built-in one can't be changed.
    edit({ name, phrases, origin } = {}) {
      if (!Object.hasOwn(origins, origin ?? ""))
        return { ok: false, reason: "origin" };
      const found =
        typeof name === "string" &&
        list().find((book) => sameName(book.name, name.trim()));
      if (!found) return { ok: false, reason: "missing" };
      if (found.builtin) return { ok: false, reason: "builtin" };
      const made = steps(phrases);
      if (!made.steps) return { ok: false, ...made };
      const changed = store.update("playbooks", found.id, {
        steps: made.steps,
      });
      if (!changed.ok) return { ok: false, reason: "store" };
      return {
        ok: true,
        id: found.id,
        name: found.name,
        count: made.steps.length,
      };
    },
    // Delete one of the person's own, from their Delete button ("owner") or
    // their typed words ("typed").
    remove(id, { origin } = {}) {
      if (origin !== "owner" && origin !== "typed") return { ok: false };
      const found = own().find((book) => book.id === id);
      if (!found) return { ok: false };
      return store.remove("playbooks", found.id).ok
        ? { ok: true, name: found.name }
        : { ok: false };
    },
  });
}

// Runs one playbook. `confirm(words)` is the approval window and answers
// true only for its own Allow; `read`, `change` and `second` run one checked
// call at tier read, 1 and 2 and answer { text, outcome } (text null when
// stopped). Returns { text, outcome: "done" | "stopped" | "declined" |
// "refused" }.
async function runPlaybook(
  playbook,
  { confirm, read, change, second, signal, tr, registry = builtinRegistry },
) {
  const checked =
    playbook && typeof playbook === "object"
      ? checkSteps(playbook.steps, registry)
      : { ok: false };
  const name = playbook && checkName(playbook.name);
  if (!checked.ok || !name)
    return {
      text: tr("There’s no playbook with that name."),
      outcome: "refused",
    };
  const steps = checked.steps;
  const lines = steps.map((step, i) => i + 1 + ". " + describeStep(step, tr));
  const allowed =
    !signal?.aborted &&
    (await confirm({
      title: tr("Run “{name}”?", { name }),
      details:
        lines.join("\n") +
        "\n" +
        tr("Steps that show things first still ask before they run."),
      yes: tr("Allow"),
      no: tr("Don’t run"),
    })) === true;
  if (!allowed || signal?.aborted)
    return {
      text: tr("“{name}” didn’t run. Nothing changed.", { name }),
      outcome: "declined",
    };
  const count = steps.length;
  const said = [];
  const rest = (n) =>
    n === count
      ? ""
      : n + 1 === count
        ? tr("Step {n} didn’t run.", { n: count })
        : tr("Steps {from} to {to} didn’t run.", { from: n + 1, to: count });
  for (const [index, step] of steps.entries()) {
    const n = index + 1;
    const call = callOf(step);
    const tier = stepTools[step.tool].tier;
    let result;
    if (signal?.aborted) result = { text: null, outcome: "refused" };
    else
      try {
        result =
          tier === "read"
            ? await read(call)
            : tier === "1"
              ? await change(call)
              : await second(call);
      } catch {
        result = {
          text: tr("SkyFall couldn’t do that step."),
          outcome: "failed",
        };
      }
    if (signal?.aborted || !result || result.text === null)
      return {
        text: [tr("Stopped at step {n} of {count}.", { n, count }), rest(n)]
          .filter(Boolean)
          .join(" "),
        outcome: "stopped",
      };
    if (result.outcome !== "done")
      return {
        text: [
          tr("Stopped at step {n} of {count}:", { n, count }),
          result.text,
          rest(n),
        ]
          .filter(Boolean)
          .join(" "),
        outcome: "stopped",
      };
    said.push(result.text);
  }
  return {
    text: [
      tr("“{name}”: {done} of {count} steps done.", {
        name,
        done: count,
        count,
      }),
      ...said,
    ]
      .filter(Boolean)
      .join(" "),
    outcome: "done",
  };
}

module.exports = {
  builtins,
  stepTools,
  maxSteps,
  checkSteps,
  checkName,
  playbookCommand,
  playbookRun,
  stepFrom,
  describeStep,
  createPlaybooks,
  runPlaybook,
  callOf,
};
