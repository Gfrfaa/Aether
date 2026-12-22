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
  eyes4b: Object.freeze({
    url: "https://huggingface.co/Qwen/Qwen3-VL-4B-Instruct-GGUF",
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

// facts: what main.js knows right now. Returns the rows in page order.
function build({ claude, microphone, device } = {}) {
  const rows = [];
  const add = (row) => rows.push(row);
  add({
    id: "claude",
    group: "accounts",
    title: "Claude Code",
    ...(claude === "ready"
      ? { state: "done", detail: "Found on this PC" }
      : claude === "notInstalled"
        ? {
            state: "missing",
            detail:
              "Not found. Aether uses it for Claude, with your Claude plan",
            action: "claudeInstall",
          }
        : {
            state: "missing",
            detail:
              "Found, but not signed in yet. Open it in Settings, Your AI",
            action: "page",
          }),
  });
  // The model tiers' documented aliases (app/model-choice.js, D17). Shown
  // as unconfirmed until the owner's laptop probe has seen each answer.
  add({
    id: "claudeModels",
    group: "accounts",
    title: "Claude models",
    ...(modelsConfirmed()
      ? {
          state: "done",
          detail: "Fast haiku, standard sonnet, strongest opus",
        }
      : {
          state: "optional",
          detail:
            "Fast haiku, standard sonnet, strongest opus. To be checked on the laptop",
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
    id: "eyes4b",
    group: "local",
    title: "Eyes model, 4B",
    state: "unavailable",
    detail: "Aether can’t check this file yet. Not available yet",
    link: "eyes4b",
  });
  add({
    id: "backup",
    group: "local",
    title: "Backup brain, Qwen 35B-A3B",
    state: "optional",
    detail:
      "Large. Listed only: Aether never starts it unless both clouds are away and you choose local only",
    link: "backupBrain",
  });
  add({
    id: "runner",
    group: "local",
    title: "Local runner",
    state: "done",
    detail:
      "llama-server comes with Aether. Magnitude isn’t checked and isn’t used",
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
    detail: "One per language, in Windows settings",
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
  add({
    id: "laptop",
    group: "laptop",
    title: "Laptop checks",
    state: "optional",
    detail:
      "Plug in and set best performance. Point the eyes model at a Settings screenshot: the right spot in under half a second is good",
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
