// The role “chat” of Claude Code (D61) and the list of Claude instances. Fakes
// only: no real `claude` is started and nothing is sent.
const test = require("node:test");
const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const { PassThrough, Writable } = require("node:stream");
const {
  ClaudeCode,
  claudeArgs,
  roleSchemas,
  rolePrompts,
  roundText,
  stdinMessage,
} = require("../app/intelligence/claude-code");
const { Roles, chatLimits, checkRoleReply } = require("../app/roles");

const picture = "data:image/jpeg;base64,/9j/AAAA";
const init = {
  type: "system",
  subtype: "init",
  apiKeySource: "none",
  tools: ["StructuredOutput"],
  permissionMode: "default",
};
// `answers(io)` runs once the one message has arrived.
function claudeWith(answers = () => {}, options = {}) {
  const calls = [];
  const spawn = (file, args) => {
    const child = new EventEmitter();
    child.stdout = new PassThrough();
    child.stderr = new PassThrough();
    const io = {
      args,
      input: "",
      kills: 0,
      send: (value) => child.stdout.write(JSON.stringify(value) + "\n"),
      result: (structured_output) =>
        io.send({
          type: "result",
          subtype: "success",
          is_error: false,
          structured_output,
        }),
    };
    child.stdin = new Writable({
      write(chunk, _encoding, done) {
        io.input += chunk;
        done();
      },
    });
    child.stdin.on("finish", () => answers(io));
    child.kill = () => {
      io.kills++;
      setImmediate(() => child.emit("close", null, "SIGTERM"));
      return true;
    };
    calls.push(io);
    io.send(init);
    return child;
  };
  const claude = new ClaudeCode({
    spareRole: "chat",
    find: () => ({ file: "claude" }),
    exec: async (_file, args) => ({
      code: 0,
      stdout:
        args[0] === "--version"
          ? "2.1.353"
          : '{"authMethod":"claude.ai","loggedIn":true}',
    }),
    spawn,
    env: {},
    ...options,
  });
  return { claude, calls };
}
const until = async (check) => {
  for (let i = 0; i < 400 && !check(); i++)
    await new Promise((done) => setTimeout(done, 5));
  assert.ok(check());
};
const data = (text) => JSON.parse(text.split("\n")[1]);

test("the chat gets no tool, no picture and a reply of words only", () => {
  const args = claudeArgs({ role: "chat" });
  assert.deepEqual(args.slice(-2), ["--tools", ""]);
  assert.ok(!args.includes("--allowedTools"));
  for (const flag of [
    "--safe-mode",
    "--strict-mcp-config",
    "--disable-slash-commands",
    "--no-session-persistence",
  ])
    assert.ok(args.includes(flag), flag);
  assert.deepEqual(Object.keys(roleSchemas.chat.properties), ["answer"]);
  assert.equal(roleSchemas.chat.additionalProperties, false);
  assert.throws(
    () => claudeArgs({ role: "chat", mode: "image" }),
    /never sees/,
  );
  assert.match(rolePrompts.chat, /You have no tools/);
  // A task's roles can't ask it.
  assert.rejects(new Roles({ provider: { request() {} } }).ask("chat", {}));
});

test("a reply with anything but an answer is refused whole", () => {
  assert.deepEqual(checkRoleReply("chat", { answer: " Hi " }), {
    answer: "Hi",
    cut: false,
  });
  for (const extra of [
    { steps: [] },
    { steps: [{ action: "open", text: "Chrome" }] },
    { device: [] },
    { mcp: [] },
    { lookup: "x" },
    { pc: "x" },
  ])
    assert.throws(() => checkRoleReply("chat", { answer: "Hi", ...extra }));
  for (const bad of [{}, { answer: "" }, { answer: 1 }, null, [], "Hi"])
    assert.throws(() => checkRoleReply("chat", bad));
});

test("a longer answer is cut and says so", () => {
  const most = "a".repeat(chatLimits.answer);
  assert.equal(checkRoleReply("chat", { answer: most }).cut, false);
  const long = checkRoleReply("chat", { answer: most + "b" });
  assert.equal(long.answer, most);
  assert.equal(long.cut, true);
});

