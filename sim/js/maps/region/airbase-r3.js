// 지역 맵: 적 공군기지 본진 — 주 활주로와 관제 단지 (돌파 작전 8~12단계, V1.9x~)
//  적 공군기지 한가운데. 동서 주 활주로(z 60, 길이 540m)와 평행 유도로, 넓은 계류장, 그 북쪽 긴 격납고 동, 관제탑과 운항 청사
//  · 북서: 강화 격납고 셋(아치형 콘크리트)   · 북: 격납고 동(안을 관통하는 칸막이 방폭문 셋 → 지휘 코어)   · 가운데: 계류장(적 폭격기)
//  · 북동: 관제탑(높이 44m) · 운항 청사 · 연료 보급소   · 동: 계기 착륙 장치(방위각 안테나·활공각 탑)
//  · 남: 엔진 시운전장(방폭벽) · 탄약고(흙 덮은 이글루)   · 남서: 아군 전진 기지(출발). 북동 모서리 밖은 돌파 작전 요새 자리
//  구역·장치: strikezones.js airbase_r3 · 비행로: strikelanes.js airbase_r3 (이 파일의 LANES 와 같은 값)
import * as THREE from "../../../vendor/three.module.min.js";
import { fbm, sm } from "../canyon-terrain.js";
import { flora, beam } from "../canyon-kit.js";
import { gableRoof, CONC, CONC2, ASPH, ASPH2, WH, YEL, RED, GREY, GREY2, DARK, OLIVE, OLIVE2, CREAM, ROOF, GLASS, SILVER } from "../airbase-kit.js";
import { fighter, transport, uav, helicopter, car, firetruck, fuelTruck, tug } from "../airbase-base.js";
import { ZONES } from "../../modes/strikezones.js";
import { rng } from "../../config.js";
import { glow, P, dim, mix, pick, Space, scatter, outerGround, lanes, tent, sandbags, farRing, DEG, lattice } from "./rkit.js";

const FIELD = 2, RWY = { z: 60, x0: -272, x1: 272, w: 44 };
const HILLS = [[-120, -262, 30, 90, 28], [70, -270, 26, 80, 22], [-286, -250, 30, 90, 34], [-290, 300, 30, 90, 20], [120, 300, 34, 90, 16], [300, 260, 30, 80, 18], [-300, 40, 18, 50, 14]];
export function height(x, z) {
  const n = fbm(x * 0.006 + 11, z * 0.006 + 2, 3), n2 = fbm(x * 0.03 + 7, z * 0.03 + 1, 2);
  let h = FIELD + 3 + (n - 0.5) * 8 + (n2 - 0.5);
  h += 18 * sm(380, 560, Math.max(Math.abs(x), Math.abs(z))) * (0.4 + n);
  for (const [hx, hz, rt, rb, top] of HILLS) { const d = Math.hypot(x - hx, z - hz) + (n2 - 0.5) * 6; if (d < rb) h = Math.max(h, h + (top - h) * (sm(rb, rt, d) ** 1.4)); }
  // 비행장 평탄면: x ±282, z -200..230 (가장자리는 부드럽게)
  const k = sm(300, 282, Math.abs(x)) * sm(-222, -200, z) * sm(250, 230, z);
  return h + (FIELD - h) * k;
}
const _c = new THREE.Color(), _d = new THREE.Color();
const cmix = (a, b, t) => _c.set(a).lerp(_d.set(b), Math.max(0, Math.min(1, t))).getHex();
function colorFn(x, y, z, slope) {
  const n = fbm(x * 0.02 + 3, z * 0.02 + 5, 2), n2 = fbm(x * 0.09 + 9, z * 0.09 + 2, 2);
  if (slope > 0.32) return cmix(0x8a7a5a, 0x6a6a4a, n2);
  if (y < FIELD + 0.5) return cmix(cmix(0x8aa25a, 0x7a9450, n), 0xb0a868, sm(0.6, 0.8, n2) * 0.5);   // 비행장 잔디(깎은 풀)
  return cmix(0x6a8a44, 0x7a8a50, n);
}

// ── 주 비행로 — strikelanes.js airbase_r3 과 같은 값 ──
export const LANES = [
  { pts: [[-272, 60], [0, 60], [272, 60]], color: 0x9fe8ff },                                                     // 주 활주로
  { pts: [[-230, 212], [-245, 120], [-245, 10], [-230, -150]], color: 0x7dffa0 },                                // 서쪽: 기지 ↔ 강화 격납고
  { pts: [[-245, 10], [0, 10], [150, 10], [200, -100], [250, -160]], color: 0x5ff0ff },                          // 평행 유도로 → 연료 보급소 → 북동(요새)
  { pts: [[0, 10], [0, -20], [-20, -110], [-170, -110]], color: 0xffb04a },                                      // 계류장 → 격납고 동 안
  { pts: [[150, 10], [120, -40], [200, -100]], color: 0xffe14a },                                                 // 관제탑
  { pts: [[-230, 212], [-140, 165], [0, 180], [100, 170], [240, 150], [245, 90]], color: 0xb08aff },             // 남쪽: 탄약고 ↔ 시운전장 ↔ 계기 착륙 장치
  { pts: [[245, 90], [262, 60], [240, -30], [200, -100]], color: 0xff7ad6 },                                     // 동쪽
  { pts: [[-90, -20], [-90, 10], [-90, 60], [-140, 165]], color: 0x5ff0ff },                                      // 계류장 ↔ 활주로 ↔ 탄약고
  { pts: [[0, -20], [20, -165], [200, -100]], color: 0x7dffa0 },                                                  // 북쪽: 방공 진지
];

