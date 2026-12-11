'use strict';
// ============================================================
//  ECONOMY (Round 5a): works on the land, a world market, gold that is spent
// ============================================================
// Before this round gold and materials piled up with nothing to buy (a nation held 100,000+ gold by year 300).
// Now:
//  - cities build WORKS on their land: mines, quarries, lumber camps, pastures, plantations and (from the
//    Industrial Era) oil wells. Works make the goods; they are drawn on the map and grow with the ages.
//  - GOLD pays for every building and work, their upkeep, raising and paying armies, wonders and imports.
//    A bankrupt nation cannot build, its buildings fall into disrepair and its soldiers desert.
//  - a WORLD MARKET sets a price for each good from what the world has and wants. Cities short of a good buy
//    it from cities with a surplus (their own nation's first, then trading partners), so nations specialise:
//    the iron hills sell ore, the forests sell timber, the oil deserts grow rich in the modern age.
//  - ORE arms soldiers, HORSES mount them and OIL fuels modern armies; without them armies fight weaker.

// Oil: hidden under the land until a nation reaches the Industrial Era. Not placed by the world generator's own
// random sequence (b: []), so the rest of every world stays exactly as before for the same seed.
const OIL_R = RES.length; RES.push({ name: 'Oil', icon: '🛢', oil: 4, b: [], p: 0, hidden: true });
const OIL_BIOMES = { [B.DESERT]: 0.06, [B.TUNDRA]: 0.05, [B.SWAMP]: 0.06, [B.SNOW]: 0.02, [B.PLAINS]: 0.012, [B.SAVANNA]: 0.016, [B.WASTE]: 0.04, [B.GRASS]: 0.004 };
function placeOil() {
  const r = mulberry32(((M.seed || 1) * 7907 + 1013) >>> 0), { W, N } = M;
  for (let i = 0; i < N; i++) {
    const p = OIL_BIOMES[M.biome[i]]; if (!p || M.res[i] >= 0 || r() > p) continue;
    const x = i % W, y = (i / W) | 0; let ok = true;
    for (let k = 0; k < 8; k++) { const nx = x + DX8[k], ny = y + DY8[k]; if (inB(nx, ny) && M.res[ny * W + nx] >= 0) ok = false; }
    if (ok) M.res[i] = OIL_R;
  }
}
// Oil should not hinge on a lucky desert or swamp: every landmass of a fair size gets at least a few
// fields (one per ~700 land tiles, at least 2), placed on its driest flat or hilly ground.
function oilFloor() {
  if (!M.masses) return;
  const r = mulberry32(((M.seed || 1) * 104729 + 77) >>> 0), { W, N } = M;
  const have = new Map(), cand = new Map();
  for (let i = 0; i < N; i++) {
    const m = M.mass[i]; if (m < 0) continue;
    if (M.res[i] === OIL_R) { have.set(m, (have.get(m) || 0) + 1); continue; }
    const b = M.biome[i]; if (M.res[i] >= 0 || BIO[b].water || b === B.MOUNTAIN || M.river[i] || M.lake[i]) continue;
    const x = i % W, y = (i / W) | 0; let ok = true;
    for (let k = 0; k < 8; k++) { const nx = x + DX8[k], ny = y + DY8[k]; if (inB(nx, ny) && M.res[ny * W + nx] >= 0) ok = false; }
    if (!ok) continue;
    // prefer dry, warm-or-cold extremes and hills
    const sc = (1 - (M.moist ? M.moist[i] : 0.5)) + (b === B.HILLS ? 0.3 : 0) + r() * 0.6;
    (cand.get(m) || cand.set(m, []).get(m)).push([i, sc]);
  }
  for (const [m, list] of cand) {
    const size = M.masses[m] ? M.masses[m].size : list.length; if (size < 250) continue;
    let need = Math.max(2, Math.round(size / 700)) - (have.get(m) || 0); if (need <= 0) continue;
    list.sort((a, b) => b[1] - a[1]);
    for (const [i] of list) {
      if (need <= 0) break;
      const x = i % W, y = (i / W) | 0; let ok = true;
      for (let k = 0; k < 8; k++) { const nx = x + DX8[k], ny = y + DY8[k]; if (inB(nx, ny) && M.res[ny * W + nx] >= 0) ok = false; }
      if (ok) { M.res[i] = OIL_R; need--; }
    }
  }
}
const oilKnown = () => !!(G && G.oilAge);
const resShown = r => r >= 0 && !(RES[r].hidden && !oilKnown());

