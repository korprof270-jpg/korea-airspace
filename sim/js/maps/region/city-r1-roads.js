// 네온 시티 외곽(city_r1) — 길과 물: 바닥·배수 운하, 고가 고속도로 둘(동서 A · 남북 B)과 분기점 램프, 표지 갠트리, 요금소, 화물 인입선과 운하 철교
//  · A: z = -110 동서 고가(상판 윗면 12m, 폭 26)        · B: x = 100 남북 고가(상판 22m, 폭 24). z -5..105 에서 땅으로 내려와 남쪽 요금소로
//  · 분기점: 남서 고리 램프(가운데가 작전 구역) · 북서 곁램프 · 남동 곁램프. A 와 B 사이 7.8m 틈은 지름길
//  · 운하: x -132..-108 (바닥 -6, 수면 -4.2), 남북으로 길게. 화물 인입선(z 110)이 철교로 건넌다
import * as THREE from "../../../vendor/three.module.min.js";
import { ring, bar, truss } from "../city-kit.js";
import { DEG, MAG, CYA, YEL, GRN, ORG, RED, WARM, WHT, glow, P, conc, dim, pick, pave, arcRamp, truck, ASPH, ROAD, PAD, CARS, BOXC } from "./city-r1-kit.js";

export const A_Z = -110, A_Y = 12, A_W = 26;
export const B_X = 100, B_Y = 22, B_W = 24, B_S0 = -5, B_S1 = 105;
export const CX0 = -132, CX1 = -108, CW_Y = -4.2;
export const RAIL_Z = 110, R1_Z = 40;
export const bY = (z) => (z <= B_S0 ? B_Y : z >= B_S1 ? 0.2 : B_Y - ((z - B_S0) / (B_S1 - B_S0)) * (B_Y - 0.2));
export const inCanal = (x) => x > CX0 && x < CX1;
const EDGE = 540;                         // 고가·철길이 이어지는 끝(돌파 작전 반경 520 바깥까지)
const SOLID = 530;                        // 이 안쪽만 충돌체

// 지상 도로: [x0, z0, x1, z1, 폭] — 차선 표시는 빛 띠(어두운 회색)
export const ROADS = [
  [-EDGE, R1_Z, EDGE, R1_Z, 16],          // 국도(동서)
  [-250, 280, -250, -280, 12],            // 서쪽 길(남북)
  [-20, R1_Z, -20, -280, 12],             // 물류 축(남북)
  [160, 240, 160, -280, 12],              // 동쪽 길(남북)
  [-280, -185, 10, -185, 12],             // 물류단지 안길(동서)
  [-92, 145, 160, 145, 10],               // 남쪽 길(동서)
  [-92, 240, -92, -150, 10],              // 운하 둑길(남북)
  [-250, 205, -92, 205, 10],              // 휴게소 진입로
];

export function ground(w) {
  // 운하만 파인 평지. 충돌 높이는 지형 함수, 보이는 바닥은 운하를 뺀 두 장
  w.col.setTerrain((x, z) => (inCanal(x) ? -6 : 0));
  for (const b of [[-1000, CX0, -1000, 1000], [CX1, 1000, -1000, 1000]]) w.ground(0x30362f, "grass", 9, { vary: 0.14, bounds: b });
  w.water(CW_Y, 0x173a4c);
  P(w, (CX0 + CX1) / 2, -6.6, 0, CX1 - CX0, 0.6, 2000, 0x0b1820, { ao: false });
  // 운하 옹벽(충돌, 날 수 있는 범위만)과 둑 위 경계 띠
  for (const [x, c] of [[CX0 - 0.5, CYA], [CX1 + 0.5, MAG]]) {
    for (let z = -SOLID; z < SOLID; z += 60) conc(w, x, -6, z + 30, 1, 6.05, 60, 0x4a4f5a);
    conc(w, x, -6, 0, 1, 6.05, 2000, 0x4a4f5a, { col: false });
    glow(w, x + (x < -120 ? 0.52 : -0.52), -1.0, 0, 0.06, 0.14, 1060, dim(c, 0.55));
  }
  for (let z = -510; z <= 510; z += 30) w.pool(-120, CW_Y + 0.05, z, 6, CYA, 0.1);
}

