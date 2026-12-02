// 에일 행성 어미별 — 확장 구역 (맵 반경 240 → 330)
//  네 디딤 섬(노래 바위·알 둥지·어미나무·숨구멍) 너머, 안개 틈을 한 번 더 건너면 바깥 고리 섬 넷이 있다. 섬마다 노래로 사는 에일 종족이 그곳을 쓰는 까닭이 있다
//  북북서 듣는 벼랑   — 가스 행성이 가장 높이 뜨는 쪽의 높은 벼랑(윗면 24 m). 행성의 노래(전파)를 듣는 뼈 줄기 나팔 다섯이 벼랑 끝에서 행성을 향해 입을 벌리고, 마당 서쪽에 가장 큰 '대공명 나팔'이 선다
//  동   알 산호초     — 따뜻한 산호 턱(윗면 -6 m)의 얕은 웅덩이 셋에 에일이 알을 낳는다. 키 30 m 넘는 산호 나무가 둘레를 감싸고, 남쪽에 갈비 우리에 든 '알 요람 고치'
//  남남동 조상 뼈 무덤섬 — 바깥쪽으로 기울며 가라앉는 섬. 옛 에일 거인의 등뼈와 갈비뼈가 섬 끝에 줄지어 솟고, 서쪽에 눈구멍이 빛나는 '기억의 두개골', 마당 둘레에 뼈 비석
//  서   다리나무 항구 — 바깥 언덕에 선 거대한 다리나무(55 m). 틈 위로 뻗은 두 가지 끝의 '정박 고리'에 작은 에일 배가 매여 있다
//  주 비행로(유도등 폭 22 m): 하이브 → 네 방위 뿌리 다리 → 디딤 섬 → 새 넓은 뿌리 등성이(폭 24 m) → 바깥 섬 마당. 빛 늪·포자 들판(파란 기지)에서도 바로 건너가는 길이 하나씩 있다
//  각 마당 가운데 지름 60 m(지상 ~ 40 m)는 비운다. 비행 한계는 반경 - 2(= 328): 섬의 바깥 끝은 그 밖이라 배경이 된다. 깜빡이·빠른 맥동 없음. 임무 장치는 모양만
import * as THREE from "../../vendor/three.module.min.js";
import { M, tube, bead, lump, ring, shard, lumpG, ribArch, coral, crystalSpire, glowShroom, crystals, V3, DEG,
  PEARL, PEARL2, SHELL, SHELL2, FLESH, FLESH2, BONE, BONE2, ROOT, ROOT2, VIO, VIO2, PINK, TEAL, TEAL2, LIME, GOLD } from "./ail-kit.js";
import { height, OISL, OBRIDGES, REEF_POOLS, islandOf } from "./ail-terrain.js";
import { mothership } from "./ail-base.js";
import { GIANT } from "./ail-sky.js";
import { lane as guideLane } from "./lanes.js";

const gy = (x, z) => height(x, z);

// 구역 중심(작전 구역 목록 strikezones.js 와 같은 좌표) — 가운데 지름 60 m 는 열린 마당
export const ZONE = { listen: [-74, -290], reef: [294, -70], grave: [86, 290], harbor: [-294, 80] };

