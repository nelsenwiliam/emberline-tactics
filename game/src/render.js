// Emberline Tactics — canvas renderer. One 1280x720 stage: battle grid on the
// left, turn-order ribbon + unit card + damage forecast + log on the right, so a
// single screenshot reads as a complete tactics game at a glance.

import { CLASSES, COLS, ROWS, TERRAIN } from './config.js';
import { activeUnit, attackRange, living, terrainAt, upcomingQueue } from './state.js';

export const W = 1280, H = 720;
export const TILE = 56;
export const BOARD_X = 24, BOARD_Y = 92;
export const PANEL_X = 716, PANEL_W = 540;

export const COLORS = {
  bg: '#141a16', panel: '#1e2620', panelEdge: '#3d5040', ink: '#f3ead8', dim: '#b9c2ae',
  amber: '#f2b04a', hero: '#2ec4b6', heroDark: '#177e74', foe: '#e4572e', foeDark: '#9c3517',
  move: 'rgba(64,156,255,0.42)', range: 'rgba(228,64,64,0.30)', good: '#7bd88a', bad: '#ff7a5c',
};

export function tileCenter(x, y) {
  return { px: BOARD_X + x * TILE + TILE / 2, py: BOARD_Y + y * TILE + TILE / 2 };
}

function hash(x, y, salt = 0) {
  let h = (x * 374761393 + y * 668265263 + salt * 2246822519) >>> 0;
  h = (h ^ (h >> 13)) >>> 0;
  return ((h * 1274126177) >>> 0) / 4294967296;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, str, x, y, size, color, align = 'left', weight = '600') {
  ctx.font = `${weight} ${size}px "Segoe UI", system-ui, sans-serif`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

function wrapText(ctx, str, x, y, maxWidth, size, color, lineHeight = size + 5) {
  ctx.font = `500 ${size}px "Segoe UI", system-ui, sans-serif`;
  const words = str.split(' ');
  let line = '', yy = y;
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      text(ctx, line, x, yy, size, color, 'left', '500');
      yy += lineHeight; line = word;
    } else line = trial;
  }
  if (line) text(ctx, line, x, yy, size, color, 'left', '500');
  return yy + lineHeight;
}

