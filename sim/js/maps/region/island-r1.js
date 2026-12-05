// 지역 맵: 화산섬 해안 — 어촌과 절벽 (돌파 작전 1~5단계)
//  화산섬 남서 해안. 남쪽 만(라군)을 끼고 돌담 어촌과 사탕수수 농장이 앉았고, 북서쪽은 높이 30m 현무암 절벽 고원이 바다로 떨어진다
//  · 남서: 아군 상륙 해변(출발)   · 서: 어촌 항구(적 고속정) · 돌담 마을(종탑·물탱크)   · 서쪽 끝: 등대 곶
//  · 북서: 절벽 고원 해안포 넷   · 가운데: 사탕수수 농장과 협궤 철도   · 남: 산호 라군(기뢰 부표)
//  · 북동: 해안 방벽 길(방폭문 셋 → 지휘 벙커) · 야자 언덕 레이더. 북동 모서리 밖은 돌파 작전 요새 자리(섬 안쪽 화산 기슭)라 비운다
//  구역·장치: strikezones.js island_r1 · 비행로: strikelanes.js island_r1 (이 파일의 LANES 와 같은 값)
import * as THREE from "../../../vendor/three.module.min.js";
import { fbm, sm } from "../canyon-terrain.js";
import { flora, beam } from "../canyon-kit.js";
import { palmKit, hut, gulls, boatParts } from "../island-kit.js";
import { M } from "../canyon-kit.js";
import { ZONES } from "../../modes/strikezones.js";
import { rng } from "../../config.js";
import { glow, P, dim, mix, pick, Space, scatter, lanes, ribbon, poles, tent, sandbags, wreck, rails, farRing, segD, polyD, DEG, lattice } from "./rkit.js";

export const WATER_Y = 0, SEA = -6, RAIL_Y = 6;
// 협궤 철도(사탕수수 운반): 서쪽 해안 → 농장 → 동쪽 해안 마을 — strikezones.js island_r1 "사탕수수 농장" track 과 같은 값
export const TRACK = [[-250, 10], [100, 10], [150, 30], [190, 90], [205, 190]];
// 평평한 자리 [x, z, 반경, 높이]
const FL = [[-230, 215, 44, 4], [-92, 150, 30, 3], [-160, 60, 40, 7], [-252, -50, 26, 16], [140, 56, 34, RAIL_Y], [60, 52, 26, 4], [235, -30, 20, 18], [-150, 232, 28, 3]];
const HILLS = [[235, -30, 20, 62, 18], [-30, -60, 18, 64, 16], [120, -200, 20, 70, 22], [30, 250, 10, 30, 9]];
// 고원 위 오름(작은 기생 화산, 꼭대기에 얕은 분화구) [x, z, 밑 반경, 높이(고원 위)]
export const OREUMS = [[-212, -118, 34, 15], [-28, -196, 30, 12], [-150, -128, 22, 8]];
const BAY = { x: 60, z: 150, rx: 120, rz: 78 };
const bayE = (x, z) => ((x - BAY.x) / BAY.rx) ** 2 + ((z - BAY.z) / BAY.rz) ** 2;
// 해안 방벽 길(사각 평탄면 x 40..190 · z -130..-70, 높이 8)
const WALLY = 8;
export function height(x, z) {
  const n = fbm(x * 0.006 + 21, z * 0.006 + 4, 3), n2 = fbm(x * 0.03 + 5, z * 0.03 + 8, 2);
  let h = 6 + (n - 0.5) * 9 + (n2 - 0.5) * 1.4;
  h += 18 * sm(380, 560, Math.max(Math.abs(x), Math.abs(z))) * (0.4 + n);
  for (const [hx, hz, rt, rb, top] of HILLS) { const d = Math.hypot(x - hx, z - hz) + (n2 - 0.5) * 6; if (d < rb) h = h + (top - h) * (sm(rb, rt, d) ** 1.3); }
  // 북서 절벽 고원(x -290..40 · z -235..-95, 꼭대기 30): 안쪽(남·동)은 긴 비탈
  const nb = fbm(x * 0.011 + 5, z * 0.011 + 9, 2) - 0.5;
  const dx = Math.max(Math.abs(x + 125) - 165 + nb * 40, 0), dz = Math.max(Math.abs(z + 165) - 70 + nb * 36, 0), dp = Math.hypot(dx, dz);
  if (dp < 40) h = h + (30 + (n - 0.5) * 7 + (n2 - 0.5) * 1.5 - h) * sm(40, 0, dp);
  for (const [ox, oz, orr, oh] of OREUMS) { const d = Math.hypot(x - ox, z - oz); if (d < orr) { const t = 1 - d / orr; h += oh * Math.min(1, t * 1.6) ** 1.5 - oh * 0.35 * sm(orr * 0.3, 0, d); } }
  for (const [fx, fz, fr, fy] of FL) { const d = Math.hypot(x - fx, z - fz); if (d < fr + 24) h = fy + (h - fy) * sm(fr, fr + 24, d); }
  { const kx = sm(30, 40, x) * sm(200, 190, x), kz = sm(-142, -130, z) * sm(-58, -70, z); h = h + (WALLY - h) * kx * kz; }
  // 철도 둑
  const dr = polyD([TRACK], x, z);
  if (dr < 22) h = h + (RAIL_Y - h) * sm(22, 7, dr);
  // 바다: 서쪽 · 남쪽 · 북서 절벽 밑 · 남쪽 만
  //  해안선은 굽이친다(곶·작은 만). 등대 곶은 바다로 내민다
  const cw = (fbm(z * 0.009 + 3, 1.7, 2) - 0.5) * 40, cs = fbm(x * 0.009 + 9, 4.1, 2) * 30, cn = -fbm(x * 0.01 + 2, 7.3, 2) * 26;
  const capeK = sm(26, 50, Math.hypot(x + 256, z + 50));
  const be = bayE(x, z) + (fbm(x * 0.016 + 4, z * 0.016 + 6, 2) - 0.5) * 0.3;
  const sea = Math.max(sm(-266 + cw, -288 + cw, x) * capeK, sm(256 + cs, 280 + cs, z), sm(-231 + cn, -243 + cn, z) * sm(96, 70, x + cn), sm(1.06, 0.82, be));
  return h + (SEA - h) * sea;
}
const _c = new THREE.Color(), _d = new THREE.Color();
const cmix = (a, b, t) => _c.set(a).lerp(_d.set(b), Math.max(0, Math.min(1, t))).getHex();
function colorFn(x, y, z, slope) {
  const n = fbm(x * 0.02 + 3, z * 0.02 + 5, 2), n2 = fbm(x * 0.09 + 9, z * 0.09 + 2, 2);
  if (y < -0.6) return cmix(0xd8c89a, 0x7ab0a0, sm(-0.6, -4, y));                 // 얕은 물 밑 모래
  if (y < 2.4) return cmix(0xf0e2b8, 0xe2d2a0, n2);                                 // 흰 모래 해변
  if (slope > 0.5) return cmix(0x3e3a38, 0x55504a, n2);                             // 현무암 절벽
  if (slope > 0.3) return cmix(0x6a6a48, 0x4e5a3a, n2);
  // 사탕수수 밭: 줄무늬
  if (x > 96 && x < 214 && z > 26 && z < 110 && Math.hypot(x - 140, z - 56) > 14) return (Math.floor((x + z * 0.3) / 3) % 2) ? cmix(0x8ac04a, 0x9ad05a, n) : cmix(0x6a9a3a, 0x7aa844, n);
  if (y > 24) return cmix(0x6a8a3a, 0x7a8a48, n);
  return cmix(cmix(0x4f9a38, 0x63a842, n), 0x8a9a48, sm(0.6, 0.8, n2) * 0.6);
}

