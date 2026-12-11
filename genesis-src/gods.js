'use strict';
// ============================================================
//  THE GODS — the Champion's War
// ============================================================
// Two gods share the world: you (0) and the rival (1). Each champions a Chosen People and has a faith.
// Belief, which pays for miracles, comes from the people who follow your faith and from the size of
// your Chosen People. Faith spreads city by city through the religion simulation: neighbours, trade,
// temples, conquest, and the missionaries a god sends. Helping a nation does not buy it.
// A contest has a goal: Dominion (your faith followed by most of the world) or Empire (your people
// rule a large share of its cities). The rival wins if it gets there first; you lose if your people
// fall and no nation keeps your faith.

const POWER_COST = {
  rally: 6, march: 15, blessArms: 45, meteor: 90, volcano: 80, quake: 60, plague: 70, drought: 50, fire: 25, flood: 60, smite: 60, strikeArmy: 30, horde: 70,
  harvest: 25, heal: 25, prophet: 60, golden: 70, enlighten: 60, gold: 30, vein: 40, favor: 35, seed: 50, revolt: 45, assassinate: 50, war: 30, peace: 40, ally: 35, discord: 25,
  longlife: 30, ward: 40, submit: 60, fortify: 35, barracks: 30, outpost: 35, sanctuary: 80, nuke: 220, callArms: 40, shrine: 50,
};
const BRUSH_COST = 0.4; // per brush dab while painting
const HARM_POWERS = new Set(['meteor', 'volcano', 'quake', 'plague', 'drought', 'fire', 'flood', 'smite', 'strikeArmy', 'horde', 'assassinate', 'revolt', 'discord', 'nuke']);
// what a ward turns aside when the rival aims it at a warded nation
const WARD_BLOCKS = new Set(['meteor', 'volcano', 'quake', 'plague', 'drought', 'fire', 'flood', 'smite', 'assassinate', 'revolt', 'discord', 'war', 'prophet']);

const GOD_PERS = {
  wrathful: { n: 'Wrathful', ep: 'the Wrathful', icon: '🔥', d: 'Strikes your people and your faithful with plague, fire and ruin.' },
  trickster: { n: 'Trickster', ep: 'the Deceiver', icon: '🎭', d: 'Turns your neighbours against you, kills your kings and lights revolts in your cities.' },
  benevolent: { n: 'Benevolent', ep: 'the Gentle', icon: '🌿', d: 'Out-preaches you: sends missionaries into your lands and answers the prayers you ignore.' },
  cunning: { n: 'Cunning', ep: 'the Schemer', icon: '♟️', d: 'Raises its own people into a superpower, then sends it against yours.' },
};
const GOALS = {
  dominion: { n: 'Dominion', icon: '🕯️', target: 0.6, d: 'your faith is followed by 60% of the world’s people' },
  empire: { n: 'Empire', icon: '👑', target: 0.35, d: 'your Chosen People rule 35% of the world’s cities' },
  none: { n: 'Free play', icon: '🌍', target: 1, d: 'no goal — play as you like' },
};
const RIVAL_NAMES = ['Morthaal', 'Vexis', 'Ozrahn', 'Nyxor', 'Ulgreth', 'Zarim', 'Sethra', 'Azhul', 'Ithrak', 'Velkor', 'Sarneth', 'Qorvath'];
const YOU = 0, RIVAL = 1;
const MISSION_YEARS = 12, MISSION_R = 9, WARD_YEARS = 12, FERVOR_YEARS = 15;
const ASC_YEARS = 80, ASC_FROM = 220; // hold the goal 80 years, counting from year 220 at the earliest: no win before year 300
const RECKONING = 800; // if no god has won by then, the one nearer its goal wins
const RIVAL_EDGE = 1.3; // Normal: the rival earns a little more belief than you: left alone, it wins
// Rival strength, chosen on the new-world screen: how much belief the rival earns (edge) and how long it waits between acts (pace)
const DIFFICULTY = {
  easy: { n: 'Easy', icon: '🌱', s: 'the rival earns as much belief as you and acts less often', edge: 1.0, pace: 1.4 },
  normal: { n: 'Normal', icon: '⚖️', s: 'the rival earns 30% more belief than you', edge: RIVAL_EDGE, pace: 1 },
  hard: { n: 'Hard', icon: '💀', s: 'the rival earns 60% more belief and acts more often', edge: 1.6, pace: 0.75 },
};
const diffOf = () => DIFFICULTY[G && G.gods && G.gods.diff] || DIFFICULTY.normal;
const EARLY_FLOOR = 14; // before year INCOME_RAMP_Y your belief income is at least this: enough for a prophet every few years
// Belief (cleanup round): it fills to BELIEF_CAP. Income above SOFT_INC a year counts at half, so a late-game god
// is strong but cannot refill its whole store every few years. Your faith's share pays up to FAITH_INC; the rest of
// what it used to pay now comes as a tithe: nations whose state faith is yours give a little of their gold.
const BELIEF_CAP = 600, SOFT_INC = 45, FAITH_INC = 42, TITHE_RATE = 0.03, TITHE_K = 0.47, TITHE_MAX = 30;
function softIncome(raw) { return raw <= SOFT_INC ? raw : SOFT_INC + (raw - SOFT_INC) * 0.5; }
// every nation whose state faith belongs to god g pays TITHE_RATE of last year's gold income; the god receives
// belief on a square-root curve (rich faithful nations matter, but a single giant cannot buy everything)
function tithesYear(g) {
  let gold = 0; const by = [];
  for (const c of alive()) {
    if (c.horde || civGod(c) !== g || !c.ledPrev) continue;
    let inc = 0; for (const k in c.ledPrev.in) inc += c.ledPrev.in[k] || 0;
    const t = Math.min(inc * TITHE_RATE, Math.max(0, c.treasury) * 0.2); if (!(t > 1)) continue;
    spend(c, 'tithe', t); gold += t; by.push([c.id, t]);
  }
  const ts = G.gods.titheBy || (G.gods.titheBy = [[], []]); ts[g] = by.sort((a, b) => b[1] - a[1]).slice(0, 5); (G.gods.titheGold || (G.gods.titheGold = [0, 0]))[g] = gold;
  return Math.min(TITHE_MAX, TITHE_K * Math.sqrt(gold));
}
const SCRIPTURE = [ // Holy Scripture: bought once per tier; your faith's pull on every city grows
  { n: 'Holy Scripture', cost: 80, m: 1.25, d: 'Your teachings are written down: your faith spreads 25% faster.' },
  { n: 'Illuminated Gospels', cost: 150, m: 1.5, d: 'Copies spread to every temple: your faith spreads 50% faster.' },
  { n: 'Canon of the Faith', cost: 250, m: 1.8, d: 'A settled canon, taught in every school: your faith spreads 80% faster.' },
];
const SHRINE_R = 9, SHRINE_EVERY = 4; // a shrine preaches to cities within 9 tiles, one attempt every 4 years
const CRADLE_Y = 60; // the Cradle years: no nation may make war on a god's Chosen People
const EMPIRE_RECHOOSE_Y = 100; // Empire: lose your people before this year and you choose again; after it, you lose
const INCOME_RAMP_Y = 150; // the faith and people parts of belief grow from a quarter to full by this year
const PRAYER_YEARS = 5; // a prayer waits this many game years for an answer

// ---------------- the ages ----------------
// In a contest the great powers unlock with the ages, for both gods. Sandbox and free play have them all.
const AGES = [
  { y: 0, n: 'Age of Dawn', icon: '🌅', d: 'The gods can only nurture. Choose a people, found a faith, bless and heal.', k: ['chosen', 'prophet', 'ward', 'harvest', 'heal', 'favor', 'gold', 'vein', 'longlife', 'march', 'rally', 'callArms', 'shrine', 'blessArms', 'fortify', 'barracks', 'outpost', 'forest', 'bloom'] },
  { y: 60, n: 'Age of Kings', icon: '👑', d: 'The gods meddle in the affairs of kings. The Cradle years are over: your people can be attacked.', k: ['golden', 'enlighten', 'sanctuary', 'submit', 'raise', 'ally', 'peace', 'war', 'discord', 'revolt', 'strikeArmy', 'fire', 'drought'] },
  { y: 150, n: 'Age of Wrath', icon: '⚡', d: 'The gods may strike cities and kings directly.', k: ['smite', 'plague', 'flood', 'quake', 'assassinate', 'seed', 'desert', 'lower'] },
  { y: 300, n: 'Age of Ruin', icon: '☄️', d: 'The great catastrophes are unleashed.', k: ['meteor', 'volcano', 'horde', 'nuke'] },
];
const UNLOCK_Y = {}; for (const a of AGES) for (const k of a.k) UNLOCK_Y[k] = a.y;
const locksOn = () => !!(typeof G !== 'undefined' && G && G.gods && !G.gods.sandbox && G.gods.goal !== 'none' && !G.gods.outcome);
function unlockYear(k) { return locksOn() ? (UNLOCK_Y[k] || 0) : 0; }
function isLocked(k) { return !!G && G.year < unlockYear(k); }
function ageOf(y) { let i = 0; for (let k = 0; k < AGES.length; k++) if (y >= AGES[k].y) i = k; return AGES[i]; }
const powerLabel = k => (typeof POWER_NAME !== 'undefined' && POWER_NAME[k]) || (k === 'chosen' ? 'Choose Your People' : k);
// a god's Chosen People (either god's): they grow faster and hold together better
function isChosen(id) { return !!(G && G.gods && id >= 0 && (id === G.patron || (G.gods.rival && !G.gods.rival.gone && G.gods.rival.chosen === id))); }
// the Cradle years: no one may declare war on a god's Chosen People
function inCradle(id) { return !!(G && G.gods && G.gods.goal !== 'none' && !G.gods.sandbox && G.year < CRADLE_Y && isChosen(id)); }
const incomeRamp = () => G.gods.sandbox || G.gods.goal === 'none' ? 1 : clamp(0.25 + 0.75 * G.year / INCOME_RAMP_Y, 0.25, 1);

// ---------------- state ----------------
function ensureGods() {
  if (!G) return;
  if (!G.gods) {
    const o = G.opts || {};
    let pers = o.rival || 'random';
    if (pers === 'random') pers = pick(Object.keys(GOD_PERS));
    const sandbox = !!o.sandbox;
    G.gods = {
      v: 2, sandbox, diff: DIFFICULTY[o.difficulty] ? o.difficulty : 'normal', scripture: 0, shrines: [], goal: sandbox ? 'none' : (o.goal && GOALS[o.goal] ? o.goal : 'dominion'),
      belief: 150, income: 6, inc: [6, 0, 0],
      rival: pers === 'none' ? null : { pers, name: pick(RIVAL_NAMES), belief: 150, income: 3, chosen: -1, next: 4, acts: [], answered: 0, desperateY: -99, gone: false },
      prayers: [], autoPray: false, lastPrayY: 0, answered: 0, ignored: 0, stolen: 0, age: 0, rwarn: 0, warsSeen: [], reckWarn: false,
      share: [0, 0], cshare: [0, 0], missions: [], wards: {}, outcome: null, choosing: false, asc: [-1, -1],
    };
  }
  const gs = G.gods;
  if (!gs.v) { // a save from the devotion era: keep the gods, drop the goal
    gs.v = 2; gs.goal = 'none'; gs.missions = []; gs.wards = {}; gs.outcome = null; gs.choosing = false; gs.cshare = [0, 0]; gs.inc = [6, 0, 0, 0];
    if (gs.rival) { gs.rival.desperateY = -99; gs.rival.gone = false; }
  }
  if (!gs.missions) gs.missions = [];
  if (!gs.wards) gs.wards = {};
  // Ages of the Gods: prayers wait in a tray (older saves had a single prayer)
  if (!gs.omens) gs.omens = [];
  if (!gs.diff) gs.diff = 'normal';
  if (gs.scripture == null) gs.scripture = 0;
  if (!gs.shrines) gs.shrines = [];
  if (!gs.prayers) { gs.prayers = []; if (gs.prayer) { gs.prayer.until = G.year + PRAYER_YEARS; delete gs.prayer.left; gs.prayers.push(gs.prayer); } delete gs.prayer; }
  if (gs.age == null) { gs.age = AGES.indexOf(ageOf(G.year)); gs.rwarn = 0; gs.warsSeen = []; }
}
const rivalOn = () => !!(G.gods && G.gods.rival && !G.gods.rival.gone);
const inContest = () => !!(G.gods && G.gods.goal !== 'none' && !G.gods.outcome);
function godName(g) { return g === YOU ? 'you' : G.gods.rival ? `${G.gods.rival.name} ${GOD_PERS[G.gods.rival.pers].ep}` : 'another god'; }
function godShort(g) { return g === YOU ? 'you' : G.gods.rival ? G.gods.rival.name : 'another god'; }
// missionaries cost more for every mission you already have abroad
function activeMissions(g) { return G.gods && mainFaith(g) >= 0 ? G.gods.missions.filter(m => m.g === g && m.until > G.year).length : 0; }
// a share as a percentage; with one decimal when whole numbers would make it look equal to the goal (59.6% vs 60%)
function pctNear(v, goal) { const a = Math.round(v * 100), b = Math.round(goal * 100); return (a === b && Math.abs(v - goal) > 1e-9 ? (Math.floor(v * 1000) / 10).toFixed(1) : a) + '%'; }
// at most this many missions abroad at once: 2 in the Dawn, one more with each age (and 4 outside a contest)
// "2 of 4 missions abroad; the next ends in year 312" — shown on the Prophet button and in the God tab
function missionsLine(g = YOU) {
  if (!G.gods || mainFaith(g) < 0) return 'Your people need a faith before prophets can go abroad.';
  const ms = G.gods.missions.filter(m => m.g === g && m.until > G.year), cap = missionCap(g);
  const next = ms.length ? Math.min(...ms.map(m => m.until)) : 0;
  return `${ms.length} of ${cap} missions abroad${ms.length >= cap ? ` — all in use; the next one ends in year ${next}` : ms.length ? ` (the next ends in year ${next})` : ''}${locksOn() ? `. The limit rises by one with each age.` : ''}`;
}
function missionCap(g = YOU) { return G.gods && G.gods.sandbox && g !== RIVAL ? 99 : locksOn() ? 2 + AGES.indexOf(ageOf(G.year)) : 4; }
function vassalCount(g) { const p = G && G.gods ? peopleOf(g) : null; return p ? alive().filter(v => v.vassalOf === p.id).length : 0; }
function powerCost(k, g = YOU) { if (k === 'submit' && G && G.gods) return POWER_COST.submit + 30 * vassalCount(g); return k === 'prophet' && G && G.gods ? (mainFaith(g) < 0 ? 30 : POWER_COST.prophet + 30 * activeMissions(g)) : POWER_COST[k] || 0; }

// ---------------- faiths and their gods ----------------
// a religion belongs to a god if it, or the faith it split from, was founded for that god
function godOfRel(rid) {
  for (let k = 0; k < 20 && rid >= 0; k++) { const R = G.religions[rid]; if (!R) return null; if (R.god != null) return R.god; rid = R.parent; }
  return null;
}
const cityGod = c => c && c.faith >= 0 ? godOfRel(c.faith) : null;
const civGod = civ => civ && civ.religion >= 0 ? godOfRel(civ.religion) : null;
// a god's main faith: its largest religion (a schism of your faith is still yours)
// (a faith with no city left is dead; counted directly, cached for the month)
let _mfCache = null;
function mainFaith(g) {
  if (!_mfCache || _mfCache.t !== G.tick || _mfCache.n !== G.religions.length || _mfCache.G !== G) {
    const pop = new Map(); for (const c of G.cities) if (c.faith >= 0) pop.set(c.faith, (pop.get(c.faith) || 0) + c.pop + 1);
    const best = [-1, -1], bv = [0, 0];
    for (const [rid, p] of pop) { const gg = godOfRel(rid); if ((gg === 0 || gg === 1) && p > bv[gg]) { bv[gg] = p; best[gg] = rid; } }
    _mfCache = { t: G.tick, n: G.religions.length, G, best };
  }
  return _mfCache.best[g];
}
function faithName(g) { const f = mainFaith(g); return f >= 0 ? G.religions[f].name : null; }
function peopleOf(g) {
  if (g === YOU) return G.patron >= 0 && G.civs[G.patron] && G.civs[G.patron].alive ? G.civs[G.patron] : null;
  const r = G.gods.rival; return r && r.chosen >= 0 && G.civs[r.chosen] && G.civs[r.chosen].alive ? G.civs[r.chosen] : null;
}
const isWarded = id => (G.gods.wards[id] || 0) > G.year;
const fervent = civ => civ && (civ.fervorY || 0) > G.year;

