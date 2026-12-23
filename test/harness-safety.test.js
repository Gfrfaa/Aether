const test = require("node:test");
const assert = require("node:assert/strict");
const {
  loadMain,
  desk,
  untilEnded,
  lastEnd,
} = require("./fixtures/main-harness");

// Nine real programs opened on a desktop somebody was using, from a test script
// that typed “open …” through the harness.
test("“open calculator” through the harness starts no program", async (t) => {
  const main = loadMain(t, { platform: "win32", driver: desk() });
  main.command("open calculator");
  await untilEnded(main);
  assert.equal(lastEnd(main).kind, "done");
  assert.deepEqual(main.opened, ["calc.exe"]);
});
test("nothing else is started through the harness either", async () => {
  const processes = require("node:child_process");
  const [error] = await new Promise((resolve) =>
    processes.spawn("calc.exe", []).once("error", (...args) => resolve(args)),
  );
  assert.match(error.message, /start no program/);
  await assert.rejects(
    require("node:util").promisify(processes.execFile)("calc.exe", []),
    /start no program/,
  );
});
