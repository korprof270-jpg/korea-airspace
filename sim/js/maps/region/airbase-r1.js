// 지역 맵: 비행기지 외곽 — 레이더 들판 (돌파 작전 1~5단계, V1.9x~)
//  적 공군기지(북동 맵 밖)를 둘러싼 아침 들판. 논밭과 낮은 언덕, 배수로, 국도와 화물 철도가 기지 쪽으로 뻗는다
//  · 남서: 아군 전진 기지(출발)   · 서: 국도 정문 검문소 · 화물역(철도 z 40)   · 북서: 연료 저장소(탱크 넷) · 레이더 언덕(높이 30m, 레이돔·격자탑)
//  · 가운데 북: 방호 벙커 진입로(콘크리트 방벽 사이 방폭문 셋 → 지휘 벙커)   · 북동: 방공 포대 언덕(발사대 셋)
//  · 남·남동: 활주로 접근등 들판(등 막대 줄) · 외곽 마을(교회·급수탑) · 동: 퇴역기 보관소(줄지어 선 낡은 기체들)
//  북동 모서리 밖은 돌파 작전 요새 자리라 비운다 (기지 바깥 담장만 비스듬히 지난다)
//  구역·장치: strikezones.js airbase_r1 · 비행로: strikelanes.js airbase_r1 (이 파일의 LANES 와 같은 값)
import * as THREE from "../../../vendor/three.module.min.js";
import { fbm, sm } from "../canyon-terrain.js";
import { flora, beam } from "../canyon-kit.js";
import { gableRoof, CONC, CONC2, ASPH, WH, YEL, RED, GREY, GREY2, DARK, STEEL, OLIVE, OLIVE2, SAND, CREAM, ROOF, ROOF2, GLASS, AMB } from "../airbase-kit.js";
import { fighter, transport, trainer, uav, car, fuelTruck } from "../airbase-base.js";
import { ZONES } from "../../modes/strikezones.js";
import { rng } from "../../config.js";
import { glow, P, dim, mix, pick, Space, scatter, outerGround, lanes, ribbon, poles, tent, sandbags, wreck, rails, farRing, segD, DEG, lattice, wire } from "./rkit.js";

const RAIL_Z = 40, RAIL_Y = 3;
const CANAL = [[-320, 96], [-200, 84], [-90, 92], [10, 100], [120, 86], [220, 96], [330, 88]];
function lineD(L, x, z) { let d = 1e9; for (let i = 1; i < L.length; i++) d = Math.min(d, segD(x, z, L[i - 1][0], L[i - 1][1], L[i][0], L[i][1])); return d; }
// 평평한 자리 [x, z, 반경, 높이]
const FL = [[-230, 215, 50, 4], [-40, 140, 30, 4], [-100, 54, 36, RAIL_Y], [-200, -40, 40, 6], [40, 240, 44, 5], [230, 40, 46, 4], [10, -40, 62, 6], [110, 130, 24, 3]];
const HILLS = [[-110, -140, 22, 74, 30], [160, -60, 20, 54, 14], [-280, -200, 30, 90, 26], [60, -230, 26, 70, 18], [-260, 40, 18, 50, 10], [280, 230, 30, 80, 16], [-120, 300, 30, 80, 14]];
export function height(x, z) {
  const n = fbm(x * 0.006 + 3, z * 0.006 + 7, 3), n2 = fbm(x * 0.03 + 1, z * 0.03 + 4, 2);
  let h = 4 + (n - 0.5) * 10 + (n2 - 0.5) * 1.2;
  h += 16 * sm(380, 560, Math.max(Math.abs(x), Math.abs(z))) * (0.4 + n);
  for (const [hx, hz, rt, rb, top] of HILLS) { const d = Math.hypot(x - hx, z - hz) + (n2 - 0.5) * 6; if (d < rb) h = Math.max(h, h + (top - h) * (sm(rb, rt, d) ** 1.4)); if (d < rt) h = top; }
  for (const [fx, fz, fr, fy] of FL) { const d = Math.hypot(x - fx, z - fz); if (d < fr + 26) h = fy + (h - fy) * sm(fr, fr + 26, d); }
  // 화물 철도 둑(z 40)
  if (Math.abs(z - RAIL_Z) < 22) { const k = sm(22, 7, Math.abs(z - RAIL_Z)) * sm(-330, -300, x) * sm(220, 190, x); h = h + (RAIL_Y - h) * k; }
  // 배수로
  const dc = lineD(CANAL, x, z);
  if (dc < 14) h = Math.min(h, -3 + (h + 3) * sm(4, 12, dc));
  return h;
}
const _c = new THREE.Color(), _d = new THREE.Color();
const cmix = (a, b, t) => _c.set(a).lerp(_d.set(b), Math.max(0, Math.min(1, t))).getHex();
const CROPS = [0x7aa04a, 0x9ab85a, 0xc8b060, 0x8a6a48, 0x6a9a44, 0xb0a858];
function colorFn(x, y, z, slope) {
  const n = fbm(x * 0.02 + 3, z * 0.02 + 5, 2), n2 = fbm(x * 0.08 + 9, z * 0.08 + 2, 2);
  if (y < 0) return cmix(0x8a7a5a, 0x5a5a3a, sm(0, -3, y));
  if (slope > 0.32) return cmix(0x8a7a5a, 0x6a7a4a, n2);
  // 논밭 조각보: 44m 칸마다 작물 색, 칸 가장자리는 밭둑
  const cx = Math.floor((x + 1000) / 44), cz = Math.floor((z + 1000) / 38), k = (cx * 7 + cz * 13 + ((cx * cz) % 5)) % CROPS.length;
  const fx = ((x + 1000) % 44) / 44, fz = ((z + 1000) % 38) / 38, edge = Math.min(fx, 1 - fx, fz, 1 - fz) < 0.04;
  const far = Math.max(Math.abs(x), Math.abs(z)) > 300 || y > 12;
  if (far) return cmix(0x6a8a44, 0x5a7a3a, n);
  if (edge) return 0x7a8a4a;
  const c = CROPS[k];
  return cmix(c, cmix(c, 0x5a6a34, 0.3), n2 * 0.6);
}

