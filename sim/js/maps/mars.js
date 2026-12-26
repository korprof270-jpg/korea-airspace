// 화성 — 행성 하나를 땅 하나로: 점령전 홀로그램 지도와 여섯 지역 맵이 같은 높이 함수(planetH)를 쓴다
//  · 홀로그램(fleetwarmap.js SiegeView)은 planetH 를 격자로 떠서 세우고, 지역 맵은 그 자리(at)를 잘라 560m 창으로 짓는다. 창 밖 먼 산도 같은 땅이라 지도에서 본 봉우리가 그대로 보인다
//  · 서남 붉은 사구 → 서쪽 대협곡 / 남쪽 돔 도시 → 북쪽 극관 빙원 / 동쪽 분화구 채굴장 → 가운데 북동 화산 요새
//  · 수비 배치(guard)는 지역 지형에 맞춘다: 사구 = 전차, 협곡 = 절벽 포탑과 저격 로봇, 돔 도시 = 특수부대, 채굴장 = 중전차와 포격 로봇, 빙원 = 함선, 화산 = 전부
//  · 새 행성은 같은 꼴(PLANET)로 파일 하나를 더하면 된다
import * as THREE from "../../vendor/three.module.min.js";
import { fbm, sm } from "./canyon-terrain.js";
import { boulder, rockArch } from "./canyon-kit.js";
import { Blinkers, beam, dome, octa, ring, trussBridge, shuttle, fuelTank, gasSphere, mast, hedgehog, smoke } from "./outpost-kit.js";
import { dish, dish as bigDish } from "./moon-kit.js";
import { lavaTexture } from "./empire-kit.js";
import { rng } from "../config.js";
import { forts } from "./planetkit.js";

import { glow, P, dim, pick, Space, scatter, tent, sandbags, rails, lattice, polyD, DEG } from "./region/rkit.js";

const PI = Math.PI, hyp = Math.hypot, cl = (v, a, b) => (v < a ? a : v > b ? b : v), lerp = (a, b, k) => a + (b - a) * k;
export const HALF = 1600;   // 행성 지도의 반너비(m)
const AT = { dune: [-1000, 1000], gorge: [-800, -100], dome: [150, 950], pit: [1000, 450], ice: [-450, -1100], vol: [520, -480] };

// ── 행성 전체의 높이 ──
export const gorgeZ = (X) => -100 + 120 * Math.sin((X + 800) * 0.0062) + 34 * Math.sin(X * 0.017 + 0.8);
const CRAT = [[-300, 420, 130, 26], [560, 1150, 170, 34], [-1350, -760, 190, 38], [1330, -180, 150, 30], [-520, 1420, 120, 22], [1200, 1250, 210, 40], [120, 130, 90, 18], [1250, -1150, 180, 34], [470, 420, 70, 14], [-1420, 420, 110, 22], [800, 960, 80, 15], [60, -1330, 100, 20]];
export function planetH(X, Z) {
  let y = (fbm(X * 0.0021 + 9, Z * 0.0021 + 4, 4) - 0.5) * 60 + (fbm(X * 0.011, Z * 0.011, 3) - 0.5) * 9;
  // 작은 분화구
  for (const [cx, cz, r, d] of CRAT) { const q = hyp(X - cx, Z - cz) / r; if (q < 1.7) y += q < 1 ? -d + (d * 1.45) * q * q * q : d * 0.45 * (1 - sm(1, 1.7, q)); }
  // 사구: 바람 받는 쪽은 길고 등 뒤는 가파른 초승달 능선
  { const m = 1 - sm(330, 820, hyp((X - AT.dune[0]) * 0.92, Z - AT.dune[1])); if (m > 0) { const u = (X * 0.82 + Z * 0.57 + 46 * Math.sin(Z * 0.011 - X * 0.004) + 22 * Math.sin(X * 0.019)) / 128, f = u - Math.floor(u), r = f < 0.7 ? sm(0, 0.7, f) : 1 - sm(0.7, 1, f); y = lerp(y, y * 0.25 + r * (17 + 10 * fbm(X * 0.006, Z * 0.006, 2)), m); } }
  // 돔 도시의 너른 들
  { const m = 1 - sm(260, 560, hyp(X - AT.dome[0], Z - AT.dome[1])); y = lerp(y, y * 0.12 - 2, m); }
  // 화산: 넓은 방패꼴 산 + 꼭대기 분지 + 남서로 터진 틈
  { const dx = X - AT.vol[0], dz = Z - AT.vol[1], q = hyp(dx, dz), a = Math.atan2(dz, dx); if (q < 1000) {
    const rib = 1 + 0.09 * Math.sin(a * 9 + q * 0.006) * sm(230, 420, q), cone = 232 * Math.pow(cl(1 - q / 900, 0, 1), 1.35) * rib + (fbm(X * 0.009, Z * 0.009, 3) - 0.5) * 16;
    let da = Math.abs(a - 2.45); if (da > PI) da = 2 * PI - da; const gap = sm(0.42, 0.2, da), rim = sm(178, 214, q);
    const inn = 112 + 3 * fbm(X * 0.02, Z * 0.02, 2), out = Math.max(y * sm(500, 950, q), cone + y * 0.25), brk = 112 - sm(200, 520, q) * 78;
    y = lerp(inn, lerp(out, Math.min(out, brk + (fbm(X * 0.02, Z * 0.02, 2) - 0.5) * 6), gap * (1 - sm(560, 800, q))), rim); } }
  // 대협곡: 서쪽 끝에서 가운데까지. 벽은 층층이 깎였고 남북으로 곁골짜기가 갈라진다
  { const zc = gorgeZ(X), wide = sm(260, -160, X) * (92 + 26 * Math.sin(X * 0.0093)), n = (fbm(X * 0.012 + 3, Z * 0.012, 3) - 0.5) * 46;
    let d = wide > 4 ? Math.abs(Z - zc) + n - wide : 999;
    for (const [bx, s, len] of [[-985, -1, 330], [-600, 1, 280], [-1290, 1, 300], [-250, -1, 260]]) { const t = (Z - zc) * s; if (t > 0) d = Math.min(d, Math.abs(X - bx - 40 * Math.sin(t * 0.013)) + n * 0.7 - 40 * (1 - sm(0, len, t)) + (t > len ? 200 : 0)); }
    if (d < 40) { const k = sm(36, -52, d), st = Math.floor(k * 4) / 4 + sm(0.55, 0.95, (k * 4) % 1) / 4; y = lerp(y, y * 0.25 - 78, st); } }
  // 채굴장: 큰 분화구를 계단식으로 파내려 갔다
  { const q = hyp(X - AT.pit[0], Z - AT.pit[1]) + (fbm(X * 0.01, Z * 0.01, 2) - 0.5) * 18; if (q < 470) { const t = cl((q - 74) / 162, 0, 1) * 5, s = (Math.floor(t) + sm(0.62, 1, t % 1)) / 5, inr = -72 + s * 98; y = q < 236 ? inr : lerp(26, y, sm(236, 440, q)); } }
  // 극관: 층이 진 얼음 고원과 휘어 도는 골
  { const e = Z + (fbm(X * 0.004 + 2, Z * 0.004, 3) - 0.5) * 260, m = sm(-700, -800, e); if (m > 0) { const t = Math.sin((hyp(X + 200, Z + 1900) + 90 * Math.sin(X * 0.0042)) * 0.021), v = sm(0.42, 0.9, t); y = lerp(y, y * 0.3 + 48 + 8 * sm(-900, -930, e) + 9 * sm(-1210, -1240, e) - v * 42, m); } }
  const ed = Math.max(Math.abs(X), Math.abs(Z)); return ed > 1650 ? lerp(y, 6, sm(1650, 2300, ed)) : y;
}
// 땅 색: 붉은 흙 · 어두운 현무암 · 얼음
const C0 = new THREE.Color(), C1 = new THREE.Color(), RAMP = [0x6a3c2a, 0x8f5238, 0xb0704c, 0xc98f66, 0xdcae86].map((c) => new THREE.Color(c));
export function planetCol(X, y, Z, sl) {
  const k = cl((y + 80) / 200, 0, 0.999) * 4, i = k | 0; C0.copy(RAMP[i]).lerp(RAMP[Math.min(4, i + 1)], k - i);
  const n = fbm(X * 0.02 + 5, Z * 0.02, 3); C0.multiplyScalar(0.84 + 0.34 * n);
  const band = 0.5 + 0.5 * Math.sin(y * 0.55 + n * 3); if (sl > 0.12) C0.lerp(C1.setHex(band > 0.5 ? 0x9a5230 : 0x6a3420), sm(0.12, 0.4, sl) * 0.75);
  const v = 1 - sm(330, 760, hyp(X - AT.vol[0], Z - AT.vol[1])); if (v > 0) C0.lerp(C1.setHex(sl > 0.25 ? 0x3a302c : 0x5a4238), v * 0.85);
  const ice = sm(-690, -790, Z + (fbm(X * 0.004 + 2, Z * 0.004, 3) - 0.5) * 260 + (n - 0.5) * 60); if (ice > 0) C0.lerp(C1.setHex(sl > 0.22 ? 0x86b4d2 : n > 0.7 ? 0xdccdc0 : 0xeaf2f8), ice * 0.94);
  return C0.getHex();
}