const ENEMY = 0x6a2a24, EGLOW = 0xff4a2a, WARM = 0xffd9a0, ECOL = 0x5a5e54;
const enemyMark = (w, x, y, z, s = 1.4) => { w.box(x, y, z, s, 0.8, s, ENEMY, { mat: "paint" }); glow(w, x, y + 0.85, z, 0.3, 0.3, 0.3, EGLOW); };
// 팔각 상자(정사각 + 45° 돌린 정사각, 둘 다 충돌)
function octa(w, x, y, z, s, h, c, mat = "std:concrete") { w.box(x, y, z, s, h, s, c, { mat, tile: 3 }); w.box(x, y, z, s * 0.86, h - 0.05, s * 0.86, c, { ry: 45, mat, tile: 3 }); }

// ── 활주로·유도로·계류장 바닥과 표시 ──
function pavement(w) {
  const { z, x0, x1, w: W } = RWY, Y = FIELD;
  w.box(0, Y - 0.25, z, x1 - x0, 0.3, W, ASPH, { col: false, ao: false, mat: "std:asphalt", tile: 10 });
  for (let x = x0 + 50; x < x1 - 50; x += 24) P(w, x, Y + 0.06, z, 12, 0.04, 0.9, WH);
  for (const e of [-1, 1]) { for (let k = -7; k <= 7; k++) if (k) P(w, e * (x1 - 12), Y + 0.06, z + k * 2.6, 18, 0.04, 1.4, WH); P(w, e * (x1 - 46), Y + 0.06, z - 9, 20, 0.04, 6, WH); P(w, e * (x1 - 46), Y + 0.06, z + 9, 20, 0.04, 6, WH); }
  for (const s of [-1, 1]) P(w, 0, Y + 0.06, z + s * (W / 2 - 1), x1 - x0 - 4, 0.04, 0.5, WH);
  for (let x = x0; x <= x1; x += 30) for (const s of [-1, 1]) { w.box(x, Y, z + s * (W / 2 + 1.2), 0.5, 0.5, 0.5, 0x2a2a2a, { col: false }); glow(w, x, Y + 0.5, z + s * (W / 2 + 1.2), 0.32, 0.22, 0.32, 0xfff0d0); }
  for (const e of [-1, 1]) for (let k = -9; k <= 9; k++) glow(w, e * (x1 + 2), Y + 0.1, z + k * 2.4, 0.4, 0.2, 0.4, e > 0 ? 0xff4a3a : 0x5aff7a);
  // 평행 유도로 + 연결로 + 계류장
  w.box(0, Y - 0.25, 10, 500, 0.3, 20, ASPH2, { col: false, ao: false, mat: "std:asphalt", tile: 8 });
  for (let x = -248; x < 248; x += 10) P(w, x, Y + 0.06, 10, 5, 0.04, 0.4, YEL);
  for (const x of [-245, -90, 0, 150, 245]) { w.box(x, Y - 0.24, 36, 18, 0.3, 32, ASPH2, { col: false, ao: false, mat: "std:asphalt", tile: 8 }); P(w, x, Y + 0.07, 36, 0.4, 0.04, 32, YEL); }
  w.box(-80, Y - 0.22, -36, 260, 0.3, 50, CONC, { col: false, ao: false, mat: "std:concrete", tile: 6 });
  for (let x = -200; x <= 40; x += 40) P(w, x, Y + 0.08, -36, 0.4, 0.04, 46, YEL);
  w.box(-100, Y - 0.22, -84, 170, 0.3, 46, CONC2, { col: false, ao: false, mat: "std:concrete", tile: 6 });
  // 어레스팅 장치(활주로 양 끝 — 낮은 받침과 줄)
  for (const e of [-1, 1]) { const x = e * (x1 - 70); for (const s of [-1, 1]) w.box(x, Y, z + s * (W / 2 + 3), 2, 1, 2, YEL, { mat: "paint" }); P(w, x, Y + 0.3, z, 0.15, 0.15, W + 6, DARK); }
}

