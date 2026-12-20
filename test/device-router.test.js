const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { deviceQuestion, local } = require("../app/commands");
const { registry } = require("../app/tools/registry");
const { deviceKinds } = require("../app/controls/device");

const ask = (text, language = "en") => deviceQuestion(text, language)?.tool;

test("device questions are recognised locally, as whole phrases only", () => {
  const cases = {
    "device.memory": [
      "What's using my memory?",
      "what is using all my RAM",
      "How much memory is free",
      "how much ram do i have left",
      "memory usage",
      "Hey SkyFall, check my memory",
      "Can you show me the memory usage, please?",
      "What’s using so much memory?",
    ],
    "device.cpu": [
      "cpu usage",
      "How busy is my processor?",
      "what's using my CPU",
      "check the processor load",
    ],
    "device.gpu": ["gpu usage", "how busy is my graphics card"],
    "device.disks": [
      "How much disk space do I have?",
      "disk space",
      "how much space is left on my drive",
      "is my disk full",
      "how full is my c drive",
    ],
    "device.battery": [
      "battery",
      "Battery level",
      "how much battery is left",
      "how's my battery",
      "what is my battery health",
      "is my battery charging",
    ],
    "device.uptime": [
      "uptime",
      "How long has my computer been on?",
      "when did my laptop last restart",
    ],
  };
  for (const [tool, phrases] of Object.entries(cases))
    for (const phrase of phrases) assert.equal(ask(phrase), tool, phrase);
  for (const phrase of [
    "what's using my memory and close it",
    "free up memory",
    "delete files to free disk space",
    "open chrome",
    "scroll down",
    "type battery",
    "press enter",
    "my battery is dying, book a repair",
    "memory usage; Remove-Item C:\\",
    "",
  ])
    assert.equal(ask(phrase), undefined, phrase);
  // A question carries no arguments a person or a screen could fill in.
  assert.deepEqual(deviceQuestion("battery", "en"), {
    tool: "device.battery",
    args: {},
  });
  assert.equal(deviceQuestion(42), undefined);
});

test("existing local commands still win, and device words don't change them", () => {
  for (const text of [
    "open chrome",
    "scroll down",
    "press enter",
    "type uptime",
  ])
    assert.ok(local(text, "en"), text);
  assert.equal(local("battery", "en"), undefined);
});

test("Hindi and Hinglish device questions, only when Hindi may be heard", () => {
  assert.equal(ask("battery kitni hai", "hi"), "device.battery");
  assert.equal(ask("बैटरी कितनी है", "auto"), "device.battery");
  assert.equal(ask("memory kitni use ho rahi hai", "hi"), "device.memory");
  assert.equal(ask("kitni jagah bachi hai", "hi"), "device.disks");
  assert.equal(ask("cpu kitna busy hai", "hi"), "device.cpu");
  assert.equal(ask("computer kab se chal raha hai", "hi"), "device.uptime");
  assert.equal(ask("battery kitni hai", "ko"), undefined);
});

test("the device facts are read-only background tools with no inputs", () => {
  const tools = registry
    .list()
    .filter((tool) => tool.name.startsWith("device."));
  assert.deepEqual(
    tools.map((tool) => tool.name),
    deviceKinds.map((kind) => "device." + kind).sort(),
  );
  for (const tool of tools) {
    assert.equal(tool.tier, "read", tool.name);
    assert.equal(tool.lane, "background", tool.name);
    assert.deepEqual(Object.keys(tool.schema), [], tool.name);
    assert.ok(tool.undo.reason, tool.name);
    assert.deepEqual(registry.check(tool.name, {}).args, {});
    for (const args of [
      { kind: "cpu" },
      { command: "Get-Process" },
      { path: "C:\\Windows" },
      { top: 5 },
    ])
      assert.equal(registry.check(tool.name, args).ok, false, tool.name);
  }
});

const main = fs.readFileSync(
  path.join(__dirname, "..", "app", "main.js"),
  "utf8",
);
const body = (name) => {
  const start = main.indexOf(`function ${name}(`);
  assert.ok(start >= 0, name);
  const next = main.indexOf("\n}\n", start);
  return main.slice(start, next);
};

