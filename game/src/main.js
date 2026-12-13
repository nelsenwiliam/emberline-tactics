// Emberline Tactics — game controller: input (mouse + keyboard), turn flow,
// animation (path walks, projectiles, damage floaters), campaign progression.

import { CLASSES, COLS, ROWS } from './config.js';
import {
  activeUnit, carriedHeroHp, createBattle, endTurn, forecast, healTargetsFrom,
  living, moveUnit, reachableTiles, resolveAttack, resolveHeal, starsFor,
  targetsFrom, unitAt,
} from './state.js';
import { executeEnemyAttack, planEnemyTurn } from './ai.js';
import { BOARD_X, BOARD_Y, TILE, drawGame, panelButtons, tileCenter } from './render.js';
import { sfx, startMusic, toggleMute } from './audio.js';
import { applyShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed')) || 20261214;

const view = {
  battle: createBattle(0, seed),
  screen: 'title',
  reachable: null, targetIds: new Set(), healTargetIds: new Set(),
  hover: null, hoverPath: null, cursor: { x: 1, y: 4 }, mouse: null,
  inspect: null, forecast: null, healForecast: null, prompt: '',
  floaters: [], particles: [], projectiles: [], pixelPos: new Map(),
  animating: false, abilityArmed: false, canUndo: false, muted: false,
  totalScore: 0, stars: 0, frozen: false,
};
let carriedScore = 0;
let mapStartHp = null;
let preMove = null; // {x, y} for undo
let hasMoved = false;

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function syncPixelPos() {
  for (const u of living(view.battle)) {
    if (!view.pixelPos.has(u.id)) view.pixelPos.set(u.id, tileCenter(u.x, u.y));
  }
}

function abilityOpts(unit) {
  if (!view.abilityArmed) return {};
  if (unit.cls === 'archer') return { pierce: true };
  if (unit.cls === 'arcanist') return { splash: 4 };
  if (unit.cls === 'lancer') return { bonusAtk: unit.movedThisTurn >= 3 ? 5 : 0 };
  return {};
}

function refresh() {
  const b = view.battle;
  const unit = activeUnit(b);
  view.totalScore = carriedScore + b.score;
  view.reachable = null;
  view.targetIds = new Set();
  view.healTargetIds = new Set();
  view.canUndo = !!preMove && !view.animating;
  if (view.screen === 'battle' && unit && unit.side === 'hero' && !view.animating) {
    if (!hasMoved) view.reachable = reachableTiles(b, unit);
    view.targetIds = new Set(targetsFrom(b, unit).map((t) => t.id));
    if (unit.cls === 'mender') view.healTargetIds = new Set(healTargetsFrom(b, unit).map((t) => t.id));
    const c = CLASSES[unit.cls];
    view.prompt = view.abilityArmed
      ? `★ ${c.ability.name} armed — click a marked target. (Q to cancel)`
      : hasMoved
        ? `${unit.name} moved. Click a red-marked foe to attack${unit.cls === 'mender' ? ', a green ally to mend' : ''}, or Wait (E).`
        : `${unit.name}'s turn — click a blue tile to move (MOVE ${c.move}), a red-marked foe to attack, or ★ ${c.ability.name} (Q).`;
  } else if (view.screen === 'battle' && unit && unit.side === 'foe') {
    view.prompt = `${unit.name} the ${CLASSES[unit.cls].name} is acting…`;
  }
  updateForecast();
}

function updateForecast() {
  view.forecast = null;
  view.healForecast = null;
  const b = view.battle;
  const unit = activeUnit(b);
  if (!unit || unit.side !== 'hero' || !view.hover || view.animating) return;
  const target = unitAt(b, view.hover.x, view.hover.y);
  if (!target) return;
  if (target.side === 'foe' && view.targetIds.has(target.id)) {
    const fc = forecast(b, unit, target, abilityOpts(unit));
    view.forecast = { ...fc, attackerName: unit.name, targetName: `${target.name} (${target.hp} HP)` };
  } else if (target.side === 'hero' && view.healTargetIds.has(target.id)) {
    view.healForecast = { targetName: target.name, amount: Math.min(10, target.maxHp - target.hp) };
  }
}

function spawnEvents(events) {
  for (const ev of events) {
    const u = view.battle.units.find((v) => v.id === ev.unitId);
    if (!u) continue;
    const c = tileCenter(u.x, u.y);
    if (ev.type === 'damage') {
      view.floaters.push({ x: c.px, y: c.py - 48, text: ev.label, color: '#ffb04a', t: 1.15 });
      burst(c.px, c.py, '#ff8a5c', 10);
      sfx.hit();
    } else if (ev.type === 'miss') {
      view.floaters.push({ x: c.px, y: c.py - 48, text: ev.label, color: '#d8e2cc', t: 1.15 });
      sfx.miss();
    } else if (ev.type === 'heal') {
      view.floaters.push({ x: c.px, y: c.py - 48, text: ev.label, color: '#7bd88a', t: 1.15 });
      burst(c.px, c.py, '#7bd88a', 12);
      sfx.heal();
    } else if (ev.type === 'status') {
      view.floaters.push({ x: c.px, y: c.py - 66, text: ev.label, color: '#ffd28a', t: 1.15 });
    } else if (ev.type === 'death') {
      burst(c.px, c.py, u.side === 'hero' ? '#2ec4b6' : '#e4572e', 26);
      sfx.death();
    }
  }
}

function burst(x, y, color, n) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, sp = 40 + Math.random() * 130;
    view.particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 50, r: 2 + Math.random() * 3, color, t: 0.8 });
  }
}

