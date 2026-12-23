// The key check of the chat (CHAT-8). Every key here is made up.
const test = require("node:test");
const assert = require("node:assert/strict");
const { takeOut, removed } = require("../app/chat-secrets");

const fill = (length, from = "aB3dE5fG7h") =>
  from.repeat(Math.ceil(length / from.length)).slice(0, length);
const keys = [
  "_|WARNING:-DO-NOT-SHARE-THIS.--Sharing-this-will-allow-someone-to-log-in-as-you-and-to-steal-your-ROBUX-and-items.|_" +
    fill(60, "0A1B2C3D4E"),
  "sk-ant-api03-" + fill(40),
  "sk-proj-" + fill(40),
  "sk_live_" + fill(24),
  "ghp_" + fill(36),
  "github_pat_" + fill(40),
  "glpat-" + fill(20),
  "AIza" + fill(35),
  "AKIA" + fill(16, "A1B2C3D4"),
  "xoxb-1234567890-" + fill(12),
  "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0." + fill(20),
  "M" + fill(23) + "." + fill(6) + "." + fill(30),
  "sb_secret_" + fill(16),
  "123456789:AA" + fill(33),
  "https://discord.com/api/webhooks/123456789012345678/" + fill(60),
  "-----BEGIN PRIVATE KEY-----\n" + fill(64) + "\n-----END PRIVATE KEY-----",
  fill(48),
];

test("each made-up key is found and nothing of it stays", () => {
  for (const key of keys)
    for (const text of [key, `Why does this fail?\nlocal x = "${key}"\nend`]) {
      const { text: left, found } = takeOut(text);
      assert.ok(found && key.includes(found), "missed " + key.slice(0, 24));
      assert.ok(left.includes(removed));
      assert.ok(!left.includes(key.slice(-12)), "left some of " + key);
    }
});

test("a named value goes, and its name stays", () => {
  for (const [text, value, left] of [
    ['local API_KEY = "zx81spectrum"', "zx81spectrum", "local API_KEY = "],
    ['{ "password": "hunter2!" }', "hunter2!", '"password": '],
    ["DB_PASSWORD=correct4horse", "correct4horse", "DB_PASSWORD="],
    ["DB_PASSWORD=hunter22;", "hunter22", "DB_PASSWORD="],
    ["password: hunter2", "hunter2", "password: "],
    ["secret: hunter22, x", "hunter22", "secret: "],
    ["[db]\nuser = sam\npassword = hunter22\n", "hunter22", "password = "],
    ["  DB_PASSWORD  =  hunter22;", "hunter22", "DB_PASSWORD  =  "],
    ["Authorization: Bearer abc123def456ghi", "abc123def456ghi", "Bearer "],
    ["postgres://sam:s3cret@db.example/x", "s3cret", "postgres://sam:"],
  ]) {
    const out = takeOut(text);
    assert.equal(out.found, value);
    assert.ok(
      out.text.includes(left + removed) || out.text.includes(`"${removed}"`),
    );
  }
});

test("two keys both go", () => {
  const { text } = takeOut(`${keys[1]} and ${keys[4]}`);
  assert.equal(text, `${removed} and ${removed}`);
});

test("ordinary scripts and sentences raise no alarm", () => {
  for (const text of [
    'local prompt = door:FindFirstChildOfClass("ProximityPrompt")',
    "local token = HttpService:GenerateGUID(false)",
    "local token = PlayerJoinedV2",
    "self.token = token2 or nextToken3()",
    "if password == Door12345 then open() end",
    'local password = "opensesame"',
    "if key == Enum.KeyCode.E then openDoor() end",
    'sound.SoundId = "rbxassetid://9125402735"',
    "local secretDoor = workspace.Level2.SecretDoor",
    "type Item = { token: string, price: number }",
    'game:GetService("Players"):GetPlayerFromCharacter(character)',
    "local MAX_PLAYERS_PER_SERVER_REGION_AND_LEVEL = 24",
    "https://create.roblox.com/docs/reference/engine/classes/ProximityPrompt2024",
    "6f9619ff-8b86-d011-b42d-00cf4fc964ff",
    "Rank 12 players: my password for the door is a secret between us",
    "sk-ip this level",
  ])
    assert.equal(takeOut(text).found, "", text);
});

test("a very long text without spaces is quick to look through", () => {
  const began = performance.now();
  for (const unit of ["a", "aB3", "a-", "://a:", "password=", "password = "])
    takeOut(unit.repeat(Math.ceil(40000 / unit.length)));
  assert.ok(performance.now() - began < 3000);
});

test("a long blank stretch holds up nothing", () => {
  for (const blank of [" ", "\n", "\t", "\u00a0"]) {
    const text = "bearer" + blank.repeat(40000) + "x";
    const began = performance.now();
    assert.equal(takeOut(text).text, text);
    assert.ok(performance.now() - began < 200, JSON.stringify(blank));
  }
});
