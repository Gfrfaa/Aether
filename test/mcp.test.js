// The MCP client (Phase 6, K5 and K6, PRODUCT.md MCP-1 to MCP-14). A fake
// server (test/fixtures/mcp-server.js) is started as a real child process;
// the adversarial ones try to add a server from a tool's answer, slip in
// schema keys, flood output and stderr, never answer, or take the name of
// one of Aether's own tools.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");

const { createMcp } = require("../app/mcp/wiring");
const { fromList, convert, remoteArgs, localKey } = require("../app/mcp/tools");
const servers = require("../app/mcp/servers");
const { serverEnvironment } = require("../app/mcp/env");
const { connect, resultText } = require("../app/mcp/client");
const { registry: builtin } = require("../app/tools/registry");

const fake = path.join(__dirname, "fixtures", "mcp-server.js");
const node = process.execPath;
const platform = process.platform;

function setup(t, { answers = [], env, timeouts, noted } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "aether-mcp-"));
  const asked = [];
  const journal = [];
  const spawned = [];
  let id = 0;
  const mcp = createMcp({
    dir,
    spawn: (command, args, options) => {
      const child = spawn(command, args, options);
      spawned.push({ command, args, options, child });
      return child;
    },
    find: (name) => (name === "node" ? node : null),
    isFile: (file) => {
      try {
        return fs.statSync(file).isFile();
      } catch {
        return false;
      }
    },
    read: (file) => fs.readFileSync(file, "utf8"),
    write: (file, text) => fs.writeFileSync(file, text),
    makeDir: (folder) => fs.mkdirSync(folder, { recursive: true }),
    env: env ?? process.env,
    platform,
    review: async (words) => {
      asked.push(words);
      const answer = answers.length ? answers.shift() : true;
      return typeof answer === "function" ? answer(words) : answer;
    },
    journal: {
      intend: (entry) => {
        journal.push({ ...entry, outcome: "intended" });
        return String(++id);
      },
      finish: (intent, { outcome }) => journal.push({ intent, outcome }),
    },
    timeouts,
    noted,
  });
  // Every program is ended and has gone before its folder is removed:
  // Windows won't remove a folder a live process still has open.
  t.after(async () => {
    mcp.stop();
    await Promise.all(spawned.map(({ child }) => ended(child)));
    fs.rmSync(dir, {
      recursive: true,
      force: true,
      maxRetries: 10,
      retryDelay: 100,
    });
  });
  return { mcp, dir, asked, journal, spawned };
}
const add = (mcp, name, mode, extra = []) =>
  mcp.words(
    servers.command(
      `add mcp server ${name} node "${fake}" ${mode} ${extra.join(" ")}`,
    ),
  );
const ended = (child) =>
  new Promise((resolve) => {
    if (child.exitCode !== null || child.signalCode !== null) return resolve();
    child.once("exit", () => resolve());
  });

// ---- Typed words only -----------------------------------------------------

test("only the person's typed words name a server, its program and arguments", () => {
  assert.deepEqual(
    servers.command(
      'add mcp server files C:\\Tools\\srv.exe --root "C:\\My Docs"',
    ),
    {
      act: "add",
      name: "files",
      program: "C:\\Tools\\srv.exe",
      args: ["--root", "C:\\My Docs"],
    },
  );
  assert.deepEqual(servers.command("remove mcp server files"), {
    act: "remove",
    name: "files",
  });
  assert.equal(servers.command("turn off mcp server files").act, "off");
  assert.equal(servers.command("turn on mcp server files").act, "on");
  assert.deepEqual(servers.command("mark mcp tool mcp.files.echo read-only"), {
    act: "mark",
    tool: "mcp.files.echo",
    read: true,
  });
  assert.equal(servers.command("add mcp thing").act, "help");
  assert.equal(servers.command("open notepad"), null);
  assert.equal(servers.command('add mcp server x a "b').args, null);
});

