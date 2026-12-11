'use strict';
// ================= Round 5b: national walls, wall integrity in sieges, forts =================
// Nations with a cluster of towns raise walls along the borders they share with other nations, built from
// what their age knows (stakes, stone, castle walls, brick bastions, concrete). An enemy army must batter a
// section down before it can pass; the owner mends the breaches once the fighting moves on and rebuilds in
// better materials as it advances. Walls also hold borders in place. Forts are strongpoints on the frontier:
// an enemy army that comes near one must take it first.

const WALL_TIERS = [null,
  { n: 'Palisade', era: 0, str: 40, gold: 3, stone: 0, c: '#6e4a2a', top: '#b78a55', d: 'sharpened stakes and earth' },
  { n: 'Stone wall', era: 2, str: 90, gold: 6, stone: 3, c: '#6f6b62', top: '#c2bcae', d: 'dry stone and timber gates' },
  { n: 'Castle wall', era: 4, str: 160, gold: 10, stone: 5, c: '#857d6c', top: '#e2d8c0', d: 'high curtain walls with towers' },
  { n: 'Bastion line', era: 5, str: 240, gold: 14, stone: 7, c: '#7c4532', top: '#d38f6c', d: 'low brick star forts that shrug off cannon' },
  { n: 'Concrete line', era: 7, str: 380, gold: 20, stone: 9, c: '#4f545a', top: '#a9afb6', d: 'concrete bunkers, wire and minefields' },
];
const FORT_NAMES = ['Stockade', 'Stockade', 'Hill fort', 'Hill fort', 'Keep', 'Star fort', 'Star fort', 'Bunker complex', 'Bunker complex'];
const WALL_MIN_TOWNS = 3;
const WALLHIT = new Map(); // tile -> month it was last attacked (not saved: only delays repairs)

function wallTierFor(civ) { let t = 1; for (let k = 1; k < WALL_TIERS.length; k++) if ((civ.era || 0) >= WALL_TIERS[k].era) t = k; return t; }
function ensureWalls() {
  if (!M.wall || M.wall.length !== M.N) { M.wall = new Uint8Array(M.N); M.wallHp = new Uint8Array(M.N); M.wallCiv = new Int16Array(M.N).fill(-1); }
  if (!G.forts) G.forts = [];
}
const bumpWalls = () => { G.wallVer = (G.wallVer || 0) + 1; };
const tileCiv = i => { const o = M.owner[i]; if (o < 0) return -1; const c = cityMap.get(o); return c ? c.civ : -1; };
const wallUp = i => !!(M.wall && M.wall[i] && M.wallHp[i] > 0);
// how hard this nation's armies hit walls: siege engines, cannon, industrial artillery, tanks
function siegePower(civ) {
  let m = hasU(civ, 'tank') ? 4 : hasU(civ, 'trench') ? 3.4 : hasU(civ, 'cannon') ? 3 : hasU(civ, 'siege') ? 2 : 1;
  if ((civ.siegeTrain || -1) >= G.year) m *= 1.5;
  return m;
}
function wallCost(civ, tier) { return WALL_TIERS[tier].gold * (1 + 0.15 * (civ.era || 0)); }
function fortCost(civ) { return 120 * (1 + 0.2 * (civ.era || 0)); }
function fortStr(f) { const civ = G.civs[f.civ]; return (220 + 60 * (civ ? civ.era || 0 : 0)) * (civ ? civ.mods.def || 1 : 1); }

