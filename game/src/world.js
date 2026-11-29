// The world: ground, scenery builders and the sandbox's shared state.
// Levels and shot scenes are assembled from these helpers.
import { GROUND_Y, VIEW } from './config.js';
import { addBox, addCircle, addPoly, addPin, addRope, createWorld, makeGroup, spawnParticles } from './physics.js';
import { makeRandom, range } from './random.js';

/** A fresh world with its ground, walls and a few clouds. */
export function newWorld(seed = 1) {
  const world = createWorld();
  world.seed = seed;
  world.random = makeRandom(seed);
  world.mode = 'sandbox';
  world.challenge = null;
  world.challengeState = 'idle';
  world.challengeMessage = '';
  world.score = 0;
  world.bombsLeft = 0;
  world.cart = null;
  world.rocket = null;
  world.tower = [];
  world.timer = 0;
  world.clouds = [];
  for (let i = 0; i < 5; i += 1) {
    world.clouds.push({
      x: world.random() * VIEW.width,
      y: 40 + world.random() * 130,
      s: 0.6 + world.random() * 0.9,
      speed: 6 + world.random() * 8,
    });
  }
  // Ground slab and invisible side walls (static, so everything rests on them).
  addBox(world, VIEW.width / 2, GROUND_Y + 60, VIEW.width + 400, 120, 0, { static: true, color: 'stone', material: 'stone' });
  addBox(world, -30, VIEW.height / 2, 60, VIEW.height * 2, 0, { static: true, color: 'stone', material: 'stone' });
  addBox(world, VIEW.width + 30, VIEW.height / 2, 60, VIEW.height * 2, 0, { static: true, color: 'stone', material: 'stone' });
  return world;
}

/** A cliff: a static block whose top is the ground level on one side of a gap. */
export function addCliff(world, x, width) {
  return addBox(world, x, GROUND_Y + 60, width, 120, 0, { static: true, color: 'stone', material: 'stone' });
}

/** A wooden plank between two points (beam tool's favourite). */
export function addPlankBetween(world, x1, y1, x2, y2, thick = 12, material = 'plank') {
  const len = Math.hypot(x2 - x1, y2 - y1);
  const angle = Math.atan2(y2 - y1, x2 - x1);
  return addBox(world, (x1 + x2) / 2, (y1 + y2) / 2, Math.max(len, 20), thick, angle, { color: material, material });
}

/** A stack of crates: a tower that loves to fall over. */
export function buildTower(world, cx, baseY, rows, cols = 1, size = 54) {
  const tower = [];
  for (let r = 0; r < rows; r += 1) {
    const y = baseY - size / 2 - r * (size + 1);
    for (let c = 0; c < cols; c += 1) {
      // Neatly stacked, no tilt and no zigzag: a tower that starts leaning
      // topples on its own before the player ever touches it (a tilted crate
      // rests on a corner, the solver's torque walks it over, and the bomb
      // challenge then wins itself). Bombs and the quake still knock it down.
      const x = cx + (c - (cols - 1) / 2) * (size + 2);
      const box = addBox(world, x, y, size, size, 0, {
        color: 'crate', material: 'crate', rest: 0.05, fric: 0.8,
      });
      tower.push(box);
    }
  }
  world.tower = tower;
  return tower;
}

/** A little cart: a box body with two motorised wheels pinned underneath. */
export function buildCart(world, x, y, opts = {}) {
  // One collision group for the whole cart: the wheels overlap the body
  // where the pins hold them, so they must never collide with it.
  const group = makeGroup();
  const body = addBox(world, x, y, 92, 34, 0, { color: 'cart', material: 'cart', fric: 0.5, group });
  const wheelR = 17;
  const w1 = addCircle(world, x - 30, y + 26, wheelR, { color: 'wheel', material: 'wheel', fric: 1.2, motor: opts.motor ?? 0, group });
  const w2 = addCircle(world, x + 30, y + 26, wheelR, { color: 'wheel', material: 'wheel', fric: 1.2, motor: opts.motor ?? 0, group });
  addPin(world, body, w1, -30, 9, 0, 0);
  addPin(world, body, w2, 30, 9, 0, 0);
  const cart = { body, w1, w2 };
  world.cart = cart;
  return cart;
}

/** A rocket: nose cone, body and fins, with thrust for lift-off. */
export function buildRocket(world, x, y) {
  // One collision group: nose and fins overlap the body where the pins hold
  // them, so they must never collide with it (or each other).
  const group = makeGroup();
  const body = addBox(world, x, y, 34, 86, 0, { color: 'rocket', material: 'rocket', fric: 0.4, group });
  const nose = addPoly(world, x, y - 58, [
    { x: -17, y: 16 },
    { x: 17, y: 16 },
    { x: 0, y: -18 },
  ], 0, { color: 'rocket', material: 'rocket', group });
  addPin(world, body, nose, 0, -43, 0, 16);
  const finL = addPoly(world, x - 20, y + 36, [
    { x: 0, y: -14 },
    { x: -16, y: 14 },
    { x: 0, y: 14 },
  ], 0, { color: 'rocket', material: 'rocket', group });
  const finR = addPoly(world, x + 20, y + 36, [
    { x: 0, y: -14 },
    { x: 16, y: 14 },
    { x: 0, y: 14 },
  ], 0, { color: 'rocket', material: 'rocket', group });
  addPin(world, body, finL, -20, 36, 0, 0);
  addPin(world, body, finR, 20, 36, 0, 0);
  world.rocket = body;
  return body;
}

