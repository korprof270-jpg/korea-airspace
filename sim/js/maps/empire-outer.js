// 기계제국 수도 — V1.70 확장 구역 (맵 반경 230 → 310, 성벽 252 → 320)
//  옛 성벽을 헐고 바깥으로 밀어내 생긴 띠(폭 약 70 m)에 수도를 먹여 살리는 시설 넷을 둔다. 네 방사 대로가 그대로 각 구역으로 이어진다
//  남   열병 광장 — 남쪽 대로 끝. 성벽 위 거대 전광판(에이아의 눈) 아래 사열대와 도열한 기계 병사·보행 전차
//  동   조차장 — 용광로 구덩이에 광석을 대는 철도 야적장. 선로를 가로지르는 광석 하역 문형 크레인, 저장탑, 광석 열차
//  서   드론 부화장 — 적층 공장 옆. 포드 띠가 감긴 부화탑(122 m)과 발사 사일로 밭, 모선이 올라온 주 발사 사일로
//  북   냉각 운하 — 첨탑의 열을 식히는 동서 운하(깊이 6 m, 낮게 날 수 있는 선택 경로). 운하를 걸터앉은 양수장, 수문, 성벽 너머 냉각탑 둘
//  북동 모서리는 성벽 없이 트인 출정문(돌파 작전의 적 본진이 이 바깥에 선다) — 길만 내고 비워 둔다
//  비행 경계는 맵 반경 - 2(= 308). 드나드는 구조물은 그 안에, 성벽(320)과 냉각탑은 바깥 배경이다
//  w.rand 를 쓰지 않는다(안쪽 시가지의 무작위 배치가 달라지지 않게). 구조·좌표만 만들고 임무 로직은 없다
import { lane as guideLane } from "./lanes.js";
import { beam, octa, ring, lattice, monolith, plume, V3, DEG, BLK, BLK2, IRON, STEEL, GUN, RUST, ASH, RED, RED2, DRED, ORG, EMB, HAZ, OWALL, CANAL } from "./empire-kit.js";

// 구역 중심(작전 구역 목록 strikezones.js 와 같은 좌표) — 가운데 지름 60 m 는 열린 터
export const ZONE = { parade: [0, 266], rail: [270, 0], hatch: [-270, 0], canal: [0, -246] };

// 주 비행로 중심선 (폭 22 m): 바깥 순환로 + 네 방사 대로
export const LANES = {
  ring: [[-250, -260], [250, -260], [270, -240], [270, 244], [250, 268], [-250, 268], [-270, 244], [-270, -240], [-250, -260]],
  north: [[0, -125], [0, -244]],     // 첨탑 광장 → 냉각 운하
  south: [[0, 160], [0, 250]],       // 남쪽 아치 밖 → 열병 광장 (아치 안쪽 대로는 발이 길 가운데 서 있어 유도등을 깔지 않는다)
  east: [[40, 0], [250, 0]],         // 조립동 앞 → 조차장
  west: [[-40, 0], [-250, 0]],       // 적층 공장 앞 → 드론 부화장
};
const LANE = EMB;

// ── 작은 도구 ──
const flat = (w, x, z, sx, sz, color, o = {}) => w.box(x, o.y ?? 0.03, z, sx, 0.03, sz, color, { col: false, ao: false, ...o });
const deco = (w, x, y, z, sx, sy, sz, color, o = {}) => w.box(x, y, z, sx, sy, sz, color, { col: false, ...o });
const glow = (w, x, y, z, sx, sy, sz, color, o = {}) => w.box(x, y, z, sx, sy, sz, color, { mat: "glow", col: false, ...o });
const solid = (w, x, y, z, sx, sy, sz) => w.col.addBox(V3(x, y + sy / 2, z), V3(sx / 2, sy / 2, sz / 2));
const rng = (s) => () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
const PANEL = { mat: "std:panel", tile: 8 };
const PAVE = 0x1f2025, COOL = 0x06191e, TEAL = 0x1a6a78;