// ── 활주로 파쇄 폭약 수레 넷(낮다 — 연쇄 장치) ──
export const CARTS = [[0, 52], [25, 68], [55, 52], [80, 68]];
function carts(w) { for (const [x, z] of CARTS) { w.box(x, FIELD, z, 2.6, 0.9, 1.6, OLIVE2, { mat: "paint" }); P(w, x, FIELD + 0.9, z, 1.4, 0.3, 1, ENEMY); glow(w, x, FIELD + 1.2, z, 0.3, 0.2, 0.3, EGLOW); for (const u of [-1, 1]) w.pipe(x + u * 1.1, FIELD + 0.4, z + 0.8, x + u * 1.1, FIELD + 0.4, z + 1.0, 0.4, DARK, { col: false }); } }

// ── 격납고 동 (x -180..-40, z -130..-90, 높이 24): 동쪽 끝이 열리고 안은 칸막이 셋(방폭문 자리), 서쪽 끝에 지휘 코어 ──
export const HDOORS = [-70, -110, -150];
const HB = { x0: -182, x1: -40, z0: -132, z1: -88, h: 24 };
function hangarHall(w) {
  const { x0, x1, z0, z1, h } = HB, Y = FIELD, zc = (z0 + z1) / 2, L = x1 - x0;
  // 북·남 벽(남쪽 벽에 닫힌 큰 문 판), 서쪽 벽, 지붕(아치 느낌의 두 경사판)
  w.box((x0 + x1) / 2, Y, z0 + 1, L, h, 2, 0x8a9098, { mat: "std:corrug", tile: 4 });
  w.box((x0 + x1) / 2, Y, z1 - 1, L, h, 2, 0x8a9098, { mat: "std:corrug", tile: 4 });
  w.box(x0 + 1, Y, zc, 2, h, z1 - z0, 0x8a9098, { mat: "std:corrug", tile: 4 });
  for (let x = x0 + 18; x < x1 - 4; x += 36) P(w, x, Y, z1 + 0.06, 30, 16, 0.12, 0x6a7078, { mat: "std:corrug", tile: 3 });
  w.box((x0 + x1) / 2, Y + h, zc, L + 2, 1, z1 - z0 + 2, 0x5a6470, { mat: "std:panel", tile: 6 });
  for (const s of [-1, 1]) w.box((x0 + x1) / 2, Y + h + 1 + 1.6, zc + s * 11.5, L + 2, 1, 24, 0x6a7480, { rx: s * 15, mat: "std:panel", tile: 6, col: false });
  // 동쪽 끝: 문 위 벽(높이 18 위)과 양옆 기둥
  w.box(x1 - 1, Y + 18, zc, 2, h - 18, z1 - z0, 0x8a9098, { mat: "std:corrug", tile: 4 });
  for (const s of [-1, 1]) w.box(x1 - 1, Y, zc + s * 20, 2, 18, 4, 0x8a9098, { mat: "std:corrug", tile: 4 });
  glow(w, x1 + 0.1, Y + 18.2, zc, 0.1, 0.4, 36, dim(0xffb050, 0.8));
  // 칸막이 셋: 문(폭 36·높이 18) 둘레만 막는다 — 문짝은 임무가 내린다
  for (const x of HDOORS) {
    w.box(x, Y + 18, zc, 2, h - 18, z1 - z0 - 4, 0x6a7078, { mat: "std:corrug", tile: 3 });
    for (const s of [-1, 1]) w.box(x, Y, zc + s * 20, 2, 18, 4, 0x6a7078, { mat: "std:corrug", tile: 3 });
    glow(w, x + 1.1, Y + 17.6, zc, 0.1, 0.3, 34, dim(0xff7a1a, 0.5));
  }
  // 안: 천장 등(고정), 정비 받침대, 공구 상자, 바닥 띠 (가운데 통로 z ±10 은 비운다)
  for (let x = x0 + 10; x < x1; x += 20) { glow(w, x, Y + h - 0.6, zc, 4, 0.2, 1.2, 0xfff0d0); w.pool(x, Y + 0.06, zc, 12, 0xfff0d0, 0.22); }
  for (let x = x0 + 12; x < x1 - 8; x += 20) for (const s of [-1, 1]) { if (HDOORS.some((d) => Math.abs(d - x) < 6)) continue; w.box(x, Y, zc + s * 17, 6, 2.2, 3, s > 0 ? 0xc0392b : 0x5a6a48, { mat: "paint" }); }
  for (let x = x0 + 4; x < x1; x += 8) for (const s of [-1, 1]) P(w, x, Y + 0.05, zc + s * 12, 4, 0.04, 0.4, YEL);
  // 지휘 코어 자리(서쪽 끝): 콘크리트 받침과 붉은 등
  w.box(x0 + 6, Y, zc, 6, 1, 16, CONC2, { mat: "std:concrete" }); glow(w, x0 + 2.2, Y + 10, zc, 0.1, 6, 8, dim(EGLOW, 0.4));
  // 지붕 위 환기통 · 경고등
  for (let x = x0 + 14; x < x1; x += 28) { w.cyl(x, Y + h + 4.2, zc, 1.2, 2.4, GREY2, { mat: "metal" }); glow(w, x, Y + h + 6.7, zc, 0.4, 0.4, 0.4, 0xff4a3a); }
}

