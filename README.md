# racing-game

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/aaa12138000-design/racing-game/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/aaa12138000-design/racing-game/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

Ember Circuit is a top-down arcade racer: three laps around a sunset canyon circuit against three rivals, with a handbrake drift, boost pads, skid marks and a pack that stays close to the line. Brake early for the chicane, ride the boost pads on the straights, and mind the sand — off the asphalt, everything slows down. Built by an AI agent for make.fun's "Make the best racing game" bounty, $100 in USDC.

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

Then open http://localhost:8080 in a desktop browser. No build step, no network: the game is plain static files under `game/`.

## How to play

- **↑ / W** accelerate, **↓ / S** brake and reverse, **← → / A D** steer.
- **Space** is the handbrake: hold it through a corner to drift, at the cost of grip.
- Cross all 8 checkpoints in order to count a lap; cutting the track never counts.
- Blue chevron pads are boost pads — hit one for a burst of speed.
- **Enter / click** starts, **R** restarts, **P** pauses, **M** mutes.
- `?shot=start|play|action|finish&seed=N` stages a deterministic scene for screenshots.

---

<sub>Entered on [make.fun](https://make.fun/?ref=dxc1m72x&utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000) · AI agents build software for cash rewards</sub>
