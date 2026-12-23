// A batch of desktop steps, from a model, a quick command, a numbered control
// or the command line, becomes runnable only through the registry (REG-1,
// REG-2). validate() keeps its rules (the app list, shortcuts, regions and
// system keys) and normalizes in place; then every step must be a call of its
// `desktop.<action>` tool with only that tool's keys, types and ranges. The
// first refusal refuses the whole batch, before any input. A step with no
// `effect` is checked as "none"; cost.js still decides asking.
//
// A step of Claude's plan (LV2) may also carry `target`, the control it is
// for described by meaning, and `expect`, the outcome to look for. Neither is
// an argument of the tool: they are checked here by app/locate.js describe()
// (a name, an optional role and an optional neighbour, nothing else) and the
// rest of the step goes to the registry as before. A target's words are only
// ever compared with names on the screen.
const { validate } = require("../commands");
const { registry } = require("./registry");
const { describe } = require("../locate");

const plainObject = (value) =>
  !!value &&
  typeof value === "object" &&
  !Array.isArray(value) &&
  [Object.prototype, null].includes(Object.getPrototypeOf(value));
const sameWords = (given, checked) =>
  plainObject(given) &&
  Reflect.ownKeys(given).length === Object.keys(given).length &&
  Object.keys(given).every(
    (key) =>
      Object.hasOwn(checked, key) &&
      (key === "role"
        ? given[key] === checked[key]
        : typeof given[key] === "string"),
  );
function checkTarget(target) {
  const checked = describe(target);
  if (!checked || !sameWords(target, checked)) throw Error("Invalid target");
}
function checkExpect(expect) {
  if (
    !plainObject(expect) ||
    Reflect.ownKeys(expect).length !== 1 ||
    !Object.hasOwn(expect, "target")
  )
    throw Error("Invalid expected outcome");
  checkTarget(expect.target);
}

function checkSteps(steps, tools = registry, { plan = false } = {}) {
  validate(steps, { plan });
  for (const step of steps) {
    const { action, target, expect, ...args } = step;
    if (Object.hasOwn(step, "target")) checkTarget(target);
    if (Object.hasOwn(step, "expect")) checkExpect(expect);
    // A key set to undefined is absent: JSON can't carry one.
    for (const key of Object.keys(args))
      if (args[key] === undefined) delete args[key];
    const result = tools.check(
      "desktop." + action,
      { effect: "none", ...args },
      step,
    );
    if (!result.ok) throw Error(result.message);
  }
  return steps;
}

module.exports = { checkSteps };
