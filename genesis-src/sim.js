'use strict';
// ============================================================
//  SIMULATION CORE — state, cities, economy, units, warfare
// ============================================================
const Hooks = { log() { }, fx() { }, territory() { }, terrain() { }, toast() { } };
let G = null;
let cityMap = new Map();

function newGame(opts) {
  USED_NAMES.clear();
  genWorld(opts);
  G = {
    opts, year: 1, tick: 0, month: 0, civs: [], cities: [], units: [], religions: [], wars: [], ruins: [], wonders: [], plagues: [],
    log: [], annals: [], deeds: [], rels: new Map(), routes: new Map(), stats: [], nextCity: 1, nextUnit: 1, nextWar: 1, cityVer: 1, warCount: {},
    totals: { battles: 0, fallen: 0, founded: 0 }, worldName: M.name, patron: -1, milestones: {},
  };
  cityMap = new Map(); pathCache.clear();
  seedRng((opts.seed * 7919 + 13) >>> 0);
  setupScenario(opts);
  recomputeTerritory();
  for (const c of G.cities) computeYields(c);
}
function log(cat, text, o = {}) {
  if (G._actor === 1 && cat === 'god') cat = 'rival'; // the rival god's miracles are told as its deeds
  let x = o.x, y = o.y;
  const city = o.city != null ? (typeof o.city === 'object' ? o.city : cityMap.get(o.city)) : null;
  if (city && x == null) { x = city.x; y = city.y; }
  const e = { y: G.year, m: G.month, cat, text, x, yy: y, civ: o.civ, major: !!o.major, id: (G._logId = (G._logId || 0) + 1) };
  if (o.civs) e.civs = [...new Set(o.civs.filter(v => v != null && v >= 0))];
  else if (o.civ != null) e.civs = [o.civ];
  if (o.why) e.why = o.why;
  if (city) e.city = city.id;
  if (x != null) e.place = placeName(x, y, city);
  G.log.push(e); if (G.log.length > 4000) G.log.splice(0, 1000);
  if (e.major) { G.annals.push(e); if (G.annals.length > 3000) G.annals.splice(0, 500); }
  trackDeeds(e);
  Hooks.log(e);
  return e;
}
function placeName(x, y, city) {
  if (city) return city.name;
  if (!M || x == null) return '';
  const c = nearestCity(x, y, null, 9);
  if (c) return Math.hypot(c.x - x, c.y - y) < 1.5 ? c.name : `near ${c.name}`;
  const t = idx(clamp(Math.round(x), 0, M.W - 1), clamp(Math.round(y), 0, M.H - 1));
  const ms = M.mass[t] >= 0 ? M.masses[M.mass[t]] : null;
  if (ms && ms.name) return ms.name;
  return isWater(t) ? 'the open sea' : 'the wilderness';
}
const idx = (x, y) => y * M.W + x;
const civOf = c => G.civs[c.civ];
const alive = () => G.civs.filter(c => c.alive);

// ---------------- city lookup / caches ----------------
const _coCache = new Map();
function citiesOf(cid) {
  const e = _coCache.get(cid); if (e && e.v === G.cityVer) return e.list;
  const list = G.cities.filter(c => c.civ === cid); _coCache.set(cid, { v: G.cityVer, list }); return list;
}
function tooClose(x, y, r) { for (const c of citiesNear(x, y, r)) if (Math.hypot(c.x - x, c.y - y) < r) return c; return null; }
function nearestCity(x, y, filter, maxD = 1e9) { let b = null, bd = maxD; for (const c of G.cities) { if (filter && !filter(c)) continue; const d = Math.hypot(c.x - x, c.y - y); if (d < bd) { bd = d; b = c; } } return b; }

function findStartSites(n) {
  const cands = []; for (let i = 0; i < M.N; i++) if (M.site[i] > 0) cands.push(i);
  cands.sort((a, b) => M.site[b] - M.site[a]);
  const top = cands.slice(0, Math.max(n * 50, Math.floor(cands.length * 0.4)));
  let minD = Math.sqrt(cands.length / n) * 0.95; const chosen = [];
  while (chosen.length < n && minD > 3) {
    for (const t of shuffle(top.slice())) {
      if (chosen.length >= n) break;
      const x = t % M.W, y = (t / M.W) | 0;
      if (chosen.every(c => Math.hypot(c % M.W - x, ((c / M.W) | 0) - y) >= minD)) chosen.push(t);
    }
    minD *= 0.82;
  }
  return chosen;
}

// ---------------- cities ----------------
function foundCity(civ, t, pop, capital) {
  const x = t % M.W, y = (t / M.W) | 0;
  const c = {
    id: G.nextCity++, name: cityName(civ.lang), civ: civ.id, t, x, y, pop, food: pop * 0.3, wood: 30, stone: 20, ore: 10, oil: 0, garrison: pop * 0.03,
    stab: 65, stabT: 65, why: [], b: { farm: 0, granary: 0, temple: 0, walls: 0, market: 0, library: 0, harbor: 0, barracks: 0 },
    faith: civ.religion, plague: 0, plagueId: -1, immune: 0, founded: G.year, origCiv: civ.id, conqY: -999, unrest: 0, tiles: [t],
    Y: { food: 0, K: 0, wood: 0, stone: 0, ore: 0, gold: 0, lux: 0, horses: 0, urban: 0 }, besieged: -99, starving: 0, foodBal: 0,
    coastal: false, sc: sizeClass(pop), caravan: 0, disasterY: -99, hist: [], importFood: 0, peak: pop, migIn: 0, migOut: 0,
  };
  for (let k = 0; k < 8; k++) { const nx = x + DX8[k], ny = y + DY8[k]; if (inB(nx, ny)) { const b = M.biome[idx(nx, ny)]; if (b === B.SHALLOW || b === B.OCEAN) c.coastal = true; } }
  const ruin = G.ruins.findIndex(r => Math.hypot(r.x - x, r.y - y) < 2);
  if (ruin >= 0) { c.hist.push(`${G.year}: Built upon the ruins of ${G.ruins[ruin].name}`); G.ruins.splice(ruin, 1); }
  G.cities.push(c); cityMap.set(c.id, c); M.cityAt[t] = c.id; M.owner[t] = c.id; G.cityVer++;
  if (capital || civ.capital < 0) civ.capital = c.id;
  G.totals.founded++;
  tilesIn(x, y, 1.6, i => { if (M.owner[i] < 0 && M.elev[i] > 0.2) { M.owner[i] = c.id; if (i !== t) c.tiles.push(i); } });
  Hooks.territory();
  computeYields(c);
  Hooks.fx('found', x, y, civ.color);
  return c;
}
function destroyCity(c, cause) {
  const civ = civOf(c);
  G.cities.splice(G.cities.indexOf(c), 1); cityMap.delete(c.id); M.cityAt[c.t] = -1; G.cityVer++;
  for (const t of c.tiles) if (M.owner[t] === c.id) M.owner[t] = -1;
  G.ruins.push({ x: c.x, y: c.y, name: c.name, civName: civ.name, year: G.year, cause });
  if (G.ruins.length > 120) G.ruins.shift();
  for (const w of G.wonders) if (w.city === c.id) w.lost = true;
  if (civ.capital === c.id) { civ.capital = -1; relocateCapital(civ); }
  Hooks.territory(); Hooks.fx('destroy', c.x, c.y);
  if (!citiesOf(civ.id).length && !civ.horde) killCiv(civ, cause);
}
function relocateCapital(civ) {
  const cs = citiesOf(civ.id); if (!cs.length) return;
  const nc = cs.reduce((a, b) => a.pop > b.pop ? a : b);
  civ.capital = nc.id;
  for (const c of cs) c.stab = Math.max(0, c.stab - 8);
  if (nc.faith >= 0 && nc.faith !== civ.religion) adoptReligion(civ, nc.faith, true);
  log('civ', `${civ.name} moves its capital to ${nc.name}.`, { x: nc.x, y: nc.y, civ: civ.id });
}
function transferCity(c, newCiv) {
  const old = civOf(c);
  c.civ = newCiv; G.cityVer++;
  c.caravan = 0;
  if (old.capital === c.id) { old.capital = -1; relocateCapital(old); for (const oc of citiesOf(old.id)) oc.stab -= 10; }
  const nc = G.civs[newCiv];
  if (nc.capital < 0 || !cityMap.has(nc.capital)) nc.capital = c.id;
  Hooks.territory();
  if (!citiesOf(old.id).length && !old.horde) killCiv(old, `conquered by the ${nc.name}`);
}

