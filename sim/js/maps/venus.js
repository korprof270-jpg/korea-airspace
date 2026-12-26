// 금성 — 납빛 평원 · 팬케이크 언덕 · 용암 강 · 황산 호수 · 구름 선착장 · 맥스웰 고원. 땅 하나(venusH)를 전장 지도와 여섯 지역 맵이 함께 쓴다
//  · 짓는 틀은 화성(mars.js landKit)과 같다: 지역 맵은 그 자리를 잘라 560m 창으로 짓고, 창 밖도 같은 땅이 이어진다
import * as THREE from "../../vendor/three.module.min.js";
import { fbm, sm } from "./canyon-terrain.js";
import { boulder } from "./canyon-kit.js";
import { beam, octa, ring, trussBridge, fuelTank, gasSphere, mast, hedgehog, smoke } from "./outpost-kit.js";
import { dish } from "./moon-kit.js";
import { lavaTexture } from "./empire-kit.js";
import { landKit, spire, berm, bunker, crates, light } from "./mars.js";
import { glow, P, tent, sandbags, lattice } from "./region/rkit.js";

const PI = Math.PI, hyp = Math.hypot, cl = (v, a, b) => (v < a ? a : v > b ? b : v), lerp = (a, b, k) => a + (b - a) * k, DEG = PI / 180, EN = 0xff5a34, RUST = 0x7a4a28, IRON = 0x4a4238;
const AT = { plain: [-1060, 700], cake: [-520, -260], lava: [60, 960], acid: [940, 420], dock: [-420, -1080], max: [560, -620] };
// ── 땅 ──
const CAKE = [[-150, 40, 74, 40], [10, 130, 82, 33], [40, -30, 70, 50], [175, -120, 88, 42], [-70, -190, 66, 30], [205, 95, 64, 27]];   // 언덕 [x, z, 반지름, 높이] (지역 자리 기준)
export const lavaZ = (X) => 960 + 118 * Math.sin((X - 60) * 0.0088 + 0.5) + 30 * Math.sin((X - 60) * 0.023);
const LW = (X) => 44 + 12 * Math.sin(X * 0.013), MESA = [-420, -1080];
const lakeQ = (X, Z) => hyp((X - 960) / 1.12, Z - 400) + (fbm(X * 0.011 + 4, Z * 0.011, 3) - 0.5) * 90;
export function venusH(X, Z) {
  let y = (fbm(X * 0.0019 + 31, Z * 0.0019 + 12, 4) - 0.5) * 62 + (fbm(X * 0.012 + 5, Z * 0.012, 3) - 0.5) * 9;
  // 주름진 평원: 낮고 긴 등줄기가 비스듬히 이어진다
  { const m = 1 - sm(300, 800, hyp(X - AT.plain[0], Z - AT.plain[1])); if (m > 0) { const u = Math.abs(Math.sin((X * 0.55 - Z * 0.84 + 60 * Math.sin((X * 0.84 + Z * 0.55) * 0.0085)) * 0.0165)), v = Math.pow(1 - u, 3); y = lerp(y, y * 0.18 + 15 * v + (fbm(X * 0.02, Z * 0.02, 3) - 0.5) * 5, m); } }
  // 둥근 용암 고리 (코로나) 둘
  for (const [cx, cz, r, h] of [[-1180, -520, 250, 60], [1230, 1130, 230, 54], [1240, -1180, 200, 48]]) { const q = hyp(X - cx, Z - cz); if (q < r * 1.9) y += h * Math.exp(-(((q - r) / (r * 0.2)) ** 2)) - h * 0.5 * (1 - sm(0, r * 0.9, q)) + h * 0.4 * Math.exp(-(((q - r * 1.4) / (r * 0.12)) ** 2)); }
  // 팬케이크 언덕: 옆은 가파르고 위는 판판하다
  { const m = 1 - sm(260, 460, hyp(X - AT.cake[0], Z - AT.cake[1])); y = lerp(y, y * 0.25 - 4, m); for (const [cx, cz, r, h] of CAKE) { const a = Math.atan2(Z - AT.cake[1] - cz, X - AT.cake[0] - cx), q = hyp(X - AT.cake[0] - cx, Z - AT.cake[1] - cz) + 3.4 * Math.sin(a * 5 + cx) + 2 * Math.sin(a * 11); if (q < r + 10) y = Math.max(y, lerp(y, h + 2.4 * Math.cos(q / r * 2.2), sm(r + 7, r - 9, q))); } }
  // 용암 강: 둑이 솟고 바닥은 낮다. 가운데에 섬이 셋
  { const d = Math.abs(Z - lavaZ(X)), w = LW(X), e = sm(1500, 900, Math.abs(X)); if (d < 420 && e > 0) { const f = sm(w + 26, w - 8, d), bank = 13 * Math.exp(-(((d - w - 34) / 24) ** 2)); y = lerp(y, lerp(y * lerp(1, 0.3, sm(400, 160, d)) + bank, -26, f), e); } }
  // 황산 호수
  { const q = lakeQ(X, Z); if (q < 420) { y = lerp(-20, lerp(3, y, sm(290, 420, q)), sm(180, 232, q)); } }
  // 구름 선착장: 절벽으로 끊긴 높은 상
  { const dx = X - MESA[0], dz = Z - MESA[1], a = Math.atan2(dz, dx), q = hyp(dx * 0.86, dz * 1.06) + 26 * Math.sin(a * 3 + 1) + 12 * Math.sin(a * 7) + (fbm(X * 0.014, Z * 0.014, 3) - 0.5) * 40; if (q < 480) { const k = sm(352, 292, q), st = k < 0.5 ? 0.42 * sm(0, 0.36, k) : 0.42 + 0.58 * sm(0.62, 1, k); y = lerp(y, 104 + (fbm(X * 0.013, Z * 0.013, 2) - 0.5) * 7, st); } }
  // 맥스웰 고원: 넓은 산 위의 판판한 분지, 둘레에 톱니 능선, 서남쪽으로 골짜기 하나
  { const dx = X - AT.max[0], dz = Z - AT.max[1], q = hyp(dx, dz), a = Math.atan2(dz, dx); if (q < 900) { const teeth = Math.abs(Math.sin(a * 8 + q * 0.012)) * 38 + Math.abs(fbm(X * 0.011 + 3, Z * 0.011, 4) - 0.5) * 130; const up = 170 * Math.pow(cl(1 - (q - 200) / 660, 0, 1), 1.25), rid = teeth * sm(170, 240, q) * sm(620, 380, q); let da = Math.abs(a - 2.3); if (da > PI) da = 2 * PI - da; const gap = sm(0.36, 0.17, da) * (1 - sm(540, 780, q)), top = 150 + 3 * fbm(X * 0.02, Z * 0.02, 2), out = Math.max(y * sm(420, 880, q), up + rid + y * 0.2), path = 150 - 118 * sm(190, 640, q) + (fbm(X * 0.02, Z * 0.02, 2) - 0.5) * 5; y = lerp(top, lerp(out, Math.min(out, path), gap), sm(168, 206, q)); } }
  const ed = Math.max(Math.abs(X), Math.abs(Z)); return ed > 1650 ? lerp(y, 4, sm(1650, 2300, ed)) : y;
}
const C0 = new THREE.Color(), C1 = new THREE.Color(), RAMP = [0x4a3826, 0x755836, 0x9a7446, 0xb8935c, 0xd8bc84].map((c) => new THREE.Color(c));
export function venusCol(X, y, Z, sl) {
  const k = cl((y + 60) / 250, 0, 0.999) * 4, i = k | 0; C0.copy(RAMP[i]).lerp(RAMP[Math.min(4, i + 1)], k - i); const n = fbm(X * 0.02 + 5, Z * 0.02 + 3, 3); C0.multiplyScalar(0.8 + 0.38 * n);
  if (sl > 0.12) C0.lerp(C1.setHex(0.5 + 0.5 * Math.sin(y * 0.6 + n * 3) > 0.5 ? 0x7a5a38 : 0x4e3a28), sm(0.12, 0.4, sl) * 0.75);
  const d = Math.abs(Z - lavaZ(X)) - LW(X); if (d < 60 && Math.abs(X) < 1300) C0.lerp(C1.setHex(0x2e2620), sm(60, 6, d) * 0.85);
  const q = lakeQ(X, Z); if (q < 300) C0.lerp(C1.setHex(n > 0.5 ? 0xc8b040 : 0x8a8a3a), sm(300, 205, q) * 0.7);
  if (y > 150) C0.lerp(C1.setHex(0xd8d0c0), sm(150, 205, y) * (sl < 0.35 ? 0.75 : 0.25)); return C0.getHex();
}
const ROCKS = [0x8a6a42, 0x6e5434, 0xa8844e, 0x584430];
const make = landKit(venusH, venusCol, { real: "desert", road: 0x4a3622, rtint: "1.02, 0.96, 0.84", tint: "1.04, 1.0, 0.9", rocks: ROCKS, env: { sky: { top: 0x9a6a2c, horizon: 0xf2c878, bottom: 0xa87838 }, sunDir: [0.5, 0.5, 0.45], sunColor: 0xffe2a8, sun: 2.9, hemi: 0.7, hemiSky: 0xf0d49a, hemiGround: 0x8a6434, cloud: 0.55, cloudLit: 0xf8dc9c, cloudDark: 0xb88a48, fog: { color: 0xe0b468, near: 230, far: 1900 }, exposure: 1.0, horizonGlow: 0x9a6a24 } });
const DC = 0x7a5a38;
// 용암처럼 밝기가 일정한 얇은 판: 꺾은선을 따라 너비 wd 로 깐다
function sheet(w, L, wd, y, c) {
  let m = w._lvm; if (!m) { const tx = lavaTexture().clone(); tx.needsUpdate = true; tx.repeat.set(0.04, 0.04); m = w._lvm = new THREE.MeshBasicMaterial({ map: tx, color: new THREE.Color(...(c || [1.4, 1.1, 0.95])), side: THREE.DoubleSide }); w.disposables.push(m, tx); w.updaters.push((dt) => { tx.offset.y += dt * 0.006; }); }
  const v = [], u = [], ix = []; L.forEach(([x, z, k = 1], i) => { const a = L[Math.max(0, i - 1)], b = L[Math.min(L.length - 1, i + 1)], l = hyp(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l; for (const s of [-1, 1]) { const px = x + nx * wd * k * s, pz = z + nz * wd * k * s; v.push(px, y, pz); u.push(px, pz); } if (i) { const q = i * 2; ix.push(q - 2, q - 1, q, q, q - 1, q + 1); } });
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(u, 2)); g.setIndex(ix); g.computeVertexNormals(); const M = new THREE.Mesh(g, m); M.userData.lod = false; w.scene.add(M); w.disposables.push(g);
}
// 냉각탑: 허리가 잘록한 콘크리트 탑
function cooler(w, x, z, r, h, c = 0x9a8a70) { const y = w.h(x, z); for (let i = 0; i < 6; i++) { const a = i / 6, q = r * (1 - 0.36 * Math.sin((a + 0.08) * PI * 0.62)), y0 = y - 1 + h * a; w.cyl(x, y0, z, q, h / 6 + 0.1, i % 2 ? c : 0x8a7a62, { mat: "std:concrete", tile: 5, seg: 20 }); } w.cyl(x, y + h - 1.2, z, r * 0.74, 1.4, 0x4a4238, { col: false, mat: "std:panel", tile: 4 }); for (let i = 0; i < 8; i++) { const a = i * PI / 4; w.box(x + Math.cos(a) * r * 1.04, y - 1, z + Math.sin(a) * r * 1.04, 1.2, 7, 1.2, 0x6a5c48, { ry: -a / DEG, col: false, mat: "std:concrete", tile: 3 }); } }

