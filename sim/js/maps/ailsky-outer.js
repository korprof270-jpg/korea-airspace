// 폭풍 무덤 — 확장 구역 (맵 반경 235 → 315)
//  일곱 고원 둘레의 구름 틈을 한 번 더 건너면 바깥 고리 고원 넷이 있다. 함대가 떨어진 뒤 저마다 그곳을 쓰는 까닭이 생겼다
//  북서 번개 수확 탑열 — 폭풍의 눈 가장자리, 낙뢰가 가장 잦은 높은 고원(윗면 22 m). 에일 생존자가 뼈 피뢰침 일곱을 세우고 노래 줄로 엮어 번개를 모은다. 임무 장치: '축전 고치'
//  서   호위함 무덤     — 여제의 호위함 셋이 추락하며 바위 기둥에 꿰였다. 기둥 끝에 걸린 선체가 멀리서도 보인다. 임무 장치: 떨어진 '호위함 노래 핵'
//  동   하늘고래 무덤   — 폭풍에 휩쓸린 하늘고래들이 죽으러 오는 낮은 고원(-6 m). 바깥 둘레에 길이 90 m 고래 뼈대가 누웠다. 임무 장치: 머리뼈 속 '노래 돌'
//  남남동 구름 바다 인양 항구 — 에일 인양꾼들이 부러진 운반함 선체를 고원 끝에 끌어다 놓고 해체한다. 임무 장치: 구름 바다 위로 팔을 뻗은 '인양 기중기'
//  주 비행로(유도등 폭 22 m): 각 안쪽 구역 → 새 넓은 뼈 등성이(폭 26 m) → 바깥 마당. 호위함 무덤·인양 항구는 등성이가 둘(두 방향에서 건너간다)
//  각 마당 가운데 지름 60 m(지상 ~ 40 m)는 비운다. 비행 한계는 반경 - 2(= 313): 고원의 바깥 끝은 그 밖이라 배경이 된다. 빛은 모두 고정(깜빡임·맥동 없음). 임무 장치는 모양만
import * as THREE from "../../vendor/three.module.min.js";
import {
  M, tube, bead, lump, V3, DEG, lumpG, ring, ribArch, frame3, hoop, needle, hulk, stump, rock, podVine, chain, vertebra, spikeG, rockG, Surf,
  SLATE, SLATE2, INK, CRYS, CRYS2, BONE, BONE2, BONE3, BONE4, HULL, HULL2, HULL3, FLESH, FLESH2, GOLD, GOLD2, AMBER, VIO, VIO2, PINK, DIMV, DIMP, CHOR, CHOR2, TEAL,
} from "./ailsky-kit.js";
import { crystals, shellDome } from "./ail-kit.js";
import { height, OPLT, OBRIDGES, plateauOf } from "./ailsky-terrain.js";
import { lane as guideLane } from "./lanes.js";

const gy = (x, z) => height(x, z);

// 구역 중심(작전 구역 목록 strikezones.js 와 같은 좌표) — 가운데 지름 60 m 는 열린 마당
export const ZONE = { storm: [-205, -273], frigate: [-274, 37], whale: [274, -48], harbor: [118, 275] };

// 주 비행로 중심선 [x, z]
export const LANES = {
  storm: [[-40, -200], [-72, -214], [-182, -266], [-204, -272]],      // 번개 첨탑 숲 → 북서 등성이 → 수확 탑열
  frigate: [[-132, -6], [-188, 4], [-254, 30], [-273, 36]],           // 서쪽 고원(꼬리 남쪽 마당) → 서 등성이 → 호위함 무덤
  frigateS: [[-166, 104], [-184, 86], [-258, 56], [-272, 41]],                    // 가시 둥지 → 남서 등성이 → 호위함 무덤
  whale: [[124, -44], [164, -42], [252, -48], [273, -48]],            // 머리뼈 마당 → 동 등성이 → 하늘고래 무덤
  harbor: [[18, 178], [36, 204], [98, 262], [117, 274]],             // 연합 캠프 → 남 등성이 → 인양 항구
  harborE: [[166, 128], [158, 156], [132, 254], [120, 272]],          // 노래 등대 → 남동 등성이 → 인양 항구
};
const LANE_COL = 0xffd88a;
// 비행로 위인가(가운데 선에서 m 안쪽) — 엄폐물·소품을 비울 때 쓴다
export function onLane(x, z, m = 14) {
  for (const k in LANES) { const pts = LANES[k]; for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], dx = pts[i + 1][0] - ax, dz = pts[i + 1][1] - az, t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    if (Math.hypot(x - ax - dx * t, z - az - dz * t) < m) return true;
  } }
  return false;
}
// 비워 둘 원 [x, z, r]: 마당과 비행로 (ailsky.js 의 KEEP 에 더해 안쪽 소품이 길을 막지 않게 한다)
export const KEEP_OUT = (() => {
  const out = Object.values(ZONE).map(([x, z]) => [x, z, 34]);
  for (const k in LANES) { const pts = LANES[k]; for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1], L = Math.hypot(bx - ax, bz - az);
    for (let d = 0; d <= L; d += 8) out.push([ax + (bx - ax) * d / L, az + (bz - az) * d / L, 12]);
  } }
  return out;
})();
// 엄폐물 자리: 고원 위, 비행로 밖, 마당(반경 26 m) 가장자리
const okCover = (k, x, z) => !!plateauOf(x, z, 4) && !onLane(x, z, 15) && Math.hypot(x - ZONE[k][0], z - ZONE[k][1]) > 25;

