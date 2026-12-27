// 함선의 맞는 몸과 부위 파괴 (fleetwarmap.js · modes/fleetwar.js 가 쓴다)
//  · shipBoxes: 실제 선체 도형을 잘게 나눠 충돌 상자를 만든다 — 보이는 곳만 막히고 빈 곳은 지나간다
//  · shipSpots: 포탑 · 엔진 · 발생기 · 함교 자리를 그 함선 도형의 표면에 붙인다
//  · Holes: 맞은 자리에 실제로 구멍을 낸다 (선체 셰이더가 그 자리를 지우고 가장자리를 그을린다)
import * as THREE from "../vendor/three.module.min.js";

const V3 = THREE.Vector3, clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const NZ = 14, NX = 11, cache = new Map();
// 도형을 위에서 내려다본 칸(z × x)마다 y 의 위아래 끝을 잰다
function cells(geo) {
  const P = geo.attributes.position, I = geo.index, n = I ? I.count : P.count, at = (i) => (I ? I.getX(i) : i);
  geo.computeBoundingBox(); const B = geo.boundingBox, X = Math.max(-B.min.x, B.max.x) + 1e-4, z0 = B.min.z, dz = (B.max.z - z0) / NZ, dx = (2 * X) / NX;
  const lo = new Float32Array(NZ * NX).fill(9), hi = new Float32Array(NZ * NX).fill(-9), a = new V3(), b = new V3(), c = new V3();
  for (let i = 0; i < n; i += 3) {
    a.fromBufferAttribute(P, at(i)); b.fromBufferAttribute(P, at(i + 1)); c.fromBufferAttribute(P, at(i + 2));
    const L = Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)), k = Math.min(40, Math.ceil(L / Math.min(dz, dx) * 2) + 1);
    for (let u = 0; u <= k; u++) for (let v = 0; v <= k - u; v++) {
      const p = u / k, q = v / k, r = 1 - p - q, x = a.x * r + b.x * p + c.x * q, y = a.y * r + b.y * p + c.y * q, z = a.z * r + b.z * p + c.z * q;
      const j = clamp(((z - z0) / dz) | 0, 0, NZ - 1) * NX + clamp(((x + X) / dx) | 0, 0, NX - 1); if (y < lo[j]) lo[j] = y; if (y > hi[j]) hi[j] = y;
    }
  }
  return { lo, hi, X, z0, dz, dx };
}
// 고리처럼 속이 빈 도형: 3D 칸으로 나눠 바깥에서 물을 채워 본다. 물이 닿는 칸은 비어 있으니 지나갈 수 있다.
// 빈 곳이 넉넉한 도형만 상자를 돌려주고(아니면 null), 상자 크기는 실제 면에 맞춰 줄인다
const VC = 0.03;
function hollow(geo) {
  const P = geo.attributes.position, I = geo.index, n = I ? I.count : P.count, at = (i) => (I ? I.getX(i) : i), B = geo.boundingBox, mn = B.min, sz = [0, 0, 0], N = [0, 0, 0], K = ["x", "y", "z"];
  K.forEach((k, i) => { const d = B.max[k] - mn[k] + 1e-5; N[i] = Math.max(1, Math.ceil(d / VC)) + 2; sz[i] = d / (N[i] - 2); });
  const [nx, ny, nz] = N, T = nx * ny * nz, S = new Uint8Array(T), E = new Float32Array(T * 6), id = (i, j, k) => (k * ny + j) * nx + i, a = new V3(), b = new V3(), c = new V3();
  for (let i = 0; i < T; i++) { E[i * 6] = E[i * 6 + 1] = E[i * 6 + 2] = 9; E[i * 6 + 3] = E[i * 6 + 4] = E[i * 6 + 5] = -9; }
  for (let i = 0; i < n; i += 3) {
    a.fromBufferAttribute(P, at(i)); b.fromBufferAttribute(P, at(i + 1)); c.fromBufferAttribute(P, at(i + 2)); const L = Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)), m = Math.min(70, Math.ceil(L / VC * 2.2) + 1);
    for (let u = 0; u <= m; u++) for (let v = 0; v <= m - u; v++) {
      const p = u / m, q = v / m, r = 1 - p - q, x = a.x * r + b.x * p + c.x * q, y = a.y * r + b.y * p + c.y * q, z = a.z * r + b.z * p + c.z * q;
      const t = id(1 + clamp(((x - mn.x) / sz[0]) | 0, 0, nx - 3), 1 + clamp(((y - mn.y) / sz[1]) | 0, 0, ny - 3), 1 + clamp(((z - mn.z) / sz[2]) | 0, 0, nz - 3)), e = t * 6;
      S[t] = 1; if (x < E[e]) E[e] = x; if (y < E[e + 1]) E[e + 1] = y; if (z < E[e + 2]) E[e + 2] = z; if (x > E[e + 3]) E[e + 3] = x; if (y > E[e + 4]) E[e + 4] = y; if (z > E[e + 5]) E[e + 5] = z;
    }
  }
  const W = new Uint8Array(T), Q = [0]; W[0] = 1;   // 바깥에서 채운 물
  while (Q.length) { const t = Q.pop(), i = t % nx, j = ((t / nx) | 0) % ny, k = (t / nx / ny) | 0; for (const [u, v, w] of [[i - 1, j, k], [i + 1, j, k], [i, j - 1, k], [i, j + 1, k], [i, j, k - 1], [i, j, k + 1]]) { if (u < 0 || v < 0 || w < 0 || u >= nx || v >= ny || w >= nz) continue; const q = id(u, v, w); if (!W[q] && !S[q]) { W[q] = 1; Q.push(q); } } }
  let gap = 0, all = 0;   // 위아래가 막혀 있는데 비어 있는 칸의 몫
  for (let k = 1; k < nz - 1; k++) for (let i = 1; i < nx - 1; i++) { let lo = -1, hi = -1; for (let j = 0; j < ny; j++) if (S[id(i, j, k)]) { if (lo < 0) lo = j; hi = j; } if (lo < 0) continue; for (let j = lo; j <= hi; j++) { all++; if (W[id(i, j, k)]) gap++; } }
  if (gap < all * 0.08) return null;
  const used = new Uint8Array(T), out = [], ok = (t) => !W[t] && !used[t];
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    if (!ok(id(i, j, k))) continue; let w = 1, h = 1, d = 1; while (ok(id(i + w, j, k))) w++;
    gh: for (;;) { for (let u = 0; u < w; u++) if (!ok(id(i + u, j + h, k))) break gh; h++; }
    gd: for (;;) { for (let v = 0; v < h; v++) for (let u = 0; u < w; u++) if (!ok(id(i + u, j + v, k + d))) break gd; d++; }
    const l = [9, 9, 9], m = [-9, -9, -9]; for (let q = 0; q < d; q++) for (let v = 0; v < h; v++) for (let u = 0; u < w; u++) { const t = id(i + u, j + v, k + q), o = [i + u, j + v, k + q]; used[t] = 1; for (let x = 0; x < 3; x++) { const c0 = mn[K[x]] + (o[x] - 1) * sz[x]; l[x] = Math.min(l[x], S[t] ? E[t * 6 + x] : c0); m[x] = Math.max(m[x], S[t] ? E[t * 6 + 3 + x] : c0 + sz[x]); } }
    out.push([...l.map((v, x) => (v + m[x]) / 2), ...l.map((v, x) => Math.max(0.004, (m[x] - v) / 2))]);
  }
  return out;
}
// 이웃한 칸의 높이가 비슷하면 한 상자로 묶는다 → [cx, cy, cz, hx, hy, hz] (길이 1 기준)
export function shipBoxes(key, geo) {
  const q = cache.get(key); if (q) return q.box;
  const C = cells(geo), { lo, hi, X, z0, dz, dx } = C, used = new Uint8Array(NZ * NX), out = [], T = 0.02;
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const s = j * NX + i; if (used[s] || hi[s] < lo[s]) continue; let a = lo[s], b = hi[s], w = 1, h = 1;
    const ok = (t) => !used[t] && hi[t] >= lo[t] && Math.abs(lo[t] - a) < T && Math.abs(hi[t] - b) < T;
    while (i + w < NX && ok(s + w)) w++;
    grow: while (j + h < NZ) { for (let k = 0; k < w; k++) if (!ok(s + h * NX + k)) break grow; h++; }
    for (let m = 0; m < h; m++) for (let k = 0; k < w; k++) { const t = s + m * NX + k; used[t] = 1; a = Math.min(a, lo[t]); b = Math.max(b, hi[t]); }
    out.push([-X + (i + w / 2) * dx, (a + b) / 2, z0 + (j + h / 2) * dz, w * dx / 2, Math.max(0.004, (b - a) / 2), h * dz / 2]);
  }
  const box = hollow(geo) || out; cache.set(key, { box, C, spot: {} }); return box;
}
// 부위 자리를 표면으로 옮긴다: 포탑 · 발생기 · 함교는 그 칸의 윗면, 엔진은 맨 뒤
export function shipSpot(key, geo, kind, p) {
  shipBoxes(key, geo); const q = cache.get(key), id = kind + p.join(), S = q.spot; if (S[id]) return S[id];
  const { lo, hi, X, z0, dz, dx } = q.C, col = (x) => clamp(((x + X) / dx) | 0, 0, NX - 1); let [x, y, z] = p;
  if (kind === "eng") { let i = col(x); for (let k = 0; k < NX && k >= 0; k++) { let f = -1; for (let j = 0; j < 4 && f < 0; j++) if (hi[j * NX + i] >= lo[j * NX + i]) f = j; if (f >= 0) { z = z0 + f * dz + 0.02; y = clamp(y, lo[f * NX + i], hi[f * NX + i]); break; } i += i < NX / 2 ? 1 : -1; } }
  else {   // 가까운 채워진 칸
    const j0 = clamp(((z - z0) / dz) | 0, 0, NZ - 1), i0 = col(x); let bd = 99, b = -1;
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const s = j * NX + i; if (hi[s] < lo[s]) continue; const d = Math.hypot((j - j0) * dz, (i - i0) * dx); if (d < bd) { bd = d; b = s; } }
    if (b >= 0) { if (bd > 1e-6) { z = z0 + (((b / NX) | 0) + 0.5) * dz; x = -X + ((b % NX) + 0.5) * dx; } y = hi[b] - (kind === "brg" ? 0.03 : 0.012); }
  }
  return (S[id] = [x, y, z]);
}

