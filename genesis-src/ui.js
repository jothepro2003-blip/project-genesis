'use strict';
// ============================================================
//  USER INTERFACE — core, input, chronicle, legend, loop
// ============================================================
const SPEEDS = [0, 4, 10, 24, 60, 150]; // simulated months per real second
const SPEED_LBL = ['Paused', '⅓ yr/s', '≈1 yr/s', '2 yr/s', '5 yr/s', 'Max (≈12 yr/s)'];
const MODES = [['political', '🗺️', 'Political'], ['terrain', '⛰️', 'Terrain'], ['religion', '🕯️', 'Religion'], ['gods', '👁️', 'Gods'], ['economy', '🌾', 'Economy'], ['food', '🍞', 'Food'], ['stability', '🔥', 'Unrest'], ['diplomacy', '🤝', 'Diplomacy']];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const EMBLEMS = ['✦', '✶', '☀', '☾', '♜', '⚜', '✠', '❂', '✪', '♞', '❖', '✹', '☼', '⚔', '♛', '❀', '⛨', '✧'];
const TOOLS = [
  { cat: 'Observe' },
  { k: 'inspect', i: '🔍', n: 'Inspect', t: 'none', d: 'Click a city, nation, army or event pin to inspect it. Drag to pan, scroll to zoom.' },
  { cat: 'Patron' },
  { k: 'chosen', i: '👑', n: 'Choose Your People', t: 'civ', d: 'Make a nation your Chosen People: +5 stability in its cities, and its size adds to your belief. In a contest you can only move your favour to a nation whose state faith is yours.' },
  { k: 'ward', i: '🧿', n: 'Ward', t: 'civ', d: 'Shield a nation for 12 years: the rival god’s curses, plots and preachers cannot touch it (it still pays for trying).' },
  { k: 'march', i: '📯', n: 'March', t: 'city2', d: 'Click a city to march FROM (any nation), then a city of another nation to march ON. Its soldiers, with men from nearby towns, march on that city and keep at it until they take it. Declares war if needed; the war is hard to end for 10 years.' },
  { k: 'callArms', i: '📣', n: 'Call to Arms', t: 'civ', d: 'Click a nation: every one of its cities fills its garrison at once (half the men come from the townsfolk), and its defenders fight at +25% for 10 years. The answer to an invasion — 📯 March is the attack. Once every 12 years per nation.' },
  { k: 'fortify', i: '🏰', n: 'Fortify', t: 'city', d: 'Raise a city one defence rank — Bronze, Silver, Gold, Platinum, Diamond, Master, Grandmaster — mend its walls and fill its garrison. Adds a wall level; once the walls are as high as they go, +30% defence for 20 years; then a ring of towers (up to two). The same city can be fortified once every 15 years, and its size caps its rank (Master needs a Great City, Grandmaster a Metropolis). In a siege the town’s walls must be battered down before the garrison can be reached, and a higher rank makes that take longer.' },
  { k: 'barracks', i: '⛺', n: 'Barracks', t: 'city', d: 'Build a war camp beside a city (up to 3 levels: camp, barracks, army base). More soldiers stand ready, armies raised nearby are better armed, and 📯 Marches from it are much larger.' },
  { k: 'shrine', i: '⛩️', n: 'Shrine', t: 'city', d: 'Raise a shrine in a city of your faith. For as long as it keeps your faith, the cities within 9 tiles are drawn toward it — a small mission that never ends. One shrine in the Dawn, one more with each age.' },
  { k: 'sanctuary', i: '🕍', n: 'Sanctuary', t: 'city', d: 'A great temple of the city’s faith. Cities of that faith within 6 tiles become twice as hard to convert — a shield for your heartland against the rival’s preachers.' },
  { k: 'blessArms', i: '🛡️', n: 'Bless Arms', t: 'civ', d: 'For 15 years the nation’s soldiers fight at +50% strength, suffer less attrition, regain morale, and its levies refill at once.' },
  { cat: 'Shape' },
  { k: 'raise', i: '⛰️', n: 'Raise Land', t: 'brush', d: 'Paint to lift the earth — raise islands from the sea or pile up mountain ranges.' },
  { k: 'lower', i: '🕳️', n: 'Sink Land', t: 'brush', d: 'Paint to sink the land (2.5× the cost of other brushes). The ground under a town sinks slowly, and drowning a town costs a toll in belief by its size (about 33 for a hamlet, up to 300 for a great city); unpaid, it holds its ground.' },
  { k: 'forest', i: '🌲', n: 'Grow Forest', t: 'brush', d: 'Paint forests (wood, but poor farmland).' },
  { k: 'bloom', i: '🌸', n: 'Verdant Bloom', t: 'brush', d: 'Paint rich, fertile grassland.' },
  { k: 'desert', i: '🏜️', n: 'Desertify', t: 'brush', d: 'Wither the land into barren desert. Cities that farm it will starve.' },
  { cat: 'Wrath' },
  { k: 'meteor', i: '☄️', n: 'Meteor', t: 'tile', d: 'Hurl a falling star: a crater, scorched land, armies near it destroyed, and any town within about 2½ tiles of the impact is destroyed outright, whatever its size; towns further out lose up to 60% of their people and wall levels. Once every 63 years — the heavens spare only one falling star a lifetime (no wait in sandbox). Walls do not soften it; distance does.' },
  { k: 'volcano', i: '🌋', n: 'Volcano', t: 'tile', d: 'Raise an erupting volcano: any town within about 3 tiles is buried and destroyed, towns further out lose up to 50% of their people, and the land is buried in ash, which later makes the soil rich. Once every 50 years.' },
  { k: 'quake', i: '💥', n: 'Earthquake', t: 'tile', d: 'Shake the earth: kills people and topples walls and buildings.' },
  { k: 'plague', i: '☣️', n: 'Plague', t: 'tile', d: 'Curse the nearest city with a pestilence that spreads along roads and trade routes.' },
  { k: 'drought', i: '☀️', n: 'Drought', t: 'tile', d: 'Parch a wide region: harvests fail for decades (the soil slowly recovers), causing famine, unrest and migration.' },
  { k: 'fire', i: '🔥', n: 'Wildfire', t: 'tile', d: 'Ignite a fire that spreads through forests.' },
  { k: 'flood', i: '🌊', n: 'Great Flood', t: 'tile', d: 'Rivers and seas burst their banks. Silt later enriches the soil.' },
  { k: 'smite', i: '⚡', n: 'Smite', t: 'tile', d: 'Divine lightning. Click an army to kill 60% of it and rout the rest, or click a city to devastate it.' },
  { k: 'nuke', i: '☢️', n: 'Nuke', t: 'city2', d: 'Click a city of a nation with nuclear weapons (Nuclear Fission) to launch FROM, then the target city, up to 70 tiles away. The missile flies, destroys the target or guts it, poisons the land, and its fallout drifts on the wind. Declares war if needed; one launch per nation every 10 years. Three strikes in 25 years bring a nuclear winter.' },
  { k: 'horde', i: '🐎', n: 'Unleash Horde', t: 'tile', d: 'Summon a barbarian horde that ravages everything. If it takes a city, it may settle and found a khanate.' },
  { cat: 'Bless' },
  { k: 'harvest', i: '🌾', n: 'Bountiful Harvest', t: 'tile', d: 'Fill the granaries and enrich the soil of a region for decades.' },
  { k: 'heal', i: '💖', n: 'Healing Light', t: 'tile', d: 'Cure plague, end famine and comfort the people of a region.' },
  { k: 'prophet', i: '🕯️', n: 'Prophet', t: 'city', d: 'Send missionaries of your faith to a city: for 12 years your faith spreads much more strongly within 12 tiles. Strong local faiths and temples resist. If you have no faith yet, the prophet founds one.' },
  { k: 'golden', i: '✨', n: 'Golden Age', t: 'civ', d: 'Inspire a nation to a Golden Age: growth, research, trade and stability.' },
  { k: 'enlighten', i: '📜', n: 'Enlighten', t: 'civ', d: 'Grant a nation its next technology.' },
  { k: 'gold', i: '💰', n: 'Shower of Gold', t: 'civ', d: 'Fill a nation’s treasury.' },
  { k: 'vein', i: '⛏️', n: 'Strike a Vein', t: 'tile', d: 'Split the rock and lay a vein of gold in any land tile. If a town owns the land it opens a gold mine there at once (a deeper one from the Iron Age); striking an existing gold mine deepens it. Gold mines pay straight into the treasury.' },
  { k: 'favor', i: '🌟', n: 'Divine Favour', t: 'civ', d: 'Make a nation’s people content for 15 years, quelling all unrest.' },
  { cat: 'Fate' },
  { k: 'seed', i: '🏕️', n: 'Seed a People', t: 'tile', d: 'Place a new civilisation on any free land.' },
  { k: 'revolt', i: '✊', n: 'Incite Revolt', t: 'city', d: 'Stir a city (and its unhappy neighbours) to rebel and declare independence.' },
  { k: 'assassinate', i: '🗡️', n: 'Strike Down Ruler', t: 'civ', d: 'Kill a nation’s ruler. Without an heir, a succession crisis may tear it apart.' },
  { k: 'war', i: '⚔️', n: 'Incite War', t: 'civ2', d: 'Choose an aggressor nation, then its victim.' },
  { k: 'submit', i: '⛓️', n: 'Demand Submission', t: 'civ2', d: 'Choose the overlord, then the nation that must kneel. If the overlord is 3× as strong (or 1.5× and winning a war against it), and holds fewer than 3 vassals, the weaker nation becomes its vassal: it takes the overlord’s faith, fights in its wars, never attacks it, and its cities count half for Empire. Each vassal of your people pays 3 belief a year; each new vassal costs 30 more belief than the last.' },
  { k: 'peace', i: '🕊️', n: 'Impose Peace', t: 'civ', d: 'Force a nation to end all of its wars.' },
  { k: 'ally', i: '🤝', n: 'Forge Alliance', t: 'civ2', d: 'Bind two nations in alliance.' },
  { k: 'discord', i: '😈', n: 'Sow Discord', t: 'civ2', d: 'Poison relations between two nations.' },
];
const TOOL_ICON = Object.fromEntries(TOOLS.filter(t => t.k).map(t => [t.k, t.i]));
TOOL_ICON.strikeArmy = '⚡'; TOOL_ICON.longlife = '⏳';
const CHRON_GROUPS = [['war', '⚔️', 'War & peace'], ['pol', '👑', 'Politics & rulers'], ['faith', '🕯️', 'Faith'], ['dis', '🌋', 'Calamities, plague & famine'], ['grow', '🌾', 'Growth, discovery & trade'], ['god', '✨', 'Divine acts']];
const UI = {
  tool: 'inspect', bustle: (() => { try { return localStorage.getItem('genesis.bustle') || 'calm'; } catch (e) { return 'calm'; } })(), speed: 2, labels: true, clouds: true, pins: true, pinFilter: true, legend: true, legendSym: false, chronCam: false, tab: 'world', brushR: 3,
  pending: null, modal: false, lastPanel: 0, overPanel: false, toastT: 0, toastQ: [], chronDirty: true, camQ: [], camHold: 0,
  cf: { groups: new Set(CHRON_GROUPS.map(g => g[0])), civ: -1, major: false, annals: false, view: 'now' }, chronHover: false, chronNew: 0, effTPS: 0,
};
const LOGO = `<svg class="logo" viewBox="0 0 64 64"><defs><radialGradient id="lg" cx="40%" cy="35%"><stop offset="0" stop-color="#9fe0ff"/><stop offset=".55" stop-color="#2f6fa8"/><stop offset="1" stop-color="#0d2342"/></radialGradient></defs><circle cx="32" cy="32" r="29" fill="url(#lg)" stroke="#e8c66a" stroke-width="2.5"/><path d="M14 26c6-4 10 2 15-1s4-9 11-8 8 7 12 9M12 40c7 2 9-4 15-2s6 8 13 6 9-6 13-4" fill="none" stroke="#8fcf6a" stroke-width="4" stroke-linecap="round"/><ellipse cx="32" cy="32" rx="29" ry="11" fill="none" stroke="#e8c66a" stroke-width="1.2" opacity=".7" transform="rotate(-20 32 32)"/></svg>`;
const $ = s => document.querySelector(s);
function h(tag, attrs, html) { const e = document.createElement(tag); if (attrs) for (const k in attrs) e.setAttribute(k, attrs[k]); if (html != null) e.innerHTML = html; return e; }
const civTag = (civ, short) => civ ? `<span class="ctag" data-act="civ:${civ.id}" style="--c:${civ.colorStr}"><i></i>${esc(short ? civ.adj : civ.name)}</span>` : '';
const cityTag = c => c ? `<span class="ltag" data-act="city:${c.id}">${esc(c.name)}</span>` : '';
const emblem = civ => EMBLEMS[civ.id % EMBLEMS.length];
function flagHtml(civ, size = 34) { const c = civ.color, d = shadeRgb(c, 0.6); return `<span class="flag" style="width:${size}px;height:${size * 0.72}px;background:linear-gradient(135deg,${rgbStr(c)} 0 55%,${rgbStr(d)} 55% 100%)"><b style="font-size:${size * 0.42}px">${emblem(civ)}</b></span>`; }
function bar(v, max, col) { return `<span class="bar"><span style="width:${clamp(v / max * 100, 0, 100)}%;background:${col}"></span></span>`; }
const stabCol = s => `hsl(${clamp(s, 0, 100) * 1.2},70%,50%)`;
const involves = (e, id) => e.civ === id || (e.civs && e.civs.includes(id));

