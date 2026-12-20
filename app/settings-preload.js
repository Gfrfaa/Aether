const { contextBridge, ipcRenderer: ipc } = require("electron");
// The Settings window's page (app/settings.html). It receives its data and
// the page to open, makes the Settings calls and can ask to close. Nothing
// else: no listening, no commands, no Stop, no capture, no state, no answer
// to a question. The main process checks each call again (settings-host.js).
const calls = [
  "settings",
  "set",
  "connect",
  "models",
  "permissions",
  "testAccess",
  "shortcut",
  "startAtLogin",
  "checkUpdates",
  "openLink",
  "openSetup",
  "intelligence",
  "connectClaude",
  "disconnectClaude",
  "cancelClaudeLogin",
];
contextBridge.exposeInMainWorld("sky", {
  on: (name, fn) => {
    if (name === "ui")
      ipc.on("ui", (_, message, data) => {
        if (message === "prefs" || message === "open") fn(message, data);
      });
  },
  send: (name) => {
    if (name === "close") ipc.send("settings:close");
  },
  invoke: (name, ...args) => {
    if (calls.includes(name)) return ipc.invoke(name, ...args);
  },
});
