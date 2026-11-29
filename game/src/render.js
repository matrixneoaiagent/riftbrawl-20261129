// Drawing only: world state + screen in, pixels out. Fighters are original
// canvas-drawn sprites (no image assets): slim vs broad silhouettes, distinct
// colours, pose per state. A particle pool draws hit sparks; camera shake on
// hits; a fixed 1280x720 playfield scaled to fit the window.
import { FIELD, FIGHTERS, FONT, GAME_NAME, GROUND_Y, MOVES, PALETTE, ROUNDS_TO_WIN, STAGE_NAME } from './config.js';
import { STATE_ATTACK, STATE_BLOCK, STATE_CROUCH, STATE_HURT, STATE_IDLE, STATE_JUMP, STATE_KO, STATE_WALK } from './fighter.js';
import { PHASE_COUNTDOWN, PHASE_MATCH_OVER, PHASE_ROUND_OVER } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';

const SPARK_POOL = 96;
const HEALTH_CHIP_SPEED = 1.6; // how fast the "recent damage" bar drains

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const sparks = [];
  for (let i = 0; i < SPARK_POOL; i += 1) sparks.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 1, color: '#fff', size: 2 });
  let sparkCursor = 0;
  // recent-damage ghost bar per fighter
  const chip = [100, 100];
  // per-fighter idle animation clock offset
  let clock = 0;

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  function text(value, x, y, size, color, align, weight) {
    context.font = `${weight ?? 'normal'} ${size}px ${FONT}`;
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  // ---- sparks ----
  function burst(x, y, color, count, power) {
    for (let i = 0; i < count; i += 1) {
      const s = sparks[sparkCursor];
      sparkCursor = (sparkCursor + 1) % SPARK_POOL;
      const angle = (Math.PI * 2 * i) / count + Math.sin(x + y + i) * 0.4;
      const speed = power * (0.4 + ((i * 37) % 10) / 10);
      s.active = true;
      s.x = x;
      s.y = y;
      s.vx = Math.cos(angle) * speed;
      s.vy = Math.sin(angle) * speed - power * 0.3;
      s.life = 0;
      s.max = 0.22 + ((i * 13) % 10) / 40;
      s.color = i % 3 === 0 ? PALETTE.sparkHot : color;
      s.size = 2 + (i % 3);
    }
  }

  function updateSparks(dt) {
    for (const s of sparks) {
      if (!s.active) continue;
      s.life += dt;
      if (s.life >= s.max) { s.active = false; continue; }
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vy += 900 * dt;
      s.vx *= 1 - 3 * dt;
    }
  }

  function drawSparks() {
    for (const s of sparks) {
      if (!s.active) continue;
      const alpha = 1 - s.life / s.max;
      context.globalAlpha = alpha;
      context.fillStyle = s.color;
      const size = s.size * alpha;
      context.fillRect(s.x - size / 2, s.y - size / 2, size, size);
    }
    context.globalAlpha = 1;
  }

  /** Feed world events (hit / block / ko) into effects. */
  function addEvents(events) {
    for (const e of events) {
      if (e.type === 'hit') burst(e.x, e.y, PALETTE.sparkHot, e.move === 'heavy' || e.move === 'special' ? 14 : 9, e.move === 'heavy' || e.move === 'special' ? 320 : 230);
      else if (e.type === 'block') burst(e.x, e.y, PALETTE.blockShimmer, 7, 170);
      else if (e.type === 'ko') burst(e.x ?? FIELD.width / 2, e.y ?? GROUND_Y - 60, PALETTE.sparkHot, 18, 380);
    }
  }

  // ---- stage ----
  function drawStage() {
    const w = FIELD.width;
    const h = FIELD.height;
    const sky = context.createLinearGradient(0, 0, 0, GROUND_Y);
    sky.addColorStop(0, PALETTE.skyTop);
    sky.addColorStop(1, PALETTE.skyBottom);
    context.fillStyle = sky;
    context.fillRect(0, 0, w, h);

    // rift glow behind the action
    const glow = context.createRadialGradient(w / 2, GROUND_Y, 40, w / 2, GROUND_Y, 520);
    glow.addColorStop(0, 'rgba(123, 98, 200, 0.28)');
    glow.addColorStop(1, 'rgba(123, 98, 200, 0)');
    context.fillStyle = glow;
    context.fillRect(0, 0, w, GROUND_Y);

    // far hills
    context.fillStyle = PALETTE.hillFar;
    context.beginPath();
    context.moveTo(0, GROUND_Y);
    for (let x = 0; x <= w; x += 64) {
      const peak = GROUND_Y - 120 - Math.sin(x * 0.011) * 46 - Math.sin(x * 0.031 + 2) * 22;
      context.lineTo(x, peak);
    }
    context.lineTo(w, GROUND_Y);
    context.closePath();
    context.fill();

    // near hills
    context.fillStyle = PALETTE.hillNear;
    context.beginPath();
    context.moveTo(0, GROUND_Y);
    for (let x = 0; x <= w; x += 64) {
      const peak = GROUND_Y - 64 - Math.sin(x * 0.017 + 1) * 30;
      context.lineTo(x, peak);
    }
    context.lineTo(w, GROUND_Y);
    context.closePath();
    context.fill();

    // side pillars framing the stage
    context.fillStyle = PALETTE.groundDeep;
    context.fillRect(0, 0, 34, h);
    context.fillRect(w - 34, 0, 34, h);
    context.fillStyle = PALETTE.wallGlow;
    context.fillRect(32, 0, 2, h);
    context.fillRect(w - 34, 0, 2, h);

    // ground
    context.fillStyle = PALETTE.ground;
    context.fillRect(0, GROUND_Y, w, h - GROUND_Y);
    context.fillStyle = PALETTE.groundTop;
    context.fillRect(0, GROUND_Y, w, 6);
    context.fillStyle = PALETTE.groundLine;
    context.fillRect(0, GROUND_Y + 6, w, 2);
    // floor chevrons
    context.strokeStyle = 'rgba(122, 111, 163, 0.35)';
    context.lineWidth = 2;
    for (let x = 80; x < w - 80; x += 96) {
      context.beginPath();
      context.moveTo(x, GROUND_Y + 34);
      context.lineTo(x + 18, GROUND_Y + 50);
      context.lineTo(x + 36, GROUND_Y + 34);
      context.stroke();
    }
    context.fillStyle = PALETTE.groundDeep;
    context.fillRect(0, GROUND_Y + 96, w, h - GROUND_Y - 96);
  }

  // ---- fighters ----
  function roundRect(x, y, w, h, r) {
    context.beginPath();
    context.moveTo(x + r, y);
    context.arcTo(x + w, y, x + w, y + h, r);
    context.arcTo(x + w, y + h, x, y + h, r);
    context.arcTo(x, y + h, x, y, r);
    context.arcTo(x, y, x + w, y, r);
    context.closePath();
  }

  function drawFighter(f, t) {
    const def = f.def;
    const pal = def.palette;
    const broad = def.silhouette === 'broad';
    const cx = f.x + f.width / 2;
    const feetY = f.y + f.baseHeight;
    const squash = f.height / f.baseHeight; // crouch/block shrink
    const hurtFlash = f.flash > 0;
    const ko = f.state === STATE_KO;

    // shadow
    context.fillStyle = 'rgba(0,0,0,0.35)';
    context.beginPath();
    context.ellipse(cx, GROUND_Y + 4, f.width * 0.62, 9, 0, 0, Math.PI * 2);
    context.fill();

    context.save();
    context.translate(cx, feetY);

    if (ko) {
      // knocked out: fall over
      context.rotate((f.facing * Math.PI) / 2.6);
      context.translate(0, -8);
    } else {
      // hurt lean / attack lean
      let lean = 0;
      if (f.state === STATE_HURT) lean = -f.facing * 0.22;
      if (f.state === STATE_ATTACK) lean = f.facing * 0.1;
      if (f.state === STATE_BLOCK) lean = -f.facing * 0.08;
      context.rotate(lean);
    }

    const dir = f.facing;
    const bodyW = (broad ? 46 : 34) * (f.state === STATE_BLOCK ? 1.05 : 1);
    const bodyH = 58 * squash;
    const legH = 46 * squash;
    const headR = broad ? 19 : 17;
    const bodyTop = -(legH + bodyH);
    const bob = f.state === STATE_WALK ? Math.sin(t * 14) * 3 : f.state === STATE_IDLE ? Math.sin(t * 3 + f.slot) * 1.5 : 0;
    const airTuck = !f.onGround && !ko ? -6 : 0;

    // hurt flash tint
    const bodyColor = hurtFlash ? PALETTE.hurtFlash : pal.body;
    const shadeColor = hurtFlash ? '#dde4f0' : pal.bodyShade;

    // ---- legs ----
    const legColor = hurtFlash ? PALETTE.hurtFlash : pal.bodyShade;
    const stride = f.state === STATE_WALK ? Math.sin(t * 14) * 10 : 0;
    const legW = broad ? 15 : 11;
    // back leg
    context.fillStyle = shadeColor;
    roundRect(-legW + (dir === 1 ? -2 : 2) - stride * 0.4, -(legH) + airTuck, legW, legH - 4, 4);
    context.fill();
    // front leg
    context.fillStyle = legColor;
    roundRect((dir === 1 ? 1 : -1 - legW) + stride * 0.4, -(legH - 2) + airTuck, legW, legH - 4, 4);
    context.fill();
    // feet
    context.fillStyle = pal.hair;
    roundRect(-legW + (dir === 1 ? -2 : 2) - stride * 0.4 + (dir === 1 ? -3 : 3), -6 + airTuck, legW + 3, 7, 2);
    context.fill();
    roundRect((dir === 1 ? 1 : -1 - legW) + stride * 0.4 + (dir === 1 ? 2 : -2), -6 + airTuck, legW + 3, 7, 2);
    context.fill();

    // ---- torso ----
    const ty = bodyTop + bob + airTuck;
    context.fillStyle = bodyColor;
    roundRect(-bodyW / 2, ty, bodyW, bodyH, broad ? 10 : 8);
    context.fill();
    // shading on the back side
    context.fillStyle = shadeColor;
    context.globalAlpha = 0.55;
    roundRect(dir === 1 ? -bodyW / 2 : bodyW / 2 - 10, ty + 3, 10, bodyH - 6, 4);
    context.fill();
    context.globalAlpha = 1;
    // chest emblem
    context.fillStyle = pal.trim;
    const emblemX = dir === 1 ? 2 : -2;
    context.beginPath();
    context.moveTo(emblemX, ty + bodyH * 0.30);
    context.lineTo(emblemX + 5, ty + bodyH * 0.44);
    context.lineTo(emblemX, ty + bodyH * 0.58);
    context.lineTo(emblemX - 5, ty + bodyH * 0.44);
    context.closePath();
    context.fill();
    // belt
    context.fillStyle = pal.hair;
    context.fillRect(-bodyW / 2, ty + bodyH - 12, bodyW, 5);

    // ---- arms ----
    const armW = broad ? 13 : 9;
    const shoulderY = ty + 8;
    const armLen = (broad ? 34 : 32) * squash;

    function drawArm(sideSign, pose) {
      // pose: { angle, reach }
      context.save();
      context.translate(sideSign * (bodyW / 2 - 2) + (dir === 1 ? 1 : -1), shoulderY);
      context.rotate(pose.angle);
      context.fillStyle = pal.skin;
      roundRect(-armW / 2, 0, armW, armLen * pose.reach, armW / 2);
      context.fill();
      // sleeve
      context.fillStyle = bodyColor;
      roundRect(-armW / 2, 0, armW, Math.min(armLen * pose.reach, 12), armW / 2);
      context.fill();
      // fist
      context.fillStyle = pal.skin;
      context.beginPath();
      context.arc(0, armLen * pose.reach, armW * 0.62, 0, Math.PI * 2);
      context.fill();
      context.restore();
    }

    const front = dir === 1 ? 1 : -1;
    const back = -front;

    if (f.state === STATE_BLOCK) {
      // guard: both arms up
      drawArm(front, { angle: -dir * 0.9, reach: 0.62 });
      drawArm(back, { angle: dir * 0.9 + Math.PI * 0.92, reach: 0.55 });
      // shimmer
      context.strokeStyle = 'rgba(159, 216, 255, 0.55)';
      context.lineWidth = 3;
      context.beginPath();
      context.arc(front * (bodyW / 2 + 8), shoulderY + 8, 20, -Math.PI / 2, Math.PI / 2, front === -1);
      context.stroke();
    } else if (f.state === STATE_ATTACK && f.attack) {
      const move = MOVES[f.attack.move];
      const total = move.startup + move.active + move.recovery;
      const progress = Math.min(1, f.attack.frame / total);
      if (f.attack.move === 'special') {
        // casting pose: both arms forward, glow at the fist
        const raise = Math.sin(Math.min(1, progress * 1.4) * Math.PI);
        drawArm(front, { angle: dir * (0.5 - raise * 0.9), reach: 0.7 + raise * 0.3 });
        drawArm(back, { angle: -dir * (0.4 + raise * 0.6) + Math.PI, reach: 0.6 });
        const glowR = 10 + raise * 8;
        const gx = front * (bodyW / 2 + armLen * 0.7 + 6);
        const grad = context.createRadialGradient(gx, shoulderY + armLen * 0.55, 2, gx, shoulderY + armLen * 0.55, glowR + 8);
        grad.addColorStop(0, pal.accent);
        grad.addColorStop(1, 'rgba(255,255,255,0)');
        context.fillStyle = grad;
        context.beginPath();
        context.arc(gx, shoulderY + armLen * 0.55, glowR + 8, 0, Math.PI * 2);
        context.fill();
      } else {
        // melee: back arm guards, front arm extends; heavy winds up first
        let extend = 0;
        if (f.attack.move === 'heavy') {
          if (progress < move.startup / total) extend = -0.35 * (progress / (move.startup / total)); // wind up back
          else extend = Math.min(1, (progress - move.startup / total) / (move.active / total + 0.001));
        } else {
          extend = progress < move.startup / total ? 0.2 : 1 - (progress - move.startup / total) / (1 - move.startup / total) * 0.55;
        }
        const swing = f.attack.move === 'heavy' ? 1.25 : 1.0;
        drawArm(back, { angle: Math.PI * 0.85 * back + 0.2, reach: 0.55 });
        drawArm(front, { angle: dir * (0.75 - extend * swing), reach: 0.55 + extend * 0.75 });
        // motion streak
        if (extend > 0.4) {
          context.strokeStyle = 'rgba(255,255,255,0.4)';
          context.lineWidth = 4;
          context.beginPath();
          const reachNow = (bodyW / 2 + armLen * (0.55 + extend * 0.75));
          context.arc(front * reachNow, shoulderY + 6, 26, -0.5 * dir, 0.5 * dir, dir === -1);
          context.stroke();
        }
      }
    } else if (f.state === STATE_JUMP) {
      drawArm(front, { angle: -dir * 0.7 + Math.PI * 0.1, reach: 0.8 });
      drawArm(back, { angle: dir * 0.6 + Math.PI * 0.9, reach: 0.7 });
    } else {
      // idle/walk/crouch/hurt resting arms
      const sway = f.state === STATE_WALK ? Math.sin(t * 14) * 0.12 : 0;
      drawArm(front, { angle: Math.PI * 0.06 * dir + sway, reach: 0.85 });
      drawArm(back, { angle: Math.PI + Math.PI * 0.06 * dir - sway, reach: 0.85 });
    }

    // ---- head ----
    const headY = ty - headR + 4 + bob * 0.5;
    // neck
    context.fillStyle = pal.skin;
    context.fillRect(-4, headY + headR - 4, 8, 8);
    // hair / helmet back
    context.fillStyle = pal.hair;
    context.beginPath();
    context.arc(0, headY, headR + 2, 0, Math.PI * 2);
    context.fill();
    // face
    context.fillStyle = hurtFlash ? PALETTE.hurtFlash : pal.skin;
    context.beginPath();
    context.arc(0, headY + 1, headR - 2, 0, Math.PI * 2);
    context.fill();
    // hair fringe on top + swept back
    context.fillStyle = pal.hair;
    context.beginPath();
    context.arc(0, headY, headR - 1, Math.PI, Math.PI * 2);
    context.fill();
    context.beginPath();
    context.arc(-dir * 4, headY - 2, headR * 0.55, Math.PI * 0.9, Math.PI * 1.9);
    context.fill();
    // eye (facing side)
    context.fillStyle = pal.eye;
    context.beginPath();
    context.arc(dir * 5, headY + 2, 2.4, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#ffffff';
    context.beginPath();
    context.arc(dir * 5 + 0.8, headY + 1.4, 0.8, 0, Math.PI * 2);
    context.fill();
    // headband
    context.fillStyle = pal.accent;
    context.fillRect(-headR, headY - 4, headR * 2, 3.5);

    context.restore();
  }

  function drawProjectile(p) {
    context.save();
    const cx = p.x + p.width / 2;
    const cy = p.y + p.height / 2;
    const grad = context.createLinearGradient(p.x, cy, p.x + p.width, cy);
    grad.addColorStop(0, 'rgba(255,255,255,0)');
    grad.addColorStop(0.4, p.bodyColor);
    grad.addColorStop(1, p.color);
    context.fillStyle = grad;
    roundRect(p.x, p.y, p.width, p.height, p.height / 2);
    context.fill();
    context.fillStyle = '#ffffff';
    context.beginPath();
    context.arc(p.vx > 0 ? p.x + p.width - 6 : p.x + 6, cy, 4, 0, Math.PI * 2);
    context.fill();
    // trail
    context.globalAlpha = 0.4;
    context.fillStyle = p.bodyColor;
    roundRect(p.vx > 0 ? p.x - 14 : p.x + p.width, p.y + p.height / 2 - 3, 14, 6, 3);
    context.fill();
    context.restore();
  }

  // ---- HUD ----
  function drawHealthBar(f, chipValue, x, width, alignRight) {
    const pal = f.def.palette;
    const hp = f.health / f.maxHealth;
    const barY = 46;
    const barH = 24;
    // frame
    context.fillStyle = PALETTE.panelEdge;
    context.fillRect(x - 3, barY - 3, width + 6, barH + 6);
    context.fillStyle = PALETTE.healthBack;
    context.fillRect(x, barY, width, barH);
    // recent-damage chip
    const chipW = (chipValue / 100) * width;
    context.fillStyle = PALETTE.healthRecent;
    if (alignRight) context.fillRect(x + width - chipW, barY, chipW, barH);
    else context.fillRect(x, barY, chipW, barH);
    // health
    const hpW = hp * width;
    context.fillStyle = hp > 0.3 ? PALETTE.healthFill : PALETTE.healthLow;
    if (alignRight) context.fillRect(x + width - hpW, barY, hpW, barH);
    else context.fillRect(x, barY, hpW, barH);
    // gloss
    context.fillStyle = 'rgba(255,255,255,0.12)';
    context.fillRect(x, barY, width, barH / 3);
    // name + tag
    const nameX = alignRight ? x + width : x;
    context.fillStyle = pal.body;
    context.font = `bold 24px ${FONT}`;
    context.textAlign = alignRight ? 'right' : 'left';
    context.textBaseline = 'alphabetic';
    context.fillText(f.name, nameX, barY - 10);
    // hp number
    context.fillStyle = PALETTE.text;
    context.font = `bold 16px ${FONT}`;
    context.textAlign = 'center';
    context.fillText(String(Math.ceil(f.health)), x + width / 2, barY + barH - 5);
  }

  function drawRoundPips(slot, x, alignRight, won) {
    const r = 6;
    const gap = 18;
    for (let i = 0; i < ROUNDS_TO_WIN; i += 1) {
      const px = alignRight ? x - i * gap : x + i * gap;
      context.beginPath();
      context.arc(px, 84, r, 0, Math.PI * 2);
      if (i < won) {
        context.fillStyle = slot === 0 ? PALETTE.accentP1 : PALETTE.accentP2;
        context.fill();
      } else {
        context.strokeStyle = PALETTE.muted;
        context.lineWidth = 2;
        context.stroke();
      }
    }
  }

  function drawHud(state) {
    const w = FIELD.width;
    const barW = 430;
    const margin = 36;
    const [a, b] = state.fighters;
    // chip bars trail real health
    const speed = HEALTH_CHIP_SPEED;
    chip[0] += ((a.health / a.maxHealth) * 100 - chip[0]) * Math.min(1, speed * 0.016);
    chip[1] += ((b.health / b.maxHealth) * 100 - chip[1]) * Math.min(1, speed * 0.016);
    drawHealthBar(a, chip[0], margin, barW, false);
    drawHealthBar(b, chip[1], w - margin - barW, barW, true);
    // round pips
    drawRoundPips(0, margin + 10, false, state.roundsWon[0]);
    drawRoundPips(1, w - margin - 10, true, state.roundsWon[1]);
    // timer + round
    const cx = w / 2;
    context.fillStyle = PALETTE.panel;
    context.fillRect(cx - 52, 30, 104, 62);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.strokeRect(cx - 52, 30, 104, 62);
    const secs = Math.max(0, Math.ceil(state.roundTime));
    context.fillStyle = state.roundTime < 10 ? PALETTE.healthLow : PALETTE.text;
    context.font = `bold 34px ${FONT}`;
    context.textAlign = 'center';
    context.fillText(String(secs).padStart(2, '0'), cx, 74);
    context.fillStyle = PALETTE.muted;
    context.font = `600 13px ${FONT}`;
    context.fillText(`ROUND ${state.round}`, cx, 28);
    // stage name
    context.fillStyle = PALETTE.muted;
    context.font = `12px ${FONT}`;
    context.fillText(STAGE_NAME.toUpperCase(), cx, 106);
  }

  function drawBanner(title, subtitle, accent) {
    const cx = FIELD.width / 2;
    const cy = FIELD.height / 2;
    context.fillStyle = 'rgba(11, 13, 22, 0.55)';
    context.fillRect(0, cy - 110, FIELD.width, 200);
    context.fillStyle = accent ?? PALETTE.text;
    context.font = `bold 64px ${FONT}`;
    context.textAlign = 'center';
    context.textBaseline = 'alphabetic';
    context.fillText(title, cx, cy - 20);
    if (subtitle) {
      context.fillStyle = PALETTE.muted;
      context.font = `24px ${FONT}`;
      context.fillText(subtitle, cx, cy + 28);
    }
  }

  function drawTitle(state) {
    const cx = FIELD.width / 2;
    // dim
    context.fillStyle = 'rgba(11, 13, 22, 0.72)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);

    context.textAlign = 'center';
    context.fillStyle = PALETTE.accentP1;
    context.font = `bold 92px ${FONT}`;
    context.fillText(GAME_NAME, cx, 168);
    context.fillStyle = PALETTE.muted;
    context.font = `22px ${FONT}`;
    context.fillText(`an original two-player fighting game · ${STAGE_NAME}`, cx, 210);

    drawControlsPanel();

    context.fillStyle = PALETTE.sparkHot;
    context.font = `bold 26px ${FONT}`;
    context.fillText('Press SPACE, ENTER or CLICK to fight', cx, FIELD.height - 56);
    context.fillStyle = PALETTE.muted;
    context.font = `17px ${FONT}`;
    context.fillText(`Best of ${ROUNDS_TO_WIN * 2 - 1} rounds · block chips, don't whiff`, cx, FIELD.height - 24);
  }

  function drawControlsPanel() {
    const cx = FIELD.width / 2;
    const panelW = 880;
    const panelH = 250;
    const x = cx - panelW / 2;
    const y = 260;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, panelW, panelH);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.strokeRect(x, y, panelW, panelH);

    // column headers
    context.textAlign = 'center';
    context.fillStyle = PALETTE.accentP1;
    context.font = `bold 22px ${FONT}`;
    context.fillText('PLAYER ONE · KESTREL', x + panelW * 0.27, y + 36);
    context.fillStyle = PALETTE.accentP2;
    context.fillText('PLAYER TWO · ORO', x + panelW * 0.73, y + 36);

    context.font = `18px ${FONT}`;
    context.fillStyle = PALETTE.text;
    const left = [
      'move A D · jump W · crouch S',
      'block F (hold)',
      'jab J · slam K · bolt L',
      'mouse: left=jab · mid=bolt · right=slam',
    ];
    const right = [
      'move ← → · jump ↑ · crouch ↓',
      'block ; (hold) · keypad 0',
      'jab U · slam I · bolt O',
      'keypad 1/2/3 attacks · keypad 0 block',
    ];
    for (let i = 0; i < left.length; i += 1) {
      context.fillText(left[i], x + panelW * 0.27, y + 74 + i * 34);
      context.fillText(right[i], x + panelW * 0.73, y + 74 + i * 34);
    }
    // divider
    context.strokeStyle = PALETTE.panelEdge;
    context.beginPath();
    context.moveTo(cx, y + 20);
    context.lineTo(cx, y + panelH - 20);
    context.stroke();
  }

  // ---- title-screen fighter previews (drawn in a scratch transform) ----
  function drawPreview(slot, x, t) {
    const def = FIGHTERS[slot];
    const f = {
      def,
      slot,
      x,
      y: 300,
      baseHeight: def.height,
      height: def.height,
      width: def.width,
      facing: slot === 0 ? 1 : -1,
      state: 'idle',
      attack: null,
      flash: 0,
      onGround: true,
    };
    drawFighter(f, t);
  }

  function draw(state, screen, dt) {
    clock += dt;
    updateSparks(dt);

    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);

    // camera shake
    let shakeX = 0;
    let shakeY = 0;
    if (state.shake > 0) {
      const mag = state.shake * 26;
      shakeX = Math.sin(clock * 91) * mag;
      shakeY = Math.cos(clock * 77) * mag * 0.6;
    }
    context.setTransform(view.scale, 0, 0, view.scale, view.x + shakeX * view.scale, view.y + shakeY * view.scale);

    drawStage();

    if (screen === SCREEN_TITLE) {
      // faint live stage fighters in the background
      drawTitle(state);
      return;
    }

    // fighters (back fighter first for overlap readability)
    const order = state.fighters[0].x <= state.fighters[1].x ? [0, 1] : [1, 0];
    for (const i of order) drawFighter(state.fighters[i], clock);

    for (const p of state.projectiles) drawProjectile(p);
    drawSparks();
    drawHud(state);

    // phase overlays
    if (state.phase === PHASE_COUNTDOWN) {
      const label = state.phaseTimer <= 0.3 ? 'GO!' : String(Math.max(1, Math.ceil(state.phaseTimer - 0.3)));
      drawBanner(label, `ROUND ${state.round}`, PALETTE.sparkHot);
    } else if (state.phase === PHASE_ROUND_OVER) {
      const w = state.roundWinner;
      if (w === 'draw') drawBanner('DRAW', `round ${state.round}`, PALETTE.muted);
      else {
        const name = state.fighters[w].name;
        const accent = w === 0 ? PALETTE.accentP1 : PALETTE.accentP2;
        drawBanner(`${name} WINS`, `round ${state.round}`, accent);
      }
    } else if (state.phase === PHASE_MATCH_OVER) {
      const w = state.matchWinner;
      const name = state.fighters[w].name;
      const accent = w === 0 ? PALETTE.accentP1 : PALETTE.accentP2;
      drawBanner(`${name} WINS THE MATCH`, `${state.roundsWon[0]} – ${state.roundsWon[1]}`, accent);
      context.fillStyle = PALETTE.sparkHot;
      context.font = `bold 24px ${FONT}`;
      context.textAlign = 'center';
      context.fillText('REMATCH — press SPACE, ENTER or CLICK', FIELD.width / 2, FIELD.height / 2 + 92);
      context.fillStyle = PALETTE.muted;
      context.font = `16px ${FONT}`;
      context.fillText('R also works', FIELD.width / 2, FIELD.height / 2 + 122);
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, addEvents, resize, drawPreview };
}