async function animatePath(unit, path) {
  if (!path || path.length < 2) return;
  sfx.move();
  for (let i = 1; i < path.length; i++) {
    const from = tileCenter(path[i - 1][0], path[i - 1][1]);
    const to = tileCenter(path[i][0], path[i][1]);
    const steps = 7;
    for (let s = 1; s <= steps; s++) {
      view.pixelPos.set(unit.id, {
        px: from.px + (to.px - from.px) * (s / steps),
        py: from.py + (to.py - from.py) * (s / steps) - Math.sin((s / steps) * Math.PI) * 5,
      });
      await wait(20);
    }
  }
  view.pixelPos.set(unit.id, tileCenter(unit.x, unit.y));
}

async function animateAttack(attacker, target) {
  const a = tileCenter(attacker.x, attacker.y);
  const t = tileCenter(target.x, target.y);
  const dist = Math.abs(attacker.x - target.x) + Math.abs(attacker.y - target.y);
  if (dist > 1) {
    const proj = { x: a.px, y: a.py - 8, vx: 0, vy: 0, color: attacker.side === 'hero' ? '#7fe8da' : '#ffa07e' };
    view.projectiles.push(proj);
    const steps = 11;
    for (let s = 1; s <= steps; s++) {
      const f = s / steps;
      proj.x = a.px + (t.px - a.px) * f;
      proj.y = (a.py - 8) + (t.py - 8 - (a.py - 8)) * f - Math.sin(f * Math.PI) * 34;
      proj.vx = (t.px - a.px) / steps * 12;
      proj.vy = (t.py - a.py) / steps * 12;
      await wait(24);
    }
    view.projectiles = view.projectiles.filter((p) => p !== proj);
  } else {
    // melee lunge
    for (let s = 1; s <= 5; s++) {
      view.pixelPos.set(attacker.id, { px: a.px + (t.px - a.px) * 0.32 * (s / 5), py: a.py + (t.py - a.py) * 0.32 * (s / 5) });
      await wait(22);
    }
    await wait(70);
    view.pixelPos.set(attacker.id, a);
  }
}

function checkScreen() {
  const b = view.battle;
  if (b.phase === 'map-won' || b.phase === 'campaign-won') {
    view.screen = b.phase;
    view.stars = starsFor(b);
    view.totalScore = carriedScore + b.score;
    sfx.win();
    return true;
  }
  if (b.phase === 'lost') {
    view.screen = 'lost';
    view.totalScore = carriedScore + b.score;
    sfx.lose();
    return true;
  }
  return false;
}

