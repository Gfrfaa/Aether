// When the glass of the open bar may look at what is behind it, and how often
// (PRODUCT.md GLASS-1 to GLASS-9, DECISIONS D40). It asks before every read and
// again when the read returns. Any no blanks what was read and leaves the
// solid look. The picture stays in memory: this file has no way to save it,
// log it or send it anywhere but the bar's own page.
const os = require("node:os");

const each = { moving: 1000 / 30, slow: 1000 / 15, still: 250 };
const tooLong = 60;
const tooLate = 1000;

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
  // front(new)  may the app in front be behind the glass? null: it is ours. With
  //             `new` nobody has said it yet for this opening
  // quiet()     something full screen, gaming mode or the low-resource setting
  // paused()    a picture is being taken for an AI, or a question is open
  // slow()      an answer is open, or the laptop runs on battery
  // busy()      listening or working
  // leftOut()   Windows says the bar is not in pictures of the screen
  // rect()      the bar's rectangle in physical pixels
  // send(value) gives the page a picture, or null for the solid look
  constructor(deps) {
    this.now = () => performance.now();
    Object.assign(this, deps);
    // Why nothing may be read whatever else is true: "lock", "sleep", "quit".
    this.away = new Set();
    // What front() last said. The bar with the keyboard hides who was there.
    this.known = null;
    // What counts for one opening of the bar: null while it is closed.
    this.opening = null;
    // Goes up with every no, so a read or a wait from before it counts for
    // nothing, also when the answer is yes again by the time it ends.
    this.turn = 0;
    // The turn in which the bar was surely left out of the picture.
    this.settled = null;
    this.reading = this.timer = null;
    this.shown = false;
    this.wants = false;
  }
  get on() {
    return !this.away.size && this.wanted() && this.open();
  }
  // Before the bar takes the keyboard, and at every look.
  ask() {
    try {
      this.known = this.front(this.known === null) ?? this.known;
    } catch {
      this.known = false;
    }
    if (this.known !== true) this.turn++;
  }
  allowed() {
    try {
      if (this.on && !this.quiet() && this.leftOut()) {
        this.ask();
        return this.known === true;
      }
    } catch {
      // No answer is a no.
    }
    this.turn++;
    return false;
  }
  size() {
    try {
      const { width, height } = this.rect();
      return width + "x" + height;
    } catch {
      return "";
    }
  }
  // When to look next. The page has no picture yet of what a bar that just grew
  // covers, so that one doesn't wait its turn, only for the 30 a second.
  next() {
    const { due, began, size } = this.opening;
    return size === this.size() ? due : Math.min(due, began + each.moving);
  }
  later(ms = this.next() - this.now()) {
    this.timer = setTimeout(() => this.look(), Math.max(0, Math.ceil(ms)));
  }
  // Something changed: stop, or look as soon as it may.
  look() {
    clearTimeout(this.timer);
    this.timer = null;
    const allowed = this.allowed();
    if (this.on)
      this.opening ??= { late: 0, due: 0, began: -Infinity, moved: -Infinity };
    else {
      if (this.opening) this.known = null;
      this.opening = null;
    }
    if (this.reading) {
      // The buffers are blanked once the read has ended.
      if (!allowed) this.hide();
      return;
    }
    if (!allowed) this.clear();
    // Too slow three times in a row: solid until the bar opens again.
    if (!this.opening || this.opening.late === 3) return;
    if (!allowed) return this.later(each.still);
    if (this.next() > this.now()) return this.later();
    // Windows may still be writing into the buffers after this. So the page is
    // cleared now, and nothing else begins until the call comes back.
    const deadline = setTimeout(() => {
      this.turn++;
      this.hide();
    }, tooLate);
    this.reading = this.step(this.opening, this.turn)
      .catch(() => this.clear())
      .then(() => {
        clearTimeout(deadline);
        this.reading = null;
        if (this.opening && this.opening.late < 3) this.later();
      });
  }
  async step(opening, turn) {
    opening.began = this.now();
    opening.size = this.size();
    const place = Math.min(opening.due, opening.began);
    // A pause or a failure waits the longest.
    opening.due = opening.began + each.still;
    if (this.paused()) return;
    if (this.settled !== turn) {
      // Two drawn screens later the bar is surely left out.
      for (let i = 0; i < 2; i++) {
        await this.reader.drawn();
        if (!this.allowed() || turn !== this.turn) return this.clear();
        if (this.paused()) return;
      }
      this.settled = turn;
    }
    const began = this.now();
    const picture = await this.reader.read(this.rect());
    opening.late = this.now() - began > tooLong ? opening.late + 1 : 0;
    if (!picture || opening.late === 3 || !this.allowed() || turn !== this.turn)
      return this.clear();
    // A question that opened meanwhile can be in this one. The page keeps the
    // picture from before, and the next read counts as new.
    if (this.paused()) return this.reader.clear();
    const { same, ...strip } = picture;
    if (!same || !this.shown || this.wants) {
      opening.moved = this.now();
      this.shown = true;
      this.wants = false;
      this.send(strip);
    }
    const wait =
      this.busy() || this.now() - opening.moved > 1000
        ? each.still
        : this.slow()
          ? each.slow
          : each.moving;
    // A late timer keeps its place, unless it missed a whole turn.
    opening.due = (began - place < wait ? place : began) + wait;
  }
  hide() {
    if (!this.shown) return;
    try {
      this.send(null);
      this.shown = false;
    } catch {
      // The page can be gone. The next no tries again.
    }
  }
  clear() {
    this.hide();
    try {
      this.reader.clear();
    } catch {
      // The next clear() tries again.
    }
  }
  // The bar's page is new and has no picture.
  loaded() {
    this.shown = false;
    this.look();
  }
  // The page has no picture although it was sent one: its shader wasn't ready,
  // the graphics driver restarted, or a question under the bar has closed. The
  // next one comes soon and goes to it even if nothing changed. `shown` stays, so
  // a no in between still clears the page.
  again() {
    this.wants = true;
    if (this.opening) this.opening.size = null;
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
