// The game's rules and state, with no drawing and no browser in it: the
// turkey's run, the farmer closing in behind, the hazards and pickups, the
// stages from farmyard to kitchen to woods, hiding in haystacks, score,
// distance, lives and the escape. step() advances one fixed step and returns
// what happened as bit flags, so the caller can react without the world
// knowing about screens or sound. Nothing here allocates after createWorld.

import {
  ESCAPE_DISTANCE,
  FARMER,
  FIELD,
  LIVES,
  OBSTACLE,
  PLAYER,
  POINTS,
  PX_PER_METRE,
  STAGES,
} from './config.js';

export const KIND_FENCE = 0;
export const KIND_OVEN = 1;
export const KIND_KNIFE = 2;
export const KIND_FALLING = 3;
export const KIND_HAY = 4;
export const KIND_CORN = 5;
export const KIND_FEATHER = 6;
export const KIND_PUMPKIN = 7;

export const EVENT_HIT = 1;
export const EVENT_PICKUP = 2;
export const EVENT_FEATHER = 4;
export const EVENT_OVER = 8;
export const EVENT_ESCAPED = 16;
export const EVENT_STAGE = 32;
export const EVENT_SPOTTED = 64;
export const EVENT_HIDDEN = 128;
export const EVENT_STUMBLE = 256;
export const EVENT_DODGE = 512;

const POOL_SIZE = 96;
const SPAWN_AHEAD = 420;