// ── 주 비행로 — strikelanes.js island_r1 과 같은 값 ──
export const LANES = [
  { pts: [[-230, 212], [-160, 150], [-150, 60], [-80, 40], [20, 40], [120, -20], [200, -60], [260, -170]], color: 0x5ff0ff },   // 해안 도로: 해변 ↔ 마을 ↔ 북동(요새)
  { pts: [[-250, 10], [100, 10], [150, 30], [190, 90], [205, 190]], color: 0xffe14a },                                           // 협궤 철도
  { pts: [[-230, 212], [-262, 120], [-252, -50], [-200, -140], [-110, -185]], color: 0x7dffa0 },                                // 서쪽 해안: 등대 곶 ↔ 절벽 고원
  { pts: [[-110, -185], [-10, -150], [100, -150], [200, -100]], color: 0xff7ad6 },                                               // 고원 → 해안 방벽 길 동쪽 입구
  { pts: [[200, -100], [66, -100]], color: 0xff7ad6 },                                                                           // 해안 방벽 길 안(방폭문 셋 → 지휘 벙커)
  { pts: [[-150, 232], [-92, 150], [-40, 80], [60, 52], [150, 80], [205, 190]], color: 0xb08aff },                              // 만 둘레: 항구 ↔ 라군 ↔ 농장
  { pts: [[200, -100], [235, -30], [205, 190]], color: 0xffb04a },                                                               // 동쪽: 레이더 언덕
];