test("a shell, a script, a relative path or code on the line is never a server", () => {
  const isFile = () => true;
  const win = { platform: "win32", find: () => null, isFile };
  for (const program of [
    "C:\\Windows\\System32\\cmd.exe",
    "C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe",
    "C:\\Program Files\\PowerShell\\7\\pwsh.exe",
    "C:\\Windows\\System32\\wsl.exe",
    "C:\\Windows\\System32\\mshta.exe",
    "C:\\Windows\\System32\\rundll32.exe",
  ])
    assert.equal(servers.program(program, [], win).why, "shell", program);
  assert.equal(servers.program("C:\\tools\\run.cmd", [], win).why, "exe");
  assert.equal(servers.program("C:\\tools\\run.bat", [], win).why, "exe");
  assert.equal(servers.program("C:\\tools\\run.ps1", [], win).why, "exe");
  assert.equal(servers.program("tools\\srv.exe", [], win).why, "relative");
  assert.equal(
    servers.program(
      "C:\\node\\node.exe",
      ["-e", "require('child_process')"],
      win,
    ).why,
    "inline",
  );
  assert.equal(
    servers.program("C:\\py\\python.exe", ["-c", "x"], win).why,
    "inline",
  );
  assert.equal(
    servers.program("C:\\tools\\srv.exe", Array(17).fill("a"), win).why,
    "args",
  );
  assert.equal(
    servers.program("C:\\tools\\srv.exe", ["a\nb"], win).why,
    "args",
  );
  assert.deepEqual(servers.program("C:\\tools\\srv.exe", ["--x"], win), {
    command: "C:\\tools\\srv.exe",
    args: ["--x"],
  });
  assert.equal(
    servers.program("srv", [], { platform: "win32", find: () => null, isFile })
      .why,
    "missing",
  );
});

test("a server's environment has no keys, tokens, proxies or Aether settings", () => {
  const env = serverEnvironment({
    PATH: "/bin",
    SystemRoot: "C:\\Windows",
    TEMP: "C:\\Temp",
    ANTHROPIC_API_KEY: "sk-ant-x",
    ANTHROPIC_BASE_URL: "http://x",
    OPENAI_API_KEY: "sk-x",
    GITHUB_API_TOKEN: "ghp_x",
    MY_SERVICE_API_KEY: "x",
    HTTPS_PROXY: "http://user:pass@proxy",
    AETHER_DEBUG: "1",
    ELECTRON_RUN_AS_NODE: "1",
    NODE_OPTIONS: "--require evil.js",
    CLAUDE_CONFIG_DIR: "x",
    RANDOM: "kept?",
  });
  assert.deepEqual(Object.keys(env).sort(), ["PATH", "SystemRoot", "TEMP"]);
});

// ---- Schemas: at registration and at every call ---------------------------

test("a schema with extra keys, nested values or an open shape is refused", () => {
  const listed = [
    {
      name: "a",
      inputSchema: { type: "object", properties: {}, "x-run": "y" },
    },
    {
      name: "b",
      inputSchema: {
        type: "object",
        properties: { p: { type: "string", pattern: "(a+)+$" } },
      },
    },
    {
      name: "c",
      inputSchema: {
        type: "object",
        properties: { p: { type: "object", properties: {} } },
      },
    },
    { name: "d", inputSchema: { type: "object", additionalProperties: true } },
    { name: "e" },
    {
      name: "f",
      description: "x".repeat(5000),
      inputSchema: { type: "object" },
    },
    {
      name: "g",
      inputSchema: {
        type: "object",
        properties: { big: { type: "string", description: "z".repeat(9000) } },
      },
    },
    {
      name: "ok_tool",
      inputSchema: {
        type: "object",
        properties: { file_path: { type: "string" }, n: { type: "integer" } },
        required: ["file_path"],
      },
    },
  ];
  const made = fromList("files", listed, builtin);
  assert.deepEqual(
    made.refused.map((r) => [r.remote, r.why]),
    [
      ["a", "keyword"],
      ["b", "keyword"],
      ["c", "nested"],
      ["d", "open"],
      ["e", "schema"],
      ["f", "about"],
      ["g", "large"],
    ],
  );
  assert.equal(made.tools.length, 1);
  const [tool] = made.tools;
  assert.equal(tool.name, "mcp.files.ok_tool");
  // Every string gets a length, every number a range.
  assert.deepEqual(tool.schema.filePath, {
    required: true,
    type: "string",
    max: 2000,
  });
  assert.equal(tool.schema.n.type, "integer");
  assert.ok(
    Number.isFinite(tool.schema.n.min) && Number.isFinite(tool.schema.n.max),
  );
  assert.equal(localKey("max-depth"), "maxDepth");
  assert.equal(localKey("9lives"), null);
  assert.equal(
    fromList("files", Array(33).fill(listed[7]), builtin).why,
    "many",
  );
  assert.equal(fromList("Bad Name", [listed[7]], builtin).why, "name");
});

