// 레이싱 전용 맵: 절벽 해안 — 아침 햇살을 받은 높은 해안 절벽과 푸른 바다
//  · 서쪽은 높이 60 m 의 풀밭 고원, 동쪽은 바다. 해안선은 굽이치고, 바다에는 바위 기둥과 자연 아치, 북동쪽에 등대섬
//  · 고원을 가르는 좁은 협곡(바다에서 안쪽으로 파고든 후미)에 현수교. 협곡 속을 날아 다리 밑을 지나고, 탑 사이로 다리 위를 달려 내리꽂는다
//  · 코스 둘레(corridor)에는 나무·바위를 두지 않고, 구조물은 코스 게이트 위치에 맞춰 세웠다
import { modelHigh } from "../modeltier.js";
import { fbm, sm, mix, frame, glow, course, corridor, stack, rockArch, beam, wire, cableSpan, DEG } from "./racekit.js";

export const SIZE = 280;
const PLATEAU = 58, SEA_FLOOR = -8;
// 해안선 x 좌표(z 에 따라 굽이침): 이보다 작은 x 가 땅
export const CL = (z) => -34 + 20 * Math.sin(z * 0.014 + 0.6) + 9 * Math.sin(z * 0.037 + 2.0) + 12 * (fbm(z * 0.045 + 4, 1.7, 2) - 0.5) + 5 * Math.sin(z * 0.11);
const GORGE = { z: 84, hw: 22, wall: 34, x0: -215, x1: -190 };   // 협곡(후미): 중심 z, 바닥 반폭, 벽 끝 반폭, 안쪽 끝(서쪽)
const ISLE = { x: 150, z: 90, r: 38, top: 46 };                   // 등대섬

export function H(x, z) {
  const d = x - CL(z);
  const land = sm(3, -9, d);
  const plat = PLATEAU + 9 * fbm(x * 0.012 + 3, z * 0.012 + 7, 3) + Math.max(0, -d - 90) * 0.09;
  let h = mix(SEA_FLOOR, plat, land);
  // 협곡: 바다 쪽에서 안쪽(서쪽)으로 뻗은 좁은 후미 — 바닥은 물속, 벽은 가파르게
  const g = (1 - sm(GORGE.hw, GORGE.wall, Math.abs(z - GORGE.z))) * sm(GORGE.x0, GORGE.x1, x);
  h = mix(h, SEA_FLOOR + 1.5 * fbm(x * 0.05, z * 0.05, 2), g);
  // 등대섬
  const di = Math.hypot(x - ISLE.x, z - ISLE.z), isl = 1 - sm(ISLE.r * 0.35, ISLE.r * 1.05, di);
  if (isl > 0) h = Math.max(h, mix(SEA_FLOOR, ISLE.top + 3 * fbm(x * 0.08, z * 0.08, 2), isl ** 0.7));
  // 바다 밑은 바깥으로 갈수록 조금 깊어진다
  if (h < 0) h -= Math.max(0, d) * 0.01;
  return h;
}

const BR = { x: -48, z0: 48, z1: 120, y: 66, tower: 38 };   // 현수교: 갑판은 z 방향, 높이 y, 탑 높이(갑판 위)

