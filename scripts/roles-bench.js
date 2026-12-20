#!/usr/bin/env node
// Phase 7C measurement, for the owner's own laptop only:
//
//   node scripts/roles-bench.js --yes-use-my-subscription
//
// For five example requests it asks Claude, through the same ClaudeCode
// provider and flags SkyFall uses, the first round twice: once as the doer
// alone, once with the planner first and its outline given to the doer. It
// prints, per request and in total, the time and the number of Claude
// requests for each way, and how many steps each first round proposed. It
// never performs a step, takes no screenshot and prints no reply text: a
// step count is all that is shown of a reply. Without the flag it sends
// nothing. Nothing is claimed from the numbers until the owner reads them.
const { ClaudeCode } = require("../app/intelligence/claude-code");
const { Roles, needsPlanner } = require("../app/roles");

const consent = "--yes-use-my-subscription";
const tasks = Object.freeze([
  "Open Notepad",
  "Open Settings, then Bluetooth and devices, then turn Bluetooth off",
  "Open File Explorer, go to Downloads, then sort the files by date",
  "Open the Calculator, then work out 18% of 2,450, then tell me the answer",
  "Open Settings, then Display, then make the text bigger, then come back to Home",
]);

async function measure(provider, objective, { planner, now = Date.now }) {
  const roles = new Roles({ provider });
  const began = now();
  let outline = null;
  if (planner && needsPlanner(objective))
    outline = await roles.plan({ objective });
  const reply = await roles.ask("doer", {
    objective,
    ...(outline ? { outline } : {}),
  });
  return {
    ms: now() - began,
    requests: roles.requests,
    steps: Array.isArray(reply?.steps) ? reply.steps.length : 0,
  };
}

async function bench({
  argv = process.argv.slice(2),
  log = console.log,
  provider = new ClaudeCode(),
  now = Date.now,
} = {}) {
  if (!argv.includes(consent)) {
    log("Not run. To run it, add " + consent + ":");
    log("  node scripts/roles-bench.js " + consent);
    return { ran: false, rows: [] };
  }
  const rows = [];
  for (const [index, objective] of tasks.entries()) {
    const row = { task: index + 1 };
    for (const [name, planner] of [
      ["alone", false],
      ["planned", true],
    ])
      try {
        row[name] = await measure(provider, objective, { planner, now });
      } catch (error) {
        // The code only: an error message could hold reply text.
        row[name] = { error: String(error?.code || "failed") };
      }
    rows.push(row);
    const show = (part) =>
      part.error
        ? "error " + part.error
        : `${part.ms} ms, ${part.requests} requests, ${part.steps} steps`;
    log(
      `Task ${row.task}: doer alone ${show(row.alone)}; planner + doer ${show(row.planned)}`,
    );
  }
  const total = (name, key) =>
    rows.reduce((sum, row) => sum + (row[name]?.[key] || 0), 0);
  log(
    `Total: doer alone ${total("alone", "ms")} ms, ${total("alone", "requests")} requests; planner + doer ${total("planned", "ms")} ms, ${total("planned", "requests")} requests`,
  );
  return { ran: true, rows };
}

if (require.main === module)
  bench().then(
    () => process.exit(0),
    () => process.exit(1),
  );

module.exports = { bench, consent, measure, tasks };
