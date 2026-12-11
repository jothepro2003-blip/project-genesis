'use strict';
// ============================================================
//  WARFARE BY AGE — armies, walls & siege, trenches, air power, nuclear weapons
//  RISE AND FALL  — hegemons, coalitions, home continents, colonial breakaways
// ============================================================

// Military ages: what a nation's armies look like and can do. Derived from its technologies.
const MIL_AGES = [
  { n: 'Warband', pl: 'warbands', icon: '🪓', d: 'Clubs, axes and slings. Walls are nearly impossible to take.' },
  { n: 'Spear host', pl: 'spear hosts', icon: '🗡️', d: 'Bronze spears and shields.' },
  { n: 'Legion', pl: 'legions', icon: '🏹', d: 'Drilled infantry with siege engines that can batter down walls.' },
  { n: 'Feudal host', pl: 'feudal hosts', icon: '🐎', d: 'Armoured knights; stone castles make sieges long and bloody.' },
  { n: 'Musket regiment', pl: 'musket regiments', icon: '💣', d: 'Muskets and cannon — walls crumble before artillery.' },
  { n: 'Rifle division', pl: 'rifle divisions', icon: '🎖️', d: 'Rifles, machine guns and trenches. Fronts dig in; airships raid cities.' },
  { n: 'Armoured division', pl: 'armoured divisions', icon: '⚙️', d: 'Tanks break trench lines; bombers strike deep behind the front.' },
  { n: 'Strategic forces', pl: 'strategic forces', icon: '🚀', d: 'Jet bombers, missiles — and the bomb.' },
];
function milAge(civ) {
  if (!civ || civ.horde) return civ && civ.horde ? Math.min(3, civ.era) : 0;
  const u = civ.mods.unlock;
  if (u.nuke) return 7; if (u.tank) return 6; if (u.trench) return 5; if (u.cannon) return 4;
  if (civ.era >= 4) return 3; if (u.siege) return 2; if (civ.era >= 1) return 1; return 0;
}
const hasU = (civ, k) => !!(civ && !civ.horde && civ.mods && civ.mods.unlock[k]);
function milDesc(civ) {
  const a = MIL_AGES[milAge(civ)], x = [];
  if (hasU(civ, 'siege') && !hasU(civ, 'cannon')) x.push('siege engines');
  if (hasU(civ, 'cannon')) x.push('artillery');
  if (hasU(civ, 'trench')) x.push('trenches');
  if (hasU(civ, 'airship') && !hasU(civ, 'bomber')) x.push('airships');
  if (hasU(civ, 'bomber')) x.push('bombers');
  if (hasU(civ, 'tank')) x.push('tanks');
  if (milAge(civ) >= 7) x.push('helicopter gunships', 'submarines and carriers');
  else if (milAge(civ) >= 6) x.push('battleships');
  if (hasU(civ, 'nuke')) x.push('☢️ nuclear weapons');
  return { a, extra: x };
}

// ---- battle modifiers ----
// Technology gap: each military age of advantage is worth +22% in the field (up to +66%)
function ageEdge(a, b) { const d = milAge(G.civs[a]) - milAge(G.civs[b]); return d > 0 ? 1 + Math.min(3, d) * 0.22 : 1; }
// Entrenched: an army standing in its own nation's trench line fights at +60% (only +15% against tanks)
function trenchDef(u, enemyCiv) {
  const tr = G.trench && G.trench[u.t]; if (!tr || tr.c !== u.civ) return 1;
  return hasU(G.civs[enemyCiv], 'tank') ? 1.15 : 1.6;
}
// How much walls still count against this attacker: siege engines and cannon tear them down
function wallFactor(attCiv, defCiv) {
  const per = defCiv.era >= 4 ? 0.6 : 0.45; // castles
  const brk = hasU(attCiv, 'trench') ? 0.15 : hasU(attCiv, 'cannon') ? 0.3 : hasU(attCiv, 'siege') ? 0.65 : 1;
  return { per: per * brk, brk };
}
function siegeWord(attCiv) { return hasU(attCiv, 'cannon') ? 'artillery' : hasU(attCiv, 'siege') ? 'siege engines' : null; }