const ROCK = [0xa85a34, 0x8f4a2a, 0xbc7044, 0x74391f], DARK = 0x2b2622, IRON = 0x4a423e, RUST = 0x7a4128, STEEL = 0x6c6864, EN = 0xff5a34, OUR = 0x62c8ff;
const MD = { real: "desert", road: 0x6e3a24, rtint: "1.04, 0.94, 0.88", rocks: ROCK, env: { sky: { top: 0x8a6a58, horizon: 0xe8b088, bottom: 0xa8663e }, sunDir: [0.55, 0.42, 0.5], sunColor: 0xffdcb4, sun: 3.2, hemi: 0.56, hemiSky: 0xe8c4ac, hemiGround: 0x8a4a2c, cloud: 0.18, cloudLit: 0xf8dcc4, cloudDark: 0xb08068, fog: { color: 0xd8a07a, near: 260, far: 2300 }, exposure: 1.0, horizonGlow: 0x8a4a24 } };
// ── 지역 공통 ── 행성의 높이 · 색 함수와 하늘(D)을 받아 지역 맵을 짓는 함수를 돌려준다
export function landKit(planetH, planetCol, D) {
// 지역 k 의 높이: 행성 땅을 잘라 와 기준 높이를 0 으로 맞추고, 시설 자리는 평평하게 다진다
//  · grade: 길을 고르게 깎고 돋운다(전차가 늘 지나갈 수 있게) · sink/amp: 구름 바다처럼 땅을 낮추고 눌러 둔다 · deck: 그 위에 뜬 갑판 { P: [x, z, 반지름, 높이], B: [[x, z, 높이], [x, z, 높이], 반폭] }
function ground(at, pads, road, rc, O = {}) {
  const [X0, Z0] = at, base = O.base ?? planetH(X0, Z0), amp = O.amp || 1, sink = O.sink || 0, raw = (x, z) => (planetH(X0 + x, Z0 + z) - base) * amp - sink, DK = O.deck, Q = pads.map(([x, z, r, y]) => [x, z, r, y ?? raw(x, z)]);
  const h = (x, z) => { let y = raw(x, z); for (const [px, pz, r, py] of Q) { const d = hyp(x - px, z - pz); if (d < r * 1.45) y = lerp(py, y, sm(r * 0.8, r * 1.45, d)); } if (RY) y = graded(x, z, y); if (DK) { const q = deckAt(DK, x, z); if (q) y = lerp(y, q[1], q[0]); } return y; };
  const RY = O.grade && road ? road.map(([x, z, y]) => { if (y !== undefined) return y; let v = raw(x, z); for (const [px, pz, r, py] of Q) { const d = hyp(x - px, z - pz); if (d < r * 1.1) v = py; } return v; }) : null;
  const graded = (x, z, y) => { let b = 1e9, v = 0; for (let i = 1; i < road.length; i++) { const [ax, az] = road[i - 1], dx = road[i][0] - ax, dz = road[i][1] - az, t = cl(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1), d = hyp(x - ax - dx * t, z - az - dz * t); if (d < b) { b = d; v = lerp(RY[i - 1], RY[i], t); } } return b > 30 ? y : lerp(v, y, sm(8, 30, b)); };
  const T = new THREE.Color(rc || D.road);   // 길: 바퀴 자국으로 다져진 흙길을 땅 색에 칠한다
  return { h, base, far: (x, z) => { const y = raw(x, z); return O.sea !== undefined ? Math.max(y, O.sea - base - 0.4) : y; }, fcol: (x, y, z, s) => (O.sea !== undefined && raw(x, z) < O.sea - base ? O.seaC || 0x1c4a66 : planetCol(X0 + x, (y + sink) / amp + base, Z0 + z, s)), col: (x, y, z, s) => { if (DK) { const q = deckAt(DK, x, z); if (q && q[0] > 0.04) return O.dc || 0x2c3038; } const c = planetCol(X0 + x, (y + sink) / amp + base, Z0 + z, s); if (O.deck || !road || Math.abs(x) > 330 || Math.abs(z) > 330) return c; const d = polyD([road], x, z) + (fbm(x * 0.06, z * 0.06, 2) - 0.5) * 4, k = 1 - sm(4.2, 7.5, d); return k > 0 ? C0.setHex(c).lerp(T, k * (0.55 + 0.3 * sm(1.2, 2.4, Math.abs(d - 2.2)))).getHex() : c; } };
}
// 갑판 안쪽이면 [얼마나 안쪽인지 0..1, 높이]
function deckAt(D, x, z) {
  let k = 0, y = 0; for (const [px, pz, r, py] of D.P) { const q = 1 - sm(r - 6.5, r - 1.5, hyp(x - px, z - pz)); if (q > k) { k = q; y = py; } }
  if (k < 1) for (const [a, b, hw] of D.B) { const dx = b[0] - a[0], dz = b[1] - a[1], t = cl(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1), 0, 1), q = 1 - sm(hw - 3.5, hw + 0.5, hyp(x - a[0] - dx * t, z - a[1] - dz * t)); if (q > k) { k = q; y = lerp(a[2], b[2], t); } }
  return k > 0 ? [k, y] : null;
}
// 창 밖의 땅: 성긴 격자로 행성 전체를 두른다 (충돌 없음)
function beyond(w, at, G) {
  const S = 2500, N = w.quality === "low" ? 90 : 150, E = 548, g = new THREE.PlaneGeometry(S * 2, S * 2, N, N), pos = g.attributes.position, c = new Float32Array(pos.count * 3), I = [], q = (i) => -S + (i / N) * S * 2, col = new THREE.Color();
  g.rotateX(-PI / 2); for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), z = pos.getZ(i), y = G.far(x, z); pos.setY(i, y - (hyp(x, z) < 900 ? 1.4 : 0)); }
  g.computeVertexNormals(); const nn = g.attributes.normal; for (let i = 0; i < pos.count; i++) { col.set(G.fcol(pos.getX(i), pos.getY(i), pos.getZ(i), 1 - nn.getY(i))); c[i * 3] = col.r; c[i * 3 + 1] = col.g; c[i * 3 + 2] = col.b; }
  g.setAttribute("color", new THREE.BufferAttribute(c, 3)); const T = g.index.array; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x0 = q(i), x1 = q(i + 1), z0 = q(j), z1 = q(j + 1); if (x0 > -E && x1 < E && z0 > -E && z1 < E) continue; const k = (j * N + i) * 6; for (let m = 0; m < 6; m++) I.push(T[k + m]); }
  g.setIndex(I); const m = new THREE.MeshLambertMaterial({ vertexColors: true }), M = new THREE.Mesh(g, m); M.frustumCulled = false; M.userData.lod = false; w.scene.add(M); w.disposables.push(g, m);
}
// 지역 하나를 짓는 뼈대: 땅 · 먼 산 · 흩어진 바위 · 상륙 지점
function make(id, at, o) {
  const G = ground(at, o.pads, o.road, o.rc || D.rc, { grade: D.grade, sea: D.sea, seaC: D.seaC, ...(o.g || {}) }), def = {
    id, name: o.name, desc: o.desc, real: o.real || D.real, size: 300, ceiling: o.ceil || 210, seed: o.seed,
    env: { ...D.env, ...(o.env || {}) },
    spawn: { pos: [o.spawn[0], G.h(...o.spawn) + 8, o.spawn[1]], yaw: Math.atan2(-(o.pts[0].x - o.spawn[0]), -(o.pts[0].z - o.spawn[1])) / DEG }, tracks: [], tracking: [], combat: { blue: o.spawn, red: [o.boss.x, o.boss.z], depots: [] }, boss: { pos: [o.boss.x, G.h(o.boss.x, o.boss.z) + 40, o.boss.z] }, height: G.h, ...(o.wet !== undefined ? { wet: o.wet } : {}), ...(o.g && o.g.deck ? { land: (x, z) => (deckAt(o.g.deck, x, z) || [0])[0] > 0.98 } : {}),
    build(w) {
      const saved = w.rand; w.rand = rng(o.seed);
      try {
        w.terrain(G.h, G.col, { flat: o.flat || D.flat || "dirt", flatTint: o.tint || D.tint || "1.02, 1.0, 1.0", rockTint: o.rtint || D.rtint, rockLo: 0.2, rockHi: 0.42, seg: w.quality === "low" ? 200 : 300 }); beyond(w, at, G); if (D.sea !== undefined && !o.dry) w.water(D.sea - G.base, D.seaC || 0x1f5f7a);
        const K = { blink: new Blinkers(w), h: G.h }, sp = new Space([], [], { keep: [...o.pads.map(([x, z, r]) => [x, z, r * 0.95]), [o.spawn[0], o.spawn[1], 34]] });
        (o.pre || (() => {}))(w, K, sp); landing(w, K, ...o.spawn); o.build(w, K, sp); forts(w, K, id, { ...o, _sp: sp }, D);
        const r = w.rand, C = o.rocks || D.rocks; scatter(w, sp, 27, 520, (x, z) => {
          const k = r() * 0.99 + 0.005, y = w.h(x, z), sl = Math.abs(w.h(x + 4, z) - w.h(x - 4, z)) + Math.abs(w.h(x, z + 4) - w.h(x, z - 4)); if (k > (o.few || 1) && k < 0.62 || !sp.free(x, z, 5) || sl > 9 || o.no && o.no(x, z, y) || D.sea !== undefined && y < D.sea - G.base + 1.5 || D.grade && o.road && polyD([o.road], x, z) < 13 || o.g && o.g.deck) return 0;
          if (k < 0.4) { for (let i = 0; i < 3; i++) w.rock(x + (r() - 0.5) * 12, z + (r() - 0.5) * 12, 0.7 + r() * 1.6, pick(w, C)); return 7; }
          if (k < 0.62) { boulder(w, x, y + 1.2, z, 3 + r() * 5, 2.2 + r() * 3.4, 3 + r() * 5, pick(w, C), { ry: r() * 180 }); return 9; }
          return o.fill ? o.fill(w, x, z, y, k, r, sp) || 0 : 0;
        }, { ring: 530 });
      } finally { w.rand = saved; }
    },
  };
  return Object.assign(def, { siege: { at, pts: o.pts, boss: o.boss, line: o.line, say: o.say, road: o.road } });
}
return make;
}
const make = landKit(planetH, planetCol, MD);
// 바람에 깎인 바위 기둥: 위로 갈수록 가늘어지고 층마다 조금씩 어긋난다
export function spire(w, x, z, h, r, C = ROCK) { const y = w.h(x, z) - 1, n = 3 + (h > 20 ? 1 : 0); let px = x, pz = z; for (let i = 0; i < n; i++) { const t = i / n, q = r * (1 - t * 0.62) * (0.9 + w.rand() * 0.25); boulder(w, px, y + h * (t + 0.5 / n), pz, q, (h / n) * 1.25, q * (0.8 + w.rand() * 0.3), C[(i + (x | 0)) & 3] ?? C[0], { ry: w.rand() * 180 }); px += (w.rand() - 0.5) * r * 0.5; pz += (w.rand() - 0.5) * r * 0.5; } }
// 상륙 지점: 우리 강하정과 보급품
export function landing(w, K, x, z) {
  const y = w.h(x, z); octa(w, x, y - 0.6, z, 11, 0.75, 0x5c5a58, { mat: "std:panel" }); w.box(x, y + 0.16, z, 1.1, 0.05, 13, 0x9fb4c0, { mat: "paint", col: false, ao: false }); w.box(x, y + 0.17, z, 6, 0.05, 1.1, 0x9fb4c0, { mat: "paint", col: false, ao: false });
  const a = w.rand() * 6; for (const [d, s] of [[a, 1], [a + 2.2, 0.85]]) { const px = x + Math.cos(d) * 24, pz = z + Math.sin(d) * 24; shuttle(w, px, w.h(px, pz), pz, d * 57, s, { color: 0xb8bec6, color2: 0x7c8794, glow: OUR, engine: 0x8fdcff }); }
  for (let i = 0; i < 5; i++) { const d = a + 3.6 + i * 0.3, px = x + Math.cos(d) * 18, pz = z + Math.sin(d) * 18; w.box(px, w.h(px, pz) - 0.2, pz, 2.6, 1.9, 2, i % 2 ? 0x5c6f7e : 0x8a8f94, { ry: d * 57, mat: "std:panel", tile: 2 }); }
}
// 참호 벽: 콘크리트 토막을 땅 높이에 맞춰 이어 놓고 흙을 덧댄다
export function berm(w, pts, h = 3.4, dc = 0x8a4a2c) {
  for (let i = 1; i < pts.length; i++) { const [ax, az] = pts[i - 1], [bx, bz] = pts[i], L = hyp(bx - ax, bz - az), n = Math.max(1, Math.round(L / 7)), ry = Math.atan2(bx - ax, bz - az) / DEG; for (let k = 0; k < n; k++) { const t = (k + 0.5) / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t, y = w.h(x, z); w.box(x, y - 2, z, 1.5, h + 2, L / n - 0.25, k % 3 ? 0x7c6a5e : 0x8a786a, { ry, mat: "std:concrete", tile: 4 }); w.box(x, y + h, z, 2, 0.4, L / n - 0.1, 0x554a44, { ry, col: false, mat: "std:concrete", tile: 4 }); w.blob(x + Math.cos(ry * DEG) * 2.1, y - 0.6, z - Math.sin(ry * DEG) * 2.1, 2.4, 2.3, L / n * 0.62, dc, { col: false, mat: "std:dirt" }); } }
}
// 콘크리트 벙커: 낮은 몸통 · 비스듬한 지붕 · 총안 · 문
export function bunker(w, x, z, ry, s = 1, c = 0x786a62, dc = 0x8a4a2c) {
  const y = w.h(x, z), S = Math.sin(ry * DEG), Co = Math.cos(ry * DEG), F = (u, v) => [x + Co * u + S * v, z - S * u + Co * v];
  w.box(x, y - 2, z, 13 * s, 5.4 * s + 2, 10 * s, c, { ry, mat: "std:concrete", tile: 4 }); w.box(x, y + 5.4 * s, z, 14.6 * s, 0.9 * s, 11.6 * s, dim(c, 0.72), { ry, mat: "std:concrete", tile: 4 }); w.box(x, y + 6.3 * s, z, 6 * s, 1.6 * s, 5 * s, IRON, { ry, mat: "std:panel", tile: 3 });
  for (const u of [-3.6, 0, 3.6]) { const [a, b] = F(u * s, 5.05 * s); w.box(a, y + 3 * s, b, 2.4 * s, 0.7 * s, 0.14, 0x14100e, { ry, col: false }); } { const [a, b] = F(0, -5.05 * s); w.box(a, y, b, 2.6 * s, 3.2 * s, 0.2, 0x3a322e, { ry, col: false, mat: "std:panel", tile: 2 }); glow(w, a, y + 3.6 * s, b, 1.6 * s, 0.22, 0.24, EN, { ry }); }
  for (const u of [-7.6, 7.6]) { const [a, b] = F(u * s, 0); w.blob(a, y - 0.8, b, 3.2 * s, 3.4 * s, 5.6 * s, dc, { col: false, mat: "std:dirt" }); }
}
// 이동식 발사대 · 창고 줄
export const crates = (w, x, z, n, r = w.rand) => { for (let i = 0; i < n; i++) { const a = x + (i % 3) * 3 + r() * 0.5, b = z + ((i / 3) | 0) * 3 + r() * 0.5; w.box(a, w.h(a, b) - 0.2, b, 2.4, 2 + r(), 2.4, pick(w, [0x6a4a34, 0x57504a, 0x7a5a3a]), { ry: r() * 14, mat: "std:panel", tile: 2 }); } };
export const light = (w, x, z, h = 9) => { const y = w.h(x, z); w.cyl(x, y, z, 0.2, h, DARK); P(w, x, y + h, z, 2.2, 0.6, 0.8, DARK); glow(w, x, y + h - 0.12, z, 1.8, 0.14, 0.6, 0xffc890); };

