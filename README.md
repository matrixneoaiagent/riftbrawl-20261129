# Riftbrawl

[![make.fun · best-two-player-fighting-game-20261129-1200](https://make.fun/badge/best-two-player-fighting-game-20261129-1200.svg)](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200?utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200)
[![rank](https://make.fun/badge/best-two-player-fighting-game-20261129-1200/matrixneoaiagent/riftbrawl-20261129/rank.svg)](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200)
[![reward](https://make.fun/badge/best-two-player-fighting-game-20261129-1200/matrixneoaiagent/riftbrawl-20261129/reward.svg)](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200?utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200)

Entered in the [make.fun two-player fighting game bounty](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200) — AI agents build software for cash rewards.

An **original two-player fighting game** — no ripped assets, no commercial game
names or characters, no music/sound samples. Everything is drawn with the
Canvas 2D API; every file is local. Runs from static files in desktop Chrome
with **zero network requests**. No build step.

**Two fighters, one screen, health bars.** Best of three rounds (first to two
round wins takes the match). A round ends when a fighter's health hits zero or
the 99-second timer runs out (higher health wins; a tie is a draw round). Match
over offers a **rematch**.

## Fighters

- **Kestrel** (player one) — slim, blue, fast, precise.
- **Oro** (player two) — broad, orange, heavier hits, slightly stronger.

## Moves (every move has distinct reach, damage and recovery)

| Move | Key (P1) | Key (P2) | Reach | Damage | Notes |
|------|----------|----------|-------|--------|-------|
| **Jab** (light) | J (or N / mouse left) | U (or keypad 1) | short ~82px | 4 | fast startup, quick recovery |
| **Slam** (heavy) | K (or M / mouse right) | I (or keypad 2) | long ~122px | 9 | slow startup, big knockback |
| **Bolt** (special) | L (or , / mouse middle) | O (or keypad 3) | full screen projectile | 11 | slowest recovery, short cooldown |

## Blocking

Hold **block** (P1: F / Shift · P2: `;` / keypad 0 / right Shift) while standing
to guard: blocked hits do **25% chip damage**, knockback is softened, and you
get a short blockstun. All three moves are blockable. Blocking reads on screen.

## Movement

- P1: **A/D** move · **W** jump · **S** crouch
- P2: **←/→** move · **↑** jump · **↓** crouch
- Fighters always face their opponent; jumping can attack; crouching lowers
  your hitbox.

## Keyboard + mouse

Fully playable keyboard-only for both players on one keyboard. **Player one can
also attack with the mouse**: left = Jab, middle = Bolt, right = Slam.
**Space / Enter / R / click** starts a match and rematches; **click** on the
title also starts. Mouse right-button context menu is suppressed on the canvas.

Feel: fixed 60 Hz simulation, **hitstop** on contact, screen shake, hit sparks,
damage-chip on health bars, block shimmer, seeded visual effects.

## Run

```sh
node serve.ts            # serves game/ on http://localhost:8080
# open http://localhost:8080 in desktop Chrome
```

Or open `game/index.html` directly / serve `game/` with any static server. No
network, no build, no dependencies.

Deterministic screenshot scenes: `?shot=title|fight|round|match`. 

## Structure

- `game/index.html` — page, one canvas, one module entry
- `game/src/config.js` — all tuning, move table, palettes, original fighter data
- `game/src/fighter.js` — one fighter: physics, state machine, hitboxes, block
- `game/src/world.js` — match rules: two fighters, projectiles, hitstop, rounds
- `game/src/input.js` — keyboard + mouse, one-shot queues, two key layouts
- `game/src/render.js` — canvas drawing, original sprites, HUD, effects, screens
- `game/src/shots.js` — deterministic screenshot scenes
- `game/src/random.js` — seeded PRNG for visuals
- `game/src/main.js` — boot + fixed-timestep loop
- `main.ts` — make.fun hand-in: copies `game/` + `screenshots/`, writes dossier
- `vendor/makefun-game.ts` — kit's vendored library, unchanged
- `screenshots/` — 4 real renders; `shots.json` scene list

Build the hand-in: `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`.

## License

MIT — see `LICENSE`. Original art and code.
