// Emberline Tactics — data: terrain, unit classes, and the three campaign maps.
// Everything here is original: names, classes, maps, and numbers were made for this game.

export const COLS = 12;
export const ROWS = 9;

// cost: movement points to enter. cover: hit-chance penalty for attackers shooting in.
// def: extra defence while standing here. rangeBonus: +attack range from high ground.
export const TERRAIN = {
  '.': { name: 'Embergrass', cost: 1, cover: 0, def: 0, rangeBonus: 0 },
  'f': { name: 'Pinewood', cost: 2, cover: 25, def: 2, rangeBonus: 0 },
  'h': { name: 'High ridge', cost: 2, cover: 15, def: 1, rangeBonus: 1 },
  'w': { name: 'River', cost: Infinity, cover: 0, def: 0, rangeBonus: 0 },
  '#': { name: 'Ruined wall', cost: Infinity, cover: 0, def: 0, rangeBonus: 0 },
  'b': { name: 'Stone bridge', cost: 1, cover: 0, def: 0, rangeBonus: 0 },
  'l': { name: 'Lava crack', cost: Infinity, cover: 0, def: 0, rangeBonus: 0 },
  's': { name: 'Ash sand', cost: 1, cover: 0, def: 0, rangeBonus: 0 },
};

// glyph: the silhouette letter drawn on the token. ability: one special per class,
// on a cooldown, so positioning and timing combine (shield the choke, volley the
// covered archer, nova the packed brutes, mend before the boss acts).
export const CLASSES = {
  vanguard: { name: 'Vanguard', glyph: 'V', hp: 32, move: 4, minRange: 1, maxRange: 1, atk: 9, def: 3, spd: 5,
    ability: { name: 'Shieldwall', cd: 3, text: '+5 DEF and taunt until next turn' },
    blurb: 'Front-line wall. Holds bridges and doors.' },
  lancer: { name: 'Lancer', glyph: 'L', hp: 25, move: 6, minRange: 1, maxRange: 2, atk: 8, def: 2, spd: 8,
    ability: { name: 'Ember Charge', cd: 2, text: '+5 damage if you moved 3+ tiles' },
    blurb: 'Fast spear. Strikes from two tiles, charges hard.' },
  archer: { name: 'Archer', glyph: 'A', hp: 20, move: 4, minRange: 2, maxRange: 3, atk: 9, def: 1, spd: 7,
    ability: { name: 'Piercing Volley', cd: 3, text: 'Ignores cover and terrain defence' },
    blurb: 'Long bow. Deadly from a ridge, helpless up close.' },
  arcanist: { name: 'Arcanist', glyph: 'R', hp: 21, move: 4, minRange: 1, maxRange: 2, atk: 10, def: 0, spd: 6,
    ability: { name: 'Cinder Nova', cd: 3, text: 'Splashes 4 damage to foes beside target' },
    blurb: 'Glass cannon. Punishes enemies that bunch up.' },
  mender: { name: 'Mender', glyph: 'M', hp: 21, move: 5, minRange: 1, maxRange: 2, atk: 4, def: 1, spd: 7,
    ability: { name: 'Kindle Mend', cd: 0, text: 'Heal an ally for 10 instead of attacking' },
    blurb: 'Healer. Keeps the line standing; weak alone.' },
  brute: { name: 'Cinder Brute', glyph: 'B', hp: 34, move: 3, minRange: 1, maxRange: 1, atk: 10, def: 2, spd: 4,
    ability: { name: 'Slam', cd: 3, text: 'Splashes 3 damage around the target' },
    blurb: 'Slow, huge, hits like a falling gate.' },
  skirmisher: { name: 'Ash Skirmisher', glyph: 'S', hp: 20, move: 6, minRange: 1, maxRange: 1, atk: 7, def: 1, spd: 9,
    ability: { name: 'Hamstring', cd: 3, text: 'Target loses 2 MOVE next turn' },
    blurb: 'Fast knife. Runs around your wall to stab the back line.' },
  spitter: { name: 'Bile Spitter', glyph: 'P', hp: 18, move: 4, minRange: 2, maxRange: 3, atk: 7, def: 0, spd: 6,
    ability: { name: 'Acid Glob', cd: 3, text: 'Burns the target for 3 a round' },
    blurb: 'Spits burning bile over the front line.' },
  hexer: { name: 'Hexer', glyph: 'H', hp: 18, move: 4, minRange: 1, maxRange: 2, atk: 9, def: 0, spd: 7,
    ability: { name: 'Hex Nova', cd: 3, text: 'Splashes 4 damage beside the target' },
    blurb: 'Curses that splash. Do not stand together.' },
  warden: { name: 'The Ashen Warden', glyph: 'W', hp: 44, move: 3, minRange: 1, maxRange: 2, atk: 11, def: 3, spd: 5,
    ability: { name: 'Crown Slam', cd: 2, text: 'Splashes 5 damage around the target' },
    blurb: 'Boss of the Ashen Crown. Armour like a kiln door.' },
};

