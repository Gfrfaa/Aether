// Synthetic GDI handles only. A selected bitmap cannot be deleted or read.
const test = require("node:test");
const assert = require("node:assert/strict");
const { createStrip } = require("../app/strip");
const rect = { x: -4, y: 0, width: 2, height: 2 };

function fake(fail = {}) {
  const log = [],
    buffers = [];
  let selected = "original";
  const calls = {
    GetDC: () => "screen",
    CreateCompatibleDC: () => {
      selected = "original";
      return "memory";
    },
    CreateCompatibleBitmap: () => "bitmap",
    SelectObject(_, next) {
      const old = selected;
      selected = next;
      return old;
    },
    GetDIBits(_, bitmap, start, height, data) {
      if (selected === bitmap) throw Error("still selected");
      buffers.push(data);
      data.fill(8);
      return height;
    },
    DeleteObject: (bitmap) => Number(selected !== bitmap),
    DeleteDC() {
      selected = null;
      return 1;
    },
    DwmFlush: () => 0,
  };
  const ffi = {
    load: () => ({
      func(signature) {
        const name = /(\w+)\(/.exec(signature)[1];
        const call = (...args) => {
          log.push(name);
          const nth = log.filter((n) => n === name).length;
          if (fail[name] === nth) return null;
          if (fail[name] === -nth) throw Error("native error");
          if (name === "DwmFlush" && fail.compose) return -1;
          return calls[name] ? calls[name](...args) : 1;
        };
        call.async = (...args) => {
          const cb = args.pop();
          try {
            cb(null, call(...args));
          } catch (e) {
            cb(e);
          }
        };
        return call;
      },
    }),
  };
  return { strip: createStrip(ffi), log, buffers };
}

test("bad dimensions fail before any native allocation", async () => {
  for (const width of [0, -1, 2.5, 8193]) {
    const { strip, log } = fake();
    await assert.rejects(strip.read({ ...rect, width }));
    assert.deepEqual(log, []);
  }
});

test("partial acquisition unwinds only acquired handles", async () => {
  for (const [name, cleanup] of [
    ["GetDC", []],
    ["CreateCompatibleDC", ["ReleaseDC"]],
    ["CreateCompatibleBitmap", ["DeleteDC", "ReleaseDC"]],
    ["SelectObject", ["DeleteObject", "DeleteDC", "ReleaseDC"]],
  ])
    for (const failure of [1, -1]) {
      const { strip, log } = fake({ [name]: failure });
      await assert.rejects(strip.read(rect), undefined, name);
      assert.deepEqual(
        log.filter((n) => /^(Delete|Release)/.test(n)).sort(),
        [...cleanup].sort(),
      );
      assert.ok(!log.includes("BitBlt"));
    }
});

test("a failed restore or reselection ends the read and wipes it", async () => {
  for (const n of [2, 3]) {
    const { strip, log, buffers } = fake({ SelectObject: n });
    await assert.rejects(strip.read(rect));
    assert.equal(log.includes("GetDIBits"), n === 3);
    assert.ok(log.includes("DeleteObject"));
    assert.ok(buffers.every((b) => b.every((n) => !n)));
    await strip.read(rect);
    strip.clear();
  }
});

test("whatever fails while it cleans up, both buffers are wiped and nothing is lost", async () => {
  for (const fail of [
    { PatBlt: -1 },
    { GdiFlush: 1 },
    { SelectObject: 7 },
    { DeleteObject: 1 },
    { DeleteDC: -1 },
  ]) {
    const { strip, log, buffers } = fake(fail);
    await strip.read(rect);
    await strip.read(rect);
    assert.equal(new Set(buffers).size, 2);
    strip.clear();
    assert.ok(buffers.every((b) => b.every((n) => !n)));
    assert.ok(log.includes("ReleaseDC"));
    const times = (what) => log.filter((n) => n === what).length;
    // A bitmap that stayed selected only goes when its DC went first.
    assert.ok(log.indexOf("DeleteDC") < log.indexOf("DeleteObject"));
    // The next read frees what was left and starts with new handles.
    assert.ok(await strip.read(rect));
    if (fail.DeleteDC) assert.equal(times("DeleteDC"), 2);
    if (fail.DeleteObject) assert.equal(times("DeleteObject"), 2);
    assert.equal(times("GetDC"), 2);
    strip.clear();
    assert.equal(times("ReleaseDC"), 2);
  }
});

test("a failed compositor HRESULT is not a drawn frame", async () => {
  const { strip } = fake({ compose: true });
  await assert.rejects(strip.drawn());
});
