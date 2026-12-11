'use strict';
// ============================================================
//  SOUND & MUSIC (Round 4b) — everything is synthesised with Web Audio: no sound files.
//  Music is generative: each age has its own scale, instruments and tempo, and it turns darker in wartime.
//  Browsers only allow sound after the first click or key press, so audio starts then (music is on by default).
// ============================================================
const AUD = {
  ctx: null, bus: null, ready: false, muted: false,
  on: { music: true, sfx: true }, vol: { music: 0.5, sfx: 0.7 },
  last: {}, voices: 0, notes: 0, sfxN: 0, seq: null, timer: 0,
};
(function loadAudioPrefs() {
  try { const p = JSON.parse(localStorage.getItem('genesis.audio') || 'null'); if (p) { Object.assign(AUD.on, p.on || {}); Object.assign(AUD.vol, p.vol || {}); AUD.muted = !!p.muted; } } catch (e) { }
})();
function saveAudioPrefs() { try { localStorage.setItem('genesis.audio', JSON.stringify({ on: AUD.on, vol: AUD.vol, muted: AUD.muted })); } catch (e) { } }

// ---------- graph ----------
function makeImpulse(ac, secs, decay) {
  const n = Math.floor(ac.sampleRate * secs), b = ac.createBuffer(2, n, ac.sampleRate);
  for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); let s = 12345 + ch * 999; for (let i = 0; i < n; i++) { s = (s * 16807) % 2147483647; d[i] = (s / 2147483647 * 2 - 1) * Math.pow(1 - i / n, decay); } }
  return b;
}
function buildBus(ac) {
  const master = ac.createGain(), comp = ac.createDynamicsCompressor();
  comp.threshold.value = -14; comp.knee.value = 10; comp.ratio.value = 4; comp.attack.value = 0.01; comp.release.value = 0.25;
  master.connect(comp); comp.connect(ac.destination);
  const rev = ac.createConvolver(); rev.buffer = makeImpulse(ac, 2.8, 2.6);
  const revOut = ac.createGain(); revOut.gain.value = 0.32; rev.connect(revOut); revOut.connect(master);
  const music = ac.createGain(), sfx = ac.createGain(), mSend = ac.createGain(), sSend = ac.createGain();
  mSend.gain.value = 0.55; sSend.gain.value = 0.22;
  music.connect(master); music.connect(mSend); mSend.connect(rev);
  sfx.connect(master); sfx.connect(sSend); sSend.connect(rev);
  let nb = null; // shared white noise
  const noise = () => { if (nb) return nb; const n = ac.sampleRate * 2; nb = ac.createBuffer(1, n, ac.sampleRate); const d = nb.getChannelData(0); let s = 777; for (let i = 0; i < n; i++) { s = (s * 16807) % 2147483647; d[i] = s / 2147483647 * 2 - 1; } return nb; };
  return { ac, master, music, sfx, rev, noise };
}
function applyVolumes() {
  if (!AUD.bus) return; const t = AUD.ctx.currentTime;
  AUD.bus.music.gain.setTargetAtTime(AUD.muted || !AUD.on.music ? 0 : AUD.vol.music * 0.9, t, 0.2);
  AUD.bus.sfx.gain.setTargetAtTime(AUD.muted || !AUD.on.sfx ? 0 : AUD.vol.sfx, t, 0.05);
}
function audioUnlock() {
  if (AUD.ready) { if (AUD.ctx.state === 'suspended' && !document.hidden) AUD.ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
  try { AUD.ctx = new AC(); } catch (e) { return; }
  AUD.bus = buildBus(AUD.ctx); AUD.ready = true; applyVolumes();
  if (AUD.ctx.state === 'suspended') AUD.ctx.resume();
  AUD.seq = newSeq(); AUD.seq.t = AUD.ctx.currentTime + 0.3; AUD.seq.gapUntil = AUD.ctx.currentTime + 1.5;
  AUD.timer = setInterval(musicPump, 120);
  document.addEventListener('visibilitychange', () => { if (!AUD.ctx) return; if (document.hidden) AUD.ctx.suspend(); else AUD.ctx.resume(); });
}
window.addEventListener('pointerdown', audioUnlock, true);
window.addEventListener('keydown', audioUnlock, true);

// ---------- instruments: each takes (bus, out, t, …) so they also work in an OfflineAudioContext ----------
const ENV0 = 0.0001;
function env(g, t, a, peak, dur) { g.gain.setValueAtTime(ENV0, t); g.gain.exponentialRampToValueAtTime(Math.max(ENV0 * 2, peak), t + a); g.gain.exponentialRampToValueAtTime(ENV0, t + a + dur); }
function osc(ac, type, f, t, end, out, detune = 0) { const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); o.detune.value = detune; o.connect(out); o.start(t); o.stop(end + 0.05); return o; }
function track(n, end, ac) { AUD.voices += n; const ms = Math.max(0, (end - ac.currentTime) * 1000) + 80; setTimeout(() => { AUD.voices -= n; }, ms); }
function pluck(b, out, t, f, dur, vol, bright = 1) {
  const ac = b.ac, g = ac.createGain(), lp = ac.createBiquadFilter(); lp.type = 'lowpass';
  lp.frequency.setValueAtTime(Math.min(12000, f * 10 * bright), t); lp.frequency.exponentialRampToValueAtTime(Math.max(200, f * 1.5), t + dur * 0.8); lp.Q.value = 1.5;
  env(g, t, 0.004, vol, dur); lp.connect(g); g.connect(out);
  osc(ac, 'triangle', f, t, t + dur, lp); osc(ac, 'sawtooth', f, t, t + dur, lp, 4); if (AUD.ctx === ac) track(1, t + dur, ac);
}
function bellNote(b, out, t, f, dur, vol) { // soft FM electric piano / bell
  const ac = b.ac, car = ac.createOscillator(), mod = ac.createOscillator(), mg = ac.createGain(), g = ac.createGain();
  car.frequency.value = f; mod.frequency.value = f * 2; mg.gain.setValueAtTime(f * 1.6, t); mg.gain.exponentialRampToValueAtTime(f * 0.05, t + dur * 0.6);
  mod.connect(mg); mg.connect(car.frequency); car.connect(g); env(g, t, 0.006, vol, dur); g.connect(out);
  car.start(t); mod.start(t); car.stop(t + dur + 0.1); mod.stop(t + dur + 0.1); if (AUD.ctx === ac) track(1, t + dur, ac);
}
function flute(b, out, t, f, dur, vol) {
  const ac = b.ac, g = ac.createGain(), o = ac.createOscillator(), lfo = ac.createOscillator(), lg = ac.createGain();
  o.type = 'sine'; o.frequency.value = f; lfo.frequency.value = 5.2; lg.gain.value = f * 0.006; lfo.connect(lg); lg.connect(o.frequency);
  const o2 = ac.createOscillator(); o2.type = 'triangle'; o2.frequency.value = f * 2; const g2 = ac.createGain(); g2.gain.value = 0.12; o2.connect(g2); g2.connect(g);
  g.gain.setValueAtTime(ENV0, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.09); g.gain.setValueAtTime(vol, t + Math.max(0.1, dur - 0.15)); g.gain.exponentialRampToValueAtTime(ENV0, t + dur + 0.25);
  o.connect(g); g.connect(out); for (const x of [o, lfo, o2]) { x.start(t); x.stop(t + dur + 0.3); } if (AUD.ctx === ac) track(1, t + dur, ac);
}
function pad(b, out, t, fs, dur, vol, bright = 900) {
  const ac = b.ac, g = ac.createGain(), lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = bright; lp.connect(g); g.connect(out);
  const a = Math.min(1.4, dur * 0.4);
  g.gain.setValueAtTime(ENV0, t); g.gain.exponentialRampToValueAtTime(vol, t + a); g.gain.setValueAtTime(vol, t + dur - 0.2); g.gain.exponentialRampToValueAtTime(ENV0, t + dur + 1.4);
  for (const f of fs) { osc(ac, 'sawtooth', f, t, t + dur + 1.5, lp, -7); osc(ac, 'sawtooth', f, t, t + dur + 1.5, lp, 7); }
  if (AUD.ctx === ac) track(fs.length * 2, t + dur + 1.5, ac);
}
function bassNote(b, out, t, f, dur, vol) { const ac = b.ac, g = ac.createGain(); env(g, t, 0.02, vol, dur); g.connect(out); osc(ac, 'sine', f, t, t + dur, g); const g2 = ac.createGain(); g2.gain.value = 0.3; g2.connect(g); osc(ac, 'triangle', f * 2, t, t + dur, g2); if (AUD.ctx === ac) track(1, t + dur, ac); }
function noiseHit(b, out, t, dur, vol, type, f, q = 1, f2) {
  const ac = b.ac, s = ac.createBufferSource(); s.buffer = b.noise(); s.loop = true;
  const fl = ac.createBiquadFilter(); fl.type = type; fl.frequency.setValueAtTime(f, t); if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + dur); fl.Q.value = q;
  const g = ac.createGain(); env(g, t, Math.min(0.01, dur * 0.2), vol, dur); s.connect(fl); fl.connect(g); g.connect(out);
  s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.05); if (AUD.ctx === ac) track(1, t + dur, ac); return g;
}
function drum(b, out, t, kind, vol) {
  const ac = b.ac;
  if (kind === 'tick') { noiseHit(b, out, t, 0.05, vol * 0.5, 'highpass', 6000); return; }
  const g = ac.createGain(), o = ac.createOscillator(); o.type = 'sine';
  const [f0, f1, d] = kind === 'low' ? [110, 42, 0.45] : kind === 'boom' ? [70, 28, 1.2] : [230, 120, 0.22];
  o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + d * 0.7); env(g, t, 0.003, vol, d); o.connect(g); g.connect(out); o.start(t); o.stop(t + d + 0.1);
  if (kind === 'hand') noiseHit(b, out, t, 0.08, vol * 0.35, 'bandpass', 1800, 1.2);
  if (kind === 'boom') noiseHit(b, out, t, 0.9, vol * 0.6, 'lowpass', 900, 0.7, 120);
  if (AUD.ctx === ac) track(1, t + d, ac);
}
function brass(b, out, t, f, dur, vol) {
  const ac = b.ac, g = ac.createGain(), lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(f * 1.5, t); lp.frequency.linearRampToValueAtTime(f * 5, t + 0.12); lp.frequency.linearRampToValueAtTime(f * 2.5, t + dur);
  g.gain.setValueAtTime(ENV0, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.06); g.gain.setValueAtTime(vol * 0.8, t + dur - 0.05); g.gain.exponentialRampToValueAtTime(ENV0, t + dur + 0.35);
  lp.connect(g); g.connect(out); osc(ac, 'sawtooth', f, t, t + dur + 0.4, lp, -5); osc(ac, 'sawtooth', f, t, t + dur + 0.4, lp, 5); if (AUD.ctx === ac) track(2, t + dur, ac);
}

