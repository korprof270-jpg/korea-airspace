// 제국 궤도 발사기지 · V1.73 확장(반경 230 → 310)의 바깥 구역 넷과 주 비행로 유도등
//  북   궤도 화물역 — 북쪽 산줄기 굴에서 나온 복선 철길의 종점. 내륙에서 실어 온 화물 캡슐을 문형 갠트리 크레인으로 내려 엘리베이터로 보낸다(담장 북문 밖)
//  남서 해안 절벽 포대 — 모래 해변 서쪽 끝에서 바다로 튀어나온 20 m 절벽 곶. 꼭대기 포대 터에 레이돔과 대함 미사일 발사대, 무선 철탑
//  남서 바다 부스터 회수장 — 발사대에서 쏜 1단 부스터가 내려앉는 회수 바지선(선 채로 다리를 편 부스터)과 곁의 회수선
//  동   수리 독 — 해안포 보루와 1번 플랫폼에서 둑길로 잇는 인공 섬. 물을 채운 독 수조에 든 전함과 수조를 가로지르는 골리앗 크레인
//  구역 가운데(지름 60 m, 지상~40 m)는 비우고 엄폐물은 가장자리에. 임무 장치는 모양만(로직은 돌파 작전 개편 때)
//  불빛은 모두 붙박이(깜빡이지 않는다). 지형(산줄기·절벽 곶·섬)은 spaceport-kit.js 의 height · madeD 에 있다
import {
  beam, ring, lattice, V3, truss, paint, strip, octa,
  BLK, BLK2, IRON, STEEL, GUN, RUST, RED, RED2, DRED, HAZ, CONC, CONC2, CONC3, ASPH, WHT, HULL, HULL2, DECK,
  WY, SEA, RAIL, HEAD, DOCK, LINKS, BARGE,
} from "./spaceport-kit.js";
import { warship } from "./spaceport-harbour.js";
import { lane } from "./lanes.js";

const WARM = 0xffc98a, LAMP = 0xfff2d6;
const nc = { col: false }, gl = { mat: "glow", col: false }, pn = { mat: "std:panel", tile: 5 }, co = { mat: "std:concrete", tile: 6 }, pt = { mat: "paint" };

// 구역 중심(strikezones.js 와 같은 좌표) — 가운데는 열린 터
export const ZONE = {
  rail: [32, -268],          // 화물역 마당
  cliff: [-280, 112],        // 절벽 곶 꼭대기 포대 터
  barge: [-172, 252],        // 바지선 동쪽 열린 바다
  dock: [266, 46],           // 수리 독 섬 북쪽 마당
};

// ── 주 비행로 [x, z] 꺾은선 (폭 22 m). sea: 바다 위(유도등을 수면에 띄운다) ──
export const LANES = [
  { pts: [[8, -128], [6, -200], [18, -240], [30, -262]] },                                             // 엘리베이터 북쪽 → 3번 발사대와 레이더 밭 사이 → 북문 → 화물역
  { pts: [[-120, 26], [-200, 27], [-252, 30], [-276, 62], [-280, 100]] },                              // 격납고 앞 → 청군 집결지 → 서문 → 곶 북쪽 오르막 → 포대 터
  { pts: [[-168, 112], [-220, 108], [-262, 108]], sea: true },                                          // 모래 해변 → 절벽 밑 → 포대 터
  { pts: [[-262, 146], [-250, 196], [-236, 212]], sea: true },                                          // 포대 터 → 절벽 남쪽 → 바지선 뱃머리
  { pts: [[-206, 252], [-150, 256], [-60, 238], [40, 240], [120, 252], [186, 244], [232, 214], [250, 207]], sea: true },   // 바지선 → 함미 남쪽 바닷길 → 방파제 끝단 밖 → 수리 독 어귀
  { pts: [[192, 42], [224, 43], [262, 46]], sea: true },                                                // 1번 플랫폼 → 둑길 → 수리 독 마당
  { pts: [[178, 132], [222, 132], [240, 120], [242, 84], [258, 52]], sea: true },                       // 해안포 보루 → 둑길 → 섬 서쪽 안벽 → 마당
  { pts: [[2, -262], [-60, -262], [-160, -262], [-250, -258], [-272, -222], [-272, -120], [-272, -20], [-276, 40]] },   // 화물역 → 담장 밖 북서 길 → 서쪽 길 → 곶 오르막
];
export function lanes(w) { for (const L of LANES) lane(w, L.pts, { color: 0xffb04a, minY: L.sea ? WY + 0.15 : undefined }); }
// 비행로 표본점(6 m 간격): 기지 안 무작위 소품을 비울 때 쓴다
export function lanePoints() {
  const out = [];
  for (const { pts } of LANES) for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 6));
    for (let k = 0; k <= n; k++) out.push([ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n]);
  }
  return out;
}

