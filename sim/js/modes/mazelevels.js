// 미로찾기: 단계 표(탈출 12 · 추격 12) + 여러 층 미로 만들기(단계마다 늘 같은 모양) + 기록·잠금 해제
//  기록(records): mzE:<n> / mzC:<n> = 그 단계 최고 별(1 이상이면 통과 → 다음 단계 열림), mzEt:<n> / mzCt:<n> = 최고 기록(초, 작을수록 좋음)
import { records, save } from "../config.js";

export const MAZE_N = 12;
export const CELL = 12, WALL_T = 1.2, WALL_H = 9;   // 칸 간격 · 벽 두께 · 한 층 안쪽 높이 (m)
export const SLAB = 1, LH = WALL_H + SLAB;          // 층 사이 바닥 두께 · 층 간격 (층 k 의 바닥 높이 = k * LH)
export const HOLE = 4.4;                            // 수직 통로(바닥 구멍) 절반 폭
export const LAYER_C = [0x3fd8ff, 0xa884ff, 0xff6ab0, 0xff8a3c, 0xc9d3ea];   // 층별 발광색: 1층 하늘 · 2층 보라 · 3층 분홍 · 4층 주황 · 5층 은색(너무 밝지 않게)
export const LAYER_CSS = LAYER_C.map((c) => "#" + c.toString(16).padStart(6, "0"));
export const ROLES = { esc: { key: "mzE", name: "탈출" }, chase: { key: "mzC", name: "추격" } };

// 단계별 크기 [층, 가로, 세로]: 1단계 2층 4x4 → 12단계 5층 6x7
const SIZE = [[2, 4, 4], [2, 4, 5], [3, 4, 4], [3, 4, 5], [3, 5, 5], [4, 4, 5], [4, 5, 5], [4, 5, 6], [5, 5, 5], [5, 5, 6], [5, 6, 6], [5, 6, 7]];
const size = (n) => SIZE[n - 1];
// 탈출: keys 열쇠 · foes 추격자 · spd 추격 속도(m/s) · sight 알아채는 거리(칸) · hear 열쇠 소리를 듣고 찾아옴 · par 별 3개 기준 시간(초)
// 추격: keys 열쇠 · foes 탈출자 · spd 탈출자 속도 · pick 열쇠 하나를 푸는 데 걸리는 초(그동안 제자리) · need 잡아야 하는 수 · time 제한 시간 · par 별 3개 기준 시간
const E = (n) => { const [L, w, h] = size(n), keys = 2 + (n >> 1), foes = 1 + Math.floor(n / 3);
  return { n, L, w, h, keys, foes, spd: +(5.2 + n * 0.38).toFixed(2), sight: 3 + (n > 4) + (n > 8), hear: n >= 5, lives: 3, par: Math.round(25 + keys * 14 + L * w * h * 0.7) }; };
const C = (n) => { const [L, w, h] = size(n), foes = Math.min(6, 3 + Math.floor(n / 3)), keys = 5 + (n >> 1);
  return { n, L, w, h, keys, foes, spd: +(4.8 + n * 0.28).toFixed(2), pick: +(8 - n * 0.25).toFixed(2), need: foes - 1, time: 110 + n * 10, par: Math.round(40 + foes * 9 + n * 2) }; };
export const STAGES = { esc: Array.from({ length: MAZE_N }, (_, i) => E(i + 1)), chase: Array.from({ length: MAZE_N }, (_, i) => C(i + 1)) };

export const mazeStars = (r, n) => records[`${ROLES[r].key}:${n}`] | 0;
export const mazeBest = (r, n) => +records[`${ROLES[r].key}t:${n}`] || 0;
export const mazeUnlocked = (r, n) => n <= 1 || mazeStars(r, n - 1) >= 1;
export function mazeSubmit(r, n, stars, time) {
  const k = `${ROLES[r].key}:${n}`, kt = `${ROLES[r].key}t:${n}`, first = stars >= 1 && !(records[k] >= 1);
  let ch = false, best = false;
  if (stars > (records[k] | 0)) { records[k] = stars; ch = true; }
  if (stars >= 1 && (!records[kt] || time < records[kt])) { records[kt] = +time.toFixed(1); ch = best = true; }
  if (ch) save();
  return { first, best };
}