// ════ 남: 열병 광장 ════
function parade(w, K) {
  const [cx, cz] = ZONE.parade;
  flat(w, 0, 274, 216, 76, PAVE, { mat: "std:panel", tile: 8 });
  for (const [x, z, sx, sz] of [[0, 238, 60, 0.4], [0, 298, 60, 0.4], [-30, 268, 0.4, 60], [30, 268, 0.4, 60]]) glow(w, x, 0.05, z, sx, 0.04, sz, DRED, { ao: false });
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; glow(w, cx + Math.cos(a) * 12, 0.05, cz + Math.sin(a) * 12, 0.5, 0.04, 9.9, RED, { ry: -a / DEG, ao: false }); }
  // 거대 전광판(랜드마크): 남쪽 성벽 위로 솟은 기둥 둘 사이의 검은 판. 에이아의 눈은 켜진 채 가만히 있다(깜빡이지 않는다)
  const SZ = 313;
  for (const sx of [-52, 52]) {
    w.box(sx, 0, SZ, 9, 82, 7, BLK2, PANEL);
    glow(w, sx, 8, SZ - 3.6, 0.6, 66, 0.15, RED);
    deco(w, sx, 82, SZ, 10, 1.4, 8, IRON, { mat: "paint" });
    w.pipe(sx, 83, SZ, sx, 96, SZ, 0.4, GUN, { col: false });
    K.blink.add(sx, 96.6, SZ, RED, 0.7, sx > 0 ? 1 : 0);
  }
  w.box(0, 30, SZ, 96, 48, 3, BLK, PANEL);
  glow(w, 0, 33, SZ - 1.6, 90, 42, 0.15, 0x2a0508);
  ring(w, 0, 54, SZ - 1.9, 15, 0.9, RED, { mat: "glow", col: false, seg: 40 });
  ring(w, 0, 54, SZ - 1.9, 7, 0.6, RED2, { mat: "glow", col: false, seg: 28 });
  glow(w, 0, 46, SZ - 1.9, 1.8, 16, 0.2, EMB);
  for (const s of [-1, 1]) {
    glow(w, s * 22, 53.4, SZ - 1.9, 12, 1.2, 0.2, RED);
    for (let i = 0; i < 6; i++) glow(w, s * 35, 37 + i * 6, SZ - 1.9, 14 - (i % 3) * 3, 1.3, 0.2, DRED);
  }
  glow(w, 0, 76.4, SZ - 1.6, 96, 0.8, 0.2, RED);
  deco(w, 0, 30, SZ - 1.6, 96, 1.6, 0.4, HAZ, { mat: "std:hazard", tile: 2 });
  // 사열대(임무 장치): 3단 계단 위 연단과 등판, 양옆 깃발 기둥
  w.box(0, 0, 304, 46, 3, 13, IRON, PANEL); w.box(0, 3, 306, 32, 3, 9, BLK2, PANEL); w.box(0, 6, 307.5, 16, 3.4, 6, BLK, PANEL);
  for (const [y, sx, z] of [[3, 46, 297.4], [6, 32, 301.4], [9.4, 16, 304.4]]) glow(w, 0, y - 0.3, z, sx, 0.3, 0.15, RED);
  w.box(0, 9.4, 306.4, 3.2, 2.2, 1.4, GUN, { mat: "paint" });
  w.box(0, 9.4, 310, 9, 11, 1, BLK2, PANEL); glow(w, 0, 11, 309.4, 0.6, 8, 0.15, RED); glow(w, 0, 20.4, 310, 9.4, 0.5, 1.2, RED);
  for (const sx of [-21, 21]) {
    w.pipe(sx, 0, 306, sx, 38, 306, 0.45, GUN);
    deco(w, sx, 14, 306, 5, 22, 0.3, DRED, { mat: "paint" }); glow(w, sx, 28, 305.8, 2.2, 2.2, 0.1, RED, { ry: 0, rz: 45 });
    glow(w, sx, 38, 306, 1, 1, 1, RED);
  }
  // 도열한 기계 병사: 가운데 통로(대로)를 바라본다. 순환 비행로(z 257~279)는 비운다. 충돌은 대열마다 상자 하나
  for (const s of [-1, 1]) for (const [z0, rows] of [[284, 5], [240, 4]]) {
    for (let i = 0; i < 12; i++) for (let j = 0; j < rows; j++) {
      const x = s * (38 + i * 4.6), z = z0 + j * 4.2;
      deco(w, x, 0, z, 1.3, 3.4, 1.1, (i + j) % 5 ? BLK2 : IRON, { ao: false, mat: "paint" });
      glow(w, x - s * 0.68, 2.8, z, 0.08, 0.26, 0.8, RED);
    }
    solid(w, s * (38 + 5.5 * 4.6), 0, z0 + (rows - 1) * 2.1, 53, 3.4, (rows - 1) * 4.2 + 1.4);
  }
  // 보행 전차 넷(가장자리 엄폐물)
  for (const [x, z] of [[-106, 246], [106, 246], [-106, 294], [106, 294]]) {
    const s = Math.sign(x);
    for (const dx of [-2.6, 2.6]) for (const dz of [-3.2, 3.2]) deco(w, x + dx, 0, z + dz, 1.3, 4, 1.3, IRON, { mat: "paint" });
    deco(w, x, 4, z, 7.4, 3, 9.6, BLK2, PANEL); deco(w, x, 7, z, 4.4, 2.2, 5, BLK, { mat: "paint" });
    w.pipe(x, 8, z, x - s * 7.5, 8.6, z, 0.4, GUN, { col: false });
    glow(w, x - s * 3.72, 5.2, z, 0.1, 0.5, 5, RED);
    solid(w, x, 0, z, 7.4, 9.2, 9.6);
  }
  // 들머리 오벨리스크 둘(대로 양옆, 눈 띠)
  const r = rng(11);
  for (const sx of [-34, 34]) monolith(w, K, sx, 230, 9, 9, 58, { r, tier: false, eye: true });
  w.pool(cx, 0.05, cz, 46, RED, 0.16);
}

