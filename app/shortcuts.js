// Each phrase maps to one action. Keep unrecognized clauses intact for the model.
const keys = {
  "new tab": "primary+t",
  "open a new tab": "primary+t",
  "open new tab": "primary+t",
  "next tab": "ctrl+tab",
  "previous tab": "ctrl+shift+tab",
  "last tab": "primary+9",
  "reopen closed tab": "primary+shift+t",
  "reopen the last tab": "primary+shift+t",
  "address bar": "primary+l",
  "select the address bar": "primary+l",
  "focus the address bar": "primary+l",
  "find on page": "primary+f",
  "find on this page": "primary+f",
  "zoom in": "primary+=",
  "zoom out": "primary+-",
  "reset zoom": "primary+0",
  "actual size": "primary+0",
  "page down": "pagedown",
  "page up": "pageup",
  "select all": "primary+a",
  "copy selection": "primary+c",
  "copy the selection": "primary+c",
  "copy selected text": "primary+c",
  "bold the selection": "primary+b",
  "bold selected text": "primary+b",
  "italicize the selection": "primary+i",
  "italicize selected text": "primary+i",
  "underline the selection": "primary+u",
  "underline selected text": "primary+u",
};
const navigation = {
  "go back": ["primary+[", "alt+left"],
  "go forward": ["primary+]", "alt+right"],
  "switch apps": ["primary+tab", "alt+tab"],
  "scroll to the top": ["primary+up", "ctrl+home"],
  "scroll to the bottom": ["primary+down", "ctrl+end"],
  "start of line": ["primary+left", "home"],
  "end of line": ["primary+right", "end"],
  "select to the start of the line": ["primary+shift+left", "shift+home"],
  "select to the end of the line": ["primary+shift+right", "shift+end"],
  "select previous word": ["alt+shift+left", "ctrl+shift+left"],
  "select next word": ["alt+shift+right", "ctrl+shift+right"],
  // A quick switch goes to the window used last, and Shift goes the other way.
  "next window": ["primary+tab", "alt+tab"],
  "previous window": ["primary+shift+tab", "alt+shift+tab"],
  "switch windows": ["primary+tab", "alt+tab"],
  "switch window": ["primary+tab", "alt+tab"],
};
// Keys only the person's own words can send. Each driver turns a name into
// its platform's own key, or says it isn't available there. The desktop tool
// can't name them: validate() accepts them only from local().
const systemKeys = [
  "volumeup",
  "volumedown",
  "volumemute",
  "playpause",
  "nexttrack",
  "previoustrack",
  "minimizewindow",
  "maximizewindow",
  "restorewindow",
];
// The mute and play keys switch between two states, so "unmute" and
// "play music" aren't here: the key could do the opposite.
const system = {
  "volume up": "volumeup",
  "turn the volume up": "volumeup",
  "turn up the volume": "volumeup",
  "turn volume up": "volumeup",
  "increase the volume": "volumeup",
  "increase volume": "volumeup",
  "raise the volume": "volumeup",
  "raise volume": "volumeup",
  louder: "volumeup",
  "volume down": "volumedown",
  "turn the volume down": "volumedown",
  "turn down the volume": "volumedown",
  "turn volume down": "volumedown",
  "decrease the volume": "volumedown",
  "decrease volume": "volumedown",
  "lower the volume": "volumedown",
  "lower volume": "volumedown",
  quieter: "volumedown",
  softer: "volumedown",
  mute: "volumemute",
  "mute the volume": "volumemute",
  "mute volume": "volumemute",
  "mute the sound": "volumemute",
  "mute sound": "volumemute",
  "mute audio": "volumemute",
  "toggle mute": "volumemute",
  play: "playpause",
  pause: "playpause",
  "play pause": "playpause",
  "play/pause": "playpause",
  "play or pause": "playpause",
  "pause the music": "playpause",
  "pause music": "playpause",
  "resume the music": "playpause",
  "resume music": "playpause",
  "pause the video": "playpause",
  "resume the video": "playpause",
  "pause playback": "playpause",
  "resume playback": "playpause",
  "next track": "nexttrack",
  "next song": "nexttrack",
  "skip track": "nexttrack",
  "skip song": "nexttrack",
  "skip this song": "nexttrack",
  "skip the song": "nexttrack",
  "play the next song": "nexttrack",
  "play next song": "nexttrack",
  "previous track": "previoustrack",
  "previous song": "previoustrack",
  "play the previous song": "previoustrack",
  "play previous song": "previoustrack",
};
const windows = { minimi: "minimizewindow", maximi: "maximizewindow" };
const press = (text) => ({ action: "press", text });
function shortcut(text, platform) {
  if (Object.hasOwn(navigation, text))
    return press(navigation[text][platform === "darwin" ? 0 : 1]);
  if (Object.hasOwn(keys, text)) return press(keys[text]);
  if (Object.hasOwn(system, text)) return press(system[text]);
  // "Minimise", "maximize the window" and "restore this window". A bare
  // "restore" could mean files, so it needs the window.
  const window =
    /^(?:(minimi|maximi)[sz]e|(restore))(?: (?:the |this |my )?(?:window|app))?$/.exec(
      text,
    );
  if (window && (window[1] || text !== "restore"))
    return press(window[1] ? windows[window[1]] : "restorewindow");
  if (text === "restore down") return press("restorewindow");
  const switching =
    /^(?:go|switch) to (?:the )?((?:next|previous) window)$/.exec(text);
  if (switching)
    return press(navigation[switching[1]][platform === "darwin" ? 0 : 1]);
  const relative =
    /^(?:go|switch) to (?:the )?((?:next|previous|last) tab)$/.exec(text);
  if (relative) return press(keys[relative[1]]);
  const tab = /^(?:go to |switch to )?tab ([1-9])$/.exec(text);
  if (tab) return press("primary+" + tab[1]);
  const arrow = /^press (?:the )?(left|right|up|down) arrow(?: key)?$/.exec(
    text,
  );
  if (arrow) return press(arrow[1]);
  const scroll =
    /^scroll (up|down)(?: (a (?:little(?: bit)?|bit)(?: more)?|more|again|\d+))?$/.exec(
      text,
    );
  if (scroll) {
    const [, direction, amount] = scroll;
    const dy = amount?.startsWith("a ")
      ? 200
      : !amount || amount === "more" || amount === "again"
        ? 600
        : Number(amount);
    return { action: "scroll", dy: direction === "up" ? -dy : dy };
  }
  if (/^(?:right|double)[ -]click$/.test(text))
    return {
      action: text.startsWith("right") ? "right_click" : "double_click",
    };
  if (/^(?:take a |copy a )?screenshot$/.test(text))
    return { action: "copy_region", x: 0, y: 0, w: 1000, h: 1000 };
}
// One spelling for the same keys: an AI can write the modifiers in any order,
// or twice. Ctrl and the main key differ only on a Mac, and a PC's Windows key
// is a key of its own. Takes keys that normalizeShortcut() has read.
function orderedKeys(text, platform = process.platform) {
  const same = platform === "darwin" ? "meta" : "ctrl";
  const keys = text.split("+");
  const key = keys.pop();
  const held = keys.map((k) => (k === same ? "primary" : k));
  return [...[...new Set(held)].sort(), key].join("+");
}
module.exports = { orderedKeys, shortcut, systemKeys };
