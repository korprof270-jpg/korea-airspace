// 지역 맵 city_r3 의 랜드마크(구역마다 하나씩, 멀리서도 알아보게): 정적 구조물. 배치·채움은 city-r3.js
//  터미널 · 야시장 · 경기장(드론 격납고) · 철교와 부교 · 돌다리 · 끊긴 도로교 · 강둑 · 한옥 마을 · 성당 종탑 · 방직 공장 · 옛 성벽과 성문 · 시청 시계탑 · 출발 기지
//  구역 중심 둘레 30m 는 비워 두고(전투 공간) 구조물은 가장자리에. 장치(strikezones.js DEVS) 좌표 둘레 2.2m 는 비운다
import * as THREE from "../../../vendor/three.module.min.js";
import { ring, truss, hip, tree } from "../city-kit.js";
import {
  DEG, MAG, CYA, YEL, GRN, ORG, RED, WARM, NEON, TRS, G, bar, gable, dim, pick, glow, P, loc, span, war, ruin, hanok, stoneWall, streetLamp,
  zr, WATER_Y, BED_Y, RIVER_HALF, GATE, BREACH, SQ2, Z, BLUE, BRICK, SOOT, CHAR, TILE, WOODC, STONE,
} from "./city-r3-kit.js";

const ENEMY = 0xff3a3a, ENEMY_D = 0x9a1c26;
const conc = (w, x, y, z, sx, sy, sz, c = 0x4a4f5a, o) => w.box(x, y, z, sx, sy, sz, c, { mat: "std:concrete", tile: 6, ...o });
const rock = (w, x, y, z, sx, sy, sz, c = STONE, o) => w.box(x, y, z, sx, sy, sz, c, { mat: "std:rock", tile: 4, ...o });
// 불탄 버스(옆으로 쓰러지면 tip)
function bus(w, x, z, ry, tip = false) {
  const y = w.h(x, z);
  if (tip) { w.box(x, y, z, 11, 2.5, 3.0, CHAR, { ry, mat: "metal" }); P(w, x, y + 2.5, z, 10, 0.1, 2.4, 0x111214, { ry }); return; }
  w.box(x, y + 0.4, z, 11, 2.6, 2.5, CHAR, { ry, mat: "metal" });
  for (const s of [-1, 1]) { const [px, pz] = loc(x, z, ry, 0, s * 1.27); P(w, px, y + 1.6, pz, 9.6, 0.9, 0.06, 0x0d0e10, { ry, ao: false }); }
  P(w, x, y, z, 9, 0.5, 2.2, 0x161616, { ry });
}
// 지붕 갈라진 노점(타 버린 뼈대 + 숯이 된 판매대 + 기울어진 양철 지붕)
function stall(w, x, z, ry, burnt = true) {
  const r = w.rand, y = w.h(x, z);
  for (const [a, b] of [[-1.8, -1.3], [1.8, -1.3], [-1.8, 1.3], [1.8, 1.3]]) { const [px, pz] = loc(x, z, ry, a, b); bar(w, px, y, pz, px, y + 2.6, pz, 0.06, 0x2a2624); }
  w.box(x, y, z, 3.6, 1.1, 1.2, burnt ? CHAR : 0x6a4a30, { ry, mat: burnt ? "std" : "std:wood" });
  if (r() < 0.7) P(w, x, y + 2.4, z, 4.2, 0.08, 3.2, burnt ? 0x3a3432 : pick(w, [0xb33a3a, 0xd98a2b, 0x2f8a7a]), { ry, rx: (r() - 0.5) * 30, rz: (r() - 0.5) * 24 });
}

// ── 출발 기지(남서 BLUE): 아군 착륙 패드 + 모래주머니 반원 (북동쪽은 열어 둔다) ──
export function base(w, K) {
  const [x, z] = BLUE, c = 0x2f8cff;
  ring(w, x, 0.24, z, 13, 0.2, c, { col: false, seg: 48, sides: 4 }); ring(w, x, 0.24, z, 20.5, 0.12, c, { col: false, seg: 56, sides: 4 });
  w.pool(x, 0.2, z, 22, c, 0.3);
  for (let i = 0; i < 14; i++) { const a = (70 + i * 13) * DEG; war(w, "barricade", x + Math.cos(a) * 36, z + Math.sin(a) * 36, { len: 6, ang: 90 - a / DEG }, K); }
  w.box(x - 26, 0, z + 20, 0.3, 12, 0.3, 0x3a3f48, { mat: "paint" }); glow(w, x - 24.4, 8, z + 20, 3, 3.6, 0.1, dim(c, 0.8));
  for (const [dx, dz] of [[-18, 8], [8, 22], [-30, -6]]) war(w, "depot", x + dx, z + dz, { n: 4, ang: 20 }, K);
}

// ── 폐차 버스 터미널 (-205,195): 무너진 대합실 · 승강장 지붕 · 정비고 · 불탄 버스 ──
export function terminal(w, K, cx) {
  ruin(w, -243, 139, 50, 13, 9, 0, { brick: false, K, rubble: 1 });
  K.signs.add("term", -243, 7.2, 145.9, 10, {});
  // 승강장 지붕: 동쪽 1/3 은 내려앉음
  for (let x = -266; x <= -220; x += 8) { w.box(x, 0, 158.5, 0.4, 5.4, 0.4, 0x3a3f48, { mat: "paint" }); if (x < -236) w.box(x, 0, 150, 0.4, 5.4, 0.4, 0x3a3f48, { mat: "paint" }); }
  P(w, -251, 5.4, 154, 32, 0.35, 11, 0x4a4e58, { mat: "std:panel", tile: 3 });
  w.box(-227, 1.6, 154.5, 17, 0.35, 11, 0x4a4e58, { mat: "std:panel", tile: 3, rz: -16 });
  for (let x = -264; x < -236; x += 6) glow(w, x, 5.2, 158.5, 2.2, 0.12, 0.4, dim(WARM, x % 12 ? 0.25 : 0.7));
  // 정비고(북쪽이 열린 골함석 창고, 지붕 반쪽만 남음)
  const gx = -167.5, gz = 242;
  w.box(gx, 0, gz + 10, 55, 8, 0.6, 0x5a5e66, { mat: "std:corrug", tile: 2 });
  for (const s of [-1, 1]) w.box(gx + s * 27.5, 0, gz, 0.6, 8, 20, 0x5a5e66, { mat: "std:corrug", tile: 2 });
  w.box(gx - 13, 8, gz, 29, 0.4, 20.6, 0x4a4e56, { mat: "std:corrug", tile: 2 });
  w.box(gx + 14, 3.4, gz + 1, 26, 0.4, 20, 0x4a4e56, { mat: "std:corrug", tile: 2, rx: 12, rz: 10 });
  bus(w, -182, 244, 5); bus(w, -158, 239, -8);
  // 마당 가장자리의 불탄 버스와 불
  bus(w, -241, 180, 80); bus(w, -170, 222, 15); bus(w, -236, 224, -30, true);
  war(w, "fire", -232, 228, { s: 1.1, h: 60 }, K, cx);
  war(w, "wreck", -176, 160, { ang: 30, fire: false }, K, cx);
  for (const [x, z] of [[-222, 170], [-188, 172], [-232, 205]]) streetLamp(w, x, z, 0, w.rand() < 0.6);
  w.gap("정비고 관통", gx, 4, gz, 90, 18, 7, 350);
}

