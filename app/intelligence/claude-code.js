const { execFile } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { states, errors, ProviderError } = require("./provider");

// Claude, through the official Claude Code installation on this computer.
// SkyFall never sees a Claude credential: sign-in belongs to Claude Code,
// and SkyFall only asks `claude auth status` whether it is signed in. It
// never reads Claude Code's files, keychain entries or tokens.
//
// Personal use only (DECISIONS.md D3): if SkyFall is ever given to other
// people, this provider must be replaced by one where each person brings
// their own API key.

// Claude Code prefers these over the subscription sign-in, and in `-p` mode
// "the key is always used when present". Removing them keeps every request
// on the person's own subscription, never silently on API billing.
const blocked = [
  "ANTHROPIC_API_KEY",
  "ANTHROPIC_AUTH_TOKEN",
  "ANTHROPIC_BASE_URL",
  "CLAUDE_CODE_OAUTH_TOKEN",
  "CLAUDE_CODE_USE_BEDROCK",
  "CLAUDE_CODE_USE_VERTEX",
  "CLAUDE_CODE_USE_FOUNDRY",
  // Bare mode skips the subscription sign-in.
  "CLAUDE_CODE_SIMPLE",
];
function childEnvironment(env = process.env) {
  const next = {};
  for (const [key, value] of Object.entries(env))
    if (!blocked.includes(key.toUpperCase()) && !/_API_KEY$/i.test(key))
      next[key] = value;
  return next;
}

// Only the program itself is run, never a shell, so on Windows the native
// claude.exe is required. The official installer puts it in
// %USERPROFILE%\.local\bin.
function findClaude({
  env = process.env,
  platform = process.platform,
  home = os.homedir(),
  exists = (file) => {
    try {
      return fs.statSync(file).isFile();
    } catch {
      return false;
    }
  },
} = {}) {
  const win = platform === "win32";
  const name = win ? "claude.exe" : "claude";
  const separator = win ? ";" : ":";
  const join = win ? path.win32.join : path.posix.join;
  const pathKey = Object.keys(env).find((k) => k.toUpperCase() === "PATH");
  const folders = [
    ...(env[pathKey] || "").split(separator).filter(Boolean),
    join(home, ".local", "bin"),
  ];
  for (const folder of folders) {
    const file = join(folder, name);
    if (exists(file)) return { file };
  }
  // An npm install can leave only a claude.cmd script, which would need a
  // shell to run.
  if (win)
    for (const folder of folders)
      if (exists(join(folder, "claude.cmd")))
        return { file: null, script: join(folder, "claude.cmd") };
  return { file: null };
}

function run(file, args, { signal, timeout = 8000, env } = {}) {
  return new Promise((resolve) => {
    execFile(
      file,
      args,
      {
        timeout,
        signal,
        env,
        cwd: os.homedir(),
        windowsHide: true,
        maxBuffer: 256 * 1024,
      },
      (error, stdout) =>
        resolve({
          code: error ? (typeof error.code === "number" ? error.code : -1) : 0,
          errorCode: error?.code,
          killed: !!error?.killed,
          aborted: error?.name === "AbortError",
          stdout: String(stdout || ""),
        }),
    );
  });
}

// The sign-in methods `claude auth status` documents. Only "claude.ai" is
// the subscription. Any other value is treated as an answer SkyFall doesn't
// recognise, never as a sign-in.
const authMethods = Object.freeze([
  "none",
  "claude.ai",
  "oauth_token",
  "api_key",
  "api_key_helper",
  "third_party",
]);
const datePattern = /^\d{4}-\d{2}-\d{2}(T[\d:.]+(Z|[+-]\d{2}:?\d{2})?)?$/;

// The whole output must be one JSON object, nothing around it. Anything else
// is null, which never counts as signed in.
function parseAuth(stdout) {
  try {
    const data = JSON.parse(stdout);
    if (!data || typeof data !== "object" || Array.isArray(data)) return null;
    return data;
  } catch {
    return null;
  }
}

// From `claude auth status`, keep only how it is signed in and when that
// ends. Everything else, such as the account's address, is dropped here.
function readAuth(stdout) {
  const data = parseAuth(stdout);
  if (!data || typeof data.authMethod !== "string") return null;
  return {
    authMethod: data.authMethod,
    loginExpiresAt:
      typeof data.loginExpiresAt === "string" &&
      datePattern.test(data.loginExpiresAt)
        ? data.loginExpiresAt
        : null,
  };
}

