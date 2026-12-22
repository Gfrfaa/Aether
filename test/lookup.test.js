// One web search for a request (D30, PRODUCT.md SEARCH-1 to SEARCH-12): the
// words that ask for it, what is refused, the researcher role and its process.
// Fake processes only: nothing is searched and no model is called.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { EventEmitter } = require("node:events");
const { PassThrough, Writable } = require("node:stream");
const { lookupCommand, looksPrivate, lookupLimit } = require("../app/lookup");
const {
  ClaudeCode,
  claudeArgs,
  checkReply,
  guardInit,
  replySchema,
  rolePrompts,
  roleSchemas,
  roundText,
} = require("../app/intelligence/claude-code");
const { claudePrompt } = require("../app/intelligence/claude-prompt");
const { errors, ProviderError } = require("../app/intelligence/provider");
const { Roles, checkRoleReply } = require("../app/roles");
const { Perf } = require("../app/perf");

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "aether-lookup-"));
test.after(() => fs.rmSync(tmpRoot, { recursive: true, force: true }));

test("only whole “search the web for” and “look up” requests go straight to a search", () => {
  for (const [text, question] of [
    [
      "search the web for best Marvel Rivals duelist",
      "best Marvel Rivals duelist",
    ],
    ["Search the web for: GTA 6 release date?", "GTA 6 release date?"],
    [
      "Aether, please look up the latest Fortnite patch.",
      "the latest Fortnite patch.",
    ],
    ["Can you look up RTX 5070 prices", "RTX 5070 prices"],
  ])
    assert.equal(lookupCommand(text), question);
  for (const text of [
    "look up",
    "search the web for",
    "search for cat pictures",
    "search here for lofi music",
    "open the browser and search the web for cats",
    "don’t look up anything",
    "look up " + "a".repeat(lookupLimit + 1),
    null,
    7,
  ])
    assert.equal(lookupCommand(text), null, String(text).slice(0, 40));
});

test("a question that looks private is spotted; ordinary ones aren't", () => {
  for (const text of [
    "who is sam.test@example.com",
    "my password is swordfish",
    "what is PIN: 4821 used for",
    "is sk-abcdefgh12345678 a valid key",
    "card 4111 1111 1111 1111",
    "card 4111111111111111 expired",
    "who called from +91 98765 43210",
    "who called from (555) 123-4567",
    "what does code 482913 mean",
    "redeem ABCD-1234-EFGH",
    "order 9f86d081 status",
    "account １２３４５６７８",
    "card 4111\u200b1111\u200b1111\u200b1111",
    "password hunter2",
    "is password hunter2 safe",
    "pwd: hunter2",
    "passwd hunter2",
    "Pass: hunter2",
    "passcode 4821",
    "482 913",
    "what is code 482 913",
    "what is code 482-913",
    "what does code 4821 mean",
    "my pin 4821 bank",
    "otp 4821",
    "4111/1111/1111/1111",
    "4111_1111_1111_1111",
    "4111,1111,1111,1111",
    "sk_live_abcdEFGHijkl",
    "sk_test_abcdEFGHijkl",
    "glpat-abcDEFghiJKLmnoPQRst",
    "account 4111-22-12-2026-9999",
  ])
    assert.equal(looksPrivate(text), true, text);
  for (const text of [
    "Which characters are strongest in Marvel Rivals season 5?",
    "RTX 4070 Ti vs RTX 5070 price in 2026",
    "Fortnite patch v38.11 notes",
    "news on 2026-12-22",
    "Premier League 2025-2026 top scorer",
    "games that sold over 1,000,000 copies",
    "iPhone 17 Pro Max battery",
    "best password manager",
    "what is a crypto token",
    "games that sold over 5,000,000 copies",
    "cricket score 22-12-2026",
    "India match 22.12.2026",
    "news on 12/22/2026",
    "best games 2025, 2026",
    "gaming laptops under 100000 rupees",
    "gaming laptops under ₹150000",
    "monitors for 500-600 dollars",
    "Roblox error code 279",
    "Claude Code 2.1.340 changes",
    "VS Code 2026 features",
    "how long the battle pass is",
    "Fortnite battle pass: what is in it",
    "is 1Password a good password manager",
  ])
    assert.equal(looksPrivate(text), false, text);
});

