// DM6 · Playbooks (PRODUCT.md DEVICE-21 to DEVICE-26): named, fixed lists of
// device steps. Built-in ones ship as data; the person's own come only from
// their typed words. Every step is a registry tool on a short list, shown
// whole before anything runs, and each still goes through its own tier.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const {
  builtins,
  stepTools,
  checkSteps,
  checkName,
  playbookCommand,
  playbookRun,
  stepFrom,
  describeStep,
  createPlaybooks,
  runPlaybook,
} = require("../app/device/playbooks");
const { registry } = require("../app/tools/registry");
const { createStore } = require("../app/store");

const tr = (text, values = {}) =>
  text.replace(/\{(\w+)\}/g, (_, key) => String(values[key]));

function store(t) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "playbooks-"));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  return { directory, store: createStore({ dir: directory }) };
}

test("every built-in playbook validates against the registry and holds no Tier 3 or never tool", () => {
  assert.ok(builtins.length >= 4);
  const ids = new Set();
  for (const book of builtins) {
    assert.ok(Object.isFrozen(book) && Object.isFrozen(book.steps));
    assert.match(book.id, /^builtin-[a-z-]+$/);
    assert.ok(!ids.has(book.id));
    ids.add(book.id);
    const checked = checkSteps(book.steps);
    assert.equal(checked.ok, true, book.id);
    for (const step of book.steps) {
      const { tool, ...args } = step;
      const answer = registry.check(tool, args);
      assert.equal(answer.ok, true, tool);
      assert.ok(["read", "1", "2"].includes(answer.tier), tool);
    }
  }
  // Free up space and Quiet mode, as the owner named them.
  assert.ok(builtins.some((b) => b.name === "Free up space"));
  assert.ok(builtins.some((b) => b.name === "Quiet mode"));
});

test("the step list is short and closed: reads, typed Tier 1 values and two Tier 2 operations with no arguments", () => {
  for (const [tool, spec] of Object.entries(stepTools)) {
    const answer = registry.check(
      tool,
      spec.arg === "level"
        ? { level: 50 }
        : spec.arg === "on"
          ? { on: true }
          : spec.arg === "plan"
            ? { plan: "balanced" }
            : {},
    );
    assert.equal(answer.ok, true, tool);
    assert.equal(answer.tier, spec.tier, tool);
  }
  // Nothing that carries a name, a path or a page, and no undo, display
  // mode, power or sign-out operation, and nothing of tier 3 or never.
  for (const tool of [
    "network.connect_wifi",
    "network.forget_wifi",
    "apps.close",
    "process.end",
    "settings.open",
    "changes.undo",
    "display.set_resolution",
    "display.set_refresh",
    "display.set_projection",
    "power.restart",
    "power.shutdown",
    "power.signout",
    "power.sleep",
    "desktop.click",
    "desktop.type",
  ])
    assert.equal(Object.hasOwn(stepTools, tool), false, tool);
});

test("checkSteps refuses unknown tools, extra keys, wrong values, too many steps and lock before the end", () => {
  const bad = [
    [],
    [{ tool: "shell.run", command: "del C:\\" }],
    [{ tool: "sound.set_volume", level: 150 }],
    [{ tool: "sound.set_volume", level: "20" }],
    [{ tool: "sound.set_volume", level: 20, text: "x" }],
    [{ tool: "sound.set_mute", level: 20 }],
    [{ tool: "power.set_plan", plan: "turbo" }],
    [{ tool: "network.connect_wifi", name: "Home" }],
    [{ tool: "__proto__" }],
    [{ tool: "session.lock" }, { tool: "sound.set_mute", on: true }],
    Array.from({ length: 13 }, () => ({ tool: "device.cpu" })),
    "device.cpu",
    [null],
  ];
  for (const steps of bad) assert.equal(checkSteps(steps).ok, false);
  const good = checkSteps([
    { tool: "sound.set_mute", on: true },
    { tool: "temp.clean" },
    { tool: "session.lock" },
  ]);
  assert.equal(good.ok, true);
  assert.deepEqual(good.steps, [
    { tool: "sound.set_mute", on: true },
    { tool: "temp.clean" },
    { tool: "session.lock" },
  ]);
});