function computeYields(c) {
  const civ = civOf(c), m = civ.mods; const tiles = c.tiles; const LABOR = 20;
  const n = Math.min(tiles.length, Math.ceil(c.pop / LABOR));
  let food = 30, K = 30, wood = 1, stone = 1, ore = 0, gold = 0, horses = 0; const lux = new Set();
  let fNow = 0, fBase = 0;
  for (let k = 0; k < tiles.length; k++) {
    const i = tiles[k], b = M.biome[i];
    let f = tileFood(i); if (BIO[b].water && c.b.harbor) f *= 1.6;
    if (k < n && !BIO[b].water) { fNow += M.fert[i]; fBase += M.fertBase[i]; }
    K += f; if (k < n) food += f;
    const bb = BIO[b]; wood += bb.wood; stone += bb.stone; ore += bb.ore;
    const r = M.res[i]; if (r >= 0) { const R = RES[r]; ore += R.ore || 0; gold += R.gold || 0; stone += R.stone || 0; if (R.lux) lux.add(r); if (R.horse) horses++; }
  }
  const lf = clamp(c.pop / (tiles.length * LABOR), 0.25, 1);
  const wy = typeof worksYield === 'function' ? worksYield(c, lf) : null; // mines, quarries, camps, pastures, plantations, wells
  if (wy) { ore += wy.ore; gold += wy.gold; stone += wy.stone; wood += wy.wood; horses += wy.horses; food += wy.food; K += wy.food; }
  const fm = m.food * (1 + 0.2 * c.b.farm) * (typeof isChosen === 'function' && isChosen(c.civ) ? 1.15 : 1) * (typeof nuclearWinter === 'function' && nuclearWinter() ? 0.67 : 1); // a god's Chosen People reap more; nuclear winter blights every harvest
  const urban = Math.max(0, c.pop - n * LABOR);
  c.fertLoss = fBase > 0 ? clamp(1 - fNow / fBase, 0, 1) : 0;
  c.Y = { food: food * fm, K: K * fm, wood: wood * lf * 1.5 * m.build, stone: stone * lf * 1.1 * m.build, ore: ore * lf * 1.1, gold: gold * lf * 4 + urban * 0.012, lux: lux.size + (wy ? wy.lux * 0.5 : 0), luxSet: [...lux], horses, urban, worked: n, oil: wy ? wy.oil * lf * 2 : 0, mineGold: gold * lf * 4 };
}

function cityMonthly(c) {
  const civ = civOf(c), m = civ.mods;
  const sieged = G.tick - c.besieged < 3;
  const cons = c.pop + c.garrison;
  let prod = c.Y.food * (sieged ? 0.35 : 1) * (c.plague > 0 ? 0.8 : 1);
  const bal = prod + c.importFood - cons;
  c.importFood *= 0.9;
  c.foodBal = bal;
  const store = c.pop * 0.6 * (1 + c.b.granary) + 50;
  c.food = Math.min(store, c.food + bal / 12);
  let starve = 0;
  if (c.food < 0) { starve = Math.min(c.pop * 0.04, -c.food * 0.35); c.food = 0; c.starving = Math.min(24, c.starving + 1); }
  else if (c.starving > 0) c.starving = Math.max(0, c.starving - 2);
  const sr = (prod - cons) / Math.max(1, cons);
  let birth = 0.052 * clamp(0.25 + sr, 0, 1.1) * (civ.golden > G.year ? 1.2 : 1) * (c.plague > 0 ? 0.6 : 1) * (typeof isChosen === 'function' && isChosen(civ.id) ? 1.3 : 1) * ((typeof decreeOf === 'function' ? decreeOf(civ) : null) === 'prosper' ? 1.2 : 1);
  if (c.pop < 60) birth += 0.02;
  const death = 0.022 * (1 - Math.min(0.6, m.health * 0.35)) + (c.pop > c.Y.K * 1.1 ? 0.01 : 0);
  c.pop = Math.max(0, c.pop + c.pop * (birth - death) / 12 - starve);
  // materials
  const cap = 160 + c.pop * 0.12;
  c.wood = Math.min(cap, c.wood + c.Y.wood / 12); c.stone = Math.min(cap, c.stone + c.Y.stone / 12); c.ore = Math.min(cap, c.ore + c.Y.ore / 12); if (c.Y.oil) c.oil = Math.min(cap, (c.oil || 0) + c.Y.oil / 12);
  // taxes
  { const k = (c.starving > 2 ? 0.5 : 1) * (sieged ? 0.3 : 1) * m.gold / 12, mg = Math.min(c.Y.gold, c.Y.mineGold || 0);
    earn(civ, 'tax', (c.pop * 0.011 * (1 + c.b.market * 0.5) + c.Y.gold - mg) * k); earn(civ, 'mines', mg * k); }
  // garrison
  const gT = c.pop * 0.025 * (1 + c.b.walls * 0.4 + c.b.barracks * 0.3) * (civ._atWar ? 1.7 : 1) * ((typeof decreeOf === 'function' ? decreeOf(civ) : null) === 'fortify' ? 1.6 : 1);
  if (c.garrison < gT && !sieged) { const d = Math.min(gT - c.garrison, c.pop * 0.003 + 0.5); c.garrison += d; c.pop -= d; }
  else if (c.garrison > gT * 1.5) { const d = (c.garrison - gT) * 0.1; c.garrison -= d; c.pop += d; }
  // stability drift
  c.stab += (c.stabT - c.stab) * 0.06;
  // plague
  if (c.plague > 0) plagueTick(c);
  if (c.pop < 12) destroyCity(c, c.starving ? 'abandoned in famine' : 'abandoned');
}

function calcStability(c) {
  const civ = civOf(c); const w = [];
  const add = (n, v) => { if (Math.abs(v) >= 0.5) w.push([n, Math.round(v)]); };
  add('Base', 56); add('Laws & customs', civ.mods.stab);
  if (c.starving > 2) add('Famine', -26); else if (c.foodBal > c.pop * 0.25) add('Plentiful food', 6);
  if (civ.religion >= 0 && c.faith !== civ.religion) add(c.faith >= 0 ? 'Religious minority' : 'Unconverted folk', c.faith >= 0 ? -12 * (civ.gov === 'theocracy' ? 1.6 : 1) : -4);
  if (c.origCiv !== c.civ) { const yrs = G.year - c.conqY; if (yrs < 70) add('Foreign rule', -22 * (1 - yrs / 70)); }
  const capc = cityMap.get(civ.capital);
  if (capc === c) add('Capital', 8);
  else if (capc) add('Distance from capital', -Math.min(18, Math.hypot(capc.x - c.x, capc.y - c.y) / 4.5));
  if (civ.weary > 0) add('War weariness', -civ.weary * 0.25);
  if (c.b.temple) add('Temple', 8);
  add('Luxuries', Math.min(12, civ.lux * 2));
  if (c.plague > 0) add('Plague', -15);
  if (civ.treasury < 0) add('Bankruptcy', -14);
  const n = citiesOf(civ.id).length;
  if (n > 8) add('Imperial overstretch', -Math.min(n > 24 ? Math.min(28, 16 + (n - 24) * 0.5) : 16, (n - 8) * (civ.gov === 'empire' ? 0.6 : 1.2)));
  if (civ.era >= 3 && c.id !== civ.capital && isColony(c, civ)) add('Overseas colony', -8);
  if (G.tick - c.besieged < 12) add('Under siege', -10);
  if (G.year - c.disasterY < 6) add('Recent disaster', -10);
  if (c.shortY >= G.year - 1) add('Shortages of timber and stone', -4);
  if (c.pop > c.Y.K * 1.05) add('Overcrowding', -6);
  if (civ.godBless > G.year) add('Divine favour', 15);
  if (civ.ruler && civ.ruler.age < 16) add('Child ruler', -6);
  if (civ.tribute && civ.tribute.until > G.year) add('Paying tribute', -5);
  if (c.fertLoss > 0.25) add('Failed harvests', -Math.round(c.fertLoss * 16));
  if (typeof isChosen === 'function' ? isChosen(civ.id) : G.patron === civ.id) add('Chosen of the gods', 10);
  { const d = (typeof decreeOf === 'function' ? decreeOf(civ) : null); if (d === 'fortify' || d === 'prosper') add('Decree: ' + (d === 'fortify' ? 'Fortify' : 'Prosper'), 6); else if (d === 'crusade') add('Decree: Crusade', -4); }
  if (civ.decayUntil > G.year) add('Imperial decay', -Math.round(14 * (civ.decayUntil - G.year) / 70) - 4);
  c.why = w;
  c.stabT = clamp(w.reduce((s, x) => s + x[1], 0), 0, 100);
}