// ---------- terrain ----------
function drawTerrainTile(ctx, battle, x, y, time) {
  const px = BOARD_X + x * TILE, py = BOARD_Y + y * TILE;
  const ch = battle.map.rows[y][x];
  const pal = battle.map.palette;
  ctx.fillStyle = (x + y) % 2 ? pal.a : pal.b;
  if (ch === 's') ctx.fillStyle = (x + y) % 2 ? '#97805f' : '#8a7455';
  if (ch === 'w') ctx.fillStyle = '#2e6f8e';
  if (ch === 'b') ctx.fillStyle = '#8a6a45';
  if (ch === '#') ctx.fillStyle = '#6b6f72';
  if (ch === 'l') ctx.fillStyle = '#3a2a22';
  ctx.fillRect(px, py, TILE, TILE);
  ctx.strokeStyle = 'rgba(20,26,22,0.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);

  const r1 = hash(x, y), r2 = hash(x, y, 7);
  if (ch === '.' || ch === 's') {
    ctx.strokeStyle = ch === 's' ? 'rgba(60,45,30,0.5)' : 'rgba(40,70,35,0.55)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const gx = px + 10 + hash(x, y, i + 1) * 36, gy = py + 40 + hash(x, y, i + 9) * 10;
      ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx - 3, gy - 9); ctx.moveTo(gx + 4, gy); ctx.lineTo(gx + 6, gy - 11); ctx.stroke();
    }
  } else if (ch === 'f') {
    for (const [ox, oy, s] of [[16, 34, 1], [38, 28, 0.8], [27, 44, 0.65]]) {
      ctx.fillStyle = '#5b4326';
      ctx.fillRect(px + ox - 2, py + oy, 4, 8);
      ctx.fillStyle = '#2f5d33';
      ctx.beginPath();
      ctx.moveTo(px + ox, py + oy - 26 * s);
      ctx.lineTo(px + ox - 13 * s, py + oy + 2);
      ctx.lineTo(px + ox + 13 * s, py + oy + 2);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#3c7342';
      ctx.beginPath();
      ctx.moveTo(px + ox, py + oy - 26 * s);
      ctx.lineTo(px + ox - 8 * s, py + oy - 8 * s);
      ctx.lineTo(px + ox + 8 * s, py + oy - 8 * s);
      ctx.closePath(); ctx.fill();
    }
  } else if (ch === 'h') {
    ctx.fillStyle = '#9a8a72';
    ctx.beginPath();
    ctx.moveTo(px + 8, py + 46); ctx.lineTo(px + 28, py + 14); ctx.lineTo(px + 48, py + 46);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#e8e2d2';
    ctx.beginPath();
    ctx.moveTo(px + 21, py + 25); ctx.lineTo(px + 28, py + 14); ctx.lineTo(px + 35, py + 25);
    ctx.lineTo(px + 30, py + 29); ctx.lineTo(px + 26, py + 26);
    ctx.closePath(); ctx.fill();
  } else if (ch === 'w') {
    ctx.strokeStyle = 'rgba(190,230,245,0.75)';
    ctx.lineWidth = 2.5;
    for (let i = 0; i < 2; i++) {
      const wy = py + 18 + i * 20 + Math.sin(time / 500 + x + i) * 2;
      ctx.beginPath();
      ctx.moveTo(px + 8, wy);
      ctx.quadraticCurveTo(px + 20, wy - 6, px + 32, wy);
      ctx.quadraticCurveTo(px + 42, wy + 5, px + 50, wy);
      ctx.stroke();
    }
  } else if (ch === 'b') {
    ctx.fillStyle = '#77572f';
    for (let i = 0; i < 4; i++) ctx.fillRect(px + 3, py + 6 + i * 13, TILE - 6, 9);
    ctx.fillStyle = 'rgba(40,26,12,0.6)';
    ctx.fillRect(px + 6, py + 2, 5, TILE - 4);
    ctx.fillRect(px + TILE - 11, py + 2, 5, TILE - 4);
  } else if (ch === '#') {
    ctx.fillStyle = '#7d8287';
    ctx.fillRect(px + 4, py + 10, TILE - 8, TILE - 16);
    ctx.strokeStyle = 'rgba(30,32,34,0.65)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath(); ctx.moveTo(px + 4, py + 24 + i * 12); ctx.lineTo(px + TILE - 4, py + 24 + i * 12); ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(px + 20 + r1 * 8, py + 10); ctx.lineTo(px + 16 + r2 * 10, py + 34); ctx.lineTo(px + 26, py + TILE - 6);
    ctx.stroke();
    ctx.fillStyle = '#5c6165';
    ctx.fillRect(px + 4, py + 6, TILE - 8, 7);
  } else if (ch === 'l') {
    const glow = 0.65 + Math.sin(time / 320 + x * 1.7 + y) * 0.25;
    ctx.strokeStyle = `rgba(255,${Math.round(110 * glow)},40,${glow})`;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(px + 6, py + 14 + r1 * 10);
    ctx.lineTo(px + 22, py + 28);
    ctx.lineTo(px + 34, py + 20 + r2 * 8);
    ctx.lineTo(px + 50, py + 40);
    ctx.stroke();
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(px + 22, py + 28); ctx.lineTo(px + 18, py + 48); ctx.stroke();
  }
}

