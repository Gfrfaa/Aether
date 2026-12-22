const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {
  fromWindow,
  isAudio,
  isRequestId,
  isMediaResult,
  maxAudioBytes,
} = require("../app/ipc-guard");

function fakeWindow() {
  const mainFrame = { name: "main" };
  const webContents = { mainFrame };
  let destroyed = false;
  return {
    webContents,
    isDestroyed: () => destroyed,
    destroy: () => (destroyed = true),
  };
}

test("only the window's own top frame is accepted", () => {
  const bar = fakeWindow();
  const other = fakeWindow();
  assert.equal(
    fromWindow(
      { sender: bar.webContents, senderFrame: bar.webContents.mainFrame },
      bar,
    ),
    true,
  );
  // A frame inside the bar, such as an embedded page.
  assert.equal(
    fromWindow(
      { sender: bar.webContents, senderFrame: { name: "child" } },
      bar,
    ),
    false,
  );
  // Another window that shares the preload, such as the overlay.
  assert.equal(
    fromWindow(
      { sender: other.webContents, senderFrame: other.webContents.mainFrame },
      bar,
    ),
    false,
  );
  assert.equal(fromWindow(undefined, bar), false);
  assert.equal(fromWindow({ sender: bar.webContents }, null), false);
  bar.destroy();
  assert.equal(
    fromWindow(
      { sender: bar.webContents, senderFrame: bar.webContents.mainFrame },
      bar,
    ),
    false,
  );
});

test("audio must be a bounded binary block", () => {
  assert.equal(isAudio(new ArrayBuffer(960)), true);
  assert.equal(isAudio(new Uint8Array(640)), true);
  assert.equal(isAudio(new ArrayBuffer(0)), false);
  assert.equal(isAudio(new ArrayBuffer(maxAudioBytes + 1)), false);
  assert.equal(isAudio("pcm"), false);
  assert.equal(isAudio([1, 2, 3]), false);
  assert.equal(isAudio({ byteLength: 960 }), false);
});

test("capture results carry an image, a recording or a short error", () => {
  assert.equal(isRequestId(1), true);
  assert.equal(isRequestId(0), false);
  assert.equal(isRequestId("1"), false);
  assert.equal(isRequestId(1.5), false);
  assert.equal(isMediaResult("data:image/jpeg;base64,AAAA"), true);
  assert.equal(isMediaResult(new ArrayBuffer(10)), true);
  assert.equal(isMediaResult(null, "Screen capture failed."), true);
  assert.equal(isMediaResult("javascript:alert(1)"), false);
  assert.equal(isMediaResult({ src: "x" }), false);
  assert.equal(isMediaResult(null, "x".repeat(501)), false);
  assert.equal(isMediaResult(null, { message: "x" }), false);
});

// Every handler in the main process checks who sent the message before it
// does anything. A new handler without a check fails here.
test("every IPC handler in main.js checks its sender", () => {
  const source = fs.readFileSync(
    path.join(__dirname, "..", "app", "main.js"),
    "utf8",
  );
  const handlers = [...source.matchAll(/ipcMain\.(on|handle)\("([^"]+)"/g)];
  assert.equal(handlers.length, 26, "found " + handlers.length);
  for (const { 2: name, index } of handlers) {
    // The check comes first: within the handler's first few lines.
    const body = source.slice(index).split("\n").slice(0, 5).join("\n");
    assert.match(
      body,
      /fromBar\(event\)|working\?\.pressed\(event\)|ours\(event\)|setup\?\.owns\(event\)|settingsWindow\.owns\(event\)/,
      'ipcMain handler "' + name + '" must check its sender',
    );
  }
  // handle() and setupHandler() wrap their own check.
  assert.match(
    source,
    /function handle\(name, fn\) \{\n\s+setupHandler\(name, \(event, \.\.\.args\) => \{\n\s+if \(!ours\(event\)\)/,
  );
});

test("the tray menu checks the frame as well as the window", () => {
  const source = fs.readFileSync(
    path.join(__dirname, "..", "app", "presence.js"),
    "utf8",
  );
  const menu = [
    ...source.matchAll(/ipcMain\.on\("menu:[^"]+", \(event[^\n]*\n(.*)\n/g),
  ];
  assert.equal(menu.length, 2);
  for (const [, line] of menu)
    assert.match(line, /fromWindow\(event, this\.menu\)/);
});

test("the task sheet's handler checks the bar, the act and the id first", () => {
  const source = fs.readFileSync(
    path.join(__dirname, "..", "app", "main.js"),
    "utf8",
  );
  const start = source.indexOf('ipcMain.on("task"');
  const body = source.slice(start, source.indexOf("\n});\n", start));
  assert.match(
    body,
    /if \(!fromBar\(event\) \|\| !taskActs\.includes\(act\)\) return;/,
  );
  assert.match(body, /typeof id !== "string" \|\| id\.length > 64/);
  // Nothing on it approves: no review, permission or approval call.
  assert.doesNotMatch(body, /approve|review|permission/i);
});