// ══ 1 · 납빛 평원 ══
const PLAIN = make("venus_r1", AT.plain, {
  name: "납빛 평원", desc: "주름진 들판이다. 낮은 등줄기 뒤에 전차가 숨어 있다", seed: 7401, few: 0.5,
  say: ["들판이 넓어 보여도 등줄기마다 전차가 붙어 있어. 옆으로 돌아서 들어가.", "여긴 공기가 무겁습니다. 멀리 있는 적은 흐리게 보여요."],
  road: [[-240, 200], [-160, 140], [-104, 96], [-30, 60], [52, 52], [120, 10], [160, -84], [110, -160], [40, -212]],
  pads: [[-240, 200, 34], [-104, 96, 40], [56, 50, 44], [160, -84, 44], [36, -212, 52]], spawn: [-240, 200],
  pts: [{ x: -104, z: 96, nm: "연료 집하장", site: "fuel", tur: [[-30, 18], [26, 24]], u: ["lighttank", "lighttank", "tank"] }, { x: 56, z: 50, nm: "냉각탑", site: "power", tur: [[-34, 16], [32, 26], [26, -30]], u: ["tank", "tank", "missiletank"] }, { x: 160, z: -84, nm: "전차 차고", site: "armory", tur: [[-32, 26], [32, -26]], u: ["heavytank", "tank", "lighttank", "tank"] }],
  boss: { hp: 6000, x: 36, z: -212, L: [{ unit: "heavytank", hp: 5.2, scale: 1.9, type: "ground", def: "b_forge", nm: "평원의 공성 기지" }, { bot: "gunship", hp: 5, type: "air", def: "n_wing", nm: "잿빛 폭격기" }] },
  build(w, K, sp) {
    for (const [x, z, r, h] of [[4, 104, 17, 40], [44, 116, 15, 35], [84, 104, 17, 40]]) { cooler(w, x, z, r, h); sp.take(x, z, r + 6); } smoke(w, [[4, w.h(4, 104) + 40, 104, 9, 80, 6, 0xb09a78], [84, w.h(84, 104) + 40, 104, 9, 80, 6, 0xb09a78]]);
    // 무너진 냉각탑과 배관
    { const x = -40, z = -60, y = w.h(x, z); w.pipe(x - 26, y + 8, z + 8, x + 20, y + 6, z - 12, 13, 0x8a7a62, { mat: "std:concrete", tile: 5 }); ring(w, x + 21, y + 6, z - 12.4, 13.4, 1.1, 0x6a5c48, { yaw: 66, seg: 24, col: false }); for (let i = 0; i < 12; i++) { const a = x + 28 + w.rand() * 34, b = z - 34 + w.rand() * 40; w.box(a, w.h(a, b) - 0.7, b, 3 + w.rand() * 5, 2, 2 + w.rand() * 3, 0x857660, { ry: w.rand() * 180, rz: w.rand() * 30, mat: "std:concrete", tile: 3 }); } sp.take(x, z, 38); sp.take(x + 45, z - 14, 24); }
    for (const L of [[[-150, 60], [-60, 10], [10, 0], [90, 80]], [[180, -40], [240, 40], [260, 160]], [[-104, 120], [-60, 180], [40, 220]]]) for (let i = 1; i < L.length; i++) { const [ax, az] = L[i - 1], [bx, bz] = L[i], n = Math.ceil(hyp(bx - ax, bz - az) / 22); for (let k = 0; k < n; k++) { const f = (q) => [lerp(ax, bx, q), lerp(az, bz, q)], a = f(k / n), b = f((k + 1) / n), ya = w.h(...a) + 4, yb = w.h(...b) + 4; w.pipe(a[0], ya, a[1], b[0], yb, b[1], 1.5, 0x8a6a42, { mat: "std:panel", tile: 3 }); w.box(a[0], ya - 6, a[1], 1.6, 5, 2.8, IRON, { col: false, mat: "std:concrete", tile: 3 }); } }
    berm(w, [[-140, 66], [-108, 54], [-76, 64]], 3.4, DC); berm(w, [[18, 84], [14, 48], [24, 16]], 3.4, DC); berm(w, [[118, -62], [126, -104], [156, -124]], 3.4, DC); bunker(w, -68, 122, 200, 1, 0x80705a, DC); bunker(w, 92, 78, 60, 1, 0x80705a, DC); bunker(w, 196, -62, 100, 1.1, 0x80705a, DC);
    for (const [x, z] of [[-150, 10], [150, 130], [240, -20], [-30, -190], [140, -240], [-250, -40]]) mast(w, K, x, w.h(x, z), z, 20 + w.rand() * 10, { light: EN }); for (const [x, z, a] of [[8, 66, 10], [2, 74, 60], [108, -34, 30], [116, -26, 0], [98, -44, 80], [40, -168, 50], [54, -162, 10], [78, -166, 30]]) hedgehog(w, x, w.h(x, z), z, 1.6, a);
    for (const [x, z, y] of [[-126, 126, 0], [184, -112, 70]]) tent(w, x, z, 12, 7, 4, y, 0x7a6238); crates(w, 34, 72, 7); crates(w, 148, -60, 8); for (const [x, z] of [[-80, 74], [82, 68], [136, -70], [190, -100]]) light(w, x, z);
  },
});