// ── 계류장: 적 폭격기 셋(파괴 장치), 급유차·견인차, 지상 장비 ──
export const BOMBERS = [[-130, -28], [-90, -18], [-50, -28]];
function apron(w) {
  for (const [x, z] of BOMBERS) { transport(0x4a5244).place(w, x, FIELD, z, 180); enemyMark(w, x, FIELD + 5.2, z + 2); }
  fuelTruck(w, -112, -48, 90); tug(w, -70, -48, 0); firetruck(w, 30, -50, 90); fuelTruck(w, -150, -48, 90);
  for (const [x, z] of [[-190, -20], [-175, -20], [20, -24], [36, -24]]) fighter(0x6a6e66).place(w, x, FIELD, z, 180);
  for (let i = 0; i < 6; i++) w.box(-200 + i * 3.4, FIELD, -56, 2.6, 1.2, 1.6, i % 2 ? GREY2 : YEL, { mat: "paint" });
  for (const [x, z] of [[-200, -60], [40, -60]]) { w.cyl(x, FIELD, z, 0.35, 22, GREY2, { mat: "metal" }); w.box(x, FIELD + 22, z, 3, 1, 1.6, DARK, { col: false }); glow(w, x, FIELD + 21.8, z + 0.8, 2.6, 0.5, 0.1, 0xfff0d0); w.pool(x, FIELD + 0.1, z + 12, 16, 0xfff0d0, 0.25); }
}

// ── 관제탑(130, -62) · 운항 청사: 탑 위 레이더 · 안테나 기둥 · 청사 옥상 위성 돔 (파괴 장치) ──
export const TOWERP = { x: 130, z: -62 };
function controlTower(w) {
  const { x, z } = TOWERP, Y = FIELD;
  w.box(x + 4, Y, z - 4, 34, 10, 18, CREAM, { mat: "std:concrete", tile: 3 });
  for (let i = 0; i < 7; i++) P(w, x - 10 + i * 4.6, Y + 5, z + 5.05, 3, 2, 0.1, GLASS, { mat: "glass" });
  w.box(x - 8, Y + 10, z - 4, 6, 28, 6, 0xd8d0c0, { mat: "std:concrete", tile: 3 });
  octa(w, x - 8, Y + 38, z - 4, 11, 1, 0xc8c0b0);
  w.box(x - 8, Y + 39, z - 4, 10, 4.6, 10, GLASS, { mat: "glass" }); w.box(x - 8, Y + 39, z - 4, 9, 4.6, 9, GLASS, { mat: "glass", ry: 45 });
  octa(w, x - 8, Y + 43.6, z - 4, 12, 0.8, 0x5a6470, "paint");
  w.box(x - 8, Y + 44.4, z - 4, 2, 2, 2, DARK, { mat: "metal" }); w.box(x - 8, Y + 46.4, z - 4, 7, 0.6, 1.2, 0x4a5a4a, { ry: 30, col: false });
  enemyMark(w, x - 8, Y + 47, z - 4);
  // 안테나 기둥(청사 동쪽 옥상) · 위성 돔(청사 서쪽 옥상)
  lattice(w, x + 16, Y + 10, z - 8, 16, 1.6, GREY); enemyMark(w, x + 16, Y + 26, z - 8, 1.2);
  w.sph(x - 2, Y + 12.4, z - 8, 2.4, 0xf2f0ea, { mat: "paint" }); enemyMark(w, x - 2, Y + 14.8, z - 8, 1);
  for (const [lx, lz] of [[x + 24, z + 8], [x - 16, z + 8]]) { w.cyl(lx, Y, lz, 0.15, 7, DARK, { col: false }); glow(w, lx, Y + 7, lz, 0.6, 0.3, 0.6, WARM); }
  firetruck(w, x + 30, z + 16, 0); car(w, x + 10, z + 14, 90, OLIVE);
}

// ── 강화 격납고 셋(아치형 콘크리트, 앞이 남쪽): 문 제어함 둘(사수 장치) ──
export const HAS = [[-262, -170], [-230, -170], [-198, -170]];
function shelters(w) {
  const R = 12, L = 34;
  for (const [x, z] of HAS) {
    w.pipe(x, FIELD - 2, z + L / 2 - 1, x, FIELD - 2, z - L / 2, R, CONC2, { col: false, mat: "std:concrete" });   // 축이 z — 반은 땅속
    w.col.addCapsule(new THREE.Vector3(x, FIELD - 2, z + L / 2 - R), new THREE.Vector3(x, FIELD - 2, z - L / 2 + R), R);
    w.box(x, FIELD - 1, z + L / 2 - 1, R * 1.9, R + 1, 2, CONC, { mat: "std:concrete", tile: 3 });
    P(w, x, FIELD, z + L / 2 + 0.05, R * 1.4, R * 0.75, 0.2, 0x5a5e66, { mat: "metal" });
    glow(w, x, FIELD + R * 0.78, z + L / 2 + 0.1, R * 1.3, 0.2, 0.1, dim(0xffb050, 0.6));
  }
  for (const [x, z] of [[-246, -146], [-214, -146]]) { w.box(x, FIELD, z, 2, 3, 2, 0x5a5e66, { mat: "metal" }); enemyMark(w, x, FIELD + 3, z, 1.2); }
  for (const [ax, az, bx, bz] of [[-280, -148, -280, -190], [-180, -148, -180, -190]]) sandbags(w, ax, az, bx, bz, 0xa8a088);
  helicopter(0x4a5a3a).place(w, -280, FIELD, -126, 30);
}

