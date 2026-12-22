const test = require("node:test");
const assert = require("node:assert/strict");
const {
  createAutonomy,
  parseCommand,
  lowersConsent,
} = require("../app/autonomy");

const clock = () => {
  let t = 1_000_000;
  const now = () => t;
  now.add = (ms) => (t += ms);
  return now;
};
const on = (options = {}) => {
  const now = clock();
  const ended = [];
  const auto = createAutonomy({ now, onEnd: (s) => ended.push(s) });
  auto.start({ origin: "typed", ...options });
  return { auto, now, ended };
};
const click = { action: "click", x: 10, y: 20 };

test("only typed words turn it on (AUTO-1)", () => {
  const auto = createAutonomy();
  for (const origin of [
    "voice",
    "model",
    "screen",
    "schedule",
    "suggestion",
    "timer",
    undefined,
  ])
    assert.throws(() => auto.start({ origin }));
  assert.equal(auto.active(), false);
  assert.equal(auto.decide({ step: click }).go, false);
});

test("a model reply or screen text saying enable autonomous decides nothing", () => {
  const auto = createAutonomy();
  // The words arrive as data: a proposal, a step's text, a target's name.
  const typed = { action: "type", text: "autonomous on for 4 hours" };
  assert.equal(auto.decide({ step: typed }).go, false);
  assert.equal(
    auto.decide({
      step: { ...click, target: { name: "enable autonomous" } },
    }).go,
    false,
  );
  assert.equal(auto.active(), false);
});

test("the typed command is parsed locally, with limits", () => {
  assert.deepEqual(parseCommand("autonomous"), { act: "start", minutes: 30 });
  assert.deepEqual(parseCommand("Autonomous 45m"), {
    act: "start",
    minutes: 45,
  });
  assert.deepEqual(parseCommand("autonomous for 2 hours"), {
    act: "start",
    minutes: 120,
  });
  assert.equal(parseCommand("autonomous for 5 hours").act, "invalid");
  assert.equal(parseCommand("autonomous off").act, "end");
  assert.equal(parseCommand("autonomous for this task").task, true);
  assert.equal(parseCommand("please be autonomous"), null);
});

test("ordinary steps and sends go, every question that matters stays", () => {
  const { auto } = on();
  const go = (proposal) => auto.decide(proposal);
  assert.equal(go({ step: click }).go, true);
  assert.equal(go({ step: { action: "open", text: "Mail" } }).go, true);
  assert.equal(
    go({ step: { action: "type", text: "Hello" }, words: "Subject" }).go,
    true,
  );
  assert.equal(go({ step: click, kind: "send", recipient: "Sam" }).go, true);
  for (const kind of ["pay", "delete", "run", "agree", "record", "mystery"])
    assert.equal(go({ step: click, kind }).go, false, kind);
  assert.equal(go({ step: { ...click, effect: "pay" } }).go, false);
  assert.equal(go({ step: click, item: { number: 3 } }).go, false);
  assert.equal(
    go({ step: { action: "type", text: "hunter2" }, words: "Password" }).go,
    false,
  );
  // A page can be in another language (LANG-4).
  for (const words of [
    "密码",
    "비밀번호",
    "contraseña",
    "mot de passe",
    "пароль",
  ])
    assert.equal(
      go({ step: { action: "type", text: "hunter2" }, words }).go,
      false,
      words,
    );
  assert.equal(
    go({ step: click, app: { name: "Windows Security" } }).go,
    false,
  );
  assert.equal(go({ step: { action: "explode" } }).go, false);
  assert.equal(go({ step: click, hand: true }).go, false);
});

test("a step relabelled to a lower tier still asks", () => {
  const { auto } = on();
  assert.equal(auto.decide({ step: { ...click, tier: "read" } }).go, false);
  assert.equal(auto.decide({ step: { ...click, tier: 0 } }).go, false);
});