// ---------- music ----------
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
// one style per stretch of history: scale, root (MIDI), tempo, and the instruments it uses
const MSTYLES = [
  { n: 'Ancient', eras: [0, 1], scale: [0, 3, 5, 7, 10], root: 50, bpm: 64, lead: 'pluck', chords: false, drum: 'hand', padBright: 650 },
  { n: 'Classical', eras: [2, 3], scale: [0, 2, 3, 5, 7, 9, 10], root: 52, bpm: 70, lead: 'flute', arp: 'pluck', chords: true, drum: 'hand', padBright: 800 },
  { n: 'Medieval & Renaissance', eras: [4, 5], scale: [0, 2, 4, 5, 7, 9, 10], root: 55, bpm: 76, lead: 'flute', arp: 'harpsi', chords: true, drum: 'low', padBright: 1000 },
  { n: 'Industrial & Modern', eras: [6, 7, 8], scale: [0, 2, 4, 6, 7, 9, 11], root: 48, bpm: 82, lead: 'bell', arp: 'bell', chords: true, drum: 'tick', bass: true, padBright: 1300 },
];
const WAR_SCALE = [0, 2, 3, 5, 7, 8, 10], WAR_PENTA = [0, 1, 5, 7, 8];
const PROGS = [[0, 5, 3, 4], [0, 3, 4, 0], [0, 6, 5, 4], [0, 4, 5, 3], [5, 3, 0, 4]];
function musicEra() {
  if (!G || !G.civs) return 0;
  const p = G.patron >= 0 ? G.civs[G.patron] : null; if (p && p.alive) return p.era || 0;
  let e = 0; for (const c of G.civs) if (c.alive && !c.horde) e = Math.max(e, c.era || 0); return e;
}
function musicWar() {
  if (!G || !G.civs) return false;
  const p = G.patron >= 0 ? G.civs[G.patron] : null;
  if (p && p.alive) return !!p._atWar;
  return false;
}
function styleFor(era) { return MSTYLES.find(s => s.eras.includes(era)) || MSTYLES[MSTYLES.length - 1]; }
function newSeq() { return { t: 0, step: 0, bar: 0, prog: PROGS[0], piece: 0, pieceBars: 24, gapUntil: 0, deg: 2, notes: 0, st: null, war: false, rng: 1 + Math.floor(Math.random() * 1e6) }; }
function srand(q) { q.rng = (q.rng * 16807) % 2147483647; return q.rng / 2147483647; }
// schedule one eighth-note step of music at time t on bus b (works on live and offline contexts)
function musicStep(b, q, t, era, war) {
  if (q.step === 0 && q.bar === 0) { // a new piece: pick its style, mood and progression
    q.st = styleFor(era); q.war = war; q.prog = PROGS[Math.floor(srand(q) * PROGS.length)]; q.pieceBars = 20 + Math.floor(srand(q) * 12); q.deg = 2;
  }
  const S = q.st, out = b.music, war2 = q.war;
  const scale = war2 ? (S.scale.length === 5 ? WAR_PENTA : WAR_SCALE) : S.scale, L = scale.length;
  const root = S.root + (war2 ? -2 : 0);
  const note = (deg, oct = 0) => { const o = Math.floor(deg / L), d = ((deg % L) + L) % L; return mtof(root + 12 * (o + oct) + scale[d]); };
  const chordDeg = S.chords ? q.prog[Math.floor(q.bar / 2) % 4] : [0, 0, 3, 2][Math.floor(q.bar / 2) % 4];
  const s = q.step, strong = s === 0 || s === 4, rest = q.bar % 8 === 7 && s >= 4; // breathe at the end of each phrase
  // harmony: pad (and bass) at the start of every two bars
  if (s === 0 && q.bar % 2 === 0) {
    const dur = 16 * 60 / ((S.bpm + (war2 ? 8 : 0)) * 2) - 0.1;
    const fs = S.chords ? [note(chordDeg, -1), note(chordDeg + 2, -1), note(chordDeg + 4, -1)] : [note(0, -1), note(0, -1) * 1.5];
    pad(b, out, t, fs, dur, war2 ? 0.05 : 0.04, S.padBright); q.notes = (q.notes || 0) + 1;
    if (S.bass || war2) bassNote(b, out, t, note(chordDeg, -2), dur * 0.5, 0.16);
  }
  // arpeggio
  if (S.arp && !rest && (s % 2 === 0 || S.arp === 'harpsi')) {
    const k = [0, 2, 4, 2, 0, 2, 4, 7][s], f = note(chordDeg + k, 0);
    if (srand(q) < (S.arp === 'harpsi' ? 0.55 : 0.7)) { if (S.arp === 'bell') bellNote(b, out, t, f, 0.9, 0.05); else pluck(b, out, t, f, S.arp === 'harpsi' ? 0.5 : 1.1, S.arp === 'harpsi' ? 0.045 : 0.06, S.arp === 'harpsi' ? 1.6 : 0.9); q.notes++; }
  }
  // melody: a wandering line that prefers chord tones on strong beats
  if (!rest && srand(q) < (strong ? 0.6 : 0.3) && q.bar % 8 < 6) {
    const step = [-2, -1, -1, 0, 1, 1, 2][Math.floor(srand(q) * 7)]; q.deg = clamp(q.deg + step, -1, L + 4);
    if (strong && S.chords) { const ct = [chordDeg, chordDeg + 2, chordDeg + 4, chordDeg + L]; q.deg = ct.reduce((a, c) => Math.abs(c - q.deg) < Math.abs(a - q.deg) ? c : a, ct[0]); }
    const f = note(q.deg, 1), len = (strong ? 2 + Math.floor(srand(q) * 3) : 1) * 60 / ((S.bpm + (war2 ? 8 : 0)) * 2);
    if (S.lead === 'flute') flute(b, out, t, f, len, 0.07); else if (S.lead === 'bell') bellNote(b, out, t, f, len + 0.6, 0.07); else pluck(b, out, t, f, len + 0.8, 0.09, 1.2);
    q.notes++;
  }
  // percussion: sparse in peace, a steady march in war
  if (war2) { if (s === 0 || s === 4) drum(b, out, t, 'low', 0.32); if (s === 6 && srand(q) < 0.6) drum(b, out, t, 'hand', 0.18); }
  else if (S.drum === 'hand') { if (s === 0) drum(b, out, t, 'hand', 0.16); if (s === 5 && srand(q) < 0.4) drum(b, out, t, 'hand', 0.1); }
  else if (S.drum === 'low') { if (s === 0 && q.bar % 2 === 0) drum(b, out, t, 'low', 0.16); }
  else if (S.drum === 'tick') { if (s % 2 === 1) drum(b, out, t, 'tick', 0.08); }
  // advance
  const dt = 60 / ((S.bpm + (war2 ? 8 : 0)) * 2);
  q.step++; if (q.step === 8) { q.step = 0; q.bar++; if (q.bar >= q.pieceBars) { q.bar = 0; q.piece++; return { dt, end: true }; } }
  return { dt, end: false };
}
function musicPump() {
  if (!AUD.ready || AUD.ctx.state !== 'running') return;
  const ac = AUD.ctx, q = AUD.seq, now = ac.currentTime;
  if (!AUD.on.music || AUD.muted) { q.t = Math.max(q.t, now + 0.2); return; }
  if (now < q.gapUntil) { q.t = q.gapUntil; return; }
  if (q.t < now) q.t = now + 0.05; // after a stall, never schedule in the past
  const era = musicEra(), war = musicWar();
  // a change of mood (war breaks out / peace) ends the piece at the next bar
  if (q.st && q.step === 0 && q.bar > 0 && war !== q.war) { q.bar = 0; q.gapUntil = q.t + 2.5; return; }
  while (q.t < now + 0.45) {
    const r = musicStep(AUD.bus, q, q.t, era, war); q.t += r.dt;
    if (r.end) { q.gapUntil = q.t + 10 + Math.random() * 14; break; } // silence between pieces, so it never gets tiring
  }
}
function musicInfo() { const q = AUD.seq; return q && q.st ? `${q.st.n}${q.war ? ' · war' : ''}` : '—'; }

