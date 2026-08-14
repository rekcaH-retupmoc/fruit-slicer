// Every knob that affects how the game feels.

export const EMOJIS = ['🦆', '🚽', '🍩', '💩', '🧻', '📎', '🥴', '🐸', '🍌'];
export const BOMB = '💣';
// Bomb is appended so a slot's emoji is addressable by a single index, which
// is all a worklet can hand back across the UI/JS bridge.
export const ALL_GLYPHS = [...EMOJIS, BOMB];
export const BOMB_INDEX = ALL_GLYPHS.length - 1;

export const STARTING_LIVES = 3;

// --- pool sizes -------------------------------------------------------------
// Entities are pre-allocated: React renders a fixed number of Views once, and
// the frame loop only moves them. Nothing mounts or unmounts during play.
export const MAX_OBJECTS = 10;
export const MAX_HALVES = MAX_OBJECTS * 2; // halves[2i], halves[2i+1] belong to object i
export const MAX_PARTICLES = 40;
export const TRAIL_POINTS = 12;

// --- physics ----------------------------------------------------------------
// Expressed against screen height so the arc feels the same on every device.
export const GRAVITY_RATIO = 1.9;
export const APEX_MIN = 0.42;
export const APEX_MAX = 0.78;

export const OBJECT_SIZE_RATIO = 0.15;
export const OBJECT_SIZE_MIN = 54;
export const OBJECT_SIZE_MAX = 104;

/**
 * Object size depends only on the viewport, so it's constant for a whole round.
 * Both the physics worklet and the renderer call this, which lets every
 * animated style stick to transform/opacity — no animated width or fontSize.
 */
export function computeObjectSize(width, height) {
  'worklet';
  return Math.max(
    OBJECT_SIZE_MIN,
    Math.min(OBJECT_SIZE_MAX, Math.min(width, height) * OBJECT_SIZE_RATIO),
  );
}

// Flattened palette so a worklet can address a colour with one integer.
export const FLAT_SPLAT = [
  '#ffd166', '#ffb703', '#fff3b0',
  '#e8f1f8', '#b8d8ee', '#ffffff',
  '#ff8fcf', '#ffd6ec', '#a0522d',
  '#8b5a2b', '#a9703b', '#5c3a1a',
  '#ffffff', '#f0f0f0', '#dcdcdc',
  '#c9d6e0', '#9fb3c8', '#eef3f7',
  '#ffe066', '#ffd43b', '#ffec99',
  '#6ee7a8', '#34d399', '#a7f3d0',
  '#ffe066', '#fcd34d', '#fff9db',
  '#ff5b3a', '#ffb703', '#fff3b0',
];

export const PARTICLE_BASE = 14; // px; particles scale from this fixed box

// A swipe only cuts while the finger is genuinely moving, so resting a finger
// on the screen can't farm points.
export const MIN_SLICE_SPEED = 320; // px/s

// --- juice ------------------------------------------------------------------
export const PARTICLES_PER_SLICE = 10;
export const PARTICLE_LIFE = [0.35, 0.8];
export const TRAIL_LIFETIME = 0.22;

export const SHAKE_PER_COMBO = 3.4;
export const SHAKE_MAX = 30;
export const SHAKE_DECAY = 5.5;

export const COMBO_MIN = 2;

// --- difficulty -------------------------------------------------------------
export const DIFFICULTY = {
  spawnIntervalStart: 1.45,
  spawnIntervalFloor: 0.52,
  spawnIntervalHalfLife: 42,

  // Fractional: the remainder is the chance of one bonus object, so 1.35 means
  // "always 1, plus a 35% chance of a 2nd". Starting above 1 is what makes
  // combos possible in the opening seconds.
  waveSizeStart: 1.35,
  waveSizeMax: 4.4,
  secondsPerExtraObject: 20,

  bombChanceStart: 0.04,
  bombChanceCap: 0.19,
  bombChanceHalfLife: 55,
};

export const STORAGE_KEY = '@slice_frenzy:best';

// Splatter palette per glyph, so a sliced 🍌 sprays yellow and a 🐸 sprays green.
export const SPLAT_COLORS = [
  ['#ffd166', '#ffb703', '#fff3b0'], // 🦆
  ['#e8f1f8', '#b8d8ee', '#ffffff'], // 🚽
  ['#ff8fcf', '#ffd6ec', '#a0522d'], // 🍩
  ['#8b5a2b', '#a9703b', '#5c3a1a'], // 💩
  ['#ffffff', '#f0f0f0', '#dcdcdc'], // 🧻
  ['#c9d6e0', '#9fb3c8', '#eef3f7'], // 📎
  ['#ffe066', '#ffd43b', '#ffec99'], // 🥴
  ['#6ee7a8', '#34d399', '#a7f3d0'], // 🐸
  ['#ffe066', '#fcd34d', '#fff9db'], // 🍌
  ['#ff5b3a', '#ffb703', '#fff3b0'], // 💣
];
