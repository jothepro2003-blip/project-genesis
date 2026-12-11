'use strict';
// ============================================================
//  POLITICS — civilisations, rulers, diplomacy, war, faith, plague
// ============================================================
// Distinct nation colours: a curated palette that varies hue, saturation AND lightness,
// chosen to maximise perceptual distance from every living nation (neighbours and parent weigh most).
const CIV_PALETTE = ['#e6194b','#3cb44b','#ffe119','#4363d8','#f58231','#911eb4','#42d4f4','#f032e6','#bfef45','#fabed4',
  '#469990','#dcbeff','#9a6324','#800000','#808000','#ffd8b1','#1a237e','#ff6f61','#c71585',
  '#00ced1','#6a5acd','#b22222','#1e90ff','#daa520','#8b4513','#ff1493','#9932cc','#556b2f','#263238'].map(h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]);
function rgbLab(c) { // sRGB -> CIE Lab (D65)
  const f = v => { v /= 255; return v > 0.04045 ? Math.pow((v + 0.055) / 1.055, 2.4) : v / 12.92; };
  const r = f(c[0]), g = f(c[1]), b = f(c[2]);
  const x = (r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047, y = r * 0.2126 + g * 0.7152 + b * 0.0722, z = (r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883;
  const h = t => t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
  const fx = h(x), fy = h(y), fz = h(z); return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}
// Perceptual distance; lightness counts half because the colours are washed over terrain, where hue reads best
function colDist(a, b) { const A = rgbLab(a), B = rgbLab(b); const dl = (A[0] - B[0]) * 0.5, da = A[1] - B[1], db = A[2] - B[2]; return Math.sqrt(dl * dl + da * da + db * db); }
function rgbHue(c) { const [r, g, b] = c.map(v => v / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; if (!d) return 0; let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return (h * 60 + 360) % 360; }
// heavy: civ ids whose colour matters more (neighbours/parent) — distance to them is divided by 2.5
function pickCivColor(self, heavy) {
  const others = G.civs.filter(c => c.alive && c !== self && c.color);
  let best = null, bs = -1;
  for (let k = 0; k < CIV_PALETTE.length + 12; k++) {
    let cand = k < CIV_PALETTE.length ? CIV_PALETTE[k] : null;
    if (!cand) { cand = hsl2rgb(rnd() * 360, rrange(0.55, 0.95), rrange(0.3, 0.75)); }
    else cand = cand.map(v => clamp(Math.round(v + rrange(-10, 10)), 0, 255));
    let sc = 1e9;
    for (const o of others) { const d = colDist(cand, o.color) / (heavy && heavy.has(o.id) ? 2.5 : 1); if (d < sc) sc = d; }
    sc += rnd() * 8; // tiny tie-break so identical worlds still vary
    if (sc > bs) { bs = sc; best = cand; }
  }
  return best;
}
function setCivColor(civ, col) { civ.color = col; civ.colorStr = rgbStr(col); civ.hue = rgbHue(col); }
// Which nations share a border (sampled from the ownership grid)
function civNeighbours() {
  const nb = new Map(), W = M.W, ow = M.owner, civT = new Int16Array(M.N).fill(-1);
  for (let i = 0; i < M.N; i++) { const o = ow[i]; if (o >= 0) { const c = cityMap.get(o); if (c) civT[i] = c.civ; } }
  const add = (a, b) => { if (a < 0 || b < 0 || a === b) return; let s = nb.get(a); if (!s) nb.set(a, s = new Set()); s.add(b); s = nb.get(b); if (!s) nb.set(b, s = new Set()); s.add(a); };
  for (let i = 0; i < M.N; i++) { const a = civT[i]; if (a < 0) continue; if ((i % W) + 1 < W) add(a, civT[i + 1]); if (i + W < M.N) add(a, civT[i + W]); }
  return nb;
}
// Repaint any nation whose colour is too close to a neighbour's (the younger of the pair changes)
function fixColorClashes(all) {
  const nb = civNeighbours(); let changed = 0;
  for (const civ of G.civs) {
    if (!civ.alive) continue; const ns = nb.get(civ.id); if (!ns) continue;
    const clash = all || [...ns].some(id => id < civ.id && G.civs[id].alive && colDist(civ.color, G.civs[id].color) < 48);
    if (!clash) continue;
    const heavy = new Set(ns); if (civ.parent >= 0) heavy.add(civ.parent);
    setCivColor(civ, pickCivColor(civ, heavy)); changed++;
  }
  if (changed) Hooks.territory();
  return changed;
}
function createCiv(o) {
  const id = G.civs.length;
  const lang = o.lang || makeLanguage();
  const root = o.root || uniqueName(() => word(lang, 2, 2));
    const civ = {
    id, root, adj: makeAdj(root), lang, hue: 0, color: null, alive: true, born: G.year, died: 0, deathCause: '',
    gov: o.gov || 'tribe', name: '', traits: o.traits || { agg: rnd(), exp: rnd(), com: rnd(), pie: rnd(), sci: rnd() },
    techs: o.techs || 0, research: 0, era: 0, treasury: o.treasury ?? 40, religion: o.religion ?? -1,
    ruler: null, heir: null, rulers: [], dynasty: word(lang, 1, 2), weary: 0, golden: 0, godBless: 0, capital: -1, prestige: 0, lux: 0,
    wproj: null, horde: !!o.horde, parent: o.parent ?? -1, hist: { y: [], pop: [], land: [], gold: [], army: [] },
    st: { pop: 0, cities: 0, land: 0, army: 0, stab: 60 }, names: {}, peakPop: 0, peakCities: 0, mods: null, _atWar: false,
  };
  setCivColor(civ, pickCivColor(civ, o.parent != null && o.parent >= 0 ? new Set([o.parent]) : null));
  G.civs.push(civ);
  civ.era = eraOf(civ);
  recomputeMods(civ);
  civ.ruler = makeRuler(civ, rint(22, 44));
  recomputeMods(civ);
  updateCivName(civ);
  if (o.t != null) foundCity(civ, o.t, o.pop || 200, true);
  return civ;
}
// the last few techs grow more gently so the Atomic Age is reachable within a long game
function techCost(n) { return n <= 28 ? 70 * Math.pow(1.31, n) : 70 * Math.pow(1.31, 28) * Math.pow(1.05, n - 28); }
function eraOf(civ) { return civ.techs > 0 ? TECHS[Math.min(civ.techs, TECHS.length) - 1].era : 0; }
function updateCivName(civ) { civ.name = GOVS[civ.gov].name(civ); }
function recomputeMods(civ) {
  const m = { food: 1, mil: 1, def: 1, sci: 1, trade: 1, gold: 1, faith: 1, stab: 0, health: 0, naval: 0, build: 1, agg: 0, dip: 0, exp: 0, unlock: {} };
  const add = fx => { for (const k in fx) if (k !== 'n' && k !== 'era' && k !== 'unlock') m[k] = (m[k] || 0) + fx[k]; };
  for (let i = 0; i < Math.min(civ.techs, TECHS.length); i++) { add(TECHS[i]); if (TECHS[i].unlock) m.unlock[TECHS[i].unlock] = 1; }
  add(GOVS[civ.gov].mods);
  if (civ.ruler) for (const t of civ.ruler.traits) add(RT_FX[t] || {});
  if (civ.golden > G.year) add({ food: 0.15, sci: 0.3, trade: 0.2, stab: 12 });
  for (const w of G.wonders) { if (w.lost) continue; const c = cityMap.get(w.city); if (c && c.civ === civ.id) add(WONDERS.find(x => x.k === w.k).fx); }
  if (civ.religion >= 0 && G.religions[civ.religion]) for (const t of G.religions[civ.religion].tenets) add(TENETS[t].fx);
  m.mil = Math.max(0.3, m.mil); m.naval = Math.min(3, m.naval);
  civ.mods = m;
}
function rulerTitle(civ, r) { r = r || civ.ruler; return GOVS[civ.gov].t[r && r.female ? 1 : 0]; }
function rulerName(civ, r) { r = r || civ.ruler; return `${r.name}${r.num > 1 ? ' ' + roman(r.num) : ''}`; }
function makeRuler(civ, age, dyn) {
  const traits = [];
  while (traits.length < 2) { const t = pick(RTRAITS); if (traits.includes(t)) continue; if (traits.length && RT_OPP.some(p => p.includes(t) && p.includes(traits[0]))) continue; traits.push(t); }
  const name = personName(civ.lang);
  civ.names[name] = (civ.names[name] || 0) + 1;
  return { name, num: civ.names[name], age, female: chance(0.4), traits, dyn: dyn || civ.dynasty, start: G.year, deeds: { conq: 0, lost: 0, won: 0, wars: 0, wonders: 0, techs: 0 } };
}
function epithet(civ, r, reign, cause) {
  const d = r.deeds;
  if (r.traits.includes('Mad') && chance(0.6)) return 'the Mad';
  if (d.conq >= 4) return pick(['the Conqueror', 'the Great', 'Sword-Hand']);
  if (d.lost >= 3) return pick(['the Unlucky', 'the Unready', 'the Lackland']);
  if (d.wonders >= 1) return pick(['the Builder', 'the Magnificent']);
  if (d.won >= 3) return pick(['the Victorious', 'the Lion', 'the Bold']);
  if (reign <= 2) return 'the Brief';
  if (reign >= 40) return pick(['the Old', 'the Long-Reigning', 'the Venerable']);
  if (d.techs >= 4) return pick(['the Wise', 'the Learned']);
  if (cause === 'assassinated') return 'the Betrayed';
  if (r.traits.includes('Cruel')) return pick(['the Cruel', 'the Terrible', 'the Grim']);
  if (r.traits.includes('Just')) return pick(['the Just', 'the Fair']);
  if (r.traits.includes('Pious')) return 'the Pious';
  if (r.traits.includes('Generous')) return 'the Generous';
  return chance(0.5) ? '' : pick(['the Quiet', 'the Steadfast', 'the Fat', 'the Tall', 'the Red', 'the Younger', 'the Good']);
}
function rulerDies(civ, cause) {
  const r = civ.ruler; if (!r) return;
  const reign = G.year - r.start;
  r.epithet = epithet(civ, r, reign, cause);
  civ.rulers.push({ name: rulerName(civ, r), title: rulerTitle(civ, r), start: r.start, end: G.year, epithet: r.epithet, dyn: r.dyn, traits: r.traits, cause });
  if (civ.rulers.length > 60) civ.rulers.shift();
  const cap = cityMap.get(civ.capital);
  const elect = GOVS[civ.gov].elect;
  if (!elect || cause !== 'term') log('ruler', `${rulerTitle(civ, r)} ${rulerName(civ, r)}${r.epithet ? ' ' + r.epithet : ''} of the ${civ.name} ${cause === 'old age' ? `dies at the age of ${r.age}` : cause} after ${reign} years.`, { x: cap?.x, y: cap?.y, civ: civ.id, major: reign > 25 || cause === 'assassinated' || cause === 'slain in battle' });
  succession(civ, cause);
}
function succession(civ, cause) {
  const cs = citiesOf(civ.id);
  const cap = cityMap.get(civ.capital);
  if (GOVS[civ.gov].elect) {
    civ.ruler = makeRuler(civ, rint(40, 62), word(civ.lang, 1, 2)); civ.heir = null;
    log('ruler', `${rulerTitle(civ)} ${rulerName(civ)} is elected to lead the ${civ.name}.`, { x: cap?.x, y: cap?.y, civ: civ.id });
  } else if (civ.heir && civ.heir.age >= 14 && cause !== 'overthrown') {
    const h = civ.heir; civ.ruler = makeRuler(civ, h.age, civ.dynasty); civ.ruler.name = h.name; civ.names[h.name] = (civ.names[h.name] || 0) + 1; civ.ruler.num = civ.names[h.name]; civ.ruler.female = h.female; civ.heir = null;
    log('ruler', `${rulerTitle(civ)} ${rulerName(civ)} of House ${civ.dynasty} ascends the throne of the ${civ.name}.`, { x: cap?.x, y: cap?.y, civ: civ.id });
  } else if (cs.length >= 3 && chance(0.4 + (civ.st.stab < 40 ? 0.3 : 0)) && cause !== 'overthrown') {
    // succession crisis
    const old = civ.dynasty;
    civ.dynasty = word(civ.lang, 1, 2);
    civ.ruler = makeRuler(civ, rint(25, 50));
    civ.heir = null;
    const others = cs.filter(c => c.id !== civ.capital).sort((a, b) => b.pop - a.pop);
    const seat = others[0];
    const group = others.filter(c => Math.hypot(c.x - seat.x, c.y - seat.y) < 14 && chance(0.7)).slice(0, Math.ceil(cs.length / 2.5));
    if (!group.includes(seat)) group.unshift(seat);
    log('revolt', `Succession crisis! With House ${old} extinct, House ${civ.dynasty} seizes the throne of the ${civ.name} — but a pretender rises in ${seat.name}.`, { x: seat.x, y: seat.y, civ: civ.id, major: true });
    const nc = secede(civ, group, 'pretender');
    if (nc) declareWar(civ.id, nc.id, { k: 'succession', t: `the ${civ.adj} throne` });
  } else {
    civ.dynasty = word(civ.lang, 1, 2);
    civ.ruler = makeRuler(civ, rint(20, 45)); civ.heir = null;
    log('ruler', `House ${civ.dynasty} rises to rule the ${civ.name}; ${rulerTitle(civ)} ${rulerName(civ)} is crowned.`, { x: cap?.x, y: cap?.y, civ: civ.id });
  }
  recomputeMods(civ);
}
function rulerYear(civ) {
  const r = civ.ruler; r.age++;
  if (civ.heir) civ.heir.age++;
  if (!civ.heir && !GOVS[civ.gov].elect && r.age > 20 && chance(0.18)) civ.heir = { name: personName(civ.lang), age: 0, female: chance(0.4) };
  if (GOVS[civ.gov].elect && G.year - r.start >= 8 + rint(0, 4)) { rulerDies(civ, 'term'); return; }
  let p = 0.004 + 0.0007 * Math.exp(0.085 * (r.age - 30));
  if (civ.st.stab < 30) p += 0.03;
  if (r.traits.includes('Paranoid')) p -= 0.005;
  if (chance(p)) {
    const cause = civ.st.stab < 30 && chance(0.5) ? 'assassinated' : r.age > 55 ? 'old age' : pick(['struck down by illness', 'killed in a hunting accident', 'dies suddenly', 'struck down by illness']);
    rulerDies(civ, cause);
  }
}

// ---------------- relations ----------------
function relKey(a, b) { return a < b ? a * 4096 + b : b * 4096 + a; }
function rel(a, b) {
  const k = relKey(a, b); let r = G.rels.get(k);
  if (!r) { r = { a: Math.min(a, b), b: Math.max(a, b), v: 0, war: 0, ally: false, truce: 0, trade: 0, grudge: 0, border: 0, met: false, god: 0, embargo: 0, traded: false }; G.rels.set(k, r); }
  return r;
}
function atWar(a, b) {
  if (a === b) return false;
  const A = G.civs[a], Bc = G.civs[b];
  if (A.horde || Bc.horde) return true;
  const r = G.rels.get(relKey(a, b)); return !!(r && r.war);
}
function findWar(a, b) { const r = G.rels.get(relKey(a, b)); if (!r || !r.war) return null; return G.wars.find(w => w.id === r.war) || null; }
function milPower(civ) {
  let pop = civ.st.pop, army = civ.st.army;
  if (!pop) for (const c of citiesOf(civ.id)) { pop += c.pop; army += c.garrison; }
  return (pop * 0.07 + army) * civ.mods.mil;
}

function warName(a, b, cause) {
  const A = G.civs[a], Bc = G.civs[b];
  const pk = relKey(a, b); const n = G.warCount[pk] = (G.warCount[pk] || 0) + 1;
  const ord = n > 1 ? ordinal(n) + ' ' : '';
  switch (cause.k) {
    case 'holy': return `${ord}Holy War of the ${G.religions[A.religion]?.deity || A.adj}`;
    case 'independence': return `${Bc.adj} War of Independence`;
    case 'coalition': return `War of the Grand Coalition against the ${Bc.adj}`;
    case 'succession': return `War of the ${A.adj} Succession`;
    case 'famine': return `${ord}Famine War`;
    case 'god': return `${ord}War of Divine Wrath`;
    default: return pick([`${ord}${A.adj}–${Bc.adj} War`, `${ord}${A.adj}–${Bc.adj} War`, `War of the ${pick(['Crowns', 'Rivers', 'Borders', 'Banners', 'Iron', 'Salt', 'Roses', 'Spears', 'Three Hills', 'Broken Oath', 'Black Standard'])}`]);
  }
}
function declareWar(a, b, cause) {
  if (a === b || !G.civs[a].alive || !G.civs[b].alive) return null;
  const r = rel(a, b); if (r.war) return null;
  if (typeof inCradle === 'function' && inCradle(b) && cause.k !== 'independence') return null;
  if ((G.civs[a].vassalOf === b || G.civs[b].vassalOf === a) && cause.k !== 'independence') return null; // vassal and overlord keep the peace // the Cradle years: no one may make war on a god's Chosen People
  const A = G.civs[a], Bc = G.civs[b];
  if (r.ally) { r.ally = false; log('diplo', `The ${A.adj}–${Bc.adj} alliance is shattered.`, { civ: a }); }
  const w = { id: G.nextWar++, name: warName(a, b, cause), att: [a], def: [b], cause: cause.t, ck: cause.k, start: G.year, cas: {}, caps: {}, capv: {}, battles: {}, score: 0 };
  setWarAims(w, A, Bc, cause);
  G.wars.push(w);
  r.war = w.id; r.v = Math.min(r.v, -40); A._atWar = Bc._atWar = true;
  if (A.ruler) A.ruler.deeds.wars++;
  const capB = cityMap.get(Bc.capital), capA = cityMap.get(A.capital);
  log('war', `${w.name}! The ${A.name} declares war on the ${Bc.name} — ${cause.t}.`, { x: capB?.x, y: capB?.y, civ: a, civs: [a, b], why: `War aim: ${w.aim}. Strength: ${fmt(milPower(A))} vs ${fmt(milPower(Bc))}.`, major: true });
  if (capA) Hooks.fx('war', capA.x, capA.y); if (capB) Hooks.fx('war', capB.x, capB.y);
  // allies called to arms
  for (const o of alive()) {
    if (o.id === a || o.id === b || o.horde) continue;
    const ro = G.rels.get(relKey(o.id, b)), ra = G.rels.get(relKey(o.id, a));
    if (ro && ro.ally && !atWar(o.id, a) && !(rel(o.id, a).ally) && chance(ro.pactGod && ro.pact > G.year ? 1 : (ro.pact || 0) > G.year ? 0.9 : 0.75)) joinWar(w, o.id, 'def');
    else if (ra && ra.ally && !atWar(o.id, b) && chance(0.5)) joinWar(w, o.id, 'att');
  }
  return w;
}
// War aims: which enemy cities the aggressor wants. Armies prefer these targets and
// the peace treaty transfers those still held by the loser if the victory is clear.
function setWarAims(w, A, Bc, cause) {
  const mine = citiesOf(A.id), theirs = citiesOf(Bc.id);
  const capB = cityMap.get(Bc.capital);
  let targets = [];
  if (cause.k === 'succession' || cause.k === 'independence' || cause.k === 'holy' || cause.k === 'god') targets = capB ? [capB] : [];
  if (cause.k === 'famine') targets = theirs.slice().sort((x, y) => y.food - x.food).slice(0, 2);
  if (!targets.length || cause.k === 'holy' || cause.k === 'god') {
    const near = theirs.map(c => { let d = 1e9; for (const m of mine) d = Math.min(d, Math.hypot(m.x - c.x, m.y - c.y)); return [c, d + (c.id === Bc.capital ? 4 : 0)]; }).sort((x, y) => x[1] - y[1]);
    for (const [c] of near) { if (targets.length >= (cause.k === 'conquest' ? 3 : 2)) break; if (!targets.includes(c)) targets.push(c); }
  }
  w.targets = targets.map(c => c.id);
  const list = targets.map(c => c.name); const names = list.length > 1 ? list.slice(0, -1).join(', ') + ' and ' + list[list.length - 1] : list[0] || '';
  w.aim = cause.k === 'famine' ? `seize the granaries of ${names}` : cause.k === 'succession' ? `take the throne by seizing ${names}` : cause.k === 'independence' ? `crush the rebellion by retaking ${names}` : cause.k === 'holy' ? `convert the unbelievers by the sword, beginning with ${names}` : cause.k === 'god' ? `obey the gods and take ${names}` : `conquer ${names}`;
  if (!list.length) w.aim = 'defeat the enemy';
}
function warScore(w) {
  const pop = side => side.reduce((t, c) => t + (G.civs[c].st.pop || 0), 0) + 1;
  const sum = (o, side) => side.reduce((t, c) => t + ((o || {})[c] || 0), 0);
  const pA = pop(w.att), pD = pop(w.def);
  let s = 0;
  const cA = sum(w.capv, w.att), cD = sum(w.capv, w.def);
  s += cA / (pD + cA) * 140 - cD / (pA + cD) * 140;
  for (const t of w.targets || []) { const c = cityMap.get(t); if (c && w.att.includes(c.civ) && c.conqY >= w.start) s += 15; }
  s += clamp((sum(w.battles, w.att) - sum(w.battles, w.def)) * 4, -20, 20);
  s += clamp((sum(w.cas, w.def) / pD - sum(w.cas, w.att) / pA) * 150, -25, 25);
  w.score = clamp(Math.round(s), -100, 100);
  return w.score;
}
function joinWar(w, cid, side) {
  const mine = side === 'att' ? w.att : w.def, theirs = side === 'att' ? w.def : w.att;
  mine.push(cid);
  for (const e of theirs) { const r = rel(cid, e); if (!r.war) { r.war = w.id; r.ally = false; r.v = Math.min(r.v, -30); } }
  const C = G.civs[cid];
  log('war', `Honouring their alliance, the ${C.name} joins the ${w.name}.`, { civ: cid });
}
function endWar(w, winnerSide, how) {
  const all = w.att.concat(w.def);
  for (const a of w.att) for (const d of w.def) { const r = rel(a, d); if (r.war === w.id) { r.war = 0; r.truce = G.year + rint(18, 32); r.grudge += 12; r.v = Math.min(r.v, -10); } }
  G.wars.splice(G.wars.indexOf(w), 1);
  w.end = G.year;
  { // armies that were marching or besieging turn for home: say so for your own people
    const side = new Set(all);
    for (const u of G.units) if (u.type === 'army' && !u.dead && side.has(u.civ) && u.state !== 'return') u.peaceOf = w.name;
  }
  const win = winnerSide === 'att' ? w.att : winnerSide === 'def' ? w.def : null;
  const lose = winnerSide === 'att' ? w.def : winnerSide === 'def' ? w.att : null;
  const W0 = win && G.civs[win[0]], L0 = lose && G.civs[lose[0]];
  if (how === 'treaty') {
    const cap = W0 ? cityMap.get(W0.capital) : cityMap.get(G.civs[w.att[0]].capital);
    const place = cap ? cap.name : 'the Field';
    const sc = Math.abs(w.score || 0);
    if (W0 && L0 && L0.alive) {
      const terms = []; w.terms = terms;
      const rep = Math.max(0, L0.treasury * 0.3); spend(L0, 'tribute', rep); earn(W0, 'tribute', rep);
      if (rep > 20) terms.push(`${fmt(rep)} gold in reparations`);
      for (const l of lose) { const r = rel(win[0], l); r.grudge += 15; }
      const lc = citiesOf(L0.id);
      const rebelsCrushed = w.ck === 'independence' && L0.parent === W0.id;
      if (!W0.horde && ((sc >= 65 && lc.length <= 2) || (rebelsCrushed && sc >= 45))) {
        terms.push(`the ${L0.name} is annexed`);
        for (const c of lc.slice()) { c.hist.push(`${G.year}: Annexed by the ${W0.name}`); c.origCiv = rebelsCrushed ? W0.id : c.origCiv; transferCity(c, W0.id); }
      } else {
        if (sc >= 40 && !W0.horde) {
          const ceded = (w.targets || []).map(t => cityMap.get(t)).filter(c => c && lose.includes(c.civ) && c.id !== G.civs[c.civ].capital).slice(0, 2);
          for (const c of ceded) { terms.push(`${c.name} is ceded`); c.hist.push(`${G.year}: Ceded to the ${W0.name} by treaty`); c.conqY = G.year; transferCity(c, W0.id); }
        }
        if (sc >= 22 && L0.alive) { L0.tribute = { to: W0.id, until: G.year + 15 }; terms.push('tribute for 15 years'); }
        if (w.ck === 'independence' && win.includes(L0.parent) === false && W0.parent === L0.id) terms.push(`the ${L0.adj} recognise ${W0.adj} independence`);
      }
      log('peace', `The ${w.name} ends with the Treaty of ${place}. The ${W0.name} is victorious${terms.length ? ': ' + terms.join(', ') : ''}.`, { x: cap?.x, y: cap?.y, civ: W0.id, civs: all, why: `War score ${w.score > 0 ? '+' : ''}${w.score} after ${G.year - w.start} years; ${fmt(Object.values(w.cas).reduce((a, b) => a + b, 0))} dead`, major: true });
    } else { const yrs = G.year - w.start; log('peace', yrs < 3 ? `The ${w.name} ends almost as soon as it began, with the Peace of ${place}.` : `The ${w.name} ends in exhausted stalemate with the Peace of ${place}.`, { x: cap?.x, y: cap?.y, civ: w.att[0], civs: all, why: yrs < 3 ? `Neither side gained anything (war score ${w.score || 0}) and both preferred peace to a long war` : `Neither side could prevail (war score ${w.score || 0}); both nations were worn down by ${yrs} years of war`, major: true }); }
  }
  w.winner = winnerSide;
  G.pastWars = G.pastWars || []; G.pastWars.push({ name: w.name, start: w.start, end: G.year, winner: W0 ? W0.name : 'none', dead: Object.values(w.cas).reduce((s, x) => s + x, 0), att: w.att.slice(), def: w.def.slice(), score: w.score || 0, aim: w.aim, terms: (w.terms || []).join(', '), how });
  if (G.pastWars.length > 200) G.pastWars.shift();
  for (const c of all) if (G.civs[c].alive) G.civs[c]._atWar = enemyCivIds(c).length > 0;
}
function warYear(w) {
  w.att = w.att.filter(c => G.civs[c].alive); w.def = w.def.filter(c => G.civs[c].alive);
  if (!w.att.length || !w.def.length) { endWar(w, w.att.length ? 'att' : 'def', 'collapse'); return; }
  const dur = G.year - w.start;
  const sc = warScore(w);
  const A = G.civs[w.att[0]], D = G.civs[w.def[0]];
  const spent = c => (c.manpower ?? 1) < (c.mpMax || 1) * 0.15 ? 0.08 : 0;
  let p = 0.012 + dur * 0.006 + (A.weary + D.weary) / 600 + Math.abs(sc) / 300 + spent(A) + spent(D);
  if (dur < 2) p = 0; else if (dur < 3) p *= 0.25;
  // armies still on the march and no blow struck yet: nobody sues for peace before the soldiers arrive
  if (!w.fought && dur < 10 && G.units.some(u => u.type === 'army' && !u.dead && u.state === 'move' && (w.att.includes(u.civ) || w.def.includes(u.civ)))) p = 0;
  else if (!w.fought && dur < 6) p *= 0.3;
  if ((w.ordY || 0) > G.year) p *= 0.15;
  { const ta = (typeof temperOf === 'function' ? temperOf(A) : ''), td = (typeof temperOf === 'function' ? temperOf(D) : ''); if (ta === 'peaceful' || td === 'peaceful') p *= 1.6; if (ta === 'aggressive') p *= 0.7; if (ta === 'mercantile' || td === 'mercantile') p *= 1.25; } // a god commanded this war: the nations hold to it
  if (A.ruler.traits.includes('Ambitious') && sc > 0) p *= 0.6;
  // the side that is winning but has not reached its aims fights on
  if (sc > 0 && sc < 40 && (w.targets || []).some(t => { const c = cityMap.get(t); return c && w.def.includes(c.civ); })) p *= 0.7;
  if (chance(p)) endWar(w, sc >= 20 ? 'att' : sc <= -20 ? 'def' : null, 'treaty');
}
function betrayal(A, Bc, r) {
  log('diplo', `The ${A.name} breaks its sworn oath and turns on its ally, the ${Bc.name}!`, { civ: A.id, civs: [A.id, Bc.id], major: true, why: 'their pact had soured into hatred' });
  for (const c of citiesOf(A.id)) c.stab = Math.max(0, c.stab - 12);
  A.prestige = Math.max(0, A.prestige - 40);
  for (const o of alive()) if (o !== A && o !== Bc) { const ro = rel(A.id, o.id); ro.v -= 15; ro.grudge += 10; } // nobody trusts an oath-breaker
  r.ally = false; r.pact = 0;
  declareWar(A.id, Bc.id, { k: 'betrayal', t: 'betraying a sworn alliance' });
}
function considerWar(a, b, r) {
  const A = G.civs[a], Bc = G.civs[b];
  if (A.horde || Bc.horde || G.year <= r.truce) return;
  if (!citiesOf(a).length || !citiesOf(b).length) return;
  // sworn allies don't simply attack each other: a god-forged pact can't be broken while it lasts,
  // and breaking a mortal pact early is a rare, costly betrayal
  if (r.ally && (r.pact || 0) > G.year) {
    if (r.pactGod || r.v > -40 || !chance(0.03)) return;
    betrayal(A, Bc, r); return;
  }
  let motive = clamp((-r.v - 10) / 40, 0, 2);
  const causes = [];
  if (r.border > 6) causes.push([{ k: 'border', t: 'over disputed borderlands' }, r.border / 10]);
  const starving = citiesOf(a).filter(c => c.starving > 3).length;
  if (starving) { causes.push([{ k: 'famine', t: 'driven by hunger to seize foreign granaries' }, starving]); motive += 0.4 * starving; }
  if (A.religion >= 0 && Bc.religion >= 0 && A.religion !== Bc.religion && A.traits.pie > 0.6 && (A.mods.faith > 1.3 || A.gov === 'theocracy')) { causes.push([{ k: 'holy', t: `to bring the faith of ${G.religions[A.religion].name} to the unbelievers` }, A.traits.pie * 2]); motive += 0.3 * A.mods.faith; }
  if (r.grudge > 20) causes.push([{ k: 'revenge', t: 'to avenge old defeats' }, r.grudge / 20]);
  if (A.ruler.traits.includes('Ambitious') || A.ruler.traits.includes('Mad')) causes.push([{ k: 'conquest', t: `to satisfy the ambition of ${rulerTitle(A)} ${rulerName(A)}` }, 1]);
  if (citiesOf(a).reduce((s, c) => s + c.ore, 0) < 40 && citiesOf(b).some(c => c.Y.ore > 20)) causes.push([{ k: 'iron', t: 'coveting rich iron mines' }, 0.7]);
  if (A.era >= 6 && G.oilAge && !citiesOf(a).some(c => c.Y.oil > 0) && citiesOf(b).some(c => c.Y.oil > 0)) causes.push([{ k: 'oil', t: 'coveting rich oil fields' }, 0.9]);
  if (citiesOf(b).reduce((s, c) => s + (c.Y.mineGold || 0), 0) > 60 && citiesOf(a).reduce((s, c) => s + (c.Y.mineGold || 0), 0) < 15) causes.push([{ k: 'gold', t: 'coveting rich gold mines' }, 0.5]);
  if (!causes.length) causes.push([{ k: 'rivalry', t: 'in a bid for regional dominance' }, 0.5]);
  if (motive <= 0) return;
  const sr = clamp(milPower(A) / Math.max(1, milPower(Bc)), 0.2, 3);
  let p = 0.026 * (0.35 + A.traits.agg * 1.2 + A.mods.agg) * Math.pow(sr, 1.3) * motive;
  if (A._atWar) p *= 0.2;
  if ((A.manpower ?? 1) < (A.mpMax || 1) * 0.3) p *= 0.3;
  if (A.weary > 30) p *= 0.4;
  { const tm = (typeof temperOf === 'function' ? temperOf(A) : ''); p *= ({ aggressive: 1.7, peaceful: 0.25, reserved: 0.55, antagonistic: 1.35, mercantile: 0.65, zealous: A.religion !== Bc.religion ? 1.8 : 0.8 })[tm] || 1; }
  if ((typeof decreeOf === 'function' ? decreeOf(A) : null) === 'crusade') { p *= A.religion !== Bc.religion ? 3 : 1.5; motive = Math.max(motive, 0.6); }
  if ((typeof decreeOf === 'function' ? decreeOf(A) : null) === 'fortify' || (typeof decreeOf === 'function' ? decreeOf(A) : null) === 'prosper') p *= 0.4; // a realm building at home is slow to start wars
  if (Bc.st.army > A.st.army * 2) p *= 0.4;
  if (p > 0 && chance(p)) declareWar(a, b, weightedPick(causes, c => c[1])[0]);
}
function diplomacyYear() {
  const civs = alive().filter(c => !c.horde);
  for (let i = 0; i < civs.length; i++) for (let j = i + 1; j < civs.length; j++) {
    const A = civs[i], Bc = civs[j]; const r = rel(A.id, Bc.id);
    const ca = cityMap.get(A.capital), cb = cityMap.get(Bc.capital);
    const near = ca && cb && Math.hypot(ca.x - cb.x, ca.y - cb.y) < 50;
    if (!r.met) { if (r.border > 0 || near || r.trade > 0 || r.war) { r.met = true; if (G.year > 2) log('diplo', `The ${A.adj} and the ${Bc.adj} make first contact.`, { x: cb?.x, y: cb?.y, civ: A.id }); } else continue; }
    let t = -Math.min(35, r.border * 0.55) + Math.min(25, r.trade * 0.04) - r.grudge + r.god;
    if (A.religion >= 0 && A.religion === Bc.religion) t += 10 + 8 * (A.traits.pie + Bc.traits.pie) / 2;
    else if (A.religion >= 0 && Bc.religion >= 0) t -= 4 + 10 * (A.traits.pie + Bc.traits.pie) / 2;
    if (A.gov === Bc.gov) t += 5;
    if (r.ally) t += 22;
    t += (A.mods.dip + Bc.mods.dip) * 0.6;
    // common enemies
    for (const C of civs) if (C !== A && C !== Bc && atWar(A.id, C.id) && atWar(Bc.id, C.id)) t += 15;
    r.v += (t - r.v) * 0.14 + rrange(-4, 4);
    r.v = clamp(r.v, -100, 100);
    r.grudge *= 0.96; r.god *= 0.92; r.trade *= 0.75;
    if (r.war) continue;
    if (r.ally && r.pactGod && r.pact > G.year) r.v = Math.max(r.v, 45); // the gods' bond holds friendship up
    if (!r.ally && r.v > 52 && chance(0.1)) { r.ally = true; r.pact = G.year + 40; r.pactGod = false; log('diplo', `The ${A.name} and the ${Bc.name} swear a pact of alliance.`, { x: cb?.x, y: cb?.y, civ: A.id, major: true }); }
    else if (r.ally && r.v < ((r.pact || 0) > G.year ? -25 : 12) && !(r.pactGod && r.pact > G.year)) { r.ally = false; r.pact = 0; log('diplo', `The alliance between the ${A.adj} and the ${Bc.adj} dissolves amid mistrust.`, { civ: A.id }); }
    if (r.v > 25 && !GOVS[A.gov].elect && !GOVS[Bc.gov].elect && chance(0.012)) { r.v += 15; log('diplo', `A royal marriage unites House ${A.dynasty} of the ${A.adj} and House ${Bc.dynasty} of the ${Bc.adj}.`, { civ: A.id }); }
    if (r.border > 8 && r.v < 10 && chance(0.025)) { r.v -= 12; log('diplo', `Border skirmishes flare between the ${A.adj} and the ${Bc.adj}.`, { x: cb?.x, y: cb?.y, civ: A.id }); }
    if (r.v < -30 && r.trade > 0 && chance(0.03)) { r.embargo = G.year + 10; log('econ', `The ${A.adj} impose a trade embargo on the ${Bc.adj}.`, { civ: A.id }); }
    considerWar(A.id, Bc.id, r); if (!r.war) considerWar(Bc.id, A.id, r);
  }
  for (const w of G.wars.slice()) warYear(w);
}

// ---------------- civilisation lifecycle ----------------
function civYearly(civ) {
  const cs = citiesOf(civ.id);
  if (cs.length && typeof econCivYear === 'function') econCivYear(civ, cs);
  if (!cs.length) {
    if (civ.horde && G.units.some(u => u.civ === civ.id && !u.dead)) return;
    killCiv(civ, civ.horde ? 'scattered to the winds' : 'vanished'); return;
  }
  if (!cityMap.has(civ.capital)) relocateCapital(civ);
  let pop = 0, land = 0, stab = 0, army = 0; const lux = new Set();
  for (const c of cs) { pop += c.pop; land += c.tiles.length; stab += c.stab * c.pop; army += c.garrison; if (c.Y.luxSet) c.Y.luxSet.forEach(l => lux.add(l)); }
  for (const u of G.units) if (u.civ === civ.id && u.type === 'army' && !u.dead) army += u.soldiers;
  civ.st = { pop, cities: cs.length, land, army, stab: stab / Math.max(1, pop) };
  civ.famine = cs.filter(c => c.starving > 2).length / cs.length;
  civ.mpMax = pop * 0.1 * (civ.gov === 'junta' || civ.gov === 'horde' ? 1.3 : 1) * (civ.patronArms > G.year ? 1.3 : 1);
  civ.manpower = Math.min(civ.mpMax, (civ.manpower ?? civ.mpMax * 0.6) + civ.mpMax * 0.12 * (1 - civ.famine * 0.6));
  if (civ.tribute && civ.tribute.until > G.year) {
    const to = G.civs[civ.tribute.to];
    if (to && to.alive) { const amt = Math.max(0, civ.treasury * 0.12) + pop * 0.003; spend(civ, 'tribute', amt); earn(to, 'tribute', amt); civ.tribute.paid = (civ.tribute.paid || 0) + amt; }
    else civ.tribute = null;
  }
  civ.lux = lux.size;
  civ.peakPop = Math.max(civ.peakPop, pop); civ.peakCities = Math.max(civ.peakCities, cs.length);
  // research
  let rp = 0; for (const c of cs) rp += Math.pow(c.pop, 0.72) * 0.07 * (1 + c.b.library * 0.5);
  { const g = Math.min(Math.max(0, civ.treasury) * 0.06, rp * 0.6 / 0.025); if (g > 1) { rp += g * 0.025; spend(civ, 'research', g); } } // research grants: gold buys up to +60% research
  rp *= civ.mods.sci * (0.6 + civ.traits.sci * 0.8);
  civ.rp = rp;
  if (civ.techs < TECHS.length) {
    civ.research += rp;
    let cost = techCost(civ.techs);
    const known = alive().some(o => o.id !== civ.id && o.techs > civ.techs && (rel(civ.id, o.id).border > 0 || rel(civ.id, o.id).trade > 0));
    if (known) cost *= 0.72;
    civ.techCost = cost;
    if (civ.research >= cost) {
      civ.research -= cost; civ.techs++; civ.ruler.deeds.techs++;
      const T = TECHS[civ.techs - 1]; const oldEra = civ.era; civ.era = eraOf(civ);
      const first = !alive().some(o => o.id !== civ.id && o.techs >= civ.techs);
      if (civ.era > oldEra) log('tech', `The ${civ.name} enters the ${ERAS[civ.era]}.`, { civ: civ.id, major: first });
      else if (first) log('tech', `The ${civ.adj} are the first to master ${T.n}.`, { civ: civ.id });
      recomputeMods(civ);
    }
  }
  // finances
  spend(civ, 'army', army * 0.1); // soldiers' pay
  if (civ.treasury > 0) spend(civ, 'court', civ.treasury * 0.04); // court, patronage & corruption
  if (civ.treasury < -200) { civ.treasury = -200; }
  rulerYear(civ); if (!civ.alive) return;
  govYear(civ, cs);
  expansion(civ, cs);
  if (civ._atWar) civ.weary = Math.min(100, civ.weary + 3 + civ.st.army / Math.max(300, pop) * 12);
  else civ.weary = Math.max(0, civ.weary - 6);
  raiseArmies(civ, cs);
  wonderYear(civ, cs);
  if (civ.golden < G.year && civ.st.stab > 68 && !civ._atWar && civ.treasury > 100 && chance(0.012)) startGolden(civ, 'prosperity and peace');
  if (civ.golden === G.year) { log('civ', `The golden age of the ${civ.name} draws to a close.`, { civ: civ.id }); recomputeMods(civ); }
  if (civ.golden > G.year || civ.godBless === G.year) recomputeMods(civ);
  civ.prestige = pop / 100 + cs.length * 5 + civ.techs * 3 + G.wonders.filter(w => !w.lost && cityMap.get(w.city)?.civ === civ.id).length * 25;
}
function startGolden(civ, why) {
  civ.golden = G.year + rint(15, 25); recomputeMods(civ);
  const cap = cityMap.get(civ.capital);
  log('civ', `A Golden Age dawns for the ${civ.name}, born of ${why}!`, { x: cap?.x, y: cap?.y, civ: civ.id, major: true });
  if (cap) Hooks.fx('bless', cap.x, cap.y);
}
function govYear(civ, cs) {
  const old = civ.gov; let ng = null, why = '';
  const n = cs.length, pop = civ.st.pop;
  if (civ.gov === 'tribe' && (pop > 1100 || n >= 2)) { ng = 'chiefdom'; why = 'The clans unite under a single high chief'; }
  else if (civ.gov === 'chiefdom' && civ.era >= 1 && n >= 3) { ng = 'kingdom'; why = 'A crown is forged'; }
  else if (civ.gov === 'kingdom' && n >= 10 && civ.era >= 2 && chance(0.15 + civ.traits.agg * 0.2)) { ng = 'empire'; why = 'Swollen with conquest, the realm proclaims itself an empire'; }
  else if (civ.gov === 'empire' && n < 5) { ng = 'kingdom'; why = 'The shrunken empire becomes a mere kingdom again'; }
  else if (civ.era >= 2 && civ.st.stab < 32 && n >= 2 && chance(0.12)) {
    const opts = [['republic', 0.3 + civ.traits.com + civ.traits.sci * 0.5], ['theocracy', civ.religion >= 0 ? civ.traits.pie * 1.4 : 0], ['junta', civ._atWar ? 0.4 + civ.traits.agg : civ.traits.agg * 0.4], ['kingdom', GOVS[civ.gov].elect ? 0.6 : 0], ['confed', n >= 4 ? 0.4 : 0]].filter(o => o[0] !== civ.gov);
    ng = weightedPick(opts, o => o[1])[0];
    why = 'REVOLUTION';
  } else if (civ.gov === 'kingdom' && civ.era >= 4 && civ.traits.com > 0.6 && civ.st.stab > 60 && chance(0.008)) { ng = 'republic'; why = 'Peaceful reforms transform the monarchy into a republic'; }
  else if (civ.gov === 'junta' && !civ._atWar && chance(0.08)) { ng = civ.traits.com > 0.5 ? 'republic' : 'kingdom'; why = 'The generals step aside'; }
  if (!ng) return;
  const oldName = civ.name;
  civ.gov = ng; updateCivName(civ);
  const cap = cityMap.get(civ.capital);
  if (why === 'REVOLUTION') {
    rulerDies(civ, 'overthrown');
    civ.dynasty = word(civ.lang, 1, 2); civ.ruler = makeRuler(civ, rint(30, 55)); civ.heir = null;
    for (const c of cs) { c.stab = Math.min(100, c.stab + 18); c.unrest = 0; }
    log('revolt', `Revolution in ${cap?.name}! The ${oldName} is overthrown — the ${civ.name} rises in its place under ${rulerTitle(civ)} ${rulerName(civ)}.`, { x: cap?.x, y: cap?.y, civ: civ.id, why: `Realm stability had collapsed to ${Math.round(civ.st.stab)}${cap ? ': ' + stabWhy(cap) : ''}`, major: true });
    Hooks.fx('revolt', cap?.x, cap?.y);
  } else log('civ', `${why}: the ${oldName} becomes the ${civ.name}.`, { x: cap?.x, y: cap?.y, civ: civ.id, major: ng === 'empire' || ng === 'republic' });
  recomputeMods(civ);
}
function expansion(civ, cs) {
  if (civ.horde) return;
  const active = G.units.filter(u => u.type === 'settler' && u.civ === civ.id && !u.dead).length;
  const xd = typeof decreeOf === 'function' && decreeOf(civ) === 'expand';
  if (active >= 1 + (civ.traits.exp > 0.6 ? 1 : 0) + (xd ? 1 : 0)) return;
  const p = (0.3 + civ.traits.exp * 0.5 + civ.mods.exp) / (1 + cs.length * 0.09) * (typeof isChosen === 'function' && isChosen(civ.id) ? 1.6 : 1) * (xd ? 2 : 1) * ((typeof temperOf === 'function' ? temperOf(civ) : '') === 'reserved' ? 0.6 : 1);
  if (!chance(p)) return;
  const src = cs.filter(c => c.pop > 330 && c.foodBal > 0 && G.tick - c.besieged > 12 && c.stab > 30).sort((a, b) => b.pop - a.pop)[0];
  if (!src) return;
  const t = findSettleSite(civ, src); if (t < 0) return;
  let n = Math.floor(70 + src.pop * 0.12), bonus = 0;
  if (xd) { const g = 60 * (1 + 0.15 * (civ.era || 0)); if (goldOk(civ, g)) { spend(civ, 'settlers', g); bonus = 60 + (civ.era || 0) * 15; } } // tools and stores bought with gold: a bigger start
  const u = spawnUnit('settler', civ.id, src.t, t, { pop: n + bonus, fromName: src.name, home: src.id });
  if (u) src.pop -= n;
}
function findSettleSite(civ, src) {
  const naval = civ.mods.naval; const R = 18 + naval * 8;
  let best = -1, bs = 0;
  for (let k = 0; k < 260; k++) {
    const x = src.x + rint(-R, R), y = src.y + rint(-R, R); if (!inB(x, y)) continue; const t = idx(x, y);
    const s0 = M.site[t]; if (s0 <= 0) continue;
    const d = Math.hypot(x - src.x, y - src.y); if (d < 4 || d > R) continue;
    const o = M.owner[t]; let f = 1;
    if (o >= 0) { const oc = cityMap.get(o); if (oc && oc.civ !== civ.id) continue; f = 0.7; }
    if (!naval && M.mass[t] !== M.mass[src.t]) continue;
    if (tooClose(x, y, cityGap())) continue;
    const s = s0 * f - d * 2.2 + (G.ruins.some(r => Math.hypot(r.x - x, r.y - y) < 2) ? 25 : 0) + (M.mass[t] !== M.mass[src.t] ? 10 : 0) + (M.mass[t] === homeMass(civ) ? 14 : 0); // nations prefer their home continent
    if (s > bs) { bs = s; best = t; }
  }
  return best;
}
function wonderYear(civ, cs) {
  if (civ.horde) return;
  const cap = cityMap.get(civ.capital); if (!cap) return;
  if (!civ.wproj) {
    if (civ.era < 1 || civ.treasury < 120 || civ._atWar || !chance(0.08 + (civ.ruler.traits.includes('Builder') ? 0.15 : 0))) return;
    const avail = WONDERS.filter(w => w.era <= civ.era && !G.wonders.some(x => x.k === w.k));
    if (!avail.length) return;
    const w = pick(avail);
    civ.wproj = { k: w.k, prog: 0, cost: 350 + w.era * 220, city: cap.id };
    return;
  }
  const P = civ.wproj; const W = WONDERS.find(x => x.k === P.k);
  if (G.wonders.some(x => x.k === P.k)) { civ.wproj = null; log('wonder', `The ${civ.adj} abandon their half-built ${W.n}; a rival has completed it first.`, { civ: civ.id }); return; }
  const city = cityMap.get(P.city); if (!city || city.civ !== civ.id) { civ.wproj = null; return; }
  const inv = Math.min(civ.treasury * 0.15, 60) + city.stone * 0.25;
  spend(civ, 'wonders', Math.min(civ.treasury * 0.15, 60)); city.stone *= 0.75;
  P.prog += inv * civ.mods.build;
  if (P.prog >= P.cost) {
    const name = `${W.n} of ${city.name}`;
    G.wonders.push({ k: W.k, city: city.id, civ: civ.id, year: G.year, name });
    civ.wproj = null; civ.ruler.deeds.wonders++;
    city.hist.push(`${G.year}: The ${W.n} is completed`);
    log('wonder', `Wonder of the world: the ${civ.adj} complete the ${name}! (${W.d})`, { x: city.x, y: city.y, civ: civ.id, major: true });
    Hooks.fx('wonder', city.x, city.y);
    recomputeMods(civ);
    if (chance(0.35)) startGolden(civ, `the glory of the ${W.n}`);
  }
}
function killCiv(civ, cause) {
  if (!civ.alive) return;
  civ.alive = false; civ.died = G.year; civ.deathCause = cause;
  if (civ.ruler) civ.rulers.push({ name: rulerName(civ), title: rulerTitle(civ), start: civ.ruler.start, end: G.year, epithet: 'the Last', dyn: civ.ruler.dyn, traits: civ.ruler.traits, cause: 'fall of the realm' });
  for (const u of G.units) if (u.civ === civ.id) u.dead = true;
  for (const r of G.rels.values()) if (r.a === civ.id || r.b === civ.id) { r.war = 0; r.ally = false; }
  for (const w of G.wars) { w.att = w.att.filter(c => c !== civ.id); w.def = w.def.filter(c => c !== civ.id); }
  // a war left with nobody on one side ends now (not at year's end): half-empty wars crashed the panels and war maps
  for (const w of G.wars.slice()) if (!w.att.length || !w.def.length) endWar(w, w.att.length ? 'att' : 'def', 'collapse');
  G.totals.fallen++;
  log('civ', `The ${civ.name} has fallen — ${cause}. It endured ${G.year - civ.born} years.`, { civ: civ.id, major: true });
}
// ---------------- nation cap ----------------
// The world holds at most nationCap() nations (hordes not counted). At the cap no new tribes appear, and cities
// that break away join a neighbouring nation instead of founding a new one.
const NATION_CAP = { tiny: 6, small: 10, medium: 14, large: 18 };
function nationCap() {
  const o = G.opts || {};
  const cap = o.maxCivs > 0 ? o.maxCivs : (NATION_CAP[o.size] || 12);
  return Math.max(cap, o.civs || 2);
}
function nationCount() { return alive().filter(c => !c.horde).length; }
function atNationCap() { return nationCount() >= nationCap(); }
// at the cap: the breakaway cities go to the nearest other nation with a city close by (an enemy of the old rulers first)
function joinNeighbour(parent, cities, kind) {
  const seat = cities.reduce((a, b) => a.pop > b.pop ? a : b);
  let best = null, bd = 1e9;
  for (const o of G.cities) {
    if (o.civ === parent.id || cities.includes(o)) continue;
    const oc = civOf(o); if (!oc.alive || oc.horde) continue;
    if (typeof inCradle === 'function' && inCradle(oc.id)) continue;
    let d = Math.hypot(o.x - seat.x, o.y - seat.y);
    if (atWar(oc.id, parent.id)) d *= 0.6; else if (rel(oc.id, parent.id).ally || oc.vassalOf === parent.id || parent.vassalOf === oc.id) d *= 1.8;
    if (d < bd) { bd = d; best = oc; }
  }
  if (!best || bd > 26) {
    for (const c of cities) { c.stab = Math.max(c.stab, 40); c.unrest = 0; }
    log('revolt', `Unrest in ${seat.name}${cities.length > 1 ? ` and ${cities.length - 1} other cities` : ''} of the ${parent.name} burns out: there is no room in the world for another nation, and no neighbour to turn to.`, { city: seat, civ: parent.id });
    return null;
  }
  for (const c of cities) { transferCity(c, best.id); c.stab = 50; c.unrest = 0; c.conqY = -999; c.hist.push(`${G.year}: Joined the ${best.name} in revolt against the ${parent.name}`); }
  const what = kind === 'pretender' ? 'side with the pretender\'s backers' : kind === 'colonists' ? 'throw off their distant rulers' : 'rise up';
  log('revolt', `${seat.name}${cities.length > 1 ? ` and ${cities.length - 1} other cities` : ''} ${what} and leave the ${parent.name} to join the ${best.name}. (The world is at its limit of ${nationCap()} nations.)`, { city: seat, civ: best.id, civs: [best.id, parent.id], major: true });
  const r = rel(parent.id, best.id); r.met = true; r.v = Math.min(r.v, -40);
  return null;
}
function secede(parent, cities, kind) {
  cities = cities.filter(c => c && c.civ === parent.id);
  if (!cities.length) return null;
  const pc = citiesOf(parent.id);
  if (cities.length >= pc.length) return null;
  if (atNationCap()) return joinNeighbour(parent, cities, kind);
  const seat = cities.reduce((a, b) => a.pop > b.pop ? a : b);
  const gov = kind === 'pretender' ? (parent.gov === 'empire' ? 'kingdom' : parent.gov) : (parent.era >= 3 && chance(0.45) ? 'republic' : chance(0.3) ? 'confed' : 'chiefdom');
  const lang = mutateLanguage(parent.lang);
  const nc = createCiv({ lang, root: uniqueName(() => chance(0.5) ? seat.name : word(lang, 2, 2)), gov, techs: parent.techs, religion: parent.religion, treasury: 30, parent: parent.id, traits: { agg: clamp(parent.traits.agg + rrange(-0.3, 0.3), 0, 1), exp: rnd(), com: clamp(parent.traits.com + rrange(-0.3, 0.3), 0, 1), pie: clamp(parent.traits.pie + rrange(-0.3, 0.3), 0, 1), sci: rnd() } });
  for (const c of cities) { transferCity(c, nc.id); c.origCiv = nc.id; c.stab = 55; c.unrest = 0; c.conqY = -999; }
  nc.capital = seat.id;
  nc.born = G.year;
  for (const c of cities) c.hist.push(`${G.year}: Joined the ${nc.name}`);
  const r = rel(parent.id, nc.id); r.met = true; r.v = -50;
  if (gov === 'republic' || gov === 'confed') updateCivName(nc);
  recomputeMods(nc);
  return nc;
}
function stabWhy(c) {
  const neg = (c.why || []).filter(w => w[1] < 0).sort((a, b) => a[1] - b[1]).slice(0, 3);
  return neg.length ? neg.map(([n, v]) => `${n.toLowerCase()} (${v})`).join(', ') : 'general discontent';
}
function cityRevolt(c) {
  const civ = civOf(c);
  const cs = citiesOf(civ.id);
  c.unrest = 0;
  if (cs.length <= 1) {
    if (civ.era >= 1) { civ.gov = civ.gov === 'kingdom' ? 'republic' : civ.gov === 'republic' ? 'kingdom' : civ.gov; updateCivName(civ); rulerDies(civ, 'overthrown'); c.stab = 55; log('revolt', `The people of ${c.name} rise up and overthrow their rulers!`, { x: c.x, y: c.y, civ: civ.id, major: true }); }
    return;
  }
  const group = cs.filter(o => o !== c && o.id !== civ.capital && o.stab < 35 && Math.hypot(o.x - c.x, o.y - c.y) < 13);
  group.unshift(c);
  if (c.id === civ.capital) { group.shift(); if (!group.length) { c.stab += 20; return; } }
  const whyTxt = `Stability ${Math.round(c.stab)}: ${stabWhy(c)}`;
  const nc = secede(civ, group, 'rebels');
  if (!nc) return;
  Hooks.fx('revolt', c.x, c.y);
  const reason = c.starving > 3 ? 'starving and desperate' : c.faith !== civ.religion && c.faith >= 0 ? 'refusing the state faith' : c.origCiv !== civ.id ? 'yearning to throw off foreign rule' : 'weary of misrule';
  log('revolt', `Rebellion! ${c.name}${group.length > 1 ? ` and ${group.length - 1} other cities` : ''}, ${reason}, break away from the ${civ.name} to form the ${nc.name}.`, { city: c, civ: nc.id, civs: [nc.id, civ.id], why: whyTxt, major: true });
  if (milPower(civ) > milPower(nc) * 0.8 && chance(0.75)) declareWar(civ.id, nc.id, { k: 'independence', t: 'to crush the rebellion' });
}

// ---------------- hordes & nomads ----------------
function spawnHorde(t, size) {
  const civ = createCiv({ horde: true, gov: 'horde', treasury: 0 });
  const avgTech = Math.round(alive().reduce((s, c) => s + c.techs, 0) / Math.max(1, alive().length));
  civ.techs = Math.max(0, avgTech - 2); civ.era = eraOf(civ); recomputeMods(civ); updateCivName(civ);
  const x = t % M.W, y = (t / M.W) | 0;
  const u = { id: G.nextUnit++, type: 'army', civ: civ.id, x, y, ox: x, oy: y, sx: x, sy: y, t, path: [], pi: 0, state: 'move', dest: t, speed: SPEED.army * 1.2, soldiers: size, start: size, equip: 1.15, target: -1, home: -1, nextRT: 0 };
  G.units.push(u);
  log('war', `From the wastes rides the ${civ.name}, ${fmt(size)} strong, led by ${rulerTitle(civ)} ${rulerName(civ)}!`, { x, y, civ: civ.id, major: true });
  Hooks.fx('war', x, y);
  return civ;
}
function hordeSettles(civ, c, victim) {
  civ.horde = false; civ.gov = 'kingdom'; civ.capital = c.id; c.origCiv = civ.id;
  recomputeMods(civ);
  civ.name = `Khanate of ${civ.root}`;
  log('civ', `The ${civ.adj} Horde settles in ${c.name} and founds the Khanate of ${civ.root}.`, { x: c.x, y: c.y, civ: civ.id, major: true });
  if (victim.alive) declareWar(civ.id, victim.id, { k: 'conquest', t: 'to finish what the horde began' });
}
function spawnNomads() {
  if (atNationCap()) return;
  for (let k = 0; k < 80; k++) {
    const t = rint(0, M.N - 1); if (M.site[t] < 120 || M.owner[t] >= 0) continue;
    const x = t % M.W, y = (t / M.W) | 0;
    if (tooClose(x, y, 12)) continue;
    const civ = createCiv({ t, pop: rint(150, 260) });
    const avgTech = Math.round(alive().reduce((s, c) => s + c.techs, 0) / Math.max(1, alive().length));
    civ.techs = Math.max(0, Math.floor(avgTech * 0.6)); civ.era = eraOf(civ); recomputeMods(civ);
    log('civ', `Wandering nomads settle the untamed lands and found the ${civ.name}.`, { x, y, civ: civ.id, major: true });
    return civ;
  }
}

// ---------------- religion ----------------
function foundReligion(c, prophet) {
  const civ = civOf(c); const L = civ.lang;
  const deity = word(L, 2, 2);
  const forms = [d => `${d}ism`, d => `Faith of ${d}`, d => `Cult of ${d}`, d => `Way of ${d}`, d => `${d} Mysteries`, d => `Church of ${d}`, d => `Path of the ${pick(['Sun', 'Moon', 'Stars', 'Flame', 'Serpent', 'Mountain', 'Sea', 'Storm', 'Oak', 'Raven', 'Eye'])}`, d => `Order of ${d}`];
  const used = G.religions.map(r => r.hue);
  let hue = rnd() * 360; for (let k = 0; k < 20; k++) { const h = rnd() * 360; if (used.every(u => Math.min(Math.abs(u - h), 360 - Math.abs(u - h)) > 35)) { hue = h; break; } }
  const t1 = rint(0, TENETS.length - 1); let t2 = rint(0, TENETS.length - 1); while (t2 === t1) t2 = rint(0, TENETS.length - 1);
  const R = { id: G.religions.length, name: pick(forms)(deity), deity, holy: c.id, holyName: c.name, prophet: prophet || personName(L), civ: civ.id, year: G.year, tenets: [t1, t2], hue, color: hsl2rgb(hue, 0.7, 0.62), followers: 0, cities: 0, parent: -1 };
  G.religions.push(R);
  c.faith = R.id;
  log('religion', `In ${c.name}, the prophet ${R.prophet} preaches the ${R.name} (${TENETS[t1].n}, ${TENETS[t2].n}).`, { x: c.x, y: c.y, civ: civ.id, major: true });
  Hooks.fx('faith', c.x, c.y);
  if (c.id === civ.capital || civ.religion < 0 || chance(0.4)) adoptReligion(civ, R.id);
  return R;
}
function adoptReligion(civ, rid, quiet) {
  if (civ.religion === rid) return;
  civ.religion = rid; recomputeMods(civ);
  const cap = cityMap.get(civ.capital);
  if (cap && cap.faith !== rid) cap.faith = rid;
  if (!quiet) log('religion', `The ${civ.name} embraces the ${G.religions[rid].name} as its state faith.`, { x: cap?.x, y: cap?.y, civ: civ.id, major: citiesOf(civ.id).length >= 3 });
}
function religionSpread(c) {
  const civ = civOf(c); const pres = {};
  for (const d of G.cities) {
    if (d === c || d.faith < 0) continue; const dd = Math.abs(d.x - c.x) + Math.abs(d.y - c.y); if (dd > 15) continue;
    pres[d.faith] = (pres[d.faith] || 0) + Math.sqrt(d.pop) * (1 + d.b.temple * 0.6) * civOf(d).mods.faith * ((typeof temperOf === 'function' ? temperOf(civOf(d)) : '') === 'zealous' ? 1.35 : 1) * ((civOf(d).fervorY || 0) > G.year && d.faith === civOf(d).religion ? 1.5 : 1) / (1 + dd / 3);
  }
  if (civ.religion >= 0) pres[civ.religion] = (pres[civ.religion] || 0) + Math.sqrt(c.pop) * 0.5 * civ.mods.faith;
  // allies carry a god's faith to each other, and an overlord's faith presses on its vassal
  if (typeof godOfRel === 'function' && !civ.horde) {
    for (const o of alive()) {
      if (o === civ || o.religion < 0 || o.horde) continue;
      const ov = civ.vassalOf === o.id;
      if (!ov) { const rr = G.rels.get(relKey(civ.id, o.id)); if (!rr || !rr.ally) continue; }
      if (!ov && godOfRel(o.religion) == null) continue;
      pres[o.religion] = (pres[o.religion] || 0) + Math.sqrt(c.pop) * (ov ? 0.8 : 0.3);
    }
  }
  const ownOf = () => c.faith >= 0 ? (pres[c.faith] || 0) * 0.5 + Math.sqrt(c.pop) * (1 + c.b.temple * 0.7) : Math.sqrt(c.pop) * 0.7;
  if (typeof godsSpread === 'function') godsSpread(c, pres, ownOf() * 1.15); // missionaries scale with how hard the city holds to its faith
  const own = ownOf();
  let best = -1, bv = own * 1.15 * (typeof godsResist === 'function' ? godsResist(c) : 1);
  for (const k in pres) if (+k !== c.faith && pres[k] > bv) { bv = pres[k]; best = +k; }
  if (best >= 0 && chance(0.3)) {
    const old = c.faith;
    c.faith = best;
    if (typeof godsConverted === 'function') godsConverted(c, old, best);
    if (c.id === civ.capital && civ.religion !== best) { adoptReligion(civ, best); }
  }
}
function religionYear() {
  for (const R of G.religions) { R.followers = 0; R.cities = 0; R.civs = new Set(); }
  for (const c of G.cities) if (c.faith >= 0) { const R = G.religions[c.faith]; R.followers += c.pop; R.cities++; R.civs.add(c.civ); }
  if (G.religions.length < 9) {
    const cands = G.cities.filter(c => c.pop > 650 && civOf(c).techs >= 3 && (c.faith < 0 || chance(0.15)) && !civOf(c).horde);
    if (cands.length && chance(0.025 + cands.filter(c => c.faith < 0).length * 0.006)) foundReligion(weightedPick(cands, c => c.pop * (c.faith < 0 ? 3 : 1)));
  }
  // schism
  for (const R of G.religions) {
    if (G.religions.length >= 13 || R.cities < 10 || R.civs.size < 3 || !chance(0.008)) continue;
    const civs = [...R.civs].map(i => G.civs[i]).filter(c => c.alive && c.religion === R.id && c.id !== R.civ);
    if (!civs.length) continue;
    const civ = pick(civs); const cap = cityMap.get(civ.capital); if (!cap) continue;
    const NR = foundReligionSilently(cap, R);
    for (const c of citiesOf(civ.id)) if (c.faith === R.id) c.faith = NR.id;
    civ.religion = NR.id; recomputeMods(civ);
    log('religion', `Great Schism! The ${civ.adj} break from the ${R.name} and found the ${NR.name}.`, { x: cap.x, y: cap.y, civ: civ.id, major: true });
    for (const o of alive()) if (o.religion === R.id) rel(o.id, civ.id).v -= 20;
    break;
  }
}
function foundReligionSilently(c, parentR) {
  const civ = civOf(c);
  const d = parentR.deity; let name = pick([`Reformed ${d}ism`, `${civ.adj} Church of ${d}`, `Orthodox ${d}ism`, `New Covenant of ${d}`, `${d}ite Heresy`, `True ${d}ism`]);
  if (G.religions.some(r => r.name === name)) name = `${civ.adj} ${d}ism`;
  const t1 = parentR.tenets[0]; let t2 = rint(0, TENETS.length - 1); if (t2 === t1) t2 = (t2 + 1) % TENETS.length;
  const hue = (parentR.hue + rrange(25, 50)) % 360;
  const R = { id: G.religions.length, name, deity: parentR.deity, holy: c.id, holyName: c.name, prophet: personName(civ.lang), civ: civ.id, year: G.year, tenets: [t1, t2], hue, color: hsl2rgb(hue, 0.7, 0.62), followers: 0, cities: 0, parent: parentR.id };
  G.religions.push(R); return R;
}

// ---------------- plague ----------------
function startPlague(c, divine) {
  const P = { id: G.plagues.length, name: `the ${pick(PLAGUE_A)} ${pick(PLAGUE_B)}`, start: G.year, deaths: 0, cities: 0, active: true, sev: rrange(0.6, 1.5) * (divine ? 1.3 : 1), origin: c.name };
  G.plagues.push(P);
  infect(c, P);
  log('plague', `${cap(P.name)} breaks out in ${c.name}!`, { x: c.x, y: c.y, civ: c.civ, major: true });
  return P;
}
function infect(c, P) { if (c.plague > 0) return; c.plague = rint(8, 22); c.plagueId = P.id; P.cities++; P.active = true; }
function plagueTick(c) {
  const P = G.plagues[c.plagueId]; const civ = civOf(c);
  const d = c.pop * 0.011 * P.sev * (1 - Math.min(0.75, civ.mods.health * 0.6));
  c.pop -= d; P.deaths += d;
  c.plague--;
  if (c.plague <= 0) { c.immune = G.year + 35; c.plagueId = -1; }
  if (chance(0.3)) {
    for (const o of G.cities) {
      if (o.plague > 0 || o.immune > G.year || o === c) continue;
      const dd = Math.abs(o.x - c.x) + Math.abs(o.y - c.y);
      const k = c.id < o.id ? c.id * 100000 + o.id : o.id * 100000 + c.id;
      const routed = G.routes.has(k);
      if ((dd < 11 || routed) && chance((routed ? 0.12 : 0.07) * P.sev)) infect(o, P);
    }
  }
}
function plagueYear() {
  for (const P of G.plagues) {
    if (!P.active) continue;
    if (!G.cities.some(c => c.plague > 0 && c.plagueId === P.id)) { P.active = false; P.end = G.year; log('plague', `${cap(P.name)} finally subsides, having claimed ${fmt(P.deaths)} lives across ${P.cities} settlements.`, { major: P.deaths > 2000 }); }
  }
}

// ---------------- the yearly cycle ----------------
function worldYear() {
  for (const civ of G.civs.slice()) if (civ.alive) civYearly(civ);
  if (typeof wallsYear === 'function') wallsYear();
  if (typeof marketYear === 'function') marketYear();
  diplomacyYear();
  religionYear();
  plagueYear();
  patronYear();
  godsYear();
  if (G.year % 5 === 0) fixColorClashes();
  riseFallYear();
  // fertility recovers
  if (G.year % 2 === 0) {
    for (let i = 0; i < M.N; i++) { const f = M.fert[i], b = M.fertBase[i]; if (f !== b) M.fert[i] = Math.abs(f - b) < 0.02 ? b : f + (b - f) * 0.12; }
    if (G.fertRegions) { G.fertRegions = G.fertRegions.filter(r => r.until > G.year); for (const r of G.fertRegions) Hooks.terrain(r.b); }
  }
  // routes decay
  for (const [k, r] of G.routes) { r.v *= 0.8; if (r.v < 2 || !cityMap.has(r.a) || !cityMap.has(r.b)) G.routes.delete(k); }
  // natural events
  if (G.year > 15 && chance(0.035)) spawnNomads();
  if (G.opts.hordes !== false && G.year > 120 && chance(0.006) && alive().length < nationCap() + 2) { for (let k = 0; k < 40; k++) { const t = rint(0, M.N - 1); if (isLand(t) && M.owner[t] < 0 && M.biome[t] !== B.MOUNTAIN) { spawnHorde(t, rint(400, 900) + G.year * 0.6); break; } } }
  if (G.opts.disasters !== false && G.year > 10 && chance(0.1)) naturalDisaster();
  storytellerYear(); droughtCataYear();
  // stats
  if (G.year % 2 === 0) recordStats();
  G._tradeYear = 0;
}
function recordStats() {
  const s = { y: G.year, pop: {}, total: 0, civs: 0, wars: G.wars.length, cities: G.cities.length, trade: G._tradeYear || 0 };
  for (const c of G.civs) if (c.alive) { s.pop[c.id] = Math.round(c.st.pop); s.total += c.st.pop; s.civs++; }
  G.stats.push(s);
  if (G.stats.length > 1200) G.stats = G.stats.filter((_, i) => i % 2 === 0);
  for (const c of G.civs) if (c.alive) {
    const h = c.hist; h.y.push(G.year); h.pop.push(Math.round(c.st.pop)); h.land.push(c.st.land); h.gold.push(Math.round(c.treasury)); h.army.push(Math.round(c.st.army));
    if (h.y.length > 600) for (const k in h) h[k] = h[k].filter((_, i) => i % 2 === 0);
  }
}

// ---------------- starting scenarios ----------------
const SCENARIOS = {
  dawn: { n: 'Dawn of Peoples', d: 'Scattered tribes, each with a single village, in a pristine world. The classic start.' },
  kingdoms: { n: 'Age of Kingdoms', d: 'Established bronze-age kingdoms with several towns each. Borders touch early; wars come quickly.' },
  cradle: { n: 'Cradle of Civilisation', d: 'All peoples begin crowded together in the most fertile valley. The rest of the world waits to be settled.' },
  empire: { n: 'Twilight of an Empire', d: 'A vast, ageing empire rules the heartland — corrupt, overstretched and without an heir. Hungry tribes watch from the frontier.' },
};
function setupScenario(opts) {
  const sc = opts.scenario || 'dawn';
  const n = opts.civs;
  if (sc === 'cradle') {
    let best = 0; for (let i = 0; i < M.N; i++) if (M.site[i] > M.site[best]) best = i;
    const cx = best % M.W, cy = (best / M.W) | 0;
    const cands = []; for (let i = 0; i < M.N; i++) { const x = i % M.W, y = (i / M.W) | 0; if (M.site[i] > 0 && M.mass[i] === M.mass[best] && Math.hypot(x - cx, y - cy) < 26) cands.push(i); }
    cands.sort((a, b) => M.site[b] - M.site[a]);
    const chosen = []; let minD = 7;
    while (chosen.length < n && minD > 3) { for (const t of cands) { if (chosen.length >= n) break; const x = t % M.W, y = (t / M.W) | 0; if (chosen.every(c => Math.hypot(c % M.W - x, ((c / M.W) | 0) - y) >= minD)) chosen.push(t); } minD *= 0.8; }
    for (const t of chosen) createCiv({ t, pop: rint(220, 320) });
    log('civ', `The world of ${M.name} awakens. In a single fertile valley, ${G.civs.length} peoples kindle their first fires side by side.`, { x: cx, y: cy, major: true });
    return;
  }
  const sites = findStartSites(sc === 'empire' ? n + 1 : n);
  if (sc === 'empire' && sites.length) {
    // the empire takes the best-scoring site; rivals are the sites furthest from it
    let bi = 0; sites.forEach((t, k) => { if (M.site[t] > M.site[sites[bi]]) bi = k; });
    const ct = sites.splice(bi, 1)[0];
    const emp = createCiv({ t: ct, pop: 3200, gov: 'empire', techs: 11, treasury: 900, traits: { agg: 0.6, exp: 0.9, com: 0.5, pie: 0.5, sci: 0.4 } });
    emp.era = eraOf(emp); recomputeMods(emp); updateCivName(emp);
    const cap = cityMap.get(emp.capital);
    for (let k = 0; k < 18; k++) {
      const src = pick(citiesOf(emp.id));
      const t = findSettleSite(emp, src); if (t < 0) continue;
      const c = foundCity(emp, t, rint(700, 1800), false); c.b.walls = rint(0, 2); c.b.temple = 1; c.b.farm = rint(0, 2);
    }
    for (const c of citiesOf(emp.id)) { c.stab = 38; c.food = c.pop * 0.5; }
    emp.decayUntil = G.year + 70;
    emp.ruler.age = 71; emp.ruler.traits = ['Paranoid', 'Greedy']; emp.heir = null; recomputeMods(emp);
    const far = sites.map(t => [t, Math.hypot(t % M.W - cap.x, ((t / M.W) | 0) - cap.y)]).sort((a, b) => b[1] - a[1]).slice(0, n - 1);
    for (const [t] of far) if (!tooClose(t % M.W, (t / M.W) | 0, 6)) createCiv({ t, pop: rint(220, 360), traits: { agg: rrange(0.5, 1), exp: rnd(), com: rnd(), pie: rnd(), sci: rnd() } });
    log('civ', `The world of ${M.name} lies in the long shadow of the ${emp.name}. Its ${rulerTitle(emp)}, ${rulerName(emp)}, is old and childless; ${G.civs.length - 1} hungry peoples watch from the frontier.`, { x: cap.x, y: cap.y, civ: emp.id, major: true });
    return;
  }
  for (const t of sites) createCiv({ t, pop: rint(170, 260) });
  if (sc === 'kingdoms') {
    for (const civ of G.civs) {
      civ.techs = rint(5, 8); civ.gov = 'kingdom'; civ.treasury = 200; civ.era = eraOf(civ); recomputeMods(civ); updateCivName(civ);
      const cap = cityMap.get(civ.capital); cap.pop = rint(900, 1500); cap.b.walls = 1; cap.b.granary = 1;
      for (let k = 0; k < rint(2, 4); k++) { const t = findSettleSite(civ, cap); if (t >= 0) foundCity(civ, t, rint(300, 600), false); }
    }
    log('civ', `The world of ${M.name} enters history in the Age of Kingdoms. ${G.civs.length} crowns eye one another across the borderlands.`, { major: true });
    return;
  }
  log('civ', `The world of ${M.name} awakens. ${G.civs.length} peoples kindle their first fires.`, { major: true });
}