test("names are short and plain", () => {
  assert.equal(checkName("Quiet mode"), "Quiet mode");
  assert.equal(checkName("  Study-time 2 "), "Study-time 2");
  for (const name of [
    "",
    " ",
    "x".repeat(41),
    "C:\\Windows",
    "a\u0000b",
    "rm -rf /;",
    "<b>",
    5,
  ])
    assert.equal(checkName(name), null, String(name));
});

test("typed words make, change and delete a playbook; run words name one", () => {
  assert.deepEqual(
    playbookCommand("new playbook Quiet time: mute, mic off, volume 20"),
    {
      act: "new",
      name: "Quiet time",
      phrases: ["mute", "mic off", "volume 20"],
    },
  );
  assert.deepEqual(
    playbookCommand("Edit playbook Quiet time: unmute then volume 50"),
    { act: "edit", name: "Quiet time", phrases: ["unmute", "volume 50"] },
  );
  assert.deepEqual(playbookCommand("delete playbook Quiet time"), {
    act: "delete",
    name: "Quiet time",
  });
  assert.equal(playbookCommand("make a playbook"), undefined);
  assert.equal(playbookCommand("new playbook: mute"), undefined);
  assert.equal(playbookCommand("what's using my memory"), undefined);
  assert.deepEqual(playbookRun("run playbook Quiet mode"), {
    name: "Quiet mode",
  });
  assert.deepEqual(playbookRun("run the free up space playbook"), {
    name: "free up space",
  });
  assert.equal(playbookRun("run notepad"), undefined);
});

test("a step comes only from the fixed phrases and lands on the short list", () => {
  const cases = {
    mute: { tool: "sound.set_mute", on: true },
    unmute: { tool: "sound.set_mute", on: false },
    "mic off": { tool: "sound.set_mic_mute", on: true },
    "mute my mic": { tool: "sound.set_mic_mute", on: true },
    "volume 20": { tool: "sound.set_volume", level: 20 },
    "brightness 40": { tool: "display.set_brightness", level: 40 },
    "wifi off": { tool: "network.set_wifi", on: false },
    "bluetooth on": { tool: "bluetooth.set_radio", on: true },
    "power saver": { tool: "power.set_plan", plan: "saver" },
    "clean temp files": { tool: "temp.clean" },
    "empty the recycle bin": { tool: "recyclebin.empty" },
    "disk space": { tool: "device.disks" },
    battery: { tool: "device.battery" },
    lock: { tool: "session.lock" },
  };
  for (const [phrase, step] of Object.entries(cases))
    assert.deepEqual(stepFrom(phrase), step, phrase);
  for (const phrase of [
    "connect to wifi Home Net",
    "forget wifi Home Net",
    "close chrome",
    "force quit chrome",
    "restart my computer",
    "shut down the pc",
    "sign out",
    "put the computer to sleep",
    "open cmd",
    "run powershell Remove-Item C:\\",
    "turn off windows defender",
    "turn off the firewall",
    "set resolution to 800 by 600",
    "undo that change",
    "open bluetooth settings",
    "turn on night light",
    "x".repeat(300),
  ])
    assert.equal(stepFrom(phrase), null, phrase);
});

test("each step is said in SkyFall's own words", () => {
  assert.equal(
    describeStep({ tool: "sound.set_volume", level: 20 }, tr),
    "Set the volume to 20%",
  );
  assert.equal(
    describeStep({ tool: "sound.set_mute", on: true }, tr),
    "Turn sound mute on",
  );
  assert.equal(
    describeStep({ tool: "temp.clean" }, tr),
    "Clean temporary files (shown first)",
  );
  assert.equal(
    describeStep({ tool: "power.set_plan", plan: "saver" }, tr),
    "Switch to the Power saver power plan",
  );
  for (const tool of Object.keys(stepTools))
    assert.equal(
      typeof describeStep(
        {
          tool,
          ...({
            level: { level: 5 },
            on: { on: false },
            plan: { plan: "balanced" },
          }[stepTools[tool].arg] ?? {}),
        },
        tr,
      ),
      "string",
    );
});

