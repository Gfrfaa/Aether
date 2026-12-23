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
  "openMeeting",
];
const storeActs = ["summary", "list", "delete", "clear", "export"];
// The Skills page (Phase 6, app/skills/wiring.js): six acts and one id on
// one channel. Adding opens the folder picker in main, so no path is sent.
const skillActs = ["list", "view", "add", "enable", "disable", "remove"];
const mcpActs = ["list", "on", "off", "remove"];
// My notes (M2, app/notes.js): eight acts, a note's id and one value. Delete
// and export are the store's acts above, which ask first.
const noteActs = [
  "list",
  "add",
  "edit",
  "private",
  "about",
  "suggest",
  "on",
  "off",
];
const noteId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const noteText = (value) => typeof value === "string" && value.length <= 400;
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
  notes: (act, id, value) => {
    if (!noteActs.includes(act)) return;
    if (act === "list" || act === "on" || act === "off") {
      if (id === undefined && value === undefined)
        return ipc.invoke("notes", act, undefined, undefined);
      return;
    }
    if (act === "add") {
      if (id === undefined && noteText(value))
        return ipc.invoke("notes", act, undefined, value);
      return;
    }
    if (act === "suggest") {
      if (id === undefined && typeof value === "boolean")
        return ipc.invoke("notes", act, undefined, value);
      return;
    }
    if (act === "about") {
      if (id === undefined && typeof value === "string" && value.length <= 1200)
        return ipc.invoke("notes", act, undefined, value);
      return;
    }
    if (typeof id !== "string" || !noteId.test(id)) return;
    if (act === "edit" ? noteText(value) : typeof value === "boolean")
      return ipc.invoke("notes", act, id, value);
  },
  // The Offers page (PROACT-10): what it shows, Allow again for one Never and
  // Remove for one habit, by its code.
  offers: (act, id) => {
    if (act === "view") return ipc.invoke("offers", "view", undefined);
    if (act === "again" && typeof id === "string" && noteId.test(id))
      return ipc.invoke("offers", "again", id);
    if (act === "remove" && typeof id === "string" && /^[0-9a-f]{16}$/.test(id))
      return ipc.invoke("offers", "remove", id);
  },
  // The Tool servers page (Phase 6, K6): list, turn on or off and
  // remove one by its name. Nothing here can add a server or mark a tool.
  mcp: (act, name) => {
    if (!mcpActs.includes(act)) return;
    if (act === "list") return ipc.invoke("mcp", "list");
    if (typeof name === "string" && /^[a-z][a-z0-9_]{0,23}$/.test(name))
      return ipc.invoke("mcp", act, name);
  },
});
