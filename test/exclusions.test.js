const test = require("node:test");
const assert = require("node:assert/strict");
const {
  defaults,
  validate,
  valid,
  merge,
  excluded,
  reason,
} = require("../app/exclusions");

test("the defaults cover password managers and Windows Security", () => {
  for (const name of [
    "1password.exe",
    "keepass.exe",
    "keepassxc.exe",
    "bitwarden.exe",
    "lastpass.exe",
    "dashlane.exe",
    "securityhealthui.exe",
    "credentialuibroker.exe",
    "consent.exe",
    "com.1password.1password",
    "com.agilebits.onepassword7",
    "com.bitwarden.desktop",
    "org.keepassxc.keepassxc",
    "com.apple.keychainaccess",
    "com.apple.passwords",
  ])
    assert.ok(defaults.includes(name), name);
  assert.ok(Object.isFrozen(defaults));
  assert.deepEqual(validate(defaults), [...defaults]);
});

test("Windows matches the program name, in any case, without its folder", () => {
  const win = (id, name) => excluded({ id, name }, defaults, "win32");
  assert.deepEqual(win("KeePassXC.exe", "KeePassXC"), {
    excluded: true,
    name: "KeePassXC",
  });
  assert.equal(win("1PASSWORD.EXE").excluded, true);
  assert.equal(
    win("C:\\Program Files\\Bitwarden\\Bitwarden.exe").excluded,
    true,
  );
  assert.equal(win("C:/Tools/keepass.exe").excluded, true);
  assert.deepEqual(win("consent.exe", "consent"), {
    excluded: true,
    name: "User Account Control",
  });
  assert.deepEqual(win("notepad.exe", "notepad"), { excluded: false });
  // A bundle id means nothing on Windows.
  assert.equal(win("com.bitwarden.desktop").excluded, false);
  // Only the whole name counts.
  assert.equal(win("notkeepass.exe").excluded, false);
  assert.equal(win("keepass.exe.bak").excluded, false);
});

test("macOS matches the bundle id, in any case", () => {
  const mac = (id, name) => excluded({ id, name }, defaults, "darwin");
  assert.deepEqual(mac("com.apple.Passwords", "Passwords"), {
    excluded: true,
    name: "Passwords",
  });
  assert.equal(mac("COM.BITWARDEN.DESKTOP").excluded, true);
  assert.equal(mac("com.apple.keychainaccess").excluded, true);
  assert.deepEqual(mac("com.apple.Safari", "Safari"), { excluded: false });
  // A program name means nothing on a Mac.
  assert.equal(mac("keepass.exe").excluded, false);
  assert.equal(mac("com.bitwarden.desktop.helper").excluded, false);
});

test("an app in front that can't be named is flagged unknown, not excluded", () => {
  for (const front of [null, undefined, {}, { id: "" }, { id: 5 }])
    for (const platform of ["win32", "darwin"])
      assert.deepEqual(excluded(front, defaults, platform), {
        excluded: false,
        unknown: true,
      });
  // Linux can't say which app is in front.
  assert.deepEqual(excluded({ id: "keepassxc" }, defaults, "linux"), {
    excluded: false,
    unknown: true,
  });
});

test("the person's own list is used", () => {
  const list = merge(defaults, ["MyVault.exe"], ["keepass.exe"]);
  assert.equal(excluded({ id: "myvault.exe" }, list, "win32").excluded, true);
  assert.equal(excluded({ id: "myvault.exe" }, list, "win32").name, "myvault");
  assert.equal(excluded({ id: "keepass.exe" }, list, "win32").excluded, false);
  assert.equal(excluded({ id: "keepass.exe" }, null, "win32").excluded, false);
});

test("validation normalises and removes repeats", () => {
  assert.deepEqual(
    validate(["  KeePass.EXE ", "keepass.exe", "Com.Example.App"]),
    ["keepass.exe", "com.example.app"],
  );
  assert.deepEqual(validate([]), []);
  assert.deepEqual(validate(["My App (x64).exe"]), ["my app (x64).exe"]);
});

test("validation refuses junk", () => {
  for (const list of [
    null,
    "keepass.exe",
    {},
    [1],
    [null],
    [""],
    ["   "],
    ["C:\\Program Files\\KeePass\\keepass.exe"],
    ["/Applications/1Password.app"],
    ["../keepass.exe"],
    ["*.exe"],
    ["com.*"],
    ["keep?ass.exe"],
    ["keepass"],
    [".exe"],
    ["com."],
    ["com..example"],
    ["a".repeat(130) + ".exe"],
    Array.from({ length: 201 }, (_, i) => `app${i}.exe`),
  ]) {
    assert.throws(() => validate(list), /couldn’t be changed/);
    assert.equal(valid(list), false);
  }
  assert.equal(valid(["keepass.exe"]), true);
  assert.equal(valid(Array.from({ length: 200 }, (_, i) => `a${i}.exe`)), true);
});

test("merge keeps the defaults unless the person removed one", () => {
  assert.deepEqual(merge(), [...defaults]);
  const list = merge(defaults, ["Vault.exe", "keepass.exe"], ["CONSENT.exe"]);
  assert.ok(!list.includes("consent.exe"));
  assert.ok(list.includes("vault.exe"));
  assert.equal(list.filter((name) => name === "keepass.exe").length, 1);
  assert.throws(() => merge(defaults, ["*"]));
  assert.throws(() => merge(defaults, [], ["/bin/sh"]));
});

test("the bar message keeps the template and the name apart", () => {
  assert.deepEqual(reason("1Password"), {
    template: "SkyFall doesn’t look at or control {name}.",
    name: "1Password",
  });
  assert.equal(reason(undefined).name, "");
});