// ══ 2 · 팬케이크 언덕 ══ 판판한 언덕 위에서 내려다본다
const cakeTop = (i, a = 0, d = 0) => [CAKE[i][0] + Math.cos(a) * d, CAKE[i][1] + Math.sin(a) * d];
const CAKES = make("venus_r2", AT.cake, {
  name: "팬케이크 언덕", desc: "꼭대기가 판판한 언덕마다 포대가 앉았다. 아래 골목은 저격 로봇이 지킨다", seed: 7402, few: 0.62, ceil: 200,
  say: ["언덕 위 포탑부터 떨어뜨려. 밑으로만 다니면 계속 맞아.", "언덕 옆면에 바짝 붙으면 위에서 못 쏩니다."],
  road: [[-250, 190], [-190, 140], [-76, 86], [-62, 20], [-50, -80], [30, -110], [96, -70], [116, 20], [110, 60]],
  pads: [[-250, 190, 34], [-72, 78, 30], [-30, -112, 38], [112, -14, 38], [110, 190, 52]], spawn: [-250, 190],
  pts: [{ x: -72, z: 78, nm: "골목 초소", site: "bunker", tur: [[...[-150 + 72 + 30, 40 - 78 + 30], 1], [10 + 72 - 50, 130 - 78 - 20, 1], [-26, 22]], u: ["sniperbot", "sniperbot", "lighttank"] }, { x: -30, z: -112, nm: "언덕 포대", site: "flak", tur: [[40 + 30 - 36, -30 + 112 - 34, 1], [-70 + 30 + 20, -190 + 112 + 26, 1], [34, -20]], u: ["sniperbot", "tank", "aa"] }, { x: 112, z: -14, nm: "신호 기지", site: "relay", tur: [[175 - 112 - 24, -120 + 14 + 52, 1], [205 - 112 - 34, 95 + 14 - 22, 1], [-30, 24]], u: ["shieldbot", "sniperbot", "missiletank"] }],
  boss: { hp: 8000, x: 110, z: 190, L: [{ unit: "mech", hp: 1.5, scale: 1.9, type: "ground", def: "n_tripod", nm: "언덕의 세발 포격기" }, { bot: "gunship", hp: 5, type: "air", def: "b_manta", nm: "누런 폭격기" }] },
  build(w, K, sp) {
    // 언덕 사이 철교와 꼭대기 시설
    for (const [a, b] of [[0, 1], [1, 2], [2, 3], [2, 4], [3, 5]]) { const A = CAKE[a], B = CAKE[b], l = hyp(B[0] - A[0], B[1] - A[1]), ux = (B[0] - A[0]) / l, uz = (B[1] - A[1]) / l, p = [A[0] + ux * (A[2] - 12), A[1] + uz * (A[2] - 12)], q = [B[0] - ux * (B[2] - 12), B[1] - uz * (B[2] - 12)]; if (hyp(q[0] - p[0], q[1] - p[1]) > 16) trussBridge(w, K, p, q, Math.max(w.h(...p), w.h(...q)) + 1, { width: 8, height: 7, drop: 18 }); }
    CAKE.forEach(([x, z, r], i) => { const y = w.h(x, z); if (i % 2) { dish(w, x, y, z, 10, 40 + i * 60, 32, { ph: 7 }); } else { octa(w, x, y - 0.6, z, 9, 5, 0x6a5a44, { mat: "std:panel" }); octa(w, x, y + 4, z, 6, 4, IRON, { mat: "std:panel" }); mast(w, K, x, y + 8, z, 24, { light: EN }); } for (let k = 0; k < 5; k++) { const a = k * 1.257 + i, d = r - 16, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d; if (k % 2) { sandbags(w, px - Math.sin(a) * 6, pz + Math.cos(a) * 6, px + Math.sin(a) * 6, pz - Math.cos(a) * 6, 0x9a7e50); } else crates(w, px, pz, 3); } });
    for (let i = 0; i < 34; i++) { const c = CAKE[i % 6], a = i * 2.4, d = c[2] + 12 + w.rand() * 10, x = c[0] + Math.cos(a) * d, z = c[1] + Math.sin(a) * d; if (sp.used(x, z, 4)) continue; boulder(w, x, w.h(x, z) + 1, z, 3 + w.rand() * 4, 3 + w.rand() * 4, 3 + w.rand() * 4, ROCKS[i & 3], { ry: w.rand() * 180 }); sp.take(x, z, 6); }
    bunker(w, -104, 112, 150, 1, 0x80705a, DC); bunker(w, 8, -138, 20, 1, 0x80705a, DC); bunker(w, 82, 26, 240, 1, 0x80705a, DC); berm(w, [[-52, 52], [-40, 46], [-24, 56]], 3.4, DC); berm(w, [[132, 26], [146, 14], [150, -4]], 3.4, DC); for (const [x, z] of [[-90, 58], [-8, -92], [92, -40], [126, 14], [90, 168], [132, 176]]) light(w, x, z, 10); crates(w, -56, 98, 6); crates(w, 128, -34, 7); for (const [x, z, a] of [[-58, 6, 0], [-50, -14, 40], [56, -100, 10], [70, -94, 70], [104, 74, 20], [92, 90, 50]]) hedgehog(w, x, w.h(x, z), z, 1.6, a);
  }, no: (x, z, y) => y > 18,
});

