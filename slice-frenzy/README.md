# 🍌 Slice Frenzy

A silly, mobile-first Fruit-Ninja-style slicing game. Swipe to slice flying
emoji, chain combos, dodge bombs. Built with Vite + React (JavaScript) and
rendered on a 2D canvas — **no image assets and no game engine dependencies**.

## Run it

```bash
cd slice-frenzy
npm install
npm run dev
```

Then open **http://localhost:5173**.

### Play it on your phone

The dev server already binds to your network (`server.host` is on in
`vite.config.js`), so `npm run dev` prints two URLs:

```
➜  Local:   http://localhost:5173/
➜  Network: http://192.168.1.42:5173/   ← this one
```

Put your phone on **the same Wi-Fi as your computer** and open that `Network`
URL in the phone's browser. Add it to your home screen for a fullscreen,
no-browser-chrome experience.

> If the Network URL doesn't load, it's almost always your computer's firewall
> blocking port 5173 — allow it for private networks, or use `npx vite --host`.

## How to play

| | |
|---|---|
| **Slice** | Swipe a finger or drag the mouse across an object |
| **Combo** | Cut several objects in a single unbroken swipe |
| **Lives** | Start with 3 ❤️ — one is lost for every object that falls off the bottom |
| **Bombs** | Slicing a 💣 ends the run instantly |

A slow drag won't cut anything — the swipe has to actually move (320 px/s), so
you can't just rest a finger on the screen and farm points.

Combos score progressively: the *n*-th object in one swipe is worth *n* points,
so a clean 4x combo is 1+2+3+4 = **10** rather than 4.

Difficulty ramps with time — objects spawn faster, in bigger waves, with more
bombs mixed in.

## Project layout

```
src/
  game/
    constants.js   all the tuning knobs (emoji, physics, difficulty curve)
    engine.js      game loop, physics, slice detection, canvas rendering
    audio.js       Web Audio SFX, synthesized — no audio files
    sprites.js     emoji → offscreen canvas cache
    highScore.js   localStorage persistence
  components/
    GameCanvas.jsx canvas host + pointer/touch input
    Hud.jsx        score + hearts overlay
    StartScreen.jsx / GameOverScreen.jsx
  App.jsx          screen state machine
```

### A few implementation notes

**Halves are real cuts, not two sprites.** When a swipe crosses an object, the
cut angle is stored in the object's *local* frame. Each half then rotates into
the cut-aligned frame, clips to one side of the seam, rotates back, and draws
the full glyph. The clip is baked into device space, so the seam stays true
while the half tumbles.

**Audio can never crash the game.** Every function in `audio.js` swallows its
own errors. A blocked autoplay policy, a missing `AudioContext`, or a locked-down
webview all degrade to silence rather than throwing. The context is only resumed
from inside the PLAY click, which is the one place browsers allow it.

**Slice detection runs on input, not on frames.** Pointer moves are queued as
segments and resolved against object circles during the update step, so a fast
flick that spans several objects between two frames still registers every hit.

**localStorage is guarded too** — Safari private mode throws on access, and a
lost high score isn't worth a crash.

## Other commands

```bash
npm run build     # production build to dist/
npm run preview   # serve the production build
npm run lint      # oxlint
```

## Tuning

Almost everything that affects feel is in `src/game/constants.js`: the emoji
list, gravity, object size, the swipe-speed threshold, particle counts, screen
shake, and the full difficulty curve. Start there.
