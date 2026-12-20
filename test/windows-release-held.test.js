const { test } = require("node:test");
const assert = require("node:assert/strict");

// The Windows driver against a user32.dll that can refuse input, to show what
// releaseHeld() lets go of when a lease ends (LEASE-5). Each test file runs
// in its own process, so the platform override stays here.
Object.defineProperty(process, "platform", { value: "win32" });
const sent = [];
// How many events SendInput takes from the next call, or null for all.
let accept = [];
const user32 = {
  func: (signature) =>
    signature.includes("SendInput")
      ? (count, input) => {
          const taken = accept.length ? accept.shift() : count;
          for (let i = 0; i < taken; i++)
            sent.push(Buffer.from(input).subarray(i * 40, i * 40 + 40));
          return taken;
        }
      : () => 1,
};
const koffi = require.resolve("koffi");
require.cache[koffi] = {
  id: koffi,
  filename: koffi,
  loaded: true,
  exports: { load: () => user32 },
};
const driver = require("../app/native");
const keys = () =>
  sent
    .splice(0)
    .map((b) => ({ vk: b.readUInt16LE(8), up: !!(b.readUInt32LE(12) & 2) }));

test("nothing is sent when SkyFall holds nothing", () => {
  sent.length = 0;
  driver.releaseHeld();
  assert.deepEqual(sent, []);
});

test("a key left down is let go of, and only once", () => {
  driver.key(16, true);
  driver.key(65, true);
  driver.key(65, false);
  keys();
  driver.releaseHeld();
  assert.deepEqual(keys(), [{ vk: 16, up: true }]);
  driver.releaseHeld();
  assert.deepEqual(keys(), []);
});

test("a key whose release Windows refused is let go of later", () => {
  driver.key(17, true);
  accept = [0];
  assert.throws(() => driver.key(17, false), /blocked/);
  keys();
  driver.releaseHeld();
  assert.deepEqual(keys(), [{ vk: 17, up: true }]);
});

test("a click Windows took only part of leaves no button down", () => {
  // The move and the press, without the release.
  accept = [2];
  assert.throws(() => driver.click({ x: 10, y: 10 }, "left", 1), /blocked/);
  sent.length = 0;
  driver.releaseHeld();
  assert.equal(sent.length, 1);
  // A mouse event (type 0) whose only flag is the left button's release.
  assert.equal(sent[0].readUInt32LE(0), 0);
  assert.equal(sent[0].readUInt32LE(20), 4);
  sent.length = 0;
  driver.releaseHeld();
  assert.deepEqual(sent, []);
});

test("a whole click leaves nothing to let go of", () => {
  driver.click({ x: 10, y: 10 }, "right", 2);
  sent.length = 0;
  driver.releaseHeld();
  assert.deepEqual(sent, []);
});
