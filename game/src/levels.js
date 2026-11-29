// Goals beyond free play: three challenges, each with its own win test, plus
// the fixed scenes the screenshots are taken from. Every scene plays the
// real physics forward from a fresh world with a fixed seed, so the same
// seed always stages the same frame.
import { GROUND_Y, STEP } from './config.js';
import { addBox, addCircle, spawnParticles, stepWorld } from './physics.js';
import { addPlankBetween, buildCart, buildRamp, buildRocket, buildRopeBridge, buildTower, buildWreckingBall, newWorld, scatterProps } from './world.js';

// ---- Bridge Builder ----

const arrangeBridge = (world) => {
  world.mode = 'bridge';
  world.challengeState = 'build';
  world.challengeMessage = 'Build a bridge across the gap, then press ENTER to roll the cart.';
  world.timer = 0;
  // Left cliff and right cliff, a pit between them.
  const cliff = (x) => addBox(world, x, GROUND_Y + 60, 480, 120, 0, { material: 'stone', color: 'stone', static: true });
  cliff(240);
  cliff(1040);
  // A couple of starter planks to hint the idea.
  addPlankBetween(world, 420, GROUND_Y - 6, 520, GROUND_Y - 6, 11, 'plank');
  buildCart(world, 300, GROUND_Y - 60, { motor: 0 });
  world.cart.body.label = 'cart';
  // Flag on the far side.
  addBox(world, 1060, GROUND_Y - 40, 8, 80, 0, { material: 'beam', color: 'beam', static: true });
  addBox(world, 1085, GROUND_Y - 66, 46, 28, 0, { material: 'ball', color: 'ball', static: true });
};

const tickBridge = (world, dt) => {
  const cart = world.cart;
  if (cart === null) return;
  if (world.challengeState !== 'rolling') return;
  world.timer += dt;
  // Cart drives right.
  cart.w1.motor = 8;
  cart.w2.motor = 8;
  const crossed = cart.body.x > 1020 && cart.body.y < GROUND_Y + 10;
  const fell = cart.body.y > GROUND_Y + 120 || world.timer > 25;
  if (crossed) {
    world.challengeState = 'won';
    world.challengeMessage = 'CROSSED! Your bridge held — the cart made it to the flag.';
    world.score += 100;
    spawnParticles(world, cart.body.x, cart.body.y - 40, 40, '#ffd23c', 300, 5);
  } else if (fell) {
    world.challengeState = 'lost';
    world.challengeMessage = 'The cart fell into the pit. Strengthen the bridge and try again (R to reset).';
  }
};

// ---- Bomb the Tower ----

const arrangeBomb = (world) => {
  world.mode = 'bomb';
  world.challengeState = 'playing';
  world.challengeMessage = 'Place bombs (tool 9) near the tower — 3 bombs, flatten it below the red line.';
  world.bombsLeft = 3;
  world.timer = 0;
  buildTower(world, 640, GROUND_Y, 6, 2, 56);
  // A ball on top to knock off for style.
  addCircle(world, 640, GROUND_Y - 6 * 57 - 30, 24, { material: 'ball', color: 'ball' });
};

const tickBomb = (world, dt) => {
  if (world.challengeState !== 'playing') return;
  world.timer += dt;
  const line = GROUND_Y - 150;
  const cratesUp = world.tower.filter((b) => b.alive && b.y < line).length;
  if (cratesUp === 0 && world.timer > 2) {
    world.challengeState = 'won';
    world.challengeMessage = 'FLATTENED! The tower is down — every crate below the line.';
    world.score += 100;
    return;
  }
  const bombsTicking = world.bodies.filter((b) => b.bomb > 0).length;
  if (world.bombsLeft > 0 || bombsTicking > 0 || world.timer <= 6) return;
  // No bombs left and nothing ticking: if the tower still stands, it is lost.
  const stillUp = world.tower.filter((b) => b.alive && b.y < line).length;
  if (stillUp > 0 && world.timer > 12) {
    world.challengeState = 'lost';
    world.challengeMessage = 'Out of bombs and the tower still stands. Press R to reset.';
  }
};

// ---- Quake Test ----

const arrangeQuake = (world) => {
  world.mode = 'quake';
  world.challengeState = 'build';
  world.challengeMessage = 'Brace the tower with beams and ropes, then press ENTER to start the quake.';
  world.timer = 0;
  buildTower(world, 640, GROUND_Y, 7, 1, 56);
};

const tickQuake = (world, dt) => {
  if (world.challengeState !== 'shaking') return;
  world.timer += dt;
  if (world.timer < 8) return;
  world.quake = false;
  const standing = world.tower.filter((b) => b.alive && b.y < GROUND_Y - 120).length;
  if (standing >= 6) {
    world.challengeState = 'won';
    world.challengeMessage = `STILL STANDING! ${standing} crates held through the quake.`;
    world.score += 100;
  } else {
    world.challengeState = 'lost';
    world.challengeMessage = `Only ${standing} crates stayed up — brace it better and press R to retry.`;
  }
};

// One challenge entry: id, name, the blurb shown under it, and its setup.
const challenge = (id, name, blurb, setup) => ({ blurb, id, name, setup });