// 구역 국소 좌표: 마당 중심에서 바깥쪽 v, 접선 u 로
const frame = (k) => {
  const I = OPLT[k], a = I.out * DEG, ox = Math.cos(a), oz = Math.sin(a), [zx, zz] = ZONE[k];
  return (u, v) => [zx + -oz * u + ox * v, zz + ox * u + oz * v];
};

// 바닥의 빛 무늬: 마당을 알리는 동심원 고리(충돌 없음)
function yard(w, k, c1, c2) {
  const [x, z] = ZONE[k], y = gy(x, z);
  ring(w, x, y + 0.25, z, 29, 0.2, c1, { pitch: 90, col: false, mat: "glow", seg: 56 });
  ring(w, x, y + 0.25, z, 9, 0.16, c2, { pitch: 90, col: false, mat: "glow", seg: 32 });
  w.pool(x, y + 0.1, z, 10, c2, 0.2);
}

// ── 바깥 뼈 등성이 장식: 틈 위 구간 양 끝의 넓은 뼈 문(폭 36 m, 높이 30 m), 마루의 빛 혈관 두 줄, 옆구리로 늘어진 촉수 ──
function bridges(w, K) {
  for (const B of OBRIDGES) {
    const px = -B.uz, pz = B.ux, at = (s) => [B.a[0] + B.ux * s, B.a[1] + B.uz * s], [s0, s1] = B.span;
    for (const off of [-9, 9]) {
      let prev = null;
      for (let s = Math.max(0, s0 - 8); s <= Math.min(B.len, s1 + 8); s += 5) {
        const [x, z] = at(s), qx = x + px * off, qz = z + pz * off, p = [qx, gy(qx, qz) + 0.18, qz];
        if (prev) tube(w, ...prev, ...p, 0.22, off < 0 ? GOLD : VIO2, { mat: "glow", seg: 3 });
        prev = p;
      }
    }
    for (const s of [s0 + 1, s1 - 1]) {
      const [x, z] = at(s), hw = 18, ax = x - px * hw, az = z - pz * hw, bx = x + px * hw, bz = z + pz * hw, cy = gy(x, z) - 1.2;
      ribArch(w, null, ax, Math.max(gy(ax, az), cy) - 0.4, az, bx, Math.max(gy(bx, bz), cy) - 0.4, bz, 30, { t: 1.2, n: 16, light: GOLD, name: "바깥 뼈 등성이 문", pts: 200 });
    }
    let k = 0;
    for (let s = s0 + 5; s < s1 - 4; s += 10, k++) for (const sd of [-1, 1]) {
      const [x, z] = at(s), off = B.w / 2 + 2, qx = x + px * off * sd, qz = z + pz * off * sd;
      podVine(w, qx, gy(qx, qz) + 1, qz, 14 + ((k * 7 + (sd > 0 ? 3 : 0)) % 5) * 6, { r: 0.55, n: 4, pod: (k + (sd > 0 ? 1 : 0)) % 3 === 0 ? 1.2 : 0 });
    }
  }
}

