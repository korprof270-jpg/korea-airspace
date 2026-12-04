// 지역 맵 city_r3 (네온 시티 구시가지 경계 — 밤의 폐허) 공용: 배치 좌표·강줄기·주 비행로·비워 둘 곳 검사, 반쯤 무너진 옛 건물·한옥 빌더
//  좌표: x 동(+) · z 남(+). 적이 쥔 도심(기본맵 네온 시티)은 북동쪽, 아군은 남서쪽에서 들어온다
//  색·재질·네온은 네온 시티 키트(city-kit.js)를 그대로 쓴다 — 같은 도시의 옛 동네처럼 보이게
import * as THREE from "../../../vendor/three.module.min.js";
import { DEG, MAG, CYA, YEL, GRN, ORG, VIO, RED, WARM, NEON, TRS, G, bar, gable } from "../city-kit.js";
import { H, TAG } from "../stagevar-kit.js";

export { DEG, MAG, CYA, YEL, GRN, ORG, VIO, RED, WARM, NEON };

// ── 강: 가운데를 동서로 굽이치는 옛 운하(도로보다 7m 낮은 바닥, 수면 -4.5) ──
export const WATER_Y = -4.5, BED_Y = -7, RIVER_HALF = 20.3;   // RIVER_HALF: 둑 옹벽 중심선까지의 거리
export const zr = (x) => 55 + 18 * Math.sin((x + 60) / 110);   // 강 중심선 z
export function groundH(x, z) {
  const d = Math.abs(z - zr(x));
  return d < 16.5 ? BED_Y : d < 20.4 ? BED_Y + ((d - 16.5) / 3.9) * -BED_Y : 0;
}

// ── 옛 성벽(적 저지선): x - z = 300 직선. 성문은 (150,-150), 무너진 틈은 (225,-75). 성벽 너머(북동)는 돌파 작전 요새 자리라 비워 둔다 ──
export const WALL_C = 300, GATE = [150, -150], BREACH = [225, -75];
export const SQ2 = Math.SQRT1_2;
export const wallDist = (x, z) => (WALL_C - (x - z)) * SQ2;   // 성벽 중심선까지(안쪽 +)

// ── 작전 구역 중심 (strikezones.js 의 city_r3 목록과 같은 값) ──
export const Z = {
  T: [-205, 195],   // 폐차 버스 터미널
  M: [-55, 180],    // 불탄 야시장
  S: [180, 175],    // 드론 격납 경기장
  RB: [-150, 42],   // 끊어진 철교
  SB: [80, 72],     // 무너진 돌다리
  HN: [-210, -110], // 한옥 폐허 마을
  CA: [-55, -95],   // 성당 감시탑
  MI: [95, -35],    // 방직 공장 굴뚝
  GT: [105, -130],  // 옛 성문
  CL: [-60, -225],  // 시계탑 광장
};
export const ZR = { T: 32, M: 32, S: 34, RB: 30, SB: 28, HN: 32, CA: 32, MI: 30, GT: 32, CL: 30 };
export const BLUE = [-250, 250], RED_C = [228, -228];

// ── 주 비행로(구역 중심 → 구역 중심). strikelanes.js 의 city_r3 칸과 같은 값 ──
const rv = (x) => [x, Math.round(zr(x) * 10) / 10];
export const LANES = [
  { pts: [Z.T, [-130, 190], Z.M], color: CYA },                                   // 남쪽 대로
  { pts: [Z.M, [30, 182], [110, 178], Z.S], color: CYA },                         // 남쪽 대로 → 경기장 서쪽 틈
  { pts: [Z.T, [-185, 120], Z.RB], color: YEL },                                  // 터미널 → 철교
  { pts: [Z.RB, [-170, -30], Z.HN], color: YEL },                                 // 철교 → 한옥 마을
  { pts: [Z.RB, rv(-110), [-60, 55], rv(-10), rv(40), Z.SB], color: 0x5ff0ff, river: true },   // 강줄기(무너진 다리들 밑)
  { pts: [Z.M, [-58, 110], [-60, 55], [-60, -20], Z.CA], color: MAG },            // 중앙 대로(끊긴 도로교)
  { pts: [Z.S, [140, 115], Z.SB], color: ORG },                                   // 경기장 북서쪽 틈 → 돌다리
  { pts: [Z.SB, [88, 15], Z.MI], color: ORG },                                    // 돌다리 → 방직 공장
  { pts: [Z.MI, [100, -85], Z.GT], color: RED },                                  // 방직 공장 → 성문
  { pts: [Z.HN, [-150, -90], Z.CA], color: GRN },                                 // 한옥 마을 → 성당
  { pts: [Z.CA, [20, -62], Z.MI], color: GRN },                                   // 성당 → 방직 공장
  { pts: [Z.CA, [-58, -160], Z.CL], color: MAG },                                 // 성당 → 시계탑 광장
  { pts: [Z.CL, [20, -185], Z.GT], color: RED },                                  // 시계탑 광장 → 성문 앞길
];

