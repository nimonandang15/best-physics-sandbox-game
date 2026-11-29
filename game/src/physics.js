// TUMBLEWORKS physics: a small custom rigid-body engine written for this game.
// Circles, convex polygons (boxes are polygons), impulse collisions with friction
// and restitution, distance joints (ropes that only pull, breakable), pin joints
// (revolute anchors, used for wheels and motors), bombs and thrust. Fixed steps,
// substeps and a few solver iterations keep tall stacks stable when it gets chaotic.
import { GRAVITY, MAX_SPEED, GROUND_Y, VIEW } from './config.js';

let nextBodyId = 1;
let nextJointId = 1;
let nextGroupId = 1;

/** A collision group: bodies sharing one never collide with each other (a
 * cart's wheels must not fight the pins that hold them under its body). */
export function makeGroup() {
  return nextGroupId++;
}

/** Make a fresh world: bodies, joints, particles and the clock. */
export function createWorld() {
  return {
    bodies: [],
    joints: [],
    particles: [],
    time: 0,
    shake: 0,
    shakeTime: 0,
    quake: false,
    gravity: GRAVITY,
    events: [],
    random: Math.random,
  };
}

// ---- sleeping: settled bodies freeze so tall stacks stop jittering apart ----
// A body falls asleep after half a second nearly still. While asleep it is
// skipped by gravity and integration and counts as static in the solver, so
// a stack that has settled stays exactly where it is. Anything that should
// move it wakes it first: a hard hit, an explosion, the quake, or a joint
// pulling on it. Motors, rockets and live bombs never sleep.
const SLEEP_SPEED = 20;
const SLEEP_SPIN = 0.1;
const SLEEP_DELAY = 0.5;
const WAKE_SPEED = 60;

/** Wake a sleeping body so the solver treats it as live again. */
function wakeBody(body) {
  body.sleeping = false;
  body.sleepTimer = 0;
}

/** True when a body may fall asleep: no motor, thrust or ticking bomb. */
function canSleep(body) {
  return body.motor === 0 && body.thrust === 0 && body.bomb === 0;
}

function massProps(shape, opts) {
  const density = opts.density ?? 1;
  if (shape === 'circle') {
    const m = Math.PI * opts.r * opts.r * density * 0.00012;
    return { mass: m, inertia: 0.5 * m * opts.r * opts.r };
  }
  const w = opts.w;
  const h = opts.h;
  const m = w * h * density * 0.00012;
  return { mass: m, inertia: (m * (w * w + h * h)) / 12 };
}

/** Add a circle body. */
export function addCircle(world, x, y, r, opts = {}) {
  const { mass, inertia } = massProps('circle', { r, density: opts.density });
  const body = {
    id: nextBodyId++,
    shape: 'circle',
    x, y, vx: 0, vy: 0, angle: 0, av: 0,
    r,
    mass, invMass: opts.static ? 0 : 1 / mass,
    inertia, invI: opts.static ? 0 : 1 / inertia,
    rest: opts.rest ?? 0.25,
    fric: opts.fric ?? 0.6,
    static: !!opts.static,
    color: opts.color || 'ball',
    material: opts.material || 'ball',
    motor: opts.motor ?? 0,
    thrust: opts.thrust ?? 0,
    bomb: opts.bomb ?? 0,
    fuse: opts.fuse ?? 0,
    label: opts.label || '',
    alive: true,
    sleeping: false,
    sleepTimer: 0,
    group: opts.group ?? 0,
    ghost: false,
  };
  world.bodies.push(body);
  return body;
}

/** Add a box body (a convex polygon with four corners). */
export function addBox(world, x, y, w, h, angle = 0, opts = {}) {
  const { mass, inertia } = massProps('poly', { w, h, density: opts.density });
  const body = {
    id: nextBodyId++,
    shape: 'poly',
    x, y, vx: 0, vy: 0, angle, av: 0,
    w, h,
    verts: [
      { x: -w / 2, y: -h / 2 },
      { x: w / 2, y: -h / 2 },
      { x: w / 2, y: h / 2 },
      { x: -w / 2, y: h / 2 },
    ],
    mass, invMass: opts.static ? 0 : 1 / mass,
    inertia, invI: opts.static ? 0 : 1 / inertia,
    rest: opts.rest ?? 0.15,
    fric: opts.fric ?? 0.7,
    static: !!opts.static,
    color: opts.color || 'wood',
    material: opts.material || 'wood',
    motor: opts.motor ?? 0,
    thrust: opts.thrust ?? 0,
    bomb: opts.bomb ?? 0,
    fuse: opts.fuse ?? 0,
    label: opts.label || '',
    alive: true,
    sleeping: false,
    sleepTimer: 0,
    group: opts.group ?? 0,
    ghost: false,
  };
  world.bodies.push(body);
  return body;
}

