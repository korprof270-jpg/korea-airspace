// 지역 맵: 붉은 협곡 외곽 — 메사 길목과 강 협곡 (돌파 작전 1~5단계, V1.9x~)
//  붉은 협곡(기본맵) 남서쪽 사막 고원. 늦은 오후 햇빛 아래 평평한 메사들이 솟고, 사막 국도와 화물 철도가 강 협곡을 건너 북동쪽 적 협곡으로 이어진다
//  · 남서: 아군 전진 기지(출발)     · 서: 사막 교역소(주유소·모텔·연료 탱크)   · 북서: 모래 채석장(분쇄 공장·컨베이어)
//  · 가운데 북: 메사 꼭대기 중계탑    · 가운데: 강 협곡 철교(화물 철도) · 강변 양수장(협곡을 건너는 송수관)
//  · 남: 유령 광산촌(나무 거리·교회·권양탑)   · 남동: 바위 아치(국도가 그 밑을 지난다)   · 동: 메사 위 협곡 전망대 · 적 전진 캠프(전파 방해 트럭)
//  · 강 협곡은 북에서 남으로 굽이친다(깊이 16m, 바닥 물길은 주 비행로). 북동 맵 밖은 돌파 작전 요새 자리라 비운다
//  구역·장치: strikezones.js canyon_r1 · 비행로: strikelanes.js canyon_r1 (이 파일의 LANES 와 같은 값)
import * as THREE from "../../../vendor/three.module.min.js";
import { fbm, sm } from "../canyon-terrain.js";
import { flora, boulder, rockArch, hoodoo, beam } from "../canyon-kit.js";
import { ZONES } from "../../modes/strikezones.js";
import { rng } from "../../config.js";
import { glow, P, dim, mix, pick, Space, scatter, outerGround, lanes, ribbon, poles, tent, sandbags, wreck, rails, farRing, polyD, DEG } from "./rkit.js";

// ── 지형 ──
export const rx = (z) => 34 + 46 * Math.sin(z * 0.0088 + 0.6) + 10 * Math.sin(z * 0.031);   // 강 협곡 중심선
const WATER_Y = -9, FLOOR = -13, PAD = 3, RAIL_Z = 40, RAIL_Y = 3, BRIDGE_Z = 126;
// 평평하게 다진 터 [x, z, 반경, 높이]
const FL = [[-150, 110, 64, PAD], [-80, 232, 66, PAD], [185, -75, 54, PAD], [104, -48, 40, PAD], [160, 158, 52, PAD], [-230, 210, 56, PAD], [20, 60, 26, PAD]];
// 메사·뷰트 [x, z, 꼭대기 반경, 밑 반경, 높이]
const MESAS = [[-40, -120, 50, 72, 48], [-310, -10, 40, 64, 58], [60, -232, 40, 62, 55], [-130, -300, 44, 66, 44], [300, 262, 50, 80, 52], [-360, 330, 60, 90, 70],
  [420, 120, 50, 80, 62], [-430, -180, 70, 100, 75], [70, 350, 34, 56, 40], [-250, 420, 40, 60, 50], [215, 60, 44, 62, 22], [-60, 420, 50, 75, 58], [430, -40, 45, 70, 66],
  [160, 440, 40, 60, 48], [-470, 80, 50, 80, 60], [-262, 84, 9, 20, 38], [130, -150, 10, 22, 44], [-330, 180, 12, 24, 46], [262, -20, 9, 18, 34], [-180, 330, 14, 26, 36]];
const QUARRY = [-205, -125];
export function height(x, z) {
  const n = fbm(x * 0.008 + 11, z * 0.008 + 3, 3), n2 = fbm(x * 0.03 + 2, z * 0.03 + 7, 2);
  let h = 3 + (n - 0.5) * 9 + Math.sin(x * 0.021 + z * 0.013) * 1.4 + (n2 - 0.5) * 1.6;
  h += 12 * sm(380, 560, Math.max(Math.abs(x), Math.abs(z))) * (0.5 + n);
  for (const [fx, fz, fr, fy] of FL) { const d = Math.hypot(x - fx, z - fz); if (d < fr + 26) h = fy + (h - fy) * sm(fr, fr + 26, d); }
  for (const [mx, mz, rt, rb, top] of MESAS) {
    const a = Math.atan2(z - mz, x - mx), d = Math.hypot(x - mx, z - mz) + (n2 - 0.5) * 10 + Math.sin(a * 5 + mx) * 3.5;
    if (d < rb) h = Math.max(h, h + (top - h) * (0.22 * sm(rb, rb - (rb - rt) * 0.55, d) + 0.78 * sm(rt + 5, rt, d)));
  }
  const dc = Math.abs(z - RAIL_Z); if (dc < 28) h = RAIL_Y + (h - RAIL_Y) * (1 - (1 - sm(9, 28, dc)) * sm(190, 172, x));   // 철도 둑(동쪽 끝 172 까지 메사 기슭을 깎는다)
  const dq = Math.hypot(x - QUARRY[0], z - QUARRY[1]); if (dq < 60) h = Math.min(h, -7 + (h + 7) * sm(30, 60, dq));
  const d = Math.abs(x - rx(z)) + (n2 - 0.5) * 6;
  return FLOOR + (h - FLOOR) * sm(19, 35, d);
}
const STRATA = [0xe9b98a, 0xd98a58, 0xf2d2a6, 0xc9703f, 0xe6a878, 0xb85f38, 0xf0c79a];
const _c = new THREE.Color(), _d = new THREE.Color();
const cmix = (a, b, t) => _c.set(a).lerp(_d.set(b), Math.max(0, Math.min(1, t))).getHex();
function colorFn(x, y, z, slope) {
  const n = fbm(x * 0.02 + 3, z * 0.02 + 5, 3), n2 = fbm(x * 0.07 + 9, z * 0.07 + 2, 2), dr = Math.abs(x - rx(z));
  if (y < WATER_Y + 1.6 && dr < 26) return cmix(0xd8c49a, 0x8a7a58, sm(WATER_Y + 1, WATER_Y - 2, y));
  if (slope > 0.3) { const b = y * 0.16 + n * 2.2, i = Math.floor(b), f = b - i, c = cmix(STRATA[((i % 7) + 7) % 7], STRATA[(((i + 1) % 7) + 7) % 7], sm(0.7, 1, f)); return slope > 0.42 ? c : cmix(0xdcae7c, c, sm(0.3, 0.42, slope)); }
  if (Math.hypot(x - QUARRY[0], z - QUARRY[1]) < 62 && y < 2) return cmix(0xd8c8a8, 0xc0aa88, n2);
  if (y > 18) return cmix(0xe6c79a, 0xd6ae82, n);                                             // 메사 꼭대기
  let c = cmix(cmix(0xe2b07c, 0xd29660, sm(0.4, 0.7, n2)), 0xc9a46a, sm(0.55, 0.75, n) * 0.6);   // 붉은 모래
  c = cmix(c, 0xa8a060, sm(0.62, 0.78, n2) * 0.35);                                           // 마른 풀 얼룩
  return c;
}

