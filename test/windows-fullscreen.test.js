const { test } = require("node:test");
const assert = require("node:assert/strict");

// Exercise the binding without loading any Windows libraries or reading a desktop.
Object.defineProperty(process, "platform", { value: "win32" });
const koffi = require.resolve("koffi");
let state = 3,
  status = 0,
  unavailable = false;
let bindings = 0;
require.cache[koffi] = {
  loaded: true,
  exports: {
    load(name) {
      if (name === "user32.dll") return { func: () => () => 1 };
      assert.equal(name, "shell32.dll");
      if (unavailable) throw Error("No Shell API");
      return {
        func(signature) {
          bindings++;
          assert.match(
            signature,
            /SHQueryUserNotificationState\(_Out_ int32_t \*\)/,
          );
          return (out) => {
            if (unavailable) throw Error("No answer");
            out[0] = state;
            return status;
          };
        },
      };
    },
  },
};
const driver = require("../app/native");
test("Only a successful Windows full-screen Direct3D signal enables gaming limits", () => {
  for (state of [0, 1, 2, 3, 4, 5, 6, 7, 99, null])
    assert.equal(driver.fullScreen(), state === 3);
  state = 3;
  status = -1;
  assert.equal(driver.fullScreen(), false);
  status = 0;
  unavailable = true;
  assert.equal(driver.fullScreen(), false);
  unavailable = false;
  assert.equal(driver.fullScreen(), true);
  assert.equal(bindings, 1);
});
test("A missing shell function leaves the Windows input driver usable", () => {
  unavailable = true;
  delete require.cache[require.resolve("../app/native")];
  const fallback = require("../app/native");
  assert.equal(fallback.fullScreen(), false);
  assert.equal(fallback.active(), 1);
});

test("glass can distinguish an unavailable shell from an ordinary window", () => {
  unavailable = true;
  assert.equal(driver.fullScreenApp(), null);
  unavailable = false;
  for (state of [2, 3, 4, 5]) assert.equal(driver.fullScreenApp(), state !== 5);
});
