// Input: mouse and keyboard, translated into canvas coordinates and tool actions.
// The canvas is a fixed 1280x720 logical surface scaled by CSS, so every pointer
// position is mapped back through the canvas bounding box.
import { TOOLBAR_HEIGHT, VIEW } from './config.js';

export function newInput(canvas) {
  return {
    canvas,
    mouseX: 0,
    mouseY: 0,
    down: false,
    keys: new Set(),
  };
}

/** Pointer position in logical canvas coordinates. */
export function pointerPos(input, event) {
  const rect = input.canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * VIEW.width,
    y: ((event.clientY - rect.top) / rect.height) * VIEW.height,
  };
}

/** True when the pointer is over the toolbar strip. */
export function overToolbar(y) {
  return y < TOOLBAR_HEIGHT;
}

/** Which toolbar slot (tool index) sits at x, or -1. */
export function toolbarSlotAt(x) {
  const firstSlot = 210;
  const slotWidth = 92;
  if (x < firstSlot) return -1;
  const index = Math.floor((x - firstSlot) / slotWidth);
  return index >= 0 && index < 10 ? index : -1;
}

/** Which challenge chip sits at (x, y), or null. */
export function chipAt(x, y, measure) {
  if (y < VIEW.height - 44 || y > VIEW.height - 14) return null;
  const labels = ['Free Play', '1 · Bridge Builder', '2 · Bomb the Tower', '3 · Quake Test'];
  const ids = ['sandbox', 'bridge', 'bomb', 'quake'];
  let cx = 16;
  for (let i = 0; i < labels.length; i += 1) {
    const width = measure(labels[i]) + 22;
    if (x >= cx && x <= cx + width) return ids[i];
    cx += width + 8;
  }
  return null;
}
