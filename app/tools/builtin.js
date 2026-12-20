// The tools SkyFall registers today: the 14 `desktop` actions exactly as
// app/commands.js defines them (same keys, ranges and rules; validate() still
// does the checking), the three label steps saved workflows add, and the six
// read-only device facts. Nothing
// here performs anything: act() in app/main.js and the workflow replayer still
// do the work, behind the same guard, cost and approval rules. Add a tool by
// adding it to this list and nowhere else.

const { actions, validateCopy } = require("../commands");
const { effects } = require("../controls/cost");

const position = { type: "number", min: 0, max: 1000 };
const text = { type: "string", max: 5000 };
const keys = {
  x: position,
  y: position,
  w: position,
  h: position,
  text,
  dy: { type: "integer", min: -3000, max: 3000 },
  seconds: { type: "integer", min: 1, max: 15 },
};
// The keys each action takes, and the ones it must have (act() in
// app/main.js and validate() in app/commands.js).
const shapes = {
  open: { keys: ["text"], need: ["text"] },
  move: { keys: ["x", "y"], need: ["x", "y"] },
  click: { keys: ["x", "y"], need: [] },
  double_click: { keys: ["x", "y"], need: [] },
  right_click: { keys: ["x", "y"], need: [] },
  scroll: { keys: ["x", "y", "dy"], need: ["dy"] },
  press: { keys: ["text"], need: ["text"] },
  type: { keys: ["text"], need: ["text"] },
  label: { keys: ["x", "y", "text"], need: ["x", "y", "text"] },
  box: { keys: ["x", "y", "w", "h", "text"], need: ["x", "y", "w", "h"] },
  line: { keys: ["x", "y", "w", "h", "text"], need: ["x", "y", "w", "h"] },
  copy_region: { keys: ["x", "y", "w", "h"], need: ["x", "y", "w", "h"] },
  record: { keys: ["seconds"], need: ["seconds"] },
  wait: { keys: [], need: [] },
};
// Drawing and waiting change nothing on the desktop: tier read. Everything
// that moves the pointer, types, opens or captures is tier 1. Neither
// replaces the existing cost and review rules, which still decide asking.
const readOnly = new Set(["label", "box", "line", "wait"]);
const verifiers = {
  open: "app/verify.js: the app in front",
  type: "app/verify.js: the screen changed",
  press: "app/verify.js: the screen changed",
  scroll: "app/verify.js: the screen changed",
  click: "app/verify.js: the screen changed",
  double_click: "app/verify.js: the screen changed",
  right_click: "app/verify.js: the screen changed",
  move: "app/verify.js: the pointer is there",
  label: "none: drawing only",
  box: "none: drawing only",
  line: "none: drawing only",
  copy_region: "none: copies to the clipboard",
  record: "none: saves a recording",
  wait: "none: waits only",
};
const undoReasons = {
  open: "Closing an app is the person’s choice, not SkyFall’s",
  type: "Typed text can’t be told apart from the person’s own; use the app’s Undo",
  press: "A key press has no general reverse",
  scroll: "Scrolling is harmless and can be repeated the other way",
  click: "A click has no general reverse",
  double_click: "A click has no general reverse",
  right_click: "Opens a menu; Escape closes it",
  move: "Nothing changes but the pointer",
  label: "Drawing only; it fades on its own",
  box: "Drawing only; it fades on its own",
  line: "Drawing only; it fades on its own",
  copy_region: "Replaces the clipboard; the old contents aren’t kept",
  record: "A saved recording is deleted by the person",
  wait: "Nothing happens",
};

const desktop = actions.map((action) => {
  const shape = shapes[action];
  const schema = { effect: { type: "string", enum: effects, required: true } };
  for (const key of shape.keys)
    schema[key] = { ...keys[key], required: shape.need.includes(key) };
  return {
    name: "desktop." + action,
    tier: readOnly.has(action) ? "read" : "1",
    lane: "input",
    verify: verifiers[action],
    undo: { reason: undoReasons[action] },
    schema,
    // validate() owns the app list, shortcut and region rules.
    // `context` is the caller's own step object: a system-key press keeps the
    // trust local() gave that exact object, and nothing else can gain it.
    rules(args, context) {
      const { effect, ...rest } = args;
      const step = validateCopy({ action, ...rest }, context);
      const { action: _action, ...checked } = step;
      return { ...checked, effect };
    },
  };
});