// ── 작은 도구 ──
const flat = (w, x, y, z, sx, sz, color, o = {}) => w.box(x, y + 0.05, z, sx, 0.05, sz, color, { col: false, ao: false, ...o });
function floodMast(w, K, x, y, z, H, ry = 0) {
  w.box(x, y, z, 2, 1, 2, CONC3, nc);
  w.cyl(x, y, z, 0.35, H, IRON, { rt: 0.25 });
  w.box(x, y + H, z, 4.4, 0.3, 1.1, BLK2, { col: false, ry }); w.box(x, y + H + 0.3, z, 4, 1, 0.45, LAMP, { mat: "glow", col: false, ry });
}
const lampR = (w, x, y, z, s = 0.6) => w.box(x - s / 2 * 0, y, z, s, s, s, RED, gl);

// ═══════════ 북: 궤도 화물역 ═══════════
function railhead(w, K) {
  const [X0, X1] = RAIL.x, Z0 = RAIL.z0, Z1 = RAIL.z1, ZM = (Z0 + Z1) / 2, L = Z1 - Z0;
  // 자갈 바닥과 마당, 북문에서 내려오는 찻길
  flat(w, -30, 0, ZM, 24, L, 0x6d6960, { mat: "std:dirt", tile: 4 });
  flat(w, 32, 0.01, -270, 86, 56, 0x8e8878, { mat: "std:concrete", tile: 8 });
  strip(w, [21, -236], [21, -246], 12, ASPH, 0.07);
  for (const [a, b] of [[-38, 0], [38, 0]]) paint(w, 32 + a, -270 + b, 0.4, 56, HAZ, 0.08);
  ring(w, 32, 0.1, -268, 20, 0.25, HAZ, { pitch: 90, col: false, seg: 40 });
  // 철길 둘: 침목 + 레일, 남쪽 끝 차막이
  for (const x of [X0, X1]) {
    for (let z = Z0 + 1; z < Z1; z += 1.6) w.box(x, 0.05, z, 2.8, 0.18, 0.3, 0x4a3c30, { col: false, ao: false });
    for (const s of [-0.72, 0.72]) w.box(x + s, 0.23, ZM, 0.14, 0.16, L, 0x8a8e94, { col: false, ao: false, mat: "metal" });
    w.box(x, 0, Z1 + 1.2, 3.4, 1.6, 1.2, RED, pt); w.box(x, 1.6, Z1 + 1.2, 3.6, 0.3, 1.4, HAZ, nc); w.box(x, 1.95, Z1 + 0.55, 1.8, 0.3, 0.1, RED2, gl);
  }
  // 승강장: 두 철길 사이 낮은 하역 승강장과 차양
  w.box(-30, 0, -289, 5, 1.1, 24, CONC2, co);
  for (let z = -299; z <= -279; z += 6.6) w.cyl(-30, 1.1, z, 0.2, 4.4, STEEL, { rt: 0.2 });
  w.box(-30, 5.5, -289, 7.5, 0.35, 24, DRED, { mat: "std:corrug", tile: 3, col: false });
  // 산 굴 어귀: 콘크리트 머리벽과 두 굴(어둡게), 붉은 띠와 이름판
  const PZ = RAIL.portal;
  w.box(-30, 0, PZ - 5, 34, 20, 10, CONC2, co);
  w.box(-30, 20, PZ - 5, 36, 1.2, 11, CONC3, nc);
  for (const x of [X0, X1]) { w.box(x, 0, PZ + 0.05, 7.4, 8.4, 0.2, 0x0b0c0f, nc); w.box(x, 8.4, PZ + 0.1, 8.2, 0.5, 0.3, RED, gl); }
  w.box(-30, 13, PZ + 0.1, 20, 2.4, 0.3, BLK2, nc); w.box(-30, 13.6, PZ + 0.3, 17, 1.2, 0.1, RED, gl);
  for (const s of [-1, 1]) w.box(-30 + s * 18.5, 0, PZ - 3, 3, 14, 6, CONC3, co);   // 날개벽
  // 굴에서 나오는 화물 열차(서쪽 철길): 기관차 + 화물 캡슐을 실은 평판차 셋 (앞머리는 비행로 북쪽에 멈췄다)
  const tx = X0, front = -276;
  w.box(tx, 0.9, front - 9, 3.2, 3.8, 18, BLK2, pn); w.box(tx, 4.7, front - 6, 2.8, 1.2, 10, IRON, nc);
  w.box(tx, 2.6, front - 0.1, 2.6, 1.2, 0.2, WARM, gl); w.box(tx, 0.3, front - 9, 3.4, 0.6, 18.4, RED, nc);
  for (let i = 0; i < 3; i++) {
    const z = front - 19 - 15 * i - 7;
    w.box(tx, 0.9, z, 3, 0.7, 14, IRON, nc); w.box(tx, 0.3, z, 2.4, 0.6, 12, BLK, nc);
    w.pipe(tx, 3.2, z - 5.6, tx, 3.2, z + 5.6, 1.5, WHT, { mat: "paint" });
    for (const e of [-5.9, 5.9]) w.cyl(tx, 1.6, z + e, 0.4, 3.2, DRED, nc);
    w.box(tx, 4.75, z, 0.3, 0.12, 9, RED, gl);
  }
  // 구역 고유 장치: 철길을 걸친 문형 갠트리 크레인(붉은 다리, 검은 들보) — 매단 화물 캡슐
  const GZ = -284, GX0 = -48, GX1 = -12, GH = 28;
  for (const x of [GX0, GX1]) for (const dz of [-4, 4]) w.box(x, 0, GZ + dz, 1.6, GH, 1.6, DRED, pt);
  for (const x of [GX0, GX1]) { w.box(x, 0, GZ, 2.6, 1.4, 11, HAZ, nc); beam(w, [x, 2, GZ - 4], [x, GH - 2, GZ + 4], 0.5, IRON, nc); beam(w, [x, 2, GZ + 4], [x, GH - 2, GZ - 4], 0.5, IRON, nc); }
  for (const dz of [-4, 4]) w.box((GX0 + GX1) / 2, GH, GZ + dz, GX1 - GX0 + 8, 2.6, 1.4, BLK2, pt);
  w.box((GX0 + GX1) / 2, GH + 2.6, GZ, GX1 - GX0 + 8, 0.5, 9.4, IRON, nc);
  w.box((GX0 + GX1) / 2, GH + 0.9, GZ - 4.75, GX1 - GX0 + 6, 0.5, 0.12, RED, gl); w.box((GX0 + GX1) / 2, GH + 0.9, GZ + 4.75, GX1 - GX0 + 6, 0.5, 0.12, RED, gl);
  w.box(GX1 + 1, GH + 3.1, GZ, 6, 4, 6, DRED, pn); w.box(GX1 + 1, GH + 4.6, GZ - 3.05, 4.4, 1.2, 0.1, WARM, gl);   // 기계실
  const hx = X1;   // 동쪽 철길 위에 매단 캡슐
  w.box(hx, GH - 1.6, GZ, 4, 1.6, 8.6, HAZ, nc);
  for (const dz of [-2.6, 2.6]) w.box(hx, 13, GZ + dz, 0.12, GH - 14.6, 0.12, GUN, nc);
  w.box(hx, 12, GZ, 3.4, 1, 8, BLK2, nc); w.pipe(hx, 10, GZ - 5, hx, 10, GZ + 5, 1.7, WHT, { mat: "paint" }); w.box(hx, 11.8, GZ, 0.2, 0.2, 7, RED, gl);
  lampR(w, GX0, GH + 3.5, GZ); lampR(w, GX1 + 1, GH + 5.6, GZ);
  // 동쪽 가장자리: 세워 둔 화물 캡슐 받침대(흰 원통 여섯)와 신호실
  for (let i = 0; i < 6; i++) {
    const x = 74 + (i % 2) * 8, z = -292 + Math.floor(i / 2) * 11;
    w.box(x, 0, z, 6, 0.8, 6, IRON, nc); w.cyl(x, 0.8, z, 2.2, 10, WHT, pt); w.cyl(x, 10.8, z, 1.6, 1.2, BLK2, nc); w.cyl(x, 5, z, 2.25, 0.5, DRED, nc);
  }
  lattice(w, 86, 0, -248, 1.2, 18, 4, IRON, { color2: DRED, t: 0.3 }); lampR(w, 86, 18.6, -248, 0.7);
  // 북쪽 가장자리(산 발치): 컨테이너 두 단
  for (let i = 0; i < 6; i++) { const x = 4 + i * 13, col = [DRED, 0x30343c, RUST, 0x4a4e57][i % 4]; w.container(x, 0, -303, 0, col); if (i % 3 !== 1) w.container(x, 2.6, -303, 0, [0x30343c, DRED, RUST][i % 3]); }
  w.box(-8, 0, -296, 7, 4.4, 6, BLK2, pn); w.box(-8, 4.4, -296, 8, 0.4, 7, IRON, nc); w.box(-4.45, 2.4, -296, 0.1, 1, 4, WARM, gl);   // 역무실
  for (const [x, z] of [[-48, -252], [64, -252], [64, -300]]) floodMast(w, K, x, 0, z, 16);
}