// ---------------- paying for miracles ----------------
function godBelief(g) { return g === YOU ? G.gods.belief : G.gods.rival ? G.gods.rival.belief : 0; }
// The great catastrophes need time to gather: each god may hurl a falling star once a lifetime (63 years) and wake
// a volcano once in 50. The rival is bound by the same rule. (Sandbox worlds are free.)
const POWER_CD = { meteor: 63, volcano: 50 };
function cdLeft(g, k) { if (!POWER_CD[k] || !G.gods || (g === YOU && G.gods.sandbox)) return 0; const t = (G.gods.cd || {})[g + '|' + k] || 0; return Math.max(0, t - G.year); }
function canPay(g, k) {
  ensureGods();
  if (g === RIVAL && G.gods._prepaid) return true; // an omen coming due was paid for when it was cast
  if (isLocked(k)) { if (g === YOU) toast(`🔒 ${powerLabel(k)} unlocks in year ${unlockYear(k)}, with the ${ageOf(unlockYear(k)).n}.`); return false; }
  if (cdLeft(g, k) > 0) { if (g === YOU) toast(`⏳ ${powerLabel(k)} is gathering strength: you can call it again in ${cdLeft(g, k)} years (year ${G.year + cdLeft(g, k)}). ${k === 'meteor' ? 'The heavens spare only one falling star a lifetime.' : 'The deep fires need time to wake again.'}`); return false; }
  if (g === YOU && G.gods.sandbox) return true;
  const cost = powerCost(k, g);
  if (godBelief(g) >= cost) return true;
  if (g === YOU) toast(`✨ Not enough belief: ${POWER_NAME[k] || k} costs ${cost}, you have ${Math.floor(G.gods.belief)} (+${Math.round(G.gods.income)} a year). Spread your faith to earn more.`);
  return false;
}
function pay(g, k, part = 1) {
  if (POWER_CD[k] && part >= 1 && !(g === YOU && G.gods.sandbox) && !(g === RIVAL && G.gods._prepaid)) (G.gods.cd || (G.gods.cd = {}))[g + '|' + k] = G.year + POWER_CD[k];
  if (g === YOU && G.gods.sandbox) return;
  if (g === RIVAL && G.gods._prepaid) return;
  let cost = powerCost(k, g) * part;
  if (k === 'prophet' && G.gods._mcost != null) { cost = G.gods._mcost * part; G.gods._mcost = null; } // priced before the new mission left
  if (g === YOU) G.gods.belief -= cost; else if (G.gods.rival) G.gods.rival.belief -= cost;
}
function payBrush() {
  ensureGods();
  if (isLocked(UI.tool)) { if (!UI._brushWarn || performance.now() - UI._brushWarn > 4000) { UI._brushWarn = performance.now(); toast(`🔒 ${powerLabel(UI.tool)} unlocks in year ${unlockYear(UI.tool)}.`); } return false; }
  if (G.gods.sandbox) return true;
  const cost = BRUSH_COST * (UI.tool === 'lower' ? 2.5 : 1); // sinking the land is dearer
  if (G.gods.belief < cost) { if (!UI._brushWarn || performance.now() - UI._brushWarn > 4000) { UI._brushWarn = performance.now(); toast('✨ Not enough belief to reshape the land.'); } return false; }
  G.gods.belief -= cost; return true;
}

// ---------------- after a divine act ----------------
// Called by the power wrapper after any successful act by god g. Helping a nation no longer buys it;
// but a god who strikes cities that worship it shakes their faith.
function afterDivineAct(g, k, a, b, cities, civs, relBefore) {
  ensureGods();
  if (!HARM_POWERS.has(k)) return;
  let lost = 0;
  for (const c of cities) if (c && cityGod(c) === g && chance(0.3)) { c.faith = -1; lost++; }
  if (lost && g === YOU) log('god', `Struck by their own god, ${lost} ${lost === 1 ? 'city loses' : 'cities lose'} faith in you.`, { city: cities[0], why: 'a god who strikes its own faithful shakes their faith' });
}

// ---------------- missionaries (the Prophet power) ----------------
// Called from Powers.prophet. If the god has no faith yet, the prophet founds one; otherwise missionaries
// go out from the city and strengthen the god's faith in the region for 12 years.
function godMission(c) {
  ensureGods();
  const g = G._actor || 0;
  const f = mainFaith(g);
  if (f < 0) {
    const R = foundReligion(c, null); R.god = g;
    log(g === YOU ? 'god' : 'rival', `${g === YOU ? 'Your' : godShort(RIVAL) + '’s'} prophet founds the ${R.name} in ${c.name}. ${g === YOU ? 'You have' : 'It has'} a faith.`, { city: c, civ: c.civ, major: true, why: 'a god needs a faith to be worshipped' });
    return true;
  }
  if (activeMissions(g) >= missionCap(g)) { if (g === YOU) toast(`🕯️ You already have ${missionCap(g)} missions abroad — the most your faith can send in the ${ageOf(G.year).n}. Wait for one to end, or spread your faith by conquest, vassals and alliances.`); return false; }
  const m = { g, x: c.x, y: c.y, until: G.year + MISSION_YEARS, city: c.id, name: c.name };
  G.gods._mcost = powerCost('prophet', g); G.gods.missions.push(m); if (G.gods.missions.length > 24) G.gods.missions.shift();
  if (typeof Hooks !== 'undefined') Hooks.fx('faith', c.x, c.y);
  if (g === YOU) log('god', `Missionaries of the ${G.religions[f].name} go out to ${c.name} and the lands around it.`, { city: c, civ: c.civ, why: `for ${MISSION_YEARS} years your faith spreads more strongly within ${MISSION_R} tiles of ${c.name}` });
  return true;
}
// Holy Scripture and shrines
function scriptureMult() { const t = G.gods ? G.gods.scripture || 0 : 0; return t > 0 ? SCRIPTURE[t - 1].m : 1; }
function shrineLive(sh) { const s = cityMap.get(sh.c); return !!(s && cityGod(s) === sh.g && !civOf(s).horde); }
function shrineCap() { return G.gods && G.gods.sandbox ? 99 : locksOn() ? 1 + AGES.indexOf(ageOf(G.year)) : 4; }
function buyScripture() {
  const gs = G.gods, t = gs.scripture || 0, S = SCRIPTURE[t];
  if (!S) { toast('📜 Your scripture is complete.'); return false; }
  if (mainFaith(YOU) < 0) { toast('📜 You need a faith before it can have a scripture: 🕯️ Prophet founds one.'); return false; }
  if (!gs.sandbox && gs.belief < S.cost) { toast(`✨ Not enough belief: ${S.n} costs ${S.cost}, you have ${Math.floor(gs.belief)}.`); return false; }
  if (!gs.sandbox) gs.belief -= S.cost;
  gs.scripture = t + 1;
  const cap = peopleOf(YOU) ? cityMap.get(peopleOf(YOU).capital) : null;
  log('god', `📜 ${S.n}: ${S.d}`, { city: cap || undefined, major: true, why: 'bought with belief; it lasts for the rest of the game' });
  if (cap) Hooks.fx('faith', cap.x, cap.y);
  renderPanel(true); return true;
}
// Called from religionSpread for every city: missionaries add their faith's "presence" near them.
// Their strength scales with how hard the city holds to its own faith (hold = its resistance, without
// the heartland bonus), so missionaries convert at any stage of the game: strongly near the mission city,
// weakly at the edge. A god's own heartland still holds fast (godsResist).
function godsSpread(c, pres, hold) {
  if (!G.gods) return;
  const owner = c.civ; hold = hold || 0;
  // Holy Scripture: every faith of yours pulls harder
  const sm = scriptureMult();
  if (sm > 1) for (const k in pres) if (godOfRel(+k) === YOU) pres[k] *= sm;
  // shrines: small permanent missions around a city of your faith
  for (const sh of G.gods.shrines) {
    if (!shrineLive(sh)) continue;
    const s = cityMap.get(sh.c), d = Math.abs(s.x - c.x) + Math.abs(s.y - c.y); if (d > SHRINE_R || s === c) continue;
    const f = s.faith, fall = 1 - d / (SHRINE_R + 1);
    pres[f] = (pres[f] || 0) + (5 + 0.5 * Math.sqrt(c.pop) + hold * 0.45) * fall * sm;
  }
  if (!G.gods.missions.length) return;
  for (const m of G.gods.missions) {
    if (m.until <= G.year) continue;
    const d = Math.abs(m.x - c.x) + Math.abs(m.y - c.y); if (d > MISSION_R) continue;
    if (m.g === RIVAL && isWarded(owner)) continue; // your ward keeps the rival's preachers out
    const f = mainFaith(m.g); if (f < 0) continue;
    const temple = c.b.temple && cityGod(c) !== m.g ? 0.75 : 1;
    const fall = 1 - d / (MISSION_R + 1);
    pres[f] = (pres[f] || 0) + (8 + 0.8 * Math.sqrt(c.pop) + hold * 0.7) * fall * fall * temple * (m.g === RIVAL ? 0.75 : 1); // the rival's preachers are weaker than yours
  }
}
// Called by religionSpread when a city changes faith: missionaries nearby get the credit, and it is told.
function godsConverted(c, old, f) {
  if (!G.gods || !G.gods.missions.length) return;
  const g = godOfRel(f); if (g !== YOU && g !== RIVAL) return;
  let m = null, bd = 1e9;
  for (const x of G.gods.missions) { if (x.g !== g || x.until <= G.year) continue; const d = Math.abs(x.x - c.x) + Math.abs(x.y - c.y); if (d <= MISSION_R && d < bd) { bd = d; m = x; } }
  if (!m && g === YOU) { // no mission nearby: a shrine may have done it
    const sh = G.gods.shrines.find(sh => shrineLive(sh) && sh.g === YOU && (s => Math.abs(s.x - c.x) + Math.abs(s.y - c.y) <= SHRINE_R)(cityMap.get(sh.c)));
    if (sh) { sh.conv = (sh.conv || 0) + 1; G.gods.convS = (G.gods.convS || 0) + 1; const s = cityMap.get(sh.c); log('god', `⛩️ Pilgrims from the shrine at ${s.name} bring ${c.name} (${civOf(c).adj}) to the ${G.religions[f].name}.`, { city: c, civ: c.civ, why: `${sh.conv} ${sh.conv === 1 ? 'city' : 'cities'} won by this shrine so far` }); }
    return;
  }
  if (!m) return;
  m.conv = (m.conv || 0) + 1;
  if (g === YOU) G.gods.convY = (G.gods.convY || 0) + 1; else G.gods.convR = (G.gods.convR || 0) + 1;
  const was = old >= 0 && G.religions[old] ? `the ${G.religions[old].name}` : 'no faith';
  const civ = civOf(c), mine = cityGod(c) === YOU;
  if (g === YOU) log('god', `🕯️ Your missionaries from ${m.name} convert ${c.name} (${civ.adj}) from ${was} to the ${G.religions[f].name}.`, { city: c, civ: c.civ, why: `${m.conv} ${m.conv === 1 ? 'city' : 'cities'} converted by this mission so far` });
  else log('rival', `👁️ ${G.gods.rival.name}’s missionaries from ${m.name} convert ${c.name} (${civ.adj}) from ${was} to the ${G.religions[f].name}.`, { city: c, civ: c.civ, major: godOfRel(old) === YOU, why: godOfRel(old) === YOU ? 'it followed your faith' : `${m.conv} ${m.conv === 1 ? 'city' : 'cities'} converted by this mission so far` });
}

// a god's own Chosen People hold fast to its faith: their cities are hard to convert
function godsResist(c) {
  if (!G.gods || c.faith < 0) return 1;
  const g = godOfRel(c.faith);
  const sanct = nearSanctuary(c) ? 2 : 1; // a sanctuary of the city's own faith nearby
  if (g == null) return sanct;
  return sanct * ((g === YOU && c.civ === G.patron) || (g === RIVAL && G.gods.rival && c.civ === G.gods.rival.chosen) ? 2.5 : 1);
}
// sanctuaries: cached list, refreshed each month
let _sanctCache = null;
function nearSanctuary(c) {
  if (!_sanctCache || _sanctCache.t !== G.tick || _sanctCache.G !== G) _sanctCache = { t: G.tick, G, l: G.cities.filter(s => s.sanct != null && s.faith === s.sanctF) };
  for (const s of _sanctCache.l) if (s.faith === c.faith && Math.abs(s.x - c.x) + Math.abs(s.y - c.y) <= 6) return true;
  return false;
}
// ---------------- wards ----------------
function godWard(civ) {
  ensureGods();
  G.gods.wards[civ.id] = G.year + WARD_YEARS;
  log('god', `🧿 You set a ward over the ${civ.name}. For ${WARD_YEARS} years the rival’s curses and preachers cannot touch them.`, { civ: civ.id, city: cityMap.get(civ.capital) });
  return true;
}

// ---------------- choosing your people ----------------
// At the start of a contest you choose a nation. Its capital becomes the cradle of your faith.
function startChoosing() {
  ensureGods();
  if (G.patron >= 0 && G.civs[G.patron]?.alive) return;
  G.gods.choosing = true; setSpeed(0); setTool('chosen'); showChooseBar();
  if (!G.gods.started && G.gods.goal !== 'none' && typeof UI !== 'undefined' && UI.cf) { UI.cf.view = 'story'; UI.cf.annals = false; if (typeof chronChanged === 'function') chronChanged(); } // a contest opens on your story
}
function showChooseBar() {
  let el = $('#choosebar'); if (!el) { el = h('div', { id: 'choosebar', class: 'panel' }); document.body.appendChild(el); }
  const goal = GOALS[G.gods.goal];
  el.innerHTML = `<div class="cb-h">👑 Choose your Chosen People</div>
    <div class="cb-t">Click a nation on the map. Your faith is born in its capital, and its growth is your power.${G.gods.goal !== 'none' ? ` <b>Goal — ${goal.icon} ${goal.n}:</b> win when ${goal.d}.` : ''}${G.gods.rival ? ` ${esc(G.gods.rival.name)} will choose a people of its own.` : ''}</div>
    <div class="cb-b"><button id="cbFate">🎲 Let fate decide</button></div>`;
  el.classList.add('show');
  $('#cbFate').onclick = e => { e.stopPropagation(); fateChooses(); };
}
function hideChooseBar() { const el = $('#choosebar'); if (el) el.classList.remove('show'); }
function fateChooses() {
  const al = alive().filter(c => !c.horde && citiesOf(c.id).length && (!G.gods.rival || c.id !== G.gods.rival.chosen));
  if (!al.length) return;
  choosePeople(pick(al), true);
}
// returns true if the nation became your people
function choosePeople(civ, byFate) {
  ensureGods();
  const gs = G.gods, r = gs.rival;
  if (!civ || !civ.alive || civ.horde) { toast('A horde cannot be your Chosen People.'); return false; }
  if (civ.id === G.patron) return true;
  const cur = peopleOf(YOU);
  if (r && civ.id === r.chosen && !gs.sandbox) { toast(`The ${esc(civ.name)} are ${esc(r.name)}’s people. Win them with your faith first.`); return false; }
  if (inContest() && cur && G.gods.goal === 'empire') { toast(`In Empire your Chosen People are yours to the end: you cannot change them.`); return false; }
  if (inContest() && cur && civGod(civ) !== YOU) { toast(`In a contest you can only move your favour to a nation whose state faith is yours.`); return false; }
  const first = !gs.started;
  setPatron(civ);
  if (first && inContest()) { for (const c of citiesOf(civ.id)) { c.pop *= 1.3; c.garrison = (c.garrison || 0) * 1.5 + 20; c.stab = Math.max(c.stab, 70); } } // a head start for your people
  gs.choosing = false; gs.started = true; gs.myCities = citiesOf(civ.id).map(c => c.id); hideChooseBar(); if (UI.tool === 'chosen') setTool('inspect');
  // your faith: if this nation does not follow you yet and you have no faith, one is born in its capital
  if (civGod(civ) !== YOU && mainFaith(YOU) < 0) {
    const cap = cityMap.get(civ.capital) || citiesOf(civ.id)[0];
    if (cap) { const R = foundReligion(cap, null); R.god = YOU; adoptReligion(civ, R.id, true); for (const c of citiesOf(civ.id)) if (c.faith < 0 || chance(0.5)) c.faith = R.id;
      log('god', `The ${civ.name} take up the ${R.name} and worship you as their god.`, { city: cap, civ: civ.id, major: true, why: byFate ? 'fate chose them for you' : 'you chose them as your people' }); }
  }
  if (r && !r.gone && !peopleOf(RIVAL)) rivalChoose(r);
  if (!gs.oldGods) seedOldGods();
  if (typeof R !== 'undefined') R.ovDirty = true;
  UI.tab = 'god'; if (typeof renderPanel === 'function') renderPanel(true);
  return true;
}
// the other peoples keep their old gods: native faiths that the two gods must win over
function seedOldGods() {
  const gs = G.gods; gs.oldGods = true;
  const others = alive().filter(c => !c.horde && c.id !== G.patron && (!gs.rival || c.id !== gs.rival.chosen) && citiesOf(c.id).length && c.religion < 0);
  let n = 0;
  for (const civ of shuffle(others)) {
    if (n >= 5) break;
    const cap = cityMap.get(civ.capital); if (!cap) continue;
    const R = foundReligion(cap, null); R.old = true; n++;
    for (const c of citiesOf(civ.id)) if (c.faith < 0) c.faith = R.id;
  }
}
// a nation can be the Chosen People of only one god: in sandbox you may take the rival's people
function rivalLosesPeople(civ) {
  const r = G.gods && G.gods.rival; if (!r || r.chosen !== civ.id) return;
  r.chosen = -1;
  logRival(`${r.name} rages: you have claimed its own people, the ${civ.name}. It turns its eye elsewhere.`, { civ: civ.id, city: cityMap.get(civ.capital), major: true, why: 'a people can serve only one god as its Chosen' });
  const n = rivalChoose(r); if (n) toast(`👁️ ${esc(r.name)} lost the ${esc(civ.name)} to you and now champions the ${esc(n.name)}.`, 'rival');
}