// ── 북서 번개 수확 탑열 ──
// 뼈 피뢰침: 굽은 뼈 마디 기둥 + 마디마다 고리 + 금빛 섬전암 줄 + 꼭대기 결정 바늘. 꼭대기 좌표를 돌려준다
function rod(w, K, x, z, H, R) {
  const y0 = gy(x, z), lean = (x * 13 + z * 7) % 6.28, pts = [];
  lump(w, x, y0 + 0.5, z, R * 2.4, R * 1.1, R * 2.4, BONE3, { mat: "flat" });
  for (let i = 0; i <= 5; i++) { const t = i / 5; pts.push([x + Math.cos(lean) * t * t * 2.5, y0 + t * H, z + Math.sin(lean) * t * t * 2.5]); }
  for (let i = 0; i < 5; i++) {
    tube(w, ...pts[i], ...pts[i + 1], R * (1.15 - i * 0.16), i % 2 ? BONE : BONE2, { col: true, mat: "flat" });
    if (i) w.mesh(lumpG(), M(...pts[i], R * 1.5, R * 0.9, R * 1.5, 0, i * 40, 0), BONE3, "flat");
  }
  tube(w, pts[0][0] + R * 0.9, pts[0][1] + 1, pts[0][2], pts[5][0] + R * 0.3, pts[5][1] - 2, pts[5][2], 0.2, GOLD, { mat: "glow", seg: 3 });
  const top = pts[5];
  w.mesh(spikeG(), M(top[0], top[1] - 0.5, top[2], R * 0.6, 7, R * 0.6), CRYS2, "paint");
  for (const f of [0.55, 0.8]) ring(w, top[0], y0 + H * f, top[2], R * 2.1, 0.22, f > 0.7 ? GOLD : BONE2, { pitch: 90, col: false, mat: f > 0.7 ? "glow" : "flat", seg: 14 });
  w.pool(x, y0 + 0.1, z, R * 5, AMBER, 0.2);
  const tip = [top[0], top[1] + 6.5, top[2]];
  if (K) K.rods.push(tip);
  return tip;
}
function storm(w, K) {
  const P = frame("storm"), r = w.rand, [cx, cz] = ZONE.storm, y0 = gy(cx, cz);
  yard(w, "storm", GOLD, AMBER);
  // 피뢰침 일곱: 마당 바깥쪽 반원(바깥 벼랑 쪽)에 높이 46~72 m. 꼭대기끼리 노래 줄(빛 관)로 잇는다
  const tips = [];
  for (let i = 0; i < 7; i++) {
    const a = (-80 + i * 26.7) * DEG, d = 38 + (i % 2) * 4, [x, z] = P(Math.sin(a) * d, Math.cos(a) * d);
    tips.push(rod(w, K, x, z, 46 + (i === 3 ? 26 : (i % 3) * 8), i === 3 ? 1.6 : 1.2));
  }
  for (let i = 0; i < tips.length - 1; i++) {
    const a = tips[i], b = tips[i + 1], m = [(a[0] + b[0]) / 2, Math.min(a[1], b[1]) - 7, (a[2] + b[2]) / 2];
    tube(w, a[0], a[1] - 4, a[2], ...m, 0.16, GOLD2, { mat: "glow", seg: 3 }); tube(w, ...m, b[0], b[1] - 4, b[2], 0.16, GOLD2, { mat: "glow", seg: 3 });
    bead(w, ...m, 0.5, GOLD);
  }
  // 임무 장치 — 축전 고치: 마당 안쪽 가장자리의 뼈 세발 받침 위, 늑골 고리로 엮은 고치 속 금빛 결정 심(지름 9 m). 가운데 피뢰침과 굵은 노래 줄로 이어진다
  {
    const [x, z] = P(-30, -26), y = gy(x, z), H = 11, F = frame3(x, y + H + 5, z, 0, 0, 0);
    for (let k = 0; k < 3; k++) { const a = k * 2.094 + 0.4; tube(w, x + Math.cos(a) * 6, y - 0.3, z + Math.sin(a) * 6, x, y + H, z, 0.7, BONE2, { col: true, mat: "flat" }); lump(w, x + Math.cos(a) * 6, y + 0.3, z + Math.sin(a) * 6, 1.6, 0.9, 1.6, BONE3, { mat: "flat" }); }
    for (let k = 0; k < 6; k++) { const yaw = k * 30; const G = frame3(x, y + H + 5, z, yaw, 0, 0); hoop(w, G, 0, 5, 5.6, 0.32, k % 2 ? BONE : BONE2, { n: 14, mat: "flat" }); }
    ring(w, x, y + H + 5, z, 5.1, 0.3, GOLD, { pitch: 90, col: false, mat: "glow", seg: 24 });
    lump(w, x, y + H + 5, z, 3, 3.6, 3, GOLD2, { mat: "glow" });
    w.col.addSphere(V3(x, y + H + 5, z), 5.4);
    const t = tips[3]; tube(w, x, y + H + 9, z, t[0], t[1] - 8, t[2], 0.3, GOLD, { mat: "glow", seg: 3 });
    w.pool(x, y + 0.1, z, 9, GOLD, 0.25);
    void F;
  }
  // 그을린 자국과 녹아내린 결정(엄폐물)
  for (const [u, v] of [[-36, 2], [28, -18], [-26, 16], [30, 12], [-12, -30], [14, -30]]) {
    const [x, z] = P(u, v); if (!okCover("storm", x, z)) continue;
    rock(w, x, gy(x, z) + 1.2, z, 3 + r() * 1.6, 2.4 + r(), 3 + r() * 1.6, r() < 0.5 ? SLATE : SLATE2, { col: true });
    crystals(w, x + 2, z + 1, 1 + r() * 0.6, r, { y: gy(x + 2, z + 1), colors: [CRYS, CRYS2, 0x9c86ff] });
  }
}

