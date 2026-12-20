const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { migrateUserData, MARKER } = require("../app/migrate");

// An app named `name` whose data folder sits in a fresh app-data folder,
// unless a profile is chosen on purpose.
function fakeApp(name = "Aether", { userData } = {}) {
  const appData = fs.mkdtempSync(path.join(os.tmpdir(), "aether-migrate-"));
  const app = {
    getName: () => name,
    getPath: (which) =>
      which === "appData" ? appData : userData || path.join(appData, name),
  };
  return { app, appData, target: path.join(appData, name) };
}

const write = (file, text) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
};
const read = (file) => fs.readFileSync(file, "utf8");

// A SkyFall folder as a SkyFall install leaves it on Windows.
function skyfall(appData) {
  const old = path.join(appData, "SkyFall");
  write(path.join(old, "preferences.json"), '{"voice":true}');
  write(path.join(old, "workflows.json"), '{"demo":["scroll down"]}');
  write(path.join(old, "store.json"), '{"version":3}');
  write(path.join(old, "Local State"), '{"os_crypt":{"encrypted_key":"k"}}');
  write(path.join(old, "connector", "1.0", "connector.tgz"), "bits");
  write(path.join(old, "diagnostics", "perf-1.json"), "{}");
  write(path.join(old, "Local Storage", "leveldb", "000003.log"), "ls");
  write(path.join(old, "models", "small.gguf"), "weights");
  // Chromium's caches and locks: never carried.
  write(path.join(old, "Cache", "Cache_Data", "data_0"), "cache");
  write(path.join(old, "GPUCache", "index"), "gpu");
  write(path.join(old, "Code Cache", "js", "index"), "code");
  write(path.join(old, "lockfile"), "");
  return old;
}

// Every file under a folder, as sorted relative paths with their contents.
function tree(dir) {
  const out = {};
  const walk = (at) => {
    for (const entry of fs.readdirSync(at, { withFileTypes: true })) {
      const full = path.join(at, entry.name);
      if (entry.isDirectory()) walk(full);
      else out[path.relative(dir, full).split(path.sep).join("/")] = read(full);
    }
  };
  walk(dir);
  return out;
}

test("a fresh install with no earlier folder carries nothing", () => {
  const { app, appData } = fakeApp();
  const result = migrateUserData({ app });
  assert.equal(result.from, null);
  assert.deepEqual(result.copied, []);
  assert.equal(result.use, undefined);
  // Nothing is made: Electron makes the folder itself.
  assert.deepEqual(fs.readdirSync(appData), []);
});

test("SkyFall's folder is copied to Aether's once, and the old one is kept", () => {
  const { app, appData, target } = fakeApp();
  const old = skyfall(appData);
  const before = tree(old);
  const result = migrateUserData({ app });
  assert.equal(result.from, "SkyFall");
  assert.equal(result.use, undefined);
  const now = tree(target);
  assert.equal(now["preferences.json"], '{"voice":true}');
  assert.equal(now["workflows.json"], '{"demo":["scroll down"]}');
  assert.equal(now["store.json"], '{"version":3}');
  // The key that opens saved keys on Windows comes along with them.
  assert.equal(now["Local State"], '{"os_crypt":{"encrypted_key":"k"}}');
  assert.equal(now["connector/1.0/connector.tgz"], "bits");
  assert.equal(now["Local Storage/leveldb/000003.log"], "ls");
  assert.equal(now["models/small.gguf"], "weights");
  // Caches and Chromium's lock are left behind.
  for (const name of Object.keys(now))
    assert.doesNotMatch(name, /^(Cache|GPUCache|Code Cache|lockfile)/);
  assert.ok(now[MARKER].includes('"from":"SkyFall"'));
  // The old folder keeps everything except the downloaded models, which
  // moved (they can be gigabytes) rather than being copied.
  const { "models/small.gguf": moved, ...kept } = before;
  assert.equal(moved, "weights");
  assert.deepEqual(tree(old), kept);
  // No staging folder is left behind.
  assert.deepEqual(fs.readdirSync(appData).sort(), ["Aether", "SkyFall"]);
  // A second start carries nothing.
  const again = migrateUserData({ app });
  assert.equal(again.from, null);
  assert.deepEqual(again.copied, []);
});

