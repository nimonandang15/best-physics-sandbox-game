// Input: mouse and keyboard, translated into canvas coordinates and tool actions.
// The canvas is a fixed 1280x720 logical surface scaled by CSS, so every pointer
// position is mapped back through the canvas bounding box.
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
    x: ((event.clientX - rect.left) / rect.width) * 1280,
    y: ((event.clientY - rect.top) / rect.height) * 720,
  };
}

/** True when the pointer is over the toolbar strip. */
export function overToolbar(y) {
  return y < 64;
}

/** Which toolbar slot (tool index) sits at x, or -1. */
export function toolbarSlotAt(x) {
  const startX = 210;
  const slot = 92;
  if (x < startX) return -1;
  const i = Math.floor((x - startX) / slot);
  return i >= 0 && i < 10 ? i : -1;
}

/** Which challenge chip sits at (x, y), or null. */
export function chipAt(x, y, measure) {
  if (y < 720 - 44 || y > 720 - 14) return null;
  const labels = ['Free Play', '1 · Bridge Builder', '2 · Bomb the Tower', '3 · Quake Test'];
  const ids = ['sandbox', 'bridge', 'bomb', 'quake'];
  let cx = 16;
  for (let i = 0; i < labels.length; i += 1) {
    const w = measure(labels[i]) + 22;
    if (x >= cx && x <= cx + w) return ids[i];
    cx += w + 8;
  }
  return null;
}