/** Add a convex polygon body from local-space vertices. */
export function addPoly(world, x, y, verts, angle = 0, opts = {}) {
  let area = 0;
  for (let i = 0; i < verts.length; i += 1) {
    const a = verts[i];
    const b = verts[(i + 1) % verts.length];
    area += a.x * b.y - b.x * a.y;
  }
  area = Math.abs(area) / 2;
  const mass = Math.max(area * (opts.density ?? 1) * 0.00012, 0.05);
  const body = {
    id: nextBodyId++,
    shape: 'poly',
    x, y, vx: 0, vy: 0, angle, av: 0,
    w: 0, h: 0,
    verts: verts.map((v) => ({ x: v.x, y: v.y })),
    mass, invMass: opts.static ? 0 : 1 / mass,
    inertia: opts.static ? 0 : mass * 2600,
    invI: opts.static ? 0 : 1 / (mass * 2600),
    rest: opts.rest ?? 0.15,
    fric: opts.fric ?? 0.7,
    static: !!opts.static,
    color: opts.color || 'wood',
    material: opts.material || 'wood',
    motor: opts.motor ?? 0,
    thrust: opts.thrust ?? 0,
    bomb: opts.bomb ?? 0,
    fuse: opts.fuse ?? 0,
    label: opts.label || '',
    alive: true,
    sleeping: false,
    sleepTimer: 0,
    group: opts.group ?? 0,
    ghost: false,
  };
  world.bodies.push(body);
  return body;
}

/** World-space vertices of a polygon body. */
export function bodyVerts(body) {
  const c = Math.cos(body.angle);
  const s = Math.sin(body.angle);
  return body.verts.map((v) => ({
    x: body.x + v.x * c - v.y * s,
    y: body.y + v.x * s + v.y * c,
  }));
}

/** Rotate a local offset by a body's angle. */
export function localPoint(body, lx, ly) {
  const c = Math.cos(body.angle);
  const s = Math.sin(body.angle);
  return { x: body.x + lx * c - ly * s, y: body.y + lx * s + ly * c };
}

/** A pin joint: two anchor points that must stay together (a revolute hinge). */
export function addPin(world, a, b, ax, ay, bx, by, opts = {}) {
  const joint = {
    id: nextJointId++,
    type: 'pin',
    a, b,
    ax, ay, bx, by,
    maxForce: opts.maxForce ?? Infinity,
    strain: 0,
    broken: false,
  };
  world.joints.push(joint);
  return joint;
}

/** A rope joint: pulls only when stretched, snaps past its breaking force. */
export function addRope(world, a, b, ax, ay, bx, by, rest, opts = {}) {
  const joint = {
    id: nextJointId++,
    type: 'rope',
    a, b,
    ax, ay, bx, by,
    rest,
    maxForce: opts.maxForce ?? 900,
    strain: 0,
    broken: false,
  };
  world.joints.push(joint);
  return joint;
}

/** Remove a body and every joint attached to it. */
export function removeBody(world, body) {
  body.alive = false;
  world.joints = world.joints.filter((j) => j.a !== body && j.b !== body);
  world.bodies = world.bodies.filter((b) => b !== body);
}

export function removeJoint(world, joint) {
  joint.broken = true;
  world.joints = world.joints.filter((j) => j !== joint);
}

/** True when the point lies inside the body. */
export function pointInBody(body, px, py) {
  if (body.shape === 'circle') {
    const dx = px - body.x;
    const dy = py - body.y;
    return dx * dx + dy * dy <= body.r * body.r;
  }
  const verts = bodyVerts(body);
  let inside = false;
  for (let i = 0, j = verts.length - 1; i < verts.length; j = i++) {
    const xi = verts[i].x;
    const yi = verts[i].y;
    const xj = verts[j].x;
    const yj = verts[j].y;
    if (((yi > py) !== (yj > py)) && (px < ((xj - xi) * (py - yi)) / (yj - yi) + xi)) inside = !inside;
  }
  return inside;
}

