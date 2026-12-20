// Phase 7D: schedule notifications. A fake Notification; nothing is shown.
const test = require("node:test");
const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const fs = require("node:fs");
const path = require("node:path");
const { createNotifier } = require("../app/notify");

function setup(over = {}) {
  const made = [];
  const opened = [];
  const notifier = createNotifier({
    create: (options) => {
      const toast = new EventEmitter();
      toast.options = options;
      toast.shown = 0;
      toast.show = () => toast.shown++;
      made.push(toast);
      return toast;
    },
    onClick: (...args) => opened.push(args),
    ...over,
  });
  return { notifier, made, opened };
}

test("a toast has a title and a sentence, no buttons and no reply box", () => {
  const { notifier, made } = setup();
  assert.equal(
    notifier.show({ title: "SkyFall", body: "Battery check finished." }),
    "shown",
  );
  assert.equal(made.length, 1);
  assert.deepEqual(Object.keys(made[0].options).sort(), [
    "body",
    "silent",
    "title",
  ]);
  assert.equal(made[0].shown, 1);
  assert.equal(
    notifier.show({ title: "x".repeat(500), body: "y".repeat(500) }),
    "shown",
  );
  assert.equal(made[1].options.title.length, 64);
  assert.equal(made[1].options.body.length, 200);
  assert.equal(notifier.show({ title: "SkyFall" }), "failed");
});

test("clicking a toast only opens the task list; it approves nothing", () => {
  const { notifier, made, opened } = setup();
  notifier.show({ title: "SkyFall", body: "Waiting for you." });
  made[0].emit("click", { reply: "yes" }, "approve");
  assert.deepEqual(opened, [[]]);
  made[0].emit("action", 0);
  made[0].emit("reply", "approve");
  assert.equal(opened.length, 1);
});

test("quiet hours and a full-screen app hold toasts back", () => {
  let quiet = true,
    full = false;
  const { notifier, made } = setup({
    quiet: () => quiet,
    fullScreen: () => full,
  });
  assert.equal(notifier.show({ title: "a", body: "b" }), "quiet");
  quiet = false;
  full = true;
  assert.equal(notifier.show({ title: "a", body: "b" }), "full-screen");
  full = false;
  assert.equal(notifier.show({ title: "a", body: "b" }), "shown");
  assert.equal(made.length, 1);
});

test("no notifications, or one that fails, changes nothing else", () => {
  assert.equal(
    setup({ supported: () => false }).notifier.show({ title: "a", body: "b" }),
    "unsupported",
  );
  assert.equal(
    setup({
      create: () => {
        throw Error("no");
      },
    }).notifier.show({ title: "a", body: "b" }),
    "failed",
  );
  assert.equal(
    setup({
      quiet: () => {
        throw Error("no");
      },
    }).notifier.show({ title: "a", body: "b" }),
    "shown",
  );
});

test("the notifier is the only place SkyFall makes a toast", () => {
  const app = path.join(__dirname, "../app");
  for (const name of fs.readdirSync(app).filter((n) => n.endsWith(".js"))) {
    const source = fs.readFileSync(path.join(app, name), "utf8");
    if (name === "main.js")
      assert.equal((source.match(/new Notification\(/g) || []).length, 1, name);
    else assert.doesNotMatch(source, /new Notification\(/, name);
  }
});
