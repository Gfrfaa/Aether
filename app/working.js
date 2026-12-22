// The working indicator (PRODUCT.md, WORK-1 to WORK-9). While a task runs,
// the bar steps out of the way (app/visibility.js parks it) so it is not in a
// picture of the screen and not under a click. This small glass strip stays
// where the bar hangs instead, so Aether never seems to have gone away.
//
// On Windows it ends with Stop, for the person's own click: it steps aside
// before Aether clicks where it hangs. Elsewhere its window ignores the mouse,
// so every click goes to the app under it. It never takes the keyboard; Windows
// leaves it out of every picture of the screen (content protection). Where that
// can't be confirmed, it hides for the moment a picture is taken. It names the
// step in Aether's own fixed words, then its number and the key that stops
// Aether now. Never screen text, typed text or anything a model wrote.
//
// It shows only while a task is in progress and the bar is not on screen.
// Every end (the task ends, Stop, the emergency stop, quit) destroys it. There
// is never more than one.
const { compact, shape } = require("./bar-bounds");

// As wide as the open bar. The long stop keys need the wider one.
const size = Object.freeze({ width: 320, height: compact.height });
const wide = Object.freeze({ width: 400, height: compact.height });

// The presentation states (app/ui-state.js) it has words for. Everything else
// is not a task in progress, and it doesn't show.
const phases = Object.freeze({
  thinking: "working",
  executing: "working",
  awaitingApproval: "waiting",
  paused: "paused",
});

// The window: nobody can focus it, find it in the taskbar or move it.
function windowOptions() {
  return {
    ...size,
    focusable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    resizable: false,
    show: false,
  };
}

// Where it hangs: the top center of the bar, on the bar's display, inside its
// work area. Electron gives every rectangle in DIP, with negative origins for
// displays left of or above the primary one. A bar whose display is gone
// brings it to the primary display, as the bar itself would come back.
function placeBy(screen, bar, room = size) {
  const display = screen.getDisplayMatching(bar);
  const inside =
    bar.x + bar.width > display.bounds.x &&
    bar.y + bar.height > display.bounds.y &&
    bar.x < display.bounds.x + display.bounds.width &&
    bar.y < display.bounds.y + display.bounds.height;
  const area = inside ? display.workArea : screen.getPrimaryDisplay().workArea;
  const width = Math.min(room.width, area.width);
  const height = Math.min(room.height, area.height);
  const center = inside ? bar.x + bar.width / 2 : area.x + area.width / 2;
  const top = inside ? bar.y : area.y + 7;
  return {
    x: Math.round(
      Math.max(
        area.x,
        Math.min(center - width / 2, area.x + area.width - width),
      ),
    ),
    y: Math.round(
      Math.max(area.y, Math.min(top, area.y + area.height - height)),
    ),
    width,
    height,
  };
}

// What the strip says, from the presentation state. Only fixed words and
// numbers: the state's own text (which can hold what the model said it is
// doing) is never read. `words` is the step in main.js's own words.
function message(state, tr, key, words, clicks = false) {
  const kind = phases[state?.state];
  if (!kind) return null;
  const title = {
    working: words || tr("Working"),
    waiting: tr("Waiting for you"),
    paused: tr("Paused"),
  }[kind];
  const { step: now, of: total } = state.progress ?? {};
  const counted = Number.isInteger(now) && now >= 1;
  // A total only when the whole plan was known, and never “1 of 1”.
  const known = counted && Number.isInteger(total) && total > 1 && now <= total;
  const step = known
    ? tr("{now} of {total}", { now, total })
    : counted && total === null
      ? tr("Step {now}", { now })
      : "";
  return {
    kind,
    title,
    step,
    // Which arcs the ring draws, or null for the arc that turns.
    ring: known ? { step: now, of: total } : null,
    // With no key registered, it names none rather than guess.
    key: key || "",
    stops: key && !clicks ? tr("stops") : "",
    button: clicks,
  };
}