// ---------------- yearly ----------------
function godsYear() {
  ensureGods();
  const gs = G.gods;
  if (gs.choosing && G.year >= 4) fateChooses(); // nobody chose: fate does
  // shares: people following each god's faith, and the cities each god's people rule
  let wp = 0, wc = 0; const fol = [0, 0], cities = [0, 0];
  const pY = peopleOf(YOU), pR = peopleOf(RIVAL);
  for (const c of G.cities) {
    const civ = G.civs[c.civ]; if (!civ || civ.horde) continue;
    wp += c.pop; wc++;
    const g = cityGod(c); if (g === YOU || g === RIVAL) fol[g] += c.pop;
    if (pY && c.civ === pY.id) cities[0]++; if (pR && c.civ === pR.id) cities[1]++;
    if (civ.vassalOf != null) { if (pY && civ.vassalOf === pY.id) cities[0] += 0.5; if (pR && civ.vassalOf === pR.id) cities[1] += 0.5; } // a vassal's cities count half
  }
  wp = wp || 1; wc = wc || 1;
  gs.share = [fol[0] / wp, fol[1] / wp];
  gs.cshare = [cities[0] / wc, cities[1] / wc];
  const pshare = g => { const p = peopleOf(g); return p && civGod(p) === g ? p.st.pop / wp : 0; };
  // belief: 3 a year, + up to 70 from your faith's share of the world, + up to 25 from your people's
  const ramp = incomeRamp(); // early on, faith and people pay only part: no runaway belief in the first years
  const tribute = g => { const p = peopleOf(g); return p ? alive().filter(v => v.vassalOf === p.id).length * 3 : 0; };
  gs.tithe = [tithesYear(YOU), rivalOn() ? tithesYear(RIVAL) : 0];
  gs.inc = [6 + tribute(YOU), FAITH_INC * gs.share[0] * ramp, 25 * pshare(YOU) * ramp, gs.tithe[0]];
  // the early floor: a young god always earns enough to act (only you: the rival has its own edge)
  gs.floor = 0;
  if (inContest() && G.year < INCOME_RAMP_Y) { const sum = gs.inc[0] + gs.inc[1] + gs.inc[2] + gs.inc[3]; if (sum < EARLY_FLOOR) { gs.floor = EARLY_FLOOR - sum; gs.inc[0] += gs.floor; } }
  gs.incRaw = gs.inc[0] + gs.inc[1] + gs.inc[2] + gs.inc[3];
  gs.income = softIncome(gs.incRaw);
  const room = BELIEF_CAP - gs.belief;
  gs.wasted = Math.max(0, gs.income - Math.max(0, room)); gs.wastedAll = (gs.wastedAll || 0) + gs.wasted;
  if (gs.belief < BELIEF_CAP * 0.97 && gs.belief + gs.income >= BELIEF_CAP * 0.97 && !gs.sandbox && G._noCards !== true) toast('✨ Your belief is full (' + BELIEF_CAP + '). Anything more you earn is lost until you spend some.');
  gs.belief = Math.min(BELIEF_CAP, gs.belief + gs.income);
  // expire old missionaries and wards
  gs.missions = gs.missions.filter(m => m.until > G.year && mainFaith(m.g) >= 0); // a dead faith's missions are recalled
  for (const k in gs.wards) if (gs.wards[k] <= G.year) delete gs.wards[k];
  // your people fell: another nation of your faith takes up your cause
  if (G.patron < 0 && !gs.choosing && G.year > 4 && gs.goal !== 'empire') { // (in Empire there is no heir)
    const heir = bestOfFaith(YOU);
    if (heir) { setPatron(heir); log('god', `The ${heir.name}, who keep your faith, become your new Chosen People.`, { civ: heir.id, city: cityMap.get(heir.capital), major: true, why: 'your Chosen People were destroyed' }); godCard('👑', 'Your people have fallen', `Your Chosen People were destroyed. The <b>${esc(heir.name)}</b>, who keep your faith, take up your cause as your new Chosen People.`, 'god'); }
  }
  omensYear();
  if (gs.rival && !gs.rival.gone) {
    const r = gs.rival;
    r.income = softIncome(6 + tribute(RIVAL) + (FAITH_INC * gs.share[1] + 25 * pshare(RIVAL)) * ramp + gs.tithe[1]) * diffOf().edge;
  }
  vassalYear();
  if (gs.steward) stewardYear();
  if (gs.rival && !gs.rival.gone) {
    const r = gs.rival;
    r.belief = Math.min(BELIEF_CAP, r.belief + r.income);
    rivalYear();
  }
  trackLosses();
  checkOutcome();
  watchStory();
  if (typeof R !== 'undefined' && R.mode === 'gods') R.ovDirty = true;
  prayerYear();
}
// the strongest nation whose state faith belongs to god g
function bestOfFaith(g, except) {
  const ok = c => !c.horde && c.id !== except && citiesOf(c.id).length && (g !== YOU || !G.gods.rival || c.id !== G.gods.rival.chosen) && (g !== RIVAL || c.id !== G.patron);
  const st = alive().filter(c => ok(c) && civGod(c) === g).sort((a, b) => b.st.pop - a.st.pop)[0];
  if (st) return st;
  // no nation has it as state faith: the one that holds the most of its faithful
  const n = {}; for (const c of G.cities) if (cityGod(c) === g) n[c.civ] = (n[c.civ] || 0) + c.pop;
  let best = null, bv = 0; for (const id in n) { const c = G.civs[id]; if (c && c.alive && ok(c) && n[id] > bv) { bv = n[id]; best = c; } }
  return best;
}
function goalProgress(g) {
  const gs = G.gods;
  return gs.goal === 'empire' ? gs.cshare[g] : gs.share[g];
}
function checkOutcome() {
  const gs = G.gods;
  if (!inContest() || !gs.started || G.year < 20 || gs.choosing) return;
  const T = GOALS[gs.goal].target;
  const empire = gs.goal === 'empire';
  const forgotten = g => empire ? !peopleOf(g) : !peopleOf(g) && !bestOfFaith(g); // Empire: no heirs, the people are everything
  const graceY = empire ? EMPIRE_RECHOOSE_Y : ASC_FROM;
  if (!gs.asc) gs.asc = [-1, -1];
  const what = g => gs.goal === 'empire' ? `${g === YOU ? 'Your' : gs.rival.name + '’s'} people rule ${pctNear(gs.cshare[g], T)} of the world’s cities` : `${g === YOU ? 'Your' : gs.rival.name + '’s'} faith is followed by ${pctNear(gs.share[g], T)} of the world’s people`;
  for (const g of rivalOn() ? [YOU, RIVAL] : [YOU]) {
    const above = goalProgress(g) >= T && G.year >= ASC_FROM;
    if (above && gs.asc[g] < 0) { gs.asc[g] = G.year; log(g === YOU ? 'god' : 'rival', `${g === YOU ? '🏁 Ascendancy!' : '👁️ ' + gs.rival.name + ' ascends!'} ${what(g)}. Hold it for ${ASC_YEARS} years to ${g === YOU ? 'win' : 'win — stop it!'}`, { major: true, civ: peopleOf(g)?.id });
      if (g === RIVAL) godCard('👁️', `${esc(gs.rival.name)} ascends!`, `${esc(what(g))} — the goal. If it holds it for <b>${ASC_YEARS} years</b> (until year ${G.year + ASC_YEARS}), you lose. Break its hold: convert its cities back, ward the nations it preaches to, weaken its people.`, 'rival');
      else godCard('🏁', 'Your ascendancy begins', `${esc(what(g))} — the goal. Hold it for <b>${ASC_YEARS} years</b> (until year ${G.year + ASC_YEARS}) and you win. ${rivalOn() ? `${esc(gs.rival.name)} will do everything it can to break it.` : ''}`, 'god'); }
    else if (!above && gs.asc[g] >= 0) { gs.asc[g] = -1; log(g === YOU ? 'god' : 'rival', g === YOU ? `Your ascendancy is broken: ${what(g).toLowerCase()}.` : `👁️ ${gs.rival.name}’s ascendancy is broken.`, { major: true });
      godCard(g === YOU ? '💔' : '✊', g === YOU ? 'Your ascendancy is broken' : `${esc(gs.rival.name)}’s ascendancy is broken`, g === YOU ? `${esc(what(g))}, below the goal of ${Math.round(T * 100)}%. Climb back above it to start the ${ASC_YEARS}-year count again.` : `${esc(what(g))}, below the goal. Its count starts over if it climbs back.`, g === YOU ? 'rival' : 'god'); }
    if (gs.asc[g] >= 0 && G.year - gs.asc[g] >= ASC_YEARS) return endContest(g === YOU, `${what(g)}, and held it for ${ASC_YEARS} years.`);
  }
  const RK = gs.reckon || RECKONING;
  if (G.year >= RK) {
    const y = goalProgress(YOU), rv = rivalOn() ? goalProgress(RIVAL) : 0;
    return endContest(y >= rv, `The Reckoning of year ${RK}: ${gs.goal === 'empire' ? 'your people rule' : 'your faith holds'} ${Math.round(y * 100)}%${rivalOn() ? `, ${gs.rival.name}’s ${Math.round(rv * 100)}%` : ''}. ${y >= rv ? 'You stand above it.' : `${gs.rival.name} stands above you.`}`);
  }
  if (forgotten(YOU)) {
    if (G.year < graceY) { log('god', empire ? 'Your Chosen People are destroyed. Choose a new people.' : 'Your Chosen People are destroyed and your faith has died with them. Choose a new people.', { major: true }); godCard('👑', 'Your people are destroyed', `${empire ? 'Your Chosen People have fallen.' : 'Your Chosen People have fallen, and no nation keeps your faith.'} Choose a new people — the contest goes on. ${empire ? `After year ${EMPIRE_RECHOOSE_Y}, losing your people loses the game.` : `After year ${ASC_FROM} this would be defeat.`}`, 'rival'); if (typeof startChoosing === 'function') startChoosing(); return; }
    return endContest(false, empire ? 'Your Chosen People are destroyed. In Empire there is no heir: you are forgotten.' : 'Your Chosen People are destroyed, and no city keeps your faith. You are forgotten.');
  }
  if (rivalOn() && G.year > (empire ? EMPIRE_RECHOOSE_Y : 30) && forgotten(RIVAL)) { gs.rival.gone = true; return endContest(true, empire ? `${gs.rival.name}’s Chosen People are destroyed. Your rival is forgotten.` : `${gs.rival.name}’s people are destroyed and no city keeps its faith. Your rival is forgotten.`); }
}
function endContest(win, why) {
  const gs = G.gods;
  gs.outcome = { win, why, y: G.year, goal: gs.goal };
  log(win ? 'god' : 'rival', win ? `🏆 Victory! ${why}` : `💀 Defeat. ${why}`, { civ: G.patron >= 0 ? G.patron : undefined, major: true });
  if (typeof showOutcome === 'function') showOutcome();
}

