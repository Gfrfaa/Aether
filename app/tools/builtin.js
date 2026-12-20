// The tools SkyFall registers today: the 14 `desktop` actions exactly as
// app/commands.js defines them (same keys, ranges and rules; validate() still
// does the checking), the three label steps saved workflows add, and the six
// read-only device facts. Nothing
// here performs anything: act() in app/main.js and the workflow replayer still
// do the work, behind the same guard, cost and approval rules. Add a tool by
// adding it to this list and nowhere else.

const { actions, validate, trusted, stillTrusted } = require("../commands");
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
      const copy = { action, ...rest };
      if (context && stillTrusted(context) && context.text === copy.text)
        trusted(copy);
      const [step] = validate([copy]);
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

module.exports = [...desktop, ...workflow, ...device];
