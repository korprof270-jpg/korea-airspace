// 제국 코어 저장고 — V1.71 확장 구역 (맵 반경 240 → 320)
//  팔각 성벽 밖의 검은 황무지를 실제로 날 수 있는 땅으로 만든다. 평지였던 바닥에 높낮이를 주고(vault-kit.js 의 height), 네 모서리에 저장고를 먹여 살리는 시설 넷을 둔다
//  북동 추락 지대   — 대장 드론이 뜨는 모서리. 지름 60 m 운석공과 작은 구덩이들, 성벽을 넘지 못하고 떨어진 순찰함 잔해(꼬리날개 30 m)와 아직 빛나는 함선 코어
//  남동 코어 수송역 — 착륙장 바깥. 빼앗은 코어를 수도로 실어 보내는 화물 선로 둘, 승강장, 선로를 걸터앉은 하역 갠트리, 관제탑(52 m), 양 끝의 슬래그 더미
//  남서 폐액 처리장 — 냉각탑·적치장 바깥. 폐액 수로(깊이 4.5 m, 낮게 날 수 있는 선택 경로)와 방류 수문, 양수장, 배기 굴뚝(50 m), 폐액 못 셋
//  북서 중계 능선   — 배전 구역 바깥. 높이 15 m 능선의 봉우리 셋에 선 중계 철탑(44 m)과 송전선, 능선 앞 변전 마당과 중계 접시
//  동서남북 띠      — 대로가 끝나는 곳의 전방 방어선: 흙 둑과 벙커 둘, 대전차 장애물 줄
//  주 비행로(폭 22 m): 네 구역을 잇는 바깥 순환로 + 성문에서 나가는 대로 넷 + 모서리 탑 밖에서 구역으로 가는 대각로 넷
//  비행 경계는 맵 반경 - 2(= 318). 구역 국소 좌표는 (u: 성벽과 나란한 접선, v: 바깥쪽). w.rand 는 쓰지 않는다(안쪽 배치가 달라지지 않게). 모양만 만들고 임무 로직은 없다
import * as THREE from "../../vendor/three.module.min.js";
import { lane as guideLane } from "./lanes.js";
import {
  frame, beam, octa, ring, ball, lattice, duct, hash, DEG, OUT, GRID, heightGrid, octD,
  BLK, BLK2, IRON, STEEL, GUN, RUST, RED, RED2, HAZ, CYA, CYA2, CYA3,
} from "./vault-kit.js";

// 구역 중심(작전 구역 목록 strikezones.js 와 같은 좌표) — 가운데 지름 60 m 는 열린 터
export const ZONE = { crash: [250, -250], terminal: [250, 250], sump: [-250, 250], relay: [-250, -250] };

// 주 비행로 중심선
export const LANES = {
  loop: [[0, -282], [140, -282], [250, -250], [282, -140], [282, 0], [282, 140], [250, 250], [140, 282], [0, 282], [-140, 282], [-250, 250], [-282, 140], [-282, 0], [-282, -140], [-250, -250], [-140, -282], [0, -282]],
  north: [[0, -218], [0, -282]], south: [[0, 218], [0, 282]], east: [[218, 0], [282, 0]], west: [[-218, 0], [-282, 0]],
  ne: [[166, -166], [250, -250]], se: [[166, 166], [250, 250]], sw: [[-166, 166], [-250, 250]], nw: [[-166, -166], [-250, -250]],
};
const SEGS = [];
for (const k in LANES) for (let i = 0; i < LANES[k].length - 1; i++) SEGS.push([LANES[k][i], LANES[k][i + 1]]);
const segDist = (x, z, [a, b]) => { const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz))); return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t); };
// 바위 같은 흩뿌림 소품이 피해야 하는 곳: 새 구역, 방어선, 주 비행로
export function outerKeep(x, z, m = 0) {
  for (const k in OUT) if (Math.hypot(x - OUT[k][0], z - OUT[k][1]) < 92 + m) return true;
  const ax = Math.abs(x), az = Math.abs(z), far = Math.max(ax, az);
  if (far > 289 - m && far < 314 + m && Math.min(ax, az) < 124) return true;
  for (const s of SEGS) if (segDist(x, z, s) < 14 + m) return true;
  return false;
}

