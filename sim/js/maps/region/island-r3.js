// 지역 맵: 화산 정상 요새 — 화산섬 안쪽 화산 비탈 (돌파 작전 8~12단계)
//  화산섬 한가운데 큰 화산의 남서 비탈. 북동 맵 밖 화산 어깨의 넓은 단(높이 36)에 적 요새가 앉았고, 그 뒤로 분화구가 붉게 빛난다
//  분화구에서 흘러내린 용암 강이 비탈을 가로질러 서쪽으로 흐르고, 화산재에 덮인 마을과 흑요석 채석장, 지열 발전소, 유황 광산 철도가 비탈에 흩어져 있다
//  · 남서: 화산재 마을(출발 바로 앞, 종탑·급수탑)   · 가운데: 용암 강 철교(트러스 다리) · 용암 분출구
//  · 서·북서: 흑요석 채석장   · 북: 화산 관측소(언덕 위 돔·지진계 탑)   · 북동: 칼데라 포대(발사대 셋) — 그 뒤가 요새 단
//  · 남: 유황 화물역(협궤 철도)   · 남동: 지열 발전소(냉각탑·펌프장)   · 동: 용암 관문(현무암 벽 사이 방폭문 셋 → 지휘 벙커)
//  구역·장치: strikezones.js island_r3 · 비행로: strikelanes.js island_r3 (이 파일의 LANES 와 같은 값)
import * as THREE from "../../../vendor/three.module.min.js";
import { fbm, sm } from "../canyon-terrain.js";
import { flora, beam } from "../canyon-kit.js";
import { lavaMaterial, ribbon as lavaRibbon, palmKit } from "../island-kit.js";
import { ZONES } from "../../modes/strikezones.js";
import { rng } from "../../config.js";
import { glow, P, dim, mix, pick, Space, scatter, outerGround, lanes, ribbon, poles, sandbags, wreck, rails, farRing, polyD, fortSpot, DEG, lattice } from "./rkit.js";
import { mark, stoneHouse, stoneWall, watchtower, ENEMY, EGLOW, WARM, BASALT, BASALT2, LIME, THATCH, TILE } from "./island-r1.js";

