const { test } = require("node:test");
const assert = require("node:assert/strict");
const {
  createChanges,
  deviceChange,
  fitting,
  needsQuestion,
  preview,
  tools,
} = require("../app/device/changes");
const { registry } = require("../app/tools/registry");
const { LocalCommands, deviceQuestion } = require("../app/commands");
const shortcuts = new LocalCommands();

// A fake change helper for the DM2b kinds. Nothing on this computer changes.
function fakeHelper(state = {}) {
  const values = {
    volume: 70,
    mute: false,
    micmute: false,
    brightness: 50,
    wifi: true,
    bluetooth: false,
    hotspot: false,
    plan: "balanced",
    projection: "internal",
    resolution: { width: 2560, height: 1600 },
    refresh: 120,
    ...state,
  };
  const saved = ["Home Net", "Office"];
  const log = { changes: [], reads: [], closes: 0 };
  return {
    values,
    log,
    unlisted: [],
    async read(kind) {
      log.reads.push(kind);
      if (kind === "sound")
        return {
          volume: values.volume,
          muted: values.mute,
          micMuted: values.micmute,
        };
      if (kind === "screen") return { level: values.brightness };
      if (kind === "radios")
        return { wifi: values.wifi, bluetooth: values.bluetooth };
      if (kind === "tethering") return { on: values.hotspot };
      if (kind === "power") return { plan: values.plan };
      if (kind === "display")
        return {
          width: values.resolution?.width ?? null,
          height: values.resolution?.height ?? null,
          hz: values.refresh,
          projection: values.projection,
        };
      return null;
    },
    async change(kind, value) {
      log.changes.push([kind, value]);
      if (kind === "keepdisplay")
        return { state: "done", before: null, after: null };
      if (kind === "wificonnect")
        return {
          state: saved.includes(value) ? "done" : "missing",
          before: null,
          after: null,
        };
      if (values[kind] === null)
        return { state: "unsupported", before: null, after: null };
      if (this.unlisted.includes(JSON.stringify(value)))
        return { state: "unlisted", before: values[kind], after: null };
      const before = values[kind];
      if (JSON.stringify(before) === JSON.stringify(value))
        return { state: "same", before, after: before };
      values[kind] = value;
      return { state: "done", before, after: value };
    },
    close() {
      log.closes++;
    },
  };
}
function fakeJournal() {
  const entries = [];
  let n = 0;
  return {
    entries,
    intend({ tool, tier }) {
      const id = String(++n);
      entries.push({ id, tool, tier, outcome: "intended" });
      return id;
    },
    finish(intent, { outcome, undoable = false }) {
      const { tool, tier } = entries.find((e) => e.id === intent);
      entries.push({ tool, tier, outcome, undoable, intent });
    },
  };
}
function setup(state, { keep } = {}) {
  const helper = fakeHelper(state);
  const opened = [];
  const asked = [];
  const journal = fakeJournal();
  const changes = createChanges({
    helper,
    openSettings: async (uri) => opened.push(uri),
    journal,
    // The keep-or-revert question: what it said, and the answer.
    confirm: async (question) => {
      asked.push(question);
      return typeof keep === "function" ? keep(question) : keep === true;
    },
  });
  return { helper, opened, asked, journal, changes };
}
const owner = { source: "owner" };

