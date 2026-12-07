// 미로찾기: 단계 표(탈출 12 · 추격 12) + 한 층짜리 미로 만들기(단계마다 늘 같은 모양) + 길 위의 점 배치 + 기록·잠금 해제
//  기록(records): mzE:<n> / mzC:<n> = 그 단계 최고 별(1 이상이면 통과 → 다음 단계 열림), mzEt:<n> / mzCt:<n> = 최고 기록(초, 작을수록 좋음)
import { records, save } from "../config.js";

export const MAZE_N = 12;
export const CELL = 12, WALL_T = 1.2, WALL_H = 9;   // 칸 간격 · 벽 두께 · 벽 높이 (m)
export const DOT_Y = 2.6;                           // 점이 떠 있는 높이
export const ROLES = { esc: { key: "mzE", name: "탈출" }, chase: { key: "mzC", name: "추격" } };

// 단계별 크기 [가로, 세로]: 1단계 4x4 → 12단계 8x8
const SIZE = [[4, 4], [5, 4], [5, 5], [5, 5], [6, 5], [6, 6], [6, 6], [7, 6], [7, 7], [7, 7], [8, 7], [8, 8]];
// 탈출: foes 추격자 · spd 추격 속도(m/s) · sight 알아채는 거리(칸) · big 큰 점 수 · power 큰 점 효과(초) · lives 목숨
// 추격: foes 탈출자 · spd 탈출자 속도 · big 큰 점 수 · need 잡아야 하는 수(전원)
//  (점 수에 따라 정해지는 값 — 탈출 par, 추격 time·par — 은 layoutOf 가 채운다)
const E = (n) => { const [w, h] = SIZE[n - 1];
  return { n, w, h, foes: 1 + Math.floor(n / 3), spd: +(5.2 + n * 0.38).toFixed(2), sight: 3 + (n > 4) + (n > 8), big: 2 + (n > 4) + (n > 8), power: +(7 - n * 0.25).toFixed(2), lives: 3 }; };
const C = (n) => { const [w, h] = SIZE[n - 1], foes = 1 + ((n - 1) >> 2);   // 탈출자가 많거나 빠르면 쫓아 볼 틈도 없이 점이 동난다 — 내버려 둬도 45초는 넘게 걸리게 잡은 값
  return { n, w, h, foes, spd: +(4.2 + n * 0.2).toFixed(2), big: 1 + (n > 4) + (n > 8), need: foes }; };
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
// 칸 (i, j): i = 0..w-1 (서→동), j = 0..h-1 (북→남). 번호 c = j*w + i. open[c] 비트: 1 북 · 2 동 · 4 남 · 8 서
export const DIRS = [[0, -1, 1, 4], [1, 0, 2, 8], [0, 1, 4, 1], [-1, 0, 8, 2]];   // [di, dj, 내 비트, 건너편 비트]
function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

const cache = new Map();
// 단계 n 의 미로 (탈출·추격이 같은 미로를 쓴다). 평면 미로를 판 뒤 막다른 길 대부분을 뚫고 고리를 더 낸다 — 쫓기다 몰리지 않게 돌아 나갈 길이 많다
//  start = 남서쪽 끝 칸(탈출 출발), far = 북동쪽 끝 칸(추격 출발)
export function mazeOf(n) {
  if (cache.has(n)) return cache.get(n);
  const [w, h] = SIZE[n - 1], N = w * h, R = rng(7717 + n * 131), open = new Uint8Array(N);
  const id = (i, j) => j * w + i, inb = (i, j) => i >= 0 && j >= 0 && i < w && j < h;
  const bits = (v) => (v & 1) + ((v >> 1) & 1) + ((v >> 2) & 1) + ((v >> 3) & 1);
  const carve = (a, b, d) => { open[a] |= d[2]; open[b] |= d[3]; };
  const seen = new Uint8Array(N), st = [(R() * N) | 0]; seen[st[0]] = 1;
  while (st.length) {
    const c = st[st.length - 1], i = c % w, j = (c / w) | 0;
    const nb = DIRS.filter((d) => inb(i + d[0], j + d[1]) && !seen[id(i + d[0], j + d[1])]);
    if (!nb.length) { st.pop(); continue; }
    const d = nb[(R() * nb.length) | 0], t = id(i + d[0], j + d[1]);
    carve(c, t, d); seen[t] = 1; st.push(t);
  }
  for (let c = 0; c < N; c++) {   // 막다른 칸: 벽 하나를 더 튼다 (85% — 나머지는 막다른 길로 남는다)
    if (bits(open[c]) !== 1 || R() > 0.85) continue;
    const i = c % w, j = (c / w) | 0, nb = DIRS.filter((d) => inb(i + d[0], j + d[1]) && !(open[c] & d[2]));
    if (nb.length) { const d = nb[(R() * nb.length) | 0]; carve(c, id(i + d[0], j + d[1]), d); }
  }
  for (let q = 0, m = Math.round(N * 0.12); q < m; q++) {   // 고리를 조금 더
    const i = (R() * w) | 0, j = (R() * h) | 0, d = DIRS[(R() * 4) | 0];
    if (inb(i + d[0], j + d[1])) carve(id(i, j), id(i + d[0], j + d[1]), d);
  }
  const M = { n, w, h, N, open, start: id(0, h - 1), far: id(w - 1, 0), id, inb,
    x: (i) => (i - (w - 1) / 2) * CELL, z: (j) => (j - (h - 1) / 2) * CELL,
    cx: (c) => ((c % w) - (w - 1) / 2) * CELL, cz: (c) => (((c / w) | 0) - (h - 1) / 2) * CELL,
    cellAt(x, z) { const i = Math.round(x / CELL + (w - 1) / 2), j = Math.round(z / CELL + (h - 1) / 2); return inb(i, j) ? id(i, j) : -1; },
    nbrs(c, out) { out.length = 0; const o = open[c]; if (o & 1) out.push(c - w); if (o & 2) out.push(c + 1); if (o & 4) out.push(c + w); if (o & 8) out.push(c - 1); return out; },
    // from 에서 모든 칸까지의 걸음 수 (못 가면 -1)
    dist(from, out) {
      const D = out || new Int16Array(N); D.fill(-1); if (from < 0) return D;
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
      const Rr = rng(seed * 977 + n), min = new Float32Array(N).fill(1e9), out = [], ban = new Set(avoid);
      const feed = (c) => { const D = M.dist(c); for (let q = 0; q < N; q++) min[q] = Math.min(min[q], D[q]); };
      avoid.forEach((c) => feed(c));
      for (let s = 0; s < k; s++) {
        let best = -1, bs = -1;
        for (let c = 0; c < N; c++) { if (ban.has(c)) continue; const sc = min[c] + Rr() * 1.5; if (sc > bs) { bs = sc; best = c; } }
        if (best < 0) break;
        out.push(best); ban.add(best); feed(best);
      }
      return out;
    },
  };
  M.solvable = !M.dist(M.start).includes(-1);   // 모든 칸이 이어져 있다 (한 덩어리로 판 미로라 늘 참 — 점검 도구가 확인한다)
  cache.set(n, M);
  return M;
}