// ---------------- setup ----------------
// ---------------- bottom tool dock: one button per family, each opens a tray of its powers ----------------
const TOOL_GROUPS = (() => { const g = []; let cur = null; for (const t of TOOLS) { if (t.cat) { cur = { cat: t.cat, tools: [] }; g.push(cur); } else cur.tools.push(t); } return g; })();
const GROUP_KEY = { Observe: 'Q', Patron: 'E', Shape: 'R', Wrath: 'T', Bless: 'Y', Fate: 'U' };
const GROUP_DESC = { Patron: 'Champion a people', Shape: 'Reshape the land', Wrath: 'Disasters & punishment', Bless: 'Gifts & miracles', Fate: 'Politics & destiny' };
function buildDock() {
  const tb = $('#tools'); tb.innerHTML = '';
  UI.lastInGroup = {};
  for (const g of TOOL_GROUPS) {
    if (g.cat === 'Observe') { // inspect is a single direct button
      const t = g.tools[0];
      const b = h('button', { class: 'tool dock-direct', 'data-tool': t.k, title: `${t.n} (${GROUP_KEY[g.cat]}) — ${t.d}` }, `<span class="ti">${t.i}</span><span class="tl">${t.n}</span>`);
      b.onclick = () => { closeTray(); setTool(t.k); }; tb.appendChild(b); tb.appendChild(h('span', { class: 'dsep' })); continue;
    }
    const wrap = h('div', { class: 'dgroup', 'data-group': g.cat });
    const gb = h('button', { class: 'dgbtn', title: `${g.cat} powers — ${GROUP_DESC[g.cat]} (${GROUP_KEY[g.cat]}). Click: your last pick from this group. ▴ or click again: all of them.` }, `<span class="ti">${g.tools[0].i}</span><span class="tl">${g.cat}<small>${g.tools.length}</small></span><span class="car">▴</span>`);
    gb.onclick = e => {
      e.stopPropagation();
      const last = UI.lastInGroup[g.cat], car = e.target.closest('.car');
      if (!car && last && UI.tool !== last.k && !UI.tray && !(typeof isLocked === 'function' && isLocked(last.k))) { setTool(last.k); return; } // one click: your last pick from this group
      toggleTray(g.cat);
    };
    gb.onmouseenter = () => { if (UI.tray && UI.tray !== g.cat) openTray(g.cat); };
    const tray = h('div', { class: 'tray panel' }, `<div class="trh">${g.cat} <span>${GROUP_DESC[g.cat]}</span></div>`);
    const grid = h('div', { class: 'tgrid', style: `grid-template-columns:repeat(${Math.min(3, g.tools.length)},172px)` });
    for (const t of g.tools) {
      const b = h('button', { class: 'tool', 'data-tool': t.k, title: t.d + ' — Right-click to pin it to your favourites (Shift+1–6).' }, `<span class="ti">${t.i}</span><span class="tl">${t.n}</span>${costBadge(t.k)}`);
      b.onclick = e => { e.stopPropagation(); closeTray(); setTool(t.k); };
      b.oncontextmenu = e => { e.preventDefault(); e.stopPropagation(); toggleFav(t.k); };
      grid.appendChild(b);
    }
    tray.appendChild(grid); tray.onclick = e => e.stopPropagation();
    wrap.appendChild(gb); wrap.appendChild(tray); tb.appendChild(wrap);
  }
  tb.appendChild(h('span', { class: 'dsep' }));
  tb.appendChild(h('div', { id: 'favs', title: 'Favourite powers: right-click any power in a tray to pin or unpin it. Shift+1–6 picks them.' }));
  tb.appendChild(h('div', { id: 'dockCur', title: 'The power in your hand. Esc returns to Inspect.' }));
  renderFavs();
  document.addEventListener('click', () => { closeTray(); closeCtx(); });
}
function openTray(cat) { UI.tray = cat; document.querySelectorAll('.dgroup').forEach(d => d.classList.toggle('open', d.dataset.group === cat)); }
function closeTray() { if (!UI.tray) return; UI.tray = null; document.querySelectorAll('.dgroup').forEach(d => d.classList.remove('open')); }
function toggleTray(cat) { if (UI.tray === cat) closeTray(); else openTray(cat); }
// ---------------- favourite powers (pinned beside the dock, Shift+1..6) ----------------
const FAV_MAX = 6;
function loadFavs() { try { const f = JSON.parse(localStorage.getItem('genesis.favs') || '[]'); return Array.isArray(f) ? f.filter(k => TOOLS.some(t => t.k === k)).slice(0, FAV_MAX) : []; } catch (e) { return []; } }
UI.favs = loadFavs();
function toggleFav(k) {
  const i = UI.favs.indexOf(k);
  if (i >= 0) { UI.favs.splice(i, 1); toast(`☆ ${TOOLS.find(t => t.k === k).n} unpinned from your favourites.`); }
  else { if (UI.favs.length >= FAV_MAX) { toast(`★ You can pin ${FAV_MAX} favourites. Right-click one to unpin it first.`); return; } UI.favs.push(k); toast(`★ ${TOOLS.find(t => t.k === k).n} pinned: Shift+${UI.favs.length} picks it.`); }
  try { localStorage.setItem('genesis.favs', JSON.stringify(UI.favs)); } catch (e) { }
  renderFavs();
}
function renderFavs() {
  const el = $('#favs'); if (!el) return; el.innerHTML = '';
  if (!UI.favs.length) { el.innerHTML = '<span class="favhint">★ right-click a power to pin it</span>'; return; }
  UI.favs.forEach((k, n) => {
    const t = TOOLS.find(x => x.k === k);
    const b = h('button', { class: 'tool fav', 'data-tool': k, title: `${t.n} (Shift+${n + 1}) — ${t.d} Right-click to unpin.` }, `<span class="ti">${t.i}</span><span class="fk">${n + 1}</span>`);
    b.onclick = e => { e.stopPropagation(); closeTray(); setTool(k); };
    b.oncontextmenu = e => { e.preventDefault(); e.stopPropagation(); toggleFav(k); };
    el.appendChild(b);
  });
  if (typeof updateAfford === 'function') updateAfford();
  document.querySelectorAll('#favs .tool').forEach(b => b.classList.toggle('on', b.dataset.tool === UI.tool));
}
// ---------------- right-click: the powers that fit the city or nation under the cursor ----------------
const CTX_SKIP = new Set(['chosen']);
function closeCtx() { const m = $('#ctxmenu'); if (m) m.remove(); }
function openCtxMenu(sx, sy) {
  closeCtx(); if (!G) return;
  const c = cityAtScreen(sx, sy, 2.5), civ = c ? civOf(c) : civAtScreen(sx, sy);
  if (!c && !civ) return;
  const pat = G.patron != null && G.civs[G.patron] && G.civs[G.patron].alive ? G.civs[G.patron] : null;
  const items = []; // [section, tool key, label, how]
  const cost = k => { const v = typeof powerCost === 'function' && G.gods ? powerCost(k) : POWER_COST[k] || 0; return v ? ` <span class="cc">✨${v}</span>` : ''; };
  if (c) for (const t of TOOLS) if (t.t === 'city' && !CTX_SKIP.has(t.k)) items.push(['On ' + esc(c.name), t, t.n, 'here']);
  if (civ && !civ.horde) {
    for (const t of TOOLS) if (t.t === 'civ' && !CTX_SKIP.has(t.k)) items.push([`On the ${esc(civ.name)}`, t, t.n, 'here']);
    for (const t of TOOLS) if (t.t === 'civ2') {
      if (pat && pat.id !== civ.id) {
        const lbl = { ally: 'Ally them with your people', war: 'Your people declare war on them', submit: 'Make them submit to your people', discord: 'Sow discord with your people' }[t.k] || t.n;
        items.push(['With your people', t, lbl, 'withPat']);
      }
      items.push(['Start here, then pick another nation', t, t.n + '…', 'first']);
    }
  }
  if (c && !civ.horde) for (const t of TOOLS) if (t.t === 'city2' && (t.k !== 'nuke' || hasU(civ, 'nuke'))) items.push(['Start here, then pick a target city', t, (t.k === 'march' ? 'March from ' + esc(c.name) : t.n) + '…', 'first']);
  const m = h('div', { id: 'ctxmenu', class: 'panel' });
  let html = `<div class="ctxh">${c ? `🏙️ ${esc(c.name)} · ` : ''}${civ ? civTag(civ) : ''}</div>`, sec = '';
  items.forEach(([sname, t, lbl, how], n) => {
    if (sname !== sec) { html += `<div class="ctxs">${sname}</div>`; sec = sname; }
    const lk = typeof isLocked === 'function' && isLocked(t.k), poor = G.gods && !G.gods.sandbox && G.gods.belief < (typeof powerCost === 'function' ? powerCost(t.k) : 0);
    html += `<button class="ctxi${lk ? ' locked' : ''}${poor ? ' poor' : ''}" data-n="${n}" title="${esc(t.d)}"><span class="ti">${t.i}</span>${lbl}${lk ? ` <span class="cc">🔒 ${unlockYear(t.k)}</span>` : cost(t.k)}</button>`;
  });
  m.innerHTML = html; document.body.appendChild(m);
  const W = window.innerWidth, H = window.innerHeight, r = m.getBoundingClientRect();
  m.style.left = Math.min(sx, W - r.width - 8) + 'px'; m.style.top = Math.max(8, Math.min(sy, H - r.height - 8)) + 'px';
  m.onclick = e => {
    e.stopPropagation(); const b = e.target.closest('.ctxi'); if (!b) return;
    const [, t, , how] = items[+b.dataset.n]; closeCtx();
    const prev = UI.tool; setTool(t.k); if (UI.tool !== t.k) return; // locked
    if (how === 'withPat') UI.pending = pat.id;
    clickMap(sx, sy);
    if (how !== 'first' && UI.pending == null && prev !== t.k) setTool(prev); // a one-off from the menu: put the power back down
  };
  m.oncontextmenu = e => e.preventDefault();
}
// the divine-action buttons in the side panel follow the same rules as the toolbar: a power of a later age is
// greyed out and locked (with the year it unlocks), one you cannot afford or that is still gathering strength is dimmed
function panelPowerLocks() {
  if (!G || !G.gods || typeof isLocked !== 'function') return; const sb = G.gods.sandbox, b = G.gods.belief;
  document.querySelectorAll('#panel button[data-act^="pow:"], #side button[data-act^="pow:"]').forEach(bt => {
    const k = bt.dataset.act.split(':')[1], lk = isLocked(k), cd = typeof cdLeft === 'function' ? cdLeft(YOU, k) : 0, poor = !lk && !sb && b < powerCost(k);
    if (bt.dataset.t0 == null) bt.dataset.t0 = bt.title || '';
    const t = lk ? `🔒 Unlocks in year ${unlockYear(k)} (${ageOf(unlockYear(k)).n})` + (bt.dataset.t0 ? ' — ' + bt.dataset.t0 : '') : cd > 0 ? `⏳ Ready again in ${cd} years` + (bt.dataset.t0 ? ' — ' + bt.dataset.t0 : '') : poor ? `✨ Costs ${powerCost(k)} belief; you have ${Math.floor(b)}` + (bt.dataset.t0 ? ' — ' + bt.dataset.t0 : '') : bt.dataset.t0;
    if (bt.title !== t) bt.title = t;
    bt.disabled = lk || cd > 0; bt.classList.toggle('locked', lk); bt.classList.toggle('poor', poor || cd > 0);
    let s = bt.querySelector('.lk'); if (lk && !s) { s = h('span', { class: 'lk' }); bt.appendChild(s); }
    if (s) { if (lk) { const y = '🔒' + unlockYear(k); if (s.textContent !== y) s.textContent = y; } else s.remove(); }
  });
}
function costBadge(k) { const c = k === 'chosen' ? 0 : TOOLS.find(t => t.k === k)?.t === 'brush' ? 'brush' : POWER_COST[k]; return c ? `<span class="tc" data-k="${k}" data-cost="${c === 'brush' ? BRUSH_COST : c}">✨${c === 'brush' ? '·' : c}</span>` : ''; }
// grey out powers you cannot afford (cheap: runs with the top bar refresh)
function updateAfford() {
  if (!G || !G.gods) return; const sb = G.gods.sandbox, b = G.gods.belief;
  document.body.classList.toggle('sandbox', sb);
  // powers of a later age: dimmed, with the year they unlock
  if (typeof unlockYear === 'function') document.querySelectorAll('#tools [data-tool]').forEach(bt => {
    const k = bt.dataset.tool, uy = unlockYear(k), lk = G.year < uy;
    if (bt.classList.contains('locked') === lk && (!lk || bt.dataset.uy == uy)) return;
    if (bt.dataset.t0 == null) bt.dataset.t0 = bt.title;
    bt.classList.toggle('locked', lk); bt.dataset.uy = uy;
    bt.title = lk ? `🔒 Unlocks in year ${uy} (${ageOf(uy).n}) — ${bt.dataset.t0}` : bt.dataset.t0;
    let s = bt.querySelector('.lk'); if (lk && !s) { s = h('span', { class: 'lk' }); bt.appendChild(s); }
    if (s) { if (lk) s.textContent = `🔒 year ${uy}`; else s.remove(); }
  });
  // cooldown countdown on the great catastrophes
  if (typeof cdLeft === 'function') document.querySelectorAll('#tools [data-tool="meteor"], #tools [data-tool="volcano"]').forEach(bt => {
    const n = cdLeft(YOU, bt.dataset.tool); let e = bt.querySelector('.cdn');
    if (n > 0) { if (!e) { e = h('span', { class: 'cdn' }); bt.appendChild(e); } const t = `⏳${n}y`; if (e.textContent !== t) e.textContent = t; bt.classList.add('cooling'); }
    else if (e) { e.remove(); bt.classList.remove('cooling'); }
  });
  // the Prophet button counts your missions abroad against the cap
  if (typeof missionCap === 'function') document.querySelectorAll('#tools [data-tool="prophet"]').forEach(bt => {
    let mc = bt.querySelector('.mc'); if (!mc) { mc = h('span', { class: 'mc' }); bt.appendChild(mc); }
    const n = activeMissions(YOU), cap = missionCap(), t = cap >= 99 ? `${n}/∞` : `${n}/${cap}`;
    if (mc.textContent !== t) { mc.textContent = t; mc.classList.toggle('full', n >= cap); bt.dataset.t0 = (bt.dataset.t0 || bt.title).split(' — Missions:')[0] + ' — Missions: ' + missionsLine(); if (!bt.classList.contains('locked')) bt.title = bt.dataset.t0; }
  });
  panelPowerLocks();
  document.querySelectorAll('#tools .tc').forEach(e => { if (e.dataset.k === 'prophet' || e.dataset.k === 'submit') { const c = powerCost(e.dataset.k); if (+e.dataset.cost !== c) { e.dataset.cost = c; e.textContent = '✨' + c; } } if (e.parentElement.classList.contains('tool')) e.parentElement.classList.toggle('poor', !sb && b < +e.dataset.cost); });
}
function updateDock() {
  const k = UI.tool, t = TOOLS.find(x => x.k === k); if (!t) return;
  const g = TOOL_GROUPS.find(gr => gr.tools.includes(t));
  document.querySelectorAll('.dgroup').forEach(d => {
    const gg = TOOL_GROUPS.find(x => x.cat === d.dataset.group), act = gg === g;
    if (act) UI.lastInGroup[gg.cat] = t;
    d.classList.toggle('on', act);
    const show = UI.lastInGroup[gg.cat] || gg.tools[0]; d.querySelector('.dgbtn .ti').textContent = show.i;
  });
  const cur = $('#dockCur');
  if (cur) cur.innerHTML = k === 'inspect' ? '<span class="dim">🔍 Inspecting — pick a power</span>' : `<span class="ti">${t.i}</span><b>${t.n}</b>${costBadge(k)} <button class="dx" title="Put it down (Esc)">✕</button>`;
  const dx = cur && cur.querySelector('.dx'); if (dx) dx.onclick = e => { e.stopPropagation(); setTool('inspect'); };
}
function initUI() {
  // tools
  buildDock();
  // speed
  const sp = $('#speed');
  ['⏸', '▶', '▶▶', '▶▶▶', '⏩', '⚡'].forEach((s, i) => { const b = h('button', { 'data-speed': i, title: SPEED_LBL[i] + ` (key ${i === 0 ? 'Space' : i})` }, s); b.onclick = () => setSpeed(i); sp.appendChild(b); });
  // modes
  const md = $('#modes');
  MODES.forEach(([k, i, n], j) => { const b = h('button', { 'data-mode': k, title: `${n} map (M cycles modes) — the legend explains the colours` }, `${i}<em>${n}</em>`); b.onclick = () => setMode(k); md.appendChild(b); });
  // tabs
  document.querySelectorAll('#tabs button').forEach(b => b.onclick = () => { UI.tab = b.dataset.tab; renderPanel(true); });
  initChronicle();
  if (typeof initAudioUI === 'function') initAudioUI();
  initLegend();
  // delegation
  document.addEventListener('toggle', e => { const d = e.target; if (d && d.dataset && d.dataset.fold) (UI.folds || (UI.folds = {}))[d.dataset.fold] = d.open; }, true);
  document.body.addEventListener('click', e => { const a = e.target.closest('[data-act]'); if (a) { e.stopPropagation(); doAct(a.dataset.act, e); } });
  $('#side').addEventListener('mouseenter', () => UI.overPanel = true); $('#side').addEventListener('mouseleave', () => UI.overPanel = false);
  // top actions
  $('#btnNew').onclick = () => showNewWorld();
  $('#btnHelp').onclick = () => showHelp();
  $('#btnSave').onclick = () => saveGame();
  $('#btnLoad').onclick = () => loadGame();
  $('#btnCam').onclick = () => { UI.chronCam = !UI.chronCam; $('#btnCam').classList.toggle('on', UI.chronCam); toast(UI.chronCam ? '🎥 Chronicle Camera on: it films wars, disasters and revolts up close, and follows marching armies. Touch the map to take over.' : '🎥 Chronicle Camera off'); };
  $('#btnLabels').onclick = () => { UI.labels = !UI.labels; $('#btnLabels').classList.toggle('on', UI.labels); };
  $('#btnClouds').onclick = () => { UI.clouds = !UI.clouds; $('#btnClouds').classList.toggle('on', UI.clouds); };
  $('#btnBustle').onclick = () => cycleBustle();
  setBustle(UI.bustle);
  $('#btnPins').onclick = () => { UI.pins = !UI.pins; $('#btnPins').classList.toggle('on', UI.pins); };
  $('#btnLegend').onclick = () => toggleLegend();
  $('#btnFull').onclick = () => toggleFullscreen();
  $('#btnPanels').onclick = () => togglePanels();
  $('#brushR').oninput = e => { UI.brushR = +e.target.value; };
  document.addEventListener('fullscreenchange', () => { $('#btnFull').classList.toggle('on', !!document.fullscreenElement); setTimeout(resizeRender, 50); });
  // minimap
  const mm = $('#minimap'); let mmDrag = false;
  const mmGo = e => { const r = mm.getBoundingClientRect(); R.cam.x = (e.clientX - r.left) / r.width * M.W; R.cam.y = (e.clientY - r.top) / r.height * M.H; R.fly = null; };
  mm.onmousedown = e => { mmDrag = true; mmGo(e); }; window.addEventListener('mousemove', e => { if (mmDrag) mmGo(e); }); window.addEventListener('mouseup', () => mmDrag = false);
  initInput();
  Hooks.log = onLog; Hooks.fx = fx; Hooks.territory = () => { R.ovDirty = true; };
  Hooks.terrain = repaintTerrainBox;
  Hooks.toast = t => toast(t);
  onLayout();
}
// fertility changes (drought, harvest, volcanic ash, recovery) repaint just that region of the terrain
// Terrain repaints (fertility recovering, fires, scorched land…) used to redraw whole boxes at once, every time.
// Now: recompute the tile colours, and queue only the 8×8 blocks whose colour visibly changed. The queue is drawn a
// few milliseconds per frame (on-screen blocks first), so a busy year no longer freezes the map.
const TQ = 4; // queue granularity: 4x4-tile blocks (a block costs a few ms to repaint)
const TERQ = new Set(), TERQ_U = new Set(); // TERQ_U: urgent (the god's own brush and powers) — drawn first, with more time
const TQ_FLY = new Set(); // blocks being drawn by a terrain worker right now
const TQ_STAMP = new Map(); // block -> count of main-thread draws over it, so a worker's older result never lands on top of a newer one
function tqStamp(x0, y0, x1, y1) {
  const BW = Math.ceil(M.W / TQ);
  for (let by = Math.max(0, Math.floor(y0 / TQ)); by <= Math.floor(Math.min(M.H - 1, y1) / TQ); by++)
    for (let bx = Math.max(0, Math.floor(x0 / TQ)); bx <= Math.floor(Math.min(M.W - 1, x1) / TQ); bx++) { const q = by * BW + bx; if (TQ_FLY.has(q)) TQ_STAMP.set(q, (TQ_STAMP.get(q) || 0) + 1); }
}
function queueTerrain(x0, y0, x1, y1, urgent) {
  if (typeof timg === 'undefined' || !timg || !M) return; TW.ver++;
  const BW = Math.ceil(M.W / TQ), BH = Math.ceil(M.H / TQ);
  for (let by = Math.max(0, Math.floor(y0 / TQ)); by <= Math.min(BH - 1, Math.floor(y1 / TQ)); by++) for (let bx = Math.max(0, Math.floor(x0 / TQ)); bx <= Math.min(BW - 1, Math.floor(x1 / TQ)); bx++) (urgent ? TERQ_U : TERQ).add(by * BW + bx);
}
function repaintTerrainBox(b, force) {
  if (typeof timg === 'undefined' || !timg || !M) return; TW.ver++;
  const W = M.W, x0 = Math.max(0, b[0] - 1), y0 = Math.max(0, b[1] - 1), x1 = Math.min(W - 1, b[2] + 1), y1 = Math.min(M.H - 1, b[3] + 1);
  for (let y = Math.max(0, y0 - 1); y <= Math.min(M.H - 1, y1 + 1); y++) for (let x = Math.max(0, x0 - 1); x <= Math.min(W - 1, x1 + 1); x++) rawTileColor(y * W + x);
  const BW = Math.ceil(W / TQ);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const i = y * W + x, r = tileR[i], g = tileG[i], bb = tileB[i];
    blurTileColor(i);
    if (force || Math.abs(tileR[i] - r) + Math.abs(tileG[i] - g) + Math.abs(tileB[i] - bb) >= 4) TERQ.add(((y / TQ) | 0) * BW + ((x / TQ) | 0));
    else { tileR[i] = r; tileG[i] = g; tileB[i] = bb; } // too small to see: keep the old colour so small changes add up
  }
  if (R.mode === 'economy') R.ovDirty = true;
}
function drainTerrainQ(budget) {
  if ((!TERQ.size && !TERQ_U.size) || typeof timg === 'undefined' || !timg) return;
  const t0 = performance.now(), BW = Math.ceil(M.W / TQ);
  for (const q of TERQ_U) {
    const bx = q % BW, by = (q / BW) | 0; TERQ_U.delete(q); TERQ.delete(q);
    renderTerrain(bx * TQ, by * TQ, Math.min(M.W - 1, bx * TQ + TQ - 1), Math.min(M.H - 1, by * TQ + TQ - 1));
    if (performance.now() - t0 > Math.max(budget, 12)) return;
  }
  if (!TERQ.size) { R.mmDirty = true; return; }
  const vis = q => { const bx = q % BW, by = (q / BW) | 0; return bx * TQ + TQ >= R.vis.x0 && bx * TQ <= R.vis.x1 && by * TQ + TQ >= R.vis.y0 && by * TQ <= R.vis.y1; };
  // two passes over the queue (on-screen blocks, then the rest): no sorting of a backlog that can be thousands long
  // with terrain workers the blocks are handed out (a few in flight at a time) and pasted in when ready
  const useW = twInit() && !TW.sync, cap = TW.ws.length * 4;
  for (let pass = R.vis ? 0 : 1; pass < 2; pass++) for (const q of TERQ) {
    if (pass === 0 && !vis(q)) continue;
    const bx = q % BW, by = (q / BW) | 0, x0 = bx * TQ, y0 = by * TQ, x1 = Math.min(M.W - 1, x0 + TQ - 1), y1 = Math.min(M.H - 1, y0 + TQ - 1);
    if (useW && TW.ok) {
      if (TQ_FLY.has(q)) continue; // never two copies of one block in flight (they could land out of order)
      if (TW.busy >= cap) { pass = 2; break; }
      TERQ.delete(q); TQ_FLY.add(q); const st = TQ_STAMP.get(q) || 0;
      twJob(x0, y0, x1, y1, M.S, (data, w) => { TQ_FLY.delete(q); if ((TQ_STAMP.get(q) || 0) === st) applyTerrainPixels(x0, y0, x1, y1, data, w); TQ_STAMP.delete(q); }, () => { TQ_FLY.delete(q); TERQ.add(q); });
      if (performance.now() - t0 > budget) { pass = 2; break; }
      continue;
    }
    TERQ.delete(q);
    renderTerrain(x0, y0, x1, y1);
    if (performance.now() - t0 > budget) { pass = 2; break; }
  }
  if (!TERQ.size) R.mmDirty = true;
}
// called by resizeRender whenever the window / panels change size
function onLayout() {
  const side = $('#side'); if (!side) return;
  const sw = getComputedStyle(side).display !== 'none' ? side.getBoundingClientRect().width : 0;
  document.documentElement.style.setProperty('--sideW', sw + 'px');
  const mm = $('#minimap');
  if (mm && sw) {
    const w = Math.round(side.clientWidth), hh = Math.round(w * (M ? M.H / M.W : 0.64));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (mm.width !== Math.round(w * dpr) || mm.height !== Math.round(hh * dpr)) { mm.width = Math.round(w * dpr); mm.height = Math.round(hh * dpr); }
    mm.style.width = w + 'px'; mm.style.height = hh + 'px';
  }
}
function toggleFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen?.();
  else (document.documentElement.requestFullscreen?.() || Promise.resolve()).catch(() => toast('Fullscreen was refused by the browser.'));
}
function togglePanels() {
  document.body.classList.toggle('nopanels');
  $('#btnPanels').classList.toggle('on', document.body.classList.contains('nopanels'));
  resizeRender();
}
function setTool(k) {
  if (typeof isLocked === 'function' && G && isLocked(k)) { toast(`🔒 ${typeof powerLabel === 'function' ? powerLabel(k) : k} unlocks in year ${unlockYear(k)}, with the ${ageOf(unlockYear(k)).n}.`); return; }
  if (UI.tool !== k && typeof sfx === 'function') sfx('click', null, null, { gap: 0.06 });
  UI.tool = k; UI.pending = null;
  document.querySelectorAll('.tool').forEach(b => b.classList.toggle('on', b.dataset.tool === k));
  const t = TOOLS.find(x => x.k === k);
  const hint = $('#hint');
  if (k === 'inspect') { hint.classList.remove('show'); R.brush = null; }
  else { hint.classList.add('show'); updateHint(); }
  document.body.classList.toggle('tooling', k !== 'inspect'); // the hint box takes the top strip: the prayer tray steps down
  $('#brushBox').style.display = t.t === 'brush' ? 'flex' : 'none';
  R.cv.style.cursor = k === 'inspect' ? 'grab' : 'crosshair';
  updateDock();
}
function updateHint() {
  const t = TOOLS.find(x => x.k === UI.tool); if (!t) return;
  let step = { tile: 'Click a location on the map.', city: 'Click a city.', civ: 'Click a nation (any of its cities, lands or armies).', brush: 'Click and drag to paint.', city2: t.k === 'nuke' ? (UI.pending != null && cityMap.get(UI.pending) ? `Launching from <b>${esc(cityMap.get(UI.pending).name)}</b> — now click the target city.` : 'Click a city of a nuclear power to launch from.') : UI.pending != null && cityMap.get(UI.pending) ? `Marching from <b>${esc(cityMap.get(UI.pending).name)}</b> — now click the city to march on.` : 'Click the city to march from.', civ2: UI.pending != null && G.civs[UI.pending] ? `Now choose the second nation (first: ${G.civs[UI.pending].name}).` : 'Choose the first nation.' }[t.t] || '';
  $('#hintText').innerHTML = `<b>${t.i} ${t.n}</b>${G && G.gods && !G.gods.sandbox && POWER_COST[t.k] ? ` <span class="gold">✨${powerCost(t.k)}</span>` : t.t === 'brush' && G && G.gods && !G.gods.sandbox ? ` <span class="gold">✨ per stroke</span>` : ''} — ${t.d} <span class="step">${step}</span> <kbd>Esc</kbd> to cancel`;
  const hb = $('#hint'); document.body.style.setProperty('--hintB', (hb.offsetTop + hb.offsetHeight + 8) + 'px');
}
function setSpeed(i) { UI.speed = i; document.querySelectorAll('#speed button').forEach(b => b.classList.toggle('on', +b.dataset.speed === i)); }
function setMode(k) { R.mode = k; R.ovDirty = true; R.ovT = 0; if (R._ovJob) { R._ovJob = null; OVB.lab = null; } document.querySelectorAll('#modes button').forEach(b => b.classList.toggle('on', b.dataset.mode === k)); renderLegend(true); }
function select(type, id) { R.sel = type ? { type, id } : null; if (type) { UI.tab = 'inspect'; } if (R.mode === 'diplomacy') { R.ovDirty = true; renderLegend(true); } renderPanel(true); }
function findEvent(id) { return G.log.find(x => x.id === id) || G.annals.find(x => x.id === id); }
// Locate an event: fly there, drop a labelled ping, and select who was involved.
function showEvent(ev) {
  if (!ev) return;
  if (ev.x != null) { flyTo(ev.x + 0.5, ev.yy + 0.5, Math.max(R.cam.z, 8)); pingAt(ev.x, ev.yy, `${ev.y} · ${ev.text}`, CAT[ev.cat].c); }
  else toast('This event has no single location on the map.');
  if (ev.city != null && cityMap.get(ev.city)) { const c = cityMap.get(ev.city); R.sel = { type: 'city', id: c.id }; UI.tab = 'inspect'; renderPanel(true); }
  else if (ev.civ != null && G.civs[ev.civ]) { R.sel = { type: 'civ', id: ev.civ }; UI.tab = 'inspect'; renderPanel(true); }
  if (R.mode === 'diplomacy') R.ovDirty = true;
}
function warFront(w) {
  const side = w.att.concat(w.def);
  let best = null;
  for (const u of G.units) if (!u.dead && u.type === 'army' && side.includes(u.civ) && (!best || (u.state === 'siege') > (best.state === 'siege') || u.soldiers > best.soldiers)) best = u;
  if (best) return [best.x, best.y];
  for (const t of w.targets || []) { const c = cityMap.get(t); if (c) return [c.x, c.y]; }
  const D = G.civs[w.def[0]]; const c = D && cityMap.get(D.capital); return c ? [c.x, c.y] : null;
}

