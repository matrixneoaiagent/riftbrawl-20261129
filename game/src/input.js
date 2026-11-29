// Keyboard + mouse input for two local players. Held keys give a direction;
// attacks are one-shot presses queued as flags and taken once per simulation
// step, so a press between two frames is never lost or counted twice.
// Player one can also attack with the mouse: left = Jab, middle = Bolt,
// right = Slam. A click anywhere also queues "confirm" (start / rematch).
//
// Player one:  A D move · W jump · S crouch · F block · J jab · K slam · L bolt
// Player two:  ← → move · ↑ jump · ↓ crouch · ; block · U jab · I slam · O bolt
// (Player two also works on the numeric keypad: 0 block · 1/2/3 attacks;
//  player one has alternates N/M/, for jab/slam/bolt and Shift for block.)

const P1 = {
  left: ['KeyA'],
  right: ['KeyD'],
  jump: ['KeyW'],
  crouch: ['KeyS'],
  block: ['KeyF', 'ShiftLeft'],
  light: ['KeyJ', 'KeyN'],
  heavy: ['KeyK', 'KeyM'],
  special: ['KeyL', 'Comma'],
};

const P2 = {
  left: ['ArrowLeft'],
  right: ['ArrowRight'],
  jump: ['ArrowUp'],
  crouch: ['ArrowDown'],
  block: ['Numpad0', 'Semicolon', 'ShiftRight'],
  light: ['Numpad1', 'KeyU'],
  heavy: ['Numpad2', 'KeyI'],
  special: ['Numpad3', 'KeyO'],
};

const CONFIRM = ['Space', 'Enter', 'NumpadEnter', 'KeyR'];
const ACTIONS = ['light', 'heavy', 'special'];
const HELD = ['left', 'right', 'jump', 'crouch', 'block'];

function emptyHeld() {
  return { left: false, right: false, jump: false, crouch: false, block: false };
}

export function createInput(target) {
  const keyMaps = [P1, P2];
  const keyToPlayer = new Map(); // code -> { player, action }
  for (let player = 0; player < 2; player += 1) {
    const map = keyMaps[player];
    for (const action of [...HELD, ...ACTIONS]) {
      for (const code of map[action]) keyToPlayer.set(code, { player, action });
    }
  }

  const held = [emptyHeld(), emptyHeld()];
  const queued = [new Set(), new Set()]; // one-shot actions per player
  let confirmQueued = false;

  function onKeyDown(event) {
    const hit = keyToPlayer.get(event.code);
    if (hit !== null && hit !== undefined) {
      if (HELD.includes(hit.action)) held[hit.player][hit.action] = true;
      else if (!event.repeat) queued[hit.player].add(hit.action);
      event.preventDefault();
      return;
    }
    if (CONFIRM.includes(event.code)) {
      if (!event.repeat) confirmQueued = true;
      event.preventDefault();
    }
  }

  function onKeyUp(event) {
    const hit = keyToPlayer.get(event.code);
    if (hit !== null && hit !== undefined && HELD.includes(hit.action)) held[hit.player][hit.action] = false;
  }

  function clearAll() {
    for (const h of held) {
      h.left = false; h.right = false; h.jump = false; h.crouch = false; h.block = false;
    }
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', clearAll);

  // Mouse for player one. Left button = jab, middle = bolt, right = slam.
  target.addEventListener('mousedown', (event) => {
    if (event.button === 0) { queued[0].add('light'); confirmQueued = true; }
    else if (event.button === 1) { queued[0].add('special'); event.preventDefault(); }
    else if (event.button === 2) { queued[0].add('heavy'); event.preventDefault(); }
  });
  target.addEventListener('contextmenu', (event) => event.preventDefault());
  return {
    /** Snapshot for one player; drains that player's one-shot presses. */
    takeInput(player) {
      const h = held[player];
      const q = queued[player];
      const snapshot = {
        left: h.left,
        right: h.right,
        jump: h.jump,
        crouch: h.crouch,
        block: h.block,
        light: q.has('light'),
        heavy: q.has('heavy'),
        special: q.has('special'),
      };
      q.clear();
      return snapshot;
    },
    /** One-shot start/rematch press (Space, Enter, R, or click); drains. */
    takeConfirm() {
      const value = confirmQueued;
      confirmQueued = false;
      return value;
    },
    /** Drop queued presses (used when entering a new phase). */
    clearQueued() {
      queued[0].clear();
      queued[1].clear();
      confirmQueued = false;
    },
  };
}