// ── 주 비행로 (유도등) — strikelanes.js canyon_r1 과 같은 값 ──
export const LANES = [
  { pts: [[-230, 200], [-150, 128], [-40, 126], [24, 126], [122, 126], [150, 150], [235, 120], [300, 90]], color: 0x5ff0ff },   // 사막 국도: 기지 ↔ 교역소 ↔ 협곡 다리 ↔ 바위 아치
  { pts: [[-280, 40], [80, 40], [160, 40]], color: 0xffe14a },                                                                  // 화물 철도: 철교
  { pts: [[-150, 128], [-196, 60], [-205, -60], [-205, -125]], color: 0xff7ad6 },                                              // 서쪽 흙길: 교역소 ↔ 채석장
  { pts: [[-205, -125], [-110, -150], [-40, -178], [-5, -185]], color: 0xb08aff },                                             // 메사 길: 채석장 ↔ 중계탑 메사 ↔ 협곡
  { pts: [[-230, 205], [-140, 232], [-20, 232], [30, 190], [30, 126]], color: 0x7dffa0 },                                      // 광산촌 길: 기지 ↔ 유령 광산촌 ↔ 다리
  { pts: [[66, 200], [73, 124], [81, 40], [60, 0], [30, -52], [16, -140], [0, -185], [-19, -230], [-17, -280]], color: 0x9fe8ff },   // 협곡 물길(바닥)
  { pts: [[30, 126], [-10, 40], [-20, -52], [100, -52]], color: 0xffb04a },                                                    // 송수관 길: 다리 ↔ 철도 ↔ 양수장
  { pts: [[100, -52], [185, -75], [255, -175]], color: 0xff5a5a },                                                              // 동쪽 길: 양수장 ↔ 적 캠프 → 북동(요새 쪽)
  { pts: [[150, 150], [150, 60], [170, -20], [185, -75]], color: 0xffe14a },                                                    // 전망대 길: 아치 ↔ 전망대 메사 ↔ 적 캠프
];

const SAND = [0xc9a46a, 0xd8b07a, 0xb88a58], ROCK = [0xc98a5a, 0xb8703f, 0xd99a68, 0xa05a38], WOOD = 0x8a6a48, WOOD2 = 0x6a4a2c, ADOBE = 0xd2a272, ADOBE2 = 0xc08a5a, RUST = 0x8a4a2a, STEEL = 0x5a606a, OLIVE = 0x6a6a44, DARK = 0x2c3138;
const ENEMY = 0x6a2a24, EGLOW = 0xff4a2a;

// 사와로 선인장: 줄기 + 팔 둘~셋
function cactus(w, x, z, h, r = w.rand) {
  const y = w.h(x, z) - 0.3, c = mix(0x4a6a34, 0x5a7a3c, r());
  w.cyl(x, y, z, 0.45, h, c, { mat: "std", rt: 0.38 });
  w.sph(x, y + h, z, 0.39, c, { col: false });
  const n = 1 + ((r() * 2.6) | 0);
  for (let i = 0; i < n; i++) {
    const a = r() * 6.28, yy = y + h * (0.35 + r() * 0.3), l = 1.1 + r() * 0.6, ax = x + Math.cos(a) * l, az = z + Math.sin(a) * l, up = h * (0.25 + r() * 0.2);
    w.pipe(x, yy, z, ax, yy + 0.3, az, 0.3, c, { col: false }); w.pipe(ax, yy + 0.3, az, ax, yy + up, az, 0.3, c, { col: false }); w.sph(ax, yy + up, az, 0.3, c, { col: false });
  }
}
// 나무 거짓 앞면 건물(서부 거리): 앞면이 ry 쪽(0 = +z)
function frontier(w, x, z, wd, dp, h, ry, color, o = {}) {
  const y = o.y ?? w.h(x, z), s = Math.sin(ry * DEG), c = Math.cos(ry * DEG), F = (u, v) => [x + c * u + s * v, z - s * u + c * v];
  w.box(x, y, z, wd, h, dp, color, { ry, mat: "std:wood", tile: 2.4 });
  const [fx, fz] = F(0, dp / 2 + 0.2); w.box(fx, y, fz, wd + 0.4, h + 2.6, 0.4, dim(color, 0.92), { ry, mat: "std:wood", tile: 2.4 });
  w.box(fx, y + h + 2.2, fz, wd + 0.9, 0.5, 0.7, dim(color, 0.7), { ry, col: false });
  const [px, pz] = F(0, dp / 2 + 1.6); w.box(px, y + 3.2, pz, wd, 0.25, 2.8, 0x5a4030, { ry, col: false, mat: "std:wood", tile: 2 });
  for (const u of [-wd / 2 + 0.3, wd / 2 - 0.3]) { const [qx, qz] = F(u, dp / 2 + 2.8); w.box(qx, y, qz, 0.22, 3.2, 0.22, 0x5a4030, { ry, col: false }); }
  for (const u of [-wd * 0.28, wd * 0.28]) { const [qx, qz] = F(u, dp / 2 + 0.45); w.box(qx, y + 1.0, qz, 1.4, 1.8, 0.08, o.dark ? 0x14161a : 0x3a4a58, { ry, col: false }); }
  if (o.sign) { const [qx, qz] = F(0, dp / 2 + 0.45); w.box(qx, y + h + 0.4, qz, wd * 0.7, 1.1, 0.08, o.sign, { ry, col: false, mat: "paint" }); }
}
// 철골 격자 송신탑: 바닥 (x, y, z), 높이 h, 밑 반폭 a. 충돌은 다리 캡슐
function lattice(w, x, y, z, h, a, c = 0xb8432c) {
  const lv = [0, 0.3, 0.55, 0.78, 1];
  for (let i = 0; i < lv.length - 1; i++) {
    const y0 = y + h * lv[i], y1 = y + h * lv[i + 1], a0 = a * (1 - lv[i] * 0.82), a1 = a * (1 - lv[i + 1] * 0.82);
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      beam(w, [x + sx * a0, y0, z + sz * a0], [x + sx * a1, y1, z + sz * a1], 0.28, i % 2 ? 0xe8e4dc : c, { mat: "paint", col: i < 2 });
      beam(w, [x + sx * a0, y0, z + sz * a0], [x - sz * a1, y1, z + sx * a1], 0.1, 0x9aa0a8, { mat: "paint", col: false });
    }
  }
  w.col.addCapsule(new THREE.Vector3(x, y + h * 0.3, z), new THREE.Vector3(x, y + h, z), a * 0.55);
}

// ── 아군 전진 기지 (남서, 출발) ──
function fob(w, K) {
  const [x0, z0] = [-230, 210];
  for (const [x, z, ry] of [[-262, 190, 0], [-262, 210, 0], [-262, 230, 0], [-200, 240, 90], [-232, 244, 90]]) tent(w, x, z, 10, 6, 3.6, ry, 0x5a6a48);
  for (const [ax, az, bx, bz] of [[-272, 176, -250, 176], [-210, 176, -190, 176], [-190, 176, -190, 196], [-272, 176, -272, 196]]) sandbags(w, ax, az, bx, bz);
  // 통신 마스트·아군 깃발·헬기 착륙장
  w.cyl(-196, PAD, 196, 0.25, 18, 0x8a9098, { mat: "metal" }); for (const y of [6, 11, 16]) P(w, -196, PAD + y, 196, 2.4, 0.12, 0.12, 0x8a9098);
  glow(w, -196, PAD + 18, 196, 0.5, 0.5, 0.5, 0x5ab0ff);
  w.box(-232, PAD, 210, 18, 0.08, 18, 0x6a6a5a, { col: false, ao: false, mat: "std:concrete", tile: 4 });
  for (let i = 0; i < 3; i++) w.box(-232 + (i - 1) * 2.4, PAD + 0.1, 210, 0.8, 0.04, 9, 0xf2f0ea, { col: false, ao: false });
  for (let i = 0; i < 2; i++) w.box(-232, PAD + 0.1, 210 + (i - 0.5) * 9, 5.6, 0.04, 0.8, 0xf2f0ea, { col: false, ao: false });
  for (const [x, z] of [[-245, 182], [-240, 182], [-206, 222], [-206, 228]]) w.box(x, PAD, z, 2.2, 1.6, 1.4, 0x5a6a48, { mat: "std:panel", tile: 2 });
  for (const [x, z, ry] of [[-214, 190, 30], [-252, 252, -20]]) { w.box(x, PAD + 0.4, z, 2.4, 1.6, 5.2, 0x5a6a48, { ry, mat: "paint" }); P(w, x + Math.sin(ry * DEG) * 1.6, PAD + 2, z + Math.cos(ry * DEG) * 1.6, 2.2, 1.0, 1.8, 0x4a5a3a, { ry }); }
  void K; void x0; void z0;
}