function doAct(a, e) {
  const [k, v, w] = a.split(':');
  if (k === 'civ') { select('civ', +v); const civ = G.civs[+v]; const cap = cityMap.get(civ.capital); if (cap) flyTo(cap.x + 0.5, cap.y + 0.5, Math.max(R.cam.z, 5)); }
  else if (k === 'city') { const c = cityMap.get(+v); if (c) { select('city', c.id); flyTo(c.x + 0.5, c.y + 0.5, Math.max(R.cam.z, 10)); } }
  else if (k === 'goto') { flyTo(+v + 0.5, +w + 0.5, Math.max(R.cam.z, 8)); pingAt(+v, +w, '', '#ffe28a'); }
  else if (k === 'log') showEvent(findEvent(+v));
  else if (k === 'deed') { const d = G.deeds.find(x => x.id === +v); if (d && d.x != null) { flyTo(d.x + 0.5, d.yy + 0.5, Math.max(R.cam.z, 8)); pingAt(d.x, d.yy, `${d.y} · ${d.n}${d.place ? ' — ' + d.place : ''}`, '#ffe9a8'); } }
  else if (k === 'war') { const wr = G.wars.find(x => x.id === +v); const p = wr && warFront(wr); if (p) { flyTo(p[0] + 0.5, p[1] + 0.5, Math.max(R.cam.z, 7)); pingAt(p[0], p[1], wr.name, '#ff6b5a'); } }
  else if (k === 'decree') { setDecree(v); }
  else if (k === 'scripture') { buyScripture(); }
  else if (k === 'steward') { setSteward(v); renderPanel(true); }
  else if (k === 'challenge') { newChallenge(); }
  else if (k === 'patron') { const id = +v; if (id >= 0) { if (!choosePeople(G.civs[id])) return; } else { if (inContest()) { toast('In a contest you cannot abandon your people.'); return; } setPatron(null); toast('You have released your Chosen People.'); } UI.tab = 'god'; R.ovDirty = true; renderPanel(true); }
  else if (k === 'pow') { // panel divine action
    const fn = Powers[v]; const target = w;
    let r;
    if (['golden', 'enlighten', 'gold', 'favor', 'assassinate', 'peace', 'blessArms', 'callArms'].includes(v)) r = fn(G.civs[+target]);
    else if (['smite', 'revolt', 'prophet', 'rally', 'fortify', 'barracks', 'sanctuary', 'shrine'].includes(v)) r = fn(cityMap.get(+target));
    else { const c = cityMap.get(+target); r = c ? fn(c.x, c.y) : false; }
    if (r === false) toast('The gods’ will finds no purchase there.');
    R.ovDirty = true; renderPanel(true);
  }
  else if (k === 'cview') { UI.cf.view = v; UI.cf.annals = v === 'annals'; chronChanged(); }
  else if (k === 'tool') setTool(v);
  else if (k === 'tab') { UI.tab = v; renderPanel(true); }
  else if (k === 'sort') { UI.sort = v; renderPanel(true); }
  else if (k === 'close') closeModal();
}