const HEROES = [
  { cls: 'vanguard', name: 'Bram' },
  { cls: 'lancer', name: 'Sella' },
  { cls: 'archer', name: 'Tova' },
  { cls: 'arcanist', name: 'Ilya' },
  { cls: 'mender', name: 'Noor' },
];

// Terrain rows are 12 wide, 9 tall. Heroes deploy left, foes right (or as placed).
export const MAPS = [
  {
    id: 'ember-ford',
    title: 'Map 1 · Ember Ford',
    objective: 'Defeat all 5 raiders. Hold the bridge — the river funnels them to Bram.',
    palette: { a: '#7fa653', b: '#74984b', edge: '#4c6b31', sky: '#20301c' },
    rows: [
      '..f...ww..f.',
      '.f....ww....',
      '....h.ww..f.',
      '..f...bb....',
      '......bb..h.',
      '.h....ww....',
      '....f.ww..f.',
      '..f...ww....',
      '......ww..f.',
    ],
    heroes: [[1, 4], [2, 6], [0, 2], [1, 7], [0, 5]],
    foes: [
      { cls: 'brute', name: 'Ghor', x: 8, y: 4 },
      { cls: 'skirmisher', name: 'Vex', x: 9, y: 2 },
      { cls: 'spitter', name: 'Maw', x: 10, y: 5 },
      { cls: 'brute', name: 'Dun', x: 9, y: 7 },
      { cls: 'skirmisher', name: 'Rill', x: 10, y: 1 },
    ],
  },
  {
    id: 'pinewatch-ruins',
    title: 'Map 2 · Pinewatch Ruins',
    objective: 'Defeat all 6 raiders. Pinewood cover (-25% to be hit) beats raw armour.',
    palette: { a: '#6d9455', b: '#62884c', edge: '#3f5c2e', sky: '#1c2b1a' },
    rows: [
      '.ff..#....f.',
      '.f...#..f...',
      '....f...##..',
      '..h....f....',
      '....##....h.',
      '.f..##..f...',
      '....f....#..',
      '..f...#.....',
      '.h....#..ff.',
    ],
    heroes: [[1, 4], [2, 2], [0, 6], [1, 7], [0, 3]],
    foes: [
      { cls: 'brute', name: 'Ghor', x: 8, y: 4 },
      { cls: 'hexer', name: 'Ysra', x: 10, y: 3 },
      { cls: 'skirmisher', name: 'Vex', x: 9, y: 1 },
      { cls: 'spitter', name: 'Maw', x: 10, y: 6 },
      { cls: 'brute', name: 'Dun', x: 8, y: 7 },
      { cls: 'skirmisher', name: 'Rill', x: 7, y: 2 },
    ],
  },
  {
    id: 'ashen-crown',
    title: 'Map 3 · The Ashen Crown',
    objective: 'Defeat the Ashen Warden and his 6 guards. Lava cracks split the arena.',
    palette: { a: '#8a6a4e', b: '#7d6046', edge: '#543d2a', sky: '#2b1d14' },
    rows: [
      'ss..l....ss.',
      '.s..l..h....',
      '..f.ll...f..',
      '....l..##...',
      '.h......W...'.replace('W', '.'),
      '....l..##...',
      '..f.ll...f..',
      '.s..l.......',
      'ss..l....ss.',
    ],
    heroes: [[1, 4], [2, 6], [0, 2], [1, 7], [0, 5]],
    foes: [
      { cls: 'warden', name: 'Warden', x: 9, y: 4 },
      { cls: 'brute', name: 'Ghor', x: 8, y: 2 },
      { cls: 'brute', name: 'Dun', x: 8, y: 6 },
      { cls: 'hexer', name: 'Ysra', x: 10, y: 1 },
      { cls: 'spitter', name: 'Maw', x: 10, y: 7 },
      { cls: 'skirmisher', name: 'Vex', x: 7, y: 4 },
      { cls: 'skirmisher', name: 'Rill', x: 10, y: 4 },
    ],
  },
];

export function heroRoster() {
  return HEROES.map((h) => ({ ...h }));
}
