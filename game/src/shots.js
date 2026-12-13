// Emberline Tactics — deterministic screenshot setups (?shot=start|nova|boss|victory).
// Each one stages a real battle state through the same state.js rules the game
// plays with, so the screenshots are honest renders of the game's own code.

import { createBattle, living } from './state.js';
import { tileCenter } from './render.js';

function byName(battle, name) {
  return battle.units.find((u) => u.name === name);
}

function place(battle, name, x, y, hp = null) {
  const u = byName(battle, name);
  u.x = x; u.y = y;
  if (hp != null) u.hp = hp;
  return u;
}

// Put one unit at the front of the initiative queue (it is their turn in the shot).
function makeActive(battle, name) {
  const u = byName(battle, name);
  battle.queue = [u.id, ...battle.queue.filter((id) => id !== u.id)];
  battle.turnIndex = 0;
  for (const v of battle.units) v.acted = false;
  return u;
}

function floater(name, battle, textValue, color, dy = -52) {
  const u = byName(battle, name);
  const c = tileCenter(u.x, u.y);
  return { x: c.px, y: c.py + dy, text: textValue, color, t: 1 };
}

export function applyShot(name) {
  if (name === 'start') {
    // Cover: Tova the Archer on the ridge, move tiles + range ring + forecast on Ghor.
    const battle = createBattle(0, 42);
    place(battle, 'Bram', 5, 3, 28);
    place(battle, 'Sella', 4, 5, 25);
    place(battle, 'Tova', 4, 2, 20);
    place(battle, 'Ilya', 3, 6, 19);
    place(battle, 'Noor', 2, 4, 21);
    place(battle, 'Ghor', 7, 3, 27);
    place(battle, 'Vex', 8, 2, 20);
    place(battle, 'Maw', 9, 5, 18);
    place(battle, 'Dun', 8, 6, 34);
    place(battle, 'Rill', 9, 1, 14);
    battle.round = 2; battle.score = 240; battle.kills = 0;
    battle.log = ['Round 2 — Bram holds the bridge approach.', 'Tova takes the ridge: +1 bow range.'];
    makeActive(battle, 'Tova');
    return { battle, screen: 'battle', hoverName: 'Ghor', abilityArmed: false, floaters: [],
      prompt: 'Blue = move · red ring = bow range from the ridge · hover a foe for the forecast.' };
  }
  if (name === 'nova') {
    // Map 2: Ilya's Cinder Nova armed against a packed pair in the ruins.
    const battle = createBattle(1, 77);
    place(battle, 'Bram', 5, 4, 19);
    place(battle, 'Sella', 4, 2, 16);
    place(battle, 'Tova', 3, 6, 13);
    place(battle, 'Ilya', 6, 6, 15);
    place(battle, 'Noor', 4, 5, 18);
    place(battle, 'Ghor', 7, 4, 15);
    place(battle, 'Ysra', 8, 3, 11);
    place(battle, 'Vex', 7, 2, 9);
    place(battle, 'Maw', 9, 6, 18);
    place(battle, 'Dun', 7, 5, 22);
    place(battle, 'Rill', 8, 1, 20);
    byName(battle, 'Bram').shield = 5;
    byName(battle, 'Dun').burn = 1;
    battle.round = 4; battle.score = 890; battle.kills = 0;
    battle.log = ['Bram raises Shieldwall — foes must come through him.', 'Ilya lines up Cinder Nova on the packed brutes.'];
    makeActive(battle, 'Ilya');
    return { battle, screen: 'battle', hoverName: 'Dun', abilityArmed: true,
      floaters: [floater('Ghor', battle, '-8', '#ffb04a'), floater('Bram', battle, 'SHIELDWALL', '#9fd8ff', -58)],
      prompt: '★ Cinder Nova armed: splash hits foes beside the target. Click Dun to detonate.' };
  }
  if (name === 'boss') {
    // Map 3: Sella charges the Ashen Warden across the lava split.
    const battle = createBattle(2, 99);
    place(battle, 'Bram', 6, 4, 14);
    place(battle, 'Sella', 7, 4, 18);
    place(battle, 'Tova', 5, 2, 11);
    place(battle, 'Ilya', 5, 6, 9);
    place(battle, 'Noor', 4, 4, 16);
    place(battle, 'Warden', 9, 4, 23);
    place(battle, 'Ghor', 8, 2, 12);
    place(battle, 'Dun', 8, 6, 19);
    place(battle, 'Ysra', 10, 1, 18);
    place(battle, 'Maw', 10, 7, 7);
    place(battle, 'Vex', 8, 4, 6);
    place(battle, 'Rill', 10, 4, 20);
    byName(battle, 'Sella').movedThisTurn = 4;
    battle.round = 6; battle.score = 2140; battle.kills = 4;
    battle.log = ['The Warden is bloodied — 23 HP left.', 'Sella charged 4 tiles: Ember Charge is live (+5).'];
    makeActive(battle, 'Sella');
    return { battle, screen: 'battle', hoverName: 'Warden', abilityArmed: true,
      floaters: [floater('Warden', battle, '-11', '#ffb04a'), floater('Noor', battle, '+10', '#7bd88a')],
      prompt: '★ Ember Charge: +5 damage after moving 3+ tiles. Strike the Warden!' };
  }
  if (name === 'victory') {
    const battle = createBattle(2, 99);
    place(battle, 'Bram', 7, 4, 18);
    place(battle, 'Sella', 8, 3, 20);
    place(battle, 'Tova', 6, 2, 15);
    place(battle, 'Ilya', 6, 6, 12);
    place(battle, 'Noor', 5, 4, 19);
    for (const foe of living(battle, 'foe')) { foe.hp = 0; foe.alive = false; }
    battle.phase = 'campaign-won';
    battle.round = 7; battle.score = 2680; battle.kills = 7;
    battle.log = ['The Ashen Warden falls!', 'The ember line holds.'];
    return { battle, screen: 'campaign-won', hoverName: null, abilityArmed: false, floaters: [], stars: 3, prompt: '' };
  }
  return null;
}