// ---------------- input ----------------
function tileAt(sx, sy) { const [x, y] = s2w(sx, sy); return [x, y, Math.floor(x), Math.floor(y)]; }
function cityAtScreen(sx, sy, rad = 1.3) { const [x, y] = s2w(sx, sy); const rr = Math.max(rad, 9 / R.cam.z); return nearestCity(x - 0.5, y - 0.5, null, rr); }
function armyAtScreen(sx, sy) {
  const [x, y] = s2w(sx, sy); let best = null, bd = 1e9;
  for (const u of G.units) {
    if (u.dead || u.type !== 'army') continue;
    const vv = UVIS.get(u.id), ux = vv ? vv.x : lerp(u.ox, u.x, R.alpha) + 0.5, uy = vv ? vv.y : lerp(u.oy, u.y, R.alpha) + 0.5;
    const d = Math.hypot(ux - x, (uy - (R.cam.z >= ARMY_DRAWN_Z ? 0.3 : 0)) - y) * R.cam.z; const rr = R.cam.z >= ARMY_DRAWN_Z ? figP(R.cam.z) * 1.1 : armyRadius(u, R.cam.z) + 3;
    if (d < rr && d < bd) { bd = d; best = u; }
  }
  return best;
}
function pinAtScreen(sx, sy) { if (!UI.pins) return null; for (const p of R.pins) if (p._sx != null && Math.hypot(sx - p._sx, sy - p._sy) < 11) return p; return null; }
function civAtScreen(sx, sy) {
  const c = cityAtScreen(sx, sy); if (c) return civOf(c);
  const u = armyAtScreen(sx, sy); if (u) return G.civs[u.civ];
  const [, , tx, ty] = tileAt(sx, sy); if (!inB(tx, ty)) return null;
  const o = M.owner[idx(tx, ty)]; if (o >= 0) { const cc = cityMap.get(o); if (cc) return civOf(cc); }
  return null;
}
function initInput() {
  const cv = R.cv; let down = null, painting = false, lastPaint = 0;
  cv.addEventListener('contextmenu', e => e.preventDefault());
  cv.addEventListener('mousedown', e => {
    R.fly = null; UI._busyT = performance.now();
    down = { x: e.clientX, y: e.clientY, cx: R.cam.x, cy: R.cam.y, b: e.button, moved: false };
    const t = TOOLS.find(x => x.k === UI.tool);
    if (e.button === 0 && t.t === 'brush') { painting = true; paint(e); }
    if (UI.tool === 'inspect' || e.button !== 0) cv.style.cursor = 'grabbing';
  });
  const paint = e => { if (!payBrush()) return; const [x, y] = s2w(e.clientX, e.clientY); brushApply(UI.tool, x - 0.5, y - 0.5, UI.brushR); lastPaint = performance.now(); };
  window.addEventListener('mousemove', e => {
    const t = TOOLS.find(x => x.k === UI.tool);
    if (t && t.t === 'brush') { const [x, y] = s2w(e.clientX, e.clientY); R.brush = { x, y, r: UI.brushR }; } else R.brush = null;
    if (down) {
      UI._busyT = performance.now();
      const dx = e.clientX - down.x, dy = e.clientY - down.y;
      if (Math.abs(dx) + Math.abs(dy) > 4) down.moved = true;
      if (painting) { if (performance.now() - lastPaint > 45) paint(e); }
      else if (down.moved && !UI.orbit && (UI.tool === 'inspect' || down.b !== 0 || t.t !== 'brush')) { if (window.G3 && G3.on && G3.grab) G3.grab(down, e.clientX, e.clientY); else { R.cam.x = down.cx - dx / R.cam.z; R.cam.y = down.cy - dy / R.cam.z; } clampCam(); }
    }
    if (e.target === cv && !down) UI._hoverE = { clientX: e.clientX, clientY: e.clientY }; else if (e.target !== cv) { UI._hoverE = null; $('#tip').style.display = 'none'; R.hoverPin = null; R.hover = null; }
  });
  window.addEventListener('mouseup', e => {
    if (!down) return;
    const d = down; down = null;
    if (painting) { painting = false; brushEnd(UI.tool); }
    cv.style.cursor = UI.tool === 'inspect' ? 'grab' : 'crosshair';
    if (!d.moved && d.b === 0 && e.target === cv) { closeCtx(); clickMap(e.clientX, e.clientY); }
    else if (!d.moved && d.b === 2 && e.target === cv) openCtxMenu(e.clientX, e.clientY);
  });
  cv.addEventListener('mouseleave', () => { UI._hoverE = null; $('#tip').style.display = 'none'; R.hoverPin = null; });
  cv.addEventListener('wheel', e => { e.preventDefault(); R.fly = null; UI._busyT = performance.now(); zoomAt(e.clientX, e.clientY, Math.pow(1.0015, -e.deltaY)); }, { passive: false });
  window.addEventListener('keydown', e => {
    if (UI.cardOpen && !UI.modal && (e.key === 'Enter' || e.key === 'Escape' || e.key === ' ')) { e.preventDefault(); nextCard(); return; }
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
    const k = e.key;
    if (k === ' ') { e.preventDefault(); setSpeed(UI.speed ? 0 : 1); } // Space resumes at normal speed
    else if (e.shiftKey && /^Digit[1-6]$/.test(e.code)) { const f = UI.favs[+e.code.slice(5) - 1]; if (f) { closeTray(); setTool(f); } else toast('★ No favourite there yet: right-click a power in a tray to pin it.'); }
    else if (k >= '1' && k <= '5') { setSpeed(+k); UI._lastSpeed = +k; }
    else if (k === 'Escape') { if ($('#ctxmenu')) closeCtx(); else if (UI.modal) closeModal(); else if (UI.tray) closeTray(); else { setTool('inspect'); select(null); } }
    else if (k === 'm' || k === 'M') { const i = MODES.findIndex(m => m[0] === R.mode); setMode(MODES[(i + (e.shiftKey ? MODES.length - 1 : 1)) % MODES.length][0]); }
    else if (k === 'c' || k === 'C') $('#btnCam').click();
    else if (k === 'f' || k === 'F') toggleFullscreen();
    else if (k === 'l' || k === 'L') toggleLegend();
    else if (k === 'p' || k === 'P') $('#btnPins').click();
    else if (k === 'b' || k === 'B') cycleBustle();
    else if (k === '`') togglePerf();
    else if (k === 'v' || k === 'V') toggleMute();
    else if (k === 'Tab') { e.preventDefault(); togglePanels(); }
    else if (k === 'h' || k === 'H' || k === '?') showHelp();
    else if (k === '+' || k === '=') zoomAt(...viewCenter(), 1.25);
    else if (k === '-') zoomAt(...viewCenter(), 0.8);
    else if (k === 'Home') fitCamera();
    else if (!e.ctrlKey && !e.metaKey && !e.altKey && 'qertyuQERTYU'.includes(k) && k.length === 1) { const cat = Object.keys(GROUP_KEY).find(c => GROUP_KEY[c] === k.toUpperCase()); if (cat === 'Observe') { closeTray(); setTool('inspect'); } else if (cat) toggleTray(cat); }
  });
  const keys = {}; window.addEventListener('keydown', e => { if (e.target.tagName !== 'INPUT' && e.target.tagName !== 'SELECT') keys[e.key.toLowerCase()] = 1; }); window.addEventListener('keyup', e => keys[e.key.toLowerCase()] = 0);
  window.addEventListener('blur', () => { for (const k in keys) keys[k] = 0; });
  UI.keys = keys;
}
function panKeys(dt) {
  const k = UI.keys; if (!k || UI.modal) return; const s = 600 * dt / R.cam.z;
  const mx = (k.d || k.arrowright ? 1 : 0) - (k.a || k.arrowleft ? 1 : 0), my = (k.s || k.arrowdown ? 1 : 0) - (k.w || k.arrowup ? 1 : 0);
  if (mx || my) { const yw = window.G3 && G3.on && G3.getYaw ? G3.getYaw() : 0, c = Math.cos(yw), sn = Math.sin(yw); R.cam.x += (mx * c + my * sn) * s; R.cam.y += (-mx * sn + my * c) * s; } // keys move the way the view faces
  if (k.a || k.d || k.w || k.s || k.arrowleft || k.arrowright || k.arrowup || k.arrowdown) { R.fly = null; clampCam(); }
}
function clickMap(sx, sy) {
  const t = TOOLS.find(x => x.k === UI.tool);
  const [x, y, tx, ty] = tileAt(sx, sy);
  if (t.t === 'none') {
    const pin = pinAtScreen(sx, sy); if (pin) { showEvent(pin); return; }
    const au = armyAtScreen(sx, sy); if (au) { select('civ', au.civ); return; }
    const c = cityAtScreen(sx, sy);
    if (c) { select('city', c.id); return; }
    const civ = civAtScreen(sx, sy); select(civ ? 'civ' : null, civ ? civ.id : 0); return;
  }
  if (!inB(tx, ty)) return;
  let ok;
  if (t.t === 'tile') ok = Powers[t.k](x - 0.5, y - 0.5);
  else if (t.t === 'city') { const c = cityAtScreen(sx, sy, 2.5); if (!c) { toast('Choose a city.'); return; } ok = Powers[t.k](c); }
  else if (t.t === 'civ') {
    const civ = civAtScreen(sx, sy); if (!civ) { toast('Choose a nation.'); return; }
    if (t.k === 'chosen') { if (!choosePeople(civ)) return; setTool('inspect'); ok = true; }
    else ok = Powers[t.k](civ);
  }
  else if (t.t === 'city2') {
    const c = cityAtScreen(sx, sy, 2.5); if (!c) { toast('Choose a city.'); return; }
    if (UI.pending == null) { if (civOf(c).horde) { toast('A horde cannot be commanded.'); return; } if (t.k === 'nuke' && !hasU(civOf(c), 'nuke')) { toast(`☢️ The ${esc(civOf(c).name)} have no nuclear weapons yet (they need Nuclear Fission).`); return; } UI.pending = c.id; pingAt(c.x, c.y, t.i, t.k === 'nuke' ? '#ff6a4a' : '#ffd76a'); updateHint(); return; }
    const src = cityMap.get(UI.pending);
    if (!src) { UI.pending = null; updateHint(); return; }
    if (c.civ === src.civ) { UI.pending = c.id; pingAt(c.x, c.y, t.i, '#ffd76a'); updateHint(); return; } // another city of the same nation: march from there instead
    ok = Powers[t.k](src, c); UI.pending = null; updateHint();
    if (ok === false) { R.ovDirty = true; return; } // March explains itself
  }
  else if (t.t === 'civ2') {
    const civ = civAtScreen(sx, sy); if (!civ) { toast('Choose a nation.'); return; }
    if (UI.pending == null) { UI.pending = civ.id; updateHint(); return; }
    if (UI.pending === civ.id) { toast('Choose a different nation.'); return; }
    ok = Powers[t.k](G.civs[UI.pending], civ); UI.pending = null; updateHint();
  }
  if (ok === false) toast('The gods’ will finds no purchase there.');
  R.ovDirty = true; renderPanel(true);
}
function armyWar(u) { return G.wars.find(w => w.att.includes(u.civ) || w.def.includes(u.civ)); }
function hover(e) {
  const tip = $('#tip');
  const [x, y, tx, ty] = tileAt(e.clientX, e.clientY);
  R.hoverPin = null; R.hover = null;
  if (!inB(tx, ty)) { tip.style.display = 'none'; return; }
  const i = idx(tx, ty);
  let html = '';
  const pin = pinAtScreen(e.clientX, e.clientY);
  const hitArmy = pin ? null : armyAtScreen(e.clientX, e.clientY); // armies are drawn on top of cities
  const c = pin || hitArmy ? null : cityAtScreen(e.clientX, e.clientY, 0.9);
  if (pin) {
    R.hoverPin = pin;
    html = `<b>${CAT[pin.cat].icon} ${MON[pin.m] || ''} ${pin.y}</b><br>${esc(pin.text)}${pin.place ? `<br><span class="tm">📍 ${esc(pin.place)}</span>` : ''}${pin.why ? `<div class="tw">Why: ${esc(pin.why)}</div>` : ''}<span class="tm">Click to locate and inspect</span>`;
  } else if (c) {
    const civ = civOf(c);
    html = `<b>${esc(c.name)}</b> ${civ.capital === c.id ? '★ capital' : ''}<br><span style="color:${civ.colorStr}">■</span> ${esc(civ.name)}<br>${SIZE_N[c.sc]} · Pop ${fmt(c.pop)} · Stability ${Math.round(c.stab)}`;
    const fb = c.foodBal; html += `<br>Food ${fb >= 0 ? '+' : ''}${fmt(fb)}/yr · granary ${fmt(c.food)}`;
    if (c.faith >= 0) { const Rl = G.religions[c.faith]; html += `<br><span style="color:${rgbStr(Rl.color)}">🕯️</span> ${esc(Rl.name)}${Rl.holy === c.id ? ' · <b>holy city</b>' : ''}${civ.religion >= 0 && c.faith !== civ.religion ? ` · <span style="color:#ffb3ad">minority faith (−${civ.gov === 'theocracy' ? 19 : 12} stability)</span>` : ''}`; }
    if (c.plague) html += '<br>☠️ Plague'; if (c.starving > 2) html += `<br>🥀 Famine: ${esc(famineCause(c))}`; if (G.tick - c.besieged < 3) html += '<br>⚔️ Under siege';
    if (c.fertLoss > 0.1) html += `<br>🌵 ${Math.round(c.fertLoss * 100)}% of farmland blighted`;
    if (c.stab < 20) html += '<br>🔥 On the brink of revolt';
    { const fa = falloutAt(c.x, c.y); if (fa) html += falloutTip(fa); }
    { const dt = defTier(c); if (dt) html += `<br>🛡️ Defence: <b style="color:${DEF_TIERS[dt].c}">${DEF_TIERS[dt].n}</b>${(c.fortY || 0) > G.year ? ' (fortified)' : ''}`; }
  } else {
    const u = hitArmy || G.units.find(u => !u.dead && u.type !== 'army' && R.cam.z >= 5 && Math.abs(u.x - (x - 0.5)) < 0.7 && Math.abs(u.y - (y - 0.5)) < 0.7);
    if (u) {
      const civ = G.civs[u.civ]; const tg = cityMap.get(u.target);
      if (u.type === 'army') {
        R.hover = { u };
        const w = armyWar(u);
        const st = u.retreating || u.state === 'return' ? '<span class="warc">retreating home</span>' : u.state === 'siege' ? `besieging ${tg ? esc(tg.name) : ''}` : tg ? `marching on ${esc(tg.name)}` : 'on campaign';
        const ma = MIL_AGES[milAge(civ)]; const ent = G.trench && G.trench[u.t] && G.trench[u.t].c === u.civ;
        html = `<b>${civ.horde ? '🐎 ' : ''}${esc(civ.adj)} ${u.sea ? 'fleet' : civ.horde ? 'horde' : ma.icon + ' ' + ma.n.toLowerCase()}</b>${ent ? ' <span class="gold">· entrenched (+60%)</span>' : ''}<br>${fmt(u.soldiers)} soldiers${u.start ? ` <span class="tm">(of ${fmt(u.start)})</span>` : ''} · morale ${Math.round((u.morale ?? 1) * 100)}%<br>${st}`;
        if (u.supD != null && !civ.horde) html += `<br>Supply line: ${Math.round(u.supD)} tiles${u.supD > 14 ? ' <span class="warc">(overstretched — heavy attrition)</span>' : u.supD > 7 ? ' (stretched)' : ''}`;
        if (w) html += `<div class="tw">${esc(w.name)} — aim: ${esc(w.aim || w.cause)}</div>`;
        if (civ.patronArms > G.year) html += '<br>🛡️ <span class="gold">Blessed arms (+50%)</span>';
        if (civ.famine > 0.3) html += '<br>🥀 Homeland starving — attrition';
      } else html = u.type === 'caravan' ? `<b>${esc(civ.adj)} caravan</b><br>carrying ${u.good} to ${esc(cityMap.get(u.target)?.name || '?')}` : u.type === 'settler' ? `<b>${esc(civ.adj)} settlers</b><br>${fmt(u.pop)} pioneers from ${esc(u.fromName)}` : `<b>${u.reason === 'famine' || u.reason === 'war' ? 'Refugees' : 'Migrants'}</b><br>${fmt(u.pop)} fleeing ${u.reason}`;
    } else {
      const b = BIO[M.biome[i]]; const o = M.owner[i]; const oc = o >= 0 ? cityMap.get(o) : null;
      html = `<b>${M.biome[i] === B.HILLS ? BIO[M.cbiome[i]].name + ' Hills' : b.name}</b>${M.river[i] ? ' · River' : ''}`;
      if (M.res[i] >= 0) html += `<br>${RES[M.res[i]].icon} ${RES[M.res[i]].name}`;
      if (!b.water) {
        const loss = M.fertBase[i] > 0 ? 1 - M.fert[i] / M.fertBase[i] : 0;
        html += `<br>Food yield ${tileFood(i).toFixed(0)}${loss > 0.1 ? ` <span class="warc">(soil damaged −${Math.round(loss * 100)}%, recovering)</span>` : loss < -0.1 ? ' <span class="pos">(enriched)</span>' : ''}`;
      }
      if (oc) html += `<br><span style="color:${civOf(oc).colorStr}">■</span> ${esc(civOf(oc).name)} — province of ${esc(oc.name)}`;
      if (M.fire[i]) html += '<br>🔥 Burning';
      { const fa = falloutAt(tx, ty); if (fa) html += falloutTip(fa); }
      const ruin = G.ruins.find(r => Math.abs(r.x - tx) < 1 && Math.abs(r.y - ty) < 1); if (ruin) html += `<br><i>Ruins of ${esc(ruin.name)} (${esc(ruin.cause)}, ${ruin.year})</i>`;
    }
  }
  tip.innerHTML = html; tip.style.display = 'block';
  const tw = tip.offsetWidth, th = tip.offsetHeight;
  tip.style.left = Math.min(e.clientX + 16, R.W - tw - 8) + 'px'; tip.style.top = Math.min(e.clientY + 16, R.H - th - 8) + 'px';
}