// ══ 3 · 용암 강 ══ 둑과 다리, 강가의 제련소
const lz = (x) => lavaZ(AT.lava[0] + x) - AT.lava[1], LY = -21 - (() => venusH(...AT.lava))();
const LAVA = make("venus_r3", AT.lava, {
  name: "용암 강", desc: "쇳물 같은 강이 제련소를 먹여 살린다. 다리마다 중전차가 막고 있다", seed: 7403, real: "volcanic", few: 0.55, rocks: [0x3a3028, 0x4a3c30, 0x2c2620, 0x5e4830], rc: 0x342a20,
  env: { sky: { top: 0x6a4424, horizon: 0xe09a50, bottom: 0x7a4822 }, sun: 2.6, hemi: 0.85, fog: { color: 0xb87c42, near: 220, far: 1900 }, exposure: 1.1 },
  say: ["다리 위에 중전차가 버티고 있어. 강 위로 날면 뒤를 잡을 수 있어.", "용암 위는 뜨겁습니다. 너무 낮게 가지 마세요."],
  road: [[-252, lz(-252) + 120], [-170, lz(-170) + 104], [-96, lz(-96) + 92], [-22, lz(-22) + 88], [-10, lz(-10)], [0, lz(0) - 90], [86, lz(86) - 96], [150, lz(150) - 92], [156, lz(156)], [170, lz(170) + 96], [236, lz(236) + 110]],
  pads: [[-252, lz(-252) + 120, 34], [-96, lz(-96) + 96, 36], [30, lz(30) - 104, 40], [170, lz(170) + 104, 40], [30, lz(30) - 236, 54]], spawn: [-252, lz(-252) + 120],
  pts: [{ x: -96, z: lz(-96) + 96, nm: "강둑 초소", site: "bunker", tur: [[-28, 18], [28, 22]], u: ["tank", "mortarbot", "tank"] }, { x: 170, z: lz(170) + 104, nm: "쇳물 부두", site: "mine", tur: [[-30, 20], [30, 18], [26, -24]], u: ["heavytank", "mortarbot", "missiletank"] }, { x: 30, z: lz(30) - 104, nm: "제련소", site: "power", tur: [[-34, 14], [34, 18], [-24, -28]], u: ["heavytank", "heavytank", "mortarbot", "aa"] }],
  boss: { hp: 9000, x: 30, z: lz(30) - 236, L: [{ unit: "mech", hp: 1.6, scale: 2, type: "ground", def: "n_scorpion", nm: "용암 강의 전갈" }, { unit: "heavytank", hp: 5, scale: 1.8, type: "ground", def: "b_forge", nm: "제련소의 공성 기지" }] },
  build(w, K, sp) {
    const L = []; for (let x = -560; x <= 560; x += 14) L.push([x, lz(x), (LW(AT.lava[0] + x) + 10) / 50]); sheet(w, L, 50, LY);
    for (const x of [-10, 156]) { const a = [x, lz(x) - 76], b = [x + 2, lz(x) + 76], y = Math.max(w.h(...a), w.h(...b)) + 1.2; trussBridge(w, K, a, b, y, { width: 13, height: 9, drop: 26 }); for (const s of [-1, 1]) sp.take(x, lz(x) + s * 66, 18); }
    // 강가의 검은 돌기둥 (주상절리)
    for (let i = 0; i < 150; i++) { const x = -330 + w.rand() * 660, s = i % 2 ? 1 : -1, d = LW(AT.lava[0] + x) + 14 + w.rand() * 14, z = lz(x) + s * d; if (sp.used(x, z, 2) || Math.abs(x + 10) < 20 || Math.abs(x - 156) < 20) continue; const h = 5 + w.rand() * 15, y = w.h(x, z); for (let k = 0; k < 3; k++) w.cyl(x + Math.cos(k * 2.1) * 1.9, y - 4, z + Math.sin(k * 2.1) * 1.9, 1.9, h + 4 - k * 2.4, [0x35302c, 0x413830, 0x2a2622][k], { seg: 6, col: k === 0, mat: "std:rock", tile: 4 }); }
    // 제련소: 용광로 셋 · 굴뚝 · 쇳물 도랑
    { const x0 = 30, z0 = lz(30) - 160; for (const [dx, h] of [[-44, 34], [0, 42], [44, 34]]) { const x = x0 + dx, z = z0, y = w.h(x, z); w.cyl(x, y - 1, z, 11, h * 0.5, 0x5a4a3a, { mat: "std:panel", tile: 5 }); w.cyl(x, y + h * 0.5 - 1, z, 8, h * 0.35, RUST, { mat: "std:panel", tile: 4 }); w.cyl(x, y + h * 0.85 - 1, z, 9.4, 2.6, IRON, { mat: "std:panel", tile: 3 }); ring(w, x, y + h * 0.5, z, 11.4, 0.8, 0x3a322a, { pitch: 90, col: false, seg: 24 }); P(w, x, y + 3, z + 10.8, 4, 4, 1, 0xff9a44, { mat: "glow" }); beam(w, [x, y + h, z], [x + 18, y + h * 0.4, z - 14], 1.6, 0x5a4a3a); K.blink.add(x, y + h + 4, z, EN, 0.6, dx & 1); sp.take(x, z, 14); } for (const [dx, h] of [[-22, 62], [22, 56]]) { const x = x0 + dx, z = z0 - 12, y = w.h(x, z); w.cyl(x, y - 1, z, 3.4, h, 0x7a5a40, { mat: "std:brick", tile: 4 }); w.cyl(x, y + h - 1, z, 4, 1.6, IRON, { col: false }); } smoke(w, [[x0 - 22, w.h(x0 - 22, z0 - 12) + 62, z0 - 12, 6, 90, 6, 0x4a3a2c], [x0 + 22, w.h(x0 + 22, z0 - 12) + 56, z0 - 12, 6, 90, 6, 0x4a3a2c]]); }
    bunker(w, -132, lz(-132) + 124, 160, 1, 0x6a5a48, 0x4a3a2a); bunker(w, 74, lz(74) - 70, 340, 1, 0x6a5a48, 0x4a3a2a); bunker(w, 208, lz(208) + 80, 200, 1, 0x6a5a48, 0x4a3a2a); berm(w, [[-60, lz(-60) + 72], [-36, lz(-36) + 70], [-24, lz(-24) + 84]], 3.6, 0x4a3a2a); berm(w, [[-6, lz(-6) - 84], [2, lz(2) - 72], [22, lz(22) - 70]], 3.6, 0x4a3a2a); crates(w, -112, lz(-112) + 76, 6); crates(w, 186, lz(186) + 76, 8); crates(w, 58, lz(58) - 122, 6);
    for (const [x, d] of [[-70, 118], [-8, 92], [8, -92], [60, -84], [146, 84], [200, 128], [0, -204], [62, -206]]) light(w, x, lz(x) + d, 11); for (const [x, d, a] of [[-14, 92, 10], [-2, 98, 50], [148, 88, 20], [162, 92, 70], [10, -196, 30], [48, -192, 0]]) hedgehog(w, x, w.h(x, lz(x) + d), lz(x) + d, 1.7, a);
  }, no: (x, z) => Math.abs(z - lz(x)) < 86,
});

