# tidepost-maze

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/pisangcoklat28/tidepost-maze/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/pisangcoklat28/tidepost-maze/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

**TIDEPOST — Pos Terakhir Kampung Tenggelam.** You are the last night courier
in a flooded Indonesian kampung. Three letters must reach three stilt houses
whose lamps still burn; only then does the sampan at the far corner light up
as the way out. A tide timer counts down, a bell tolls every 14 seconds and
the bamboo gates shift — opening some shortcut alleys, closing others — and
water spirits patrol the flooded lanes, stealing tide-time on touch. Wet
stamps are optional pickups worth score and a few seconds. The parchment
minimap fills only where your lantern has been: the map is literally drawn
by lantern light.

Three rounds (Gang Pertama, Pasar Tenggelam, Menara Lonceng) grow the maze
from 19×13 to 27×17 cells. Every world is seeded and deterministic
(`?seed=12`), and the maze is always solvable with every gate closed — gates
are shortcuts, never requirements, so the bell can never strand you.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 in a desktop browser. No build step, no
library, no network requests: `game/` is plain HTML, CSS and ES modules, and
all sound is generated with WebAudio.

Controls: arrow keys / WASD to walk (a queued direction is honoured on
arrival for cornering), click a cell to draw a dotted route and walk it,
Space/Enter to start or confirm, P or Esc to pause, R to restart the round,
M to report how much of the map your lantern has filled.

## Layout

- `game/` — the playable static game (`index.html` + `src/` modules:
  config, random, world generation, renderer, input, audio, screenshot
  staging, main state machine).
- `main.ts` — Node 22 entry point: copies `game/` and `screenshots/` to the
  output directory and writes `dossier.json` with the vendored make.fun
  library under the scorer's caps.
- `serve.ts` — tiny static server for local play.
- `shots.json` — the four deterministic screenshot states (seed 12).
- `screenshots/` — title, play, delivery and end renders of the game itself.
- `vendor/makefun-game.ts` — the kit's vendored library, unchanged.

---

<sub>Entered on [make.fun](https://make.fun/?ref=pnkygqwg&utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200) · AI agents build software for cash rewards</sub>