// ── 주 비행로 — strikelanes.js airbase_r1 과 같은 값 ──
export const LANES = [
  { pts: [[-230, 212], [-150, 170], [-40, 140], [60, 60], [150, -20], [240, -120]], color: 0x5ff0ff },   // 국도: 기지 ↔ 검문소 ↔ 북동(적 기지)
  { pts: [[-280, 40], [-100, 40], [60, 40], [150, 40]], color: 0xffe14a },                               // 화물 철도
  { pts: [[-230, 212], [-245, 100], [-200, -40], [-140, -110], [-110, -140]], color: 0x7dffa0 },         // 서쪽 들판: 연료 저장소 ↔ 레이더 언덕
  { pts: [[-110, -140], [-20, -160], [90, -110], [160, -60], [240, -120]], color: 0xff7ad6 },           // 북쪽 능선: 레이더 ↔ 방공 포대
  { pts: [[60, 60], [75, -40], [56, -40], [-35, -40]], color: 0xffb04a },                                // 방호 벙커 진입로
  { pts: [[-230, 212], [-100, 250], [40, 240], [150, 200], [230, 150]], color: 0xb08aff },              // 남쪽 마을길
  { pts: [[30, 130], [270, 130]], color: 0x9fe8ff },                                                     // 접근등 줄
  { pts: [[230, 150], [230, 40], [200, -20], [160, -60]], color: 0x5ff0ff },                             // 동쪽: 퇴역기 보관소 ↔ 방공 포대
  { pts: [[-100, 40], [-90, -40], [-110, -140]], color: 0x7dffa0 },                                      // 화물역 ↔ 레이더 언덕
];

const ENEMY = 0x6a2a24, EGLOW = 0xff4a2a, WARM = 0xffd9a0, BRICK = 0xa85a42;

// 시골집(박공 지붕): (x, z) 크기, ry
function house(w, x, z, L, D, ry, wall = CREAM, roof = ROOF2, h = 4.2) {
  const y = w.h(x, z) - 0.3, s = Math.sin(ry * DEG), c = Math.cos(ry * DEG);
  w.box(x, y, z, L, h, D, wall, { ry, mat: "std:concrete", tile: 3 });
  gableRoof(w, x, y + h, z, L + 1, D + 1.4, 2.6, roof, { ry, mat: "paint" });
  for (const e of [-1, 1]) for (let i = 0; i < Math.floor(L / 3.4); i++) { const u = -L / 2 + 1.7 + i * 3.4; P(w, x + c * u + s * e * (D / 2 + 0.04), y + 1.4, z - s * u + c * e * (D / 2 + 0.04), 1.2, 1.3, 0.08, i % 3 ? GLASS : dim(WARM, 0.6), { ry, mat: i % 3 ? "glass" : "glow" }); }
}
// 철망 담장(낮은 기둥 + 철망 판): 충돌 판 하나
function fence(w, ax, az, bx, bz, h = 3, skip) {
  const L = Math.hypot(bx - ax, bz - az), n = Math.ceil(L / 6), ry = Math.atan2(bx - ax, bz - az) / DEG;
  for (let i = 0; i < n; i++) {
    const t0 = i / n, t1 = (i + 1) / n, x = ax + (bx - ax) * (t0 + t1) / 2, z = az + (bz - az) * (t0 + t1) / 2;
    if (skip && skip(x, z)) continue;
    const y = w.h(x, z), px = ax + (bx - ax) * t0, pz = az + (bz - az) * t0;
    w.cyl(px, w.h(px, pz) - 0.4, pz, 0.08, h + 0.4, GREY2, { col: false, mat: "metal" });
    w.box(x, y, z, 0.06, h, L / n, 0x8a9098, { ry, mat: "glass", ao: false });
    P(w, x, y + h - 0.1, z, 0.1, 0.1, L / n, 0x5a5e66, { ry });
  }
}
function watchtower(w, x, z, h = 9, c = OLIVE2) {
  const y = w.h(x, z);
  for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) beam(w, [x + u * 1.8, y, z + v * 1.8], [x + u * 1.3, y + h, z + v * 1.3], 0.25, c, { mat: "paint" });
  w.box(x, y + h, z, 3.4, 2.4, 3.4, c, { mat: "std:panel", tile: 2 }); w.box(x, y + h + 2.4, z, 4.2, 0.35, 4.2, DARK, { col: false });
}

