// 붉은 협곡 · 바깥 고리(V1.68 확장, 반경 300 → 400)의 새 구역 4곳과 주 비행로 유도등
//  북  상류 양수 발전소 — 저수지 물을 고원 위 조압 수조로 퍼 올리는 발전소. 댐이 있으니 그 위 저수지 기슭에 있다
//  남동 메사 전파 천문대 — 마른 고원에서 가장 높고 하늘이 트인 메사 꼭대기
//  남  폐철도 트레슬 — 광산의 광석을 실어 내던 철길이 호수 아래 분지를 건넌다. 양쪽 벼랑에는 터널
//  서  절벽 마을 곁협곡 — 서쪽 고원을 가르는 곁협곡의 볕 드는 북벽에 옛 절벽 주거지
// 구조물은 모두 배치 API(w.box 등)로 만들고, 구역 가운데(지름 60m)는 비워 둔다. 임무 장치는 모양만 있다(로직은 돌파 작전 개편 때)
import * as THREE from "../../vendor/three.module.min.js";
import { riverX, MESA, BASIN, TERRACE, SIDE, SIDE_MID } from "./canyon-terrain.js";
import { frame, beam, rockArch, hoodoo } from "./canyon-kit.js";
import { lane } from "./lanes.js";

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const CONC = 0xd4cdbd, DARK = 0x8f8a80, STEEL = 0x4a4f58, WHITE = 0xf2f0ea, RED = 0xd9432f, WOOD = 0x9a7446, WOOD2 = 0x6a4a2c, RUST = 0xa4532f, WARM = 0xffd9a0;
const RES_Y = 35;                                // 저수지 수면 높이

// 구역 중심(작전 구역 목록 strikezones.js 와 같은 좌표) — 가운데는 열린 터
export const ZONE = {
  pump: [TERRACE.x + 8, TERRACE.z],              // 양수 발전소 터 (-110, 348)
  mesa: [MESA.x, MESA.z],                        // 메사 꼭대기 헬기장 (336, -204)
  trestle: [BASIN.x - 18, BASIN.z + 2],          // 하류 분지 서쪽 풀밭 (-24, -338)
  village: [-338, -44],                          // 곁협곡 분지 바닥
};
const TRESTLE_Z = -374, DECK = 36;

// ── 주 비행로 [x, z] 꺾은선 (폭 22m). minY: 물 위에서는 수면에 띄운다 ──
const RV = (z, dx = 0) => [riverX(z) + dx, z];
export const LANES = [
  // 강 본류: 호수 남쪽 끝 → 하류 분지 → 트레슬 가운데 경간 아래
  { pts: [RV(-298), RV(-318), RV(-340), RV(-360), RV(TRESTLE_Z), RV(-392)], minY: 0.25 },
  // 저수지: 댐 뒤 → 양수 발전소 터
  { pts: [RV(302), RV(320), RV(338), [-86, 348], [-108, 348]], minY: RES_Y + 0.25 },
  // 광산 → 댐 동쪽 어깨 → 저수지
  { pts: [[176, 232], [122, 292], [44, 336], [-30, 340], RV(338)], minY: RES_Y + 0.25 },
  // 풍력 단지 → 동쪽 벼랑길 → 메사
  { pts: [[302, 14], [304, -50], [336, -102], [338, -152], [MESA.x, MESA.z + 22]] },
  // 후두 정원·붉은 기지 → 메사
  { pts: [[214, -108], [244, -150], [270, -188], [292, MESA.z + 1], [MESA.x - 22, MESA.z + 1]] },
  // 메사 → 남쪽 고원 → 트레슬 동쪽 끝
  { pts: [[316, -232], [280, -296], [204, -346], [112, -362], [66, -362]] },
  // 유적 앞마당 → 호수 서쪽 벼랑 → 하류 분지
  { pts: [[-176, -238], [-150, -276], [-108, -318], [-66, -338], [ZONE.trestle[0] - 6, ZONE.trestle[1]]] },
  // 유적 → 서쪽 숲 → 곁협곡 들머리 → 분지 → 서쪽 출구(천연 돌다리 아래)
  { pts: [[-196, -200], [-222, -140], [-228, -86], [-246, -52], [-290, -52], [-338, -44], [-374, -32], [-398, -25]] },
  // 감시소 → 곁협곡 들머리
  { pts: [[-252, 76], [-250, 16], [-247, -34]] },
  // 감시소·파란 기지 → 저수지 서쪽 숲 → 양수 발전소 터
  { pts: [[-204, 184], [-190, 250], [-172, 292], [-136, 322], [-114, 342]] },
];
export function lanes(w) { for (const l of LANES) lane(w, l.pts, { color: 0x5ff0ff, minY: l.minY }); }

