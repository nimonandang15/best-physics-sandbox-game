// The build toolbar: every tool the player can pick, and what a press or a
// drag does with it. Beam, plank and rope are drag tools — they stretch from
// press to release; the rest act the moment you tap.
import { GROUND_Y, TOOLBAR_HEIGHT } from './config.js';
import { addBox, addCircle, addPin, addRope, bodyAt, makeGroup, removeBody, removeJoint } from './physics.js';
import { addPlankBetween } from './world.js';

// One toolbar entry: id, display name, hotkey and the hint shown under it.
const tool = (id, name, key, hint) => ({ hint, key, name, id });

export const TOOLS = [
  tool('beam', 'Beam', '1', 'drag to lay a steel beam'),
  tool('plank', 'Plank', '2', 'drag to lay a wooden plank'),
  tool('box', 'Box', '3', 'click to drop a crate'),
  tool('ball', 'Ball', '4', 'click to drop a ball'),
  tool('wheel', 'Wheel', '5', 'click to drop a rolling wheel'),
  tool('motor', 'Motor', '6', 'click a body to bolt on a powered wheel'),
  tool('rope', 'Rope', '7', 'drag between two bodies to tie them'),
  tool('pin', 'Pin', '8', 'click a body to nail it to the sky'),
  tool('bomb', 'Bomb', '9', 'click to place a bomb (3s fuse)'),
  tool('erase', 'Erase', '0', 'click a part to remove it'),
];

// Look up a tool by id; an unknown id falls back to the first tool.
export const toolById = (id) => TOOLS.find((entry) => entry.id === id) ?? TOOLS[0];

// Look up a tool by its hotkey, or undefined when no tool has that key.
export const toolByKey = (key) => TOOLS.find((entry) => entry.key === key);

// A fresh drag/placement state for the active tool.
export const newToolState = () => ({
  angle: 0,
  curX: 0,
  curY: 0,
  dragging: false,
  startX: 0,
  startY: 0,
  tool: 'beam',
});

// Clamp a point into the playable field (below the toolbar, above the floor).
const keepInField = (x, y) => {
  const cx = Math.max(20, Math.min(1260, x));
  const cy = Math.max(TOOLBAR_HEIGHT + 20, Math.min(GROUND_Y + 40, y));
  return { x: cx, y: cy };
};

// A world point expressed in a body's own frame (for pin/rope anchors).
const localAnchorOf = (body, px, py) => {
  const c = Math.cos(-body.angle);
  const s = Math.sin(-body.angle);
  const dx = px - body.x;
  const dy = py - body.y;
  return { lx: dx * c - dy * s, ly: dx * s + dy * c };
};

// What a press does for each click tool, keyed by tool id. Each handler
// returns its sound hint ('place' | 'pin' | 'motor' | 'erase' | 'deny').
const PRESS = {
  box: (world, state, p) => {
    addBox(world, p.x, p.y, 54, 54, state.angle, { color: 'crate', material: 'crate' });
    return 'place';
  },
  ball: (world, state, p) => {
    addCircle(world, p.x, p.y, 22, { color: 'ball', material: 'ball' });
    return 'place';
  },
  wheel: (world, state, p) => {
    addCircle(world, p.x, p.y, 24, { color: 'wheel', material: 'wheel', fric: 1.1 });
    return 'place';
  },
  bomb: (world, state, p) => {
    if (world.mode === 'bomb' && world.bombsLeft <= 0) return 'deny';
    const bomb = addCircle(world, p.x, p.y, 18, { color: 'bomb', material: 'bomb', bomb: 1, fuse: 3 });
    bomb.fuse = 3;
    if (world.mode === 'bomb') world.bombsLeft -= 1;
    return 'place';
  },
  pin: (world, state, p) => {
    const target = bodyAt(world, p.x, p.y);
    if (target === null) return 'deny';
    // Nail the body to the world at the clicked point (local anchor).
    const anchor = localAnchorOf(target, p.x, p.y);
    addPin(world, target, null, anchor.lx, anchor.ly, p.x, p.y);
    return 'pin';
  },
  motor: (world, state, p) => {
    const target = bodyAt(world, p.x, p.y);
    if (target === null) return 'deny';
    // The new wheel spawns overlapping the body it bolts onto, so the two
    // must share one collision group or the contacts fight the pin. A body
    // in the default group gets a fresh group of its own for the pair.
    if (!target.group) target.group = makeGroup();
    const wheel = addCircle(world, p.x, p.y + 4, 20, { color: 'wheel', material: 'wheel', fric: 1.3, motor: 7, group: target.group });
    const anchor = localAnchorOf(target, p.x, p.y);
    addPin(world, target, wheel, anchor.lx, anchor.ly, 0, 0);
    return 'motor';
  },
  erase: (world, state, p) => {
    const target = bodyAt(world, p.x, p.y);
    if (target !== null) {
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
    if (nearest !== null) {
      removeJoint(world, nearest);
      return 'erase';
    }
    return 'deny';
  },
};

// Press: begin a drag, or place a click tool at once. Returns a sound hint.
export const toolPress = (world, state, x, y, sound) => {
  const p = keepInField(x, y);
  state.startX = p.x;
  state.startY = p.y;
  state.curX = p.x;
  state.curY = p.y;
  state.dragging = true;
  const press = PRESS[state.tool];
  if (press === undefined) return null;
  return press(world, state, p, sound);
};

// Move the drag ghost.
export const toolMove = (state, x, y) => {
  const p = keepInField(x, y);
  state.curX = p.x;
  state.curY = p.y;
};

// Release: finish a drag tool (beam, plank, rope). Returns a sound hint.
export const toolRelease = (world, state, sound) => {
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
    if (aBody === null && bBody === null) return 'deny';
    const anchorOf = (body, px, py) => {
      if (body === null) return { lx: px, ly: py, body: null };
      const anchor = localAnchorOf(body, px, py);
      return { lx: anchor.lx, ly: anchor.ly, body };
    };
    const start = anchorOf(aBody, startX, startY);
    const end = anchorOf(bBody, curX, curY);
    // A rope needs at least one real body; the other end may hang from the sky.
    const rest = Math.max(len, 30);
    if (start.body !== null && end.body !== null) {
      addRope(world, start.body, end.body, start.lx, start.ly, end.lx, end.ly, rest, { maxForce: 1000 });
    } else if (start.body !== null) {
      addRope(world, start.body, null, start.lx, start.ly, curX, curY, rest, { maxForce: 1000 });
    } else {
      addRope(world, end.body, null, end.lx, end.ly, startX, startY, rest, { maxForce: 1000 });
    }
    return 'rope';
  }
  return null;
};

// Rotate the tap-placed piece (R key or wheel).
export const toolRotate = (state, delta) => {
  state.angle += delta;
};
