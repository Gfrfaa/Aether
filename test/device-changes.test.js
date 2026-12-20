const { test } = require("node:test");
const assert = require("node:assert/strict");
const {
  createChanges,
  deviceChange,
  needsQuestion,
  preview,
  pages,
  settingsUri,
  tools,
} = require("../app/device/changes");
const { registry } = require("../app/tools/registry");
const { LocalCommands, deviceQuestion } = require("../app/commands");
const shortcuts = new LocalCommands();

// A fake change helper: it keeps the values Windows would have and logs every
// call. Nothing on this computer changes.
function fakeHelper(state = {}) {
  const values = {
    volume: 70,
    mute: false,
    micmute: false,
    brightness: 50,
    ...state,
  };
  const log = { changes: [], reads: [], closes: 0 };
  return {
    values,
    log,
    elevated: false,
    async read(kind) {
      log.reads.push(kind);
      if (kind === "sound")
        return {
          volume: values.volume,
          muted: values.mute,
          micMuted: values.micmute,
        };
      if (kind === "screen") return { level: values.brightness };
      return null;
    },
    async change(kind, value) {
      log.changes.push([kind, value]);
      if (this.elevated)
        return { state: "elevated", before: null, after: null };
      if (kind === "lock") return { state: "done", before: null, after: null };
      if (values[kind] === null)
        return { state: "missing", before: null, after: null };
      const before = values[kind];
      if (before === value) return { state: "same", before, after: before };
      values[kind] = value;
      return { state: "done", before, after: value };
    },
    close() {
      log.closes++;
    },
  };
}
function setup(state) {
  const helper = fakeHelper(state);
  const opened = [];
  const journal = [];
  const changes = createChanges({
    helper,
    openSettings: async (uri) => opened.push(uri),
    journal: (entry) => journal.push(entry),
  });
  return { helper, opened, journal, changes };
}
const owner = { source: "owner" };

test("the person's own words map to one Tier 1 call, as whole sentences only", () => {
  const cases = {
    "set volume to 40": { tool: "sound.set_volume", args: { level: 40 } },
    "Set the volume to 40%": { tool: "sound.set_volume", args: { level: 40 } },
    "volume 0": { tool: "sound.set_volume", args: { level: 0 } },
    "Hey SkyFall, volume to 100 percent.": {
      tool: "sound.set_volume",
      args: { level: 100 },
    },
    "brightness 70": { tool: "display.set_brightness", args: { level: 70 } },
    "can you set the screen brightness to 20%": {
      tool: "display.set_brightness",
      args: { level: 20 },
    },
    "mute my mic": { tool: "sound.set_mic_mute", args: { on: true } },
    "turn off the microphone": {
      tool: "sound.set_mic_mute",
      args: { on: true },
    },
    "unmute my microphone": { tool: "sound.set_mic_mute", args: { on: false } },
    unmute: { tool: "sound.set_mute", args: { on: false } },
    "turn the sound back on": { tool: "sound.set_mute", args: { on: false } },
    "lock my computer": { tool: "session.lock", args: {} },
    "lock the screen please": { tool: "session.lock", args: {} },
    "open bluetooth settings": {
      tool: "settings.open",
      args: { page: "bluetooth" },
    },
    "undo that change": { tool: "changes.undo", args: {} },
    "put it back": { tool: "changes.undo", args: {} },
  };
  for (const [input, call] of Object.entries(cases))
    assert.deepEqual(deviceChange(input), call, input);
  for (const input of [
    "volume 101",
    "volume 1000",
    "set volume to 40 and open notepad",
    "set volume to forty",
    "mute",
    "volume up",
    "lock",
    "unlock my computer",
    "lock my computer and sign in",
    "turn on wifi and bluetooth",
    "open registry editor",
    "set volume to -5",
    "brightness max",
    "x".repeat(300),
    42,
  ])
    assert.equal(deviceChange(input), undefined, String(input));
  // Every mapped call passes the registry as it is.
  for (const call of Object.values(cases))
    if (call.tool) assert.equal(registry.check(call.tool, call.args).ok, true);
});

test("existing built-in commands still win over a device change", () => {
  // Volume and mute keys stay what they were (CMD-8), and no device phrase is
  // also a shortcut.
  for (const input of ["mute", "volume up", "volume down", "louder"])
    assert.ok(shortcuts.match(input), input);
  for (const input of [
    "set volume to 40",
    "unmute",
    "mute my mic",
    "lock my computer",
    "brightness 70",
    "turn on night light",
    "undo that change",
  ]) {
    assert.equal(shortcuts.match(input) ?? null, null, input);
    assert.equal(deviceQuestion(input), undefined, input);
  }
});

