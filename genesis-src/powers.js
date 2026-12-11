'use strict';
// ============================================================
//  DIVINE POWERS & NATURAL DISASTERS
// ============================================================
function placeNear(x, y) { const c = nearestCity(x, y, null, 25); return c ? `near ${c.name}` : 'in the wilderness'; }
function tilesIn(x, y, r, fn) {
  const R = Math.ceil(r);
  for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
    const nx = Math.round(x) + dx, ny = Math.round(y) + dy; if (!inB(nx, ny)) continue;
    const d = Math.hypot(dx, dy); if (d > r) continue; fn(ny * M.W + nx, d, nx, ny);
  }
}
function hurtCity(c, frac, why) {
  const loss = c.pop * frac; c.pop -= loss; c.disasterY = G.year; c.stab = Math.max(0, c.stab - frac * 60);
  c.hist.push(`${G.year}: ${why} (${fmt(loss)} dead)`);
  return loss;
}
function markFert(x, y, r) { G.fertRegions = G.fertRegions || []; G.fertRegions.push({ b: [Math.floor(x - r - 1), Math.floor(y - r - 1), Math.ceil(x + r + 1), Math.ceil(y + r + 1)], until: G.year + 40 }); Hooks.terrain([Math.floor(x - r - 1), Math.floor(y - r - 1), Math.ceil(x + r + 1), Math.ceil(y + r + 1)]); }
function afterTerraform(natural) {
  rebuildTerrain.urgent = !natural; rebuildTerrain(); rebuildTerrain.urgent = false; // the god's own acts are repainted first
  pathCache.clear();
  if (!natural) { // a god's reshaping drowns only the towns it paid for; any other town under water is lifted back out
    let lift = false;
    for (const c of G.cities) if (isWater(c.t) && !c._drownOk) { tilesIn(c.x, c.y, 1.5, i => { M.elev[i] = Math.max(M.elev[i], SEA + SINK_HOLD * 2); }); lift = true; }
    if (lift) { rebuildTerrain.urgent = true; rebuildTerrain(); rebuildTerrain.urgent = false; }
  }
  for (const c of G.cities.slice()) { const ok = c._drownOk; delete c._drownOk; if (isWater(c.t)) { log('disaster', `${c.name} sinks beneath the waves!`, { x: c.x, y: c.y, civ: c.civ, major: true }); destroyCity(c, ok ? 'drowned by the god' : 'swallowed by the sea'); } }
  for (const u of G.units) if (!u.dead && isWater(u.t) && G.civs[u.civ].mods.naval < 1) u.dead = true;
  // only travellers whose remaining road is now blocked need a new route (re-routing everyone caused a long freeze)
  for (const u of G.units) {
    if (u.dead || u.type === 'army' || !u.path) continue;
    const nv = Math.max(1, G.civs[u.civ].mods.naval); let ok = true;
    for (let k = u.pi; k < u.path.length; k++) if (moveCost(u.path[k], nv) === Infinity) { ok = false; break; }
    if (ok) continue;
    const p = cachedPath(u.t, u.dest, nv); if (p) { u.path = p; u.pi = 0; } else u.dead = true;
  }
  // natural disasters let the yearly territory cycle catch up (avoids a full-map recompute mid-game); divine acts show at once
  if (!natural) recomputeTerritory();
  for (const c of G.cities) computeYields(c);
  Hooks.territory();
}

// ----- terrain brushes (live) -----
const Brush = { dirty: null };
function brushDirty(x, y, r) {
  const d = Brush.dirty || (Brush.dirty = { x0: 1e9, y0: 1e9, x1: -1, y1: -1 });
  d.x0 = Math.min(d.x0, Math.floor(x - r - 2)); d.y0 = Math.min(d.y0, Math.floor(y - r - 2)); d.x1 = Math.max(d.x1, Math.ceil(x + r + 2)); d.y1 = Math.max(d.y1, Math.ceil(y + r + 2));
}
// Sink Land near a town: its ground sinks at a third of the speed, and drowning the town costs a toll in belief that
// grows with its size (free in sandbox). Unpaid, the town's ground holds just above the sea.
const SINK_TOWN_RATE = 0.33, SINK_HOLD = 0.006;
const drownToll = c => Math.min(300, Math.round(30 + c.pop / 120));
function brushApply(kind, x, y, r) {
  const touched = [];
  let guard = null; // tile -> the town standing on or next to it
  if (kind === 'lower') for (const c of citiesNear(x, y, r + 2)) tilesIn(c.x, c.y, 1.5, i => { (guard || (guard = new Map())).set(i, c); });
  tilesIn(x, y, r, (i, d) => {
    const w = 1 - smooth(r * 0.3, r, d);
    if (kind === 'raise') M.elev[i] = Math.min(1, M.elev[i] + 0.022 * w);
    else if (kind === 'lower') {
      const c = guard && guard.get(i);
      if (!c) { M.elev[i] = Math.max(0, M.elev[i] - 0.022 * w); return touched.push(i); }
      let e = M.elev[i] - 0.022 * w * SINK_TOWN_RATE;
      if (e < SEA + SINK_HOLD && !c._drownOk) { if (payDrown(c)) c._drownOk = true; else e = Math.max(e, Math.min(M.elev[i], SEA + SINK_HOLD)); }
      M.elev[i] = Math.max(0, e);
    }
    else if (isLand(i) && M.biome[i] !== B.MOUNTAIN && w > 0.3) {
      if (kind === 'forest') M.paint[i] = M.temp[i] < 0.42 ? B.TAIGA : M.temp[i] > 0.74 ? B.JUNGLE : B.FOREST;
      else if (kind === 'desert') { M.paint[i] = M.temp[i] < 0.3 ? B.TUNDRA : B.DESERT; M.fert[i] = Math.min(M.fert[i], 0.7); }
      else if (kind === 'bloom') { M.paint[i] = M.temp[i] < 0.3 ? B.TAIGA : M.temp[i] > 0.74 ? B.SAVANNA : B.GRASS; M.fert[i] = Math.max(M.fert[i], 1.7); M.fertBase[i] = Math.max(M.fertBase[i], 1.1); }
    }
    touched.push(i);
  });
  for (const i of touched) { classifyTile(i); }
  for (const i of touched) { const tx = i % M.W, ty = (i / M.W) | 0; for (let k = 0; k < 8; k++) { const nx = tx + DX8[k], ny = ty + DY8[k]; if (inB(nx, ny)) updateTileColor(ny * M.W + nx); } updateTileColor(i); }
  // repainted a few blocks a frame (urgent: the nearest first), instead of all at once in the middle of a tick
  (typeof queueTerrain === 'function' && typeof document !== 'undefined' ? queueTerrain : renderTerrain)(Math.floor(x - r - 1), Math.floor(y - r - 1), Math.ceil(x + r + 1), Math.ceil(y + r + 1), true);
  brushDirty(x, y, r); Brush.lx = x; Brush.ly = y;
}
function payDrown(c) {
  if (sandboxFree()) return true;
  const g = typeof ensureGods === 'function' ? (ensureGods(), G.gods) : null; if (!g) return true;
  const toll = drownToll(c);
  if (g.belief >= toll) { g.belief -= toll; if (typeof toast === 'function') toast(`🕳️ ${esc(c.name)} will be drowned: −${toll} belief.`); return true; }
  if (typeof toast === 'function' && (!UI._drownWarn || performance.now() - UI._drownWarn > 4000)) { UI._drownWarn = performance.now(); toast(`🕳️ ${esc(c.name)} holds its ground: drowning it costs ${toll} belief (you have ${Math.floor(g.belief)}).`); }
  return false;
}
function brushEnd(kind) {
  if (!Brush.dirty) return;
  Brush.dirty = null;
  afterTerraform();
  const nm = { raise: 'Mountains rise from the earth', lower: 'The land sinks and the waters rush in', forest: 'Forests spring up overnight', desert: 'The land withers into desert', bloom: 'A verdant bloom covers the land' }[kind];
  log('god', `By divine will: ${nm.toLowerCase()}.`, { x: Brush.lx, y: Brush.ly });
  brushDeed(kind, Brush.lx, Brush.ly, 6);
}