const RAIL_Y = 12;
// 용암 강(화산 어깨 → 서쪽 비탈 끝) · 협궤 철도(유황 광산 → 화물역 → 지열 발전소)
export const LAVA = [[262, -150], [160, -64], [60, -20], [-40, 40], [-140, 26], [-230, -40], [-320, -70]];
export const TRACK = [[-262, 104], [-60, 104], [40, 160], [170, 168], [236, 136]];
const BRIDGE_X = -40, DECK = 15;
// 평평한 자리 [x, z, 반경, 높이]
const FL = [[-230, 222, 44, 10], [-150, 150, 40, 12], [-40, 4, 16, 14], [-40, 78, 16, 14], [-170, -120, 36, 8], [30, -150, 24, 24], [186, -150, 26, 30], [112, 128, 36, 12], [20, 180, 30, RAIL_Y], [100, -60, 26, 16]];
const V0 = [470, -470];
const FIN = fortSpot({ id: "island_r3", size: 300, combat: { blue: [-230, 220] } }).fin;   // 요새 자리(요새 단 가운데)
export function height(x, z) {
  const n = fbm(x * 0.006 + 31, z * 0.006 + 14, 3), n2 = fbm(x * 0.03 + 15, z * 0.03 + 18, 2);
  let h = 10 + (n - 0.5) * 14 + (n2 - 0.5) * 1.6;
  // 화산 비탈: 북동으로 갈수록 높아진다 + 큰 화산 원뿔(맵 밖)
  h += 18 * sm(-300, 300, x - z) * (0.6 + n * 0.6);
  const d0 = Math.hypot(x - V0[0], z - V0[1]);
  if (d0 < 340) { const c = 210 * (1 - d0 / 340) ** 1.35 - 46 * sm(48, 20, d0); h = Math.max(h, c); }
  // 요새 단(요새 자리 둘레 반경 150 은 높이 36 으로 판판하게)
  const df = Math.hypot(x - FIN[0], z - FIN[1]);
  if (df < 196) h = h + (36 - h) * sm(196, 150, df);
  for (const [fx, fz, fr, fy] of FL) { const d = Math.hypot(x - fx, z - fz); if (d < fr + 26) h = fy + (h - fy) * sm(fr, fr + 26, d); }
  // 용암 관문 평탄면(x 120..290 · z 30..90, 높이 10)
  { const kx = sm(108, 122, x) * sm(300, 288, x), kz = sm(18, 30, z) * sm(102, 90, z); h = h + (10 - h) * kx * kz; }
  const dr = polyD([TRACK], x, z);
  if (dr < 22) h = h + (RAIL_Y - h) * sm(22, 7, dr);
  // 용암 강 물길: 둑 사이 7m 깊이
  const dl = polyD([LAVA], x, z);
  if (dl < 18) h -= 7 * sm(18, 7, dl);
  return h;
}
const _c = new THREE.Color(), _d = new THREE.Color();
const cmix = (a, b, t) => _c.set(a).lerp(_d.set(b), Math.max(0, Math.min(1, t))).getHex();
function colorFn(x, y, z, slope) {
  const n = fbm(x * 0.02 + 3, z * 0.02 + 5, 2), n2 = fbm(x * 0.09 + 9, z * 0.09 + 2, 2), dl = polyD([LAVA], x, z);
  if (dl < 13) return cmix(0x2a1a14, 0x4a2a1a, n2);                                   // 용암 강 둑: 검게 탄 바위
  if (slope > 0.45) return cmix(0x3a3634, 0x4a4440, n2);                              // 현무암 비탈
  const ash = sm(-220, 140, x - z) * (0.55 + 0.45 * sm(0.3, 0.7, fbm(x * 0.008 + 7, z * 0.008 + 1, 2)));   // 북동(화산 쪽)으로 갈수록 화산재
  const g = cmix(cmix(0x55703a, 0x62803e, n), 0x8a8a5a, sm(0.6, 0.85, n2) * 0.5);
  return cmix(g, cmix(0x5e5854, 0x7a746e, n2), ash);
}

// ── 주 비행로 — strikelanes.js island_r3 과 같은 값 ──
export const LANES = [
  { pts: [[-230, 212], [-150, 150], [-40, 60], [30, -40], [120, -110], [186, -150], [242, -246]], color: 0x5ff0ff },   // 주 비탈길: 마을 ↔ 철교 ↔ 칼데라 포대 ↔ 요새
  { pts: [[-262, 104], [-60, 104], [40, 160], [170, 168], [236, 136]], color: 0xffe14a },                              // 유황 광산 철도
  { pts: [[-230, 212], [-262, 100], [-236, -10], [-170, -120], [30, -150], [186, -150]], color: 0x7dffa0 },            // 서·북 비탈: 채석장 ↔ 관측소
  { pts: [[-40, 60], [40, 80], [170, 92], [236, 136], [276, 100], [276, 60], [150, 60]], color: 0xb08aff },                     // 남동: 지열 발전소 → 용암 관문(동쪽 입구에서 안으로)
  { pts: [[276, 60], [262, -40], [186, -150]], color: 0xff7ad6 },                                                       // 동쪽 비탈: 관문 ↔ 칼데라 포대
  { pts: [[30, -40], [100, -60], [200, 0], [276, 40], [276, 60]], color: 0xffb04a },                                                         // 용암 분출구
];

const ASH = 0x7a7470, CHAR = 0x2a2420;
// 폴리라인 경로(island-kit ribbon 이 쓰는 L 꼴): len · point(t) · dir(t)
function pathOf(pts) {
  const seg = [], acc = [0];
  for (let i = 1; i < pts.length; i++) { const L = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); seg.push(L); acc.push(acc[i - 1] + L); }
  const len = acc[acc.length - 1], at = (t) => { const d = Math.max(0, Math.min(1, t)) * len; let i = 0; while (i < seg.length - 1 && acc[i + 1] < d) i++; return [i, (d - acc[i]) / (seg[i] || 1)]; };
  return { len, point(t) { const [i, u] = at(t); return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * u, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * u]; }, dir(t) { const [i] = at(t); const dx = pts[i + 1][0] - pts[i][0], dz = pts[i + 1][1] - pts[i][1], l = Math.hypot(dx, dz) || 1; return [dx / l, dz / l]; } };
}

