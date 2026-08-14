import {
  APEX_MAX,
  APEX_MIN,
  BOMB,
  COMBO_MIN,
  COMBO_POPUP_LIFETIME,
  CONFETTI,
  DIFFICULTY,
  EMOJIS,
  GRAVITY_RATIO,
  MIN_SLICE_SPEED,
  PARTICLES_PER_SLICE,
  PARTICLE_LIFETIME,
  SHAKE_DECAY,
  SHAKE_MAX,
  SHAKE_PER_COMBO,
  SIZE_MAX,
  SIZE_MIN,
  SIZE_RATIO,
  SPLAT_COLORS,
  STARTING_LIVES,
  TRAIL_LIFETIME,
  TRAIL_MAX_POINTS,
} from './constants.js';
import { getSprite, warmSprites } from './sprites.js';
import {
  playComboChime,
  playExplosion,
  playMiss,
  playSplat,
  playWhoosh,
} from './audio.js';

const rand = (min, max) => min + Math.random() * (max - min);
const pick = (arr) => arr[(Math.random() * arr.length) | 0];

/** Shortest distance from point p to segment ab, plus where along ab it lands. */
function pointSegmentDistance(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;

  // Degenerate segment (pointer didn't move) — fall back to point distance.
  if (lenSq === 0) {
    return { dist: Math.hypot(px - ax, py - ay), t: 0 };
  }

  let t = ((px - ax) * dx + (py - ay) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));

  const cx = ax + t * dx;
  const cy = ay + t * dy;
  return { dist: Math.hypot(px - cx, py - cy), t };
}

export class GameEngine {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {{onStats?: Function, onGameOver?: Function}} callbacks
   */
  constructor(canvas, callbacks = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.callbacks = callbacks;

    this.width = 0;
    this.height = 0;
    this.dpr = 1;

    this.rafId = null;
    this.lastTime = 0;
    this.running = false;

    this.reset();
    this.resize();
  }

  reset() {
    this.objects = [];
    this.halves = [];
    this.particles = [];
    this.popups = [];
    this.trail = [];

    this.score = 0;
    this.lives = STARTING_LIVES;
    this.elapsed = 0;
    this.shake = 0;
    this.flash = 0;
    this.gameOver = false;

    this.spawnTimer = 0.6; // brief beat before the first wave
    this.bestCombo = 0;

    // Swipe state
    this.pointerDown = false;
    this.pendingSegments = [];
    this.lastPointer = null;
    this.strokeCombo = 0;
    this.activePopup = null;

    this.emittedStats = null;
  }

  // ---------------------------------------------------------------- lifecycle