// ---------------- events / chronicle / toasts ----------------
// how worth filming an event is: wars, disasters and revolts first; routine news (new towns, inventions, trade, successions) is skipped
const CAM_SCORE = { war: 3, disaster: 3, revolt: 2, wonder: 2, civ: 2, plague: 2, rival: 2, god: 2, famine: 1, peace: 1, religion: 1 };
function camScore(e) { return CAM_SCORE[e.cat] || 0; }
function onLog(e) {
  UI.chronDirty = true;
  if (typeof sndLog === 'function') try { sndLog(e); } catch (er) { }
  if (UI.chronHold && catOK(e) && (!UI.cf.annals || e.major)) UI.chronNew++;
  if (e.major) {
    UI.toastQ.push(e); if (UI.toastQ.length > 3) UI.toastQ.shift();
    if (UI.chronCam && e.x != null && camScore(e) > 0) { UI.camQ.push(e); if (UI.camQ.length > 4) UI.camQ.shift(); }
  }
  if (e.major && e.x != null) R.pinT = 0; // refresh map pins
}
function toast(text, cat, ev) {
  const t = h('div', { class: 'toast' + (ev ? ' ev' : ''), ...(ev ? { 'data-act': 'log:' + ev.id, title: 'Click to locate on the map' } : {}) }, `${cat ? `<span class="ti">${CAT[cat].icon}</span>` : ''}<span>${text}${ev && ev.place ? ` <small>📍 ${esc(ev.place)}</small>` : ''}</span>`);
  if (cat) t.style.borderLeftColor = CAT[cat].c;
  const box = $('#toasts'); box.prepend(t);
  while (box.children.length > 3) box.lastChild.remove();
  setTimeout(() => t.classList.add('out'), 5200); setTimeout(() => t.remove(), 5800);
}
// chronicle filter (also used by the map's event pins)
function catOK(e) {
  const f = UI.cf;
  if (f.major && !e.major) return false;
  if (!f.groups.has(CAT[e.cat].g)) return false;
  if (f.view === 'story' && typeof storyOK === 'function' && !storyOK(e)) return false;
  if (f.civ === -2) return G.patron >= 0 && involves(e, G.patron);
  if (f.civ >= 0) return involves(e, f.civ);
  return true;
}
function initChronicle() {
  const cf = $('#cfilters');
  const all = h('button', { 'data-f': 'all', title: 'Show every category' }, 'All'); all.onclick = () => { CHRON_GROUPS.forEach(g => UI.cf.groups.add(g[0])); chronChanged(); }; cf.appendChild(all);
  for (const [k, i, n] of CHRON_GROUPS) {
    const b = h('button', { 'data-f': k, title: `${n} — click to show/hide, double-click to show only this` }, i);
    b.onclick = () => { if (UI.cf.groups.has(k)) UI.cf.groups.delete(k); else UI.cf.groups.add(k); chronChanged(); };
    b.ondblclick = () => { UI.cf.groups = new Set([k]); chronChanged(); };
    cf.appendChild(b);
  }
  const mj = h('button', { 'data-f': 'major', title: 'Major events only (wars, treaties, falls of nations, great disasters…)' }, '★ Major'); mj.onclick = () => { UI.cf.major = !UI.cf.major; chronChanged(); }; cf.appendChild(mj);
  const sel = h('select', { id: 'cCiv', title: 'Show only events involving one nation' });
  const fillSel = () => {
    const cur = UI.cf.civ;
    const al = G.civs.filter(c => c.alive && !c.horde).sort((a, b) => a.name.localeCompare(b.name));
    const dead = G.civs.filter(c => !c.alive).sort((a, b) => b.died - a.died).slice(0, 40);
    sel.innerHTML = `<option value="-1">All nations</option>${G.patron >= 0 ? `<option value="-2">👑 My Chosen People</option>` : ''}<optgroup label="Nations">${al.map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join('')}</optgroup>${dead.length ? `<optgroup label="Fallen">${dead.map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join('')}</optgroup>` : ''}`;
    sel.value = cur; if (sel.value !== String(cur)) { sel.value = -1; }
  };
  sel.onmousedown = fillSel; sel.onfocus = fillSel; sel.onchange = () => { UI.cf.civ = +sel.value; chronChanged(); };
  UI.fillCivSel = fillSel;
  cf.appendChild(sel);
  document.querySelectorAll('#cviews button').forEach(b => b.onclick = () => { UI.cf.view = b.dataset.cv; UI.cf.annals = b.dataset.cv === 'annals'; chronChanged(); });
  $('#cExp').onclick = () => { $('#chronicle').classList.toggle('expanded'); $('#chronicle').classList.remove('collapsed'); };
  $('#cCol').onclick = () => { $('#chronicle').classList.toggle('collapsed'); $('#chronicle').classList.remove('expanded'); };
  const list = $('#clist');
  // reading protection: while the pointer is over the list, or it is scrolled down, it does not re-render
  list.addEventListener('mouseenter', () => { UI.chronHover = true; });
  list.addEventListener('mouseleave', () => { UI.chronHover = false; if (list.scrollTop < 6 && UI.chronDirty) renderChronicle(true); });
  list.addEventListener('scroll', () => { if (list.scrollTop < 6 && !UI.chronHover && UI.chronDirty) renderChronicle(true); });
  $('#cpill').onclick = () => { list.scrollTop = 0; renderChronicle(true); };
}
function chronChanged() { UI.chronDirty = true; renderChronicle(true); R.pinT = 0; }
function evHtml(e) {
  const civ = e.civ != null ? G.civs[e.civ] : null;
  const parts = (e.civs || []).filter(id => G.civs[id]).slice(0, 4).map(id => civTag(G.civs[id], true)).join(' ');
  const loc = e.x != null ? `<span class="eloc" title="Click to locate on the map">📍 ${esc(e.place || 'locate')}</span>` : '';
  const meta = loc || parts ? `<div class="em">${loc}${parts ? `<span class="ep">${parts}</span>` : ''}</div>` : '';
  const why = e.why ? `<div class="ew">↳ ${esc(e.why)}</div>` : '';
  return `<div class="ev${e.major ? ' major' : ''}" data-act="log:${e.id}" style="--c:${civ ? civ.colorStr : 'transparent'}"><span class="ey">${e.y}<small>${MON[e.m] || ''}</small></span><span class="ei">${CAT[e.cat].icon}</span><div class="et">${esc(e.text)}${meta}${why}</div></div>`;
}
// ---------------- "Now": the chronicle condensed into a handful of stories ----------------
function headlinesHtml() {
  const out = [], sec = (i, t) => out.push(`<div class="hl-sec">${i} ${t}</div>`);
  const pat = G.patron >= 0 ? G.civs[G.patron] : null;
  // wars, biggest first, each as one card that updates in place
  const wars = G.wars.slice().sort((a, b) => (b.att.length + b.def.length) * 10 + Object.keys(b.caps || {}).length - ((a.att.length + a.def.length) * 10 + Object.keys(a.caps || {}).length));
  if (wars.length) {
    sec('⚔️', `Wars now <small>${wars.length}</small>`);
    for (const w of wars.slice(0, 5)) {
      const A = G.civs[w.att[0]], D = G.civs[w.def[0]]; if (!A || !D) continue;
      const sc = warScore(w); let last = null;
      for (let k = G.log.length - 1, n = 0; k >= 0 && n < 400; k--, n++) { const e = G.log[k]; if ((e.cat === 'war') && e.civs && e.civs.includes(A.id) && e.civs.includes(D.id) && e.y >= w.start) { last = e; break; } }
      const extra = (w.coalition ? ' <span class="hl-tag">grand coalition</span>' : '') + (w.trenchLogged ? ' <span class="hl-tag">trenches</span>' : '') + (w.raids ? ` <span class="hl-tag">✈️ ${w.raids} raids</span>` : '');
      const holy = (w.ck === 'holy' ? ' <span class="hl-tag faith">holy war</span>' : '') + extra, mine = pat && (w.att.includes(pat.id) || w.def.includes(pat.id)) ? ' <span class="hl-tag gold">👑 your people</span>' : '';
      out.push(`<div class="hl-card click" data-act="war:${w.id}"><div class="hl-t">${esc(w.name)}${holy}${mine}</div><div class="hl-m">${civTag(A, true)}${w.att.length > 1 ? ` +${w.att.length - 1}` : ''} vs ${civTag(D, true)}${w.def.length > 1 ? ` +${w.def.length - 1}` : ''} · year ${G.year - w.start + 1} · ${warStatus(sc, A, D)}</div>${scoreBar(sc, A, D)}${last ? `<div class="hl-l">${CAT[last.cat].icon} ${esc(last.text)}</div>` : ''}</div>`);
    }
    if (wars.length > 5) out.push(`<div class="hl-more click" data-act="tab:wars">+ ${wars.length - 5} more wars — see the ⚔️ Wars tab</div>`);
  }
  // crises, grouped instead of one line per city
  const starving = G.cities.filter(c => c.starving > 2), plagued = G.cities.filter(c => c.plague > 0), unrest = G.cities.filter(c => c.stab < 20), sieges = G.cities.filter(c => G.tick - c.besieged < 3);
  const crisis = [];
  const where = arr => { const by = new Map(); for (const c of arr) by.set(c.civ, (by.get(c.civ) || 0) + 1); return [...by].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([id, n]) => `${civTag(G.civs[id], true)}${n > 1 ? ' ×' + n : ''}`).join(' '); };
  if (sieges.length) crisis.push(`<div class="hl-row">🏰 <b>${sieges.length}</b> ${sieges.length > 1 ? 'cities' : 'city'} under siege <span>${where(sieges)}</span></div>`);
  if (starving.length) crisis.push(`<div class="hl-row">🥀 <b>${starving.length}</b> ${starving.length > 1 ? 'cities' : 'city'} starving <span>${where(starving)}</span></div>`);
  for (const P of G.plagues.filter(p => p.active).slice(0, 2)) { const n = plagued.filter(c => c.plagueId === P.id).length; if (n) crisis.push(`<div class="hl-row">☣️ <b>${esc(P.name)}</b> in ${n} ${n > 1 ? 'cities' : 'city'} · ${fmt(P.deaths)} dead <span>${where(plagued.filter(c => c.plagueId === P.id))}</span></div>`); }
  if (unrest.length) crisis.push(`<div class="hl-row">🔥 <b>${unrest.length}</b> ${unrest.length > 1 ? 'cities' : 'city'} near revolt <span>${where(unrest)}</span></div>`);
  const golden = alive().filter(c => c.golden > G.year);
  if (golden.length) crisis.push(`<div class="hl-row">✨ Golden age: ${golden.slice(0, 3).map(c => civTag(c, true)).join(' ')}</div>`);
  if (crisis.length) { sec('🌍', 'State of the world'); out.push(...crisis); }
  // faith — what it is doing right now
  const rs = G.religions.filter(r => r.followers > 0).sort((a, b) => b.followers - a.followers);
  if (rs.length) {
    sec('🕯️', 'Faiths');
    const tot = rs.reduce((t, r) => t + r.followers, 0) || 1;
    for (const r of rs.slice(0, 3)) {
      const states = alive().filter(c => c.religion === r.id);
      out.push(`<div class="hl-row"><i class="hl-dot" style="background:${rgbStr(r.color)}"></i><b>${esc(r.name)}</b> ${Math.round(r.followers / tot * 100)}% of the faithful${states.length ? ` · state faith of ${states.slice(0, 3).map(c => civTag(c, true)).join(' ')}${states.length > 3 ? ` +${states.length - 3}` : ''}` : ''}</div>`);
    }
    const holy = G.wars.filter(w => w.ck === 'holy').length; if (holy) out.push(`<div class="hl-row dim">⚔️ ${holy} holy ${holy > 1 ? 'wars' : 'war'} under way. Nations of one faith are friendlier; rival faiths breed tension and holy wars.</div>`);
  }
  // the latest truly major headlines
  const maj = []; for (let k = G.log.length - 1; k >= 0 && maj.length < 5; k--) { const e = G.log[k]; if (e.major && e.cat !== 'war') maj.push(e); }
  if (maj.length) { sec('📰', 'Headlines'); for (const e of maj) out.push(evHtml(e)); }
  // the decade so far
  const d0 = Math.floor((G.year - 1) / 10) * 10 + 1; let wd = 0, pc = 0, fell = 0, fnd = 0, fam = 0, dis = 0;
  for (let k = G.log.length - 1; k >= 0; k--) { const e = G.log[k]; if (e.y < d0) break; if (e.cat === 'war' && /declares war|joins the/.test(e.text)) wd++; else if (e.cat === 'peace') pc++; else if (e.cat === 'civ' && /fall|extinct|destroyed|annex|vanish/i.test(e.text)) fell++; else if (e.cat === 'found' && /found/.test(e.text)) fnd++; else if (e.cat === 'famine') fam++; else if (e.cat === 'disaster') dis++; }
  sec('📅', `Years ${d0}–${d0 + 9} so far`);
  out.push(`<div class="hl-row dim">${[wd && `${wd} wars begun`, pc && `${pc} peace treaties`, fell && `${fell} realms fell`, fnd && `${fnd} cities founded`, fam && `${fam} famines`, dis && `${dis} disasters`].filter(Boolean).join(' · ') || 'A quiet decade, so far.'} <span class="click" data-act="cview:recent">Full chronicle →</span></div>`);
  return out.join('');
}
function renderChronicle(force) {
  const list = $('#clist');
  UI.chronHold = UI.chronHover || list.scrollTop >= 6;
  const pill = $('#cpill');
  if (UI.chronHold && !force) {
    if ((UI.cf.view || 'now') === 'now') return;
    if (UI.chronNew > 0) { pill.textContent = `⏸ Paused while you read · ${UI.chronNew} new event${UI.chronNew > 1 ? 's' : ''} — click to show`; pill.classList.add('show'); }
    return;
  }
  if (!UI.chronDirty && !force) return;
  UI.chronDirty = false; UI.chronNew = 0; pill.classList.remove('show');
  const f = UI.cf;
  document.querySelectorAll('#cfilters button').forEach(b => { const k = b.dataset.f; b.classList.toggle('on', k === 'major' ? f.major : k === 'all' ? f.groups.size === CHRON_GROUPS.length : f.groups.has(k)); });
  document.querySelectorAll('#cviews button').forEach(b => b.classList.toggle('on', b.dataset.cv === (f.view || 'now')));
  $('#chronicle').classList.toggle('nowview', (f.view || 'now') === 'now');
  if ((f.view || 'now') === 'now') { list.innerHTML = headlinesHtml(); list.scrollTop = 0; UI._chKey = null; $('#cname').textContent = `${G.worldName} — Now`; return; }
  const src = f.annals ? G.annals : G.log, lim = f.annals ? 400 : 220;
  // incremental update: same view and filters as last time -> only prepend the new events (no full 220-entry rebuild)
  const key = [f.view, f.annals, f.major, f.civ, [...f.groups].sort().join(','), G.worldName, G.seed].join('|');
  if (!force && !f.annals && UI._chKey === key && UI._chLast != null && list.firstElementChild && list.firstElementChild.classList.contains('ev')) {
    const add = [];
    for (let k = src.length - 1; k >= 0 && src[k].id > UI._chLast && add.length < lim; k--) if (catOK(src[k])) add.push(evHtml(src[k]));
    if (src.length) UI._chLast = src[src.length - 1].id;
    if (add.length) { list.insertAdjacentHTML('afterbegin', add.join('')); let extra = list.children.length - lim; while (extra-- > 0) list.lastElementChild.remove(); }
    list.scrollTop = 0; return;
  }
  UI._chKey = key; UI._chLast = src.length ? src[src.length - 1].id : null;
  const out = []; let n = 0, era = null;
  for (let k = src.length - 1; k >= 0 && n < lim; k--) {
    const e = src[k]; if (!catOK(e)) continue; n++;
    if (f.annals) { const q = Math.floor((e.y - 1) / 25); if (q !== era) { era = q; out.push(`<div class="eh">Years ${q * 25 + 1}–${q * 25 + 25}</div>`); } }
    out.push(evHtml(e));
  }
  const civTxt = f.civ === -2 ? 'your Chosen People' : f.civ >= 0 && G.civs[f.civ] ? G.civs[f.civ].name : '';
  list.innerHTML = out.join('') || `<div class="empty">${G.log.length ? `No events match these filters${civTxt ? ' for ' + esc(civTxt) : ''}.` : 'History has yet to be written…'}</div>`;
  list.scrollTop = 0;
  $('#cname').textContent = f.annals ? `Annals of ${G.worldName}` : f.view === 'story' ? '👑 Your story' : `Chronicle of ${G.worldName}`;
}

