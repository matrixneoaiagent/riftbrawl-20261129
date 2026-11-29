// Match rules and simulation: two fighters, projectiles, hitstop, push-apart,
// round timer, round scoring (best of ROUNDS_TO_WIN) and match result.
// No drawing, no input reading, no randomness: step() is fully deterministic.
import {
  COUNTDOWN_SECONDS,
  FIELD,
  FIGHTERS,
  GROUND_Y,
  HITSTOP_MIN,
  MOVES,
  ROUND_OVER_SECONDS,
  ROUND_TIME,
  ROUNDS_TO_WIN,
  WALL,
} from './config.js';
import { createFighter, STATE_KO } from './fighter.js';

export const PHASE_COUNTDOWN = 'countdown';
export const PHASE_FIGHT = 'fight';
export const PHASE_ROUND_OVER = 'roundOver';
export const PHASE_MATCH_OVER = 'matchOver';

export const EVENT_HIT = 'hit';
export const EVENT_BLOCK = 'block';
export const EVENT_KO = 'ko';
export const EVENT_ROUND = 'round';
export const EVENT_MATCH = 'match';
export const EVENT_PROJECTILE = 'projectile';

const EMPTY_INPUT = { left: false, right: false, jump: false, crouch: false, block: false, light: false, heavy: false, special: false };

