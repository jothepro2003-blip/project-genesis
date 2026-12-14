// Project Genesis — 3D renderer (look test).
// The simulation, UI and camera state stay as they are (global scripts). This module draws the world with
// Three.js (WebGL) instead of the 2D canvas, and takes over the game's screen<->world conversions so that
// clicks, powers and brushes land on the 3D ground.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

const G3 = { on: false };
window.G3 = G3;

// ---------- helpers ----------
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const lin = c => { c /= 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
function hash2(x, y) { let h = (x * 374761393 + y * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function vnoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi), b = hash2(xi + 1, yi), c = hash2(xi, yi + 1), d = hash2(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, y) { return vnoise(x, y) * 0.5 + vnoise(x * 2.1, y * 2.1) * 0.27 + vnoise(x * 4.3, y * 4.3) * 0.15 + vnoise(x * 8.7, y * 8.7) * 0.08; }

// ---------- state ----------
let renderer, scene, camera, sun, hemi, sky, waterMat, water, terrain, terrGeo, terrMat, terrTex, terrCanvas, terrCtx, depthTex;
let HMAX = 9, SUB = 3, Hs = null, Wt = 0, Ht = 0;
// per-tile farmland (rgb: crop colour as sqrt(linear), a: 1 crop field, 0.5 pasture), per-tile grass density,
// and the terrain's own colour + height per vertex (for grass to stand on the ground and take its colour)
let fieldTex = null, fieldData = null, grassMaskTex = null, grassMask = null, groundTex = null, groundData = null;
const uBump = { value: 1 }, uField = { value: null }, uMapSize = { value: new THREE.Vector2(1, 1) }, uLine = { value: 1 };
const uDim = { value: new THREE.Color(1, 1, 1) }, uGlint = { value: new THREE.Color(1, 1, 1) }; // day and night: how dark unlit things get, and the sun's (or moon's) glint colour
const tmpV = new THREE.Vector3(), tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpS = new THREE.Vector3(), tmpC = new THREE.Color();
const ray = new THREE.Raycaster(); const uWash = { value: 1 }; const uBGlowTex = { value: null }, uBGlow = { value: 0.5 };
let yaw = 0, tiltAdj = 0; // player orbit (middle mouse / Alt-drag)
let plazas = null, trees = null, houses = null, roofs = null, keeps = null, wallsM = null, towersM = null, soldiers = null, banners = null, hulls = null, sails = null;
let labelBox = null; const labelPool = [];
let lastCityT = -1e9, lastTerrT = -1e9, lastTreeT = -1e9, dirtyBox = null, treeDirty = true;

// ---------- heights ----------
function tileHeight(i) {
  const e = M.elev[i];
  if (isWater(i)) return Math.max(-3.2, -0.35 - (SEA - e) * 14);
  const h = Math.max(0, (e - SEA) / (1 - SEA));
  return 0.14 + Math.pow(h, 1.55) * HMAX;
}
function buildHeights(box) {
  const W = M.W, H = M.H;
  if (!Hs) Hs = new Float32Array(W * H);
  const raw = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) raw[i] = tileHeight(i);
  const [x0, y0, x1, y1] = box || [0, 0, W, H];
  for (let y = Math.max(0, y0 - 2); y < Math.min(H, y1 + 2); y++) for (let x = Math.max(0, x0 - 2); x < Math.min(W, x1 + 2); x++) {
    const i = y * W + x; let s = raw[i] * 4, w = 4;
    for (let k = 0; k < 8; k++) { const nx = x + DX8[k], ny = y + DY8[k]; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue; const wk = k < 4 ? 1 : 0.6; s += raw[ny * W + nx] * wk; w += wk; }
    let v = s / w; const land = isLand(i);
    v = land ? Math.max(0.1, v) : Math.min(-0.12, v);
    Hs[i] = v;
  }
  // towns sit on a gentle plateau that eases back into the hills, instead of sinking into the slope
  if (!Fw || Fw.length !== W * H) Fw = new Float32Array(W * H);
  for (let y = Math.max(0, y0 - 5); y < Math.min(H, y1 + 5); y++) for (let x = Math.max(0, x0 - 5); x < Math.min(W, x1 + 5); x++) Fw[y * W + x] = 0;
  for (const c of G.cities || []) {
    if (c.x < x0 - 5 || c.x > x1 + 5 || c.y < y0 - 5 || c.y > y1 + 5) continue;
    const Rc = townRadius(c), Hc = Hs[c.y * W + c.x], r = Math.ceil(Rc + 1.6);
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      const x = c.x + dx, y = c.y + dy; if (x < 0 || y < 0 || x >= W || y >= H || x < x0 - 2 || x >= x1 + 2 || y < y0 - 2 || y >= y1 + 2) continue;
      const i = y * W + x; if (!isLand(i)) continue;
      const w = 1 - smooth(Rc * 0.75, Rc + 1.5, Math.hypot(dx, dy)); if (w <= 0) continue;
      Hs[i] += (Math.max(0.12, Hc) - Hs[i]) * w; if (w > Fw[i]) Fw[i] = w;
    }
  }
}
let Fw = null;
const townRadius = c => 1.35 * (0.12 + 0.14 * Math.sqrt(clamp(Math.round(Math.sqrt(c.pop) / 3.6), 3, 70))) + 0.35;
function flatAt(x, y) { if (!Fw) return 0; const W = M.W, H = M.H, gx = clamp(x - 0.5, 0, W - 1), gy = clamp(y - 0.5, 0, H - 1), x0 = Math.floor(gx), y0 = Math.floor(gy), x1 = Math.min(W - 1, x0 + 1), y1 = Math.min(H - 1, y0 + 1), fx = gx - x0, fy = gy - y0;
  return (Fw[y0 * W + x0] * (1 - fx) + Fw[y0 * W + x1] * fx) * (1 - fy) + (Fw[y1 * W + x0] * (1 - fx) + Fw[y1 * W + x1] * fx) * fy; }
function hGrid(gx, gy) { // bilinear over tile centres; gx,gy in tile-centre space
  const W = M.W, H = M.H;
  if (gx < 0 || gy < 0 || gx > W - 1 || gy > H - 1) {
    const cx = clamp(gx, 0, W - 1), cy = clamp(gy, 0, H - 1); const d = Math.hypot(gx - cx, gy - cy);
    return Math.min(hGrid(cx, cy), -0.4) - d * 0.3;
  }
  const x0 = Math.floor(gx), y0 = Math.floor(gy), x1 = Math.min(W - 1, x0 + 1), y1 = Math.min(H - 1, y0 + 1), fx = gx - x0, fy = gy - y0;
  const a = Hs[y0 * W + x0], b = Hs[y0 * W + x1], c = Hs[y1 * W + x0], d = Hs[y1 * W + x1];
  return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy;
}
function detail(x, y, base) { // fine relief so slopes are not glassy
  const land = base > 0.05 ? 1 : 0;
  const n = fbm(x * 0.9, y * 0.9) - 0.5;
  return n * (land ? 0.12 + Math.min(1, base / HMAX) * 0.9 : 0.15);
}
// Mountains: sharp crests, spurs and gullies from ridged noise, only where the ground is already high, so the
// smooth tile heights don't read as blobs. A slight warp keeps the ridges from lining up with the map grid.
function ridged(x, y) {
  const wx = x + (vnoise(x * 0.27 + 11, y * 0.27) - 0.5) * 2.4, wy = y + (vnoise(x * 0.27, y * 0.27 + 23) - 0.5) * 2.4;
  let s = 0, a = 0.6, f = 0.3, ws = 0;
  for (let k = 0; k < 3; k++) { const r = 1 - Math.abs(2 * vnoise(wx * f + k * 17.3, wy * f - k * 9.1) - 1); s += r * r * a; ws += a; a *= 0.5; f *= 2.05; }
  return s / ws;
}
function mountK(b) { return smooth(0.2 * HMAX, 0.55 * HMAX, b); }
function hAt(x, y) { const b = hGrid(x - 0.5, y - 0.5), fl = 1 - flatAt(x, y) * 0.92, m = mountK(b); return b + detail(x, y, b) * fl + (m > 0 ? m * (ridged(x, y) - 0.32) * HMAX * (0.25 + 0.25 * vnoise(x * 0.06 + 5, y * 0.06)) * fl : 0); } // game coords (tile i spans [i, i+1))
G3.hAt = hAt;

// ---------- terrain ----------
const ROCK = [0.26, 0.235, 0.21], SNOW = [0.86, 0.88, 0.92], SAND = [0.52, 0.46, 0.33], SEABED = [0.24, 0.29, 0.24], RIVER = [0.16, 0.36, 0.52];
// The 3D ground has its own palette per land type, richer than the flat map's (whose colours carry 2D shading);
// a quarter of the game's own tile colour is kept so scorched, blighted or changed ground still shows.
const hexL = h => [lin(h >> 16), lin((h >> 8) & 255), lin(h & 255)];
const PAL = [];
function buildPalette() {
  // earthy, lived-in colours: olive meadows, dark woods, ochre steppe, umber rock
  const P = {}; P[B.DEEP] = P[B.OCEAN] = 0x34402f; P[B.SHALLOW] = 0xa8976a; P[B.LAKE] = 0x5a6640; P[B.BEACH] = 0xc9b487;
  P[B.GRASS] = 0x5e7f33; P[B.PLAINS] = 0x8a9446; P[B.FOREST] = 0x34572a; P[B.JUNGLE] = 0x2c6128; P[B.DESERT] = 0xc49e60;
  P[B.SAVANNA] = 0xa48f4a; P[B.TUNDRA] = 0x7a8268; P[B.SNOW] = 0xe2e6ec; P[B.HILLS] = 0x6c7a3c; P[B.MOUNTAIN] = 0x6c6358;
  P[B.SWAMP] = 0x40522c; P[B.TAIGA] = 0x3d5a3a; P[B.WASTE] = 0x675a4b;
  for (let k = 0; k < 32; k++) PAL[k] = hexL(P[k] != null ? P[k] : 0x7a9a50);
}
function tileBase(i) {
  let bi = M.biome[i]; if (bi === B.HILLS && M.cbiome) bi = M.cbiome[i];
  const p = PAL[bi] || PAL[B.GRASS], v = 0.92 + hash2(i, 91) * 0.16;
  let r = (p[0] * 0.75 + lin(tileR[i]) * 0.25) * v, g = (p[1] * 0.75 + lin(tileG[i]) * 0.25) * v, b = (p[2] * 0.75 + lin(tileB[i]) * 0.25) * v;
  if (M.biome[i] === B.HILLS) { r *= 0.92; g *= 0.94; b *= 0.9; }
  if (M.fertBase && M.fertBase[i] > 0) { const f = clamp(M.fert[i] / M.fertBase[i], 0, 1.3); if (f < 0.85) { const k = (0.85 - f) * 0.9; r += (0.42 - r) * k; g += (0.34 - g) * k; b += (0.2 - b) * k; } }
  return [r, g, b];
}
function tileRGB(gx, gy) {
  if (!PAL.length) buildPalette();
  const W = M.W, H = M.H; gx = clamp(gx, 0, W - 1); gy = clamp(gy, 0, H - 1);
  const x0 = Math.floor(gx), y0 = Math.floor(gy), x1 = Math.min(W - 1, x0 + 1), y1 = Math.min(H - 1, y0 + 1), fx = gx - x0, fy = gy - y0;
  const out = [0, 0, 0];
  const ws = [(1 - fx) * (1 - fy), fx * (1 - fy), (1 - fx) * fy, fx * fy], ids = [y0 * W + x0, y0 * W + x1, y1 * W + x0, y1 * W + x1];
  for (let k = 0; k < 4; k++) { const i = ids[k]; let [r, g, b] = tileBase(i); if (M.river[i] && isLand(i)) { r = r * 0.35 + RIVER[0] * 0.65; g = g * 0.35 + RIVER[1] * 0.65; b = b * 0.35 + RIVER[2] * 0.65; } out[0] += r * ws[k]; out[1] += g * ws[k]; out[2] += b * ws[k]; }
  return out;
}
// the ground's painted detail, shared by the playable land and the far islands (GLSL; needs vWP, vWN, diffuseColor)
const NOISE_GLSL = 'float th21(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }\nfloat tn2(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(th21(i),th21(i+vec2(1,0)),f.x), mix(th21(i+vec2(0,1)),th21(i+vec2(1,1)),f.x), f.y); }\n';
const GROUND_GLSL = `      // ground texture: patches of dry and lush land, fine grain, and layered rock on steep faces
      vec2 gp = vWP.xz; float landK = smoothstep(0.02, 0.2, vWP.y), slopeK = smoothstep(0.12, 0.45, 1.0 - vWN.y);
      float macro = tn2(gp*0.31 + 7.0)*0.55 + tn2(gp*0.83)*0.3 + tn2(gp*2.1)*0.15;
      float dry = smoothstep(0.5, 0.78, macro), lush = 1.0 - smoothstep(0.22, 0.5, macro);
      vec3 gc = diffuseColor.rgb;
      gc = mix(gc, gc*vec3(1.16, 1.02, 0.74), dry*0.42*landK*(1.0 - slopeK));
      gc = mix(gc, gc*vec3(0.74, 0.88, 0.78), lush*0.38*landK);
      vec2 sp = mix(gp, vec2(vWP.x + vWP.z, vWP.y*1.6), smoothstep(0.25, 0.6, 1.0 - vWN.y)); // on cliffs, run the grain up the face instead of stretching it
      float dn = tn2(sp*9.0)*0.4 + tn2(sp*23.0)*0.32 + tn2(sp*61.0)*0.18 + tn2(sp*150.0)*0.1;
      gc *= 0.8 + dn*0.4;
      float strata = 0.5 + 0.5*sin(vWP.y*9.0 + tn2(gp*0.9)*7.0 + tn2(sp*4.0)*2.5);
      gc *= mix(1.0, 0.86 + strata*0.18 + (tn2(sp*3.0) - 0.5)*0.2, slopeK*landK);
`;
const BUMP_GLSL = `      {
        // small bumps catch the light, so the ground reads as soil, grass and stone rather than plastic
        vec2 q = mix(vWP.xz, vec2(vWP.x + vWP.z, vWP.y*1.6), smoothstep(0.25, 0.6, 1.0 - vWN.y)); float e = 0.04;
        #define BH(v) (tn2((v)*2.3)*0.45 + tn2((v)*6.5)*0.33 + tn2((v)*17.0)*0.22)
        float gx = (BH(q + vec2(e, 0.0)) - BH(q - vec2(e, 0.0))) / (2.0*e), gz = (BH(q + vec2(0.0, e)) - BH(q - vec2(0.0, e))) / (2.0*e);
        float rk = smoothstep(0.12, 0.45, 1.0 - vWN.y), fadeB = 1.0 - smoothstep(60.0, 220.0, length(cameraPosition - vWP));
        float bs = mix(0.07, 0.16, rk) * smoothstep(0.02, 0.2, vWP.y) * fadeB * uBump;
        normal = normalize(normal - (viewMatrix * vec4(gx*bs, 0.0, gz*bs, 0.0)).xyz);
      }`;
function buildTerrain() {
  Wt = M.W; Ht = M.H; HMAX = 6.5 * Math.sqrt(M.W / 210);
  SUB = M.W * M.H > 30000 ? 2 : 3;
  buildHeights();
  const nx = Wt * SUB + 1, ny = Ht * SUB + 1;
  terrGeo = new THREE.BufferGeometry();
  const pos = new Float32Array(nx * ny * 3), col = new Float32Array(nx * ny * 3), uv = new Float32Array(nx * ny * 2);
  const idx = new Uint32Array((nx - 1) * (ny - 1) * 6);
  let k = 0;
  for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) { const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1; idx[k++] = a; idx[k++] = c; idx[k++] = b; idx[k++] = b; idx[k++] = c; idx[k++] = d; }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const v = j * nx + i; uv[v * 2] = i / (nx - 1); uv[v * 2 + 1] = j / (ny - 1); }
  terrGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  terrGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  terrGeo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  terrGeo.setIndex(new THREE.BufferAttribute(idx, 1));
  groundData = new Float32Array(nx * ny * 4); groundTex = new THREE.DataTexture(groundData, nx, ny, THREE.RGBAFormat, THREE.FloatType); groundTex.magFilter = groundTex.minFilter = THREE.NearestFilter;
  fillTerrain(0, 0, Wt, Ht);
  // territory overlay texture
  terrCanvas = document.createElement('canvas'); terrCanvas.width = Wt * 4; terrCanvas.height = Ht * 4; terrCtx = terrCanvas.getContext('2d');
  terrTex = new THREE.CanvasTexture(terrCanvas); terrTex.flipY = false; terrTex.colorSpace = THREE.SRGBColorSpace; terrTex.anisotropy = 8;
  terrMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0, map: terrTex });
  fieldData = new Uint8Array(Wt * Ht * 4); fieldTex = new THREE.DataTexture(fieldData, Wt, Ht, THREE.RGBAFormat); fieldTex.magFilter = fieldTex.minFilter = THREE.NearestFilter; fieldTex.needsUpdate = true;
  uField.value = fieldTex; uMapSize.value.set(Wt, Ht);
  terrMat.onBeforeCompile = sh => {
    sh.uniforms.uWash = uWash; sh.uniforms.uBump = uBump; sh.uniforms.uField = uField; sh.uniforms.uMapSize = uMapSize; sh.uniforms.uLine = uLine; sh.uniforms.uBGlowTex = uBGlowTex; sh.uniforms.uBGlow = uBGlow;
    sh.vertexShader = 'varying vec3 vWP; varying vec3 vWN;\n' + sh.vertexShader.replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n vWP = (modelMatrix * vec4(transformed, 1.0)).xyz; vWN = normalize(mat3(modelMatrix) * objectNormal);');
    sh.fragmentShader = 'varying vec3 vWP; varying vec3 vWN; uniform float uWash; uniform float uBump; uniform sampler2D uField; uniform vec2 uMapSize; uniform float uLine; uniform sampler2D uBGlowTex; uniform float uBGlow;\n' + NOISE_GLSL + sh.fragmentShader.replace('#include <map_fragment>', '').replace('#include <color_fragment>', `#include <color_fragment>
${GROUND_GLSL}
      // farmland: each farmed tile is split into a patchwork of plots with furrows, hedge gaps and the odd fallow plot
      vec2 ti = floor(gp); vec4 fd = texture2D(uField, (ti + 0.5) / uMapSize);
      if (fd.a > 0.01) {
        vec2 f = fract(gp); vec2 cut = vec2(0.32 + 0.36*th21(ti), 0.32 + 0.36*th21(ti + 17.3));
        vec2 pid = step(cut, f); vec2 lo = cut*pid, hi = mix(cut, vec2(1.0), pid); vec2 lp = (f - lo)/(hi - lo);
        float ph = th21(ti*2.0 + pid + 3.1), ph2 = th21(ti*2.0 + pid + 9.7);
        float edge = min(min(lp.x, 1.0 - lp.x)*(hi.x - lo.x), min(lp.y, 1.0 - lp.y)*(hi.y - lo.y)) + (tn2(gp*11.0) - 0.5)*0.035;
        float inP = smoothstep(0.012, 0.04, edge);
        float pasture = step(fd.a, 0.75);
        float rows = 0.5 + 0.5*sin(mix(f.y, f.x, step(0.5, ph))*6.2831*(11.0 + 6.0*ph2));
        vec3 crop = fd.rgb*fd.rgb*(0.8 + 0.4*ph2);
        crop *= mix(0.8 + 0.3*rows, 0.9 + 0.2*tn2(gp*30.0), pasture);
        if (pasture < 0.5 && ph2 > 0.84) crop = vec3(0.2, 0.14, 0.08)*(0.85 + 0.3*rows);
        gc = mix(gc, crop*(0.85 + dn*0.3), inP*(1.0 - slopeK*0.6)*landK);
      }
      diffuseColor.rgb = gc;
      vec4 tcol = texture2D(map, vMapUv);
      float ta = tcol.a > 0.9 ? tcol.a * uLine * (0.7 + 0.3*tn2(vWP.xz*13.0)) : tcol.a * uWash;
      diffuseColor.rgb = mix(diffuseColor.rgb, tcol.rgb, ta);`).replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
${BUMP_GLSL}`).replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      { // national borders glow: a bright line in the nation's own colour with a soft halo, faint by day, vivid at night
        vec4 bg = texture2D(uBGlowTex, vMapUv); vec3 gcol = bg.rgb; float l = dot(gcol, vec3(0.3, 0.59, 0.11));
        gcol = max(mix(vec3(l), gcol, 1.8), 0.0);
        totalEmissiveRadiance += gcol * gcol * bg.a * uBGlow;
      }`);
  };
  terrain = new THREE.Mesh(terrGeo, terrMat); terrain.receiveShadow = true; terrain.castShadow = true;
  scene.add(terrain);
}
function fillTerrain(x0, y0, x1, y1) {
  const nx = Wt * SUB + 1, pos = terrGeo.attributes.position.array, col = terrGeo.attributes.color.array;
  const i0 = Math.max(0, (x0 - 2) * SUB), i1 = Math.min(nx - 1, (x1 + 2) * SUB), j0 = Math.max(0, (y0 - 2) * SUB), j1 = Math.min(Ht * SUB, (y1 + 2) * SUB);
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const v = j * nx + i, x = i / SUB, y = j / SUB, h = hAt(x, y);
    pos[v * 3] = x; pos[v * 3 + 1] = h; pos[v * 3 + 2] = y;
  }
  terrGeo.attributes.position.needsUpdate = true;
  if (!terrGeo.attributes.normal) terrGeo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(pos.length), 3));
  const nrm = terrGeo.attributes.normal.array, ny1 = Ht * SUB, dx = 2 / SUB;
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { // normals from the neighbouring heights, only where the ground changed
    const v = j * nx + i, l = pos[(j * nx + Math.max(0, i - 1)) * 3 + 1], r = pos[(j * nx + Math.min(nx - 1, i + 1)) * 3 + 1], u = pos[(Math.max(0, j - 1) * nx + i) * 3 + 1], d = pos[(Math.min(ny1, j + 1) * nx + i) * 3 + 1];
    let ax = -(r - l) / dx, az = -(d - u) / dx; const L = Math.hypot(ax, 1, az); nrm[v * 3] = ax / L; nrm[v * 3 + 1] = 1 / L; nrm[v * 3 + 2] = az / L;
  }
  terrGeo.attributes.normal.needsUpdate = true;
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const v = j * nx + i, x = i / SUB, y = j / SUB, h = pos[v * 3 + 1];
    let [r, g, b] = tileRGB(x - 0.5, y - 0.5);
    const slope = 1 - nrm[v * 3 + 1], n = fbm(x * 1.7 + 50, y * 1.7);
    if (h > 0.05) {
      const rock = smooth(0.18, 0.42, slope + (n - 0.5) * 0.15) * 0.85 + smooth(0.55, 0.85, h / HMAX) * 0.5;
      r += (ROCK[0] - r) * Math.min(1, rock); g += (ROCK[1] - g) * Math.min(1, rock); b += (ROCK[2] - b) * Math.min(1, rock);
      const snow = smooth(0.66, 0.8, h / HMAX + (n - 0.5) * 0.12) * (1 - smooth(0.35, 0.6, slope));
      r += (SNOW[0] - r) * snow; g += (SNOW[1] - g) * snow; b += (SNOW[2] - b) * snow;
      const beach = 1 - smooth(0.1, 0.32, h); r += (SAND[0] - r) * beach * 0.6; g += (SAND[1] - g) * beach * 0.6; b += (SAND[2] - b) * beach * 0.6;
      const up = smooth(0.25, 0.6, h / HMAX) * 0.25; r += (r * 1.1 + 0.02 - r) * up; b *= 1 - up * 0.3; // higher ground a little drier and warmer
      const m = 0.84 + n * 0.32; r *= m; g *= m; b *= m;
    } else { const d = Math.max(0.35, smooth(0, 2.5, -h)); r = SAND[0] + (SEABED[0] - SAND[0]) * d; g = SAND[1] + (SEABED[1] - SAND[1]) * d; b = SAND[2] + (SEABED[2] - SAND[2]) * d; }
    col[v * 3] = r; col[v * 3 + 1] = g; col[v * 3 + 2] = b;
  }
  terrGeo.attributes.color.needsUpdate = true;
  if (groundData) { for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const v = j * nx + i; groundData[v * 4] = col[v * 3]; groundData[v * 4 + 1] = col[v * 3 + 1]; groundData[v * 4 + 2] = col[v * 3 + 2]; groundData[v * 4 + 3] = pos[v * 3 + 1]; } groundTex.needsUpdate = true; }
  if (!terrGeo.boundingSphere) { terrGeo.computeBoundingSphere(); terrGeo.computeBoundingBox(); }
  if (depthTex) updateDepthTex();
}