function cityYearly(c) {
  const civ = civOf(c);
  computeYields(c);
  calcStability(c);
  const sc = sizeClass(c.pop);
  if (sc > c.sc && (sc >= 4 || (civ.id === G.patron && sc >= 1))) { log(civ.id === G.patron ? 'god' : 'found', `${civ.id === G.patron ? '🏘️ ' : ''}${c.name} (${civ.adj}) has grown into a ${SIZE_N[sc]}.`, { x: c.x, y: c.y, civ: civ.id, major: sc >= 6 || (civ.id === G.patron && sc >= 3), why: sc < SIZE_N.length - 1 ? `next: ${SIZE_N[sc + 1]} at ${fmt(SIZE_T[sc + 1])} people${SIZE_UNLOCK[sc] ? ' · now allows ' + SIZE_UNLOCK[sc] : ''}` : 'the greatest a city can be' }); c.hist.push(`${G.year}: Became a ${SIZE_N[sc]}`); }
  c.sc = sc; c.peak = Math.max(c.peak, c.pop);
  build(c);
  if (!c.caravan) cityTrade(c);
  migration(c);
  religionSpread(c);
  // revolts
  if (c.stab < 18) c.unrest++; else c.unrest = Math.max(0, c.unrest - 1);
  if (c.unrest >= 4 && c.stab < 15 && chance(typeof isChosen === 'function' && isChosen(c.civ) ? 0.08 : 0.2)) cityRevolt(c); // a god's Chosen People rarely rise up
  // spontaneous plague
  if (!c.plague && G.year > c.immune && c.pop > 2200 && chance(0.0022 * (c.pop / 2200) * (1 - Math.min(0.8, civ.mods.health)))) startPlague(c);
  // famine log
  if (c.starving >= 10 && c.pop > 500 && !c._famineLogged) {
    c._famineLogged = G.year;
    const why = famineCause(c);
    log('famine', `Famine grips ${c.name}; the granaries of the ${civ.adj} stand empty.`, { city: c, civ: civ.id, why, major: c.pop > 4000 });
  }
  if (c._famineLogged && G.year - c._famineLogged > 15) c._famineLogged = 0;
}

function famineCause(c) {
  if (c.fertLoss > 0.3) return `harvests have failed (${Math.round(c.fertLoss * 100)}% of farmland blighted${G.year - c.disasterY < 8 ? ' by disaster' : ''})`;
  if (G.tick - c.besieged < 12) return 'enemy armies besiege the city and burn its fields';
  if (c.pop > c.Y.K) return `the population (${fmt(c.pop)}) has outgrown what its land can feed (${fmt(c.Y.K)})`;
  if (c.plague > 0) return 'plague has left the fields untended';
  return 'too few hands work too little land';
}
function build(c) {
  const civ = civOf(c), m = civ.mods;
  const opts = [];
  for (const k in BUILDINGS) {
    const Bd = BUILDINGS[k]; if (c.b[k] >= Bd.max) continue; if (Bd.req && !m.unlock[Bd.req]) continue;
    if ((SIZE_REQ[k] || 0) > c.sc) continue; // too small for it yet
    if (k === 'harbor' && !c.coastal) continue;
    if (k === 'barracks') { // nations build camps sparingly: level II at war or under a martial decree, an army base only in the capital under one
      const dk = typeof decreeOf === 'function' ? decreeOf(civ) : null, martial = dk === 'crusade' || dk === 'fortify';
      if (c.b.barracks >= 1 + (civ._atWar || martial ? 1 : 0) + (martial && c.id === civ.capital ? 1 : 0)) continue;
    }
    const lvl = c.b[k] + 1, cost = {}; let ok = true;
    for (const r in Bd.cost) { cost[r] = Bd.cost[r] * lvl * (1 + c.sc * 0.25); if (r === 'gold' ? !goldOk(civ, cost[r]) : c[r] < cost[r]) ok = false; }
    if (!ok) continue;
    let p = 1;
    if (k === 'farm') p = c.foodBal < c.pop * 0.2 ? 5 : 2;
    if (k === 'granary') p = c.starving ? 4 : 1.5;
    if (k === 'temple') p = c.stab < 45 ? 5 : 1 + civ.traits.pie;
    if (k === 'walls') p = civ._atWar ? 5 : (c.sc >= 2 ? 1.5 : 0.4) * ((typeof decreeOf === 'function' ? decreeOf(civ) : null) === 'fortify' ? 5 : 1);
    if (k === 'market') p = 1 + civ.traits.com * 2;
    if (k === 'library') p = 1 + civ.traits.sci * 2;
    if (k === 'harbor') p = 2;
    if (k === 'barracks') p = civ.traits.agg * 2 + ((typeof decreeOf === 'function' ? decreeOf(civ) : null) === 'crusade' || (typeof decreeOf === 'function' ? decreeOf(civ) : null) === 'fortify' ? 3 : 0);
    opts.push([k, cost, p]);
  }
  if (typeof workOptions === 'function' && !civ.horde) for (const o of workOptions(c)) { let ok = true; for (const r in o[1]) if (r === 'gold' ? !goldOk(civ, o[1][r]) : c[r] < o[1][r]) ok = false; if (ok) opts.push(o); }
  const ch = weightedPick(opts, o => o[2]); if (!ch) return;
  for (const r in ch[1]) { if (r === 'gold') spend(civ, 'build', ch[1][r]); else c[r] -= ch[1][r]; }
  if (ch[0].startsWith('work:')) { buildWork(c, ch[0]); computeYields(c); return; }
  c.b[ch[0]]++;
  if (ch[0] === 'walls' && c.b.walls === 3 && c.sc >= 3) log('econ', `Mighty walls now ring ${c.name}.`, { x: c.x, y: c.y, civ: civ.id });
}

// ---------------- trade & migration ----------------
function needOf(d, g) {
  if (g === 'food') return d.starving ? 1 : (d.foodBal < 0 ? 0.6 : (d.food < d.pop * 0.15 ? 0.25 : 0));
  if (g === 'wood') return d.wood < 40 ? 0.45 : 0;
  if (g === 'stone') return d.stone < 30 ? 0.35 : 0;
  if (g === 'ore') return d.ore < 25 ? (civOf(d)._atWar ? 0.8 : 0.35) : 0;
  if (g === 'oil') return civOf(d).era >= 6 && (d.oil || 0) < 20 ? (civOf(d)._atWar ? 0.9 : 0.4) : 0;
  if (g === 'lux') return 0.2;
  return 0;
}
// Spatial grid of cities (16-tile cells), rebuilt at most once per tick — avoids scanning every city in the world
const CG = { v: -1, g: null, cells: new Map(), S: 16 };
function citiesNear(x, y, r) { // every city within r tiles of (x, y)
  if (CG.v !== G.cityVer || CG.g !== G) {
    CG.cells.clear(); CG.v = G.cityVer; CG.g = G;
    for (const c of G.cities) { const k = ((c.x / CG.S) | 0) * 4096 + ((c.y / CG.S) | 0); let a = CG.cells.get(k); if (!a) CG.cells.set(k, a = []); a.push(c); }
  }
  const out = [], x0 = ((x - r) / CG.S) | 0, x1 = ((x + r) / CG.S) | 0, y0 = ((y - r) / CG.S) | 0, y1 = ((y + r) / CG.S) | 0;
  for (let gx = Math.max(0, x0); gx <= x1; gx++) for (let gy = Math.max(0, y0); gy <= y1; gy++) { const a = CG.cells.get(gx * 4096 + gy); if (a) for (const c of a) if (Math.hypot(c.x - x, c.y - y) <= r) out.push(c); }
  return out;
}
function cityTrade(c) {
  if (G.tick - c.besieged < 12) return;
  const civ = civOf(c);
  const goods = [];
  if (c.food > c.pop * 0.35 && c.foodBal > 0) goods.push('food');
  if (c.wood > 120) goods.push('wood'); if (c.stone > 120) goods.push('stone'); if (c.ore > 70) goods.push('ore'); if ((c.oil || 0) > 60) goods.push('oil');
  if (c.Y.lux > 0 || c.b.market) goods.push('lux');
  if (!goods.length) return;
  const range = 26 + civ.mods.naval * 8 + civ.mods.trade * 4;
  let best = null, bs = 0, bg = null;
  for (const d of citiesNear(c.x, c.y, range)) {
    if (d === c) continue; const dd = Math.hypot(d.x - c.x, d.y - c.y); if (dd > range || dd < 2) continue;
    const foreign = d.civ !== c.civ;
    if (foreign) { const r = rel(c.civ, d.civ); if (r.war || r.v < -25 || r.embargo > G.year) continue; }
    if (G.tick - d.besieged < 6) continue;
    for (const g of goods) {
      let need = needOf(d, g); if (g === 'lux' && (!foreign || d.Y.luxSet && d.Y.luxSet.length >= c.Y.lux && !c.b.market)) need *= 0.3;
      if (need <= 0) continue;
      const s = need * (1 + (foreign ? 0.4 * civ.traits.com : 0)) / (1 + dd / 14) * (rnd() * 0.5 + 0.75) * (d.id === c._tp ? 1.6 : 1); // established partners are preferred (and their road is already known)
      if (s > bs) { bs = s; best = d; bg = g; }
    }
  }
  if (!best || bs < 0.03) return;
  let amt;
  if (bg === 'food') { amt = Math.min(c.food * 0.45, best.pop * 0.4 + 30); c.food -= amt; }
  else if (bg === 'lux') amt = 20 + c.Y.lux * 15 + c.pop * 0.01;
  else { amt = c[bg] * 0.45; c[bg] -= amt; }
  c._tp = best.id;
  const u = spawnUnit('caravan', c.civ, c.t, best.t, { home: c.id, target: best.id, good: bg, amt });
  if (u) c.caravan = u.id; else if (bg !== 'lux') c[bg] += amt;
}
function caravanArrive(u) {
  const d = cityMap.get(u.target), src = cityMap.get(u.home);
  if (src && src.caravan === u.id) src.caravan = 0;
  if (!d) return;
  const civA = G.civs[u.civ], civB = civOf(d);
  if (u.good === 'food') { d.food += u.amt; d.importFood += u.amt * 0.5; if (d.starving > 6 && u.amt > 80) log('econ', `A ${civA.adj} food caravan relieves the starving people of ${d.name}.`, { x: d.x, y: d.y, civ: d.civ }); }
  else if (u.good !== 'lux') d[u.good] = (d[u.good] || 0) + u.amt;
  const dd = Math.hypot(d.x - u.sx, d.y - u.sy);
  const profit = (u.amt * 0.12 + dd * 0.9) * civA.mods.trade * (u.good === 'lux' ? 1.6 : 1);
  earn(civA, 'trade', profit * 0.6); earn(civB, 'trade', profit * 0.4 * civB.mods.trade);
  if (civA.id !== civB.id) {
    const r = rel(civA.id, civB.id);
    r.traded = true;
    r.trade += profit;
  }
  const a = Math.min(u.home, d.id), b = Math.max(u.home, d.id), k = a * 100000 + b;
  let rt = G.routes.get(k); if (!rt) { rt = { a, b, v: 0, t: 0 }; G.routes.set(k, rt); }
  rt.v += profit; rt.t = G.tick;
  G._tradeYear = (G._tradeYear || 0) + profit;
}
function migration(c) {
  const civ = civOf(c);
  let push = 0;
  if (c.starving > 3) push += 0.08; if (c.stab < 30) push += (30 - c.stab) / 600; if (c.plague > 0) push += 0.03; if (G.tick - c.besieged < 12) push += 0.04;
  if (c.pop > c.Y.K * 1.05) push += 0.02;
  if (push <= 0 || c.pop < 150) return;
  let best = null, bs = -1e9;
  for (const d of G.cities) {
    if (d === c) continue; const dd = Math.hypot(d.x - c.x, d.y - c.y); if (dd > 30) continue;
    if (d.civ !== c.civ && atWar(d.civ, c.civ)) continue;
    const s = d.stab + (d.foodBal / Math.max(1, d.pop)) * 60 - (d.starving ? 50 : 0) - (d.plague ? 40 : 0) - dd * 1.2 + (d.civ === c.civ ? 10 : 0) + (d.faith === c.faith ? 6 : 0);
    if (s > bs) { bs = s; best = d; }
  }
  if (!best || bs < c.stab) return;
  const n = Math.floor(c.pop * Math.min(0.15, push));
  if (n < 20) return;
  const u = spawnUnit('migrant', c.civ, c.t, best.t, { home: c.id, target: best.id, pop: n, reason: c.starving > 3 ? 'famine' : c.plague ? 'plague' : G.tick - c.besieged < 12 ? 'war' : 'unrest' });
  if (!u) return;
  c.pop -= n; c.migOut += n;
  if (n > 250) log('econ', `${fmt(n)} refugees flee ${c.name}, seeking a new life in ${best.name}.`, { city: c, civ: c.civ, civs: [c.civ, best.civ], why: { famine: 'famine has emptied the granaries', plague: 'plague stalks the streets', war: 'war has come to their gates', unrest: 'the city is torn by unrest' }[u.reason], major: n > 1500 });
  if (u.reason === 'famine' || u.reason === 'war') { G.refugees = (G.refugees || 0) + n; }
}