test("DM2b: the person's own words map to one Tier 1 call", () => {
  const cases = {
    "turn off wifi": { tool: "network.set_wifi", args: { on: false } },
    "turn on the Wi-Fi": { tool: "network.set_wifi", args: { on: true } },
    "wifi off": { tool: "network.set_wifi", args: { on: false } },
    "turn bluetooth on": { tool: "bluetooth.set_radio", args: { on: true } },
    "bluetooth off": { tool: "bluetooth.set_radio", args: { on: false } },
    "turn on mobile hotspot": {
      tool: "network.set_hotspot",
      args: { on: true },
    },
    "hotspot off": { tool: "network.set_hotspot", args: { on: false } },
    "switch to the balanced power plan": {
      tool: "power.set_plan",
      args: { plan: "balanced" },
    },
    "use the high performance power plan": {
      tool: "power.set_plan",
      args: { plan: "performance" },
    },
    "power saver plan": { tool: "power.set_plan", args: { plan: "saver" } },
    "extend my display": {
      tool: "display.set_projection",
      args: { mode: "extend" },
    },
    "duplicate my screen": {
      tool: "display.set_projection",
      args: { mode: "clone" },
    },
    "pc screen only": {
      tool: "display.set_projection",
      args: { mode: "internal" },
    },
    "second screen only": {
      tool: "display.set_projection",
      args: { mode: "external" },
    },
    "set resolution to 1920 by 1080": {
      tool: "display.set_resolution",
      args: { width: 1920, height: 1080 },
    },
    "resolution 1280x720": {
      tool: "display.set_resolution",
      args: { width: 1280, height: 720 },
    },
    "set the refresh rate to 120 hz": {
      tool: "display.set_refresh",
      args: { hz: 120 },
    },
    "refresh rate 60": { tool: "display.set_refresh", args: { hz: 60 } },
    "connect to wifi Home Net": {
      tool: "network.connect_wifi",
      args: { name: "Home Net" },
    },
    "Connect to the Wi-Fi network Office.": {
      tool: "network.connect_wifi",
      args: { name: "Office" },
    },
  };
  for (const [input, call] of Object.entries(cases)) {
    assert.deepEqual(deviceChange(input), call, input);
    assert.equal(registry.check(call.tool, call.args).ok, true, input);
  }
  for (const input of [
    "turn off wifi and open notepad",
    "set resolution to 99999 by 1080",
    "set resolution to 1920",
    "refresh rate 1000",
    "connect to wifi " + "x".repeat(40),
    "connect to wifi",
    "use the ultimate power plan",
    "extend",
    "forget wifi Home Net",
  ])
    assert.equal(deviceChange(input), undefined, input);
  // Connecting a Bluetooth device has no supported interface here (Q7).
  const pair = deviceChange("connect my headphones");
  assert.equal(pair.tool, "settings.open");
  assert.deepEqual(pair.args, { page: "bluetooth" });
  assert.equal(typeof pair.unsupported, "string");
  // Shortcuts and device questions still win, and nothing here is also one.
  for (const input of Object.keys(cases)) {
    assert.equal(shortcuts.match(input) ?? null, null, input);
    assert.equal(deviceQuestion(input), undefined, input);
  }
});

test("DM2b: Hindi and Hinglish phrases match whole, only when the language is automatic or Hindi (DEVICE-4)", () => {
  const cases = {
    "volume 40 karo": { tool: "sound.set_volume", args: { level: 40 } },
    "awaaz 30 kar do": { tool: "sound.set_volume", args: { level: 30 } },
    "आवाज़ 40 करो": { tool: "sound.set_volume", args: { level: 40 } },
    "brightness 60 karo": {
      tool: "display.set_brightness",
      args: { level: 60 },
    },
    "ब्राइटनेस 60 करो": {
      tool: "display.set_brightness",
      args: { level: 60 },
    },
    "mic band karo": { tool: "sound.set_mic_mute", args: { on: true } },
    "माइक बंद करो": { tool: "sound.set_mic_mute", args: { on: true } },
    "mic chalu karo": { tool: "sound.set_mic_mute", args: { on: false } },
    "wifi band karo": { tool: "network.set_wifi", args: { on: false } },
    "वाईफाई चालू करो": { tool: "network.set_wifi", args: { on: true } },
    "bluetooth chalu karo": {
      tool: "bluetooth.set_radio",
      args: { on: true },
    },
    "ब्लूटूथ बंद करो": { tool: "bluetooth.set_radio", args: { on: false } },
    "hotspot chalu karo": { tool: "network.set_hotspot", args: { on: true } },
    "computer lock karo": { tool: "session.lock", args: {} },
    "कंप्यूटर लॉक करो": { tool: "session.lock", args: {} },
    "wapas karo": { tool: "changes.undo", args: {} },
  };
  for (const [input, call] of Object.entries(cases)) {
    assert.deepEqual(deviceChange(input, "auto"), call, input);
    assert.deepEqual(deviceChange(input, "hi"), call, input);
    assert.equal(deviceChange(input, "en"), undefined, input);
    assert.equal(shortcuts.match(input, "auto") ?? null, null, input);
  }
  for (const input of [
    "volume 400 karo",
    "wifi band karo aur notepad kholo",
    "mic band",
  ])
    assert.equal(deviceChange(input, "auto"), undefined, input);
});