// ── 구멍 자리 표: 함선마다 한 줄, 앞 8칸 = 자리(x, y, z, 반지름) · 뒤 8칸 = 달아오른 정도 ──
export const HN = 8, HR = 512;
const data = new Float32Array(HN * 2 * HR * 4), tex = new THREE.DataTexture(data, HN * 2, HR, THREE.RGBAFormat, THREE.FloatType);
tex.minFilter = tex.magFilter = THREE.NearestFilter; tex.needsUpdate = true;
export const holeRow = (id) => 1 + (id % (HR - 1));
export function clearHoles() { data.fill(0); tex.needsUpdate = true; }
export function setHole(id, i, x, y, z, r, heat) { const o = holeRow(id) * HN * 2 * 4 + i * 4; data[o] = x; data[o + 1] = y; data[o + 2] = z; data[o + 3] = r; data[o + HN * 4] = heat; tex.needsUpdate = true; }
const PV = "attribute float aDmg; varying float vDm; varying vec3 vDp;\n", PVB = "#include <begin_vertex>\n  vDm = aDmg; vDp = position;";
const PF = /* glsl */ `uniform highp sampler2D uDm; varying float vDm; varying vec3 vDp;
`;
const CUT = /* glsl */ `
  float dmBurn = 0.0, dmHot = 0.0;
  { int row = int( vDm + 0.5 ); if ( row > 0 ) for ( int i = 0; i < ${HN}; i ++ ) {
    vec4 h = texelFetch( uDm, ivec2( i, row ), 0 ); if ( h.w <= 0.0 ) break;
    vec3 q = vDp - h.xyz; float n = sin( vDp.x * 190.0 + vDp.z * 83.0 ) * 0.5 + sin( vDp.z * 231.0 - vDp.y * 170.0 ) * 0.5 + sin( ( vDp.x + vDp.y ) * 410.0 ) * 0.35;
    float e = length( q ) / h.w + n * 0.13; if ( e < 1.0 ) discard;
    dmBurn = max( dmBurn, 1.0 - smoothstep( 1.0, 2.1, e ) ); dmHot = max( dmHot, ( 1.0 - smoothstep( 1.0, 1.16, e ) ) * texelFetch( uDm, ivec2( i + ${HN}, row ), 0 ).x );
  } }`;
