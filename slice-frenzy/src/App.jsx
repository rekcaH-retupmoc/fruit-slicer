import { useCallback, useEffect, useState } from 'react';
import GameCanvas from './components/GameCanvas.jsx';
import GameOverScreen from './components/GameOverScreen.jsx';
import Hud from './components/Hud.jsx';
import StartScreen from './components/StartScreen.jsx';
import { STARTING_LIVES } from './game/constants.js';
import { loadHighScore, saveHighScore } from './game/highScore.js';
import { isMuted, setMuted, unlockAudio } from './game/audio.js';

export default function App() {
  const [phase, setPhase] = useState('start'); // 'start' | 'playing' | 'over'
  const [stats, setStats] = useState({ score: 0, lives: STARTING_LIVES });
  const [result, setResult] = useState(null);
  const [best, setBest] = useState(() => loadHighScore());
  const [isNewBest, setIsNewBest] = useState(false);
  const [muted, setMutedState] = useState(() => isMuted());

  // Bumping this remounts GameCanvas, which is how a round gets a clean
  // engine instance instead of trying to reset one in place.
  const [round, setRound] = useState(0);

  const startGame = useCallback(() => {
    // Must happen inside the click handler — browsers only let an AudioContext
    // resume from a real user gesture.
    unlockAudio();
    setStats({ score: 0, lives: STARTING_LIVES });
    setResult(null);
    setIsNewBest(false);
    setRound((r) => r + 1);
    setPhase('playing');
  }, []);

  const handleGameOver = useCallback(
    (finalResult) => {
      setResult(finalResult);
      setBest((prevBest) => {
        if (finalResult.score > prevBest) {
          saveHighScore(finalResult.score);
          setIsNewBest(true);
          return finalResult.score;
        }
        return prevBest;
      });
      setPhase('over');
    },
    [],
  );

  const toggleMute = useCallback(() => {
    setMutedState((prev) => {
      const next = !prev;
      setMuted(next);
      return next;
    });
  }, []);

  // Space / Enter to start or restart, for desktop players.
  useEffect(() => {
    if (phase === 'playing') return undefined;
    const onKey = (event) => {
      if (event.code === 'Space' || event.code === 'Enter') {
        event.preventDefault();
        startGame();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase, startGame]);

  return (
    <div className="app">
      {phase === 'playing' && (
        <>
          <GameCanvas
            key={round}
            onStats={setStats}
            onGameOver={handleGameOver}
          />
          <Hud score={stats.score} lives={stats.lives} />
        </>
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

      <button
        type="button"
        className="mute-btn"
        onClick={toggleMute}
        aria-label={muted ? 'Unmute sound' : 'Mute sound'}
      >
        {muted ? '🔇' : '🔊'}
      </button>
    </div>
  );
}
