// 레이싱 전용 맵: 폐공단 — 운하가 가로지르는 낡은 공단 부지. 다리 밑, 지붕 뚫린 격납고, 굴뚝·사일로·배관 선반 사이를 꿰는 좁은 코스
//  · 코스 1 '운하 다리': 운하를 따라 다리 셋 밑을 지나 동쪽 끝에서 올라와, 남쪽 부지의 격납고와 굴뚝 사이로 돌아온다
//  · 코스 2 '폐공장': 북쪽 부지를 타원으로 돌며 격납고 둘, 배관 선반, 굴뚝 쌍, 사일로 숲을 꿴다
//  · 불빛은 모두 멈춰 있다 (깜빡임 없음)
import { modelHigh } from "../modeltier.js";
import { fbm, sm, mix, frame, glow, course, corridor, tower, DEG } from "./racekit.js";

export const SIZE = 280;
const WATER = -2.2;
export function H(x, z) {
  const R = Math.hypot(x, z), d = Math.abs(z);
  let h = 3 + 1.2 * fbm(x * 0.05, z * 0.05, 2);
  h = mix(h, -5.5, 1 - sm(13, 25, d));
  h += 34 * sm(185, 250, R) * (0.7 + fbm(x * 0.02, z * 0.02, 2));
  return h;
}
const BR = [{ i: 2, y: 8 }, { i: 5, y: 8 }, { i: 8, y: 8 }];
function canal() {
  const P = [];
  for (let i = 0; i < 10; i++) {
    const x = -110 + i * 25, nearBr = [2, 5, 8].some((a) => Math.abs(i - a) <= 1);
    P.push({ p: [x, 7.5, nearBr ? 0 : 7 * Math.sin(i * 1.3)], fx: nearBr && [2, 5, 8].includes(i) ? "bridge" : undefined });
  }
  P.push([136, 13, -22], [122, 17, -52]);
  const fxs = { 2: "hangar", 3: "pair", 5: "rack", 6: "pair", 7: "hangar", 8: "pair" };
  for (let i = 0; i < 9; i++) {
    const x = 98 - i * 26, flat = [2, 7].some((a) => Math.abs(i - a) <= 1);
    P.push({ p: [x, flat ? 9.5 : 13 + 3 * Math.sin(i * 1.2), -72 + (flat ? 0 : 10 * Math.sin(i * 1.4))], fx: fxs[i] });
  }
  P.push([-134, 14, -48], [-128, 10, -22]);
  return P;
}
function ruin() {
  const P = [], N = 26;
  for (let i = 0; i < N; i++) {
    const th = (i / N) * 2 * Math.PI, hz = [6, 19].some((a) => Math.abs(i - a) <= 1);
    const x = 120 * Math.cos(th), z = 108 + 52 * Math.sin(th) + (hz ? 0 : 5 * Math.sin(i * 1.9));
    const fx = i === 6 || i === 19 ? "hangar" : i === 3 || i === 16 ? "rack" : [1, 9, 12, 22].includes(i) ? "pair" : undefined;
    P.push({ p: [x, hz ? 9.5 : 12 + 4 * Math.sin(i * 0.9), z], fx });
  }
  return P;
}
const V1 = canal(), V2 = ruin();
const startOf = (p0, p1, back = 24) => {
  p0 = p0.p || p0; p1 = p1.p || p1;
  const dx = p1[0] - p0[0], dz = p1[2] - p0[2], l = Math.hypot(dx, dz), x = p0[0] - (dx / l) * back, z = p0[2] - (dz / l) * back;
  return { pos: [x, Math.max(H(x, z), WATER + 6) + 0.3, z], yaw: Math.atan2(-dx, -dz) / DEG };
};
export const TRACKS = [
  course({ id: "canal", name: "운하 다리", level: 2, laps: 2, desc: "운하를 따라 다리 셋 밑을 지나 동쪽 끝에서 올라와, 남쪽 부지의 격납고와 굴뚝 사이로 돌아오는 코스" }, V1, { start: startOf(V1[0], V1[1]) }),
  course({ id: "ruin", name: "폐공장", level: 3, laps: 2, desc: "북쪽 폐공단을 돌며 지붕 뚫린 격납고와 배관 선반, 굴뚝 쌍과 사일로 숲을 꿰는 좁은 코스" }, V2, { start: startOf(V2[0], V2[1]) }),
];
const FX = TRACKS.flatMap((t) => t.gates.filter((g) => g.fx));
const CON = 0x8a8a86, RUST = 0x8a5a3a, STEEL = 0x6a7280, YEL = 0xd0a030;

