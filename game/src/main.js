// TUMBLEWORKS — a physics sandbox game. Entry point: fixed-step loop, screens,
// tool input, challenges, save/load, and the ?shot= screenshot scenes.
import { GROUND_Y, STEP, VIEW } from './config.js';
import { stepWorld } from './physics.js';
import { newWorld, clearDynamic, loadScene, saveScene, buildTower, scatterProps, buildRopeBridge, buildCart } from './world.js';
import { CHALLENGES, challengeById, startChallenge, updateChallenge } from './levels.js';
import { render } from './render.js';
import { TOOLS, newToolState, toolByKey, toolMove, toolPress, toolRelease, toolRotate } from './tools.js';
import { SoundFX } from './audio.js';
import { chipAt, newInput, overToolbar, pointerPos, toolbarSlotAt } from './input.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW.width;
canvas.height = VIEW.height;

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seed = Number(params.get('seed') || 7) || 7;

const sound = new SoundFX();
const input = newInput(canvas);
const toolState = newToolState();

let world;
let screen = 'title';
let paused = false;
let slowMo = false;
let savedScene = null;
let lastWonState = '';

function playSound(kind, power = 0.5) {
  if (kind === 'thud') sound.thud(power);
  else if (kind === 'boom') sound.boom();
  else if (kind === 'place') sound.place();
  else if (kind === 'pin') sound.pin();
  else if (kind === 'rope') sound.rope();
  else if (kind === 'erase') sound.erase();
  else if (kind === 'deny') sound.deny();
  else if (kind === 'win') sound.win();
  else if (kind === 'click') sound.click();
}

/** Drain the world's event queue into sounds. */
function drainEvents() {
  let thuds = 0;
  for (const event of world.events) {
    if (event.type === 'boom') playSound('boom');
    else if (event.type === 'thud' && thuds < 2) {
      playSound('thud', event.power);
      thuds += 1;
    }
  }
  world.events.length = 0;
}

/** Switch to a challenge (or back to free play) with a fresh world. */
function pickMode(mode) {
  const challenge = challengeById(mode);
  world = newWorld(seed);
  if (challenge) {
    challenge.setup(world);
    world.challenge = challenge;
  } else {
    world.mode = 'sandbox';
    world.challengeMessage = 'Free play — build anything. Pick a challenge below when you want a goal.';
    buildTower(world, 300, GROUND_Y, 5, 2, 54);
    buildRopeBridge(world, 520, 860, GROUND_Y - 120);
    buildCart(world, 1000, GROUND_Y - 60, { motor: 0 });
    scatterProps(world, world.random);
  }
  toolState.dragging = false;
  lastWonState = '';
}

function resetCurrentMode() {
  pickMode(world.mode);
  playSound('click');
}

function frame(dt) {
  if (!paused) {
    const scale = slowMo ? 0.25 : 1;
    stepWorld(world, dt * scale);
    updateChallenge(world, dt * scale);
    if (world.challengeState === 'won' && lastWonState !== 'won') {
      playSound('win');
      lastWonState = 'won';
    } else if (world.challengeState === 'lost') {
      lastWonState = 'lost';
    }
    drainEvents();
  }
  render(ctx, world, toolState, screen, paused, slowMo);
}

let lastTime = performance.now();
let accumulator = 0;
function loop(now) {
  const dt = Math.min((now - lastTime) / 1000, 0.1);
  lastTime = now;
  accumulator += dt;
  while (accumulator >= STEP) {
    frame(STEP);
    accumulator -= STEP;
  }
  requestAnimationFrame(loop);
}

// ---- screenshot mode: stage the scene, render once, stop ----
if (shotName) {
  const staged = stageShot(shotName, seed);
  world = staged.world;
  screen = staged.screen;
  render(ctx, world, toolState, screen, false, false);
  document.title = `TUMBLEWORKS — shot ${shotName}`;
} else {
  // ---- live game ----
  world = newWorld(seed);
  // Opening sandbox: tower, props, a rope bridge and a cart to play with.
  buildTower(world, 300, GROUND_Y, 5, 2, 54);
  buildRopeBridge(world, 520, 860, GROUND_Y - 120);
  buildCart(world, 1000, GROUND_Y - 60, { motor: 0 });
  scatterProps(world, world.random);
  world.challengeMessage = 'Free play — build anything. Pick a challenge below when you want a goal.';
  screen = 'title';
  requestAnimationFrame(loop);
}

// ---- pointer input ----
canvas.addEventListener('pointerdown', (event) => {
  sound.ensure();
  const pos = pointerPos(input, event);
  input.down = true;
  input.mouseX = pos.x;
  input.mouseY = pos.y;
  if (screen === 'title') {
    screen = 'play';
    playSound('click');
    return;
  }
  if (overToolbar(pos.y)) {
    const slot = toolbarSlotAt(pos.x);
    if (slot >= 0) {
      toolState.tool = TOOLS[slot].id;
      playSound('click');
    }
    return;
  }
  const chip = chipAt(pos.x, pos.y, (label) => {
    ctx.font = 'bold 13px sans-serif';
    return ctx.measureText(label).width;
  });
  if (chip) {
    pickMode(chip);
    playSound('click');
    return;
  }
  const result = toolPress(world, toolState, pos.x, pos.y, sound);
  if (result) playSound(result);
});

canvas.addEventListener('pointermove', (event) => {
  const pos = pointerPos(input, event);
  input.mouseX = pos.x;
  input.mouseY = pos.y;
  if (input.down && toolState.dragging) toolMove(toolState, pos.x, pos.y);
});

window.addEventListener('pointerup', () => {
  if (!input.down) return;
  input.down = false;
  if (screen !== 'play') return;
  const result = toolRelease(world, toolState, sound);
  if (result) playSound(result);
});

canvas.addEventListener('contextmenu', (event) => event.preventDefault());

// ---- keyboard ----
window.addEventListener('keydown', (event) => {
  if (event.repeat) return;
  const key = event.key.toLowerCase();
  if (screen === 'title' && (key === 'enter' || key === ' ')) {
    screen = 'play';
    playSound('click');
    return;
  }
  const tool = toolByKey(key);
  if (tool) {
    toolState.tool = tool.id;
    playSound('click');
    return;
  }
  if (key === ' ') {
    paused = !paused;
    playSound('click');
    event.preventDefault();
  } else if (key === 'shift') {
    slowMo = !slowMo;
  } else if (key === 'r') {
    toolRotate(toolState, Math.PI / 6);
  } else if (key === 'c') {
    clearDynamic(world);
    world.challengeMessage = 'Cleared — a fresh patch of sky.';
    playSound('erase');
  } else if (key === 's') {
    savedScene = saveScene(world);
    world.challengeMessage = 'Scene saved in memory (L to load it back).';
    playSound('click');
  } else if (key === 'l') {
    if (savedScene && loadScene(world, savedScene)) {
      world.challengeMessage = 'Scene loaded.';
      playSound('click');
    } else {
      world.challengeMessage = 'Nothing saved yet — press S first.';
      playSound('deny');
    }
  } else if (key === 'enter') {
    startChallenge(world);
    playSound('click');
  } else if (key === 'm') {
    sound.enabled = !sound.enabled;
  }
});

window.addEventListener('keyup', (event) => {
  if (event.key === 'Shift') slowMo = false;
});

// Expose the live state for debugging from the console.
window.__tumbleworks = {
  get world() { return world; },
  get screen() { return screen; },
  challenges: CHALLENGES,
  pickMode,
  version: '1.0.0',
};