// ══ 4 · 황산 호수 ══ 물 위의 정제소
const ACID = make("venus_r4", AT.acid, {
  name: "황산 호수", desc: "호수 위에 정제소를 세웠다. 다리와 탱크 사이에 방패 로봇이 서 있다", seed: 7404, few: 0.55, ceil: 200, wet: 2.2,   /* 호수 면: 이 아래는 전차도 로봇도 들어가지 않는다 */
  env: { sky: { top: 0x8a7a2c, horizon: 0xf0dc84, bottom: 0x8a8238 }, fog: { color: 0xd8c468, near: 220, far: 1800 }, hemiGround: 0x7a7a34 },
  say: ["탱크 옆에 붙은 놈들은 탱크째 날려 버려. 대신 넌 멀리 떨어져 있고.", "방패 든 놈은 뒤로 돌아가야 뚫립니다."],
  pads: [[-262, 96, 34], [-120, 60, 34, 4], [10, -20, 62, 4], [150, 60, 40, 4], [90, -150, 54, 4]], spawn: [-262, 96],
  pts: [{ x: -120, z: 60, nm: "펌프장", site: "fuel", tur: [[-26, -18], [24, 20]], u: ["shieldbot", "aa", "lighttank"] }, { x: 10, z: -20, nm: "정제탑", site: "power", tur: [[-40, -24], [38, 30], [30, -38]], u: ["shieldbot", "shieldbot", "mortarbot", "sniperbot"] }, { x: 150, z: 60, nm: "저장 구역", site: "bunker", tur: [[-28, 18], [28, 14], [6, -30]], u: ["shieldbot", "mortarbot", "aa", "missiletank"] }],
  boss: { hp: 8500, x: 90, z: -150, L: [{ unit: "destroyer", hp: 2.2, type: "ship", def: "n_gyro", nm: "호수 위의 고리" }, { unit: "mech", hp: 1.3, scale: 1.7, type: "ground", def: "n_knight", nm: "정제소의 방패 기사" }] },
  build(w, K, sp) {
    const Y = 1.6; /* 섬(4m)보다 낮게 */ { const g = new THREE.CircleGeometry(300, 48); g.rotateX(-PI / 2); const m = new THREE.MeshPhongMaterial({ color: 0xb8a828, emissive: 0x3a3408, specular: 0xfff0b0, shininess: 70, transparent: true, opacity: 0.9 }); const M = new THREE.Mesh(g, m); M.position.y = Y; M.userData.lod = false; w.scene.add(M); w.disposables.push(g, m); }
    const BR = [[[-226, 84], [-152, 68]], [[-88, 46], [-44, 4]], [[64, 0], [118, 42]], [[46, -62], [66, -108]], [[138, 24], [112, -106]]];
    // 인공 섬 둘레: 콘크리트 둑
    for (const [x, z, r] of [[-120, 60, 30], [10, -20, 54], [150, 60, 35], [90, -150, 47]]) for (let i = 0; i < Math.round(r * 0.7); i++) { const n = Math.round(r * 0.7), a = i / n * PI * 2; if (BR.some(([p, q]) => [p, q].some((e) => hyp(e[0] - x, e[1] - z) < r * 1.8 && Math.abs(Math.atan2(Math.sin(Math.atan2(e[1] - z, e[0] - x) - a), Math.cos(Math.atan2(e[1] - z, e[0] - x) - a))) * r < 11))) continue; /* 다리 앞은 터 둔다 */ w.box(x + Math.cos(a) * r * 1.02, Y - 8, z + Math.sin(a) * r * 1.02, 2.4, 13.4 + (i % 4 ? 0 : 1), r * 2 * PI / n * 0.98, 0x857a5c, { ry: -a / DEG, mat: "std:concrete", tile: 4 }); }
    const y = 4; for (const [a, b] of BR) trussBridge(w, K, a, b, y + 1, { width: 11, height: 7, drop: 18 });
    // 정제탑 · 배관 다리 · 탱크
    for (const [x, z, h, r] of [[-6, -52, 46, 5], [12, -58, 58, 6], [32, -54, 40, 4.4], [-24, -44, 34, 4]]) { w.cyl(x, y - 1, z, r, h, 0x8a7a58, { mat: "std:panel", tile: 4 }); for (let i = 1; i < 6; i++) w.cyl(x, y + h * i / 6, z, r + 0.9, 0.5, IRON, { col: false, mat: "std:panel", tile: 3 }); w.cyl(x, y + h - 1, z, r * 0.6, 5, 0x5a4e3a, { col: false }); K.blink.add(x, y + h + 6, z, EN, 0.5, x & 1); sp.take(x, z, r + 4); }
    for (const [a, b, h] of [[[12, -52], [150, 40], 15], [[-24, -40], [-116, 48], 13], [[28, -58], [84, -126], 16]]) for (const o of [-1.6, 1.6]) { w.pipe(a[0] + o, h, a[1] + o, b[0] + o, h, b[1] + o, 1.1, o < 0 ? 0xa88a3a : 0x7a6a50, { mat: "std:panel", tile: 3 }); if (o < 0) for (let i = 1; i < 6; i++) { const t = i / 6, x = lerp(a[0], b[0], t), z = lerp(a[1], b[1], t); lattice(w, x, Math.min(w.h(x, z), 4) - 2, z, h - Math.min(w.h(x, z), 4) + 1, 1.6, RUST); } }
    for (const [x, z, r, h] of [[172, 84, 7, 13], [156, 90, 7, 13], [138, 84, 6, 11], [176, 62, 6, 11]]) fuelTank(w, K, x, y - 1, z, r, h, 0x9a8a58); gasSphere(w, K, -134, y, 80, 6); gasSphere(w, K, 42, y, 22, 7); gasSphere(w, K, 122, y, -174, 7);
    bunker(w, -28, 14, 220, 0.9, 0x857a5c, 0x7a6a3a); bunker(w, 128, 42, 200, 0.8, 0x857a5c, 0x7a6a3a); for (const [x, z] of [[-104, 78], [-36, -40], [38, -4], [52, -40], [132, 74], [168, 40], [66, -138], [114, -128]]) light(w, x, z, 11); crates(w, 28, 8, 6); crates(w, -112, 40, 5); crates(w, 150, 36, 5); smoke(w, [[12, y + 60, -58, 5, 80, 6, 0xa89a50]]); for (const [x, z] of [[-190, -120], [230, -110], [-60, 210], [250, 190]]) mast(w, K, x, w.h(x, z), z, 26, { light: EN });
  }, no: (x, z, y) => y < 1,
});