// ---------------- forts ----------------
const FZ = { v: -1, map: new Map() }; // tile -> fort, for the fort's tile and the 8 around it (its zone of control)
function fortZone() {
  if (FZ.v === (G.fortVer || 0) && FZ.g === G) return FZ.map;
  FZ.v = G.fortVer || 0; FZ.g = G; FZ.map.clear();
  for (const f of G.forts || []) { if (f.hp <= 0) continue; for (let k = -1; k < 8; k++) { const x = f.x + (k < 0 ? 0 : DX8[k]), y = f.y + (k < 0 ? 0 : DY8[k]); if (inB(x, y)) FZ.map.set(y * M.W + x, f); } }
  return FZ.map;
}
const fortById = id => (G.forts || []).find(f => f.id === id) || null;
function buildFort(civ, t, why) {
  ensureWalls();
  const x = t % M.W, y = (t / M.W) | 0;
  const f = { id: (G.nextFort = (G.nextFort || 0) + 1), t, x, y, civ: civ.id, hp: 100, y0: G.year, era: civ.era || 0, name: FORT_NAMES[Math.min(8, civ.era || 0)] };
  G.forts.push(f); G.fortVer = (G.fortVer || 0) + 1;
  if (civ.id === G.patron || why) log('war', `🏯 The ${civ.adj} raise a ${f.name.toLowerCase()} ${placeNear(x, y)}.`, { x, y, civ: civ.id, why: why || 'it guards the frontier: an enemy army that comes near must take it first, and it supplies armies marching from it' });
  return f;
}
function fortSite(civ, t) { // a valid place for a fort of this nation?
  if (t < 0 || t >= M.N) return 'off the map';
  const b = M.biome[t]; if (BIO[b].water) return 'in the water';
  const own = tileCiv(t); if (own !== civ.id) return 'outside your people’s land';
  if (G.cities.some(c => c.t === t)) return 'on a town';
  const x = t % M.W, y = (t / M.W) | 0;
  if ((G.forts || []).some(f => f.hp > 0 && f.civ === civ.id && Math.hypot(f.x - x, f.y - y) < 5)) return 'too close to another of their forts';
  return '';
}
function maxForts(civ) { const n = citiesOf(civ.id).length; return Math.min(6, Math.floor(n / 5) + ((typeof decreeOf === 'function' && decreeOf(civ) === 'fortify') ? 1 : 0) + (civ.id === G.patron ? 1 : 0)); }