// ════ 동: 조차장 ════
const TRACKS = [251.5, 256.5, 286, 292, 303];
function train(w, x, z0, n, kind, dir = 1) {
  // 기관차(머리) + 화차 n 량. z0 에서 dir 방향으로 늘어선다. 충돌은 열차 전체에 상자 하나
  const L = 13 + n * 10.4, zc = z0 + dir * L / 2;
  deco(w, x, 0.5, z0 + dir * 6, 3.2, 3.8, 12, BLK, PANEL); deco(w, x, 4.3, z0 + dir * 8.5, 2.8, 1.5, 5, IRON, { mat: "paint" });
  glow(w, x, 2.6, z0 - dir * 0.06, 2.2, 0.4, 0.1, RED); glow(w, x + 1.64, 1.4, z0 + dir * 6, 0.1, 0.35, 11, RED); glow(w, x - 1.64, 1.4, z0 + dir * 6, 0.1, 0.35, 11, RED);
  for (let i = 0; i < n; i++) {
    const z = z0 + dir * (13 + i * 10.4 + 4.8);
    if (kind === "tank") { w.pipe(x, 2.4, z - 4.4, x, 2.4, z + 4.4, 1.5, i % 2 ? GUN : STEEL, { col: false }); deco(w, x, 0.5, z, 2.6, 0.7, 9.4, IRON, { mat: "paint" }); }
    else {
      deco(w, x, 0.5, z, 3, 2.6, 9.4, i % 3 ? RUST : IRON, { mat: "std:corrug", tile: 2 });
      if (kind === "hot") glow(w, x, 3.1, z, 2.2, 0.5, 8.4, 0x9a3a10); else deco(w, x, 3.1, z, 2.4, 0.9, 8.6, 0x3a2c26, { ao: false });
    }
  }
  solid(w, x, 0, zc, 3.2, kind === "tank" ? 4 : 4.2, L);
}
function railyard(w, K) {
  flat(w, 279, 0, 70, 392, 0x26262a, { mat: "std:panel", tile: 8 });
  // 선로 다섯 가닥(남북). 순환 비행로(x 259~281)에는 선로를 두지 않는다
  for (const x of TRACKS) {
    for (const s of [-0.75, 0.75]) deco(w, x + s, 0.05, 0, 0.22, 0.24, 372, STEEL, { mat: "paint", ao: false });
    for (let z = -184; z <= 184; z += 8) flat(w, x, z, 2.8, 0.7, 0x3a2a22, { y: 0.045 });
    for (const z of [-188, 188]) { w.box(x, 0, z, 2.6, 1.6, 1.2, HAZ, { mat: "std:hazard", tile: 2 }); glow(w, x, 1.7, z, 0.5, 0.5, 0.5, RED); }
  }
  // 열차: 구역 가운데(|z| < 36)는 비운다
  train(w, 251.5, -52, 10, "ore", -1); train(w, 256.5, 58, 6, "ore", 1);
  train(w, 286, -58, 8, "tank", -1); train(w, 303, -44, 9, "ore", -1);
  train(w, 292, 44, 10, "hot", 1);                                   // 광석 열차(임무 장치): 달궈진 소결광을 실은 긴 열차가 하역 크레인 아래 서 있다
  // 광석 하역 문형 크레인(랜드마크): 선로와 순환 비행로를 가로지른다. 다리 사이 폭 46 m, 거더 아래 46 m
  const GZ = 92, X0 = 244.5, X1 = 299.5, GY = 46;
  for (const x of [X0, X1]) {
    for (const dz of [-5, 5]) w.box(x, 0, GZ + dz, 2.6, GY, 2.6, IRON, { mat: "paint" });
    for (let y = 9; y < GY; y += 9) deco(w, x, y, GZ, 1.2, 1, 10, STEEL, { mat: "paint" });
    glow(w, x + (x < 270 ? 1.4 : -1.4), 4, GZ, 0.12, GY - 8, 0.6, RED);
  }
  w.box(272, GY, GZ, 66, 5, 8, IRON, PANEL);
  deco(w, 272, GY + 5, GZ, 66, 0.5, 8.4, HAZ, { mat: "std:hazard", tile: 2 });
  for (const dz of [-3.6, 3.6]) glow(w, 272, GY - 0.3, GZ + dz, 62, 0.3, 0.3, RED);
  w.box(250, GY + 5.5, GZ, 11, 7, 9, BLK2, PANEL); glow(w, 250, GY + 9, GZ - 4.6, 8, 1, 0.1, ORG);
  // 트롤리와 집게(광석 열차 위)
  w.box(292, GY - 5, GZ, 7, 5, 7, STEEL, { mat: "paint" });
  for (const d of [-2, 2]) w.pipe(292 + d, GY - 5, GZ, 292 + d, 17, GZ, 0.14, BLK, { col: false });
  w.box(292, 14, GZ, 6.4, 3, 5, BLK2, { mat: "paint" });
  for (const s of [-1, 1]) deco(w, 292 + s * 2.4, 9.6, GZ, 1, 5, 5, IRON, { mat: "paint", rz: s * 22 });
  K.blink.add(X0, GY + 13.4, GZ, RED, 0.6, 0); K.blink.add(X1, GY + 6.4, GZ, RED, 0.6, 1);
  w.gap("하역 크레인 아래", 270, 22, GZ, 0, 40, 40, 300);
  // 광석 저장탑 셋과 용광로 구덩이로 가는 경사 컨베이어
  for (const [i, z] of [128, 144, 160].entries()) {
    w.cyl(302.5, 0, z, 7, 58, i % 2 ? BLK2 : BLK, PANEL);
    w.cyl(302.5, 58, z, 7.4, 1.2, IRON, { mat: "paint", col: false });
    for (const y of [20, 40]) w.cyl(302.5, y, z, 7.12, 0.9, RED, { mat: "glow", col: false });
  }
  w.box(302.5, 59.2, 144, 6, 4, 44, IRON, PANEL); glow(w, 299.4, 60.6, 144, 0.1, 0.8, 40, ORG);
  K.blink.add(302.5, 64.2, 144, RED, 0.7, 0);
  beam(w, [X1, GY + 4, GZ + 6], [302, 60, 124], 2.4, STEEL);                       // 크레인 → 저장탑 꼭대기
  const A = [296, 56, 136], B = [222, 15, 94], P = (u) => [A[0] + (B[0] - A[0]) * u, A[1] + (B[1] - A[1]) * u, A[2] + (B[2] - A[2]) * u];
  beam(w, A, B, 3, IRON); beam(w, [A[0], A[1] + 1.7, A[2]], [B[0], B[1] + 1.7, B[2]], 0.5, RED, { mat: "glow", col: false });
  for (const u of [0.69]) { const p = P(u); lattice(w, p[0], 0, p[2], 2, p[1] - 1.4, Math.max(2, Math.round(p[1] / 9)), IRON, { color2: STEEL, t: 0.5, open: "z" }); }
  w.box(B[0] - 3, 0, B[2] - 2, 9, 19, 9, BLK2, PANEL); glow(w, B[0] - 3, 14, B[2] - 2, 9.2, 0.9, 9.2, ORG);
  w.gap("경사 컨베이어 아래", 270, 20, 121, 0, 22, 34, 300);
  // 기관고(남쪽 끝, 동쪽 선로 셋)와 신호소, 신호 문형대
  w.box(296, 0, 180, 24, 14, 30, BLK2, PANEL); deco(w, 296, 14, 180, 25, 1, 31, IRON, { mat: "paint" });
  for (const x of [288, 296, 304]) { deco(w, x, 0, 164.9, 5, 8, 0.3, 0x08080a); glow(w, x, 8.4, 164.8, 5, 0.4, 0.2, RED); }
  w.box(297.5, 0, -24, 3.6, 20, 6, BLK, PANEL); w.box(297.5, 20, -24, 8, 5, 10, BLK2, PANEL); glow(w, 297.5, 21.6, -24, 8.2, 1.6, 10.2, 0xc8501c); deco(w, 297.5, 25, -24, 9, 0.8, 11, IRON, { mat: "paint" });
  K.blink.add(297.5, 27, -24, RED, 0.5, 1);
  for (const x of [282.3, 308.5]) w.box(x, 0, -150, 1.4, 20, 1.4, IRON, { mat: "paint" });
  w.box(295.4, 20, -150, 27.6, 1.6, 1.6, IRON, { mat: "paint" });
  for (const x of TRACKS.slice(2)) { deco(w, x, 17, -150, 1.2, 3, 0.8, BLK, { mat: "paint" }); glow(w, x, 18.6, -150.5, 0.7, 0.7, 0.2, x === 292 ? EMB : RED); }
  // 야적 더미(가장자리): 광석과 코크스
  for (const [x, z, R, h, c] of [[252.5, 160, 6.5, 6, 0x3a2c26], [252.5, 178, 6.5, 7, 0x2a2624], [300, -176, 8, 7, 0x3a2c26], [252.5, -184, 6, 5.5, 0x2a2624]]) w.cone(x, 0, z, R, h, c, { mat: "std", grad: [0.7, 1.05] });
  w.pool(270, 0.05, 0, 44, ORG, 0.12);
}

