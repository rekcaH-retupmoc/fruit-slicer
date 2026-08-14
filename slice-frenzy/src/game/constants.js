// Central tuning knobs. Everything that affects "feel" lives here so it can be
// tweaked without digging through the engine.

// The silly cast. Bombs are handled separately (see BOMB).
export const EMOJIS = ['🦆', '🚽', '🍩', '💩', '🧻', '📎', '🥴', '🐸', '🍌'];

export const BOMB = '💣';

export const STARTING_LIVES = 3;

// Physics are expressed as fractions of the viewport height so the game feels
// identical on a tall phone and a wide laptop.
export const GRAVITY_RATIO = 1.9; // px/s^2, multiplied by viewport height
export const APEX_MIN = 0.45; // lowest apex a throw can reach (fraction of height)
export const APEX_MAX = 0.82; // highest apex a throw can reach

// Object size, as a fraction of the smaller viewport edge, clamped to sane px.
export const SIZE_RATIO = 0.13;
export const SIZE_MIN = 46;
export const SIZE_MAX = 104;

// A swipe only cuts if the pointer is actually moving. Prevents a resting
// finger or a slow drag from mowing everything down.
export const MIN_SLICE_SPEED = 320; // px/s

// Trail
export const TRAIL_LIFETIME = 0.22; // seconds a trail point stays visible
export const TRAIL_MAX_POINTS = 26;

// Combo popup
export const COMBO_MIN = 2; // smallest combo worth announcing
export const COMBO_POPUP_LIFETIME = 0.95;

// Screen shake
export const SHAKE_DECAY = 5.5; // higher = snappier recovery
export const SHAKE_PER_COMBO = 3.4; // px of shake added per object in a combo
export const SHAKE_MAX = 34;

// Particles
export const PARTICLES_PER_SLICE = 18;
export const PARTICLE_LIFETIME = [0.35, 0.85];

// Difficulty ramp. `t` is seconds survived.
export const DIFFICULTY = {
  // Seconds between waves, easing from start -> floor.
  spawnIntervalStart: 1.45,
  spawnIntervalFloor: 0.52,
  spawnIntervalHalfLife: 42, // seconds to close half the gap to the floor

  // How many objects come out at once. Fractional: the remainder is the
  // chance of one bonus object, so 1.3 means "always 1, plus 30% of a 2nd".
  // Starting above 1 is what makes combos possible in the opening seconds.
  waveSizeStart: 1.35,
  waveSizeMax: 4.4,
  secondsPerExtraObject: 20,

  // Bomb chance per spawned object, easing from start -> cap.
  bombChanceStart: 0.04,
  bombChanceCap: 0.19,
  bombChanceHalfLife: 55,
};

export const HIGH_SCORE_KEY = 'slice-frenzy:best';

// Splatter palettes, picked per emoji so a sliced 🍌 sprays yellow and a 🐸
// sprays green. Falls back to CONFETTI for anything unmapped.
export const SPLAT_COLORS = {
  '🦆': ['#ffd166', '#ffb703', '#fff3b0'],
  '🚽': ['#e8f1f8', '#b8d8ee', '#ffffff'],
  '🍩': ['#ff8fcf', '#ffd6ec', '#a0522d'],
  '💩': ['#8b5a2b', '#a9703b', '#5c3a1a'],
  '🧻': ['#ffffff', '#f0f0f0', '#dcdcdc'],
  '📎': ['#c9d6e0', '#9fb3c8', '#eef3f7'],
  '🥴': ['#ffe066', '#ffd43b', '#ffec99'],
  '🐸': ['#6ee7a8', '#34d399', '#a7f3d0'],
  '🍌': ['#ffe066', '#fcd34d', '#fff9db'],
};

export const CONFETTI = ['#ff595e', '#ffca3a', '#8ac926', '#1982c4', '#6a4c93'];
