export default function GameOverScreen({ result, best, isNewBest, onPlayAgain }) {
  const bombed = result?.reason === 'bomb';

  return (
    <div className="screen">
      <div className="screen-card">
        <div className="gameover-emoji" aria-hidden="true">
          {bombed ? '💥' : '🥴'}
        </div>

        <h2 className="gameover-title">{bombed ? 'BOOM!' : 'GAME OVER'}</h2>
        <p className="gameover-reason">
          {bombed ? 'You sliced a bomb.' : 'You ran out of lives.'}
        </p>

        <div className="score-panel">
          <div className="score-block">
            <span className="score-caption">SCORE</span>
            <span className="score-big">{result?.score ?? 0}</span>
          </div>
          <div className="score-block">
            <span className="score-caption">BEST</span>
            <span className="score-big score-best">{best}</span>
          </div>
        </div>

        {isNewBest && <p className="new-best">🎉 NEW HIGH SCORE!</p>}

        {result?.bestCombo > 1 && (
          <p className="combo-line">Best combo: {result.bestCombo}x</p>
        )}

        <button type="button" className="btn btn-play" onClick={onPlayAgain}>
          PLAY AGAIN
        </button>
      </div>
    </div>
  );
}