// 주 비행로 중심선 [x, z]
export const LANES = {
  north: [[0, -84], [0, -160], [-30, -178], [-42, -200], [-38, -224], [-66, -276], [-74, -288]],   // 노래 바위 돌 고리는 서쪽으로 비켜 간다
  east: [[84, 0], [168, 0], [198, -24], [222, -30], [280, -62], [292, -68]],
  south: [[0, 84], [0, 168], [22, 196], [30, 228], [73, 284], [86, 292]],
  lagoon: [[110, 190], [134, 226], [103, 281], [90, 292]],
  west: [[-84, 0], [-168, 0], [-186, 34], [-212, 46], [-280, 69], [-292, 78]],   // 숨구멍 화구는 북쪽으로 비켜 간다
  spore: [[-176, 140], [-216, 122], [-281, 92], [-292, 82]],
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
// 엄폐물 자리: 섬 위, 비행로 밖, 마당(반경 26 m) 가장자리
const okCover = (k, x, z) => !!islandOf(x, z, 5) && !onLane(x, z, 15) && Math.hypot(x - ZONE[k][0], z - ZONE[k][1]) > 24;

// 구역 국소 좌표: 중심 Z 에서 바깥쪽 o, 접선 t 로 (u: 접선, v: 바깥) 만큼
const frame = (k) => {
  const I = OISL[k], a = I.out * DEG, ox = Math.cos(a), oz = Math.sin(a), [zx, zz] = ZONE[k];
  return (u, v) => [zx + -oz * u + ox * v, zz + ox * u + oz * v];
};

const _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
// 로컬 +y 를 dir 로 향한 행렬
const aim = (x, y, z, dir, sx, sy, sz) => _m.clone().compose(_v.set(x, y, z), _q.setFromUnitVectors(UP, dir), _s.set(sx, sy, sz));

// 나팔: 목(0) → 입(1)으로 벌어지는 겉면 + 입술 + 안쪽 면 (높이 1, 입 반경 1)
let _horn = null;
const hornG = () => _horn || (_horn = (() => {
  const pts = [];
  for (let i = 0; i <= 12; i++) { const t = i / 12; pts.push(new THREE.Vector2(0.07 + 0.93 * Math.pow(t, 2.6), t)); }
  pts.push(new THREE.Vector2(1.04, 1.01), new THREE.Vector2(0.95, 1.0));
  for (let i = 12; i >= 0; i--) { const t = i / 12; pts.push(new THREE.Vector2(0.03 + 0.86 * Math.pow(t, 2.6), t * 0.985)); }
  const g = new THREE.LatheGeometry(pts, 16);
  g.computeVertexNormals();
  return g;
})());
const TOR1 = new THREE.TorusGeometry(1, 0.05, 6, 28), TOR2 = new THREE.TorusGeometry(1, 0.08, 6, 20);
// 알: 아래가 조금 통통한 타원체
let _egg = null;
const eggG = () => _egg || (_egg = (() => {
  const g = new THREE.SphereGeometry(1, 14, 10), P = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); const k = 1 - 0.18 * v.y; P.setXYZ(i, v.x * k, v.y * 1.3, v.z * k); }
  g.computeVertexNormals();
  return g;
})());

// ── 바깥 고리 뿌리 등성이 장식: 틈 위 구간 양 끝의 넓은 뼈 문(폭 26 m, 높이 25 m), 마루의 빛 혈관 두 줄, 옆구리로 늘어진 뿌리 ──
function bridges(w, K) {
  for (const B of OBRIDGES) {
    const px = -B.uz, pz = B.ux, at = (s) => [B.a[0] + B.ux * s, B.a[1] + B.uz * s];
    // 틈 위 구간: 섬 밖인 곳
    let s0 = -1, s1 = -1;
    for (let s = 0; s <= B.len; s += 2) { const [x, z] = at(s); if (!islandOf(x, z, 2)) { if (s0 < 0) s0 = s; s1 = s; } }
    if (s0 < 0) { s0 = B.len * 0.3; s1 = B.len * 0.7; }
    for (const off of [-8, 8]) {
      let prev = null;
      for (let s = 0; s <= B.len; s += 5) {
        const [x, z] = at(s), wob = Math.sin(s * 0.17 + off) * 1.4, qx = x + px * (off + wob), qz = z + pz * (off + wob), p = [qx, gy(qx, qz) + 0.2, qz];
        if (prev) tube(w, ...prev, ...p, 0.24, off < 0 ? VIO2 : TEAL, { mat: "glow" });
        prev = p;
      }
    }
    for (const s of [s0 + 2, s1 - 2]) {
      // 발은 등성이 마루 가장자리(비탈로 미끄러지지 않게 마루 높이에 맞춘다)
      const [x, z] = at(s), hw = 13, ax = x - px * hw, az = z - pz * hw, bx = x + px * hw, bz = z + pz * hw, cy = gy(x, z) - 1.4;
      ribArch(w, null, ax, Math.max(gy(ax, az), cy) - 0.4, az, bx, Math.max(gy(bx, bz), cy) - 0.4, bz, 25, { t: 1.1, n: 14, name: "바깥 뿌리 등성이 뼈 문", pts: 200 });
    }
    // 늘어진 뿌리 (충돌 없음)
    let k = 0;
    for (let s = s0 + 4; s < s1 - 3; s += 9, k++) for (const sd of [-1, 1]) {
      const [x, z] = at(s), off = B.w / 2 + 2, qx = x + px * off * sd, qz = z + pz * off * sd, L = 16 + ((k * 7 + (sd > 0 ? 3 : 0)) % 5) * 6;
      let prev = [qx, gy(qx, qz) + 1.2, qz];
      for (let j = 1; j <= 4; j++) { const p = [prev[0] + px * sd * 1.1, prev[1] - L / 4, prev[2] + pz * sd * 1.1]; tube(w, ...prev, ...p, 1.2 - j * 0.22, j % 2 ? ROOT : ROOT2); prev = p; }
      if ((k + (sd > 0 ? 1 : 0)) % 3 === 0) bead(w, ...prev, 0.6, sd > 0 ? TEAL : PINK);
    }
  }
}