// 게이트: C = 해안선 기준이 아닌 절대 좌표 [x, y, z]
const T = (x, up, z) => [x, H(x, z) + up, z];
const A_PTS = [
  { p: T(-112, 8, -205), t: "ring" }, T(-102, 9, -160), T(-118, 12, -112), T(-92, 9, -68), T(-62, 8, -30), T(-30, 6, 8),
  [14, 52, 22], [52, 32, 4], { p: [92, 14, -14], t: "ring", r: 2.2, fx: "arch" },
  [140, 11, -34], { p: [196, 12, -44], fx: "stack" }, [226, 14, -100], [200, 14, -156], { p: [150, 14, -178], fx: "stack" }, [96, 14, -168], [40, 14, -150],
  [-10, 20, -140], [-30, 38, -165], [-38, 56, -192], [-62, 70, -220],
];
const B_PTS = [
  { p: [-48, 72, 60], t: "square", w: 4.4, h: 3.8, fx: "tower" }, [-48, 71, 85], { p: [-48, 74, 112], t: "square", w: 4.4, h: 3.8 },
  [-6, 70, 140], [36, 40, 160], [90, 24, 170], { p: [150, 20, 172], fx: "stack" }, [208, 28, 140], { p: [224, 40, 90], fx: "stack" }, [206, 48, 40],
  [160, 58, 22], [112, 44, 40], [64, 28, 62], [24, 18, 76], [-6, 18, 84], { p: [-48, 26, 84], t: "square", w: 5.4, h: 4.6 }, [-92, 28, 84], [-136, 32, 84],
  [-172, 52, 84], [-192, 78, 74], [-160, 88, 50], [-122, 82, 36], [-88, 78, 26], [-52, 75, 30],
];
const A_START = { pos: [-112, H(-112, -205) + 0.3, -240], yaw: 0 };
const B_START = { pos: [-96, H(-96, 10) + 0.3, 10], yaw: Math.atan2(-48, -50) / DEG };   // 첫 게이트(북쪽 탑)를 바라본다

export const TRACKS = [
  course({ id: "coast", name: "해안 절벽 순환", level: 2, laps: 2, desc: "고원 위를 달려 절벽 끝에서 바다로 뛰어내리고, 바위 아치를 지나 절벽을 타고 다시 오르는 코스" }, A_PTS, { start: A_START }),
  course({ id: "bridge", name: "협곡 현수교", level: 3, laps: 2, desc: "다리 탑 사이로 갑판 위를 달려 내리꽂고, 등대섬을 돈 뒤 협곡 속 다리 밑을 지나 절벽 위로 솟구치는 코스" }, B_PTS, { start: B_START }),
];
const FX = TRACKS.flatMap((t) => t.gates.filter((g) => g.fx));

