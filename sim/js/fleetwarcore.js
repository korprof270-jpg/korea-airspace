// 함대전 (미션 모드 "fleetwar") — 규칙만 둔다. 화면·3D 와 무관 (fleetwarui.js · fleetwarholo.js · fleetwarmap.js 가 쓴다)
//  · 태양계 행성 7개(Mercury … Neptune)를 하나씩 점령한다. 열린 행성 = 아직 점령하지 않은 행성 가운데 안쪽 두 곳. 바깥으로 갈수록 적이 세다(위협 1~7)
//  · 행성 하나 = 한 판. 세로로 긴 육각 타일 맵(28 × 90 = 2520칸) 하나가 통째로 이어진 지형이고, 행성마다 생김새가 다르다(시드 고정 절차 생성)
//    아군은 아래(줄 번호가 큰 쪽), 적은 위에서 시작한다. 타일마다 종류(이동 · 은폐 · 사거리 · 피해 · 초당 내구 · 기뢰 · 통행 불가)와 고도가 있다
//    고도: 높은 곳에서 쏘면 사거리가 늘고(낮은 곳에서 올려 쏘면 준다) · 사이에 높은 능선이 있으면 서로 보이지 않는다 · 오르막은 길 찾기 비용이 든다
//  · 편대 = 주 전함 1척 + 기함 8척. 기함마다 드론 편대(sq 0~1)가 딸린다 — 드론은 따로 세지 않고 편대 단위로 화력이 줄고 는다
//  · 턴제: 배치(시작 구역 안에서 자리를 바꾼다) → [명령 단계(멈춘 채 이동·공격·카드) → 실행(TURN_T 초 동안 저절로 이동·교전)] 을 턴 한도까지 되풀이
//    안개: 내 함선의 시야 안만 보인다. 한 번 본 타일은 흐리게 남고, 적 함선은 지금 시야 안에 있을 때만 보인다
//  · 승리: 적 주 전함 격침. 패배: 내 주 전함 격침. 턴이 다 되면 남은 전력으로 판정
//    이기면 그 행성 점령. 지면 지휘력이 하나 줄고, 0 이 되면 전쟁이 끝난다
//  · 전술 카드: 덱에서 네 장을 뽑아 손에 든다. 명령 단계에 에너지로 쓰고(지점을 고르는 카드는 맵의 타일을 누른다), 쓴 자리는 덱에서 다시 채운다
//  · 적 태세: 정찰(본대는 기다리고 정찰선만 돈다) · 집결(가운데로 모였다가 친다) · 공격(주 전함까지 밀고 온다). 행성 위협이 높을수록 공격적이다
//  · 저장: records.fleetwar (v 6 — 예전 저장은 버린다). 전투는 턴이 시작될 때마다 st.bat 에 담아 둔다(이어 하기)
import { records, save } from "./config.js";

export const VER = 6, MW = 28, MH = 90, NT = MW * MH, SX = Math.sqrt(3), SZ = 1.5, NFL = 8, DEPLOY_ROWS = 9;
export const XM = (MW - 0.5) * SX, ZM = (MH - 1) * SZ;
export const DIFFS = [["easy", "쉬움"], ["normal", "보통"], ["hard", "어려움"]];
const DK = { easy: { n: 1, lives: 5, tac: 0, tk: 1.35 }, normal: { n: 1.45, lives: 4, tac: 0, tk: 1 }, hard: { n: 1.72, lives: 3, tac: 1, tk: 0.75 } };
export const TURN_T = 9, HIDE_R = 3.6, AREA = 4.3, LEASH = 9, K_DMG = 0.46, RIDGE = 0.9;
export const E_MAX = 6, E_START = 3, E_RATE = 4.5, HAND = 4, REFILL = 3;
export const DECK_MAX = 14, UP_COST = [4, 6, 9, 12];
export const turnsOf = (p) => 24 + p;

// 타일 지형: spd 이동 · rng 사거리 · dout 주는 피해 · din 받는 피해 · rate 공격 속도 · regen 초당 내구(비율, 음수면 깎인다) · hide 은폐 · mine 기뢰 · block 통행 불가 · dh 고도 보정
export const TT = {
  open: { name: "열린 궤도", txt: "효과 없음" },
  lane: { name: "궤도 항로", txt: "이동 +45%", spd: 1.45 },
  glare: { name: "태양 섬광", txt: "사거리 −25%", rng: 0.75, dh: 0.5 },
  heat: { name: "열기 지대", txt: "초당 내구 −1%", regen: -0.01, dh: -0.4 },
  shade: { name: "그늘", txt: "받는 피해 −20% · 은폐", din: 0.8, hide: 1, dh: -0.5 },
  acid: { name: "산성 구름", txt: "받는 피해 +20%", din: 1.2, dh: -0.35 },
  cloud: { name: "짙은 구름", txt: "은폐 · 사거리 −15%", hide: 1, rng: 0.85, dh: 0.45 },
  relay: { name: "중계 위성", txt: "사거리 +25%", rng: 1.25, dh: 0.9 },
  dust: { name: "먼지 폭풍", txt: "주는 피해 −25% · 은폐", dout: 0.75, hide: 1, dh: 0.4 },
  storm: { name: "가스 폭풍", txt: "주는 피해 −20% · 초당 내구 −0.8%", dout: 0.8, regen: -0.008, dh: 0.75 },
  magnet: { name: "자기권", txt: "공격 속도 −20%", rate: 0.8 },
  debris: { name: "고리 잔해", txt: "받는 피해 −25% · 이동 −30%", din: 0.75, spd: 0.7, dh: 0.4 },
  mine: { name: "기뢰밭", txt: "들어서면 피해" , mine: 1 },
  ice: { name: "얼음 구름", txt: "이동 −35% · 공격 속도 −15%", spd: 0.65, rate: 0.85, dh: 0.6 },
  well: { name: "중력 우물", txt: "이동 −55%", spd: 0.45, dh: -1.5 },
  dock: { name: "수리 정거장", txt: "초당 내구 +1.5%", regen: 0.015 },
  rock: { name: "암석대", txt: "지나갈 수 없다", block: 1, dh: 1.5 },
};
export const TK = Object.keys(TT), TI = Object.fromEntries(TK.map((k, i) => [k, i]));
// 행성: r = 성계도 위 반지름
export const PLANETS = [
  { name: "Mercury", km: 4879, r: 0.55 },
  { name: "Venus", km: 12104, r: 0.88 },
  { name: "Earth", km: 12756, r: 0.92 },
  { name: "Mars", km: 6792, r: 0.68 },
  { name: "Jupiter", km: 142984, r: 1.8 },
  { name: "Saturn", km: 120536, r: 1.45 },
  { name: "Neptune", km: 49528, r: 1.12 },
];

// ── 육각 격자 (뾰족한 쪽이 위 · 홀수 줄이 반 칸 오른쪽) ── 타일 i = 줄 × MW + 칸. 유닛 좌표는 월드(x 오른쪽 · z 아래)
export const tcol = (i) => i % MW, trow = (i) => (i / MW) | 0;
export const tileX = (i) => (tcol(i) + (trow(i) & 1) * 0.5) * SX, tileZ = (i) => trow(i) * SZ;
export function tileAt(x, z) {
  const r0 = Math.round(z / SZ); let best = 0, bd = 1e9;
  for (let r = Math.max(0, r0 - 1); r <= Math.min(MH - 1, r0 + 1); r++) { const c = Math.max(0, Math.min(MW - 1, Math.round(x / SX - (r & 1) * 0.5))), d = (x - (c + (r & 1) * 0.5) * SX) ** 2 + (z - r * SZ) ** 2; if (d < bd) { bd = d; best = r * MW + c; } }
  return best;
}
export function hexDist(a, b) { const ra = trow(a), rb = trow(b), xa = tcol(a) - ((ra - (ra & 1)) >> 1), xb = tcol(b) - ((rb - (rb & 1)) >> 1), dx = xa - xb, dz = ra - rb; return Math.max(Math.abs(dx), Math.abs(dz), Math.abs(dx + dz)); }
const NBR = [[[1, 0], [0, -1], [-1, -1], [-1, 0], [-1, 1], [0, 1]], [[1, 0], [1, -1], [0, -1], [-1, 0], [0, 1], [1, 1]]];
const NB = Array.from({ length: NT }, (_, i) => { const c = tcol(i), r = trow(i), o = []; for (const [dc, dr] of NBR[r & 1]) { const C = c + dc, R = r + dr; if (C >= 0 && R >= 0 && C < MW && R < MH) o.push(R * MW + C); } return o; });
const TXA = Float32Array.from({ length: NT }, (_, i) => tileX(i)), TZA = Float32Array.from({ length: NT }, (_, i) => tileZ(i));

