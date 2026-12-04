// 지역 맵: 붉은 협곡 경계 — 협곡 댐과 절벽 요새 (돌파 작전 8~12단계, V1.9x~)
//  적 협곡으로 들어가는 마지막 경계. 해발 40m 사암 고원을 깊은 협곡이 가르고, 북쪽 저수지를 콘크리트 중력 댐이 막아 선다
//  · 북: 저수지(수면 30m)와 취수탑 둘, 물 위 섬 메사     · 가운데 북: 댐(마루 46m, 동쪽 여수로의 물줄기) · 댐 발치 수력 발전소(협곡 바닥)
//  · 가운데: 협곡을 건너는 케이블카(멈춘 객차)   · 동: 협곡 가장자리 절벽 포대   · 남동: 협곡 마을(흙벽돌 집들) · 강철 아치교
//  · 남: 관문 협곡(고원을 판 좁은 슬롯, 방화문 셋 → 절벽 벙커)   · 서: 메사 동쪽 벼랑 선반의 절벽 거주지(적 기관총 둥지)
//  · 남서: 아군 전진 기지(출발). 북동 맵 밖은 돌파 작전 요새 자리라 비운다
//  구역·장치: strikezones.js canyon_r3 · 비행로: strikelanes.js canyon_r3 (이 파일의 LANES 와 같은 값)
import * as THREE from "../../../vendor/three.module.min.js";
import { fbm, sm } from "../canyon-terrain.js";
import { flora, boulder, rockArch, hoodoo, beam, waterPatch, fallSheet } from "../canyon-kit.js";
import { ZONES } from "../../modes/strikezones.js";
import { rng } from "../../config.js";
import { glow, P, dim, mix, pick, Space, scatter, outerGround, lanes, ribbon, poles, tent, sandbags, wreck, farRing, segD, polyD, DEG, wire } from "./rkit.js";

const PLAT = 40, RES_Y = 30, WATER_Y = 0, CREST = 46;
// 협곡(하류) 중심선 · 저수지로 이어지는 상류 협곡 · 관문 슬롯
export const GORGE = [[20, -75], [40, -30], [70, 40], [110, 110], [150, 170], [175, 240], [200, 330], [230, 450], [250, 580]];
const UP = [[20, -75], [5, -110], [-20, -140], [-60, -180]];
export const SLOT = [[118, 112], [70, 170], [-70, 170]];
const RES = { x: -90, z: -210, rx: 170, rz: 115 };
// 댐: 가운데 D0, 하류 방향 u, 댐 축 a (ry 23.2°)
const D0 = [20, -75], U = [0.394, 0.919], A = [0.919, -0.394], DRY = 23.2;
const dP = (a, u) => [D0[0] + A[0] * a + U[0] * u, D0[1] + A[1] * a + U[1] * u];
const FL = [[-230, 220, 58, PLAT], [-95, 60, 34, PLAT], [240, 180, 46, PLAT], [128, -18, 40, PLAT], [-12, 40, 30, PLAT], [128, 50, 14, PLAT], [200, 240, 16, PLAT], [150, 240, 12, PLAT]];
const MESAS = [[-150, 60, 30, 44, 88], [-300, -290, 50, 80, 90], [40, -262, 30, 48, 78], [-60, 340, 40, 60, 80], [90, 370, 36, 56, 74], [330, 80, 44, 70, 82], [390, 250, 50, 80, 90],
  [-390, 100, 50, 80, 95], [-430, -110, 60, 90, 100], [310, -50, 40, 60, 80], [-200, 430, 50, 70, 85], [330, 430, 40, 60, 80], [-340, 330, 44, 64, 90], [-60, 132, 8, 16, 70], [40, 118, 8, 16, 66], [-172, -62, 9, 18, 72], [-300, 180, 12, 22, 74]];
