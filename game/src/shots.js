// The screenshot scenes behind ?shot=start|play|end|kitchen. Each one plays
// the real rules forward from a fresh world for a fixed number of steps,
// steered by a simple autopilot (jump the hazard ahead, step away from a
// falling knife, duck into a haystack when the farmer is close, chase corn),
// so the frame is what a real game looks like and the same seed always gives
// the same frame. The end scene's pilot never jumps, so it is caught out,
// as a hurried player is.

import { FIELD, PLAYER, STEP } from './config.js';
import { EVENT_OVER, KIND_CORN, KIND_FALLING, KIND_FENCE, KIND_HAY, KIND_KNIFE, KIND_OVEN } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 6;
const PLAY_SECONDS = 22;
const KITCHEN_SECONDS = 9;
const END_LIMIT_SECONDS = 600;
const JUMP_AHEAD_FENCE = 170;
const JUMP_AHEAD_OVEN = 150;
const SAMPLE = 1 / 30;

/** The next hazard ahead of the turkey, if any, and its screen distance. */
function nextHazard(state) {
  const player = state.player;
  let found = null;
  for (let index = 0; index < state.entities.length; index += 1) {
    const item = state.entities[index];
    if (!item.active) continue;
    const kind = item.kind;
    if (kind !== KIND_FENCE && kind !== KIND_OVEN && kind !== KIND_KNIFE && kind !== KIND_FALLING && kind !== KIND_HAY) continue;
    const screenX = item.x - state.distance;
    if (screenX < player.x - 20 || screenX > player.x + 560) continue;
    if (found === null || screenX < found.screenX) found = { item, screenX };
  }
  return found;
}

/** Steer one step: returns { move, jump, hide }. */
function autopilot(state, careful) {
  const player = state.player;
  let move = 0;
  let jump = false;
  let hide = false;
  // Step away from a falling knife's landing spot.
  for (let index = 0; index < state.entities.length; index += 1) {
    const item = state.entities[index];
    if (!item.active || item.kind !== KIND_FALLING) continue;
    const screenX = item.x - state.distance;
    if (Math.abs(screenX + item.width / 2 - (player.x + PLAYER.width / 2)) < 90 && item.y < FIELD.groundY - 200) {
      move = screenX < player.x ? 1 : -1;
    }
  }
  // Hide in a haystack when the farmer is breathing down the turkey's neck.
  // If one is ahead, run toward it; once inside, hold still and hide.
  let seekingHay = false;
  if (state.farmer.gap < 210) {
    let hay = null;
    for (let index = 0; index < state.entities.length; index += 1) {
      const item = state.entities[index];
      if (!item.active || item.kind !== KIND_HAY) continue;
      const screenX = item.x - state.distance;
      if (screenX > player.x - 70 && screenX < player.x + 460 && (hay === null || screenX < hay)) hay = screenX;
    }
    if (hay !== null) {
      seekingHay = true;
      if (hay > player.x - 20 && hay < player.x + 90) {
        hide = true;
        move = hay + 48 > player.x + PLAYER.width / 2 ? 1 : -1;
      } else {
        move = 1;
      }
    }
  }
  if (!careful) return { move: 0, jump: false, hide: false };
  const hazard = nextHazard(state);
  if (hazard !== null && hazard.item.kind !== KIND_HAY) {
    const distance = hazard.screenX - player.x;
    const ahead = hazard.item.kind === KIND_OVEN ? JUMP_AHEAD_OVEN : JUMP_AHEAD_FENCE;
    if (distance < ahead && player.onGround) jump = true;
  }
  // While airborne, keep running right: it stretches the jump over wide hazards.
  if (!player.onGround && !seekingHay) move = 1;
  // Drift toward the nearest corn on the ground, unless heading for a haystack.
  if (!jump && !seekingHay) {
    let corn = null;
    for (let index = 0; index < state.entities.length; index += 1) {
      const item = state.entities[index];
      if (!item.active || item.kind !== KIND_CORN) continue;
      const screenX = item.x - state.distance;
      if (screenX < player.x - 10 || screenX > player.x + 420) continue;
      if (corn === null || screenX < corn) corn = screenX;
    }
    if (corn !== null) move = corn > player.x + PLAYER.width / 2 + 10 ? 1 : corn < player.x + PLAYER.width / 2 - 10 ? -1 : 0;
  }
  return { move, jump, hide };
}

function runForward(world, seconds, careful) {
  const steps = Math.floor(seconds / STEP);
  for (let index = 0; index < steps; index += 1) {
    const steer = autopilot(world.state, careful);
    const events = world.step(STEP, steer.move, steer.jump, steer.hide, false);
    if (events & EVENT_OVER) break;
  }
}

/**
 * Set `world` to the named scene (start, play, end or kitchen; any other name
 * is start) and return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'end' && name !== 'kitchen') {
    for (let index = 0; index < START_SECONDS / STEP; index += 1) {
      world.step(STEP, 0, false, false, true);
    }
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'kitchen') {
    // Fast-forward the world into the kitchen stage, then play it for real.
    world.state.distance = 950 * 40;
    world.state.distanceMetres = 950;
    world.state.nextSpawnX = world.state.distance + 900;
    world.state.stageIndex = 2;
    world.state.score = 2140;
    world.state.lives = 3;
    world.state.farmer.gap = 250;
    runForward(world, KITCHEN_SECONDS, true);
    const over = world.state.lives === 0 || world.state.over;
    return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: Math.floor(world.state.score) };
  }
  if (name === 'end') {
    const limit = Math.floor(END_LIMIT_SECONDS / STEP);
    for (let index = 0; index < limit; index += 1) {
      const steer = autopilot(world.state, false);
      if (world.step(STEP, steer.move, steer.jump, steer.hide, false) & EVENT_OVER) break;
    }
    return { screen: SCREEN_OVER, best: Math.floor(world.state.score) };
  }
  runForward(world, PLAY_SECONDS, true);
  const over = world.state.lives === 0 || world.state.over;
  return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: Math.floor(world.state.score) };
}