// ── 사막 교역소 (-150, 110): 주유소 캐노피·가게·모텔, 북쪽 연료 탱크 셋(연쇄 장치), 급수탑·풍차 ──
function tradingPost(w, K) {
  const y = PAD;
  // 연료 탱크 셋 (x -156·-144·-132, z 72..84) — 장치 점: 탱크 위 8m
  for (const x of [-156, -144, -132]) {
    for (const z of [74, 82]) w.box(x, y, z, 3.6, 1.2, 1.0, 0x6a6e76, { mat: "std:concrete", tile: 2 });
    w.pipe(x, y + 3, 72.2, x, y + 3, 83.8, 2.2, 0xe8e2d4, { mat: "paint" });
    P(w, x, y + 3, 78, 4.5, 0.4, 0.3, 0xc0392b, { mat: "paint" });
    glow(w, x, y + 5.25, 78, 0.6, 0.12, 6, dim(EGLOW, 0.6));
    w.pipe(x, y + 0.3, 70, x, y + 1.6, 72, 0.25, STEEL, { col: false });
  }
  P(w, -144, y + 0.1, 66, 30, 0.2, 2, STEEL, { mat: "metal" });
  // 주유 캐노피 (-160, 150) + 펌프 넷
  w.box(-160, y + 5, 150, 18, 1.0, 11, 0xe8e2d4, { mat: "paint" });
  glow(w, -160, y + 5, 155.55, 18, 0.35, 0.1, dim(0xffb040, 0.8)); glow(w, -160, y + 5, 144.45, 18, 0.35, 0.1, dim(0xffb040, 0.8));
  for (const x of [-167, -153]) { w.box(x, y, 150, 0.5, 5, 0.5, 0xd0c8b8); for (const s of [-1, 1]) { w.box(x + s * 1.6, y, 150, 0.9, 1.7, 0.6, 0xc0392b, { mat: "paint" }); P(w, x + s * 1.6, y + 1.2, 150.31, 0.6, 0.3, 0.02, 0xf2e6b0); } }
  w.box(-160, y, 150, 22, 0.15, 14, 0x8a8478, { col: false, ao: false, mat: "std:concrete", tile: 4 });
  // 가게 (-118, 104): 흙벽돌 단층, 서쪽 처마
  w.box(-118, y, 104, 14, 6.5, 22, ADOBE, { mat: "std:concrete", tile: 3 });
  w.box(-118, y + 6.5, 104, 14.6, 0.8, 22.6, ADOBE2, { col: false });
  w.box(-126.4, y + 3.4, 104, 2.8, 0.25, 22, 0x5a4030, { col: false, mat: "std:wood", tile: 2 });
  for (const z of [94, 104, 114]) w.box(-127.6, y, z, 0.22, 3.4, 0.22, 0x5a4030, { col: false });
  for (const z of [98, 110]) P(w, -125.06, y + 1.1, z, 0.08, 1.8, 2.2, 0x3a4a58);
  P(w, -125.1, y + 4.8, 104, 0.1, 1.4, 9, 0xd8b048, { mat: "paint" });
  for (let i = 0; i < 6; i++) P(w, -112 + (i % 3) * 1.6, y + 7.3, 98 + ((i / 3) | 0) * 6, 0.9, 0.6, 0.9, 0x6a6e76);
  // 모텔 (서쪽, x -194, z 92..126): 방 여섯 + 처마
  w.box(-194, y, 109, 9, 4.2, 34, 0xe0c8a0, { mat: "std:concrete", tile: 3 });
  w.box(-194, y + 4.2, 109, 9.6, 0.6, 34.6, 0x9a5a3a, { col: false });
  w.box(-188.6, y + 3.1, 109, 2.4, 0.2, 34, 0x9a5a3a, { col: false });
  for (let i = 0; i < 6; i++) { const z = 95 + i * 5.6; P(w, -189.44, y, z, 0.08, 2.2, 1.0, [0x3a6a8a, 0xb85a3a, 0x4a7a4a][i % 3]); glow(w, -189.4, y + 2.5, z + 1.2, 0.08, 0.3, 0.3, dim(0xffd9a0, 0.6)); }
  w.cyl(-196, y, 132, 0.2, 9, 0x5a4030); P(w, -196, y + 7, 132, 0.2, 2.4, 5, 0xe8d8b0, { mat: "paint" }); P(w, -195.85, y + 7.4, 132, 0.12, 1.6, 4, 0xc0392b, { mat: "paint" });
  // 급수탑 (-122, 72)
  const [tx, tz] = [-120, 70];
  for (const [u, v] of [[-2, -2], [2, -2], [2, 2], [-2, 2]]) beam(w, [tx + u * 1.5, y, tz + v * 1.5], [tx + u * 0.9, y + 10, tz + v * 0.9], 0.3, WOOD2, { mat: "std" });
  w.cyl(tx, y + 10, tz, 3.0, 4.6, 0x7a5a3a, { mat: "std:wood", tile: 2 }); w.cone(tx, y + 14.6, tz, 3.3, 1.6, 0x5a4030, { mat: "std" });
  // 풍차 펌프 (-122, 146)
  const [mx, mz] = [-122, 146];
  for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) beam(w, [mx + u * 1.8, y, mz + v * 1.8], [mx + u * 0.3, y + 11, mz + v * 0.3], 0.14, STEEL, { mat: "paint", col: false });
  w.col.addCapsule(new THREE.Vector3(mx, y, mz), new THREE.Vector3(mx, y + 11, mz), 1.1);
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; P(w, mx + Math.cos(a) * 1.4, y + 11.5 + Math.sin(a) * 1.4, mz - 0.8, 0.5, 0.18, 0.06, 0xd8d0c0, { rz: (a / DEG) + 90 }); }
  P(w, mx, y + 11.3, mz + 1.4, 0.06, 0.9, 2.2, 0xc0392b);
  // 간판 기둥
  w.cyl(-140, y, 156, 0.25, 12, STEEL); P(w, -140, y + 10, 156, 5, 2.2, 0.3, 0xffb040, { mat: "paint" }); P(w, -140, y + 10.4, 156.2, 4.2, 1.4, 0.06, 0xc0392b);
  for (const [x, z, ry, c] of [[-176, 132, 70, 0x8a3a2a], [-138, 160, 10, 0x3a5a7a]]) wreck(w, x, z, ry, c, { y });
  void K;
}

