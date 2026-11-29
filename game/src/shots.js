// Screenshot scenes behind ?shot=start|build|collapse|flight.
// Each one plays the real physics forward from a fresh world for a fixed number
// of steps, so the frame is what a short game really looks like — and the same
// seed always gives the same frame.
import { SCENES } from './levels.js';

/**
 * Stage the named shot and return the world plus the screen to draw over it.
 * Any unknown name is the start scene.
 */
export function stageShot(name, seed = 7) {
  const makeScene = SCENES[name] || SCENES.start;
  const world = makeScene(seed);
  // The title screen shows over the start scene; the others play in the game.
  const screen = name === 'start' ? 'title' : 'play';
  return { world, screen };
}