// ── 용암: 강(흐르는 재질, 충돌 없음 — 물처럼 표면만), 분화구 빛, 강가 열기 빛 웅덩이 ──
function lava(w) {
  const m = lavaMaterial(w), L = pathOf(LAVA);
  const mesh = lavaRibbon(w, L, 0, 1, 7.5, 0.9, m, { step: 3, tile: 18 }); w.disposables.push(mesh.geometry);
  for (let t = 0.03; t < 1; t += 0.06) { const [x, z] = L.point(t); w.pool(x, w.h(x, z) + 1, z, 22, 0xff6a20, 0.35); }
  // 분화구(맵 밖 화산 꼭대기): 용암 원판 + 붉은 빛 기둥(고정)
  const cy = height(V0[0], V0[1]);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(34, 24), m); disc.rotation.x = -Math.PI / 2; disc.position.set(V0[0], cy + 2, V0[1]); w.scene.add(disc); w.disposables.push(disc.geometry);
  // 용암 강 머리: 비탈에서 솟는 용암 동굴 입구(검은 바위 둔덕 + 붉은 빛)
  { const [x, z] = LAVA[0]; for (let i = 0; i < 9; i++) { const a = -0.6 + (i / 8) * 4.2, d = 12 + (i % 3) * 3, bx = x + Math.cos(a) * d, bz = z + Math.sin(a) * d; w.blob(bx, w.h(bx, bz) + 3, bz, 7, 6 + (i % 3) * 2, 6, CHAR, { mat: "std:rock" }); } w.pool(x, w.h(x, z) + 2, z, 26, 0xff5a1a, 0.5); }
  // 비탈을 흘러내린 굳은 용암 줄기(검은 띠, 충돌 없음)
  for (const pts of [[[320, -260], [260, -200], [230, -170]], [[360, -200], [290, -150], [262, -150]]]) ribbon(w, pts, 9, CHAR, { mat: "std:rock", tile: 4 });
}

// ── 화산재 마을: 재에 덮인 돌집, 돌담, 교회 종탑·급수탑(사수 장치) ──
export const VTOWER = [-164, 136], VTANK = [-132, 166];
function village(w, sp) {
  const Y = 12;
  w.box(VTOWER[0], Y - 0.3, VTOWER[1], 4.4, 14.3, 4.4, 0xb8b4ac, { mat: "std:concrete", tile: 2 });
  for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) w.box(VTOWER[0] + u * 1.8, Y + 14, VTOWER[1] + v * 1.8, 0.8, 3, 0.8, 0xb8b4ac, { mat: "std:concrete" });
  w.box(VTOWER[0], Y + 17, VTOWER[1], 5, 0.6, 5, 0x5a5652, { mat: "paint" }); w.sph(VTOWER[0], Y + 15.4, VTOWER[1], 0.9, 0x8a6a3a, { mat: "metal" });
  mark(w, VTOWER[0], Y + 17.6, VTOWER[1]); w.box(VTOWER[0] + 1.6, Y + 17.6, VTOWER[1], 0.2, 2.6, 0.2, 0x2a2a2a, { col: false });
  for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) w.box(VTANK[0] + u * 2.2, Y, VTANK[1] + v * 2.2, 0.8, 8, 0.8, 0x8a8a84, { mat: "std:concrete" });
  w.cyl(VTANK[0], Y + 8, VTANK[1], 3.4, 4.2, 0xa8a49c, { mat: "paint" }); w.cone(VTANK[0], Y + 12.2, VTANK[1], 3.6, 1.2, 0x6a6a64, { mat: "paint", col: false });
  mark(w, VTANK[0], Y + 13.4, VTANK[1]);
  const homes = [[-178, 160, 0], [-166, 174, 90], [-140, 182, 0], [-118, 150, 90], [-120, 128, 0], [-142, 120, 90], [-182, 124, 0], [-190, 146, 90]];
  for (const [x, z, ry] of homes) if (!sp.lane(x, z, -6)) stoneHouse(w, x, z, 8, 6, ry, ASH);
  const gap = (x, z) => sp.lane(x, z, -6) || Math.hypot(x - VTOWER[0], z - VTOWER[1]) < 6 || Math.hypot(x - VTANK[0], z - VTANK[1]) < 6 || polyD([TRACK], x, z) < 8;
  for (const [ax, az, bx, bz] of [[-196, 112, -196, 188], [-196, 188, -104, 188], [-104, 188, -104, 112], [-104, 112, -196, 112], [-150, 112, -150, 188]]) stoneWall(w, ax, az, bx, bz, 1.2, gap);
  // 재에 덮인 수레 · 무너진 지붕
  for (const [x, z, ry] of [[-128, 140, 30], [-176, 180, 110]]) wreck(w, x, z, ry, 0x6a6460);
}