test("a device question is answered in main without any AI request", () => {
  const run = body("run");
  // Recognised before the AI-setup check, so it works with no AI set up.
  assert.ok(
    run.indexOf("deviceQuestion(") < run.indexOf("!configured()"),
    "device questions come before the setup check",
  );
  assert.match(run, /!device\s*&&\s*!configured\(\)/);
  const answer = body("deviceAnswer");
  assert.match(answer, /registry\.check\(/);
  assert.match(answer, /deviceHelper\.read\(/);
  assert.match(answer, /sayFacts\(/);
  for (const banned of [
    /connect\(/,
    /client\./,
    /claude/i,
    /\.ask\(/,
    /capture|screenshot|keepOut/i,
    /inputLease|acquire\(/,
    /forClaude/,
  ])
    assert.doesNotMatch(answer, banned, String(banned));
  // The helper is owned, ends with the emergency stop, and is never warmed.
  assert.match(
    main,
    /resources\.own\("device-helper", \(\) => deviceHelper\.close\(\)\)/,
  );
  assert.match(body("emergencyStop"), /deviceHelper\.close\(\)/);
  // Read from deviceAnswer, and (Phase 7D) the battery level alone for the
  // schedules' battery gate, which keeps the number in main and says nothing.
  assert.equal(
    [...main.matchAll(/deviceHelper\.read\(/g)].length,
    2,
    "read only from deviceAnswer and the schedules' battery gate",
  );
  const power = body("schedulePower");
  assert.equal(
    [...power.matchAll(/deviceHelper\.read\("battery"\)/g)].length,
    1,
  );
  for (const banned of [
    /claude/i,
    /client\./,
    /\.ask\(/,
    /ui\(/,
    /end\(/,
    /tr\(/,
  ])
    assert.doesNotMatch(power, banned, String(banned));
});

const {
  loadMain,
  untilEnded,
  lastEnd,
  desk,
} = require("./fixtures/main-harness");

function fakeDevice(answers = {}) {
  const log = { reads: [], closes: 0 };
  return {
    log,
    read: async (kind, { signal } = {}) => {
      log.reads.push({ kind, signal: !!signal });
      return answers[kind] ?? null;
    },
    close: () => log.closes++,
  };
}

test("asking about memory answers in plain words with no Claude request", async (t) => {
  const device = fakeDevice({
    memory: {
      total: 16 * 1024 ** 3,
      free: 8 * 1024 ** 3,
      top: [{ name: "chrome", bytes: 4.1 * 1024 ** 3 }],
    },
  });
  const driver = desk();
  const main = loadMain(t, { platform: "win32", driver, device });
  main.command("What's using my memory?");
  await untilEnded(main);
  assert.match(
    JSON.stringify(lastEnd(main)),
    /Chrome is using most of your memory, 4\.1 GB\./,
  );
  assert.deepEqual(device.log.reads, [{ kind: "memory", signal: true }]);
  assert.equal(main.claude.requests.length, 0, "no Claude request");
  assert.deepEqual(driver.log.clicks, []);
  assert.deepEqual(driver.log.typed, []);
  assert.deepEqual(driver.log.pressed, []);
});

test("a counter Windows can't read ends cleanly, and other systems say it's Windows only", async (t) => {
  const device = fakeDevice({});
  const main = loadMain(t, { platform: "win32", driver: desk(), device });
  main.command("battery");
  await untilEnded(main);
  assert.match(
    JSON.stringify(lastEnd(main)),
    /SkyFall couldn’t read that from Windows\. Try again in a moment\./,
  );
  assert.equal(main.claude.requests.length, 0);

  const elsewhere = fakeDevice({});
  const linux = loadMain(t, {
    platform: "linux",
    driver: desk(),
    device: elsewhere,
  });
  linux.command("battery");
  await untilEnded(linux);
  assert.match(
    JSON.stringify(lastEnd(linux)),
    /SkyFall reads device facts on Windows only\./,
  );
  assert.deepEqual(elsewhere.log.reads, []);
  assert.equal(linux.claude.requests.length, 0);
});

test("the emergency stop and quit end the device helper", async (t) => {
  const device = fakeDevice({});
  const main = loadMain(t, { platform: "win32", driver: desk(), device });
  main.hooks.emergencyStop();
  assert.equal(device.log.closes, 1);
  main.appEvents.emit("will-quit");
  assert.equal(device.log.closes, 2);
});
