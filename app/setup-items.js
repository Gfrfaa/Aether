// The Setup page (S-SETUP): every setup item in one place. What each item says
// comes from docs/overnight/LOCAL-MODELS.md and from the lists below, never
// from model or screen text. Links are a fixed list: an id picks one, nothing
// builds an address. Only a file whose size and SHA-256 are pinned in code can
// be downloaded, and only through the checked download (app/on-device.js).
const { model, total } = require("./on-device");
const { confirmed: modelsConfirmed } = require("./model-choice");

const links = Object.freeze({
  whisperModels: Object.freeze({
    url: "https://huggingface.co/ggerganov/whisper.cpp/tree/main",
  }),
  backupBrain: Object.freeze({
    url: "https://huggingface.co/unsloth/Qwen3.5-35B-A3B-GGUF",
  }),
  ollama: Object.freeze({ url: "https://ollama.com/download" }),
  ocrLanguage: Object.freeze({ url: "ms-settings:regionlanguage" }),
  speechVoices: Object.freeze({ url: "ms-settings:speech" }),
});
function linkFor(id) {
  if (typeof id !== "string" || !Object.hasOwn(links, id))
    throw Error("That isn’t a setup link.");
  return links[id];
}

const pinned = model.files.every(
  (f) => f.size > 0 && /^[0-9a-f]{64}$/.test(f.digest),
);
const failures = {
  failed: "The download failed. Check your internet connection.",
  stopped: "The download stopped. Check your internet connection.",
  changed:
    "The file didn’t arrive intact, so Aether threw it away. Nothing was installed.",
  space: "There isn’t enough free space.",
};

// What the last sign-in check said (app/intelligence/claude-code.js). "" is a
// check that hasn't answered yet: the page asks again until it has.
const claudeRows = {
  "": { state: "checking", detail: "Checking…" },
  ready: { state: "done", detail: "Found on this PC" },
  notInstalled: {
    state: "missing",
    detail: "Not found. Aether uses it for Claude, with your Claude plan",
    action: "claudeInstall",
  },
  notSignedIn: {
    state: "missing",
    detail: "Found, but not signed in yet. Open it in Settings, AI",
    action: "page",
  },
  otherSignIn: {
    state: "missing",
    detail:
      "Signed in another way. Aether only uses your Claude subscription sign-in",
    action: "page",
  },
  limitReached: {
    state: "done",
    detail: "Limit reached. It comes back when your plan resets",
  },
  disconnected: {
    state: "missing",
    detail: "Not connected. Aether isn’t using Claude",
    action: "page",
  },
  unavailable: {
    state: "missing",
    detail: "Can’t tell. Claude Code didn’t give a clear answer",
    action: "page",
  },
};

