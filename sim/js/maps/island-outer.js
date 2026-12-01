// 화산섬 · 바깥 바다 고리(V1.69 확장, 반경 300 → 400)의 새 구역 4곳과 주 비행로 유도등
//  북   초승달 섬 — 본섬 화산의 기생 화구. 남쪽 화구벽이 무너져 바다가 들어온 둥근 만이라 파도가 없어 잠수정 부선을 띄웠다
//  북동 지열 곶 — 용암 삼각주 앞바다의 식은 용암 대지. 땅속 열이 가까워 지열 발전소와 시추탑이 섰다
//  동   외항 — 본섬은 산호 여울이라 큰 배가 못 닿는다. 앞바다를 메운 부두와 방파제에 보급선이 닿아 활주로로 짐을 넘긴다
//  남서 환초 — 가라앉은 옛 화산 둘레의 산호 고리. 잔잔한 초호에 진주 양식장, 큰 모투에 기상 관측 마스트
// 구조물은 모두 배치 API(w.box 등)로 만들고, 구역 가운데(지름 60m)는 비워 둔다. 임무 장치는 모양만 있다(로직은 돌파 작전 개편 때)
import { WY, CRESCENT, GEO, ATOLL, MOTU, PORT, MOLE_N, MOLE_S } from "./island-terrain.js";
import { M, frame, beam } from "./canyon-kit.js";
import { plume } from "./factory-zones.js";
import { hut, boatParts } from "./island-kit.js";
import { ball } from "./island-detail.js";
import { lane } from "./lanes.js";

const DEG = Math.PI / 180;
const WOOD = 0xa67c4e, WOOD2 = 0x6a4a2c, WHITE = 0xf2f0ea, STEEL = 0x59606a, DARK = 0x2c3138, RED = 0xd9432f, CONC = 0xd4cdbd, YELLOW = 0xe0a52a, BASALT = 0x38343a;
const WO = { mat: "std:wood", tile: 2 }, CO = { mat: "std:concrete", tile: 6 };
const yawOf = (dx, dz) => Math.atan2(dx, dz) / DEG;

// 구역 중심(작전 구역 목록 strikezones.js 와 같은 좌표) — 가운데는 열린 물·터
export const ZONE = {
  crescent: [CRESCENT.x, CRESCENT.z],            // 초승달 만 한가운데 (-68, -322)
  geo: [GEO.x, GEO.z],                           // 지열 발전소 앞마당 (262, -226)
  port: [PORT.x, PORT.z],                        // 외항 정박지 (300, 8)
  atoll: [ATOLL.x, ATOLL.z],                     // 초호 한가운데 (-128, 316)
};

// ── 주 비행로 [x, z] 꺾은선 (폭 22m). 물 위에서는 수면에 띄운다. 바깥 바다를 한 바퀴 잇고, 본섬의 기존 구역에서 살을 낸다 ──
export const LANES = [
  // 용암 전망대(해안 도로 끝) → 용암 삼각주 앞바다 → 지열 곶 앞마당
  { pts: [[150, -140], [176, -172], [208, -198], [236, -210], [258, -224]] },
  // 활주로 → 수상기 잔교 북쪽 → 외항 정박지
  { pts: [[198, 4], [240, 6], [290, 8], [322, 8]] },
  // 외항 → 동쪽 바다 → 지열 곶
  { pts: [[292, -10], [272, -70], [262, -130], [250, -180], [258, -212]] },
  // 외항 → 등대 바위섬
  { pts: [[292, 30], [264, 90], [240, 142], [240, 186]] },
  // 등대 바위섬 → 라군 남쪽 바다 → 환초 북동 물길 → 초호
  { pts: [[226, 200], [200, 270], [150, 300], [60, 306], [-30, 304], [-84, 297], [-112, 312]] },
  // 파란 기지 → 남서 해변 → 환초 북동 물길
  { pts: [[-140, 150], [-122, 205], [-98, 258], [-90, 292], [-112, 312]] },
  // 환초 → 난파선 암초
  { pts: [[-150, 306], [-176, 292], [-226, 242], [-250, 216]] },
  // 난파선 암초 → 서쪽 바다 → 어촌 잔교
  { pts: [[-250, 216], [-298, 176], [-300, 112], [-284, 70]] },
  // 어촌 → 북서 바다 → 시스택
  { pts: [[-284, 24], [-274, -50], [-258, -104], [-240, -130]] },
  // 시스택 → 북쪽 해안 앞바다 → 초승달 만 들머리
  { pts: [[-206, -204], [-170, -226], [-120, -236], [-88, -250], [-70, -270]] },
  // 빨간 기지 → 초승달 만
  { pts: [[-55, -216], [-64, -246], [-68, -272], [-68, -318]] },
  // 초승달 만 들머리 → 북쪽 바다 → 용암 삼각주 끝 → 지열 곶
  { pts: [[-64, -264], [-20, -244], [40, -250], [90, -262], [150, -268], [190, -250], [214, -226], [236, -212]] },
];
// 비행로 위인가(가운데 선에서 m 안쪽) — 식생·소품을 비울 때 쓴다
export function onLane(x, z, m = 14) {
  for (const { pts } of LANES) for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], dx = pts[i + 1][0] - ax, dz = pts[i + 1][1] - az, t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    if (Math.hypot(x - ax - dx * t, z - az - dz * t) < m) return true;
  }
  return false;
}
export function lanes(w) { for (const l of LANES) lane(w, l.pts, { color: 0xffc21a, minY: WY + 0.1 }); }

