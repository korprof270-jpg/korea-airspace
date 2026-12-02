// 빛 바다 — 바깥 바다 확장 구역 (맵 반경 232 → 310)
//  일곱 섬 고리 너머, 얕은 빛 바다가 끝나는 곳에 새 구역 넷. 고리 섬마다 바깥으로 넓은 뿌리 둑길(마루 18 m)이 하나씩 뻗는다
//  북   파도문 암초벽 (30, -262)  — 바깥 대양의 너울이 부서지는 산호 암초벽(마루 22 m). 에일은 벽 가운데 물길에 '파도문'을 세워
//                                   노래로 파도를 달랜다. 벽 밖엔 부서지는 큰 파도 마루(정지한 빛 물마루), 문 양옆엔 망보는 소라 첨탑 둘
//  동남동 가라앉은 돔 시가 (222, 139) — 합창당이 가라앉기 전 에일이 살던 껍질 돔 거리. 진주 광장 둘레 받침 위에 큰 돔이 서고, 돔 사이를 관이 잇는다.
//                                   광장 가의 '울림 종탑'이 임무 장치
//  서   켈프 탑 숲 (-262, 37)     — 깊은 골 사이 바위 둔덕마다 40~60 m 켈프 탑. 에일은 켈프 실로 노래 줄을 꼰다 → '켈프 물레'
//  남서 연잎 마을 (-124, 232)     — 얕은 석호에 뜬 거대한 연잎과 줄기 위로 오른 연잎 계단, 36 m 연꽃 탑. '연밥 꼬투리'가 노래를 이어 보낸다
//  주 비행로(유도등 폭 22 m): 합창당 북쪽·물기둥 여울 → 암초벽, 뼈 여울·등대 암초 → 돔 시가, 산호 탑 숲·진주 여울 → 켈프 숲, 등불 나루·진주 여울 → 연잎 마을
//  각 구역 가운데 지름 60 m(지상 ~ 40 m)는 비운다. 비행 한계는 반경 - 2(= 308): 암초벽 마루 뒤와 파도 마루는 배경
//  빛은 모두 일정한 밝기(깜빡이·맥동 없음 — 이 맵의 일렁임이 눈 아프다는 말을 들었다). 임무 장치는 모양만
import * as THREE from "../../vendor/three.module.min.js";
import { M, tube, bead, lump, V3, DEG, ring, lumpG, shard, curveTube, conch, sunkDome, coralTower, lantern, anemone, barnacles, coralBush, scallopG, padG,
  NACRE, NACRE2, INDIGO, INDIGO2, AQUA, BLUE, BLUE2, ROSE, AMBER, BONE, BONE2, ROOT2,
  WY, height, OZ, OISL, WALL, ODOMES, KNOLLS, LISL, OP, OCAUSE, OCAUSE_W, cwAt } from "./ailsea-kit.js";
import { ribArch } from "./ail-kit.js";
import { lane as guideLane } from "./lanes.js";

const gy = (x, z) => Math.max(WY, height(x, z));
export const ZONE = OZ;

// 주 비행로 중심선 [x, z]
export const LANES = {
  north: [[0, -128], [8, -170], [22, -214], [30, -238]],
  geyser: [[104, -180], [70, -218], [44, -242]],
  boneDome: [[190, 52], [204, 92], [214, 116]],
  isletDome: [[136, 150], [172, 146], [198, 142]],
  coralKelp: [[-212, -24], [-236, 4], [-250, 20]],
  pearlKelp: [[-182, 96], [-218, 68], [-242, 50]],
  landLily: [[-26, 182], [-66, 198], [-102, 220]],
  pearlLily: [[-160, 152], [-158, 188], [-132, 214]],
};
const LANE_COL = 0x8ff5e6;
export function onLane(x, z, m = 14) {
  for (const k in LANES) { const pts = LANES[k]; for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], dx = pts[i + 1][0] - ax, dz = pts[i + 1][1] - az, t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    if (Math.hypot(x - ax - dx * t, z - az - dz * t) < m) return true;
  } }
  return false;
}
const inYard = (k, x, z, r = 31) => Math.hypot(x - OZ[k][0], z - OZ[k][1]) < r;
const okCover = (k, x, z) => !onLane(x, z, 14) && !inYard(k, x, z);

// 비행로와 구역 마당을 미리 비워 둔다(기존 구역의 큰 구조물이 비행로 위에 서지 않게) — 다른 구역보다 먼저 부른다
export function reserve(ctx) {
  for (const k in LANES) { const pts = LANES[k]; for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1], L = Math.hypot(bx - ax, bz - az);
    for (let d = 0; d <= L; d += 6) ctx.taken.push([ax + ((bx - ax) * d) / L, az + ((bz - az) * d) / L, 11]);
  } }
  for (const k in OZ) ctx.taken.push([OZ[k][0], OZ[k][1], 31]);
}