// ---------------- legend ----------------
const SVG = (w, body) => `<svg width="${w}" height="18" viewBox="0 0 ${w} 18">${body}</svg>`;
const SYM = {
  wall: SVG(18, '<line x1="1" y1="11" x2="17" y2="11" stroke="#3b3630" stroke-width="5"/><line x1="1" y1="10" x2="17" y2="10" stroke="#8e8a80" stroke-width="3.5"/><line x1="1" y1="9" x2="17" y2="9" stroke="#c2bcae" stroke-width="1.4" stroke-dasharray="2 1.6"/><rect x="6" y="5" width="6" height="7" fill="#8e8a80" stroke="#3b3630" stroke-width="1"/>'),
  fort: SVG(18, '<rect x="3" y="7" width="12" height="7" fill="#a49c8a" stroke="#3b3630"/><rect x="6" y="3" width="6" height="11" fill="#bdb5a0" stroke="#3b3630"/><line x1="11" y1="3" x2="11" y2="0" stroke="#3b3630"/>'),
  village: SVG(18, '<rect x="7" y="7" width="4" height="4" fill="#c9a34a"/>'),
  town: SVG(18, '<circle cx="9" cy="9" r="5.5" fill="#c9a34a" stroke="#111" stroke-width="1.3"/>'),
  city: SVG(18, '<circle cx="9" cy="9" r="7" fill="#c9a34a" stroke="#111" stroke-width="1.3"/><circle cx="9" cy="9" r="3" fill="#fff"/>'),
  capital: SVG(18, '<path d="M9 1.5l2 5h5l-4 3.2 1.6 5.3L9 12l-4.6 3 1.6-5.3-4-3.2h5z" fill="#ffd84a" stroke="#000" stroke-width=".8"/>'),
  walls: SVG(18, '<circle cx="9" cy="9" r="5" fill="#c9a34a" stroke="#111" stroke-width="1.2"/><circle cx="9" cy="9" r="7.6" fill="none" stroke="#333" stroke-width="1"/>'),
  chosen: SVG(18, '<circle cx="9" cy="9" r="4.5" fill="#c9a34a" stroke="#111"/><circle cx="9" cy="9" r="7.8" fill="none" stroke="#ffe278" stroke-width="1.2" stroke-dasharray="2 2"/>'),
  army: SVG(18, '<path d="M3.5 2.5h11v7q-1 4.5-5.5 6.5-4.5-2-5.5-6.5z" fill="#c9a34a" stroke="#111" stroke-width="1.3"/><path d="M6.5 5l5 6M11.5 5l-5 6" stroke="#fff" stroke-width="1.6"/>'),
  retreat: SVG(18, '<path d="M3.5 2.5h11v7q-1 4.5-5.5 6.5-4.5-2-5.5-6.5z" fill="#c9a34a" stroke="#111" stroke-width="1.3"/><path d="M6 8h6" stroke="rgba(255,255,255,.6)" stroke-width="1.6"/>'),
  horde: SVG(18, '<path d="M3.5 2.5h11v7q-1 4.5-5.5 6.5-4.5-2-5.5-6.5z" fill="#8a6a3a" stroke="#ff3b2f" stroke-width="2"/><path d="M6.5 5l5 6M11.5 5l-5 6" stroke="#fff" stroke-width="1.6"/>'),
  blessed: SVG(18, '<circle cx="9" cy="9" r="8.5" fill="rgba(255,215,90,.35)"/><path d="M4.5 3.5h9v6q-1 3.5-4.5 5.5-3.5-2-4.5-5.5z" fill="#c9a34a" stroke="#111" stroke-width="1.2"/>'),
  fleet: SVG(18, '<path d="M2 11h14l-3 4H5z" fill="#5b3a1e"/><path d="M9 2l6 8H9z" fill="#c9a34a"/>'),
  ship: SVG(18, '<path d="M3 11h12l-3 3.5H6z" fill="#7a5530"/><path d="M9 3l5 7H9z" fill="#f2ecdc"/>'),
  caravan: SVG(18, '<rect x="4" y="5.5" width="10" height="7" fill="#e8c66a" stroke="#3a2a10"/>'),
  food: SVG(18, '<rect x="4" y="5.5" width="10" height="7" fill="#9fd86a" stroke="#3a2a10"/>'),
  settler: SVG(18, '<path d="M3.5 13.5L9 4l5.5 9.5z" fill="#fff" stroke="#c9a34a" stroke-width="2"/>'),
  migrant: SVG(18, '<circle cx="5" cy="9" r="2" fill="#dcdce6"/><circle cx="9" cy="11" r="2" fill="#dcdce6"/><circle cx="13" cy="9" r="2" fill="#dcdce6"/>'),
  refugee: SVG(18, '<circle cx="5" cy="9" r="2" fill="#ffbe96"/><circle cx="9" cy="11" r="2" fill="#ffbe96"/><circle cx="13" cy="9" r="2" fill="#ffbe96"/>'),
  ruins: SVG(18, '<rect x="3" y="7" width="3" height="6" fill="#7a7066" stroke="#2a2420"/><rect x="11" y="4" width="3" height="9" fill="#7a7066" stroke="#2a2420"/><rect x="6" y="11" width="7" height="2.5" fill="#7a7066"/>'),
  border: SVG(26, '<rect x="1" y="3" width="24" height="12" fill="rgba(201,163,74,.35)"/><path d="M1 3h24" stroke="#8c7034" stroke-width="2"/>'),
  province: SVG(26, '<path d="M13 1v16" stroke="#8c7034" stroke-width="1.5" stroke-dasharray="2 2"/>'),
  front: SVG(26, '<path d="M1 9h24" stroke="#ff2d23" stroke-width="3"/>'),
  route: SVG(26, '<path d="M1 12q12-8 24 0" fill="none" stroke="#ffd66e" stroke-width="2" stroke-dasharray="4 3"/>'),
  pin: SVG(18, '<path d="M9 17q-6-6-6-10a6 6 0 0 1 12 0q0 4-6 10z" fill="#e0605a" stroke="#111"/><circle cx="9" cy="7" r="3" fill="#fff"/>'),
  ping: SVG(18, '<circle cx="9" cy="9" r="7" fill="none" stroke="#ffe28a" stroke-width="1.5"/><circle cx="9" cy="9" r="3" fill="#ffe28a"/>'),
};
const BADGE_HTML = (e, col) => `<span class="lbadge" style="background:${col}">${e}</span>`;
function sw(col, label, title) { return `<div class="li" ${title ? `title="${esc(title)}"` : ''}><span class="sw" style="background:${col}"></span>${label}</div>`; }
function grad(stops, l, r, title) { return `<div class="lg" title="${esc(title || '')}"><span class="gr" style="background:linear-gradient(90deg,${stops.join(',')})"></span><div class="glab"><span>${l}</span><span>${r}</span></div></div>`; }
function initLegend() {
  const lg = $('#legend');
  lg.querySelector('#lclose').onclick = () => toggleLegend(false);
  lg.querySelector('#lsym').onclick = () => { UI.legendSym = !UI.legendSym; renderLegend(true); };
  lg.classList.toggle('hide', !UI.legend);
}
function toggleLegend(v) { UI.legend = v ?? !UI.legend; $('#legend').classList.toggle('hide', !UI.legend); $('#btnLegend').classList.toggle('on', UI.legend); if (UI.legend) renderLegend(true); }
function legendMode() {
  const m = R.mode; const rgb = c => rgbStr(c);
  if (m === 'political') {
    const al = alive().filter(c => !c.horde).sort((a, b) => b.st.land - a.st.land);
    return `<p>Each nation’s territory in its own colour. Click a territory for details.</p>${al.slice(0, 8).map(c => `<div class="li click" data-act="civ:${c.id}" title="${esc(c.name)} — ${fmt(c.st.pop)} people, ${c.st.cities} cities"><span class="sw" style="background:${c.colorStr}"></span>${esc(c.name)}</div>`).join('')}${al.length > 8 ? `<div class="li dim">+ ${al.length - 8} more nations</div>` : ''}
    <div class="li">${SYM.border} National border</div><div class="li">${SYM.province} Province of a city</div><div class="li">${SYM.front} War front (nations at war)</div><div class="li" title="An enemy army that comes near a fort must storm it before it can march on.">${SYM.fort} Forts: must be stormed</div><div class="li">${SYM.route} Trade routes (zoom in)</div>`;
  }
  if (m === 'terrain') {
    const seen = new Set(); const items = [];
    for (const b of BIO) { if (!b || seen.has(b.name)) continue; seen.add(b.name); items.push(sw(rgb(b.color), b.name, b.water ? 'Water' : `Base food ${b.food ?? ''}`)); }
    return `<p>The land itself. Borders are thin lines in the owner’s colour.</p><div class="cols">${items.join('')}</div><div class="li">${SVG(26, '<path d="M1 12q6-8 12-2t12-4" fill="none" stroke="#3c7cb8" stroke-width="2.4"/>')} River (fertile banks)</div>`;
  }
  if (m === 'religion') {
    const rs = G.religions.filter(r => r.cities > 0).sort((a, b) => b.followers - a.followers);
    return `<p>The faith followed in each city’s province.</p>${rs.slice(0, 10).map(r => sw(rgb(r.color), `${esc(r.name)} <small>${fmt(r.followers)}</small>`, `${r.cities} cities · founded ${r.year}`)).join('')}${sw('#969696', 'Folk beliefs / ancestral spirits')}`;
  }
  if (m === 'gods') {
    const r = G.gods && G.gods.rival;
    return `<p>Which god each city’s faith serves. Brighter: the gods’ own peoples.</p>${sw('rgb(255,200,70)', '✨ Follows your faith')}${r ? sw('rgb(150,80,230)', `👁️ Follows ${esc(r.name)}’s faith`) : ''}${sw('#969696', 'Another faith, or none')}${r ? `<div class="li"><span style="color:#ffe278">◌</span> Gold rings: your people</div><div class="li"><span style="color:#b47cff">◌</span> Violet rings 👁️: rival’s people</div><div class="li">👁️ Violet pulse: rival just acted</div>` : ''}<div class="li dim">Faith spreads from city to city. 🕯️ Prophet sends missionaries.</div>`;
  }
  if (m === 'economy') {
    return `<p>How much food each tile can yield. Gold lines are trade routes; thicker means more trade. Icons mark resources.</p>${grad(['hsl(10,70%,38%)', 'hsl(65,70%,41%)', 'hsl(120,70%,45%)'], 'barren', 'rich farmland', 'Tile food yield')}
    <div class="li">${SYM.route} Trade route (animated)</div><div class="li">${SYM.caravan} Caravan with goods</div><div class="li">${SYM.food} Caravan carrying food</div>
    <div class="resl">${RES.filter((r, i) => resShown(i)).map(r => `<span title="${esc(r.name)}">${r.icon}</span>`).join('')}</div>
    <div class="lsub">Works (bigger icon = higher level)</div><div class="cols">${Object.values(WORKS).filter(w => w.good !== 'oil' || oilKnown()).map(w => `<div class="li"><span style="font-size:15px">${w.icon}</span><span>${w.n}</span></div>`).join('')}</div>
    <p class="dim">Prices and treasuries: the 💰 Market tab.</p>`;
  }
  if (m === 'food') {
    return `<p>Can each city feed its people? Click a city to see its harvest and granary.</p>${sw('rgb(70,190,80)', 'Surplus — growing')}${sw('rgb(225,200,70)', 'Barely fed')}${sw('rgb(235,120,40)', 'Deficit — eating its stores')}${sw('rgb(200,40,40)', 'Famine — people starving')}<div class="li">${BADGE_HTML('🥀', '#c77d2e')} Famine badge on the city</div>`;
  }
  if (m === 'stability') {
    return `<p>How content each city is. Below 20, cities may revolt and secede.</p>${grad([0, 25, 50, 75, 100].map(s => rgb(STAB_COL(s))), '0 revolt', '100 content', 'Stability')}<div class="li">${BADGE_HTML('🔥', '#b33f2a')} Unrest (stability under 20)</div>`;
  }
  if (m === 'diplomacy') {
    const s = diploSel(); const sc = s >= 0 ? G.civs[s] : null;
    return `<p>${sc ? `Relations of <b style="color:${sc.colorStr}">${esc(sc.name)}</b> with every other nation.` : 'Select a nation (or choose your Chosen People) to see its friends and foes.'}</p>${sw('rgb(255,215,90)', 'Selected nation')}${sw('rgb(60,200,255)', 'Ally')}${grad(['hsl(0,75%,45%)', 'hsl(60,75%,45%)', 'hsl(120,75%,45%)'], 'hostile', 'friendly', 'Opinion')}${sw('rgb(230,40,40)', 'At war')}${sw('rgb(120,120,120)', 'Not yet met')}`;
  }
  return '';
}
function legendSymbols() {
  const row = (ic, t, ti) => `<div class="li" ${ti ? `title="${esc(ti)}"` : ''}>${ic}<span>${t}</span></div>`;
  return `<div class="lsub">Settlements</div><div class="cols">
  ${row(SYM.village, 'Village')}${row(SYM.town, 'Town')}${row(SYM.city, 'City (white core)')}${row(SYM.capital, 'Capital')}${row(SYM.chosen, 'Your Chosen People')}</div>
  <div class="lsub">Defence rank <small>(walls, army base, Fortify; size caps it)</small></div><div class="cols">
  ${DEF_TIERS.slice(1).map((T, i) => row(SVG(18, `<circle cx="9" cy="9" r="4.5" fill="#888" stroke="#111"/><circle cx="9" cy="9" r="7" fill="none" stroke="#111" stroke-width="${2.6 + i * 0.5}"/><circle cx="9" cy="9" r="7" fill="none" stroke="${T.c}" stroke-width="${1.3 + i * 0.45}"/>`), T.n, ['1 point: any walls', '2 points: e.g. level-3 walls (needs a Village)', '3 points: e.g. level-3 walls and an army base (needs a Town)', '4 points (needs a City)', '5 points: fortress walls, an army base and Fortify (needs a Great City)'][i])).join('')}${row(SVG(18, '<circle cx="9" cy="9" r="7" fill="none" stroke="#f4c542" stroke-width="1.2" stroke-dasharray="3 2"/>'), 'Fortified (dashed ring)')}</div>
  <div class="lsub">Beside a city</div><div class="cols">
  ${row('<span style="font-size:15px">⛺</span>', 'War camp / barracks')}${row('<span style="font-size:15px">🏯</span>', 'Army base')}${row('<span style="font-size:15px">🕍</span>', 'Sanctuary')}${row('<span style="font-size:15px">⛩️</span>', 'Your shrine', 'Draws the cities within 9 tiles to your faith')}</div>
  <div class="lsub">Status badges</div><div class="cols">
  ${row(BADGE_HTML('⚔️', '#c0392b'), 'Under siege')}${row(BADGE_HTML('☠️', '#6a8f2a'), 'Plague')}${row(BADGE_HTML('🥀', '#c77d2e'), 'Famine')}${row(BADGE_HTML('🔥', '#b33f2a'), 'Unrest')}</div>
  <div class="lsub">Armies & movement</div><div class="cols">
  ${row(SYM.army, 'Army (size = soldiers)', 'The number above an army is its soldiers. Hover it for morale, supply and war aim.')}${row(SYM.retreat, 'Retreating army')}${row(SYM.horde, 'Barbarian horde')}${row(SYM.blessed, 'Blessed arms')}${row(SYM.fleet, 'Fleet at sea')}${row(SYM.ship, 'Merchant / settler ship')}${row(SYM.caravan, 'Caravan')}${row(SYM.food, 'Food caravan')}${row(SYM.settler, 'Settlers')}${row(SYM.migrant, 'Migrants')}${row(SYM.refugee, 'Refugees (famine/war)')}${row(SYM.ruins, 'Ruins')}</div>
  <div class="lsub">Lines & markers</div><div class="cols">
  ${row(SYM.front, 'War front')}${row(SYM.route, 'Trade route')}${row(SYM.pin, 'Recent major event', 'Pins mark major events of the last 15 years. Hover for details, click to inspect. P toggles them.')}${row(SYM.ping, 'Located event')}</div>`;
}
function renderLegend(force) {
  if (!UI.legend || !G) return;
  const now = performance.now(); if (!force && now - (UI._lgT || 0) < 2500) return; UI._lgT = now;
  const m = MODES.find(x => x[0] === R.mode) || MODES[0];
  $('#lmode').textContent = `${m[1]} ${m[2]}`;
  $('#lsym').classList.toggle('on', UI.legendSym);
  $('#lsym').textContent = UI.legendSym ? 'Hide symbols' : 'Map symbols';
  $('#lbody').innerHTML = legendMode() + (UI.legendSym ? legendSymbols() : '');
}