// ---------- map overlay (every map mode) ----------
// The game's own overlay builder still runs: it makes a colour per tile for the current map mode (R.ovFill) and
// smooth national borders with war fronts (R.ovBorder). They are laid on the 3D ground here, with the selection
// and the trade routes on top.
// Smooth nation borders, drawn per pixel (TS pixels per tile): each pixel belongs to the nation that weighs most
// among the 3x3 tiles around it, so tile staircases become rounded edges. Two layers: the soft wash inside a
// nation, and the border lines (red where two nations are at war). Only the area that changed is redrawn.
let _ownPrev = null, _wtab = null, _pix = null, _washImg = null, _lineImg = null, _washCv = null, _lineCv = null, _warKey = '';
const TS = 6;
function civColorOfTile(i) { const o = M.owner[i]; if (o < 0) return -1; const c = cityMap.get(o); return c ? c.civ : -1; }
function polLayers(force) {
  const W = Wt, H = Ht, S = TS, PW = W * S, PH = H * S;
  const own = new Int32Array(W * H);
  for (let i = 0; i < W * H; i++) own[i] = isLand(i) ? civColorOfTile(i) : -2;
  const pairs = new Set(); for (const w of G.wars || []) for (const a of w.att) for (const d of w.def) pairs.add(a < d ? a + ',' + d : d + ',' + a);
  const wk = [...pairs].sort().join(';');
  // which tiles changed owner (a war starting or ending redraws everything: front lines move)
  let changed = null, recolour = null;
  if (!(force || !_ownPrev || !_pix || _pix.length !== PW * PH)) {
    changed = []; for (let i = 0; i < own.length; i++) if (own[i] !== _ownPrev[i]) changed.push(i);
    if (wk !== _warKey) { // a war began or ended: only the borders of the nations involved change colour
      const civs = new Set(), prev = new Set(_warKey ? _warKey.split(';') : []);
      for (const k of pairs) if (!prev.has(k)) k.split(',').forEach(c => civs.add(+c));
      for (const k of prev) if (!pairs.has(k)) k.split(',').forEach(c => civs.add(+c));
      recolour = []; for (let i = 0; i < own.length; i++) if (civs.has(own[i])) { const x = i % W, y = (i / W) | 0; if (x > 0 && x < W - 1 && y > 0 && y < H - 1 && own[i - 1] === own[i] && own[i + 1] === own[i] && own[i - W] === own[i] && own[i + W] === own[i]) continue; recolour.push(i); }
    }
    if (!changed.length && !(recolour && recolour.length)) { _warKey = wk; return false; }
    if (changed.length > own.length * 0.15) changed = null;
  }
  _ownPrev = own; _warKey = wk;
  if (!_wtab) { _wtab = new Float32Array(S * S * 9); for (let sy = 0; sy < S; sy++) for (let sx = 0; sx < S; sx++) for (let k = 0; k < 9; k++) { const dx = (sx + 0.5) / S - 0.5 - (k % 3 - 1), dy = (sy + 0.5) / S - 0.5 - (((k / 3) | 0) - 1); _wtab[(sy * S + sx) * 9 + k] = Math.exp(-(dx * dx + dy * dy) * 2.2); } }
  if (!_pix || _pix.length !== PW * PH) {
    _pix = new Int32Array(PW * PH);
    _washCv = document.createElement('canvas'); _washCv.width = PW; _washCv.height = PH; _lineCv = document.createElement('canvas'); _lineCv.width = PW; _lineCv.height = PH;
    _washImg = _washCv.getContext('2d').createImageData(PW, PH); _lineImg = _lineCv.getContext('2d').createImageData(PW, PH);
  }
  if (!changed) polRegion(own, 0, 0, W - 1, H - 1, null);
  else { // only the tiles near a change: pixels depend on the owners 1 tile round, lines on those 2 tiles round
    const pm = new Uint8Array(W * H), lm = new Uint8Array(W * H), pl = [], ll = [];
    if (recolour) for (const i of recolour) { const x = i % W, y = (i / W) | 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue; const j = ny * W + nx; if (!lm[j]) { lm[j] = 1; ll.push(j); } } }
    for (const i of changed) { const x = i % W, y = (i / W) | 0; for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue; const j = ny * W + nx; if (Math.abs(dx) <= 1 && Math.abs(dy) <= 1 && !pm[j]) { pm[j] = 1; pl.push(j); } if (!lm[j]) { lm[j] = 1; ll.push(j); } } }
    polRegion(own, 0, 0, W - 1, H - 1, { pl, ll });
  }
  _polDirty = [changed ? changed.length : -1]; if (!changed) G3._fulls = (G3._fulls || 0) + 1;
  const cen = {}; for (let i = 0; i < W * H; i++) { const c = own[i]; if (c < 0) continue; const a = cen[c] || (cen[c] = [0, 0, 0]); a[0] += i % W; a[1] += (i / W) | 0; a[2]++; }
  G3.nations = Object.keys(cen).map(k => ({ civ: +k, x: cen[k][0] / cen[k][2] + 0.5, y: cen[k][1] / cen[k][2] + 0.5, n: cen[k][2] }));
  return true;
}
let _polDirty = null;
function polRegion(own, bx0, by0, bx1, by1, lists) {
  const W = Wt, H = Ht, S = TS, PW = W * S, PH = H * S;
  const pix = _pix, ids = new Int32Array(9), acc = new Float32Array(9);
  const tx0 = Math.max(0, bx0 - 1), ty0 = Math.max(0, by0 - 1), tx1 = Math.min(W - 1, bx1 + 1), ty1 = Math.min(H - 1, by1 + 1);
  const _a = performance.now();
  // same owner all round: the tile is filled whole (most land is deep inside one nation)
  const same = (tx, ty, r) => { const id = own[ty * W + tx]; for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const nx = tx + dx, ny = ty + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue; if (own[ny * W + nx] !== id) return false; } return true; };
  const pixList = lists ? lists.pl : null; let li = 0;
  for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
    if (pixList) { if (li >= pixList.length) { ty = ty1 + 1; break; } const j = pixList[li++]; tx = j % W; ty = (j / W) | 0; }
    if (same(tx, ty, 1)) { const id = own[ty * W + tx]; for (let sy = 0; sy < S; sy++) pix.fill(id, (ty * S + sy) * PW + tx * S, (ty * S + sy) * PW + tx * S + S); continue; }
    for (let sy = 0; sy < S; sy++) for (let sx = 0; sx < S; sx++) {
    let n = 0; const wb = (sy * S + sx) * 9;
    for (let k = 0; k < 9; k++) {
      const nx = tx + (k % 3) - 1, ny = ty + ((k / 3) | 0) - 1; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const id = own[ny * W + nx], w = _wtab[wb + k]; let j = 0; while (j < n && ids[j] !== id) j++;
      if (j === n) { ids[n] = id; acc[n] = w; n++; } else acc[j] += w;
    }
    let best = 0; for (let j = 1; j < n; j++) if (acc[j] > acc[best]) best = j;
    pix[(ty * S + sy) * PW + tx * S + sx] = ids[best];
  } }
  const _b = performance.now();
  const full = bx0 === 0 && by0 === 0 && bx1 === W - 1 && by1 === H - 1;
  let px0 = full ? 0 : Math.max(0, (bx0 - 2) * S), py0 = full ? 0 : Math.max(0, (by0 - 2) * S), px1 = full ? PW - 1 : Math.min(PW - 1, (bx1 + 3) * S), py1 = full ? PH - 1 : Math.min(PH - 1, (by1 + 3) * S);
  const dw = _washImg.data, dl = _lineImg.data;
  const cols = G.civs.map(c0 => { const c = c0 && c0.color ? c0.color : [200, 200, 200]; const lum = c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11, lift = lum < 110 ? (110 - lum) * 0.9 : 0; return [c, [Math.min(255, c[0] + lift), Math.min(255, c[1] + lift), Math.min(255, c[2] + lift)]]; });
  const warM = new Map(); const isWar = (a, b) => { const k = a < b ? a * 4096 + b : b * 4096 + a; let v = warM.get(k); if (v === undefined) { v = typeof atWar === 'function' && atWar(a, b) ? 1 : 0; warM.set(k, v); } return v; };
  // tiles with the same owner two tiles all round have no border or coast line near them
  const deep = new Uint8Array(W * H); // 0 unknown, 1 deep, 2 not
  const isDeep = (tx, ty) => { const j = ty * W + tx; let v = deep[j]; if (!v) { v = own[j] >= 0 && same(tx, ty, 2) ? 1 : 2; deep[j] = v; } return v === 1; };
  const lineList = lists ? lists.ll : null, nT = lineList ? lineList.length : 1;
  let rx0 = PW, ry0 = PH, rx1 = -1, ry1 = -1;
  for (let ti = 0; ti < nT; ti++) {
  let qx0 = px0, qy0 = py0, qx1 = px1, qy1 = py1;
  if (lineList) { const j = lineList[ti], tx = j % W, ty = (j / W) | 0; qx0 = tx * S; qy0 = ty * S; qx1 = qx0 + S - 1; qy1 = qy0 + S - 1; if (qx0 < rx0) rx0 = qx0; if (qy0 < ry0) ry0 = qy0; if (qx1 > rx1) rx1 = qx1; if (qy1 > ry1) ry1 = qy1; }
  for (let y = qy0; y <= qy1; y++) for (let x = qx0; x <= qx1; x++) {
    const p = y * PW + x, id = pix[p], o = p * 4;
    dw[o + 3] = 0; dl[o + 3] = 0; if (id < 0) continue;
    if (isDeep((x / S) | 0, (y / S) | 0)) { const c = (cols[id] || [0, [200, 200, 200]])[1]; dw[o] = c[0]; dw[o + 1] = c[1]; dw[o + 2] = c[2]; dw[o + 3] = 70; continue; }
    let edge = 9, coast = 9, other = -1;
    for (let r = 1; r <= 3 && edge === 9; r++) {
      const a = x - r >= 0 ? pix[p - r] : id, b = x + r < PW ? pix[p + r] : id, c = y - r >= 0 ? pix[p - r * PW] : id, d = y + r < PH ? pix[p + r * PW] : id;
      if (a !== id && a !== -2) { edge = r; other = a; } else if (b !== id && b !== -2) { edge = r; other = b; } else if (c !== id && c !== -2) { edge = r; other = c; } else if (d !== id && d !== -2) { edge = r; other = d; }
      if (edge === 9 && coast === 9 && (a === -2 || b === -2 || c === -2 || d === -2)) coast = r;
    }
    const [c0, c] = cols[id] || [[200, 200, 200], [200, 200, 200]];
    dw[o] = c[0]; dw[o + 1] = c[1]; dw[o + 2] = c[2]; dw[o + 3] = 70;
    const war = other >= 0 && isWar(id, other);
    if (edge <= 1) { if (war) { dl[o] = 235; dl[o + 1] = 40; dl[o + 2] = 30; } else { dl[o] = Math.min(255, c[0] * 1.1 + 35); dl[o + 1] = Math.min(255, c[1] * 1.1 + 35); dl[o + 2] = Math.min(255, c[2] * 1.1 + 35); } dl[o + 3] = 250; }
    else if (edge === 2) { if (war) { dl[o] = 150; dl[o + 1] = 20; dl[o + 2] = 15; } else { dl[o] = c0[0] * 0.45; dl[o + 1] = c0[1] * 0.45; dl[o + 2] = c0[2] * 0.45; } dl[o + 3] = 200; }
    else if (edge === 3) { dl[o] = c[0]; dl[o + 1] = c[1]; dl[o + 2] = c[2]; dl[o + 3] = 120; }
    else if (coast <= 1) { dl[o] = c[0]; dl[o + 1] = c[1]; dl[o + 2] = c[2]; dl[o + 3] = 170; }
  }
  }
  const _c = performance.now();
  if (lineList) { px0 = rx0; py0 = ry0; px1 = rx1; py1 = ry1; }
  if (px1 >= px0) { _washCv.getContext('2d').putImageData(_washImg, 0, 0, px0, py0, px1 - px0 + 1, py1 - py0 + 1);
  _lineCv.getContext('2d').putImageData(_lineImg, 0, 0, px0, py0, px1 - px0 + 1, py1 - py0 + 1); }
  const q = G3.polT || (G3.polT = [0, 0, 0]); q[0] += _b - _a; q[1] += _c - _b; q[2] += performance.now() - _c;
}
let _ovKey = '', _ovUrgent = '', _lastCompose = 0, _selMask = null, _polVer = 0, _fillCv = null, _fillKey = '', _glowCv = null, _glowKey = '';
function selCivId() { if (!R.sel) return -1; if (R.sel.type === 'civ') return R.sel.id; if (R.sel.type === 'city') { const c = cityMap.get(R.sel.id); return c ? c.civ : -1; } return -1; }
const _glows = [{}, {}];
function civGlow(slot, civ, rgb, fill, CW, CH, S) { // a soft outline and light fill over one nation's land
  const G_ = _glows[slot];
  if (!G_.cv || G_.cv.width !== CW) { G_.cv = document.createElement('canvas'); G_.cv.width = CW; G_.cv.height = CH; G_.key = ''; }
  const gk = civ + '|' + Math.floor(_polVer / 4); // follows border changes, a little behind
  if (gk === G_.key) return G_.cv; G_.key = gk;
  if (!G_.mask || G_.mask.width !== Wt) { G_.mask = document.createElement('canvas'); G_.mask.width = Wt; G_.mask.height = Ht; }
  const mc = G_.mask.getContext('2d'), img = mc.createImageData(Wt, Ht);
  for (let i = 0; i < Wt * Ht; i++) { const o = M.owner[i]; if (o < 0 || isWater(i)) continue; const c = cityMap.get(o); if (c && c.civ === civ) { img.data[i * 4] = rgb[0]; img.data[i * 4 + 1] = rgb[1]; img.data[i * 4 + 2] = rgb[2]; img.data[i * 4 + 3] = 255; } }
  mc.putImageData(img, 0, 0);
  const gc = G_.cv.getContext('2d'); gc.globalCompositeOperation = 'source-over'; gc.clearRect(0, 0, CW, CH); gc.imageSmoothingEnabled = true;
  gc.filter = 'blur(' + (S * 0.5).toFixed(1) + 'px)'; gc.globalAlpha = 1; gc.drawImage(G_.mask, 0, 0, CW, CH); gc.drawImage(G_.mask, 0, 0, CW, CH);
  gc.globalCompositeOperation = 'destination-out'; gc.filter = 'blur(' + (S * 0.15).toFixed(1) + 'px)'; gc.globalAlpha = 0.9; gc.drawImage(G_.mask, 0, 0, CW, CH);
  gc.globalCompositeOperation = 'source-over'; gc.globalAlpha = fill; gc.filter = 'blur(' + (S * 0.3).toFixed(1) + 'px)'; gc.drawImage(G_.mask, 0, 0, CW, CH); gc.filter = 'none'; gc.globalAlpha = 1;
  return G_.cv;
}
// the glow of the borders: the border lines, drawn sharp and then blurred wide on top, in a small texture of
// their own (3 pixels a tile) that the ground adds as light
let _bgTex = null;
function borderGlow() {
  if (!_lineCv) return; const GW = Wt * 3, GH = Ht * 3;
  if (!_glowCv || _glowCv.width !== GW || _glowCv.height !== GH) { _glowCv = document.createElement('canvas'); _glowCv.width = GW; _glowCv.height = GH; if (_bgTex) _bgTex.dispose(); _bgTex = null; }
  const g = _glowCv.getContext('2d'); g.clearRect(0, 0, GW, GH); g.imageSmoothingEnabled = true; g.globalCompositeOperation = 'lighter';
  const blur = 'filter' in g;
  // a narrow, faint halo (it was 2.5px at 0.8, which spread a bright fog over dark land at night)
  if (blur) { g.filter = 'blur(1.6px)'; g.globalAlpha = 0.5; g.drawImage(_lineCv, 0, 0, GW, GH); g.filter = 'blur(0.8px)'; g.globalAlpha = 0.6; g.drawImage(_lineCv, 0, 0, GW, GH); g.filter = 'none'; }
  else { const sm = document.createElement('canvas'); sm.width = Wt; sm.height = Ht; const sc = sm.getContext('2d'); sc.drawImage(_lineCv, 0, 0, Wt, Ht); g.globalAlpha = 0.5; g.drawImage(sm, 0, 0, GW, GH); }
  g.globalAlpha = 0.9; g.drawImage(_lineCv, 0, 0, GW, GH); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  if (!_bgTex) { _bgTex = new THREE.CanvasTexture(_glowCv); _bgTex.flipY = false; _bgTex.colorSpace = THREE.SRGBColorSpace; uBGlowTex.value = _bgTex; }
  _bgTex.needsUpdate = true;
}
function drawTerritory(force) {
  if (!terrCanvas) return;
  const sel = selCivId(), mode = R.mode, eco = mode === 'economy', now = performance.now();
  // what the player just did (map view, selection) shows at once; borders moving in the simulation are
  // gathered up and shown about once a second (less often at top speed), so the map never stutters
  const urgent = (mode !== 'political' && mode !== 'terrain' ? R.ovVer : 0) + '|' + sel + '|' + mode + '|' + G.patron;
  const due = now - _lastCompose > (UI.speed >= 3 ? 2000 : 1100);
  if (!force && urgent === _ovUrgent && !due) return;
  const _t0 = performance.now(); const _pl = polLayers(force); G3._polMs = performance.now() - _t0; G3._polBoxes = _pl && _polDirty ? _polDirty[0] : 0; if (_pl) _polVer++;
  const key = _polVer + '|' + urgent + '|' + (G.routes ? Math.floor(now / 10000) : 0);
  G3._polFull = (G3._polFull || 0) + (_polDirty && _polDirty.length === 1 && _polDirty[0][2] === Wt - 1 ? 1 : 0); if (!force && key === _ovKey) { _lastCompose = now; return; } _ovKey = key; _ovUrgent = urgent; _lastCompose = now;
  if (terrCanvas.width !== Wt * TS || terrCanvas.height !== Ht * TS) {
    terrCanvas.width = Wt * TS; terrCanvas.height = Ht * TS;
    terrTex.dispose(); terrTex = new THREE.CanvasTexture(terrCanvas); terrTex.flipY = false; terrTex.colorSpace = THREE.SRGBColorSpace; terrTex.anisotropy = 8; terrMat.map = terrTex; terrMat.needsUpdate = true;
  }
  const ctx = terrCtx, CW = terrCanvas.width, CH = terrCanvas.height, S = CW / Wt;
  ctx.clearRect(0, 0, CW, CH); ctx.globalAlpha = 1; ctx.filter = 'none';
  if (mode !== 'political' && mode !== 'terrain' && R.ovFill) {
    if (!_fillCv || _fillCv.width !== CW) { _fillCv = document.createElement('canvas'); _fillCv.width = CW; _fillCv.height = CH; _fillKey = ''; }
    if (_fillKey !== R.ovVer + mode) { _fillKey = R.ovVer + mode; const fc = _fillCv.getContext('2d'); fc.clearRect(0, 0, CW, CH); fc.imageSmoothingEnabled = true; fc.filter = 'blur(' + (S * 0.35).toFixed(1) + 'px)'; fc.drawImage(R.ovFill, 0, 0, CW, CH); fc.filter = 'none'; }
    ctx.drawImage(_fillCv, 0, 0);
  }
  if (_pl || !_glowCv) borderGlow();
  if (mode === 'political') ctx.drawImage(_washCv, 0, 0);
  ctx.drawImage(_lineCv, 0, 0);
  // trade routes as roads on the ground (bright in the Economy view)
  if (G.routes && (eco || mode === 'political')) {
    const rs = [...G.routes.values()].filter(r => r.v > 3).sort((a, b) => b.v - a.v).slice(0, eco ? 400 : 150); const mx = rs.length ? rs[0].v : 1;
    ctx.lineCap = 'round';
    for (const r of rs) {
      const a = cityMap.get(r.a), b = cityMap.get(r.b); if (!a || !b) continue; const k = Math.sqrt(r.v / mx);
      const ax = (a.x + 0.5) * S, ay = (a.y + 0.5) * S, bx = (b.x + 0.5) * S, by = (b.y + 0.5) * S, qx = (ax + bx) / 2 + (ay - by) * 0.12, qy = (ay + by) / 2 + (bx - ax) * 0.12;
      ctx.beginPath(); ctx.moveTo(ax, ay); ctx.quadraticCurveTo(qx, qy, bx, by);
      if (eco) { ctx.strokeStyle = `rgba(255,214,110,${0.5 + k * 0.45})`; ctx.lineWidth = S * (0.12 + k * 0.25); ctx.setLineDash([S * 0.5, S * 0.35]); }
      else { ctx.strokeStyle = `rgba(150,118,78,${0.35 + k * 0.35})`; ctx.lineWidth = S * (0.07 + k * 0.1); ctx.setLineDash([]); }
      ctx.stroke();
    }
    ctx.setLineDash([]);
  }
  // your nation always has a gold edge; a selected nation is lit up with a bright outline
  const me = G.patron >= 0 && G.civs[G.patron] && G.civs[G.patron].alive ? G.patron : -1;
  if (me >= 0 && me !== sel) { const gl = civGlow(0, me, [255, 200, 60], 0.12, CW, CH, S); ctx.drawImage(gl, 0, 0); ctx.drawImage(gl, 0, 0); }
  if (sel >= 0) ctx.drawImage(civGlow(1, sel, [255, 236, 170], 0.16, CW, CH, S), 0, 0);
  terrTex.needsUpdate = true;
}

// ---------- water ----------
function updateDepthTex() {
  const W = Wt, H = Ht, d = depthTex.image.data;
  // straight seabed trenches from world generation read as stripes on the sea: blur the depth and keep the
  // shallower of blurred and true depth, so the shelves stay crisp and the trenches melt away
  const raw = new Float32Array(W * H), tmp = new Float32Array(W * H), bl = new Float32Array(W * H), r = 3;
  for (let i = 0; i < W * H; i++) raw[i] = clamp(-Hs[i] / 3.2, 0, 1);
  for (let y = 0; y < H; y++) { let acc = 0, n = 0; for (let x = -r; x < W + r; x++) { if (x + r < W && x + r >= 0) { acc += raw[y * W + x + r]; n++; } if (x - r - 1 >= 0 && x - r - 1 < W) { acc -= raw[y * W + x - r - 1]; n--; } if (x >= 0 && x < W) tmp[y * W + x] = acc / n; } }
  for (let x = 0; x < W; x++) { let acc = 0, n = 0; for (let y = -r; y < H + r; y++) { if (y + r < H && y + r >= 0) { acc += tmp[(y + r) * W + x]; n++; } if (y - r - 1 >= 0 && y - r - 1 < H) { acc -= tmp[(y - r - 1) * W + x]; n--; } if (y >= 0 && y < H) bl[y * W + x] = acc / n; } }
  for (let i = 0; i < W * H; i++) d[i] = Math.min(raw[i], bl[i] * 1.05) * 255;
  depthTex.needsUpdate = true;
}
let _deep = null; function _deepTex() { if (!_deep) { _deep = new THREE.DataTexture(new Uint8Array([255]), 1, 1, THREE.RedFormat); _deep.unpackAlignment = 1; _deep.needsUpdate = true; } return _deep; }
function buildWater() {
  depthTex = new THREE.DataTexture(new Uint8Array(Wt * Ht), Wt, Ht, THREE.RedFormat); depthTex.unpackAlignment = 1; depthTex.magFilter = THREE.LinearFilter; depthTex.minFilter = THREE.LinearFilter; updateDepthTex();
  const pad = Math.max(Wt, Ht) * 3;
  const geo = new THREE.PlaneGeometry(Wt + pad * 2, Ht + pad * 2, 1, 1); geo.rotateX(-Math.PI / 2); geo.translate(Wt / 2, 0, Ht / 2);
  waterMat = new THREE.ShaderMaterial({
    transparent: true, fog: true, depthWrite: false,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      uTime: { value: 0 }, uDepth: { value: depthTex }, uSize: { value: new THREE.Vector2(Wt, Ht) }, uSun: { value: new THREE.Vector3(0.5, 0.7, 0.3) },
      uSkyTop: { value: new THREE.Color(0x4f6d8c) }, uSkyHor: { value: new THREE.Color(0xb4c0c8) }, uDim, uGlint, uFarDepth: { value: _deepTex() }, uFarBox: { value: new THREE.Vector4(-1e5, -1e5, 2e5, 2e5) },
    }]),
    vertexShader: `varying vec3 vW;
      #include <fog_pars_vertex>
      void main(){ vec4 wp = modelMatrix*vec4(position,1.0); vW = wp.xyz; vec4 mvPosition = viewMatrix*wp; gl_Position = projectionMatrix*mvPosition;
      #include <fog_vertex>
      }`,
    fragmentShader: `precision highp float;
      uniform float uTime; uniform sampler2D uDepth; uniform sampler2D uFarDepth; uniform vec4 uFarBox; uniform vec2 uSize; uniform vec3 uSun; uniform vec3 uSkyTop; uniform vec3 uSkyHor; uniform vec3 uDim; uniform vec3 uGlint; varying vec3 vW;
      #include <fog_pars_fragment>
      float h21(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
      float n2(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }
      // sum of travelling waves; returns the slope (d height / dx, d height / dz)
      vec2 waveSlope(vec2 p, float camD){
        vec2 s = vec2(0.0);
        const int NW = 6;
        vec2 dirs[NW]; dirs[0]=normalize(vec2(1.0,0.35)); dirs[1]=normalize(vec2(0.6,1.0)); dirs[2]=normalize(vec2(-0.7,0.9)); dirs[3]=normalize(vec2(1.0,-0.6)); dirs[4]=normalize(vec2(-0.3,-1.0)); dirs[5]=normalize(vec2(0.9,0.15));
        float fr[NW]; fr[0]=0.55; fr[1]=0.9; fr[2]=1.6; fr[3]=2.7; fr[4]=4.3; fr[5]=7.1;
        for (int i=0;i<NW;i++){
          float f = fr[i]*2.2; float amp = 0.16/fr[i];
          float fade = 1.0/(1.0 + f*camD*0.02); // far away, fine ripples fade instead of flickering
          float ph = dot(dirs[i], p)*f - uTime*sqrt(f)*1.3 + float(i)*1.7;
          s += dirs[i]*f*amp*cos(ph)*fade;
        }
        return s;
      }
      vec3 skyCol(vec3 r){ float h = clamp(r.y,0.0,1.0); vec3 c = mix(uSkyHor, uSkyTop, pow(h,0.5)); float sd = max(dot(r, normalize(uSun)),0.0); return c + vec3(1.0,0.92,0.75)*pow(sd,8.0)*0.25; }
      void main(){
        // past the map's edge the sea deepens gradually into open ocean, so the world has no hard box
        vec2 uv = vW.xz/uSize; float dout = max(max(-vW.x, vW.x - uSize.x), max(-vW.z, vW.z - uSize.y));
        // dout is negative inside the map: the last few tiles of open water already deepen towards the ocean,
        // so the border has no shallow rim and no seam where the seabed ends
        float inside = 1.0 - smoothstep(0.0, 3.0, dout);
        float d0 = texture2D(uDepth, clamp(uv, 0.0, 1.0)).r;
        d0 = mix(d0, 1.0, smoothstep(-10.0, 1.0, dout) * smoothstep(0.02, 0.12, d0));
        float dFar = texture2D(uFarDepth, (vW.xz - uFarBox.xy) / uFarBox.zw).r; // shallows round the far islands
        float depth = mix(dFar, d0, inside);
        float camD = length(cameraPosition - vW);
        vec2 sl = waveSlope(vW.xz, camD);
        // fine chop close up
        float e = 0.05; vec2 q = vW.xz*5.0 + vec2(uTime*0.6, uTime*0.4);
        float c0 = n2(q), cx = n2(q+vec2(e*5.0,0.0)), cz = n2(q+vec2(0.0,e*5.0));
        sl += vec2(cx-c0, cz-c0)*0.9/(1.0+camD*0.06);
        sl *= mix(0.45, 1.0, smoothstep(0.0, 0.3, depth)); // calmer in the shallows
        vec3 n = normalize(vec3(-sl.x, 1.0, -sl.y));
        vec3 V = normalize(cameraPosition - vW);
        float fres = 0.03 + 0.97*pow(1.0 - max(dot(n,V),0.0), 5.0);
        // the colour of the water itself: turquoise over sand, teal, then deep blue
        vec3 shallow = vec3(0.11,0.38,0.37), mid = vec3(0.025,0.2,0.29), deep = vec3(0.008,0.05,0.12);
        vec3 body = mix(shallow, mid, smoothstep(0.0, 0.25, depth)); body = mix(body, deep, smoothstep(0.2, 0.75, depth));
        body *= 0.9 + 0.2*n2(vW.xz*0.07 + uTime*0.01);
        // light dancing on the sand in the shallows
        float ca = n2(vW.xz*2.6 + vec2(uTime*0.35, -uTime*0.2)) + n2(vW.xz*3.3 - vec2(uTime*0.25, uTime*0.3));
        float caus = pow(1.0 - abs(ca - 1.0), 6.0) * (1.0 - smoothstep(0.0, 0.22, depth)) * 0.28;
        body += vec3(0.75,0.95,0.9)*caus;
        vec3 r = reflect(-V, n);
        vec3 col = mix(body, skyCol(r)*0.8, fres*0.5);
        col *= uDim;
        vec3 L = normalize(uSun); float sd = max(dot(r, L), 0.0);
        col += vec3(1.0,0.95,0.82) * uGlint * (pow(sd, 350.0)*5.0 + pow(sd, 40.0)*0.25);
        // surf: bands of foam rolling in towards the shore, and a white edge on the sand
        float shore = 1.0 - smoothstep(0.0, 0.11, depth);
        float bands = 0.5 + 0.5*sin(depth*95.0 - uTime*2.2 + n2(vW.xz*1.5)*4.0);
        float foam = shore * smoothstep(0.62, 0.95, bands*0.75 + n2(vW.xz*6.0 + uTime*0.8)*0.45) * (1.0 - smoothstep(0.02, 0.09, depth)*0.6);
        foam = max(foam, (1.0 - smoothstep(0.0, 0.03, depth)) * (0.6 + 0.4*n2(vW.xz*9.0 - uTime)));
        // white caps on the open sea, close up
        float cap = smoothstep(0.82, 1.0, n2(vW.xz*1.2 + uTime*0.15)) * smoothstep(0.4, 0.9, depth) * smoothstep(0.35, 0.6, length(sl)) * (1.0 - smoothstep(20.0, 60.0, camD));
        foam = max(foam, cap*0.6);
        col = mix(col, vec3(0.82,0.86,0.86)*uDim, foam*0.85);
        float a = mix(0.8, 0.97, smoothstep(0.0, 0.25, depth));
        gl_FragColor = vec4(col, max(mix(a, 1.0, smoothstep(-6.0, 0.0, dout) * smoothstep(0.12, 0.45, depth)), foam));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  water = new THREE.Mesh(geo, waterMat); water.renderOrder = 2; scene.add(water);
}

// ---------- sky ----------
function buildSky() {
  const geo = new THREE.SphereGeometry(1, 32, 16);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { uTop: { value: new THREE.Color(0x4f6d8c) }, uHor: { value: new THREE.Color(0xb4c0c8) }, uSun: { value: new THREE.Vector3(0.5, 0.7, 0.3) }, uGlint },
    vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); vec4 p = projectionMatrix*modelViewMatrix*vec4(position,1.0); gl_Position = p.xyww; }',
    fragmentShader: `uniform vec3 uTop; uniform vec3 uHor; uniform vec3 uSun; uniform vec3 uGlint; varying vec3 vD;
      void main(){ float h = clamp(vD.y,0.0,1.0); vec3 c = mix(uHor, uTop, pow(h,0.55)); float s = max(dot(normalize(vD), normalize(uSun)),0.0);
        c += vec3(1.0,0.9,0.7)*uGlint*(pow(s,600.0)*2.0 + pow(s,12.0)*0.18); gl_FragColor = vec4(c,1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  sky = new THREE.Mesh(geo, mat); sky.frustumCulled = false; sky.renderOrder = -1; scene.add(sky);
}

// ---------- trees ----------
function lumpy(g, amt, seed) { // push vertices in and out a little so a crown is not a perfect solid
  g = g.index ? g.toNonIndexed() : g; const p = g.attributes.position; const key = v => `${v.x.toFixed(3)},${v.y.toFixed(3)},${v.z.toFixed(3)}`; const off = new Map(), v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const k = key(v); if (!off.has(k)) off.set(k, 1 + (hash2(off.size + seed * 131, 17) - 0.5) * amt); const f = off.get(k); p.setXYZ(i, v.x * f, v.y * (1 + (f - 1) * 0.5), v.z * f); }
  return g;
}
function makeTreeGeo() { // a fir: three stacked, slightly ragged tiers
  const parts = [];
  for (let t = 0; t < 3; t++) { const r = 0.18 - t * 0.045, h = 0.24 - t * 0.04, c = lumpy(new THREE.ConeGeometry(r, h, 7, 1), 0.25, t + 3); c.translate(0, 0.16 + t * 0.12 + h / 2, 0); parts.push([c, [1, 1, 1], 1]); }
  const trunk = new THREE.CylinderGeometry(0.022, 0.032, 0.18, 5); trunk.translate(0, 0.09, 0); parts.push([trunk, [0.32, 0.22, 0.15], 0]);
  return mergeGeos(parts);
}
function makeLeafyGeo() { // a broadleaf: a clump of lumpy leaf masses around a forked trunk
  const parts = [];
  for (const [x, y, z, r] of [[0, 0.29, 0, 0.14], [0.08, 0.24, 0.04, 0.1], [-0.07, 0.25, -0.05, 0.105], [0.02, 0.36, -0.03, 0.095], [-0.03, 0.22, 0.08, 0.09]]) { const c = lumpy(new THREE.IcosahedronGeometry(r, 1), 0.35, Math.round(x * 100 + z * 50)); c.translate(x, y, z); parts.push([c, [1, 1, 1], 1]); }
  const trunk = new THREE.CylinderGeometry(0.02, 0.032, 0.2, 5); trunk.translate(0, 0.1, 0); parts.push([trunk, [0.3, 0.21, 0.14], 0]);
  return mergeGeos(parts);
}
function mergeGeos(list) { // non-indexed merge with a per-part colour attribute (and 'leaf': 1 on foliage)
  const P = [], N = [], C = [], L = [];
  for (const [g0, c, lf] of list) { const g = g0.index ? g0.toNonIndexed() : g0; g.computeVertexNormals(); const p = g.attributes.position.array, n = g.attributes.normal.array; for (let i = 0; i < p.length; i++) { P.push(p[i]); N.push(n[i]); } for (let i = 0; i < p.length / 3; i++) { C.push(c[0], c[1], c[2]); L.push(lf || 0); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('leaf', new THREE.Float32BufferAttribute(L, 1)); return g;
}
const uLeafDetail = { value: 1 };
function foliageMat() { // leaves: clumps of light and shade, darker deep inside the crown, small bumps that catch the sun
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
  m.onBeforeCompile = sh => {
    sh.uniforms.uLeafDetail = uLeafDetail;
    sh.vertexShader = 'attribute float leaf; varying float vLeaf; varying vec3 vTP; varying float vLy;\n' + sh.vertexShader.replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n vLeaf = leaf; vLy = position.y; vTP = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz;');
    sh.fragmentShader = 'varying float vLeaf; varying vec3 vTP; varying float vLy; uniform float uLeafDetail;\nfloat fh(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7)))*43758.5453); }\nfloat fn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(mix(fh(i), fh(i+vec3(1,0,0)), f.x), mix(fh(i+vec3(0,1,0)), fh(i+vec3(1,1,0)), f.x), f.y), mix(mix(fh(i+vec3(0,0,1)), fh(i+vec3(1,0,1)), f.x), mix(fh(i+vec3(0,1,1)), fh(i+vec3(1,1,1)), f.x), f.y), f.z); }\n'
      + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      if (vLeaf > 0.5) { float n = fn(vTP*55.0); diffuseColor.rgb *= (0.62 + n*0.6) * mix(0.55, 1.12, smoothstep(0.14, 0.5, vLy)); }
      else diffuseColor.rgb *= 0.8 + 0.4*fn(vTP*vec3(140.0, 30.0, 140.0));`).replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      if (vLeaf > 0.5 && uLeafDetail > 0.5) { vec3 q = vTP*55.0; float c0 = fn(q); vec3 gr = vec3(fn(q + vec3(0.7,0,0)) - c0, fn(q + vec3(0,0.7,0)) - c0, fn(q + vec3(0,0,0.7)) - c0); normal = normalize(normal - (viewMatrix * vec4(gr*0.8, 0.0)).xyz); }`);
  };
  return m;
}
function buildTrees() {
  for (const t of trees || []) { scene.remove(t); t.geometry.dispose(); }
  const forestKinds = new Set([B.FOREST, B.JUNGLE, B.TAIGA, B.SWAMP]);
  const con = [], leaf = [];
  for (let i = 0; i < M.N; i++) {
    const b = M.biome[i]; if (!forestKinds.has(b) || M.cityAt[i] >= 0 || M.work[i]) continue;
    const x = i % M.W, y = (i / M.W) | 0; const n = b === B.SWAMP ? 1 : b === B.JUNGLE ? 4 : 3;
    for (let k = 0; k < n; k++) {
      const px = x + 0.15 + hash2(i, k * 7 + 1) * 0.7, py = y + 0.15 + hash2(i, k * 7 + 2) * 0.7, s = 0.75 + hash2(i, k * 7 + 3) * 0.6;
      (b === B.TAIGA || (b === B.FOREST && hash2(i, k) < 0.3) ? con : leaf).push([px, py, s, b]);
    }
  }
  const mk = (geo, list, tint) => {
    const m = new THREE.InstancedMesh(geo, foliageMat(), Math.max(1, list.length));
    list.forEach(([px, py, s, b], k) => {
      tmpM.compose(tmpV.set(px, hAt(px, py) - 0.03, py), tmpQ.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, hash2(k, 99) * 6.28), tmpS.set(s, s * (0.9 + hash2(k, 5) * 0.4), s));
      m.setMatrixAt(k, tmpM);
      const c = tint(b, k); m.setColorAt(k, tmpC.setRGB(c[0], c[1], c[2]));
    });
    m.count = list.length; m.castShadow = true; m.receiveShadow = true; scene.add(m); return m;
  };
  trees = [
    mk(makeTreeGeo(), con, (b, k) => { const v = 0.8 + hash2(k, 3) * 0.3; return b === B.TAIGA ? [0.045 * v, 0.14 * v, 0.09 * v] : [0.06 * v, 0.17 * v, 0.08 * v]; }),
    mk(makeLeafyGeo(), leaf, (b, k) => { const v = 0.8 + hash2(k, 4) * 0.35; const o = hash2(k, 9); if (b !== B.JUNGLE && o > 0.86) return [0.26 * v, 0.2 * v, 0.07 * v]; return b === B.JUNGLE ? [0.04 * v, 0.2 * v, 0.06 * v] : b === B.SWAMP ? [0.12 * v, 0.17 * v, 0.08 * v] : [0.09 * v, 0.2 * v, 0.06 * v] .map((x, j) => x * (o < 0.3 ? [1.25, 1.05, 0.8][j] : 1)); }),
  ];
  treeDirty = false;
}