// 바닥 빛 무늬: 마당을 알리는 동심원(충돌 없음, 일정한 밝기)
function yard(w, k, c1, c2) {
  const [x, z] = OZ[k], y = gy(x, z);
  ring(w, x, y + 0.25, z, 29, 0.2, c1, { pitch: 90, col: false, mat: "glow", seg: 56 });
  ring(w, x, y + 0.25, z, 9, 0.16, c2, { pitch: 90, col: false, mat: "glow", seg: 32 });
  w.pool(x, y + 0.1, z, 10, c2, 0.22);
}

// ── 바깥 둑길 꾸밈: 마루 양 가장자리의 뿌리 빛 줄 ──
function causeways(w) {
  for (const C of OCAUSE) {
    for (const sd of [-1, 1]) {
      const pts = [];
      for (let k = 0; k <= 40; k++) {
        const p = cwAt(C, k / 40), x = p.x - p.uz * sd * (OCAUSE_W + 0.6), z = p.z + p.ux * sd * (OCAUSE_W + 0.6), y = height(x, z);
        if (y < 0.4) { if (pts.length > 1) curveTube(w, pts.splice(0), 0.55, 0.55, ROOT2, { col: false, seg: 5, glow: sd > 0 ? AQUA : BLUE2 }); pts.length = 0; continue; }
        pts.push([x, y + 0.35, z]);
      }
      if (pts.length > 1) curveTube(w, pts, 0.55, 0.55, ROOT2, { col: false, seg: 5, glow: sd > 0 ? AQUA : BLUE2 });
    }
  }
}

