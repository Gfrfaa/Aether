// Draws the synthetic pictures scripts/sight-check.js sends, from page.html
// and clip.html in this folder. Only needed after changing one of those:
//   node scripts/start.js scripts/sight-check/draw.js
// It draws its own hidden window, never the screen.
const { app, BrowserWindow } = require("electron");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const profile = fs.mkdtempSync(path.join(os.tmpdir(), "sight-check-"));
app.setPath("userData", profile);
app.commandLine.appendSwitch("force-device-scale-factor", "1");
app.commandLine.appendSwitch("force-color-profile", "srgb");
app.on("window-all-closed", () => {});

const file = (name) => path.join(__dirname, name);
async function draw(source, search, name, width, height) {
  const window = new BrowserWindow({
    width,
    height,
    useContentSize: true,
    show: false,
    webPreferences: { offscreen: true, sandbox: true },
  });
  // A new window is cut to the display; a resized one isn't.
  window.setContentSize(width, height);
  await window.loadFile(file(source), { search });
  await new Promise((resolve) => setTimeout(resolve, 500));
  const image = await window.webContents.capturePage();
  const size = image.getSize();
  if (size.width !== width || size.height !== height)
    throw Error(`${name} came out ${size.width}x${size.height}`);
  // The JPEG quality Aether sends a screen with (app/frames.js).
  fs.writeFileSync(file(name), image.toJPEG(78));
  const words = await window.webContents.executeJavaScript(
    "document.body.innerText",
  );
  window.destroy();
  return words;
}

app.whenReady().then(async () => {
  try {
    const words = await draw("page.html", "", "page.jpg", 1440, 810);
    fs.writeFileSync(file("page.txt"), words.replace(/\n\s*\n/g, "\n") + "\n");
    for (const n of [2, 3])
      await draw("clip.html", `?${n}`, `sheet-${n}x${n}.jpg`, 1920, 1080);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
  try {
    fs.rmSync(profile, { recursive: true, force: true });
  } catch {
    // Still in use; it is in the temp folder and holds nothing.
  }
  app.exit(process.exitCode);
});