// ---------- cities ----------
// A town is drawn from its nation's age and its defence rank, so both show at a glance:
//  * age: round huts with thatch (Stone, Bronze) -> timber and plaster houses with gable roofs in the
//    nation's colour and a stone keep (Iron .. Medieval; a four-tower castle from the Medieval Era) ->
//    brick houses with a domed palace (Renaissance, Industrial; smokestacks in the Industrial Era) ->
//    flat-roofed blocks round glass towers (Modern, Atomic).
//  * defence rank (Bronze .. Grandmaster): the ring of walls grows taller and thicker, gains towers, a
//    second ring from Platinum, and its battlements, tower roofs and the keep's flag take the rank's colour
//    (the same colours the panel uses). From Diamond up a shimmering ward rises round the town.
//  * walls are built from what the age knows: stakes, stone, brick, concrete.
const MAXH = 26000;
let huts = null, hutRoofs = null, gables = null, caps = null, glass = null, domes = null, stacks = null, flags = null;
let wardGeo = null, wardMats = null, wallTops = null, towerCaps = null, wards = null, fortBase = null;
let nwallM = null, nwallTop = null, nTowers = null;
let selRing = null, selBeam = null, civRings = null, hoverRing = null;
const cityR = new Map(); // city id -> radius of its houses (for walls and rings)
const tierRGB = DEF_TIERS.map(t => { const h = parseInt(t.c.slice(1), 16); return [lin(h >> 16), lin((h >> 8) & 255), lin(h & 255)]; });
const hexLin = s => { const h = parseInt(s.slice(1), 16); return [lin(h >> 16), lin((h >> 8) & 255), lin(h & 255)]; };
const glowMat = (o = {}) => { // standard material that also glows a little in its own (instance) colour
  const m = new THREE.MeshStandardMaterial(Object.assign({ color: 0xffffff, roughness: 0.6 }, o));
  m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * 0.45;'); };
  return m;
};
function gableGeo() { // a roof: ridge along x, 1 x 1 footprint (with eaves), 1 high
  const e = 0.56, d = 0.6, p = [
    -e, 0, -d, e, 0, -d, e, 1, 0, -e, 0, -d, e, 1, 0, -e, 1, 0, // slope one
    -e, 0, d, -e, 1, 0, e, 1, 0, -e, 0, d, e, 1, 0, e, 0, d,   // slope two
    -e, 0, -d, -e, 1, 0, -e, 0, d, e, 0, -d, e, 0, d, e, 1, 0, // gable ends
  ];
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); return g;
}
function bandGeo(r0, r1, h) { // an open cylinder whose alpha fades upward (for wards and the selection beam)
  const g = new THREE.CylinderGeometry(r1, r0, h, 48, 1, true); g.translate(0, h / 2, 0);
  const pos = g.attributes.position, a = new Float32Array(pos.count); for (let i = 0; i < pos.count; i++) a[i] = 1 - pos.getY(i) / h; g.setAttribute('fade', new THREE.BufferAttribute(a, 1)); return g;
}
function fadeMat(color, opacity) {
  return new THREE.ShaderMaterial({
    uniforms: { uCol: { value: new THREE.Color(color) }, uOp: { value: opacity }, uTime: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: `attribute float fade; varying float vF; varying vec3 vC; varying float vY;
      void main(){ vF = fade; vY = position.y;
        #ifdef USE_INSTANCING_COLOR
        vC = instanceColor;
        #else
        vC = vec3(1.0);
        #endif
        vec4 p = vec4(position,1.0);
        #ifdef USE_INSTANCING
        p = instanceMatrix * p;
        #endif
        gl_Position = projectionMatrix * modelViewMatrix * p; }`,
    fragmentShader: `uniform vec3 uCol; uniform float uOp; uniform float uTime; varying float vF; varying vec3 vC; varying float vY;
      void main(){ float shim = 0.75 + 0.25 * sin(vY * 40.0 - uTime * 3.0); gl_FragColor = vec4(uCol * vC * shim, uOp * vF * vF); }`,
  });
}
function ringGeo(r0, r1) { const g = new THREE.RingGeometry(r0, r1, 64, 1); g.rotateX(-Math.PI / 2); return g; }
function buildCityMeshes() {
  const std = (r = 0.8, o = {}) => new THREE.MeshStandardMaterial(Object.assign({ color: 0xffffff, roughness: r }, o));
  const box = new THREE.BoxGeometry(1, 1, 1); box.translate(0, 0.5, 0);
  const pyr = new THREE.ConeGeometry(0.72, 1, 4, 1); pyr.rotateY(Math.PI / 4); pyr.translate(0, 0.5, 0);
  const hutG = new THREE.CylinderGeometry(0.5, 0.55, 1, 9); hutG.translate(0, 0.5, 0);
  const coneG = new THREE.ConeGeometry(0.66, 1, 9); coneG.translate(0, 0.5, 0);
  const domeG = new THREE.SphereGeometry(0.5, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2);
  const cyl = new THREE.CylinderGeometry(0.5, 0.55, 1, 10); cyl.translate(0, 0.5, 0);
  const flag = new THREE.BoxGeometry(0.2, 0.12, 0.012); flag.translate(0.1, 0.36, 0);
  const pole = new THREE.CylinderGeometry(0.01, 0.01, 0.44, 4); pole.translate(0, 0.22, 0);
  const mk = (geo, mat, n, shadow = true) => { const m = new THREE.InstancedMesh(geo, mat, n); m.castShadow = shadow; m.receiveShadow = true; m.count = 0; m.frustumCulled = false; scene.add(m); return m; };
  houses = mk(box, std(0.85), MAXH);
  roofs = mk(pyr, std(0.7), MAXH);
  gables = mk(gableGeo(), std(0.7), MAXH);
  huts = mk(hutG, std(0.95), MAXH);
  hutRoofs = mk(coneG, std(0.95), MAXH);
  caps = mk(box, std(0.6), MAXH);
  glass = mk(box, std(0.12, { metalness: 0.55, envMapIntensity: 1 }), 6000);
  domes = mk(domeG, glowMat({ roughness: 0.35, metalness: 0.4 }), 2000);
  stacks = mk(cyl, std(0.9), 6000);
  keeps = mk(box, std(0.75), 8000);
  flags = mk(mergeGeos([[flag, [1, 1, 1]], [pole, [0.25, 0.2, 0.15]]]), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, emissive: 0x111111 }), 4000);
  wallsM = mk(box, std(0.9), 40000);
  wallTops = mk(box, glowMat({ roughness: 0.5, metalness: 0.3 }), 40000);
  towersM = mk(cyl, std(0.85), 12000);
  towerCaps = mk(coneG, glowMat({ roughness: 0.45, metalness: 0.3 }), 12000);
  const pz = new THREE.CylinderGeometry(1, 1.04, 0.5, 24); pz.translate(0, -0.22, 0);
  plazas = mk(pz, std(0.95), 2000, false);
  wardGeo = bandGeo(1, 1.04, 1); wardMats = [5, 6, 7].map(t => fadeMat(new THREE.Color().setRGB(...tierRGB[t]), 0.7)); wards = [];
  // national walls and forts
  nwallM = mk(box, std(0.9), 30000); nwallTop = mk(box, std(0.7), 30000); nTowers = mk(box, std(0.85), 8000);
  const star = new THREE.Shape(); for (let k = 0; k < 10; k++) { const a = k / 10 * Math.PI * 2, r = k % 2 ? 0.55 : 1; k ? star.lineTo(Math.cos(a) * r, Math.sin(a) * r) : star.moveTo(r, 0); }
  const sg = new THREE.ExtrudeGeometry(star, { depth: 1, bevelEnabled: false }); sg.rotateX(-Math.PI / 2);
  fortBase = mk(sg, std(0.85), 600);
  // selection and hover
  const ringMat = (c, o) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending });
  selRing = new THREE.Mesh(ringGeo(0.9, 1), ringMat(0xffd24a, 1)); selRing.renderOrder = 20;
  selRing.add(new THREE.Mesh(ringGeo(1.12, 1.16), ringMat(0xffd24a, 0.6)));
  selBeam = new THREE.Mesh(bandGeo(1, 0.7, 1), fadeMat(0xffd870, 0.5)); selBeam.renderOrder = 19;
  hoverRing = new THREE.Mesh(ringGeo(0.92, 1), ringMat(0xffffff, 0.85)); hoverRing.renderOrder = 20;
  civRings = new THREE.InstancedMesh(ringGeo(0.84, 1), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthTest: false, depthWrite: false }), 600); civRings.renderOrder = 18; civRings.count = 0; civRings.frustumCulled = false;
  for (const o of [selRing, selBeam, hoverRing]) { o.visible = false; o.frustumCulled = false; scene.add(o); }
  scene.add(civRings);
}
// age styles
const styleOf = era => era <= 1 ? 0 : era <= 4 ? 1 : era <= 6 ? 2 : 3;
const WALL_MAT = [[0.42, 0.28, 0.15], [0.56, 0.53, 0.47], [0.52, 0.27, 0.18], [0.5, 0.51, 0.53]]; // stakes, stone, brick, concrete
let _citySig = '', _cityPop = 0, _cityT = 0;
function citySig() { // changes only when something drawn about a town changes
  let h = G.cities.length * 7919;
  let pop = 0;
  for (const c of G.cities) { const civ = G.civs[c.civ]; pop = (pop * 31 + Math.round(Math.sqrt(c.pop) / 3.6)) | 0; h = (h * 31 + c.id * 3 + c.x * 5 + c.y * 7 + (civ ? civ.era * 13 + (civ.capital === c.id ? 1 : 0) + (civ.color ? civ.color[0] : 0) : 0) + (typeof defTier === 'function' ? defTier(c) : 0) * 19 + (c.b.walls || 0) * 23 + c.civ * 29) | 0; }
  return [String(h), pop];
}
let _townKey = new Map();
function townGround() { // where a town appeared, vanished or changed size, re-level the ground
  const now = new Map(); for (const c of G.cities) now.set(c.y * M.W + c.x, Math.round(townRadius(c) * 4));
  const box = b => { dirtyBox = dirtyBox ? [Math.min(dirtyBox[0], b[0]), Math.min(dirtyBox[1], b[1]), Math.max(dirtyBox[2], b[2]), Math.max(dirtyBox[3], b[3])] : b; };
  for (const [t, v] of now) if (_townKey.get(t) !== v) { const x = t % M.W, y = (t / M.W) | 0; box([x - 4, y - 4, x + 5, y + 5]); }
  for (const t of _townKey.keys()) if (!now.has(t)) { const x = t % M.W, y = (t / M.W) | 0; box([x - 4, y - 4, x + 5, y + 5]); }
  _townKey = now;
}
function updateCities(force) {
  // walls, ages, owners and seasons show at once; towns growing or shrinking are caught up every few seconds
  const [sig, pop] = citySig(), now = performance.now(); townGround();
  if (!force && (now - _cityT < 2000 || (sig === _citySig && (pop === _cityPop || now - _cityT < 4000)))) return false; _citySig = sig; _cityPop = pop; _cityT = now;
  const C = { h: 0, r: 0, g: 0, hu: 0, hr: 0, cp: 0, gl: 0, dm: 0, st: 0, k: 0, f: 0, w: 0, wt: 0, t: 0, tc: 0, p: 0, wd: 0 };
  const want = {}; G3._cityUse = () => Object.keys(want).filter(k => want[k] > (C[k] || 0)).map(k => [k, want[k], C[k]]);
  const set = (m, key, x, y, z, sx, sy, sz, rot, c) => { want[key] = (want[key] || 0) + 1; const n = C[key] || 0; if (n >= m.instanceMatrix.count) return; tmpM.compose(tmpV.set(x, y, z), tmpQ.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, rot), tmpS.set(sx, sy, sz)); m.setMatrixAt(n, tmpM); m.setColorAt(n, tmpC.setRGB(c[0], c[1], c[2])); C[key] = n + 1; };
  const CS = 1.35;
  const useM = townModelsOK && _qLevel <= 1; // the designer's buildings on High and Ultra (Auto while the computer keeps up)
  const putM = (name, x, y, z, sc, sy, rot, shade, tint) => { const T = TM[name]; if (T.body) set(T.body, name, x, y, z, sc, sc * sy, sc, rot, [shade, shade, shade]); if (T.tint) set(T.tint, name + '+', x, y, z, sc, sc * sy, sc, rot, tint); return T.h * sc * sy; };
  const LM_SCALE = { bld_temple: 0.013, bld_castle: 0.014, bld_cathedral: 0.0105, bld_factory: 0.011, bld_skyscraper: 0.006 };
  for (const c of G.cities) {
    const civ = G.civs[c.civ]; if (!civ) continue; const era = civ.era || 0, sty = styleOf(era), cc = civ.color || [200, 200, 200];
    const civC = [lin(cc[0]), lin(cc[1]), lin(cc[2])];
    const roofC = [civC[0] * 0.8 + 0.05, civC[1] * 0.8 + 0.04, civC[2] * 0.8 + 0.03];
    const n = clamp(Math.round(Math.sqrt(c.pop) / 3.6), 3, 70);
    const cx = c.x + 0.5, cy = c.y + 0.5; let rmax = 0.3;
    const big = Math.min(1, c.pop / 15000), capital = civ.capital === c.id;
    const roofT = [0.55 + civC[0] * 0.9, 0.55 + civC[1] * 0.9, 0.55 + civC[2] * 0.9]; // roofs take a little of the nation's colour
    // the landmark at the heart: temple, then castle (capitals) or cathedral, factory, skyscraper
    const lm = useM && sty >= 1 ? (era <= 3 ? 'bld_temple' : era <= 6 ? (capital ? 'bld_castle' : era === 6 ? 'bld_factory' : 'bld_cathedral') : 'bld_skyscraper') : null;
    const lmS = lm ? LM_SCALE[lm] * (capital ? 1.4 : 1) : 0, lmR = lm ? Math.max(TM[lm].w, TM[lm].d) * lmS * 0.5 : 0;
    for (let k = 0; k < n; k++) {
      const a = k * 2.39996 + c.id, r = (0.12 + 0.14 * Math.sqrt(k)) * CS + lmR * 0.6;
      const px = cx + Math.cos(a) * r, py = cy + Math.sin(a) * r;
      const centre = 1 - r / ((0.12 + 0.14 * Math.sqrt(n)) * CS);
      const h1 = hash2(c.id, k), h2 = hash2(k, c.id), h3 = hash2(c.id + 7, k), shade = 0.85 + hash2(k, c.id + 1) * 0.25;
      const gy = hAt(px, py) - 0.02; if (gy < 0.0) continue; // no houses under the sea or a lake
      rmax = Math.max(rmax, r); // the walls ring the houses that stand, so an island town is not walled out to sea
      const rot = Math.round(a / 1.5708) * 1.5708 + (hash2(k, 3) - 0.5) * 0.3;
      if (useM) { // the designer's houses, by age: huts, timber, stone, brick, apartment blocks, towers in the middle
        let name, ms = 0.026 * (0.88 + h1 * 0.25), sy = 0.9 + h3 * 0.25;
        if (era <= 1) name = 'house_hut';
        else if (era <= 3) name = h2 < 0.15 && centre < 0.3 ? 'house_hut' : 'house_timber';
        else if (era === 4) name = h2 < 0.6 ? 'house_stone' : 'house_timber';
        else if (era <= 6) name = h2 < (era === 5 ? 0.5 : 0.85) ? 'house_brick' : 'house_stone';
        else if (centre > (era >= 8 ? 0.35 : 0.5) && h1 > 0.25) { name = 'house_apartment'; ms *= 0.7; sy *= 1 + centre * centre * big * (era >= 8 ? 2.2 : 1.2); }
        else name = 'house_brick';
        if (era >= 8 && centre > 0.75 && big > 0.4 && h3 > 0.5) { name = 'bld_skyscraper'; ms = 0.006; sy = (0.45 + big) * (0.6 + centre); }
        putM(name, px, gy, py, ms, sy, rot, shade, roofT);
        continue;
      }
      if (sty === 0) { // round huts, thatch
        const w = (0.1 + h1 * 0.05) * CS, t = 0.06 + h3 * 0.03;
        set(huts, 'hu', px, gy, py, w, t, w, rot, [0.5 * shade, 0.38 * shade, 0.24 * shade]);
        set(hutRoofs, 'hr', px, gy + t, py, w, 0.08 + w * 0.5, w, rot, [0.72 * shade * 0.9 + civC[0] * 0.1, 0.58 * shade * 0.9 + civC[1] * 0.1, 0.3 * shade * 0.9 + civC[2] * 0.1]);
      } else if (sty === 1) { // timber and plaster, gable roofs in the nation's colour
        const w = (0.12 + h1 * 0.07) * CS, d = (0.09 + h2 * 0.05) * CS, t = CS * 0.07 + h3 * 0.04 + centre * 0.05;
        const wc = h2 < 0.3 ? [0.55, 0.42, 0.28] : [0.86, 0.8, 0.68];
        set(houses, 'h', px, gy, py, w, t, d, rot, [wc[0] * shade, wc[1] * shade, wc[2] * shade]);
        set(gables, 'g', px, gy + t, py, w, 0.05 + d * 0.55, d, rot, roofC.map(v => v * (0.85 + h1 * 0.3)));
      } else if (sty === 2) { // brick, taller in the middle; slate and coloured roofs; smokestacks in the Industrial Era
        const w = (0.12 + h1 * 0.06) * CS, d = (0.1 + h2 * 0.05) * CS, t = CS * 0.09 + h3 * 0.05 + centre * centre * (0.18 + (era - 5) * 0.12) * (0.4 + big);
        const wc = h1 < 0.5 ? [0.55, 0.26, 0.17] : h1 < 0.8 ? [0.78, 0.66, 0.5] : [0.62, 0.6, 0.56];
        set(houses, 'h', px, gy, py, w, t, d, rot, [wc[0] * shade, wc[1] * shade, wc[2] * shade]);
        const rc = h3 < 0.5 ? roofC : [0.22, 0.24, 0.28];
        set(gables, 'g', px, gy + t, py, w, 0.04 + d * 0.5, d, rot, rc);
        if (era >= 6 && k % 9 === 4) set(stacks, 'st', px + w * 0.3, gy, py, 0.035, t + 0.28, 0.035, 0, [0.35, 0.2, 0.15]);
      } else { // modern: glass towers in the middle, flat-roofed blocks around
        const w = (0.13 + h1 * 0.06) * CS, d = (0.12 + h2 * 0.05) * CS;
        const t = CS * 0.08 + h3 * 0.06 + centre * centre * (0.35 + (era - 7) * 0.25) * (0.3 + big * 1.4);
        if (t > 0.3 || (centre > 0.5 && h1 > 0.4)) { set(glass, 'gl', px, gy, py, w * 0.85, t, d * 0.85, rot, [0.38 + civC[0] * 0.12, 0.5 + civC[1] * 0.1, 0.6 + civC[2] * 0.1]); set(caps, 'cp', px, gy + t, py, w * 0.7, 0.02, d * 0.7, rot, [0.75, 0.75, 0.78]); }
        else { set(houses, 'h', px, gy, py, w, t, d, rot, [0.8 * shade, 0.79 * shade, 0.76 * shade]); set(caps, 'cp', px, gy + t, py, w * 1.02, 0.015, d * 1.02, rot, roofC); }
      }
    }
    cityR.set(c.id, rmax);
    { let lo = 1e9; for (let q = 0; q < 8; q++) { const qa = q * 0.785; lo = Math.min(lo, hAt(cx + Math.cos(qa) * rmax, cy + Math.sin(qa) * rmax)); } const hi = hAt(cx, cy);
    set(plazas, 'p', cx, Math.min(hi - 0.03, lo + 0.03), cy, rmax + 0.1, 1, rmax + 0.1, 0, sty >= 3 ? [0.3, 0.3, 0.32] : sty === 2 ? [0.4, 0.36, 0.3] : [0.36, 0.3, 0.22]); }
    // the landmark at the heart, with the nation's flag (on a city with walls the flag takes the rank's colour)
    const tier = typeof defTier === 'function' ? defTier(c) : 0, wl = c.b.walls || 0, tc = tierRGB[tier] || tierRGB[0];
    const gy0 = hAt(cx, cy) - 0.02, s = capital ? 1.4 : 1;
    let top;
    if (lm) top = gy0 + putM(lm, cx, gy0, cy, lmS, lm === 'bld_skyscraper' ? (0.6 + big) * (1 + (era - 7) * 0.4) : 1, 0.3, 1, lm === 'bld_castle' ? civC : roofT) + 0.05;
    else if (sty === 0) { set(huts, 'hu', cx, gy0, cy, 0.2 * s, 0.1 * s, 0.2 * s, 0, [0.48, 0.34, 0.2]); set(hutRoofs, 'hr', cx, gy0 + 0.1 * s, cy, 0.22 * s, 0.22 * s, 0.22 * s, 0, [0.7, 0.55, 0.28]); top = gy0 + 0.3 * s; }
    else if (sty === 1) {
      const kh = (0.3 + era * 0.04) * s, sc = [0.6, 0.58, 0.52];
      set(keeps, 'k', cx, gy0, cy, 0.2 * s, kh, 0.2 * s, 0.3, sc);
      set(towerCaps, 'tc', cx, gy0 + kh, cy, 0.17 * s, 0.14 * s, 0.17 * s, 0, tier ? tc : roofC);
      if (era >= 4) for (let q = 0; q < 4; q++) { const qa = 0.3 + q * 1.5708 + 0.785, qx = cx + Math.cos(qa) * 0.2 * s, qy = cy + Math.sin(qa) * 0.2 * s, th = kh * 0.75; set(towersM, 't', qx, gy0, qy, 0.09 * s, th, 0.09 * s, 0, sc); set(towerCaps, 'tc', qx, gy0 + th, qy, 0.08 * s, 0.1 * s, 0.08 * s, 0, tier ? tc : roofC); }
      top = gy0 + kh + 0.1 * s;
    } else if (sty === 2) {
      const ph = 0.22 * s; set(keeps, 'k', cx, gy0, cy, 0.34 * s, ph, 0.22 * s, 0.3, [0.85, 0.8, 0.7]);
      set(domes, 'dm', cx, gy0 + ph, cy, 0.24 * s, 0.26 * s, 0.24 * s, 0, tier ? tc : [0.85, 0.68, 0.25]);
      top = gy0 + ph + 0.14 * s;
    } else {
      const th = (0.9 + (era - 7) * 0.4) * s * (0.5 + big); set(glass, 'gl', cx, gy0, cy, 0.16 * s, th, 0.16 * s, 0.3, [0.5, 0.62, 0.75]);
      set(stacks, 'st', cx, gy0 + th, cy, 0.015, 0.3, 0.015, 0, [0.7, 0.7, 0.72]); top = gy0 + th + 0.02;
    }
    set(flags, 'f', cx, top, cy, capital ? 1.5 : 1.1, capital ? 1.5 : 1.1, capital ? 1.5 : 1.1, -0.6, civC);
    // walls by defence rank, in the age's material, with the rank's colour on the battlements and tower roofs
    if (wl > 0 || tier > 0) {
      const mat = WALL_MAT[sty], palisade = sty === 0;
      const rings = tier >= 4 ? 2 : 1;
      for (let ring = 0; ring < rings; ring++) {
        const outer = ring === 1, R0 = rmax + 0.17 + ring * 0.2, tierH = outer ? tier - 2 : tier;
        const hgt = 0.06 + tierH * 0.04 + wl * 0.012, th = 0.035 + tierH * 0.013;
        const seg = Math.round((20 + tier * 2) * (R0 / 0.8 + 0.4) * (useM && !palisade ? 0.7 : 1)), towersN = 3 + Math.round(tierH * 1.6), stride = Math.max(1, Math.round(seg / towersN));
        for (let k = 0; k < seg; k++) {
          const a0 = k / seg * 6.2832, a1 = (k + 1) / seg * 6.2832, x0 = cx + Math.cos(a0) * R0, y0 = cy + Math.sin(a0) * R0, x1 = cx + Math.cos(a1) * R0, y1 = cy + Math.sin(a1) * R0;
          const mx = (x0 + x1) / 2, my = (y0 + y1) / 2, len = Math.hypot(x1 - x0, y1 - y0) + 0.015, g = Math.max(-0.06, Math.min(hAt(x0, y0), hAt(x1, y1), hAt(mx, my)) - 0.03), rot = -Math.atan2(y1 - y0, x1 - x0);
          const sh = 0.9 + hash2(c.id + ring, k) * 0.15;
          if (useM && !palisade) { const wn = ['', 'wall_stone', 'wall_brick', 'wall_concrete'][sty], T = TM[wn]; set(T.body, wn, mx, g, my, len * 1.04 / T.w, (hgt + 0.06) / T.h, th * 1.6 / T.d, rot, [sh, sh, sh]); }
          else {
            set(wallsM, 'w', mx, g, my, len, hgt + 0.04, th, rot, mat.map(v => v * sh));
            if (!palisade && tier > 0) set(wallTops, 'wt', mx, g + hgt + 0.04, my, len, 0.018 + tier * 0.003, th * 1.25, rot, tc);
          }
          if (k % (useM && sty === 3 ? stride * 2 : stride) === 0) {
            const tw = (0.05 + tierH * 0.011) * 1.6, tH = hgt * 1.45 + 0.07 + tierH * 0.02, tg = Math.max(-0.06, hAt(x0, y0) - 0.03);
            if (useM && !palisade) { const tn = ['', 'tower_stone', 'tower_brick', 'tower_concrete'][sty]; putM(tn, x0, tg, y0, tH * (sty === 3 ? 1.15 : 1.3) / TM[tn].h, 1, k, 0.95, tier > 0 ? tc : civC); continue; }
            set(towersM, 't', x0, tg, y0, tw, tH, tw, 0, mat.map(v => v * 0.95));
            set(towerCaps, 'tc', x0, tg + tH, y0, tw * 0.95, palisade ? tw * 0.9 : 0.05 + tier * 0.02, tw * 0.95, 0, tier > 0 ? tc : mat);
          }
        }
      }
      // from Diamond up, a shimmering ward of the rank's colour
      if (tier >= 5) { const Rw = rmax + 0.2 + (rings - 1) * 0.2 + 0.06; let w = wards[C.wd]; if (!w) { w = new THREE.Mesh(wardGeo, wardMats[0]); w.renderOrder = 5; w.frustumCulled = false; scene.add(w); wards.push(w); } w.material = wardMats[Math.min(2, tier - 5)]; w.position.set(cx, hAt(cx, cy) - 0.1, cy); w.scale.set(Rw, 0.5 + (tier - 5) * 0.25, Rw); w.visible = true; C.wd++; }
    }
  }
  houses.count = C.h; roofs.count = C.r; gables.count = C.g; huts.count = C.hu; hutRoofs.count = C.hr; caps.count = C.cp; glass.count = C.gl; domes.count = C.dm; stacks.count = C.st;
  keeps.count = C.k; flags.count = C.f; wallsM.count = C.w; wallTops.count = C.wt; towersM.count = C.t; towerCaps.count = C.tc; plazas.count = C.p; for (let k = C.wd; k < wards.length; k++) wards[k].visible = false;
  for (const m of [houses, roofs, gables, huts, hutRoofs, caps, glass, domes, stacks, keeps, flags, wallsM, wallTops, towersM, towerCaps, plazas]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
  for (const name in TM) for (const [m, key] of [[TM[name].body, name], [TM[name].tint, name + '+']]) if (m) { m.count = C[key] || 0; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
  return true;
}
// national walls (sections between neighbouring wall tiles) and forts
let _nwKey = '';
function updateNationalWalls() {
  let hpSum = 0; if (M.wallHp) for (let i = 0; i < M.N; i += 7) hpSum += M.wallHp[i];
  const key = (G.wallVer || 0) + '|' + (G.fortVer || 0) + '|' + hpSum + '|' + (G.forts ? G.forts.length : 0);
  if (key === _nwKey) return; _nwKey = key;
  let nw = 0, nt = 0;
  const put = (m, n, x, y, z, sx, sy, sz, rot, c) => { tmpM.compose(tmpV.set(x, y, z), tmpQ.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, rot), tmpS.set(sx, sy, sz)); m.setMatrixAt(n, tmpM); m.setColorAt(n, tmpC.setRGB(c[0], c[1], c[2])); };
  if (M.wall && typeof WALL_TIERS !== 'undefined') {
    const W = M.W, H = M.H, up = i => M.wall[i] && M.wallHp[i] > 0;
    const cols = WALL_TIERS.map(t => t ? [hexLin(t.c), hexLin(t.top)] : null);
    const seg = (i, j) => {
      if (nw >= 30000) return; const x0 = i % W + 0.5, y0 = ((i / W) | 0) + 0.5, x1 = j % W + 0.5, y1 = ((j / W) | 0) + 0.5, tr = M.wall[i], hurt = M.wallHp[i] < 50 || M.wallHp[j] < 50;
      const mx = (x0 + x1) / 2, my = (y0 + y1) / 2, len = Math.hypot(x1 - x0, y1 - y0) + 0.1, rot = -Math.atan2(y1 - y0, x1 - x0), g = Math.min(hAt(x0, y0), hAt(x1, y1), hAt(mx, my)) - 0.04;
      const hgt = (0.08 + tr * 0.05) * (hurt ? 0.6 : 1), th = 0.05 + tr * 0.018, [b, t] = cols[tr], k = hurt ? 0.7 : 1;
      put(nwallM, nw, mx, g, my, len, hgt, th, rot, b.map(v => v * k)); put(nwallTop, nw, mx, g + hgt, my, len, 0.03, th * 1.2, rot, t.map(v => v * k)); nw++;
    };
    for (let i = 0; i < M.N; i++) {
      if (!up(i)) continue; const x = i % W, y = (i / W) | 0, civ = M.wallCiv[i];
      const ok = j => up(j) && M.wallCiv[j] === civ;
      const rW = x + 1 < W && ok(i + 1), dW = y + 1 < H && ok(i + W), lW = x > 0 && ok(i - 1);
      if (rW) seg(i, i + 1); if (dW) seg(i, i + W);
      if (!rW && !dW && x + 1 < W && y + 1 < H && ok(i + W + 1)) seg(i, i + W + 1);
      if (!lW && !dW && x > 0 && y + 1 < H && ok(i + W - 1)) seg(i, i + W - 1);
      if ((x * 7 + y * 13) % 4 === 0 && nt < 8000) { const tr = M.wall[i], [b, t] = cols[tr], g = hAt(x + 0.5, y + 0.5) - 0.04, s = 0.12 + tr * 0.02, hh = 0.16 + tr * 0.07; put(nTowers, nt++, x + 0.5, g, y + 0.5, s, hh, s, 0.2, b); if (nt < 8000) put(nTowers, nt++, x + 0.5, g + hh, y + 0.5, s * 1.2, 0.05, s * 1.2, 0.2, t); }
    }
  }
  nwallM.count = nwallTop.count = nw; nTowers.count = nt;
  for (const m of [nwallM, nwallTop, nTowers]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
}
let _fortKey = '', _fieldMonth = -1, _fieldT = 0;
function fortKey() { let h = (G.fortVer || 0); for (const f of G.forts || []) h = (h * 31 + f.hp + f.civ * 7) | 0; return h; }
function updateForts() {
  _fortKey = fortKey();
  const put = (m, n, x, y, z, sx, sy, sz, rot, c) => { tmpM.compose(tmpV.set(x, y, z), tmpQ.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, rot), tmpS.set(sx, sy, sz)); m.setMatrixAt(n, tmpM); m.setColorAt(n, tmpC.setRGB(c[0], c[1], c[2])); };
  let nf = 0, nk = keeps.count, nfl = flags.count;
  for (const f of G.forts || []) {
    if (f.hp <= 0 || nf >= 600) continue; const civ = G.civs[f.civ]; if (!civ) continue; const era = f.era || civ.era || 0, sty = styleOf(era), cc = civ.color || [200, 200, 200];
    const x = f.x + 0.5, y = f.y + 0.5, g = hAt(x, y) - 0.05, mat = WALL_MAT[sty], hp = f.hp / 100;
    put(fortBase, nf++, x, g, y, 0.55, (sty === 0 ? 0.14 : 0.18) * (0.5 + hp * 0.5), 0.55, 0.3, mat);
    if (nk < keeps.instanceMatrix.count) put(keeps, nk++, x, g, y, 0.18, sty === 3 ? 0.22 : 0.4, 0.18, 0.3, mat.map(v => v * 1.1));
    if (nfl < flags.instanceMatrix.count) put(flags, nfl++, x, g + (sty === 3 ? 0.22 : 0.4), y, 1.3, 1.3, 1.3, -0.6, [lin(cc[0]), lin(cc[1]), lin(cc[2])]);
  }
  fortBase.count = nf; keeps.count = nk; flags.count = nfl;
  for (const m of [fortBase, keeps, flags]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
}
// selection and hover: a pulsing gold ring and a beam of light on the selected town, a ring in the nation's
// colour round each of its towns when a nation is selected, and a white ring under the town the mouse is over
let hoverCity = -1;
function cityAtGround(x, y) { let best = -1, bd = 1.3; for (const c of G.cities) { const d = Math.hypot(c.x + 0.5 - x, c.y + 0.5 - y) - (cityR.get(c.id) || 0.3) * 0.6; if (d < bd) { bd = d; best = c.id; } } return best; }
function updateSelection() {
  const t = R.time, pulse = 0.5 + 0.5 * Math.sin(t * 4);
  const selCity = R.sel && R.sel.type === 'city' ? cityMap.get(R.sel.id) : null, sc = selCivId();
  const ringAt = (o, c, extra) => { const r = (cityR.get(c.id) || 0.4) + extra, x = c.x + 0.5, y = c.y + 0.5; o.position.set(x, hAt(x, y) + 0.05, y); o.scale.set(r, 1, r); };
  if (selCity) { ringAt(selRing, selCity, 0.55 + pulse * 0.08); selRing.material.opacity = 0.75 + pulse * 0.25; selRing.visible = true; ringAt(selBeam, selCity, 0.35); selBeam.scale.y = 7; selBeam.position.y -= 0.3; selBeam.material.uniforms.uTime.value = t; selBeam.visible = true; }
  else selRing.visible = selBeam.visible = false;
  let n = 0;
  if (sc >= 0) { const civ = G.civs[sc], cc = civ && civ.color || [255, 255, 255], col = [Math.min(1, lin(cc[0]) * 1.3 + 0.08), Math.min(1, lin(cc[1]) * 1.3 + 0.08), Math.min(1, lin(cc[2]) * 1.3 + 0.08)];
    for (const c of G.cities) { if (c.civ !== sc || (selCity && c.id === selCity.id) || n >= 600) continue; const r = (cityR.get(c.id) || 0.4) + 0.3, x = c.x + 0.5, y = c.y + 0.5; tmpM.compose(tmpV.set(x, hAt(x, y) + 0.05, y), tmpQ.identity(), tmpS.set(r, 1, r)); civRings.setMatrixAt(n, tmpM); civRings.setColorAt(n, tmpC.setRGB(col[0], col[1], col[2])); n++; }
    civRings.material.opacity = 0.55 + pulse * 0.3; }
  civRings.count = n; civRings.instanceMatrix.needsUpdate = true; if (civRings.instanceColor) civRings.instanceColor.needsUpdate = true;
  const hc = hoverCity >= 0 && (!selCity || selCity.id !== hoverCity) ? cityMap.get(hoverCity) : null;
  if (hc) { ringAt(hoverRing, hc, 0.4); hoverRing.visible = true; } else hoverRing.visible = false;
  for (const m of wardMats) { m.uniforms.uTime.value = t; m.uniforms.uOp.value = 0.6 + 0.2 * Math.sin(t * 2); }
}

// ---------- fields and work sites ----------
let fields = null, worksM = null, derricks = null, clouds = null, cloudData = null;
const FIELD_OK = () => new Set([B.GRASS, B.PLAINS, B.SAVANNA, B.HILLS]);
function buildFieldMeshes() {
  const pl = new THREE.PlaneGeometry(1, 1); pl.rotateX(-Math.PI / 2);
  fields = new THREE.InstancedMesh(pl, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }), 40000); // drawn over the ground, never fighting it fields.receiveShadow = true;
  const bx = new THREE.BoxGeometry(1, 1, 1); bx.translate(0, 0.5, 0);
  worksM = new THREE.InstancedMesh(bx, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 }), 6000); worksM.castShadow = worksM.receiveShadow = true;
  const dr = new THREE.ConeGeometry(0.5, 1, 4, 1, true); dr.translate(0, 0.5, 0);
  derricks = new THREE.InstancedMesh(dr, new THREE.MeshStandardMaterial({ color: 0x2a2a2e, roughness: 0.5, metalness: 0.4, side: THREE.DoubleSide }), 2000); derricks.castShadow = true;
  for (const m of [fields, worksM, derricks]) { m.count = 0; m.frustumCulled = false; scene.add(m); }
}
function seasonField(k, cold) {
  // each field keeps its own crop colour all year; the seasons only nudge it a little (greener in spring,
  // warmer at harvest, duller and a touch frosted in a cold winter)
  const v = 0.88 + hash2(k, 77) * 0.24, pick = hash2(k, 13), m = G.month || 0;
  const base = pick < 0.4 ? [0.26, 0.34, 0.12] : pick < 0.65 ? [0.46, 0.39, 0.18] : pick < 0.85 ? [0.32, 0.37, 0.15] : [0.36, 0.27, 0.17];
  const tint = m <= 2 ? [0.94, 1.06, 0.92] : m <= 5 ? [1, 1, 1] : m <= 8 ? [1.07, 0.98, 0.88] : cold ? [1.12, 1.12, 1.18] : [0.96, 0.94, 0.92];
  return [base[0] * v * tint[0], base[1] * v * tint[1], base[2] * v * tint[2]];
}
const WORK_COL = { mine: [0.22, 0.2, 0.2], quarry: [0.7, 0.68, 0.62], lumber: [0.42, 0.28, 0.16], pasture: [0.62, 0.55, 0.4], plant: [0.12, 0.3, 0.12] };
function updateFields() {
  const ok = FIELD_OK(); let nf = 0, nw = 0, nd = 0; fieldData.fill(0);
  const up = new THREE.Vector3(0, 1, 0), nrm = new THREE.Vector3();
  for (const c of G.cities) {
    const cold = M.temp ? M.temp[c.t] < 0.35 : false;
    for (const t of c.tiles) {
      if (t === c.t || isWater(t)) continue;
      const x = t % M.W, y = (t / M.W) | 0, wk = M.work ? WORK_K[M.work[t]] : '';
      if (wk) {
        const px = x + 0.5, py = y + 0.5, gy = hAt(px, py) - 0.02, lv = M.workLv[t] || 1;
        if (wk === 'well') { if (nd < 2000) { tmpM.compose(tmpV.set(px, gy, py), tmpQ.identity(), tmpS.set(0.18, 0.45 + lv * 0.08, 0.18)); derricks.setMatrixAt(nd++, tmpM); } continue; }
        const col = WORK_COL[wk] || [0.5, 0.5, 0.5];
        const n = wk === 'pasture' ? 0 : 2 + lv;
        for (let k = 0; k < n && nw < 6000; k++) { const ox = (hash2(t, k) - 0.5) * 0.6, oy = (hash2(k, t) - 0.5) * 0.6, s = 0.08 + hash2(t + k, 3) * 0.06; tmpM.compose(tmpV.set(px + ox, hAt(px + ox, py + oy) - 0.02, py + oy), tmpQ.setFromAxisAngle(up, hash2(t, k + 9) * 3), tmpS.set(s * (wk === 'lumber' ? 2.2 : 1), s * (wk === 'mine' ? 1.6 : 0.8), s)); worksM.setMatrixAt(nw, tmpM); worksM.setColorAt(nw++, tmpC.setRGB(col[0], col[1], col[2])); }
        if (wk === 'pasture') { const o = t * 4; fieldData[o] = Math.sqrt(0.2) * 255; fieldData[o + 1] = Math.sqrt(0.3) * 255; fieldData[o + 2] = Math.sqrt(0.11) * 255; fieldData[o + 3] = 128; }
        continue;
      }
      if (!ok.has(M.biome[t]) || Math.hypot(x - c.x, y - c.y) > 2.4 || M.cityAt[t] >= 0) continue;
      { const col = seasonField(t * 4, cold), o = t * 4; fieldData[o] = Math.sqrt(col[0]) * 255; fieldData[o + 1] = Math.sqrt(col[1]) * 255; fieldData[o + 2] = Math.sqrt(col[2]) * 255; fieldData[o + 3] = 255; }
    }
  }
  fields.count = 0; worksM.count = nw; derricks.count = nd; fieldTex.needsUpdate = true; updateGrassMask();
  for (const m of [fields, worksM, derricks]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
}
function puffTexture() { // a soft, lumpy cotton-ball sprite
  const S = 128, cv = document.createElement('canvas'); cv.width = cv.height = S; const x = cv.getContext('2d');
  for (let k = 0; k < 26; k++) {
    const a = hash2(k, 51) * 6.283, r = Math.pow(hash2(k, 52), 0.7) * S * 0.24, px = S / 2 + Math.cos(a) * r, py = S / 2 + Math.sin(a) * r * 0.8, rr = S * (0.12 + hash2(k, 53) * 0.16);
    const g = x.createRadialGradient(px, py, 0, px, py, rr); g.addColorStop(0, 'rgba(255,255,255,0.55)'); g.addColorStop(0.6, 'rgba(255,255,255,0.25)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.beginPath(); x.arc(px, py, rr, 0, 6.283); x.fill();
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.NoColorSpace; return t;
}
function buildClouds() {
  // cumulus clouds: each a heap of soft billboard puffs, flat-bottomed and grey underneath, bright on top
  const N = Math.max(6, Math.round(Wt * Ht / 1100)), pos = [], size = [], shade = [];
  for (let i = 0; i < N; i++) {
    const cx = hash2(i, 1) * Wt * 1.3 - Wt * 0.15, cz = hash2(i, 2) * Ht, s = 1.4 + hash2(i, 3) * 2.0, h = HMAX + 5 + hash2(i, 4) * 3;
    const P = 14 + Math.round(hash2(i, 5) * 14);
    for (let k = 0; k < P; k++) {
      const u = hash2(i, k + 10) - 0.5, v = hash2(i, k + 30) - 0.5, up = hash2(i, k + 20);
      const ox = u * s * 3.4, oz = v * s * 1.8, core = 1 - Math.min(1, Math.hypot(u * 2, v * 2));
      const oy = up * s * 0.9 * (0.3 + core);
      pos.push(cx + ox, h + oy, cz + oz); size.push(s * (0.9 + core * 0.9 + hash2(i, k + 40) * 0.5)); shade.push(clamp(oy / (s * 1.1), 0, 1));
    }
  }
  const pl = new THREE.PlaneGeometry(1, 1), geo = new THREE.InstancedBufferGeometry();
  geo.index = pl.index; geo.attributes.position = pl.attributes.position; geo.attributes.uv = pl.attributes.uv;
  geo.setAttribute('aPos', new THREE.InstancedBufferAttribute(new Float32Array(pos), 3)); geo.setAttribute('aSize', new THREE.InstancedBufferAttribute(new Float32Array(size), 1)); geo.setAttribute('aShade', new THREE.InstancedBufferAttribute(new Float32Array(shade), 1));
  geo.instanceCount = size.length;
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false,
    uniforms: { uTex: { value: puffTexture() }, uWind: { value: 0 }, uSpan: { value: Wt * 1.3 }, uX0: { value: -Wt * 0.15 }, uOp: { value: 0.6 }, uWar: { value: 0 }, uDim, uMap: { value: new THREE.Vector2(Wt, Ht) }, uSun: { value: new THREE.Vector3(0.6, 0.62, 0.38) } },
    vertexShader: `attribute vec3 aPos; attribute float aSize; attribute float aShade; uniform float uWind; uniform float uSpan; uniform float uX0; uniform float uWar; uniform vec2 uMap; varying vec2 vUv; varying float vSh; varying float vEdge;
      void main(){ vec3 c = aPos; c.x = uX0 + mod(c.x - uX0 + uWind, uSpan);
        vec4 mv = viewMatrix*vec4(c, 1.0); float a = aSize*7.3; float ca = cos(a), sa = sin(a);
        vec2 q = vec2(position.x*ca - position.y*sa, position.x*sa + position.y*ca);
        mv.xy += q*aSize*2.2; vUv = uv;
        float ed = min(min(c.x, uMap.x - c.x), min(c.z, uMap.y - c.z)); vEdge = mix(1.0, smoothstep(0.0, 6.0, ed), uWar); vSh = aShade; gl_Position = projectionMatrix*mv; }`,
    fragmentShader: `uniform sampler2D uTex; uniform float uOp; uniform vec3 uDim; varying vec2 vUv; varying float vSh; varying float vEdge;
      void main(){ float a = texture2D(uTex, vUv).a; if (a < 0.01) discard;
        float lit = clamp(vSh*0.7 + vUv.y*0.5, 0.0, 1.0);
        vec3 c = mix(vec3(0.5, 0.54, 0.6), vec3(1.0, 0.97, 0.92), lit);
        gl_FragColor = vec4(c*uDim*uDim, a*uOp*vEdge);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  clouds = new THREE.Mesh(geo, mat); clouds.frustumCulled = false; clouds.renderOrder = 3; scene.add(clouds);
  cloudData = { wind: 0 };
}
function updateClouds(dt, zoomT) {
  const op = clamp(1 - zoomT * 1.8, 0, 1) * 0.75; clouds.material.uniforms.uOp.value = op; clouds.visible = op > 0.02; clouds.material.uniforms.uWar.value = G3.war ? 1 : 0; // over the war table the clouds stay inside the frame, like a spell
  cloudData.wind += 0.35 * dt * (UI.speed ? 1 + UI.speed * 0.5 : 0.6);
  clouds.material.uniforms.uWind.value = cloudData.wind;
}

// ---------- grass ----------
// Close up, tufts of grass stand on the meadows and sway in the wind. They are placed on a fixed lattice around
// the point the camera looks at, entirely on the graphics card: each tuft reads the ground's height and colour
// from textures, so the CPU does no work per tuft. Far out, or on a slow machine, there is no grass at all.
let grass = null; const GR = { sp: 0.11, half: 9.5 };
const GRASS_D = () => { const d = {}; d[B.GRASS] = 1; d[B.PLAINS] = 0.85; d[B.SAVANNA] = 0.7; d[B.HILLS] = 0.75; d[B.TUNDRA] = 0.35; d[B.SWAMP] = 0.6; d[B.FOREST] = 0.55; d[B.TAIGA] = 0.4; d[B.JUNGLE] = 0.6; return d; };
function updateGrassMask() {
  if (!grassMask || grassMask.length !== Wt * Ht) { grassMask = new Uint8Array(Wt * Ht); grassMaskTex = new THREE.DataTexture(grassMask, Wt, Ht, THREE.RedFormat); grassMaskTex.magFilter = grassMaskTex.minFilter = THREE.LinearFilter; grassMaskTex.unpackAlignment = 1; if (grass) grass.material.uniforms.uMask.value = grassMaskTex; }
  const D = GRASS_D();
  for (let i = 0; i < Wt * Ht; i++) { let v = isLand(i) ? (D[M.biome[i]] || 0) : 0; if (M.cityAt[i] >= 0 || M.river[i] || (fieldData && fieldData[i * 4 + 3] > 200)) v = 0; else if (fieldData && fieldData[i * 4 + 3] > 0) v *= 0.6; grassMask[i] = v * 255; }
  grassMaskTex.needsUpdate = true;
}
function buildGrass() {
  if (grass) { scene.remove(grass); grass.geometry.dispose(); grass = null; }
  if (!grassMaskTex) updateGrassMask();
  // a tuft: three thin tapering blades fanned around the root, 0..1 high
  const P = [];
  for (let b = 0; b < 3; b++) { const a = b * 2.1 + 0.3, ca = Math.cos(a), sa = Math.sin(a), w = 0.26, lean = 0.3; P.push(-w * sa, 0, -w * ca, w * sa, 0, w * ca, ca * lean, 1, -sa * lean); }
  const base = new THREE.BufferGeometry(); base.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  const geo = new THREE.InstancedBufferGeometry(); geo.index = null; geo.attributes.position = base.attributes.position;
  const n = Math.round(GR.half * 2 / GR.sp), off = new Float32Array(n * n * 2);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { off[(j * n + i) * 2] = (i - n / 2) * GR.sp; off[(j * n + i) * 2 + 1] = (j - n / 2) * GR.sp; }
  geo.setAttribute('aOff', new THREE.InstancedBufferAttribute(off, 2)); geo.instanceCount = n * n;
  const nx = Wt * SUB + 1, ny = Ht * SUB + 1;
  const mat = new THREE.ShaderMaterial({
    fog: true, side: THREE.DoubleSide,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uCenter: { value: new THREE.Vector2() }, uFocus: { value: new THREE.Vector2() }, uTime: { value: 0 }, uShow: { value: 0 }, uR: { value: GR.half }, uSub: { value: SUB }, uGSize: { value: new THREE.Vector2(nx, ny) }, uMapSize: { value: new THREE.Vector2(Wt, Ht) }, uSp: { value: GR.sp }, uHmax: { value: HMAX } }]),
    vertexShader: `uniform vec2 uCenter; uniform vec2 uFocus; uniform float uTime; uniform float uShow; uniform float uR; uniform float uSub; uniform vec2 uGSize; uniform vec2 uMapSize; uniform float uSp; uniform float uHmax;
      uniform sampler2D uGround; uniform sampler2D uMask; attribute vec2 aOff; varying vec3 vCol; varying float vTip;
      #include <fog_pars_vertex>
      float hh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7)))*43758.5453); }
      vec4 ground(vec2 wp){ vec2 g = clamp(wp*uSub, vec2(0.0), uGSize - 1.001); ivec2 i = ivec2(floor(g)); vec2 f = fract(g);
        vec4 a = texelFetch(uGround, i, 0), b = texelFetch(uGround, i + ivec2(1, 0), 0), c = texelFetch(uGround, i + ivec2(0, 1), 0), d = texelFetch(uGround, i + ivec2(1, 1), 0);
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y); }
      void main(){
        vec2 cell = uCenter + aOff; float r1 = hh(cell), r2 = hh(cell + 7.7), r3 = hh(cell + 3.3);
        vec2 wp = cell + (vec2(r1, r2) - 0.5)*uSp*0.9;
        float fade = 1.0 - smoothstep(0.55, 1.0, length(wp - uFocus)/uR);
        float dens = texture2D(uMask, wp/uMapSize).r;
        vec4 gd = ground(wp - 0.5/uSub*0.0);
        float ok = step(r3, dens*fade*uShow) * step(0.06, gd.a) * (1.0 - step(uHmax*0.62, gd.a));
        float ht = (0.1 + 0.09*r1)*ok*(0.5 + 0.5*fade);
        float ang = r2*6.2831, ca = cos(ang), sa = sin(ang);
        vec3 p = position; p.xz = vec2(p.x*ca - p.z*sa, p.x*ca*0.0 + p.x*sa + p.z*ca);
        float t = position.y;
        // wind: a steady lean plus gusts that roll across the meadow
        float gust = sin(uTime*1.3 + wp.x*0.35 + wp.y*0.22)*0.5 + 0.5;
        float sway = (0.35 + 0.65*gust)*(0.6 + 0.4*sin(uTime*4.1 + r1*20.0 + wp.x*2.0));
        vec3 pos = vec3(wp.x, gd.a - 0.01, wp.y) + vec3(p.x*ht*0.6, t*ht, p.z*ht*0.6);
        pos.xz += vec2(0.8, 0.45)*t*t*ht*0.9*sway;
        vCol = gd.rgb*(0.75 + 0.35*r3); vTip = t;
        vec4 mvPosition = viewMatrix*vec4(pos, 1.0); gl_Position = projectionMatrix*mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `varying vec3 vCol; varying float vTip; uniform vec3 uDim;
      #include <fog_pars_fragment>
      void main(){ vec3 c = (vCol*mix(0.45, 1.3, vTip) + vec3(0.02, 0.03, 0.0)*vTip)*uDim*(0.55 + 0.45*uDim); gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  mat.uniforms.uGround = { value: groundTex }; mat.uniforms.uMask = { value: grassMaskTex }; mat.uniforms.uDim = { value: new THREE.Color(1, 1, 1) };
  grass = new THREE.Mesh(geo, mat); grass.frustumCulled = false; grass.visible = false; scene.add(grass);
}
function updateGrass() {
  if (!grass) return;
  const show = smooth(12, 22, R.cam.z) * (_qLevel >= 2 ? 0 : 1);
  grass.visible = show > 0.01; if (!grass.visible) return;
  const u = grass.material.uniforms, cx = R.cam.x, cy = R.cam.y;
  u.uCenter.value.set(Math.floor(cx / GR.sp) * GR.sp, Math.floor(cy / GR.sp) * GR.sp); u.uFocus.value.set(cx, cy); u.uTime.value = R.time; u.uShow.value = show;
}

// ---------- ships ----------
// Real little ship models, one per kind, built from parts: a shaped hull (pointed bow, transom stern, sheer),
// masts with billowing sails, oars, castles, funnels, turrets, flight decks. Each kind is two instanced meshes:
// the body in its own colours and the accents (sails, flags, stripes) in the owner's colour.
function colGeo(g, c) { g = g.index ? g.toNonIndexed() : g; if (c) { const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c[0]; a[i * 3 + 1] = c[1]; a[i * 3 + 2] = c[2]; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); } if (g.attributes.uv) g.deleteAttribute('uv'); if (!g.attributes.normal) g.computeVertexNormals(); return g; }
function joinGeos(parts) { // [geometry, colour] list -> one non-indexed geometry with colours
  const gs = parts.map(([g, c]) => colGeo(g, c)); let n = 0; for (const g of gs) n += g.attributes.position.count;
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3), C = new Float32Array(n * 3); let o = 0;
  for (const g of gs) { P.set(g.attributes.position.array, o * 3); N.set(g.attributes.normal.array, o * 3); C.set(g.attributes.color.array, o * 3); o += g.attributes.position.count; }
  const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.BufferAttribute(P, 3)); out.setAttribute('normal', new THREE.BufferAttribute(N, 3)); out.setAttribute('color', new THREE.BufferAttribute(C, 3)); return out;
}
function hullGeo(L, W, D, o = {}) {
  const n = 12, sheer = o.sheer != null ? o.sheer : 0.35, stern = o.stern != null ? o.stern : 0.7, keel = -D * 0.55, chine = o.flat ? keel * 0.6 : D * 0.05;
  const secs = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, x = (t - 0.5) * L;
    let w = t < 0.55 ? stern + (1 - stern) * smooth(0, 0.55, t) : Math.pow(Math.cos((t - 0.55) / 0.45 * Math.PI / 2), o.blunt ? 0.45 : 0.8);
    w *= W / 2; const yd = D * (1 + sheer * Math.pow(2 * t - 1, 2) * (t > 0.5 ? 1.3 : 0.8));
    secs.push([[x, yd, -w], [x, chine, -w * 0.92], [x, keel, 0], [x, chine, w * 0.92], [x, yd, w]]);
  }
  const P = [], q = (a, b, c, d) => P.push(...a, ...b, ...c, ...a, ...c, ...d);
  for (let i = 0; i < n; i++) { const A = secs[i], Bs = secs[i + 1]; for (let k = 0; k < 4; k++) q(A[k], Bs[k], Bs[k + 1], A[k + 1]); }
  const hull = new THREE.BufferGeometry(); hull.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); hull.computeVertexNormals();
  const DP = []; for (let i = 0; i < n; i++) { const A = secs[i], Bs = secs[i + 1], l0 = A[0], r0 = A[4], l1 = Bs[0], r1 = Bs[4]; DP.push(...l0, ...r0, ...r1, ...l0, ...r1, ...l1); }
  const s0 = secs[0]; DP.push(...s0[0], ...s0[2], ...s0[4], ...s0[0], ...s0[1], ...s0[2], ...s0[2], ...s0[3], ...s0[4]);
  const deck = new THREE.BufferGeometry(); deck.setAttribute('position', new THREE.Float32BufferAttribute(DP, 3)); deck.computeVertexNormals();
  // the deck faces up (and the transom out) whichever way its triangles were wound
  const nn = deck.attributes.normal.array; for (let i = 0; i < nn.length; i += 3) if (nn[i + 1] < 0) { nn[i] *= -1; nn[i + 1] *= -1; nn[i + 2] *= -1; }
  return [hull, deck];
}
function sailGeo(w, h, belly, tri) { // a sail in the y-z plane (facing +x) that bulges forward with the wind
  const g = new THREE.PlaneGeometry(w, h, 6, 5); g.rotateY(Math.PI / 2); const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const z = p.getZ(i), y = p.getY(i), u = z / w + 0.5, v = y / h + 0.5; if (tri) p.setZ(i, z * (1 - v) + (-w / 2) * v * 0.0 + (z * 0) ); p.setX(i, belly * Math.sin(Math.PI * u) * Math.sin(Math.PI * (0.15 + v * 0.85))); }
  if (tri) for (let i = 0; i < p.count; i++) { const y = p.getY(i), v = y / h + 0.5, z = p.getZ(i); p.setZ(i, -w / 2 + (z + w / 2) * (1 - v)); }
  g.computeVertexNormals(); return g;
}
const cyl = (r0, r1, h, s = 6) => new THREE.CylinderGeometry(r0, r1, h, s);
const box = (x, y, z) => new THREE.BoxGeometry(x, y, z);
const at = (g, x, y, z, ry = 0, rz = 0, rx = 0) => { if (rx) g.rotateX(rx); if (rz) g.rotateZ(rz); if (ry) g.rotateY(ry); g.translate(x, y, z); return g; };
const WOOD = [0.3, 0.19, 0.11], DECK = [0.52, 0.38, 0.24], DARKW = [0.18, 0.12, 0.07], STEEL = [0.32, 0.34, 0.37], STEEL2 = [0.22, 0.23, 0.25], WHITE = [0.85, 0.84, 0.8], BLACK = [0.06, 0.06, 0.07], RED = [0.45, 0.08, 0.06];
function shipModel(kind) { // returns [bodyParts, accentParts]
  if (kind === 'tanker') kind = 'freighter'; // the code-built stand-in for the designer's tanker
  const B = [], A = [];
  const mast = (x, h, r = 0.012) => B.push([at(cyl(r * 0.7, r, h), x, h / 2, 0), DARKW]);
  const flag = (x, y, s = 1) => A.push([at(box(0.001, 0.035 * s, 0.06 * s), x, y, -0.03 * s), [1, 1, 1]]);
  if (kind === 'galley' || kind === 'trireme') {
    const L = kind === 'trireme' ? 0.68 : 0.58, [h, d] = hullGeo(L, 0.13, 0.06, { sheer: 0.9, stern: 0.5 }); B.push([h, WOOD], [d, DECK]);
    if (kind === 'trireme') { B.push([at(cyl(0.004, 0.018, 0.08, 5), L / 2 + 0.02, -0.01, 0, 0, Math.PI / 2), [0.5, 0.35, 0.15]]); A.push([at(box(L * 0.8, 0.012, 0.135), 0, 0.045, 0), [1, 1, 1]]); }
    for (let k = 0; k < 8; k++) for (const sd of [-1, 1]) B.push([at(box(0.008, 0.006, 0.14), -L * 0.32 + k * L * 0.085, 0.03, sd * 0.11, 0, 0, sd * 0.35), DARKW]);
    mast(0.02, 0.32); B.push([at(box(0.008, 0.008, 0.26), 0.02, 0.3, 0), DARKW]); A.push([at(sailGeo(0.25, 0.2, 0.035), 0.025, 0.2, 0), [1, 1, 1]]); flag(-L / 2 + 0.02, 0.13);
  } else if (kind === 'cog') {
    const [h, d] = hullGeo(0.46, 0.2, 0.1, { sheer: 0.3, stern: 0.85, blunt: true }); B.push([h, WOOD], [d, DECK]);
    B.push([at(box(0.1, 0.06, 0.18), -0.17, 0.13, 0), WOOD], [at(box(0.07, 0.05, 0.14), 0.18, 0.14, 0), WOOD]);
    mast(0, 0.46, 0.016); B.push([at(box(0.01, 0.01, 0.34), 0.0, 0.43, 0), DARKW]); A.push([at(sailGeo(0.32, 0.27, 0.06), 0.008, 0.29, 0), [1, 1, 1]]); flag(0, 0.48, 1.3);
  } else if (kind === 'galleon') {
    const [h, d] = hullGeo(0.7, 0.2, 0.1, { sheer: 0.45, stern: 0.8 }); B.push([h, WOOD], [d, DECK]);
    B.push([at(box(0.16, 0.08, 0.19), -0.26, 0.15, 0), WOOD], [at(box(0.06, 0.014, 0.205), 0, 0.085, 0), [0.62, 0.48, 0.18]]);
    for (const [x, hh, s] of [[-0.14, 0.42, 0.8], [0.04, 0.55, 1], [0.21, 0.44, 0.8]]) {
      mast(x, hh, 0.013);
      A.push([at(sailGeo(0.3 * s, 0.17 * s, 0.045), x + 0.006, hh * 0.45, 0), [1, 1, 1]], [at(sailGeo(0.22 * s, 0.13 * s, 0.035), x + 0.006, hh * 0.78, 0), [1, 1, 1]]);
      B.push([at(box(0.008, 0.008, 0.32 * s), x, hh * 0.62, 0), DARKW]);
    }
    B.push([at(cyl(0.004, 0.007, 0.22), 0.4, 0.13, 0, 0, -1.15), DARKW]); A.push([at(sailGeo(0.14, 0.12, 0.02, true), 0.33, 0.15, 0), [1, 1, 1]]); flag(0.04, 0.58, 1.4);
  } else if (kind === 'ironclad' || kind === 'steamer') {
    const ir = kind === 'ironclad', [h, d] = hullGeo(0.64, 0.17, 0.08, { sheer: 0.15, stern: 0.75 }); B.push([h, ir ? STEEL2 : BLACK], [d, ir ? STEEL : DECK]);
    B.push([at(box(0.22, 0.06, 0.12), -0.04, 0.11, 0), ir ? STEEL : WHITE], [at(cyl(0.022, 0.025, 0.16, 8), 0.0, 0.2, 0), ir ? BLACK : [0.12, 0.12, 0.12]]);
    A.push([at(cyl(0.0265, 0.0265, 0.03, 8), 0.0, 0.24, 0), [1, 1, 1]]);
    if (ir) { B.push([at(cyl(0.045, 0.05, 0.04, 10), 0.18, 0.1, 0), STEEL2], [at(cyl(0.008, 0.008, 0.11, 5), 0.25, 0.11, 0, 0, Math.PI / 2), BLACK]); }
    else { mast(0.2, 0.3, 0.008); mast(-0.2, 0.26, 0.008); B.push([at(box(0.07, 0.004, 0.14), -0.04, 0.142, 0), WOOD]); }
    flag(-0.3, 0.13);
  } else if (kind === 'destroyer' || kind === 'battleship') {
    const bs = kind === 'battleship', L = bs ? 0.86 : 0.72, W = bs ? 0.2 : 0.12, [h, d] = hullGeo(L, W, bs ? 0.085 : 0.07, { sheer: 0.2, stern: 0.6 }); B.push([h, STEEL2], [d, STEEL]);
    const turret = (x, rev) => { B.push([at(cyl(W * 0.24, W * 0.28, 0.035, 10), x, 0.105, 0), STEEL]); for (const z of bs ? [-0.015, 0.015] : [0]) B.push([at(cyl(0.006, 0.006, bs ? 0.14 : 0.08, 5), x + (rev ? -1 : 1) * (bs ? 0.08 : 0.05), 0.11, z, 0, Math.PI / 2), STEEL2]); };
    turret(L * 0.3); turret(L * 0.16); turret(-L * 0.3, true);
    B.push([at(box(bs ? 0.16 : 0.12, 0.07, W * 0.6), -0.0, 0.12, 0), STEEL], [at(box(0.06, bs ? 0.12 : 0.08, W * 0.4), 0.03, 0.2, 0), STEEL], [at(box(0.07, 0.012, W * 0.62), 0.04, bs ? 0.27 : 0.24, 0), [0.15, 0.16, 0.18]]);
    B.push([at(cyl(0.02, 0.024, 0.09, 8), -0.08, 0.2, 0), STEEL2]); if (!bs) B.push([at(cyl(0.018, 0.022, 0.08, 8), -0.14, 0.19, 0), STEEL2]);
    B.push([at(cyl(0.004, 0.006, 0.16), 0.0, 0.33, 0), STEEL2]);
    A.push([at(box(L * 0.35, 0.012, W * 0.98), L * 0.3, 0.05, 0), [1, 1, 1]]); flag(-L / 2 + 0.03, 0.15);
  } else if (kind === 'carrier') {
    const [h] = hullGeo(0.9, 0.2, 0.09, { sheer: 0.05, stern: 0.85 }); B.push([h, STEEL2]);
    B.push([at(box(0.94, 0.02, 0.26), 0.02, 0.11, 0), [0.24, 0.25, 0.27]], [at(box(0.86, 0.002, 0.008), 0.02, 0.121, 0), [0.8, 0.78, 0.6]]);
    B.push([at(box(0.14, 0.09, 0.045), -0.05, 0.165, 0.1), STEEL], [at(cyl(0.004, 0.006, 0.1), -0.05, 0.25, 0.1), STEEL2]);
    for (let k = 0; k < 4; k++) B.push([at(box(0.05, 0.008, 0.045), -0.3 + k * 0.08, 0.125, -0.05, 0.3), [0.4, 0.42, 0.45]]);
    A.push([at(box(0.08, 0.004, 0.08), 0.32, 0.122, 0), [1, 1, 1]]); flag(-0.05, 0.3);
  } else if (kind === 'submarine') {
    B.push([at(new THREE.CapsuleGeometry(0.04, 0.5, 4, 10), 0, -0.005, 0, 0, Math.PI / 2), BLACK]);
    B.push([at(box(0.08, 0.07, 0.025), 0.06, 0.06, 0), [0.1, 0.1, 0.11]], [at(box(0.035, 0.004, 0.09), 0.07, 0.07, 0), [0.1, 0.1, 0.11]], [at(cyl(0.003, 0.003, 0.05), 0.04, 0.12, 0), STEEL]);
    A.push([at(box(0.082, 0.012, 0.027), 0.06, 0.08, 0), [1, 1, 1]]);
  } else { // freighter: long hull, rows of containers, bridge aft
    const [h, d] = hullGeo(0.8, 0.17, 0.08, { sheer: 0.12, stern: 0.85 }); B.push([h, RED], [d, [0.3, 0.3, 0.3]]);
    B.push([at(box(0.1, 0.12, 0.14), -0.3, 0.15, 0), WHITE], [at(cyl(0.02, 0.022, 0.07, 8), -0.36, 0.24, 0), BLACK]);
    const CC = [[0.55, 0.2, 0.1], [0.15, 0.3, 0.45], [0.6, 0.5, 0.15], [0.2, 0.4, 0.22], [0.4, 0.4, 0.42]];
    for (let r = 0; r < 6; r++) for (let l = 0; l < 2; l++) B.push([at(box(0.075, 0.035, 0.13), -0.18 + r * 0.085, 0.105 + l * 0.037, 0), CC[(r * 3 + l * 2) % 5]]);
    A.push([at(box(0.005, 0.03, 0.05), -0.36, 0.3, -0.025), [1, 1, 1]]);
  }
  return [B, A];
}
// Painted-on detail for the ships, worked out in the shader so no image files are needed: planks and
// seams on wooden hulls, riveted plates and rust streaks on steel, a woven weave and seams on sails.
// It switches off in Low graphics (uShipTex), along with the other fine texture.
const uShipTex = { value: 1 };
function shipTex(mat, mode) { // mode 0 = wooden body, 1 = steel body, 2 = sails, flags and team trim
  mat.onBeforeCompile = sh => {
    sh.uniforms.uShipTex = uShipTex;
    sh.vertexShader = 'varying vec3 vSP; varying vec3 vSN;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvSP = position; vSN = normal;');
    sh.fragmentShader = 'varying vec3 vSP; varying vec3 vSN; uniform float uShipTex;\nfloat sh1(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
    if (uShipTex > 0.5) {
      vec3 c = diffuseColor.rgb; float br = dot(c, vec3(0.333));
      ${mode === 0 ? `
      float woody = smoothstep(0.04, 0.12, c.r - c.b);           // only the brown parts get planks
      float side = 1.0 - abs(vSN.y);
      vec2 q = side > 0.5 ? vec2(vSP.x, vSP.y) : vec2(vSP.x, vSP.z);
      float row = floor(q.y / 0.016); float cell = floor(q.x / 0.12 + sh1(vec2(row, 3.0)) * 5.0);
      float seam = smoothstep(0.0, 0.12, fract(q.y / 0.016)) * smoothstep(1.0, 0.88, fract(q.y / 0.016));
      float butt = smoothstep(0.0, 0.03, fract(q.x / 0.12 + sh1(vec2(row, 3.0)) * 5.0));
      float tone = 0.86 + 0.24 * sh1(vec2(row, cell));
      float grain = 0.94 + 0.06 * sin(q.x * 900.0 + sh1(vec2(row, 7.0)) * 30.0);
      c *= mix(1.0, tone * grain * mix(0.62, 1.0, seam * butt), woody);` : mode === 1 ? `
      float steel = 1.0 - smoothstep(0.03, 0.1, abs(c.r - c.b));    // grey parts get plates and rivets
      float side = 1.0 - abs(vSN.y);
      vec2 q = side > 0.5 ? vec2(vSP.x / 0.07, vSP.y / 0.03) : vec2(vSP.x / 0.07, vSP.z / 0.05);
      vec2 f = fract(q); float line = smoothstep(0.0, 0.05, f.x) * smoothstep(0.0, 0.08, f.y);
      float tone = 0.9 + 0.16 * sh1(floor(q));
      float rust = smoothstep(0.55, 1.0, sh1(vec2(floor(q.x * 2.0), 9.0))) * smoothstep(0.06, -0.02, vSP.y) * side;
      c *= mix(1.0, tone * mix(0.78, 1.0, line), steel);
      c = mix(c, c * vec3(1.05, 0.72, 0.5), rust * 0.45 * steel);
      c *= 0.9 + 0.1 * smoothstep(-0.02, 0.05, vSP.y);              // grime near the waterline` : `
      vec2 q = vSP.xy * 520.0 + vSP.zz * 520.0;
      float weave = 0.93 + 0.07 * (sin(q.x) * sin(q.y));
      float panel = smoothstep(0.0, 0.06, fract((vSP.z + vSP.x) / 0.045));   // sewn cloth panels
      c *= weave * mix(0.84, 1.0, panel) * (0.92 + 0.08 * smoothstep(0.0, 0.3, vSP.y));`}
      diffuseColor.rgb = c;
    }`);
  };
  mat.customProgramCacheKey = () => 'ship' + mode;
  return mat;
}
const SHIP_KINDS = ['galley', 'trireme', 'cog', 'galleon', 'ironclad', 'steamer', 'destroyer', 'battleship', 'carrier', 'submarine', 'freighter', 'tanker'];
let ships = null;
function buildShips() {
  ships = {};
  for (const k of SHIP_KINDS) {
    const [b, a] = shipModel(k);
    const wooden = k === 'galley' || k === 'trireme' || k === 'cog' || k === 'galleon';
    const body = new THREE.InstancedMesh(joinGeos(b), shipTex(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: wooden ? 0 : 0.25 }), wooden ? 0 : 1), 800);
    const acc = new THREE.InstancedMesh(joinGeos(a), shipTex(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }), 2), 800);
    for (const m of [body, acc]) { m.count = 0; m.castShadow = true; m.frustumCulled = false; scene.add(m); }
    body.geometry.computeBoundingBox(); const bb = body.geometry.boundingBox;
    ships[k] = { body, acc, n: 0, len: bb.max.x - bb.min.x };
  }
  loadShipModels(); loadTownModels();
}