// ----- disasters -----
// A god's meteor or volcano is rare (one every 63 / 50 years), so it is devastating: every town within the core radius
// is destroyed outright, whatever its size or walls. Towns further out lose up to `ring` of their people (falling off
// with distance to nothing at R0) and wall levels.
const GOD_BLAST_RING = 0.6;
function godBlast(x, y, R0, why, what, add, core = 2.5, ring = GOD_BLAST_RING) {
  const hits = []; damageWorks(x, y, core + 1.5, 0.9);
  for (const c of citiesNear(x, y, R0)) {
    const d = Math.hypot(c.x - x, c.y - y), k = 1 - d / R0;
    if (d <= core) { hits.push({ n: c.name, gone: true, lost: c.pop }); add(c.pop); log('disaster', `${c.name} is wiped from the earth by ${what}.`, { x: c.x, y: c.y, civ: c.civ, major: true }); destroyCity(c, 'wiped out by ' + what); continue; }
    const lost = hurtCity(c, ring * k, why); add(lost);
    let wall = 0; if (c.b.walls > 0 && k > 0.4) { wall = Math.min(c.b.walls, k > 0.75 ? 2 : 1); c.b.walls -= wall; }
    hits.push({ n: c.name, pct: Math.round(ring * k * 100), lost, wall });
  }
  // tell the player exactly what the strike did (walls and defence rank do not soften it; distance does)
  if (G._actor !== 1 && typeof toast === 'function' && hits.length) {
    hits.sort((a, b) => (b.gone ? 1e9 : b.lost) - (a.gone ? 1e9 : a.lost));
    const t = hits.slice(0, 3).map(h => h.gone ? `${esc(h.n)} destroyed (${fmt(h.lost)})` : `${esc(h.n)} −${h.pct}% (${fmt(h.lost)})${h.wall ? `, ${h.wall > 1 ? h.wall + ' wall levels' : 'a wall level'}` : ''}`).join(' · ');
    toast(`${what === 'a falling star' ? '☄️' : '🌋'} ${t}${hits.length > 3 ? ` · +${hits.length - 3} more` : ''}`);
  }
}
const Powers = {
  meteor(x, y, natural) {
    const impact = () => {
      const r = 3.2;
      // a god's crater never drowns a town: the ground under and around each town keeps its height, so the hollow
      // can't fill with water over it (coastal towns used to 'sink beneath the waves' when the crater became a lake)
      const keep = []; if (!natural) for (const c of citiesNear(x, y, r + 2)) tilesIn(c.x, c.y, 1.5, i => keep.push([i, M.elev[i]]));
      tilesIn(x, y, r + 0.5, (i, d) => { const k = 1 - d / (r + 0.5); M.elev[i] = Math.min(M.elev[i], lerp(M.elev[i], natural ? 0.44 : Math.max(0.44, SEA + 0.015), k)); });
      for (const [i, e] of keep) M.elev[i] = e;
      tilesIn(x, y, r + 3, (i, d) => { if (d > r - 0.5 && M.elev[i] >= SEA) { M.paint[i] = B.WASTE; M.fert[i] = 0.2; } });
      let dead = 0;
      if (natural) { // a natural strike (or the storyteller's Falling Sky) can still erase a town
        for (const c of citiesNear(x, y, r + 0.6)) { dead += c.pop; log('disaster', `${c.name} is obliterated in a blinding flash.`, { x: c.x, y: c.y, civ: c.civ }); destroyCity(c, 'obliterated by a falling star'); }
        for (const c of citiesNear(x, y, 10)) dead += hurtCity(c, 0.6 * (1 - Math.hypot(c.x - x, c.y - y) / 10), 'Meteor impact shockwave');
      } else godBlast(x, y, 10, 'Meteor impact', 'a falling star', v => dead += v, 2.5, 0.6);
      for (const u of G.units) if (Math.hypot(u.x - x, u.y - y) < 4.5) u.dead = true;
      tilesIn(x, y, 7, i => { if (isForest(i) && chance(0.4)) ignite(i); });
      afterTerraform(natural);
      log(natural ? 'disaster' : 'god', `${natural ? 'A falling star strikes' : 'The heavens hurl a burning star'} ${placeNear(x, y)}!${dead >= 1 ? ` ${fmt(dead)} perish in the cataclysm.` : ' The land is scarred, but no one perishes.'}`, { x, y, major: true });
    };
    if (natural) { Hooks.fx('impact', x, y); impact(); } else Hooks.fx('meteor', x, y, null, impact);
  },
  quake(x, y, natural) {
    Hooks.fx('quake', x, y); damageWorks(x, y, 6, 0.3);
    let dead = 0;
    for (const c of citiesNear(x, y, 11)) {
      const k = 1 - Math.hypot(c.x - x, c.y - y) / 11;
      dead += hurtCity(c, 0.25 * k, 'Earthquake');
      if (chance(k)) c.b.walls = Math.max(0, c.b.walls - 1);
      for (const b in c.b) if (chance(k * 0.25) && c.b[b] > 0) c.b[b]--;
    }
    tilesIn(x, y, 6, (i, d) => { if (M.elev[i] > SEA + 0.02) M.elev[i] = clamp(M.elev[i] + (hash2(i, G.tick) - 0.45) * 0.05 * (1 - d / 6), SEA + 0.005, 1); });
    afterTerraform(natural);
    log(natural ? 'disaster' : 'god', `A great earthquake shakes the land ${placeNear(x, y)}; ${fmt(dead)} are buried in the rubble.`, { x, y, major: dead > 300 });
  },
  volcano(x, y, natural) {
    Hooks.fx('volcano', x, y);
    tilesIn(x, y, 3.2, (i, d) => { M.elev[i] = Math.max(M.elev[i], lerp(0.97, 0.62, d / 3.2)); M.paint[i] = 255; });
    tilesIn(x, y, 4.5, (i, d) => { if (d > 1.5) { M.paint[i] = B.WASTE; M.fert[i] = 0.2; } });
    tilesIn(x, y, 9, (i, d) => { if (d > 3) { M.fertBase[i] = Math.max(M.fertBase[i], 1.35); M.fert[i] = Math.min(M.fert[i], 0.35); } });
    let dead = 0;
    if (natural) {
      for (const c of citiesNear(x, y, 3.3)) { dead += c.pop; destroyCity(c, 'buried under ash and fire'); }
      for (const c of citiesNear(x, y, 9)) dead += hurtCity(c, 0.4 * (1 - Math.hypot(c.x - x, c.y - y) / 9), 'Volcanic eruption');
    } else godBlast(x, y, 9, 'Volcanic eruption', 'the eruption', v => dead += v, 3.3, 0.5);
    for (const u of G.units) if (Math.hypot(u.x - x, u.y - y) < 4) u.dead = true;
    tilesIn(x, y, 7, i => { if (isForest(i) && chance(0.5)) ignite(i); });
    G.volcanoes = (G.volcanoes || []).filter(v => v.until > G.tick); G.volcanoes.push({ x, y, until: G.tick + 240 });
    markFert(x, y, 9);
    afterTerraform(natural);
    log(natural ? 'disaster' : 'god', `A volcano erupts ${placeNear(x, y)}! Ash darkens the sky and ${fmt(dead)} die. The ash will one day make the soil rich.`, { x, y, major: true });
  },
  plague(x, y, natural) {
    const c = nearestCity(x, y, null, 12); if (!c) return false;
    if (c.plague > 0) return false;
    c.immune = 0;
    const P = startPlague(c, !natural);
    if (!natural) log('god', `A divine curse of pestilence falls upon ${c.name}.`, { x: c.x, y: c.y, civ: c.civ });
    Hooks.fx('plague', c.x, c.y);
  },
  drought(x, y, natural) {
    const r = 13;
    tilesIn(x, y, r, (i, d) => { M.fert[i] = Math.min(M.fert[i], 0.25 + 0.5 * d / r); });
    const hit = citiesNear(x, y, r); let lost = 0;
    for (const c of hit) { lost += c.food * 0.6; c.food *= 0.4; c.disasterY = G.year; const before = c.Y.food; computeYields(c); c._droughtLoss = before - c.Y.food; }
    markFert(x, y, r);
    Hooks.fx('drought', x, y);
    const hl = hit.reduce((s, c) => s + (c._droughtLoss || 0), 0), base = hit.reduce((s, c) => s + c.Y.food + (c._droughtLoss || 0), 0);
    log(natural ? 'disaster' : 'god', `A great drought parches the lands ${placeNear(x, y)}. Crops wither in the fields.`, { x, y, major: true, civs: hit.map(c => c.civ), why: hit.length ? `${hit.length} settlements lose ${Math.round(hl / Math.max(1, base) * 100)}% of their harvest and ${fmt(lost)} stored food; the land will take decades to recover` : 'the wilderness withers' });
  },
  fire(x, y, natural) {
    let n = 0;
    tilesIn(x, y, 2.5, i => { if (isLand(i)) { ignite(i, true); n++; } });
    Hooks.fx('fire', x, y);
    log(natural ? 'disaster' : 'god', `Wildfire rages through the lands ${placeNear(x, y)}!`, { x, y });
  },
  flood(x, y, natural) {
    let dead = 0; const r = 11;
    for (const c of citiesNear(x, y, r)) {
      const riv = M.river[c.t] || c.coastal || c.tiles.some(t => M.river[t]);
      if (!riv) continue;
      dead += hurtCity(c, 0.15 * (1 - Math.hypot(c.x - x, c.y - y) / r) + 0.04, 'Great flood');
      c.food *= 0.3; if (c.b.farm > 0) c.b.farm--;
    }
    tilesIn(x, y, r, i => { if (M.river[i] || M.landDist[i] <= 2) M.fertBase[i] = Math.max(M.fertBase[i], 1.1); });
    Hooks.fx('flood', x, y);
    log(natural ? 'disaster' : 'god', `The rivers burst their banks ${placeNear(x, y)}; ${fmt(dead)} drown in the great flood.`, { x, y, major: dead > 300 });
  },
  // ---- blessings ----
  harvest(x, y) {
    tilesIn(x, y, 11, i => { M.fert[i] = Math.max(M.fert[i], 1.7); });
    markFert(x, y, 11);
    for (const c of citiesNear(x, y, 11)) { c.food = c.pop * 1.2 * (1 + c.b.granary) + 50; c.starving = 0; computeYields(c); c.stab = Math.min(100, c.stab + 10); }
    Hooks.fx('bless', x, y);
    log('god', `The gods bless the fields ${placeNear(x, y)} with a bountiful harvest.`, { x, y });
  },
  heal(x, y) {
    let n = 0;
    for (const c of citiesNear(x, y, 11)) { if (c.plague > 0) { c.plague = 0; c.plagueId = -1; c.immune = G.year + 40; } c.pop *= 1.1; c.stab = Math.min(100, c.stab + 20); c.starving = 0; n++; }
    Hooks.fx('heal', x, y);
    log('god', `Divine light heals the sick and comforts the weary ${placeNear(x, y)}.`, { x, y });
    return n > 0;
  },
  prophet(c) {
    if (!c) return false;
    if (typeof godMission === 'function') return godMission(c);
    foundReligion(c, null);
  },
  ward(civ) {
    if (!civ || civ.horde) return false;
    return typeof godWard === 'function' ? godWard(civ) : false;
  },
  seed(x, y) {
    const t = idx(Math.round(x), Math.round(y));
    if (!isLand(t) || M.biome[t] === B.MOUNTAIN || tooClose(x, y, 3)) return false;
    const civ = createCiv({ t, pop: 320 });
    const avgTech = Math.round(alive().reduce((s, c) => s + c.techs, 0) / Math.max(1, alive().length));
    civ.techs = Math.floor(avgTech * 0.5); civ.era = eraOf(civ); recomputeMods(civ);
    recomputeTerritory();
    log('god', `By divine hand a new people is placed upon the world: the ${civ.name}.`, { x, y, civ: civ.id, major: true });
  },
  horde(x, y) {
    const t = idx(Math.round(x), Math.round(y)); if (!isLand(t)) return false;
    spawnHorde(t, rint(700, 1100) + G.year * 0.8);
  },
  smite(c, y) {
    if (typeof c === 'number') { // tile target: an army if one is close, else the nearest city
      const x = c; let best = null, bd = 1.6;
      for (const u of G.units) if (!u.dead && u.type === 'army') { const d = Math.hypot(u.x - x, u.y - y); if (d < bd) { bd = d; best = u; } }
      if (best) return Powers.strikeArmy(best);
      c = nearestCity(x, y, null, 2.5); if (!c) return false;
    }
    if (!c) return false;
    Hooks.fx('lightning', c.x, c.y);
    const loss = hurtCity(c, 0.7, 'Smitten by the gods'); c.garrison = 0; c.b.walls = 0;
    log('god', `Divine lightning smites ${c.name}! ${fmt(loss)} perish.`, { x: c.x, y: c.y, civ: c.civ, major: true });
    if (c.pop < 60) destroyCity(c, 'smitten by the gods');
  },
  strikeArmy(u) {
    const civ = G.civs[u.civ]; const k = u.soldiers * 0.6;
    u.soldiers -= k; u.morale = Math.min(u.morale ?? 1, 0.2);
    Hooks.fx('lightning', u.x, u.y);
    const w = G.wars.find(w => w.att.includes(u.civ) || w.def.includes(u.civ)); if (w) w.cas[u.civ] = (w.cas[u.civ] || 0) + k;
    log('god', `Divine lightning strikes the ${civ.adj} army! ${fmt(k)} soldiers perish and the survivors flee in terror.`, { x: u.x, y: u.y, civ: civ.id, major: true });
    if (u.soldiers < 12) u.dead = true; else if (!civ.horde) { goHome(u); u.retreating = true; }
  },
  // Rally Troops: every click musters a fresh army in the city and sends it straight at the nearest enemy.
  // At peace, the nation marches on the neighbour it hates most. Spamming it is allowed — it drains the city.
  rally(c) {
    const civ = civOf(c); if (!civ || civ.horde) return false;
    if (c.pop < 150) { if (G._actor !== 1) toast(`${esc(c.name)} is too small to rally troops (${Math.round(c.pop)} people; 150 needed). Try 📯 March from a bigger city.`); return false; }
    let en = enemyCivIds(civ.id);
    if (!en.length) {
      const cand = [];
      for (const o of alive()) {
        if (o === civ || o.horde) continue; const r = rel(civ.id, o.id); if (r.ally && (r.pact || 0) > G.year) continue;
        const oc = nearestCity(c.x, c.y, x => x.civ === o.id, 60); if (!oc) continue;
        cand.push([o, Math.hypot(oc.x - c.x, oc.y - c.y) * (1 + (r.v + 100) / 120)]);
      }
      if (!cand.length) return false;
      cand.sort((a, b) => a[1] - b[1]); const foe = cand[0][0];
      if (typeof inCradle === 'function' && inCradle(foe.id)) { if (G._actor !== 1) toast(`🍼 The nearest foe, the ${esc(foe.name)}, are protected by the Cradle years until year ${CRADLE_Y}. Use 📯 March to pick another target.`); return false; }
      if (!declareWar(civ.id, foe.id, { k: 'god', t: 'answering a divine call to arms' })) { if (G._actor !== 1) toast(civ.vassalOf === foe.id || foe.vassalOf === civ.id ? `The ${esc(civ.vassalOf === foe.id ? civ.name : foe.name)} are vassals of the ${esc(civ.vassalOf === foe.id ? foe.name : civ.name)}: overlord and vassal keep the peace.` : `The ${esc(civ.name)} cannot go to war with the ${esc(foe.name)} now.`); return false; }
      en = [foe.id];
    }
    const target = nearestCity(c.x, c.y, x => en.includes(x.civ), 90); if (!target) return false;
    const soldiers = Math.round(c.pop * 0.06 + (c.garrison || 0) * 0.5 + 150 + civ.era * 60); c.garrison = (c.garrison || 0) * 0.5;
    c.pop = Math.max(60, c.pop - soldiers * 0.4); c.stab = Math.max(0, c.stab - 1); // half are townsfolk, half answer the gods' call
    const u = makeArmy(civ.id, c, soldiers, 1.1 + (civ.patronArms > G.year ? 0.2 : 0)); if (!u) return false;
    u.rallied = true; u.morale = 1;
    const p = armyPath(civ.id, c.t, target.t, civ.mods.naval, 16000);
    if (p) { u.target = target.id; u.path = p; u.pi = 0; u.state = 'move'; u.nextRT = G.tick + 12; }
    Hooks.fx('war', c.x, c.y);
    log('war', `Answering the gods’ call, ${fmt(soldiers)} ${civ.adj} soldiers march from ${c.name} on ${target.name}.`, { city: c, civ: civ.id, civs: [civ.id, target.civ] });
    return true;
  },
  // March: a god orders one city to send its soldiers against a city of another nation.
  // Works for any nation (you can set others against each other). Declares war if needed.
  // Nuke: a nation with nuclear weapons launches a missile from one of its cities at a city of another nation
  // (within 70 tiles). Declares war if needed; one launch per nation every 10 years.
  nuke(src, tgt) {
    if (!src || !tgt) return false;
    const civ = civOf(src), foe = civOf(tgt);
    if (!civ || !foe || civ.horde || civ.id === foe.id) { toast('Choose a city of another nation as the target.'); return false; }
    if (!hasU(civ, 'nuke')) { toast(`☢️ The ${esc(civ.name)} have no nuclear weapons yet (they need Nuclear Fission).`); return false; }
    const d = Math.hypot(tgt.x - src.x, tgt.y - src.y);
    if (d > 70 && !sandboxFree()) { toast(`☢️ ${esc(tgt.name)} is ${Math.round(d)} tiles from ${esc(src.name)}: missiles reach 70.`); return false; }
    if ((civ.nukeY || -99) + 10 > G.year && !sandboxFree()) { toast(`☢️ The ${esc(civ.name)} launched a missile in ${civ.nukeY}: they can launch again in year ${civ.nukeY + 10}.`); return false; }
    if (!atWar(civ.id, foe.id)) {
      if (typeof inCradle === 'function' && inCradle(foe.id)) { toast(`🍼 The ${esc(foe.name)} are in their Cradle years: no one may strike them before year ${CRADLE_Y}.`); return false; }
      rel(civ.id, foe.id).truce = 0;
      if (!declareWar(civ.id, foe.id, { k: 'god', t: 'a nuclear strike on ' + tgt.name })) { toast(civ.vassalOf === foe.id || foe.vassalOf === civ.id ? `The ${esc(civ.vassalOf === foe.id ? civ.name : foe.name)} are vassals of the ${esc(civ.vassalOf === foe.id ? foe.name : civ.name)}: overlord and vassal keep the peace.` : `The ${esc(civ.name)} cannot go to war with the ${esc(foe.name)} now.`); return false; }
    }
    launchMissile(civ, src, tgt);
    log('war', `☢️ By the will of the gods, the ${civ.name} launches a nuclear missile from ${src.name} at ${tgt.name}, city of the ${foe.name}!`, { city: tgt, civ: civ.id, civs: [civ.id, foe.id], major: true });
    return true;
  },
  march(src, tgt) {
    if (!src || !tgt) return false;
    const civ = civOf(src), foe = civOf(tgt);
    if (!civ || !foe || civ.horde || civ.id === foe.id) { toast('Choose a city of another nation to march on.'); return false; }
    if (src.pop < 120) { toast(`${esc(src.name)} is too small to raise an army (${Math.round(src.pop)} people; 120 needed).`); return false; }
    const p = armyPath(civ.id, src.t, tgt.t, civ.mods.naval, 16000);
    if (!p) { toast(`No road leads from ${esc(src.name)} to ${esc(tgt.name)}${civ.mods.naval < 1 ? ' — the ' + esc(civ.adj) + ' cannot yet cross the sea' : ''}.`); return false; }
    if (!atWar(civ.id, foe.id)) {
      if (typeof inCradle === 'function' && inCradle(foe.id)) { toast(`🍼 The ${esc(foe.name)} are a god’s Chosen People in their Cradle years: no one may make war on them before year ${CRADLE_Y}.`); return false; }
      const r = rel(civ.id, foe.id); r.truce = 0;
      if (!declareWar(civ.id, foe.id, { k: 'god', t: 'commanded by the gods to march on ' + tgt.name })) { toast(civ.vassalOf === foe.id || foe.vassalOf === civ.id ? `The ${esc(civ.vassalOf === foe.id ? civ.name : foe.name)} are vassals of the ${esc(civ.vassalOf === foe.id ? foe.name : civ.name)}: overlord and vassal keep the peace.` : `The ${esc(civ.name)} cannot go to war with the ${esc(foe.name)} now.`); return false; }
    }
    const w = findWar(civ.id, foe.id); if (w) w.ordY = Math.max(w.ordY || 0, G.year + 10);
    // the march draws on the city, its garrison, and the garrisons of the nation's towns nearby
    let soldiers = src.pop * (0.07 + (src.b.barracks || 0) * 0.035) + (src.garrison || 0) * 0.6 + 80 + civ.era * 40 + (src.b.barracks || 0) * 60;
    src.garrison = (src.garrison || 0) * 0.3;
    let helpers = 0;
    for (const c of citiesOf(civ.id)) { if (c === src) continue; const d = Math.abs(c.x - src.x) + Math.abs(c.y - src.y); if (d > 10 || !c.garrison) continue; const take = c.garrison * 0.2; c.garrison -= take; soldiers += take; helpers++; }
    soldiers = Math.round(soldiers);
    src.pop = Math.max(60, src.pop - soldiers * 0.35); src.stab = Math.max(0, src.stab - 2);
    const u = makeArmy(civ.id, src, soldiers, 1.1 + (src.b.barracks || 0) * 0.1 + (civ.patronArms > G.year ? 0.2 : 0)); if (!u) return false;
    u.rallied = true; u.morale = 1; u.order = tgt.id; u.orderUntil = G.tick + 12 * 15;
    u.target = tgt.id; u.path = p; u.pi = 0; u.state = 'move'; u.nextRT = G.tick + 12;
    Hooks.fx('war', src.x, src.y);
    const def = Math.round((tgt.garrison || 0) + tgt.pop * 0.035 + 5);
    log('war', `📯 By divine command, ${fmt(soldiers)} ${civ.adj} soldiers march from ${src.name} on ${tgt.name}.`, { city: src, civ: civ.id, civs: [civ.id, foe.id], major: true, why: `${helpers ? `joined by men from ${helpers} nearby town${helpers > 1 ? 's' : ''}; ` : ''}${tgt.name} is held by about ${fmt(def)} defenders${tgt.b.walls ? ` behind level-${tgt.b.walls} walls` : ''}` });
    if (G._actor !== 1) toast(`📯 ${fmt(soldiers)} soldiers march from ${esc(src.name)} on ${esc(tgt.name)} (about ${fmt(def)} defenders${tgt.b.walls ? ', walled' : ''}).${soldiers < def * 1.5 ? ' ⚠️ That may not be enough — bless their arms or march from more cities.' : ''}`, 'god');
    if (typeof pingAt === 'function' && G._actor !== 1) pingAt(tgt.x, tgt.y, '📯', '#ffd76a');
    return true;
  },
  // Fortify: raises a city one defence rank (Bronze → Silver → Gold → Platinum → Diamond): a wall level, or once the
  // walls are as high as they go, +30% defence for 20 years. Then the city must wait FORTIFY_CD years, and its size caps its rank.
  fortify(c) {
    if (!c || civOf(c).horde) return false;
    const civ = civOf(c), me = G._actor !== 1, top = c.sc >= 4 || sandboxFree() ? 4 : 3;
    const why = fortifyBlock(c);
    if (why) { if (me) toast(why); return false; }
    const t0 = defTier(c), was = c.b.walls, tw0 = c.towers || 0; let what = '';
    // climb one rank: higher walls first, then 20 years of +30%, then rings of towers (up to 2)
    if (c.b.walls < top && defPoints(c) - ((c.fortY || 0) > G.year ? 1 : 0) < defTierCap(c)) { while (c.b.walls < top && wallPts(c.b.walls) === wallPts(was)) c.b.walls++; }
    else if ((c.fortY || 0) <= G.year) c.fortY = G.year + 20;
    else if ((c.towers || 0) < 2) { c.towers = (c.towers || 0) + 1; c.fortY = Math.max(c.fortY, G.year + 20); }
    else { if (sandboxFree() && defTier(c) < DEF_TIER_MAX) c.b.barracks = 3; c.fortY = G.year + 20; } // sandbox: keep climbing
    c.whp = 100; // and the walls stand whole again
    c.fortCD = sandboxFree() ? 0 : G.year + FORTIFY_CD;
    const gT = c.pop * 0.025 * (1 + c.b.walls * 0.4 + (c.b.barracks || 0) * 0.3) * 1.7; c.garrison = Math.max(c.garrison || 0, gT);
    Hooks.fx('faith', c.x, c.y);
    const t1 = defTier(c), T = DEF_TIERS[t1];
    log('god', `🏰 By divine hand, ${c.name} is fortified: ${c.b.walls > was ? `its walls rise to level ${c.b.walls}${c.b.walls === 4 ? ' — a fortress' : ''}` : (c.towers || 0) > tw0 ? `${c.towers === 1 ? 'a ring of towers rises' : 'a second ring of towers rises'} on its walls` : 'its defenders fight at +30% for 20 years'}. Its defence is now ${T.n}${t1 > t0 ? ` (was ${DEF_TIERS[t0].n})` : ''}.`, { city: c, civ: civ.id });
    return true;
  },
  // Barracks: a war camp beside the city (up to 3 — camp, barracks, army base). Bigger garrison, better-armed armies, bigger marches.
  barracks(c) {
    if (!c || civOf(c).horde) return false;
    if (c.sc < 2) { if (G._actor !== 1) toast(`${esc(c.name)} is only a ${SIZE_N[c.sc]}: barracks need a Town (${fmt(SIZE_T[2])} people).`); return false; }
    if ((c.b.barracks || 0) >= 3) { if (G._actor !== 1) toast(`${esc(c.name)} already has an army base (level 3).`); return false; }
    c.b.barracks = (c.b.barracks || 0) + 1;
    c.garrison = (c.garrison || 0) + 40 + c.pop * 0.02;
    log('god', `⛺ ${['', 'A war camp', 'Barracks', 'An army base'][c.b.barracks]} rises beside ${c.name}.`, { city: c, civ: c.civ, why: 'more soldiers stand ready there, armies raised nearby are better armed, and marches from it are larger' });
    return true;
  },
  // Sanctuary: a great temple. Cities of its faith within 6 tiles become twice as hard to convert.
  sanctuary(c) {
    if (!c || c.faith < 0 || civOf(c).horde) { if (G._actor !== 1) toast('A sanctuary needs a city that follows a faith.'); return false; }
    if (c.sc < 3) { if (G._actor !== 1) toast(`${esc(c.name)} is only a ${SIZE_N[c.sc]}: a sanctuary needs a Large Town (${fmt(SIZE_T[3])} people).`); return false; }
    if (c.sanct != null && c.sanctF === c.faith) { if (G._actor !== 1) toast(`${esc(c.name)} already has a sanctuary.`); return false; }
    c.sanct = G._actor || 0; c.sanctF = c.faith; c.b.temple = Math.max(c.b.temple || 0, 1);
    Hooks.fx('faith', c.x, c.y);
    log('god', `🕍 A great sanctuary of the ${G.religions[c.faith].name} rises in ${c.name}. Around it the faithful hold fast.`, { city: c, civ: c.civ, major: true, why: 'cities of this faith within 6 tiles are twice as hard to convert' });
    return true;
  },
  // Call to Arms: every city of a nation fills its garrison at once (half the men come from the townsfolk)
  // and its defenders fight at +25% for 10 years. The answer to an invasion; March is the attack.
  callArms(civ) {
    if (!civ || civ.horde || !civ.alive) return false;
    const me = G._actor !== 1;
    if ((civ.armsCD || 0) > G.year && !sandboxFree()) { if (me) toast(`📣 The ${esc(civ.name)} answered a call to arms recently: they can be called again in year ${civ.armsCD}.`); return false; }
    let raised = 0;
    for (const c of citiesOf(civ.id)) {
      const gT = c.pop * 0.025 * (1 + c.b.walls * 0.4 + (c.b.barracks || 0) * 0.3) * 1.7 * 1.5;
      const add = Math.max(0, gT - (c.garrison || 0)); if (add <= 0) continue;
      c.garrison = (c.garrison || 0) + add; c.pop = Math.max(30, c.pop - add * 0.5); raised += add;
    }
    civ.armsY = G.year + 10; civ.armsCD = G.year + 12;
    const cap = cityMap.get(civ.capital); if (cap) Hooks.fx('war', cap.x, cap.y);
    log('god', `📣 A call to arms rings through the lands of the ${civ.name}: ${fmt(raised)} men take up the defence of its ${citiesOf(civ.id).length} cities.`, { civ: civ.id, city: cap, major: true, why: 'every city’s garrison is full, and its defenders fight at +25% for 10 years' });
    return true;
  },
  // Shrine: a holy place of your faith in one of your cities. Every year it draws the cities within 9 tiles
  // toward your faith, as a small permanent mission. It falls silent if the city leaves your faith.
  shrine(c) {
    const me = G._actor !== 1, g = G._actor || 0;
    if (!c || civOf(c).horde) return false;
    if (typeof cityGod !== 'function' || cityGod(c) !== g) { if (me) toast(`⛩️ A shrine must stand in a city of your faith: ${esc(c.name)} follows ${c.faith >= 0 ? 'the ' + esc(G.religions[c.faith].name) : 'no faith'}.`); return false; }
    const gs = G.gods; if (!gs) return false;
    const live = gs.shrines.filter(sh => sh.g === g && shrineLive(sh));
    if (live.some(sh => sh.c === c.id)) { if (me) toast(`⛩️ ${esc(c.name)} already has a shrine.`); return false; }
    const cap = shrineCap();
    if (live.length >= cap) { if (me) toast(`⛩️ You already keep ${live.length} shrine${live.length === 1 ? '' : 's'}, the most this age allows (${cap}). Each new age allows one more.`); return false; }
    gs.shrines = gs.shrines.filter(sh => shrineLive(sh));
    gs.shrines.push({ c: c.id, g, f: c.faith, y: G.year, conv: 0 });
    Hooks.fx('faith', c.x, c.y);
    log('god', `⛩️ A shrine of the ${G.religions[c.faith].name} is raised in ${c.name}. Pilgrims carry its faith to the cities around it.`, { city: c, civ: c.civ, major: true, why: `cities within ${SHRINE_R} tiles are drawn toward your faith for as long as ${c.name} keeps it` });
    return true;
  },
  blessArms(civ) {
    if (civ.horde) return false;
    civ.patronArms = G.year + 15;
    civ.manpower = Math.max(civ.manpower || 0, civ.mpMax || 0);
    for (const u of G.units) if (u.civ === civ.id && u.type === 'army') { u.morale = 1; u.equip = Math.max(u.equip, 1.2); }
    for (const c of citiesOf(civ.id)) c.garrison *= 1.3;
    const cap = cityMap.get(civ.capital); if (cap) Hooks.fx('gold', cap.x, cap.y);
    log('god', `The gods bless the arms of the ${civ.name}. For 15 years its soldiers fight with divine fury (+50% strength, less attrition, full levies).`, { civ: civ.id, x: cap?.x, y: cap?.y, major: true });
  },
  revolt(c) {
    if (!c) return false;
    const civ = civOf(c);
    for (const o of citiesOf(civ.id)) if (Math.hypot(o.x - c.x, o.y - c.y) < 13 && o.id !== civ.capital) o.stab = Math.min(o.stab, 20);
    c.stab = 5; c.unrest = 5;
    Hooks.fx('revolt', c.x, c.y);
    cityRevolt(c);
  },
  golden(civ) { startGolden(civ, 'divine inspiration'); },
  enlighten(civ) {
    if (civ.techs >= TECHS.length) return false;
    civ.techs++; civ.era = eraOf(civ); recomputeMods(civ);
    const cap = cityMap.get(civ.capital); if (cap) Hooks.fx('bless', cap.x, cap.y);
    log('god', `A divine vision grants the ${civ.adj} the secrets of ${TECHS[civ.techs - 1].n}.`, { civ: civ.id });
  },
  gold(civ) {
    const g = 300 + civ.st.pop * 0.05; earn(civ, 'gods', g);
    const cap = cityMap.get(civ.capital); if (cap) Hooks.fx('gold', cap.x, cap.y);
    log('god', `Gold rains from the heavens upon the ${civ.name} (+${fmt(g)}).`, { civ: civ.id });
  },
  outpost(x, y) {
    const tx = clamp(Math.round(x), 0, M.W - 1), ty = clamp(Math.round(y), 0, M.H - 1), t = ty * M.W + tx;
    const say = m => { if (G._actor !== 1) toast(m); return false; };
    const o = tileCiv(t); if (o < 0) return say('Choose land that belongs to a nation: the fort is theirs to man.');
    const civ = G.civs[o]; if (civ.horde) return say('A horde builds no forts.');
    const bad = fortSite(civ, t); if (bad) return say(`A fort cannot go there: ${bad}.`);
    const have = (G.forts || []).filter(f => f.hp > 0 && f.civ === civ.id).length, cap = maxForts(civ);
    if (have >= cap && !sandboxFree()) return say(`The ${esc(civ.name)} already hold ${have} fort${have === 1 ? '' : 's'}, as many as ${citiesOf(civ.id).length} towns can man (one per 5 towns${civ.id === G.patron ? ', and one more for your people' : ''}).`);
    const f = buildFort(civ, t, 'raised by the gods: an enemy army that comes near must take it first, and it supplies armies marching from it');
    Hooks.fx('faith', tx, ty);
    if (G._actor !== 1) toast(`🏯 A ${f.name.toLowerCase()} rises for the ${esc(civ.name)}.`, 'god');
    return true;
  },
  vein(x, y) {
    const tx = clamp(Math.round(x), 0, M.W - 1), ty = clamp(Math.round(y), 0, M.H - 1), r = strikeVein(tx, ty); if (!r) return false;
    Hooks.fx('gold', tx, ty);
    log('god', `⛏️ The gods split the rock ${placeNear(tx, ty)}: a vein of gold glitters in the earth${r.city ? `, and ${r.city.name} opens a gold mine` : ''}.`, { x: tx, y: ty, civ: r.city ? r.city.civ : undefined });
  },
  favor(civ) {
    civ.godBless = G.year + 15;
    for (const c of citiesOf(civ.id)) { c.stab = Math.min(100, c.stab + 15); c.unrest = 0; }
    const cap = cityMap.get(civ.capital); if (cap) Hooks.fx('bless', cap.x, cap.y);
    log('god', `The ${civ.name} basks in divine favour. Its people are content.`, { civ: civ.id });
  },
  assassinate(civ) {
    if (civ.horde) return false;
    const cap = cityMap.get(civ.capital); if (cap) Hooks.fx('lightning', cap.x, cap.y);
    rulerDies(civ, 'struck down by divine wrath');
  },
  peace(civ) {
    const ws = G.wars.filter(w => w.att.includes(civ.id) || w.def.includes(civ.id));
    if (!ws.length) return false;
    for (const w of ws) endWar(w, null, 'treaty');
    log('god', `A divine voice commands the ${civ.name} to lay down its arms.`, { civ: civ.id });
  },
  war(a, b) {
    if (a.id === b.id || atWar(a.id, b.id)) return false;
    const r = rel(a.id, b.id); r.truce = 0; r.god -= 40;
    declareWar(a.id, b.id, { k: 'god', t: 'goaded by whispers from the heavens' });
    { const w = findWar(a.id, b.id); if (w) w.ordY = Math.max(w.ordY || 0, G.year + 8); } // a war the gods started is fought, not settled at once
  },
  ally(a, b) {
    if (a.id === b.id) return false;
    const r = rel(a.id, b.id); const w = findWar(a.id, b.id); if (w) endWar(w, null, 'treaty');
    r.v = 85; r.god += 60; r.ally = true; r.grudge = 0; r.met = true; r.pact = G.year + 80; r.pactGod = true;
    log('god', `The gods bind the ${a.name} and the ${b.name} in a sacred alliance — it will hold for 80 years, and each will defend the other.`, { civ: a.id, civs: [a.id, b.id], major: true });
  },
  // Demand Submission: a nation at least twice as strong makes a weaker one its vassal. The vassal takes the
  // overlord's state faith, is bound to it in alliance, and (for your people) pays you belief every year.
  submit(a, b) {
    if (a.id === b.id || a.horde || b.horde) return false;
    const say = m => { if (G._actor !== 1) toast(m); return false; };
    if (b.vassalOf === a.id) return say(`The ${esc(b.name)} already serve the ${esc(a.name)}.`);
    if (a.vassalOf != null) return say(`The ${esc(a.name)} are themselves a vassal and cannot take vassals.`);
    if (typeof isChosen === 'function' && isChosen(b.id)) return say(`The ${esc(b.name)} are a god’s Chosen People: they will never kneel.`);
    { const nv = alive().filter(v => v.vassalOf === a.id).length; if (nv >= MAX_VASSALS) return say(`The ${esc(a.name)} already hold ${nv} vassals, as many as one realm can keep in line.`); }
    const pa = milPower(a), pb = milPower(b), w = findWar(a.id, b.id), winning = w && warScore(w) * (w.att.includes(a.id) ? 1 : -1) >= 20;
    const need = winning ? 1.5 : 3;
    if (pa < pb * need) return say(`The ${esc(b.name)} refuse: the ${esc(a.name)} are not strong enough (${fmt(pa)} against ${fmt(pb)}; ${need === 3 ? '3× their strength, or 1.5× and a war going well,' : '1.5× their strength'} is needed).`);
    if (!rel(a.id, b.id).met && !sandboxFree()) return say(`The ${esc(a.name)} and the ${esc(b.name)} have not yet met.`);
    if (w) endWar(w, w.att.includes(a.id) ? 'att' : 'def', 'treaty');
    for (const v of alive()) if (v.vassalOf === b.id) v.vassalOf = null; // a vassal's own vassals go free
    b.vassalOf = a.id; b.vassalY = G.year; R.ovDirty = true;
    const r = rel(a.id, b.id); r.ally = true; r.pact = G.year + 999; r.pactGod = true; r.v = Math.max(r.v, 40); r.met = true;
    if (a.religion >= 0 && b.religion !== a.religion) { adoptReligion(b, a.religion, true); for (const c of citiesOf(b.id)) if (chance(0.6)) c.faith = a.religion; }
    const cap = cityMap.get(b.capital);
    log('diplo', `⛓️ The ${b.name} kneel before the ${a.name} and become their vassal${a.religion >= 0 ? `, taking up the ${G.religions[a.religion].name}` : ''}.`, { city: cap, civ: b.id, civs: [a.id, b.id], major: true, why: `${fmt(pa)} against ${fmt(pb)}${winning ? ', and a war going badly for them' : ''}` });
    return true;
  },
  discord(a, b) {
    if (a.id === b.id) return false;
    const r = rel(a.id, b.id); r.v -= 60; r.god -= 60; r.ally = false; r.pact = 0; r.pactGod = false; r.met = true;
    log('god', `The gods sow discord between the ${a.adj} and the ${b.adj}. Old friends become bitter rivals.`, { civ: a.id });
  },
};
function isForest(i) { const b = M.biome[i], c = M.cbiome[i]; return b === B.FOREST || b === B.JUNGLE || b === B.TAIGA || (b === B.HILLS && (c === B.FOREST || c === B.JUNGLE || c === B.TAIGA)); }
function ignite(i, force) {
  if (M.fire[i] || isWater(i)) return;
  // freshly burnt ground has nothing left to burn for a generation — this is what lets a wildfire die out
  if (M._burnt && M._burnt[i] && G.year - M._burnt[i] < 30) return;
  if (!force && !isForest(i)) return;
  G._fires = G._fires || [];
  if (G._fires.length > 900) return;
  M.fire[i] = rint(5, 10); G._fires.push(i);
}
function fireTick() {
  if (!G._fires || !G._fires.length) return;
  const next = [], burnt = [], cur = G._fires; G._fires = [];
  for (const i of cur) {
    const x = i % M.W, y = (i / M.W) | 0;
    for (let k = 0; k < 8; k++) {
      const nx = x + DX8[k], ny = y + DY8[k]; if (!inB(nx, ny)) continue; const j = ny * M.W + nx;
      if (!M.fire[j] && M.cityAt[j] < 0 && (isForest(j) ? chance(0.16) : (M.biome[j] === B.GRASS || M.biome[j] === B.SAVANNA || M.biome[j] === B.PLAINS) && chance(0.008))) ignite(j, true);
    }
    const ci = M.owner[i]; if (ci >= 0 && chance(0.1)) { const c = cityMap.get(ci); if (c) { c.pop *= 0.997; c.disasterY = G.year; } }
    M.fire[i]--;
    if (M.fire[i] <= 0) { M.fire[i] = 0; burnt.push(i); (M._burnt || (M._burnt = new Uint16Array(M.N)))[i] = Math.max(1, G.year); } else next.push(i);
  }
  G._fires = G._fires.concat(next);
  if (burnt.length) {
    // repaint only the small blocks that hold burnt tiles: fires in several places at once used to repaint
    // one box spanning all of them — often most of the map — every month, which crawled on large worlds
    const blocks = new Map();
    for (const i of burnt) {
      const x = i % M.W, y = (i / M.W) | 0;
      if (isForest(i)) M.paint[i] = M.temp[i] < 0.4 ? B.TUNDRA : B.PLAINS;
      M.fert[i] = Math.min(M.fert[i], 0.6); classifyTile(i); updateTileColor(i);
      const k = (y >> 3) * 4096 + (x >> 3); const bb = blocks.get(k);
      if (!bb) blocks.set(k, [x, y, x, y]); else { if (x < bb[0]) bb[0] = x; if (y < bb[1]) bb[1] = y; if (x > bb[2]) bb[2] = x; if (y > bb[3]) bb[3] = y; }
    }
    if (typeof document !== 'undefined' && terrainCanvas) for (const bb of blocks.values()) (typeof queueTerrain === 'function' ? queueTerrain : renderTerrain)(bb[0] - 1, bb[1] - 1, bb[2] + 1, bb[3] + 1);
  }
}
function naturalDisaster() {
  const kind = weightedPick([['quake', 3], ['volcano', 0.8], ['drought', 3], ['fire', 3], ['flood', 3], ['meteor', 0.2]], k => k[1])[0];
  const c = G.cities.length ? pick(G.cities) : null;
  let x, y;
  if (kind === 'volcano' || kind === 'quake') {
    let found = false;
    for (let k = 0; k < 300 && !found; k++) { const t = rint(0, M.N - 1); if (M.biome[t] === B.MOUNTAIN && (!c || chance(0.3) || G.cities.some(o => Math.hypot(o.x - t % M.W, o.y - ((t / M.W) | 0)) < 12))) { x = t % M.W; y = (t / M.W) | 0; found = true; } }
    if (!found) return;
  } else if (kind === 'fire') {
    let found = false;
    for (let k = 0; k < 300 && !found; k++) { const t = rint(0, M.N - 1); if (isForest(t)) { x = t % M.W; y = (t / M.W) | 0; found = true; } }
    if (!found) return;
  } else if (kind === 'meteor') { x = rint(10, M.W - 10); y = rint(10, M.H - 10); }
  else { if (!c) return; x = c.x + rint(-4, 4); y = c.y + rint(-4, 4); }
  Powers[kind](x, y, true);
}