test("DM2b: the new tools are registered at tier 1 with typed inputs only", () => {
  const expected = {
    "network.set_wifi": ["on"],
    "bluetooth.set_radio": ["on"],
    "network.set_hotspot": ["on"],
    "power.set_plan": ["plan"],
    "display.set_projection": ["mode"],
    "display.set_resolution": ["height", "width"],
    "display.set_refresh": ["hz"],
    "network.connect_wifi": ["name"],
  };
  for (const [name, keys] of Object.entries(expected)) {
    const tool = registry.get(name);
    assert.ok(tool && Object.hasOwn(tools, name), name);
    assert.equal(tool.tier, "1", name);
    assert.equal(tool.lane, "background", name);
    assert.deepEqual(Object.keys(tool.schema).sort(), keys, name);
  }
  for (const [name, args] of [
    ["power.set_plan", { plan: "ultimate" }],
    ["display.set_projection", { mode: "mirror" }],
    ["display.set_resolution", { width: 1920 }],
    ["display.set_resolution", { width: 100, height: 100 }],
    ["display.set_refresh", { hz: 1000 }],
    ["network.connect_wifi", { name: "" }],
    ["network.connect_wifi", { name: "x".repeat(33) }],
    ["network.connect_wifi", { name: "a\u0000b" }],
    ["network.connect_wifi", { name: "a\u202eb" }],
    ["network.set_wifi", { on: "off" }],
  ])
    assert.equal(
      registry.check(name, args).ok && fitting(tools[name], args),
      false,
      name + JSON.stringify(args),
    );
});

test("DM2b: a radio change reads before, changes, reads back and can be undone", async () => {
  const { helper, journal, changes } = setup();
  const off = await changes.run(
    { tool: "network.set_wifi", args: { on: false } },
    owner,
  );
  assert.deepEqual(off, { text: "Wi-Fi is off.", outcome: "done" });
  assert.deepEqual(helper.log.changes, [["wifi", false]]);
  assert.deepEqual(
    journal.entries.map(({ outcome, undoable }) => [outcome, undoable]),
    [
      ["intended", undefined],
      ["done", true],
    ],
  );
  const undone = await changes.undo();
  assert.equal(undone.outcome, "undone");
  assert.equal(helper.values.wifi, true);
  assert.equal(undone.text, "Put back. Wi-Fi is on.");
});

test("DM2b: without a supported interface the change opens its Settings page instead", async () => {
  const { helper, opened, journal, changes } = setup({ bluetooth: null });
  const result = await changes.run(
    { tool: "bluetooth.set_radio", args: { on: true } },
    owner,
  );
  assert.deepEqual(opened, ["ms-settings:bluetooth"]);
  assert.equal(result.outcome, "done");
  assert.equal(
    result.text,
    "Windows doesn’t let SkyFall switch Bluetooth here. Settings is open at Settings › Bluetooth & devices. Change it there.",
  );
  assert.deepEqual(helper.log.changes, [["bluetooth", true]], "tried once");
  assert.equal(journal.entries.at(-1).outcome, "skipped");
  assert.equal((await changes.undo()).outcome, "refused", "nothing to undo");
});

test("DM2b: power plans and the hotspot say what Windows reports", async () => {
  const { changes } = setup();
  assert.equal(
    (
      await changes.run(
        { tool: "power.set_plan", args: { plan: "saver" } },
        owner,
      )
    ).text,
    "The power plan is now Power saver. It was Balanced.",
  );
  assert.equal(
    (
      await changes.run(
        { tool: "network.set_hotspot", args: { on: true } },
        owner,
      )
    ).text,
    "Your mobile hotspot is on.",
  );
  // A switch Windows reports as not changed is said plainly.
  const stuck = setup();
  const plain = stuck.helper.change.bind(stuck.helper);
  stuck.helper.change = async (kind, value) => {
    const answer = await plain(kind, value);
    return { ...answer, after: !value };
  };
  const result = await stuck.changes.run(
    { tool: "network.set_hotspot", args: { on: true } },
    owner,
  );
  assert.equal(result.outcome, "failed");
  assert.match(result.text, /didn’t make that change/);
});

test("keep-or-revert: a new resolution is put back unless the person keeps it within 15 seconds", async () => {
  const reverted = setup({}, { keep: false });
  const result = await reverted.changes.run(
    { tool: "display.set_resolution", args: { width: 1920, height: 1080 } },
    owner,
  );
  assert.equal(reverted.asked.length, 1);
  const [question] = reverted.asked;
  assert.equal(question.seconds, 15);
  assert.equal(question.title, "Keep this display setting?");
  assert.equal(
    question.details,
    "1920 × 1080 now. SkyFall puts back 2560 × 1600 in 15 seconds unless you keep it.",
  );
  assert.deepEqual(reverted.helper.log.changes, [
    ["resolution", { width: 1920, height: 1080 }],
    ["resolution", { width: 2560, height: 1600 }],
  ]);
  assert.deepEqual(reverted.helper.values.resolution, {
    width: 2560,
    height: 1600,
  });
  assert.equal(result.outcome, "undone");
  assert.equal(result.text, "Put back. The display is 2560 × 1600 again.");
  assert.deepEqual(
    reverted.journal.entries.map((e) => e.outcome),
    ["intended", "undone"],
  );

  const kept = setup({}, { keep: true });
  const yes = await kept.changes.run(
    { tool: "display.set_refresh", args: { hz: 60 } },
    owner,
  );
  assert.equal(yes.outcome, "done");
  assert.equal(yes.text, "The refresh rate is now 60 Hz. It was 120 Hz.");
  // Only once kept is the mode saved for after a restart.
  assert.deepEqual(kept.helper.log.changes, [
    ["refresh", 60],
    ["keepdisplay", true],
  ]);
  assert.equal(kept.journal.entries.at(-1).undoable, true);
});

