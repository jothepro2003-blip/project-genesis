'use strict';
// ============================================================
//  SIDE PANELS, DIALOGS, SAVE/LOAD, STARTUP
// ============================================================
// who a nation serves, or who serves it
function vassalLine(civ) {
  let s = '';
  if (civ.vassalOf != null && G.civs[civ.vassalOf]) s += `<div class="rs vas">⛓️ Vassal of ${civTag(G.civs[civ.vassalOf])} since year ${civ.vassalY} — bound for ${typeof vassalYearsLeft === 'function' ? vassalYearsLeft(civ) : '?'} more years, or until its overlord grows weak</div>`;
  const vs = alive().filter(v => v.vassalOf === civ.id);
  if (vs.length) s += `<div class="rs vas">⛓️ Holds as vassals: ${vs.map(v => civTag(v, true)).join(' ')}</div>`;
  return s;
}
function renderPanel(force) {
  const now = performance.now();
  if (!force && now - UI.lastPanel < (UI.overPanel ? 1500 : 700)) return;
  UI.lastPanel = now;
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === UI.tab));
  const body = $('#pbody'); let html = '';
  if (UI.tab === 'world') html = panelWorld();
  else if (UI.tab === 'nations') html = panelNations();
  else if (UI.tab === 'wars') html = panelWars();
  else if (UI.tab === 'faith') html = panelFaith();
  else if (UI.tab === 'market') html = panelMarket();
  else if (UI.tab === 'god') html = panelGod();
  else if (UI.tab === 'inspect') html = R.sel ? (R.sel.type === 'city' ? panelCity(cityMap.get(R.sel.id)) : panelCiv(G.civs[R.sel.id])) : `<div class="empty">Click a city, nation or army on the map to inspect it.<br><br>Tip: the 🔍 Inspect tool is selected by default. Press <kbd>Esc</kbd> to return to it.</div>`;
  if (html === UI._lastHtml && !force) return;
  UI._lastHtml = html;
  const st = body.scrollTop; body.innerHTML = html; body.scrollTop = st; if (typeof panelPowerLocks === 'function') panelPowerLocks();
  body.querySelectorAll('canvas[data-chart]').forEach(drawChart);
}
function panelWorld() {
  const al = alive().filter(c => !c.horde);
  const pop = al.reduce((s, c) => s + c.st.pop, 0);
  const top = al.slice().sort((a, b) => b.prestige - a.prestige).slice(0, 8);
  const maxP = top.length ? top[0].prestige : 1;
  let s = `<div class="wtitle">The World of <b>${esc(G.worldName)}</b> <small>${esc(WORLD_TYPES[G.opts.type]?.name || '')} · ${esc(SCENARIOS[G.opts.scenario || 'dawn']?.n || '')} · seed ${G.opts.seed}</small></div>
  <div class="grid3">
    <div class="stat"><em>Population</em><b>${fmt(pop)}</b></div><div class="stat" title="Nations alive now, and the most the world can hold (set when the world is made)"><em>Nations</em><b>${al.length}${nationCap() < 99 ? `<small class="dim"> / ${nationCap()}</small>` : ''}</b></div><div class="stat"><em>Settlements</em><b>${G.cities.length}</b></div>
    <div class="stat"><em>Wars</em><b>${G.wars.length}</b></div><div class="stat"><em>Faiths</em><b>${G.religions.filter(r => r.cities).length}</b></div><div class="stat"><em>Fallen realms</em><b>${G.totals.fallen}</b></div>
  </div>
  <h3>History of the Peoples <small>share of world population over time</small></h3>
  <canvas data-chart="river" width="320" height="150"></canvas>
  <h3>Great Powers <small>by prestige</small></h3>`;
  for (const c of top) s += `<div class="row click" data-act="civ:${c.id}">${flagHtml(c, 24)}<div class="grow"><div class="rn">${c.id === G.patron ? '👑 ' : ''}${esc(c.name)}</div><div class="rs">${ERA_ICON[c.era]} ${fmt(c.st.pop)} people · ${c.st.cities} cities${c._atWar ? ' · <span class="warc">at war</span>' : ''}${c.golden > G.year ? ' · <span class="gold">golden age</span>' : ''}</div>${bar(c.prestige, maxP, c.colorStr)}</div></div>`;
  if (typeof nuclearWinter === 'function' && nuclearWinter()) s += `<div class="row">🌫️ <div class="grow"><div class="rn">${G.nwinter.cause === 'volcanic' ? 'Volcanic' : 'Nuclear'} winter</div><div class="rs">since ${G.nwinter.start} · harvests a third smaller everywhere until about year ${G.nwinter.until}</div></div></div>`;
  const active = G.plagues.filter(p => p.active);
  if (active.length) { s += `<h3>Pestilence</h3>`; for (const p of active) s += `<div class="row">☣️ <div class="grow"><div class="rn">${cap(p.name)}</div><div class="rs">since ${p.start} · ${fmt(p.deaths)} dead · ${G.cities.filter(c => c.plague > 0 && c.plagueId === p.id).length} cities infected</div></div></div>`; }
  const starving = G.cities.filter(c => c.starving > 2).sort((a, b) => b.pop - a.pop);
  if (starving.length) { s += `<h3>Famine <small>${starving.length} cities</small></h3>`; for (const c of starving.slice(0, 6)) s += `<div class="row click" data-act="city:${c.id}">🥀 <div class="grow"><div class="rn">${esc(c.name)} <small class="rs">${esc(civOf(c).adj)}</small></div><div class="rs">${esc(famineCause(c))}</div></div><div class="rv">${fmt(c.pop)}</div></div>`; }
  if (G.wonders.length) { s += `<h3>Wonders of the World</h3>`; for (const w of G.wonders.slice().reverse()) { const c = cityMap.get(w.city); s += `<div class="row ${c ? 'click' : ''}" ${c ? `data-act="city:${c.id}"` : ''}>🏛️ <div class="grow"><div class="rn">${esc(w.name)}</div><div class="rs">${w.year} · ${c ? 'held by the ' + esc(civOf(c).name) : '<i>lost to history</i>'}</div></div></div>`; } }
  return s;
}
function panelNations() {
  const key = UI.sort || 'pop';
  const al = alive().slice().sort((a, b) => key === 'pop' ? b.st.pop - a.st.pop : key === 'land' ? b.st.land - a.st.land : key === 'army' ? b.st.army - a.st.army : key === 'tech' ? b.techs - a.techs : key === 'gold' ? b.treasury - a.treasury : b.st.stab - a.st.stab);
  let s = `<div class="sorts">Sort: ${[['pop', '👥', 'population'], ['land', '🗺️', 'territory'], ['army', '⚔️', 'military'], ['tech', '📜', 'technology'], ['gold', '💰', 'treasury'], ['stab', '🙂', 'stability']].map(([k, i, n]) => `<button class="${k === key ? 'on' : ''}" data-act="sort:${k}" title="Sort by ${n}">${i}</button>`).join('')}</div>`;
  for (const c of al) {
    const v = key === 'pop' ? fmt(c.st.pop) : key === 'land' ? c.st.land + ' tiles' : key === 'army' ? fmt(c.st.army) : key === 'tech' ? `${c.techs}/${TECHS.length}` : key === 'gold' ? fmt(c.treasury) : Math.round(c.st.stab);
    s += `<div class="row click" data-act="civ:${c.id}">${flagHtml(c, 24)}<div class="grow"><div class="rn">${c.id === G.patron ? '👑 ' : ''}${esc(c.name)}</div><div class="rs">${c.horde ? '🐎 roaming horde' : `${ERA_ICON[c.era]} ${GOVS[c.gov].n} · ${c.st.cities} cities`}${c._atWar ? ' · <span class="warc">⚔ war</span>' : ''}${c.tribute && c.tribute.until > G.year ? ' · pays tribute' : ''}</div></div><div class="rv">${v}</div></div>`;
  }
  const dead = G.civs.filter(c => !c.alive).reverse().slice(0, 40);
  if (dead.length) { s += `<h3>Fallen Realms</h3>`; for (const c of dead) s += `<div class="row click dead" data-act="civ:${c.id}">${flagHtml(c, 20)}<div class="grow"><div class="rn">${esc(c.name)}</div><div class="rs">${c.born}–${c.died} · ${esc(c.deathCause)}</div></div></div>`; }
  return s;
}
function scoreBar(sc, A, D) {
  const w = Math.abs(sc) / 2; const col = sc >= 0 ? A.colorStr : D.colorStr;
  return `<div class="score" title="War score ${sc > 0 ? '+' : ''}${sc}: captured cities, war aims held, battles and casualties. ±20 decides who wins at the peace table; ±40 forces cessions; ±65 can mean annexation."><span class="sa">${esc(A.adj)}</span><span class="sb"><i style="${sc >= 0 ? `left:50%` : `left:${50 - w}%`};width:${w}%;background:${col}"></i></span><span class="sd">${esc(D.adj)}</span></div>`;
}
function warStatus(sc, A, D) {
  const a = Math.abs(sc), who = sc > 0 ? A : D;
  if (a < 10) return 'Evenly matched';
  if (a < 22) return `${esc(who.adj)} edge`;
  if (a < 40) return `${esc(who.adj)} winning — tribute likely`;
  if (a < 65) return `${esc(who.adj)} dominant — cession of cities likely`;
  return `${esc(who.adj)} crushing victory in sight`;
}
function civWarLine(id, w) {
  const c = G.civs[id];
  const mp = c.mpMax ? clamp((c.manpower || 0) / c.mpMax, 0, 1) : 0;
  const armies = G.units.filter(u => !u.dead && u.type === 'army' && u.civ === id);
  const sol = armies.reduce((s, u) => s + u.soldiers, 0);
  return `<div class="wl">${civTag(c, true)}${c.patronArms > G.year ? ' <span title="Blessed arms">🛡️</span>' : ''}${c.id === G.patron ? ' 👑' : ''}
    <div class="rs">⚔️ ${fmt(sol)} in ${armies.length} arm${armies.length === 1 ? 'y' : 'ies'} · ☠️ ${fmt(w.cas[id] || 0)} lost · 🏰 ${w.caps[id] || 0} taken</div>
    <div class="mini" title="Manpower: recruits available to raise new armies (${fmt(c.manpower || 0)} of ${fmt(c.mpMax || 0)})"><em>Manpower</em>${bar(mp, 1, '#7fb6e0')}</div>
    <div class="mini" title="War weariness: rises each year at war; high weariness pushes the nation toward peace and unrest"><em>Weariness</em>${bar(c.weary || 0, 100, '#e0905a')}</div></div>`;
}
function panelWars() {
  let s = `<h3>Wars Raging <small>${G.wars.length}</small></h3>`;
  if (!G.wars.length) s += `<div class="empty small">The world is at peace… for now. (Try ⚔️ Incite War in the Fate tools.)</div>`;
  for (const w of G.wars.slice().sort((a, b) => b.start - a.start)) {
    const A = G.civs[w.att[0]], D = G.civs[w.def[0]]; if (!A || !D) continue;
    const cas = Object.values(w.cas).reduce((a, b) => a + b, 0);
    const sc = w.score || 0;
    const tg = (w.targets || []).map(t => cityMap.get(t)).filter(Boolean);
    s += `<div class="card war"><div class="cn">⚔️ ${esc(w.name)} <button class="mini-btn" data-act="war:${w.id}" title="Locate the front">📍</button></div>
      <div class="rs">Since ${w.start} (${G.year - w.start} yrs) · ${esc(w.cause)}</div>
      <div class="rs">🎯 <b>War aim:</b> ${esc(w.aim || '—')}${tg.length ? ` · ${tg.map(c => `${cityTag(c)}${w.att.includes(c.civ) ? ' ✔' : ''}`).join(', ')}` : ''}</div>
      ${scoreBar(sc, A, D)}<div class="rs ctr">${warStatus(sc, A, D)} · ☠️ ${fmt(cas)} fallen</div>
      <div class="sides"><div>${w.att.map(id => civWarLine(id, w)).join('')}</div><div class="vs">VS</div><div>${w.def.map(id => civWarLine(id, w)).join('')}</div></div>
      <div class="acts">${[A, D].filter(c => c.alive && !c.horde).map(c => `<button data-act="pow:blessArms:${c.id}" title="Bless the arms of the ${esc(c.name)}">🛡️ Bless ${esc(c.adj)}</button><button data-act="pow:callArms:${c.id}" title="Fill every garrison of the ${esc(c.name)} and +25% defence for 10 years">📣 Call ${esc(c.adj)} to arms</button>`).join('')}<button data-act="pow:peace:${A.id}" title="Force the aggressor to make peace">🕊️ Impose peace</button></div></div>`;
  }
  const past = (G.pastWars || []).slice().reverse().slice(0, 30);
  if (past.length) {
    s += `<h3>Wars of Ages Past</h3>`;
    for (const w of past) s += `<div class="row"><div class="grow"><div class="rn">${esc(w.name)}</div><div class="rs">${w.start}–${w.end} · ${w.winner === 'none' ? 'stalemate' : 'won by the ' + esc(w.winner)}${w.score != null ? ` (score ${w.score > 0 ? '+' : ''}${w.score})` : ''} · ${fmt(w.dead)} dead</div>${w.aim ? `<div class="rs">Aim: ${esc(w.aim)}</div>` : ''}${w.terms ? `<div class="rs gold">Terms: ${esc(w.terms)}</div>` : ''}</div></div>`;
  }
  return s;
}
function panelFaith() {
  const rs = G.religions.filter(r => r.cities > 0).sort((a, b) => b.followers - a.followers);
  const tot = rs.reduce((s, r) => s + r.followers, 0) + G.cities.filter(c => c.faith < 0).reduce((s, c) => s + c.pop, 0);
  let s = `<h3>Faiths of the World</h3>`;
  if (!rs.length) s += `<div class="empty small">The peoples still worship the spirits of their ancestors. Organised religions will emerge as civilisations grow — or you may send a prophet 🕯️.</div>`;
  else { s += `<div class="stack">${rs.map(r => `<span style="width:${r.followers / tot * 100}%;background:${rgbStr(r.color)}" title="${esc(r.name)}"></span>`).join('')}<span style="flex:1;background:#666" title="Folk beliefs"></span></div>`; }
  for (const r of rs) {
    const hc = cityMap.get(r.holy);
    s += `<div class="card"><div class="cn"><span class="dot" style="background:${rgbStr(r.color)}"></span>${esc(r.name)}${godOfRel(r.id) === 0 ? ' <span class="hl-tag gold">✨ worships you</span>' : godOfRel(r.id) === 1 && G.gods && G.gods.rival ? ` <span class="hl-tag rv">👁️ worships ${esc(G.gods.rival.name)}</span>` : ''}</div><div class="rs">Founded ${r.year} by ${esc(r.prophet)} in ${hc ? cityTag(hc) : esc(r.holyName)}${r.parent >= 0 ? ` · schism of ${esc(G.religions[r.parent].name)}` : ''}</div>
    <div class="rs">👥 ${fmt(r.followers)} faithful · ${r.cities} cities · ${r.civs ? r.civs.size : 0} nations</div><div class="chips">${r.tenets.map(t => `<span class="chip">${TENETS[t].n}</span>`).join('')}</div>
    <div class="rs">State faith of: ${alive().filter(c => c.religion === r.id).map(c => civTag(c, true)).join(' ') || '<i>none</i>'}</div></div>`;
  }
  const dead = G.religions.filter(r => !r.cities);
  if (dead.length) s += `<h3>Forgotten Faiths</h3><div class="rs">${dead.map(r => esc(r.name)).join(' · ')}</div>`;
  return s;
}
// ---------------- the god's own tab: Chosen People + ledger of deeds ----------------
function panelGod() {
  let s = godsPanelHtml();
  const pat = G.patron >= 0 ? G.civs[G.patron] : null;
  if (pat && pat.alive) {
    const rank = patronRank(pat), n = alive().filter(c => !c.horde).length, share = pat.st.pop / worldPop();
    const capC = cityMap.get(pat.capital);
    s += `<h3>Your Chosen People</h3><div class="phead" style="--c:${pat.colorStr}">${flagHtml(pat, 44)}<div><h2>${esc(pat.name)}</h2><div class="rs">Chosen in year ${G.patronSince} · ${GOVS[pat.gov].n} · ${ERA_ICON[pat.era]} ${ERAS[pat.era]}</div></div></div>
    <div class="grid3"><div class="stat"><em>Rank</em><b>#${rank} <small>of ${n}</small></b></div><div class="stat"><em>World pop.</em><b>${(share * 100).toFixed(1)}%</b></div><div class="stat"><em>Cities</em><b>${pat.st.cities}</b></div>
    <div class="stat"><em>Military</em><b>${fmt(pat.st.army)}</b></div><div class="stat"><em>Manpower</em><b>${fmt(pat.manpower || 0)}</b></div><div class="stat"><em>Stability</em><b style="color:${stabCol(pat.st.stab)}">${Math.round(pat.st.stab)}</b></div></div>
    <canvas data-chart="civ" data-civ="${pat.id}" width="320" height="70"></canvas>
    <div class="rs">Passive blessing: <b>+5 stability</b> in every city (“Chosen of the gods”).${pat.patronArms > G.year ? ` <span class="gold">🛡️ Blessed arms until ${pat.patronArms}.</span>` : ''}${pat.golden > G.year ? ` <span class="gold">✨ Golden age until ${pat.golden}.</span>` : ''}</div>
    <h3>Prophecies <small>goals for your people</small></h3>`;
    for (const g of PATRON_GOALS) { const m = G.milestones[g.k]; s += `<div class="goal ${m != null ? 'done' : ''}">${m != null ? '✔' : '◻'} ${cap(g.t)}${m > 0 ? ` <small>— fulfilled in ${m}</small>` : m === -1 ? ' <small>— already true when chosen</small>' : ''}</div>`; }
    s += `<h3>Bless Your People</h3><div class="acts">${[['blessArms', '🛡️ Bless Arms'], ['callArms', '📣 Call to Arms'], ['golden', '✨ Golden Age'], ['enlighten', '📜 Enlighten'], ['gold', '💰 Gold'], ['favor', '🌟 Favour'], ['peace', '🕊️ Peace']].map(([k, n]) => `<button data-act="pow:${k}:${pat.id}">${n}</button>`).join('')}${capC ? `<button data-act="pow:harvest:${capC.id}" title="Harvest around the capital">🌾 Harvest</button><button data-act="pow:heal:${capC.id}" title="Heal around the capital">💖 Heal</button>` : ''}<button data-act="civ:${pat.id}">🔍 Inspect</button></div>
    <div class="rs" style="margin-top:6px">To strike their enemies, use ⚔️ Incite War, ⚡ Smite on an enemy army, or 😈 Sow Discord. <button class="mini-btn" data-act="patron:-1">Release them</button></div>`;
  } else {
    s += `<h3>Choose Your People</h3><p class="rs">Pick a nation to champion. Your Chosen People gain +5 stability in every city, are marked with a golden ring on the map, and this tab tracks their rise against a set of prophecies. Then bless their arms, their harvests and their minds, and watch whether they rise to dominate the world.</p>`;
    if (pat && !pat.alive) s += `<div class="card fallen">Your former Chosen People, the ${esc(pat.name)}, fell in ${pat.died}: ${esc(pat.deathCause)}.</div>`;
    const al = alive().filter(c => !c.horde).sort((a, b) => b.prestige - a.prestige).slice(0, 12);
    for (const c of al) s += `<div class="row">${flagHtml(c, 22)}<div class="grow"><div class="rn click" data-act="civ:${c.id}">${esc(c.name)}</div><div class="rs">${fmt(c.st.pop)} people · ${c.st.cities} cities · ${ERA_ICON[c.era]}</div></div><button class="mini-btn" data-act="patron:${c.id}">👑 Choose</button></div>`;
  }
  // ledger
  s += `<h3>Ledger of Divine Deeds <small>what your acts set in motion</small></h3>`;
  if (!G.deeds.length) s += `<div class="empty small">You have not yet intervened. Every power you use is recorded here, together with the famines, revolts, wars and migrations that follow it in the affected lands.</div>`;
  for (const d of G.deeds.slice().reverse().slice(0, 30)) {
    const live = d.cities.map(id => cityMap.get(id)).filter(Boolean);
    const now = live.reduce((t, c) => t + c.pop, 0), lost = d.cities.length - live.length;
    const ch = d.pop0 > 0 ? (now - d.pop0) / d.pop0 : 0;
    const fx = Object.entries(d.fx).sort((a, b) => b[1] - a[1]);
    const evs = d.ev.slice(-2).map(id => findEvent(id)).filter(Boolean);
    const who = d.civs.map(id => G.civs[id]).filter(Boolean).slice(0, 3);
    s += `<div class="deed${d.x != null ? ' click' : ''}" ${d.x != null ? `data-act="deed:${d.id}" title="Click to locate"` : ''}><div class="dh"><span class="di">${TOOL_ICON[d.k] || '✨'}</span><b>${esc(d.n)}</b><span class="rs">Year ${d.y}${d.place ? ' · ' + esc(d.place) : ''} · ${G.year - d.y} yrs ago</span></div>
      ${who.length ? `<div class="rs">Upon: ${who.map(c => civTag(c, true)).join(' ')}</div>` : ''}
      ${d.cities.length ? `<div class="rs">${d.cities.length} settlement${d.cities.length > 1 ? 's' : ''} affected: ${fmt(d.pop0)} people then → ${fmt(now)} now <b class="${ch < -0.05 ? 'warc' : ch > 0.05 ? 'pos' : ''}">(${ch >= 0 ? '+' : ''}${Math.round(ch * 100)}%)</b>${lost ? ` · <span class="warc">${lost} destroyed or lost</span>` : ''}</div>` : ''}
      ${fx.length ? `<div class="chips">${fx.map(([k, v]) => `<span class="chip">${v} ${esc(k)}</span>`).join('')}</div>` : `<div class="rs dim">No consequences recorded yet.</div>`}
      ${evs.map(e => `<div class="dev" data-act="log:${e.id}">↳ ${e.y}: ${esc(e.text)}</div>`).join('')}</div>`;
  }
  return s;
}
function activeEffectsCiv(civ) {
  const fx = [];
  if (civ.id === G.patron) fx.push('👑 <b>Your Chosen People</b> — +5 stability in all cities');
  if (civ.patronArms > G.year) fx.push(`🛡️ <b>Blessed arms</b> until ${civ.patronArms}: +50% strength, less attrition`);
  if (civ.golden > G.year) fx.push(`✨ <b>Golden age</b> until ${civ.golden}`);
  if (civ.godBless > G.year) fx.push(`🌟 <b>Divine favour</b> until ${civ.godBless}`);
  if (civ.tribute && civ.tribute.until > G.year && G.civs[civ.tribute.to]) fx.push(`💸 <b>Pays tribute</b> to ${civTag(G.civs[civ.tribute.to])} until ${civ.tribute.until} (−5 stability)`);
  const recv = alive().filter(o => o.tribute && o.tribute.to === civ.id && o.tribute.until > G.year); if (recv.length) fx.push(`💰 <b>Receives tribute</b> from ${recv.map(o => civTag(o, true)).join(' ')}`);
  if (civ.decayUntil > G.year) fx.push(`🏚️ <b>Imperial decay</b> until ${civ.decayUntil}: corruption and overstretch sap stability`);
  if (civ.famine > 0.2) fx.push(`🥀 <b>Famine</b> in ${Math.round(civ.famine * 100)}% of its cities — armies suffer attrition`);
  if (!civ.horde) { const md = milDesc(civ); fx.push(`${md.a.icon} <b>Armies: ${md.a.pl}</b>${md.extra.length ? ' — ' + md.extra.join(', ') : ''}`); }
  if (G.hegemon === civ.id) fx.push(`🌍 <b>World hegemon</b>: holds ${Math.round(worldShare(civ) * 100)}% of the world’s people — other nations fear it and draw together`);
  const cw = G.wars.find(w => w.coalition && (w.att.includes(civ.id) || w.def.includes(civ.id))); if (cw) fx.push(`⚔️ <b>${cw.def.includes(civ.id) ? 'Target of' : 'Member of'} the Grand Coalition</b>`);
  { const cols = citiesOf(civ.id).filter(c => isColony(c, civ)).length; if (cols && civ.era >= 3) fx.push(`⛵ <b>${cols} overseas ${cols > 1 ? 'colonies' : 'colony'}</b> (−8 stability each; may seek independence)`); }
  if ((civ.weary || 0) > 40) fx.push(`😩 <b>War-weary</b> (${Math.round(civ.weary)}/100) — pushes toward peace`);
  return fx;
}
function panelCiv(civ) {
  if (!civ) return '';
  const cs = citiesOf(civ.id).slice().sort((a, b) => b.pop - a.pop);
  const r = civ.ruler;
  let s = `<div class="phead" style="--c:${civ.colorStr}">${flagHtml(civ, 48)}<div><h2>${civ.id === G.patron ? '👑 ' : ''}${esc(civ.name)}</h2><div class="rs">${civ.horde ? '🐎 A roaming horde' : `${GOVS[civ.gov].n} · ${ERA_ICON[civ.era]} ${ERAS[civ.era]}`} · ${civ.alive ? `since ${civ.born}` : `${civ.born}–${civ.died}`}</div>${civ.parent >= 0 ? `<div class="rs">Broke away from ${civTag(G.civs[civ.parent])}</div>` : ''}${vassalLine(civ)}</div></div>`;
  if (!civ.alive) s += `<div class="card fallen">Fell in ${civ.died}: ${esc(civ.deathCause)}. At its height it ruled ${civ.peakCities} cities and ${fmt(civ.peakPop)} people.</div>`;
  if (civ.alive && !civ.horde) s += devotionLine(civ);
  if (civ.alive) {
    const fx = activeEffectsCiv(civ);
    if (fx.length) s += `<div class="effects">${fx.map(x => `<div>${x}</div>`).join('')}</div>`;
  }
  if (civ.alive && r) {
    s += `<div class="card ruler"><div class="cn">👑 ${rulerTitle(civ)} ${esc(rulerName(civ))}</div><div class="rs">Age ${r.age} · reigning since ${r.start}${GOVS[civ.gov].elect ? '' : ` · House ${esc(r.dyn)}`}</div><div class="chips">${r.traits.map(t => `<span class="chip" title="${Object.entries(RT_FX[t]).map(([k, v]) => k + (v > 0 ? ' +' : ' ') + v).join(', ')}">${t}</span>`).join('')}</div>${civ.heir ? `<div class="rs">Heir: ${esc(civ.heir.name)} (age ${civ.heir.age})</div>` : GOVS[civ.gov].elect ? '<div class="rs">Leaders are elected</div>' : '<div class="rs warc">No heir — succession is uncertain</div>'}</div>`;
  }
  if (civ.alive) {
    s += `<div class="grid3">
    <div class="stat"><em>Population</em><b>${fmt(civ.st.pop)}</b></div><div class="stat"><em>Cities</em><b>${cs.length}</b></div><div class="stat"><em>Territory</em><b>${civ.st.land}</b></div>
    <div class="stat"><em>Military</em><b>${fmt(civ.st.army)}</b></div><div class="stat"><em>Treasury</em><b class="${civ.treasury < 0 ? 'warc' : ''}">${fmt(civ.treasury)}</b></div><div class="stat"><em>Stability</em><b style="color:${stabCol(civ.st.stab)}">${Math.round(civ.st.stab)}</b></div></div>
    <canvas data-chart="civ" data-civ="${civ.id}" width="320" height="70"></canvas>`;
    if (!civ.horde) s += `<div class="mini" title="Recruits available for new armies"><em>Manpower ${fmt(civ.manpower || 0)} / ${fmt(civ.mpMax || 0)}</em>${bar(civ.manpower || 0, civ.mpMax || 1, '#7fb6e0')}</div>`;
    s += civEconomyHtml(civ);
    if (typeof civWallsHtml === 'function') s += civWallsHtml(civ);
    const wars = G.wars.filter(w => w.att.includes(civ.id) || w.def.includes(civ.id));
    if (wars.length) {
      s += `<h3>At War <small>${wars.length}</small></h3>`;
      for (const w of wars) { const att = w.att.includes(civ.id); const sc = (w.score || 0) * (att ? 1 : -1); const foes = (att ? w.def : w.att).map(id => civTag(G.civs[id], true)).join(' '); s += `<div class="row click" data-act="war:${w.id}"><div class="grow"><div class="rn">${esc(w.name)}</div><div class="rs">vs ${foes} · ${att ? 'aim' : 'enemy aim'}: ${esc(w.aim || w.cause)}</div></div><div class="rv ${sc > 10 ? 'pos' : sc < -10 ? 'warc' : ''}" title="War score from this nation’s point of view">${sc > 0 ? '+' : ''}${sc}</div></div>`; }
    }
    const next = TECHS[civ.techs];
    s += `<h3>Knowledge <small>${civ.techs}/${TECHS.length} · ${fmt(civ.rp || 0)}/yr</small></h3>${next ? `<div class="rs">Researching <b>${next.n}</b> ${bar(civ.research, civ.techCost || 1, '#7fd4c1')}</div>` : '<div class="rs">All knowledge mastered.</div>'}
    <div class="chips">${TECHS.slice(Math.max(0, civ.techs - 6), civ.techs).map(t => `<span class="chip t">${t.n}</span>`).join('')}</div>`;
    s += `<h3>Character</h3><div class="traits">${[['Aggression', 'agg', '#e0605a'], ['Expansion', 'exp', '#b8d89a'], ['Commerce', 'com', '#e6d28a'], ['Piety', 'pie', '#d6a8ff'], ['Science', 'sci', '#7fd4c1']].map(([n, k, c]) => `<div><em>${n}</em>${bar(civ.traits[k], 1, c)}</div>`).join('')}</div>`;
    s += `<div class="rs">Faith: ${civ.religion >= 0 ? `<span class="dot" style="background:${rgbStr(G.religions[civ.religion].color)}"></span>${esc(G.religions[civ.religion].name)}` : 'Ancestral spirits'}</div>`;
    if (civ.religion >= 0) { // what faith is doing for (and to) this nation
      const met = alive().filter(o => o !== civ && !o.horde && (G.rels.get(relKey(civ.id, o.id)) || {}).met);
      const same = met.filter(o => o.religion === civ.religion), rival = met.filter(o => o.religion >= 0 && o.religion !== civ.religion);
      const mine = citiesOf(civ.id), minority = mine.filter(c => c.faith >= 0 && c.faith !== civ.religion).length;
      s += `<div class="faithfx">${same.length ? `<div>🤝 Shares its faith with ${same.slice(0, 4).map(o => civTag(o, true)).join(' ')}${same.length > 4 ? ` +${same.length - 4}` : ''} — friendlier relations</div>` : ''}${rival.length ? `<div>⚡ Rival faiths: ${rival.slice(0, 4).map(o => civTag(o, true)).join(' ')}${rival.length > 4 ? ` +${rival.length - 4}` : ''} — tension${civ.traits.pie > 0.6 ? ', and this pious people may wage holy war' : ''}</div>` : ''}${minority ? `<div>🏚️ ${minority} of ${mine.length} cities follow another faith — each loses ${civ.gov === 'theocracy' ? 19 : 12} stability</div>` : `<div>🕊️ All its cities share the state faith</div>`}</div>`;
    }
    if (civ.wproj) { const W = WONDERS.find(w => w.k === civ.wproj.k); s += `<div class="rs">Building the <b>${W.n}</b> ${bar(civ.wproj.prog, civ.wproj.cost, '#ffd86b')}</div>`; }
    const rels = alive().filter(o => o.id !== civ.id && !o.horde).map(o => [o, G.rels.get(relKey(civ.id, o.id))]).filter(([, r]) => r && r.met).sort((a, b) => (b[1].war ? 1000 : 0) - (a[1].war ? 1000 : 0) + b[1].v - a[1].v);
    if (rels.length) {
      s += `<h3>Relations</h3>`;
      for (const [o, rr] of rels.slice(0, 14)) {
        const st = rr.war ? '<span class="badge war">WAR</span>' : rr.ally ? `<span class="badge ally" title="${rr.pactGod && rr.pact > G.year ? `Sacred alliance, bound by the gods until year ${rr.pact}` : rr.pact > G.year ? `Sworn alliance until year ${rr.pact}` : 'Alliance'}">${rr.pactGod && rr.pact > G.year ? '✨ ' : ''}ALLY${rr.pact > G.year ? ' · ' + (rr.pact - G.year) + 'y' : ''}</span>` : rr.truce > G.year ? '<span class="badge truce">TRUCE</span>' : '';
        s += `<div class="rel">${civTag(o)} ${st}<span class="relbar"><span style="left:${rr.v < 0 ? 50 + rr.v / 2 : 50}%;width:${Math.abs(rr.v) / 2}%;background:${rr.v < 0 ? '#e0605a' : '#6fcf7f'}"></span></span><span class="rv">${Math.round(rr.v)}</span></div>`;
      }
    }
    s += `<h3>Divine Intervention</h3><div class="acts">${civ.horde ? '' : civ.id === G.patron ? `<button data-act="tab:god">👑 Chosen (open ✨)</button>` : `<button class="hl" data-act="patron:${civ.id}" title="Make this nation your Chosen People">👑 Make Chosen</button>`}${[['blessArms', '🛡️ Bless Arms'], ['callArms', '📣 Call to Arms'], ['golden', '✨ Golden Age'], ['enlighten', '📜 Enlighten'], ['gold', '💰 Gold'], ['favor', '🌟 Favour'], ['peace', '🕊️ Peace'], ['assassinate', '🗡️ Strike Ruler']].map(([k, n]) => `<button data-act="pow:${k}:${civ.id}">${n}</button>`).join('')}</div>`;
    s += `<h3>Cities <small>${cs.length}</small></h3>`;
    for (const c of cs.slice(0, 30)) s += `<div class="row click" data-act="city:${c.id}"><span class="dot" style="background:${stabCol(c.stab)}" title="stability ${Math.round(c.stab)}"></span><div class="grow"><div class="rn">${esc(c.name)}${c.id === civ.capital ? ' ★' : ''} ${c.plague ? '☠️' : ''}${c.starving > 2 ? '🥀' : ''}${G.tick - c.besieged < 3 ? '⚔️' : ''}</div><div class="rs">${SIZE_N[c.sc]}</div></div><div class="rv">${fmt(c.pop)}</div></div>`;
    if (cs.length > 30) s += `<div class="rs">…and ${cs.length - 30} more</div>`;
  }
  if (civ.rulers.length) {
    s += `<h3>Annals of Rulers</h3>`;
    for (const x of civ.rulers.slice().reverse().slice(0, 25)) s += `<div class="row"><div class="grow"><div class="rn">${x.title} ${esc(x.name)} <i>${esc(x.epithet || '')}</i></div><div class="rs">${x.start}–${x.end} · ${esc(x.cause)}</div></div></div>`;
  }
  const evs = []; for (let k = G.annals.length - 1; k >= 0 && evs.length < 10; k--) if (involves(G.annals[k], civ.id)) evs.push(G.annals[k]);
  if (evs.length) s += `<h3>Great Events <small>click to locate</small></h3>${evs.map(e => `<div class="dev" data-act="log:${e.id}">${CAT[e.cat].icon} ${e.y}: ${esc(e.text)}</div>`).join('')}`;
  return s;
}
function panelCity(c) {
  if (!c) return `<div class="empty">This city is no more.</div>`;
  const civ = civOf(c); const Y = c.Y;
  const cons = c.pop + c.garrison;
  let s = `<div class="phead" style="--c:${civ.colorStr}">${flagHtml(civ, 40)}<div><h2>${esc(c.name)} ${civ.capital === c.id ? '<span title="capital">★</span>' : ''}</h2><div class="rs">${SIZE_N[c.sc]} of the ${civTag(civ)}${c.sc < SIZE_N.length - 1 ? ` <small class="dim" title="Size ${c.sc + 1} of ${SIZE_N.length}">· ${SIZE_N[c.sc + 1]} at ${fmt(SIZE_T[c.sc + 1])} (${Math.round(clamp((c.pop - SIZE_T[c.sc]) / (SIZE_T[c.sc + 1] - SIZE_T[c.sc]), 0, 1) * 100)}%)</small>` : ''}</div><div class="rs">Founded ${c.founded}${c.origCiv !== c.civ ? ` · originally ${esc(G.civs[c.origCiv].adj)}` : ''}</div>${civ.vassalOf != null ? vassalLine(civ) : ''}</div></div>`;
  // active effects: everything currently pushing this city around, with its cause
  const fx = [];
  if (G.tick - c.besieged < 3) { const bs = G.units.find(u => !u.dead && u.type === 'army' && u.state === 'siege' && u.target === c.id); fx.push(`⚔️ <b>Under siege</b>${bs ? ` by ${fmt(bs.soldiers)} ${esc(G.civs[bs.civ].adj)} soldiers` : ''} — taxes cut, trade stopped`); }
  if (c.plague > 0) fx.push(`☠️ <b>${esc(cap(G.plagues[c.plagueId]?.name || 'Plague'))}</b> — deaths each month, spreads along trade`);
  if (c.starving > 2) fx.push(`🥀 <b>Famine</b>: ${esc(famineCause(c))}`);
  if (c.fertLoss > 0.05) fx.push(`🌵 <b>Blighted farmland</b>: ${Math.round(c.fertLoss * 100)}% of its fields’ fertility lost${G.year - (c.disasterY || -99) < 30 ? ' to disaster' : ''}; the soil recovers slowly`);
  if (c.stab < 20) fx.push(`🔥 <b>Unrest</b> — may revolt and secede`);
  if (G.year - (c.disasterY || -99) < 6) fx.push(`🌋 <b>Recovering from disaster</b> (year ${c.disasterY})`);
  fx.push(...activeEffectsCiv(civ).filter(x => !/Famine in/.test(x)));
  if (fx.length) s += `<div class="effects"><div class="eh2">Active effects</div>${fx.map(x => `<div>${x}</div>`).join('')}</div>`;
  s += `<div class="grid3"><div class="stat"><em>Population</em><b>${fmt(c.pop)}</b></div><div class="stat"><em>Garrison</em><b>${fmt(c.garrison)}</b></div><div class="stat"><em>Territory</em><b>${c.tiles.length}</b></div></div>`;
  s += `<h3>Stability <b style="color:${stabCol(c.stab)}">${Math.round(c.stab)}</b> <small>→ ${Math.round(c.stabT)}</small></h3>${bar(c.stab, 100, stabCol(c.stab))}<div class="why">${c.why.map(([n, v]) => `<span class="${v < 0 ? 'neg' : 'pos'}">${n} ${v > 0 ? '+' : ''}${v}</span>`).join('')}</div>`;
  s += `<h3>Food</h3><div class="kv"><span>Harvest</span><b>${fmt(Y.food)}/yr</b><span>Consumption</span><b>${fmt(cons)}/yr</b><span>Balance</span><b class="${c.foodBal < 0 ? 'warc' : 'pos'}">${c.foodBal > 0 ? '+' : ''}${fmt(c.foodBal)}</b><span>Granary</span><b>${fmt(c.food)}</b><span>Carrying capacity</span><b>${fmt(Y.K)}</b><span>Fields worked</span><b>${Y.worked}/${c.tiles.length}</b>${c.fertLoss > 0.05 ? `<span>Soil damage</span><b class="warc">−${Math.round(c.fertLoss * 100)}%</b>` : ''}</div>`;
  s += cityEconomyHtml(c);
  const bl = Object.entries(c.b).filter(([, v]) => v > 0);
  { const dt = defTier(c), T = DEF_TIERS[dt], cap = defTierCap(c), parts = [`walls ${c.b.walls || 0}`];
    if ((c.b.barracks || 0) >= 3) parts.push(`barracks ${roman(c.b.barracks)}`);
    if ((c.fortY || 0) > G.year) parts.push(`fortified until ${c.fortY}`);
    if (c.towers) parts.push(`${c.towers === 1 ? 'a ring' : 'two rings'} of towers`);
    if (c.nwall) parts.push('covered by the nation’s walls');
    if ((c.b.walls || 0) > 0 && (c.whp ?? 100) < 100) parts.push(`<span class="warc">walls ${Math.round(c.whp)}% intact</span>`);
    s += `<div class="defrow" title="Points: any walls 1, level-3 walls +1, level-4 walls +1, a level-III army base +1, an active Fortify +1, each ring of towers +1 (up to 2), the nation's own walls or a fort nearby +1. A city's size caps its rank. In a siege the town's walls must be battered down before the garrison can be reached; stronger ranks make that take longer."><span class="defb" style="--dc:${T.c}">🛡️ ${T.n}</span> <span class="rs">${parts.join(' · ')} · best for a ${SIZE_N[c.sc]}: ${DEF_TIERS[cap].n}${(c.fortCD || 0) > G.year ? ` · Fortify again in ${c.fortCD}` : ''}</span></div>`; }
  s += `<h3>Buildings</h3><div class="chips">${bl.length ? bl.map(([k, v]) => `<span class="chip">${BUILDINGS[k].icon} ${BUILDINGS[k].n}${BUILDINGS[k].max > 1 ? ' ' + roman(v) : ''}</span>`).join('') : '<i class="rs">None yet</i>'}</div>`;
  const wd = G.wonders.filter(w => w.city === c.id && !w.lost); if (wd.length) s += `<div class="chips">${wd.map(w => `<span class="chip gold">🏛️ ${esc(w.name)}</span>`).join('')}</div>`;
  s += `<div class="rs">Faith: ${c.faith >= 0 ? `<span class="dot" style="background:${rgbStr(G.religions[c.faith].color)}"></span>${esc(G.religions[c.faith].name)}` : 'Ancestral spirits'}${c.faith !== civ.religion && civ.religion >= 0 ? ' <span class="warc">(minority)</span>' : ''}</div>`;
  if (c.migIn || c.migOut) s += `<div class="rs">Migration: +${fmt(c.migIn)} arrived · −${fmt(c.migOut)} departed</div>`;
  s += `<h3>Divine Intervention</h3><div class="acts">${[['shrine', '⛩️ Shrine'], ['harvest', '🌾 Harvest'], ['heal', '💖 Heal'], ['prophet', '🕯️ Prophet'], ['revolt', '✊ Revolt'], ['plague', '☣️ Plague'], ['smite', '⚡ Smite'], ['drought', '☀️ Drought'], ['quake', '💥 Quake'], ['flood', '🌊 Flood']].map(([k, n]) => `<button data-act="pow:${k}:${c.id}">${n}</button>`).join('')}</div>`;
  if (c.hist.length) s += `<h3>City Chronicle</h3>${c.hist.slice(-12).reverse().map(x => `<div class="rs">• ${esc(x)}</div>`).join('')}`;
  return s;
}

