// 포자 숲 — 확장 구역 (맵 반경 235 → 320)
//  숲길 고리 바깥, 네 모서리에 숲이 그 자리에 그렇게 생긴 까닭이 있는 구역 넷을 둔다
//  북동 포자 샘 호수   — 벼랑 고원 윗면의 얕은 호수. 이 물이 고원을 가로질러 흘러 '포자 폭포'가 된다. 호수 위에 솜포자 떠섬 다섯(가운데 높이 뜬 큰 섬이 랜드마크), 북동 물가에 뼈 세 발에 매단 '포자 샘 종'
//  북서 제국 벌채지     — 채굴 진지 너머, 제국이 숲을 태우고 베어 낸 자리. 그을린 거대 버섯 그루터기, 반쯤 베인 버섯, 밀어 올린 흙둑 앞의 '제국 포자 수확기'(굴뚝 연기 기둥이 랜드마크)
//  남서 빛 동굴 분지    — 빛 개울이 흘러드는 깊이 16 m 분지. 둘레에 결정 첨탑, 바깥 벽에 지하 빛 동굴로 드는 굴과 그 앞의 '울림 결정 문', 분지에서 솟는 빛 기둥
//  남동 노래 나무 마을  — 어미나무의 자매인 살아 있는 노래 나무(높이 ~130 m). 줄기의 선반 버섯 여섯 단에 에일 껍질 집, 줄기에 쉬는 거대 나방 셋, 낮은 가지에 매단 '노래 고치'
//  주 비행로(유도등 폭 22 m): 숲길 → 각 구역 마당. 남쪽은 출발 빈터에서 개울을 따라 분지로 가는 길이 하나 더 있다
//  마당 가운데 지름 60 m(지상 ~ 40 m)는 비우고 엄폐물은 가장자리에. 빛은 모두 멈춰 있다(깜빡이·맥동 없음). 임무 장치는 모양만
import * as THREE from "../../vendor/three.module.min.js";
import { M, tube, bead, lump, lumpG, capG, ring, shard, crystals, crystalSpire, glowShroom, shellDome, V3, DEG,
  PEARL, PEARL2, SHELL2, FLESH, FLESH2, BONE, BONE2, ROOT, ROOT2, VIO, VIO2, PINK, TEAL, TEAL2, LIME, GOLD } from "./ail-kit.js";
import { height, LAKE, BURN, BURN_OUT, GROT, VIL, TREE, U, CHAN } from "./ailwood-terrain.js";
import { lane as guideLane } from "./lanes.js";

const gy = (x, z) => height(x, z);

// 구역 중심(작전 구역 목록 strikezones.js 와 같은 좌표) — 가운데 지름 60 m 는 열린 마당
export const ZONE = { lake: [254, -254], burn: BURN, grotto: GROT.c, village: VIL };

// 주 비행로 중심선 [x, z]
export const LANES = {
  ne: [[92, -112], [98, -168], [137, -208], [222, -236]],             // 폭포 서쪽으로 벼랑을 넘어 호수 물가로
  nw: [[-128, -122], [-165, -165], [-238, -238]],                      // 채굴 진지 한가운데를 지나는 제국 벌목 길
  sw: [[-118, 122], [-170, 190], [-226, 236]],                          // 솜포자 빈터 → 분지
  south: [[-8, 198], [-70, 226], [-150, 244], [-216, 248]],             // 출발 빈터 → 개울을 따라 분지
  se: [[182, 172], [232, 228]],                                         // 아군 본부 → 노래 나무 마을
};
const LANE_COL = 0x8ff5e6;
// 비행로 위인가(가운데 선에서 m 안쪽) — 엄폐물·소품을 비울 때 쓴다
export function onLane(x, z, m = 14) {
  for (const k in LANES) { const pts = LANES[k]; for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], dx = pts[i + 1][0] - ax, dz = pts[i + 1][1] - az, t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    if (Math.hypot(x - ax - dx * t, z - az - dz * t) < m) return true;
  } }
  return false;
}
// 엄폐물 자리: 비행로 밖, 마당(반경 30 m) 밖
const okCover = (k, x, z, m = 13) => !onLane(x, z, m) && Math.hypot(x - ZONE[k][0], z - ZONE[k][1]) > 30;
// 바닥 빛 고리: 마당을 알리는 동심원(충돌 없음)
function yard(w, x, y, z, c1, c2) {
  ring(w, x, y + 0.25, z, 30, 0.2, c1, { pitch: 90, col: false, mat: "glow", seg: 56 });
  ring(w, x, y + 0.25, z, 9, 0.16, c2, { pitch: 90, col: false, mat: "glow", seg: 32 });
}
let _sph = null;
const sphG = () => _sph || (_sph = new THREE.SphereGeometry(1, 14, 10));

