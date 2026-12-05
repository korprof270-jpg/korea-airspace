// 레이싱 전용 맵: 빙하 계곡 — 양쪽에 얼음벽이 선 긴 빙하 계곡, 얼음 아치와 얼음 동굴
//  · 코스 1 '빙하 능선': 계곡 바닥을 따라 내려가 끝에서 얼음벽 비탈을 타고 올라 능선 위로 되돌아오는 시원한 풍경 코스
//  · 코스 2 '얼음 동굴': 얼음 기둥 숲을 누비고 얼음 동굴(터널) 둘을 통과하는 좁은 코스
import { modelHigh } from "../modeltier.js";
import { fbm, sm, mix, frame, glow, course, corridor, stack, rockArch, DEG } from "./racekit.js";

export const SIZE = 280;
const zc = (x) => 22 * Math.sin(x * 0.022);
const MOR = [{ x: 60, z: 30, r: 34, h: 22 }, { x: -72, z: -18, r: 30, h: 18 }];   // 빙퇴석 언덕
export function H(x, z) {
  const d = Math.abs(z - zc(x)), floor = 18 - 0.09 * x + 3 * fbm(x * 0.03, z * 0.03, 3);
  let h = floor + 82 * Math.pow(sm(40, 125, d), 1.15) * (1 + 0.25 * (fbm(x * 0.012, z * 0.012, 3) - 0.5));
  h += 70 * sm(125, 175, Math.abs(x));                                        // 계곡 양끝도 산으로 막는다
  for (const m of MOR) { const k = Math.hypot(x - m.x, z - m.z); h += m.h * Math.pow(1 - sm(0, m.r, k), 1.4); }
  h += 5 * (fbm(x * 0.09, z * 0.09, 2) - 0.5) * sm(30, 90, d);
  return h;
}
const Hm = (x, z, r = 16) => { let m = H(x, z); for (let k = 0; k < 8; k++) m = Math.max(m, H(x + r * Math.cos(k * 0.785), z + r * Math.sin(k * 0.785))); return m; };

function ridge() {
  const P = [];
  for (let i = 0; i < 9; i++) { const x = -105 + i * 26, z = zc(x) + 6 + 9 * Math.sin(i * 1.25); P.push({ p: [x, Hm(x, z, 14) + 9 + 3 * Math.sin(i), z], fx: i === 2 || i === 5 || i === 7 ? "arch" : undefined }); }
  for (const [x, dz] of [[126, 34], [130, 62], [114, 84]]) { const z = zc(x) + dz; P.push([x, Hm(x, z, 18) + 12, z]); }
  for (let i = 0; i < 9; i++) { const x = 100 - i * 27, z = zc(x) + 78 + 6 * Math.sin(i * 1.1); P.push({ p: [x, Hm(x, z, 18) + 12, z], fx: i === 3 ? "arch" : undefined }); }
  for (const [x, dz] of [[-126, 52], [-124, 18]]) { const z = zc(x) + dz; P.push([x, Hm(x, z, 18) + 10, z]); }
  return P;
}
function caves() {
  const P = [];
  for (let i = 0; i < 9; i++) { const x = -100 + i * 25, z = zc(x) - 46 + (Math.abs(i - 4) <= 1 ? -3 : 5 * Math.sin(i * 1.7)); P.push({ p: [x, H(x, z) + (Math.abs(i - 4) <= 1 ? 4.6 : 7), z], fx: i === 4 ? "tube" : i === 1 || i === 7 ? "arch" : undefined }); }
  for (const [x, dz] of [[124, -30], [124, 12]]) { const z = zc(x) + dz; P.push([x, H(x, z) + 8, z]); }
  for (let i = 0; i < 9; i++) { const x = 100 - i * 25, z = zc(x) + 44 + (Math.abs(i - 5) <= 1 ? 2 : 5 * Math.sin(i * 1.7 + 1)); P.push({ p: [x, H(x, z) + (Math.abs(i - 5) <= 1 ? 4.6 : 7), z], fx: i === 5 ? "tube" : i === 2 || i === 8 ? "arch" : undefined }); }
  for (const [x, dz] of [[-124, 12], [-124, -30]]) { const z = zc(x) + dz; P.push([x, H(x, z) + 8, z]); }
  return P;
}
const V1 = ridge(), V2 = caves();
const startOf = (p0, p1, back = 24) => {
  p0 = p0.p || p0; p1 = p1.p || p1;
  const dx = p1[0] - p0[0], dz = p1[2] - p0[2], l = Math.hypot(dx, dz), x = p0[0] - (dx / l) * back, z = p0[2] - (dz / l) * back;
  return { pos: [x, H(x, z) + 0.3, z], yaw: Math.atan2(-dx, -dz) / DEG };
};
export const TRACKS = [
  course({ id: "ridge", name: "빙하 능선", level: 2, laps: 2, desc: "빙하 계곡을 따라 내려가 얼음벽 비탈을 타고 올라, 능선 위에서 계곡을 내려다보며 돌아오는 풍경 코스" }, V1, { start: startOf(V1[0], V1[1]) }),
  course({ id: "caves", name: "얼음 동굴", level: 3, laps: 2, desc: "얼음 기둥 숲을 헤치고 얼음 동굴 두 곳을 통과하는 좁고 빠른 코스" }, V2, { start: startOf(V2[0], V2[1]) }),
];
const FX = TRACKS.flatMap((t) => t.gates.filter((g) => g.fx));
const ICE = 0xb6d4e6, ICE2 = 0x9cc0d8;