// 바닥의 빛 무늬: 마당을 알리는 동심원 고리(충돌 없음)
function yard(w, k, c1, c2) {
  const [x, z] = ZONE[k], y = gy(x, z);
  ring(w, x, y + 0.25, z, 29, 0.2, c1, { pitch: 90, col: false, mat: "glow", seg: 56 });
  ring(w, x, y + 0.25, z, 9, 0.16, c2, { pitch: 90, col: false, mat: "glow", seg: 32 });
  w.pool(x, y + 0.1, z, 10, c2, 0.22);
}

// ── 북북서 듣는 벼랑: 가스 행성을 향한 뼈 줄기 나팔 ──
// 나팔 하나: 바닥 (x, z) 에서 굽은 뼈 줄기를 올려 꼭대기에 행성 쪽을 향한 나팔을 단다
function listenHorn(w, x, z, H, R, L, light) {
  const y0 = gy(x, z), D = new THREE.Vector3(...GIANT.dir).normalize();
  // 줄기: 뿌리 혹 + 세 마디 + 마디 고리
  lump(w, x, y0 + 0.4, z, R * 0.55, R * 0.25, R * 0.55, BONE2, { mat: "paint" });
  const pts = [];
  for (let i = 0; i <= 4; i++) { const t = i / 4; pts.push([x + D.x * t * t * H * 0.18, y0 + t * H, z + D.z * t * t * H * 0.18]); }
  for (let i = 0; i < 4; i++) {
    tube(w, ...pts[i], ...pts[i + 1], Math.max(0.6, R * 0.12) * (1.25 - i * 0.12), BONE, { mat: "paint", col: true });
    if (i) ring(w, ...pts[i], Math.max(0.8, R * 0.15), 0.3, BONE2, { pitch: 90, col: false, seg: 12 });
  }
  tube(w, pts[0][0] + 0.9, pts[0][1] + 1, pts[0][2], pts[4][0] + 0.9, pts[4][1] - 1, pts[4][2], 0.18, light, { mat: "glow" });
  // 나팔: 목이 줄기 꼭대기, 입이 행성 쪽
  const [tx, ty, tz] = pts[4];
  w.mesh(hornG(), aim(tx, ty, tz, D, R, L, R), PEARL, "paint");
  const mx = tx + D.x * L, my = ty + D.y * L, mz = tz + D.z * L;
  w.mesh(TOR1, aim(mx, my, mz, D, R * 1.02, R * 1.02, R * 1.02).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2)), light, "glow");
  w.mesh(TOR2, aim(tx + D.x * L * 0.55, ty + D.y * L * 0.55, tz + D.z * L * 0.55, D, R * 0.45, R * 0.45, R * 0.45).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2)), SHELL2, "paint");
  bead(w, tx + D.x * L * 0.2, ty + D.y * L * 0.2, tz + D.z * L * 0.2, Math.max(0.6, R * 0.12), light);
  // 충돌: 나팔 축을 따라 구
  for (const f of [0.25, 0.6, 0.9]) w.col.addSphere(V3(tx + D.x * L * f, ty + D.y * L * f, tz + D.z * L * f), R * (0.2 + 0.75 * Math.pow(f, 2.6)) + 0.4);
  w.pool(x, y0 + 0.1, z, R * 2.2, light, 0.25);
  return [tx, ty, tz];
}
function listen(w, K) {
  const P = frame("listen");
  yard(w, "listen", TEAL2, VIO2);
  // 벼랑 끝의 나팔 다섯(뒤쪽 둘레): 가운데가 가장 높다
  const tops = [];
  for (const [u, v, H, R, L, c] of [[-30, 36, 30, 4.5, 11, TEAL], [-14, 40, 40, 5.5, 13, VIO2], [2, 42, 48, 6.5, 15, PINK], [18, 40, 40, 5.5, 13, VIO2], [33, 35, 30, 4.5, 11, TEAL]]) {
    const [x, z] = P(u, v); tops.push(listenHorn(w, x, z, H, R, L, c));
  }
  // 나팔 꼭대기를 잇는 늘어진 '노래 줄'(충돌 없음)
  for (let i = 0; i < tops.length - 1; i++) {
    const a = tops[i], b = tops[i + 1];
    let prev = a;
    for (let k = 1; k <= 8; k++) { const t = k / 8, p = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - Math.sin(t * Math.PI) * 6, a[2] + (b[2] - a[2]) * t]; tube(w, ...prev, ...p, 0.14, i % 2 ? TEAL : VIO2, { mat: "glow" }); prev = p; }
  }
  // 임무 장치 — 대공명 나팔: 마당 서쪽, 가장 큰 나팔과 목에 박힌 공명 결정, 둘레의 결정 받침 셋
  {
    const [x, z] = P(-40, 6), top = listenHorn(w, x, z, 34, 9, 20, PINK), y0 = gy(x, z);
    shard(w, top[0], top[1] - 4, top[2], 1.8, 9, 0, 0, VIO2, { mat: "glow", col: false });
    ring(w, x, y0 + 0.3, z, 9, 0.3, PINK, { pitch: 90, col: false, mat: "glow", seg: 32 });
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2 + 0.4, qx = x + Math.cos(a) * 7, qz = z + Math.sin(a) * 7;
      shard(w, qx, gy(qx, qz) - 0.4, qz, 1.2, 9, 22, -a / DEG + 90, k % 2 ? 0x7d6cff : 0x9c86ff);
    }
    w.shaft(top[0], top[1] + 40, top[2], 0.4, 2.4, 40, PINK, 0.08);
  }
  // 동쪽 둘레: 결정 첨탑 둘(멀리서도 보이는 푸른 기둥)
  for (const [u, v, H, R] of [[34, 8, 46, 4.2], [32, 24, 32, 3.4]]) { const [x, z] = P(u, v); crystalSpire(w, null, x, z, gy(x, z), H, R, { colors: [0x3fb8e8, 0x2a8ad0, 0x6ad8ff], glow: TEAL }); }
  // 가장자리 엄폐물: 결정 무리와 빛 버섯
  const r = w.rand;
  for (const [u, v] of [[-32, -18], [24, -16], [-22, 26], [24, 28], [36, -2], [-36, 22]]) { const [x, z] = P(u, v); if (!okCover("listen", x, z)) continue; crystals(w, x, z, 1.2 + r() * 0.5, r, { y: gy(x, z), colors: [0x7d6cff, 0x9c86ff, 0x3fb8e8] }); }
  for (const [u, v] of [[-16, -30], [16, -30], [38, -14], [-30, 30]]) { const [x, z] = P(u, v); if (!okCover("listen", x, z)) continue; glowShroom(w, x, z, gy(x, z), 2 + r() * 0.8, r); }
}