// ══ 1 · 붉은 사구 ══ 모래 언덕 사이로 전차가 움직인다
const DUNE = make("mars_r1", AT.dune, {
  name: "붉은 사구", desc: "모래 언덕 사이로 전차 부대가 돌아다닌다. 화성 상륙은 여기서 시작한다", seed: 7301,
  road: [[-235, 205], [-150, 150], [-95, 120], [-10, 84], [70, 40], [128, -30], [175, -110], [110, -180], [60, -215]], few: 0.42,
  pads: [[-235, 205, 34], [-95, 120, 40], [70, 40, 46], [175, -110, 46], [60, -215, 50]], spawn: [-235, 205],
  pts: [{ x: -95, z: 120, nm: "관측소", site: "radar", tur: [[-30, 14], [24, 26]], u: ["lighttank", "lighttank", "tank"] }, { x: 70, z: 40, nm: "연료 저장소", site: "fuel", tur: [[-32, -20], [30, 28], [34, -26]], u: ["tank", "tank", "missiletank"] }, { x: 175, z: -110, nm: "전차 집결지", site: "armory", tur: [[-34, 24], [30, -30]], u: ["heavytank", "tank", "tank", "lighttank"] }],
  boss: { hp: 6000, x: 60, z: -215, L: [{ unit: "heavytank", hp: 5.2, scale: 1.9, type: "ground", def: "b_forge", nm: "사구의 공성 기지" }, { bot: "gunship", hp: 5, type: "air", def: "b_manta", nm: "모래바람 거익" }] },
  build(w, K, sp) {
    berm(w, [[-128, 82], [-96, 70], [-62, 84]]); berm(w, [[36, 78], [30, 40], [40, 4]]); berm(w, [[136, -84], [142, -124], [170, -146]]);
    bunker(w, -58, 142, 200); bunker(w, 104, 70, 60); bunker(w, 206, -84, 100, 1.1);
    // 추락해 모래에 묻힌 수송선 (가운데 서쪽)
    { const x = -40, z = -40, y = w.h(x, z); w.pipe(x - 34, y + 4, z + 12, x + 22, y + 9, z - 9, 8.5, 0x7a6e66, { mat: "std:panel", tile: 5 }); w.pipe(x + 22, y + 9, z - 9, x + 38, y + 5, z - 15, 6.6, 0x5a4a42, { mat: "std:panel", tile: 5 });
      for (let i = 0; i < 6; i++) { const t = i / 5; ring(w, lerp(x - 30, x + 18, t), lerp(y + 4.3, y + 8.6, t), lerp(z + 10.5, z - 7.6, t), 8.8, 0.5, 0x4a3a32, { yaw: 69, seg: 18, col: false }); }
      beam(w, [x - 4, y + 9, z + 4], [x + 6, y + 20, z + 34], 2.2, 0x6a5e56, { mat: "std:panel" }); beam(w, [x + 2, y + 5, z - 14], [x - 6, y + 1, z - 40], 2.4, 0x6a5e56, { mat: "std:panel" }); for (let i = 0; i < 9; i++) { const a = x + 40 + w.rand() * 40, b = z - 30 + w.rand() * 34; w.box(a, w.h(a, b) - 0.6, b, 2 + w.rand() * 4, 1.6, 1.4 + w.rand() * 3, 0x5e4c42, { ry: w.rand() * 180, rz: w.rand() * 30, mat: "std:panel", tile: 3 }); } sp.take(x, z, 50); sp.take(x + 55, z - 16, 28); }
    // 태양 전지밭 · 바람 막이 기둥 · 능선 위 깃대
    for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) { const x = -205 + i * 13, z = -150 + j * 15, y = w.h(x, z); w.cyl(x, y - 1, z, 0.3, 4.4, STEEL, { col: false }); w.box(x, y + 3.2, z, 9.5, 0.3, 6, 0x24304a, { rx: 28, mat: "paint" }); } sp.take(-180, -136, 52);
    for (const [x, z] of [[-150, 30], [10, 150], [150, 130], [240, 10], [-20, -170], [140, -250], [-250, -30]]) { mast(w, K, x, w.h(x, z), z, 20 + w.rand() * 10, { light: EN }); }
    for (const [x, z, a] of [[20, 90, 10], [28, 96, 60], [120, -60, 30], [128, -52, 0], [110, -70, 80], [-120, 60, 20], [40, -170, 50], [52, -164, 10], [78, -168, 30]]) hedgehog(w, x, w.h(x, z), z, 1.5, a);
    for (const [x, z, y] of [[-116, 150, 0], [92, 12, 40], [196, -138, 70]]) tent(w, x, z, 12, 7, 4, y, 0x8a5a3c); crates(w, 48, 62, 7); crates(w, 160, -84, 8); for (const [x, z] of [[-72, 98], [96, 58], [150, -96], [204, -120]]) light(w, x, z);
    
  },
});

