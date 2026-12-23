// Decides whether typing or Enter could take a browser to a site the person
// never named, or run a command in File Explorer (ASK-13). A page can tell an
// AI to type its address, with words from the screen in it. Everything here
// comes from this computer: the person's own words, the app in front, the keys
// Aether sent and where the keyboard is. When it can't tell, it asks.
const { normalizeShortcut, programs } = require("../commands");
const { orderedKeys } = require("../shortcuts");

const browsers =
  /chrom(?:e|ium)|msedge|edgemac|firefox|brave|opera|vivaldi|safari|thebrowser|^(?:arc|zen|dia|comet|browser|iexplore|whale|thorium|floorp|librewolf|waterfox|palemoon|tor|maxthon|duckduckgo|orion)(?:\.exe)?$/i;
// The Start menu's search opens a site too.
const start =
  /^(?:searchhost|searchapp|searchui|startmenuexperiencehost)(?:\.exe)?$/i;
// So do File Explorer's address bar and the Run box, which also run programs.
const files = /^explorer(?:\.exe)?$/i;
const place = (app) => {
  if (!app) return "unknown";
  if (browsers.test(app.id)) return "web";
  if (start.test(app.id)) return "start";
  return files.test(app.id) ? "files" : null;
};

// On a Mac these keys don't reach the address bar.
const notOnMac = /^(?:alt\+d|primary\+[ke])$/;
function chord(text, platform) {
  const key = orderedKeys(normalizeShortcut(text), platform);
  return platform === "darwin" && notOnMac.test(key) ? "" : key;
}
// The key moves the keyboard to the address bar and selects what is in it.
const toBar = /^(?:primary\+[lke]|alt\+d)$/;
const newBar = /^primary\+(?:t|n|shift\+[np])$/;
const away =
  /^(?:primary\+(?:[1-9w]|shift\+[t[\]]|page(?:up|down))|alt\+primary\+(?:left|right)|(?:primary|ctrl)\+(?:shift\+)?tab)$/;
const all = "primary+a";
const copy = "primary+c";
const paste = /^(?:(?:alt\+)?primary\+(?:shift\+)?|meta\+)v$/;
const pasteAndGo = "primary+shift+l";
// The console there can open any address and read the page.
const tools = /^(?:primary\+shift|alt\+primary)\+[ijck]$/;
const enter = /(?:^|\+)enter$/;
// Browsers add “www.” and “.com” to the words with these.
const completes = /^(?:primary|ctrl)\+(?:shift\+)?enter$/;
const removes = /(?:^|\+)(?:backspace|delete)$/;
const single = /^(?:shift\+)?(?:.|space)$/;
// What a single key types, or null.
const plainKeys = "1234567890-=[],./";
const shiftKeys = "!@#$%^&*()_+{}<>?";
function letter(key) {
  if (!single.test(key)) return null;
  const last = key.split("+").at(-1);
  if (last === "space") return " ";
  if (!key.startsWith("shift+")) return last;
  return shiftKeys[plainKeys.indexOf(last)] ?? last.toUpperCase();
}

// Where the keyboard is, from its place under the top of the window in DIP.
// Most browsers draw their address bar in the first 70. A field lower than 200
// is usually a page's own, but not always: a new tab has a search box in its
// middle, and Vivaldi, Arc and Zen can put the bar elsewhere.
function spot(seen, tall) {
  const { frame, field } = seen ?? {};
  if (!frame || !field) return null;
  const top = ((field.y - frame.y) * tall) / 1000;
  if (top >= 200) return "page";
  return top >= 0 && top <= 70 && (field.h * tall) / 1000 <= 60 ? "bar" : null;
}

// As a browser reads it: full-width letters and dots work in an address, and
// characters nobody can see are dropped.
const clean = (text) =>
  text
    .normalize("NFKC")
    .replace(/[\p{Cc}\p{Cf}\p{DI}]/gu, "")
    .replace(/。/g, ".");
