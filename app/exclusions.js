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
  // The Windows Security app's own window on recent builds. Which of the two
  // is in front is unconfirmed (docs/overnight/LAPTOP.md).
  "sechealthui.exe": "Windows Security",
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
// A program file name: no folders, no wildcards, ending in `.exe`. Letters
// and digits of any script may be used, so a person can add a program whose
// name isn't in English.
const program = /^[\p{L}\p{N}_][\p{L}\p{M}\p{N} ._()+-]*\.exe$/u;
// A reverse-DNS bundle id with at least two parts.
const bundle = /^[a-z0-9][a-z0-9_-]*(?:\.[a-z0-9_-]+)+$/;

// Characters that draw nothing: zero-width spaces and joiners, the word
// joiner, the byte-order mark and the soft hyphen.
const invisible = /[\u00ad\u180e\u200b-\u200f\u2060-\u2064\ufeff]/g;
// One spelling for a name: compatibility forms folded (full-width letters,
// ligatures), lower case, invisible characters taken out, and the trailing
// dots and spaces Windows ignores in a file name dropped.
function fold(value) {
  return value
    .normalize("NFKC")
    .toLowerCase()
    .replace(invisible, "")
    .trim()
    .replace(/[. ]+$/, "");
}

function entry(value) {
  if (typeof value !== "string") return null;
  const name = fold(value);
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
const basename = (id) => fold(id.split(/[\\/]/).at(-1));

// Whether the program `key` (folded, ending in .exe) is the listed program
// `name`, one of its helpers or its 8.3 short name:
// - the same name;
// - a name that starts with the listed one and goes on with -, _, . or a
//   digit (keepassxc-proxy.exe, keepass-2.57.exe, keepass2.exe);
// - a name that starts with a listed one of at least `prefix` (six)
//   characters, whatever follows (1PasswordHelper.exe, BitwardenDesktop.exe).
//   Six keeps short look-alikes apart: keepalive.exe is not keepass.exe, and
//   dash.exe is not dashlane.exe. The cost is that an unrelated program which
//   happens to start with a listed name (consentual.exe, keepassword.exe) is
//   excluded too, which only ever errs towards SkyFall not looking;
// - a short name such as KEEPAS~1.EXE whose part before the ~ is at least
//   six characters and starts the listed name (with its spaces and dots
//   taken out, as Windows does when it makes a short name).
const prefix = 6;
function sameProgram(key, name) {
  if (!key.endsWith(".exe") || !name.endsWith(".exe")) return false;
  const stem = key.slice(0, -4);
  const listed = name.slice(0, -4);
  if (!stem || !listed) return false;
  if (stem === listed) return true;
  if (stem.startsWith(listed) && /^[-_.0-9]/.test(stem.slice(listed.length)))
    return true;
  if (listed.length >= prefix && stem.startsWith(listed)) return true;
  const short = /^(.+)~\d+$/.exec(stem);
  return (
    !!short &&
    short[1].length >= 6 &&
    listed.replace(/[ .]/g, "").startsWith(short[1])
  );
}
// Whether the bundle id `key` is the listed `name` or one of its helpers or
// launchers: the listed id followed by "." or "-"
// (com.1password.1password.helper, com.1password.1password-launcher).
function sameBundle(key, name) {
  if (name.endsWith(".exe") || key.endsWith(".exe")) return false;
  return (
    key === name || key.startsWith(name + ".") || key.startsWith(name + "-")
  );
}

// Whether the app in front is on the list. An unknown app in front, or a
// system that can't say, is not excluded but is marked `unknown`, so the caller
// decides (see mustRefuse()). `name` is what to call the app in the message.
//
// Names are folded first (fold()), and helpers and short names match too.
// What this still can't catch: a program renamed or copied to an unrelated
// name, a hashed 8.3 short name (SEA1B2~1.EXE, which Windows makes when many
// long names share a start: nothing in it names the program), a look-alike name in another script that NFKC doesn't fold (a Cyrillic
// "е" in "keepass.exe"), a password manager that runs inside another app
// (a browser extension, a web vault in a browser tab), and on Windows 10 and
// 11 any Store app whose window is fronted by ApplicationFrameHost.exe, which
// can't be told apart by program name.
function excluded(front, list = defaults, platform = process.platform) {
  const id = typeof front?.id === "string" ? front.id : "";
  if (!id || (platform !== "win32" && platform !== "darwin"))
    return { excluded: false, unknown: true };
  const key = platform === "win32" ? basename(id) : fold(id);
  if (!key) return { excluded: false, unknown: true };
  const names = (Array.isArray(list) ? list : [])
    .filter((name) => typeof name === "string")
    .map(fold);
  const same = platform === "win32" ? sameProgram : sameBundle;
  // The longest listed name that matches, so keepassxc-proxy.exe is named
  // after KeePassXC, not KeePass.
  const match = names
    .filter((name) => same(key, name))
    .sort((a, b) => b.length - a.length)[0];
  if (!match) return { excluded: false };
  // A known name first: Windows would call UAC's prompt just “consent”.
  const shown =
    known[key] ||
    known[match] ||
    (typeof front.name === "string" && front.name.trim()) ||
    key.replace(/\.exe$/, "");
  return { excluded: true, name: shown };
}

// Whether the caller must refuse to capture or send input, given what
// excluded() said. An excluded app always refuses. An app that can't be
// named refuses when `strict` (capture on Windows and macOS, where the front
// app can normally be read, fails closed). Anything that isn't a result of
// excluded() can't be trusted, so it refuses too.
function mustRefuse(result, { strict = false } = {}) {
  if (!result || typeof result !== "object") return true;
  if (result.excluded === true) return true;
  return strict === true && result.unknown === true;
}

// The message for the bar. The template is English and is translated by the
// caller, which then puts the app's name in place of `{name}`.
function reason(name) {
  return {
    template: "SkyFall doesn’t look at or control {name}.",
    name: String(name ?? ""),
  };
}

module.exports = {
  defaults,
  known,
  validate,
  valid,
  merge,
  excluded,
  mustRefuse,
  reason,
};
