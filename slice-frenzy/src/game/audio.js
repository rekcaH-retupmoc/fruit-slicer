// Web Audio sound effects, synthesized on the fly (no asset files).
//
// Hard rule: audio is a garnish, never a dependency. Every public function
// swallows its own errors, so a locked-down AudioContext, an autoplay policy,
// or an outright missing Web Audio implementation degrades to silence instead
// of taking the game down with it.

let ctx = null;
let master = null;
let broken = false; // once we fail hard, stop retrying every frame
let muted = false;

function ensureContext() {
  if (broken) return null;
  if (ctx) return ctx;

  try {
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) {
      broken = true;
      return null;
    }
    ctx = new AudioCtor();
    master = ctx.createGain();
    master.gain.value = 0.32;
    master.connect(ctx.destination);
    return ctx;
  } catch {
    broken = true;
    return null;
  }
}

/**
 * Wake the audio context. Browsers only allow this from inside a user gesture,
 * so call it from the PLAY button / first touch.
 */
export function unlockAudio() {
  try {
    const c = ensureContext();
    if (!c) return;
    if (c.state === 'suspended') c.resume().catch(() => {});
  } catch {
    /* silence is an acceptable outcome */
  }
}

export function setMuted(value) {
  muted = value;
  try {
    if (master) master.gain.value = muted ? 0 : 0.32;
  } catch {
    /* ignore */
  }
}

export function isMuted() {
  return muted;
}

/** Short burst of white noise, reused as the raw material for most effects. */
function makeNoiseBuffer(c, seconds) {
  const frames = Math.max(1, Math.floor(c.sampleRate * seconds));
  const buffer = c.createBuffer(1, frames, c.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < frames; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  return buffer;
}

/**
 * Airy whoosh — noise through a bandpass that sweeps downward, like a blade
 * cutting air. Pitch rises slightly with combo count so chained slices climb.
 */
export function playWhoosh(comboIndex = 0) {
  try {
    const c = ensureContext();
    if (!c || muted) return;

    const now = c.currentTime;
    const duration = 0.18;

    const src = c.createBufferSource();
    src.buffer = makeNoiseBuffer(c, duration);

    const band = c.createBiquadFilter();
    band.type = 'bandpass';
    band.Q.value = 1.4;

    // Each extra slice in a combo lifts the sweep, giving an ascending run.
    const startFreq = 1800 + Math.min(comboIndex, 6) * 320;
    band.frequency.setValueAtTime(startFreq, now);
    band.frequency.exponentialRampToValueAtTime(420, now + duration);

    const gain = c.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.5, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(band).connect(gain).connect(master);
    src.start(now);
    src.stop(now + duration + 0.02);
  } catch {
    /* ignore */
  }
}

/** Wet splat — a lowpassed noise slap over a short pitch-dropping thump. */
export function playSplat() {
  try {
    const c = ensureContext();
    if (!c || muted) return;

    const now = c.currentTime;
    const duration = 0.24;

    const src = c.createBufferSource();
    src.buffer = makeNoiseBuffer(c, duration);

    const low = c.createBiquadFilter();
    low.type = 'lowpass';
    low.frequency.setValueAtTime(1400, now);
    low.frequency.exponentialRampToValueAtTime(220, now + duration);

    const noiseGain = c.createGain();
    noiseGain.gain.setValueAtTime(0.45, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(low).connect(noiseGain).connect(master);
    src.start(now);
    src.stop(now + duration + 0.02);

    // Body: a quick downward sine gives the splat some weight.
    const osc = c.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(210, now);
    osc.frequency.exponentialRampToValueAtTime(60, now + 0.16);

    const oscGain = c.createGain();
    oscGain.gain.setValueAtTime(0.32, now);
    oscGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);

    osc.connect(oscGain).connect(master);
    osc.start(now);
    osc.stop(now + 0.2);
  } catch {
    /* ignore */
  }
}

/** Big filtered blast for the bomb. */
export function playExplosion() {
  try {
    const c = ensureContext();
    if (!c || muted) return;

    const now = c.currentTime;
    const duration = 0.85;

    const src = c.createBufferSource();
    src.buffer = makeNoiseBuffer(c, duration);

    const low = c.createBiquadFilter();
    low.type = 'lowpass';
    low.frequency.setValueAtTime(900, now);
    low.frequency.exponentialRampToValueAtTime(90, now + duration);

    const gain = c.createGain();
    gain.gain.setValueAtTime(0.9, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(low).connect(gain).connect(master);
    src.start(now);
    src.stop(now + duration + 0.02);

    const osc = c.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(120, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 0.55);

    const oscGain = c.createGain();
    oscGain.gain.setValueAtTime(0.55, now);
    oscGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.6);

    osc.connect(oscGain).connect(master);
    osc.start(now);
    osc.stop(now + 0.62);
  } catch {
    /* ignore */
  }
}

/** Sad little descending blip when an object escapes off the bottom. */
export function playMiss() {
  try {
    const c = ensureContext();
    if (!c || muted) return;

    const now = c.currentTime;
    const osc = c.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(150, now + 0.22);

    const gain = c.createGain();
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);

    osc.connect(gain).connect(master);
    osc.start(now);
    osc.stop(now + 0.26);
  } catch {
    /* ignore */
  }
}

/** Rising arpeggio for a chunky combo. */
export function playComboChime(size) {
  try {
    const c = ensureContext();
    if (!c || muted) return;

    const now = c.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    const count = Math.min(notes.length, Math.max(2, size));

    for (let i = 0; i < count; i++) {
      const at = now + i * 0.055;
      const osc = c.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(notes[i], at);

      const gain = c.createGain();
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(0.22, at + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.24);

      osc.connect(gain).connect(master);
      osc.start(at);
      osc.stop(at + 0.26);
    }
  } catch {
    /* ignore */
  }
}