// ---------------- the rival god ----------------
function rivalPick(list, w) { return list.length ? weightedPick(list, w) : null; }
function rivalChoose(r) {
  if (r.chosen >= 0 && r.chosen === G.patron) r.chosen = -1;
  if (r.chosen >= 0 && G.civs[r.chosen]?.alive) return G.civs[r.chosen];
  if (G.gods.goal === 'empire' && inContest() && r.hadPeople && G.year >= EMPIRE_RECHOOSE_Y) return null; // Empire: no second people
  // a successor that keeps its faith, if there is one
  let c = mainFaith(RIVAL) >= 0 ? bestOfFaith(RIVAL, G.patron) : null;
  if (!c) {
    const yc = peopleOf(YOU) && cityMap.get(peopleOf(YOU).capital);
    const al = alive().filter(o => !o.horde && o.id !== G.patron && citiesOf(o.id).length && civGod(o) !== YOU);
    c = rivalPick(al, o => { const cap = cityMap.get(o.capital); const d = yc && cap ? Math.hypot(cap.x - yc.x, cap.y - yc.y) : 30; return Math.sqrt(o.st.pop + 50) * (0.3 + d) * (r.pers === 'cunning' ? 1 + o.traits.agg : 1); });
  }
  if (!c) return null;
  r.chosen = c.id; r.hadPeople = true;
  // its faith: born in its people's capital if it has none
  if (mainFaith(RIVAL) < 0) {
    const cap = cityMap.get(c.capital) || citiesOf(c.id)[0];
    if (cap) { const R = foundReligion(cap, null); R.god = RIVAL; adoptReligion(c, R.id, true); for (const x of citiesOf(c.id)) if (x.faith < 0 || chance(0.5)) x.faith = R.id; }
  }
  logRival(`${r.name} chooses the ${c.name} as its people${faithName(RIVAL) ? `; they worship it through the ${faithName(RIVAL)}` : ''}.`, { civ: c.id, city: cityMap.get(c.capital), major: true, why: 'a rival god needs a people of its own' });
  return c;
}
// the rival's ledger: every act, what it cost, and the running totals by power
function rivalNote(r, k, t, id, b0) {
  const c = Math.max(0, Math.round(b0 - r.belief));
  r.acts.push({ y: G.year, k, t, id, c, omen: /^\(omen\)/.test(t) || undefined }); if (r.acts.length > 40) r.acts.shift();
  r.spent = r.spent || {}; r.spent[k] = (r.spent[k] || 0) + c; r.spentAll = (r.spentAll || 0) + c;
}
function logRival(text, o) { return log('rival', `👁️ ${text}`, o); }
// the nations an act would hurt (for wards)
function actVictims(k, target) {
  if (Array.isArray(target)) return k === 'war' ? [target[1].id] : target.map(c => c.id);
  if (target && target.tiles) return [target.civ];
  if (target && target.mods) return [target.id];
  return [];
}
function rivalAct(k, target, why, text) {
  if (!canPay(RIVAL, k)) return false;
  const r = G.gods.rival, b0 = r.belief;
  const tc = Array.isArray(target) ? (k === 'war' ? target[1] : target[0]) : target && target.mods ? target : null;
  const city = target && target.tiles ? target : tc ? cityMap.get(tc.capital) : undefined;
  // your ward turns the blow aside (the rival still spends half the belief)
  if (WARD_BLOCKS.has(k)) {
    const w = actVictims(k, target).find(id => id !== r.chosen && isWarded(id));
    if (w != null) {
      pay(RIVAL, k, 0.5);
      log('god', `🧿 Your ward over the ${G.civs[w].name} turns aside ${r.name}’s ${(POWER_NAME[k] || k).toLowerCase()}.`, { civ: w, city, major: true, why: `${r.name} tried: ${text.replace(/^👁️ /, '')}` });
      if (city && typeof rivalMark === 'function') rivalMark(city.x, city.y);
      rivalNote(r, k, `(turned aside by your ward) ${text}`, null, b0);
      r.next = Math.min(r.next, G.year + 2);
      return true;
    }
  }
  // a blow against your side is foretold: it falls in 2–3 years, and you can dispel it or ward the nation
  if (OMEN_YEARS[k] && !G.gods._prepaid) {
    pay(RIVAL, k);
    const o = { id: (G._omenId = (G._omenId || 0) + 1), k, tgt: packTarget(target), why, text, due: G.year + OMEN_YEARS[k], city: city ? city.id : null, cost: Math.round(POWER_COST[k] * 0.6), civ: tc ? tc.id : target && target.civ };
    G.gods.omens.push(o);
    const where = city ? city.name : tc ? `the ${tc.name}` : 'your lands';
    const e = logRival(`Omen: ${r.name} gathers ${OMEN_WHAT[k]} against ${where}. It will strike in ${OMEN_YEARS[k]} years — 🧿 ward ${o.civ != null && G.civs[o.civ] ? 'the ' + G.civs[o.civ].name : 'them'} or dispel it (✨${o.cost}).`, { city, civ: o.civ, major: true, why });
    o.log = e.id;
    if (city && typeof rivalMark === 'function') rivalMark(city.x, city.y);
    toast(`👁️ Omen: ${esc(r.name)} gathers ${OMEN_WHAT[k]} against ${esc(where)} — ${OMEN_YEARS[k]} years to stop it.`, 'rival');
    if (!G.gods.omenCard) { G.gods.omenCard = true; godCard('👁️', 'An omen', `${esc(r.name)} does not strike at once: it gathers its power first. <b>${esc(OMEN_WHAT[k])}</b> will fall on <b>${esc(where)}</b> in ${OMEN_YEARS[k]} years.<br><br>You can <b>dispel</b> it for ✨${o.cost} (in the tray at the top-left), or <b>🧿 ward</b> the nation before it falls. Every blow the rival aims at you will be foretold like this.`, 'rival'); }
    rivalNote(r, k, `(omen) ${text}`, e.id, b0);
    updatePrayerTray();
    return true;
  }
  G._actor = RIVAL; let res;
  try {
    if (target && target.x != null && target.tiles && !['smite', 'revolt', 'prophet', 'rally', 'fortify', 'barracks', 'sanctuary', 'shrine'].includes(k)) res = Powers[k](target.x, target.y);
    else if (Array.isArray(target)) res = Powers[k](target[0], target[1]);
    else res = Powers[k](target);
  } catch (e) { reportError(e, 'rival god'); res = false; } finally { G._actor = YOU; }
  if (res === false || res === 'nobelief') return false;
  // every act of the rival is placed on the map: the struck city, or the capital of the nation it touched
  const e = logRival(text, { city, civ: tc ? tc.id : target && target.civ, civs: Array.isArray(target) ? target.map(c => c.id) : undefined, major: true, why });
  if (city && typeof rivalMark === 'function') rivalMark(city.x, city.y);
  if (r.firstHarm == null && (HARM_POWERS.has(k) || k === 'war')) r.firstHarm = G.year;
  if (!G.gods._prepaid) rivalNote(r, k, text, e.id, b0); // a foretold blow was counted when it was cast
  else { const o = r.acts.slice().reverse().find(a => a.omen && a.k === k && !a.fell); if (o) o.fell = G.year; }
  return true;
}
// ---------------- omens: the rival's foretold blows ----------------
const OMEN_YEARS = { plague: 3, fire: 2, quake: 3, drought: 3, smite: 2, flood: 3, meteor: 3, volcano: 3, revolt: 2, assassinate: 2, discord: 2, war: 2 };
const OMEN_WHAT = { plague: 'a plague', fire: 'wildfire', quake: 'an earthquake', drought: 'a drought', smite: 'a lightning strike', flood: 'a great flood', meteor: 'a falling star', volcano: 'a volcano', revolt: 'a revolt', assassinate: 'an assassin', discord: 'discord', war: 'a war' };
function packTarget(t) { if (Array.isArray(t)) return { a: t.map(c => c.id) }; if (t && t.tiles) return { c: t.id }; if (t && t.mods) return { v: t.id }; return {}; }
function unpackTarget(p) {
  if (p.a) { const cs = p.a.map(id => G.civs[id]); return cs.every(c => c && c.alive) ? cs : null; }
  if (p.c != null) return cityMap.get(p.c) || null;
  if (p.v != null) return G.civs[p.v] && G.civs[p.v].alive ? G.civs[p.v] : null;
  return null;
}
function omensYear() {
  const gs = G.gods; if (!gs.omens || !gs.omens.length) return;
  for (const o of gs.omens.slice()) {
    if (o.due > G.year) continue;
    gs.omens.splice(gs.omens.indexOf(o), 1);
    const t = unpackTarget(o.tgt);
    if (!t || !rivalOn()) { logRival(`The omen of ${OMEN_WHAT[o.k]} passes: its target is gone.`, {}); continue; }
    gs._prepaid = true;
    try { rivalAct(o.k, t, o.why, o.text); } finally { gs._prepaid = false; }
  }
  updatePrayerTray();
}
function dispelOmen(id) {
  const gs = G.gods, o = gs.omens.find(x => x.id === id); if (!o) return false;
  if (!gs.sandbox && gs.belief < o.cost) { toast(`✨ Not enough belief: dispelling costs ${o.cost}, you have ${Math.floor(gs.belief)}.`); return false; }
  if (!gs.sandbox) gs.belief -= o.cost;
  gs.omens.splice(gs.omens.indexOf(o), 1); gs.dispelled = (gs.dispelled || 0) + 1;
  const c = o.city != null ? cityMap.get(o.city) : null;
  log('god', `✨ You dispel ${gs.rival ? gs.rival.name + '’s' : 'the'} omen: ${OMEN_WHAT[o.k]} will not fall${c ? ' on ' + c.name : ''}.`, { city: c || undefined, civ: o.civ, major: true });
  updatePrayerTray(); return true;
}
function rivalYear() {
  const r = G.gods.rival; if (!r || r.gone || G.year < r.next) return;
  if (G.gods.choosing) return; // it waits for you to choose
  const T = GOALS[G.gods.goal].target;
  const pY = goalProgress(YOU), pR = goalProgress(RIVAL);
  const desperate = inContest() && (pY > pR + 0.12 || pY > T * 0.7 || (G.gods.asc && G.gods.asc[YOU] >= 0));
  if (desperate && G.year - r.desperateY > 30) { r.desperateY = G.year; logRival(`${r.name} grows desperate as ${G.gods.goal === 'empire' ? 'your people spread' : 'your faith spreads'}. Its blows will come harder and faster.`, { major: true, civ: peopleOf(YOU)?.id }); }
  r.next = G.year + Math.max(1, Math.round((G.year >= 300 ? (desperate ? rint(2, 4) : rint(4, 6)) : desperate ? rint(3, 5) : rint(5, 8)) * diffOf().pace)); // it acts every 5–8 years (3–5 when desperate), and faster in the Age of Ruin
  if (r.belief < 30) { r.next = G.year + 1; return; }
  const mine = rivalChoose(r);
  if (!mine && !bestOfFaith(RIVAL)) return;
  const P = r.pers;
  if (mine && (r.decreeY || -99) + DECREE_YEARS <= G.year) {
    const want = mine._atWar && citiesOf(mine.id).some(c => G.tick - c.besieged < 12) ? 'fortify' : G.year < CRADLE_Y ? (P === 'cunning' ? 'expand' : 'prosper') : { cunning: 'crusade', wrathful: 'crusade', trickster: 'expand', benevolent: 'prosper' }[r.pers];
    if (want !== r.decree) { r.decree = want; r.decreeY = G.year; logRival(`${r.name} decrees that its people, the ${mine.name}, shall ${DECREES[want].n.toLowerCase()}.`, { civ: mine.id }); }
  }
  const myFaith = mainFaith(RIVAL);
  const you = peopleOf(YOU);
  const yourCities = G.cities.filter(c => cityGod(c) === YOU || (you && c.civ === you.id));
  const nearMine = c => { let best = 1e9; for (const m of G.cities) if (cityGod(m) === RIVAL || (mine && m.civ === mine.id)) { const d = Math.abs(m.x - c.x) + Math.abs(m.y - c.y); if (d < best) best = d; } return best; };
  const W = desperate ? 1.8 : 1;
  const plan = [];
  const add = (w, fn) => plan.push([w, fn]);
  // its own people abandoned its faith: win them back first
  if (mine && civGod(mine) !== RIVAL && myFaith >= 0) {
    const cap = cityMap.get(mine.capital);
    if (cap && rivalAct('prophet', cap, `its own people, the ${mine.adj}, have turned from its faith`, `${r.name} sends preachers to win back its own people in ${cap.name}.`)) return;
  }
  if (myFaith < 0 && mine) { const cap = cityMap.get(mine.capital); if (cap && rivalAct('prophet', cap, 'a god without a faith is no god at all', `A prophet of ${r.name} rises in ${cap.name}.`)) return; r.next = G.year + 1; return; } // it saves for a faith before anything else
  // missionaries: into your lands near its own, or into great cities of no god
  const behind = G.gods.share[1] < G.gods.share[0];
  const preach = () => {
    const targets = G.cities.filter(c => cityGod(c) !== RIVAL && !civOf(c).horde && !isWarded(c.civ));
    const t = rivalPick(targets, c => Math.sqrt(c.pop) * (cityGod(c) === YOU ? 2.5 : 1) * (c.b.temple ? 0.5 : 1) / (1 + nearMine(c) / 6));
    if (!t) return false;
    return rivalAct('prophet', t, cityGod(t) === YOU ? `${t.name} follows your faith` : `${t.name} is a great city without its god`, `${r.name} sends missionaries of the ${faithName(RIVAL) || 'its faith'} into ${t.name}.`);
  };
  // every turn it preaches if it can afford to (the Gentle one twice), keeping a little belief in reserve
  const reserve = 40;
  for (let k = 0; k < (P === 'benevolent' && behind ? 2 : 1); k++) if (r.belief >= powerCost('prophet', RIVAL) + reserve) preach();
  add({ benevolent: 2, cunning: 1, trickster: 0.5, wrathful: 0.5 }[P], preach);
  // wrath: strike your people and your faithful, on the border first
  add({ wrathful: 5, cunning: 1, trickster: 1, benevolent: 0.3 }[P] * W, () => {
    const t = rivalPick(yourCities, c => Math.sqrt(c.pop) * (you && c.civ === you.id ? 2 : 1) / (1 + nearMine(c) / 10));
    if (!t) return false;
    const ks = (desperate ? ['plague', 'plague', 'quake', 'drought', 'smite', 'meteor', 'volcano', 'flood'] : ['plague', 'fire', 'quake', 'drought', 'smite', 'flood']).filter(k => !isLocked(k));
    if (!ks.length) return false; // the Age of Dawn: no wrath yet
    const k = pick(ks);
    return rivalAct(k, t, you && t.civ === you.id ? 'it strikes at your Chosen People' : `${t.name} worships you`, `${r.name} sends ${({ plague: 'a plague', fire: 'fire', quake: 'an earthquake', drought: 'a drought', smite: 'lightning', meteor: 'a falling star', volcano: 'a volcano', flood: 'a flood' })[k]} upon ${t.name}${you && t.civ === you.id ? ', city of your Chosen People' : ', which worships you'}.`);
  });
  // treachery against your people
  add({ trickster: 5, cunning: 2, wrathful: 1, benevolent: 0.3 }[P] * W, () => {
    const f = you || bestOfFaith(YOU); if (!f) return false;
    const roll = rnd();
    if (roll < 0.35 && !isLocked('war')) {
      const agg = rivalPick(alive().filter(o => o !== f && !o.horde && o.id !== r.chosen && !atWar(o.id, f.id) && rel(f.id, o.id).met && milPower(o) > milPower(f) * 0.6 && civGod(o) !== YOU), o => milPower(o) * (rel(f.id, o.id).border > 0 ? 3 : 1));
      if (agg) return rivalAct('war', [agg, f], `the ${agg.adj} are strong enough to hurt your people`, `${r.name} drives the ${agg.name} to war against the ${f.name}.`);
    }
    if (roll < 0.55 && !isLocked('discord')) { const allies = alive().filter(o => o !== f && rel(f.id, o.id).ally); if (allies.length) { const o = pick(allies); return rivalAct('discord', [f, o], 'it breaks the alliances of your people', `${r.name} whispers poison between the ${f.adj} and the ${o.adj}.`); } }
    if (roll < 0.8 && !isLocked('revolt')) { const c = citiesOf(f.id).filter(c => c.id !== f.capital).sort((a, b) => (a.stab - (G.year - a.conqY < 30 ? 25 : 0)) - (b.stab - (G.year - b.conqY < 30 ? 25 : 0)))[0]; if (c) return rivalAct('revolt', c, G.year - c.conqY < 30 ? `${c.name} was conquered only ${G.year - c.conqY} years ago` : `stability there was only ${Math.round(c.stab)}`, `${r.name} stirs ${c.name} to rise against the ${f.name}.`); }
    if (isLocked('assassinate')) return false;
    return rivalAct('assassinate', f, `the ${f.adj} are your people`, `${r.name} guides an assassin's blade to the ruler of the ${f.name}.`);
  });
  // raising its own people
  add({ cunning: 5, wrathful: 1.5, trickster: 1.5, benevolent: 2 }[P], () => {
    if (!mine) return false;
    if (you && !isLocked('war') && !atWar(mine.id, you.id) && milPower(mine) > milPower(you) * 1.1 && chance(desperate ? 0.6 : 0.35)) return rivalAct('war', [mine, you], `the ${mine.adj} now outmatch your people (${fmt(milPower(mine))} vs ${fmt(milPower(you))})`, `${r.name} sends its people, the ${mine.name}, to war against your Chosen People!`);
    const sieged = citiesOf(mine.id).filter(c => G.tick - c.besieged < 12 && !fortifyBlock(c)).sort((a, b) => b.pop - a.pop)[0];
    if (sieged && (mine.armsCD || 0) <= G.year && citiesOf(mine.id).filter(c => G.tick - c.besieged < 12).length >= 2 && chance(0.5)) return rivalAct('callArms', mine, `the ${mine.adj} are invaded`, `${r.name} calls its people, the ${mine.name}, to arms.`);
    if (sieged) return rivalAct('fortify', sieged, `${sieged.name} is under siege`, `${r.name} raises the walls of ${sieged.name}, city of its people.`);
    if (mine._atWar && mine.patronArms <= G.year) return rivalAct('blessArms', mine, 'its people are at war', `${r.name} blesses the arms of the ${mine.name}.`);
    if (!isLocked('submit') && vassalCount(RIVAL) < (G.year >= 300 ? 2 : 1) + (P === 'cunning' ? 1 : 0) && chance(P === 'cunning' ? 0.35 : 0.15)) {
      const weak = alive().filter(o => o !== mine && !o.horde && o.vassalOf == null && !isChosen(o.id) && rel(mine.id, o.id).met && milPower(mine) >= milPower(o) * 3.1).sort((a, b) => b.st.pop - a.st.pop)[0];
      if (weak) return rivalAct('submit', [mine, weak], `the ${weak.adj} are less than half as strong`, `${r.name} makes the ${weak.name} kneel to its people, the ${mine.name}.`);
    }
    if (chance(0.3)) { const bc = citiesOf(mine.id).filter(c => c.sc >= 2 && (c.b.barracks || 0) < 3).sort((a, b) => b.pop - a.pop)[0]; if (bc) return rivalAct('barracks', bc, 'it arms its people', `${r.name} raises a war camp beside ${bc.name}.`); }
    const sick = citiesOf(mine.id).find(c => c.plague > 0), hungry = citiesOf(mine.id).find(c => c.starving > 2);
    if (sick) return rivalAct('heal', sick, 'its people are sick', `${r.name} heals its people in ${sick.name}.`);
    if (hungry) return rivalAct('harvest', hungry, 'its people are starving', `${r.name} fills the granaries of its people in ${hungry.name}.`);
    const k = pick(['enlighten', 'golden', 'gold', 'enlighten', 'favor'].filter(k => !isLocked(k)));
    return rivalAct(k, mine, 'the rival raises its people', `${r.name} ${({ enlighten: 'grants new knowledge to', golden: 'begins a golden age for', gold: 'fills the treasury of', favor: 'fills with contentment' })[k]} its people, the ${mine.name}.`);
  });
  // one act a turn; two when its treasury of belief is full
  let acts = r.belief > 450 ? 2 : 1;
  for (let n = 0; n < 4 && plan.length && acts > 0; n++) {
    const tot = plan.reduce((t, p) => t + p[0], 0); let x = rnd() * tot, i = 0;
    for (; i < plan.length - 1; i++) { x -= plan[i][0]; if (x <= 0) break; }
    const [, fn] = plan.splice(i, 1)[0];
    if (fn()) acts--;
  }
}