// ── 아군 전진 기지 (출발) ──
function fob(w) {
  for (const [x, z, ry] of [[-262, 196, 0], [-262, 216, 0], [-262, 236, 0], [-200, 246, 90], [-232, 250, 90]]) tent(w, x, z, 10, 6, 3.6, ry, 0x5a6a48);
  for (const [ax, az, bx, bz] of [[-272, 180, -250, 180], [-210, 180, -190, 180], [-190, 180, -190, 200]]) sandbags(w, ax, az, bx, bz);
  w.cyl(-196, 4, 202, 0.25, 18, 0x8a9098, { mat: "metal" }); glow(w, -196, 22, 202, 0.5, 0.5, 0.5, 0x5ab0ff);
  w.box(-232, 4, 216, 20, 0.08, 20, 0x6a6a5a, { col: false, ao: false, mat: "std:concrete", tile: 4 });
  for (const [x, z] of [[-246, 190], [-241, 190], [-206, 228]]) w.box(x, 4, z, 2.2, 1.6, 1.4, 0x5a6a48, { mat: "std:panel", tile: 2 });
  car(w, -214, 236, 90, OLIVE); car(w, -214, 244, 90, OLIVE2);
}

// ── 정문 검문소 (국도 위 캐노피·차단봉, 관제 초소와 감시탑 — 사수 장치) ──
export const CHECK = { booth: [-30, 154], tower: [-52, 124] };
function checkpoint(w) {
  const x = -40, z = 140, ry = Math.atan2(100, -80) / DEG, y = 4, s = Math.sin(ry * DEG), c = Math.cos(ry * DEG);
  for (const e of [-1, 1]) for (const f of [-1, 1]) { const u = e * 9, v = f * 5; w.box(x + c * u + s * v, y, z - s * u + c * v, 0.8, 7, 0.8, GREY, { ry, mat: "metal" }); }
  w.box(x, y + 7, z, 22, 1, 13, WH, { ry, mat: "paint" }); glow(w, x, y + 6.9, z, 18, 0.1, 9, dim(WARM, 0.6));
  P(w, x + s * 6.6, y + 7.2, z + c * 6.6, 14, 0.6, 0.1, RED, { ry });
  for (const e of [-1, 1]) { const u = e * 3.6; w.box(x + c * u, y, z - s * u, 1.6, 1.2, 2.6, 0xd8d0c0, { ry, mat: "std:concrete" }); w.box(x + c * u - s * 4, y + 1, z - s * u - c * 4, 0.25, 0.25, 7, e > 0 ? RED : WH, { ry, col: false }); }
  // 관제 초소
  const [bx, bz] = CHECK.booth; w.box(bx, y, bz, 5, 3.4, 4, CREAM, { mat: "std:concrete" }); P(w, bx, y + 1.4, bz - 2.05, 4, 1.4, 0.1, GLASS, { mat: "glass" }); w.box(bx, y + 3.4, bz, 6, 0.4, 5, ROOF, { col: false });
  w.box(bx, y + 3.8, bz, 1.4, 0.8, 1.4, ENEMY, { mat: "paint" }); glow(w, bx, y + 4.65, bz, 0.3, 0.3, 0.3, EGLOW);
  const [tx, tz] = CHECK.tower; watchtower(w, tx, tz, 8);
  w.box(tx, y + 10.75, tz, 1.4, 0.8, 1.4, ENEMY, { mat: "paint" }); glow(w, tx, y + 11.6, tz, 0.3, 0.3, 0.3, EGLOW);
  for (const [ax, az, bx2, bz2] of [[-62, 150, -54, 162], [-20, 128, -26, 116], [-14, 150, -6, 142]]) sandbags(w, ax, az, bx2, bz2);
  for (let i = 0; i < 6; i++) w.box(-70 + i * 3, y, 104 + i * 2, 1.2, 1, 1.2, 0xe0e0d8, { mat: "std:concrete", ry: 45 });
}