  start() {
    if (this.running) return;
    this.running = true;
    this.lastTime = performance.now();
    warmSprites([...EMOJIS, BOMB], this.objectSize());
    this.emitStats(true);
    const loop = (now) => {
      if (!this.running) return;
      // Clamp dt: a backgrounded tab produces huge gaps that would otherwise
      // teleport objects straight through the play area.
      const dt = Math.min(0.05, (now - this.lastTime) / 1000);
      this.lastTime = now;
      this.update(dt);
      this.render();
      this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  stop() {
    this.running = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  destroy() {
    this.stop();
    this.callbacks = {};
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    // Cap DPR at 2 — a 3x phone display triples the fill cost for no visible
    // gain on fast-moving emoji.
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.width = Math.max(1, rect.width);
    this.height = Math.max(1, rect.height);
    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  objectSize() {
    const base = Math.min(this.width, this.height) * SIZE_RATIO;
    return Math.max(SIZE_MIN, Math.min(SIZE_MAX, base));
  }

  gravity() {
    return GRAVITY_RATIO * this.height;
  }

  // ------------------------------------------------------------------- input

  onPointerDown(x, y) {
    this.pointerDown = true;
    this.strokeCombo = 0; // a new swipe starts a fresh combo
    this.activePopup = null;
    this.lastPointer = { x, y, time: performance.now() };
    this.trail.push({ x, y, time: performance.now() });
  }

  onPointerMove(x, y) {
    const now = performance.now();
    this.trail.push({ x, y, time: now });
    if (this.trail.length > TRAIL_MAX_POINTS) {
      this.trail.splice(0, this.trail.length - TRAIL_MAX_POINTS);
    }

    if (!this.pointerDown || !this.lastPointer) {
      this.lastPointer = { x, y, time: now };
      return;
    }

    const prev = this.lastPointer;
    const dt = Math.max(1, now - prev.time) / 1000;
    const dist = Math.hypot(x - prev.x, y - prev.y);
    const speed = dist / dt;

    // Queue the segment for the update step rather than resolving it here —
    // pointermove can fire several times per frame, and batching keeps slice
    // resolution in lockstep with the physics.
    this.pendingSegments.push({
      ax: prev.x,
      ay: prev.y,
      bx: x,
      by: y,
      speed,
    });

    this.lastPointer = { x, y, time: now };
  }

  onPointerUp() {
    this.pointerDown = false;
    this.lastPointer = null;
    this.strokeCombo = 0;
  }

  // ------------------------------------------------------------------ update

  update(dt) {
    this.elapsed += dt;

    this.updateSpawning(dt);
    this.resolveSlices();
    this.updateObjects(dt);
    this.updateHalves(dt);
    this.updateParticles(dt);
    this.updatePopups(dt);
    this.updateTrail();

    this.shake = Math.max(0, this.shake - this.shake * SHAKE_DECAY * dt);
    this.flash = Math.max(0, this.flash - dt * 2.2);

    this.emitStats();
  }

  // Difficulty curves — all exponential easings toward a target.
  spawnInterval() {
    const d = DIFFICULTY;
    const decay = Math.pow(0.5, this.elapsed / d.spawnIntervalHalfLife);
    return d.spawnIntervalFloor + (d.spawnIntervalStart - d.spawnIntervalFloor) * decay;
  }

  waveSize() {
    const d = DIFFICULTY;
    const raw = Math.min(
      d.waveSizeMax,
      d.waveSizeStart + this.elapsed / d.secondsPerExtraObject,
    );
    // Treat the fractional part as the probability of one extra object, so the
    // ramp is smooth instead of jumping a whole object at a time.
    const base = Math.floor(raw);
    return base + (Math.random() < raw - base ? 1 : 0);
  }

  bombChance() {
    const d = DIFFICULTY;
    const decay = Math.pow(0.5, this.elapsed / d.bombChanceHalfLife);
    return d.bombChanceCap + (d.bombChanceStart - d.bombChanceCap) * decay;
  }

  updateSpawning(dt) {
    if (this.gameOver) return;

    this.spawnTimer -= dt;
    if (this.spawnTimer > 0) return;

    this.spawnTimer = this.spawnInterval() * rand(0.85, 1.15);

    const count = this.waveSize();
    for (let i = 0; i < count; i++) {
      // Stagger objects in a wave slightly so they don't launch as a rigid row.
      this.spawnObject(i * rand(0.0, 0.18));
    }
  }

  spawnObject(delay = 0) {
    const size = this.objectSize();
    const g = this.gravity();

    // Launch from just below the bottom edge, aiming for an apex somewhere in
    // the upper-middle of the screen.
    const apex = rand(APEX_MIN, APEX_MAX) * this.height;
    const vy = -Math.sqrt(2 * g * apex);

    const x = rand(size, this.width - size);
    const timeAloft = (2 * Math.abs(vy)) / g;

    // Drift toward a random landing spot, biased back toward the middle so
    // objects don't rocket off the sides.
    const target = rand(this.width * 0.2, this.width * 0.8);
    const vx = ((target - x) / timeAloft) * rand(0.7, 1.3);

    const isBomb = Math.random() < this.bombChance();

    this.objects.push({
      emoji: isBomb ? BOMB : pick(EMOJIS),
      isBomb,
      x,
      y: this.height + size * 0.6,
      vx,
      vy,
      size,
      rot: rand(0, Math.PI * 2),
      spin: rand(-2.2, 2.2),
      sliced: false,
      delay,
    });
  }

  resolveSlices() {
    if (!this.pendingSegments.length) return;

    for (const seg of this.pendingSegments) {
      if (seg.speed < MIN_SLICE_SPEED) continue;
      if (this.gameOver) break;

      const angle = Math.atan2(seg.by - seg.ay, seg.bx - seg.ax);

      for (const obj of this.objects) {
        if (obj.sliced || obj.delay > 0) continue;

        const radius = obj.size * 0.5;
        const { dist, t } = pointSegmentDistance(
          obj.x,
          obj.y,
          seg.ax,
          seg.ay,
          seg.bx,
          seg.by,
        );
        if (dist > radius) continue;

        const hitX = seg.ax + (seg.bx - seg.ax) * t;
        const hitY = seg.ay + (seg.by - seg.ay) * t;
        this.sliceObject(obj, angle, hitX, hitY);

        if (this.gameOver) break;
      }
    }

    this.pendingSegments.length = 0;
  }

  sliceObject(obj, angle, hitX, hitY) {
    obj.sliced = true;

    if (obj.isBomb) {
      this.explode(obj, hitX, hitY);
      return;
    }

    this.strokeCombo += 1;
    this.bestCombo = Math.max(this.bestCombo, this.strokeCombo);

    // Later slices in a chain are worth more, so combos pay off.
    this.score += this.strokeCombo;

    this.shake = Math.min(
      SHAKE_MAX,
      this.shake + SHAKE_PER_COMBO * this.strokeCombo,
    );

    this.spawnHalves(obj, angle);
    this.spawnParticles(hitX, hitY, angle, obj.emoji);

    playWhoosh(this.strokeCombo - 1);
    playSplat();

    if (this.strokeCombo >= COMBO_MIN) {
      this.showCombo(this.strokeCombo, hitX, hitY);
      playComboChime(this.strokeCombo);
    }
  }

  spawnHalves(obj, angle) {
    // The cut is stored in the object's local frame so the two halves keep a
    // consistent seam while they tumble.
    const localCut = angle - obj.rot;

    // Push the halves apart perpendicular to the cut.
    const px = -Math.sin(angle);
    const py = Math.cos(angle);
    const push = rand(90, 170);

    // A little momentum along the blade too, so halves trail the swipe.
    const along = rand(20, 70);
    const ax = Math.cos(angle) * along;
    const ay = Math.sin(angle) * along;

    for (const side of [1, -1]) {
      this.halves.push({
        emoji: obj.emoji,
        size: obj.size,
        x: obj.x,
        y: obj.y,
        vx: obj.vx + px * push * side + ax,
        vy: obj.vy + py * push * side + ay,
        rot: obj.rot,
        spin: obj.spin + rand(-5, 5) * side,
        localCut,
        side,
        alpha: 1,
      });
    }
  }

  spawnParticles(x, y, angle, emoji) {
    const palette = SPLAT_COLORS[emoji] || CONFETTI;

    for (let i = 0; i < PARTICLES_PER_SLICE; i++) {
      // Spray mostly perpendicular to the blade, with a wide random spread.
      const spread = rand(-1.5, 1.5);
      const dir = angle + Math.PI / 2 + spread + (Math.random() < 0.5 ? Math.PI : 0);
      const speed = rand(90, 460);
      const life = rand(PARTICLE_LIFETIME[0], PARTICLE_LIFETIME[1]);

      this.particles.push({
        x,
        y,
        vx: Math.cos(dir) * speed,
        vy: Math.sin(dir) * speed,
        life,
        maxLife: life,
        size: rand(3, 9),
        color: Math.random() < 0.22 ? pick(CONFETTI) : pick(palette),
      });
    }
  }

  explode(obj, hitX, hitY) {
    this.shake = SHAKE_MAX;
    this.flash = 1;

    // Big monochrome blast, distinct from the colorful fruit splatter.
    for (let i = 0; i < 70; i++) {
      const dir = rand(0, Math.PI * 2);
      const speed = rand(120, 720);
      const life = rand(0.4, 1.1);
      this.particles.push({
        x: hitX,
        y: hitY,
        vx: Math.cos(dir) * speed,
        vy: Math.sin(dir) * speed,
        life,
        maxLife: life,
        size: rand(4, 13),
        color: pick(['#ff5b3a', '#ffb703', '#fff3b0', '#ff2d55', '#5a5a5a']),
      });
    }

    playExplosion();
    this.endGame('bomb');
  }

  showCombo(size, x, y) {
    // Reuse the live popup so a rising chain reads as one escalating number
    // rather than a stack of overlapping labels.
    if (this.activePopup && this.popups.includes(this.activePopup)) {
      this.activePopup.text = `${size}x COMBO!`;
      this.activePopup.life = COMBO_POPUP_LIFETIME;
      this.activePopup.size = size;
      return;
    }

    const popup = {
      text: `${size}x COMBO!`,
      x: Math.max(90, Math.min(this.width - 90, x)),
      y: Math.max(90, y),
      life: COMBO_POPUP_LIFETIME,
      maxLife: COMBO_POPUP_LIFETIME,
      size,
    };
    this.popups.push(popup);
    this.activePopup = popup;
  }

  updateObjects(dt) {
    const g = this.gravity();

    for (let i = this.objects.length - 1; i >= 0; i--) {
      const o = this.objects[i];

      // Staggered launches within a wave sit dormant until their delay expires.
      if (o.delay > 0) {
        o.delay -= dt;
        continue;
      }

      o.vy += g * dt;
      o.x += o.vx * dt;
      o.y += o.vy * dt;
      o.rot += o.spin * dt;

      if (o.sliced) {
        this.objects.splice(i, 1);
        continue;
      }

      // Only count as escaped once it's falling and fully past the bottom.
      if (o.vy > 0 && o.y - o.size > this.height) {
        this.objects.splice(i, 1);
        if (!o.isBomb) this.loseLife();
        continue;
      }

      // Wide horizontal margin: an object that drifts out can still come back.
      if (o.x < -this.width * 0.5 || o.x > this.width * 1.5) {
        this.objects.splice(i, 1);
      }
    }
  }

  loseLife() {
    if (this.gameOver) return;

    this.lives -= 1;
    this.shake = Math.min(SHAKE_MAX, this.shake + 10);
    playMiss();

    if (this.lives <= 0) {
      this.lives = 0;
      this.endGame('out-of-lives');
    }
  }

  endGame(reason) {
    if (this.gameOver) return;
    this.gameOver = true;
    this.emitStats(true);

    // Let the explosion and final splatter play before the UI takes over.
    const delay = reason === 'bomb' ? 850 : 550;
    setTimeout(() => {
      if (this.callbacks.onGameOver) {
        this.callbacks.onGameOver({
          score: this.score,
          bestCombo: this.bestCombo,
          reason,
        });
      }
    }, delay);
  }

  updateHalves(dt) {
    const g = this.gravity();

    for (let i = this.halves.length - 1; i >= 0; i--) {
      const h = this.halves[i];
      h.vy += g * dt;
      h.x += h.vx * dt;
      h.y += h.vy * dt;
      h.rot += h.spin * dt;

      // Fade out near the bottom so halves dissolve instead of popping.
      if (h.y > this.height * 0.86) {
        h.alpha = Math.max(0, h.alpha - dt * 1.6);
      }

      if (h.y - h.size > this.height || h.alpha <= 0) {
        this.halves.splice(i, 1);
      }
    }
  }

  updateParticles(dt) {
    const g = this.gravity() * 0.45; // particles feel lighter than objects

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.vy += g * dt;
      p.vx *= 0.985; // light air drag
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
  }

  updatePopups(dt) {
    for (let i = this.popups.length - 1; i >= 0; i--) {
      const p = this.popups[i];
      p.life -= dt;
      p.y -= dt * 46; // drift upward as it fades
      if (p.life <= 0) {
        if (this.activePopup === p) this.activePopup = null;
        this.popups.splice(i, 1);
      }
    }
  }

  updateTrail() {
    const now = performance.now();
    while (
      this.trail.length &&
      (now - this.trail[0].time) / 1000 > TRAIL_LIFETIME
    ) {
      this.trail.shift();
    }
  }

  emitStats(force = false) {
    const key = `${this.score}|${this.lives}`;
    if (!force && key === this.emittedStats) return;
    this.emittedStats = key;
    if (this.callbacks.onStats) {
      this.callbacks.onStats({ score: this.score, lives: this.lives });
    }
  }

  // ------------------------------------------------------------------ render

  render() {
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.width, this.height);

    ctx.save();

    if (this.shake > 0.4) {
      const s = this.shake;
      ctx.translate(rand(-s, s), rand(-s, s));
    }

    this.drawHalves(ctx);
    this.drawObjects(ctx);
    this.drawParticles(ctx);
    this.drawTrail(ctx);
    this.drawPopups(ctx);

    ctx.restore();

    if (this.flash > 0) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, this.flash) * 0.75;
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, this.width, this.height);
      ctx.restore();
    }
  }

