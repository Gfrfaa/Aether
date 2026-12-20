const test = require("node:test");
const assert = require("node:assert/strict");
const { WhisperServer, hintFor, hintLimit } = require("../app/whisper");
const { setOption } = require("../app/options");
const { transcribe, usePackagedWhisper } = require("../app/local-services");

const wav = "data:audio/wav;base64,UklGRg==";

test("an empty list changes nothing", () => {
  assert.equal(hintFor({}), "");
  assert.equal(hintFor({ base: "डेस्कटॉप।", apps: ["Spotify"] }), "डेस्कटॉप।");
  assert.equal(hintFor({ base: "x", words: [], apps: [] }), "x");
});

test("the hint is made from the person's words and app names only", () => {
  const hint = hintFor({ words: ["Priya", "Kubernetes"], apps: ["Spotify"] });
  assert.match(hint, /Priya/);
  assert.match(hint, /Kubernetes/);
  assert.match(hint, /Spotify/);
});

test("nothing from the screen can reach it", () => {
  const screen = "Invoice 4821 for Jane Doe, password hunter2";
  // Only the two lists are read: other fields, whatever they hold, are not.
  const hint = hintFor({
    words: ["Priya"],
    apps: ["Spotify"],
    screen,
    text: screen,
    history: [screen],
    files: [screen],
  });
  assert.doesNotMatch(hint, /hunter2|Invoice|Jane/);
  // The server reads its lists when asked, never from a request.
  const server = new WhisperServer("/speech", {
    words: () => ["Priya"],
    apps: ["Spotify"],
  });
  assert.doesNotMatch(server.hint("", screen), /hunter2|Invoice|Jane/);
});

test("words that could be read as commands or markup are dropped", () => {
  const bad = [
    "",
    " ",
    "a;b",
    "rm -rf /|x",
    "$(whoami)",
    "`x`",
    "<b>",
    "line\nbreak",
    "tab\tbed",
    "x".repeat(41),
    42,
    null,
    {},
    ["x"],
    "-leading",
    "http://evil.example",
  ];
  assert.equal(hintFor({ words: bad }), "");
  assert.equal(hintFor({ words: [...bad, "Priya"] }), "Priya.");
});

test("it is bounded, and the person's words come before app names", () => {
  const many = Array.from({ length: 200 }, (_, i) => "Word" + i);
  const hint = hintFor({ words: many, apps: ["Spotify"], base: "base." });
  assert.ok(hint.length <= hintLimit, hint.length);
  assert.ok(hint.startsWith("base."));
  assert.match(hint, /Word0/);
  assert.doesNotMatch(hint, /Spotify/);
  const short = hintFor({ words: ["Priya"], apps: ["Spotify"] });
  assert.ok(short.indexOf("Priya") < short.indexOf("Spotify"));
});

test("repeats are removed whatever their case", () => {
  assert.equal(
    hintFor({ words: ["Priya", "priya", " PRIYA "], apps: ["Priya"] }),
    "Priya.",
  );
});

test("speechWords is a Settings value with a short, plain list", () => {
  assert.deepEqual(setOption({}, "speechWords", ["Priya"]).speechWords, [
    "Priya",
  ]);
  assert.deepEqual(setOption({}, "speechWords", []).speechWords, []);
  for (const bad of [
    "Priya",
    null,
    [1],
    ["a;b"],
    ["x".repeat(41)],
    Array.from({ length: 51 }, (_, i) => "w" + i),
  ])
    assert.throws(() => setOption({}, "speechWords", bad), /couldn’t/);
});

test("apps alone never turn the hint on", () => {
  const server = new WhisperServer("/speech", { apps: ["Spotify"] });
  assert.equal(server.hint("base."), "base.");
  const off = new WhisperServer("/speech", {
    apps: ["Spotify"],
    words: () => [],
  });
  assert.equal(off.hint("base."), "base.");
  const on = new WhisperServer("/speech", {
    apps: ["Spotify"],
    words: () => ["Priya"],
  });
  assert.match(on.hint("base."), /^base\. Priya, Spotify\.$/);
});

test("a transcript that only repeats the hint is dropped", async (t) => {
  const sent = [];
  const server = new WhisperServer("/speech", {
    words: () => ["Priya"],
    apps: ["Spotify"],
  });
  server.start = async () => "http://127.0.0.1:1/x";
  usePackagedWhisper(server);
  t.after(() => usePackagedWhisper(null));
  let reply = " open Priya";
  const request = async (url, init) => {
    if (init?.body) sent.push(init.body.get("prompt"));
    return { ok: true, json: async () => ({ text: reply }) };
  };
  assert.equal(
    await transcribe(wav, request, new AbortController().signal, "en"),
    "open Priya",
  );
  assert.equal(sent[0], "Priya, Spotify.");
  reply = " Priya, Spotify.";
  assert.equal(
    await transcribe(wav, request, new AbortController().signal, "en"),
    "",
  );
});

test("with no words, no prompt is sent for English", async (t) => {
  const sent = [];
  const server = new WhisperServer("/speech", { apps: ["Spotify"] });
  server.start = async () => "http://127.0.0.1:1/x";
  usePackagedWhisper(server);
  t.after(() => usePackagedWhisper(null));
  const request = async (url, init) => {
    if (init?.body) sent.push(init.body.get("prompt"));
    return { ok: true, json: async () => ({ text: "hello" }) };
  };
  await transcribe(wav, request, new AbortController().signal, "en");
  assert.deepEqual(sent, [null]);
});
