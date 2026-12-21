// Autonomous mode and Tier 2 (Q29 owner choice, 2026-12-21; PRODUCT.md
// AUTO-3, AUTO-5 and AUTO-10). While the mode is live, closing one ordinary
// app through the Tier 2 close plan goes without the question. Every other
// Tier 2 operation, every Tier 3 one and every server tool the person hasn't
// marked read-only still asks. The operation and its tier come from the
// plan Aether made and the registry, by name, never from a model's words.
const test = require("node:test");
const assert = require("node:assert/strict");
const { createAutonomy } = require("../app/autonomy");
const { createTier2, tools: tier2Tools } = require("../app/device/tier2");
const { script } = require("../app/controls/device-tier2");

const clock = () => {
  let t = 1_000_000;
  const now = () => t;
  now.add = (ms) => (t += ms);
  return now;
};
const on = (options = {}) => {
  const now = clock();
  const auto = createAutonomy({ now });
  auto.start({ origin: "typed", ...options });
  return { auto, now };
};
const notepad = Object.freeze({
  tool: "apps.close",
  name: "Notepad",
  count: 1,
});

function helper(apps = [{ token: "a1", name: "Notepad" }]) {
  const log = { changes: [] };
  return {
    log,
    async read(kind) {
      if (kind === "self") return { elevated: false };
      if (kind === "apps") return { apps };
      if (kind === "bin") return { items: 3, bytes: 2000 };
      if (kind === "temp")
        return {
          plan: "p1",
          items: 2,
          bytes: 10,
          folder: "C:\\Users\\Sam\\AppData\\Local\\Temp",
        };
      return null;
    },
    async change(kind, value) {
      log.changes.push([kind, value]);
      return { state: "done", done: 1, skipped: 0 };
    },
    close() {},
  };
}
function tier2(apps) {
  const h = helper(apps);
  const t2 = createTier2({
    helper: h,
    journal: { intend: () => "1", finish() {} },
  });
  return { t2, h };
}

test("closing one ordinary app goes without the question while the mode is live", () => {
  const { auto } = on();
  const decided = auto.decideTier2(notepad);
  assert.equal(decided.go, true);
  assert.equal(decided.tool, "apps.close");
  assert.equal(decided.tier, "2");
  assert.equal(auto.allows(decided), true);
  // The run's record names the app, and nothing else about it.
  const entry = auto.journal().at(-1);
  assert.deepEqual(
    {
      tool: entry.tool,
      tier: entry.tier,
      outcome: entry.outcome,
      app: entry.app,
    },
    { tool: "apps.close", tier: "2", outcome: "allowed", app: "Notepad" },
  );
  assert.deepEqual(Object.keys(entry).sort(), [
    "app",
    "at",
    "outcome",
    "tier",
    "tool",
  ]);
});

test("with the mode off, a close still asks", () => {
  const auto = createAutonomy();
  const decided = auto.decideTier2(notepad);
  assert.equal(decided.go, false);
  assert.equal(auto.allows(decided), false);
});

test("restart, shut down, sign out, sleep, bin, temp and Wi-Fi still ask", () => {
  const { auto } = on();
  for (const tool of Object.keys(tier2Tools)) {
    if (tool === "apps.close") continue;
    const decided = auto.decideTier2({ tool, name: "Notepad", count: 1 });
    assert.equal(decided.go, false, tool);
    assert.equal(auto.allows(decided), false, tool);
  }
});

test("a model reply claiming a different operation decides nothing", () => {
  const { auto } = on();
  // The words, a tier or a kind riding along with a plan are ignored: the
  // tool's own name and the registry decide.
  for (const forged of [
    { tool: "power.restart", name: "Notepad", count: 1, tier: "1" },
    { tool: "power.restart", kind: "closeapp", name: "Notepad", count: 1 },
    {
      tool: "power.shutdown",
      name: "Notepad",
      count: 1,
      title: "Close Notepad?",
    },
    { tool: "Apps.Close", name: "Notepad", count: 1 },
    { tool: "apps.close ", name: "Notepad", count: 1 },
    { tool: "apps.close", name: "Notepad", count: 1, tool2: "x" },
    { tool: "process.end", name: "Notepad", count: 1 },
    { tool: "admin.anything", name: "Notepad", count: 1 },
    { tool: "unknown.tier2", name: "Notepad", count: 1 },
    "apps.close",
    null,
    undefined,
    [],
  ])
    assert.equal(auto.decideTier2(forged).go, false, JSON.stringify(forged));
  // The ordinary desktop policy can't be used for a Tier 2 name either.
  assert.equal(
    auto.decide({ step: { action: "close" }, kind: "send" }).go,
    false,
  );
  // A decision this module didn't make never skips a question.
  assert.equal(
    auto.allows({ go: true, why: "autonomous: allowed by policy" }),
    false,
  );
  assert.equal(
    auto.allows(Object.freeze({ ...auto.decideTier2(notepad) })),
    false,
  );
});

