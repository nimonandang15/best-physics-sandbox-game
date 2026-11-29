// The world: ground, scenery builders and the sandbox's shared state.
// Levels and shot scenes are assembled from these helpers.
import { GROUND_Y, VIEW } from './config.js';
import { addBox, addCircle, addPin, addPoly, addRope, createWorld, makeGroup } from './physics.js';
import { makeRandom, range } from './random.js';

// A fresh world with its ground, walls and a few clouds.
export const newWorld = (seed = 1) => {
  const world = createWorld();
  Object.assign(world, {
    seed,
    random: makeRandom(seed),
    mode: 'sandbox',
    challenge: null,
    challengeState: 'idle',
    challengeMessage: '',
    score: 0,
    bombsLeft: 0,
    cart: null,
    rocket: null,
    tower: [],
    timer: 0,
    clouds: [],
  });
  let i = 0;
  while (i < 5) {
    world.clouds.push({
      x: world.random() * VIEW.width,
      y: 40 + world.random() * 130,
      s: 0.6 + world.random() * 0.9,
      speed: 6 + world.random() * 8,
    });
    i++;
  }
  // Ground slab and invisible side walls (static, so everything rests on them).
  const slab = (x, y, w, h) => addBox(world, x, y, w, h, 0, { material: 'stone', color: 'stone', static: true });
  slab(VIEW.width / 2, GROUND_Y + 60, VIEW.width + 400, 120);
  slab(-30, VIEW.height / 2, 60, VIEW.height * 2);
  slab(VIEW.width + 30, VIEW.height / 2, 60, VIEW.height * 2);
  return world;
};

// A cliff: a static block whose top is the ground level on one side of a gap.
export const addCliff = (world, x, width) => addBox(world, x, GROUND_Y + 60, width, 120, 0, { material: 'stone', color: 'stone', static: true });

// A wooden plank between two points (beam tool's favourite).
export const addPlankBetween = (world, x1, y1, x2, y2, thick = 12, material = 'plank') => {
  const len = Math.hypot(x2 - x1, y2 - y1);
  const angle = Math.atan2(y2 - y1, x2 - x1);
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  return addBox(world, mx, my, Math.max(len, 20), thick, angle, { color: material, material });
};

// A stack of crates: a tower that loves to fall over.
export const buildTower = (world, cx, baseY, rows, cols = 1, size = 54) => {
  const tower = [];
  let r = 0;
  while (r < rows) {
    const y = baseY - size / 2 - r * (size + 1);
    let c = 0;
    while (c < cols) {
      // Neatly stacked, no tilt and no zigzag: a tower that starts leaning
      // topples on its own before the player ever touches it — a tilted
      // crate rests on a corner, the solver's torque walks it over, and the
      // bomb challenge then wins itself. Bombs and the quake still knock it down.
      const x = cx + (c - (cols - 1) / 2) * (size + 2);
      const box = addBox(world, x, y, size, size, 0, {
        color: 'crate',
        material: 'crate',
        rest: 0.05,
        fric: 0.8,
      });
      tower.push(box);
      c++;
    }
    r++;
  }
  world.tower = tower;
  return tower;
};

// A little cart: a box body with two motorised wheels pinned underneath.
export const buildCart = (world, x, y, opts = {}) => {
  // One collision group for the whole cart: the wheels overlap the body
  // where the pins hold them, so they must never collide with it.
  const group = makeGroup();
  const body = addBox(world, x, y, 92, 34, 0, { color: 'cart', material: 'cart', fric: 0.5, group });
  const wheelR = 17;
  const wheels = [-30, 30].map((dx) => addCircle(world, x + dx, y + 26, wheelR, { color: 'wheel', material: 'wheel', fric: 1.2, motor: opts.motor ?? 0, group }));
  const [w1, w2] = wheels;
  addPin(world, body, w1, -30, 9, 0, 0);
  addPin(world, body, w2, 30, 9, 0, 0);
  const cart = { w2, w1, body };
  world.cart = cart;
  return cart;
};

