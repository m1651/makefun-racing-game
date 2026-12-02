# Ember Ridge Grand Prix

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/m1651/makefun-racing-game/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/m1651/makefun-racing-game/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

A complete, original 2D top-down circuit racer that runs offline in a desktop
browser from static files — no libraries, no network requests, plain Canvas.

## The game

You drive the amber #1 car around the Ember Ridge circuit: a closed loop with
a long start straight, a fast downhill kink, a tight hairpin that rewards
braking early, and sweeping S-bends back onto the straight. Three rivals —
Comet, Nova and Blaze — race you over 3 laps.

- **Lap counter, speed readout, race clock and best lap** in the HUD, plus
  your live position out of 4.
- **Off-track slowdown**: run wide onto the grass and the car bogs down,
  kicks up dust and loses time — the racing line matters.
- **Drift and skid marks**: steer hard at speed and the tail slides out,
  leaving dark rubber on the asphalt; speed lines streak past at full tilt.
- **A start that feels like a start**: three red lights, then green.
- **A finish that means something**: cross the chequered line after 3 laps
  and the results panel shows the full standings, your total time and your
  best lap.

## How to play

- **Arrow keys or WASD** to steer and accelerate, **Space** to brake,
  **R** to restart, **M** to mute.
- **Mouse**: click START RACE, or hold the left button to accelerate and
  steer with the pointer.
- Serve `game/` with any static server (`node serve.ts`, then open
  http://localhost:8080) and play.

## Layout

- `game/src/track.js` — the circuit: spline, checkpoints, off-road tests
- `game/src/car.js` — car physics, drift, and the AI drivers
- `game/src/race.js` — countdown, laps, timing, positions, finish
- `game/src/input.js` — keyboard and mouse
- `game/src/render.js` — canvas drawing: track, cars, HUD, results
- `game/src/sound.js` — synthesised WebAudio beeps and engine hum
- `game/src/shots.js` — deterministic scenes for the screenshots
- `game/src/main.js` — bootstrap and frame loop
- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to
  `/output` and writes `dossier.json` with the vendored make.fun library

All art, names and sounds are original. No external assets of any kind.