// facts: what main.js knows right now. Returns the rows in page order.
function build({ claude, microphone, device } = {}) {
  const rows = [];
  const add = (row) => rows.push(row);
  add({
    id: "claude",
    group: "accounts",
    title: "Claude Code",
    ...(claudeRows[claude || ""] ?? claudeRows.unavailable),
  });
  // The effort modes' documented aliases (app/model-choice.js, D29). Shown
  // as unconfirmed until the owner's laptop probe has seen each answer.
  add({
    id: "claudeModels",
    group: "accounts",
    title: "Claude models",
    ...(modelsConfirmed()
      ? {
          state: "done",
          detail: "Sonnet for Quick, Opus for Normal and Smart",
        }
      : {
          state: "optional",
          detail:
            "Sonnet for Quick, Opus for Normal and Smart. Not tried on this PC yet",
        }),
  });
  add({
    id: "chatgpt",
    group: "accounts",
    title: "ChatGPT sign-in",
    state: "optional",
    detail: "Opens OpenAI’s own page. Aether never sees your password",
    action: "chatgptSetup",
  });
  add({
    id: "microphone",
    group: "voice",
    title: "Microphone",
    ...(microphone === "ready"
      ? { state: "done", detail: "Allowed" }
      : microphone === "settings" || microphone === "allow"
        ? {
            state: "missing",
            detail: "Turned off for Aether in Windows",
            action: "microphone",
          }
        : {
            state: "optional",
            detail:
              "Windows says only when you try. Open the privacy page to check",
            action: "microphone",
          }),
  });
  add({
    id: "speech",
    group: "voice",
    title: "Speech to text",
    state: "done",
    detail: "The built-in base model is in use",
  });
  add({
    id: "speechMore",
    group: "voice",
    title: "Better speech, small or medium",
    state: "unavailable",
    detail: "Aether can’t check these files yet. Not available yet",
    link: "whisperModels",
  });
  // The eyes model Aether can fetch: the pinned build in app/on-device.js.
  const eyes = {
    id: "eyes",
    group: "local",
    title: "Eyes model, 4B",
    size: total,
  };
  const what =
    "Finds buttons and checks a click worked, only when Windows can’t say";
  if (!pinned || !device?.supported)
    add({
      ...eyes,
      state: "unavailable",
      detail: "Not part of this version yet",
    });
  else if (device.state === "ready")
    add({ ...eyes, state: "done", detail: "Here and checked" });
  else if (device.state === "getting")
    add({
      ...eyes,
      state: "getting",
      detail: "Downloading",
      done: device.done,
      action: "cancel",
    });
  else if (device.state === "checking")
    add({
      ...eyes,
      state: "checking",
      detail: "Checking the file",
      done: device.done,
    });
  else if (Object.hasOwn(failures, device.state))
    add({
      ...eyes,
      state: "failed",
      detail: failures[device.state],
      action: "download",
    });
  else if (device.memory < device.needs.memory)
    add({
      ...eyes,
      state: "missing",
      detail: "This PC doesn’t have enough memory for this model",
    });
  else if (device.storage < device.needs.storage)
    add({
      ...eyes,
      state: "missing",
      detail: "There isn’t enough free space",
    });
  else if (device.done > 0)
    add({
      ...eyes,
      state: "cancelled",
      detail: "Download stopped. What arrived is kept",
      done: device.done,
      action: "download",
    });
  else add({ ...eyes, state: "missing", detail: what, action: "download" });
  add({
    id: "backup",
    group: "local",
    title: "Spare AI on this PC",
    state: "optional",
    detail:
      "A large download for when Claude and ChatGPT can’t be reached. Aether only lists it and never starts it",
    link: "backupBrain",
  });
  add({
    id: "runner",
    group: "local",
    title: "What runs AI on this PC",
    state: "done",
    detail: "Comes with Aether",
  });
  add({
    id: "ollama",
    group: "local",
    title: "Ollama",
    state: "optional",
    detail: "Another way to run local models",
    link: "ollama",
  });
  add({
    id: "ocr",
    group: "windows",
    title: "Reading text on screen",
    state: "optional",
    detail: "Add a language in Windows settings if one is missing",
    link: "ocrLanguage",
  });
  add({
    id: "voices",
    group: "windows",
    title: "Speech voices",
    state: "optional",
    detail: "Add an English voice in Windows settings",
    link: "speechVoices",
  });
  add({
    id: "hints",
    group: "windows",
    title: "Word hints",
    state: "optional",
    detail: "Names and words Aether should know",
    action: "page",
  });
  return rows;
}

// One act from the page: download the pinned model, cancel it, or open a link
// from the fixed list. Anything else is refused.
async function act(name, id, { device, open }) {
  if (name === "download") {
    if (id !== "eyes" || !pinned) throw Error("Aether can’t download that.");
    return device.download();
  }
  if (name === "cancel") return device.cancel();
  if (name === "open") return open(linkFor(id).url);
  throw Error("Unknown setup act.");
}
module.exports = { links, linkFor, build, act };
