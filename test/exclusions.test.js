const test = require("node:test");
const assert = require("node:assert/strict");
const {
  defaults,
  validate,
  valid,
  merge,
  excluded,
  mustRefuse,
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
    "sechealthui.exe",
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
  // A helper's bundle id under a listed one is the same app (third review,
  // item 4b; this used to assert the opposite).
  assert.equal(mac("com.bitwarden.desktop.helper").excluded, true);
  assert.equal(mac("com.1password.1password.helper").excluded, true);
  // Fourth review: a "-" after a listed id is a helper too (this used to
  // assert the launcher was not excluded).
  assert.deepEqual(mac("com.1Password.1Password-launcher"), {
    excluded: true,
    name: "1Password",
  });
  assert.equal(mac("com.bitwarden.desktopx").excluded, false);
});

// Third review, item 4b: spellings that used to slip past the list.
test("Windows names are folded before they are compared", () => {
  const win = (id) => excluded({ id }, defaults, "win32").excluded;
  for (const id of [
    "keepass.exe.",
    "keepass.exe. . ",
    "KeePass.exe  ",
    "kee\u200bpass.exe",
    "\ufeffkeepass.exe",
    "keep\u2060ass.exe",
    "ｋｅｅｐａｓｓ.exe",
    "KEEPASS.ＥＸＥ",
    "C:\\Tools\\Bit\u200dwarden.exe",
  ])
    assert.equal(win(id), true, JSON.stringify(id));
});

test("8.3 short names of a listed program are excluded", () => {
  const win = (id) => excluded({ id }, defaults, "win32").excluded;
  for (const id of [
    "KEEPAS~1.EXE",
    "keepas~2.exe",
    "C:\\PROGRA~1\\KeePass\\KEEPAS~1.EXE",
    "1PASSW~1.EXE",
    "BITWAR~1.EXE",
    "SECURI~1.EXE",
  ])
    assert.equal(win(id), true, id);
  // Fewer than six characters before the tilde says too little.
  assert.equal(win("KEEP~1.EXE"), false);
  assert.equal(win("NOTEPA~1.EXE"), false);
  assert.equal(win("KEEPAS~X.EXE"), false);
});

test("helper programs named after a listed one are excluded", () => {
  const win = (id) => excluded({ id }, defaults, "win32").excluded;
  for (const id of [
    "keepassxc-proxy.exe",
    "keepass-2.57.exe",
    "KeePass_portable.exe",
    "keepass.portable.exe",
    "keepass2.exe",
    "1password-brokerhost.exe",
    "Bitwarden-Helper.exe",
  ])
    assert.equal(win(id), true, id);
  // Fourth review: a listed name of six or more characters matches any
  // program that starts with it, so these are excluded now (this used to
  // assert they were not). See the prefix test below.
  for (const id of ["keepassword.exe", "bitwardenish.exe", "consentual.exe"])
    assert.equal(win(id), true, id);
  // The listed program's name is still shown for a helper.
  assert.equal(
    excluded({ id: "keepassxc-proxy.exe" }, defaults, "win32").name,
    "KeePassXC",
  );
});

test("mustRefuse fails closed on unknown only when strict", () => {
  const unknown = excluded(null, defaults, "win32");
  const shut = excluded({ id: "keepass.exe" }, defaults, "win32");
  const open = excluded({ id: "notepad.exe" }, defaults, "win32");
  assert.equal(mustRefuse(shut), true);
  assert.equal(mustRefuse(shut, { strict: false }), true);
  assert.equal(mustRefuse(open), false);
  assert.equal(mustRefuse(open, { strict: true }), false);
  assert.equal(mustRefuse(unknown), false);
  assert.equal(mustRefuse(unknown, { strict: true }), true);
  // A result that isn't one can't be trusted.
  for (const bad of [null, undefined, "no", 5])
    assert.equal(mustRefuse(bad), true);
});

test("a person can add a program with letters outside ASCII", () => {
  assert.deepEqual(validate(["Contraseñas.exe", "Пароли.exe", "密码.exe"]), [
    "contraseñas.exe",
    "пароли.exe",
    "密码.exe",
  ]);
  const list = merge(defaults, ["Пароли.exe"]);
  assert.equal(excluded({ id: "ПАРОЛИ.EXE" }, list, "win32").excluded, true);
  for (const bad of [
    ["Пароли\\x.exe"],
    ["Пар*ли.exe"],
    ["Пар?ли.exe"],
    ["dir/Пароли.exe"],
    ["..\\Пароли.exe"],
  ])
    assert.throws(() => validate(bad), /couldn’t be changed/, bad[0]);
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

// Fourth independent review: helpers without a separator, and launchers.
test("a program that starts with a listed name of six or more characters is excluded", () => {
  const win = (id) => excluded({ id }, defaults, "win32");
  for (const [id, name] of [
    ["1PasswordHelper.exe", "1Password"],
    ["BitwardenDesktop.exe", "Bitwarden"],
    ["C:\\Apps\\KeePassXCBrowser.exe", "KeePassXC"],
    ["dashlaneplugin.exe", "Dashlane"],
    ["LastPassBroker.exe", "LastPass"],
  ]) {
    assert.equal(win(id).excluded, true, id);
    assert.equal(win(id).name, name, id);
  }
  // Look-alikes that only share a shorter start stay allowed.
  for (const id of [
    "keepalive.exe",
    "keepa.exe",
    "dash.exe",
    "dashboard.exe",
    "lastpas.exe",
    "notepad.exe",
    "my1password.exe",
  ])
    assert.equal(win(id).excluded, false, id);
});

test("the prefix rule needs a listed name of at least six characters", () => {
  const win = (id, list) => excluded({ id }, list, "win32").excluded;
  // "vault" is five characters: only the separator rule applies.
  assert.equal(win("vaulthelper.exe", ["vault.exe"]), false);
  assert.equal(win("vault-helper.exe", ["vault.exe"]), true);
  assert.equal(win("vault2.exe", ["vault.exe"]), true);
  // "vaults" is six: anything after it matches.
  assert.equal(win("vaultshelper.exe", ["vaults.exe"]), true);
  assert.equal(win("vault.exe", ["vaults.exe"]), false);
});

test("macOS matches a listed bundle id followed by - or .", () => {
  const mac = (id) => excluded({ id }, defaults, "darwin").excluded;
  for (const id of [
    "com.1password.1password-launcher",
    "com.1password.1password.helper",
    "com.bitwarden.desktop-helper",
    "org.keepassxc.keepassxc-proxy",
  ])
    assert.equal(mac(id), true, id);
  for (const id of [
    "com.bitwarden.desktopx",
    "com.bitwarden",
    "com.1password",
    "com.apple.passwordsx",
  ])
    assert.equal(mac(id), false, id);
});

test("hashed 8.3 short names can't be matched by name", () => {
  // Windows makes names like SEA1B2~1.EXE when many share a start; nothing
  // in them names the program, so they are not excluded (documented).
  assert.equal(
    excluded({ id: "SEA1B2~1.EXE" }, defaults, "win32").excluded,
    false,
  );
});