// ---------- the designer's models ----------
// Models come from the assets/ folder as .glb files: Y up, facing +Z, pivot on the ground (the waterline for
// ships), flat colours by material, any part in the nation's colour on a material named "team". Each is baked
// into two geometries (its own colours, and the team parts in white for the nation's tint) so thousands can be
// drawn at once. If a file can't be loaded (offline, or opened from disk), the code-built model stays.
const ASSET_BASE = 'assets/';
const _gltf = new GLTFLoader();
G3.assets = { ok: [], failed: [] };
function loadAsset(name, cb, tintRe) {
  if (location.protocol === 'file:') { G3.assets.failed.push(name); return; } // browsers refuse to load files from disk: keep the built models
  _gltf.load(ASSET_BASE + name + '.glb', g => { try { cb(bakeModel(g, tintRe)); G3.assets.ok.push(name); } catch (e) { G3.assets.failed.push(name); console.warn('model', name, e); } }, undefined, () => G3.assets.failed.push(name));
}
function bakeModel(g, tintRe) {
  g.scene.updateMatrixWorld(true); const body = [], team = [], spin = [];
  g.scene.traverse(o => {
    if (!o.isMesh) return; const m = Array.isArray(o.material) ? o.material[0] : o.material;
    const geo = o.geometry.clone(); geo.applyMatrix4(o.matrixWorld);
    for (const a of Object.keys(geo.attributes)) if (a !== 'position' && a !== 'normal') geo.deleteAttribute(a);
    if (!geo.attributes.normal) geo.computeVertexNormals();
    let sp = false; for (let p = o; p; p = p.parent) if (/spin/i.test(p.name || '')) sp = true;
    const isTeam = /^team/i.test(m && m.name || ''), isTint = !isTeam && tintRe && tintRe.test(m && m.name || '');
    const col = isTeam ? [1, 1, 1] : m && m.color ? [m.color.r, m.color.g, m.color.b] : [0.6, 0.6, 0.6];
    if (isTint) { (g.tint || (g.tint = [])).push([geo, col]); return; }
    (isTeam ? team : body).push([geo, col]); if (sp) spin.push(geo);
  });
  return { body, team, spin, tint: g.tint || [] };
}
function fitParts(parts, rotY, scale) { for (const [g] of parts) { g.rotateY(rotY); g.scale(scale, scale, scale); } }
// ---------- towns from the designer's models ----------
// Each model becomes two instanced meshes: its body, and the parts that take a colour per town (the roofs take
// a little of the nation's colour, banners on towers and castles the nation's or the defence rank's colour).
const TOWN_MODELS = { house_hut: 9000, house_timber: 9000, house_stone: 9000, house_brick: 9000, house_apartment: 6000, bld_temple: 800, bld_castle: 800, bld_cathedral: 800, bld_factory: 800, bld_skyscraper: 1500,
  wall_stone: 26000, wall_brick: 26000, wall_concrete: 26000, tower_stone: 5000, tower_brick: 5000, tower_concrete: 5000 };