function lineD(L, x, z) { let d = 1e9; for (let i = 1; i < L.length; i++) d = Math.min(d, segD(x, z, L[i - 1][0], L[i - 1][1], L[i][0], L[i][1])); return d; }
// 슬롯 바닥: 서쪽 평평한 10m → 협곡 쪽 끝(x 118)에서 1m 로
const slotFloor = (x) => (x > 70 ? 10 - 9 * Math.min(1, (x - 70) / 48) : 10);
export function height(x, z) {
  const n = fbm(x * 0.008 + 21, z * 0.008 + 5, 3), n2 = fbm(x * 0.03 + 4, z * 0.03 + 9, 2);
  let h = PLAT + (n - 0.5) * 7 + (n2 - 0.5) * 2;
  h += 14 * sm(390, 560, Math.max(Math.abs(x), Math.abs(z))) * (0.5 + n);
  for (const [fx, fz, fr, fy] of FL) { const d = Math.hypot(x - fx, z - fz); if (d < fr + 22) h = fy + (h - fy) * sm(fr, fr + 22, d); }
  for (const [mx, mz, rt, rb, top] of MESAS) {
    const a = Math.atan2(z - mz, x - mx), d = Math.hypot(x - mx, z - mz) + (n2 - 0.5) * 8 + Math.sin(a * 5 + mx) * 3;
    if (d < rb) h = Math.max(h, h + (top - h) * (0.25 * sm(rb, rb - (rb - rt) * 0.5, d) + 0.75 * sm(rt + 5, rt, d)));
  }
  // 절벽 거주지 선반: 메사 동쪽 벼랑을 판 56m 단
  if (x > -129 && x < -100 && z > 40 && z < 80) { const k = sm(-129, -126, x) * sm(40, 43, z) * sm(80, 77, z); h = h + (56 - h) * k; }
  // 저수지
  const e = Math.hypot((x - RES.x) / RES.rx, (z - RES.z) / RES.rz) + (n2 - 0.5) * 0.06;
  if (e < 1.3) h = Math.min(h, 8 + (h - 8) * sm(0.86, 1.22, e));
  const du = lineD(UP, x, z); if (du < 40) h = Math.min(h, 8 + (h - 8) * sm(20, 36, du));
  // 협곡(하류): 바닥 -6, 중간 단 14
  const dg = lineD(GORGE, x, z) + (n2 - 0.5) * 4;
  if (dg < 42) { const g = -6 + 20 * sm(19, 23, dg); h = Math.min(h, g + (h - g) * sm(30, 38, dg)); }
  // 관문 슬롯
  const ds = lineD(SLOT, x, z);
  if (ds < 18) { const f = slotFloor(x); h = Math.min(h, f + (h - f) * sm(12.5, 15.5, ds)); }
  return h;
}
const STRATA = [0xe9b98a, 0xd98a58, 0xf2d2a6, 0xc9703f, 0xe6a878, 0xb85f38, 0xf0c79a];
const _c = new THREE.Color(), _d = new THREE.Color();
const cmix = (a, b, t) => _c.set(a).lerp(_d.set(b), Math.max(0, Math.min(1, t))).getHex();
function colorFn(x, y, z, slope) {
  const n = fbm(x * 0.02 + 3, z * 0.02 + 5, 3), n2 = fbm(x * 0.07 + 9, z * 0.07 + 2, 2);
  if (y < RES_Y + 1.5 && y > 8.5 && Math.hypot((x - RES.x) / RES.rx, (z - RES.z) / RES.rz) < 1.3) return cmix(0xe0cca0, 0x9a8a6a, sm(RES_Y + 1, RES_Y - 3, y));   // 저수지 물가(수위 흔적)
  if (y < WATER_Y + 1.5) return cmix(0xcab48a, 0x7a6a50, sm(1, -3, y));
  if (slope > 0.3) { const b = y * 0.15 + n * 2.2, i = Math.floor(b), f = b - i, c = cmix(STRATA[((i % 7) + 7) % 7], STRATA[(((i + 1) % 7) + 7) % 7], sm(0.7, 1, f)); return slope > 0.42 ? c : cmix(0xd8a878, c, sm(0.3, 0.42, slope)); }
  if (y < 18) return cmix(0xc8a878, 0xb09068, n2);                                                // 협곡 중간 단·슬롯 바닥
  if (y > 60) return cmix(0xe6c79a, 0xd6ae82, n);
  let c = cmix(cmix(0xd8a26c, 0xc88a58, sm(0.4, 0.7, n2)), 0xc0a070, sm(0.55, 0.75, n) * 0.5);
  return cmix(c, 0x9a9858, sm(0.64, 0.8, n2) * 0.3);
}

// ── 주 비행로 — strikelanes.js canyon_r3 과 같은 값 ──
export const LANES = [
  { pts: [[-230, 212], [-150, 130], [-95, 60], [-12, 40], [10, 40]], color: 0x5ff0ff },                                           // 서쪽 고원 길: 기지 ↔ 절벽 거주지 ↔ 케이블카
  { pts: [[-12, 40], [-20, -30], [-24, -56], [20, -75], [64, -94], [110, -60], [125, -18], [200, -100], [260, -170]], color: 0xffe14a },   // 댐 길: 케이블카 ↔ 댐 마루 ↔ 절벽 포대 → 북동(요새)
  { pts: [[44, -34], [70, 40], [110, 110], [150, 170], [175, 240], [200, 330]], color: 0x9fe8ff, minY: WATER_Y },                // 협곡 바닥: 발전소 ↔ 관문 ↔ 아치교
  { pts: [[-24, -56], [-45, -140], [-130, -200], [-210, -150], [-215, -40], [-235, 60], [-230, 212]], color: 0x7dffa0, minY: RES_Y }, // 저수지: 댐 ↔ 취수탑 ↔ 서쪽 물가 ↔ 기지
  { pts: [[125, -18], [160, 60], [215, 150], [240, 180], [215, 240]], color: 0xff7ad6 },                                          // 동쪽 고원: 포대 ↔ 협곡 마을 ↔ 아치교
  { pts: [[110, 110], [78, 158], [70, 170], [-60, 170]], color: 0xffb04a },                                                       // 관문 슬롯
  { pts: [[-230, 212], [-120, 215], [0, 230], [135, 240], [215, 240]], color: 0xb08aff },                                         // 남쪽 길: 기지 ↔ 아치교
  { pts: [[10, 32], [145, 32]], color: 0x5ff0ff },                                                                                // 케이블카 아래: 협곡 건너기
];

const ROCK = [0xc98a5a, 0xb8703f, 0xd99a68, 0xa05a38], WOOD = 0x8a6a48, WOOD2 = 0x6a4a2c, ADOBE = 0xd2a272, ADOBE2 = 0xc08a5a, RUST = 0x8a4a2a, STEEL = 0x5a606a, DARK = 0x2c3138, CONC = 0xb8b2a4, CONC2 = 0x9a9488;
const ENEMY = 0x6a2a24, EGLOW = 0xff4a2a, WARM = 0xffd9a0;