// 역할별 배치: 내 출발 칸 · 상대 출발 칸 · 점 목록. 점 = 칸 가운데마다 하나 + 뚫린 벽 자리(이웃 칸 사이 가운데)마다 하나 → 길 따라 6m 간격
//  점 { x, z, a 칸, b 건너편 칸(칸 가운데 점이면 -1), big 큰 점 }. 점은 모두 칸 가운데나 뚫린 통로 위라, 미로가 이어져 있으면 전부 닿을 수 있다
const layouts = new Map();
export function layoutOf(role, n) {
  const key = role + n;
  if (layouts.has(key)) return layouts.get(key);
  const M = mazeOf(n), S = { ...STAGES[role][n - 1] }, esc = role === "esc", me = esc ? M.start : M.far;
  const D = M.dist(me);
  const bigs = M.spread(S.big, [me], 3), big = new Set(bigs), dots = [];
  const foes = esc ? M.spread(S.foes, [me, ...bigs], 5).map((c) => (D[c] >= 4 ? c : M.far)) : M.spread(S.foes, [me, ...bigs], 9);   // 상대는 나와 큰 점에서 떨어진 곳에서 출발
  for (let c = 0; c < M.N; c++) {
    if (c !== me) dots.push({ x: M.cx(c), z: M.cz(c), a: c, b: -1, big: big.has(c) });
    if (M.open[c] & 2) dots.push({ x: M.cx(c) + CELL / 2, z: M.cz(c), a: c, b: c + 1, big: false });
    if (M.open[c] & 4) dots.push({ x: M.cx(c), z: M.cz(c) + CELL / 2, a: c, b: c + M.w, big: false });
  }
  if (esc) S.par = Math.round(15 + dots.length * 1.5);
  else { S.time = Math.round(15 + (dots.length * CELL / 2) / (S.spd * S.foes) * 2.5); S.par = Math.round(S.time * 0.55); }
  const out = { M, S, me, foes, dots };
  layouts.set(key, out);
  return out;
}

// 설정 화면의 작은 미로 그림 (SVG): 벽 · 점 · 큰 점 · 상대 · 나
export function mazeSvg(role, n, col) {
  const { M, foes, me, dots } = layoutOf(role, n), { w, h, open } = M, u = 10, p = 3;
  let d = `M${p} ${p}h${w * u}v${h * u}h${-w * u}z`;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const o = open[j * w + i], x = p + i * u, y = p + j * u;
    if (j > 0 && !(o & 1)) d += `M${x} ${y}h${u}`;
    if (i > 0 && !(o & 8)) d += `M${x} ${y}v${u}`;
  }
  const X = (x) => (p + (x / CELL + w / 2) * u).toFixed(1), Y = (z) => (p + (z / CELL + h / 2) * u).toFixed(1);
  const dot = (c, r, f) => `<circle cx="${X(M.cx(c))}" cy="${Y(M.cz(c))}" r="${r}" fill="${f}"/>`;
  const pts = dots.map((q) => `<circle cx="${X(q.x)}" cy="${Y(q.z)}" r="${q.big ? 1.9 : 0.75}" fill="${q.big ? "#35ff7a" : "#ffe08a"}"/>`).join("");
  const vw = w * u + p * 2, vh = h * u + p * 2;
  return `<svg class="mzmap" viewBox="0 0 ${vw} ${vh}" style="aspect-ratio:${vw}/${vh}" aria-hidden="true"><path d="${d}" fill="none" stroke="#7d8bb5" stroke-width="1.3" stroke-linecap="round"/>${pts}`
    + foes.map((c) => dot(c, 2.2, role === "esc" ? "#ff4a5a" : "#ffb02e")).join("") + dot(me, 2.5, col) + `</svg>`;
}
