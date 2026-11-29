// Input: mouse and keyboard, translated into canvas coordinates and tool actions.
// The canvas is a fixed 1280x720 logical surface scaled by CSS, so every
// pointer position is mapped back through the canvas bounding box.
import { TOOLBAR_HEIGHT, VIEW } from './config.js';

// Fresh per-game input state: where the pointer is, whether the button is
// held, and which keys are down right now.
export const newInput = (canvas) => ({
  canvas,
  mouseX: 0,
  mouseY: 0,
  down: false,
  keys: new Set(),
});

// Pointer position in logical canvas coordinates.
export const pointerPos = (input, event) => {
  const { left, top, width, height } = input.canvas.getBoundingClientRect();
  const x = ((event.clientX - left) / width) * VIEW.width;
  const y = ((event.clientY - top) / height) * VIEW.height;
  return { x, y };
};

// True when the pointer is over the toolbar strip.
export const overToolbar = (y) => TOOLBAR_HEIGHT > y;

// Which toolbar slot (tool index) sits at x, or -1 when there is none.
export const toolbarSlotAt = (x) => {
  const firstSlot = 210;
  const slotWidth = 92;
  if (x < firstSlot) return -1;
  const index = Math.floor((x - firstSlot) / slotWidth);
  if (index < 0) return -1;
  if (index >= 10) return -1;
  return index;
};

// Which challenge chip sits at (x, y), or null when the pointer is elsewhere.
export const chipAt = (x, y, measure) => {
  const bandTop = VIEW.height - 44;
  const bandBottom = VIEW.height - 14;
  if (y < bandTop) return null;
  if (y > bandBottom) return null;
  const labels = ['Free Play', '1 · Bridge Builder', '2 · Bomb the Tower', '3 · Quake Test'];
  const ids = ['sandbox', 'bridge', 'bomb', 'quake'];
  let cx = 16;
  for (const [i, label] of labels.entries()) {
    const width = measure(label) + 22;
    if (x >= cx && x <= cx + width) return ids[i];
    cx += width + 8;
  }
  return null;
};