// ── 동 알 산호초: 산호 나무, 알 웅덩이, 알 요람 고치 ──
function egg(w, x, y, z, s, c) {
  w.mesh(eggG(), M(x, y + s * 1.1, z, s, s, s, (x * 7) % 12 - 6, 0, (z * 5) % 12 - 6), c, "paint");
  ring(w, x, y + s * 1.1, z, s * 0.86, 0.12 * s, c === PEARL ? TEAL : PINK, { pitch: 90, col: false, mat: "glow", seg: 20 });
  w.col.addSphere(V3(x, y + s * 1.1, z), s * 0.95);
}
function reef(w, K) {
  const P = frame("reef"), r = w.rand;
  yard(w, "reef", PINK, TEAL);
  // 알 웅덩이: 발광 물과 알 무리
  for (const [px, pz] of REEF_POOLS) {
    const y = gy(px, pz);
    const g = new THREE.CircleGeometry(8.5, 28); g.rotateX(-Math.PI / 2);
    w.mesh(g, M(px, y + 1.2, pz), 0x2ad8c8, "glow");
    ring(w, px, y + 1.25, pz, 9, 0.35, FLESH2, { pitch: 90, col: false, seg: 28 });
    for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2 + px, d = k ? 4.5 : 0, ex = px + Math.cos(a) * d, ez = pz + Math.sin(a) * d; egg(w, ex, gy(ex, ez) + 0.4, ez, k ? 1.3 + (k % 2) * 0.5 : 2.2, k % 2 ? PEARL : 0xf0b8e8); }
  }
  // 산호 나무: 둘레에 키 30 m 넘는 넷(분홍·청록)
  for (const [u, v, s, pink] of [[34, 0, 4.6, true], [40, 34, 4.0, false], [-40, 34, 4.2, false], [-6, 44, 4.8, true]]) {
    const [x, z] = P(u, v);
    lump(w, x, gy(x, z) + 0.6, z, 5.5, 2.2, 5.5, FLESH, { mat: "paint" });
    coral(w, x, gy(x, z), z, s, r, { colors: pink ? [0xff6ab8, 0xd04aa8, 0xff8acf] : [0x3fd8c8, 0x2a9ab8, 0x6af0e0], tip: pink ? PINK : TEAL });
    w.pool(x, gy(x, z) + 0.1, z, 14, pink ? PINK : TEAL, 0.22);
  }
  // 가장자리 낮은 산호 덤불(엄폐)
  for (const [u, v] of [[-30, -16], [-24, 22], [26, -24], [32, 20], [-34, 4], [6, -32], [-14, -30]]) { const [x, z] = P(u, v); if (!okCover("reef", x, z)) continue; coral(w, x, gy(x, z), z, 1.3 + r() * 0.5, r, { colors: [0xff8acf, 0x9a5ad6, 0xd04aa8], tip: TEAL, depth: 2 }); }
  // 임무 장치 — 알 요람 고치: 남쪽, 갈비 우리 안에 선 큰 알(높이 14 m)과 땅으로 내린 탯줄 관
  {
    const [x, z] = P(-42, -8), y = gy(x, z);
    lump(w, x, y + 0.5, z, 7, 2, 7, FLESH, { mat: "paint" });
    w.mesh(eggG(), M(x, y + 7.5, z, 5.2, 5.2, 5.2), 0xf6d0f0, "paint");
    w.col.addSphere(V3(x, y + 6, z), 5); w.col.addSphere(V3(x, y + 10, z), 4);
    for (const hh of [5, 8.5, 11]) ring(w, x, y + hh, z, 5.4 - Math.abs(hh - 7) * 0.35, 0.18, PINK, { pitch: 90, col: false, mat: "glow", seg: 28 });
    bead(w, x, y + 7.5, z, 2.2, PINK);
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), pts = [];
      for (let i = 0; i <= 6; i++) { const t = i / 6, rr = 8 * Math.sin(t * Math.PI * 0.95 + 0.1) + 0.6; pts.push([x + c * rr, y + t * 18, z + s * rr]); }
      for (let i = 0; i < 6; i++) tube(w, ...pts[i], ...pts[i + 1], 0.55, FLESH2, { col: i < 5 });
    }
    lump(w, x, y + 18.5, z, 2.2, 1.4, 2.2, FLESH2, { mat: "paint" });
    for (const k of [0, 1, 2]) {
      const a = k * 2.1 + 0.6, bx = x + Math.cos(a) * 14, bz = z + Math.sin(a) * 14;
      let prev = [x + Math.cos(a) * 3, y + 3, z + Math.sin(a) * 3];
      for (let j = 1; j <= 5; j++) { const t = j / 5, p = [prev[0] + (bx - x) * 0.2, y + 3 * (1 - t) + Math.sin(t * Math.PI) * 2, prev[2] + (bz - z) * 0.2]; tube(w, ...prev, ...p, 0.6, FLESH2); tube(w, ...prev, ...p, 0.66, VIO2, { mat: "glow" }); prev = p; }
      lump(w, prev[0], gy(prev[0], prev[2]) + 0.4, prev[2], 1.6, 0.8, 1.6, FLESH, { mat: "paint" });
    }
    w.pool(x, y + 0.1, z, 12, PINK, 0.3);
  }
}

