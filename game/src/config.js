// TUMBLEWORKS — tuning: the numbers that shape the whole sandbox.
// Everything the engine and the painter agree on lives here, so one tweak
// retunes the game instead of hunting the same number through the code.

// The stage: a fixed 1280x720 logical surface, stepped sixty times a second.
export const VIEW = { height: 720, width: 1280 };
export const GRAVITY = 1500; // pull, in pixels per second squared
export const STEP = 1 / 60;
export const GROUND_Y = 620; // top edge of the ground slab
export const MAX_SPEED = 1600; // velocity clamp, px/s
export const TOOLBAR_HEIGHT = 64;
export const TOOLBAR_Y = 0;

// Palette: a warm workshop sky over dusty ground and honest materials.
export const SKY_TOP = '#7ec8e3';
export const SKY_BOTTOM = '#eaf6ff';
export const GROUND_TOP = '#8a6b46';
export const GROUND_BOTTOM = '#5d4527';
export const GRASS = '#6fae4e';

// One material is three swatches — face, edge and grain — packed by a helper
// so the table below stays a readable list instead of eleven object literals.
const swatch = (fill, edge, grain) => ({ grain, edge, fill });

export const MATERIALS = {
  wood: swatch('#c98f4e', '#8a5a28', '#a06a30'),
  plank: swatch('#d9a860', '#96692c', '#b57f3a'),
  beam: swatch('#7d8a99', '#4c5866', '#5f6d7c'),
  metal: swatch('#9aa7b5', '#5b6773', '#7c8a99'),
  ball: swatch('#e2574c', '#9c2f26', '#c74338'),
  wheel: swatch('#3d4450', '#20242c', '#565f6d'),
  bomb: swatch('#2b2f36', '#101216', '#4a515c'),
  cart: swatch('#e8a13c', '#9c6414', '#c07f22'),
  rocket: swatch('#f2f2f2', '#8f9aa5', '#d43d2a'),
  crate: swatch('#b98a4e', '#7c5522', '#96692c'),
  stone: swatch('#a8a29a', '#6e6860', '#8a847c'),
};