// ---------------- top bar ----------------
function updateTop() {
  const season = ['Winter', 'Winter', 'Spring', 'Spring', 'Spring', 'Summer', 'Summer', 'Summer', 'Autumn', 'Autumn', 'Autumn', 'Winter'][G.month];
  $('#dYear').textContent = `Year ${G.year}`;
  $('#dSeason').textContent = season;
  const al = alive();
  const pop = al.reduce((s, c) => s + c.st.pop, 0);
  const maxEra = al.reduce((m, c) => Math.max(m, c.era), 0);
  const pat = G.patron >= 0 && G.civs[G.patron]?.alive ? G.civs[G.patron] : null;
  $('#wstats').innerHTML = beliefPill() + `${pat ? `<span class="pat" data-act="tab:god" title="Your Chosen People — rank by prestige">👑 ${esc(pat.adj)} #${patronRank(pat)}</span>` : ''}<span title="World population">👥 ${fmt(pop)}</span><span title="Living nations">🏛️ ${al.filter(c => !c.horde).length}</span><span title="Settlements">🏘️ ${G.cities.length}</span><span title="Active wars" class="${G.wars.length ? 'hot' : ''}">⚔️ ${G.wars.length}</span><span title="Most advanced era">${ERA_ICON[maxEra]} ${ERAS[maxEra]}</span>`;
  // effective speed: when the simulation cannot keep up, say so instead of silently lagging
  const tgt = SPEEDS[UI.speed] / 12, eff = UI.effTPS / 12;
  const es = $('#effSpd');
  if (UI.speed === 0 || UI.modal) { es.textContent = 'paused'; es.className = ''; }
  else { es.textContent = `${eff < 1 ? eff.toFixed(1) : Math.round(eff)} yr/s`; es.className = eff < tgt * 0.75 ? 'slow' : ''; es.title = eff < tgt * 0.75 ? `The simulation is running at ${Math.round(eff / tgt * 100)}% of the selected speed to keep the display smooth.` : 'Simulated years per second'; }
}