// ── 지형 생성 (행성마다 한 번 · 시드 고정) ──
const hsh = (x, y, s) => { let n = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1274126177); n = Math.imul(n ^ (n >>> 13), 1103515245); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
function vn(x, y, s) { const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy), a = hsh(xi, yi, s), b = hsh(xi + 1, yi, s), c = hsh(xi, yi + 1, s), d = hsh(xi + 1, yi + 1, s); return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy; }
const fbm = (x, y, s) => vn(x, y, s) * 0.62 + vn(x * 2.1, y * 2.1, s + 17) * 0.28 + vn(x * 4.3, y * 4.3, s + 41) * 0.1;
const RINGB = ["debris", "debris", "lane", "debris", "dense", "open", "mine", "debris", "open", "debris", "lane", "dense"];
const PI = Math.PI;
// c = { x, z(월드) · u(0~1 가로) · w(세로, 화면 하나 = 1 · 0~6.4) · n(k, 크기) 잡음 · h(k) 칸마다 난수 · lane(u0, 진폭, 굽이, 위상) 세로로 굽이치는 항로 }
const GEN = [
  // Mercury: 크레이터 봉우리(암석)와 그 그늘 · 볕에 바랜 고원(섬광) · 갈라진 열기 지대
  (c) => { const s = c.n(3, 4.6); return s > 0.73 ? "rock" : s > 0.645 ? "shade" : c.n(1, 8) > 0.63 ? "glare" : c.n(2, 4) > 0.67 ? "heat" : c.lane(0.3, 0.12, 2.2, 0.5) || c.lane(0.74, 0.1, 1.6, 2.4) ? "lane" : "open"; },
  // Venus: 두꺼운 구름이 뒤덮고, 사이사이 산성 구름
  (c) => (c.lane(0.5, 0.2, 2.6, 2) ? "lane" : c.n(1, 6) > 0.535 ? "cloud" : c.n(2, 4.2) > 0.64 ? "acid" : "open"),
  // Earth: 중계 위성 무리 · 둥근 기뢰 띠 · 비스듬한 달 그늘 · 우주 쓰레기
  (c) => { const d = Math.hypot(c.x - 24, (c.z - 62) * 0.8); return c.n(5, 3.2) > 0.72 ? "relay" : Math.abs(d - 15) < 1.2 && c.h(1) < 0.6 ? "mine" : Math.abs(c.w - 1.2 - c.u * 1.5) < 0.18 || Math.abs(c.w - 4.6 + c.u * 1.2) < 0.14 ? "shade" : c.n(2, 4) > 0.68 ? "debris" : c.lane(0.26, 0.1, 2.4, 1) || c.lane(0.76, 0.1, 2, 3) ? "lane" : "open"; },
  // Mars: 넓은 먼지 폭풍 · 암석대(메사)와 그늘 · 기뢰 · 협곡 항로
  (c) => { const s = c.n(3, 4.2); return s > 0.735 ? "rock" : s > 0.67 ? "shade" : c.lane(0.5, 0.22, 1.8, 4) ? "lane" : c.n(1, 6.5) > 0.545 ? "dust" : c.n(4, 3) > 0.69 && c.h(2) < 0.65 ? "mine" : "open"; },
  // Jupiter: 가로로 흐르는 폭풍 띠 · 대적점(가운데는 중력 우물) · 자기권 · 띠를 가로지르는 제트 기류(항로)
  (c) => { const e = Math.hypot((c.u - 0.58) / 0.3, (c.w - 3.3) / 0.62), b = Math.sin((c.w + 0.08 * Math.sin(c.u * 9)) * PI * 2.6 + 0.6); return e < 0.42 ? "well" : e < 1 ? "storm" : c.lane(0.2, 0.08, 3, 1) ? "lane" : b > 0.5 && c.n(1, 5) > 0.36 ? "storm" : c.n(2, 5) > 0.6 ? "magnet" : c.n(3, 3) > 0.76 ? "well" : "open"; },
  // Saturn: 비스듬히 지나가는 고리 — 잔해 띠 · 틈(항로) · 빽빽한 띠(얼음 덩어리) · 기뢰 띠 · 양치기 위성의 중력 우물
  (c) => { const d = Math.hypot(c.x + 60, c.z - 160), b = RINGB[Math.floor((d - 30) / 3.4) % RINGB.length], m = Math.min(Math.hypot(c.x - 36, c.z - 40), Math.hypot(c.x - 10, c.z - 92)); return m < 0.9 ? "rock" : m < 2.9 ? "well" : c.lane(0.55, 0.16, 2.2, 0.7) ? "lane" : b === "lane" ? "lane" : b === "debris" ? (c.h(1) < 0.06 ? "rock" : c.n(1, 3) > 0.3 ? "debris" : "open") : b === "dense" ? (c.h(2) < 0.3 ? "rock" : "debris") : b === "mine" ? (c.h(3) < 0.42 ? "mine" : "open") : "open"; },
  // Neptune: 얼음 구름(얼음 기둥) · 암모니아 구름 · 비스듬한 폭풍 띠 · 검은 점(중력 우물)
  (c) => { const sb = Math.min(Math.abs(c.w - (1.2 + 1.1 * c.u + 0.12 * Math.sin(c.u * 13))), Math.abs(c.w - (4.9 - 0.9 * c.u + 0.1 * Math.sin(c.u * 9)))), e = Math.hypot((c.u - 0.36) / 0.2, (c.w - 3.3) / 0.36), i = c.n(1, 6); return e < 1 ? "well" : sb < 0.13 ? "storm" : i > 0.555 ? (i > 0.7 && c.h(1) < 0.55 ? "rock" : "ice") : c.n(2, 4.5) > 0.63 ? "cloud" : c.lane(0.78, 0.1, 2, 1) ? "lane" : "open"; },
];
// 바탕 고도: [진폭, 잡음 크기, 모양] — 모양: 계단(메사) · 띠(가로 구름 띠) · 고리 이랑
const HG = [[2.2, 5.5, 0], [1.5, 7, 0], [1.0, 6, 0], [2.5, 8, 1], [1.3, 7, 2], [0.8, 5, 3], [1.7, 6, 0]];
const START = (MH - 5) * MW + 13, BASES = [4 * MW + 5, 4 * MW + 14, 4 * MW + 22];
const MC = [];
// 행성 p 의 맵: { t: 타일 지형 번호, h: 타일 고도(월드 길이), start: 내 시작 타일, bases: 적 본진 후보 셋 }
export function map(p) {
  if (MC[p]) return MC[p];
  const t = new Uint8Array(NT), h = new Float32Array(NT), W0 = 14 * SZ;
  const HP = HG[p], base = (x, z) => {
    let e = fbm(x / HP[1] + 7.1, z / HP[1] + 3.7, p * 100 + 90);
    if (HP[2] === 1) e = Math.floor(e * 4.5) / 4.5 * 0.75 + e * 0.25;
    else if (HP[2] === 2) e = e * 0.6 + 0.5 * (0.5 + 0.5 * Math.sin((z / W0 + 0.08 * Math.sin((x / XM) * 9)) * PI * 2.6 + 0.6));
    else if (HP[2] === 3) e = e * 0.6 + 0.9 * (0.5 + 0.5 * Math.sin(((Math.hypot(x + 60, z - 160) - 30) / 3.4) * PI));
    return e * HP[0];
  };
  for (let i = 0; i < NT; i++) {
    const x = TXA[i], z = TZA[i], col = tcol(i), row = trow(i);
    const c = { x, z, u: x / XM, w: z / W0, n: (k, sc) => fbm(x / sc + 31.7, z / sc + 11.3, p * 100 + k), h: (k) => hsh(col, row, p * 100 + k + 50),
      lane: (u0, amp, fr, ph) => Math.abs(x - (u0 + amp * Math.sin((z / ZM) * fr * 2 * PI + ph)) * XM) < 0.95 };
    t[i] = TI[GEN[p](c)];
  }
  // 시작 구역과 적 본진 후보 둘레는 비운다 · 수리 정거장 셋(내 시작점 뒤 · 가운데 어딘가 둘)
  for (let i = 0; i < NT; i++) { const r = trow(i); if (r >= MH - DEPLOY_ROWS && TT[TK[t[i]]].block) t[i] = TI.open; if (r < 8 && TT[TK[t[i]]].block) t[i] = TI.open; }
  for (const b of [START, ...BASES]) for (let i = 0; i < NT; i++) if (hexDist(i, b) <= 2) t[i] = TI.open;
  const dock = [START + 2 * MW]; t[dock[0]] = TI.dock;
  for (let k = 0; k < 2; k++) { const mid = (28 + k * 26 + ((hsh(p, k, 7) * 9) | 0)) * MW + 5 + ((hsh(p, k + 2, 7) * 18) | 0); for (const j of NB[mid]) if (TT[TK[t[j]]].block) t[j] = TI.open; t[mid] = TI.dock; dock.push(mid); }
  const M = (MC[p] = { p, t, h, start: START, bases: BASES, dock });
  // 본진 후보까지 길이 막혔으면 곧게 뚫는다
  for (const b of BASES) if (!pathOn(M, null, START, b)) { for (let k = 0; k <= 160; k++) { const j = tileAt(TXA[START] + (TXA[b] - TXA[START]) * k / 160, TZA[START] + (TZA[b] - TZA[START]) * k / 160); if (TT[TK[t[j]]].block) t[j] = TI.open; } }
  // 고도: 바탕 잡음 + 지형 보정 → 한 번 고르게(암석은 뾰족하게 둔다)
  const raw = new Float32Array(NT);
  for (let i = 0; i < NT; i++) { const T = TT[TK[t[i]]], k = TK[t[i]]; let e = base(TXA[i], TZA[i]); if (k === "lane") e *= 0.35; else if (k === "dock") e = e * 0.5 + 0.3; e += (T.dh || 0) + (k === "rock" ? hsh(tcol(i), trow(i), p + 9) * 1.5 : k === "ice" ? hsh(tcol(i), trow(i), p + 9) * 0.5 : 0); raw[i] = e; }
  for (let i = 0; i < NT; i++) { let s = 0; for (const j of NB[i]) s += raw[j]; const k = TK[t[i]] === "rock" ? 0.2 : 0.42; h[i] = Math.max(-1.6, raw[i] * (1 - k) + (s / NB[i].length) * k); }
  return M;
}
export const tileType = (M, i) => TT[TK[M.t[i]]];
export const inDeploy = (M, i) => i >= 0 && i < NT && trow(i) >= MH - DEPLOY_ROWS && !TT[TK[M.t[i]]].block;
// 두 점 사이에 둘보다 높은 능선이 있으면 false
function los(M, ax, az, bx, bz, top) {
  const d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / 1.3);
  for (let k = 1; k < n; k++) if (M.h[tileAt(ax + (bx - ax) * k / n, az + (bz - az) * k / n)] > top + RIDGE) return false;
  return true;
}
// 길 찾기(A*): 타일 비용 = 1 / 이동 배율 · 깎이는 지대 +1.5 · 기뢰 +5 · 오르막. 돌려주는 값 = 지나갈 타일들(출발 타일 빼고), 길이 없으면 null
function pathOn(M, mine, a, b) {
  if (a === b) return [];
  const t = M.t, H = M.h; if (TT[TK[t[b]]].block) return null;
  const g = new Float32Array(NT).fill(1e9), from = new Int16Array(NT).fill(-1), done = new Uint8Array(NT), open = [a]; g[a] = 0;
  while (open.length) {
    let bi = 0, bf = 1e9; for (let k = 0; k < open.length; k++) { const f = g[open[k]] + hexDist(open[k], b) * 0.69; if (f < bf) { bf = f; bi = k; } }
    const cur = open[bi]; open[bi] = open[open.length - 1]; open.pop();
    if (cur === b) { const out = []; for (let k = b; k !== a; k = from[k]) out.push(k); return out.reverse(); }
    if (done[cur]) continue; done[cur] = 1;
    for (const j of NB[cur]) {
      if (done[j]) continue; const T = TT[TK[t[j]]]; if (T.block) continue;
      const c = g[cur] + 1 / (T.spd || 1) + (T.regen < 0 ? 1.5 : 0) + (T.mine && (!mine || mine[j]) ? 5 : 0) + Math.max(0, H[j] - H[cur]) * 0.4;
      if (c < g[j]) { if (g[j] > 1e8) open.push(j); g[j] = c; from[j] = cur; }
    }
  }
  return null;
}
// 타일 a 에서 가까운 순서로 지나갈 수 있는 타일 n 개 — 서로 gap 칸 이상 떨어지게 (여럿이 한곳으로 갈 때 자리를 나눈다)
function spots(M, a, n, gap = 2, ok = null) {
  const out = [], seen = new Uint8Array(NT), q = [a]; seen[a] = 1;
  for (let h = 0; h < q.length && out.length < n; h++) { const i = q[h]; if (!TT[TK[M.t[i]]].block && (!ok || ok(i)) && out.every((o) => hexDist(o, i) >= gap)) out.push(i); for (const j of NB[i]) if (!seen[j]) { seen[j] = 1; q.push(j); } }
  return out;
}

