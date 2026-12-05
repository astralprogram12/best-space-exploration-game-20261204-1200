# HELIX DRIFT — Survey of the Kestrel Reach

[![best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/astralprogram12/best-space-exploration-game-20261204-1200/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/astralprogram12/best-space-exploration-game-20261204-1200/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)

A two-scale space exploration game: fly a survey ship across a 10-world
sector, chart three survey worlds (Velmira, Thessal, Orrok) to unlock the
Core anomaly, and drill each world in a 3-node spline diorama cutaway —
two ore veins and one Relic Cache per world, with erupting geysers as the
hazard. An Ancient Phase Conduit (the Helix Relic shortcut) links the
charted worlds to the Core. One identical HUD in every mode, no modals,
keyboard + mouse, fully offline.

`main.ts` (Node 22, standard library only) copies `game/` and
`screenshots/` to `$MAKEFUN_OUTPUT_DIR` and writes `dossier.json` via
`buildDossier` from `vendor/makefun-game.ts`. `game/` is plain static
files — open `game/index.html` in desktop Chrome and play. The four
screenshots are real renders of the game's own code (deterministic seed
4207): close-in orbital flight, the star chart, the volcanic diorama
drill, and the charted Core.
