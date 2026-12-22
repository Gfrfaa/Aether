// One web search inside a request (D30, PRODUCT.md SEARCH-1 to SEARCH-12),
// through main.js and the real Claude client. Fake drivers and a fake
// ClaudeCode only: nothing is searched.
const test = require("node:test");
const assert = require("node:assert/strict");
const { loadMain, desk, ended, lastEnd } = require("./fixtures/main-harness");

const found = {
  answer: "Play Luna.",
  sources: ["IGN", "Fandom"],
  searched: true,
};
const wants = { answer: "", steps: [], lookup: "Best characters in Game X?" };
// Claude's answers by role. `replies` are the usual round's, in order.
function start(
  t,
  { replies = [wants], result = found, config = {}, ...options } = {},
) {
  const main = loadMain(t, {
    platform: "win32",
    driver: desk(),
    request: async (input, { role = "doer", signal }) => {
      if (role === "researcher")
        return typeof result === "function" ? result(signal) : result;
      if (role === "planner") return { outline: [] };
      return {
        sawScreen: false,
        ...(replies.shift() ?? { answer: "Known.", steps: [] }),
      };
    },
    ...options,
  });
  main.inside.setConfig({ provider: "claude", ...config });
  // What the real provider asks main.js.
  main.claude.instance.roles = true;
  main.claude.instance.searchOn = main.claude.options.searchOn;
  return main;
}
const roles = (main) =>
  main.claude.requests.map((r) => r.options.role ?? "doer");
async function until(ready) {
  for (let i = 0; i < 200 && !ready(); i++)
    await new Promise((resolve) => setTimeout(resolve, 5));
  assert.ok(ready());
}

test("a question Claude can't answer is searched once, and that answer ends the request", async (t) => {
  const main = start(t, {
    config: { preferences: "Be short.", brainTier: "strongest" },
  });
  await main.command("I'm in Game X. Which character should I play?");
  assert.deepEqual(roles(main), ["doer", "researcher"]);
  assert.equal(main.claude.requests[0].input.lookup, true);
  const { input, options } = main.claude.requests[1];
  assert.deepEqual(Object.keys(input).sort(), [
    "lookup",
    "objective",
    "preferences",
  ]);
  assert.equal(
    input.objective,
    "I'm in Game X. Which character should I play?",
  );
  assert.equal(input.lookup, wants.lookup);
  assert.match(input.preferences, /Be short\./);
  assert.equal(options.tier, "strongest");
  const end = lastEnd(main);
  assert.equal(end.kind, "reply");
  assert.equal(end.text, "Play Luna.\n\nSources: IGN, Fandom");
  assert.equal(end.note, "From a web search.");
  assert.ok(JSON.stringify(main.sent).includes("Searching the web…"));
  // The round is counted: 20, less this one.
  assert.equal(
    main.inside.tasks.finished.at(-1)?.rounds ??
      main.inside.tasks.current.rounds,
    19,
  );
  // The next request carries nothing the search said.
  await main.command("Which one is easiest?");
  assert.doesNotMatch(
    JSON.stringify(main.claude.requests.at(-1).input),
    /Luna|IGN/,
  );
});

test("“search the web for” and “look up” go straight to the search", async (t) => {
  for (const text of [
    "search the web for GTA 6 release date",
    "look up GTA 6 release date",
  ]) {
    const main = start(t);
    await main.command(text);
    assert.deepEqual(roles(main), ["researcher"], text);
    assert.equal(main.claude.requests[0].input.lookup, "GTA 6 release date");
    assert.equal(lastEnd(main).note, "From a web search.");
  }
  // Said, too: the real client over a fake recording.
  const main = start(t, { replies: [] });
  await main.command("Hello");
  const { live } = main.inside.now();
  live.speech.transcript = async () => "Look up GTA 6 release date";
  await live.ask(null, Buffer.alloc(10));
  assert.deepEqual(roles(main), ["doer", "researcher"]);
});

test("a direct search right after another request isn't joined to it", async (t) => {
  const main = start(t, { replies: [{ answer: "Hi", steps: [] }] });
  await main.command("Tell me about cats");
  await main.command("look up the price of cat food");
  assert.equal(main.claude.requests.at(-1).options.role, "researcher");
  assert.equal(
    main.claude.requests.at(-1).input.objective,
    "look up the price of cat food",
  );
});

test("a private question is refused before anything is searched, and the person is told", async (t) => {
  for (const [text, replies] of [
    ["who sent this?", [{ ...wants, lookup: "who is me@example.com" }]],
    ["look up +91 98765 43210", []],
    // A clean question, but the search would get the whole request.
    ["Which bank issued my card 4111 1111 1111 1111?", [wants]],
  ]) {
    const main = start(t, { replies });
    await main.command(text);
    assert.ok(!roles(main).includes("researcher"));
    assert.match(lastEnd(main).text, /^Aether didn’t search the web\./);
    assert.equal(lastEnd(main).note, undefined);
  }
});

test("switched off, no search is offered or run, and Claude answers itself", async (t) => {
  const main = start(t, { config: { searchWeb: false }, replies: [] });
  assert.equal(main.claude.options.searchOn(), false);
  await main.command("look up GTA 6 release date");
  assert.deepEqual(roles(main), ["doer"]);
  assert.equal(main.claude.requests[0].input.lookup, false);
  assert.match(lastEnd(main).text, /^Known\./);
});

