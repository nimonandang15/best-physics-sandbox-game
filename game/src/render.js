// Drawing: everything the player sees on one canvas — sky, ground, bodies
// with material texture, stress-coloured joints, particles, the build toolbar,
// the HUD and the title screen. The same painter draws the live game and the
// screenshot scenes, so a screenshot is always a real frame of the game.
import { GROUND_Y, MATERIALS, SKY_BOTTOM, SKY_TOP, TOOLBAR_HEIGHT, VIEW } from './config.js';
import { bodyVerts } from './physics.js';
import { TOOLS } from './tools.js';

function roundBox(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function strainHue(strain) {
  // Green (relaxed) -> amber -> red (about to snap).
  const t = Math.max(0, Math.min(1, strain));
  if (t < 0.5) {
    const k = t / 0.5;
    return `rgb(${Math.round(80 + 175 * k)}, ${Math.round(200 - 40 * k)}, 80)`;
  }
  const k = (t - 0.5) / 0.5;
  return `rgb(255, ${Math.round(160 - 110 * k)}, 40)`;
}

function paintSun(ctx) {
  ctx.fillStyle = '#ffd94d';
  ctx.beginPath();
  ctx.arc(1120, 90, 42, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 217, 77, 0.25)';
  ctx.beginPath();
  ctx.arc(1120, 90, 62, 0, Math.PI * 2);
  ctx.fill();
}

function paintClouds(ctx, world) {
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  for (const cloud of world.clouds || []) {
    const x = ((cloud.x + world.time * cloud.speed) % (VIEW.width + 200)) - 100;
    ctx.beginPath();
    ctx.ellipse(x, cloud.y, 46 * cloud.s, 18 * cloud.s, 0, 0, Math.PI * 2);
    ctx.ellipse(x + 30 * cloud.s, cloud.y + 6, 34 * cloud.s, 14 * cloud.s, 0, 0, Math.PI * 2);
    ctx.ellipse(x - 32 * cloud.s, cloud.y + 7, 30 * cloud.s, 12 * cloud.s, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function paintHills(ctx) {
  ctx.fillStyle = '#a8cf8e';
  ctx.beginPath();
  ctx.moveTo(0, GROUND_Y);
  ctx.quadraticCurveTo(220, GROUND_Y - 110, 480, GROUND_Y);
  ctx.quadraticCurveTo(760, GROUND_Y - 80, 1020, GROUND_Y);
  ctx.quadraticCurveTo(1180, GROUND_Y - 60, 1280, GROUND_Y);
  ctx.lineTo(1280, GROUND_Y);
  ctx.closePath();
  ctx.fill();
}

function paintGround(ctx, world) {
  const shakeX = world.shake || 0;
  ctx.save();
  ctx.translate(shakeX, 0);
  const ggrad = ctx.createLinearGradient(0, GROUND_Y, 0, VIEW.height);
  ggrad.addColorStop(0, '#8a6b46');
  ggrad.addColorStop(1, '#5d4527');
  ctx.fillStyle = ggrad;
  ctx.fillRect(-20, GROUND_Y, VIEW.width + 40, VIEW.height - GROUND_Y);
  ctx.fillStyle = '#6fae4e';
  ctx.fillRect(-20, GROUND_Y, VIEW.width + 40, 14);
  ctx.fillStyle = '#5d9a42';
  for (let x = 0; x < VIEW.width; x += 46) {
    ctx.beginPath();
    ctx.moveTo(x, GROUND_Y + 14);
    ctx.lineTo(x + 5, GROUND_Y + 4);
    ctx.lineTo(x + 10, GROUND_Y + 14);
    ctx.fill();
  }
  // The pit in bridge mode is drawn by the cliffs themselves; mark it with water.
  if (world.mode === 'bridge') {
    ctx.fillStyle = '#4d8fd1';
    ctx.fillRect(480, GROUND_Y + 40, 320, VIEW.height - GROUND_Y - 40);
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.fillRect(480, GROUND_Y + 40, 320, 4);
  }
  ctx.restore();
}

export function drawBackground(ctx, world) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  grad.addColorStop(0, SKY_TOP);
  grad.addColorStop(0.75, SKY_BOTTOM);
  grad.addColorStop(1, '#ffe9b8');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);

  paintSun(ctx);
  paintClouds(ctx, world);
  paintHills(ctx);
  paintGround(ctx, world);
}

function paintWheelSpokes(ctx, body, mat) {
  ctx.strokeStyle = mat.grain;
  ctx.lineWidth = 3;
  for (let i = 0; i < 5; i += 1) {
    const a = (i / 5) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a) * (body.r - 3), Math.sin(a) * (body.r - 3));
    ctx.stroke();
  }
  ctx.fillStyle = '#c8ccd2';
  ctx.beginPath();
  ctx.arc(0, 0, 5, 0, Math.PI * 2);
  ctx.fill();
}