// ---------------- charts ----------------
function drawChart(cv) {
  const ctx = cv.getContext('2d'); const W = +cv.getAttribute('width'), H = +cv.getAttribute('height');
  const dpr = 2; const pw = cv.parentElement ? cv.parentElement.clientWidth - 2 : W; const ww = Math.max(200, Math.min(pw, 760));
  cv.width = ww * dpr; cv.height = H * dpr; cv.style.width = ww + 'px'; cv.style.height = H + 'px';
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, ww, H);
  if (cv.dataset.chart === 'river') {
    const st = G.stats; if (st.length < 2) { ctx.fillStyle = '#888'; ctx.font = '12px system-ui'; ctx.fillText('Gathering history…', 10, 20); return; }
    const ids = [...new Set(st.flatMap(s => Object.keys(s.pop).map(Number)))].sort((a, b) => a - b);
    const n = st.length; const X = i => i / (n - 1) * ww;
    let base = new Float32Array(n);
    for (const id of ids) {
      const civ = G.civs[id];
      ctx.beginPath();
      for (let i = 0; i < n; i++) ctx.lineTo(X(i), H - base[i] * H);
      const top = new Float32Array(n);
      for (let i = n - 1; i >= 0; i--) { const t = st[i].total || 1; top[i] = base[i] + (st[i].pop[id] || 0) / t; ctx.lineTo(X(i), H - top[i] * H); }
      ctx.closePath(); ctx.fillStyle = rgbStr(civ.color, civ.alive ? 0.95 : 0.55); ctx.fill();
      if (id === G.patron) { ctx.strokeStyle = '#ffe278'; ctx.lineWidth = 1.2; ctx.stroke(); }
      base = top;
    }
    ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.font = '10px system-ui'; ctx.fillText(`Year ${st[0].y}`, 3, H - 3); ctx.textAlign = 'right'; ctx.fillText(`Year ${st[n - 1].y}`, ww - 3, H - 3); ctx.textAlign = 'left';
  } else if (cv.dataset.chart === 'civ') {
    const civ = G.civs[+cv.dataset.civ]; const hh = civ.hist; const n = hh.y.length; if (n < 2) return;
    const line = (arr, col, label, row) => { const mx = Math.max(1, ...arr), mn = Math.min(0, ...arr); ctx.strokeStyle = col; ctx.lineWidth = 1.5; ctx.beginPath(); arr.forEach((v, i) => ctx.lineTo(i / (n - 1) * ww, H - 4 - (v - mn) / (mx - mn) * (H - 14))); ctx.stroke(); ctx.fillStyle = col; ctx.font = '10px system-ui'; ctx.fillText(label, 4 + row * 82, 10); };
    line(hh.pop, civ.colorStr, '— population', 0); line(hh.land, '#9fd28a', '— territory', 1); line(hh.army, '#e0605a', '— military', 2); line(hh.gold, '#e6d28a', '— gold', 3);
  }
}

