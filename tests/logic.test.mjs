// Emberline Tactics — logic tests (node tests/logic.test.mjs).
// Drives the same pure state.js / ai.js the browser game uses: movement costs,
// initiative order, forecasts with cover, counterattacks, healing, enemy AI,
// and a full auto-played battle that must end.

import assert from 'node:assert';
import {
  activeUnit, createBattle, endTurn, forecast, healTargetsFrom, inRange,
  living, moveUnit, reachableTiles, resolveAttack, resolveHeal, targetsFrom,
  terrainAt, upcomingQueue,
} from '../game/src/state.js';
import { executeEnemyAttack, planEnemyTurn } from '../game/src/ai.js';

let passed = 0;
function check(name, fn) {
  fn();
  passed++;
  console.log(`ok ${passed} - ${name}`);
}
const byName = (b, n) => b.units.find((u) => u.name === n);

check('battle starts with 5 heroes, 5 foes, initiative sorted by speed', () => {
  const b = createBattle(0, 1);
  assert.equal(living(b, 'hero').length, 5);
  assert.equal(living(b, 'foe').length, 5);
  const queue = upcomingQueue(b);
  assert.equal(queue[0].name, 'Vex'); // Skirmisher SPD 9 acts first
  assert.equal(activeUnit(b).name, 'Vex');
});

check('movement respects terrain cost and blocking', () => {
  const b = createBattle(0, 1);
  const bram = byName(b, 'Bram'); // at (1,4), move 4
  const reach = reachableTiles(b, bram);
  assert.ok(reach.has('5,4'), 'four plain tiles east is reachable');
  assert.ok(!reach.has('6,4'), 'river tile is never reachable');
  assert.ok(!reach.has('6,3') || reach.get('6,3').cost <= 4);
  const tova = byName(b, 'Tova');
  tova.x = 3; tova.y = 2;
  const reach2 = reachableTiles(b, tova);
  assert.equal(reach2.get('4,2').cost, 2, 'entering the ridge costs 2');
});

check('moveUnit moves and records distance for Ember Charge', () => {
  const b = createBattle(0, 1);
  const sella = byName(b, 'Sella');
  const path = moveUnit(b, sella, 5, 6);
  assert.ok(path && path.length >= 3);
  assert.equal(sella.x, 5);
  assert.ok(sella.movedThisTurn >= 2);
  assert.equal(moveUnit(b, sella, 6, 6), null, 'cannot move into the river');
});

check('archer range is 2-3, ridge extends it to 4, no point-blank shots', () => {
  const b = createBattle(0, 1);
  const tova = byName(b, 'Tova');
  const ghor = byName(b, 'Ghor');
  tova.x = 4; tova.y = 2; // ridge
  ghor.x = 7; ghor.y = 3;
  assert.ok(inRange(b, tova, ghor), 'distance 4 from a ridge is in range');
  ghor.x = 5; ghor.y = 2;
  assert.ok(!inRange(b, tova, ghor), 'distance 1 is too close for a bow');
});

check('forecast includes cover, terrain defence, and counterattack', () => {
  const b = createBattle(1, 1);
  const tova = byName(b, 'Tova');
  const dun = byName(b, 'Dun');
  tova.x = 5; tova.y = 6;
  dun.x = 6; dun.y = 6; // plain
  const open = forecast(b, tova, dun);
  dun.x = 4; dun.y = 6; // pinewood on map 2 row 6
  assert.equal(terrainAt(b, 4, 6).name, 'Pinewood');
  const covered = forecast(b, tova, dun);
  assert.ok(covered.hit < open.hit, 'cover lowers hit chance');
  assert.ok(covered.damage < open.damage, 'cover adds defence');
  const pierced = forecast(b, tova, dun, { pierce: true });
  assert.equal(pierced.hit, 95, 'Piercing Volley ignores cover');
  const bram = byName(b, 'Bram');
  const ghor = byName(b, 'Ghor');
  bram.x = 5; bram.y = 4; ghor.x = 6; ghor.y = 4;
  assert.ok(forecast(b, bram, ghor).counter, 'adjacent brute counters');
});

