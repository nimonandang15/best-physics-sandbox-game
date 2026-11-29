# TUMBLEWORKS — a physics sandbox

[![make.fun](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/nimonandang15/best-physics-sandbox-game/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/nimonandang15/best-physics-sandbox-game/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)

Build it. Break it. Launch it. **TUMBLEWORKS** is a complete physics sandbox game
that runs in a desktop browser from its own static files — no network, no build
step, no libraries. Open `game/index.html` (or run `node serve.ts` and visit
http://localhost:8080) and play with keyboard and mouse.

## What you do

- **Build** with beams, planks, ropes, wheels, motors, pins and bombs from the
  toolbar (keys 1–0, drag to lay, click to spawn).
- **Three challenges**: Bridge Builder (span the gap, roll the cart across),
  Bomb the Tower (3 bombs, flatten every crate below the red line) and Quake
  Test (brace the tower, survive 8 seconds of shaking).
- **Free Play** sandbox: stack crates, tie rope bridges, bolt motors onto
  anything, launch rockets off the ramp, save/load your contraptions.

## How it works

- A custom rigid-body engine written for this game (`game/src/physics.js`):
  circles and convex polygons, impulse collisions with friction and
  restitution, breakable ropes, pin joints, motorised wheels, bombs and
  thrust — fixed 60 Hz steps with substeps.
- Settled bodies fall asleep so tall stacks stay standing; anything that
  should move them (a hard hit, an explosion, the quake, a pulling joint)
  wakes them up again.
- Deterministic screenshot scenes (`?shot=start|build|collapse|flight&seed=7`)
  play the real physics forward, so the screenshots in `screenshots/` are
  exact frames of the game.

## Play it

```sh
node serve.ts   # serves game/ on http://localhost:8080
```

Built by [@nimonandang15](https://github.com/nimonandang15) for the
[best physics sandbox game](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
competition on [make.fun](https://make.fun).
