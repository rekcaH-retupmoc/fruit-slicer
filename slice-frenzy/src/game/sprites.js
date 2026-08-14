// Emoji -> offscreen canvas cache.
//
// Drawing emoji with fillText every frame is surprisingly expensive: the
// browser reshapes the glyph each call, and with a dozen objects plus their
// sliced halves that adds up fast on a phone. We rasterize each glyph once per
// (emoji, size) pair and blit the result instead.

const cache = new Map();

// Sizes get quantized before caching so a continuous size range doesn't
// produce hundreds of near-identical bitmaps.
const SIZE_QUANTUM = 8;

function fontStack(px) {
  return `${px}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji","Twemoji Mozilla",sans-serif`;
}

/**
 * Returns a canvas containing `emoji` drawn centered.
 * The canvas is square with side `pad`, where the glyph occupies the middle —
 * the padding leaves room for glyphs that overflow their nominal em box.
 */
export function getSprite(emoji, size) {
  const quantized = Math.max(
    SIZE_QUANTUM,
    Math.round(size / SIZE_QUANTUM) * SIZE_QUANTUM,
  );
  const key = `${emoji}@${quantized}`;

  const hit = cache.get(key);
  if (hit) return hit;

  // Overdraw the canvas a little; some emoji fonts paint outside the em square.
  const pad = Math.ceil(quantized * 1.35);
  const canvas = document.createElement('canvas');
  canvas.width = pad;
  canvas.height = pad;

  const ctx = canvas.getContext('2d');
  ctx.font = fontStack(quantized);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(emoji, pad / 2, pad / 2);

  cache.set(key, canvas);
  return canvas;
}

/**
 * Warm the cache for a set of emoji at a given size, so the first slice of a
 * run doesn't stutter while glyphs rasterize mid-frame.
 */
export function warmSprites(emojis, size) {
  for (const e of emojis) {
    try {
      getSprite(e, size);
    } catch {
      /* a failed pre-warm just means we rasterize lazily later */
    }
  }
}
