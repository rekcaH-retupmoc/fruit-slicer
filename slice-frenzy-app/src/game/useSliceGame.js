import { useCallback, useEffect, useRef, useState } from 'react';
import { Gesture } from 'react-native-gesture-handler';
import {
  runOnJS,
  useFrameCallback,
  useSharedValue,
} from 'react-native-reanimated';

import {
  APEX_MAX,
  APEX_MIN,
  BOMB_INDEX,
  COMBO_MIN,
  DIFFICULTY,
  EMOJIS,
  GRAVITY_RATIO,
  MAX_HALVES,
  MAX_OBJECTS,
  MAX_PARTICLES,
  MIN_SLICE_SPEED,
  OBJECT_SIZE_MAX,
  OBJECT_SIZE_MIN,
  OBJECT_SIZE_RATIO,
  PARTICLES_PER_SLICE,
  PARTICLE_LIFE,
  SHAKE_DECAY,
  SHAKE_MAX,
  SHAKE_PER_COMBO,
  STARTING_LIVES,
  TRAIL_POINTS,
} from './config';
import * as sfx from './sfx';

/**
 * Allocates `count` shared values. The count is a module constant, so hook
 * order is stable across renders even though these are created in a loop.
 */
function useScalars(count, initial = 0) {
  const values = [];
  for (let i = 0; i < count; i++) {
    // eslint-disable-next-line react-hooks/rules-of-hooks
    values.push(useSharedValue(initial));
  }
  return values;
}

/** Distance from point p to segment ab, and how far along ab the nearest point sits. */
function segmentDistance(px, py, ax, ay, bx, by) {
  'worklet';
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) {
    return { dist: Math.sqrt((px - ax) ** 2 + (py - ay) ** 2), t: 0 };
  }
  let t = ((px - ax) * dx + (py - ay) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  const cx = ax + t * dx;
  const cy = ay + t * dy;
  return { dist: Math.sqrt((px - cx) ** 2 + (py - cy) ** 2), t };
}