// Saved workflows can also wait for, expect or click a control by name. The
// name is matched against the screen's controls; it is never run.
const named = (name, tier, verify, undo) => ({
  name,
  tier,
  lane: "input",
  verify,
  undo: { reason: undo },
  schema: { text: { ...text, required: true } },
});
const workflow = [
  named(
    "workflow.click_named",
    "1",
    "app/verify.js: the screen changed",
    "A click has no general reverse",
  ),
  named("workflow.expect", "read", "none: it is the check", "Nothing happens"),
  named(
    "workflow.wait_for",
    "read",
    "none: it is the check",
    "Nothing happens",
  ),
];

// Read-only facts about this computer (DM1), served by the device helper in
// app/controls/device.js. No inputs at all, so nothing a person, a screen or
// a model wrote can reach the helper; the tool's name picks one fixed kind.
// They change nothing and need no input lease. The same six kinds as the
// helper's allow-list (test/device-router.test.js holds them equal), written
// out so the registry loads no process module.
const deviceKinds = ["cpu", "memory", "gpu", "disks", "battery", "uptime"];
const device = deviceKinds.map((kind) => ({
  name: "device." + kind,
  tier: "read",
  lane: "background",
  verify: "none: it only reads",
  undo: { reason: "Reading changes nothing" },
  schema: {},
}));

// Tier 1 changes (DM2), served by the change helper in
// app/controls/device-change.js and app/device/changes.js. Each takes one
// typed value at most: a whole number 0 to 100, true or false, or a Settings
// page from a fixed list. Lane background: none of them sends input. Undo is
// the same tool with the value Windows reported before; locking and opening
// a page have none. Settings Windows gives no supported way to change open
// their page instead (QUESTIONS.md Q7).
const settingsPages = Object.keys(require("../device/pages"));
const change = (name, schema, verify, undo) => ({
  name,
  tier: "1",
  lane: "background",
  verify,
  undo,
  schema,
});
const level = { type: "integer", min: 0, max: 100, required: true };
const on = { type: "boolean", required: true };
const changes = [
  change(
    "sound.set_volume",
    { level },
    "app/controls/device-change.js: the volume read back",
    { tool: "sound.set_volume" },
  ),
  change(
    "sound.set_mute",
    { on },
    "app/controls/device-change.js: the mute read back",
    { tool: "sound.set_mute" },
  ),
  change(
    "sound.set_mic_mute",
    { on },
    "app/controls/device-change.js: the microphone mute read back",
    { tool: "sound.set_mic_mute" },
  ),
  change(
    "display.set_brightness",
    { level },
    "app/controls/device-change.js: the brightness read back",
    { tool: "display.set_brightness" },
  ),
  // Locking takes the whole desktop, so it never runs beside another task:
  // lane input makes a background one wait for the person (QUEUE-3).
  {
    ...change(
      "session.lock",
      {},
      "app/controls/device-change.js: Windows says it locked",
      {
        reason:
          "You unlock it by signing in; SkyFall never touches the sign-in screen",
      },
    ),
    lane: "input",
  },
  change(
    "changes.undo",
    {},
    "app/controls/device-change.js: the value read back",
    { reason: "It is the undo; the change before it is already forgotten" },
  ),
  change(
    "settings.open",
    { page: { type: "string", enum: settingsPages, required: true } },
    "none: Windows opens the page",
    { reason: "Close the Settings window" },
  ),
  // DM2b. Radios and the hotspot through Windows' WinRT interfaces, the
  // power plan through powrprof, the display through user32's documented
  // display calls, and a saved network through wlanapi. Where Windows gives
  // no supported way, the page in `settings.open` opens instead.
  change(
    "network.set_wifi",
    { on },
    "app/controls/device-change.js: the Wi-Fi radio read back",
    { tool: "network.set_wifi" },
  ),
  change(
    "bluetooth.set_radio",
    { on },
    "app/controls/device-change.js: the Bluetooth radio read back",
    { tool: "bluetooth.set_radio" },
  ),
  change(
    "network.set_hotspot",
    { on },
    "app/controls/device-change.js: the hotspot read back",
    { tool: "network.set_hotspot" },
  ),
  change(
    "power.set_plan",
    {
      plan: {
        type: "string",
        enum: ["balanced", "performance", "saver"],
        required: true,
      },
    },
    "app/controls/device-change.js: the active plan read back",
    { tool: "power.set_plan" },
  ),
  // A display change waits 15 seconds for "Keep" and is put back otherwise
  // (DEVICE-15).
  change(
    "display.set_projection",
    {
      mode: {
        type: "string",
        enum: ["internal", "clone", "extend", "external"],
        required: true,
      },
    },
    "app/controls/device-change.js: the topology read back, then Keep",
    { tool: "display.set_projection" },
  ),
  change(
    "display.set_resolution",
    {
      width: { type: "integer", min: 640, max: 16384, required: true },
      height: { type: "integer", min: 480, max: 16384, required: true },
    },
    "app/controls/device-change.js: a listed mode read back, then Keep",
    { tool: "display.set_resolution" },
  ),
  change(
    "display.set_refresh",
    { hz: { type: "integer", min: 24, max: 500, required: true } },
    "app/controls/device-change.js: a listed mode read back, then Keep",
    { tool: "display.set_refresh" },
  ),
  // The name is only compared with Windows' own list of saved networks.
  change(
    "network.connect_wifi",
    { name: { type: "string", max: 32, required: true } },
    "app/controls/device-change.js: Windows started to connect",
    { reason: "Connect back from the Wi-Fi list" },
  ),
];