// One triangle from three corner points, for the rocket's nose and fins.
const tri = (ax, ay, bx, by, cx, cy) => [{ x: ax, y: ay }, { x: bx, y: by }, { x: cx, y: cy }];

// A rocket: nose cone, body and fins, with thrust for lift-off.
export const buildRocket = (world, x, y) => {
  // One collision group: nose and fins overlap the body where the pins hold
  // them, so they must never collide with it (or each other).
  const group = makeGroup();
  const body = addBox(world, x, y, 34, 86, 0, { color: 'rocket', material: 'rocket', fric: 0.4, group });
  const nose = addPoly(world, x, y - 58, tri(-17, 16, 17, 16, 0, -18), 0, { color: 'rocket', material: 'rocket', group });
  addPin(world, body, nose, 0, -43, 0, 16);
  const finL = addPoly(world, x - 20, y + 36, tri(0, -14, -16, 14, 0, 14), 0, { color: 'rocket', material: 'rocket', group });
  const finR = addPoly(world, x + 20, y + 36, tri(0, -14, 16, 14, 0, 14), 0, { color: 'rocket', material: 'rocket', group });
  addPin(world, body, finL, -20, 36, 0, 0);
  addPin(world, body, finR, 20, 36, 0, 0);
  world.rocket = body;
  return body;
};

// A launch ramp: two angled planks leaning on a crate.
export const buildRamp = (world, x, y) => {
  addBox(world, x - 40, y + 30, 60, 60, 0, { material: 'crate', color: 'crate', static: true });
  return addPlankBetween(world, x - 110, y + 55, x + 60, y - 30, 14, 'beam');
};

// A hanging wrecking ball on a rope from a wooden frame.
export const buildWreckingBall = (world, x, y) => {
  // The frame posts are freestanding bodies; only the top beam is referenced,
  // as the rope's anchor.
  const postL = addBox(world, x - 130, y - 120, 16, 240, 0, { material: 'beam', color: 'beam', static: true });
  const postR = addBox(world, x + 130, y - 120, 16, 240, 0, { material: 'beam', color: 'beam', static: true });
  const top = addBox(world, x, y - 235, 280, 16, 0, { material: 'beam', color: 'beam', static: true });
  void postL;
  void postR;
  const ball = addCircle(world, x, y - 60, 34, { color: 'stone', material: 'stone', density: 2.2, rest: 0.1 });
  addRope(world, top, ball, 0, 0, 0, 0, 170, { maxForce: 2000 });
  return ball;
};

// Scatter a few balls and boxes for a lively sandbox start.
export const scatterProps = (world, random) => {
  const spots = [
    [180, 500, 'ball'], [240, 540, 'ball'], [1080, 520, 'ball'],
    [1010, 560, 'box'], [300, 560, 'box'],
  ];
  const dropBall = (x, y) => addCircle(world, x + range(random, -20, 20), y, 20 + random() * 12, { material: 'ball', color: 'ball' });
  const dropBox = (x, y) => addBox(world, x, y, 52, 52, range(random, -0.2, 0.2), { material: 'crate', color: 'crate' });
  spots.forEach(([x, y, kind]) => (kind === 'ball' ? dropBall(x, y) : dropBox(x, y)));
};

// A rope bridge sagging between two posts — pretty and wobbly.
export const buildRopeBridge = (world, x1, x2, y) => {
  const posts = [x1, x2].map((x) => addBox(world, x, y - 60, 18, 120, 0, { material: 'beam', color: 'beam', static: true }));
  const segs = 7;
  const segW = (x2 - x1) / segs - 4;
  const planks = [];
  let i = 0;
  while (i < segs) {
    const x = x1 + ((x2 - x1) * (i + 0.5)) / segs;
    planks.push(addBox(world, x, y + 6, segW, 10, 0, { material: 'plank', color: 'plank' }));
    i++;
  }
  let j = 0;
  while (j < segs) {
    const left = j === 0 ? posts[0] : planks[j - 1];
    const right = planks[j];
    const lx = j === 0 ? 0 : segW / 2;
    addRope(world, left, right, lx, -50, -segW / 2, 0, 26, { maxForce: 1200 });
    j++;
  }
  addRope(world, planks[segs - 1], posts[1], segW / 2, 0, 0, -50, 26, { maxForce: 1200 });
  return planks;
};