// ── 남남동 조상 뼈 무덤섬: 거인의 등뼈와 갈비뼈, 기억의 두개골, 뼈 비석 ──
function grave(w, K) {
  const P = frame("grave"), r = w.rand;
  yard(w, "grave", BONE2, VIO2);
  // 등뼈: 섬 끝(뒤쪽)을 따라 누운 마디들
  const sp = [];
  for (let u = -40; u <= 40; u += 7) { const [x, z] = P(u, 40 + Math.sin(u * 0.05) * 3); sp.push([x, gy(x, z) + 2, z]); }
  for (let i = 0; i < sp.length; i++) {
    w.mesh(lumpG(), M(sp[i][0], sp[i][1], sp[i][2], 3.4, 2.8, 3.4, 0, i * 37, 0), i % 2 ? BONE : BONE2, "flat");
    w.col.addSphere(V3(...sp[i]), 2.8);
    if (i) tube(w, ...sp[i - 1], ...sp[i], 1.4, BONE2);
    shard(w, sp[i][0], sp[i][1] + 1.5, sp[i][2], 1, 5 + (i % 3), 0, 0, BONE);
  }
  // 갈비뼈: 등뼈에서 마당 쪽으로 솟아 굽은 아치(뼈 사이로 날아 지날 수 있다)
  for (let u = -36; u <= 38; u += 12) {
    const [ax, az] = P(u, 41), [bx, bz] = P(u + 2, 30);
    ribArch(w, null, ax, gy(ax, az) + 1, az, bx, gy(bx, bz) - 0.4, bz, 30 - Math.abs(u) * 0.2, { t: 1.4, n: 14, color: BONE, color2: BONE2, light: VIO2, name: "거인 갈비뼈 사이", pts: 260 });
  }
  // 임무 장치 — 기억의 두개골: 마당 서쪽, 하이브 쪽을 바라보는 거인의 두개골. 눈구멍 안에 은은한 빛
  {
    const [x, z] = P(-40, 8), y = gy(x, z), [fx, fz] = P(-30, -2), yaw = Math.atan2(fx - x, fz - z), fdx = Math.sin(yaw), fdz = Math.cos(yaw), sx = Math.cos(yaw), sz = -Math.sin(yaw);
    w.mesh(lumpG(), M(x, y + 8, z, 10, 8.5, 11.5, 0, yaw / DEG, 0), BONE, "flat");
    w.mesh(lumpG(), M(x - fdx * 2, y + 12, z - fdz * 2, 8, 5, 9, 0, yaw / DEG + 30, 0), BONE2, "flat");
    w.col.addSphere(V3(x, y + 8, z), 9); w.col.addSphere(V3(x - fdx * 3, y + 12, z - fdz * 3), 6);
    // 턱: 앞으로 내민 아래턱과 이빨
    lump(w, x + fdx * 8, y + 2, z + fdz * 8, 6, 2.2, 5, BONE2, { mat: "paint", col: true });
    for (let k = -2; k <= 2; k++) shard(w, x + fdx * 11 + sx * k * 2.2, y + 3, z + fdz * 11 + sz * k * 2.2, 0.7, 3.4, 8, 0, BONE);
    // 눈구멍: 어두운 구멍 + 안쪽 빛(일정한 밝기)
    for (const s of [-1, 1]) {
      const ex = x + fdx * 9 + sx * s * 4.2, ez = z + fdz * 9 + sz * s * 4.2;
      w.mesh(lumpG(), M(ex, y + 9.5, ez, 2.6, 2.2, 2), 0x1a0e2e, "flat");
      bead(w, ex + fdx * 0.6, y + 9.5, ez + fdz * 0.6, 1.1, TEAL);
    }
    // 뿔 볏
    for (const s of [-1, 1]) { const hx = x + sx * s * 7 - fdx * 3, hz = z + sz * s * 7 - fdz * 3; tube(w, hx, y + 13, hz, hx + sx * s * 3 - fdx * 6, y + 24, hz + sz * s * 3 - fdz * 6, 1.1, BONE2, { col: true }); }
    w.pool(x + fdx * 10, y + 0.1, z + fdz * 10, 12, TEAL, 0.25);
  }
  // 뼈 비석: 마당 둘레(엄폐)와 동쪽의 비석 줄
  for (const [u, v] of [[-26, -20], [-14, -30], [14, -30], [28, -18], [34, 4], [-32, 20], [30, 22]]) {
    const [x, z] = P(u, v), y = gy(x, z), H = 6 + r() * 4;
    if (!okCover("grave", x, z)) continue;
    shard(w, x, y - 0.4, z, 1.3, H, 4 + r() * 6, r() * 360, r() < 0.5 ? BONE : BONE2);
    bead(w, x, y + H * 0.55, z, 0.45, r() < 0.5 ? VIO2 : TEAL);
    w.pool(x, y + 0.1, z, 4, VIO2, 0.22);
  }
  for (let k = 0; k < 6; k++) { const [x, z] = P(40, -14 + k * 7); if (!okCover("grave", x, z)) continue; shard(w, x, gy(x, z) - 0.3, z, 0.9, 4 + (k % 3) * 1.5, 3, k * 50, BONE2); }
}

