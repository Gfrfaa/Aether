const { contextBridge, ipcRenderer: ipc } = require("electron");
// The Settings window's page (app/settings.html). It receives its data and
// the page to open, makes the Settings calls and can ask to close. Nothing
// else: no listening, no commands, no Stop, no capture, no state, no answer
// to a question. The main process checks each call again (settings-host.js).
// The Stored data page (P5-screen) reads, deletes and exports through one
// channel with five acts; nothing here can add or change a stored record
// (app/stored-data.js).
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
  "setupItems",
];
const storeActs = ["summary", "list", "delete", "clear", "export"];
// The Skills page (Phase 6, app/skills/wiring.js): six acts and one id on
// one channel. Adding opens the folder picker in main, so no path is sent.
const skillActs = ["list", "view", "add", "enable", "disable", "remove"];
const mcpActs = ["list", "on", "off", "remove"];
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
  store: (act, collection, id) => {
    if (storeActs.includes(act))
      return ipc.invoke("store", act, collection, id);
  },
  skills: (act, id) => {
    if (skillActs.includes(act) && (id === undefined || typeof id === "string"))
      return ipc.invoke("skills", act, id);
  },
  // The Set up page's tool servers (Phase 6, K6): list, turn on or off and
  // remove one by its name. Nothing here can add a server or mark a tool.
  mcp: (act, name) => {
    if (!mcpActs.includes(act)) return;
    if (act === "list") return ipc.invoke("mcp", "list");
    if (typeof name === "string" && /^[a-z][a-z0-9_]{0,23}$/.test(name))
      return ipc.invoke("mcp", act, name);
  },
});