// ── 협곡 철교 (철도, z 40): 철골 트레슬 + 협곡 가장자리 작은 역·급수탑 ──
function trestle(w) {
  const c0 = rx(RAIL_Z), x0 = c0 - 48, x1 = c0 + 48, y = RAIL_Y;
  // 상판(윗면 = RAIL_Y): 협곡 위만
  w.box((x0 + x1) / 2, y - 1.4, RAIL_Z, x1 - x0, 1.4, 6, 0x4a3a2a, { mat: "std:wood", tile: 2 });
  for (const s of [-1, 1]) w.box((x0 + x1) / 2, y, RAIL_Z + s * 3.1, x1 - x0, 0.9, 0.15, 0x6a5a48, { col: false });
  // 교각(벤트): 8m 마다 바닥에서 상판까지 — 아래는 넓고 위는 좁은 틀 + 엇걸린 가새
  for (let x = x0 + 4; x <= x1 - 4; x += 8) {
    const g = w.h(x, RAIL_Z); if (g > y - 2.5) continue;
    for (const s of [-1, 1]) beam(w, [x, g, RAIL_Z + s * (3 + (y - g) * 0.12)], [x, y - 1.4, RAIL_Z + s * 2.6], 0.5, 0x5a4a38, { mat: "std" });
    for (let yy = g + 3; yy < y - 2; yy += 5) {
      const wa = 3 + (y - yy) * 0.12, wb = 3 + (y - yy - 4) * 0.12;
      beam(w, [x, yy, RAIL_Z - wa], [x, yy + 4, RAIL_Z + wb], 0.22, 0x6a5a48, { mat: "std", col: false });
      beam(w, [x, yy, RAIL_Z + wa], [x, yy + 4, RAIL_Z - wb], 0.22, 0x6a5a48, { mat: "std", col: false });
    }
    if (x + 8 <= x1 - 4) for (const s of [-1, 1]) beam(w, [x, y - 4, RAIL_Z + s * 2.9], [x + 8, y - 4, RAIL_Z + s * 2.9], 0.2, 0x6a5a48, { mat: "std", col: false });
  }
  // 협곡 서쪽 가장자리의 작은 역 (20, 62)·급수탑 (10, 22)
  w.box(18, PAD, 64, 16, 5, 8, 0xc8a070, { mat: "std:wood", tile: 2.4 });
  w.box(18, PAD + 5, 64, 17.5, 0.5, 10.5, 0x7a3a2a, { col: false });
  w.box(18, PAD, 58.5, 20, 0.6, 3, 0x8a8478, { mat: "std:concrete", tile: 3 });
  P(w, 18, PAD + 3.6, 59.9, 7, 1.0, 0.08, 0xf2e6b0, { mat: "paint" });
  for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) beam(w, [10 + u * 2, PAD, 22 + v * 2], [10 + u * 1.4, PAD + 8, 22 + v * 1.4], 0.28, WOOD2, { mat: "std" });
  w.cyl(10, PAD + 8, 22, 2.6, 4, 0x6a4a2c, { mat: "std:wood", tile: 2 }); w.cone(10, PAD + 12, 22, 2.9, 1.2, 0x4a3828, { mat: "std" });
  w.pipe(10, PAD + 9, 24.6, 10, PAD + 7, 31, 0.25, DARK, { col: false });
  // 신호기 둘
  for (const x of [x0 - 10, x1 + 10]) { w.cyl(x, PAD, RAIL_Z - 5, 0.18, 7, DARK); w.box(x, PAD + 6, RAIL_Z - 5, 0.8, 1.6, 0.6, DARK, { col: false }); glow(w, x, PAD + 6.9, RAIL_Z - 4.68, 0.4, 0.4, 0.05, 0xff4030); }
}

// ── 협곡 위 국도 다리 (z 126): 콘크리트 거더 + 교각 셋 ──
function roadBridge(w) {
  const x0 = 22, x1 = 124, y = PAD;
  w.box((x0 + x1) / 2, y - 1.8, BRIDGE_Z, x1 - x0, 1.8, 13, 0x9a9488, { mat: "std:concrete", tile: 5 });
  P(w, (x0 + x1) / 2, y - 0.02, BRIDGE_Z, x1 - x0, 0.06, 11, 0x3e4046, { mat: "std:asphalt", tile: 6 });
  for (const s of [-1, 1]) { w.box((x0 + x1) / 2, y, BRIDGE_Z + s * 6.3, x1 - x0, 1.0, 0.4, 0xb8b2a4, { mat: "std:concrete", tile: 3 }); }
  for (const x of [48, 73, 98]) { const g = w.h(x, BRIDGE_Z); w.box(x, g - 1, BRIDGE_Z, 3.2, y - 1.8 - g + 1, 8, 0x8a8478, { mat: "std:concrete", tile: 4 }); }
}
// ── 송수관 다리 (z -52): 양수장에서 협곡 서쪽으로 건너는 굵은 관 둘 + 점검 보도 ──
function pipeBridge(w) {
  const x0 = -18, x1 = 80, y = PAD + 1.6;
  for (const s of [-1, 1]) w.pipe(x0, y, -52 + s * 1.6, x1, y, -52 + s * 1.6, 1.2, 0x7a7e86, { mat: "metal" });
  w.box((x0 + x1) / 2, y + 1.3, -52, x1 - x0, 0.15, 1.2, 0x5a5e66, { col: false });
  for (let x = x0 + 8; x < x1 - 4; x += 16) {
    const g = w.h(x, -52); if (g > PAD - 2) continue;
    w.box(x, g - 1, -52, 1.6, y - 1.2 - g + 1, 5, 0x8a8478, { mat: "std:concrete", tile: 3 });
    for (const s of [-1, 1]) P(w, x, y - 1.4, -52 + s * 1.6, 1.8, 0.3, 2.8, 0x4a4e56);
  }
}

