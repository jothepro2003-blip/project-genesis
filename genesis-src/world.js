'use strict';
// ============================================================
//  WORLD — generation, biomes, rivers, resources, terrain art
// ============================================================
const SEA = 0.5;
const B = { DEEP: 0, OCEAN: 1, SHALLOW: 2, LAKE: 3, BEACH: 4, GRASS: 5, PLAINS: 6, FOREST: 7, JUNGLE: 8, DESERT: 9, SAVANNA: 10, TUNDRA: 11, SNOW: 12, HILLS: 13, MOUNTAIN: 14, SWAMP: 15, TAIGA: 16, WASTE: 17 };
const BIO = [
  ['Deep Ocean', [16, 40, 78], 0, 0, 0, 0, 99, 1],
  ['Ocean', [24, 60, 106], 6, 0, 0, 0, 99, 1],
  ['Coastal Waters', [40, 96, 138], 20, 0, 0, 0, 99, 1],
  ['Lake', [50, 112, 150], 24, 0, 0, 0, 99, 1],
  ['Beach', [238, 216, 156], 14, 0, 0, 0, 1, 0],
  ['Grassland', [112, 184, 72], 46, 0.6, 0, 0, 1, 0],
  ['Plains', [168, 188, 92], 38, 0.3, 0.2, 0, 1, 0],
  ['Forest', [72, 142, 62], 16, 4, 0, 0, 1.8, 0],
  ['Jungle', [50, 134, 62], 20, 4, 0, 0, 2.4, 0],
  ['Desert', [238, 210, 142], 3, 0, 0.6, 0, 1.6, 0],
  ['Savanna', [198, 188, 100], 28, 0.5, 0, 0, 1.2, 0],
  ['Tundra', [160, 172, 142], 8, 0.3, 0.3, 0, 1.6, 0],
  ['Glacier', [234, 240, 246], 0, 0, 0, 0, 3, 0],
  ['Hills', [140, 158, 88], 20, 1, 2.2, 0.6, 2, 0],
  ['Mountains', [150, 136, 120], 2, 0.2, 3, 1.2, 5, 0],
  ['Swamp', [88, 126, 86], 14, 1.5, 0, 0, 3, 0],
  ['Taiga', [76, 126, 98], 10, 3, 0, 0, 1.8, 0],
  ['Wasteland', [96, 84, 78], 1, 0, 0.5, 0, 1.5, 0],
].map(([name, color, food, wood, stone, ore, move, water], id) => ({ id, name, color, food, wood, stone, ore, move, water: !!water }));

const RES = [
  { name: 'Iron', icon: '⛏', ore: 4, b: [B.HILLS, B.MOUNTAIN], p: 0.07 },
  { name: 'Gold', icon: '🪙', gold: 6, b: [B.MOUNTAIN, B.HILLS, B.DESERT], p: 0.018 },
  { name: 'Horses', icon: '🐎', horse: 1, food: 4, b: [B.GRASS, B.PLAINS, B.SAVANNA], p: 0.022 },
  { name: 'Fish', icon: '🐟', food: 22, b: [B.SHALLOW, B.LAKE], p: 0.05 },
  { name: 'Wheat', icon: '🌾', food: 26, b: [B.GRASS, B.PLAINS], p: 0.025 },
  { name: 'Spices', icon: '🌶', lux: 1, gold: 2, b: [B.JUNGLE, B.SAVANNA], p: 0.04 },
  { name: 'Gems', icon: '💎', lux: 1, gold: 3, b: [B.MOUNTAIN, B.HILLS], p: 0.015 },
  { name: 'Wine', icon: '🍇', lux: 1, gold: 1, food: 4, b: [B.PLAINS, B.GRASS, B.HILLS], p: 0.012 },
  { name: 'Furs', icon: '🦊', lux: 1, gold: 1, b: [B.TAIGA, B.TUNDRA], p: 0.04 },
  { name: 'Marble', icon: '🏛', stone: 5, b: [B.HILLS], p: 0.03 },
  { name: 'Incense', icon: '🕯', lux: 1, gold: 2, b: [B.DESERT, B.SAVANNA], p: 0.03 },
  { name: 'Silk', icon: '🧵', lux: 1, gold: 2, b: [B.FOREST, B.JUNGLE], p: 0.012 },
];
const WORLD_TYPES = {
  continents: { name: 'Continents', d: 'Three or four large continents divided by open ocean.', freq: 2.4, land: 0.40, edge: 0.10, mask: 0.55 },
  pangaea: { name: 'Pangaea', d: 'One vast supercontinent ringed by ocean. Everyone is a neighbour.', freq: 2.1, land: 0.50, edge: 0.14, mask: 0.8 },
  twin: { name: 'Twin Continents', d: 'Two rival continents separated by a wide ocean. Only sailors can cross.', freq: 2.4, land: 0.42, edge: 0.10, mask: 0.7 },
  inland: { name: 'Inland Sea', d: 'A ring of lands around a great central sea — a cradle for sailors and traders.', freq: 2.4, land: 0.50, edge: 0.12, mask: 0.8 },
  archipelago: { name: 'Archipelago', d: 'Hundreds of islands large and small. Naval technology rules.', freq: 4.6, land: 0.30, edge: 0.06, bias: 0.18 },
  highlands: { name: 'Highlands', d: 'Rugged, mountainous land with narrow valleys and few seas.', freq: 2.6, land: 0.58, edge: 0.08, bias: 0.2, mount: 2.1, hexp: 0.48 },
};
const CLIMATE_STEPS = { land: [-0.12, -0.06, 0, 0.06, 0.12], temp: [-0.2, -0.1, 0, 0.08, 0.16], rain: [-0.2, -0.1, 0, 0.1, 0.2], relief: [0.45, 0.75, 1, 1.35, 1.75] };
const SIZES = { tiny: [104, 66], small: [150, 96], medium: [210, 134], large: [290, 184] };
// minimum distance between cities: smaller worlds get fewer, larger provinces so there is less to follow
const CITY_GAP = { tiny: 7.5, small: 7.5, medium: 8, large: 7.8 }; // fewer, bigger cities (2026-12-12: was 7.5, 6.6, 5.6, 5.4)
function cityGap() { return (G && G.opts && CITY_GAP[G.opts.size]) || 5.4; }
let M = null;
const DX8 = [1, -1, 0, 0, 1, 1, -1, -1], DY8 = [0, 0, 1, -1, 1, -1, 1, -1];

function inB(x, y) { return x >= 0 && y >= 0 && x < M.W && y < M.H; }
function isWater(i) { return BIO[M.biome[i]].water; }
function isLand(i) { return !BIO[M.biome[i]].water; }