export function holeMat(m, basic) {
  const prev = m.onBeforeCompile, key0 = m.customProgramCacheKey ? m.customProgramCacheKey.call(m) : "";
  m.onBeforeCompile = function (sh, r) {
    if (prev) prev.call(this, sh, r); sh.uniforms.uDm = { value: tex };
    sh.vertexShader = PV + sh.vertexShader.replace("#include <begin_vertex>", PVB);
    sh.fragmentShader = PF + sh.fragmentShader.replace("#include <color_fragment>", "#include <color_fragment>\n" + CUT + "\n  diffuseColor.rgb *= 1.0 - 0.84 * dmBurn;");
    if (!basic) sh.fragmentShader = sh.fragmentShader.replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n  totalEmissiveRadiance = totalEmissiveRadiance * ( 1.0 - dmBurn ) + vec3( 1.0, 0.36, 0.09 ) * dmHot * 0.9;");
  };
  m.customProgramCacheKey = () => key0 + "|hole1"; return m;
}
export function holeAttr(im, n) { const a = new THREE.InstancedBufferAttribute(new Float32Array(n), 1); a.setUsage(THREE.DynamicDrawUsage); im.geometry.setAttribute("aDmg", a); return a; }
// 구멍 안쪽: 휘어진 뼈대와 그을린 판 (반지름 1)
export function gutsGeo() {
  const G = [], R = (i) => { const x = Math.sin(i * 91.7) * 4371.3; return x - Math.floor(x); }, e = new THREE.Euler(), m = new THREE.Matrix4();
  for (let i = 0; i < 13; i++) { const b = new THREE.BoxGeometry(i < 5 ? 1.2 : 0.1 + R(i) * 0.12, i < 5 ? 0.12 : 0.1, 0.7 + R(i + 9) * 1.0); b.applyMatrix4(m.makeRotationFromEuler(e.set((R(i + 2) - 0.5) * 1.6, R(i + 3) * 6.28, (R(i + 4) - 0.5) * 1.6))); b.translate((R(i + 5) - 0.5) * 1.0, (R(i + 6) - 0.5) * 0.8 - 0.25, (R(i + 7) - 0.5) * 1.0); G.push(b.toNonIndexed()); }
  const c = new THREE.IcosahedronGeometry(0.62, 1); c.translate(0, -0.35, 0); G.push(c);
  let n = 0; for (const g of G) n += g.attributes.position.count; const p = new Float32Array(n * 3), q = new Float32Array(n * 3); let o = 0; for (const g of G) { p.set(g.attributes.position.array, o); q.set(g.attributes.normal.array, o); o += g.attributes.position.array.length; g.dispose(); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(p, 3)); g.setAttribute("normal", new THREE.BufferAttribute(q, 3)); return g;
}