// ---------- sound effects ----------
// throttle: one sound of a kind per `gap` seconds; never more than ~90 voices at once
function sfxOK(name, gap) {
  if (!AUD.ready || AUD.muted || !AUD.on.sfx || AUD.ctx.state !== 'running') return false;
  const now = AUD.ctx.currentTime; if (now - (AUD.last[name] || -9) < gap) return false;
  if (AUD.voices > 90) return false;
  AUD.last[name] = now; AUD.sfxN++; return true;
}
// a panner + gain for a place on the map (louder when zoomed in and near the middle of the screen)
function sfxOut(x, y, base = 1) {
  const ac = AUD.ctx, g = ac.createGain(); let pan = 0, k = base;
  if (x != null && typeof w2s === 'function') {
    const [sx] = w2s(x + 0.5, y + 0.5), mid = (R.view.l + R.view.r) / 2, half = Math.max(200, (R.view.r - R.view.l) / 2);
    pan = clamp((sx - mid) / half, -1, 1) * 0.7;
  }
  g.gain.value = k;
  if (ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = pan; g.connect(p); p.connect(AUD.bus.sfx); } else g.connect(AUD.bus.sfx);
  return g;
}
const SFX = {
  click(b, o, t) { drum(b, o, t, 'tick', 0.5); pluck(b, o, t, 1320, 0.08, 0.05, 2); },
  select(b, o, t) { pluck(b, o, t, 880, 0.15, 0.06, 1.5); pluck(b, o, t + 0.05, 1320, 0.2, 0.05, 1.5); },
  sword(b, o, t, age) {
    if (age >= 6) { drum(b, o, t, 'boom', 0.35); for (let k = 0; k < 3; k++) noiseHit(b, o, t + 0.1 + k * 0.07 + Math.random() * 0.05, 0.05, 0.25, 'bandpass', 1500, 2); }
    else if (age >= 4) { for (let k = 0; k < 4; k++) { const tt = t + k * 0.09 + Math.random() * 0.06; noiseHit(b, o, tt, 0.07, 0.35, 'lowpass', 2500, 0.7); drum(b, o, tt, 'hand', 0.12); } }
    else for (let k = 0; k < 3; k++) { const tt = t + k * 0.13 + Math.random() * 0.05, f = 2400 + Math.random() * 1600; noiseHit(b, o, tt, 0.06, 0.28, 'bandpass', f, 8); bellNote(b, o, tt, f * 0.5, 0.25, 0.03); }
  },
  found(b, o, t) { bellNote(b, o, t, 659, 1.0, 0.07); bellNote(b, o, t + 0.12, 831, 1.0, 0.06); },
  capture(b, o, t) { brass(b, o, t, 147, 0.5, 0.12); drum(b, o, t, 'low', 0.3); },
  horn(b, o, t) { brass(b, o, t, 110, 0.5, 0.14); brass(b, o, t + 0.55, 147, 0.9, 0.14); drum(b, o, t, 'low', 0.3); drum(b, o, t + 0.55, 'low', 0.3); },
  peace(b, o, t) { [523, 659, 784].forEach((f, k) => bellNote(b, o, t + k * 0.16, f, 1.4, 0.06)); },
  fanfare(b, o, t) { [[262, 0], [330, 0.18], [392, 0.36], [523, 0.54]].forEach(([f, d]) => brass(b, o, t + d, f, d === 0.54 ? 0.9 : 0.16, 0.1)); drum(b, o, t + 0.54, 'low', 0.3); },
  wonder(b, o, t) { [392, 494, 587, 784, 988].forEach((f, k) => bellNote(b, o, t + k * 0.09, f, 1.6, 0.05)); pad(b, o, t, [196, 247, 294], 1.6, 0.05, 1600); },
  revolt(b, o, t) { noiseHit(b, o, t, 1.4, 0.18, 'bandpass', 500, 0.8, 900); drum(b, o, t, 'low', 0.25); drum(b, o, t + 0.3, 'low', 0.2); },
  shimmer(b, o, t) { for (let k = 0; k < 7; k++) pluck(b, o, t + k * 0.05, 1046 * Math.pow(2, [0, 4, 7, 12, 16, 19, 24][k] / 12), 0.6, 0.035, 2); noiseHit(b, o, t, 0.8, 0.05, 'highpass', 7000); },
  gold(b, o, t) { for (let k = 0; k < 5; k++) bellNote(b, o, t + k * 0.06, 1568 + k * 210, 0.5, 0.04); },
  faith(b, o, t) { pad(b, o, t, [262, 330, 392, 523], 1.8, 0.05, 2200); },
  thunder(b, o, t) { noiseHit(b, o, t, 0.12, 0.6, 'highpass', 2000); noiseHit(b, o, t + 0.05, 2.2, 0.45, 'lowpass', 600, 0.7, 80); drum(b, o, t + 0.04, 'boom', 0.3); },
  whoosh(b, o, t) { noiseHit(b, o, t, 1.1, 0.3, 'bandpass', 3000, 1.2, 300); },
  impact(b, o, t) { drum(b, o, t, 'boom', 0.7); noiseHit(b, o, t, 2.5, 0.45, 'lowpass', 1200, 0.6, 60); },
  quake(b, o, t) { const g = noiseHit(b, o, t, 2.6, 0.5, 'lowpass', 140, 0.8, 50); drum(b, o, t, 'boom', 0.4); drum(b, o, t + 0.8, 'boom', 0.25); },
  volcano(b, o, t) { drum(b, o, t, 'boom', 0.6); noiseHit(b, o, t, 3, 0.4, 'lowpass', 400, 0.7, 70); for (let k = 0; k < 8; k++) noiseHit(b, o, t + 0.4 + k * 0.2 + Math.random() * 0.1, 0.04, 0.12, 'highpass', 3000); },
  flood(b, o, t) { noiseHit(b, o, t, 2.4, 0.3, 'bandpass', 400, 0.6, 1400); },
  fire(b, o, t) { for (let k = 0; k < 12; k++) noiseHit(b, o, t + Math.random() * 1.2, 0.03, 0.14, 'highpass', 2500 + Math.random() * 3000); noiseHit(b, o, t, 1.4, 0.12, 'lowpass', 500); },
  wind(b, o, t) { noiseHit(b, o, t, 2.4, 0.16, 'bandpass', 700, 3, 1400); },
  plague(b, o, t) { pad(b, o, t, [110, 116.5, 164.8], 1.8, 0.06, 500); },
  bomb(b, o, t) { for (let k = 0; k < 4; k++) drum(b, o, t + k * 0.18 + Math.random() * 0.08, 'boom', 0.3); },
  nuke(b, o, t) { noiseHit(b, o, t, 0.3, 0.5, 'highpass', 1500); drum(b, o, t, 'boom', 0.6); noiseHit(b, o, t + 0.1, 6, 0.5, 'lowpass', 900, 0.5, 40); drum(b, o, t + 0.6, 'boom', 0.4); },
  crumble(b, o, t) { for (let k = 0; k < 6; k++) noiseHit(b, o, t + k * 0.12 + Math.random() * 0.06, 0.15, 0.2, 'lowpass', 900); drum(b, o, t, 'low', 0.25); },
  card(b, o, t) { bellNote(b, o, t, 784, 0.8, 0.05); bellNote(b, o, t + 0.1, 1175, 0.9, 0.04); },
};
// play a named effect, optionally placed on the map
function sfx(name, x, y, opt = {}) {
  if (!SFX[name] || !sfxOK(name + (opt.tag || ''), opt.gap ?? 0.12)) return false;
  const t = AUD.ctx.currentTime + 0.01; SFX[name](AUD.bus, sfxOut(x, y, opt.vol ?? 1), t, opt.age);
  return true;
}
// map effects → sounds. Routine ones only when visible, zoomed in and not at high speed.
const FX_SFX = { battle: 'sword', found: 'found', capture: 'capture', war: 'horn', revolt: 'revolt', bless: 'shimmer', heal: 'shimmer', gold: 'gold', faith: 'faith', wonder: 'wonder', plague: 'plague', meteor: 'whoosh', impact: 'impact', quake: 'quake', volcano: 'volcano', drought: 'wind', flood: 'flood', fire: 'fire', lightning: 'thunder', bomb: 'bomb', nuke: 'nuke', destroy: 'crumble' };
function sndFx(type, x, y, vis) {
  const name = FX_SFX[type]; if (!name || !AUD.ready) return;
  const divine = !!(G && G._inPower), z = R.cam.z, fast = typeof UI !== 'undefined' && UI.speed >= 4;
  if (type === 'nuke') { sfx(name, x, y, { gap: 1 }); return; }
  if (divine) { sfx(name, x, y, { gap: 0.3 }); return; }
  if (!vis) return;
  if (type === 'battle') { if (z < 4 || fast) return; sfx(name, x, y, { gap: 0.35, vol: clamp((z - 3) / 8, 0.25, 1), age: battleAge(x, y) }); return; }
  if (AMBIENT_FX.has(type) && (z < 5 || fast)) return;
  sfx(name, x, y, { gap: type === 'found' ? 1.2 : 0.8, vol: AMBIENT_FX.has(type) ? 0.7 : 1 });
}
function battleAge(x, y) { let best = 0, bd = 4; for (const u of G.units) if (u.type === 'army' && !u.dead) { const d = Math.abs(u.x - x) + Math.abs(u.y - y); if (d < bd) { bd = d; best = G.civs[u.civ].horde ? 2 : milAge(G.civs[u.civ]); } } return best; }
// chronicle events → sounds (only the ones that touch the player's people, or that are seen)
function sndLog(e) {
  if (!AUD.ready || !e.major) return;
  const mine = G.patron >= 0 && typeof involves === 'function' && involves(e, G.patron);
  if (e.cat === 'war' && /declare|war on|invade/i.test(e.text)) { if (mine || onScreenEv(e)) sfx('horn', e.x, e.yy, { gap: 4 }); }
  else if (e.cat === 'peace' && mine) sfx('peace', e.x, e.yy, { gap: 4 });
  else if (e.cat === 'tech' && mine) sfx('fanfare', null, null, { gap: 6 });
  else if (e.cat === 'wonder' && (mine || onScreenEv(e))) sfx('wonder', e.x, e.yy, { gap: 4 });
}
function onScreenEv(e) { return e.x != null && typeof onScreen === 'function' && onScreen(e.x + 0.5, e.yy + 0.5, 0); }

