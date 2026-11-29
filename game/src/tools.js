// The build toolbar: every tool the player can pick, and what a press or a
// drag does with it. Beam, plank and rope are drag tools — they stretch from
// press to release; the rest act the moment you tap.
import { GROUND_Y, TOOLBAR_HEIGHT } from './config.js';
import { addBox, addCircle, addPin, addRope, bodyAt, makeGroup, pointInBody, removeBody, removeJoint } from './physics.js';
import { addPlankBetween } from './world.js';

export const TOOLS = [
  { id: 'beam', name: 'Beam', key: '1', hint: 'drag to lay a steel beam' },
  { id: 'plank', name: 'Plank', key: '2', hint: 'drag to lay a wooden plank' },
  { id: 'box', name: 'Box', key: '3', hint: 'click to drop a crate' },
  { id: 'ball', name: 'Ball', key: '4', hint: 'click to drop a ball' },
  { id: 'wheel', name: 'Wheel', key: '5', hint: 'click to drop a rolling wheel' },
  { id: 'motor', name: 'Motor', key: '6', hint: 'click a body to bolt on a powered wheel' },
  { id: 'rope', name: 'Rope', key: '7', hint: 'drag between two bodies to tie them' },
  { id: 'pin', name: 'Pin', key: '8', hint: 'click a body to nail it to the sky' },
  { id: 'bomb', name: 'Bomb', key: '9', hint: 'click to place a bomb (3s fuse)' },
  { id: 'erase', name: 'Erase', key: '0', hint: 'click a part to remove it' },
];

export function toolById(id) {
  return TOOLS.find((t) => t.id === id) || TOOLS[0];
}

export function toolByKey(key) {
  return TOOLS.find((t) => t.key === key);
}

/** A fresh drag/placement state for the active tool. */
export function newToolState() {
  return {
    tool: 'beam',
    dragging: false,
    startX: 0,
    startY: 0,
    curX: 0,
    curY: 0,
    angle: 0,
  };
}

function keepInField(x, y) {
  return {
    x: Math.max(20, Math.min(1260, x)),
    y: Math.max(TOOLBAR_HEIGHT + 20, Math.min(GROUND_Y + 40, y)),
  };
}

/** A world point expressed in a body's own frame (for pin/rope anchors). */
function localAnchorOf(body, px, py) {
  const c = Math.cos(-body.angle);
  const s = Math.sin(-body.angle);
  return {
    lx: (px - body.x) * c - (py - body.y) * s,
    ly: (px - body.x) * s + (py - body.y) * c,
  };
}

/** Press: begin a drag, or place a click tool at once. Returns a sound hint. */
export function toolPress(world, state, x, y, sound) {
  const p = keepInField(x, y);
  state.startX = p.x;
  state.startY = p.y;
  state.curX = p.x;
  state.curY = p.y;
  state.dragging = true;
  const active = state.tool;

  if (active === 'box') {
    addBox(world, p.x, p.y, 54, 54, state.angle, { color: 'crate', material: 'crate' });
    return 'place';
  }
  if (active === 'ball') {
    addCircle(world, p.x, p.y, 22, { color: 'ball', material: 'ball' });
    return 'place';
  }
  if (active === 'wheel') {
    addCircle(world, p.x, p.y, 24, { color: 'wheel', material: 'wheel', fric: 1.1 });
    return 'place';
  }
  if (active === 'bomb') {
    if (world.mode === 'bomb' && world.bombsLeft <= 0) return 'deny';
    const bomb = addCircle(world, p.x, p.y, 18, { color: 'bomb', material: 'bomb', bomb: 1, fuse: 3 });
    bomb.fuse = 3;
    if (world.mode === 'bomb') world.bombsLeft -= 1;
    return 'place';
  }
  if (active === 'pin') {
    const target = bodyAt(world, p.x, p.y);
    if (!target) return 'deny';
    // Nail the body to the world at the clicked point (local anchor).
    const anchor = localAnchorOf(target, p.x, p.y);
    addPin(world, target, null, anchor.lx, anchor.ly, p.x, p.y);
    return 'pin';
  }
  if (active === 'motor') {
    const target = bodyAt(world, p.x, p.y);
    if (!target) return 'deny';
    // The new wheel spawns overlapping the body it bolts onto, so the two
    // must share one collision group or the contacts fight the pin. A body
    // in the default group gets a fresh group of its own for the pair.
    if (!target.group) target.group = makeGroup();
    const wheel = addCircle(world, p.x, p.y + 4, 20, { color: 'wheel', material: 'wheel', fric: 1.3, motor: 7, group: target.group });
    const anchor = localAnchorOf(target, p.x, p.y);
    addPin(world, target, wheel, anchor.lx, anchor.ly, 0, 0);
    return 'motor';
  }
  if (active === 'erase') {
    const target = bodyAt(world, p.x, p.y);
    if (target) {
      removeBody(world, target);
      return 'erase';
    }
    // Otherwise cut the nearest rope or pin near the click.
    let nearest = null;
    let nearestD = 30;
    for (const j of world.joints) {
      const d = Math.hypot(p.x - j.a.x, p.y - j.a.y);
      if (d < nearestD) {
        nearestD = d;
        nearest = j;
      }
    }
    if (nearest) {
      removeJoint(world, nearest);
      return 'erase';
    }
    return 'deny';
  }
  return null;
}

/** Move the drag ghost. */
export function toolMove(state, x, y) {
  const p = keepInField(x, y);
  state.curX = p.x;
  state.curY = p.y;
}

/** Release: finish a drag tool (beam, plank, rope). Returns a sound hint. */
export function toolRelease(world, state, sound) {
  if (!state.dragging) return null;
  state.dragging = false;
  const active = state.tool;
  const { startX, startY, curX, curY } = state;
  const len = Math.hypot(curX - startX, curY - startY);

  if (active === 'beam' || active === 'plank') {
    const thick = active === 'beam' ? 14 : 11;
    if (len < 24) {
      // A tap makes a short piece at the angle last chosen.
      const a = state.angle;
      const hx = Math.cos(a) * 45;
      const hy = Math.sin(a) * 45;
      addPlankBetween(world, startX - hx, startY - hy, startX + hx, startY + hy, thick, active);
    } else {
      addPlankBetween(world, startX, startY, curX, curY, thick, active);
    }
    return 'place';
  }
  if (active === 'rope') {
    const aBody = bodyAt(world, startX, startY);
    const bBody = bodyAt(world, curX, curY);
    if (!aBody && !bBody) return 'deny';
    const anchorOf = (body, px, py) => {
      if (!body) return { body: null, lx: px, ly: py };
      const anchor = localAnchorOf(body, px, py);
      return { body, lx: anchor.lx, ly: anchor.ly };
    };
    const start = anchorOf(aBody, startX, startY);
    const end = anchorOf(bBody, curX, curY);
    // A rope needs at least one real body; the other end may hang from the sky.
    const rest = Math.max(len, 30);
    if (start.body && end.body) {
      addRope(world, start.body, end.body, start.lx, start.ly, end.lx, end.ly, rest, { maxForce: 1000 });
    } else if (start.body) {
      addRope(world, start.body, null, start.lx, start.ly, curX, curY, rest, { maxForce: 1000 });
    } else {
      addRope(world, end.body, null, end.lx, end.ly, startX, startY, rest, { maxForce: 1000 });
    }
    return 'rope';
  }
  return null;
}

/** Rotate the tap-placed piece (R key or wheel). */
export function toolRotate(state, delta) {
  state.angle += delta;
}
