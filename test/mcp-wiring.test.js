// Phase 6 (K5, K6) in main.js: the real command handler, Claude client,
// approval path and stop paths, with a fake Claude and the fake MCP server
// (test/fixtures/mcp-server.js) started as a real child process.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {
  loadMain,
  lastEnd,
  until,
  untilEnded,
  ended,
  desk,
} = require("./fixtures/main-harness");

const fake = path.join(__dirname, "fixtures", "mcp-server.js");
const node = process.execPath;
const addWords = (name, mode) =>
  `add mcp server ${name} "${node}" "${fake}" ${mode}`;
const said = (main) => JSON.stringify(lastEnd(main));
const echo = (words) => ({
  answer: "",
  steps: [],
  mcp: [{ tool: "mcp.fake.echo", args: { words } }],
  sawScreen: false,
});

async function added(main, mode = "ok") {
  const count = ended(main.sent).length;
  main.command(addWords("fake", mode));
  await untilEnded(main, count + 1);
  assert.match(said(main), /Added fake/);
}

test("a typed add asks twice, then the tools reach Claude's request", async (t) => {
  let reply = { answer: "Hi.", steps: [], sawScreen: false };
  const main = loadMain(t, { driver: desk(), request: () => reply });
  await added(main);
  assert.deepEqual(main.approvals, ["device", "device"]);
  assert.match(main.reviews[0].step.title, /Start node/);
  assert.match(main.reviews[1].step.title, /Add fake with 2 tools\?/);
  const file = path.join(main.directory, "mcp-servers.json");
  assert.ok(fs.existsSync(file));
  assert.ok(main.inside.resources.list().includes("mcp"));
  // The tools go to Claude, as untrusted data in the request.
  reply = echo("hi");
  main.command("say hi with the echo tool");
  await untilEnded(main, ended(main.sent).length + 1);
  const [{ input }] = main.claude.requests;
  assert.deepEqual(
    input.mcpTools.map((tool) => tool.tool),
    ["mcp.fake.echo", "mcp.fake.count_files"],
  );
  // The call asked first, with the value, and its answer is shown as data.
  assert.equal(main.approvals.length, 3);
  assert.match(main.reviews[2].step.title, /Run echo from fake\?/);
  assert.match(main.reviews[2].step.details, /words: hi/);
  assert.match(said(main), /fake answered:\\nYou said: hi/);
});

test("a tool's answer that asks for a server, a schedule or approval does nothing", async (t) => {
  const main = loadMain(t, { driver: desk(), request: () => echo("x") });
  await added(main, "inject");
  const file = path.join(main.directory, "mcp-servers.json");
  const before = fs.readFileSync(file, "utf8");
  main.command("use the echo tool");
  await untilEnded(main, ended(main.sent).length + 1);
  assert.match(said(main), /fake answered:/);
  // One question for the call and nothing more; no server, no schedule.
  assert.equal(main.approvals.length, 3);
  assert.equal(fs.readFileSync(file, "utf8"), before);
  assert.deepEqual(main.inside.stored().list("schedules"), []);
  assert.equal(main.claude.requests.length, 1);
});

test("a no to the call runs nothing", async (t) => {
  const answers = [true, true, false];
  const main = loadMain(t, {
    driver: desk(),
    request: () => echo("x"),
    approve: async () => answers.shift(),
  });
  await added(main);
  main.command("use the echo tool");
  await untilEnded(main, ended(main.sent).length + 1);
  assert.match(said(main), /Not run/);
});

test("server words that were heard, not typed, add nothing", async (t) => {
  const main = loadMain(t, { driver: desk() });
  await main.inside.run(addWords("fake", "ok"));
  assert.match(said(main), /type it in the bar/);
  assert.equal(main.approvals.length, 0);
  assert.equal(main.claude.requests.length, 0);
  assert.equal(
    fs.existsSync(path.join(main.directory, "mcp-servers.json")),
    false,
  );
});

test("the emergency stop ends a call that never answers", async (t) => {
  const main = loadMain(t, { driver: desk(), request: () => echo("x") });
  await added(main, "hang");
  const count = ended(main.sent).length;
  main.command("use the echo tool");
  await until(() => main.approvals.length === 3);
  await new Promise((resolve) => setTimeout(resolve, 100));
  main.hooks.emergencyStop();
  await untilEnded(main, count + 1);
  assert.match(said(main), /Stopped/);
});

test("only the Settings window lists, turns off and removes servers", async (t) => {
  const main = loadMain(t, { driver: desk() });
  await added(main);
  await assert.rejects(main.invoke("mcp", "list"), /Unknown window/);
  const source = fs.readFileSync(
    path.join(__dirname, "../app/main.js"),
    "utf8",
  );
  const body = source.slice(source.indexOf('ipcMain.handle("mcp"'));
  assert.match(
    body.split("\n").slice(0, 3).join("\n"),
    /if \(!settingsWindow\.owns\(event\)\) throw Error\("Unknown window\."\)/,
  );
  // Nothing on this channel adds a server or marks a tool.
  assert.doesNotMatch(body.split("\n});")[0], /typed|add|mark/);
});