// 지상 도로와 차선
export function roads(w) {
  for (const [x0, z0, x1, z1, wd] of ROADS) {
    const ax = x0 === x1, len = ax ? Math.abs(z1 - z0) : Math.abs(x1 - x0), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    if (ax) P(w, cx, 0.02, cz, wd, 0.08, len, ROAD, { mat: "std:wetasphalt", tile: 9, ao: false });
    else P(w, cx, 0.02, cz, len, 0.08, wd, ROAD, { mat: "std:wetasphalt", tile: 9, ao: false });
    // 가운데 점선 + 양옆 실선
    for (let t = -len / 2 + 4; t < len / 2; t += 12) { if (ax) glow(w, cx, 0.11, cz + t, 0.2, 0.02, 5, 0x55501e); else glow(w, cx + t, 0.11, cz, 5, 0.02, 0.2, 0x55501e); }
    for (const s of [-1, 1]) { if (ax) glow(w, cx + s * (wd / 2 - 0.6), 0.11, cz, 0.16, 0.02, len, 0x3c4048); else glow(w, cx, 0.11, cz + s * (wd / 2 - 0.6), len, 0.02, 0.16, 0x3c4048); }
  }
  // 운하를 건너는 길 다리(낮은 판: 아래 물 위는 4m 남짓 — 좁은 지름길)
  for (const [z, wd] of [[R1_Z, 16], [-185, 12], [205, 10]]) {
    conc(w, -120, -0.9, z, CX1 - CX0 + 4, 0.92, wd + 1, 0x4a4f5a);
    P(w, -120, 0.02, z, CX1 - CX0 + 4, 0.08, wd, ROAD, { mat: "std:wetasphalt", tile: 9 });
    for (const s of [-1, 1]) { w.box(-120, 0.02, z + s * (wd / 2 + 0.3), CX1 - CX0 + 4, 1.0, 0.3, 0x596273); glow(w, -120, 1.02, z + s * (wd / 2 + 0.3), CX1 - CX0 + 4, 0.08, 0.12, dim(WARM, 0.8)); }
    glow(w, -120, -0.98, z, CX1 - CX0, 0.06, 0.3, dim(CYA, 0.6));
    w.gap("운하 다리 아래", -120, -2.2, z, 0, 18, 3.6, 380);
  }
}

// 고가 상판 한 토막(축 방향 x 또는 z): 상판·포장·난간·불빛 띠
function deck(w, ax, c, a0, a1, y, wd, o = {}) {
  const len = a1 - a0, m = (a0 + a1) / 2, col = Math.abs(m) <= SOLID;
  const B = (u, yy, v, su, sy, sv, cc, oo) => (ax === "x" ? w.box(m + u, yy, c + v, su, sy, sv, cc, oo) : w.box(c + v, yy, m + u, sv, sy, su, cc, oo));
  B(0, y - 1.3, 0, len, 1.3, wd, 0x474c57, { mat: "std:concrete", tile: 6, col });
  B(0, y - 0.02, 0, len, 0.05, wd - 1.2, 0x2e3138, { mat: "std:wetasphalt", tile: 9, col: false });
  for (const s of [-1, 1]) {
    B(0, y, s * (wd / 2 - 0.2), len, 0.95, 0.4, 0x6a7080, { col });
    B(0, y + 0.95, s * (wd / 2 - 0.2), len, 0.08, 0.12, dim(o.light ?? ORG, 0.8), { mat: "glow", col: false });
  }
  B(0, y - 0.01, 0, len, 0.04, 0.25, 0x55501e, { mat: "glow", col: false });      // 중앙선
  for (const s of [-1, 1]) for (let t = -len / 2 + 6; t < len / 2; t += 14) B(t, y, s * wd / 4, 5, 0.03, 0.18, 0x3c4048, { mat: "glow", col: false });
}
// 교각(두 기둥 + 머리보). 축 ax 를 가로지르는 방향으로 기둥 둘
function pier(w, ax, c, t, y, wd) {
  const col = Math.abs(t) <= SOLID;
  for (const s of [-1, 1]) {
    const [x, z] = ax === "x" ? [t, c + s * wd * 0.27] : [c + s * wd * 0.27, t];
    if (col) w.pipe(x, 0, z, x, y - 1.3, z, 1.1, 0x5a606c, { mat: "std" }); else conc(w, x, 0, z, 2, y - 1.3, 2, 0x5a606c, { col: false });
  }
  if (ax === "x") conc(w, t, y - 2.6, c, 2.6, 1.3, wd * 0.8, 0x5a606c, { col }); else conc(w, c, y - 2.6, t, wd * 0.8, 1.3, 2.6, 0x5a606c, { col });
  if (ax === "x") glow(w, t, y - 2.66, c, 0.3, 0.06, wd * 0.6, dim(CYA, 0.6)); else glow(w, c, y - 2.66, t, wd * 0.6, 0.06, 0.3, dim(CYA, 0.6));
}