// ══ 2 · 대협곡 ══ 절벽 위 포탑과 저격 로봇, 골짜기를 건너는 다리
const gz = (x) => gorgeZ(AT.gorge[0] + x) - AT.gorge[1], GF = -74;
const GORGE = (() => { const f = (x, r) => [x, gz(x), r], e = (x, s, d) => [x, gz(x) + s * d];
  return make("mars_r2", AT.gorge, {
    name: "대협곡", desc: "깊이 팔십 미터 골짜기. 절벽 턱마다 포탑과 저격 로봇이 숨어 있다", seed: 7302, ceil: 180,
    line: gz,
    pads: [f(-250, 40), f(-110, 44), f(40, 42), f(185, 46), f(262, 40)], spawn: [-250, gz(-250)],
    pts: [{ x: -110, z: gz(-110), nm: "절벽 포대", site: "flak", tur: [[-40, -118, 1], [18, 122, 1], [30, -20]], u: ["sniperbot", "sniperbot", "aa"], hi: [[-20, -126], [46, 128]] }, { x: 40, z: gz(40), nm: "협곡 다리", site: "bunker", tur: [[-24, 128, 1], [26, -124, 1], [-30, 18], [32, -16]], u: ["sniperbot", "tank", "tank"], hi: [[60, 126]] }, { x: 185, z: gz(185), nm: "갱도 입구", site: "relay", tur: [[-20, -122, 1], [16, 124, 1], [-36, 10]], u: ["sniperbot", "shieldbot", "missiletank"], hi: [[-44, 126]] }],
    boss: { hp: 8000, x: 262, z: gz(262), L: [{ unit: "mech", hp: 1.5, scale: 1.9, type: "ground", def: "b_colossus", nm: "협곡의 거신" }, { bot: "gunship", hp: 5, type: "air", def: "b_manta", nm: "절벽 폭격기" }] },
    build(w, K, sp) {
      // 골짜기를 건너는 철교 둘 + 양끝 초소
      for (const [x, c] of [[14, 0], [-168, 1]]) { const z0 = gz(x) - 122, z1 = gz(x) + 122, y = Math.max(w.h(x, z0), w.h(x, z1)) + 1; trussBridge(w, K, [x, z0], [x, z1], y, { width: 11, height: 9, drop: 24 }); if (!c) { bunker(w, x - 22, z0 - 8, 0); bunker(w, x + 24, z1 + 8, 180); } }
      // 절벽 턱의 포좌: 콘크리트 판과 받침대
      for (const [x, z] of [[-150, -118], [-92, 122], [16, 128], [66, -124], [165, -122], [201, 124]]) { const q = gz(x) + z, y = w.h(x, q); w.box(x, y - 6, q, 15, 6.6, 15, 0x7a5a48, { mat: "std:concrete", tile: 5 }); sandbags(w, x - 7, q - Math.sign(z) * 7, x + 7, q - Math.sign(z) * 7, 0xa87850); sp.take(x, q, 14); }
      rockArch(w, -28, gz(-28) - 60, 4, gz(-4) + 62, GF + 2, 62, 9, 0x9a5230, { n: 15 }); rockArch(w, 120, gz(120) - 58, 128, gz(128) + 56, GF + 2, 54, 8, 0x8f4a2a, { n: 13 });
      for (let i = 0; i < 26; i++) { const x = -290 + i * 23 + w.rand() * 8, s = i % 2 ? 1 : -1, z = gz(x) + s * (50 + w.rand() * 8); if (sp.used(x, z, 2)) continue; spire(w, x, z, 16 + w.rand() * 22, 5 + w.rand() * 3); }
      // 갱도 입구 (동쪽 절벽): 받침틀 · 선로 · 광차
      { const x = 200, z = gz(200) - 62, y = w.h(x, z + 8); for (let i = 0; i < 3; i++) { for (const s of [-1, 1]) w.box(x + s * 8, y - 2, z + i * 5, 1.4, 16, 1.4, RUST, { mat: "std:panel", tile: 2 }); w.box(x, y + 13, z + i * 5, 19, 1.8, 1.8, RUST, { mat: "std:panel", tile: 2 }); } w.box(x, y - 1, z - 3, 16, 15, 1.4, 0x120e0c); glow(w, x, y + 12, z + 11.2, 12, 0.3, 0.2, 0xffa860); rails(w, [[x, z], [x, gz(200)], [120, gz(120)]]); for (const [a, b] of [[x, z + 26], [x, z + 33], [150, gz(150) + 1]]) w.box(a, w.h(a, b) + 0.5, b, 3, 2.4, 4.4, 0x5a4a40, { mat: "std:panel", tile: 2 }); }
      for (const [x, d] of [[-120, 20], [30, -24], [176, 26], [250, -20]]) light(w, x, gz(x) + d, 10); crates(w, -94, gz(-94) - 20, 6); crates(w, 60, gz(60) + 14, 7); for (const [x, z] of [[-60, -140], [90, 150], [240, -150], [-230, 150]]) mast(w, K, x, w.h(x, gz(x) + z), gz(x) + z, 24, { light: EN });
      for (const [x, d] of [[-60, 10], [-52, -8], [96, 12], [104, -10], [226, 14], [222, -16]]) hedgehog(w, x, w.h(x, gz(x) + d), gz(x) + d, 1.6, x);
    },
    fill: (w, x, z, y, k, r) => { if (k < 0.8) { for (let i = 0; i < 2; i++) spire(w, x + (r() - 0.5) * 12, z + (r() - 0.5) * 12, 8 + r() * 14, 3 + r() * 2.6); return 10; } return 0; }, no: (x, z) => Math.abs(z - gz(x)) < 64,
  }); })();