// ── 북 파도문 암초벽 ──
// 부서지는 파도 마루: 벽 바깥(반경 WALL.r + 18)을 따라 안쪽으로 말려 드는 물마루 면 + 물거품 빛 테
function breaker(w) {
  const prof = [[0, -1], [-2, 10], [-1.5, 21], [-5, 31], [-12, 36], [-18, 35], [-21.5, 30]];   // 벽 마루(22 m) 위로 물마루가 보이게
  const NA = 64, pos = [], idx = [], R0 = WALL.r + 20, lip = [];
  for (let i = 0; i <= NA; i++) {
    const da = -WALL.span - 4 + ((WALL.span * 2 + 8) * i) / NA, a = (WALL.a + da) * DEG, k = 0.55 + 0.45 * Math.cos((da / (WALL.span + 4)) * Math.PI * 0.5), wob = Math.sin(i * 0.9) * 1.6;
    for (const [dr, y] of prof) { const r = R0 + wob + dr * k; pos.push(Math.cos(a) * r, y * k, Math.sin(a) * r); }
    const [ldr, ly] = prof[prof.length - 1], lr = R0 + wob + ldr * k;
    lip.push([Math.cos(a) * lr, ly * k, Math.sin(a) * lr]);
  }
  const P = prof.length;
  for (let i = 0; i < NA; i++) for (let j = 0; j < P - 1; j++) { const a = i * P + j, b = a + 1, c = a + P, d = c + 1; idx.push(a, c, b, b, c, d, a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  g.setIndex(idx); g.computeVertexNormals();
  w.mesh(g, new THREE.Matrix4(), 0x1d5f96, "paint");
  w.disposables.push(g);
  curveTube(w, lip, 0.9, 0.9, 0xc8fff4, { mat: "glow", seg: 5 });
  // 물마루 안쪽의 은은한 빛 줄(일정한 밝기)
  for (let i = 0; i < NA; i += 2) { const p = lip[i], q = lip[i + 2]; if (!q) break; tube(w, p[0], p[1] - 4, p[2], q[0], q[1] - 4, q[2], 0.25, AQUA, { mat: "glow", seg: 3 }); }
}
function wallZone(w, K, ctx) {
  const r = w.rand, a = WALL.a * DEG, gx = Math.cos(a), gz = Math.sin(a), tx = -gz, tz = gx;
  yard(w, "wall", AQUA, ROSE);
  breaker(w);
  // 벽 마루의 물거품 빛 줄과 산호 탑(물길 문은 비운다)
  let prev = null;
  for (let da = -WALL.span; da <= WALL.span; da += 2) {
    const aa = (WALL.a + da) * DEG, x = Math.cos(aa) * (WALL.r + 6), z = Math.sin(aa) * (WALL.r + 6), u = Math.abs(WALL.r * Math.sin(da * DEG));
    if (u < WALL.gw + 9) { prev = null; continue; }
    const p = [x, gy(x, z) + 0.4, z];
    if (prev) tube(w, ...prev, ...p, 0.35, 0xc8fff4, { mat: "glow", seg: 4 });
    prev = p;
  }
  for (let da = -WALL.span + 3; da <= WALL.span - 3; da += 5.5) {
    const aa = (WALL.a + da + (r() - 0.5) * 2) * DEG, d = WALL.r - 8 + r() * 10, x = Math.cos(aa) * d, z = Math.sin(aa) * d, u = Math.abs(WALL.r * Math.sin(da * DEG));
    if (u < WALL.gw + 12 || height(x, z) < 6) continue;
    coralTower(w, null, x, height(x, z), z, 12 + r() * 10, 1.0, r, { colors: r() < 0.5 ? [0xe85aa8, 0xc0408e, 0xff86c4] : [0xff8a6a, 0xd06a5a, 0xffb08a], tip: r() < 0.5 ? ROSE : AMBER, depth: 2 });
  }
  // 임무 장치 — 파도문: 물길 위에 걸린 진주 아치(안쪽 폭 32 m, 높이 32 m), 아치 둘레의 조개 부챗살, 발치에 열어 둔 조개 수문 두 짝
  {
    const cr = WALL.r - 10, cx = gx * cr, cz = gz * cr, half = 17;
    const ax = cx - tx * half, az = cz - tz * half, bx = cx + tx * half, bz = cz + tz * half;
    const pts = ribArch(w, null, ax, gy(ax, az) - 0.5, az, bx, gy(bx, bz) - 0.5, bz, 32, { t: 2.2, n: 16, color: NACRE, color2: INDIGO2, light: AQUA, name: "파도문", pts: 400 });
    for (let k = 1; k < pts.length - 1; k += 2) {
      const p = pts[k], ox = p[0] - cx, oy = p[1] - Math.min(gy(ax, az), gy(bx, bz)), oz = p[2] - cz, L = Math.hypot(ox, oy, oz), s = 6 + 5 * Math.sin((k / (pts.length - 1)) * Math.PI);
      const e = [p[0] + (ox / L) * s, p[1] + (oy / L) * s, p[2] + (oz / L) * s];
      tube(w, ...p, ...e, 0.9, k % 4 === 1 ? NACRE2 : NACRE, { col: true, seg: 6 });
      bead(w, ...e, 1.1, k % 4 === 1 ? AQUA : ROSE);
    }
    // 아치 꼭대기의 노래 줄(늘어진 빛 가닥, 충돌 없음)
    const top = pts[pts.length >> 1];
    for (let k = -2; k <= 2; k++) { const qx = top[0] + tx * k * 3, qz = top[2] + tz * k * 3, L = 4 + (Math.abs(k) % 2) * 3; tube(w, qx, top[1] - 2.4, qz, qx, top[1] - 2.4 - L, qz, 0.12, BLUE2, { mat: "glow" }); bead(w, qx, top[1] - 2.8 - L, qz, 0.5, k % 2 ? ROSE : AQUA); }
    // 조개 수문 두 짝: 물길 양옆 벽에 기대 세워 둔 큰 조개 껍데기
    for (const s of [-1, 1]) {
      const fx = cx + tx * s * 23 - gx * 4, fz = cz + tz * s * 23 - gz * 4, yaw = Math.atan2(tx * s, tz * s) / DEG;
      w.mesh(scallopG(), M(fx, gy(fx, fz) - 0.5, fz, 9, 8, 13, -72, yaw + 180, 0), s > 0 ? NACRE2 : NACRE, "paint");
      w.col.addSphere(V3(fx, gy(fx, fz) + 5, fz), 5);
      w.pool(fx, gy(fx, fz) + 0.1, fz, 10, AQUA, 0.3);
    }
    w.pool(cx, 0.15, cz, 18, AQUA, 0.35);
  }
  // 문 양옆 벽 위의 망보는 소라 첨탑 둘(멀리서 보이는 표지)
  for (const s of [-1, 1]) {
    const cr = WALL.r - 2, x = gx * cr + tx * s * 40, z = gz * cr + tz * s * 40;
    conch(w, null, x, gy(x, z), z, 38, 4.4, { light: s > 0 ? AQUA : BLUE2, light2: ROSE, tilt: 4, az: WALL.a + 180, color: NACRE });
    lump(w, x, gy(x, z) + 0.6, z, 6.5, 2.2, 6.5, INDIGO2);
    ring(w, x, gy(x, z) + 20, z, 6, 0.22, ROSE, { pitch: 90, col: false, mat: "glow", seg: 28 });
  }
  // 평대 가장자리 낮은 엄폐물: 산호 덤불·말미잘·따개비 바위
  const [zx, zz] = OZ.wall;
  for (let i = 0; i < 16; i++) {
    const aa = (i / 16) * Math.PI * 2 + r() * 0.3, d = 33 + r() * 9, x = zx + Math.cos(aa) * d, z = zz + Math.sin(aa) * d;
    if (!okCover("wall", x, z) || height(x, z) < 0.8) continue;
    const y = gy(x, z);
    if (i % 3 === 0) { lump(w, x, y + 0.8, z, 3.4, 2.2, 3.4, 0x6a4aa8, { col: true }); barnacles(w, x, y + 2, z, 1.2, r, 4); }
    else if (i % 3 === 1) coralBush(w, x, y, z, 1.4 + r() * 0.6, r);
    else anemone(w, x, y, z, 1.4 + r() * 0.4, r);
  }
}

// ── 동남동 가라앉은 돔 시가 ──
function bell(w, x, z, yaw) {
  // 임무 장치 — 울림 종탑: 뼈 다리 둘(높이 26 m)과 굽은 들보, 거기 매단 큰 소라 종(지름 10 m)
  const y0 = gy(x, z), c = Math.cos(yaw * DEG), s = Math.sin(yaw * DEG), half = 10;
  const top = [];
  for (const sd of [-1, 1]) {
    const fx = x + c * half * sd, fz = z + s * half * sd;
    lump(w, fx, y0 + 0.6, fz, 3.6, 1.8, 3.6, INDIGO2);
    curveTube(w, [[fx, y0 - 0.5, fz], [fx - c * sd * 1.2, y0 + 13, fz - s * sd * 1.2], [fx - c * sd * 3, y0 + 25, fz - s * sd * 3]], 1.4, 1.0, sd > 0 ? BONE : BONE2, { col: true, seg: 7 });
    top.push([fx - c * sd * 3, y0 + 25, fz - s * sd * 3]);
  }
  const beam = [];
  for (let k = 0; k <= 8; k++) { const t = k / 8; beam.push([top[0][0] + (top[1][0] - top[0][0]) * t, top[0][1] + Math.sin(t * Math.PI) * 4, top[0][2] + (top[1][2] - top[0][2]) * t]); }
  curveTube(w, beam, 1.2, 1.2, BONE, { col: true, seg: 7, knob: BONE2, glow: AQUA });
  const g = new THREE.LatheGeometry([[0, 1], [1.4, 0.98], [2.4, 0.82], [3.0, 0.5], [3.6, 0.18], [5, 0], [4.7, 0.06], [3.3, 0.24], [2.6, 0.55], [1.8, 0.85], [0, 0.92]].map(([r, h]) => new THREE.Vector2(r, h)), 20);
  g.computeVertexNormals(); w.disposables.push(g);
  const by = y0 + 13;
  w.mesh(g, M(x, by, z, 1, 9, 1), NACRE2, "paint");
  w.col.addSphere(V3(x, by + 4, z), 4); w.col.addSphere(V3(x, by + 1.2, z), 4.4);
  ring(w, x, by + 0.4, z, 4.9, 0.25, AQUA, { pitch: 90, col: false, mat: "glow", seg: 32 });
  ring(w, x, by + 5, z, 3.0, 0.18, ROSE, { pitch: 90, col: false, mat: "glow", seg: 24 });
  tube(w, x, by + 9, z, x, y0 + 29, z, 0.3, ROOT2);
  bead(w, x, by - 1.4, z, 1.1, AQUA);
  w.pool(x, y0 + 0.1, z, 12, AQUA, 0.3);
}
function domeZone(w, K, ctx) {
  const r = w.rand, [zx, zz] = OZ.dome;
  yard(w, "dome", AQUA, BLUE2);
  const placed = [];
  ODOMES.forEach(([a, d, R], i) => {
    const [x, z] = OP("dome", a, d), y0 = height(x, z), big = i < 5;
    sunkDome(w, null, x, y0 - R * 0.12, z, R, { tilt: big ? 3 + (i % 3) * 2 : 10 + i, az: a + 180, sy: big ? 1.15 : 1.02, light: i % 2 ? BLUE2 : AQUA, light2: ROSE, mast: big ? 0.45 : 0.3 });
    lump(w, x, y0 + 0.2, z, R * 1.08, 1.6, R * 1.08, INDIGO2);
    w.pool(x, Math.max(WY, y0) + 0.12, z, R * 1.5, i % 2 ? BLUE : AQUA, 0.3);
    placed.push([x, z, R, y0]);
    ctx.air.push([x, y0 + R * 0.5, z, R * 1.2]);
  });
  // 큰 돔 꼭대기의 소라 첨탑(가장 큰 돔이 구역 표지)
  { const [x, z, R, y0] = placed[2]; conch(w, null, x, y0 + R * 1.15, z, 24, 3.2, { light: AQUA, light2: ROSE, color: NACRE }); }
  // 이웃한 큰 돔을 잇는 굽은 관(돔 사이로, 관 밑으로 날아 지날 수 있다)
  for (const [i, j] of [[0, 1], [1, 2], [2, 3], [3, 4]]) {
    const A = placed[i], B = placed[j], dx = B[0] - A[0], dz = B[1] - A[1], L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L, pts = [];
    const top = Math.max(A[2], B[2]) * 0.9 + 8;
    for (let k = 0; k <= 10; k++) { const t = k / 10, s = A[2] * 0.72 + (L - A[2] * 0.72 - B[2] * 0.72) * t; pts.push([A[0] + ux * s, A[2] * 0.62 + (B[2] - A[2]) * 0.62 * t + Math.sin(t * Math.PI) * (top - A[2] * 0.62), A[1] + uz * s]); }
    curveTube(w, pts, 1.4, 1.4, NACRE2, { col: true, color2: NACRE, glow: AQUA, seg: 8 });
    const m = pts[5];
    if (L - A[2] - B[2] > 7) w.gap("돔 시가 관 아래", m[0], m[1] * 0.5, m[2], Math.atan2(-dz, dx) / DEG, Math.max(7, L - A[2] - B[2]), m[1] - 3.5, 240);
  }
  // 광장 가의 진주 등불(둘레, 비행로 입구는 비운다)
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * 360 + 11, [x, z] = OP("dome", a, OISL.dome.R - 1.5);
    if (onLane(x, z, 12)) continue;
    lantern(w, null, x, gy(x, z), z, 5.5, a + 180, i % 3 ? AQUA : ROSE, { col: false });
  }
  bell(w, ...OP("dome", 210, 41), 120);
  // 가장자리 엄폐물: 반쯤 묻힌 작은 돔·쓰러진 소라
  for (let i = 0; i < 9; i++) {
    const a = r() * 360, d = 34 + r() * 12, [x, z] = OP("dome", a, d);
    if (!okCover("dome", x, z) || !ctx.free(x, z, 5)) continue;
    if (i % 2) sunkDome(w, null, x, WY - 1.5, z, 3.5 + r() * 2, { tilt: 14 + r() * 20, light: AQUA, mast: 0 });
    else conch(w, null, x, WY - 1, z, 12 + r() * 6, 2.2, { tilt: 60 + r() * 15, az: r() * 360, light: BLUE2, color: NACRE2 });
    ctx.taken.push([x, z, 6]);
  }
  void zx; void zz;
}

// ── 서 켈프 탑 숲 ──
const KELP1 = 0x23705a, KELP2 = 0x2f8a6a, KELP3 = 0x3aa07a;
function kelpTower(w, x, y0, z, H, r) {
  const N = 9, ph = r() * 6.28, sw = 2.2 + r() * 2, pts = [];
  for (let i = 0; i <= N; i++) { const t = i / N; pts.push([x + Math.sin(t * 3.4 + ph) * sw * t, y0 - 0.5 + t * H, z + Math.cos(t * 2.7 + ph) * sw * t]); }
  for (let i = 0; i < N; i++) {
    const rr = 1.1 - (i / N) * 0.6;
    tube(w, ...pts[i], ...pts[i + 1], rr, i % 2 ? KELP1 : KELP2, { col: true, seg: 6 });
    if (i < 2) continue;
    // 잎(납작한 덩어리)과 빛 공기주머니
    const p = pts[i], a = ph + i * 2.1, L = 4 + r() * 2.5, cx = Math.cos(a), cz = Math.sin(a);
    w.mesh(lumpG(), M(p[0] + cx * L * 0.55, p[1] - 1, p[2] + cz * L * 0.55, L * 0.55, 0.22, 1.3, -(a / DEG), 0, -18), KELP3, "flat");
    bead(w, p[0] + cx * 1.3, p[1] - 0.6, p[2] + cz * 1.3, 0.6, AMBER);
  }
  const top = pts[N];
  for (let k = 0; k < 4; k++) { const a = ph + k * 1.57; w.mesh(lumpG(), M(top[0] + Math.cos(a) * 2.6, top[1] + 0.6, top[2] + Math.sin(a) * 2.6, 3, 0.25, 1.2, 0, -(a / DEG), 20), KELP3, "flat"); }
  bead(w, top[0], top[1] + 1, top[2], 1.2, AMBER);
  return top;
}
function kelpZone(w, K, ctx) {
  const r = w.rand, [zx, zz] = OZ.kelp, tops = [];
  yard(w, "kelp", AMBER, AQUA);
  const plant = (x, z, H) => {
    if (inYard("kelp", x, z, 33) || onLane(x, z, 14) || !ctx.free(x, z, 3)) return;
    const top = kelpTower(w, x, height(x, z), z, H, r);
    tops.push(top); ctx.taken.push([x, z, 4]);
  };
  KNOLLS.forEach(([a, d, R, t], i) => {
    if (i === KNOLLS.length - 1) return;   // 마지막 둔덕은 켈프 물레 자리
    const [x, z] = OP("kelp", a, d), n = R > 10 ? 3 : 2;
    for (let k = 0; k < n; k++) { const aa = r() * 6.28, dd = r() * R * 0.5; plant(x + Math.cos(aa) * dd, z + Math.sin(aa) * dd, 40 + r() * 20 + t); }
    lump(w, x, t - 0.4, z, R * 0.4, 1.4, R * 0.4, 0x1e4a5a);
  });
  // 둔덕 사이 깊은 골에서 솟은 켈프
  for (let i = 0; i < 26; i++) { const a = r() * 360, d = 40 + r() * 46, [x, z] = OP("kelp", a, d); if (Math.hypot(x, z) > 330) continue; plant(x, z, 44 + r() * 14); }
  // 켈프 꼭대기를 잇는 늘어진 노래 줄(가까운 것끼리, 충돌 없음)
  const used = new Set();
  tops.forEach((a, i) => {
    let best = -1, bd = 1e9;
    tops.forEach((b, j) => { if (j === i || used.has(j * 1000 + i)) return; const d = Math.hypot(a[0] - b[0], a[2] - b[2]); if (d < bd && d > 8) { bd = d; best = j; } });
    if (best < 0 || bd > 34) return;
    used.add(i * 1000 + best);
    const b = tops[best];
    let prev = a;
    for (let k = 1; k <= 8; k++) { const t = k / 8, p = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - Math.sin(t * Math.PI) * 5, a[2] + (b[2] - a[2]) * t]; tube(w, ...prev, ...p, 0.12, i % 2 ? AQUA : ROSE, { mat: "glow", seg: 3 }); prev = p; }
  });
  // 모래톱 가장자리 엄폐물: 바위와 말미잘
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + r() * 0.3, d = 22 + r() * 6, x = zx + Math.cos(a) * d, z = zz + Math.sin(a) * d;
    if (onLane(x, z, 13) || height(x, z) < 0.5) continue;
    if (i % 2) { lump(w, x, gy(x, z) + 0.6, z, 2.8, 2, 2.8, 0x2a5a6a, { col: true }); barnacles(w, x, gy(x, z) + 1.6, z, 1, r, 4); }
    else anemone(w, x, gy(x, z), z, 1.3 + r() * 0.4, r, { glow: AMBER });
  }
  // 임무 장치 — 켈프 물레: 뼈 A 틀 둘 사이에 누운 큰 북(지름 7 m) 위로 감긴 빛 켈프 실, 실은 이웃 켈프 꼭대기로 오른다
  {
    const [a, d] = KNOLLS[KNOLLS.length - 1], [x, z] = OP("kelp", a, d), y0 = gy(x, z), ta = (a + 90) * DEG, c = Math.cos(ta), s = Math.sin(ta), hy = y0 + 7;
    for (const sd of [-1, 1]) {
      const fx = x + c * 6 * sd, fz = z + s * 6 * sd;
      for (const k of [-1, 1]) { const ox = Math.cos(a * DEG) * 3.5 * k, oz = Math.sin(a * DEG) * 3.5 * k; tube(w, fx + ox, y0 - 0.4, fz + oz, fx, hy + 1, fz, 0.6, BONE2, { col: true, seg: 6 }); }
      lump(w, fx, hy + 1, fz, 1.2, 1.2, 1.2, BONE);
    }
    tube(w, x - c * 6.4, hy, z - s * 6.4, x + c * 6.4, hy, z + s * 6.4, 0.5, BONE);
    tube(w, x - c * 4.6, hy, z - s * 4.6, x + c * 4.6, hy, z + s * 4.6, 3.5, KELP1, { col: true, seg: 12 });
    for (let k = -3; k <= 3; k++) { const bx = x + c * k * 1.3, bz = z + s * k * 1.3; ring(w, bx, hy, bz, 3.6, 0.22, k % 2 ? AMBER : AQUA, { yaw: -a + 0, col: false, mat: "glow", seg: 24 }); }
    for (const sd of [-1, 1]) ring(w, x + c * 4.8 * sd, hy, z + s * 4.8 * sd, 4.4, 0.45, NACRE2, { yaw: -a, col: false, seg: 24 });
    // 실: 북에서 가까운 켈프 꼭대기 셋으로
    const near = tops.slice().sort((p, q) => Math.hypot(p[0] - x, p[2] - z) - Math.hypot(q[0] - x, q[2] - z)).slice(0, 3);
    for (const t of near) { if (Math.hypot(t[0] - x, t[2] - z) > 40) continue; tube(w, x, hy + 3.5, z, t[0], t[1] - 2, t[2], 0.14, AMBER, { mat: "glow", seg: 3 }); }
    w.pool(x, y0 + 0.1, z, 11, AMBER, 0.3);
  }
}