const TM = {}; let townModelsOK = false;
function loadTownModels() {
  for (const name of Object.keys(TOWN_MODELS)) loadAsset(name, M_ => {
    const tintList = [...M_.tint, ...M_.team]; const all = [...M_.body, ...tintList]; if (!all.length) return;
    const bb = new THREE.Box3(); for (const [g] of all) { g.computeBoundingBox(); bb.union(g.boundingBox); }
    const mk = (parts, rough) => { if (!parts.length) return null; const m = new THREE.InstancedMesh(joinGeos(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough }), TOWN_MODELS[name]); m.castShadow = true; m.receiveShadow = true; m.count = 0; m.frustumCulled = false; scene.add(m); return m; };
    TM[name] = { body: mk(M_.body, 0.85), tint: mk(tintList, 0.7), w: bb.max.x - bb.min.x, h: bb.max.y - bb.min.y, d: bb.max.z - bb.min.z };
    if (Object.keys(TM).length === Object.keys(TOWN_MODELS).length) { townModelsOK = true; _citySig = ''; _cityT = 0; }
  }, /^(thatch|roofTile|slate)$/i);
}
G3.townModels = (dims) => dims ? Object.fromEntries(Object.entries(TM).map(([k, t]) => [k, [t.w, t.h, t.d].map(v => +v.toFixed(2))])) : townModelsOK;
function loadShipModels() {
  for (const k of SHIP_KINDS) loadAsset('ship_' + k, M_ => {
    const S = ships && ships[k]; if (!S) return;
    const all = [...M_.body, ...M_.team]; if (!all.length) return;
    const bb = new THREE.Box3(); for (const [g] of all) { g.computeBoundingBox(); bb.union(g.boundingBox); }
    const len = bb.max.z - bb.min.z; fitParts(all, Math.PI / 2, S.len / len); // facing +Z -> facing +X like the built ships
    S.body.geometry.dispose(); S.body.geometry = joinGeos(M_.body);
    S.acc.geometry.dispose(); S.acc.geometry = M_.team.length ? joinGeos(M_.team) : new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 0, 0, 0, 0], 3));
    if (!M_.team.length) { S.acc.geometry.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(9).fill(0), 3)); S.acc.geometry.setAttribute('color', new THREE.Float32BufferAttribute(new Array(9).fill(1), 3)); }
    S.glb = true;
  });
}
const _shipE = new THREE.Euler();
function placeShip(kind, x, z, s, dir, bob, roll, col) {
  const S = ships[kind] || ships.galley; if (S.n >= 800) return;
  _shipE.set(roll, -dir, bob * 2, 'YXZ'); tmpQ.setFromEuler(_shipE);
  tmpM.compose(tmpV.set(x, 0.008 + bob * (kind === 'submarine' ? 0.3 : 1), z), tmpQ, tmpS.set(s, s, s));
  S.body.setMatrixAt(S.n, tmpM); S.acc.setMatrixAt(S.n, tmpM); S.acc.setColorAt(S.n, tmpC.setRGB(col[0], col[1], col[2])); S.n++;
}

// ---------- armies, ships, caravans and travellers ----------
// Armies march as ranks of soldiers under a banner. Caravans are ox-drawn wagons whose cover takes the
// nation's colour and whose load shows the goods (green for food, gold for the rest); settlers are white-covered
// wagons with a few pioneers; migrants walk in small groups. At sea all of them sail. Travellers are drawn a
// little larger when the camera is far out, so the roads look busy at every zoom.
let wagons = null, covers = null, loads = null, folk = null;
function buildUnitMeshes() {
  const std = r => new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: r });
  const body = new THREE.CapsuleGeometry(0.05, 0.1, 2, 6); body.translate(0, 0.1, 0);
  soldiers = new THREE.InstancedMesh(body, std(0.7), 6000); soldiers.castShadow = true;
  const flag = new THREE.BoxGeometry(0.16, 0.1, 0.01); flag.translate(0.08, 0.3, 0);
  const pole = new THREE.CylinderGeometry(0.008, 0.008, 0.36, 4); pole.translate(0, 0.18, 0);
  banners = new THREE.InstancedMesh(mergeGeos([[flag, [1, 1, 1]], [pole, [0.25, 0.2, 0.15]]]), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }), 600); banners.castShadow = true;
  const hull = new THREE.BoxGeometry(0.5, 0.1, 0.16); hull.translate(0, 0.03, 0);
  hulls = new THREE.InstancedMesh(hull, std(0.6), 2000); hulls.castShadow = true;
  const sail = new THREE.BoxGeometry(0.02, 0.32, 0.24); sail.translate(0, 0.24, 0);
  sails = new THREE.InstancedMesh(sail, std(0.9), 2000); sails.castShadow = true;
  // wagon: bed, four wheels, shaft and an ox in front (length along x, facing +x)
  const bed = new THREE.BoxGeometry(0.22, 0.05, 0.12); bed.translate(0, 0.07, 0);
  const wheel = () => { const w = new THREE.CylinderGeometry(0.04, 0.04, 0.02, 8); w.rotateX(Math.PI / 2); return w; };
  const wh = [[-0.07, -0.07], [0.07, -0.07], [-0.07, 0.07], [0.07, 0.07]].map(([x, z]) => { const w = wheel(); w.translate(x, 0.04, z); return [w, [0.18, 0.13, 0.08]]; });
  const shaft = new THREE.BoxGeometry(0.1, 0.012, 0.012); shaft.translate(0.15, 0.07, 0);
  const ox = new THREE.BoxGeometry(0.12, 0.06, 0.06); ox.translate(0.25, 0.08, 0);
  const head = new THREE.BoxGeometry(0.04, 0.04, 0.04); head.translate(0.32, 0.1, 0);
  const legs = new THREE.BoxGeometry(0.1, 0.05, 0.05); legs.translate(0.25, 0.025, 0);
  wagons = new THREE.InstancedMesh(mergeGeos([[bed, [0.45, 0.3, 0.17]], ...wh, [shaft, [0.3, 0.2, 0.1]], [ox, [0.42, 0.3, 0.2]], [head, [0.36, 0.25, 0.16]], [legs, [0.3, 0.22, 0.15]]]), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }), 3000);
  const cov = new THREE.CylinderGeometry(0.075, 0.075, 0.2, 10, 1, false, 0, Math.PI); cov.rotateZ(Math.PI / 2); cov.rotateX(-Math.PI / 2); cov.rotateY(0); cov.translate(-0.01, 0.095, 0);
  covers = new THREE.InstancedMesh(cov, glowMatSoft(), 3000);
  const load = new THREE.BoxGeometry(0.06, 0.05, 0.08); load.translate(-0.13, 0.1, 0);
  loads = new THREE.InstancedMesh(load, glowMatSoft(), 3000);
  folk = new THREE.InstancedMesh(body, std(0.8), 8000);
  for (const m of [soldiers, banners, hulls, sails, wagons, covers, loads, folk]) { m.castShadow = true; m.count = 0; m.frustumCulled = false; scene.add(m); }
  buildShips(); loadArmyModels();
}
// The designer's soldiers, one look per military age (tanks and cannon among the men in later ages). Until a
// model has loaded, and in Low graphics, the plain figures are used.
const ARMY_MODELS = { army_tribal: 0.26, army_bronze: 0.27, army_legion: 0.25, army_knight: 0.32, army_musket: 0.26, army_cannon: 0.26, army_rifle: 0.25, army_tank_early: 0.29, army_tank: 0.31, army_banner: 0.42 };
const ARMY_SIZE_BY = { army_knight: 'z', army_cannon: 'z', army_tank_early: 'z', army_tank: 'z' }; // sized by length, the rest by height
const armySets = {};
function loadArmyModels() {
  for (const name of Object.keys(ARMY_MODELS)) loadAsset(name, M_ => {
    const all = [...M_.body, ...M_.team]; if (!all.length) return;
    const bb = new THREE.Box3(); for (const [g] of all) { g.computeBoundingBox(); bb.union(g.boundingBox); }
    const size = ARMY_SIZE_BY[name] ? bb.max.z - bb.min.z : bb.max.y - bb.min.y; fitParts(all, Math.PI / 2, ARMY_MODELS[name] / size);
    const cap = name === 'army_banner' ? 600 : name.includes('tank') || name === 'army_cannon' ? 1500 : 4000;
    const body = new THREE.InstancedMesh(joinGeos(M_.body), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 }), cap);
    const team = M_.team.length ? new THREE.InstancedMesh(joinGeos(M_.team), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide }), cap) : null;
    for (const m of [body, team]) if (m) { m.count = 0; m.castShadow = true; m.frustumCulled = false; scene.add(m); }
    armySets[name] = { body, team, n: 0, cap };
  });
}
function armyFigure(age, k, figs) { // which model the k-th figure of an army of this age uses
  if (age <= 0) return 'army_tribal'; if (age === 1) return 'army_bronze'; if (age === 2) return 'army_legion'; if (age === 3) return k % 3 === 2 ? 'army_legion' : 'army_knight';
  if (age === 4) return k % 6 === 5 ? 'army_cannon' : 'army_musket'; if (age === 5) return k % 8 === 7 ? 'army_cannon' : 'army_rifle';
  return k % 3 === 0 ? (age === 6 ? 'army_tank_early' : 'army_tank') : 'army_rifle';
}
function glowMatSoft() { const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7, side: THREE.DoubleSide }); m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * 0.4;'); }; return m; }
const UH = new Map(); // unit id -> smoothed heading
function updateUnits() {
  let ns = 0, nb = 0, nh = 0, nw = 0, nfk = 0; const a = R.alpha != null ? R.alpha : 1, zt = G3.zoomT || 0;
  const big = clamp(26 / Math.max(1, R.cam.z), 1, 1.6), showFolk = R.cam.z >= 9; // true size; far out the roads go quiet // travellers grow when the camera is far out
  const set = (m, n, x, y, z, s, rot, c) => { tmpM.compose(tmpV.set(x, y, z), tmpQ.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, rot), tmpS.set(s, s, s)); m.setMatrixAt(n, tmpM); m.setColorAt(n, tmpC.setRGB(c[0], c[1], c[2])); };
  const sp = typeof smoothPos === 'function';
  for (const k in ships) ships[k].n = 0;
  for (const k in armySets) armySets[k].n = 0;
  for (const u of G.units) {
    if (u.dead) continue; const civ = G.civs[u.civ]; if (!civ) continue;
    const tx = (u.ox + (u.x - u.ox) * a) + 0.5, ty = (u.oy + (u.y - u.oy) * a) + 0.5;
    const v = sp ? smoothPos(u.id, tx, ty) : { x: tx, y: ty }, px = v.x, py = v.y;
    let hd = UH.get(u.id); const dx = u.x - u.ox, dy = u.y - u.oy;
    if (dx || dy) { const want = Math.atan2(dy, dx); if (hd === undefined) hd = want; else { let d = want - hd; d = Math.atan2(Math.sin(d), Math.cos(d)); hd += d * 0.15; } UH.set(u.id, hd); }
    const dir = hd !== undefined ? hd : 0, rot = -dir;
    const cc = civ.color || [200, 200, 200]; const col = [lin(cc[0]), lin(cc[1]), lin(cc[2])];
    const t = Math.floor(px) + Math.floor(py) * M.W, sea = u.sea || (t >= 0 && t < M.N && isWater(t));
    const bob = Math.sin(R.time * 2 + u.id) * 0.02;
    if (u.type === 'army') {
      if (sea) { const kind = typeof shipClass === 'function' ? shipClass(civ, true, u.id) : 'galley'; const sail = kind === 'galley' || kind === 'trireme' || kind === 'cog' || kind === 'galleon'; placeShip(kind, px, py, 1.15, dir, bob, Math.sin(R.time * 1.3 + u.id) * 0.06, sail ? [0.9, 0.87, 0.8].map((v, i) => v * 0.55 + col[i] * 0.45) : col); continue; }
      const figs = clamp(Math.round(Math.log10(Math.max(30, u.soldiers)) * 4 - 4), 2, 24), gy = hAt(px, py);
      const cols = Math.ceil(Math.sqrt(figs)), cosr = Math.cos(dir), sinr = Math.sin(dir);
      const age = typeof milAge === 'function' ? milAge(civ) : 0, useM = _qLevel < 4;
      for (let k = 0; k < figs && ns < 6000; k++) {
        const fx = (k % cols - (cols - 1) / 2) * 0.13, fy = (Math.floor(k / cols) - (cols - 1) / 2) * 0.13;
        const wx = px + fy * cosr - fx * sinr, wy = py + fy * sinr + fx * cosr;
        const step = Math.abs(Math.sin(R.time * 9 + k)) * 0.015 * (u.state === 'move' ? 1 : 0);
        const A = useM && armySets[armyFigure(age, k, figs)];
        if (A && A.n < A.cap) { set(A.body, A.n, wx, hAt(wx, wy) + step, wy, 1, rot, [1, 1, 1]); if (A.team) set(A.team, A.n, wx, hAt(wx, wy) + step, wy, 1, rot, col); A.n++; }
        else set(soldiers, ns++, wx, hAt(wx, wy) + step, wy, 1, rot, k % 5 === 0 ? [0.25, 0.22, 0.2] : col);
      }
      const BA = useM && armySets.army_banner, bx = px - Math.cos(dir) * 0.25, bz = py - Math.sin(dir) * 0.25;
      if (BA && BA.n < BA.cap) { set(BA.body, BA.n, bx, gy, bz, 1, rot, [1, 1, 1]); if (BA.team) set(BA.team, BA.n, bx, gy, bz, 1, rot, col); BA.n++; }
      else if (nb < 600) set(banners, nb++, bx, gy, bz, 1.2, rot, col);
      continue;
    }
    // civilians
    if (!showFolk) continue;
    if (sea) { let kind = typeof shipClass === 'function' ? shipClass(civ, false, u.id) : 'cog'; if (kind === 'freighter' && u.id % 3 === 0) kind = 'tanker'; placeShip(kind, px, py, 0.7 * big, dir, bob, Math.sin(R.time * 1.5 + u.id) * 0.07, u.type === 'caravan' ? col.map(v => v * 0.55 + 0.4) : [0.93, 0.9, 0.84]); continue; }
    const gy = hAt(px, py), cosr = Math.cos(dir), sinr = Math.sin(dir), roll = Math.abs(Math.sin(R.time * 7 + u.id)) * 0.006;
    if (u.type === 'caravan' || u.type === 'settler') {
      if (nw >= 3000) continue; const s = 1.15 * big;
      set(wagons, nw, px, gy + roll, py, s, rot, [1, 1, 1]);
      set(covers, nw, px, gy + roll, py, s, rot, u.type === 'settler' ? [1, 0.98, 0.92] : col.map(v => Math.min(1, v * 0.8 + 0.35)));
      set(loads, nw, px, gy + roll, py, s, rot, u.type === 'settler' ? [0.55, 0.4, 0.25] : u.good === 'food' ? [0.4, 0.75, 0.2] : u.good === 'oil' ? [0.08, 0.08, 0.08] : [0.95, 0.72, 0.2]);
      nw++;
      if (u.type === 'settler') for (let k = 0; k < 3 && nfk < 8000; k++) { const bx = -0.25 - k * 0.09, by = (k - 1) * 0.07; const wx = px + (bx * cosr - by * sinr) * s, wy = py + (bx * sinr + by * cosr) * s; set(folk, nfk++, wx, hAt(wx, wy) + Math.abs(Math.sin(R.time * 9 + k + u.id)) * 0.01, wy, 0.75 * big, rot, k === 0 ? col : [0.75, 0.66, 0.5]); }
    } else if (u.type === 'migrant') {
      const n = clamp(Math.round(Math.sqrt(u.pop || 50) / 6), 3, 8), hard = u.reason === 'famine' || u.reason === 'war';
      for (let k = 0; k < n && nfk < 8000; k++) { const bx = -(k >> 1) * 0.09, by = (k & 1 ? 1 : -1) * 0.05; const wx = px + (bx * cosr - by * sinr) * big, wy = py + (bx * sinr + by * cosr) * big; set(folk, nfk++, wx, hAt(wx, wy) + Math.abs(Math.sin(R.time * 8 + k * 1.7 + u.id)) * 0.01, wy, 0.7 * big, rot, hard ? [0.62, 0.42, 0.34] : [0.66, 0.62, 0.55]); }
    }
  }
  if (G3._armyShow) { const [sx, sz] = G3._armyShow; const set2 = (m, n, x, z, c) => { tmpM.compose(tmpV.set(x, hAt(x, z), z), tmpQ.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, -0.5), tmpS.set(1, 1, 1)); m.setMatrixAt(n, tmpM); m.setColorAt(n, tmpC.setRGB(c[0], c[1], c[2])); };
    for (let age = 0; age < 8; age++) for (let k = 0; k < 9; k++) { const A = armySets[armyFigure(age, k, 9)]; if (!A) continue; const x = sx + (age % 4) * 0.75 + (k % 3) * 0.16, z = sz + Math.floor(age / 4) * 0.8 + Math.floor(k / 3) * 0.16; set2(A.body, A.n, x, z, [1, 1, 1]); if (A.team) set2(A.team, A.n, x, z, [0.2, 0.35, 0.85]); A.n++; } }
  for (const k in armySets) { const A = armySets[k]; for (const m of [A.body, A.team]) if (m) { m.count = A.n; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; } }
  soldiers.count = ns; banners.count = nb; hulls.count = sails.count = nh; wagons.count = covers.count = loads.count = nw; folk.count = nfk;
  for (const m of [soldiers, banners, hulls, sails, wagons, covers, loads, folk]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
  if (G3._showcase) { const [sx, sz] = G3._showcase; SHIP_KINDS.forEach((k, i) => placeShip(k, sx + (i % 4) * 1.1, sz + Math.floor(i / 4) * 0.7, 1.15, 0.5, Math.sin(R.time * 2 + i) * 0.02, 0.03, [0.75, 0.2, 0.15])); }
  for (const k in ships) { const S = ships[k]; S.body.count = S.acc.count = S.n; if (S.n) { S.body.instanceMatrix.needsUpdate = S.acc.instanceMatrix.needsUpdate = true; S.acc.instanceColor.needsUpdate = true; } }
  if (UH.size > 4000) UH.clear();
}