// ---------- offline render (used by the tests to check levels without speakers) ----------
async function renderMusicOffline(secs, era, war) {
  const ac = new OfflineAudioContext(2, Math.floor(44100 * secs), 44100), b = buildBus(ac);
  b.music.gain.value = AUD.vol.music * 0.9;
  const q = newSeq(); q.rng = 4242; let t = 0.05; let notes = 0;
  while (t < secs - 0.5) { const r = musicStep(b, q, t, era, war); t += r.dt; if (r.end) t += 2; }
  const buf = await ac.startRendering(); let pk = 0, ss = 0, n = 0;
  for (let ch = 0; ch < 2; ch++) { const d = buf.getChannelData(ch); for (let i = 0; i < d.length; i += 4) { const v = Math.abs(d[i]); if (v > pk) pk = v; ss += v * v; n++; } }
  return { peak: pk, rms: Math.sqrt(ss / n), notes: q.notes || 0, style: q.st && q.st.n };
}
async function renderSfxOffline(name, age) {
  const ac = new OfflineAudioContext(2, 44100 * 4, 44100), b = buildBus(ac); b.sfx.gain.value = AUD.vol.sfx;
  SFX[name](b, b.sfx, 0.05, age);
  const buf = await ac.startRendering(); let pk = 0, ss = 0, n = 0; const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i += 2) { const v = Math.abs(d[i]); if (v > pk) pk = v; ss += v * v; n++; }
  return { peak: pk, rms: Math.sqrt(ss / n) };
}