const P8 = { mat: "std:panel", tile: 8 }, P4 = { mat: "std:panel", tile: 4 }, GL = { mat: "glow", col: false }, NC = { mat: "paint", col: false }, CON = { mat: "std:concrete" };
const LAMP = 0x9aefff, SLUDGE = 0x0f5a6c;

// 작업등 기둥: 꺼지지 않는 등 하나와 바닥의 빛 웅덩이
function mast(w, x, z, h = 10, color = LAMP, k = 0.36) {
  const y = w.h(x, z);
  w.box(x, y, z, 0.32, h, 0.32, 0x2c3138, { mat: "paint", col: false, ao: false });
  w.box(x, y, z, 0.9, 0.5, 0.9, IRON, NC);
  w.box(x, y + h, z, 1.7, 0.26, 0.7, color, GL);
  w.pool(x, y + 0.05, z, h * 1.8, color, k);
}
// 코어 통: 포금 통에 청록 띠
function canister(w, x, y, z, r = 1.5, h = 3.8) {
  octa(w, x, y, z, r, h, GUN, { mat: "metal", col: false });
  octa(w, x, y + h * 0.4, z, r * 1.04, h * 0.2, CYA, { mat: "glow", col: false });
  octa(w, x, y + h, z, r * 0.7, 0.3, IRON, { col: false });
}

// ── 성 밖 바닥: 높이 격자(4 m 칸)를 그대로 메시로. 성벽 안쪽 칸은 빼고, 격자 밖은 지평선까지 평평한 판 넷 ──
export function wasteland(w) {
  const { n, cell, half } = GRID, D = heightGrid(), row = n + 1, FAR = 2600;
  const pos = [], uv = [], col = [], idx = [], c = new THREE.Color(), inner = new Uint8Array(row * row);
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
    const x = -half + i * cell, z = -half + j * cell, q = j * row + i, h = D[q];
    inner[q] = octD(x, z) < 201 ? 1 : 0;
    pos.push(x, inner[q] ? -0.15 : h, z); uv.push(x / 16, z / 16);
    // 높은 곳은 조금 밝게, 구덩이 바닥은 어둡게 — 밤에도 높낮이가 읽히도록
    const k = 0.9 + (hash(i >> 1, j >> 1) - 0.5) * 0.14 + Math.max(-0.34, Math.min(0.9, h * 0.065));
    c.set(0x2b3039).multiplyScalar(k); col.push(c.r, c.g, c.b);
  }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const a = j * row + i, b = a + 1, d = a + row, e = d + 1;
    if (inner[a] && inner[b] && inner[d] && inner[e]) continue;
    idx.push(a, d, b, b, d, e);
  }
  c.set(0x24282f);
  for (const [x0, x1, z0, z1] of [[-FAR, FAR, -FAR, -half], [-FAR, FAR, half, FAR], [-FAR, -half, -half, half], [half, FAR, -half, half]]) {
    const q = pos.length / 3;
    for (const [x, z] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) { pos.push(x, 0, z); uv.push(x / 16, z / 16); col.push(c.r, c.g, c.b); }
    idx.push(q, q + 2, q + 1, q + 1, q + 2, q + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, w.material("std:dirt")); m.receiveShadow = true; m.frustumCulled = false;
  w.scene.add(m); w.disposables.push(g, m.material);
}