function build(w) {
  const near = corridor(TRACKS);
  const R = (n) => fbm(n * 7.7, n * 3.1, 2);
  w.terrain(H, (x, y, z, slope) => {
    const d = Math.abs(z - zc(x));
    if (slope > 0.55) return fbm(x * 0.1, z * 0.1 + y * 0.1, 2) > 0.5 ? 0x7d8a96 : 0x69747f;           // 드러난 바위벽
    if (d < 36 && y < 40) return fbm(x * 0.08, z * 0.02, 3) > 0.55 ? 0xa4c6da : 0xc2dcea;               // 푸른 빙하 얼음
    return y > 60 ? 0xeef4f8 : 0xdde8ef;
  }, { seg: modelHigh() ? 250 : 190, flat: "dirt", flatTint: "0.95, 0.98, 1.0", rockTint: "0.8, 0.85, 0.9", rockLo: 0.4, rockHi: 0.62 });
  const placed = [];
  const put = (x, z, r, h) => { if (!near(x, z, 13)) return; stack(w, x, H(x, z) - 1, z, r, h, ICE); placed.push([x, z, r]); };
  for (const q of FX) {
    const [x, y, z] = q.p, F = frame(x, z, q.yaw), g0 = H(x, z);
    if (q.fx === "arch") {
      rockArch(w, x, g0, z, q.yaw, 24, Math.max(10, y - g0 + 9), 8, 14, ICE2);
      put(F.X(-24, 5), F.Z(-24, 5), 6, 30); put(F.X(26, -4), F.Z(26, -4), 5, 22);
    } else if (q.fx === "tube") {
      for (let k = -1; k <= 1; k++) rockArch(w, F.X(0, k * 10), g0 - 0.5, F.Z(0, k * 10), q.yaw, 17, 12.5, 5.5, 11, ICE2);
      w.blob(x, g0 + 17.5, z, 20, 5.5, 20, ICE2, { mat: "std:rock", ry: q.yaw, k: 1, grad: [0.55, 1.1] });
      glow(w, F.X(0, -15.5), g0 + 5.2, F.Z(0, -15.5), 9, 0.3, 0.3, 0x8fe0ff, { ry: q.yaw }); glow(w, F.X(0, 15.5), g0 + 5.2, F.Z(0, 15.5), 9, 0.3, 0.3, 0x8fe0ff, { ry: q.yaw });
      w.pool(x, g0 + 0.3, z, 14, 0x8fe0ff, 0.35);
    }
  }
  // 얼음 기둥 숲 (빙하 바닥) + 눈 덮인 바위
  let n = 0;
  for (let i = 0; i < 900 && n < 70; i++) {
    const x = (R(i + 3) - 0.5) * 250, z = zc(x) + (R(i + 77) - 0.5) * 110;
    if (!near(x, z, 15) || placed.some(([px, pz, pr]) => Math.hypot(px - x, pz - z) < pr + 14)) continue;
    put(x, z, 3 + R(i) * 3.5, 12 + R(i + 9) * 20); n++;
  }
  for (let i = 0; i < 300; i++) {
    const x = (R(i * 3 + 5) - 0.5) * 300, z = zc(x) + (R(i * 3 + 9) - 0.5) * 220;
    if (near(x, z, 20)) w.rock(x, z, 1 + R(i) * 3, i % 3 ? 0x8a949e : 0xb0bac4);
  }
  for (let i = 0; i < 260 && n < 120; i++) {   // 계곡 가장자리 전나무
    const x = (R(i * 5 + 2) - 0.5) * 280, z = zc(x) + (R(i * 5 + 7) < 0.5 ? -1 : 1) * (50 + R(i) * 25);
    if (H(x, z) > 45 || !near(x, z, 18)) continue;
    w.tree(x, z, 0.9 + R(i) * 0.6, "pine"); n++;
  }
  for (const t of TRACKS) {
    const [x, y, z] = t.start.pos;
    w.cyl(x, y - 0.3, z, 7, 0.4, 0x2a3038, { mat: "std:panel", tile: 4, col: false });
    glow(w, x, y + 0.12, z, 11, 0.06, 0.5, 0x8fe0ff, { ry: t.start.yaw }); glow(w, x, y + 0.12, z, 0.5, 0.06, 11, 0x8fe0ff, { ry: t.start.yaw });
  }
}

export default {
  id: "race_glacier", real: "snow",
  name: "빙하 계곡", desc: "푸른 얼음이 깔린 빙하 계곡. 얼음벽 능선과 얼음 아치, 얼음 기둥 숲과 동굴",
  size: SIZE, ceiling: 200, seed: 8304,
  env: {
    sky: { top: 0x4a7ab8, horizon: 0xd8ecf8, bottom: 0xb8d0e0 }, sunDir: [-0.5, 0.45, -0.35], sunColor: 0xfff0dc, sun: 2.4, sunDisc: 3,
    horizonGlow: 0x9ac0e0, hemi: 0.8, hemiSky: 0xb8d4f0, hemiGround: 0x8a9aa8, cloud: 0.4, cloudLit: 0xffffff, cloudDark: 0x9ab0c8,
    fog: { color: 0xc4dcec, near: 260, far: 1900 }, exposure: 1.0, glow: 1.6, bloom: { strength: 0.3, radius: 0.5, threshold: 0.92 },
  },
  spawn: TRACKS[0].start,
  thumb: { pos: [-170, 120, -110], look: [20, 25, 10] },
  build,
  nameOnly: true,
  tracks: TRACKS, tracking: [],
};