// The names of the fields Claude Code answered with, never their values, so
// a change in its format can be reported. Odd names are only counted.
function authFields(stdout) {
  const data = parseAuth(stdout);
  if (!data) return null;
  const names = Object.keys(data);
  const shown = names
    .filter((name) => /^[A-Za-z_][A-Za-z0-9_]{0,39}$/.test(name))
    .slice(0, 40);
  return { names: shown, others: names.length - shown.length };
}

const installUrl = "https://code.claude.com/docs/en/setup";

class ClaudeCode {
  constructor({ find = findClaude, exec = run, env = process.env } = {}) {
    Object.assign(this, { find, exec, env });
    this.id = "claude-code";
    this.name = "Claude";
    this.disconnected = false;
  }
  environment() {
    return childEnvironment(this.env);
  }
  async status({ signal } = {}) {
    if (this.disconnected)
      return {
        state: states.disconnected,
        message: "SkyFall isn’t using Claude. Connect it again in Settings.",
      };
    const found = this.find({ env: this.env });
    if (!found.file)
      return {
        state: states.notInstalled,
        message: found.script
          ? "Claude Code was installed with npm, which SkyFall can’t start without a shell. Install it with the official Windows installer."
          : "Claude Code isn’t installed. Install it from the official page, then check again.",
        detail: { installUrl },
      };
    const env = this.environment();
    const version = await this.exec(found.file, ["--version"], {
      signal,
      env,
      timeout: 8000,
    });
    if (version.aborted)
      return { state: states.unavailable, message: "Check cancelled." };
    if (version.errorCode === "ENOENT")
      return {
        state: states.notInstalled,
        message:
          "Claude Code isn’t installed. Install it from the official page, then check again.",
        detail: { installUrl },
      };
    if (version.killed || version.code !== 0)
      return {
        state: states.unavailable,
        message: version.killed
          ? "Claude Code didn’t answer in time."
          : "Claude Code couldn’t start.",
      };
    const first = version.stdout.trim().split(/\s/)[0];
    const versionText = /^\d+\.\d+\.\d+[\w.+-]{0,20}$/.test(first)
      ? first
      : "unknown";
    const auth = await this.exec(found.file, ["auth", "status"], {
      signal,
      env,
      timeout: 8000,
    });
    if (auth.aborted)
      return { state: states.unavailable, message: "Check cancelled." };
    if (auth.killed)
      return {
        state: states.unavailable,
        message: "Claude Code didn’t answer in time.",
        version: versionText,
      };
    const info = readAuth(auth.stdout);
    const unrecognised = {
      state: states.unavailable,
      message: "Claude Code gave an answer SkyFall doesn’t recognise.",
      version: versionText,
    };
    // Exit code 1 means not signed in, whatever the output says.
    if (auth.code === 1 || (auth.code === 0 && info?.authMethod === "none"))
      return {
        state: states.notSignedIn,
        message: "Claude Code isn’t signed in. Connect Claude to sign in.",
        version: versionText,
      };
    if (auth.code !== 0 || !info || !authMethods.includes(info.authMethod))
      return unrecognised;
    // Ready needs exit code 0 and exactly the subscription sign-in.
    if (info.authMethod !== "claude.ai")
      return {
        state: states.otherSignIn,
        message:
          "Claude Code is signed in another way, not with your Claude subscription. SkyFall only uses the subscription sign-in.",
        version: versionText,
        detail: { authMethod: info.authMethod },
      };
    return {
      state: states.ready,
      message: "Connected to Claude through Claude Code.",
      version: versionText,
      detail: { loginExpiresAt: info.loginExpiresAt },
    };
  }
  // Requests arrive in Phase 1B. Until then this says so plainly instead of
  // pretending to answer.
  async request() {
    throw new ProviderError(
      errors.notImplemented,
      "Claude requests aren’t available in this build yet. Local commands and saved workflows still work.",
    );
  }
  cancel() {}
  close() {}
  // Only stops SkyFall using Claude. Claude Code stays signed in.
  disconnect() {
    this.disconnected = true;
  }
  connect() {
    this.disconnected = false;
  }
}

module.exports = {
  ClaudeCode,
  childEnvironment,
  findClaude,
  readAuth,
  authFields,
  authMethods,
  run,
  blocked,
};