function build(w) {
  const near = corridor(TRACKS);
  const R = (n) => fbm(n * 7.7, n * 3.1, 2);
  w.terrain(H, (x, y, z) => {
    if (y < WATER + 1) return 0x3a403e;
    return fbm(x * 0.06, z * 0.06, 3) > 0.55 ? 0x6a6a64 : 0x7a7a74;
  }, { seg: modelHigh() ? 250 : 190, flat: "dirt", flatTint: "0.85, 0.85, 0.85", rockTint: "0.7, 0.7, 0.7", rockLo: 0.5, rockHi: 0.75 });
  w.water(WATER, 0x3a5a62);
  const placed = [];
  const stk = (x, z, r, h) => { if (!near(x, z, r + 10)) return; const g = Math.max(H(x, z), WATER); w.cyl(x, g - 1, z, r, h + 1, RUST, { mat: "std:concrete", tile: 8, rt: r * 0.75 }); glow(w, x, g + h + 0.4, z, r * 1.2, 0.5, r * 1.2, 0xff5a38); placed.push([x, z, r]); };
  const silo = (x, z) => { if (!near(x, z, 14)) return; const g = H(x, z); for (let k = 0; k < 3; k++) { const a = k * 2.1, sx = x + Math.cos(a) * 6.5, sz = z + Math.sin(a) * 6.5; w.cyl(sx, g - 0.5, sz, 5, 26 + k * 3, k % 2 ? 0x9a9a94 : 0x8a8a86, { mat: "std:concrete", tile: 8 }); w.cyl(sx, g + 26 + k * 3, sz, 5, 2, 0x5a6068, { rt: 1.5 }); } placed.push([x, z, 12]); };
  for (const q of FX) {
    const [x, y, z] = q.p, F = frame(x, z, q.yaw), g0 = Math.max(H(x, z), 3);
    if (q.fx === "bridge") {     // 운하를 가로지르는 다리: 상판은 비행 방향의 수직
      const dy = y + 8.5, L = 92;
      w.box(x, dy, z, L, 2.2, 14, CON, { mat: "std:concrete", tile: 6, ry: q.yaw });
      for (const s of [-1, 1]) { w.box(F.X(0, s * 7.2), dy + 2.2, F.Z(0, s * 7.2), L, 1.4, 0.6, STEEL, { ry: q.yaw }); glow(w, F.X(0, s * 6.9), dy - 0.1, F.Z(0, s * 6.9), L - 4, 0.2, 0.3, 0xffd9a0, { ry: q.yaw }); }
      for (const s of [-1, 1]) for (const t of [-1, 1]) { const px = F.X(s * 30, t * 4), pz = F.Z(s * 30, t * 4); w.box(px, H(px, pz) - 1, pz, 2.6, dy - H(px, pz) + 1, 2.6, CON, { mat: "std:concrete", tile: 5, ry: q.yaw }); }
      w.box(F.X(0, 0), dy - 1.4, F.Z(0, 0), L * 0.9, 1.4, 4, 0x5a5f66, { ry: q.yaw });
    } else if (q.fx === "hangar") {
      for (const s of [-1, 1]) w.box(F.X(s * 10, 0), g0 - 1, F.Z(s * 10, 0), 2, 15, 36, 0x7a7a76, { mat: "std:concrete", tile: 5, ry: q.yaw });
      for (let k = -1; k <= 1; k++) w.box(F.X(0, k * 12.5), g0 + 13.5, F.Z(0, k * 12.5), 22, 1.6, 8.5, 0x6a6a68, { mat: "std:metal", tile: 4, ry: q.yaw });   // 지붕은 군데군데 뚫려 있다
      for (const k of [-0.5, 0.5]) w.box(F.X(0, k * 12.5 * 2 * 0.5), g0 + 13.5, F.Z(0, k * 12.5), 0.5, 0.5, 8, 0x5a5f66, { ry: q.yaw, col: false });
      glow(w, F.X(0, 0), g0 + 12.5, F.Z(0, 0), 0.4, 0.2, 30, 0xffe0b0, { ry: q.yaw });
      w.box(F.X(11.5, 6), g0 + 4, F.Z(11.5, 6), 6, 1.4, 7, RUST, { ry: q.yaw + 18, rz: 22, col: false });   // 무너진 벽 조각
    } else if (q.fx === "rack") {   // 배관 선반: 양쪽 기둥 + 위 들보 + 지나가는 굵은 배관
      const top = y + 9;
      for (const s of [-1, 1]) { const px = F.X(s * 15, 0), pz = F.Z(s * 15, 0); w.box(px, H(px, pz) - 1, pz, 1.6, top - H(px, pz) + 1, 1.6, YEL, { mat: "std:metal", ry: q.yaw }); }
      w.box(x, top, z, 32, 1.4, 1.6, YEL, { mat: "std:metal", ry: q.yaw });
      for (const u of [-5, 0, 5]) { const a = [F.X(u, -30), top + 1.8, F.Z(u, -30)], b = [F.X(u, 30), top + 1.8, F.Z(u, 30)]; w.pipe(a[0], a[1], a[2], b[0], b[1], b[2], 1.0, u ? 0x7a8088 : 0x9a5a3a, { mat: "std:metal" }); }
    } else if (q.fx === "pair") {
      stk(F.X(-17, 3), F.Z(-17, 3), 3.4, 52); stk(F.X(18, -4), F.Z(18, -4), 3, 44);
    }
  }
  // 사일로 · 굴뚝 · 컨테이너 더미
  let n = 0;
  for (let i = 0; i < 500 && n < 14; i++) {
    const x = (R(i + 1) - 0.5) * 300, z = (R(i + 60) - 0.5) * 300;
    if (Math.abs(z) < 40 || Math.hypot(x, z) > 190 || placed.some(([px, pz, pr]) => Math.hypot(px - x, pz - z) < pr + 24)) continue;
    if (i % 2) silo(x, z); else stk(x, z, 3 + R(i) * 1.5, 34 + R(i + 9) * 24); n++;
  }
  for (let i = 0; i < 90; i++) {
    const x = (R(i * 3 + 5) - 0.5) * 320, z = (R(i * 3 + 9) - 0.5) * 320;
    if (Math.abs(z) < 28 || Math.hypot(x, z) > 200 || !near(x, z, 16)) continue;
    w.container(x, H(x, z) + 1.3 + (i % 3 === 0 ? 2.6 : 0), z, (i * 47) % 180, [0xb5452f, 0x3a6a8a, 0x8a8a40, 0x6a5a4a][i % 4]);
  }
  for (let i = 0; i < 100; i++) { const x = (R(i * 7 + 3) - 0.5) * 340, z = (R(i * 7 + 8) - 0.5) * 340; if (near(x, z, 16) && H(x, z) > 0) w.rock(x, z, 0.8 + R(i) * 2, 0x6a6a66); }
  for (let i = 0; i < 26; i++) { const a = i / 26 * 6.28 + 0.1, d = 238 + R(i) * 30, x = d * Math.cos(a), z = d * Math.sin(a); tower(w, x, H(x, z) - 2, z, 22 + R(i + 5) * 14, 22 + R(i + 9) * 14, 50 + R(i + 3) * 70, 0x8a8f98, { rim: 0xffd9a0 }); }
  for (const t of TRACKS) {
    const [x, y, z] = t.start.pos;
    if (y - H(x, z) > 1) w.cyl(x, H(x, z) - 1, z, 5.5, y - H(x, z) + 0.7, 0x6a6a66, { mat: "std:concrete", tile: 4 });   // 운하 위 출발대는 기둥 위에
    w.cyl(x, y - 0.3, z, 7, 0.4, 0x25272c, { mat: "std:panel", tile: 4, col: false });
    glow(w, x, y + 0.12, z, 11, 0.06, 0.5, 0xffc060, { ry: t.start.yaw }); glow(w, x, y + 0.12, z, 0.5, 0.06, 11, 0xffc060, { ry: t.start.yaw });
  }
}

export default {
  id: "race_industrial", real: "urban",
  name: "폐공단", desc: "운하가 가로지르는 낡은 공단. 다리 밑, 지붕 뚫린 격납고, 굴뚝과 사일로, 배관 선반 사이로 좁게 꿴다",
  size: SIZE, ceiling: 180, seed: 8306,
  env: {
    sky: { top: 0x6a86a8, horizon: 0xe0c8a8, bottom: 0xa89a88 }, sunDir: [-0.5, 0.3, -0.6], sunColor: 0xffd8a8, sun: 2.5, sunDisc: 3,
    horizonGlow: 0xc8946a, hemi: 0.85, hemiSky: 0xb8c4d8, hemiGround: 0x6a6258, cloud: 0.55, cloudLit: 0xffe0b8, cloudDark: 0x7a7a88,
    fog: { color: 0xc4b8a8, near: 240, far: 1700 }, exposure: 1.02, glow: 1.8, bloom: { strength: 0.3, radius: 0.5, threshold: 0.92 },
  },
  spawn: TRACKS[0].start,
  thumb: { pos: [-150, 90, -140], look: [20, 10, 0] },
  build,
  nameOnly: true,
  tracks: TRACKS, tracking: [],
};
