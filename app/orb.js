// Aether at rest (PRODUCT.md, ORB-1 to ORB-8). On Windows the bar's own window
// has two shapes: open, or resting as a small glass orb. This says which one it
// is and when it changes; app/bar.js draws both.
//
// The window can be visible while it only rests, so ask `open` for "is the bar
// open", never win.isVisible(). At rest it can't take the keyboard, is left out
// of pictures and has no timer. Only a change of state starts one, once.
class Orb {
  // win            the bar's window
  // tell(resting)  tells its page which shape to draw
  // activates(on)  whether a click may give the window the keyboard
  // protect()      asks Windows again to leave the window out of pictures
  // away()         gaming mode, or an app fills the screen
  // live()         something is going on, whatever the page last said
  // parked()       the bar only stepped aside for a picture or a click
  // keyboardBack() gives the keyboard back to the app that had it
  // opened(), rested()  after each change
  // gone()         the person sent it away
  constructor(deps) {
    Object.assign(this, deps);
    this.resting = false;
    // What the page last said: does something keep the bar open?
    this.held = false;
    // The person sent the orb away. Opening Aether brings it back.
    this.sent = false;
    // The person closed the bar: it goes even if Windows left it the keyboard.
    this.closing = false;
    this.timer = null;
  }
  get open() {
    return !this.win.isDestroyed() && this.win.isVisible() && !this.resting;
  }
  mayRest() {
    const { win } = this;
    return (
      !this.resting &&
      !win.isDestroyed() &&
      win.isVisible() &&
      !this.held &&
      !this.parked() &&
      !this.live() &&
      (this.closing || !win.isFocused())
    );
  }
  // Nothing may be holding the bar open any more. The keyboard passes through
  // other windows for a moment, so it looks again after `wait`.
  settle(wait = 120) {
    if (!this.mayRest() || (this.timer && wait)) return;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.timer = null;
      if (this.mayRest()) this.rest();
    }, wait);
  }
  // Escape or the shortcut: the keyboard goes back at once. What still holds
  // the bar, such as typed words, keeps it on screen.
  close() {
    if (this.resting || this.win.isDestroyed()) return;
    this.closing = true;
    if (this.win.isFocused()) this.keyboardBack();
    this.settle(0);
  }
  rest() {
    clearTimeout(this.timer);
    this.timer = null;
    this.resting = true;
    this.closing = false;
    this.activates(false);
    // Windows can leave a window the keyboard. Hiding it takes it away.
    if (this.win.isFocused()) this.win.hide();
    this.tell(true);
    this.protect();
    this.rested();
    this.refresh();
  }
  // Shown or hidden, at rest: the person's wish, a game, a full-screen app.
  refresh() {
    if (!this.resting || this.win.isDestroyed()) return;
    const visible = this.win.isVisible();
    if (this.sent || this.away()) {
      if (visible) this.win.hide();
    } else if (!visible) this.win.showInactive();
  }
  // At start, and when setup closes: the orb, or the bar when it has something
  // to say. Never with the keyboard.
  begin() {
    if (this.resting || this.win.isDestroyed()) return;
    if (this.win.isVisible()) this.settle();
    else if (this.held) this.win.showInactive();
    else this.rest();
  }
  // A second Escape, or Hide Aether in the tray menu.
  sendAway() {
    if (this.win.isDestroyed()) return;
    if (!this.resting) this.rest();
    this.sent = true;
    this.refresh();
    this.gone?.();
  }
  // Becomes the bar again. The caller shows the window and focuses it.
  unrest() {
    clearTimeout(this.timer);
    this.timer = null;
    this.closing = false;
    if (!this.resting) return;
    this.resting = this.sent = false;
    this.activates(true);
    this.protect();
    this.tell(false);
    this.opened();
  }
  // Something live began: the bar, without taking the keyboard.
  wake() {
    if (!this.resting || this.win.isDestroyed()) return;
    this.unrest();
    if (!this.win.isVisible() && !this.parked()) this.win.showInactive();
  }
  // The page says whether something keeps the bar open, and whether that is
  // live. A short note alone doesn't bring back an orb that is out of sight.
  hold(held, live) {
    this.held = held;
    if (!this.resting) return held ? undefined : this.settle();
    if (live || (held && this.win.isVisible())) this.wake();
  }
}

module.exports = { Orb };