// ── 메사 중계탑 (메사 꼭대기 48m): 격자 탑 셋(장치), 접시 안테나, 발전기 막사, 울타리 ──
export const RELAY = [[-62, -138, 36], [-14, -140, 28], [-40, -88, 24]];   // [x, z, 높이]
function relay(w) {
  const Y = 48;
  for (const [x, z, h] of RELAY) {
    lattice(w, x, Y, z, h, 3.2);
    w.box(x, Y + h, z, 3.4, 0.3, 3.4, DARK, { col: false });
    w.box(x, Y + h + 0.3, z, 2, 2, 2, ENEMY, { mat: "paint" });
    glow(w, x, Y + h + 2.3, z, 0.5, 0.5, 0.5, EGLOW);
    for (const y of [h * 0.5, h * 0.75]) { w.cyl(x + 2.2, Y + y, z, 0.7, 2.4, 0xe8e4dc, { col: false }); }
  }
  // 접시 안테나 둘 (원판 + 받침)
  for (const [x, z, ry] of [[-66, -104, 40], [-18, -104, -40]]) {
    w.box(x, Y, z, 1.2, 3, 1.2, STEEL);
    w.cyl(x, Y + 3.2, z, 3.6, 0.5, 0xe8e4dc, { col: false });
    glow(w, x, Y + 3.8, z, 0.5, 0.5, 0.5, dim(EGLOW, 0.7));
    void ry;
  }
  // 발전기 막사 + 연료통 + 울타리 일부
  w.box(-70, Y, -118, 6, 3.2, 10, 0x6a6a5a, { mat: "std:corrug", tile: 2 });
  for (let i = 0; i < 5; i++) w.cyl(-74.5, Y, -124 + i * 1.3, 0.45, 1.1, [0xc23b2e, 0x3f6f9a][i % 2], { mat: "paint", col: false });
  for (let a = 0; a < 360; a += 12) { if (a > 150 && a < 210) continue; const x = -40 + Math.cos(a * DEG) * 42, z = -120 + Math.sin(a * DEG) * 42; w.box(x, Y, z, 0.12, 2.4, 0.12, 0x8a9098, { col: false }); }
  for (let a = 0; a < 360; a += 12) { if (a >= 150 && a < 210) continue; const a1 = a + 12, x0 = -40 + Math.cos(a * DEG) * 42, z0 = -120 + Math.sin(a * DEG) * 42, x1 = -40 + Math.cos(a1 * DEG) * 42, z1 = -120 + Math.sin(a1 * DEG) * 42; P(w, (x0 + x1) / 2, Y + 2.2, (z0 + z1) / 2, 0.06, 0.06, Math.hypot(x1 - x0, z1 - z0), 0x8a9098, { ry: Math.atan2(x1 - x0, z1 - z0) / DEG }); }
  // 적 깃발 둘
  for (const [x, z] of [[-30, -150], [-55, -95]]) { w.cyl(x, Y, z, 0.12, 8, DARK); P(w, x + 1.4, Y + 6.2, z, 2.6, 1.6, 0.05, ENEMY); glow(w, x + 1.4, Y + 6.2, z, 0.8, 0.8, 0.06, EGLOW); }
}

// ── 모래 채석장 (-205, -125): 파낸 구덩이, 서쪽 가장자리 분쇄 공장, 구덩이에서 올라가는 컨베이어, 모래 더미, 굴착기 ──
function quarry(w) {
  const [cx, cz] = QUARRY, F = -7;
  // 분쇄 공장 (-246, -140) 가장자리
  const bx = -246, bz = -140, g = w.h(bx, bz);
  w.box(bx, g - 1, bz, 14, 19, 12, 0x8a8478, { mat: "std:corrug", tile: 3 });
  w.box(bx + 1, g + 18, bz, 6, 4, 6, 0xd8a040, { mat: "paint" });
  w.box(bx + 1, g + 22, bz, 7, 0.4, 7, DARK, { col: false });
  for (const s of [-1, 1]) w.box(bx + 7.1, g + 4, bz + s * 3, 0.1, 6, 2.2, 0x2a2a2a, { col: false });
  w.box(bx - 9, g - 1, bz + 4, 5, 9, 5, 0x9a9488, { mat: "std:concrete", tile: 3 });
  // 컨베이어: 구덩이 바닥 (-214, -112) → 분쇄 공장 꼭대기
  const ax = -214, az = -112, ay = F + 1.5, tx = bx + 4, tz = bz, ty = g + 20, L = Math.hypot(tx - ax, tz - az, ty - ay), Lh = Math.hypot(tx - ax, tz - az);
  const ry = Math.atan2(tx - ax, tz - az) / DEG, rxd = Math.atan2(-(ty - ay), Lh) / DEG;
  w.box((ax + tx) / 2, (ay + ty) / 2 - 0.6, (az + tz) / 2, 2.2, 1.2, L, 0x5a5e66, { ry, rx: rxd, mat: "metal" });
  P(w, (ax + tx) / 2, (ay + ty) / 2 + 0.05, (az + tz) / 2, 1.6, 0.25, L, 0xc0a070, { ry, rx: rxd, mat: "std:dirt", tile: 2 });
  for (let t = 0.15; t < 0.95; t += 0.18) { const x = ax + (tx - ax) * t, z = az + (tz - az) * t, y = ay + (ty - ay) * t, gg = w.h(x, z); beam(w, [x, gg, z], [x, y - 1, z], 0.35, STEEL, { mat: "paint" }); }
  w.box(ax, w.h(ax, az), az, 3, 2.4, 3, 0xd8a040, { mat: "paint" });   // 구동부(장치)
  // 모래·자갈 더미
  for (const [x, z, r, h, c] of [[-238, -92, 12, 9, 0xd8c098], [-252, -112, 9, 7, 0xb8a888], [-176, -164, 11, 8, 0xd0b088], [-226, -170, 8, 6, 0xc8b898]]) { const gg = w.h(x, z); w.cone(x, gg - 0.5, z, r, h, c, { mat: "std:dirt", grad: [0.85, 1.05] }); }
  // 굴착기 (-185, -150): 궤도·몸체·붐·버킷
  const ex = -185, ez = -150, eg = w.h(ex, ez);
  for (const s of [-1, 1]) w.box(ex + s * 1.6, eg, ez, 1.1, 1.1, 5, 0x2a2a2a);
  w.box(ex, eg + 1.1, ez, 3.6, 1.8, 4.2, 0xe0a020, { mat: "paint" }); w.box(ex - 0.8, eg + 2.9, ez - 1.0, 1.6, 1.5, 1.6, 0x2a3a48, { col: false });
  beam(w, [ex, eg + 2.6, ez - 1.6], [ex, eg + 7, ez - 6], 0.6, 0xe0a020, { mat: "paint" }); beam(w, [ex, eg + 7, ez - 6], [ex, eg + 1.2, ez - 9], 0.45, 0xe0a020, { mat: "paint" });
  w.box(ex, eg, ez - 9.6, 1.8, 1.4, 1.4, 0x5a5e66, { col: false });
  // 덤프트럭 둘
  for (const [x, z, ry2] of [[-226, -126, 20], [-196, -98, -60]]) { const gg = w.h(x, z), s = Math.sin(ry2 * DEG), c = Math.cos(ry2 * DEG); w.box(x, gg + 0.9, z, 3, 2.2, 6, 0xd8a040, { ry: ry2, mat: "paint" }); w.box(x + s * 3.6, gg + 0.9, z + c * 3.6, 2.8, 2.6, 1.8, 0xc8c0b0, { ry: ry2, mat: "paint" }); for (const [u, v] of [[-1.3, 2], [1.3, 2], [-1.3, -2], [1.3, -2]]) P(w, x + c * u + s * v, gg, z - s * u + c * v, 0.5, 1.2, 1.2, 0x1c1e22, { ry: ry2 }); }
  // 구덩이 가장자리 안전 난간
  for (let a = 0; a < 360; a += 10) { const x = cx + Math.cos(a * DEG) * 54, z = cz + Math.sin(a * DEG) * 54; if (Math.hypot(x - bx, z - bz) < 14 || polyD([[[-205, -60], [-205, -125]], [[-205, -125], [-110, -150]]], x, z) < 12) continue; w.box(x, w.h(x, z), z, 0.15, 1.1, 0.15, 0xe0a020, { col: false }); }
  void cx; void cz;
}

