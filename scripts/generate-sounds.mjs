/**
 * Generates the game's sound effects as small 16-bit mono WAV files in public/sounds.
 * Synthesised from scratch (no third-party audio licences to worry about).
 *   node scripts/generate-sounds.mjs
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

const RATE = 22050;
const OUT = path.join(process.cwd(), "public", "sounds");
mkdirSync(OUT, { recursive: true });

const NOTE = (n) => 440 * Math.pow(2, (n - 69) / 12); // MIDI → Hz

function tone({ freq, dur, type = "sine", vol = 0.5, attack = 0.005, release = 0.08, slide = 0 }) {
  const n = Math.floor(RATE * dur);
  const out = new Float32Array(n);
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const t = i / RATE;
    const f = freq + slide * (t / dur);
    phase += (2 * Math.PI * f) / RATE;
    let s;
    switch (type) {
      case "square": s = Math.sign(Math.sin(phase)) * 0.6; break;
      case "triangle": s = (2 / Math.PI) * Math.asin(Math.sin(phase)); break;
      case "saw": s = 2 * ((phase / (2 * Math.PI)) % 1) - 1; break;
      default: s = Math.sin(phase);
    }
    const env = Math.min(1, t / attack) * Math.min(1, (dur - t) / release);
    out[i] = s * vol * Math.max(0, env);
  }
  return out;
}

function seq(parts, gap = 0) {
  const g = new Float32Array(Math.floor(RATE * gap));
  const all = parts.flatMap((p, i) => (i < parts.length - 1 ? [p, g] : [p]));
  const len = all.reduce((a, b) => a + b.length, 0);
  const out = new Float32Array(len);
  let o = 0;
  for (const a of all) { out.set(a, o); o += a.length; }
  return out;
}

function mix(...tracks) {
  const len = Math.max(...tracks.map((t) => t.length));
  const out = new Float32Array(len);
  for (const t of tracks) for (let i = 0; i < t.length; i++) out[i] += t[i];
  for (let i = 0; i < len; i++) out[i] = Math.max(-1, Math.min(1, out[i]));
  return out;
}

function wav(samples) {
  const buffer = Buffer.alloc(44 + samples.length * 2);
  buffer.write("RIFF", 0); buffer.writeUInt32LE(36 + samples.length * 2, 4); buffer.write("WAVE", 8);
  buffer.write("fmt ", 12); buffer.writeUInt32LE(16, 16); buffer.writeUInt16LE(1, 20); buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(RATE, 24); buffer.writeUInt32LE(RATE * 2, 28); buffer.writeUInt16LE(2, 32); buffer.writeUInt16LE(16, 34);
  buffer.write("data", 36); buffer.writeUInt32LE(samples.length * 2, 40);
  samples.forEach((s, i) => buffer.writeInt16LE(Math.round(s * 32767), 44 + i * 2));
  return buffer;
}

const sounds = {
  join: seq([tone({ freq: NOTE(72), dur: 0.09, type: "triangle" }), tone({ freq: NOTE(79), dur: 0.16, type: "triangle" })], 0.02),
  tick: tone({ freq: 1200, dur: 0.05, type: "square", vol: 0.25, release: 0.03 }),
  countdown: tone({ freq: NOTE(76), dur: 0.18, type: "triangle", vol: 0.45 }),
  go: tone({ freq: NOTE(84), dur: 0.35, type: "triangle", vol: 0.5 }),
  correct: seq([tone({ freq: NOTE(76), dur: 0.08, type: "square", vol: 0.3 }), tone({ freq: NOTE(83), dur: 0.2, type: "square", vol: 0.3 })], 0.01),
  wrong: tone({ freq: 220, dur: 0.35, type: "saw", vol: 0.3, slide: -90 }),
  tap: tone({ freq: NOTE(88), dur: 0.05, type: "sine", vol: 0.35, release: 0.03 }),
  timeup: seq([tone({ freq: NOTE(67), dur: 0.12, type: "square", vol: 0.3 }), tone({ freq: NOTE(60), dur: 0.3, type: "square", vol: 0.3 })], 0.03),
  question: mix(
    seq([tone({ freq: NOTE(67), dur: 0.1, type: "triangle" }), tone({ freq: NOTE(71), dur: 0.1, type: "triangle" }), tone({ freq: NOTE(74), dur: 0.22, type: "triangle" })], 0.01),
  ),
  reveal: seq([60, 64, 67, 72].map((n) => tone({ freq: NOTE(n), dur: 0.09, type: "triangle", vol: 0.4 })), 0.0),
  leaderboard: seq([72, 67, 72, 76].map((n, i) => tone({ freq: NOTE(n), dur: i === 3 ? 0.3 : 0.1, type: "square", vol: 0.22 })), 0.02),
  winner: seq(
    [
      mix(tone({ freq: NOTE(72), dur: 0.16, type: "square", vol: 0.25 }), tone({ freq: NOTE(76), dur: 0.16, type: "triangle", vol: 0.3 })),
      mix(tone({ freq: NOTE(76), dur: 0.16, type: "square", vol: 0.25 }), tone({ freq: NOTE(79), dur: 0.16, type: "triangle", vol: 0.3 })),
      mix(tone({ freq: NOTE(79), dur: 0.16, type: "square", vol: 0.25 }), tone({ freq: NOTE(84), dur: 0.16, type: "triangle", vol: 0.3 })),
      mix(tone({ freq: NOTE(84), dur: 0.6, type: "square", vol: 0.25 }), tone({ freq: NOTE(88), dur: 0.6, type: "triangle", vol: 0.3 })),
    ],
    0.04,
  ),
  ...Object.fromEntries(
    ["red", "blue", "green", "yellow", "purple", "orange"].map((c, i) => [
      `pad-${c}`,
      tone({ freq: NOTE([64, 67, 71, 74, 76, 79][i]), dur: 0.28, type: "triangle", vol: 0.4 }),
    ]),
  ),
};

for (const [name, samples] of Object.entries(sounds)) {
  writeFileSync(path.join(OUT, `${name}.wav`), wav(samples));
}
console.log(`Generated ${Object.keys(sounds).length} sounds in ${OUT}`);