// ---------------- the storyteller: great catastrophes ----------------
// Every 90–160 years (the first after year 140) the world suffers one great catastrophe, announced 4 years ahead.
// The signs appear in the chronicle and the omen tray; a god may pay to lessen it (it strikes at half strength).
const CATA = {
  quakes: { n: 'The Great Sundering', icon: '🌍', what: 'a chain of great earthquakes', sign: 'The earth groans and wells run dry' },
  supervolcano: { n: 'The Mountain of Fire', icon: '🌋', what: 'a supervolcano, and a volcanic winter after it', sign: 'Smoke pours from the mountains and the ground swells' },
  deluge: { n: 'The Great Deluge', icon: '🌊', what: 'a deluge that drowns the coasts', sign: 'The tides run wrong and the sea grows restless' },
  meteors: { n: 'The Falling Sky', icon: '☄️', what: 'a storm of falling stars', sign: 'A bright new star grows larger every night' },
  pandemic: { n: 'The Great Dying', icon: '☠️', what: 'a pandemic that breaks out in several lands at once', sign: 'Sickness stirs among the beasts and in the slums' },
  megadrought: { n: 'The Long Thirst', icon: '🏜️', what: 'a drought that lasts years', sign: 'The rains fail one season, then another' },
};
const CATA_WARN = 4, CATA_LESSEN = 120;
function cataPlace(k) {
  const cs = G.cities.filter(c => !civOf(c).horde);
  if (!cs.length) return null;
  for (let tries = 0; tries < 40; tries++) {
    const c = weightedPick(cs, c => Math.sqrt(c.pop) + 5);
    if (k === 'supervolcano') { let best = null, bd = 1e9; tilesIn(c.x, c.y, 16, i => { if (M.biome[i] === B.MOUNTAIN) { const d = Math.hypot(i % M.W - c.x, ((i / M.W) | 0) - c.y); if (d < bd) { bd = d; best = i; } } }); if (best == null) continue; return { x: best % M.W, y: (best / M.W) | 0 }; }
    if (k === 'deluge' && !c.coastal) continue;
    return { x: c.x, y: c.y };
  }
  return null;
}
function storytellerYear() {
  if (G.opts.disasters === false || G.opts.catastrophes === false) return;
  if (G.nextCata == null) G.nextCata = 140 + rint(0, 60);
  const q = G.cata;
  if (q && G.year >= q.due) { unleashCata(q); G.cata = null; G.nextCata = G.year + rint(90, 160); if (typeof updatePrayerTray === 'function') updatePrayerTray(); return; }
  if (!q && G.year >= G.nextCata - CATA_WARN) {
    const opts = [['quakes', 3], ['supervolcano', 2], ['deluge', 2.5], ['meteors', G.year > 250 ? 2 : 0.8], ['pandemic', G.plagues.some(p => p.active) ? 0 : 3], ['megadrought', 2.5]].filter(o => o[1] > 0 && (G.lastCataK !== o[0]));
    for (let k = 0; k < 6; k++) {
      const kind = weightedPick(opts, o => o[1])[0], at = cataPlace(kind); if (!at) continue;
      const near = nearestCity(at.x, at.y, () => true, 40);
      G.cata = { id: (G._cataId = (G._cataId || 0) + 1), k: kind, x: at.x, y: at.y, due: G.year + CATA_WARN, near: near ? near.name : '', nearId: near ? near.id : null, lessened: false };
      const C = CATA[kind];
      log('disaster', `${C.icon} Signs of ${C.n.replace(/^The /, 'the ')}: ${C.sign}${near ? ` near ${near.name}` : ''}. In ${CATA_WARN} years it will bring ${C.what}.`, { x: at.x, y: at.y, major: true, why: 'the storyteller: a great catastrophe comes every 90–160 years' });
      if (typeof godCard === 'function' && G.gods && !G.gods.sandbox) godCard(C.icon, `${C.n} is coming`, `${C.sign}${near ? ` near <b>${esc(near.name)}</b>` : ''}. In <b>${CATA_WARN} years</b> it will bring ${C.what}.<br><br>You can <b>lessen</b> it from the tray at the top left (✨${CATA_LESSEN}): it will strike at half strength. Fortify the cities in its path, or move your people's armies away.`, 'rival');
      if (typeof updatePrayerTray === 'function') updatePrayerTray();
      return;
    }
    G.nextCata = G.year + 20;
  }
}
function lessenCata() {
  const q = G.cata, gs = G.gods; if (!q || q.lessened) return false;
  if (!gs.sandbox && gs.belief < CATA_LESSEN) { toast(`✨ Not enough belief: lessening it costs ${CATA_LESSEN}, you have ${Math.floor(gs.belief)}.`); return false; }
  if (!gs.sandbox) gs.belief -= CATA_LESSEN;
  q.lessened = true;
  log('god', `✨ You stand against ${CATA[q.k].n}: when it comes, it will strike at half strength.`, { x: q.x, y: q.y, major: true });
  updatePrayerTray(); return true;
}
// a catastrophe's direct toll: every city within r tiles loses up to frac of its people (less with distance)
function cataToll(x, y, r, frac, why, filter) {
  let dead = 0;
  for (const c of citiesNear(x, y, r)) { if (filter && !filter(c)) continue; const d = Math.hypot(c.x - x, c.y - y); if (d > r) continue; dead += hurtCity(c, frac * (1 - 0.7 * d / r), why); c.stab = Math.max(0, c.stab - 15 * (1 - d / r)); }
  return dead;
}
function unleashCata(q) {
  const C = CATA[q.k], half = q.lessened, n = (a) => Math.max(1, Math.round(a * (half ? 0.5 : 1)));
  const pop0 = G.cities.reduce((t, c) => t + c.pop, 0), cities0 = G.cities.length;
  const at = (x, y) => [clamp(Math.round(x), 2, M.W - 3), clamp(Math.round(y), 2, M.H - 3)];
  const tk = half ? 0.5 : 1;
  if (q.k === 'quakes') { const a = rnd() * 6.283; for (let i = 0; i < n(5); i++) { const [x, y] = at(q.x + Math.cos(a) * (i - 2) * 6, q.y + Math.sin(a) * (i - 2) * 6); Powers.quake(x, y, true); cataToll(x, y, 8, 0.22 * tk, 'The Great Sundering'); } }
  else if (q.k === 'supervolcano') { Powers.volcano(q.x, q.y, true); cataToll(q.x, q.y, 16, 0.45 * tk, 'Buried by the supervolcano'); for (let i = 0; i < n(2); i++) { const [x, y] = at(q.x + rrange(-5, 5), q.y + rrange(-5, 5)); Powers.volcano(x, y, true); }
    if (!half) { const until = G.year + 10; G.nwinter = { start: G.year, until: Math.max(until, G.nwinter && G.nwinter.until >= G.year ? G.nwinter.until : 0), cause: 'volcanic' }; } }
  else if (q.k === 'deluge') { const cs = G.cities.filter(c => c.coastal && Math.hypot(c.x - q.x, c.y - q.y) < 26).sort((a, b) => Math.hypot(a.x - q.x, a.y - q.y) - Math.hypot(b.x - q.x, b.y - q.y)).slice(0, n(7)); for (const c of cs) Powers.flood(c.x, c.y, true); cataToll(q.x, q.y, 28, 0.4 * tk, 'Drowned in the Great Deluge', c => c.coastal); }
  else if (q.k === 'meteors') { for (let i = 0; i < n(5); i++) { const [x, y] = at(q.x + rrange(-16, 16), q.y + rrange(-16, 16)); Powers.meteor(x, y, true); cataToll(x, y, 7, 0.3 * tk, 'The Falling Sky'); } }
  else if (q.k === 'pandemic') { const cs = G.cities.filter(c => !c.plague && !(c.immune > G.year)).sort((a, b) => b.pop - a.pop); const picked = []; for (const c of cs) { if (picked.length >= n(4)) break; if (picked.every(o => Math.hypot(o.x - c.x, o.y - c.y) > 25)) picked.push(c); }
    if (picked.length) { const P = startPlague(picked[0]); P.sev = half ? 1.3 : 2.1; P.name = 'the Great Dying'; for (const c of picked.slice(1)) infect(c, P); } }
  else if (q.k === 'megadrought') { for (let i = 0; i < n(4); i++) { const [x, y] = at(q.x + rrange(-14, 14), q.y + rrange(-14, 14)); Powers.drought(x, y, true); } G.droughtCata = { x: q.x, y: q.y, until: G.year + (half ? 2 : 5) }; }
  G.lastCataK = q.k;
  const dead = Math.max(0, pop0 - G.cities.reduce((t, c) => t + c.pop, 0)), lost = Math.max(0, cities0 - G.cities.length);
  (G.catas = G.catas || []).push({ k: q.k, y: G.year, near: q.near, half, dead: Math.round(dead), lost });
  log('disaster', `${C.icon} ${C.n} strikes${q.near ? ` near ${q.near}` : ''}${half ? ', at half strength' : ''}: ${C.what}.${dead > 50 ? ` ${fmt(dead)} die at once${lost ? ` and ${lost} ${lost === 1 ? 'city is' : 'cities are'} wiped away` : ''}.` : ''}`, { x: q.x, y: q.y, major: true });
  if (q.k === 'supervolcano' && !half) log('disaster', `🌫️ Volcanic winter: ash from the eruption darkens the sky; harvests fail across the world until about year ${G.nwinter.until}.`, { major: true });
}
// the long thirst: more droughts each year while it lasts
function droughtCataYear() { const d = G.droughtCata; if (!d || d.until < G.year) return; cataToll(d.x, d.y, 20, 0.06, 'The Long Thirst'); for (let i = 0; i < 2; i++) Powers.drought(clamp(Math.round(d.x + rrange(-14, 14)), 2, M.W - 3), clamp(Math.round(d.y + rrange(-14, 14)), 2, M.H - 3), true); }

