// Screenshot scenes behind ?shot=start|build|collapse|flight.
// Each one plays the real physics forward from a fresh world for a fixed
// number of steps, so the frame is what a short game really looks like —
// and the same seed always gives the same frame.
import { SCENES } from './levels.js';

// Stage the named shot and hand back the world plus the screen to draw over
// it. An unknown name falls back to the start scene; the title screen only
// ever shows over the start scene, the rest play in the game.
export const stageShot = (name, seed = 7) => {
  const scene = SCENES[name] ?? SCENES.start;
  const world = scene(seed);
  const screen = name === 'start' ? 'title' : 'play';
  return { screen, world };
};
