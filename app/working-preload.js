// The working indicator's only channel: main to page, one way. The page
// sends nothing back; its window can't be clicked or focused.
const { contextBridge, ipcRenderer: ipc } = require("electron");
contextBridge.exposeInMainWorld("working", {
  state: (fn) => {
    ipc.on("working:state", (_, said) => fn(said));
  },
});