// ---------------- goods & the world market ----------------
const GOODS = ['wood', 'stone', 'ore', 'horses', 'lux', 'oil'];
const STOCK_GOODS = ['wood', 'stone', 'ore', 'oil'];
const GOOD_BASE = { wood: 1, stone: 1.3, ore: 2, horses: 3, lux: 4, oil: 5 };
const GOOD_ICON = { wood: '🪵', stone: '🪨', ore: '⛏', horses: '🐎', lux: '💎', oil: '🛢', gold: '💰' };
const GOOD_NAME = { wood: 'Timber', stone: 'Stone', ore: 'Iron ore', horses: 'Horses', lux: 'Luxuries', oil: 'Oil', gold: 'Gold' };
const GOOD_USE = {
  wood: 'Builds houses of every kind: farms, granaries, markets, harbours, works; and ships.',
  stone: 'Builds walls, temples, libraries and works, and raises wonders.',
  ore: 'Arms soldiers. An army raised without enough iron fights up to 45% weaker.',
  horses: 'Mounts cavalry: armies of a nation with horses (its own or bought) fight 15% stronger.',
  lux: 'Each different luxury a nation enjoys adds stability (up to +12). Sold dear abroad.',
  oil: 'Fuels modern armies (Industrial Era on): without it they fight up to 30% weaker.',
  gold: 'Pays for buildings, works, upkeep, armies, wonders and imports. Below zero a nation is bankrupt.',
};
function ensureMarket() {
  if (!G.mkt) G.mkt = { p: Object.assign({}, GOOD_BASE), hist: {}, vol: {}, shock: {}, y: 0 };
  for (const g of GOODS) { G.mkt.hist[g] ||= []; G.mkt.vol[g] ||= 0; }
  return G.mkt;
}
const price = g => (G.mkt && G.mkt.p[g]) || GOOD_BASE[g] || 1;
// how much of each stock good a city wants on hand
function wantStock(c, g) {
  const civ = civOf(c), sc = c.sc || 0;
  if (g === 'wood') return 110 + sc * 30;
  if (g === 'stone') return 90 + sc * 30;
  if (g === 'ore') return 50 + sc * 12 + (civ._atWar ? 120 : 0);
  if (g === 'oil') return civ.era >= 6 ? 40 + sc * 15 + (civ._atWar ? 60 : 0) : 0;
  return 0;
}

// ---------------- the ledger: where a nation's gold comes from and goes ----------------
const LEDGER_IN = { tax: 'Taxes', mines: 'Mines & deposits', trade: 'Caravan trade', exports: 'Exports', tribute: 'Tribute received', plunder: 'Plunder', gods: 'Gifts of the gods' };
const LEDGER_OUT = { tithe: 'Tithe to the gods', army: 'Armies (raising & pay)', research: 'Research grants', build: 'Construction', upkeep: 'Upkeep of buildings & works', imports: 'Imports', wonders: 'Wonders', tribute: 'Tribute paid', court: 'Court & corruption', defence: 'Walls, forts & towers', warchest: 'Siege train', settlers: 'Settler parties', grants: 'Grain for hungry towns' };
function earn(civ, k, v) { if (!civ || !(v > 0)) return; civ.treasury += v; const L = civ.led || (civ.led = { in: {}, out: {} }); L.in[k] = (L.in[k] || 0) + v; }
function spend(civ, k, v) { if (!civ || !(v > 0)) return; civ.treasury -= v; const L = civ.led || (civ.led = { in: {}, out: {} }); L.out[k] = (L.out[k] || 0) + v; }