test("the message is one line of data, whole, without what isn't the chat's", () => {
  const paste = "line one\nline two \u2028 end";
  const text = roundText(
    {
      request: "Why?",
      pastes: [paste],
      earlier: [
        { from: "person", text: "Hello", pastes: ["x"], pasted: true },
        { from: "claude", text: "Hi", at: 3, web: true },
      ],
      preferences: "Short, please",
      notes: ["I play Fortnite"],
      about: "I make games",
      screenshot: picture,
      hints: "Send button",
      history: [{ steps: [] }],
      mcpTools: [{ tool: "mcp.a.b" }],
      skills: [{ name: "x", instructions: "y" }],
    },
    "text",
    "chat",
  );
  assert.equal(text.split("\n").length, 2);
  assert.deepEqual(data(text), {
    preferences: "Short, please",
    notes: ["I play Fortnite"],
    about: "I make games",
    earlier: [
      { from: "person", text: "Hello", pasted: ["x"] },
      { from: "you", text: "Hi" },
    ],
    pasted: [paste],
    request: "Why?",
  });
});

test("40,000 characters go whole, one more is refused, and so is too much before", () => {
  const input = (request, pastes, earlier) => ({ request, pastes, earlier });
  const half = "a".repeat(20000);
  const sent = data(roundText(input(half, [half]), "text", "chat"));
  assert.equal(sent.request.length + sent.pasted[0].length, 40000);
  const refused = (value) =>
    assert.throws(() => roundText(value, "text", "chat"), /Nothing was sent/);
  refused(input(half, [half + "a"]));
  refused(input("", []));
  const earlier = Array(3).fill({ from: "claude", text: half });
  assert.ok(roundText(input("a", [], earlier), "text", "chat"));
  refused(input("a", [], [...earlier, { from: "person", text: "b" }]));
});

test("Ask never sends a picture, even with the owner's picture check on", async () => {
  const { claude, calls } = claudeWith((io) => io.result({ answer: "Hi" }), {
    imageVerified: true,
    imageProof: () => true,
  });
  const reply = await claude.request(
    { request: "Look at this", screenshot: picture },
    { role: "chat", tier: "standard" },
  );
  assert.equal(reply.answer, "Hi");
  assert.equal(reply.sawScreen, false);
  assert.ok(!calls[0].input.includes("base64"));
  assert.ok(!calls[0].input.includes("image"));
  assert.throws(() => stdinMessage({ request: "a" }, "image", "chat"));
});

test("the chat's spare waits for a chat message and serves it", async () => {
  const { claude, calls } = claudeWith(
    (io) => {
      io.send({
        type: "stream_event",
        event: {
          type: "content_block_delta",
          delta: { type: "input_json_delta", partial_json: '{"answer":"Two ' },
        },
      });
      io.send({
        type: "stream_event",
        event: {
          type: "content_block_delta",
          delta: { type: "input_json_delta", partial_json: 'words"}' },
        },
      });
      io.result({ answer: "Two words" });
    },
    { imageVerified: true },
  );
  assert.equal(await claude.warm({ tier: "standard" }), true);
  assert.equal(calls.length, 1);
  assert.ok(calls[0].args.includes(rolePrompts.chat));
  assert.equal(calls[0].input, "");
  let streamed = "";
  const reply = await claude.request(
    { request: "Hello" },
    { role: "chat", tier: "standard", onText: (text) => (streamed += text) },
  );
  assert.equal(calls.length, 1, "no second process");
  assert.equal(streamed, "Two words");
  assert.equal(reply.answer, "Two words");
  claude.close();
});

test("a chat's spare never serves a task, nor a task's the chat", async () => {
  const { claude, calls } = claudeWith((io) =>
    io.result({ answer: "Hi", steps: [] }),
  );
  await claude.warm({ tier: "standard" });
  await claude.request({ objective: "Hello" }, { tier: "standard" });
  assert.equal(calls.length, 2);
  assert.equal(calls[0].input, "");
  claude.close();
});

test("ending one instance leaves the other", async () => {
  const one = claudeWith();
  const two = claudeWith();
  const asked = two.claude.request({ request: "Hello" }, { role: "chat" });
  asked.catch(() => {});
  await until(() => two.calls[0]?.input);
  one.claude.disconnect();
  one.claude.cancel();
  assert.equal(two.calls[0].kills, 0);
  assert.equal(two.claude.disconnected, false);
  // Which is why main.js tells each of them.
  two.claude.disconnect();
  two.claude.cancel();
  await assert.rejects(asked, { code: "cancelled" });
  assert.equal(two.calls[0].kills, 1);
  await assert.rejects(two.claude.request({ request: "a" }, { role: "chat" }), {
    code: "disconnected",
  });
  assert.equal(two.calls.length, 1);
});
