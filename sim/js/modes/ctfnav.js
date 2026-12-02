// 깃발뺏기 · 하늘길 내비: 맵을 굵은 격자로 나눠 칸마다 '그 위로는 비어 있는 높이'(지붕·지형 꼭대기)를 재 두고,
//  AI 드론이 건물·절벽을 넘어 목적지까지 갈 경로를 A* 로 찾는다. 경로 점은 칸 꼭대기 + 여유 높이로 날아간다
//  · 칸 높이 재기는 경기 시작 때 한 번 (칸마다 위에서 아래로 내려오며 처음 막히는 높이)
//  · 경로 찾기는 형식 배열·이진 힙만 쓰고, 결과는 호출자가 준 배열(Vector3 재사용)에 채운다 (프레임마다 새 객체를 만들지 않는다)
import * as THREE from "../../vendor/three.module.min.js";

const _p = new THREE.Vector3();
const SQ2 = Math.SQRT2;

export class SkyNav {
  // cell: 칸 크기(m), margin: 꼭대기 위 여유 높이(m)
  constructor(world, cell = 10, margin = 7) {
    this.w = world; this.cell = cell; this.margin = margin;
    const lim = world.size - 14;
    this.lim = lim;
    this.n = Math.max(8, Math.ceil((lim * 2) / cell));
    this.o = -lim;
    const N = this.n * this.n;
    this.top = new Float32Array(N);     // 칸 가운데 기둥의 막힌 꼭대기 높이
    this.alt = new Float32Array(N);     // 날아갈 높이 (이웃 3×3 꼭대기 최댓값 + 여유)
    this.wall = new Uint8Array(N);      // 1: 천장에 닿아 지날 수 없는 칸
    // A* 작업 배열
    this.g = new Float32Array(N); this.f = new Float32Array(N); this.from = new Int32Array(N); this.stamp = new Uint32Array(N); this.closed = new Uint32Array(N);
    this.heap = new Int32Array(N * 4); this.st = 0;
    this.cells = [];   // 경로 칸 (재사용)
    this._build();
  }