// ── 용암 강 철교(x -40, 남북으로 물길을 건넌다): 트러스 다리, 교각 둘, 다리 위 폭약 넷(연쇄 장치) ──
export const CHARGES = [[BRIDGE_X, 26], [BRIDGE_X, 36], [BRIDGE_X, 46], [BRIDGE_X, 56]];
function bridge(w) {
  const x = BRIDGE_X, z0 = -6, z1 = 88, L = z1 - z0, cz = (z0 + z1) / 2;
  w.box(x, DECK - 1, cz, 9, 1, L, 0x5a5a58, { mat: "std:concrete", tile: 3 });
  for (const z of [32, 50]) { w.box(x, 4, z, 4, DECK - 5, 4, 0x6a6a64, { mat: "std:concrete", tile: 3 }); w.box(x, 3.6, z, 6, 1.2, 6, CHAR, { mat: "std:rock", col: false }); }
  // 트러스(양옆 x ±4.2): 위 현 + 대각재
  for (const s of [-1, 1]) {
    const bx = x + s * 4.2;
    beam(w, [bx, DECK, z0 + 4], [bx, DECK + 8, z0 + 12], 0.5, 0x8a3a2c, { mat: "paint" }); beam(w, [bx, DECK + 8, z0 + 12], [bx, DECK + 8, z1 - 12], 0.5, 0x8a3a2c, { mat: "paint" }); beam(w, [bx, DECK + 8, z1 - 12], [bx, DECK, z1 - 4], 0.5, 0x8a3a2c, { mat: "paint" });
    for (let z = z0 + 12; z < z1 - 12; z += 10) beam(w, [bx, DECK, z], [bx, DECK + 8, z + 10], 0.3, 0x8a3a2c, { mat: "paint" });
  }
  for (let z = z0 + 12; z <= z1 - 12; z += 20) beam(w, [x - 4.2, DECK + 8, z], [x + 4.2, DECK + 8, z], 0.35, 0x8a3a2c, { mat: "paint" });
  for (const [cx, czz] of CHARGES) mark(w, cx, DECK, czz, 1.2);
  for (const z of [z0 + 2, z1 - 2]) for (const s of [-1, 1]) { w.cyl(x + s * 5.4, DECK, z, 0.15, 5, 0x2a2a2a, { col: false }); glow(w, x + s * 5.4, DECK + 5, z, 0.5, 0.5, 0.5, WARM); }
}