test("only the person's typed words save or change a playbook; built-ins can't be changed", (t) => {
  const { store: s } = store(t);
  const books = createPlaybooks({ store: s });
  const steps = ["mute", "mic off", "volume 20"];
  for (const origin of [undefined, "model", "screen", "voice", "file"])
    assert.deepEqual(books.save({ name: "Quiet", phrases: steps, origin }), {
      ok: false,
      reason: "origin",
    });
  assert.equal(s.list("playbooks").length, 0);
  const saved = books.save({ name: "Quiet", phrases: steps, origin: "typed" });
  assert.equal(saved.ok, true);
  assert.equal(saved.count, 3);
  const [record] = s.list("playbooks");
  assert.equal(record.name, "Quiet");
  assert.deepEqual(record.steps, [
    { tool: "sound.set_mute", on: true },
    { tool: "sound.set_mic_mute", on: true },
    { tool: "sound.set_volume", level: 20 },
  ]);
  // The same name, any case, and a built-in's name are taken.
  assert.equal(
    books.save({ name: "quiet", phrases: ["mute"], origin: "typed" }).reason,
    "taken",
  );
  assert.equal(
    books.save({ name: "Quiet mode", phrases: ["mute"], origin: "typed" })
      .reason,
    "taken",
  );
  // An unknown step saves nothing and names the words.
  assert.deepEqual(
    books.save({
      name: "Bad",
      phrases: ["mute", "send my files"],
      origin: "typed",
    }),
    { ok: false, reason: "step", phrase: "send my files" },
  );
  // Edit replaces the steps of the person's own; a built-in refuses.
  assert.equal(
    books.edit({ name: "QUIET", phrases: ["unmute"], origin: "typed" }).ok,
    true,
  );
  assert.deepEqual(s.list("playbooks")[0].steps, [
    { tool: "sound.set_mute", on: false },
  ]);
  assert.equal(
    books.edit({ name: "Quiet mode", phrases: ["mute"], origin: "typed" })
      .reason,
    "builtin",
  );
  assert.equal(
    books.edit({ name: "Quiet", phrases: ["mute"], origin: "model" }).reason,
    "origin",
  );
  assert.equal(
    books.remove("builtin-quiet-mode", { origin: "owner" }).ok,
    false,
  );
  assert.equal(books.remove(record.id, { origin: "model" }).ok, false);
  assert.equal(books.remove(record.id, { origin: "owner" }).ok, true);
  assert.equal(s.list("playbooks").length, 0);
});

test("a stored playbook that no longer checks out is not offered", (t) => {
  const { store: s } = store(t);
  s.add("playbooks", {
    name: "Tampered",
    steps: [{ tool: "power.restart" }],
  });
  s.add("playbooks", { name: "Fine", steps: [{ tool: "device.cpu" }] });
  const books = createPlaybooks({ store: s });
  const names = books.list().map((b) => b.name);
  assert.ok(names.includes("Fine"));
  assert.ok(!names.includes("Tampered"));
  // The store itself refuses a step with a free-text field.
  assert.equal(
    s.add("playbooks", {
      name: "Words",
      steps: [{ tool: "device.cpu", text: "hello" }],
    }).ok,
    false,
  );
});

function runner({ confirm = true, results = {} } = {}) {
  const log = { asked: [], calls: [] };
  const answer = (call) => {
    log.calls.push(call);
    const result = results[call.tool];
    return typeof result === "function"
      ? result(call)
      : (result ?? { text: call.tool + " done.", outcome: "done" });
  };
  return {
    log,
    options: {
      tr,
      confirm: async (words) => {
        log.asked.push(words);
        return typeof confirm === "function" ? confirm(words) : confirm;
      },
      read: async (call) => answer(call),
      change: async (call) => answer(call),
      second: async (call) => answer(call),
    },
  };
}
const quiet = {
  id: "x",
  name: "Quiet",
  steps: [
    { tool: "sound.set_mute", on: true },
    { tool: "temp.clean" },
    { tool: "device.disks" },
  ],
};