// ---------------- works ----------------
const WORK_K = ['', 'mine', 'quarry', 'lumber', 'pasture', 'plant', 'well'];
const WORKS = {
  mine: { n: 'Mine', icon: '⛏', good: 'ore' }, quarry: { n: 'Quarry', icon: '🪨', good: 'stone' }, lumber: { n: 'Lumber Camp', icon: '🪓', good: 'wood' },
  pasture: { n: 'Pasture', icon: '🐎', good: 'horses' }, plant: { n: 'Plantation', icon: '🌿', good: 'lux' }, well: { n: 'Oil Well', icon: '🛢', good: 'oil' },
};
const PLANT_NAME = { Spices: 'Spice Plantation', Wine: 'Vineyard', Silk: 'Silk Farm', Incense: 'Incense Grove', Furs: 'Trapping Lodge' };
const WORK_LV_ERA = [0, 0, 2, 6]; // level 1 from the start, 2 from the Iron Age, 3 from the Industrial Era
const WORK_LV_N = ['', '', 'Deep ', 'Industrial '];
function workKinds(i, civ) { // what could be built on tile i
  const r = M.res[i], b = M.biome[i], out = [];
  if (BIO[b].water) return out;
  if (r >= 0) {
    const n = RES[r].name;
    if (n === 'Iron' || n === 'Gold' || n === 'Gems') out.push('mine');
    else if (n === 'Marble') out.push('quarry');
    else if (n === 'Horses') out.push('pasture');
    else if (PLANT_NAME[n]) out.push('plant');
    else if (r === OIL_R) { if (oilKnown() && civ && civ.era >= 6) out.push('well'); }
    return out; // wheat and fish already feed the town
  }
  if (b === B.MOUNTAIN) out.push('mine', 'quarry');
  else if (b === B.HILLS) out.push('quarry', 'mine');
  else if (b === B.FOREST || b === B.JUNGLE || b === B.TAIGA) out.push('lumber');
  return out;
}
function workName(i, kind, lv) {
  const r = M.res[i], rn = r >= 0 ? RES[r].name : '';
  let n = WORKS[kind].n;
  if (kind === 'mine') n = rn === 'Gold' ? 'Gold Mine' : rn === 'Gems' ? 'Gem Mine' : rn === 'Iron' ? 'Iron Mine' : 'Mine';
  if (kind === 'quarry' && rn === 'Marble') n = 'Marble Quarry';
  if (kind === 'plant') n = PLANT_NAME[rn] || n;
  return (lv >= 2 ? WORK_LV_N[Math.min(3, lv)] : '') + n;
}
// raw yield of a work (added to the city's raw sums before its multipliers)
function workYield(i, kind, lv) {
  const r = M.res[i], rn = r >= 0 ? RES[r].name : '', b = M.biome[i], y = {};
  if (kind === 'mine') { if (rn === 'Gold') y.gold = 6 * lv; else if (rn === 'Gems') { y.gold = 3 * lv; y.lux = lv; } else y.ore = (rn === 'Iron' ? 4 : b === B.MOUNTAIN ? 1.6 : 1.1) * lv; }
  else if (kind === 'quarry') y.stone = (rn === 'Marble' ? 5 : b === B.MOUNTAIN ? 2.4 : 2) * lv;
  else if (kind === 'lumber') y.wood = Math.max(2.5, BIO[b].wood) * lv;
  else if (kind === 'pasture') { y.horses = lv; y.food = 4 * lv; }
  else if (kind === 'plant') { y.gold = 2 * lv; y.lux = lv; }
  else if (kind === 'well') y.oil = 4 * lv;
  for (const g of ['ore', 'stone', 'wood']) if (y[g]) y[g] *= 1.6; // a worked site yields far more than wild land
  return y;
}
function workCost(c, kind, lv) {
  const civ = civOf(c), soft = kind === 'lumber' || kind === 'pasture' || kind === 'plant';
  const k = lv * lv; // each level costs far more than the last
  return { wood: (soft ? 14 : 24) * k, stone: (soft ? 6 : 16) * k, gold: Math.round(36 * k * (1 + civ.era * 0.2)) };
}
const goldOk = (civ, g) => civ.treasury - g >= (civ._reserve || 30); // never build the treasury into bankruptcy
const workAt = i => M.work ? WORK_K[M.work[i]] || '' : '';
const maxWorks = c => Math.min(8, 1 + (c.sc || 0));
const plural = (n, w) => n === 1 ? w : /[^aeiou]y$/.test(w) ? w.slice(0, -1) + 'ies' : w + 's';
function worksOf(c) { const out = []; if (!M.work) return out; for (const t of c.tiles) if (M.work[t]) out.push(t); return out; }
function setWork(i, kind, lv) { M.work[i] = kind ? WORK_K.indexOf(kind) : 0; M.workLv[i] = kind ? lv : 0; G.workVer = (G.workVer || 0) + 1; }
// a work's value to its city per unit of gold spent, at today's market prices
function workValue(c, i, kind, lv) {
  const y = workYield(i, kind, lv), py = lv > 1 ? workYield(i, kind, lv - 1) : {}; let v = 0;
  for (const g in y) { const d = y[g] - (py[g] || 0); v += d * (g === 'gold' ? 4 : g === 'food' ? 0.3 : g === 'lux' ? price('lux') * 3 : g === 'horses' ? price('horses') * 4 : price(g) * 2.2); }
  const civ = civOf(c);
  if (y.ore && civ._atWar) v *= 1.6;
  if (y.horses && !civHorses(civ)) v *= 1.8;
  if (y.oil && civ._atWar) v *= 1.5;
  const k = workCost(c, kind, lv); return v / (k.gold + k.wood * price('wood') + k.stone * price('stone'));
}
// options for build(): each is [key, cost, weight]; key 'work:<tile>:<kind>'
function workOptions(c) {
  if (!M.work) return [];
  const civ = civOf(c), out = [], have = worksOf(c);
  const rt = (typeof CITY_RT !== 'undefined' ? CITY_RT[c.sc] || 0.6 : 0.6) + 0.6;
  // upgrade an existing work
  for (const t of have) {
    const lv = M.workLv[t] + 1, kind = workAt(t); if (lv > 3 || civ.era < WORK_LV_ERA[lv]) continue;
    out.push([`work:${t}:${kind}`, workCost(c, kind, lv), workValue(c, t, kind, lv) * 260]);
  }
  if (have.length < maxWorks(c)) {
    let best = null, bv = 0;
    for (const t of c.tiles) {
      if (M.work[t] || M.owner[t] !== c.id || t === c.t) continue;
      const x = t % M.W, y = (t / M.W) | 0; if (Math.hypot(x - c.x, y - c.y) < rt) continue; // not under the town itself
      for (const kind of workKinds(t, civ)) { const v = workValue(c, t, kind, 1) * (M.res[t] >= 0 ? 1.4 : 1); if (v > bv) { bv = v; best = [t, kind]; } }
    }
    if (best) out.push([`work:${best[0]}:${best[1]}`, workCost(c, best[1], 1), bv * 300]);
  }
  return out;
}
function buildWork(c, key) {
  const [, t, kind] = key.split(':'); const i = +t, lv = (M.work[i] ? M.workLv[i] : 0) + 1;
  setWork(i, kind, lv);
  const civ = civOf(c), nm = workName(i, kind, lv);
  c.hist.push(`${G.year}: ${lv > 1 ? 'Upgraded to a' : 'Opened a'} ${nm}`);
  if (civ.id === G.patron && (lv === 1 && (kind === 'well' || M.res[i] >= 0) || lv === 3)) log('econ', `${GOOD_ICON[WORKS[kind].good] || ''} The ${civ.adj} ${lv > 1 ? 'expand' : 'open'} a${/^[AEIOU]/.test(nm) ? 'n' : ''} ${nm} near ${c.name}.`, { x: i % M.W, y: (i / M.W) | 0, civ: civ.id });
  else if (kind === 'mine' && lv === 1 && RES[M.res[i]] && RES[M.res[i]].name === 'Gold' && chance(0.35)) log('econ', `🪙 Gold is struck near ${c.name}; the ${civ.adj} open a gold mine.`, { x: i % M.W, y: (i / M.W) | 0, civ: civ.id });
}
// works also suffer when war and disaster pass over them
function damageWorks(x, y, r, k) {
  if (!M.work) return 0; let n = 0;
  tilesIn(x, y, r, i => { if (M.work[i] && chance(k)) { if (M.workLv[i] > 1) M.workLv[i]--; else M.work[i] = 0; n++; } }); G.workVer = (G.workVer || 0) + 1;
  if (n) G.workVer = (G.workVer || 0) + 1; return n;
}
// sum of a city's works for computeYields
function worksYield(c, lf) {
  const s = { ore: 0, gold: 0, stone: 0, wood: 0, horses: 0, lux: 0, oil: 0, food: 0 }; if (!M.work) return s;
  const civ = civOf(c);
  for (const t of c.tiles) {
    const k = M.work[t]; if (!k || M.owner[t] !== c.id) continue;
    const kind = WORK_K[k]; if (kind === 'well' && civ.era < 6) continue;
    const y = workYield(t, kind, M.workLv[t]); for (const g in y) s[g] += y[g];
  }
  return s;
}
function civHorses(civ) { return civ._horses || (civ.imp && civ.imp.horses > G.year) ? 1 : 0; }