// ── 북동: 포자 샘 호수 ──
// 솜포자 떠섬: 하얀 공 몸통 + 윗면 이끼와 버섯 + 아래로 늘어진 뿌리 실
function puffball(w, x, y, z, s, glow) {
  const r = w.rand;
  w.mesh(sphG(), M(x, y, z, s, s * 0.82, s, 0, r() * 360, 0), r() < 0.5 ? 0xe4d8f4 : 0xd2c4ec, "paint");
  for (let k = 0; k < 7; k++) { const a = r() * 6.28, e = r() * 0.9; bead(w, x + Math.cos(a) * Math.cos(e) * s * 0.98, y + Math.sin(e) * s * 0.8, z + Math.sin(a) * Math.cos(e) * s * 0.98, s * 0.09, 0xb8a8dc, "paint"); }
  ring(w, x, y - s * 0.25, z, s * 0.97, Math.max(0.15, s * 0.04), glow, { pitch: 90, col: false, mat: "glow", seg: 28 });
  lump(w, x, y + s * 0.74, z, s * 0.62, s * 0.16, s * 0.62, 0x2f8a72, { mat: "flat" });
  for (let k = 0; k < 3; k++) { const a = k * 2.1 + r(), d = s * 0.3; glowShroom(w, x + Math.cos(a) * d, z + Math.sin(a) * d, y + s * 0.78, s * (0.12 + r() * 0.08), r, { glow }); }
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * 6.28 + r(), d = s * (0.3 + r() * 0.4), px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d, L = s * (0.9 + r() * 1.3), py = y - s * 0.7;
    tube(w, px, py, pz, px + (r() - 0.5) * 2, py - L, pz + (r() - 0.5) * 2, 0.12, k % 2 ? glow : 0x6a5a8a, { mat: k % 2 ? "glow" : "flat" });
    if (k % 2) bead(w, px, py - L, pz, 0.35, glow);
  }
  w.col.addSphere(V3(x, y, z), s * 0.85, "솜포자 섬");
}
function lake(w) {
  const r = w.rand, [cx, cz] = LAKE.c, ys = gy(cx, cz) + LAKE.d - 1.3, out = [-U[0], -U[1]];   // out: 폭포 반대쪽(북동 모서리)
  // 물: 잔잔한 빛 물(일정한 밝기)
  const g = new THREE.CircleGeometry(LAKE.R - 1, 48); g.rotateX(-Math.PI / 2);
  w.mesh(g, M(cx, ys, cz), 0x1c8a90, "paint");
  w.pool(cx, ys + 0.1, cz, LAKE.R - 4, TEAL, 0.32);
  yard(w, cx, ys, cz, TEAL, VIO2);
  // 물길 둑의 빛 방울(폭포 머리까지)
  for (let i = 0; i < CHAN.length; i += 3) { const [x, z] = CHAN[i], s = i % 2 ? 1 : -1, nx = -U[1] * 5 * s, nz = U[0] * 5 * s; bead(w, x + nx, gy(x + nx, z + nz) + 0.4, z + nz, 0.45, i % 2 ? TEAL : LIME); }
  // 솜포자 떠섬: 물가 위 넷(전투 공간 바깥 둘레) + 한가운데 높이(랜드마크)
  for (const [a, d, h, s, c] of [[200, 44, 18, 6.5, TEAL], [110, 46, 26, 5.5, PINK], [20, 47, 15, 7, LIME], [300, 45, 30, 5, VIO2]]) {
    const x = cx + Math.cos(a * DEG) * d, z = cz + Math.sin(a * DEG) * d;
    if (onLane(x, z, 12)) continue;
    puffball(w, x, ys + h, z, s, c);
  }
  puffball(w, cx, ys + 62, cz, 12, TEAL);
  w.shaft(cx, ys + 52, cz, 2, 10, 50, 0x8affe8, 0.05);
  // 물가: 결정 무리·빛 버섯(엄폐물)
  for (let k = 0; k < 14; k++) {
    const a = k * 25.7 + r() * 10, d = LAKE.R + 6 + r() * 10, x = cx + Math.cos(a * DEG) * d, z = cz + Math.sin(a * DEG) * d;
    if (onLane(x, z, 13) || Math.max(Math.abs(x), Math.abs(z)) > 312) continue;
    if (k % 2) crystals(w, x, z, 1 + r() * 0.5, r, { y: gy(x, z), colors: [0x3fb8e8, 0x2a8ad0, 0x7d6cff], glow: TEAL });
    else glowShroom(w, x, z, gy(x, z), 2 + r(), r, { glow: [TEAL, LIME, PINK][k % 3] });
  }
  // 임무 장치 — 포자 샘 종: 북동 물가, 뼈 세 발(높이 26 m)에 매단 큰 껍질 종과 물로 내린 빛 줄
  {
    const x = cx + out[0] * 46, z = cz + out[1] * 46, y0 = gy(x, z), top = [x, y0 + 26, z];
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * 6.28 + 0.5, fx = x + Math.cos(a) * 11, fz = z + Math.sin(a) * 11, mid = [(fx + x) / 2 + Math.cos(a) * 2.5, y0 + 14, (fz + z) / 2 + Math.sin(a) * 2.5];
      tube(w, fx, gy(fx, fz) - 0.5, fz, ...mid, 0.9, BONE, { col: true });
      tube(w, ...mid, ...top, 0.75, BONE, { col: true });
      lump(w, fx, gy(fx, fz) + 0.3, fz, 1.8, 0.9, 1.8, BONE2, { mat: "flat" });
      ring(w, ...mid, 1.1, 0.25, BONE2, { pitch: 90, col: false, seg: 12 });
    }
    lump(w, top[0], top[1] + 0.6, top[2], 2, 1.4, 2, BONE2, { mat: "paint" });
    tube(w, top[0], top[1], top[2], top[0], top[1] - 4, top[2], 0.3, SHELL2);
    // 종: 아래로 열린 갓 모양 껍질 + 입술 빛 테 + 추
    w.mesh(capG(), M(x, top[1] - 13, z, 6, 15, 6), PEARL, "paint");
    w.mesh(capG(), M(x, top[1] - 13.1, z, 5.4, 1.2, 5.4, 180, 0, 0), SHELL2, "paint");
    ring(w, x, top[1] - 12.8, z, 6.05, 0.3, TEAL, { pitch: 90, col: false, mat: "glow", seg: 32 });
    for (const hh of [-9, -6.5]) ring(w, x, top[1] + hh, z, 6 * Math.sqrt(1 - ((hh + 13) / 8.25) ** 2) + 0.05, 0.16, VIO2, { pitch: 90, col: false, mat: "glow", seg: 28 });
    bead(w, x, top[1] - 14.5, z, 1.4, TEAL);
    w.col.addSphere(V3(x, top[1] - 9.5, z), 5.4, "포자 샘 종");
    w.pool(x, y0 + 0.1, z, 10, TEAL, 0.3);
  }
}