/** A launch ramp: two angled planks leaning on a crate. */
export function buildRamp(world, x, y) {
  addBox(world, x - 40, y + 30, 60, 60, 0, { color: 'crate', material: 'crate', static: true });
  return addPlankBetween(world, x - 110, y + 55, x + 60, y - 30, 14, 'beam');
}

/** A hanging wrecking ball on a rope from a wooden frame. */
export function buildWreckingBall(world, x, y) {
  const postL = addBox(world, x - 130, y - 120, 16, 240, 0, { static: true, color: 'beam', material: 'beam' });
  const postR = addBox(world, x + 130, y - 120, 16, 240, 0, { static: true, color: 'beam', material: 'beam' });
  const top = addBox(world, x, y - 235, 280, 16, 0, { static: true, color: 'beam', material: 'beam' });
  void postL;
  void postR;
  void top;
  const ball = addCircle(world, x, y - 60, 34, { color: 'stone', material: 'stone', density: 2.2, rest: 0.1 });
  addRope(world, top, ball, 0, 0, 0, 0, 170, { maxForce: 2000 });
  return ball;
}

/** Scatter a few balls and boxes for a lively sandbox start. */
export function scatterProps(world, random) {
  const spots = [
    [180, 500, 'ball'], [240, 540, 'ball'], [1080, 520, 'ball'],
    [1010, 560, 'box'], [300, 560, 'box'],
  ];
  for (const [x, y, kind] of spots) {
    if (kind === 'ball') {
      addCircle(world, x + range(random, -20, 20), y, 20 + random() * 12, { color: 'ball', material: 'ball' });
    } else {
      addBox(world, x, y, 52, 52, range(random, -0.2, 0.2), { color: 'crate', material: 'crate' });
    }
  }
}

/** A rope bridge sagging between two posts — pretty and wobbly. */
export function buildRopeBridge(world, x1, x2, y) {
  const posts = [];
  for (const x of [x1, x2]) {
    posts.push(addBox(world, x, y - 60, 18, 120, 0, { static: true, color: 'beam', material: 'beam' }));
  }
  const segs = 7;
  const planks = [];
  for (let i = 0; i < segs; i += 1) {
    const x = x1 + ((x2 - x1) * (i + 0.5)) / segs;
    planks.push(addBox(world, x, y + 6, (x2 - x1) / segs - 4, 10, 0, { color: 'plank', material: 'plank' }));
  }
  for (let i = 0; i < segs; i += 1) {
    const left = i === 0 ? posts[0] : planks[i - 1];
    const right = planks[i];
    const lx = i === 0 ? 0 : ((x2 - x1) / segs - 4) / 2;
    addRope(world, left, right, lx, -50, -((x2 - x1) / segs - 4) / 2, 0, 26, { maxForce: 1200 });
  }
  addRope(world, planks[segs - 1], posts[1], ((x2 - x1) / segs - 4) / 2, 0, 0, -50, 26, { maxForce: 1200 });
  return planks;
}

/** Remove every non-static body, joint and particle (the ground stays). */
export function clearDynamic(world) {
  world.bodies = world.bodies.filter((b) => b.static);
  world.joints = [];
  world.particles = [];
  world.cart = null;
  world.rocket = null;
  world.tower = [];
  world.challengeState = 'idle';
  world.challengeMessage = '';
  world.timer = 0;
  world.quake = false;
}

/** Serialise the scene (bodies + joints) so it can be saved and restored. */
export function saveScene(world) {
  const bodies = world.bodies.filter((b) => !b.static).map((b) => ({
    shape: b.shape, x: b.x, y: b.y, angle: b.angle, r: b.r, w: b.w, h: b.h,
    verts: b.verts, color: b.color, material: b.material, motor: b.motor,
    thrust: b.thrust, bomb: b.bomb, fuse: b.fuse, rest: b.rest, fric: b.fric,
  }));
  const joints = world.joints.map((j) => ({
    type: j.type,
    a: world.bodies.indexOf(j.a),
    b: j.b ? world.bodies.indexOf(j.b) : -1,
    ax: j.ax, ay: j.ay, bx: j.bx, by: j.by, rest: j.rest, maxForce: j.maxForce,
  }));
  return JSON.stringify({ bodies, joints });
}

export function loadScene(world, json) {
  try {
    const data = JSON.parse(json);
    clearDynamic(world);
    // Saved joint indices count the statics first, in their original order;
    // clearDynamic keeps the statics, so the same indices still hold.
    const all = world.bodies.slice();
    for (const saved of data.bodies) {
      let body;
      if (saved.shape === 'circle') {
        body = addCircle(world, saved.x, saved.y, saved.r, saved);
      } else if (saved.verts && saved.w === 0) {
        body = addPoly(world, saved.x, saved.y, saved.verts, saved.angle, saved);
      } else {
        body = addBox(world, saved.x, saved.y, saved.w, saved.h, saved.angle, saved);
      }
      all.push(body);
    }
    for (const saved of data.joints) {
      const a = all[saved.a];
      const b = saved.b === -1 ? null : all[saved.b];
      if (!a) continue;
      if (saved.type === 'rope') addRope(world, a, b, saved.ax, saved.ay, saved.bx, saved.by, saved.rest, { maxForce: saved.maxForce });
      else addPin(world, a, b, saved.ax, saved.ay, saved.bx, saved.by, { maxForce: saved.maxForce });
    }
    return true;
  } catch {
    return false;
  }
}

export { spawnParticles };