// ── 북동 추락 지대: 운석공 바깥 가장자리에 누운 순찰함 잔해. 임무 장치 = 운석공 가장자리에 떨어져 나온 함선 코어 ──
function crash(w, K) {
  const F = frame(w, OUT.ne[0], OUT.ne[1], 90 - OUT.ne[2]), g = F.h;
  const y0 = g(0, 50) - 2.5, T = { rz: 6, rx: -8 };
  // 선체: 뱃머리(-u)는 땅에 박히고 꼬리(+u)가 들렸다. 밤에도 윤곽이 읽히도록 모서리마다 꺼지지 않는 비상등 줄
  F.box(0, y0, 50, 68, 11, 16, BLK, { ...P8, ...T });
  F.box(7, y0 + 10.4, 51, 36, 5, 9.5, BLK2, { ...P8, ...T });
  for (const [dy, v] of [[5.4, 41.5], [10.6, 42.4]]) F.box(-4, y0 + dy, v, 56, 0.6, 0.6, dy > 6 ? RED : RED2, { ...GL, rz: 6 });
  F.box(-4, y0 + 11.6, 58.4, 56, 0.6, 0.6, RED2, { ...GL, rz: 6 });
  F.box(14, y0 + 15.8, 46.2, 24, 0.7, 0.5, CYA2, { ...GL, rz: 6 });
  for (const u of [-22, -8, 6]) F.box(u, y0 + 6.6, 41.7, 3.4, 1.6, 0.4, CYA3, { ...GL, rz: 6 });
  // 꼬리날개: 멀리서 보이는 표지. 꼭대기에 꺼지지 않는 붉은 등
  F.box(24, y0 + 10, 50, 14, 30, 1.8, BLK2, { ...P8, rz: -14, rx: -8 });
  for (const du of [-6.6, 6.6]) F.box(24 + du + 3.2, y0 + 12, 49.3, 0.6, 26, 2.1, RED, { ...GL, rz: -14, rx: -8 });
  F.box(31.6, y0 + 40, 45.4, 2.2, 2.2, 2.2, RED, GL);
  // 꺼진 엔진 셋
  for (const dv of [-5, 0, 5]) {
    F.box(36, y0 + 6.4, 50 + dv, 8, 4, 4, GUN, { mat: "metal", rz: 6 });
    F.box(40.1, y0 + 7.4, 50 + dv, 0.3, 2.8, 2.8, CYA3, { ...GL, rz: 6 });
  }
  w.pool(F.X(-6, 36), g(-6, 36) + 0.05, F.Z(-6, 36), 26, RED, 0.22);
  w.pool(F.X(26, 38), g(26, 38) + 0.05, F.Z(26, 38), 20, LAMP, 0.2);
  // 부러져 나간 뱃머리
  F.box(-46, g(-46, 40) - 1.6, 40, 16, 8, 11, BLK, { ...P8, ry: 24, rz: -12, rx: 10 });
  F.box(-46, g(-46, 40) + 5.6, 36.6, 9, 0.6, 0.6, RED, { ...GL, ry: 24, rz: -12 });
  // 함선 코어(임무 장치): 받침 발톱 넷 사이에 놓인 코어 통, 위에 뜬 청록 빛
  const cu = -8, cv = 33, cx = F.X(cu, cv), cz = F.Z(cu, cv), cy = g(cu, cv);
  octa(w, cx, cy - 0.5, cz, 4.2, 6.2, GUN, { mat: "metal" });
  octa(w, cx, cy + 2, cz, 4.36, 1.3, CYA, { mat: "glow", col: false });
  octa(w, cx, cy + 5.7, cz, 3.2, 0.6, IRON, { col: false });
  for (let k = 0; k < 4; k++) { const a = (k * 90 + 45) * DEG; beam(w, [cx + Math.cos(a) * 7.5, cy - 0.3, cz + Math.sin(a) * 7.5], [cx + Math.cos(a) * 3.4, cy + 8.6, cz + Math.sin(a) * 3.4], 0.6, BLK2, { col: false }); }
  ball(w, cx, cy + 8.4, cz, 2, CYA);
  w.pool(cx, cy + 0.3, cz, 15, CYA, 0.32);
  K.beams.add(cx, cy + 9, cz, 1.3, 120, CYA, 0.32, 0.5);   // 살아 있는 코어의 가는 빛기둥 — 멀리서 추락 지대를 알아보는 표지(천천히 숨 쉰다)
  // 흩어진 선체 판(운석공 가장자리의 엄폐물)과 인양 작업등
  for (const [u, v, sx, sy, ry, rx] of [[36, 18, 9, 6.5, 30, 22], [-40, -4, 8, 6, -40, -18], [30, -34, 10, 5.5, 70, 24], [-34, -40, 8, 6, 15, -20], [58, 30, 7, 5, -20, 16], [-66, 26, 8, 5.5, 60, 20]]) {
    F.box(u, g(u, v) - 0.8, v, sx, sy, 0.9, hash(u, v) < 0.5 ? BLK2 : 0x23272e, { ...P4, ry, rx });
  }
  mast(w, F.X(44, 6), F.Z(44, 6), 12); mast(w, F.X(-46, 12), F.Z(-46, 12), 12);
}