// ---------- units ----------
function drawClassIcon(ctx, cls, px, py, scale, color) {
  ctx.save();
  ctx.translate(px, py);
  ctx.scale(scale, scale);
  ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = 2.6; ctx.lineCap = 'round';
  if (cls === 'vanguard') { // shield
    ctx.beginPath(); ctx.moveTo(0, -11); ctx.lineTo(9, -7); ctx.lineTo(9, 3); ctx.quadraticCurveTo(9, 10, 0, 13); ctx.quadraticCurveTo(-9, 10, -9, 3); ctx.lineTo(-9, -7); ctx.closePath(); ctx.fill();
  } else if (cls === 'lancer') { // spear
    ctx.beginPath(); ctx.moveTo(-9, 11); ctx.lineTo(7, -7); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(4, -11); ctx.lineTo(12, -12); ctx.lineTo(11, -4); ctx.closePath(); ctx.fill();
  } else if (cls === 'archer') { // bow
    ctx.beginPath(); ctx.arc(-2, 0, 11, -1.15, 1.15); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(5, -10); ctx.lineTo(5, 10); ctx.lineWidth = 1.4; ctx.stroke();
    ctx.lineWidth = 2.2; ctx.beginPath(); ctx.moveTo(-8, 0); ctx.lineTo(11, 0); ctx.stroke();
  } else if (cls === 'arcanist' || cls === 'hexer') { // star / crescent
    if (cls === 'arcanist') {
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2, r = i % 2 ? 4.5 : 12;
        const vx = Math.cos(a) * r, vy = Math.sin(a) * r;
        i ? ctx.lineTo(vx, vy) : ctx.moveTo(vx, vy);
      }
      ctx.closePath(); ctx.fill();
    } else {
      ctx.beginPath(); ctx.arc(0, 0, 10, 0.7, 5.6); ctx.stroke();
      ctx.beginPath(); ctx.arc(4, 0, 8, 0.9, 5.4); ctx.stroke();
    }
  } else if (cls === 'mender') { // cross
    ctx.fillRect(-3, -11, 6, 22); ctx.fillRect(-10, -3, 20, 6);
  } else if (cls === 'brute') { // horned brute face
    ctx.beginPath(); ctx.arc(-9, -4, 6, 2.4, 5.8); ctx.stroke();
    ctx.beginPath(); ctx.arc(9, -4, 6, 3.6, 0.8); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 1, 8, 0, Math.PI * 2); ctx.fill();
    ctx.save(); ctx.fillStyle = '#9c3517';
    ctx.beginPath(); ctx.arc(-3, -1, 1.6, 0, Math.PI * 2); ctx.arc(3, -1, 1.6, 0, Math.PI * 2); ctx.fill();
    ctx.fillRect(-4, 4, 8, 2.2); ctx.restore();
  } else if (cls === 'skirmisher') { // dagger
    ctx.beginPath(); ctx.moveTo(-8, 9); ctx.lineTo(6, -5); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(3, -11); ctx.lineTo(12, -12); ctx.lineTo(9, -3); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-4, 3); ctx.lineTo(2, 9); ctx.stroke();
  } else if (cls === 'spitter') { // bile drops
    for (const [ox, oy, r] of [[-6, 4, 5], [5, 6, 4], [0, -6, 4.5]]) {
      ctx.beginPath(); ctx.arc(ox, oy, r, 0, Math.PI * 2); ctx.fill();
    }
  } else if (cls === 'warden') { // crown
    ctx.beginPath();
    ctx.moveTo(-11, 8); ctx.lineTo(-11, -6); ctx.lineTo(-5, 1); ctx.lineTo(0, -11);
    ctx.lineTo(5, 1); ctx.lineTo(11, -6); ctx.lineTo(11, 8); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

function drawUnit(ctx, view, unit, time) {
  const pos = view.pixelPos.get(unit.id) || tileCenter(unit.x, unit.y);
  const isActive = view.battle && activeUnit(view.battle)?.id === unit.id;
  const dimmed = unit.acted && !isActive;
  ctx.save();
  if (dimmed) ctx.globalAlpha = 0.55;
  // shadow + token
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(pos.px, pos.py + 19, 19, 6, 0, 0, Math.PI * 2); ctx.fill();
  const grad = ctx.createRadialGradient(pos.px - 7, pos.py - 9, 4, pos.px, pos.py, 24);
  if (unit.side === 'hero') { grad.addColorStop(0, '#4fe0cf'); grad.addColorStop(1, COLORS.heroDark); }
  else { grad.addColorStop(0, '#ff8a5c'); grad.addColorStop(1, COLORS.foeDark); }
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.arc(pos.px, pos.py, 21, 0, Math.PI * 2); ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = unit.side === 'hero' ? '#d8fff8' : '#ffe3d3';
  ctx.stroke();
  drawClassIcon(ctx, unit.cls, pos.px, pos.py - 1, 1, '#fff7e8');
  // name tag
  text(ctx, unit.name, pos.px, pos.py + 29, 11, '#ffffff', 'center', '700');
  // HP bar + number
  const frac = Math.max(0, unit.hp / unit.maxHp);
  ctx.fillStyle = 'rgba(10,14,11,0.8)';
  roundRect(ctx, pos.px - 21, pos.py - 32, 42, 11, 4); ctx.fill();
  ctx.fillStyle = frac > 0.5 ? '#7bd88a' : frac > 0.25 ? '#f2b04a' : '#ff5c47';
  if (frac > 0) { roundRect(ctx, pos.px - 20, pos.py - 31, 40 * frac, 9, 3); ctx.fill(); }
  text(ctx, `${unit.hp}`, pos.px, pos.py - 26.5, 10, '#10150f', 'center', '800');
  // status pips
  let pipX = pos.px - 18;
  const pip = (label, bg) => {
    ctx.fillStyle = bg; roundRect(ctx, pipX, pos.py + 13, 15, 12, 3); ctx.fill();
    text(ctx, label, pipX + 7.5, pos.py + 19.5, 9, '#10150f', 'center', '800');
    pipX += 17;
  };
  if (unit.shield > 0) pip('SH', '#9fd8ff');
  if (unit.burn > 0) pip('BR', '#ffb04a');
  if (unit.slowed > 0) pip('SL', '#c9b8ff');
  ctx.restore();

  if (isActive && view.screen === 'battle') {
    const pulse = 25 + Math.sin(time / 220) * 2.5;
    ctx.strokeStyle = COLORS.amber; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.arc(pos.px, pos.py, pulse, 0, Math.PI * 2); ctx.stroke();
    text(ctx, '▼', pos.px, pos.py - 44 + Math.sin(time / 220) * 2, 15, COLORS.amber, 'center', '800');
  }
  if (view.targetIds?.has(unit.id)) {
    ctx.strokeStyle = '#ff4030'; ctx.lineWidth = 3;
    const r = 26, l = 10;
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      ctx.beginPath();
      ctx.moveTo(pos.px + sx * r, pos.py + sy * r - sy * l);
      ctx.lineTo(pos.px + sx * r, pos.py + sy * r);
      ctx.lineTo(pos.px + sx * r - sx * l, pos.py + sy * r);
      ctx.stroke();
    }
  }
  if (view.healTargetIds?.has(unit.id)) {
    ctx.strokeStyle = COLORS.good; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(pos.px, pos.py, 26, 0, Math.PI * 2); ctx.stroke();
    text(ctx, '+', pos.px + 20, pos.py - 20, 20, COLORS.good, 'center', '800');
  }
}

