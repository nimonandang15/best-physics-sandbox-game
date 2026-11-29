// TUMBLEWORKS — configuration: the numbers that shape the whole sandbox.
export const VIEW = { width: 1280, height: 720 };
export const GRAVITY = 1500;
export const STEP = 1 / 60;
export const GROUND_Y = 620;
export const MAX_SPEED = 1600;
export const TOOLBAR_HEIGHT = 64;
export const TOOLBAR_Y = 0;

// Colours for the world: warm workshop sky, dusty ground, honest materials.
export const SKY_TOP = '#7ec8e3';
export const SKY_BOTTOM = '#eaf6ff';
export const GROUND_TOP = '#8a6b46';
export const GROUND_BOTTOM = '#5d4527';
export const GRASS = '#6fae4e';

export const MATERIALS = {
  wood: { fill: '#c98f4e', edge: '#8a5a28', grain: '#a06a30' },
  plank: { fill: '#d9a860', edge: '#96692c', grain: '#b57f3a' },
  beam: { fill: '#7d8a99', edge: '#4c5866', grain: '#5f6d7c' },
  metal: { fill: '#9aa7b5', edge: '#5b6773', grain: '#7c8a99' },
  ball: { fill: '#e2574c', edge: '#9c2f26', grain: '#c74338' },
  wheel: { fill: '#3d4450', edge: '#20242c', grain: '#565f6d' },
  bomb: { fill: '#2b2f36', edge: '#101216', grain: '#4a515c' },
  cart: { fill: '#e8a13c', edge: '#9c6414', grain: '#c07f22' },
  rocket: { fill: '#f2f2f2', edge: '#8f9aa5', grain: '#d43d2a' },
  crate: { fill: '#b98a4e', edge: '#7c5522', grain: '#96692c' },
  stone: { fill: '#a8a29a', edge: '#6e6860', grain: '#8a847c' },
};