// ---------------- prayers ----------------
// Your people and the nations of your faith pray to you. Prayers wait quietly in a tray for a few game
// years; time never slows for them. With auto-answer on, you answer every prayer you can afford.
function prayerYear() {
  const gs = G.gods;
  // prayers that waited too long fade
  for (const p of gs.prayers.slice()) {
    const civ = G.civs[p.civId];
    if (!civ || !civ.alive || !prayerTarget(p)) { dropPrayer(p); continue; }
    if (p.until <= G.year) ignorePrayer(p.id, true);
  }
  if (gs.autoPray) for (const p of gs.prayers.slice()) if (gs.sandbox || gs.belief >= powerCost(p.k) + 10) answerPrayer(p.id, true);
  if (gs.choosing || gs.outcome && gs.goal !== 'none' || gs.prayers.length >= 3 || G.year - gs.lastPrayY < 4) { updatePrayerTray(); return; }
  const cand = alive().filter(c => !c.horde && citiesOf(c.id).length && (c.id === G.patron || civGod(c) === YOU) && !gs.prayers.some(p => p.civId === c.id));
  if (cand.length && chance(0.55)) {
    const civ = weightedPick(cand, c => Math.sqrt(c.st.pop + 1) * (c.id === G.patron ? 3 : 1));
    const p = makePrayer(civ);
    if (p) {
      gs.prayers.push(p); gs.lastPrayY = G.year;
      log('god', `🙏 The ${civ.name} pray to you: ${p.text}`, { city: p.city != null ? cityMap.get(p.city) : undefined, civ: civ.id, why: civ.id === G.patron ? 'they are your Chosen People' : 'their state faith is yours' });
      if (gs.autoPray && (gs.sandbox || gs.belief >= powerCost(p.k) + 10)) answerPrayer(p.id, true);
    }
  }
  updatePrayerTray();
}
function makePrayer(civ) {
  const cs = citiesOf(civ.id); const opts = [];
  const ok = k => !isLocked(k);
  const starving = cs.filter(c => c.starving > 2).sort((a, b) => b.pop - a.pop)[0];
  if (starving) opts.push({ k: 'harvest', city: starving.id, icon: '🌾', text: `“Our children starve in ${starving.name}. Send us a bountiful harvest!”` });
  const sick = cs.find(c => c.plague);
  if (sick) opts.push({ k: 'heal', city: sick.id, icon: '💖', text: `“A plague ravages ${sick.name}. Heal us, merciful one!”` });
  const sieged = cs.filter(c => G.tick - c.besieged < 6).sort((a, b) => b.pop - a.pop)[0];
  if (sieged && civ.patronArms <= G.year) opts.push({ k: 'blessArms', civ: civ.id, icon: '🛡️', text: `“The enemy is at the gates of ${sieged.name}. Bless our soldiers!”` });
  for (const w of G.wars) { const side = w.att.includes(civ.id) ? 1 : w.def.includes(civ.id) ? -1 : 0; if (!side) continue;
    const en = (side === 1 ? w.def : w.att).map(id => G.civs[id]).filter(c => c && c.alive && citiesOf(c.id).length);
    if (warScore(w) * side < -20 && civ.patronArms <= G.year) opts.push({ k: 'blessArms', civ: civ.id, icon: '🛡️', text: `“We are losing the ${w.name}. Give strength to our arms!”` });
    if (en.length && ok('smite')) { const E = pick(en); const tc = citiesOf(E.id).sort((a, b) => b.pop - a.pop)[0]; opts.push({ k: 'smite', city: tc.id, foe: E.id, icon: '⚡', text: `“Strike down the ${E.adj}, who make war on us! Let lightning fall on ${tc.name}!”` }); }
    break; }
  const avg = cs.reduce((t, c) => t + c.stab, 0) / cs.length;
  if (avg < 38) opts.push({ k: 'favor', civ: civ.id, icon: '🌟', text: `“Our people are restless and angry. Grant us peace of heart!”` });
  if (civ.ruler && civ.ruler.age >= 62) opts.push({ k: 'longlife', civ: civ.id, icon: '⏳', text: `“Our beloved ${rulerTitle(civ)} ${rulerName(civ)} grows old (age ${civ.ruler.age}). Grant them long life!”` });
  if (rivalOn()) { const m = G.gods.missions.find(m => m.g === RIVAL && m.until > G.year && cs.some(c => Math.abs(c.x - m.x) + Math.abs(c.y - m.y) <= MISSION_R)); if (m && !isWarded(civ.id)) opts.push({ k: 'ward', civ: civ.id, icon: '🧿', text: `“Preachers of ${G.gods.rival.name} walk among us near ${m.name}. Protect us from the false god!”` }); }
  if (!civ._atWar && avg > 55 && chance(0.4) && ok('golden')) opts.push({ k: 'golden', civ: civ.id, icon: '✨', text: `“We have kept faith with you. Grant us an age of glory!”` });
  if (civ.techs < TECHS.length && chance(0.3) && ok('enlighten')) opts.push({ k: 'enlighten', civ: civ.id, icon: '📜', text: `“Our scholars seek wisdom. Reveal to us the secrets of ${TECHS[civ.techs].n}!”` });
  if (!civ._atWar && chance(0.25)) opts.push({ k: 'gold', civ: civ.id, icon: '💰', text: `“Our treasury is bare. Fill it, and we will build temples to your name!”` });
  if (!opts.length) return null;
  const o = pick(opts);
  return Object.assign(o, { id: (G._prayId = (G._prayId || 0) + 1), civId: civ.id, cost: powerCost(o.k), until: G.year + PRAYER_YEARS });
}
function prayerTarget(p) {
  if (p.city != null) return cityMap.get(p.city) || null;
  return G.civs[p.civ] && G.civs[p.civ].alive ? G.civs[p.civ] : null;
}
function longLife(civ) {
  if (!civ || !civ.ruler) return false;
  civ.ruler.age = Math.max(30, civ.ruler.age - 15); civ.ruler.blessedLife = true;
  log('god', `⏳ ${rulerTitle(civ)} ${rulerName(civ)} of the ${civ.name} is granted long life by the gods.`, { civ: civ.id });
  return true;
}
const findPrayer = id => G.gods.prayers.find(p => p.id === id) || (id == null ? G.gods.prayers[0] : null);
function dropPrayer(p) { const a = G.gods.prayers; const i = a.indexOf(p); if (i >= 0) a.splice(i, 1); updatePrayerTray(); }
function answerPrayer(id, auto) {
  const gs = G.gods, p = findPrayer(id); if (!p) return false;
  const civ = G.civs[p.civId], tgt = prayerTarget(p);
  if (!civ || !civ.alive || !tgt) { dropPrayer(p); if (!auto) toast('The prayer fades — those who prayed are gone.'); return false; }
  if (auto ? !(gs.sandbox || gs.belief >= powerCost(p.k)) || isLocked(p.k) : !canPay(YOU, p.k)) return false;
  let r;
  if (p.k === 'longlife') { r = longLife(civ); if (r) { pay(YOU, 'longlife'); recordDeed('longlife', null, null, [], [civ.id]); } }
  else if (tgt.tiles && (p.k === 'harvest' || p.k === 'heal')) r = Powers[p.k](tgt.x, tgt.y);
  else r = Powers[p.k](tgt);
  if (r === false || r === 'nobelief') { if (r === false && !auto) toast('The gods’ will finds no purchase there — try again or dismiss the prayer.'); if (r === false && auto) dropPrayer(p); return false; }
  civ.fervorY = G.year + FERVOR_YEARS; gs.answered++;
  log('god', `${auto ? '🙏 (auto) ' : ''}You answer the prayers of the ${civ.name}. Their faith burns brighter, and spreads faster from their lands.`, { civ: civ.id, civs: [civ.id], why: `${p.text.replace(/[“”]/g, '')} — for ${FERVOR_YEARS} years their cities spread their faith 50% more strongly` });
  dropPrayer(p);
  return true;
}
function ignorePrayer(id, expired) {
  const gs = G.gods, p = findPrayer(id); if (!p) return;
  const civ = G.civs[p.civId];
  if (civ && civ.alive) civ.fervorY = 0;
  gs.ignored++;
  // the rival may answer in your place, and send its preachers in with the miracle
  const r = gs.rival, tgt = prayerTarget(p);
  if (rivalOn() && civ && civ.alive && tgt && p.k !== 'longlife' && p.k !== 'ward' && !isWarded(civ.id) && !isLocked(p.k)) {
    const willing = { benevolent: 0.85, cunning: 0.5, trickster: 0.3, wrathful: 0.2 }[r.pers];
    if (chance(willing) && r.belief >= powerCost(p.k) + 20 && rivalAct(p.k, tgt, `you left their prayer unanswered`, `The ${civ.name} prayed to you and heard nothing. ${r.name} answered instead.`)) {
      const cap = cityMap.get(civ.capital);
      if (cap && mainFaith(RIVAL) >= 0) { G.gods.missions.push({ g: RIVAL, x: cap.x, y: cap.y, until: G.year + MISSION_YEARS, city: cap.id, name: cap.name }); }
      gs.stolen++; r.answered++;
    }
  }
  if (expired && civ) log('god', `The ${civ.name} prayed and no answer came. Their faithful lose heart.`, { civ: civ.id });
  dropPrayer(p);
}
function setAutoPray(on) { G.gods.autoPray = !!on; updatePrayerTray(); if (on) for (const p of G.gods.prayers.slice()) answerPrayer(p.id, true); }

// ---------------- decrees: the course you set for your people ----------------
const DECREES = {
  expand: { n: 'Expand', icon: '🏕️', d: 'twice the settlers, one more settler party at a time; gold buys each party tools and stores, so it founds a bigger town', gold: 'settlers' },
  fortify: { n: 'Fortify', icon: '🏰', d: '+60% garrisons, walls and barracks built first, +6 stability, slow to start wars; 14% of the treasury a year goes on border walls, forts and towers', gold: 'defence' },
  prosper: { n: 'Prosper', icon: '🌾', d: '+20% births, +6 stability, slow to start wars; 6% of the treasury a year buys grain for the hungriest towns', gold: 'grants' },
  crusade: { n: 'Crusade', icon: '⚔️', d: 'wars on other faiths three times as likely, armies +15% stronger, barracks built first, −4 stability; at war, 8% of the treasury a year buys a siege train that breaks walls 50% faster', gold: 'warchest' },
};
const DECREE_YEARS = 10; // how long before a decree can be changed again
function decreeOf(civ) {
  if (!civ || !G || !G.gods) return null;
  if (civ.id === G.patron) return G.gods.decree || null;
  const r = G.gods.rival; if (r && !r.gone && civ.id === r.chosen) return r.decree || null;
  return null;
}
function setDecree(k) {
  ensureGods(); const gs = G.gods, me = peopleOf(YOU);
  if (!me) { toast('You have no Chosen People to command.'); return false; }
  if (k && !DECREES[k]) return false;
  if ((gs.decreeY || -99) + DECREE_YEARS > G.year && gs.decree && !gs.sandbox) { toast(`Your people are still following the last decree: you can change it in year ${gs.decreeY + DECREE_YEARS}.`); return false; }
  gs.decree = k || null; gs.decreeY = G.year;
  log('god', k ? `${DECREES[k].icon} You decree that the ${me.name} shall ${DECREES[k].n.toLowerCase()}: ${DECREES[k].d}.` : `The ${me.name} are freed from your decree.`, { civ: me.id, major: true });
  if (typeof renderPanel === 'function') renderPanel(true);
  return true;
}
function decreeHtml() {
  const gs = G.gods; if (!peopleOf(YOU)) return '';
  const locked = gs.decree && (gs.decreeY || -99) + DECREE_YEARS > G.year;
  const me = peopleOf(YOU), gk = gs.decree && DECREES[gs.decree].gold, spent = gk && me && me.ledPrev && me.ledPrev.out ? me.ledPrev.out[gk] || 0 : 0;
  return `<div class="decrees"><div class="rs"><b>Decree for your people</b>${locked ? ` <small class="dim">(can change in year ${gs.decreeY + DECREE_YEARS})</small>` : ''}</div><div class="dbtns">${Object.entries(DECREES).map(([k, D]) => `<button class="${gs.decree === k ? 'on' : ''}" ${locked && gs.decree !== k ? 'disabled' : ''} data-act="decree:${k}" title="${esc(D.d)}">${D.icon} ${D.n}</button>`).join('')}</div>${gs.decree ? `<div class="rs dim">${DECREES[gs.decree].icon} ${esc(DECREES[gs.decree].d)}</div>` : '<div class="rs dim">No decree: your people follow their own nature.</div>'}${gk ? `<div class="rs dim">💰 Last year the decree spent <b>${fmt(spent)}</b> gold on ${esc(LEDGER_OUT[gk] || gk).toLowerCase()}.</div>` : ''}</div>`;
}

// ---------------- temperaments ----------------
// Every nation has a temperament, drawn from its traits the first time it is asked for. It shapes how often it
// starts wars, how readily it makes peace, how far it expands and how hard it preaches.
const TEMPERS = {
  aggressive: { n: 'Aggressive', icon: '🗡️', d: 'starts wars far more often and is slow to make peace' },
  peaceful: { n: 'Peaceful', icon: '🕊️', d: 'rarely starts wars and makes peace quickly' },
  reserved: { n: 'Reserved', icon: '🏔️', d: 'keeps to itself: few wars, slow to expand' },
  antagonistic: { n: 'Antagonistic', icon: '😠', d: 'quarrelsome: picks fights with its neighbours' },
  mercantile: { n: 'Mercantile', icon: '⚖️', d: 'prefers trade to war and makes peace readily' },
  zealous: { n: 'Zealous', icon: '🔥', d: 'its faith spreads 35% harder, and it makes holy war on other faiths' },
};
function temperOf(civ) {
  if (!civ) return '';
  if (civ.temper) return civ.temper;
  if (civ.horde) return (civ.temper = 'aggressive');
  const t = civ.traits || {};
  const w = { aggressive: 0.3 + (t.agg || 0) * 2, peaceful: 0.3 + (1 - (t.agg || 0)) * 1.5, reserved: 0.4 + (1 - (t.exp || 0)) * 0.8, antagonistic: 0.25 + (t.agg || 0) * 0.8, mercantile: 0.3 + (t.com || 0) * 1.6, zealous: 0.3 + (t.pie || 0) * 1.6 };
  const ks = Object.keys(w); let x = ((civ.id * 2654435761) % 1000) / 1000 * ks.reduce((s, k) => s + w[k], 0); // stable: the same nation always gets the same temperament
  for (const k of ks) { x -= w[k]; if (x <= 0) return (civ.temper = k); }
  return (civ.temper = 'reserved');
}

// ---------------- vassals ----------------
// A vassal whose overlord grows weak, or dies, breaks free.
const VASSAL_YEARS = 450; // a vassal is bound for this long at most; it can break free sooner if its overlord weakens
function vassalYearsLeft(v) { return v.vassalOf == null ? 0 : Math.max(0, (v.vassalY || G.year) + VASSAL_YEARS - G.year); }
function vassalYear() {
  for (const v of alive()) {
    if (v.vassalOf == null) continue;
    const o = G.civs[v.vassalOf];
    if (!o || !o.alive) { v.vassalOf = null; R.ovDirty = true; continue; }
    if (vassalYearsLeft(v) <= 0) {
      v.vassalOf = null; R.ovDirty = true;
      log('diplo', `⛓️ After ${VASSAL_YEARS} years the ${v.name} are released from their oath to the ${o.name}.`, { civ: v.id, civs: [o.id, v.id], city: cityMap.get(v.capital), major: true });
      continue;
    }
    if (milPower(o) < milPower(v) * 1.1 && chance(0.15)) {
      v.vassalOf = null; R.ovDirty = true; const r = rel(o.id, v.id); r.ally = false; r.pact = 0;
      log('diplo', `⛓️ The ${v.name} throw off the rule of the ${o.name}: their overlord has grown too weak to hold them.`, { civ: v.id, civs: [o.id, v.id], city: cityMap.get(v.capital), major: true, why: `${fmt(milPower(o))} against ${fmt(milPower(v))}` });
    }
  }
}

// ---------------- Holy War ----------------
// A city conquered by a nation whose state faith belongs to a god takes up that faith at once.
function holyConquest(c, neu, old) {
  if (!G.gods || neu.horde || neu.religion < 0) return;
  const g = civGod(neu); if (g !== YOU && g !== RIVAL) return;
  if (c.faith === neu.religion) return;
  const was = c.faith >= 0 && G.religions[c.faith] ? G.religions[c.faith].name : 'no faith';
  c.faith = neu.religion;
  log(g === YOU ? 'god' : 'rival', `${g === YOU ? '⚔️🕯️' : '👁️'} Conquered by the ${neu.adj}, ${c.name} is made to take up the ${G.religions[neu.religion].name} (it followed ${was}).`, { city: c, civ: neu.id, civs: [neu.id, old.id], why: 'Holy War: those who conquer in a god’s name bring its faith' });
}

// ---------------- why your people lose cities ----------------
// Every year: which of your people's cities are gone, to whom, and why. Told in the chronicle, a note,
// and the God tab, so a shrinking realm is never a mystery.
function trackLosses() {
  const gs = G.gods, me = peopleOf(YOU);
  if (!me) { gs.myCities = []; return; }
  const now = citiesOf(me.id).map(c => c.id), prev = gs.myCities || now;
  gs.myCities = now; gs.losses = gs.losses || []; gs.myAt = gs.myAt || {};
  const at = gs.myAt; for (const c of citiesOf(me.id)) at[c.id] = [c.name, c.x, c.y];
  const lost = [];
  for (const id of prev) {
    if (now.includes(id)) continue;
    const c = cityMap.get(id);
    let why, to = null;
    if (!c) why = 'destroyed';
    else {
      to = G.civs[c.civ];
      const h = (c.hist || []).slice(-3).reverse().find(t => +t.split(':')[0] >= G.year - 1) || '';
      why = /Conquered/.test(h) ? 'conquered' : /Annexed|Ceded/.test(h) ? 'lost by treaty' : /Joined|independ/i.test(h) ? 'rose in revolt' : 'broke away';
    }
    const name = c ? c.name : (at[id] ? at[id][0] : 'a city');
    const text = `${name} — ${why}${to ? ` (now ${to.name})` : ''}`;
    lost.push(text); gs.losses.push({ y: G.year, t: text, id, x: at[id] ? at[id][1] : 0, yy: at[id] ? at[id][2] : 0 }); delete at[id]; if (gs.losses.length > 12) gs.losses.shift();
    log('god', `🏳️ Your people lose ${name}: ${why}${to ? `, and it now belongs to the ${to.name}` : ''}.`, { city: c || undefined, civ: me.id, civs: to ? [me.id, to.id] : [me.id], major: true, why: why === 'rose in revolt' ? `stability had fallen too low${c ? ': ' + (typeof stabWhy === 'function' ? stabWhy(c) : '') : ''}` : why === 'conquered' ? 'taken in war' : '' });
  }
  if (lost.length) toast(`🏳️ The ${esc(me.name)} lost ${lost.length > 1 ? lost.length + ' cities' : esc(lost[0])}${lost.length > 1 ? ': ' + esc(lost.join('; ')) : ''}`, 'rival');
}