// Remove every non-static body, joint and particle (the ground stays).
export const clearDynamic = (world) => {
  const kept = world.bodies.filter((b) => b.static);
  world.bodies = kept;
  Object.assign(world, {
    joints: [],
    particles: [],
    cart: null,
    rocket: null,
    tower: [],
    challengeState: 'idle',
    challengeMessage: '',
    timer: 0,
    quake: false,
  });
};

// One saved body: the same fields, in the same order, as a plain object.
const serialiseBody = (b) => {
  const saved = {};
  saved.shape = b.shape;
  saved.x = b.x;
  saved.y = b.y;
  saved.angle = b.angle;
  saved.r = b.r;
  saved.w = b.w;
  saved.h = b.h;
  saved.verts = b.verts;
  saved.color = b.color;
  saved.material = b.material;
  saved.motor = b.motor;
  saved.thrust = b.thrust;
  saved.bomb = b.bomb;
  saved.fuse = b.fuse;
  saved.rest = b.rest;
  saved.fric = b.fric;
  return saved;
};

// One saved joint: its type, the bodies' indices, anchors and limits.
const serialiseJoint = (world, j) => {
  const saved = {};
  saved.type = j.type;
  saved.a = world.bodies.indexOf(j.a);
  saved.b = j.b ? world.bodies.indexOf(j.b) : -1;
  saved.ax = j.ax;
  saved.ay = j.ay;
  saved.bx = j.bx;
  saved.by = j.by;
  saved.rest = j.rest;
  saved.maxForce = j.maxForce;
  return saved;
};

// Serialise the scene (bodies + joints) so it can be saved and restored.
export const saveScene = (world) => {
  const bodies = world.bodies.filter((b) => !b.static).map((b) => serialiseBody(b));
  const joints = world.joints.map((j) => serialiseJoint(world, j));
  const payload = { bodies, joints };
  return JSON.stringify(payload);
};

// Restore a scene saved by saveScene; false when the data is not a scene.
export const loadScene = (world, json) => {
  try {
    const data = JSON.parse(json);
    clearDynamic(world);
    // Saved joint indices count the statics first, in their original order;
    // clearDynamic keeps the statics, so the same indices still hold.
    const all = [...world.bodies];
    const builders = {
      circle: (saved) => addCircle(world, saved.x, saved.y, saved.r, saved),
      poly: (saved) => addPoly(world, saved.x, saved.y, saved.verts, saved.angle, saved),
      box: (saved) => addBox(world, saved.x, saved.y, saved.w, saved.h, saved.angle, saved),
    };
    for (const saved of data.bodies) {
      const kind = saved.shape === 'circle' ? 'circle' : saved.verts && saved.w === 0 ? 'poly' : 'box';
      const body = builders[kind](saved);
      all.push(body);
    }
    for (const saved of data.joints) {
      const a = all[saved.a];
      const b = saved.b === -1 ? null : all[saved.b];
      if (a === undefined) continue;
      const opts = { maxForce: saved.maxForce };
      if (saved.type === 'rope') {
        addRope(world, a, b, saved.ax, saved.ay, saved.bx, saved.by, saved.rest, opts);
      } else {
        addPin(world, a, b, saved.ax, saved.ay, saved.bx, saved.by, opts);
      }
    }
  } catch {
    return false;
  }
  return true;
};

export { spawnParticles } from './physics.js';