async function advanceTurns() {
  refresh();
  if (checkScreen()) { refresh(); return; }
  let unit = activeUnit(view.battle);
  while (unit && unit.side === 'foe' && view.battle.phase === 'playing') {
    view.animating = true;
    refresh();
    await wait(420);
    const plan = planEnemyTurn(view.battle, unit);
    if (plan && (plan.x !== unit.x || plan.y !== unit.y)) {
      const path = moveUnit(view.battle, unit, plan.x, plan.y);
      await animatePath(unit, path);
    }
    if (plan?.kind === 'attack') {
      const target = view.battle.units.find((u) => u.id === plan.targetId && u.alive)
        || targetsFrom(view.battle, unit)[0];
      if (target) await animateAttack(unit, target);
      spawnEvents(executeEnemyAttack(view.battle, unit));
      await wait(520);
    } else {
      await wait(180);
    }
    spawnEvents(endTurn(view.battle));
    view.animating = false;
    hasMoved = false; preMove = null; view.abilityArmed = false;
    if (checkScreen()) { refresh(); return; }
    unit = activeUnit(view.battle);
    refresh();
  }
  refresh();
}

async function heroAttack(target) {
  const b = view.battle;
  const unit = activeUnit(b);
  if (!unit || view.animating) return;
  view.animating = true;
  const opts = abilityOpts(unit);
  if (view.abilityArmed) {
    unit.cooldown = CLASSES[unit.cls].ability.cd;
    sfx.ability();
  }
  view.abilityArmed = false;
  await animateAttack(unit, target);
  spawnEvents(resolveAttack(b, unit, target, opts));
  await wait(520);
  spawnEvents(endTurn(b));
  view.animating = false;
  hasMoved = false; preMove = null;
  advanceTurns();
}

async function heroHeal(target) {
  const b = view.battle;
  const unit = activeUnit(b);
  if (!unit || view.animating) return;
  view.animating = true;
  view.abilityArmed = false;
  await animateAttack(unit, target);
  spawnEvents(resolveHeal(b, unit, target, 10));
  await wait(480);
  spawnEvents(endTurn(b));
  view.animating = false;
  hasMoved = false; preMove = null;
  advanceTurns();
}

async function heroWait() {
  const b = view.battle;
  const unit = activeUnit(b);
  if (!unit || unit.side !== 'hero' || view.animating) return;
  view.animating = true;
  b.log.push(`${unit.name} waits.`);
  spawnEvents(endTurn(b));
  view.animating = false;
  hasMoved = false; preMove = null; view.abilityArmed = false;
  advanceTurns();
}

function useAbility() {
  const unit = activeUnit(view.battle);
  if (!unit || unit.side !== 'hero' || view.animating || unit.cooldown > 0) return;
  if (unit.cls === 'vanguard') {
    // Shieldwall is instant and ends the turn: +5 DEF and taunt until next turn.
    unit.shield = 5;
    unit.cooldown = CLASSES.vanguard.ability.cd;
    sfx.ability();
    const c = tileCenter(unit.x, unit.y);
    view.floaters.push({ x: c.px, y: c.py - 56, text: 'SHIELDWALL +5 DEF', color: '#9fd8ff', t: 1.3 });
    burst(c.px, c.py, '#9fd8ff', 16);
    view.battle.log.push(`${unit.name} raises Shieldwall (+5 DEF, taunt).`);
    view.animating = true;
    setTimeout(() => {
      spawnEvents(endTurn(view.battle));
      view.animating = false;
      hasMoved = false; preMove = null;
      advanceTurns();
    }, 620);
    refresh();
    return;
  }
  if (unit.cls === 'lancer' && unit.movedThisTurn < 3) {
    view.prompt = 'Ember Charge needs a move of 3+ tiles first — move, then press Q.';
    return;
  }
  view.abilityArmed = !view.abilityArmed;
  sfx.select();
  refresh();
}