// ---------------- yearly: upkeep, bankruptcy, the market ----------------
function econCivYear(civ, cs) {
  ensureMarket();
  civ.ledPrev = civ.led || { in: {}, out: {} }; civ.ledPrev.y = G.year - 1; civ.led = { in: {}, out: {} };
  if (civ.horde) return;
  if (typeof decreeOf === 'function' && decreeOf(civ) === 'prosper') { // Prosper: the treasury buys grain for the hungriest towns
    const g = Math.max(0, civ.treasury - (civ._reserve || 30)) * 0.06, list = (cs || citiesOf(civ.id)).slice().sort((a, b) => (a.foodBal / Math.max(1, a.pop)) - (b.foodBal / Math.max(1, b.pop))).slice(0, 4);
    if (g > 10 && list.length) { spend(civ, 'grants', g); for (const c of list) { c.food += g * 2.5 / list.length; c.stab = Math.min(100, c.stab + 1); } }
  }
  let bl = 0, wl = 0, horses = 0;
  for (const c of cs) {
    let n = 0; for (const k in c.b) n += c.b[k] || 0; bl += n * (0.3 + c.pop / 3000); // upkeep grows with the town it serves
    for (const t of c.tiles) if (M.work[t] && M.owner[t] === c.id) wl += M.workLv[t]; if (c.Y.horses) horses++;
    // everyday use: houses and firewood, repairs, worn-out weapons
    c.wood = Math.max(0, c.wood - c.pop * 0.006); c.stone = Math.max(0, c.stone - c.pop * 0.003); c.ore = Math.max(0, c.ore - c.garrison * 0.02);
    if (c.wood < 1 || c.stone < 1) c.shortY = G.year;
  }
  civ._horses = horses;
  spend(civ, 'upkeep', bl * (1 + civ.era * 0.1) + wl * 1.2);
  civ._reserve = Math.max(30, bl * (1 + civ.era * 0.1) + wl * 1.2); // what a prudent court keeps back from building
  // bankruptcy: buildings fall into disrepair and soldiers desert
  if (civ.treasury < 0) {
    civ.brokeY = (civ.brokeY || 0) + 1;
    if (chance(0.35)) { const c = pick(cs); const ks = Object.keys(c.b).filter(k => c.b[k] > 0); if (ks.length) { const k = pick(ks); c.b[k]--; if (civ.id === G.patron) log('econ', `💸 With the treasury empty, the ${BUILDINGS[k].n.toLowerCase()} of ${c.name} falls into disrepair.`, { city: c, civ: civ.id }); } }
    for (const c of cs) c.garrison *= 0.96;
    for (const u of G.units) if (u.civ === civ.id && u.type === 'army' && !u.dead) u.soldiers *= u.merc ? 0.7 : 0.95; // unpaid mercenaries leave first
  } else civ.brokeY = 0;
}
function marketYear() {
  const mk = ensureMarket();
  // decay each nation's trade record (specialisation is what it has sold lately)
  for (const civ of G.civs) if (civ.alive) { civ.tr ||= { ex: {}, im: {} }; for (const s of ['ex', 'im']) for (const g in civ.tr[s]) civ.tr[s][g] *= 0.8; }
  for (const g of STOCK_GOODS) {
    if (g === 'oil' && !oilKnown()) continue;
    const sellers = [], buyers = []; let S = 0, D = 0;
    for (const c of G.cities) {
      const civ = civOf(c); if (civ.horde) continue;
      const w = wantStock(c, g); if (!w && g === 'oil') { if (c.oil > 20) { const o = c.oil * 0.6; sellers.push([c, o]); S += o; } continue; }
      const s = c[g] || 0;
      if (s > w * 1.4) { const o = (s - w * 1.4) * 0.5; sellers.push([c, o]); S += o; }
      else if (s < w * 0.6 && !(G.tick - c.besieged < 12)) { const d = w - s; buyers.push([c, d]); D += d; }
    }
    // price follows what the world wants against what it offers, slowly
    const tgt = GOOD_BASE[g] * Math.pow(clamp((D + 20) / (S + 20), 0.3, 5), 0.55);
    const old = mk.p[g]; mk.p[g] = +(old * 0.7 + tgt * 0.3).toFixed(3);
    if (mk.p[g] > GOOD_BASE[g] * 2.2 && old <= GOOD_BASE[g] * 2.2 && G.year - (mk.shock[g] || -99) > 60) { mk.shock[g] = G.year; log('econ', `${GOOD_ICON[g]} ${GOOD_NAME[g]} fetches record prices on the world market${g === 'ore' && G.wars.some(w => !w.end) ? ' as the armies arm' : ''}.`, {}); }
    // match: each buyer is served by its own nation first (no price), then by foreign sellers it may trade with
    let vol = 0; const p = mk.p[g];
    for (let k = buyers.length - 1; k > 0; k--) { const j = (rnd() * (k + 1)) | 0; [buyers[k], buyers[j]] = [buyers[j], buyers[k]]; }
    for (const [c, need0] of buyers) {
      const civ = civOf(c); let need = need0;
      for (const sl of sellers) { if (need <= 0) break; if (sl[1] <= 0 || sl[0].civ !== c.civ) continue; const a = Math.min(need, sl[1]); sl[1] -= a; sl[0][g] -= a; c[g] = (c[g] || 0) + a; need -= a; }
      if (need <= 0 || !civ.mods.unlock.market && !c.b.market && !c.b.harbor) continue; // the world market needs Currency, a market or a harbour
      const afford = Math.max(0, civ.treasury * 0.25) / p; if (afford < 1) continue;
      need = Math.min(need, afford);
      for (const sl of sellers) {
        if (need <= 0) break; const d = sl[0]; if (sl[1] <= 0 || d.civ === c.civ) continue;
        const r = rel(c.civ, d.civ); if (r.war || r.embargo > G.year || r.v < -40) continue;
        const a = Math.min(need, sl[1]); sl[1] -= a; d[g] -= a; c[g] = (c[g] || 0) + a; need -= a; vol += a;
        const sellerCiv = civOf(d), cost = a * p; spend(civ, 'imports', cost); earn(sellerCiv, 'exports', cost * 0.85);
        sellerCiv.tr ||= { ex: {}, im: {} }; civ.tr ||= { ex: {}, im: {} };
        sellerCiv.tr.ex[g] = (sellerCiv.tr.ex[g] || 0) + a; civ.tr.im[g] = (civ.tr.im[g] || 0) + a;
        if (r.trade != null) r.trade = Math.min(100, (r.trade || 0) + a * 0.02);
      }
    }
    mk.vol[g] = Math.round(vol);
  }
  // flow goods: a nation without horses or with few luxuries buys them from nations that have them
  for (const civ of G.civs) {
    if (!civ.alive || civ.horde || civ.treasury < 60) continue;
    civ.imp ||= {};
    if (!civ._horses && (civ._atWar || civ.era >= 2) && civ.treasury > 120) {
      const sel = alive().filter(o => o.id !== civ.id && o._horses && !atWar(o.id, civ.id) && !(rel(o.id, civ.id).embargo > G.year));
      if (sel.length) { const o = pick(sel), cost = price('horses') * 12 * (1 + civ.era * 0.2); spend(civ, 'imports', cost); earn(o, 'exports', cost * 0.85); civ.imp.horses = G.year + 1; o.tr.ex.horses = (o.tr.ex.horses || 0) + 12; civ.tr.im.horses = (civ.tr.im.horses || 0) + 12; }
    }
    if (civ.lux < 4 && civ.treasury > 150) {
      const sel = alive().filter(o => o.id !== civ.id && o.lux > civ.lux && !atWar(o.id, civ.id) && !(rel(o.id, civ.id).embargo > G.year));
      if (sel.length) { const o = pick(sel), cost = price('lux') * 10 * (1 + civ.era * 0.2); spend(civ, 'imports', cost); earn(o, 'exports', cost * 0.85); civ.imp.lux = G.year + 1; o.tr.ex.lux = (o.tr.ex.lux || 0) + 10; civ.tr.im.lux = (civ.tr.im.lux || 0) + 10; }
    }
  }
  // horses and luxuries: price from how many nations have them
  const al = alive().filter(c => !c.horde); const n = Math.max(1, al.length);
  mk.p.horses = +(mk.p.horses * 0.7 + GOOD_BASE.horses * clamp(1.6 - al.filter(c => c._horses).length / n, 0.5, 2) * 0.3).toFixed(3);
  mk.p.lux = +(mk.p.lux * 0.7 + GOOD_BASE.lux * clamp(1.5 - al.reduce((s, c) => s + Math.min(6, c.lux), 0) / (n * 6), 0.5, 2) * 0.3).toFixed(3);
  if (G.year % 2 === 0) for (const g of GOODS) { const h = mk.hist[g]; h.push(+mk.p[g].toFixed(2)); if (h.length > 200) h.shift(); }
  // the Oil Age
  if (!G.oilAge && al.some(c => c.era >= 6)) {
    G.oilAge = G.year; const first = al.filter(c => c.era >= 6)[0];
    log('econ', `🛢 Black gold: the ${first.adj} learn to draw oil from the earth. Oil fields appear across the world, and modern armies will need them.`, { civ: first.id, major: true });
    if (typeof Hooks !== 'undefined' && Hooks.territory) Hooks.territory();
  }
  mk.y = G.year;
}
// what a nation is known for: the goods it sells most (and buys most)
function civSpecialty(civ, n = 2) {
  const tr = civ.tr || { ex: {}, im: {} };
  const ex = Object.entries(tr.ex).filter(([, v]) => v > 15).sort((a, b) => b[1] - a[1]).slice(0, n).map(e => e[0]);
  const im = Object.entries(tr.im).filter(([, v]) => v > 15).sort((a, b) => b[1] - a[1]).slice(0, n).map(e => e[0]);
  return { ex, im };
}
// a nation's equipment for a new army: ore, horses and (modern) oil, taken from its cities' stocks
function armyEquip(civ, cs, soldiers) {
  const take = (g, need) => { let have = 0; for (const o of cs) { const t = Math.min(o[g] || 0, need - have); if (t > 0) { o[g] -= t; have += t; } if (have >= need) break; } return need > 0 ? have / need : 1; };
  let e = 0.55 + 0.45 * take('ore', soldiers * 0.08);
  if (civHorses(civ)) e *= 1.15;
  if (civ.era >= 6) e *= 0.7 + 0.3 * take('oil', soldiers * 0.02 * (civ.era >= 7 ? 1.6 : 1));
  return e;
}
// gold a nation will spend on raising an army of this size (and how many it can afford)
const ARMY_GOLD = 0.25;
function affordSoldiers(civ, want) { const can = (civ.treasury + 150) / ARMY_GOLD; return Math.max(0, Math.min(want, can)); }