// ---------------- territory ----------------
// Each city projects influence through a bounded Dijkstra flood (terrain slows it).
// The work is time-sliced: 1/12 of the cities are flooded each month and the result
// is committed once a year, so no single tick pays for the whole world.
let _terBest = null, _terNew = null, _terCost = null, _terStamp = null, _terSt = 0;
let _cyBest = null, _cyNew = null, _cyYear = -1;
const _terHeap = new MinHeap();
function floodCity(c, best, newO) {
  const { W, H } = M; const civ = civOf(c);
  const gk = cityGap() / 5.4; // provinces reach further on sparser (smaller) worlds
  const R = clamp((1.8 + Math.sqrt(c.pop) / 9 + (civ.mods.stab > 8 ? 0.5 : 0)) * gk, 2, 8.5 * gk);
  const str = Math.sqrt(c.pop + 60) * (c.id === civ.capital ? 1.25 : 1) * (0.7 + c.stab / 160);
  const heap = _terHeap; _terSt++; heap.clear();
  _terCost[c.t] = 0; _terStamp[c.t] = _terSt; heap.push(c.t, 0);
  const biome = M.biome, owner = M.owner, WM = M.wall;
  while (heap.size) {
    const cst = heap.peekKey(); const i = heap.pop(); if (cst > _terCost[i]) continue;
    const sc = i === c.t ? 1e9 : str / (1 + cst * 0.75) * (owner[i] === c.id ? 1.18 : 1);
    if (sc > best[i]) { best[i] = sc; newO[i] = c.id; }
    const x = i % W, y = (i / W) | 0;
    for (let k = 0; k < 8; k++) {
      const nx = x + DX8[k], ny = y + DY8[k]; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const j = ny * W + nx; const b = biome[j];
      const mc = TER_MC[b];
      let nc = cst + mc * (k >= 4 ? 1.414 : 1);
      if (WM && WM[j] && M.wallHp[j] > 0 && M.wallCiv[j] !== civ.id) nc += 3; // a foreign wall holds its border
      if (nc > R) continue;
      if (_terStamp[j] !== _terSt || nc < _terCost[j]) { _terStamp[j] = _terSt; _terCost[j] = nc; heap.push(j, nc); }
    }
  }
}
const TER_MC = new Float32Array(32).fill(1);
(() => { TER_MC[B.MOUNTAIN] = 2.6; TER_MC[B.HILLS] = 1.5; TER_MC[B.FOREST] = TER_MC[B.JUNGLE] = TER_MC[B.SWAMP] = 1.3; TER_MC[B.SHALLOW] = TER_MC[B.LAKE] = 1.25; TER_MC[B.OCEAN] = 2.5; TER_MC[B.DEEP] = 99; })();
function terArrays() {
  const N = M.N;
  if (!_terBest || _terBest.length !== N) { _terBest = new Float32Array(N); _terNew = new Int32Array(N); _terCost = new Float32Array(N); _terStamp = new Uint32Array(N); _cyBest = new Float32Array(N); _cyNew = new Int32Array(N); _cyYear = -1; }
}
function recomputeTerritory() {
  terArrays();
  _terBest.fill(0); _terNew.fill(-1);
  for (const c of G.cities) floodCity(c, _terBest, _terNew);
  commitTerritory(_terNew);
}
function territoryBegin() { terArrays(); _cyBest.fill(0); _cyNew.fill(-1); _cyYear = G.year; for (const c of G.cities) c._terCyc = -1; }
function territoryTick() {
  terArrays();
  if (G.month === 0 || _cyYear !== G.year) territoryBegin();
  for (const c of G.cities) if (c.id % 12 === G.month && c._terCyc !== _cyYear) { floodCity(c, _cyBest, _cyNew); c._terCyc = _cyYear; }
  if (G.month === 11) {
    for (const c of G.cities) if (c._terCyc !== _cyYear) { floodCity(c, _cyBest, _cyNew); c._terCyc = _cyYear; }
    commitTerritory(_cyNew);
  }
}
function commitTerritory(newO) {
  const { N, W, H } = M;
  let changed = false;
  for (const c of G.cities) c.tiles = [];
  for (let i = 0; i < N; i++) {
    let o = newO[i]; if (o >= 0 && !cityMap.has(o)) o = -1;
    if (o !== M.owner[i]) { changed = true; M.owner[i] = o; }
    if (o >= 0) cityMap.get(o).tiles.push(i);
  }
  for (const c of G.cities) {
    if (M.owner[c.t] !== c.id) { const p = M.owner[c.t]; if (p >= 0) { const pc = cityMap.get(p); pc.tiles.splice(pc.tiles.indexOf(c.t), 1); } M.owner[c.t] = c.id; c.tiles.push(c.t); changed = true; }
    const f = c.tiles.map(tileFood); const ord = c.tiles.map((t, k) => k).sort((a, b) => f[b] - f[a]); c.tiles = ord.map(k => c.tiles[k]);
  }
  // borders between civs
  for (const r of G.rels.values()) r.border = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, o = M.owner[i]; if (o < 0) continue;
    const ca = cityMap.get(o).civ;
    if (x + 1 < W) { const o2 = M.owner[i + 1]; if (o2 >= 0 && o2 !== o) { const cb = cityMap.get(o2).civ; if (cb !== ca) rel(ca, cb).border++; } }
    if (y + 1 < H) { const o2 = M.owner[i + W]; if (o2 >= 0 && o2 !== o) { const cb = cityMap.get(o2).civ; if (cb !== ca) rel(ca, cb).border++; } }
  }
  if (changed) Hooks.territory();
}