// Percent codes, also a code of a code.
function decode(text) {
  for (let last; last !== text;) {
    last = text;
    text = text.replace(/%([0-7][\da-f])/gi, (_, hex) =>
      String.fromCharCode(parseInt(hex, 16)),
    );
  }
  return clean(
    text.replace(/(?:%[\da-f]{2})+/gi, (codes) => {
      try {
        return decodeURIComponent(codes);
      } catch {
        return codes;
      }
    }),
  );
}
// A name that can be a site: no quotes or brackets, and an ending of letters.
const host =
  /^[^\s"'();<>[\]^|{}%@:/\\?#]+\.(?:[\p{L}\p{M}]{2,}|xn--[\w-]+)$/iu;
const numbers =
  /^(?:(?:0x[\da-f]+|\d+)(?:\.(?:0x[\da-f]+|\d+)){3}|\[[\da-f:.]+\])$/i;
const isHost = (name) => host.test(name) || numbers.test(name);
// No site ends in these, so a browser searches for them.
// shortcut: a fixed list, extend it when another file name asks.
const fileName =
  /\.(?:exe|msc|cpl|bat|txt|pdf|docx?|xlsx?|pptx?|csv|json|xml|ya?ml|html?|css|jsx?|tsx?|php|aspx?|jpe?g|png|gif|svg)$/i;
// These are real endings of sites too, so the person's “notes.zip” is no site.
const eitherName = /\.(?:zip|mov|md|py|sh|rs|ps|java)$/i;
const schemes =
  /^(?:(?:https?|ftp|wss?|data|vbscript|file|about|blob|view-source|filesystem):\S|javascript:)/i;
const operators =
  /^(?:site|filetype|ext|related|define|cache|before|after|(?:all)?in(?:url|title|text|anchor)):/i;

// Whether a browser could take this text for an address instead of a search.
// `page` says it goes into a field of a page, where plain numbers, mail
// addresses and “n/a” are ordinary.
function isAddress(text, page) {
  const line = clean(text).trim();
  if (schemes.test(line) || /^[\\/]{2}/.test(line)) return true;
  if (/^[a-z]:[\\/]/i.test(line)) return !page;
  if (operators.test(line)) return false;
  // Another app's own link, such as “ms-word:ofe|u|https://…”.
  if (/^[a-z][a-z\d+.-]+:(?=[^\s\d]).*[\\/.@?]/i.test(line)) return true;
  const [, front, rest] = /^([^/\\?#]*)(.*)$/s.exec(line);
  const named = front.split("@");
  const [, name, port] = /^(.*?)(:\d*)?$/s.exec(decode(named.at(-1)));
  // Browsers drop dots around a name.
  const site = name.replace(/^\.+|\.+$/g, "").replace(/\.{2,}/g, ".");
  // A space means words, not a site.
  if (!site || /\s/.test(site)) return false;
  const bare = !rest && !port;
  if (isHost(site)) {
    if (bare && named.length > 1) return !page;
    return !(bare && fileName.test(site));
  }
  // A name without a dot is a computer on this network.
  if (/^\d{1,7}$/.test(site)) return false;
  if (/^[/\\]\S*[?#]\S/.test(rest)) return true;
  if (page || /\s/.test(rest)) return false;
  if (/^[\d.]+$/.test(site)) return !bare || /^\d+$/.test(site);
  return (
    /^[/\\]/.test(rest) || !!port || /^(?:0x[\da-f]+|localhost)$/i.test(site)
  );
}

// Only plain letters, digits, dots and a port. A name in front of “@”, a code
// or a letter from another script never matches.
const address =
  /^(?:https?:\/\/)?(?:www\.)?([a-z\d-]+(?:\.[a-z\d-]+)*(?::\d{1,5})?)(?=[/?#]|$)(.*)$/is;
const hostOf = (word) => address.exec(word)?.[1].toLowerCase();
// The one site Aether opens by itself: nothing after it, or a search there,
// which is what the same words in the address bar are.
const own = hostOf(programs.browser[1]);
const ownPage = /^(?:\/?|\/search\?q=[^&#;]*)$/i;

// The site this word of the person's names, if it does.
function siteIn(word) {
  const [, site, rest] = address.exec(word) ?? [];
  if (!site) return null;
  const explicit =
    /^https?:/i.test(word) ||
    /[a-z].*:\d+$/i.test(site) ||
    /^localhost$/i.test(site);
  const dotted =
    isHost(site.replace(/:\d+$/, "")) &&
    !fileName.test(site) &&
    (rest || /^www\./i.test(word) || !eitherName.test(site));
  return explicit || dotted ? site.toLowerCase() : null;
}
// Another site inside the address, where a redirect could send the browser.
function inside(rest, site) {
  const text = decode(rest);
  if (/\/\/|\\|\b(?:https?|ftp|data|javascript|file):/i.test(text)) return true;
  return text
    .split(/[\0-,/:-@[-`{-\x7f]+/)
    .map((name) => name.replace(/^\.+|\.+$/g, ""))
    .some(
      (name) => isHost(name) && !fileName.test(name) && hostOf(name) !== site,
    );
}
// Names people say for a site (D28). Saying one names exactly
// these hosts, and only the person's own words are looked at.
const wellKnown = {
  youtube: ["youtube.com", "m.youtube.com", "music.youtube.com"],
  roblox: ["roblox.com", "create.roblox.com", "devforum.roblox.com"],
  gmail: ["gmail.com", "mail.google.com"],
  wikipedia: ["wikipedia.org", "en.wikipedia.org"],
  spotify: ["spotify.com", "open.spotify.com"],
  whatsapp: ["whatsapp.com", "web.whatsapp.com"],
  discord: ["discord.com"],
  twitch: ["twitch.tv"],
  netflix: ["netflix.com"],
  instagram: ["instagram.com"],
  reddit: ["reddit.com"],
  github: ["github.com"],
  chatgpt: ["chatgpt.com"],
  claude: ["claude.ai"],
  fortnite: ["fortnite.com"],
  steam: ["store.steampowered.com", "steamcommunity.com"],
};
function named(line, said) {
  const words = said
    .replace(/\s+dot\s+/gi, ".")
    .split(/\s+/)
    .flatMap((w) => [w, w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}/]+$/gu, "")])
    .filter(Boolean);
  // Exactly what the person wrote, but never a script or a file.
  const same = words.some((w) => w.toLowerCase() === line.toLowerCase());
  if (same && !/^(?!https?:)[a-z][\w+.-]*:(?!\d)/i.test(line)) return true;
  const [, site, rest] = address.exec(line) ?? [];
  if (!site) return false;
  if (site.toLowerCase() === own && ownPage.test(rest)) return true;
  return (
    !inside(rest, site.toLowerCase()) &&
    words.some((w) => {
      const word = w.toLowerCase().replace(/['’]s$/, "");
      return (
        siteIn(w) === site.toLowerCase() ||
        (Object.hasOwn(wellKnown, word) &&
          wellKnown[word].includes(site.toLowerCase().replace(/^www\./, "")))
      );
    })
  );
}

const flat = (text) => text.replace(/[\r\n\t]+/g, "").trim();
// Windows opens these as links from a file box, also inside quote marks.
const linky = (text) =>
  /^["'\s]*(?:[a-z][a-z\d+.-]+:|www\.|[\\/]{2})/i.test(clean(text));
// In File Explorer's address bar or the Run box, only plain words, a file's
// name and a plain folder can't carry an address or an argument.
const runs =
  /\.(?:exe|com|bat|cmd|msi|msc|cpl|jse?|vb[es]|wsf|ps1|hta|lnk|scr|reg|url|jar|pif)$/i;
const harmless = (line) =>
  /^[\p{L}\p{M}\p{N}_ ]*$/u.test(line) ||
  /^[a-z]:(?:\\[\p{L}\p{M}\p{N} _()&-]*)*$/iu.test(line) ||
  (/^[\p{L}\p{M}\p{N}_.-]+$/u.test(line) &&
    !/^-/.test(line) &&
    !runs.test(line) &&
    !isAddress(line));

// Whether this text goes to a site the person didn't name, or runs something.
// A pasted line break disappears, a typed one is Enter: both readings count.
function foreign(text, said, { where, page, bar, dialog }) {
  const first = text
    .trim()
    .split(/[\r\n\t]/)[0]
    .trim();
  const lines = bar || where === "files" ? [flat(text), first] : [first];
  return lines.some((line) => {
    const asks =
      where === "files"
        ? !page && !harmless(line)
        : where && isAddress(line, page);
    const link = (dialog || where === "files") && linky(line);
    return (asks || link) && !named(line, said);
  });
}

// What Aether knows is in the address bar. One for each request.
class AddressBar {
  // The keyboard is in it, because of a key Aether pressed.
  bar = false;
  // What is typed next replaces everything in it.
  fresh = false;
  // Something is in it that Aether didn't type or can't follow.
  unread = false;
  // The same for another tab, which can come back.
  other = false;
  text = "";
  // Some of the text came as single keys, which nobody was asked about.
  keyed = false;
  // A key moved inside the text, so what comes next may not go at its end.
  moved = false;
  // The browser's find box, or File Explorer's search box, has the keyboard.
  find = false;
  // The app whose Open window is there. It opens links as well as files.
  dialog = null;
  // A browser was just opened. A new window starts in an empty address bar.
  opened = false;
  // What a yes would allow: “address” or “run”.
  kind = "address";
  leave() {
    this.unread ||= this.other || (this.bar && !!this.text);
    this.bar = this.fresh = this.keyed = this.moved = false;
    this.text = "";
  }
  // Enter was sent. Returns "" when nobody knows what it opened.
  sent() {
    const { unread, other } = this;
    Object.assign(this, new AddressBar(), { other });
    return unread ? "" : null;
  }
  // Follows one step just before it is sent. Returns the text the person has
  // to see first, "" when it can't be read, or null to go on as usual.
  next(step, { app, seen, said = "", tall, platform = process.platform }) {
    const { action } = step;
    const typing = action === "type";
    this.kind = "address";
    if (action === "open" || action.includes("click")) {
      this.leave();
      this.find = false;
      this.opened = action === "open";
      if (this.opened) this.dialog = null;
    }
    if (!typing && action !== "press") return null;
    const { opened } = this;
    this.opened = false;
    const key = typing ? "" : chord(step.text, platform);
    if (key === "primary+o" || (key === "meta+r" && platform !== "darwin")) {
      this.leave();
      this.find = false;
      this.dialog = key === "primary+o" ? app?.id : null;
      // What the Run box gets counts as an address bar's, wherever it is.
      this.bar = key !== "primary+o";
      return null;
    }
    // A key that goes to the address bar works from anywhere on a page.
    const jump = toBar.test(key) || newBar.test(key) || key === pasteAndGo;
    if (key === "escape" || jump || this.dialog !== app?.id) this.dialog = null;
    const where = place(app);
    if (!where && !this.dialog) return null;
    const web = where === "web" || where === "unknown";
    if (web && tools.test(key)) {
      this.leave();
      this.kind = "run";
      return "";
    }
    const at = spot(seen, tall);
    if (key === "primary+f" || (where === "files" && key === "primary+e")) {
      this.leave();
      this.find = true;
      return null;
    }
    if (this.find) {
      const stays =
        typing ||
        key === all ||
        [single, removes, paste, enter].some((keys) => keys.test(key));
      if (stays && !(web && at === "bar")) return null;
      this.find = false;
    }
    if (where === "web" && !this.bar && !jump && at === "bar") {
      this.bar = true;
      // Reached without its key, so what is in it already is unknown.
      this.unread ||= !opened;
    }
    const page =
      ["web", "files"].includes(where) && !this.bar && !jump && at === "page";
    const context = { where, page, bar: this.bar, dialog: !!this.dialog };
    const found = typing
      ? this.typed(step.text, said, context)
      : this.pressed(key, said, context);
    if (found && where === "files" && !linky(found)) this.kind = "run";
    return found;
  }
  typed(text, said, context) {
    if (this.fresh) this.unread = false;
    this.fresh = false;
    this.text += text;
    const found = [this.text, text].find((t) => foreign(t, said, context));
    if (found !== undefined) this.keyed = false;
    const left = /[\r\n]/.test(text) ? this.entered(context) : null;
    return found ?? left;
  }
  // A page's own field never opens what is in the address bar.
  entered({ page }) {
    const { unread } = this;
    const left = this.sent();
    if (!page) return left;
    this.unread = unread;
    return null;
  }
  pressed(key, said, context) {
    const { where, page, bar } = context;
    if (enter.test(key)) {
      const { text, unread, keyed, moved } = this;
      const left = this.entered(context);
      if (!page && unread) return left;
      if (keyed && foreign(text, said, context)) return text;
      if (completes.test(key) && bar && /^\S+$/.test(text))
        return `www.${text}.com`;
      // Nobody knows where the parts went, and they may make an address.
      return !page && moved && /^\S*[./\\:@%]\S*$/.test(text) ? "" : left;
    }
    const files = where === "files";
    const typed = letter(key);
    if (typed) {
      if (this.fresh) this.unread = false;
      this.fresh = false;
      this.text += typed;
      this.keyed = true;
    } else if (key === pasteAndGo) return files ? null : "";
    else if (newBar.test(key) && !files) {
      this.leave();
      const other = this.unread;
      this.sent();
      Object.assign(this, { bar: true, fresh: true, other });
    } else if (toBar.test(key)) {
      this.bar = this.fresh = true;
      this.text = "";
    } else if (key === all) {
      this.fresh = this.bar;
      this.text = "";
    } else if (away.test(key) || newBar.test(key)) this.leave();
    else if (/^(?:shift\+)?tab$/.test(key) && !this.bar) this.text = "";
    // Escape puts back what was in the bar and selects it, as its key did.
    else if (key === copy || (key === "escape" && this.fresh)) return null;
    else if (key === "backspace" && !this.bar && !this.moved)
      this.text = this.text.slice(0, -1);
    else if (!(removes.test(key) && !this.text)) {
      this.fresh = false;
      if (this.bar || (paste.test(key) && !page)) this.unread = true;
      else this.moved ||= !!this.text;
    }
    return null;
  }
}

// The site an address really leads to, as a browser reads it, or "".
function siteOf(text) {
  const whole = text.replace(/^["'\s]+|["'\s]+$/g, "");
  const scheme =
    /^(?:[a-z][a-z\d+.-]*:\/\/|(?:https?|javascript|data|file|about|blob|view-source):)/i;
  try {
    return new URL(scheme.test(whole) ? whole : "https://" + whole).host;
  } catch {
    return "";
  }
}
module.exports = { AddressBar, siteOf };
