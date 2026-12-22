const { contextBridge, ipcRenderer: ipc } = require("electron");
// The chat window's page (app/chat.html). It gets the chats and the answer
// being written, and can ask for the acts below. Nothing else: no task, no
// command, no picture, no address to open, no answer to a question. The main
// process checks each act again (app/chat-host.js).
const acts = [
  "send",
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
contextBridge.exposeInMainWorld("sky", {
  on: (fn) => {
    ipc.on("chat", (_, name, data) => {
      if (["state", "text", "draft", "words"].includes(name)) fn(name, data);
    });
  },
  chat: (act, ...values) => {
    if (acts.includes(act)) return ipc.invoke("chat", act, ...values);
  },
  keep: (draft) => ipc.send("chat:draft", draft),
});
