import { useEffect, useRef } from 'react';
import { GameEngine } from '../game/engine.js';

/**
 * Hosts the canvas and owns the engine instance for one round.
 *
 * Pointer handling deliberately listens on `window` for move/up: a fast swipe
 * routinely leaves the canvas bounds mid-stroke, and we still want that stroke
 * to register (and to end cleanly when the finger lifts off-element).
 */
export default function GameCanvas({ onStats, onGameOver }) {
  const canvasRef = useRef(null);
  const engineRef = useRef(null);

  // Keep the latest callbacks in refs so the engine effect below can run
  // exactly once per round instead of tearing down whenever a parent re-render
  // hands us new function identities.
  const statsRef = useRef(onStats);
  const gameOverRef = useRef(onGameOver);
  statsRef.current = onStats;
  gameOverRef.current = onGameOver;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    const engine = new GameEngine(canvas, {
      onStats: (stats) => statsRef.current?.(stats),
      onGameOver: (result) => gameOverRef.current?.(result),
    });
    engineRef.current = engine;
    engine.start();

    // Dev-only handle for poking at the engine from the console (or a browser
    // test) — spawn waves, freeze difficulty, inspect state. `import.meta.env`
    // is statically replaced, so this block is dropped from production builds.
    if (import.meta.env.DEV) {
      window.__sliceFrenzy = engine;
    }

    const handleResize = () => engine.resize();
    window.addEventListener('resize', handleResize);
    window.addEventListener('orientationchange', handleResize);

    // The visual viewport shifts when mobile browser chrome hides on scroll;
    // without this the canvas ends up letterboxed after the first swipe.
    const vv = window.visualViewport;
    vv?.addEventListener('resize', handleResize);

    const toLocal = (event) => {
      const rect = canvas.getBoundingClientRect();
      return { x: event.clientX - rect.left, y: event.clientY - rect.top };
    };

    const handleDown = (event) => {
      // Ignore secondary mouse buttons; touch/pen report button 0.
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      event.preventDefault();
      const { x, y } = toLocal(event);
      engine.onPointerDown(x, y);
    };

    const handleMove = (event) => {
      const { x, y } = toLocal(event);
      engine.onPointerMove(x, y);
    };

    const handleUp = () => engine.onPointerUp();

    canvas.addEventListener('pointerdown', handleDown, { passive: false });
    window.addEventListener('pointermove', handleMove, { passive: false });
    window.addEventListener('pointerup', handleUp);
    window.addEventListener('pointercancel', handleUp);

    // Belt and braces alongside `touch-action: none` — iOS Safari still tries
    // to scroll/zoom the page from a fast multi-point swipe otherwise.
    const blockTouch = (event) => event.preventDefault();
    canvas.addEventListener('touchstart', blockTouch, { passive: false });
    canvas.addEventListener('touchmove', blockTouch, { passive: false });

    // A backgrounded tab shouldn't keep dropping objects off the bottom.
    const handleVisibility = () => {
      if (document.hidden) engine.stop();
      else if (!engine.gameOver) engine.start();
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('orientationchange', handleResize);
      vv?.removeEventListener('resize', handleResize);
      canvas.removeEventListener('pointerdown', handleDown);
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      window.removeEventListener('pointercancel', handleUp);
      canvas.removeEventListener('touchstart', blockTouch);
      canvas.removeEventListener('touchmove', blockTouch);
      document.removeEventListener('visibilitychange', handleVisibility);
      if (import.meta.env.DEV && window.__sliceFrenzy === engine) {
        delete window.__sliceFrenzy;
      }
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  return <canvas ref={canvasRef} className="game-canvas" />;
}
