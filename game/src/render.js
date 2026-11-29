// Drawing: everything the player sees on one canvas — sky, ground, bodies
// with material texture, stress-coloured joints, particles, the build toolbar,
// the HUD and the title screen. The same painter draws the live game and the
// screenshot scenes, so a screenshot is always a real frame of the game.
import { GRASS, GROUND_BOTTOM, GROUND_TOP, GROUND_Y, MATERIALS, SKY_BOTTOM, SKY_TOP, TOOLBAR_HEIGHT, VIEW } from './config.js';
import { bodyVerts } from './physics.js';
import { TOOLS } from './tools.js';

// A filled disc: the one shape the game draws most. Every circle in the
// game goes through here, so the path is always beginPath, arc, fill.
const disc = (ctx, x, y, r) => {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
};

// A rounded rectangle path (fill or stroke it after calling this).
const roundBox = (ctx, x, y, w, h, r) => {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  const corners = [
    [x + w, y, x + w, y + h],
    [x + w, y + h, x, y + h],
    [x, y + h, x, y],
    [x, y, x + w, y],
  ];
  corners.forEach(([cx, cy, nx, ny]) => ctx.arcTo(cx, cy, nx, ny, r));
  ctx.closePath();
};

// Green (relaxed) -> amber -> red (about to snap), from a joint's strain.
const strainHue = (strain) => {
  const t = Math.max(0, Math.min(1, strain));
  if (t >= 0.5) {
    const k = (t - 0.5) / 0.5;
    return `rgb(255, ${Math.round(160 - 110 * k)}, 40)`;
  }
  const k = t / 0.5;
  return `rgb(${Math.round(80 + 175 * k)}, ${Math.round(200 - 40 * k)}, 80)`;
};

const paintSun = (ctx) => {
  ctx.fillStyle = '#ffd94d';
  disc(ctx, 1120, 90, 42);
  ctx.fillStyle = 'rgba(255, 217, 77, 0.25)';
  disc(ctx, 1120, 90, 62);
};

const paintClouds = (ctx, world) => {
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  const puff = (cx, cy, rx, ry) => ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  (world.clouds || []).forEach((cloud) => {
    const x = ((cloud.x + world.time * cloud.speed) % (VIEW.width + 200)) - 100;
    ctx.beginPath();
    puff(x, cloud.y, 46 * cloud.s, 18 * cloud.s);
    puff(x + 30 * cloud.s, cloud.y + 6, 34 * cloud.s, 14 * cloud.s);
    puff(x - 32 * cloud.s, cloud.y + 7, 30 * cloud.s, 12 * cloud.s);
    ctx.fill();
  });
};

const paintHills = (ctx) => {
  ctx.fillStyle = '#a8cf8e';
  ctx.beginPath();
  ctx.moveTo(0, GROUND_Y);
  const curves = [
    [220, GROUND_Y - 110, 480, GROUND_Y],
    [760, GROUND_Y - 80, 1020, GROUND_Y],
    [1180, GROUND_Y - 60, 1280, GROUND_Y],
  ];
  curves.forEach(([cx, cy, x, y]) => ctx.quadraticCurveTo(cx, cy, x, y));
  ctx.lineTo(1280, GROUND_Y);
  ctx.closePath();
  ctx.fill();
};

// The water that marks the pit in bridge mode.
const paintPitWater = (ctx) => {
  const waterTop = GROUND_Y + 40;
  const waterH = VIEW.height - GROUND_Y - 40;
  ctx.fillStyle = '#4d8fd1';
  ctx.fillRect(480, waterTop, 320, waterH);
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ctx.fillRect(480, waterTop, 320, 4);
};