// ---------- the war room ----------
// An optional view: the world becomes a model on a great oak war table, framed in carved wood, in a dark stone hall
// lit by candles and braziers. The sea stops at the table's edge; zoom out to see the room.
let warRoom = null; G3.war = false;
function canvasTex(w, h, draw, rep) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; if (rep) t.repeat.set(rep[0], rep[1]); t.anisotropy = 8; return t; }
function woodTex(rep) {
  return canvasTex(512, 512, (x, w, h) => {
    x.fillStyle = '#5a3a20'; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) { const y = hash2(i, 3) * h, a = 0.05 + hash2(i, 4) * 0.12; x.strokeStyle = hash2(i, 5) > 0.5 ? `rgba(30,16,6,${a})` : `rgba(140,96,56,${a})`; x.lineWidth = 1 + hash2(i, 6) * 3; x.beginPath(); x.moveTo(0, y); for (let px = 0; px <= w; px += 16) x.lineTo(px, y + Math.sin(px * 0.02 + i) * 3 + Math.sin(px * 0.005 + i * 2) * 6); x.stroke(); }
    for (let k = 0; k < 6; k++) { const cx = hash2(k, 8) * w, cy = hash2(k, 9) * h; for (let r = 18; r > 2; r -= 3) { x.strokeStyle = `rgba(35,18,6,${0.12})`; x.beginPath(); x.ellipse(cx, cy, r * 2.2, r * 0.7, 0, 0, 6.283); x.stroke(); } }
  }, rep);
}
function stoneTex(rep) {
  return canvasTex(512, 512, (x, w, h) => {
    x.fillStyle = '#2a2622'; x.fillRect(0, 0, w, h);
    const bh = 48; for (let r = 0; r < h / bh; r++) { const off = (r % 2) * 48; for (let c = -1; c < w / 96 + 1; c++) { const v = 38 + hash2(r, c) * 26 | 0; x.fillStyle = `rgb(${v + 6},${v + 2},${v - 4})`; x.fillRect(c * 96 + off + 3, r * bh + 3, 90, bh - 6); for (let k = 0; k < 30; k++) { x.fillStyle = `rgba(0,0,0,${hash2(r * 99 + c, k) * 0.12})`; x.fillRect(c * 96 + off + 3 + hash2(k, r + c) * 88, r * bh + 3 + hash2(c, k + r) * (bh - 8), 3, 2); } } }
  }, rep);
}
function buildWarRoom() {
  const g = new THREE.Group(); const W = Wt, H = Ht, F = Math.max(4, Math.round(Math.max(W, H) * 0.03)), top = 0.7, rim = 1.4;
  const wood = new THREE.MeshStandardMaterial({ map: woodTex([4, 1]), roughness: 0.55, metalness: 0.05 });
  const dark = new THREE.MeshStandardMaterial({ map: woodTex([3, 1]), color: 0x6a5040, roughness: 0.6 });
  const add = (geo, mat, x, y, z, ry = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.y = ry; m.receiveShadow = true; m.castShadow = true; g.add(m); return m; };
  // the frame round the model world, with a raised rim and a broad table top beyond it
  const T = F * 3.5, depth = 6;
  add(new THREE.BoxGeometry(W + 2 * F, depth, F), dark, W / 2, top - depth / 2, -F / 2); add(new THREE.BoxGeometry(W + 2 * F, depth, F), dark, W / 2, top - depth / 2, H + F / 2);
  add(new THREE.BoxGeometry(F, depth, H), dark, -F / 2, top - depth / 2, H / 2); add(new THREE.BoxGeometry(F, depth, H), dark, W + F / 2, top - depth / 2, H / 2);
  const rimM = new THREE.MeshStandardMaterial({ color: 0x8a6a3a, roughness: 0.35, metalness: 0.55 }); // a brass inlay along the inner edge
  add(new THREE.BoxGeometry(W + 0.6, 0.25, 0.3), rimM, W / 2, top + 0.1, -0.15); add(new THREE.BoxGeometry(W + 0.6, 0.25, 0.3), rimM, W / 2, top + 0.1, H + 0.15);
  add(new THREE.BoxGeometry(0.3, 0.25, H), rimM, -0.15, top + 0.1, H / 2); add(new THREE.BoxGeometry(0.3, 0.25, H), rimM, W + 0.15, top + 0.1, H / 2);
  // the broad table top beyond the frame (four boards round a hole the world sits in) and its apron below
  const OW = W + 2 * F, OH = H + 2 * F, SW = OW + 2 * T, SH = OH + 2 * T;
  add(new THREE.BoxGeometry(SW, 2, T), wood, W / 2, top - 1.02, -F - T / 2); add(new THREE.BoxGeometry(SW, 2, T), wood, W / 2, top - 1.02, H + F + T / 2);
  add(new THREE.BoxGeometry(T, 2, OH), wood, -F - T / 2, top - 1.02, H / 2); add(new THREE.BoxGeometry(T, 2, OH), wood, W + F + T / 2, top - 1.02, H / 2);
  add(new THREE.BoxGeometry(SW, 10, SH), dark, W / 2, top - depth - 5.2, H / 2);
  // the floor, walls and darkness of the hall
  const R = Math.max(W, H) * 1.6, floorY = -40;
  const stoneM = new THREE.MeshStandardMaterial({ map: stoneTex([R / 18, 3]), roughness: 0.95 });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(R * 3, R * 3), new THREE.MeshStandardMaterial({ map: stoneTex([R / 10, R / 10]), roughness: 0.9, color: 0xe6dccc })); floor.rotation.x = -Math.PI / 2; floor.position.set(W / 2, floorY, H / 2); g.add(floor);
  for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2, wall = new THREE.Mesh(new THREE.PlaneGeometry(R * 2.2, 140), stoneM); wall.position.set(W / 2 + Math.sin(a) * R, floorY + 70, H / 2 + Math.cos(a) * R); wall.rotation.y = a + Math.PI; g.add(wall); }
  // soft daylight filling the hall (part of the room, so it only lights things while the war room is shown)
  // tall windows let daylight into the hall, so it reads as a grand room, not a cellar
  const winM = new THREE.MeshBasicMaterial({ color: 0xdfe8f2, fog: false });
  for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2, nx = Math.sin(a), nz = Math.cos(a); for (const t of [-0.55, 0, 0.55]) { const w = new THREE.Mesh(new THREE.PlaneGeometry(10, 46), winM); w.position.set(W / 2 + nx * (R - 0.8) + nz * t * R, floorY + 92, H / 2 + nz * (R - 0.8) - nx * t * R); w.rotation.y = a + Math.PI; g.add(w); } }
  // banners on the walls, in the nations' colours
  const civs = (G.civs || []).filter(c => c && c.alive !== false).slice(0, 8);
  civs.forEach((c, i) => { const k = i % 4, a = k * Math.PI / 2, along = ((i >> 2) ? 0.25 : -0.25) * R; const col = c.color ? new THREE.Color(`rgb(${c.color[0]},${c.color[1]},${c.color[2]})`) : new THREE.Color(0x884422); const b = new THREE.Mesh(new THREE.PlaneGeometry(14, 40), new THREE.MeshStandardMaterial({ color: col, roughness: 0.95, side: THREE.DoubleSide })); const nx = Math.sin(a), nz = Math.cos(a); b.position.set(W / 2 + nx * (R - 0.5) + nz * along, floorY + 62, H / 2 + nz * (R - 0.5) - nx * along); b.rotation.y = a + Math.PI; g.add(b); });
  // candles on the table and braziers by the walls: warm light that flickers
  const flames = [], lights = [];
  const flameM = new THREE.MeshBasicMaterial({ color: 0xffb35a });
  const candle = (x, z) => { const s = Math.max(1.2, F * 0.35); add(new THREE.CylinderGeometry(s * 0.35, s * 0.4, s * 2.4, 10), new THREE.MeshStandardMaterial({ color: 0xe8dcc0, roughness: 0.7 }), x, top + s * 1.2, z); const f = new THREE.Mesh(new THREE.SphereGeometry(s * 0.22, 8, 6), flameM); f.scale.set(1, 1.8, 1); f.position.set(x, top + s * 2.75, z); g.add(f); flames.push(f); const L = new THREE.PointLight(0xffa04a, 260, R * 0.9, 1.6); L.position.set(x, top + s * 3.4, z); g.add(L); lights.push(L); };
  candle(-F - T * 0.3, -F - T * 0.3); candle(W + F + T * 0.3, -F - T * 0.3); candle(-F - T * 0.3, H + F + T * 0.3); candle(W + F + T * 0.3, H + F + T * 0.3);
  // a few markers and a dagger left on the table
  const mk = new THREE.MeshStandardMaterial({ color: 0x7a1e18, roughness: 0.4 }); for (let k = 0; k < 5; k++) add(new THREE.ConeGeometry(F * 0.18, F * 0.5, 8), mk, W + F + T * (0.15 + hash2(k, 1) * 0.5), top + F * 0.25, H * (0.2 + hash2(k, 2) * 0.6));
  const blade = add(new THREE.BoxGeometry(F * 2.2, F * 0.04, F * 0.3), new THREE.MeshStandardMaterial({ color: 0xb8bcc4, metalness: 0.9, roughness: 0.25 }), -F - T * 0.45, top + F * 0.05, H * 0.62, 0.4); blade.castShadow = true;
  add(new THREE.BoxGeometry(F * 0.8, F * 0.14, F * 0.16), new THREE.MeshStandardMaterial({ color: 0x3a2412, roughness: 0.6 }), -F - T * 0.45 - Math.cos(0.4) * F * 1.4, top + F * 0.08, H * 0.62 + Math.sin(0.4) * F * 1.4, 0.4);
  g.userData = { flames, lights, top };
  return g;
}
// The designer's war room: a hall, the table (its opening is fitted round the map) and props. Loaded the first
// time the war room is opened. Parts are merged by material so the whole room is a few dozen draws. The room
// lights itself (a soft glow in its own materials) so it can be bright while the map keeps its normal light.
const roomGLB = { want: false, hall: null, table: null, props: null };
function loadRoom() {
  if (roomGLB.want || location.protocol === 'file:') return; roomGLB.want = true;
  for (const k of ['hall', 'table', 'props']) _gltf.load(ASSET_BASE + 'room_' + k + '.glb', g => { roomGLB[k] = g.scene; if (roomGLB.hall && roomGLB.table && roomGLB.props && G3.war) { if (warRoom) scene.remove(warRoom); warRoom = null; setWarRoom(true); } }, undefined, () => { G3.assets.failed.push('room_' + k); });
}
function mergeByMaterial(root, xf) { // -> [{ mat, geo }] one merged geometry per material (team materials kept apart)
  root.updateMatrixWorld(true); const by = new Map();
  root.traverse(o => { if (!o.isMesh) return; const m = Array.isArray(o.material) ? o.material[0] : o.material; const key = m.uuid;
    const geo = o.geometry.clone(); geo.applyMatrix4(o.matrixWorld); geo.applyMatrix4(xf);
    for (const a of Object.keys(geo.attributes)) if (a !== 'position' && a !== 'normal' && !(a === 'uv' && m.map)) geo.deleteAttribute(a);
    const g2 = geo.index ? geo.toNonIndexed() : geo; if (!g2.attributes.normal) g2.computeVertexNormals();
    g2.computeBoundingBox(); if (!by.has(key)) by.set(key, { m, geos: [], boxes: [] }); const e = by.get(key); e.geos.push(g2); e.boxes.push(g2.boundingBox.clone()); });
  return [...by.values()].map(({ m, geos, boxes }) => ({ m, geo: mergeGeometries(geos), boxes }));
}
// ---- war room surfaces ----
// The designer's room is low-poly with flat colours. The detail is painted on in the shader instead of with
// more triangles or image files: wood grain, veined marble, woven carpet, brushed and tarnished brass, stone
// blocks, plaster, leather. The light falls off away from the table, so the hall fades into warm shadow.
const ROOM_KIND = { wood: 1, woodDark: 1, woodLight: 1, floorA: 2, floorB: 2, floorBorder: 2, rug: 3, rugInner: 3, rugBorder: 3, velvet: 3, hallBanner: 3, team: 3,
  brass: 4, steel: 4, iron: 4, stone: 5, stoneTrim: 5, plaster: 6, leather: 7, leatherB: 7, parchment: 8, feather: 8, wax: 8 };
const uRoomC = { value: new THREE.Vector3() }, uRoomK = { value: 1 }, uRoomDark = { value: 1 };
let _roomEnv = null;
function roomEnv() { if (!_roomEnv) { const pm = new THREE.PMREMGenerator(renderer); _roomEnv = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose(); } return _roomEnv; }
function roomSurface(mat, kind) {
  mat.onBeforeCompile = sh => {
    sh.uniforms.uRoomC = uRoomC; sh.uniforms.uRoomK = uRoomK; sh.uniforms.uRoomDark = uRoomDark;
    sh.vertexShader = 'varying vec3 vRP; varying vec3 vRN;\n' + sh.vertexShader.replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n vRP = (modelMatrix * vec4(transformed, 1.0)).xyz; vRN = normalize(mat3(modelMatrix) * objectNormal);');
    sh.fragmentShader = `varying vec3 vRP; varying vec3 vRN; uniform vec3 uRoomC; uniform float uRoomK; uniform float uRoomDark;
      float rh(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
      float rn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(rh(i),rh(i+vec2(1,0)),f.x), mix(rh(i+vec2(0,1)),rh(i+vec2(1,1)),f.x), f.y); }
      float rfbm(vec2 p){ return rn(p)*0.5 + rn(p*2.03+7.1)*0.27 + rn(p*4.1+3.3)*0.15 + rn(p*8.3+1.7)*0.08; }
      // room coordinates (1 = the room's scale) and the plane this face lies in
      vec2 rplane(vec3 p, vec3 n, out float vert){ vec3 a = abs(n); vert = 1.0 - step(a.x, a.y) * step(a.z, a.y); return a.y >= a.x && a.y >= a.z ? p.xz : (a.x > a.z ? vec2(p.z, p.y) : vec2(p.x, p.y)); }
      const int KIND = ${kind};
      ` + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
      vec3 rp = (vRP - uRoomC) / uRoomK; float vert; vec2 q = rplane(rp, vRN, vert);
      float rough = roughness, bump = 0.0; vec2 bq = q;
      if (KIND == 1) { // wood: long grain, growth rings, fine streaks, darker knots
        vec2 g = vert > 0.5 ? vec2(q.y, q.x) : q; g = vec2(g.x * 3.0, g.y * 90.0);
        float w = rfbm(vec2(g.x * 0.6, g.y * 0.05)) * 3.0;
        float ring = 0.5 + 0.5 * sin(g.y * 0.9 + w * 6.0);
        float streak = rn(vec2(g.x * 4.0, g.y * 1.3));
        float t = ring * 0.55 + streak * 0.45;
        diffuseColor.rgb *= mix(0.62, 1.32, t) * (0.85 + 0.3 * rn(q * 9.0));
        rough = mix(0.38, 0.7, streak); bump = ring * 0.6 + streak * 0.4; bq = g * 0.02;
      } else if (KIND == 2) { // polished marble: soft clouds and dark veins
        vec2 m = q * 9.0; float f = rfbm(m * 0.7);
        float v = 1.0 - abs(sin((m.x * 0.8 + m.y * 0.55) + f * 7.0));
        float vein = pow(v, 14.0) * 0.55 + pow(1.0 - abs(sin(m.y * 1.7 - m.x * 0.4 + f * 9.0)), 30.0) * 0.3;
        diffuseColor.rgb *= (0.9 + f * 0.22) * (1.0 - vein * 0.55);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.06, 1.0, 0.9), f);
        rough = 0.16 + f * 0.12;
      } else if (KIND == 3) { // cloth: weave, nap and a faint repeating pattern
        vec2 c = q * 900.0; float weave = 0.5 + 0.25 * (sin(c.x) * sin(c.y + sin(c.x * 0.5)));
        float nap = rfbm(q * 120.0);
        vec2 r = q * 26.0; vec2 dg = abs(fract(vec2(r.x + r.y, r.x - r.y)) - 0.5); // a diamond lattice woven into the pile
        float pat = 1.0 - smoothstep(0.03, 0.07, min(dg.x, dg.y));
        diffuseColor.rgb *= (0.78 + weave * 0.25 + nap * 0.18) * (1.0 - pat * 0.25 * (1.0 - vert));
        rough = 0.95; bump = weave * 0.5 + nap * 0.5; bq = q * 60.0;
      } else if (KIND == 4) { // metal: brushed lines and tarnish
        vec2 b = q * vec2(30.0, 700.0); float brush = rn(b);
        float tar = smoothstep(0.5, 0.85, rfbm(q * 40.0)) * 0.6;
        // engraved scrollwork: thin curling lines cut into the metal
        vec2 e = q * 38.0; float scroll = abs(sin(e.x + 1.6 * sin(e.y * 1.3)) * sin(e.y + 1.6 * sin(e.x * 1.1)));
        float cut = (1.0 - smoothstep(0.0, 0.09, scroll)) * (1.0 - vert);
        diffuseColor.rgb *= (0.92 + brush * 0.14) * mix(0.72, 0.5, tar) * (1.0 - cut * 0.3);
        rough = mix(0.3, 0.55, tar) + brush * 0.1;
      } else if (KIND == 5) { // dressed stone: blocks, mortar, chips
        vec2 s = q * vec2(6.0, 11.0); float row = floor(s.y); s.x += mod(row, 2.0) * 0.5;
        vec2 cell = floor(s), fr = fract(s);
        float mortar = smoothstep(0.0, 0.05, min(min(fr.x, 1.0 - fr.x) * 0.6, min(fr.y, 1.0 - fr.y)));
        float tone = rh(cell) * 0.22 + rfbm(q * 50.0) * 0.18;
        diffuseColor.rgb *= mix(0.55, 1.0, mortar) * (0.86 + tone);
        rough = 0.9; bump = mortar * 0.8 + rfbm(q * 80.0) * 0.2; bq = q * 20.0;
      } else if (KIND == 6) { // plaster: soft mottling, a little grime low down
        float f = rfbm(q * 12.0); diffuseColor.rgb *= 0.88 + f * 0.2; rough = 0.92; bump = rfbm(q * 140.0); bq = q * 90.0;
      } else if (KIND == 7) { // leather: grain and worn patches
        float f = rfbm(q * 220.0), w = rfbm(q * 12.0); diffuseColor.rgb *= (0.8 + f * 0.25) * (1.0 + smoothstep(0.55, 0.8, w) * 0.4); rough = mix(0.45, 0.8, f); bump = f; bq = q * 150.0;
      } else if (KIND == 8) { // parchment, wax, feathers: fibres and stains
        float f = rfbm(q * 60.0); diffuseColor.rgb *= 0.9 + f * 0.15 - smoothstep(0.62, 0.8, rfbm(q * 8.0)) * 0.15; rough = 0.85;
      }
      // grime gathers low on the walls, where they meet the floor
      float floorY = uRoomC.y; float hgt = (vRP.y - floorY) / uRoomK;
      diffuseColor.rgb *= mix(1.0, mix(0.72, 1.0, smoothstep(0.0, 0.08, hgt)), vert);
      `)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = rough;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      if (bump != 0.0) { float e = 0.002; float b0 = bump; vec2 dd = vec2(rn(bq * 37.0 + vec2(e * 37.0, 0.0)) - rn(bq * 37.0), rn(bq * 37.0 + vec2(0.0, e * 37.0)) - rn(bq * 37.0));
        normal = normalize(normal + (viewMatrix * vec4(dd.x * 0.35 * b0, 0.0, dd.y * 0.35 * b0, 0.0)).xyz); }`)
      .replace('#include <opaque_fragment>', `
      { // pools of light round the table; the hall falls away into warm shadow, highest and furthest darkest
        float d = length(rp.xz / vec2(1.0, 0.8));
        float pool = mix(1.0, 0.22, smoothstep(0.5, 1.7, d)) * mix(1.0, 0.5, smoothstep(0.2, 0.9, hgt)) * (KIND == 2 ? 0.78 : 1.0);
        outgoingLight *= mix(1.0, pool, uRoomDark);
      }
      #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => 'room' + kind;
}
// Zoomed out or looking down from high up, the camera rises above the hall's roof or stands behind a wall. Any
// part of the hall that stands between the camera and the table is cut away (like a doll's house), so the
// table and the map always show; the floor, and the walls beyond the table, stay.
const uCutY = { value: 0 }, uCutR = { value: new THREE.Vector4() }, uCutRoof = { value: new THREE.Vector2(1e9, 1e9) }; // roof: (camera height above which the top is cut off, height cut down to)
function roomCutaway(mat) {
  mat.onBeforeCompile = sh => {
    sh.uniforms.uCutY = uCutY; sh.uniforms.uCutR = uCutR; sh.uniforms.uCutRoof = uCutRoof;
    sh.vertexShader = 'varying vec3 vCutP;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vCutP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = 'varying vec3 vCutP; uniform float uCutY; uniform vec4 uCutR; uniform vec2 uCutRoof;\n' + sh.fragmentShader.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      if (cameraPosition.y > uCutRoof.x && vCutP.y > uCutRoof.y) discard; // seen from above the roof: lift the roof and the upper walls off
      if (vCutP.y > uCutY && cameraPosition.y > vCutP.y + 0.01) {
        vec3 q = cameraPosition + (vCutP - cameraPosition) * ((cameraPosition.y - uCutY) / (cameraPosition.y - vCutP.y));
        if (q.x > uCutR.x && q.x < uCutR.z && q.z > uCutR.y && q.z < uCutR.w) discard;
      }`);
  };
  mat.customProgramCacheKey = () => 'roomCut';
}
function buildWarRoomGLB() {
  const g = new THREE.Group(), W = Wt, H = Ht, k = W, top = 0.7, floorY = top - 0.5 * k;
  const civs = (G.civs || []).filter(c => c && c.alive !== false); let teamN = 0;
  const flamePos = [];
  uRoomC.value.set(W / 2, floorY, H / 2); uRoomK.value = k;
  const add = (root, xf) => { for (const { m, geo, boxes } of mergeByMaterial(root, xf)) {
    const name = (m.name || '').toLowerCase(), col = m.color ? m.color.clone() : new THREE.Color(0xaaaaaa);
    // v3 room: the light is baked into its textures, so those parts are drawn unlit, exactly as painted (no tone
    // mapping, fog or civ tint; the banners keep their own crest). Candle flames still glow and flicker.
    if (m.map && (name.endsWith('_baked') || name === 'team')) {
      m.map.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      const mat = new THREE.MeshBasicMaterial({ map: m.map, side: THREE.DoubleSide, toneMapped: false, fog: false });
      if (root === roomGLB.hall) roomCutaway(mat);
      const mesh = new THREE.Mesh(geo, mat); mesh.castShadow = root !== roomGLB.hall; g.add(mesh); g.userData.baked = true; continue;
    }
    const mat = new THREE.MeshStandardMaterial({ color: col, roughness: m.roughness != null ? m.roughness : 0.8, metalness: m.metalness || 0, map: m.map || null, side: m.side });
    if (name === 'team') { const c = civs[teamN++ % Math.max(1, civs.length)]; if (c && c.color) mat.color.setRGB(lin(c.color[0]), lin(c.color[1]), lin(c.color[2])); mat.side = THREE.DoubleSide; }
    if (name === 'window') { mat.emissive.set(0xfff2dc); mat.emissiveIntensity = 1.3; }
    else if (name === 'flame') { mat.emissive.set(0xffb050); mat.emissiveIntensity = 2.5; geo.computeBoundingBox(); }
    else { mat.emissive.copy(mat.color); mat.emissiveIntensity = ROOM_KIND[m.name] === 2 ? 0.05 : 0.2; } // a little warm bounce light; the rest comes from the lights
    const kind = ROOM_KIND[m.name] || 0;
    if (name !== 'window' && name !== 'flame') { mat.envMap = roomEnv(); mat.envMapIntensity = kind === 4 ? 0.45 : kind === 2 ? 0.3 : 0.12; if (kind === 4) mat.metalness = 0.85; roomSurface(mat, kind); }
    const mesh = new THREE.Mesh(geo, mat); mesh.receiveShadow = true; mesh.castShadow = root !== roomGLB.hall; g.add(mesh);
    if (name === 'window') g.userData.windows = boxes;
    if (name === 'flame') { g.userData.flameMat = mat; (g.userData.flameMats = g.userData.flameMats || []).push(mat); }
  } };
  uCutRoof.value.set(floorY + 2.9 * k, floorY + 1.15 * k);
  uCutY.value = top; uCutR.value.set(W / 2 - 0.9 * k, H / 2 - 0.68 * H / 0.66 - 0.06 * k, W / 2 + 0.9 * k, H / 2 + 0.68 * H / 0.66 + 0.06 * k); // the table, with a little room round it
  const xfRoom = new THREE.Matrix4().compose(new THREE.Vector3(W / 2, floorY, H / 2), new THREE.Quaternion(), new THREE.Vector3(k, k, k));
  const xfTable = new THREE.Matrix4().compose(new THREE.Vector3(W / 2, top, H / 2), new THREE.Quaternion(), new THREE.Vector3(k, k, (H / 0.66)));
  add(roomGLB.hall, xfRoom); add(roomGLB.table, xfTable); add(roomGLB.props, xfRoom);
  // warm candle light at the four table candlesticks
  const lights = [];
  for (const [x, z] of [[-0.7, -0.53], [0.7, -0.53], [-0.7, 0.53], [0.7, 0.53]]) { const L = new THREE.PointLight(0xffa04a, 260, k * 1.2, 1.6); L.position.set(W / 2 + x * k, floorY + 0.75 * k, H / 2 + z * k); g.add(L); lights.push(L); }
  g.userData.flames = []; g.userData.lights = lights; g.userData.top = top; g.userData.glb = true;
  // sunlight slanting in through the windows of the back wall, with dust drifting in it
  const wins = (g.userData.windows || []).filter(b => b.max.z - b.min.z < 1 && b.max.z < H / 2);
  if (wins.length) {
    const dir = new THREE.Vector3(0.12, -0.9, 1).normalize(), fy = floorY + 0.5, pos = [], uv = [];
    const proj = v => v.clone().addScaledVector(dir, (v.y - fy) / -dir.y);
    for (const b of wins) {
      const z = b.max.z + 1, c = [new THREE.Vector3(b.min.x, b.min.y, z), new THREE.Vector3(b.max.x, b.min.y, z), new THREE.Vector3(b.max.x, b.max.y, z), new THREE.Vector3(b.min.x, b.max.y, z)];
      const f = c.map(proj);
      for (let i = 0; i < 4; i++) { const a = c[i], b2 = c[(i + 1) % 4], fa = f[i], fb = f[(i + 1) % 4];
        for (const [v, u, t] of [[a, 0, 0], [b2, 1, 0], [fb, 1, 1], [a, 0, 0], [fb, 1, 1], [fa, 0, 1]]) { pos.push(v.x, v.y, v.z); uv.push(u, t); } }
    }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); sg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    const sm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uTime: { value: 0 } },
      vertexShader: `varying vec2 vUv; varying vec3 vP; void main(){ vUv = uv; vP = (modelMatrix*vec4(position,1.0)).xyz; gl_Position = projectionMatrix*viewMatrix*vec4(vP,1.0); }`,
      fragmentShader: `uniform float uTime; varying vec2 vUv; varying vec3 vP;
        float h(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,37.719)))*43758.5453); }
        void main(){
          float side = smoothstep(0.0, 0.35, vUv.x) * smoothstep(1.0, 0.65, vUv.x);
          float along = smoothstep(0.0, 0.08, vUv.y) * (1.0 - vUv.y * 0.75);
          vec3 q = floor(vP * 0.6 + vec3(0.0, uTime * 1.2, uTime * 0.4));
          float dust = step(0.993, h(q)) * 0.35;
          gl_FragColor = vec4(vec3(1.0, 0.86, 0.62) * (0.16 + dust * 0.25) * side * along, 1.0);
        }` });
    const shafts = new THREE.Mesh(sg, sm); shafts.renderOrder = 6; g.add(shafts); g.userData.shaftMat = sm;
  }
  return g;
}
const _sky0 = {};
function setWarRoom(on) {
  G3.war = !!on; try { localStorage.setItem('genesis.war3d', on ? '1' : '0'); } catch (e) { }
  if (on) loadRoom();
  const glbReady = roomGLB.hall && roomGLB.table && roomGLB.props;
  if (on && (!warRoom || warRoom.userData.w !== Wt || (glbReady && !warRoom.userData.glb))) { if (warRoom) scene.remove(warRoom); warRoom = glbReady ? buildWarRoomGLB() : buildWarRoom(); warRoom.userData.w = Wt; scene.add(warRoom); }
  camera.far = G3.war ? 8000 : 2000; camera.near = G3.war ? 0.3 : 0.1; camera.updateProjectionMatrix();
  if (warRoom) warRoom.visible = G3.war;
  sky.visible = !G3.war; if (farLands) farLands.visible = !G3.war;
  const pad = Math.max(Wt, Ht) * 3; water.scale.set(G3.war ? Wt / (Wt + pad * 2) : 1, 1, G3.war ? Ht / (Ht + pad * 2) : 1); water.position.set(G3.war ? Wt / 2 * (1 - Wt / (Wt + pad * 2)) : 0, 0, G3.war ? Ht / 2 * (1 - Ht / (Ht + pad * 2)) : 0);
  scene.fog.color.set(G3.war ? 0x6a5a48 : 0xb4c0c8); scene.background = G3.war ? new THREE.Color(0x4a3e32) : null;
  hemi.color.set(G3.war ? 0xa89478 : 0xb3c3d4); hemi.groundColor.set(G3.war ? 0x2e2014 : 0x4a3f2c); hemi.intensity = G3.war ? 0.8 : 1.05;
  sun.color.set(G3.war ? 0xffd9ae : 0xffe6c4); sun.intensity = G3.war ? 1.9 : 2.15;
  waterMat.uniforms.uSkyTop.value.set(G3.war ? 0x3e5068 : 0x4f6d8c); waterMat.uniforms.uSkyHor.value.set(G3.war ? 0x8a7660 : 0xb4c0c8);
  const b = document.querySelector('#compass3d [data-war]'); if (b) b.classList.toggle('on', G3.war);
}
G3._roomInfo = () => warRoom && { W: Wt, H: Ht, baked: !!warRoom.userData.baked, flames: (warRoom.userData.flameMats || []).length, c: uRoomC.value.toArray(), k: uRoomK.value, win: (warRoom.userData.windows || []).map(b => [...b.min.toArray(), ...b.max.toArray()].map(v => +v.toFixed(1))), box: (() => { const b = new THREE.Box3().setFromObject(warRoom); return [...b.min.toArray(), ...b.max.toArray()].map(v => +v.toFixed(0)); })() };
G3.setWarRoom = setWarRoom; G3.warRoomGLB = () => !!(warRoom && warRoom.userData.glb); G3._flameI = () => warRoom && (warRoom.userData.flameMats || []).map(m => +m.emissiveIntensity.toFixed(2));
function warFrame() {
  if (!G3.war || !warRoom) return; const { flames, lights, flameMat, shaftMat } = warRoom.userData; if (shaftMat) shaftMat.uniforms.uTime.value = R.time;
  if (flameMat) { const fi = 2.3 + Math.sin(R.time * 11) * 0.25 + Math.sin(R.time * 23) * 0.15; for (const fm of warRoom.userData.flameMats) fm.emissiveIntensity = fi; for (let i = 0; i < lights.length; i++) lights[i].intensity = 230 * (0.88 + Math.sin(R.time * 11 + i * 3) * 0.08); return; }
  for (let i = 0; i < flames.length; i++) { const f = 0.85 + Math.sin(R.time * 11 + i * 3) * 0.08 + Math.sin(R.time * 23 + i) * 0.05; flames[i].scale.set(f, 1.8 * f, f); lights[i].intensity = 230 * f; }
}