// ── 북서: 제국 벌채지 ──
const STL = 0x3b4049, IRN = 0x272a31, RED = 0xff2a36, HAZ = 0xe8b01a, CHAR = 0x231c22, EMBER = 0xff6a2a;
// 그을린 그루터기(잘린 단면의 불씨는 일정한 빛)
function stump(w, x, z, s, h) {
  const y = gy(x, z);
  w.cyl(x, y - 0.5, z, s, h + 0.5, CHAR, { mat: "flat", rt: s * 0.85 });
  w.cyl(x, y + h - 0.15, z, s * 0.72, 0.3, EMBER, { mat: "glow", col: false });
  for (let k = 0; k < 4; k++) { const a = k * 1.57 + s, rx = x + Math.cos(a) * s * 1.1, rz = z + Math.sin(a) * s * 1.1; lump(w, rx, y + 0.3, rz, s * 0.55, s * 0.35, s * 0.55, 0x2e2428, { mat: "flat" }); }
  w.pool(x, y + 0.1, z, s * 2.2, EMBER, 0.18);
}
function burn(w) {
  const r = w.rand, [cx, cz] = BURN, o = BURN_OUT, R = [-o[1], o[0]];
  const P = (u, v) => [cx + R[0] * u + o[0] * v, cz + R[1] * u + o[1] * v];
  yard(w, cx, gy(cx, cz), cz, EMBER, HAZ);
  // 마당 가장자리의 그을린 그루터기(엄폐물)
  for (let k = 0; k < 16; k++) {
    const a = k * 22.5 + r() * 12, d = 37 + r() * 20, x = cx + Math.cos(a * DEG) * d, z = cz + Math.sin(a * DEG) * d, s = 2.5 + r() * 3.5;
    if (d - s < 32 || !okCover("burn", x, z) || Math.max(Math.abs(x), Math.abs(z)) > 314) continue;
    const [hx, hz] = P(0, 50); if (Math.hypot(x - hx, z - hz) < 24) continue;
    stump(w, x, z, s, 2 + r() * 5);
  }
  // 반쯤 베인 거대 버섯: 그루터기 + 쓰러진 대 + 땅에 처박힌 갓
  {
    const [sx, sz] = P(-40, 12), [ex, ez] = P(-40, -32), ys = gy(sx, sz), ye = gy(ex, ez);
    stump(w, sx, sz, 6, 7);
    tube(w, sx, ys + 6, sz, ex, ye + 4, ez, 4.2, 0x8a7a98, { col: true, tag: "버섯", seg: 12 });
    for (let k = 1; k < 5; k++) { const t = k / 5; ring(w, sx + (ex - sx) * t, ys + 6 + (ye + 4 - ys - 6) * t, sz + (ez - sz) * t, 4.35, 0.25, k % 2 ? 0x4a3a40 : EMBER, { yaw: Math.atan2(ex - sx, ez - sz) / DEG, col: false, mat: k % 2 ? "flat" : "glow", seg: 18 }); }
    w.mesh(capG(), M(ex, ye + 6, ez, 17, 14, 17, 0, Math.atan2(ex - sx, ez - sz) / DEG, -80), 0x3a2a4a, "paint");
    w.col.addSphere(V3(ex, ye + 7, ez), 9, "버섯");
  }
  // 임무 장치 — 제국 포자 수확기: 흙둑 앞(마당에서 50 m), 숲(안쪽)을 향한 궤도 차량. 앞에 톱 드럼, 등에 포자 탱크, 굴뚝 둘과 연기 기둥
  {
    const [hx, hz] = P(0, 50), y = gy(hx, hz), ry = Math.atan2(-o[0], -o[1]) / DEG, F = [-o[0], -o[1]], S = [Math.cos(ry * DEG), -Math.sin(ry * DEG)];
    const at = (s, f) => [hx + S[0] * s + F[0] * f, hz + S[1] * s + F[1] * f];
    for (const s of [-7.5, 7.5]) {
      const [x, z] = at(s, 0);
      w.box(x, y - 0.3, z, 4.4, 5.2, 26, IRN, { ry, mat: "metal" });
      for (let f = -10; f <= 10; f += 5) { const [qx, qz] = at(s * 1.3, f); w.box(qx, y + 0.4, qz, 0.3, 3.6, 3.6, 0x1a1c20, { ry, mat: "metal", col: false }); }
    }
    { const [x, z] = at(0, -1); w.box(x, y + 4.9, z, 12, 7.5, 22, STL, { ry, mat: "std:panel", tile: 3 }); }
    { const [x, z] = at(0, 7); w.box(x, y + 12.4, z, 9, 5, 6.5, 0x545a64, { ry, mat: "std:panel", tile: 2 }); const [gx, gz] = at(0, 10.3); w.box(gx, y + 13.6, gz, 7, 2, 0.3, 0xffb060, { ry, mat: "glow", col: false }); }
    { const [x, z] = at(0, -6); w.cyl(x, y + 12.4, z, 4.6, 8, 0x3a4a3e, { mat: "metal" }); w.cyl(x, y + 15.2, z, 4.7, 1.2, LIME, { mat: "glow", col: false }); w.cyl(x, y + 20.2, z, 3, 1.4, IRN, { mat: "metal" }); }
    for (const s of [-5.8, 5.8]) { const [x, z] = at(s, 12.5); w.box(x, y + 3.5, z, 1.4, 1.4, 7, HAZ, { ry, mat: "paint" }); }
    // 톱 드럼(가로 누운 원통)과 이빨
    {
      const [ax, az] = at(-8, 16.5), [bx, bz] = at(8, 16.5);
      tube(w, ax, y + 4, az, bx, y + 4, bz, 3.4, 0x6a707a, { mat: "metal", col: true, seg: 14 });
      for (let k = 0; k < 12; k++) {
        const s = -7 + (k % 6) * 2.8, ang = (k * 47) * DEG, [qx, qz] = at(s, 16.5 + Math.cos(ang) * 3.6);
        w.box(qx, y + 4 + Math.sin(ang) * 3.6 - 0.5, qz, 0.5, 1, 1.4, 0xb0b4bc, { ry, rx: ang / DEG, mat: "metal", col: false });
      }
      for (const s of [-8.6, 8.6]) { const [x, z] = at(s, 14); w.box(x, y + 3, z, 0.9, 2, 7, HAZ, { ry, mat: "paint" }); }
    }
    // 굴뚝 둘과 연기 기둥(멈춘 연기 덩이 — 멀리서도 보이는 검은 기둥)
    for (const s of [-3.4, 3.4]) {
      const [x, z] = at(s, -11), top = y + 38;
      w.cyl(x, y + 8, z, 1.3, top - y - 8, IRN, { mat: "metal", rt: 1.1 });
      w.cyl(x, top - 2.4, z, 1.35, 0.6, RED, { mat: "glow", col: false });
      for (let k = 0; k < 9; k++) {
        const s2 = 2.2 + k * 1.05, px = x + o[0] * k * 2.2 + S[0] * k * 0.9 * Math.sign(s), pz = z + o[1] * k * 2.2 + S[1] * k * 0.9 * Math.sign(s);
        w.mesh(lumpG(), M(px, top + 2 + k * 4.6, pz, s2, s2 * 0.8, s2, 0, k * 41, 0), k < 3 ? 0x2a2630 : k < 6 ? 0x3c3846 : 0x524c5e, "flat");
      }
    }
    for (const s of [-6, 6]) { const [x, z] = at(s, 9); w.box(x, y + 15, z, 0.6, 0.6, 0.6, RED, { mat: "glow", col: false }); }
    w.pool(hx, y + 0.1, hz, 22, EMBER, 0.2);
  }
  // 흙둑 위 쌓인 통나무 더미(베어 낸 버섯대)
  for (const u of [-26, 26]) {
    const [x, z] = P(u, 50), y = gy(x, z);
    for (let k = 0; k < 4; k++) { const ry = Math.atan2(o[1], -o[0]) + (k % 2) * 0.1, L = 9, [dx, dz] = [Math.cos(ry) * L, Math.sin(ry) * L], hh = y + 1.4 + (k > 2 ? 2.5 : 0), off = (k % 3 - 1) * 2.8; tube(w, x - dx + o[0] * off, hh, z - dz + o[1] * off, x + dx + o[0] * off, hh, z + dz + o[1] * off, 1.3, k % 2 ? 0xbcaed0 : 0x9a8aac, { col: k === 0 }); }
  }
}