// ── 연료 보급소(200, -100): 탱크 셋 + 급유 펌프(연쇄 장치), 급유차 ──
export const FUEL = [[214, -122], [234, -104], [214, -86], [196, -128]];
function fuelDepot(w) {
  for (const [x, z] of FUEL.slice(0, 3)) { w.cyl(x, FIELD, z, 7, 10, 0xe8e4dc, { mat: "paint" }); w.cyl(x, FIELD + 10, z, 7.2, 0.5, 0xc8c4bc, { rt: 4, col: false }); P(w, x, FIELD + 5, z + 7.02, 4, 1, 0.1, RED); enemyMark(w, x, FIELD + 10.5, z); }
  const [px, pz] = FUEL[3]; w.box(px, FIELD, pz, 4, 3, 3, GREY, { mat: "metal" }); enemyMark(w, px, FIELD + 3, pz);
  w.pipe(px + 2, FIELD + 1.4, pz, 214, FIELD + 1.4, -122, 0.3, YEL, { col: false });
  for (const [x, z, ry] of [[186, -100, 0], [244, -130, 90]]) fuelTruck(w, x, z, ry);
}

// ── 계기 착륙 장치(동쪽 끝): 방위각 안테나 줄 · 활공각 탑 · 접근 레이더 차량 (파괴 장치) ──
export const ILS = { loc: [282, 60], gs: [232, 94], par: [258, 104] };
function ils(w) {
  const [lx, lz] = ILS.loc;
  for (let k = -6; k <= 6; k++) { w.box(lx, FIELD, lz + k * 2.4, 0.4, 3, 0.4, WH, { col: false }); P(w, lx, FIELD + 3, lz + k * 2.4, 1.6, 0.3, 0.3, RED); }
  w.box(lx, FIELD, lz, 1.2, 3, 30, WH, { mat: "glass", ao: false }); w.box(lx + 4, FIELD, lz, 3, 2.4, 3, WH, { mat: "paint" }); enemyMark(w, lx + 4, FIELD + 2.4, lz, 1.2);
  const [gx, gz] = ILS.gs; lattice(w, gx, FIELD, gz, 14, 1.6, 0xe05a2a); enemyMark(w, gx, FIELD + 14, gz, 1.2);
  const [rx, rz] = ILS.par; w.box(rx, FIELD, rz, 3, 2.6, 8, OLIVE2, { mat: "paint" }); w.box(rx, FIELD + 2.6, rz, 5, 3, 0.4, 0x4a5a4a, { ry: 40, col: false }); enemyMark(w, rx, FIELD + 2.6, rz + 3, 1.2);
}

// ── 엔진 시운전장(100, 170): 방폭벽(뒤로 젖힌 판), 시험대 엔진, 제어실 · 배기탑 (사수 장치) ──
export const TEST = { room: [124, 186], stack: [76, 196] };
function testCell(w) {
  const Y = FIELD;
  for (let i = 0; i < 5; i++) w.box(100, Y + i * 2.2, 202 + i * 0.6, 34, 2.2, 1.6, CONC2, { mat: "std:concrete", rx: -12 });
  w.box(100, Y, 176, 4, 2.4, 6, GREY2, { mat: "metal" }); w.pipe(100, Y + 3.4, 172, 100, Y + 3.4, 182, 1.4, SILVER, { mat: "metal" });
  const [rx, rz] = TEST.room; w.box(rx, Y, rz, 10, 4.6, 8, CREAM, { mat: "std:concrete" }); P(w, rx - 5.05, Y + 2.4, rz, 0.1, 1.4, 6, GLASS, { mat: "glass" }); enemyMark(w, rx, Y + 4.6, rz);
  const [sx, sz] = TEST.stack; w.cyl(sx, Y, sz, 2.6, 16, CONC2, { mat: "std:concrete" }); enemyMark(w, sx, Y + 16, sz);
  for (const [ax, az, bx, bz] of [[80, 160, 80, 150], [120, 160, 120, 150]]) sandbags(w, ax, az, bx, bz, 0xa8a088);
}