test("search refuses letter-only Hugging Face and GitHub tokens", async () => {
  for (const prefix of ["hf_", "github_pat_"]) {
    const { claude, calls } = provider();
    const lookup = "Why does " + prefix + "a".repeat(34) + " fail?";
    await assert.rejects(ask(claude, { lookup }), { code: errors.badRequest });
    assert.equal(calls.length, 0);
  }
});

test("the researcher's process gets WebSearch and nothing else; every other role still gets no tools", () => {
  const args = claudeArgs({
    role: "researcher",
    model: "opus",
    effort: "medium",
  });
  const after = (flag) => args[args.indexOf(flag) + 1];
  assert.equal(after("--tools"), "WebSearch");
  assert.equal(after("--allowedTools"), "WebSearch");
  assert.equal(after("--disallowedTools"), "mcp__*");
  assert.equal(after("--max-turns"), "8");
  assert.equal(after("--json-schema"), JSON.stringify(roleSchemas.researcher));
  assert.equal(after("--system-prompt"), rolePrompts.researcher);
  assert.equal(after("--model"), "opus");
  assert.equal(after("--effort"), "medium");
  for (const flag of [
    "--safe-mode",
    "--strict-mcp-config",
    "--no-session-persistence",
  ])
    assert.ok(args.includes(flag), flag);
  assert.equal(
    args.filter((arg) => /Web|Bash|Read|Fetch/.test(arg) && arg.length < 40)
      .length,
    2,
  );
  assert.throws(
    () => claudeArgs({ role: "researcher", mode: "image" }),
    TypeError,
  );
  for (const [mode, role] of [
    ["text", "doer"],
    ["image", "doer"],
    ["text", "planner"],
    ["image", "reader"],
  ])
    for (const lookup of [false, true]) {
      const list = claudeArgs({ mode, role, lookup });
      assert.deepEqual(list.slice(-2), ["--tools", ""]);
      assert.ok(!list.includes("--allowedTools"));
      assert.ok(!list.includes("WebSearch"));
    }
});

test("the lookup field and its rule are offered to the doer only while the switch is on", () => {
  const schema = (options) => {
    const args = claudeArgs(options);
    return JSON.parse(args[args.indexOf("--json-schema") + 1]);
  };
  assert.deepEqual(schema({}), JSON.parse(JSON.stringify(replySchema)));
  assert.ok(!("lookup" in replySchema.properties));
  const { lookup, ...rest } = schema({ lookup: true }).properties;
  assert.equal(lookup.maxLength, lookupLimit);
  assert.deepEqual(rest, JSON.parse(JSON.stringify(replySchema.properties)));
  // Every way to act stands before the words for the person (L17).
  const on = schema({ lookup: true });
  assert.deepEqual(Object.keys(on.properties), on.required);
  assert.equal(on.required.at(-1), "answer");
  for (const sees of [false, true]) {
    assert.doesNotMatch(claudePrompt("win32", { sees }), /lookup/);
    const on = claudePrompt("win32", { sees, lookup: true });
    assert.match(on, /"lookup"/);
    assert.match(on, /never a password, a code/);
  }
  // A round that may not use it says so; one without the field says nothing.
  const said = /"lookup" can't be used/;
  assert.match(roundText({ objective: "x", lookup: false }, "text"), said);
  for (const value of [true, undefined])
    assert.doesNotMatch(
      roundText({ objective: "x", lookup: value }, "text"),
      said,
    );
});

