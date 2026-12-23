// Every message into the main process says which window sent it. Only that
// window's own top frame counts: never a frame inside it, never another
// window that happens to share the preload.
function fromWindow(event, win) {
  return (
    !!win &&
    !win.isDestroyed() &&
    !!event &&
    event.sender === win.webContents &&
    event.senderFrame === win.webContents.mainFrame
  );
}

// Twenty milliseconds of 24 kHz mono PCM16 is 960 bytes. Anything far larger
// is not microphone audio from the bar.
const maxAudioBytes = 64 * 1024;
function isAudio(value) {
  return (
    (value instanceof Uint8Array || value instanceof ArrayBuffer) &&
    value.byteLength > 0 &&
    value.byteLength <= maxAudioBytes
  );
}
function isRequestId(value) {
  return Number.isSafeInteger(value) && value > 0;
}
// A capture result is an image data URL, a screen recording or nothing; an
// error is short text.
const maxRecordingBytes = 512 * 1024 * 1024;
function isMediaResult(value, error) {
  const okValue =
    value === null ||
    value === undefined ||
    value === "" ||
    (typeof value === "string" && value.startsWith("data:image/")) ||
    ((value instanceof ArrayBuffer || value instanceof Uint8Array) &&
      value.byteLength <= maxRecordingBytes);
  const okError =
    error === undefined ||
    error === null ||
    (typeof error === "string" && error.length <= 500);
  return okValue && okError;
}

module.exports = {
  fromWindow,
  isAudio,
  isRequestId,
  isMediaResult,
  maxAudioBytes,
};
