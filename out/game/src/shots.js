// Deterministic screenshot scenes behind ?shot=title|fight|round|match.
// Each scene stages the real world (same rules, fixed scripted inputs, no
// randomness) and returns which screen to draw; main.js paints it twice and
// sets window.__shotReady for a screenshot tool.
import { COUNTDOWN_SECONDS, ROUND_OVER_SECONDS, STEP } from './config.js';
import { SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const EMPTY = { left: false, right: false, jump: false, crouch: false, block: false, light: false, heavy: false, special: false };

function run(world, steps, in1 = EMPTY, in2 = EMPTY) {
  for (let i = 0; i < steps; i += 1) world.step(STEP, [in1, in2]);
}

function clearCountdown(world) {
  run(world, Math.ceil(COUNTDOWN_SECONDS / STEP) + 2);
}

export function stageShot(name, world) {
  world.rematch();
  if (name === 'title') return { screen: SCREEN_TITLE };

  clearCountdown(world);
  const s = world.state;
  const p1 = s.fighters[0];
  const p2 = s.fighters[1];

  if (name === 'fight') {
    // mid-combat: close distance, player one lands a jab, sparks on screen
    run(world, 24);
    p1.x = 430;
    p2.x = 560;
    p1.facing = 1;
    p2.facing = -1;
    run(world, 2);
    run(world, 1, { ...EMPTY, light: true });
    run(world, 3);
    // player two is blocking a slam attempt in the same frame region
    return { screen: SCREEN_PLAY };
  }

  if (name === 'round') {
    // a round just ended: player one wins round one
    run(world, 30);
    p2.health = 0;
    run(world, 3);
    s.roundsWon[0] = Math.max(1, s.roundsWon[0]);
    return { screen: SCREEN_PLAY };
  }

  if (name === 'match') {
    // match over: player one has won the best-of-three
    s.roundsWon[0] = 1;
    run(world, 20);
    p2.health = 0;
    run(world, 3); // round two won
    run(world, Math.ceil(ROUND_OVER_SECONDS / STEP) + 4);
    return { screen: SCREEN_PLAY };
  }

  // unknown name: plain fighting scene
  run(world, 30);
  return { screen: SCREEN_PLAY };
}
