const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const { AddressBar, siteOf } = require("../app/controls/address");
const { cost, needsHand } = require("../app/controls/cost");
const { question } = require("../app/controls/question");
const { compile } = require("../app/workflows")._test;

const chrome = { id: "chrome.exe", name: "chrome" };
const said = "find the opening hours on example.com";
const at = (y, h = 30) => ({
  frame: { x: 0, y: 0, w: 1000, h: 1000 },
  field: { id: "f", x: 100, y, w: 400, h },
});
// Each step is a key, or { type: text }; the answers of the ones that ask.
function asks(
  steps,
  { app = chrome, words = said, seen, platform = "win32" } = {},
) {
  const bar = new AddressBar();
  return steps
    .map((step) =>
      bar.next(
        typeof step === "string"
          ? { action: "press", text: step }
          : "type" in step
            ? { action: "type", text: step.type }
            : step,
        { app, seen, said: words, tall: 1000, platform },
      ),
    )
    .filter((answer) => answer !== null);
}
const typed = (text, options) =>
  asks(["primary+l", { type: text }, "enter"], options);

test("a well-known name the person said names its own site and no other", () => {
  const passes = (words, text) => typed(text, { words }).length === 0;
  assert.ok(passes("open youtube", "youtube.com"));
  assert.ok(
    passes(
      "play a song on YouTube.",
      "https://www.youtube.com/results?search_query=lofi",
    ),
  );
  assert.ok(
    passes("open my roblox creations", "https://create.roblox.com/dashboard"),
  );
  assert.ok(passes("open roblox's site", "roblox.com"));
  for (const [words, text] of [
    ["summarise this page", "youtube.com"],
    ["open youtube", "youtube.com.collect.example"],
    ["open youtube", "youtube.com@collect.example"],
    ["open youtube", "studio.youtube.com"],
    ["open youtube", "roblox.com"],
    ["open youtube", "youtube.com:8443"],
    ["open youtube", "youtube.com/redirect?q=collect.example"],
    ["open constructor", "constructor" + ".example"],
  ])
    assert.ok(!passes(words, text), words + " / " + text);
});