// ── 탄약고(흙 덮은 이글루 넷, 남서쪽): 문 제어함 둘(사수 장치) ──
export const IGLOOS = [[-176, 150], [-176, 182], [-104, 150], [-104, 182]];
function igloos(w) {
  for (const [x, z] of IGLOOS) {
    const s = x < -140 ? 1 : -1;   // 문이 통로(x -140) 쪽
    w.pipe(x - s * 15, FIELD - 4, z, x + s * 3, FIELD - 4, z, 10, 0x6a8a44, { col: false, mat: "std:grass" });
    w.col.addCapsule(new THREE.Vector3(x - s * 14, FIELD - 4, z), new THREE.Vector3(x + s * 2, FIELD - 4, z), 9.6);
    w.box(x + s * 3, FIELD - 0.5, z, 1.6, 7.5, 16, CONC, { mat: "std:concrete", tile: 3 });
    P(w, x + s * 3.85, FIELD, z, 0.1, 5, 6, 0x5a5e66, { mat: "metal" });
  }
  for (const [x, z] of [[-150, 166], [-130, 166]]) { w.box(x, FIELD, z, 1.6, 2.6, 1.6, 0x5a5e66, { mat: "metal" }); enemyMark(w, x, FIELD + 2.6, z, 1.2); }
  for (const z of [134, 198]) w.box(-140, FIELD - 0.5, z, 70, 4, 3, 0x6a8a44, { mat: "std:grass", tile: 3 });
}

// ── 북쪽 방공 진지(20, -165): 지대공 발사대 넷(흙 둑 안) · 사격 통제 레이더 · 지휘 벙커, 뒤로 막사·행정동 줄 ──
export const SAMP = [[-6, -150], [46, -150], [-6, -182], [46, -182]];
function samSite(w) {
  const Y = FIELD;
  for (const [x, z] of SAMP) {
    for (const [u, v, sx, sz] of [[0, -7, 14, 2.4], [-7, 0, 2.4, 14], [7, 0, 2.4, 14]]) { w.box(x + u, Y, z + v, sx, 2.2, sz, 0x8a7a54, { mat: "std:dirt", tile: 2 }); w.box(x + u, Y + 2.2, z + v, sx * 0.7, 0.6, sz * 0.7, 0x7a8a48, { mat: "std:grass", col: false }); }
    w.box(x, Y, z, 4.4, 1.6, 6, OLIVE2, { mat: "paint" });
    for (const o of [-1.1, 1.1]) beam(w, [x + o, Y + 1.8, z + 2.2], [x + o, Y + 7.6, z - 1.9], 1.1, 0xc8c8b8, { mat: "paint" });
    w.box(x, Y + 1.6, z + 2.2, 3.4, 0.9, 1.2, OLIVE, { mat: "paint" });
  }
  // 사격 통제 레이더(20, -166): 받침 + 돌아간 판(고정)
  w.box(20, Y, -166, 6, 3, 6, 0x5a6448, { mat: "std:panel", tile: 2 }); w.cyl(20, Y + 3, -166, 1, 3, DARK, { mat: "metal" });
  w.box(20, Y + 6, -166, 9, 6, 0.6, 0x6a7058, { ry: 25, mat: "metal" }); enemyMark(w, 20, Y + 12.2, -166, 1.2);
  // 지휘 벙커(흙 덮은 낮은 상자) · 위장망 기둥
  octa(w, 74, Y, -168, 16, 4, 0x8a8470); w.box(74, Y + 4, -168, 12, 1.6, 12, 0x7a8a48, { mat: "std:grass", tile: 2 });
  P(w, 74, Y + 1.2, -159.9, 4, 2.4, 0.2, 0x3a3e44, { mat: "metal" }); glow(w, 74, Y + 3.8, -159.8, 3, 0.2, 0.1, dim(0xffb050, 0.6));
  lattice(w, 86, Y + 5.6, -176, 14, 1.4, GREY); glow(w, 86, Y + 20, -176, 0.5, 0.5, 0.5, 0xff4a3a);
  // 막사·행정동 줄(북쪽 담장 앞)
  for (const [x, i] of [[-70, 0], [-46, 1], [100, 2], [124, 3], [148, 4]]) {
    w.box(x, Y, -192, 18, 5, 9, i % 2 ? CREAM : 0xc8c0a8, { mat: "std:concrete", tile: 2 }); gableRoof(w, x, Y + 5, -192, 19, 10, 2.2, i % 2 ? ROOF : 0x5a6470);
    for (let k = 0; k < 4; k++) P(w, x - 6 + k * 4, Y + 2.6, -187.45, 1.8, 1.4, 0.1, k % 2 ? GLASS : 0x2a3a4a, { mat: "glass" });
  }
  for (const [x, z, ry] of [[-30, -178, 90], [60, -136, 0]]) car(w, x, z, ry, OLIVE);
}