// ── 서 호위함 무덤: 구름 바다에서 솟은 바위 기둥(높이 ~120 m)에 꿰인 호위함 셋 ──
function frigate(w, K) {
  const P = frame("frigate"), r = w.rand, [cx, cz] = ZONE.frigate;
  yard(w, "frigate", VIO2, PINK);
  // 기둥과 꿰인 선체: [x, z, 기둥 꼭대기 y, 기둥 반경, 선체 길이, 앞 들림, 옆 기울기, 꿰인 자리(선체 비율)] — 기둥은 고원 둘레의 틈과 가장자리에 선다(마당·비행로 밖)
  const L3 = [[-262, -22, 52, 7, 50, -22, 30, 0.42], [-268, 100, 44, 6.5, 44, 16, -32, 0.6], [-302, -14, 62, 7.5, 54, -10, 18, 0.5]];
  for (const [x, z, top, R, L, pitch, roll, f] of L3) {
    const y0 = -72, yaw = Math.atan2(-(cx - x), -(z - cz)) / DEG;   // 선체는 마당을 둘러 접선 방향
    needle(w, null, x, z, y0, top, R, { lean: 0.015, veins: 2, crystal: 0.86, veinTo: 0.5, colFrom: -20, color: SLATE, color2: SLATE2 });
    const hy = top - 14, sh = (f - 0.5) * L, F = frame3(x, hy, z, yaw, pitch, roll), G = frame3(...F.P(-sh, 0, 0), yaw, pitch, roll);
    hulk(w, null, G, { L, R: L * 0.16, t0: 0.04, t1: 0.97, skin: 0.6, col: true, seam: 0.16, pods: 3, fins: 2, colors: [HULL, HULL2, HULL3] });
    // 꿰인 자리의 찢긴 껍질 꽃잎
    for (let k = 0; k < 5; k++) { const a = k * 1.26; w.mesh(spikeG(), M(x + Math.cos(a) * R * 0.55, hy - 1, z + Math.sin(a) * R * 0.55, 1.2, 6 + k, 0.4, 40, -a / DEG + 90, 0), HULL3, "flat"); }
  }
  // 임무 장치 — 호위함 노래 핵: 추락 때 빠져나와 마당 가장자리에 박힌 늑골 캡슐. 속에서 보랏빛 결정이 고요히 빛난다
  {
    const [x, z] = P(30, 14), y = gy(x, z), F = frame3(x, y + 4.2, z, 40, 18, 0);
    for (let i = 0; i <= 6; i++) { const u = -6 + i * 2; hoop(w, F, u, 3.6 * Math.sin((i + 0.6) / 7.2 * Math.PI) + 0.6, 3.4 * Math.sin((i + 0.6) / 7.2 * Math.PI) + 0.6, 0.3, i % 2 ? BONE : BONE2, { n: 12, mat: "flat" }); }
    chain(w, [F.P(-7, 0, 3.6), F.P(0, 0, 4.2), F.P(7, 0, 3.4)], 0.5, 0.4, BONE3);
    const c = F.P(0, 0, 0); lump(w, c[0], c[1], c[2], 2.2, 2.6, 2.2, VIO2, { mat: "glow" });
    bead(w, ...F.P(-3.5, 0, 0), 1, PINK); bead(w, ...F.P(3.5, 0, 0), 1, PINK);
    w.col.addCapsule(V3(...F.P(-6, 0, 0)), V3(...F.P(6, 0, 0)), 3.8);
    lump(w, x, y + 0.2, z, 7, 1.4, 5, BONE4, { mat: "flat" });
    w.pool(x, y + 0.1, z, 10, VIO2, 0.28);
  }
  // 흩어진 선체 조각·뼈(엄폐물)
  for (const [u, v] of [[-32, 4], [32, -14], [-28, 18], [-12, 30], [12, 30], [-34, -10]]) {
    const [x, z] = P(u, v); if (!okCover("frigate", x, z)) continue;
    const y = gy(x, z), F = frame3(x, y + 1, z, r() * 360, (r() - 0.5) * 30, 70 + r() * 30);
    hoop(w, F, 0, 3.2, 2.6, 0.45, BONE2, { n: 8, a0: 0, a1: Math.PI, mat: "flat", col: true });
    stump(w, x + 2, y, z - 1.5, 0.9, 5 + r() * 3, 18 + r() * 20, r() * 360);
  }
}

