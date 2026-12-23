const fs = require("node:fs");
const path = require("node:path");
const { tr: fill } = require("./i18n");
// Aether has no releases of its own yet, so by default nothing is checked
// and nothing is sent. Checks need both a repository ("owner/name") and the
// publisher names that Aether's Windows certificate carries (D9, D10).
const day = 24 * 60 * 60 * 1000;
const versionPattern = /^(0|[1-9]\d{0,7})\.(0|[1-9]\d{0,7})\.(0|[1-9]\d{0,7})$/;
// Opensky's publisher. An Aether update is never checked against it.
const upstreamPublisher = "Monstar Lab Pte Ltd";

// electron-updater skips the Windows signature check when the packaged
// app-update.yml has no publisherName (NsisUpdater.verifySignature), so
// Aether never downloads without a publisher list of its own.
function publishers(value) {
  const list = typeof value === "string" ? [value] : value;
  if (!Array.isArray(list) || !list.length) return null;
  const names = [];
  for (const name of list) {
    if (typeof name !== "string" || !name.trim()) return null;
    if (name.trim().toLowerCase() === upstreamPublisher.toLowerCase())
      return null;
    names.push(name.trim());
  }
  return names;
}

// The publishers that electron-updater will verify against on Windows
// must be exactly Aether's own. Anything else, including a missing or
// unreadable list, stops the download before it starts.
async function checkPublishers(engine, expected) {
  let packaged;
  try {
    packaged = (await engine.configOnDisk.value).publisherName;
  } catch {
    throw Error("The update configuration cannot be read.");
  }
  // Compared as sets of exact, case-sensitive names, in both directions, so
  // a repeated name can't stand in for a missing one.
  const found = new Set(publishers(packaged) || []);
  const wanted = new Set(publishers(expected) || []);
  if (
    !found.size ||
    found.size !== wanted.size ||
    [...wanted].some((name) => !found.has(name)) ||
    [...found].some((name) => !wanted.has(name))
  )
    throw Error("The update publisher does not match Aether's.");
}

function newer(a, b) {
  const before = b.split(".").map(Number);
  const after = a.split(".").map(Number);
  for (let i = 0; i < 3; i++)
    if (after[i] !== before[i]) return after[i] > before[i];
  return false;
}

// The newest release can target just one OS. Never offer a prerelease,
// downgrade, differently named asset, or a URL supplied by the renderer.
function findUpdate(releases, current, platform, arch) {
  if (!Array.isArray(releases) || !versionPattern.test(current))
    throw Error("Unexpected release data.");
  let best;
  for (const release of releases) {
    if (
      !release ||
      typeof release !== "object" ||
      release.draft ||
      release.prerelease ||
      typeof release.tag_name !== "string" ||
      !release.tag_name.startsWith("v") ||
      !Array.isArray(release.assets)
    )
      continue;
    const version = release.tag_name.slice(1);
    if (
      !versionPattern.test(version) ||
      !newer(version, best?.version ?? current)
    )
      continue;
    const assets = new Set(
      release.assets
        .filter((a) => a?.state === "uploaded" && typeof a.name === "string")
        .map((a) => a.name),
    );
    const target = {
      darwin: ["mac-" + arch + ".zip", "latest-mac.yml"],
      win32: ["win-" + arch + "-Setup.exe", "latest.yml"],
      linux: [
        "linux-" + arch + ".AppImage",
        arch === "x64" ? "latest-linux.yml" : "latest-linux-" + arch + ".yml",
      ],
    }[platform];
    if (!target) continue;
    const prefix = "Aether-" + version + "-";
    const file = prefix + target[0];
    const manual =
      platform === "linux"
        ? prefix + "linux-" + arch + ".tar.gz"
        : platform === "darwin"
          ? prefix + "mac-" + arch + ".dmg"
          : file;
    if (!assets.has(file) && !assets.has(manual)) continue;
    best = {
      version,
      file,
      automatic: assets.has(file) && assets.has(target[1]),
    };
  }
  return best;
}

function verifyManifest(info, target) {
  if (
    info?.version !== target.version ||
    !Array.isArray(info.files) ||
    !info.files.some((f) => f?.url === target.file) ||
    info.files.some(
      (f) =>
        !f ||
        ![target.file, target.file.replace(/\.zip$/, ".dmg")].includes(f.url) ||
        typeof f.sha512 !== "string" ||
        !/^[a-zA-Z0-9+/]{86}==$/.test(f.sha512),
    )
  )
    throw Error("The update manifest does not match the release.");
}