// ══ 5 · 구름 선착장 ══ 절벽 끝에 매인 함선들
const DOCK = make("venus_r5", AT.dock, {
  name: "구름 선착장", desc: "절벽 위 선착장에 함선이 매여 있다. 줄을 풀고 떠오르기 전에 쳐야 한다", seed: 7405, few: 0.6, ceil: 230,
  env: { sky: { top: 0x7a5c30, horizon: 0xffdc98, bottom: 0xc09a58 }, fog: { color: 0xecca88, near: 240, far: 1700 }, cloud: 0.7 },
  say: ["배가 줄에 묶여 있을 때가 기회야. 뜨면 골치 아파.", "함선은 배 밑이 비어 있습니다. 아래로 붙으세요."],
  road: [[-216, 150], [-150, 110], [-92, 92], [0, 70], [64, 20], [128, -20], [150, -84], [90, -140], [10, -170]],
  pads: [[-216, 150, 34], [-92, 92, 40], [64, 24, 46], [150, -84, 42], [0, -176, 54]], spawn: [-216, 150],
  pts: [{ x: -92, z: 92, nm: "관제탑", site: "radar", tur: [[-28, 18], [28, -22]], u: ["frigate", "aa", "aa"] }, { x: 64, z: 24, nm: "제1 계류장", site: "dock", tur: [[-40, 22], [38, 32], [40, -26]], u: ["frigate", "destroyer", "missiletank"] }, { x: 150, z: -84, nm: "제2 계류장", site: "dock", tur: [[-34, -22], [30, 26], [-30, 26]], u: ["destroyer", "frigate", "sniperbot"] }],
  boss: { hp: 10000, x: 0, z: -176, L: [{ unit: "cruiser", hp: 2, type: "ship", def: "n_blimp", nm: "구름 위의 모함" }, { unit: "destroyer", hp: 2.2, type: "ship", def: "b_halo", nm: "선착장의 원반" }] },
  build(w, K, sp) {
    // 계류탑과 매인 비행선
    const hull = (x, y, z, L, r, ry, c) => { const S = Math.sin(ry * DEG), C = Math.cos(ry * DEG), F = (d) => [x + S * d, z + C * d]; for (let i = 0; i < 8; i++) { const u = (i + 0.5) / 8 - 0.5, q = r * Math.sqrt(Math.max(0.12, 1 - (u * 2.05) ** 2)), a = F((u - 0.0625) * L), b = F((u + 0.0625) * L); w.pipe(a[0], y, a[1], b[0], y, b[1], q, i % 2 ? c : 0x6a5a44, { mat: "std:panel", tile: 5 }); } const g = F(0); w.box(g[0], y - r - 3.4, g[1], 6, 4, L * 0.3, IRON, { ry, mat: "std:panel", tile: 3 }); P(w, g[0], y - r - 2.4, g[1], 6.2, 0.7, L * 0.26, 0xffc070, { ry, mat: "glow" }); const t = F(-L * 0.46); w.box(t[0], y - r * 0.9, t[1], 0.8, r * 1.8, 9, 0x5a4a38, { ry, mat: "std:panel", tile: 3 }); w.box(t[0], y - 0.4, t[1], r * 2.4, 0.8, 8, 0x5a4a38, { ry, mat: "std:panel", tile: 3 }); };
    for (const [x, z, h, ry, L] of [[24, 84, 46, 60, 78], [118, 46, 40, 120, 66], [206, -50, 50, 200, 84], [196, -140, 42, 260, 70], [-150, 20, 44, 20, 70]]) { const y = w.h(x, z); lattice(w, x, y - 1, z, h, 5, 0x7a6a50); octa(w, x, y - 1, z, 8, 2.6, 0x6a5c48, { mat: "std:panel" }); w.cyl(x, y + h, z, 3, 3, IRON, { mat: "std:panel", tile: 2 }); K.blink.add(x, y + h + 5, z, EN, 0.6, x & 1); const S = Math.sin(ry * DEG), C = Math.cos(ry * DEG), d = L * 0.5 + 4; hull(x + S * d, y + h + 1, z + C * d, L, 9, ry, 0x9a8458); beam(w, [x + S * d * 1.3, y + h - 8, z + C * d * 1.3], [x + S * d * 1.2 + 6, w.h(x + S * d * 1.2, z + C * d * 1.2), z + C * d * 1.2], 0.22, 0x2a2620, { col: false }); sp.take(x, z, 14); }
    // 절벽 밖으로 뻗은 승강대
    for (const a of [0.2, 1.3, 2.5, -0.9, -2.2]) { let d = 200; while (d < 420 && w.h(Math.cos(a) * d, Math.sin(a) * d) > -24) d += 6; d -= 8; const x = Math.cos(a) * d, z = Math.sin(a) * d, x0 = Math.cos(a) * (d - 34), z0 = Math.sin(a) * (d - 34), y = w.h(x0, z0) + 1.2, x1 = Math.cos(a) * (d + 34), z1 = Math.sin(a) * (d + 34); beam(w, [x0, y, z0], [x1, y, z1], 5, 0x6a5c48, { mat: "std:panel" }); w.box(x1, y - 1, z1, 22, 3, 22, 0x857558, { ry: -a / DEG, mat: "std:panel", tile: 4 }); beam(w, [x1, y - 1, z1], [Math.cos(a) * (d + 2), y - 42, Math.sin(a) * (d + 2)], 1.6, IRON); K.blink.add(x1, y + 3, z1, EN, 0.4, 1); sp.take(x0, z0, 16); }
    { const x = -112, z = 120, y = w.h(x, z); w.box(x, y - 1, z, 12, 34, 12, 0x9a8a6a, { mat: "std:concrete", tile: 4 }); octa(w, x, y + 33, z, 11, 6, IRON, { mat: "std:panel" }); w.cyl(x, y + 34.6, z, 10.6, 2.6, 0xffd898, { mat: "glow", col: false }); mast(w, K, x, y + 39, z, 14, { light: EN }); sp.take(x, z, 14); } dish(w, -64, w.h(-64, 128), 128, 9, 200, 34, { ph: 8 });
    bunker(w, -58, 64, 220, 1, 0x80705a, DC); bunker(w, 96, -8, 60, 1, 0x80705a, DC); bunker(w, 120, -118, 160, 1, 0x80705a, DC); berm(w, [[20, 40], [22, 14], [36, -8]], 3.4, DC); berm(w, [[112, -60], [108, -82], [118, -100]], 3.4, DC); crates(w, 40, 50, 9); crates(w, 170, -60, 7); crates(w, -80, 70, 5); for (const [x, z] of [[-70, 106], [34, 4], [92, 44], [124, -64], [172, -108], [-24, -150], [26, -148]]) light(w, x, z, 11);
  }, no: (x, z, y) => y < -6,
});

