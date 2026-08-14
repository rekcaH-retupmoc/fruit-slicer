import { Pressable, StyleSheet, Text, View } from 'react-native';

import { EMOJIS } from '../game/config';

function PlayButton({ label, onPress }) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.button, pressed && styles.buttonPressed]}
      // Generous hit slop: this is the one control in the game.
      hitSlop={12}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <Text style={styles.buttonText}>{label}</Text>
    </Pressable>
  );
}

export function StartScreen({ best, onPlay }) {
  return (
    <View style={styles.screen}>
      <View style={styles.card}>
        <Text style={styles.emojiRow}>{EMOJIS.slice(0, 6).join(' ')}</Text>

        <Text style={styles.titleSlice}>SLICE</Text>
        <Text style={styles.titleFrenzy}>FRENZY</Text>

        <Text style={styles.tagline}>Swipe to slice. Dodge the 💣.</Text>

        {best > 0 && (
          <Text style={styles.best}>
            BEST <Text style={styles.bestValue}>{best}</Text>
          </Text>
        )}

        <PlayButton label="PLAY" onPress={onPlay} />

        <Text style={styles.hint}>Swipe fast — a slow drag won't cut</Text>
      </View>
    </View>
  );
}

export function GameOverScreen({ result, best, isNewBest, onPlayAgain }) {
  const bombed = result?.reason === 'bomb';

  return (
    <View style={styles.screen}>
      <View style={styles.card}>
        <Text style={styles.overEmoji}>{bombed ? '💥' : '🥴'}</Text>
        <Text style={styles.overTitle}>{bombed ? 'BOOM!' : 'GAME OVER'}</Text>
        <Text style={styles.overReason}>
          {bombed ? 'You sliced a bomb.' : 'You ran out of lives.'}
        </Text>

        <View style={styles.scoreRow}>
          <View style={styles.scoreBlock}>
            <Text style={styles.scoreCaption}>SCORE</Text>
            <Text style={styles.scoreValue}>{result?.score ?? 0}</Text>
          </View>
          <View style={styles.scoreBlock}>
            <Text style={styles.scoreCaption}>BEST</Text>
            <Text style={[styles.scoreValue, styles.scoreBest]}>{best}</Text>
          </View>
        </View>

        {isNewBest && <Text style={styles.newBest}>🎉 NEW HIGH SCORE!</Text>}

        {result?.bestCombo > 1 && (
          <Text style={styles.comboLine}>Best combo: {result.bestCombo}x</Text>
        )}

        <PlayButton label="PLAY AGAIN" onPress={onPlayAgain} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 22,
  },
  card: {
    width: '100%',
    maxWidth: 420,
    alignItems: 'center',
    paddingVertical: 30,
    paddingHorizontal: 24,
    borderRadius: 26,
    backgroundColor: 'rgba(12,10,32,0.72)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
  },
  emojiRow: {
    fontSize: 26,
    letterSpacing: 2,
    marginBottom: 14,
  },
  titleSlice: {
    fontSize: 60,
    fontWeight: '900',
    color: '#8ac926',
    letterSpacing: -2,
    lineHeight: 62,
  },
  titleFrenzy: {
    fontSize: 60,
    fontWeight: '900',
    color: '#ff595e',
    letterSpacing: -2,
    lineHeight: 62,
  },
  tagline: {
    marginTop: 12,
    fontSize: 16,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.82)',
    textAlign: 'center',
  },
  best: {
    marginTop: 16,
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 2,
    color: 'rgba(255,255,255,0.6)',
  },
  bestValue: {
    color: '#ffca3a',
    fontSize: 19,
  },
  hint: {
    marginTop: 16,
    fontSize: 12.5,
    color: 'rgba(255,255,255,0.5)',
    textAlign: 'center',
  },
  button: {
    marginTop: 26,
    width: '100%',
    minHeight: 64,
    borderRadius: 999,
    backgroundColor: '#ffca3a',
    alignItems: 'center',
    justifyContent: 'center',
    // Chunky bottom edge so the button reads as physical.
    borderBottomWidth: 6,
    borderBottomColor: '#c9741f',
  },
  buttonPressed: {
    transform: [{ translateY: 4 }],
    borderBottomWidth: 2,
  },
  buttonText: {
    fontSize: 24,
    fontWeight: '900',
    letterSpacing: 2,
    color: '#21150a',
  },
  overEmoji: {
    fontSize: 66,
    lineHeight: 76,
  },
  overTitle: {
    fontSize: 42,
    fontWeight: '900',
    color: '#ff595e',
    letterSpacing: -1,
    marginTop: 6,
  },
  overReason: {
    fontSize: 15,
    color: 'rgba(255,255,255,0.68)',
    marginTop: 4,
  },
  scoreRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 22,
    width: '100%',
  },
  scoreBlock: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 16,
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  scoreCaption: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 2,
    color: 'rgba(255,255,255,0.55)',
  },
  scoreValue: {
    fontSize: 34,
    fontWeight: '900',
    color: '#fff',
    marginTop: 4,
  },
  scoreBest: {
    color: '#ffca3a',
  },
  newBest: {
    marginTop: 14,
    fontSize: 16,
    fontWeight: '900',
    color: '#8ac926',
    letterSpacing: 0.5,
  },
  comboLine: {
    marginTop: 10,
    fontSize: 13,
    color: 'rgba(255,255,255,0.6)',
  },
});