// ── 불탄 야시장 (-55,180): 북쪽 노점 줄 · 남쪽 지붕 뼈대만 남은 아케이드 골목 · 가스통 더미(장치) ──
export function market(w, K, cx) {
  const r = w.rand;
  // 북쪽 노점 줄(가운데 비행로 자리는 비움)과 뒤편 상가
  for (const [x0, x1] of [[-104, -72], [-40, -8]]) {
    for (let x = x0 + 2; x < x1; x += 4.4) stall(w, x, 145, 0, r() < 0.8);
    ruin(w, (x0 + x1) / 2, 132, x1 - x0, 10, 7 + r() * 4, 0, { brick: true, K, sign: pick(w, ["noodle", "pharm", "tea", "pawn"]), lit: 0.25 });
  }
  // 남쪽 아케이드 골목(z 220..232): 양쪽 노점 줄 + 반원 지붕 뼈대(군데군데 무너짐)
  for (const zz of [216.5, 235.5]) for (let x = -98; x < -12; x += 4.4) stall(w, x, zz, zz < 226 ? 180 : 0, r() < 0.85);
  for (const zz of [210.5, 241.5]) w.box(-55, 0, zz, 90, 6.5, 6, pick(w, BRICK), { mat: "std:brick", tile: 4 });
  for (let x = -96, i = 0; x <= -14; x += 5.5, i++) {
    if (i % 4 === 2) { bar(w, x, 0.3, 221, x + 1.5, 4.5, 231, 0.12, 0x3a3434); continue; }   // 떨어진 갈비대
    ring(w, x, 6.5, 226, 6.3, 0.16, i % 2 ? 0x4a4040 : 0x5a4a44, { axis: "x", arc: Math.PI, seg: 14, sides: 4, cseg: 5, mat: "metal" });
  }
  for (let x = -94; x < -16; x += 9) if (r() < 0.6) for (let k = 0; k < 4; k++) glow(w, x + k * 1.6, 9.4 - Math.sin(((k + 0.5) / 4) * Math.PI) * 0.6, 226, 0.36, 0.42, 0.36, [RED, YEL, ORG][k % 3]);   // 남은 등불(고정)
  // 골목 입구 문: 꺼지지 않은 야시장 간판
  for (const s of [-1, 1]) w.box(-102, 0, 226 + s * 6.4, 0.6, 9, 0.6, 0x5a2420, { mat: "paint" });
  w.box(-102, 7, 226, 0.7, 2.6, 13.4, 0x1a1418);
  K.signs.add("market", -102.42, 8.3, 226, 7.4, { ry: -90 });
  w.pool(-104, 0.2, 226, 8, RED, 0.3);
  w.gap("야시장 골목", -55, 3.4, 226, 90, 8, 5.4, 500);
  // 가스통 더미(장치 점 아래). 점은 (x, 지상 5, z)
  for (const [x, z] of [[-90, 160], [-20, 160], [-20, 200], [-90, 200]]) {
    for (let k = 0; k < 5; k++) w.cyl(x + (k % 3) * 1.1 - 1.1, 0, z + ((k / 3) | 0) * 1.1 - 0.5, 0.48, 1.05, k % 2 ? 0x8a2a24 : 0x3a5a6a, { mat: "paint" });
    w.cyl(x, 1.05, z - 0.2, 0.48, 1.0, 0x8a2a24, { mat: "paint" });
    glow(w, x, 2.15, z - 0.2, 0.25, 0.25, 0.25, ENEMY);
  }
  war(w, "fire", -84, 146, { s: 1.2, h: 70 }, K, cx); war(w, "fire", -30, 234, { s: 0.9, smoke: false }, K, cx);
  for (const [x, z] of [[-110, 168], [-4, 168], [-8, 196], [-104, 196]]) streetLamp(w, x, z, 90, r() < 0.5);
}