const paintGround = (ctx, world) => {
  const shakeX = world.shake || 0;
  ctx.save();
  ctx.translate(shakeX, 0);
  const groundGrad = ctx.createLinearGradient(0, GROUND_Y, 0, VIEW.height);
  groundGrad.addColorStop(0, GROUND_TOP);
  groundGrad.addColorStop(1, GROUND_BOTTOM);
  ctx.fillStyle = groundGrad;
  ctx.fillRect(-20, GROUND_Y, VIEW.width + 40, VIEW.height - GROUND_Y);
  ctx.fillStyle = GRASS;
  ctx.fillRect(-20, GROUND_Y, VIEW.width + 40, 14);
  ctx.fillStyle = '#5d9a42';
  let x = 0;
  while (x < VIEW.width) {
    ctx.beginPath();
    ctx.moveTo(x, GROUND_Y + 14);
    ctx.lineTo(x + 5, GROUND_Y + 4);
    ctx.lineTo(x + 10, GROUND_Y + 14);
    ctx.fill();
    x += 46;
  }
  // The pit in bridge mode is drawn by the cliffs themselves; mark it with water.
  if (world.mode === 'bridge') paintPitWater(ctx);
  ctx.restore();
};

export const drawBackground = (ctx, world) => {
  const sky = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  sky.addColorStop(0, SKY_TOP);
  sky.addColorStop(0.75, SKY_BOTTOM);
  sky.addColorStop(1, '#ffe9b8');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);

  paintSun(ctx);
  paintClouds(ctx, world);
  paintHills(ctx);
  paintGround(ctx, world);
};

const paintWheelSpokes = (ctx, body, mat) => {
  ctx.strokeStyle = mat.grain;
  ctx.lineWidth = 3;
  [0, 1, 2, 3, 4].forEach((i) => {
    const a = (i / 5) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a) * (body.r - 3), Math.sin(a) * (body.r - 3));
    ctx.stroke();
  });
  ctx.fillStyle = '#c8ccd2';
  disc(ctx, 0, 0, 5);
};

const paintBombFuse = (ctx, body) => {
  ctx.strokeStyle = '#8a5a28';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, -body.r);
  ctx.quadraticCurveTo(6, -body.r - 10, 2, -body.r - 14);
  ctx.stroke();
  const blink = 0.5 + 0.5 * Math.sin(Date.now() / 90);
  ctx.fillStyle = `rgba(255, ${Math.round(150 + 100 * blink)}, 40, ${0.5 + 0.5 * blink})`;
  disc(ctx, 2, -body.r - 16, 4 + 3 * blink);
};

const paintCircleBody = (ctx, body, mat) => {
  ctx.fillStyle = mat.fill;
  disc(ctx, 0, 0, body.r);
  ctx.lineWidth = 3;
  ctx.strokeStyle = mat.edge;
  ctx.stroke();
  switch (body.material) {
    case 'wheel':
      paintWheelSpokes(ctx, body, mat);
      break;
    case 'ball': {
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      disc(ctx, -body.r * 0.35, -body.r * 0.4, body.r * 0.3);
      break;
    }
    default:
      if (body.bomb > 0) paintBombFuse(ctx, body);
  }
};

const paintWoodGrain = (ctx, body, mat) => {
  ctx.strokeStyle = mat.grain;
  ctx.lineWidth = 1.5;
  const w = body.w || 60;
  const h = body.h || 60;
  ctx.beginPath();
  ctx.moveTo(-w / 2 + 6, 0);
  ctx.lineTo(w / 2 - 6, 0);
  ctx.stroke();
  if (h > 30) {
    ctx.beginPath();
    for (const yy of [-h / 4, h / 4]) {
      ctx.moveTo(-w / 2 + 6, yy);
      ctx.lineTo(w / 2 - 6, yy);
    }
    ctx.stroke();
  }
  if (body.material === 'crate') {
    // Corner bolts.
    ctx.fillStyle = mat.edge;
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([bx, by]) => {
      disc(ctx, bx * (w / 2 - 8), by * (h / 2 - 8), 3);
    });
  }
};