// 난수(맵의 w.rand 순서를 건드리지 않게 따로 쓴다)
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
// 부품 목록을 정적 배치에 넣는다
function place(w, parts, x, y, z, ry = 0) { const base = M(x, y, z, 1, 1, 1, 0, ry, 0); for (const [g, m, c] of parts) w.mesh(g, m ? base.clone().multiply(m) : base, c, "paint"); }
// 네 다리 철탑(다리·수평재는 충돌, 대각재는 장식)
function lattice(w, x, y, z, h, r0, r1, levels, c1, c2 = c1, t = 0.26) {
  const C = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  for (let lv = 0; lv < levels; lv++) {
    const ya = y + (h * lv) / levels, yb = y + (h * (lv + 1)) / levels, ra = r0 + ((r1 - r0) * lv) / levels, rb = r0 + ((r1 - r0) * (lv + 1)) / levels, col = lv % 2 ? c2 : c1;
    for (let i = 0; i < 4; i++) {
      const [ax, az] = C[i], [bx, bz] = C[(i + 1) % 4];
      beam(w, [x + ax * ra, ya, z + az * ra], [x + ax * rb, yb, z + az * rb], t, col);
      beam(w, [x + ax * rb, yb, z + az * rb], [x + bx * rb, yb, z + bz * rb], t * 0.6, col, { col: false });
      beam(w, [x + ax * ra, ya, z + az * ra], [x + bx * rb, yb, z + bz * rb], t * 0.4, col, { col: false });
    }
  }
}
// 조명 기둥(가장자리용): 기둥 + 빛나는 등갓. 깜빡이지 않는다
function mastLight(w, x, z, h, color = 0xffe2a8, y = w.h(x, z)) {
  w.pipe(x, y - 0.3, z, x, y + h, z, 0.14, DARK);
  w.box(x, y + h, z, 1.8, 0.3, 0.7, color, { mat: "glow", col: false });
}

