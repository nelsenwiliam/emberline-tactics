// Emberline Tactics — original WebAudio sound: tiny synth blips, no audio files.
// A soft plucked-string loop under the battle, thuds for hits, a chime for heals.

let ctx = null;
let muted = false;
let musicTimer = null;

export function toggleMute() {
  muted = !muted;
  if (muted && musicTimer) { clearInterval(musicTimer); musicTimer = null; }
  if (!muted) startMusic();
  return muted;
}

function ensureCtx() {
  if (!ctx) {
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { ctx = null; }
  }
  if (ctx && ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur = 0.15, type = 'sine', gain = 0.08, slideTo = null) {
  if (muted) return;
  const ac = ensureCtx();
  if (!ac) return;
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, ac.currentTime);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ac.currentTime + dur);
  g.gain.setValueAtTime(gain, ac.currentTime);
  g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur);
  osc.connect(g).connect(ac.destination);
  osc.start();
  osc.stop(ac.currentTime + dur);
}

export const sfx = {
  select: () => tone(660, 0.07, 'triangle', 0.05),
  move: () => tone(330, 0.1, 'sine', 0.04, 440),
  hit: () => { tone(140, 0.18, 'square', 0.07, 70); tone(880, 0.06, 'sawtooth', 0.03, 440); },
  miss: () => tone(520, 0.14, 'sine', 0.04, 260),
  heal: () => { tone(523, 0.16, 'sine', 0.06); setTimeout(() => tone(784, 0.2, 'sine', 0.06), 90); },
  death: () => tone(220, 0.4, 'triangle', 0.08, 55),
  ability: () => tone(440, 0.22, 'triangle', 0.07, 990),
  win: () => [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.3, 'triangle', 0.07), i * 140)),
  lose: () => [392, 330, 262, 196].forEach((f, i) => setTimeout(() => tone(f, 0.34, 'triangle', 0.07), i * 170)),
};

// A slow ember-camp arpeggio (A minor pentatonic), generated live.
const NOTES = [220, 261.6, 329.6, 392, 329.6, 261.6, 196, 261.6];
let noteIndex = 0;
export function startMusic() {
  if (muted || musicTimer) return;
  musicTimer = setInterval(() => {
    tone(NOTES[noteIndex % NOTES.length], 0.9, 'triangle', 0.022);
    if (noteIndex % 4 === 0) tone(NOTES[noteIndex % NOTES.length] / 2, 1.6, 'sine', 0.03);
    noteIndex++;
  }, 620);
}
