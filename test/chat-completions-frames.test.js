const test = require("node:test");
const assert = require("node:assert/strict");
const { createServer } = require("node:http");
const { CustomGateway } = require("../app/vercel");
const { OpenAI } = require("../app/openai");
const { defaults } = require("../app/providers");

const note =
  "Fresh screenshot is unchanged. Refer to the last image in this turn.";
// A synthetic frame about the size of a real 1440 px JPEG screenshot.
const frame = (fill) =>
  "data:image/jpeg;base64," + Buffer.alloc(150000, fill).toString("base64");

const toolCall = (id) => ({
  choices: [
    {
      finish_reason: "tool_calls",
      message: {
        role: "assistant",
        tool_calls: [
          {
            id,
            type: "function",
            function: {
              name: "desktop",
              arguments: JSON.stringify({
                steps: [{ action: "scroll", dy: 600 }],
              }),
            },
          },
        ],
      },
    },
  ],
});
const answer = { choices: [{ message: { content: "Done." } }] };

// A fake chat completions server: two tool calls, then an answer, for each
// request. It records every body exactly as received.
async function fakeServer() {
  const bodies = [];
  let calls = 0;
  const server = createServer((req, res) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      const raw = Buffer.concat(chunks);
      bodies.push({ bytes: raw.length, json: JSON.parse(raw) });
      const step = bodies.length % 3;
      res.setHeader("Content-Type", "application/json");
      res.end(
        JSON.stringify(step === 0 ? answer : toolCall("call-" + ++calls)),
      );
    });
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  return { server, bodies, port: server.address().port };
}

function gateway(port, frames, hints) {
  const log = { done: [], errors: [] };
  let n = 0;
  const client = new CustomGateway("sample", {
    baseUrl: `http://127.0.0.1:${port}/v1`,
    model: "vision/model",
    preferences: "",
    arm() {},
    cancel() {},
    status() {},
    frame: async () => frames[n++ % frames.length],
    observe: hints && (async () => "Controls: Save button"),
    act: async () => "Scrolled",
    done: (text) => log.done.push(text),
    error: (text) => log.errors.push(text),
  });
  return { client, log };
}

const users = (body) => body.messages.filter((m) => m.role === "user");
const images = (body) =>
  users(body).flatMap((m) =>
    Array.isArray(m.content)
      ? m.content.filter((p) => p.type === "image_url")
      : [],
  );
const texts = (message) =>
  message.content.filter((p) => p.type === "text").map((p) => p.text);

test("an unchanged frame is not attached again and the model is told so", async (t) => {
  const { server, bodies, port } = await fakeServer();
  t.after(() => server.close());
  const same = frame(1);
  const { client, log } = gateway(port, [same], true);
  await client.ask("Scroll down");
  assert.deepEqual(log.errors, []);
  assert.deepEqual(log.done, ["Done."]);
  assert.equal(bodies.length, 3);
  for (const { json } of bodies) {
    // There is always exactly one picture, and it is the current screen.
    assert.equal(images(json).length, 1);
    assert.equal(images(json)[0].image_url.url, same);
  }
  const [first, second, third] = bodies.map((b) => users(b.json));
  assert.deepEqual(texts(first[0]), ["Scroll down", "Controls: Save button"]);
  // The earlier message stays exactly as it was sent.
  assert.deepEqual(second[0], first[0]);
  assert.deepEqual(texts(second[1]), [
    "Updated screen after your actions.",
    note,
    "Controls: Save button",
  ]);
  assert.equal(images({ messages: [second[1]] }).length, 0);
  assert.deepEqual(third.slice(0, 2), second);
  assert.deepEqual(texts(third[2]), texts(second[1]));
  // The start of each request is the whole of the one before.
  const start = (body) => JSON.stringify(body.messages).slice(0, -1);
  assert.ok(start(bodies[1].json).startsWith(start(bodies[0].json)));
  assert.ok(start(bodies[2].json).startsWith(start(bodies[1].json)));
});

test("a changed frame is attached and only the latest picture is kept", async (t) => {
  const { server, bodies, port } = await fakeServer();
  t.after(() => server.close());
  const a = frame(1),
    b = frame(2);
  const { client } = gateway(port, [a, b]);
  await client.ask("Scroll down");
  assert.equal(bodies.length, 3);
  const second = users(bodies[1].json);
  assert.deepEqual(second[0].content, [{ type: "text", text: "Scroll down" }]);
  assert.deepEqual(texts(second[1]), ["Updated screen after your actions."]);
  assert.deepEqual(images(bodies[1].json), [
    { type: "image_url", image_url: { url: b } },
  ]);
  assert.deepEqual(images(bodies[2].json), [
    { type: "image_url", image_url: { url: a } },
  ]);
  assert.ok(!JSON.stringify(bodies[2].json).includes(note));
});