// ── 북: 초승달 섬 ─────────────────────────────────────────────
function crescent(w, T) {
  const C = CRESCENT, r = rng(11), at = (a, d) => [C.x + Math.cos(a) * d, C.z + Math.sin(a) * d];
  // 임무 장치: 잠수정 부선 — 만 북쪽 벽 밑에 띄운 부선과 A자 크레인, 매달린 노란 잠수정
  const px = C.x, pz = C.z - 35, top = WY + 0.8;
  w.box(px, WY - 0.5, pz, 15, 1.3, 7, 0x4a525c, { mat: "paint" });
  w.box(px, top, pz, 15.4, 0.12, 7.4, YELLOW, { col: false, ao: false });
  w.box(px - 4.6, top, pz - 1.2, 4.2, 2.6, 3.6, WHITE, { mat: "std:panel", tile: 3 });
  w.box(px - 4.6, top + 2.6, pz - 1.2, 4.8, 0.25, 4.2, 0xff7a1a, { col: false });
  for (const s of [-1, 1]) { beam(w, [px + 3 + s * 2.6, top, pz - 2.2], [px + 3, top + 8.6, pz + 5.2], 0.34, YELLOW); beam(w, [px + 3 + s * 2.6, top, pz + 2.6], [px + 3, top + 8.6, pz + 5.2], 0.22, YELLOW, { col: false }); }
  beam(w, [px + 3, top + 8.6, pz + 5.2], [px + 3, top + 3.5, pz + 5.2], 0.1, DARK, { col: false });
  w.pipe(px + 0.6, top + 2.4, pz + 5.2, px + 5.4, top + 2.4, pz + 5.2, 1.15, 0xffc21a);
  w.sph(px + 0.6, top + 2.4, pz + 5.2, 1.15, 0xffc21a, { mat: "paint", col: false }); w.sph(px + 5.4, top + 2.4, pz + 5.2, 1.15, 0x9fd0ff, { mat: "paint", col: false });
  w.box(px + 3, top + 3.4, pz + 5.2, 1.3, 0.9, 1.0, 0xff7a1a, { mat: "paint", col: false });
  w.pipe(px - 6.6, top, pz + 2.8, px - 6.6, top + 6, pz + 2.8, 0.09, WHITE, { col: false }); ball(w, px - 6.6, top + 6.2, pz + 2.8, 0.3, 0xffb04a);
  // 부선에서 화구벽 밑 바위 턱까지 놓은 발판
  w.box(px - 2, top - 0.1, pz - 6.5, 1.6, 0.16, 7, WOOD, { ...WO, col: false });
  T.K.rock(px - 2, pz - 10.5, 2.6, 0x4e4a52);
  // 만 안쪽에 닻을 내린 고깃배와 계류 부표(가장자리)
  { const [bx, bz] = at(0.5, 33); place(w, boatParts("fish", 0xd9772f), bx, WY + 0.2, bz, 40); w.col.addBox(T.V3(bx, WY + 1.2, bz), T.V3(2.6, 1.5, 3.4)); }
  for (const a of [2.2, 2.75, 3.3]) { const [bx, bz] = at(a, 33.5); w.sph(bx, WY + 0.15, bz, 0.7, 0xff7a1a, { mat: "paint", col: false }); }
  // 테두리 꼭대기의 항로 표지(멀리서 보이는 흰·빨강 기둥)와 등
  let best = [0, -1e9]; for (let a = -0.9; a < 0.4; a += 0.05) { const [x, z] = at(a, C.rim); const y = w.h(x, z); if (y > best[1]) best = [a, y]; }
  { const [x, z] = at(best[0], C.rim), y = best[1] - 0.8;
    [[1.5, WHITE], [1.35, RED], [1.2, WHITE]].forEach(([rad, c], i) => w.cyl(x, y + i * 3.4, z, rad, 3.4, c, { rt: rad - 0.15, mat: "paint" }));
    w.cyl(x, y + 10.2, z, 1.7, 0.3, STEEL, { mat: "paint", col: false }); ball(w, x, y + 11.3, z, 0.75, 0xfff0b0); T.KEEP.push([x, z, 5]); }
  // 지름길: 북서 테두리의 낮은 안부, 만 들머리
  { const [x, z] = at(C.notch, C.rim); w.gap("초승달 섬 안부", x, w.h(x, z) + 7, z, yawOf(Math.cos(C.notch), Math.sin(C.notch)), 18, 10, 450); }
  w.gap("초승달 만 들머리", C.x, WY + 7.5, C.z + C.rim - 2, 0, 30, 13, 300);
  // 식생: 바깥 비탈 기슭의 야자수, 테두리의 정글 나무와 덤불
  let n = 0;
  for (let i = 0; i < 400 && n < 16; i++) { const [x, z] = at(r() * 6.283, C.rim + 6 + r() * 16), y = w.h(x, z); if (y > 0.4 && y < 9 && T.clearOf(x, z, 2) && !onLane(x, z)) { T.palm(x, z, 6.5 + r() * 4, undefined, 0, true); n++; } }
  n = 0;
  for (let i = 0; i < 500 && n < 22; i++) { const [x, z] = at(r() * 6.283, C.rim - 3 + r() * 14), y = w.h(x, z); if (y > 14 && T.slope(x, z) < 0.8 && T.clearOf(x, z, 3)) { if (n % 3) T.J.bush(x, z, 0.8 + r() * 0.8); else T.J.round(x, z, 0.8 + r() * 0.6, true); n++; } }
  for (let i = 0; i < 9; i++) { const [x, z] = at(r() * 6.283, C.rim + 19 + r() * 6); if (w.h(x, z) < 0.5) T.K.rock(x, z, 1.4 + r() * 2, 0x4e4a52); }
}