/** The topmost body at a point, or null. */
export function bodyAt(world, px, py) {
  for (let i = world.bodies.length - 1; i >= 0; i -= 1) {
    const body = world.bodies[i];
    if (!body.static && body.alive && pointInBody(body, px, py)) return body;
  }
  return null;
}

/** Spawn a burst of dust/debris particles. */
export function spawnParticles(world, x, y, count, color, speed = 260, size = 4) {
  const random = world.random || Math.random;
  for (let i = 0; i < count; i += 1) {
    const a = random() * Math.PI * 2;
    const v = speed * (0.3 + random() * 0.7);
    world.particles.push({
      x, y,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v - 120,
      life: 0.5 + random() * 0.7,
      maxLife: 1.2,
      size: size * (0.6 + random() * 0.8),
      color,
    });
  }
}

/** Blow a bomb up: radial impulse, particles, sound event, and the bomb is gone. */
export function explode(world, bomb) {
  const radius = 190;
  const random = world.random || Math.random;
  for (const body of world.bodies) {
    if (body === bomb || body.static) continue;
    const dx = body.x - bomb.x;
    const dy = body.y - bomb.y;
    const d = Math.hypot(dx, dy);
    if (d < radius && d > 1) {
      const fall = 1 - d / radius;
      const impulse = 320 * fall;
      wakeBody(body);
      body.vx += (dx / d) * impulse * body.invMass;
      body.vy += (dy / d) * impulse * body.invMass - 220 * fall;
      body.av += (random() - 0.5) * 6 * fall;
    }
  }
  spawnParticles(world, bomb.x, bomb.y, 42, '#ff9a3c', 520, 6);
  spawnParticles(world, bomb.x, bomb.y, 26, '#5a5148', 300, 7);
  spawnParticles(world, bomb.x, bomb.y, 18, '#ffd23c', 640, 4);
  world.events.push({ type: 'boom', x: bomb.x, y: bomb.y, power: 1 });
  removeBody(world, bomb);
}

// ---- collision detection ----

function circleCircle(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  const min = a.r + b.r;
  if (dist >= min || dist === 0) return null;
  return { a, b, nx: dx / dist, ny: dy / dist, pen: min - dist, px: a.x + (dx / dist) * a.r, py: a.y + (dy / dist) * a.r };
}

function closestOnSegment(px, py, ax, ay, bx, by) {
  const abx = bx - ax;
  const aby = by - ay;
  const len2 = abx * abx + aby * aby;
  let t = len2 === 0 ? 0 : ((px - ax) * abx + (py - ay) * aby) / len2;
  t = Math.max(0, Math.min(1, t));
  return { x: ax + abx * t, y: ay + aby * t };
}

function circlePoly(circle, poly) {
  const verts = bodyVerts(poly);
  let closest = null;
  let best = Infinity;
  for (let i = 0; i < verts.length; i += 1) {
    const a = verts[i];
    const b = verts[(i + 1) % verts.length];
    const p = closestOnSegment(circle.x, circle.y, a.x, a.y, b.x, b.y);
    const d2 = (circle.x - p.x) ** 2 + (circle.y - p.y) ** 2;
    if (d2 < best) {
      best = d2;
      closest = p;
    }
  }
  const inside = pointInBody(poly, circle.x, circle.y);
  const dist = Math.sqrt(best);
  if (!inside && dist >= circle.r) return null;
  let nx;
  let ny;
  let pen;
  if (inside) {
    // Push out along the shortest edge normal.
    let minPen = Infinity;
    let bestN = { x: 0, y: -1 };
    for (let i = 0; i < verts.length; i += 1) {
      const a = verts[i];
      const b = verts[(i + 1) % verts.length];
      const ex = b.x - a.x;
      const ey = b.y - a.y;
      const len = Math.hypot(ex, ey) || 1;
      const n = { x: -ey / len, y: ex / len };
      const toCentre = (circle.x - a.x) * n.x + (circle.y - a.y) * n.y;
      const p = toCentre + circle.r;
      if (p < minPen) {
        minPen = p;
        bestN = n;
      }
    }
    nx = bestN.x;
    ny = bestN.y;
    pen = minPen;
    return { a: circle, b: poly, nx, ny, pen, px: circle.x, py: circle.y };
  }
  nx = (circle.x - closest.x) / (dist || 1);
  ny = (circle.y - closest.y) / (dist || 1);
  pen = circle.r - dist;
  return { a: circle, b: poly, nx, ny, pen, px: closest.x, py: closest.y };
}