// ── 드론 격납 경기장 (180,175): 관중석 고리(서쪽·북서쪽은 폭격에 뚫림) · 경기장 안 드론 선반과 발진 레일(장치) ──
export const STAD = { x: 180, z: 175, R0: 40, R1: 58 };
const BREACHES = [[180, 19], [-124, 18]];
const inBreach = (a) => BREACHES.some(([c, h]) => Math.abs(((a - c + 540) % 360) - 180) < h);
export const RAILS = [10, 60, -40];   // 발진 레일 방향(도)
export function stadium(w, K, cx) {
  const { x: X, z: Zc, R0, R1 } = STAD, step = 8, r = w.rand;
  w.cyl(X, 0.02, Zc, R0, 0.08, 0x23302a, { col: false, ao: false });
  ring(w, X, 0.14, Zc, R0 - 3, 0.12, 0x6a2a24, { col: false, seg: 64, sides: 4, mat: "paint" });
  for (let a = -180; a < 180; a += step) {
    const am = a + step / 2;
    if (inBreach(am)) continue;
    const c = Math.cos(am * DEG), s = Math.sin(am * DEG), ry = 90 - am, tunnel = Math.abs(am - 92) < 5;
    const tiers = [[R0, R0 + 6, 5], [R0 + 6, R0 + 12, 10], [R0 + 12, R1, 16]];
    tiers.forEach(([ra, rb, h], i) => {
      if (tunnel && i === 0) return;
      const rm = (ra + rb) / 2, tw = rm * step * DEG + 0.3, y0 = tunnel ? 6 : 0;
      conc(w, X + c * rm, y0, Zc + s * rm, tw, h - y0, rb - ra, i % 2 ? 0x5a5e66 : 0x4c5058, { ry });
      glow(w, X + c * (ra + 0.1), h - 0.4, Zc + s * (ra + 0.1), tw * 0.9, 0.12, 0.2, dim(i === 1 ? CYA : MAG, 0.35), { ry });   // 좌석 줄 네온(고정)
    });
    const rw = R1 + 0.8, tw = rw * step * DEG + 0.3;
    conc(w, X + c * rw, tunnel ? 6 : 0, Zc + s * rw, tw, tunnel ? 14 : 20, 1.6, 0x3a3e46, { ry });
    // 동쪽 지붕(군데군데 뚫림)
    if (am > -52 && am < 72 && r() < 0.72) {
      const rr = (R0 + 4 + R1) / 2;
      P(w, X + c * rr, 21.5 + (r() < 0.2 ? -2 : 0), Zc + s * rr, (rr * step * DEG) * 1.02, 0.4, R1 - R0 - 2, 0x3a3e46, { ry, mat: "std:panel", tile: 4, rx: r() < 0.2 ? 8 : 0 });
      bar(w, X + c * (R1 + 0.5), 20, Zc + s * (R1 + 0.5), X + c * (R0 + 4), 22, Zc + s * (R0 + 4), 0.18, 0x55595e, "metal");
    }
  }
  w.col.addBox(new THREE.Vector3(X, 21.7, Zc), new THREE.Vector3(0.1, 0.1, 0.1), null);   // (자리 표시용 아주 작은 충돌체 — 지붕 판은 충돌 없음)
  // 뚫린 틈 가장자리 잔해(틈 안쪽으로는 낮게)
  for (const [c0, h] of BREACHES) for (const sgn of [-1, 1]) {
    const a = (c0 + sgn * (h + 3)) * DEG;
    war(w, "rubble", X + Math.cos(a) * (R0 + 9), Zc + Math.sin(a) * (R0 + 9), { r: 6, n: 9, big: 2.8 }, K);
  }
  // 조명탑(하나는 쓰러짐)
  for (const a of [40, 130, -55]) {
    const px = X + Math.cos(a * DEG) * 64, pz = Zc + Math.sin(a * DEG) * 64;
    truss(w, px, 0, pz, px, 44, pz, 1.4, 0x6a6e76, { mat: "metal" });
    w.box(px, 44, pz, 7, 4, 1.2, 0x2a2e36, { ry: 90 - a });
    for (let k = 0; k < 4; k++) glow(w, px + Math.cos(a * DEG) * -0.7 + Math.sin(a * DEG) * (k - 1.5) * 1.5, 45.2, pz + Math.sin(a * DEG) * -0.7 - Math.cos(a * DEG) * (k - 1.5) * 1.5, 1.2, 1.2, 0.1, k === 1 ? dim(WARM, 0.9) : 0x1a1c20, { ry: 90 - a });
    glow(w, px, 48.4, pz, 0.6, 0.6, 0.6, ENEMY);
  }
  { const a = -150 * DEG, px = X + Math.cos(a) * 66, pz = Zc + Math.sin(a) * 66; truss(w, px, 0.8, pz, px + Math.cos(a) * 40, 2.4, pz + Math.sin(a) * 40, 1.4, 0x5a5e66, { mat: "metal" }); }
  // 바깥벽 간판(남은 네온)
  { const a = 150; K.signs.add("stad", X + Math.cos(a * DEG) * (R1 + 1.7), 13, Zc + Math.sin(a * DEG) * (R1 + 1.7), 12, { ry: 90 - a }); }
  // 격납고: 안쪽 가장자리 드론 선반(레일 자리는 비움)
  for (let a = -64; a <= 104; a += 12) {
    if (RAILS.some((q) => Math.abs(q - a) < 9)) continue;
    const c = Math.cos(a * DEG), s = Math.sin(a * DEG), px = X + c * 35.5, pz = Zc + s * 35.5, ry = 90 - a;
    w.box(px, 0, pz, 7, 4.2, 2.2, 0x2e323c, { ry, mat: "metal" });
    for (const hy of [1.4, 2.8]) for (const k of [-2.2, 0, 2.2]) { const [qx, qz] = loc(px, pz, ry, k, -0.9); P(w, qx, hy, qz, 1.3, 0.3, 1.3, 0x1c1e24, { ry }); glow(w, qx, hy + 0.32, qz, 0.18, 0.08, 0.18, ENEMY); }
  }
  // 발진 레일 3기: 경기장 안(r 26)에서 바깥 위(r 37, 높이 9)로 기운 트러스
  for (const a of RAILS) {
    const c = Math.cos(a * DEG), s = Math.sin(a * DEG);
    truss(w, X + c * 26, 0.8, Zc + s * 26, X + c * 37, 9, Zc + s * 37, 1.0, 0x8a2a2a, { mat: "metal" });
    w.box(X + c * 37, 0, Zc + s * 37, 1.6, 8.4, 1.6, 0x2a2e36, { mat: "metal" });
    glow(w, X + c * 37.3, 9.4, Zc + s * 37.3, 0.5, 0.5, 0.5, ENEMY);
    P(w, X + c * 28, 1.6, Zc + s * 28, 1.2, 0.5, 1.6, 0x1c1e24, { ry: 90 - a });
  }
  war(w, "emblem", X, Zc, { s: 16, y: 0.16 }, K);
  cx.smoke.push({ x: X + 30, y: 22, z: Zc + 20, h: 60, r: 7, dark: 1 });
  w.gap("경기장 남쪽 통로", X + Math.cos(92 * DEG) * 49, 3, Zc + Math.sin(92 * DEG) * 49, 90, 6, 5.6, 600);
}

// ── 강둑: 굽은 물길 양쪽 옹벽 + 난간(맵 밖까지, 돌파 작전 반경 안은 충돌) · 버려진 배 ──
export function riverbanks(w, K) {
  for (let x = -560; x < 560; x += 12) {
    for (const s of [-1, 1]) {
      const a = [x, zr(x) + s * RIVER_HALF], b = [x + 12, zr(x + 12) + s * RIVER_HALF];
      span(w, a[0], a[1], b[0], b[1], BED_Y - 0.5, -BED_Y + 1.4, 1.2, 0x4a4f5a, { mat: "std:concrete", tile: 6, ext: 0.3, col: Math.abs(x) < 545 });
      span(w, a[0], a[1], b[0], b[1], 0.9, 0.12, 0.2, x % 24 ? dim(CYA, 0.3) : dim(MAG, 0.3), { mat: "glow", col: false });
    }
  }
  for (const [x, s, ry] of [[-250, 1, 4], [150, -1, -3], [235, 1, 8], [-20, -1, 0]]) {
    const z = zr(x) + s * 13.5;
    w.box(x, WATER_Y - 0.6, z, 12, 1.6, 4, CHAR, { ry, rz: 4 });
    P(w, x - 2, WATER_Y + 1, z, 4, 1.6, 3, 0x2a2a2c, { ry });
  }
}