// ── 남서 연잎 마을 ──
const PAD1 = 0x2a8a7a, PAD2 = 0x3a6ab0, STALK = 0x2a7a5a;
function raisedPad(w, x, z, h, R, c) {
  const y0 = height(x, z);
  curveTube(w, [[x, y0 - 0.5, z], [x + 1.2, y0 + h * 0.4, z - 0.8], [x - 0.6, y0 + h * 0.75, z + 0.6], [x, h - 0.4, z]], 1.3, 0.9, STALK, { col: true, seg: 7 });
  w.cyl(x, h - 0.7, z, R * 0.97, 0.6, c, { mat: "paint", col: true });
  w.mesh(padG(), M(x, h - 0.12, z, R, R, R, 0, (x * 17) % 360, 0), c, "paint");
  ring(w, x, h - 0.2, z, R * 0.96, 0.14, AQUA, { pitch: 90, col: false, mat: "glow", seg: 32 });
}
function lilyZone(w, K, ctx) {
  const r = w.rand, [zx, zz] = OZ.lily;
  yard(w, "lily", ROSE, AQUA);
  // 물 위에 뜬 큰 연잎(낮은 것, 충돌 없음) — 광장 섬 둘레
  for (let i = 0, k = 0; i < 200 && k < 26; i++) {
    const a = r() * 6.28, d = 18 + r() * 52, x = zx + Math.cos(a) * d, z = zz + Math.sin(a) * d;
    if (height(x, z) > -0.3 || onLane(x, z, 10)) continue;
    const s = 3 + r() * 6;
    w.mesh(padG(), M(x, 0.06 + (k % 3) * 0.01, z, s, s, s, 0, r() * 360, 0), k % 4 ? PAD1 : PAD2, "paint");
    if (k % 3 === 0) { bead(w, x, 0.7, z, 0.4 + s * 0.06, k % 2 ? ROSE : AQUA); w.pool(x, 0.08, z, s * 1.4, k % 2 ? ROSE : AQUA, 0.3); }
    k++;
  }
  // 줄기 위로 오른 연잎 계단(높이 8~22 m) — 집과 등불이 얹혔다
  const PADS = [[20, 50, 10, 9], [70, 46, 13, 10], [105, 54, 22, 12], [200, 46, 16, 9], [222, 62, 8, 8], [-60, 52, 18, 9]];
  const tops = [];
  PADS.forEach(([a, d, h, R], i) => {
    const [x, z] = OP("lily", a, d);
    if (onLane(x, z, 12 + R)) return;
    raisedPad(w, x, z, h, R, i % 2 ? PAD2 : PAD1);
    // 연잎 위 집: 작은 껍질 돔과 소라 집
    const hx = x + Math.cos(a * DEG) * R * 0.35, hz = z + Math.sin(a * DEG) * R * 0.35;
    if (i % 2) sunkDome(w, null, hx, h - 0.6, hz, 3 + R * 0.1, { tilt: 4, light: AQUA, light2: ROSE, mast: 0.4 });
    else conch(w, null, hx, h, hz, 8 + R * 0.4, 2.4, { light: ROSE, light2: AQUA, color: NACRE });
    lantern(w, null, x - Math.cos(a * DEG) * R * 0.5, h, z - Math.sin(a * DEG) * R * 0.5, 4, a + 180, AMBER, { col: false });
    tops.push([x, h + 6, z]);
    ctx.air.push([x, h, z, R + 2]);
  });
  // 연잎 계단 사이 늘어진 등불 줄(충돌 없음)
  for (let i = 0; i < tops.length - 1; i++) {
    const a = tops[i], b = tops[i + 1];
    if (Math.hypot(a[0] - b[0], a[2] - b[2]) > 50) continue;
    let prev = a;
    for (let k = 1; k <= 8; k++) { const t = k / 8, p = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - Math.sin(t * Math.PI) * 4, a[2] + (b[2] - a[2]) * t]; tube(w, ...prev, ...p, 0.1, BLUE2, { mat: "glow", seg: 3 }); if (k % 2 === 0 && k < 8) bead(w, ...p, 0.45, k % 4 ? ROSE : AMBER); prev = p; }
  }
  // 작은 섬의 집들
  LISL.forEach(([a, d, R], i) => {
    if (i < 2) return;   // 앞의 둘은 연꽃 탑·연밥 꼬투리 자리
    const [x, z] = OP("lily", a, d), y0 = gy(x, z);
    sunkDome(w, null, x, y0 - 1, z, R * 0.5, { tilt: 5, light: AQUA, light2: ROSE, mast: 0.4 });
    conch(w, null, x + R * 0.5, y0, z - R * 0.3, 10, 2.2, { light: AMBER, light2: AQUA, color: NACRE2 });
  });
  // 연꽃 탑(구역 표지): 섬에서 오른 굵은 줄기(36 m) 위의 큰 연꽃, 빛 꽃잎 두 겹과 노란 연밥
  {
    const [a, d] = LISL[0], [x, z] = OP("lily", a, d), y0 = gy(x, z), H = 34;
    curveTube(w, [[x, y0 - 0.5, z], [x + 2, y0 + H * 0.35, z - 1], [x - 1.5, y0 + H * 0.7, z + 1.5], [x, y0 + H, z]], 2.4, 1.6, STALK, { col: true, seg: 8 });
    w.mesh(padG(), M(x, y0 + H - 0.5, z, 9, 9, 9, 0, 40, 0), PAD1, "paint");
    w.col.addSphere(V3(x, y0 + H + 3, z), 6);
    for (let p = 0; p < 9; p++) w.mesh(scallopG(), M(x, y0 + H + 0.5, z, 3.4, 3, 7.5, -38, (p / 9) * 360, 0), p % 2 ? 0xff9ad8 : 0xffc8f0, "paint");
    for (let p = 0; p < 7; p++) w.mesh(scallopG(), M(x, y0 + H + 1.2, z, 2.4, 2.2, 5, -58, (p / 7) * 360 + 25, 0), 0xff7ac8, "glow");
    w.mesh(lumpG(), M(x, y0 + H + 3, z, 2.6, 1.4, 2.6), 0xffe68a, "glow");
    w.pool(x, y0 + 0.1, z, 16, ROSE, 0.32);
    ctx.air.push([x, y0 + H, z, 12]);
  }
  // 임무 장치 — 연밥 꼬투리: 굽은 줄기(18 m) 끝에 위를 향한 큰 연밥, 윗면 구멍마다 빛 씨앗(노래를 이어 보내는 꼬투리)
  {
    const [a, d] = LISL[1], [x, z] = OP("lily", a, d), y0 = gy(x, z), H = 18, ex = x - Math.cos(a * DEG) * 3, ez = z - Math.sin(a * DEG) * 3;
    curveTube(w, [[x, y0 - 0.5, z], [x + 1, y0 + H * 0.5, z], [ex, y0 + H, ez]], 1.4, 1.0, STALK, { col: true, seg: 7 });
    w.cyl(ex, y0 + H, ez, 2.6, 4, 0x6aa04a, { mat: "paint", rt: 5, col: true });
    for (let k = 0; k < 7; k++) { const aa = (k / 7) * Math.PI * 2, rr = k ? 3.2 : 0; bead(w, ex + Math.cos(aa) * rr, y0 + H + 4.1, ez + Math.sin(aa) * rr, 0.8, k % 2 ? 0xffe68a : AQUA); }
    ring(w, ex, y0 + H + 4.05, ez, 5, 0.25, ROSE, { pitch: 90, col: false, mat: "glow", seg: 28 });
    w.pool(x, y0 + 0.1, z, 10, AQUA, 0.3);
  }
  // 광장 섬 가장자리 엄폐물: 연꽃 봉오리와 조개 껍데기
  for (let i = 0; i < 8; i++) {
    const aa = (i / 8) * Math.PI * 2 + 0.3, d = OISL.lily.R + 15 + r() * 8, x = zx + Math.cos(aa) * d, z = zz + Math.sin(aa) * d;
    if (!okCover("lily", x, z)) continue;
    curveTube(w, [[x, height(x, z) - 0.3, z], [x + 0.6, 2.2, z], [x, 4, z]], 0.4, 0.3, STALK, { col: false, seg: 5 });
    w.mesh(lumpG(), M(x, 5, z, 1.4, 2.2, 1.4), i % 2 ? 0xff9ad8 : 0xffc8f0, "paint");
    w.col.addSphere(V3(x, 4.6, z), 1.6);
    bead(w, x, 6.8, z, 0.5, ROSE);
  }
}

export function outer(w, K, ctx) {
  causeways(w);
  wallZone(w, K, ctx); domeZone(w, K, ctx); kelpZone(w, K, ctx); lilyZone(w, K, ctx);
  for (const k in LANES) guideLane(w, LANES[k], { color: LANE_COL, minY: 0.2 });
  void shard; void BONE2; void ROOT2;
}
