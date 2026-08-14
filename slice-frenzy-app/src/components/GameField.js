import { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';

import {
  MAX_HALVES,
  MAX_OBJECTS,
  MAX_PARTICLES,
  TRAIL_LIFETIME,
  TRAIL_POINTS,
  computeObjectSize,
} from '../game/config';
import { HalfSprite, ObjectSprite, Particle, TrailDot } from './Sprites';
import { Hud } from './Hud';

// Pre-computed index lists: the pools are fixed-size, so these arrays are
// built once at module load and the render tree never changes shape.
const OBJECT_IDS = Array.from({ length: MAX_OBJECTS }, (_, i) => i);
const HALF_IDS = Array.from({ length: MAX_HALVES }, (_, i) => i);
const PARTICLE_IDS = Array.from({ length: MAX_PARTICLES }, (_, i) => i);
const TRAIL_IDS = Array.from({ length: TRAIL_POINTS }, (_, i) => i);

export const GameField = memo(function GameField({ game, width, height, topInset }) {
  const size = computeObjectSize(width, height);

  // Screen shake — applied to the play layer only, so the HUD stays readable.
  const shakeStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: game.shakeX.value },
      { translateY: game.shakeY.value },
    ],
  }));

  // White blast flash when a bomb goes off.
  const flashStyle = useAnimatedStyle(() => ({
    opacity: game.flash.value * 0.75,
  }));

  // The popup spans the full width and centres its own text, so a long label
  // like "4x COMBO!" can't run off the edge when the slice lands near a border.
  // Only the vertical position tracks the cut.
  const comboStyle = useAnimatedStyle(() => ({
    opacity: game.combo.comboOpacity.value,
    transform: [
      { translateY: game.combo.comboY.value - 30 },
      { scale: game.combo.comboScale.value },
    ],
  }));

  return (
    <GestureDetector gesture={game.pan}>
      {/* collapsable={false} keeps Android from flattening away the view the
          gesture handler is attached to. */}
      <View style={styles.fill} collapsable={false}>
        <Animated.View style={[styles.fill, shakeStyle]} pointerEvents="none">
          {HALF_IDS.map((i) => (
            <HalfSprite
              key={`h${i}`}
              index={i}
              pool={game.halves}
              // Halves 2i and 2i+1 belong to object slot i and share its glyph.
              glyph={game.glyphs[Math.floor(i / 2)]}
              size={size}
            />
          ))}

          {OBJECT_IDS.map((i) => (
            <ObjectSprite
              key={`o${i}`}
              index={i}
              pool={game.objects}
              glyph={game.glyphs[i]}
              size={size}
            />
          ))}

          {PARTICLE_IDS.map((i) => (
            <Particle key={`p${i}`} index={i} pool={game.particles} />
          ))}
        </Animated.View>

        {TRAIL_IDS.map((i) => (
          <TrailDot
            key={`t${i}`}
            index={i}
            pool={game.trail}
            lifetime={TRAIL_LIFETIME}
          />
        ))}

        <Animated.View
          pointerEvents="none"
          style={[styles.combo, comboStyle]}
        >
          <Text style={styles.comboText}>{game.comboText}</Text>
        </Animated.View>

        <Animated.View pointerEvents="none" style={[styles.flash, flashStyle]} />

        <Hud score={game.score} lives={game.lives} topInset={topInset} />
      </View>
    </GestureDetector>
  );
});

const styles = StyleSheet.create({
  fill: {
    ...StyleSheet.absoluteFillObject,
    overflow: 'hidden',
  },
  flash: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#fff',
  },
  combo: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    alignItems: 'center',
    paddingHorizontal: 12,
  },
  comboText: {
    color: '#ffca3a',
    fontSize: 40,
    fontWeight: '900',
    letterSpacing: -0.5,
    textAlign: 'center',
    textShadowColor: 'rgba(0,0,0,0.6)',
    textShadowOffset: { width: 0, height: 3 },
    textShadowRadius: 6,
  },
});