function cactus(w, x, z, h, r = w.rand) {
  const y = w.h(x, z) - 0.3, c = mix(0x4a6a34, 0x5a7a3c, r());
  w.cyl(x, y, z, 0.45, h, c, { rt: 0.38 }); w.sph(x, y + h, z, 0.39, c, { col: false });
  for (let i = 0, n = 1 + ((r() * 2.6) | 0); i < n; i++) { const a = r() * 6.28, yy = y + h * (0.35 + r() * 0.3), l = 1.1 + r() * 0.6, ax = x + Math.cos(a) * l, az = z + Math.sin(a) * l, up = h * (0.25 + r() * 0.2); w.pipe(x, yy, z, ax, yy + 0.3, az, 0.3, c, { col: false }); w.pipe(ax, yy + 0.3, az, ax, yy + up, az, 0.3, c, { col: false }); }
}
// 흙벽돌 집(층층이 쌓은 푸에블로풍): 바닥 (x, y, z), 크기, 층 수
function pueblo(w, x, y, z, sx, sz, n, ry = 0, lit = 0.4) {
  const s = Math.sin(ry * DEG), c = Math.cos(ry * DEG), r = w.rand;
  for (let k = 0; k < n; k++) {
    const kx = sx * (1 - k * 0.28), kz = sz * (1 - k * 0.22), ox = -sx * k * 0.12, h = 3.6;
    const X = x + c * ox, Z = z - s * ox, Y = y + k * h;
    w.box(X, Y, Z, kx, h, kz, k % 2 ? ADOBE2 : ADOBE, { ry, mat: "std:concrete", tile: 3 });
    for (let i = 0; i < 3; i++) { const u = (i - 1) * kx * 0.3; P(w, X + c * u + s * (kz / 2 + 0.05), Y + 1.2, Z - s * u + c * (kz / 2 + 0.05), 0.9, 1.2, 0.08, r() < lit ? dim(WARM, 0.55) : 0x2a2018, { ry, mat: r() < lit ? "glow" : "std" }); }
    for (let i = 0; i < Math.floor(kx / 1.6); i++) { const u = -kx / 2 + 0.8 + i * 1.6; P(w, X + c * u + s * (kz / 2 + 0.25), Y + h - 0.6, Z - s * u + c * (kz / 2 + 0.25), 0.18, 0.18, 0.5, WOOD2, { ry }); }
  }
  beam(w, [x + s * (sz / 2 + 1.2), y, z + c * (sz / 2 + 1.2)], [x + s * (sz / 2 + 0.4), y + 4.4, z + c * (sz / 2 + 0.4)], 0.12, WOOD2, { mat: "std", col: false });
}
function lattice(w, x, y, z, h, a, c = 0x8a9098) {
  for (const [y0, y1, a0, a1] of [[0, 0.5, 1, 0.6], [0.5, 1, 0.6, 0.25]]) for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    beam(w, [x + sx * a * a0, y + h * y0, z + sz * a * a0], [x + sx * a * a1, y + h * y1, z + sz * a * a1], 0.3, c, { mat: "paint", col: false });
    beam(w, [x + sx * a * a0, y + h * y0, z + sz * a * a0], [x - sz * a * a1, y + h * y1, z + sx * a * a1], 0.1, c, { mat: "paint", col: false });
  }
  w.col.addCapsule(new THREE.Vector3(x, y, z), new THREE.Vector3(x, y + h, z), a * 0.6);
}

// ── 저수지 수면(30m): 타원 + 댐까지 이어진 상류 협곡 띠를 한 다각형으로 ──
function reservoir(w) {
  const pts = [], toDam = Math.atan2(D0[1] - RES.z, D0[0] - RES.x);
  for (let i = 0; i < 72; i++) {
    const a = toDam + 0.32 + (i / 72) * (Math.PI * 2 - 0.64);
    pts.push([RES.x + Math.cos(a) * RES.rx * 1.24, RES.z + Math.sin(a) * RES.rz * 1.24]);
  }
  // 협곡 띠: 오른쪽 기슭 → 댐 윗면(상류 면 u = -4) → 왼쪽 기슭
  const side = (s) => UP.slice().reverse().map(([x, z], i, L) => { const j = Math.min(i + 1, L.length - 1), k = Math.max(i - 1, 0), dx = L[j][0] - L[k][0], dz = L[j][1] - L[k][1], l = Math.hypot(dx, dz) || 1; return [x - (dz / l) * 40 * s, z + (dx / l) * 40 * s]; });
  const R = side(1), Lf = side(-1);
  const damR = dP(50, -4), damL = dP(-50, -4);
  const poly = [...pts, ...Lf, damL, damR, ...R.reverse()];
  const sh = new THREE.Shape(poly.map(([x, z]) => new THREE.Vector2(x, -z)));
  const g = new THREE.ShapeGeometry(sh); g.rotateX(-Math.PI / 2); g.translate(0, RES_Y, 0);
  w.disposables.push(g);
  waterPatch(w, g);
}