// ── 미로 (여러 층) ──
// 칸 (i, j, k): i = 0..w-1 (서→동), j = 0..h-1 (북→남), k = 0..L-1 (아래→위). 번호 c = (k*h + j)*w + i
// open[c] 비트: 1 북 · 2 동 · 4 남 · 8 서 · 16 위(천장 구멍) · 32 아래(바닥 구멍)
export const DIRS = [[0, -1, 1, 4], [1, 0, 2, 8], [0, 1, 4, 1], [-1, 0, 8, 2]];   // [di, dj, 내 비트, 건너편 비트]
export const UP = 16, DOWN = 32;
function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

const cache = new Map();
// 단계 n 의 미로 (탈출·추격이 같은 미로를 쓴다). 층마다 평면 미로를 파고(막다른 길 일부는 뚫어 돌아 나갈 길을 둔다), 위아래 층을 수직 통로 2~3개로 잇는다
//  수직 통로는 층마다 다른 자리 — 한 번에 여러 층을 곧장 오르내릴 수 없다. 출발 = 맨 아래층 남서쪽, 출구 = 맨 위층 북동쪽
export function mazeOf(n) {
  if (cache.has(n)) return cache.get(n);
  const [L, w, h] = size(n), A = w * h, N = A * L, R = rng(7717 + n * 131), open = new Uint8Array(N);
  const id = (i, j, k = 0) => (k * h + j) * w + i, inb = (i, j) => i >= 0 && j >= 0 && i < w && j < h;
  const bits = (v) => (v & 1) + ((v >> 1) & 1) + ((v >> 2) & 1) + ((v >> 3) & 1);
  for (let k = 0; k < L; k++) {
    const o = k * A, seen = new Uint8Array(A), carve = (a, b, d) => { open[o + a] |= d[2]; open[o + b] |= d[3]; };
    const st = [(R() * A) | 0]; seen[st[0]] = 1;
    while (st.length) {
      const c = st[st.length - 1], i = c % w, j = (c / w) | 0;
      const nb = DIRS.filter((d) => inb(i + d[0], j + d[1]) && !seen[(j + d[1]) * w + i + d[0]]);
      if (!nb.length) { st.pop(); continue; }
      const d = nb[(R() * nb.length) | 0], t = (j + d[1]) * w + i + d[0];
      carve(c, t, d); seen[t] = 1; st.push(t);
    }
    for (let c = 0; c < A; c++) {   // 막다른 칸: 벽 하나를 더 튼다 (70% — 나머지는 막다른 길로 남는다)
      if (bits(open[o + c]) !== 1 || R() > 0.7) continue;
      const i = c % w, j = (c / w) | 0, nb = DIRS.filter((d) => inb(i + d[0], j + d[1]) && !(open[o + c] & d[2]));
      if (nb.length) { const d = nb[(R() * nb.length) | 0]; carve(c, (j + d[1]) * w + i + d[0], d); }
    }
    for (let q = 0, m = Math.round(A * 0.07); q < m; q++) {   // 고리를 조금 더
      const i = (R() * w) | 0, j = (R() * h) | 0, d = DIRS[(R() * 4) | 0];
      if (inb(i + d[0], j + d[1])) carve(j * w + i, (j + d[1]) * w + i + d[0], d);
    }
  }
  // 수직 통로: 층 k ↔ k+1 사이에 V 개. 출발·출구 자리와 바로 아래 층의 통로 자리는 피하고, 서로 멀리 둔다
  const start = id(0, h - 1, 0), exit = id(w - 1, 0, L - 1), V = A >= 30 ? 3 : 2, shafts = [];
  let prev = [];
  for (let k = 0; k < L - 1; k++) {
    const ban = new Set([start % A, exit % A, ...prev]), pick = [];
    for (let s = 0; s < V; s++) {
      let best = -1, bs = -1;
      for (let c = 0; c < A; c++) {
        if (ban.has(c)) continue;
        let m = 99;
        for (const p of pick.concat(prev)) m = Math.min(m, Math.abs((p % w) - (c % w)) + Math.abs(((p / w) | 0) - ((c / w) | 0)));
        const sc = m + R() * 1.6;
        if (sc > bs) { bs = sc; best = c; }
      }
      if (best < 0) break;
      pick.push(best); ban.add(best);
      open[k * A + best] |= UP; open[(k + 1) * A + best] |= DOWN;
    }
    shafts.push(pick); prev = pick;
  }
  const M = { n, w, h, L, A, N, open, start, exit, shafts, id, inb,
    li: (c) => c % w, lj: (c) => ((c % A) / w) | 0, lk: (c) => (c / A) | 0,
    x: (i) => (i - (w - 1) / 2) * CELL, z: (j) => (j - (h - 1) / 2) * CELL, y: (k) => k * LH,
    cx: (c) => ((c % w) - (w - 1) / 2) * CELL, cz: (c) => ((((c % A) / w) | 0) - (h - 1) / 2) * CELL, cy: (c) => ((c / A) | 0) * LH,
    layerAt: (y) => Math.max(0, Math.min(L - 1, Math.floor(y / LH))),
    cellAt(x, y, z) { const i = Math.round(x / CELL + (w - 1) / 2), j = Math.round(z / CELL + (h - 1) / 2); return inb(i, j) ? id(i, j, M.layerAt(y)) : -1; },
    nbrs(c, out) { out.length = 0; const o = open[c]; if (o & 1) out.push(c - w); if (o & 2) out.push(c + 1); if (o & 4) out.push(c + w); if (o & 8) out.push(c - 1); if (o & UP) out.push(c + A); if (o & DOWN) out.push(c - A); return out; },
    // from 에서 모든 칸까지의 걸음 수 (못 가면 -1). 층 이동도 한 걸음
    dist(from, out) {
      const D = out || new Int16Array(N); D.fill(-1); if (from < 0) return D;
      const q = [from], t = []; D[from] = 0;
      for (let k = 0; k < q.length; k++) { const c = q[k]; for (const b of M.nbrs(c, t)) if (D[b] < 0) { D[b] = D[c] + 1; q.push(b); } }
      return D;
    },
    // a → b 다음 칸 (b 기준 거리표 D 를 따라 내려간다)
    step(a, D) { let best = a, bd = D[a]; const t = []; for (const b of M.nbrs(a, t)) if (D[b] >= 0 && D[b] < bd) { bd = D[b]; best = b; } return best; },
    // 같은 층 같은 줄에서 벽 없이 곧게 보이는가 (max 칸 안)
    los(a, b, max = 99) {
      if (a === b) return true;
      if (((a / A) | 0) !== ((b / A) | 0)) return false;
      const ai = a % w, aj = M.lj(a), bi = b % w, bj = M.lj(b);
      if (ai !== bi && aj !== bj) return false;
      const d = ai === bi ? (bj > aj ? DIRS[2] : DIRS[0]) : bi > ai ? DIRS[1] : DIRS[3];
      for (let c = a, k = 0; k < max; k++) { if (!(open[c] & d[2])) return false; c += d[0] + d[1] * w; if (c === b) return true; }
      return false;
    },
    // 서로 멀리 떨어진 칸 k 개 (avoid 에서도 멀게). 수직 통로 칸은 고르지 않는다. seed 로 늘 같은 자리
    spread(k, avoid, seed = 1) {
      const Rr = rng(seed * 977 + n), min = new Float32Array(N).fill(1e9), out = [], ban = new Set(avoid);
      const feed = (c) => { const D = M.dist(c); for (let q = 0; q < N; q++) min[q] = Math.min(min[q], D[q]); };
      avoid.forEach((c) => feed(c));
      for (let s = 0; s < k; s++) {
        let best = -1, bs = -1;
        for (let c = 0; c < N; c++) { if (ban.has(c) || open[c] & (UP | DOWN)) continue; const sc = min[c] + Rr() * 1.5; if (sc > bs) { bs = sc; best = c; } }
        if (best < 0) break;
        out.push(best); ban.add(best); feed(best);
      }
      return out;
    },
  };
  // 풀 수 있는지 확인: 출발점에서 모든 칸(출구 포함)에 닿아야 한다. 층마다 이어진 미로 + 층 사이 통로가 하나 이상이면 늘 참 — 아니면 통로를 더 뚫는다
  for (let k = 0; k < L - 1; k++) {
    const D = M.dist(start);
    if (D[exit] >= 0 && !D.includes(-1)) break;
    for (let c = 0; c < A; c++) if (!(open[k * A + c] & UP)) { open[k * A + c] |= UP; open[(k + 1) * A + c] |= DOWN; shafts[k].push(c); break; }
  }
  const D0 = M.dist(start);
  M.path = D0[exit];                       // 출발 → 출구 걸음 수 (못 가면 -1)
  M.solvable = M.path >= 0 && !D0.includes(-1);
  cache.set(n, M);
  return M;
}