// ════ 서: 드론 부화장 ════
function droneAt(w, x, y, z, s = 1, ry = 0) {
  deco(w, x, y, z, 3 * s, 1 * s, 3 * s, BLK2, { mat: "paint", ry });
  for (const a of [45, 135]) deco(w, x, y + 0.3 * s, z, 7 * s, 0.3 * s, 0.6 * s, IRON, { mat: "paint", ry: ry + a });
  glow(w, x, y + 1 * s, z, 1 * s, 0.4 * s, 1 * s, RED);
}
function silo(w, x, z, R, open, lift = 0) {
  octa(w, x, 0, z, R, 3.2, IRON, { mat: "std:panel" });
  ring(w, x, 3.3, z, R * 0.8, 0.22, ORG, { pitch: 90, seg: 24, mat: "glow", col: false });
  if (!open) { deco(w, x, 3.2, z, R * 1.3, 0.5, R * 1.3, BLK2, { mat: "std:hazard", tile: 3 }); return; }
  octa(w, x, 3.2, z, R * 0.78, 0.12, 0x050506, { mat: "paint", col: false });
  for (const s of [-1, 1]) deco(w, x, 3.2, z + s * R * 1.02, R * 1.3, 0.5, R * 0.5, BLK2, { mat: "std:hazard", tile: 3 });
  if (lift) { w.cyl(x, 3.2, z, 1.1, lift, GUN, { mat: "paint" }); w.cyl(x, 3.2 + lift, z, 3.4, 0.5, STEEL, { mat: "paint" }); droneAt(w, x, 3.7 + lift, z, 1, 20); }
}
function hatchery(w, K) {
  flat(w, -279, 0, 70, 244, PAVE, { mat: "std:panel", tile: 8 });
  // 부화탑(랜드마크): 팔각 탑에 주황 포드 띠, 세 층의 발사 팔, 왕관 고리와 돛대(122 m)
  const tx = -292, tz = -66;
  octa(w, tx, 0, tz, 12.8, 8, IRON, { mat: "std:panel" });
  octa(w, tx, 8, tz, 11, 90, BLK, { mat: "std:panel" });
  for (let y = 16; y < 94; y += 6) octa(w, tx, y, tz, 11.22, y % 12 === 4 ? 2.4 : 1.2, y % 12 === 4 ? ORG : 0x9a4a12, { mat: "glow", col: false });
  octa(w, tx, 98, tz, 14, 3, IRON, { mat: "paint" });
  ring(w, tx, 106, tz, 10, 0.5, GUN, { pitch: 90, seg: 36, col: false }); ring(w, tx, 106.5, tz, 10, 0.2, ORG, { pitch: 90, seg: 36, mat: "glow", col: false });
  w.pipe(tx, 101, tz, tx, 122, tz, 0.6, GUN, { col: false }); K.blink.add(tx, 122.6, tz, RED, 0.9, 0);
  [34, 58, 82].forEach((y, k) => {
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + k * 0.785 + 0.39, c = Math.cos(a), s = Math.sin(a);
      if (tx + c * 24 < -306) continue;                               // 경계 밖으로 나가는 팔은 달지 않는다
      beam(w, [tx + c * 10, y, tz + s * 10], [tx + c * 21, y, tz + s * 21], 1.1, IRON);
      w.box(tx + c * 23.5, y - 0.3, tz + s * 23.5, 6, 0.7, 6, STEEL, { mat: "paint", ry: -a / DEG });
      glow(w, tx + c * 23.5, y + 0.4, tz + s * 23.5, 6.2, 0.12, 0.3, ORG, { ry: -a / DEG + 90 });
      if ((i + k) % 2 === 0) droneAt(w, tx + c * 23.5, y + 0.4, tz + s * 23.5, 1, a / DEG);
    }
  });
  // 발사 사일로 밭: 두 줄(x -248 / -292) 사이로 순환 비행로가 지난다
  silo(w, -248, 44, 9, true, 4); silo(w, -248, 72, 9, false); silo(w, -248, 100, 9, true, 0);
  silo(w, -292, 102, 9, false); silo(w, -248, -44, 9, false); silo(w, -248, -72, 9, true, 7); silo(w, -248, -100, 9, false);
  silo(w, -294, -108, 8, true, 0);
  // 주 발사 사일로(임무 장치): 큰 뚜껑이 열리고 모선 드론이 받침 팔에 얹혀 올라와 있다. 옆에 정비 철탑
  const mx = -295, mz = 56;
  silo(w, mx, mz, 13, true, 0);
  w.cyl(mx, 3.2, mz, 2, 5, GUN, { mat: "paint" });
  w.box(mx, 8.2, mz, 13, 3.6, 13, BLK, { mat: "std:panel", ry: 45 });
  w.box(mx, 11.8, mz, 6, 1.6, 6, BLK2, { mat: "paint", ry: 45, col: false });
  for (let i = 0; i < 4; i++) { const a = i * 1.5708, c = Math.cos(a), s = Math.sin(a); deco(w, mx + c * 8, 9.4, mz + s * 8, 5, 0.9, 1.4, IRON, { mat: "paint", ry: -a / DEG }); w.cyl(mx + c * 10, 9, mz + s * 10, 2.8, 1.2, BLK2, { mat: "paint" }); w.cyl(mx + c * 10, 10.2, mz + s * 10, 2.2, 0.12, RED, { mat: "glow", col: false }); }
  glow(w, mx + 4.7, 9.6, mz + 4.7, 2.6, 0.9, 0.2, RED, { ry: -45 }); glow(w, mx, 13.4, mz, 2, 0.4, 2, RED, { ry: 45 });
  lattice(w, -302, 0, 80, 2.2, 44, 5, IRON, { color2: STEEL, t: 0.5, open: "x" });
  beam(w, [-302, 40, 80], [mx, 22, mz + 8], 0.7, STEEL, { col: false }); w.pipe(mx, 22, mz + 8, mx, 13.4, mz + 4, 0.2, BLK, { col: false });
  K.blink.add(-302, 45.6, 80, RED, 0.6, 1);
  // 부화 포드 선반(서쪽 가장자리 엄폐물): 3단 선반에 주황 포드
  w.box(-305, 0, 0, 3.4, 12, 62, BLK2, PANEL);
  for (let y = 2; y < 11; y += 3.6) for (let z = -28; z <= 28; z += 4) glow(w, -303.1, y, z, 0.5, 1.6, 1.8, (z / 4 + y) & 1 ? ORG : 0x9a4a12);
  // 바닥 도관: 부화탑에서 사일로 줄로
  for (const x of [-248, -292]) glow(w, x, 0.05, 0, 0.6, 0.04, 220, 0x9a4a12, { ao: false });
  glow(w, -270, 0.05, -112, 44.6, 0.04, 0.6, 0x9a4a12, { ao: false });
  w.pool(-270, 0.05, 0, 44, ORG, 0.14);
}