export const ENEMY = 0x6a2a24, EGLOW = 0xff4a2a, WARM = 0xffd9a0, BASALT = 0x3e3c3c, BASALT2 = 0x55524e, LIME = 0xece6d8, THATCH = 0xb8964a, TILE = 0x3f6f8a;
export const mark = (w, x, y, z, s = 1.4) => { w.box(x, y, z, s, 0.8, s, ENEMY, { mat: "paint" }); glow(w, x, y + 0.85, z, 0.3, 0.3, 0.3, EGLOW); };
export const place = (w, parts, x, y, z, ry = 0) => { const base = M(x, y, z, 1, 1, 1, 0, ry * DEG, 0); for (const [g, m, c] of parts) w.mesh(g, m ? base.clone().multiply(m) : base, c, "paint"); };
// 현무암 돌담(낮다, 충돌 있음)
export function stoneWall(w, ax, az, bx, bz, h = 1.3, skip) {
  const L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(L / 4)), ry = Math.atan2(bx - ax, bz - az) / DEG;
  for (let i = 0; i < n; i++) { const x = ax + (bx - ax) * (i + 0.5) / n, z = az + (bz - az) * (i + 0.5) / n; if (skip && skip(x, z)) continue; w.box(x, w.h(x, z) - 0.2, z, 1.1, h + ((i * 7) % 3) * 0.12, L / n + 0.2, i % 2 ? BASALT : BASALT2, { ry, mat: "std:rock", tile: 1.5 }); }
}
// 제주식 돌집: 현무암 벽 + 초가(또는 슬레이트) 지붕
export function stoneHouse(w, x, z, sx, sz, ry, roof = THATCH) {
  const y = w.h(x, z), c = Math.cos(ry * DEG), s = Math.sin(ry * DEG);
  w.box(x, y - 0.3, z, sx, 3.2, sz, BASALT2, { ry, mat: "std:rock", tile: 2 });
  w.box(x, y + 2.9, z, sx + 1, 0.4, sz + 1, roof, { ry, mat: "std", col: false });
  w.blob(x, y + 3.4, z, sx * 0.55, 1.5, sz * 0.55, roof, { ry, mat: "std", col: false });
  w.col.addBox(new THREE.Vector3(x, y + 3.6, z), new THREE.Vector3(sx * 0.45, 0.9, sz * 0.45), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry * DEG));
  P(w, x + s * (sz / 2 + 0.05), y + 0.2, z + c * (sz / 2 + 0.05), 1.1, 2, 0.1, 0x4a3424, { ry });
  P(w, x + s * (sz / 2 + 0.05) + c * sx * 0.28, y + 1.2, z + c * (sz / 2 + 0.05) - s * sx * 0.28, 1, 0.9, 0.1, 0x2a4a5a, { ry, mat: "paint" });
}
export function watchtower(w, x, z, h = 9, c = 0x6a5a3a) {
  const y = w.h(x, z);
  for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) beam(w, [x + u * 1.8, y, z + v * 1.8], [x + u * 1.3, y + h, z + v * 1.3], 0.25, c, { mat: "std:wood" });
  w.box(x, y + h, z, 3.4, 2.2, 3.4, c, { mat: "std:wood", tile: 2 }); w.box(x, y + h + 2.2, z, 4.2, 0.35, 4.2, THATCH, { col: false });
}

// ── 아군 상륙 해변(출발): 상륙정 둘, 천막, 모래주머니, 신호 기둥 ──
function beach(w) {
  for (const [x, z, ry] of [[-214, 252, 160], [-196, 256, 175]]) { w.box(x, -0.6, z, 6, 2.4, 12, 0x5a6a48, { ry, mat: "paint" }); w.box(x - Math.sin(ry * DEG) * 6.4, -0.4, z - Math.cos(ry * DEG) * 6.4, 5.6, 0.4, 3, 0x4a5a3a, { ry: ry + 0, rx: 30, mat: "paint" }); }
  for (const [x, z, ry] of [[-252, 206, 0], [-252, 226, 0], [-212, 196, 90]]) tent(w, x, z, 10, 6, 3.6, ry, 0x5a6a48);
  for (const [ax, az, bx, bz] of [[-262, 186, -240, 186], [-222, 186, -200, 186]]) sandbags(w, ax, az, bx, bz);
  w.cyl(-200, 4, 214, 0.25, 16, 0x8a9098, { mat: "metal" }); glow(w, -200, 20, 214, 0.5, 0.5, 0.5, 0x5ab0ff);
}

// ── 어촌 항구: 돌 부두(x -64..-54), 방파제, 적 고속정 셋(파괴 장치), 어구 창고, 어선들 ──
export const BOATS = [[-45, 128], [-45, 150], [-45, 172]];
function harbor(w) {
  w.box(-59, SEA, 152, 10, 8, 84, BASALT2, { mat: "std:concrete", tile: 4 });   // 부두 윗면 y 2
  for (let z = 114; z < 192; z += 8) { w.cyl(-54, SEA, z, 0.5, 8.9, 0x3a3a3a, { mat: "paint" }); }
  // 방파제(부두 남쪽 끝에서 동쪽으로) + 빨간 등대
  for (let i = 0; i < 9; i++) { const x = -60 + i * 5.5, z = 196 + i * 1.6; w.box(x, SEA, z, 6, 7.4, 6, i % 2 ? 0x8a8a84 : 0x7a7a74, { ry: 17, mat: "std:concrete", tile: 3 }); }
  w.cyl(-12, 1.4, 210, 1.4, 7, 0xe0392b, { mat: "paint" }); glow(w, -12, 8.4, 210, 1, 0.8, 1, WARM);
  for (const [x, z] of BOATS) {
    w.box(x, -0.4, z, 3, 1.6, 10, 0x4a5058, { mat: "paint" }); w.box(x, 1.2, z + 1.4, 2.2, 1.4, 3, 0x3a4048, { mat: "paint" });
    P(w, x, 2.6, z + 1.4, 2, 0.1, 2.6, 0x1a2a3a, { mat: "glass" }); beam(w, [x, 2.6, z - 3], [x, 3.6, z - 5], 0.3, 0x2a2a2a, { col: false });
    mark(w, x, 2.6, z - 1.6);
  }
  for (const [x, z, ry, c] of [[-30, 120, 30, 0x2a9d8f], [-20, 178, 80, 0xd9772f], [-36, 196, 120, 0x3a7bd0]]) { place(w, boatParts("fish", c), x, WATER_Y + 0.2, z, ry); w.col.addBox(new THREE.Vector3(x, WATER_Y + 1.2, z), new THREE.Vector3(2.6, 1.5, 3.4), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry * DEG)); }
  // 어구 창고 · 그물 말리는 대 · 통발 더미
  for (const [x, z] of [[-90, 126], [-90, 176]]) { w.box(x, 2.8, z, 12, 5, 9, LIME, { mat: "std:concrete", tile: 2 }); w.box(x, 7.8, z, 13, 0.5, 10, TILE, { mat: "paint", col: false }); w.col.addBox(new THREE.Vector3(x, 8, z), new THREE.Vector3(6.5, 0.3, 5)); }
  for (const z of [140, 162]) { for (const x of [-80, -70]) w.cyl(x, 3, z, 0.2, 3, 0x6a4a2c, { mat: "std" }); P(w, -75, 4.6, z, 10, 1.6, 0.06, 0x3a5a4a, { mat: "paint" }); }
  for (let i = 0; i < 6; i++) w.box(-104 + (i % 3) * 2.4, 3, 150 + (i >> 1) * 2, 2, 1.2, 1.6, 0x5a3a2a, { mat: "std:wood", tile: 1 });
}

