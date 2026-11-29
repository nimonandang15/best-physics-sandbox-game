// TUMBLEWORKS — the game itself. Fixed-step loop, screens, tool input,
// challenges, save/load, and the ?shot= screenshot scenes.
import { GROUND_Y, STEP, VIEW } from './config.js';
import { stepWorld } from './physics.js';
import { buildCart, buildRopeBridge, buildTower, clearDynamic, loadScene, newWorld, saveScene, scatterProps } from './world.js';
import { CHALLENGES, challengeById, startChallenge, updateChallenge } from './levels.js';
import { render } from './render.js';
import { TOOLS, newToolState, toolByKey, toolMove, toolPress, toolRelease, toolRotate } from './tools.js';
import { SoundFX } from './audio.js';
import { chipAt, newInput, overToolbar, pointerPos, toolbarSlotAt } from './input.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const { width, height } = VIEW;
canvas.width = width;
canvas.height = height;

const query = new URLSearchParams(window.location.search);
const shotName = query.get('shot');
const seed = Number(query.get('seed') ?? 7) || 7;

const sound = new SoundFX();
const input = newInput(canvas);
const toolState = newToolState();

let world;
let screen = 'title', paused = false, slowMo = false;
let savedScene = null, lastWonState = '';

// One sound per kind, looked up by name; 'thud' takes a power, the rest
// ignore the extra argument.
const SOUNDS = {
  thud: (power) => sound.thud(power),
  boom: () => sound.boom(),
  place: () => sound.place(),
  pin: () => sound.pin(),
  rope: () => sound.rope(),
  erase: () => sound.erase(),
  deny: () => sound.deny(),
  win: () => sound.win(),
  click: () => sound.click(),
};

const emitSound = (kind, power = 0.5) => {
  const play = SOUNDS[kind];
  if (play !== undefined) play(power);
};

// Drain the world's event queue into sounds (at most two thuds a frame).
const flushEvents = () => {
  let thuds = 0;
  world.events.forEach((event) => {
    if (event.type === 'boom') emitSound('boom');
    if (event.type !== 'thud') return;
    if (thuds >= 2) return;
    emitSound('thud', event.power);
    thuds += 1;
  });
  world.events.length = 0;
};

// The opening sandbox: tower, props, a rope bridge and a cart to play with.
const openSandbox = (w) => {
  w.mode = 'sandbox';
  w.challengeMessage = 'Free play — build anything. Pick a challenge below when you want a goal.';
  buildTower(w, 300, GROUND_Y, 5, 2, 54);
  buildRopeBridge(w, 520, 860, GROUND_Y - 120);
  buildCart(w, 1000, GROUND_Y - 60, { motor: 0 });
  scatterProps(w, w.random);
};

// Switch to a challenge (or back to free play) with a fresh world.
const chooseMode = (mode) => {
  const challenge = challengeById(mode);
  world = newWorld(seed);
  if (challenge === null) {
    openSandbox(world);
  } else {
    challenge.setup(world);
    world.challenge = challenge;
  }
  toolState.dragging = false;
  lastWonState = '';
};

const restartMode = () => {
  chooseMode(world.mode);
  emitSound('click');
};

const tickFrame = (dt) => {
  if (paused) {
    render(ctx, world, toolState, screen, paused, slowMo);
    return;
  }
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
  render(ctx, world, toolState, screen, paused, slowMo);
};

let prevStamp = performance.now();
let timeDebt = 0;
const runLoop = (now) => {
  const dt = Math.min((now - prevStamp) / 1000, 0.1);
  prevStamp = now;
  timeDebt += dt;
  for (; timeDebt >= STEP; timeDebt -= STEP) tickFrame(STEP);
  requestAnimationFrame(runLoop);
};

// ---- screenshot mode: stage the scene, render once, stop ----
if (shotName) {
  const staged = stageShot(shotName, seed);
  world = staged.world;
  screen = staged.screen;
  render(ctx, world, toolState, screen, false, false);
  const title = `TUMBLEWORKS — shot ${shotName}`;
  document.title = title;
} else {
  // ---- live game ----
  world = newWorld(seed);
  openSandbox(world);
  screen = 'title';
  requestAnimationFrame(runLoop);
}

// ---- pointer input ----
const handlePress = (event) => {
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
  const measure = (label) => {
    ctx.font = 'bold 13px sans-serif';
    return ctx.measureText(label).width;
  };
  const chip = chipAt(pos.x, pos.y, measure);
  if (chip) {
    chooseMode(chip);
    emitSound('click');
    return;
  }
  const result = toolPress(world, toolState, pos.x, pos.y, sound);
  if (result) emitSound(result);
};

const handleDrag = (event) => {
  const pos = pointerPos(input, event);
  input.mouseX = pos.x;
  input.mouseY = pos.y;
  if (input.down && toolState.dragging) toolMove(toolState, pos.x, pos.y);
};

const handleLift = () => {
  if (input.down === false) return;
  input.down = false;
  if (screen !== 'play') return;
  const result = toolRelease(world, toolState, sound);
  if (result) emitSound(result);
};

canvas.addEventListener('pointerdown', handlePress);
canvas.addEventListener('pointermove', handleDrag);
window.addEventListener('pointerup', handleLift);
canvas.addEventListener('contextmenu', (event) => {
  event.preventDefault();
});

// ---- keyboard ----
const handleKey = (event) => {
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
  // One action per key, looked up by the lowercased key name.
  const ACTIONS = {
    ' ': () => {
      paused = !paused;
      emitSound('click');
      event.preventDefault();
    },
    shift: () => {
      slowMo = !slowMo;
    },
    r: () => toolRotate(toolState, Math.PI / 6),
    c: () => {
      clearDynamic(world);
      world.challengeMessage = 'Cleared — a fresh patch of sky.';
      emitSound('erase');
    },
    s: () => {
      savedScene = saveScene(world);
      world.challengeMessage = 'Scene saved in memory (L to load it back).';
      emitSound('click');
    },
    l: () => {
      if (savedScene && loadScene(world, savedScene)) {
        world.challengeMessage = 'Scene loaded.';
        emitSound('click');
      } else {
        world.challengeMessage = 'Nothing saved yet — press S first.';
        emitSound('deny');
      }
    },
    enter: () => {
      startChallenge(world);
      emitSound('click');
    },
    m: () => {
      sound.enabled = !sound.enabled;
    },
  };
  const action = ACTIONS[key];
  if (action !== undefined) action();
};

window.addEventListener('keydown', handleKey);

window.addEventListener('keyup', (event) => {
  if (event.key !== 'Shift') return;
  slowMo = false;
});

// Expose the live state for debugging from the console.
window.__tumbleworks = {
  challenges: CHALLENGES,
  pickMode: chooseMode,
  version: '1.0.0',
  get world() { return world; },
  get screen() { return screen; },
};