const paintPolyBody = (ctx, body, mat) => {
  const verts = body.verts;
  ctx.beginPath();
  ctx.moveTo(verts[0].x, verts[0].y);
  verts.slice(1).forEach((v) => ctx.lineTo(v.x, v.y));
  ctx.closePath();
  ctx.fillStyle = mat.fill;
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = mat.edge;
  ctx.stroke();
  if (body.material === 'wood' || body.material === 'plank' || body.material === 'crate') {
    paintWoodGrain(ctx, body, mat);
  } else if (body.material === 'beam' || body.material === 'metal') {
    ctx.strokeStyle = mat.grain;
    ctx.lineWidth = 2;
    const w = body.w || 60;
    ctx.beginPath();
    for (const yy of [-3, 3]) {
      ctx.moveTo(-w / 2 + 5, yy);
      ctx.lineTo(w / 2 - 5, yy);
    }
    ctx.stroke();
  }
  if (body.material === 'rocket') {
    // Window.
    ctx.fillStyle = '#7ec8e3';
    disc(ctx, 0, -12, 7);
    ctx.strokeStyle = mat.edge;
    ctx.lineWidth = 2;
    ctx.stroke();
  }
};

const paintBody = (ctx, body) => {
  const mat = MATERIALS[body.material] || MATERIALS.wood;
  ctx.save();
  ctx.translate(body.x, body.y);
  ctx.rotate(body.angle);
  const paint = body.shape === 'circle' ? paintCircleBody : paintPolyBody;
  paint(ctx, body, mat);
  ctx.restore();
};

// A body's local point in world space (for joint anchors).
const toWorld = (body, lx, ly) => {
  const c = Math.cos(body.angle);
  const s = Math.sin(body.angle);
  return { x: body.x + lx * c - ly * s, y: body.y + lx * s + ly * c };
};

const paintJoint = (ctx, joint) => {
  if (joint.broken) return;
  // Anchor points in world space.
  const a = toWorld(joint.a, joint.ax, joint.ay);
  const b = joint.b ? toWorld(joint.b, joint.bx, joint.by) : { x: joint.bx, y: joint.by };
  if (joint.type === 'rope') {
    const slack = Math.hypot(b.x - a.x, b.y - a.y) - joint.rest;
    ctx.strokeStyle = slack > 2 ? strainHue(joint.strain) : '#7a5c33';
    ctx.lineWidth = slack > 2 ? 3.5 : 2.5;
    ctx.beginPath();
    if (slack <= 2) {
      // A slack rope sags.
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2 + 14;
      ctx.moveTo(a.x, a.y);
      ctx.quadraticCurveTo(mx, my, b.x, b.y);
    } else {
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
    }
    ctx.stroke();
  } else {
    // Pin: a steel bolt.
    ctx.fillStyle = '#3d4450';
    disc(ctx, a.x, a.y, 6);
    ctx.fillStyle = '#c8ccd2';
    disc(ctx, a.x, a.y, 2.5);
  }
};

const paintParticles = (ctx, world) => {
  world.particles.forEach((p) => {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    disc(ctx, p.x, p.y, p.size);
  });
  ctx.globalAlpha = 1;
};

// Ghost preview of the drag in progress (beam, plank, rope).
export const drawGhost = (ctx, state) => {
  if (!state.dragging) return;
  const { startX, startY, curX, curY } = state;
  const len = Math.hypot(curX - startX, curY - startY);
  ctx.save();
  ctx.globalAlpha = 0.55;
  if (state.tool === 'beam' || state.tool === 'plank') {
    const angle = Math.atan2(curY - startY, curX - startX);
    ctx.translate((startX + curX) / 2, (startY + curY) / 2);
    ctx.rotate(angle);
    ctx.fillStyle = state.tool === 'beam' ? '#7d8a99' : '#d9a860';
    const span = Math.max(len, 20);
    roundBox(ctx, -span / 2, -6, span, 12, 4);
    ctx.fill();
  } else if (state.tool === 'rope') {
    ctx.strokeStyle = '#7a5c33';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.lineTo(curX, curY);
    ctx.stroke();
  }
  ctx.restore();
  // Start handle.
  ctx.fillStyle = '#fff';
  ctx.strokeStyle = '#333';
  disc(ctx, startX, startY, 5);
  ctx.stroke();
  ctx.font = 'bold 13px sans-serif';
  ctx.fillStyle = '#222';
  const label = `${Math.round(len)} px`;
  ctx.fillText(label, curX + 10, curY - 10);
};

