import { createAudioPlayer, setAudioModeAsync } from 'expo-audio';

// Sound is a garnish, never a dependency.
//
// Every entry point here is wrapped so that a missing asset, a denied audio
// session, or a platform quirk degrades to silence instead of throwing into
// the game loop. `ready` stays false and playback calls become no-ops — the
// game keeps running exactly as it would with sound on.

const SOURCES = {
  whoosh: require('../../assets/sfx/whoosh.wav'),
  splat: require('../../assets/sfx/splat.wav'),
  explosion: require('../../assets/sfx/explosion.wav'),
  combo: require('../../assets/sfx/combo.wav'),
  miss: require('../../assets/sfx/miss.wav'),
};

// A single player can't overlap with itself, and slices routinely land a few
// milliseconds apart during a combo. Each sound gets a small round-robin pool.
const POOL_SIZE = { whoosh: 3, splat: 3, explosion: 1, combo: 2, miss: 2 };

const pools = {};
const cursors = {};
let ready = false;
let muted = false;

export function initSfx() {
  if (ready) return;

  try {
    // Play through the silent switch on iOS; a muted ringer shouldn't kill
    // game audio. Fire-and-forget — failure here doesn't block loading.
    setAudioModeAsync({
      playsInSilentMode: true,
      shouldPlayInBackground: false,
    }).catch(() => {});
  } catch {
    /* older/newer signature mismatch is not fatal */
  }

  let loadedAny = false;
  for (const [name, source] of Object.entries(SOURCES)) {
    const count = POOL_SIZE[name] ?? 1;
    const players = [];
    for (let i = 0; i < count; i++) {
      try {
        const player = createAudioPlayer(source);
        player.volume = name === 'explosion' ? 0.9 : 0.65;
        players.push(player);
        loadedAny = true;
      } catch {
        // Skip this player; the pool may still have working entries.
      }
    }
    pools[name] = players;
    cursors[name] = 0;
  }

  // Only claim readiness if at least one player actually constructed.
  ready = loadedAny;
}

export function play(name) {
  if (!ready || muted) return;

  const pool = pools[name];
  if (!pool || pool.length === 0) return;

  try {
    const idx = cursors[name] % pool.length;
    cursors[name] = idx + 1;
    const player = pool[idx];

    // Rewind before replaying: a player parked at the end of its clip would
    // otherwise stay silent.
    player.seekTo(0)?.catch?.(() => {});
    player.play();
  } catch {
    /* a failed sound must never interrupt a slice */
  }
}

export function setMuted(value) {
  muted = value;
}

export function isMuted() {
  return muted;
}

export function isReady() {
  return ready;
}

export function releaseSfx() {
  for (const pool of Object.values(pools)) {
    for (const player of pool) {
      try {
        player.remove();
      } catch {
        /* ignore */
      }
    }
  }
  ready = false;
}