// 함선: 내구 · 속도(초당 월드 길이) · 시야 · 무장[종류 · 피해 · 재장전 · 사거리 · 발 수]. 기함의 wing = 드론 편대 공격(편대 전력 sq 에 따라 피해가 달라진다)
export const SHIPS = {
  bb: { name: "주 전함", hp: 2300, spd: 1.45, sight: 9.5, w: [{ k: "beam", dmg: 54, cd: 2.1, rng: 7.5 }, { k: "msl", dmg: 44, cd: 4.4, rng: 8.5, n: 6 }] },
  fl: { name: "기함", hp: 430, spd: 2.1, sight: 8.5, w: [{ k: "gun", dmg: 11, cd: 1.1, rng: 5.2 }, { k: "wing", dmg: 30, cd: 3.3, rng: 6.5, n: 1 }] },
};
export const UPS = { hull: { name: "전함 선체", txt: "주 전함 내구 +20%" }, gun: { name: "전함 주포", txt: "주 전함 피해 +20%" }, fl: { name: "기함 개장", txt: "기함 내구·피해 +15%" }, wing: { name: "드론 편대", txt: "편대 피해 +15% · 보충 +30%" } };
// 전술 카드: cost 에너지 · rar 0 일반 1 희귀 2 영웅 · pt 1 = 맵의 지점을 골라 쓴다. 단계마다 효과 +25%
export const CARDS = {
  focus: { name: "집중 포화", cost: 1, rar: 0, pt: 1, txt: "지점의 적에게 피해 +30% · 1턴" },
  guard: { name: "방어 진형", cost: 1, rar: 0, txt: "받는 피해 −35% · 1턴" },
  ping: { name: "정찰 신호", cost: 1, rar: 0, pt: 1, txt: "지점 둘레 시야 · 1턴" },
  move: { name: "긴급 기동", cost: 1, rar: 0, txt: "이동 +70% · 1턴" },
  repair: { name: "긴급 수리", cost: 2, rar: 1, txt: "함선 내구 18% 회복 · 편대 보충" },
  emp: { name: "EMP", cost: 2, rar: 1, pt: 1, txt: "지점의 적 4초 정지" },
  salvo: { name: "미사일 사격", cost: 2, rar: 1, pt: 1, txt: "지점의 적 4척에 피해" },
  boost: { name: "드론 과부하", cost: 2, rar: 1, txt: "기함 공격 속도 +40% · 1턴" },
  wall: { name: "방벽", cost: 2, rar: 2, txt: "주 전함 보호막 · 1턴" },
  orbit: { name: "궤도 포격", cost: 3, rar: 2, pt: 1, txt: "잠시 뒤 지점에 큰 피해" },
};
export const CKEYS = Object.keys(CARDS), RAR = ["일반", "희귀", "영웅"], CARD_BUY = [2, 4, 6];
const START_DECK = ["focus", "focus", "guard", "guard", "ping", "move", "repair", "salvo"];
export const STANCE = { scout: { name: "정찰" }, rally: { name: "집결" }, attack: { name: "공격" } };
// 태세 수치: scout 정찰선 수 · guard 본진에 남는 기함 · rallyT 접촉이 없어도 움직이기 시작하는 때 · wait 집결 시간 · bb 주 전함도 나선다
const SP = { scout: { scout: 2, guard: 2, rallyT: 72, wait: 20, bb: 0 }, rally: { scout: 1, guard: 1, rallyT: 36, wait: 18, bb: 0 }, attack: { scout: 0, guard: 0, rallyT: 10, wait: 10, bb: 1 }, auto: { scout: 0, guard: 0, rallyT: 0, wait: 0, bb: 1 } };
const FOE_CARDS = [["guard", "focus"], ["guard", "focus", "repair"], ["focus", "repair", "salvo", "guard"], ["salvo", "emp", "repair", "boost"], ["salvo", "emp", "boost", "wall", "repair"], ["emp", "salvo", "boost", "wall", "orbit"], ["orbit", "emp", "salvo", "wall", "boost", "repair"]];
const FOE_K = [0.8, 0.86, 0.92, 0.97, 1, 1.0, 1.03], FOE_TAC = [1, 1, 2, 2, 3, 3, 4], FOE_UP = [0, 1, 1, 2, 2, 2, 3], FOE_ST = [[6, 1, 0], [5, 2, 0], [3, 4, 1], [2, 4, 2], [1, 4, 3], [0, 3, 4], [0, 2, 5]];