// One glyph per tool, drawn in a 30px box around the origin. Beam and plank
// share one glyph (a tilted bar, steel or wood); the rest are their own.
const barGlyph = (ctx, tool, size) => {
  ctx.rotate(-0.5);
  ctx.fillStyle = tool.id === 'beam' ? '#7d8a99' : '#d9a860';
  roundBox(ctx, -size / 2, -5, size, 10, 3);
  ctx.fill();
};

const GLYPHS = {
  beam: barGlyph,
  plank: barGlyph,
  box: (ctx, tool, size) => {
    ctx.fillStyle = '#b98a4e';
    ctx.fillRect(-size / 3, -size / 3, size * 0.66, size * 0.66);
    ctx.strokeRect(-size / 3, -size / 3, size * 0.66, size * 0.66);
  },
  ball: (ctx, tool, size) => {
    ctx.fillStyle = '#e2574c';
    disc(ctx, 0, 0, size / 3);
  },
  wheel: (ctx, tool, size) => {
    ctx.fillStyle = '#3d4450';
    disc(ctx, 0, 0, size / 3);
    ctx.strokeStyle = '#c8ccd2';
    ctx.beginPath();
    ctx.moveTo(-size / 4, 0);
    ctx.lineTo(size / 4, 0);
    ctx.moveTo(0, -size / 4);
    ctx.lineTo(0, size / 4);
    ctx.stroke();
  },
  motor: (ctx, tool, size) => {
    ctx.fillStyle = '#3d4450';
    disc(ctx, 0, 0, size / 3);
    ctx.strokeStyle = '#c8ccd2';
    ctx.beginPath();
    ctx.moveTo(-size / 4, 0);
    ctx.lineTo(size / 4, 0);
    ctx.moveTo(0, -size / 4);
    ctx.lineTo(0, size / 4);
    ctx.stroke();
    ctx.fillStyle = '#ffd23c';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('M', size / 2 - 2, -size / 4);
  },
  rope: (ctx, tool, size) => {
    ctx.beginPath();
    ctx.moveTo(-size / 3, -size / 3);
    ctx.quadraticCurveTo(0, size / 3, size / 3, -size / 3);
    ctx.stroke();
  },
  pin: (ctx, tool, size) => {
    disc(ctx, 0, 0, 5);
    ctx.fillStyle = '#c8ccd2';
    disc(ctx, 0, 0, 2);
  },
  bomb: (ctx, tool, size) => {
    ctx.fillStyle = '#2b2f36';
    disc(ctx, 0, 2, size / 3.2);
    ctx.strokeStyle = '#8a5a28';
    ctx.beginPath();
    ctx.moveTo(0, -size / 3);
    ctx.quadraticCurveTo(6, -size / 2, 2, -size / 2 - 4);
    ctx.stroke();
    ctx.fillStyle = '#ff9a3c';
    disc(ctx, 2, -size / 2 - 5, 3);
  },
  erase: (ctx, tool, size) => {
    ctx.strokeStyle = '#c0392b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-size / 4, -size / 4);
    ctx.lineTo(size / 4, size / 4);
    ctx.moveTo(size / 4, -size / 4);
    ctx.lineTo(-size / 4, size / 4);
    ctx.stroke();
  },
};

const paintToolGlyph = (ctx, tool, x, y, size) => {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = '#2b2f36';
  ctx.fillStyle = '#2b2f36';
  ctx.lineWidth = 2;
  const glyph = GLYPHS[tool.id];
  if (glyph !== undefined) glyph(ctx, tool, size);
  ctx.restore();
};

// The status line on the right of the toolbar, per challenge mode.
const STATUS_TEXT = {
  bomb: (world) => `Bombs left: ${world.bombsLeft}`,
  bridge: (world) => (world.challengeState === 'rolling' ? 'Cart rolling…' : 'Press ENTER to roll'),
  quake: (world) => (world.challengeState === 'shaking' ? `Quake ${Math.max(0, 8 - world.timer).toFixed(1)}s` : 'Press ENTER for quake'),
};

