// The private model that runs on this computer. Aether brings the program,
// and downloads the model once, when someone chooses it.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { PackagedServer } = require("./whisper");
const { download } = require("./download");

const program = (platform) =>
  platform === "win32" ? "llama-server.exe" : "llama-server";
const source =
  "https://huggingface.co/Qwen/Qwen3-VL-4B-Instruct-GGUF/resolve/1cd86afb9a95c410a6038ab3b40d8b578c892266/";
const model = {
  id: "qwen3-vl-4b",
  files: [
    {
      name: "Qwen3VL-4B-Instruct-Q4_K_M.gguf",
      size: 2497281664,
      digest:
        "66358cb18bb6b3b1b6675aa412c7a88ef01d228f481184d13668e5201c730a0a",
    },
    {
      name: "mmproj-Qwen3VL-4B-Instruct-F16.gguf",
      size: 836180256,
      digest:
        "256f3a43bd4205ffef48d6b92715e1e70b5b0e9aef06522584967513a9985331",
    },
  ],
};
const total = model.files.reduce((sum, file) => sum + file.size, 0);
const needs = { memory: 8, storage: 4 };

class ModelServer extends PackagedServer {
  constructor(dir, models, options = {}) {
    const { platform = process.platform } = options;
    super(dir, { timeout: 120000, ...options, list: [program(platform)] });
    this.models = models;
  }
  available() {
    return fs.existsSync(path.join(this.dir, this.programs[0]));
  }
  // The program runs from the models folder, so the paths stay relative. It
  // can't open one with characters outside the Windows code page.
  folder() {
    return this.models;
  }
  args(port, prefix) {
    return [
      ["--host", "127.0.0.1", "--port", String(port)],
      ["--api-prefix", prefix],
      ["--model", model.files[0].name, "--mmproj", model.files[1].name],
      ["--ctx-size", "8192", "--parallel", "1"],
      ["--offline", "--no-webui", "--jinja"],
    ].flat();
  }
  async warm() {}
}

// One download at a time, and one answer to “where are we”.
class OnDevice {
  constructor({
    programs,
    folder,
    changed = () => {},
    request,
    memory = os.totalmem(),
    server,
  }) {
    Object.assign(this, { folder, changed, request, memory });
    this.server = server || new ModelServer(programs, folder);
    this.phase = "idle";
    this.done = this.have();
  }
  file(name) {
    return path.join(this.folder, name);
  }
  size(name) {
    try {
      return fs.statSync(this.file(name)).size;
    } catch {
      return 0;
    }
  }
  have() {
    return model.files.reduce(
      (sum, { name }) => sum + (this.size(name) || this.size(name + ".part")),
      0,
    );
  }
  // A finished download was checked before it got its final name.
  complete() {
    return model.files.every(({ name, size }) => this.size(name) === size);
  }
  free() {
    let dir = this.folder;
    while (!fs.existsSync(dir) && path.dirname(dir) !== dir)
      dir = path.dirname(dir);
    try {
      const stat = fs.statfsSync(dir);
      return (stat.bavail * stat.bsize) / 1e9;
    } catch {
      return 0;
    }
  }
  state() {
    const ready = this.complete();
    return {
      supported: this.server.available(),
      // Sold as 8 GB, reported as slightly less or more.
      memory: Math.round(this.memory / 2 ** 30),
      storage: this.free(),
      needs,
      have: ready || !!this.job,
      state: ready ? "ready" : this.phase === "ready" ? "idle" : this.phase,
      done: ready ? total : this.done,
      total,
    };
  }
  report(phase) {
    this.phase = phase;
    this.changed(this.state());
  }
  download() {
    if (this.job || this.complete()) return;
    const controller = (this.controller = new AbortController());
    this.phase = "getting";
    let last = 0;
    this.job = (async () => {
      let before = 0;
      for (const item of model.files) {
        await download(
          { ...item, url: source + item.name },
          this.file(item.name),
          {
            signal: controller.signal,
            request: this.request,
            progress: (done, size) => {
              this.done = before + done;
              if (done === size) return this.report("checking");
              if (Date.now() - last < 250) return;
              last = Date.now();
              this.report("getting");
            },
          },
        );
        before += item.size;
      }
    })()
      .then(
        () => "ready",
        (error) => {
          this.done = this.have();
          return error.kind === "cancelled" ? "idle" : error.kind || "failed";
        },
      )
      .then((phase) => {
        this.job = null;
        this.report(phase);
      });
    return this.job;
  }
  cancel() {
    this.controller?.abort();
  }
  async start() {
    if (!this.server.available())
      throw Error("The local model isn’t part of this version of Aether.");
    if (this.job)
      throw Error("The local model is still downloading. Try again soon.");
    if (!this.complete())
      throw Error("The local model isn’t here yet. Download it in Settings.");
    return this.server.start().catch(() => {
      throw Error("The local model couldn’t start.");
    });
  }
  close() {
    this.cancel();
    this.server.close();
  }
}
module.exports = { OnDevice, ModelServer, model, program, total };