function projectVerts(verts, ax, ay) {
  let min = Infinity;
  let max = -Infinity;
  for (const v of verts) {
    const d = v.x * ax + v.y * ay;
    if (d < min) min = d;
    if (d > max) max = d;
  }
  return { min, max };
}

function polyPoly(a, b) {
  const va = bodyVerts(a);
  const vb = bodyVerts(b);
  // Signed areas decide the winding, and with it each edge's outward normal.
  const areaOf = (verts) => {
    let s = 0;
    for (let i = 0; i < verts.length; i += 1) {
      const p = verts[i];
      const q = verts[(i + 1) % verts.length];
      s += p.x * q.y - q.x * p.y;
    }
    return s / 2;
  };
  const outNormal = (verts, i, area) => {
    const p = verts[i];
    const q = verts[(i + 1) % verts.length];
    const ex = q.x - p.x;
    const ey = q.y - p.y;
    const len = Math.hypot(ex, ey) || 1;
    // Clockwise winding (area > 0 in screen coords) flips the normal.
    const sign = area > 0 ? -1 : 1;
    return { x: sign * -ey / len, y: sign * ex / len };
  };
  const areaA = areaOf(va);
  const areaB = areaOf(vb);
  // SAT: the smallest overlap axis, from either body's faces.
  let minOverlap = Infinity;
  let bestAxis = null;
  for (let which = 0; which < 2; which += 1) {
    const verts = which === 0 ? va : vb;
    const area = which === 0 ? areaA : areaB;
    for (let i = 0; i < verts.length; i += 1) {
      const n = outNormal(verts, i, area);
      // The SAT axis is unsigned; either direction of the normal works.
      const pa = projectVerts(va, n.x, n.y);
      const pb = projectVerts(vb, n.x, n.y);
      const overlap = Math.min(pa.max, pb.max) - Math.max(pa.min, pb.min);
      if (overlap <= 0) return [];
      if (overlap < minOverlap) {
        minOverlap = overlap;
        bestAxis = { x: n.x, y: n.y };
      }
    }
  }
  // Face the axis from A toward B.
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  if (dx * bestAxis.x + dy * bestAxis.y < 0) {
    bestAxis.x = -bestAxis.x;
    bestAxis.y = -bestAxis.y;
  }
  const nx = bestAxis.x;
  const ny = bestAxis.y;
  // Reference face: the face of one body that looks at the other, chosen by
  // least penetration (the face the other body has sunk least into). The face
  // must be the one actually facing the other body, found by max support in
  // that direction — never the body's far face.
  const faceCandidate = (verts, area, toward, otherVerts) => {
    let best = null;
    for (let i = 0; i < verts.length; i += 1) {
      const n = outNormal(verts, i, area);
      if (n.x * toward.x + n.y * toward.y < 0.9) continue;
      const support = Math.max(...verts.map((v) => v.x * toward.x + v.y * toward.y));
      const otherMin = Math.min(...otherVerts.map((v) => v.x * toward.x + v.y * toward.y));
      const pen = support - otherMin;
      if (!best || pen < best.pen) best = { edge: i, normal: n, pen };
    }
    return best;
  };
  const candA = faceCandidate(va, areaA, { x: nx, y: ny }, vb);
  const candB = faceCandidate(vb, areaB, { x: -nx, y: -ny }, va);
  if (candA === null && candB === null) {
    // No face looks along the axis (a sharp corner hit): one contact at the
    // deepest support point of B into A.
    let sup = vb[0];
    let best = -Infinity;
    for (const v of vb) {
      const d = v.x * nx + v.y * ny;
      if (d > best) {
        best = d;
        sup = v;
      }
    }
    return [{ a, b, nx, ny, pen: Math.max(0.2, minOverlap), px: sup.x, py: sup.y }];
  }
  const useA = candA !== null && (candB === null || candA.pen <= candB.pen);
  const refVerts = useA ? va : vb;
  const refArea = useA ? areaA : areaB;
  const refEdge = (useA ? candA : candB).edge;
  // refNormal points from the reference body toward the other body.
  const refNormal = useA ? { x: nx, y: ny } : { x: -nx, y: -ny };
  const r1 = refVerts[refEdge];
  const r2 = refVerts[(refEdge + 1) % refVerts.length];
  // Incident face: the other body's edge most anti-parallel to the reference.
  const incVerts = useA ? vb : va;
  const incArea = useA ? areaB : areaA;
  let incEdge = 0;
  let incDot = Infinity;
  for (let i = 0; i < incVerts.length; i += 1) {
    const n = outNormal(incVerts, i, incArea);
    const d = n.x * refNormal.x + n.y * refNormal.y;
    if (d < incDot) {
      incDot = d;
      incEdge = i;
    }
  }
  const s1 = incVerts[incEdge];
  const s2 = incVerts[(incEdge + 1) % incVerts.length];
  // Clip the incident segment against the reference face's side planes.
  const tx = r2.x - r1.x;
  const ty = r2.y - r1.y;
  const tLen = Math.hypot(tx, ty) || 1;
  const ux = tx / tLen;
  const uy = ty / tLen;
  const clip = (seg, keep) => {
    // keep(p) >= 0 keeps the point; returns the clipped segment.
    const d1 = keep(seg[0]);
    const d2 = keep(seg[1]);
    if (d1 >= 0 && d2 >= 0) return seg;
    if (d1 < 0 && d2 < 0) return [];
    const t = d1 / (d1 - d2);
    const mid = { x: seg[0].x + (seg[1].x - seg[0].x) * t, y: seg[0].y + (seg[1].y - seg[0].y) * t };
    return d1 >= 0 ? [seg[0], mid] : [mid, seg[1]];
  };
  let seg = clip([s1, s2], (p) => (p.x - r1.x) * ux + (p.y - r1.y) * uy + 0.5);
  if (seg.length === 2) seg = clip(seg, (p) => (r2.x - p.x) * ux + (r2.y - p.y) * uy + 0.5);
  // Separation is measured along refNormal from the reference face: a point
  // past the face (inside the reference body) has negative separation, and
  // its penetration is the negated separation.
  const points = [];
  for (const p of seg) {
    const separation = (p.x - r1.x) * refNormal.x + (p.y - r1.y) * refNormal.y;
    if (separation <= 0.5) points.push({ x: p.x, y: p.y, pen: Math.max(0.2, -separation) });
  }
  if (points.length === 0) {
    // Fallback: the incident vertex closest to (or deepest past) the face.
    let sup = incVerts[0];
    let bestSep = Infinity;
    for (const v of incVerts) {
      const sep = (v.x - r1.x) * refNormal.x + (v.y - r1.y) * refNormal.y;
      if (sep < bestSep) {
        bestSep = sep;
        sup = v;
      }
    }
    points.push({ x: sup.x, y: sup.y, pen: Math.max(0.2, -bestSep) });
  }
  return points.slice(0, 4).map((p) => ({
    a, b, nx, ny, pen: p.pen, px: p.x, py: p.y,
  }));
}