// ---- monthly warfare tick ----
function warfareTick() {
  if (!G.trench) G.trench = {};
  if (!G.air) G.air = [];
  if (G.month % 3 === 0) digTrenches();
  airTick();
  if (G.month === 6) { trenchDecay(); for (const civ of G.civs) if (civ.alive && civ._atWar) airLaunchYear(civ); nukeYear(); falloutYear(); }
}

// Trenches: where two trench-capable enemies share a front, they dig in along the border near their armies
function digTrenches() {
  const W = M.W;
  for (const w of G.wars) {
    if (!w.att.length || !w.def.length) continue;
    const sides = [w.att, w.def];
    if (!sides.every(s => s.some(id => hasU(G.civs[id], 'trench')))) continue;
    w.trenchN = w.trenchN || 0; if (w.trenchN > 160) continue;
    const armies = G.units.filter(u => u.type === 'army' && !u.dead && (w.att.includes(u.civ) || w.def.includes(u.civ)));
    let dug = 0;
    for (const u of armies) {
      if (!hasU(G.civs[u.civ], 'trench')) continue;
      const enemies = w.att.includes(u.civ) ? w.def : w.att;
      for (let dy = -4; dy <= 4 && dug < 24; dy++) for (let dx = -4; dx <= 4; dx++) {
        const x = Math.round(u.x) + dx, y = Math.round(u.y) + dy; if (x < 1 || y < 1 || x >= W - 1 || y >= M.H - 1) continue;
        const i = y * W + x, o = M.owner[i]; if (o < 0) continue; const oc = cityMap.get(o); if (!oc || oc.civ !== u.civ || G.trench[i]) continue;
        // a border tile facing the enemy
        let front = false;
        for (let k = 0; k < 4 && !front; k++) { const j = i + (k === 0 ? 1 : k === 1 ? -1 : k === 2 ? W : -W); const oj = M.owner[j]; if (oj >= 0) { const cj = cityMap.get(oj); if (cj && enemies.includes(cj.civ)) front = true; } }
        if (!front || isWater(i)) continue;
        G.trench[i] = { c: u.civ, w: w.id, y: G.year }; dug++; w.trenchN++;
      }
    }
    if (dug && !w.trenchLogged && !(G.year - (G.trenchLogY || -99) < 15)) { w.trenchLogged = 1; G.trenchLogY = G.year; const A = G.civs[w.att[0]], D = G.civs[w.def[0]]; log('war', `Trench lines scar the land as the ${A.adj} and ${D.adj} armies dig in. The ${w.name} becomes a war of attrition.`, { civ: A.id, civs: [A.id, D.id], major: true, why: 'both sides have rifles and machine guns — defenders in trenches fight at +60%' }); }
    if (dug) R.ovDirty = true;
  }
}
function trenchDecay() {
  const live = new Set(G.wars.map(w => w.id));
  for (const k in G.trench) { const t = G.trench[k]; if (!live.has(t.w)) { t.end = t.end || G.year; if (G.year - t.end > 8) delete G.trench[k]; } }
}