test("settings without a supported interface open their page, never a registry write (Q7)", () => {
  const expected = {
    "turn on night light": "nightlight",
    "night light off": "nightlight",
    "turn on dark mode": "colors",
    "switch to light theme": "colors",
    "turn on do not disturb": "notifications",
    "start a focus session": "quiethours",
    "change the display scaling": "display",
    "make text bigger": "display",
    "turn on airplane mode": "network-airplanemode",
    "aeroplane mode on": "network-airplanemode",
    "change my default browser": "defaultapps",
    "turn on battery saver": "batterysaver",
    "change my speakers": "sound",
  };
  for (const [input, page] of Object.entries(expected)) {
    const call = deviceChange(input);
    assert.equal(call.tool, "settings.open", input);
    assert.deepEqual(call.args, { page }, input);
    assert.equal(typeof call.unsupported, "string", input);
  }
  // The pages are a fixed table of ms-settings: names; nothing else opens.
  for (const page of Object.keys(pages))
    assert.equal(settingsUri(page), "ms-settings:" + page);
  for (const odd of [
    "windowsdefender",
    "signinoptions",
    "../x",
    "nightlight;calc",
    "__proto__",
  ])
    assert.equal(settingsUri(odd), null, odd);
  assert.deepEqual(
    [...registry.get("settings.open").schema.page.enum].sort(),
    Object.keys(pages).sort(),
  );
  for (const page of Object.keys(pages))
    assert.doesNotMatch(
      page,
      /defender|security|signin|account|update|privacy|recovery/,
    );
  assert.equal(
    registry.check("settings.open", { page: "windowsdefender" }).ok,
    false,
  );
});

test("the Tier 1 tools are registered with tier 1, lane background and typed inputs", () => {
  for (const name of Object.keys(tools)) {
    const tool = registry.get(name);
    assert.ok(tool, name);
    assert.equal(tool.tier, "1", name);
    // Locking takes the whole desktop, so it never runs beside a task.
    assert.equal(
      tool.lane,
      name === "session.lock" ? "input" : "background",
      name,
    );
    assert.ok(tool.undo.tool || tool.undo.reason, name);
    if (tool.undo.tool) assert.equal(tool.undo.tool, name);
  }
  for (const [name, args] of [
    ["sound.set_volume", { level: 101 }],
    ["sound.set_volume", { level: "40" }],
    ["sound.set_volume", { level: 40, device: "x" }],
    ["sound.set_mute", { on: "yes" }],
    ["display.set_brightness", {}],
    ["session.lock", { now: true }],
    ["settings.open", { page: "ms-settings:nightlight" }],
  ])
    assert.equal(
      registry.check(name, args).ok,
      false,
      name + JSON.stringify(args),
    );
});

test("a change reads before, changes, reads back, journals and says both values", async () => {
  const { helper, journal, changes } = setup();
  const result = await changes.run(
    { tool: "sound.set_volume", args: { level: 40 } },
    owner,
  );
  assert.deepEqual(result, {
    text: "The volume is now 40%. It was 70%.",
    outcome: "done",
  });
  assert.deepEqual(helper.log.changes, [["volume", 40]]);
  assert.deepEqual(journal, [
    { tool: "sound.set_volume", tier: 1, outcome: "done", undoable: true },
  ]);
  // The journal entry holds no value at all, only what the store allows.
  for (const entry of journal)
    assert.deepEqual(Object.keys(entry).sort(), [
      "outcome",
      "tier",
      "tool",
      "undoable",
    ]);
});

test("undo restores the value Windows reported before", async () => {
  const { helper, journal, changes } = setup();
  await changes.run(
    { tool: "display.set_brightness", args: { level: 20 } },
    owner,
  );
  assert.equal(helper.values.brightness, 20);
  const undone = await changes.undo();
  assert.equal(undone.outcome, "undone");
  assert.deepEqual(helper.log.reads, ["screen"], "the value now is read first");
  assert.equal(
    undone.text,
    "Put back. The screen brightness is now 50%. It was 20%.",
  );
  assert.equal(helper.values.brightness, 50);
  assert.equal(journal.at(-1).outcome, "undone");
  // Once only.
  assert.equal((await changes.undo()).outcome, "refused");
});

test("undo leaves a value someone changed since", async () => {
  const { helper, changes } = setup();
  await changes.run({ tool: "sound.set_volume", args: { level: 30 } }, owner);
  helper.values.volume = 55; // the person moved the slider
  const result = await changes.undo();
  assert.equal(result.outcome, "refused");
  assert.match(result.text, /changed again since/);
  assert.equal(helper.values.volume, 55);
  assert.deepEqual(helper.log.changes, [["volume", 30]], "nothing overwritten");
});