// ── 끊어진 철교 (x -195): 강 가운데 경간만 남은 철 트러스 다리, 남쪽 경간은 강으로 떨어짐 + 적 부교(x -128, 장치) ──
export function railBridge(w, K, cx) {
  const X = -195, DY = 10, piers = [14, 28, 48, 62, -2, -18, 74, 86, 98];
  for (const pz of piers) rock(w, X, Math.min(w.h(X, pz), BED_Y + 0.5) - 0.5, pz, 7, DY + 0.5 - Math.min(w.h(X, pz), BED_Y + 0.5) + 0.5, 3.4, 0x6a655e);
  const deck = (z0, z1, truss2 = true) => {
    conc(w, X, DY, (z0 + z1) / 2, 7.4, 1.0, z1 - z0, 0x4a4e56);
    for (const s of [-0.8, 0.8]) P(w, X + s, DY + 1, (z0 + z1) / 2, 0.16, 0.18, z1 - z0, 0x6a6a6e, { mat: "metal" });
    if (!truss2) return;
    for (const s of [-1, 1]) {
      const sx = X + s * 3.5;
      w.box(sx, DY + 1, (z0 + z1) / 2, 0.4, 0.5, z1 - z0, 0x5a3a30, { mat: "metal" });
      w.box(sx, DY + 7.6, (z0 + z1) / 2, 0.45, 0.5, z1 - z0, 0x5a3a30, { mat: "metal" });
      const n = Math.round((z1 - z0) / 4);
      for (let k = 0; k < n; k++) { const za = z0 + (k * (z1 - z0)) / n, zb = z0 + ((k + 1) * (z1 - z0)) / n; bar(w, sx, DY + 1.3, k % 2 ? za : zb, sx, DY + 7.6, k % 2 ? zb : za, 0.14, 0x6a4236, "metal"); bar(w, sx, DY + 1.3, za, sx, DY + 7.6, za, 0.1, 0x6a4236, "metal"); }
    }
    for (let z = z0; z <= z1; z += 4) bar(w, X - 3.5, DY + 7.8, z, X + 3.5, DY + 7.8, z, 0.08, 0x6a4236, "metal");
  };
  deck(-18, 14, false); deck(14, 28); deck(28, 48);
  deck(86, 98, false);
  // 떨어진 남쪽 경간: 교각 위(48)에서 남쪽 둑으로 기울어 처박힘
  w.box(X, 3.2, 55, 7.4, 1.0, 15, 0x4a4e56, { rx: 50, mat: "std:concrete", tile: 6 });
  for (const s of [-1, 1]) bar(w, X + s * 3.5, DY, 48, X + s * 3.5, -2, 61, 0.22, 0x5a3a30, "metal");
  // 매달린 화차
  w.box(X, DY + 0.8, 44, 3.2, 3.2, 9, 0x6a3a2a, { rx: -18, mat: "std:corrug", tile: 2 });
  war(w, "rubble", X + 1, -24, { r: 5, n: 8, big: 2.4 }, K);
  w.gap("철교 밑", X, 2.2, 38, 90, 18, 12, 450);
  // 적 부교: 강을 가로지르는 부주 줄 + 계류 부표(장치 점은 (−128, 0, z) 위)
  for (let z = 22; z <= 62; z += 5) {
    w.box(-128, WATER_Y - 0.6, z, 3.4, 1.5, 4.4, 0x3a3f36, { mat: "metal" });
    P(w, -128, WATER_Y + 0.9, z, 2.6, 0.18, 5.0, 0x5a4a3a, { mat: "std:wood", tile: 2 });
  }
  for (const z of [28, 42, 56]) { w.sph(-128, WATER_Y + 1.6, z + 2.5, 0.7, 0x8a2020, { mat: "paint", col: false }); glow(w, -128, WATER_Y + 2.3, z + 2.5, 0.22, 0.4, 0.22, ENEMY); }
  for (const s of [-1, 1]) { const z = zr(-128) + s * 24; war(w, "barricade", -128, z, { len: 8, ang: 0 }, K); }
}

// ── 무너진 돌다리 (x 40): 가운데 큰 홍예가 무너진 옛 돌다리, 북쪽 끝 불탄 정자 ──
export function stoneBridge(w, K) {
  const X = 40, zc = zr(X), zA = zc - RIVER_HALF, zB = zc + RIVER_HALF, p1 = 56, p2 = 82.5, DY = 3;
  for (const pz of [p1, p2]) { rock(w, X, BED_Y, pz, 9.4, DY - BED_Y, 3, 0x7a746a); rock(w, X, DY - 0.4, pz, 10, 0.9, 3.8, 0x6a645c); }
  const slab = (z0, z1) => rock(w, X, DY - 1, (z0 + z1) / 2, 9, 1.4, z1 - z0, 0x7f786c);
  slab(zA - 1, p1 + 1.5); slab(p2 - 1.5, zB + 1);
  for (const s of [-1, 1]) {   // 낮은 돌난간
    for (const [z0, z1] of [[zA - 9, p1 + 1.5], [p2 - 1.5, zB + 9]]) P(w, X + s * 4.3, DY + 0.4, (z0 + z1) / 2, 0.5, 0.9, z1 - z0, 0x8a8478, { mat: "std:rock", tile: 2 });
  }
  // 작은 홍예(아래쪽 고리)
  for (const [z0, z1] of [[zA, p1 - 1.5], [p2 + 1.5, zB]]) for (const s of [-1, 1]) ring(w, X + s * 4.6, WATER_Y + 0.2, (z0 + z1) / 2, (z1 - z0) / 2, 0.5, 0x6a645c, { axis: "x", arc: Math.PI, seg: 10, sides: 4, col: false, mat: "std" });
  // 무너진 큰 홍예: 교각에서 튀어나온 그루터기 + 물속 돌덩이(물 위로 안 나오게)
  for (const [pz, d] of [[p1, 1], [p2, -1]]) { rock(w, X, DY - 1.6, pz + d * 2.6, 8, 1.8, 2.2, 0x7f786c, { rx: d * 12 }); for (let k = 0; k < 4; k++) rock(w, X + (w.rand() - 0.5) * 7, BED_Y, pz + d * (3 + w.rand() * 2), 2.4, 1.6, 2, 0x6a645c, { ry: w.rand() * 90, col: false }); }
  // 둑 위 진입로(완만한 경사)
  for (const [z0, z1] of [[zA - 10, zA - 1], [zB + 1, zB + 10]]) rock(w, X, -0.6, (z0 + z1) / 2, 9, DY - 0.3, z1 - z0, 0x7f786c, { rx: (z0 < zA ? -1 : 1) * 6 });
  // 북쪽 끝(남쪽 기슭) 불탄 정자
  const px = X, pz = zB + 16;
  w.box(px, 0, pz, 8.4, 0.6, 8.4, STONE, { mat: "std:rock", tile: 3 });
  for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + (i * Math.PI) / 2; w.pipe(px + Math.cos(a) * 3.4, 0.6, pz + Math.sin(a) * 3.4, px + Math.cos(a) * 3.4, 3.8, pz + Math.sin(a) * 3.4, 0.2, i === 2 ? CHAR : 0x6a2a24); }
  w.mesh(G.pyr(0.3), TRS(px, 5.1, pz, 0, 9, 2.6, 9, 0, 9), TILE, "paint");
  w.col.addBox(new THREE.Vector3(px, 4.6, pz), new THREE.Vector3(4.2, 0.9, 4.2), null);
  w.box(X - 1, DY - 0.3, zB - 5, 4.2, 1.4, 1.9, CHAR, { ry: 70, mat: "metal" });
  w.gap("돌다리 무너진 틈", X, -0.5, zc, 90, 22, 8, 400);
}

// ── 끊긴 도로교 (x -60, 중앙 대로): 양쪽 둑에서 튀어나온 그루터기와 강으로 처진 상판 ──
export function roadStubs(w, K) {
  const X = -60, zc = zr(X);
  for (const s of [-1, 1]) {
    const zb = zc + s * RIVER_HALF, ze = zc + s * 15.5;
    conc(w, X, -1.0, (zb + ze) / 2 + s * 1.5, 16, 1.3, Math.abs(zb - ze) + 3, 0x50545c);
    for (const e of [-1, 1]) P(w, X + e * 7.6, 0.3, (zb + ze) / 2 + s * 1.5, 0.3, 1.0, Math.abs(zb - ze) + 3, 0x6a6e76, { mat: "metal" });
    w.box(X + s * 2, -3.6, ze - s * 1.4, 14, 1.1, 5, 0x4a4e56, { rx: s * 34, mat: "std:concrete", tile: 6 });
    for (let k = 0; k < 5; k++) bar(w, X - 6 + k * 3, -0.6, ze, X - 6 + k * 3 + (w.rand() - 0.5) * 2, -2.6, ze - s * 2.5, 0.06, 0x55504a);
  }
  w.box(X + 5, 0.3, zc - RIVER_HALF + 4, 4.2, 1.4, 1.9, CHAR, { ry: 12, rz: 12, mat: "metal" });
}

