const { test } = require("node:test");
const assert = require("node:assert/strict");
const { say, forClaude, appLabel, size } = require("../app/device/facts");
const { translate } = require("../app/i18n");

const GB = 1024 ** 3;
const tr = (text, values) => translate("en", text, values);

test("memory: plain words first, then the numbers", () => {
  const text = say(
    "memory",
    {
      total: 16 * GB,
      free: 8 * GB,
      top: [
        { name: "chrome", bytes: 4.1 * GB },
        { name: "Code", bytes: 1 * GB },
      ],
    },
    tr,
  );
  assert.equal(
    text,
    "Chrome is using most of your memory, 4.1 GB. 8.0 GB of 16 GB is in use (50%).",
  );
  const spread = say(
    "memory",
    {
      total: 16 * GB,
      free: 2 * GB,
      top: [{ name: "msedge", bytes: 2 * GB }],
    },
    tr,
  );
  assert.equal(
    spread,
    "Microsoft Edge is using the most memory, 2.0 GB. 14 GB of 16 GB is in use (88%).",
  );
  assert.match(
    say("memory", { total: 16 * GB, free: 1 * GB, top: [] }, tr),
    /^Your memory is nearly full\. 15 GB of 16 GB is in use \(94%\)\.$/,
  );
  assert.equal(
    say("memory", { total: null, free: null, top: [] }, tr),
    "Windows doesn’t report memory use.",
  );
});

test("cpu: how busy, then what uses the most", () => {
  assert.equal(
    say(
      "cpu",
      { load: 8, cores: 8, top: [{ name: "Teams", percent: 3.2 }] },
      tr,
    ),
    "Your processor is mostly idle, 8% busy. Microsoft Teams is using the most, 3%.",
  );
  assert.equal(
    say("cpu", { load: 50, cores: 8, top: [] }, tr),
    "Your processor is moderately busy, 50%.",
  );
  assert.equal(
    say("cpu", { load: 97, cores: 8, top: [{ name: "x", percent: 0.2 }] }, tr),
    "Your processor is very busy, 97%.",
  );
  assert.equal(
    say("cpu", { load: null, cores: null, top: [] }, tr),
    "Windows doesn’t report how busy the processor is.",
  );
});

test("gpu, disks, battery and uptime say what Windows reports, and say so when it doesn't", () => {
  assert.equal(
    say("gpu", { load: 4, used: 0.5 * GB }, tr),
    "Your graphics processor is mostly idle, 4% busy. 512 MB of graphics memory is in use.",
  );
  assert.equal(
    say("gpu", { load: null, used: null }, tr),
    "Windows doesn’t report graphics use.",
  );
  assert.equal(
    say(
      "disks",
      {
        drives: [
          { drive: "D:", size: 1000 * GB, free: 600 * GB },
          { drive: "C:", size: 500 * GB, free: 20 * GB },
        ],
      },
      tr,
    ),
    "Drive C: is nearly full, 20 GB free of 500 GB. Drive D: has 600 GB free of 1000 GB.",
  );
  assert.equal(
    say("disks", { drives: [] }, tr),
    "Windows doesn’t report any drives.",
  );
  assert.equal(
    say(
      "battery",
      {
        present: true,
        percent: 80,
        power: "battery",
        minutes: 190,
        health: 91,
      },
      tr,
    ),
    "Battery is at 80%, about 3 h 10 min left. Battery health is good: it holds 91% of its original charge.",
  );
  assert.equal(
    say(
      "battery",
      {
        present: true,
        percent: 9,
        power: "battery",
        minutes: null,
        health: null,
      },
      tr,
    ),
    "Your battery is low. Battery is at 9%, on battery power. Windows doesn’t report battery health here.",
  );
  assert.equal(
    say(
      "battery",
      {
        present: true,
        percent: 100,
        power: "plugged",
        minutes: null,
        health: 55,
      },
      tr,
    ),
    "Battery is at 100% and plugged in. The battery has worn a lot: it holds 55% of its original charge.",
  );
  assert.equal(
    say(
      "battery",
      {
        present: false,
        percent: null,
        power: null,
        minutes: null,
        health: null,
      },
      tr,
    ),
    "This computer has no battery.",
  );
  assert.equal(
    say("uptime", { seconds: 3 * 86400 + 4 * 3600 + 59 }, tr),
    "Windows has been running for 3 d 4 h since it last started.",
  );
  assert.equal(
    say("uptime", { seconds: 2 * 3600 + 5 * 60 }, tr),
    "Windows has been running for 2 h 5 min since it last started.",
  );
});