// ---------------- pathfinding ----------------
function moveCost(i, naval) {
  const b = M.biome[i];
  if (b <= B.LAKE) {
    if (b === B.LAKE || b === B.SHALLOW) return naval >= 1 ? 0.8 : Infinity;
    if (b === B.OCEAN) return naval >= 2 ? 0.7 : Infinity;
    return naval >= 3 ? 0.6 : Infinity;
  }
  return BIO[b].move;
}
let AS_g, AS_from, AS_stamp, AS_closed, AS_cur = 0; const AS_heap = new MinHeap(4096);
function findPath(s, t, naval, maxNodes = 30000) {
  const { W, H, N } = M;
  if (s === t) return [t];
  if (!AS_g || AS_g.length !== N) { AS_g = new Float32Array(N); AS_from = new Int32Array(N); AS_stamp = new Uint32Array(N); AS_closed = new Uint32Array(N); AS_cur = 0; }
  AS_cur++;
  const tx = t % W, ty = (t / W) | 0;
  const hf = naval > 0 ? 0.6 : 1;
  const h = i => { const dx = Math.abs(i % W - tx), dy = Math.abs(((i / W) | 0) - ty); return (Math.max(dx, dy) + 0.414 * Math.min(dx, dy)) * hf; };
  const heap = AS_heap; heap.clear(); AS_g[s] = 0; AS_stamp[s] = AS_cur; AS_from[s] = -1; heap.push(s, h(s));
  let n = 0;
  while (heap.size) {
    const i = heap.pop(); if (AS_closed[i] === AS_cur) continue; AS_closed[i] = AS_cur;
    if (i === t) { const path = []; let k = t; while (k !== s && k >= 0) { path.push(k); k = AS_from[k]; } path.reverse(); return path; }
    if (++n > maxNodes) return null;
    const x = i % W, y = (i / W) | 0; const wi = M.biome[i] <= B.LAKE;
    for (let k = 0; k < 8; k++) {
      const nx = x + DX8[k], ny = y + DY8[k]; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const j = ny * W + nx; if (AS_closed[j] === AS_cur) continue;
      let c = j === t ? 1 : moveCost(j, naval); if (c === Infinity) continue;
      if (!wi && M.biome[j] <= B.LAKE) c += 4;
      const g = AS_g[i] + c * (k >= 4 ? 1.414 : 1);
      if (AS_stamp[j] !== AS_cur || g < AS_g[j]) { AS_stamp[j] = AS_cur; AS_g[j] = g; AS_from[j] = i; heap.push(j, g + h(j)); }
    }
  }
  return null;
}
const pathCache = new Map();
function cachedPath(s, t, naval) {
  const k = (s * M.N + t) * 4 + Math.min(3, naval);
  const hit = pathCache.get(k);
  if (hit !== undefined) { pathCache.delete(k); pathCache.set(k, hit); return hit; } // LRU touch
  // the reverse journey is the same road: reuse it instead of searching again
  const rk = (t * M.N + s) * 4 + Math.min(3, naval), rh = pathCache.get(rk);
  let p;
  if (rh !== undefined) { if (rh === null) p = null; else { p = rh.slice(0, -1).reverse(); p.push(t); } }
  else p = findPath(s, t, naval, 9000);
  if (pathCache.size > 30000) { let n = 0; for (const key of pathCache.keys()) { pathCache.delete(key); if (++n > 4000) break; } }
  pathCache.set(k, p); return p;
}

// ---------------- units ----------------
function spawnUnit(type, civ, from, to, extra) {
  const naval = G.civs[civ].mods.naval;
  const path = type === 'army' ? [] : cachedPath(from, to, naval);
  if (!path) return null;
  const x = from % M.W, y = (from / M.W) | 0;
  const u = Object.assign({ id: G.nextUnit++, type, civ, x, y, ox: x, oy: y, sx: x, sy: y, t: from, path, pi: 0, state: 'move', dest: to, speed: SPEED[type] }, extra);
  G.units.push(u); return u;
}
function moveAlong(u) {
  const naval = G.civs[u.civ].mods.naval;
  let mp = u.speed;
  while (mp > 0 && u.pi < u.path.length) {
    const t = u.path[u.pi]; const tx = t % M.W, ty = (t / M.W) | 0;
    const cost = moveCost(t, Math.max(naval, 1));
    if (cost === Infinity) { u.pi = u.path.length; u.stuck = true; break; }
    if (u.type === 'army' && wallBlocks(u, t)) break; // an enemy wall or fort: it must be battered down first
    const dx = tx - u.x, dy = ty - u.y, d = Math.hypot(dx, dy);
    const step = mp / cost;
    if (d <= step) { u.x = tx; u.y = ty; mp -= d * cost; u.pi++; }
    else { u.x += dx / d * step; u.y += dy / d * step; mp = 0; }
  }
  u.t = idx(clamp(Math.round(u.x), 0, M.W - 1), clamp(Math.round(u.y), 0, M.H - 1));
  u.sea = M.biome[u.t] <= B.LAKE;
  return u.pi >= u.path.length;
}
function updateUnits() {
  const us = G.units;
  // field battles
  const armies = us.filter(u => u.type === 'army' && !u.dead);
  for (const u of armies) { u.engaged = 0; u._war = G.civs[u.civ]._atWar; }
  const cars = armies.some(a => a._war) ? us.filter(u => u.type === 'caravan' && !u.dead) : [];
  for (let i = 0; i < armies.length; i++) {
    const a = armies[i];
    for (let j = i + 1; j < armies.length; j++) {
      const b = armies[j]; if (a.civ === b.civ || a.dead || b.dead) continue;
      if (Math.abs(a.x - b.x) > 1.4 || Math.abs(a.y - b.y) > 1.4) continue;
      if (!atWar(a.civ, b.civ)) continue;
      fieldBattle(a, b);
    }
    // raid caravans
    if (!a.dead && a._war) for (const c of cars) if (!c.dead && c.civ !== a.civ && Math.abs(c.x - a.x) < 1.2 && Math.abs(c.y - a.y) < 1.2 && atWar(a.civ, c.civ)) { c.dead = true; earn(G.civs[a.civ], 'plunder', 15); const s = cityMap.get(c.home); if (s && s.caravan === c.id) s.caravan = 0; Hooks.fx('battle', c.x, c.y); }
  }
  for (const u of us) {
    if (u.dead) continue;
    u.ox = u.x; u.oy = u.y;
    if (u.type === 'army') { if (!u.engaged) armyTick(u); continue; }
    if (moveAlong(u)) {
      u.dead = true;
      if (u.stuck) { const s = cityMap.get(u.home); if (s && s.caravan === u.id) s.caravan = 0; continue; }
      if (u.type === 'caravan') caravanArrive(u);
      else if (u.type === 'migrant') { const d = cityMap.get(u.target) || nearestCity(u.x, u.y, c => c.civ === u.civ || !atWar(c.civ, u.civ), 30); if (d) { d.pop += u.pop; d.migIn += u.pop; } }
      else if (u.type === 'settler') settlerArrive(u);
    }
  }
  if (G.tick % 3 === 0) G.units = us.filter(u => !u.dead);
}
function settlerArrive(u) {
  const civ = G.civs[u.civ]; if (!civ.alive) return;
  let t = u.dest; const x = t % M.W, y = (t / M.W) | 0;
  const o = M.owner[t]; const oc = o >= 0 ? cityMap.get(o) : null;
  if (tooClose(x, y, cityGap() - 0.9) || (oc && oc.civ !== civ.id) || isWater(t)) {
    const home = nearestCity(u.x, u.y, c => c.civ === civ.id, 40); if (home) home.pop += u.pop; return;
  }
  const c = foundCity(civ, t, u.pop, false);
  c.hist.push(`${G.year}: Founded by settlers from ${u.fromName}`);
  log('found', `${civ.adj} settlers from ${u.fromName} found ${c.name}.`, { x, y, civ: civ.id });
}

