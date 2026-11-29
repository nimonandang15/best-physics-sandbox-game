// TUMBLEWORKS — the game itself. Fixed-step loop, screens, tool input,
// challenges, save/load, and the ?shot= screenshot scenes.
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

const query = new URLSearchParams(window.location.search);
const shotName = query.get('shot');
const seed = Number(query.get('seed') || 7) || 7;

const sound = new SoundFX();
const input = newInput(canvas);
const toolState = newToolState();

let world;
let screen = 'title';
let paused = false;
let slowMo = false;
let savedScene = null;
let lastWonState = '';

function emitSound(kind, power = 0.5) {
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
function flushEvents() {
  let thuds = 0;
  for (const event of world.events) {
    if (event.type === 'boom') emitSound('boom');
    else if (event.type === 'thud' && thuds < 2) {
      emitSound('thud', event.power);
      thuds += 1;
    }
  }
  world.events.length = 0;
}

/** Switch to a challenge (or back to free play) with a fresh world. */
function chooseMode(mode) {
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

function restartMode() {
  chooseMode(world.mode);
  emitSound('click');
}

function tickFrame(dt) {
  if (!paused) {
    const scale = slowMo ? 0.25 : 1;
    stepWorld(world, dt * scale);
    updateChallenge(world, dt * scale);
    if (world.challengeState === 'won' && lastWonState !== 'won') {
      emitSound('win');
      lastWonState = 'won';
    } else if (world.challengeState === 'lost') {
      lastWonState = 'lost';
    }
    flushEvents();
  }
  render(ctx, world, toolState, screen, paused, slowMo);
}

let prevStamp = performance.now();
let timeDebt = 0;
function runLoop(now) {
  const dt = Math.min((now - prevStamp) / 1000, 0.1);
  prevStamp = now;
  timeDebt += dt;
  while (timeDebt >= STEP) {
    tickFrame(STEP);
    timeDebt -= STEP;
  }
  requestAnimationFrame(runLoop);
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
  requestAnimationFrame(runLoop);
}

// ---- pointer input ----
function handlePress(event) {
  sound.ensure();
  const pos = pointerPos(input, event);
  input.down = true;
  input.mouseX = pos.x;
  input.mouseY = pos.y;
  if (screen === 'title') {
    screen = 'play';
    emitSound('click');
    return;
  }
  if (overToolbar(pos.y)) {
    const slot = toolbarSlotAt(pos.x);
    if (slot >= 0) {
      toolState.tool = TOOLS[slot].id;
      emitSound('click');
    }
    return;
  }
  const chip = chipAt(pos.x, pos.y, (label) => {
    ctx.font = 'bold 13px sans-serif';
    return ctx.measureText(label).width;
  });
  if (chip) {
    chooseMode(chip);
    emitSound('click');
    return;
  }
  const result = toolPress(world, toolState, pos.x, pos.y, sound);
  if (result) emitSound(result);
}

function handleDrag(event) {
  const pos = pointerPos(input, event);
  input.mouseX = pos.x;
  input.mouseY = pos.y;
  if (input.down && toolState.dragging) toolMove(toolState, pos.x, pos.y);
}

function handleLift() {
  if (!input.down) return;
  input.down = false;
  if (screen !== 'play') return;
  const result = toolRelease(world, toolState, sound);
  if (result) emitSound(result);
}

canvas.addEventListener('pointerdown', handlePress);
canvas.addEventListener('pointermove', handleDrag);
window.addEventListener('pointerup', handleLift);
canvas.addEventListener('contextmenu', (event) => event.preventDefault());

// ---- keyboard ----
function handleKey(event) {
  if (event.repeat) return;
  const key = event.key.toLowerCase();
  if (screen === 'title' && (key === 'enter' || key === ' ')) {
    screen = 'play';
    emitSound('click');
    return;
  }
  const tool = toolByKey(key);
  if (tool) {
    toolState.tool = tool.id;
    emitSound('click');
    return;
  }
  if (key === ' ') {
    paused = !paused;
    emitSound('click');
    event.preventDefault();
  } else if (key === 'shift') {
    slowMo = !slowMo;
  } else if (key === 'r') {
    toolRotate(toolState, Math.PI / 6);
  } else if (key === 'c') {
    clearDynamic(world);
    world.challengeMessage = 'Cleared — a fresh patch of sky.';
    emitSound('erase');
  } else if (key === 's') {
    savedScene = saveScene(world);
    world.challengeMessage = 'Scene saved in memory (L to load it back).';
    emitSound('click');
  } else if (key === 'l') {
    if (savedScene && loadScene(world, savedScene)) {
      world.challengeMessage = 'Scene loaded.';
      emitSound('click');
    } else {
      world.challengeMessage = 'Nothing saved yet — press S first.';
      emitSound('deny');
    }
  } else if (key === 'enter') {
    startChallenge(world);
    emitSound('click');
  } else if (key === 'm') {
    sound.enabled = !sound.enabled;
  }
}

window.addEventListener('keydown', handleKey);

window.addEventListener('keyup', (event) => {
  if (event.key === 'Shift') slowMo = false;
});

// Expose the live state for debugging from the console.
window.__tumbleworks = {
  get world() { return world; },
  get screen() { return screen; },
  challenges: CHALLENGES,
  pickMode: chooseMode,
  version: '1.0.0',
};
