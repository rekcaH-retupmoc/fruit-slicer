import { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { STARTING_LIVES } from '../game/config';

/**
 * Score and hearts. Re-renders only when the score or a life actually changes,
 * never per frame — the game loop touches shared values, not React state.
 */
export const Hud = memo(function Hud({ score, lives, topInset }) {
  return (
    <View pointerEvents="none" style={[styles.hud, { paddingTop: topInset + 12 }]}>
      <View>
        <Text style={styles.label}>SCORE</Text>
        <Text style={styles.score}>{score}</Text>
      </View>

      <View style={styles.lives}>
        {Array.from({ length: STARTING_LIVES }, (_, i) => (
          <Text key={i} style={[styles.heart, i >= lives && styles.heartLost]}>
            {i < lives ? '❤️' : '🖤'}
          </Text>
        ))}
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  hud: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingHorizontal: 18,
  },
  label: {
    color: 'rgba(255,255,255,0.66)',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 2.2,
    marginBottom: 2,
  },
  score: {
    color: '#ffca3a',
    fontSize: 46,
    fontWeight: '900',
    letterSpacing: -1,
    textShadowColor: 'rgba(255,202,58,0.45)',
    textShadowOffset: { width: 0, height: 3 },
    textShadowRadius: 14,
  },
  lives: {
    flexDirection: 'row',
    gap: 5,
    marginTop: 4,
  },
  heart: {
    fontSize: 26,
  },
  heartLost: {
    opacity: 0.35,
  },
});
