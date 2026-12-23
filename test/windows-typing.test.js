const { test } = require("node:test");
const assert = require("node:assert/strict");

// The Windows driver against a user32.dll with an app that is behind: it reads
// what it was sent only after everything went out. A character without a key has
// one place in Windows, so such an app finds the newest one there for the others
// too. This is what the new Notepad did on the owner's laptop: "one two three"
// became "nne two three". Each test file runs in its own process, so the
// platform override stays here.
Object.defineProperty(process, "platform", { value: "win32" });
let box = "RichEditD2DPT",
  blocked = false,
  sent = [],
  posted = [];
const calls = {
  SendInput(count, input) {
    sent.push({
      vk: input.readUInt16LE(8),
      code: input.readUInt16LE(10),
      flags: input.readUInt32LE(12),
    });
    return count;
  },
  GetGUIThreadInfo(thread, info) {
    assert.equal(thread, 0);
    assert.equal(info.readUInt32LE(0), 72);
    if (box === null) return 0;
    info.writeBigUInt64LE(box ? 77n : 0n, 16);
    return 1;
  },
  GetClassNameW(window, name) {
    assert.equal(window, 77n);
    name.write(box, "utf16le");
    return box.length;
  },
  PostMessageW(window, message, code) {
    assert.equal(window, 77n);
    if (blocked) return 0;
    posted.push([message, code]);
    return 1;
  },
};
const user32 = {
  func: (signature) =>
    calls[/(\w+)\(/.exec(signature)?.[1]] ??
    // Nothing is held, and any other call is not part of typing.
    (() => 0),
};
const koffi = require.resolve("koffi");
require.cache[koffi] = {
  id: koffi,
  filename: koffi,
  loaded: true,
  exports: { load: () => user32 },
};
const driver = require("../app/native");
test.beforeEach(() => {
  box = "RichEditD2DPT";
  blocked = false;
  sent = [];
  posted = [];
});

// What the app that is behind makes of all of it.
function arrived() {
  const newest = sent.findLast(({ flags }) => flags & 4)?.code;
  return [
    ...sent
      .filter(({ flags }) => !(flags & 2))
      .map(() => String.fromCharCode(newest)),
    ...posted
      .filter(([message]) => message !== 0x101)
      .map(([, code]) => (code === 13 ? "\n" : String.fromCharCode(code))),
  ].join("");
}

test("text arrives whole in Windows' own text boxes, also when the app is behind (L4)", () => {
  for (box of ["RichEditD2DPT", "Edit", "RichEdit50W"])
    for (const text of [
      "one two three",
      "Hello from Aether (1): it's ok?",
      "É — 你好 🌐🌐",
      "Red\nBlue\n\nend",
    ]) {
      driver.type(text);
      assert.equal(arrived(), text, box);
      assert.deepEqual(sent, []);
      posted = [];
    }
});

test("a line break is Return for the newer text box and a character for the older one", () => {
  driver.type("\n");
  assert.deepEqual(posted, [
    [0x100, 13],
    [0x101, 13],
  ]);
  posted = [];
  box = "Edit";
  driver.type("\n");
  assert.deepEqual(posted, [[0x102, 13]]);
});

test("any other app gets its characters as input, as before", () => {
  for (box of ["Chrome_RenderWidgetHostHWND", "EditorHost", "", null]) {
    driver.type("ab");
    assert.deepEqual(posted, []);
    assert.deepEqual(
      sent.map(({ vk, code, flags }) => [vk, code, flags]),
      [
        [0, 97, 4],
        [0, 97, 6],
        [0, 98, 4],
        [0, 98, 6],
      ],
    );
    sent = [];
  }
});

test("a text box that refuses says so", () => {
  blocked = true;
  assert.throws(() => driver.type("a"), /Windows blocked input/);
});