// ═══════════ 남서: 해안 절벽 포대 ═══════════
function cliffBattery(w, K) {
  const Y = HEAD.top, [cx, cz] = ZONE.cliff;
  flat(w, cx, Y, cz, 48, 74, CONC2, co);
  ring(w, cx, Y + 0.12, cz, 22, 0.25, HAZ, { pitch: 90, col: false, seg: 40 });
  // 레이돔 탑(북서 모서리): 팔각 기단 위 흰 구 — 멀리서도 보이는 곶의 표지
  const rx = -298, rz = 80;
  octa(w, rx, Y, rz, 6.5, 12, BLK2, { mat: "std:panel" });
  octa(w, rx, Y + 12, rz, 7.6, 1, IRON, { col: false });
  w.sph(rx, Y + 20, rz, 8.4, WHT, { mat: "paint" });
  ring(w, rx, Y + 20, rz, 8.6, 0.3, DRED, { pitch: 90, col: false, seg: 28 });
  ring(w, rx, Y + 12.6, rz, 7.4, 0.25, RED, { pitch: 90, col: false, mat: "glow", seg: 28 });
  lampR(w, rx, Y + 29, rz, 0.8);
  // 구역 고유 장치: 대함 미사일 발사대 — 돌림판 위에 비스듬히 세운 네모 발사관 넷, 바다(남)를 겨눈다
  const mx = -282, mz = 150;
  w.cyl(mx, Y, mz, 5.5, 1, IRON, {}); w.box(mx, Y + 1, mz, 5, 2.4, 6, BLK2, pn);
  for (const u of [-1.9, 1.9]) for (const v of [0, 1]) {
    w.box(mx + u, Y + 3.6 + v * 2.2, mz - 1, 1.9, 1.9, 11, v ? DRED : BLK2, { mat: "paint", rx: -32 });
    w.box(mx + u, Y + 6.4 + v * 2.2, mz + 3.75, 1.5, 1.5, 0.1, RED, { mat: "glow", col: false, rx: -32 });
  }
  for (let k = -3; k <= 3; k++) { const a = (k * 22) * Math.PI / 180; w.box(mx + Math.sin(a) * 9.5, Y, mz - Math.cos(a) * 9.5, 3.6, 1.6, 1.2, 0x8a8272, { mat: "std:dirt", tile: 2, ry: -k * 22 }); }
  // 무선 철탑(남서 모서리)과 지휘 벙커(동쪽 가장자리), 탄약 상자
  lattice(w, -302, Y, 146, 1.4, 34, 7, IRON, { color2: DRED, t: 0.32 });
  w.pipe(-302, Y + 34, 146, -302, Y + 40, 146, 0.12, GUN, nc); lampR(w, -302, Y + 40.4, 146, 0.7); lampR(w, -302, Y + 20, 146, 0.5);
  w.box(-258, Y, 86, 10, 4, 14, CONC3, co); w.box(-258, Y + 4, 86, 11, 0.6, 15, BLK2, nc); w.box(-252.9, Y + 2, 86, 0.1, 0.8, 9, WARM, gl);
  for (const [x, z] of [[-262, 142], [-266, 146], [-300, 112]]) w.box(x, Y, z, 3, 2, 3, 0x4a4e57, { mat: "std:corrug", tile: 2 });
  // 바다 쪽 절벽 끝 흉벽 (낮은 방폭벽, 가장자리)
  for (const [x, z, sx, sz] of [[-254, 104, 1, 60], [-280, 158, 50, 1]]) w.box(x, Y - 1, z, sx, 2.6, sz, CONC3, co);
  floodMast(w, K, -300, Y, 96, 14); floodMast(w, K, -256, Y, 128, 14, 90);
}

