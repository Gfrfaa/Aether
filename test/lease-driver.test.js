// Every method of every desktop driver is classified (Phase 7B, LEASE-1):
// an input method the lease binds to its token, a read the view passes
// through, or a Linux helper the view passes through under D11. A method
// added to a driver fails here until it is classified, and the view never
// passes one that isn't. Each test file runs in its own process, so the
// platform override stays here.
const { test } = require("node:test");
const assert = require("node:assert/strict");

Object.defineProperty(process, "platform", { value: "win32" });
const koffi = require.resolve("koffi");
require.cache[koffi] = {
  id: koffi,
  filename: koffi,
  loaded: true,
  exports: { load: () => ({ func: () => () => 1 }) },
};
const windows = require("../app/native");
const { linux } = require("../app/linux");
const {
  createLease,
  inputMethods,
  readMethods,
  linuxMethods,
} = require("../app/lease");
// The lease's own: it lets go of held keys and frees its own pin.
const leaseOwned = ["releaseHeld", "unpin"];

const keysOf = (driver) => Object.keys(driver).sort();
function unclassified(driver, extra = []) {
  const known = new Set([
    ...inputMethods,
    ...readMethods,
    ...leaseOwned,
    ...extra,
  ]);
  return keysOf(driver).filter((name) => !known.has(name));
}

test("every method of the Windows driver is an input, a read or the lease's own", () => {
  assert.deepEqual(unclassified(windows), []);
});

test("every member of the Linux drivers is classified", () => {
  const run = () => Buffer.from("ok");
  for (const env of [
    { XDG_SESSION_TYPE: "x11", DISPLAY: ":0" },
    { XDG_SESSION_TYPE: "wayland", HYPRLAND_INSTANCE_SIGNATURE: "x" },
    { XDG_SESSION_TYPE: "wayland", XDG_CURRENT_DESKTOP: "GNOME" },
  ])
    assert.deepEqual(
      unclassified(linux(env, run), linuxMethods),
      [],
      JSON.stringify(env),
    );
});

test("the view passes through only listed reads and throws on input", () => {
  const driver = { ...windows, drag: () => "dragged", setValue: () => 1 };
  const lease = createLease({ driver });
  assert.equal(lease.view.drag, undefined);
  assert.equal(lease.view.setValue, undefined);
  assert.equal(lease.view.releaseHeld, undefined);
  for (const name of inputMethods)
    if (typeof driver[name] === "function")
      assert.throws(() => lease.view[name](), { code: "no-lease" }, name);
    else assert.equal(lease.view[name], undefined, name);
  for (const name of readMethods)
    if (typeof windows[name] === "function")
      assert.equal(typeof lease.view[name], "function", name);
  // Nor does a holder get an unclassified method.
  const input = lease.tryAcquire({ purpose: "task" });
  assert.equal(input.drag, undefined);
  input.release("finished");
});

test("no input method is also listed as a read", () => {
  for (const name of [...readMethods, ...linuxMethods])
    assert.ok(!inputMethods.includes(name), name);
  for (const name of leaseOwned)
    assert.ok(
      !readMethods.includes(name) && !linuxMethods.includes(name),
      name,
    );
});
