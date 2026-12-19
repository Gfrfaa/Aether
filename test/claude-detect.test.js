const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFile } = require("node:child_process");
const { detect } = require("../scripts/claude-detect");

const script = path.join(__dirname, "..", "scripts", "claude-detect.js");
// Values a real answer could hold. None of them may ever be printed.
const secrets = [
  "person@example.com",
  "Secret Org 7f3a",
  "sk-ant-fake-9c1d",
  "token-5e2b",
  "sk_ant_fake_4d2e",
];
const answers = {
  ready: {
    code: 0,
    stdout: JSON.stringify({
      authMethod: "claude.ai",
      loginExpiresAt: "2027-01-20T00:00:00Z",
      email: secrets[0],
      orgName: secrets[1],
    }),
  },
  notSignedIn: { code: 1, stdout: '{"authMethod":"none"}\n' },
  apiKey: {
    code: 0,
    stdout: JSON.stringify({ authMethod: "api_key", apiKeyHint: secrets[2] }),
  },
  garbage: { code: 0, stdout: "Signed in with " + secrets[3] + "\n" },
  around: {
    code: 0,
    stdout:
      "Note " + JSON.stringify({ authMethod: "claude.ai", email: secrets[0] }),
  },
  keyAsName: {
    code: 0,
    stdout: JSON.stringify({
      authMethod: "claude.ai",
      loggedIn: true,
      sk_ant_fake_4d2e: true,
      subscriptionType: "max",
    }),
  },
  oddMethod: {
    code: 0,
    stdout: JSON.stringify({ authMethod: secrets[3], [secrets[0]]: 1 }),
  },
};

function fakeExec(answer) {
  const calls = [];
  return {
    calls,
    exec: async (file, args) => {
      calls.push(args.join(" "));
      if (args[0] === "--version")
        return { code: 0, stdout: "2.1.353 (Claude Code)\n" };
      if (args.join(" ") === "auth status") return answer;
      return { code: 9, stdout: "" };
    },
  };
}
const found = () => ({ file: "/fake/bin/claude" });
const field = (lines, name) =>
  lines
    .find((line) => line.startsWith(name + ":"))
    ?.slice(name.length + 1)
    .trim();
const noSecrets = (text) => {
  for (const secret of secrets) assert.ok(!text.includes(secret), secret);
};

test("detection prints the state and method, and never the answer's values", async () => {
  const cases = [
    ["ready", "ready", "claude.ai"],
    ["notSignedIn", "notSignedIn", "none"],
    ["apiKey", "otherSignIn", "api_key"],
    ["garbage", "unavailable", "none found"],
    ["around", "unavailable", "none found"],
    ["oddMethod", "unavailable", "not recognised (value not shown)"],
  ];
  for (const [name, state, method] of cases) {
    const fake = fakeExec(answers[name]);
    const lines = await detect({ env: {}, find: found, exec: fake.exec });
    assert.equal(field(lines, "Claude Code"), "/fake/bin/claude", name);
    assert.equal(field(lines, "Version"), "2.1.353", name);
    assert.equal(field(lines, "State"), state, name);
    assert.ok(field(lines, "Message"), name);
    assert.equal(field(lines, "Sign-in method"), method, name);
    assert.deepEqual(fake.calls, ["--version", "auth status"], name);
    const text = lines.join("\n");
    noSecrets(text);
    if (name !== "garbage" && name !== "around" && name !== "oddMethod")
      assert.ok(!text.includes(answers[name].stdout.trim()), name);
  }
  const ready = await detect({
    env: {},
    find: found,
    exec: fakeExec(answers.ready).exec,
  });
  assert.equal(field(ready, "Sign-in ends"), "2027-01-20T00:00:00Z");
  assert.equal(
    field(ready, "Answer fields"),
    "authMethod, loginExpiresAt, email, orgName",
  );
  const odd = await detect({
    env: {},
    find: found,
    exec: fakeExec(answers.oddMethod).exec,
  });
  // A field name that isn't a plain identifier is only counted.
  assert.equal(field(odd, "Answer fields"), "authMethod and 1 other");
  // So is one that looks like an identifier but isn't a known field name.
  const keyed = await detect({
    env: {},
    find: found,
    exec: fakeExec(answers.keyAsName).exec,
  });
  assert.equal(field(keyed, "State"), "ready");
  assert.equal(
    field(keyed, "Answer fields"),
    "authMethod, loggedIn, subscriptionType and 1 other",
  );
  noSecrets(keyed.join("\n"));
});