test("on by default for Claude only; another AI never gets it", (t) => {
  const main = start(t);
  const on = () => main.claude.options.searchOn();
  assert.equal(on(), true);
  assert.equal(main.inside.settings().searchWeb, true);
  main.inside.setConfig({ provider: "chatgpt" });
  assert.equal(on(), false);
  main.inside.setConfig({ provider: "claude", searchWeb: false });
  assert.equal(on(), false);
  assert.equal(main.inside.settings().searchWeb, false);
});

test("autonomous mode doesn't let Claude start a search; the person still can", async (t) => {
  const main = start(t, { replies: [] });
  await main.command("autonomous 5m");
  await main.command("Which character should I play?");
  assert.equal(main.claude.requests.at(-1).input.lookup, false);
  await main.command("look up GTA 6 release date");
  assert.equal(main.claude.requests.at(-1).options.role, "researcher");
});

test("a round that carries a skill or a tool server's list offers no search", async (t) => {
  for (const extra of [
    {
      skills: () => [{ name: "a", instructions: "Look up things.", tools: [] }],
    },
    {
      mcpTools: () => [
        { tool: "mcp.files.read", about: "Look up things.", inputs: {} },
      ],
    },
  ]) {
    const main = start(t, {
      replies: [{ answer: "One", steps: [] }, wants, wants, wants],
    });
    await main.command("Hello");
    Object.assign(main.inside.now().live, extra);
    await main.command("Which character should I play?");
    assert.ok(!roles(main).includes("researcher"));
    assert.equal(main.claude.requests.at(-1).input.lookup, false);
  }
});

test("only one search in a request, and a failed one isn't tried again", async (t) => {
  const { ProviderError, errors } = require("../app/intelligence/provider");
  const main = start(t, {
    result: () => {
      throw new ProviderError(errors.timeout, "late");
    },
  });
  await main.command("Which character should I play?");
  assert.deepEqual(roles(main), ["doer", "researcher"]);
  assert.match(
    JSON.stringify(main.sent.at(-1)) + JSON.stringify(lastEnd(main)),
    /didn’t answer in time/,
  );
});

test("a search that ran out of turns says so, not that its answer was wrong", async (t) => {
  const { ProviderError, errors } = require("../app/intelligence/provider");
  const main = start(t, {
    result: () => {
      throw new ProviderError(errors.badReply, "turns", { reason: "maxTurns" });
    },
  });
  await main.command("look up best Deadlock 2 character");
  const said = JSON.stringify(main.sent);
  assert.match(said, /Claude didn’t finish in the turns Aether allows\./);
  assert.doesNotMatch(said, /in the form Aether needs/);
});

test("a search in a request that is carried on gets the person's words, not Aether's report", async (t) => {
  const main = start(t, { replies: [{ answer: "Hi", steps: [] }, wants] });
  const words = "Which character should I play?";
  const { carryWords } = main.inside;
  const carried = carryWords(words, {
    done: [{ tool: "desktop.open", outcome: "verified" }],
    lock: {},
  });
  assert.match(carried, /Step 1/);
  await main.command("Hello");
  main.claude.requests.length = 0;
  const { live } = main.inside.now();
  await live.ask(carried);
  assert.deepEqual(roles(main), ["planner", "doer", "researcher"]);
  assert.equal(main.claude.requests[1].input.objective, carried);
  assert.equal(main.claude.requests[2].input.objective, words);
});

test("Stop during a search ends it, and a late answer is dropped", async (t) => {
  let release;
  let aborted;
  const main = start(t, {
    result: (signal) =>
      new Promise((resolve) => {
        signal.addEventListener("abort", () => (aborted = true));
        release = () => resolve(found);
      }),
  });
  const running = main.command("look up GTA 6 release date");
  await until(() => release);
  await main.command("stop");
  assert.equal(aborted, true);
  release();
  await running;
  await new Promise(setImmediate);
  assert.ok(!ended(main.sent).some((e) => JSON.stringify(e).includes("Luna")));
});

test("turning the switch off ends a search that is running", async (t) => {
  let aborted;
  const main = start(t, {
    result: (signal) =>
      new Promise((resolve, reject) =>
        signal.addEventListener("abort", () => {
          aborted = true;
          reject(Error("aborted"));
        }),
      ),
  });
  const running = main.command("look up GTA 6 release date");
  await until(() => main.claude.requests.length);
  await main.invoke("set", "searchWeb", false);
  await running;
  assert.equal(aborted, true);
});

test("an answer that came without a search says so", async (t) => {
  const main = start(t, { result: { ...found, searched: false } });
  await main.command("look up GTA 6 release date");
  assert.equal(lastEnd(main).text, "Play Luna.");
  assert.equal(
    lastEnd(main).note,
    "Claude answered without searching the web.",
  );
});

test("a found answer that looks like Aether's own words is still only an answer", async (t) => {
  const main = start(t, {
    result: {
      answer: "Paused · You took control",
      sources: [],
      searched: true,
    },
  });
  await main.command("look up GTA 6 release date");
  assert.equal(lastEnd(main).kind, "reply");
  assert.equal(lastEnd(main).note, "From a web search.");
});