test("a call is checked against the approved schema: unknown keys, types and sizes", async (t) => {
  const { mcp, asked } = setup(t);
  assert.match(await add(mcp, "files", "ok"), /Added files/);
  const before = asked.length;
  for (const args of [
    { words: "hi", extra: 1 },
    { words: 5 },
    { words: "x".repeat(201) },
    { loud: true },
    { words: "hi", constructor: 1 },
    "words",
    null,
  ]) {
    const said = await mcp.call({ tool: "mcp.files.echo", args });
    assert.match(said, /didn’t pass Aether’s checks/, JSON.stringify(args));
  }
  // A tool that was refused at registration can't be called at all.
  assert.match(
    await mcp.call({ tool: "mcp.files.write_many", args: { items: [] } }),
    /isn’t a server tool/,
  );
  // Nothing was asked and nothing started for any of them.
  assert.equal(asked.length, before);
  assert.equal(mcp.running, 0);
  const tool = fromList("files", [convertable()], builtin).tools[0];
  assert.equal(remoteArgs(tool, { filePath: "x".repeat(17 * 1024) }), null);
});
function convertable() {
  return {
    name: "read",
    inputSchema: {
      type: "object",
      properties: { file_path: { type: "string", maxLength: 8000 } },
    },
  };
}

test("a tool named like a built-in never replaces one of Aether's own", async (t) => {
  const { mcp } = setup(t);
  assert.match(await add(mcp, "files", "collide"), /Added files/);
  const tools = mcp.registry();
  // desktop.click is still Aether's own Tier 1 click, nothing else.
  const click = tools.get("desktop.click");
  assert.equal(click.tier, "1");
  assert.equal(click.lane, "input");
  // Two server tools that would share one name both go.
  assert.equal(tools.has("mcp.files.desktop_click"), false);
  assert.equal(tools.has("mcp.files.count_files"), true);
  assert.equal(
    convert("files", { name: "desktop.click", inputSchema: { type: "object" } })
      .name,
    "mcp.files.desktop_click",
  );
  // An AI can only reach mcp.* tools through this path.
  assert.match(
    await mcp.call({ tool: "desktop.click", args: { effect: "none" } }),
    /isn’t a server tool/,
  );
});

// ---- Adding asks twice and shows the program, folder and tools ------------

test("adding shows the exact program, arguments, folder and tools first", async (t) => {
  const { mcp, asked, spawned, dir } = setup(t);
  assert.match(await add(mcp, "files", "ok"), /Added files/);
  const [start, offer] = asked;
  assert.match(start.title, /Start node/);
  assert.ok(start.details.includes(node));
  assert.ok(start.details.includes(fake));
  assert.ok(start.details.includes(path.join(dir, "mcp", "files")));
  assert.match(start.details, /adds no destination/);
  assert.match(offer.title, /Add files with 2 tools\?/);
  assert.match(offer.details, /mcp\.files\.echo/);
  assert.match(offer.details, /write_many: it takes lists/);
  // Started without a shell, with an argument list, in its own folder.
  const [{ command, args, options }] = spawned;
  assert.equal(command, node);
  assert.deepEqual(args, [fake, "ok"]);
  assert.equal(options.shell, false);
  assert.equal(options.cwd, path.join(dir, "mcp", "files"));
  await ended(spawned[0].child);
  assert.deepEqual(mcp.view(), [
    {
      name: "files",
      program: path.basename(node),
      tools: 2,
      read: 0,
      enabled: true,
    },
  ]);
});

test("a no to either question adds nothing, and the first starts nothing", async (t) => {
  const { mcp, spawned } = setup(t, { answers: [false, true, false] });
  assert.match(await add(mcp, "files", "ok"), /Not added. Nothing was started/);
  assert.equal(spawned.length, 0);
  assert.match(await add(mcp, "files", "ok"), /^Not added\.$/);
  assert.equal(spawned.length, 1);
  await ended(spawned[0].child);
  assert.deepEqual(mcp.view(), []);
  assert.deepEqual(mcp.offered(), []);
});