test("detection reports a missing or unusable Claude Code", async () => {
  const exec = async () => assert.fail("nothing runs");
  let lines = await detect({ env: {}, find: () => ({ file: null }), exec });
  assert.equal(field(lines, "Claude Code"), "not found");
  assert.equal(field(lines, "State"), "notInstalled");
  lines = await detect({
    env: {},
    find: () => ({ file: null, script: "C:\\npm\\claude.cmd" }),
    exec,
  });
  assert.match(field(lines, "Claude Code"), /^not usable/);
  assert.equal(field(lines, "State"), "notInstalled");
});

test("the detection script reads no files and never signs in or out", () => {
  const source = fs.readFileSync(script, "utf8").replace(/^\s*\/\/.*$/gm, "");
  assert.doesNotMatch(source, /require\("node:fs"\)|readFile|\.claude[\\/]/);
  assert.doesNotMatch(source, /["'\s]log(in|out)["'\s]|--bare|shell:\s*true/);
  // The raw answer only ever goes to the parsers.
  const uses = source.match(/[\w.]+\(?answer\.stdout/g);
  assert.deepEqual(uses, [
    "readAuth(answer.stdout",
    "authFields(answer.stdout",
  ]);
});

// End to end with fake `claude` programs on PATH. They are shell scripts,
// so this part needs a POSIX system.
const posix = process.platform !== "win32";
function fakeInstall(dir, answer) {
  const bin = path.join(dir, "bin");
  fs.mkdirSync(bin, { recursive: true });
  if (!answer) return bin;
  // printf is built into sh, so PATH needs nothing but the fake.
  const quoted = "'" + answer.stdout.replace(/'/g, "'\\''") + "'";
  fs.writeFileSync(
    path.join(bin, "claude"),
    [
      "#!/bin/sh",
      'if [ "$1" = "--version" ]; then echo "2.1.353 (Claude Code)"; exit 0; fi',
      'if [ "$1 $2" = "auth status" ]; then printf "%s" ' +
        quoted +
        "; exit " +
        answer.code +
        "; fi",
      "exit 9",
      "",
    ].join("\n"),
    { mode: 0o755 },
  );
  return bin;
}
function runScript(dir, bin) {
  return new Promise((resolve) =>
    execFile(
      process.execPath,
      [script],
      { env: { PATH: bin, HOME: dir }, timeout: 20000 },
      (error, stdout, stderr) =>
        resolve({ code: error ? error.code : 0, stdout, stderr }),
    ),
  );
}

test(
  "node scripts/claude-detect.js against fake installations",
  { skip: !posix && "needs a POSIX shell for the fake claude" },
  async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "skyfall-detect-"));
    try {
      const cases = [
        ["missing", null, "notInstalled"],
        ["notSignedIn", answers.notSignedIn, "notSignedIn"],
        ["ready", answers.ready, "ready"],
        ["apiKey", answers.apiKey, "otherSignIn"],
        ["garbage", answers.garbage, "unavailable"],
        ["around", answers.around, "unavailable"],
      ];
      for (const [name, answer, state] of cases) {
        const dir = path.join(root, name);
        const bin = fakeInstall(dir, answer);
        const result = await runScript(dir, bin);
        assert.equal(result.code, 0, name + ": " + result.stderr);
        const lines = result.stdout.trim().split("\n");
        assert.equal(field(lines, "State"), state, name);
        if (answer)
          assert.equal(
            field(lines, "Claude Code"),
            path.join(bin, "claude"),
            name,
          );
        noSecrets(result.stdout + result.stderr);
      }
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  },
);
