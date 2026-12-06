// 미로찾기 전용 맵: 단계마다 하나 (id "maze1" ~ "maze12"). 지붕 덮인 한 층짜리 미로 + 북동쪽 바깥의 출구 방
//  · 벽은 한 줄로 이어진 구간끼리 묶어 상자 하나로 (w.box → 재질별 한 덩어리로 합쳐진다: 그리기 호출·삼각형 적음)
//  · 벽 아래 발광 띠 색 = 구역(북서 하늘 · 북동 보라 · 남서 호박 · 남동 분홍) — 지금 어디쯤인지 알아보는 표지 (늘 같은 밝기)
//  · 출구 문 자리는 비워 둔다 (문은 modes/maze.js 가 만들고 연다)
import { MAPS } from "../maps/index.js";
import * as THREE from "../../vendor/three.module.min.js";
import { MAZE_N, CELL, WALL_T, WALL_H, mazeOf } from "./mazelevels.js";

const WALLC = 0x46527e, WALLC2 = 0x525e8c, FLOOR = 0x2a3440, ROOF = 0x1a2036;
const ZONE = [0x3fd8ff, 0xa884ff, 0xffb84a, 0xff6ab0];
const GREEN = 0x35ff7a;

function build(w, n) {
  const M = mazeOf(n), { open } = M, W = M.w, H = M.h, C = CELL, T = WALL_T, hh = WALL_H;
  const x0 = -W * C / 2, z0 = -H * C / 2, x1 = -x0, z1 = -z0;
  w.ground(FLOOR, "panel", 6, { vary: 0.04, bounds: [x0 - C, x1 + C, z0 - C * 2, z1 + C] });
  const zc = (x, z) => ZONE[(x > 0 ? 1 : 0) + (z > 0 ? 2 : 0)];
  const _c = new THREE.Color(), _z = new THREE.Color(), wc = (x, z, k) => _c.set(k % 2 ? WALLC2 : WALLC).lerp(_z.set(zc(x, z)), 0.16).getHex();   // 벽 색에 구역 색을 조금 섞는다
  // 가로 벽은 두께 T, 세로 벽은 조금 얇고 짧게 — 모서리에서 두 벽의 면이 같은 평면에 겹치지 않는다 (겹친 면이 어른거리는 것 방지)
  const P = { mat: "std:panel", tile: 4, ao: false }, G = { mat: "glow", col: false }, TV = T - 0.08, EV = T / 2 - 0.04;
  let k = 0;
  const wallH = (ax, bx, z) => {
    const cx = (ax + bx) / 2, lx = bx - ax + T;
    w.box(cx, 0, z, lx, hh, T, wc(cx, z, k++), P);
    w.box(cx, 0.9, z, lx + 0.12, 0.22, T + 0.12, zc(cx, z), G);
  };
  const wallV = (x, az, bz) => {
    const cz = (az + bz) / 2, lz = bz - az + EV * 2;
    w.box(x, 0, cz, TV, hh, lz, wc(x, cz, k++), P);
    w.box(x, 0.91, cz, TV + 0.12, 0.2, lz + 0.12, zc(x, cz), G);
  };
  // 가로 벽(동서로 뻗음): 줄 j = 0..H. 칸 (i, j) 의 북쪽 벽 = 줄 j. 북동쪽 끝 칸의 북쪽은 문 자리라 비운다
  for (let j = 0; j <= H; j++) {
    let s = -1;
    for (let i = 0; i <= W; i++) {
      const solid = i < W && (j === 0 ? i !== W - 1 : j === H ? true : !(open[j * W + i] & 1));
      if (solid && s < 0) s = i;
      if (!solid && s >= 0) { wallH(x0 + s * C, x0 + i * C, z0 + j * C); s = -1; }
    }
  }
  // 세로 벽(남북으로 뻗음): 줄 i = 0..W. 칸 (i, j) 의 서쪽 벽 = 줄 i
  for (let i = 1; i < W; i++) {
    let s = -1;
    for (let j = 0; j <= H; j++) {
      const solid = j < H && !(open[j * W + i] & 8);
      if (solid && s < 0) s = j;
      if (!solid && s >= 0) { wallV(x0 + i * C, z0 + s * C, z0 + j * C); s = -1; }
    }
  }
  wallV(x0, z0, z1);
  wallV(x1, z0 - C, z1);            // 동쪽 바깥벽은 출구 방까지 한 번에
  // 출구 방: 문 너머 한 칸 (초록)
  const ex = x1 - C / 2, ez = z0 - C / 2;
  wallV(x1 - C, z0 - C, z0);
  wallH(x1 - C, x1, z0 - C);
  w.box(ex, 0.04, ez, C - T - 1, 0.05, C - T - 1, 0x1c5a38, { mat: "paint", col: false, ao: false });
  w.box(ex, 1.5, z0 - C + T / 2 + 0.06, C - T - 2, hh - 3, 0.1, GREEN, { mat: "glow", col: false });
  w.pool(ex, 0.1, ez, C * 0.8, GREEN, 0.35);
  // 지붕
  w.box(0, hh, -C / 2, W * C + T, 1, (H + 1) * C + T, ROOF, { mat: "std:panel", tile: 6, ao: false });
  // 바닥 가운데 선: 칸 중심을 잇는 옅은 선 (길 읽기)
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) w.box(M.x(i), 0.03, M.z(j), 1.4, 0.04, 1.4, 0x38436a, { mat: "paint", col: false, ao: false });
}

const def = (n) => {
  const M = mazeOf(n), half = Math.max(M.w, M.h + 2) * CELL / 2 + 8, s = [M.cx(M.start), 2, M.cz(M.start)];
  return {
    id: `maze${n}`, name: `미로 ${n}`, desc: "", size: half, ceiling: WALL_H, indoor: true, seed: 6100 + n,
    env: {
      night: true, noStars: true, noWind: true, cloud: 0, noShadow: true, sky: { top: 0x10162c, horizon: 0x1c2444, bottom: 0x0a0e1c }, sunDir: [0.25, 1, 0.18], sunColor: 0xd6e0ff, sun: 2.2, sunDisc: 0,
      hemi: 2.5, hemiSky: 0xaab6ff, hemiGround: 0x50548c, fog: { color: 0x101630, near: 50, far: 260 }, envIntensity: 0.7,
      glow: 1.4, bloom: { strength: 0.36, radius: 0.5, threshold: 0.95 }, exposure: 1.45,
    },
    spawn: { pos: s, yaw: 0 }, thumb: { pos: [0, WALL_H - 1, 0], look: [10, 2, -10] },
    build: (w) => build(w, n), tracks: [], tracking: [],
  };
};
for (let n = 1; n <= MAZE_N; n++) MAPS[`maze${n}`] = def(n);