// ── 돌담 마을: 현무암 돌집, 돌담 골목, 종탑(중계기) · 물탱크(사수 장치) ──
export const VTOWER = [-174, 46], VTANK = [-142, 76];
function village(w, sp) {
  const Y = 7;
  // 종탑: 돌 기둥 + 종 + 중계기
  w.box(VTOWER[0], Y - 0.3, VTOWER[1], 4.4, 14.3, 4.4, LIME, { mat: "std:concrete", tile: 2 });
  for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) w.box(VTOWER[0] + u * 1.8, Y + 14, VTOWER[1] + v * 1.8, 0.8, 3, 0.8, LIME, { mat: "std:concrete" });
  w.box(VTOWER[0], Y + 17, VTOWER[1], 5, 0.6, 5, TILE, { mat: "paint" }); w.sph(VTOWER[0], Y + 15.4, VTOWER[1], 0.9, 0xb08a3a, { mat: "metal" });
  mark(w, VTOWER[0], Y + 17.6, VTOWER[1]); w.box(VTOWER[0] + 1.6, Y + 17.6, VTOWER[1], 0.2, 2.6, 0.2, 0x2a2a2a, { col: false });
  // 물탱크: 콘크리트 다리 넷 + 둥근 통
  for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) w.box(VTANK[0] + u * 2.2, Y, VTANK[1] + v * 2.2, 0.8, 8, 0.8, 0x9a9a92, { mat: "std:concrete" });
  w.cyl(VTANK[0], Y + 8, VTANK[1], 3.4, 4.2, 0xd8d4c8, { mat: "paint" }); w.cone(VTANK[0], Y + 12.2, VTANK[1], 3.6, 1.2, 0x8a8a84, { mat: "paint", col: false });
  mark(w, VTANK[0], Y + 13.4, VTANK[1]);
  // 돌집과 돌담 골목
  const homes = [[-188, 70, 0], [-176, 84, 90], [-150, 92, 0], [-130, 62, 90], [-128, 40, 0], [-152, 30, 90], [-190, 34, 0], [-200, 56, 90], [-118, 86, 0]];
  for (const [x, z, ry] of homes) if (!sp.lane(x, z, -6)) stoneHouse(w, x, z, 8, 6, ry, (x + z) % 3 ? THATCH : TILE);
  const gap = (x, z) => sp.lane(x, z, -6) || Math.hypot(x - VTOWER[0], z - VTOWER[1]) < 6 || Math.hypot(x - VTANK[0], z - VTANK[1]) < 6;
  for (const [ax, az, bx, bz] of [[-206, 22, -206, 96], [-206, 96, -112, 96], [-112, 96, -112, 22], [-112, 22, -206, 22], [-182, 22, -182, 96], [-206, 60, -112, 60]]) stoneWall(w, ax, az, bx, bz, 1.2, gap);
  // 돌하르방 둘(마을 어귀)
  for (const [x, z] of [[-214, 66], [-214, 52]]) { const y = w.h(x, z); w.box(x, y, z, 1.2, 2.2, 1, BASALT, { mat: "std:rock", tile: 1 }); w.sph(x, y + 2.7, z, 0.75, BASALT, { mat: "std:rock", sy: 1.2 }); w.cyl(x, y + 3.4, z, 0.6, 0.5, BASALT, { col: false, mat: "std:rock" }); }
}