export const CHALLENGES = [
  challenge(
    'bridge',
    'Bridge Builder',
    'Bridge the gap, then roll the cart across. The cart drives itself — your bridge must hold.',
    arrangeBridge,
  ),
  challenge(
    'bomb',
    'Bomb the Tower',
    'You have 3 bombs. Flatten the tower — every crate must end up below the red line.',
    arrangeBomb,
  ),
  challenge(
    'quake',
    'Quake Test',
    'The ground shakes for 8 seconds. Keep at least 6 crates standing tall.',
    arrangeQuake,
  ),
];

// Find a challenge by id, or null when the id is not one of the three.
export const challengeById = (id) => {
  const found = CHALLENGES.find((entry) => entry.id === id);
  return found === undefined ? null : found;
};

// One tick function per challenge mode, looked up by the world's mode.
const TICKS = { bridge: tickBridge, bomb: tickBomb, quake: tickQuake };

// Advance the active challenge; returns nothing, sets world.challengeState.
export const updateChallenge = (world, dt) => {
  const tick = TICKS[world.mode];
  if (tick !== undefined) tick(world, dt);
};

// Start the active challenge's action phase (ENTER key / GO button).
export const startChallenge = (world) => {
  if (world.challengeState !== 'build') return;
  if (world.mode === 'bridge') {
    world.challengeState = 'rolling';
    world.timer = 0;
    world.challengeMessage = 'Rolling! Hold your breath…';
  } else if (world.mode === 'quake') {
    world.challengeState = 'shaking';
    world.quake = true;
    world.shakeTime = 8;
    world.timer = 0;
    world.challengeMessage = 'QUAKE! Hold on…';
  }
};

// ---- Screenshot scenes ----
// Each builds a fresh world, steps it a fixed number of times with a fixed
// seed, and returns the world ready to render once. Deterministic: same
// seed, same frame.

const advanceBy = (world, seconds) => {
  const count = Math.round(seconds / STEP);
  let i = 0;
  while (i < count) {
    // No challenge updates in shots; plain physics.
    stepWorld(world, STEP);
    i++;
  }
};

// Title scene: a busy workshop — tower, rope bridge, cart and wrecking ball.
export const sceneStart = (seed = 7) => {
  const world = newWorld(seed);
  const { random: rng } = world;
  buildTower(world, 300, GROUND_Y, 5, 2, 54);
  buildRopeBridge(world, 520, 860, GROUND_Y - 120);
  buildCart(world, 980, GROUND_Y - 60, { motor: 0 });
  buildWreckingBall(world, 1120, GROUND_Y - 20);
  scatterProps(world, rng);
  // A few planks mid-tumble for motion.
  const plank = (x1, y1, x2, y2) => addPlankBetween(world, x1, y1, x2, y2, 11, 'plank');
  plank(700, 300, 790, 330);
  plank(150, 260, 220, 300);
  advanceBy(world, 2.2);
  return world;
};

// Build scene: the bridge challenge half-built, cart waiting, planks in the air.
export const sceneBuild = (seed = 7) => {
  const world = newWorld(seed);
  arrangeBridge(world);
  // The player's half-finished bridge: planks leaning, one falling.
  const plank = (x1, y1, x2, y2) => addPlankBetween(world, x1, y1, x2, y2, 11, 'plank');
  plank(480, GROUND_Y - 8, 600, GROUND_Y - 30);
  plank(600, GROUND_Y - 30, 700, GROUND_Y - 60);
  plank(700, GROUND_Y - 60, 800, GROUND_Y - 40);
  plank(640, 380, 730, 420);
  addCircle(world, 760, 300, 20, { material: 'ball', color: 'ball' });
  addBox(world, 560, 420, 52, 52, 0.4, { material: 'crate', color: 'crate' });
  advanceBy(world, 1.6);
  return world;
};

// Collapse scene: the bomb tower, one bomb just blown, crates flying.
export const sceneCollapse = (seed = 7) => {
  const world = newWorld(seed);
  arrangeBomb(world);
  const first = addCircle(world, 640, GROUND_Y - 60, 18, { material: 'bomb', color: 'bomb', bomb: 1, fuse: 0.01 });
  first.fuse = 0.01;
  // A second bomb mid-air for drama.
  const second = addCircle(world, 700, 300, 18, { material: 'bomb', color: 'bomb', bomb: 1, fuse: 0.6 });
  second.fuse = 0.6;
  advanceBy(world, 1.15);
  return world;
};

// Flight scene: the rocket off its ramp, mid-air with a thrust plume.
export const sceneFlight = (seed = 7) => {
  const world = newWorld(seed);
  buildRamp(world, 420, GROUND_Y - 10);
  const rocket = buildRocket(world, 500, GROUND_Y - 140);
  rocket.thrust = 2200;
  rocket.vx = 300;
  rocket.vy = -260;
  rocket.angle = -0.45;
  // A cart chasing below and balls in the air for scale.
  buildCart(world, 820, GROUND_Y - 60, { motor: 0 });
  addCircle(world, 900, 300, 20, { material: 'ball', color: 'ball' });
  addCircle(world, 950, 240, 16, { material: 'ball', color: 'ball' });
  addPlankBetween(world, 300, 200, 380, 240, 11, 'plank');
  advanceBy(world, 0.7);
  return world;
};

export const SCENES = {
  start: sceneStart,
  build: sceneBuild,
  collapse: sceneCollapse,
  flight: sceneFlight,
};