// ── 유령 광산촌 (-80, 232): 나무 거리(가운데 광장은 비움), 교회, 권양탑과 광미 더미, 급수탑(사수 장치) ──
function ghostTown(w) {
  const COLS = [0x9a7a5a, 0x8a6a4a, 0xa88a68, 0x7a5a42, 0xb09070, 0x8a7058];
  let i = 0;
  for (const x of [-128, -116, -104, -56, -44, -32]) {
    frontier(w, x, 252, 10, 10, 5 + (i % 3) * 1.6, 180, COLS[i % 6], { y: PAD, sign: i === 1 ? 0xd8b048 : i === 4 ? 0xb8483a : null, dark: i % 2 === 0 });
    frontier(w, x + 2, 212, 10, 10, 5.5 + ((i + 1) % 3) * 1.4, 0, COLS[(i + 3) % 6], { y: PAD, sign: i === 2 ? 0x4a7a9a : null, dark: i % 3 === 0 });
    i++;
  }
  // 광장: 우물·마차
  w.cyl(-80, PAD, 232, 1.6, 0.9, 0x8a8478, { mat: "std:concrete", tile: 2 }); for (const s of [-1, 1]) w.box(-80 + s * 1.4, PAD + 0.9, 232, 0.2, 2.2, 0.2, WOOD2, { col: false }); P(w, -80, PAD + 3.1, 232, 3.4, 0.6, 2.2, 0x6a4a2c);
  w.box(-66, PAD + 0.8, 244, 2.2, 1.2, 4, 0x7a5a3a, { ry: 20 }); for (const s of [-1, 1]) P(w, -66 + s * 1.2, PAD, 244, 0.15, 1.6, 1.6, 0x3a2a1a, { ry: 20 });
  // 교회 (-24, 268): 흰 나무 벽, 박공 지붕, 종탑
  w.box(-24, PAD, 268, 10, 7, 16, 0xe8e2d4, { mat: "std:wood", tile: 2.4 });
  for (const s of [-1, 1]) w.box(-24 + s * 2.6, PAD + 7, 268, 6.2, 0.3, 17, 0x5a4030, { rz: s * -38, col: false });
  w.box(-24, PAD + 7, 268, 1.4, 3.6, 16.6, 0x5a4030, { col: false });
  w.box(-24, PAD, 258.5, 4, 14, 4, 0xe8e2d4, { mat: "std:wood", tile: 2.4 }); w.cone(-24, PAD + 14, 258.5, 3, 6, 0x5a4030, { mat: "std" });
  P(w, -24, PAD + 10.5, 256.45, 1.6, 2, 0.1, 0x2a2a2a);
  for (let k = 0; k < 8; k++) { const x = -40 + (k % 4) * 3, z = 284 + ((k / 4) | 0) * 3; w.box(x, PAD, z, 0.15, 1.1, 0.15, 0xd8d0c0, { col: false }); P(w, x, PAD + 0.7, z, 0.7, 0.12, 0.12, 0xd8d0c0); }
  // 권양탑 (-104, 190) — 북쪽 언덕
  const hx = -104, hz = 188, g = w.h(hx, hz);
  for (const s of [-1, 1]) { beam(w, [hx + s * 4, g, hz - 3], [hx + s * 1.2, g + 22, hz], 0.5, WOOD2, { mat: "std" }); beam(w, [hx + s * 4, g, hz + 3], [hx + s * 1.2, g + 22, hz], 0.5, WOOD2, { mat: "std" }); }
  beam(w, [hx, g, hz + 10], [hx, g + 21, hz + 0.5], 0.45, WOOD2, { mat: "std" });
  for (const y of [7, 14]) P(w, hx, g + y, hz, 8 - y * 0.25, 0.3, 0.3, WOOD2);
  w.cyl(hx, g + 21.5, hz, 2.4, 0.4, 0x3a3a3a, { col: false });
  w.box(hx, g, hz + 14, 8, 5, 7, 0x8a6a48, { mat: "std:wood", tile: 2.4 });
  w.box(hx, g - 0.3, hz - 6, 5, 0.6, 5, 0x1a1a1a, { col: false });
  w.cone(-130, w.h(-130, 186) - 1, 186, 16, 9, 0x9a8a78, { mat: "std:dirt", grad: [0.8, 1.05] });
  // 급수탑 (-58, 202) + 펌프 막사 (-48, 198) — 사수 장치
  const tx = -60, tz = 200;
  for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) beam(w, [tx + u * 2.4, PAD, tz + v * 2.4], [tx + u * 1.6, PAD + 11, tz + v * 1.6], 0.32, WOOD2, { mat: "std" });
  w.cyl(tx, PAD + 11, tz, 3.4, 5, 0x7a5a3a, { mat: "std:wood", tile: 2 }); w.cone(tx, PAD + 16, tz, 3.7, 1.8, 0x5a4030, { mat: "std" });
  w.box(-47, PAD, 197, 5, 3.2, 4, 0x8a6a48, { mat: "std:wood", tile: 2.4 }); w.box(-47, PAD + 3.2, 197, 5.6, 0.3, 4.6, RUST, { col: false });
  w.pipe(-49.5, PAD + 1.5, 197, tx + 2, PAD + 11, tz, 0.2, STEEL, { col: false });
  // 무덤 언덕의 마른 나무
  const F = flora(w); F.snag(-10, 290, 1.1); F.snag(-140, 268, 0.9);
}

// ── 강변 양수장 (104, -48): 동쪽 가장자리 펌프장, 협곡으로 내려가는 관, 강 한가운데 취수탑 (사수 장치) ──
function pumpStation(w) {
  w.box(126, PAD, -28, 26, 11, 14, 0xb8b2a4, { mat: "std:concrete", tile: 4 });
  w.box(126, PAD + 11, -28, 26.6, 0.6, 14.6, 0x8a5a3a, { col: false });
  for (let i = 0; i < 5; i++) P(w, 114 + i * 6, PAD + 6, -35.06, 2.8, 2.2, 0.08, 0x3a4a58);
  w.box(126, PAD + 11.6, -28, 4, 3, 4, ENEMY, { mat: "paint" }); glow(w, 126, PAD + 14.7, -28, 0.6, 0.6, 0.6, EGLOW);   // 장치
  w.cyl(140, PAD + 11.6, -24, 0.8, 6, 0x6a6e76, { col: false });
  // 관: 펌프장 → 송수관 다리 동쪽 끝
  for (const s of [-1, 1]) { w.pipe(112, PAD + 1.6, -30 + s * 1.6, 80, PAD + 1.6, -52 + s * 1.6, 1.2, 0x7a7e86, { mat: "metal" }); }
  // 협곡 벽을 타고 내려가는 취수관 + 강 한가운데 취수탑 (30, -72)
  w.pipe(72, PAD + 1, -64, 34, WATER_Y + 1, -70, 0.8, 0x6a6e76, { mat: "metal" });
  w.cyl(30, FLOOR, -72, 3.4, 18, 0x9a9488, { mat: "std:concrete", tile: 3 });
  w.box(30, FLOOR + 18, -72, 8, 0.6, 8, 0x6a6e76, { col: false }); w.box(30, FLOOR + 18.6, -72, 3, 2.4, 3, 0x5a5e66, { mat: "metal" });
  glow(w, 30, FLOOR + 21.1, -72, 0.5, 0.5, 0.5, EGLOW);
  // 변압기·전신주
  for (const [x, z] of [[140, -46], [144, -46]]) w.box(x, PAD, z, 2.6, 3.2, 2.4, 0x6a7078, { mat: "std:panel", tile: 2 });
  w.box(108, PAD, -18, 8, 0.15, 10, 0x8a8478, { col: false, ao: false, mat: "std:concrete", tile: 4 });
}