// ── 등대 곶(높이 16 언덕): 흰 등대(꼭대기 레이더) · 무선탑 · 탐조등 벙커 (파괴 장치) ──
export const CAPE = { light: [-258, -52], mast: [-240, -34], bunker: [-236, -66] };
function cape(w) {
  const Y = 16, [lx, lz] = CAPE.light, [mx, mz] = CAPE.mast, [bx, bz] = CAPE.bunker;
  w.cyl(lx, Y - 0.5, lz, 3.6, 3, 0xd8d4c8, { mat: "std:concrete" });
  w.cyl(lx, Y + 2.5, lz, 3.0, 20, 0xf2f0ea, { rt: 2.4, mat: "paint" });
  for (const y of [8, 15]) P(w, lx, Y + y, lz, 6.4, 1.6, 0.1, 0xe0392b, { mat: "paint" });   // 빨간 띠(정면)
  w.cyl(lx, Y + 22.5, lz, 3.4, 0.5, 0x3a3a3a, { mat: "metal" });
  w.cyl(lx, Y + 23, lz, 2.2, 3.4, 0x9ad0e0, { mat: "glass" }); glow(w, lx, Y + 24, lz, 1.4, 1.4, 1.4, WARM);
  w.cone(lx, Y + 26.4, lz, 2.6, 2.4, 0xe0392b, { mat: "paint" });
  w.box(lx, Y + 28.8, lz, 4, 0.5, 0.8, 0x4a5a4a, { ry: 30, mat: "metal" }); mark(w, lx, Y + 29.3, lz, 1.2);
  // 등대지기 집
  stoneHouse(w, lx + 14, lz + 8, 9, 6, 90, TILE);
  lattice(w, mx, Y, mz, 18, 1.6, 0x8a9098); mark(w, mx, Y + 18.4, mz, 1.2);
  for (const [ax, az] of [[mx - 8, mz - 8], [mx + 8, mz + 8], [mx - 8, mz + 8]]) w.pipe(mx, Y + 16, mz, ax, w.h(ax, az), az, 0.04, 0x2a2a2a, { col: false });
  w.box(bx, Y - 1, bz, 7, 4.2, 7, 0x8a8478, { mat: "std:concrete", tile: 3 }); w.box(bx, Y + 3.2, bz, 3, 1.2, 3, 0x3a3a3a, { mat: "metal" });
  glow(w, bx - 1.6, Y + 3.8, bz, 0.1, 1, 1, WARM); mark(w, bx, Y + 4.4, bz, 1.2);
  for (const [ax, az, bx2, bz2] of [[-246, -76, -226, -76], [-226, -76, -226, -58]]) sandbags(w, ax, az, bx2, bz2);
}

// ── 절벽 고원 해안포(꼭대기 30, 북쪽 끝 z -222): 콘크리트 포곽 넷(연쇄 장치), 참호, 관측소 ──
export const GUNS = [[-165, -222], [-135, -222], [-105, -222], [-75, -222]];
function cliffGuns(w) {
  const Y = 30;
  for (const [x, z] of GUNS) {
    w.box(x, Y - 1, z, 12, 6, 9, 0x8a8478, { mat: "std:concrete", tile: 3 });
    w.box(x, Y + 5, z, 13, 0.8, 10, 0x6a7a48, { mat: "std:grass", col: false });
    P(w, x, Y + 1.6, z - 4.55, 7, 1.6, 0.1, 0x1a1a1a);
    beam(w, [x, Y + 2.4, z - 3], [x, Y + 2.8, z - 11], 0.8, 0x4a4e44, { mat: "metal" });
    mark(w, x, Y + 5.8, z);
  }
  // 포곽을 잇는 참호(남쪽) · 관측소
  for (let x = -172; x < -66; x += 4) sandbags(w, x, -210, x + 4, -210, 0x9a9070);
  w.box(-40, Y - 1, -214, 8, 5, 8, 0x8a8478, { mat: "std:concrete", tile: 3 }); P(w, -40, Y + 2.4, -218.05, 6, 1, 0.1, 0x1a1a1a);
  watchtower(w, -190, -206, 9);
}

// ── 절벽 고원: 오름 분화구 테두리 돌, 밭담(돌담 밭 조각), 옛 봉수대·진지 터, 방목장 ──
function plateau(w, sp) {
  const r = w.rand, F = flora(w);
  // 밭담: 고원 남쪽 비탈 아래 밭 조각 넷
  const gap = (x, z) => sp.lane(x, z, -4) || sp.zone(x, z, -2);
  for (const [x0, z0, sx, sz] of [[-250, -170, 46, 34], [-196, -176, 40, 30], [-90, -150, 44, 32], [-40, -150, 30, 34]]) {
    stoneWall(w, x0, z0, x0 + sx, z0, 1.1, gap); stoneWall(w, x0 + sx, z0, x0 + sx, z0 + sz, 1.1, gap); stoneWall(w, x0 + sx, z0 + sz, x0, z0 + sz, 1.1, gap); stoneWall(w, x0, z0 + sz, x0, z0, 1.1, gap);
  }
  // 오름: 분화구 테두리 현무암 · 꼭대기 봉수대(돌 원통)
  for (const [ox, oz, orr] of OREUMS) for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.283 + r(), d = orr * (0.35 + r() * 0.15), x = ox + Math.cos(a) * d, z = oz + Math.sin(a) * d; if (!sp.free(x, z, 2, { zone: false })) continue; F.rock(x, z, 1 + r() * 1.4, BASALT2); }
  { const [ox, oz] = OREUMS[0], y = w.h(ox + 9, oz); w.cyl(ox + 9, y - 0.5, oz, 2.6, 4.4, BASALT2, { rt: 2.0, mat: "std:rock" }); w.cyl(ox + 9, y + 3.9, oz, 1.6, 0.6, 0x2a2a2a, { col: false }); }
  // 옛 진지 터(둥근 돌 성곽, 서쪽 고원 — 무너진 틈 둘)
  for (let i = 0; i < 26; i++) { if (i === 5 || i === 6 || i === 18) continue; const a = (i / 26) * 6.283, x = -236 + Math.cos(a) * 18, z = -190 + Math.sin(a) * 14; if (gap(x, z)) continue; const y = w.h(x, z); w.box(x, y - 0.4, z, 4.6, 3 + (i % 3) * 0.5, 2, BASALT, { ry: -a / DEG + 90, mat: "std:rock", tile: 1.5 }); }
  // 방목장: 나무 울타리 + 말 몇 마리(상자 몸, 충돌 작게)
  for (const [x, z, ry] of [[-60, -170, 30], [-48, -164, 200], [-70, -158, 120], [-56, -150, 80]]) { const y = w.h(x, z), c = Math.cos(ry * DEG), s2 = Math.sin(ry * DEG); w.box(x, y + 0.9, z, 0.9, 1.1, 2.4, x % 2 ? 0x6a4a2c : 0x3a2a1c, { ry, mat: "std" }); w.box(x + s2 * 1.3, y + 1.5, z + c * 1.3, 0.6, 1.2, 0.7, x % 2 ? 0x6a4a2c : 0x3a2a1c, { ry, rx: -30, mat: "std", col: false }); for (const [u, v] of [[-0.3, -0.9], [0.3, -0.9], [-0.3, 0.9], [0.3, 0.9]]) w.box(x + u * c + v * s2, y, z - u * s2 + v * c, 0.18, 0.9, 0.18, 0x2a1c12, { col: false }); }
  // 바람에 누운 나무와 억새 군락
  for (let i = 0; i < 46; i++) { const x = -280 + r() * 310, z = -232 + r() * 130; if (!sp.free(x, z, 3) || height(x, z) < 20) continue; if (r() < 0.45) F.round(x, z, 0.7 + r() * 0.4, 0.24, 0.45); else for (let k = 0; k < 4; k++) F.reed(x + (r() - 0.5) * 7, z + (r() - 0.5) * 7, 1.1 + r() * 0.4, 0xd0c088); }
}