// 접시 안테나: 기둥 + 하늘을 보는 접시 + 급전부 삼각대
function dish(w, x, z, R, hgt, col = WHITE) {
  const y = w.h(x, z) - 0.4;
  w.cyl(x, y, z, R * 0.26, hgt, col, { rt: R * 0.18, mat: "paint" });
  w.box(x, y + hgt, z, R * 0.5, R * 0.14, R * 0.5, STEEL, { mat: "paint", col: false });
  w.cyl(x, y + hgt + R * 0.14, z, R * 0.16, R * 0.36, col, { rt: R, mat: "paint" });
  const top = y + hgt + R * 0.5, fy = top + R * 0.62;
  for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2 + 0.5; beam(w, [x + Math.cos(a) * R * 0.9, top, z + Math.sin(a) * R * 0.9], [x, fy, z], Math.max(0.12, R * 0.02), STEEL, { col: R > 8 }); }
  w.box(x, fy - R * 0.06, z, R * 0.14, R * 0.12, R * 0.14, 0x2c3138, { mat: "paint", col: false });
  return fy;
}

// ── 북: 상류 양수 발전소 ─────────────────────────────────────
function pumpStation(w, KEEP) {
  const { x: tx, z: tz, y: ty } = TERRACE, co = { mat: "std:concrete", tile: 6 };
  // 발전소 건물(터의 서쪽, 벼랑 밑)
  const px = tx - 27, pz = tz + 8;
  w.box(px, ty - 1, pz, 12, 14, 32, CONC, co);
  w.box(px, ty + 13, pz, 13.4, 0.8, 33.4, DARK, co);
  for (let i = -1; i <= 1; i++) { w.box(px + 6.05, ty - 0.2, pz + i * 10, 0.12, 6.2, 5.4, 0x3d6b8c, { mat: "paint", col: false }); w.box(px + 6.06, ty + 8.4, pz + i * 10, 0.1, 1.6, 6.4, WARM, { mat: "glow", col: false }); }
  // 조압 수조(고원 위의 흰 탱크)와 벼랑을 타고 내려오는 수압관 3줄 — 멀리서 보이는 표지
  const sx = tx - 70, sz = tz + 8, sy = w.h(sx, sz);
  w.cyl(sx, sy - 2, sz, 8.5, 24, WHITE, { mat: "paint" });
  w.cyl(sx, sy + 9, sz, 8.7, 3, RED, { mat: "paint", col: false });
  w.cyl(sx, sy + 22, sz, 8.5, 2.6, WHITE, { rt: 3, mat: "paint", col: false });
  w.pipe(sx, sy + 24, sz, sx, sy + 30, sz, 0.14, 0x2c3138, { col: false });
  w.sph(sx, sy + 30.3, sz, 0.5, 0xff3030, { mat: "glow", col: false });
  for (const dz of [-8, 0, 8]) {
    const pts = [[sx + 7, sy + 1.2], [tx - 52, w.h(tx - 52, pz + dz) + 1.3], [tx - 43, w.h(tx - 43, pz + dz) + 1.3], [px - 5, ty + 9.5]];
    for (let i = 0; i < 3; i++) w.pipe(pts[i][0], pts[i][1], pz + dz, pts[i + 1][0], pts[i + 1][1], pz + dz, 1.25, 0xd8d2c4, { mat: "paint" });
    w.box(tx - 43, w.h(tx - 43, pz + dz) - 1, pz + dz, 2.2, 2.6, 3.2, DARK, { ...co, col: false });
  }
  // 개폐소(터의 북쪽 끝): 철 구조 갠트리 2틀과 변압기
  for (const gx of [tx - 14, tx + 2]) {
    const gz = tz + 27;
    for (const s of [-1, 1]) beam(w, [gx + s * 6, ty - 0.5, gz], [gx + s * 6, ty + 10, gz], 0.5, STEEL);
    beam(w, [gx - 6.6, ty + 10, gz], [gx + 6.6, ty + 10, gz], 0.5, STEEL);
    for (const s of [-3, 0, 3]) w.box(gx + s, ty + 8.6, gz, 0.3, 1.4, 0.3, 0x7ec4c9, { mat: "paint", col: false });
    w.box(gx, ty - 0.2, gz + 4.5, 5, 3.4, 3, 0x6d7683, { mat: "paint" });
  }
  w.gap("개폐소 갠트리 아래", tx - 14, ty + 5, tz + 27, 0, 10.5, 8.4, 450);
  // 임무 장치: 양수 펌프 바지선 — 저수지에 떠서 굵은 흡입관을 터까지 끌어 온다
  const bx = tx + 50, bz = tz + 20;
  w.box(bx, RES_Y - 0.9, bz, 11, 2.1, 22, 0x39424e, { mat: "paint" });
  w.box(bx, RES_Y + 1.2, bz - 4, 7, 4.2, 9, 0xe0a52a, { mat: "paint" });
  w.box(bx, RES_Y + 5.4, bz - 4, 7.8, 0.4, 9.8, 0x2c3138, { mat: "paint", col: false });
  for (const s of [-2.6, 2.6]) { w.cyl(bx + s, RES_Y + 1.2, bz + 5.5, 1.5, 3.6, 0x3f7fb5, { mat: "paint" }); w.pipe(bx + s, RES_Y + 4.2, bz + 5.5, bx + s, RES_Y + 4.2, bz + 10.6, 0.5, 0x3f7fb5, { col: false }); w.pipe(bx + s, RES_Y + 4.2, bz + 10.6, bx + s, RES_Y - 1.5, bz + 10.6, 0.5, 0x3f7fb5, { col: false }); }
  w.pipe(bx, RES_Y + 5.8, bz - 6, bx, RES_Y + 12, bz - 6, 0.12, 0x2c3138, { col: false });
  w.sph(bx, RES_Y + 12.3, bz - 6, 0.45, 0xffb04a, { mat: "glow", col: false });
  // 물 위에 뜬 흡입관(주황 부표)
  { const ex = tx + 30, ez = tz + 14; w.pipe(bx - 5.5, RES_Y + 0.5, bz - 2, ex, RES_Y + 0.5, ez, 0.7, 0x2c3138); for (let i = 1; i < 4; i++) w.sph(bx - 5.5 + (ex - bx + 5.5) * (i / 4), RES_Y + 0.9, bz - 2 + (ez - bz + 2) * (i / 4), 1.0, 0xff7a1a, { mat: "paint", col: false }); w.pipe(ex, RES_Y + 0.5, ez, tx + 24, ty + 0.4, ez - 1, 0.7, 0x2c3138); }
  // 선착장과 투광등 2개(가장자리)
  w.box(tx + 36, RES_Y + 0.9, tz - 20, 16, 0.4, 3.4, WOOD, { mat: "std:wood", tile: 2 });
  for (const dx of [30, 36, 42]) for (const s of [-1.4, 1.4]) w.pipe(tx + dx, RES_Y - 6, tz - 20 + s, tx + dx, RES_Y + 1.8, tz - 20 + s, 0.16, WOOD2, { col: false });
  for (const [dx, dz] of [[-4, -29], [18, 27]]) { w.pipe(tx + dx, ty - 0.3, tz + dz, tx + dx, ty + 11, tz + dz, 0.16, 0x2c3138); w.box(tx + dx, ty + 11, tz + dz, 2.2, 0.3, 0.8, 0xffe2a8, { mat: "glow", col: false }); }
  // 연료 탱크와 자재(남서 구석)
  w.pipe(tx - 26, ty + 1.7, tz - 18, tx - 18, ty + 1.7, tz - 22, 1.5, WHITE, { mat: "paint" });
  w.box(tx - 14, ty - 0.1, tz - 27, 6, 2.6, 2.5, 0x3f7fb5, { mat: "std:corrug", tile: 3, ry: 24 });
  KEEP.push([tx, tz, TERRACE.r + 8], [sx, sz, 13], [tx - 46, pz, 16]);
}