async function clickTile(x, y) {
  const b = view.battle;
  const unit = activeUnit(b);
  if (view.screen !== 'battle' || !unit || unit.side !== 'hero' || view.animating) return;
  const target = unitAt(b, x, y);
  if (target && target.side === 'foe' && view.targetIds.has(target.id)) { heroAttack(target); return; }
  if (target && target.side === 'hero' && view.healTargetIds.has(target.id)) { heroHeal(target); return; }
  if (!hasMoved && view.reachable?.has(`${x},${y}`) && !(x === unit.x && y === unit.y)) {
    view.animating = true;
    preMove = { x: unit.x, y: unit.y };
    const path = moveUnit(b, unit, x, y);
    await animatePath(unit, path);
    hasMoved = true;
    view.animating = false;
    view.cursor = { x, y };
    refresh();
    return;
  }
  if (target) { view.inspect = target; sfx.select(); refresh(); }
}

function undoMove() {
  const unit = activeUnit(view.battle);
  if (!unit || !preMove || view.animating) return;
  unit.x = preMove.x; unit.y = preMove.y;
  unit.movedThisTurn = 0;
  view.pixelPos.set(unit.id, tileCenter(unit.x, unit.y));
  preMove = null; hasMoved = false; view.abilityArmed = false;
  sfx.select();
  refresh();
}

function startCampaign() {
  carriedScore = 0;
  mapStartHp = null;
  view.battle = createBattle(0, seed);
  view.pixelPos.clear();
  view.screen = 'battle';
  hasMoved = false; preMove = null; view.abilityArmed = false; view.inspect = null;
  syncPixelPos();
  startMusic();
  advanceTurns();
}

function nextMap() {
  carriedScore += view.battle.score;
  mapStartHp = carriedHeroHp(view.battle);
  view.battle = createBattle(view.battle.mapIndex + 1, seed + view.battle.mapIndex + 1, mapStartHp);
  view.pixelPos.clear();
  view.screen = 'battle';
  hasMoved = false; preMove = null; view.abilityArmed = false; view.inspect = null;
  syncPixelPos();
  advanceTurns();
}

function restartMap() {
  if (view.screen === 'title') return;
  view.battle = createBattle(view.battle.mapIndex, seed + view.battle.mapIndex, mapStartHp);
  view.pixelPos.clear();
  view.screen = 'battle';
  hasMoved = false; preMove = null; view.abilityArmed = false; view.inspect = null;
  syncPixelPos();
  advanceTurns();
}

// ---------- input ----------
function canvasPos(evt) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (evt.clientX - rect.left) * (canvas.width / rect.width),
    y: (evt.clientY - rect.top) * (canvas.height / rect.height),
  };
}

function tileFromPos(pos) {
  const x = Math.floor((pos.x - BOARD_X) / TILE);
  const y = Math.floor((pos.y - BOARD_Y) / TILE);
  return x >= 0 && x < COLS && y >= 0 && y < ROWS ? { x, y } : null;
}

canvas.addEventListener('mousemove', (evt) => {
  const pos = canvasPos(evt);
  view.mouse = pos;
  const tile = tileFromPos(pos);
  view.hover = tile;
  if (tile) {
    view.cursor = tile;
    const unit = activeUnit(view.battle);
    const rec = view.reachable?.get(`${tile.x},${tile.y}`);
    view.hoverPath = rec && unit?.side === 'hero' && !hasMoved ? rec.path : null;
    const occ = unitAt(view.battle, tile.x, tile.y);
    view.inspect = occ && occ.id !== unit?.id ? occ : null;
  } else {
    view.hoverPath = null;
  }
  updateForecast();
});