// ---------------- divine ledger: consequences of the player's interventions ----------------
// Every intervention is recorded with the cities and nations it touched. Later chronicle
// events involving those cities/nations (famines, refugees, revolts, wars...) are attributed
// to it for 30 years, so the player can see what their actions set in motion.
const POWER_R = { meteor: 10, quake: 11, volcano: 9, plague: 12, drought: 13, fire: 6, flood: 11, harvest: 11, heal: 11, seed: 4, horde: 18, smite: 2.5 };
const MAX_VASSALS = 3; // vassals one overlord can hold
const POWER_NAME = { outpost: 'Outpost', vein: 'Strike a Vein', callArms: 'Call to Arms', shrine: 'Shrine', submit: 'Demand Submission', march: 'March', fortify: 'Fortify', barracks: 'Barracks', sanctuary: 'Sanctuary', longlife: 'Long Life', meteor: 'Meteor', quake: 'Earthquake', volcano: 'Volcano', plague: 'Plague', drought: 'Drought', fire: 'Wildfire', flood: 'Great Flood', harvest: 'Bountiful Harvest', heal: 'Healing Light', prophet: 'Prophet', ward: 'Ward', seed: 'Seed a People', horde: 'Horde', smite: 'Smite', nuke: 'Nuke', rally: 'Rally Troops', strikeArmy: 'Smite Army', blessArms: 'Bless Arms', revolt: 'Incite Revolt', golden: 'Golden Age', enlighten: 'Enlighten', gold: 'Shower of Gold', favor: 'Divine Favour', assassinate: 'Strike Down Ruler', peace: 'Impose Peace', war: 'Incite War', ally: 'Forge Alliance', discord: 'Sow Discord', raise: 'Raise Land', lower: 'Sink Land', forest: 'Grow Forest', desert: 'Desertify', bloom: 'Verdant Bloom' };
function recordDeed(k, x, y, cities, civs) {
  cities = cities.filter(Boolean);
  const cs = new Set(civs.filter(v => v != null)); for (const c of cities) cs.add(c.civ);
  const d = { id: (G._deedId = (G._deedId || 0) + 1), k, n: POWER_NAME[k] || k, y: G.year, x, yy: y, cities: cities.map(c => c.id), civs: [...cs], pop0: cities.reduce((s, c) => s + c.pop, 0), fx: {}, ev: [] };
  if (x == null && cities.length) { d.x = cities[0].x; d.yy = cities[0].y; }
  if (x == null && !cities.length && civs.length) { const cap = cityMap.get(G.civs[civs[0]]?.capital); if (cap) { d.x = cap.x; d.yy = cap.y; } }
  d.place = d.x != null ? placeName(d.x, d.yy) : '';
  G.deeds.push(d); if (G.deeds.length > 80) G.deeds.shift();
  return d;
}
const DEED_CAT = { famine: 'famines', revolt: 'revolts', war: 'war events', peace: 'treaties', plague: 'plague outbreaks', ruler: 'successions', civ: 'great changes', religion: 'religious events', found: 'foundings' };
function trackDeeds(e) {
  if (!G.deeds || !G.deeds.length || e.cat === 'god') return;
  for (const d of G.deeds) {
    if (G.year - d.y > 30) continue;
    const hitCity = e.city != null && d.cities.includes(e.city);
    const hitCiv = e.civs && e.civs.some(c => d.civs.includes(c)) && (e.cat === 'war' || e.cat === 'revolt' || e.cat === 'peace' || e.cat === 'civ' || e.major);
    if (!hitCity && !hitCiv) continue;
    let key = DEED_CAT[e.cat] || 'other events';
    if (e.cat === 'econ' && /refugees/.test(e.text)) key = 'refugee waves';
    d.fx[key] = (d.fx[key] || 0) + 1;
    d.ev.push(e.id); if (d.ev.length > 8) d.ev.shift();
  }
}
// why a city can't be fortified now ('' if it can)
function fortifyBlock(c) {
  if (sandboxFree()) return defTier(c) >= DEF_TIER_MAX && (c.fortY || 0) > G.year ? `🏰 ${c.name} is already ${DEF_TIERS[DEF_TIER_MAX].n}, with its defenders at +30%: there is no higher rank.` : '';
  if ((c.fortCD || 0) > G.year) return `🏰 ${c.name} was fortified recently: it can be fortified again in year ${c.fortCD}.`;
  if (defTier(c) >= defTierCap(c)) { const nx = SIZE_N.findIndex((n, i) => i > c.sc && DEF_TIER_CAP[i] > defTierCap(c)); return `🏰 ${c.name} is already ${DEF_TIERS[defTier(c)].n}, as strong as a ${SIZE_N[c.sc]} can be.${nx > 0 ? ` It can rise higher once it grows into a ${SIZE_N[nx]} (${fmt(SIZE_T[nx])} people).` : ''}`; }
  return '';
}
(function wrapPowers() {
  for (const k of Object.keys(Powers)) {
    const orig = Powers[k];
    Powers[k] = function (a, b, natural) {
      if (natural === true || G._inPower) return orig.apply(this, arguments);
      const actor = G._actor || 0;
      // Smite aimed at an army is priced (and unlocked) as Smite Army; on a city it is the costly full Smite
      let kk = k;
      if (k === 'smite' && typeof a === 'number' && G.units.some(u => !u.dead && u.type === 'army' && Math.hypot(u.x - a, u.y - b) < 1.6)) kk = 'strikeArmy';
      if (!canPay(actor, kk)) return 'nobelief';
      let x = null, y = null, cities = [], civs = [];
      if (typeof a === 'number') { x = a; y = b; cities = citiesNear(x, y, POWER_R[k] || 8); }
      else if (a && a.tiles) { cities = [a]; }
      else if (a && a.mods) { civs = [a.id]; if (b && b.mods) civs.push(b.id); }
      else if (a && a.soldiers) { x = a.x; y = a.y; civs = [a.civ]; }
      const relBefore = G.religions.length;
      G._inPower = true; let r;
      try { r = orig.apply(this, arguments); } finally { G._inPower = false; }
      if (r === false) return r;
      pay(actor, kk);
      afterDivineAct(actor, k, a, b, cities, civs, relBefore);
      if (actor !== 0) return r; // the rival's acts are not yours to answer for
      // repeated rallies from the same city within a year are one deed, not dozens
      const last = G.deeds[G.deeds.length - 1];
      if (k === 'rally' && last && last.k === 'rally' && last.y >= G.year - 1 && cities[0] && last.cities[0] === cities[0].id) { last.n = `Rally Troops ×${(last.times = (last.times || 1) + 1)}`; return r; }
      recordDeed(k, x, y, cities, civs);
      return r;
    };
  }
})();
function brushDeed(kind, x, y, r) { recordDeed(kind, x, y, citiesNear(x, y, r + 3), []); }