// ── 동 하늘고래 무덤: 바깥 둘레에 누운 거대한 하늘고래 뼈대 ──
function whale(w, K) {
  const P = frame("whale"), r = w.rand, [cx, cz] = ZONE.whale;
  yard(w, "whale", CHOR, TEAL);
  // 등뼈: 마당 북쪽을 반지름 42 m 로 감싸며 눕는다(꼬리는 안쪽 비행로 쪽에 묻히고, 머리는 바깥 북동쪽). φ 는 마당 중심에서 본 각
  const N = 16, sp = [], AR = 42, phi = (t) => (140 - t * 100) * DEG, at = (t, rr) => P(-rr * Math.sin(phi(t)), rr * Math.cos(phi(t)));
  for (let i = 0; i <= N; i++) { const t = i / N, [x, z] = at(t, AR); sp.push([x, gy(x, z) + 2 + 14 * Math.pow(Math.sin(Math.min(1, t * 1.25) * Math.PI), 0.8) * (t < 0.8 ? 1 : 0.5), z]); }
  for (let i = 0; i < N; i++) {
    const a = sp[i], b = sp[i + 1], d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...d), ax = d.map((q) => q / L);
    vertebra(w, a, ax, 2.2 + Math.sin((i / N) * Math.PI) * 1.4, { spike: 4 + Math.sin((i / N) * Math.PI) * 4, wing: 4, color: BONE, crack: i % 3 === 1 });
    tube(w, ...a, ...b, 1.1, BONE3, { col: true, seg: 7 });
  }
  // 갈비뼈: 바깥쪽은 길게 휘어 땅(또는 벼랑 밖 허공)으로, 안쪽(마당 쪽)은 짧게 부러져 마당을 막지 않는다
  for (let i = 2; i <= 12; i++) {
    const s = sp[i], t = i / N, ribL = 6 + 14 * Math.sin(t * Math.PI);
    for (const sd of [-1, 1]) {
      const inner = sd < 0, len = inner ? Math.min(7, ribL * 0.4) : ribL, [ox, oz] = at(t, AR + sd * len);
      const ey = inner ? s[1] - 5 : Math.max(gy(ox, oz) - 0.5, s[1] - 18), mid = [(s[0] + ox) / 2, s[1] + 3 - (inner ? 3 : 0), (s[2] + oz) / 2];
      chain(w, [s, mid, [ox, ey, oz]], 1.0, 0.6, i % 2 ? BONE : BONE2, { col: true, seg: 6 });
    }
  }
  // 머리뼈 + 임무 장치 '노래 돌': 등뼈 끝(바깥 북동). 벌어진 턱 속에서 청록 결정이 빛난다
  {
    const h = sp[N], [hx, hz] = at(1.12, AR - 2), hy = gy(hx, hz), F = frame3(hx, hy + 6, hz, Math.atan2(-(hz - h[2]), hx - h[0]) / DEG, -8, 0);
    for (let i = 0; i <= 5; i++) { const u = -8 + i * 3.4, rr = 7 - i * 0.9; hoop(w, F, u, rr, rr * 0.8, 0.6, i % 2 ? BONE : BONE2, { n: 12, a0: -0.4, a1: Math.PI + 0.4, mat: "flat", col: true }); }
    chain(w, [F.P(-9, -6, -3), F.P(4, -5.5, -5.5), F.P(14, -2, -5)], 1.1, 0.7, BONE2, { col: true });
    chain(w, [F.P(-9, 6, -3), F.P(4, 5.5, -5.5), F.P(14, 2, -5)], 1.1, 0.7, BONE2, { col: true });
    for (const sd of [-1, 1]) bead(w, ...F.P(-2, sd * 5.4, 2.6), 1.1, TEAL);
    const c = F.P(0, 0, -1);
    w.mesh(spikeG(), M(c[0], c[1] - 4, c[2], 2.4, 10, 2.4, 6, 20, 0), TEAL, "glow");
    w.mesh(spikeG(), M(c[0] + 2, c[1] - 4, c[2] + 1, 1.4, 6, 1.4, -18, 60, 0), CHOR, "glow");
    crystals(w, c[0] - 2, c[2] - 1, 1.6, r, { y: hy, colors: [0x3fb0c8, 0x5ad8e8, 0x9af0ff] });
    w.col.addSphere(V3(...c), 4.2);
    w.pool(c[0], hy + 0.1, c[2], 12, TEAL, 0.3);
  }
  // 둘째 고래: 마당 남쪽 가장자리에 반쯤 묻힌 어린 고래의 등뼈 마디(엄폐물)
  for (let i = 0; i < 6; i++) {
    const [x, z] = P(30 + Math.sin(i) * 2, -14 + i * 6), y = gy(x, z); if (!okCover("whale", x, z)) continue;
    vertebra(w, [x, y + 0.6, z], [Math.cos(0.3), 0, Math.sin(0.3)], 1.6, { spike: 3, wing: 2.6, color: BONE2 });
    w.col.addSphere(V3(x, y + 0.6, z), 1.8);
  }
  for (const [u, v] of [[-34, -6], [-30, 14], [32, -14], [26, 18]]) { const [x, z] = P(u, v); if (!okCover("whale", x, z)) continue; stump(w, x, gy(x, z), z, 1.2, 8 + r() * 4, 22 + r() * 14, r() * 360, { color: BONE }); }
}