// ── 서 다리나무 항구: 언덕 위 다리나무, 틈 위로 뻗은 가지 끝의 정박 고리와 작은 에일 배 ──
function harbor(w, K) {
  const P = frame("harbor"), r = w.rand;
  yard(w, "harbor", LIME, TEAL);
  const [cx, cz] = P(0, 46), y0 = gy(cx, cz), H = 50;
  // 뿌리 버팀
  for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2, L = 13 + (k % 3) * 3, ex = cx + Math.cos(a) * L, ez = cz + Math.sin(a) * L; tube(w, cx, y0 + 5, cz, ex, gy(ex, ez) - 0.4, ez, 2, ROOT, { col: k % 2 === 0 }); }
  // 줄기
  let prev = [cx, y0 - 1, cz];
  for (let k = 1; k <= 6; k++) { const t = k / 6, p = [cx + Math.sin(t * 2.6) * 2.5, y0 + t * H, cz + Math.cos(t * 2.1) * 2]; tube(w, ...prev, ...p, 5.4 - t * 2.2, ROOT2, { col: true }); prev = p; }
  const top = prev;
  tube(w, cx + 2, y0 + 3, cz + 1.5, top[0] + 1.5, top[1] - 3, top[2] + 1.5, 0.35, LIME, { mat: "glow" });
  lump(w, top[0], top[1] + 4, top[2], 13, 6, 13, 0x3a7ad8, { mat: "paint", col: true });
  lump(w, top[0], top[1] + 1, top[2], 11, 1.6, 11, TEAL, { mat: "glow" });
  // 두 큰 가지: 틈 위로 남북으로 뻗어 끝에 정박 고리. 고리에 작은 에일 배가 매여 있다
  const tips = [];
  for (const [u, rise] of [[-62, 2], [64, -4]]) {
    const [ex, ez] = P(u, 26), e = [ex, top[1] - 8 + rise, ez], [mx, mz] = P(u * 0.45, 36), m = [mx, top[1] - 1, mz];
    tube(w, top[0], top[1] - 2, top[2], ...m, 2.4, ROOT2, { col: true });
    tube(w, ...m, ...e, 1.6, ROOT2, { col: true });
    tube(w, m[0], m[1] - 2.1, m[2], e[0], e[1] - 1.5, e[2], 0.2, TEAL, { mat: "glow" });
    for (let j = 0; j < 6; j++) { const t = (j + 0.5) / 6, vx = m[0] + (e[0] - m[0]) * t, vy = m[1] + (e[1] - m[1]) * t, vz = m[2] + (e[2] - m[2]) * t, L = 6 + (j % 3) * 4; tube(w, vx, vy - 1, vz, vx, vy - 1 - L, vz, 0.12, j % 2 ? LIME : TEAL, { mat: "glow" }); bead(w, vx, vy - 1.4 - L, vz, 0.45, j % 2 ? PINK : LIME); }
    tips.push(e);
  }
  // 작은 가지 넷(장식, 높이 40 m 위)
  for (let k = 0; k < 4; k++) {
    const a = k * 1.6 + 0.7, e = [top[0] + Math.cos(a) * 16, top[1] + 4 + (k % 2) * 4, top[2] + Math.sin(a) * 16];
    tube(w, top[0], top[1], top[2], ...e, 1, ROOT2, { col: true });
    lump(w, e[0], e[1] + 1, e[2], 5, 2.6, 5, k % 2 ? 0x6a3cd0 : 0x3a6ad8, { mat: "paint", col: true });
  }
  // 임무 장치 — 정박 고리: 가지 끝의 세운 고리(반경 7 m)와 고리를 꿴 작은 배. 남쪽 가지 끝 것이 큰 고리
  tips.forEach((e, i) => {
    const R = i ? 7 : 5.5, yaw = Math.atan2(e[0] - cx, e[2] - cz) / DEG;
    ring(w, e[0], e[1] - R - 1, e[2], R, 0.6, BONE2, { yaw, col: true, seg: 28 });
    ring(w, e[0], e[1] - R - 1, e[2], R - 0.9, 0.22, i ? PINK : TEAL, { yaw, col: false, mat: "glow", seg: 28 });
    for (let k = 0; k < 3; k++) { const a = (k / 3) * Math.PI * 2, qx = e[0] + Math.cos(a) * 1.6, qz = e[2] + Math.sin(a) * 1.6; tube(w, e[0], e[1] - 1, e[2], qx, e[1] - 3, qz, 0.25, ROOT); }
    const s = i ? 0.2 : 0.15, sy = e[1] - R - 1;
    mothership(w, K, e[0], sy, e[2], -yaw + 90, s);
  });
  // 셋째 배: 마당 가장자리 땅에 내려앉은 배와 받침 뿌리
  {
    const [x, z] = P(-34, -2), y = gy(x, z) + 4.2;
    mothership(w, K, x, y, z, 30, 0.13);
    for (const s of [-1, 1]) lump(w, x + s * 3, y - 3.4, z + s * 2, 2.4, 1.6, 2.4, ROOT2, { mat: "paint" });
  }
  // 가장자리 엄폐물: 빛 버섯과 뿌리 혹
  for (const [u, v] of [[30, -22], [36, 6], [-30, 22], [24, 28], [6, -32], [-16, -30], [-38, 10]]) { const [x, z] = P(u, v); if (!okCover("harbor", x, z)) continue; glowShroom(w, x, z, gy(x, z), 1.8 + r() * 1, r, { cap: r() < 0.5 ? 0x3a8a5a : 0x3a6ad8, glow: LIME }); }
  w.pool(cx, y0 + 0.1, cz, 30, LIME, 0.16);
}