function genWorld(opts) {
  const [W, H] = SIZES[opts.size] || SIZES.medium;
  const N = W * H;
  seedRng(opts.seed);
  const nE = makeSimplex(rnd), nW = makeSimplex(rnd), nR = makeSimplex(rnd), nM = makeSimplex(rnd), nT = makeSimplex(rnd), nD = makeSimplex(rnd);
  M = {
    W, H, N, S: opts.size === 'large' ? 7 : 8, seed: opts.seed, type: opts.type,
    elev: new Float32Array(N), temp: new Float32Array(N), moist: new Float32Array(N),
    biome: new Uint8Array(N), cbiome: new Uint8Array(N), flow: new Float32Array(N), down: new Int32Array(N),
    river: new Uint8Array(N), lake: new Uint8Array(N), res: new Int8Array(N).fill(-1),
    owner: new Int32Array(N).fill(-1), fert: new Float32Array(N).fill(1), fertBase: new Float32Array(N).fill(1),
    landDist: new Int16Array(N), waterDist: new Int16Array(N), site: new Float32Array(N), cityAt: new Int32Array(N).fill(-1),
    work: new Uint8Array(N), workLv: new Uint8Array(N), wall: new Uint8Array(N), wallHp: new Uint8Array(N), wallCiv: new Int16Array(N).fill(-1), fire: new Uint8Array(N), paint: new Uint8Array(N).fill(255), mass: new Int32Array(N), masses: [], riverThr: 1,
  };
  const T = WORLD_TYPES[opts.type] || WORLD_TYPES.continents;
  const cl = k => CLIMATE_STEPS[k][(opts[k] ?? 2)] ?? CLIMATE_STEPS[k][2];
  M.tempOff = cl('temp'); M.rainOff = cl('rain');
  const relief = cl('relief'), landFrac = clamp(T.land + cl('land'), 0.18, 0.72);
  const asp = W / H;
  const e = M.elev;
  // large-scale shape masks: guarantee each preset's advertised geography
  const centers = [];
  if (opts.type === 'continents' || !WORLD_TYPES[opts.type]) {
    const k = rint(3, 4);
    for (let tries = 0; centers.length < k && tries < 400; tries++) {
      const cx = rrange(0.17, 0.83) * asp, cy = rrange(0.22, 0.78);
      if (centers.every(c => Math.hypot(c[0] - cx, c[1] - cy) > 0.62 - tries * 0.001)) centers.push([cx, cy, rrange(0.27, 0.36)]);
    }
  } else if (opts.type === 'twin') {
    centers.push([rrange(0.22, 0.3) * asp, rrange(0.4, 0.6), 0.36], [rrange(0.7, 0.78) * asp, rrange(0.4, 0.6), 0.36]);
  } else if (opts.type === 'pangaea') centers.push([0.5 * asp + rrange(-0.1, 0.1), 0.5 + rrange(-0.06, 0.06), 0.62]);
  const maskAt = (x, y) => {
    if (opts.type === 'inland') { const d = Math.hypot((x / asp - 0.5) * 1.15, (y - 0.5) * 1.05); return 1 - Math.abs(d - 0.33) / 0.17; }
    let m = -1; for (const c of centers) m = Math.max(m, 1 - Math.hypot(x - c[0], y - c[1]) / c[2]); return m;
  };
  // distance gap between the nearest and second-nearest continent centre (0 on the dividing line)
  const gapAt = (x, y) => { let d1 = 9, d2 = 9; for (const c of centers) { const d = Math.hypot(x - c[0], y - c[1]); if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; } return d2 - d1; };
  const split = (opts.type === 'continents' || !WORLD_TYPES[opts.type]) && centers.length > 1;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const nx = x / W, ny = y / H;
    const wx = nx * asp + 0.22 * fbm(nW, nx * 3 * asp, ny * 3, 3), wy = ny + 0.22 * fbm(nW, nx * 3 * asp + 7.3, ny * 3 + 2.1, 3);
    let v = fbm(nE, wx * T.freq, wy * T.freq, 6) * 0.5 + 0.5;
    if (T.bias) v += fbm(nD, nx * 1.1 * asp, ny * 1.1, 2) * T.bias;
    if (T.mask) v += clamp(maskAt(wx, wy), -1, 1) * T.mask;
    if (split) v -= (1 - smooth(0, 0.16, gapAt(wx, wy))) * 0.45;
    const rg = ridged(nR, wx * T.freq * 1.6, wy * T.freq * 1.6, 5);
    v += (rg - 0.5) * 0.38 * (T.mount || 1) * relief * smooth(0.42, 0.62, v);
    const ed = Math.min(nx, 1 - nx, ny, 1 - ny);
    v -= (1 - smooth(0, T.edge, ed)) * 0.5;
    e[y * W + x] = v;
  }
  // sea level by quantile
  const sorted = Float32Array.from(e).sort();
  const s = sorted[Math.floor((1 - landFrac) * N)], mn = sorted[0], mx = sorted[N - 1];
  const rexp = (T.hexp || 1.15) * (relief < 1 ? 1 / relief * 0.9 + 0.1 : 1 / Math.sqrt(relief));
  for (let i = 0; i < N; i++) e[i] = e[i] < s ? 0.5 * (e[i] - mn) / (s - mn) : 0.5 + 0.5 * Math.pow((e[i] - s) / (mx - s), rexp);
  // hard guarantees: a channel between the twins, open water in the inland sea
  if (split) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const g = gapAt(x / W * asp, y / H); if (g < 0.035) { const i = y * W + x; e[i] = Math.min(e[i], 0.5 - 0.2 * (1 - g / 0.035) - 0.02); } }
  if (opts.type === 'twin') for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const d = Math.abs(x / W - 0.5); if (d < 0.05) { const i = y * W + x; e[i] = Math.min(e[i], 0.5 - 0.22 * (1 - d / 0.05) - 0.02); } }
  if (opts.type === 'inland') for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const d = Math.hypot((x / W - 0.5) * asp * 1.15 / asp, (y / H - 0.5) * 1.05); if (d < 0.12) { const i = y * W + x; e[i] = Math.min(e[i], 0.5 - 0.25 * (1 - d / 0.12) - 0.01); } }
  // temperature
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, lat = Math.abs(y / H - 0.5) * 2, h = Math.max(0, (e[i] - SEA) / (1 - SEA));
    M.temp[i] = 1 - Math.pow(lat, 1.4) * 0.95 - h * 0.55 + fbm(nT, x / W * 4 * asp, y / H * 4, 3) * 0.12 + M.tempOff;
  }
  M._nM = nM;
  deriveHydrology(true);
  placeResources();
  findLandmasses();
  if (typeof oilFloor === 'function') oilFloor(); // every big landmass gets some oil, whatever its climate
  // world name & continent names
  M.lang = makeLanguage();
  M.name = word(M.lang, 2, 3);
  for (const ms of M.masses) if (ms.size > 120) ms.name = word(M.lang, 2, 3);
  return M;
}