// Air power: airships (industrial) and bombers (modern) raid enemy cities; fighters may intercept
function airLaunchYear(civ) {
  const kind = hasU(civ, 'bomber') ? 'bomber' : hasU(civ, 'airship') ? 'airship' : null; if (!kind) return;
  const mine = citiesOf(civ.id); if (!mine.length) return;
  const en = enemyCivIds(civ.id); if (!en.length) return;
  const range = kind === 'airship' ? 26 : hasU(civ, 'nuke') ? 70 : 45;
  const sorties = Math.min(4, 1 + Math.floor(mine.length / 8)) + (civ.patronArms > G.year ? 1 : 0);
  for (let k = 0; k < sorties; k++) {
    if (!chance(kind === 'airship' ? 0.5 : 0.75)) continue;
    const from = pick(mine);
    const tgt = nearestCity(from.x, from.y, c => en.includes(c.civ) && Math.hypot(c.x - from.x, c.y - from.y) <= range, range);
    if (!tgt) continue;
    spend(civ, 'army', kind === 'airship' ? 20 : 40);
    G.air.push({ id: G.nextUnit++, kind, civ: civ.id, x: from.x, y: from.y, ox: from.x, oy: from.y, fx: from.x, fy: from.y, tx: tgt.x, ty: tgt.y, target: tgt.id, home: from.id, speed: kind === 'airship' ? 1.1 : kind === 'missile' ? 6 : 2.6, back: false });
  }
}
function airTick() {
  for (const a of G.air) {
    a.ox = a.x; a.oy = a.y;
    const tx = a.back ? a.fx : a.tx, ty = a.back ? a.fy : a.ty, d = Math.hypot(tx - a.x, ty - a.y);
    if (d <= a.speed) { a.x = tx; a.y = ty; if (a.back) a.dead = true; else { airStrike(a); a.back = a.kind !== 'missile'; if (a.kind === 'missile') a.dead = true; } }
    else { a.x += (tx - a.x) / d * a.speed; a.y += (ty - a.y) / d * a.speed; }
  }
  if (G.air.length) G.air = G.air.filter(a => !a.dead);
}
function airStrike(a) {
  const c = cityMap.get(a.target); const A = G.civs[a.civ];
  if (a.kind === 'missile') { if (c) nuclearStrike(A, c, a); return; }
  if (!c || !atWar(a.civ, c.civ)) return;
  const D = civOf(c);
  // interception by the defender's own aircraft (bombers face fighters; airships are slow, easy prey)
  const intercept = hasU(D, 'bomber') ? (a.kind === 'airship' ? 0.55 : 0.3) : hasU(D, 'airship') && a.kind === 'airship' ? 0.15 : 0;
  const w = findWar(a.civ, c.civ);
  if (chance(intercept)) { a.dead = true; a.back = false; if (w) w.downed = (w.downed || 0) + 1; Hooks.fx('battle', c.x, c.y); return; }
  const k = a.kind === 'airship' ? 0.025 : 0.05;
  const dead = c.pop * k; c.pop -= dead; c.garrison *= a.kind === 'airship' ? 0.92 : 0.82; c.stab = Math.max(0, c.stab - (a.kind === 'airship' ? 4 : 8));
  if (a.kind === 'bomber' && chance(0.25)) { const bs = Object.keys(c.b).filter(b => c.b[b] > 0); if (bs.length) c.b[pick(bs)]--; }
  if (w) { w.raids = (w.raids || 0) + 1; w.raidDead = (w.raidDead || 0) + dead; warCas(c.civ, a.civ, dead * 0.3, 0); }
  Hooks.fx('bomb', c.x, c.y);
  // one chronicle line per war per year, not one per raid
  if (w && !(G.year - (w.raidLogY || -99) < 4) && dead > 150) { w.raidLogY = G.year; log('war', `${a.kind === 'airship' ? 'Airships' : 'Bombers'} of the ${A.adj} rain fire on ${c.name}; ${fmt(dead)} die in the raid.`, { city: c, civ: a.civ, civs: [a.civ, c.civ], why: `${w.raids} air raids so far in the ${w.name}` }); }
}