// ---------------- pause cards ----------------
// Big moments stop the game with a card you dismiss. They can be turned off (the setting is kept in the browser).
const cardsOn = () => { try { return localStorage.getItem('genesis_cards') !== '0'; } catch (e) { return true; } };
function setCardsOn(on) { try { localStorage.setItem('genesis_cards', on ? '1' : '0'); } catch (e) { } }
function godCard(icon, title, body, cls) {
  if (typeof document === 'undefined' || !G || G._noCards) return;
  if (G.gods && G.gods.sandbox) { toast(`${icon} ${title}`, cls === 'rival' ? 'rival' : 'god'); return; } // sandbox: notes, never a pause
  if (!cardsOn()) { toast(`${icon} ${title}`, cls === 'rival' ? 'rival' : 'god'); return; }
  (UI.cardQ = UI.cardQ || []).push({ icon, title, body, cls });
  if (UI.cardQ.length > 6) UI.cardQ.splice(0, UI.cardQ.length - 6);
  if (!UI.cardOpen) nextCard();
}
function nextCard() {
  const c = UI.cardQ && UI.cardQ.shift();
  let el = $('#godcard');
  if (!c) { UI.cardOpen = false; if (el) el.classList.remove('show'); if (UI.cardResume) { setSpeed(UI.cardResume); UI.cardResume = 0; } return; }
  if (!el) { el = h('div', { id: 'godcard' }); document.body.appendChild(el); }
  if (!UI.cardOpen && UI.speed > 0) UI.cardResume = UI.speed;
  UI.cardOpen = true; setSpeed(0); if (typeof sfx === 'function') sfx('card', null, null, { gap: 0.5 });
  const more = UI.cardQ.length;
  el.innerHTML = `<div class="gc-box panel ${c.cls || ''}"><div class="gc-i">${c.icon}</div><div class="gc-h">${c.title}</div><div class="gc-y">Year ${G.year}</div><div class="gc-t">${c.body}</div>
    <div class="gc-b"><label title="Turn these cards off: big moments then appear as short notes and the game keeps running"><input type="checkbox" id="gcOn" ${cardsOn() ? 'checked' : ''}> Pause for big moments</label><button class="primary" id="gcOk">${more ? `Next (${more})` : 'Continue ▶'}</button></div></div>`;
  el.classList.add('show');
  $('#gcOk').onclick = e => { e.stopPropagation(); nextCard(); };
  $('#gcOn').onchange = e => { setCardsOn(e.target.checked); };
  setTimeout(() => { const b = $('#gcOk'); if (b) b.focus(); }, 0);
}
// the moments worth stopping for: new ages, the rival's faith passing marks, wars on your people, the Reckoning
function watchStory() {
  const gs = G.gods; if (!inContest() || !gs.started) return;
  // a new age
  const ai = AGES.indexOf(ageOf(G.year));
  if (ai > (gs.age || 0)) {
    gs.age = ai; const A = AGES[ai];
    log('god', `${A.icon} The ${A.n} begins. ${A.d}`, { major: true, why: `unlocked: ${A.k.map(powerLabel).join(', ')}` });
    godCard(A.icon, `The ${A.n} begins`, `${esc(A.d)}<div class="gc-un">${A.k.map(k => `<span>${(typeof TOOL_ICON !== 'undefined' && TOOL_ICON[k]) || '✨'} ${esc(powerLabel(k))}</span>`).join('')}</div>${rivalOn() ? `<div class="gc-n">${esc(gs.rival.name)} gains these powers too.</div>` : ''}${ai + 1 < AGES.length ? `<div class="gc-n">Next: the ${AGES[ai + 1].n}, in year ${AGES[ai + 1].y}.</div>` : ''}`, 'god');
  }
  // the rival's faith (or its people's share of cities, in Empire) passes 15%, 30%, 45%
  if (rivalOn()) {
    const v = goalProgress(RIVAL), marks = [0.15, 0.3, 0.45];
    let m = 0; for (const t of marks) if (v >= t) m = t;
    if (G.year < 30) gs.rwarn = Math.max(gs.rwarn || 0, m); // where it starts is no news: only marks it passes later
    else if (m > (gs.rwarn || 0)) {
      gs.rwarn = m;
      const what = gs.goal === 'empire' ? `${esc(gs.rival.name)}’s people now rule <b>${Math.round(v * 100)}%</b> of the world’s cities` : `${esc(gs.rival.name)}’s faith is now followed by <b>${Math.round(v * 100)}%</b> of the world’s people`;
      godCard('👁️', `The rival passes ${Math.round(m * 100)}%`, `${what}. Its goal is ${Math.round(GOALS[gs.goal].target * 100)}%.`, 'rival');
    } else if (v < (gs.rwarn || 0) - 0.08) gs.rwarn = marks.filter(t => t <= v).pop() || 0; // it fell back: warn again if it climbs
  }
  // the rival's people make war on yours
  const you = peopleOf(YOU), riv = peopleOf(RIVAL);
  if (you && riv) for (const w of G.wars) {
    if (gs.warsSeen.includes(w.id)) continue;
    const vs = (w.att.includes(riv.id) && w.def.includes(you.id)) || (w.att.includes(you.id) && w.def.includes(riv.id));
    if (!vs) continue;
    gs.warsSeen.push(w.id); if (gs.warsSeen.length > 40) gs.warsSeen.shift();
    if (w.att[0] === riv.id || w.att.includes(riv.id)) godCard('⚔️', `${esc(gs.rival.name)}’s people declare war on yours`, `The <b>${esc(riv.name)}</b> march against your Chosen People, the <b>${esc(you.name)}</b>: the ${esc(w.name)}. Strength ${fmt(milPower(riv))} against ${fmt(milPower(you))}.`, 'rival');
  }
  // the Reckoning draws near
  if (!gs.reckWarn && G.year >= (gs.reckon || RECKONING) - 50) {
    gs.reckWarn = true;
    const y = goalProgress(YOU), rv = rivalOn() ? goalProgress(RIVAL) : 0;
    godCard('⏳', 'The Reckoning is 50 years away', `In year ${RECKONING}, if no god has won, the one nearer its goal wins. Now: you <b>${Math.round(y * 100)}%</b>${rivalOn() ? `, ${esc(gs.rival.name)} <b>${Math.round(rv * 100)}%</b>` : ''}.`, y >= rv ? 'god' : 'rival');
  }
}

// ---------------- "Your story": the chronicle of your side of the war ----------------
let _storyCache = null;
function storyOK(e) {
  if (!G.gods) return true;
  if (e.cat === 'god' || e.cat === 'rival') return true;
  if (!_storyCache || _storyCache.t !== G.tick || _storyCache.G !== G) {
    const s = new Set(); if (G.patron >= 0) s.add(G.patron);
    const r = G.gods.rival; if (r && r.chosen >= 0) s.add(r.chosen);
    for (const c of G.civs) if (c.alive && !c.horde) { const g = civGod(c); if (g === YOU || g === RIVAL) s.add(c.id); }
    _storyCache = { t: G.tick, G, s };
  }
  if (e.civs) { for (const id of e.civs) if (_storyCache.s.has(id)) return true; }
  else if (e.civ != null && _storyCache.s.has(e.civ)) return true;
  if (e.city != null) { const c = cityMap.get(e.city); if (c && (cityGod(c) === YOU || cityGod(c) === RIVAL)) return true; }
  return false;
}

