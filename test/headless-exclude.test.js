const test = require("node:test");
const assert = require("node:assert/strict");
const {
  createExclusion,
  excludedApps,
  sendsInput,
} = require("../app/headless/exclude");
const exclusions = require("../app/exclusions");

const keepass = { id: "C:\\Apps\\KeePass.exe" };

test("the CLI's list is the defaults plus valid --exclude names", () => {
  assert.deepEqual(excludedApps(), exclusions.merge(exclusions.defaults));
  const list = excludedApps(["Notes.EXE", "com.example.vault"]);
  assert(list.includes("notes.exe"));
  assert(list.includes("com.example.vault"));
  for (const name of exclusions.defaults) assert(list.includes(name));
  for (const bad of [["C:\\x\\a.exe"], ["vault"], [""], [7]])
    assert.throws(() => excludedApps(bad), { exit: 2 });
});

test("an excluded app refuses capture and input with the desktop's message", () => {
  const check = createExclusion({ front: () => keepass, platform: "win32" });
  for (const kind of ["capture", "input"])
    assert.equal(check(kind), "SkyFall doesn’t look at or control KeePass.");
  const ok = createExclusion({
    front: () => ({ id: "C:\\Windows\\notepad.exe" }),
    platform: "win32",
  });
  assert.equal(ok("capture"), null);
  assert.equal(ok("input"), null);
});

test("an unnamed app is held back for 2 s after an excluded one, for capture only", () => {
  let front = keepass,
    clock = 0;
  const check = createExclusion({
    front: () => front,
    platform: "darwin",
    list: ["keepass.exe", "com.bitwarden.desktop"],
    now: () => clock,
  });
  front = { id: "com.bitwarden.desktop" };
  assert.match(check("capture"), /Bitwarden/);
  front = null;
  clock = 1999;
  assert.match(check("capture"), /Bitwarden/);
  assert.equal(check("input"), null);
  clock = 2000;
  assert.equal(check("capture"), null);
  // A front reader that throws is an unnamed app, never an excluded one.
  const broken = createExclusion({
    front: () => {
      throw Error("no");
    },
    platform: "win32",
  });
  assert.equal(broken("capture"), null);
});

test("Linux names no app, so nothing is refused there", () => {
  let clock = 0;
  const check = createExclusion({
    front: () => keepass,
    platform: "linux",
    now: () => clock++,
  });
  assert.equal(check("capture"), null);
  assert.equal(check("input"), null);
});

test("only steps that reach the app in front count as input", () => {
  for (const action of ["move", "click", "scroll", "type", "press"])
    assert.equal(sendsInput({ action, text: "a" }), true, action);
  for (const action of ["label", "box", "wait", "open"])
    assert.equal(sendsInput({ action }), false, action);
  // The person's own volume key goes to the system; a model's doesn't.
  assert.equal(sendsInput({ action: "press", text: "volumeup" }, true), false);
  assert.equal(sendsInput({ action: "press", text: "volumeup" }, false), true);
});