// ---------------- game loop ----------------
let _last = performance.now(), _acc = 0, _mmT = 0, _tpsN = 0, _tpsT = performance.now();
UI._tickMs = 3; UI._yearMs = 8;
// The frame loop must never die: an error anywhere in one frame used to stop the game for good (a 'freeze').
// Now the next frame is always scheduled, the error is logged, and the player is told once.
function loop(now) {
  requestAnimationFrame(loop);
  try { frame(now); } catch (e) { reportError(e, 'frame'); }
}
function reportError(e, where) {
  UI.errN = (UI.errN || 0) + 1; console.error(`[${where}]`, e);
  (UI.errLog = UI.errLog || []).push(`${G ? 'Year ' + G.year : ''} · ${where}: ${e && e.message} | ${String(e && e.stack || '').split('\n').slice(1, 3).join(' ').trim()}`); if (UI.errLog.length > 20) UI.errLog.shift();
  if (!UI._errToastT || performance.now() - UI._errToastT > 60000) { UI._errToastT = performance.now(); try { toast('⚠️ Something went wrong, but the world keeps turning. (Details in the browser console.)'); } catch (_) { } }
}
function frame(now) {
  const dt = Math.min(0.1, (now - _last) / 1000); _last = now;
  // adaptive resolution: on high-DPI screens, if frames stay slow (>30 ms) for ~2 s, render at standard resolution
  UI._ft = (UI._ft || 16) * 0.95 + (now - (UI._pn || now)) * 0.05; UI._pn = now;
  if (G && (window.devicePixelRatio || 1) > 1.01 && !R.dprMax) { if (UI._ft > 30) { if ((UI._slowT = (UI._slowT || 0) + dt) > 2) { R.dprMax = 1; resizeRender(); toast('Running at standard resolution to keep the map smooth.'); } } else UI._slowT = 0; }
  if (G && terrainCanvas) {
    R._busy = now - (UI._busyT || -1e9) < 350 || !!R.fly;
    if (UI.speed > 0 && !UI.modal) {
      _acc += dt * SPEEDS[UI.speed]; const t0 = performance.now();
      // adaptive budget: the simulation gets at most this many ms per frame, so the map stays responsive
      // while the player drags, zooms or clicks, the map comes first: the simulation takes a smaller slice
      const budget = R._busy ? 4 : UI.speed >= 5 ? 22 : UI.speed >= 4 ? 16 : 11;
      // predictive: don't start a tick that would blow the frame budget (the year-end tick is the heaviest)
      let ran = 0;
      while (_acc >= 1) {
        const el = performance.now() - t0, exp = G.month === 11 ? Math.max(UI._tickMs, UI._yearMs) : UI._tickMs;
        if (ran && el + exp > budget) { _acc = Math.min(_acc, 0.99); break; }
        const a = performance.now(), yr = G.month === 11; try { simTick(); } catch (e) { reportError(e, 'simulation'); } const d = performance.now() - a;
        if (yr) UI._yearMs = UI._yearMs * 0.7 + d * 0.3; else UI._tickMs = UI._tickMs * 0.9 + d * 0.1;
        _acc -= 1; _tpsN++; ran++;
        if (performance.now() - t0 > budget) { _acc = Math.min(_acc, 0.99); break; }
      }
      R.alpha = _acc;
    } else R.alpha = 1;
    if (now - _tpsT > 1000) { UI.effTPS = _tpsN * 1000 / (now - _tpsT); _tpsN = 0; _tpsT = now; }
    panKeys(dt);
    if (UI._hoverE) { const he = UI._hoverE; UI._hoverE = null; hover(he); } // at most once a frame
    if (UI.chronCam && UI.camQ.length && now > UI.camHold) { let bi = 0; UI.camQ.forEach((q, i) => { if (camScore(q) >= camScore(UI.camQ[bi])) bi = i; }); const e = UI.camQ.splice(bi, 1)[0]; if (window.G3 && G3.on && G3.cine) { G3.cine(e); UI.camHold = now + 7500; } else { flyTo(e.x + 0.5, e.yy + 0.5, 9); UI.camHold = now + 4500; } pingAt(e.x, e.yy, e.text, CAT[e.cat].c); }
    const _dw0 = performance.now(); drawWorld(dt); const _dw = performance.now() - _dw0;
    if (now - _mmT > 400) { _mmT = now; if (!document.body.classList.contains('nopanels')) drawMinimap($('#minimap')); updateTop(); updateAfford(); if (typeof prayerAfford === 'function') prayerAfford(); gfxWatchdog(now); }
    if (UI.toastQ.length && now - UI.toastT > 1400) { const e = UI.toastQ.shift(); UI.toastT = now; toast(esc(e.text), e.cat, e); }
    renderPanel(false); if (UI.chronDirty && now - (UI._chT || 0) > ((UI.cf.view || 'now') === 'now' ? 2500 : 500)) { UI._chT = now; renderChronicle(); }
    renderLegend(false);
    if (UI.perf) perfSample(now, _dw);
  }
}
// Performance readout (` key): what each frame costs on this machine, so lag can be reported in numbers.
function perfSample(now, drawMs) {
  const P = UI._perf || (UI._perf = { fr: [], d: [], s: [], t: 0, last: now, simLast: UI._simSum || 0 });
  P.fr.push(now - P.last); P.last = now; P.d.push(drawMs);
  if (P.fr.length > 240) { P.fr.shift(); P.d.shift(); }
  if (now - P.t < 500) return; P.t = now;
  const avg = a => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length);
  const el = document.getElementById('perfBox') || (() => { const d = document.createElement('div'); d.id = 'perfBox'; document.body.appendChild(d); return d; })();
  const fps = 1000 / avg(P.fr), worst = Math.max(...P.fr.slice(-120));
  const n = G.units.filter(u => !u.dead).length;
  el.innerHTML = `<b>${fps.toFixed(0)} fps</b> · worst ${worst.toFixed(0)} ms<br>drawing ${avg(P.d).toFixed(1)} ms · sim ${(UI._tickMs || 0).toFixed(1)} ms/month, ${(UI._yearMs || 0).toFixed(0)} ms/year-end<br>${R.W}×${R.H} at ${R.dpr}× · zoom ${R.cam.z.toFixed(1)} · ${n} moving things · ${G.cities.length} towns`;
}
function togglePerf() { UI.perf = !UI.perf; const el = document.getElementById('perfBox'); if (el) el.style.display = UI.perf ? '' : 'none'; if (UI.perf) { UI._perf = null; toast('📊 Performance readout on (press ` again to hide). If the game lags, a screenshot of these numbers tells me where.'); } }

// Map bustle: the simulation is the same at every setting; only how much of the traffic is drawn changes.
const BUSTLE = { calm: { car: 4, mig: 220, pins: 12, pinY: 8, name: 'Calm' }, normal: { car: 2, mig: 80, pins: 24, pinY: 12, name: 'Normal' }, busy: { car: 1, mig: 0, pins: 36, pinY: 15, name: 'Busy' } };
function setBustle(b) {
  UI.bustle = BUSTLE[b] ? b : 'calm'; try { localStorage.setItem('genesis.bustle', UI.bustle); } catch (e) { }
  const el = $('#btnBustle'); if (el) { el.classList.toggle('on', UI.bustle !== 'calm'); el.title = `Map bustle: ${BUSTLE[UI.bustle].name}. How many caravans, migrants and event pins are drawn; the world itself is the same (B)`; }
  if (R) R.pinT = 0;
}
function cycleBustle() { const o = ['calm', 'normal', 'busy']; setBustle(o[(o.indexOf(UI.bustle) + 1) % 3]); toast(`👥 Map bustle: <b>${BUSTLE[UI.bustle].name}</b>${UI.bustle === 'calm' ? ' — only some caravans, big refugee columns and the most recent events are drawn' : UI.bustle === 'busy' ? ' — every caravan, migrant and event pin' : ''}.`); }