test("a lookup comes alone, short, and only when this round may ask for one", () => {
  const reply = (extra) => ({ answer: "", steps: [], ...extra });
  const allowed = { sawScreen: false, lookup: true };
  assert.deepEqual(
    checkReply(reply({ lookup: " who is new in the game? " }), allowed),
    { answer: "", steps: [], lookup: "who is new in the game?" },
  );
  // An empty one is no lookup at all.
  assert.deepEqual(checkReply(reply({ answer: "Hi", lookup: "" }), allowed), {
    answer: "Hi",
    steps: [],
  });
  const step = { action: "open", text: "notepad", effect: "none" };
  for (const [extra, options, reason] of [
    [{ lookup: "x" }, { sawScreen: false }, "Lookup refused"],
    [{ lookup: "x", steps: [step] }, allowed, "Lookup and steps"],
    [
      { lookup: "x", device: [{ tool: "a", args: {} }] },
      allowed,
      "Lookup and steps",
    ],
    [
      { lookup: "x", mcp: [{ tool: "a", args: {} }] },
      allowed,
      "Lookup and steps",
    ],
    [{ lookup: "a".repeat(lookupLimit + 1) }, allowed, "Lookup length"],
    [{ lookup: ["x"] }, allowed, "Lookup length"],
  ])
    assert.throws(
      () => checkReply(reply(extra), options),
      (error) =>
        error instanceof ProviderError &&
        error.code === errors.badReply &&
        error.detail.reason === reason,
      reason,
    );
});

test("the researcher gets the request, the question and the preferences, nothing else", () => {
  const text = roundText(
    {
      objective: "which character?",
      lookup: "Best characters in Game X?",
      preferences: "Be short.",
      hints: "SECRET BUTTON",
      history: [{ steps: [], observed: "SECRET HISTORY" }],
      notes: ["SECRET NOTE"],
      skills: [{ name: "a", instructions: "SECRET SKILL" }],
      outline: ["SECRET OUTLINE"],
      screenshot: "data:image/png;base64,QUJD",
    },
    "text",
    "researcher",
  );
  assert.deepEqual(JSON.parse(text.split("\n")[1]), {
    request: "which character?",
    preferences: "Be short.",
    question: "Best characters in Game X?",
  });
  assert.doesNotMatch(text, /SECRET|QUJD/);
});

test("a research question alone is never attributed to the person", () => {
  const lookup = "What size is a game icon?";
  const text = roundText({ lookup }, "text", "researcher");
  assert.deepEqual(JSON.parse(text.split("\n")[1]), { question: lookup });
  assert.throws(() => roundText({ lookup }, "text"), /nothing to ask/);
});

test("a researcher's reply is an answer and up to three plain names; anything else refuses it whole", () => {
  const good = {
    answer: " Pick Luna. See https://evil.example/x ",
    sources: ["Wikipedia", "https://www.ign.com/games/x?y=1", " Fandom\nwiki "],
  };
  assert.deepEqual(checkRoleReply("researcher", good), {
    answer: "Pick Luna. See evil.example/x",
    sources: ["Wikipedia", "ign.com", "Fandom wiki"],
  });
  // An address anywhere in a name is no link either.
  assert.deepEqual(
    checkRoleReply("researcher", {
      answer: "ok",
      sources: [
        "Fortnite Wiki (https://evil.example/login)",
        "IGN https://ign.com",
        "hthttps://tps://evil.example",
      ],
    }).sources,
    [
      "Fortnite Wiki (evil.example/login)",
      "IGN ign.com",
      "https: evil.example",
    ],
  );
  const answer = "ok";
  for (const bad of [
    { answer },
    { answer, sources: ["a", "b", "c", "d"] },
    { answer, sources: [1] },
    { answer, sources: "a" },
    { answer: " ", sources: [] },
    { answer, sources: [], steps: [] },
    { answer, sources: [], lookup: "again" },
    { answer, sources: [], device: [] },
    { answer, sources: [], approve: true },
    null,
  ])
    assert.throws(() => checkRoleReply("researcher", bad), { code: "reply" });
});