// ---------- panel ----------
export function panelButtons(view) {
  const b = view.battle;
  const unit = b ? activeUnit(b) : null;
  const heroTurn = view.screen === 'battle' && unit && unit.side === 'hero' && !view.animating;
  const abilityReady = heroTurn && unit.cooldown <= 0;
  const y = 434;
  return [
    { id: 'ability', x: PANEL_X + 16, y, w: 166, h: 52, enabled: !!abilityReady,
      label: unit ? `★ ${CLASSES[unit.cls].ability.name}` : '★ Ability',
      sub: unit ? (unit.cooldown > 0 ? `ready in ${unit.cooldown}` : 'Q · then click target') : '' },
    { id: 'undo', x: PANEL_X + 192, y, w: 150, h: 52, enabled: !!heroTurn && !!view.canUndo,
      label: '↩ Undo move', sub: 'U' },
    { id: 'wait', x: PANEL_X + 352, y, w: 172, h: 52, enabled: !!heroTurn,
      label: '⏭ Wait / End turn', sub: 'E' },
  ];
}

function drawButton(ctx, btn, hovered) {
  ctx.fillStyle = btn.enabled ? (hovered ? '#3d5a40' : '#2c4431') : '#232b24';
  roundRect(ctx, btn.x, btn.y, btn.w, btn.h, 9); ctx.fill();
  ctx.strokeStyle = btn.enabled ? COLORS.amber : '#3a453b';
  ctx.lineWidth = btn.enabled ? 2 : 1;
  roundRect(ctx, btn.x, btn.y, btn.w, btn.h, 9); ctx.stroke();
  text(ctx, btn.label, btn.x + btn.w / 2, btn.y + 19, 15, btn.enabled ? COLORS.ink : '#7d877a', 'center', '700');
  if (btn.sub) text(ctx, btn.sub, btn.x + btn.w / 2, btn.y + 39, 11.5, COLORS.dim, 'center', '500');
}

