// What Aether may offer to remember (MEMORY-15). A fixed rule on this PC looks
// at one message the person typed in the chat: no model, no request, nothing
// saved. It gives one unbroken piece of a sentence in their own words, or "".
// It only recognizes the ways to start below, so it misses most other wordings.
const { createHash } = require("node:crypto");
const { takeOut } = require("./chat-secrets");
const { looksPrivate } = require("./lookup");

const starts =
  /^(?:i (?:mostly |mainly |usually |always |only )?(?:play|make|build|use|prefer|work on|main)\b|i(?: a|')m (?:new to|making|building|working on|learning)\b|my (?:game|project|map|main|setup|favou?rite \w+) is\b)/i;
// Words that turn the meaning, that point at something else, or that come with
// what doesn't belong in a note: secrets, accounts, health, addresses and other
// people. A four-digit number is a code unless it can be a year or a
// graphics card, and so is a word
// that goes from letters to digits and back. shortcut: a list of words, so a
// private thing in other words gets through; the card shows it before a yes.
const dropped =
  /\b(?:not|never|no|none|nothing|nobody|neither|nor|cannot|without|hardly|if|unless|when|maybe|perhaps|this|that|it|these|those|here|there|password|passcode|passphrase|pin|key|token|log ?in|sign ?in|accounts?|bank|(?<!\b(?:vs|studio) )codes?|safe|door|lock|security|maiden|e-?mail|gmail|class|insulin|inhaler|medicine|medication|pills|doctor|hospital|therapy|address|street|phone|name|friends?|mum|mom|mothers?|dad|father|brother|sister|cousin|teacher|girlfriend|boyfriend|wife|husband|boss)\b|n't\b|@|\?|https?:|\b[\w-]+\.(?:com|org|net|gg|io|in|dev|app)\b|\d{5}|(?<!\b(?:[gr]tx|rx) )\b(?!(?:19|20)\d\d\b)\d{4}\b|\b(?=\w{6})[a-z]+\d+[a-z]\w*|\buse\b.*\w's\b/i;
// Words that announce a sentence of somebody else, or one to work on.
const borrowed =
  /\b(?:translat\w*|rephrase|rewrite|proofread|grammar|sentences?|pretend|act as)\b/i;

function pick(message) {
  if (borrowed.test(message)) return "";
  // What stands after a colon was given to work on: “Say in Spanish: I …”.
  const [plain] = message.replace(/[\u2018\u2019]/g, "'").split(/:(?=\s|$)/);
  for (const sentence of plain.split(/(?<=[.!?])\s+|\n+/)) {
    // “I play Fortnite?” asks. “I play Fortnite, who is best?” says it as well.
    if (/\?\s*$/.test(sentence) && !/[,;:]| and | but /i.test(sentence))
      continue;
    for (const part of sentence.split(
      /\s*[.!?,;:](?=\s|$)\s*|\s+(?:and|but|so|because)\s+(?=i\b|i'|my\b)/i,
    )) {
      const words = part.trim();
      const count = words.split(/\s+/).length;
      if (!starts.test(words) || dropped.test(words)) continue;
      if (count < 3 || count > 14 || words.length > 200) continue;
      if (takeOut(words).found || looksPrivate(words)) continue;
      return exact(message, plain, words);
    }
  }
  return "";
}
// As it was typed, with its own apostrophes: both texts are equally long.
function exact(message, plain, words) {
  const at = plain.indexOf(words);
  return message.slice(at, at + words.length);
}

// The words alone, to compare two texts whatever their capitals and marks.
const bare = (text) =>
  " " + (text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).join(" ") + " ";

// What is kept of a no: a hash of the words with a random value of its own.
const codeOf = (words, salt) =>
  createHash("sha256")
    .update(salt + bare(words))
    .digest("hex");

module.exports = { bare, codeOf, pick };