// ── 고가 고속도로 A·B 와 분기점 ──
export function expressways(w, K, keep) {
  // A: 동서. 60m 토막(충돌 칸을 잘게), 교각은 40m 마다 — 비행로·운하·B 와 겹치는 자리는 건너뛴다
  for (let x = -EDGE; x < EDGE; x += 60) deck(w, "x", A_Z, x, Math.min(x + 60, EDGE), A_Y, A_W);
  for (let x = -500; x <= 500; x += 40) {
    if (Math.abs(x - B_X) < 16 || x > CX0 - 6 && x < CX1 + 6 || keep.lane(x, A_Z - 7, 1.5) || keep.lane(x, A_Z + 7, 1.5)) continue;
    pier(w, "x", A_Z, x, A_Y, A_W);
  }
  // B: 남북. 북쪽은 22m 높이, 경사 구간, 남쪽은 땅 위(요금소)
  for (let z = -EDGE; z < B_S0; z += 60) deck(w, "z", B_X, z, Math.min(z + 60, B_S0), B_Y, B_W, { light: YEL });
  {
    const L = B_S1 - B_S0, hl = Math.hypot(L, B_Y - 0.2), rx = Math.atan2(B_Y - 0.2, L) / DEG, n = 4;
    for (let i = 0; i < n; i++) {      // 경사 상판(조각 넷으로 충돌을 잘게)
      const z0 = B_S0 + (L * i) / n, z1 = B_S0 + (L * (i + 1)) / n, zm = (z0 + z1) / 2, ym = bY(zm), ln = (hl / n) * 1.02;
      w.box(B_X, ym - 1.3, zm, B_W, 1.3, ln, 0x474c57, { rx, mat: "std:concrete", tile: 6 });
      P(w, B_X, ym - 0.02, zm, B_W - 1.2, 0.05, ln, 0x2e3138, { rx, mat: "std:wetasphalt", tile: 9 });
      for (const s of [-1, 1]) { w.box(B_X + s * (B_W / 2 - 0.2), ym, zm, 0.4, 0.95, ln, 0x6a7080, { rx }); glow(w, B_X + s * (B_W / 2 - 0.2), ym + 0.95, zm, 0.12, 0.08, ln, dim(YEL, 0.8), { rx }); }
      glow(w, B_X, ym - 0.01, zm, 0.25, 0.04, ln, 0x55501e, { rx });
    }
    for (const s of [-1, 1]) conc(w, B_X + s * (B_W / 2 - 0.5), 0, B_S1 - 18, 1, 3.4, 36, 0x5a606c);      // 경사 끝 옹벽
  }
  // B 남쪽 지상 구간(요금소를 지나 맵 끝까지)
  P(w, B_X, 0.02, (B_S1 + EDGE) / 2, B_W, 0.09, EDGE - B_S1, ASPH, { mat: "std:wetasphalt", tile: 9, ao: false });
  for (let z = B_S1 + 4; z < EDGE; z += 12) if (z < 178 || z > 202) glow(w, B_X, 0.12, z, 0.25, 0.02, 5, 0x55501e);
  for (let z = -520; z <= 90; z += 36) {
    if (Math.abs(z - A_Z) < 18 || keep.lane(B_X - 7, z, 1.5) || keep.lane(B_X + 7, z, 1.5)) continue;
    const y = bY(z); if (y < 6) continue;
    pier(w, "z", B_X, z, y, B_W);
  }
  // A·B 사이 틈(지름길)
  w.gap("분기점 상판 사이", B_X, A_Y + 4.2, A_Z, 90, 22, 6.5, 650);
  // 분기점 램프: 남서 고리(270°, 12 → 22m) · 북서 곁램프(B → A) · 남동 곁램프(A → B)
  arcRamp(w, 50, -50, 38, -90, -360, A_Y, B_Y, 9, { cols: [-125, -150, -215, -245, -275, -305, -335] });
  conc(w, 50, A_Y - 1.3, -94.5, 9, 1.3, 5, 0x474c57);                                     // 고리 → A 잇는 판
  arcRamp(w, 50, -160, 37, 0, 90, B_Y, A_Y, 9, { cols: [30, 62], light: YEL });
  arcRamp(w, 150, -60, 37, -90, -180, A_Y, B_Y, 9, { cols: [-122, -150] });
  // 표지 갠트리(A 위 둘, B 위 하나): 녹색 표지판과 난간 위 장비함
  for (const x of [20, -35]) gantry(w, K, "x", A_Z, x, A_Y, A_W, x > 0 ? "hwA" : "hwB");
  gantry(w, K, "z", B_X, -30, B_Y, B_W, "hwC");
  // 상판 가로등(오렌지 나트륨등): 고가 위 높이에 기둥
  for (let x = -480; x <= 480; x += 48) if (Math.abs(x - B_X) > 20) for (const s of [-1, 1]) deckLamp(w, x, A_Y, A_Z + s * (A_W / 2 - 0.3), s);
  for (let z = -480; z <= -20; z += 48) if (Math.abs(z - A_Z) > 20) for (const s of [-1, 1]) deckLamp(w, B_X + s * (B_W / 2 - 0.3), B_Y, z, s, true);
}
function deckLamp(w, x, y, z, s, alongZ = false) {
  const top = y + 9;
  w.pipe(x, y, z, x, top, z, 0.12, 0x2c3138, { col: Math.abs(x) < SOLID && Math.abs(z) < SOLID });
  const [dx, dz] = alongZ ? [-s * 2.2, 0] : [0, -s * 2.2];
  bar(w, x, top, z, x + dx, top + 0.2, z + dz, 0.06, 0x2c3138);
  glow(w, x + dx, top - 0.05, z + dz, alongZ ? 0.4 : 0.7, 0.12, alongZ ? 0.7 : 0.4, 0xffb060);
  w.pool(x + dx * 1.6, y + 0.04, z + dz * 1.6, 7, 0xffb060, 0.3);
}
// 표지 갠트리: 상판 위 기둥 둘 + 가로보 + 표지판(앞면 = 진행 방향 반대쪽을 본다) + 가로보 위 장비함
function gantry(w, K, ax, c, t, y, wd, sign) {
  const top = y + 7.6;
  for (const s of [-1, 1]) {
    const [x, z] = ax === "x" ? [t, c + s * (wd / 2 + 0.6)] : [c + s * (wd / 2 + 0.6), t];
    w.box(x, y - 1.3, z, 0.7, top - y + 1.3 + 1.0, 0.7, 0x8a909c, { mat: "metal" });
  }
  if (ax === "x") { truss(w, t, top + 0.5, c - wd / 2 - 0.6, t, top + 0.5, c + wd / 2 + 0.6, 1.1, 0x8a909c); }
  else { truss(w, c - wd / 2 - 0.6, top + 0.5, t, c + wd / 2 + 0.6, top + 0.5, t, 1.1, 0x8a909c); }
  // 표지판 판(두께 0.3, 양면: 앞은 간판, 뒤는 어두운 판)
  const [px, pz, sx, sz, ry] = ax === "x" ? [t - 0.7, c, 0.3, wd * 0.62, -90] : [c, t + 0.7, wd * 0.62, 0.3, 0];
  w.box(px, top - 4.8, pz, sx, 4.6, sz, 0x12321f, { mat: "paint" });
  K.signs.add(sign, ax === "x" ? px - 0.17 : px, top - 2.5, ax === "x" ? pz : pz + 0.17, wd * 0.6, { ry: ax === "x" ? -90 : 0, height: 4.4 });
  // 장비함(작전 장치가 붙는 자리)
  for (const k of [-1, 1]) {
    const [bx, bz] = ax === "x" ? [t, c + k * wd * 0.22] : [c + k * wd * 0.22, t];
    w.box(bx, top + 1.1, bz, 1.6, 1.2, 1.6, 0x30343c, { mat: "paint" });
    glow(w, bx, top + 2.32, bz, 0.4, 0.3, 0.4, dim(GRN, 0.7));
  }
  void ry;
}