// ── 댐 (마루 46m, 하류 면은 계단): 마루 길·난간·문 기둥, 동쪽 여수로 수문과 물줄기, 갠트리 크레인(사수 장치) ──
export const HOISTS = [dP(18, 0), dP(28, 0)];
function dam(w) {
  const L = 104, at = (a, u) => dP(a, u);
  const tier = (y0, y1, u0, u1, c) => { const [x, z] = at(0, (u0 + u1) / 2); w.box(x, y0, z, L, y1 - y0, u1 - u0, c, { ry: DRY, mat: "std:concrete", tile: 6 }); };
  tier(-8, 8, -5, 29, CONC2); tier(8, 26, -5, 17, CONC); tier(26, CREST, -5, 5, 0xc8c2b4);
  // 마루 길 + 난간 + 등
  { const [x, z] = at(0, 0); P(w, x, CREST, z, L, 0.06, 7, 0x45474c, { ry: DRY, mat: "std:asphalt", tile: 6 }); }
  for (const s of [-1, 1]) { const [x, z] = at(0, s * 4.6); w.box(x, CREST, z, L, 1.1, 0.5, 0xd8d2c4, { ry: DRY, mat: "std:concrete", tile: 3 }); }
  for (let a = -48; a <= 48; a += 12) { const [x, z] = at(a, -4.6); w.cyl(x, CREST + 1.1, z, 0.12, 5, DARK, { col: false }); glow(w, x, CREST + 6, z, 0.6, 0.25, 0.6, WARM); }
  // 문 기둥(동쪽 여수로 a 10..34): 기둥 다섯 + 수문 넷
  for (let a = 8; a <= 36; a += 7) { const [x, z] = at(a, 3); w.box(x, CREST - 16, z, 2, 20, 6, 0xc8c2b4, { ry: DRY, mat: "std:concrete", tile: 3 }); }
  for (let a = 11.5; a < 36; a += 7) { const [x, z] = at(a, 5.6); w.box(x, CREST - 9, z, 4.6, 6, 0.8, 0x6a7078, { ry: DRY, mat: "metal" }); }
  // 여수로 물줄기: 수문 아래로 하류 면 계단을 타고 강까지
  const q = (a, u, y) => { const [x, z] = at(a, u); return [x, y, z]; };
  const wsheet = (u, y0, y1) => fallSheet(w, q(10, u, y0), q(35, u, y0), q(10, u, y1), q(35, u, y1), { nv: 2, tileV: 9 });
  wsheet(5.3, CREST - 10, 26.2); wsheet(17.3, 26, 8.2); wsheet(29.3, 8, -0.5);
  for (const [u0, u1, y] of [[5.3, 17.3, 26.25], [17.3, 29.3, 8.25]]) fallSheet(w, q(10, u0, y), q(35, u0, y), q(10, u1, y), q(35, u1, y), { nv: 1, tileV: 6 });
  // 갠트리 크레인 (a 14..32): 마루 길을 걸친 문틀 둘 + 거더 + 권양기 집 둘(장치)
  for (const a of [14, 32]) for (const s of [-1, 1]) { const [x, z] = at(a, s * 3.8); w.box(x, CREST, z, 0.9, 10, 0.9, 0xe0a020, { ry: DRY, mat: "paint" }); }
  for (const s of [-1, 1]) { const [x, z] = at(23, s * 3.8); w.box(x, CREST + 10, z, 19.5, 1.2, 1.0, 0xe0a020, { ry: DRY, mat: "paint" }); }
  for (const [x, z] of HOISTS) { w.box(x, CREST + 11.2, z, 4.2, 3, 8.6, ENEMY, { ry: DRY, mat: "paint" }); glow(w, x, CREST + 14.3, z, 0.6, 0.6, 0.6, EGLOW); }
  // 상류 면 취수 격자·수위 눈금
  for (let a = -40; a <= -10; a += 10) { const [x, z] = at(a, -5.2); P(w, x, RES_Y - 2, z, 5, 10, 0.3, 0x3a3e46, { ry: DRY }); }
  for (let k = 0; k < 8; k++) { const [x, z] = at(-46, -5.1); P(w, x, 14 + k * 4, z, 2.2, 0.25, 0.2, k % 2 ? 0xd8d2c4 : 0xc0392b, { ry: DRY }); }
  // 양쪽 기슭 제어동
  for (const s of [-1, 1]) { const [x, z] = at(s * 58, -2); const g = w.h(x, z); w.box(x, g - 1, z, 12, CREST + 5 - g, 12, 0xc8c2b4, { ry: DRY, mat: "std:concrete", tile: 4 }); P(w, x, CREST + 1, z, 12.1, 1.4, 12.1, 0x3a5a7a, { ry: DRY }); }
}

// ── 수력 발전소 (댐 발치, 협곡 바닥 서쪽 벽가): 발전기 셋(연쇄 장치), 송전 철탑 ──
export const GENS = [dP(-14, 38), dP(-14, 48), dP(-14, 58)].map(([x, z]) => [x, z]);
function powerhouse(w) {
  const [x, z] = dP(-14, 48);
  w.box(x, -8, z, 12, 20, 34, CONC, { ry: DRY, mat: "std:concrete", tile: 5 });
  w.box(x, 12, z, 12.6, 0.6, 34.6, 0x8a5a3a, { ry: DRY, col: false });
  for (let k = 0; k < 5; k++) { const [wx, wz] = dP(-14 + 6.06, 36 + k * 6); P(w, wx, 3, wz, 0.1, 6, 3.4, 0x3a5a7a, { ry: DRY }); }
  for (const [gx, gz] of GENS) { w.cyl(gx, 12.6, gz, 2.2, 3, 0x6a7078, { mat: "metal" }); w.box(gx, 15.6, gz, 2.2, 0.5, 2.2, ENEMY, { ry: DRY, mat: "paint" }); glow(w, gx, 16.1, gz, 0.4, 0.4, 0.4, EGLOW); }
  // 방수로 출구 물보라 판 + 고정 투광등
  for (let k = 0; k < 3; k++) { const [ox, oz] = dP(-7.6, 38 + k * 10); P(w, ox, -0.4, oz, 0.6, 0.8, 4, 0xe8f4f8, { ry: DRY, mat: "glow" }); }
  for (const [a, u] of [[-20, 30], [-20, 66]]) { const [lx, lz] = dP(a, u); w.cyl(lx, 12.6, lz, 0.15, 5, DARK, { col: false }); glow(w, lx, 17.6, lz, 1, 0.4, 0.4, 0xfff0d0); }
  // 송전 철탑 둘 (협곡 서쪽 위)
  for (const [px, pz] of [[-30, -10], [-40, 30]]) { const g = w.h(px, pz); lattice(w, px, g, pz, 34, 4); w.box(px, g + 30, pz, 12, 0.5, 0.5, 0x8a9098, { col: false }); }
  { const [hx, hz] = dP(-20, 50); wire(w, [hx, 12.6, hz], [-40, w.h(-40, 30) + 30, 30], 4); wire(w, [-40, w.h(-40, 30) + 30, 30], [-30, w.h(-30, -10) + 30, -10], 3); }
}