// ── 해안 방벽 길(x 56..166, 벽 z -114 · -86, 높이 15): 방폭문 틀 셋, 서쪽 끝 지휘 벙커(코어) ──
export const WDOORS = [140, 115, 90];
function seawallRoad(w) {
  const Y = WALLY;
  for (const z of [-114, -86]) { w.box(111, Y - 1, z, 110, 15, 2, 0x8a8478, { mat: "std:concrete", tile: 5 }); w.box(111, Y + 14, z, 110, 0.6, 2.6, 0x6a6a5a, { col: false }); for (let x = 60; x <= 164; x += 8) P(w, x, Y + 2, z + (z < -100 ? 1.02 : -1.02), 1.2, 0.3, 0.05, x % 16 ? 0xf3c22c : 0x2c3038); }
  for (const x of WDOORS) { for (const z of [-112.4, -87.6]) w.box(x, Y, z, 2.2, 14, 1.2, 0x5a5e66, { mat: "metal" }); glow(w, x, Y + 13.4, -100, 2.3, 0.2, 24, dim(0xff7a1a, 0.5)); }
  // 지휘 벙커: 흙·야자로 덮은 콘크리트 + 강철문
  w.box(50, Y - 1, -100, 12, 13, 30, 0x8a8478, { mat: "std:concrete", tile: 4 }); w.box(46, Y + 12, -100, 18, 3, 34, 0x5a8a3a, { mat: "std:grass", tile: 4, col: false });
  P(w, 56.1, Y, -100, 0.2, 7, 8, 0x4a4e56, { mat: "metal" }); glow(w, 56.15, Y + 7.6, -100, 0.1, 0.3, 8, dim(EGLOW, 0.6));
  for (let x = 64; x < 166; x += 12) { glow(w, x, Y + 6, -112.9, 1.2, 0.3, 0.1, dim(0xffb050, 0.8)); glow(w, x, Y + 6, -87.1, 1.2, 0.3, 0.1, dim(0xffb050, 0.8)); }
  for (const [x, z] of [[178, -124], [178, -76]]) watchtower(w, x, z, 10, 0x5a5a4a);
}

// ── 사탕수수 농장: 제당소(굴뚝) · 창고 · 협궤 철도 · 화차 ──
function farm(w) {
  const Y = RAIL_Y;
  w.box(122, Y - 0.5, 84, 18, 9, 12, 0xd8c8a8, { mat: "std:concrete", tile: 3 }); w.box(122, Y + 8.5, 84, 19, 0.6, 13, 0x8a3a2c, { mat: "paint", col: false }); w.col.addBox(new THREE.Vector3(122, Y + 8.8, 84), new THREE.Vector3(9.5, 0.3, 6.5));
  w.cyl(110, Y - 0.5, 92, 1.6, 22, 0x9a5a3a, { rt: 1.2, mat: "std:brick" }); w.cyl(110, Y + 21.5, 92, 1.5, 0.6, 0x3a3a3a, { col: false });
  w.box(160, Y - 0.5, 80, 14, 6, 9, 0x8a8478, { mat: "std:corrug", tile: 2 }); w.box(160, Y + 5.5, 80, 15, 0.5, 10, 0x5a6470, { mat: "paint", col: false }); w.col.addBox(new THREE.Vector3(160, Y + 5.8, 80), new THREE.Vector3(7.5, 0.3, 5));
  rails(w, TRACK, { y: RAIL_Y });
  for (const [x, z, ry] of [[-257, 10, 90], [206.2, 197, 8]]) w.box(x, RAIL_Y, z, 2.4, 1.6, 1.4, 0xe0392b, { ry, mat: "paint" });   // 차막이(선로 끝 바깥)
  // 밭 사이 사탕수수 다발(키 큰 풀) — 철도·길 옆은 비운다
  const r = w.rand, F = flora(w);
  for (let i = 0; i < 70; i++) { const x = 100 + r() * 110, z = 30 + r() * 78; if (polyD([TRACK], x, z) < 8 || polyD(LANES.map((l) => l.pts), x, z) < 10 || Math.hypot(x - 140, z - 56) < 16 || (x > 108 && x < 170 && z > 74 && z < 94)) continue; F.reed(x, z, 1.6 + r() * 0.5, 0x8ac04a); }
}