/**
 * All contacts between two bodies (0, 1 or several for a face). Every contact
 * normal points from A toward B.
 */
function findContacts(a, b) {
  if (a.shape === 'circle' && b.shape === 'circle') {
    const c = circleCircle(a, b);
    return c ? [c] : [];
  }
  if (a.shape === 'circle' && b.shape === 'poly') {
    // circlePoly's normal points from the polygon toward the circle (B toward
    // A here), so flip it to point from A toward B.
    const c = circlePoly(a, b);
    if (!c) return [];
    return [{ a, b, nx: -c.nx, ny: -c.ny, pen: c.pen, px: c.px, py: c.py }];
  }
  if (a.shape === 'poly' && b.shape === 'circle') {
    // circlePoly's normal already points from the polygon (A) to the circle (B).
    const c = circlePoly(b, a);
    if (!c) return [];
    return [{ a, b, nx: c.nx, ny: c.ny, pen: c.pen, px: c.px, py: c.py }];
  }
  return polyPoly(a, b);
}

// ---- impulse solver ----

function applyImpulse(body, jx, jy, px, py) {
  if (body.invMass === 0) return;
  body.vx += jx * body.invMass;
  body.vy += jy * body.invMass;
  const rx = px - body.x;
  const ry = py - body.y;
  body.av += body.invI * (rx * jy - ry * jx);
}

function velocityAt(body, px, py) {
  const rx = px - body.x;
  const ry = py - body.y;
  return { x: body.vx - body.av * ry, y: body.vy + body.av * rx };
}