// ---------------- modals ----------------
function openModal(html, cls) { $('#modal').innerHTML = `<div class="mbox ${cls || ''}">${html}</div>`; $('#modal').classList.add('show'); UI.modal = true; }
function closeModal() { $('#modal').classList.remove('show'); UI.modal = false; }
const CL_LBL = { land: ['Scarce', 'Less', 'Normal', 'More', 'Abundant'], temp: ['Frozen', 'Cold', 'Temperate', 'Warm', 'Hot'], rain: ['Arid', 'Dry', 'Normal', 'Wet', 'Lush'], relief: ['Flat', 'Gentle', 'Normal', 'Rugged', 'Alpine'] };
function showNewWorld(first) {
  const o = G.opts || {};
  const seed = first ? o.seed : rint(1, 999999);
  const sel = (id, opts, cur) => `<select id="${id}">${opts.map(([v, n]) => `<option value="${v}" ${String(v) === String(cur) ? 'selected' : ''}>${n}</option>`).join('')}</select>`;
  openModal(`<div class="mtitle">${first ? LOGO + 'PROJECT GENESIS' : 'Forge a New World'}</div>
  ${first ? '<p class="lead">You are a god. Beneath you lies a newborn world, and upon it the first sparks of civilisation. Watch them rise, trade, pray, war and fall — or choose a people, and shape their fate.</p>' : ''}
  <div class="nwgrid">
    <div class="nwprev"><canvas id="nwPrev"></canvas><div id="nwInfo" class="rs">Generating preview…</div></div>
    <div class="form">
      <label>World shape${sel('nwType', Object.entries(WORLD_TYPES).map(([k, v]) => [k, v.name]), o.type || 'continents')}</label>
      <div class="desc" id="nwTypeD"></div>
      <label>Starting scenario${sel('nwScen', Object.entries(SCENARIOS).map(([k, v]) => [k, v.n]), o.scenario || 'dawn')}</label>
      <div class="desc" id="nwScenD"></div>
      <label>World size${sel('nwSize', [['tiny', 'Tiny — a handful of realms'], ['small', 'Small'], ['medium', 'Medium'], ['large', 'Large — sprawling']], o.size || 'small')}</label>
      <label>Starting peoples <b id="nwCivN">${o.civs || 7}</b><input id="nwCivs" type="range" min="2" max="16" value="${o.civs || 7}"></label>
      <label title="The most nations the world can hold at once (barbarian hordes not counted). At the limit no new tribes appear, and rebel cities join a neighbouring nation instead of founding a new one.">Most nations at once${sel('nwMaxCivs', [[0, 'Auto — by world size'], [4, '4'], [6, '6'], [8, '8'], [10, '10'], [12, '12'], [16, '16'], [20, '20'], [30, '30'], [99, 'No limit']], o.maxCivs || 0)}</label>
      <div class="desc" id="nwMaxD"></div>
      <div class="clim">
        <label>Land${sel('nwLand', CL_LBL.land.map((n, i) => [i, n]), o.land ?? 2)}</label>
        <label>Climate${sel('nwTemp', CL_LBL.temp.map((n, i) => [i, n]), o.temp ?? 2)}</label>
        <label>Rainfall${sel('nwRain', CL_LBL.rain.map((n, i) => [i, n]), o.rain ?? 2)}</label>
        <label>Relief${sel('nwRelief', CL_LBL.relief.map((n, i) => [i, n]), o.relief ?? 2)}</label>
      </div>
      <label>Seed<span class="seedrow"><input id="nwSeed" type="number" value="${seed}"><button id="nwRand" title="Random seed">🎲</button></span></label>
      <label class="cb"><input id="nwDis" type="checkbox" ${o.disasters === false ? '' : 'checked'}> Natural disasters</label>
      <label class="cb" title="About every 90–160 years a great catastrophe strikes (a chain of earthquakes, a supervolcano, a deluge, falling stars, a pandemic or a years-long drought), announced 4 years ahead. Needs natural disasters."><input id="nwCata" type="checkbox" ${o.catastrophes === false ? '' : 'checked'}> Great catastrophes</label>
      <label class="cb"><input id="nwHordes" type="checkbox" ${o.hordes === false ? '' : 'checked'}> Barbarian hordes</label>
      <label>Rival god${sel('nwRival', [['random', '🎲 Random personality'], ['wrathful', '🔥 Wrathful — plague and ruin'], ['trickster', '🎭 Trickster — discord and betrayal'], ['benevolent', '🌿 Benevolent — wins hearts with kindness'], ['cunning', '♟️ Cunning — raises a rival superpower'], ['none', 'None — the world is yours alone']], o.rival || 'random')}</label>
      <label title="How strong the rival god is: how much belief it earns and how often it acts.">Rival strength${sel('nwDiff', Object.entries(DIFFICULTY).map(([k, v]) => [k, `${v.icon} ${v.n} — ${v.s}`]), o.difficulty || 'normal')}</label>
      <label>Goal${sel('nwGoal', [['dominion', '🕯️ Dominion — your faith followed by 60% of the world'], ['empire', '👑 Empire — your people rule 35% of all cities'], ['none', '🌍 No goal — play freely']], o.goal || 'dominion')}</label>
      <label class="cb" title="Every power is free and there is no goal to win or lose. The rival god still plays."><input id="nwSandbox" type="checkbox" ${o.sandbox ? 'checked' : ''}> Sandbox — free powers, no goal</label>
    </div>
  </div>
  <div class="mbtns">${first ? '' : '<button data-act="close">Cancel</button>'}<button class="primary" id="nwGo">${first ? 'Begin Genesis' : 'Create World'}</button></div>
  ${first ? '<p class="small">Press <kbd>H</kbd> at any time for controls · <kbd>L</kbd> legend · <kbd>F</kbd> fullscreen.</p>' : ''}`, 'wide');
  const read = () => ({ seed: +$('#nwSeed').value || 1, size: $('#nwSize').value, type: $('#nwType').value, scenario: $('#nwScen').value, civs: +$('#nwCivs').value, maxCivs: +$('#nwMaxCivs').value, disasters: $('#nwDis').checked, catastrophes: $('#nwCata').checked, hordes: $('#nwHordes').checked, rival: $('#nwRival').value, difficulty: $('#nwDiff').value, goal: $('#nwGoal').value, sandbox: $('#nwSandbox').checked, land: +$('#nwLand').value, temp: +$('#nwTemp').value, rain: +$('#nwRain').value, relief: +$('#nwRelief').value });
  let pvT = 0;
  const preview = () => {
    $('#nwTypeD').textContent = WORLD_TYPES[$('#nwType').value].d;
    $('#nwScenD').textContent = SCENARIOS[$('#nwScen').value].d;
    clearTimeout(pvT);
    pvT = setTimeout(() => {
      if (!$('#nwPrev')) return;
      const op = read(); const keep = M;
      try {
        genWorld(op); previewWorld($('#nwPrev'));
        let land = 0, mtn = 0; for (let i = 0; i < M.N; i++) { if (!BIO[M.biome[i]].water) land++; if (M.biome[i] === B.MOUNTAIN) mtn++; }
        const big = M.masses.filter(m => m.size > M.N * 0.02).length;
        $('#nwInfo').textContent = `${M.W}×${M.H} tiles · ${Math.round(land / M.N * 100)}% land · ${big} major landmass${big === 1 ? '' : 'es'} · ${Math.round(mtn / Math.max(1, land) * 100)}% mountains`;
      } catch (err) { console.error(err); $('#nwInfo').textContent = 'Preview failed: ' + err.message; }
      finally { M = keep; }
    }, 180);
  };
  for (const id of ['#nwType', '#nwScen', '#nwSize', '#nwLand', '#nwTemp', '#nwRain', '#nwRelief']) $(id).onchange = preview;
  $('#nwSeed').oninput = preview;
  $('#nwRand').onclick = () => { $('#nwSeed').value = rint(1, 999999); preview(); };
  const maxD = () => { const sz = $('#nwSize').value, m = +$('#nwMaxCivs').value, cv = +$('#nwCivs').value; const cap = Math.max(m > 0 ? m : NATION_CAP[sz], cv); $('#nwMaxD').textContent = m >= 99 ? 'Nations may multiply without limit (large worlds can reach 50 or more).' : `At most ${cap} nations at once${m > 0 ? '' : ` (the default for a ${sz} world)`}${cap > m && m > 0 ? ', raised to the number of starting peoples' : ''}. Rebels join a neighbour once the world is full.`; };
  $('#nwCivs').oninput = e => { $('#nwCivN').textContent = e.target.value; maxD(); };
  $('#nwMaxCivs').onchange = maxD; $('#nwSize').addEventListener('change', maxD); maxD();
  preview();
  $('#nwGo').onclick = () => {
    const opts = read();
    closeModal();
    const same = k => (opts[k] ?? 2) === (G.opts[k] ?? 2);
    if (first && ['seed', 'size', 'type', 'civs', 'land', 'temp', 'rain', 'relief'].every(same) && (opts.scenario || 'dawn') === (G.opts.scenario || 'dawn')) { G.opts.disasters = opts.disasters; G.opts.catastrophes = opts.catastrophes; G.opts.hordes = opts.hordes; G.opts.rival = opts.rival; G.opts.sandbox = opts.sandbox; G.opts.goal = opts.goal; G.opts.maxCivs = opts.maxCivs; G.opts.difficulty = opts.difficulty; G.gods = null; ensureGods(); setSpeed(1); if (!G.gods.sandbox) startChoosing(); return; }
    startWorld(opts);
  };
}
function showHelp() {
  openModal(`<div class="mtitle">Guide for a Young God</div><div class="help">
  <div><h4>Watching</h4><p>The world lives on its own. Nations found cities, farm, trade, research, pray, rebel and go to war. Every settlement lives on the food its lands produce — shortages cause famine, migration, unrest and wars of hunger. Wars have aims, a war score, manpower and supply lines; the peace treaty depends on how the war went.</p>
  <h4>Controls</h4><ul><li><b>Divine powers</b> live in the dock at the bottom: 🔍 Inspect, then five families (👑 Patron · ⛰️ Shape · ☄️ Wrath · 🌾 Bless · 🏕️ Fate). Click a family (or press <kbd>Q</kbd> <kbd>E</kbd> <kbd>R</kbd> <kbd>T</kbd> <kbd>Y</kbd> <kbd>U</kbd>) to open its tray, pick a power, click the map. <kbd>Esc</kbd> puts it down.</li><li><kbd>Drag</kbd> pan · <kbd>Wheel</kbd> zoom · <kbd>WASD</kbd>/arrows pan · <kbd>Home</kbd> fit world</li><li><kbd>Space</kbd> pause · <kbd>1</kbd>–<kbd>5</kbd> speed</li><li><kbd>M</kbd> next map mode · <kbd>L</kbd> legend · <kbd>P</kbd> event pins</li><li><kbd>F</kbd> fullscreen · <kbd>Tab</kbd> hide panels · <kbd>C</kbd> chronicle camera</li><li><kbd>Esc</kbd> cancel tool · right-drag pans while a tool is active</li></ul>
  <h4>Quicker controls</h4><ul><li><b>One click on a family</b> picks the power you last used from it; click again (or the ▴) to see them all.</li><li><b>Favourites:</b> right-click any power in a tray to pin it beside the dock (up to 6); <kbd>Shift</kbd>+<kbd>1</kbd>–<kbd>6</kbd> picks them.</li><li><b>Right-click a city or nation</b> on the map for the powers that fit it, with their costs: Incite Revolt, Fortify, Ward, “Ally them with your people”, March from here, and more.</li><li><b>🤖 Steward</b> (God tab): let a steward act for you once a year, in a Faith, Balanced or Conquest style.</li></ul>
  <h4>Economy</h4><ul><li><b>Works:</b> towns open mines, quarries, lumber camps, pastures, plantations and (from the Industrial Era) oil wells on their land, drawn on the map; each has 3 levels that come with the ages.</li><li><b>Gold</b> pays for buildings, works and their upkeep, soldiers, research grants, wonders and imports. A bankrupt nation cannot build, its buildings decay and its soldiers desert.</li><li><b>Iron</b> arms soldiers, <b>horses</b> mount them, <b>oil</b> fuels modern armies: without them armies fight weaker. The <b>💰 Market</b> tab shows world prices, who sells what, and your people's purse. <b>⛏️ Strike a Vein</b> (Bless) lays gold in the rock.</li><li><b>Tithe:</b> every nation whose state faith is yours gives 3% of its gold income to your temples, and that becomes belief. Rich nations of your faith (mines, oil, trade) pay you the most. See it in the ✨ God tab.</li><li><b>Belief</b> fills up to 600. The top-bar counter glows and says FULL when you are there; anything more you earn is lost, so spend it (or let the steward). Income above 45 a year counts half, so late in the game you stay strong but cannot refill everything at once.</li></ul>
  <h4>Map bustle and performance</h4><ul><li><b>👥 Map bustle</b> (top bar, or <kbd>B</kbd>): Calm (the default) draws only some of the caravans, the bigger migrant columns and the most recent event pins; Normal and Busy draw more. The world itself is the same.</li><li><b>Performance readout</b>: press <kbd>\`</kbd> (the key left of 1) to show frames per second, the worst recent frame, and how long drawing and the simulation take. If the game lags, a screenshot of it shows where the time goes.</li></ul>
  <h4>Armies, ships and sound</h4><ul><li><b>From 6× zoom</b> armies are drawn as soldiers of their age (warriors → spearmen → legions → knights → musketeers → riflemen → tanks), on a plate in their nation's colour; more figures = a bigger army. Besiegers bombard the town; fleets are warships of their age.</li><li><b>🔊</b> (top bar): music and effects, volumes. <kbd>V</kbd> mutes. Music is on by default and starts after your first click; it follows the age of your people and darkens in war.</li></ul>
  <h4>Map modes</h4><p>🗺️ Political · ⛰️ Terrain · 🕯️ Religion · 🌾 Economy (farmland, resources, trade) · 🍞 Food (which cities are starving) · 🔥 Unrest · 🤝 Diplomacy. The <b>legend</b> (bottom right) explains each one; “Map symbols” explains every icon.</p></div>
  <div><h4>The Champion’s War</h4><p>At the start you <b>choose your people</b>; your faith is born in their capital. A <b>👁️ rival god</b> chooses a people and a faith of its own. Miracles cost <b>✨ belief</b>: 6 a year, plus up to 55 for the share of the world that follows your faith, plus up to 25 for the size of your people — and never less than 14 a year before year 150. Faith spreads city by city — from neighbours, temples, conquest, and the missionaries your <b>🕯️ Prophet</b> sends. Your people and nations of your faith <b>pray</b> to you: answer and they preach harder. <b>📜 Scripture</b> (bought in the ✨ God tab, three tiers) makes your faith spread faster for good; a <b>⛩️ Shrine</b> in a city of your faith keeps drawing its neighbours. The ✨ God tab lists the <b>rival’s deeds</b> and what each cost; <b>Rival strength</b> (new world) sets how much belief it earns. <b>🧿 Ward</b> shields a nation from the rival. Win by the goal you chose (Dominion: 60% of the world's people; Empire: your people rule 35% of the cities); lose if the rival gets there first, or if your people fall and no nation keeps your faith (in Empire there is no heir). The Reckoning in year 800 settles any undecided contest.</p>
  <h4>Ages of the Gods</h4><p>In a contest, powers unlock with the ages, for you and the rival alike: <b>🌅 Dawn</b> (year 0: nurture, bless, preach, ward), <b>👑 Kings</b> (year 60: golden age, alliances, revolts, fire, drought, Smite Army), <b>⚡ Wrath</b> (year 150: Smite on cities, plague, flood, quake, assassins, war), <b>☄️ Ruin</b> (year 300: meteor, volcano, horde). Locked powers are dimmed in the dock. Until year 60 (the <b>Cradle years</b>) no nation can declare war on either god's Chosen People. Big moments (a new age, the rival passing 15/30/45%, an ascendancy, war on your people) pause the game with a card; untick "Pause for big moments" to turn them into short notes. Prayers wait in a tray at the top-left for 5 game years and never slow time; tick <i>auto-answer</i> to answer every prayer you can afford. The chronicle opens on <b>👑 Story</b>: only what touches your side and the rival's.</p>
  <h4>Champion a people</h4><p>Use <b>👑 Choose Your People</b> (or the button on any nation). The ✨ <b>God</b> tab then tracks their rank and prophecies. <b>🛡️ Bless Arms</b> makes their soldiers fight at +50% for 15 years; <b>⚡ Smite</b> an enemy army to rout it. The <b>Ledger of Deeds</b> shows what each of your acts led to.</p>
  <h4>The Chronicle</h4><p>Filter by category, by nation or to ★ major events; 📜 <b>Annals</b> keeps every major event since the dawn of time. Each entry gives the date, the place, who was involved and <i>why</i> it happened. Click an entry (or a 📍 pin on the map) to fly there. The list pauses while your mouse is over it.</p>
  <h4>Things to try</h4><ul><li>Send a drought on a breadbasket and watch famine trigger migration and a war of hunger</li><li>Strike down a king with no heir to cause a succession crisis</li><li>Start in “Twilight of an Empire” and decide whether the old empire falls</li><li>Raise a land bridge between two continents</li></ul></div></div>
  <div class="mbtns"><button class="primary" data-act="close">Continue</button></div>`);
}

