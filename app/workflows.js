const fs = require("node:fs");
const path = require("node:path");
const { writeAtomic } = require("./atomic-file");
const { setTimeout: delay } = require("node:timers/promises");
const {
  local,
  maxSteps,
  validate,
  withoutCommandPrefix,
} = require("./commands");
const { findLabel, hit } = require("./controls/map");
const { registry } = require("./tools/registry");
const { createHash } = require("node:crypto");

// Reserve these prefixes even on a typo in the arguments. Never forward a
// malformed definition or a missing workflow's inputs to the model.
const request = (text) => withoutCommandPrefix(text.trim());
const managesWorkflows = (text) =>
  /^(?:(?:save|delete)\s+workflow|list\s+workflows)\b/i.test(request(text));
// "run skill <name>" runs a skill's procedure (Phase 6, K4, SKILL-12) the
// same way, once the person has seen its steps.
const skillWords =
  /^run\s+(?:the\s+)?skill\s+(.+?)(?: (?:with (.+)|([[{].*)))?$/i;
const isWorkflow = (text) =>
  managesWorkflows(text) ||
  /^run\s+(?:workflow|(?:the\s+)?skill)\b/i.test(request(text));

function json(text) {
  try {
    return JSON.parse(text);
  } catch {
    throw Error("Check the workflow JSON.");
  }
}

// A step is runnable only if it is a registered tool call. The step keeps its
// own shape; the registry decides whether it may exist at all. Local commands
// carry no `effect`, so "none" is checked, and cost.js still decides asking.
const labelTools = {
  click: "workflow.click_named",
  "wait for": "workflow.wait_for",
  expect: "workflow.expect",
};
function registered(step, tools = registry) {
  const { action, field: _field, ...args } = step;
  const name = labelTools[action] ?? "desktop." + action;
  const result = tools.check(
    name,
    labelTools[action] ? args : { effect: "none", ...args },
    step,
  );
  if (!result.ok) throw Error("Unknown workflow step.");
}

// `tools` is the registry; a test passes one without some tool.
function compile(lines, tools = registry) {
  if (!Array.isArray(lines) || !lines.length || lines.length > maxSteps)
    throw Error("Expected 1–" + maxSteps + " workflow steps.");
  const fields = new Set();
  const steps = lines.map((line) => {
    if (typeof line !== "string" || line.length > 5000)
      throw Error("Expected a local command.");
    const command = line.trim();
    if (/^wait$/i.test(command)) {
      const step = { action: "wait" };
      registered(step, tools);
      return step;
    }
    const target = /^(click|wait for|expect) (.+)$/i.exec(command);
    const step = target
      ? { action: target[1].toLowerCase(), text: target[2].trim() }
      : local(command, "auto");
    if (!step) throw Error("Unknown workflow step.");
    if (target) registered(step, tools);
    const field = /^\{\{([a-z][a-z0-9_]{0,31})\}\}$/i.exec(step.text || "");
    if (field && (target || step.action === "type")) {
      fields.add(field[1]);
      step.field = field[1];
    } else if (step.action === "type" || /[{}]/.test(line)) {
      throw Error("Use a separate input such as type {{query}}.");
    }
    if (!target) {
      validate([step]);
      registered(step, tools);
    }
    return step;
  });
  return { steps, fields: [...fields] };
}

function bind({ steps, fields }, argument, single) {
  const inputs = single
    ? fields.length === 1
      ? { [fields[0]]: single }
      : null
    : argument
      ? json(argument)
      : {};
  if (
    !inputs ||
    Array.isArray(inputs) ||
    typeof inputs !== "object" ||
    Object.keys(inputs).length !== fields.length ||
    fields.some(
      (k) =>
        !Object.hasOwn(inputs, k) ||
        typeof inputs[k] !== "string" ||
        !inputs[k].trim() ||
        inputs[k].length > 5000,
    )
  )
    throw Error(
      fields.length
        ? "Expected inputs · " + fields.join(", ")
        : "This workflow takes no inputs.",
    );
  // Parse commands first. Values can only fill their designated text field.
  // A step with nothing to fill is the very object local() returned, never a
  // copy: only those may press the system keys (app/commands.js), and they
  // are made fresh from the saved words on every run. Only typing and named
  // targets take a field, so a system key never needs binding.
  return steps.map((original) => {
    if (!original.field) return checked(original);
    // compile() never gives a key press a field; refuse one all the same.
    if (original.action === "press")
      throw Error("Use a separate input such as type {{query}}.");
    const { field, ...step } = original;
    step.text = inputs[field];
    return checked(step);
  });
}
function checked(step) {
  if (
    ["click", "wait for", "expect"].includes(step.action) &&
    step.text != null &&
    (!step.text.trim() || step.text.length > 96)
  )
    throw Error("Expected a control name up to 96 characters.");
  return step;
}

function save(file, workflows) {
  writeAtomic(file, JSON.stringify(workflows));
}

// Check during a pause as well as at its boundaries. Keep the original
// deadline so checking a slower desktop doesn't extend every interval.
async function pause(ms, signal, check) {
  const until = performance.now() + ms;
  for (let left = ms; left > 0; left = until - performance.now()) {
    await delay(Math.min(left, 50), undefined, { signal });
    await check();
  }
}

// The desktop executor owns the input lock and the cursor baseline. It calls
// this resolver immediately before each step. Only concrete actions leave it.
async function replay(steps, { guard, run }) {
  const { signal } = guard;
  let expectedWindow;
  function sameWindow(items) {
    if (
      expectedWindow &&
      items.some((item) => item.target.window !== expectedWindow)
    )
      throw Error("The active window changed.");
  }
  await run(steps, async (step, check) => {
    signal.throwIfAborted();
    if (step.action === "wait") {
      await pause(400, signal, check);
      return;
    }
    const waiting = step.action === "wait for";
    const named = step.action === "click" && step.text;
    if (waiting || step.action === "expect") {
      const until = performance.now() + 4000;
      for (;;) {
        const items = await guard.map();
        signal.throwIfAborted();
        await check();
        sameWindow(items);
        const item = findLabel(items, { label: step.text });
        if (item) {
          if ((await guard.access.run("matches", item.target)) !== true)
            throw Error("The workflow target changed.");
          signal.throwIfAborted();
          expectedWindow ??= item.target.window;
          return;
        }
        if (!waiting || performance.now() >= until)
          throw Error("Expected one matching control in the active window.");
        await pause(150, signal, check);
      }
    }
    if (step.action === "label") return step;
    const frame = await guard.read();
    signal.throwIfAborted();
    if (!frame) throw Error("No current screen. Paused.");
    guard.saw?.(frame);
    await guard.observe(frame);
    signal.throwIfAborted();
    if (named || expectedWindow) {
      const items = await guard.observation.map;
      signal.throwIfAborted();
      sameWindow(items);
      if (expectedWindow && !items.length)
        throw Error("The active window changed.");
      expectedWindow = undefined;
      if (named) {
        const item = findLabel(items, { label: step.text });
        if (!item || hit(items, item.x, item.y) !== item)
          throw Error("Expected one matching control in the active window.");
        if ((await guard.access.run("matches", item.target)) !== true)
          throw Error("The workflow target changed.");
        signal.throwIfAborted();
        return { action: "click", x: item.x, y: item.y };
      }
    }
    return step;
  });
  signal.throwIfAborted();
  return guard.unverified
    ? "No visible change. Workflow paused."
    : "Workflow complete";
}

// A saved workflow as a schedule sees it (Phase 7D, app/scheduler.js): a
// version (a hash of its saved lines, so any edit changes it), the registry
// tools its steps call and the inputs it needs. Null when there is no such
// workflow or the saved file can't be read; nothing is run.
function savedPlan(directory, name) {
  if (typeof name !== "string" || !/^[a-z][a-z0-9-]{0,47}$/.test(name))
    return null;
  try {
    const file = path.join(directory, "workflows.json");
    if (!fs.existsSync(file)) return null;
    const workflows = json(fs.readFileSync(file, "utf8"));
    if (!workflows || typeof workflows !== "object" || Array.isArray(workflows))
      return null;
    if (!Object.hasOwn(workflows, name)) return null;
    const lines = workflows[name];
    const { steps, fields } = compile(lines);
    const tools = [
      ...new Set(
        steps.map(
          (step) => labelTools[step.action] ?? "desktop." + step.action,
        ),
      ),
    ];
    const version = createHash("sha256")
      .update(JSON.stringify(lines))
      .digest("hex");
    return { version, tools, fields };
  } catch {
    return null;
  }
}

// A skill's procedure (K4): its lines come from the skill library, already
// limited to the skill's own tools, and are compiled and bound here again
// against them. Only typed words run one, and only after the approval window
// has shown every step with the values filled in. Then each step goes
// through replay() like any saved workflow's: the lease, the locator, the
// checks before input and the usual questions.
async function skillRun(match, options) {
  const [, words, single, argument] = match;
  if (options.voice) throw Error("Type “run skill …” in the bar.");
  const found =
    typeof options.skill === "function"
      ? await options.skill(words.trim())
      : null;
  if (!found?.ok) throw Error(found?.text || "Skill not found.");
  const steps = bind(compile(found.lines, found.tools), argument, single);
  const shown = steps.map((step, i) => {
    const text = typeof step.text === "string" ? " “" + step.text + "”" : "";
    return `${i + 1}. ${step.action}${text}`;
  });
  if (
    typeof options.confirm !== "function" ||
    (await options.confirm({ name: found.name, steps: shown })) !== true
  )
    return "Nothing ran.";
  options.guard.signal.throwIfAborted();
  return replay(steps, options);
}

async function workflow(text, options) {
  const { directory, voice } = options;
  const line = voice
    ? request(text)
        .replace(/[.?!。]+$/u, "")
        .trimEnd()
    : request(text);
  const skill = skillWords.exec(line.replace(/[.!]+$/, ""));
  if (skill) return skillRun(skill, options);
  const file = path.join(directory, "workflows.json");
  const workflows = fs.existsSync(file)
    ? json(fs.readFileSync(file, "utf8"))
    : {};
  if (!workflows || typeof workflows !== "object" || Array.isArray(workflows))
    throw Error("Check the saved workflows.");
  if (/^list\s+workflows(?:,?\s+please)?$/i.test(line))
    return Object.keys(workflows).sort().join(", ") || "No saved workflows";
  const match =
    /^(save|delete|run)\s+workflow\s+([a-z][a-z0-9 -]*?)(?: (?:with (.+)|([\[{].*)))?$/i.exec(
      line,
    );
  if (!match) throw Error("Check the workflow name and arguments.");
  const [, operation, words, single, argument] = match;
  const verb = operation.toLowerCase();
  if (voice && verb !== "run")
    throw Error("Type changes to saved workflows in the bar.");
  const name = words.trim().toLowerCase().replace(/\s+/g, "-");
  if (!/^[a-z][a-z0-9-]{0,47}$/.test(name))
    throw Error("Use a short workflow name with letters, numbers or hyphens.");
  const exists = Object.hasOwn(workflows, name);
  if (verb === "save") {
    if (exists) throw Error("This workflow already exists.");
    const lines = json(argument);
    const { fields } = compile(lines);
    workflows[name] = lines;
    save(file, workflows);
    return "Saved " + [name, ...fields].join(" · ");
  }
  if (!exists) throw Error("Workflow not found.");
  if (verb === "delete") {
    if (single || argument) throw Error("Specify only a workflow name.");
    delete workflows[name];
    save(file, workflows);
    return "Deleted " + name;
  }
  return replay(bind(compile(workflows[name]), argument, single), options);
}

module.exports = {
  isWorkflow,
  managesWorkflows,
  workflow,
  savedPlan,
  _test: { compile },
};