function solveContact(c, h, correctPos) {
  const { a, b } = c;
  // A sleeping body wakes when something moving hits it hard or sinks into
  // it; a gentle touch leaves it asleep, so a stack stays put under a body
  // that merely rests on it. While asleep it counts as static here.
  if (a.sleeping && !b.sleeping) {
    const vb = velocityAt(b, c.px, c.py);
    if (Math.hypot(vb.x, vb.y) > WAKE_SPEED || c.pen > 2) wakeBody(a);
  }
  if (b.sleeping && !a.sleeping) {
    const va = velocityAt(a, c.px, c.py);
    if (Math.hypot(va.x, va.y) > WAKE_SPEED || c.pen > 2) wakeBody(b);
  }
  const aIM = a.sleeping ? 0 : a.invMass;
  const aII = a.sleeping ? 0 : a.invI;
  const bIM = b.sleeping ? 0 : b.invMass;
  const bII = b.sleeping ? 0 : b.invI;
  const totalInv = aIM + bIM;
  if (totalInv === 0) return;
  // Deep penetration only: a gentle direct de-penetration for spawn overlaps.
  // Everyday penetration is resolved by the velocity bias below instead, so a
  // resting contact never gets teleported apart and flickers off between
  // substeps while gravity keeps accumulating (the tall-stack collapse).
  if (correctPos && c.pen > 4) {
    const corr = ((c.pen - 4) / totalInv) * 0.3;
    a.x -= c.nx * corr * aIM;
    a.y -= c.ny * corr * aIM;
    b.x += c.nx * corr * bIM;
    b.y += c.ny * corr * bIM;
  }

  // Velocity impulse with a Baumgarte bias: a penetrating contact must
  // separate at `bias` px/s, so a resting stack cancels gravity every substep
  // instead of accumulating fall speed while its relative velocity reads 0
  // (two bodies falling together have vn = 0 and the old solver did nothing).
  const va = velocityAt(a, c.px, c.py);
  const vb = velocityAt(b, c.px, c.py);
  const rvx = vb.x - va.x;
  const rvy = vb.y - va.y;
  const vn = rvx * c.nx + rvy * c.ny;
  const slop = 0.5;
  const bias = Math.min(120, Math.max(0, c.pen - slop) * 0.2 / h);
  const ra = { x: c.px - a.x, y: c.py - a.y };
  const rb = { x: c.px - b.x, y: c.py - b.y };
  const raCn = ra.x * c.ny - ra.y * c.nx;
  const rbCn = rb.x * c.ny - rb.y * c.nx;
  const kn = totalInv + aII * raCn * raCn + bII * rbCn * rbCn;
  // Restitution: a hard hit bounces; a gentle rest does not.
  let target = bias;
  if (vn < -120) target = Math.max(target, -Math.min(a.rest, b.rest) * vn);
  const jn = (target - vn) / kn;
  if (jn > 0) {
    const jx = jn * c.nx;
    const jy = jn * c.ny;
    if (!a.sleeping) applyImpulse(a, -jx, -jy, c.px, c.py);
    if (!b.sleeping) applyImpulse(b, jx, jy, c.px, c.py);

    // Friction, from the relative velocity AFTER the normal impulse: using
    // the pre-impulse velocity here lets one corner's torque invent a huge
    // phantom friction impulse at the other corner and spin the body.
    const va2 = velocityAt(a, c.px, c.py);
    const vb2 = velocityAt(b, c.px, c.py);
    const rvx2 = vb2.x - va2.x;
    const rvy2 = vb2.y - va2.y;
    const tx = -c.ny;
    const ty = c.nx;
    const vt = rvx2 * tx + rvy2 * ty;
    const raCt = ra.x * ty - ra.y * tx;
    const rbCt = rb.x * ty - rb.y * tx;
    const kt = totalInv + aII * raCt * raCt + bII * rbCt * rbCt;
    let jt = -vt / kt;
    const mu = Math.sqrt(a.fric * b.fric);
    jt = Math.max(-mu * jn, Math.min(mu * jn, jt));
    if (!a.sleeping) applyImpulse(a, -jt * tx, -jt * ty, c.px, c.py);
    if (!b.sleeping) applyImpulse(b, jt * tx, jt * ty, c.px, c.py);
  }
}

