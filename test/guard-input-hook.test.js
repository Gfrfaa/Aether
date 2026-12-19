// Guard.before()'s optional `onInput`: called just before the guard presses a
// button natively, so main.js records the step as sent before the press goes
// out. Callers that pass none are unchanged (test/control-guard.test.js).
const test = require("node:test");
const assert = require("node:assert/strict");
const { Guard } = require("../app/controls/guard");
const { Access } = require("../app/controls/platform");

const bounds = { x: 0, y: 0, width: 1200, height: 800 };
const click = { action: "click", x: 500, y: 500 };
const button = {
  id: "local-only-id",
  role: "button",
  name: "Search",
  x: 550,
  y: 380,
  width: 100,
  height: 40,
};
const noop = async () => {};
function setup(press) {
  const events = [];
  const guard = new Guard({
    bounds: () => bounds,
    access: new Access(
      {
        snapshot: () => ({ window: "private-window", controls: [button] }),
        press: (arg) => {
          events.push("press");
          return press(arg);
        },
        matches: () => true,
      },
      120,
    ),
    read: async () => "before",
    patchMatches: (a, b) => a === b,
    approve: async () => {
      events.push("ask");
      return true;
    },
    showLabel: () => {},
    delay: noop,
  });
  return { guard, events };
}

test("onInput is called after the question and just before the native press", async () => {
  const { guard, events } = setup(() => true);
  await guard.observe("before");
  const result = await guard.before(click, noop, {
    onInput: () => events.push("input"),
  });
  assert.equal(result.pressed, true);
  assert.deepEqual(events, ["ask", "input", "press"]);
});

test("onInput is called before a press that times out", async () => {
  const { guard, events } = setup(() => false);
  await guard.observe("before");
  await assert.rejects(
    guard.before(click, noop, { onInput: () => events.push("input") }),
    /Couldn’t confirm this button\. No second click was sent\./,
  );
  assert.deepEqual(events, ["ask", "input", "press"]);
});

test("if onInput throws, nothing is pressed", async () => {
  const { guard, events } = setup(() => true);
  await guard.observe("before");
  await assert.rejects(
    guard.before(click, noop, {
      onInput: () => {
        throw Error("Not recorded.");
      },
    }),
    /Not recorded\./,
  );
  assert.deepEqual(events, ["ask"]);
});

test("without onInput the press goes out as before", async () => {
  const { guard, events } = setup(() => true);
  await guard.observe("before");
  assert.equal((await guard.before(click, noop)).pressed, true);
  assert.deepEqual(events, ["ask", "press"]);
});

test("onInput isn't called when the guard presses nothing", async () => {
  const calls = [];
  const { guard } = setup(() => true);
  await guard.observe("before");
  // A scroll is never pressed natively.
  await guard.before({ action: "scroll", dy: 300 }, noop, {
    onInput: () => calls.push("input"),
  });
  assert.deepEqual(calls, []);
});