// ---------- cinematic chronicle camera ----------
// With the Chronicle Camera on, the view swoops down on the most telling event, lowers towards the horizon and
// slowly circles it. Between events it rides behind the largest army on the march. Any touch of the map hands
// the camera back to the player for a while.
const CINE = { until: 0, army: -1, armyT: 0, userT: -1e9 };
G3.cine = e => { if (performance.now() - CINE.userT < 6000) return; CINE.until = performance.now() + 7000; CINE.army = -1; R.fly = { x: e.x + 0.5, y: e.yy + 0.5, z: 30 }; };
function angTo(a, b, k) { let d = b - a; d = Math.atan2(Math.sin(d), Math.cos(d)); return a + d * k; }
function cineFrame(dt) {
  if (!UI.chronCam) { CINE.army = -1; return; }
  const now = performance.now(); if (now - CINE.userT < 6000) return;
  const k = 1 - Math.pow(0.5, dt); tiltAdj += (0.22 - tiltAdj) * k * 0.3;
  if (now < CINE.until) { yaw += dt * 0.025; return; }
  // follow an army on the march
  let u = CINE.army >= 0 ? G.units.find(v => v.id === CINE.army && !v.dead && v.state === 'move') : null;
  if (!u || now - CINE.armyT > 25000) {
    let best = null, bs = 0; for (const v of G.units) if (v.type === 'army' && !v.dead && v.state === 'move' && v.id !== CINE.army && v.soldiers > bs) { bs = v.soldiers; best = v; }
    if (best) { u = best; CINE.army = best.id; CINE.armyT = now; } else { CINE.army = -1; return; }
  }
  const a = R.alpha != null ? R.alpha : 1, px = u.ox + (u.x - u.ox) * a + 0.5, py = u.oy + (u.y - u.oy) * a + 0.5;
  R.fly = { x: px, y: py, z: 32 };
}

// ---------- labels ----------
function label(i) {
  let el = labelPool[i];
  if (!el) { el = document.createElement('div'); el.className = 'l3d'; labelBox.appendChild(el); labelPool[i] = el; }
  return el;
}
function updateLabels() {
  const z = R.cam.z, W = renderer.domElement.clientWidth, H = renderer.domElement.clientHeight; let n = 0;
  const showCities = UI.labels !== false;
  const cands = [];
  // nation names, big, at the capital, when zoomed out
  const me = G.patron >= 0 && G.civs[G.patron] && G.civs[G.patron].alive ? G.patron : -1;
  // nation names at the middle of each realm; yours is marked and stays readable when zoomed in
  for (const L of (G3.nations || []).slice().sort((a, b) => (b.civ === me) - (a.civ === me) || b.n - a.n)) { const civ = G.civs[L.civ]; if (!civ || !civ.alive || L.n < 6) continue; if (z >= 14 && L.civ !== me) continue; if (z >= 24) continue; const foe = me >= 0 && L.civ !== me && atWar(me, L.civ), rv = G.gods && G.gods.rival && !G.gods.rival.gone && G.gods.rival.chosen === L.civ && L.civ !== me;
    cands.push({ x: L.x, y: L.y, h: 1.2, t: (L.civ === me ? '★ ' : foe ? '⚔ ' : rv ? '👁 ' : '') + civ.name, cls: 'nation' + (L.civ === me ? ' mine' : foe ? ' foe' : rv ? ' rv' : '') + (z >= 14 ? ' small' : ''), col: civ.colorStr }); }
  // cities: name, people (number and pips), siege and war marks; your own cities show from further out
  if (showCities) for (const c of G.cities) {
    const civ = G.civs[c.civ], mine = c.civ === me, war = civ && civ._atWar;
    const lim = z < 6 ? (mine ? 9000 : 1e9) : z < 10 ? (mine || war ? 3000 : 6000) : z < 16 ? (mine || war ? 0 : 1500) : 0;
    if (!(c.pop > lim)) continue;
    const pips = Math.max(1, Math.min(5, Math.round(Math.log10(Math.max(10, c.pop)) - 1.5)));
    const sieged = G.tick - (c.besieged || -99) < 3, cap = civ && civ.capital === c.id;
    const t = (mine ? '★ ' : '') + (cap ? '♛ ' : '') + c.name + (sieged ? ' ⚔' : '');
    const showPop = z >= 8 || mine;
    const key = t + '|' + (showPop ? fmt(c.pop) : '') + '|' + pips;
    cands.push({ pr: c.pop * (mine ? 3 : 1) * (cap ? 4 : 1) * (sieged ? 4 : 1), w: Math.max(t.length * 7, showPop ? 70 : 0) + 16, hh: showPop ? 30 : 18, x: c.x + 0.5, y: c.y + 0.5, h: 0.75, t: key, html: '<b>' + t.replace(/</g, '&lt;') + '</b>' + (showPop ? '<span class="pp"><i style="width:' + pips * 5 + 'px"></i>👥 ' + fmt(c.pop) + '</span>' : ''), cls: 'city' + (mine ? ' mine' : '') + (sieged ? ' sieged' : war ? ' war' : ''), col: null, bd: civ ? civ.colorStr : '' });
  }
  // most important first (nations, then capitals, your cities, bigger places); a label that would cover one
  // already placed is left out, so the map never turns into a pile of tags
  cands.forEach((L, i) => { if (L.pr === undefined) { L.pr = 1e12 - i; L.w = L.t.length * (z >= 14 ? 10 : 13); L.hh = 20; } });
  cands.sort((a, b) => b.pr - a.pr);
  const placed = [];
  for (const L of cands) {
    if (n >= 140) break;
    tmpV.set(L.x, hAt(L.x, L.y) + L.h, L.y).project(camera);
    if (tmpV.z > 1 || tmpV.x < -1.1 || tmpV.x > 1.1 || tmpV.y < -1.1 || tmpV.y > 1.1) continue;
    const sx = (tmpV.x * 0.5 + 0.5) * W, sy = (-tmpV.y * 0.5 + 0.5) * H;
    const bx0 = sx - L.w / 2, bx1 = sx + L.w / 2, by0 = sy - L.hh, by1 = sy; let hit = false;
    for (const q of placed) if (bx0 < q[2] && bx1 > q[0] && by0 < q[3] && by1 > q[1]) { hit = true; break; }
    if (hit) continue; placed.push([bx0 - 3, by0 - 2, bx1 + 3, by1 + 2]);
    const el = label(n++);
    if (el._t !== L.t) { if (L.html) el.innerHTML = L.html; else el.textContent = L.t; el._t = L.t; }
    if (L.bd !== undefined && el._bd !== L.bd) { el.style.borderLeftColor = L.bd; el._bd = L.bd; }
    el.className = 'l3d ' + L.cls; el.style.display = ''; el.style.transform = `translate(${sx | 0}px,${sy | 0}px) translate(-50%,-100%)`;
    if (L.col) el.style.color = L.col; else el.style.color = '';
  }
  for (let i = n; i < labelPool.length; i++) if (labelPool[i].style.display !== 'none') labelPool[i].style.display = 'none';
}

// ---------- camera ----------
const FOV = 38;
function syncCamera() {
  const cam = R.cam, vw = window.innerWidth, vh = window.innerHeight;
  const [vcx, vcy] = viewCenter();
  const viewH = (R.view.b - R.view.t) || vh;
  const dist = viewH / (cam.z * 2 * Math.tan(FOV * Math.PI / 360));
  const zoomT = smooth(Math.log(minZoom() + 0.01), Math.log(22), Math.log(cam.z));
  const tilt = clamp(0.32 + zoomT * 0.55 + tiltAdj, 0.05, 1.22); // angle from straight down
  uWash.value = 1 - smooth(0, 0.7, zoomT) * 0.62; G3.zoomT = zoomT; uLine.value = 1 - smooth(0.45, 0.95, zoomT) * 0.5;
  const tx = cam.x, tz = cam.y, ty = Math.max(0, hGrid(tx - 0.5, tz - 0.5)) * 0.6;
  camera.position.set(tx + Math.sin(yaw) * Math.sin(tilt) * dist, ty + Math.cos(tilt) * dist, tz + Math.cos(yaw) * Math.sin(tilt) * dist);
  camera.up.set(0, 1, 0); camera.lookAt(tx, ty, tz);
  camera.near = Math.max(0.05, dist * 0.02); camera.far = dist * 12 + 500;
  camera.aspect = vw / vh; camera.setViewOffset(vw, vh, vw / 2 - vcx, vh / 2 - vcy, vw, vh); camera.updateProjectionMatrix();
  sky.position.copy(camera.position); sky.scale.setScalar(camera.far * 0.9);
  scene.fog.near = dist * (G3.war ? 3 : 1.4); scene.fog.far = dist * (G3.war ? 12 : 5.5) + (G3.war ? 400 : 60);
  // the sun follows the view so shadows stay sharp where you look
  const sd = Math.max(40, dist * 1.3);
  const el = DN.el; sun.position.set(tx + 0.6 * sd, ty + el * sd, tz + 0.38 * sd); sun.target.position.set(tx, ty, tz); sun.target.updateMatrixWorld();
  const sc = sun.shadow.camera, half = Math.min(140, dist * 1.1 + 6); sc.left = -half; sc.right = half; sc.top = half; sc.bottom = -half; sc.near = 1; sc.far = sd * 3; sc.updateProjectionMatrix();
}
function rayFromScreen(sx, sy) {
  const el = renderer.domElement; const x = sx / el.clientWidth * 2 - 1, y = -(sy / el.clientHeight) * 2 + 1;
  ray.setFromCamera({ x, y }, camera); return ray.ray;
}
function pickGround(sx, sy) {
  const r = rayFromScreen(sx, sy), o = r.origin, d = r.direction;
  if (d.y >= -1e-4) { return [o.x + d.x * 1000, o.z + d.z * 1000]; }
  // march from the top of the mountains down to the sea floor, then refine
  let t0 = Math.max(0, (HMAX + 1 - o.y) / d.y), t1 = (-3.5 - o.y) / d.y; const step = 0.2;
  let prev = t0;
  for (let t = t0; t <= t1; t += step) {
    const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t, g = Math.max(0, hAt(x, z));
    if (y <= g) { let a = prev, b = t; for (let k = 0; k < 10; k++) { const m = (a + b) / 2; const yy = o.y + d.y * m; if (yy <= Math.max(0, hAt(o.x + d.x * m, o.z + d.z * m))) b = m; else a = m; } return [o.x + d.x * b, o.z + d.z * b]; }
    prev = t;
  }
  const t = -o.y / d.y; return [o.x + d.x * t, o.z + d.z * t];
}

const ready3 = () => G3.world === M && Hs && camera;
// ---------- install ----------
function install() {
  const cv = document.createElement('canvas'); cv.id = 'gl3d';
  document.body.insertBefore(cv, document.body.firstChild);
  renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); renderer.setSize(window.innerWidth, window.innerHeight);
  cv.addEventListener('webglcontextlost', e => { e.preventDefault(); G3.lost = true; try { localStorage.setItem('genesis.glLost', String(+(localStorage.getItem('genesis.glLost') || 0) + 1)); } catch (_) { } try { toast('⚠️ The graphics card dropped the 3D view. Recovering with lighter graphics…'); } catch (_) { } });
  cv.addEventListener('webglcontextrestored', () => { G3.lost = false; setQuality(Math.max(_qLevel, 2)); });
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.98;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  scene = new THREE.Scene(); scene.fog = new THREE.Fog(0xb4c0c8, 100, 600);
  camera = new THREE.PerspectiveCamera(FOV, window.innerWidth / window.innerHeight, 0.1, 2000);
  hemi = new THREE.HemisphereLight(0xb3c3d4, 0x4a3f2c, 1.05); scene.add(hemi);
  sun = new THREE.DirectionalLight(0xffe6c4, 2.15); sun.castShadow = true; sun.shadow.intensity = 0.55; sun.shadow.radius = 3; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03; scene.add(sun); scene.add(sun.target);
  buildSky();
  const vg = document.createElement('div'); vg.id = 'vignette3d'; vg.style.cssText = 'position:fixed;inset:0;pointer-events:none;background:radial-gradient(ellipse at center, rgba(0,0,0,0) 55%, rgba(10,8,6,0.38) 100%)'; document.body.insertBefore(vg, cv.nextSibling);
  const lb = document.createElement('div'); lb.id = 'labels3d'; document.body.insertBefore(lb, cv.nextSibling); labelBox = lb;
  window.addEventListener('resize', () => renderer.setSize(window.innerWidth, window.innerHeight));
  // orbit: middle mouse or Alt+drag turns and tilts the view
  let orb = null, hovT = 0;
  window.addEventListener('mousemove', e => { if (e.target !== R.cv) { hoverCity = -1; return; } const now = performance.now(); if (now - hovT < 60) return; hovT = now; const g = ready3() ? pickGround(e.clientX, e.clientY) : null; hoverCity = g ? cityAtGround(g[0], g[1]) : -1; });
  let rdrag = null;
  for (const ev of ['mousedown', 'wheel']) window.addEventListener(ev, e => { if (e.target === R.cv) CINE.userT = performance.now(); }, true);
  window.addEventListener('keydown', e => { if ('wasd'.includes(e.key) || e.key.startsWith('Arrow')) CINE.userT = performance.now(); }, true);
  // right-drag turns and tilts the map (a right-click without dragging still opens the menu)
  window.addEventListener('mousedown', e => { if (e.target === R.cv && e.button === 2) { rdrag = { x: e.clientX, y: e.clientY, yaw, tilt: tiltAdj, on: false }; UI.orbit = false; } }, true);
  window.addEventListener('mousemove', e => { if (!rdrag) return; const dx = e.clientX - rdrag.x, dy = e.clientY - rdrag.y; if (!rdrag.on && Math.abs(dx) + Math.abs(dy) > 4) { rdrag.on = true; UI.orbit = true; } if (rdrag.on) { yaw = rdrag.yaw - dx * 0.0035; tiltAdj = clamp(rdrag.tilt + dy * 0.003, -0.5, 0.45); } }, true);
  window.addEventListener('mouseup', e => { if (rdrag && e.button === 2) { rdrag = null; setTimeout(() => { UI.orbit = false; }, 0); } }, true);
  const cp = document.createElement('div'); cp.id = 'compass3d'; cp.title = 'Turn the map: right-drag, or , and . keys. Click the needle to face north again.';
  cp.innerHTML = '<button data-r="1">⟲</button><b><i></i></b><button data-r="-1">⟳</button><button data-war title="War room: the world on a war table (G)">🏰</button><button data-dn title="Day and night: towns light up after dark. Click to keep it always day, or to turn the cycle back on.">☾</button><button data-home title="Find my nation: fly to your capital (Home key)">★</button><button data-gfx title="Graphics: Auto adjusts to your computer; Low suits computers without a graphics card; High keeps every effect; Ultra is for strong graphics cards" style="font-size:12px">Auto</button>';
  cp.style.cssText = 'position:fixed;left:calc((100vw - var(--sideW, 350px)) / 2);transform:translateX(-50%);bottom:86px;display:flex;align-items:center;gap:6px;z-index:5;background:rgba(14,16,20,.72);border:1px solid rgba(255,255,255,.14);border-radius:20px;padding:3px 6px;user-select:none;z-index:10';
  document.body.appendChild(cp);
  const st = document.createElement('style'); st.textContent = '#compass3d button{background:none;border:0;color:#e8e2d4;font-size:16px;cursor:pointer;padding:2px 4px}#compass3d button:hover{color:#ffd88a}#compass3d button.on{color:#ffc35a;text-shadow:0 0 6px #ff9a30}#compass3d b{width:24px;height:24px;border-radius:50%;border:1px solid rgba(255,255,255,.3);position:relative;cursor:pointer;display:block}#compass3d i{position:absolute;left:50%;top:3px;width:0;height:0;margin-left:-4px;border:4px solid transparent;border-bottom:9px solid #e0605a;border-top:0}#compass3d i:after{content:"";position:absolute;left:-4px;top:9px;border:4px solid transparent;border-top:9px solid #ddd;border-bottom:0}body.nopanels #compass3d{display:none}';
  document.head.appendChild(st);
  let spin = 0; cp.querySelector('[data-war]').onclick = () => setWarRoom(!G3.war); cp.querySelector('[data-dn]').onclick = () => { G3.dayNight(!DN.on); try { toast(DN.on ? '☾ Day and night: on. Towns light up after dark.' : '☀ Always day.'); } catch (_) { } }; G3.dayNight(DN.on);
  const goHome = () => { const civ = G.patron >= 0 ? G.civs[G.patron] : null; const cap = civ && civ.alive ? cityMap.get(civ.capital) || G.cities.find(c => c.civ === civ.id) : null; if (!cap) { try { toast('You have no nation on the map right now.'); } catch (_) { } return; } R.cam.x = cap.x + 0.5; R.cam.y = cap.y + 0.5; R.cam.z = Math.max(R.cam.z, 11); try { if (typeof select === 'function') select('civ', civ.id); } catch (_) { } };
  cp.querySelector('[data-home]').onclick = goHome; G3.goHome = goHome;
  window.addEventListener('keydown', e => { if (e.key === 'Home' && !e.ctrlKey && !e.metaKey && !/INPUT|TEXTAREA|SELECT/.test((e.target && e.target.tagName) || '')) goHome(); });
  const gb = cp.querySelector('[data-gfx]'), GFX = ['auto', 'low', 'high', 'ultra'], GFXN = { auto: 'Auto', low: 'Low', high: 'High', ultra: 'Ultra' };
  const applyGfx = v => { G3.gfx = v; gb.textContent = '⚙ ' + GFXN[v]; try { localStorage.setItem('genesis.gfx', v); } catch (_) { } setQuality(v === 'low' ? 4 : v === 'ultra' ? -1 : 0); };
  gb.onclick = () => { applyGfx(GFX[(GFX.indexOf(G3.gfx || 'auto') + 1) % 4]); try { toast('Graphics: ' + GFXN[G3.gfx] + (G3.gfx === 'low' ? ' (no shadows, grass or fine texture: easiest on the computer)' : G3.gfx === 'high' ? ' (every effect, always)' : G3.gfx === 'ultra' ? ' (for strong graphics cards: sharper picture, finer shadows, thicker grass)' : ' (adjusts itself if frames get slow)')); } catch (_) { } };
  let g0 = 'auto'; try { g0 = localStorage.getItem('genesis.gfx') || 'auto'; } catch (_) { } G3._applyGfx = () => applyGfx(g0);
  window.addEventListener('keydown', e => { if ((e.key === 'g' || e.key === 'G') && e.target.tagName !== 'INPUT' && !e.ctrlKey && !e.metaKey) setWarRoom(!G3.war); });
  cp.querySelectorAll('button[data-r]').forEach(b => { b.onmousedown = () => { spin = +b.dataset.r; CINE.userT = performance.now(); }; }); window.addEventListener('mouseup', () => { spin = 0; });
  cp.querySelector('b').onclick = () => { yaw = 0; tiltAdj = 0; };
  G3._spin = dt => { if (spin) yaw += spin * dt * 0.7; const needle = cp.querySelector('b'); needle.style.transform = `rotate(${yaw}rad)`; };
  window.addEventListener('mousedown', e => { if (e.target !== R.cv) return; if (e.button === 1 || (e.button === 0 && e.altKey)) { orb = { x: e.clientX, y: e.clientY, yaw, tilt: tiltAdj }; e.preventDefault(); e.stopImmediatePropagation(); } }, true);
  window.addEventListener('mousemove', e => { if (!orb) return; yaw = orb.yaw - (e.clientX - orb.x) * 0.0035; tiltAdj = clamp(orb.tilt + (e.clientY - orb.y) * 0.003, -0.5, 0.45); e.stopImmediatePropagation(); }, true);
  window.addEventListener('mouseup', e => { if (orb) { orb = null; e.stopImmediatePropagation(); } }, true);
  window.addEventListener('keydown', e => { if (e.target.tagName === 'INPUT') return; if (e.key === ',' || e.key === '<') yaw += 0.25; else if (e.key === '.' || e.key === '>') yaw -= 0.25; else if (e.key === 'Home') { yaw = 0; tiltAdj = 0; } });
}

