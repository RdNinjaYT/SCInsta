# ⚖️ Legal Rush — a lawyer Frogger for kids

Help **Lawyer Larry** hop across the busy law office — dodging flying sheets of
paper, rolling office chairs, computer carts, angry clients and rival lawyers —
to reach the judge's bench in the courtroom!

## Play

It's a fully self-contained static web app (no build step, no network needed):

```sh
cd lawyer-frogger
python3 -m http.server 8000
# open http://localhost:8000
```

Opening `index.html` directly in a browser also works.

## Controls

| Input | Action |
| --- | --- |
| **Arrow keys** ⬆️⬇️⬅️➡️ | Hop one tile in that direction (desktop) |
| **Swipe** up/down/left/right | Hop in that direction (phones & tablets) |
| **Tap** | Hop forward (phones & tablets) |

## Gameplay

- Endless levels: every trip to the courtroom raises the level — hazards get
  faster and more numerous.
- 3 lives; getting hit is a harmless cartoon "bonk" (papers fly, Larry spins,
  back to his desk).
- From level 3, a **coffee-spill lane** appears — cross it by riding the
  moving mail carts, Frogger-log style.
- Score +10 for each new row reached, big bonus for winning the case.
  High score is saved locally in the browser.

## Tech

- Real 3D: [Three.js](https://threejs.org) (r147, vendored in `lib/`),
  toon-shaded characters built from primitives, procedural canvas textures.
- Responsive: the camera automatically pulls back until the whole board fits
  the window, on any screen size or orientation.
- Audio: everything is synthesized live with the Web Audio API — a laid-back
  90 BPM hip-hop-brunch loop (swung boom-bap drums, Rhodes-style chords,
  mellow bass) plus cartoon sound effects. No audio files.
