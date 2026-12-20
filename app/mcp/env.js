// The environment an MCP server starts with (K5, S-C2). Built from a short
// allow-list of what Windows programs need to run, never copied whole: no
// ANTHROPIC_*, no *_API_KEY or *_API_TOKEN, no proxy (a proxy address can
// hold a password), no Aether, Electron or Node settings, and nothing else
// that looks like a secret even if a name on the list ever matched one.
// Pure.

const keep = Object.freeze([
  "SYSTEMROOT",
  "WINDIR",
  "SYSTEMDRIVE",
  "PATH",
  "PATHEXT",
  "TEMP",
  "TMP",
  "USERPROFILE",
  "USERNAME",
  "HOMEDRIVE",
  "HOMEPATH",
  "HOME",
  "APPDATA",
  "LOCALAPPDATA",
  "PROGRAMDATA",
  "PROGRAMFILES",
  "PROGRAMFILES(X86)",
  "PROGRAMW6432",
  "COMMONPROGRAMFILES",
  "COMMONPROGRAMFILES(X86)",
  "NUMBER_OF_PROCESSORS",
  "PROCESSOR_ARCHITECTURE",
  "OS",
  "LANG",
]);
const secret =
  /^ANTHROPIC_|^CLAUDE|^OPENAI|^AETHER|^ELECTRON|^NODE_|^NPM_|_API_KEY$|_API_TOKEN$|API_?KEY|TOKEN|SECRET|PASSWORD|PASSWD|CREDENTIAL|COOKIE|AUTH|PROXY|SESSION/i;

function serverEnvironment(env = process.env) {
  const out = {};
  for (const [name, value] of Object.entries(env || {})) {
    if (typeof value !== "string") continue;
    if (!keep.includes(name.toUpperCase()) || secret.test(name)) continue;
    out[name] = value;
  }
  return out;
}

module.exports = { serverEnvironment, keep };