// ---------- day and night ----------
// A slow real-time cycle (7 minutes): a long day, a warm dusk, a short blue moonlit night with the towns lit up
// by their people (a red glow where a town is under siege), and a dawn. Not in the war room. The ☀ button on the
// compass turns it off (the world then stays in daylight).
const DN = { el: 0.62, nt: 0, du: 0, on: true, t0: 0.08, fixed: null };
try { DN.on = localStorage.getItem('genesis.daynight') !== '0'; } catch (_) { }
const DN_DAY = { sun: 0xffe6c4, si: 2.15, sky: 0xb3c3d4, gnd: 0x4a3f2c, hi: 1.05, fog: 0xb4c0c8, top: 0x4f6d8c, hor: 0xb4c0c8, dim: [1, 1, 1], gl: [1, 1, 1] };
const DN_DUSK = { sun: 0xff9a55, si: 1.7, sky: 0xc89a82, gnd: 0x4a3226, hi: 0.85, fog: 0xc89878, top: 0x46557e, hor: 0xe3a273, dim: [0.86, 0.74, 0.68], gl: [1.2, 0.75, 0.45] };
// night is moonlight, not black: the land stays readable in a cool blue-grey light
const DN_NIGHT = { sun: 0xa9bde6, si: 0.95, sky: 0x51648f, gnd: 0x272d3b, hi: 0.78, fog: 0x2a344b, top: 0x0e1830, hor: 0x2e3d5a, dim: [0.46, 0.52, 0.68], gl: [0.7, 0.82, 1.05] };
const _c1 = new THREE.Color(), _c2 = new THREE.Color(), _c3 = new THREE.Color();
function dnPhase(t) { // -> [night 0..1, dusk glow 0..1]
  if (t < 0.66) return [0, 0];
  if (t < 0.74) { const q = (t - 0.66) / 0.08; return [smooth(0.35, 1, q), Math.sin(Math.PI * q)]; }
  if (t < 0.9) return [1, 0];
  if (t < 0.98) { const q = (t - 0.9) / 0.08; return [1 - smooth(0, 0.65, q), Math.sin(Math.PI * q) * 0.8]; }
  return [0, 0];
}
function dnMix(k, du, nt) { // a colour (hex) or number, through dusk to night
  const a = DN_DAY[k], b = DN_DUSK[k], c = DN_NIGHT[k];
  if (typeof a === 'number' && k !== 'si' && k !== 'hi') { _c1.set(a).lerp(_c2.set(b), du).lerp(_c3.set(c), nt); return _c1; }
  if (Array.isArray(a)) return a.map((v, i) => (v + (b[i] - v) * du) * (1 - nt) + c[i] * nt);
  return (a + (b - a) * du) * (1 - nt) + c * nt;
}
function dnPush() { // some materials copy their uniforms when built (those with fog), so hand them the values each frame
  for (const m of [waterMat, sky && sky.material, clouds && clouds.material, grass && grass.material, farLands && farLands.userData.halo && farLands.userData.halo.material]) {
    if (!m || !m.uniforms) continue; if (m.uniforms.uDim && m.uniforms.uDim !== uDim) m.uniforms.uDim.value.copy(uDim.value); if (m.uniforms.uGlint && m.uniforms.uGlint !== uGlint) m.uniforms.uGlint.value.copy(uGlint.value);
  }
}
const BGLOW_DAY = 0.5, BGLOW_NIGHT = 0.65; // how strongly the borders glow by day and at night
function dayNight() {
  if (G3.war) { uBGlow.value = BGLOW_DAY; uDim.value.setRGB(1, 1, 1); uGlint.value.setRGB(1, 1, 1); DN.el = 0.62; dnPush(); if (nightLights) nightLights.visible = false; return; }
  const t = DN.fixed != null ? DN.fixed : ((R.time || 0) / 420 + DN.t0) % 1;
  let [nt, du] = DN.on || DN.fixed != null ? dnPhase(t) : [0, 0];
  DN.nt = nt; DN.du = du; DN.el = 0.62 - du * 0.38;
  uBGlow.value = BGLOW_DAY + (BGLOW_NIGHT - BGLOW_DAY) * Math.max(nt, du * 0.4);
  sun.color.copy(dnMix('sun', du, nt)); sun.intensity = dnMix('si', du, nt);
  hemi.color.copy(dnMix('sky', du, nt)); hemi.groundColor.copy(dnMix('gnd', du, nt)); hemi.intensity = dnMix('hi', du, nt);
  scene.fog.color.copy(dnMix('fog', du, nt));
  sky.material.uniforms.uTop.value.copy(dnMix('top', du, nt)); sky.material.uniforms.uHor.value.copy(dnMix('hor', du, nt));
  waterMat.uniforms.uSkyTop.value.copy(dnMix('top', du, nt)); waterMat.uniforms.uSkyHor.value.copy(dnMix('hor', du, nt));
  const d = dnMix('dim', du, nt), g = dnMix('gl', du, nt); uDim.value.setRGB(d[0], d[1], d[2]); uGlint.value.setRGB(g[0], g[1], g[2]);
  dnPush();
  if (nightLights) { nightLights.visible = nt > 0.02; nightLights.material.uniforms.uNight.value = nt; nightLights.material.uniforms.uTime.value = R.time || 0; nightLights.material.uniforms.uFar.value = 1 - smooth(0, 0.6, G3.zoomT || 0); }
}
G3.dayNight = on => { DN.on = !!on; try { localStorage.setItem('genesis.daynight', on ? '1' : '0'); } catch (_) { } const b = document.querySelector('#compass3d [data-dn]'); if (b) { b.textContent = on ? '☾' : '☀'; b.classList.toggle('on', !!on); } };
G3.timeOfDay = t => { DN.fixed = t == null ? null : t; }; G3._dn = { DN, uDim, uGlint, get water() { return water; }, get clouds() { return clouds; } }; // for tests and screenshots: 0..1 (0.8 is the middle of the night)
// town lights: a warm pool of light over each town, brighter and wider with more people, with lit windows
// twinkling in it; towns under siege glow red
let nightLights = null;
function updateNightLights() {
  if (!nightLights) {
    const geo = new THREE.PlaneGeometry(2, 2); geo.rotateX(-Math.PI / 2);
    const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uNight: { value: 0 }, uTime: { value: 0 }, uFar: { value: 0 } },
      vertexShader: `uniform float uFar; varying vec2 vUv; varying vec3 vC; varying vec3 vP;
        void main(){ vUv = uv * 2.0 - 1.0; vC = instanceColor * (1.0 + uFar * 0.25); vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `uniform float uNight; uniform float uTime; varying vec2 vUv; varying vec3 vC; varying vec3 vP;
        float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
        void main(){ float r = length(vUv); if (r > 1.0) discard;
          float pool = pow(1.0 - r, 2.6) * 0.6;
          vec2 g = floor(vP.xz * 11.0); float win = step(0.8, h(g)) * (0.65 + 0.35 * sin(uTime * (1.0 + h(g + 3.0) * 2.0) + h(g) * 40.0)) * smoothstep(0.8, 0.2, r);
          gl_FragColor = vec4(vC * (pool + win * 1.2) * uNight, 1.0); }` });
    nightLights = new THREE.InstancedMesh(geo, mat, 4000); nightLights.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(4000 * 3), 3);
    nightLights.frustumCulled = false; nightLights.renderOrder = 4; nightLights.count = 0; scene.add(nightLights);
  }
  let n = 0;
  for (const c of G.cities || []) {
    if (n >= 4000) break; const cx = c.x + 0.5, cy = c.y + 0.5, rr = (cityR.get(c.id) || 0.4) * 1.05 + 0.25 + Math.min(0.5, Math.sqrt(c.pop) / 300);
    const sieged = G.tick - (c.besieged || -99) < 3, k = Math.min(1.3, 0.45 + Math.log10(Math.max(10, c.pop)) * 0.2);
    tmpM.compose(tmpV.set(cx, hAt(cx, cy) + 0.08, cy), tmpQ.identity(), tmpS.set(rr, 1, rr)); nightLights.setMatrixAt(n, tmpM);
    nightLights.setColorAt(n, sieged ? tmpC.setRGB(1.3 * k, 0.28 * k, 0.12 * k) : tmpC.setRGB(1.0 * k, 0.68 * k, 0.32 * k)); n++;
  }
  nightLights.count = n; nightLights.instanceMatrix.needsUpdate = true; nightLights.instanceColor.needsUpdate = true;
}
// ---------- lands beyond the edge ----------
// The playable world no longer floats alone in an empty sea: islands lie all round it, out of reach (nothing can
// be built or clicked there), fading into the haze. Hidden in the war room. They are made like the real land:
// shaped by noise with ridged mountains, coloured from the map's own land, with the same painted ground detail,
// and the sea knows how deep it is round them, so they get the same turquoise shallows and surf as the map.
let farLands = null, farDepthTex = null;
function islandH(I, x, z, under) { // height of one far island at world (x, z); under: only the shape under water
  const dx = x - I.cx, dz = z - I.cz, u = (dx * I.ca + dz * I.sa) / I.ex, v = (-dx * I.sa + dz * I.ca) * I.ex;
  const wx = (vnoise(x * 0.05 + I.s, z * 0.05) - 0.5) * I.r * 0.7, wz = (vnoise(x * 0.05, z * 0.05 + I.s) - 0.5) * I.r * 0.7;
  const d = Math.hypot(u + wx, v + wz) / I.r, n = fbm(x * 0.08 + I.s, z * 0.08 - I.s);
  const e = d * (0.72 + n * 0.56), land = smooth(1.0, 0.4, e);
  let h = Math.pow(land, 1.6) * I.hk * (0.4 + n * 0.9) + 0.4 * land - 0.28 - 3.2 * smooth(0.95, 1.9, e);
  if (!under) { const m = smooth(0.55, 0.95, land); if (m > 0) h += m * Math.max(0, ridged(x * 1.3, z * 1.3) - 0.3) * I.hk * 0.9; }
  return h;
}
function buildFarLands() {
  if (farLands) { scene.remove(farLands); farLands.geometry.dispose(); farLands = null; }
  const S = Math.max(Wt, Ht), N = Math.round(22 + S / 9), parts = [], isl = [];
  const seed = (G.seed || 1) | 0;
  // the colours of the map's own lowlands, to paint the islands with
  const pool = []; for (let k = 0; pool.length < 64 && k < 4000; k++) { const i = Math.floor(hash2(k, seed + 21) * Wt * Ht); if (isLand(i) && !M.river[i] && Hs[i] < HMAX * 0.35) pool.push(tileBase(i)); }
  if (!pool.length) pool.push([0.3, 0.4, 0.17]);
  for (let k = 0; k < N; k++) {
    // spread evenly round the whole map, corners included, so every way the camera turns has land on the horizon
    const out = 6 + Math.pow(hash2(k, seed + 7), 1.4) * S * 0.75, P = 2 * (Wt + Ht);
    let u = ((k + 0.15 + hash2(k, seed + 3) * 0.7) / N) * P, cx, cz;
    if (u < Wt) { cx = u; cz = -out; } else if ((u -= Wt) < Ht) { cx = Wt + out; cz = u; } else if ((u -= Ht) < Wt) { cx = Wt - u; cz = Ht + out; } else { u -= Wt; cx = -out; cz = Ht - u; }
    if (hash2(k, seed + 13) < 0.2) { cx += Math.sign(cx - Wt / 2) * out * 0.7; cz += Math.sign(cz - Ht / 2) * out * 0.7; } // some drift out past the corners
    const r = 3 + Math.pow(hash2(k, seed + 9), 2) * (S * 0.16) * (0.5 + out / S), ang = hash2(k, seed + 15) * Math.PI;
    const I = { cx, cz, r, ca: Math.cos(ang), sa: Math.sin(ang), ex: 0.7 + hash2(k, seed + 17) * 0.75, s: k * 13.7 + 3,
      hk: HMAX * (0.25 + hash2(k, seed + 11) * 0.7) * Math.min(1, 0.35 + r / 14),
      cols: [0, 1, 2].map(j => pool[Math.floor(hash2(k * 3 + j, seed + 19) * pool.length)]) };
    isl.push(I);
    const half = 2.0 * r * Math.max(I.ex, 1 / I.ex), g = Math.round(clamp(half * 0.8, 16, 64));
    const geo = new THREE.PlaneGeometry(half * 2, half * 2, g, g); geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    for (let v = 0; v < pos.count; v++) { const x = pos.getX(v) + cx, z = pos.getZ(v) + cz; pos.setXYZ(v, x, islandH(I, x, z), z); }
    geo.computeVertexNormals();
    const nrm = geo.attributes.normal, col = new Float32Array(pos.count * 3);
    for (let v = 0; v < pos.count; v++) {
      const x = pos.getX(v), h = pos.getY(v), z = pos.getZ(v), slope = 1 - nrm.getY(v), n = fbm(x * 1.7 + 50, z * 1.7);
      const a = I.cols[0], b = I.cols[1], c2 = I.cols[2], t = smooth(0.35, 0.65, vnoise(x * 0.07 + I.s, z * 0.07)), t2 = smooth(0.5, 0.8, vnoise(x * 0.11, z * 0.11 + I.s)) * 0.6;
      let R = a[0] + (b[0] - a[0]) * t, Gc = a[1] + (b[1] - a[1]) * t, B = a[2] + (b[2] - a[2]) * t; R += (c2[0] - R) * t2; Gc += (c2[1] - Gc) * t2; B += (c2[2] - B) * t2;
      if (h > 0.05) { // the same rules as the playable land: rock on steep and high ground, snow on peaks, sand on the shore
        const rock = smooth(0.18, 0.42, slope + (n - 0.5) * 0.15) * 0.85 + smooth(0.55, 0.85, h / HMAX) * 0.5, rk = Math.min(1, rock);
        R += (ROCK[0] - R) * rk; Gc += (ROCK[1] - Gc) * rk; B += (ROCK[2] - B) * rk;
        const snow = smooth(0.66, 0.8, h / HMAX + (n - 0.5) * 0.12) * (1 - smooth(0.35, 0.6, slope)); R += (SNOW[0] - R) * snow; Gc += (SNOW[1] - Gc) * snow; B += (SNOW[2] - B) * snow;
        const beach = (1 - smooth(0.1, 0.32, h)) * 0.6; R += (SAND[0] - R) * beach; Gc += (SAND[1] - Gc) * beach; B += (SAND[2] - B) * beach;
        const m = 0.84 + n * 0.32; R *= m; Gc *= m; B *= m;
      } else { const d = Math.max(0.35, smooth(0, 2.5, -h)); R = SAND[0] + (SEABED[0] - SAND[0]) * d; Gc = SAND[1] + (SEABED[1] - SAND[1]) * d; B = SAND[2] + (SEABED[2] - SAND[2]) * d; }
      col[v * 3] = R; col[v * 3 + 1] = Gc; col[v * 3 + 2] = B;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); parts.push(geo);
  }
  const geo = joinGeos(parts.map(g => [g, null])); for (const g of parts) g.dispose();
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 });
  mat.onBeforeCompile = sh => {
    sh.uniforms.uBump = uBump;
    sh.vertexShader = 'varying vec3 vWP; varying vec3 vWN;\n' + sh.vertexShader.replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n vWP = (modelMatrix * vec4(transformed, 1.0)).xyz; vWN = normalize(mat3(modelMatrix) * objectNormal);');
    sh.fragmentShader = 'varying vec3 vWP; varying vec3 vWN; uniform float uBump;\n' + NOISE_GLSL + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n' + GROUND_GLSL + '\n diffuseColor.rgb = gc;').replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + BUMP_GLSL);
  };
  mat.customProgramCacheKey = () => 'farLand';
  farLands = new THREE.Mesh(geo, mat); farLands.receiveShadow = false; farLands.castShadow = false; farLands.visible = !G3.war; scene.add(farLands);
  // how deep the sea is round the islands, for the water (1 = open ocean)
  const pad = Math.max(Wt, Ht) * 3, X0 = -pad, Z0 = -pad, SX = Wt + pad * 2, SZ = Ht + pad * 2, step = Math.max(1, Math.max(SX, SZ) / 2048);
  const RX = Math.ceil(SX / step), RZ = Math.ceil(SZ / step), dd = new Uint8Array(RX * RZ).fill(255);
  for (const I of isl) {
    const half = 2.0 * I.r * Math.max(I.ex, 1 / I.ex), i0 = Math.max(0, Math.floor((I.cx - half - X0) / step)), i1 = Math.min(RX - 1, Math.ceil((I.cx + half - X0) / step)), j0 = Math.max(0, Math.floor((I.cz - half - Z0) / step)), j1 = Math.min(RZ - 1, Math.ceil((I.cz + half - Z0) / step));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const h = islandH(I, X0 + (i + 0.5) * step, Z0 + (j + 0.5) * step, true), d = Math.round(clamp(-h / 3.2, 0, 1) * 255), o = j * RX + i; if (d < dd[o]) dd[o] = d; }
  }
  if (farDepthTex) farDepthTex.dispose();
  farDepthTex = new THREE.DataTexture(dd, RX, RZ, THREE.RedFormat); farDepthTex.unpackAlignment = 1; farDepthTex.magFilter = farDepthTex.minFilter = THREE.LinearFilter; farDepthTex.needsUpdate = true;
  if (waterMat) { waterMat.uniforms.uFarDepth.value = farDepthTex; waterMat.uniforms.uFarBox.value.set(X0, Z0, RX * step, RZ * step); }
  G3._far = { n: isl.length, res: [RX, RZ], verts: geo.attributes.position.count };
}
function setupWorld() {
  for (const o of [terrain, water, ...(trees || [])]) if (o) { scene.remove(o); o.geometry.dispose(); }
  Hs = null; Fw = null; _townKey = new Map(); depthTex = null; trees = null; _ovKey = ''; _pix = null; _ownPrev = null;
  R.ovDirty = true; R._ovFull = true; buildTerrain(); _townKey = new Map(G.cities.map(c => [c.y * M.W + c.x, Math.round(townRadius(c) * 4)])); buildWater(); drawTerritory(true); treeDirty = true;
  if (!houses) { buildCityMeshes(); buildUnitMeshes(); buildFieldMeshes(); }
  if (clouds) { scene.remove(clouds); clouds.geometry.dispose(); } buildClouds(); buildFarLands(); grassMask = null; updateGrassMask(); buildGrass();
  G3.world = M; lastCityT = -1e9;
  if (warRoom) { scene.remove(warRoom); warRoom = null; }
  let wr = false; try { wr = localStorage.getItem('genesis.war3d') === '1'; } catch (e) { } setWarRoom(wr);
}
// automatic quality: if frames come too slowly for a few seconds, draw fewer pixels, then softer shadows
let _qT = 0, _qN = 0, _qSum = 0, _qLevel = 0;
function adaptQuality(dt) {
  if (!(dt > 0) || dt > 0.5 || document.hidden) return;
  _qSum += dt; _qN++; _qT += dt; if (_qT < 4) return;
  const avg = _qSum / _qN; _qT = 0; _qSum = 0; _qN = 0;
  if (avg < 1 / 40 || _qLevel >= 3 || G3.gfx === 'high' || G3.gfx === 'ultra') return;
  setQuality(_qLevel + 1);
}
// 0 full; 1 standard resolution; 2 also no grass and lighter trees; 3 also coarse shadows
function setQuality(q) {
  if (G3.gfx === 'low') q = Math.max(q, 4); if (G3.gfx === 'high') q = Math.min(q, 1); if (G3.gfx === 'ultra') q = -1;
  if ((q <= 1) !== (_qLevel <= 1)) { _citySig = ''; _cityT = 0; } // the designer's towns come and go with the quality
  _qLevel = q; G3.quality = q;
  const shadows = q < 4; if (sun.castShadow !== shadows) { sun.castShadow = shadows; } uBump.value = q >= 4 ? 0 : 1; uShipTex.value = q >= 4 ? 0 : 1;
  const dpr = window.devicePixelRatio || 1, pr = q < 0 ? Math.min(2, Math.max(1.5, dpr)) : q >= 1 ? 1 : Math.min(2, dpr);
  if (Math.abs(renderer.getPixelRatio() - pr) > 0.01) { renderer.setPixelRatio(pr); renderer.setSize(window.innerWidth, window.innerHeight); }
  // Ultra: sharper picture (drawn at 1.5x or more and scaled down), finer shadows, thicker grass reaching further
  const ultra = q < 0; if (!!GR.ultra !== ultra && grass) { GR.ultra = ultra; GR.sp = ultra ? 0.085 : 0.11; GR.half = ultra ? 13 : 9.5; buildGrass(); }
  sun.shadow.radius = ultra ? 4 : 3;
  const sm = q < 0 ? 4096 : q >= 3 ? 1024 : 2048; if (sun.shadow.mapSize.x !== sm) { sun.shadow.mapSize.set(sm, sm); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } }
  uLeafDetail.value = q >= 2 ? 0 : 1;
}
G3.setQuality = setQuality;
function frame3d(dt) {
  if (G3.lost) return;
  if (!G3._okT && R.time > 600) { G3._okT = 1; try { localStorage.removeItem('genesis.glLost'); } catch (_) { } } // ten good minutes: full quality next time
  if (!M || !tileR || tileR.length !== M.N) return;
  if (G3.world !== M) setupWorld();
  adaptQuality(dt);
  const now = performance.now(); const P = G3.perf || (G3.perf = {}); const T = (k, f) => { const a = performance.now(); const r = f(); const d = performance.now() - a; const q = P[k] || (P[k] = { n: 0, sum: 0, max: 0, over8: 0 }); q.n++; q.sum += d; if (d > q.max) q.max = d; if (d > 8) q.over8++; return r; };
  if (dirtyBox) { const b = dirtyBox; dirtyBox = null; buildHeights(b); fillTerrain(b[0], b[1], b[2], b[3]); treeDirty = true; _citySig = ''; _fieldMonth = -1; }
  if (R._ovJob || (R.ovDirty && now - (R.ovT || 0) > (R._busy ? 1500 : UI.speed >= 3 ? 650 : 300))) { try { T('gameOverlay', () => buildOverlay(R._busy || UI.speed >= 3 ? 4 : 8)); } catch (e) { console.warn(e); } }
  if (now - lastTerrT > 250) { lastTerrT = now; T('territory', () => drawTerritory()); if (G3._polMs != null) { const q = P.pol || (P.pol = { n: 0, sum: 0, max: 0, over8: 0, boxes: 0 }); q.n++; q.sum += G3._polMs; q.max = Math.max(q.max, G3._polMs); q.boxes = Math.max(q.boxes, G3._polBoxes); if (G3._polMs > 8) q.over8++; G3._polMs = null; } }
  if (treeDirty && now - lastTreeT > 3000) { lastTreeT = now; T('trees', buildTrees); }
  if (now - lastCityT > 900) { const force = lastCityT < 0; lastCityT = now; const rebuilt = T('cities', () => updateCities(force)); if (DN.nt > 0 || DN.fixed != null || !nightLights) updateNightLights(); T('walls', () => updateNationalWalls()); if (rebuilt || fortKey() !== _fortKey) T('forts', updateForts); if ((rebuilt || ((G.month / 3) | 0) !== _fieldMonth) && (force || now - _fieldT > 2500)) { _fieldMonth = (G.month / 3) | 0; _fieldT = now; T('fields', updateFields); } }
  T('units', updateUnits); T('selection', updateSelection);
  waterMat.uniforms.uTime.value = R.time;
  cineFrame(dt); if (G3._spin) G3._spin(dt); warFrame(); dayNight();
  syncCamera();
  updateClouds(dt, G3.zoomT || 0); updateGrass();
  fields.visible = worksM.visible = derricks.visible = (G3.zoomT || 0) > 0.2;
  const sd = tmpV.copy(sun.position).sub(sun.target.position).normalize(); waterMat.uniforms.uSun.value.copy(sd); sky.material.uniforms.uSun.value.copy(sd);
  T('render', () => renderer.render(scene, camera));
  T('labels', updateLabels);
}

// ---------- hook into the game ----------
function glDiag() { // what this browser offers: WebGL2, WebGL1, or nothing, and which graphics chip it reports
  const d = { gl2: false, gl1: false, gpu: '' };
  try { const c = document.createElement('canvas'); const g2 = c.getContext('webgl2'); d.gl2 = !!g2; const g = g2 || document.createElement('canvas').getContext('webgl'); d.gl1 = !!g; if (g) { const x = g.getExtension('WEBGL_debug_renderer_info'); d.gpu = x ? g.getParameter(x.UNMASKED_RENDERER_WEBGL) : g.getParameter(g.RENDERER); } } catch (e) { }
  return d;
}
function glFailBanner(msg) {
  const d = document.createElement('div'); d.id = 'glfail';
  d.style.cssText = 'position:fixed;left:50%;top:64px;transform:translateX(-50%);z-index:50;max-width:620px;background:#1b1612;color:#eee4d2;border:1px solid #a8743a;border-radius:10px;padding:14px 18px;font:14px/1.45 system-ui,sans-serif;box-shadow:0 8px 30px rgba(0,0,0,.5)';
  const g = glDiag();
  const why = g.gl1 && !g.gl2 ? 'This browser offers only the older kind of 3D (WebGL 1), and the game needs WebGL 2. Updating the browser or the graphics driver usually fixes this; Firefox or Edge may also work.'
    : 'This browser is not offering any 3D graphics right now. On a computer without a separate graphics card this is usually a browser setting, not missing hardware: every computer has built-in graphics that can run the game in <b>Low</b> graphics.<br>1. In Chrome, open <code>chrome://settings/system</code> and turn on <b>"Use graphics acceleration when available"</b>, then relaunch.<br>2. If it is still off, open <code>chrome://flags/#ignore-gpu-blocklist</code>, set it to <b>Enabled</b>, and relaunch.<br>3. Or try Edge or Firefox.';
  d.innerHTML = '<b style="color:#ffc46a">The 3D view couldn\'t start, so you are seeing the flat 2D map.</b><br>' + why + '<br><small style="opacity:.7">Details: ' + String(msg).replace(/</g, '&lt;').slice(0, 160) + ' · WebGL2 ' + (g.gl2 ? 'yes' : 'no') + ' · WebGL1 ' + (g.gl1 ? 'yes' : 'no') + (g.gpu ? ' · ' + String(g.gpu).replace(/</g, '&lt;').slice(0, 80) : '') + '</small><br><button style="margin-top:8px;padding:5px 12px;background:#a8743a;color:#fff;border:0;border-radius:6px;cursor:pointer" onclick="location.reload()">Try 3D again</button> <button style="margin-top:8px;padding:5px 12px;background:#3a3028;color:#eee;border:0;border-radius:6px;cursor:pointer" onclick="this.parentNode.remove()">Keep playing in 2D</button>';
  document.body.appendChild(d);
}
G3.enable = function () {
  if (G3.on) return;
  try { const t = document.createElement('canvas').getContext('webgl2'); if (!t) throw new Error('this browser gave no WebGL2 (3D) context'); install(); }
  catch (e) { console.error('3D could not start', e); const cv = document.getElementById('gl3d'); if (cv) cv.remove(); document.addEventListener('DOMContentLoaded', () => glFailBanner(e && e.message || e)); if (document.readyState !== 'loading') glFailBanner(e && e.message || e); return; }
  G3.on = true; if (G3._applyGfx) G3._applyGfx(); try { if (+(localStorage.getItem('genesis.glLost') || 0) > 0 && G3.gfx !== 'high') setQuality(Math.max(_qLevel, 2)); } catch (_) { }
  const origDraw = window.drawWorld;
  window.drawWorld = function (dt) {
    R.time += dt;
    if (typeof drainTerrainQ === 'function') drainTerrainQ(2);
    if (R.fly) { const f = 1 - Math.pow(0.02, dt); R.cam.x += (R.fly.x - R.cam.x) * f; R.cam.y += (R.fly.y - R.cam.y) * f; R.cam.z += (R.fly.z - R.cam.z) * f; if (Math.abs(R.cam.x - R.fly.x) < 0.05 && Math.abs(R.cam.z - R.fly.z) < 0.05) R.fly = null; }
    const c = R.ctx; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, R.cv.width, R.cv.height);
    frame3d(dt);
    // effects, pins and the brush ring are still drawn by the 2D layer, on top of the 3D view
    c.setTransform(R.dpr, 0, 0, R.dpr, 0, 0); const z = R.cam.z;
    R.vis = { x0: -5, y0: -5, x1: M.W + 5, y1: M.H + 5 };
    for (const f of [() => drawFallout(c, z), () => drawCataSign(c, z), () => drawAir(c, z), () => drawParticles(dt), () => drawPins(c, z), () => { drawRivalMarks(c); drawPing(c); }]) { try { f(); } catch (e) { if (!G3._fxErr) { G3._fxErr = 1; console.warn('3D overlay', e); } } }
    if (typeof nuclearWinter === 'function' && nuclearWinter()) { c.fillStyle = 'rgba(110,112,120,0.22)'; c.fillRect(0, 0, R.W, R.H); }
    if (R.brush) { const [sx, sy] = w2s(R.brush.x, R.brush.y), [ex] = w2s(R.brush.x + R.brush.r, R.brush.y); c.strokeStyle = 'rgba(255,255,255,0.85)'; c.lineWidth = 1.5; c.setLineDash([4, 4]); c.beginPath(); c.arc(sx, sy, Math.max(6, Math.abs(ex - sx)), 0, 6.283); c.stroke(); c.setLineDash([]); }
    c.setTransform(1, 0, 0, 1, 0, 0);
  };
  G3.drawWorld2D = origDraw;
  const mz0 = window.minZoom; window.minZoom = () => mz0() * (G3.war ? 0.42 : 1); // in the war room you can step back from the table
  const s2w0 = window.s2w, w2s0 = window.w2s, ready = () => G3.world === M && Hs && camera;
  window.s2w = (sx, sy) => ready() ? pickGround(sx, sy) : s2w0(sx, sy);
  window.w2s = (x, y) => { if (!ready()) return w2s0(x, y); tmpV.set(x, hAt(x, y), y).project(camera); return [(tmpV.x * 0.5 + 0.5) * window.innerWidth, (-tmpV.y * 0.5 + 0.5) * window.innerHeight]; };
  const mark = (x0, y0, x1, y1) => { const b = [x0, y0, x1, y1]; dirtyBox = dirtyBox ? [Math.min(dirtyBox[0], b[0]), Math.min(dirtyBox[1], b[1]), Math.max(dirtyBox[2], b[2]), Math.max(dirtyBox[3], b[3])] : b; };
  for (const name of ['queueTerrain', 'renderTerrain']) { const f = window[name]; if (typeof f === 'function') window[name] = function (x0, y0, x1, y1) { mark(x0, y0, x1, y1); return f.apply(this, arguments); }; }
  document.body.classList.add('mode3d');
};
G3.stats = () => ({ wagons: wagons && wagons.count, folk: folk && folk.count, walls: wallsM && wallsM.count, nwalls: nwallM && nwallM.count, forts: fortBase && fortBase.count, calls: renderer.info.render.calls, tris: renderer.info.render.triangles, houses: houses && houses.count, trees: trees && trees.reduce((s, t) => s + t.count, 0), soldiers: soldiers && soldiers.count });
G3.prof = () => { const t = {}; const time = (k, f) => { const a = performance.now(); f(); t[k] = +(performance.now() - a).toFixed(1); }; time('overlay', () => drawTerritory(true)); time('overlayBuild', () => { R.ovDirty = true; R._ovFull = true; buildOverlay(Infinity); while (R._ovJob) buildOverlay(Infinity); }); time('cities', () => updateCities(true)); time('citySig', () => citySig()); time('compose', () => { _ovKey = ''; drawTerritory(); }); time('fields', updateFields); time('units', updateUnits); time('trees', buildTrees); time('terrain16x16', () => { buildHeights([40, 40, 56, 56]); fillTerrain(40, 40, 56, 56); }); return t; };
G3.grab = (down, sx, sy) => {
  if (!ready3()) return;
  if (!down.g0) { syncCamera(); const r = rayFromScreen(down.x, down.y); if (r.direction.y > -0.05) return; down.g0 = pickGround(down.x, down.y); }
  syncCamera(); const r = rayFromScreen(sx, sy); if (r.direction.y > -0.05) return; // too close to the horizon to grab
  const g = pickGround(sx, sy), lim = 4 + 60 / R.cam.z;
  R.cam.x += clamp(down.g0[0] - g[0], -lim, lim); R.cam.y += clamp(down.g0[1] - g[1], -lim, lim); syncCamera();
};
G3.setView = (y, t) => { yaw = y; tiltAdj = t; }; G3.getYaw = () => yaw;
G3.dbg = () => ({ wards: wards && wards.filter(w => w.visible).length, beam: selBeam && selBeam.visible, prog: renderer.info.programs.length });