test("a search that starts with any other tool, or doesn't list its tools, is unsafe", () => {
  const init = { type: "system", subtype: "init", apiKeySource: "none" };
  const search = ["StructuredOutput", "WebSearch"];
  assert.equal(guardInit({ ...init, tools: search }, "researcher"), null);
  for (const tools of [
    [...search, "WebFetch"],
    [...search, "Read"],
    [...search, "mcp__files__read"],
    ["StructuredOutput"],
    [],
    undefined,
  ])
    assert.equal(
      guardInit({ ...init, tools }, "researcher").code,
      errors.unsafe,
    );
  // The other roles still allow no WebSearch.
  assert.equal(guardInit({ ...init, tools: search }).code, errors.unsafe);
  assert.equal(
    guardInit({ ...init, tools: search }, "reader").code,
    errors.unsafe,
  );
  assert.equal(
    guardInit({ ...init, tools: search, permissionMode: "auto" }, "researcher")
      .code,
    errors.unsafe,
  );
});

const search = {
  type: "assistant",
  message: {
    content: [{ type: "tool_use", id: "s1", name: "WebSearch", input: {} }],
  },
};
const answered = (extra) => ({
  type: "user",
  message: {
    content: [
      { type: "tool_result", tool_use_id: "s1", content: "", ...extra },
    ],
  },
});
function provider({
  tools = ["StructuredOutput", "WebSearch"],
  events = [search, answered()],
  output,
  result = {},
  hang,
  ...options
} = {}) {
  const calls = [];
  const claude = new ClaudeCode({
    find: () => ({ file: "/fake/bin/claude" }),
    exec: async (file, args) =>
      args[0] === "--version"
        ? { code: 0, stdout: "2.1.340 (Claude Code)\n" }
        : { code: 0, stdout: '{"authMethod":"claude.ai","loggedIn":true}' },
    spawn: (file, args, { env }) => {
      const child = new EventEmitter();
      const io = { args, env, input: "", kills: 0 };
      child.stdout = new PassThrough();
      child.stderr = new PassThrough();
      child.stdin = new Writable({
        write(chunk, encoding, callback) {
          io.input += String(chunk);
          callback();
        },
      });
      child.kill = () => {
        if (!io.kills++) setImmediate(() => child.emit("close", null));
        return true;
      };
      calls.push(io);
      setImmediate(() => {
        for (const event of [
          {
            type: "system",
            subtype: "init",
            apiKeySource: "none",
            permissionMode: "default",
            tools,
          },
          ...events,
          ...(hang
            ? []
            : [
                {
                  type: "result",
                  subtype: "success",
                  is_error: false,
                  structured_output: output ?? {
                    answer: "Luna.",
                    sources: ["IGN"],
                  },
                  ...result,
                },
              ]),
        ])
          child.stdout.write(JSON.stringify(event) + "\n");
      });
      return child;
    },
    perf: new Perf(),
    tmpRoot,
    searchOn: () => true,
    env: { PATH: "/usr/bin", HOME: "/home/me" },
    ...options,
  });
  return { claude, calls };
}
const ask = (claude, input = {}, options = {}) =>
  new Roles({ provider: claude }).ask(
    "researcher",
    { objective: "who?", lookup: "Best character?", ...input },
    { tier: "standard", ...options },
  );

