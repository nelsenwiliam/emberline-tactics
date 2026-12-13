// Emberline Tactics — pure battle rules. No DOM here: the browser UI, the enemy AI,
// and the Node logic tests all drive the same functions, so what is tested is what plays.
//
// Turn order is initiative-based: every living unit acts once per round, fastest first.
// That makes speed a real stat — the Skirmisher (SPD 9) jumps the queue, the Brute
// (SPD 4) brings up the rear, and the turn-order ribbon always shows who is next.

import { CLASSES, COLS, MAPS, ROWS, TERRAIN, heroRoster } from './config.js';

let nextId = 1;

export function makeRng(seed = 1234567) {
  let s = seed >>> 0;
  return function rng() {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeUnit(cls, name, side, x, y) {
  const c = CLASSES[cls];
  return {
    id: nextId++, cls, name, side, x, y,
    hp: c.hp, maxHp: c.hp, cooldown: 0,
    shield: 0, burn: 0, slowed: 0, movedThisTurn: 0, acted: false, alive: true,
  };
}

export function createBattle(mapIndex = 0, seed = 20261214, carriedHp = null) {
  const map = MAPS[mapIndex];
  const units = [];
  heroRoster().forEach((h, i) => {
    const [x, y] = map.heroes[i];
    const u = makeUnit(h.cls, h.name, 'hero', x, y);
    if (carriedHp && carriedHp[h.name] != null) {
      u.hp = Math.max(1, Math.min(u.maxHp, carriedHp[h.name]));
    }
    units.push(u);
  });
  for (const f of map.foes) units.push(makeUnit(f.cls, f.name, 'foe', f.x, f.y));
  const battle = {
    mapIndex, map, units, round: 1, queue: [], turnIndex: 0,
    phase: 'playing', log: [], score: 0, kills: 0, rng: makeRng(seed),
  };
  startRound(battle);
  pushLog(battle, `${map.title} — ${map.objective}`);
  return battle;
}

export function pushLog(battle, text) {
  battle.log.push(text);
  if (battle.log.length > 40) battle.log.shift();
}

export function tileAt(battle, x, y) {
  if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return null;
  return battle.map.rows[y][x];
}

export function terrainAt(battle, x, y) {
  const t = tileAt(battle, x, y);
  return t ? TERRAIN[t] : null;
}

export function unitAt(battle, x, y) {
  return battle.units.find((u) => u.alive && u.x === x && u.y === y) || null;
}

export function living(battle, side) {
  return battle.units.filter((u) => u.alive && (!side || u.side === side));
}

export function startRound(battle) {
  for (const u of battle.units) u.acted = false;
  battle.queue = living(battle)
    .slice()
    .sort((a, b) => CLASSES[b.cls].spd - CLASSES[a.cls].spd || a.id - b.id)
    .map((u) => u.id);
  battle.turnIndex = 0;
}

export function activeUnit(battle) {
  while (battle.turnIndex < battle.queue.length) {
    const u = battle.units.find((v) => v.id === battle.queue[battle.turnIndex]);
    if (u && u.alive && !u.acted) return u;
    battle.turnIndex++;
  }
  return null;
}

export function upcomingQueue(battle) {
  return battle.queue
    .slice(battle.turnIndex)
    .map((id) => battle.units.find((u) => u.id === id))
    .filter((u) => u && u.alive && !u.acted);
}

export function movePoints(unit) {
  return Math.max(1, CLASSES[unit.cls].move - (unit.slowed > 0 ? 2 : 0));
}

// Dijkstra over terrain costs. Enemies block passage; allies can be passed through
// but not stopped on. Returns a Map of "x,y" -> {x, y, cost, path}.
export function reachableTiles(battle, unit) {
  const budget = movePoints(unit);
  const best = new Map();
  const key = (x, y) => `${x},${y}`;
  best.set(key(unit.x, unit.y), { x: unit.x, y: unit.y, cost: 0, path: [[unit.x, unit.y]] });
  const frontier = [{ x: unit.x, y: unit.y, cost: 0 }];
  while (frontier.length) {
    frontier.sort((a, b) => a.cost - b.cost);
    const cur = frontier.shift();
    const curRec = best.get(key(cur.x, cur.y));
    if (!curRec || cur.cost > curRec.cost) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx, ny = cur.y + dy;
      const terr = terrainAt(battle, nx, ny);
      if (!terr || !Number.isFinite(terr.cost)) continue;
      const occupant = unitAt(battle, nx, ny);
      if (occupant && occupant.side !== unit.side) continue;
      const cost = cur.cost + terr.cost;
      if (cost > budget) continue;
      const prev = best.get(key(nx, ny));
      if (!prev || cost < prev.cost) {
        best.set(key(nx, ny), { x: nx, y: ny, cost, path: [...curRec.path, [nx, ny]] });
        frontier.push({ x: nx, y: ny, cost });
      }
    }
  }
  // Cannot end the move on an occupied tile (own start tile excepted).
  for (const [k, rec] of [...best]) {
    const occ = unitAt(battle, rec.x, rec.y);
    if (occ && occ.id !== unit.id) best.delete(k);
  }
  return best;
}

export function distance(a, b) {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}

export function attackRange(battle, unit) {
  const c = CLASSES[unit.cls];
  const bonus = terrainAt(battle, unit.x, unit.y)?.rangeBonus || 0;
  return { min: c.minRange, max: c.maxRange + (c.maxRange > 1 ? bonus : 0) };
}

export function inRange(battle, attacker, target) {
  const r = attackRange(battle, attacker);
  const d = distance(attacker, target);
  return d >= r.min && d <= r.max;
}

export function targetsFrom(battle, unit, x = unit.x, y = unit.y) {
  const ghost = { ...unit, x, y };
  return living(battle, unit.side === 'hero' ? 'foe' : 'hero')
    .filter((t) => inRange(battle, ghost, t));
}

export function healTargetsFrom(battle, unit, x = unit.x, y = unit.y) {
  const ghost = { ...unit, x, y };
  return living(battle, unit.side)
    .filter((t) => t.id !== unit.id && t.hp < t.maxHp && inRange(battle, ghost, t));
}

// The forecast the player sees before committing: expected damage, hit chance,
// and what the counterattack would do. Cover and terrain defence are in here,
// which is why standing in pinewood matters.
export function forecast(battle, attacker, target, opts = {}) {
  const ac = CLASSES[attacker.cls];
  const tc = CLASSES[target.cls];
  const terr = terrainAt(battle, target.x, target.y);
  const pierce = !!opts.pierce;
  let atk = ac.atk + (opts.bonusAtk || 0);
  const defence = tc.def + (pierce ? 0 : terr.def) + (target.shield || 0);
  const damage = Math.max(1, atk - defence);
  const hit = pierce ? 95 : Math.max(45, Math.min(95, 90 - terr.cover));
  let counter = null;
  if (target.hp > damage && inRange(battle, target, attacker)) {
    const aTerr = terrainAt(battle, attacker.x, attacker.y);
    counter = {
      damage: Math.max(1, Math.round((tc.atk - ac.def - aTerr.def - (attacker.shield || 0)) * 0.6)),
      hit: Math.max(45, Math.min(95, 90 - aTerr.cover)),
    };
  }
  return { damage, hit, counter, kills: damage >= target.hp, cover: terr.cover, terrainName: terr.name };
}

function dealDamage(battle, target, amount, events, label) {
  target.hp -= amount;
  events.push({ type: 'damage', unitId: target.id, amount, label });
  if (target.hp <= 0 && target.alive) {
    target.hp = 0;
    target.alive = false;
    events.push({ type: 'death', unitId: target.id });
    pushLog(battle, `${target.name} the ${CLASSES[target.cls].name} falls!`);
    if (target.side === 'foe') { battle.kills++; battle.score += 100; }
  }
}

// Resolve one attack (or ability-flavoured attack). Returns animation events.
export function resolveAttack(battle, attacker, target, opts = {}) {
  const events = [];
  const fc = forecast(battle, attacker, target, opts);
  const roll = Math.floor(battle.rng() * 100);
  if (roll >= fc.hit) {
    events.push({ type: 'miss', unitId: target.id, label: fc.cover ? `MISS — ${fc.terrainName} cover!` : 'MISS' });
    pushLog(battle, `${attacker.name} attacks ${target.name} — missed${fc.cover ? ` (${fc.terrainName} cover)` : ''}.`);
  } else {
    const variance = Math.floor(battle.rng() * 3) - 1;
    const dmg = Math.max(1, fc.damage + variance);
    pushLog(battle, `${attacker.name} hits ${target.name} for ${dmg}.`);
    if (attacker.side === 'hero') battle.score += dmg * 2;
    dealDamage(battle, target, dmg, events, `-${dmg}`);
    if (opts.splash) {
      for (const other of living(battle, target.side)) {
        if (other.id !== target.id && distance(other, target) === 1) {
          pushLog(battle, `Splash catches ${other.name} for ${opts.splash}.`);
          dealDamage(battle, other, opts.splash, events, `-${opts.splash}`);
        }
      }
    }
    if (target.alive && opts.burn) { target.burn = Math.max(target.burn, 2); events.push({ type: 'status', unitId: target.id, label: 'BURNING' }); }
    if (target.alive && opts.slow) { target.slowed = Math.max(target.slowed, 1); events.push({ type: 'status', unitId: target.id, label: 'SLOWED' }); }
  }
  // Counterattack: only if the defender survived and can reach back.
  if (target.alive && fc.counter && !opts.noCounter) {
    const cRoll = Math.floor(battle.rng() * 100);
    if (cRoll < fc.counter.hit) {
      pushLog(battle, `${target.name} counters ${attacker.name} for ${fc.counter.damage}.`);
      dealDamage(battle, attacker, fc.counter.damage, events, `-${fc.counter.damage}`);
    } else {
      events.push({ type: 'miss', unitId: attacker.id, label: 'COUNTER MISSED' });
      pushLog(battle, `${target.name}'s counterattack misses ${attacker.name}.`);
    }
  }
  checkEnd(battle);
  return events;
}

export function resolveHeal(battle, healer, target, amount = 10) {
  const healed = Math.min(amount, target.maxHp - target.hp);
  target.hp += healed;
  if (healer.side === 'hero') battle.score += healed;
  pushLog(battle, `${healer.name} mends ${target.name} for ${healed}.`);
  return [{ type: 'heal', unitId: target.id, amount: healed, label: `+${healed}` }];
}

export function moveUnit(battle, unit, x, y) {
  const reach = reachableTiles(battle, unit);
  const rec = reach.get(`${x},${y}`);
  if (!rec) return null;
  unit.movedThisTurn = Math.max(0, rec.path.length - 1);
  unit.x = x; unit.y = y;
  return rec.path;
}

// End the active unit's turn: tick its statuses, advance initiative, maybe new round.
export function endTurn(battle) {
  const unit = activeUnit(battle);
  const events = [];
  if (unit) {
    unit.acted = true;
    unit.movedThisTurn = 0;
    if (unit.cooldown > 0) unit.cooldown--;
    if (unit.slowed > 0) unit.slowed--;
    unit.shield = 0;
  }
  battle.turnIndex++;
  checkEnd(battle);
  if (battle.phase !== 'playing') return events;
  if (!activeUnit(battle)) {
    battle.round++;
    // Burning ticks at round end so the forecast math stays honest.
    for (const u of living(battle)) {
      if (u.burn > 0) {
        u.burn--;
        pushLog(battle, `${u.name} burns for 3.`);
        dealDamage(battle, u, 3, events, '-3 burn');
      }
    }
    checkEnd(battle);
    if (battle.phase === 'playing') {
      startRound(battle);
      pushLog(battle, `— Round ${battle.round} —`);
    }
  }
  return events;
}

export function checkEnd(battle) {
  if (battle.phase !== 'playing') return battle.phase;
  if (living(battle, 'foe').length === 0) {
    battle.phase = battle.mapIndex >= MAPS.length - 1 ? 'campaign-won' : 'map-won';
    battle.score += Math.max(0, 300 - battle.round * 25);
  } else if (living(battle, 'hero').length === 0) {
    battle.phase = 'lost';
  }
  return battle.phase;
}

export function carriedHeroHp(battle) {
  const out = {};
  for (const u of battle.units.filter((v) => v.side === 'hero')) {
    // Fallen heroes return next map at half health; survivors mend 40% between maps.
    out[u.name] = u.alive
      ? Math.min(u.maxHp, u.hp + Math.round(u.maxHp * 0.4))
      : Math.round(u.maxHp * 0.5);
  }
  return out;
}

export function starsFor(battle) {
  const heroesAlive = living(battle, 'hero').length;
  if (battle.round <= 6 && heroesAlive === 5) return 3;
  if (heroesAlive >= 4) return 2;
  return 1;
}