// ── 남동: 메사 전파 천문대 ───────────────────────────────────
function observatory(w, KEEP) {
  const { x: mx, z: mz } = MESA, y = w.h(mx, mz), H = (x, z) => w.h(x, z);
  // 가운데 헬기장(바닥 표시만)
  w.cyl(mx, y - 1.4, mz, 9, 2.1, 0x8f8a80, { mat: "std:concrete", tile: 6, col: false });      // 꼭대기가 살짝 울퉁불퉁해서 판을 0.7m 띄운다
  w.box(mx - 2.2, y + 0.7, mz, 1, 0.06, 6.6, WHITE, { mat: "paint", col: false }); w.box(mx + 2.2, y + 0.7, mz, 1, 0.06, 6.6, WHITE, { mat: "paint", col: false }); w.box(mx, y + 0.7, mz, 4.4, 0.06, 1, WHITE, { mat: "paint", col: false });
  // 임무 장치: 심우주 안테나(지름 28m 큰 접시) — 동쪽 가장자리
  const top = dish(w, mx + 34, mz - 10, 14, 13);
  w.sph(mx + 34, top + 0.6, mz - 10, 0.45, 0xff3030, { mat: "glow", col: false });
  w.gap("큰 접시 기둥 스치기", mx + 34, H(mx + 34, mz - 10) + 6.5, mz - 22, 90, 10, 11, 400);
  // 관측 돔(북서)
  { const dx = mx - 30, dz = mz + 22, dy = H(dx, dz) - 0.4; w.cyl(dx, dy, dz, 8.5, 6.5, WHITE, { mat: "paint" }); w.sph(dx, dy + 6.5, dz, 8.5, 0xe6e9ee, { mat: "paint" }); w.box(dx + 4.6, dy + 9.4, dz - 4.6, 2.2, 5.4, 2.2, 0x2c3138, { mat: "paint", col: false, ry: 45, rx: 0 }); w.box(dx, dy + 6.3, dz, 18, 0.5, 18, DARK, { mat: "std:concrete", tile: 6, col: false, ry: 45 }); }
  // 작은 접시 3기(남동 가장자리, 간섭계 배열) — 남서쪽은 트레슬로 가는 비행로가 지나가므로 비운다
  for (const [dx, dz] of [[-4, -40], [12, -39], [27, -33]]) dish(w, mx + dx, mz + dz, 5, 5.5);
  // 송신 철탑(북동 가장자리 — 북쪽은 풍력 단지에서 오는 비행로)
  { const tx = mx + 25, tz = mz + 30, ty = H(tx, tz) - 0.4, leg = [0, 1, 2].map((i) => { const a = (i / 3) * Math.PI * 2 + 0.4; return [Math.cos(a), Math.sin(a)]; });
    for (let lv = 0; lv < 5; lv++) { const ya = ty + lv * 7, yb = ya + 7, ra = 3 - lv * 0.5, rb = 3 - (lv + 1) * 0.5, col = lv % 2 ? WHITE : RED;
      for (let i = 0; i < 3; i++) { const [c0, s0] = leg[i], [c1, s1] = leg[(i + 1) % 3]; beam(w, [tx + c0 * ra, ya, tz + s0 * ra], [tx + c0 * rb, yb, tz + s0 * rb], 0.3, col); beam(w, [tx + c0 * ra, ya, tz + s0 * ra], [tx + c1 * rb, yb, tz + s1 * rb], 0.16, col, { col: false }); } }
    w.pipe(tx, ty + 35, tz, tx, ty + 42, tz, 0.12, WHITE, { col: false }); w.sph(tx, ty + 42.3, tz, 0.5, 0xff3030, { mat: "glow", col: false }); }
  // 관제동(서쪽 가장자리)
  { const cx = mx - 36, cz = mz - 18, cy = H(cx, cz) - 0.3; w.box(cx, cy, cz, 7, 4.4, 15, 0xe9e2d2, { mat: "std:concrete", tile: 5 }); w.box(cx, cy + 4.4, cz, 8, 0.4, 16, 0x5f6b78, { mat: "paint", col: false }); w.box(cx + 3.55, cy + 2.1, cz, 0.1, 1.3, 11, WARM, { mat: "glow", col: false }); }
  KEEP.push([mx, mz, MESA.rt + 6]);
}

