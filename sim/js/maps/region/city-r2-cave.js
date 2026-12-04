// 네온 시티 지하(city_r2) 공용: 2m 격자 위의 "빈 공간" 지도로 지하 방·터널을 짓는다
//  · room() 으로 직사각형 방을 겹쳐 놓으면 합쳐진다(천장은 높은 쪽, 바닥·테마는 나중에 놓은 쪽)
//  · build() 가 격자를 모아(같은 값끼리 큰 직사각형으로) 바닥·천장 판·암반(벽)·벽 마감판을 짓는다
//  · 충돌: 바닥은 지형 높이 함수, 암반·천장 판은 덮는 칸에만 넣는 정확한 상자 (큰 상자가 충돌 격자를 넓게 차지하지 않게)
//  · 벽 마감판 목록(runs)을 남겨 방마다 조명·띠를 붙일 수 있게 한다
//  · 지상 광장(surf: [x0, x1, z0, z1]): 그 안의 암반·천장 판 충돌체는 윗면이 TOP 에서 끝난다(광장 바닥 = TOP). 천장이 TOP 인 칸은 하늘로 뚫린 수직구(판 없음)
import * as THREE from "../../../vendor/three.module.min.js";

export const CS = 2;           // 격자 칸 크기(m)
export const HALF = 220;       // 격자 범위 ±220
export const TOP = 86;         // 암반·천장 판 윗면 (환기 수직구 꼭대기보다 높게)
export const BOT = -14;        // 바닥 상자 밑면
const N = (HALF * 2) / CS;

