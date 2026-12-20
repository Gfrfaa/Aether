const childProcess = require("node:child_process");
const { randomBytes } = require("node:crypto");
const { existsSync } = require("node:fs");
const { createServer } = require("node:net");
const { basename, join } = require("node:path");
const { setTimeout: delay } = require("node:timers/promises");
const { wave } = require("./speech");

// Models Aether may load, each pinned by the SHA-256 of its file. Only the
// base model is verified. A `null` digest is a place held for a larger model
// (DECISIONS D22): it refuses to load until the owner's own numbers from
// scripts/voice-measure.js show it is better and the real digest is added here.
// Never fill one in from memory; hash the file that was downloaded.
const models = {
  base: {
    file: "ggml-base-q5_1.bin",
    digest: "422f1ae452ade6f30a004d7e5c6a43195e4433bc370bf23fac9cc591f01a8898",
  },
  small: { file: "ggml-small-q5_1.bin", digest: null },
  medium: { file: "ggml-medium-q5_0.bin", digest: null },
};
const defaultModel = "base";
// The choice by name, or the default when there is none. Refuses an unknown
// name and a model whose digest isn't pinned yet.
function modelFor(name = defaultModel) {
  if (typeof name !== "string" || !Object.hasOwn(models, name))
    throw Error("Unknown speech model.");
  const { file, digest } = models[name];
  if (!digest)
    throw Error("The " + name + " speech model has not been verified.");
  return { name, file, digest };
}
// What Settings may offer: every model, and whether its digest is pinned.
// Only a pinned one can be chosen.
const listModels = () =>
  Object.entries(models).map(([name, { digest }]) => ({
    name,
    available: !!digest,
  }));