// ── 흑요석 채석장(바닥 8): 계단식 흑요석 벽, 쌓인 흑요석 덩이, 절단기 셋(파괴 장치), 작업 천막 ──
export const CUTTERS = [[-186, -134], [-160, -104], [-150, -138]];
function quarry(w, sp) {
  const r = w.rand, Y = 8, F = flora(w);
  for (const [x, z] of CUTTERS) { w.box(x, Y, z, 4.4, 3, 6, 0xd0a020, { mat: "paint" }); beam(w, [x, Y + 3, z + 2.6], [x, Y + 0.6, z + 6.6], 0.5, 0x8a8a8a, { mat: "metal" }); mark(w, x, Y + 3, z - 1); }
  for (let i = 0; i < 26; i++) { const a = r() * 6.283, d = 30 + r() * 16, x = -170 + Math.cos(a) * d, z = -120 + Math.sin(a) * d; if (!sp.free(x, z, 3, { zone: false })) continue; const s = 2 + r() * 3; w.blob(x, w.h(x, z) + s * 0.4, z, s * 1.3, s, s, 0x1a1820, { mat: "std:rock", grad: [0.4, 1.4] }); }
  for (let i = 0; i < 14; i++) { const x = -196 + r() * 52, z = -146 + r() * 52; if (!sp.free(x, z, 2, { zone: false }) || CUTTERS.some(([a, b]) => Math.hypot(x - a, z - b) < 7)) continue; w.box(x, Y, z, 2.6, 1.6 + r(), 2, 0x1e1c24, { ry: r() * 90, mat: "std:rock", tile: 1 }); }
  for (const [x, z] of [[-196, -100], [-140, -150]]) { w.box(x, Y, z, 8, 3.2, 5, 0x6a5a48, { mat: "std:wood", tile: 2 }); w.box(x, Y + 3.2, z, 9, 0.4, 6, 0x5a6470, { col: false }); w.col.addBox(new THREE.Vector3(x, Y + 3.4, z), new THREE.Vector3(4.5, 0.2, 3)); }
  watchtower(w, -132, -96, 9, 0x5a5048); void F;
}

// ── 화산 관측소(언덕 꼭대기 24): 관측 돔 · 지진계 탑(사수 장치), 관측원 숙소 ──
export const OBS = { dome: [22, -156], mast: [42, -140] };
function observatory(w) {
  const Y = 24, [dx, dz] = OBS.dome, [mx, mz] = OBS.mast;
  w.cyl(dx, Y - 0.5, dz, 6, 6.5, 0xd8d4c8, { mat: "std:concrete" }); w.sph(dx, Y + 6, dz, 5.6, 0xf2f0ea, { mat: "paint", sy: 0.85 }); P(w, dx, Y + 7.5, dz + 5.2, 1.2, 4, 0.2, 0x2a2a2a);
  mark(w, dx, Y + 10.8, dz);
  lattice(w, mx, Y, mz, 16, 1.4, 0x8a9098); mark(w, mx, Y + 16.4, mz, 1.2);
  stoneHouse(w, 6, -170, 9, 6, 0, TILE);
  for (const [ax, az] of [[mx - 7, mz - 7], [mx + 7, mz - 7]]) w.pipe(mx, Y + 14, mz, ax, w.h(ax, az), az, 0.04, 0x2a2a2a, { col: false });
}

// ── 칼데라 포대(언덕 꼭대기 30, 요새 단 앞): 지대공 발사대 셋(파괴 장치), 사격 통제 차량, 말굽형 모래주머니 ──
export const LAUNCHERS = [[174, -154], [198, -154], [186, -130]];
function battery(w) {
  const Y = 30;
  for (const [x, z] of LAUNCHERS) {
    w.box(x, Y, z, 3.4, 1.4, 7, 0x4a5631, { mat: "paint" });
    for (const u of [-0.8, 0.8]) for (const v of [-0.6, 0.6]) beam(w, [x + u, Y + 1.8 + v, z + 2.6], [x + u, Y + 5.4 + v, z - 3], 0.7, 0x5d6b3c, { mat: "paint" });
    w.box(x, Y + 1.4, z + 2.4, 1.6, 1.0, 1.6, ENEMY, { mat: "paint" }); glow(w, x, Y + 2.45, z + 2.4, 0.3, 0.3, 0.3, EGLOW);
    const s = (ax, az, bx, bz) => sandbags(w, x + ax, z + az, x + bx, z + bz, 0x7a7068);
    s(-5, 6, 5, 6); s(-5, 6, -5, -4); s(5, 6, 5, -4);
  }
  w.box(186, Y, -144, 3, 2.4, 7, 0x4a5631, { mat: "paint" }); w.box(186, Y + 2.4, -144, 0.6, 3, 0.6, 0x2c3038); w.box(186, Y + 5.4, -144, 5, 3, 0.4, 0x4a5a4a, { ry: 30 });
}