// ── 한옥 폐허 마을 (-210,-110): 반쯤 무너진 기와집들 · 돌담 · 오층 석탑 · 누각 · 처마 밑 전파 교란기(장치) ──
const HOUSES = [
  [-205, -160, 0, 13, 7, 0], [-250, -158, 0, 12, 7, 0], [-228, -163, 0, 11, 7, 1], [-180, -166, 12, 12, 7, 1], [-262, -182, 0, 10, 6, 0], [-236, -189, 0, 12, 7, 0], [-205, -190, 0, 11, 7, 1],
  [-258, -95, 90, 11, 7, 0], [-256, -122, 90, 12, 7, 1], [-281, -136, 90, 12, 7, 0], [-283, -108, 90, 11, 7, 0], [-277, -78, 90, 10, 6, 1],
  [-235, -65, 0, 12, 7, 0], [-262, -50, 8, 11, 7, 1], [-210, -48, -6, 11, 6, 0],
  [-160, -142, 0, 12, 7, 0], [-138, -162, 0, 11, 7, 1], [-162, -186, 4, 12, 7, 0],
];
export function hanokVillage(w, K, cx, space) {
  for (const [x, z, ry, L, D, br] of HOUSES) { hanok(w, x, z, ry, { len: L, dep: D, broken: !!br }); space.take(x, z, Math.hypot(L, D) / 2 + 2); }
  // 돌담(마당 둘레)
  for (const [ax, az, bx, bz] of [[-270, -146, -242, -146], [-218, -146, -192, -146], [-270, -146, -270, -170], [-246, -78, -222, -78], [-268, -40, -248, -40], [-150, -128, -126, -128], [-150, -128, -150, -150]]) stoneWall(w, ax, az, bx, bz);
  // 오층 석탑
  { const x = -238, z = -140; let s = 4.2, y = 0; rock(w, x, 0, z, 5.4, 1.2, 5.4, 0x8a8478); y = 1.2; for (let i = 0; i < 5; i++) { rock(w, x, y, z, s * 0.62, 1.1, s * 0.62, 0x8a8478, { col: i === 0 }); rock(w, x, y + 1.1, z, s, 0.35, s, 0x7a746a, { col: false }); y += 1.45; s *= 0.86; } w.cyl(x, y, z, 0.25, 1.6, 0x6a645c, { col: false }); w.col.addBox(new THREE.Vector3(x, y / 2, z), new THREE.Vector3(1.6, y / 2, 1.6), null); space.take(x, z, 4); }
  // 늙은 소나무
  for (const [x, z, s] of [[-230, -132, 1.1], [-192, -140, 1.0], [-266, -160, 1.2], [-244, -84, 0.9], [-190, -72, 1.0], [-286, -60, 1.1]]) { w.tree(x, z, s, "pine"); space.take(x, z, 4); }
  // 북쪽 누각(2층 문루)
  { const x = -230, z = -215, ST = { mat: "std:rock", tile: 6 };
    for (const s of [-1, 1]) w.box(x + s * 8.5, 0, z, 9, 7, 8, STONE, ST);
    w.box(x, 5, z, 8, 2, 8, STONE, ST);
    for (const s of [-1, 1]) for (let k = -3; k <= 3; k++) P(w, x + k * 3.4, 7, z + s * 3, 0.45, 3.6, 0.45, s > 0 ? 0x6a2a24 : CHAR, { mat: "paint" });
    w.box(x, 7, z, 18, 3.4, 4.4, 0x4a2420, { mat: "paint" });
    hip(w, x, 10.4, z, 27, 2.8, 11, TILE, { top: 0.45, mat: "paint" });
    w.box(x, 13.2, z, 12, 2.6, 3.6, 0x5a2a24, { mat: "paint" });
    hip(w, x, 15.8, z, 18, 3.2, 8, TILE, { top: 0.3, mat: "paint" });
    for (const s of [-1, 1]) glow(w, x + s * 5.4, 4.4, z + 4.1, 0.5, 0.7, 0.5, dim(ORG, 0.8));
    w.gap("누각 문 통과", x, 2.4, z, 0, 7, 4.6, 450); space.take(x, z, 15); }
  // 처마 밑 전파 교란기 3대 (장치 점: 처마 끝에서 바깥으로 3m)
  for (const [x, z, ry] of [[-205, -154.4, 0], [-252.6, -95, 90], [-235, -70.6, 180]]) {
    const y = w.h(x, z) + 3.6;
    w.box(x, y, z, 2.2, 1.0, 0.7, 0x2a2e36, { ry, col: false, mat: "metal" });
    glow(w, x, y + 1.0, z, 0.3, 0.3, 0.3, ENEMY);
    const [ax, az] = loc(x, z, ry, 0.8, 0); bar(w, ax, y + 1, az, ax, y + 4.2, az, 0.04, 0x8a8a8a);
  }
  for (const [x, z] of [[-178, -112], [-230, -100], [-205, -138]]) streetLamp(w, x, z, 0, true);
  war(w, "fire", -180, -168, { s: 0.8, h: 40 }, K, cx);
}

