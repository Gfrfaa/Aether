// Answers the bar's request to share the screen. Only one display is ever
// shared: the primary one, or with multiDisplay on, the display a model's task
// works on (main.js target()). If it can't be told apart from another one,
// nothing is.

// A target other than the primary display must be named explicitly. Even a
// lone source could be a different monitor if a display vanished during
// enumeration.
function displaySource(sources, id) {
  const matches = sources.filter((s) => s.display_id === String(id));
  return matches.length === 1 ? matches[0] : null;
}

// Electron names the display of each screen, except on Windows when it
// captures without DirectX. There `screen:<number>:0` carries the number
// Windows gives the display, and `number()` asks Windows for the main one's.
// Windows can name only the primary display's number, so the caller gives
// `number` only when `id` is the primary display.
function primarySource(sources, id, number) {
  const only = (list) => (list.length === 1 ? list[0] : null);
  if (sources.some((s) => s.display_id)) return displaySource(sources, id);
  if (sources.length <= 1) return only(sources);
  if (!number) return null;
  const main = number();
  if (!Number.isSafeInteger(main)) return null;
  return only(sources.filter((s) => s.id.startsWith(`screen:${main}:`)));
}

// Finding the screens can take a second. Speaking or asking for something else
// in that time must not withdraw a live share. Stop, or a task's target
// being let go of, ends it.
function createShare(find) {
  let session = 0;
  return {
    end: () => session++,
    async answer(callback) {
      const mine = session;
      let video = null;
      try {
        const found = await find();
        if (mine === session) video = found;
      } catch {}
      // Electron accepts one answer and throws if the window is gone.
      try {
        callback(video ? { video } : null);
      } catch {}
    },
  };
}

module.exports = { createShare, primarySource, displaySource };
