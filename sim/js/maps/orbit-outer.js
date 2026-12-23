// 궤도 요새 아크라이트 · 바깥 갑판(확장, 반경 230 → 310)의 새 구역 4곳과 주 비행로 유도등
//  요새의 네 모서리(깎인 변) 바깥에 판을 하나씩 매달고, 26 m 폭 척추 다리(경사로)로 주 갑판과 잇는다. 판마다 높이가 다르다
//  북동 결정 광산   — 에일 결정이 박힌 소행성을 붙잡아 닻줄로 묶어 둔 채굴 판(위층 +12 m). 북동 감염은 이 다리를 타고 번졌다
//  남동 호위함 조선대 — 도킹 구역 옆의 조선대(아래층 −12 m). 크레인 세 틀 아래 반쯤 지은 호위함이 누워 있다
//  남서 태양돛 배열 — 주포대에 전력을 대는 돛대와 거대한 태양돛(위층 +8 m). 남쪽 햇빛 쪽으로 편다
//  북서 화물 고리   — 격납고 옆 화물 환적 판(아래층 −8 m). 회전 선반 고리와 화물 사출기, 바깥에 떠 있는 화물 고리 정거장
// 구조물은 모두 배치 API(w.box 등)로 만들고, 구역 가운데(지름 60 m)는 비워 둔다. 임무 장치는 모양만 있다(로직은 돌파 작전 개편 때)
// 기존 소품 배치가 흔들리지 않게 w.rand 는 쓰지 않는다. 표지등은 깜빡이지 않는다
import * as THREE from "../../vendor/three.module.min.js";
import { M, beam, ring, octa, ball, lattice, dish, V3, DEG, prism, arch, shard, addFloor,
  WH, HULL, HULL2, STEEL, DARK, INK, NAVY, ORG, YEL, RED, AMB, CYA, CYA2, GRN, VIO, VIO2, PINK, FLESH } from "./orbit-kit.js";
import { lane as guideLane } from "./lanes.js";

const LANE = 0x7dffb0, GOLD = 0xe8c060, CELL = 0x1f3f8f, ROCK = 0x75726f, ROCK2 = 0x8d8a86, PRIMER = 0xb5482e;
const pt = { mat: "paint" }, nc = { mat: "paint", col: false }, pn = { mat: "std:panel", tile: 6 }, pnc = { mat: "std:panel", tile: 6, col: false }, gl = { mat: "glow", col: false };

// 판의 범위(부호를 뗀 좌표): 안쪽 214 ~ 바깥 344. 비행 한계는 308 이라 그 밖은 배경이다. 주 갑판 쪽 모서리는 X + Z ≥ CUT 로 깎는다
const P0 = 214, P1 = 344, CUT = 480, MOUTH = 210, BW = 26;
// 구역: s 모서리 부호 · y 판 높이 · c 구역 중심(열린 터)
export const ZONE = {
  mine: { s: [1, -1], y: 12, c: [262, -262] },
  yard: { s: [1, 1], y: -12, c: [262, 262] },
  sail: { s: [-1, 1], y: 8, c: [-262, 262] },
  cargo: { s: [-1, -1], y: -8, c: [-268, -268] },
};
// 높이 함수에 판과 다리를 등록한다(모듈을 불러올 때 한 번)
for (const z of Object.values(ZONE)) {
  const [sx, sz] = z.s;
  addFloor({ x0: Math.min(sx * P0, sx * P1), x1: Math.max(sx * P0, sx * P1), z0: Math.min(sz * P0, sz * P1), z1: Math.max(sz * P0, sz * P1), y: z.y, cut: [sx, sz, CUT] });
  z.bridge = addFloor({ a: [sx * (MOUTH - 2), sz * (MOUTH - 2)], b: [sx * 241, sz * 241], hw: BW / 2, ya: 0, yb: z.y, r0: 5, r1: 4 });
}