test("no answer at all is a clean failure, never a guess", () => {
  for (const kind of ["cpu", "memory", "gpu", "disks", "battery", "uptime"])
    assert.equal(
      say(kind, null, tr),
      "SkyFall couldn’t read that from Windows. Try again in a moment.",
    );
});

test("sizes read like Task Manager's", () => {
  assert.equal(size(4.1 * GB), "4.1 GB");
  assert.equal(size(512 * 1024 ** 2), "512 MB");
  assert.equal(size(250 * GB), "250 GB");
  assert.equal(size(2 * 1024 * GB), "2.0 TB");
});

test("process names read as app names, or stay as they are", () => {
  assert.equal(appLabel("chrome"), "Chrome");
  assert.equal(appLabel("WINWORD"), "Word");
  assert.equal(appLabel("Memory Compression"), "Windows memory compression");
  assert.equal(appLabel("someapp"), "someapp");
});

test("forClaude sends only the few facts a question needs", () => {
  const account = "aarav";
  const dirty = {
    load: 40,
    cores: 8,
    serial: "PF3ABCDE",
    serialNumber: "XYZ",
    ssid: "Home WiFi",
    mac: "00:11:22:33:44:55",
    ip: "192.168.1.5",
    account,
    top: [
      { name: "chrome", percent: 20, path: "C:\\Users\\aarav\\x.exe" },
      { name: "Tax return 2026.pdf", percent: 5 },
      { name: "C:\\Users\\aarav\\Documents\\notes", percent: 4 },
      { name: account, percent: 3 },
      { name: "00:11:22:33:44:55", percent: 2 },
      { name: "10.0.0.7", percent: 1 },
    ],
  };
  const out = forClaude("cpu", dirty, { account });
  assert.deepEqual(out, {
    load: 40,
    cores: 8,
    top: [{ name: "chrome", percent: 20 }],
  });
  const text = JSON.stringify([
    out,
    forClaude("memory", { ...dirty, total: 1, free: 0 }, { account }),
    forClaude(
      "disks",
      {
        drives: [{ drive: "C:", size: 10, free: 5, label: "Aarav's disk" }],
        serial: "1234",
      },
      { account },
    ),
    forClaude(
      "battery",
      {
        present: true,
        percent: 50,
        power: "battery",
        minutes: 60,
        health: 90,
        serial: "BAT123",
        name: "DELL ABC",
      },
      { account },
    ),
  ]);
  for (const secret of [
    "PF3ABCDE",
    "XYZ",
    "Home WiFi",
    "00:11:22",
    "192.168",
    "10.0.0.7",
    "aarav",
    "Tax return",
    "Documents",
    "BAT123",
    "DELL",
    "Aarav",
  ])
    assert.ok(!text.includes(secret), secret);
  assert.deepEqual(
    forClaude("disks", { drives: [{ drive: "C:", size: 10, free: 5 }] }),
    {
      drives: [{ drive: "C:", size: 10, free: 5 }],
    },
  );
  assert.equal(forClaude("nope", { a: 1 }), null);
  assert.equal(forClaude("cpu", null), null);
});

test("the facts module is pure and sends nothing anywhere", () => {
  const source = require("node:fs").readFileSync(
    require("node:path").join(__dirname, "../app/device/facts.js"),
    "utf8",
  );
  assert.doesNotMatch(
    source,
    /child_process|node:fs|node:net|node:http|fetch\(|electron|require\("\.\.\/intelligence/,
  );
});