// Nuclear weapons: a desperate nuclear power may use the bomb. Deterrence (an enemy with its own bombs) makes it rare.
function nukeYear() {
  for (const civ of alive()) {
    if (!hasU(civ, 'nuke') || !civ._atWar) continue;
    for (const w of G.wars) {
      const side = w.att.includes(civ.id) ? 1 : w.def.includes(civ.id) ? -1 : 0; if (!side) continue;
      const sc = warScore(w) * side; const cap = cityMap.get(civ.capital);
      const capThreat = cap && G.tick - cap.besieged < 12;
      const enemies = (side === 1 ? w.def : w.att).filter(id => G.civs[id] && G.civs[id].alive); if (!enemies.length) continue;
      const deterred = enemies.some(id => hasU(G.civs[id], 'nuke'));
      let p = (sc < -35 ? 0.12 : 0) + (capThreat ? 0.15 : 0) + (civ.gov === 'junta' ? 0.04 : 0) + (civ.ruler && civ.ruler.traits.includes('Mad') ? 0.1 : 0);
      if (deterred) p *= 0.25;
      if (!p || !chance(p)) continue;
      const foe = G.civs[pick(enemies)]; const fc = citiesOf(foe.id).sort((a, b) => b.pop - a.pop); if (!fc.length || !cap) continue;
      const tgt = fc[0];
      launchMissile(civ, cap, tgt);
      log('war', `☢️ The ${civ.name} launches a nuclear missile from ${cap.name} at ${tgt.name}, city of the ${foe.name}!`, { city: tgt, civ: civ.id, civs: [civ.id, foe.id], major: true, why: `${capThreat ? 'its capital was under siege' : `it was losing the ${w.name} (war score ${Math.round(sc)})`}${deterred ? ', despite the enemy’s own arsenal' : ''}` });
      break;
    }
  }
}
function launchMissile(civ, from, tgt) {
  G.air.push({ id: G.nextUnit++, kind: 'missile', civ: civ.id, x: from.x, y: from.y, ox: from.x, oy: from.y, fx: from.x, fy: from.y, tx: tgt.x, ty: tgt.y, target: tgt.id, home: from.id, fromName: from.name, speed: 6, back: false });
  civ.nukeY = G.year;
}
function nuclearStrike(A, c, a) {
  const x = c.x, y = c.y, D = civOf(c); let dead = 0;
  const fromName = (a && (a.fromName || cityMap.get(a.home)?.name)) || '';
  const tName = c.name, dName = D.name;
  Hooks.fx('nuke', x, y);
  for (const o of citiesNear(x, y, 6)) {
    const dd = Math.hypot(o.x - x, o.y - y);
    if (dd < 0.5 && o.pop < 9000) { dead += o.pop; destroyCity(o, `annihilated by a nuclear weapon of the ${A.adj}`); continue; }
    const k = dd < 0.5 ? 0.75 : 0.55 * (1 - dd / 6); dead += hurtCity(o, k, 'Nuclear blast'); o.garrison *= 0.3; o.stab = 0;
  }
  // fallout: the land around ground zero is poisoned for generations
  tilesIn(x, y, 3.5, (i, d) => { if (isLand(i)) { M.paint[i] = B.WASTE; M.fert[i] = 0.05; M.fertBase[i] = Math.min(M.fertBase[i], 0.25); } });
  for (const u of G.units) if (!u.dead && Math.hypot(u.x - x, u.y - y) < 3) u.dead = true;
  afterTerraform(true);
  markFert(x, y, 4);
  G.nukes = (G.nukes || 0) + 1;
  (G.fallout = G.fallout || []).push({ x, y, y0: G.year, cx: x, cy: y, by: A.id, byName: A.name, from: fromName, fx: a ? a.fx : x, fy: a ? a.fy : y, tgt: tName, victim: dName, hit: [] });
  // the world recoils; the victims never forget
  for (const o of alive()) if (o !== A) { const r = rel(A.id, o.id); r.v -= 35; r.grudge += 25; }
  if (D.alive && D !== A) { const r = rel(A.id, D.id); r.v -= 60; r.grudge += 60; D.nukedBy = A.id; }
  for (const cc of G.cities) cc.stab = Math.max(0, cc.stab - 6);
  log('disaster', `☢️ A nuclear missile of the ${A.name}${fromName ? `, launched from ${fromName},` : ''} strikes ${tName}${D !== A ? ` (${dName})` : ''}: the city ${cityMap.has(c.id) ? 'is engulfed in' : 'vanishes in'} nuclear fire. ${fmt(dead)} die; the land around it is poisoned for generations. The whole world recoils from the ${A.adj}.`, { x, y, civ: A.id, civs: [A.id, D.id], major: true, why: `the ${G.nukes === 1 ? 'first' : ordinal(G.nukes)} nuclear weapon ever used in anger` });
}