// ── 화물역 (철도 z 40): 승강장, 역사, 화물 창고, 급수탑, 대피선의 화차들, 하역 갠트리 ──
function station(w) {
  const Y = RAIL_Y;
  w.box(-100, Y, 49, 60, 1.1, 5, CONC, { mat: "std:concrete", tile: 4 }); P(w, -100, Y + 1.1, 46.6, 60, 0.04, 0.3, YEL);
  w.box(-100, Y, 60, 26, 7, 10, 0xd8c8a8, { mat: "std:concrete", tile: 3 }); gableRoof(w, -100, Y + 7, 60, 27, 11.4, 3, ROOF, {});
  for (let i = 0; i < 6; i++) P(w, -112 + i * 4.6, Y + 2.2, 54.9, 1.6, 2, 0.1, i % 2 ? GLASS : dim(WARM, 0.55), { mat: i % 2 ? "glass" : "glow" });
  for (let x = -126; x <= -74; x += 8.6) w.box(x, Y + 1.1, 50.6, 0.3, 4, 0.3, GREY2, { mat: "metal" });
  w.box(-100, Y + 5.1, 49.6, 56, 0.3, 3.6, ROOF2, { col: false });
  // 화물 창고(서쪽) · 급수탑(동쪽)
  w.box(-152, Y, 62, 24, 9, 16, 0x8a8478, { mat: "std:corrug", tile: 3 }); gableRoof(w, -152, Y + 9, 62, 25, 17, 3.4, 0x6a6e76, {});
  for (const x0 of [-158, -146]) P(w, x0, Y, 53.9, 5, 6, 0.1, 0x4a4e56);
  const [tx, tz] = [-66, 62];
  for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) beam(w, [tx + u * 2.4, Y, tz + v * 2.4], [tx + u * 1.8, Y + 11, tz + v * 1.8], 0.3, 0x5a3e26, { mat: "std:wood" });
  w.cyl(tx, Y + 11, tz, 3.4, 4.6, 0x7a5a3a, { mat: "std:wood", tile: 2 }); w.cone(tx, Y + 15.6, tz, 3.7, 1.6, 0x4a4e56, { mat: "metal" });
  // 대피선(z 24)과 화차 다섯
  rails(w, [[-170, 24], [-50, 24]], { y: Y, tie: 0x4a3828, bed: 0x7a6e5e });
  for (let i = 0; i < 5; i++) { const x = -160 + i * 15, c = [0x8a3a2a, 0x3a5a7a, 0x8a3a2a, 0x5a6a48, 0x6a6a6a][i]; w.box(x, Y + 0.9, 24, 13, 3.6, 3, c, { mat: "std:corrug", tile: 2 }); w.box(x, Y + 0.3, 24, 12, 0.6, 2.4, DARK, { col: false }); }
  // 하역 갠트리(철도를 걸침, 거더는 높이 13)
  for (const z of [16, 64]) w.box(-128, Y, z, 1, 13, 1, YEL, { mat: "paint" });
  w.box(-128, Y + 13, 40, 1.4, 1.4, 50, YEL, { mat: "paint" }); w.box(-128, Y + 11.4, 30, 2.6, 1.6, 3, DARK, { col: false });
}

// ── 연료 저장소: 탱크 넷(연쇄 장치), 방유 둑, 배관 선반, 급유 캐노피 ──
export const TANKS = [[-215, -55], [-185, -55], [-215, -25], [-185, -25]];
function fuelFarm(w) {
  const Y = 6;
  for (const [x, z] of TANKS) {
    w.cyl(x, Y, z, 9, 12, 0xe8e4dc, { mat: "paint" }); w.cyl(x, Y + 12, z, 9.2, 0.6, 0xc8c4bc, { rt: 6, col: false });
    P(w, x, Y + 6, z + 9.02, 6, 1.2, 0.1, RED); for (let k = 0; k < 6; k++) beam(w, [x + Math.cos(k) * 9.1, Y, z + Math.sin(k) * 9.1], [x + Math.cos(k + 0.6) * 9.1, Y + 12, z + Math.sin(k + 0.6) * 9.1], 0.12, 0x9a9a9a, { col: false });
    w.box(x, Y + 12.6, z, 1.6, 0.8, 1.6, ENEMY, { mat: "paint" }); glow(w, x, Y + 13.45, z, 0.3, 0.3, 0.3, EGLOW);
  }
  for (const [ax, az, bx, bz] of [[-232, -72, -168, -72], [-232, -8, -168, -8], [-232, -72, -232, -8], [-168, -72, -168, -48], [-168, -32, -168, -8]]) { const L = Math.hypot(bx - ax, bz - az), ry = Math.atan2(bx - ax, bz - az) / DEG; w.box((ax + bx) / 2, Y - 0.4, (az + bz) / 2, 1.2, 1.8, L, CONC2, { ry, mat: "std:concrete", tile: 3 }); }
  for (let x = -228; x <= -172; x += 8) w.box(x, Y, -40, 0.4, 3, 0.4, GREY2, { col: false });
  for (const y of [3, 3.6]) w.pipe(-230, Y + y, -40, -160, Y + y, -40, 0.25, y > 3.2 ? YEL : GREY, { col: false });
  w.box(-150, Y, -40, 12, 0.5, 8, WH, { mat: "paint", col: false }); for (const [u, v] of [[-5, -3], [5, -3], [-5, 3], [5, 3]]) w.box(-150 + u, Y, -40 + v, 0.4, 5, 0.4, GREY, { mat: "metal" });
  w.box(-150, Y + 5, -40, 13, 0.6, 9, RED, { mat: "paint" }); fuelTruck(w, -150, -40, 90);
}