  _build() {
    const w = this.w, col = w.col, n = this.n, c = this.cell, ceil = w.ceiling - 4;
    const roof = (this.roof = new Float32Array(n * n));   // 칸 위를 덮는 지붕 아랫면 (없으면 천장)
    for (let iz = 0; iz < n; iz++) for (let ix = 0; ix < n; ix++) {
      const x = this.o + (ix + 0.5) * c, z = this.o + (iz + 0.5) * c, gy = w.h(x, z);
      // 위에서 아래로 내려오며 빈 구간을 찾는다: 높이 9 m 이상인 가장 높은 빈 구간의 바닥 = 꼭대기, 그 구간 위끝 = 지붕
      //  (실내 경기장처럼 천장 밑에 매달린 구조물이 있으면 그 아래 넓은 빈 공간을 쓴다). 반경 2.5 m 기둥
      let top = ceil, rf = ceil, run = -1, ok = false;
      for (let y = ceil; y > gy + 1; y -= 3) {
        const b = col.blocked(_p.set(x, y, z), 2.5);
        if (!b) { if (run < 0) run = y; }
        else if (run >= 0) { if (run - y >= 9) { top = y + 2.5; rf = run; ok = true; break; } run = -1; }
      }
      if (!ok && run >= 0 && run - gy >= 9) { top = gy; rf = run; ok = true; }
      if (!ok) { top = ceil; rf = ceil; }
      this.top[iz * n + ix] = top; roof[iz * n + ix] = rf;
    }
    for (let iz = 0; iz < n; iz++) for (let ix = 0; ix < n; ix++) {
      let m = -1e9, r = 1e9;
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        const jx = ix + dx, jz = iz + dz;
        if (jx < 0 || jz < 0 || jx >= n || jz >= n) continue;
        const j = jz * n + jx, t = this.top[j]; if (t > m) m = t;
        if (roof[j] < r && roof[j] > this.top[iz * n + ix]) r = roof[j];
      }
      const i = iz * n + ix, a = Math.min(m + this.margin, r - 3, ceil - 2);
      this.alt[i] = Math.max(a, this.top[i] + 2.5);
      this.wall[i] = a < this.top[i] + 2.5 ? 1 : 0;
    }
    // 이어진 칸 묶음: 가장 큰 묶음이 본 비행 구역 (진영·깃발 진입로는 여기에 있어야 한다)
    const N = n * n, comp = (this.comp = new Int32Array(N).fill(-1)), q = new Int32Array(N);
    let label = 0, best = -1, bestN = 0;
    for (let s0 = 0; s0 < N; s0++) {
      if (this.wall[s0] || comp[s0] >= 0) continue;
      let h = 0, t = 0; q[t++] = s0; comp[s0] = label;
      while (h < t) {
        const cur = q[h++], cx = cur % n, cz = (cur / n) | 0;
        for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
          const jx = cx + dx, jz = cz + dz;
          if (jx < 0 || jz < 0 || jx >= n || jz >= n) continue;
          const j = jz * n + jx;
          if (this.wall[j] || comp[j] >= 0) continue;
          comp[j] = label; q[t++] = j;
        }
      }
      if (t > bestN) { bestN = t; best = label; }
      label++;
    }
    this.main = best;
  }
  // (x, z) 칸이 본 비행 구역에 이어져 있는지
  reach(x, z) { return this.comp[this.idx(x, z)] === this.main; }

  idx(x, z) {
    const n = this.n, ix = Math.max(0, Math.min(n - 1, Math.floor((x - this.o) / this.cell))), iz = Math.max(0, Math.min(n - 1, Math.floor((z - this.o) / this.cell)));
    return iz * n + ix;
  }
  // (x, z) 위로 날아갈 높이
  altAt(x, z) { return this.alt[this.idx(x, z)]; }
  cx(i) { return this.o + ((i % this.n) + 0.5) * this.cell; }
  cz(i) { return this.o + (((i / this.n) | 0) + 0.5) * this.cell; }

  // 두 칸 사이 직선이 지날 수 있는지 (격자 위 높이만 본다 · 충돌 판정 없음): 지나가는 칸 높이가 두 끝 높이의 직선보다 높으면 막힘
  _line(a, b) {
    const ax = this.cx(a), az = this.cz(a), bx = this.cx(b), bz = this.cz(b), ya = this.alt[a], yb = this.alt[b];
    const d = Math.hypot(bx - ax, bz - az), steps = Math.ceil(d / (this.cell * 0.5));
    for (let k = 1; k < steps; k++) {
      const t = k / steps, i = this.idx(ax + (bx - ax) * t, az + (bz - az) * t);
      if (this.wall[i] || this.alt[i] > ya + (yb - ya) * t + 1.5) return false;
    }
    return true;
  }

  _push(i, len) {
    const H = this.heap, f = this.f;
    let k = len; H[k] = i;
    while (k > 0) { const p = (k - 1) >> 1; if (f[H[p]] <= f[H[k]]) break; const t = H[p]; H[p] = H[k]; H[k] = t; k = p; }
  }
  _pop(len) {
    const H = this.heap, f = this.f, top = H[0];
    H[0] = H[len - 1]; len--;
    let k = 0;
    for (;;) { const l = k * 2 + 1, r = l + 1; let m = k; if (l < len && f[H[l]] < f[H[m]]) m = l; if (r < len && f[H[r]] < f[H[m]]) m = r; if (m === k) break; const t = H[m]; H[m] = H[k]; H[k] = t; k = m; }
    return top;
  }

  // from → to 경로를 out(Vector3 배열, 길이는 out.n 에 적는다)에 채운다. 마지막 점은 to 자체. 실패하면 false (out.n = 1: to 로 곧장)
  find(from, to, out) {
    const n = this.n, N = n * n, s = this.idx(from.x, from.z), e = this.idx(to.x, to.z);
    const g = this.g, f = this.f, fr = this.from, st = this.stamp, cl = this.closed, alt = this.alt, wall = this.wall;
    const stamp = ++this.st;
    const ex = e % n, ez = (e / n) | 0;
    const hEst = (i) => { const dx = Math.abs((i % n) - ex), dz = Math.abs(((i / n) | 0) - ez); return (dx + dz + (SQ2 - 2) * Math.min(dx, dz)) * this.cell; };
    g[s] = 0; f[s] = hEst(s); fr[s] = -1; st[s] = stamp;
    let len = 0; this._push(s, len); len++;
    let found = s === e, guard = 0;
    while (len > 0 && !found && guard++ < N * 4) {
      const cur = this._pop(len); len--;
      if (cl[cur] === stamp) continue;
      cl[cur] = stamp;
      if (cur === e) { found = true; break; }
      const cx = cur % n, cz = (cur / n) | 0;
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dz) continue;
        const jx = cx + dx, jz = cz + dz;
        if (jx < 0 || jz < 0 || jx >= n || jz >= n) continue;
        const j = jz * n + jx;
        if ((wall[j] && j !== e) || cl[j] === stamp) continue;
        // 오르내림은 비싸게, 높이 날수록 조금 비싸게 (건물 사이 낮은 길을 고른다)
        const step = (dx && dz ? SQ2 : 1) * this.cell + Math.abs(alt[j] - alt[cur]) * 1.6 + alt[j] * 0.04;
        const ng = g[cur] + step;
        if (st[j] === stamp && ng >= g[j]) continue;
        st[j] = stamp; g[j] = ng; f[j] = ng + hEst(j); fr[j] = cur;
        if (len < this.heap.length) { this._push(j, len); len++; }
      }
      if (cl[e] === stamp) found = true;
    }
    const C = this.cells; C.length = 0;
    if (!found) { out.n = 1; out[0].copy(to); return false; }
    for (let i = e; i >= 0; i = fr[i]) { C.push(i); if (i === s) break; }
    C.reverse();
    // 줄 당기기: 직선으로 이어지는 칸은 건너뛴다
    let k = 0; out.n = 0;
    while (k < C.length - 1) {
      let j = C.length - 1;
      while (j > k + 1 && !this._line(C[k], C[j])) j--;
      if (out.n < out.length - 1) { const i = C[j]; out[out.n++].set(this.cx(i), alt[i], this.cz(i)); }
      k = j;
    }
    out[out.n++].copy(to);
    return true;
  }
}