// ---------------- armies & war ----------------
// Armies have soldiers, equipment and morale. Strength depends on the nation's military
// technology and ruler, equipment (ore & horses), terrain, home ground and divine favour.
// Outside friendly land they suffer attrition that grows with distance from supply, in
// winter and when the homeland starves. Broken armies retreat instead of fighting on.
function makeArmy(civId, city, soldiers, equip) {
  const u = spawnUnit('army', civId, city.t, city.t, { home: city.id, soldiers, start: soldiers, equip, target: -1, nextRT: 0, morale: 1, supD: 0 });
  return u;
}
function armyPower(u) {
  const civ = G.civs[u.civ];
  return u.soldiers * civ.mods.mil * u.equip * (0.45 + 0.55 * (u.morale ?? 1)) * (civ.patronArms > G.year ? 1.5 : 1) * ((typeof decreeOf === 'function' ? decreeOf(civ) : null) === 'crusade' ? 1.15 : 1);
}
function terrainDef(t) { const b = M.biome[t]; return b === B.MOUNTAIN ? 1.4 : b === B.HILLS ? 1.25 : (b === B.FOREST || b === B.JUNGLE || b === B.TAIGA || b === B.SWAMP) ? 1.12 : M.river[t] ? 1.1 : 1; }
function terrainWord(t) { const b = M.biome[t]; return b === B.MOUNTAIN ? 'in the mountain passes' : b === B.HILLS ? 'in the hills' : (b === B.FOREST || b === B.TAIGA) ? 'in the forest' : b === B.JUNGLE ? 'in the jungle' : b === B.SWAMP ? 'in the marshes' : M.river[t] ? 'at the river crossing' : 'on the open field'; }
function homeBonus(u) { const o = M.owner[u.t]; const c = o >= 0 ? cityMap.get(o) : null; return c && c.civ === u.civ ? 1.12 : 1; }
function fieldBattle(a, b) {
  a.engaged = b.engaged = 1;
  // the side that was standing still holds the ground
  // technology gap (muskets against spears…) and dug-in trench lines count heavily
  const pa = armyPower(a) * homeBonus(a) * (a.state === 'siege' ? terrainDef(a.t) : 1) * ageEdge(a.civ, b.civ) * trenchDef(a, b.civ) * rrange(0.8, 1.2);
  const pb = armyPower(b) * homeBonus(b) * (b.state === 'siege' ? terrainDef(b.t) : terrainDef(b.t) * 0.5 + 0.5) * ageEdge(b.civ, a.civ) * trenchDef(b, a.civ) * rrange(0.8, 1.2);
  const la = Math.min(a.soldiers, pb * 0.07), lb = Math.min(b.soldiers, pa * 0.07);
  a.soldiers -= la; b.soldiers -= lb;
  a.morale = Math.max(0, (a.morale ?? 1) - la / Math.max(1, a.start) * 1.3 - (pb > pa ? 0.02 : 0));
  b.morale = Math.max(0, (b.morale ?? 1) - lb / Math.max(1, b.start) * 1.3 - (pa > pb ? 0.02 : 0));
  warCas(a.civ, b.civ, la, lb);
  if (chance(0.5)) Hooks.fx('battle', (a.x + b.x) / 2, (a.y + b.y) / 2);
  // one outcome per battle: if both sides would break, the stronger one holds the field
  const st = x => x.soldiers < 12 || x.soldiers < x.start * 0.12 ? 'destroyed' : (x.morale < 0.28 || x.soldiers < x.start * 0.3) ? 'broken' : null;
  let fa = st(a), fb = st(b);
  if (fa && fb) { if (pa >= pb && fa === 'broken') fa = null; else if (pb > pa && fb === 'broken') fb = null; }
  const pl = (fa || fb) ? nearestCity((a.x + b.x) / 2, (a.y + b.y) / 2, null, 30) : null;
  const place = pl ? `Battle of ${pl.name}` : 'Battle in the wilds';
  if (fa === 'destroyed' && fb === 'destroyed') {
    a.dead = b.dead = true;
    if (a.start > 180 || b.start > 180) { G.totals.battles++; log('war', `${place}: the ${G.civs[a.civ].adj} and ${G.civs[b.civ].adj} armies destroy each other.`, { x: a.x, y: a.y, civ: a.civ, civs: [a.civ, b.civ], why: `${fmt(a.start)} against ${fmt(b.start)}, ${terrainWord(a.t)}; neither side would yield`, major: a.start + b.start > 3000 }); }
    return;
  }
  for (const [x, y, f] of [[a, b, fa], [b, a, fb]]) {
    if (!f) continue;
    const destroyed = f === 'destroyed'; const fleeing = !!x.retreating;
    if (destroyed) x.dead = true; else { goHome(x); x.retreating = true; }
    const w = findWar(x.civ, y.civ); if (w) { w.battles = w.battles || {}; w.battles[y.civ] = (w.battles[y.civ] || 0) + 1; }
    if (x.start > 180) {
      const W1 = G.civs[y.civ], L1 = G.civs[x.civ];
      G.totals.battles++;
      if (W1.ruler) W1.ruler.deeds.won++;
      const lost = x.start - x.soldiers;
      const why = `${fmt(y.start)} ${W1.adj} against ${fmt(x.start)} ${L1.adj}, ${terrainWord(x.t)}${W1.patronArms > G.year ? '; the victors fought with divine blessing' : ''}${L1.famine > 0.3 ? '; the losers were weakened by famine at home' : ''}${(y.morale ?? 1) < 0.5 ? '; the victors too were badly mauled' : ''}`;
      log('war', destroyed && fleeing ? `${place}: the retreating ${L1.adj} army is caught and cut down by the ${W1.adj}.` : destroyed ? `${place}: the ${W1.adj} army annihilates the ${L1.adj} host.` : `${place}: the ${L1.adj} army breaks and retreats before the ${W1.adj} (${fmt(lost)} lost).`, { x: x.x, y: x.y, civ: y.civ, civs: [y.civ, x.civ], why, major: x.start > 1500 });
      if (L1.ruler && chance(0.04) && !L1.horde) rulerDies(L1, 'slain in battle');
    }
  }
}
function warCas(a, b, la, lb) {
  const w = findWar(a, b); if (!w) return;
  w.fought = 1;
  w.cas[a] = (w.cas[a] || 0) + la; w.cas[b] = (w.cas[b] || 0) + lb;
}
function enemyCivIds(cid) {
  const out = [];
  for (const o of G.civs) { if (!o.alive || o.id === cid) continue; if (atWar(cid, o.id)) out.push(o.id); }
  return out;
}
function supplyDist(u) {
  let d = 1e9; for (const c of citiesOf(u.civ)) { const dd = Math.abs(c.x - u.x) + Math.abs(c.y - u.y); if (dd < d) d = dd; }
  if (G.forts) for (const f of G.forts) if (f.hp > 0 && f.civ === u.civ) { const dd = Math.abs(f.x - u.x) + Math.abs(f.y - u.y); if (dd < d) d = dd; } // forts supply armies too
  return d;
}
function armyTick(u) {
  const civ = G.civs[u.civ];
  if (!civ.alive || u.soldiers < 12) { u.dead = true; return; }
  if (u.state === 'return') {
    u.morale = Math.min(1, (u.morale ?? 1) + 0.01);
    if (moveAlong(u)) { u.dead = true; const c = cityMap.get(u.home); const h = c && c.civ === u.civ ? c : nearestCity(u.x, u.y, x => x.civ === u.civ); if (h) { h.pop += u.soldiers * 0.9; civ.manpower = (civ.manpower || 0) + u.soldiers * 0.8; } }
    return;
  }
  if ((u.breach != null || u.breachF) && breachTick(u)) return;
  if (u.hunt) { huntTick(u, civ); return; }
  const tgt = cityMap.get(u.target);
  if (!tgt || !atWar(u.civ, tgt.civ)) { if (G.tick >= u.nextRT) retarget(u); return; }
  // supply & attrition
  if (G.tick % 6 === u.id % 6) u.supD = civ.horde ? 0 : supplyDist(u);
  const o = M.owner[u.t]; const oc = o >= 0 ? cityMap.get(o) : null;
  const hostile = oc && oc.civ !== u.civ;
  const winter = G.month === 11 || G.month <= 1;
  let att = hostile ? 0.0025 + Math.min(0.006, (u.supD || 0) * 0.0002) : 0.0008;
  if (winter) att += hostile ? 0.002 : 0.0005;
  if (civ.famine > 0.25) att += 0.003 * civ.famine;
  if (civ.patronArms > G.year) att *= 0.4;
  u.soldiers *= 1 - att;
  u.morale = clamp((u.morale ?? 1) + (hostile ? -att * 0.5 : 0.006), 0, 1);
  if (u.state === 'siege') { siegeTick(u, tgt); return; }
  if (G.tick % 6 === u.id % 6 && !civ.horde) { const prey = findPrey(u, civ, enemyCivIds(u.civ)); if (prey) { u.hunt = prey.id; u.huntUntil = G.tick + 18; u.path = null; return; } }
  if (!civ.horde && (u.morale < 0.25 || u.soldiers < u.start * 0.3) && u.start > 100) {
    goHome(u, 'spent'); u.retreating = true;
    if (u.start > 900 || u.civ === G.patron) log('war', `Starved of supplies and spirit, the ${civ.adj} army marching on ${tgt.name} turns back.`, { x: u.x, y: u.y, civ: u.civ, civs: [u.civ, tgt.civ], why: `${fmt(u.start - u.soldiers)} of ${fmt(u.start)} soldiers lost to battle, hunger and desertion, ${u.supD | 0} leagues from friendly cities` });
    return;
  }
  const d = Math.hypot(tgt.x - u.x, tgt.y - u.y);
  if (d <= 1.5) { u.state = 'siege'; u.siegeT = G.tick; return; }
  if (moveAlong(u) || u.stuck) { u.stuck = false; if (Math.hypot(tgt.x - u.x, tgt.y - u.y) <= 1.6) { u.state = 'siege'; u.siegeT = G.tick; } else retarget(u); }
}
// Defensive interception: an army turns to meet an enemy army that is besieging one of its
// cities or marching through its lands, if it has a fair chance. This is where strength,
// morale and divine blessing decide wars, instead of both sides trading undefended towns.
function findPrey(u, civ, en) {
  if (civ.horde) return null;
  const my = armyPower(u); let best = null, bs = 1e9;
  for (const e of G.units) {
    if (e.dead || e.type !== 'army' || !en.includes(e.civ) || e.sea) continue;
    if (e.id === u.noPrey && G.tick < (u.noPreyT || 0)) continue; // could not find a road to it just now
    const d = Math.hypot(e.x - u.x, e.y - u.y); if (d > 26) continue;
    const o = M.owner[e.t]; const oc = o >= 0 ? cityMap.get(o) : null;
    const onOurLand = oc && oc.civ === u.civ;
    const sieging = (e.state === 'siege' && cityMap.get(e.target)?.civ === u.civ) || (e.breach != null && M.wallCiv[e.breach] === u.civ) || (e.breachF && fortById(e.breachF)?.civ === u.civ);
    if (!onOurLand && !sieging) continue;
    const ratio = my / Math.max(1, armyPower(e));
    if (ratio < (sieging ? 0.55 : 0.8)) continue;
    const sc = d * (sieging ? 0.5 : 1) / Math.min(2, ratio);
    if (sc < bs) { bs = sc; best = e; }
  }
  return best;
}
const UM = { tick: -1, n: -1, map: new Map() };
function unitById(id) {
  if (UM.tick !== G.tick || UM.n !== G.units.length) { UM.map.clear(); UM.tick = G.tick; UM.n = G.units.length; for (const x of G.units) UM.map.set(x.id, x); }
  return UM.map.get(id) || null;
}
function huntTick(u, civ) {
  const e = unitById(u.hunt);
  if (!e || e.dead || !atWar(u.civ, e.civ) || G.tick > u.huntUntil || Math.hypot(e.x - u.x, e.y - u.y) > 34) { u.hunt = 0; u.nextRT = 0; retarget(u); return; }
  u.soldiers *= civ.patronArms > G.year ? 0.9996 : 0.999; u.morale = Math.min(1, (u.morale ?? 1) + 0.004);
  const end = u.path && u.path.length ? u.path[u.path.length - 1] : -1;
  if (end < 0 || u.pi >= u.path.length || (G.tick >= (u._rp || 0) && Math.hypot((end % M.W) - e.x, ((end / M.W) | 0) - e.y) > 2)) {
    u._rp = G.tick + 3; // chase: re-plan at most every 3 months unless the old route has run out
    const p = armyPath(u.civ, u.t, e.t, civ.mods.naval, 9000); if (!p) { u.hunt = 0; u.nextRT = 0; u.noPrey = e.id; u.noPreyT = G.tick + 12; retarget(u); return; }
    u.path = p; u.pi = 0;
  }
  moveAlong(u); u.stuck = false;
}
function retarget(u) {
  u.nextRT = G.tick + 6;
  const civ = G.civs[u.civ];
  // a god's March order: the army goes for its target city and is not drawn off by other prey
  if (u.order != null) {
    const oc = cityMap.get(u.order);
    if (oc && oc.civ !== u.civ && atWar(u.civ, oc.civ) && G.tick < u.orderUntil) {
      const p = armyPath(u.civ, u.t, oc.t, civ.mods.naval, 16000);
      if (p) { u.target = oc.id; u.path = p; u.pi = 0; u.state = 'move'; u.hunt = 0; return; }
    }
    u.order = null;
  }
  const en = enemyCivIds(u.civ);
  if (!en.length) { goHome(u, 'peace'); return; }
  const prey = findPrey(u, civ, en);
  if (prey) { u.hunt = prey.id; u.huntUntil = G.tick + 18; u.state = 'move'; u.target = -1; u.path = null; huntTick(u, civ); return; }
  const naval = civ.mods.naval;
  const cands = [];
  // war aims: cities named as objectives are preferred
  const aims = new Set(); for (const w of G.wars) if (w.att.includes(u.civ) || w.def.includes(u.civ)) for (const t of (w.targets || [])) aims.add(t);
  const landBound = naval < 1 && M.mass[u.t] >= 0, bad = civ._unreach instanceof Map ? civ._unreach : (civ._unreach = new Map());
  for (const c of citiesNear(u.x, u.y, civ.horde ? 90 : 60)) {
    if (!en.includes(c.civ)) continue;
    if (landBound && M.mass[c.t] !== M.mass[u.t]) continue; // across the sea without ships
    if ((bad.get(c.id) || 0) > G.tick) continue;           // recently found unreachable
    const d = Math.hypot(c.x - u.x, c.y - u.y); if (d > (civ.horde ? 90 : 60)) continue;
    cands.push([c, d * (1 + (c.garrison * (1 + c.b.walls * 0.4)) / (u.soldiers + 1) * 0.6) * (c.id === G.civs[c.civ].capital ? 0.85 : 1) * (aims.has(c.id) ? 0.55 : 1)]);
  }
  cands.sort((a, b) => a[1] - b[1]);
  for (let k = 0; k < Math.min(3, cands.length); k++) {
    const c = cands[k][0]; const p = armyPath(u.civ, u.t, c.t, naval, 16000);
    if (p) { u.target = c.id; u.path = p; u.pi = 0; u.state = 'move'; return; }
    bad.set(c.id, G.tick + 24);
  }
  if (civ.horde) { u.soldiers *= 0.97; return; }
  goHome(u, 'noroute');
}
// Tell the player why their people's army turned back (one line per war and reason, not one per army).
function armyTurnNote(u, why) {
  if (u.civ !== G.patron || u.start < 60) return;
  const civ = G.civs[u.civ]; const key = (u.peaceOf || '') + ':' + (why || '');
  civ._turnNote = civ._turnNote || {}; if ((civ._turnNote[key] || -99) > G.year - 3) return; civ._turnNote[key] = G.year;
  const home = cityMap.get(u.home);
  if (why === 'peace' && u.peaceOf) log('war', `🕊️ The ${u.peaceOf} is over, so the ${civ.adj} armies in the field turn for home.`, { x: u.x, y: u.y, civ: u.civ, why: 'a peace treaty was signed; see the chronicle for its terms' });
  else if (why === 'noroute') log('war', `🧭 A ${civ.adj} army finds no enemy town it can reach and marches home${home ? ' to ' + home.name : ''}.`, { x: u.x, y: u.y, civ: u.civ, why: civ.mods.naval < 1 ? 'the enemy lies across the sea or too far away, and your people have no ships able to carry an army' : 'the enemy is too far away or every road is blocked' });
}
function goHome(u, why) {
  if (u.type === 'army' && u.state !== 'return') armyTurnNote(u, why);
  const h = cityMap.get(u.home); const home = h && h.civ === u.civ ? h : nearestCity(u.x, u.y, c => c.civ === u.civ);
  if (!home) { u.dead = true; return; }
  const p = armyPath(u.civ, u.t, home.t, G.civs[u.civ].mods.naval, 16000);
  if (!p) { u.dead = true; home.pop += u.soldiers * 0.5; return; }
  u.home = home.id; u.path = p; u.pi = 0; u.state = 'return';
}
function siegeTick(u, c) {
  const A = G.civs[u.civ], D = civOf(c);
  c.besieged = G.tick; if (chance(0.03)) damageWorks(c.x, c.y, 3.5, 0.25); // besiegers wreck the mines and camps around the town
  const att = armyPower(u) * ageEdge(u.civ, c.civ) * rrange(0.8, 1.2);
  const terr = M.biome[c.t] === B.HILLS ? 1.3 : 1;
  // walls (castles from the Medieval era) — siege engines, cannon and industrial artillery tear them down
  const wf = wallFactor(A, D);
  if (c.b.walls && wf.brk < 1 && !u.engLog) { u.engLog = 1; const w = findWar(u.civ, c.civ); if (w && !w.breachLog && c.pop > 2500 && (A.breachMsg || 0) < (hasU(A, 'cannon') ? 2 : 1)) { w.breachLog = G.year; A.breachMsg = hasU(A, 'cannon') ? 2 : 1; log('war', `${hasU(A, 'cannon') ? 'Cannon' : 'Siege engines'} of the ${A.adj} pound the walls of ${c.name}.`, { city: c, civ: u.civ, civs: [u.civ, c.civ], why: `${siegeWord(A)} cut the value of its walls (level ${c.b.walls}) to ${Math.round(wf.brk * 100)}%` }); } }
  // the walls must come down before the garrison can be reached: battering them takes months
  const walled = (c.b.walls || 0) > 0; if (walled && c.whp == null) c.whp = 100;
  if (walled && c.whp > 0) {
    c.whp = Math.max(0, c.whp - 30 * Math.sqrt(Math.max(1, att)) * siegePower(A) / cityWallStr(c));
    if (c.whp <= 0 && (u.civ === G.patron || c.civ === G.patron || c.pop > 3000)) log('war', `🧱 The walls of ${c.name} are breached by the ${A.adj}!`, { city: c, civ: u.civ, civs: [u.civ, c.civ], why: `after ${Math.max(1, G.tick - (u.siegeT ?? G.tick))} months of siege; ${siegeWord(A) ? siegeWord(A) + ' did the work' : 'they were undermined and scaled by hand'}` });
  }
  const intact = walled && c.whp > 0;
  if (intact && G.tick - (u.siegeT ?? G.tick) > 6) { c.garrison *= 0.99; c.food *= 0.97; } // blockade: hunger inside the walls
  const def = (c.garrison + c.pop * 0.035 + 5) * D.mods.def * (1 + c.b.walls * wf.per * (intact ? 1 : 0.35)) * terr * (c.id === D.capital ? 1.15 : 1) * (D.patronArms > G.year ? 1.5 : 1) * ((D.armsY || 0) > G.year ? 1.25 : 1) * ((c.fortY || 0) > G.year ? 1.3 : 1) * (1 + defTier(c) * 0.06) * (typeof isChosen === 'function' && isChosen(c.civ) ? 1.25 : 1) * rrange(0.8, 1.2);
  const aL = def * 0.04, dL = att * 0.035 * (intact ? 0.25 : 1); // behind whole walls the defenders lose little
  u.soldiers -= aL;
  let dl = dL; const g = Math.min(c.garrison, dl); c.garrison -= g; dl -= g; if (dl > 0) c.pop = Math.max(1, c.pop - dl * 0.6);
  warCas(u.civ, c.civ, aL, dL);
  if (chance(0.3)) Hooks.fx('battle', c.x + rrange(-0.6, 0.6), c.y + rrange(-0.6, 0.6));
  if (c.garrison <= 0.5 && att > def * (intact ? 2 : 0.6)) captureCity(c, u); // a walled town that still stands must be starved or stormed at great odds
  else if (u.soldiers < 12) { u.dead = true; if (u.start > 200) log('war', `The ${A.adj} siege of ${c.name} is broken by its defenders.`, { city: c, civ: c.civ, civs: [c.civ, u.civ], why: `${c.b.walls ? `walls (level ${c.b.walls}) and ` : ''}a garrison of ${fmt(c.garrison)} held against ${fmt(u.start)} attackers` }); }
}
function captureCity(c, u) {
  const old = civOf(c), neu = G.civs[u.civ];
  const w = findWar(u.civ, c.civ);
  if (w) {
    w.capv = w.capv || {}; w.taken = w.taken || {};
    const prev = w.taken[c.id];
    const sideOf = id => w.att.includes(id) ? 'a' : w.def.includes(id) ? 'd' : '';
    if (prev && sideOf(prev.by) !== sideOf(u.civ)) { // liberation: undo the enemy's gain
      w.caps[prev.by] = Math.max(0, (w.caps[prev.by] || 0) - 1); w.capv[prev.by] = Math.max(0, (w.capv[prev.by] || 0) - prev.pop); delete w.taken[c.id];
    } else { w.caps[u.civ] = (w.caps[u.civ] || 0) + 1; w.capv[u.civ] = (w.capv[u.civ] || 0) + c.pop; w.taken[c.id] = { by: u.civ, pop: c.pop }; }
  }
  if (neu.ruler) neu.ruler.deeds.conq++; if (old.ruler) old.ruler.deeds.lost++;
  const wasCap = old.capital === c.id;
  const aim = w && w.targets && w.targets.includes(c.id);
  const raze = (neu.horde && chance(0.35)) || (neu.ruler && neu.ruler.traits.includes('Cruel') && c.pop < 600 && chance(0.4));
  if (raze) {
    log('war', `${c.name} is put to the torch by the ${neu.adj}. Nothing remains.`, { city: c, civ: neu.id, civs: [neu.id, old.id], why: neu.horde ? 'the horde spares nothing it cannot carry' : `${rulerTitle(neu)} ${rulerName(neu)} is known for cruelty`, major: c.pop > 1500 });
    destroyCity(c, `razed by the ${neu.adj}`);
    u.state = 'move'; u.target = -1; u.nextRT = 0; return;
  }
  c.pop *= 0.82; c.b.walls = Math.max(0, c.b.walls - 1); c.stab = 18; c.conqY = G.year; c.food *= 0.4;
  c.hist.push(`${G.year}: Conquered by the ${neu.name}`);
  log('war', `${neu.name} captures ${c.name} from the ${old.name}!${wasCap ? ' The capital has fallen!' : ''}${aim ? ' A war aim is achieved.' : ''}`, { city: c, civ: neu.id, civs: [neu.id, old.id], why: w ? `${w.name}: ${fmt(u.soldiers)} besiegers overwhelmed the last of the garrison` : undefined, major: wasCap || c.pop > 3000 || aim });
  Hooks.fx('capture', c.x, c.y, neu.color);
  const wasHorde = neu.horde;
  transferCity(c, neu.id);
  if (typeof holyConquest === 'function') holyConquest(c, neu, old);
  c.garrison = u.soldiers * 0.3; u.soldiers *= 0.7;
  u.state = 'move'; u.target = -1; u.nextRT = 0;
  if (wasHorde) hordeSettles(neu, c, old);
}