  drawObjects(ctx) {
    for (const o of this.objects) {
      if (o.delay > 0) continue;

      const sprite = getSprite(o.emoji, o.size);
      const half = sprite.width / 2;

      ctx.save();
      ctx.translate(o.x, o.y);
      ctx.rotate(o.rot);

      // Bombs get a pulsing danger halo — the player must be able to read them
      // at a glance while everything is flying.
      if (o.isBomb) {
        const pulse = 0.55 + 0.45 * Math.sin(this.elapsed * 11);
        ctx.save();
        ctx.globalAlpha = 0.5 + 0.3 * pulse;
        ctx.shadowColor = '#ff2d55';
        ctx.shadowBlur = 26 + 16 * pulse;
        ctx.fillStyle = 'rgba(255,45,85,0.30)';
        ctx.beginPath();
        ctx.arc(0, 0, o.size * 0.52, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      ctx.drawImage(sprite, -half, -half, sprite.width, sprite.height);
      ctx.restore();
    }
  }

  drawHalves(ctx) {
    for (const h of this.halves) {
      const sprite = getSprite(h.emoji, h.size);
      const half = sprite.width / 2;

      ctx.save();
      ctx.globalAlpha = h.alpha;
      ctx.translate(h.x, h.y);

      // Rotate into the cut-aligned frame and clip to one side of the seam.
      // The clip is baked into device space, so rotating back afterwards lets
      // us draw the glyph upright while the cut edge stays true.
      ctx.rotate(h.rot + h.localCut);
      ctx.beginPath();
      if (h.side > 0) {
        ctx.rect(-half, 0, sprite.width, half);
      } else {
        ctx.rect(-half, -half, sprite.width, half);
      }
      ctx.clip();

      ctx.rotate(-h.localCut);
      ctx.drawImage(sprite, -half, -half, sprite.width, sprite.height);
      ctx.restore();
    }
  }

  drawParticles(ctx) {
    ctx.save();
    for (const p of this.particles) {
      const t = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = t;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (0.35 + t * 0.65), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  drawTrail(ctx) {
    if (this.trail.length < 2) return;

    const now = performance.now();
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Two passes: a soft wide glow, then a bright thin core on top.
    const passes = [
      { width: 26, color: 'rgba(120, 220, 255, 0.30)', blur: 22 },
      { width: 9, color: 'rgba(255, 255, 255, 0.95)', blur: 12 },
    ];

    for (const pass of passes) {
      ctx.shadowColor = 'rgba(120, 220, 255, 0.9)';
      ctx.shadowBlur = pass.blur;
      ctx.strokeStyle = pass.color;

      for (let i = 1; i < this.trail.length; i++) {
        const a = this.trail[i - 1];
        const b = this.trail[i];
        const age = (now - b.time) / 1000;
        const t = Math.max(0, 1 - age / TRAIL_LIFETIME);
        if (t <= 0) continue;

        // Taper toward the tail so the ribbon comes to a point.
        const segT = i / this.trail.length;
        ctx.globalAlpha = t;
        ctx.lineWidth = pass.width * t * (0.35 + 0.65 * segT);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  drawPopups(ctx) {
    for (const p of this.popups) {
      const t = p.life / p.maxLife;
      const age = 1 - t;

      // Overshoot pop: springs past full size, then settles and fades.
      const pop = age < 0.22 ? 0.5 + 2.6 * age : 1.08 - (age - 0.22) * 0.16;
      const fontSize = Math.min(64, 30 + p.size * 6) * Math.max(0.2, pop);

      ctx.save();
      ctx.globalAlpha = Math.min(1, t * 1.7);
      ctx.translate(p.x, p.y);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `900 ${fontSize}px system-ui, -apple-system, "Segoe UI", sans-serif`;

      ctx.lineWidth = Math.max(4, fontSize * 0.14);
      ctx.strokeStyle = 'rgba(0,0,0,0.55)';
      ctx.strokeText(p.text, 0, 0);

      const grad = ctx.createLinearGradient(0, -fontSize / 2, 0, fontSize / 2);
      grad.addColorStop(0, '#fff3b0');
      grad.addColorStop(0.5, '#ffca3a');
      grad.addColorStop(1, '#ff8f3a');
      ctx.fillStyle = grad;
      ctx.fillText(p.text, 0, 0);

      ctx.restore();
    }
  }
}