// ── 남서: 빛 동굴 분지 ──
function grotto(w) {
  const r = w.rand, [cx, cz] = GROT.c, o = GROT.out, R = [o[1], -o[0]], fy = gy(cx, cz);
  const P = (u, v) => [cx + R[0] * u + o[0] * v, cz + R[1] * u + o[1] * v];
  yard(w, cx, fy, cz, TEAL2, VIO2);
  // 바닥 가운데 빛 웅덩이
  { const g = new THREE.CircleGeometry(11, 32); g.rotateX(-Math.PI / 2); w.mesh(g, M(cx, fy + 0.35, cz), 0x2a6ad8, "paint"); w.pool(cx, fy + 0.4, cz, 16, TEAL2, 0.4); }
  w.shaft(cx, fy + 130, cz, 4, 16, 128, 0x7aa8ff, 0.05);
  // 테 위 결정 첨탑(랜드마크): 비행로 들어오는 북동 쪽과 굴 쪽은 비운다
  for (const [a, H, Rr] of [[-60, 46, 4.2], [-10, 38, 3.6], [70, 52, 4.6], [110, 34, 3.4], [165, 44, 4], [210, 40, 3.8]]) {
    const ang = Math.atan2(o[1], o[0]) + a * DEG, d = GROT.R1 + 6, x = cx + Math.cos(ang) * d, z = cz + Math.sin(ang) * d;
    if (onLane(x, z, 12) || Math.max(Math.abs(x), Math.abs(z)) > 316) continue;
    crystalSpire(w, null, x, z, gy(x, z), H, Rr, { colors: [0x3fb8e8, 0x2a8ad0, 0x6ad8ff], glow: a % 20 ? TEAL : VIO2 });
  }
  // 분지 바닥 가장자리의 결정 무리(엄폐물)
  for (let k = 0; k < 9; k++) {
    const a = k * 40 + r() * 15, d = 31 + r() * 4, x = cx + Math.cos(a * DEG) * d, z = cz + Math.sin(a * DEG) * d;
    if (onLane(x, z, 12)) continue;
    const t = (x - cx) * o[0] + (z - cz) * o[1]; if (t > 22 && Math.abs((x - cx) * R[0] + (z - cz) * R[1]) < 14) continue;   // 굴 입구 앞은 비운다
    crystals(w, x, z, 1.2 + r() * 0.6, r, { y: gy(x, z), colors: [0x7d6cff, 0x3fb8e8, 0x9c86ff], glow: TEAL });
  }
  // 굴: 바깥 벽을 판 굴(폭 ~14 m)에 바위 지붕을 덮는다. 안쪽은 결정이 빛나는 지하 동굴
  for (let v = 38; v <= 70; v += 4) {
    const k = (v - 38) / 4, [x, z] = P(0, v), sY = fy + 17 + Math.min(6, (v - 38) * 0.3);
    for (const u of [-12, 12]) { const [qx, qz] = P(u, v); w.mesh(lumpG(), M(qx, sY - 6, qz, 6, 10, 5.5, 0, k * 37, 0), k % 2 ? 0x3a3a5a : 0x2e3050, "std:rock"); w.col.addSphere(V3(qx, sY - 7, qz), 4.6); }
    w.mesh(lumpG(), M(x, sY + 2, z, 13, 6, 5.5, 0, k * 53, 0), k % 2 ? 0x34365a : 0x2a2c4a, "std:rock");
    w.col.addSphere(V3(x, sY + 4, z), 5); for (const u of [-7, 7]) { const [qx, qz] = P(u, v); w.col.addSphere(V3(qx, sY + 2.5, qz), 4.5); }
    if (k % 2) { const [qx, qz] = P((k % 4 ? -1 : 1) * 4, v); tube(w, qx, sY - 2.5, qz, qx, sY - 6 - (k % 3) * 1.5, qz, 0.14, TEAL, { mat: "glow" }); bead(w, qx, sY - 6.2 - (k % 3) * 1.5, qz, 0.4, TEAL); }
  }
  for (let k = 0; k < 8; k++) { const v = 44 + k * 3.6, u = (k % 2 ? -1 : 1) * (5.5 + r()), [x, z] = P(u, v); shard(w, x, gy(x, z) - 0.3, z, 0.6 + r() * 0.4, 3 + r() * 3, 20, (u > 0 ? -90 : 90) + Math.atan2(o[1], o[0]) / DEG, k % 2 ? 0x6ad8ff : 0x9c86ff, { mat: k % 3 ? "paint" : "glow", col: false }); }
  { const [x, z] = P(0, 68); crystals(w, x, z, 1.6, r, { y: gy(x, z), colors: [0x3fb8e8, 0x6ad8ff, 0x9c86ff], glow: TEAL2 }); w.pool(x, gy(x, z) + 0.2, z, 9, TEAL2, 0.5); }
  w.gap("빛 동굴 굴", ...(() => { const [x, z] = P(0, 40); return [x, fy + 5.5, z]; })(), Math.atan2(-o[1], o[0]) / DEG + 90, 12, 9, 350);
  // 임무 장치 — 울림 결정 문: 굴 앞을 지키는 결정 기둥 둘과 그 위에 걸린 세운 빛 고리
  {
    const yaw = Math.atan2(o[0], o[1]) / DEG;
    for (const u of [-10, 10]) { const [x, z] = P(u, 33); lump(w, x, gy(x, z) + 0.4, z, 3.4, 1.4, 3.4, FLESH, { mat: "paint" }); shard(w, x, gy(x, z) - 0.6, z, 2.2, 21, u > 0 ? -5 : 5, yaw + 90, 0x6ad8ff); shard(w, x, gy(x, z) + 1, z, 0.9, 17, u > 0 ? -5 : 5, yaw + 90, VIO2, { mat: "glow", col: false }); }
    const [x, z] = P(0, 33), y = gy(x, z);
    ring(w, x, y + 21, z, 8.5, 0.7, 0x9c86ff, { yaw, col: true, seg: 32 });
    ring(w, x, y + 21, z, 7.6, 0.25, TEAL, { yaw, col: false, mat: "glow", seg: 32 });
    shard(w, x, y + 25, z, 1.4, 6, 180, 0, 0x6ad8ff, { col: false }); bead(w, x, y + 21, z, 1.2, VIO2);
    w.pool(x, y + 0.2, z, 12, TEAL, 0.35);
  }
  // 개울이 테를 넘어 흘러드는 곳: 빛 실 몇 가닥
  for (let k = 0; k < 5; k++) { const x = -214 - k * 4, z = 252 + (k % 2) * 6; bead(w, x, gy(x, z) + 0.5, z, 0.5, k % 2 ? TEAL : LIME); }
}