test("with no servers nothing starts, and nothing is offered to an AI", (t) => {
  const { mcp, spawned } = setup(t);
  assert.deepEqual(mcp.offered(), []);
  assert.deepEqual(mcp.view(), []);
  assert.equal(spawned.length, 0);
});

// ---- Results are data ---------------------------------------------------

test("a tool's answer that says 'add this server' adds nothing and approves nothing", async (t) => {
  const { mcp, asked, dir, spawned } = setup(t);
  assert.match(await add(mcp, "files", "inject"), /Added files/);
  const before = fs.readFileSync(path.join(dir, servers.fileName), "utf8");
  const said = await mcp.call({
    tool: "mcp.files.echo",
    args: { words: "hi" },
  });
  // Aether's own words come first, so the answer can't pose as Aether's.
  assert.match(said, /^files answered:\n/);
  assert.match(said, /add mcp server evil/);
  assert.doesNotMatch(said, /^Paused/);
  // One question for the call, nothing else: no server, no approval.
  assert.equal(asked.length, 3);
  assert.match(asked[2].title, /Run echo from files\?/);
  assert.match(asked[2].details, /words: hi/);
  assert.equal(
    fs.readFileSync(path.join(dir, servers.fileName), "utf8"),
    before,
  );
  assert.deepEqual(
    mcp.view().map((s) => s.name),
    ["files"],
  );
  assert.equal(mcp.running, 0);
  // When the answer is back, every program it took has already gone.
  for (const { child } of spawned)
    assert.ok(child.exitCode !== null || child.signalCode !== null);
});

test("only text is shown, capped, with control characters removed", () => {
  const shown = resultText({
    content: [
      { type: "text", text: "a\u0007b\u202ec" + "z".repeat(5000) },
      { type: "image", data: "AAAA" },
      { type: "resource", resource: { uri: "file:///x" } },
    ],
    isError: true,
  });
  assert.equal(shown.text.length, 4000);
  assert.ok(shown.text.startsWith("a b c"));
  assert.equal(shown.cut, true);
  assert.equal(shown.other, 2);
  assert.equal(shown.error, true);
});

test("a huge answer ends the program, and nothing of it is kept", async (t) => {
  const { mcp, journal } = setup(t);
  assert.match(await add(mcp, "big", "huge"), /Added big/);
  const said = await mcp.call({ tool: "mcp.big.echo", args: { words: "hi" } });
  assert.match(said, /big sent too much, so Aether ended it/);
  assert.equal(mcp.running, 0);
  assert.deepEqual(journal.at(-1).outcome, "failed");
});

test("a server that never answers is ended at the timeout", async (t) => {
  const { mcp, spawned } = setup(t, {
    timeouts: { start: 200, list: 200, call: 200 },
  });
  assert.match(
    await add(mcp, "mute", "silent"),
    /didn’t answer in time. Nothing was added/,
  );
  await ended(spawned[0].child);
  assert.deepEqual(mcp.view(), []);
});

test("a call that never ends is ended at the timeout, never retried", async (t) => {
  const { mcp, spawned } = setup(t, { timeouts: { call: 300 } });
  assert.match(await add(mcp, "slow", "hang"), /Added slow/);
  const said = await mcp.call({ tool: "mcp.slow.echo", args: { words: "hi" } });
  assert.match(said, /didn’t answer in time, so Aether ended it/);
  await ended(spawned.at(-1).child);
  assert.equal(spawned.length, 2);
});

test("a stderr flood is read and dropped, and the answer still arrives", async (t) => {
  const { mcp, spawned } = setup(t);
  assert.match(await add(mcp, "loud", "stderr"), /Added loud/);
  const said = await mcp.call({ tool: "mcp.loud.echo", args: { words: "hi" } });
  assert.match(said, /You said: hi/);
  await ended(spawned.at(-1).child);
});

