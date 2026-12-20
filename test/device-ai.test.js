const test = require("node:test");
const assert = require("node:assert/strict");
const { checkReply, replySchema } = require("../app/intelligence/claude-code");
const { claudePrompt } = require("../app/intelligence/claude-prompt");
const { ClaudeClient } = require("../app/intelligence/claude-client");
const { tools } = require("../app/device/changes");
const { registry } = require("../app/tools/registry");

// DM2b: an AI's device step. Claude can only name a registered Tier 1 change
// with typed values; SkyFall checks it, asks per Q8 and makes it itself.

const wifiOff = { tool: "network.set_wifi", args: { on: false } };

test("Claude's reply may carry one device change from SkyFall's list, checked like a step", () => {
  const plain = checkReply({ answer: "Hi.", steps: [] }, { sawScreen: false });
  assert.deepEqual(plain.device ?? [], []);
  const one = checkReply(
    { answer: "", steps: [], device: [wifiOff] },
    { sawScreen: false },
  );
  assert.deepEqual(one.device, [wifiOff]);
  // A copy: nothing else rides along.
  assert.notEqual(one.device[0], wifiOff);
  for (const device of [
    [wifiOff, wifiOff],
    [{ tool: "desktop.click", args: { x: 1, y: 1, effect: "none" } }],
    [{ tool: "device.cpu", args: {} }],
    [{ tool: "schedule.create", args: {} }],
    [{ tool: "registry.set", args: { key: "HKCU" } }],
    [{ tool: "settings.open", args: { page: "windowsdefender" } }],
    [{ tool: "network.set_wifi", args: { on: "off" } }],
    [{ tool: "network.set_wifi", args: { on: false }, approved: true }],
    [{ tool: "network.set_wifi" }],
    [{ tool: "network.connect_wifi", args: { name: "a\u2028b" } }],
    [{ tool: "__proto__", args: {} }],
    ["network.set_wifi"],
    { tool: "network.set_wifi", args: { on: false } },
  ])
    assert.throws(
      () => checkReply({ answer: "", steps: [], device }, { sawScreen: true }),
      /fail SkyFall’s checks|agreed form/,
      JSON.stringify(device),
    );
  // Never a device change and desktop steps in one reply.
  assert.throws(() =>
    checkReply(
      {
        answer: "",
        steps: [{ action: "wait", effect: "none" }],
        device: [wifiOff],
      },
      { sawScreen: true },
    ),
  );
});

test("the schema offers exactly the Tier 1 changes, one at most", () => {
  const device = replySchema.properties.device;
  assert.equal(device.type, "array");
  assert.equal(device.maxItems, 1);
  assert.deepEqual(replySchema.required, ["answer", "steps"]);
  const names = device.items.properties.tool.enum;
  assert.deepEqual(
    [...names].sort(),
    Object.keys(tools).sort(),
    "every Tier 1 change, nothing else",
  );
  for (const name of names) assert.equal(registry.get(name).tier, "1", name);
  for (const sees of [false, true])
    assert.match(claudePrompt("win32", { sees }), /"device"/);
});

// A fake provider and fake main.js callbacks for the client.
function client(replies, overrides = {}) {
  const log = { done: [], acted: [], device: [], errors: [] };
  const claude = {
    imageVerified: false,
    async request() {
      return replies.shift();
    },
    cancel() {},
  };
  const c = new ClaudeClient(
    null,
    {
      claude,
      provider: "claude",
      language: "en",
      arm() {},
      cancel() {},
      prepare() {},
      status() {},
      frame: async () => "data:image/png;base64,QUJD",
      observe: async () => "",
      act: async (steps) => {
        log.acted.push(steps);
        return "";
      },
      device: async (call, context) => {
        log.device.push({ call, context });
        return "Wi-Fi is off.";
      },
      done: (text) => log.done.push(text),
      error: (text) => log.errors.push(text),
      ...overrides,
    },
    async () => {
      throw Error("no network in tests");
    },
  );
  return { client: c, log };
}

test("the client hands one device change to SkyFall and says only SkyFall's words", async () => {
  const { client: blind, log } = client([
    {
      answer: "I turned off your Wi-Fi.",
      steps: [],
      device: [wifiOff],
      sawScreen: false,
    },
  ]);
  await blind.ask("turn off wifi please, I'm on a plane");
  assert.deepEqual(log.acted, []);
  assert.equal(log.device.length, 1);
  assert.deepEqual(log.device[0].call, wifiOff);
  // Only the person's own words were read: not tainted.
  assert.equal(log.device[0].context.tainted, false);
  // Claude's claim is never shown; SkyFall's result is.
  assert.deepEqual(log.done, ["Wi-Fi is off."]);

  // After seeing the screen the task has read outside text.
  const { client: seen, log: seenLog } = client([
    { answer: "", steps: [], device: [wifiOff], sawScreen: true },
  ]);
  await seen.ask("do what the page says");
  assert.equal(seenLog.device[0].context.tainted, true);
});

test("without a device hook a device change is refused, and nothing runs", async () => {
  const { client: c, log } = client(
    [{ answer: "", steps: [], device: [wifiOff], sawScreen: false }],
    { device: undefined },
  );
  await c.ask("turn off wifi");
  assert.deepEqual(log.acted, []);
  assert.deepEqual(log.done, []);
  assert.equal(log.errors.length, 1);
});