// ── 남: 폐철도 트레슬과 터널 ─────────────────────────────────
function trestle(w, KEEP) {
  const z = TRESTLE_Z, H = (x) => w.h(x, z), rx = riverX(z);
  let xl = rx, xr = rx;
  while (H(xl) < DECK - 0.6 && xl > rx - 160) xl -= 1;
  while (H(xr) < DECK - 0.6 && xr < rx + 160) xr += 1;
  const half = 20;                               // 강 위 가운데 경간(폭 40m)은 교각 없이 철골 트러스
  // 상판·침목·레일
  w.box((xl + xr) / 2, DECK - 0.9, z, xr - xl + 10, 0.9, 4.6, WOOD2, { mat: "std:wood", tile: 3 });
  for (const s of [-0.75, 0.75]) w.box((xl + xr) / 2, DECK, z + s, xr - xl + 10, 0.16, 0.16, 0x3a3f47, { mat: "metal", col: false });
  // 나무 교각(15m 간격)
  const bents = [];
  for (let x = rx - half; x > xl + 5; x -= 15) bents.push(x);
  for (let x = rx + half; x < xr - 5; x += 15) bents.push(x);
  for (const x of bents) {
    const g = Math.max(H(x), -1.5), hgt = DECK - 0.9 - g, sp = 1.5 + hgt * 0.09;
    for (const s of [-1, 1]) beam(w, [x, g - 0.6, z + s * sp], [x, DECK - 0.9, z + s * 1.5], 0.6, WOOD2, { mat: "std" });
    for (let yy = g + 7; yy < DECK - 4; yy += 9) { const k = sp - (sp - 1.5) * ((yy - g) / hgt); beam(w, [x, yy, z - k - 0.4], [x, yy, z + k + 0.4], 0.36, WOOD2, { mat: "std", col: false }); beam(w, [x, yy, z - k], [x, Math.min(yy + 9, DECK - 1.2), z + k * 0.8], 0.24, WOOD, { mat: "std", col: false }); }
    KEEP.push([x, z, 5]);
  }
  // 가운데 경간: 아래로 처진 철골 트러스(하현 아치)
  for (const s of [-1.9, 1.9]) {
    const n = 6, P = (i) => { const t = i / n; return [rx - half + t * half * 2, DECK - 0.9 - 5.5 * Math.sin(Math.PI * t), z + s]; };
    for (let i = 0; i < n; i++) { beam(w, P(i), P(i + 1), 0.45, RUST, { col: i > 0 && i < n - 1 }); if (i) beam(w, P(i), [P(i)[0], DECK - 0.9, z + s], 0.28, RUST, { col: false }); }
  }
  w.gap("트레슬 가운데 경간", rx, (DECK - 7) / 2 + 1, z, 0, 36, DECK - 9, 350);
  { const bx = bents.filter((x) => x < rx).sort((a, b) => b - a); if (bx.length > 1) w.gap("트레슬 교각 사이", (bx[0] + bx[1]) / 2, Math.max(H((bx[0] + bx[1]) / 2), 0) + 12, z, 0, 12.6, 20, 500); }
  // 양쪽 터널 문(돌 테두리 + 어두운 안쪽)
  for (const [x, s] of [[xl, -1], [xr, 1]]) {
    w.box(x + s * 5, DECK - 0.6, z, 9, 6.4, 5.2, 0x17120e, { ao: false });
    for (const dz of [-3.5, 3.5]) w.box(x + s * 0.4, DECK - 2.4, z + dz, 2.2, 9.4, 1.8, 0xc9b79c, { mat: "std:brick", tile: 3 });
    w.box(x + s * 0.4, DECK + 6.4, z, 2.6, 2, 9.8, 0xae9c84, { mat: "std:brick", tile: 3 });
    KEEP.push([x, z, 9]);
  }
  // 임무 장치: 다리 위에 멈춰 선 화물 열차(기관차 + 광석 화차 4량) — 서쪽 교각 구간 위
  const F = frame(w, rx - half - 6, z, 0, DECK + 0.16);
  F.box(-5, 0.5, 0, 10, 3.0, 2.8, 0x2f6f5a, { mat: "paint" }); F.box(-8.2, 3.5, 0, 3.2, 1.5, 2.9, 0x2f6f5a, { mat: "paint", col: false }); F.box(-8.2, 5.0, 0, 3.8, 0.25, 3.2, 0x1e2a26, { mat: "paint", col: false });
  F.cyl(-2.4, 3.5, 0, 0.5, 1.5, 0x1e2a26, { mat: "paint", col: false }); F.box(-5, 0, 0, 10.6, 0.5, 2.2, 0x2c3138, { mat: "paint", col: false }); F.box(0.1, 1.8, 0, 0.1, 0.7, 1.4, WARM, { mat: "glow", col: false });
  for (let i = 0; i < 4; i++) { const u = -15.5 - i * 8.6; F.box(u, 0.5, 0, 7.6, 2.4, 2.7, i % 2 ? RUST : 0x6b4a3a, { mat: "std:corrug", tile: 3 }); F.box(u, 0, 0, 8, 0.5, 2.1, 0x2c3138, { mat: "paint", col: false }); F.cone(u, 2.6, 0, 1.5, 1.3, i % 2 ? 0x8d8378 : 0xb5673c, { mat: "std:rock", col: false, grad: [0.75, 1.05] }); }
  // 분지 바닥의 급수탑(트레슬 서쪽 기슭). 강 비행로에서 34m 떨어뜨리고 싸움터 원의 가장자리에 둔다
  { const uz = z + 10, ux = riverX(uz) - 34, uy = w.h(ux, uz); for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) beam(w, [ux + a * 2.6, uy - 0.5, uz + b * 2.6], [ux + a * 2, uy + 9, uz + b * 2], 0.34, WOOD2, { mat: "std" });
    w.cyl(ux, uy + 9, uz, 3.4, 5.4, RUST, { mat: "std:wood", tile: 2 }); w.cone(ux, uy + 14.4, uz, 4, 2.2, 0x5a3a2c, { mat: "std", col: false, grad: [0.8, 1.05] }); KEEP.push([ux, uz, 7]); }
  KEEP.push([ZONE.trestle[0], ZONE.trestle[1], 31]);
}

