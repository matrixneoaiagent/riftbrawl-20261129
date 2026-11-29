// Every tuning number, move definition and colour for Riftbrawl in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to the
// window, so no rule below depends on screen size.

export const FIELD = { width: 1280, height: 720 };

/** Stage floor: fighters stand on this line. */
export const GROUND_Y = 560;

/** Fighters cannot walk past these walls (distance from the field edge). */
export const WALL = 48;

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
export const MAX_FRAME = 0.25;

/** Frames of frozen time after a hit lands (hitstop), scaled by move. */
export const HITSTOP_MIN = 3;

/** Seconds a round lasts before it is decided on health. */
export const ROUND_TIME = 99;

/** Rounds needed to win a match (best of three). */
export const ROUNDS_TO_WIN = 2;

/** Seconds of countdown before each round, and pause between rounds. */
export const COUNTDOWN_SECONDS = 2.0;
export const ROUND_OVER_SECONDS = 2.2;

/** Original move set. Ranges in pixels, damage in health points, times in 1/60 s frames. */
export const MOVES = {
  light: {
    name: 'Jab',
    startup: 3,
    active: 3,
    recovery: 9,
    range: 82,
    damage: 4,
    knockback: 200,
    lift: -90,
    hitstop: 3,
    chip: 0,
    blockstun: 9,
  },
  heavy: {
    name: 'Slam',
    startup: 9,
    active: 4,
    recovery: 17,
    range: 122,
    damage: 9,
    knockback: 430,
    lift: -200,
    hitstop: 5,
    chip: 0,
    blockstun: 13,
  },
  special: {
    name: 'Bolt',
    startup: 12,
    active: 1, // spawn the projectile on the first active frame
    recovery: 24,
    range: 0, // range comes from the projectile
    damage: 11,
    knockback: 330,
    lift: -120,
    hitstop: 4,
    chip: 1,
    blockstun: 15,
    projectileSpeed: 760,
    projectileSize: { width: 44, height: 22 },
    cooldown: 45, // frames before another special can start
  },
};

/** Damage taken while blocking (chip damage is applied by the move itself; blocking cuts the rest). */
export const BLOCK_DAMAGE_SCALE = 0.25;
export const BLOCK_KNOCKBACK_SCALE = 0.25;

/** Frames a fighter cannot act after being hit, and after being knocked down. */
export const HURT_STUN = 14;
export const BLOCKSTUN_FRAMES = 10;

/** Height reduction while crouching. */
export const CROUCH_HEIGHT = 76;

/**
 * Two original fighters. Same three-move structure; distinct silhouette, colour,
 * speed, reach and health feel.
 */
export const FIGHTERS = [
  {
    id: 'kestrel',
    name: 'KESTREL',
    tagline: 'fast & light',
    width: 58,
    height: 132,
    maxHealth: 100,
    speed: 250,
    jumpVelocity: 700,
    // multiplies this fighter's move damage / range
    damageScale: 1.0,
    rangeScale: 1.0,
    palette: {
      body: '#3d7bff',
      bodyShade: '#234aa6',
      trim: '#cfe0ff',
      accent: '#ffffff',
      skin: '#ffd9b0',
      hair: '#1c2b52',
      eye: '#10203f',
    },
    silhouette: 'slim', // narrow shoulders, long limbs
  },
  {
    id: 'oro',
    name: 'ORO',
    tagline: 'heavy & strong',
    width: 72,
    height: 140,
    maxHealth: 100,
    speed: 205,
    jumpVelocity: 660,
    damageScale: 1.12,
    rangeScale: 1.06,
    palette: {
      body: '#e8622c',
      bodyShade: '#a33711',
      trim: '#ffd9b0',
      accent: '#fff3e0',
      skin: '#e8b48a',
      hair: '#3a1d10',
      eye: '#2a150b',
    },
    silhouette: 'broad', // wide shoulders, thick limbs
  },
];

export const PALETTE = {
  backdrop: '#0b0d16',
  skyTop: '#141a33',
  skyBottom: '#2a2440',
  hillFar: '#1d2442',
  hillNear: '#242c50',
  ground: '#3a3352',
  groundTop: '#574d75',
  groundLine: '#7a6fa3',
  groundDeep: '#241f38',
  wallGlow: '#4b3f72',
  panel: '#151827',
  panelEdge: '#3a3f5c',
  text: '#f2f4fb',
  muted: '#9aa3c0',
  healthBack: '#3a2030',
  healthFill: '#46d27a',
  healthLow: '#e5534b',
  healthRecent: '#f2c94c',
  blockShimmer: '#9fd8ff',
  sparkHot: '#ffe27a',
  sparkCold: '#ffffff',
  hurtFlash: '#ffffff',
  accentP1: '#3d7bff',
  accentP2: '#e8622c',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

export const GAME_NAME = 'RIFTBRAWL';
export const STAGE_NAME = 'Riftside';