// ── 지열 발전소(바닥 12): 냉각탑 둘, 터빈 동, 증기관, 펌프장 넷(연쇄 장치) ──
export const PUMPS = [[92, 112], [132, 112], [92, 146], [132, 146]];
function geothermal(w) {
  const Y = 12;
  for (const [x, z] of [[84, 128], [140, 128]]) { w.cyl(x, Y, z, 9, 26, 0xc8c4bc, { rt: 6.4, mat: "std:concrete", tile: 4 }); w.cyl(x, Y + 26, z, 6.6, 0.8, 0x9a968e, { col: false }); }
  w.box(112, Y, 128, 16, 9, 12, 0xd8d0c0, { mat: "std:panel", tile: 3 }); w.box(112, Y + 9, 128, 17, 0.6, 13, 0x5a6470, { col: false }); w.col.addBox(new THREE.Vector3(112, Y + 9.3, 128), new THREE.Vector3(8.5, 0.3, 6.5));
  for (const [x, z] of PUMPS) { w.box(x, Y, z, 5, 3.2, 5, 0x6a7078, { mat: "std:corrug", tile: 2 }); mark(w, x, Y + 3.2, z); }
  for (const [ax, az, bx, bz] of [[92, 112, 112, 122], [132, 112, 112, 122], [92, 146, 112, 134], [132, 146, 112, 134]]) w.pipe(ax, Y + 1.6, az, bx, Y + 1.6, bz, 0.6, 0xa8a49c, { col: false });
  for (const [x, z] of [[70, 150], [154, 108]]) { w.cyl(x, Y, z, 0.2, 9, 0x2a2a2a, { col: false }); glow(w, x, Y + 9, z, 1, 0.4, 1, 0xfff0d0); w.pool(x, Y + 0.1, z, 10, 0xfff0d0, 0.25); }
}

// ── 유황 화물역: 협궤 철도 · 노란 유황 더미 · 적재 플랫폼 ──
function sulfurYard(w) {
  rails(w, TRACK, { y: RAIL_Y });
  for (const [x, z, ry] of [[-268, 104, 90], [240.6, 132, 128]]) w.box(x, RAIL_Y, z, 2.4, 1.6, 1.4, 0xe0392b, { ry, mat: "paint" });
  w.box(20, RAIL_Y, 190, 30, 1.2, 8, 0x8a8478, { mat: "std:concrete", tile: 3 }); w.box(20, RAIL_Y + 1.2, 194, 30, 4, 0.4, 0x6a6458, { col: false }); w.box(20, RAIL_Y + 5.2, 191, 31, 0.4, 7, 0x5a6470, { col: false }); w.col.addBox(new THREE.Vector3(20, RAIL_Y + 5.4, 191), new THREE.Vector3(15.5, 0.2, 3.5));
  for (const [x, z] of [[-10, 196], [44, 200], [0, 208]]) w.cone(x, w.h(x, z) - 0.3, z, 5, 3.6, 0xe8d040, { mat: "std", col: true });
}

// ── 용암 관문(x 136..266, 현무암 벽 z 47 · 73, 높이 22): 방폭문 틀 셋, 서쪽 끝 지휘 벙커(코어) ──
export const GDOORS = [230, 205, 180];
function lavaGate(w) {
  const Y = 10, r = w.rand;
  for (const z of [47, 73]) { w.box(201, Y - 2, z, 130, 24, 2, BASALT, { mat: "std:rock", tile: 6 }); for (let x = 140; x < 264; x += 6) w.blob(x, Y + 22 + r() * 0.6, z, 3.4, 1.6 + r(), 2.6, BASALT2, { mat: "std:rock", col: false }); }
  for (const x of GDOORS) { for (const z of [48.8, 71.2]) w.box(x, Y, z, 2.2, 14, 1.2, 0x5a5e66, { mat: "metal" }); glow(w, x, Y + 13.4, 60, 2.3, 0.2, 24, dim(0xff7a1a, 0.5)); }
  w.box(130, Y - 1, 60, 12, 14, 30, 0x6a6460, { mat: "std:concrete", tile: 4 }); w.blob(126, Y + 13, 60, 12, 5, 18, BASALT2, { mat: "std:rock", col: false });
  P(w, 136.1, Y, 60, 0.2, 7, 8, 0x4a4e56, { mat: "metal" }); glow(w, 136.15, Y + 7.6, 60, 0.1, 0.3, 8, dim(EGLOW, 0.6));
  for (let x = 144; x < 264; x += 12) { glow(w, x, Y + 6, 48.1, 1.2, 0.3, 0.1, dim(0xffb050, 0.8)); glow(w, x, Y + 6, 71.9, 1.2, 0.3, 0.1, dim(0xffb050, 0.8)); w.pool(x, Y + 0.1, 60, 6, 0xffb050, 0.2); }
  for (const [x, z] of [[278, 36], [278, 84]]) watchtower(w, x, z, 10, 0x4a4440);
}