// ── 주 비행로 [x, z] 꺾은선 (폭 22 m): 순환 도로의 대각 지점 → 모서리 아치 → 척추 다리 → 구역 ──
export const LANES = [
  [[95, -95], [203, -203], [250, -250]],                                // 순환 도로 북동 → 감염 구역 한가운데 → 결정 광산
  [[95, 95], [203, 203], [250, 250]],                                   // 순환 도로 남동 → 셔틀 패드 동쪽 → 호위함 조선대
  [[-95, 95], [-203, 203], [-250, 250]],                                // 순환 도로 남서 → 파란 기지 남쪽 → 태양돛 배열
  [[-95, -95], [-128, -140], [-196, -160], [-203, -201], [-254, -254]], // 순환 도로 북서 → 방열판과 격납고 사이 → 화물 고리
];
export function lanes(w) { for (const l of LANES) guideLane(w, l, { color: LANE }); }
// 비행로 중심선까지의 거리(소품 배치가 비행로를 피하게)
export function laneDist(x, z) {
  let best = 1e9;
  for (const L of LANES) for (let i = 0; i < L.length - 1; i++) {
    const [ax, az] = L[i], [bx, bz] = L[i + 1], dx = bx - ax, dz = bz - az, t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return best;
}

// 두 점을 잇는 판(윗면이 a → b 선에 놓인다). 대각·경사 방향에서도 눕지 않는다
function plank(w, a, b, width, thick, color, o = {}) {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], L = Math.hypot(dx, dy, dz);
  w.box((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - thick, (a[2] + b[2]) / 2, width, thick, L, color, { ry: Math.atan2(dx, dz) / DEG, rx: -Math.asin(dy / L) / DEG, col: false, mat: "paint", ...o });
}
// 위를 보는 평평한 다각형(볼록)
function flat(pts, y) {
  const pos = [], uv = [], n = pts.length;
  let cx = 0, cz = 0; for (const p of pts) { cx += p[0] / n; cz += p[1] / n; }
  for (let i = 0; i < n; i++) {
    let a = pts[i], b = pts[(i + 1) % n];
    if ((a[1] - cz) * (b[0] - cx) - (a[0] - cx) * (b[1] - cz) < 0) [a, b] = [b, a];   // 법선이 위를 보게
    pos.push(cx, y, cz, a[0], y, a[1], b[0], y, b[1]); uv.push(cx / 8, cz / 8, a[0] / 8, a[1] / 8, b[0] / 8, b[1] / 8);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals(); g.computeBoundingBox();
  return g;
}
// 꺼지지 않는 표지등: 가는 기둥 + 빛나는 구
function beacon(w, x, y, z, h, color, r = 0.8) { w.pipe(x, y, z, x, y + h, z, 0.16, STEEL, { col: false }); ball(w, x, y + h + r * 0.6, z, r, color); }
// 투광등: 기둥 + 등판 + 바닥 빛 웅덩이(가운데 쪽으로)
function flood(w, x, y, z, cx, cz, color = 0xdfeaff, h = 12) {
  w.pipe(x, y, z, x, y + h, z, 0.22, DARK);
  w.box(x, y + h, z, 2.4, 0.8, 2.4, color, gl);
  w.pool(x + (cx - x) * 0.45, y + 0.1, z + (cz - z) * 0.45, 14, color, 0.13);
}

// ── 판 하나: 윗면 + 옆벽 + 용골, 가장자리 경고 띠, 가운데 전투 터 표시 ──
function slab(w, Z, tone, accent) {
  const [sx, sz] = Z.s, Y = Z.y, F = (X, ZZ) => [sx * X, sz * ZZ];
  const poly = [F(CUT - P0, P0), F(P1, P0), F(P1, P1), F(P0, P1), F(P0, CUT - P0)];
  w.mesh(flat(poly, Y), new THREE.Matrix4(), tone, "std:panel");
  const cx = sx * (P0 + P1) / 2, cz = sz * (P0 + P1) / 2, loc = poly.map((p) => [p[0] - cx, p[1] - cz]);
  w.mesh(prism(loc, Y, Y - 4, 1, 1), M(cx, 0, cz), DARK, "paint");
  w.mesh(prism(loc, Y - 4, Y - 20, 1, 1), M(cx, 0, cz), HULL2, "std:panel");
  w.mesh(prism(loc, Y - 20, Y - 23, 1, 0.97), M(cx, 0, cz), NAVY, "paint");
  w.mesh(prism(loc, Y - 23, Y - 42, 0.97, 0.6, true), M(cx, 0, cz), STEEL, "std:panel");
  // 판 색 구획(40 m 남짓)과 닿을 수 있는 변의 경고 띠·창문 띠
  for (const [X, ZZ, sxz, c] of [[240, 302, [44, 76], 0x6c7380], [302, 240, [76, 44], 0x818894], [322, 322, [40, 40], 0x646b78]]) { const [x, z] = F(X, ZZ); w.box(x, Y, z, sxz[0], 0.05, sxz[1], c, { mat: "std:panel", tile: 8, col: false, ao: false }); }
  for (const [a, b] of [[F(P0, CUT - P0), F(P0, 310)], [F(CUT - P0, P0), F(310, P0)]]) {
    const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2, L = Math.hypot(b[0] - a[0], b[1] - a[1]), alongX = Math.abs(b[0] - a[0]) > 1;
    w.box(mx, Y, mz, alongX ? L : 1.4, 0.7, alongX ? 1.4 : L, YEL, { mat: "std:hazard", tile: 2, col: false, ao: false });
    const ox = alongX ? 0 : -sx * 0.9, oz = alongX ? -sz * 0.9 : 0;
    for (let k = 0; k < 4; k++) { const u = (k + 0.5) / 4 - 0.5; w.box(mx + (alongX ? u * L : ox), Y - 10, mz + (alongX ? oz : u * L), alongX ? L / 4 - 5 : 0.3, 0.9, alongX ? 0.3 : L / 4 - 5, accent, gl); }
  }
  // 전투 터: 지름 60 m 원과 십자
  const [ox, oz] = Z.c;
  ring(w, ox, Y + 0.12, oz, 30, 0.16, accent, { pitch: 90, col: false, mat: "glow", seg: 48 });
  ring(w, ox, Y + 0.1, oz, 12, 0.12, WH, { pitch: 90, col: false, seg: 32 });
  w.box(ox, Y + 0.04, oz, 16, 0.05, 0.8, WH, { col: false, ao: false }); w.box(ox, Y + 0.04, oz, 0.8, 0.05, 16, WH, { col: false, ao: false });
  return { Y, F, G: (X, ZZ, dy = 0) => [sx * X, Y + dy, sz * ZZ], c: [ox, oz] };
}

// ── 척추 다리: 주 갑판의 깎인 변 가운데 → 판의 깎인 변. 바닥판 + 옆 턱 + 아래 척추관, 들머리에 트러스 아치 ──
function bridge(w, K, Z, accent, name, span = 32) {
  const [sx, sz] = Z.s, Y = Z.y, f = Z.bridge, L = f.L, at = (u, v, y) => [f.a[0] + f.ux * u + f.uz * v, y, f.a[1] + f.uz * u - f.ux * v];
  const segs = [[0, f.r0, 0, 0], [f.r0, L - f.r1, 0, Y], [L - f.r1, L, Y, Y]];
  for (const [u0, u1, y0, y1] of segs) {
    plank(w, at(u0, 0, y0), at(u1, 0, y1), BW, 1.4, HULL2, { mat: "std:panel", tile: 6 });
    plank(w, at(u0, 0, y0 + 0.04), at(u1, 0, y1 + 0.04), 9, 0.05, 0x3c414c, { ao: false });
    for (const s of [-1, 1]) {
      plank(w, at(u0, s * (BW / 2 - 0.6), y0 + 0.8), at(u1, s * (BW / 2 - 0.6), y1 + 0.8), 1.2, 0.8, DARK);
      plank(w, at(u0, s * (BW / 2 - 0.6), y0 + 1.0), at(u1, s * (BW / 2 - 0.6), y1 + 1.0), 0.5, 0.2, accent, { mat: "glow" });
    }
  }
  // 아래 척추관 두 가닥과 가로 늑재
  for (const s of [-1, 1]) w.pipe(...at(-4, s * 7, -6), ...at(L + 4, s * 7, Y - 6), 2.4, s > 0 ? HULL : STEEL, { col: false });
  for (let k = 1; k < 5; k++) { const u = (k / 5) * L, y = f.ya + (Y - f.ya) * Math.min(1, Math.max(0, (u - f.r0) / (L - f.r0 - f.r1))); plank(w, at(u, -BW / 2, y - 1.4), at(u, BW / 2, y - 1.4), 1.6, 5, DARK); }
  // 들머리 아치(주 갑판 위, 깎인 변에서 9 m 안쪽)
  arch(w, K, sx * (MOUTH - 9), sz * (MOUTH - 9), span, 20, 45 * sx * sz, { name, light: accent, accent: ORG, pts: 350 });
  for (const s of [-1, 1]) { const p = at(L + 1.5, s * (BW / 2 + 1.5), Y); beacon(w, p[0], Y, p[2], 8, accent, 0.9); }
}

// ── 북동: 결정 광산 ──────────────────────────────────────────
function mine(w, K) {
  const Z = ZONE.mine, { Y, F, G, c } = slab(w, Z, 0x6b6f80, VIO2);
  bridge(w, K, Z, VIO2, "광산 다리 아치 아래");
  // 랜드마크: 닻줄로 묶은 소행성(바깥 모서리)과 그 위에 솟은 에일 결정 첨탑
  const R = (X, ZZ, y, rx, ry, rz, col, k, colr = 0) => { const [x, z] = F(X, ZZ); w.blob(x, Y + y, z, rx, ry, rz, col, { mat: "std:rock", grad: [0.6, 1.1], col: false, ry: k * 47, k: k % 3 }); if (colr) w.col.addSphere(V3(x, Y + y, z), colr); };
  R(336, 336, 16, 46, 40, 46, ROCK, 0, 38); R(318, 318, 12, 24, 22, 24, ROCK2, 1, 22); R(304, 332, 6, 20, 14, 18, ROCK, 2, 14); R(332, 302, 8, 18, 16, 20, 0x6b6560, 3, 15);
  R(303, 303, 3, 9, 7, 9, ROCK2, 4, 7); R(300, 322, 2, 8, 5, 7, ROCK, 5); R(323, 298, 2, 7, 5, 8, ROCK2, 6);
  { const [x, z] = F(320, 320);
    shard(w, x, Y + 30, z, 7, 84, 7, 40, 0xa860ff);
    shard(w, x + 9, Y + 30, z + 4, 3.6, 62, 16, 110, VIO2, { mat: "glow" }); shard(w, x - 5, Y + 30, z - 9, 2.2, 38, 24, 250, PINK, { mat: "glow" });
    shard(w, x - 10, Y + 26, z + 8, 3.4, 40, 30, 330, 0x7a3cf0); shard(w, x + 6, Y + 28, z - 11, 3, 34, 34, 190, 0x9b45f5);
    ring(w, x, Y + 96, z, 7, 0.7, VIO2, { pitch: 83, yaw: 40, col: false, mat: "glow", seg: 32 }); ball(w, x - 8, Y + 118, z + 6, 2.2, VIO2);
    ring(w, x, Y + 62, z, 10, 0.8, VIO2, { pitch: 83, yaw: 40, col: false, mat: "glow", seg: 32 });   // 첨탑 허리의 채취 고리(멀리서 보이는 표지)
    w.pool(x - 16 * Z.s[0], Y + 0.1, z - 16 * Z.s[1], 34, VIO, 0.3);
  }
  // 닻줄: 판 가장자리 닻 기둥 → 소행성
  for (const [X, ZZ, tx, tz, ty] of [[296, 250, 318, 296, 24], [250, 296, 296, 318, 22], [300, 300, 322, 322, 34]]) {
    const [x, z] = F(X, ZZ), [qx, qz] = F(tx, tz);
    w.box(x, Y, z, 4, 3, 4, DARK, pt); w.box(x, Y + 3, z, 4.4, 0.5, 4.4, ORG, nc);
    beam(w, [x, Y + 3, z], [qx, Y + ty, qz], 1.1, STEEL, { col: false });
  }
  // 시추탑(북쪽 가장자리): 격자탑 + 시추관 + 꼭대기 표지등
  { const [x, z] = F(232, 300);
    w.box(x, Y, z, 13, 1.6, 13, DARK, pt);
    lattice(w, x, Y + 1.6, z, 4.5, 46, 7, ORG, { color2: WH, t: 0.6, open: "x" });
    w.pipe(x, Y + 1.6, z, x, Y + 50, z, 0.6, STEEL); w.box(x, Y + 47.6, z, 10.5, 1, 10.5, DARK, pt); w.box(x, Y + 48.6, z, 4.5, 3, 4.5, WH, nc);
    for (const yy of [18, 34]) w.box(x, Y + yy, z, 9.4, 1, 9.4, VIO2, gl);
    beacon(w, x, Y + 51.6, z, 6, VIO2, 1.4);
    w.box(x, Y, z + Z.s[1] * 12, 7, 5, 8, HULL2, pn); w.box(x - Z.s[0] * 3.6, Y + 2.4, z + Z.s[1] * 12, 0.2, 1.2, 5, CYA, gl);
  }
  // 임무 장치: 결정 코어 채취기(동쪽 가장자리) — 죔쇠 고리 둘에 물린 빛나는 결정 심
  { const [x, z] = F(302, 236);
    octa(w, x, Y, z, 7.5, 1.6, DARK, { mat: "std:panel" }); octa(w, x, Y + 1.5, z, 7.8, 0.3, YEL, { col: false, mat: "std:hazard" });
    shard(w, x, Y + 1.6, z, 2.6, 17, 0, 0, VIO2, { mat: "glow" });
    for (const yy of [6, 12]) ring(w, x, Y + yy, z, 4.6, 0.55, HULL, { pitch: 90, seg: 24 });
    for (let k = 0; k < 3; k++) { const a = k * 120 * DEG + 0.5; beam(w, [x + Math.cos(a) * 6.5, Y + 1.6, z + Math.sin(a) * 6.5], [x + Math.cos(a) * 4.6, Y + 13, z + Math.sin(a) * 4.6], 0.7, ORG); }
    w.pool(x, Y + 0.1, z, 13, VIO, 0.4);
  }
  // 광석 호퍼와 컨베이어(바깥 가장자리), 광석 더미·상자(엄폐물)
  { const [x, z] = F(300, 278);
    w.box(x, Y, z, 8, 7, 9, HULL2, pn); w.box(x, Y + 7, z, 9, 1, 10, DARK, nc); w.cyl(x, Y + 8, z, 3.4, 4, STEEL, { mat: "paint", rt: 4.6, col: false });
    const [qx, qz] = F(318, 290); beam(w, [x, Y + 11, z], [qx, Y + 22, qz], 1.6, ORG, { col: false });
  }
  for (const [X, ZZ, s, k] of [[224, 276, 3.2, 1], [222, 328, 4, 2], [278, 222, 3.4, 0], [286, 300, 3, 1], [246, 304, 2.6, 2]]) { const [x, z] = F(X, ZZ); w.blob(x, Y + s * 0.5, z, s * 1.2, s, s * 1.1, k % 2 ? ROCK : ROCK2, { mat: "std:rock", grad: [0.6, 1.1], ry: k * 70 + X, k }); shard(w, x + s * 0.6, Y, z - s * 0.4, 0.5, s * 1.8, 24, X, VIO2, { mat: "glow", col: false }); }
  for (const [X, ZZ] of [[224, 286], [228, 286], [270, 224], [270, 228]]) { const [x, z] = F(X, ZZ); w.box(x, Y, z, 3.4, 2.6, 3.4, X % 8 ? NAVY : ORG, { mat: "std:corrug", tile: 2 }); }
  for (const [X, ZZ] of [[226, 262], [262, 226], [296, 264]]) flood(w, ...G(X, ZZ), c[0], c[1], 0xe2d0ff);
}

// ── 남동: 호위함 조선대 ────────────────────────────────────────
function yard(w, K) {
  const Z = ZONE.yard, { Y, F, G, c } = slab(w, Z, 0x70777f, AMB);
  bridge(w, K, Z, AMB, "조선대 다리 아치 아래");
  const HX = 319, HY = Y + 15, HR = 11, sz = Z.s[1];
  // 반쯤 지은 호위함: 뱃머리 쪽(안쪽)은 외판까지, 고물 쪽(바깥)은 늑골만. 선대 받침 위에 누워 있다
  { const [x, z0] = F(HX, 232), [, z1] = F(HX, 292), [, z2] = F(HX, 340);
    w.pipe(x, HY, z0, x, HY, z1, HR, HULL, { mat: "std:panel" });
    w.sph(x, HY, z0, HR, WH, { mat: "paint", sy: 1 });
    w.pipe(x, HY, z0 - sz * 9, x, HY, z0 - sz * 20, 3.2, STEEL, { col: false }); w.sph(x, HY, z0 - sz * 20, 3.2, ORG, { mat: "paint", col: false });
    for (const zz of [246, 268]) { const [, z] = F(HX, zz); w.pipe(x, HY, z - 2, x, HY, z + 2, HR + 0.5, NAVY, { col: false }); }
    { const [, z] = F(HX, 286); w.pipe(x, HY, z - 3, x, HY, z + 3, HR + 0.4, PRIMER, { col: false }); }
    for (let k = 0; k < 6; k++) { const [, z] = F(HX, 242 + k * 8); w.box(x - Z.s[0] * (HR + 0.1), HY + 3, z, 0.3, 1.3, 4.4, CYA, gl); }
    // 함교(뱃머리 위)
    { const [, z] = F(HX, 256); w.box(x, HY + HR - 2, z, 9, 8, 20, HULL2, { mat: "paint" }); w.box(x - Z.s[0] * 4.6, HY + HR + 3, z, 0.3, 1.5, 16, CYA, gl); w.pipe(x, HY + HR + 6, z, x, HY + HR + 16, z, 0.3, WH, { col: false }); ball(w, x, HY + HR + 16.5, z, 0.8, AMB); }
    // 늑골과 용골·세로재(짓다 만 뒤쪽)
    for (let zz = 298; zz <= 340; zz += 7) { const [, z] = F(HX, zz); ring(w, x, HY, z, HR, 0.7, zz % 14 ? PRIMER : STEEL, { seg: 24, col: false }); }
    for (const [dx, dy] of [[0, -HR], [-HR, 0], [HR, 0], [0, HR], [-7.8, 7.8], [-7.8, -7.8]]) beam(w, [x + dx, HY + dy, z1], [x + dx, HY + dy, z2], 0.8, dy === -HR ? DARK : STEEL, { col: false });
    w.col.addCapsule(V3(x, HY, z1), V3(x, HY, z2), HR);
    // 선대 받침
    for (const zz of [240, 262, 284, 306, 328]) { const [, z] = F(HX, zz); w.box(x, Y, z, 20, HY - Y - HR + 1.5, 3, DARK, { mat: "paint", col: zz < 300 }); w.box(x, Y + 0.02, z, 26, 0.3, 5, YEL, { mat: "std:hazard", tile: 2, col: false }); }
  }
  // 크레인 세 틀: 안쪽 다리는 닿을 수 있다(X 296), 바깥 다리는 호위함 너머. 꼭대기 주행 보와 호이스트
  const GH = 46;
  for (const zz of [238, 266, 294]) {
    const [xa, z] = F(296, zz), [xb] = F(342, zz);
    for (const x of [xa, xb]) { beam(w, [x, Y, z - 2.5], [x, Y + GH, z - 1], 1.6, ORG, { col: x === xa }); beam(w, [x, Y, z + 2.5], [x, Y + GH, z + 1], 1.6, ORG, { col: false }); w.box(x, Y, z, 5, 1.4, 9, DARK, { mat: "paint", col: x === xa }); }
    beam(w, [xa, Y + GH, z], [xb, Y + GH, z], 2.6, ORG, { tw: 3.4 });
    w.box((xa + xb) / 2, Y + GH - 2.2, z, Math.abs(xb - xa), 0.3, 0.5, AMB, gl);
    ball(w, xa, Y + GH + 2.4, z, 1, AMB); ball(w, xb, Y + GH + 2.4, z, 1, RED);
    w.gap("호위함 조선대 아래", xa + Z.s[0] * 5, Y + 16, z, 0, 9, 26, 400);
  }
  for (const X of [296, 342]) { const [x, za] = F(X, 238), [, zb] = F(X, 294); beam(w, [x, Y + GH - 1, za], [x, Y + GH - 1, zb], 1.4, STEEL, { col: X === 296 }); }
  // 호이스트에 매달린 외판 한 장(고물 쪽 늑골 위)
  { const [x, z] = F(HX - 2, 301); w.box(x, Y + GH - 4.5, z, 6, 3, 5, DARK, nc); for (const s of [-1, 1]) w.pipe(x + s * 2, Y + GH - 4.5, z, x + s * 4, HY + HR + 5, z, 0.12, WH, { col: false }); w.box(x, HY + HR + 4.2, z, 13, 0.6, 9, PRIMER, { mat: "std:panel", tile: 4, col: false, rz: 8 }); }
  // 랜드마크: 망치머리 크레인(안쪽 모서리 가까이, 멀리서 보이는 높이) — 팔이 호위함 쪽으로 뻗는다
  { const [x, z] = F(300, 221), TH = 74;
    w.box(x, Y, z, 12, 2, 12, DARK, pt);
    lattice(w, x, Y + 2, z, 3.2, TH, 10, YEL, { color2: ORG, t: 0.6, open: "z" });
    w.box(x, Y + TH + 2, z, 8, 4, 8, HULL2, pt); w.box(x, Y + TH + 3, z - sz * 4.1, 6, 1.6, 0.2, CYA, gl);
    const [, zt] = F(300, 221 + 46), [, zb] = F(300, 221 - 16);
    beam(w, [x, Y + TH + 7, zb], [x, Y + TH + 7, zt], 2.2, YEL, { tw: 3 });
    beam(w, [x, Y + TH + 19, z], [x, Y + TH + 7, zt], 0.5, STEEL, { col: false }); beam(w, [x, Y + TH + 19, z], [x, Y + TH + 7, zb], 0.5, STEEL, { col: false });
    w.pipe(x, Y + TH + 6, z, x, Y + TH + 19, z, 0.7, YEL, { col: false }); ball(w, x, Y + TH + 20, z, 1.3, AMB);
    w.box(x, Y + TH + 3.6, zb, 5, 5, 6, DARK, nc);
    const [, zh] = F(300, 221 + 34); w.pipe(x, Y + TH + 6, zh, x, Y + TH - 12, zh, 0.14, WH, { col: false }); w.box(x, Y + TH - 15, zh, 3, 3, 3, ORG, nc);
  }
  // 임무 장치: 진수 제어소(북서 가장자리) — 2층 관제실 + 고정 죔쇠 레버 탑
  { const [x, z] = F(226, 302);
    w.box(x, Y, z, 12, 7, 16, HULL, pn); w.box(x, Y + 7, z, 13, 0.6, 17, DARK, nc); w.box(x, Y + 7.6, z, 9, 4.6, 11, HULL2, pt); w.box(x, Y + 9.2, z, 9.3, 1.8, 11.3, CYA, gl); w.box(x, Y + 12.2, z, 10, 0.5, 12, ORG, nc);
    w.pipe(x, Y + 12.6, z, x, Y + 21, z, 0.25, WH, { col: false }); ball(w, x, Y + 21.5, z, 0.9, GRN);
    const [qx, qz] = F(226, 322); w.box(qx, Y, qz, 5, 10, 5, DARK, pt); w.box(qx, Y + 10, qz, 6, 1.2, 6, YEL, { mat: "std:hazard", tile: 2, col: false }); beam(w, [qx, Y + 9, qz], [qx + Z.s[0] * 9, Y + 15, qz], 1.2, RED, { col: false });
  }
  // 외판 더미·용접 가스통·자재 상자(가장자리 엄폐물), 바닥의 선대 레일
  for (const [X, ZZ, n] of [[224, 276, 4], [280, 222, 5], [246, 304, 3]]) { const [x, z] = F(X, ZZ); for (let k = 0; k < n; k++) w.box(x + k * 0.3, Y + k * 0.7, z, 9, 0.6, 6, k % 2 ? PRIMER : HULL2, { mat: "std:panel", tile: 4, col: k === n - 1, ry: k * 3 }); w.col.addBox(V3(x, Y + n * 0.35, z), V3(4.5, n * 0.35, 3)); }
  for (const [X, ZZ] of [[262, 224], [266, 224], [224, 258]]) { const [x, z] = F(X, ZZ); w.cyl(x, Y, z, 1.5, 5.4, X % 4 ? WH : ORG, { mat: "paint" }); w.sph(x, Y + 5.4, z, 1.5, X % 4 ? WH : ORG, { mat: "paint", col: false }); }
  for (const X of [298, 306]) { const [x, za] = F(X, 232), [, zb] = F(X, 340); w.box(x, Y + 0.03, (za + zb) / 2, 0.5, 0.06, Math.abs(zb - za), YEL, { col: false, ao: false }); }
  for (const [X, ZZ] of [[228, 262], [262, 228], [262, 296]]) flood(w, ...G(X, ZZ), c[0], c[1], 0xffe6c0);
}

// ── 남서: 태양돛 배열 ────────────────────────────────────────
function sail(w, K) {
  const Z = ZONE.sail, { Y, F, G, c } = slab(w, Z, 0x767d8a, GOLD);
  bridge(w, K, Z, GOLD, "태양돛 다리 아치 아래");
  const [sx, sz] = Z.s;
  // 랜드마크: 돛대(바깥 모서리)와 태양돛 넉 장 — 금빛 틀에 남색 전지판. 한 장은 구역 위(높이 50 m 위)를 지나 주 갑판 쪽으로 편다
  const [mx, mz] = F(322, 322), MH = 104;
  w.box(mx, Y, mz, 16, 3, 16, DARK, nc);
  lattice(w, mx, Y + 3, mz, 5, MH, 13, HULL, { color2: GOLD, t: 0.8, open: "x" });
  w.pipe(mx, Y + 3, mz, mx, Y + MH + 14, mz, 1.1, WH, { col: false }); ball(w, mx, Y + MH + 15.5, mz, 1.8, GOLD);
  // 돛 한 장: 돛대에서 방위 az(판 좌표계, 0 = 바깥 X 쪽)·길이 L·높이 H·아래끝 y0. 세로로 선 판
  const SAIL = (az, L, H, y0, col) => {
    const ca = Math.cos(az * DEG) * sx, sa = Math.sin(az * DEG) * sz, d0 = 7, x = mx + ca * (d0 + L / 2), z = mz + sa * (d0 + L / 2), ry = Math.atan2(-sa, ca) / DEG;
    w.box(x, Y + y0, z, L, H, 0.6, GOLD, { mat: "paint", ry, col: false });
    for (let k = 0; k < 4; k++) { const u = (k + 0.5) / 4 - 0.5; w.box(mx + ca * (d0 + L / 2 + u * L), Y + y0 + 2, mz + sa * (d0 + L / 2 + u * L), L / 4 - 2, H - 4, 0.9, k % 2 ? CELL : 0x2a52b4, { mat: "paint", ry, col: false }); }
    beam(w, [mx, Y + y0 + H, mz], [mx + ca * (d0 + L), Y + y0 + H, mz + sa * (d0 + L)], 1.2, HULL, { col: false });
    beam(w, [mx, Y + y0, mz], [mx + ca * (d0 + L), Y + y0, mz + sa * (d0 + L)], 1.2, HULL, { col: false });
    beam(w, [mx, Y + Math.min(MH, y0 + H + 22), mz], [mx + ca * (d0 + L), Y + y0 + H, mz + sa * (d0 + L)], 0.35, WH, { col: false });
    if (col) w.col.addBox(V3(x, Y + y0 + H / 2, z), V3(L / 2, H / 2, 0.8), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry * DEG, 0)));
  };
  SAIL(0, 72, 44, 14, false); SAIL(90, 72, 44, 14, false); SAIL(225, 58, 40, 54, true);
  // 큰 돛: 돛대 뒤에서 주 갑판을 정면으로 보는 가로 110 m 돛(요새 어디서나 보인다). 윗변에 꺼지지 않는 금빛 등
  { const ux = sx * Math.SQRT1_2, uz = -sz * Math.SQRT1_2, x = mx + sx * 5, z = mz + sz * 5, ry = Math.atan2(-uz, ux) / DEG, L = 110, H = 48, y0 = 60;
    w.box(x, Y + y0, z, L, H, 0.6, GOLD, { mat: "paint", ry, col: false });
    for (let k = 0; k < 6; k++) { const u = ((k + 0.5) / 6 - 0.5) * L; w.box(x + ux * u - sx * 0.3, Y + y0 + 2, z + uz * u - sz * 0.3, L / 6 - 2, H - 4, 0.6, k % 2 ? CELL : 0x2a52b4, { mat: "paint", ry, col: false }); }
    w.box(x, Y + y0 + H, z, L, 0.9, 1, AMB, { ...gl, ry });
    for (const s of [-1, 1]) { beam(w, [mx, Y + MH, mz], [x + ux * s * L / 2, Y + y0 + H, z + uz * s * L / 2], 0.4, WH, { col: false }); beam(w, [mx, Y + y0 - 8, mz], [x + ux * s * L / 2, Y + y0, z + uz * s * L / 2], 0.9, HULL, { col: false }); ball(w, x + ux * s * L / 2, Y + y0 + H + 1.5, z + uz * s * L / 2, 1.5, AMB); }
  }
  // 가장자리의 추적 전지판 줄(기둥 위 기울어진 판) — 엄폐물
  for (const [X, ZZ] of [[300, 228], [300, 246], [300, 280], [228, 300], [246, 300], [280, 300]]) {
    const [x, z] = F(X, ZZ), alongZ = X === 300;
    w.pipe(x, Y, z, x, Y + 5, z, 0.5, STEEL); w.box(x, Y, z, 2.4, 0.5, 2.4, DARK, nc);
    w.box(x, Y + 4.6, z, alongZ ? 8 : 12, 0.4, alongZ ? 12 : 8, CELL, { mat: "paint", rx: alongZ ? 0 : -sz * 24, rz: alongZ ? sx * 24 : 0 });
    w.box(x, Y + 5.02, z, alongZ ? 8.4 : 12.4, 0.12, alongZ ? 12.4 : 8.4, GOLD, { mat: "paint", col: false, rx: alongZ ? 0 : -sz * 24, rz: alongZ ? sx * 24 : 0 });
  }
  // 임무 장치: 전력 수신기(북쪽 가장자리) — 돛을 바라보는 접시와 축전기 셋. 굵은 전력선이 다리를 따라 주포대로 간다
  { const [x, z] = F(224, 270);
    dish(w, x, Y, z, 8, Math.atan2(mx - x, mz - z) / DEG, 52, { ph: 8 });
    for (let k = 0; k < 3; k++) { const [qx, qz] = F(222 + k * 7, 284); w.cyl(qx, Y, qz, 2.6, 9, HULL, { mat: "std:panel" }); w.cyl(qx, Y + 3, qz, 2.75, 1.2, AMB, gl); w.cyl(qx, Y + 6.4, qz, 2.75, 0.6, AMB, gl); w.cyl(qx, Y + 9, qz, 2.6, 1.2, DARK, { mat: "paint", rt: 1.4, col: false }); }
    const [ax, az] = F(226, 276), [bx, bz] = F(226, 254), f = Z.bridge;
    w.pipe(ax, Y + 1, az, bx, Y + 1, bz, 0.8, ORG, { col: false });
    w.pipe(bx, Y + 1, bz, f.b[0] + f.uz * (BW / 2 + 2), Y - 1, f.b[1] - f.ux * (BW / 2 + 2), 0.8, ORG, { col: false });
    w.pipe(f.b[0] + f.uz * (BW / 2 + 2), Y - 1, f.b[1] - f.ux * (BW / 2 + 2), f.a[0] + f.uz * (BW / 2 + 2), -1.5, f.a[1] - f.ux * (BW / 2 + 2), 0.8, ORG, { col: false });
    w.pool(x, Y + 0.1, z, 14, GOLD, 0.25);
  }
  // 변전 함과 자재 상자(동쪽 가장자리 엄폐물)
  for (const [X, ZZ, hgt] of [[262, 224, 5], [270, 224, 3.4], [296, 262, 4.4], [262, 298, 4]]) { const [x, z] = F(X, ZZ); w.box(x, Y, z, 6, hgt, 5, X % 8 ? HULL2 : NAVY, pn); w.box(x, Y + hgt, z, 6.3, 0.3, 5.3, GOLD, nc); }
  for (const [X, ZZ] of [[232, 244], [292, 240], [244, 294]]) flood(w, ...G(X, ZZ), c[0], c[1], 0xfff0c8);
}