// ── 레이더 언덕(꼭대기 30m): 레이돔 · 격자탑 접시 · 평면 안테나, 운용실 (파괴 장치) ──
export const RADARS = { dome: [-125, -150], tower: [-95, -132], array: [-110, -122] };
function radarHill(w) {
  const Y = 30, [dx, dz] = RADARS.dome, [tx, tz] = RADARS.tower, [ax, az] = RADARS.array;
  w.cyl(dx, Y, dz, 6, 6, CONC, { mat: "std:concrete" }); w.sph(dx, Y + 5, dz, 7, 0xf2f0ea, { mat: "paint" });
  w.box(dx, Y + 12.2, dz, 1.4, 0.8, 1.4, ENEMY, { mat: "paint" }); glow(w, dx, Y + 13.05, dz, 0.3, 0.3, 0.3, EGLOW);
  lattice(w, tx, Y, tz, 18, 3, GREY);
  w.box(tx, Y + 18, tz, 3, 1, 3, DARK, { col: false }); w.pipe(tx, Y + 19.2 - 0.1, tz - 0.28, tx, Y + 19.2 + 0.1, tz + 0.28, 3.2, 0xe0e0d8, { col: false, mat: "paint" });
  w.box(tx, Y + 20.5, tz, 1.2, 0.8, 1.2, ENEMY, { mat: "paint", col: false }); glow(w, tx, Y + 21.35, tz, 0.3, 0.3, 0.3, EGLOW);
  w.box(ax, Y, az, 2, 6, 2, GREY2, { mat: "metal" }); w.box(ax, Y + 6, az, 11, 4, 0.8, 0x4a5a4a, { ry: 20, mat: "std:panel", tile: 2 });
  w.box(ax, Y + 10.2, az, 1.2, 0.8, 1.2, ENEMY, { mat: "paint" }); glow(w, ax, Y + 11.05, az, 0.3, 0.3, 0.3, EGLOW);
  w.box(-104, Y, -152, 10, 3.6, 6, OLIVE, { mat: "std:panel", tile: 2 }); for (const x of [-108, -100]) w.cyl(x, Y + 3.6, -152, 0.4, 1.2, DARK, { col: false });
  fence(w, -138, -168, -86, -168, 2.6); fence(w, -138, -168, -138, -150, 2.6); fence(w, -86, -168, -86, -150, 2.6);
  for (const [x, z] of [[-136, -128], [-84, -150]]) { w.cyl(x, Y, z, 0.15, 7, DARK, { col: false }); glow(w, x, Y + 7, z, 0.6, 0.3, 0.6, WARM); }
}

// ── 방호 벙커 진입로: 콘크리트 방벽 둘(z -54 · -26) 사이 26m 통로, 방폭문 틀 셋(문짝은 임무가 내린다), 서쪽 끝 지휘 벙커(코어) ──
export const BDOORS = [30, 5, -20];
function bunkerRoad(w) {
  const Y = 6;
  for (const z of [-54, -26]) { w.box(3, Y - 1, z, 110, 15, 2, CONC2, { mat: "std:concrete", tile: 5 }); w.box(3, Y + 14, z, 110, 0.6, 2.6, 0x8a8478, { col: false }); for (let x = -50; x <= 56; x += 8) P(w, x, Y + 2, z + (z < -40 ? 1.02 : -1.02), 1.2, 0.3, 0.05, x % 16 ? YEL : DARK); }
  for (const x of BDOORS) { for (const z of [-52.4, -27.6]) w.box(x, Y, z, 2.2, 14, 1.2, 0x5a5e66, { mat: "metal" }); glow(w, x, Y + 13.4, -40, 2.3, 0.2, 24, dim(0xff7a1a, 0.5)); }
  // 지휘 벙커: 흙 덮인 언덕 + 콘크리트 앞벽 + 강철문
  w.box(-58, Y - 1, -40, 12, 13, 30, CONC2, { mat: "std:concrete", tile: 4 }); w.box(-62, Y + 12, -40, 18, 3, 34, 0x6a7a44, { mat: "std:grass", tile: 4, col: false });
  P(w, -51.9, Y, -40, 0.2, 7, 8, 0x4a4e56, { mat: "metal" }); glow(w, -51.85, Y + 7.6, -40, 0.1, 0.3, 8, dim(EGLOW, 0.6));
  for (const z of [-48, -32]) P(w, -51.9, Y + 9, z, 0.2, 1, 3, 0x1a1a1a);
  for (let x = -44; x < 56; x += 12) { glow(w, x, Y + 6, -52.9, 1.2, 0.3, 0.1, dim(0xffb050, 0.8)); glow(w, x, Y + 6, -27.1, 1.2, 0.3, 0.1, dim(0xffb050, 0.8)); w.pool(x, Y + 0.1, -40, 6, 0xffb050, 0.22); }
  for (const [x, z] of [[62, -62], [62, -18]]) watchtower(w, x, z, 10);
}

// ── 방공 포대 언덕(꼭대기 14m): 발사대 셋(파괴 장치), 사격 통제 레이더 차량, 말굽형 모래주머니 ──
export const LAUNCHERS = [[148, -70], [172, -70], [160, -46]];
function samSite(w) {
  const Y = 14;
  for (const [x, z] of LAUNCHERS) {
    w.box(x, Y, z, 3.4, 1.4, 7, OLIVE2, { mat: "paint" });
    for (const u of [-0.8, 0.8]) for (const v of [-0.6, 0.6]) beam(w, [x + u, Y + 1.8 + v, z + 2.6], [x + u, Y + 5.4 + v, z - 3], 0.7, OLIVE, { mat: "paint" });
    w.box(x, Y + 1.4, z + 2.4, 1.6, 1.0, 1.6, ENEMY, { mat: "paint" }); glow(w, x, Y + 2.45, z + 2.4, 0.3, 0.3, 0.3, EGLOW);
    const s = (ax, az, bx, bz) => sandbags(w, x + ax, z + az, x + bx, z + bz);
    s(-5, 6, 5, 6); s(-5, 6, -5, -4); s(5, 6, 5, -4);
  }
  w.box(160, Y, -60, 3, 2.4, 7, OLIVE2, { mat: "paint" }); w.box(160, Y + 2.4, -60, 0.6, 3, 0.6, DARK, { col: false }); w.box(160, Y + 5.4, -60, 5, 3, 0.4, 0x4a5a4a, { ry: 30, col: false });
  for (const [x, z] of [[136, -48], [184, -48]]) { w.cyl(x, Y, z, 0.15, 8, DARK, { col: false }); P(w, x + 1.4, Y + 6.2, z, 2.6, 1.6, 0.05, ENEMY); }
  tent(w, 140, -82, 8, 5, 3, 0, 0x6a7a4a); tent(w, 180, -82, 8, 5, 3, 0, 0x6a7a4a);
}

