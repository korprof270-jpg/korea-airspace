// 레이싱 전용 맵: 화산섬 — 해질녘 불타는 하늘 아래 우뚝 선 화산과 검은 해안
//  · 가운데 화산(높이 118 m, 분화구에 용암 호수), 동북쪽 분화구 터진 곳에서 바다까지 흘러내리는 용암 강, 주변 위성 화산 둘
//  · 코스 1 '분화구 순환': 산허리를 나선으로 오르고 분화구로 뛰어들어 용암 호수를 돈 뒤 용암 강을 타고 해안으로 내려온다
//  · 코스 2 '화산 일주': 섬 둘레 해안을 한 바퀴 — 바위 아치·용암 동굴·위성 화산 능선을 넘나드는 낮은 고속 코스
import { fbm, sm, mix, frame, glow, course, corridor, stack, rockArch, beam, DEG } from "./racekit.js";

export const SIZE = 280;
const A0 = -0.6;    // 분화구가 터진 방향(라디안, x=cosθ · z=sinθ)
const SEA = -7, SHORE = 2.2;
const SAT = [{ x: 150, z: 170, r: 52, h: 58 }, { x: -160, z: -122, r: 46, h: 46 }];   // 위성 화산
const angDiff = (a, b) => { let d = a - b; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };

