// 레이싱 전용 맵: 에일 빛의 바다 — 해 질 녘 푸르게 빛나는 바다 둘레에 거대 버섯 숲이 둘러선 에일 행성의 호수 분지
//  · 코스 1 '빛의 바다': 빛나는 바다 위를 낮게 스치며 섬과 뿌리 아치를 지나고, 북쪽 언덕을 넘는 시원한 풍경 코스
//  · 코스 2 '포자 숲': 바깥 숲을 한 바퀴 — 거대 버섯 기둥 사이를 꿰고, 속 빈 뿌리 굴 둘과 큰 아치를 지나는 코스
//  · 모든 빛은 멈춰 있다 (깜빡임 없음)
import { modelHigh } from "../modeltier.js";
import { fbm, sm, mix, frame, glow, course, corridor, stack, rockArch, DEG } from "./racekit.js";

export const SIZE = 280;
const SEA = -2.5;
const ISL = [{ x: 22, z: -42, r: 22, h: 15 }, { x: -52, z: 30, r: 19, h: 11 }, { x: 50, z: 56, r: 17, h: 13 }, { x: -20, z: 78, r: 14, h: 9 }];
const HILL = { x: 0, z: -138, r: 34, h: 34 };
export function H(x, z) {
  const R = Math.hypot(x, z);
  let h = -5 + 24 * sm(92, 134, R) + (fbm(x * 0.025, z * 0.025, 3) - 0.35) * 26 * sm(118, 190, R) + 48 * sm(205, 262, R);
  h += 1.5 * (fbm(x * 0.07, z * 0.07, 2) - 0.5) * (1 - sm(100, 130, R));
  for (const s of ISL) { const d = Math.hypot(x - s.x, z - s.z); h = Math.max(h, SEA - 1 + (s.h + 1) * Math.pow(1 - sm(0, s.r, d), 1.3)); }
  const d = Math.hypot(x - HILL.x, z - HILL.z); h += HILL.h * Math.pow(1 - sm(0, HILL.r, d), 1.3);
  return h;
}
const Hm = (x, z, r = 12) => { let m = H(x, z); for (let k = 0; k < 8; k++) m = Math.max(m, H(x + r * Math.cos(k * 0.785), z + r * Math.sin(k * 0.785))); return m; };

function sea() {
  const P = [], N = 22;
  for (let i = 0; i < N; i++) {
    const th = 0.3 + (i / N) * 2 * Math.PI, north = Math.sin(th) < -0.9;
    const flat = [3, 8, 13, 18].some((a) => Math.abs(i - a) <= 1), R = north ? 128 : 82 + (flat ? 0 : 14 * Math.sin(i * 1.3)), x = R * Math.cos(th), z = R * Math.sin(th);
    P.push({ p: [x, Math.max(Hm(x, z, 12) + 9 + 2 * Math.sin(i), 8 + 2 * Math.sin(i)), z], fx: i % 5 === 3 ? "arch" : undefined });
  }
  return P;
}
function forest() {
  const P = [], N = 26;
  for (let i = 0; i < N; i++) {
    const tb = [0, 6, 12, 18].some((a) => Math.abs(i - a) <= 1), th = (i / N) * 2 * Math.PI, R = 186 + (tb ? 0 : 8 * Math.sin(i * 1.7)), x = R * Math.cos(th), z = R * Math.sin(th);
    const tube = [6, 18].some((a) => Math.abs(i - a) <= 1);
    P.push({ p: [x, i === 6 || i === 18 ? H(x, z) + 5.8 : tube ? Hm(x, z, 18) + 5.5 : Hm(x, z, 18) + 8, z], fx: i === 6 || i === 18 ? "tube" : i === 0 || i === 12 ? "arch" : i % 2 ? "pair" : undefined });
  }
  return P;
}
const V1 = sea(), V2 = forest();
const startOf = (p0, p1, back = 24) => {
  p0 = p0.p || p0; p1 = p1.p || p1;
  const dx = p1[0] - p0[0], dz = p1[2] - p0[2], l = Math.hypot(dx, dz), x = p0[0] - (dx / l) * back, z = p0[2] - (dz / l) * back;
  return { pos: [x, Math.max(H(x, z), SEA + 3) + 0.3, z], yaw: Math.atan2(-dx, -dz) / DEG };
};
export const TRACKS = [
  course({ id: "lightsea", name: "빛의 바다", level: 1, laps: 2, desc: "푸르게 빛나는 바다 위를 낮게 스치며 섬과 뿌리 아치를 지나고, 북쪽 언덕을 넘어 돌아오는 풍경 코스" }, V1, { start: startOf(V1[0], V1[1]) }),
  course({ id: "spore", name: "포자 숲", level: 3, laps: 2, desc: "거대 버섯 기둥 사이를 꿰고 속 빈 뿌리 굴을 지나 숲을 한 바퀴 도는 코스" }, V2, { start: startOf(V2[0], V2[1]) }),
];
const FX = TRACKS.flatMap((t) => t.gates.filter((g) => g.fx));
const CAPS = [0x7a3ab0, 0x2a9aa8, 0xc0509a, 0x5a60d0], ROOT = 0x4a3a66, TEAL = 0x5af0e0;

