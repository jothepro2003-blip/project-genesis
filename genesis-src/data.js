'use strict';
// ============================================================
//  DATA TABLES
// ============================================================
const ERAS = ['Stone Age', 'Bronze Age', 'Iron Age', 'Classical Era', 'Medieval Era', 'Renaissance', 'Industrial Era', 'Modern Era', 'Atomic Age'];
const ERA_ICON = ['🪨', '🏺', '⚔️', '🏛️', '🏰', '🎨', '🏭', '⚡', '☢️'];
const TECHS = [
  { n: 'Agriculture', era: 0, food: 0.15 }, { n: 'Pottery', era: 0, unlock: 'granary' }, { n: 'Mysticism', era: 0, unlock: 'temple', faith: 0.1 }, { n: 'Animal Husbandry', era: 0, food: 0.05, mil: 0.1 },
  { n: 'Bronze Working', era: 1, mil: 0.35 }, { n: 'Masonry', era: 1, unlock: 'walls' }, { n: 'Sailing', era: 1, naval: 1, unlock: 'harbor' }, { n: 'Writing', era: 1, unlock: 'library', sci: 0.1 },
  { n: 'Iron Working', era: 2, mil: 0.4 }, { n: 'Currency', era: 2, unlock: 'market', trade: 0.2 }, { n: 'Horseback Riding', era: 2, mil: 0.2 }, { n: 'Mathematics', era: 2, sci: 0.1 },
  { n: 'Philosophy', era: 3, stab: 4, sci: 0.15 }, { n: 'Engineering', era: 3, def: 0.3, food: 0.1, unlock: 'siege' }, { n: 'Code of Laws', era: 3, stab: 4 }, { n: 'Construction', era: 3, build: 0.3, unlock: 'barracks' },
  { n: 'Feudalism', era: 4, mil: 0.3, def: 0.2 }, { n: 'Theology', era: 4, faith: 0.3, stab: 3 }, { n: 'Crop Rotation', era: 4, food: 0.3 }, { n: 'Astronomy', era: 4, naval: 1, sci: 0.1 },
  { n: 'Banking', era: 5, trade: 0.3, gold: 0.2 }, { n: 'Printing Press', era: 5, sci: 0.3 }, { n: 'Gunpowder', era: 5, mil: 0.8, def: 0.3, unlock: 'cannon' }, { n: 'Navigation', era: 5, naval: 1, trade: 0.2 },
  { n: 'Medicine', era: 6, health: 0.5 }, { n: 'Steam Power', era: 6, food: 0.3, gold: 0.3, build: 0.3, unlock: 'airship' }, { n: 'Railroads', era: 6, trade: 0.4, food: 0.2 }, { n: 'Industrialization', era: 6, mil: 0.8, gold: 0.4, unlock: 'trench' },
  { n: 'Electricity', era: 7, sci: 0.4 }, { n: 'Sanitation', era: 7, health: 0.4, food: 0.4 }, { n: 'Flight', era: 7, mil: 1.0, unlock: 'bomber' }, { n: 'Radio', era: 7, stab: 5, trade: 0.2 },
  { n: 'Combustion', era: 7, mil: 0.6, gold: 0.2, unlock: 'tank' }, { n: 'Rocketry', era: 8, sci: 0.3, mil: 0.4 }, { n: 'Nuclear Fission', era: 8, gold: 0.3, mil: 0.3, unlock: 'nuke' },
];
const GOVS = {
  tribe: { n: 'Tribal Society', t: ['Chief', 'Chieftess'], name: c => `${c.adj} Tribes`, mods: { trade: -0.1, sci: -0.1 } },
  chiefdom: { n: 'Chiefdom', t: ['High Chief', 'High Chieftess'], name: c => `Chiefdom of ${c.root}`, mods: {} },
  kingdom: { n: 'Monarchy', t: ['King', 'Queen'], name: c => `Kingdom of ${c.root}`, mods: { stab: 2 } },
  empire: { n: 'Empire', t: ['Emperor', 'Empress'], name: c => `${c.adj} Empire`, mods: { mil: 0.15, stab: -3, agg: 0.1 } },
  republic: { n: 'Republic', t: ['Consul', 'Consul'], name: c => `Republic of ${c.root}`, mods: { trade: 0.25, sci: 0.15, agg: -0.15, stab: 4 }, elect: 1 },
  theocracy: { n: 'Theocracy', t: ['High Priest', 'High Priestess'], name: c => `Holy ${c.adj} Theocracy`, mods: { faith: 0.6, sci: -0.1, stab: 3 } },
  junta: { n: 'Military Junta', t: ['Warlord', 'Warlord'], name: c => `${c.adj} Dominion`, mods: { mil: 0.25, agg: 0.3, stab: -6 } },
  confed: { n: 'Confederation', t: ['Speaker', 'Speaker'], name: c => `${c.adj} Confederation`, mods: { trade: 0.15, stab: 2, mil: -0.05 }, elect: 1 },
  horde: { n: 'Horde', t: ['Khan', 'Khatun'], name: c => `${c.adj} Horde`, mods: { mil: 0.35, agg: 0.6 } },
};
const RTRAITS = ['Ambitious', 'Peaceful', 'Cruel', 'Just', 'Greedy', 'Generous', 'Pious', 'Scholarly', 'Brave', 'Craven', 'Paranoid', 'Charismatic', 'Mad', 'Builder', 'Wise', 'Zealous', 'Diplomat'];
const RT_FX = {
  Ambitious: { agg: 0.25, exp: 0.25 }, Peaceful: { agg: -0.3 }, Cruel: { stab: -4, agg: 0.15 }, Just: { stab: 6 }, Greedy: { gold: 0.15, stab: -3 }, Generous: { stab: 4, gold: -0.1 },
  Pious: { faith: 0.3 }, Scholarly: { sci: 0.25 }, Brave: { mil: 0.15 }, Craven: { mil: -0.15, agg: -0.2 }, Paranoid: { dip: -12 }, Charismatic: { dip: 10, stab: 3 },
  Mad: { stab: -5, agg: 0.3 }, Builder: { build: 0.4 }, Wise: { sci: 0.1, stab: 3 }, Zealous: { faith: 0.4, agg: 0.1 }, Diplomat: { dip: 14, agg: -0.1 },
};
const RT_OPP = [['Peaceful', 'Ambitious'], ['Cruel', 'Just'], ['Greedy', 'Generous'], ['Brave', 'Craven'], ['Paranoid', 'Charismatic'], ['Peaceful', 'Cruel'], ['Paranoid', 'Diplomat'], ['Peaceful', 'Zealous'], ['Mad', 'Wise']];
const BUILDINGS = {
  farm: { n: 'Irrigation', icon: '💧', max: 3, cost: { wood: 30, stone: 10, gold: 10 }, req: null },
  granary: { n: 'Granary', icon: '🏚️', max: 1, cost: { wood: 60, gold: 15 }, req: 'granary' },
  temple: { n: 'Temple', icon: '⛩️', max: 1, cost: { stone: 50, wood: 20, gold: 30 }, req: 'temple' },
  walls: { n: 'Walls', icon: '🧱', max: 3, cost: { stone: 90, gold: 25 }, req: 'walls' },
  market: { n: 'Market', icon: '⚖️', max: 1, cost: { wood: 50, stone: 40, gold: 40 }, req: 'market' },
  library: { n: 'Library', icon: '📚', max: 1, cost: { wood: 40, stone: 50, gold: 40 }, req: 'library' },
  harbor: { n: 'Harbor', icon: '⚓', max: 1, cost: { wood: 90, gold: 30 }, req: 'harbor' },
  barracks: { n: 'Barracks', icon: '⛺', max: 3, cost: { wood: 40, stone: 40, gold: 25 }, req: 'barracks' },
};
const WONDERS = [
  { k: 'zig', n: 'Great Ziggurat', era: 1, fx: { stab: 5 }, d: '+5 stability' },
  { k: 'gardens', n: 'Sky Gardens', era: 1, fx: { food: 0.1, stab: 3 }, d: '+10% food, +3 stability' },
  { k: 'oracle', n: 'Oracle Spire', era: 1, fx: { faith: 0.5 }, d: '+50% faith spread' },
  { k: 'library', n: 'Grand Library', era: 2, fx: { sci: 0.3 }, d: '+30% research' },
  { k: 'colossus', n: 'Bronze Colossus', era: 2, fx: { trade: 0.3 }, d: '+30% trade income' },
  { k: 'lighthouse', n: 'Titan Lighthouse', era: 2, fx: { naval: 1, trade: 0.1 }, d: 'Open-sea navigation' },
  { k: 'wall', n: 'Great Wall', era: 3, fx: { def: 0.4 }, d: '+40% city defense' },
  { k: 'forge', n: 'Eternal Forge', era: 3, fx: { mil: 0.25 }, d: '+25% army strength' },
  { k: 'observatory', n: 'Star Observatory', era: 4, fx: { sci: 0.3 }, d: '+30% research' },
  { k: 'bazaar', n: 'Grand Bazaar', era: 4, fx: { trade: 0.3, gold: 0.2 }, d: '+30% trade, +20% gold' },
  { k: 'cathedral', n: 'Sunlit Cathedral', era: 5, fx: { stab: 6, faith: 0.3 }, d: '+6 stability, +30% faith' },
  { k: 'academy', n: 'Academy of Ages', era: 5, fx: { sci: 0.35 }, d: '+35% research' },
  { k: 'exchange', n: 'Great Exchange', era: 6, fx: { gold: 0.4 }, d: '+40% gold' },
  { k: 'tower', n: 'Iron Tower', era: 6, fx: { stab: 5, trade: 0.2 }, d: '+5 stability, +20% trade' },
  { k: 'beacon', n: 'Skyward Beacon', era: 7, fx: { sci: 0.3, stab: 5 }, d: '+30% research, +5 stability' },
];
const TENETS = [
  { n: 'Pacifism', fx: { agg: -0.25, stab: 2 } }, { n: 'Holy War', fx: { agg: 0.2, mil: 0.1 } }, { n: 'Asceticism', fx: { food: 0.05, stab: 2 } },
  { n: 'Mercantilism', fx: { trade: 0.2 } }, { n: 'Scholarship', fx: { sci: 0.15 } }, { n: 'Fertility Rites', fx: { food: 0.1 } },
  { n: 'Ancestor Veneration', fx: { stab: 4 } }, { n: 'Proselytism', fx: { faith: 0.4 } }, { n: 'Martyrdom', fx: { def: 0.15 } },
  { n: 'Sacred Healing', fx: { health: 0.25 } }, { n: 'Divine Kingship', fx: { stab: 3, mil: 0.05 } }, { n: 'Tithes', fx: { gold: 0.15 } },
];
const SIZE_T = [0, 300, 1000, 2500, 5000, 10000, 20000, 40000];
// what each size allows (the AI builds by these rules too)
const SIZE_UNLOCK = ['', 'walls', 'temples, barracks and markets', 'libraries and a 🕍 Sanctuary', 'level-4 fortresses (🏰 Fortify)', '', '', ''];
const SIZE_REQ = { walls: 1, temple: 2, barracks: 2, library: 3, market: 2 };
// Defence ranks: walls (1 point for any, +1 at level 3, +1 at level 4), a level-3 army base, an active Fortify,
// up to 2 rings of towers, and the nation's own walls or a fort nearby each count; a city's size caps its rank.
const DEF_TIERS = [
  { n: 'Unguarded', c: '#777777', g: '' },
  { n: 'Bronze', c: '#c07a3e', g: 'rgba(192,122,62,0.45)' },
  { n: 'Silver', c: '#d4dbe3', g: 'rgba(212,219,227,0.45)' },
  { n: 'Gold', c: '#f4c542', g: 'rgba(244,197,66,0.5)' },
  { n: 'Platinum', c: '#5fe0cf', g: 'rgba(95,224,207,0.55)' },
  { n: 'Diamond', c: '#a8e4ff', g: 'rgba(168,228,255,0.7)' },
  { n: 'Master', c: '#c58cff', g: 'rgba(197,140,255,0.7)' },
  { n: 'Grandmaster', c: '#ff7a5c', g: 'rgba(255,122,92,0.75)' },
];
const DEF_TIER_MAX = 7;
const DEF_TIER_CAP = [1, 2, 3, 4, 5, 5, 6, 7]; // by city size: Hamlet .. Metropolis
const FORTIFY_CD = 15; // years before the same city can be fortified again
function wallPts(w) { return (w >= 1 ? 1 : 0) + (w >= 3 ? 1 : 0) + (w >= 4 ? 1 : 0); }
function defPoints(c) { return wallPts(c.b.walls || 0) + ((c.b.barracks || 0) >= 3 ? 1 : 0) + ((c.fortY || 0) > G.year ? 1 : 0) + Math.min(2, c.towers || 0) + (c.nwall ? 1 : 0); }
// Sandbox: the player's powers have no waits and no caps (the rival god still plays by the rules)
const sandboxFree = () => !!(typeof G !== 'undefined' && G && G.gods && G.gods.sandbox && G._actor !== 1);
function defTierCap(c) { return sandboxFree() ? DEF_TIER_MAX : DEF_TIER_CAP[Math.min(c.sc, DEF_TIER_CAP.length - 1)] || 1; }
function defTier(c) { return Math.min(defPoints(c), defTierCap(c), DEF_TIER_MAX); }
const SIZE_N = ['Hamlet', 'Village', 'Town', 'Large Town', 'City', 'Large City', 'Great City', 'Metropolis'];
const sizeClass = p => { let s = 0; for (let k = 0; k < SIZE_T.length; k++) if (p >= SIZE_T[k]) s = k; return s; };
const SPEED = { army: 0.75, settler: 0.6, caravan: 0.85, migrant: 0.55 };
const CAT = {
  war: { icon: '⚔️', c: '#e0605a', g: 'war' }, peace: { icon: '🕊️', c: '#8fd0f0', g: 'war' }, diplo: { icon: '🤝', c: '#79c0ff', g: 'pol' },
  found: { icon: '🏘️', c: '#b8d89a', g: 'grow' }, ruler: { icon: '👑', c: '#e8c66a', g: 'pol' }, religion: { icon: '🕯️', c: '#d6a8ff', g: 'faith' },
  tech: { icon: '📜', c: '#9fe0c8', g: 'grow' }, disaster: { icon: '🌋', c: '#ff9a52', g: 'dis' }, plague: { icon: '☣️', c: '#a6d65a', g: 'dis' },
  revolt: { icon: '🔥', c: '#ff7a5a', g: 'pol' }, econ: { icon: '⚖️', c: '#e6d28a', g: 'grow' }, wonder: { icon: '🏛️', c: '#ffd86b', g: 'grow' },
  civ: { icon: '🌍', c: '#ffffff', g: 'pol' }, god: { icon: '✨', c: '#ffe9a8', g: 'god' }, rival: { icon: '👁️', c: '#c49bff', g: 'god' }, famine: { icon: '🥀', c: '#d9a066', g: 'dis' },
};
const PLAGUE_A = ['Grey', 'Red', 'Black', 'Weeping', 'Silent', 'Burning', 'Pale', 'Crimson', 'Rotting', 'Shivering', 'Blue', 'Hollow'];
const PLAGUE_B = ['Death', 'Fever', 'Cough', 'Pox', 'Blight', 'Plague', 'Sickness', 'Sweat', 'Rot', 'Wasting'];