check('attack resolves, can kill, and win condition fires', () => {
  const b = createBattle(0, 7);
  const bram = byName(b, 'Bram');
  for (const foe of living(b, 'foe')) { foe.hp = 1; foe.x = bram.x + 1; foe.y = bram.y; }
  // Stack foes one at a time next to Bram and swing until the map is won.
  let guard = 0;
  while (b.phase === 'playing' && guard++ < 200) {
    const foe = living(b, 'foe')[0];
    foe.x = bram.x + 1; foe.y = bram.y;
    resolveAttack(b, bram, foe, { bonusAtk: 20 });
    bram.hp = bram.maxHp;
  }
  assert.equal(b.phase, 'map-won');
  assert.equal(b.kills, 5);
});

check('mender heals allies in range only', () => {
  const b = createBattle(0, 1);
  const noor = byName(b, 'Noor');
  const bram = byName(b, 'Bram');
  bram.hp = 10; bram.x = noor.x + 1; bram.y = noor.y;
  assert.ok(healTargetsFrom(b, noor).some((t) => t.id === bram.id));
  const events = resolveHeal(b, noor, bram, 10);
  assert.equal(bram.hp, 20);
  assert.equal(events[0].type, 'heal');
});

check('enemy AI plans a move and attacks when in range', () => {
  const b = createBattle(0, 3);
  const ghor = byName(b, 'Ghor');
  const bram = byName(b, 'Bram');
  ghor.x = 6; ghor.y = 3; bram.x = 5; bram.y = 3;
  const plan = planEnemyTurn(b, ghor);
  assert.equal(plan.kind, 'attack');
  const before = bram.hp;
  let guard = 0;
  while (bram.hp === before && guard++ < 30) executeEnemyAttack(b, ghor);
  assert.ok(bram.hp < before, 'brute eventually lands a hit');
});

check('full auto-played battle terminates with a winner', () => {
  const b = createBattle(2, 1234);
  let guard = 0;
  while (b.phase === 'playing' && guard++ < 4000) {
    const unit = activeUnit(b);
    if (!unit) { endTurn(b); continue; }
    if (unit.side === 'foe') {
      const plan = planEnemyTurn(b, unit);
      if (plan) moveUnit(b, unit, plan.x, plan.y);
      if (targetsFrom(b, unit).length) executeEnemyAttack(b, unit);
    } else {
      // Simple hero bot: mend if possible, else advance and strike the weakest foe.
      const heal = unit.cls === 'mender' ? healTargetsFrom(b, unit) : [];
      if (heal.length) { resolveHeal(b, unit, heal[0], 10); endTurn(b); continue; }
      const reach = reachableTiles(b, unit);
      let best = null;
      for (const rec of reach.values()) {
        const targets = targetsFrom(b, unit, rec.x, rec.y);
        const foes = living(b, 'foe');
        const nearest = Math.min(...foes.map((f) => Math.abs(f.x - rec.x) + Math.abs(f.y - rec.y)));
        const value = targets.length ? 100 - Math.min(...targets.map((t) => t.hp)) : -nearest;
        if (!best || value > best.value) best = { value, x: rec.x, y: rec.y };
      }
      if (best) moveUnit(b, unit, best.x, best.y);
      const targets = targetsFrom(b, unit);
      if (targets.length) {
        targets.sort((a, c) => a.hp - c.hp);
        resolveAttack(b, unit, targets[0]);
      }
    }
    endTurn(b);
  }
  assert.notEqual(b.phase, 'playing', `battle ended (phase=${b.phase}, rounds=${b.round})`);
  console.log(`   auto-battle: ${b.phase} in ${b.round} rounds, heroes left ${living(b, 'hero').length}`);
});

console.log(`\n${passed} logic tests passed.`);