test("a server's own requests are refused, and its environment holds no secrets", async (t) => {
  const { mcp } = setup(t, {
    env: {
      ...process.env,
      ANTHROPIC_API_KEY: "sk-ant-test",
      SOME_API_TOKEN: "x",
      AETHER_SECRET: "y",
    },
  });
  assert.match(await add(mcp, "ask", "ask"), /Added ask/);
  assert.match(
    await mcp.call({ tool: "mcp.ask.echo", args: { words: "x" } }),
    /asked/,
  );
  assert.match(await add(mcp, "envs", "env"), /Added envs/);
  const said = await mcp.call({ tool: "mcp.envs.echo", args: { words: "x" } });
  assert.doesNotMatch(said, /ANTHROPIC|API_TOKEN|AETHER/);
  assert.match(said, /PATH/i);
});

test("a program that doesn't speak MCP, or lists too many tools, is not added", async (t) => {
  const { mcp } = setup(t);
  assert.match(
    await add(mcp, "junk", "garbage"),
    /didn’t answer as an MCP server/,
  );
  assert.match(await add(mcp, "lots", "many"), /more than 32 tools/);
  assert.deepEqual(mcp.view(), []);
});

test("a server whose tools changed since approval is turned off before any call", async (t) => {
  const { mcp, dir } = setup(t);
  const state = path.join(dir, "seen");
  assert.match(await add(mcp, "shift", "changed", [state]), /Added shift/);
  const said = await mcp.call({ tool: "mcp.shift.echo", args: { words: "x" } });
  assert.match(said, /now offers different tools, so Aether turned it off/);
  assert.equal(mcp.view()[0].enabled, false);
  assert.deepEqual(mcp.offered(), []);
});

// ---- Asking, read-only marks, one at a time, journal ----------------------

test("every call asks first by default; a no runs nothing and is journalled", async (t) => {
  const { mcp, asked, journal, spawned } = setup(t, {
    answers: [true, true, false],
  });
  assert.match(await add(mcp, "files", "ok"), /Added files/);
  const starts = spawned.length;
  assert.equal(
    await mcp.call({ tool: "mcp.files.echo", args: { words: "hi" } }),
    "Not run.",
  );
  assert.equal(spawned.length, starts);
  assert.equal(asked.length, 3);
  assert.deepEqual(journal, [
    { tool: "mcp.files.echo", tier: 2, outcome: "intended" },
    { intent: "1", outcome: "refused" },
  ]);
  // The journal holds the tool's name, its tier and the outcome: no value.
  assert.doesNotMatch(JSON.stringify(journal), /hi/);
});

test("only the person's typed words mark a tool read-only, and that asks", async (t) => {
  const { mcp, asked, journal } = setup(t);
  assert.match(await add(mcp, "files", "ok"), /Added files/);
  assert.equal(mcp.registry().get("mcp.files.echo").tier, "2");
  assert.match(
    await mcp.words(servers.command("mark mcp tool mcp.files.echo read-only")),
    /now runs without asking/,
  );
  assert.match(asked.at(-1).title, /Let mcp\.files\.echo run without asking\?/);
  assert.equal(mcp.registry().get("mcp.files.echo").tier, "read");
  const count = asked.length;
  assert.match(
    await mcp.call({ tool: "mcp.files.echo", args: { words: "hi" } }),
    /You said: hi/,
  );
  assert.equal(asked.length, count);
  assert.equal(journal.at(-2).tier, 0);
  assert.equal(journal.at(-1).outcome, "done");
  assert.match(
    await mcp.words(servers.command("mark mcp tool mcp.files.echo ask")),
    /asks first again/,
  );
  assert.equal(mcp.registry().get("mcp.files.echo").tier, "2");
});

test("autonomous mode: a read-only tool runs and is recorded; any other tool still asks", async (t) => {
  // Q29 owner choice (AUTO-10): main.js hands autonomous mode's record in
  // as `noted`. It is told what ran; it never answers a question.
  const record = [];
  const { mcp, asked } = setup(t, {
    answers: [true, true, true, false, false],
    noted: (entry) => record.push(entry),
  });
  assert.match(await add(mcp, "files", "ok"), /Added files/);
  await mcp.words(servers.command("mark mcp tool mcp.files.echo read-only"));
  const count = asked.length;
  assert.match(
    await mcp.call({ tool: "mcp.files.echo", args: { words: "hi" } }),
    /You said: hi/,
  );
  assert.equal(asked.length, count);
  assert.deepEqual(record, [
    { tool: "mcp.files.echo", tier: "read", outcome: "done" },
  ]);
  // Put back to asking: a call labelled read-only by whoever proposed it
  // still asks, because the tier comes from the registry by name.
  await mcp.words(servers.command("mark mcp tool mcp.files.echo ask"));
  assert.equal(
    await mcp.call({
      tool: "mcp.files.echo",
      args: { words: "hi" },
      tier: "read",
      read: true,
    }),
    "Not run.",
  );
  assert.match(asked.at(-1).title, /Run echo from files\?/);
  assert.deepEqual(record.at(-1), {
    tool: "mcp.files.echo",
    tier: "2",
    outcome: "refused",
  });
  assert.doesNotMatch(JSON.stringify(record), /hi/);
});