// ── 남남동 구름 바다 인양 항구: 부러진 운반함과 인양 기중기 ──
function harbor(w, K) {
  const P = frame("harbor"), r = w.rand, [cx, cz] = ZONE.harbor;
  yard(w, "harbor", TEAL, CHOR);
  // 부러진 운반함: 앞 토막은 고원 끝에 누웠고, 뒤 토막은 틈 쪽으로 기울어 구름 바다 위로 걸렸다
  {
    const [x, z] = P(44, 12), F = frame3(x, gy(x, z) + 8, z, -frameYaw("harbor") + 10, 4, 12);
    hulk(w, null, F, { L: 70, R: 12, t0: 0.42, t1: 1, skin: 0.55, col: true, seam: 0.18, pods: 3, fins: 1 });
    const [x2, z2] = P(78, -4), G = frame3(x2, -16, z2, -frameYaw("harbor") - 160, -20, -20);
    hulk(w, null, G, { L: 60, R: 11, t0: 0, t1: 0.5, skin: 0.5, col: true, seam: 0.18, pods: 2, fins: 1, engine: AMBER });
  }
  // 임무 장치 — 인양 기중기: 고원 끝의 두 다리 뼈 문(높이 34 m)에서 구름 바다 위로 팔을 뻗고, 줄 끝에 인양한 짐 고치가 매달렸다
  {
    const [ax, az] = P(-32, 12), [bx, bz] = P(-32, 30), ya = gy(ax, az), yb = gy(bx, bz), H = 34;
    for (const [x, z, y] of [[ax, az, ya], [bx, bz, yb]]) { tube(w, x, y - 0.5, z, x, y + H, z, 1.3, BONE2, { col: true, mat: "flat" }); lump(w, x, y + 0.5, z, 3, 1.4, 3, BONE3, { mat: "flat" }); }
    tube(w, ax, ya + H, az, bx, yb + H, bz, 1.2, BONE, { col: true, mat: "flat" });
    const [ex, ez] = P(-66, 24), [tx, tz] = P(-18, 20), top = Math.max(ya, yb) + H, m = [(ax + bx) / 2, top, (az + bz) / 2];
    tube(w, ...m, ex, top + 6, ez, 1.0, BONE, { col: true, mat: "flat" });
    tube(w, ...m, tx, top + 3, tz, 0.9, BONE2, { col: true, mat: "flat" });
    lump(w, tx, top + 2, tz, 3, 3, 3, BONE4, { mat: "flat", col: true });
    tube(w, tx, top + 2, tz, ax, ya + 1, az, 0.14, TEAL, { mat: "glow", seg: 3 });
    tube(w, ex, top + 6, ez, ex, top - 16, ez, 0.18, CHOR, { mat: "glow", seg: 3 });
    const py = top - 22;
    lump(w, ex, py, ez, 4, 5.2, 4, HULL2, { mat: "paint" });
    for (let k = 0; k < 4; k++) { const a = k * 1.57; tube(w, ex, top - 16, ez, ex + Math.cos(a) * 3.6, py + 1, ez + Math.sin(a) * 3.6, 0.12, BONE3, { seg: 3 }); }
    ring(w, ex, py, ez, 4.2, 0.3, TEAL, { pitch: 90, col: false, mat: "glow", seg: 20 });
    w.col.addSphere(V3(ex, py, ez), 4.4);
    for (let i = 0; i < 8; i++) { const t = (i + 0.5) / 8, x = m[0] + (ex - m[0]) * t, y = top + 6 * t, z = m[2] + (ez - m[2]) * t; bead(w, x, y - 1.3, z, 0.4, TEAL); }
  }
  // 인양꾼 껍질 오두막과 뼈 잔교(바깥 끝)
  for (const [u, v, R] of [[16, 30, 5], [-6, 34, 4.2], [30, -24, 3.6]]) { const [x, z] = P(u, v); if (!okCover("harbor", x, z)) continue; shellDome(w, null, x, z, gy(x, z), R, { color: 0xb7a2dc, doors: 1 }); }
  for (const u of [-14, 6]) {
    const [ax, az] = P(u, 30), [bx, bz] = P(u * 1.15, 58), ya = gy(ax, az) + 0.6;
    tube(w, ax, ya, az, bx, ya - 1, bz, 0.9, BONE2, { mat: "flat" });
    for (let k = 1; k <= 3; k++) { const t = k / 3.3, x = ax + (bx - ax) * t, z = az + (bz - az) * t; tube(w, x, ya - 0.5, z, x, ya - 30, z, 0.6, BONE3, { seg: 5 }); bead(w, x, ya + 0.6, z, 0.45, CHOR); }
  }
  // 짐 고치 더미(엄폐물)
  for (const [u, v] of [[-30, -14], [-14, -30], [16, -30], [32, -6]]) {
    const [x, z] = P(u, v); if (!okCover("harbor", x, z)) continue;
    const y = gy(x, z); lump(w, x, y + 1.6, z, 2.4, 2, 2.4, HULL2, { mat: "paint", col: true }); lump(w, x + 2.6, y + 1.2, z + 1, 1.8, 1.5, 1.8, HULL3, { mat: "paint", col: true });
    ring(w, x, y + 1.6, z, 2.5, 0.12, TEAL, { pitch: 90, col: false, mat: "glow", seg: 12 });
  }
}
const frameYaw = (k) => OPLT[k].out;