// ---------------- UI: prayer card, top bar, God tab, map mode ----------------
// the prayer tray: a small list at the top of the screen; it never stops or slows the world
function updatePrayerTray() {
  if (typeof document === 'undefined' || !G || !G.gods) return;
  const gs = G.gods; let el = $('#prayers');
  const om = gs.omens || [];
  const cq = G.cata;
  if (!gs.prayers.length && !om.length && !cq) { if (el) el.classList.remove('show'); return; }
  if (!el) {
    el = h('div', { id: 'prayers', class: 'panel' }); document.body.appendChild(el);
    el.addEventListener('click', e => {
      const b = e.target.closest('[data-pr]'); if (!b) return; e.stopPropagation();
      const [act, id] = b.dataset.pr.split(':');
      if (act === 'cata') lessenCata(); else if (act === 'cg') { const q = G.cata; if (q) { flyTo(q.x + 0.5, q.y + 0.5, Math.max(R.cam.z, 6)); pingAt(q.x, q.y, CATA[q.k].icon, '#ff7a4a'); } } else if (act === 'dis') dispelOmen(+id); else if (act === 'og') { const o = (G.gods.omens || []).find(x => x.id === +id), c = o && (o.city != null ? cityMap.get(o.city) : o.civ != null && G.civs[o.civ] ? cityMap.get(G.civs[o.civ].capital) : null); if (c) { flyTo(c.x + 0.5, c.y + 0.5, 7); pingAt(c.x, c.y, '👁️', '#b47cff'); } }
      else if (act === 'yes') answerPrayer(+id); else if (act === 'no') ignorePrayer(+id, false); else if (act === 'go') { const p = findPrayer(+id), t = p && prayerTarget(p); if (t) { const c = t.tiles ? t : cityMap.get(t.capital); if (c) { flyTo(c.x + 0.5, c.y + 0.5, 7); pingAt(c.x, c.y, '🙏', '#ffd76a'); } } }
    });
    el.addEventListener('change', e => { if (e.target.id === 'prAuto') setAutoPray(e.target.checked); });
  }
  const cataHtml = cq ? `<div class="pt-h om">${CATA[cq.k].icon} Catastrophe coming</div><div class="pt-r om"><span class="pt-i" data-pr="cg:${cq.id}" title="Show where">${CATA[cq.k].icon}</span><span class="pt-t" data-pr="cg:${cq.id}" title="${esc(CATA[cq.k].sign)}"><b>${esc(CATA[cq.k].n)}</b>${cq.near ? ` near ${esc(cq.near)}` : ''}${cq.lessened ? ' <small class="dim">(lessened)</small>' : ''}</span><span class="pt-y">${Math.max(0, cq.due - G.year)}y</span>${cq.lessened ? '' : `<button class="primary" data-pr="cata:${cq.id}" ${gs.sandbox || gs.belief >= CATA_LESSEN ? '' : 'disabled'} title="Lessen it: it strikes at half strength">✨${CATA_LESSEN}</button>`}</div>` : '';
  el.innerHTML = cataHtml + (om.length ? `<div class="pt-h om">👁️ Omens <small>${om.length}</small></div>` + om.map(o => { const c = o.city != null ? cityMap.get(o.city) : null, v = o.civ != null ? G.civs[o.civ] : null, can = gs.sandbox || gs.belief >= o.cost;
      return `<div class="pt-r om"><span class="pt-i" data-pr="og:${o.id}" title="Show where">👁️</span><span class="pt-t" data-pr="og:${o.id}" title="${esc(o.text)}">${v ? flagHtml(v, 14) + ' ' : ''}<b>${esc(OMEN_WHAT[o.k])}</b> on ${esc(c ? c.name : v ? v.name : '?')}${v && isWarded(v.id) ? ' · 🧿 warded' : ''}</span><span class="pt-y" title="Years before it strikes">${Math.max(0, o.due - G.year)}y</span><button class="primary" data-pr="dis:${o.id}" ${can ? '' : 'disabled'} title="Dispel it">✨${o.cost}</button></div>`; }).join('') : '') + (gs.prayers.length ? `<div class="pt-h">🙏 Prayers <small>${gs.prayers.length}</small><label title="Answer every prayer automatically whenever you can afford it (keeps 10 belief spare)"><input type="checkbox" id="prAuto" ${gs.autoPray ? 'checked' : ''}> auto-answer</label></div>` : '') +
    gs.prayers.map(p => { const civ = G.civs[p.civId]; if (!civ) return ''; const cost = powerCost(p.k), can = gs.sandbox || gs.belief >= cost, left = Math.max(0, p.until - G.year);
      return `<div class="pt-r${civ.id === G.patron ? ' mine' : ''}"><span class="pt-i" data-pr="go:${p.id}" title="Show where">${p.icon}</span><span class="pt-t" data-pr="go:${p.id}" title="${esc(p.text)}">${flagHtml(civ, 14)} <b>${esc(civ.adj)}</b> ${esc(p.text.replace(/[“”]/g, ''))}</span><span class="pt-y" title="Years before the prayer fades">${left}y</span><button class="primary" data-pr="yes:${p.id}" ${can ? '' : 'disabled'} title="${esc(POWER_NAME[p.k] || p.k)}: their faith spreads 50% faster for ${FERVOR_YEARS} years">${gs.sandbox ? 'Answer' : '✨' + cost}</button><button data-pr="no:${p.id}" title="Ignore${rivalOn() ? ` — ${esc(gs.rival.name)} may answer instead` : ''}">✕</button></div>`; }).join('');
  el.classList.add('show');
}
// (kept for older callers)
function showPrayer() { updatePrayerTray(); }
function hidePrayer() { const el = $('#prayers'); if (el) el.classList.remove('show'); }
function updatePrayerBar() { updatePrayerTray(); }
// cheap refresh, every few frames: enable the Answer buttons you can now afford
function prayerAfford() {
  if (!G || !G.gods || !G.gods.prayers.length) return;
  document.querySelectorAll('#prayers [data-pr^="yes:"]').forEach(b => { const p = findPrayer(+b.dataset.pr.split(':')[1]); if (p) b.disabled = !(G.gods.sandbox || G.gods.belief >= powerCost(p.k)); });
}
function incomeTip() {
  const gs = G.gods, [a, b, c, t = 0] = gs.inc || [6, 0, 0, 0];
  const rp = incomeRamp(), raw = a + b + c + t;
  return `Belief each year: ${a.toFixed(0)} base${gs.floor ? ` (raised to the early minimum of ${EARLY_FLOOR} a year until year ${INCOME_RAMP_Y})` : a > 6 ? ' (6 + tribute from your vassals)' : ''} + ${b.toFixed(0)} from your faith (${Math.round(gs.share[0] * 100)}% of the world follows it) + ${c.toFixed(0)} from the size of your Chosen People + ${t.toFixed(0)} tithe (gold from nations of your faith) = ${raw.toFixed(0)}${raw > SOFT_INC ? `, of which everything above ${SOFT_INC} counts half: +${softIncome(raw).toFixed(0)}` : ''}.${rp < 1 ? ` In the early years faith and people pay only ${Math.round(rp * 100)}% (full by year ${INCOME_RAMP_Y}).` : ''} You can hold at most ${BELIEF_CAP}.`;
}
function titheHtml() {
  const gs = G.gods, by = (gs.titheBy || [[]])[0] || [], gold = (gs.titheGold || [0])[0] || 0;
  if (!by.length) return `<div class="rs dim">💰 <b>Tithe:</b> no nation has your faith as its state faith yet, so no gold comes to your temples. Spread your faith to a rich nation and it will pay you.</div>`;
  return `<div class="rs">💰 <b>Tithe:</b> ${fmt(gold)} gold a year from ${by.map(([id, t]) => `${civTag(G.civs[id], true)} <small>${fmt(t)}</small>`).join(', ')} → <b>+${((gs.inc || [])[3] || 0).toFixed(0)} belief</b>. The richer your faithful nations (mines, oil, trade), the more they give.</div>`;
}
const beliefFull = () => !G.gods.sandbox && G.gods.belief >= BELIEF_CAP * 0.97;
function beliefPill() {
  ensureGods();
  const gs = G.gods, r = gs.rival;
  const T = GOALS[gs.goal];
  const pc = g => Math.round(goalProgress(g) * 100);
  return `<span class="belief${beliefFull() ? ' full' : ''}" data-act="tab:god" title="${gs.sandbox ? 'Sandbox: powers are free.' : (beliefFull() ? 'FULL: anything more you earn is lost. Spend some belief! ' : '') + esc(incomeTip())}">✨ ${gs.sandbox ? 'Sandbox' : `${Math.floor(gs.belief)}${beliefFull() ? ' <b class="fulltag">FULL</b>' : ''} <small>+${gs.income.toFixed(0)}/yr</small>`}</span>`
    + `<span class="contest" data-act="tab:god" title="${gs.goal === 'none' ? 'Share of the world’s people following each god’s faith' : `${T.n}: win when ${T.d}`}"><b class="cy">${pc(YOU)}%</b>${r && !r.gone ? ` <i>vs</i> <b class="cr">👁️ ${pc(RIVAL)}%</b>` : ''}${gs.goal !== 'none' ? ` <i class="tgt">→ ${Math.round(T.target * 100)}%</i>` : ''}</span>`;
}
function raceBar(g, label, cls) {
  const T = GOALS[G.gods.goal].target, v = goalProgress(g);
  const a = G.gods.asc && G.gods.asc[g] >= 0 && !G.gods.outcome ? `<span class="asc">⏳ ${ASC_YEARS - (G.year - G.gods.asc[g])}y to hold</span>` : '';
  return `<div class="race"><div class="race-l">${label}${a}<b>${Math.round(v * 100)}%</b></div><div class="godbar"><i class="${cls}" style="width:${clamp(v / (G.gods.goal === 'none' ? 1 : T * 1.15), 0, 1) * 100}%"></i>${G.gods.goal !== 'none' ? `<em class="goal" style="left:${100 / 1.15}%"></em>` : ''}</div></div>`;
}
// Holy Scripture and shrines, in the God tab
function faithToolsHtml() {
  const gs = G.gods; if (gs.goal === 'none' && !gs.sandbox && mainFaith(YOU) < 0) return '';
  const t = gs.scripture || 0, S = SCRIPTURE[t];
  let s = stewardHtml() + `<h3>🕯️ Prophets</h3><div class="rs">${missionsLine()}</div><h3>📜 Scripture & Shrines</h3>`;
  s += `<div class="rs">${t ? `Your scripture: <b>${esc(SCRIPTURE[t - 1].n)}</b> — your faith spreads ${Math.round((SCRIPTURE[t - 1].m - 1) * 100)}% faster.` : 'Your faith has no scripture yet.'}</div>`;
  if (S) s += `<div class="acts"><button class="hl" data-act="scripture" title="${esc(S.d)} Bought once; it lasts for the rest of the game.">📜 ${esc(S.n)} · ✨${S.cost}</button></div>`;
  const live = gs.shrines.filter(sh => sh.g === YOU && shrineLive(sh)), cap = shrineCap();
  s += `<div class="rs">⛩️ Shrines: ${live.length} of ${cap}${live.length ? ' — ' + live.map(sh => { const c = cityMap.get(sh.c); return `<span class="click" data-act="city:${c.id}">${esc(c.name)}</span> (${sh.conv || 0} won)`; }).join(', ') : ''}. ${live.length < cap ? `Use ⛩️ Shrine (✨${POWER_COST.shrine}) on a city of your faith: it draws the cities within ${SHRINE_R} tiles to your faith for as long as it keeps it.` : 'Each new age allows one more.'}</div>`;
  return s;
}
// the rival's ledger, in the God tab: what it spent its belief on
function rivalDeedsHtml(r) {
  if (!r.acts.length) return '';
  const D = diffOf();
  let s = `<div class="rs" style="margin-top:6px"><b>Rival’s deeds</b> · ${D.icon} ${D.n}: it earns ${D.edge === 1 ? 'as much belief as' : Math.round((D.edge - 1) * 100) + '% more belief than'} you${r.income != null ? ` (now +${Math.round(r.income)}/yr)` : ''}. Belief spent: ${r.spentAll || 0}</div>`;
  const sp = Object.entries(r.spent || {}).filter(e => e[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 6);
  const spH = sp.length ? `<div class="rs dim">Spent on: ${sp.map(([k, v]) => `${esc(POWER_NAME[k] || powerLabel(k))} ${v}`).join(' · ')}</div>` : '';
  const row = a => `<div class="dev"${a.id != null ? ` data-act="log:${a.id}" title="Click to see where"` : ''}>${a.id != null ? '📍' : '🧿'} ${a.y}: ${esc(a.t.replace(/^👁️ /, ''))}${a.c ? ` <small class="dim">✨${a.c}</small>` : ''}</div>`;
  const acts = r.acts.slice(-12).reverse();
  s += `<div class="ract">${acts.slice(0, 4).map(row).join('')}</div>`;
  if (acts.length > 4 || spH) s += fold('rdeeds', acts.length > 4 ? `${acts.length - 4} older deeds, and what it spent on` : 'What it spent on', spH + `<div class="ract">${acts.slice(4).map(row).join('')}</div>`);
  return s;
}
function godsPanelHtml() {
  ensureGods();
  const gs = G.gods, r = gs.rival, T = GOALS[gs.goal];
  const you = peopleOf(YOU), riv = peopleOf(RIVAL);
  let s = '';
  if (gs.choosing) s += `<div class="card gold"><div class="cn">👑 Choose your Chosen People</div><div class="rs">Click a nation on the map, or let fate decide.</div></div>`;
  if (gs.outcome && gs.outcome.goal !== 'none') s += `<div class="card ${gs.outcome.win ? 'gold' : 'rival'}"><div class="cn">${gs.outcome.win ? '🏆 Victory' : '💀 Defeat'} · year ${gs.outcome.y}</div><div class="rs">${esc(gs.outcome.why)}</div><div class="rs dim">The world goes on; you can keep playing freely${gs.outcome.win ? ', or take up a new challenge in this world' : ''}.</div>${gs.outcome.win ? `<div class="acts"><button class="hl" data-act="challenge:1">⚔️ New challenge: ${GOALS[nextGoal()].icon} ${GOALS[nextGoal()].n} vs a ${nextDiff().n.toLowerCase()} rival</button></div>` : ''}</div>`;
  if (gs.laurels && gs.laurels.length) s += `<div class="rs">🏆 Victories in this world: ${gs.laurels.map(l => `${GOALS[l.goal].icon} ${GOALS[l.goal].n} <small>(year ${l.y}, ${DIFFICULTY[l.diff] ? DIFFICULTY[l.diff].n : ''})</small>`).join(' · ')}</div>`;
  s += `<h3>${gs.goal === 'none' ? 'The Gods' : `${T.icon} Goal: ${T.n}`}</h3>`;
  if (gs.goal !== 'none') s += fold('goal', `How you win or lose${G.year < RECKONING ? ` <small>· ${RECKONING - G.year} years to the reckoning</small>` : ''}`, `<div class="rs">You win when ${T.d} and hold it for ${ASC_YEARS} years (from year ${ASC_FROM}). ${rivalOn() ? `${esc(r.name)} wins the same way.` : ''} ${gs.goal === 'empire' ? `You lose if your Chosen People fall after year ${EMPIRE_RECHOOSE_Y} — in Empire there is no heir and no switching.` : 'You lose if your people fall and no city keeps your faith.'} If no god has won by <b>year ${RECKONING}</b>, the one nearer the goal wins${G.year < RECKONING ? ` (${RECKONING - G.year} years left)` : ''}.</div>`);
  if (locksOn()) {
    const A = ageOf(G.year), nx = AGES[AGES.indexOf(A) + 1];
    s += `<div class="agebox"><b>${A.icon} ${A.n}</b>${nx ? ` · next: ${nx.icon} ${nx.n} in year ${nx.y} <small>(${nx.y - G.year} years)</small> — ${nx.k.map(powerLabel).join(', ')}` : ' · every power is unlocked'}${G.year < CRADLE_Y ? `<div class="dim">🍼 Cradle years: until year ${CRADLE_Y} no nation may declare war on either god’s Chosen People.</div>` : ''}</div>`;
  }
  s += raceBar(YOU, `✨ You${gs.goal === 'empire' ? ' — your people’s share of cities' : ' — your faith'} `, 'gy');
  if (r && !r.gone) s += raceBar(RIVAL, `👁️ ${esc(r.name)} `, 'gr');
  s += `<div class="grid3"><div class="stat"><em>Belief</em><b>${gs.sandbox ? '∞' : Math.floor(gs.belief)}</b></div><div class="stat" title="${esc(incomeTip())}"><em>Income</em><b>${gs.sandbox ? '—' : '+' + gs.income.toFixed(0) + '/yr'}</b></div><div class="stat"><em>Prayers</em><b>${gs.answered}✔ ${gs.ignored}✘</b></div></div>`;
  s += foesHtml();
  if (!gs.sandbox) {
    const [a, b, c, t = 0] = gs.inc || [6, 0, 0, 0], raw = a + b + c + t;
    s += `<div class="godbar fill${beliefFull() ? ' full' : ''}" title="Belief stored, out of ${BELIEF_CAP}"><i style="width:${clamp(gs.belief / BELIEF_CAP, 0, 1) * 100}%"></i></div><div class="rs dim">${beliefFull() ? `<b style="color:#ffd76a">Your belief is full.</b> What you earn now is lost (${Math.round(gs.wastedAll || 0)} so far) — spend it, or let the steward do it. ` : `Store: ${Math.floor(gs.belief)} of ${BELIEF_CAP}.`}</div>`;
    s += fold('income', `Where your belief comes from <small>· +${gs.income.toFixed(0)}/yr</small>`, `<div class="incl"><span>${a.toFixed(0)} base${gs.floor ? ' (early minimum)' : a > 6 ? ' incl. tribute' : ''}</span><span>+ ${b.toFixed(0)} faith <small>(${Math.round(gs.share[0] * 100)}% of people)</small></span><span>+ ${c.toFixed(0)} people</span><span title="Nations whose state faith is yours give ${Math.round(TITHE_RATE * 100)}% of their gold income to your temples">+ ${t.toFixed(0)} 💰 tithe</span>${raw > SOFT_INC ? `<span title="Income above ${SOFT_INC} a year counts half">= ${softIncome(raw).toFixed(0)} <small>(above ${SOFT_INC} counts half)</small></span>` : ''}</div>` + titheHtml());
  }
  // your side
  s += `<h3>Your Side</h3>`;
  const fy = mainFaith(YOU);
  s += you ? `<div class="row click" data-act="civ:${you.id}">${flagHtml(you, 22)}<div class="grow"><div class="rn">👑 ${esc(you.name)}</div><div class="rs">${fmt(you.st.pop)} people · ${you.st.cities} cities${civGod(you) !== YOU ? ' · <b class="warn">has turned from your faith!</b>' : ''}${isWarded(you.id) ? ' · 🧿 warded' : ''}</div></div></div>` : `<div class="empty small">${gs.choosing ? 'Not chosen yet.' : 'You have no Chosen People. Use 👑 Choose Your People.'}</div>`;
  if (fy >= 0) { const R = G.religions[fy]; s += `<div class="rs">✨ Your faith: <b>${esc(R.name)}</b> · ${fmt(Math.round(gs.share[0] * 100))}% of the world · ${G.cities.filter(c => cityGod(c) === YOU).length} cities</div>`; }
  else if (you) s += `<div class="rs">You have no faith yet — 🕯️ Prophet founds one.</div>`;
  const ms = gs.missions.filter(m => m.until > G.year);
  const mm = ms.filter(m => m.g === YOU), rm = ms.filter(m => m.g === RIVAL);
  if (mm.length) s += `<div class="rs">🕯️ Your missionaries: ${mm.map(m => `<span class="click" data-act="goto:${m.x}:${m.y}">${esc(m.name)}</span> (${m.until - G.year}y, ${m.conv || 0} converted)`).join(', ')}</div>`;
  if (gs.convY || gs.convR) s += `<div class="rs dim">Cities converted by missionaries: yours ${gs.convY || 0}${r ? `, ${esc(r.name)}’s ${gs.convR || 0}` : ''}.</div>`;
  s += `<label class="rs" style="display:block;margin-top:4px" title="Answer every prayer you can afford, as soon as it comes"><input type="checkbox" ${gs.autoPray ? 'checked' : ''} onchange="setAutoPray(this.checked)"> 🙏 Auto-answer prayers</label>`;
  const wl = Object.keys(gs.wards).filter(id => isWarded(+id) && G.civs[id]?.alive);
  if (wl.length) s += `<div class="rs">🧿 Warded: ${wl.map(id => `${civTag(G.civs[id], true)} (${gs.wards[id] - G.year}y)`).join(', ')}</div>`;
  const vs = you ? alive().filter(v => v.vassalOf === you.id) : [];
  if (vs.length) s += `<div class="rs">⛓️ Your people’s vassals (+3 belief a year each): ${vs.map(v => civTag(v, true) + ` <small class="dim">${vassalYearsLeft(v)} yrs left</small>`).join(' ')}</div>`;
  s += decreeHtml();
  s += faithToolsHtml();
  if (gs.losses && gs.losses.length) s += fold('losses', `🏳️ Recent losses <small>· ${gs.losses.length}</small>`, `<div class="rs">${gs.losses.slice(-4).reverse().map(l => `<span class="click" data-act="goto:${l.x}:${l.yy}">${l.y}: ${esc(l.t)}</span>`).join(' · ')}</div>`);
  const yours = alive().filter(c => !c.horde && c.id !== G.patron && civGod(c) === YOU).sort((a, b) => b.st.pop - a.st.pop).slice(0, 5);
  if (yours.length) s += `<div class="rs">Nations of your faith: ${yours.map(c => civTag(c, true)).join(' ')}</div>`;
  // the rival
  if (r) {
    const P = GOD_PERS[r.pers];
    s += `<h3>Your Rival</h3><div class="card rival"><div class="cn">👁️ ${esc(r.name)} ${esc(P.ep)} <span class="hl-tag">${P.icon} ${P.n}</span>${r.gone ? ' <span class="hl-tag">forgotten</span>' : ''}</div>
      <div class="rs">${esc(P.d)}</div>
      <div class="rs">Belief ~${Math.round(r.belief / 25) * 25}${r.income != null && !r.gone ? ` (+${Math.round(r.income)}/yr)` : ''} · ${riv ? `its people: ${civTag(riv, true)} <small>(violet rings, 👁️ on the map)</small>` : 'has no people'}${faithName(RIVAL) ? ` · its faith: ${esc(faithName(RIVAL))}` : ''}${rm.length ? ` · ${rm.length} mission${rm.length > 1 ? 's' : ''} abroad: ${rm.map(m => `<span class="click" data-act="goto:${m.x}:${m.y}">${esc(m.name)}</span> (${m.conv || 0})`).join(', ')}` : ''}${gs.stolen ? ` · answered ${gs.stolen} of your ignored prayers` : ''}</div></div>`;
    s += rivalDeedsHtml(r);
  }
  s += fold('howto', 'How to play', `<div class="rs dim">Belief pays for miracles. It grows as your faith spreads, as your people grow, and with the tithe that nations of your faith pay in gold.</div><div class="rs dim">How to play: grow your people and spread your faith. 🕯️ Prophet sends missionaries, who convert the cities around their target. Answer prayers (the tray at the top; it never stops time) to make your nations preach harder. Greater powers unlock with the ages. 🧿 Ward shields a nation from the rival. Your people’s wars spread your faith too — conquered cities convert in time.</div>`);
  return s;
}
// a folded section of a panel; remembers whether you opened it across the panel's redraws
function fold(k, summary, inner) {
  const o = UI.folds && UI.folds[k];
  return `<details class="fold" data-fold="${k}"${o ? ' open' : ''}><summary>${summary}</summary>${inner}</details>`;
}
// Friends and foes of your people, at the top of the God tab: who you are fighting, who fights beside you
function foesHtml() {
  const you = peopleOf(YOU), r = G.gods.rival, riv = r && !r.gone ? peopleOf(RIVAL) : null;
  if (!you || !you.alive) return '';
  const foes = new Map(), friends = [];
  for (const w of G.wars) {
    const att = w.att.includes(you.id); if (!att && !w.def.includes(you.id)) continue;
    const sc = Math.round((w.score || 0) * (att ? 1 : -1));
    for (const id of att ? w.def : w.att) if (!foes.has(id)) foes.set(id, { w, sc });
  }
  for (const o of alive()) if (o.id !== you.id && !o.horde) { const rr = G.rels.get(relKey(you.id, o.id)); if (rr && rr.ally && !foes.has(o.id)) friends.push(o); }
  const how = sc => sc > 10 ? `<b class="pos">winning (+${sc})</b>` : sc < -10 ? `<b class="warc">losing (${sc})</b>` : `even (${sc > 0 ? '+' : ''}${sc})`;
  const line = (o, tag, extra) => `<div class="foe click" data-act="civ:${o.id}" style="--c:${o.colorStr}">${flagHtml(o, 18)}<span class="fn">${esc(o.name)}</span>${tag}<span class="fx">${extra}</span></div>`;
  let s = `<h3>⚔️ Friends &amp; Foes <small>of the ${esc(you.name)}</small></h3><div class="foes">`;
  if (riv && riv.alive && riv.id !== you.id) {
    const f = foes.get(riv.id);
    s += line(riv, `<span class="badge rivalb">👁️ RIVAL</span>`, f ? `at war · ${how(f.sc)}` : `${esc(r.name)}’s people · ${fmt(riv.st.pop)} people`);
  }
  const fl = [...foes.entries()].map(([id, f]) => [G.civs[id], f]).filter(([o]) => o && o.alive && (!riv || o.id !== riv.id)).sort((a, b) => b[0].st.army - a[0].st.army);
  for (const [o, f] of fl.slice(0, 6)) s += line(o, `<span class="badge war">WAR</span>`, `${how(f.sc)} · army ${fmt(o.st.army)}`);
  if (fl.length > 6) s += `<div class="rs dim">…and ${fl.length - 6} more at war with you</div>`;
  if (!foes.size) s += `<div class="rs pos">☮ Your people are at peace.</div>`;
  for (const o of friends.slice(0, 4)) s += line(o, `<span class="badge ally">ALLY</span>`, `army ${fmt(o.st.army)}`);
  const rf = riv ? alive().filter(o => !o.horde && o.id !== riv.id && o.id !== you.id && civGod(o) === RIVAL && !foes.has(o.id)).sort((a, b) => b.st.pop - a.st.pop) : [];
  if (rf.length) s += `<div class="rs">👁️ Worship ${esc(r.name)}: ${rf.slice(0, 5).map(o => civTag(o, true)).join(' ')}${rf.length > 5 ? ` +${rf.length - 5}` : ''}</div>`;
  return s + `</div>`;
}
// a line in the nation panel: which god its faith serves
function devotionLine(civ) {
  ensureGods(); if (civ.horde) return '';
  const g = civGod(civ), r = G.gods.rival;
  const cs = citiesOf(civ.id), ny = cs.filter(c => cityGod(c) === YOU).length, nr = cs.filter(c => cityGod(c) === RIVAL).length;
  const who = civ.id === G.patron ? '👑 your Chosen People' : r && civ.id === r.chosen ? `👁️ ${esc(r.name)}’s people` : g === YOU ? '✨ worships you' : g === RIVAL ? `👁️ worships ${esc(r ? r.name : 'the rival')}` : civ.religion >= 0 ? 'follows another god' : 'no state faith';
  const tm = TEMPERS[temperOf(civ)];
  return `<div class="devline"><span title="${tm ? esc(tm.n + ': ' + tm.d) : ''}">${tm ? tm.icon + ' ' + tm.n + ' · ' : ''}${who}</span><span class="dim">${cs.length ? `${ny} of ${cs.length} cities follow your faith${r ? `, ${nr} ${esc(r.name)}’s` : ''}` : ''}${isWarded(civ.id) ? ' · 🧿 warded' : ''}${fervent(civ) ? ' · 🔥 fervent' : ''}${civ.vassalOf != null && G.civs[civ.vassalOf] ? ` · ⛓️ vassal of the ${esc(G.civs[civ.vassalOf].name)}` : ''}</span></div>`;
}
// map mode colour for a city's faith
function godsColor(city, civ) {
  if (!civ || civ.horde || !city) return [[90, 90, 90], 60];
  const g = cityGod(city);
  const strong = civ.id === G.patron || (G.gods.rival && civ.id === G.gods.rival.chosen) ? 60 : 0;
  if (g === YOU) return [[255, 200, 70], 120 + strong];
  if (g === RIVAL) return [[150, 80, 230], 120 + strong];
  return [[150, 150, 150], 55];
}
// victory / defeat screen
// ---------------- after a win: a new challenge in the same world ----------------
const nextGoal = () => G.gods.goal === 'empire' ? 'dominion' : 'empire';
const nextDiff = () => { const d = G.gods.diff || 'normal'; return DIFFICULTY[d === 'easy' ? 'normal' : 'hard']; };
function newChallenge() {
  const gs = G.gods, o = gs.outcome; if (!o || !o.win) return false;
  (gs.laurels || (gs.laurels = [])).push({ goal: o.goal, y: o.y, diff: gs.diff || 'normal' });
  gs.goal = nextGoal(); gs.diff = gs.diff === 'easy' ? 'normal' : 'hard';
  gs.outcome = null; gs.asc = [-1, -1]; gs.reckWarn = false; gs.reckon = G.year + 350;
  // the rival returns (or a new one is born), with a fresh people and a store of belief
  let r = gs.rival;
  if (!r) r = gs.rival = { pers: pick(Object.keys(GOD_PERS)), name: pick(RIVAL_NAMES), belief: 0, income: 3, chosen: -1, next: 0, acts: [], answered: 0, desperateY: -99, gone: false };
  const back = !!r.gone || !peopleOf(RIVAL);
  r.gone = false; r.belief = Math.max(r.belief || 0, 250); r.next = G.year + 2; r.desperateY = -99;
  if (back) { r.chosen = -1; r.hadPeople = false; rivalChoose(r); }
  if (!peopleOf(RIVAL)) { // the whole world keeps your faith: the rival turns the strongest nation that is not yours
    const me = peopleOf(YOU);
    const c = alive().filter(o => !o.horde && o !== me && citiesOf(o.id).length && (!me || o.vassalOf !== me.id)).sort((a, b) => b.st.pop - a.st.pop)[0]
      || alive().filter(o => !o.horde && o !== me && citiesOf(o.id).length).sort((a, b) => b.st.pop - a.st.pop)[0];
    if (c) {
      if (me && c.vassalOf === me.id) c.vassalOf = null;
      r.chosen = c.id; r.hadPeople = true;
      const cap = cityMap.get(c.capital) || citiesOf(c.id)[0];
      let R = mainFaith(RIVAL) >= 0 ? G.religions[mainFaith(RIVAL)] : null;
      if (!R && cap) { R = foundReligion(cap, null); R.god = RIVAL; }
      if (R) { adoptReligion(c, R.id, true); for (const x of citiesOf(c.id)) if (chance(0.7)) x.faith = R.id; }
    }
  }
  const T = GOALS[gs.goal], rp = peopleOf(RIVAL);
  log('god', `⚔️ A new challenge: ${T.n}. ${back ? `${r.name} rises again${rp ? ` and takes the ${rp.name} as its people` : ''}.` : `${r.name} gathers its strength.`}`, { major: true, civ: rp ? rp.id : undefined });
  godCard('⚔️', `New challenge: ${T.icon} ${T.n}`, `Win when ${esc(T.d)} and hold it for <b>${ASC_YEARS} years</b>. ${esc(r.name)} is back as a <b>${esc(diffOf().n)}</b> rival${rp ? `, championing the ${esc(rp.name)}` : ''}. The contest ends by year ${gs.reckon} at the latest. Your earlier victories: ${gs.laurels.map(l => `${GOALS[l.goal].icon} ${GOALS[l.goal].n} (year ${l.y})`).join(', ')}.`, 'god');
  setSpeed(2); renderPanel(true);
  return true;
}
function showOutcome() {
  const o = G.gods.outcome; if (!o) return;
  setSpeed(0);
  const you = peopleOf(YOU);
  openModal(`<h2>${o.win ? '🏆 Victory' : '💀 Defeat'}</h2>
    <p class="big">${esc(o.why)}</p>
    <p>Year ${o.y} · ${esc(GOALS[o.goal].n)}${you ? ` · your people: ${esc(you.name)}` : ''} · prayers answered: ${G.gods.answered}</p>
    ${o.win ? `<p class="small">Keep playing: take up a <b>new challenge</b> in this same world (${esc(GOALS[nextGoal()].n)}: ${esc(GOALS[nextGoal()].d)}, against a ${esc(nextDiff().n.toLowerCase())} rival that rises to stop you), or just watch the world go on with no goal. Your steward keeps working either way.</p>` : `<p class="small">You can keep playing — the world goes on without a goal — or begin a new world.</p>`}
    <div class="mbtns">${o.win ? `<button class="primary" id="ocNext">⚔️ New challenge: ${esc(GOALS[nextGoal()].n)}</button>` : ''}<button data-act="close">Keep playing (no goal)</button><button class="${o.win ? '' : 'primary'}" id="ocNew">New world</button></div>`, 'outcome');
  const b = $('#ocNew'); if (b) b.onclick = () => { closeModal(); showNewWorld(false); };
  const n = $('#ocNext'); if (n) n.onclick = () => { closeModal(); newChallenge(); };
}

// ---------------- the steward: an autopilot that acts for you ----------------
// Turn it on in the God tab. Once a year it spends your belief the way a careful player would (the same logic as the
// test bots), keeping a reserve of 40, and it never touches the rival's powers or your own settings.
// Styles: 'faith' (prophets, scripture, shrines), 'conquest' (marches, wars, vassals) and 'balanced' (both).
const STEWARD = { faith: '🕯️ Faith', conquest: '⚔️ Conquest', balanced: '⚖️ Balanced' };
function setSteward(style) {
  G.gods.steward = STEWARD[style] ? style : null;
  log('god', G.gods.steward ? `🤖 You hand the daily work of godhood to a steward (${STEWARD[style]}).` : '🤖 You take the reins back from your steward.', {});
}
function stewardYear() {
  const gs = G.gods, me = peopleOf(YOU), st = gs.steward; if (gs.choosing) return; // it keeps working after a win, in free play too
  const faith = st !== 'conquest', war = st !== 'faith';
  // keep a small reserve, but never sit on a full store: near the cap it spends freely
  const rich = gs.belief >= BELIEF_CAP * 0.7, keep = rich ? 0 : 40, maxActs = rich ? 7 : 4;
  const B = () => gs.belief - (gs.sandbox ? -1e9 : keep);
  const can = k => !isLocked(k) && cdLeft(YOU, k) <= 0 && B() >= powerCost(k);
  const toast0 = window.toast; window.toast = () => {}; // the steward's failed attempts are not your business
  const did = [], b0all = gs.belief; let acts = 0;
  const act = (label, f) => { if (acts >= maxActs) return false; const b0 = gs.belief; const r = f(); if (r === false) return false; if (gs.belief !== b0 || gs.sandbox) { acts++; did.push(label); return true; } return false; };
  try {
    let pr = 0; for (const p of gs.prayers.slice()) { if (gs.belief >= powerCost(p.k) + (rich ? 0 : 60)) { answerPrayer(p.id, true); pr++; } }
    if (pr) did.push(`answered ${pr} prayer${pr > 1 ? 's' : ''}`);
    if (me) for (const o of (gs.omens || []).slice()) if (B() >= o.cost && (o.civ === me.id || (o.tgt.a && o.tgt.a.includes(me.id)))) { dispelOmen(o.id); did.push('dispelled an omen'); }
    const myFaith = () => G.cities.filter(c => cityGod(c) === YOU);
    const mineC = me ? citiesOf(me.id) : [];
    // 1. protect: wards, armies, walls, the sick and the hungry
    if (me) {
      const rm = gs.missions.some(m => m.g === RIVAL && m.until > G.year && mineC.some(c => Math.abs(c.x - m.x) + Math.abs(c.y - m.y) <= MISSION_R));
      if (!isWarded(me.id) && rm && can('ward')) act(`warded the ${me.name} against the rival's preachers`, () => Powers.ward(me));
      if (me._atWar && me.patronArms <= G.year && can('blessArms')) act(`blessed the ${me.adj} armies`, () => Powers.blessArms(me));
      const sg = mineC.filter(c => G.tick - c.besieged < 12).sort((a, b) => b.pop - a.pop);
      if (sg.length && (me.armsCD || 0) <= G.year && can('callArms')) act(`called the ${me.adj} to arms (${sg[0].name} under siege)`, () => Powers.callArms(me));
      const fs = sg.find(c => !fortifyBlock(c)); if (fs && can('fortify')) act(`fortified ${fs.name}`, () => Powers.fortify(fs));
    }
    const faithful = myFaith();
    const sick = faithful.filter(c => c.plague > 0).sort((a, b) => b.pop - a.pop)[0];
    if (sick && can('heal')) act(`healed the plague in ${sick.name}`, () => Powers.heal(sick.x, sick.y));
    const hungry = faithful.filter(c => c.starving > 1).sort((a, b) => b.pop - a.pop)[0];
    if (hungry && can('harvest')) act(`ended the famine in ${hungry.name}`, () => Powers.harvest(hungry.x, hungry.y));
    if (!gs.decree || G.year - (gs.decreeY || 0) >= 10) if (me) setDecree(st === 'faith' ? (G.year < 60 ? 'expand' : 'crusade') : me._atWar ? 'fortify' : G.year < 60 ? 'expand' : st === 'conquest' ? 'fortify' : 'prosper');
    // 2. grow the faith
    if (faith) {
      if (can('prophet') && activeMissions(YOU) < missionCap()) {
        const t = G.cities.filter(c => cityGod(c) !== YOU && !civOf(c).horde && !isWarded(c.civ)).map(c => { let d = 1e9; for (const m of faithful) d = Math.min(d, Math.abs(m.x - c.x) + Math.abs(m.y - c.y)); return [c, Math.sqrt(c.pop) / (1 + d / 5)]; }).sort((a, b) => b[1] - a[1])[0];
        if (t) act(`sent a prophet to ${t[0].name}`, () => Powers.prophet(t[0]));
      }
      const S = SCRIPTURE[gs.scripture || 0]; if (S && mainFaith(YOU) >= 0 && gs.belief >= S.cost + (rich ? 0 : 70)) { const b0 = gs.belief; buyScripture(); if (gs.belief !== b0) did.push('wrote down more holy scripture'); }
      if (gs.shrines.filter(sh => sh.g === YOU && shrineLive(sh)).length < shrineCap() && can('shrine')) {
        const sc = c => G.cities.filter(o => cityGod(o) !== YOU && Math.abs(o.x - c.x) + Math.abs(o.y - c.y) <= SHRINE_R).reduce((t, o) => t + Math.sqrt(o.pop), 0);
        const t = faithful.filter(c => !gs.shrines.some(sh => sh.c === c.id && shrineLive(sh))).map(c => [c, sc(c)]).sort((a, b) => b[1] - a[1])[0];
        if (t && t[1] > 0) act(`raised a shrine in ${t[0].name}`, () => Powers.shrine(t[0]));
      }
    }
    // 3. strengthen your people: knowledge, golden ages, gold for a poor treasury (which also feeds your tithe)
    if (me) {
      if (rich && can('enlighten') && me.techs < TECHS.length) act(`gave the ${me.adj} the secret of ${TECHS[me.techs] ? TECHS[me.techs].n : 'a new art'}`, () => Powers.enlighten(me));
      if ((me.golden || 0) <= G.year && (G.year % 15 === 7 || rich) && can('golden')) act(`began a golden age for the ${me.name}`, () => Powers.golden(me));
      if (me.treasury < 200 + me.st.pop * 0.02 && can('gold')) act(`rained gold on the empty ${me.adj} treasury`, () => Powers.gold(me));
      if ((me.godBless || 0) <= G.year && mineC.some(c => c.stab < 35) && can('favor')) act(`calmed the restless ${me.adj} cities`, () => Powers.favor(me));
    }
    // 4. war
    if (war && me && mineC.length) {
      if (can('submit')) { const wk = alive().find(o => o !== me && !o.horde && o.vassalOf == null && !isChosen(o.id) && rel(me.id, o.id).met && milPower(me) >= milPower(o) * 2.5); if (wk) act(`made the ${wk.name} kneel as vassals`, () => Powers.submit(me, wk)); }
      if ((G.year % (st === 'conquest' ? 5 : 8) === 0 || rich) && can('march')) {
        const src = mineC.slice().sort((a, b) => b.pop - a.pop)[0];
        const tg = src && G.cities.filter(c => c.civ !== me.id && !civOf(c).horde && !inCradle(c.civ) && civOf(c).vassalOf !== me.id && milPower(civOf(c)) < milPower(me) * 0.8).map(c => [c, Math.abs(c.x - src.x) + Math.abs(c.y - src.y)]).sort((a, b) => a[1] - b[1])[0];
        if (tg && tg[1] < 25) act(`marched on ${tg[0].name}`, () => Powers.march(src, tg[0]));
      }
      if (!me._atWar && G.year % (st === 'conquest' ? 8 : 12) === 0 && B() >= POWER_COST.war + POWER_COST.blessArms && !isLocked('war')) {
        const v = alive().filter(o => o !== me && !o.horde && rel(me.id, o.id).met && rel(me.id, o.id).border > 0 && milPower(o) * 1.3 < milPower(me) && o.vassalOf !== me.id).sort((a, b) => milPower(a) - milPower(b))[0];
        if (v) act(`set the ${me.name} against the ${v.name}`, () => { Powers.war(me, v); if (can('blessArms')) Powers.blessArms(me); });
      }
      if ((st === 'conquest' || me._atWar) && can('barracks')) { const c = mineC.filter(c => (c.b.barracks || 0) < 3).sort((a, b) => b.pop - a.pop)[0]; if (c && (G.year % 6 === 0 || rich)) act(`built barracks in ${c.name}`, () => Powers.barracks(c)); }
      if (me._atWar && can('outpost') && (G.forts || []).filter(f => f.hp > 0 && f.civ === me.id).length < maxForts(me)) {
        let t = -1; const cap = cityMap.get(me.capital); for (const c of mineC.slice().sort((a, b) => a.pop - b.pop)) { if (t >= 0) break; for (let k = 0; k < 24 && t < 0; k++) { const x = c.x + ((k * 7) % 9) - 4, y = c.y + ((k * 5) % 9) - 4; if (!inB(x, y)) continue; const i = y * M.W + x; if (tileCiv(i) === me.id && !fortSite(me, i)) t = i; } }
        if (t >= 0) act(`raised a fort for the ${me.name}`, () => Powers.outpost(t % M.W, (t / M.W) | 0));
      }
    }
  } catch (e) { if (typeof reportError === 'function') reportError(e, 'steward'); }
  finally { window.toast = toast0; }
  const spent = Math.round(b0all - gs.belief);
  const L = gs.stewLog || (gs.stewLog = []);
  if (did.length) {
    L.unshift({ y: G.year, did, spent }); if (L.length > 8) L.length = 8;
    log('god', `🤖 Your steward ${did.join(', ')}${spent > 0 ? ` (${spent} belief)` : ''}.`, { civ: me ? me.id : undefined });
  } else if (!L.length || L[0].y < G.year - 9) { L.unshift({ y: G.year, did: [`saw nothing worth spending on and kept ${Math.floor(gs.belief)} belief`], spent: 0 }); if (L.length > 8) L.length = 8; }
}
function stewardHtml() {
  const st = G.gods.steward;
  const L = G.gods.stewLog || [];
  const log1 = st && L.length ? `<div class="rs"><b>What it did lately:</b><ul class="stewlog">${L.slice(0, 5).map(e => `<li><small>Year ${e.y}</small> ${esc(e.did.join(', '))}${e.spent > 0 ? ` <small>(${e.spent} belief)</small>` : ''}</li>`).join('')}</ul></div>` : st ? `<div class="rs dim">It acts at the turn of each year; its first report comes then.</div>` : '';
  return `<h3>🤖 Steward</h3>${fold('steward', 'What does the steward do?', `<div class="rs">Let a steward act for you once a year, also after the contest is won. It answers prayers, dispels omens, heals plague, ends famines, guards your people in war, spreads your faith (Faith), and marches, builds barracks and forts (Conquest); Balanced does both. It keeps 40 belief in reserve, but when your store is nearly full it spends freely so nothing is wasted. Each year it writes what it did in the chronicle. You can still act yourself at any time.</div>`)}${log1}<div class="acts">${['off', 'faith', 'balanced', 'conquest'].map(k => `<button class="${(st || 'off') === k ? 'hl' : ''}" data-act="steward:${k}">${k === 'off' ? '✋ Off' : STEWARD[k]}</button>`).join('')}</div>`;
}