// ── 요금소(B 남쪽, z 182..198): 지붕 아래 10개 섬과 부스, 관제실 ──
export const TOLL = { z: 190, x0: 46, x1: 154, roofY: 7.0 };
export function tollPlaza(w, K) {
  const { z: tz, x0, x1, roofY } = TOLL, cx = (x0 + x1) / 2, wd = x1 - x0;
  P(w, cx, 0.03, 168, wd + 4, 0.08, 126, ASPH, { mat: "std:wetasphalt", tile: 9, ao: false });             // 넓어진 광장(z 105..231)
  // 지붕: 슬래브 + 앞뒤 간판 띠
  w.box(cx, roofY, tz, wd + 4, 1.4, 17, 0xdfe3ea, { mat: "paint" });
  glow(w, cx, roofY - 0.05, tz, wd, 0.06, 15, dim(WHT, 0.18));
  for (const s of [-1, 1]) { w.box(cx, roofY + 1.4, tz + s * 8.3, wd + 4, 1.6, 0.4, 0x14306a, { mat: "paint" }); glow(w, cx, roofY + 0.02, tz + s * 8.55, wd + 4, 0.18, 0.1, CYA); }
  K.signs.add("toll", cx, roofY + 2.25, tz - 8.55, 13, { ry: 180, height: 1.5 });
  K.signs.add("toll", cx, roofY + 2.25, tz + 8.55, 13, { height: 1.5 });
  for (const [x, id] of [[cx - 30, "hipass"], [cx + 30, "hipass"]]) K.signs.add(id, x, roofY + 2.25, tz - 8.55, 4.4, { ry: 180, height: 1.5 });
  // 섬·부스·기둥: x = 50..150 (10 m 간격), 섬 사이 차로 폭 8.4m · 높이 7m (지붕 아래 지름길). 차로 가운데 = 55..145
  for (let i = 0; i <= 10; i++) {
    const x = x0 + 4 + i * 10;
    conc(w, x, 0.02, tz, 1.6, 0.35, 15, 0x9a9da4);
    P(w, x, 0.37, tz - 7.6, 1.6, 0.3, 0.5, 0xdadada, { mat: "std:hazard", tile: 1 });
    w.box(x, 0.37, tz + 1.5, 1.5, 2.6, 2.4, 0xe8ecf2, { mat: "paint" });
    glow(w, x, 1.6, tz + 1.5, 1.52, 0.7, 1.6, dim(WARM, 0.45));
    w.box(x, 0.37, tz - 4.5, 0.5, roofY - 0.37, 0.5, 0x8a909c, { mat: "metal" });
    w.box(x, 0.37, tz + 5.5, 0.5, roofY - 0.37, 0.5, 0x8a909c, { mat: "metal" });
    glow(w, x, roofY - 0.9, tz - 7.9, 0.5, 0.5, 0.08, dim(i % 3 ? GRN : RED, 0.9));             // 차로 신호등(고정)
    if (i < 10) { w.pool(x + 5, 0.12, tz, 6, WHT, 0.18); if (i !== 4 && i !== 5) w.gap("요금소 차로", x + 5, 3.5, tz, 0, 7.5, 6.4, 260); }
  }
  // 차단봉(올라간 채로 고정)
  for (let i = 0; i < 10; i++) { const x = x0 + 4 + i * 10 + 0.8; bar(w, x, 1.2, tz - 6, x + 0.6, 4.4, tz - 6, 0.06, i % 2 ? 0xd94a3a : 0xe8ecf2, "paint", 4); }
  // 관제실(동쪽): 2층 + 옥상 관제 부스와 안테나
  const ox = 186, oz = 206;
  w.box(ox, 0.18, oz, 18, 8.4, 13, 0x66758a, { mat: "lit:facadelit", tile: 12, ao: false });
  P(w, ox, 8.58, oz, 18.6, 0.6, 13.6, 0x343943);
  w.box(ox - 3, 8.58, oz, 7, 3.2, 7, 0x2a3040, { mat: "paint" }); glow(w, ox - 3, 9.6, oz, 7.06, 1.2, 7.06, dim(CYA, 0.55));
  w.pipe(ox + 5, 8.6, oz + 3, ox + 5, 20, oz + 3, 0.14, 0x8a909c); K.beacons.push([ox + 5, 20.4, oz + 3, 0.45]);
  glow(w, ox, 8.3, oz - 6.56, 18, 0.2, 0.1, CYA); w.pool(ox, 0.22, oz - 9, 8, CYA, 0.3);
  // 광장 높은 조명탑 넷
  for (const [x, z] of [[46, 120], [154, 120], [40, 228], [160, 228]]) {
    w.pipe(x, 0, z, x, 22, z, 0.3, 0x8a909c); glow(w, x, 21.6, z, 3.4, 0.5, 1.6, dim(WHT, 0.9)); w.pool(x + (x < 100 ? 10 : -10), 0.14, z, 22, WHT, 0.22);
  }
  // 대기 차량(요금소 남쪽 지붕 밖, 섬 사이)
  const r = w.rand;
  for (let i = 0; i < 10; i++) { if (i === 4 || i === 5 || r() < 0.45) continue; const x = x0 + 9 + i * 10; truck(w, x, tz + 20 + r() * 6, 180, pick(w, BOXC), { len: 10 }); }
}