// ── 성당 감시탑: 종탑(~100m 첨탑) 은 (-110,-128), 신랑은 북쪽으로. 지붕 북쪽 절반은 무너져 갈비대만 ──
export function cathedral(w, K, cx) {
  const TX = -110, TZ = -128, SC = 0x7a746c, ST = { mat: "std:rock", tile: 4 };
  // 종탑 몸통 + 모서리 부벽
  w.box(TX, 0, TZ, 16, 56, 16, SC, ST);
  for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) w.box(TX + a * 7.6, 0, TZ + b * 7.6, 2.8, 58, 2.8, 0x6a645c, ST);
  for (let y = 12; y < 56; y += 11) P(w, TX, y, TZ, 16.6, 0.6, 16.6, 0x5a554e, ST);
  glow(w, TX, 20, TZ + 8.08, 1.6, 9, 0.1, dim(WARM, 0.35)); glow(w, TX, 40, TZ + 8.08, 1.4, 6, 0.1, dim(ENEMY, 0.55));
  // 종루: 네 모서리 기둥 + 위 들보, 가운데 큰 종
  w.box(TX, 56, TZ, 16.4, 1.0, 16.4, 0x5a554e, ST);
  for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) w.box(TX + a * 6.5, 57, TZ + b * 6.5, 3, 11, 3, SC, ST);
  w.box(TX, 68, TZ, 16, 2.4, 16, 0x6a645c, ST);
  w.cone(TX, 60.5, TZ, 2.6, 4.4, 0x3a3020, { mat: "metal", col: false }); w.col.addSphere(new THREE.Vector3(TX, 62, TZ), 2.2);
  // 첨탑 + 모서리 작은 탑
  w.mesh(G.cone(8), TRS(TX, 85.2, TZ, 22.5, 6.5, 30.4, 6.5), 0x3a3e44, "paint");
  w.col.addSphere(new THREE.Vector3(TX, 77.5, TZ), 4.55); w.col.addSphere(new THREE.Vector3(TX, 88, TZ), 2.6); w.col.addCapsule(new THREE.Vector3(TX, 90, TZ), new THREE.Vector3(TX, 98, TZ), 1.0);
  for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) w.cone(TX + a * 6.5, 70.4, TZ + b * 6.5, 1.1, 6, 0x3a3e44, { mat: "paint" });
  // 적 감시 장비(장치): 탑 남면 레이더 상자 · 종루 앞 관측기 · 첨탑 안테나 + 꼭대기 붉은 등
  w.box(TX, 33, TZ + 8.6, 4, 2.4, 1.2, 0x2a2e36, { mat: "metal", col: false }); glow(w, TX, 35.5, TZ + 8.6, 0.4, 0.4, 0.4, ENEMY);
  w.box(TX, 57, TZ + 6.6, 3, 1.6, 1.6, 0x2a2e36, { mat: "metal", col: false }); glow(w, TX + 1.2, 58.8, TZ + 6.6, 0.4, 0.4, 0.4, ENEMY);
  w.box(TX, 83, TZ + 3.4, 1.4, 2.4, 0.5, 0x2a2e36, { mat: "metal", col: false });
  bar(w, TX, 99, TZ, TX, 108, TZ, 0.08, 0x8a8a8a); glow(w, TX, 108, TZ, 0.5, 0.5, 0.5, ENEMY);
  for (const [a, b] of [[0, 1], [1, 0], [-1, 0], [0, -1]]) { w.box(TX + a * 9.4, 55.6, TZ + b * 9.4, a ? 2.4 : 6, 0.4, b ? 2.4 : 6, 0x3a3e46, { col: false }); glow(w, TX + a * 10.4, 56.2, TZ + b * 10.4, 0.3, 0.3, 0.3, ENEMY); }
  cx.beams.push({ x: TX, y: 63, z: TZ, color: 0xffe8d0, yaw: 200, len: 140 });
  // 신랑(북쪽으로 z -136..-196) + 부벽 + 높은 창
  const NX = TX, N0 = -136, N1 = -196, NH = 20;
  for (const s of [-1, 1]) {
    w.box(NX + s * 10.6, 0, (N0 + N1) / 2, 1.2, NH, N0 - N1, SC, ST);
    for (let z = N0 - 4; z > N1; z -= 8) { w.box(NX + s * 12.4, 0, z, 2.4, 14, 2.4, 0x6a645c, ST); glow(w, NX + s * 11.25, 6, z - 4, 0.1, 8, 1.3, dim(z < -160 ? ENEMY : WARM, 0.35)); }
  }
  w.box(NX, 0, N1, 22.4, NH, 1.2, SC, ST);
  gable(w, NX, NH, (N0 - 160) / 2 + 0, 23.5, 9, 160 + N0 > 0 ? 24 : -160 - N0 + 0, 0x3a3e44, { mat: "paint" });
  for (let z = -162, i = 0; z > N1 + 2; z -= 5, i++) if (i % 3 !== 1) ring(w, NX, NH - 0.2, z, 10.6, 0.35, 0x5a554e, { axis: "z", arc: Math.PI, seg: 12, sides: 4, cseg: 6, mat: "std" });
  war(w, "rubble", NX, -178, { r: 8, n: 12, big: 3.4 }, K);
  // 수랑(동서) + 장미창
  for (const s of [-1, 1]) {
    w.box(NX + s * 20, 0, -174, 18, NH - 2, 12, SC, ST);
    gable(w, NX + s * 20, NH - 2, -174, 12.6, 6, 18, 0x3a3e44, { mat: "paint", ry: 90 });
    ring(w, NX + s * 29.1, 10, -174, 3.4, 0.3, 0x5a554e, { axis: "x", seg: 24, sides: 4, col: false, mat: "std" });
    glow(w, NX + s * 29.05, 6.6, -174, 0.1, 6.8, 6.8, dim(ENEMY, 0.45));
  }
  w.cyl(NX, 0, N1 - 1, 9.5, 15, SC, ST);
  w.mesh(G.cone(10), TRS(NX, 18.5, N1 - 1, 0, 10.2, 7, 10.2), 0x3a3e44, "paint");
  cx.smoke.push({ x: NX + 2, y: 14, z: -182, h: 55, r: 6, dark: 1 });
  // 성당 앞 광장: 가로등
  for (const [x, z] of [[-86, -112], [-24, -116], [-20, -72], [-88, -70]]) streetLamp(w, x, z, 0, true);
  w.gap("종루 관통", TX, 62.5, TZ, 0, 9.6, 9, 900);
}

// ── 방직 공장 (95,-35) 동쪽: 붉은 벽돌 톱니지붕 공장 · 보일러실과 굴뚝 셋(느린 연기) · 급수탑 ──
export function mill(w, K, cx) {
  const r = w.rand, BR = 0x7a4232;
  const X0 = 128, X1 = 188, Z0 = -64, Z1 = -8, HH = 9;
  w.box((X0 + X1) / 2, 0, (Z0 + Z1) / 2, X1 - X0, HH, Z1 - Z0, BR, { mat: "std:brick", tile: 4 });
  for (let fy = 3; fy < HH - 1; fy += 4) P(w, X0 - 0.06, fy, (Z0 + Z1) / 2, 0.14, 1.6, Z1 - Z0 - 4, 0x15161a, { ao: false });
  for (let i = 0; i < 6; i++) {
    const x = X0 + 5 + i * 10;
    if (i < 2) { for (let z = Z0 + 4; z < Z1; z += 8) bar(w, x - 5, HH, z, x + 3, HH + 4, z, 0.14, 0x4a4040, "metal"); continue; }   // 서쪽 두 칸은 지붕이 날아가 철골만
    P(w, x - 1, HH, (Z0 + Z1) / 2, 10.6, 0.4, Z1 - Z0, 0x4a3a34, { rz: -21, mat: "std:corrug", tile: 2 });
    glow(w, x + 4.4, HH + 0.4, (Z0 + Z1) / 2, 0.2, 3.4, Z1 - Z0 - 1, i === 3 ? dim(WARM, 0.45) : 0x14161c);
  }
  w.col.addBox(new THREE.Vector3((X0 + X1) / 2 + 10, HH + 2, (Z0 + Z1) / 2), new THREE.Vector3((X1 - X0) / 2 - 10, 2, (Z1 - Z0) / 2), null);
  K.signs.add("textile", X0 - 0.3, 6.4, -36, 9, { ry: -90 });
  P(w, X0 - 0.2, 0.3, -24, 0.4, 3.2, 1.8, 0x2a2e36, { mat: "metal" }); glow(w, X0 - 0.5, 3.2, -24, 0.2, 0.3, 0.3, ENEMY);   // 증기 밸브 ②
  // 보일러실 + 굴뚝
  w.box(144, 0, -90, 32, 14, 24, 0x6e3a2e, { mat: "std:brick", tile: 4 });
  P(w, 144, 14, -90, 33, 0.7, 25, 0x2c2a2c);
  P(w, 127.6, 3.4, -88, 0.8, 2.4, 2.0, 0x2a2e36, { mat: "metal" }); glow(w, 127.2, 5.9, -88, 0.3, 0.3, 0.3, ENEMY);   // 증기 밸브 ①
  for (const [x, z, h, rr] of [[138, -112, 52, 2.8], [154, -114, 58, 3.0], [170, -104, 44, 2.6]]) {
    w.cyl(x, 0, z, rr, h, 0x6a3a2e, { rt: rr * 0.72, mat: "std:brick", tile: 3 });
    for (let y = 8; y < h - 2; y += 12) P(w, x, y, z, rr * 2.2 - (y / h) * rr * 0.55, 0.8, rr * 2.2 - (y / h) * rr * 0.55, 0x3a2a26);
    glow(w, x, h - 1.4, z + rr * 0.74, 0.4, 0.4, 0.3, ENEMY);
    if (h > 50) cx.smoke.push({ x, y: h, z, h: 70, r: 4.5, dark: 1 });
  }
  w.box(154, 56.6, -114, 1.6, 1.2, 1.6, 0x2a2e36, { mat: "metal", col: false });   // 굴뚝 꼭대기 신호기 ③(점은 그 위 4m)
  // 급수탑
  { const x = 60, z = -80; for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) w.pipe(x + a * 3.2, 0, z + b * 3.2, x + a * 2.4, 14, z + b * 2.4, 0.3, 0x4a4e56);
    w.cyl(x, 14, z, 4, 5, 0x5a5e66, { mat: "std:panel", tile: 3 }); w.cone(x, 19, z, 4.4, 2.2, 0x3a3e46, { mat: "paint" }); glow(w, x, 16, z + 4.05, 1.2, 0.8, 0.1, dim(GRN, 0.4)); }
  for (const [x, z] of [[120, -2], [120, -60], [70, -10]]) streetLamp(w, x, z, -90, r() < 0.7);
}

