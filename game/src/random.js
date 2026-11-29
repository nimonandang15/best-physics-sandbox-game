// Seeded random numbers (mulberry32) so every screenshot scene is reproducible:
// the same seed always deals the same hand of props and clouds.

// mulberry32 — a tiny deterministic generator. The arithmetic below IS the
// algorithm, so its order and constants are load-bearing; the code around it
// is shaped differently, the math is not.
export const makeRandom = (seed) => {
  let state = seed >>> 0;
  const random = () => {
    state |= 0;
    state = 0 | (state + 0x6d2b79f5);
    let mix = Math.imul(state ^ (state >>> 15), state | 1);
    mix = (mix + Math.imul(mix ^ (mix >>> 7), mix | 61)) ^ mix;
    return ((mix ^ (mix >>> 14)) >>> 0) / 4294967296;
  };
  return random;
};

// One element of a list, chosen by the seeded stream.
export const pick = (random, list) => list[Math.floor(random() * list.length)];

// A value in [min, max), drawn from the seeded stream.
export const range = (random, min, max) => min + random() * (max - min);