// distance fields, drainage, rivers, moisture, biomes
function deriveHydrology(initial) {
  const { W, H, N, elev: e } = M;
  // land/water distance (ignoring lakes: based on elevation)
  const ld = M.landDist, wd = M.waterDist; ld.fill(-1); wd.fill(-1);
  let q = new Int32Array(N), qh = 0, qt = 0;
  for (let i = 0; i < N; i++) if (e[i] < SEA) { ld[i] = 0; q[qt++] = i; }
  while (qh < qt) { const i = q[qh++], x = i % W, y = (i / W) | 0; for (let k = 0; k < 4; k++) { const nx = x + DX8[k], ny = y + DY8[k]; if (!inB(nx, ny)) continue; const j = ny * W + nx; if (ld[j] < 0) { ld[j] = ld[i] + 1; q[qt++] = j; } } }
  qh = qt = 0;
  for (let i = 0; i < N; i++) if (e[i] >= SEA) { wd[i] = 0; q[qt++] = i; }
  while (qh < qt) { const i = q[qh++], x = i % W, y = (i / W) | 0; for (let k = 0; k < 4; k++) { const nx = x + DX8[k], ny = y + DY8[k]; if (!inB(nx, ny)) continue; const j = ny * W + nx; if (wd[j] < 0) { wd[j] = wd[i] + 1; q[qt++] = j; } } }
  for (let i = 0; i < N; i++) { if (ld[i] < 0) ld[i] = 999; if (wd[i] < 0) wd[i] = 999; }
  // priority flood (drainage + lakes)
  const filled = Float32Array.from(e), done = new Uint8Array(N), down = M.down; down.fill(-1);
  const hp = new MinHeap(); const popOrd = new Int32Array(N); let pn = 0;
  for (let i = 0; i < N; i++) { const x = i % W, y = (i / W) | 0; if (e[i] < SEA || x === 0 || y === 0 || x === W - 1 || y === H - 1) { done[i] = 1; hp.push(i, filled[i]); } }
  while (hp.size) {
    const i = hp.pop(), x = i % W, y = (i / W) | 0; popOrd[pn++] = i;
    for (let k = 0; k < 8; k++) {
      const nx = x + DX8[k], ny = y + DY8[k]; if (!inB(nx, ny)) continue; const j = ny * W + nx; if (done[j]) continue;
      done[j] = 1; if (filled[j] <= filled[i]) filled[j] = filled[i] + 1e-5; down[j] = i; hp.push(j, filled[j]);
    }
  }
  M.lake.fill(0);
  for (let i = 0; i < N; i++) if (e[i] >= SEA && filled[i] - e[i] > 0.028) M.lake[i] = 1;
  // moisture
  const nM = M._nM, asp = W / H;
  // the noise part of moisture never changes: compute it once per world, not on every disaster
  if (!M._moistBase || M._moistBase.length !== N || M._moistNoise !== nM) { M._moistBase = new Float32Array(N); M._moistNoise = nM; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) M._moistBase[y * W + x] = fbm(nM, x / W * 3.2 * asp, y / H * 3.2, 4) * 0.55 + 0.5; }
  const mb = M._moistBase;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, lat = Math.abs(y / H - 0.5) * 2;
    let m = mb[i];
    m = m * 0.8 + 0.32 * Math.exp(-ld[i] / 9) - 0.12 - 0.16 * Math.exp(-Math.pow((lat - 0.42) / 0.12, 2)) + (M.rainOff || 0);
    if (M.lake[i]) m += 0.2;
    M.moist[i] = clamp(m, 0, 1);
  }
  // flow accumulation
  // the priority flood popped tiles in rising 'filled' order: reversed, that is the downhill order (no sort needed)
  let order = new Int32Array(N); for (let k = 0; k < pn; k++) order[k] = popOrd[pn - 1 - k];
  if (pn < N) { order = new Int32Array(N); for (let i = 0; i < N; i++) order[i] = i; order.sort((a, b) => filled[b] - filled[a]); }
  const fl = M.flow;
  for (let i = 0; i < N; i++) fl[i] = e[i] >= SEA ? 0.15 + M.moist[i] : 0;
  for (let k = 0; k < N; k++) { const i = order[k]; const d = down[i]; if (d >= 0 && e[i] >= SEA) fl[d] += fl[i]; }
  if (initial || !M.riverThr) {
    const landFlows = []; for (let i = 0; i < N; i++) if (e[i] >= SEA && !M.lake[i]) landFlows.push(fl[i]);
    landFlows.sort((a, b) => a - b);
    M.riverThr = landFlows[Math.floor(landFlows.length * 0.955)] || 10;
  }
  M.river.fill(0);
  for (let i = 0; i < N; i++) if (e[i] >= SEA && !M.lake[i] && fl[i] > M.riverThr) M.river[i] = 1;
  // rivers moisten surroundings
  for (let i = 0; i < N; i++) if (M.river[i]) {
    const x = i % W, y = (i / W) | 0;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const nx = x + dx, ny = y + dy; if (inB(nx, ny)) { const j = ny * W + nx; M.moist[j] = Math.min(1, M.moist[j] + 0.035); } }
  }
  for (let i = 0; i < N; i++) classifyTile(i);
  computeSiteScores();
}

