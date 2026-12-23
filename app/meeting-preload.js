// The meeting window's channels (app/meeting-host.js). In: what to show, when to
// listen and how loud it is. Out: what the person pressed, by name, and blocks of
// sound while it listens. The main process checks each one again.
const { contextBridge, ipcRenderer: ipc } = require("electron");
const acts = [
  "stop",
  "ask",
  "close",
  "told",
  "start",
  "again",
  "end",
  "keep",
  "earlier",
  "newer",
  "last",
  "leave",
  "settings",
  "sound",
  "answers",
  "copy",
  "delete",
  "make",
  "open",
];
const streams = ["call", "mic"];
contextBridge.exposeInMainWorld("meeting", {
  on: (name, fn) => {
    if (["view", "listen", "level"].includes(name))
      ipc.on("meeting:" + name, (_, data) => fn(data));
  },
  act: (name, value) => {
    if (!acts.includes(name)) return;
    if (name !== "start") return ipc.send("meeting:act", name);
    ipc.send("meeting:act", name, {
      topic: String(value?.topic ?? ""),
      notes: value?.notes === true,
    });
  },
  size: (height) => ipc.send("meeting:size", Number(height)),
  hover: (on) => ipc.send("meeting:hover", on === true),
  sound: (who, block) => {
    if (streams.includes(who)) ipc.send("meeting:sound", who, block);
  },
  lost: (who, gone) => {
    if (streams.includes(who)) ipc.send("meeting:lost", who, gone === true);
  },
  quiet: () => ipc.send("meeting:quiet"),
});