// ── 남동 코어 수송역: 화물 선로 둘, 승강장, 코어 열차. 임무 장치 = 선로를 걸터앉은 하역 갠트리 ──
function terminal(w, K) {
  const F = frame(w, OUT.se[0], OUT.se[1], 90 - OUT.se[2]), g = F.h, Y = g(0, 20);
  // 선로: 침목 바닥 + 레일 두 줄 (땅 높이를 따라 6 m 토막)
  for (const v of [42, 48]) for (let u = -84; u <= 84; u += 6) {
    const y = g(u, v);
    F.box(u, y, v, 6.1, 0.25, 3.4, 0x14161a, { col: false, ao: false });
    for (const s of [-0.75, 0.75]) F.box(u, y + 0.25, v + s, 6.1, 0.18, 0.16, 0x767c86, { mat: "metal", col: false, ao: false });
  }
  // 승강장
  F.box(-6, Y, 34.5, 72, 1.3, 6, 0x2a2e35, CON);
  F.box(-6, Y + 1.3, 37.2, 72, 0.06, 0.5, HAZ, { mat: "std:hazard", tile: 2, col: false, ao: false });
  F.box(-6, Y + 0.85, 31.44, 72, 0.14, 0.1, CYA2, GL);
  for (const u of [-38, -14, 8]) { F.box(u, Y + 1.3, 36.6, 0.3, 8, 0.3, 0x2c3138, { mat: "paint", col: false, ao: false }); F.box(u, Y + 9.3, 35.8, 0.7, 0.26, 2.2, LAMP, GL); w.pool(F.X(u, 34), Y + 1.4, F.Z(u, 34), 13, LAMP, 0.3); }
  // 하역 갠트리(임무 장치): 두 선로를 걸터앉은 문형 크레인, 트롤리에 매달린 코어 통
  for (const u of [14, 26]) {
    for (const v of [38.9, 51.6]) { F.box(u, Y, v, 1.7, 22, 1.7, IRON, { mat: "paint" }); F.box(u, Y, v, 2.4, 1.6, 2.4, HAZ, { mat: "std:hazard", tile: 2, col: false }); }
    F.box(u, Y + 22, 45.25, 2.2, 2.6, 16.4, BLK2, P4);
    F.box(u, Y + 24.6, 45.25, 0.5, 0.5, 16.4, RED, GL);
  }
  for (const v of [38.9, 51.6]) F.box(20, Y + 22.4, v, 12, 1.5, 1.2, IRON, { mat: "paint" });
  F.box(20, Y + 19.8, 43, 7, 2.2, 5, GUN, { mat: "metal" });
  F.box(20, Y + 19.5, 43, 7.2, 0.4, 5.2, HAZ, { mat: "std:hazard", tile: 2, col: false });
  for (const s of [-1, 1]) F.pipe(20 + s * 1.2, Y + 19.8, 42, 20 + s * 1.2, Y + 12.6, 42, 0.12, 0x0c0e12, { col: false });
  canister(w, F.X(20, 42), Y + 7.8, F.Z(20, 42), 1.9, 4.8);
  w.col.addBox(new THREE.Vector3(F.X(20, 42), Y + 10.2, F.Z(20, 42)), new THREE.Vector3(1.7, 2.4, 1.7));
  // 코어 열차(안쪽 선로): 기관차 + 화차. 갠트리 밑 화차는 비어 있다
  F.box(-39, Y + 0.6, 42, 15, 4.2, 3.3, BLK, P4);
  F.box(-34, Y + 4.8, 42, 5, 2, 3.1, BLK2, P4);
  F.box(-34, Y + 5.5, 42, 5.1, 0.6, 3.16, CYA3, GL);
  F.box(-46.6, Y + 2.4, 42, 0.2, 0.8, 2.2, RED, GL);
  for (const u of [-23, -9, 5, 20, 35]) {
    F.box(u, Y + 0.6, 42, 12.6, 1, 3.2, 0x22262d, { mat: "paint" });
    if (u !== 20) for (const s of [-3, 3]) { canister(w, F.X(u + s, 42), Y + 1.6, F.Z(u + s, 42)); }
    if (u !== 20) w.col.addBox(new THREE.Vector3(F.X(u, 42), Y + 3.5, F.Z(u, 42)), new THREE.Vector3(4.6, 1.9, 1.5), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, F.ry * DEG, 0)));
  }
  // 바깥 선로에 선 유개 화차 둘
  for (const u of [-30, -16]) { F.box(u, Y + 0.6, 48, 12.6, 4.4, 3.2, BLK2, P4); F.box(u, Y + 3.6, 46.36, 9, 0.4, 0.1, RED2, GL); }
  // 관제탑: 멀리서 보이는 표지. 관제실의 청록 창 띠와 꼭대기 붉은 등
  const tx = F.X(-54, 26), tz = F.Z(-54, 26), ty = g(-54, 26);
  octa(w, tx, ty, tz, 4.4, 34, BLK2, { mat: "std:panel" });
  octa(w, tx, ty + 34, tz, 7.6, 5, BLK, { mat: "std:panel" });
  octa(w, tx, ty + 35.8, tz, 7.72, 1.3, CYA, { mat: "glow", col: false });
  octa(w, tx, ty + 39, tz, 8.2, 0.8, IRON, { col: false });
  octa(w, tx, ty + 14, tz, 4.52, 0.7, RED, { mat: "glow", col: false });
  w.pipe(tx, ty + 39.8, tz, tx, ty + 51, tz, 0.3, GUN, { col: false });
  w.box(tx, ty + 51, tz, 1.6, 1.6, 1.6, RED, GL);
  // 코어 창고와 승강장 옆 코어 상자
  const sy = g(50, 24);
  F.box(50, sy, 24, 20, 9, 12, BLK2, P8);
  F.box(50, sy + 9, 24, 21, 1, 13, IRON, NC);
  F.box(50, sy + 6.4, 17.94, 16, 0.6, 0.1, RED, GL);
  F.box(50, sy, 17.94, 6, 5, 0.12, CYA3, GL);
  for (const [u, v, dy, ry] of [[-34, 27.5, 0, 0], [-27, 27.5, 0, 0], [-30.5, 27.5, 3, 0], [-44, 22, 0, 90], [34, 28, 0, 0], [34, 28, 3, 0]]) {
    F.box(u, g(u, v) + dy, v, 6.4, 3, 3, 0x242830, { ...P4, ry, col: dy === 0 });
    F.box(u, g(u, v) + dy + 1.1, v, ry ? 3.1 : 6.5, 0.8, ry ? 6.5 : 3.1, CYA, { ...GL, ao: false });
    F.box(u, g(u, v) + dy, v, ry ? 2.6 : 5.6, 3.02, ry ? 5.6 : 2.6, 0x242830, { ...P4, col: false });
  }
  mast(w, F.X(-40, -30), F.Z(-40, -30), 11); mast(w, F.X(42, -26), F.Z(42, -26), 11);
}