// ── 취수탑 둘 (저수지) + 떠 있는 기중기 바지선 (파괴 장치) ──
export const INTAKE = [[-65, -128], [-25, -152]];
function intakes(w) {
  for (const [x, z] of INTAKE) {
    w.cyl(x, 6, z, 5, 44, CONC, { mat: "std:concrete", tile: 4 });
    w.cyl(x, 50, z, 6.2, 0.8, CONC2, { col: false });
    w.box(x, 50.8, z, 7, 4.2, 7, 0xc8c2b4, { mat: "std:concrete", tile: 3 }); P(w, x, 52.4, z, 7.1, 1.2, 7.1, 0x3a5a7a);
    w.box(x, 55, z, 3, 1.6, 3, ENEMY, { mat: "paint" }); glow(w, x, 56.7, z, 0.5, 0.5, 0.5, EGLOW);
    for (let k = 0; k < 4; k++) P(w, x, 34 + k * 4, z + 5.05, 1.8, 0.25, 0.1, k % 2 ? 0xd8d2c4 : 0xc0392b);
  }
  // 바지선 (-50, -174): 뜬 판 + 기중기 붐 + 운전실
  const [bx, bz] = [-50, -176];
  w.box(bx, RES_Y - 1.2, bz, 10, 2.2, 20, 0x5a4a3a, { mat: "std:panel", tile: 3 });
  w.box(bx, RES_Y + 1, bz + 5, 4, 3.4, 4, 0xe0a020, { mat: "paint" }); P(w, bx, RES_Y + 3, bz + 6.95, 3, 1, 0.1, 0x2a3a48);
  beam(w, [bx, RES_Y + 4.2, bz + 4], [bx, RES_Y + 20, bz - 8], 0.6, 0xe0a020, { mat: "paint" });
  w.pipe(bx, RES_Y + 20, bz - 8, bx, RES_Y + 8, bz - 8, 0.06, DARK, { col: false }); w.box(bx, RES_Y + 6, bz - 8, 2, 2, 2, 0x5a5e66, { col: false });
  // 부표 줄(수면 경계)
  for (let i = 0; i < 12; i++) { const [x, z] = dP(-46 + (i / 11) * 92, -22); w.sph(x, RES_Y + 0.2, z, 0.5, i % 2 ? 0xe05a2a : 0xf2f0ea, { col: false }); }
}

// ── 절벽 포대 (협곡 동쪽 가장자리): 포곽 셋(파괴 장치)·탄약고·참호 ──
export const GUNS = [[84, -36], [90, -16], [98, 4]];
function battery(w) {
  for (const [x, z] of GUNS) {
    const g = w.h(x + 6, z);
    w.box(x + 4, g - 1, z, 10, 6, 10, 0x8a8478, { mat: "std:concrete", tile: 3 });
    w.box(x + 4, g + 5, z, 11, 1, 11, 0x6a6a5a, { col: false });
    w.box(x - 1.1, g + 2, z, 0.3, 2, 6, 0x1a1a1a, { col: false });
    w.pipe(x - 1, g + 3, z, x - 9, g + 3.6, z, 0.55, 0x3a3e44, { mat: "metal" });
    w.box(x + 4, g + 6, z, 2.4, 1.2, 2.4, ENEMY, { mat: "paint" }); glow(w, x + 4, g + 7.25, z, 0.4, 0.4, 0.4, EGLOW);
  }
  for (const [x, z] of [[140, -40], [150, 0]]) { const g = w.h(x, z); w.box(x, g - 0.5, z, 12, 4, 8, 0x6a6a5a, { mat: "std:concrete", tile: 3 }); w.cone(x, g + 3.4, z, 7, 2.6, 0xb89a6a, { mat: "std:dirt", col: false }); }
  for (const [ax, az, bx, bz] of [[110, -48, 110, -30], [116, -4, 116, 14], [104, 22, 120, 22]]) sandbags(w, ax, az, bx, bz, 0xb89a6a);
  for (const [x, z] of [[132, -52], [146, 14]]) { const g = w.h(x, z); w.cyl(x, g, z, 0.12, 8, DARK); P(w, x + 1.4, g + 6.2, z, 2.6, 1.6, 0.05, ENEMY); glow(w, x + 1.4, g + 6.2, z, 0.8, 0.8, 0.06, EGLOW); }
}

// ── 케이블카: 서쪽 정류장 (14, 50) ↔ 동쪽 정류장 (128, 50), 가운데 멈춘 객차 (파괴 장치) ──
export const CABLE = { w: [14, 50], e: [128, 50], cab: [70, 50] };
function cableCar(w) {
  const Y = PLAT, top = Y + 14;
  for (const [x, z, s] of [[CABLE.w[0], CABLE.w[1], 1], [CABLE.e[0], CABLE.e[1], -1]]) {
    w.box(x, Y, z, 12, 9, 8, 0xc8b898, { mat: "std:concrete", tile: 3 });
    w.box(x, Y + 9, z, 14, 0.6, 9.4, 0x7a3a2a, { col: false });
    for (const d of [-3.2, 3.2]) w.box(x + s * 4, Y + 9, z + d, 1, 6, 1, 0x6a6e76, { mat: "metal" });
    w.box(x + s * 4, Y + 15, z, 1.2, 1.2, 8, 0x6a6e76, { mat: "metal" });
    w.cyl(x - s * 2, Y + 9.6, z, 2, 0.8, 0x5a5e66, { col: false });
    w.box(x - s * 2, Y + 10.4, z, 2.2, 1.4, 2.2, ENEMY, { mat: "paint" }); glow(w, x - s * 2, Y + 11.9, z, 0.4, 0.4, 0.4, EGLOW);
  }
  // 케이블 둘(늘어짐, 충돌 없음 — 가늘다)
  for (const d of [-2.4, 2.4]) wire(w, [CABLE.w[0] + 4, top + 1, CABLE.w[1] + d], [CABLE.e[0] - 4, top + 1, CABLE.e[1] + d], 3.4, 0x2a2c30, 10);
  // 객차: 협곡 한가운데(처짐 아래 매달림)
  const [cx, cz] = CABLE.cab, cy = top + 1 - 3.4 - 6.2;
  w.pipe(cx, cy + 4.6, cz - 2.4, cx, cy + 6.2, cz - 2.4, 0.12, DARK, { col: false }); w.pipe(cx, cy + 4.6, cz + 2.4, cx, cy + 6.2, cz + 2.4, 0.12, DARK, { col: false });
  w.box(cx, cy + 4.2, cz, 1, 0.5, 5.4, DARK, { col: false });
  w.box(cx, cy, cz, 4.4, 3.4, 6, 0xd0402a, { mat: "paint" }); P(w, cx, cy + 1.4, cz, 4.5, 1.3, 5.2, 0x2a3a48);
  w.box(cx, cy + 3.4, cz, 4.8, 0.4, 6.4, 0xe8e2d4, { col: false });
}