// ---------------- the Chosen People ----------------
const PATRON_GOALS = [
  { k: 'cities10', t: 'rule 10 cities', ok: c => c.st.cities >= 10 },
  { k: 'top3', t: 'become one of the three greatest powers', ok: c => patronRank(c) <= 3 },
  { k: 'top1', t: 'become the greatest power in the world', ok: c => patronRank(c) === 1 },
  { k: 'quarter', t: 'hold a quarter of the world’s people', ok: c => c.st.pop >= worldPop() * 0.25 },
  { k: 'wonders', t: 'build 3 wonders', ok: c => G.wonders.filter(w => !w.lost && cityMap.get(w.city)?.civ === c.id).length >= 3 },
  { k: 'era', t: 'reach the Industrial Era', ok: c => c.era >= 6 },
  { k: 'half', t: 'hold half of the world’s people', ok: c => c.st.pop >= worldPop() * 0.5 },
];
function worldPop() { return alive().reduce((s, c) => s + c.st.pop, 0) || 1; }
function patronRank(civ) { const l = alive().filter(c => !c.horde).sort((a, b) => b.prestige - a.prestige); return l.indexOf(civ) + 1 || l.length; }
function setPatron(civ) {
  G.patron = civ ? civ.id : -1; G.patronSince = G.year; G.milestones = {};
  if (civ) { for (const g of PATRON_GOALS) if (g.ok(civ)) G.milestones[g.k] = -1; log('god', `The gods choose the ${civ.name} as their Chosen People.`, { civ: civ.id, major: true }); for (const c of citiesOf(civ.id)) calcStability(c); }
  if (civ && typeof rivalLosesPeople === 'function') rivalLosesPeople(civ);
}
function patronYear() {
  if (G.patron < 0) return;
  const civ = G.civs[G.patron];
  if (!civ || !civ.alive) { log('god', `Your Chosen People, the ${civ ? civ.name : 'lost ones'}, are no more. The gods mourn.`, { civ: G.patron, major: true }); G.patron = -1; return; }
  for (const g of PATRON_GOALS) if (G.milestones[g.k] == null && g.ok(civ)) { G.milestones[g.k] = G.year; log('god', `Prophecy fulfilled: your Chosen People, the ${civ.name}, ${g.t.replace(/^become/, 'have become').replace(/^rule/, 'now rule').replace(/^hold/, 'now hold').replace(/^build/, 'have built').replace(/^reach/, 'have reached')}!`, { civ: civ.id, major: true }); }
}
