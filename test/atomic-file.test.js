const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { writeAtomic, readJson } = require("../app/atomic-file");

function folder() {
  return fs.mkdtempSync(path.join(os.tmpdir(), "skyfall-atomic-"));
}

test("a write replaces the whole file and leaves no temporary file", () => {
  const dir = folder();
  const file = path.join(dir, "preferences.json");
  writeAtomic(file, '{"a":1}');
  writeAtomic(file, '{"a":2}');
  assert.equal(fs.readFileSync(file, "utf8"), '{"a":2}');
  assert.deepEqual(fs.readdirSync(dir), ["preferences.json"]);
  if (process.platform !== "win32")
    assert.equal(fs.statSync(file).mode & 0o777, 0o600);
});

test("a failed write keeps the previous settings and cleans up", () => {
  const dir = folder();
  const file = path.join(dir, "preferences.json");
  writeAtomic(file, '{"before":true}');
  // The disk fills up halfway through the new file.
  const io = {
    ...fs,
    writeFileSync(handle, text) {
      fs.writeFileSync(handle, text.slice(0, 3));
      throw Object.assign(Error("no space"), { code: "ENOSPC" });
    },
  };
  assert.throws(() => writeAtomic(file, '{"after":true}', { io }), /no space/);
  assert.equal(fs.readFileSync(file, "utf8"), '{"before":true}');
  assert.deepEqual(fs.readdirSync(dir), ["preferences.json"]);
});

test("a failed rename keeps the previous settings and cleans up", () => {
  const dir = folder();
  const file = path.join(dir, "preferences.json");
  writeAtomic(file, '{"before":true}');
  const io = {
    ...fs,
    renameSync() {
      throw Error("locked");
    },
  };
  assert.throws(() => writeAtomic(file, '{"after":true}', { io }), /locked/);
  assert.equal(fs.readFileSync(file, "utf8"), '{"before":true}');
  assert.deepEqual(fs.readdirSync(dir), ["preferences.json"]);
});

test("a corrupted file is kept aside instead of being overwritten", () => {
  const dir = folder();
  const file = path.join(dir, "preferences.json");
  fs.writeFileSync(file, '{"voice":tr');
  const result = readJson(file, { now: () => 42 });
  assert.equal(result.value, undefined);
  assert.ok(result.error);
  assert.equal(result.kept, file + ".corrupt-42");
  assert.equal(fs.readFileSync(result.kept, "utf8"), '{"voice":tr');
  assert.equal(fs.existsSync(file), false);
});

test("a missing file is not an error", () => {
  const result = readJson(path.join(folder(), "none.json"));
  assert.deepEqual(result, { value: undefined });
});

test("main and workflows save through the atomic writer", () => {
  for (const name of ["main.js", "workflows.js"]) {
    const source = fs.readFileSync(
      path.join(__dirname, "..", "app", name),
      "utf8",
    );
    assert.match(source, /require\("\.\/atomic-file"\)/, name);
  }
  const main = fs.readFileSync(
    path.join(__dirname, "..", "app", "main.js"),
    "utf8",
  );
  assert.doesNotMatch(main, /writeFileSync\(configPath/);
});