// ── 옛 성벽(x - z = 300)과 성문(150,-150): 적 저지선. 로컬 x = 성벽 방향, +z = 안쪽(아군 쪽) ──
const WA = -45, U = [SQ2, SQ2], N = [-SQ2, SQ2];
const wp = (t, l) => [GATE[0] + U[0] * t + N[0] * l, GATE[1] + U[1] * t + N[1] * l];
export const BREACH_T = ((BREACH[0] - GATE[0]) * U[0] + (BREACH[1] - GATE[1]) * U[1]);
export function fortWall(w, K, cx) {
  const WH = 14, WT = 8, T = 523, SEG = 12, r = w.rand;
  for (let t0 = -T; t0 < T; t0 += SEG) {
    const t1 = t0 + SEG, tm = (t0 + t1) / 2;
    if (t1 > -24 && t0 < 24) continue;                                       // 성문
    if (t1 > BREACH_T - 15 && t0 < BREACH_T + 15) continue;                  // 무너진 틈
    const [x, z] = wp(tm, 0), y = -2, inMap = Math.abs(tm) < 470;
    w.box(x, y, z, SEG + 0.05, WH + 2, WT, r() < 0.5 ? STONE : 0x666259, { ry: WA, mat: "std:rock", tile: 4, col: inMap });
    for (const l of [-WT / 2 + 0.45, WT / 2 - 0.45]) for (const k of [-3, 3]) { const [px, pz] = wp(tm + k, l); P(w, px, WH, pz, 3, 1.6, 0.9, 0x5a564e, { ry: WA, mat: "std:rock", tile: 2 }); }
    { const [px, pz] = wp(tm, WT / 2 + 0.05); glow(w, px, WH - 3.2, pz, SEG * 0.86, 0.22, 0.1, dim(ENEMY, 0.7), { ry: WA }); }
  }
  // 망루(60m 마다)
  for (let t = -480; t <= 480; t += 60) {
    if (Math.abs(t) < 40 || Math.abs(t - BREACH_T) < 32) continue;
    const [x, z] = wp(t, 0), inMap = Math.abs(t) < 470;
    w.box(x, -2, z, 13, 22, 13, 0x625e56, { ry: WA, mat: "std:rock", tile: 4, col: inMap });
    for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const [px, pz] = loc(x, z, WA, a * 5.6, b * 5.6); P(w, px, 20, pz, 1.8, 1.8, 1.8, 0x5a564e, { mat: "std:rock", tile: 2 }); }
    glow(w, x, 21.5, z, 0.6, 0.6, 0.6, ENEMY);
    if (Math.abs(t) < 300) { const [px, pz] = wp(t, 6.6); P(w, px, 9, pz, 3.2, 8, 0.12, ENEMY_D, { ry: WA, ao: false }); const [ex, ez] = wp(t, 6.75); glow(w, ex, 13.6, ez, 1.2, 1.2, 0.08, dim(ENEMY, 0.9), { ry: WA, rz: 45 }); }
  }
  // 성문: 양쪽 문루 탑 + 홍예 위 석축 + 2층 누각(불에 그을림)
  for (const s of [-1, 1]) {
    const [x, z] = wp(s * 16, 0);
    w.box(x, -2, z, 16, 20, 14, 0x6a665e, { ry: WA, mat: "std:rock", tile: 4 });
    for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const [px, pz] = loc(x, z, WA, a * 6.8, b * 5.8); P(w, px, 18, pz, 2, 1.6, 2, 0x5a564e, { mat: "std:rock", tile: 2 }); }
    w.box(x, 18, z, 2.4, 1.6, 1.6, 0x2a2e36, { ry: WA, col: false, mat: "metal" }); bar(w, x, 19.6, z, x, 24.5, z, 0.06, 0x9a9a9a); glow(w, x, 24.5, z, 0.4, 0.4, 0.4, ENEMY);   // 봉화 송신기(장치 점은 탑 위 23.5)
    const [lx, lz] = wp(s * 16, 7.05); glow(w, lx, 3, lz, 0.6, 0.9, 0.6, dim(ORG, 0.8));
    cx.beams.push({ x: x, y: 20, z: z, color: 0xffd8c8, yaw: s > 0 ? 160 : 250, len: 120 });
  }
  { const [x, z] = wp(0, 0); w.box(x, 10, z, 16.2, 6, WT, 0x6a665e, { ry: WA, mat: "std:rock", tile: 4 });
    ring(w, x, 10, z, 8, 0.4, 0x5a564e, { axis: "x", arc: Math.PI, seg: 14, sides: 4, col: false, a0: 0 });
    for (const s of [-1, 1]) { const [px, pz] = wp(s * 9, 6); P(w, px, 0, pz, 0.3, 9.6, 6, 0x3a2a20, { ry: WA + s * 30, mat: "std:wood", tile: 2 }); }   // 열린 문짝
    // 누각
    w.box(x, 16, z, 20, 5, 7, 0x4a2420, { ry: WA, mat: "paint" });
    for (const l of [-3.4, 3.4]) for (let k = -4; k <= 4; k++) { const [px, pz] = wp(k * 2.4, l); P(w, px, 16, pz, 0.5, 5, 0.5, k % 3 ? 0x6a2a24 : CHAR, { mat: "paint" }); }
    w.mesh(G.pyr(0.45), TRS(x, 22.6, z, WA, 28, 3.4, 12, 0, 3), TILE, "paint");
    w.col.addBox(new THREE.Vector3(x, 22, z), new THREE.Vector3(12, 1.6, 5), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, WA * DEG, 0)));
    w.box(x, 24.2, z, 14, 3.4, 4.6, 0x5a2a24, { ry: WA, mat: "paint" });
    w.mesh(G.pyr(0.3), TRS(x, 29.6, z, WA, 19, 4, 8.6, 0, -4), TILE, "paint");
    w.col.addBox(new THREE.Vector3(x, 28.6, z), new THREE.Vector3(8, 1.8, 3.6), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, WA * DEG, 0)));
    P(w, x + 3, 21, z + 1, 6, 4, 5, SOOT, { ry: WA, ao: false });
    for (const l of [-3.6, 3.6]) { const [px, pz] = wp(0, l); glow(w, px, 21.1, pz, 26, 0.14, 0.14, dim(ENEMY, 0.6), { ry: WA }); }
    const [bx, bz] = wp(0, 4.3); P(w, bx, 11, bz, 4.4, 4, 0.12, ENEMY_D, { ry: WA }); const [ex, ez] = wp(0, 4.45); glow(w, ex, 12.6, ez, 1.6, 1.6, 0.08, ENEMY, { ry: WA, rz: 45 });
    w.gap("성문 통과", x, 4.8, z, WA, 14, 9.4, 600); }
  // 무너진 틈: 낮은 잔해 언덕 + 부러진 망루 조각
  for (const k of [-1, 1]) { const [x, z] = wp(BREACH_T + k * 12, 0); war(w, "rubble", x, z, { r: 9, n: 14, big: 3.6, cols: [STONE, 0x5a564e, 0x77716a] }, K); }
  { const [x, z] = wp(BREACH_T - 4, 9); rock(w, x, -1, z, 10, 3, 6, STONE, { ry: WA + 20, rz: 18 }); }
  // 안쪽 방어선: 철조망·대전차 장애물·바리케이드(비행로·구역은 피함)
  return { wp };
}