// ---------------- yearly: build, mend, rebuild ----------------
let _tcv = null;
function wallsYear() {
  ensureWalls(); const { N, W, H } = M;
  const cand = new Map(), own = new Map();
  let changed = false;
  // owner nation of every tile, once (a Map lookup per tile and neighbour was the slow part)
  if (!_tcv || _tcv.length !== N) _tcv = new Int16Array(N);
  const cc = new Map(); for (const c of G.cities) cc.set(c.id, c.civ);
  for (let i = 0; i < N; i++) { const o = M.owner[i]; _tcv[i] = o < 0 ? -1 : (cc.get(o) ?? -1); }
  const TC = _tcv;
  for (let i = 0; i < N; i++) {
    const civ = TC[i];
    if (M.wall[i]) {
      const wc = M.wallCiv[i];
      if (civ !== wc) {
        if (civ < 0) { M.wallHp[i] = Math.max(0, M.wallHp[i] - 15); if (!M.wallHp[i]) { M.wall[i] = 0; M.wallCiv[i] = -1; } changed = true; continue; }
        M.wallCiv[i] = civ; M.wallHp[i] = Math.min(M.wallHp[i], 50); changed = true; // captured with the land
      }
      // a wall left deep inside the nation (its border moved, or the neighbour was swallowed) is quarried away
      const x = i % W, y = (i / W) | 0; let edge = false;
      for (let dy = -3; dy <= 3 && !edge; dy++) for (let dx = -3; dx <= 3; dx++) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue; const o = TC[ny * W + nx]; if (o >= 0 && o !== civ) { edge = true; break; } }
      if (!edge) { M.wallHp[i] = Math.max(0, M.wallHp[i] - 10); if (!M.wallHp[i]) { M.wall[i] = 0; M.wallCiv[i] = -1; } changed = true; continue; }
      (own.get(civ) || own.set(civ, []).get(civ)).push(i);
      continue;
    }
    if (civ < 0) continue;
    const b = M.biome[i]; if (BIO[b].water || b === B.MOUNTAIN || (M.work && M.work[i])) continue; // mountains are wall enough
    const c = cityMap.get(M.owner[i]); if (!c || c.t === i) continue;
    const x = i % W, y = (i / W) | 0; let nb = -1, walled = false;
    for (let k = 0; k < 4; k++) {
      const nx = x + DX8[k], ny = y + DY8[k]; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const j = ny * W + nx; if (BIO[M.biome[j]].water) continue;
      const cj = TC[j]; if (cj >= 0 && cj !== civ) { nb = cj; if (M.wall[j]) walled = true; }
    }
    if (nb < 0 || walled) continue; // the neighbour has already walled this stretch
    (cand.get(civ) || cand.set(civ, []).get(civ)).push(i, nb, c.id);
  }
  for (const civ of G.civs) {
    if (!civ.alive || civ.horde) continue;
    const cs = citiesOf(civ.id); const mine = own.get(civ.id) || [];
    const dec = typeof decreeOf === 'function' ? decreeOf(civ) : null, fortD = dec === 'fortify';
    const avail = wallTierFor(civ);
    const rate = fortD ? 0.14 : 0.03 + (1 - (civ.traits.agg ?? 0.5)) * 0.03;
    let budget = Math.max(0, civ.treasury - (civ._reserve || 30)) * rate;
    const pay = g => { if (g > budget) return false; budget -= g; spend(civ, 'defence', g); return true; };
    // 0. upkeep: garrisons, gatekeepers and repairs to keep the walls manned; an empty treasury lets them crumble
    if (mine.length) {
      let up = 0; for (const i of mine) up += wallCost(civ, M.wall[i]) * 0.06;
      if (goldOk(civ, up)) spend(civ, 'defence', up);
      else { const g = Math.max(0, civ.treasury - 5); spend(civ, 'defence', g); for (const i of mine) if (chance(0.15)) { M.wallHp[i] = Math.max(0, M.wallHp[i] - 25); changed = true; } if (civ.id === G.patron && chance(0.5)) log('econ', `💸 With no gold to man them, stretches of the ${civ.adj} walls fall into ruin.`, { civ: civ.id }); }
    }
    // 1. mend breaches and damage, away from the fighting
    let mended = 0;
    for (const i of mine) {
      if (M.wallHp[i] >= 100 || G.tick - (WALLHIT.get(i) ?? -99) < 10) continue;
      const g = wallCost(civ, M.wall[i]) * 0.35; if (!pay(g)) break;
      if (M.wallHp[i] === 0) mended++;
      M.wallHp[i] = Math.min(100, M.wallHp[i] + 40); changed = true;
    }
    if (mended >= 3 && (civ.id === G.patron || mended >= 12)) log('war', `🧱 The ${civ.adj} mend ${mended} breaches in their walls.`, { civ: civ.id, x: mine[0] % W, y: (mine[0] / W) | 0, why: 'the fighting has moved on, and masons are paid from the treasury' });
    // 2. rebuild in better materials
    if (mine.length && avail > 1) {
      let up = 0; const per = Math.ceil((4 + cs.length * 0.5) * (fortD ? 2.5 : 1));
      for (const i of mine) {
        if (up >= per || M.wall[i] >= avail || M.wallHp[i] < 60) continue;
        if (!pay(wallCost(civ, avail) - wallCost(civ, M.wall[i]) * 0.5)) break;
        M.wall[i] = avail; up++; changed = true;
      }
      if (up && (civ._wallT || 0) < avail) { civ._wallT = avail; log('war', `🧱 The ${civ.adj} begin rebuilding their walls as a ${WALL_TIERS[avail].n.toLowerCase()}: ${WALL_TIERS[avail].d}.`, { civ: civ.id, x: mine[0] % W, y: (mine[0] / W) | 0, why: `a new age brings new walls (strength ${WALL_TIERS[avail].str} a section, against ${WALL_TIERS[avail - 1].str} before)` }); }
    }
    // 3. new walls along the borders, nearest the towns and facing the most dangerous neighbours first
    if (cs.length >= WALL_MIN_TOWNS) {
      const cap = Math.min(520, (25 + 12 * cs.length) * (fortD ? 1.5 : 1));
      const per = Math.ceil((3 + cs.length * 0.6) * (fortD ? 2.5 : 1));
      const L = cand.get(civ.id);
      if (L && mine.length < cap) {
        const threat = new Map(), sc = [];
        const th = nb => { if (threat.has(nb)) return threat.get(nb); const r = rel(civ.id, nb), o = G.civs[nb]; let v = r.war ? 4 : (r.ally || r.pact > G.year) ? 0.25 : (o.vassalOf === civ.id || civ.vassalOf === nb) ? 0.2 : (r.v < -20 || r.grudge > 20) ? 2 : 1; if (o.horde) v = 3; threat.set(nb, v); return v; };
        for (let k = 0; k < L.length; k += 3) {
          if (th(L[k + 1]) < 0.3) continue; // no walls against allies, vassals or the overlord
          const i = L[k], c = cityMap.get(L[k + 2]); const x = i % W, y = (i / W) | 0;
          let adj = 0; for (let q = 0; q < 8; q++) { const nx = x + DX8[q], ny = y + DY8[q]; if (inB(nx, ny) && M.wall[ny * W + nx] && M.wallCiv[ny * W + nx] === civ.id) adj = 1; }
          sc.push([i, th(L[k + 1]) * (adj ? 1.7 : 1) / (1 + Math.hypot(c.x - x, c.y - y) * 0.2) * (0.9 + rnd() * 0.2), L[k + 1], c]);
        }
        sc.sort((a, b) => b[1] - a[1]);
        let built = 0, firstNb = -1;
        for (const [i, , nb, c] of sc) {
          if (built >= per || mine.length + built >= cap) break;
          const T = WALL_TIERS[avail]; let g = wallCost(civ, avail);
          if (T.stone) { if ((c.stone || 0) >= T.stone) c.stone -= T.stone; else g *= 1.4; }
          if (!pay(g)) break;
          M.wall[i] = avail; M.wallHp[i] = 100; M.wallCiv[i] = civ.id; built++; changed = true; if (firstNb < 0) firstNb = nb;
        }
        if (built && !civ._wallLog) { civ._wallLog = 1; civ._wallT = Math.max(civ._wallT || 0, avail); const o = G.civs[firstNb]; log('war', `🧱 The ${civ.name} begin a ${WALL_TIERS[avail].n.toLowerCase()} along their border${o ? ' with the ' + o.name : ''}.`, { civ: civ.id, civs: o ? [civ.id, o.id] : [civ.id], x: sc[0][0] % W, y: (sc[0][0] / W) | 0, major: civ.id === G.patron, why: `${cs.length} towns are worth defending; an enemy army must batter a section down before it can pass, and the walls hold the border in place` }); }
      }
    }
    // 4. forts on the frontier
    if (cs.length >= 5 && (civ.era || 0) >= 1) {
      const have = G.forts.filter(f => f.hp > 0 && f.civ === civ.id).length;
      if (have < maxForts(civ) && civ.id !== G.patron) {
        const L = cand.get(civ.id); let best = -1, bs = 0;
        if (L) for (let k = 0; k < L.length; k += 3) {
          const i = L[k], x = i % W, y = (i / W) | 0; if (fortSite(civ, i)) continue;
          let d = 1e9; for (const c of cs) d = Math.min(d, Math.hypot(c.x - x, c.y - y)); if (d < 3) continue;
          const r = rel(civ.id, L[k + 1]); const s = (r.war ? 4 : r.v < -20 ? 2 : 1) * (1 + Math.min(d, 10) * 0.1) * (0.8 + rnd() * 0.4);
          if (s > bs) { bs = s; best = i; }
        }
        if (best >= 0 && pay(fortCost(civ))) buildFort(civ, best);
      }
    }
    // 5. towers on the walls of big walled towns (Fortify decree, or a cautious nation with gold to spare)
    if (fortD || (civ.traits.agg ?? 0.5) < 0.4) {
      let n = fortD ? 2 : 1;
      for (const c of cs.slice().sort((a, b) => b.pop - a.pop)) {
        if (n <= 0) break; if ((c.b.walls || 0) < 3 || (c.towers || 0) >= 2 || c.sc < 3) continue;
        if (!pay(150 * (1 + 0.2 * (civ.era || 0)))) break;
        c.towers = (c.towers || 0) + 1; n--;
        if (civ.id === G.patron) log('war', `🗼 ${c.name} raises ${c.towers === 1 ? 'a' : 'a second'} ring of towers on its walls (defence ${DEF_TIERS[defTier(c)].n}).`, { city: c, civ: civ.id });
      }
    }
    // 6. siege train: a nation set on conquest buys engines and gunners to break walls faster
    if ((dec === 'crusade' || (civ.traits.agg ?? 0.5) > 0.75) && civ._atWar) {
      const g = Math.max(0, civ.treasury - (civ._reserve || 30)) * (dec === 'crusade' ? 0.08 : 0.04);
      if (g > 30) { spend(civ, 'warchest', g); if ((civ.siegeTrain || -1) < G.year - 1 && civ.id === G.patron) log('war', `⚒️ The ${civ.adj} pay for a siege train: their armies batter walls 50% faster.`, { civ: civ.id, why: `${fmt(g)} gold from the war chest` }); civ.siegeTrain = G.year + 1; }
    }
    // towns near intact walls or a fort of their own count one more defence point
    for (const c of cs) c.nwall = 0;
    if (mine.length || G.forts.length) for (const c of cs) {
      if (G.forts.some(f => f.hp > 0 && f.civ === civ.id && Math.abs(f.x - c.x) + Math.abs(f.y - c.y) <= 7)) { c.nwall = 1; continue; }
      for (const i of mine) { if (M.wallHp[i] > 0 && Math.abs(i % W - c.x) + Math.abs(((i / W) | 0) - c.y) <= 6) { c.nwall = 1; break; } }
    }
    // city walls mend between sieges
    for (const c of cs) if ((c.b.walls || 0) > 0 && (c.whp ?? 100) < 100 && G.tick - c.besieged > 12) { const g = (100 - (c.whp ?? 100)) * c.b.walls * 0.25; if (goldOk(civ, g)) { spend(civ, 'defence', g); c.whp = Math.min(100, (c.whp ?? 100) + 45); } }
  }
  // forts: lost with their land, decay if abandoned
  for (const f of G.forts) { if (f.hp <= 0) continue; const o = tileCiv(f.t); if (o !== f.civ) { if (o >= 0) { f.civ = o; f.hp = Math.min(f.hp, 50); G.fortVer = (G.fortVer || 0) + 1; } else { f.hp -= 20; if (f.hp <= 0) G.fortVer = (G.fortVer || 0) + 1; } } else if (f.hp < 100 && G.tick - (f.hitT || -99) > 10) f.hp = Math.min(100, f.hp + 30); }
  G.forts = G.forts.filter(f => f.hp > 0 || G.year - (f.deadY || G.year) < 30);
  if (changed) bumpWalls();
}

