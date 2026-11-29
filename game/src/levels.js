// Goals beyond free play: three challenges, each with its own win test, plus
// the fixed scenes the screenshots are taken from. Every scene plays the real
// physics forward from a fresh world with a fixed seed, so the same seed
// always stages the same frame.
import { GROUND_Y, VIEW } from './config.js';
import { addBox, addCircle, spawnParticles, stepWorld } from './physics.js';
import { buildCart, buildRamp, buildRocket, buildTower, buildWreckingBall, newWorld, scatterProps, addPlankBetween, buildRopeBridge } from './world.js';
import { STEP } from './config.js';

export const CHALLENGES = [
  {
    id: 'bridge',
    name: 'Bridge Builder',
    blurb: 'Bridge the gap, then roll the cart across. The cart drives itself — your bridge must hold.',
    setup: arrangeBridge,
  },
  {
    id: 'bomb',
    name: 'Bomb the Tower',
    blurb: 'You have 3 bombs. Flatten the tower — every crate must end up below the red line.',
    setup: arrangeBomb,
  },
  {
    id: 'quake',
    name: 'Quake Test',
    blurb: 'The ground shakes for 8 seconds. Keep at least 6 crates standing tall.',
    setup: arrangeQuake,
  },
];

export function challengeById(id) {
  return CHALLENGES.find((c) => c.id === id) || null;
}

// ---- Bridge Builder ----

function arrangeBridge(world) {
  world.mode = 'bridge';
  world.challengeState = 'build';
  world.challengeMessage = 'Build a bridge across the gap, then press ENTER to roll the cart.';
  world.timer = 0;
  // Left cliff and right cliff, a pit between them.
  addBox(world, 240, GROUND_Y + 60, 480, 120, 0, { static: true, color: 'stone', material: 'stone' });
  addBox(world, 1040, GROUND_Y + 60, 480, 120, 0, { static: true, color: 'stone', material: 'stone' });
  // A couple of starter planks to hint the idea.
  addPlankBetween(world, 420, GROUND_Y - 6, 520, GROUND_Y - 6, 11, 'plank');
  buildCart(world, 300, GROUND_Y - 60, { motor: 0 });
  world.cart.body.label = 'cart';
  // Flag on the far side.
  addBox(world, 1060, GROUND_Y - 40, 8, 80, 0, { static: true, color: 'beam', material: 'beam' });
  addBox(world, 1085, GROUND_Y - 66, 46, 28, 0, { static: true, color: 'ball', material: 'ball' });
}

function tickBridge(world, dt) {
  const cart = world.cart;
  if (!cart) return;
  if (world.challengeState === 'build') return;
  if (world.challengeState === 'rolling') {
    world.timer += dt;
    // Cart drives right.
    cart.w1.motor = 8;
    cart.w2.motor = 8;
    if (cart.body.x > 1020 && cart.body.y < GROUND_Y + 10) {
      world.challengeState = 'won';
      world.challengeMessage = 'CROSSED! Your bridge held — the cart made it to the flag.';
      world.score += 100;
      spawnParticles(world, cart.body.x, cart.body.y - 40, 40, '#ffd23c', 300, 5);
    } else if (cart.body.y > GROUND_Y + 120 || world.timer > 25) {
      world.challengeState = 'lost';
      world.challengeMessage = 'The cart fell into the pit. Strengthen the bridge and try again (R to reset).';
    }
  }
}

// ---- Bomb the Tower ----

function arrangeBomb(world) {
  world.mode = 'bomb';
  world.challengeState = 'playing';
  world.challengeMessage = 'Place bombs (tool 9) near the tower — 3 bombs, flatten it below the red line.';
  world.bombsLeft = 3;
  world.timer = 0;
  buildTower(world, 640, GROUND_Y, 6, 2, 56);
  // A ball on top to knock off for style.
  addCircle(world, 640, GROUND_Y - 6 * 57 - 30, 24, { color: 'ball', material: 'ball' });
}

function tickBomb(world, dt) {
  if (world.challengeState !== 'playing') return;
  world.timer += dt;
  const line = GROUND_Y - 150;
  const cratesUp = world.tower.filter((b) => b.alive && b.y < line).length;
  if (cratesUp === 0 && world.timer > 2) {
    world.challengeState = 'won';
    world.challengeMessage = 'FLATTENED! The tower is down — every crate below the line.';
    world.score += 100;
  } else if (world.bombsLeft <= 0 && world.bodies.filter((b) => b.bomb > 0).length === 0 && world.timer > 6) {
    // No bombs left and nothing ticking: if the tower still stands, it is lost.
    const stillUp = world.tower.filter((b) => b.alive && b.y < line).length;
    if (stillUp > 0 && world.timer > 12) {
      world.challengeState = 'lost';
      world.challengeMessage = 'Out of bombs and the tower still stands. Press R to reset.';
    }
  }
}

// ---- Quake Test ----