// scripts/whisper.js builds these files for the installer.
const { file: model, digest: modelDigest } = models[defaultModel];
// The hint Whisper hears before a clip (DECISIONS D22 step 3). It is made only
// from words the person added in Settings and Aether's own list of app
// names. It takes nothing else: screen text, file names, history and replies
// never reach it. Each word is short and plain, so it can't read as a command.
const hintLimit = 300;
const maxWords = 50;
const wordPattern = /^[\p{L}\p{N}][\p{L}\p{N} .'&+-]{0,39}$/u;
const tidy = (word) =>
  typeof word === "string" && wordPattern.test(word.trim().replace(/ +/g, " "))
    ? word.trim().replace(/ +/g, " ")
    : null;
function validWords(list) {
  return (
    Array.isArray(list) &&
    list.length <= maxWords &&
    list.every((word) => tidy(word) !== null)
  );
}
function hintFor({ base = "", words = [], apps = [] } = {}) {
  const person = Array.isArray(words) ? words : [];
  if (!person.some((word) => tidy(word) !== null)) return base;
  const seen = new Set();
  let hint = base;
  let count = 0;
  for (const word of [...person, ...(Array.isArray(apps) ? apps : [])]) {
    const clean = tidy(word);
    if (clean === null || seen.has(clean.toLowerCase())) continue;
    seen.add(clean.toLowerCase());
    const next = hint + (count ? ", " : hint ? " " : "") + clean;
    if (next.length + 1 > hintLimit) break;
    hint = next;
    count++;
  }
  return count ? hint + "." : base;
}
function programs(platform) {
  return platform === "win32"
    ? ["whisper-server.exe", "whisper-server-compat.exe"]
    : ["whisper-server"];
}
const files = (platform, file = model) => [
  ...programs(platform),
  file,
  "LICENSE",
];
const illegalInstruction = 0xc000001d;

function freePort() {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

// Runs a packaged server for as long as Aether is open. It starts on first
// use, and a later request restarts it if it has stopped.
class PackagedServer {
  constructor(
    dir,
    {
      platform = process.platform,
      list = programs(platform),
      spawn = childProcess.spawn,
      request = fetch,
      timeout = 60000,
    } = {},
  ) {
    Object.assign(this, { dir, platform, spawn, request, timeout });
    this.programs = list;
  }
  // The folder it runs in.
  folder() {
    return this.dir;
  }
  // Resolves to the address of a server that has already proved it works.
  start() {
    if (this.closed) return Promise.reject(Error("Aether is closing."));
    // A process that was told to stop is dead, even if Windows hasn't said so
    // yet. Never hand out its address.
    if (this.url && this.child?.killed) this.url = null;
    if (this.url) return Promise.resolve(this.url);
    this.starting ??= this.launch().finally(() => (this.starting = null));
    return this.starting;
  }
  async launch() {
    let failure;
    for (let attempt = 0; attempt < 3 && !this.closed; attempt++) {
      try {
        return await this.open(this.programs[0]);
      } catch (error) {
        failure = error;
        // It already had a full minute. Don't keep someone waiting for three.
        if (error.name === "TimeoutError") break;
        // This PC can't run the faster build. Stay on the compatible one.
        if (error.code === illegalInstruction && this.programs.length > 1)
          this.programs = this.programs.slice(1);
      }
    }
    throw failure ?? Error("Aether is closing.");
  }
  async open(program) {
    const port = await freePort();
    if (this.closed) throw Error("Aether is closing.");
    // Web pages can send requests to a local port, so the path is a secret.
    const path = "/" + randomBytes(16).toString("hex");
    const url = "http://127.0.0.1:" + port + path;
    const child = this.spawn(join(this.dir, program), this.args(port, path), {
      cwd: this.folder(),
      windowsHide: true,
      // The server exits when this pipe closes, even if Aether crashes.
      stdio: ["pipe", "ignore", "ignore"],
    });
    this.child = child;
    const controller = new AbortController();
    const exited = new Promise((_, reject) => {
      const end = (error) => {
        if (this.child === child) this.child = this.url = null;
        reject(error);
        controller.abort();
      };
      child.once("error", end);
      child.once("exit", (code) =>
        end(
          Object.assign(Error(program + " exited with " + code + "."), {
            code,
          }),
        ),
      );
    });
    exited.catch(() => {});
    child.stdin?.on("error", () => {});
    try {
      await Promise.race([exited, this.check(url, controller.signal)]);
    } catch (error) {
      // A crash can break the connection before its exit code arrives. Wait a
      // moment for the code, since it decides which build to try next.
      let cause = error;
      if (this.child === child && error.name !== "TimeoutError")
        await Promise.race([
          exited.catch((exit) => (cause = exit)),
          delay(500, undefined, { signal: controller.signal }).catch(() => {}),
        ]);
      controller.abort();
      child.kill();
      if (this.child === child) this.child = null;
      throw cause;
    }
    if (this.child !== child) throw Error("The server stopped.");
    return (this.url = url);
  }
  async check(url, stopped) {
    const signal = AbortSignal.any([
      stopped,
      AbortSignal.timeout(this.timeout),
    ]);
    const options = { redirect: "error", signal };
    for (;;) {
      const res = await this.request(url + "/health", options).catch(() => {});
      signal.throwIfAborted();
      if (res?.ok && (await res.json().catch(() => {}))?.status === "ok") break;
      await delay(50, undefined, { signal }).catch(() =>
        signal.throwIfAborted(),
      );
    }
    await this.warm(url, options);
  }
  close() {
    this.closed = true;
    this.url = null;
    this.child?.stdin?.end();
    this.child?.kill();
    this.child = null;
  }
}

class WhisperServer extends PackagedServer {
  constructor(dir, { speechModel, file, words, apps, ...options } = {}) {
    super(dir, options);
    // The person's own words (a function, so a change in Settings applies at
    // once) and Aether's app names. See hintFor.
    this.words = typeof words === "function" ? words : () => words ?? [];
    this.apps = Array.isArray(apps) ? apps : [];
    // `file` is for scripts/voice-measure.js only: a plain name in this folder
    // that isn't pinned. Aether itself passes `speechModel`.
    if (file !== undefined) {
      if (
        typeof file !== "string" ||
        file !== basename(file) ||
        /[\\/:]/.test(file)
      )
        throw Error("The model must be a plain file name.");
      this.model = file;
    } else this.model = modelFor(speechModel).file;
  }
  // The prompt for one clip: `base` as it is, unless the person has added
  // words. App names never turn it on alone.
  hint(base = "") {
    return hintFor({ base, words: this.words(), apps: this.apps });
  }
  available() {
    return files(this.platform, this.model).every((name) =>
      existsSync(join(this.dir, name)),
    );
  }
  args(port, path) {
    // Use a relative model path. The server can't open one that contains
    // characters outside the Windows code page, like some account names.
    return [
      ["--host", "127.0.0.1", "--port", String(port)],
      ["--request-path", path, "--model", this.model],
    ].flat();
  }
  async warm(url, options) {
    // Transcribe silence once. This loads the graphics code on a Mac and finds
    // an unsupported processor on Windows before anyone speaks.
    const form = new FormData();
    const silence = wave(Buffer.alloc(32000), 16000).split(",")[1];
    form.append(
      "file",
      new Blob([Buffer.from(silence, "base64")], { type: "audio/wav" }),
      "silence.wav",
    );
    form.append("response_format", "json");
    const res = await this.request(url + "/inference", {
      ...options,
      method: "POST",
      body: form,
    });
    if (!res.ok) throw Error("Whisper returned " + res.status + ".");
    await res.arrayBuffer();
  }
}
module.exports = {
  PackagedServer,
  WhisperServer,
  files,
  programs,
  model,
  modelDigest,
  models,
  defaultModel,
  modelFor,
  listModels,
  hintFor,
  hintLimit,
  validWords,
};