// ── 바깥 틈에 걸린 난파선 둘(먼 실루엣, 비행로 밖) ──
function gapWrecks(w, ctx) {
  for (const o of [{ x: -258, z: -150, y: -22, yaw: 60, pitch: -18, roll: 30, L: 52, R: 8 }, { x: 236, z: 150, y: -30, yaw: 140, pitch: 16, roll: -24, L: 48, R: 8 }]) {
    const F = frame3(o.x, o.y, o.z, o.yaw, o.pitch, o.roll);
    let ok = true;
    for (let u = -o.L / 2; u <= o.L / 2 && ok; u += 6) { const p = F.P(u, 0, 0); if (!ctx.freeAir(p[0], p[1], p[2], o.R + 2) || onLane(p[0], p[2], 16 + o.R)) ok = false; }
    if (ok) hulk(w, null, F, { L: o.L, R: o.R, t0: 0.05, t1: 0.95, skin: 0.5, col: true, seam: 0.12, pods: 3, fins: 2 });
  }
}

export function outer(w, K, ctx) {
  bridges(w, K);
  storm(w, K); frigate(w, K); whale(w, K); harbor(w, K);
  gapWrecks(w, ctx);
  for (const k in LANES) guideLane(w, LANES[k], { color: LANE_COL });
}