// ── 비워 둘 곳 검사 (채움 건물·소품이 비행로·전투 공간·강·성벽 앞을 막지 않게) ──
const segD = (px, pz, a, b) => {
  const dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((px - a[0]) * dx + (pz - a[1]) * dz) / L2));
  return Math.hypot(px - a[0] - dx * t, pz - a[1] - dz * t);
};
export const laneD = (x, z) => { let d = 1e9; for (const l of LANES) for (let i = 0; i < l.pts.length - 1; i++) d = Math.min(d, segD(x, z, l.pts[i], l.pts[i + 1])); return d; };
export class Space {
  constructor() { this.occ = []; }
  take(x, z, r) { this.occ.push([x, z, r]); }
  // o.lane 비행로 여유(기본 13) · o.zone 구역 여유 · o.wall 성벽 중심선 여유(기본 18) · o.edge 맵 가장자리 · o.out true 면 맵 밖 띠(가장자리 검사 대신 북동 요새 쪽 부채꼴만 피함)
  free(x, z, r, o = {}) {
    if (o.out) { const a = Math.atan2(z, x) / DEG; if (a > -105 && a < 15) return false; }
    else if (Math.abs(x) + r > (o.edge ?? 294) || Math.abs(z) + r > (o.edge ?? 294)) return false;
    if (Math.abs(z - zr(x)) < 24 + r) return false;
    if (wallDist(x, z) < (o.wall ?? 18) + r) return false;
    if (laneD(x, z) < (o.lane ?? 13) + r) return false;
    for (const k in Z) if (Math.hypot(x - Z[k][0], z - Z[k][1]) < Math.max(ZR[k], 32) + (o.zone ?? 4) + r) return false;
    if (Math.hypot(x - BLUE[0], z - BLUE[1]) < 50 + r) return false;
    for (const [ox, oz, or] of this.occ) if (Math.hypot(x - ox, z - oz) < or + r + (o.gap ?? 3)) return false;
    return true;
  }
}

// ── 공용 작은 도구 ──
export const dim = (c, k) => new THREE.Color(c).multiplyScalar(k).getHex();
export const pick = (w, a) => a[(w.rand() * a.length) | 0];
export const glow = (w, x, y, z, sx, sy, sz, c, o) => w.box(x, y, z, sx, sy, sz, c, { mat: "glow", col: false, ...o });
export const P = (w, x, y, z, sx, sy, sz, c, o) => w.box(x, y, z, sx, sy, sz, c, { col: false, ...o });
export const loc = (x, z, ang, lx, lz) => { const a = ang * DEG, c = Math.cos(a), s = Math.sin(a); return [x + c * lx + s * lz, z - s * lx + c * lz]; };   // w.box 의 ry 와 같은 회전
// 두 점 사이 상자(a→b 방향이 로컬 x)
export function span(w, ax, az, bx, bz, y, h, t, c, o = {}) {
  const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz);
  return w.box((ax + bx) / 2, y, (az + bz) / 2, L + (o.ext || 0), h, t, c, { ry: Math.atan2(-dz, dx) / DEG, ...o });
}

