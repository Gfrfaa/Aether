const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {
  ClaudeCode,
  childEnvironment,
  findClaude,
  readAuth,
  authFields,
} = require("../app/intelligence/claude-code");
const {
  states,
  errors,
  ProviderError,
  isProvider,
} = require("../app/intelligence/provider");

// A fake `claude` program. Each call answers by its arguments.
function fakeClaude(answers) {
  const calls = [];
  return {
    calls,
    exec: async (file, args, options) => {
      calls.push({ file, args, options });
      const answer = answers[args.join(" ")];
      if (typeof answer === "function") return answer(options);
      return answer || { code: 0, stdout: "" };
    },
  };
}
const installed = () => ({ file: "/usr/local/bin/claude" });
const version = { code: 0, stdout: "2.1.353 (Claude Code)\n" };

test("Claude Code not installed", async () => {
  const claude = new ClaudeCode({ find: () => ({ file: null }) });
  const status = await claude.status();
  assert.equal(status.state, states.notInstalled);
  assert.match(status.detail.installUrl, /^https:\/\/code\.claude\.com\//);
});

test("an npm script without claude.exe is reported, not run through a shell", async () => {
  const claude = new ClaudeCode({
    find: () => ({ file: null, script: "C:\\npm\\claude.cmd" }),
  });
  const status = await claude.status();
  assert.equal(status.state, states.notInstalled);
  assert.match(status.message, /official Windows installer/);
});

test("Claude Code installed but not signed in", async () => {
  const fake = fakeClaude({
    "--version": version,
    "auth status": { code: 1, stdout: '{"authMethod":"none"}' },
  });
  const claude = new ClaudeCode({ find: installed, exec: fake.exec });
  const status = await claude.status();
  assert.equal(status.state, states.notSignedIn);
  assert.equal(status.version, "2.1.353");
});

test("signed in with the subscription is ready, and only that is kept", async () => {
  const fake = fakeClaude({
    "--version": version,
    "auth status": {
      code: 0,
      stdout: JSON.stringify({
        authMethod: "claude.ai",
        loginExpiresAt: "2027-01-20T00:00:00Z",
        email: "person@example.com",
        organization: "Example",
      }),
    },
  });
  const claude = new ClaudeCode({ find: installed, exec: fake.exec });
  const status = await claude.status();
  assert.equal(status.state, states.ready);
  assert.deepEqual(status.detail, { loginExpiresAt: "2027-01-20T00:00:00Z" });
  assert.doesNotMatch(JSON.stringify(status), /example/);
});

test("an API key or other sign-in is not used as if it were the subscription", async () => {
  for (const authMethod of ["api_key", "oauth_token", "third_party"]) {
    const fake = fakeClaude({
      "--version": version,
      "auth status": { code: 0, stdout: JSON.stringify({ authMethod }) },
    });
    const claude = new ClaudeCode({ find: installed, exec: fake.exec });
    const status = await claude.status();
    assert.equal(status.state, states.otherSignIn, authMethod);
  }
});

test("a hanging or broken Claude Code is reported plainly", async () => {
  const hung = fakeClaude({ "--version": { code: -1, killed: true } });
  let status = await new ClaudeCode({
    find: installed,
    exec: hung.exec,
  }).status();
  assert.equal(status.state, states.unavailable);
  assert.match(status.message, /in time/);

  const garbled = fakeClaude({
    "--version": version,
    "auth status": { code: 0, stdout: "not json" },
  });
  status = await new ClaudeCode({
    find: installed,
    exec: garbled.exec,
  }).status();
  assert.equal(status.state, states.unavailable);

  const vanished = fakeClaude({
    "--version": { code: -1, errorCode: "ENOENT" },
  });
  status = await new ClaudeCode({
    find: installed,
    exec: vanished.exec,
  }).status();
  assert.equal(status.state, states.notInstalled);
});

test("only the version and the auth status are ever run", async () => {
  const fake = fakeClaude({
    "--version": version,
    "auth status": { code: 0, stdout: '{"authMethod":"claude.ai"}' },
  });
  await new ClaudeCode({ find: installed, exec: fake.exec }).status();
  assert.deepEqual(
    fake.calls.map((c) => c.args),
    [["--version"], ["auth", "status"]],
  );
  for (const call of fake.calls) {
    assert.equal(call.file, "/usr/local/bin/claude");
    assert.equal(call.options.shell, undefined);
    assert.ok(!call.args.includes("--bare"));
  }
});

test("no API key or token reaches the child process", async () => {
  const env = {
    PATH: "/usr/bin",
    HOME: "/home/me",
    ANTHROPIC_API_KEY: "sk-ant-secret",
    anthropic_auth_token: "secret",
    CLAUDE_CODE_OAUTH_TOKEN: "secret",
    ANTHROPIC_BASE_URL: "https://proxy.example.com",
    CLAUDE_CODE_USE_BEDROCK: "1",
    CLAUDE_CODE_SIMPLE: "1",
    OPENAI_API_KEY: "sk-secret",
  };
  assert.deepEqual(childEnvironment(env), {
    PATH: "/usr/bin",
    HOME: "/home/me",
  });
  const fake = fakeClaude({
    "--version": version,
    "auth status": { code: 0, stdout: '{"authMethod":"claude.ai"}' },
  });
  await new ClaudeCode({ find: installed, exec: fake.exec, env }).status();
  for (const call of fake.calls)
    assert.deepEqual(Object.keys(call.options.env).sort(), ["HOME", "PATH"]);
});

test("the check can be cancelled", async () => {
  const fake = fakeClaude({ "--version": { code: -1, aborted: true } });
  const status = await new ClaudeCode({
    find: installed,
    exec: fake.exec,
  }).status({
    signal: AbortSignal.abort(),
  });
  assert.equal(status.state, states.unavailable);
  assert.equal(fake.calls[0].options.signal.aborted, true);
});

test("disconnect only stops SkyFall using Claude", async () => {
  const fake = fakeClaude({});
  const claude = new ClaudeCode({ find: installed, exec: fake.exec });
  claude.disconnect();
  assert.equal((await claude.status()).state, states.disconnected);
  // Claude Code itself is never asked to log out.
  assert.equal(fake.calls.length, 0);
  claude.connect();
  assert.notEqual((await claude.status()).state, states.disconnected);
});

test("a request without Claude Code says how to install it", async () => {
  const claude = new ClaudeCode({ find: () => ({ file: null }) });
  await assert.rejects(
    claude.request({ objective: "open notepad" }),
    (error) => {
      assert.ok(error instanceof ProviderError);
      assert.equal(error.code, errors.notInstalled);
      assert.match(error.detail.installUrl, /^https:\/\/code\.claude\.com\//);
      return true;
    },
  );
});

test("the provider meets the provider contract", () => {
  assert.equal(isProvider(new ClaudeCode()), true);
  assert.equal(isProvider({ id: "x", name: "x", status() {} }), false);
  assert.throws(() => new ProviderError("made-up", "x"), TypeError);
});

test("finding claude prefers the native program and never a script", () => {
  const files = new Set([
    "C:\\Users\\me\\.local\\bin\\claude.exe",
    "C:\\npm\\claude.cmd",
  ]);
  const exists = (file) => files.has(file);
  assert.deepEqual(
    findClaude({
      env: { Path: "C:\\npm;C:\\Windows" },
      platform: "win32",
      home: "C:\\Users\\me",
      exists,
    }),
    { file: "C:\\Users\\me\\.local\\bin\\claude.exe" },
  );
  files.delete("C:\\Users\\me\\.local\\bin\\claude.exe");
  assert.deepEqual(
    findClaude({
      env: { Path: "C:\\npm" },
      platform: "win32",
      home: "C:\\Users\\me",
      exists,
    }),
    { file: null, script: "C:\\npm\\claude.cmd" },
  );
  assert.deepEqual(
    findClaude({
      env: { PATH: "/usr/bin:/opt/bin" },
      platform: "linux",
      home: "/home/me",
      exists: (f) => f === "/opt/bin/claude",
    }),
    { file: "/opt/bin/claude" },
  );
});

test("auth output keeps only the sign-in method and its end", () => {
  assert.deepEqual(readAuth('{"authMethod":"claude.ai","email":"a@b.c"}'), {
    authMethod: "claude.ai",
    loginExpiresAt: null,
  });
  assert.equal(readAuth("nope"), null);
  assert.equal(readAuth("null"), null);
});

test("SkyFall never reads Claude Code's own files", () => {
  // Code only: the comments explain what is never done.
  const source = fs
    .readFileSync(
      path.join(__dirname, "..", "app", "intelligence", "claude-code.js"),
      "utf8",
    )
    .replace(/^\s*\/\/.*$/gm, "");
  assert.doesNotMatch(
    source,
    /credentials\.json|\.claude[\\/]|keychain|readFile/i,
  );
  assert.doesNotMatch(
    source,
    /shell:\s*true|--bare|bypassPermissions|dangerously/,
  );
});

test("only exit code 0 with exactly the subscription method is ready", async () => {
  const check = async (auth) => {
    const fake = fakeClaude({ "--version": version, "auth status": auth });
    return (await new ClaudeCode({ find: installed, exec: fake.exec }).status())
      .state;
  };
  const json = (value) => JSON.stringify(value);
  const cases = [
    // Not JSON, or JSON that isn't one object.
    [{ code: 0, stdout: "" }, states.unavailable],
    [{ code: 0, stdout: "Logged in" }, states.unavailable],
    [
      { code: 0, stdout: json([{ authMethod: "claude.ai" }]) },
      states.unavailable,
    ],
    [{ code: 0, stdout: '"claude.ai"' }, states.unavailable],
    [{ code: 0, stdout: "true" }, states.unavailable],
    // Text around the JSON.
    [
      { code: 0, stdout: "Note\n" + json({ authMethod: "claude.ai" }) },
      states.unavailable,
    ],
    [
      { code: 0, stdout: json({ authMethod: "claude.ai" }) + "\nok" },
      states.unavailable,
    ],
    // Missing or non-string method.
    [{ code: 0, stdout: "{}" }, states.unavailable],
    [{ code: 0, stdout: json({ authMethod: null }) }, states.unavailable],
    [{ code: 0, stdout: json({ authMethod: 1 }) }, states.unavailable],
    [
      { code: 0, stdout: json({ authMethod: ["claude.ai"] }) },
      states.unavailable,
    ],
    [{ code: 0, stdout: json({ loggedIn: true }) }, states.unavailable],
    // Near misses of the subscription method, and unknown methods.
    [
      { code: 0, stdout: json({ authMethod: "Claude.ai" }) },
      states.unavailable,
    ],
    [
      { code: 0, stdout: json({ authMethod: " claude.ai" }) },
      states.unavailable,
    ],
    [{ code: 0, stdout: json({ authMethod: "claude" }) }, states.unavailable],
    [{ code: 0, stdout: json({ authMethod: "bedrock" }) }, states.unavailable],
    // Not signed in, whatever the exit code says.
    [{ code: 0, stdout: json({ authMethod: "none" }) }, states.notSignedIn],
    [{ code: 1, stdout: json({ authMethod: "none" }) }, states.notSignedIn],
    [{ code: 1, stdout: "" }, states.notSignedIn],
    // A failing exit with the subscription method is never ready.
    [
      { code: 1, stdout: json({ authMethod: "claude.ai" }) },
      states.notSignedIn,
    ],
    [
      { code: 2, stdout: json({ authMethod: "claude.ai" }) },
      states.unavailable,
    ],
    [
      { code: -1, stdout: json({ authMethod: "claude.ai" }) },
      states.unavailable,
    ],
    [{ code: 2, stdout: json({ authMethod: "none" }) }, states.unavailable],
    // Every documented method other than the subscription.
    ...["oauth_token", "api_key", "api_key_helper", "third_party"].map(
      (authMethod) => [
        { code: 0, stdout: json({ authMethod }) },
        states.otherSignIn,
      ],
    ),
    [
      { code: 0, stdout: json({ authMethod: "claude.ai" }) + "\n" },
      states.ready,
    ],
  ];
  for (const [auth, state] of cases)
    assert.equal(await check(auth), state, JSON.stringify(auth));
});

test("every state from auth status has a plain message and no raw output", async () => {
  for (const stdout of ["garbage sk-ant-x", '{"authMethod":"odd sk-ant-x"}'])
    for (const code of [0, 1, 2]) {
      const fake = fakeClaude({
        "--version": version,
        "auth status": { code, stdout },
      });
      const status = await new ClaudeCode({
        find: installed,
        exec: fake.exec,
      }).status();
      assert.ok(Object.values(states).includes(status.state));
      assert.notEqual(status.state, states.ready);
      assert.match(status.message, /^[A-Z].*\.$/);
      assert.doesNotMatch(JSON.stringify(status), /sk-ant-x/);
    }
});

test("an odd version or end date is not passed on", async () => {
  const fake = fakeClaude({
    "--version": { code: 0, stdout: "<script>alert(1)</script>" },
    "auth status": {
      code: 0,
      stdout: JSON.stringify({
        authMethod: "claude.ai",
        loginExpiresAt: "soon, ask person@example.com",
      }),
    },
  });
  const status = await new ClaudeCode({
    find: installed,
    exec: fake.exec,
  }).status();
  assert.equal(status.state, states.ready);
  assert.equal(status.version, "unknown");
  assert.deepEqual(status.detail, { loginExpiresAt: null });
  assert.equal(
    readAuth('{"authMethod":"claude.ai","loginExpiresAt":"2027-01-20"}')
      .loginExpiresAt,
    "2027-01-20",
  );
});

test("a loggedIn field that is false or odd is never ready", async () => {
  const check = async (auth) => {
    const fake = fakeClaude({ "--version": version, "auth status": auth });
    return (await new ClaudeCode({ find: installed, exec: fake.exec }).status())
      .state;
  };
  const json = (value) => JSON.stringify(value);
  const cases = [
    [
      { code: 0, stdout: json({ loggedIn: false, authMethod: "claude.ai" }) },
      states.notSignedIn,
    ],
    [
      { code: 1, stdout: json({ loggedIn: false, authMethod: "claude.ai" }) },
      states.notSignedIn,
    ],
    [
      { code: 0, stdout: json({ loggedIn: false, authMethod: "api_key" }) },
      states.notSignedIn,
    ],
    [{ code: 0, stdout: json({ loggedIn: false }) }, states.notSignedIn],
    ...["true", "false", 1, 0, null, [], {}].map((loggedIn) => [
      { code: 0, stdout: json({ loggedIn, authMethod: "claude.ai" }) },
      states.unavailable,
    ]),
    [
      { code: 1, stdout: json({ loggedIn: "no", authMethod: "none" }) },
      states.unavailable,
    ],
    [
      { code: 0, stdout: json({ loggedIn: true, authMethod: "claude.ai" }) },
      states.ready,
    ],
    [
      { code: 0, stdout: json({ loggedIn: true, authMethod: "api_key" }) },
      states.otherSignIn,
    ],
  ];
  for (const [auth, state] of cases)
    assert.equal(await check(auth), state, JSON.stringify(auth));
});

test("exit code 1 means not signed in only with a JSON object or no output", async () => {
  const run = async (auth) => {
    const fake = fakeClaude({ "--version": version, "auth status": auth });
    return new ClaudeCode({ find: installed, exec: fake.exec }).status();
  };
  for (const stdout of ["", "  \n", "{}", '{"authMethod":"none"}'])
    assert.equal(
      (await run({ code: 1, stdout })).state,
      states.notSignedIn,
      JSON.stringify(stdout),
    );
  // A crash that exits 1 is not a sign-in answer.
  for (const stdout of [
    "TypeError: cannot read properties of undefined",
    "[]",
    "null",
    '"none"',
    'Note {"authMethod":"none"}',
  ]) {
    const status = await run({ code: 1, stdout, stderr: "Error" });
    assert.equal(status.state, states.unavailable, JSON.stringify(stdout));
    assert.match(status.message, /doesn’t recognise/);
  }
});

test("auth fields show only names SkyFall knows, never a value used as a key", () => {
  assert.deepEqual(
    authFields(
      JSON.stringify({
        authMethod: "claude.ai",
        loggedIn: true,
        sk_ant_api03_abc123: 1,
        person_example_com: 2,
        orgId: "x",
        subscriptionType: "max",
      }),
    ),
    {
      names: ["authMethod", "loggedIn", "orgId", "subscriptionType"],
      others: 2,
    },
  );
  const known = [
    "authMethod",
    "loggedIn",
    "loginExpiresAt",
    "configDirectory",
    "apiProvider",
    "apiKeySource",
    "email",
    "orgId",
    "orgName",
    "subscriptionType",
    "organization",
  ];
  const all = Object.fromEntries(known.map((name) => [name, "v"]));
  assert.deepEqual(authFields(JSON.stringify(all)), {
    names: known,
    others: 0,
  });
  assert.deepEqual(authFields('{"AuthMethod":1,"email ":2}'), {
    names: [],
    others: 2,
  });
});

test("auth fields are names only", () => {
  assert.deepEqual(
    authFields('{"authMethod":"claude.ai","email":"a@b.c","bad key":1}'),
    { names: ["authMethod", "email"], others: 1 },
  );
  for (const bad of ["", "nope", "[]", "null", '"x"', "{} trailing"])
    assert.equal(authFields(bad), null, bad);
  assert.equal(readAuth("[]"), null);
  assert.equal(readAuth("{}"), null);
  assert.equal(readAuth('{"authMethod":5}'), null);
});

test("the child environment drops every name that could change who pays, and keeps the person's own setup", () => {
  const dropped = [
    "ANTHROPIC_API_KEY",
    "ANTHROPIC_AUTH_TOKEN",
    "ANTHROPIC_BASE_URL",
    "ANTHROPIC_CUSTOM_HEADERS",
    "ANTHROPIC_MODEL",
    "ANTHROPIC_BEDROCK_BASE_URL",
    "anthropic_api_key",
    "Anthropic_Something_New",
    "CLAUDE_CODE_USE_BEDROCK",
    "CLAUDE_CODE_USE_VERTEX",
    "CLAUDE_CODE_USE_FOUNDRY",
    "claude_code_use_something_new",
    "CLAUDE_CODE_OAUTH_TOKEN_FILE_DESCRIPTOR",
    "CLAUDE_CODE_API_KEY_FILE_DESCRIPTOR",
    "claude_code_x_file_descriptor",
    "CLAUDE_CODE_OAUTH_TOKEN",
    "claude_code_oauth_token",
    "CLAUDE_CODE_SIMPLE",
    "AWS_BEARER_TOKEN_BEDROCK",
    "aws_bearer_token_bedrock",
    "OPENAI_API_KEY",
    "GEMINI_API_KEY",
    "my_api_key",
    "NODE_OPTIONS",
    "node_options",
    "CLAUDE_CODE_OAUTH_REFRESH_TOKEN",
    "claude_code_oauth_client_id",
    "BUN_OPTIONS",
    "bun_options",
    "API_KEY",
    "api_key",
  ];
  const kept = [
    "PATH",
    "HOME",
    "USERPROFILE",
    "APPDATA",
    "CLAUDE_CONFIG_DIR",
    "HTTP_PROXY",
    "HTTPS_PROXY",
    "NO_PROXY",
    "http_proxy",
    "https_proxy",
    "no_proxy",
    "CLAUDE_CODE_GIT_BASH_PATH",
    "API_KEY_HINT",
    "NODE_ENV",
  ];
  const env = Object.fromEntries(
    [...dropped, ...kept].map((name) => [name, "value-" + name]),
  );
  const child = childEnvironment(env);
  for (const name of dropped) assert.ok(!(name in child), name);
  for (const name of kept) assert.equal(child[name], "value-" + name, name);
  assert.deepEqual(Object.keys(child).sort(), [...kept].sort());
});

test("the child environment drops other services' tokens, secrets, passwords and keys", () => {
  const dropped = [
    "GITHUB_TOKEN",
    "GH_TOKEN",
    "API_TOKEN",
    "github_token",
    "Npm_Token",
    "OPENAI_KEY",
    "AWS_SECRET_ACCESS_KEY",
    "aws_secret_access_key",
    "AWS_SESSION_TOKEN",
    "DJANGO_SECRET_KEY",
    "CLIENT_SECRET",
    "client_secret",
    "DB_PASSWORD",
    "Db_Password",
    "STRIPE_KEY",
    "SSH_KEY",
    "TOKEN",
    "SECRET",
    "PASSWORD",
    "KEY",
    "token",
  ];
  const kept = [
    "PATH",
    "Path",
    "PATHEXT",
    "HOME",
    "USERPROFILE",
    "APPDATA",
    "LOCALAPPDATA",
    "TEMP",
    "TMP",
    "TMPDIR",
    "SystemRoot",
    "windir",
    "ComSpec",
    "LANG",
    "LC_ALL",
    "LC_CTYPE",
    "TERM",
    "XDG_RUNTIME_DIR",
    "XDG_CONFIG_HOME",
    "HTTP_PROXY",
    "HTTPS_PROXY",
    "NO_PROXY",
    "ALL_PROXY",
    "http_proxy",
    "https_proxy",
    "no_proxy",
    "all_proxy",
    "SSL_CERT_FILE",
    "NODE_EXTRA_CA_CERTS",
    "CLAUDE_CONFIG_DIR",
    "claude_config_dir",
    // Not secrets, though they name a key, a token or an auth socket.
    "SSH_AUTH_SOCK",
    "GPG_AGENT_INFO",
    // AWS_ACCESS_KEY_ID used to be kept here. Fourth review: it pairs with
    // the secret key, so it is dropped now (see the test below).
    "KEYBOARD_LAYOUT",
    "TOKEN_COUNT_HINT",
    "API_KEY_HINT",
    "NODE_ENV",
  ];
  const env = Object.fromEntries(
    [...dropped, ...kept].map((name) => [name, "value-" + name]),
  );
  const child = childEnvironment(env);
  for (const name of dropped) assert.ok(!(name in child), name);
  for (const name of kept) assert.equal(child[name], "value-" + name, name);
  assert.deepEqual(Object.keys(child).sort(), [...kept].sort());
  // The keep-list never lets a name through that could change who pays.
  assert.deepEqual(
    childEnvironment({ XDG_X_API_KEY: "a", LC_ANTHROPIC: "b", PATH: "/bin" }),
    { LC_ANTHROPIC: "b", PATH: "/bin" },
  );
  // A keep-list name with a credential ending is still kept: it is needed
  // to run, never a credential SkyFall chose to pass.
  assert.equal(childEnvironment({ XDG_SESSION_KEY: "x" }).XDG_SESSION_KEY, "x");
});

test("finding claude uses only absolute PATH folders", () => {
  const seen = [];
  const exists = (file) => (seen.push(file), false);
  findClaude({
    env: { PATH: "bin:./tools:/usr/bin::relative/x" },
    platform: "linux",
    home: "/home/me",
    exists,
  });
  assert.deepEqual(seen, ["/usr/bin/claude", "/home/me/.local/bin/claude"]);
  seen.length = 0;
  findClaude({
    env: { Path: "bin;.\\tools;C:\\Tools;C:relative;\\\\server\\share;\\x" },
    platform: "win32",
    home: "C:\\Users\\me",
    exists,
  });
  assert.deepEqual(
    seen.filter((file) => file.endsWith(".exe")),
    [
      "C:\\Tools\\claude.exe",
      "\\\\server\\share\\claude.exe",
      "C:\\Users\\me\\.local\\bin\\claude.exe",
    ],
  );
  assert.deepEqual(
    findClaude({
      env: { PATH: "bin" },
      platform: "linux",
      home: "/home/me",
      exists: (file) => file === "bin/claude",
    }),
    { file: null },
  );
});

test("a request needs a recent ready status, and refuses otherwise without starting Claude", async () => {
  const spawned = [];
  const spawn = (...args) => {
    spawned.push(args);
    throw Error("must not start");
  };
  const cases = [
    [{ code: 1, stdout: '{"authMethod":"none"}' }, errors.notSignedIn],
    [{ code: 0, stdout: '{"authMethod":"api_key"}' }, errors.otherSignIn],
    [{ code: 0, stdout: '{"authMethod":"oauth_token"}' }, errors.otherSignIn],
    [{ code: 0, stdout: "not json" }, errors.unavailable],
    [{ code: -1, killed: true, stdout: "" }, errors.unavailable],
  ];
  for (const [answer, code] of cases) {
    const fake = fakeClaude({ "--version": version, "auth status": answer });
    const claude = new ClaudeCode({ find: installed, exec: fake.exec, spawn });
    await assert.rejects(claude.request({ objective: "open notepad" }), (e) => {
      assert.ok(e instanceof ProviderError);
      assert.equal(e.code, code, answer.stdout);
      return true;
    });
    assert.deepEqual(
      fake.calls.map((c) => c.args.join(" ")),
      ["--version", "auth status"],
    );
  }
  const missing = new ClaudeCode({
    find: () => ({ file: null }),
    spawn,
  });
  await assert.rejects(missing.request({ objective: "x" }), (e) => {
    assert.equal(e.code, errors.notInstalled);
    assert.match(e.detail.installUrl, /^https:\/\/code\.claude\.com\//);
    return true;
  });
  assert.equal(spawned.length, 0);
});

test("a ready status is trusted for 60 seconds, then checked again", async () => {
  let clock = 1000000;
  let method = "claude.ai";
  const fake = fakeClaude({
    "--version": version,
    "auth status": () => ({
      code: 0,
      stdout: JSON.stringify({ authMethod: method }),
    }),
  });
  let started = 0;
  const spawn = () => {
    started++;
    throw Object.assign(Error("stop here"), { code: "EPERM" });
  };
  const claude = new ClaudeCode({
    find: installed,
    exec: fake.exec,
    spawn,
    now: () => clock,
    tmpRoot: require("node:os").tmpdir(),
  });
  // The status the app checked at start-up counts as the recent check.
  assert.equal((await claude.status()).state, states.ready);
  const authCalls = () =>
    fake.calls.filter((c) => c.args.join(" ") === "auth status").length;
  await assert.rejects(claude.request({ objective: "x" }), {
    code: errors.crashed,
  });
  assert.equal(authCalls(), 1);
  assert.equal(started, 1);
  clock += 59999;
  await assert.rejects(claude.request({ objective: "x" }), {
    code: errors.crashed,
  });
  assert.equal(authCalls(), 1);
  // Older than 60 s: checked again, and now it's signed in another way.
  clock += 2;
  method = "api_key";
  await assert.rejects(claude.request({ objective: "x" }), {
    code: errors.otherSignIn,
  });
  assert.equal(authCalls(), 2);
  assert.equal(started, 2);
  // A clock that went backwards never makes an old answer count.
  method = "claude.ai";
  await claude.status();
  clock -= 1000;
  await assert.rejects(claude.request({ objective: "x" }));
  assert.equal(authCalls(), 4);
});

test("an empty objective is a ProviderError before anything starts", async () => {
  const fake = fakeClaude({});
  const claude = new ClaudeCode({ find: installed, exec: fake.exec });
  for (const objective of ["", "   ", undefined, 42])
    await assert.rejects(claude.request({ objective }), (e) => {
      assert.ok(e instanceof ProviderError, String(e));
      assert.equal(e.code, errors.badRequest);
      return true;
    });
  await assert.rejects(claude.request(null), { code: errors.badRequest });
  assert.equal(fake.calls.length, 0);
});

// Fourth independent review: more credential names that reached the child.
test("the child environment drops passwords, PATs, credentials and database URLs", () => {
  const dropped = [
    "PGPASSWORD",
    "pgpassword",
    "MYSQL_PASSWORD",
    "PASSWORD",
    "GITHUB_PAT",
    "AZURE_DEVOPS_PAT",
    "ado_pat",
    "GOOGLE_APPLICATION_CREDENTIALS",
    "AWS_CREDENTIALS",
    "CREDENTIALS",
    "DATABASE_URL",
    "database_url",
    "AWS_ACCESS_KEY_ID",
    "aws_access_key_id",
  ];
  const kept = [
    "PATH",
    "HOME",
    "CLAUDE_CONFIG_DIR",
    "HTTPS_PROXY",
    "XDG_CONFIG_HOME",
    "LC_ALL",
    "PATCH_LEVEL",
    "COMPAT",
    "DATABASE_NAME",
    "PASSWORD_HINT_SHOWN",
    "SSH_AUTH_SOCK",
  ];
  const env = Object.fromEntries(
    [...dropped, ...kept].map((name) => [name, "value-" + name]),
  );
  const child = childEnvironment(env);
  for (const name of dropped) assert.ok(!(name in child), name);
  assert.deepEqual(Object.keys(child).sort(), [...kept].sort());
});