// ═══════════ 남서 바다: 부스터 회수 바지선 ═══════════
function recovery(w, K) {
  const { x, z, w: bw, l } = BARGE, D = 1.2;
  w.box(x, WY - 2.2, z, bw, D - WY + 2.2, l, HULL2, pn);
  w.box(x, D, z, bw - 1, 0.06, l - 1, 0x3c4048, { col: false, ao: false, mat: "std:panel", tile: 6 });
  for (const s of [-1, 1]) { w.box(x + s * (bw / 2 - 0.4), D, z, 0.8, 1.6, l, HAZ, { mat: "std:hazard", tile: 2 }); w.box(x + s * (bw / 2 + 0.05), D - 1, z, 0.1, 0.3, l - 4, RED, gl); }
  w.box(x, D - 1.6, z + l / 2 - 1, bw, 3.4, 2, HULL, pn); w.box(x, D - 1.6, z - l / 2 + 1, bw, 3.4, 2, HULL, pn);
  ring(w, x, D + 0.1, z, 12, 0.35, WHT, { pitch: 90, col: false, seg: 40 });
  paint(w, x, z, 2, 18, WHT, D + 0.08, 45); paint(w, x, z, 2, 18, WHT, D + 0.08, -45);
  // 구역 고유 장치: 다리를 펴고 선 채로 내려앉은 1단 부스터(아래는 그을음, 위는 흰 동체, 꼭대기에 격자 날개)
  const H = 44, r = 3.7, y0 = D + 1.6;
  w.cyl(x, D, z, 4, 1.6, BLK, nc);
  w.cyl(x, y0, z, r, H * 0.42, 0x3e3d3c, { mat: "paint" });
  w.cyl(x, y0 + H * 0.42, z, r, H * 0.58, WHT, { mat: "paint", col: false });
  w.col.addCapsule(V3(x, y0 + r, z), V3(x, y0 + H - r, z), r);
  w.cyl(x, y0 + H * 0.42, z, r + 0.06, 1, 0x26272a, nc); w.cyl(x, y0 + H - 1.5, z, r + 0.05, 1.5, 0x1d1e22, nc);
  w.box(x, y0 + H * 0.66, z + r - 0.1, 0.3, 9, 0.4, DRED, nc);
  for (let k = 0; k < 4; k++) {
    const a = (k * 90 + 45) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
    beam(w, [x + c * (r - 0.3), y0 + 6, z + s * (r - 0.3)], [x + c * 9, D + 0.4, z + s * 9], 0.7, BLK2, { col: false });
    beam(w, [x + c * (r - 0.3), y0 + 1, z + s * (r - 0.3)], [x + c * 7.5, D + 1.4, z + s * 7.5], 0.4, GUN, { col: false });
    w.cyl(x + c * 9, D, z + s * 9, 1.1, 0.5, IRON, nc);
    const b = (k * 90) * Math.PI / 180;
    w.box(x + Math.cos(b) * (r + 1), y0 + H - 4, z + Math.sin(b) * (r + 1), 2, 2.4, 0.4, 0x2a2b2f, { col: false, ry: -k * 90 + 90 });
  }
  w.box(x, y0 + H, z, 1.2, 1.2, 1.2, RED, gl);
  // 갑판 위 고정 로봇과 연료관 받침
  w.box(x + 9, D, z - 16, 5, 1.8, 4, HAZ, { mat: "paint" }); w.box(x + 9, D + 1.8, z - 16, 3.6, 1.2, 3, BLK2, nc);
  for (const zz of [z - 26, z + 26]) w.box(x - 10, D, zz, 6, 2.6, 4, BLK2, pn);
  for (const [dx, dz] of [[-13, -28], [13, -28], [-13, 28], [13, 28]]) lampR(w, x + dx, D + 2.2, z + dz, 0.5);
  // 곁의 회수선(서쪽): 선체 + 선교 + 뒤쪽 A 자 크레인
  const sx = x - 34, z0 = z - 26, z1 = z + 26, hb = 6.5;
  w.box(sx, WY - 2, (z0 + z1) / 2, hb * 2, 6.2, z1 - z0, HULL, pn);
  w.box(sx, WY - 2, z0 - 3, hb * 1.2, 6.2, 6, HULL, { mat: "std:panel", tile: 5, ry: 0 });
  w.box(sx, WY + 4.2, (z0 + z1) / 2, hb * 2 + 0.1, 0.4, z1 - z0, DRED, nc);
  w.box(sx, WY + 4.2, z0 + 10, hb * 1.6, 7, 10, WHT, pt); w.box(sx, WY + 11.2, z0 + 9, hb * 1.3, 3, 7, BLK2, pn);
  w.box(sx, WY + 12.4, z0 + 5.45, hb * 1.1, 1, 0.1, WARM, gl);
  w.cyl(sx, WY + 14.2, z0 + 9, 0.25, 7, GUN, nc); lampR(w, sx, WY + 21.4, z0 + 9, 0.5);
  for (const s of [-1, 1]) beam(w, [sx + s * 5, WY + 4.2, z1 - 3], [sx, WY + 18, z1 + 2], 0.8, HAZ, { col: false });
  w.col.addCapsule(V3(sx, WY + 4.2, z1 - 3), V3(sx, WY + 18, z1 + 2), 1.4);
  w.box(sx, WY + 4.2, z1 - 12, 9, 2, 10, 0x4a4e57, { mat: "std:corrug", tile: 2 });
  floodMast(w, K, x - 12, D, z - 29, 10); floodMast(w, K, x + 12, D, z + 29, 10, 0);
}