function solveJoint(joint) {
  const { a, b } = joint;
  if (joint.broken) return;
  const pa = localPoint(a, joint.ax, joint.ay);
  const pb = b ? localPoint(b, joint.bx, joint.by) : { x: joint.bx, y: joint.by };
  const dx = pb.x - pa.x;
  const dy = pb.y - pa.y;
  const dist = Math.hypot(dx, dy);
  if (joint.type === 'rope') {
    joint.strain = Math.max(0, (dist - joint.rest) / Math.max(joint.rest, 1));
    if (dist <= joint.rest) return;
    if (joint.strain * 900 > joint.maxForce) {
      joint.broken = true;
      return;
    }
  } else {
    joint.strain = dist / 40;
    if (dist > 120 && joint.maxForce !== Infinity) {
      joint.broken = true;
      return;
    }
  }
  if (dist < 0.001) return;
  // A joint that is actually pulling wakes a sleeping body; a slack rope or
  // a settled pin leaves it asleep.
  const stretched = joint.type === 'rope' ? dist > joint.rest + 2 : dist > 4;
  if (stretched) {
    if (a.sleeping) wakeBody(a);
    if (b && b.sleeping) wakeBody(b);
  }
  const nx = dx / dist;
  const ny = dy / dist;
  const aIM = a.sleeping ? 0 : a.invMass;
  const bIM = b && !b.sleeping ? b.invMass : 0;
  const totalInv = aIM + bIM;
  if (totalInv === 0) return;
  const error = joint.type === 'rope' ? dist - joint.rest : dist;
  const corr = (error / totalInv) * 0.6;
  a.x += nx * corr * aIM;
  a.y += ny * corr * aIM;
  if (b) {
    b.x -= nx * corr * bIM;
    b.y -= ny * corr * bIM;
  }
  // Damp the relative velocity along the joint so ropes settle instead of springing.
  // The impulse pulls the two anchors toward each other's motion: a gets +n*I
  // and b gets -n*I, with I positive when they separate, so the relative
  // velocity shrinks. (The opposite sign feeds energy in and explodes.)
  const va = velocityAt(a, pa.x, pa.y);
  const vb = b ? velocityAt(b, pb.x, pb.y) : { x: 0, y: 0 };
  const vn = (vb.x - va.x) * nx + (vb.y - va.y) * ny;
  const impulse = vn * 0.12 / totalInv;
  if (!a.sleeping) applyImpulse(a, nx * impulse, ny * impulse, pa.x, pa.y);
  if (b && !b.sleeping) applyImpulse(b, -nx * impulse, -ny * impulse, pb.x, pb.y);
}