export function useSliceGame({ width, height, onGameOver }) {
  // --- React-visible state. Updated only on discrete events (a slice, a lost
  // --- life, a spawn) — never per frame.
  const [score, setScore] = useState(0);
  const [lives, setLives] = useState(STARTING_LIVES);
  const [glyphs, setGlyphs] = useState(() => new Array(MAX_OBJECTS).fill(0));
  const [comboText, setComboText] = useState('');

  const glyphsRef = useRef(glyphs);

  const setGlyphAt = useCallback((slot, glyphIndex) => {
    // Mutate through a ref-backed copy so rapid spawns in one frame don't
    // clobber each other via stale closure state.
    const next = glyphsRef.current.slice();
    next[slot] = glyphIndex;
    glyphsRef.current = next;
    setGlyphs(next);
  }, []);

  // --- object pool ----------------------------------------------------------
  const oX = useScalars(MAX_OBJECTS);
  const oY = useScalars(MAX_OBJECTS);
  const oVX = useScalars(MAX_OBJECTS);
  const oVY = useScalars(MAX_OBJECTS);
  const oRot = useScalars(MAX_OBJECTS);
  const oSpin = useScalars(MAX_OBJECTS);
  const oActive = useScalars(MAX_OBJECTS);
  const oBomb = useScalars(MAX_OBJECTS);
  const oSize = useScalars(MAX_OBJECTS, 70);
  const oDelay = useScalars(MAX_OBJECTS);
  // Mirrors the React `glyphs` state so worklets can pick the matching splatter
  // palette without a round trip to the JS thread.
  const oGlyph = useScalars(MAX_OBJECTS);

  // --- halves (2 per object slot: 2i and 2i+1) ------------------------------
  const hX = useScalars(MAX_HALVES);
  const hY = useScalars(MAX_HALVES);
  const hVX = useScalars(MAX_HALVES);
  const hVY = useScalars(MAX_HALVES);
  const hRot = useScalars(MAX_HALVES);
  const hSpin = useScalars(MAX_HALVES);
  const hActive = useScalars(MAX_HALVES);
  const hCut = useScalars(MAX_HALVES);
  const hSide = useScalars(MAX_HALVES);
  const hAlpha = useScalars(MAX_HALVES);
  const hSize = useScalars(MAX_HALVES, 70);

  // --- particles ------------------------------------------------------------
  const pX = useScalars(MAX_PARTICLES);
  const pY = useScalars(MAX_PARTICLES);
  const pVX = useScalars(MAX_PARTICLES);
  const pVY = useScalars(MAX_PARTICLES);
  const pLife = useScalars(MAX_PARTICLES);
  const pMaxLife = useScalars(MAX_PARTICLES, 1);
  const pActive = useScalars(MAX_PARTICLES);
  const pColor = useScalars(MAX_PARTICLES);
  const pSize = useScalars(MAX_PARTICLES, 6);

  // --- finger trail (ring buffer) -------------------------------------------
  const tX = useScalars(TRAIL_POINTS);
  const tY = useScalars(TRAIL_POINTS);
  const tAge = useScalars(TRAIL_POINTS, 999);
  const trailHead = useSharedValue(0);

  // --- global game state ----------------------------------------------------
  const elapsed = useSharedValue(0);
  const spawnTimer = useSharedValue(0.6);
  const running = useSharedValue(0);
  const livesSV = useSharedValue(STARTING_LIVES);
  const scoreSV = useSharedValue(0);
  const strokeCombo = useSharedValue(0);
  const bestCombo = useSharedValue(0);
  const shake = useSharedValue(0);
  const shakeX = useSharedValue(0);
  const shakeY = useSharedValue(0);
  const flash = useSharedValue(0);

  // combo popup
  const comboScale = useSharedValue(0);
  const comboOpacity = useSharedValue(0);
  const comboX = useSharedValue(0);
  const comboY = useSharedValue(0);

  // pan tracking
  const lastX = useSharedValue(0);
  const lastY = useSharedValue(0);
  const lastT = useSharedValue(0);
  const panning = useSharedValue(0);

  // Test seams. Both are inert in normal play (scale 1, spawning enabled) and
  // exist so a harness can park objects and swipe at them deterministically.
  const gravityScale = useSharedValue(1);
  const spawnPaused = useSharedValue(0);

  const widthSV = useSharedValue(width);
  const heightSV = useSharedValue(height);

  // Mirror the viewport into shared values from an effect. Writing to a shared
  // value during render is a Reanimated warning (and races the UI thread).
  useEffect(() => {
    widthSV.value = width;
    heightSV.value = height;
  }, [width, height, widthSV, heightSV]);

  // --- JS-thread bridges (called from worklets, all low-frequency) ----------
  const pushScore = useCallback((value) => setScore(value), []);
  const pushLives = useCallback((value) => setLives(value), []);
  const pushCombo = useCallback((value) => setComboText(value), []);
  const playSound = useCallback((name) => sfx.play(name), []);

  const finishGame = useCallback(
    (finalScore, combo, reason) => {
      onGameOver?.({ score: finalScore, bestCombo: combo, reason });
    },
    [onGameOver],
  );

  // -------------------------------------------------------------------------
  // Frame loop. Runs entirely on the UI thread; React is untouched except for
  // the discrete runOnJS calls below.
  // -------------------------------------------------------------------------
  const frame = useFrameCallback((info) => {
    'worklet';
    if (running.value === 0) return;

    // Clamp dt so a stall (backgrounding, GC pause) can't teleport objects
    // through the play area.
    const dt = Math.min(0.05, (info.timeSincePreviousFrame ?? 16) / 1000);
    if (dt <= 0) return;

    const W = widthSV.value;
    const H = heightSV.value;
    const g = GRAVITY_RATIO * H * gravityScale.value;

    elapsed.value += dt;

    // ---- difficulty curves (exponential easings toward a target) ----
    const d = DIFFICULTY;
    const decay = Math.pow(0.5, elapsed.value / d.spawnIntervalHalfLife);
    const interval =
      d.spawnIntervalFloor + (d.spawnIntervalStart - d.spawnIntervalFloor) * decay;

    // ---- spawning ----
    spawnTimer.value -= dt;
    if (spawnTimer.value <= 0 && spawnPaused.value === 0) {
      spawnTimer.value = interval * (0.85 + Math.random() * 0.3);

      const rawWave = Math.min(
        d.waveSizeMax,
        d.waveSizeStart + elapsed.value / d.secondsPerExtraObject,
      );
      const base = Math.floor(rawWave);
      const waveCount = base + (Math.random() < rawWave - base ? 1 : 0);

      const bombDecay = Math.pow(0.5, elapsed.value / d.bombChanceHalfLife);
      const bombChance =
        d.bombChanceCap + (d.bombChanceStart - d.bombChanceCap) * bombDecay;

      let spawned = 0;
      for (let i = 0; i < MAX_OBJECTS && spawned < waveCount; i++) {
        if (oActive[i].value === 1) continue;
        // Don't reuse a slot whose halves are still on screen — they share the
        // slot's glyph and would visibly change mid-flight.
        if (hActive[i * 2].value === 1 || hActive[i * 2 + 1].value === 1) continue;

        const size = Math.max(
          OBJECT_SIZE_MIN,
          Math.min(OBJECT_SIZE_MAX, Math.min(W, H) * OBJECT_SIZE_RATIO),
        );
        const apex = (APEX_MIN + Math.random() * (APEX_MAX - APEX_MIN)) * H;
        const vy = -Math.sqrt(2 * g * apex);
        const x = size + Math.random() * Math.max(1, W - size * 2);
        const timeAloft = (2 * Math.abs(vy)) / g;
        const target = W * 0.2 + Math.random() * W * 0.6;
        const vx = ((target - x) / timeAloft) * (0.7 + Math.random() * 0.6);

        const isBomb = Math.random() < bombChance;

        oX[i].value = x;
        oY[i].value = H + size * 0.6;
        oVX[i].value = vx;
        oVY[i].value = vy;
        oRot[i].value = Math.random() * Math.PI * 2;
        oSpin[i].value = -2.2 + Math.random() * 4.4;
        oSize[i].value = size;
        oBomb[i].value = isBomb ? 1 : 0;
        oDelay[i].value = spawned * (Math.random() * 0.18);
        oActive[i].value = 1;

        const glyphIndex = isBomb
          ? BOMB_INDEX
          : Math.floor(Math.random() * EMOJIS.length);
        oGlyph[i].value = glyphIndex;
        runOnJS(setGlyphAt)(i, glyphIndex);

        spawned += 1;
      }
    }

    // ---- objects ----
    let livesLost = 0;
    for (let i = 0; i < MAX_OBJECTS; i++) {
      if (oActive[i].value === 0) continue;

      if (oDelay[i].value > 0) {
        oDelay[i].value -= dt;
        continue;
      }

      oVY[i].value += g * dt;
      oX[i].value += oVX[i].value * dt;
      oY[i].value += oVY[i].value * dt;
      oRot[i].value += oSpin[i].value * dt;

      // Escaped off the bottom: only counts once it's actually falling.
      if (oVY[i].value > 0 && oY[i].value - oSize[i].value > H) {
        oActive[i].value = 0;
        if (oBomb[i].value === 0) livesLost += 1;
      } else if (oX[i].value < -W * 0.5 || oX[i].value > W * 1.5) {
        oActive[i].value = 0;
      }
    }

    if (livesLost > 0) {
      livesSV.value = Math.max(0, livesSV.value - livesLost);
      shake.value = Math.min(SHAKE_MAX, shake.value + 10);
      runOnJS(pushLives)(livesSV.value);
      runOnJS(playSound)('miss');

      if (livesSV.value <= 0) {
        running.value = 0;
        runOnJS(finishGame)(scoreSV.value, bestCombo.value, 'out-of-lives');
      }
    }

    // ---- halves ----
    for (let i = 0; i < MAX_HALVES; i++) {
      if (hActive[i].value === 0) continue;

      hVY[i].value += g * dt;
      hX[i].value += hVX[i].value * dt;
      hY[i].value += hVY[i].value * dt;
      hRot[i].value += hSpin[i].value * dt;

      // Dissolve near the bottom instead of popping out of existence.
      if (hY[i].value > H * 0.86) {
        hAlpha[i].value = Math.max(0, hAlpha[i].value - dt * 1.6);
      }
      if (hY[i].value - hSize[i].value > H || hAlpha[i].value <= 0) {
        hActive[i].value = 0;
        hAlpha[i].value = 0;
      }
    }

    // ---- particles ----
    const pg = g * 0.45; // particles feel lighter than objects
    for (let i = 0; i < MAX_PARTICLES; i++) {
      if (pActive[i].value === 0) continue;

      pLife[i].value -= dt;
      if (pLife[i].value <= 0) {
        pActive[i].value = 0;
        continue;
      }
      pVY[i].value += pg * dt;
      pVX[i].value *= 0.985;
      pX[i].value += pVX[i].value * dt;
      pY[i].value += pVY[i].value * dt;
    }

    // ---- trail ages out ----
    for (let i = 0; i < TRAIL_POINTS; i++) {
      tAge[i].value += dt;
    }

    // ---- screen shake ----
    if (shake.value > 0.4) {
      shake.value -= shake.value * SHAKE_DECAY * dt;
      shakeX.value = (Math.random() * 2 - 1) * shake.value;
      shakeY.value = (Math.random() * 2 - 1) * shake.value;
    } else if (shake.value !== 0) {
      shake.value = 0;
      shakeX.value = 0;
      shakeY.value = 0;
    }

    if (flash.value > 0) {
      flash.value = Math.max(0, flash.value - dt * 2.2);
    }

    // ---- combo popup decay ----
    if (comboOpacity.value > 0) {
      comboOpacity.value = Math.max(0, comboOpacity.value - dt * 1.15);
      comboScale.value += (1 - comboScale.value) * Math.min(1, dt * 9);
    }
  });

  // -------------------------------------------------------------------------
  // Slicing — runs inside the pan worklet on the UI thread.
  // -------------------------------------------------------------------------
  const pan = Gesture.Pan()
    .minDistance(0)
    .onBegin((e) => {
      'worklet';
      panning.value = 1;
      strokeCombo.value = 0;
      lastX.value = e.x;
      lastY.value = e.y;
      lastT.value = Date.now();

      // Seed the trail at the touch point so the ribbon starts immediately.
      for (let i = 0; i < TRAIL_POINTS; i++) {
        tAge[i].value = 999;
      }
      trailHead.value = 0;
    })
    .onUpdate((e) => {
      'worklet';
      if (running.value === 0) return;

      const now = Date.now();
      const dtMs = Math.max(1, now - lastT.value);
      const ax = lastX.value;
      const ay = lastY.value;
      const bx = e.x;
      const by = e.y;

      const dist = Math.sqrt((bx - ax) ** 2 + (by - ay) ** 2);
      const speed = dist / (dtMs / 1000);

      // Push the point into the trail ring buffer.
      const head = trailHead.value % TRAIL_POINTS;
      tX[head].value = bx;
      tY[head].value = by;
      tAge[head].value = 0;
      trailHead.value = head + 1;

      lastX.value = bx;
      lastY.value = by;
      lastT.value = now;

      if (speed < MIN_SLICE_SPEED) return;

      const angle = Math.atan2(by - ay, bx - ax);
      const H = heightSV.value;

      for (let i = 0; i < MAX_OBJECTS; i++) {
        if (oActive[i].value === 0 || oDelay[i].value > 0) continue;

        const radius = oSize[i].value * 0.5;
        const res = segmentDistance(oX[i].value, oY[i].value, ax, ay, bx, by);
        if (res.dist > radius) continue;

        const hitX = ax + (bx - ax) * res.t;
        const hitY = ay + (by - ay) * res.t;

        const isBomb = oBomb[i].value === 1;
        oActive[i].value = 0;

        // ---- particle burst (shared by both outcomes) ----
        const glyphIdx = oGlyph[i].value;
        const burst = isBomb ? MAX_PARTICLES : PARTICLES_PER_SLICE;
        let emitted = 0;
        for (let p = 0; p < MAX_PARTICLES && emitted < burst; p++) {
          if (pActive[p].value === 1) continue;

          const spread = -1.5 + Math.random() * 3;
          const dir = isBomb
            ? Math.random() * Math.PI * 2
            : angle + Math.PI / 2 + spread + (Math.random() < 0.5 ? Math.PI : 0);
          const speedP = isBomb
            ? 120 + Math.random() * 600
            : 90 + Math.random() * 370;
          const life =
            PARTICLE_LIFE[0] + Math.random() * (PARTICLE_LIFE[1] - PARTICLE_LIFE[0]);

          pX[p].value = hitX;
          pY[p].value = hitY;
          pVX[p].value = Math.cos(dir) * speedP;
          pVY[p].value = Math.sin(dir) * speedP;
          pLife[p].value = life;
          pMaxLife[p].value = life;
          pSize[p].value = 3 + Math.random() * (isBomb ? 10 : 6);
          // Colour index into the flattened per-glyph palette.
          pColor[p].value = glyphIdx * 3 + Math.floor(Math.random() * 3);
          pActive[p].value = 1;
          emitted += 1;
        }

        if (isBomb) {
          shake.value = SHAKE_MAX;
          flash.value = 1;
          running.value = 0;
          runOnJS(playSound)('explosion');
          runOnJS(finishGame)(scoreSV.value, bestCombo.value, 'bomb');
          return;
        }

        // ---- scoring: the nth object in one stroke is worth n ----
        strokeCombo.value += 1;
        if (strokeCombo.value > bestCombo.value) {
          bestCombo.value = strokeCombo.value;
        }
        scoreSV.value += strokeCombo.value;
        shake.value = Math.min(
          SHAKE_MAX,
          shake.value + SHAKE_PER_COMBO * strokeCombo.value,
        );

        // ---- split into two halves ----
        const localCut = angle - oRot[i].value;
        const px = -Math.sin(angle);
        const py = Math.cos(angle);
        const push = 90 + Math.random() * 80;
        const along = 20 + Math.random() * 50;

        for (let s = 0; s < 2; s++) {
          const side = s === 0 ? 1 : -1;
          const hi = i * 2 + s;
          hX[hi].value = oX[i].value;
          hY[hi].value = oY[i].value;
          hVX[hi].value = oVX[i].value + px * push * side + Math.cos(angle) * along;
          hVY[hi].value = oVY[i].value + py * push * side + Math.sin(angle) * along;
          hRot[hi].value = oRot[i].value;
          hSpin[hi].value = oSpin[i].value + (-5 + Math.random() * 10) * side;
          hCut[hi].value = localCut;
          hSide[hi].value = side;
          hSize[hi].value = oSize[i].value;
          hAlpha[hi].value = 1;
          hActive[hi].value = 1;
        }

        runOnJS(pushScore)(scoreSV.value);
        runOnJS(playSound)('whoosh');
        runOnJS(playSound)('splat');

        if (strokeCombo.value >= COMBO_MIN) {
          comboX.value = Math.max(100, Math.min(widthSV.value - 100, hitX));
          comboY.value = Math.max(90, Math.min(H - 140, hitY));
          comboScale.value = 0.4; // pops out, then eases to 1 in the frame loop
          comboOpacity.value = 1;
          runOnJS(pushCombo)(`${strokeCombo.value}x COMBO!`);
          runOnJS(playSound)('combo');
        }
      }
    })
    .onFinalize(() => {
      'worklet';
      panning.value = 0;
      strokeCombo.value = 0;
    });

  // -------------------------------------------------------------------------
  const reset = useCallback(() => {
    for (let i = 0; i < MAX_OBJECTS; i++) {
      oActive[i].value = 0;
      oDelay[i].value = 0;
    }
    for (let i = 0; i < MAX_HALVES; i++) {
      hActive[i].value = 0;
      hAlpha[i].value = 0;
    }
    for (let i = 0; i < MAX_PARTICLES; i++) pActive[i].value = 0;
    for (let i = 0; i < TRAIL_POINTS; i++) tAge[i].value = 999;

    elapsed.value = 0;
    spawnTimer.value = 0.6;
    livesSV.value = STARTING_LIVES;
    scoreSV.value = 0;
    strokeCombo.value = 0;
    bestCombo.value = 0;
    shake.value = 0;
    shakeX.value = 0;
    shakeY.value = 0;
    flash.value = 0;
    comboOpacity.value = 0;
    comboScale.value = 0;

    setScore(0);
    setLives(STARTING_LIVES);
    setComboText('');
    running.value = 1;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const stop = useCallback(() => {
    running.value = 0;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Dev-only test handle. Lets a harness park objects and swipe at them
  // deterministically instead of hoping a blind swipe intersects something.
  // __DEV__ is false in release bundles, so this never ships.
  useEffect(() => {
    if (!__DEV__) return undefined;

    globalThis.__sliceFrenzy = {
      /** Freeze the world and place `specs` = [{x, y, bomb?, glyph?}]. */
      park(specs) {
        spawnPaused.value = 1;
        gravityScale.value = 0;
        for (let i = 0; i < MAX_OBJECTS; i++) oActive[i].value = 0;
        for (let i = 0; i < MAX_HALVES; i++) hActive[i].value = 0;

        specs.forEach((spec, i) => {
          if (i >= MAX_OBJECTS) return;
          oX[i].value = spec.x;
          oY[i].value = spec.y;
          oVX[i].value = 0;
          oVY[i].value = 0;
          oRot[i].value = 0;
          oSpin[i].value = 0;
          oDelay[i].value = 0;
          oSize[i].value = spec.size ?? 70;
          oBomb[i].value = spec.bomb ? 1 : 0;
          oGlyph[i].value = spec.bomb ? BOMB_INDEX : (spec.glyph ?? i % EMOJIS.length);
          oActive[i].value = 1;
          setGlyphAt(i, oGlyph[i].value);
        });
      },
      state() {
        return {
          score: scoreSV.value,
          lives: livesSV.value,
          bestCombo: bestCombo.value,
          activeObjects: oActive.filter((s) => s.value === 1).length,
          activeHalves: hActive.filter((s) => s.value === 1).length,
          activeParticles: pActive.filter((s) => s.value === 1).length,
          shake: Math.round(shake.value * 10) / 10,
          comboOpacity: Math.round(comboOpacity.value * 100) / 100,
          running: running.value,
        };
      },
    };

    return () => {
      delete globalThis.__sliceFrenzy;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return {
    // state for React
    score,
    lives,
    glyphs,
    comboText,

    // control
    reset,
    stop,
    pan,
    frame,

    // pools, for the renderer
    objects: { oX, oY, oRot, oActive, oSize, oBomb, oDelay },
    halves: { hX, hY, hRot, hActive, hCut, hSide, hAlpha, hSize },
    particles: { pX, pY, pLife, pMaxLife, pActive, pColor, pSize },
    trail: { tX, tY, tAge },

    // effects
    shakeX,
    shakeY,
    flash,
    combo: { comboScale, comboOpacity, comboX, comboY },
  };
}