// ════ 북: 냉각 운하 ════
function canal(w, K) {
  const { z: Z, hw, x0, x1, d } = CANAL, L = x1 - x0;
  // 냉각수(어두운 청록빛, 움직이지 않는다)와 양쪽 둑 턱
  glow(w, 0, -d + 0.08, Z, L + 14, 0.1, hw * 2 + 2, COOL, { ao: false });
  for (const dz of [-6, 0, 6]) glow(w, 0, -d + 0.2, Z + dz, L - 10, 0.04, 0.35, 0x0e3a44, { ao: false });   // 흐름 줄무늬(고정)
  for (const z of [Z - hw - 3.6, Z + hw + 3.6]) {
    w.box(0, 0, z, L + 24, 0.9, 1, IRON, { mat: "paint" });
    for (let x = x0; x <= x1; x += 26.75) glow(w, x, 0.9, z, 0.5, 0.4, 0.5, TEAL);
  }
  flat(w, 0, -246, 76, 44, PAVE, { mat: "std:panel", tile: 8 });
  for (const [x, z, sx, sz] of [[0, -224.4, 60, 0.4], [-30, -246, 0.4, 44], [30, -246, 0.4, 44]]) glow(w, x, 0.05, z, sx, 0.04, sz, TEAL, { ao: false });
  // 양수장: 다리 넷으로 운하를 걸터앉은 건물. 아래로 운하를 따라 지나갈 수 있다(물 위 14 m). 송수관 둘은 순환 비행로 위(높이 16 m)를 넘어 땅속으로
  const px = -98;
  for (const dx of [-15, 15]) for (const z of [Z - hw - 4.6, Z + hw + 4.6]) w.box(px + dx, 0, z, 4, 9, 3, IRON, { mat: "paint" });
  w.box(px, 9, Z, 36, 14, 34, BLK2, PANEL);
  glow(w, px, 18, Z, 36.3, 1.2, 34.3, TEAL); deco(w, px, 23, Z, 37, 1, 35, IRON, { mat: "paint" });
  for (const dx of [-9, 9]) { w.cyl(px + dx, 23, Z - 6, 4.5, 7, GUN, { mat: "metal" }); w.cyl(px + dx, 23, Z + 8, 2, 12, BLK, { mat: "paint" }); }
  for (const dx of [-8, 8]) {
    w.pipe(px + dx, 16, Z + 17, px + dx, 16, -243, 1.6, GUN);
    w.pipe(px + dx, 16, -243, px + dx, 0, -243, 1.6, GUN);
    for (const z of [-262, -250]) w.box(px + dx, 14.3, z, 3.4, 3.4, 0.8, TEAL, { mat: "glow", col: false });
    w.box(px + dx, 0, -243, 5, 1.4, 5, IRON, { mat: "paint", col: false });
  }
  K.blink.add(px - 9, 35.6, Z + 8, RED, 0.5, 0);
  w.gap("양수장 아래", px, 1.5, Z, 90, 22, 13, 400); w.gap("송수관 아래", px, 7, -258, 90, 22, 12, 250);
  // 수문(임무 장치): 둑 위 탑 둘과 권양기 보, 반쯤 들어 올린 문짝(아래 12 m 가 비어 있다)
  const gx = 96;
  for (const z of [Z - hw - 4.6, Z + hw + 4.6]) { w.box(gx, 0, z, 6, 26, 3.2, BLK, PANEL); glow(w, gx - 3.1, 6, z, 0.12, 16, 0.6, TEAL); }
  w.box(gx, 22, Z, 5, 5, hw * 2 + 6, IRON, PANEL); deco(w, gx, 27, Z, 5.6, 0.5, hw * 2 + 12.6, HAZ, { mat: "std:hazard", tile: 2 });
  w.box(gx, 6, Z, 2.4, 14, hw * 2 + 5, RUST, { mat: "std:corrug", tile: 3 }); deco(w, gx, 6, Z, 2.6, 1.2, hw * 2 + 5, HAZ, { mat: "std:hazard", tile: 2 });
  for (const dz of [-6, 6]) { w.pipe(gx, 20, Z + dz, gx, 22, Z + dz, 0.25, BLK, { col: false }); ring(w, gx, 28.6, Z + dz, 2.2, 0.35, GUN, { yaw: 90, seg: 16, col: false }); }
  K.blink.add(gx, 27.6, Z - hw - 4.6, RED, 0.5, 1); K.blink.add(gx, 27.6, Z + hw + 4.6, RED, 0.5, 0);
  w.gap("수문 아래", gx, 0, Z, 90, 22, 11, 400);
  // 밸브실 둘(광장 가장자리 엄폐물)
  for (const s of [-1, 1]) {
    w.box(s * 46, 0, -238, 12, 6, 9, BLK2, PANEL); glow(w, s * 46, 4, -233.4, 8, 0.6, 0.15, TEAL);
  }
  // 냉각탑 둘(랜드마크, 성벽 너머): 허리가 잘록한 탑과 천천히 오르는 김
  for (const x of [-72, 72]) {
    w.cyl(x, 0, -362, 27, 52, 0x34353b, { mat: "std:panel", rt: 17, tile: 8 });
    w.cyl(x, 52, -362, 17, 36, 0x3b3c42, { mat: "std:panel", rt: 20, tile: 8 });
    w.cyl(x, 51.4, -362, 17.3, 1.4, RED, { mat: "glow", col: false });
    w.cyl(x, 87, -362, 19.4, 0.8, ORG, { mat: "glow", col: false });
    plume(w, x, 92, -362, 17, 150, 4, 0x4a3630);
  }
  w.pool(0, 0.05, -246, 36, 0x30a0b0, 0.12);
}

