// Emberline Tactics — enemy AI. Each foe scores every tile it can reach:
// expected damage dealt (with a kill bonus and splash value), minus the danger
// of standing there (heroes who could hit it next), plus cover. If nothing is
// in range it advances on the nearest hero, preferring covered ground, and the
// Brute/Warden slam when heroes bunch up. Taunt (Shieldwall) pulls attacks.

import { CLASSES } from './config.js';
import {
  distance, forecast, healTargetsFrom, living, reachableTiles,
  resolveAttack, resolveHeal, targetsFrom, terrainAt,
} from './state.js';

function dangerAt(battle, foe, x, y) {
  let danger = 0;
  for (const hero of living(battle, 'hero')) {
    const reach = CLASSES[hero.cls].move + CLASSES[hero.cls].maxRange;
    if (Math.abs(hero.x - x) + Math.abs(hero.y - y) <= reach) {
      danger += Math.max(0, CLASSES[hero.cls].atk - CLASSES[foe.cls].def) * 0.25;
    }
  }
  return danger;
}

export function planEnemyTurn(battle, foe) {
  const reach = reachableTiles(battle, foe);
  let best = null;
  for (const rec of reach.values()) {
    const terr = terrainAt(battle, rec.x, rec.y);
    const coverBonus = terr.cover * 0.04 + terr.def * 0.8;
    const targets = targetsFrom(battle, foe, rec.x, rec.y);
    for (const target of targets) {
      const ghost = { ...foe, x: rec.x, y: rec.y };
      const fc = forecast(battle, ghost, target);
      let value = fc.damage * (fc.hit / 100);
      if (fc.kills) value += 14;
      if (target.shield > 0) value += 6; // taunted by Shieldwall
      if (target.cls === 'mender' || target.cls === 'arcanist') value += 3; // hunt the back line
      if (fc.counter) value -= fc.counter.damage * (fc.counter.hit / 100) * 0.7;
      value += coverBonus - dangerAt(battle, foe, rec.x, rec.y) * 0.18;
      if (!best || value > best.value) best = { value, x: rec.x, y: rec.y, path: rec.path, targetId: target.id };
    }
  }
  if (best && best.value > 0.5) return { kind: 'attack', ...best };

  // Nothing worth hitting: advance toward the nearest hero, covered if possible.
  const heroes = living(battle, 'hero');
  let bestMove = null;
  for (const rec of reach.values()) {
    const nearest = Math.min(...heroes.map((h) => Math.abs(h.x - rec.x) + Math.abs(h.y - rec.y)));
    const terr = terrainAt(battle, rec.x, rec.y);
    const value = -nearest * 2 + terr.cover * 0.05 + terr.def - dangerAt(battle, foe, rec.x, rec.y) * 0.25;
    if (!bestMove || value > bestMove.value) bestMove = { value, x: rec.x, y: rec.y, path: rec.path };
  }
  return { kind: 'move', ...bestMove };
}

// Execute a planned enemy turn (movement already animated by the UI layer).
export function executeEnemyAttack(battle, foe) {
  const targets = targetsFrom(battle, foe);
  if (!targets.length) return [];
  let target = targets[0], bestValue = -Infinity;
  for (const t of targets) {
    const fc = forecast(battle, foe, t);
    let v = fc.damage * (fc.hit / 100) + (fc.kills ? 14 : 0) + (t.shield > 0 ? 6 : 0);
    if (v > bestValue) { bestValue = v; target = t; }
  }
  const cls = CLASSES[foe.cls];
  const opts = {};
  if (foe.cooldown <= 0) {
    if (foe.cls === 'brute') { opts.splash = 3; foe.cooldown = cls.ability.cd; }
    if (foe.cls === 'warden') { opts.splash = 5; foe.cooldown = cls.ability.cd; }
    if (foe.cls === 'hexer') { opts.splash = 4; foe.cooldown = cls.ability.cd; }
    if (foe.cls === 'spitter') { opts.burn = true; foe.cooldown = cls.ability.cd; }
    if (foe.cls === 'skirmisher') { opts.slow = true; foe.cooldown = cls.ability.cd; }
  }
  return resolveAttack(battle, foe, target, opts);
}

export { healTargetsFrom, resolveHeal, distance };
