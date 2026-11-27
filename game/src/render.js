// Drawing only: the world's state and the current screen in, pixels out. The
// 1280x720 playfield is scaled to fit the window and centred, the margin
// filled with the backdrop colour. Every picture is flat canvas shapes in an
// autumn palette: a procedural turkey, a farmer, ovens, knives, haystacks,
// corn and pumpkins. Text that holds a number is rebuilt only when the
// number changes, so a frame allocates nothing.

import { ESCAPE_DISTANCE, FARMER, FIELD, FONT, LIVES, PALETTE, PLAYER, PX_PER_METRE, STAGES } from './config.js';
import {
  KIND_CORN,
  KIND_FALLING,
  KIND_FEATHER,
  KIND_FENCE,
  KIND_HAY,
  KIND_KNIFE,
  KIND_OVEN,
  KIND_PUMPKIN,
} from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const PANEL = { width: 640, top: 150, line: 34, bottom: 76 };
const HEART = 22;

/** Deterministic pseudo-random from an integer, for scenery that never moves. */
function hash(index) {
  const value = Math.sin(index * 127.1 + 311.7) * 43758.5453;
  return value - Math.floor(value);
}

function cachedLabel(prefix) {
  let value = -1;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const scoreLabel = cachedLabel('Score ');
  const distanceLabel = cachedLabel('');
  const finalLabel = cachedLabel('Score ');
  const bestLabel = cachedLabel('Best ');
  const distLabel = cachedLabel('');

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

  const fonts = new Map();
  function text(value, x, y, size, color, align, weight) {
    const key = size + (weight || '');
    if (!fonts.has(key)) fonts.set(key, `${weight || ''} ${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(value, x, y);
  }

  function roundRect(x, y, w, h, r) {
    context.beginPath();
    context.moveTo(x + r, y);
    context.arcTo(x + w, y, x + w, y + h, r);
    context.arcTo(x + w, y + h, x, y + h, r);
    context.arcTo(x, y + h, x, y, r);
    context.arcTo(x, y, x + w, y, r);
    context.closePath();
  }

  function stageSky(stageIndex) {
    if (stageIndex === 2) return { top: '#8a5a3b', mid: '#c98a5a', low: '#e8c9a0' };
    if (stageIndex === 3) return { top: '#2f4a2f', mid: '#5a7a3f', low: '#c9a25a' };
    if (stageIndex === 1) return { top: '#e8845a', mid: '#f7a267', low: '#f2c078' };
    return { top: PALETTE.skyTop, mid: PALETTE.skyMid, low: PALETTE.skyLow };
  }

  function drawScenery(state) {
    const stage = state.stageIndex;
    const sky = stageSky(stage);
    const grad = context.createLinearGradient(0, 0, 0, FIELD.groundY);
    grad.addColorStop(0, sky.top);
    grad.addColorStop(0.55, sky.mid);
    grad.addColorStop(1, sky.low);
    context.fillStyle = grad;
    context.fillRect(0, 0, FIELD.width, FIELD.groundY);

    // Sun.
    context.fillStyle = PALETTE.sun;
    context.beginPath();
    context.arc(1080, 110, 52, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = 'rgba(255, 232, 163, 0.35)';
    context.beginPath();
    context.arc(1080, 110, 72, 0, Math.PI * 2);
    context.fill();

    // Clouds drift slower than the world.
    context.fillStyle = 'rgba(255, 243, 214, 0.85)';
    for (let i = 0; i < 6; i += 1) {
      const cx = (((i * 397 + hash(i) * 300 - state.distance * 0.25) % 1500) + 1500) % 1500 - 110;
      const cy = 60 + hash(i + 20) * 130;
      context.beginPath();
      context.ellipse(cx, cy, 64, 20, 0, 0, Math.PI * 2);
      context.ellipse(cx + 44, cy + 6, 44, 16, 0, 0, Math.PI * 2);
      context.fill();
    }

    if (stage === 2) {
      // Kitchen: tiled wall, a window, hanging pans.
      context.fillStyle = PALETTE.kitchenWall;
      context.fillRect(0, 0, FIELD.width, FIELD.groundY);
      context.fillStyle = PALETTE.kitchenTile;
      for (let x = 0; x < FIELD.width; x += 90) {
        for (let y = 300; y < FIELD.groundY; y += 90) {
          context.fillRect(x + ((y / 90) % 2) * 45, y, 4, 90);
          context.fillRect(x, y, 90, 4);
        }
      }
      context.fillStyle = '#f7e8c9';
      context.fillRect(880, 90, 240, 170);
      context.fillStyle = '#7ab5d9';
      context.fillRect(896, 106, 208, 138);
      context.fillStyle = '#ffe8a3';
      context.beginPath();
      context.arc(960, 150, 30, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#3a2a1a';
      context.beginPath();
      context.arc(300, 150, 34, 0, Math.PI * 2);
      context.fill();
      context.beginPath();
      context.arc(420, 140, 28, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#2b1a12';
      context.fillRect(296, 184, 8, 40);
      context.fillRect(416, 168, 8, 36);
    } else {
      // Hills, then the barn or the woods on the horizon.
      context.fillStyle = PALETTE.hillFar;
      context.beginPath();
      context.moveTo(0, 520);
      for (let x = 0; x <= FIELD.width; x += 160) {
        context.lineTo(x, 500 + hash(Math.floor(x / 160) + stage * 7) * 40);
      }
      context.lineTo(FIELD.width, FIELD.groundY);
      context.lineTo(0, FIELD.groundY);
      context.closePath();
      context.fill();
      if (stage === 3) {
        context.fillStyle = '#2f4a2f';
        for (let i = 0; i < 14; i += 1) {
          const tx = (((i * 173 + hash(i + 40) * 120 - state.distance * 0.7) % 1500) + 1500) % 1500 - 110;
          const th = 150 + hash(i + 60) * 90;
          context.beginPath();
          context.moveTo(tx - 46, FIELD.groundY);
          context.lineTo(tx, FIELD.groundY - th);
          context.lineTo(tx + 46, FIELD.groundY);
          context.closePath();
          context.fill();
        }
      } else {
        // The red barn on the horizon.
        const barnX = 950 - ((state.distance * 0.5) % 2200);
        context.fillStyle = PALETTE.barn;
        context.fillRect(barnX, 420, 220, 160);
        context.fillStyle = PALETTE.barnRoof;
        context.beginPath();
        context.moveTo(barnX - 16, 420);
        context.lineTo(barnX + 110, 340);
        context.lineTo(barnX + 236, 420);
        context.closePath();
        context.fill();
        context.fillStyle = '#2b1a12';
        context.fillRect(barnX + 86, 480, 48, 100);
        context.fillStyle = '#f2e6c9';
        context.fillRect(barnX + 30, 450, 40, 40);
        context.fillRect(barnX + 150, 450, 40, 40);
      }
      // Near hill.
      context.fillStyle = PALETTE.hillNear;
      context.beginPath();
      context.moveTo(0, 590);
      for (let x = 0; x <= FIELD.width; x += 200) {
        context.lineTo(x, 575 + hash(Math.floor(x / 200) + 99) * 30);
      }
      context.lineTo(FIELD.width, FIELD.groundY);
      context.lineTo(0, FIELD.groundY);
      context.closePath();
      context.fill();
    }

    // Ground.
    context.fillStyle = stage === 2 ? PALETTE.kitchenFloor : PALETTE.ground;
    context.fillRect(0, FIELD.groundY, FIELD.width, FIELD.height - FIELD.groundY);
    context.fillStyle = stage === 2 ? '#a8876b' : PALETTE.groundTop;
    context.fillRect(0, FIELD.groundY, FIELD.width, 10);
    if (stage !== 2) {
      context.fillStyle = PALETTE.grass;
      for (let i = 0; i < 40; i += 1) {
        const gx = (((i * 211 + hash(i + 5) * 160 - state.distance) % 1400) + 1400) % 1400 - 60;
        context.beginPath();
        context.moveTo(gx, FIELD.groundY + 22);
        context.lineTo(gx + 5, FIELD.groundY + 6);
        context.lineTo(gx + 10, FIELD.groundY + 22);
        context.closePath();
        context.fill();
      }
      // Fence posts scrolling past.
      context.fillStyle = '#5b3a1e';
      for (let i = 0; i < 10; i += 1) {
        const fx = (((i * 260 - state.distance) % 1400) + 1400) % 1400 - 60;
        context.fillRect(fx, FIELD.groundY - 46, 10, 46);
      }
      context.fillRect(0, FIELD.groundY - 40, FIELD.width, 6);
    }
  }

  /** The turkey: tail fan, body, head, beak, wattle, running legs. */
  function drawTurkey(player, hidden) {
    const cx = player.x + PLAYER.width / 2;
    const base = player.y;
    const crouch = player.ducking ? 14 : 0;
    const bodyY = base - 34 + crouch;
    if (player.invulnerable > 0 && Math.floor(player.invulnerable * 10) % 2 === 0) return;
    if (hidden) {
      // Only the tail feathers poke out of the haystack.
      for (let i = 0; i < 3; i += 1) {
        context.fillStyle = PALETTE.tail[i];
        context.beginPath();
        context.arc(cx - 16 + i * 16, base - 58, 14, Math.PI, 0);
        context.fill();
      }
      return;
    }
    // Tail fan, fanned behind the body.
    for (let i = 0; i < 4; i += 1) {
      const angle = Math.PI * (1.05 + i * 0.16);
      context.fillStyle = PALETTE.tail[i];
      context.beginPath();
      context.moveTo(cx - 18, bodyY + 4);
      context.arc(cx - 18, bodyY + 4, 46 - i * 5, angle - 0.5, angle + 0.5);
      context.closePath();
      context.fill();
    }
    // Legs, animated while running on the ground.
    const swing = player.onGround ? Math.sin(player.runPhase * 2) * 12 : 6;
    context.strokeStyle = PALETTE.beak;
    context.lineWidth = 5;
    context.beginPath();
    context.moveTo(cx - 8, bodyY + 22);
    context.lineTo(cx - 8 + swing, base);
    context.moveTo(cx + 8, bodyY + 22);
    context.lineTo(cx + 8 - swing, base);
    context.stroke();
    // Body.
    context.fillStyle = PALETTE.turkeyBody;
    context.beginPath();
    context.ellipse(cx, bodyY, 34, 26 - crouch * 0.4, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.turkeyDark;
    context.beginPath();
    context.ellipse(cx - 6, bodyY + 8, 24, 14, 0, 0, Math.PI * 2);
    context.fill();
    // Wing.
    context.fillStyle = PALETTE.turkeyDark;
    context.beginPath();
    context.ellipse(cx - 4, bodyY - 2, 18, 12, player.onGround ? -0.3 : -0.9, 0, Math.PI * 2);
    context.fill();
    // Head, beak, wattle, eye.
    const headX = cx + 26;
    const headY = bodyY - 26;
    context.fillStyle = PALETTE.head;
    context.beginPath();
    context.arc(headX, headY, 13, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.beak;
    context.beginPath();
    context.moveTo(headX + 8, headY - 2);
    context.lineTo(headX + 24, headY + 3);
    context.lineTo(headX + 8, headY + 8);
    context.closePath();
    context.fill();
    context.fillStyle = PALETTE.wattle;
    context.beginPath();
    context.ellipse(headX + 8, headY + 12, 5, 9, 0.2, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#1a1210';
    context.beginPath();
    context.arc(headX + 4, headY - 4, 2.5, 0, Math.PI * 2);
    context.fill();
  }

  /** The farmer: hat, overalls, pitchfork, running behind the turkey. */
  function drawFarmer(state) {
    const farmer = state.farmer;
    const fx = state.player.x - farmer.gap;
    if (fx < -140) return;
    const base = FIELD.groundY;
    const searching = farmer.state === 'search';
    const swing = searching ? 0 : Math.sin(farmer.runPhase) * 14;
    // Legs.
    context.strokeStyle = PALETTE.farmerOveralls;
    context.lineWidth = 9;
    context.beginPath();
    context.moveTo(fx, base - 52);
    context.lineTo(fx - 8 + swing, base);
    context.moveTo(fx + 10, base - 52);
    context.lineTo(fx + 18 - swing, base);
    context.stroke();
    // Body and overalls.
    context.fillStyle = PALETTE.farmerShirt;
    context.beginPath();
    context.ellipse(fx + 4, base - 78, 20, 28, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.farmerOveralls;
    context.fillRect(fx - 12, base - 62, 34, 18);
    // Arm and pitchfork.
    context.strokeStyle = '#8a6a3b';
    context.lineWidth = 5;
    context.beginPath();
    context.moveTo(fx + 16, base - 82);
    context.lineTo(fx + 34, base - 118);
    context.stroke();
    context.strokeStyle = '#c9ced6';
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(fx + 34, base - 118);
    context.lineTo(fx + 40, base - 138);
    context.moveTo(fx + 30, base - 116);
    context.lineTo(fx + 36, base - 136);
    context.stroke();
    // Head and hat.
    context.fillStyle = PALETTE.farmerSkin;
    context.beginPath();
    context.arc(fx + 6, base - 116, 14, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.farmerHat;
    context.beginPath();
    context.ellipse(fx + 6, base - 124, 22, 7, 0, 0, Math.PI * 2);
    context.fill();
    context.fillRect(fx - 6, base - 146, 24, 20);
    context.fillStyle = '#1a1210';
    context.beginPath();
    context.arc(fx + 12, base - 118, 2.5, 0, Math.PI * 2);
    context.fill();
    if (searching) {
      text('?', fx + 34, base - 160, 34, PALETTE.text, 'left', 'bold');
    } else if (state.spotted) {
      text('!', fx + 34, base - 160, 38, PALETTE.danger, 'left', 'bold');
    }
  }

  function drawFence(item, screenX) {
    context.fillStyle = '#7a4a26';
    context.fillRect(screenX, item.y, 8, item.height);
    context.fillRect(screenX + item.width - 8, item.y, 8, item.height);
    context.fillRect(screenX, item.y + 8, item.width, 8);
    context.fillRect(screenX, item.y + item.height / 2, item.width, 8);
    context.fillStyle = '#5b3a1e';
    context.fillRect(screenX, item.y + item.height - 6, item.width, 6);
  }

  function drawOven(item, screenX) {
    context.fillStyle = PALETTE.ovenBody;
    roundRect(screenX, item.y, item.width, item.height, 8);
    context.fill();
    context.fillStyle = PALETTE.ovenDoor;
    roundRect(screenX + 12, item.y + 34, item.width - 24, item.height - 46, 6);
    context.fill();
    // Fire glow inside the door.
    context.fillStyle = PALETTE.ovenFire;
    context.beginPath();
    context.ellipse(screenX + item.width / 2, item.y + item.height - 22, 26, 14, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#ffd23c';
    context.beginPath();
    context.ellipse(screenX + item.width / 2, item.y + item.height - 18, 14, 8, 0, 0, Math.PI * 2);
    context.fill();
    // Knobs and a hot plate on top.
    context.fillStyle = '#d7dce3';
    for (let i = 0; i < 3; i += 1) {
      context.beginPath();
      context.arc(screenX + 24 + i * 30, item.y + 18, 7, 0, Math.PI * 2);
      context.fill();
    }
    context.fillStyle = PALETTE.danger;
    context.font = `bold 15px ${FONT}`;
    context.textAlign = 'center';
    context.fillText('HOT', screenX + item.width / 2, item.y - 8);
  }

  function drawKnife(item, screenX) {
    const falling = item.kind === KIND_FALLING;
    context.save();
    context.translate(screenX + item.width / 2, item.y + item.height / 2);
    context.rotate(falling ? 0 : -0.5);
    context.fillStyle = PALETTE.knifeHandle;
    context.fillRect(-item.width / 2, -6, 14, 12);
    context.fillStyle = PALETTE.knifeBlade;
    context.beginPath();
    context.moveTo(-item.width / 2 + 12, -8);
    context.lineTo(item.width / 2, 0);
    context.lineTo(-item.width / 2 + 12, 8);
    context.closePath();
    context.fill();
    context.fillStyle = '#ffffff';
    context.fillRect(-item.width / 2 + 16, -5, 12, 2);
    context.restore();
  }

  function drawHay(item, screenX) {
    context.fillStyle = PALETTE.hayDark;
    context.beginPath();
    context.ellipse(screenX + item.width / 2, item.y + item.height, item.width / 2, 16, 0, Math.PI, 0);
    context.fill();
    context.fillStyle = PALETTE.hay;
    context.beginPath();
    context.arc(screenX + item.width / 2, item.y + item.height - 8, item.width / 2, Math.PI, 0);
    context.fill();
    context.strokeStyle = PALETTE.hayDark;
    context.lineWidth = 3;
    for (let i = -2; i <= 2; i += 1) {
      context.beginPath();
      context.moveTo(screenX + item.width / 2 + i * 16, item.y + item.height - 8);
      context.lineTo(screenX + item.width / 2 + i * 22, item.y + 6);
      context.stroke();
    }
    text('HIDE', screenX + item.width / 2, item.y - 10, 18, PALETTE.text, 'center', 'bold');
  }

  function drawCorn(item, screenX) {
    context.fillStyle = PALETTE.cornHusk;
    context.beginPath();
    context.moveTo(screenX + 4, item.y + item.height);
    context.lineTo(screenX + 12, item.y + 2);
    context.lineTo(screenX + 18, item.y + item.height);
    context.closePath();
    context.fill();
    context.fillStyle = PALETTE.corn;
    context.beginPath();
    context.ellipse(screenX + item.width / 2, item.y + item.height / 2, 11, 14, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = '#c9a227';
    for (let i = 0; i < 3; i += 1) context.fillRect(screenX + 8 + i * 5, item.y + 8, 2, 16);
  }

  function drawFeather(item, screenX) {
    context.fillStyle = PALETTE.feather;
    context.beginPath();
    context.ellipse(screenX + item.width / 2, item.y + item.height / 2, 9, 15, 0.4, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = PALETTE.gold;
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(screenX + item.width / 2, item.y + 2);
    context.lineTo(screenX + item.width / 2, item.y + item.height - 2);
    context.stroke();
  }

  function drawPumpkin(item, screenX) {
    context.fillStyle = PALETTE.pumpkin;
    context.beginPath();
    context.ellipse(screenX + item.width / 2, item.y + item.height / 2, 22, 17, 0, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = '#b34a12';
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(screenX + item.width / 2, item.y + 2);
    context.lineTo(screenX + item.width / 2, item.y + item.height - 2);
    context.stroke();
    context.fillStyle = PALETTE.cornHusk;
    context.fillRect(screenX + item.width / 2 - 3, item.y - 4, 6, 8);
  }

  function drawEntities(state) {
    const distance = state.distance;
    for (let i = 0; i < state.entities.length; i += 1) {
      const item = state.entities[i];
      if (!item.active) continue;
      const screenX = item.x - distance;
      if (screenX < -200 || screenX > FIELD.width + 200) continue;
      if (item.kind === KIND_FALLING && item.warn > 0) {
        // Telegraph: a flashing warning where the knife will land.
        if (Math.floor(item.warn * 12) % 2 === 0) {
          context.fillStyle = 'rgba(255, 90, 60, 0.75)';
          context.beginPath();
          context.moveTo(screenX + item.width / 2, FIELD.groundY - 44);
          context.lineTo(screenX + item.width / 2 - 18, FIELD.groundY - 8);
          context.lineTo(screenX + item.width / 2 + 18, FIELD.groundY - 8);
          context.closePath();
          context.fill();
          text('!', screenX + item.width / 2, FIELD.groundY - 12, 26, '#ffffff', 'center', 'bold');
        }
        continue;
      }
      if (item.kind === KIND_FENCE) drawFence(item, screenX);
      else if (item.kind === KIND_OVEN) drawOven(item, screenX);
      else if (item.kind === KIND_KNIFE || item.kind === KIND_FALLING) drawKnife(item, screenX);
      else if (item.kind === KIND_HAY) drawHay(item, screenX);
      else if (item.kind === KIND_CORN) drawCorn(item, screenX);
      else if (item.kind === KIND_FEATHER) drawFeather(item, screenX);
      else if (item.kind === KIND_PUMPKIN) drawPumpkin(item, screenX);
    }
  }

  function drawHeart(x, y, filled) {
    context.fillStyle = filled ? PALETTE.wattle : 'rgba(255, 243, 214, 0.25)';
    context.beginPath();
    context.moveTo(x + 11, y + 20);
    context.bezierCurveTo(x - 4, y + 8, x + 2, y - 2, x + 11, y + 5);
    context.bezierCurveTo(x + 20, y - 2, x + 26, y + 8, x + 11, y + 20);
    context.fill();
  }

  function drawHud(state) {
    context.fillStyle = PALETTE.hudBg;
    context.fillRect(0, 0, FIELD.width, 64);
    context.textBaseline = 'top';
    text(scoreLabel(Math.floor(state.score)), 24, 18, 30, PALETTE.text, 'left', 'bold');
    const stage = STAGES[state.stageIndex];
    text(stage.name, FIELD.width / 2, 18, 26, PALETTE.gold, 'center', 'bold');
    text(distanceLabel(Math.floor(state.distanceMetres)) + ' m', FIELD.width / 2, 44, 16, PALETTE.muted, 'center');
    const firstHeart = FIELD.width - 24 - LIVES * (HEART + 8) + 8;
    text('Lives', firstHeart - 14, 18, 26, PALETTE.text, 'right', 'bold');
    for (let life = 0; life < LIVES; life += 1) {
      drawHeart(firstHeart + life * (HEART + 8), 18, life < state.lives);
    }
    // Farmer gap meter, bottom left: how close the farmer is.
    const meterW = 220;
    const meterX = 24;
    const meterY = FIELD.height - 40;
    context.fillStyle = 'rgba(43, 26, 18, 0.72)';
    roundRect(meterX - 10, meterY - 8, meterW + 120, 32, 8);
    context.fill();
    text('FARMER', meterX, meterY, 16, PALETTE.muted, 'left', 'bold');
    context.fillStyle = '#3a2a1a';
    context.fillRect(meterX + 74, meterY + 2, meterW, 12);
    const closeness = 1 - Math.min(1, Math.max(0, state.farmer.gap / FARMER.maxGap));
    context.fillStyle = closeness > 0.7 ? PALETTE.danger : closeness > 0.45 ? PALETTE.gold : PALETTE.good;
    context.fillRect(meterX + 74, meterY + 2, meterW * closeness, 12);
    // Escape progress, bottom right.
    const progress = Math.min(1, state.distanceMetres / ESCAPE_DISTANCE);
    text('ESCAPE ' + Math.floor(progress * 100) + '%', FIELD.width - 24, meterY, 16, PALETTE.muted, 'right', 'bold');
    context.fillStyle = '#3a2a1a';
    context.fillRect(FIELD.width - 24 - meterW, meterY + 20, meterW, 8);
    context.fillStyle = PALETTE.good;
    context.fillRect(FIELD.width - 24 - meterW, meterY + 20, meterW * progress, 8);
    if (state.spotted) {
      const flash = Math.floor(state.elapsed * 6) % 2 === 0;
      text('SPOTTED! RUN!', FIELD.width / 2, 78, 34, flash ? PALETTE.danger : PALETTE.text, 'center', 'bold');
    }
  }

  function drawPanel(title, lines, prompt, titleColor) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = 'rgba(20, 10, 6, 0.55)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, PANEL.width, height);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 4;
    context.strokeRect(x + 2, y + 2, PANEL.width - 4, height - 4);
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 82, 52, titleColor || PALETTE.text, 'center', 'bold');
    for (let i = 0; i < lines.length; i += 1) {
      text(lines[i], FIELD.width / 2, y + PANEL.top + i * PANEL.line, 22, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 36, 24, PALETTE.gold, 'center', 'bold');
  }

  const TITLE_LINES = [
    'Thanksgiving is coming. The farmer is coming faster.',
    'Run, jump the fences and ovens, dodge the carving knives,',
    'and hide in the haystacks until you reach the woods.',
    'Move: Arrow keys or A D.  Jump: Space or click.  Hide: hold Down.',
    'Grab corn and golden feathers. Do not let the farmer catch you.',
    '',
  ];
  const PAUSED_LINES = ['The farmer is catching his breath. So are you.'];
  const OVER_LINES = ['', '', ''];

  /** Paint one frame: the field, the farmer, the turkey, then HUD or a panel. */
  function draw(state, screen, best, banner) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawScenery(state);
    drawEntities(state);
    if (screen !== SCREEN_TITLE) drawFarmer(state);
    drawTurkey(state.player, state.player.hidden);
    if (screen === SCREEN_TITLE) {
      TITLE_LINES[5] = bestLabel(best);
      drawPanel('GOBBLE RUN', TITLE_LINES, 'Press Space or click to run for it');
      return;
    }
    drawHud(state);
    if (banner) {
      context.fillStyle = 'rgba(43, 26, 18, 0.8)';
      const w = 420;
      context.fillRect((FIELD.width - w) / 2, 120, w, 52);
      text(banner, FIELD.width / 2, 134, 30, PALETTE.gold, 'center', 'bold');
    }
    if (screen === SCREEN_PAUSED) {
      drawPanel('Paused', PAUSED_LINES, 'Press P to keep running');
    } else if (screen === SCREEN_OVER) {
      const escaped = state.overReason === 'escaped';
      OVER_LINES[0] = escaped ? 'You made it to the woods. Thanksgiving is cancelled.' : 'The farmer got you. Dinner is served.';
      OVER_LINES[1] = finalLabel(Math.floor(state.score)) + '   ' + distLabel(Math.floor(state.distanceMetres)) + ' m';
      OVER_LINES[2] = bestLabel(best);
      drawPanel(
        escaped ? 'ESCAPED!' : 'CAUGHT!',
        OVER_LINES,
        'Press Space or click to run again',
        escaped ? PALETTE.good : PALETTE.danger,
      );
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