test("keep-or-revert: no question, a failed question and a stop all put the display back", async () => {
  for (const keep of [
    () => {
      throw Error("the window couldn't open");
    },
    () => new Promise(() => {}),
    () => "yes",
    () => 1,
  ]) {
    const controller = new AbortController();
    const { helper, changes } = setup({}, { keep });
    const pending = changes.run(
      { tool: "display.set_projection", args: { mode: "extend" } },
      { ...owner, signal: controller.signal },
    );
    // The stop ends a question that never answers.
    setTimeout(() => controller.abort(), 5);
    const result = await pending;
    assert.equal(result.outcome, "undone", String(keep));
    assert.equal(helper.values.projection, "internal", String(keep));
  }
});

test("keep-or-revert: a put back Windows doesn't make opens Display settings", async () => {
  const { helper, opened, changes } = setup({}, { keep: false });
  const plain = helper.change.bind(helper);
  let calls = 0;
  helper.change = async (kind, value) =>
    ++calls === 1 ? plain(kind, value) : null;
  const result = await changes.run(
    { tool: "display.set_resolution", args: { width: 1920, height: 1080 } },
    owner,
  );
  assert.equal(result.outcome, "failed");
  assert.deepEqual(opened, ["ms-settings:display"]);
  assert.match(result.text, /Windows didn’t put the display back/);
  assert.equal(calls, 2, "not tried a third time");
});

test("keep-or-revert: a mode Windows doesn't list is never applied", async () => {
  const { helper, asked, changes } = setup();
  helper.unlisted.push(JSON.stringify({ width: 1234, height: 1000 }));
  const result = await changes.run(
    { tool: "display.set_resolution", args: { width: 1234, height: 1000 } },
    owner,
  );
  assert.equal(result.outcome, "failed");
  assert.equal(
    result.text,
    "Windows doesn’t offer that display setting for this screen.",
  );
  assert.deepEqual(asked, []);
});

test("connecting to a saved network: exact name, no undo, and the name never reaches the journal", async () => {
  const { helper, journal, changes } = setup();
  const done = await changes.run(
    { tool: "network.connect_wifi", args: { name: "Home Net" } },
    owner,
  );
  assert.deepEqual(done, {
    text: "Windows is connecting to that saved network.",
    outcome: "done",
  });
  const missing = await changes.run(
    { tool: "network.connect_wifi", args: { name: "home net" } },
    owner,
  );
  assert.equal(missing.outcome, "failed");
  assert.equal(
    missing.text,
    "Windows has no saved network with exactly that name. Settings › Network & internet › Wi-Fi lists them.",
  );
  assert.deepEqual(helper.log.changes, [
    ["wificonnect", "Home Net"],
    ["wificonnect", "home net"],
  ]);
  assert.doesNotMatch(JSON.stringify(journal.entries), /Home|home/);
  assert.equal(journal.entries.at(-1).undoable, false);
  assert.equal((await changes.undo()).outcome, "refused");
});

test("Q8: an AI's network connect always asks, and its name is shown as data", async () => {
  assert.equal(
    needsQuestion({
      source: "model",
      tainted: false,
      tool: "network.connect_wifi",
    }),
    true,
  );
  assert.equal(
    needsQuestion({
      source: "model",
      tainted: false,
      tool: "network.set_wifi",
    }),
    false,
  );
  const { helper, changes } = setup();
  const asked = await changes.run(
    { tool: "network.connect_wifi", args: { name: "Free\u2028Wifi" } },
    { source: "model", tainted: false },
  );
  assert.equal(asked.outcome, "refused", "a name with a line break never fits");
  const plain = await changes.run(
    { tool: "network.connect_wifi", args: { name: "Cafe" } },
    { source: "model", tainted: false },
  );
  assert.deepEqual(plain, {
    ask: "Connect to the saved Wi-Fi network “Cafe”?",
    outcome: "asked",
  });
  assert.deepEqual(helper.log.changes, []);
  assert.equal(
    preview("display.set_resolution", { width: 1920, height: 1080 }),
    "Set the display to 1920 × 1080?",
  );
  assert.equal(preview("network.set_wifi", { on: false }), "Turn off Wi-Fi?");
});