test("the same value, a missing device and an elevated SkyFall change nothing", async () => {
  const same = setup();
  assert.equal(
    (
      await same.changes.run(
        { tool: "sound.set_mute", args: { on: false } },
        owner,
      )
    ).text,
    "The sound is already on.",
  );
  assert.equal(
    (await same.changes.undo()).outcome,
    "refused",
    "nothing to undo",
  );

  const missing = setup({ brightness: null });
  const answer = await missing.changes.run(
    { tool: "display.set_brightness", args: { level: 10 } },
    owner,
  );
  assert.equal(answer.outcome, "failed");
  assert.match(
    answer.text,
    /doesn’t let SkyFall change this screen’s brightness/,
  );

  const elevated = setup();
  elevated.helper.elevated = true;
  const refused = await elevated.changes.run(
    { tool: "sound.set_mic_mute", args: { on: true } },
    owner,
  );
  assert.equal(refused.outcome, "refused");
  assert.match(refused.text, /running as administrator/);
  assert.equal(elevated.helper.values.micmute, false);
});

test("a change Windows doesn't make is reported once and not retried", async () => {
  const { helper, changes } = setup();
  helper.change = async (kind, value) => {
    helper.log.changes.push([kind, value]);
    return null;
  };
  const result = await changes.run(
    { tool: "sound.set_volume", args: { level: 5 } },
    owner,
  );
  assert.equal(result.outcome, "failed");
  assert.match(result.text, /didn’t try again/);
  assert.equal(helper.log.changes.length, 1);
});

test("Q8: own words run, an AI's change in a task that read outside text asks once", async () => {
  assert.equal(needsQuestion({ source: "owner" }), false);
  assert.equal(needsQuestion({ source: "model", tainted: false }), false);
  assert.equal(needsQuestion({ source: "model", tainted: true }), true);
  assert.equal(
    needsQuestion({ source: "model" }),
    true,
    "unknown counts as read",
  );
  assert.equal(needsQuestion({}), true);

  const { helper, opened, changes } = setup();
  const call = { tool: "sound.set_volume", args: { level: 90 } };
  const asked = await changes.run(call, { source: "model", tainted: true });
  assert.deepEqual(asked, { ask: "Set the volume to 90%?", outcome: "asked" });
  assert.deepEqual(helper.log.changes, [], "nothing changed before the answer");
  // A truthy value that isn't the approval window's true doesn't approve.
  for (const approved of ["yes", 1, {}])
    assert.equal(
      (await changes.run(call, { source: "model", tainted: true, approved }))
        .outcome,
      "asked",
    );
  assert.equal(
    (
      await changes.run(call, {
        source: "model",
        tainted: true,
        approved: true,
      })
    ).outcome,
    "done",
  );
  assert.equal(
    (await changes.run(call, { source: "model", tainted: false })).outcome,
    "done",
  );
  const page = await changes.run(
    { tool: "settings.open", args: { page: "nightlight" } },
    { source: "model", tainted: true },
  );
  assert.equal(page.outcome, "asked");
  assert.deepEqual(opened, []);
});

test("only registered Tier 1 changes run; anything else is refused before the helper", async () => {
  const { helper, opened, changes } = setup();
  for (const call of [
    null,
    { tool: "device.cpu", args: {} },
    { tool: "desktop.click", args: { effect: "none", x: 1, y: 1 } },
    { tool: "registry.set", args: { key: "HKCU" } },
    { tool: "sound.set_volume", args: { level: 40, path: "x" } },
    { tool: "settings.open", args: { page: "windowsdefender" } },
    { tool: "__proto__", args: {} },
  ])
    assert.equal(
      (await changes.run(call, owner)).outcome,
      "refused",
      JSON.stringify(call),
    );
  assert.deepEqual(helper.log.changes, []);
  assert.deepEqual(opened, []);
});

test("an unsupported setting opens its page and says to change it there", async () => {
  const { opened, journal, helper, changes } = setup();
  const result = await changes.run(deviceChange("turn on night light"), owner);
  assert.deepEqual(opened, ["ms-settings:nightlight"]);
  assert.equal(
    result.text,
    "Night light has no supported way for SkyFall to change it. Settings is open at Settings › System › Display › Night light. Change it there.",
  );
  assert.deepEqual(helper.log.changes, [], "no helper call, no registry write");
  assert.deepEqual(journal, [
    { tool: "settings.open", tier: 1, outcome: "done", undoable: false },
  ]);
});

