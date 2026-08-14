import { HIGH_SCORE_KEY } from './constants.js';

// localStorage can throw outright in Safari private mode and in some embedded
// webviews, so every access is guarded. A lost high score is not worth a crash.

export function loadHighScore() {
  try {
    const raw = window.localStorage.getItem(HIGH_SCORE_KEY);
    const value = Number.parseInt(raw ?? '0', 10);
    return Number.isFinite(value) && value > 0 ? value : 0;
  } catch {
    return 0;
  }
}

export function saveHighScore(score) {
  try {
    window.localStorage.setItem(HIGH_SCORE_KEY, String(score));
  } catch {
    /* score just won't persist this session */
  }
}