// ── 틈 위의 떠 있는 바위(바깥 고리 하늘): 트랙·비행로 근처는 비운다 ──
function skyRocks(w, ctx) {
  const r = w.rand;
  for (const [x, y, z, s] of [[-190, 62, -292, 9], [-250, 88, -250, 12], [150, 70, -300, 10], [262, 96, -230, 8], [306, 58, 120, 11], [262, 90, 262, 13], [200, 64, 300, 8], [-40, 84, 300, 10], [-262, 74, 262, 12], [-300, 96, 190, 8], [-308, 60, -60, 10], [-262, 110, -170, 9]]) {
    if (!ctx.freeAir(x, y, z, s * 1.5 + 6)) continue;
    w.mesh(lumpG(), M(x, y, z, s, s * 1.2, s, 0, r() * 360, 0), r() < 0.5 ? 0x5a3a80 : 0x4a3070, "std:rock");
    w.mesh(lumpG(), M(x, y + s * 0.5, z, s * 0.9, 0.3, s * 0.9, 0, r() * 360, 0), r() < 0.5 ? 0x3fb0a0 : 0x7a4ac8, "paint");
    w.col.addSphere(V3(x, y, z), s * 0.85);
    for (let k = 0; k < 3; k++) { const a = r() * 6.28, d = s * 0.5, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d, L = s * (1 + r()); tube(w, px, y - s * 0.6, pz, px, y - s * 0.6 - L, pz, 0.3, ROOT2); bead(w, px, y - s * 0.6 - L - 0.3, pz, 0.45, r() < 0.5 ? TEAL : VIO2); }
    ctx.air.push([x, y, z, s * 1.3]);
  }
}

export function outer(w, K, ctx) {
  bridges(w, K);
  listen(w, K); reef(w, K); grave(w, K); harbor(w, K);
  skyRocks(w, ctx);
  for (const k in LANES) guideLane(w, LANES[k], { color: LANE_COL });
}
