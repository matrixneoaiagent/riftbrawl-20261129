// Boot and the one loop. Input is read every frame; the world advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one); the
// renderer paints what is there. Two screens: title and play (play covers
// countdown / fight / round over / match over phases inside the world).
//
// Keyboard + mouse for two local players. On match over, SPACE / ENTER / R /
// click rematches. ?seed=N is accepted for compatibility; gameplay is
// deterministic. ?shot=title|fight|round|match stages a scene instead of
// running the loop, paints it twice, and sets window.__shotReady.
import { MAX_FRAME, STEP } from './config.js';
import { createInput } from './input.js';
import { createRenderer, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';
import { createWorld, PHASE_MATCH_OVER } from './world.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld();
const renderer = createRenderer(canvas);

function announce(message) {
  if (status !== null) status.textContent = message;
}

function runShot(name) {
  const scene = stageShot(name, world);
  const events = world.drainEvents();
  renderer.addEvents(events);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, STEP);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  window.__world = world; // read-only inspection hook for tooling; never used by the game itself
  let screen = SCREEN_TITLE;
  let accumulator = 0;
  let last = performance.now();

  function startMatch() {
    world.rematch();
    input.clearQueued();
    screen = SCREEN_PLAY;
    accumulator = 0;
    announce('Fight! Player one Kestrel, player two Oro.');
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    accumulator += dt;

    // confirm: start from title, rematch after match over
    if (input.takeConfirm()) {
      if (screen === SCREEN_TITLE) startMatch();
      else if (screen === SCREEN_PLAY && world.state.phase === PHASE_MATCH_OVER) startMatch();
    }

    if (screen === SCREEN_PLAY) {
      const inputs = [input.takeInput(0), input.takeInput(1)];
      while (accumulator >= STEP) {
        world.step(STEP, inputs);
        accumulator -= STEP;
      }
      renderer.addEvents(world.drainEvents());
    } else {
      accumulator = 0;
    }

    renderer.draw(world.state, screen, dt);
  }

  // Leaving the tab freezes time rather than letting the fight run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) accumulator = 0;
  });

  announce(`${world.state.fighters[0].name} vs ${world.state.fighters[1].name}. Press Space or click to fight.`);
  requestAnimationFrame(frame);
}

if (shot !== null) runShot(shot);
else runGame();