/** Advance the world by dt seconds (fixed step, substepped). */
export function stepWorld(world, dt) {
  const substeps = 2;
  const h = dt / substeps;
  for (let s = 0; s < substeps; s += 1) {
    world.time += h;

    // Quake: shake the ground and push everything sideways. The shaking
    // wakes every settled body, so a braced tower still has to survive it.
    if (world.quake && world.shakeTime > 0) {
      world.shakeTime -= h;
      world.shake = Math.sin(world.time * 22) * 9;
      for (const body of world.bodies) {
        if (body.static) continue;
        if (body.sleeping) wakeBody(body);
        body.vx += Math.sin(world.time * 22) * 260 * h;
      }
      if (world.shakeTime <= 0) world.quake = false;
    } else {
      world.shake = 0;
    }

    const random = world.random || Math.random;
    const toExplode = [];
    for (const body of world.bodies) {
      if (body.static || !body.alive) continue;
      // Motors are kinematic: they hold their target spin against friction,
      // so a motorised wheel keeps driving instead of stalling.
      if (body.motor !== 0) {
        body.av = body.motor;
      }
      // Rockets push themselves up.
      if (body.thrust > 0) {
        body.vy -= body.thrust * h;
        if (random() < 0.7) {
          world.particles.push({
            x: body.x + (random() - 0.5) * 14,
            y: body.y + 30,
            vx: (random() - 0.5) * 60,
            vy: 240 + random() * 160,
            life: 0.4 + random() * 0.3,
            maxLife: 0.7,
            size: 5 + random() * 4,
            color: random() < 0.5 ? '#ff9a3c' : '#ffd23c',
          });
        }
      }
      // Bombs tick down, then blow (collected first, so exploding never mutates the loop).
      if (body.bomb > 0) {
        body.fuse -= h;
        if (body.fuse <= 0) toExplode.push(body);
      }
    }
    for (const bomb of toExplode) explode(world, bomb);

    for (const body of world.bodies) {
      if (body.static || !body.alive || body.sleeping) continue;
      body.vy += world.gravity * h;
      body.vx *= 0.999;
      body.vy *= 0.999;
      body.av *= 0.995;
      body.x += body.vx * h;
      body.y += body.vy * h;
      body.angle += body.av * h;
      const speed = Math.hypot(body.vx, body.vy);
      if (speed > MAX_SPEED) {
        body.vx = (body.vx / speed) * MAX_SPEED;
        body.vy = (body.vy / speed) * MAX_SPEED;
      }
      // World walls and floor.
      if (body.y > GROUND_Y + 400) {
        body.y = GROUND_Y + 400;
        body.vy = 0;
      }
      if (body.x < -60) { body.x = -60; body.vx = Math.abs(body.vx) * 0.4; }
      if (body.x > VIEW.width + 60) { body.x = VIEW.width + 60; body.vx = -Math.abs(body.vx) * 0.4; }
    }

    // Joints first, then contacts, a few passes each.
    for (let i = 0; i < 3; i += 1) {
      for (const joint of world.joints) solveJoint(joint);
    }
    world.joints = world.joints.filter((j) => !j.broken);

    const contacts = [];
    const list = world.bodies;
    for (let i = 0; i < list.length; i += 1) {
      for (let k = i + 1; k < list.length; k += 1) {
        const a = list[i];
        const b = list[k];
        if (a.static && b.static) continue;
        // One assembly never collides with itself (cart wheels vs cart body).
        if (a.group !== 0 && a.group === b.group) continue;
        // Cheap broad phase: bounding circles.
        const ra = a.shape === 'circle' ? a.r : Math.hypot(a.w || 60, a.h || 60) / 2 + 20;
        const rb = b.shape === 'circle' ? b.r : Math.hypot(b.w || 60, b.h || 60) / 2 + 20;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        if (dx * dx + dy * dy > (ra + rb) * (ra + rb)) continue;
        const found = findContacts(a, b);
        for (const c of found) contacts.push(c);
      }
    }
    for (let i = 0; i < 20; i += 1) {
      for (const c of contacts) solveContact(c, h, i === 0);
    }
    // Debug hook: when world.debug is set, record this step's contacts.
    if (world.debug) {
      world.debugContacts = contacts.map((c) => ({
        px: Math.round(c.px), py: Math.round(c.py),
        nx: +c.nx.toFixed(2), ny: +c.ny.toFixed(2), pen: +c.pen.toFixed(2),
        a: c.a.id, b: c.b.id,
      }));
    }
    // Impact sounds and dust from the hardest contacts.
    const rnd = world.random || Math.random;
    for (const c of contacts) {
      const va = velocityAt(c.a, c.px, c.py);
      const vb = velocityAt(c.b, c.px, c.py);
      const vn = (vb.x - va.x) * c.nx + (vb.y - va.y) * c.ny;
      if (vn < -320) {
        const strength = Math.min(1, (-vn - 320) / 800);
        world.events.push({ type: 'thud', x: c.px, y: c.py, power: strength });
        if (rnd() < strength * 0.6) {
          spawnParticles(world, c.px, c.py, 3, '#cbb89a', 120, 3);
        }
      }
    }
  }

  // Sleeping: a body that has sat nearly still for half a second freezes in
  // place, so a settled stack stops accumulating solver jitter and toppling
  // on its own. Anything that should move it wakes it (see solveContact,
  // solveJoint, explode and the quake above).
  for (const body of world.bodies) {
    if (body.static || !body.alive || !canSleep(body)) continue;
    const speed = Math.hypot(body.vx, body.vy);
    if (speed < SLEEP_SPEED && Math.abs(body.av) < SLEEP_SPIN) {
      body.sleepTimer += dt;
      if (body.sleepTimer > SLEEP_DELAY) {
        body.sleeping = true;
        body.vx = 0;
        body.vy = 0;
        body.av = 0;
      }
    } else {
      body.sleepTimer = 0;
    }
  }

  // Particles age and fall.
  for (const p of world.particles) {
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 900 * dt;
    p.vx *= 0.98;
  }
  world.particles = world.particles.filter((p) => p.life > 0 && p.y < VIEW.height + 40);
}