// 용암 강 중심선 (분화구 가장자리에서 해안까지)
const RIVER = [];
for (let i = 0; i <= 28; i++) { const t = i / 28, R = 50 + 168 * t, th = A0 + 0.26 * Math.sin(t * 6.3) * (0.4 + t); RIVER.push([R * Math.cos(th), R * Math.sin(th)]); }
function riverDist(x, z) {
  let best = 1e9;
  for (let i = 0; i < RIVER.length - 1; i++) {
    const [ax, az] = RIVER[i], [bx, bz] = RIVER[i + 1], dx = bx - ax, dz = bz - az, t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return best;
}

function cone(x, z) {
  const R = Math.hypot(x, z), ang = Math.atan2(z, x);
  let h = 118 * Math.pow(1 - sm(20, 215, R), 1.25);
  h *= 1 + 0.07 * Math.sin(ang * 9 + R * 0.02) * sm(50, 130, R) + 0.1 * (fbm(x * 0.02, z * 0.02, 3) - 0.5) * sm(40, 150, R);
  const crater = 1 - sm(34, 54, R);
  h = mix(h, 72 + 2 * fbm(x * 0.05, z * 0.05, 2), crater);
  const br = Math.exp(-Math.pow(angDiff(ang, A0) / 0.17, 2)) * sm(28, 46, R) * (1 - sm(58, 78, R));   // 분화구 가장자리가 터진 곳
  h -= br * Math.max(0, h - 76);
  return h;
}
export function H(x, z) {
  const R = Math.hypot(x, z);
  let h = Math.max(cone(x, z), mix(SHORE, SEA, sm(196, 222, R)));
  for (const s of SAT) { const d = Math.hypot(x - s.x, z - s.z); h = Math.max(h, SEA + (s.h - SEA) * Math.pow(1 - sm(0, s.r, d), 1.35) + (s.h > 0 ? 0 : 0)); }
  const dr = riverDist(x, z), Rr = R;
  if (Rr > 46 && Rr < 222) h -= 5 * (1 - sm(5.5, 12, dr)) * (1 - sm(205, 222, Rr)) * (h > 4 ? 1 : 0.2);   // 용암 강이 흐르는 골
  return h;
}

// 둘레 r 안의 가장 높은 지형 (위성 화산 위를 넉넉히 넘으려고)
const Hmax = (x, z, r = 28) => { let m = H(x, z); for (let k = 0; k < 8; k++) m = Math.max(m, H(x + r * Math.cos(k * 0.785), z + r * Math.sin(k * 0.785))); return m; };
const G = (th, R, up) => { const x = R * Math.cos(th), z = R * Math.sin(th); return [x, H(x, z) + up, z]; };

// 코스 1: 나선 상승 → 분화구 → 용암 강 하강
function crater() {
  const P = [];
  for (let i = 0; i < 12; i++) { const t = i / 11, th = -0.3 + 3.45 * t, R = 190 - 100 * Math.pow(t, 0.92); P.push(G(th, R, 12 + 5 * Math.sin(i * 1.7))); }
  P.push(G(3.2, 70, 17), G(3.3, 54, 20), G(3.45, 34, 20));                       // 서쪽 가장자리를 넘어 분화구로 뛰어든다
  for (let k = 0; k < 4; k++) { const th = 3.75 + k * 0.64; P.push([21 * Math.cos(th), 82 + (k % 2) * 2.5, 21 * Math.sin(th)]); }   // 용암 호수 위를 돈다
  P.push(G(A0 + 2 * Math.PI, 40, 12), G(A0 + 2 * Math.PI, 62, 12));              // 터진 곳으로 나온다
  for (let i = 4; i <= 27; i += 3) { const [x, z] = RIVER[i]; P.push([x, H(x, z) + 8 + (i % 2 ? 3 : 0), z]); }   // 용암 강을 따라 하강
  return P;
}
// 코스 2: 섬 둘레 일주 (R ≈ 215), 위성 화산 위를 넘고, 아치·동굴을 지난다
function ring() {
  const P = [], N = 28;
  for (let i = 0; i < N; i++) {
    const th = A0 + 0.45 + (i / N) * 2 * Math.PI, R = 218 + 10 * Math.sin(i * 1.9);
    const x = R * Math.cos(th), z = R * Math.sin(th), g = H(x, z);
    const q = { p: [x, Math.max(Hmax(x, z) + 12, 12 + 7 * Math.sin(i * 0.9)), z] };
    if (i === 3 || i === 9 || i === 15 || i === 21) q.fx = "arch";
    if (i === 12) { const Rt = 203, xt = Rt * Math.cos(th), zt = Rt * Math.sin(th); q.p = [xt, H(xt, zt) + 4.6, zt]; q.fx = "tube"; }
    if (i === 6 || i === 18 || i === 25) q.fx = "stack";
    P.push(q);
  }
  return P;
}
const V1 = crater(), V2 = ring();
const startOf = (p0, p1, back = 24) => {
  p0 = p0.p || p0; p1 = p1.p || p1;
  const dx = p1[0] - p0[0], dz = p1[2] - p0[2], l = Math.hypot(dx, dz), x = p0[0] - (dx / l) * back, z = p0[2] - (dz / l) * back;
  return { pos: [x, H(x, z) + 0.3, z], yaw: Math.atan2(-dx, -dz) / DEG };
};
export const TRACKS = [
  course({ id: "crater", name: "분화구 순환", level: 3, laps: 2, desc: "산허리를 나선으로 올라 분화구로 뛰어들고, 용암 호수를 돈 뒤 용암 강을 타고 바다까지 내려오는 코스" }, V1, { start: startOf(V1[0], V1[1]) }),
  course({ id: "ring", name: "화산 일주", level: 2, laps: 2, desc: "해안을 따라 섬을 한 바퀴. 바위 아치와 용암 동굴을 지나고 위성 화산을 넘는 낮은 고속 코스" }, V2, { start: startOf(V2[0], V2[1]) }),
];
const FX = TRACKS.flatMap((t) => t.gates.filter((g) => g.fx));

function build(w) {
  const near = corridor(TRACKS);
  const R = (n) => fbm(n * 7.7, n * 3.1, 2);
  // ── 지형 ──
  w.terrain(H, (x, y, z, slope) => {
    const r = Math.hypot(x, z);
    if (y < 1.5) return 0x2a2a2d;                                     // 검은 모래
    if (r < 76 && y > 70) return fbm(x * 0.05, z * 0.05, 2) > 0.55 ? 0x7a3a2a : 0x4a3834;   // 분화구 둘레는 붉은 재
    if (slope > 0.42) return fbm(x * 0.1, z * 0.1 + y * 0.1, 2) > 0.5 ? 0x3a3330 : 0x2e2926;
    if (y < 34 && x < 40 && fbm(x * 0.02 + 3, z * 0.02, 3) > 0.5) return 0x435a38;            // 서쪽 낮은 비탈은 짙은 녹색
    return y > 60 ? 0x5a4c46 : 0x453a35;
  }, { seg: w.quality === "low" ? 150 : 250, flat: "dirt", flatTint: "0.75, 0.7, 0.68", rockTint: "0.7, 0.62, 0.58", rockLo: 0.3, rockHi: 0.55 });
  w.water(0, 0x16506a);

  // ── 용암: 호수 · 강 (발광면, 늘 같은 밝기) ──
  w.cyl(0, 72.4, 0, 33, 0.5, 0xff5a1a, { mat: "glow", col: false, ao: false });
  w.cyl(0, 72.9, 0, 25, 0.2, 0xffa040, { mat: "glow", col: false, ao: false });
  w.pool(0, 73, 0, 70, 0xff6a2a, 0.4);
  const rv = RIVER.map(([x, z]) => [x, H(x, z) + 0.7, z]);
  for (let i = 3; i < rv.length - 2; i++) {
    beam(w, rv[i], rv[i + 1], 7 - Math.min(2, i * 0.04), 0.4, 0xff5a1a, { mat: "glow", col: false, ao: false });
    if (i % 3 === 0) w.pool(rv[i][0], rv[i][1], rv[i][2], 24, 0xff6a2a, 0.3);
  }
  for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2, r = 47 + (i % 3) * 3, x = r * Math.cos(a), z = r * Math.sin(a); if (Math.abs(((a - A0 + Math.PI * 3) % (Math.PI * 2)) - Math.PI) > 2.6) continue; glow(w, x, H(x, z) + 0.1, z, 6, 0.2, 1.2, 0xff7a30, { ry: -a / DEG }); }   // 분화구 둘레의 균열

  // ── 바위 · 현무암 기둥 · 아치 · 동굴 ──
  const placed = [];
  const put = (x, z, r, h) => { if (!near(x, z, 14)) return; stack(w, x, SEA - Math.max(0, Math.hypot(x, z) - 196) * 0.0, z, r, h - SEA, 0x4a4540); placed.push([x, z, r]); };
  const col = (x, z, n, s) => { for (let k = 0; k < n; k++) { const a = k * 2.4, d = 1 + (k % 4) * 1.6, px = x + Math.cos(a) * d * s, pz = z + Math.sin(a) * d * s; if (near(px, pz, 14)) w.cyl(px, Math.max(SEA, H(px, pz)) - 1, pz, 0.9 * s, 5 + ((k * 7) % 6), 0x39363a, { rt: 0.8 * s, mat: "std:rock", tile: 6 }); } };
  for (const q of FX) {
    const [x, y, z] = q.p, F = frame(x, z, q.yaw);
    if (q.fx === "arch") {
      rockArch(w, x, 0, z, q.yaw, 24, y + 9, 8, 14, 0x3e3a3c);
      put(F.X(-24, 5), F.Z(-24, 5), 7, 34); col(F.X(26, -3), F.Z(26, -3), 9, 1);
    } else if (q.fx === "stack") {
      put(F.X(-19, 6), F.Z(-19, 6), 6, 30); put(F.X(21, -10), F.Z(21, -10), 5, 22);
    } else if (q.fx === "tube") {   // 용암 동굴: 아치를 이어 붙인 굴 (길이 약 48 m)
      const g0 = H(x, z);
      for (let k = -2; k <= 2; k++) {
        const bx = F.X(0, k * 10), bz = F.Z(0, k * 10);
        rockArch(w, bx, g0 - 0.5, bz, q.yaw, 15, 9.5, 5.5, 11, 0x35322f);
      }
      w.blob(F.X(0, 0), g0 + 13.5, F.Z(0, 0), 20, 5.5, 30, 0x35322f, { mat: "std:rock", ry: q.yaw, k: 1, grad: [0.55, 1.1] });
      glow(w, F.X(0, -25.5), g0 + 5.2, F.Z(0, -25.5), 9, 0.3, 0.3, 0xff7a30, { ry: q.yaw }); glow(w, F.X(0, 25.5), g0 + 5.2, F.Z(0, 25.5), 9, 0.3, 0.3, 0xff7a30, { ry: q.yaw });
      w.pool(x, g0, z, 16, 0xff7a30, 0.4);
    }
  }
  let n = 0;
  for (let i = 0; i < 600 && n < 24; i++) {
    const a = R(i + 1) * 6.28, d = 226 + R(i + 40) * 40, x = d * Math.cos(a), z = d * Math.sin(a);
    if (!near(x, z, 36) || placed.some(([px, pz, pr]) => Math.hypot(px - x, pz - z) < pr + 26)) continue;
    put(x, z, 4 + R(i) * 5, 12 + R(i + 9) * 24); n++;
  }
  // 산허리 바위
  for (let i = 0; i < 400; i++) {
    const a = R(i * 3 + 5) * 6.28, d = 60 + R(i * 3 + 9) * 150, x = d * Math.cos(a), z = d * Math.sin(a);
    if (near(x, z, 22) && riverDist(x, z) > 16) w.rock(x, z, 1 + R(i) * 3.2, i % 3 ? 0x3a3532 : 0x4a423e);
  }
  // 서쪽 낮은 비탈의 나무
  let nt = 0;
  for (let i = 0; i < 1500 && nt < 120; i++) {
    const a = 1.9 + R(i * 5 + 2) * 2.4, d = 120 + R(i * 5 + 7) * 80, x = d * Math.cos(a), z = d * Math.sin(a);
    if (H(x, z) < 3 || H(x, z) > 40 || !near(x, z, 20) || fbm(x * 0.02 + 3, z * 0.02, 3) < 0.5) continue;
    w.tree(x, z, 0.8 + R(i) * 0.6, i % 3 ? "round" : "bush"); nt++;
  }
  for (const t of TRACKS) {   // 출발 패드
    const [x, y, z] = t.start.pos;
    w.cyl(x, y - 0.3, z, 7, 0.4, 0x25272c, { mat: "std:panel", tile: 4, col: false });
    glow(w, x, y + 0.12, z, 11, 0.06, 0.5, 0xff9a50, { ry: t.start.yaw }); glow(w, x, y + 0.12, z, 0.5, 0.06, 11, 0xff9a50, { ry: t.start.yaw });
  }
}

export default {
  id: "race_volcano", real: "volcanic",
  name: "화산섬", desc: "해질녘 불타는 하늘 아래 분화구에 용암이 끓는 화산섬. 산허리 나선, 용암 강, 검은 해안과 바위 아치",
  size: SIZE, ceiling: 200, seed: 8303,
  env: {
    sky: { top: 0x242650, horizon: 0xff8048, bottom: 0x3a2030 }, sunDir: [-0.62, 0.2, -0.5], sunColor: 0xff9a60, sun: 2.8, sunDisc: 4,
    horizonGlow: 0xb04a20, hemi: 0.55, hemiSky: 0x9aa0e0, hemiGround: 0x4a2a24, cloud: 0.55, cloudLit: 0xff9a60, cloudDark: 0x3a2236,
    fog: { color: 0x7a4a48, near: 280, far: 1900 }, exposure: 1.02, glow: 2.2, bloom: { strength: 0.42, radius: 0.55, threshold: 0.9 },
  },
  spawn: TRACKS[0].start,
  thumb: { pos: [240, 150, 240], look: [0, 60, 0] },
  build,
  tracks: TRACKS, tracking: [],
};