// ── 북동: 지열 곶 ─────────────────────────────────────────────
function geothermal(w, T) {
  const F = frame(w, GEO.x, GEO.z, GEO.ry, 0), y0 = GEO.y, r = rng(23), H = (u, v) => w.h(F.X(u, v), F.Z(u, v));
  // 냉각탑 둘(남동 끝) — 김이 오르는, 멀리서 보이는 표지
  for (const v of [-12.5, 12.5]) {
    const x = F.X(48, v), z = F.Z(48, v), y = H(48, v) - 1.2;
    w.cyl(x, y, z, 7, 10, CONC, { rt: 4.9, ...CO }); w.cyl(x, y + 10, z, 4.9, 12, CONC, { rt: 5.9, ...CO });
    w.cyl(x, y + 21.6, z, 6.05, 0.5, RED, { mat: "paint", col: false });
    plume(w, x, y + 24, z, 6.5, 52, 3, 0xffffff);
  }
  F.gap("냉각탑 사이", 48, y0 + 9, 0, 0, 10, 15, 500);
  // 터빈동(냉각탑 앞)과 증기관
  F.box(35.5, y0 - 0.6, 0, 9, 9.6, 30, 0xdfe6e4, { mat: "std:corrug", tile: 3 });
  F.box(35.5, y0 + 9, 0, 9.8, 0.5, 30.8, 0x2a9d8f, { mat: "paint" });
  F.box(30.95, y0 + 5.6, 0, 0.1, 1.4, 24, 0xff7a1a, { mat: "paint", col: false });
  for (const v of [-9, 0, 9]) F.box(30.95, y0, v, 0.1, 3.6, 4.4, 0x3d6b8c, { mat: "paint", col: false });
  for (const v of [-10, 10]) F.pipe(40, y0 + 3, v, 44, y0 + 3, v * 1.25, 0.8, 0xc9ced4);
  // 난바다 쪽 가장자리를 따라가는 증기 수송관(시추 둔덕 → 터빈동): 낮은 받침대 위, 신축 고리 두 곳
  { const PV = -29, py = y0 + 1.5, c = 0xc9ced4; let pu = -36;
    for (const [a, b] of [[-36, -14], [-8, 10], [16, 31]]) {
      F.pipe(a, py, PV, b, py, PV, 0.55, c);
      if (a !== pu) { F.pipe(pu, py, PV, pu, py + 2.6, PV, 0.55, c); F.pipe(pu, py + 2.6, PV, a, py + 2.6, PV, 0.55, c); F.pipe(a, py + 2.6, PV, a, py, PV, 0.55, c); }
      pu = b;
    }
    for (let u = -34; u <= 30; u += 8) F.box(u, H(u, PV) - 0.4, PV, 0.5, py - H(u, PV) + 0.2, 1.6, STEEL, { col: false });
    F.pipe(31, py, PV, 31, py, -15, 0.55, c); F.pipe(-36, py, PV, -40, H(-41, -14) + 1.2, -14, 0.55, c); }
  // 임무 장치: 지열 시추탑 — 둔덕 위의 붉고 흰 시추탑과 지열정 3기, 기수 분리기
  { const ky = H(-48, 0), x = F.X(-48, 0), z = F.Z(-48, 0);
    lattice(w, x, ky - 0.5, z, 27, 3.6, 1.1, 6, RED, WHITE, 0.3);
    w.box(x, ky + 26.5, z, 3, 1.2, 3, DARK, { mat: "paint" }); w.pipe(x, ky + 27.7, z, x, ky + 32, z, 0.1, WHITE, { col: false }); ball(w, x, ky + 32.3, z, 0.4, 0xff3030);
    w.box(x, ky - 0.4, z, 9, 0.9, 9, 0x6d7683, { mat: "paint" }); w.pipe(x, ky + 0.5, z, x, ky + 22, z, 0.22, 0x8a9098, { col: false });
    for (const v of [-8, 0, 8]) {
      const wy = H(-41, v);
      F.cyl(-41, wy - 0.3, v, 0.55, 2.4, 0x3f7fb5, { mat: "paint" }); F.box(-41, wy + 1.1, v, 0.5, 0.5, 2.6, 0x3f7fb5, { mat: "paint", col: false });
      F.box(-41, wy + 2.1, v, 1.1, 0.25, 1.1, RED, { mat: "paint", col: false });
    }
    for (const v of [-9.5, 9.5]) { const sy = H(-54, v); F.pipe(-57, sy + 1.6, v, -51, sy + 1.6, v, 1.3, WHITE); for (const u of [-56, -52]) F.box(u, sy - 0.3, v, 0.5, 1.2, 2.2, STEEL, { col: false }); }
    F.gap("시추탑 다리 사이", -48, ky + 2.4, 0, 0, 5.4, 4.4, 700); }
  // 소음기 굴뚝(난바다 쪽 가장자리): 남는 증기를 뿜는다. 섬 쪽 가장자리는 비행로 셋이 들어오므로 비워 둔다
  { const x = F.X(-29, -22), z = F.Z(-29, -22), y = w.h(x, z) - 0.5;
    w.cyl(x, y, z, 1.9, 12, 0xb9bec4, { mat: "paint" }); w.cyl(x, y + 12, z, 2.5, 3, DARK, { mat: "paint" });
    plume(w, x, y + 16, z, 4.5, 36, 3, 0xf4f8ff); }
  // 사무 컨테이너(터빈동 옆), 조명 기둥
  w.container(F.X(39, 24), H(39, 24) - 0.2, F.Z(39, 24), GEO.ry, 0xf2f0ea, 9);
  w.box(F.X(39, 24), H(39, 24) + 1.2, F.Z(39, 24), 9.06, 0.5, 2.5, 0xff7a1a, { ry: GEO.ry, col: false });
  for (const [u, v] of [[22, -31.5], [-22, -31.5], [45, 27]]) mastLight(w, F.X(u, v), F.Z(u, v), 10);
  // 물가의 현무암 바위
  for (let i = 0; i < 16; i++) { const a = r() * 6.283, e = 1.02 + r() * 0.16, x = F.X(Math.cos(a) * GEO.hu * e, Math.sin(a) * GEO.hv * e), z = F.Z(Math.cos(a) * GEO.hu * e, Math.sin(a) * GEO.hv * e); if (w.h(x, z) < 2.5) T.K.rock(x, z, 1.5 + r() * 2.4, [0x3a363c, 0x2e2a30, 0x4a4248][i % 3]); }
  // 마당의 헬기장 표시(평면 — 충돌 없음)
  w.cyl(GEO.x, y0 + 0.02, GEO.z, 7, 0.08, 0x4a4d55, { mat: "std:asphalt", col: false, ao: false });
  w.box(GEO.x, y0 + 0.11, GEO.z, 3.6, 0.02, 0.6, WHITE, { ry: GEO.ry, col: false, ao: false });
  for (const s of [-1.5, 1.5]) w.box(F.X(s, 0), y0 + 0.11, F.Z(s, 0), 0.6, 0.02, 3.6, WHITE, { ry: GEO.ry, col: false, ao: false });
}

