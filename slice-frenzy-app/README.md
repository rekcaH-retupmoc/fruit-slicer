# 🍌 Slice Frenzy — Expo app

A silly Fruit-Ninja-style slicing game for phones. Emoji objects arc up from the
bottom, you swipe to cut them in half, chain combos, and avoid the 💣.

**Runs in Expo Go. No development build, no EAS build, no native code.**

Expo SDK 57 · React Native 0.86 · JavaScript (no TypeScript).

## Run it

```bash
cd slice-frenzy-app
npm install
npx expo start
```

### Open it on your phone

1. Install **Expo Go** from the App Store (iOS) or Play Store (Android).
2. Put your phone on **the same Wi-Fi network as your computer**.
3. Run `npx expo start`. A QR code appears in the terminal.
4. **iPhone:** open the built-in **Camera** app, point it at the QR code, tap the
   banner that appears.
   **Android:** open **Expo Go**, tap *Scan QR code*, scan it.

The app downloads over your Wi-Fi and opens. Shake the phone for the dev menu.

> **If the QR code won't connect,** your Wi-Fi is probably blocking device-to-device
> traffic (common on corporate/guest networks). Run `npx expo start --tunnel`
> instead — it routes through Expo's servers and works on any network.

## How to play

| | |
|---|---|
| **Slice** | Swipe a finger across an object |
| **Combo** | Cut several objects in one unbroken swipe |
| **Lives** | 3 ❤️ — one lost for every object that falls off the bottom |
| **Bombs** | Slicing a 💣 ends the run instantly |

A slow drag won't cut anything — the swipe has to be moving at 320 px/s — so you
can't rest a finger on the screen and farm points.

Combos score progressively: the *n*-th object in one swipe is worth *n* points, so
a clean 4x combo is 1+2+3+4 = **10**, not 4.

Difficulty ramps with time — spawns get faster, waves get bigger, more bombs.

## Architecture

```
index.js                     gesture-handler import (first line) + root registration
App.js                       GestureHandlerRootView, screen state machine
babel.config.js              reanimated plugin (last)
scripts/make-sfx.js          generates the WAV sound effects
assets/sfx/*.wav             5 generated sound effects
src/
  game/
    config.js                every tuning knob
    useSliceGame.js          pools, UI-thread frame loop, gesture, slicing
    sfx.js                   expo-audio wrapper (fail-safe)
    storage.js               AsyncStorage best score
  components/
    GameField.js             render tree + screen shake + combo popup
    Sprites.js               object / half / particle / trail views
    Hud.js                   score + hearts
  screens/Screens.js         start + game over
```

### How it stays at 60fps

**Nothing mounts during play.** Every entity is pre-allocated: 10 objects, 20
halves, 40 particles, 12 trail dots. React renders that fixed tree once and the
frame loop only moves things by writing shared values.

**The frame loop is a worklet.** `useFrameCallback` runs physics, spawning,
collision, and shake entirely on the UI thread. React never re-renders per frame.
The only crossings to the JS thread are discrete events — a score change, a lost
life, a spawn picking a new emoji — via `runOnJS`.

**Animated styles only touch `transform` and `opacity`.** Object size depends
solely on the viewport, so it's computed once per round rather than animated —
no layout work on the UI thread.

### The halves are real cuts

Not two pre-made sprites. When a swipe crosses an object the cut angle is stored
in the object's *local* frame. Each half then:

1. rotates into the cut-aligned frame (tumble + cut angle),
2. clips to one side of the seam with an `overflow: 'hidden'` box,
3. counter-rotates the inner view so the emoji stays upright.

Both rotations share a centre, so the seam stays true while the half tumbles.

### Sound is optional by construction

`src/game/sfx.js` wraps every call. A missing asset, a denied audio session, or a
platform quirk leaves `ready === false` and turns playback into a no-op — the
game plays on in silence rather than crashing. There's a mute toggle bottom-right.

The effects are synthesized by `scripts/make-sfx.js` (noise shaping + envelopes,
written straight to 16-bit PCM WAV) — regenerate them with `node scripts/make-sfx.js`.

## Tuning

Everything that affects feel is in `src/game/config.js`: the emoji list, gravity,
object size, the swipe-speed threshold, particle counts, screen shake, and the
full difficulty curve.

## Note on Skia

`@shopify/react-native-skia` is **not** used, and can't be: it ships ~700MB of
prebuilt native static libraries and throws *"Native RNSkia Module cannot be
found… rebuilt your app"* at import. Expo Go is a fixed prebuilt binary that can't
load native modules that weren't compiled into it, so Skia requires a development
build. The particles, trail, and glow are done with Reanimated + plain Views
instead, which is what keeps this Expo Go-compatible.