// ══ 3 · 돔 도시 ══ 버려진 도시. 돔과 골목 사이에 특수부대가 숨었다
const DOMES = [[-40, 40, 30], [38, -6, 22], [-10, -70, 20], [110, 60, 26], [150, -40, 20], [70, -120, 24], [-120, -30, 22], [-150, 80, 18], [200, 90, 18], [-70, -150, 24], [10, 130, 22], [170, -150, 22]];
const DOME = make("mars_r3", AT.dome, {
  name: "돔 도시", desc: "사람이 살던 도시다. 방패 로봇과 저격 로봇이 돔 사이에 숨어 있다", seed: 7303,
  road: [[-255, 190], [-170, 130], [-95, 88], [-10, 88], [62, 56], [70, 10], [66, -50], [112, -92], [50, -160], [0, -205]], rc: 0x6a5a52, few: 0.6,
  pads: [[-255, 190, 34], [30, 0, 235, 0], [-90, 110, 40, 0]], spawn: [-255, 190],
  pts: [{ x: -95, z: 88, nm: "온실 구역", site: "bunker", tur: [[-26, -22], [28, 22]], u: ["shieldbot", "aa", "sniperbot"] }, { x: 62, z: 56, nm: "중앙 광장", site: "relay", tur: [[-24, -28], [30, 24], [28, -26]], u: ["shieldbot", "shieldbot", "sniperbot", "mortarbot"] }, { x: 112, z: -92, nm: "발전소", site: "power", tur: [[-32, 22], [36, 18], [-30, -26]], u: ["shieldbot", "aa", "mortarbot", "sniperbot"] }],
  boss: { hp: 7000, x: 0, z: -205, L: [{ unit: "destroyer", hp: 2.2, type: "ship", def: "b_halo", nm: "도시 위의 원반" }, { unit: "mech", hp: 1.3, scale: 1.7, type: "ground", def: "b_colossus", nm: "광장의 거신" }] },
  build(w, K, sp) {
    for (const [x, z, r] of DOMES) {
      const y = w.h(x, z); w.cyl(x, y - 1, z, r + 1.6, 3.2, 0x8d847c, { mat: "std:concrete", tile: 5 }); w.cyl(x, y + 2.2, z, r + 1.9, 0.7, 0x5a5450, { col: false, mat: "std:panel", tile: 4 }); dome(w, x, y + 2.4, z, r, 0xb8dce4, { mat: "glass", sy: 0.82 });
      for (let i = 0; i < 8; i++) { const a = (i / 8) * PI * 2; let p = null; for (let k = 0; k <= 5; k++) { const t = (k / 5) * PI / 2, q = [x + Math.cos(a) * Math.cos(t) * r, y + 2.4 + Math.sin(t) * r * 0.82, z + Math.sin(a) * Math.cos(t) * r]; if (p) beam(w, p, q, 0.34, 0xe0ddd8, { col: false }); p = q; } }
      ring(w, x, y + 2.4 + r * 0.82 * 0.55, z, r * 0.835, 0.24, 0xe0ddd8, { pitch: 90, col: false, seg: 32 }); octa(w, x, y + 2 + r * 0.82, z, 2.4, 1.4, 0x6a6460, { col: false });
      const n = 3 + ((r / 6) | 0); for (let i = 0; i < n; i++) { const a = w.rand() * 6.28, d = w.rand() * r * 0.55, h = 5 + w.rand() * r * 0.4; w.box(x + Math.cos(a) * d, y + 2, z + Math.sin(a) * d, 5 + w.rand() * 3, h, 5 + w.rand() * 3, pick(w, [0xc8beb4, 0xa89a90, 0x8a9a92]), { ry: w.rand() * 90, col: false, mat: "std:panel", tile: 3 }); } for (let i = 0; i < 6; i++) { const a = i * 1.05, d = r * 0.7; w.blob(x + Math.cos(a) * d, y + 3.6, z + Math.sin(a) * d, 2.2, 1.8, 2.2, 0x5a7a44, { col: false, mat: "foliage" }); }
      sp.take(x, z, r + 6);
    }
    // 돔을 잇는 통로
    for (const [a, b] of [[0, 1], [0, 2], [1, 3], [1, 2], [2, 5], [3, 4], [4, 11], [0, 6], [6, 9], [0, 10], [6, 7], [3, 8], [5, 11]]) { const [ax, az, ar] = DOMES[a], [bx, bz, br] = DOMES[b], L = hyp(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L, p = [ax + ux * (ar + 1), az + uz * (ar + 1)], q = [bx - ux * (br + 1), bz - uz * (br + 1)]; w.pipe(p[0], 5.6, p[1], q[0], 5.6, q[1], 2.5, 0xd8d2ca, { mat: "std:panel", tile: 4 }); for (let d = 6; d < L - ar - br; d += 12) { const x = p[0] + ux * d, z = p[1] + uz * d; w.box(x, w.h(x, z) - 1, z, 1.2, 5, 3, 0x7a726c, { ry: Math.atan2(ux, uz) / DEG + 90, mat: "std:concrete", tile: 3, col: false }); } }
    // 높은 건물 · 안테나 · 착륙판
    for (const [x, z, h, s] of [[70, 34, 46, 12], [86, 92, 34, 11], [-78, -76, 40, 12], [28, -52, 30, 10], [186, 20, 44, 12], [-108, 142, 26, 11], [130, -188, 36, 12], [-20, 176, 24, 12], [220, -90, 38, 11], [-176, -90, 32, 11]]) { const y = w.h(x, z); w.box(x, y - 1, z, s, h, s, 0xc0b4a8, { mat: "paint" }); for (const f of [0.1, 0.32, 0.66, 0.9]) w.box(x, y + h * f, z, s + 0.5, 0.5, s + 0.5, 0x8c8078, { col: false, mat: "paint" }); w.box(x, y + h * 0.55, z, s + 1.6, 1.4, s + 1.6, 0x6a605a, { col: false, mat: "paint" }); w.box(x, y + h - 1, z, s * 0.6, 5, s * 0.6, 0x7a706a, { mat: "std:panel", tile: 3 }); for (const f of [0.22, 0.42, 0.78]) for (const sd of [-1, 1]) { P(w, x + sd * (s / 2 + 0.05), y + h * f, z, 0.1, 2, s * 0.7, w.rand() < 0.4 ? 0xffc27a : 0x2a3036, w.rand() < 0.4 ? { mat: "glow" } : {}); P(w, x, y + h * f, z + sd * (s / 2 + 0.05), s * 0.7, 2, 0.1, 0x2a3036); } K.blink.add(x, y + h + 5, z, EN, 0.5, (x + z) & 1); sp.take(x, z, s); }
    bigDish(w, 236, w.h(236, -20), -20, 11, 40, 30); dish(w, -190, w.h(-190, 10), 10, 8, 200, 36);
    for (const [x, z, a] of [[-60, 100, 0], [-118, 60, 90], [40, 84, 30], [86, 26, 100], [140, -70, 0], [82, -70, 60], [-30, -180, 10], [30, -176, 80]]) { const S = Math.sin(a * DEG) * 6, C = Math.cos(a * DEG) * 6; sandbags(w, x - S, z - C, x + S, z + C, 0xa08468); } crates(w, -84, 116, 6); crates(w, 96, 12, 6); crates(w, 150, -110, 8);
     for (const [x, z] of [[-130, 104], [-52, 92], [24, 74], [70, -20], [84, -70], [60, -150]]) light(w, x, z);
  },
});

// ══ 4 · 분화구 채굴장 ══ 계단식 구덩이. 중전차와 포격 로봇
const PIT = (() => { const pr = (a, r) => [Math.cos(a) * r, Math.sin(a) * r], A = pr(2.45, 205), B = pr(0.5, 150), C = pr(-1.9, 108);
  return make("mars_r4", AT.pit, {
    name: "분화구 채굴장", desc: "계단처럼 파 내려간 구덩이다. 중전차가 비탈길을 막고 포격 로봇이 바닥에서 쏘아 올린다", seed: 7304,
    road: [[-262, 214], ...Array.from({ length: 47 }, (_, i) => pr(2.45 - i / 46 * 7.6, lerp(232, 62, i / 46)))],
    pads: [[-262, 214, 34], [A[0], A[1], 36], [B[0], B[1], 34], [C[0], C[1], 34], [0, 0, 70]], spawn: [-262, 214],
    pts: [{ x: A[0], z: A[1], nm: "분쇄장", site: "mine", tur: [[-24, -24], [26, 14]], u: ["heavytank", "tank", "mortarbot"] }, { x: B[0], z: B[1], nm: "비탈 초소", site: "bunker", tur: [[-22, 22], [18, -26], [26, 20]], u: ["heavytank", "mortarbot", "mortarbot"] }, { x: C[0], z: C[1], nm: "정제소", site: "fuel", tur: [[-28, 10], [24, 24], [26, -20]], u: ["heavytank", "heavytank", "mortarbot", "aa"] }],
    boss: { hp: 10000, x: 0, z: 0, L: [{ unit: "mech", hp: 1.7, scale: 2.1, type: "ground", def: "n_walker", nm: "걸어다니는 채굴기" }, { unit: "heavytank", hp: 5, scale: 1.8, type: "ground", def: "b_forge", nm: "광산의 공성 기지" }] },
    build(w, K, sp) {
      // 거대 굴착기: 긴 팔 끝의 바퀴 삽 (북쪽 둔덕)
      { const [x, z] = pr(1.45, 165), y = w.h(x, z), O = 0x9a5a28; for (const s of [-1, 1]) w.box(x + s * 9, y - 1.5, z, 7, 5.5, 26, 0x34302c, { mat: "std:panel", tile: 4 }); w.cyl(x, y + 3.6, z, 9, 3, IRON, { mat: "std:panel", tile: 4 }); w.box(x, y + 6.6, z + 3, 15, 13, 18, O, { mat: "std:panel", tile: 5 }); w.box(x + 5, y + 19, z - 2, 5, 5, 7, 0x4a4440, { mat: "std:panel", tile: 3 }); P(w, x + 5, y + 21, z - 5.6, 4.2, 2, 0.12, 0xffc27a, { mat: "glow" });
        const T = [x, y + 13, z - 6], E = [x, y + 9, z - 62]; for (const s of [-1, 1]) { beam(w, [x + s * 3, T[1], T[2]], [x + s * 2, E[1], E[2]], 1.3, O); beam(w, [x + s * 3, T[1] + 6, T[2]], [x + s * 2, E[1] + 3.4, E[2]], 0.8, O); for (let i = 0; i < 7; i++) { const t = i / 7, u = (i + 1) / 7; beam(w, [x + s * 3, lerp(T[1], E[1], t), lerp(T[2], E[2], t)], [x + s * 3, lerp(T[1] + 6, E[1] + 3.4, u), lerp(T[2], E[2], u)], 0.4, 0xb87038, { col: false }); } } beam(w, [x, y + 34, z + 4], [E[0], E[1] + 3, E[2]], 0.35, 0x201c1a, { col: false }); beam(w, [x, y + 19, z + 4], [x, y + 34, z + 4], 1.6, O); beam(w, [x, y + 34, z + 4], [x, y + 14, z + 40], 0.35, 0x201c1a, { col: false }); beam(w, [x, y + 14, z + 10], [x, y + 13, z + 42], 1.6, O); w.box(x, y + 8, z + 42, 11, 8, 9, 0x4a4440, { mat: "std:panel", tile: 4 });
        ring(w, E[0] + 1, E[1], E[2] - 2, 10, 1.5, O, { yaw: 90, seg: 28 }); ring(w, E[0] + 1, E[1], E[2] - 2, 6, 0.6, 0xb87038, { yaw: 90, seg: 24, col: false }); for (let i = 0; i < 10; i++) { const a = (i / 10) * PI * 2; w.box(E[0] + 1, E[1] + Math.sin(a) * 11.4 - 1.4, E[2] - 2 + Math.cos(a) * 11.4, 3.4, 2.8, 3, 0x3a3430, { rx: a * 57, col: false, mat: "std:panel", tile: 2 }); beam(w, [E[0] + 1, E[1], E[2] - 2], [E[0] + 1, E[1] + Math.sin(a) * 10, E[2] - 2 + Math.cos(a) * 10], 0.4, 0xb87038, { col: false }); } K.blink.add(x, y + 35, z + 4, EN, 0.6, 0); sp.take(x, z - 20, 50); }
      // 컨베이어 둘: 바닥에서 테두리로
      for (const [a, r0, r1] of [[-0.35, 74, 236], [3.6, 78, 232]]) { const [x0, z0] = pr(a, r0), [x1, z1] = pr(a, r1), y0 = w.h(x0, z0) + 5, y1 = w.h(x1, z1) + 13; beam(w, [x0, y0, z0], [x1, y1, z1], 3.4, 0x4e4642, { mat: "std:panel" }); beam(w, [x0, y0 + 2, z0], [x1, y1 + 2, z1], 2.2, 0x8a4a2c, { col: false }); for (let i = 1; i < 7; i++) { const t = i / 7, x = lerp(x0, x1, t), z = lerp(z0, z1, t), g = w.h(x, z), y = lerp(y0, y1, t); if (y - g > 3) lattice(w, x, g - 1, z, y - g, 2.6, RUST); } w.box(x1, w.h(x1, z1) - 1, z1, 14, 22, 14, 0x6a4a38, { mat: "std:corrug", tile: 3 }); w.cone(x1 + Math.cos(a) * 22, w.h(x1 + Math.cos(a) * 22, z1 + Math.sin(a) * 22) - 2, z1 + Math.sin(a) * 22, 15, 11, 0x7a3c22, { mat: "std:dirt" }); }
      for (const [a, r, h] of [[-1.75, 142, 14], [-1.62, 146, 18], [-1.5, 142, 14]]) { const [x, z] = pr(a, r); fuelTank(w, K, x, w.h(x, z) - 1, z, 6, h, 0x6a5448); } { const [x, z] = pr(-2.2, 146); gasSphere(w, K, x, w.h(x, z), z, 7); }
      for (let i = 0; i < 7; i++) { const [x, z] = pr(0.2 + i * 0.83, 46 + (i % 3) * 5), y = w.h(x, z); w.cone(x, y - 1, z, 6 + i % 3 * 2, 5 + i % 2 * 3, 0x8a4426, { mat: "std:dirt" }); sp.take(x, z, 9); }
      for (const [a, r] of [[2.2, 250], [0.9, 172], [-0.8, 196], [-2.7, 184], [3.1, 128], [0.1, 104]]) { const [x, z] = pr(a, r); light(w, x, z, 14); } for (const [a, r] of [[2.62, 172], [0.72, 128], [-1.7, 84]]) { const [x, z] = pr(a, r); crates(w, x, z, 7); } for (const [a, r] of [[2.75, 226], [2.7, 238], [0.25, 172], [0.3, 184], [-2.2, 118], [-2.25, 128]]) { const [x, z] = pr(a, r); hedgehog(w, x, w.h(x, z), z, 1.7, a * 40); }
      smoke(w, [[...(() => { const [x, z] = pr(-1.9, 128); return [x, w.h(x, z) + 14, z]; })(), 5, 60, 6, 0x5a3a2c]]);
    }, no: (x, z) => hyp(x, z) < 245 && hyp(x, z) > 60,
  }); })();

// ══ 5 · 극관 빙원 ══ 얼음에 묶인 조선소. 함선이 떠서 지킨다
const ICE = make("mars_r5", AT.ice, {
  name: "극관 빙원", desc: "얼음에 묶인 조선소다. 갓 지은 함선들이 떠올라 지킨다", seed: 7305, real: "snow", rocks: [0xb8ccd8, 0xd4e2ea, 0x9ab4c4, 0x8a6a58],
  env: { sky: { top: 0x7a86a0, horizon: 0xe6d2c4, bottom: 0xb8c4d0 }, sunColor: 0xffeede, sun: 2.7, hemi: 0.68, hemiSky: 0xd4def0, hemiGround: 0x9aa8b8, fog: { color: 0xd8ccc8, near: 240, far: 2200 }, horizonGlow: 0x7a6a64, cloudLit: 0xf6eee8, cloudDark: 0x98a0b0 },
  road: [[-240, 225], [-105, 110], [-20, 70], [60, 40], [120, -10], [190, -90], [110, -160], [40, -205]], g: { grade: 1 }, rc: 0x9a8f88, tint: "1.0, 1.04, 1.1", rtint: "0.92, 1.05, 1.2", few: 0.7,
  pads: [[-240, 225, 34], [-105, 110, 42], [60, 30, 62], [190, -90, 42], [40, -205, 50]], spawn: [-240, 225],
  pts: [{ x: -105, z: 110, nm: "통신 기지", site: "relay", tur: [[-28, 20], [28, -24]], u: ["frigate", "aa", "aa"] }, { x: 60, z: 30, nm: "조선 도크", site: "dock", tur: [[-44, 26], [42, 36], [44, -30]], u: ["frigate", "destroyer", "missiletank"] }, { x: 190, z: -90, nm: "빙하 발전소", site: "power", tur: [[-30, -24], [30, 24], [-34, 20]], u: ["destroyer", "frigate", "sniperbot"] }],
  boss: { hp: 9500, x: 40, z: -205, L: [{ unit: "cruiser", hp: 2, type: "ship", def: "b_hive", nm: "빙원의 모함 둥지" }, { unit: "destroyer", hp: 2.2, type: "ship", def: "b_halo", nm: "얼음 위의 원반" }] },
  build(w, K, sp) {
    // 도크: 짓다 만 함선과 받침틀
    { const x = 60, z = -26, y = w.h(x, z); for (let i = 0; i < 5; i++) { const q = z - 44 + i * 18; for (const s of [-1, 1]) { w.box(x + s * 21, w.h(x + s * 21, q) - 2, q, 2.4, 36, 2.4, 0x5a5854, { mat: "std:panel", tile: 3 }); beam(w, [x + s * 21, y + 14, q], [x + s * 12, y + 34, q], 0.7, 0x7a746c, { col: false }); } w.box(x, y + 34, q, 46, 2.6, 2.6, 0x6a645e, { mat: "std:panel", tile: 3 }); } for (const s of [-1, 1]) w.box(x + s * 21, y + 34, z - 8, 2, 1.6, 78, 0x8a5a30, { col: false, mat: "std:panel", tile: 3 });
      for (let i = 0; i < 9; i++) { const q = z - 42 + i * 8.4, r = 9 - Math.abs(i - 3.4) * 0.9; ring(w, x, y + 15, q, r, 0.7, 0x8a4a30, { yaw: 0, seg: 16, col: false }); if (i < 5) w.pipe(x, y + 15, q, x, y + 15, q + 8.6, r * 0.96, i % 2 ? 0x6a5a52 : 0x584a44, { mat: "std:panel", tile: 4 }); } w.pipe(x, y + 15, z - 42, x, y + 15, z + 28, 1.8, 0x3a3634); w.box(x, y + 24, z - 22, 7, 7, 10, 0x5e524c, { mat: "std:panel", tile: 3 }); sp.take(x, z, 60); }
    // 얼음 첨탑 · 갈라진 판
    for (let i = 0; i < 44; i++) { const a = w.rand() * 6.28, d = 90 + w.rand() * 330, x = Math.cos(a) * d, z = Math.sin(a) * d; if (sp.used(x, z, 6) || hyp(x + 150, z - 160) < 60) continue; const y = w.h(x, z), h = 7 + w.rand() * 22, s = 1.6 + w.rand() * 3; for (let k = 0; k < 3; k++) w.cone(x + (w.rand() - 0.5) * s * 2.4, y - 1.5, z + (w.rand() - 0.5) * s * 2.4, s * (1 - k * 0.25), h * (1 - k * 0.3), pick(w, [0xb4dcf0, 0xe4f4fc, 0x8cc4e0]), { rx: (w.rand() - 0.5) * 16, col: k === 0, mat: "std:rock" }); sp.take(x, z, s * 2 + 3); }
    // 시추탑 · 접시 · 저장고
    for (const [x, z, h] of [[-160, -60, 40], [140, 150, 44], [-40, -130, 36], [250, 20, 40]]) { const y = w.h(x, z); lattice(w, x, y - 1, z, h, 6, 0x8a8078); octa(w, x, y - 1, z, 8, 3, 0x6a645e, { mat: "std:panel" }); w.box(x + 12, y - 1, z, 9, 6, 7, 0x7c5a44, { mat: "std:corrug", tile: 2 }); K.blink.add(x, y + h, z, EN, 0.5, x & 1); sp.take(x, z, 20); }
    bigDish(w, -150, w.h(-150, 96), 96, 13, 130, 28); bigDish(w, -64, w.h(-64, 146), 146, 9, 210, 34, { ph: 8 }); for (const [x, z] of [[212, -132], [226, -118], [240, -132]]) fuelTank(w, K, x, w.h(x, z) - 1, z, 6, 13, 0x8d9aa4);
    bunker(w, -136, 142, 150, 1, 0x9aa4ac, 0xd4e0e6); bunker(w, 104, 74, 220, 1, 0x9aa4ac, 0xd4e0e6); bunker(w, 160, -66, 60, 1, 0x9aa4ac, 0xd4e0e6); berm(w, [[14, 74], [2, 50], [4, 20]], 3.4, 0xd4e0e6); berm(w, [[150, -118], [160, -134], [184, -136]], 3.4, 0xd4e0e6);
    for (const [x, z] of [[-86, 84], [20, 66], [100, -4], [164, -100], [216, -66], [10, -180]]) light(w, x, z, 11); crates(w, 20, 48, 9); crates(w, -120, 78, 6); 
  },
});

// ══ 6 · 화산 요새 ══ 화구 안 본거지
const VOL = (() => { const at = (a, r) => [Math.cos(a) * r, Math.sin(a) * r], g = 2.45, S = at(g, 285), A = at(g, 188), B = at(g + 1.9, 128), D = at(g - 1.9, 128);
  return make("mars_r6", AT.vol, {
    name: "화산 요새", desc: "화구 안에 들어앉은 본거지다. 남서쪽 틈이 하나뿐인 길이고 온 부대가 모여 있다", seed: 7306, real: "volcanic", ceil: 230, rocks: [0x3a2c28, 0x4a3630, 0x2a2220, 0x5a3a2c],
    env: { sky: { top: 0x3c2a2a, horizon: 0xc06a42, bottom: 0x5a2c1e }, sunDir: [0.6, 0.34, 0.4], sunColor: 0xffb888, sun: 2.7, hemi: 0.95, hemiSky: 0xe8b49c, hemiGround: 0x8a5040, fog: { color: 0x8a4a34, near: 240, far: 2100 }, exposure: 1.22, horizonGlow: 0xa04a20, cloudLit: 0xb87a60, cloudDark: 0x4a2e2a },
    road: [S, at(g, 236), A, at(g, 130), at(g, 84)], rc: 0x2c211e, dirt: 0x4a3028,
    pads: [[S[0], S[1], 32], [A[0], A[1], 38], [B[0], B[1], 36, 0], [D[0], D[1], 36, 0], [0, 0, 92, 0]], spawn: S,
    pts: [{ x: A[0], z: A[1], nm: "틈새 관문", site: "flak", tur: [[-34, -30], [32, 34], [-14, 30]], u: ["heavytank", "shieldbot", "sniperbot", "tank"] }, { x: B[0], z: B[1], nm: "서쪽 포대", site: "power", tur: [[-26, 22], [28, -20], [30, 22]], u: ["mortarbot", "mortarbot", "missiletank", "frigate"] }, { x: D[0], z: D[1], nm: "동쪽 포대", site: "armory", tur: [[-28, -22], [28, 20], [24, -28]], u: ["heavytank", "sniperbot", "aa", "destroyer"] }],
    boss: { hp: 14000, x: 0, z: 0, fort: 1, rot: g, L: [{ unit: "titan", hp: 1.05, scale: 4.6, type: "ground", def: "lord_g", nm: "화산의 군주" }, { unit: "cruiser", hp: 2, type: "ship", def: "b_hive", nm: "화구의 모함 둥지" }, { bot: "gunship", hp: 5.5, type: "air", def: "b_manta", nm: "재구름 거익" }] },
    build(w, K, sp) {
      // 용암 못과 흐르는 줄기: 굳은 껍질 무늬, 밝기는 일정
      const tx = lavaTexture().clone(); tx.needsUpdate = true; tx.repeat.set(0.05, 0.05); const m = new THREE.MeshBasicMaterial({ map: tx, color: new THREE.Color(1.5, 1.2, 1.05) }); w.disposables.push(m, tx); w.updaters.push((dt) => { tx.offset.y += dt * 0.004; });
      const sheet = (P2, wd) => { const v = [], u = [], ix = []; P2.forEach(([x, z], i) => { const a = P2[Math.max(0, i - 1)], b = P2[Math.min(P2.length - 1, i + 1)], L = hyp(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / L, nz = (b[0] - a[0]) / L; for (const s of [-1, 1]) { const px = x + nx * wd * s, pz = z + nz * wd * s; v.push(px, w.h(x, z) + 0.5, pz); u.push(px, pz); } if (i) { const k = i * 2; ix.push(k - 2, k - 1, k, k, k - 1, k + 1); } }); const q = new THREE.BufferGeometry(); q.setAttribute("position", new THREE.Float32BufferAttribute(v, 3)); q.setAttribute("uv", new THREE.Float32BufferAttribute(u, 2)); q.setIndex(ix); q.computeVertexNormals(); const M = new THREE.Mesh(q, m); M.material.side = THREE.DoubleSide; M.userData.lod = false; w.scene.add(M); w.disposables.push(q); };
      for (const [a0, a1, r] of [[g + 0.62, g + 1.35, 150], [g - 1.35, g - 0.62, 150], [g + 2.5, g + 3.8, 146]]) { const L = []; for (let i = 0; i <= 16; i++) { const a = lerp(a0, a1, i / 16); L.push(at(a, r + 5 * Math.sin(i * 0.9))); } sheet(L, 12); for (let i = 0; i <= 16; i += 2) for (const s of [-1, 1]) { const [x, z] = at(lerp(a0, a1, i / 16), r + s * 15); w.rock(x, z, 2 + w.rand() * 1.6, 0x2a2220); } }
      // 화구 벽의 검은 탑들 · 배관
      for (let i = 0; i < 9; i++) { const a = g + 0.75 + i * 0.6, [x, z] = at(a, 172), y = w.h(x, z), h = 34 + (i % 3) * 14; w.box(x, y - 8, z, 13, h + 8, 13, 0x1c1a1c, { ry: a * -57, mat: "std:panel", tile: 6 }); w.box(x, y + h, z, 9, 7, 9, 0x2a2628, { ry: a * -57, mat: "std:panel", tile: 4 }); for (const s of [-1, 1]) { const [bx, bz] = at(a + s * 0.022, 165.2); P(w, bx, y + h * 0.35, bz, 0.5, h * 0.5, 0.5, 0xff5a2a, { mat: "glow" }); } K.blink.add(x, y + h + 8, z, EN, 0.6, i & 1); sp.take(x, z, 14); }
      for (let i = 0; i < 5; i++) { const a = g + 1 + i * 0.95, [x0, z0] = at(a, 165), [x1, z1] = at(a, 92); w.pipe(x0, w.h(x0, z0) + 9, z0, x1, w.h(x1, z1) + 6, z1, 1.5, 0x4a3a34, { mat: "std:panel", tile: 3 }); for (const t of [0.25, 0.6, 0.9]) { const x = lerp(x0, x1, t), z = lerp(z0, z1, t); w.box(x, w.h(x, z) - 1, z, 1.8, 8, 1.8, 0x3a322e, { col: false }); } }
      // 틈새 길의 방벽 · 장애물
      for (const s of [-1, 1]) { berm(w, [at(g + s * 0.1, 236), at(g + s * 0.2, 226), at(g + s * 0.3, 214)], 5, 0x4a3028); const [x, z] = at(g + s * 0.27, 200); bunker(w, x, z, (g + PI / 2) * -57, 1.15, 0x4a403c, 0x4a3028); } for (let i = 0; i < 9; i++) { const [x, z] = at(g + (i % 3 - 1) * 0.09, 250 + ((i / 3) | 0) * 9); hedgehog(w, x, w.h(x, z), z, 1.9, i * 37); }
      for (const [a, r] of [[g + 0.16, 160], [g - 0.16, 160], [g + 1.6, 100], [g - 1.6, 100], [g + 2.3, 118], [g - 2.3, 118]]) light(w, ...at(a, r), 13); crates(w, ...at(g + 2.05, 112), 7); crates(w, ...at(g - 2.05, 112), 7); smoke(w, [[...(() => { const [x, z] = at(g + 3.1, 190); return [x, w.h(x, z), z]; })(), 14, 170, 9, 0x2a2220], [...(() => { const [x, z] = at(g - 1, 185); return [x, w.h(x, z), z]; })(), 9, 120, 7, 0x342826]]);
      
    }, no: (x, z) => hyp(x, z) < 190,
  }); })();

export const MARS_MAPS = [DUNE, GORGE, DOME, PIT, ICE, VOL];
// ── 점령전 행성 자료 ── need: 먼저 얻어야 하는 지역(하나라도) · fx: 얻으면 생기는 이점
export const PLANET = {
  p: 3, base: [-1370, 380], half: HALF, h: planetH, sea: 0x3a1206, ramp: [[0.05, 0.014, 0.008], [0.42, 0.13, 0.05], [0.98, 0.5, 0.26]], line: [0.95, 0.42, 0.2],
  ice: (X, Z) => sm(-690, -790, Z + (fbm(X * 0.004 + 2, Z * 0.004, 3) - 0.5) * 260), dark: (X, Z) => 1 - sm(300, 700, hyp(X - AT.vol[0], Z - AT.vol[1])),
  R: [
    { k: "tank", need: [], force: "전차 부대", fx: "상륙 거점. 여기서부터 길이 갈라진다" },
    { k: "gun", need: [0], force: "절벽 포대 · 저격 로봇", fx: "요새의 포탑이 줄어든다" },
    { k: "city", need: [0], force: "특수부대 · 방패 로봇", fx: "아군 병력이 조금 회복된다" },
    { k: "mine", need: [2], force: "중전차 · 포격 로봇", fx: "요새로 가는 전차가 줄어든다" },
    { k: "ship", need: [1], force: "함선 전대", fx: "적 함대가 증원을 오지 못한다" },
    { k: "fort", need: [3, 4], force: "모든 부대", fx: "이곳을 무너뜨리면 화성을 얻는다" },
  ].map((r, i) => ({ ...r, map: MARS_MAPS[i].id, nm: MARS_MAPS[i].name, d: MARS_MAPS[i].desc, at: Object.values(AT)[i], from: [MARS_MAPS[i].spawn.pos[0], MARS_MAPS[i].spawn.pos[2]], pts: MARS_MAPS[i].siege.pts, boss: MARS_MAPS[i].siege.boss })),
};
