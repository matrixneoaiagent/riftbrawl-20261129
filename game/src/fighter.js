// One fighter: position, physics, facing, health, state machine and attack
// frames. No drawing and no input reading here — main.js feeds each fixed step
// a plain `input` snapshot { left, right, jump, crouch, block, light, heavy,
// special } where the attack fields are one-shot presses, not held keys.
import { CROUCH_HEIGHT, FIELD, GROUND_Y, HURT_STUN, MOVES, WALL } from './config.js';

export const STATE_IDLE = 'idle';
export const STATE_WALK = 'walk';
export const STATE_JUMP = 'jump';
export const STATE_CROUCH = 'crouch';
export const STATE_BLOCK = 'block';
export const STATE_ATTACK = 'attack';
export const STATE_HURT = 'hurt';
export const STATE_KO = 'ko';

const GRAVITY = 2100;

export function createFighter(def, slot) {
  const fighter = {
    def,
    slot, // 0 = player one, 1 = player two
    name: def.name,
    width: def.width,
    baseHeight: def.height,
    height: def.height,
    maxHealth: def.maxHealth,
    health: def.maxHealth,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    onGround: true,
    facing: slot === 0 ? 1 : -1, // 1 faces right, -1 faces left
    state: STATE_IDLE,
    // Attack in progress, if state === STATE_ATTACK:
    attack: null, // { move, frame, hasSpawned, hasHit }
    // Frames remaining of stun (hurt / blockstun); cannot act while > 0.
    stun: 0,
    // Frames remaining of special cooldown.
    cooldown: 0,
    // Scratch for world: damage flash timer (seconds), hurt direction.
    flash: 0,
    // Set true for one step when an attack connects; world reads and clears.
    justHit: null,
  };

  function setKo() {
    fighter.state = STATE_KO;
    fighter.attack = null;
    fighter.vx = 0;
    fighter.stun = 0;
  }

  function canAct() {
    return (
      fighter.state !== STATE_KO &&
      fighter.state !== STATE_HURT &&
      fighter.state !== STATE_ATTACK &&
      fighter.stun <= 0
    );
  }

  /** Standing or crouching rectangle for collision. */
  function bodyBox() {
    return { x: fighter.x, y: fighter.y + fighter.baseHeight - fighter.height, width: fighter.width, height: fighter.height };
  }

  /** Active attack hitbox this step, or null. Projectiles are handled by world.js. */
  function hitbox() {
    const a = fighter.attack;
    if (fighter.state !== STATE_ATTACK || a === null) return null;
    const move = MOVES[a.move];
    if (move.projectileSpeed !== undefined) return null; // special is a projectile
    const frame = a.frame;
    if (frame < move.startup || frame >= move.startup + move.active) return null;
    const reach = move.range * fighter.def.rangeScale;
    const top = fighter.y + fighter.baseHeight - fighter.height + (fighter.height > CROUCH_HEIGHT ? 24 : 12);
    const boxHeight = Math.max(28, fighter.height - 48);
    const front = fighter.facing === 1 ? fighter.x + fighter.width : fighter.x - reach;
    return { x: front, y: top, width: reach, height: boxHeight, move: a.move, owner: fighter };
  }

  /** A step of simulation. `blockedAxis` lets world resolve pushing apart. */
  function step(dt, input, opponent) {
    if (fighter.flash > 0) fighter.flash = Math.max(0, fighter.flash - dt);
    if (fighter.cooldown > 0) fighter.cooldown -= 1;
    if (fighter.stun > 0) fighter.stun -= 1;

    // Face the opponent whenever not mid-attack and on the ground plane.
    if (fighter.state !== STATE_ATTACK && fighter.state !== STATE_KO && opponent) {
      const mid = fighter.x + fighter.width / 2;
      const oppMid = opponent.x + opponent.width / 2;
      if (Math.abs(oppMid - mid) > 4) fighter.facing = oppMid > mid ? 1 : -1;
    }

    // Physics first: horizontal velocity applied, gravity, ground.
    fighter.x += fighter.vx * dt;
    fighter.vx *= fighter.onGround ? 0.0001 ** dt : 1 - Math.min(1, 0.8 * dt); // friction on ground, drift in air
    if (!fighter.onGround) fighter.vy += GRAVITY * dt;
    fighter.y += fighter.vy * dt;
    if (fighter.y + fighter.baseHeight >= GROUND_Y) {
      fighter.y = GROUND_Y - fighter.baseHeight;
      fighter.vy = 0;
      fighter.onGround = true;
    } else {
      fighter.onGround = false;
    }
    const minX = WALL;
    const maxX = FIELD.width - WALL - fighter.width;
    if (fighter.x < minX) fighter.x = minX;
    if (fighter.x > maxX) fighter.x = maxX;

    if (fighter.state === STATE_KO) {
      // knocked-out fighters slide to a halt on the floor
      return;
    }

    // Hurt: count down stun, no control.
    if (fighter.state === STATE_HURT) {
      if (fighter.stun <= 0) fighter.state = fighter.onGround ? STATE_IDLE : STATE_JUMP;
      return;
    }

    // Attack: advance frames; no steering mid-attack.
    if (fighter.state === STATE_ATTACK) {
      const a = fighter.attack;
      const move = MOVES[a.move];
      a.frame += 1;
      if (move.projectileSpeed !== undefined && !a.hasSpawned && a.frame >= move.startup) {
        a.hasSpawned = true; // world reads attack.hasSpawned on this step to spawn the projectile
        a.spawnPending = true;
      }
      if (a.frame >= move.startup + move.active + move.recovery) {
        fighter.attack = null;
        fighter.state = fighter.onGround ? STATE_IDLE : STATE_JUMP;
      }
      return;
    }

    if (!canAct()) return;

    // Blocking: hold block; cannot block mid-air. Takes priority over attacks.
    if (input.block && fighter.onGround) {
      fighter.state = STATE_BLOCK;
      fighter.height = CROUCH_HEIGHT + 16;
      fighter.vx = 0;
      return;
    }
    fighter.height = fighter.baseHeight;

    // Start an attack on a one-shot press. Jumping can attack too.
    const moveName = input.light ? 'light' : input.heavy ? 'heavy' : input.special ? 'special' : null;
    if (moveName !== null) {
      if (moveName === 'special' && fighter.cooldown > 0) {
        // cooling down: ignore
      } else {
        if (moveName === 'special') fighter.cooldown = MOVES.special.cooldown;
        fighter.state = STATE_ATTACK;
        fighter.attack = { move: moveName, frame: 0, hasSpawned: false, spawnPending: false, hasHit: false };
        fighter.vx = 0;
        return;
      }
    }

    // Crouch.
    if (input.crouch && fighter.onGround) {
      fighter.state = STATE_CROUCH;
      fighter.height = CROUCH_HEIGHT;
      fighter.vx = 0;
      return;
    }

    // Movement + jump.
    let dir = 0;
    if (input.left) dir -= 1;
    if (input.right) dir += 1;
    fighter.vx = dir * fighter.def.speed;
    if (input.jump && fighter.onGround) {
      fighter.vy = -fighter.def.jumpVelocity;
      fighter.onGround = false;
    }
    fighter.state = !fighter.onGround ? STATE_JUMP : dir !== 0 ? STATE_WALK : STATE_IDLE;
  }

  /**
   * Apply a hit. `knockbackX` is signed (points away from the attacker),
   * `knockbackY` is upward lift (negative). `blockable` hits are softened by
   * blocking. `damage` is already scaled. Blocking works from any side.
   */
  function hurt(damage, knockbackX, knockbackY, blockable) {
    if (fighter.state === STATE_KO) return { blocked: false, applied: 0 };
    const blocking = blockable && fighter.state === STATE_BLOCK;
    const applied = blocking ? damage * 0.25 : damage; // blocked hits do chip damage
    if (blocking) {
      fighter.stun = Math.max(fighter.stun, 11); // blockstun
      fighter.flash = 0.08;
    } else {
      fighter.stun = HURT_STUN;
      fighter.state = STATE_HURT;
      fighter.attack = null;
      fighter.flash = 0.14;
    }
    fighter.health = Math.max(0, fighter.health - applied);
    fighter.vx = knockbackX * (blocking ? 0.25 : 1);
    if (!blocking) {
      if (knockbackY < 0) {
        fighter.vy = knockbackY; // pop upward
        fighter.onGround = false;
      } else {
        fighter.vy = Math.min(fighter.vy, knockbackY);
        if (knockbackY > 0) fighter.onGround = false;
      }
    }
    if (fighter.health <= 0) setKo();
    return { blocked: blocking, applied };
  }

  function reset(x) {
    fighter.health = fighter.maxHealth;
    fighter.x = x;
    fighter.y = GROUND_Y - fighter.baseHeight;
    fighter.vx = 0;
    fighter.vy = 0;
    fighter.onGround = true;
    fighter.facing = fighter.slot === 0 ? 1 : -1;
    fighter.state = STATE_IDLE;
    fighter.height = fighter.baseHeight;
    fighter.attack = null;
    fighter.stun = 0;
    fighter.cooldown = 0;
    fighter.flash = 0;
    fighter.justHit = null;
  }

  return { fighter, step, hurt, hitbox, bodyBox, canAct, reset, setKo };
}