function climateBiome(t, m, h) {
  if (t < 0.16) return B.SNOW;
  if (t < 0.3) return m > 0.5 ? B.TAIGA : B.TUNDRA;
  if (t < 0.42) return m > 0.42 ? B.TAIGA : (m > 0.25 ? B.PLAINS : B.TUNDRA);
  if (t > 0.74) { if (m < 0.22) return B.DESERT; if (m < 0.42) return B.SAVANNA; if (m < 0.62) return B.GRASS; return (h < 0.06 && m > 0.82) ? B.SWAMP : B.JUNGLE; }
  if (m < 0.18) return B.DESERT; if (m < 0.36) return B.PLAINS; if (m < 0.56) return B.GRASS; if (m < 0.86 || h > 0.08) return B.FOREST; return B.SWAMP;
}
function classifyTile(i) {
  const e = M.elev[i];
  if (M.lake[i]) { M.biome[i] = B.LAKE; M.cbiome[i] = B.LAKE; return; }
  if (e < SEA) {
    const d = (SEA - e) / SEA;
    M.biome[i] = M.cbiome[i] = (M.waterDist[i] <= 2 || d < 0.08) ? B.SHALLOW : (d < 0.42 ? B.OCEAN : B.DEEP);
    return;
  }
  const h = (e - SEA) / (1 - SEA), t = M.temp[i], m = M.moist[i];
  let cb = M.paint[i] !== 255 ? M.paint[i] : climateBiome(t, m, h);
  M.cbiome[i] = cb;
  let b = cb;
  if (h > 0.6) b = B.MOUNTAIN; else if (h > 0.38) b = B.HILLS;
  else if (h < 0.035 && M.landDist[i] === 1 && t > 0.38 && cb !== B.SWAMP && cb !== B.WASTE) b = B.BEACH;
  M.biome[i] = b;
}
function tileFood(i) {
  const b = BIO[M.biome[i]]; let f = b.food;
  if (M.biome[i] === B.HILLS) f = Math.max(f, BIO[M.cbiome[i]].food * 0.55);
  if (M.river[i]) f += 16;
  const r = M.res[i]; if (r >= 0 && RES[r].food) f += RES[r].food;
  return f * M.fert[i];
}
function computeSiteScores() {
  const { W, H, N } = M;
  for (let i = 0; i < N; i++) {
    if (isWater(i) || M.biome[i] === B.MOUNTAIN || M.biome[i] === B.SNOW) { M.site[i] = -1; continue; }
    const x = i % W, y = (i / W) | 0; let s = 0, coast = 0;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      const nx = x + dx, ny = y + dy; if (!inB(nx, ny)) continue; const j = ny * W + nx;
      s += tileFood(j) * (BIO[M.biome[j]].water ? 0.6 : 1); if (M.res[j] >= 0) s += 12;
      if (M.biome[j] === B.SHALLOW) coast = 1;
    }
    if (M.river[i]) s += 40; if (coast) s += 20;
    if (M.biome[i] === B.HILLS) s += 10;
    M.site[i] = s;
  }
}
function placeResources() {
  const { W, N } = M;
  for (let i = 0; i < N; i++) {
    const b = M.biome[i];
    for (let r = 0; r < RES.length; r++) {
      if (!RES[r].b.includes(b)) continue;
      if (r === 3 && M.landDist[i] > 2 && b !== B.LAKE) continue;
      if (chance(RES[r].p)) {
        const x = i % W, y = (i / W) | 0; let ok = true;
        for (let k = 0; k < 8; k++) { const nx = x + DX8[k], ny = y + DY8[k]; if (inB(nx, ny) && M.res[ny * W + nx] >= 0) ok = false; }
        if (ok) M.res[i] = r; break;
      }
    }
  }
  if (typeof placeOil === 'function') placeOil(); // separate random sequence: the rest of the world is unchanged
}
function findLandmasses() {
  const { W, H, N } = M; M.mass.fill(-1); M.masses = [];
  const q = new Int32Array(N);
  for (let i = 0; i < N; i++) {
    if (M.mass[i] >= 0 || M.elev[i] < SEA) continue;
    const id = M.masses.length; let qh = 0, qt = 0, sx = 0, sy = 0, n = 0; q[qt++] = i; M.mass[i] = id;
    while (qh < qt) { const j = q[qh++], x = j % W, y = (j / W) | 0; sx += x; sy += y; n++; for (let k = 0; k < 4; k++) { const nx = x + DX8[k], ny = y + DY8[k]; if (!inB(nx, ny)) continue; const t = ny * W + nx; if (M.mass[t] < 0 && M.elev[t] >= SEA) { M.mass[t] = id; q[qt++] = t; } } }
    M.masses.push({ id, size: n, cx: sx / n, cy: sy / n, name: null });
  }
}