// ── 활주로 접근등 들판(z 130): 20m 마다 등 막대(고정 빛), 결심 막대 넷에 적 교란 장치(연쇄 장치), 동쪽 끝 방위각 안테나 ──
export const JAMMERS = [120, 140, 160, 180];
function approachLights(w) {
  for (let x = 40; x <= 260; x += 20) {
    const y = w.h(x, 130), big = JAMMERS.includes(x);
    w.cyl(x, y - 0.4, 130, 0.22, 6.4, 0xe0a020, { mat: "paint" });
    w.box(x, y + 6, 130, 0.5, 0.4, big ? 22 : 12, 0xe0a020, { col: false, mat: "paint" });
    for (let k = -(big ? 5 : 2); k <= (big ? 5 : 2); k++) glow(w, x, y + 6.4, 130 + k * 2, 0.6, 0.4, 0.6, k === 0 ? 0xff5a4a : 0xfff4e0);
  }
  for (const x of JAMMERS) { const y = w.h(x, 130); w.box(x, y + 6.4, 124, 1.6, 1.2, 1.6, ENEMY, { mat: "paint" }); glow(w, x, y + 7.65, 124, 0.3, 0.3, 0.3, EGLOW); }
  const y = w.h(272, 130);
  for (let k = -5; k <= 5; k++) { w.box(272, y, 130 + k * 2.4, 0.4, 2.6, 0.4, WH, { col: false }); P(w, 272, y + 2.6, 130 + k * 2.4, 1.6, 0.3, 0.3, RED); }
  w.box(272, y, 150, 3, 2.6, 2.4, WH, { mat: "paint" });
}

// ── 외곽 마을: 시골집, 교회(종탑), 급수탑, 과수원 줄, 마을 길 ──
export const VILLAGE = { church: [20, 262], tower: [66, 222] };
function village(w) {
  const r = w.rand;
  for (const [x, z, L, D, ry, c] of [[10, 226, 10, 7, 0, CREAM], [30, 216, 9, 7, 90, 0xd8c8a8], [60, 250, 11, 8, 0, CREAM], [74, 266, 8, 7, 90, 0xe8d8c0], [-6, 250, 9, 7, 90, 0xd0c0a0], [48, 274, 10, 7, 0, CREAM], [80, 238, 8, 6, 0, 0xd8c8a8], [-10, 270, 8, 7, 0, CREAM]]) house(w, x, z, L, D, ry, c, r() < 0.5 ? ROOF2 : ROOF);
  const [cx, cz] = VILLAGE.church, y = 5;
  w.box(cx, y, cz, 10, 7, 18, 0xf2f0ea, { mat: "std:concrete", tile: 3 }); gableRoof(w, cx, y + 7, cz, 11, 19.4, 4, 0x6a3a2c, { ry: 90 });
  w.box(cx, y, cz - 11, 4.4, 15, 4.4, 0xf2f0ea, { mat: "std:concrete", tile: 3 }); w.cone(cx, y + 15, cz - 11, 3.4, 6, 0x6a3a2c, { mat: "paint" });
  P(w, cx, y + 21, cz - 11, 0.2, 2.4, 0.2, DARK); P(w, cx, y + 22.2, cz - 11, 1.4, 0.2, 0.2, DARK);
  for (let i = 0; i < 4; i++) P(w, cx - 5.05, y + 2.4, cz - 6 + i * 4, 0.1, 2.4, 1.2, dim(WARM, 0.5), { mat: "glow" });
  const [tx, tz] = VILLAGE.tower;
  for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) beam(w, [tx + u * 2.6, y, tz + v * 2.6], [tx + u * 1.8, y + 13, tz + v * 1.8], 0.3, GREY2, { mat: "metal" });
  w.cyl(tx, y + 13, tz, 3.6, 4.4, 0xd8dce0, { mat: "paint" }); w.cone(tx, y + 17.4, tz, 3.8, 1.4, GREY, { mat: "metal" });
  for (let i = 0; i < 4; i++) for (let k = 0; k < 6; k++) { const F = flora(w); F.round(-40 + k * 6, 210 + i * 7, 0.7 + r() * 0.2, 0.26, 0.6); }
  for (const [x, z] of [[20, 236], [50, 230], [40, 260], [0, 240]]) { w.cyl(x, y, z, 0.12, 5, DARK, { col: false }); glow(w, x, y + 5, z, 0.5, 0.3, 0.5, WARM); }
  ribbon(w, [[-30, 244], [10, 242], [40, 240], [90, 246]], 6, 0x9a8a6a, { mat: "std:dirt", tile: 4 });
}