// ── 시계탑 광장 (-60,-225): 옛 시청(동쪽 날개 무너짐) · 멈춘 시계탑 · 쓰러진 동상 · 금고 상자(운반 장치) ──
export function townHall(w, K, cx) {
  const X = -60, Zc = -270, SC = 0x8a8478;
  w.box(X - 12.5, 0, Zc, 55, 15, 24, SC, { mat: "std:concrete", tile: 6 });
  for (let fy = 3.5; fy < 14; fy += 4.2) for (const s of [-1, 1]) P(w, X - 12.5, fy, Zc + s * 12.06, 51, 1.8, 0.12, 0x15161a, { ao: false });
  P(w, X - 12.5, 15, Zc, 56, 0.8, 25, 0x5a564e);
  ruin(w, X + 27.5, Zc, 25, 24, 15, 0, { brick: false, K, rubble: 1 });
  // 현관 열주 + 박공
  for (let k = -3; k <= 3; k++) w.cyl(X + k * 3.6, 1.2, Zc + 14.4, 0.75, 10, 0x9a9488, { mat: "std:concrete", tile: 3 });
  w.box(X, 11.2, Zc + 14, 27, 1.4, 5, SC, { mat: "std:concrete", tile: 6 });
  gable(w, X, 12.6, Zc + 14, 5.4, 3.4, 27, 0x6a665e, { ry: 90 });
  for (let k = 0; k < 3; k++) w.box(X, 0, Zc + 13 + k * 1.6 + 1.5, 30, 1.2 - k * 0.4, 1.6, 0x7a766e, { mat: "std:concrete", tile: 3 });
  K.signs.add("hall", X, 9.4, Zc + 16.6, 7, {});
  // 시계탑(시계는 멈춤, 다이얼은 희미한 빛)
  w.box(X, 15, Zc - 2, 10, 24, 10, 0x7a746a, { mat: "std:concrete", tile: 6 });
  for (const [a, b] of [[0, 1], [1, 0], [-1, 0], [0, -1]]) {
    const px = X + a * 5.08, pz = Zc - 2 + b * 5.08, ry = a ? 90 : 0;
    ring(w, px, 32, pz, 2.8, 0.22, 0x3a3e44, { axis: a ? "x" : "z", seg: 24, sides: 4, col: false, mat: "paint" });
    glow(w, px, 29.4, pz, a ? 0.06 : 5, 5, a ? 5 : 0.06, dim(WARM, 0.4));
    P(w, px + a * 0.08, 32, pz + b * 0.08, a ? 0.06 : 0.3, 2.2, a ? 0.3 : 0.06, 0x101114, { ry, rz: 40 }); P(w, px + a * 0.1, 32, pz + b * 0.1, a ? 0.06 : 0.3, 1.6, a ? 0.3 : 0.06, 0x101114, { ry, rz: -70 });
  }
  hip(w, X, 39, Zc - 2, 11, 7, 11, 0x3a3e44, { mat: "paint" });
  bar(w, X, 46, Zc - 2, X, 53, Zc - 2, 0.07, 0x8a8a8a); P(w, X + 1.4, 49.6, Zc - 2, 2.6, 1.8, 0.08, ENEMY_D, { ao: false });
  // 쓰러진 동상
  rock(w, -88, 0, -205, 3.4, 3.2, 3.4, 0x7a766e); w.box(-92.5, 0.2, -201, 1.6, 1.4, 6, 0x4a5a52, { ry: 30, rz: 8, mat: "metal" });
  // 금고 상자(운반 화물, 점은 (−82, 지상 4, −244))
  for (let k = 0; k < 3; k++) w.box(-82 + (k - 1) * 1.5, 0, -244.4, 1.3, 1.1, 1.3, k === 1 ? 0x5a5e40 : 0x4a4e3a, { ry: 10 });
  glow(w, -82, 1.2, -244.4, 0.25, 0.25, 0.25, YEL);
  for (const [x, z] of [[-96, -238], [-24, -238], [-24, -205], [-100, -215]]) streetLamp(w, x, z, 0, w.rand() < 0.6);
  w.gap("시청 열주 사이", X, 4, Zc + 14.4, 0, 3, 8, 300);
}

// ── 먼 원경: 북동쪽 적 점령 도심(네온 시티의 스카이라인, 붉은 등) + 다른 방향의 폐허 실루엣. 모두 충돌 없음, 돌파 작전 반경(±520) 밖 ──
export function backdrop(w) {
  const r = w.rand;
  for (let i = 0; i < 26; i++) {
    const a = (-45 + (r() - 0.5) * 80) * DEG, d = 640 + r() * 260, x = Math.cos(a) * d, z = Math.sin(a) * d;
    const h = 60 + r() * 150 + (i === 0 ? 110 : 0), s = 18 + r() * 22;
    w.box(x, 0, z, s, h, s, 0x2a2c38, { col: false, mat: "lit:facadelit", tile: 24, ao: false });
    glow(w, x, h + 0.4, z, 1.2, 1.2, 1.2, ENEMY);
    if (r() < 0.5) glow(w, x + s / 2 + 0.2, h * 0.5, z, 0.3, h * 0.3, 2, dim(pick(w, [MAG, CYA, ENEMY]), 0.7));
  }
  for (let i = 0; i < 40; i++) {
    const a = (45 + r() * 270) * DEG, d = 600 + r() * 250, x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (Math.max(Math.abs(x), Math.abs(z)) < 580) continue;
    const h = 14 + r() * 45, s = 20 + r() * 26;
    w.box(x, 0, z, s, h, s * (0.6 + r() * 0.8), pick(w, [0x2a2628, 0x30292a, 0x262830]), { col: false, ao: false, ry: r() * 40 });
    if (r() < 0.25) glow(w, x, h * 0.4, z + s * 0.31, 2, 1.2, 0.1, dim(WARM, 0.5));
  }
}