// Tier 2 (DM3): shown first as a frozen plan in the approval window, then
// done by the helper in app/controls/device-tier2.js, which checks every
// item again just before it acts. An app is named as the person said it and
// matched to the helper's own list; nothing else is free text. "Allow
// without asking" can never be set for the noAllow tools (deletes, restart,
// shut down, sign out).
const appName = { type: "string", max: 64, required: true };
const tier2 = (name, schema, verify, noAllow = false) => ({
  name,
  tier: "2",
  lane: "background",
  verify,
  undo: { reason: "It can’t be undone; the preview says so" },
  schema,
  noAllow,
});
const tier2Tools = [
  tier2(
    "apps.close",
    { app: appName },
    "app/controls/device-tier2.js: each window asked to close",
  ),
  tier2(
    "process.end",
    { app: appName },
    "app/controls/device-tier2.js: each process ended after its identity check",
  ),
  tier2(
    "recyclebin.empty",
    {},
    "app/controls/device-tier2.js: the bin's counts as shown, then emptied",
    true,
  ),
  tier2(
    "temp.clean",
    {},
    "app/controls/device-tier2.js: each file unchanged, then recycled",
    true,
  ),
  tier2(
    "power.sleep",
    {},
    "app/controls/device-tier2.js: Windows says it sleeps",
  ),
  tier2(
    "power.restart",
    {},
    "app/controls/device-tier2.js: Windows accepts a restart in a minute",
    true,
  ),
  tier2(
    "power.shutdown",
    {},
    "app/controls/device-tier2.js: Windows accepts a shut down in a minute",
    true,
  ),
  tier2(
    "power.signout",
    {},
    "app/controls/device-tier2.js: Windows accepts the sign out",
    true,
  ),
  tier2(
    "power.cancel",
    {},
    "app/controls/device-tier2.js: Windows cancels the restart or shut down",
  ),
  tier2(
    "network.forget_wifi",
    { name: { type: "string", max: 32, required: true } },
    "app/controls/device-tier2.js: Windows forgot the saved network",
  ),
];

module.exports = [
  ...desktop,
  ...workflow,
  ...device,
  ...changes,
  ...tier2Tools,
];
