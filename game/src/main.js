// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between four screens:
// title, play, paused and game over (caught or escaped).
//
// ?seed=N fixes the run's pattern. ?shot=start|play|end|kitchen (with
// &seed=N) stages that scene instead of running the loop, paints it twice
// and sets window.__shotReady for a screenshot.

import { BEST_KEY, LIVES, STEP } from './config.js';
import { createRandom } from './random.js';
import { createSound } from './audio.js';
import {
  EVENT_ESCAPED,
  EVENT_FEATHER,
  EVENT_HIDDEN,
  EVENT_HIT,
  EVENT_OVER,
  EVENT_PICKUP,
  EVENT_SPOTTED,
  EVENT_STAGE,
  EVENT_STUMBLE,
  createWorld,
} from './world.js';
import {
  ACTION_CONFIRM,
  ACTION_JUMP,
  ACTION_MUTE,
  ACTION_PAUSE,
  createInput,
} from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;
/** How long a stage banner stays on screen, in seconds. */
const BANNER_SECONDS = 2.4;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const sound = createSound();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, null);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let banner = null;
  let bannerTimer = 0;
  let pendingJump = false;

  // Screen readers (and anyone watching the page's text) hear the screen changes and each hit.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    sound.unlock();
    sound.click();
    world.reset();
    accumulator = 0;
    banner = null;
    bannerTimer = 0;
    screen = SCREEN_PLAY;
    announce(`Playing. ${LIVES} lives. Run for the woods.`);
  }

  function endGame() {
    screen = SCREEN_OVER;
    const score = Math.floor(world.state.score);
    if (score > best) {
      best = score;
      saveBest(best);
    }
    if (world.state.overReason === 'escaped') {
      sound.escaped();
      announce(`Escaped. Score ${score}. Best ${best}.`);
    } else {
      sound.caught();
      announce(`Caught. Score ${score}. Best ${best}.`);
    }
  }

  function handleEvents(events) {
    if (events & EVENT_OVER) {
      endGame();
      return;
    }
    if (events & EVENT_HIT) {
      sound.hit();
      announce(world.state.lives === 1 ? 'Hit. 1 life left.' : `Hit. ${world.state.lives} lives left.`);
    }
    if (events & EVENT_STUMBLE) sound.stumble();
    if (events & EVENT_PICKUP) sound.pickup();
    if (events & EVENT_FEATHER) sound.feather();
    if (events & EVENT_HIDDEN) {
      sound.hide();
      announce('Hidden in the hay. The farmer is searching.');
    }
    if (events & EVENT_SPOTTED) {
      sound.spotted();
      announce('Spotted. Run.');
    }
    if (events & EVENT_STAGE) {
      sound.stageUp();
      banner = world.state.stageIndex === 1 ? 'The Barn' : world.state.stageIndex === 2 ? 'The Kitchen' : 'The Woods - almost free';
      bannerTimer = BANNER_SECONDS;
      announce(banner);
    }
    if (events & EVENT_ESCAPED) sound.gobble();
  }

  function handleActions(actions) {
    if (actions & ACTION_MUTE) {
      const muted = sound.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) {
      startGame();
      pendingJump = false;
    } else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, 0, false, false, true);
      return;
    }
    const jump = pendingJump && screen === SCREEN_PLAY;
    pendingJump = false;
    if (jump && world.state.player.onGround && !world.state.player.hidden) sound.jump();
    const events = world.step(STEP, input.direction(), jump, input.hiding(), false);
    handleEvents(events);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const dtFrame = Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    accumulator += dtFrame;
    const actions = input.takeActions();
    if (actions & ACTION_JUMP) pendingJump = true;
    handleActions(actions);
    if (bannerTimer > 0) bannerTimer -= dtFrame;
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best, bannerTimer > 0 ? banner : null);
  }

  // Leaving the tab pauses a running game rather than letting the farmer catch the turkey unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Gobble Run. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