test("a folder Electron made before the copy, with only its crash folder, still gets everything", () => {
  // Electron makes Crashpad (and on some systems a GPU cache) in the new
  // folder before the app's code runs, so the folder is already there.
  const { app, appData, target } = fakeApp();
  const old = skyfall(appData);
  write(path.join(target, "Crashpad", "client_id"), "electron's");
  write(path.join(target, "GPUPersistentCache", "GPUCache", "x"), "gpu");
  const result = migrateUserData({ app });
  assert.equal(result.from, "SkyFall");
  assert.equal(result.use, undefined);
  const now = tree(target);
  assert.equal(now["Local State"], '{"os_crypt":{"encrypted_key":"k"}}');
  assert.equal(now["store.json"], '{"version":3}');
  assert.equal(now["connector/1.0/connector.tgz"], "bits");
  assert.equal(now["models/small.gguf"], "weights");
  // Electron's own files stay as they were.
  assert.equal(now["Crashpad/client_id"], "electron's");
  assert.ok(now[MARKER]);
  assert.equal(fs.existsSync(path.join(old, "store.json")), true);
  assert.deepEqual(fs.readdirSync(appData).sort(), ["Aether", "SkyFall"]);
});

test("copied files and folders are private to the person", (t) => {
  if (process.platform === "win32") return t.skip("POSIX modes only");
  const { app, appData, target } = fakeApp();
  skyfall(appData);
  migrateUserData({ app });
  assert.equal(fs.statSync(target).mode & 0o777, 0o700);
  assert.equal(
    fs.statSync(path.join(target, "preferences.json")).mode & 0o777,
    0o600,
  );
  assert.equal(fs.statSync(path.join(target, "connector")).mode & 0o777, 0o700);
});

test("links in the old folder are never followed or copied", (t) => {
  if (process.platform === "win32") return t.skip("needs symlink rights");
  const { app, appData, target } = fakeApp();
  const old = skyfall(appData);
  const secret = fs.mkdtempSync(path.join(os.tmpdir(), "aether-secret-"));
  write(path.join(secret, "private.txt"), "not ours");
  fs.symlinkSync(secret, path.join(old, "elsewhere"));
  fs.symlinkSync(path.join(secret, "private.txt"), path.join(old, "file"));
  migrateUserData({ app });
  assert.equal(fs.existsSync(path.join(target, "elsewhere")), false);
  assert.equal(fs.existsSync(path.join(target, "file")), false);
  assert.equal(read(path.join(secret, "private.txt")), "not ours");
});

test("a partial old folder carries what it has", () => {
  const { app, appData, target } = fakeApp();
  write(path.join(appData, "SkyFall", "preferences.json"), '{"voice":true}');
  const result = migrateUserData({ app });
  assert.equal(result.from, "SkyFall");
  assert.deepEqual(Object.keys(tree(target)).sort(), [
    MARKER,
    "preferences.json",
  ]);
});

test("a corrupt store is carried as it is, for the store to set aside", () => {
  const { app, appData, target } = fakeApp();
  write(path.join(appData, "SkyFall", "store.json"), "{not json");
  migrateUserData({ app });
  assert.equal(read(path.join(target, "store.json")), "{not json");
});

test("a file that can't be read stops the copy and keeps using the old folder", () => {
  const { app, appData, target } = fakeApp();
  const old = skyfall(appData);
  const before = tree(old);
  const io = {
    ...fs,
    copyFileSync(from, to, mode) {
      if (path.basename(from) === "store.json")
        throw Object.assign(Error("busy"), { code: "EBUSY" });
      return fs.copyFileSync(from, to, mode);
    },
  };
  const result = migrateUserData({ app, io });
  assert.equal(result.failed, true);
  // This run uses SkyFall's folder as it is, so nothing is missing.
  assert.equal(result.use, old);
  assert.equal(fs.existsSync(target), false);
  assert.deepEqual(tree(old), before);
  // The half-made copy is removed; the old folder is untouched.
  assert.deepEqual(fs.readdirSync(appData), ["SkyFall"]);
  // The next start tries again, and succeeds.
  assert.equal(migrateUserData({ app }).from, "SkyFall");
  assert.equal(read(path.join(target, "store.json")), '{"version":3}');
});