// ── 북서: 화물 고리 ──────────────────────────────────────────
function cargo(w, K) {
  const Z = ZONE.cargo, { Y, F, G, c } = slab(w, Z, 0x6c7380, CYA);
  bridge(w, K, Z, CYA, "화물 다리 아치 아래", 46);   // 비행로가 격납고 모서리를 돌아 비스듬히 들어오므로 아치를 넓게
  const [sx, sz] = Z.s, cc = [ORG, NAVY, HULL2, 0x2f6fb0, YEL], RR = 38, RY = Y + 25;
  // 회전 선반 고리: 기둥 넷 위의 수평 고리(반경 38 m, 높이 25 m)에 화물 컨테이너가 매달려 돈다(지금은 멈춰 있다). 고리 안이 전투 터
  ring(w, c[0], RY, c[1], RR, 1.5, HULL, { pitch: 90, seg: 48 });
  ring(w, c[0], RY - 1.6, c[1], RR, 0.3, CYA, { pitch: 90, seg: 48, mat: "glow", col: false });
  for (let k = 0; k < 4; k++) {
    const a = k * 90 * DEG, x = c[0] + Math.cos(a) * RR, z = c[1] + Math.sin(a) * RR;
    w.box(x, Y, z, 3.4, RY - Y, 3.4, DARK, pt); w.box(x, Y, z, 6, 1.2, 6, STEEL, nc); w.box(x, RY - 3, z, 3.8, 0.6, 3.8, ORG, nc);
    ball(w, x, RY + 2.6, z, 0.9, CYA);
  }
  for (let k = 0; k < 20; k++) {
    if (k % 5 === 0) continue;   // 기둥 자리
    const a = (k / 20) * Math.PI * 2, x = c[0] + Math.cos(a) * RR, z = c[1] + Math.sin(a) * RR;
    w.container(x, RY - 5.6, z, -a / DEG + 90, cc[k % 5], 6);
    w.pipe(x, RY - 3, z, x, RY - 1, z, 0.25, STEEL, { col: false });
  }
  w.gap("화물 고리 아래", c[0] - sx * RR * 0.7, Y + 9, c[1] - sz * RR * 0.7, 45 * sx * sz, 22, 14, 300);
  // 임무 장치: 화물 사출기(바깥 모서리) — 바깥 화물 고리 정거장을 겨눈 쌍궤 레일, 가속 고리 셋, 레일 위의 화물 캡슐
  { const a = F(296, 296), b = F(340, 340), y0 = Y + 3, y1 = Y + 30, px = sz * Math.SQRT1_2, pz = -sx * Math.SQRT1_2, yaw = Math.atan2(sx, sz) / DEG;
    for (const s of [-1, 1]) beam(w, [a[0] + px * s * 2.4, y0, a[1] + pz * s * 2.4], [b[0] + px * s * 2.4, y1, b[1] + pz * s * 2.4], 1.1, HULL, { col: s > 0 });
    w.box(a[0], Y, a[1], 9, 3, 9, DARK, pt); w.box(a[0], Y + 3, a[1], 9.4, 0.4, 9.4, YEL, { mat: "std:hazard", tile: 2, col: false });
    for (let k = 1; k <= 3; k++) { const t = k / 4, x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t, y = y0 + (y1 - y0) * t; ring(w, x, y + 1, z, 5.4, 0.7, ORG, { yaw, seg: 24, col: k === 1 }); ring(w, x, y + 1, z, 4.6, 0.25, CYA, { yaw, seg: 24, mat: "glow", col: false }); if (k > 1) w.pipe(x, Y, z, x, y - 1, z, 0.6, STEEL, { col: false }); }
    { const t = 0.12, x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t, y = y0 + (y1 - y0) * t; w.box(x, y + 0.2, z, 3.2, 3, 6, NAVY, { mat: "std:corrug", tile: 2, ry: yaw, rx: -31, col: false }); }
    w.pool(a[0], Y + 0.1, a[1], 12, CYA, 0.3);
  }
  // 랜드마크: 바깥에 떠 있는 화물 고리 정거장(반경 58 m 세로 고리, 사출기가 겨눈 곳) — 닿을 수 없는 배경
  { const [x, z] = F(372, 372), y = Y + 52, yaw = Math.atan2(sx, sz) / DEG, R = 58;
    ring(w, x, y, z, R, 3.4, HULL, { yaw, seg: 56, col: false });
    ring(w, x, y, z, R - 3.6, 0.6, CYA, { yaw, seg: 56, mat: "glow", col: false });
    ring(w, x, y, z, R + 3.8, 0.5, AMB, { yaw, seg: 56, mat: "glow", col: false });
    const px = sz * Math.SQRT1_2, pz = -sx * Math.SQRT1_2;
    for (let k = 0; k < 16; k++) { const a = (k / 16) * Math.PI * 2, u = Math.cos(a) * (R + 0.5), v = Math.sin(a) * (R + 0.5); w.box(x + px * u, y + v - 3, z + pz * u, 9, 6, 10, cc[k % 5], { mat: "std:corrug", tile: 3, ry: yaw, col: false }); }
    for (let k = 0; k < 4; k++) { const a = (k / 4) * Math.PI * 2 + 0.4, u = Math.cos(a), v = Math.sin(a); beam(w, [x + px * u * 9, y + v * 9, z + pz * u * 9], [x + px * u * (R - 2), y + v * (R - 2), z + pz * u * (R - 2)], 1.6, STEEL, { col: false }); }
    w.sph(x, y, z, 10, HULL2, { mat: "paint", col: false }); ring(w, x, y, z, 10.6, 0.5, CYA, { yaw, seg: 24, mat: "glow", col: false });
    beam(w, G(338, 338, -8), [x, y - R + 2, z], 2.2, STEEL, { col: false });
  }
  // 바닥의 컨테이너 더미(가장자리 엄폐물), 분류 관제소
  for (const [X, ZZ, n, ry] of [[222, 262, 4, 90], [262, 222, 4, 0], [224, 300, 3, 90], [300, 226, 3, 0], [226, 330, 5, 90]]) { const [x, z] = F(X, ZZ); for (let k = 0; k < n; k++) w.container(x + (ry ? (k % 2) * 2.8 : 0), Y + ((k / 2) | 0) * 2.6, z + (ry ? 0 : (k % 2) * 2.8), ry, cc[(X + k) % 5], 6); }
  { const [x, z] = F(250, 304); w.box(x, Y, z, 8, 9, 8, HULL, pn); w.box(x, Y + 9, z, 10, 3.4, 10, DARK, pt); w.box(x, Y + 9.8, z, 10.3, 1.6, 10.3, CYA, gl); w.pipe(x, Y + 12.4, z, x, Y + 20, z, 0.25, WH, { col: false }); ball(w, x, Y + 20.6, z, 0.9, CYA); }
  for (const [X, ZZ] of [[234, 262], [262, 234]]) flood(w, ...G(X, ZZ), c[0], c[1], 0xd8f4ff, 10);
}

// ── 이제 닿을 수 있게 된 옛 원경에 충돌체를 단다: 서쪽 날개 방열판 안쪽 석 장, 동쪽에 정박한 수송선 ──
function solidify(w) {
  for (const zc of [-150, 60]) { for (let k = 0; k < 3; k++) w.col.addBox(V3(-262 - k * 28, 4.2, zc), V3(12, 0.7, 23)); w.col.addCapsule(V3(-238, 6, zc), V3(-330, 6, zc), 1.2); }
  w.col.addCapsule(V3(314, 18, -30), V3(314, 18, 100), 22);
}

export function outer(w, K) {
  mine(w, K); yard(w, K); sail(w, K); cargo(w, K);
  solidify(w);
  lanes(w);
}