// ── 용암 분출구(바닥 16): 붉게 갈라진 땅(빛 띠), 검은 바위 둔덕, 굳은 용암 덩이 ──
function vents(w) {
  const r = w.rand;
  for (let i = 0; i < 9; i++) { const a = r() * 6.283, d = 6 + r() * 16, x = 100 + Math.cos(a) * d, z = -60 + Math.sin(a) * d, L = 6 + r() * 8; glow(w, x, w.h(x, z) + 0.06, z, L, 0.05, 0.6, dim(0xff5a1a, 0.9), { ry: r() * 180 }); }
  for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.283, x = 100 + Math.cos(a) * 24, z = -60 + Math.sin(a) * 24; const s = 2 + r() * 2; w.blob(x, w.h(x, z) + s * 0.3, z, s * 1.3, s * 0.8, s, CHAR, { mat: "std:rock" }); }
  w.pool(100, 16.1, -60, 26, 0xff6a20, 0.4);
}

function backdrop(w) {
  outerGround(w, 20, 0x4a4440, "rock");
  farRing(w, 700, 980, 22, (x, z) => { if (x > 300 && z < -300) return; const r = w.rand, rr = 90 + r() * 140, h = 40 + r() * 90; w.cyl(x, 16, z, rr, h, mix(0x4a5a3a, 0x5a5650, r()), { col: false, rt: rr * 0.4, mat: "std:rock", tile: 40 }); });
}

