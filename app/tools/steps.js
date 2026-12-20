// A batch of desktop steps, from a model, a quick command, a numbered control
// or the command line, becomes runnable only through the registry (REG-1,
// REG-2). validate() keeps its rules (the app list, shortcuts, regions and
// system keys) and normalizes in place; then every step must be a call of its
// `desktop.<action>` tool with only that tool's keys, types and ranges. The
// first refusal refuses the whole batch, before any input. A step with no
// `effect` is checked as "none"; cost.js still decides asking.
const { validate } = require("../commands");
const { registry } = require("./registry");

function checkSteps(steps, tools = registry) {
  validate(steps);
  for (const step of steps) {
    const { action, ...args } = step;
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