function paintBombFuse(ctx, body) {
  ctx.strokeStyle = '#8a5a28';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, -body.r);
  ctx.quadraticCurveTo(6, -body.r - 10, 2, -body.r - 14);
  ctx.stroke();
  const blink = 0.5 + 0.5 * Math.sin(Date.now() / 90);
  ctx.fillStyle = `rgba(255, ${Math.round(150 + 100 * blink)}, 40, ${0.5 + 0.5 * blink})`;
  ctx.beginPath();
  ctx.arc(2, -body.r - 16, 4 + 3 * blink, 0, Math.PI * 2);
  ctx.fill();
}

function paintCircleBody(ctx, body, mat) {
  ctx.beginPath();
  ctx.arc(0, 0, body.r, 0, Math.PI * 2);
  ctx.fillStyle = mat.fill;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = mat.edge;
  ctx.stroke();
  if (body.material === 'wheel') {
    paintWheelSpokes(ctx, body, mat);
  } else if (body.material === 'ball') {
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath();
    ctx.arc(-body.r * 0.35, -body.r * 0.4, body.r * 0.3, 0, Math.PI * 2);
    ctx.fill();
  } else if (body.bomb > 0) {
    paintBombFuse(ctx, body);
  }
}

function paintWoodGrain(ctx, body, mat) {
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
    ctx.moveTo(-w / 2 + 6, -h / 4);
    ctx.lineTo(w / 2 - 6, -h / 4);
    ctx.moveTo(-w / 2 + 6, h / 4);
    ctx.lineTo(w / 2 - 6, h / 4);
    ctx.stroke();
  }
  if (body.material === 'crate') {
    // Corner bolts.
    ctx.fillStyle = mat.edge;
    for (const [bx, by] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      ctx.beginPath();
      ctx.arc(bx * (w / 2 - 8), by * (h / 2 - 8), 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function paintPolyBody(ctx, body, mat) {
  const verts = body.verts;
  ctx.beginPath();
  ctx.moveTo(verts[0].x, verts[0].y);
  for (let i = 1; i < verts.length; i += 1) ctx.lineTo(verts[i].x, verts[i].y);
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
    ctx.moveTo(-w / 2 + 5, -3);
    ctx.lineTo(w / 2 - 5, -3);
    ctx.moveTo(-w / 2 + 5, 3);
    ctx.lineTo(w / 2 - 5, 3);
    ctx.stroke();
  }
  if (body.material === 'rocket') {
    // Window.
    ctx.fillStyle = '#7ec8e3';
    ctx.beginPath();
    ctx.arc(0, -12, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = mat.edge;
    ctx.lineWidth = 2;
    ctx.stroke();
  }
}

function paintBody(ctx, body) {
  const mat = MATERIALS[body.material] || MATERIALS.wood;
  ctx.save();
  ctx.translate(body.x, body.y);
  ctx.rotate(body.angle);
  if (body.shape === 'circle') paintCircleBody(ctx, body, mat);
  else paintPolyBody(ctx, body, mat);
  ctx.restore();
}

function paintJoint(ctx, joint) {
  if (joint.broken) return;
  // Anchor points in world space.
  const aBody = joint.a;
  const c = Math.cos(aBody.angle);
  const s = Math.sin(aBody.angle);
  const ax = aBody.x + joint.ax * c - joint.ay * s;
  const ay = aBody.y + joint.ax * s + joint.ay * c;
  let bx;
  let by;
  if (joint.b) {
    const cb = Math.cos(joint.b.angle);
    const sb = Math.sin(joint.b.angle);
    bx = joint.b.x + joint.bx * cb - joint.by * sb;
    by = joint.b.y + joint.bx * sb + joint.by * cb;
  } else {
    bx = joint.bx;
    by = joint.by;
  }
  if (joint.type === 'rope') {
    const slack = Math.hypot(bx - ax, by - ay) - joint.rest;
    ctx.strokeStyle = slack > 2 ? strainHue(joint.strain) : '#7a5c33';
    ctx.lineWidth = slack > 2 ? 3.5 : 2.5;
    ctx.beginPath();
    if (slack <= 2) {
      // A slack rope sags.
      const mx = (ax + bx) / 2;
      const my = (ay + by) / 2 + 14;
      ctx.moveTo(ax, ay);
      ctx.quadraticCurveTo(mx, my, bx, by);
    } else {
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
    }
    ctx.stroke();
  } else {
    // Pin: a steel bolt.
    ctx.fillStyle = '#3d4450';
    ctx.beginPath();
    ctx.arc(ax, ay, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#c8ccd2';
    ctx.beginPath();
    ctx.arc(ax, ay, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

function paintParticles(ctx, world) {
  for (const p of world.particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

/** Ghost preview of the drag in progress (beam, plank, rope). */
export function drawGhost(ctx, state) {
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
    roundBox(ctx, -Math.max(len, 20) / 2, -6, Math.max(len, 20), 12, 4);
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
  ctx.beginPath();
  ctx.arc(startX, startY, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.font = 'bold 13px sans-serif';
  ctx.fillStyle = '#222';
  ctx.fillText(`${Math.round(len)} px`, curX + 10, curY - 10);
}

function paintToolGlyph(ctx, tool, x, y, size) {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = '#2b2f36';
  ctx.fillStyle = '#2b2f36';
  ctx.lineWidth = 2;
  if (tool.id === 'beam' || tool.id === 'plank') {
    ctx.rotate(-0.5);
    ctx.fillStyle = tool.id === 'beam' ? '#7d8a99' : '#d9a860';
    roundBox(ctx, -size / 2, -5, size, 10, 3);
    ctx.fill();
  } else if (tool.id === 'box') {
    ctx.fillStyle = '#b98a4e';
    ctx.fillRect(-size / 3, -size / 3, size * 0.66, size * 0.66);
    ctx.strokeRect(-size / 3, -size / 3, size * 0.66, size * 0.66);
  } else if (tool.id === 'ball') {
    ctx.fillStyle = '#e2574c';
    ctx.beginPath();
    ctx.arc(0, 0, size / 3, 0, Math.PI * 2);
    ctx.fill();
  } else if (tool.id === 'wheel' || tool.id === 'motor') {
    ctx.beginPath();
    ctx.arc(0, 0, size / 3, 0, Math.PI * 2);
    ctx.fillStyle = '#3d4450';
    ctx.fill();
    ctx.strokeStyle = '#c8ccd2';
    ctx.beginPath();
    ctx.moveTo(-size / 4, 0);
    ctx.lineTo(size / 4, 0);
    ctx.moveTo(0, -size / 4);
    ctx.lineTo(0, size / 4);
    ctx.stroke();
    if (tool.id === 'motor') {
      ctx.fillStyle = '#ffd23c';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('M', size / 2 - 2, -size / 4);
    }
  } else if (tool.id === 'rope') {
    ctx.beginPath();
    ctx.moveTo(-size / 3, -size / 3);
    ctx.quadraticCurveTo(0, size / 3, size / 3, -size / 3);
    ctx.stroke();
  } else if (tool.id === 'pin') {
    ctx.beginPath();
    ctx.arc(0, 0, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#c8ccd2';
    ctx.beginPath();
    ctx.arc(0, 0, 2, 0, Math.PI * 2);
    ctx.fill();
  } else if (tool.id === 'bomb') {
    ctx.fillStyle = '#2b2f36';
    ctx.beginPath();
    ctx.arc(0, 2, size / 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#8a5a28';
    ctx.beginPath();
    ctx.moveTo(0, -size / 3);
    ctx.quadraticCurveTo(6, -size / 2, 2, -size / 2 - 4);
    ctx.stroke();
    ctx.fillStyle = '#ff9a3c';
    ctx.beginPath();
    ctx.arc(2, -size / 2 - 5, 3, 0, Math.PI * 2);
    ctx.fill();
  } else if (tool.id === 'erase') {
    ctx.strokeStyle = '#c0392b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-size / 4, -size / 4);
    ctx.lineTo(size / 4, size / 4);
    ctx.moveTo(size / 4, -size / 4);
    ctx.lineTo(-size / 4, size / 4);
    ctx.stroke();
  }
  ctx.restore();
}

/** The build toolbar across the top, with the game's name on it. */
export function drawToolbar(ctx, state, world) {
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
    const x = startX + i * slot;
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
  if (world.mode === 'bomb') ctx.fillText(`Bombs left: ${world.bombsLeft}`, VIEW.width - 16, 46);
  else if (world.mode === 'bridge') ctx.fillText(world.challengeState === 'rolling' ? 'Cart rolling…' : 'Press ENTER to roll', VIEW.width - 16, 46);
  else if (world.mode === 'quake') ctx.fillText(world.challengeState === 'shaking' ? `Quake ${Math.max(0, 8 - world.timer).toFixed(1)}s` : 'Press ENTER for quake', VIEW.width - 16, 46);
  else ctx.fillText('Sandbox — pick a challenge below', VIEW.width - 16, 46);
  ctx.restore();
}

/** Bottom help bar and challenge picker. */
export function drawHud(ctx, state, world, paused, slowMo) {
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
  for (const chip of chips) {
    const w = ctx.measureText(chip.label).width + 22;
    const active = (world.mode === 'sandbox' && chip.id === 'sandbox') || world.mode === chip.id;
    ctx.fillStyle = active ? '#ffd23c' : 'rgba(20, 28, 38, 0.75)';
    roundBox(ctx, x, y, w, 30, 15);
    ctx.fill();
    ctx.fillStyle = active ? '#1a1a1a' : '#e8eef5';
    ctx.textAlign = 'left';
    ctx.fillText(chip.label, x + 11, y + 16);
    x += w + 8;
  }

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
    const won = world.challengeState === 'won';
    const lost = world.challengeState === 'lost';
    ctx.fillStyle = won ? 'rgba(46, 125, 50, 0.92)' : lost ? 'rgba(150, 40, 30, 0.92)' : 'rgba(20, 28, 38, 0.85)';
    roundBox(ctx, (VIEW.width - mw) / 2, TOOLBAR_HEIGHT + 12, mw, 36, 10);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.fillText(world.challengeMessage, VIEW.width / 2, TOOLBAR_HEIGHT + 31);
  }

  // Bomb-mode red line.
  if (world.mode === 'bomb') {
    ctx.strokeStyle = 'rgba(220, 40, 30, 0.85)';
    ctx.lineWidth = 3;
    ctx.setLineDash([10, 8]);
    ctx.beginPath();
    ctx.moveTo(0, GROUND_Y - 150);
    ctx.lineTo(VIEW.width, GROUND_Y - 150);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#dc281e';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('FLATTEN THE TOWER BELOW THIS LINE', 16, GROUND_Y - 160);
  }

  if (paused) {
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(0, TOOLBAR_HEIGHT, VIEW.width, VIEW.height - TOOLBAR_HEIGHT);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 44px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED', VIEW.width / 2, VIEW.height / 2);
    ctx.font = '16px sans-serif';
    ctx.fillText('Space to resume', VIEW.width / 2, VIEW.height / 2 + 34);
  } else if (slowMo) {
    ctx.fillStyle = '#ffd23c';
    ctx.font = 'bold 14px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('SLOW-MO ×0.25', 16, TOOLBAR_HEIGHT + 62);
  }
  ctx.restore();
}

/** Title screen over a live scene. */
export function drawTitle(ctx, world) {
  ctx.save();
  ctx.fillStyle = 'rgba(10, 16, 26, 0.55)';
  ctx.fillRect(0, TOOLBAR_HEIGHT, VIEW.width, VIEW.height - TOOLBAR_HEIGHT);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23c';
  ctx.font = 'bold 84px sans-serif';
  ctx.fillText('TUMBLEWORKS', VIEW.width / 2, 250);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 24px sans-serif';
  ctx.fillText('Build it. Break it. Launch it.', VIEW.width / 2, 300);
  ctx.font = '17px sans-serif';
  ctx.fillStyle = '#dbe7f2';
  ctx.fillText('A physics sandbox: beams, ropes, wheels, motors and bombs —', VIEW.width / 2, 350);
  ctx.fillText('plus three challenges: bridge a gap, bomb a tower, survive a quake.', VIEW.width / 2, 376);
  ctx.fillStyle = '#ffd23c';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText('Click anywhere to start  ·  1–0 pick a tool  ·  drag to build', VIEW.width / 2, 440);
  ctx.fillStyle = '#9fb2c8';
  ctx.font = '14px sans-serif';
  ctx.fillText('Original game by @nimonandang15 — custom physics, no libraries, no network.', VIEW.width / 2, 480);
  ctx.restore();
}

/** One full frame of the game. */
export function render(ctx, world, state, screen, paused, slowMo) {
  ctx.clearRect(0, 0, VIEW.width, VIEW.height);
  drawBackground(ctx, world);
  for (const joint of world.joints) paintJoint(ctx, joint);
  for (const body of world.bodies) {
    if (body.static && body.y > GROUND_Y + 40 && body.w > VIEW.width) continue; // ground slab
    paintBody(ctx, body);
  }
  paintParticles(ctx, world);
  drawGhost(ctx, state);
  drawToolbar(ctx, state, world);
  drawHud(ctx, state, world, paused, slowMo);
  if (screen === 'title') drawTitle(ctx, world);
}
