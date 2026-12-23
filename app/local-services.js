const { tr: fill } = require("./i18n");
const { control } = require("./sort");
const { perf } = require("./perf");
// The only configurable part of a local endpoint is its TCP port. Never follow
// redirects, send API credentials or route local requests through a hosted fallback.
const ports = { studio: 8080, whisper: 8178, minicpm: 9060, ollama: 11434 };
function endpoint(name, env = process.env) {
  if (!Object.hasOwn(ports, name)) throw Error("Unknown local service.");
  const port =
    env["OPENSKY_" + name.toUpperCase() + "_PORT"] || String(ports[name]);
  if (!/^[1-9]\d{0,4}$/.test(port) || Number(port) > 65535)
    throw Error("Invalid local port for " + name + ".");
  return "http://127.0.0.1:" + port;
}
// The speech server packaged with Aether. Without it, people run their own.
let packaged = null;
function usePackagedWhisper(server) {
  packaged = server;
}
// Start the packaged speech server now, so the first words don't wait for the
// model to load (PRODUCT.md, Voice). Called when the microphone is armed. It
// sends no audio of the person; a failure is quiet and the next clip tries
// again the usual way.
async function warmWhisper() {
  const server = packaged;
  if (!server || server.incomplete) return false;
  const done = perf.start("voice.whisper.warm");
  try {
    await server.start();
    done();
    return true;
  } catch {
    return false;
  }
}
class WhisperUnavailable extends Error {
  constructor(
    text = "The service at {url} did not report ready. Check the whisper-server port and model.",
  ) {
    super(fill(text, { url: endpoint("whisper") }));
    this.text = text;
  }
}
const probeTimeout = 3000;
async function get(service, path, request = fetch, signal, data) {
  const url = endpoint(service) + path;
  const res = await request(url, {
    ...(data
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
        }
      : {}),
    redirect: "error",
    signal: AbortSignal.any([
      AbortSignal.timeout(probeTimeout),
      ...(signal ? [signal] : []),
    ]),
  });
  if (!res.ok) {
    if (service === "whisper") throw new WhisperUnavailable();
    throw Error(service + " returned " + res.status);
  }
  return res.json();
}
function localModel(model) {
  return (
    typeof model === "string" &&
    /^[\w][\w.:/-]{0,159}$/.test(model) &&
    !/(?:^|[-:/.])cloud(?:$|[:/.-])/i.test(model)
  );
}
function studioId(id) {
  return (
    typeof id === "string" &&
    /^[\p{L}\p{N}][\p{L}\p{N} ._+:()/-]{0,159}$/u.test(id)
  );
}
async function studioModel(request = fetch, signal) {
  const fail =
    "Load a vision model in MonstarX Studio and check its local API on " +
    endpoint("studio") +
    ".";
  const data = await get("studio", "/v1/models", request, signal).catch(() => {
    throw Error(fail);
  });
  const entry = Array.isArray(data?.data) ? data.data[0] : null;
  if (entry?.owned_by !== "monstarx-studio" || !studioId(entry.id))
    throw Error(fail);
  if (entry.capabilities?.vision === false)
    throw Error(
      "This Studio model can’t see the screen. For Qwen4, choose 10 GB Memory Saver or turn it off.",
    );
  return entry.id;
}
async function verifyOllama(model, request = fetch, signal) {
  if (!localModel(model))
    throw Error("Choose a locally installed Ollama model.");
  const info = await get("ollama", "/api/show", request, signal, {
    model,
  }).catch(() => {
    throw Error(
      "Start Ollama and install " + model + " before sending a screenshot.",
    );
  });
  if (info?.remote_host || info?.remote_model)
    throw Error("Ollama cloud models are disabled in local mode.");
  if (
    !Array.isArray(info?.capabilities) ||
    !info.capabilities.includes("vision")
  )
    throw Error("Choose an installed Ollama model with vision support.");
}
async function ready(name, request = fetch, signal) {
  if (name === "whisper" && packaged) {
    // Never look for another speech server when this installation is damaged.
    if (packaged.incomplete)
      throw new WhisperUnavailable(
        "Part of Aether’s voice is missing. Install Aether again to use it. You can still type.",
      );
    const url = await packaged.start().catch(() => {
      throw new WhisperUnavailable(
        "Voice couldn’t start. Try again, or reopen Aether. You can still type.",
      );
    });
    signal?.throwIfAborted();
    return url;
  }
  const health = await get(name, "/health", request, signal).catch((error) => {
    if (name !== "whisper") return null;
    signal?.throwIfAborted();
    if (error instanceof WhisperUnavailable) throw error;
    if (error instanceof SyntaxError) throw new WhisperUnavailable();
    throw new WhisperUnavailable(
      error.name === "TimeoutError"
        ? "whisper-server at {url} timed out. Wait for the model to load, then refresh."
        : "Cannot reach whisper-server at {url}. Start it on this computer. You can still type.",
    );
  });
  if (name === "whisper") {
    if (health?.status !== "ok") throw new WhisperUnavailable();
    return;
  }
  if (
    health?.status !== "ok" ||
    (name === "minicpm" &&
      (health.engine !== "comni" || health.opensky_local !== true))
  ) {
    throw Error(
      "Start Studio’s loopback-only MiniCPM server on " +
        endpoint(name) +
        " first. See the local setup guide.",
    );
  }
}
// Only probe metadata when someone asks for a local recommendation. Listing
// tags alone cannot tell us whether a model is installed and vision-capable.
async function localSetup(request = fetch) {
  const [ollama, studio, speech] = await Promise.all([
    discover("ollama", request, false),
    discover("studio", request, false),
    whisperReady(request),
  ]);
  const preferred = ["qwen3-vl:2b-instruct", "qwen3-vl:4b-instruct"];
  const tags = [
    ...new Set([
      ...preferred.filter((id) => ollama.models.includes(id)),
      ...ollama.models,
    ]),
  ];
  // Keep the original concurrency and time budget across all batches.
  const deadline = AbortSignal.timeout(probeTimeout);
  const batchSize = 4;
  let model;
  for (let i = 0; i < tags.length && !deadline.aborted; i += batchSize) {
    const batch = tags.slice(i, i + batchSize);
    const checked = await Promise.allSettled(
      batch.map((id) => verifyOllama(id, request, deadline)),
    );
    model = batch.find((_, i) => checked[i].status === "fulfilled");
    if (model) break;
  }
  return {
    speech,
    ollama: model || "",
    studio: studio.models[0] || "",
  };
}
function whisperReady(request) {
  return ready("whisper", request).then(
    () => true,
    () => false,
  );
}
async function discover(provider, request = fetch, checkSpeech = true) {
  if (!["ollama", "studio", "minicpm"].includes(provider))
    throw Error("Unknown local provider.");
  const speech = provider !== "minicpm" && checkSpeech && whisperReady(request);
  const result = { models: [], error: "" };
  try {
    if (provider === "studio") result.models = [await studioModel(request)];
    else if (provider === "ollama") {
      const list = await get("ollama", "/api/tags", request);
      const models = Array.isArray(list?.models) ? list.models : [];
      result.models = models
        .filter(
          (m) =>
            m &&
            typeof m === "object" &&
            localModel(m.name) &&
            !m.remote_host &&
            !m.remote_model,
        )
        .map((m) => m.name);
      if (!result.models.length)
        result.error = "Install a local vision model in Ollama.";
    } else await ready("minicpm", request);
  } catch (e) {
    result.error =
      provider === "ollama"
        ? "Start Ollama to list installed models."
        : e.message;
  }
  return {
    ...result,
    speech: provider === "minicpm" ? !result.error : await speech,
  };
}
// A request that hit its own deadline, not a turn the person cancelled.
// The message reports the limit, so it can't drift from the timer.
function timeoutError(error, signal, ms, text, tr = fill) {
  if (error?.name !== "TimeoutError" || signal?.aborted) return error;
  return Error(tr(text, { seconds: ms / 1000 }), { cause: error });
}
const whisperTimeout = 30000;
// Whisper always reads a 30-second window (1500 steps), even for two words.
// The packaged server can read about 10 seconds instead, three times as fast,
// but it mishears a little more in a noisy room.
const shortWindow = 512;
const shortClip = 7 * 32000; // seconds of 16 kHz, 16-bit sound
// What Whisper writes for a sound that isn't a word (VOICE-18): a humming voice,
// and what it learned to put under silence. Compared with punctuation gone.
const noWords =
  /^(?:(?:you|thank you|thanks for watching|bye|o{2,}h*|o+h+|a+h+|u+h+m*|u+m+|h+m+|m{2,}|hu+h+|e+r+m*)(?: |$))+$/;
