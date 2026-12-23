const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const os = require("node:os");
const {
  WhisperServer,
  models,
  defaultModel,
  model,
  modelDigest,
  modelFor,
  files,
} = require("../app/whisper");
const { setOption } = require("../app/options");

test("the base model stays the default and keeps its pinned digest", () => {
  assert.equal(defaultModel, "base");
  assert.equal(model, "ggml-base-q5_1.bin");
  assert.equal(
    modelDigest,
    "422f1ae452ade6f30a004d7e5c6a43195e4433bc370bf23fac9cc591f01a8898",
  );
  assert.deepEqual(modelFor(undefined), {
    name: "base",
    file: model,
    digest: modelDigest,
  });
  assert.equal(modelFor("base").digest, modelDigest);
});

test("larger models are listed without a digest and refuse to load", () => {
  for (const name of Object.keys(models).filter((n) => n !== "base")) {
    assert.equal(models[name].digest, null, name);
    assert.throws(() => modelFor(name), /not been verified/);
  }
  assert.ok(Object.keys(models).length > 1);
  assert.throws(() => modelFor("nonsense"), /Unknown speech model/);
  assert.throws(() => modelFor("__proto__"), /Unknown speech model/);
});

test("every pinned digest is a SHA-256", () => {
  for (const { digest } of Object.values(models))
    assert.ok(digest === null || /^[a-f0-9]{64}$/.test(digest));
});

test("the server passes the chosen model's file and refuses an unverified one", () => {
  const server = new WhisperServer("/speech", { platform: "win32" });
  assert.equal(server.args(1, "/x").at(-1), model);
  assert.throws(
    () => new WhisperServer("/speech", { speechModel: "small" }),
    /not been verified/,
  );
  assert.throws(
    () => new WhisperServer("/speech", { speechModel: "../evil" }),
    /Unknown speech model/,
  );
  assert.ok(files("win32").includes(model));
});

test("available() needs the chosen model's file", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "whisper-"));
  try {
    const server = new WhisperServer(dir, { platform: "linux" });
    assert.equal(server.available(), false);
    for (const name of files("linux"))
      fs.writeFileSync(path.join(dir, name), "x");
    assert.equal(server.available(), true);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("the measuring script may point at a local file that is not pinned", () => {
  const server = new WhisperServer("/speech", {
    platform: "win32",
    file: "ggml-small-q5_1.bin",
  });
  assert.equal(server.args(1, "/x").at(-1), "ggml-small-q5_1.bin");
  assert.throws(
    () => new WhisperServer("/speech", { file: "../x.bin" }),
    /plain file name/,
  );
  assert.throws(
    () => new WhisperServer("/speech", { file: "C:\\x.bin" }),
    /plain file name/,
  );
});

test("speechModel is a Setting that accepts only a verified model", () => {
  assert.equal(setOption({}, "speechModel", "base").speechModel, "base");
  for (const bad of ["small", "medium", "", "nonsense", 3, null, {}, "../x"])
    assert.throws(
      () => setOption({}, "speechModel", bad),
      /couldn’t/,
      String(bad),
    );
});