// ── 관문 협곡 (슬롯): 방화문 틀 셋(문짝은 임무가 내린다) + 끝의 절벽 벙커(코어) + 입구 망루 ──
export const SLOT_DOORS = [40, 10, -20];
function slotGate(w) {
  for (const x of SLOT_DOORS) {
    for (const z of [157.6, 182.4]) w.box(x, 10, z, 2, 30, 1.4, 0x5a5048, { mat: "std:concrete", tile: 3 });
    w.box(x, 38.6, 170, 2, 1.6, 26, 0x5a5048, { col: false, mat: "std:concrete", tile: 3 });
    glow(w, x, 38.4, 170, 2.1, 0.2, 24, dim(0xff7a1a, 0.5));
  }
  // 슬롯 벽 등(고정)·바닥 유도 띠
  for (let x = -60; x <= 110; x += 14) for (const z of [157.3, 182.7]) { if (Math.abs(lineD(SLOT, x, z) - 12.7) > 2) continue; glow(w, x, slotFloor(x) + 6, z, 1.2, 0.3, 0.1, dim(0xffb050, 0.8)); w.pool(x, slotFloor(x) + 0.1, z + (z > 170 ? -3 : 3), 5, 0xffb050, 0.3); }
  // 절벽 벙커 (-62, 170): 콘크리트 앞벽 + 총안 + 강철문
  w.box(-66, 10, 170, 8, 26, 26, 0x6a6a5a, { mat: "std:concrete", tile: 4 });
  for (const z of [162, 178]) P(w, -61.9, 22, z, 0.2, 1.2, 4, 0x1a1a1a);
  P(w, -61.9, 10, 170, 0.2, 7, 8, 0x4a4e56, { mat: "metal" });
  glow(w, -61.85, 17.6, 170, 0.1, 0.3, 8, dim(EGLOW, 0.6));
  // 입구 망루 (협곡 쪽 끝 위 고원)
  for (const [x, z] of [[96, 128], [128, 150]]) { const g = w.h(x, z); for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) beam(w, [x + u * 2, g, z + v * 2], [x + u * 1.4, g + 9, z + v * 1.4], 0.25, WOOD2, { mat: "std" }); w.box(x, g + 9, z, 4.2, 2.6, 4.2, 0x7a5a3a, { mat: "std:wood", tile: 2 }); w.box(x, g + 11.6, z, 5, 0.4, 5, RUST, { col: false }); }
}

// ── 절벽 거주지 (메사 동쪽 벼랑 선반 56m): 흙벽돌 탑집·사다리, 기관총 둥지 셋(파괴 장치), 바위 처마 ──
export const NESTS = [[-118, 50], [-118, 60], [-118, 70]];
function cliffDwellings(w) {
  const Y = 56;
  pueblo(w, -124, Y, 46, 5, 6, 3, 90, 0.5); pueblo(w, -124, Y, 64, 6, 7, 2, 90, 0.5); pueblo(w, -124, Y, 76, 4, 5, 3, 90, 0.5);
  w.cyl(-121, Y, 55, 2.6, 2.4, ADOBE2, { mat: "std:concrete", tile: 2 });   // 키바(둥근 방)
  for (const [x, z] of NESTS) {
    w.box(x, Y, z, 3.6, 1.6, 3.6, 0xbca57a, { mat: "std:dirt", tile: 1.5 });
    w.pipe(x + 1.5, Y + 2.1, z, x + 4.5, Y + 2.3, z, 0.18, DARK, { col: false });
    w.box(x, Y + 1.6, z, 1.4, 1.2, 1.4, ENEMY, { mat: "paint" }); glow(w, x, Y + 2.85, z, 0.35, 0.35, 0.35, EGLOW);
  }
  // 바위 처마(선반 위로 튀어나온 벼랑)
  boulder(w, -126, 76, 60, 9, 6, 22, 0xb8703f, { ry: 0 });
  for (const z of [44, 58, 72]) beam(w, [-112, PLAT, z], [-115, Y, z], 0.18, WOOD2, { mat: "std", col: false });
  for (const z of [48, 72]) { glow(w, -121, Y + 2.4, z, 0.3, 0.3, 0.3, dim(WARM, 0.8)); }
}

// ── 협곡 마을 (240, 180): 흙벽돌 집 무리, 급수탑, 장터 천막, 작은 교회 ──
function village(w) {
  const r = w.rand;
  for (const [x, z, sx, sz, n, ry] of [[214, 160, 10, 8, 2, 90], [216, 196, 8, 9, 3, 90], [238, 150, 9, 8, 2, 0], [262, 160, 10, 9, 3, 180], [266, 188, 8, 10, 2, 270], [244, 214, 10, 8, 2, 180], [270, 214, 8, 8, 1, 180], [212, 220, 7, 7, 1, 90]]) pueblo(w, x, w.h(x, z), z, sx, sz, n, ry, 0.55);
  const [tx, tz] = [276, 170];
  for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) beam(w, [tx + u * 2.4, PLAT, tz + v * 2.4], [tx + u * 1.6, PLAT + 11, tz + v * 1.6], 0.3, WOOD2, { mat: "std" });
  w.cyl(tx, PLAT + 11, tz, 3.2, 4.6, 0x8a8a8a, { mat: "metal" }); w.cone(tx, PLAT + 15.6, tz, 3.5, 1.4, 0x6a6e76, { mat: "metal" });
  for (const [x, z, c] of [[232, 172, 0xc0392b], [244, 176, 0x2a7aa8], [236, 188, 0xd8a040]]) { for (const [u, v] of [[-1.4, -1.4], [1.4, -1.4], [1.4, 1.4], [-1.4, 1.4]]) P(w, x + u, PLAT, z + v, 0.1, 2.4, 0.1, WOOD2); P(w, x, PLAT + 2.4, z, 3.6, 0.15, 3.6, c); w.box(x, PLAT, z, 2.2, 0.9, 1.2, 0x8a6a48); }
  w.box(258, PLAT, 236, 8, 6, 12, 0xe8e2d4, { mat: "std:concrete", tile: 3 }); w.box(258, PLAT, 229, 3, 11, 3, 0xe8e2d4, { mat: "std:concrete", tile: 3 }); P(w, 258, PLAT + 11, 229, 0.2, 2.4, 0.2, WOOD2); P(w, 258, PLAT + 12.4, 229, 1.4, 0.2, 0.2, WOOD2);
  for (const [x, z] of [[226, 202], [252, 168], [222, 178]]) { w.cyl(x, PLAT, z, 0.12, 5, DARK, { col: false }); glow(w, x, PLAT + 5, z, 0.5, 0.3, 0.5, WARM); w.pool(x, PLAT + 0.1, z, 5, WARM, 0.25); }
  for (let i = 0; i < 6; i++) wreck(w, 228 + r() * 40, 228 + r() * 10, r() * 360, pick(w, [0x8a4a2a, 0x6a5a48, 0x4a5a6a]), { pickup: r() < 0.5 });
}