// The build toolbar across the top, with the game's name on it.
export const drawToolbar = (ctx, state, world) => {
  ctx.save();
  ctx.fillStyle = 'rgba(20, 28, 38, 0.92)';
  ctx.fillRect(0, 0, VIEW.width, TOOLBAR_HEIGHT);
  ctx.fillStyle = '#ffd23c';
  ctx.font = 'bold 22px sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('TUMBLEWORKS', 16, TOOLBAR_HEIGHT / 2 + 1);
  ctx.fillStyle = '#9fb2c8';
  ctx.font = '12px sans-serif';
  ctx.fillText('physics sandbox', 16, TOOLBAR_HEIGHT - 12);

  const startX = 210;
  const slot = 92;
  TOOLS.forEach((tool, i) => {
    const x = startX + slot * i;
    const active = state.tool === tool.id;
    ctx.fillStyle = active ? '#ffd23c' : 'rgba(255,255,255,0.08)';
    roundBox(ctx, x, 8, 84, 48, 8);
    ctx.fill();
    if (active) {
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2;
      roundBox(ctx, x, 8, 84, 48, 8);
      ctx.stroke();
    }
    paintToolGlyph(ctx, tool, x + 24, 32, 30);
    ctx.fillStyle = active ? '#1a1a1a' : '#e8eef5';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(tool.name, x + 44, 26);
    ctx.fillStyle = active ? '#4a4a4a' : '#9fb2c8';
    ctx.font = '11px sans-serif';
    ctx.fillText(`[${tool.key}]`, x + 44, 42);
  });

  // Score and bombs on the right.
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffd23c';
  ctx.font = 'bold 16px sans-serif';
  ctx.fillText(`SCORE ${world.score}`, VIEW.width - 16, 24);
  ctx.fillStyle = '#e8eef5';
  ctx.font = '13px sans-serif';
  const status = STATUS_TEXT[world.mode];
  ctx.fillText(status === undefined ? 'Sandbox — pick a challenge below' : status(world), VIEW.width - 16, 46);
  ctx.restore();
};

// The red line the bomb tower must fall below.
const paintBombLine = (ctx) => {
  const lineY = GROUND_Y - 150;
  ctx.strokeStyle = 'rgba(220, 40, 30, 0.85)';
  ctx.lineWidth = 3;
  ctx.setLineDash([10, 8]);
  ctx.beginPath();
  ctx.moveTo(0, lineY);
  ctx.lineTo(VIEW.width, lineY);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = '#dc281e';
  ctx.font = 'bold 13px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('FLATTEN THE TOWER BELOW THIS LINE', 16, lineY - 10);
};

