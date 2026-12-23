const { contextBridge, ipcRenderer: ipc } = require("electron");
// The chat window's page (app/chat.html). It gets the chats and the answer
// being written, and can ask for the acts below. Nothing else: no command, no
// picture, no address of its own to open, no answer to a question. A message
// goes, a task starts, a note is saved and a site opens only right after a real
// press in this window, Enter included. The main process checks each act again
// (app/chat-host.js).
const acts = [
  "send",
  "offer",
  "remember",
  "site",
  "stop",
  "new",
  "open",
  "save",
  "delete",
  "clear",
  "effort",
  "settings",
  "copy",
];
const needsPress = (act, values) =>
  act === "remember" ||
  act === "site" ||
  act === "send" ||
  (act === "offer" && values[1] === true);
contextBridge.exposeInMainWorld("sky", {
  on: (fn) => {
    ipc.on("chat", (_, name, data) => {
      if (["state", "text", "draft", "words"].includes(name)) fn(name, data);
    });
  },
  chat: (act, ...values) => {
    if (needsPress(act, values) && !navigator.userActivation.isActive) return;
    if (acts.includes(act)) return ipc.invoke("chat", act, ...values);
  },
  keep: (draft) => ipc.send("chat:draft", draft),
  typing: () => ipc.send("chat:typing"),
});