test("a search runs in one process with the mode's model, a cap on searches, and says if it searched", async () => {
  const { claude, calls } = provider();
  assert.deepEqual(await ask(claude), {
    answer: "Luna.",
    sources: ["IGN"],
    searched: true,
  });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].args[calls[0].args.indexOf("--model") + 1], "opus");
  // One step less than Normal's medium: each search is thinking of its own.
  assert.equal(calls[0].args[calls[0].args.indexOf("--effort") + 1], "low");
  assert.equal(calls[0].env.CLAUDE_CODE_MAX_WEB_SEARCHES_PER_SESSION, "3");
  assert.doesNotMatch(calls[0].input, /base64/);
  // Never asked for, only asked for, denied or failed, or another call's
  // result: no search.
  for (const events of [
    [],
    [search],
    [search, answered({ is_error: true })],
    [search, answered({ tool_use_id: "other" })],
    [answered()],
  ]) {
    const none = provider({ events });
    assert.equal((await ask(none.claude)).searched, false);
  }
  // Named as denied in the result, whatever its tool result said.
  const denied = provider({
    result: { permission_denials: [{ tool_use_id: "s1" }] },
  });
  assert.equal((await ask(denied.claude)).searched, false);
  // One that failed and one that worked is a search.
  const again = provider({
    events: [
      search,
      answered({ is_error: true }),
      JSON.parse(JSON.stringify(search).replace("s1", "s2")),
      answered({ tool_use_id: "s2" }),
    ],
  });
  assert.equal((await ask(again.claude)).searched, true);
});

test("a wrong tool list, an extra field or a slow search ends it, and nothing is asked again", async () => {
  for (const [options, code] of [
    [{ tools: ["StructuredOutput", "WebSearch", "Bash"] }, errors.unsafe],
    [{ output: { answer: "x", sources: [], steps: [] } }, errors.badReply],
    [{ hang: true, searchTimeoutMs: 30 }, errors.timeout],
  ]) {
    const { claude, calls } = provider(options);
    await assert.rejects(ask(claude), { code });
    assert.equal(calls.length, 1);
    assert.ok(calls[0].kills);
  }
});

test("switched off, or with a private or unusable question, no process starts", async () => {
  for (const [options, input] of [
    [{ searchOn: () => false }, {}],
    [{ searchOn: undefined }, {}],
    [{}, { lookup: "mail to me@example.com" }],
    [{}, { objective: "Which bank issued my card 4111 1111 1111 1111?" }],
    [{}, { lookup: "" }],
    [{}, { lookup: "a".repeat(lookupLimit + 1) }],
  ]) {
    const { claude, calls } = provider(options);
    await assert.rejects(ask(claude, input), { code: errors.badRequest });
    assert.equal(calls.length, 0);
  }
});

test("a waiting process started before the switch changed is not used after it", async () => {
  let on = true;
  const { claude } = provider({
    searchOn: () => on,
    hang: true,
    events: [],
    tools: [],
  });
  assert.equal(await claude.warm({ tier: "standard" }), true);
  const { key } = claude.spare;
  assert.match(key, /lookup/);
  on = false;
  assert.notEqual(
    claude.spareKey({ mode: "text", model: "opus", effort: "medium" }),
    key,
  );
  claude.close();
});

test("a search spends one of the task's rounds", async () => {
  const { claude } = provider();
  let charged = 0;
  await new Roles({ provider: claude, charge: () => ++charged > 0 }).ask(
    "researcher",
    { objective: "a", lookup: "b" },
  );
  assert.equal(charged, 1);
});

// ---- in the chat (CHAT-14) ----
const { pageOf, pagesOf, withPages } = require("../app/lookup");

test("an address comes from what the search returned, never from the reply", () => {
  const content =
    'Web search results for query: "icon"\n\nLinks: [{"title":"Icons","url":"https://create.roblox.com/docs/icons?x=1"},{"title":"W","url":"https://en.wikipedia.org/wiki/Roblox"},{"title":"A","url":"http://plain.example/a"},{"title":"B","url":"https://me:pw@bad.example/"},{"title":"C","url":"https://bad.example:8443/"}]';
  const pages = pagesOf(content);
  assert.deepEqual(pages, [
    "https://create.roblox.com/docs/icons?x=1",
    "https://en.wikipedia.org/wiki/Roblox",
  ]);
  assert.deepEqual(pagesOf([{ type: "text", text: content }]), pages);
  for (const nothing of [undefined, null, "", 5, []])
    assert.deepEqual(pagesOf(nothing), []);
  assert.deepEqual(
    withPages(
      ["Wikipedia", "create.roblox.com", "evil.example", "com", "org", "🙂"],
      pages,
    ),
    [
      "https://en.wikipedia.org/wiki/Roblox",
      "https://create.roblox.com/docs/icons?x=1",
      "evil.example",
      "com",
      "org",
      "🙂",
    ],
  );
  assert.deepEqual(withPages(["Roblox", "create.roblox.com"], pages), [
    "https://create.roblox.com/docs/icons?x=1",
  ]);
  for (const bad of [
    "javascript:alert(1)",
    "file:///C:/x.exe",
    "http://a.example",
    "https://a@b.example",
    "https://a.example:1/",
    "ms-settings:privacy",
    "a.example",
    "",
    undefined,
  ])
    assert.equal(pageOf(bad), null, String(bad));
});