function build(w) {
  const near = corridor(TRACKS);
  // ── 지형 ──
  const c0 = [0x6f9c4c, 0x86a85a], rock = [0xa89a86, 0x8a7d6c];
  w.terrain(H, (x, y, z, slope) => {
    if (slope > 0.3 || y < -1) return y < 1.5 ? 0x7a7468 : (fbm(x * 0.08, y * 0.12 + z * 0.08, 2) > 0.5 ? rock[0] : rock[1]);
    if (y < 3) return 0xd2c7a2;
    return fbm(x * 0.02 + 9, z * 0.02, 3) > 0.52 ? c0[0] : c0[1];
  }, { seg: modelHigh() ? 250 : 190, flat: "grass", flatTint: "1.0, 1.05, 0.9", rockTint: "1.05, 0.95, 0.85", rockLo: 0.28, rockHi: 0.5 });
  w.water(0, 0x1f7aa6);

  // ── 협곡 위 현수교 (갑판은 z 방향) ──
  const bx = BR.x, dz0 = BR.z0, dz1 = BR.z1, dy = BR.y, th = BR.tower;
  beam(w, [bx, dy + 0.4, dz0 - 12], [bx, dy + 0.4, dz1 + 12], 11, 1.1, 0x59606c);
  glow(w, bx - 5.6, dy + 0.9, (dz0 + dz1) / 2, 0.2, 0.2, dz1 - dz0 + 24, 0xffe2a8);
  glow(w, bx + 5.6, dy + 0.9, (dz0 + dz1) / 2, 0.2, 0.2, dz1 - dz0 + 24, 0xffe2a8);
  for (const tz of [dz0 + 4, dz1 - 4]) {   // 탑: 양쪽 다리 + 가로대 두 개 (사이로 길이 지난다)
    for (const s of [-1, 1]) w.box(bx + s * 8.5, dy - 36, tz, 2.6, th + 36, 2.6, 0xc84a3a, { mat: "std:metal" });
    w.box(bx, dy + th - 3, tz, 19.6, 2.4, 2.4, 0xc84a3a, { mat: "std:metal" });
    w.box(bx, dy + th * 0.55, tz, 19.6, 1.6, 2, 0xc84a3a, { mat: "std:metal" });
    glow(w, bx, dy + th + 0.6, tz, 3, 1.2, 3, 0xff6a50);
  }
  for (const s of [-1, 1]) {   // 주 케이블 + 드리운 선 (중앙 처짐, 양끝은 땅으로)
    const A = [bx + s * 8.5, dy + th - 2, dz0 + 4], B = [bx + s * 8.5, dy + th - 2, dz1 - 4];
    cableSpan(w, A, B, 30, dy, 22, 0.42, 0xdadfe6);
    wire(w, A, [bx + s * 8.5, dy + 1, dz0 - 22], 0.4, 0xdadfe6); wire(w, B, [bx + s * 8.5, dy + 1, dz1 + 22], 0.4, 0xdadfe6);
  }

  // ── 등대 ──
  const lx = -66, lz = -104, ly = H(lx, lz);
  const bands = [0xf2f0ea, 0xd23a2c, 0xf2f0ea, 0xd23a2c];
  bands.forEach((c, i) => w.cyl(lx, ly + i * 6.5, lz, 3.6 - i * 0.28, 6.6, c, { rt: 3.4 - i * 0.28, mat: "std:concrete", tile: 5 }));
  w.cyl(lx, ly + 26, lz, 3.2, 1.0, 0x2a2f38, { rt: 3.6, mat: "std:metal" });
  glow(w, lx, ly + 28, lz, 2.4, 2.2, 2.4, 0xfff0c8);
  w.cyl(lx, ly + 29.6, lz, 2.2, 1.6, 0xd23a2c, { rt: 0.4, mat: "std:metal" });
  // 등대섬에도 하나
  const ix = ISLE.x, iz = ISLE.z, iy = H(ix, iz);
  bands.forEach((c, i) => w.cyl(ix, iy + i * 5.8, iz, 3.2 - i * 0.25, 5.9, c, { rt: 3.0 - i * 0.25, mat: "std:concrete", tile: 5 }));
  w.cyl(ix, iy + 23, iz, 2.8, 0.9, 0x2a2f38, { rt: 3.2, mat: "std:metal" });
  glow(w, ix, iy + 24.8, iz, 2.2, 2.0, 2.2, 0xfff0c8);
  w.cyl(ix, iy + 26.2, iz, 2.0, 1.4, 0xd23a2c, { rt: 0.4, mat: "std:metal" });

  // ── 풍력 터빈 (고원 남쪽 길 옆, 멈춰 있다) ──
  for (const [tx, tz] of [[-134, -64], [-150, -22], [-152, -4]]) {
    const ty = H(tx, tz), hub = ty + 46;
    w.cyl(tx, ty, tz, 1.5, 46, 0xe9edf2, { rt: 0.9, mat: "std:concrete", tile: 6 });
    w.box(tx, hub - 1.2, tz - 1.2, 2.6, 2.6, 5.2, 0xe9edf2, { mat: "std:concrete", tile: 4 });
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * 360 + 20, c = Math.cos(a * DEG), s = Math.sin(a * DEG);
      w.box(tx + c * 11, hub + s * 11 - 11, tz - 2.4, 0.7, 22, 0.5, 0xf2f4f8, { rz: a - 90, mat: "paint" });   // 블레이드 (얇은 판)
    }
  }

  // ── 바다 바위 기둥 · 자연 아치 ──
  const R = (n) => fbm(n * 7.7, n * 3.1, 2);
  const placed = [];
  const put = (x, z, r, h) => { if (!near(x, z, 14)) return; const y = SEA_FLOOR - Math.max(0, x - CL(z)) * 0.01; stack(w, x, y, z, r, h - y, 0x8f8778); placed.push([x, z, r]); };
  for (const q of FX) {   // 코스 위의 장식: 게이트 옆에 바위
    const [x, y, z] = q.p, F = frame(x, z, q.yaw);   // 게이트의 가로 축(u)과 진행 축(v) 기준
    if (q.fx === "arch") {
      rockArch(w, x, 0, z, q.yaw, 26, y + 11, 9, 16, 0x938a7c);
      put(F.X(-26, 6), F.Z(-26, 6), 8, 34); put(F.X(28, -4), F.Z(28, -4), 9, 30);
    } else if (q.fx === "stack") {
      put(F.X(-19, 6), F.Z(-19, 6), 6, 30); put(F.X(21, -10), F.Z(21, -10), 5, 24);
    }
  }
  // 흩어진 바위 기둥 (경로에서 떨어진 곳에만)
  let n = 0;
  for (let i = 0; i < 400 && n < 22; i++) {
    const x = -10 + R(i + 1) * 280, z = -260 + R(i + 40) * 520;
    if (x < CL(z) + 30 || Math.hypot(x - ISLE.x, z - ISLE.z) < ISLE.r + 20 || !near(x, z, 34)) continue;
    if (placed.some(([px, pz, pr]) => Math.hypot(px - x, pz - z) < pr + 26)) continue;
    put(x, z, 4 + R(i) * 5, 14 + R(i + 9) * 26); n++;
  }

  // ── 고원: 나무·바위 (코스 둘레는 비움) ──
  const tr = (x, z) => x < CL(z) - 18 && near(x, z, 22) && !(Math.hypot(x - lx, z - lz) < 10);
  let nt = 0;
  for (let i = 0; i < 2600 && nt < 280; i++) {
    const x = -300 + R(i * 3 + 2) * 270, z = -270 + R(i * 3 + 7) * 540, dens = fbm(x * 0.016 + 5, z * 0.016, 3);
    if (dens < 0.5 || !tr(x, z)) continue;
    w.tree(x, z, 0.8 + R(i) * 0.7, dens > 0.62 ? "pine" : "round"); nt++;
  }
  for (let i = 0; i < 90; i++) { const x = -300 + R(i * 5 + 1) * 280, z = -270 + R(i * 5 + 3) * 540; if (tr(x, z)) w.rock(x, z, 0.8 + R(i + 5) * 2.2, 0x9a9488); }
  // 코스 시작 패드 (고원 위)
  for (const st of [A_START, B_START]) {
    const [x, y, z] = st.pos;
    w.cyl(x, y - 0.3, z, 7, 0.4, 0x2f3540, { mat: "std:panel", tile: 4, col: false });
    glow(w, x, y + 0.12, z, 11, 0.06, 0.5, 0xffe2a8, { ry: st.yaw }); glow(w, x, y + 0.12, z, 0.5, 0.06, 11, 0xffe2a8, { ry: st.yaw });
  }
}

export default {
  id: "race_cliff", real: "coast",
  name: "절벽 해안", desc: "아침 햇살의 높은 해안 절벽과 푸른 바다. 바위 아치와 등대섬, 협곡을 가로지르는 현수교",
  size: SIZE, ceiling: 170, seed: 8101,
  env: {
    sky: { top: 0x2a74d8, horizon: 0xf6dcc4, bottom: 0x8fc4dc }, sunDir: [0.82, 0.4, -0.3], sunColor: 0xffdcae, sun: 3.5,
    hemi: 0.52, hemiSky: 0xcfe4ff, hemiGround: 0x8a9a70, cloud: 0.5, cloudLit: 0xfff4e8, cloudDark: 0xa6bcd4,
    fog: { color: 0xd8e6f0, near: 340, far: 2400 }, exposure: 1.0, glow: 2.0,
  },
  spawn: A_START,
  thumb: { pos: [230, 70, 150], look: [-40, 40, -20] },
  build,
  nameOnly: true,
  tracks: TRACKS, tracking: [],
};