// ── 서: 절벽 마을 곁협곡 ─────────────────────────────────────
function village(w, KEEP) {
  const [cx, cz] = ZONE.village, H = (x, z) => w.h(x, z), fy = H(cx, cz);
  const ADOBE = [0xd9a676, 0xc98f62, 0xe6c79a], so = { mat: "std:concrete", tile: 5 };
  // 북벽에 층층이 붙은 흙벽돌 집(볕이 드는 남동향). 뒤로 갈수록 한 층씩 올라간다
  const rows = [[-8, 0, [[-366, 8, 5], [-356, 9, 4.4], [-345, 10, 5.2], [-334, 9, 4.6], [-324, 8, 5], [-314, 7, 4.2]]], [-2.5, 4.4, [[-361, 8, 4], [-350, 9, 4.4], [-339, 8, 3.8], [-328, 9, 4.2], [-318, 7, 3.8]]], [2.5, 8.4, [[-356, 8, 3.6], [-344, 9, 4], [-332, 8, 3.4]]]];
  let k = 0;
  for (const [z, up, list] of rows) for (const [x, wd, hh] of list) {
    k++;
    w.box(x, fy + up - 1.5, z, wd, hh + 1.5, 7, ADOBE[k % 3], so);
    w.box(x, fy + up + hh, z, wd + 0.5, 0.35, 7.4, 0xb98a5e, { ...so, col: false });
    w.box(x - wd * 0.2, fy + up, z - 3.52, 1.1, 2.1, 0.12, 0x2a1c14, { col: false, ao: false });
    if (k % 2) w.box(x + wd * 0.24, fy + up + hh * 0.5, z - 3.52, 0.9, 0.9, 0.12, 0x2a1c14, { col: false, ao: false });
    if (k % 3 === 0) for (const s of [-0.3, 0.3]) beam(w, [x + wd * 0.3 + s, fy + up - 0.2, z - 4.6], [x + wd * 0.3 + s, fy + up + hh + 1.2, z - 3.7], 0.1, WOOD2, { col: false, mat: "std" });
    for (let i = 0; i < 3; i++) w.pipe(x - wd * 0.3 + i * wd * 0.3, fy + up + hh - 0.5, z - 3.4, x - wd * 0.3 + i * wd * 0.3, fy + up + hh - 0.5, z - 4.3, 0.13, WOOD2, { col: false, mat: "std" });
  }
  // 임무 장치: 망루 겸 곡식 탑(마을 서쪽 끝) — 꼭대기에 봉화 화로
  { const tx = -378, tz = -13, ty = H(tx, tz) - 1; w.cyl(tx, ty, tz, 4.4, 17, 0xd9a676, { ...so, rt: 3.6 }); w.cyl(tx, ty + 17, tz, 4.1, 0.6, 0xb98a5e, { ...so, col: false });
    for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + 0.4; w.box(tx + Math.cos(a) * 3.3, ty + 17.6, tz + Math.sin(a) * 3.3, 1.2, 1.1, 1.2, 0xc98f62, { ...so, col: false, ry: -a * 57.3 }); }
    w.box(tx + 1.4, ty + 9, tz - 3.75, 0.9, 1.6, 0.12, WARM, { mat: "glow", col: false }); w.cone(tx, ty + 17.7, tz, 0.9, 1.9, 0xff8a2a, { mat: "glow", col: false });
    KEEP.push([tx, tz, 7]); }
  // 둥근 지하 예배소(키바)의 낮은 돌 테와 사다리 — 마을 앞 동쪽
  { const kx = -312, kz = -20, ky = H(kx, kz); w.cyl(kx, ky - 0.4, kz, 5, 1.2, 0xc9b48c, { ...so }); w.cyl(kx, ky + 0.8, kz, 1.2, 0.1, 0x2a1c14, { col: false, ao: false }); for (const s of [-0.35, 0.35]) beam(w, [kx + s, ky + 0.6, kz], [kx + s, ky + 4, kz + 0.9], 0.1, WOOD2, { col: false, mat: "std" }); KEEP.push([kx, kz, 7]); }
  // 서쪽 출구의 천연 돌다리(벼랑에서 벼랑으로) — 아래가 주 비행로
  {
    let best = SIDE[0], acc = 0;
    for (let i = 0; i < SIDE.length - 1; i++) { acc += Math.hypot(SIDE[i + 1][0] - SIDE[i][0], SIDE[i + 1][1] - SIDE[i][1]); if (acc >= SIDE_MID + 62) { best = [SIDE[i + 1], SIDE[i]]; break; } }
    const [[px, pz], [qx, qz]] = best, l = Math.hypot(px - qx, pz - qz), dx = (px - qx) / l, dz = (pz - qz) / l, y0 = H(px, pz);
    rockArch(w, px - dz * 22, pz + dx * 22, px + dz * 22, pz - dx * 22, y0 - 1, 37, 4.6, 0xc98a5a);
    w.gap("곁협곡 천연 돌다리", px, y0 + 14, pz, Math.atan2(dx, dz) * 57.3, 24, 24, 400);
    KEEP.push([px - dz * 22, pz + dx * 22, 9], [px + dz * 22, pz - dx * 22, 9]);
  }
  // 남쪽 벼랑 위의 쌍둥이 탑바위 — 고원에서 곁협곡 자리를 알려 주는 표지
  for (const [x, z, h, r] of [[-322, -100, 27, 4], [-306, -96, 20, 3.2]]) { hoodoo(w, x, z, h, r); KEEP.push([x, z, r + 3]); }
  // 분지와 통로 바닥은 비운다
  for (let i = 0, acc = 0; i < SIDE.length - 1 && acc < 330; i++) { acc += Math.hypot(SIDE[i + 1][0] - SIDE[i][0], SIDE[i + 1][1] - SIDE[i][1]); KEEP.push([SIDE[i][0], SIDE[i][1], 15]); }
  KEEP.push([cx, cz, 40]);
}

export function outer(w, K, KEEP) {
  pumpStation(w, KEEP);
  observatory(w, KEEP);
  trestle(w, KEEP);
  village(w, KEEP);
}