// ── 남서 폐액 처리장: 폐액 수로와 못. 임무 장치 = 수로를 막은 방류 수문 ──
function sump(w, K) {
  const F = frame(w, OUT.sw[0], OUT.sw[1], 90 - OUT.sw[2]), g = F.h;
  // 수로 바닥의 폐액: 어두운 바닥에 가는 청록 줄(눈부시지 않게)
  F.box(0, -4.5, -44, 118, 0.22, 9.4, 0x08171c, { col: false, ao: false });
  for (const s of [-2.3, 2.3]) F.box(0, -4.26, -44 + s, 114, 0.05, 0.5, CYA3, GL);
  // 방류 수문(임무 장치): 두 교각과 상인방, 반쯤 들린 수문(밑으로 지날 수 있다). 대각 비행로를 비켜 u = -30 에 둔다
  const SU = -30;
  for (const s of [-1, 1]) {
    F.box(SU, -2, -44 + s * 9, 4.4, 14, 3.6, 0x2a2e35, CON);
    F.box(SU, 12, -44 + s * 9, 1.6, 1.6, 1.6, RED, GL);
    F.pipe(SU, 10.6, -44 + s * 4.5, SU, 5, -44 + s * 4.5, 0.3, STEEL, { col: false });
  }
  F.box(SU, 10, -44, 5, 2.4, 22, BLK2, P8);
  F.box(SU, 10.6, -44, 5.1, 0.5, 14, RED, GL);
  F.box(SU, 1.6, -44, 0.9, 7.6, 14.2, GUN, { mat: "metal" });
  F.box(SU, 1.6, -44, 1.02, 0.9, 14.2, HAZ, { mat: "std:hazard", tile: 2, col: false });
  F.box(SU, 12.4, -44, 3.2, 2, 5, IRON, { mat: "paint" });
  w.pool(F.X(SU, -30), g(SU, -30) + 0.05, F.Z(SU, -30), 14, RED, 0.3);
  // 양수장과 수로로 떨어지는 배출관 둘
  const py = g(27, -61);
  F.box(27, py - 0.5, -61, 16, 9.5, 11, BLK2, P8);
  F.box(27, py + 9, -61, 17, 0.9, 12, IRON, NC);
  F.box(27, py + 5.4, -55.44, 12, 0.7, 0.1, CYA2, GL);
  F.box(27, py + 7.4, -55.44, 14, 0.4, 0.1, RED, GL);
  for (const u of [23, 31]) duct(w, [F.X(u, -55.5), py + 2.6, F.Z(u, -55.5)], [F.X(u, -47.5), -2.6, F.Z(u, -47.5)], 1, GUN, { glow: CYA3, every: 4 });
  // 배기 굴뚝: 멀리서 보이는 표지. 붉은 띠 둘과 꼭대기 청록 테, 천천히 오르는 김
  const sx = F.X(-58, -62), sz = F.Z(-58, -62), sy = g(-58, -62);
  w.cyl(sx, sy - 0.5, sz, 3.6, 50.5, BLK2, { mat: "std:panel", rt: 2.3 });
  w.cyl(sx, sy, sz, 4.6, 2.4, IRON, { mat: "paint", col: false });
  w.cyl(sx, sy + 17, sz, 3.24, 1, RED, { ...GL, rt: 3.2 });
  w.cyl(sx, sy + 34, sz, 2.8, 1, RED, { ...GL, rt: 2.76 });
  w.cyl(sx, sy + 49, sz, 2.42, 0.9, CYA, { ...GL, rt: 2.4 });
  K.steam.add(sx, sy + 52, sz, 5, 44, 4);
  w.pool(sx, sy + 0.05, sz, 18, RED, 0.3);
  // 폐액 못 셋: 어두운 청록 수면, 마당 쪽에서 뻗은 주입관
  for (const [u, v, R] of [[-26, 46, 16], [24, 46, 16], [60, 6, 13]]) {
    const x = F.X(u, v), z = F.Z(u, v), fy = g(u, v) + 0.7, L = Math.hypot(u, v), du = -u / L, dv = -v / L;
    w.cyl(x, fy, z, R - 4.6, 0.15, SLUDGE, { ...GL });
    w.cyl(x, fy + 0.1, z, R - 9, 0.1, 0x08171c, { col: false, mat: "paint" });
    const a = [F.X(u + du * (R + 5), v + dv * (R + 5)), F.Z(u + du * (R + 5), v + dv * (R + 5))], b = [F.X(u + du * (R - 8), v + dv * (R - 8)), F.Z(u + du * (R - 8), v + dv * (R - 8))];
    duct(w, [a[0], 4.4, a[1]], [b[0], 4.4, b[1]], 0.8, GUN, { every: 5 });
    w.box(a[0], w.h(a[0], a[1]), a[1], 2.2, 4, 2.2, BLK2, { mat: "paint" });
    w.box(b[0], fy, b[1], 0.5, 4.4 - fy, 0.5, CYA2, GL);
  }
  // 침전 탱크 둘, 작업등
  for (const [u, v] of [[-60, 14], [-70, 0]]) {
    const x = F.X(u, v), z = F.Z(u, v), y = g(u, v);
    w.cyl(x, y - 0.5, z, 6, 9.5, BLK2, { mat: "std:panel" });
    w.cyl(x, y + 5.6, z, 6.1, 0.8, RED, GL);
    w.cyl(x, y + 9, z, 6.3, 0.5, IRON, { mat: "paint", col: false });
  }
  mast(w, F.X(-12, -33), F.Z(-12, -33), 11); mast(w, F.X(0, 36), F.Z(0, 36), 11); mast(w, F.X(42, 24), F.Z(42, 24), 11);
}