// stagevar-kit 의 전황 빌더 H 를 기본맵 구조물로 쓸 때: 충돌체 태그("sv")를 떼어 검사 스크립트가 변형 구조물로 세지 않게 한다
export function plainW(w) {
  const col = new Proxy(w.col, { get: (t, k) => (k === "addBox" ? (p, s, q, tag) => t.addBox(p, s, q, tag === TAG ? undefined : tag) : typeof t[k] === "function" ? t[k].bind(t) : t[k]) });
  const strip = (o) => (o && o.tag === TAG ? { ...o, tag: undefined } : o);
  return new Proxy(w, {
    get: (t, k) => {
      if (k === "box") return (x, y, z, sx, sy, sz, c, o) => t.box(x, y, z, sx, sy, sz, c, strip(o));
      if (k === "cyl") return (x, y, z, r, h, c, o) => t.cyl(x, y, z, r, h, c, strip(o));
      if (k === "col") return col;
      const v = t[k];
      return typeof v === "function" ? v.bind(t) : v;
    },
  });
}
// 기본맵용 전황 소품 (H 빌더 그대로, 태그 없이). cx: { smoke: [], beams: [] }
export const war = (w, k, x, z, o, K, cx) => H[k](plainW(w), x, z, o || {}, K, cx);

// ── 색 ──
export const BRICK = [0x7a4636, 0x6a3c30, 0x8a5a48, 0x5e3a30, 0x744a3a];
export const PLAST = [0x8a8478, 0x7a766e, 0x6c6a66, 0x9a9284, 0x5d6170];
export const SOOT = 0x1c1a1c, CHAR = 0x2a2624, TILE = 0x2a3036, WOODC = 0x5a3e2a, STONE = 0x6e6a62;
export const SHOP = [WARM, ORG, YEL, WARM];

