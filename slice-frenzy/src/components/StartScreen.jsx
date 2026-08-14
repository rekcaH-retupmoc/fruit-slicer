import { EMOJIS } from '../game/constants.js';

export default function StartScreen({ best, onPlay }) {
  return (
    <div className="screen">
      <div className="screen-card">
        <div className="floating-emoji" aria-hidden="true">
          {EMOJIS.slice(0, 6).map((e, i) => (
            <span key={e} style={{ animationDelay: `${i * 0.28}s` }}>
              {e}
            </span>
          ))}
        </div>

        <h1 className="title">
          <span className="title-slice">SLICE</span>
          <span className="title-frenzy">FRENZY</span>
        </h1>

        <p className="tagline">Swipe to slice. Dodge the 💣.</p>

        {best > 0 && (
          <p className="best-line">
            BEST <strong>{best}</strong>
          </p>
        )}

        <button type="button" className="btn btn-play" onClick={onPlay}>
          PLAY
        </button>

        <p className="hint">Drag with your mouse or swipe with your finger</p>
      </div>
    </div>
  );
}