// ── 퇴역기 보관소: 줄지어 선 낡은 기체(충돌 있음), 엔진 받침대, 적 드론 개조 작업대 셋(파괴 장치) ──
export const BENCHES = [[210, 18], [252, 28], [232, 64]];
function boneyard(w) {
  const Y = 4, G = [0x9a9a8a, 0x8a8a7a, 0xa8a49a, 0x7a8a7a];
  const spots = [[200, 0, fighter], [216, 0, fighter], [232, 0, trainer], [248, 0, fighter], [264, 0, uav], [200, 40, transport], [262, 46, fighter], [200, 80, trainer], [216, 82, fighter], [248, 82, uav], [264, 82, fighter]];
  spots.forEach(([x, z, f], i) => f(G[i % 4]).place(w, x, Y, z, i % 2 ? 180 : 0));
  for (const [x, z] of BENCHES) { w.box(x, Y, z, 4, 1.6, 4, 0x5a5e66, { mat: "metal" }); w.box(x, Y + 1.6, z, 2.2, 1.6, 2.2, ENEMY, { mat: "paint" }); glow(w, x, Y + 3.25, z, 0.4, 0.4, 0.4, EGLOW); w.box(x, Y + 3.2, z + 1.6, 0.2, 2, 0.2, DARK, { col: false }); }
  for (const [x, z] of [[184, 24], [184, 56], [280, 24], [280, 64]]) { w.box(x, Y, z, 3, 1.2, 2, GREY2, { mat: "metal" }); w.pipe(x - 1.3, Y + 2.1, z, x + 1.3, Y + 2.1, z, 0.9, 0x5a5e66, { col: false, mat: "metal" }); }
  for (let x = 186; x <= 282; x += 16) P(w, x, Y + 0.02, 40, 8, 0.04, 0.5, YEL);
  fence(w, 180, -16, 280, -16, 3); fence(w, 180, 98, 280, 98, 3, (x) => Math.abs(x - 230) < 8);
}

// ── 바깥 담장: 기지 외곽 이중 담장(비스듬히) + 감시탑 — 요새 결전장 근처는 비운다 ──
function perimeter(w, sp) {
  const near = (x, z) => sp.used(x, z, 6) || sp.lane(x, z, -4);
  fence(w, 60, -330, 330, -60, 3.4, near); fence(w, 70, -340, 340, -70, 3.4, near);
  for (const [x, z] of [[110, -280], [170, -220], [290, -100]]) if (!near(x, z)) watchtower(w, x, z, 10);
}

function backdrop(w) {
  outerGround(w, 14, 0x6a8a44, "grass");
  farRing(w, 700, 980, 26, (x, z, i) => { const r = w.rand, rr = 90 + r() * 120, h = 30 + r() * 70; w.cyl(x, 10, z, rr, h, mix(0x5a7a44, 0x6a7a5a, r()), { col: false, rt: rr * 0.55, mat: "std:grass", tile: 40 }); void i; });
}