// Bottom help bar and challenge picker.
export const drawHud = (ctx, state, world, paused, slowMo) => {
  ctx.save();
  // Challenge picker chips.
  const chips = [
    { id: 'sandbox', label: 'Free Play' },
    { id: 'bridge', label: '1 · Bridge Builder' },
    { id: 'bomb', label: '2 · Bomb the Tower' },
    { id: 'quake', label: '3 · Quake Test' },
  ];
  let x = 16;
  const y = VIEW.height - 44;
  ctx.font = 'bold 13px sans-serif';
  ctx.textBaseline = 'middle';
  chips.forEach((chip) => {
    const w = ctx.measureText(chip.label).width + 22;
    const active = (world.mode === 'sandbox' && chip.id === 'sandbox') || world.mode === chip.id;
    ctx.fillStyle = active ? '#ffd23c' : 'rgba(20, 28, 38, 0.75)';
    roundBox(ctx, x, y, w, 30, 15);
    ctx.fill();
    ctx.fillStyle = active ? '#1a1a1a' : '#e8eef5';
    ctx.textAlign = 'left';
    ctx.fillText(chip.label, x + 11, y + 16);
    x += w + 8;
  });

  // Help line.
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(20, 28, 38, 0.8)';
  const help = 'Drag to build · R rotate · Space pause · Shift slow-mo · C clear · S save · L load';
  const hw = ctx.measureText(help).width + 18;
  roundBox(ctx, VIEW.width - hw - 12, y, hw, 30, 8);
  ctx.fill();
  ctx.fillStyle = '#e8eef5';
  ctx.font = '12px sans-serif';
  ctx.fillText(help, VIEW.width - 21, y + 16);

  // Tool hint.
  const tool = TOOLS.find((t) => t.id === state.tool);
  if (tool) {
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(20, 28, 38, 0.8)';
    const hint = `${tool.name}: ${tool.hint}`;
    const tw = ctx.measureText(hint).width + 18;
    roundBox(ctx, 16, VIEW.height - 84, tw, 28, 8);
    ctx.fill();
    ctx.fillStyle = '#ffd23c';
    ctx.fillText(hint, 25, VIEW.height - 69);
  }

  // Challenge message banner.
  if (world.challengeMessage) {
    ctx.textAlign = 'center';
    ctx.font = 'bold 17px sans-serif';
    const mw = ctx.measureText(world.challengeMessage).width + 30;
    const BANNER = { won: 'rgba(46, 125, 50, 0.92)', lost: 'rgba(150, 40, 30, 0.92)' };
    ctx.fillStyle = BANNER[world.challengeState] ?? 'rgba(20, 28, 38, 0.85)';
    roundBox(ctx, (VIEW.width - mw) / 2, TOOLBAR_HEIGHT + 12, mw, 36, 10);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.fillText(world.challengeMessage, VIEW.width / 2, TOOLBAR_HEIGHT + 31);
  }

  // Bomb-mode red line.
  if (world.mode === 'bomb') paintBombLine(ctx);

  if (paused) {
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(0, TOOLBAR_HEIGHT, VIEW.width, VIEW.height - TOOLBAR_HEIGHT);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 44px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED', VIEW.width / 2, VIEW.height / 2);
    ctx.font = '16px sans-serif';
    ctx.fillText('Space to resume', VIEW.width / 2, VIEW.height / 2 + 34);
  }
  if (!paused && slowMo) {
    ctx.fillStyle = '#ffd23c';
    ctx.font = 'bold 14px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('SLOW-MO ×0.25', 16, TOOLBAR_HEIGHT + 62);
  }
  ctx.restore();
};

// Title screen over a live scene.
export const drawTitle = (ctx, world) => {
  ctx.save();
  ctx.fillStyle = 'rgba(10, 16, 26, 0.55)';
  ctx.fillRect(0, TOOLBAR_HEIGHT, VIEW.width, VIEW.height - TOOLBAR_HEIGHT);
  ctx.textAlign = 'center';
  const lines = [
    ['bold 84px sans-serif', '#ffd23c', 'TUMBLEWORKS', 250],
    ['bold 24px sans-serif', '#fff', 'Build it. Break it. Launch it.', 300],
    ['17px sans-serif', '#dbe7f2', 'A physics sandbox: beams, ropes, wheels, motors and bombs —', 350],
    ['17px sans-serif', '#dbe7f2', 'plus three challenges: bridge a gap, bomb a tower, survive a quake.', 376],
    ['bold 20px sans-serif', '#ffd23c', 'Click anywhere to start  ·  1–0 pick a tool  ·  drag to build', 440],
    ['14px sans-serif', '#9fb2c8', 'Original game by @nimonandang15 — custom physics, no libraries, no network.', 480],
  ];
  lines.forEach(([font, color, text, y]) => {
    ctx.font = font;
    ctx.fillStyle = color;
    ctx.fillText(text, VIEW.width / 2, y);
  });
  ctx.restore();
};

// One full frame of the game.
export const render = (ctx, world, state, screen, paused, slowMo) => {
  ctx.clearRect(0, 0, VIEW.width, VIEW.height);
  drawBackground(ctx, world);
  world.joints.forEach((joint) => paintJoint(ctx, joint));
  world.bodies.forEach((body) => {
    if (body.static && body.y > GROUND_Y + 40 && body.w > VIEW.width) return; // ground slab
    paintBody(ctx, body);
  });
  paintParticles(ctx, world);
  drawGhost(ctx, state);
  drawToolbar(ctx, state, world);
  drawHud(ctx, state, world, paused, slowMo);
  if (screen === 'title') drawTitle(ctx, world);
};
