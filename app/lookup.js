// One web search for a request (D30, PRODUCT.md SEARCH-1 to SEARCH-12): the
// person's own words that ask for one, and the words it may not send.
// Pure: nothing here searches, and it never reads the screen.
const { withoutCommandPrefix } = require("./commands");
const { takeOut } = require("./chat-secrets");
const { secretValue } = require("./store");

const lookupLimit = 200;

// “Search the web for …” or “look up …”, as the whole request: the question.
// Null for anything else. A longer one is an ordinary request, in which
// Claude can put a short question itself.
function lookupCommand(input) {
  if (typeof input !== "string") return null;
  const found = /^(?:search the web for|look up)[\s:]+(\S.*)$/is.exec(
    withoutCommandPrefix(input.trim()),
  );
  const question = found?.[1].trim();
  return question && question.length <= lookupLimit ? question : null;
}

// Dates, seasons and round prices are the long numbers people ask about.
const ordinary = [
  // “2026-12-22”, “2025-2026” and “2025, 2026”.
  /(?<!\d[-/.])\b(?:19|20)\d\d(?:([-/.])\d{1,2}\1\d{1,2}|\s?[-–/]\s?\d\d|\s?[-–/,\s]\s?(?:19|20)\d\d)\b(?![-/.]\d)/g,
  // “22-12-2026”, with the day or the month first.
  /(?<!\d[-/.])\b[0-3]?\d([-/.])[0-3]?\d\1(?:19|20)\d\d\b(?![-/.]\d)/g,
  // “₹150000” and “100000 rupees”.
  /[₹$€£]\s?\d{1,4}000\b/g,
  /\b\d{1,4}000\s?(?:rupees|rs|inr|dollars|usd|euros?|eur|pounds|gbp)\b/gi,
];
// Private whatever is in it, also a date.
const secretShapes = [
  secretValue,
  // An email address.
  /[^\s@]+@[^\s@]+\.[^\s@]+/,
  // Keys of services that secretValue doesn't know.
  /\b(?:[spr]k_(?:live|test)_|glpat-)[\w-]{8}/i,
  // “Password is …” and “password hunter2”. “Pass” is also a battle pass.
  /\b(?:pass(?:word|code|phrase|wd)|pwd)(?:\s*(?:is\b|[:=])\s*\S|\s+\S*\d)/i,
  /\bpass\s*[:=]\s*\S*\d/i,
  // “PIN: 4821” and a key with a digit in it.
  /\b(?:pin|otp|code|key|token|secret)\s*(?:is\b|[:=])\s*\S*\d/i,
];
// Numbers and codes, once dates and round prices are left out.
const numberShapes = [
  // “code 4821”. Not “error code 1001” or “VS Code 2026”.
  /\b(?:pin|otp)\s+\d{4}/i,
  /(?<!\berror\s)\bcode\s+(?!(?:19|20)\d\d\b)\d{4}/i,
  // Six digits together or as 3 and 3, or seven in groups: a code, an
  // account, a phone or a card number. “500-600” is a range.
  /\p{Nd}{6}/u,
  /(?<![\p{Nd}.,])(?!\p{Nd}{2}0\s?\p{Pd}\s?\p{Nd}{2}0(?!\p{Nd}))\p{Nd}{3}\s?[\s\p{Pd}]\s?\p{Nd}{3}(?!\p{Nd}|[.,]\p{Nd})/u,
  /(?:\p{Nd}[\s().-]{0,3}){7}/u,
  // A card number with other marks between its fours. Amounts go by threes.
  /\p{Nd}{4}(?:[/_,]\p{Nd}{4}){3}/u,
  // “ABCD-1234-EFGH”, and a word that goes between letters and digits three
  // times or is 20 long: a code or an ID.
  /\b(?=[A-Z-]*\d)[A-Z0-9]{4,}(?:-[A-Z0-9]{4,}){2,}\b/,
  /\b(?=\w{8})(?:[a-z]+\d+[a-z]+\d|\d+[a-z]+\d+[a-z])/i,
  /\b(?=\w*\d)(?=\w*[a-z])\w{20}/i,
];
// Whether a question or a request holds something that looks like a secret, a card or
// phone number, an email address or a code. It can't know a private name.
// shortcut: shapes only, so an unusual secret gets through; add its shape here.
function looksPrivate(text) {
  const all = String(text)
    .normalize("NFKC")
    .replace(/\p{Cf}/gu, "");
  let plain = all;
  for (const shape of ordinary) plain = plain.replace(shape, " ");
  return (
    !!takeOut(all).found ||
    secretShapes.some((shape) => shape.test(all)) ||
    numberShapes.some((shape) => shape.test(plain))
  );
}

// ---- where an answer came from, for the chat (CHAT-14) ----
// A site's address, or null for anything the chat may not open: only https,
// with no sign-in and no port of its own.
function pageOf(address) {
  try {
    const url = new URL(address);
    if (url.protocol !== "https:" || url.username || url.password || url.port)
      return null;
    return { host: url.hostname.replace(/^www\./, ""), href: url.href };
  } catch {
    return null;
  }
}
// The addresses of a search's results, as Aether saw them come back: the `url` of
// each entry in the list “Links: […]”. Only the first list counts, because words
// written from the pages stand after it.
function pagesOf(content) {
  const texts = [content]
    .flat()
    .map((part) => (typeof part === "string" ? part : part?.text))
    .filter((text) => typeof text === "string");
  const list = /^Links: (\[.*\])\s*$/m.exec(texts.join("\n"))?.[1];
  try {
    const found = JSON.parse(list).map((entry) => entry?.url);
    return [...new Set(found)]
      .filter((url) => typeof url === "string" && url.length <= 500)
      .slice(0, 60)
      .filter(pageOf);
  } catch {
    return [];
  }
}
// The part of a host that somebody registered: “wikipedia.org”, “bbc.co.uk”.
// shortcut: no list of public endings, so it takes a short part before a country
// for one; use the public suffix list if a wrong site ever gets a name.
const registered = (host) =>
  /[^.]+\.(?:(?:com?|net|org|gov|edu|ac)\.[a-z]{2}|[^.]+)$/.exec(host)?.[0] ??
  host;
// Claude names its sites in words. A name gets an address only when a page of
// that site was among the results: “Wikipedia” is en.wikipedia.org, but not
// wikipedia.evil.example. So no reply can bring an address of its own. A name
// without one stays a name.
function withPages(names, pages) {
  const flat = (text) => text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
  const at = (name) =>
    pages.find((address) => {
      const { host } = pageOf(address);
      const site = registered(host);
      const said = name
        .trim()
        .toLowerCase()
        .replace(/^www\./, "");
      return (
        said === site ||
        said === host ||
        (("." + host).endsWith("." + said) && said.endsWith("." + site)) ||
        (flat(name).length > 1 && flat(name) === flat(site.split(".")[0]))
      );
    });
  return [
    ...new Set(
      names.map((name) => {
        const page = at(name);
        return page ? pageOf(page).href : name;
      }),
    ),
  ];
}

module.exports = {
  lookupCommand,
  lookupLimit,
  looksPrivate,
  pageOf,
  pagesOf,
  withPages,
};