test("when the screen changes after an unchanged round, earlier rounds keep only their first part", async (t) => {
  const { server, bodies, port } = await fakeServer();
  t.after(() => server.close());
  const a = frame(1),
    b = frame(2);
  const { client } = gateway(port, [a, a, b], true);
  await client.ask("Scroll down");
  assert.equal(bodies.length, 3);
  const third = users(bodies[2].json);
  assert.deepEqual(third[0].content, [{ type: "text", text: "Scroll down" }]);
  assert.deepEqual(third[1].content, [
    { type: "text", text: "Updated screen after your actions." },
  ]);
  assert.deepEqual(third[2].content, [
    { type: "text", text: "Updated screen after your actions." },
    { type: "text", text: "Controls: Save button" },
    { type: "image_url", image_url: { url: b } },
  ]);
  assert.ok(!JSON.stringify(bodies[2].json).includes(note));
});

test("the first frame is always sent and a new request starts again", async (t) => {
  const { server, bodies, port } = await fakeServer();
  t.after(() => server.close());
  const same = frame(3);
  const { client } = gateway(port, [same]);
  await client.ask("Scroll down");
  await client.ask("Scroll down again");
  assert.equal(bodies.length, 6);
  const fourth = users(bodies[3].json);
  // The new request's own first message carries the picture.
  assert.equal(images({ messages: [fourth.at(-1)] }).length, 1);
  assert.deepEqual(texts(fourth.at(-1)), ["Scroll down again"]);
  assert.equal(images(bodies[3].json).length, 1);
});

test("frames that can't be compared are always attached", async (t) => {
  const { server, bodies, port } = await fakeServer();
  t.after(() => server.close());
  const { client } = gateway(port, ["https://example.com/screen.jpg"]);
  await client.ask("Scroll down");
  assert.equal(bodies.length, 3);
  const second = users(bodies[1].json);
  assert.equal(images({ messages: [second[1]] }).length, 1);
  assert.ok(!JSON.stringify(bodies[1].json).includes(note));
});

test("the request-size difference is measured on the fake server", async (t) => {
  const { server, bodies, port } = await fakeServer();
  t.after(() => server.close());
  // Same-size frames that differ in one byte behave as without dedupe.
  await gateway(port, [frame(1), frame(2)], true).client.ask("Scroll down");
  await gateway(port, [frame(1)], true).client.ask("Scroll down");
  const without = bodies[1].bytes,
    withDedupe = bodies[4].bytes;
  t.diagnostic(
    `second request: ${without} bytes without dedupe, ${withDedupe} with`,
  );
  // Only one picture is in either request. The dedupe keeps the earlier
  // round's hint and adds the note, so its request is slightly larger.
  assert.ok(Math.abs(without - withDedupe) < 1000);
  assert.equal(images(bodies[1].json).length, 1);
  assert.equal(images(bodies[4].json).length, 1);
});

test("OpenAI's Responses input keeps one picture for an unchanged frame", async () => {
  const same = frame(4);
  const inputs = [];
  let n = 0;
  const stream = (output) =>
    new Response(
      `event: response.completed\ndata: ${JSON.stringify({
        type: "response.completed",
        response: { status: "completed", output },
      })}\n\n`,
      { headers: { "Content-Type": "text/event-stream" } },
    );
  const bot = new OpenAI(
    "synthetic",
    {
      model: defaults.openai,
      preferences: "",
      arm() {},
      cancel() {},
      status() {},
      frame: async () => same,
      act: async () => "Scrolled",
      error: assert.fail,
      done() {},
    },
    async (url, init) => {
      inputs.push(JSON.parse(init.body).input);
      return stream(
        ++n === 1
          ? [
              {
                type: "function_call",
                status: "completed",
                call_id: "call-1",
                name: "desktop",
                arguments: JSON.stringify({
                  steps: [{ action: "scroll", dy: 600 }],
                }),
              },
            ]
          : [
              {
                type: "message",
                role: "assistant",
                content: [{ type: "output_text", text: "Done." }],
              },
            ],
      );
    },
  );
  await bot.ask("Scroll down");
  assert.equal(inputs.length, 2);
  const parts = inputs[1]
    .filter((item) => item.role === "user")
    .flatMap((item) => item.content);
  assert.equal(parts.filter((p) => p.type === "input_image").length, 1);
  assert.ok(parts.some((p) => p.text === note));
});
