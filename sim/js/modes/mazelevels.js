// 미로찾기: 단계 표(탈출 12 · 추격 12) + 미로 만들기(단계마다 늘 같은 모양) + 기록·잠금 해제
//  기록(records): mzE:<n> / mzC:<n> = 그 단계 최고 별(1 이상이면 통과 → 다음 단계 열림), mzEt:<n> / mzCt:<n> = 최고 기록(초, 작을수록 좋음)
import { records, save } from "../config.js";

export const MAZE_N = 12;
export const CELL = 12, WALL_T = 1.2, WALL_H = 9;   // 칸 간격 · 벽 두께 · 천장 높이 (m)
export const ROLES = { esc: { key: "mzE", name: "탈출" }, chase: { key: "mzC", name: "추격" } };

// 탈출: keys 열쇠 · foes 추격자 · spd 추격 속도(m/s) · sight 알아채는 거리(칸) · hear 열쇠 소리를 듣고 찾아옴 · par 별 3개 기준 시간(초)
// 추격: keys 열쇠 · foes 탈출자 · spd 탈출자 속도 · pick 열쇠 하나를 푸는 데 걸리는 초(그동안 제자리) · need 잡아야 하는 수 · time 제한 시간 · par 별 3개 기준 시간
const size = (n) => [5 + ((n - 1) >> 1), 5 + (n >> 1)];
const E = (n) => { const [w, h] = size(n), keys = 2 + (n >> 1), foes = 1 + Math.floor(n / 3);
  return { n, w, h, keys, foes, spd: +(5.2 + n * 0.38).toFixed(2), sight: 3 + (n > 4) + (n > 8), hear: n >= 5, lives: 3, par: Math.round(25 + keys * 14 + w * h * 0.7) }; };
const C = (n) => { const [w, h] = size(n), foes = Math.min(6, 3 + Math.floor(n / 3)), keys = 5 + (n >> 1);
  return { n, w, h, keys, foes, spd: +(4.8 + n * 0.28).toFixed(2), pick: +(8 - n * 0.25).toFixed(2), need: foes - 1, time: 110 + n * 10, par: Math.round(40 + foes * 9 + n * 2) }; };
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

// ── 미로 ──
// 칸 (i, j): i = 0..w-1 (서→동), j = 0..h-1 (북→남). open[j*w+i] 비트: 1 북 · 2 동 · 4 남 · 8 서
export const DIRS = [[0, -1, 1, 4], [1, 0, 2, 8], [0, 1, 4, 1], [-1, 0, 8, 2]];   // [di, dj, 내 비트, 건너편 비트]
function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