const bare = (text) =>
  text
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, " ")
    .trim();
// The words in Whisper's text, or "". It names sounds in brackets, such as
// [BLANK_AUDIO], also several in one text or beside real words.
function wordsIn(text) {
  const said = text
    .replace(/\[[^\]]*\]|>>/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[.!?。]+$/u, "")
    .trim();
  const left = bare(said.replace(/\([^()]*\)|\*[^*]*\*|♪[^♪]*/g, " "));
  return !left || noWords.test(left) ? "" : said;
}
// Whether two looks at one clip heard the same: half of the letter pairs.
// Whisper's own confidence can't tell made-up text from a real short word, but
// made-up sentences change with the window and real ones hardly do. One or two
// words always count, so “stop”, “yes” and “undo” never get lost here.
function agree(quick, full) {
  if (bare(full).split(" ").length < 3) return true;
  const [a, b] = [quick, full].map((text) => bare(text).replaceAll(" ", ""));
  const pairs = new Map();
  for (let i = 1; i < a.length; i++) {
    const pair = a.slice(i - 1, i + 1);
    pairs.set(pair, (pairs.get(pair) ?? 0) + 1);
  }
  let same = 0;
  for (let i = 1; i < b.length; i++) {
    const pair = b.slice(i - 1, i + 1);
    const left = pairs.get(pair);
    if (!left) continue;
    same++;
    pairs.set(pair, left - 1);
  }
  return 4 * same >= a.length + b.length - 2;
}
// `enough` says whether words from the short window can be used as they are.
// When it says no, the clip is read in full, and both looks have to agree.
// Without `enough` it is only read in full. With `marks`, what Whisper put in
// brackets stays in the text, for an answer that has to be the whole of it.
async function transcribe(
  wav,
  request,
  signal,
  tr,
  enough,
  { marks = false } = {},
) {
  // Start the server before the time limit for this clip begins.
  const server = packaged;
  const readyDone = perf.start("voice.whisper.ready");
  const url = server
    ? await ready("whisper", request, signal)
    : endpoint("whisper");
  readyDone();
  const audio = Buffer.from(wav.split(",")[1], "base64");
  const form = new FormData();
  form.append("file", new Blob([audio], { type: "audio/wav" }), "command.wav");
  form.append("response_format", "json");
  form.append("temperature", "0");
  form.append("language", "en");
  form.append("translate", "false");
  const hint = packaged?.hint?.();
  if (hint) form.append("prompt", hint);
  const requestSignal = AbortSignal.any([
    signal,
    AbortSignal.timeout(whisperTimeout),
  ]);
  const timeout = (error) =>
    timeoutError(
      error,
      signal,
      whisperTimeout,
      "Local Whisper took more than {seconds} seconds. Try a shorter command or a smaller Whisper model.",
      tr,
    );
  const read = async () => {
    const runDone = perf.start("voice.whisper.run");
    const res = await request(url + "/inference", {
      method: "POST",
      body: form,
      redirect: "error",
      signal: requestSignal,
    }).catch((error) => {
      if (error.message === "fetch failed")
        throw Error(
          server
            ? "Voice stopped unexpectedly. Try again."
            : "Local Whisper disconnected. Restart whisper-server and try again.",
        );
      throw timeout(error);
    });
    if (!res.ok)
      throw Error("Local speech recognition failed. Check whisper-server.");
    const data = await res.json().catch((error) => {
      if (requestSignal.aborted || error?.name === "TimeoutError")
        throw timeout(requestSignal.reason ?? error);
      throw Error("Local speech recognition failed. Check whisper-server.");
    });
    const text = data?.text;
    if (typeof text !== "string") throw Error("Missing local transcript.");
    runDone();
    const said = wordsIn(text);
    if (hint && hint.replace(/[.。]+$/u, "") === said) return "";
    return said && marks ? text : said;
  };
  if (server && enough && audio.length <= 44 + shortClip) {
    form.set("audio_ctx", String(shortWindow));
    const quick = await read();
    if (!quick || enough(quick)) return quick;
    form.delete("audio_ctx");
    const full = await read();
    // A stop word is never lost because the quick look misheard it.
    return enough(full) || control(full)?.act === "stop" || agree(quick, full)
      ? full
      : "";
  }
  return read();
}
module.exports = {
  WhisperUnavailable,
  usePackagedWhisper,
  warmWhisper,
  studioId,
  endpoint,
  localModel,
  ready,
  discover,
  localSetup,
  studioModel,
  verifyOllama,
  transcribe,
  timeoutError,
};