// ---------------- armies against walls and forts ----------------
// Called from moveAlong: is the next tile one this army may not simply walk onto?
function wallBlocks(u, t) {
  if (u.type !== 'army' || u.state !== 'move') return false;
  if (M.wall && M.wall[t] && M.wallHp[t] > 0) { const wc = M.wallCiv[t]; if (wc >= 0 && wc !== u.civ && atWar(u.civ, wc)) { u.breach = t; return true; } }
  if (G.forts && G.forts.length) { const f = fortZone().get(t); if (f && f.hp > 0 && f.civ !== u.civ && atWar(u.civ, f.civ) && !u.passF?.[f.id]) { u.breachF = f.id; return true; } }
  return false;
}
// One month of battering. Returns true while the army is busy at the wall.
function breachTick(u) {
  const civ = G.civs[u.civ];
  if (u.breachF) {
    const f = fortById(u.breachF);
    if (!f || f.hp <= 0 || f.civ === u.civ || !atWar(u.civ, f.civ)) { u.breachF = 0; return false; }
    const loss = 30 * Math.sqrt(Math.max(1, armyPower(u))) * siegePower(civ) / fortStr(f);
    f.hp = Math.max(0, f.hp - loss); f.hitT = G.tick; G.civs[f.civ]._fortHit = G.tick;
    u.soldiers *= 0.993; u.morale = Math.max(0, (u.morale ?? 1) - 0.005);
    warCas(u.civ, f.civ, 0, 0);
    if (chance(0.3)) Hooks.fx('battle', f.x + 0.5 + rrange(-0.4, 0.4), f.y + 0.5 + rrange(-0.4, 0.4));
    if (f.hp <= 0) {
      f.deadY = G.year; G.fortVer = (G.fortVer || 0) + 1; u.breachF = 0;
      const D = G.civs[f.civ];
      if (u.civ === G.patron || f.civ === G.patron || u.start > 1500) log('war', `🏯 The ${civ.adj} storm the ${D.adj} ${f.name.toLowerCase()} ${placeNear(f.x, f.y)}.`, { x: f.x, y: f.y, civ: u.civ, civs: [u.civ, f.civ], why: `${fmt(u.soldiers)} soldiers${siegeWord(civ) ? ' with ' + siegeWord(civ) : ''} wore it down` });
      return false;
    }
    return true;
  }
  const t = u.breach;
  if (t == null || !M.wall[t] || M.wallHp[t] <= 0 || M.wallCiv[t] === u.civ || !atWar(u.civ, M.wallCiv[t])) { u.breach = null; return false; }
  const T = WALL_TIERS[M.wall[t]], D = G.civs[M.wallCiv[t]];
  const loss = 30 * Math.sqrt(Math.max(1, armyPower(u))) * siegePower(civ) / (T.str * (D.mods.def || 1));
  M.wallHp[t] = Math.max(0, M.wallHp[t] - loss);
  WALLHIT.set(t, G.tick); D._wallHit = G.tick;
  u.soldiers *= 1 - 0.002 * M.wall[t]; u.morale = Math.max(0, (u.morale ?? 1) - 0.003);
  u.breachM = (u.breachM || 0) + 1;
  warCas(u.civ, D.id, 0, 0);
  if (chance(0.25)) Hooks.fx('battle', t % M.W + 0.5, ((t / M.W) | 0) + 0.5);
  if (M.wallHp[t] <= 0) {
    const x = t % M.W, y = (t / M.W) | 0;
    for (let k = 0; k < 4; k++) { const nx = x + DX8[k], ny = y + DY8[k]; if (!inB(nx, ny)) continue; const j = ny * M.W + nx; if (M.wall[j] && M.wallCiv[j] === D.id) { M.wallHp[j] = Math.max(0, M.wallHp[j] - 45); WALLHIT.set(j, G.tick); } }
    bumpWalls(); u.breach = null;
    const w = findWar(u.civ, D.id);
    if (u.civ === G.patron || D.id === G.patron || (w && !w.wallLog && (u.start > 1200 || M.wall[t] >= 3))) {
      if (w) w.wallLog = 1;
      log('war', `🧱 After ${u.breachM} month${u.breachM > 1 ? 's' : ''} of battering, the ${civ.adj} break through the ${D.adj} ${T.n.toLowerCase()} ${placeNear(x, y)}.`, { x, y, civ: u.civ, civs: [u.civ, D.id], why: `${fmt(u.soldiers)} soldiers${siegeWord(civ) ? ' with ' + siegeWord(civ) : ''} against a ${T.n.toLowerCase()} (strength ${T.str})` });
    }
    u.breachM = 0;
    return false;
  }
  return true;
}
// strength of a town's own walls, before a siege can reach the garrison
function cityWallStr(c) { const D = civOf(c); return 60 * (c.b.walls || 0) * (1 + 0.25 * defTier(c)) * (1 + 0.12 * (D.era || 0)) * ((c.fortY || 0) > G.year ? 1.3 : 1) * (D.mods.def || 1); }