// 역할별 배치: 열쇠 칸 · 상대 출발 칸 · 내 출발 칸
export function layoutOf(role, n) {
  const M = mazeOf(n), S = STAGES[role][n - 1];
  if (role === "esc") {
    const keys = M.spread(S.keys, [M.start, M.exit], 3), D = M.dist(M.start);
    const foes = M.spread(S.foes, [M.start, ...keys.slice(0, 1)], 5).map((c) => (D[c] >= 4 ? c : M.exit));
    return { M, S, me: M.start, keys, foes };
  }
  const keys = M.spread(S.keys, [M.start, M.exit], 3);
  const foes = M.spread(S.foes, [M.exit], 9);   // 탈출자는 출구에서 먼 곳에서 흩어져 출발
  return { M, S, me: M.exit, keys, foes };
}

// 설정 화면의 작은 미로 그림 (SVG): 층마다 평면도 하나씩 (아래층이 왼쪽 아래, 위층이 오른쪽 위로 비껴 쌓인다). 선 색 = 층 색, 작은 네모 = 수직 통로
export function mazeSvg(role, n, col) {
  const { M, keys, foes, me } = layoutOf(role, n), { w, h, L, A, open } = M, u = 10, p = 3, gap = 5;
  const cols = L <= 3 ? L : Math.ceil(L / 2), rows = Math.ceil(L / cols), tw = w * u + gap, th = h * u + gap;
  let out = "";
  for (let k = 0; k < L; k++) {
    const ox = p + (k % cols) * tw, oy = p + (rows - 1 - ((k / cols) | 0)) * th, c = LAYER_CSS[k];
    let d = "", holes = "";
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const o = open[k * A + j * w + i], x = ox + i * u, y = oy + j * u;
      if (!(o & 1) && !(k === L - 1 && j === 0 && i === w - 1)) d += `M${x} ${y}h${u}`;
      if (!(o & 8)) d += `M${x} ${y}v${u}`;
      if (j === h - 1) d += `M${x} ${y + u}h${u}`;
      if (i === w - 1) d += `M${x + u} ${y}v${u}`;
      if (o & UP) holes += `<rect x="${x + 3}" y="${y + 3}" width="${u - 6}" height="${u - 6}" fill="${LAYER_CSS[k + 1]}"/>`;
      else if (o & DOWN) holes += `<rect x="${x + 3}" y="${y + 3}" width="${u - 6}" height="${u - 6}" fill="none" stroke="${LAYER_CSS[k - 1]}" stroke-width="1.2"/>`;
    }
    const dot = (cc, r, f) => `<circle cx="${ox + (cc % w) * u + u / 2}" cy="${oy + M.lj(cc) * u + u / 2}" r="${r}" fill="${f}"/>`, on = (cc) => M.lk(cc) === k;
    out += `<path d="${d}" fill="none" stroke="${c}" stroke-width="1.3" stroke-linecap="round"/>${holes}`
      + (k === L - 1 ? `<rect x="${ox + (w - 1) * u + 1.5}" y="${oy - 2}" width="${u - 3}" height="3" fill="#35ff7a"/>` : "")
      + keys.filter(on).map((cc) => dot(cc, 1.7, "#ffd24a")).join("") + foes.filter(on).map((cc) => dot(cc, 2.1, role === "esc" ? "#ff4a5a" : "#ffffff")).join("") + (on(me) ? dot(me, 2.4, col) : "");
  }
  const vw = cols * tw - gap + p * 2, vh = rows * th - gap + p * 2;
  return `<svg class="mzmap" viewBox="0 0 ${vw} ${vh}" style="aspect-ratio:${vw}/${vh}" aria-hidden="true">${out}</svg>`;
}