// ── 강철 아치교 (z 240): 협곡을 건너는 아치 + 매단 상판, 아치 위 폭약(연쇄 장치) ──
export const ARCH_CHARGES = [150, 165, 185, 200];   // 아치 위 폭약 x
function archBridge(w) {
  const x0 = 132, x1 = 218, Z = 240, Y = PLAT, rise = 30, base = 4;
  w.box((x0 + x1) / 2, Y - 2, Z, x1 - x0, 2, 12, 0x6a6e76, { mat: "metal" });
  P(w, (x0 + x1) / 2, Y - 0.02, Z, x1 - x0, 0.06, 10, 0x45474c, { mat: "std:asphalt", tile: 6 });
  for (const s of [-1, 1]) w.box((x0 + x1) / 2, Y, Z + s * 5.8, x1 - x0, 1.1, 0.3, 0x8a3a2a, { mat: "paint" });
  // 아치: 협곡 벽 14m 단에서 솟아 상판 위로
  const ay = (t) => base + Math.sin(Math.PI * t) * (Y - base + rise);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 16; i++) {
      const t0 = i / 16, t1 = (i + 1) / 16, xa = 140 + 70 * t0, xb = 140 + 70 * t1;
      beam(w, [xa, ay(t0) + 10, Z + s * 6.4], [xb, ay(t1) + 10, Z + s * 6.4], 1.3, 0x8a3a2a, { mat: "paint" });
    }
    for (let i = 1; i < 16; i++) { const t = i / 16, x = 140 + 70 * t, y = ay(t) + 10; if (y > Y + 1) beam(w, [x, Y, Z + s * 6.4], [x, y, Z + s * 6.4], 0.25, 0x6a6e76, { mat: "paint", col: false }); else beam(w, [x, y, Z + s * 6.4], [x, Y - 2, Z + s * 6.4], 0.6, 0x8a3a2a, { mat: "paint" }); }
  }
  for (let i = 2; i < 15; i += 2) { const t = i / 16, x = 140 + 70 * t, y = ay(t) + 10; if (y > Y + 2) P(w, x, y, Z, 0.6, 0.6, 12.8, 0x8a3a2a, { mat: "paint" }); }
  for (const x of ARCH_CHARGES) { const t = (x - 140) / 70, y = ay(t) + 10; w.box(x, y + 0.6, Z - 6.4, 1.6, 1.4, 1.6, ENEMY, { mat: "paint" }); glow(w, x, y + 2.05, Z - 6.4, 0.35, 0.35, 0.35, EGLOW); }
  for (const x of [x0 + 2, x1 - 2]) for (const s of [-1, 1]) { w.box(x, Y, Z + s * 6, 1.4, 4, 1.4, 0x8a3a2a, { mat: "paint" }); glow(w, x, Y + 4, Z + s * 6, 0.5, 0.4, 0.5, WARM); }
}

function fob(w) {
  for (const [x, z, ry] of [[-262, 200, 0], [-262, 220, 0], [-262, 240, 0], [-200, 248, 90], [-232, 252, 90]]) tent(w, x, z, 10, 6, 3.6, ry, 0x5a6a48);
  for (const [ax, az, bx, bz] of [[-272, 184, -250, 184], [-210, 184, -190, 184], [-190, 184, -190, 204]]) sandbags(w, ax, az, bx, bz);
  w.cyl(-196, PLAT, 204, 0.25, 18, 0x8a9098, { mat: "metal" }); glow(w, -196, PLAT + 18, 204, 0.5, 0.5, 0.5, 0x5ab0ff);
  w.box(-232, PLAT, 218, 18, 0.08, 18, 0x6a6a5a, { col: false, ao: false, mat: "std:concrete", tile: 4 });
  for (const [x, z] of [[-245, 190], [-240, 190], [-206, 230]]) w.box(x, PLAT, z, 2.2, 1.6, 1.4, 0x5a6a48, { mat: "std:panel", tile: 2 });
}

function backdrop(w) {
  outerGround(w, PLAT + 12, 0xc9a06a, "dirt");
  farRing(w, 720, 1000, 24, (x, z, i) => {
    const r = w.rand, h = 50 + r() * 100, rr = 50 + r() * 90, c = STRATA[i % 7];
    w.cyl(x, PLAT, z, rr, h, c, { col: false, rt: rr * (0.72 + r() * 0.12), mat: "std:rock", tile: 30 });
    if (r() < 0.6) w.cyl(x + rr * 0.8, PLAT, z + rr * 0.4, rr * 0.35, h * 0.85, STRATA[(i + 2) % 7], { col: false, rt: rr * 0.24, mat: "std:rock", tile: 20 });
  });
}

