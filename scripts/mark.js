// Draws the glass bead (assets/icon.svg) as the PNGs the app packages:
// assets/icon.png (1024) and assets/tray.png (36). Run: node scripts/mark.js
const fs = require("node:fs");
const path = require("node:path");
const { Resvg } = require("@resvg/resvg-js");

const root = path.join(__dirname, "..");
const svg = fs.readFileSync(path.join(root, "assets", "icon.svg"), "utf8");
for (const [file, size] of [
  ["icon.png", 1024],
  ["tray.png", 36],
]) {
  const png = new Resvg(svg, { fitTo: { mode: "width", value: size } })
    .render()
    .asPng();
  fs.writeFileSync(path.join(root, "assets", file), png);
  console.log(`assets/${file} ${size}x${size}`);
}