// ---------------- terrain rendering ----------------
// The terrain is painted once into an offscreen canvas (S px per tile). Every pixel
// samples bilinearly-interpolated elevation (plus fine detail noise) and computes its own
// hillshade from the local gradient, so relief reads like a shaded-relief atlas.
// Biome colours are pre-blurred so climate zones blend softly; coasts are anti-aliased.
const TEXN = makeSimplex(mulberry32(777)), TEXN2 = makeSimplex(mulberry32(4242));
let terrainCanvas = null, tctx = null, timg = null;
let tileR, tileG, tileB, tileShade;
let _rawR, _rawG, _rawB;
function tileColors() {
  const { N } = M;
  tileR = new Float32Array(N); tileG = new Float32Array(N); tileB = new Float32Array(N); tileShade = new Float32Array(N);
  _rawR = new Float32Array(N); _rawG = new Float32Array(N); _rawB = new Float32Array(N);
  for (let i = 0; i < N; i++) rawTileColor(i);
  for (let i = 0; i < N; i++) blurTileColor(i);
}
function rawTileColor(i) {
  const { W, elev: e } = M; const x = i % W, y = (i / W) | 0;
  const b = M.biome[i]; let c;
  const h = Math.max(0, (e[i] - SEA) / (1 - SEA));
  if (BIO[b].water && b !== B.LAKE) c = [214, 200, 156];
  else if (b === B.LAKE) c = [150, 160, 110];
  else {
    const cc = BIO[M.cbiome[i]].color;
    c = b === B.BEACH ? BIO[B.BEACH].color : cc;
    const dry = (0.5 - M.moist[i]) * 16;
    c = [c[0] + dry, c[1] + dry * 0.2, c[2] - dry * 0.6];
    // altitude tint: lowlands lush, uplands browner, peaks rocky
    c = mixRgb(c, [156, 146, 112], smooth(0.32, 0.62, h) * 0.5);
    c = mixRgb(c, [150, 140, 130], smooth(0.58, 0.8, h) * 0.75);
    if (M.fertBase[i] > 1.15) c = mixRgb(c, [92, 120, 62], 0.1);
    if (M.fert[i] < 0.6 && M.paint[i] !== B.WASTE) c = mixRgb(c, [176, 150, 98], (0.6 - M.fert[i]) * 0.9);
  }
  _rawR[i] = c[0]; _rawG[i] = c[1]; _rawB[i] = c[2];
}
function blurTileColor(i) {
  const { W, H } = M; const x = i % W, y = (i / W) | 0;
  if (!isLand(i)) { tileR[i] = _rawR[i]; tileG[i] = _rawG[i]; tileB[i] = _rawB[i]; return; }
  let r = _rawR[i] * 4, g = _rawG[i] * 4, b = _rawB[i] * 4, w = 4;
  for (let k = 0; k < 8; k++) { const nx = x + DX8[k], ny = y + DY8[k]; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue; const j = ny * W + nx; if (!isLand(j)) continue; const wk = k < 4 ? 1 : 0.6; r += _rawR[j] * wk; g += _rawG[j] * wk; b += _rawB[j] * wk; w += wk; }
  tileR[i] = r / w; tileG[i] = g / w; tileB[i] = b / w;
}
function updateTileColor(i) {
  if (!tileR) return;
  rawTileColor(i);
  const { W, H } = M; const x = i % W, y = (i / W) | 0;
  blurTileColor(i);
  for (let k = 0; k < 8; k++) { const nx = x + DX8[k], ny = y + DY8[k]; if (nx >= 0 && ny >= 0 && nx < W && ny < H) blurTileColor(ny * W + nx); }
}
function buildTerrainCanvas() {
  const S = M.S;
  terrainCanvas = document.createElement('canvas');
  terrainCanvas.width = M.W * S; terrainCanvas.height = M.H * S;
  tctx = terrainCanvas.getContext('2d');
  // if the browser resets the graphics card it can wipe this image; repaint it when it comes back
  terrainCanvas.addEventListener('contextrestored', () => { if (typeof recoverCanvases === 'function') recoverCanvases('terrain context restored'); });
  timg = tctx.createImageData(terrainCanvas.width, terrainCanvas.height);
  if (typeof TERQ !== 'undefined') { TERQ.clear(); TERQ_U.clear(); }
  terBlockVer = null; if (typeof R !== 'undefined') { R.terGen = (R.terGen || 0) + 1; HIRES.clear(); CHK.clear(); CHK_LAST.clear(); } // a new world: drop every close-zoom piece
  makeTerrainTiles(); if (typeof TW !== 'undefined') { TW.ver++; TQ_FLY.clear(); HI_FLY.clear(); }
  tileColors();
  renderTerrain(0, 0, M.W - 1, M.H - 1);
}
// The map is drawn from tiles of the terrain image (TT_N x TT_N map tiles, with a TT_P-tile margin so smoothing
// sees the neighbours). Repainting one spot then copies one small tile instead of the whole world image, which
// the browser must do whenever an image it is still drawing from is changed.
const TT_N = 32, TT_P = 1; let TT = null;
function makeTerrainTiles() {
  if (typeof document === 'undefined') return;
  const S = M.S, cw = Math.ceil(M.W / TT_N), ch = Math.ceil(M.H / TT_N); TT = { cw, ch, t: [] };
  for (let ty = 0; ty < ch; ty++) for (let tx = 0; tx < cw; tx++) {
    const x0 = Math.max(0, tx * TT_N - TT_P), y0 = Math.max(0, ty * TT_N - TT_P), x1 = Math.min(M.W, (tx + 1) * TT_N + TT_P), y1 = Math.min(M.H, (ty + 1) * TT_N + TT_P);
    const c = document.createElement('canvas'); c.width = (x1 - x0) * S; c.height = (y1 - y0) * S;
    TT.t.push({ c, x: c.getContext('2d'), x0, y0, x1, y1 });
  }
}
// copy the terrain pixels (and glyphs) of tiles x0..x1, y0..y1 into every terrain tile that holds them
function terrainTilesPut(x0, y0, x1, y1) {
  if (!TT) return;
  const S = M.S;
  for (const t of TT.t) {
    const ax = Math.max(x0, t.x0), ay = Math.max(y0, t.y0), bx = Math.min(x1 + 1, t.x1), by = Math.min(y1 + 1, t.y1);
    if (bx <= ax || by <= ay) continue;
    t.x.putImageData(timg, -t.x0 * S, -t.y0 * S, ax * S, ay * S, (bx - ax) * S, (by - ay) * S);
    t.x.save(); t.x.translate(-t.x0 * S, -t.y0 * S); t.x.beginPath(); t.x.rect(ax * S, ay * S, (bx - ax) * S, (by - ay) * S); t.x.clip();
    drawGlyphs(Math.max(0, ax - 1), Math.max(0, ay - 1), Math.min(M.W - 1, bx), Math.min(M.H - 1, by), t.x, S);
    t.x.restore();
  }
}
// draw world tiles [x0,x1) x [y0,y1) of the terrain at screen origin (ox, oy), z px per tile, edges on whole pixels
function drawTerrainTiles(c, x0, y0, x1, y1, ox, oy, z, d) {
  if (!TT) { c.drawImage(terrainCanvas, x0 * M.S, y0 * M.S, (x1 - x0) * M.S, (y1 - y0) * M.S, ox + x0 * z, oy + y0 * z, (x1 - x0) * z, (y1 - y0) * z); return; }
  const S = M.S, sn = v => Math.round(v * d) / d;
  for (let ty = Math.floor(y0 / TT_N); ty <= Math.min(TT.ch - 1, Math.floor((y1 - 1) / TT_N)); ty++) for (let tx = Math.floor(x0 / TT_N); tx <= Math.min(TT.cw - 1, Math.floor((x1 - 1) / TT_N)); tx++) {
    const t = TT.t[ty * TT.cw + tx], ix0 = Math.max(x0, tx * TT_N), iy0 = Math.max(y0, ty * TT_N), ix1 = Math.min(x1, (tx + 1) * TT_N, M.W), iy1 = Math.min(y1, (ty + 1) * TT_N, M.H);
    if (ix1 <= ix0 || iy1 <= iy0) continue;
    const dx0 = sn(ox + ix0 * z), dy0 = sn(oy + iy0 * z), dx1 = sn(ox + ix1 * z), dy1 = sn(oy + iy1 * z);
    c.drawImage(t.c, (ix0 - t.x0) * S, (iy0 - t.y0) * S, (ix1 - ix0) * S, (iy1 - iy0) * S, dx0, dy0, dx1 - dx0, dy1 - dy0);
  }
}
let _evBuf = null;
// version of each 8x8-tile block of terrain: close-zoom pieces rebuild only where the land was repainted
let terBlockVer = null;
function bumpTerrainBlocks(x0, y0, x1, y1) {
  const BW = Math.ceil(M.W / 8), BH = Math.ceil(M.H / 8);
  if (!terBlockVer || terBlockVer.length !== BW * BH) { terBlockVer = new Uint32Array(BW * BH); return; }
  for (let by = Math.max(0, (y0 - 1) >> 3); by <= Math.min(BH - 1, (y1 + 1) >> 3); by++) for (let bx = Math.max(0, (x0 - 1) >> 3); bx <= Math.min(BW - 1, (x1 + 1) >> 3); bx++) terBlockVer[by * BW + bx]++;
}
function renderTerrain(x0, y0, x1, y1) {
  if (typeof TW !== 'undefined') { TW.ver++; if (TQ_FLY.size) tqStamp(x0, y0, x1, y1); }
  terrainPixels({ data: timg.data, S: M.S, w: M.W * M.S, ox: 0, oy: 0 }, x0, y0, x1, y1);
  applyTerrain(x0, y0, x1, y1);
}
// paste pixels made by a terrain worker (data: w x h for tiles x0..x1, y0..y1) into the world image, then finish
function applyTerrainPixels(x0, y0, x1, y1, data, w) {
  const S = M.S, PW = M.W * S, td = timg.data, px0 = x0 * S, py0 = y0 * S, h = data.length / 4 / w;
  for (let r = 0; r < h; r++) td.set(data.subarray(r * w * 4, (r + 1) * w * 4), ((py0 + r) * PW + px0) * 4);
  applyTerrain(x0, y0, x1, y1);
}
// the world image's pixels for tiles x0..x1, y0..y1 are ready: show them (glyphs, tiles, close-up and map caches)
function applyTerrain(x0, y0, x1, y1) {
  if (typeof R !== 'undefined') { R.terVer++; baseDirty(x0 <= 0 && y0 <= 0 && x1 >= M.W - 1 && y1 >= M.H - 1 ? 'full' : [x0, y0, x1 + 1, y1 + 1]); }
  bumpTerrainBlocks(x0, y0, x1, y1);
  const { W, S } = M;
  x0 = clamp(x0, 0, W - 1); x1 = clamp(x1, 0, W - 1); y0 = clamp(y0, 0, M.H - 1); y1 = clamp(y1, 0, M.H - 1);
  const px0 = x0 * S, px1 = (x1 + 1) * S, py0 = y0 * S, py1 = (y1 + 1) * S;
  tctx.putImageData(timg, 0, 0, px0, py0, px1 - px0, py1 - py0);
  tctx.save();
  tctx.beginPath(); tctx.rect(px0, py0, px1 - px0, py1 - py0); tctx.clip();
  drawGlyphs(Math.max(0, x0 - 1), Math.max(0, y0 - 1), Math.min(W - 1, x1 + 1), Math.min(M.H - 1, y1 + 1));
  tctx.restore();
  terrainTilesPut(x0, y0, x1, y1);
}
// Paint the terrain of tiles x0..x1, y0..y1 into tgt (an RGBA buffer tgt.w px wide whose top-left is world pixel
// tgt.ox, tgt.oy at tgt.S px per tile). Noise is taken in base-resolution units so every resolution looks alike.
function terrainPixels(tgt, x0, y0, x1, y1) {
  const { W, H, elev: e } = M, S = tgt.S, F = M.S / S;
  x0 = clamp(x0, 0, W - 1); x1 = clamp(x1, 0, W - 1); y0 = clamp(y0, 0, H - 1); y1 = clamp(y1, 0, H - 1);
  const data = tgt.data, PW = W * S, PH = H * S;
  const px0 = x0 * S, px1 = (x1 + 1) * S, py0 = y0 * S, py1 = (y1 + 1) * S;
  // 1) elevation buffer with a 1px margin
  const bx0 = Math.max(0, px0 - 1), by0 = Math.max(0, py0 - 1), bx1 = Math.min(PW, px1 + 1), by1 = Math.min(PH, py1 + 1);
  const bw = bx1 - bx0, bh = by1 - by0;
  if (!_evBuf || _evBuf.length < bw * bh) _evBuf = new Float32Array(bw * bh);
  const EB = _evBuf; const invS = 1 / S;
  for (let py = by0; py < by1; py++) {
    // Catmull-Rom (bicubic) elevation: smooth slopes, so the hillshade has no seams along tile edges
    const fy = (py + 0.5) * invS - 0.5, iy = Math.floor(fy), ty = fy - iy;
    const wy0 = ((-0.5 * ty + 1) * ty - 0.5) * ty, wy1 = (1.5 * ty - 2.5) * ty * ty + 1, wy2 = ((-1.5 * ty + 2) * ty + 0.5) * ty, wy3 = (0.5 * ty - 0.5) * ty * ty;
    const ra = clamp(iy - 1, 0, H - 1) * W, rb = clamp(iy, 0, H - 1) * W, rc = clamp(iy + 1, 0, H - 1) * W, rd = clamp(iy + 2, 0, H - 1) * W, row = (py - by0) * bw;
    for (let px = bx0; px < bx1; px++) {
      const fx = (px + 0.5) * invS - 0.5, ix = Math.floor(fx), tx = fx - ix;
      const wx0 = ((-0.5 * tx + 1) * tx - 0.5) * tx, wx1 = (1.5 * tx - 2.5) * tx * tx + 1, wx2 = ((-1.5 * tx + 2) * tx + 0.5) * tx, wx3 = (0.5 * tx - 0.5) * tx * tx;
      const c0 = clamp(ix - 1, 0, W - 1), c1 = clamp(ix, 0, W - 1), c2 = clamp(ix + 1, 0, W - 1), c3 = clamp(ix + 2, 0, W - 1);
      let v = (e[ra + c0] * wx0 + e[ra + c1] * wx1 + e[ra + c2] * wx2 + e[ra + c3] * wx3) * wy0
            + (e[rb + c0] * wx0 + e[rb + c1] * wx1 + e[rb + c2] * wx2 + e[rb + c3] * wx3) * wy1
            + (e[rc + c0] * wx0 + e[rc + c1] * wx1 + e[rc + c2] * wx2 + e[rc + c3] * wx3) * wy2
            + (e[rd + c0] * wx0 + e[rd + c1] * wx1 + e[rd + c2] * wx2 + e[rd + c3] * wx3) * wy3;
      if (v > SEA - 0.01) { const land = smooth(SEA - 0.01, SEA + 0.03, v); v += (TEXN(px * F * 0.11, py * F * 0.11) * 0.8 + TEXN2(px * F * 0.32, py * F * 0.32) * 0.2) * (0.004 + 0.02 * smooth(0.55, 0.85, v)) * land; }
      EB[row + px - bx0] = v;
    }
  }
  const at = (px, py) => EB[(clamp(py, by0, by1 - 1) - by0) * bw + clamp(px, bx0, bx1 - 1) - bx0];
  const K = 34 * S; // hillshade strength in tile-space gradient
  for (let py = py0; py < py1; py++) {
    const fy = (py + 0.5) * invS - 0.5; let iy = Math.floor(fy); let ty = fy - iy; let iy1 = iy + 1;
    if (iy < 0) { iy = 0; ty = 0; } if (iy1 > H - 1) iy1 = H - 1;
    for (let px = px0; px < px1; px++) {
      const nx = px * F, ny = py * F;
      // biome colours are sampled through a small noise warp, so tile edges read as organic patches, not squares
      const wxp = TEXN(nx * 0.045, ny * 0.045) * 0.9, wyp = TEXN2(nx * 0.045 + 17, ny * 0.045 + 5) * 0.9;
      let fx = (px + 0.5) * invS - 0.5 + wxp, fyw = fy + wyp; let ix = Math.floor(fx); let tx = fx - ix; let ix1 = ix + 1;
      if (ix < 0) { ix = 0; tx = 0; } if (ix1 > W - 1) ix1 = W - 1; if (ix > W - 1) { ix = W - 1; ix1 = W - 1; tx = 0; }
      let jy = Math.floor(fyw), ty2 = fyw - jy, jy1 = jy + 1; if (jy < 0) { jy = 0; ty2 = 0; } if (jy1 > H - 1) jy1 = H - 1; if (jy > H - 1) { jy = H - 1; jy1 = H - 1; ty2 = 0; }
      ty = ty2; iy = jy; iy1 = jy1;
      // smoother-step weights soften the bilinear diamond pattern
      tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty);
      const a = iy * W + ix, b = iy * W + ix1, c = iy1 * W + ix, d = iy1 * W + ix1;
      const w00 = (1 - tx) * (1 - ty), w10 = tx * (1 - ty), w01 = (1 - tx) * ty, w11 = tx * ty;
      const ev = at(px, py);
      const noise = hash2(Math.floor(nx), Math.floor(ny)) - 0.5;
      const lk = M.lake[a] * w00 + M.lake[b] * w10 + M.lake[c] * w01 + M.lake[d] * w11;
      const tmp = M.temp[a] * w00 + M.temp[b] * w10 + M.temp[c] * w01 + M.temp[d] * w11;
      // --- water colour
      let wr, wg, wb;
      {
        const dp = Math.max(0, (SEA - ev) / SEA);
        const t1 = smooth(0, 0.16, dp), t2 = smooth(0.12, 0.7, dp);
        // diorama water: turquoise shallows, clear blue sea, deep navy far out
        wr = lerp(lerp(104, 40, t1), 20, t2); wg = lerp(lerp(206, 132, t1), 62, t2); wb = lerp(lerp(214, 186, t1), 122, t2);
        const sw = TEXN(nx * 0.02, ny * 0.02) * 0.5 + TEXN2(nx * 0.06, ny * 0.045) * 0.5;
        wr += sw * 5; wg += sw * 7; wb += sw * 9;
        const surf = smooth(SEA - 0.009, SEA, ev); // white surf line
        wr = lerp(wr, 248, surf * 0.85); wg = lerp(wg, 252, surf * 0.85); wb = lerp(wb, 246, surf * 0.85);
        const near = 1 - smooth(0, 0.07, dp); // soft ripple bands just off the shore
        if (near > 0) { const band = (Math.sin(dp * 320 + TEXN(nx * 0.05, ny * 0.05) * 2) * 0.5 + 0.5) * near * 0.2; wr = lerp(wr, 200, band); wg = lerp(wg, 244, band); wb = lerp(wb, 240, band); }
        if (tmp < 0.1) { const f = clamp((0.1 - tmp) * 9 + TEXN(nx / 22, ny / 22) * 0.45, 0, 0.92); wr = lerp(wr, 222, f); wg = lerp(wg, 234, f); wb = lerp(wb, 242, f); }
      }
      let r, g, bl;
      if (lk > 0.45 && ev >= SEA - 0.02) {
        const k2 = smooth(0.45, 0.7, lk);
        r = lerp(120, 48, k2); g = lerp(150, 122, k2); bl = lerp(130, 160, k2);
      } else {
        // --- land colour
        let lr = tileR[a] * w00 + tileR[b] * w10 + tileR[c] * w01 + tileR[d] * w11;
        let lg = tileG[a] * w00 + tileG[b] * w10 + tileG[c] * w01 + tileG[d] * w11;
        let lb = tileB[a] * w00 + tileB[b] * w10 + tileB[c] * w01 + tileB[d] * w11;
        const h = (ev - SEA) / (1 - SEA);
        const gx = at(px - 1, py) - at(px + 1, py), gy = at(px, py - 1) - at(px, py + 1);
        let sh = 1 + (gx * 0.7 + gy * 0.7) * K * (0.6 + h * 0.6);
        sh = 1 + Math.tanh((sh - 1) * 0.45) * 0.34; // soft limit: smooth toy-like relief instead of hard dark speckles
        const tex = TEXN2(nx * 0.5, ny * 0.5) * 0.04;
        lr *= sh + tex; lg *= sh + tex; lb *= sh + tex;
        const snow = clamp(smooth(0.66, 0.84, h + noise * 0.06) + smooth(0.2, 0.12, tmp) * 0.85, 0, 0.96);
        if (snow > 0) { const sv = 236 * clamp(sh, 0.8, 1.1); lr = lerp(lr, sv, snow); lg = lerp(lg, sv + 4, snow); lb = lerp(lb, sv + 12, snow); }
        // beach / shoreline tint
        const shore = 1 - smooth(SEA, SEA + 0.012, ev);
        if (shore > 0 && tmp > 0.3) { lr = lerp(lr, 222, shore * 0.55); lg = lerp(lg, 206, shore * 0.55); lb = lerp(lb, 160, shore * 0.55); }
        // anti-aliased coastline
        const land = smooth(SEA - 0.0035, SEA + 0.0035, ev);
        r = lerp(wr, lr, land); g = lerp(wg, lg, land); bl = lerp(wb, lb, land);
        r += noise * 3; g += noise * 3; bl += noise * 3;
      }
      const o = ((py - tgt.oy) * tgt.w + px - tgt.ox) * 4;
      data[o] = r; data[o + 1] = g; data[o + 2] = bl; data[o + 3] = 255;
    }
  }
}
function drawGlyphs(x0, y0, x1, y1, ctx = tctx, S = M.S) {
  const { W } = M;
  // rivers
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const i = y * W + x; if (!M.river[i]) continue;
    const d = M.down[i]; if (d < 0) continue;
    const jx = (hash2(x, y * 7) - 0.5) * S * 0.45, jy = (hash2(x * 3, y) - 0.5) * S * 0.45;
    const dx = d % W, dy = (d / W) | 0;
    const kx = M.river[d] ? (hash2(dx, dy * 7) - 0.5) * S * 0.45 : 0, ky = M.river[d] ? (hash2(dx * 3, dy) - 0.5) * S * 0.45 : 0;
    const w = clamp(Math.sqrt(M.flow[i] / M.riverThr) * 0.95, 0.9, 3.4) * S / 8;
    const ax = (x + 0.5) * S + jx, ay = (y + 0.5) * S + jy, bx = (dx + 0.5) * S + kx, by = (dy + 0.5) * S + ky;
    ctx.strokeStyle = 'rgba(40,80,110,0.35)'; ctx.lineWidth = w + 1.2; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
    ctx.strokeStyle = 'rgba(76,140,184,0.95)'; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
  }
  // vegetation & mountains
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const i = y * W + x; const b = M.biome[i], cb = M.cbiome[i];
    const cx = (x + 0.5) * S, cy = (y + 0.5) * S;
    if (b === B.FOREST || b === B.JUNGLE || (b === B.HILLS && (cb === B.FOREST || cb === B.JUNGLE) && hash2(x, y) < 0.5)) {
      const n = b === B.JUNGLE ? 3 : (hash2(x * 3, y * 5) < 0.5 ? 2 : 1);
      for (let k = 0; k < n; k++) {
        const ox = (hash2(x * 5 + k, y) - 0.5) * S * 0.9, oy = (hash2(x, y * 5 + k) - 0.5) * S * 0.9;
        const r = S * (b === B.JUNGLE ? 0.22 : 0.2) * (0.8 + hash2(x + k, y + k) * 0.5);
        ctx.fillStyle = b === B.JUNGLE ? 'rgba(18,62,26,0.35)' : 'rgba(22,58,26,0.32)';
        ctx.beginPath(); ctx.arc(cx + ox + r * 0.3, cy + oy + r * 0.3, r, 0, 6.283); ctx.fill();
        ctx.fillStyle = b === B.JUNGLE ? 'rgba(52,124,58,0.75)' : 'rgba(64,120,60,0.7)';
        ctx.beginPath(); ctx.arc(cx + ox, cy + oy, r, 0, 6.283); ctx.fill();
      }
    } else if (b === B.TAIGA || (b === B.HILLS && cb === B.TAIGA)) {
      for (let k = 0; k < 2; k++) {
        const ox = (hash2(x * 5 + k, y) - 0.5) * S * 0.9, oy = (hash2(x, y * 5 + k) - 0.5) * S * 0.9;
        const s = S * 0.28;
        ctx.fillStyle = 'rgba(38,78,64,0.7)';
        ctx.beginPath(); ctx.moveTo(cx + ox, cy + oy - s); ctx.lineTo(cx + ox + s * 0.6, cy + oy + s * 0.5); ctx.lineTo(cx + ox - s * 0.6, cy + oy + s * 0.5); ctx.fill();
      }
    } else if (b === B.MOUNTAIN && hash2(x * 11, y * 13) < 0.4) {
      const s = S * (0.55 + hash2(x, y) * 0.3), ox = (hash2(x * 2, y) - 0.5) * S * 0.4;
      const h = (M.elev[i] - SEA) / (1 - SEA);
      ctx.fillStyle = 'rgba(168,158,146,0.55)';
      ctx.beginPath(); ctx.moveTo(cx + ox, cy - s * 0.75); ctx.lineTo(cx + ox + s * 0.7, cy + s * 0.4); ctx.lineTo(cx + ox - s * 0.7, cy + s * 0.4); ctx.fill();
      ctx.fillStyle = 'rgba(60,54,50,0.35)';
      ctx.beginPath(); ctx.moveTo(cx + ox, cy - s * 0.75); ctx.lineTo(cx + ox + s * 0.7, cy + s * 0.4); ctx.lineTo(cx + ox + s * 0.1, cy + s * 0.4); ctx.fill();
      if (h > 0.68 || M.temp[i] < 0.3) { ctx.fillStyle = 'rgba(245,248,252,0.8)'; ctx.beginPath(); ctx.moveTo(cx + ox, cy - s * 0.75); ctx.lineTo(cx + ox + s * 0.26, cy - s * 0.32); ctx.lineTo(cx + ox - s * 0.26, cy - s * 0.32); ctx.fill(); }
    } else if (b === B.HILLS && hash2(x * 7, y * 3) < 0.35) {
      ctx.strokeStyle = 'rgba(60,56,40,0.35)'; ctx.lineWidth = S * 0.1;
      ctx.beginPath(); ctx.arc(cx, cy + S * 0.2, S * 0.3, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
    } else if (b === B.SWAMP && hash2(x, y * 3) < 0.6) {
      ctx.strokeStyle = 'rgba(40,70,60,0.6)'; ctx.lineWidth = S * 0.08;
      for (let k = -1; k <= 1; k++) { ctx.beginPath(); ctx.moveTo(cx + k * S * 0.2, cy + S * 0.2); ctx.lineTo(cx + k * S * 0.25, cy - S * 0.15); ctx.stroke(); }
    } else if (b === B.DESERT && hash2(x * 3, y * 9) < 0.25) {
      ctx.strokeStyle = 'rgba(170,140,90,0.45)'; ctx.lineWidth = S * 0.08;
      ctx.beginPath(); ctx.moveTo(cx - S * 0.35, cy); ctx.quadraticCurveTo(cx, cy - S * 0.25, cx + S * 0.35, cy); ctx.stroke();
    } else if (b === B.WASTE) {
      ctx.fillStyle = 'rgba(40,30,28,0.35)'; ctx.fillRect(cx - S * 0.3 + hash2(x, y) * S * 0.3, cy - S * 0.1, S * 0.2, S * 0.2);
    }
  }
}
// After terraforming: rebuild everything derived from elevation, then repaint only
// the region where biomes, rivers or lakes actually changed (plus the edited box).
function rebuildTerrain(box) {
  const b0 = M.biome.slice(), r0 = M.river.slice(), l0 = M.lake.slice();
  deriveHydrology(false);
  findLandmasses();
  if (!timg) return;
  // repaint only the 16x16 chunks that actually changed (scattered river shifts used to stretch one giant box)
  const { W, H, N } = M, CS = 16, CW = Math.ceil(W / CS), CH = Math.ceil(H / CS), dirty = new Uint8Array(CW * CH);
  const mark = (x, y) => { for (let yy = Math.max(0, ((y - 2) / CS) | 0); yy <= Math.min(CH - 1, ((y + 2) / CS) | 0); yy++) for (let xx = Math.max(0, ((x - 2) / CS) | 0); xx <= Math.min(CW - 1, ((x + 2) / CS) | 0); xx++) dirty[yy * CW + xx] = 1; };
  if (box) for (let y = Math.max(0, box[1]); y <= Math.min(H - 1, box[3]); y += 4) for (let x = Math.max(0, box[0]); x <= Math.min(W - 1, box[2]); x += 4) mark(x, y);
  for (let i = 0; i < N; i++) if (b0[i] !== M.biome[i] || r0[i] !== M.river[i] || l0[i] !== M.lake[i]) mark(i % W, (i / W) | 0);
  for (let cy = 0; cy < CH; cy++) for (let cx = 0; cx < CW; cx++) {
    if (!dirty[cy * CW + cx]) continue;
    const x0 = cx * CS, y0 = cy * CS, x1 = Math.min(W - 1, x0 + CS - 1), y1 = Math.min(H - 1, y0 + CS - 1);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) rawTileColor(y * W + x);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) blurTileColor(y * W + x);
    if (typeof queueTerrain === 'function' && typeof document !== 'undefined') queueTerrain(x0, y0, x1, y1, !!rebuildTerrain.urgent); else renderTerrain(x0, y0, x1, y1); // drawn over the next frames
  }
}
// quick preview of a generated world (1 px per tile) for the New World dialog
function previewWorld(cv) {
  const { W, H, N } = M; cv.width = W; cv.height = H;
  const x = cv.getContext('2d'); const img = x.createImageData(W, H);
  for (let i = 0; i < N; i++) {
    const b = M.biome[i]; let c;
    if (b === B.LAKE) c = [56, 120, 158];
    else if (BIO[b].water) { const dp = (SEA - M.elev[i]) / SEA; c = [lerp(70, 16, smooth(0, 0.6, dp)), lerp(150, 44, smooth(0, 0.6, dp)), lerp(170, 92, smooth(0, 0.6, dp))]; }
    else { c = BIO[M.cbiome[i]].color; const h = (M.elev[i] - SEA) / (1 - SEA); if (b === B.MOUNTAIN) c = mixRgb(c, [150, 140, 130], 0.7); else if (b === B.HILLS) c = mixRgb(c, [140, 130, 96], 0.35); if (h > 0.75 || M.cbiome[i] === B.SNOW) c = [236, 240, 246]; if (M.river[i]) c = mixRgb(c, [60, 120, 170], 0.6); }
    const xx = i % W, yy = (i / W) | 0; const l = M.elev[Math.max(0, i - 1)], r = M.elev[Math.min(N - 1, i + 1)];
    const sh = BIO[b].water ? 1 : clamp(1 + (l - r) * 6, 0.75, 1.25);
    img.data[i * 4] = c[0] * sh; img.data[i * 4 + 1] = c[1] * sh; img.data[i * 4 + 2] = c[2] * sh; img.data[i * 4 + 3] = 255;
  }
  x.putImageData(img, 0, 0);
}
