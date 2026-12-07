// 미로찾기 전용 맵: 단계마다 하나 (id "maze1" ~ "maze12"). 여러 층이 쌓인 미로 + 층 사이 수직 통로(바닥 구멍) + 맨 위층 북동쪽 바깥의 출구 방
//  · 벽은 한 줄로 이어진 구간끼리 묶어 상자 하나로 (w.box → 재질별 한 덩어리로 합쳐진다: 그리기 호출·삼각형 적음)
//  · 층 사이 바닥은 구멍 칸을 뺀 나머지를 큰 직사각형 몇 개로 묶어 깔고, 구멍 칸에는 테두리 턱만 둔다
//  · 벽 발광 띠(아래·위 두 줄)와 벽 색조 = 층 색 (mazelevels.js LAYER_C) — 지금 몇 층인지 알아보는 표지 (늘 같은 밝기)
//  · 수직 통로 테두리: 아래에서 보면 위층 색, 위에서 보면 이 층 색. 천장 구멍 아래에는 위층 색 빛기둥·바닥 빛 — 어느 층으로 이어지는지 보인다
//  · 출구 문 자리는 비워 둔다 (문은 modes/maze.js 가 만들고 연다)
import { MAPS } from "../maps/index.js";
import * as THREE from "../../vendor/three.module.min.js";
import { MAZE_N, CELL, WALL_T, WALL_H, SLAB, LH, HOLE, LAYER_C, UP, mazeOf } from "./mazelevels.js";

const WALLC = 0x46527e, WALLC2 = 0x525e8c, FLOOR = 0x2a3440, SLABC = 0x262e46, ROOF = 0x1a2036, MARK = 0x38436a;
const GREEN = 0x35ff7a;