// ════ 모서리·변의 채움 탑과 북동 출정문 ════
function rim(w, K) {
  const r = rng(29);
  // 모서리 큰 탑(순환 비행로 바깥쪽)과 성벽에 붙은 탑들 — 조차장·부화장·광장 사이의 띠를 가른다
  for (const [x, z, sx, sz, h] of [
    [-297, -297, 20, 20, 112], [-297, 297, 20, 20, 96], [297, 297, 20, 20, 104],
    [-150, 302, 16, 12, 62], [-212, 300, 14, 14, 78], [150, 302, 16, 12, 70], [212, 300, 14, 14, 54],
    [-301, 150, 12, 16, 66], [-300, 212, 14, 14, 84], [-301, -160, 12, 16, 74], [-300, -220, 14, 14, 58],
    [301, 232, 12, 16, 72], [301, -206, 12, 14, 60],
  ]) monolith(w, K, x, z, sx, sz, h, { r });
  // 출정문 길: 옛 모서리에서 문탑 사이로 뻗는 넓은 길(바닥 표시만)
  flat(w, 285, -285, 26, 150, 0x1a1b20, { ry: -45, y: 0.035 });
  for (let k = -5; k <= 5; k++) { const d = k * 13; for (const s of [-1, 1]) glow(w, 285 + d * 0.7071 + s * 8.6, 0.06, -285 - d * 0.7071 + s * 8.6, 0.5, 0.04, 5, k & 1 ? RED : HAZ, { ry: -45, ao: false }); }
  void OWALL;
}

export function outer(w, K) {
  parade(w, K); railyard(w, K); hatchery(w, K); canal(w, K); rim(w, K);
  for (const k in LANES) guideLane(w, LANES[k], { color: LANE });
}