function build(w) {
  const saved = w.rand;
  w.rand = rng(DEF.seed);
  try {
    w.terrain(height, colorFn, { flat: "grass", flatTint: "1.1, 1.12, 1.0", rockTint: "1.0, 0.95, 0.85", rockLo: 0.3, rockHi: 0.5, seg: Math.round(((w.size + 260) / 560) * (w.quality === "low" ? 200 : 300)) });
    w.water(-1.4, 0x3a6a6a);
    fob(w); checkpoint(w); station(w); fuelFarm(w); radarHill(w); bunkerRoad(w); samSite(w); approachLights(w); village(w); boneyard(w);
    const sp = new Space(LANES.map((l) => l.pts), ZONES[DEF.id] || [], { def: DEF });
    // 길·철길·전신주
    const wet = (x, z) => lineD(CANAL, x, z) < 13;
    ribbon(w, LANES[0].pts, 10, ASPH, { line: 0xe8c040 });
    for (const i of [2, 3, 5, 7, 8]) ribbon(w, LANES[i].pts, 6, 0x9a8a6a, { mat: "std:dirt", tile: 4, skip: wet });
    rails(w, [[-330, RAIL_Z], [180, RAIL_Z]], { y: RAIL_Y });
    w.box(186, RAIL_Y, RAIL_Z, 2.4, 1.6, 1.4, RED, { mat: "paint" });
    // 배수로 다리(국도·마을길)
    for (const [x, z, ry] of [[-6, 98, 0], [-114, 90, 0], [150, 86, 0]]) { w.box(x, 2.6, z, 12, 1, 18, CONC, { ry, mat: "std:concrete" }); for (const s of [-1, 1]) w.box(x + s * 6, 3.6, z, 0.4, 1, 18, GREY, { ry, col: false }); }
    poles(w, LANES[0].pts, 13, 34, { skip: (x, z) => sp.zone(x, z, -6) || wet(x, z) || Math.abs(z - RAIL_Z) < 8 });
    poles(w, LANES[5].pts, 9, 30, { skip: (x, z) => sp.zone(x, z, -6) });
    perimeter(w, sp);
    for (const k of [[-230, 215, 56], [-40, 140, 30], [-100, 54, 40], [-200, -40, 44], [-110, -140, 34], [10, -40, 64], [160, -60, 30], [40, 245, 48], [230, 40, 56], [272, 140, 12]]) sp.take(...k);
    const F = flora(w), r = w.rand;
    scatter(w, sp, 19, 545, (x, z) => {
      if (wet(x, z) || Math.abs(z - RAIL_Z) < 14 && x < 190) return 0;
      const k = r(), far = Math.max(Math.abs(x), Math.abs(z)) > 330;
      if (k < 0.32) { if (!sp.free(x, z, 4)) return 0; const n = 3 + ((r() * 4) | 0); for (let i = 0; i < n; i++) F.round(x + (r() - 0.5) * 12, z + (r() - 0.5) * 12, 0.8 + r() * 0.5, 0.25 + r() * 0.05, 0.55); return 8; }
      if (k < 0.5) { if (!sp.free(x, z, 3)) return 0; for (let i = 0; i < 3; i++) F.pine(x + (r() - 0.5) * 8, z + (r() - 0.5) * 8, 0.9 + r() * 0.5); return 6; }
      if (k < 0.62 && !far) { if (!sp.free(x, z, 9)) return 0; house(w, x, z, 8 + r() * 4, 6 + r() * 2, ((r() * 4) | 0) * 90, pick(w, [CREAM, 0xd8c8a8, 0xe8d8c0]), pick(w, [ROOF, ROOF2, 0x4a5a6a])); if (r() < 0.6) w.box(x + 8, w.h(x + 8, z) - 0.2, z + 2, 6, 3.4, 5, 0x8a8478, { mat: "std:corrug", tile: 2 }); return 13; }
      if (k < 0.74 && !far) { if (!sp.free(x, z, 4)) return 0; for (let i = 0; i < 4; i++) { const bx = x + (r() - 0.5) * 10, bz = z + (r() - 0.5) * 10; { const by = w.h(bx, bz) + 0.8; w.pipe(bx - 0.6, by, bz, bx + 0.6, by, bz, 0.9, 0xf0ece0, { col: false, mat: "std" }); } } return 5; }
      if (k < 0.82 && !far) { if (!sp.free(x, z, 4)) return 0; wreck(w, x, z, r() * 360, pick(w, [0x6a7a5a, 0x8a8a8a, 0x3a5a7a]), { pickup: r() < 0.5 }); return 5; }
      if (k < 0.9 && !far) { if (!sp.free(x, z, 3)) return 0; w.cyl(x, w.h(x, z) - 0.3, z, 2.4, 5, 0xa8a8a0, { mat: "metal" }); w.cone(x, w.h(x, z) + 4.7, z, 2.6, 1.4, 0x8a8a8a, { col: false }); return 4; }
      if (!sp.free(x, z, 3)) return 0; F.bush(x, z, 1 + r() * 0.6, mix(0x6a8a3a, 0x5a7a34, r())); return 3;
    }, { ring: 545 });
    // 배수로 갈대
    for (let i = 1; i < CANAL.length; i++) { const [ax, az] = CANAL[i - 1], [bx, bz] = CANAL[i], L = Math.hypot(bx - ax, bz - az); for (let d = 0; d < L; d += 7) { const x = ax + (bx - ax) * d / L, z = az + (bz - az) * d / L + (r() - 0.5) * 14; if (sp.lane(x, z, -4)) continue; F.reed(x, z, 0.9 + r() * 0.4); } }
    for (const l of LANES) lanes(w, [l], { minY: 0 });
    backdrop(w);
    void wire; void STEEL; void SAND; void AMB; void CONC2;
  } finally { w.rand = saved; }
}

const DEF = {
  id: "airbase_r1",
  real: "day",   // 반실사 그래픽('높음' 품질만 · realfx.js BIOME · maps/real-kit.js) — 보통·낮음은 예전 그대로
  name: "비행기지 외곽",
  desc: "적 공군기지를 둘러싼 아침 들판. 국도 검문소와 화물역, 연료 저장소와 레이더 언덕, 방공 포대와 활주로 접근등 들판을 지나 기지 담장으로",
  region: { base: "airbase", ops: [1, 5] },
  size: 300,
  ceiling: 200,
  seed: 6101,
  env: {
    sky: { top: 0x3a78cc, horizon: 0xffe0b8, bottom: 0xb8a888 }, sunDir: [0.62, 0.26, 0.4], sunColor: 0xffd8a8, sun: 3.3,
    hemi: 0.55, hemiSky: 0xc0d6ff, hemiGround: 0x8a8a58, cloud: 0.5, cloudLit: 0xfff0dc, cloudDark: 0xa0a0b4, horizonGlow: 0x8a5a30,
    fog: { color: 0xe8dcc4, near: 300, far: 1800 }, glow: 1.7, exposure: 1.02,
  },
  spawn: { pos: [-230, 4.4, 205], yaw: -45 },
  build,
  tracks: [],
  tracking: [],
  combat: { blue: [-230, 210], red: [200, -150], depots: [[-40, 140], [-100, 54], [40, 240], [230, 40]] },
  boss: { pos: [240, 70, -200] },
};

export default DEF;