// Can this copy replace itself? Not from a disk image, an unpacked archive or
// a folder Aether can’t write to. Those get a link to the new version.
function installsItself({
  platform = process.platform,
  execPath = process.execPath,
  env = process.env,
  exists = fs.existsSync,
  writable = (folder) => {
    try {
      fs.accessSync(folder, fs.constants.W_OK);
      return true;
    } catch {
      return false;
    }
  },
} = {}) {
  if (platform === "darwin")
    return !/^\/Volumes\/|\/AppTranslocation\//.test(execPath);
  if (platform === "win32")
    return exists(path.join(path.dirname(execPath), "Uninstall Aether.exe"));
  return !!env.APPIMAGE && writable(path.dirname(env.APPIMAGE));
}

class Updates {
  constructor({
    tr = fill,
    app,
    ask,
    shell,
    busy,
    beforeRestart,
    request = fetch,
    platform = process.platform,
    arch = process.arch,
    progress = () => {},
    offered = () => {},
    installs = installsItself,
    engine = () => require("electron-updater").autoUpdater,
    repository = null,
    publisher = null,
  }) {
    Object.assign(this, {
      tr,
      app,
      ask,
      shell,
      busy,
      beforeRestart,
      request,
      platform,
      arch,
      engine,
      progress,
      offered,
      installs,
    });
    this.offer = null;
    // Whether the last look, since Aether started, found nothing newer.
    this.newest = false;
    this.current = app.getVersion();
    this.repository =
      typeof repository === "string" && /^[\w.-]+\/[\w.-]+$/.test(repository)
        ? repository
        : null;
    this.publisher = publishers(publisher);
    this.github = "https://github.com/" + this.repository + "/releases";
    this.catalog =
      "https://api.github.com/repos/" +
      this.repository +
      "/releases?per_page=30";
  }
  // A release feed counts only with a publisher to verify its downloads.
  get on() {
    return !!this.repository && !!this.publisher;
  }
  // Only a saved “on” starts the daily check. Until Aether has said that it
  // asks GitHub, nothing is sent.
  schedule(choice) {
    this.close();
    this.enabled = choice === true && this.app.isPackaged && this.on;
    if (this.updater) this.updater.autoInstallOnAppQuit = this.enabled;
    if (!this.enabled) return;
    this.launchTimer = setTimeout(() => this.check(false), 30000);
    this.timer = setInterval(() => this.check(false), day);
    this.launchTimer.unref();
    this.timer.unref();
  }
  // Quitting stops the timers. A downloaded update still installs.
  close() {
    clearTimeout(this.launchTimer);
    clearInterval(this.timer);
  }
  // With no release feed there's nothing to tell, so the notice that names
  // GitHub never appears.
  shouldTell(choice) {
    return this.on && typeof choice !== "boolean" && this.app.isPackaged;
  }
  // What the bar can mention when it has nothing else to say.
  propose(update) {
    this.offer = update;
    this.offered();
  }
  later() {
    this.offer = null;
  }
  page(update = this.offer) {
    if (!this.on) return;
    return this.shell.openExternal(
      this.github + (update ? "/tag/v" + update.version : ""),
    );
  }
  async latest() {
    const response = await this.request(this.catalog, {
      headers: {
        Accept: "application/vnd.github+json",
        "User-Agent": "Aether-update-check",
      },
      redirect: "error",
      signal: AbortSignal.timeout(12000),
    });
    if (!response.ok) throw Error("Cannot reach GitHub Releases.");
    return findUpdate(
      await response.json(),
      this.current,
      this.platform,
      this.arch,
    );
  }
  async confirm(title, text, action) {
    const accepted = await this.ask({
      title,
      text,
      action: action && this.tr(action),
    });
    return !!action && accepted === true;
  }
  // A daily check is quiet: it downloads the update and leaves an offer.
  // Someone who asks while that runs joins it instead of starting another.
  async check(manual = true) {
    // Without a release feed, say so instead of asking anyone.
    if (!this.on) {
      if (manual)
        await this.confirm(
          this.tr("Updates are off"),
          this.tr(
            "Aether doesn’t check for updates yet. It will once it has its own releases.",
          ),
        );
      return;
    }
    if (this.checking) {
      if (!manual || !this.quiet) return;
      this.quiet = false;
      if (!this.getting) return this.progress(this.tr("Checking for updates…"));
      this.report(0);
      if (this.percent) this.report(this.percent);
      return;
    }
    this.checking = true;
    this.newest = false;
    this.quiet = !manual;
    if (manual) this.progress(this.tr("Checking for updates…"));
    try {
      const update = this.ready || (await this.latest());
      this.newest = !update;
      if (this.quiet) {
        if (!update || !this.enabled) return;
        if (!this.ready) {
          if (!update.automatic || !this.installs())
            return this.propose(update);
          await this.download(update);
          if (this.quiet && !this.enabled) return;
          this.ready = update;
        }
        if (this.quiet) return this.propose(update);
      }
      // This answer replaces an offer that’s still waiting.
      this.offer = null;
      if (!update) {
        await this.confirm(
          this.tr("Aether is up to date"),
          this.tr(
            "You’re running {version}. No newer compatible download is available.",
            { version: this.current },
          ),
        );
        return;
      }
      if (!this.ready) {
        const canInstall =
          this.app.isPackaged &&
          update.automatic &&
          (this.platform !== "linux" || !!process.env.APPIMAGE);
        const accept = await this.confirm(
          this.tr("Aether {version} is available", {
            version: update.version,
          }),
          this.tr(
            canInstall
              ? "Current version {version}. Download the update now? You’ll choose when to restart."
              : "Current version {version}. Open the release page to update this installation manually.",
            { version: this.current },
          ),
          canInstall ? "Download update" : "View release",
        );
        if (!accept) return;
        if (!canInstall) return await this.page(update);
        await this.download(update);
        this.ready = update;
      }
      if (this.busy())
        return await this.confirm(
          this.tr("Update downloaded"),
          this.tr(
            "Stop what Aether is doing, then check for updates again to restart.",
          ),
        );
      if (
        await this.confirm(
          this.tr("Aether {version} is ready", { version: update.version }),
          this.tr("It restarts in a few seconds and keeps your settings."),
          "Restart",
        )
      ) {
        // An updater error can clear the download while the dialog is open.
        if (this.ready !== update) return;
        await this.restart();
      }
    } catch {
      if (!this.quiet) await this.failure();
    } finally {
      this.checking = false;
      this.getting = null;
      this.progress("");
    }
  }
  // Only a press on Restart gets here. The offer may be older than the task.
  async restart() {
    if (!this.ready) return;
    if (this.busy())
      return await this.confirm(
        this.tr("A session is active"),
        this.tr("Stop the session before restarting."),
      );
    this.quiet = false;
    this.beforeRestart();
    this.updater.quitAndInstall();
  }
  async failure() {
    if (
      await this.confirm(
        this.tr("Couldn’t complete the update"),
        this.tr("Check your connection or download a release from GitHub."),
        "View releases",
      )
    )
      await this.page(null);
  }
  report(percent) {
    this.percent = percent;
    const text = this.tr("Getting Aether {version}", {
      version: this.getting,
    });
    if (this.quiet) this.progress(text);
    else this.progress(text, percent);
  }
  async download(update) {
    if (!this.on) throw Error("Updates are off.");
    if (!this.updater) {
      const engine = (this.updater = this.engine());
      engine.autoDownload = false;
      engine.autoInstallOnAppQuit = !!this.enabled;
      engine.allowDowngrade = false;
      engine.allowPrerelease = false;
      engine.disableDifferentialDownload = true;
      engine.on("download-progress", (info) => {
        const percent = info?.percent;
        if (typeof percent !== "number" || !Number.isFinite(percent)) return;
        this.report(Math.max(0, Math.min(100, Math.round(percent))));
      });
      // Squirrel can still reject the signature after quitAndInstall is called.
      engine.on("error", () => {
        if (!this.ready) return;
        this.ready = null;
        if (this.offer) this.propose(null);
        if (!this.quiet) this.failure().catch(() => {});
      });
    }
    const engine = this.updater;
    engine.setFeedURL({
      provider: "generic",
      url: this.github + "/download/v" + update.version + "/",
      useMultipleRangeRequest: false,
    });
    const check = await engine.checkForUpdates();
    if (!check?.isUpdateAvailable) throw Error("Update unavailable");
    verifyManifest(check.updateInfo, update);
    if (this.platform === "win32")
      await checkPublishers(engine, this.publisher);
    this.getting = update.version;
    this.report(0);
    await engine.downloadUpdate();
    this.progress("");
  }
}
module.exports = {
  findUpdate,
  installsItself,
  verifyManifest,
  publishers,
  checkPublishers,
  Updates,
};