// mercenaries: a nation at war with gold to spare hires professional soldiers (they fight well, but cost dear and leave when unpaid)
const MERC_GOLD = 0.8;
function hireMercenaries(civ, cs, sc, n, maxA) {
  if (civ.horde || civ.treasury < 500 || n > maxA || !sc.length || !chance(0.5)) return;
  const totalPop = cs.reduce((t, c) => t + c.pop, 0);
  const soldiers = Math.floor(Math.min(civ.treasury * 0.35 / MERC_GOLD, totalPop * 0.04 + 200));
  if (soldiers < 150) return;
  const c = sc[0][0]; const u = makeArmy(civ.id, c, soldiers, 1.05 * (civ.era >= 6 ? 0.85 : 1)); if (!u) return;
  u.merc = true; spend(civ, 'army', soldiers * MERC_GOLD);
  if (civ.id === G.patron || soldiers > 3000) log('war', `💰 The ${civ.adj} hire ${fmt(soldiers)} mercenaries at ${c.name}.`, { city: c, civ: civ.id });
}

// ---------------- the god's hand: Strike a Vein ----------------
// Place a gold vein (or, in forest and plains, a horse herd / in hills iron) on a tile; a city that owns it opens a work at once.
function strikeVein(x, y) {
  const i = idx(x, y); if (!inB(x, y) || BIO[M.biome[i]].water) return false;
  const b = M.biome[i]; let r = RES.findIndex(q => q.name === 'Gold');
  if (M.res[i] >= 0 && RES[M.res[i]].name === 'Gold') { // already gold: deepen it
    if (M.work[i] && M.workLv[i] < 3) { M.workLv[i]++; G.workVer = (G.workVer || 0) + 1; }
  } else M.res[i] = r;
  if (M.work[i] && WORK_K[M.work[i]] !== 'mine') { M.work[i] = 0; G.workVer = (G.workVer || 0) + 1; }
  const c = M.owner[i] >= 0 ? cityMap.get(M.owner[i]) : null;
  if (c && i !== c.t && !M.work[i]) setWork(i, 'mine', Math.max(1, Math.min(2, 1 + (civOf(c).era >= 2 ? 1 : 0))));
  G.workVer = (G.workVer || 0) + 1;
  if (c) computeYields(c);
  return { city: c, x, y };
}