test("a copy left half made by a crash is cleared before trying again", () => {
  const { app, appData, target } = fakeApp();
  skyfall(appData);
  write(path.join(appData, "Aether.carrying-123", "preferences.json"), "{}");
  // Another start's copy, still in progress, is left alone.
  const busy = migrateUserData({ app, now: () => Date.now() - 60000 });
  assert.equal(busy.from, "SkyFall");
  assert.equal(fs.existsSync(path.join(appData, "Aether.carrying-123")), true);
  fs.rmSync(target, { recursive: true });
  // An old one is cleared.
  const later = () => Date.now() + 11 * 60 * 1000;
  assert.equal(migrateUserData({ app, now: later }).from, "SkyFall");
  assert.equal(read(path.join(target, "preferences.json")), '{"voice":true}');
  assert.deepEqual(fs.readdirSync(appData).sort(), ["Aether", "SkyFall"]);
});

test("with both folders, Aether's own files are never overwritten", () => {
  const { app, appData, target } = fakeApp();
  skyfall(appData);
  write(path.join(target, "preferences.json"), '{"voice":false}');
  write(path.join(target, "Local State"), '{"os_crypt":{"encrypted_key":"n"}}');
  const result = migrateUserData({ app });
  assert.equal(result.from, "SkyFall");
  assert.deepEqual(result.copied.sort(), ["store.json", "workflows.json"]);
  assert.equal(read(path.join(target, "preferences.json")), '{"voice":false}');
  // Aether's key stays, so the keys it already saved still open.
  assert.equal(
    read(path.join(target, "Local State")),
    '{"os_crypt":{"encrypted_key":"n"}}',
  );
  assert.equal(read(path.join(target, "store.json")), '{"version":3}');
  // The old folder keeps its models when Aether's folder already exists.
  assert.equal(fs.existsSync(path.join(appData, "SkyFall", "models")), true);
  // Once is enough.
  assert.deepEqual(migrateUserData({ app }).copied, []);
});

test("a profile chosen on purpose, such as a test's, is not filled in", () => {
  const custom = fs.mkdtempSync(path.join(os.tmpdir(), "aether-profile-"));
  const { app, appData } = fakeApp("Aether", { userData: custom });
  skyfall(appData);
  assert.deepEqual(migrateUserData({ app }).copied, []);
  assert.deepEqual(fs.readdirSync(custom), []);
});

test("the folder from before SkyFall, Opensky, still carries settings", () => {
  const { app, appData, target } = fakeApp();
  write(path.join(appData, "Opensky", "preferences.json"), '{"voice":true}');
  write(path.join(appData, "Opensky", "workflows.json"), "{}");
  write(path.join(appData, "Opensky", "gnome-session"), "token");
  const result = migrateUserData({ app });
  assert.equal(result.from, "Opensky");
  assert.deepEqual(result.copied, ["preferences.json", "workflows.json"]);
  assert.equal(read(path.join(target, "preferences.json")), '{"voice":true}');
  // Only the two named files, never anything else that was there.
  assert.equal(fs.existsSync(path.join(target, "gnome-session")), false);
  assert.equal(
    fs.existsSync(path.join(appData, "Opensky", "preferences.json")),
    true,
  );
  assert.deepEqual(migrateUserData({ app }).copied, []);
});

test("SkyFall's folder wins over Opensky's when both are there", () => {
  const { app, appData, target } = fakeApp();
  skyfall(appData);
  write(path.join(appData, "Opensky", "preferences.json"), '{"voice":"old"}');
  assert.equal(migrateUserData({ app }).from, "SkyFall");
  assert.equal(read(path.join(target, "preferences.json")), '{"voice":true}');
});

test("an app still named SkyFall carries nothing from itself", () => {
  const { app, appData } = fakeApp("SkyFall");
  const old = skyfall(appData);
  const before = tree(old);
  const result = migrateUserData({ app });
  assert.notEqual(result.from, "SkyFall");
  assert.deepEqual(tree(old), before);
});

test("main carries the folder over before Electron opens it", () => {
  const main = read(path.join(__dirname, "..", "app", "main.js"));
  const call = main.indexOf("migrateUserData({ app })");
  assert.ok(call > 0);
  assert.equal(main.indexOf("migrateUserData({ app })", call + 1), -1);
  // Before the single-instance lock and before ready, and a failed copy
  // runs on the old folder.
  assert.ok(call < main.indexOf("app.requestSingleInstanceLock("));
  assert.ok(call < main.indexOf("app.whenReady()"));
  assert.match(
    main.slice(call, call + 200),
    /if \(carried\.use\) app\.setPath\("userData", carried\.use\)/,
  );
});