// ── 동: 외항 ─────────────────────────────────────────────────
function port(w, T) {
  const Q = PORT.quay, y = PORT.y, flatO = { col: false, ao: false };
  w.box(Q.x, y - 0.06, Q.z, Q.hx * 2 - 1, 0.12, Q.hz * 2 - 1, 0xbdb8aa, { mat: "std:concrete", tile: 8, ...flatO });
  w.box(Q.x - Q.hx + 1.2, y + 0.07, Q.z, 0.5, 0.02, Q.hz * 2 - 4, YELLOW, flatO);
  // 보급 화물선(안벽에 댄 60m 급): 붉은 흘수선과 남색 선체, 선미의 흰 선교, 갑판의 화물창
  const sx = 343, sz = 8, deck = WY + 4.6, NAVY = 0x24303c;
  w.box(sx, WY - 1.8, sz, 11, 2.8, 56, 0x8a2f25, { mat: "paint" }); w.box(sx, WY + 1.0, sz, 11.2, 3.6, 56, NAVY, { mat: "paint" });
  for (const s of [-1, 1]) { w.box(sx + s * 2.75, WY - 1.8, sz - 31.5, 6.2, 2.8, 12, 0x8a2f25, { mat: "paint", ry: s * -24, col: false }); w.box(sx + s * 2.75, WY + 1.0, sz - 31.5, 6.3, 4.4, 12, NAVY, { mat: "paint", ry: s * -24 }); }
  w.box(sx, deck, sz, 10.4, 0.2, 55, 0x7a3a2c, { mat: "paint", col: false });
  w.box(sx, deck, sz + 21, 9.6, 7.6, 10, WHITE, { mat: "std:panel", tile: 3 }); w.box(sx, deck + 7.6, sz + 19.6, 11.6, 2.6, 6, WHITE, { mat: "paint" });
  w.box(sx, deck + 8.5, sz + 16.55, 10.6, 1.0, 0.1, 0x27343e, { col: false }); w.box(sx, deck + 10.2, sz + 19.6, 12, 0.25, 6.6, RED, { mat: "paint", col: false });
  w.box(sx, deck + 7.6, sz + 24.6, 3, 5.6, 3.4, RED, { mat: "paint" }); w.box(sx, deck + 13.2, sz + 24.6, 3.2, 0.9, 3.6, DARK, { mat: "paint", col: false });
  w.pipe(sx, deck + 10.4, sz + 18, sx, deck + 16, sz + 18, 0.1, WHITE, { col: false }); ball(w, sx, deck + 16.2, sz + 18, 0.3, 0xffe2a8);
  w.pipe(sx, deck, sz - 24, sx, deck + 9, sz - 24, 0.16, WHITE); ball(w, sx, deck + 9.2, sz - 24, 0.28, 0xffe2a8);
  for (const [dz, open] of [[-15, false], [-2, true], [10, false]]) {
    w.box(sx, deck, sz + dz, 8.2, open ? 0.5 : 1.1, 10, open ? 0x1c2026 : 0x5a6672, { mat: "paint", col: !open });
    if (!open) for (const [dx, c] of [[-2.2, 0x2f8fd0], [2.2, 0xd9772f]]) w.container(sx + dx, deck + 1.1, sz + dz, 90, c, 9);
  }
  w.gap("화물선과 안벽 사이", (sx + 5.6 + Q.x - Q.hx) / 2, 2.6, sz, 0, 4.4, 4.6, 700);
  // 임무 장치: 부두 크레인 — 문형 다리 위의 기계실과 긴 지브, 화물창 위에 매달린 컨테이너
  const cx = 362, cz = 6, G = 5.2;
  for (const [dx, dz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) beam(w, [cx + dx * G, y, cz + dz * G], [cx + dx * (G - 0.8), y + 12, cz + dz * (G - 0.8)], 0.8, YELLOW);
  w.box(cx, y + 12, cz, 11, 0.9, 11, YELLOW, { mat: "paint" });
  w.gap("부두 크레인 다리 사이", cx, y + 6, cz, 0, 8, 10, 500); w.gap("부두 크레인 다리 사이", cx, y + 6, cz, 90, 8, 10, 500);
  w.box(cx + 1.5, y + 12.9, cz, 7, 5, 6, 0x3d6b8c, { mat: "std:corrug", tile: 3 }); w.box(cx - 2.4, y + 14.2, cz, 0.9, 2.2, 3.6, 0x9fd0ff, { mat: "glass", col: false });
  lattice(w, cx + 1.5, y + 17.9, cz, 14, 2.2, 0.8, 3, RED, WHITE, 0.3);
  const tip = [sx - 1, y + 39, cz], foot = [cx - 1.5, y + 18.5, cz], apex = [cx + 1.5, y + 32, cz];
  for (const s of [-1.1, 1.1]) beam(w, [foot[0], foot[1], cz + s], [tip[0], tip[1], cz + s * 0.3], 0.5, YELLOW);
  for (let i = 1; i < 6; i++) { const k = i / 6; beam(w, [foot[0] + (tip[0] - foot[0]) * k, foot[1] + (tip[1] - foot[1]) * k, cz - 1.1 + 0.8 * k], [foot[0] + (tip[0] - foot[0]) * k, foot[1] + (tip[1] - foot[1]) * k, cz + 1.1 - 0.8 * k], 0.22, YELLOW, { col: false }); }
  beam(w, apex, tip, 0.12, DARK, { col: false }); beam(w, apex, [cx + 7, y + 19, cz], 0.3, YELLOW, { col: false });
  w.box(cx + 7, y + 17.9, cz, 3, 2.6, 5, DARK, { mat: "paint" });
  ball(w, apex[0], apex[1] + 0.6, apex[2], 0.4, 0xff3030); ball(w, tip[0], tip[1] + 0.5, tip[2], 0.35, 0xff3030);
  beam(w, tip, [tip[0], deck + 9.2, cz], 0.1, DARK, { col: false });
  w.container(tip[0], deck + 6.6, cz, 90, 0xff7a1a, 9);
  // 창고 두 동(동쪽 가장자리), 연료 탱크, 컨테이너 야적장, 조명 기둥
  for (const [z, c] of [[-16, 0xe4dfd0], [26, 0xd8e0d8]]) {
    w.box(380, y, z, 9, 6.4, 24, c, { mat: "std:corrug", tile: 3 });
    for (const s of [-1, 1]) w.box(380 + s * 2.4, y + 7.3, z, 5.3, 0.3, 25, 0xd9532f, { mat: "std:corrug", tile: 3, rz: s * -20, col: false });
    w.box(375.45, y, z, 0.1, 4.6, 6, 0x3d6b8c, { mat: "paint", col: false });
  }
  for (const x of [366, 377]) { w.cyl(x, y, 47, 4.4, 7, WHITE, { mat: "paint" }); w.cyl(x, y + 7, 47, 4.4, 1.1, WHITE, { rt: 1.2, mat: "paint", col: false }); w.cyl(x, y + 3, 47, 4.5, 1, RED, { mat: "paint", col: false }); }
  [[362, -32, 0, 0xb5452f], [362, -29.4, 0, 0x2f8fd0], [362, -32, 1, 0xd9a441], [370, -26, 0, 0x3d8b5a], [366, -20, 0, 0xb5452f]].forEach(([x, z, lv, c]) => w.container(x, y + lv * 2.6, z, 0, c));
  for (const z of [-34, 22, 50]) mastLight(w, 357.5, z, 12, 0xffe2a8, y);
  // 방파제 끝의 항구 표지등(북: 초록, 남: 빨강)과 방파제 안쪽에 묶인 배
  for (const [[x, z], c] of [[MOLE_N[3], 0x35b06a], [MOLE_S[3], RED]]) {
    const by = w.h(x, z) - 0.6; w.cyl(x, by, z, 1.2, 6.5, WHITE, { rt: 0.9, mat: "paint" }); w.cyl(x, by + 2.4, z, 1.16, 1.6, c, { rt: 1.02, mat: "paint", col: false }); ball(w, x, by + 7.2, z, 0.55, c);
  }
  place(w, boatParts("fish", 0x2a9d8f), 330, WY + 0.2, 74, 80); w.col.addBox(T.V3(330, WY + 1.2, 74), T.V3(4.4, 1.5, 1.6));
  place(w, boatParts("fish", 0xffc23a), 334, WY + 0.2, -60, -75); w.col.addBox(T.V3(334, WY + 1.2, -60), T.V3(4.4, 1.5, 1.6));
  T.KEEP.push([Q.x, Q.z, 50]);
}

// ── 남서: 환초 ───────────────────────────────────────────────
function atoll(w, T) {
  const A = ATOLL, r = rng(37), at = (a, d) => [A.x + Math.cos(a) * d, A.z + Math.sin(a) * d];
  // 큰 모투의 기상 관측 마스트(멀리서 보이는 표지)와 관측 오두막
  { const [x, z] = MOTU, y = w.h(x, z);
    lattice(w, x, y - 0.4, z, 36, 2.4, 0.5, 8, RED, WHITE, 0.22);
    w.pipe(x, y + 35.6, z, x, y + 40, z, 0.08, WHITE, { col: false }); ball(w, x, y + 40.3, z, 0.4, 0xff3030);
    w.box(x, y + 30, z, 3.4, 0.14, 0.14, WHITE, { col: false }); for (const s of [-1.7, 1.7]) w.sph(x + s, y + 30.3, z, 0.3, WHITE, { mat: "paint", col: false });
    for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.4; beam(w, [x, y + 24, z], [x + Math.cos(a) * 11, w.h(x + Math.cos(a) * 11, z + Math.sin(a) * 11), z + Math.sin(a) * 11], 0.06, DARK, { col: false }); }
    w.gap("관측 마스트 다리 사이", x, y + 2.4, z, 0, 3.6, 3.6, 800);
    hut(w, x + 8, w.h(x + 8, z + 4) + 0.2, z + 4, 4, 3.4, 20, { wall: 0xe9e2d2, roof: 0x9a3a2a, h: 2.4 });
    w.box(x - 7, w.h(x - 7, z + 3), z + 3, 1.2, 1.5, 1.2, WHITE, { mat: "paint" }); w.box(x - 7, w.h(x - 7, z + 3) + 1.5, z + 3, 1.5, 0.12, 1.5, WHITE, { col: false });
    T.KEEP.push([x, z, 5], [x + 8, z + 4, 5], [x - 7, z + 3, 2]); }
  // 임무 장치: 진주 양식장 — 초호 동쪽 가장자리의 말뚝 작업장(권양기 틀)과 줄지어 뜬 부표
  { const [x, z] = at(0.35, 37), top = 1.0;
    w.box(x, top - 0.25, z, 10, 0.25, 8, WOOD, WO);
    for (const dx of [-4.4, 0, 4.4]) for (const dz of [-3.4, 3.4]) w.pipe(x + dx, -3.6, z + dz, x + dx, top + (dz > 0 ? 0.9 : 0), z + dz, 0.16, WOOD2, { mat: "std" });
    hut(w, x + 2.4, top, z + 0.6, 4, 4.4, 0, { open: true, h: 2.6 });
    for (const s of [-1, 1]) beam(w, [x - 3.6, top, z + s * 2.2], [x - 5.6, top + 4.6, z], 0.18, WOOD2);
    beam(w, [x - 5.6, top + 4.6, z], [x - 5.6, WY + 0.4, z], 0.05, DARK, { col: false });
    w.box(x - 5.6, WY - 0.3, z, 1.4, 0.7, 1.4, 0x2a2e36, { mat: "paint", col: false });
    w.box(x - 1.8, top, z - 2.6, 1.4, 0.9, 1.0, 0x2f8fd0, { mat: "paint", col: false }); w.box(x - 0.2, top, z - 2.8, 1.0, 0.7, 1.0, 0xf2f0ea, { mat: "paint", col: false });
    w.pipe(x + 4.6, top, z - 3.6, x + 4.6, top + 4.2, z - 3.6, 0.07, WHITE, { col: false }); ball(w, x + 4.6, top + 4.4, z - 3.6, 0.26, 0xffe2a8);
    w.gap("진주 양식장 작업장 아래", x, WY + 0.95, z, 0, 3.8, 1.7, 900);
    for (const d of [33, 37.5]) for (let a = 0.72; a < 1.62; a += 0.085) { const [bx, bz] = at(a, d); ball(w, bx, WY + 0.12, bz, 0.42, Math.round(a / 0.085) % 3 ? 0x1c2026 : 0xff7a1a, "paint"); }
    place(w, boatParts("canoe", 0x2a9d8f), x - 1, WY + 0.1, z + 6.2, 84); }
  // 남쪽 안쪽 물가의 수상 오두막 두 채(일꾼 숙소)
  for (const a of [1.78, 2.12]) {
    const [x, z] = at(a, 38.5), [sx, sz] = at(a, 46);
    hut(w, x, 1.3, z, 5.2, 5.2, -a / DEG + 90, { stilt: 5.4, roof: 0xb8964a, wall: 0xc9a468 });
    beam(w, [x + (sx - x) * 0.4, 0.98, z + (sz - z) * 0.4], [sx, Math.max(w.h(sx, sz), 0.4), sz], 0.16, WOOD, { tw: 1.5, mat: "std:wood" });
  }
  // 북동 물길(지름길 표시)과 물길 어귀의 표지 말뚝
  { const a = A.pass[0], [x, z] = at(a, A.r); w.gap("환초 물길", x, WY + 5.5, z, yawOf(Math.cos(a), Math.sin(a)), 24, 10, 300);
    for (const s of [-0.36, 0.36]) { const [mx, mz] = at(a + s, A.r + 1); w.pipe(mx, -4, mz, mx, 3.2, mz, 0.14, WOOD2, { mat: "std" }); ball(w, mx, 3.5, mz, 0.3, s < 0 ? 0x35b06a : 0xff3030); } }
  // 모투의 야자수와 덤불(서쪽 — 난파선으로 가는 비행로 — 과 북동 물길은 비운다)
  let n = 0;
  for (let i = 0; i < 600 && n < 30; i++) {
    const a = r() * 6.283, [x, z] = at(a, A.r - 6 + r() * 12), y = w.h(x, z), da = Math.atan2(Math.sin(a - 3.5), Math.cos(a - 3.5));
    if (y < 0.3 || Math.abs(da) < 0.42 || !T.clearOf(x, z, 2) || onLane(x, z)) continue;
    if (n % 4 === 3) T.J.bush(x, z, 0.6 + r() * 0.5); else T.palm(x, z, 6 + r() * 4.5, undefined, 0, n % 2 === 0);
    n++;
  }
  for (let i = 0; i < 5; i++) { const a = r() * 6.283, [x, z] = [MOTU[0] + Math.cos(a) * (6 + r() * 6), MOTU[1] + Math.sin(a) * (6 + r() * 6)]; if (T.clearOf(x, z, 1.5)) T.palm(x, z, 7 + r() * 4); }
  for (let i = 0; i < 8; i++) { const [x, z] = at(r() * 6.283, A.r + 12 + r() * 8); if (w.h(x, z) < -1.2) T.K.rock(x, z, 1.2 + r() * 1.6, 0x8a8478); }
}

// 바깥 고리 전체. T: { K(식생 도구), J(정글 식생 도구), palm, KEEP, clearOf, slope, V3 }
export function outer(w, T) {
  crescent(w, T);
  geothermal(w, T);
  port(w, T);
  atoll(w, T);
  lanes(w);
}