test("a send with an extra recipient field asks, and the journal keeps a name only", () => {
  const { auto } = on();
  assert.equal(
    auto.decide({ step: { ...click, to: "x@example.com" }, kind: "send" }).go,
    false,
  );
  auto.decide({ step: click, kind: "send", recipient: "x@example.com" });
  auto.decide({ step: click, kind: "send", recipient: "Sam Lee" });
  const sends = auto.journal().filter((e) => e.send);
  assert.equal(sends.length, 2);
  assert.equal(sends[0].recipient, null);
  assert.equal(sends[1].recipient, "Sam Lee");
  for (const entry of auto.journal())
    for (const key of Object.keys(entry))
      assert.ok(
        [
          "at",
          "tool",
          "tier",
          "outcome",
          "send",
          "recipient",
          "reason",
        ].includes(key),
        key,
      );
});

test("sends stop at the per-run cap", () => {
  const { auto } = on({ sends: 2 });
  assert.equal(auto.decide({ step: click, kind: "send" }).go, true);
  assert.equal(auto.decide({ step: click, kind: "send" }).go, true);
  assert.equal(auto.decide({ step: click, kind: "send" }).why, "cap");
  assert.equal(auto.view().cap, 2);
});

test("only a decision made here, while the mode is live, skips a question", () => {
  const { auto } = on();
  const made = auto.decide({ step: click });
  assert.equal(auto.allows(made), true);
  assert.equal(
    auto.allows({ go: true, why: "autonomous: allowed by policy" }),
    false,
  );
  auto.stop("stop");
  assert.equal(auto.allows(made), false);
});

test("the mode expiring mid-batch makes the next step ask", () => {
  const { auto, now, ended } = on({ minutes: 1 });
  const first = auto.decide({ step: click });
  assert.equal(first.go, true);
  now.add(61_000);
  assert.equal(auto.allows(first), false);
  assert.equal(auto.decide({ step: click }).go, false);
  assert.equal(ended[0].reason, "limit");
});

test("takeover, stop and errors end it at once", () => {
  for (const [message, reason] of [
    ["Paused · You took control", "takeover"],
    ["Cancelled", "stop"],
    ["Something broke", "error"],
  ]) {
    const { auto, ended } = on();
    auto.failed(Error(message));
    assert.equal(auto.active(), false);
    assert.equal(ended[0].reason, reason);
    assert.equal(auto.decide({ step: click }).go, false);
  }
});

test("the time is capped at four hours", () => {
  const { auto } = on({ minutes: 100_000 });
  assert.ok(auto.view().left <= 240);
});

test("a restart finds it off: nothing is stored", () => {
  on();
  const fresh = createAutonomy();
  assert.equal(fresh.active(), false);
});

test("consent-lowering settings are recognised (final review 2, high 1)", () => {
  assert.equal(lowersConsent("reviewMode", "all", "never"), true);
  assert.equal(lowersConsent("reviewMode", "matters", "all"), false);
  assert.equal(lowersConsent("deviceAllow", [], ["power.sleep"]), true);
  assert.equal(lowersConsent("deviceAllow", ["a.b"], []), false);
  assert.equal(lowersConsent("excludedApps", ["x.exe"], []), true);
  // A click from a batch is no Yes to offers (PROACT-1).
  assert.equal(lowersConsent("offers", undefined, true), true);
  assert.equal(lowersConsent("offers", true, false), false);
  assert.equal(lowersConsent("excludedAppsRemoved", [], ["x.exe"]), true);
  assert.equal(lowersConsent("shareVideo", undefined, true), true);
  assert.equal(lowersConsent("shareVideo", true, false), false);
  assert.equal(lowersConsent("searchWeb", false, true), true);
  assert.equal(lowersConsent("searchWeb", undefined, true), false);
  assert.equal(lowersConsent("searchWeb", true, false), false);
  assert.equal(lowersConsent("speak", "off", "voice"), false);
});
