// The build toolbar: every tool the player can pick, and what a click or drag does.
// Drag tools (beam, plank, rope) draw from press to release; click tools spawn on tap.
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

function clampToField(x, y) {
  return {
    x: Math.max(20, Math.min(1260, x)),
    y: Math.max(TOOLBAR_HEIGHT + 20, Math.min(GROUND_Y + 40, y)),
  };
}

/** Press: begin a drag, or place a click tool at once. Returns a sound hint. */
export function toolPress(world, state, x, y, sound) {
  const p = clampToField(x, y);
  state.startX = p.x;
  state.startY = p.y;
  state.curX = p.x;
  state.curY = p.y;
  state.dragging = true;
  const tool = state.tool;

  if (tool === 'box') {
    addBox(world, p.x, p.y, 54, 54, state.angle, { color: 'crate', material: 'crate' });
    return 'place';
  }
  if (tool === 'ball') {
    addCircle(world, p.x, p.y, 22, { color: 'ball', material: 'ball' });
    return 'place';
  }
  if (tool === 'wheel') {
    addCircle(world, p.x, p.y, 24, { color: 'wheel', material: 'wheel', fric: 1.1 });
    return 'place';
  }
  if (tool === 'bomb') {
    if (world.mode === 'bomb' && world.bombsLeft <= 0) return 'deny';
    const bomb = addCircle(world, p.x, p.y, 18, { color: 'bomb', material: 'bomb', bomb: 1, fuse: 3 });
    bomb.fuse = 3;
    if (world.mode === 'bomb') world.bombsLeft -= 1;
    return 'place';
  }
  if (tool === 'pin') {
    const body = bodyAt(world, p.x, p.y);
    if (!body) return 'deny';
    // Nail the body to the world at the clicked point (local anchor).
    const c = Math.cos(-body.angle);
    const s = Math.sin(-body.angle);
    const lx = (p.x - body.x) * c - (p.y - body.y) * s;
    const ly = (p.x - body.x) * s + (p.y - body.y) * c;
    addPin(world, body, null, lx, ly, p.x, p.y);
    return 'pin';
  }
  if (tool === 'motor') {
    const body = bodyAt(world, p.x, p.y);
    if (!body) return 'deny';
    // The new wheel spawns overlapping the body it bolts onto, so the two
    // must share one collision group or the contacts fight the pin. A body
    // in the default group gets a fresh group of its own for the pair.
    if (!body.group) body.group = makeGroup();
    const wheel = addCircle(world, p.x, p.y + 4, 20, { color: 'wheel', material: 'wheel', fric: 1.3, motor: 7, group: body.group });
    const c = Math.cos(-body.angle);
    const s = Math.sin(-body.angle);
    const lx = (p.x - body.x) * c - (p.y - body.y) * s;
    const ly = (p.x - body.x) * s + (p.y - body.y) * c;
    addPin(world, body, wheel, lx, ly, 0, 0);
    return 'motor';
  }
  if (tool === 'erase') {
    const body = bodyAt(world, p.x, p.y);
    if (body) {
      removeBody(world, body);
      return 'erase';
    }
    // Otherwise cut the nearest rope or pin near the click.
    let best = null;
    let bestD = 30;
    for (const j of world.joints) {
      const pa = { x: j.a.x, y: j.a.y };
      const d = Math.hypot(p.x - pa.x, p.y - pa.y);
      if (d < bestD) {
        bestD = d;
        best = j;
      }
    }
    if (best) {
      removeJoint(world, best);
      return 'erase';
    }
    return 'deny';
  }
  return null;
}

/** Move the drag ghost. */
export function toolMove(state, x, y) {
  const p = clampToField(x, y);
  state.curX = p.x;
  state.curY = p.y;
}

/** Release: finish a drag tool (beam, plank, rope). Returns a sound hint. */
export function toolRelease(world, state, sound) {
  if (!state.dragging) return null;
  state.dragging = false;
  const tool = state.tool;
  const { startX, startY, curX, curY } = state;
  const len = Math.hypot(curX - startX, curY - startY);

  if (tool === 'beam' || tool === 'plank') {
    if (len < 24) {
      // A tap makes a short piece at the angle last chosen.
      const a = state.angle;
      const hx = Math.cos(a) * 45;
      const hy = Math.sin(a) * 45;
      addPlankBetween(world, startX - hx, startY - hy, startX + hx, startY + hy, tool === 'beam' ? 14 : 11, tool === 'beam' ? 'beam' : 'plank');
    } else {
      addPlankBetween(world, startX, startY, curX, curY, tool === 'beam' ? 14 : 11, tool === 'beam' ? 'beam' : 'plank');
    }
    return 'place';
  }
  if (tool === 'rope') {
    const a = bodyAt(world, startX, startY);
    const b = bodyAt(world, curX, curY);
    if (!a && !b) return 'deny';
    const anchor = (body, px, py) => {
      if (!body) return { body: null, lx: px, ly: py };
      const c = Math.cos(-body.angle);
      const s = Math.sin(-body.angle);
      return {
        body,
        lx: (px - body.x) * c - (py - body.y) * s,
        ly: (px - body.x) * s + (py - body.y) * c,
      };
    };
    const aa = anchor(a, startX, startY);
    const bb = anchor(b, curX, curY);
    // A rope needs at least one real body; the other end may hang from the sky.
    const first = aa.body || bb.body;
    const second = aa.body ? bb : aa;
    const rest = Math.max(len, 30);
    if (aa.body && bb.body) {
      addRope(world, aa.body, bb.body, aa.lx, aa.ly, bb.lx, bb.ly, rest, { maxForce: 1000 });
    } else if (aa.body) {
      addRope(world, aa.body, null, aa.lx, aa.ly, curX, curY, rest, { maxForce: 1000 });
    } else {
      addRope(world, bb.body, null, bb.lx, bb.ly, startX, startY, rest, { maxForce: 1000 });
    }
    void first;
    void second;
    return 'rope';
  }
  return null;
}

/** Rotate the tap-placed piece (R key or wheel). */
export function toolRotate(state, delta) {
  state.angle += delta;
}