function drawPanel(ctx, view, time) {
  const b = view.battle;
  ctx.fillStyle = COLORS.panel;
  roundRect(ctx, PANEL_X, BOARD_Y, PANEL_W, ROWS * TILE, 12); ctx.fill();
  ctx.strokeStyle = COLORS.panelEdge; ctx.lineWidth = 2;
  roundRect(ctx, PANEL_X, BOARD_Y, PANEL_W, ROWS * TILE, 12); ctx.stroke();

  // Turn order ribbon
  text(ctx, 'TURN ORDER  ·  fastest acts first', PANEL_X + 16, BOARD_Y + 20, 14, COLORS.amber, 'left', '800');
  const queue = upcomingQueue(b).slice(0, 8);
  queue.forEach((u, i) => {
    const x = PANEL_X + 16 + i * 64, y = BOARD_Y + 36;
    ctx.fillStyle = i === 0 ? '#4a3a18' : '#242e26';
    roundRect(ctx, x, y, 58, 54, 8); ctx.fill();
    ctx.strokeStyle = i === 0 ? COLORS.amber : (u.side === 'hero' ? COLORS.hero : COLORS.foe);
    ctx.lineWidth = i === 0 ? 3 : 1.6;
    roundRect(ctx, x, y, 58, 54, 8); ctx.stroke();
    drawClassIcon(ctx, u.cls, x + 29, y + 17, 0.72, u.side === 'hero' ? '#7fe8da' : '#ffa07e');
    text(ctx, u.name, x + 29, y + 36, 11, COLORS.ink, 'center', '700');
    text(ctx, `${u.hp} HP`, x + 29, y + 48, 10, COLORS.dim, 'center', '600');
    if (i < queue.length - 1) text(ctx, '›', x + 61, y + 27, 16, COLORS.dim, 'center', '800');
  });

  // Active / inspected unit card
  const unit = view.inspect || activeUnit(b);
  const cardY = BOARD_Y + 104;
  if (unit) {
    const c = CLASSES[unit.cls];
    ctx.fillStyle = unit.side === 'hero' ? '#173b37' : '#3d2115';
    roundRect(ctx, PANEL_X + 16, cardY, PANEL_W - 32, 126, 10); ctx.fill();
    ctx.strokeStyle = unit.side === 'hero' ? COLORS.hero : COLORS.foe; ctx.lineWidth = 2;
    roundRect(ctx, PANEL_X + 16, cardY, PANEL_W - 32, 126, 10); ctx.stroke();
    drawClassIcon(ctx, unit.cls, PANEL_X + 48, cardY + 36, 1.35, '#fff7e8');
    const who = view.inspect && view.inspect.id !== activeUnit(b)?.id ? 'inspecting' : (unit.side === 'hero' ? 'YOUR TURN' : 'ENEMY TURN');
    text(ctx, `${unit.name} — ${c.name}`, PANEL_X + 82, cardY + 24, 21, COLORS.ink, 'left', '800');
    text(ctx, who, PANEL_X + PANEL_W - 30, cardY + 24, 13, unit.side === 'hero' ? COLORS.hero : COLORS.foe, 'right', '800');
    const terr = terrainAt(b, unit.x, unit.y);
    text(ctx, `HP ${unit.hp}/${unit.maxHp}   MOVE ${c.move}   RANGE ${c.minRange}–${c.maxRange}${terr.rangeBonus && c.maxRange > 1 ? '+1 ridge' : ''}   ATK ${c.atk}   DEF ${c.def}${unit.shield ? `+${unit.shield} shield` : ''}   SPD ${c.spd}`,
      PANEL_X + 82, cardY + 50, 14.5, COLORS.ink, 'left', '700');
    text(ctx, `On ${terr.name}${terr.cover ? ` · cover -${terr.cover}% to be hit, +${terr.def} DEF` : ''}`,
      PANEL_X + 24, cardY + 74, 13.5, COLORS.dim, 'left', '600');
    text(ctx, `★ ${c.ability.name}: ${c.ability.text}${unit.cooldown ? ` (cd ${unit.cooldown})` : ''}`,
      PANEL_X + 24, cardY + 96, 14, COLORS.amber, 'left', '700');
    text(ctx, c.blurb, PANEL_X + 24, cardY + 116, 12.5, COLORS.dim, 'left', '500');
  }

  // Forecast / prompt box
  const fy = cardY + 138;
  ctx.fillStyle = '#171f18';
  roundRect(ctx, PANEL_X + 16, fy, PANEL_W - 32, 88, 10); ctx.fill();
  ctx.strokeStyle = '#334233'; ctx.lineWidth = 1.5;
  roundRect(ctx, PANEL_X + 16, fy, PANEL_W - 32, 88, 10); ctx.stroke();
  if (view.forecast) {
    const f = view.forecast;
    text(ctx, `⚔ ${f.attackerName} → ${f.targetName}`, PANEL_X + 30, fy + 20, 16, COLORS.ink, 'left', '800');
    text(ctx, `${f.damage} dmg · ${f.hit}% hit${f.kills ? ' · KILLS!' : ''}`, PANEL_X + 30, fy + 46, 18, f.kills ? COLORS.bad : COLORS.amber, 'left', '800');
    const counter = f.counter ? `Counter: ${f.counter.damage} dmg · ${f.counter.hit}%` : 'No counterattack';
    const cover = f.cover ? ` · ${f.terrainName} cover -${f.cover}%` : '';
    text(ctx, counter + cover, PANEL_X + 30, fy + 72, 14, COLORS.dim, 'left', '600');
    text(ctx, 'click to strike', PANEL_X + PANEL_W - 30, fy + 46, 13, COLORS.dim, 'right', '600');
  } else if (view.healForecast) {
    text(ctx, `✚ Mend ${view.healForecast.targetName}: +${view.healForecast.amount} HP`, PANEL_X + 30, fy + 30, 17, COLORS.good, 'left', '800');
    text(ctx, 'click to heal', PANEL_X + 30, fy + 60, 14, COLORS.dim, 'left', '600');
  } else {
    wrapText(ctx, view.prompt || 'Select a highlighted tile to move, a red-marked foe to attack.', PANEL_X + 30, fy + 24, PANEL_W - 60, 15, COLORS.ink, 21);
  }

  for (const btn of panelButtons(view)) {
    const hov = view.mouse && view.mouse.x >= btn.x && view.mouse.x <= btn.x + btn.w && view.mouse.y >= btn.y && view.mouse.y <= btn.y + btn.h;
    drawButton(ctx, btn, hov);
  }

  // Legend + log
  const ly = 502;
  text(ctx, 'TERRAIN', PANEL_X + 16, ly, 12.5, COLORS.amber, 'left', '800');
  const legend = [['f', 'Pinewood'], ['h', 'Ridge +1 rng'], ['w', 'River'], ['#', 'Wall'], ['l', 'Lava']];
  legend.forEach(([ch, label], i) => {
    const x = PANEL_X + 16 + i * 104;
    ctx.fillStyle = ch === 'f' ? '#2f5d33' : ch === 'h' ? '#9a8a72' : ch === 'w' ? '#2e6f8e' : ch === '#' ? '#6b6f72' : '#3a2a22';
    roundRect(ctx, x, ly + 12, 20, 20, 4); ctx.fill();
    text(ctx, label, x + 25, ly + 23, 11.5, COLORS.dim, 'left', '600');
  });
  const logLines = b.log.slice(-3);
  logLines.forEach((line, i) => {
    text(ctx, `• ${line}`, PANEL_X + 16, ly + 52 + i * 19, 13, i === logLines.length - 1 ? COLORS.ink : COLORS.dim, 'left', '500');
  });
}