function arrangeQuake(world) {
  world.mode = 'quake';
  world.challengeState = 'build';
  world.challengeMessage = 'Brace the tower with beams and ropes, then press ENTER to start the quake.';
  world.timer = 0;
  buildTower(world, 640, GROUND_Y, 7, 1, 56);
}

function tickQuake(world, dt) {
  if (world.challengeState === 'shaking') {
    world.timer += dt;
    if (world.timer >= 8) {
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
    }
  }
}

/** Advance the active challenge; returns nothing, sets world.challengeState. */
export function updateChallenge(world, dt) {
  if (world.mode === 'bridge') tickBridge(world, dt);
  else if (world.mode === 'bomb') tickBomb(world, dt);
  else if (world.mode === 'quake') tickQuake(world, dt);
}

/** Start the active challenge's action phase (ENTER key / GO button). */
export function startChallenge(world) {
  if (world.mode === 'bridge' && world.challengeState === 'build') {
    world.challengeState = 'rolling';
    world.timer = 0;
    world.challengeMessage = 'Rolling! Hold your breath…';
  } else if (world.mode === 'quake' && world.challengeState === 'build') {
    world.challengeState = 'shaking';
    world.quake = true;
    world.shakeTime = 8;
    world.timer = 0;
    world.challengeMessage = 'QUAKE! Hold on…';
  }
}

// ---- Screenshot scenes ----
// Each builds a fresh world, steps it a fixed number of times with a fixed seed,
// and returns the world ready to render once. Deterministic: same seed, same frame.

function advanceBy(world, seconds) {
  const count = Math.round(seconds / STEP);
  for (let i = 0; i < count; i += 1) {
    // No challenge updates in shots; plain physics.
    stepWorld(world, STEP);
  }
}

/** Title scene: a busy workshop — tower, rope bridge, cart and wrecking ball. */
export function sceneStart(seed = 7) {
  const world = newWorld(seed);
  const rng = world.random;
  buildTower(world, 300, GROUND_Y, 5, 2, 54);
  buildRopeBridge(world, 520, 860, GROUND_Y - 120);
  buildCart(world, 980, GROUND_Y - 60, { motor: 0 });
  buildWreckingBall(world, 1120, GROUND_Y - 20);
  scatterProps(world, rng);
  // A few planks mid-tumble for motion.
  addPlankBetween(world, 700, 300, 790, 330, 11, 'plank');
  addPlankBetween(world, 150, 260, 220, 300, 11, 'plank');
  advanceBy(world, 2.2);
  return world;
}

/** Build scene: the bridge challenge half-built, cart waiting, planks in the air. */
export function sceneBuild(seed = 7) {
  const world = newWorld(seed);
  arrangeBridge(world);
  // The player's half-finished bridge: planks leaning, one falling.
  addPlankBetween(world, 480, GROUND_Y - 8, 600, GROUND_Y - 30, 11, 'plank');
  addPlankBetween(world, 600, GROUND_Y - 30, 700, GROUND_Y - 60, 11, 'plank');
  addPlankBetween(world, 700, GROUND_Y - 60, 800, GROUND_Y - 40, 11, 'plank');
  addPlankBetween(world, 640, 380, 730, 420, 11, 'plank');
  addCircle(world, 760, 300, 20, { color: 'ball', material: 'ball' });
  addBox(world, 560, 420, 52, 52, 0.4, { color: 'crate', material: 'crate' });
  advanceBy(world, 1.6);
  return world;
}

/** Collapse scene: the bomb tower, one bomb just blown, crates flying. */
export function sceneCollapse(seed = 7) {
  const world = newWorld(seed);
  arrangeBomb(world);
  const first = addCircle(world, 640, GROUND_Y - 60, 18, { color: 'bomb', material: 'bomb', bomb: 1, fuse: 0.01 });
  first.fuse = 0.01;
  // A second bomb mid-air for drama.
  const second = addCircle(world, 700, 300, 18, { color: 'bomb', material: 'bomb', bomb: 1, fuse: 0.6 });
  second.fuse = 0.6;
  advanceBy(world, 1.15);
  return world;
}

/** Flight scene: the rocket off its ramp, mid-air with a thrust plume. */
export function sceneFlight(seed = 7) {
  const world = newWorld(seed);
  buildRamp(world, 420, GROUND_Y - 10);
  const rocket = buildRocket(world, 500, GROUND_Y - 140);
  rocket.thrust = 2200;
  rocket.vx = 300;
  rocket.vy = -260;
  rocket.angle = -0.45;
  // A cart chasing below and balls in the air for scale.
  buildCart(world, 820, GROUND_Y - 60, { motor: 0 });
  addCircle(world, 900, 300, 20, { color: 'ball', material: 'ball' });
  addCircle(world, 950, 240, 16, { color: 'ball', material: 'ball' });
  addPlankBetween(world, 300, 200, 380, 240, 11, 'plank');
  advanceBy(world, 0.7);
  return world;
}

export const SCENES = {
  start: sceneStart,
  build: sceneBuild,
  collapse: sceneCollapse,
  flight: sceneFlight,
};