// ---------------- save / load ----------------
function b64(arr) { const u = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); }
function unb64(s, T) { const b = atob(s); const u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return new T(u.buffer); }
// Saves are gzip-compressed and kept in IndexedDB (far larger than the ~5 MB localStorage limit),
// with localStorage as a fallback, plus download / upload of save files that work anywhere.
function saveData() {
  const deadOnly = r => !(G.civs[r.a] && G.civs[r.a].alive) || !(G.civs[r.b] && G.civs[r.b].alive);
  const g = Object.assign({}, G, { rels: [...G.rels.values()].filter(r => r.war || !deadOnly(r)), routes: [...G.routes.values()], log: G.log.slice(-1500), annals: G.annals.slice(-1500), religions: G.religions.map(r => Object.assign({}, r, { civs: undefined })) });
  return JSON.stringify({ v: 3, opts: G.opts, elev: b64(M.elev), paint: b64(M.paint), res: b64(M.res), work: b64(M.work), workLv: b64(M.workLv), wall: b64(M.wall), wallHp: b64(M.wallHp), wallCiv: b64(M.wallCiv), fert: b64(M.fert), fertBase: b64(M.fertBase), riverThr: M.riverThr, G: g });
}
async function gz(str) {
  if (typeof CompressionStream === 'undefined') return null;
  const s = new Blob([str]).stream().pipeThrough(new CompressionStream('gzip'));
  return new Uint8Array(await new Response(s).arrayBuffer());
}
async function gunz(bytes) {
  const s = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return await new Response(s).text();
}
function idb(mode, fn) {
  return new Promise((res, rej) => {
    let rq; try { rq = indexedDB.open('genesis', 1); } catch (e) { rej(e); return; }
    rq.onupgradeneeded = () => rq.result.createObjectStore('saves');
    rq.onerror = () => rej(rq.error || new Error('storage unavailable'));
    rq.onsuccess = () => { const db = rq.result; const tx = db.transaction('saves', mode); const st = tx.objectStore('saves'); const r = fn(st); tx.oncomplete = () => { db.close(); res(r && r.result); }; tx.onerror = () => { db.close(); rej(tx.error); }; };
  });
}
let _saving = false;
async function saveGame() {
  if (_saving) return; _saving = true;
  const yr = G.year;
  try {
    const json = saveData(); const z = await gz(json);
    const rec = { year: yr, name: G.worldName || '', when: Date.now(), z: z || null, json: z ? null : json };
    let where = '';
    try { await idb('readwrite', st => st.put(rec, 'slot1')); where = 'idb'; }
    catch (e) { try { localStorage.setItem('genesis_save', json); where = 'ls'; } catch (e2) { where = ''; } }
    if (where) toast(`💾 World saved (Year ${yr}, ${((z ? z.length : json.length) / 1e6).toFixed(1)} MB).`);
    else { downloadSave(json, z); toast('This browser blocks saving here, so the world was downloaded as a save file instead. Use 📂 → “Load from file” to continue it.'); }
  } catch (e) { console.error(e); toast('Could not save: ' + e.message); }
  _saving = false;
}
function downloadSave(json, z) {
  const blob = z ? new Blob([z], { type: 'application/gzip' }) : new Blob([json], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
  a.download = `genesis-${(G.worldName || 'world').replace(/[^\w-]+/g, '_')}-year${G.year}.${z ? 'genesis' : 'json'}`;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
}
async function exportSave() { try { const json = saveData(); downloadSave(json, await gz(json)); toast(`⬇️ Save file downloaded (Year ${G.year}).`); } catch (e) { toast('Could not export: ' + e.message); } }
async function readSlot() {
  try { const r = await idb('readonly', st => st.get('slot1')); if (r) return r; } catch (e) { }
  try { const s = localStorage.getItem('genesis_save'); if (s) { const d = JSON.parse(s); return { year: d.G.year, json: s, when: 0 }; } } catch (e) { }
  return null;
}
async function loadGame() {
  const slot = await readSlot();
  openModal(`<div class="mtitle">Load a world</div>
    <div class="mbtns" style="flex-direction:column;align-items:stretch;gap:8px">
      <button class="primary" id="ldSlot" ${slot ? '' : 'disabled'}>📂 Last save${slot ? ` — Year ${slot.year}${slot.when ? ', saved ' + new Date(slot.when).toLocaleString() : ''}` : ' — none in this browser'}</button>
      <button id="ldFile">📁 Load from file…</button>
      <button id="ldExport">⬇️ Download the current world as a file</button>
      <button data-act="close">Cancel</button>
    </div><input type="file" id="ldInput" accept=".genesis,.json,.gz" style="display:none">`);
  if (slot) $('#ldSlot').onclick = async () => { closeModal(); await restore(slot.z ? await gunz(slot.z) : slot.json); };
  $('#ldExport').onclick = () => { closeModal(); exportSave(); };
  $('#ldFile').onclick = () => $('#ldInput').click();
  $('#ldInput').onchange = async e => {
    const f = e.target.files[0]; if (!f) return; closeModal();
    try { const buf = new Uint8Array(await f.arrayBuffer()); const text = buf[0] === 0x1f && buf[1] === 0x8b ? await gunz(buf) : new TextDecoder().decode(buf); await restore(text); }
    catch (err) { console.error(err); toast('Could not read that file: ' + err.message); }
  };
}
async function restore(text) {
  $('#loading').classList.add('show');
  await new Promise(r => setTimeout(r, 30));
  const backup = { G, M };
  try {
    const d = JSON.parse(text);
    if (!d || !d.G || !d.elev) throw new Error('not a Project Genesis save');
    USED_NAMES.clear();
    genWorld(d.opts);
    M.elev = unb64(d.elev, Float32Array); M.paint = unb64(d.paint, Uint8Array); M.res = unb64(d.res, Int8Array); M.fert = unb64(d.fert, Float32Array); M.fertBase = unb64(d.fertBase, Float32Array); if (d.work) { M.work = unb64(d.work, Uint8Array); M.workLv = unb64(d.workLv, Uint8Array); } if (d.wall) { M.wall = unb64(d.wall, Uint8Array); M.wallHp = unb64(d.wallHp, Uint8Array); M.wallCiv = unb64(d.wallCiv, Int16Array); } else { M.wall = null; } if (typeof ensureWalls === 'function') ensureWalls(); G.wallVer = (G.wallVer || 0) + 1; G.fortVer = (G.fortVer || 0) + 1;
    deriveHydrology(false); M.riverThr = d.riverThr; findLandmasses();
    G = d.G; G.rels = new Map(G.rels.map(r => [relKey(r.a, r.b), r])); G.routes = new Map(G.routes.map(r => [r.a * 100000 + r.b, r]));
    G.annals ||= G.log.filter(e => e.major); G.deeds ||= []; G.patron ??= -1; G.milestones ||= {}; G.trench ||= {}; G.air ||= [];
    cityMap = new Map(); M.cityAt.fill(-1); _coCache.clear(); pathCache.clear(); UM.tick = -1; UM.map.clear();
    for (const c of G.cities) { cityMap.set(c.id, c); M.cityAt[c.t] = c.id; USED_NAMES.add(c.name); }
    G._fires = []; G.cityVer++;
    for (const civ of G.civs) { civ._unreach = null; recomputeMods(civ); }
    seedRng(Date.now() >>> 0);
    recomputeTerritory(); for (const c of G.cities) computeYields(c);
    religionYear();
    buildTerrainCanvas(); afterLoadOrStart();
    toast(`📂 World loaded (Year ${G.year}).`);
  } catch (e) {
    console.error(e); toast('Could not load: ' + e.message);
    // put the running world back exactly as it was
    G = backup.G; M = backup.M; cityMap = new Map(G.cities.map(c => [c.id, c])); try { buildTerrainCanvas(); afterLoadOrStart(); } catch (_) { }
  }
  $('#loading').classList.remove('show');
}

// ---------------- game start ----------------
function startWorld(opts) {
  $('#loading').classList.add('show');
  setTimeout(() => {
    try {
      newGame(opts);
      buildTerrainCanvas();
      afterLoadOrStart();
    } catch (e) { console.error(e); toast('World creation failed: ' + e.message); }
    $('#loading').classList.remove('show');
    setSpeed(1);
    if (G.gods && !G.gods.sandbox) startChoosing();
  }, 30);
}
function afterLoadOrStart() {
  R._cityLast.clear(); for (const k of [...SPR.keys()]) if (k.startsWith("city|")) SPR.delete(k); R.baseKey = "";
  R.sel = null; R.parts = []; R.ovDirty = true; R.ovT = 0; R.ping = null; R.pins = []; R.pinT = 0; R.routePaths = null;
  UI.chronDirty = true; UI.tab = 'world'; UI.camQ = []; UI.toastQ = []; UI.cf.civ = -1;
  ensureGods(); hidePrayer(); updatePrayerTray(); UI.cardQ = []; if (UI.cardOpen) nextCard(); hideChooseBar(); if (G.gods.choosing) { showChooseBar(); setTimeout(() => setTool('chosen'), 0); }
  fixColorClashes(); resizeRender(); fitCamera(); R._ovJob = null; OVB.lab = null; buildOverlay(); UI.fillCivSel && UI.fillCivSel(); renderPanel(true); renderChronicle(true); setTool('inspect'); renderLegend(true);
}
window.addEventListener('load', () => {
  initRender(); initUI();
  // generate a backdrop world while the intro dialog is shown
  const opts = { seed: rint(1, 999999), size: 'small', type: 'continents', scenario: 'dawn', civs: 7, disasters: true, hordes: true, land: 2, temp: 2, rain: 2, relief: 2 };
  newGame(opts); buildTerrainCanvas(); afterLoadOrStart(); setSpeed(1); setMode('political');
  showNewWorld(true);
  requestAnimationFrame(loop);
  window.GENESIS = { G: () => G, M: () => M, simTick, Powers, setSpeed, setMode, select, R, UI };
});