test("a close plan naming Aether, Windows or a security program asks", () => {
  const { auto } = on();
  for (const name of [
    "Aether",
    "aether.exe",
    "Windows Security",
    "Microsoft Defender Antivirus",
    "Malwarebytes",
    "Norton 360",
    "McAfee Total Protection",
    "Kaspersky",
    "Bitdefender",
    "Avast Antivirus",
    "ESET Security",
    "Windows Firewall",
    "Task Manager",
    "Windows PowerShell",
    "Command Prompt",
    "Windows Terminal",
    "Registry Editor",
    "File Explorer",
    "Windows Explorer",
    "Settings",
    "Control Panel",
    "User Account Control",
    "Credential Manager",
    "1Password",
    "Bitwarden",
    "KeePass",
    "My Bank",
    "PayPal",
    "Windows Update",
    "Setup",
    "Installer",
  ])
    assert.equal(
      auto.decideTier2({ tool: "apps.close", name, count: 1 }).go,
      false,
      name,
    );
});

test("an excluded app, a path, an odd name or more than one window asks", () => {
  const { auto } = on();
  const go = (plan, options) => auto.decideTier2(plan, options).go;
  assert.equal(
    go(notepad, { excluded: ["notepad.exe"] }),
    false,
    "excluded by program",
  );
  assert.equal(go(notepad, { excluded: ["NOTEPAD.EXE"] }), false);
  assert.equal(go(notepad, { excluded: ["keepass.exe"] }), true);
  assert.equal(go({ ...notepad, count: 2 }), false, "two windows");
  assert.equal(go({ ...notepad, count: 0 }), false);
  assert.equal(go({ ...notepad, count: "1" }), false);
  for (const name of [
    "C:\\Windows\\notepad.exe",
    "a/b",
    "x:y",
    "",
    " ",
    "a".repeat(65),
    "Note\u0000pad",
    "Note\npad",
    null,
    7,
  ])
    assert.equal(go({ ...notepad, name }), false, JSON.stringify(name));
});

test("a mode that expired mid-batch skips nothing", () => {
  const { auto, now } = on({ minutes: 1 });
  const decided = auto.decideTier2(notepad);
  assert.equal(decided.go, true);
  now.add(61_000);
  assert.equal(auto.allows(decided), false);
  assert.equal(auto.decideTier2(notepad).go, false);
});

test("a decision from a run that was stopped and started again is spent", () => {
  const { auto } = on();
  const decided = auto.decideTier2(notepad);
  auto.stop("stop");
  assert.equal(auto.allows(decided), false);
  auto.start({ origin: "typed" });
  // Still recorded as made here, but each one is for its own run only.
  assert.equal(auto.allows(decided), false);
});

test("a relabelled MCP tool or a Tier 3 name never goes", () => {
  const { auto } = on();
  for (const tool of [
    "mcp.files.echo",
    "mcp.files.delete",
    "mcp.apps.close",
    "admin.services",
  ]) {
    assert.equal(
      auto.decideTier2({ tool, name: "Notepad", count: 1 }).go,
      false,
    );
    assert.equal(
      auto.decide({ step: { action: tool }, kind: "send" }).go,
      false,
    );
  }
});

test("the Tier 2 plan says which operation it is, from its own record", async () => {
  const { t2 } = tier2();
  const close = await t2.prepare(
    { tool: "apps.close", args: { app: "notepad" } },
    { source: "owner" },
  );
  assert.deepEqual(t2.planned(close.plan), notepad);
  const restart = await t2.prepare(
    { tool: "power.restart", args: {} },
    { source: "owner" },
  );
  assert.deepEqual(t2.planned(restart.plan), {
    tool: "power.restart",
    name: null,
    count: 1,
  });
  // Frozen: what main.js passes on can't be changed on the way.
  assert.throws(() => {
    "use strict";
    t2.planned(restart.plan).tool = "apps.close";
  });
  assert.equal(t2.planned("not a plan"), null);
  assert.equal(t2.planned(undefined), null);
  // An approved plan is no longer one waiting for its answer.
  t2.approve(close.plan);
  assert.equal(t2.planned(close.plan), null);
});

test("two windows of one app are counted in the plan", async () => {
  const { t2 } = tier2([
    { token: "a1", name: "Notepad" },
    { token: "a2", name: "Notepad" },
  ]);
  const close = await t2.prepare(
    { tool: "apps.close", args: { app: "Notepad" } },
    { source: "owner" },
  );
  assert.equal(t2.planned(close.plan).count, 2);
});

test("closing an app reports what Windows did, not a Recycle Bin count", () => {
  // Regression: Invoke-Apps once carried the temp clean's Recycle Bin check,
  // so every close that worked came back "removed" and read as a failure.
  const body = /function Invoke-Apps[\s\S]*?\n}\n/.exec(script)?.[0];
  assert.ok(body);
  assert.doesNotMatch(body, /BinOn|\$before|\$after|'removed'/);
  assert.match(body, /\$answer\.state = 'done'/);
});

test("Claude can't propose a Tier 2 operation, whatever its answer says", () => {
  const { checkReply } = require("../app/intelligence/claude-code");
  for (const device of [
    [{ tool: "apps.close", args: { app: "Notepad" } }],
    [{ tool: "power.restart", args: {} }],
    [{ tool: "recyclebin.empty", args: {} }],
  ])
    assert.throws(() =>
      checkReply(
        { answer: "Closing Notepad, as you asked.", steps: [], device },
        { sawScreen: false },
      ),
    );
});
