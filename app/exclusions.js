// Apps SkyFall never looks at or controls. While one of them is in front,
// SkyFall captures nothing and sends no input, and a request is refused with a
// plain message. The check runs before every capture and every input batch.
//
// An app is named by its program file on Windows (`keepass.exe`) and by its
// bundle id on macOS (`com.bitwarden.desktop`). Names are stored in lower case.
// Nothing here reads the screen or the system: the caller passes the app in
// front, as `frontApp()` in `controls/front.js` returns it.

// Common password managers, Windows Security and the Windows sign-in and
// permission prompts. Each has a name people recognise, for the message.
const known = {
  "1password.exe": "1Password",
  "keepass.exe": "KeePass",
  "keepassxc.exe": "KeePassXC",
  "bitwarden.exe": "Bitwarden",
  "lastpass.exe": "LastPass",
  "dashlane.exe": "Dashlane",
  "securityhealthui.exe": "Windows Security",
  "credentialuibroker.exe": "Windows sign-in",
  "consent.exe": "User Account Control",
  "com.1password.1password": "1Password",
  "com.agilebits.onepassword7": "1Password",
  "com.bitwarden.desktop": "Bitwarden",
  "org.keepassxc.keepassxc": "KeePassXC",
  "com.apple.keychainaccess": "Keychain Access",
  "com.apple.passwords": "Passwords",
};
const defaults = Object.freeze(Object.keys(known));

const most = 200;
const longest = 128;
// A program file name: no folders, no wildcards, ending in `.exe`.
const program = /^[a-z0-9_][a-z0-9 ._()+-]*\.exe$/;
// A reverse-DNS bundle id with at least two parts.
const bundle = /^[a-z0-9][a-z0-9_-]*(?:\.[a-z0-9_-]+)+$/;

function entry(value) {
  if (typeof value !== "string") return null;
  const name = value.trim().toLowerCase();
  if (!name || name.length > longest) return null;
  if (name.endsWith(".exe")) return program.test(name) ? name : null;
  return bundle.test(name) ? name : null;
}

// The list as it is stored, or an error. Like other settings, a list with
// anything else in it is refused whole rather than partly kept.
function validate(list) {
  if (!Array.isArray(list) || list.length > most)
    throw Error("That setting couldn’t be changed.");
  const out = [];
  for (const value of list) {
    const name = entry(value);
    if (!name) throw Error("That setting couldn’t be changed.");
    if (!out.includes(name)) out.push(name);
  }
  return out;
}
const valid = (list) => {
  try {
    validate(list);
    return true;
  } catch {
    return false;
  }
};

// The defaults, without any the person took off, and with the ones they added.
function merge(base = defaults, added = [], removed = []) {
  const gone = new Set(validate(removed));
  const out = validate(base).filter((name) => !gone.has(name));
  for (const name of validate(added)) if (!out.includes(name)) out.push(name);
  return out.slice(0, most);
}

// The last part of a Windows path, which is how Windows names a program.
const basename = (id) => id.split(/[\\/]/).at(-1).trim().toLowerCase();

// Whether the app in front is on the list. An unknown app in front, or a
// system that can't say, is not excluded but is marked `unknown`, so the caller
// decides. `name` is what to call the app in the message.
function excluded(front, list = defaults, platform = process.platform) {
  const id = typeof front?.id === "string" ? front.id : "";
  if (!id || (platform !== "win32" && platform !== "darwin"))
    return { excluded: false, unknown: true };
  const key = platform === "win32" ? basename(id) : id.trim().toLowerCase();
  const names = Array.isArray(list) ? list : [];
  const match = names.some(
    (name) =>
      typeof name === "string" &&
      name.toLowerCase() === key &&
      (platform === "win32") === key.endsWith(".exe"),
  );
  if (!match) return { excluded: false };
  // A known name first: Windows would call UAC's prompt just “consent”.
  const shown =
    known[key] ||
    (typeof front.name === "string" && front.name.trim()) ||
    key.replace(/\.exe$/, "");
  return { excluded: true, name: shown };
}

// The message for the bar. The template is English and is translated by the
// caller, which then puts the app's name in place of `{name}`.
function reason(name) {
  return {
    template: "SkyFall doesn’t look at or control {name}.",
    name: String(name ?? ""),
  };
}

module.exports = { defaults, known, validate, valid, merge, excluded, reason };