// ---------- the 🔊 button & popover ----------
function audioIcon() { return AUD.muted || (!AUD.on.music && !AUD.on.sfx) ? '🔇' : '🔊'; }
function toggleMute() { AUD.muted = !AUD.muted; applyVolumes(); saveAudioPrefs(); const b = document.getElementById('btnSound'); if (b) { b.textContent = audioIcon(); b.classList.toggle('on', !AUD.muted); } if (typeof toast === 'function') toast(AUD.muted ? '🔇 Sound off (V to turn it back on)' : '🔊 Sound on'); }
function openAudioPop() {
  let pop = document.getElementById('audiopop'); if (pop) { pop.remove(); return; }
  pop = document.createElement('div'); pop.id = 'audiopop'; pop.className = 'panel';
  const row = (k, label) => `<div class="arow"><label><input type="checkbox" data-a="on-${k}" ${AUD.on[k] ? 'checked' : ''}> ${label}</label><input type="range" min="0" max="1" step="0.05" value="${AUD.vol[k]}" data-a="vol-${k}"></div>`;
  pop.innerHTML = `<div class="ahead">Sound <small>(V mutes)</small></div>${row('music', '🎵 Music')}${row('sfx', '💥 Effects')}<div class="anote">Now playing: <b id="aNow">${esc(musicInfo())}</b><br>${AUD.ready ? '' : 'Sound starts after your first click or key press (a browser rule).'}</div><label class="arow"><input type="checkbox" data-a="mute" ${AUD.muted ? 'checked' : ''}> Mute everything</label>`;
  document.body.appendChild(pop);
  const b = document.getElementById('btnSound').getBoundingClientRect(); pop.style.top = (b.bottom + 6) + 'px'; pop.style.left = Math.max(8, Math.min(window.innerWidth - 250, b.left - 110)) + 'px';
  pop.addEventListener('input', e => {
    const a = e.target.dataset.a; if (!a) return; audioUnlock();
    if (a.startsWith('on-')) AUD.on[a.slice(3)] = e.target.checked; else if (a.startsWith('vol-')) AUD.vol[a.slice(4)] = +e.target.value; else if (a === 'mute') AUD.muted = e.target.checked;
    applyVolumes(); saveAudioPrefs(); const bt = document.getElementById('btnSound'); bt.textContent = audioIcon(); bt.classList.toggle('on', !AUD.muted);
    if (a === 'vol-sfx' || a === 'on-sfx') sfx('select', null, null, { gap: 0.15 });
  });
  setTimeout(() => document.addEventListener('pointerdown', function cl(e) { if (!pop.contains(e.target) && e.target.id !== 'btnSound') { pop.remove(); document.removeEventListener('pointerdown', cl, true); } }, true), 0);
}
function initAudioUI() {
  const acts = document.getElementById('acts'), help = document.getElementById('btnHelp'); if (!acts || document.getElementById('btnSound')) return;
  const b = document.createElement('button'); b.id = 'btnSound'; b.title = 'Sound and music (V mutes)'; b.textContent = audioIcon(); b.classList.toggle('on', !AUD.muted);
  b.onclick = () => openAudioPop(); acts.insertBefore(b, help);
  setInterval(() => { const n = document.getElementById('aNow'); if (n) n.textContent = musicInfo(); }, 1000);
}
