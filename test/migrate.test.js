const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { migrateUserData } = require("../app/migrate");

function setup({ userData } = {}) {
  const appData = fs.mkdtempSync(path.join(os.tmpdir(), "skyfall-migrate-"));
  const app = {
    getName: () => "SkyFall",
    getPath: (name) =>
      name === "appData" ? appData : userData || path.join(appData, "SkyFall"),
  };
  const old = path.join(appData, "Opensky");
  fs.mkdirSync(old);
  fs.writeFileSync(path.join(old, "preferences.json"), '{"voice":true}');
  fs.writeFileSync(
    path.join(old, "workflows.json"),
    '{"demo":["scroll down"]}',
  );
  fs.writeFileSync(path.join(old, "gnome-session"), "token");
  return { app, appData, old };
}

test("settings and workflows move to the SkyFall folder once", () => {
  const { app, appData, old } = setup();
  assert.deepEqual(migrateUserData({ app }), [
    "preferences.json",
    "workflows.json",
  ]);
  const next = path.join(appData, "SkyFall");
  assert.equal(
    fs.readFileSync(path.join(next, "preferences.json"), "utf8"),
    '{"voice":true}',
  );
  // Only the two named files, never anything else that was there.
  assert.equal(fs.existsSync(path.join(next, "gnome-session")), false);
  // The old folder is left alone.
  assert.equal(fs.existsSync(path.join(old, "preferences.json")), true);
  // A second start copies nothing.
  assert.deepEqual(migrateUserData({ app }), []);
});

test("existing SkyFall settings are never overwritten", () => {
  const { app, appData } = setup();
  const next = path.join(appData, "SkyFall");
  fs.mkdirSync(next);
  fs.writeFileSync(path.join(next, "preferences.json"), '{"voice":false}');
  assert.deepEqual(migrateUserData({ app }), ["workflows.json"]);
  assert.equal(
    fs.readFileSync(path.join(next, "preferences.json"), "utf8"),
    '{"voice":false}',
  );
});

test("a profile chosen on purpose, such as a test's, is not filled in", () => {
  const custom = fs.mkdtempSync(path.join(os.tmpdir(), "skyfall-profile-"));
  const { app } = setup({ userData: custom });
  assert.deepEqual(migrateUserData({ app }), []);
  assert.deepEqual(fs.readdirSync(custom), []);
});

test("nothing to move is fine", () => {
  const appData = fs.mkdtempSync(path.join(os.tmpdir(), "skyfall-migrate-"));
  const app = {
    getName: () => "SkyFall",
    getPath: (name) =>
      name === "appData" ? appData : path.join(appData, "SkyFall"),
  };
  assert.deepEqual(migrateUserData({ app }), []);
});