// ── 바위 아치 (국도가 그 밑을 지난다) + 둘레 후두 ──
function archArea(w) {
  rockArch(w, 179, 107, 201, 167, PAD - 2, 42, 7.5, 0xc0703f, { n: 13 });
  for (const [x, z, h, r] of [[118, 182, 16, 2.2], [126, 196, 22, 2.6], [190, 196, 14, 2], [206, 192, 18, 2.4], [112, 160, 12, 1.8]]) hoodoo(w, x, z, h, r);
  boulder(w, 214, PAD + 2, 150, 6, 4, 5, 0xb86a40, { ry: 20 });
  boulder(w, 170, PAD + 1.5, 196, 4, 3, 5, 0xc0703f, { ry: -30 });
}

// ── 적 전진 캠프 (185, -75): 전파 방해 트럭 넷(연쇄 장치), 천막·모래주머니·투광등·연료 주머니 ──
export const JAMMERS = [[155, -48, 70], [205, -42, -30], [225, -78, 100], [160, -102, 20]];
function enemyCamp(w) {
  for (const [x, z, ry] of JAMMERS) {
    const s = Math.sin(ry * DEG), c = Math.cos(ry * DEG);
    w.box(x, PAD + 0.6, z, 2.6, 2.8, 7, OLIVE, { ry, mat: "paint" });
    w.box(x + s * 4.4, PAD + 0.6, z + c * 4.4, 2.5, 2.4, 2, dim(OLIVE, 0.85), { ry, mat: "paint" });
    for (const [u, v] of [[-1.3, 2.5], [1.3, 2.5], [-1.3, -2.5], [1.3, -2.5], [-1.3, 4.4], [1.3, 4.4]]) P(w, x + c * u + s * v, PAD, z - s * u + c * v, 0.5, 1.2, 1.2, 0x1c1e22, { ry });
    w.cyl(x, PAD + 3.4, z, 0.22, 8, 0x8a9098, { col: false });
    w.col.addCapsule(new THREE.Vector3(x, PAD + 3.4, z), new THREE.Vector3(x, PAD + 11.4, z), 0.4);
    w.box(x, PAD + 11.4, z, 1.5, 1.5, 1.5, ENEMY, { mat: "paint" }); glow(w, x, PAD + 12.9, z, 0.45, 0.45, 0.45, EGLOW);
    w.cyl(x + c * 1.4, PAD + 9.5, z - s * 1.4, 1.4, 0.3, 0xd8d0c0, { col: false });
  }
  for (const [x, z, ry] of [[205, -112, 0], [220, -112, 0], [150, -78, 90]]) tent(w, x, z, 9, 6, 3.4, ry, 0x6a5a3a);
  for (const [ax, az, bx, bz] of [[140, -60, 140, -40], [228, -60, 228, -40], [176, -112, 196, -112]]) sandbags(w, ax, az, bx, bz, 0xb8a078);
  for (const [x, z] of [[200, -60], [170, -95]]) { w.cyl(x, PAD, z, 0.15, 7, DARK); P(w, x, PAD + 7, z, 1.6, 0.6, 0.6, DARK); glow(w, x, PAD + 6.9, z + 0.32, 1.3, 0.3, 0.05, 0xfff0d0); w.pool(x, PAD + 0.1, z + 6, 7, 0xfff0d0, 0.25); }
  for (const [x, z] of [[232, -98], [236, -92]]) w.box(x, PAD, z, 4.5, 1.2, 3, 0x3a3a30, { mat: "std:panel", tile: 2 });
  for (const [x, z] of [[192, -30], [176, -118]]) { w.cyl(x, PAD, z, 0.12, 8, DARK); P(w, x + 1.4, PAD + 6.2, z, 2.6, 1.6, 0.05, ENEMY); glow(w, x + 1.4, PAD + 6.2, z, 0.8, 0.8, 0.06, EGLOW); }
}

// ── 협곡 전망대 (메사 위 22m): 강철 관측탑(장치: 레이더)과 레이더 차량 둘, 망원경·안내판 ──
export const RADARS = [[238, 78], [195, 82], [232, 38]];
function overlook(w) {
  const Y = 22, [tx, tz] = RADARS[0];
  lattice(w, tx, Y, tz, 26, 3.2, 0x7a8088);
  w.box(tx, Y + 26, tz, 7, 3.2, 7, 0x8a9098, { mat: "std:panel", tile: 2 }); P(w, tx, Y + 27.2, tz, 7.1, 1.4, 7.1, 0x3a5a7a);
  w.box(tx, Y + 29.2, tz, 7.6, 0.4, 7.6, DARK, { col: false });
  w.box(tx, Y + 29.6, tz, 1.4, 1.6, 1.4, ENEMY, { mat: "paint" }); w.box(tx, Y + 31.2, tz, 4.4, 0.3, 1.2, 0xd8d0c0, { col: false });
  for (const [x, z] of RADARS.slice(1)) {
    const g = w.h(x, z);
    w.box(x, g + 0.6, z, 2.6, 2.8, 6, OLIVE, { mat: "paint" });
    w.cyl(x, g + 3.4, z, 0.3, 1.6, DARK, { col: false }); w.box(x, g + 5, z, 3.6, 1.4, 0.3, 0xd8d0c0, { col: false });
    glow(w, x, g + 5.9, z, 0.4, 0.4, 0.4, EGLOW);
  }
  for (const [x, z] of [[204, 50], [222, 46]]) { w.cyl(x, Y, z, 0.12, 1.3, DARK, { col: false }); P(w, x, Y + 1.3, z, 0.3, 0.3, 1.0, 0x4a4e56); }
  P(w, 214, Y, 72, 0.15, 1.6, 0.15, WOOD2); P(w, 214, Y + 1.2, 72, 2, 1.2, 0.1, 0x6a4a2c);
}

// ── 바깥 고리·원경 ──
function backdrop(w) {
  outerGround(w, 14, 0xc9a06a, "dirt");
  farRing(w, 700, 980, 26, (x, z, i) => {
    const r = w.rand, h = 40 + r() * 90, rr = 50 + r() * 90, c = STRATA[i % 7];
    w.cyl(x, 0, z, rr, h, c, { col: false, rt: rr * (0.72 + r() * 0.12), mat: "std:rock", tile: 30 });
    w.cyl(x, h, z, rr * (0.74 + r() * 0.1), 3, dim(c, 0.9), { col: false, rt: rr * 0.7, mat: "std:rock", tile: 30 });
    if (r() < 0.5) w.cyl(x + rr * 0.9, 0, z - rr * 0.3, rr * 0.3, h * 0.8, STRATA[(i + 3) % 7], { col: false, rt: rr * 0.2, mat: "std:rock", tile: 20 });
  });
}