// ---------------- pathfinding ----------------
let PATH_CIV = -1; // whose army is looking for a road (walls add no detour: an army marches straight and batters through where it meets one)
function armyPath(civId, s, t, naval, maxNodes) { PATH_CIV = civId; try { return findPath(s, t, naval, maxNodes); } finally { PATH_CIV = -1; } }

// ---------------- panels ----------------
function civWallsHtml(civ) {
  ensureWalls();
  let n = 0, hpSum = 0, br = 0; const tiers = {};
  for (let i = 0; i < M.N; i++) if (M.wall[i] && M.wallCiv[i] === civ.id) { n++; hpSum += M.wallHp[i]; if (!M.wallHp[i]) br++; tiers[M.wall[i]] = (tiers[M.wall[i]] || 0) + 1; }
  const forts = (G.forts || []).filter(f => f.hp > 0 && f.civ === civ.id);
  const cs = citiesOf(civ.id).length;
  if (!n && !forts.length) return `<div class="mini dim">🧱 No walls yet${cs < WALL_MIN_TOWNS ? ` (a nation raises them once it has ${WALL_MIN_TOWNS} towns)` : ' (they go up along borders with other nations, paid from the treasury)'}.</div>`;
  const tn = Object.entries(tiers).sort((a, b) => b[0] - a[0]).map(([t, k]) => `${k} ${WALL_TIERS[t].n.toLowerCase()}`).join(', ');
  return `<div class="mini" title="Walls go up along borders with other nations. An enemy army must batter a section down before it can pass; sections are mended after the fighting and rebuilt in better materials with each age.">🧱 <b>${n}</b> wall sections (${tn}) · ${Math.round(hpSum / Math.max(1, n))}% intact${br ? ` · <span style="color:#f08a70">${br} breached</span>` : ''}${forts.length ? ` · 🏯 ${forts.length} fort${forts.length > 1 ? 's' : ''}` : ''}${(civ.siegeTrain || -1) >= G.year ? ' · ⚒️ siege train' : ''}</div>`;
}