// ── 난수 (저장 상태의 seed 를 굴린다) ──
function rnd(o) { let t = (o.seed = (o.seed + 0x6d2b79f5) | 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
const ri = (o, n) => (rnd(o) * n) | 0;
function wpick(o, keys, w) { let s = 0; for (const x of w) s += x; let v = rnd(o) * s; for (let i = 0; i < keys.length; i++) if ((v -= w[i]) < 0) return keys[i]; return keys[keys.length - 1]; }
function shuffle(o, a) { for (let i = a.length - 1; i > 0; i--) { const j = ri(o, i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }

// ── 저장 ──
export function load() { const s = records.fleetwar; return s && s.v === VER ? s : null; }
export function store(s) { records.fleetwar = s; save(); }
export function clear() { delete records.fleetwar; save(); }

export function newState(diff = "normal", seed = (Math.random() * 2 ** 31) | 0) {
  const st = { v: VER, diff: DK[diff] ? diff : "normal", seed, gold: 8, lives: 0, done: [0, 0, 0, 0, 0, 0, 0], rounds: [0, 0, 0, 0, 0, 0, 0], at: -1, foeAt: -1,
    fleet: { up: { hull: 0, gun: 0, fl: 0, wing: 0 } }, deck: START_DECK.map((k) => ({ k, lv: 1 })), cshop: [], foe: null, dep: null, bat: null, last: null, stats: { won: 0, lost: 0, rounds: 0 }, over: "", paid: 0 };
  st.lives = DK[st.diff].lives;
  return st;
}
export const maxLives = (st) => DK[st.diff].lives;
export const conquered = (st) => st.done.reduce((a, b) => a + b, 0);
// 열린 행성: 점령하지 않은 행성 가운데 안쪽 두 곳
export function isOpen(st, i) { if (st.done[i] || st.over) return false; let n = 0; for (let j = 0; j < i; j++) if (!st.done[j]) n++; return n < 2; }

// ── 판 준비 ──
function rollCards(st) { const w = CKEYS.map((k) => [5, 3, 1.2][CARDS[k].rar]); st.cshop = [wpick(st, CKEYS, w), wpick(st, CKEYS, w)]; }
// 적 편대: 강화 · 태세 · 본진 자리(후보 셋 가운데 하나) · 전술
function genFoe(st, p) {
  const K = DK[st.diff], lv = Math.max(0, FOE_UP[p] - (st.diff === "easy" ? 1 : 0)), pool = FOE_CARDS[p], tac = [];
  for (let i = 0, n = FOE_TAC[p] + K.tac; i < n; i++) tac.push({ k: pool[ri(st, pool.length)], t: 3 + i * 11 + ri(st, 5), lv: p >= 5 ? 2 : 1 });
  return { seed: ri(st, 1e9), up: { hull: lv, gun: lv, fl: Math.max(0, lv - 1), wing: Math.max(0, lv - 1) }, stance: wpick(st, ["scout", "rally", "attack"], FOE_ST[p]), base: ri(st, 3), tac };
}
function genRound(st, p) { st.foe = genFoe(st, p); st.foeAt = p; st.dep = null; st.bat = null; rollCards(st); }
// 행성으로 들어간다 / 성계도로 나온다
export function enter(st, p) { if (!isOpen(st, p)) return "아직 갈 수 없습니다"; st.at = p; if (st.foeAt !== p || !st.foe) genRound(st, p); return ""; }
export function leave(st) { st.at = -1; st.bat = null; }

// ── 편대 구성 (돌려주는 값: 안 되면 까닭, 되면 "") ──
export const upCost = (st, k) => UP_COST[st.fleet.up[k]] || 0;
export function upgrade(st, k) { const c = upCost(st, k); if (!c) return "최대 단계입니다"; if (st.gold < c) return "골드가 모자랍니다"; st.gold -= c; st.fleet.up[k]++; return ""; }
export const cardUpCost = (c) => (c.lv >= 3 ? 0 : 3 + c.lv * 2 + CARDS[c.k].rar);
export function cardUp(st, i) { const c = st.deck[i]; if (!c) return ""; const n = cardUpCost(c); if (!n) return "최대 단계입니다"; if (st.gold < n) return "골드가 모자랍니다"; st.gold -= n; c.lv++; return ""; }
export function cardBuy(st, slot) { const k = st.cshop[slot]; if (!k) return ""; const n = CARD_BUY[CARDS[k].rar]; if (st.deck.length >= DECK_MAX) return "덱이 가득 찼습니다"; if (st.gold < n) return "골드가 모자랍니다"; st.gold -= n; st.cshop[slot] = null; st.deck.push({ k, lv: 1 }); return ""; }

// ── 전투 ──
// 유닛: { id, side, k: "bb" | "fl", x, z, hp, max, spd, sight, w: [무장], sq(드론 편대 전력 0~1 · 기함만), path: [타일…], dest, ax·az(머무는 자리), am(가다가 적이 사거리에 들면 멈춰 싸운다), atk(쫓을 적), tgt, seen(상대에게 보인다), … }
function mkShip(B, side, k, tile, up, n) {
  const S = SHIPS[k], hk = (k === "bb" ? 1 + 0.2 * up.hull : 1 + 0.15 * up.fl) * n, dk = (k === "bb" ? 1 + 0.2 * up.gun : 1 + 0.15 * up.fl) * n, id = B.units.length;
  const u = { id, side, k, x: TXA[tile], z: TZA[tile], ti: tile, hp: S.hp * hk, max: S.hp * hk, spd: S.spd, sight: S.sight, rng: S.w[0].rng, sq: k === "fl" ? 1 : 0, sqK: 1 + 0.3 * (up.wing || 0),
    w: S.w.map((w, i) => ({ k: w.k, dmg: w.dmg * dk * (w.k === "wing" ? 1 + 0.15 * (up.wing || 0) : 1), cd: w.cd, rng: w.rng, n: w.n || 1, t: 0.6 + ((id * 7 + i * 3) % 10) * 0.12 })),
    path: [], dest: tile, ax: TXA[tile], az: TZA[tile], am: false, atk: -1, chase: false, cap: 0, tgt: -1, seen: false, alive: true, rt: (id % 5) * 0.1, ct: 0, stun: 0, shield: 0, shT: 0, rev: -9, fire: -9, hitT: -9, hx: 0, hz: side ? 1 : -1 };
  B.units.push(u); return u;
}
// 진형: 주 전함 뒤 가운데, 기함은 앞으로 부채꼴. f = 앞쪽 줄 방향(−1 위 · 1 아래)
const FORM = [[-3, 2], [3, 2], [-6, 1], [6, 1], [-2, 4], [2, 4], [-8, 3], [8, 3]];
function formation(M, home, f, ok) {
  const c0 = tcol(home), r0 = trow(home), used = [home], out = [home];
  for (const [dc, dr] of FORM) { const c = Math.max(1, Math.min(MW - 2, c0 + dc)), r = Math.max(1, Math.min(MH - 2, r0 + dr * f)); const s = spots(M, r * MW + c, 1, 1, (i) => !used.includes(i) && (!ok || ok(i)))[0]; used.push(s); out.push(s); }
  return out;
}
// st 의 지금 편대로 전투를 만든다(배치 단계에서 멈춰 있다). quiet = 화면 이벤트를 쌓지 않는다(자동 판정용)
export function newBattle(st, quiet = false) {
  const p = st.at, F = st.foe, M = map(p), K = DK[st.diff];
  const B = { p, M, t: 0, tt: 0, turn: 0, turns: turnsOf(p), phase: "deploy", seed: (F.seed ^ 0x5bd1e995) | 0, units: [], ev: [], quiet, auto: false, over: null, energy: E_START, eT: 0, hand: [], pile: [], dis: [], refill: [], deck: st.deck.map((c) => ({ k: c.k, lv: c.lv })),
    buf: [{}, {}], pend: [], pings: [], tac: F.tac.map((t) => ({ k: t.k, t: t.t, lv: t.lv, done: false })), bb: [null, null], lost: [0, 0], used: 0, vis: new Uint8Array(NT), mine: new Uint8Array(NT), vt: 0, aiT: 0.5, stance: F.stance, visN: 0, ai: [null, null] };
  for (let i = 0; i < NT; i++) if (TT[TK[M.t[i]]].mine) B.mine[i] = 1;
  const put = (side, tiles, up, k) => { B.bb[side] = mkShip(B, side, "bb", tiles[0], up, k); for (let i = 1; i <= NFL; i++) mkShip(B, side, "fl", tiles[i], up, k); };
  const dep = st.dep && st.dep.length === NFL + 1 && new Set(st.dep).size === NFL + 1 && st.dep.every((i) => inDeploy(M, i)) ? st.dep : formation(M, M.start, -1, (i) => inDeploy(M, i));
  put(0, dep, st.fleet.up, 1);
  const base = M.bases[F.base % 3]; put(1, formation(M, base, 1), F.up, K.n * FOE_K[p]);
  const P1 = SP[F.stance], mkAi = (P, home, guess, tk) => ({ P: { ...P, rallyT: P.rallyT * tk, wait: P.wait * tk }, phase: P.rallyT ? "scout" : "attack", T: 0, home, guess, gi: 0, last: null, lastT: -99, contact: -1, rp: -1, tgt: -1, ot: -99, defT: -99 });
  B.ai[1] = mkAi(P1, base, [M.start, 58 * MW + 14, 40 * MW + 7, 40 * MW + 21], K.tk);
  B.ai[0] = mkAi(SP.auto, M.start, shuffle(B, M.bases.slice()), 1);
  B.hand = shuffle(B, st.deck.map((_, i) => i)); B.pile = B.hand.splice(HAND);
  while (B.hand.length < HAND) B.hand.push(-1);
  see(B);
  return B;
}
// 배치: 내 함선 id 를 시작 구역의 타일로 옮긴다(다른 함선이 있으면 자리를 바꾼다)
export function place(B, id, tile) {
  const u = B.units[id]; if (B.phase !== "deploy" || !u || u.side !== 0) return "";
  if (!inDeploy(B.M, tile)) return "시작 구역 밖입니다";
  const set = (v, i) => { v.x = v.ax = TXA[i]; v.z = v.az = TZA[i]; v.ti = v.dest = i; };
  const o = B.units.find((v) => v.side === 0 && v !== u && v.ti === tile); if (o) set(o, u.ti);
  set(u, tile); see(B); return "";
}
export const deployed = (B) => B.units.filter((u) => u.side === 0).map((u) => u.ti);
// 배치를 마치고 첫 명령 단계로
export function begin(B) { if (B.phase !== "deploy") return; B.phase = "cmd"; B.turn = 1; see(B); }
// 명령 단계 → 실행
export function execute(B) { if (B.phase !== "cmd" || B.over) return false; B.phase = "run"; B.tt = 0; return true; }
// 전투를 저장 상태에 담는다 / 꺼낸다 (턴 시작 시점)
const enc = (a) => { let s = ""; for (let i = 0; i < a.length; i++) s += a[i]; return s; };
export function snap(B) { const { M, vis, mine, ev: _e, bb, quiet: _q, ...r } = B; return JSON.parse(JSON.stringify({ ...r, vis: enc(vis), mine: enc(mine), bb: bb.map((u) => u.id) })); }
export function restore(st) {
  const s = st.bat; if (!s || s.p !== st.at || s.over) return null;
  try { const B = JSON.parse(JSON.stringify(s)); B.M = map(B.p); B.vis = Uint8Array.from(s.vis, Number); B.mine = Uint8Array.from(s.mine, Number); B.bb = s.bb.map((i) => B.units[i]); B.ev = []; B.quiet = false; B.auto = false; if (B.vis.length !== NT || !B.bb[0] || !B.bb[1]) return null; B.phase = "cmd"; B.tt = 0; return B; } catch (_) { return null; }
}
const ev = (B, e) => { if (!B.quiet) B.ev.push(e); };
const bufOn = (B, side, k) => { const b = B.buf[side][k]; return b && b.until > B.t ? b : null; };
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
function kill(B, u) {
  if (!u.alive) return;
  u.alive = false; u.hp = 0; u.sq = 0; u.path.length = 0; ev(B, { t: "die", id: u.id });
  if (u.k === "fl") B.lost[u.side]++; else B.over = { win: u.side === 1, why: "bb" };
}
function hurt(B, src, e, dmg) {
  let m = 1;
  if (src) {
    m = K_DMG;
    const sz = TT[TK[B.M.t[src.ti]]]; if (sz.dout) m *= sz.dout;
    const fc = bufOn(B, src.side, "focus"); if (fc && Math.hypot(e.x - fc.x, e.z - fc.z) <= AREA) m *= 1 + 0.3 * fc.p;
    src.rev = B.t + 1.5; src.fire = B.t;
  }
  const ez = TT[TK[B.M.t[e.ti]]]; if (ez.din) m *= ez.din;
  const gd = bufOn(B, e.side, "guard"); if (gd) m *= Math.max(0.3, 1 - 0.35 * gd.p);
  dmg *= m; e.hitT = B.t;
  if (e.shield > 0) { const a = Math.min(e.shield, dmg); e.shield -= a; dmg -= a; }
  e.hp -= dmg;
  if (e.hp <= 0) kill(B, e); else if (e.k === "fl") e.sq = Math.min(e.sq, e.hp / e.max + 0.25);
}
// 시야: 내 타일 안개(0 못 봄 · 1 본 적 있음 · 2 지금 보임)와 양쪽 유닛의 "상대에게 보인다"
function see(B) {
  const U = B.units, vis = B.vis, t = B.M.t, H = B.M.h; let n = 0;
  for (let i = 0; i < NT; i++) if (vis[i] === 2) vis[i] = 1;
  for (let k = B.pings.length - 1; k >= 0; k--) if (B.pings[k].until <= B.t) B.pings.splice(k, 1);
  const mark = (x, z, r) => { const r2 = r * r, i0 = Math.max(0, Math.floor((z - r) / SZ)) * MW, i1 = Math.min(MH, Math.ceil((z + r) / SZ) + 1) * MW; for (let i = i0; i < i1; i++) { const dx = TXA[i] - x, dz = TZA[i] - z; if (dx * dx + dz * dz <= r2) vis[i] = 2; } };
  for (const u of U) if (u.alive && u.side === 0) mark(u.x, u.z, u.sight);
  for (const q of B.pings) mark(q.x, q.z, q.r);
  for (let i = 0; i < NT; i++) if (vis[i]) n++;
  B.visN = n;
  const pg1 = bufOn(B, 1, "ping");
  for (const e of U) {
    if (!e.alive) continue;
    let s = e.rev > B.t; const hide = TT[TK[t[e.ti]]].hide;
    if (!s && e.side === 0 && pg1) s = true;
    if (!s && e.side === 1) for (const q of B.pings) if (Math.hypot(e.x - q.x, e.z - q.z) <= q.r) { s = true; break; }
    if (!s) for (const o of U) if (o.alive && o.side !== e.side && dist(o, e) <= (hide ? HIDE_R : o.sight) && los(B.M, o.x, o.z, e.x, e.z, Math.max(H[o.ti], H[e.ti]))) { s = true; break; }
    e.seen = s;
  }
}
function pick(B, u) {
  let best = -1, bs = 1e9; const fc = bufOn(B, u.side, "focus");
  for (const e of B.units) {
    if (!e.alive || e.side === u.side || !e.seen) continue;
    let s = dist(u, e); if (s > u.sight + 1) continue;
    if (fc && Math.hypot(e.x - fc.x, e.z - fc.z) <= AREA) s -= 3;
    if (s < bs) { bs = s; best = e.id; }
  }
  return best;
}
// 고도 차에 따른 사거리 배율: 높은 데서 내려 쏘면 늘고, 올려 쏘면 준다
export const highK = (M, a, b) => Math.max(0.88, Math.min(1.2, 1 + 0.07 * (M.h[a] - M.h[b])));
// 이동 명령: ids 의 함선을 tile 로(여럿이면 둘레 타일에 나눠 선다). o = { side, am, foe(쫓을 적 id), cap(속도 맞춤) }
export function order(B, ids, tile, o = {}) {
  const side = o.side || 0, L = ids.map((id) => B.units[id]).filter((u) => u && u.alive && u.side === side); if (!L.length || B.over) return 0;
  L.sort((a, b) => (a.k === "bb" ? 0 : 1) - (b.k === "bb" ? 0 : 1));
  const S = spots(B.M, tile, L.length, L.length > 1 ? 2 : 1), free = S.slice(); let n = 0;
  for (const u of L) {
    if (!free.length) break;
    let bi = 0; if (u.k !== "bb" || L.length === 1) { let bd = 1e9; free.forEach((s, i) => { const d = Math.hypot(TXA[s] - u.x, TZA[s] - u.z); if (d < bd) { bd = d; bi = i; } }); }
    const s = free.splice(bi, 1)[0], pth = pathOn(B.M, B.mine, u.ti, s); if (!pth) continue;
    u.path = pth; u.dest = s; u.ax = TXA[s]; u.az = TZA[s]; u.am = !!o.am; u.atk = o.foe >= 0 ? o.foe : -1; u.chase = false; u.cap = o.cap || 0; u.ct = 0; n++;
  }
  return n;
}
export const retreat = (B, ids) => order(B, ids, B.M.start);
// 멈춤: 가던 길을 버리고 제자리를 지킨다
export function halt(B, ids) { for (const id of ids) { const u = B.units[id]; if (u && u.alive && u.side === 0) { u.path.length = 0; u.atk = -1; u.chase = false; u.dest = u.ti; u.ax = u.x; u.az = u.z; } } }
// 카드 효과 (양쪽이 같이 쓴다). x·z = 지점
function effect(B, side, k, lv, x, z) {
  const p = 1 + 0.25 * (lv - 1), foe = (f) => { for (const e of B.units) if (e.alive && e.side !== side && Math.hypot(e.x - x, e.z - z) <= AREA) f(e); }, mine = (f) => { for (const e of B.units) if (e.alive && e.side === side) f(e); };
  const T1 = B.t + TURN_T + 0.05;
  ev(B, { t: "card", side, k, x, z });
  if (k === "focus") B.buf[side].focus = { until: T1, x, z, p };
  else if (k === "guard") B.buf[side].guard = { until: T1, p };
  else if (k === "ping") { if (side === 0) { B.pings.push({ x, z, r: 9.5 * Math.sqrt(p), until: T1 }); see(B); } else B.buf[1].ping = { until: T1, p }; }
  else if (k === "move") B.buf[side].move = { until: T1, p };
  else if (k === "repair") mine((e) => { e.hp = Math.min(e.max, e.hp + e.max * 0.18 * p); if (e.k === "fl") e.sq = Math.min(1, e.sq + 0.35 * p); });
  else if (k === "emp") foe((e) => { e.stun = Math.max(e.stun, (e.k === "bb" ? 2 : 4) * p); });
  else if (k === "salvo") { const L = []; foe((e) => L.push(e)); L.sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z)); for (const e of L.slice(0, 4)) { ev(B, { t: "missile", side, b: e.id }); hurt(B, null, e, 95 * p); } }
  else if (k === "boost") B.buf[side].boost = { until: T1, p };
  else if (k === "wall") { const b = B.bb[side]; if (b.alive) { b.shield = 420 * p; b.shT = T1; } }
  else if (k === "orbit") B.pend.push({ t: B.t + 2, side, x, z, p });
}
// 손패 i 의 카드를 쓴다(명령 단계에만). 지점 카드면 tile 이 있어야 한다
export function playCard(B, i, tile = -1) {
  if (B.over) return "";
  if (B.phase !== "cmd" && !B.auto) return "명령 단계에만 쓸 수 있습니다";
  const di = B.hand[i], c = di >= 0 && B.deck[di]; if (!c) return "";
  const C = CARDS[c.k];
  if (B.energy < C.cost) return "에너지가 모자랍니다";
  if (C.pt && !(tile >= 0 && tile < NT)) return "지점을 고르세요";
  B.energy -= C.cost; B.hand[i] = -1; B.dis.push(di); B.refill.push({ i, t: B.t + REFILL }); B.used++;
  effect(B, 0, c.k, c.lv, C.pt ? TXA[tile] : 0, C.pt ? TZA[tile] : 0);
  return "";
}
// ── 편대 판단 (적은 늘 · 내 쪽은 자동 진행일 때만). 1초에 한 번 ──
function roam(B, side) { for (let k = 0; k < 20; k++) { const i = (side ? 18 + ri(B, 54) : 8 + ri(B, 50)) * MW + 2 + ri(B, MW - 4); if (!TT[TK[B.M.t[i]]].block) return i; } return B.M.start; }
function think(B, side) {
  const A = B.ai[side], P = A.P, U = B.units, bb = B.bb[side]; if (!bb.alive) return;
  const fl = U.filter((u) => u.alive && u.side === side && u.k === "fl"), foes = U.filter((e) => e.alive && e.side !== side && e.seen);
  if (foes.length) { let f = foes.find((e) => e.k === "bb"); if (!f) { let bd = 1e9; for (const e of foes) { const d = dist(e, bb); if (d < bd) { bd = d; f = e; } } } A.last = { x: f.x, z: f.z }; A.lastT = B.t; if (A.contact < 0) A.contact = B.t; }
  // 본진이 위협받으면(주 전함 가까이에 적이 보이면) 흩어진 기함을 불러들인다. 위협이 사라지면 하던 일로 돌아간다
  if (!P.bb) {
    if (foes.some((e) => dist(e, bb) < 15)) { A.defT = B.t; if (B.t - A.ot > 4) { A.ot = B.t; A.tgt = -1; order(B, fl.map((u) => u.id), bb.ti, { side, am: true }); } return; }
    if (B.t - A.defT < 6) return;
  }
  const att = fl.slice(0, Math.max(0, fl.length - P.guard)), ids = att.map((u) => u.id);
  if (A.phase === "scout") {
    for (const u of fl.slice(0, P.scout)) if (!u.path.length && !u.chase) order(B, [u.id], roam(B, side), { side, am: true });
    if ((A.contact >= 0 && B.t - A.contact > 2) || B.t > P.rallyT) { A.phase = "rally"; A.T = B.t; A.rp = -1; }
  } else if (A.phase === "rally") {
    if (A.rp < 0) { const g = A.last ? tileAt(A.last.x, A.last.z) : A.guess[0], k = 0.3; A.rp = spots(B.M, tileAt(TXA[A.home] + (TXA[g] - TXA[A.home]) * k, TZA[A.home] + (TZA[g] - TZA[A.home]) * k), 1)[0]; order(B, ids, A.rp, { side, am: true }); }
    if (B.t - A.T > P.wait || att.every((u) => Math.hypot(u.x - TXA[A.rp], u.z - TZA[A.rp]) < 6)) { A.phase = "attack"; A.T = B.t; }
  } else if (A.phase === "attack") {
    if (!att.length && !P.bb) { A.phase = "defend"; return; }
    let tgt;
    if (A.last && B.t - A.lastT < 25) tgt = tileAt(A.last.x, A.last.z);
    else {
      const lead = P.bb ? bb : att[0] || bb;
      if (Math.hypot(lead.x - TXA[A.guess[A.gi]], lead.z - TZA[A.guess[A.gi]]) < 5.5) { A.gi++; if (A.gi >= A.guess.length) A.guess.push(roam(B, side)); }
      tgt = A.guess[A.gi];
    }
    if (tgt !== A.tgt || B.t - A.ot > 5) { A.tgt = tgt; A.ot = B.t; order(B, P.bb ? [bb.id, ...ids] : ids, tgt, { side, am: true, cap: P.bb ? bb.spd * 1.12 : 0 }); }
  }
}
// 자동 진행일 때 내 카드
function autoCards(B) {
  const bb = B.bb[0], foes = B.units.filter((e) => e.alive && e.side === 1 && e.seen), mine = B.units.filter((e) => e.alive && e.side === 0), hpK = mine.reduce((a, u) => a + u.hp, 0) / mine.reduce((a, u) => a + u.max, 0);
  const fight = foes.length && mine.some((u) => u.tgt >= 0 && B.t - u.fire < 2.5); let f = foes.find((e) => e.k === "bb") || foes[0];
  for (let i = 0; i < HAND; i++) {
    const di = B.hand[i]; if (di < 0) continue; const k = B.deck[di].k, C = CARDS[k]; if (B.energy < C.cost) continue;
    let ok = false, tile = -1;
    if (k === "repair") ok = hpK < 0.72; else if (k === "guard") ok = fight && B.t - bb.hitT < 2; else if (k === "wall") ok = B.t - bb.hitT < 2 && bb.hp < bb.max * 0.7 && bb.shield <= 0;
    else if (k === "boost") ok = fight; else if (k === "move") ok = !foes.length && B.t > 4 && !bufOn(B, 0, "move");
    else if (k === "ping") { ok = !foes.length && B.t > 15 && !B.pings.length; tile = B.ai[0].guess[Math.min(B.ai[0].guess.length - 1, B.ai[0].gi)]; }
    else if (k === "focus") { ok = fight && !bufOn(B, 0, "focus"); if (f) tile = f.ti; }
    else if (f) { ok = fight; tile = f.ti; }
    if (ok && !playCard(B, i, tile)) return;
  }
}

// 실행 단계를 dt 만큼 진행한다. 한 턴(TURN_T)이 차면 다음 명령 단계로 넘어가고, 턴 한도를 넘기면 남은 전력으로 판정한다
export function step(B, dt) {
  if (B.over || B.phase !== "run") return;
  B.t += dt; B.tt += dt;
  const U = B.units, M = B.M, mt = M.t;
  // 에너지 · 손패
  if (B.energy < E_MAX && (B.eT += dt) >= E_RATE) { B.eT -= E_RATE; B.energy++; }
  for (let i = B.refill.length - 1; i >= 0; i--) { const r = B.refill[i]; if (B.t < r.t) continue; if (!B.pile.length) B.pile = shuffle(B, B.dis.splice(0)); if (B.pile.length) { B.hand[r.i] = B.pile.pop(); ev(B, { t: "draw", i: r.i }); } B.refill.splice(i, 1); }
  // 적 전술: 처음 마주친 뒤로 차례차례. 지점 카드는 보이는 내 함선(주 전함 먼저)에 쓴다
  const A1 = B.ai[1];
  if (A1.contact >= 0) for (const tc of B.tac) { if (tc.done || B.t - A1.contact < tc.t) continue; const C = CARDS[tc.k]; let f = null; if (C.pt) { const L = U.filter((e) => e.alive && e.side === 0 && e.seen); f = L.find((e) => e.k === "bb") || L[0]; if (!f) continue; } tc.done = true; effect(B, 1, tc.k, tc.lv, f ? f.x : 0, f ? f.z : 0); }
  for (let i = B.pend.length - 1; i >= 0; i--) { const q = B.pend[i]; if (B.t < q.t) continue; B.pend.splice(i, 1); ev(B, { t: "strike", side: q.side, x: q.x, z: q.z }); for (const e of U) if (e.alive && e.side !== q.side && Math.hypot(e.x - q.x, e.z - q.z) <= AREA) hurt(B, null, e, (e.k === "bb" ? 300 : 210) * q.p); if (B.over) return; }
  if ((B.vt -= dt) <= 0) { B.vt = 0.3; see(B); }
  if ((B.aiT -= dt) <= 0) { B.aiT = 1; think(B, 1); if (B.auto) { think(B, 0); autoCards(B); } }
  for (let i = 0; i < U.length; i++) {
    const u = U[i]; if (!u.alive) continue;
    const ti = tileAt(u.x, u.z);
    if (ti !== u.ti) { u.ti = ti; if (B.mine[ti]) { B.mine[ti] = 0; ev(B, { t: "mine", id: u.id, i: ti }); hurt(B, null, u, u.max * (u.k === "bb" ? 0.045 : 0.09)); if (!u.alive) { if (B.over) return; continue; } } }
    const T = TT[TK[mt[ti]]];
    if (T.regen) u.hp = Math.max(Math.min(u.hp, 1), Math.min(u.max, u.hp + u.max * T.regen * dt));
    if (u.k === "fl" && B.t - u.fire > 4) u.sq = Math.min(Math.max(u.sq, Math.min(1, u.hp / u.max + 0.1)), u.sq + 0.022 * u.sqK * dt * (T.regen > 0 ? 4 : 1));   // 싸우지 않는 동안 드론을 다시 채운다
    if (u.shield > 0 && B.t > u.shT) u.shield = 0;
    if (u.stun > 0) { u.stun -= dt; continue; }
    if ((u.rt -= dt) <= 0) { u.rt = 0.5; u.tgt = pick(B, u); }
    let e = u.tgt >= 0 ? U[u.tgt] : null; if (e && (!e.alive || !e.seen)) { e = null; u.tgt = -1; u.rt = 0; }
    const rk = (T.rng || 1) * (e ? highK(M, ti, e.ti) : 1), d = e ? dist(u, e) : 0, r0 = u.rng * rk;
    // 쫓기: 공격 명령을 받았거나, 서 있는데 머무는 자리 가까이에 적이 보이면 사거리까지 다가간다
    if (u.atk >= 0 && (!U[u.atk].alive || !U[u.atk].seen)) { u.atk = -1; u.path.length = 0; u.ax = u.x; u.az = u.z; }
    const ch = u.atk >= 0 ? U[u.atk] : (!u.path.length || u.chase) && e && Math.hypot(e.x - u.ax, e.z - u.az) < LEASH ? e : null;
    if (ch) {
      if (dist(u, ch) > r0 * 0.85) { if ((u.ct -= dt) <= 0) { u.ct = 1; const pth = pathOn(M, B.mine, ti, ch.ti); if (pth) { u.path = pth; u.chase = true; } } }
      else if (u.chase || u.atk >= 0) { u.path.length = 0; u.chase = false; }
    } else if (u.chase) { u.chase = false; u.path.length = 0; }
    else if (!u.path.length && !e && Math.hypot(u.x - u.ax, u.z - u.az) > 1.6 && (u.ct -= dt) <= 0) { u.ct = 1.5; const pth = pathOn(M, B.mine, ti, tileAt(u.ax, u.az)); if (pth) u.path = pth; }
    // 이동: 타일 가운데에서 가운데로
    if (u.path.length && !(u.am && e && d <= r0 * 0.9)) {
      let sp = u.spd * (T.spd || 1) * (bufOn(B, u.side, "move") ? 1.7 : 1); if (u.cap && sp > u.cap) sp = u.cap;
      let left = sp * dt;
      while (left > 0 && u.path.length) {
        const j = u.path[0], dx = TXA[j] - u.x, dz = TZA[j] - u.z, q = Math.hypot(dx, dz);
        if (q <= left) { u.x = TXA[j]; u.z = TZA[j]; left -= q; u.path.shift(); }
        else { u.x += (dx / q) * left; u.z += (dz / q) * left; u.hx = dx / q; u.hz = dz / q; left = 0; }
      }
    } else {
      // 서 있을 때(가다가 멈춰 싸울 때도) 같은 편끼리 겹치지 않게 살짝 민다
      for (let j = 0; j < U.length; j++) { const m = U[j]; if (m === u || !m.alive || m.side !== u.side) continue; const dx = u.x - m.x, dz = u.z - m.z, q = Math.hypot(dx, dz), lim = u.k === "bb" || m.k === "bb" ? 2.6 : 1.7; if (q < lim && q > 0.001) { const nx = u.x + (dx / q) * (lim - q) * 0.3, nz = u.z + (dz / q) * (lim - q) * 0.3; if (!TT[TK[mt[tileAt(nx, nz)]]].block && nx > -0.5 && nz > -0.5 && nx < MW * SX && nz < (MH - 0.5) * SZ) { u.x = nx; u.z = nz; } } }
    }
    if (e) { u.fx = (e.x - u.x) / (d || 1); u.fz = (e.z - u.z) / (d || 1); }
    // 사격
    const rate = dt * (T.rate || 1) * (u.k === "fl" && bufOn(B, u.side, "boost") ? 1.4 : 1);
    for (const w of u.w) {
      w.t -= rate;
      if (e && w.t <= 0 && d <= w.rng * rk + 0.1) {
        w.t = w.cd; ev(B, { t: "shot", a: u.id, b: e.id, k: w.k, n: w.n });
        if (w.k === "wing") { hurt(B, u, e, w.dmg * (0.3 + 0.7 * u.sq)); u.sq = Math.max(0.12, u.sq - (e.k === "bb" ? 0.06 : 0.04)); } else hurt(B, u, e, w.dmg);
        if (B.over) return; if (!e.alive) break;
      }
    }
  }
  if (B.tt >= TURN_T - 1e-6) {
    B.tt = 0; B.turn++; see(B);
    if (B.turn > B.turns) { const a = power(B, 0), b = power(B, 1); B.over = { win: a > b, why: "time" }; B.turn = B.turns; }
    else { B.phase = "cmd"; ev(B, { t: "turn" }); }
  }
}
// 남은 전력 (0~1): 주 전함 절반 · 기함 절반
export function power(B, side) {
  let bb = 0, hp = 0, mx = 0;
  for (const u of B.units) { if (u.side !== side) continue; if (u.k === "bb") bb = Math.max(0, u.hp) / u.max; else { mx += u.max; hp += u.alive ? u.hp : 0; } }
  return bb * 0.5 + (mx ? hp / mx : 0) * 0.5;
}
// 끝까지 자동으로 (건너뛰기 · 균형 점검): 내 쪽도 규칙대로 움직인다
export function runToEnd(B) { B.quiet = true; B.auto = true; B.ev.length = 0; if (B.phase === "deploy") begin(B); for (let i = 0; i < 9000 && !B.over; i++) { if (B.phase === "cmd") execute(B); step(B, 0.1); } return B.over; }

// ── 정산 ── 돌려주는 보고: { p, round, win, why, turn, lost: [내 기함, 적 기함], gold: { base, win, planet, total }, took(점령), card(새 카드), over, lives }
export function finishBattle(st, B) {
  const p = st.at, win = !!(B.over && B.over.win), rep = { p, round: st.rounds[p] + 1, win, why: B.over ? B.over.why : "", turn: B.turn, lost: B.lost.slice(), used: B.used, took: false, card: "", over: "", pw: [power(B, 0), power(B, 1)] };
  st.rounds[p]++; st.stats.rounds++; st.bat = null;
  const g = { base: 4, win: win ? 3 : 0, planet: 0 };
  if (win) {
    st.stats.won++; st.done[p] = 1; rep.took = true; g.planet = 2 + p; st.at = -1; st.foe = null; st.foeAt = -1; st.dep = null;
    const pool = CKEYS.filter((k) => CARDS[k].rar > 0);
    if (st.deck.length < DECK_MAX) { rep.card = pool[ri(st, pool.length)]; st.deck.push({ k: rep.card, lv: 1 }); }
    if (conquered(st) >= 7) { st.over = "win"; rep.over = "win"; }
  } else { st.stats.lost++; st.lives--; if (st.lives <= 0) { st.over = "lose"; rep.over = "lose"; st.at = -1; } }
  g.total = g.base + g.win + g.planet; st.gold += g.total; rep.gold = g; rep.lives = st.lives;
  if (!rep.took && !st.over) { const dep = st.dep; genRound(st, p); st.dep = dep; }
  st.last = rep;
  return rep;
}
