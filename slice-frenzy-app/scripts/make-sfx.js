/* eslint-disable no-console */
// Generates the game's sound effects as small 16-bit PCM WAV files.
//
// expo-audio plays asset files — unlike the Web Audio API there's no runtime
// synthesis — so the waveforms are rendered here at build time and committed.
// Run with: node scripts/make-sfx.js

const fs = require('fs');
const path = require('path');

const RATE = 22050;
const OUT = path.join(__dirname, '..', 'assets', 'sfx');

/** Wrap a Float32 sample array (-1..1) in a mono 16-bit PCM WAV container. */
function toWav(samples) {
  const data = Buffer.alloc(samples.length * 2);
  for (let i = 0; i < samples.length; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    data.writeInt16LE(Math.round(clamped * 32767), i * 2);
  }

  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + data.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16); // PCM chunk size
  header.writeUInt16LE(1, 20); // format = PCM
  header.writeUInt16LE(1, 22); // channels = mono
  header.writeUInt32LE(RATE, 24);
  header.writeUInt32LE(RATE * 2, 28); // byte rate
  header.writeUInt16LE(2, 32); // block align
  header.writeUInt16LE(16, 34); // bits per sample
  header.write('data', 36);
  header.writeUInt32LE(data.length, 40);

  return Buffer.concat([header, data]);
}

const frames = (seconds) => Math.floor(RATE * seconds);

/** One-pole lowpass. cutoff is 0..1 (fraction of Nyquist), applied in place. */
function lowpass(buf, cutoffAt) {
  let prev = 0;
  for (let i = 0; i < buf.length; i++) {
    const a = Math.max(0.001, Math.min(1, cutoffAt(i / buf.length)));
    prev += a * (buf[i] - prev);
    buf[i] = prev;
  }
}

/** Crude bandpass: subtract a lowpassed copy to get the highs, then lowpass. */
function bandpass(buf, lowAt, highAt) {
  const low = Float32Array.from(buf);
  lowpass(low, lowAt);
  for (let i = 0; i < buf.length; i++) buf[i] -= low[i];
  lowpass(buf, highAt);
}

// --- whoosh: noise through a downward-sweeping bandpass ---------------------
function whoosh() {
  const n = frames(0.18);
  const buf = new Float32Array(n);
  for (let i = 0; i < n; i++) buf[i] = Math.random() * 2 - 1;

  // Sweep the passband down over the length of the sound, like a blade cutting air.
  bandpass(buf, (t) => 0.32 - 0.26 * t, (t) => 0.85 - 0.5 * t);

  for (let i = 0; i < n; i++) {
    const t = i / n;
    const env = Math.min(1, t * 14) * Math.pow(1 - t, 1.7);
    buf[i] *= env * 1.5;
  }
  return buf;
}

// --- splat: wet lowpassed noise slap over a short pitch-dropping thump ------
function splat() {
  const n = frames(0.24);
  const buf = new Float32Array(n);
  for (let i = 0; i < n; i++) buf[i] = Math.random() * 2 - 1;
  lowpass(buf, (t) => 0.5 - 0.44 * t);

  let phase = 0;
  for (let i = 0; i < n; i++) {
    const t = i / n;
    const env = Math.pow(1 - t, 2.2);
    const freq = 210 * Math.pow(60 / 210, t); // 210Hz -> 60Hz
    phase += (2 * Math.PI * freq) / RATE;
    buf[i] = buf[i] * env * 1.1 + Math.sin(phase) * env * 0.55;
  }
  return buf;
}

// --- explosion: big filtered blast with a long low tail --------------------
function explosion() {
  const n = frames(0.8);
  const buf = new Float32Array(n);
  for (let i = 0; i < n; i++) buf[i] = Math.random() * 2 - 1;
  lowpass(buf, (t) => 0.42 - 0.4 * t);

  let phase = 0;
  for (let i = 0; i < n; i++) {
    const t = i / n;
    const env = Math.pow(1 - t, 1.5);
    const freq = 120 * Math.pow(28 / 120, Math.min(1, t * 1.6));
    phase += (2 * Math.PI * freq) / RATE;
    buf[i] = buf[i] * env * 1.25 + Math.sin(phase) * env * 0.75;
  }
  return buf;
}

// --- combo: short rising arpeggio ------------------------------------------
function combo() {
  const notes = [523.25, 659.25, 783.99, 1046.5];
  const noteLen = 0.075;
  const n = frames(noteLen * notes.length + 0.18);
  const buf = new Float32Array(n);

  notes.forEach((freq, idx) => {
    const start = Math.floor(idx * noteLen * RATE);
    const len = frames(0.22);
    let phase = 0;
    for (let i = 0; i < len && start + i < n; i++) {
      const t = i / len;
      const env = Math.min(1, t * 20) * Math.pow(1 - t, 2.4);
      phase += (2 * Math.PI * freq) / RATE;
      // Triangle-ish tone from a couple of harmonics.
      const tone = Math.sin(phase) + 0.18 * Math.sin(phase * 3);
      buf[start + i] += tone * env * 0.3;
    }
  });
  return buf;
}

// --- miss: sad descending blip ---------------------------------------------
function miss() {
  const n = frames(0.24);
  const buf = new Float32Array(n);
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const t = i / n;
    const env = Math.pow(1 - t, 2);
    const freq = 420 * Math.pow(150 / 420, t);
    phase += (2 * Math.PI * freq) / RATE;
    buf[i] = Math.sign(Math.sin(phase)) * env * 0.22; // square wave
  }
  return buf;
}

const sounds = { whoosh, splat, explosion, combo, miss };

fs.mkdirSync(OUT, { recursive: true });
for (const [name, gen] of Object.entries(sounds)) {
  const file = path.join(OUT, `${name}.wav`);
  const wav = toWav(gen());
  fs.writeFileSync(file, wav);
  console.log(`wrote ${path.relative(process.cwd(), file)} (${(wav.length / 1024).toFixed(1)} KB)`);
}