// ---------- screens ----------
function drawTopBar(ctx, view) {
  const b = view.battle;
  ctx.fillStyle = '#1a221b';
  ctx.fillRect(0, 0, W, 76);
  ctx.fillStyle = COLORS.amber;
  ctx.fillRect(0, 76, W, 3);
  text(ctx, 'EMBERLINE TACTICS', 24, 30, 30, COLORS.ink, 'left', '900');
  text(ctx, 'grid tactics · initiative turns · cover & ridges · 3-map campaign', 26, 58, 13.5, COLORS.dim, 'left', '600');
  if (b) {
    text(ctx, b.map.title, 700, 28, 19, COLORS.amber, 'center', '800');
    text(ctx, `Round ${b.round}   ·   Foes left ${living(b, 'foe').length}   ·   Heroes ${living(b, 'hero').length}/5   ·   Score ${b.score}`,
      700, 56, 15, COLORS.ink, 'center', '700');
  }
  text(ctx, 'H help · M sound · R restart', W - 24, 30, 13.5, COLORS.dim, 'right', '600');
  text(ctx, view.muted ? 'sound off' : 'sound on', W - 24, 56, 13.5, COLORS.dim, 'right', '600');
}

function drawBattle(ctx, view, time) {
  const b = view.battle;
  // board frame
  ctx.fillStyle = b.map.palette.sky;
  roundRect(ctx, BOARD_X - 8, BOARD_Y - 8, COLS * TILE + 16, ROWS * TILE + 16, 12); ctx.fill();
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) drawTerrainTile(ctx, b, x, y, time);

  const unit = activeUnit(b);
  // movement highlights
  if (view.reachable && unit?.side === 'hero' && !view.animating) {
    for (const rec of view.reachable.values()) {
      if (rec.x === unit.x && rec.y === unit.y) continue;
      const px = BOARD_X + rec.x * TILE, py = BOARD_Y + rec.y * TILE;
      ctx.fillStyle = COLORS.move;
      ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = 'rgba(150,205,255,0.9)'; ctx.lineWidth = 1.6;
      ctx.strokeRect(px + 2.5, py + 2.5, TILE - 5, TILE - 5);
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.beginPath(); ctx.arc(px + TILE / 2, py + TILE / 2, 3.2, 0, Math.PI * 2); ctx.fill();
    }
    // path preview to hovered tile
    if (view.hoverPath && view.hoverPath.length > 1) {
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3.5; ctx.setLineDash([7, 6]);
      ctx.beginPath();
      view.hoverPath.forEach(([x, y], i) => {
        const c = tileCenter(x, y);
        i ? ctx.lineTo(c.px, c.py) : ctx.moveTo(c.px, c.py);
      });
      ctx.stroke(); ctx.setLineDash([]);
    }
  }
  // attack-range ring over the move tiles (red = strike zone from here)
  if (unit && unit.side === 'hero' && view.screen === 'battle' && !view.animating) {
    const r = attackRange(b, unit);
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
      const d = Math.abs(x - unit.x) + Math.abs(y - unit.y);
      if (d >= r.min && d <= r.max) {
        ctx.fillStyle = COLORS.range;
        ctx.fillRect(BOARD_X + x * TILE + 2, BOARD_Y + y * TILE + 2, TILE - 4, TILE - 4);
        ctx.strokeStyle = 'rgba(255,90,70,0.55)'; ctx.lineWidth = 1.4;
        ctx.strokeRect(BOARD_X + x * TILE + 2.5, BOARD_Y + y * TILE + 2.5, TILE - 5, TILE - 5);
      }
    }
  }
  // keyboard cursor / hover tile
  const cursor = view.cursor;
  if (cursor && view.screen === 'battle') {
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.6;
    ctx.strokeRect(BOARD_X + cursor.x * TILE + 1.5, BOARD_Y + cursor.y * TILE + 1.5, TILE - 3, TILE - 3);
  }

  const sorted = living(b).slice().sort((a, c) => a.y - c.y);
  for (const u of sorted) drawUnit(ctx, view, u, time);

  // projectiles + particles + floaters
  for (const p of view.projectiles) {
    ctx.strokeStyle = p.color; ctx.lineWidth = 3.5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 0.05, p.y - p.vy * 0.05); ctx.stroke();
    ctx.fillStyle = '#fff3d6';
    ctx.beginPath(); ctx.arc(p.x, p.y, 4, 0, Math.PI * 2); ctx.fill();
  }
  for (const p of view.particles) {
    ctx.globalAlpha = Math.max(0, p.t);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const f of view.floaters) {
    ctx.globalAlpha = Math.min(1, f.t * 1.6);
    ctx.font = '800 21px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(10,14,11,0.85)';
    ctx.strokeText(f.text, f.x, f.y);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;

  drawPanel(ctx, view, time);

  // objective + controls strip
  ctx.fillStyle = '#1a221b';
  roundRect(ctx, BOARD_X - 8, BOARD_Y + ROWS * TILE + 14, COLS * TILE + 16, 76, 10); ctx.fill();
  wrapText(ctx, `Objective: ${b.map.objective}`, BOARD_X + 6, BOARD_Y + ROWS * TILE + 34, COLS * TILE - 12, 14.5, COLORS.amber, 19);
  text(ctx, 'Click blue tile = move · red foe = attack (forecast first) · ★ ability · Arrows/WASD + Enter · Q ability · E wait · U undo',
    BOARD_X + 6, BOARD_Y + ROWS * TILE + 74, 13, COLORS.dim, 'left', '600');
}