// ── 남동: 노래 나무 마을 ──
// 거대 나방(줄기에 붙어 쉬는 모습): 몸통 + 날개 넷 + 날개 눈무늬(일정한 빛)
function moth(w, x, y, z, nx, nz, s) {
  const yaw = Math.atan2(nx, nz) / DEG;
  tube(w, x, y - s * 1.6, z, x, y + s * 1.6, z, s * 0.42, 0xc8b8a0, { col: true });
  bead(w, x, y + s * 1.9, z, s * 0.5, 0xb8a890, "paint");
  for (const sd of [-1, 1]) {
    tube(w, x, y + s * 2.1, z, x + Math.cos(yaw * DEG) * sd * s * 1.2 + nx * s * 0.5, y + s * 3.4, z - Math.sin(yaw * DEG) * sd * s * 1.2 + nz * s * 0.5, 0.08 * s, 0xc8b8a0);
    for (const [up, sz, tilt] of [[0.7, 3.3, 12], [-0.9, 2.4, -14]]) {
      const ax = x + Math.cos(yaw * DEG) * sd * s * 2.6 + nx * s * 0.3, az = z - Math.sin(yaw * DEG) * sd * s * 2.6 + nz * s * 0.3;
      w.mesh(capG(), M(ax, y + up * s, az, s * sz * 0.7, s * 0.25, s * sz * 0.48, 90, yaw, sd * tilt), up > 0 ? 0xe8dcc0 : 0xd8c8b0, "paint");
      ring(w, ax + nx * s * 0.25, y + up * s, az + nz * s * 0.25, s * sz * 0.22, s * 0.07, up > 0 ? TEAL : PINK, { yaw, col: false, mat: "glow", seg: 18 });
    }
  }
}
function village(w) {
  const r = w.rand, [tx, tz] = TREE, ty = gy(tx, tz), toY = [VIL[0] - tx, VIL[1] - tz], L0 = Math.hypot(...toY), F = [toY[0] / L0, toY[1] / L0];
  yard(w, VIL[0], gy(...VIL), VIL[1], GOLD, TEAL);
  // 줄기: 아래가 굵고 살짝 S 자로 휜다
  const H = 128, pts = [];
  for (let k = 0; k <= 8; k++) { const t = k / 8; pts.push([tx + Math.sin(t * 3.2) * 3, ty - 2 + t * H, tz + Math.sin(t * 2.4 + 1) * 2.5 - 2]); }
  for (let k = 0; k < 8; k++) {
    tube(w, ...pts[k], ...pts[k + 1], 9.5 - k * 0.65, k % 2 ? ROOT2 : 0x553570, { col: true, tag: "노래 나무", seg: 14 });
    if (k > 0) ring(w, ...pts[k], 10 - k * 0.65, 0.3, k % 2 ? TEAL : VIO2, { pitch: 90, col: false, mat: "glow", seg: 24 });
  }
  const tAt = (h) => { const t = Math.min(0.999, Math.max(0, (h + 2) / H)) * 8, i = Math.floor(t), f = t - i; return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f, pts[i][2] + (pts[i + 1][2] - pts[i][2]) * f, 9.5 - t * 0.65]; };
  // 버팀뿌리
  for (let k = 0; k < 8; k++) { const a = k * 45 + 20, L = 20 + (k % 3) * 4, ex = tx + Math.cos(a * DEG) * L, ez = tz + Math.sin(a * DEG) * L; tube(w, tx + Math.cos(a * DEG) * 6, ty + 14, tz + Math.sin(a * DEG) * 6, ex, gy(ex, ez) - 0.5, ez, 2.6, ROOT, { col: true, tag: "노래 나무" }); }
  tube(w, tx + F[0] * 9.6, ty + 2, tz + F[1] * 9.6, pts[6][0] + F[0] * 5.5, pts[6][1], pts[6][2] + F[1] * 5.5, 0.3, TEAL, { mat: "glow" });
  // 선반 버섯 여섯 단(마당 쪽 반원)과 그 위 껍질 집
  const fa = Math.atan2(F[1], F[0]) / DEG, SH = [[24, 13, 0], [42, 11, 58], [44, 10, -60], [64, 12, 18], [84, 10, -36], [102, 8, 62]], shelfTop = [];
  SH.forEach(([h, R, da], i) => {
    const [ax, az, tr] = tAt(h), a = (fa + da) * DEG, cx = ax + Math.cos(a) * (tr + R * 0.55), cz = az + Math.sin(a) * (tr + R * 0.55), y = ty + h;
    w.mesh(capG(), M(cx, y, cz, R, 2.6, R, 0, r() * 360, 0), i % 2 ? 0xa07ac8 : 0x8a6ab8, "paint");
    w.mesh(capG(), M(cx, y - 0.25, cz, R * 0.95, 1.1, R * 0.95, 180, 0, 0), i % 2 ? GOLD : TEAL, "glow");
    ring(w, cx, y + 0.6, cz, R * 0.8, 0.18, i % 2 ? TEAL : GOLD, { pitch: 90, col: false, mat: "glow", seg: 32 });
    for (const q of [0, 45]) { const qq = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, q * DEG, 0)); w.col.addBox(V3(cx, y + 0.5, cz), V3(R * 0.7, 1, R * 0.7), qq, "선반 버섯"); }
    for (let k = 0; k < (R > 10 ? 2 : 1); k++) { const b = a + (k ? 0.7 : -0.5), d = R * 0.48; shellDome(w, null, cx + Math.cos(b) * d, cz + Math.sin(b) * d, y + 1.3, 2.4 + r() * 0.9, { light: [TEAL, GOLD, PINK][(i + k) % 3], top: false, doors: 1 }); }
    shelfTop.push([cx + Math.cos(a) * R * 0.6, y + 1.2, cz + Math.sin(a) * R * 0.6]);
  });
  // 단과 단 사이 늘어진 빛 줄(노래 줄)과 매단 등불
  for (const [i, j] of [[0, 1], [0, 2], [1, 3], [2, 3], [3, 4], [4, 5], [3, 5]]) {
    const A = shelfTop[i], B = shelfTop[j]; let prev = A;
    for (let k = 1; k <= 8; k++) { const t = k / 8, p = [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t - Math.sin(t * Math.PI) * 4, A[2] + (B[2] - A[2]) * t]; tube(w, ...prev, ...p, 0.12, (i + j) % 2 ? TEAL : GOLD, { mat: "glow" }); if (k % 3 === 0) bead(w, p[0], p[1] - 1.2, p[2], 0.55, (i + k) % 2 ? PINK : GOLD); prev = p; }
  }
  // 수관: 굵은 가지 다섯 + 잎 덩이(아랫면 빛) — 멀리서 보이는 둥근 머리
  const top = pts[8];
  for (let k = 0; k < 6; k++) {
    const a = k * 60 + 15, e = [top[0] + Math.cos(a * DEG) * 22, top[1] + 4 + (k % 2) * 6, top[2] + Math.sin(a * DEG) * 22];
    tube(w, top[0], top[1] - 8, top[2], ...e, 2.2, ROOT2, { col: true, tag: "노래 나무" });
    lump(w, e[0], e[1] + 3, e[2], 14, 7, 14, k % 2 ? 0x6a3cd0 : 0x3a6ad8, { mat: "paint", col: true });
    lump(w, e[0], e[1], e[2], 12, 1.6, 12, k % 2 ? PINK : TEAL, { mat: "glow" });
    for (let j = 0; j < 4; j++) { const b = j * 1.57 + k, qx = e[0] + Math.cos(b) * 9, qz = e[2] + Math.sin(b) * 9, Lh = 6 + ((j + k) % 3) * 4; tube(w, qx, e[1] - 1, qz, qx, e[1] - 1 - Lh, qz, 0.12, k % 2 ? PINK : TEAL, { mat: "glow" }); bead(w, qx, e[1] - 1.4 - Lh, qz, 0.5, GOLD); }
  }
  lump(w, top[0], top[1] + 10, top[2], 18, 9, 18, 0x4a3ac0, { mat: "paint", col: true });
  lump(w, top[0], top[1] + 6, top[2], 16, 1.8, 16, TEAL, { mat: "glow" });
  // 줄기에 쉬는 거대 나방 셋(마당 반대쪽·옆)
  for (const [h, da, s] of [[34, 150, 2.6], [56, -120, 2.2], [78, 110, 2.4]]) { const [ax, az, tr] = tAt(h), a = (fa + da) * DEG, nx = Math.cos(a), nz = Math.sin(a); moth(w, ax + nx * (tr + s * 0.6), ty + h, az + nz * (tr + s * 0.6), nx, nz, s); }
  // 임무 장치 — 노래 고치: 마당 쪽으로 뻗은 낮은 가지 끝에 매단 커다란 고치(빛 띠 셋)
  {
    const [ax, az, tr] = tAt(40), a = (fa - 25) * DEG, e = [ax + Math.cos(a) * 26, ty + 44, az + Math.sin(a) * 26];
    tube(w, ax + Math.cos(a) * tr * 0.8, ty + 40, az + Math.sin(a) * tr * 0.8, ...e, 1.8, ROOT2, { col: true, tag: "노래 나무" });
    const cy = e[1] - 14, cg = gy(e[0], e[2]);
    for (let k = 0; k < 3; k++) { const b = k * 2.1, qx = e[0] + Math.cos(b) * 1.2, qz = e[2] + Math.sin(b) * 1.2; tube(w, qx, e[1], qz, e[0], cy + 7.5, e[2], 0.12, 0xe8e0f0); }
    w.mesh(sphG(), M(e[0], cy, e[2], 3.6, 7.5, 3.6), 0xf0e4d8, "paint");
    for (const hh of [-3.5, 0, 3.5]) ring(w, e[0], cy + hh, e[2], 3.6 * Math.sqrt(1 - (hh / 7.5) ** 2) + 0.05, 0.22, hh ? GOLD : PINK, { pitch: 90, col: false, mat: "glow", seg: 24 });
    bead(w, e[0], cy - 7.8, e[2], 0.7, PINK);
    w.col.addSphere(V3(e[0], cy + 2, e[2]), 3.6, "노래 고치"); w.col.addSphere(V3(e[0], cy - 3, e[2]), 3.4, "노래 고치");
    w.pool(e[0], cg + 0.1, e[2], 9, PINK, 0.3);
  }
  // 마당 가장자리: 뼈 등불 기둥과 빛 버섯(엄폐물)
  for (let k = 0; k < 12; k++) {
    const a = k * 30 + r() * 8, d = 34 + r() * 10, x = VIL[0] + Math.cos(a * DEG) * d, z = VIL[1] + Math.sin(a * DEG) * d;
    if (!okCover("village", x, z) || Math.hypot(x - tx, z - tz) < 26 || Math.max(Math.abs(x), Math.abs(z)) > 314) continue;
    const y = gy(x, z);
    if (k % 2) glowShroom(w, x, z, y, 1.8 + r(), r, { glow: [GOLD, TEAL, PINK][k % 3] });
    else { tube(w, x, y - 0.3, z, x, y + 6, z, 0.4, BONE, { col: true }); ring(w, x, y + 6.4, z, 0.9, 0.18, BONE2, { pitch: 90, col: false, seg: 12 }); bead(w, x, y + 6.6, z, 0.7, GOLD); w.pool(x, y + 0.1, z, 4, GOLD, 0.25); }
  }
  w.pool(tx, ty + 0.1, tz, 30, TEAL, 0.18);
}

export function outer(w, K, ctx) {
  lake(w); burn(w); grotto(w); village(w);
  for (const k in LANES) guideLane(w, LANES[k], { color: LANE_COL });
}
