// Keys and passwords in chat text (D62, CHAT-8). They are looked for before
// anything goes to Claude, and every match is taken out of what is kept.
// Pure: shapes only, on this PC. An ordinary password in a sentence has no
// shape, so it gets through, and the question says so.
const removed = "[key taken out]";

// A value with both, so `password = "opendoor"` in a game script is left alone.
const mixed = (value) => /\d/.test(value) && /[a-z]/i.test(value);
const named =
  "(?:pass(?:word|wd|phrase|code)|pwd|secret|(?:api|access|private|auth)[_-]?key|(?:api|access|auth|bot|refresh)?[_-]?token)";
const shapes = [
  // Roblox's sign-in cookie.
  [/_\|WARNING:-DO-NOT-SHARE-THIS[^\s"'`]*/g],
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*-----|$)/g],
  // Services whose keys say whose they are.
  [/\b(?:sk|rk|pk)[-_](?:[a-z]+[-_])*[A-Za-z0-9_-]{16,}/g, mixed],
  [
    /\b(?:gh[opsur]_|github_pat_|glpat-|npm_|hf_|dop_v1_|sb_secret_)[A-Za-z0-9_-]{16,}/g,
  ],
  [/\bxox[a-z]-[A-Za-z0-9-]{8,}/g],
  [/\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g],
  [/\bAIza[\w-]{30,}/g],
  // A signed web token, a Discord bot's token and a Discord web hook.
  [/\beyJ[\w-]{10,}\.[\w-]{5,}(?:\.[\w-]*)?/g],
  [/\b[A-Za-z\d]{23,28}\.[\w-]{6}\.[\w-]{27,}/g],
  // A Telegram bot's token.
  [/\b\d{8,10}:AA[\w-]{30,}/g],
  [/\bhttps:\/\/(?:\w+\.)?discord(?:app)?\.com\/api\/webhooks\/\d+\/[\w-]+/g],
  // “Bearer …”, and a password inside an address. Every gap here has a limit:
  // without one, a long blank stretch holds up all of Aether.
  [/(?<=\bbearer\s{1,5})[\w.~+/-]{12,}=*/gi, mixed],
  [/(?<=\b[a-z][a-z\d+.-]{1,20}:\/\/[^\s:/@]{1,80}:)[^\s:/@]{3,}(?=@)/gi],
  // `apiKey = "…"`, `"token": "…"`, `PASSWORD=…;` and `password: …`.
  [
    new RegExp(
      `(?<=${named}["'\\]]{0,2}\\s{0,3}[:=]\\s{0,3}(["'\`]))[^"'\`\\r\\n]{6,}(?=\\1)`,
      "gi",
    ),
    mixed,
  ],
  [
    new RegExp(
      `(?<=${named}(?:=|:\\s{0,3}))[\\w!@#$%^&*+/~-]{6,}(?=[\\s;,]|$)`,
      "gi",
    ),
    mixed,
  ],
  // `password = …` in a settings file. Only as the whole line: in a script,
  // `local token = Player1` is a name and not a key.
  [
    new RegExp(
      `(?<=^[ \\t]{0,20}[\\w-]{0,40}${named}[ \\t]{1,3}=[ \\t]{0,3})[\\w!@#$%^&*+/~-]{6,}(?=[ \\t]*[;,]?[ \\t]*$)`,
      "gim",
    ),
    mixed,
  ],
  // Anything else that long, with capitals, small letters and digits.
  [
    /(?<![A-Za-z0-9+/=_-])[A-Za-z0-9+/_-]{32,}={0,2}/g,
    (value) =>
      /[a-z]/.test(value) &&
      /[A-Z]/.test(value) &&
      (value.match(/\d/g)?.length ?? 0) >= 4 &&
      !/[/_-][a-z]+[/_-]/i.test(value),
  ],
];

// The text without its keys, and the first one that was in it.
function takeOut(text) {
  let found = "";
  let out = text;
  for (const [shape, really] of shapes)
    out = out.replace(shape, (value) => {
      if (value === removed || (really && !really(value))) return value;
      found ||= value;
      return removed;
    });
  return { text: out, found };
}
const withoutKeys = (text) => takeOut(text).text;

module.exports = { takeOut, withoutKeys, removed };