// ── 반쯤 무너진 옛 건물 ──
//  몸체를 세로 조각 2~3개로 나눠 높이를 달리한다(무너진 윤곽). 무너진 조각 위엔 부러진 기둥·매달린 바닥판, 밑엔 잔해.
//  벽돌집은 층마다 어두운 창 띠, 콘크리트집은 창문 무늬 재질. 드물게 불 켜진 창(적이 쓰는 방)·네온 간판 잔해.
//  충돌체는 몸체 조각만. o: { lit 창 불빛 확률, sign 간판 id, neon 네온 띠 색, cx 연기 등록, K }
export function ruin(w, x, z, wd, dp, h, ry, o = {}) {
  const r = w.rand, brick = o.brick ?? r() < 0.55, col = brick ? pick(w, BRICK) : pick(w, PLAST);
  const mat = brick ? "std:brick" : "std:facade", tile = brick ? 4 : 24;
  const n = wd > 16 ? 3 : 2, cut = [];
  let acc = 0; for (let i = 0; i < n; i++) { const f = i === n - 1 ? 1 - acc : (0.28 + r() * 0.2); cut.push(f); acc += f; }
  const tall = (o.intact ? 0 : (r() * n) | 0);   // 이 조각만 원래 높이, 나머지는 무너진 높이
  let lx = -wd / 2;
  const y0 = w.h(x, z) - 0.3;
  cut.forEach((f, i) => {
    const sw = wd * f, cxL = lx + sw / 2, [px, pz] = loc(x, z, ry, cxL, 0);
    const hh = o.intact || i === tall ? h : Math.max(4, h * (0.3 + r() * 0.5));
    w.box(px, y0, pz, sw + 0.02, hh + 0.3, dp, col, { ry, mat, tile, ao: !brick });
    if (brick) for (let fy = 3.2; fy < hh - 1.2; fy += 3.6) for (const s of [-1, 1]) {   // 층마다 어두운 창 띠
      const [qx, qz] = loc(x, z, ry, cxL, s * (dp / 2 + 0.06));
      P(w, qx, y0 + fy, qz, sw - 1.6, 1.3, 0.14, 0x15161a, { ry, ao: false });
    }
    if (hh < h - 3) {
      // 무너진 윗면: 부러진 기둥·철근·기울어진 바닥판
      for (let k = 0; k < 2; k++) {
        const [qx, qz] = loc(x, z, ry, cxL + (r() - 0.5) * (sw - 2), (r() - 0.5) * (dp - 2)), sh = 1 + r() * 3.2;
        P(w, qx, y0 + hh + 0.3, qz, 0.7 + r() * 1.2, sh, 0.7 + r() * 0.8, col, { ry: ry + r() * 30, mat, tile });
      }
      if (r() < 0.6) { const [qx, qz] = loc(x, z, ry, cxL, (r() - 0.5) * dp * 0.4); P(w, qx, y0 + hh - 0.6, qz, sw * 0.9, 0.35, dp * 0.6, 0x4a4a4e, { ry, rz: (r() - 0.5) * 30, rx: (r() - 0.5) * 18, mat: "std:concrete", tile: 6 }); }
      if (r() < 0.5) { const [qx, qz] = loc(x, z, ry, cxL, 0); bar(w, qx, y0 + hh, qz, qx + (r() - 0.5) * 2, y0 + hh + 2.5, qz + (r() - 0.5) * 2, 0.05, 0x55504a); }
    } else {
      P(w, px, y0 + hh + 0.3, pz, sw + 0.4, 0.6, dp + 0.4, 0x2c2a2c, { ry });   // 난간
      if (r() < 0.35) P(w, px + (r() - 0.5) * 3, y0 + hh + 0.9, pz + (r() - 0.5) * 3, 2.4, 1.6, 2.2, 0x4a4c52, { ry, mat: "std:panel", tile: 3 });
    }
    // 그을음(위로 번진 검은 자국)
    if (r() < 0.35) { const s = r() < 0.5 ? 1 : -1, [qx, qz] = loc(x, z, ry, cxL, s * (dp / 2 + 0.08)); P(w, qx, y0 + 2, qz, sw * 0.6, Math.min(hh - 2, 6 + r() * 6), 0.1, SOOT, { ry, ao: false }); }
    // 불 켜진 창(드물게, 적이 쓰는 방)
    if (r() < (o.lit ?? 0.12) && hh > 8) { const s = r() < 0.5 ? 1 : -1, [qx, qz] = loc(x, z, ry, cxL + (r() - 0.5) * (sw - 3), s * (dp / 2 + 0.1)); glow(w, qx, y0 + 3.2 + ((r() * (hh - 6) / 3.6) | 0) * 3.6, qz, 1.4, 1.2, 0.08, dim(pick(w, [WARM, ORG, WARM, RED]), 0.6), { ry }); }
    lx += sw;
  });
  // 1층 가게 자리: 그을린 셔터 띠 + 꺼질 듯 남은 네온(빛은 고정)
  for (const s of [-1, 1]) {
    const [qx, qz] = loc(x, z, ry, 0, s * (dp / 2 + 0.08));
    P(w, qx, y0 + 0.3, qz, wd - 1.2, 2.6, 0.12, CHAR, { ry, ao: false });
    if (r() < 0.3) glow(w, qx, y0 + 3.1, qz, (wd - 2) * (0.4 + r() * 0.5), 0.35, 0.1, dim(o.neon ?? pick(w, NEON), 0.55), { ry });
  }
  if (o.sign && o.K) { const s = r() < 0.5 ? 1 : -1, [qx, qz] = loc(x, z, ry, (r() - 0.5) * wd * 0.3, s * (dp / 2 + 0.2)); o.K.signs.add(o.sign, qx, y0 + 4.6, qz, Math.min(6, wd * 0.5), { ry: ry + (s > 0 ? 0 : 180) }); }
  if (o.tallSign && o.K && h > 12) { const s = r() < 0.5 ? 1 : -1, [qx, qz] = loc(x, z, ry, s * (wd / 2 + 0.3), (r() - 0.5) * dp * 0.4); o.K.signs.add(o.tallSign, qx, y0 + Math.min(h - 4, 9), qz, 1.6, { ry: ry + 90 * s, back: o.tallSign }); }
  // 밑동 잔해
  if (o.K && r() < (o.rubble ?? 0.55)) { const s = r() < 0.5 ? 1 : -1, [qx, qz] = loc(x, z, ry, (r() - 0.5) * wd * 0.6, s * (dp / 2 + 2.5)); war(w, "rubble", qx, qz, { r: 3.5, n: 6, big: 1.6, cols: [col, 0x6e6a66, 0x5a5654] }, o.K); }
}