function build(w) {
  const near = corridor(TRACKS);
  const R = (n) => fbm(n * 7.7, n * 3.1, 2);
  w.terrain(H, (x, y, z, slope) => {
    if (y < SEA + 1.2) return 0x2a6a76;
    if (slope > 0.6) return 0x5a4a78;
    return fbm(x * 0.04, z * 0.04, 3) > 0.52 ? 0x4f9288 : 0x6a66a8;
  }, { seg: modelHigh() ? 250 : 190, flat: "dirt", flatTint: "0.8, 0.85, 0.95", rockTint: "0.7, 0.65, 0.85", rockLo: 0.45, rockHi: 0.68 });
  w.water(SEA, 0x1a8aa0);
  // 발광 바다: 바다 위 얇은 빛 면 (늘 같은 밝기)
  w.cyl(0, SEA + 0.15, 0, 118, 0.1, 0x1a98b0, { mat: "glow", col: false, ao: false });
  w.pool(0, SEA + 0.3, 0, 130, 0x2ac8d8, 0.3);

  const placed = [];
  const shroom = (x, z, hs, cr, ci) => {
    if (!near(x, z, cr * 0.5 + 7)) return;
    const g = H(x, z); if (g < SEA + 0.5) return;
    const c = CAPS[ci % CAPS.length];
    w.cyl(x, g - 1, z, 2.4 * hs / 20 + 0.8, hs + 1, 0xd8c8e8, { mat: "std:rock", rt: 1.5, tile: 6 });
    w.blob(x, g + hs, z, cr, cr * 0.42, cr, c, { mat: "std:rock", grad: [0.6, 1.1] });
    glow(w, x, g + hs - cr * 0.1, z, cr * 1.5, 0.25, cr * 1.5, c);
    w.pool(x, g, z, cr * 0.9, c, 0.3); placed.push([x, z, cr]);
  };
  for (const q of FX) {
    const [x, y, z] = q.p, F = frame(x, z, q.yaw), g0 = H(x, z);
    if (q.fx === "arch") {
      rockArch(w, x, g0, z, q.yaw, 24, Math.max(10, y - g0 + 15), 8, 14, ROOT);
      glow(w, F.X(-16, 0), g0 + 2, F.Z(-16, 0), 0.5, 3, 12, TEAL, { ry: q.yaw }); glow(w, F.X(16, 0), g0 + 2, F.Z(16, 0), 0.5, 3, 12, TEAL, { ry: q.yaw });
    } else if (q.fx === "tube") {
      for (let k = -1; k <= 1; k++) rockArch(w, F.X(0, k * 10), g0 - 0.5, F.Z(0, k * 10), q.yaw, 17, 14, 5.5, 11, ROOT);
      w.blob(x, g0 + 19, z, 20, 5.5, 20, ROOT, { mat: "std:rock", ry: q.yaw, k: 1, grad: [0.55, 1.1] });
      glow(w, F.X(0, -15.5), g0 + 5.2, F.Z(0, -15.5), 9, 0.3, 0.3, TEAL, { ry: q.yaw }); glow(w, F.X(0, 15.5), g0 + 5.2, F.Z(0, 15.5), 9, 0.3, 0.3, TEAL, { ry: q.yaw });
      w.pool(x, g0 + 0.3, z, 14, TEAL, 0.35);
    } else if (q.fx === "pair") {
      shroom(F.X(-17, 2), F.Z(-17, 2), 22, 11, Math.round(x + z)); shroom(F.X(17, -2), F.Z(17, -2), 26, 13, Math.round(x - z) + 1);
    }
  }
  // 숲: 거대 버섯 (바깥 고리) · 섬의 작은 버섯 · 바위
  let n = 0;
  for (let i = 0; i < 900 && n < 70; i++) {
    const a = R(i + 1) * 6.28, d = 150 + R(i + 40) * 80, x = d * Math.cos(a), z = d * Math.sin(a), cr = 7 + R(i) * 8;
    if (!near(x, z, cr + 14) || placed.some(([px, pz, pr]) => Math.hypot(px - x, pz - z) < pr + cr + 8)) continue;
    shroom(x, z, 14 + R(i + 9) * 22, cr, i); n++;
  }
  for (const s of ISL) for (let k = 0; k < 4; k++) { const a = k * 1.7 + s.x, x = s.x + Math.cos(a) * s.r * 0.35, z = s.z + Math.sin(a) * s.r * 0.35; if (near(x, z, 12)) shroom(x, z, 5 + k, 3 + k * 0.5, k + 1); }
  for (let i = 0; i < 300; i++) { const a = R(i * 3 + 5) * 6.28, d = 100 + R(i * 3 + 9) * 150, x = d * Math.cos(a), z = d * Math.sin(a); if (near(x, z, 18) && H(x, z) > SEA + 0.5) w.rock(x, z, 1 + R(i) * 2.5, i % 3 ? 0x5a5078 : 0x3a6a70); }
  for (const t of TRACKS) {
    const [x, y, z] = t.start.pos;
    w.cyl(x, y - 0.3, z, 7, 0.4, 0x2a2a44, { mat: "std:panel", tile: 4, col: false });
    glow(w, x, y + 0.12, z, 11, 0.06, 0.5, TEAL, { ry: t.start.yaw }); glow(w, x, y + 0.12, z, 0.5, 0.06, 11, TEAL, { ry: t.start.yaw });
  }
}

export default {
  id: "race_alien", real: "alien",
  name: "에일 빛의 바다", desc: "해 질 녘 푸르게 빛나는 바다와 둘러선 거대 버섯 숲. 섬과 뿌리 아치, 속 빈 뿌리 굴",
  size: SIZE, ceiling: 200, seed: 8305,
  env: {
    sky: { top: 0x2a2a78, horizon: 0xc890d0, bottom: 0x2a2048 }, sunDir: [-0.55, 0.22, -0.45], sunColor: 0xffa0d0, sun: 2.0, sunDisc: 3,
    horizonGlow: 0x8a3a9a, hemi: 1.0, hemiSky: 0xb0a0e8, hemiGround: 0x5a5a90, cloud: 0.5, cloudLit: 0xff9ad0, cloudDark: 0x3a2a66,
    fog: { color: 0x5a3a78, near: 260, far: 1900 }, exposure: 1.12, glow: 2.2, bloom: { strength: 0.45, radius: 0.55, threshold: 0.88 },
  },
  spawn: TRACKS[0].start,
  thumb: { pos: [-200, 110, -120], look: [0, 10, 0] },
  build,
  nameOnly: true,
  tracks: TRACKS, tracking: [],
};