// ── 산호 라군: 수상 방갈로(적 점령) · 잔교 · 기뢰 부표 넷(연쇄 장치) ──
export const BUOYS = [[34, 98], [60, 108], [86, 98], [60, 126]];
function lagoon(w) {
  // 잔교(북쪽 해안 z 72 → 남쪽 z 120, 서쪽 x 20)
  w.box(20, 0.9, 96, 5, 0.5, 52, 0x9a7446, { mat: "std:wood", tile: 2 });
  for (let z = 72; z <= 120; z += 6) for (const s of [-1, 1]) w.cyl(20 + s * 2.2, SEA, z, 0.25, 7.4 - SEA - 6, 0x6a4a2c, { mat: "std" });
  for (const [x, z] of [[11, 92], [11, 110], [29, 104]]) { hut(w, x, 2.2, z, 5, 5, 0, { stilt: 8.2, roof: THATCH }); }
  for (const [x, z] of BUOYS) { w.cyl(x, -0.8, z, 1.3, 2.6, 0xe0392b, { mat: "paint" }); P(w, x, 0.6, z, 2.7, 0.6, 2.7, 0x2a2a2a, { mat: "paint" }); mark(w, x, 1.8, z, 1); }
  // 북쪽 해변: 파라솔·카누
  for (const [x, z] of [[46, 68], [70, 66], [92, 70]]) { const y = w.h(x, z); w.cyl(x, y, z, 0.08, 2.6, 0xe8e0d0, { col: false }); w.cone(x, y + 2.3, z, 2.4, 0.8, (x % 3) ? 0xe94f37 : 0x2f8fd0, { mat: "paint", col: false }); }
  place(w, boatParts("canoe", 0x2a9d8f), 80, WATER_Y + 0.1, 78, 70); place(w, boatParts("canoe", 0xe94f37), 100, WATER_Y + 0.1, 82, 40);
}

// ── 야자 언덕 레이더(꼭대기 18): 레이돔 · 교란 안테나 (사수 장치) ──
export const RADAR = { dome: [228, -26], mast: [246, -38] };
function radarKnoll(w) {
  const Y = 18, [dx, dz] = RADAR.dome, [mx, mz] = RADAR.mast;
  w.box(dx, Y - 0.5, dz, 9, 4.5, 9, 0x8a8478, { mat: "std:concrete", tile: 3 }); w.sph(dx, Y + 7.5, dz, 5.4, 0xf2f0ea, { mat: "paint" }); mark(w, dx, Y + 12.9, dz);
  lattice(w, mx, Y, mz, 16, 1.4, 0x8a9098); mark(w, mx, Y + 16.4, mz, 1.2);
  tent(w, 224, -50, 8, 5, 3, 90, 0x5a6a48); sandbags(w, 214, -12, 240, -12);
}

// ── 바다 위·먼 섬: 작은 바위섬(충돌 없음) · 갈매기 ──
function seascape(w) {
  const r = w.rand, E = 990, FF = 4200;
  for (const b of [[-FF, FF, -FF, -E], [-FF, FF, E, FF], [-FF, -E, -E, E], [E, FF, -E, E]]) w.box((b[0] + b[1]) / 2, WATER_Y - 0.3, (b[2] + b[3]) / 2, b[1] - b[0], 0.26, b[3] - b[2], 0x1f8fb0, { col: false, ao: false, mat: "std" });
  farRing(w, 620, 980, 18, (x, z) => { if (x > 200 && z < -100) return; const rr = 40 + r() * 90, h = 14 + r() * 50; w.cyl(x, SEA, z, rr, h - SEA, mix(0x4a6a3a, 0x5a5a48, r()), { col: false, rt: rr * 0.35, mat: "std:rock", tile: 30 }); });
  for (const [x, z, s] of [[-330, -150, 14], [-320, 60, 9], [-150, 330, 12], [80, 320, 8], [-300, 300, 16]]) w.blob(x, SEA + s * 0.4, z, s, s * 0.9, s * 0.8, BASALT2, { mat: "std:rock", col: false });
  gulls(w, [[-60, 30, 160, 60, 6, 0], [-120, 40, 200, 70, -5, 2], [-200, 46, -150, 80, 7, 4], [60, 26, 120, 50, 5, 1]]);
}