test("the words it searched for are known as soon as it asks", async () => {
  const asks = JSON.parse(JSON.stringify(search));
  asks.message.content[0].input = { query: " Roblox icon size " };
  const { claude } = provider({
    events: [
      asks,
      answered({
        content: 'Links: [{"title":"x","url":"https://www.ign.com/a"}]',
      }),
    ],
  });
  const heard = [];
  const reply = await claude.request(
    { objective: "who?", lookup: "Best character?" },
    {
      role: "researcher",
      onSearch: (words) => {
        heard.push(words);
        throw Error("A listener that fails breaks nothing.");
      },
    },
  );
  assert.deepEqual(heard, [["Roblox icon size"]]);
  assert.deepEqual(reply.words, ["Roblox icon size"]);
  assert.deepEqual(reply.pages, ["https://www.ign.com/a"]);
  // Nothing of a failed search is a source.
  const failed = provider({
    events: [
      asks,
      answered({ is_error: true, content: "https://www.ign.com/a" }),
    ],
  });
  const none = await failed.claude.request(
    { objective: "who?", lookup: "Best character?" },
    { role: "researcher" },
  );
  assert.deepEqual([none.searched, none.pages], [false, []]);
});

test("an address comes from a result's own link field, whole, never from its words", () => {
  const list = (...entries) =>
    "Web search results\n\nLinks: " + JSON.stringify(entries) + "\n\n";
  const ekko = "https://en.wikipedia.org/wiki/Ekko_(League_of_Legends)";
  const evil = "https://ign.evil-login.example/free";
  assert.deepEqual(
    pagesOf(
      list(
        { title: `IGN ${evil}`, url: ekko },
        { title: "x", url: "https://a.example/x,y" },
      ) + `See ${evil}.\nLinks: [{"title":"IGN","url":"${evil}"}]\n${evil}`,
    ),
    [ekko, "https://a.example/x,y"],
  );
  assert.deepEqual(pagesOf(`Free games at ${evil}`), []);
  for (const broken of ["Links: [", "Links: [null, 5, {}]", "Links: {}"])
    assert.deepEqual(pagesOf(broken), []);
});

test("a site's name fits only the site itself, not a part of somebody's address", () => {
  const evil = "https://wikipedia.evil.example/x";
  const wiki = "https://en.wikipedia.org/wiki/X";
  const wire = "https://marvelrivals.fandom.com/wiki/Luna";
  const bbc = "https://www.bbc.co.uk/news";
  for (const [name, pages, want] of [
    ["Wikipedia", [evil, wiki], wiki],
    ["Wikipedia", [evil], "Wikipedia"],
    ["IGN", ["https://ign.evil-login.example/free"], "IGN"],
    ["wikipedia.org", [wiki], wiki],
    ["fandom.com", [wire], wire],
    ["Fandom", [wire], wire],
    ["marvelrivals.fandom.com", [wire], wire],
    ["BBC", [bbc], bbc],
    ["bbc.co.uk", [bbc], bbc],
    ["co.uk", [bbc], "co.uk"],
    ["pedia.org", [wiki], "pedia.org"],
  ])
    assert.deepEqual(withPages([name], pages), [want], name);
});