function build(w) {
  const saved = w.rand;
  w.rand = rng(DEF.seed);
  try {
    w.terrain(height, colorFn, { flat: "grass", flatTint: "1.0, 1.04, 0.95", rockTint: "0.8, 0.78, 0.8", rockLo: 0.3, rockHi: 0.5, seg: Math.round(((w.size + 260) / 560) * (w.quality === "low" ? 200 : 300)) });
    const sp = new Space(LANES.map((l) => l.pts), ZONES[DEF.id] || [], { def: DEF });
    lava(w); village(w, sp); bridge(w); quarry(w, sp); observatory(w); battery(w); geothermal(w); sulfurYard(w); lavaGate(w); vents(w);
    for (const k of [[-230, 222, 48], [-150, 150, 54], [-40, 40, 52], [-170, -120, 50], [30, -150, 34], [186, -146, 34], [112, 128, 50], [20, 186, 36], [200, 60, 80], [100, -60, 32]]) sp.take(...k);
    const lavaNear = (x, z) => polyD([LAVA], x, z) < 16;
    ribbon(w, LANES[0].pts, 8, 0x4a4440, { line: 0xc8a040, skip: lavaNear });
    for (const i of [2, 5]) ribbon(w, LANES[i].pts, 5, 0x6a5a48, { mat: "std:dirt", tile: 4, skip: lavaNear });
    poles(w, LANES[0].pts, 10, 34, { skip: (x, z) => sp.zone(x, z, -6) || lavaNear(x, z) || polyD([TRACK], x, z) < 8 });
    const F = flora(w), palm = palmKit(w), r = w.rand;
    scatter(w, sp, 15, 545, (x, z) => {
      if (lavaNear(x, z) || polyD([TRACK], x, z) < 10) return 0;
      const k = r(), far = Math.max(Math.abs(x), Math.abs(z)) > 300, ashK = sm(-120, 180, x - z);
      if (ashK > 0.6) {   // 화산재 들판: 죽은 나무·검은 바위·굳은 용암
        if (k < 0.4) { if (!sp.free(x, z, 3)) return 0; F.snag(x, z, 0.9 + r() * 0.5); return 4; }
        if (k < 0.75) { if (!sp.free(x, z, 3)) return 0; F.rock(x, z, 1.2 + r() * 1.8, pick(w, [CHAR, BASALT, BASALT2])); return 4; }
        if (k < 0.85 && !far) { if (!sp.free(x, z, 6)) return 0; stoneHouse(w, x, z, 7, 5, ((r() * 4) | 0) * 90, ASH); return 8; }
        return 0;
      }
      if (k < 0.3) { if (!sp.free(x, z, 4)) return 0; for (let i = 0; i < 3; i++) F.round(x + (r() - 0.5) * 10, z + (r() - 0.5) * 10, 0.9 + r() * 0.5, 0.26, 0.5); return 7; }
      if (k < 0.45) { if (!sp.free(x, z, 4)) return 0; for (let i = 0; i < 2; i++) palm(x + (r() - 0.5) * 8, z + (r() - 0.5) * 8, 7 + r() * 5); return 6; }
      if (k < 0.6) { if (!sp.free(x, z, 3)) return 0; for (let i = 0; i < 3; i++) F.pine(x + (r() - 0.5) * 8, z + (r() - 0.5) * 8, 0.8 + r() * 0.5); return 6; }
      if (k < 0.7 && !far) { if (!sp.free(x, z, 4)) return 0; wreck(w, x, z, r() * 360, pick(w, [0x6a7a5a, 0x5a5652, 0x3a5a7a]), { pickup: r() < 0.5 }); return 5; }
      if (k < 0.8 && !far) { if (!sp.free(x, z, 3)) return 0; sandbags(w, x - 3, z, x + 3, z, 0x7a7068); return 4; }
      if (k < 0.92) { if (!sp.free(x, z, 3)) return 0; F.rock(x, z, 1 + r() * 1.4, BASALT2); F.bush(x + 2, z + 1, 1 + r() * 0.4, mix(0x4a6a34, 0x5a7a3a, r())); return 3; }
      return 0;
    }, { ring: 545 });
    for (const l of LANES) lanes(w, [l], { minY: 0 });
    backdrop(w);
    void LIME; void THATCH; void glow;
  } finally { w.rand = saved; }
}

const DEF = {
  id: "island_r3",
  real: "volcanic",   // 반실사 그래픽('높음' 품질만 · realfx.js BIOME · maps/real-kit.js) — 보통·낮음은 예전 그대로
  name: "화산 정상 요새",
  desc: "화산섬 한가운데 큰 화산의 비탈. 화산재 마을과 용암 강 철교, 흑요석 채석장과 화산 관측소, 지열 발전소와 용암 관문을 지나 분화구 아래 요새 단으로",
  region: { base: "island", ops: [8, 12] },
  size: 300,
  ceiling: 230,
  seed: 7303,
  env: {
    sky: { top: 0x2a4a8a, horizon: 0xffb08a, bottom: 0x8a6a5a }, sunDir: [-0.55, 0.32, 0.4], sunColor: 0xffc8a0, sun: 3.0,
    hemi: 0.55, hemiSky: 0xc8d4ff, hemiGround: 0x7a5a4a, cloud: 0.55, cloudLit: 0xffd8c0, cloudDark: 0x8a7a8a, horizonGlow: 0x8a3a20,
    fog: { color: 0xd8b8a8, near: 300, far: 1700 }, glow: 2.0, exposure: 1.02,
  },
  spawn: { pos: [-230, 10.4, 215], yaw: -45 },
  build,
  tracks: [],
  tracking: [],
  combat: { blue: [-230, 220], red: [200, -150], depots: [[-150, 150], [-40, 40], [112, 128], [30, -150]] },
  boss: { pos: [240, 90, -200] },
};

export default DEF;