// ── 한옥: 돌 기단 + 기둥·회벽 + 기와 모임지붕. o.broken 이면 지붕이 한쪽으로 내려앉고 벽 한쪽이 무너짐 ──
export function hanok(w, x, z, ry, o = {}) {
  const r = w.rand, L = o.len || 12, D = o.dep || 7, y0 = w.h(x, z);
  w.box(x, y0 - 0.2, z, L + 1.6, 1.0, D + 1.6, STONE, { ry, mat: "std:rock", tile: 3 });                // 기단
  const wy = y0 + 0.8, wh = 3.0;
  if (o.broken) {
    const [ax, az] = loc(x, z, ry, -L * 0.2, 0);
    w.box(ax, wy, az, L * 0.6, wh, D, 0xc8bea8, { ry, mat: "std:concrete", tile: 3 });
    const [bx, bz] = loc(x, z, ry, L * 0.3, 0);
    P(w, bx, wy, bz, L * 0.4, wh * 0.35, D * 0.9, 0xb8ae98, { ry, rz: 8, mat: "std:concrete", tile: 3 });   // 무너진 벽 밑동
  } else w.box(x, wy, z, L, wh, D, 0xc8bea8, { ry, mat: "std:concrete", tile: 3 });
  // 나무 기둥·인방
  for (let k = 0; k <= Math.round(L / 2.8); k++) for (const s of [-1, 1]) {
    const lx = -L / 2 + (k * L) / Math.round(L / 2.8), [px, pz] = loc(x, z, ry, lx, s * (D / 2 + 0.12));
    if (o.broken && lx > L * 0.15 && r() < 0.6) continue;
    P(w, px, wy, pz, 0.34, wh, 0.34, WOODC, { ry });
  }
  for (const s of [-1, 1]) { const [px, pz] = loc(x, z, ry, o.broken ? -L * 0.2 : 0, s * (D / 2 + 0.1)); P(w, px, wy + wh - 0.4, pz, o.broken ? L * 0.6 : L, 0.35, 0.2, WOODC, { ry }); }
  // 창호(종이문) 불빛: 몇 집만 희미하게
  if (!o.broken && r() < 0.35) { const [px, pz] = loc(x, z, ry, (r() - 0.5) * L * 0.5, D / 2 + 0.14); glow(w, px, wy + 0.5, pz, 2.2, 1.8, 0.06, dim(WARM, 0.45), { ry }); }
  // 지붕
  const rx0 = o.broken ? (r() - 0.5) * 16 : 0, rz0 = o.broken ? 10 + r() * 10 : 0, drop = o.broken ? 1.4 : 0;
  const [qx, qz] = loc(x, z, ry, o.broken ? L * 0.12 : 0, 0);
  w.mesh(G.pyr(0.42), TRS(qx, wy + wh + 1.4 - drop, qz, ry, L + 3.4, 2.8, D + 3.2, rx0, rz0), TILE, "paint");
  w.mesh(G.box(), TRS(qx, wy + wh + 2.85 - drop, qz, ry, L * 0.62, 0.4, 0.6, rx0, rz0), 0x1c2026, "paint");        // 용마루
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rx0 * DEG, ry * DEG, rz0 * DEG, "YXZ"));
  w.col.addBox(new THREE.Vector3(qx, wy + wh + 1.0 - drop, qz), new THREE.Vector3((L + 2) / 2, 1.0, (D + 2) / 2), q);
  if (o.broken) for (let k = 0; k < 6; k++) { const [px, pz] = loc(x, z, ry, L * (0.2 + r() * 0.4), (r() - 0.5) * (D + 3)); P(w, px, y0 + 0.2, pz, 1 + r() * 1.4, 0.3 + r() * 0.4, 0.8 + r(), r() < 0.5 ? TILE : 0xc8bea8, { ry: r() * 180, rz: (r() - 0.5) * 30 }); }
}

// 낮은 돌담(충돌 있음)
export function stoneWall(w, ax, az, bx, bz, h = 1.6) { span(w, ax, az, bx, bz, Math.min(w.h(ax, az), w.h(bx, bz)) - 0.2, h + 0.2, 0.7, 0x77716a, { mat: "std:rock", tile: 2 }); }
// 부러진 가로등(빛은 고정). on 이면 켜져 있음
export function streetLamp(w, x, z, ry, on = true) {
  const y = w.h(x, z), a = ry * DEG, tilt = on ? 0 : 6 + w.rand() * 14;
  w.box(x, y, z, 0.22, 7, 0.22, 0x2c3138, { mat: "paint", rz: tilt, ry, col: false });
  if (on) { const dx = Math.sin(a) * 1.4, dz = Math.cos(a) * 1.4; glow(w, x + dx, y + 6.9, z + dz, 0.6, 0.12, 0.34, WARM, { ry }); w.pool(x + dx, y, z + dz, 8, WARM, 0.45); }
}
export { gable, bar, TRS, G };