class Working {
  // create(options) makes the window (main.js windowFor with this page and
  // preload). screen is Electron's. barBounds() is where the bar is now.
  // keys() names the key that stops Aether now, or null. leftOut(win) says
  // whether the system keeps the window out of pictures right now. delay waits.
  // `clicks` says that it has a Stop to click.
  constructor({
    create,
    screen,
    barBounds,
    tr,
    keys,
    leftOut,
    delay,
    clicks = false,
  }) {
    Object.assign(this, { create, screen, barBounds, tr, keys, leftOut });
    this.delay = delay ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
    this.win = null;
    this.state = null;
    this.words = "";
    this.active = false;
    this.barVisible = true;
    this.reading = 0;
    this.clicks = clicks;
    // Out of the way of a click of Aether's own.
    this.aside = false;
    // When the bar or the strip last came or went.
    this.movedAt = -Infinity;
    // When it stepped aside. A press can still be on its way then.
    this.leftAt = -Infinity;
  }
  // The presentation state and whether a task is in progress (busy, a
  // review open or input being sent), with the step in Aether's own words.
  // Called on every state change.
  update(state, active, words = "") {
    this.state = state;
    this.words = words;
    this.active = !!active;
    if (!this.active || !phases[state?.state]) return this.close();
    this.sync();
  }
  // The bar was shown or hidden, by parking or by the person.
  bar(visible) {
    if (this.barVisible !== !!visible) this.movedAt = performance.now();
    this.barVisible = !!visible;
    if (this.win || this.active) this.sync();
  }
  // Whether a window is this indicator and lets clicks through. Main's
  // own-window refusal passes over that one: a click there lands on the app
  // below. One with a Stop is refused like any other window (WORK-9).
  passes(win) {
    return !this.clicks && !!win && win === this.win;
  }
  // Called before Aether clicks, scrolls or points at `point`. Also when the
  // strip isn't there yet: the bar can hide for this very click, and then it
  // would come. True when something has to leave the screen first.
  stepAside(point) {
    if (!this.clicks || !this.active) return false;
    const b = placeBy(this.screen, this.barBounds(), wide);
    if (
      point.x < b.x ||
      point.y < b.y ||
      point.x >= b.x + b.width ||
      point.y >= b.y + b.height
    )
      return false;
    const { visible } = this;
    this.aside = true;
    if (visible) {
      this.win.hide();
      this.movedAt = this.leftAt = performance.now();
    }
    return visible;
  }
  // That step is over.
  stepBack() {
    if (!this.aside) return;
    this.aside = false;
    if (this.active) this.sync();
  }
  // Whether this message is a click on its Stop. A strip that isn't on screen
  // can't have been clicked by the person, unless the press was on its way as it
  // stepped aside. Aether's own click comes 35 ms after that (main.js).
  pressed(event) {
    const page = this.win?.webContents;
    return (
      this.clicks &&
      ((this.visible && !this.aside) || performance.now() - this.leftAt < 35) &&
      event?.sender === page &&
      event.senderFrame === page.mainFrame
    );
  }
  get visible() {
    return !!this.win && !this.win.isDestroyed() && this.win.isVisible();
  }
  sync() {
    const said = message(
      this.state,
      this.tr,
      this.keys?.(),
      this.words,
      this.clicks,
    );
    if (!said || !this.active) return this.close();
    if (this.barVisible) {
      if (this.visible) this.win.hide();
      return;
    }
    const win = this.open();
    if (!win) return;
    const place = placeBy(
      this.screen,
      this.barBounds(),
      said.key.length > 3 ? wide : size,
    );
    win.setBounds(place);
    // Beside the glass a click goes to the app below.
    this.glass = shape(place, place.width);
    if (this.clicks) win.setShape(this.glass);
    this.send(said);
    // A picture being taken while it can't be left out of it: it comes back
    // when the picture is done.
    if (this.reading || this.aside || win.isVisible()) return;
    win.showInactive();
    this.movedAt = performance.now();
  }
  open() {
    if (this.win && !this.win.isDestroyed()) return this.win;
    let win;
    try {
      win = this.create(windowOptions());
    } catch {
      return null;
    }
    // It never takes the keyboard. Without a Stop, clicks go through it.
    win.setIgnoreMouseEvents(!this.clicks);
    win.setFocusable?.(false);
    // Left out of every picture of the screen, Aether's and anyone's.
    win.setContentProtection(true);
    // Above full-screen apps and the taskbar: the highest level there is.
    win.setAlwaysOnTop(true, "screen-saver");
    this.queue = [];
    this.loaded = false;
    win.webContents.once?.("did-finish-load", () => {
      this.loaded = true;
      for (const said of this.queue.splice(0)) this.post(win, said);
    });
    // Another display can have another scale, and the shape is in its pixels.
    if (this.clicks) win.on?.("moved", () => win.setShape(this.glass));
    win.on?.("closed", () => {
      if (this.win === win) this.win = null;
    });
    this.win = win;
    return win;
  }
  send(said) {
    const win = this.win;
    if (!win || win.isDestroyed()) return;
    if (!this.loaded) {
      this.queue = [said];
      return;
    }
    this.post(win, said);
  }
  post(win, said) {
    if (!win.isDestroyed()) win.webContents.send("working:state", said);
  }
  // Every picture of the screen passes through here. Where the system keeps
  // the strip out of pictures, nothing happens. Elsewhere it hides until the
  // picture is taken, waiting for a fresh frame of a shared screen. The system
  // is asked each time, while the strip shows: Windows says no for a window it
  // has never shown. A strip hidden for another picture may still be in the
  // first frames, so that one waits too.
  clear() {
    return (
      !this.reading && (!this.visible || this.leftOut?.(this.win) === true)
    );
  }
  async look(picture) {
    let clear = this.clear();
    // The yes is about now, and a shared screen can still hand out a frame from
    // before the bar hid or the strip showed. Once per change, never twice.
    const rest = 120 - (performance.now() - this.movedAt);
    if (clear && rest > 0) {
      await this.delay(rest);
      clear = this.clear();
    }
    if (clear) return picture();
    if (!this.reading++) this.win.hide();
    try {
      await this.delay(120);
      return await picture();
    } finally {
      if (!--this.reading) this.sync();
    }
  }
  // Every end path: the task ended, Stop, the emergency stop, quit.
  close() {
    const win = this.win;
    this.win = null;
    this.aside = false;
    this.loaded = false;
    this.queue = [];
    if (win && !win.isDestroyed()) win.destroy();
  }
}

module.exports = { Working, message, phases, placeBy, size, windowOptions };
