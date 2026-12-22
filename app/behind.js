// When the glass of the open bar may look at what is behind it, and how often
// (PRODUCT.md GLASS-1 to GLASS-9, DECISIONS D40). It asks before every read and
// again when the read returns. Any no blanks what was read and leaves the
// smoked glass. The picture stays in memory: this file has no way to save it,
// log it or send it anywhere but the bar's own page.
const os = require("node:os");

const each = { moving: 1000 / 30, slow: 1000 / 15, still: 250 };
const tooLong = 60;

// Whether real glass can work here at all: Windows 10 version 2004 and later
// can leave a window out of pictures of the screen. While this is true the open
// bar is left out all the time, so nothing else is asked here.
const works = (theme, platform = process.platform, release = os.release()) =>
  platform === "win32" &&
  Number(release.split(".")[2]) >= 19041 &&
  theme?.prefersReducedTransparency === false &&
  !theme.shouldUseHighContrastColors;

// Whether a window covers a whole display: a game without a border, a video. All
// in physical pixels, where a scaled size can be one off.
const fills = (window, displays) =>
  displays.some(
    ({ x, y, width, height }) =>
      window.x <= x + 1 &&
      window.y <= y + 1 &&
      window.x + window.width >= x + width - 1 &&
      window.y + window.height >= y + height - 1,
  );

class Behind {
  // reader      app/strip.js: drawn(), read(rect), clear()
  // wanted()    works(), above
  // open()      the bar is open and not only out of the way
  // focused()   the bar has the keyboard
  // front()     may the app in front be behind the glass? null: can't say now
  // quiet()     gaming mode or the low-resource setting
  // paused()    a picture is being taken for an AI, or a question is open
  // slow()      an answer is open, or the laptop runs on battery
  // busy()      listening or working
  // leftOut()   Windows says the bar is not in pictures of the screen
  // rect()      the bar's rectangle in physical pixels
  // send(value) gives the page a picture, or null for the smoked glass
  constructor(deps) {
    this.now = () => performance.now();
    Object.assign(this, deps);
    // Why nothing may be read whatever else is true: "lock", "sleep", "quit".
    this.away = new Set();
    // What front() last said. The bar with the keyboard hides who was there.
    this.known = null;
    this.running = this.shown = this.settled = this.tired = false;
    this.late = this.due = 0;
    this.moved = -Infinity;
    this.reading = this.timer = null;
  }
  get on() {
    return !this.away.size && this.wanted() && this.open();
  }
  // Before the bar takes the keyboard, and while it doesn't have it.
  ask() {
    if (!this.focused()) this.known = this.front() ?? this.known;
  }
  allowed() {
    if (!this.on || this.quiet()) return false;
    this.ask();
    return this.known === true;
  }
  // Something changed: look now, or stop.
  look() {
    clearTimeout(this.timer);
    this.timer = null;
    if (this.reading) {
      // The buffers are blanked once the read has ended.
      if (!this.allowed()) this.hide();
      return;
    }
    if (!this.on) return this.stop();
    if (this.tired) return;
    // A late timer keeps its place. Anything else starts from now.
    const now = this.now();
    this.due = this.running ? Math.min(this.due, now) : now;
    this.running = true;
    this.reading = this.step()
      .catch(() => this.clear())
      .then((wait = each.still) => {
        this.reading = null;
        if (!this.on) return this.stop();
        if (this.tired) return;
        const now = this.now();
        this.due = Math.max(this.due + wait, now);
        this.timer = setTimeout(() => this.look(), this.due - now);
      });
  }
  // One look. Returns how long until the next, when that isn't the slowest.
  async step() {
    if (!this.allowed()) return this.clear();
    if (this.paused()) return;
    if (!this.settled) {
      // The bar only just showed: two drawn screens later it is surely left out.
      await this.reader.drawn();
      await this.reader.drawn();
      this.settled = true;
      if (!this.allowed()) return this.clear();
    }
    if (!this.leftOut()) {
      this.settled = false;
      return this.clear();
    }
    const began = this.now();
    const picture = await this.reader.read(this.rect());
    this.late = this.now() - began > tooLong ? this.late + 1 : 0;
    // Too slow three times in a row: smoked until the bar opens again.
    if (this.late === 3) this.tired = true;
    if (!picture || this.tired || !this.allowed()) return this.clear();
    // A question that opened meanwhile can be in this one. The page keeps the
    // picture from before, and the next read counts as new.
    if (this.paused()) return this.reader.clear();
    const { same, ...strip } = picture;
    if (!same || !this.shown) {
      this.moved = this.now();
      this.shown = true;
      this.send(strip);
    }
    if (this.busy() || this.now() - this.moved > 1000) return;
    return this.slow() ? each.slow : each.moving;
  }
  hide() {
    if (!this.shown) return;
    this.shown = false;
    this.send(null);
  }
  clear() {
    this.hide();
    this.reader.clear();
  }
  stop() {
    if (this.running) this.known = null;
    this.running = this.settled = this.tired = false;
    this.late = 0;
    this.clear();
  }
  // The bar's page is new and has no picture.
  loaded() {
    this.shown = false;
    this.look();
  }
  leave(why) {
    this.away.add(why);
    this.look();
  }
  back(why) {
    this.away.delete(why);
    this.look();
  }
}

module.exports = { Behind, fills, works };
