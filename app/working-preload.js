// The working indicator's channels: what to show, from main to the page, and
// back only that its Stop was pressed (app/working.js, pressed()).
const { contextBridge, ipcRenderer: ipc } = require("electron");
contextBridge.exposeInMainWorld("working", {
  state: (fn) => {
    ipc.on("working:state", (_, said) => fn(said));
  },
  stop: () => ipc.send("working:stop"),
});
