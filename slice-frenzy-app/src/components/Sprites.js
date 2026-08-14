import { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';

import { ALL_GLYPHS, FLAT_SPLAT, PARTICLE_BASE } from '../game/config';

/**
 * A whole, unsliced object.
 *
 * Only `opacity` and `transform` are animated — size is fixed for the round,
 * so nothing here triggers layout on the UI thread.
 */
export const ObjectSprite = memo(function ObjectSprite({ index, pool, glyph, size }) {
  const { oX, oY, oRot, oActive, oDelay, oBomb } = pool;
  const half = size / 2;

  const style = useAnimatedStyle(() => {
    const visible = oActive[index].value === 1 && oDelay[index].value <= 0;
    return {
      opacity: visible ? 1 : 0,
      transform: [
        { translateX: oX[index].value - half },
        { translateY: oY[index].value - half },
        { rotate: `${oRot[index].value}rad` },
      ],
    };
  });

  // Danger halo so bombs are readable at a glance in a busy scene.
  const haloStyle = useAnimatedStyle(() => ({
    opacity: oBomb[index].value === 1 ? 0.55 : 0,
  }));

  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.entity, { width: size, height: size }, style]}
    >
      <Animated.View
        style={[
          styles.halo,
          { borderRadius: half, width: size, height: size },
          haloStyle,
        ]}
      />
      <Text style={[styles.glyph, { fontSize: size * 0.78, lineHeight: size }]}>
        {ALL_GLYPHS[glyph]}
      </Text>
    </Animated.View>
  );
});

/**
 * One half of a sliced object.
 *
 * The cut is real, not two pre-made sprites: the outer view rotates into the
 * cut-aligned frame, a clip box masks away one side of the seam, and the inner
 * view counter-rotates so the glyph stays upright. Because both rotations share
 * the same centre, the seam stays true while the half tumbles.
 */
export const HalfSprite = memo(function HalfSprite({ index, pool, glyph, size }) {
  const { hX, hY, hRot, hActive, hCut, hSide, hAlpha } = pool;
  const half = size / 2;

  const outerStyle = useAnimatedStyle(() => ({
    opacity: hActive[index].value === 1 ? hAlpha[index].value : 0,
    transform: [
      { translateX: hX[index].value - half },
      { translateY: hY[index].value - half },
      // Tumble plus the cut angle: this is the frame the seam is defined in.
      { rotate: `${hRot[index].value + hCut[index].value}rad` },
    ],
  }));

  // Mask the half we don't want. Top half for side +1, bottom half for -1.
  const clipStyle = useAnimatedStyle(() => ({
    top: hSide[index].value > 0 ? 0 : half,
  }));

  // Undo the cut rotation so the emoji renders upright inside the angled mask.
  const innerStyle = useAnimatedStyle(() => ({
    top: hSide[index].value > 0 ? 0 : -half,
    transform: [{ rotate: `${-hCut[index].value}rad` }],
  }));

  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.entity, { width: size, height: size }, outerStyle]}
    >
      <Animated.View
        style={[styles.clip, { width: size, height: half }, clipStyle]}
      >
        <Animated.View
          style={[styles.innerGlyph, { width: size, height: size }, innerStyle]}
        >
          <Text style={[styles.glyph, { fontSize: size * 0.78, lineHeight: size }]}>
            {ALL_GLYPHS[glyph]}
          </Text>
        </Animated.View>
      </Animated.View>
    </Animated.View>
  );
});

/** A single splatter dot. Fixed box, scaled by life so nothing re-layouts. */
export const Particle = memo(function Particle({ index, pool }) {
  const { pX, pY, pLife, pMaxLife, pActive, pColor, pSize } = pool;

  const style = useAnimatedStyle(() => {
    if (pActive[index].value === 0) {
      return { opacity: 0, transform: [{ translateX: -999 }, { translateY: -999 }] };
    }
    const t = Math.max(0, pLife[index].value / pMaxLife[index].value);
    const scale = (pSize[index].value / PARTICLE_BASE) * (0.35 + t * 0.65);
    return {
      opacity: t,
      backgroundColor: FLAT_SPLAT[Math.floor(pColor[index].value)] ?? '#fff',
      transform: [
        { translateX: pX[index].value - PARTICLE_BASE / 2 },
        { translateY: pY[index].value - PARTICLE_BASE / 2 },
        { scale },
      ],
    };
  });

  return <Animated.View pointerEvents="none" style={[styles.particle, style]} />;
});

/** One point of the glowing finger trail. */
export const TrailDot = memo(function TrailDot({ index, pool, lifetime }) {
  const { tX, tY, tAge } = pool;

  const style = useAnimatedStyle(() => {
    const t = 1 - Math.min(1, tAge[index].value / lifetime);
    if (t <= 0) {
      return { opacity: 0, transform: [{ translateX: -999 }, { translateY: -999 }] };
    }
    return {
      opacity: t * 0.95,
      transform: [
        { translateX: tX[index].value - 14 },
        { translateY: tY[index].value - 14 },
        { scale: 0.4 + t * 0.75 },
      ],
    };
  });

  return (
    <Animated.View pointerEvents="none" style={[styles.trailOuter, style]}>
      <View style={styles.trailInner} />
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  entity: {
    position: 'absolute',
    left: 0,
    top: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  glyph: {
    textAlign: 'center',
    // Emoji render from the system font on both platforms — zero art assets.
  },
  halo: {
    position: 'absolute',
    backgroundColor: 'rgba(255,45,85,0.35)',
  },
  clip: {
    position: 'absolute',
    left: 0,
    overflow: 'hidden',
  },
  innerGlyph: {
    position: 'absolute',
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  particle: {
    position: 'absolute',
    left: 0,
    top: 0,
    width: PARTICLE_BASE,
    height: PARTICLE_BASE,
    borderRadius: PARTICLE_BASE / 2,
  },
  trailOuter: {
    position: 'absolute',
    left: 0,
    top: 0,
    width: 28,
    height: 28,
    borderRadius: 14,
    // Soft cyan glow around a white core.
    backgroundColor: 'rgba(120,220,255,0.30)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  trailInner: {
    width: 11,
    height: 11,
    borderRadius: 6,
    backgroundColor: 'rgba(255,255,255,0.95)',
  },
});
