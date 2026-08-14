import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { StatusBar } from 'expo-status-bar';

import { GameField } from './src/components/GameField';
import { GameOverScreen, StartScreen } from './src/screens/Screens';
import { useSliceGame } from './src/game/useSliceGame';
import { loadBest, saveBest } from './src/game/storage';
import * as sfx from './src/game/sfx';

export default function App() {
  const { width, height } = useWindowDimensions();

  const [phase, setPhase] = useState('start'); // 'start' | 'playing' | 'over'
  const [best, setBest] = useState(0);
  const [result, setResult] = useState(null);
  const [isNewBest, setIsNewBest] = useState(false);
  const [muted, setMutedState] = useState(false);

  // The engine hook stays mounted for the whole app lifetime — a round is
  // started by resetting the pools, not by remounting the tree. Remounting
  // would re-allocate every shared value mid-session.
  const bestRef = useRef(0);

  const handleGameOver = useCallback((finalResult) => {
    setResult(finalResult);
    setPhase('over');

    if (finalResult.score > bestRef.current) {
      bestRef.current = finalResult.score;
      setBest(finalResult.score);
      setIsNewBest(true);
      saveBest(finalResult.score);
    } else {
      setIsNewBest(false);
    }
  }, []);

  const game = useSliceGame({ width, height, onGameOver: handleGameOver });

  // Load the saved high score once on mount.
  useEffect(() => {
    let cancelled = false;
    loadBest().then((value) => {
      if (cancelled) return;
      bestRef.current = value;
      setBest(value);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Preload sound players once. Wrapped so a failure here can't block startup.
  useEffect(() => {
    try {
      sfx.initSfx();
    } catch {
      /* the game runs silently */
    }
    return () => sfx.releaseSfx();
  }, []);

  const startGame = useCallback(() => {
    setResult(null);
    setIsNewBest(false);
    setPhase('playing');
    game.reset();
  }, [game]);

  const toggleMute = useCallback(() => {
    setMutedState((prev) => {
      const next = !prev;
      sfx.setMuted(next);
      return next;
    });
  }, []);

  // A rough top inset; Expo Go renders under the status bar on Android.
  const topInset = 44;

  return (
    // Required by react-native-gesture-handler: the whole app must live inside
    // this, or pan gestures never reach the game.
    <GestureHandlerRootView style={styles.root}>
      <View style={styles.background}>
        <StatusBar style="light" />

        {phase === 'playing' && (
          <GameField
            game={game}
            width={width}
            height={height}
            topInset={topInset}
          />
        )}

        {phase === 'start' && <StartScreen best={best} onPlay={startGame} />}

        {phase === 'over' && (
          <GameOverScreen
            result={result}
            best={best}
            isNewBest={isNewBest}
            onPlayAgain={startGame}
          />
        )}

        <Pressable
          onPress={toggleMute}
          style={styles.mute}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel={muted ? 'Unmute sound' : 'Mute sound'}
        >
          <Text style={styles.muteIcon}>{muted ? '🔇' : '🔊'}</Text>
        </Pressable>
      </View>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  background: {
    flex: 1,
    backgroundColor: '#2b1055',
  },
  mute: {
    position: 'absolute',
    right: 16,
    bottom: 34,
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(12,10,32,0.6)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
  },
  muteIcon: {
    fontSize: 19,
  },
});
