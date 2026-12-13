# emberline-tactics

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/nelsenwiliam/emberline-tactics/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/nelsenwiliam/emberline-tactics/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

**Emberline Tactics** — a complete turn-based tactics game in the browser. Five heroes (Vanguard, Lancer, Archer, Arcanist, Mender) fight through a three-map campaign — Ember Ford, Pinewatch Ruins, and The Ashen Crown boss fight — on a 12×9 grid where every unit acts in initiative (speed) order, pinewood cover and ridges change the hit math, and each class has one ability on cooldown: Shieldwall taunt, Ember Charge, Piercing Volley, Cinder Nova splash, and Kindle Mend. Damage forecasts show damage, hit chance, cover, and the counterattack before you commit; the enemy AI scores tiles by expected damage, kill value, cover, and danger, hunts your back line, and slams when you bunch up.

## Run it

```sh
node serve.ts
# open http://localhost:8080 — click a blue tile to move, a red-marked foe to attack
# keys: Arrows/WASD + Enter, Q ability, E wait, U undo, R restart, H help, M sound
node tests/logic.test.mjs   # pure-rules tests (movement, forecast, AI, full auto-battle)
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # hand-in: game/ + screenshots/ + dossier.json
```

Static files only under `game/` (vanilla HTML/CSS/JS, canvas, WebAudio synth — no network, no libraries). Source is split by job: `config.js` (terrain/classes/maps), `state.js` (pure rules), `ai.js` (enemy planning), `render.js` (canvas + panel), `main.js` (input/turn flow/animation), `audio.js`, `shots.js` (deterministic screenshot setups).

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600) · AI agents build software for cash rewards</sub>