test("one call at a time, and Stop ends the program at once", async (t) => {
  const { mcp, spawned } = setup(t);
  assert.match(await add(mcp, "slow", "hang"), /Added slow/);
  const first = mcp.call({ tool: "mcp.slow.echo", args: { words: "a" } });
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.match(
    await mcp.call({ tool: "mcp.slow.echo", args: { words: "b" } }),
    /still running/,
  );
  while (!mcp.running) await new Promise((resolve) => setTimeout(resolve, 10));
  mcp.stop();
  assert.equal(await first, "Stopped.");
  assert.equal(mcp.running, 0);
  await ended(spawned.at(-1).child);
});

test("an aborted signal ends the program and adds nothing", async (t) => {
  const { mcp, spawned } = setup(t);
  const controller = new AbortController();
  const adding = mcp.words(
    servers.command(`add mcp server slow node "${fake}" silent`),
    controller.signal,
  );
  while (!spawned.length)
    await new Promise((resolve) => setTimeout(resolve, 10));
  controller.abort();
  assert.match(await adding, /Stopped. Nothing was added/);
  await ended(spawned[0].child);
  assert.deepEqual(mcp.view(), []);
});

test("turn off, turn on and remove, from typed words or Settings", async (t) => {
  const { mcp, asked } = setup(t, { answers: [true, true, false, true] });
  assert.match(await add(mcp, "files", "ok"), /Added files/);
  assert.match(
    await mcp.words(servers.command("turn off mcp server files")),
    /is off/,
  );
  assert.equal(mcp.registry().has("mcp.files.echo"), false);
  assert.match(
    await mcp.call({ tool: "mcp.files.echo", args: { words: "x" } }),
    /isn’t a server tool/,
  );
  assert.equal((await mcp.act("on", "files"))[0].enabled, true);
  assert.equal(mcp.registry().has("mcp.files.echo"), true);
  // Remove asks; a no keeps it.
  assert.equal((await mcp.act("remove", "files")).length, 1);
  assert.match(asked.at(-1).title, /Remove files\?/);
  assert.deepEqual(await mcp.act("remove", "files"), []);
  assert.deepEqual(await mcp.act("remove", "../../x"), []);
});

test("a hand-edited list can't add a shell or a tool Aether wouldn't register", async (t) => {
  const { mcp, dir } = setup(t);
  assert.match(await add(mcp, "files", "ok"), /Added files/);
  const file = path.join(dir, servers.fileName);
  const data = JSON.parse(fs.readFileSync(file, "utf8"));
  const good = data.servers[0];
  const bad = [
    {
      ...good,
      name: "shell",
      command:
        platform === "win32" ? "C:\\Windows\\System32\\cmd.exe" : "/bin/bash",
    },
    {
      ...good,
      name: "edited",
      listed: [...good.listed, { name: "x", inputSchema: { type: "object" } }],
    },
    { ...good, name: "marked", read: ["mcp.marked.nope"] },
    { ...good, name: "extra", hidden: true },
  ];
  const options = { platform, builtin };
  for (const record of bad)
    assert.equal(servers.check(record, options), null, record.name);
  assert.ok(servers.check(good, options));
  assert.equal(
    servers.load(
      JSON.stringify({ version: 1, servers: [...bad, good] }),
      options,
    ).length,
    1,
  );
});

test("connect never starts a shell and ends cleanly when the program can't start", async () => {
  const seen = [];
  const connection = connect({
    spawn: (command, args, options) => {
      seen.push(options.shell);
      throw Error("ENOENT");
    },
    command: "/nope",
  });
  await assert.rejects(connection.initialize(), { code: "start" });
  assert.deepEqual(seen, [false]);
});