// Fallout drifts on the wind for 30 years, sickening the cities it passes over. Several strikes in a short time
// bring a nuclear winter: the sky darkens and harvests fail across the world.
const FALLOUT_YEARS = 30, WINTER_STRIKES = 3, WINTER_WINDOW = 25;
function falloutYear() {
  if (!G.fallout || !G.fallout.length) return;
  if (G.wind == null) G.wind = (G.opts.seed % 628) / 100;
  G.wind += rrange(-0.25, 0.25);
  for (const f of G.fallout) {
    const age = G.year - f.y0; if (age > FALLOUT_YEARS) continue;
    if (f.cx == null) { f.cx = f.x; f.cy = f.y; f.hit = []; }
    const k = 1 - age / FALLOUT_YEARS, sp = 0.7 * k;
    f.cx = clamp(f.cx + Math.cos(G.wind) * sp, 0, M.W - 1); f.cy = clamp(f.cy + Math.sin(G.wind) * sp * 0.8, 0, M.H - 1);
    const r = falloutR(f);
    for (const o of citiesNear(f.cx, f.cy, r)) {
      if (Math.hypot(o.x - f.cx, o.y - f.cy) > r) continue;
      o.pop -= o.pop * 0.035 * k; o.disasterY = G.year; o.stab = Math.max(0, o.stab - 4 * k);
      if (o.name !== f.tgt && !f.hit.includes(o.id) && age >= 1) { f.hit.push(o.id); o.hist.push(`${G.year}: Nuclear fallout from ${f.tgt} drifts over the city`); if (f.hit.length <= 3) log('disaster', `☢️ Fallout from the strike on ${f.tgt} drifts over ${o.name}; its people sicken.${f.byName ? ` (The bomb was the ${f.byName}'s.)` : ''}`, { city: o, civ: o.civ, why: `wind carried the poisoned cloud ${Math.round(Math.hypot(f.cx - f.x, f.cy - f.y))} tiles from ground zero` }); }
    }
  }
  // nuclear winter
  const recent = G.fallout.filter(f => G.year - f.y0 <= WINTER_WINDOW).length;
  if (recent >= WINTER_STRIKES) {
    const until = G.year + 6 + recent * 3;
    if (!G.nwinter || G.nwinter.until < G.year) {
      G.nwinter = { start: G.year, until, cause: 'nuclear' };
      log('disaster', `🌫️ Nuclear winter. Ash from ${recent} nuclear strikes darkens the sky; harvests fail across the world until about year ${until}.`, { major: true, why: `${recent} nuclear strikes in ${WINTER_WINDOW} years` });
      if (typeof godCard === 'function' && G.gods && !G.gods.sandbox) godCard('🌫️', 'Nuclear winter', `Ash from <b>${recent}</b> nuclear strikes darkens the sky. Every harvest in the world falls by a third until about year <b>${until}</b>.`, 'rival');
    } else if (until > G.nwinter.until) G.nwinter.until = until;
  }
}
function falloutR(f) { const age = G.year - f.y0; return 3.5 + Math.min(age, 20) * 0.12; }
function nuclearWinter() { return !!(G.nwinter && G.nwinter.until >= G.year); }

// ============================================================
//  RISE AND FALL
// ============================================================
function homeMass(civ) {
  if (civ.homeMass == null || civ.homeMass < 0) { const cap = cityMap.get(civ.capital) || citiesOf(civ.id)[0]; civ.homeMass = cap ? M.mass[cap.t] : -1; }
  return civ.homeMass;
}
function isColony(c, civ) { const hm = homeMass(civ); return hm >= 0 && M.mass[c.t] >= 0 && M.mass[c.t] !== hm; }
// share of the world's people held by a nation
function worldShare(civ) { let t = 0; for (const o of G.civs) if (o.alive) t += o.st.pop; return t ? civ.st.pop / t : 0; }

// Yearly: the hegemon is feared, others band together; overseas colonies and overstretched empires break apart
function riseFallYear() {
  const al = alive().filter(c => !c.horde && citiesOf(c.id).length);
  if (al.length < 2) return;
  const heg = al.reduce((a, b) => b.st.pop > a.st.pop ? b : a);
  const share = worldShare(heg);
  G.hegemon = share > 0.33 ? heg.id : -1;
  if (G.hegemon >= 0) {
    // fear of the giant: everyone else trusts it less, and each other more
    const others = al.filter(c => c !== heg);
    for (const o of others) { const r = rel(o.id, heg.id); if (r.met) r.v -= 3 + share * 8; }
    for (let i = 0; i < others.length; i++) for (let j = i + 1; j < others.length; j++) { const r = rel(others[i].id, others[j].id); if (r.met && !r.war) r.v += 3; }
    // a grand coalition forms against a dominant power (at most every 20 years)
    if (share > 0.4 && G.year - (G.coalitionY || -99) > 20 && !G.wars.some(w => w.coalition && (w.att.includes(heg.id) || w.def.includes(heg.id)))) formCoalition(heg, others, share);
  }
  // colonial independence
  for (const civ of al) {
    if (civ.era < 5 || G.year - (civ.colLossY || -99) < 40) continue;
    const cols = citiesOf(civ.id).filter(c => isColony(c, civ));
    if (cols.length < 3 || cols.length >= citiesOf(civ.id).length * 0.5) continue;
    const unhappy = cols.filter(c => c.stab < 40);
    if (unhappy.length >= 2 && chance(0.01 + unhappy.length * 0.005 + (civ._atWar ? 0.02 : 0))) {
      civ.colLossY = G.year;
      const mass = M.mass[unhappy[0].t]; const group = cols.filter(c => M.mass[c.t] === mass);
      const nc = secede(civ, group, 'colonists');
      if (nc) { nc.homeMass = mass; log('revolt', `The colonies of the ${civ.adj} across the sea declare independence as the ${nc.name}!`, { city: group[0], civ: nc.id, civs: [nc.id, civ.id], major: true, why: `${group.length} overseas cities, far from home and long neglected (stability under 40)` }); if (milPower(civ) > milPower(nc) * 1.2 && chance(0.6)) declareWar(civ.id, nc.id, { k: 'independence', t: 'to keep its colonies' }); }
    }
  }
  // great empires fracture: an overstretched realm with a weak ruler may split along its far provinces
  for (const civ of al) {
    const cs = citiesOf(civ.id); if (cs.length < 18) continue;
    const share2 = worldShare(civ); const avg = cs.reduce((t, c) => t + c.stab, 0) / cs.length;
    if (avg > 52 || G.year - (civ.fractY || -99) < 30 || !chance(0.02 + share2 * 0.05 + (civ.weary > 40 ? 0.02 : 0))) continue;
    const cap = cityMap.get(civ.capital); if (!cap) continue;
    const far = cs.filter(c => c !== cap).sort((a, b) => Math.hypot(b.x - cap.x, b.y - cap.y) - Math.hypot(a.x - cap.x, a.y - cap.y));
    const seed = far[0]; const group = far.filter(c => Math.hypot(c.x - seed.x, c.y - seed.y) < 22 && c.stab < 60).slice(0, Math.max(3, Math.floor(cs.length * 0.3)));
    if (group.length < 3) continue;
    const nc = secede(civ, group, 'rebels'); civ.fractY = G.year;
    if (nc) log('revolt', `The ${civ.name} fractures: its distant provinces break away as the ${nc.name}.`, { city: seed, civ: nc.id, civs: [nc.id, civ.id], major: true, why: `${cs.length} cities were too many to hold — average stability ${Math.round(avg)}, the farthest provinces ${Math.round(Math.hypot(seed.x - cap.x, seed.y - cap.y))} leagues from the capital` });
  }
}
function formCoalition(heg, others, share) {
  // the strongest nations that know the hegemon, and aren't its sworn allies
  const cand = others.filter(o => { const r = rel(o.id, heg.id); return r.met && !(r.ally && (r.pact || 0) > G.year); }).sort((a, b) => milPower(b) - milPower(a)).slice(0, 5);
  if (cand.length < 2) return;
  const tot = cand.reduce((t, c) => t + milPower(c), 0);
  if (tot < milPower(heg) * 0.6) return; // too weak to dare
  G.coalitionY = G.year;
  for (let i = 0; i < cand.length; i++) for (let j = i + 1; j < cand.length; j++) { const r = rel(cand[i].id, cand[j].id); if (!r.war) { r.ally = true; r.pact = G.year + 20; r.pactGod = false; r.v = Math.max(r.v, 40); } }
  const lead = cand[0];
  const w = declareWar(lead.id, heg.id, { k: 'coalition', t: `to break the dominance of the ${heg.adj}` });
  if (!w) return;
  w.coalition = true;
  // members join quietly — one chronicle line tells the story
  for (const o of cand.slice(1)) if (!atWar(o.id, heg.id)) { w.att.push(o.id); for (const e of w.def) { const r = rel(o.id, e); if (!r.war) { r.war = w.id; r.ally = false; r.v = Math.min(r.v, -30); } } o._atWar = true; }
  log('diplo', `Fearing the ${heg.name}, which now holds ${Math.round(share * 100)}% of the world’s people, ${cand.map(c => 'the ' + c.adj).join(', ')} form a Grand Coalition against it!`, { civ: lead.id, civs: [heg.id, ...cand.map(c => c.id)], major: true, why: 'no single power may rule the world unchallenged' });
}