const cache = new Map();
// 단계 n 의 미로 (탈출·추격이 같은 미로를 쓴다). 막다른 길은 대부분 뚫어 돌아 나갈 길이 있다
export function mazeOf(n) {
  if (cache.has(n)) return cache.get(n);
  const [w, h] = size(n), R = rng(7717 + n * 131), open = new Uint8Array(w * h), seen = new Uint8Array(w * h);
  const id = (i, j) => j * w + i, inb = (i, j) => i >= 0 && j >= 0 && i < w && j < h;
  const carve = (a, b, d) => { open[a] |= d[2]; open[b] |= d[3]; };
  const st = [id(0, h - 1)]; seen[st[0]] = 1;
  while (st.length) {
    const c = st[st.length - 1], i = c % w, j = (c / w) | 0;
    const nb = DIRS.filter((d) => inb(i + d[0], j + d[1]) && !seen[id(i + d[0], j + d[1])]);
    if (!nb.length) { st.pop(); continue; }
    const d = nb[(R() * nb.length) | 0], t = id(i + d[0], j + d[1]);
    carve(c, t, d); seen[t] = 1; st.push(t);
  }
  const bits = (v) => (v & 1) + ((v >> 1) & 1) + ((v >> 2) & 1) + ((v >> 3) & 1);
  for (let c = 0; c < w * h; c++) {   // 막다른 칸: 벽 하나를 더 튼다 (85%)
    if (bits(open[c]) !== 1 || R() > 0.85) continue;
    const i = c % w, j = (c / w) | 0, nb = DIRS.filter((d) => inb(i + d[0], j + d[1]) && !(open[c] & d[2]));
    if (nb.length) { const d = nb[(R() * nb.length) | 0]; carve(c, id(i + d[0], j + d[1]), d); }
  }
  for (let k = 0, m = Math.round(w * h * 0.08); k < m; k++) {   // 고리를 조금 더
    const i = (R() * w) | 0, j = (R() * h) | 0, d = DIRS[(R() * 4) | 0];
    if (inb(i + d[0], j + d[1])) carve(id(i, j), id(i + d[0], j + d[1]), d);
  }
  const M = { n, w, h, open, start: id(0, h - 1), exit: id(w - 1, 0), id, inb,
    x: (i) => (i - (w - 1) / 2) * CELL, z: (j) => (j - (h - 1) / 2) * CELL,
    cx: (c) => ((c % w) - (w - 1) / 2) * CELL, cz: (c) => (((c / w) | 0) - (h - 1) / 2) * CELL,
    cellAt(x, z) { const i = Math.round(x / CELL + (w - 1) / 2), j = Math.round(z / CELL + (h - 1) / 2); return inb(i, j) ? id(i, j) : -1; },
    nbrs(c, out) { out.length = 0; const o = open[c]; if (o & 1) out.push(c - w); if (o & 2) out.push(c + 1); if (o & 4) out.push(c + w); if (o & 8) out.push(c - 1); return out; },
    // from 에서 모든 칸까지의 걸음 수 (못 가면 -1)
    dist(from, out) {
      const D = out || new Int16Array(w * h); D.fill(-1); if (from < 0) return D;
      const q = [from], t = []; D[from] = 0;
      for (let k = 0; k < q.length; k++) { const c = q[k]; for (const b of M.nbrs(c, t)) if (D[b] < 0) { D[b] = D[c] + 1; q.push(b); } }
      return D;
    },
    // a → b 다음 칸 (b 기준 거리표 D 를 따라 내려간다)
    step(a, D) { let best = a, bd = D[a]; const t = []; for (const b of M.nbrs(a, t)) if (D[b] >= 0 && D[b] < bd) { bd = D[b]; best = b; } return best; },
    // 같은 줄에서 벽 없이 곧게 보이는가 (max 칸 안)
    los(a, b, max = 99) {
      if (a === b) return true;
      const ai = a % w, aj = (a / w) | 0, bi = b % w, bj = (b / w) | 0;
      if (ai !== bi && aj !== bj) return false;
      const d = ai === bi ? (bj > aj ? DIRS[2] : DIRS[0]) : bi > ai ? DIRS[1] : DIRS[3];
      for (let c = a, k = 0; k < max; k++) { if (!(open[c] & d[2])) return false; c += d[0] + d[1] * w; if (c === b) return true; }
      return false;
    },
    // 서로 멀리 떨어진 칸 k 개 (avoid 에서도 멀게). seed 로 늘 같은 자리
    spread(k, avoid, seed = 1) {
      const Rr = rng(seed * 977 + n), min = new Float32Array(w * h).fill(1e9), out = [], ban = new Set(avoid);
      const feed = (c, wgt = 1) => { const D = M.dist(c); for (let q = 0; q < w * h; q++) min[q] = Math.min(min[q], D[q] * wgt); };
      avoid.forEach((c) => feed(c));
      for (let s = 0; s < k; s++) {
        let best = -1, bs = -1;
        for (let c = 0; c < w * h; c++) { if (ban.has(c)) continue; const sc = min[c] + Rr() * 1.5; if (sc > bs) { bs = sc; best = c; } }
        if (best < 0) break;
        out.push(best); ban.add(best); feed(best);
      }
      return out;
    },
  };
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

// 설정 화면의 작은 미로 그림 (SVG)
export function mazeSvg(role, n, col) {
  const { M, keys, foes, me } = layoutOf(role, n), { w, h, open } = M, u = 10, p = 3;
  let d = "";
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const o = open[j * w + i], x = p + i * u, y = p + j * u;
    if (!(o & 1) && !(j === 0 && i === w - 1)) d += `M${x} ${y}h${u}`;
    if (!(o & 8)) d += `M${x} ${y}v${u}`;
    if (j === h - 1) d += `M${x} ${y + u}h${u}`;
    if (i === w - 1) d += `M${x + u} ${y}v${u}`;
  }
  const dot = (c, r, f) => `<circle cx="${p + (c % w) * u + u / 2}" cy="${p + ((c / w) | 0) * u + u / 2}" r="${r}" fill="${f}"/>`;
  return `<svg class="mzmap" viewBox="0 0 ${w * u + p * 2} ${h * u + p * 2}" aria-hidden="true"><path d="${d}" fill="none" stroke="#c9d6ee" stroke-width="1.4" stroke-linecap="round"/>
    <rect x="${p + (w - 1) * u + 1.5}" y="${p - 2}" width="${u - 3}" height="3" fill="#35ff7a"/>${keys.map((c) => dot(c, 1.7, "#ffd24a")).join("")}${foes.map((c) => dot(c, 2.1, role === "esc" ? "#ff4a5a" : "#ffffff")).join("")}${dot(me, 2.4, col)}</svg>`;
}
