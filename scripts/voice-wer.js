// Word error rate for scripts/voice-measure.js. Pure: no files, no network.
// Reference and heard text are normalised the same way before they're compared.

const zeroWidth = /[\u200b-\u200d\u2060\ufeff]/gu;
const nukta = /\u093c/gu;
const apostrophes = /['’‘`´]/gu;
const notWord = /[^\p{L}\p{M}\p{N}]+/gu;

// Devanagari digits become ASCII digits so 12 and १२ match.
function digits(text) {
  return text.replace(/[\u0966-\u096f]/gu, (d) =>
    String(d.codePointAt(0) - 0x966),
  );
}
// Lower case, composed (NFC), no punctuation (including the danda), no
// zero-width joiners and no nukta, so a precomposed ज़ equals ज + nukta. Script
// is never converted: Hinglish written in Latin letters stays Latin.
function normalise(text) {
  return digits(
    String(text)
      .normalize("NFD")
      .replace(nukta, "")
      .replace(zeroWidth, "")
      .normalize("NFC")
      .toLowerCase()
      .replace(apostrophes, ""),
  )
    .replace(notWord, " ")
    .trim();
}
const words = (text) => normalise(text).split(" ").filter(Boolean);

// Counts the fewest substitutions, deletions and insertions that turn the
// reference into what was heard.
function wordErrors(reference, heard) {
  const r = words(reference);
  const h = words(heard);
  let previous = Array.from({ length: h.length + 1 }, (_, j) => ({
    cost: j,
    s: 0,
    d: 0,
    i: j,
  }));
  for (let i = 1; i <= r.length; i++) {
    const row = [{ cost: i, s: 0, d: i, i: 0 }];
    for (let j = 1; j <= h.length; j++) {
      const diagonal = previous[j - 1];
      const choices = [
        r[i - 1] === h[j - 1]
          ? diagonal
          : { ...diagonal, cost: diagonal.cost + 1, s: diagonal.s + 1 },
        { ...previous[j], cost: previous[j].cost + 1, d: previous[j].d + 1 },
        { ...row[j - 1], cost: row[j - 1].cost + 1, i: row[j - 1].i + 1 },
      ];
      row.push(choices.reduce((a, b) => (b.cost < a.cost ? b : a)));
    }
    previous = row;
  }
  const { cost, s, d, i } = previous[h.length];
  return {
    substitutions: s,
    deletions: d,
    insertions: i,
    errors: cost,
    words: r.length,
    rate: r.length ? cost / r.length : null,
  };
}

// Rows are { language, model, errors, words, ms }. Errors are added over all
// the words of a language and model, so a long clip counts for more.
function summarise(rows) {
  const groups = new Map();
  for (const row of rows) {
    const key = row.language + "\n" + row.model;
    const g = groups.get(key) ?? {
      language: row.language,
      model: row.model,
      clips: 0,
      words: 0,
      errors: 0,
      totalMs: 0,
      maxMs: 0,
    };
    g.clips++;
    g.words += row.words;
    g.errors += row.errors;
    g.totalMs += row.ms;
    g.maxMs = Math.max(g.maxMs, row.ms);
    groups.set(key, g);
  }
  return [...groups.values()].map(({ totalMs, ...g }) => ({
    ...g,
    rate: g.words ? g.errors / g.words : null,
    meanMs: Math.round(totalMs / g.clips),
  }));
}

const percent = (rate) =>
  rate === null ? "n/a" : Math.round(rate * 1000) / 10 + "%";
// A plain table. It states numbers and nothing about what they mean.
function table(summary) {
  const head = ["language", "model", "clips", "words", "WER", "mean", "max"];
  const body = summary.map((g) => [
    g.language,
    g.model,
    String(g.clips),
    String(g.words),
    percent(g.rate),
    g.meanMs + " ms",
    g.maxMs + " ms",
  ]);
  const width = head.map((_, c) =>
    Math.max(...[head, ...body].map((row) => row[c].length)),
  );
  const line = (row) => row.map((cell, c) => cell.padEnd(width[c])).join("  ");
  return [line(head), ...body.map(line)].join("\n");
}

// The speech server is sent what the bar sends: 16 kHz, mono, 16-bit WAV.
// Returns a reason the file can't be used, or null.
function checkWav(data) {
  if (
    data.length < 12 ||
    data.toString("latin1", 0, 4) !== "RIFF" ||
    data.toString("latin1", 8, 12) !== "WAVE"
  )
    return "Not a WAV file.";
  // Find the fmt chunk, skipping any LIST or other chunk before it.
  let at = 12;
  while (
    at + 8 <= data.length &&
    data.toString("latin1", at, at + 4) !== "fmt "
  )
    at += 8 + data.readUInt32LE(at + 4) + (data.readUInt32LE(at + 4) % 2);
  if (at + 24 > data.length) return "Not a WAV file.";
  const f = at + 8;
  if (data.readUInt16LE(f) !== 1) return "Not plain PCM WAV.";
  if (data.readUInt16LE(f + 2) !== 1) return "Not mono.";
  if (data.readUInt32LE(f + 4) !== 16000) return "Not 16000 Hz.";
  if (data.readUInt16LE(f + 14) !== 16) return "Not 16-bit.";
  return null;
}
module.exports = { normalise, words, wordErrors, summarise, table, checkWav };