// ── 화물 인입선(z 110, x -540..20)과 운하 철교, 측선의 화차 ──
export function railway(w, K, keep) {
  const STEEL = 0x8a909c, x0 = -EDGE, x1 = 20;
  const track = (z, a, b) => {
    P(w, (a + b) / 2, 0.02, z, b - a, 0.16, 3.6, 0x4a4540, { mat: "std:dirt", tile: 4 });
    for (const e of [-0.75, 0.75]) P(w, (a + b) / 2, 0.18, z + e, b - a, 0.14, 0.12, STEEL, { mat: "metal" });
  };
  track(RAIL_Z, x0, CX0 - 2); track(RAIL_Z, CX1 + 2, x1);
  track(118, -75, 6);
  // 철교: 낮은 트러스(높이 3.6, 위는 트임) — 아래 물 위로 4m 남짓 지름길
  const bx0 = CX0 - 4, bx1 = CX1 + 4, bl = bx1 - bx0, bc = (bx0 + bx1) / 2;
  conc(w, bc, -1.1, RAIL_Z, bl, 1.1, 6.4, 0x4a4f5a);
  for (const e of [-0.75, 0.75]) P(w, bc, 0, RAIL_Z + e, bl, 0.14, 0.12, STEEL, { mat: "metal" });
  for (const s of [-1, 1]) {
    const z = RAIL_Z + s * 3.2;
    w.box(bc, 0, z, bl, 0.5, 0.4, 0x3d6a8a, { mat: "paint" }); w.box(bc, 3.3, z, bl, 0.4, 0.4, 0x3d6a8a, { mat: "paint" });
    for (let k = 0; k <= 7; k++) { const x = bx0 + (k / 7) * bl; bar(w, x, 0.2, z, x, 3.5, z, 0.14, 0x3d6a8a); if (k < 7) bar(w, x, 0.2, z, x + bl / 7, 3.5, z, 0.1, 0x3d6a8a); }
    glow(w, bc, 3.72, z, bl, 0.08, 0.1, dim(ORG, 0.8));
  }
  w.gap("철교 아래", -120, -2.4, RAIL_Z, 0, 18, 3.4, 520);
  // 탈선한 화차(철교 위, 작전 장치: 화물 운반) — 살짝 비스듬히
  w.box(-121, 0.3, RAIL_Z + 0.4, 13, 3.4, 2.9, 0x6a3a2a, { ry: 4, rz: 3, mat: "std:corrug", tile: 2 });
  P(w, -121, 3.75, RAIL_Z + 0.4, 12.6, 0.12, 2.6, 0x3a2a22, { ry: 4, rz: 3 });
  glow(w, -121, 2.2, RAIL_Z + 1.9, 2, 0.4, 0.06, dim(YEL, 0.7), { ry: 4 });
  // 측선 화차 줄(z 118, x -70..0): 컨테이너 평판차와 유개차
  for (let i = 0; i < 5; i++) {
    const x = -66 + i * 14;
    P(w, x, 0.32, 118, 13, 0.9, 2.7, 0x23262c);
    if (i % 2) w.box(x, 1.22, 118, 12.6, 3.2, 2.8, i === 1 ? 0x6a3a2a : 0x4a5a3a, { mat: "std:corrug", tile: 2 });
    else w.container(x, 1.22, 118, 0, BOXC[(i * 3) % BOXC.length]);
  }
  // 차막이(끝)와 하역 승강장
  for (const [x, z] of [[x1 + 1, RAIL_Z], [9, 118]]) { w.box(x, 0.18, z, 1.2, 1.4, 3, 0xd94a3a, { mat: "paint" }); glow(w, x, 1.6, z, 0.4, 0.4, 0.4, RED); }
  conc(w, -32, 0.18, 126.5, 60, 1.1, 5, 0x6a6f7a);
  P(w, -32, 1.28, 124.2, 60, 0.1, 0.4, 0xdadada, { mat: "std:hazard", tile: 1 });
  for (const x of [-56, -32, -8]) { w.pipe(x, 1.3, 128, x, 6.5, 128, 0.12, 0x8a909c); glow(w, x, 6.4, 127, 0.5, 0.12, 2.2, dim(WARM, 0.9)); w.pool(x, 1.3, 125, 6, WARM, 0.3); }
  // 전차선 기둥(남쪽, 60m 마다) — 비행로·운하는 비운다
  for (let x = -500; x <= 0; x += 60) {
    if (x > CX0 - 8 && x < CX1 + 8 || keep.lane(x, RAIL_Z - 6, 1)) continue;
    w.pipe(x, 0, RAIL_Z - 6, x, 8, RAIL_Z - 6, 0.16, 0x6a7080, { col: Math.abs(x) < SOLID });
    bar(w, x, 7.6, RAIL_Z - 6, x, 7.6, RAIL_Z + 1, 0.07, 0x6a7080);
  }
  P(w, (x0 + x1) / 2, 7.2, RAIL_Z, x1 - x0, 0.04, 0.04, 0x1a1d24);
  // 신호기
  for (const x of [-160, -84]) { w.pipe(x, 0, RAIL_Z + 4, x, 5, RAIL_Z + 4, 0.1, 0x2c3138); glow(w, x, 4.4, RAIL_Z + 4, 0.3, 0.3, 0.3, x < -100 ? GRN : RED); }
}