function overlaps(a, b) {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

export function createWorld(random) {
  const player = {
    x: PLAYER.runX,
    y: FIELD.groundY,
    vy: 0,
    onGround: true,
    ducking: false,
    hidden: false,
    stumble: 0,
    invulnerable: 0,
    runPhase: 0,
  };
  const farmer = { gap: FARMER.startGap, state: 'chase', searchTimer: 0, runPhase: 0 };
  const entities = [];
  for (let index = 0; index < POOL_SIZE; index += 1) {
    entities.push({ active: false, kind: KIND_FENCE, x: 0, y: 0, width: 0, height: 0, vy: 0, passed: false, warn: 0 });
  }
  const state = {
    player,
    farmer,
    entities,
    score: 0,
    lives: LIVES,
    stageIndex: 0,
    distance: 0,
    distanceMetres: 0,
    spotted: false,
    escaped: false,
    over: false,
    overReason: '',
    elapsed: 0,
    nextSpawnX: 900,
  };

  function stageFor(metres) {
    let index = 0;
    for (let i = 0; i < STAGES.length; i += 1) if (metres >= STAGES[i].from) index = i;
    return index;
  }

  function reset() {
    player.x = PLAYER.runX;
    player.y = FIELD.groundY;
    player.vy = 0;
    player.onGround = true;
    player.ducking = false;
    player.hidden = false;
    player.stumble = 0;
    player.invulnerable = 0;
    player.runPhase = 0;
    farmer.gap = FARMER.startGap;
    farmer.state = 'chase';
    farmer.searchTimer = 0;
    farmer.runPhase = 0;
    for (const item of entities) item.active = false;
    state.score = 0;
    state.lives = LIVES;
    state.stageIndex = 0;
    state.distance = 0;
    state.distanceMetres = 0;
    state.spotted = false;
    state.escaped = false;
    state.over = false;
    state.overReason = '';
    state.elapsed = 0;
    state.nextSpawnX = 900;
  }

  function freeItem() {
    for (let index = 0; index < entities.length; index += 1) {
      if (!entities[index].active) return entities[index];
    }
    return null;
  }

  function place(kind, worldX, feetY, vy) {
    const item = freeItem();
    if (item === null) return null;
    const sizeByKind = {};
    sizeByKind[KIND_FENCE] = OBSTACLE.fence;
    sizeByKind[KIND_OVEN] = OBSTACLE.oven;
    sizeByKind[KIND_KNIFE] = OBSTACLE.knife;
    sizeByKind[KIND_FALLING] = OBSTACLE.knife;
    sizeByKind[KIND_HAY] = OBSTACLE.hay;
    sizeByKind[KIND_CORN] = OBSTACLE.corn;
    sizeByKind[KIND_FEATHER] = OBSTACLE.feather;
    sizeByKind[KIND_PUMPKIN] = OBSTACLE.pumpkin;
    const size = sizeByKind[kind];
    item.active = true;
    item.kind = kind;
    item.width = size.width;
    item.height = size.height;
    item.x = worldX;
    item.y = feetY - size.height;
    item.vy = vy || 0;
    item.passed = false;
    item.warn = kind === KIND_FALLING ? 0.55 : 0;
    return item;
  }

  /** One spawn pattern at world x: a hazard, a hide spot, or a pickup trail. */
  function spawnPattern(worldX, stage) {
    const roll = random();
    const knifeChance = STAGES[stage].knifeChance;
    if (roll < 0.3) {
      // A jumpable hazard, sometimes with corn above it as a reward.
      const kind = stage >= 2 && random() < 0.45 ? KIND_OVEN : KIND_FENCE;
      place(kind, worldX, FIELD.groundY, 0);
      if (random() < 0.6) {
        for (let i = 0; i < 3; i += 1) place(KIND_CORN, worldX + 30 + i * 44, FIELD.groundY - 120 - i * 26, 0);
      }
    } else if (roll < 0.3 + knifeChance) {
      // Carving knives: on the ground in the barn, falling from above in the kitchen.
      if (stage >= 2 && random() < 0.5) {
        const knife = place(KIND_FALLING, state.distance + player.x, -40, 0);
        if (knife !== null) knife.x = state.distance + player.x + (random() * 120 - 60);
      } else {
        place(KIND_KNIFE, worldX, FIELD.groundY, 0);
      }
      if (random() < 0.5) place(KIND_PUMPKIN, worldX + 150, FIELD.groundY, 0);
    } else if (roll < 0.72) {
      // A haystack to hide in, with corn leading to it.
      place(KIND_HAY, worldX, FIELD.groundY, 0);
      for (let i = 0; i < 3; i += 1) place(KIND_CORN, worldX - 180 + i * 50, FIELD.groundY, 0);
      if (random() < 0.4) place(KIND_FEATHER, worldX + 130, FIELD.groundY - 190, 0);
    } else {
      // A pickup trail: corn arc, sometimes a golden feather up high.
      const high = random() < 0.35;
      for (let i = 0; i < 5; i += 1) {
        const arc = Math.sin((i / 4) * Math.PI) * (high ? 150 : 90);
        place(KIND_CORN, worldX + i * 46, FIELD.groundY - arc, 0);
      }
      if (high) place(KIND_FEATHER, worldX + 92, FIELD.groundY - 210, 0);
    }
  }

  function playerBox() {
    const height = player.ducking || player.hidden ? 42 : PLAYER.height;
    return { x: player.x + 6, y: player.y - height, width: PLAYER.width - 12, height };
  }

  function hurt(events, kind) {
    if (player.invulnerable > 0) return events;
    state.lives -= 1;
    player.invulnerable = PLAYER.invulnerable;
    player.stumble = PLAYER.stumbleTime;
    farmer.gap -= kind === KIND_OVEN ? FARMER.stumbleLoss : FARMER.hitLoss;
    if (kind === KIND_OVEN || kind === KIND_FENCE) events |= EVENT_STUMBLE;
    events |= EVENT_HIT;
    if (state.lives <= 0) {
      state.over = true;
      state.overReason = 'caught';
      events |= EVENT_OVER;
    }
    return events;
  }

  /**
   * One fixed step. moveDir is -1, 0 or 1, jumpPressed is a one-shot jump,
   * hideHeld is true while the hide key is down. With harmless set (the
   * title screen's backdrop) the world scrolls but nothing can hurt or
   * catch the turkey.
   */
  function step(dt, moveDir, jumpPressed, hideHeld, harmless) {
    let events = 0;
    state.elapsed += dt;
    const stage = stageFor(state.distanceMetres);
    if (stage !== state.stageIndex) {
      state.stageIndex = stage;
      events |= EVENT_STAGE;
    }
    const speed = STAGES[stage].speed;
    if (!harmless) {
      state.distance += speed * dt;
      state.distanceMetres = state.distance / PX_PER_METRE;
      state.score += (speed * dt) / PX_PER_METRE;
      if (state.distanceMetres >= ESCAPE_DISTANCE) {
        state.escaped = true;
        state.over = true;
        state.overReason = 'escaped';
        return events | EVENT_ESCAPED | EVENT_OVER;
      }
    } else {
      state.distance += speed * 0.4 * dt;
    }

    // Spawn patterns ahead of the camera until the next spawn point is past.
    while (state.nextSpawnX < state.distance + FIELD.width + SPAWN_AHEAD) {
      spawnPattern(state.nextSpawnX, stage);
      state.nextSpawnX += STAGES[stage].gap * (0.85 + random() * 0.5);
    }

    // The turkey: run, jump, duck, hide.
    if (player.stumble > 0) player.stumble = Math.max(0, player.stumble - dt);
    if (player.invulnerable > 0) player.invulnerable = Math.max(0, player.invulnerable - dt);
    const control = player.stumble > 0 ? 0.4 : 1;
    player.x = Math.min(PLAYER.maxX, Math.max(PLAYER.minX, player.x + moveDir * PLAYER.moveSpeed * control * dt));
    if (jumpPressed && player.onGround && !player.hidden) {
      player.vy = -PLAYER.jumpSpeed;
      player.onGround = false;
    }
    player.vy += PLAYER.gravity * dt;
    player.y += player.vy * dt;
    if (player.y >= FIELD.groundY) {
      player.y = FIELD.groundY;
      player.vy = 0;
      player.onGround = true;
    }
    player.runPhase += dt * (player.onGround ? speed / 26 : 0);
    player.ducking = hideHeld && player.onGround && !player.hidden;

    // Hiding: only inside a haystack, while the key is held.
    let inHay = false;
    for (let i = 0; i < entities.length; i += 1) {
      const item = entities[i];
      if (item.active && item.kind === KIND_HAY) {
        const box = { x: item.x - state.distance, y: item.y, width: item.width, height: item.height };
        if (overlaps(playerBox(), box)) inHay = true;
      }
    }
    if (player.hidden) {
      if (!hideHeld || !inHay) {
        player.hidden = false;
        farmer.state = 'chase';
      }
    } else if (hideHeld && inHay && player.onGround) {
      player.hidden = true;
      farmer.state = 'search';
      farmer.searchTimer = FARMER.searchTime;
      events |= EVENT_HIDDEN;
    }

    // The farmer: he drifts closer, faster when the turkey is spotted, and
    // loses the trail while the turkey hides in a haystack.
    farmer.runPhase += dt * 11;
    if (!harmless) {
      if (player.hidden) {
        farmer.gap = Math.min(FARMER.maxGap, farmer.gap + FARMER.hideGain * dt);
        farmer.searchTimer -= dt;
        if (farmer.searchTimer <= 0) farmer.state = 'chase';
      } else {
        // The farmer is relentless: he closes in steadily, faster once the
        // turkey is spotted. Clean dodges and pickups buy breathing room.
        farmer.gap -= 3 * dt;
        if (farmer.gap < FARMER.spottedGap) farmer.gap -= FARMER.spottedDrain * dt;
      }
      const spottedNow = farmer.gap < FARMER.spottedGap && !player.hidden;
      if (spottedNow && !state.spotted) events |= EVENT_SPOTTED;
      state.spotted = spottedNow;
      if (farmer.gap <= 0) {
        state.over = true;
        state.overReason = 'caught';
        return events | EVENT_OVER;
      }
    }

    // Entities: fall, pass, collide, collect.
    const pbox = playerBox();
    for (let i = 0; i < entities.length; i += 1) {
      const item = entities[i];
      if (!item.active) continue;
      const screenX = item.x - state.distance;
      if (screenX < -260 || screenX > FIELD.width + 700) {
        if (screenX < -260) item.active = false;
        continue;
      }
      if (item.kind === KIND_FALLING) {
        if (item.warn > 0) {
          item.warn -= dt;
        } else {
          item.vy += 2600 * dt;
          item.y += item.vy * dt;
          if (item.y + item.height >= FIELD.groundY) {
            item.y = FIELD.groundY - item.height;
            item.kind = KIND_KNIFE;
            item.vy = 0;
          }
        }
      }
      const box = { x: screenX, y: item.y, width: item.width, height: item.height };
      if (!item.passed && screenX + item.width < player.x) {
        item.passed = true;
        if (item.kind === KIND_FENCE || item.kind === KIND_OVEN || item.kind === KIND_KNIFE) {
          state.score += POINTS.dodge;
          farmer.gap = Math.min(FARMER.maxGap, farmer.gap + 12);
          events |= EVENT_DODGE;
        }
      }
      if (harmless || player.hidden) continue;
      if (item.kind === KIND_HAY) continue;
      if (!overlaps(pbox, box)) continue;
      if (item.kind === KIND_CORN) {
        item.active = false;
        state.score += POINTS.corn;
        farmer.gap = Math.min(FARMER.maxGap, farmer.gap + 3);
        events |= EVENT_PICKUP;
      } else if (item.kind === KIND_FEATHER) {
        item.active = false;
        state.score += POINTS.feather;
        farmer.gap = Math.min(FARMER.maxGap, farmer.gap + 15);
        events |= EVENT_FEATHER;
      } else if (item.kind === KIND_PUMPKIN) {
        item.active = false;
        state.score += POINTS.pumpkin;
        farmer.gap = Math.min(FARMER.maxGap, farmer.gap + 3);
        events |= EVENT_PICKUP;
      } else if (player.invulnerable === 0) {
        item.active = false;
        events = hurt(events, item.kind);
        if (state.over) break;
      }
    }
    return events;
  }

  reset();
  return { state, reset, step };
}