function drawOverlay(ctx, view) {
  ctx.fillStyle = 'rgba(10,14,11,0.84)';
  ctx.fillRect(0, 0, W, H);
  const b = view.battle;
  const cx = W / 2;
  if (view.screen === 'title') {
    text(ctx, 'EMBERLINE', cx, 150, 84, COLORS.ink, 'center', '900');
    text(ctx, 'T A C T I C S', cx, 222, 44, COLORS.amber, 'center', '900');
    text(ctx, 'Five heroes. Three maps. Every unit acts in speed order — plan around the queue.', cx, 272, 19, COLORS.dim, 'center', '600');
    const heroes = ['vanguard', 'lancer', 'archer', 'arcanist', 'mender'];
    heroes.forEach((cls, i) => {
      const x = cx - 240 + i * 120;
      ctx.fillStyle = '#177e74';
      ctx.beginPath(); ctx.arc(x, 340, 34, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#d8fff8'; ctx.lineWidth = 3; ctx.stroke();
      drawClassIcon(ctx, cls, x, 338, 1.6, '#fff7e8');
      text(ctx, CLASSES[cls].name, x, 392, 15, COLORS.ink, 'center', '700');
      text(ctx, `SPD ${CLASSES[cls].spd} · RNG ${CLASSES[cls].minRange}–${CLASSES[cls].maxRange}`, x, 414, 12.5, COLORS.dim, 'center', '600');
    });
    text(ctx, 'Map 1 Ember Ford  →  Map 2 Pinewatch Ruins  →  Map 3 The Ashen Crown (boss)', cx, 466, 17, COLORS.amber, 'center', '700');
    wrapText(ctx, 'Click a blue tile to move, hover a red foe to preview damage / hit% / counter, click to strike. Pinewood cover and ridges change the math. Each hero has one ★ ability on cooldown.',
      cx - 430, 502, 860, 16, COLORS.ink, 23);
    drawButton(ctx, { x: cx - 150, y: 580, w: 300, h: 58, enabled: true, label: '▶  Start campaign', sub: 'Enter' }, false);
  } else if (view.screen === 'help') {
    text(ctx, 'HOW TO PLAY', cx, 120, 40, COLORS.ink, 'center', '900');
    const lines = [
      'Turn order: fastest unit acts first each round — watch the ribbon (top right).',
      'Move: click a blue tile. Forest/ridge cost 2; river, walls and lava block.',
      'Attack: red tiles are your range from here; red corner marks are foes you can hit.',
      'Forecast: hover a foe to see damage, hit chance, cover and the counterattack.',
      'Cover: pinewood -25% to be hit and +2 DEF; ridge -15%, +1 DEF, +1 bow range.',
      'Abilities (Q): Shieldwall taunt, Ember Charge, Piercing Volley, Cinder Nova, Kindle Mend.',
      'Keys: Arrows/WASD cursor · Enter confirm · Q ability · E wait · U undo · R restart · M sound.',
      'Win a map by defeating every foe. Heroes mend 40% between maps; the fallen return at half.',
    ];
    lines.forEach((line, i) => text(ctx, line, cx - 470, 190 + i * 42, 18, COLORS.ink, 'left', '600'));
    text(ctx, 'Press H or click to close', cx, 580, 16, COLORS.amber, 'center', '700');
  } else if (view.screen === 'map-won' || view.screen === 'campaign-won' || view.screen === 'lost') {
    const won = view.screen !== 'lost';
    text(ctx, view.screen === 'campaign-won' ? '★ CAMPAIGN WON ★' : won ? 'MAP WON!' : 'THE LINE BREAKS…',
      cx, 210, 58, won ? COLORS.amber : COLORS.bad, 'center', '900');
    if (won) {
      const stars = view.stars || 1;
      text(ctx, '★'.repeat(stars) + '☆'.repeat(3 - stars), cx, 282, 52, COLORS.amber, 'center', '900');
      text(ctx, `${b.map.title} cleared in ${b.round} rounds · ${b.kills} foes defeated · Score ${view.totalScore}`,
        cx, 340, 20, COLORS.ink, 'center', '700');
      const alive = living(b, 'hero').map((u) => `${u.name} ${u.hp}/${u.maxHp}`).join('   ·   ');
      text(ctx, alive, cx, 382, 17, COLORS.dim, 'center', '600');
      text(ctx, view.screen === 'campaign-won'
        ? 'The Ashen Warden falls. The ember line holds — thanks for playing!'
        : 'Heroes mend 40% on the march. The next map is harder.',
        cx, 428, 17, COLORS.dim, 'center', '600');
    } else {
      text(ctx, `All five heroes fell on ${b.map.title} in round ${b.round}. Score ${view.totalScore}.`, cx, 300, 20, COLORS.ink, 'center', '700');
      text(ctx, 'Tip: hold cover, focus one foe at a time, and mend before the Brute acts.', cx, 346, 17, COLORS.dim, 'center', '600');
    }
    drawButton(ctx, { x: cx - 170, y: 500, w: 340, h: 58, enabled: true,
      label: view.screen === 'map-won' ? '▶  Next map' : '↻  Play again', sub: 'Enter' }, false);
  }
}

export function drawGame(ctx, view, time = 0) {
  ctx.fillStyle = COLORS.bg;
  ctx.fillRect(0, 0, W, H);
  if (view.battle) drawBattle(ctx, view, time);
  drawTopBar(ctx, view);
  if (view.screen !== 'battle') drawOverlay(ctx, view);
}