test("a run shows the whole list once, in SkyFall's words, before any step", async () => {
  const r = runner();
  const done = await runPlaybook(quiet, r.options);
  assert.equal(r.log.asked.length, 1);
  assert.equal(r.log.asked[0].title, "Run “Quiet”?");
  assert.equal(
    r.log.asked[0].details,
    "1. Turn sound mute on\n2. Clean temporary files (shown first)\n3. Check disk space\nSteps that show things first still ask before they run.",
  );
  assert.equal(r.log.asked[0].no, "Don’t run");
  assert.deepEqual(r.log.calls, [
    { tool: "sound.set_mute", args: { on: true } },
    { tool: "temp.clean", args: {} },
    { tool: "device.disks", args: {} },
  ]);
  assert.equal(done.outcome, "done");
  assert.match(done.text, /^“Quiet”: 3 of 3 steps done\./);
});

test("a no, a closed window or Stop before the run changes nothing", async () => {
  const r = runner({ confirm: false });
  const done = await runPlaybook(quiet, r.options);
  assert.deepEqual(r.log.calls, []);
  assert.equal(done.text, "“Quiet” didn’t run. Nothing changed.");
  const stopped = new AbortController();
  const s = runner({
    confirm: () => {
      stopped.abort();
      return true;
    },
  });
  await runPlaybook(quiet, { ...s.options, signal: stopped.signal });
  assert.deepEqual(s.log.calls, []);
});

test("a step that doesn't happen ends the run: nothing after it, nothing tried again", async () => {
  const r = runner({
    results: {
      "temp.clean": { text: "Not changed.", outcome: "refused" },
    },
  });
  const done = await runPlaybook(quiet, r.options);
  assert.deepEqual(
    r.log.calls.map((c) => c.tool),
    ["sound.set_mute", "temp.clean"],
  );
  assert.equal(done.outcome, "stopped");
  assert.equal(
    done.text,
    "Stopped at step 2 of 3: Not changed. Step 3 didn’t run.",
  );
  // Stop during a step: what it said is null, and nothing else runs.
  const halt = new AbortController();
  const s = runner({
    results: {
      "sound.set_mute": () => {
        halt.abort();
        return { text: null, outcome: "refused" };
      },
    },
  });
  const ended = await runPlaybook(quiet, { ...s.options, signal: halt.signal });
  assert.equal(s.log.calls.length, 1);
  assert.equal(ended.text, "Stopped at step 1 of 3. Steps 2 to 3 didn’t run.");
});

test("each tier goes its own way: reads read, Tier 1 changes, Tier 2 shows first", async () => {
  const seen = [];
  const r = runner();
  r.options.read = async (call) => (
    seen.push(["read", call.tool]),
    { text: "R.", outcome: "done" }
  );
  r.options.change = async (call) => (
    seen.push(["change", call.tool]),
    { text: "C.", outcome: "done" }
  );
  r.options.second = async (call) => (
    seen.push(["second", call.tool]),
    { text: "S.", outcome: "done" }
  );
  await runPlaybook(quiet, r.options);
  assert.deepEqual(seen, [
    ["change", "sound.set_mute"],
    ["second", "temp.clean"],
    ["read", "device.disks"],
  ]);
});

test("an unknown or broken playbook never asks and never runs", async () => {
  const r = runner();
  assert.match(
    (await runPlaybook(null, r.options)).text,
    /no playbook with that name/,
  );
  await runPlaybook(
    { id: "y", name: "Bad", steps: [{ tool: "power.restart" }] },
    r.options,
  );
  assert.equal(r.log.asked.length, 0);
  assert.equal(r.log.calls.length, 0);
});