function build(w) {
  const saved = w.rand;
  w.rand = rng(DEF.seed);
  try {
    w.terrain(height, colorFn, { flat: "grass", flatTint: "1.08, 1.14, 0.98", rockTint: "0.85, 0.85, 0.88", rockLo: 0.3, rockHi: 0.5, seg: Math.round(((w.size + 260) / 560) * (w.quality === "low" ? 200 : 300)) });
    w.water(WATER_Y, 0x0f93b2);
    const sp = new Space(LANES.map((l) => l.pts), ZONES[DEF.id] || [], { def: DEF });
    beach(w); harbor(w); village(w, sp); cape(w); cliffGuns(w); plateau(w, sp); seawallRoad(w); farm(w); lagoon(w); radarKnoll(w);
    for (const k of [[-230, 220, 50], [-80, 150, 36], [-160, 60, 54], [-248, -50, 32], [-120, -214, 64], [-40, -214, 12], [110, -100, 70], [136, 70, 50], [40, 96, 40], [236, -32, 30], [-12, 210, 12], [-150, 232, 30]]) sp.take(...k);
    // 길: 해안 도로(포장) · 흙길
    const wet = (x, z) => height(x, z) < 1.2;
    ribbon(w, LANES[0].pts, 9, 0x4a4c50, { line: 0xe8c040, skip: wet });
    for (const i of [2, 4, 5]) ribbon(w, LANES[i].pts, 5, 0xa8946a, { mat: "std:dirt", tile: 4, skip: wet });
    poles(w, LANES[0].pts, 11, 34, { skip: (x, z) => sp.zone(x, z, -6) || wet(x, z) || polyD([TRACK], x, z) < 8 });
    const F = flora(w), palm = palmKit(w), r = w.rand;
    // 해변 야자 줄
    scatter(w, sp, 10, 300, (x, z) => {
      const h = height(x, z);
      if (h < 1.0 || h > 3.4 || !sp.free(x, z, 3)) return 0;
      palm(x, z, 7 + r() * 5, r() * 360, (r() - 0.5) * 0.04); if (r() < 0.4) palm(x + (r() - 0.5) * 5, z + (r() - 0.5) * 5, 6 + r() * 3);
      return 5;
    });
    scatter(w, sp, 14, 545, (x, z) => {
      const h = height(x, z);
      if (h < 3) return 0;
      const k = r(), far = Math.max(Math.abs(x), Math.abs(z)) > 300;
      if (h > 24 && !far) {   // 고원: 낮은 덤불·바위·억새
        if (k < 0.4) { if (!sp.free(x, z, 3)) return 0; F.rock(x, z, 1.2 + r() * 1.6, BASALT2); return 4; }
        if (k < 0.8) { if (!sp.free(x, z, 3)) return 0; for (let i = 0; i < 4; i++) F.reed(x + (r() - 0.5) * 6, z + (r() - 0.5) * 6, 1 + r() * 0.4, 0xc8b878); return 3; }
        return 0;
      }
      if (k < 0.3) { if (!sp.free(x, z, 4)) return 0; for (let i = 0; i < 3; i++) palm(x + (r() - 0.5) * 10, z + (r() - 0.5) * 10, 8 + r() * 6); return 7; }
      if (k < 0.55) { if (!sp.free(x, z, 4)) return 0; for (let i = 0; i < 3; i++) F.round(x + (r() - 0.5) * 10, z + (r() - 0.5) * 10, 0.9 + r() * 0.5, 0.29, 0.6); return 7; }
      if (k < 0.66 && !far) { if (!sp.free(x, z, 8)) return 0; stoneHouse(w, x, z, 7 + r() * 3, 5 + r() * 2, ((r() * 4) | 0) * 90, r() < 0.6 ? THATCH : TILE); return 10; }
      if (k < 0.72 && !far) { if (!sp.free(x, z, 4)) return 0; wreck(w, x, z, r() * 360, pick(w, [0x6a7a5a, 0x8a8a8a, 0x3a5a7a]), { pickup: r() < 0.5 }); return 5; }
      if (k < 0.8 && !far) { if (!sp.free(x, z, 3)) return 0; sandbags(w, x - 3, z, x + 3, z); return 4; }
      if (k < 0.92) { if (!sp.free(x, z, 3)) return 0; F.bush(x, z, 1 + r() * 0.6, mix(0x4a8a34, 0x5a9a3a, r())); F.rock(x + 2, z + 1, 0.8 + r() * 0.6, BASALT2); return 3; }
      return 0;
    }, { ring: 545 });
    for (const l of LANES) lanes(w, [l], { minY: WATER_Y + 0.3 });
    seascape(w);
    void segD; void glow; void dim;
  } finally { w.rand = saved; }
}

const DEF = {
  id: "island_r1",
  real: "coast",   // 반실사 그래픽('높음' 품질만 · realfx.js BIOME · maps/real-kit.js) — 보통·낮음은 예전 그대로
  name: "화산섬 해안",
  desc: "화산섬 남서 해안. 상륙 해변에서 돌담 어촌과 항구의 적 고속정, 등대 곶과 절벽 해안포, 사탕수수 농장의 협궤 철도와 산호 라군을 지나 해안 방벽 길로",
  region: { base: "island", ops: [1, 5] },
  size: 300,
  ceiling: 210,
  seed: 7101,
  env: {
    sky: { top: 0x2a86e8, horizon: 0xd0f0ff, bottom: 0x80d0e0 }, sunDir: [0.55, 0.6, 0.42], sunColor: 0xfff4e0, sun: 3.3,
    hemi: 0.52, hemiSky: 0xcfeaff, hemiGround: 0x8a9a6a, cloud: 0.45, cloudLit: 0xffffff, cloudDark: 0xa8c0d8,
    fog: { color: 0xcdeeff, near: 320, far: 2100 }, exposure: 1.0, glow: 1.9,
  },
  spawn: { pos: [-230, 4.4, 205], yaw: -45 },
  build,
  tracks: [],
  tracking: [],
  combat: { blue: [-230, 210], red: [200, -150], depots: [[-92, 150], [-160, 60], [140, 56], [60, 52]] },
  boss: { pos: [240, 70, -200] },
};

export default DEF;