function overlaps(a, b) {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

export function createWorld() {
  const p1 = createFighter(FIGHTERS[0], 0);
  const p2 = createFighter(FIGHTERS[1], 1);
  const fighters = [p1, p2];

  const state = {
    fighters: [p1.fighter, p2.fighter],
    projectiles: [], // { x, y, width, height, vx, owner, damage, knockback, lift, color }
    phase: PHASE_COUNTDOWN,
    phaseTimer: COUNTDOWN_SECONDS,
    roundTime: ROUND_TIME,
    round: 1,
    roundsWon: [0, 0],
    matchWinner: null, // slot or null while undecided
    roundWinner: null, // slot, 'draw', or null
    hitstop: 0, // frames of frozen time after a hit
    shake: 0, // seconds of camera shake remaining
    time: 0, // seconds of fight time this round
    events: [], // drained by the renderer each frame
  };

  function emit(type, data) {
    state.events.push({ type, ...data });
  }

  function drainEvents() {
    const out = state.events;
    state.events = [];
    return out;
  }

  function resetRound() {
    const leftX = FIELD.width * 0.28 - p1.fighter.width / 2;
    const rightX = FIELD.width * 0.72 - p2.fighter.width / 2;
    p1.reset(leftX);
    p2.reset(rightX);
    p1.fighter.facing = 1;
    p2.fighter.facing = -1;
    state.projectiles = [];
    state.roundTime = ROUND_TIME;
    state.time = 0;
    state.roundWinner = null;
    state.hitstop = 0;
    state.phase = PHASE_COUNTDOWN;
    state.phaseTimer = COUNTDOWN_SECONDS;
  }

  function startMatch() {
    state.round = 1;
    state.roundsWon = [0, 0];
    state.matchWinner = null;
    resetRound();
  }

  function applyHit(target, attacker, moveName, knockbackSign, hitX, hitY) {
    const move = MOVES[moveName];
    const damage = move.damage * attacker.def.damageScale;
    const result = target.hurt(
      damage,
      move.knockback * knockbackSign,
      move.lift,
      true, // all three moves are blockable
    );
    const hitstop = result.blocked ? Math.max(1, move.hitstop - 2) : Math.max(HITSTOP_MIN, move.hitstop);
    state.hitstop = Math.max(state.hitstop, hitstop);
    state.shake = Math.max(state.shake, result.blocked ? 0.05 : 0.09 + move.damage * 0.004);
    emit(result.blocked ? EVENT_BLOCK : EVENT_HIT, {
      x: hitX,
      y: hitY,
      slot: target.slot,
      by: attacker.slot,
      move: moveName,
      damage: result.applied,
      blocked: result.blocked,
    });
    if (target.fighter.state === STATE_KO) emit(EVENT_KO, { slot: target.slot });
  }

  function spawnProjectile(fighter) {
    const move = MOVES.special;
    const size = move.projectileSize;
    const y = fighter.y + fighter.baseHeight - fighter.height + fighter.height * 0.42 - size.height / 2;
    state.projectiles.push({
      x: fighter.facing === 1 ? fighter.x + fighter.width : fighter.x - size.width,
      y,
      width: size.width,
      height: size.height,
      vx: move.projectileSpeed * fighter.facing,
      owner: fighter.slot,
      damage: move.damage * fighter.def.damageScale,
      knockback: move.knockback,
      lift: move.lift,
      color: fighter.def.palette.accent,
      bodyColor: fighter.def.palette.body,
      age: 0,
    });
    emit(EVENT_PROJECTILE, { slot: fighter.slot });
  }

  function pushApart() {
    const a = p1.fighter;
    const b = p2.fighter;
    const ab = { x: a.x, y: a.y + a.baseHeight - a.height, width: a.width, height: a.height };
    const bb = { x: b.x, y: b.y + b.baseHeight - b.height, width: b.width, height: b.height };
    if (!overlaps(ab, bb)) return;
    // Only separate horizontally; jumping over the opponent stays possible.
    if (ab.y + ab.height <= bb.y + 8 || bb.y + bb.height <= ab.y + 8) return;
    const overlapX = Math.min(ab.x + ab.width, bb.x + bb.width) - Math.max(ab.x, bb.x);
    if (overlapX <= 0) return;
    const push = overlapX / 2 + 0.5;
    const aFirst = ab.x + ab.width / 2 <= bb.x + bb.width / 2;
    a.x += aFirst ? -push : push;
    b.x += aFirst ? push : -push;
    const minX = WALL;
    const maxA = FIELD.width - WALL - a.width;
    const maxB = FIELD.width - WALL - b.width;
    if (a.x < minX) { b.x += minX - a.x; a.x = minX; }
    if (a.x > maxA) { b.x -= a.x - maxA; a.x = maxA; }
    if (b.x < minX) { a.x += minX - b.x; b.x = minX; }
    if (b.x > maxB) { a.x -= b.x - maxB; b.x = maxB; }
  }

  function endRound(winnerSlot) {
    state.roundWinner = winnerSlot;
    if (winnerSlot !== null && winnerSlot !== 'draw') {
      state.roundsWon[winnerSlot] += 1;
      emit(EVENT_ROUND, { winner: winnerSlot, round: state.round, roundsWon: [...state.roundsWon] });
    } else {
      emit(EVENT_ROUND, { winner: 'draw', round: state.round, roundsWon: [...state.roundsWon] });
    }
    state.projectiles = [];
    state.phase = PHASE_ROUND_OVER;
    state.phaseTimer = ROUND_OVER_SECONDS;
    // no sliding between rounds
    p1.fighter.vx = 0;
    p2.fighter.vx = 0;
    if (state.roundsWon[0] >= ROUNDS_TO_WIN || state.roundsWon[1] >= ROUNDS_TO_WIN) {
      // match ends after this round's banner
      state.matchWinner = state.roundsWon[0] >= ROUNDS_TO_WIN ? 0 : 1;
    }
  }

  /** One fixed step. inputs[0] and inputs[1] are per-player snapshots. */
  function step(dt, inputs) {
    state.time += dt;

    // Hitstop freezes the simulation briefly; phase timers keep running.
    const frozen = state.hitstop > 0;
    if (state.hitstop > 0) state.hitstop -= 1;
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt);

    if (state.phase === PHASE_COUNTDOWN) {
      state.phaseTimer -= dt;
      // settle fighters without input
      if (!frozen) {
        p1.step(dt, EMPTY_INPUT, p2.fighter);
        p2.step(dt, EMPTY_INPUT, p1.fighter);
        pushApart();
      }
      if (state.phaseTimer <= 0) {
        state.phase = PHASE_FIGHT;
        state.roundTime = ROUND_TIME;
      }
      return;
    }

    if (state.phase === PHASE_ROUND_OVER) {
      state.phaseTimer -= dt;
      if (!frozen) {
        p1.step(dt, EMPTY_INPUT, p2.fighter);
        p2.step(dt, EMPTY_INPUT, p1.fighter);
      }
      if (state.phaseTimer <= 0) {
        if (state.matchWinner !== null) {
          state.phase = PHASE_MATCH_OVER;
          emit(EVENT_MATCH, { winner: state.matchWinner });
        } else {
          state.round += 1;
          resetRound();
          // skip a beat: short countdown handled inside resetRound
        }
      }
      return;
    }

    if (state.phase === PHASE_MATCH_OVER) {
      if (!frozen) {
        p1.step(dt, EMPTY_INPUT, p2.fighter);
        p2.step(dt, EMPTY_INPUT, p1.fighter);
      }
      return;
    }

    // ---- PHASE_FIGHT ----
    if (frozen) return;

    p1.step(dt, inputs[0], p2.fighter);
    p2.step(dt, inputs[1], p1.fighter);
    pushApart();

    // projectile spawning
    for (const { fighter } of fighters) {
      if (fighter.attack !== null && fighter.attack.spawnPending) {
        fighter.attack.spawnPending = false;
        spawnProjectile(fighter);
      }
    }

    // melee hits
    for (let a = 0; a < 2; a += 1) {
      const attacker = fighters[a];
      const target = fighters[1 - a];
      const box = attacker.hitbox();
      if (box === null || attacker.fighter.attack.hasHit) continue;
      const targetBox = target.bodyBox();
      if (!overlaps(box, targetBox)) continue;
      attacker.fighter.attack.hasHit = true;
      const hitX = targetBox.x + targetBox.width / 2;
      const hitY = Math.max(box.y, targetBox.y) + Math.min(box.height, targetBox.height) / 2;
      const sign = attacker.fighter.facing;
      applyHit(target, attacker.fighter, box.move, sign, hitX, hitY);
    }

    // projectiles
    for (let i = state.projectiles.length - 1; i >= 0; i -= 1) {
      const p = state.projectiles[i];
      p.age += 1;
      p.x += p.vx * dt;
      const target = fighters[1 - p.owner];
      const targetBox = target.bodyBox();
      if (overlaps(p, targetBox)) {
        const move = MOVES.special;
        const result = target.hurt(p.damage, move.knockback * Math.sign(p.vx), move.lift, true);
        state.hitstop = Math.max(state.hitstop, result.blocked ? 1 : move.hitstop);
        state.shake = Math.max(state.shake, result.blocked ? 0.05 : 0.11);
        emit(result.blocked ? EVENT_BLOCK : EVENT_HIT, {
          x: p.x + p.width / 2,
          y: p.y + p.height / 2,
          slot: target.slot,
          by: p.owner,
          move: 'special',
          damage: result.applied,
          blocked: result.blocked,
        });
        if (target.fighter.state === STATE_KO) emit(EVENT_KO, { slot: target.slot });
        state.projectiles.splice(i, 1);
        continue;
      }
      if (p.x + p.width < -40 || p.x > FIELD.width + 40) state.projectiles.splice(i, 1);
    }

    // round resolution
    const ko0 = p1.fighter.state === STATE_KO || p1.fighter.health <= 0;
    const ko1 = p2.fighter.state === STATE_KO || p2.fighter.health <= 0;
    if (ko0 || ko1) {
      const winner = ko0 && ko1 ? 'draw' : ko0 ? 1 : 0;
      endRound(winner);
      return;
    }

    state.roundTime -= dt;
    if (state.roundTime <= 0) {
      state.roundTime = 0;
      const h0 = p1.fighter.health;
      const h1 = p2.fighter.health;
      endRound(h0 === h1 ? 'draw' : h0 > h1 ? 0 : 1);
    }
  }

  function rematch() {
    startMatch();
  }

  startMatch();

  return { state, step, drainEvents, rematch, resetRound };
}
