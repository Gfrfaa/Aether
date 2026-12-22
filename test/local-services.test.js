const test = require("node:test");
const assert = require("node:assert/strict");
const {
  studioModel,
  verifyOllama,
  discover,
  transcribe,
} = require("../app/local-services");

const ok = (data) => ({ ok: true, json: async () => data });
const wav = "data:audio/wav;base64,UklGRg==";

test("studioModel and verifyOllama reject JSON null and non-array metadata cleanly", async () => {
  await assert.rejects(
    studioModel(async () => ok(null)),
    /MonstarX Studio/,
  );
  await assert.rejects(
    studioModel(async () => ok({ data: "bad" })),
    /MonstarX Studio/,
  );
  await assert.rejects(
    verifyOllama("qwen3-vl:2b", async () => ok(null)),
    /vision support/,
  );
  await assert.rejects(
    verifyOllama("qwen3-vl:2b", async () => ok({ capabilities: "vision" })),
    /vision support/,
  );
});

test("discover skips null or malformed Ollama model entries instead of failing discovery", async () => {
  const result = await discover(
    "ollama",
    async () =>
      ok({
        models: [
          null,
          { name: 123 },
          { name: "qwen3-vl:2b-instruct" },
          { name: "remote-tag", remote_host: "https://example.com" },
        ],
      }),
    false,
  );
  assert.equal(result.error, "");
  assert.deepEqual(result.models, ["qwen3-vl:2b-instruct"]);

  const nonArray = await discover(
    "ollama",
    async () => ok({ models: "bad" }),
    false,
  );
  assert.deepEqual(nonArray.models, []);
  assert.match(nonArray.error, /Install a local vision model/);
});

test("transcribe reports clean errors on JSON null and non-JSON 200 responses", async () => {
  await assert.rejects(
    transcribe(wav, async () => ok(null), new AbortController().signal),
    /Missing local transcript/,
  );
  await assert.rejects(
    transcribe(
      wav,
      async () => ({
        ok: true,
        json: async () => {
          throw new SyntaxError("Unexpected token <");
        },
      }),
      new AbortController().signal,
    ),
    /Local speech recognition failed/,
  );
});

test("transcribe explains a Whisper timeout instead of the abort message", async () => {
  const timedOut = async () => {
    throw new DOMException(
      "The operation was aborted due to timeout",
      "TimeoutError",
    );
  };
  await assert.rejects(
    transcribe(wav, timedOut, new AbortController().signal),
    /Local Whisper took more than 30 seconds/,
  );
});

test("Whisper can time out while reading the response body", async () => {
  const request = async () => ({
    ok: true,
    async json() {
      throw new DOMException("deadline", "TimeoutError");
    },
  });
  await assert.rejects(
    transcribe(wav, request, new AbortController().signal),
    /Local Whisper took more than 30 seconds/,
  );
});

test("transcribe keeps the original error when the caller cancelled", async () => {
  const controller = new AbortController();
  controller.abort();
  const timedOut = new DOMException(
    "The operation was aborted due to timeout",
    "TimeoutError",
  );
  await assert.rejects(
    transcribe(
      wav,
      async () => {
        throw timedOut;
      },
      controller.signal,
    ),
    (error) => error === timedOut,
  );
});

test("speech is recognised as English, on this computer, with no hint and no translation", async () => {
  const seen = [];
  const request = async (url, { body, method, redirect }) => {
    assert.equal(new URL(url).hostname, "127.0.0.1");
    assert.deepEqual([method, redirect], ["POST", "error"]);
    assert.equal(body.get("file").type, "audio/wav");
    seen.push([
      body.get("language"),
      body.get("translate"),
      body.get("prompt"),
    ]);
    return ok({ text: " open 電卓。" });
  };
  const text = await transcribe(wav, request, new AbortController().signal);
  assert.deepEqual(seen, [["en", "false", null]]);
  // A word Whisper writes in another script is kept as it was heard.
  assert.equal(text, "open 電卓");
});