function build(w) {
  const saved = w.rand;
  w.rand = rng(DEF.seed);
  try {
    w.terrain(height, colorFn, { flat: "dirt", flatTint: "1.4, 1.34, 1.18", rockTint: "1.32, 0.8, 0.55", rockLo: 0.2, rockHi: 0.4, seg: Math.round(((w.size + 260) / 560) * (w.quality === "low" ? 200 : 300)) });
    w.water(WATER_Y, 0x2a7a78);
    const K = {};
    fob(w, K); tradingPost(w, K); trestle(w); roadBridge(w); pipeBridge(w); relay(w); quarry(w); ghostTown(w); pumpStation(w); archArea(w); enemyCamp(w); overlook(w);
    // 길: 국도(아스팔트 + 노란 중앙선) · 흙길 · 철길
    const onBridge = (x, z) => (Math.abs(z - BRIDGE_Z) < 8 && x > 20 && x < 126) || Math.abs(x - rx(z)) < 32;
    ribbon(w, LANES[0].pts, 11, 0x45474c, { line: 0xe8c040, skip: onBridge });
    for (const i of [2, 3, 4, 6, 7, 8]) ribbon(w, LANES[i].pts, 7, 0xb8946a, { mat: "std:dirt", tile: 4, skip: (x, z) => Math.abs(x - rx(z)) < 32 || Math.hypot(x - QUARRY[0], z - QUARRY[1]) < 40 || (i === 3 && Math.hypot(x + 40, z + 120) < 66) });
    const c0 = rx(RAIL_Z);
    rails(w, [[-560, RAIL_Z], [c0 - 48, RAIL_Z]], { y: RAIL_Y }); rails(w, [[c0 - 48, RAIL_Z], [c0 + 48, RAIL_Z]], { y: RAIL_Y, bed: 0x4a3a2a }); rails(w, [[c0 + 48, RAIL_Z], [166, RAIL_Z]], { y: RAIL_Y });
    w.box(168, RAIL_Y, RAIL_Z, 1.2, 1.4, 3.4, 0xc0392b, { mat: "paint" }); glow(w, 168, RAIL_Y + 1.5, RAIL_Z, 0.2, 0.2, 2.6, 0xff4030);   // 차막이
    // 전신주: 국도·광산촌 길 옆
    const sp = new Space(LANES.map((l) => l.pts), ZONES[DEF.id] || [], { def: DEF });
    const poleSkip = (x, z) => Math.abs(x - rx(z)) < 36 || sp.zone(x, z, -4) || sp.used(x, z);
    poles(w, LANES[0].pts, 13, 34, { skip: poleSkip }); poles(w, LANES[4].pts, -12, 34, { skip: poleSkip });
    // 구조물 자리(흩어 놓기가 피하게)
    for (const k of [[-150, 110, 70], [-80, 232, 66], [185, -75, 60], [110, -40, 44], [160, 158, 40], [-230, 210, 58], [190, 137, 44], [215, 60, 64], [-40, -120, 74], [-205, -125, 64], [-104, 190, 20], [-130, 186, 18], [18, 60, 14], [10, 22, 6], [-24, 268, 18]]) sp.take(...k);
    for (const m of MESAS) sp.take(m[0], m[1], m[3] * 0.92);
    sp.lanes.push([[-560, RAIL_Z], [170, RAIL_Z]]);
    const F = flora(w), r = w.rand, inGorge = (x, z, m = 0) => Math.abs(x - rx(z)) < 40 + m;
    // 채움: 선인장·덤불·바위·후두 무리·버려진 차·작은 오두막 (협곡·비행로·구역·요새 자리 피함)
    scatter(w, sp, 26, 540, (x, z) => {
      if (inGorge(x, z, 4)) return 0;
      const k = r(), far = Math.max(Math.abs(x), Math.abs(z)) > 330;
      if (k < 0.34) { if (!sp.free(x, z, 2)) return 0; cactus(w, x, z, 4 + r() * 6); if (r() < 0.6) cactus(w, x + 4 + r() * 3, z + (r() - 0.5) * 6, 3 + r() * 4); return 3; }
      if (k < 0.55) { if (!sp.free(x, z, 3)) return 0; for (let i = 0; i < 4; i++) F.bush(x + (r() - 0.5) * 9, z + (r() - 0.5) * 9, 0.8 + r() * 0.6, mix(0x8a8a4a, 0x6a7a3a, r())); F.rock(x, z, 1 + r() * 1.6, pick(w, ROCK)); return 5; }
      if (k < 0.72) { if (!sp.free(x, z, 8)) return 0; const g = w.h(x, z); boulder(w, x, g + 1.5, z, 4 + r() * 4, 2.5 + r() * 3, 4 + r() * 4, pick(w, ROCK), { ry: r() * 180 }); return 9; }
      if (k < 0.84) { if (!sp.free(x, z, 10)) return 0; const n = 2 + ((r() * 3) | 0); for (let i = 0; i < n; i++) hoodoo(w, x + (r() - 0.5) * 14, z + (r() - 0.5) * 14, 9 + r() * 14, 1.6 + r() * 1.2); return 12; }
      if (k < 0.9 && !far) { if (!sp.free(x, z, 4)) return 0; wreck(w, x, z, r() * 360, pick(w, [0x8a4a2a, 0x6a5a48, 0x4a5a6a, 0x9a8a6a]), { pickup: r() < 0.5 }); return 5; }
      if (k < 0.95 && !far) { if (!sp.free(x, z, 6)) return 0; const g = w.h(x, z), ry = r() * 90; w.box(x, g - 0.2, z, 6, 3.2, 5, pick(w, [0x8a6a48, 0x9a7a5a, ADOBE]), { ry, mat: "std:wood", tile: 2.4 }); w.box(x, g + 3, z, 6.8, 0.25, 5.8, RUST, { ry, rz: 6, col: false, mat: "std:corrug", tile: 2 }); return 7; }
      if (!sp.free(x, z, 3)) return 0; F.snag(x, z, 0.8 + r() * 0.4); return 3;
    }, { ring: 545 });
    // 협곡 바닥: 바위·갈대
    for (let z = -540; z <= 540; z += 14) for (const s of [-1, 1]) {
      const x = rx(z) + s * (12 + r() * 6); if (sp.lane(x, z, -6) || Math.abs(z - RAIL_Z) < 10 || Math.abs(z - BRIDGE_Z) < 10 || Math.abs(z + 52) < 6 || Math.hypot(x - 30, z + 72) < 8) continue;
      if (r() < 0.5) F.reed(x, z, 1 + r() * 0.5, 0x9aa050); else F.rock(x, z, 1.2 + r() * 1.5, pick(w, ROCK));
    }
    lanes(w, LANES, { minY: WATER_Y + 0.25 });
    backdrop(w);
  } finally { w.rand = saved; }
}

const DEF = {
  id: "canyon_r1",
  real: "desert",   // 반실사 그래픽('높음' 품질만 · realfx.js BIOME · maps/real-kit.js) — 보통·낮음은 예전 그대로
  name: "붉은 메사 길목",
  desc: "붉은 협곡 남서쪽 사막 고원. 메사 꼭대기 중계탑과 협곡 철교, 유령 광산촌과 바위 아치 사이로 강 협곡을 따라 적 협곡으로 들어간다",
  region: { base: "canyon", ops: [1, 5] },
  size: 300,
  ceiling: 190,
  seed: 5101,
  env: {
    sky: { top: 0x3a62b0, horizon: 0xffc890, bottom: 0xc79a78 }, sunDir: [0.6, 0.3, -0.6], sunColor: 0xffbe80, sun: 3.5,
    hemi: 0.52, hemiSky: 0xbcd0ff, hemiGround: 0x8a5a3a, cloud: 0.4, cloudLit: 0xfff0dc, cloudDark: 0xb08a90,
    fog: { color: 0xecc49a, near: 300, far: 2000 }, exposure: 1.0, horizonGlow: 0x8a4a20,
  },
  spawn: { pos: [-230, PAD + 0.4, 200], yaw: -45 },
  build,
  tracks: [],
  tracking: [],
  combat: { blue: [-230, 210], red: [200, -150], depots: [[-150, 110], [100, -52], [-80, 232], [185, -75]] },
  boss: { pos: [240, 40, -200] },
};

export default DEF;