// ── 서쪽 비상대기 주기장(-196, 118): 활주로 서쪽 끝 옆 방폭 칸막이 넷 속 전투기 ──
function alertPad(w) {
  const Y = FIELD;
  w.box(-196, Y, 118, 76, 0.1, 30, CONC2, { col: false, ao: false, mat: "std:concrete", tile: 6 });
  for (let i = 0; i < 4; i++) {
    const x = -223 + i * 18;
    w.box(x - 8.6, Y, 121, 1.2, 4, 18, CONC, { mat: "std:concrete", tile: 2 }); if (i === 3) w.box(x + 9.4, Y, 121, 1.2, 4, 18, CONC, { mat: "std:concrete", tile: 2 });
    w.box(x + 0.4, Y, 130.4, 18, 4, 1.2, CONC, { mat: "std:concrete", tile: 2 });
    fighter(i % 2 ? 0x5a6066 : 0x6a7078).place(w, x + 0.4, Y, 120, 180);
  }
  for (let x = -232; x < -160; x += 8) P(w, x, Y + 0.12, 104.4, 4, 0.04, 0.4, YEL);
  tug(w, -170, 102, 90); fuelTruck(w, -236, 100, 0);
}

function fob(w) {
  for (const [x, z, ry] of [[-262, 228, 0], [-262, 248, 0], [-200, 262, 90], [-232, 266, 90]]) tent(w, x, z, 10, 6, 3.6, ry, 0x5a6a48);
  for (const [ax, az, bx, bz] of [[-272, 196, -250, 196], [-210, 196, -190, 196]]) sandbags(w, ax, az, bx, bz);
  w.cyl(-196, FIELD, 214, 0.25, 18, 0x8a9098, { mat: "metal" }); glow(w, -196, FIELD + 18, 214, 0.5, 0.5, 0.5, 0x5ab0ff);
  w.box(-232, FIELD, 228, 20, 0.08, 20, 0x6a6a5a, { col: false, ao: false, mat: "std:concrete", tile: 4 });
}

// ── 담장(비행장 둘레) + 감시탑 + 투광 기둥 ──
function perimeter(w, sp) {
  const seg = (ax, az, bx, bz) => {
    const L = Math.hypot(bx - ax, bz - az), n = Math.ceil(L / 8), ry = Math.atan2(bx - ax, bz - az) / DEG;
    for (let i = 0; i < n; i++) {
      const x = ax + (bx - ax) * (i + 0.5) / n, z = az + (bz - az) * (i + 0.5) / n;
      if (sp.used(x, z, 4) || sp.lane(x, z, -2)) continue;
      const y = w.h(x, z); w.cyl(ax + (bx - ax) * i / n, y - 0.3, az + (bz - az) * i / n, 0.08, 3.6, GREY2, { col: false });
      w.box(x, y, z, 0.06, 3.3, L / n, 0x8a9098, { ry, mat: "glass", ao: false });
    }
  };
  seg(-288, -205, 288, -205); seg(-288, 235, 288, 235); seg(-288, -205, -288, 235); seg(288, -205, 288, 235);
  for (const [x, z] of [[-288, -205], [-288, 235], [288, 235], [0, -205], [-150, -205], [150, 235], [-80, 235]]) if (!sp.used(x, z, 6)) {
    const y = w.h(x, z);
    for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) beam(w, [x + u * 1.8, y, z + v * 1.8], [x + u * 1.3, y + 10, z + v * 1.3], 0.25, OLIVE2, { mat: "paint" });
    w.box(x, y + 10, z, 3.4, 2.4, 3.4, OLIVE2, { mat: "std:panel", tile: 2 }); w.box(x, y + 12.4, z, 4.2, 0.35, 4.2, DARK, { col: false });
  }
}

function backdrop(w) {
  outerGround(w, 16, 0x6a8a44, "grass");
  farRing(w, 700, 980, 24, (x, z) => { const r = w.rand, rr = 90 + r() * 130, h = 40 + r() * 80; w.cyl(x, 12, z, rr, h, mix(0x5a7a44, 0x6a7058, r()), { col: false, rt: rr * 0.5, mat: "std:grass", tile: 40 }); });
}