canvas.addEventListener('click', (evt) => {
  const pos = canvasPos(evt);
  startMusic();
  if (view.screen === 'title') { startCampaign(); return; }
  if (view.screen === 'help') { view.screen = 'battle'; refresh(); return; }
  if (view.screen === 'map-won') { nextMap(); return; }
  if (view.screen === 'campaign-won' || view.screen === 'lost') { startCampaign(); return; }
  for (const btn of panelButtons(view)) {
    if (btn.enabled && pos.x >= btn.x && pos.x <= btn.x + btn.w && pos.y >= btn.y && pos.y <= btn.y + btn.h) {
      if (btn.id === 'ability') useAbility();
      else if (btn.id === 'undo') undoMove();
      else if (btn.id === 'wait') heroWait();
      return;
    }
  }
  const tile = tileFromPos(pos);
  if (tile) clickTile(tile.x, tile.y);
});

window.addEventListener('keydown', (evt) => {
  const key = evt.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) evt.preventDefault();
  if (key === 'm') { view.muted = toggleMute(); return; }
  if (key === 'h') {
    view.screen = view.screen === 'help' ? 'battle' : 'help';
    refresh(); return;
  }
  if (view.screen === 'title' && (key === 'enter' || key === ' ')) { startCampaign(); return; }
  if (view.screen === 'map-won' && key === 'enter') { nextMap(); return; }
  if ((view.screen === 'campaign-won' || view.screen === 'lost') && key === 'enter') { startCampaign(); return; }
  if (view.screen !== 'battle') return;
  if (key === 'r') { restartMap(); return; }
  if (key === 'q') { useAbility(); return; }
  if (key === 'e') { heroWait(); return; }
  if (key === 'u') { undoMove(); return; }
  if (key === 'escape') { view.abilityArmed = false; refresh(); return; }
  const moves = { arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1], arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0] };
  if (moves[key]) {
    view.cursor = {
      x: Math.max(0, Math.min(COLS - 1, view.cursor.x + moves[key][0])),
      y: Math.max(0, Math.min(ROWS - 1, view.cursor.y + moves[key][1])),
    };
    view.hover = view.cursor;
    const rec = view.reachable?.get(`${view.cursor.x},${view.cursor.y}`);
    view.hoverPath = rec && !hasMoved ? rec.path : null;
    updateForecast();
    return;
  }
  if (key === 'enter' || key === ' ') clickTile(view.cursor.x, view.cursor.y);
});

// ---------- boot / shot mode ----------
const shotName = params.get('shot');
if (shotName) {
  const shot = applyShot(shotName);
  if (shot) {
    view.battle = shot.battle;
    view.screen = shot.screen;
    view.abilityArmed = shot.abilityArmed;
    view.floaters = shot.floaters;
    view.stars = shot.stars || 0;
    view.frozen = true;
    carriedScore = shotName === 'victory' ? 0 : carriedScore;
    syncPixelPos();
    refresh();
    if (shot.prompt) view.prompt = shot.prompt;
    if (shot.hoverName) {
      const target = view.battle.units.find((u) => u.name === shot.hoverName);
      if (target) {
        view.hover = { x: target.x, y: target.y };
        view.cursor = { x: target.x, y: target.y };
        updateForecast();
      }
    }
  }
} else {
  syncPixelPos();
  refresh();
}

// ---------- render loop ----------
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!view.frozen) {
    for (const f of view.floaters) { f.y -= 34 * dt; f.t -= dt; }
    view.floaters = view.floaters.filter((f) => f.t > 0);
    for (const p of view.particles) {
      p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 260 * dt; p.t -= dt;
    }
    view.particles = view.particles.filter((p) => p.t > 0);
    // ease tokens toward their tiles (covers resize-free snaps after undo etc.)
    if (!view.animating) {
      for (const u of living(view.battle)) {
        const c = tileCenter(u.x, u.y);
        const cur = view.pixelPos.get(u.id) || c;
        view.pixelPos.set(u.id, { px: cur.px + (c.px - cur.px) * 0.35, py: cur.py + (c.py - cur.py) * 0.35 });
      }
    }
  }
  drawGame(ctx, view, now);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