// 축 정렬 상자 충돌체를 덮는 칸에만 넣는다 (addBox 는 대각 반지름으로 넓게 넣는다)
const _qI = new THREE.Quaternion();
export function solid(w, x0, x1, y0, y1, z0, z1, tag) {
  const c = new THREE.Vector3((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), h = new THREE.Vector3((x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2);
  if (typeof w.col._insert !== "function") return w.col.addBox(c, h, null, tag);
  return w.col._insert({ type: 0, c, h, q: _qI.clone(), qi: _qI.clone(), tag }, x0, z0, x1, z1);
}

export class Cave {
  constructor() {
    this.ceil = new Float32Array(N * N);     // 0 = 암반(막힌 칸)
    this.floor = new Float32Array(N * N);
    this.th = new Uint8Array(N * N);
    this.rooms = [];
    this.runs = [];
    this.surf = null;
  }
  // 지상 광장 사각형 안인가 (x, z)
  inSurf(x, z) { const S = this.surf; return !!S && x >= S[0] && x < S[1] && z >= S[2] && z < S[3]; }
  idx(x, z) { const i = Math.floor((x + HALF) / CS), j = Math.floor((z + HALF) / CS); return i < 0 || j < 0 || i >= N || j >= N ? -1 : j * N + i; }
  // 방: x0..x1, z0..z1 (짝수 m), 천장 높이, 바닥 높이, 테마 번호. name 은 방마다 장식을 붙일 때 찾는 이름
  room(name, x0, x1, z0, z1, ceil, floor = 0, th = 0, o = {}) {
    const i0 = Math.round((x0 + HALF) / CS), i1 = Math.round((x1 + HALF) / CS), j0 = Math.round((z0 + HALF) / CS), j1 = Math.round((z1 + HALF) / CS);
    for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) {
      const k = j * N + i;
      if (o.sub) { if (this.ceil[k] > 0) { this.floor[k] = floor; this.th[k] = th; } continue; }   // 바닥·테마만 고친다(물길·선로 바닥·통로)
      this.ceil[k] = o.setCeil ? ceil : Math.max(this.ceil[k], ceil); this.floor[k] = floor; this.th[k] = th;
    }
    const r = { name, x0, x1, z0, z1, ceil, floor, th, cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, ...o };
    if (!o.sub) this.rooms.push(r);
    return r;
  }
  open(x, z) { const k = this.idx(x, z); return k >= 0 && this.ceil[k] > 0; }
  floorAt(x, z) { const k = this.idx(x, z); return k < 0 ? 0 : this.floor[k]; }
  ceilAt(x, z) { const k = this.idx(x, z); return k < 0 ? 0 : this.ceil[k]; }
  get(name) { return this.rooms.find((r) => r.name === name); }

  // 같은 key 끼리 큰 직사각형으로 묶는다 (욕심쟁이 묶기). key(k) 가 null 이면 건너뛴다
  _greedy(key, fn) {
    const seen = new Uint8Array(N * N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const k0 = j * N + i; if (seen[k0]) continue;
      const v = key(k0); if (v === null) continue;
      let i1 = i + 1;
      while (i1 < N && !seen[j * N + i1] && key(j * N + i1) === v) i1++;
      let j1 = j + 1;
      grow: while (j1 < N) { for (let a = i; a < i1; a++) { const k = j1 * N + a; if (seen[k] || key(k) !== v) break grow; } j1++; }
      for (let b = j; b < j1; b++) for (let a = i; a < i1; a++) seen[b * N + a] = 1;
      fn(-HALF + i * CS, -HALF + i1 * CS, -HALF + j * CS, -HALF + j1 * CS, v, k0);
    }
  }

  // themes[번호] = { floor: [색, 재질, 타일], wall: [...], ceil: [...] }
  build(w, themes) {
    const C = this.ceil, F = this.floor, T = this.th;
    const sk = (k) => (this.surf && this.inSurf(-HALF + (k % N) * CS + 1, -HALF + Math.floor(k / N) * CS + 1) ? 0.5 : 0);   // 광장 안·밖 칸이 한 상자로 묶이지 않게
    const topAt = (k) => (sk(k) ? TOP : TOP + 4);
    // 바닥: 지형 높이 함수 + 바닥 상자(충돌 없음)
    w.col.setTerrain((x, z) => this.floorAt(x, z));
    this._greedy((k) => (C[k] > 0 ? F[k] * 100 + T[k] * 0.01 + 1e6 : null), (x0, x1, z0, z1, v, k) => {
      const t = themes[T[k]], [c, m, tl] = t.floor, f = F[k];
      w.box((x0 + x1) / 2, BOT, (z0 + z1) / 2, x1 - x0, f - BOT, z1 - z0, c, { mat: m, tile: tl, col: false, ao: false });
    });
    // 천장 판: 천장 높이 ~ TOP (그림자를 드리우지 않는 껍데기)
    this._greedy((k) => (C[k] > 0 && C[k] < TOP ? C[k] * 100 + T[k] * 0.01 + sk(k) * 0.001 : null), (x0, x1, z0, z1, v, k) => {
      const t = themes[T[k]], [c, m, tl] = t.ceil, cy = C[k];
      w.box((x0 + x1) / 2, cy, (z0 + z1) / 2, x1 - x0, TOP - cy, z1 - z0, c, { mat: m, tile: tl, col: false, ao: false });
      solid(w, x0, x1, cy, topAt(k), z0, z1);
    });
    // 암반: 막힌 칸 전체 (보이는 면은 대부분 벽 마감판이 덮는다)
    this._greedy((k) => (C[k] > 0 ? null : 1 + sk(k)), (x0, x1, z0, z1, v, k) => {
      w.box((x0 + x1) / 2, BOT, (z0 + z1) / 2, x1 - x0, TOP - BOT, z1 - z0, 0x2a2d34, { mat: "shell:concrete", tile: 8, col: false, ao: false });
      solid(w, x0, x1, BOT, topAt(k), z0, z1);
    });
    // 격자 바깥(맵 가장자리 너머)도 암반으로 막는다
    for (const [x0, x1, z0, z1] of [[-HALF - 40, HALF + 40, -HALF - 40, -HALF], [-HALF - 40, HALF + 40, HALF, HALF + 40], [-HALF - 40, -HALF, -HALF, HALF], [HALF, HALF + 40, -HALF, HALF]]) solid(w, x0, x1, BOT, TOP + 4, z0, z1);
    // 벽 마감판: 열린 칸과 암반이 맞닿는 면, 같은 (바닥·천장·테마) 끼리 한 줄로
    const D = [[0, -1], [0, 1], [-1, 0], [1, 0]];
    for (let d = 0; d < 4; d++) {
      const [di, dj] = D[d], alongI = dj !== 0;
      for (let line = 0; line < N; line++) {
        let start = -1, key = null;
        const flush = (end) => {
          if (start < 0) return;
          const a = start, b = end, k = alongI ? line * N + a : a * N + line, f = F[k], c = C[k], t = themes[T[k]];
          let x0, x1, z0, z1, nx = 0, nz = 0;
          if (alongI) { x0 = -HALF + a * CS; x1 = -HALF + b * CS; const zb = -HALF + (line + (dj > 0 ? 1 : 0)) * CS; z0 = z1 = zb; nz = -dj; }
          else { z0 = -HALF + a * CS; z1 = -HALF + b * CS; const xb = -HALF + (line + (di > 0 ? 1 : 0)) * CS; x0 = x1 = xb; nx = -di; }
          const len = alongI ? x1 - x0 : z1 - z0, cx = (x0 + x1) / 2 + nx * 0.2, cz = (z0 + z1) / 2 + nz * 0.2;
          const [wc, wm, wt] = t.wall;
          w.box(cx, f, cz, alongI ? len : 0.4, c - f, alongI ? 0.4 : len, wc, { mat: wm, tile: wt, col: false, ao: false });
          if (t.skirt) w.box(cx + nx * 0.12, f, cz + nz * 0.12, alongI ? len : 0.4, Math.min(1.4, c - f), alongI ? 0.4 : len, t.skirt, { mat: "paint", col: false, ao: false });
          this.runs.push({ x0, x1, z0, z1, nx, nz, f, c, th: T[k], len });
          start = -1; key = null;
        };
        for (let s = 0; s <= N; s++) {
          let v = null;
          if (s < N) {
            const i = alongI ? s : line, j = alongI ? line : s, k = j * N + i, ni = i + di, nj = j + dj;
            const nOpen = ni >= 0 && nj >= 0 && ni < N && nj < N && C[nj * N + ni] > 0;
            if (C[k] > 0 && !nOpen) v = F[k] * 1000 + C[k] + T[k] * 0.001;
          }
          if (v !== key) { flush(s); if (v !== null) { start = s; key = v; } }
        }
      }
    }
  }
}