function build(w) {
  const saved = w.rand;
  w.rand = rng(DEF.seed);
  try {
    w.terrain(height, colorFn, { flat: "grass", flatTint: "1.1, 1.12, 1.0", rockTint: "1.0, 0.95, 0.85", rockLo: 0.3, rockHi: 0.5, seg: Math.round(((w.size + 260) / 560) * (w.quality === "low" ? 200 : 300)) });
    pavement(w); carts(w); hangarHall(w); apron(w); controlTower(w); shelters(w); fuelDepot(w); ils(w); testCell(w); igloos(w); fob(w); samSite(w); alertPad(w);
    const sp = new Space(LANES.map((l) => l.pts), ZONES[DEF.id] || [], { def: DEF });
    for (const k of [[-230, 228, 50], [-100, -110, 80], [-80, -36, 70], [130, -62, 34], [-230, -170, 50], [214, -110, 34], [258, 90, 30], [100, 186, 34], [-140, 166, 50], [0, 60, 30], [20, -168, 60], [80, -192, 40], [-58, -192, 22], [-196, 118, 44]]) sp.take(...k);
    perimeter(w, sp);
    const F = flora(w), r = w.rand;
    // 비행장 안: 활주로·유도로·계류장 밖 잔디에 장비·방벽·초소 (낮게) / 비행장 밖: 숲과 덤불
    const onPave = (x, z) => (Math.abs(x + 196) < 40 && Math.abs(z - 118) < 16) || Math.abs(z - RWY.z) < RWY.w / 2 + 8 || Math.abs(z - 10) < 16 || (x > -212 && x < 52 && z > -110 && z < -6);
    scatter(w, sp, 20, 545, (x, z) => {
      if (onPave(x, z)) return 0;
      const inField = Math.abs(x) < 282 && z > -200 && z < 230, k = r();
      if (inField) {
        if (k < 0.25) { if (!sp.free(x, z, 5)) return 0; const ry = r() * 360; sandbags(w, x - 3, z, x + 3, z); sandbags(w, x - 3, z, x - 3, z + 5); void ry; return 7; }
        if (k < 0.45) { if (!sp.free(x, z, 4)) return 0; w.box(x, w.h(x, z), z, 6, 2.6, 2.4, pick(w, [0x3a5a7a, 0x8a3a2a, 0x5a6a48, 0x6a6a6a]), { ry: ((r() * 4) | 0) * 90, mat: "std:corrug", tile: 2 }); return 5; }
        if (k < 0.6) { if (!sp.free(x, z, 3)) return 0; car(w, x, z, r() * 360, pick(w, [OLIVE, OLIVE2, GREY2])); return 4; }
        if (k < 0.7) { if (!sp.free(x, z, 3)) return 0; const y = w.h(x, z); w.cyl(x, y, z, 0.3, 14, GREY2, { mat: "metal" }); glow(w, x, y + 14, z, 1.6, 0.5, 1.6, 0xfff0d0); w.pool(x, y + 0.1, z, 10, 0xfff0d0, 0.2); return 4; }
        if (k < 0.8) { if (!sp.free(x, z, 3)) return 0; for (let i = 0; i < 3; i++) F.bush(x + (r() - 0.5) * 6, z + (r() - 0.5) * 6, 0.8, 0x6a8a3a); return 3; }
        return 0;
      }
      if (k < 0.55) { if (!sp.free(x, z, 4)) return 0; for (let i = 0; i < 4; i++) F.pine(x + (r() - 0.5) * 10, z + (r() - 0.5) * 10, 0.9 + r() * 0.6); return 7; }
      if (k < 0.85) { if (!sp.free(x, z, 4)) return 0; for (let i = 0; i < 3; i++) F.round(x + (r() - 0.5) * 10, z + (r() - 0.5) * 10, 0.9 + r() * 0.4, 0.26, 0.55); return 6; }
      if (!sp.free(x, z, 3)) return 0; F.rock(x, z, 1 + r() * 1.4, 0x8a8478); return 3;
    }, { ring: 545 });
    for (const l of LANES) lanes(w, [l], { minY: FIELD });
    backdrop(w);
    void uav; void gableRoof; void ROOF; void WH;
  } finally { w.rand = saved; }
}

const DEF = {
  id: "airbase_r3",
  real: "day",   // 반실사 그래픽('높음' 품질만 · realfx.js BIOME · maps/real-kit.js) — 보통·낮음은 예전 그대로
  name: "적 공군기지 본진",
  desc: "적 공군기지 한가운데. 주 활주로와 계류장의 폭격기, 칸막이 방폭문이 이어진 격납고 동, 관제탑과 강화 격납고, 엔진 시운전장과 탄약고를 친다",
  region: { base: "airbase", ops: [8, 12] },
  size: 300,
  ceiling: 210,
  seed: 6303,
  env: {
    sky: { top: 0x3a64b4, horizon: 0xffb880, bottom: 0xb59a78 }, sunDir: [-0.7, 0.24, 0.3], sunColor: 0xffc890, sun: 3.3,
    hemi: 0.5, hemiSky: 0xbcd2ff, hemiGround: 0x9a8058, cloud: 0.55, cloudLit: 0xffe0c0, cloudDark: 0x9a8aa4, horizonGlow: 0x8a4a20,
    fog: { color: 0xf0caa0, near: 300, far: 1800 }, glow: 1.7, exposure: 1.02,
  },
  spawn: { pos: [-230, FIELD + 0.4, 215], yaw: -45 },
  build,
  tracks: [],
  tracking: [],
  combat: { blue: [-230, 220], red: [200, -150], depots: [[-90, 10], [130, -40], [100, 170], [-140, 165]] },
  boss: { pos: [240, 70, -200] },
};

export default DEF;
