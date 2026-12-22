const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const {
  proofFile,
  provenFor,
  recordProof,
  forgetProof,
} = require("../app/intelligence/image-proof");

const folder = (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "aether-proof-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
};
const at = "2026-12-22T10:00:00.000Z";
const later = () => Date.parse(at) + 1000;
const good = {
  version: 1,
  imageSeen: true,
  claudeVersion: "2.1.353",
  at,
};
const put = (dir, value) =>
  fs.writeFileSync(
    path.join(dir, proofFile),
    typeof value === "string" ? value : JSON.stringify(value),
  );

test("A recorded check counts for that version of Claude Code until it is removed", (t) => {
  const dir = folder(t);
  assert.equal(provenFor(dir, "2.1.353"), false);
  recordProof(dir, "2.1.353", () => Date.parse(at));
  assert.deepEqual(
    JSON.parse(fs.readFileSync(path.join(dir, proofFile), "utf8")),
    good,
  );
  assert.deepEqual(fs.readdirSync(dir), [proofFile]);
  assert.equal(provenFor(dir, "2.1.353", later), true);
  forgetProof(dir);
  assert.equal(provenFor(dir, "2.1.353", later), false);
  assert.deepEqual(fs.readdirSync(dir), []);
  // Nothing to remove is not an error.
  forgetProof(dir);
});

test("A patch of Claude Code keeps the check, a new minor or major does not", (t) => {
  const dir = folder(t);
  put(dir, good);
  assert.equal(provenFor(dir, "2.1.999", later), true);
  for (const version of ["2.2.0", "2.10.353", "3.1.353", "12.1.353"])
    assert.equal(provenFor(dir, version, later), false, version);
});

test("A version that isn't known never counts and is never recorded", (t) => {
  const dir = folder(t);
  put(dir, good);
  for (const version of [
    "unknown",
    "",
    "2.1",
    "2.1.x",
    "v2.1.353",
    " 2.1.353",
    "2.1.353\n",
    "2.1.353 (Claude Code)",
    2.1,
    null,
    undefined,
    ["2.1.353"],
  ])
    assert.equal(
      provenFor(dir, version, later),
      false,
      JSON.stringify(version),
    );
  forgetProof(dir);
  for (const version of ["unknown", "", undefined])
    assert.throws(() => recordProof(dir, version));
  assert.deepEqual(fs.readdirSync(dir), []);
  // Two unknown versions are not the same version.
  put(dir, { ...good, claudeVersion: "unknown" });
  assert.equal(provenFor(dir, "unknown", later), false);
});

test("A record in any other form counts as no check", (t) => {
  const dir = folder(t);
  const cases = {
    empty: "",
    damaged: JSON.stringify(good).slice(0, -3),
    null: "null",
    list: "[]",
    text: '"yes"',
    "an extra key": { ...good, colours: ["red"] },
    "a missing key": { version: 1, imageSeen: true, at },
    "another format version": { ...good, version: 2 },
    "a version as text": { ...good, version: "1" },
    "seen as text": { ...good, imageSeen: "true" },
    "seen as a number": { ...good, imageSeen: 1 },
    "not seen": { ...good, imageSeen: false },
    "another minor version": { ...good, claudeVersion: "2.2.353" },
    "a version that is a number": { ...good, claudeVersion: 2.1 },
    "a date that isn't one": { ...good, at: "yesterday" },
    "a date as a number": { ...good, at: Date.parse(at) },
    "a date in another form": { ...good, at: "2026-12-22" },
    "a future date": { ...good, at: "2026-12-22T10:00:02.000Z" },
    "more than 1 KB": JSON.stringify(good) + " ".repeat(1024),
  };
  for (const [name, value] of Object.entries(cases)) {
    put(dir, value);
    assert.equal(provenFor(dir, "2.1.353", later), false, name);
    // A damaged record is left as it is, not renamed or repaired.
    assert.deepEqual(fs.readdirSync(dir), [proofFile], name);
  }
  put(dir, good);
  assert.equal(provenFor(dir, "2.1.353", later), true);
});

test("A link or a folder in the record's place counts as no check", (t) => {
  const dir = folder(t);
  const elsewhere = folder(t);
  const file = path.join(dir, proofFile);
  put(elsewhere, good);
  assert.equal(provenFor(elsewhere, "2.1.353", later), true);
  try {
    fs.symlinkSync(path.join(elsewhere, proofFile), file, "file");
    assert.equal(provenFor(dir, "2.1.353", later), false);
    fs.unlinkSync(file);
  } catch (error) {
    // Windows allows a file link only in developer mode. The junction below
    // needs no such right.
    if (error.code !== "EPERM") throw error;
  }
  fs.symlinkSync(elsewhere, file, "junction");
  assert.equal(provenFor(dir, "2.1.353", later), false);
  fs.unlinkSync(file);
  fs.mkdirSync(file);
  assert.equal(provenFor(dir, "2.1.353", later), false);
});

test("A folder that is missing or not known counts as no check", (t) => {
  const dir = folder(t);
  assert.equal(provenFor(path.join(dir, "gone"), "2.1.353"), false);
  for (const value of [undefined, null, 7])
    assert.equal(provenFor(value, "2.1.353"), false);
});