// ---------------- panels ----------------
function sparkSvg(h, w = 74, hh = 18, col = '#ffd86b') {
  if (!h || h.length < 2) return '';
  const a = h.slice(-60), mn = Math.min(...a), mx = Math.max(...a), r = mx - mn || 1;
  const pts = a.map((v, i) => `${(i / (a.length - 1) * w).toFixed(1)},${(hh - 2 - (v - mn) / r * (hh - 4)).toFixed(1)}`).join(' ');
  return `<svg class="spark" width="${w}" height="${hh}" viewBox="0 0 ${w} ${hh}"><polyline points="${pts}" fill="none" stroke="${col}" stroke-width="1.4"/></svg>`;
}
function topBy(g, k = 'ex') { let b = null, bv = 0; for (const c of G.civs) if (c.alive && c.tr && (c.tr[k][g] || 0) > bv) { bv = c.tr[k][g]; b = c; } return b; }
function ledgerHtml(civ, short) {
  const L = civ.ledPrev; if (!L) return '<div class="rs">No accounts yet: the first year is not over.</div>';
  const tin = Object.values(L.in).reduce((s, v) => s + v, 0), tout = Object.values(L.out).reduce((s, v) => s + v, 0);
  const rows = (o, names, tot, cls) => Object.entries(o).filter(([, v]) => v >= 0.5).sort((a, b) => b[1] - a[1]).slice(0, short ? 3 : 9)
    .map(([k, v]) => `<div class="lrow"><span>${esc(names[k] || k)}</span><i style="width:${Math.round(v / Math.max(1, tot) * 100)}%" class="${cls}"></i><b>${fmt(v)}</b></div>`).join('');
  const net = tin - tout;
  return `<div class="ledger"><div class="lcol"><div class="lh">Income <b class="pos">${fmt(tin)}</b></div>${rows(L.in, LEDGER_IN, tin, 'li')}</div><div class="lcol"><div class="lh">Spending <b class="warc">${fmt(tout)}</b></div>${rows(L.out, LEDGER_OUT, tout, 'lo')}</div></div><div class="rs">Last year: ${net >= 0 ? '<span class="pos">+' : '<span class="warc">'}${fmt(net)}</span> · treasury ${civ.treasury < 0 ? `<span class="warc">${fmt(civ.treasury)} — bankrupt: no building, disrepair, desertion</span>` : fmt(civ.treasury)}</div>`;
}
function goodChips(list, cls) { return list.map(g => `<span class="chip ${cls || ''}" title="${esc(GOOD_USE[g] || '')}">${GOOD_ICON[g]} ${GOOD_NAME[g]}</span>`).join(''); }
function civWorksCount(civ) {
  const n = {}; let tot = 0;
  for (const c of citiesOf(civ.id)) for (const t of c.tiles) { const k = M.work[t]; if (k && M.owner[t] === c.id) { const kind = WORK_K[k]; n[kind] = (n[kind] || 0) + 1; tot++; } }
  return { n, tot };
}
function civEconomyHtml(civ) {
  if (civ.horde) return '';
  const sp = civSpecialty(civ, 3), w = civWorksCount(civ);
  let s = `<h3>Economy</h3>${ledgerHtml(civ, true)}`;
  if (sp.ex.length || sp.im.length) s += `<div class="rs">${sp.ex.length ? `Exports ${goodChips(sp.ex, 'ex')}` : ''} ${sp.im.length ? `Imports ${goodChips(sp.im, 'im')}` : ''}</div>`;
  if (w.tot) s += `<div class="rs">Works: ${Object.entries(w.n).map(([k, v]) => `${WORKS[k].icon} ${v} ${plural(v, WORKS[k].n.toLowerCase())}`).join(' · ')}</div>`;
  if (civ.era >= 6 && !citiesOf(civ.id).some(c => c.Y.oil > 0)) s += `<div class="rs warc">🛢 No oil fields of its own: its modern armies run on bought oil, or fight weaker.</div>`;
  // what it all means for you, in plain words
  const g = typeof civGod === 'function' ? civGod(civ) : null, tt = (civ.ledPrev && civ.ledPrev.out && civ.ledPrev.out.tithe) || 0;
  const tithe = g === 0 ? `<b>It pays your temples a tithe</b> (${fmt(tt)} gold last year), which becomes your belief: the richer it gets, the more belief you earn.` : g === 1 ? `Its tithe goes to the rival god (${fmt(tt)} gold last year).` : `Its faith is not yours, so it pays you no tithe. Convert it and it will.`;
  s += `<div class="explain"><b>💡 Gold and oil, in short.</b> Gold is this nation's money, not yours. It earns it from taxes, trade and mines, and spends it on armies, research, buildings, mines, walls and forts. If it runs out it goes bankrupt: no building, and its soldiers desert. Oil (from the Industrial Era) fuels tanks, planes and warships; without it they fight weaker. ${tithe} You steer the spending with your decree (God tab).</div>`;
  return s;
}
function cityEconomyHtml(c) {
  const civ = civOf(c), Y = c.Y;
  const row = (g, stock, rate) => `<span title="${esc(GOOD_USE[g])}">${GOOD_ICON[g]} ${GOOD_NAME[g]}</span><b>${stock}${rate != null ? ` <small>${rate}</small>` : ''}</b>`;
  let kv = row('wood', fmt(c.wood), `+${fmt(Y.wood)}/yr`) + row('stone', fmt(c.stone), `+${fmt(Y.stone)}/yr`) + row('ore', fmt(c.ore), `+${fmt(Y.ore)}/yr`);
  if (civ.era >= 6 || c.oil > 0) kv += row('oil', fmt(c.oil || 0), Y.oil ? `+${fmt(Y.oil)}/yr` : 'none drilled');
  kv += row('horses', Y.horses ? `${Y.horses} herd${Y.horses > 1 ? 's' : ''}` : civHorses(civ) ? 'from elsewhere' : 'none', null);
  kv += `<span title="${esc(GOOD_USE.gold)}">💰 Gold</span><b>+${fmt(Y.gold)}/yr <small>to the treasury</small></b>`;
  let s = `<h3>Resources</h3><div class="kv">${kv}</div>`;
  if (Y.luxSet && Y.luxSet.length) s += `<div class="chips">${Y.luxSet.map(l => `<span class="chip" title="${esc(GOOD_USE.lux)}">${RES[l].icon} ${RES[l].name}</span>`).join('')}</div>`;
  const ws = worksOf(c).filter(t => M.owner[t] === c.id);
  s += `<h3>Works <small>${ws.length} of ${maxWorks(c)}</small></h3>`;
  if (ws.length) s += `<div class="works">${ws.map(t => { const k = WORK_K[M.work[t]], lv = M.workLv[t], y = workYield(t, k, lv); const out = Object.entries(y).filter(([g]) => g !== 'food').map(([g, v]) => `${GOOD_ICON[g] || ''}${fmt(v)}`).join(' ');
    return `<div class="wk click" data-act="goto:${t % M.W}:${(t / M.W) | 0}" title="Level ${lv} of 3 · ${lv < 3 ? `level ${lv + 1} needs the ${ERAS[WORK_LV_ERA[lv + 1]]}` : 'fully built'}">${WORKS[k].icon} ${esc(workName(t, k, lv))} <span class="lv">${'●'.repeat(lv)}${'○'.repeat(3 - lv)}</span> <small>${out}${k === 'well' && civ.era < 6 ? ' (idle)' : ''}</small></div>`; }).join('')}</div>`;
  else s += `<div class="rs">None yet. Towns open mines, quarries, lumber camps, pastures and plantations on their land as they grow (1 + 1 per size step, up to 8).</div>`;
  return s;
}
function panelMarket() {
  const mk = ensureMarket();
  let s = `<h3>World Market</h3><div class="rs">Prices rise when the world wants more of a good than it offers. Towns short of a good buy it from towns with a surplus: their own nation's first, then foreign partners (from the Iron Age's Currency, or with a market or harbour).</div>`;
  s += `<div class="mkt"><div class="mh"><span>Good</span><span>Price</span><span>Trend</span><span>Top seller</span></div>`;
  for (const g of GOODS) {
    if (g === 'oil' && !oilKnown()) { s += `<div class="mr dim" title="${esc(GOOD_USE.oil)}"><span>${GOOD_ICON.oil} Oil</span><span>—</span><span class="rs">not yet found</span><span class="rs">Industrial Era</span></div>`; continue; }
    const h = mk.hist[g] || [], p = mk.p[g], old = h.length > 10 ? h[h.length - 11] : h[0] || p, ch = old ? (p - old) / old : 0;
    const top = topBy(g);
    s += `<div class="mr" title="${esc(GOOD_USE[g])}"><span>${GOOD_ICON[g]} ${GOOD_NAME[g]}</span><span><b>${p.toFixed(2)}</b> <small class="${ch > 0.08 ? 'warc' : ch < -0.08 ? 'pos' : 'dim'}">${ch > 0.08 ? '▲' : ch < -0.08 ? '▼' : '•'}</small></span><span>${sparkSvg(h)}</span><span>${top ? civTag(top, true) : '<i class="dim">nobody</i>'}</span></div>`;
  }
  s += `</div>`;
  const vols = STOCK_GOODS.filter(g => mk.vol[g] > 0).map(g => `${GOOD_ICON[g]} ${fmt(mk.vol[g])}`);
  if (vols.length) s += `<div class="rs">Shipped between nations last year: ${vols.join(' · ')}</div>`;
  const pat = G.patron >= 0 ? G.civs[G.patron] : null;
  if (pat && pat.alive) s += `<h3>👑 Your people's purse: ${civTag(pat)}</h3>${ledgerHtml(pat)}${(() => { const sp = civSpecialty(pat, 3); return sp.ex.length || sp.im.length ? `<div class="rs">${sp.ex.length ? `Exports ${goodChips(sp.ex, 'ex')}` : ''} ${sp.im.length ? `Imports ${goodChips(sp.im, 'im')}` : ''}</div>` : ''; })()}`;
  // richest nations
  const al = alive().filter(c => !c.horde).sort((a, b) => b.treasury - a.treasury).slice(0, 6);
  s += `<h3>Treasuries</h3>${al.map(c => { const L = c.ledPrev, tin = L ? Object.values(L.in).reduce((x, v) => x + v, 0) : 0, sp = civSpecialty(c, 2); return `<div class="row click" data-act="civ:${c.id}"><div class="grow">${civTag(c)} <span class="rs">${sp.ex.map(g => GOOD_ICON[g]).join('')}</span></div><div class="rs">💰 ${fmt(c.treasury)} <small>+${fmt(tin)}/yr</small></div></div>`; }).join('')}`;
  // works of the world
  const n = {}; if (M.work) for (let i = 0; i < M.N; i++) if (M.work[i]) { const k = WORK_K[M.work[i]]; n[k] = (n[k] || 0) + 1; }
  s += `<h3>Works of the world</h3><div class="chips">${Object.keys(WORKS).filter(k => n[k]).map(k => `<span class="chip">${WORKS[k].icon} ${fmt(n[k])} ${plural(n[k], WORKS[k].n.toLowerCase())}</span>`).join('') || '<i class="rs">None yet</i>'}</div>`;
  s += `<div class="rs dim">What each good is for: ${GOODS.map(g => `<span title="${esc(GOOD_USE[g])}">${GOOD_ICON[g]}</span>`).join(' ')} (hover).</div>`;
  return s;
}