// ── 북서 중계 능선: 능선 봉우리의 중계 철탑 셋과 송전선, 변전 마당. 임무 장치 = 저장고를 향한 중계 접시 ──
function relay(w, K) {
  const F = frame(w, OUT.nw[0], OUT.nw[1], 90 - OUT.nw[2]), g = F.h, H = 44;
  const top = [];
  for (const u of [-36, 0, 36]) {
    const x = F.X(u, 52), z = F.Z(u, 52), y = g(u, 52) - 1;
    lattice(w, x, y, z, 3.2, H, 5, BLK2, { t: 0.6, color2: IRON });
    w.box(x, y, z, 8, 1.4, 8, 0x2a2e35, CON);
    // 가로대 둘(능선을 가로질러)과 애자의 청록 빛, 꼭대기 붉은 등
    for (const [yy, hw] of [[H - 4, 9], [H - 14, 6.5]]) {
      F.beam(u, y + yy, 52 - hw, u, y + yy, 52 + hw, 0.8, IRON);
      for (const s of [-1, 1]) F.box(u, y + yy - 1.9, 52 + s * (hw - 0.6), 0.7, 1.7, 0.7, CYA2, GL);
    }
    w.box(x, y + H, z, 1.9, 1.9, 1.9, RED, GL);
    w.box(x, y + 22, z, 6.8, 0.5, 6.8, RED2, GL);
    top.push([u, y + H - 6]);
  }
  // 송전선: 철탑 사이와, 능선을 따라 맵 밖으로 이어지는 양 끝
  const wire = (u0, y0, u1, y1, v) => { for (let k = 0; k < 4; k++) { const f0 = k / 4, f1 = (k + 1) / 4, sag = (f) => -Math.sin(f * Math.PI) * 3.5; F.beam(u0 + (u1 - u0) * f0, y0 + (y1 - y0) * f0 + sag(f0), v, u0 + (u1 - u0) * f1, y0 + (y1 - y0) * f1 + sag(f1), v, 0.2, 0x0c0e12, { col: false }); } };
  for (const s of [-1, 1]) {
    wire(top[0][0], top[0][1], top[1][0], top[1][1], 52 + s * 8.4); wire(top[1][0], top[1][1], top[2][0], top[2][1], 52 + s * 8.4);
    wire(-86, top[0][1] - 6, top[0][0], top[0][1], 52 + s * 8.4); wire(top[2][0], top[2][1], 86, top[2][1] - 6, 52 + s * 8.4);
  }
  // 중계 접시(임무 장치): 받침 기둥 위에서 저장고를 올려다보는 판 안테나
  const dx = F.X(-50, 8), dz = F.Z(-50, 8), dy = g(-50, 8), yaw = 45;
  octa(w, dx, dy - 0.5, dz, 3.2, 11.5, BLK2, { mat: "std:panel" });
  octa(w, dx, dy + 4, dz, 3.3, 0.7, RED, { mat: "glow", col: false });
  w.box(dx, dy + 11, dz, 5, 2.4, 5, IRON, { mat: "paint", ry: yaw });
  w.box(dx, dy + 12, dz, 15, 13, 0.7, GUN, { mat: "metal", ry: yaw, rx: -28 });
  w.box(dx, dy + 12, dz, 15.6, 0.6, 0.9, CYA2, { ...GL, ry: yaw, rx: -28 });
  ring(w, dx + 1.6, dy + 19, dz + 1.6, 6, 0.45, STEEL, { yaw, pitch: -28, col: false });
  ball(w, dx + 3.4, dy + 20.2, dz + 3.4, 1.1, CYA);
  w.pipe(dx, dy + 24.6, dz, dx, dy + 30, dz, 0.2, GUN, { col: false });
  w.box(dx, dy + 30, dz, 1.3, 1.3, 1.3, RED, GL);
  // 변전 마당: 변압기 셋과 모선 문형, 축전탑, 초소
  for (const u of [39, 48, 57]) {
    const y = g(u, 6);
    F.box(u, y, 6, 5.4, 6.4, 6.4, BLK2, P4);
    for (const s of [-1, 1]) F.box(u + s * 2.9, y + 1, 6, 0.4, 4.4, 5, IRON, NC);
    for (const s of [-1.4, 1.4]) { octa(w, F.X(u + s, 6), y + 6.4, F.Z(u + s, 6), 0.7, 2.4, CYA2, { mat: "glow", col: false }); }
  }
  const by = g(48, -2);
  for (const u of [34, 62]) F.box(u, by, -2, 1, 11, 1, IRON, { mat: "paint" });
  F.box(48, by + 10.4, -2, 29, 1, 1, IRON, { mat: "paint" });
  for (const u of [39, 48, 57]) F.box(u, by + 9.2, -2, 0.6, 1.2, 0.6, CYA2, GL);
  const cx = F.X(64, 20), cz = F.Z(64, 20), cy = g(64, 20);
  octa(w, cx, cy - 0.5, cz, 3, 15, BLK2, { mat: "std:panel" });
  for (const yy of [4, 8, 12]) octa(w, cx, cy + yy, cz, 3.12, 0.7, CYA2, { mat: "glow", col: false });
  w.box(cx, cy + 14.5, cz, 1.4, 1.4, 1.4, RED, GL);
  const ky = g(-30, -46);
  F.box(-30, ky - 0.5, -46, 11, 5.5, 8, 0x2a2e35, CON);
  F.box(-30, ky + 5, -46, 12, 0.7, 9, BLK2, NC);
  F.box(-30, ky + 3.1, -41.94, 7, 0.5, 0.1, RED, GL);
  mast(w, F.X(22, 30), F.Z(22, 30), 11); mast(w, F.X(-24, 30), F.Z(-24, 30), 11); mast(w, F.X(30, -30), F.Z(30, -30), 11);
}