function raiseArmies(civ, cs) {
  const en = enemyCivIds(civ.id); if (!en.length) return;
  const ecs = G.cities.filter(c => en.includes(c.civ));
  if (!ecs.length) return;
  let n = G.units.filter(u => u.type === 'army' && u.civ === civ.id && !u.dead).length;
  const maxA = civ.horde ? 1 + Math.floor(cs.length / 3) : 1 + Math.floor(cs.length / 6) + (civ.traits.agg > 0.7 ? 1 : 0);
  if (n >= maxA) return;
  // muster at the city closest to the enemy; recruits come from every city of the realm
  const sc = cs.filter(c => c.pop > 150 && G.tick - c.besieged > 3).map(c => { let d = 1e9; for (const e of ecs) { const dd = Math.hypot(e.x - c.x, e.y - c.y); if (dd < d) d = dd; } return [c, d]; }).sort((a, b) => a[1] - b[1]);
  const totalPop = cs.reduce((t, c) => t + c.pop, 0);
  const rate = 0.05 + civ.traits.agg * 0.04 + (civ.gov === 'junta' ? 0.03 : 0) + (civ.weary > 50 ? -0.02 : 0);
  const reach = c => civ.horde || civ.mods.naval >= 1 || ecs.some(e => M.mass[e.t] === M.mass[c.t] && Math.hypot(e.x - c.x, e.y - c.y) <= 58);
  for (const [c, d] of sc) {
    if (n >= maxA || d > 65) break;
    if (!reach(c)) continue; // no enemy town this army could ever reach: don't raise it just to send it home
    const soldiers = Math.floor(affordSoldiers(civ, Math.min(totalPop * rate / Math.max(1, maxA - n), (civ.manpower ?? 1e9) * 0.7))); // gold pays for the levy
    if (soldiers < 60) break;
    civ.manpower = (civ.manpower ?? 0) - soldiers;
    for (const o of cs) o.pop -= soldiers * o.pop / totalPop;
    const barr = cs.reduce((m, o) => Math.max(m, o.b.barracks || 0), 0);
    const equip = armyEquip(civ, cs, soldiers) * (1 + barr * 0.15); // iron, horses and (modern) oil
    makeArmy(civ.id, c, soldiers, equip); n++;
    spend(civ, 'army', soldiers * ARMY_GOLD);
  }
  if (typeof hireMercenaries === 'function') hireMercenaries(civ, cs, sc, n, maxA);
}

// ---------------- tick ----------------
function simTick() {
  G.tick++; G.month = G.tick % 12;
  if (G.month === 0) G.year++;
  for (const civ of G.civs) if (civ.alive) civ._atWar = enemyCivIds(civ.id).length > 0;
  updateUnits();
  const cs = G.cities.slice();
  for (const c of cs) if (cityMap.has(c.id)) cityMonthly(c);
  for (const c of G.cities.slice()) if (c.id % 12 === G.month && cityMap.has(c.id)) cityYearly(c);
  territoryTick();
  fireTick();
  warfareTick();
  if (G.month === 0) worldYear();
}