function build(w, n) {
  const M = mazeOf(n), { open, A } = M, W = M.w, H = M.h, L = M.L, C = CELL, T = WALL_T, hh = WALL_H;
  const x0 = -W * C / 2, z0 = -H * C / 2, x1 = -x0, z1 = -z0;
  w.ground(FLOOR, "panel", 6, { vary: 0.04, bounds: [x0 - C, x1 + C, z0 - C * 2, z1 + C] });
  const _c = new THREE.Color(), _z = new THREE.Color();
  // 가로 벽은 두께 T, 세로 벽은 조금 얇고 짧게 — 모서리에서 두 벽의 면이 같은 평면에 겹치지 않는다 (겹친 면이 어른거리는 것 방지)
  const P = { mat: "std:panel", tile: 4, ao: false }, G = { mat: "glow", col: false }, PT = { mat: "paint", col: false, ao: false }, TV = T - 0.08, EV = T / 2 - 0.04;
  let q = 0;
  for (let k = 0; k < L; k++) {
    const by = k * LH, lc = LAYER_C[k], o = k * A, top = k === L - 1;
    const wc = () => _c.set(q++ % 2 ? WALLC2 : WALLC).lerp(_z.set(lc), 0.2).getHex();   // 벽 색에 층 색을 섞는다
    const wallH = (ax, bx, z) => {
      const cx = (ax + bx) / 2, lx = bx - ax + T;
      w.box(cx, by, z, lx, hh, T, wc(), P);
      w.box(cx, by + 0.9, z, lx + 0.12, 0.22, T + 0.12, lc, G);
      w.box(cx, by + hh - 1.3, z, lx + 0.12, 0.16, T + 0.12, lc, G);
    };
    const wallV = (x, az, bz) => {
      const cz = (az + bz) / 2, lz = bz - az + EV * 2;
      w.box(x, by, cz, TV, hh, lz, wc(), P);
      w.box(x, by + 0.91, cz, TV + 0.12, 0.2, lz + 0.12, lc, G);
      w.box(x, by + hh - 1.29, cz, TV + 0.12, 0.14, lz + 0.12, lc, G);
    };
    // 가로 벽(동서로 뻗음): 줄 j = 0..H. 칸 (i, j) 의 북쪽 벽 = 줄 j. 맨 위층 북동쪽 끝 칸의 북쪽은 문 자리라 비운다
    for (let j = 0; j <= H; j++) {
      let s = -1;
      for (let i = 0; i <= W; i++) {
        const solid = i < W && (j === 0 ? !(top && i === W - 1) : j === H ? true : !(open[o + j * W + i] & 1));
        if (solid && s < 0) s = i;
        if (!solid && s >= 0) { wallH(x0 + s * C, x0 + i * C, z0 + j * C); s = -1; }
      }
    }
    // 세로 벽(남북으로 뻗음): 줄 i = 0..W. 칸 (i, j) 의 서쪽 벽 = 줄 i
    for (let i = 1; i < W; i++) {
      let s = -1;
      for (let j = 0; j <= H; j++) {
        const solid = j < H && !(open[o + j * W + i] & 8);
        if (solid && s < 0) s = j;
        if (!solid && s >= 0) { wallV(x0 + i * C, z0 + s * C, z0 + j * C); s = -1; }
      }
    }
    wallV(x0, z0, z1);
    wallV(x1, top ? z0 - C : z0, z1);            // 맨 위층 동쪽 바깥벽은 출구 방까지 한 번에
    if (top) {   // 출구 방: 문 너머 한 칸 (초록)
      const ex = x1 - C / 2, ez = z0 - C / 2;
      wallV(x1 - C, z0 - C, z0);
      wallH(x1 - C, x1, z0 - C);
      w.box(ex, by - SLAB, ez, C + T, SLAB, C, SLABC, P);
      w.box(ex, by + 0.04, ez, C - T - 1, 0.05, C - T - 1, 0x1c5a38, PT);
      w.box(ex, by + 1.5, z0 - C + T / 2 + 0.06, C - T - 2, hh - 3, 0.1, GREEN, G);
      w.pool(ex, by + 0.1, ez, C * 0.8, GREEN, 0.35);
    }
    // 칸 가운데 표시(층 색을 섞은 옅은 네모: 길 읽기) — 바닥 구멍 칸은 뺀다. 천장 구멍 아래 바닥에는 위층 색 빛
    const mk = _c.set(MARK).lerp(_z.set(lc), 0.3).getHex();
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const b = open[o + j * W + i];
      if (k > 0 && open[o - A + j * W + i] & UP) { if (b & UP) w.shaft(M.x(i), by + hh + SLAB, M.z(j), 0, HOLE * 0.95, hh + SLAB - 0.1, LAYER_C[k + 1], 0.11); continue; }
      w.box(M.x(i), by + 0.03, M.z(j), 1.4, 0.04, 1.4, mk, PT);
      if (b & UP) { w.pool(M.x(i), by + 0.06, M.z(j), HOLE * 1.5, LAYER_C[k + 1], 0.3); w.shaft(M.x(i), by + hh + SLAB, M.z(j), 0, HOLE * 0.95, hh + SLAB - 0.1, LAYER_C[k + 1], 0.11); }   // 멀리서도 보이는 옅은 빛기둥 (늘 같은 밝기)
    }
    if (top) { w.box(0, by + hh, -C / 2, W * C + T, SLAB, (H + 1) * C + T, ROOF, { mat: "std:panel", tile: 6, ao: false }); continue; }   // 지붕
    // 층 k 와 k+1 사이 바닥: 구멍 없는 칸을 큰 직사각형으로 묶는다 (같은 줄에서 이어진 칸 → 아래 줄로 같은 폭이면 늘린다)
    const sy = by + hh, hole = (i, j) => !!(open[o + j * W + i] & UP), used = new Uint8Array(A);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      if (used[j * W + i] || hole(i, j)) continue;
      let i1 = i; while (i1 + 1 < W && !hole(i1 + 1, j) && !used[j * W + i1 + 1]) i1++;
      let j1 = j;
      grow: while (j1 + 1 < H) { for (let a = i; a <= i1; a++) if (hole(a, j1 + 1) || used[(j1 + 1) * W + a]) break grow; j1++; }
      for (let b = j; b <= j1; b++) for (let a = i; a <= i1; a++) used[b * W + a] = 1;
      w.box(x0 + (i + i1 + 1) * C / 2, sy, z0 + (j + j1 + 1) * C / 2, (i1 - i + 1) * C, SLAB, (j1 - j + 1) * C, SLABC, { mat: "std:panel", tile: 6, ao: false });
    }
    // 구멍 칸: 테두리 턱 넷(충돌 있음) + 테두리 발광 띠 (아래쪽 띠 = 위층 색, 위쪽 띠 = 이 층 색)
    const rim = C / 2 - HOLE, g = 0.2, up = LAYER_C[k + 1];
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      if (!hole(i, j)) continue;
      const cx = M.x(i), cz = M.z(j);
      for (const s of [-1, 1]) {
        w.box(cx, sy, cz + s * (HOLE + rim / 2), C, SLAB, rim, SLABC, P);
        w.box(cx + s * (HOLE + rim / 2), sy, cz, rim, SLAB, HOLE * 2, SLABC, P);
        for (const [y, hgt, col] of [[sy - 0.08, 0.3, up], [sy + SLAB - 0.22, 0.3, lc]]) {   // 가는 띠 둘 (통로 안에서 화면을 크게 덮지 않게)
          w.box(cx, y, cz + s * (HOLE - g / 2 + 0.02), HOLE * 2 + 0.04, hgt, g, col, G);
          w.box(cx + s * (HOLE - g / 2 + 0.02), y, cz, g, hgt, HOLE * 2 - g * 2, col, G);
        }
      }
    }
  }
}

const def = (n) => {
  const M = mazeOf(n), half = Math.max(M.w, M.h + 2) * CELL / 2 + 8, s = [M.cx(M.start), 2, M.cz(M.start)];
  return {
    id: `maze${n}`, name: `미로 ${n}`, desc: "", size: half, ceiling: M.L * LH, indoor: true, seed: 6100 + n,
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