// ── 동서남북 전방 방어선: 흙 둑 위 벙커 둘과 대전차 장애물 줄(대로 자리는 비운다) ──
function defences(w, K) {
  for (let i = 0; i < 4; i++) {
    const F = frame(w, 0, 0, 90 - i * 90);
    for (const s of [-1, 1]) {
      const u = s * 44, y = F.h(u, 306);
      F.box(u, y - 1.2, 306, 14, 5.4, 9, 0x2a2e35, CON);
      F.box(u, y + 4.2, 306, 15.2, 0.8, 10.2, BLK2, NC);
      F.box(u, y + 2.7, 301.44, 9, 0.5, 0.1, RED, GL);
      octa(w, F.X(u, 306), y + 5, F.Z(u, 306), 2.4, 2.2, GUN, { mat: "metal", col: false });
      F.beam(u, y + 6.2, 306, u, y + 7.6, 299, 0.5, GUN, { col: false });
      F.pipe(u + s * 6, y + 5, 309, u + s * 6, y + 12, 309, 0.16, GUN, { col: false });
      F.box(u + s * 6, y + 12, 309, 0.9, 0.9, 0.9, RED, GL);
      for (let a = 22; a <= 112; a += 10) {
        if (Math.abs(a - 44) < 9) continue;
        const x = F.X(s * a, 297), z = F.Z(s * a, 297), gy = w.h(x, z);
        for (const [p, q] of [[[-1.5, 0, -1.5], [1.5, 2.6, 1.5]], [[1.5, 0, -1.5], [-1.5, 2.6, 1.5]], [[0, 0.2, 1.8], [0, 2.4, -1.8]]]) beam(w, [x + p[0], gy + p[1], z + p[2]], [x + q[0], gy + q[1], z + q[2]], 0.34, 0x30343b, { col: false });
      }
    }
  }
}

export function outer(w, K) {
  crash(w, K); terminal(w, K); sump(w, K); relay(w, K); defences(w, K);
  // 주 비행로 유도등: 순환로는 청록, 성문·모서리에서 나가는 길은 옅은 청록
  guideLane(w, LANES.loop, { color: CYA2 });
  for (const k of ["north", "south", "east", "west", "ne", "se", "sw", "nw"]) guideLane(w, LANES[k], { color: 0x8ff6ff });
}
