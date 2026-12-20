// The voice shape: a mountain ridge that rises with the real microphone level.
const hash = (n) => {
  const s = Math.sin(n * 127.1) * 43758.5453;
  return s - Math.floor(s);
};
const noise = (x) => {
  const i = Math.floor(x);
  const f = x - i;
  const u = f * f * (3 - 2 * f);
  return hash(i) * (1 - u) + hash(i + 1) * u;
};
function ridge(x, seed) {
  let value = 0;
  let size = 0.56;
  let rate = 1;
  for (let octave = 0; octave < 6; octave++) {
    value +=
      size * (1 - Math.abs(2 * noise(x * rate + seed + octave * 17) - 1));
    size *= 0.46;
    rate *= 2.07;
  }
  return value;
}
// The level wave: two layers of liquid in the glass. A flat line is silence;
// its height is the real microphone level. Still when motion is reduced.
function drawWave(canvas, level, time) {
  const ratio = Math.min(2, devicePixelRatio) || 1;
  const { clientWidth: width, clientHeight: height } = canvas;
  if (!width) return;
  if (
    canvas.width !== Math.round(width * ratio) ||
    canvas.height !== Math.round(height * ratio)
  ) {
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
  }
  const context = canvas.getContext("2d");
  const style = getComputedStyle(canvas);
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  context.clearRect(0, 0, width, height);
  const amplitude = 1.5 + level * (height * 0.6);
  const base = height * 0.8;
  for (const [name, alpha, line, pace, shift] of [
    ["--color-text", 0.14, 0, 0.7, 2],
    ["--color-iris", 0.36, 1.2, 1, 0],
  ]) {
    const top = new Path2D();
    for (let x = 0; x <= width; x += 2) {
      const edge = Math.sin((Math.PI * x) / width) ** 0.6;
      const wobble =
        0.55 + 0.45 * Math.sin(x / (width / 7) / pace + time / 380 + shift);
      const y = base - edge * amplitude * wobble;
      if (x) top.lineTo(x, y);
      else top.moveTo(x, y);
    }
    const body = new Path2D(top);
    body.lineTo(width, height);
    body.lineTo(0, height);
    body.closePath();
    const color = style.getPropertyValue(name);
    context.globalAlpha = alpha;
    context.fillStyle = color;
    context.fill(body);
    if (line) {
      context.globalAlpha = 1;
      context.strokeStyle = color;
      context.lineWidth = line;
      context.stroke(top);
    }
  }
  context.globalAlpha = 1;
}
// Draws only while the canvas is on screen and something moves. With reduced
// motion the shape holds still and is drawn again only when the level changes.
class Wave {
  constructor(canvas) {
    this.canvas = canvas;
    this.level = this.target = 0;
    this.still = matchMedia("(prefers-reduced-motion: reduce)");
  }
  set(level) {
    this.target = Math.max(0, Math.min(1, level));
    if (this.on && !this.frame) this.schedule();
  }
  schedule() {
    this.frame = requestAnimationFrame((time) => {
      this.frame = null;
      this.level += (this.target - this.level) * 0.22;
      const settled = Math.abs(this.target - this.level) < 0.002;
      if (settled) this.level = this.target;
      drawWave(this.canvas, this.level, this.still.matches ? 0 : time);
      if (!this.still.matches || !settled) this.schedule();
    });
  }
  start() {
    if (this.on) return;
    this.on = true;
    this.schedule();
  }
  stop() {
    this.on = false;
    cancelAnimationFrame(this.frame);
    this.frame = null;
    this.level = this.target = 0;
  }
}
// Speech sits between about -50 and -15 dB. Map that range to the ridge.
function loudness(bytes) {
  const samples = new Int16Array(bytes.buffer ?? bytes);
  let power = 0;
  for (const sample of samples) power += sample * sample;
  const db = 10 * Math.log10(power / samples.length / 2 ** 30 + 1e-9);
  return Math.max(0, Math.min(1, (db + 52) / 36));
}
if (typeof module !== "undefined") module.exports = { loudness, ridge };