// ══ 6 · 맥스웰 고원 요새 ══
const MAX = (() => { const g = 2.3, at = (a, r) => [Math.cos(a) * r, Math.sin(a) * r], S = at(g, 288), A = at(g, 190), B = at(g + 1.75, 126), D = at(g - 1.75, 126);
  return make("venus_r6", AT.max, {
    name: "맥스웰 고원 요새", desc: "금성에서 가장 높은 땅이다. 톱니 산줄기 안에 온 부대가 모여 있다", seed: 7406, ceil: 230, rocks: [0x6e5e48, 0x857458, 0x564a3a, 0xa89878],
    env: { sky: { top: 0x5a4426, horizon: 0xe8b468, bottom: 0x7a5a2c }, sunDir: [0.6, 0.36, 0.4], sun: 2.8, hemi: 0.8, fog: { color: 0xc89a58, near: 240, far: 2000 }, exposure: 1.1 },
    say: ["여기가 마지막이야. 골짜기로 들어가서 양옆 포대부터 치자.", "수비대가 다 모였습니다. 진지 셋을 비우고 요새로 가죠."],
    road: [S, at(g, 240), A, at(g, 130), at(g, 86)], rc: 0x3a2e20,
    pads: [[S[0], S[1], 32], [A[0], A[1], 36], [B[0], B[1], 36, 0], [D[0], D[1], 36, 0], [0, 0, 92, 0]], spawn: S,
    pts: [{ x: A[0], z: A[1], nm: "골짜기 관문", site: "flak", tur: [[-32, -28], [30, 32], [-12, 30]], u: ["heavytank", "shieldbot", "sniperbot", "tank"] }, { x: B[0], z: B[1], nm: "북쪽 포대", site: "power", tur: [[-26, 22], [28, -20], [30, 22]], u: ["mortarbot", "mortarbot", "missiletank", "frigate"] }, { x: D[0], z: D[1], nm: "남쪽 포대", site: "armory", tur: [[-28, -22], [28, 20], [24, -28]], u: ["heavytank", "sniperbot", "aa", "destroyer"] }],
    boss: { hp: 14000, x: 0, z: 0, fort: 1, rot: g, L: [{ unit: "titan", hp: 1.05, scale: 4.6, type: "ground", def: "lord_g", nm: "고원의 군주" }, { unit: "cruiser", hp: 2, type: "ship", def: "b_hive", nm: "고원의 모함 둥지" }, { bot: "gunship", hp: 5.5, type: "air", def: "b_manta", nm: "황금빛 거익" }] },
    build(w, K, sp) {
      // 둘레 성벽: 땅 높이에 맞춰 이은 두꺼운 벽과 탑
      const n = 40; for (let i = 0; i < n; i++) { const a = g + 0.42 + i / (n - 1) * (2 * PI - 0.84), [x, z] = at(a, 158), y = w.h(x, z), ry = -a / DEG; if (i % 5 === 0) { w.box(x, y - 6, z, 15, 34, 15, 0x6a5c46, { ry, mat: "std:concrete", tile: 5 }); w.box(x, y + 28, z, 18, 3, 18, IRON, { ry, mat: "std:panel", tile: 4 }); w.box(x, y + 31, z, 10, 6, 10, 0x574a38, { ry, mat: "std:panel", tile: 3 }); const [bx, bz] = at(a, 150.2); P(w, bx, y + 8, bz, 0.5, 14, 1, 0xffa04a, { ry, mat: "glow" }); K.blink.add(x, y + 40, z, EN, 0.6, i & 1); } else { w.box(x, y - 6, z, 7, 21, 25.6, 0x786a52, { ry, mat: "std:concrete", tile: 5 }); w.box(x, y + 15, z, 9, 1.4, 25.8, 0x4e4436, { ry, mat: "std:concrete", tile: 4, col: false }); const [bx, bz] = at(a, 161.6); w.box(bx, y + 16.4, bz, 1, 2.6, 18, 0x5e523f, { ry, mat: "std:concrete", tile: 3, col: false }); } sp.take(x, z, 12); }
      for (const s of [-1, 1]) { const [x, z] = at(g + s * 0.3, 160), y = w.h(x, z), ry = -(g + s * 0.3) / DEG; w.box(x, y - 6, z, 20, 46, 18, 0x5e523f, { ry, mat: "std:concrete", tile: 5 }); w.box(x, y + 40, z, 23, 3, 21, IRON, { ry, mat: "std:panel", tile: 4 }); const [bx, bz] = at(g + s * 0.3, 170.4); P(w, bx, y + 16, bz, 0.6, 16, 1.2, 0xffa04a, { ry, mat: "glow" }); }
      for (const s of [-1, 1]) { berm(w, [at(g + s * 0.1, 240), at(g + s * 0.2, 230), at(g + s * 0.28, 216)], 5, DC); const [x, z] = at(g + s * 0.2, 204); bunker(w, x, z, (g + PI / 2) * -57, 1.05, 0x6a5e4a, DC); } for (let i = 0; i < 9; i++) { const [x, z] = at(g + (i % 3 - 1) * 0.09, 252 + ((i / 3) | 0) * 9); hedgehog(w, x, w.h(x, z), z, 1.9, i * 37); }
      for (let i = 0; i < 4; i++) { const a = g + 1.1 + i * 1.35, [x, z] = at(a, 104); lattice(w, x, w.h(x, z) - 1, z, 30, 4.4, 0x6a5a40); K.blink.add(x, w.h(x, z) + 31, z, EN, 0.5, i & 1); sp.take(x, z, 8); } for (const a of [g + 2.6, g - 2.6]) { const [x, z] = at(a, 128); dish(w, x, w.h(x, z), z, 9, a * 57, 36, { ph: 7 }); }
      for (const [a, r] of [[g + 0.16, 156], [g - 0.16, 156], [g + 1.4, 98], [g - 1.4, 98], [g + 2.2, 112], [g - 2.2, 112]]) light(w, ...at(a, r), 13); crates(w, ...at(g + 2.02, 108), 7); crates(w, ...at(g - 2.02, 108), 7); smoke(w, [[...(() => { const [x, z] = at(g + 3.1, 200); return [x, w.h(x, z), z]; })(), 9, 130, 7, 0x4a3c28]]);
      for (let i = 0; i < 18; i++) { const [x, z] = at(g + 0.7 + i * 0.28, 214 + (i % 3) * 16); if (!sp.used(x, z, 6)) spire(w, x, z, 14 + w.rand() * 16, 5 + w.rand() * 3, [0x6e5e48, 0x857458, 0x564a3a, 0xa89878]); }
    }, no: (x, z) => hyp(x, z) < 186,
  }); })();

export const VENUS_MAPS = [PLAIN, CAKES, LAVA, ACID, DOCK, MAX];
const NEED = [[], [0], [0], [2], [1], [3, 4]], KS = ["tank", "gun", "mine", "city", "ship", "fort"], FORCE = ["전차 부대", "언덕 포대 · 저격 로봇", "중전차 · 포격 로봇", "방패 로봇", "함선 전대", "모든 부대"];
export const PLANET = {
  p: 1, half: 1600, base: [-1380, 330], h: venusH, ramp: [[0.05, 0.026, 0.006], [0.42, 0.24, 0.06], [1.0, 0.82, 0.42]], line: [1.0, 0.72, 0.3],
  ice: () => 0, dark: (X, Z) => sm(30, 0, Math.abs(Z - lavaZ(X)) - LW(X)) * 0.4,
  hot: (X, Z) => sm(6, -14, Math.abs(Z - lavaZ(X)) - LW(X)) * sm(1450, 900, Math.abs(X)),
  R: VENUS_MAPS.map((m, i) => ({ k: KS[i], need: NEED[i], force: FORCE[i], map: m.id, nm: m.name, d: m.desc, at: Object.values(AT)[i] })),
};