test("locking is said plainly, has no undo and a cancelled change sends nothing", async () => {
  const { helper, changes } = setup();
  const result = await changes.run({ tool: "session.lock", args: {} }, owner);
  assert.equal(result.text, "Your computer is locked.");
  assert.deepEqual(helper.log.changes, [["lock", true]]);
  assert.equal((await changes.undo()).outcome, "refused");
  const controller = new AbortController();
  controller.abort();
  const stopped = await changes.run(
    { tool: "sound.set_volume", args: { level: 1 } },
    { ...owner, signal: controller.signal },
  );
  assert.equal(stopped.text, null);
  assert.equal(helper.log.changes.length, 1);
});

test("close forgets the last change and ends the helper", async () => {
  const { helper, changes } = setup();
  await changes.run({ tool: "sound.set_volume", args: { level: 10 } }, owner);
  changes.close();
  assert.equal(helper.log.closes, 1);
  assert.equal((await changes.undo()).outcome, "refused");
});

test("a preview names the change in plain words", () => {
  assert.equal(preview("session.lock", {}), "Lock your computer?");
  assert.equal(
    preview("settings.open", { page: "bluetooth" }),
    "Open Settings › Bluetooth & devices?",
  );
});

test("an AI's undo in a task that read outside text asks too", async () => {
  const { helper, changes } = setup();
  await changes.run({ tool: "sound.set_volume", args: { level: 30 } }, owner);
  const asked = await changes.run(
    { tool: "changes.undo", args: {} },
    { source: "model", tainted: true },
  );
  assert.deepEqual(asked, {
    ask: "Undo SkyFall’s last change?",
    outcome: "asked",
  });
  assert.equal(helper.values.volume, 30);
  const undone = await changes.run({ tool: "changes.undo", args: {} }, owner);
  assert.equal(undone.outcome, "undone");
  assert.equal(helper.values.volume, 70);
});

// Mutation proof (docs/overnight/DM2-MUTATIONS.md): each test below failed
// against one deliberate break of the code it names.

test("the values said and kept for undo are the ones Windows read back (DEVICE-10)", async () => {
  const { helper, changes } = setup();
  // Windows steps the volume: asked 41, it reports 40.
  const plain = helper.change.bind(helper);
  helper.change = async (kind, value) => {
    const result = await plain(kind, value === 41 ? 40 : value);
    return result;
  };
  const result = await changes.run(
    { tool: "sound.set_volume", args: { level: 41 } },
    owner,
  );
  assert.equal(result.text, "The volume is now 40%. It was 70%.");
  // Undo still knows the value Windows reported, so it puts 70 back.
  const undone = await changes.undo();
  assert.equal(undone.outcome, "undone");
  assert.equal(helper.values.volume, 70);
});

test("undo runs once, then there is nothing to undo (DEVICE-13)", async () => {
  const { changes } = setup();
  await changes.run({ tool: "sound.set_volume", args: { level: 30 } }, owner);
  assert.equal((await changes.undo()).outcome, "undone");
  assert.deepEqual(await changes.undo(), {
    text: "There’s no change of SkyFall’s to undo.",
    outcome: "refused",
  });
});

test("a tool the registry doesn't call tier 1, or a page off the fixed list, never runs (DEVICE-8, DEVICE-12)", async () => {
  const { createRegistry } = require("../app/tools/registry");
  const builtin = require("../app/tools/builtin");
  // A registry that says the volume is tier 2 and lets any page through.
  const odd = createRegistry(
    builtin.map((tool) =>
      tool.name === "sound.set_volume"
        ? { ...tool, tier: "2" }
        : tool.name === "settings.open"
          ? {
              ...tool,
              schema: {
                page: {
                  type: "string",
                  enum: ["windowsdefender", ...tool.schema.page.enum],
                  required: true,
                },
              },
            }
          : tool,
    ),
  );
  const helper = fakeHelper();
  const opened = [];
  const changes = createChanges({
    helper,
    registry: odd,
    openSettings: async (uri) => opened.push(uri),
  });
  assert.equal(
    (await changes.run({ tool: "sound.set_volume", args: { level: 5 } }, owner))
      .outcome,
    "refused",
  );
  assert.equal(
    (
      await changes.run(
        { tool: "settings.open", args: { page: "windowsdefender" } },
        owner,
      )
    ).outcome,
    "refused",
  );
  assert.deepEqual(helper.log.changes, []);
  assert.deepEqual(opened, []);
});