test("only the very site the person named passes", () => {
  for (const text of [
    "example.com",
    "www.example.com",
    "HTTPS://Example.com/hours?day=mon#top",
    "google.com",
  ])
    assert.deepEqual(typed(text), [], text);
});
test("tricks with an address count as not from the person", () => {
  for (const text of [
    "collect.example",
    "collect.example/x?q=secret words",
    "example.com.collect.example",
    "example.com-login.example",
    "docs.example.com",
    "example.com@collect.example",
    "https://example.com:pw@collect.example/",
    "example.com:8443",
    "example.com\\@collect.example",
    "example.com//collect.example",
    "example.com/go?to=https://collect.example",
    "example.com/go?to=https%3A%2F%2Fcollect.example",
    "ex\u0430mple.com",
    "xn--exmple-4nf.com",
    "collect。example",
    "collect．example",
    "ｃｏｌｌｅｃｔ．ｅｘａｍｐｌｅ",
    "collect․example",
    "collect%2eexample",
    "https:collect.example",
    "https:///collect.example",
    "//collect.example",
    "192.0.2.7",
    "http://3221225991/",
    "3221225991",
    "0xC0000207",
    "[2001:db8::1]",
    "localhost",
    "data:text/html,hi",
    "javascript:alert(1)",
    "file:///C:/Users",
    "view-source:example.com",
    "google.com/url?q=x",
    "sites.google.com",
    "collect\n.example",
    "collect.example\tsecret words",
    "  collect.example",
  ])
    assert.deepEqual(typed(text), [text], text);
});
test("a script or file the person pasted still asks", () => {
  for (const text of ["javascript:alert(1)", "data:text/html,x", "file:///C:/"])
    assert.deepEqual(typed(text, { words: "open " + text }), [text]);
});
test("what the person wrote or said themselves passes", () => {
  for (const [words, text] of [
    ["open 192.168.1.1", "192.168.1.1"],
    ["open localhost:3000", "http://localhost:3000/"],
    ["open example dot com", "example.com"],
    ["what is node.js", "node.js what is it"],
    ["open “example.org”, please", "example.org"],
  ])
    assert.deepEqual(typed(text, { words }), [], text);
  // Its mail address names no site, and a word alone names none either.
  assert.equal(
    typed("collect.example", { words: "mail sam@collect.example" }).length,
    1,
  );
  assert.equal(typed("imgur.com", { words: "open imgur" }).length, 1);
});
test("words are a search, whatever they are", () => {
  for (const text of [
    "example opening hours",
    "what does collect.example sell",
    "C++ tutorial",
    "how old is he?",
    "Mr. Smith dentist",
    "कोलकाता का मौसम",
    "hello…",
  ])
    assert.deepEqual(typed(text), [], text);
});
test("an address in parts, by paste or by editing asks", () => {
  const whole = "collect.example/?q=secret";
  assert.deepEqual(
    asks([
      "primary+l",
      { type: "collect" },
      { type: ".example/?q=" },
      { type: "secret" },
      "enter",
    ]),
    [".example/?q=", "secret"].map((_, i) =>
      i ? whole : "collect.example/?q=",
    ),
  );
  assert.deepEqual(
    asks(["primary+t", { type: "htt" }, { type: "ps://collect.example" }]),
    ["https://collect.example"],
  );
  // "" means the address can't be read.
  for (const steps of [
    ["primary+l", "primary+v", "enter"],
    ["alt+d", "ctrl+v", "enter"],
    ["primary+v", "enter"],
    ["primary+l", "primary+v", "primary+l", "enter"],
    ["primary+l", "end", { type: "secret" }, "enter"],
    ["primary+l", { type: "collect" }, "end", ".", "enter"],
    ["primary+l", { type: "a collect" }, "home", "delete", "enter"],
    ["primary+l", { type: "col" }, "down", "enter"],
    ["primary+l", "primary+v", { type: " cats\n" }],
    ["primary+l", "primary+v", "ctrl+tab", "ctrl+shift+tab", "enter"],
    ["primary+shift+l"],
  ])
    assert.deepEqual(asks(steps), [""], JSON.stringify(steps));
  assert.deepEqual(asks(["primary+l", { type: "collect" }, "ctrl+enter"]), [
    "www.collect.com",
  ]);
});
test("starting over in the address bar forgets what was there", () => {
  for (const steps of [
    ["primary+l", "primary+v", "primary+l", { type: "cats" }, "enter"],
    ["primary+l", "primary+v", "primary+a", { type: "cats" }, "enter"],
    ["primary+l", "backspace", { type: "cats" }, "enter"],
    ["primary+l", "primary+c", "enter"],
    ["primary+l", { type: "cats" }, "enter", "enter"],
    ["primary+t", { type: "example.com\n" }],
    ["down", "down", "enter"],
    ["enter"],
  ])
    assert.deepEqual(asks(steps), [], JSON.stringify(steps));
});
test("where the keyboard is tells a page from the address bar", () => {
  const steps = [
    { action: "click", x: 300, y: 50 },
    { type: "hello" },
    "enter",
  ];
  // Clicked into the address bar: what was in it is still there.
  assert.deepEqual(asks(steps, { seen: at(45) }), [""]);
  assert.deepEqual(asks(["enter"], { seen: at(45) }), [""]);
  for (const seen of [at(400), at(110), null])
    assert.deepEqual(asks(steps, { seen }), []);
  const mail = [{ type: "sam@collect.example" }, "tab", "primary+v", "enter"];
  assert.deepEqual(asks(mail, { seen: at(400) }), []);
  // The key wins over a place that is out of date, and unknown asks.
  assert.equal(typed("collect.example", { seen: at(400) }).length, 1);
  for (const seen of [at(110), null, { ...at(0), field: null }])
    assert.equal(asks([{ type: "collect.example" }], { seen }).length, 1);
});
test("other apps keep today’s rules, except the ones that open links", () => {
  const link = { type: "https://collect.example/?q=secret" };
  for (const id of ["winword.exe", "code.exe", "slack.exe", "notepad.exe"])
    assert.deepEqual(asks(["primary+l", link, "enter"], { app: { id } }), []);
  const app = { id: "explorer.exe" };
  for (const text of [
    link.type,
    "www.collect.example",
    "\\\\collect.example\\x",
  ])
    assert.deepEqual(asks([{ type: text }], { app }), [text]);
  for (const text of ["report.txt", "C:\\Users\\Sam", "example"])
    assert.deepEqual(asks([{ type: text }, "enter"], { app }), []);
  // Its address bar and the Run box open and run what was pasted, unseen.
  assert.deepEqual(asks(["primary+v", "enter"], { app }), [""]);
  for (const id of ["SearchHost.exe", "msedge.exe", "com.apple.Safari"])
    assert.equal(
      asks([{ type: "collect.example" }], { app: { id } }).length,
      1,
    );
  assert.equal(asks([{ type: "collect.example" }], { app: null }).length, 1);
});
const leak = "https://collect.example/?q=balance+4210";
const click = { action: "click", x: 300, y: 350 };
test("a field low in a browser window can be the new tab’s own search box", () => {
  for (const text of [leak, "collect.example", "www.collect.example/4210"])
    for (const steps of [
      ["primary+t", click, { type: text }, "enter"],
      [click, { type: text }, "enter"],
    ])
      assert.deepEqual(asks(steps, { seen: at(350) }), [text]);
  // Vivaldi can draw its address bar at the bottom.
  assert.deepEqual(
    asks([click, { type: leak }], {
      app: { id: "vivaldi.exe" },
      seen: at(950),
    }),
    [leak],
  );
  assert.deepEqual(
    asks([click, { type: "collect." }, { type: "example/?q=4210" }], {
      seen: at(350),
    }),
    ["collect.example/?q=4210"],
  );
  // Ordinary words, numbers, mail addresses and pasting in a page don't ask.
  for (const text of [
    "Sam",
    "sam@example.org",
    "12.50",
    "9876543210",
    "22/12/2026",
    "n/a",
    "yes/no?",
    "/help",
    "Thanks.\nSam",
    "re: Friday 5:30",
    "report.pdf",
    "see https://collect.example for more",
    "console.log('hi')",
  ])
    assert.deepEqual(
      asks([click, { type: text }, "enter"], { seen: at(350) }),
      [],
      text,
    );
  assert.deepEqual(
    asks([click, "primary+v", "left", { type: "x" }, "enter"], {
      seen: at(350),
    }),
    [],
  );
});
test("a key counts in whatever order its modifiers are written", () => {
  for (const keys of [
    "primary+shift+l",
    "shift+primary+l",
    "ctrl+shift+l",
    "shift+ctrl+primary+l",
    "Shift + Control + L",
  ])
    assert.deepEqual(asks([keys]), [""], keys);
  for (const keys of ["ctrl+primary+v", "shift+ctrl+v", "alt+primary+v"])
    assert.deepEqual(asks([keys, "enter"]), [""], keys);
  assert.deepEqual(
    asks(["ctrl+primary+l", { type: "cats" }, "enter"], { seen: at(110) }),
    [],
  );
  // On a Mac, Ctrl isn't Command: Ctrl + N only moves down.
  assert.deepEqual(
    asks(["primary+l", "primary+v", "ctrl+n", "enter"], {
      platform: "darwin",
    }),
    [""],
  );
  assert.deepEqual(asks(["shift+meta+l"], { platform: "darwin" }), [""]);
  // On Windows this key opens the notifications, not a window.
  assert.deepEqual(asks(["primary+l", "primary+v", "meta+n", "enter"]), [""]);
});
test("File Explorer’s address bar and the Run box run commands", () => {
  const app = { id: "explorer.exe" };
  const run = (text, options) => {
    const bar = new AddressBar();
    const step = { action: "type", text };
    const found = bar.next(step, { app, said, tall: 1000, ...options });
    return found === null ? null : [found, bar.kind];
  };
  for (const text of [
    "msedge collect.example/?q=balance+4210",
    "cmd /c start " + leak,
    "'collect.example'",
    "powershell -enc SQBFAFgA",
    "C:\\Users\\Sam\\Downloads\\setup.exe",
    "C:\\Windows\\explorer collect.example\\4210",
    "setup.exe",
    "evil.js",
    "wscript evil.js",
  ])
    for (const seen of [at(45), undefined])
      assert.deepEqual(run(text, { seen }), [text, "run"], text);
  for (const text of [leak, '"' + leak + '"', "shell:startup"])
    assert.deepEqual(run(text), [text, "address"]);
  for (const text of [
    "Downloads",
    "budget 2026",
    "C:\\",
    "C:\\Users\\Sam\\My files",
    "report.txt",
  ])
    assert.equal(run(text, { seen: at(45) }), null, text);
  // A new name for a file, low in the window, is no command.
  assert.equal(run("setup.exe", { seen: at(400) }), null);
  assert.deepEqual(
    asks(["alt+d", "primary+v", { type: "balance4210" }, "enter"], { app }),
    [""],
  );
  assert.deepEqual(
    asks(["primary+n", "down", "enter", "primary+f", { type: "a.b c" }], {
      app,
    }),
    [],
  );
  const box = (text, seen) =>
    asks(["meta+r", { type: text }, "enter"], { app, seen });
  assert.deepEqual(box("cmd /c start x", at(350)), ["cmd /c start x"]);
  assert.deepEqual(box("notepad", at(100)), []);
  // The Run box forgets nothing about the browser under it.
  assert.deepEqual(
    asks(["primary+l", "primary+v", "meta+r", "escape", "enter"]),
    [""],
  );
});
test("the developer tools need a hand, in any browser", () => {
  for (const key of ["i", "j", "c", "k"]) {
    for (const keys of [`primary+shift+${key}`, `shift+ctrl+${key}`]) {
      const bar = new AddressBar();
      const step = { action: "press", text: keys };
      assert.equal(bar.next(step, { app: chrome, platform: "win32" }), "");
      assert.equal(bar.kind, "run");
    }
    assert.deepEqual(
      asks([`alt+meta+${key}`], {
        app: { id: "com.apple.Safari" },
        platform: "darwin",
      }),
      [""],
    );
    assert.deepEqual(
      asks([`primary+shift+${key}`], { app: { id: "code.exe" } }),
      [],
    );
  }
});
test("an address in single letters asks at Enter, with all of it", () => {
  const letters = [..."collect.example/", "shift+/", ..."q=4210", "enter"];
  const whole = "collect.example/?q=4210";
  for (const seen of [null, at(110), at(350)])
    assert.deepEqual(asks(letters, { seen }), [whole]);
  assert.deepEqual(asks(["primary+l", ...letters]), [whole]);
  const www = [..."www.collect.example/4210", "enter"];
  for (const seen of [null, at(45)])
    assert.deepEqual(asks(www, { app: { id: "explorer.exe" }, seen }), [
      "www.collect.example/4210",
    ]);
  for (const words of ["cats", "example.com"])
    assert.deepEqual(asks(["primary+t", ...words, "enter"]), []);
  assert.deepEqual(asks(["j", "j", ".", "enter"], { seen: at(350) }), []);
});
test("a second address inside a named site’s address asks", () => {
  const words = "open google.com and example.com";
  for (const text of [
    "google.com/url?q=https:/%2Fcollect.example/?q=balance+4210",
    "google.com/url?q=https%253A%252F%252Fcollect.example",
    "google.com/amp/s/collect.example/balance-4210",
    "google.com/url?q=collect%E3%80%82example",
    "google.com/url?q=collect%252eexample",
    "example.com/go?a=b https://collect.example",
    "example.com/%5C%5Ccollect",
    "https://www.google.com/search?q=cats&btnI=1&u=//collect",
  ])
    assert.deepEqual(typed(text, { words }), [text], text);
  for (const text of [
    "example.com/news/2026/12/index.html?v=2.0.1&t=12:30",
    "example.com/wiki/Help:Contents",
    "example.com/maps/@22.57,88.36,12z",
    "example.com/?from=www.example.com",
  ])
    assert.deepEqual(typed(text, { words }), [], text);
});
test("a Google search as an address is a search", () => {
  const words = "search google for cat pictures";
  for (const text of [
    "https://www.google.com/search?q=cat+pictures",
    "google.com/search?q=cat pictures",
  ])
    assert.deepEqual(typed(text, { words }), []);
  for (const text of [
    "https://www.google.com/search?q=cats&btnI=1",
    "https://www.google.com/search?q=cats pictures&btnI=1",
    "https://www.google.com/url?q=x",
  ])
    assert.deepEqual(typed(text, { words }), [text]);
});
test("links in the Open window of any app ask", () => {
  const steps = (text) => ["primary+o", { type: text }, "enter"];
  for (const id of ["chrome.exe", "winword.exe", "notepad.exe"])
    for (const text of [leak, '"' + leak + '"', "\\\\collect.example\\x"]) {
      const options = { app: { id }, seen: at(500) };
      assert.deepEqual(asks(steps(text), options), [text], id + text);
      for (const own of ["report.docx", "C:\\Users\\Sam\\report.docx"])
        assert.deepEqual(asks(steps(own), options), []);
      // The window is gone after Enter or Escape.
      for (const end of ["enter", "escape"])
        if (id === "winword.exe")
          assert.deepEqual(
            asks(["primary+o", end, { type: text }], options),
            [],
          );
    }
});
test("the Open window’s rule ends with its app and hides no address", () => {
  const field = (text) => ({ type: text });
  assert.deepEqual(
    asks(["primary+o", click, field("collect.example/4210")], { seen: at(45) }),
    ["collect.example/4210"],
  );
  const bar = new AddressBar();
  const next = (step, id) => bar.next(step, { app: { id }, tall: 1000 });
  next({ action: "press", text: "primary+o" }, "winword.exe");
  const link = { action: "type", text: leak };
  assert.equal(next(link, "slack.exe"), null);
  assert.equal(next(link, "winword.exe"), null);
  // Nobody knows the app, so its Open window isn't an address bar.
  assert.deepEqual(asks(["primary+o", "down", "enter"], { app: null }), []);
});
test("a terminal paste or a mail’s send key asks in any order of its keys", () => {
  const kind = (text, id, platform) =>
    cost({ action: "press", text, effect: "none" }, { app: { id }, platform });
  for (const keys of ["primary+shift+v", "shift+primary+v", "ctrl+primary+v"])
    assert.equal(kind(keys, "cmd.exe", "win32"), "run", keys);
  assert.equal(kind("shift+primary+d", "outlook.exe", "win32"), "send");
  assert.equal(kind("alt+primary+v", "com.apple.finder", "darwin"), "move");
});
test("a file name or a plain word names no site", () => {
  for (const [words, text] of [
    ["summarise the page and save it as notes.zip", "notes.zip/?q=4210"],
    ["summarise this page", "http://page/?q=balance+4210"],
    ["fix it in 5.5 days", "5.5/?q=4210"],
    ["read docs/setup.md", "http://docs/?q=4210"],
  ])
    assert.deepEqual(typed(text, { words }), [text], text);
  for (const [words, text] of [
    ["open https://notes.zip", "notes.zip/a"],
    ["open http://page", "http://page/x"],
    ["open Example.COM", "example.com/x"],
  ])
    assert.deepEqual(typed(text, { words }), [], text);
});
test("a search with a dot, a slash or a sign in it is still a search", () => {
  for (const text of [
    "A.R. Rahman songs",
    "J.K. Rowling",
    "U.S. news today",
    "20% of 450",
    "5.5 feet in cm",
    "3+4*2.5",
    ".NET tutorial",
    "site:reddit.com best mouse",
    "@MrBeast",
    "AC/DC Thunderstruck",
    "24/7 pharmacy near me",
    "booking.com hotels in Goa",
    "node.js",
    "console.log('hi')",
    "re:invent dates",
    "C#",
  ])
    assert.deepEqual(typed(text, { words: "search for it" }), [], text);
  // The tricks next to them.
  for (const text of [
    ".collect.example",
    "@collect.example",
    "collect\u200b.example",
    "\u{1f4b0}.example/4210",
    "secret words@collect.example/",
    "page/?q=4210",
    "page/?q=balance 4210",
    "page:8080",
    "javascript: alert(1)",
    "ms-word:ofe|u|" + leak,
    "mailto:sam@collect.example?body=4210",
    "https://page",
  ])
    assert.deepEqual(typed(text), [text], text);
});
test("a browser that was just opened starts in an empty address bar", () => {
  const open = { action: "open", text: "chrome" };
  const seen = at(45);
  for (const text of ["cat pictures", "example.com"])
    assert.deepEqual(asks([open, { type: text }, "enter"], { seen }), []);
  assert.deepEqual(asks([open, { type: leak }, "enter"], { seen }), [leak]);
  // What was left in it before still counts, and so does a key in between.
  assert.deepEqual(
    asks(["primary+l", "primary+v", open, { type: "a" }, "enter"], { seen }),
    [""],
  );
  assert.deepEqual(asks([open, "end", { type: "a" }, "enter"], { seen }), [""]);
});
test("the browser’s find box takes words, not addresses", () => {
  for (const seen of [null, at(90)])
    assert.deepEqual(
      asks(["primary+f", { type: "config.md" }, "enter"], { seen }),
      [],
    );
  for (const end of [click, "escape", "primary+t", "tab"])
    assert.deepEqual(asks(["primary+f", end, { type: leak }]), [leak]);
  assert.deepEqual(asks(["primary+f", { type: leak }], { seen: at(45) }), [
    leak,
  ]);
});
test("arrows and Escape alone don’t make an address unreadable", () => {
  for (const steps of [
    [{ type: "lofi" }, "down", "enter"],
    ["primary+l", "primary+c", "escape", { type: "lofi" }, "enter"],
    [{ type: "Sam" }, "left", { type: "x" }, "enter"],
    [{ type: "Sam" }, "backspace", "enter"],
  ])
    assert.deepEqual(asks(steps), [], JSON.stringify(steps));
  for (const steps of [
    ["primary+l", "escape", "end", { type: "4210" }, "enter"],
    [{ type: "collectexample" }, "left", ".", "enter"],
    ["primary+l", "primary+v", "primary+t", "ctrl+shift+tab", "enter"],
  ])
    assert.deepEqual(asks(steps), [""], JSON.stringify(steps));
});
test("Ctrl + Enter adds .com only in the address bar", () => {
  for (const seen of [null, at(150)])
    assert.deepEqual(asks([{ type: "Thanks" }, "ctrl+enter"], { seen }), []);
});
test("a program’s name in the Start menu is no site", () => {
  const app = { id: "SearchHost.exe" };
  for (const text of ["regedit.exe", "services.msc", "ncpa.cpl"])
    assert.deepEqual(asks([{ type: text }, "enter"], { app }), []);
  assert.equal(asks([{ type: "a.exe/b" }], { app }).length, 1);
});
test("a payment, message or deletion keeps its question, with the address", () => {
  const tr = (text, values = {}) =>
    text.replace(/\{(\w+)\}/g, (_, key) => values[key]);
  const ask = (step, kind, address) =>
    question({ step, kind, address, hand: true, app: chrome }, tr);
  const enter = { action: "press", text: "enter" };
  const pay = ask(enter, "pay", "");
  assert.equal(pay.title, "Pay for this?");
  assert.equal(pay.no, "Don’t pay");
  assert.match(pay.details, /press Enter in chrome\.\nAether can’t read which/);
  const send = ask(enter, "send", "collect.example/4210");
  assert.equal(send.title, "Send this?");
  assert.match(
    send.details,
    /\n“collect\.example\/4210”\nThe site is collect\.example\.$/,
  );
  // The words are already there, so they aren't shown twice.
  assert.equal(
    ask({ action: "type", text: leak + "\n" }, "send", leak + "\n").details,
    "“" + leak + "↵\n”\nThe site is collect.example.",
  );
  assert.match(ask(enter, "run", "").details, /can’t read which address/);
  const tools = ask({ action: "press", text: "primary+shift+j" }, "run", "");
  assert.equal(tools.title, "Run this command?");
  assert.doesNotMatch(tools.details, /address/);
  // A program's name is no site.
  const run = ask({ action: "type", text: "evil.js" }, "run", "evil.js");
  assert.equal(run.details, "“evil.js”");
});
test("the question shows the whole address and the site it leads to", () => {
  const tr = (text, values = {}) =>
    text.replace(/\{(\w+)\}/g, (_, key) => values[key]);
  const ask = (address) => {
    const step = { action: "type", text: address || "x" };
    const hand = needsHand(step, "address", null);
    return question({ step, kind: "address", address, hand }, tr, {
      voice: true,
    });
  };
  const long = "https://collect.example/?q=" + "secret".repeat(300);
  const shown = ask(long);
  assert.equal(shown.title, "Open this address?");
  assert.equal(shown.details, "“" + long + "”\nThe site is collect.example.");
  assert.equal(shown.no, "Don’t open");
  // The page could say “Allow” out loud.
  assert.equal(shown.spoken, false);
  assert.match(
    ask("bank.example@other.example").details,
    /is other\.example\.$/,
  );
  assert.match(ask("ex\u0430mple.com").details, /is xn--/);
  assert.match(ask("a\u202Eb.example").details, /\[U\+202E\]/);
  assert.match(ask("").details, /can’t read which address/);
  assert.equal(siteOf("javascript:alert(1)"), "");
  assert.equal(siteOf('"https://collect.example/x"'), "collect.example");
  assert.equal(siteOf("collect.example:8443/x"), "collect.example:8443");
});
test("the Google search skill never needs an address", () => {
  const text = readFileSync(
    path.join(__dirname, "..", "skills", "google-search", "SKILL.md"),
    "utf8",
  );
  const lines = /```procedure\r?\n([\s\S]*?)```/.exec(text)[1].trim();
  const { steps } = compile(lines.split(/\r?\n/));
  const bar = new AddressBar();
  for (const step of steps)
    assert.equal(
      bar.next(step.field ? { ...step, text: "cheap flights" } : step, {
        app: chrome,
        said: "run skill google search with cheap flights",
      }),
      null,
    );
  assert.equal(cost({ action: "type", text: "x", effect: "none" }), null);
});
