import { STARTING_LIVES } from '../game/constants.js';

/**
 * Score and lives overlay. Rendered as DOM rather than into the canvas so the
 * text stays crisp at any DPR and doesn't inherit the screen shake.
 */
export default function Hud({ score, lives }) {
  return (
    <div className="hud" aria-live="polite">
      <div className="hud-score">
        <span className="hud-label">SCORE</span>
        <span className="hud-value">{score}</span>
      </div>

      <div className="hud-lives" aria-label={`${lives} lives remaining`}>
        {Array.from({ length: STARTING_LIVES }, (_, i) => (
          <span
            key={i}
            className={i < lives ? 'heart' : 'heart heart-lost'}
            aria-hidden="true"
          >
            {i < lives ? '❤️' : '🖤'}
          </span>
        ))}
      </div>
    </div>
  );
}