function build(w) {
  const saved = w.rand;
  w.rand = rng(DEF.seed);
  try {
    w.terrain(height, colorFn, { flat: "dirt", flatTint: "1.4, 1.32, 1.16", rockTint: "1.32, 0.8, 0.55", rockLo: 0.2, rockHi: 0.4, seg: Math.round(((w.size + 260) / 560) * (w.quality === "low" ? 200 : 300)) });
    w.water(WATER_Y, 0x2a7a78);
    reservoir(w);
    fob(w); dam(w); powerhouse(w); intakes(w); battery(w); cableCar(w); slotGate(w); cliffDwellings(w); village(w); archBridge(w);
    // 길
    const inG = (x, z, m = 0) => lineD(GORGE, x, z) < 40 + m || Math.hypot((x - RES.x) / RES.rx, (z - RES.z) / RES.rz) < 1.25 || lineD(UP, x, z) < 38;
    for (const i of [0, 4, 6]) ribbon(w, LANES[i].pts, i === 6 ? 10 : 7, i === 6 ? 0x45474c : 0xb8946a, i === 6 ? { line: 0xe8c040, skip: (x, z) => inG(x, z) } : { mat: "std:dirt", tile: 4, skip: (x, z) => inG(x, z) });
    ribbon(w, [[-12, 40], [-20, -30], [-28, -50]], 8, 0x45474c, { line: 0xe8c040, skip: (x, z) => inG(x, z, -6) });
    ribbon(w, [[70, -98], [110, -60], [125, -18], [200, -100], [260, -170]], 8, 0x45474c, { line: 0xe8c040, skip: (x, z) => inG(x, z, -6) });
    const sp = new Space(LANES.map((l) => l.pts), ZONES[DEF.id] || [], { def: DEF });
    poles(w, LANES[6].pts, 12, 34, { skip: (x, z) => inG(x, z) || sp.zone(x, z, -6) });
    for (const k of [[-230, 220, 60], [-95, 60, 36], [240, 190, 50], [128, -18, 44], [14, 50, 12], [128, 50, 12], [175, 240, 48], [-62, 170, 12], [96, 128, 6], [128, 150, 6], [140, -40, 9], [150, 0, 9]]) sp.take(...k);
    for (const m of MESAS) sp.take(m[0], m[1], m[3] * 0.92);
    const F = flora(w), r = w.rand;
    scatter(w, sp, 20, 545, (x, z) => {
      if (inG(x, z, 4) || lineD(SLOT, x, z) < 20) return 0;
      const k = r(), far = Math.max(Math.abs(x), Math.abs(z)) > 330;
      if (k < 0.3) { if (!sp.free(x, z, 2)) return 0; cactus(w, x, z, 4 + r() * 6); return 3; }
      if (k < 0.55) { if (!sp.free(x, z, 3)) return 0; for (let i = 0; i < 4; i++) F.bush(x + (r() - 0.5) * 9, z + (r() - 0.5) * 9, 0.8 + r() * 0.6, mix(0x8a8a4a, 0x6a7a3a, r())); F.rock(x, z, 1 + r() * 1.6, pick(w, ROCK)); return 5; }
      if (k < 0.72) { if (!sp.free(x, z, 8)) return 0; const g = w.h(x, z); boulder(w, x, g + 1.5, z, 4 + r() * 4, 2.5 + r() * 3, 4 + r() * 4, pick(w, ROCK), { ry: r() * 180 }); return 9; }
      if (k < 0.86) { if (!sp.free(x, z, 10)) return 0; const n = 2 + ((r() * 3) | 0); for (let i = 0; i < n; i++) hoodoo(w, x + (r() - 0.5) * 14, z + (r() - 0.5) * 14, 9 + r() * 16, 1.6 + r() * 1.3); return 12; }
      if (k < 0.92 && !far) { if (!sp.free(x, z, 4)) return 0; wreck(w, x, z, r() * 360, pick(w, [0x8a4a2a, 0x6a5a48, 0x4a5a6a]), { pickup: r() < 0.5 }); return 5; }
      if (!sp.free(x, z, 3)) return 0; F.snag(x, z, 0.8 + r() * 0.4); return 3;
    }, { ring: 545 });
    // 협곡 중간 단: 바위·덤불
    for (let i = 1; i < GORGE.length; i++) {
      const [ax, az] = GORGE[i - 1], [bx, bz] = GORGE[i], L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L;
      for (let d = 0; d < L; d += 12) for (const s of [-1, 1]) { const x = ax + ux * d + uz * 26 * s, z = az + uz * d - ux * 26 * s; if (sp.lane(x, z, -6) || Math.hypot(x - 175, z - 240) < 40 || Math.hypot(x - D0[0], z - D0[1]) < 60) continue; if (r() < 0.5) F.rock(x, z, 1.2 + r() * 1.8, pick(w, ROCK)); else F.bush(x, z, 1, 0x7a8a48); }
    }
    for (const l of LANES) lanes(w, [l], { minY: l.minY ?? -50 });
    backdrop(w);
  } finally { w.rand = saved; }
}

const DEF = {
  id: "canyon_r3",
  name: "협곡 댐 요새",
  desc: "적 협곡의 마지막 경계. 저수지를 막은 중력 댐과 발치의 발전소, 협곡을 건너는 케이블카와 강철 아치교, 벼랑 선반의 절벽 거주지와 관문 협곡을 뚫는다",
  region: { base: "canyon", ops: [8, 12] },
  size: 300,
  ceiling: 210,
  seed: 5303,
  env: {
    sky: { top: 0x3a5aa8, horizon: 0xffc08a, bottom: 0xc79a78 }, sunDir: [0.5, 0.34, -0.66], sunColor: 0xffb878, sun: 3.4,
    hemi: 0.52, hemiSky: 0xb8c8f8, hemiGround: 0x8a5a3a, cloud: 0.5, cloudLit: 0xffe8d0, cloudDark: 0xa08088,
    fog: { color: 0xe8be96, near: 300, far: 2000 }, exposure: 1.0, horizonGlow: 0x8a3a20, glow: 1.8,
  },
  spawn: { pos: [-230, PLAT + 0.4, 212], yaw: -45 },
  build,
  tracks: [],
  tracking: [],
  combat: { blue: [-230, 220], red: [200, -150], depots: [[-95, 60], [128, -18], [240, 180], [-12, 40]] },
  boss: { pos: [240, 80, -200] },
};

export default DEF;