// ═══════════ 동: 수리 독 섬 ═══════════
function drydock(w, K) {
  const D = DOCK;
  // 바닥 칠: 마당 경계·독 둘레 안전선
  for (const x of [D.bx0 + 0.6, D.bx1 - 0.6]) paint(w, x, (D.bz0 + D.z1) / 2, 0.4, D.z1 - D.bz0, HAZ, 0.09);
  paint(w, (D.bx0 + D.bx1) / 2, D.bz0 - 0.6, D.bx1 - D.bx0, 0.4, HAZ, 0.09);
  ring(w, ZONE.dock[0], 0.1, ZONE.dock[1], 20, 0.25, HAZ, { pitch: 90, col: false, seg: 40 });
  for (const [x0, x1, z0, z1] of LINKS) { paint(w, (x0 + x1) / 2, (z0 + z1) / 2, x1 - x0, 5, ASPH, 0.07); for (const s of [z0 + 0.6, z1 - 0.6]) w.box((x0 + x1) / 2, 0, s, x1 - x0, 0.9, 0.3, IRON, nc); }
  // 독 수조에 든 전함(물을 채운 상태): 서쪽 안벽에 줄로 매여 있다
  warship(w, K, { x: (D.bx0 + D.bx1) / 2, z0: D.bz0 + 16, z1: D.z1 - 6, bw: 18, name: "수리 중인 순양함 하르칸" }, 3);
  // 수조 어귀의 부유 수문(케이슨)
  w.box((D.bx0 + D.bx1) / 2, SEA, D.z1 + 2, D.bx1 - D.bx0 + 4, -SEA + 0.8, 5, HULL2, pn);
  w.box((D.bx0 + D.bx1) / 2, 0.8, D.z1 + 2, D.bx1 - D.bx0 + 4, 0.3, 5.2, HAZ, { mat: "std:hazard", tile: 2, col: false });
  for (const x of [D.bx0 + 4, D.bx1 - 4]) lampR(w, x, 1.8, D.z1 + 2, 0.5);
  // 구역 고유 장치: 수조를 가로지르는 골리앗 크레인(노란 다리, 붉은 띠) — 선체 블록을 매달았다
  const CZ = 150, CH = 46, LX = [D.x0 + 9, D.x1 - 6];
  for (const x of LX) {
    for (const dz of [-7, 7]) w.box(x, 0, CZ + dz, 2, CH, 2, HAZ, pt);
    w.box(x, 0, CZ, 3.4, 2, 18, BLK2, pn);
    beam(w, [x, 3, CZ - 7], [x, CH - 3, CZ + 7], 0.6, IRON, nc); beam(w, [x, 3, CZ + 7], [x, CH - 3, CZ - 7], 0.6, IRON, nc);
    w.box(x, CH * 0.5, CZ, 1.4, 1, 14, IRON, nc);
  }
  const GX = (LX[0] + LX[1]) / 2, GL = LX[1] - LX[0] + 8;
  w.box(GX, CH, CZ, GL, 5, 6, HAZ, pt);
  w.box(GX, CH + 5, CZ, GL, 0.6, 7, IRON, nc);
  for (const s of [-1, 1]) w.box(GX, CH + 2.2, CZ + s * 3.05, GL - 4, 0.6, 0.12, RED, gl);
  w.box(LX[0] + 4, CH + 5.6, CZ, 8, 4, 6.4, DRED, pn); w.box(LX[0] + 4, CH + 7, CZ - 3.25, 6, 1.2, 0.1, WARM, gl);   // 기계실
  const tx = GX + 6;   // 대차와 매단 선체 블록
  w.box(tx, CH - 2, CZ, 6, 2, 7, BLK2, nc);
  for (const dx of [-2, 2]) w.box(tx + dx, 33, CZ, 0.14, CH - 35, 0.14, GUN, nc);
  w.box(tx, 30.5, CZ, 5, 1.2, 5, HAZ, nc);
  w.box(tx, 24, CZ, 11, 6.5, 8, 0x5a5f69, { mat: "std:panel", tile: 4 }); w.box(tx, 24, CZ, 11.1, 1, 8.1, DRED, nc);
  lampR(w, LX[0], CH + 5.9, CZ, 0.7); lampR(w, LX[1], CH + 5.9, CZ, 0.7);
  // 마당 가장자리: 펌프실(북동), 선체 블록 더미(북서), 동쪽 안벽의 작업동, 계선주
  w.box(290, 0, 28, 14, 7, 10, BLK2, pn); w.box(290, 7, 28, 15, 0.6, 11, IRON, nc); w.box(282.9, 3.5, 28, 0.1, 1, 7, WARM, gl);
  w.cyl(296, 7, 26, 0.9, 6, GUN, nc);
  for (const [x, z, y, c] of [[240, 26, 0, 0x5a5f69], [240, 26, 4, DRED], [247, 28, 0, 0x4a4e57]]) w.box(x, y, z, 7, 4, 6, c, { mat: "std:panel", tile: 3 });
  w.box(D.x1 - 7, 0, 100, 10, 8, 30, 0x4a4e57, { mat: "std:corrug", tile: 4 }); w.box(D.x1 - 7, 8, 100, 11, 0.6, 31, IRON, nc);
  w.box(D.x1 - 12.05, 3, 100, 0.1, 1, 20, WARM, gl);
  for (let z = D.bz0 + 10; z < D.z1; z += 22) for (const x of [D.bx0 - 2, D.bx1 + 2]) w.cyl(x, 0, z, 0.5, 0.9, IRON, { col: false, rt: 0.35 });
  for (const [x, z] of [[D.x0 + 2, D.z0 + 2], [D.x1 - 2, D.z0 + 2], [D.x0 + 2, D.z1 - 2], [D.x1 - 2, D.z1 - 2]]) floodMast(w, K, x, 0, z, 18, 45);
}

export function outer(w, K) {
  railhead(w, K);
  cliffBattery(w, K);
  recovery(w, K);
  drydock(w, K);
  lanes(w);
}
