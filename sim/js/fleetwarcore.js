// 함대전 (미션 모드 "fleetwar") — 규칙만 둔다. 화면·3D 와 무관 (fleetwarui.js · fleetwarmap.js · modes/fleetwar.js · tools/dev/fleetwar-bot.mjs 가 쓴다)
//  · 태양계 행성 7개(Mercury … Neptune)를 하나씩 점령한다. 열린 행성 = 아직 점령하지 않은 행성 가운데 안쪽 두 곳. 바깥으로 갈수록 적이 세다(위협 1~7)
//  · 행성 하나 = 전역 하나. 넓은 육각 지형(60 × 64칸, 행성마다 생김새가 다르다 — 시드 고정 절차 생성) 위에 전장 6~10곳이 있고, 전장마다 우세도(−100 적 … +100 아군)가 있다
//    우세도 ≥ 50 이면 아군 점령, ≤ −50 이면 적 점령, 점령한 쪽의 우세가 0 을 넘어가면 교착. 전장은 항로로 이어져 있다
//  · 양쪽 함대(함대 하나 = 주력함 + 호위함 + 드론 편대)가 저절로 움직이며 싸운다. 같은 전장에 양쪽이 있으면 서로 전력이 깎이고 우세도가 센 쪽으로 기운다
//    전력이 바닥난 함대는 물러나 아군 전장에서 고치고, 격파되면 얼마 뒤 본진에서 다시 나온다
//  · 승리: 제한 시간(행성당 13~15분 — 함대전 화면에 들어와 있는 시간)이 끝났을 때 점령한 전장이 더 많은 쪽. 적 본진을 점령하면 바로 승리, 내 본진을 잃으면 바로 패배
//    이기면 그 행성 점령. 지면 지휘력이 하나 줄고, 0 이 되면 전쟁이 끝난다
//  · 지휘관 전략: 행성에 들어가면 셋 가운데 하나를 고른다(집중 돌파 · 전선 유지 · 기습 우회 · 드론 강습 · 보급 우선). 전역 방침·보정이 달라진다
//  · 달성 목표: 행성마다 셋. 전쟁 전체에서 달성한 수에 따라 추가 포인트(GOAL_TIERS)
//  · 지원 출격: 전장을 골라 직접 드론으로 들어간다(modes/fleetwar.js). 승리 조건은 그 전장의 후보 가운데 하나가 무작위로 주어진다
//    달성하면 우세도가 크게 오르고 그 전장의 적 함대가 깎인다. 격추되면 조금 내려가고 잠시 다시 나갈 수 없다. 출격 중에도 전역은 계속 흐른다
//  · 전술 카드: 손패 넷 · 에너지. 고른 전장에 쓰는 지원(화력 지원 · 궤도 포격 · 정찰 · 급속 전개 · 교란 · 사수)과 전체 지원(재정비 · 예비대)
//  · 시야: 아군 전장 · 아군 함대가 있는 전장 · 아군 전장과 이어진 전장 · 정찰한 전장만 보인다. 나머지 전장의 적 전력은 알 수 없다
//  · 저장: records.fleetwar (v 7 — 예전 저장은 버린다). 전역은 st.th 에 통째로 담겨 있다(이어 하기)
import { records, save } from "./config.js";

export const VER = 8, MW = 60, MH = 64, NT = MW * MH, SX = Math.sqrt(3), SZ = 1.5;
export const XM = (MW - 0.5) * SX, ZM = (MH - 1) * SZ;
export const DIFFS = [["easy", "쉬움"], ["normal", "보통"], ["hard", "어려움"]];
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
  (c) => { const d = Math.hypot(c.x - 52, (c.z - 50) * 0.8); return c.n(5, 3.2) > 0.72 ? "relay" : Math.abs(d - 26) < 1.3 && c.h(1) < 0.6 ? "mine" : Math.abs(c.w - 1.2 - c.u * 1.5) < 0.18 || Math.abs(c.w - 4.6 + c.u * 1.2) < 0.14 ? "shade" : c.n(2, 4) > 0.68 ? "debris" : c.lane(0.26, 0.1, 2.4, 1) || c.lane(0.76, 0.1, 2, 3) ? "lane" : "open"; },
  // Mars: 넓은 먼지 폭풍 · 암석대(메사)와 그늘 · 기뢰 · 협곡 항로
  (c) => { const s = c.n(3, 4.2); return s > 0.735 ? "rock" : s > 0.67 ? "shade" : c.lane(0.5, 0.22, 1.8, 4) ? "lane" : c.n(1, 6.5) > 0.545 ? "dust" : c.n(4, 3) > 0.69 && c.h(2) < 0.65 ? "mine" : "open"; },
  // Jupiter: 가로로 흐르는 폭풍 띠 · 대적점(가운데는 중력 우물) · 자기권 · 띠를 가로지르는 제트 기류(항로)
  (c) => { const e = Math.hypot((c.u - 0.58) / 0.3, (c.w - 3.3) / 0.62), b = Math.sin((c.w + 0.08 * Math.sin(c.u * 9)) * PI * 2.6 + 0.6); return e < 0.42 ? "well" : e < 1 ? "storm" : c.lane(0.2, 0.08, 3, 1) ? "lane" : b > 0.5 && c.n(1, 5) > 0.36 ? "storm" : c.n(2, 5) > 0.6 ? "magnet" : c.n(3, 3) > 0.76 ? "well" : "open"; },
  // Saturn: 비스듬히 지나가는 고리 — 잔해 띠 · 틈(항로) · 빽빽한 띠(얼음 덩어리) · 기뢰 띠 · 양치기 위성의 중력 우물
  (c) => { const d = Math.hypot(c.x + 60, c.z - 160), b = RINGB[Math.floor((d - 30) / 3.4) % RINGB.length], m = Math.min(Math.hypot(c.x - 74, c.z - 30), Math.hypot(c.x - 26, c.z - 62)); return m < 0.9 ? "rock" : m < 2.9 ? "well" : c.lane(0.55, 0.16, 2.2, 0.7) ? "lane" : b === "lane" ? "lane" : b === "debris" ? (c.h(1) < 0.06 ? "rock" : c.n(1, 3) > 0.3 ? "debris" : "open") : b === "dense" ? (c.h(2) < 0.3 ? "rock" : "debris") : b === "mine" ? (c.h(3) < 0.42 ? "mine" : "open") : "open"; },
  // Neptune: 얼음 구름(얼음 기둥) · 암모니아 구름 · 비스듬한 폭풍 띠 · 검은 점(중력 우물)
  (c) => { const sb = Math.min(Math.abs(c.w - (1.2 + 1.1 * c.u + 0.12 * Math.sin(c.u * 13))), Math.abs(c.w - (4.9 - 0.9 * c.u + 0.1 * Math.sin(c.u * 9)))), e = Math.hypot((c.u - 0.36) / 0.2, (c.w - 3.3) / 0.36), i = c.n(1, 6); return e < 1 ? "well" : sb < 0.13 ? "storm" : i > 0.555 ? (i > 0.7 && c.h(1) < 0.55 ? "rock" : "ice") : c.n(2, 4.5) > 0.63 ? "cloud" : c.lane(0.78, 0.1, 2, 1) ? "lane" : "open"; },
];
// 바탕 고도: [진폭, 잡음 크기, 모양] — 모양: 계단(메사) · 띠(가로 구름 띠) · 고리 이랑
const HG = [[2.2, 5.5, 0], [1.5, 7, 0], [1.0, 6, 0], [2.5, 8, 1], [1.3, 7, 2], [0.8, 5, 3], [1.7, 6, 0]];
const START = (MH - 6) * MW + (MW >> 1), BASES = [5 * MW + 14, 5 * MW + 30, 5 * MW + 46];
const MC = [];
// 행성 p 의 지형: { t: 타일 지형 번호, h: 타일 고도(월드 길이), start: 내 본진 타일, bases: 적 본진 후보 셋 }
export function map(p) {
  if (MC[p]) return MC[p];
  const t = new Uint8Array(NT), h = new Float32Array(NT), W0 = 14 * SZ;
  const HP = HG[p], base = (x, z) => {
    let e = fbm(x / HP[1] + 7.1, z / HP[1] + 3.7, p * 100 + 90);
    if (HP[2] === 1) e = Math.floor(e * 4.5) / 4.5 * 0.75 + e * 0.25;
    else if (HP[2] === 2) e = e * 0.6 + 0.5 * (0.5 + 0.5 * Math.sin((z / W0 + 0.08 * Math.sin((x / XM) * 9)) * PI * 2.6 + 0.6));
    else if (HP[2] === 3) e = e * 0.6 + 0.9 * (0.5 + 0.5 * Math.sin(((Math.hypot(x + 60, z - 160) - 30) / 3.4) * PI));
    return e * HP[0] * 1.25 + (fbm(x / 34 + 1.3, z / 34 + 8.1, p * 100 + 91) - 0.5) * 3.2;   // 넓은 굽이(큰 기복)
  };
  for (let i = 0; i < NT; i++) {
    const x = TXA[i], z = TZA[i], col = tcol(i), row = trow(i);
    const c = { x, z, u: x / XM, w: z / W0, n: (k, sc) => fbm(x / sc + 31.7, z / sc + 11.3, p * 100 + k), h: (k) => hsh(col, row, p * 100 + k + 50),
      lane: (u0, amp, fr, ph) => Math.abs(x - (u0 + amp * Math.sin((z / ZM) * fr * 2 * PI + ph)) * XM) < 1.3 };
    t[i] = TI[GEN[p](c)];
  }
  // 양쪽 본진 둘레는 비우고 수리 정거장을 둔다
  for (const b of [START, ...BASES]) for (let i = 0; i < NT; i++) if (hexDist(i, b) <= 3) t[i] = TI.open;
  const dock = [START]; t[START] = TI.dock;
  const M = (MC[p] = { p, t, h, start: START, bases: BASES, dock });
  const raw = new Float32Array(NT);
  for (let i = 0; i < NT; i++) { const T = TT[TK[t[i]]], k = TK[t[i]]; let e = base(TXA[i], TZA[i]); if (k === "lane") e *= 0.45; else if (k === "dock") e = e * 0.5 + 0.3; e += (T.dh || 0) + (k === "rock" ? hsh(tcol(i), trow(i), p + 9) * 1.5 : k === "ice" ? hsh(tcol(i), trow(i), p + 9) * 0.5 : 0); raw[i] = e; }
  for (let i = 0; i < NT; i++) { let s = 0; for (const j of NB[i]) s += raw[j]; const k = TK[t[i]] === "rock" ? 0.2 : 0.42; h[i] = Math.max(-2.6, raw[i] * (1 - k) + (s / NB[i].length) * k); }
  return M;
}

// ── 난수 (상태의 seed 를 굴린다) ──
function rnd(o) { let t = (o.seed = (o.seed + 0x6d2b79f5) | 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
const ri = (o, n) => (rnd(o) * n) | 0;
function wpick(o, keys, w) { let s = 0; for (const x of w) s += x; let v = rnd(o) * s; for (let i = 0; i < keys.length; i++) if ((v -= w[i]) < 0) return keys[i]; return keys[keys.length - 1]; }
function shuffle(o, a) { for (let i = a.length - 1; i > 0; i--) { const j = ri(o, i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// ── 난이도 · 수치 ──
//  n 적 함대 전력 배율 · lives 지휘력 · agg 적 공세 · tac 적 전술 간격 배율 · fpv 출격 전투의 적 세기
const DK = { easy: { n: 0.92, lives: 5, agg: 0.9, tac: 1.5, fpv: 0.8 }, normal: { n: 1.52, lives: 4, agg: 1, tac: 1, fpv: 1 }, hard: { n: 2.2, lives: 3, agg: 1.1, tac: 0.75, fpv: 1.2 } };
const FOE_K = [0.74, 0.92, 0.95, 0.98, 1.02, 1.05, 1.02], NSEC = [6, 7, 7, 8, 8, 9, 10], NFOE = [5, 5, 6, 6, 7, 7, 8], NALLY = [5, 5, 6, 6, 7, 7, 8];
export const durOf = (p) => 780 + p * 20;
export const KD = 0.0085, TAU = 46, CAP_T = 34, OWN_AT = 50, FLEE = 0.26, BACK = 0.72, REGEN = 0.007, RESPAWN = 55, SPD = 1.9, THINK = 2.5;
export const E_MAX = 6, E_START = 3, E_RATE = 22, HAND = 4, REFILL = 4, DECK_MAX = 14;
export const SORTIE_WIN = 56, SORTIE_HIT = 0.35, SORTIE_FAIL = 10, SORTIE_CD = [14, 28];   // 출격 승리 우세도 · 적 함대 전력 손실 · 실패 우세도 · 다시 나가기까지(철수 · 격추)

// 전장 이름: 행성마다 지형 종류 → 이름 (없으면 open)
const SECN = [
  { rock: "크레이터 능선", shade: "영구 그늘", glare: "백열 고원", heat: "용암 균열", lane: "저궤도 항로", open: "수성 저궤도" },
  { cloud: "황산 구름층", acid: "산성 폭풍대", lane: "상층 기류", open: "금성 상층 궤도" },
  { relay: "중계 위성망", mine: "기뢰 띠", shade: "달 그림자", debris: "우주 쓰레기대", lane: "정지 궤도 항로", open: "지구 저궤도" },
  { rock: "메사 암석대", shade: "협곡 그늘", dust: "먼지 폭풍대", mine: "포보스 기뢰밭", lane: "마리너 항로", open: "화성 궤도" },
  { well: "대적점 중심", storm: "폭풍 띠", magnet: "자기권", lane: "제트 기류", open: "목성 상층" },
  { debris: "고리 잔해대", lane: "카시니 틈", rock: "얼음 암괴대", mine: "기뢰 고리", well: "양치기 위성 궤도", open: "고리 바깥 궤도" },
  { ice: "얼음 구름대", cloud: "암모니아 구름", storm: "초음속 폭풍대", well: "대흑점", rock: "얼음 기둥 숲", lane: "극궤도 항로", open: "해왕성 외곽" },
];
// 전장 지형 보정: def 지키는 쪽이 받는 피해 · atk 양쪽 화력 · reg 수리 · txt 한 줄
const SMOD = {
  open: {}, lane: { txt: "이동 빠름" }, dock: { reg: 2, txt: "수리 빠름" }, hq: { reg: 2.2, def: 0.6, txt: "본진 · 수리" },
  rock: { def: 0.78, txt: "방어 유리" }, debris: { def: 0.8, txt: "방어 유리" }, ice: { def: 0.85, atk: 0.9, txt: "방어 유리" }, shade: { def: 0.82, txt: "은폐" },
  cloud: { atk: 0.85, txt: "화력 감소" }, dust: { atk: 0.82, txt: "화력 감소" }, storm: { atk: 0.8, txt: "화력 감소" }, acid: { def: 1.15, txt: "피해 증가" }, heat: { def: 1.12, txt: "피해 증가" },
  glare: { atk: 0.9, txt: "화력 감소" }, magnet: { atk: 0.88, txt: "화력 감소" }, mine: { def: 0.85, txt: "방어 유리" }, well: { atk: 1.12, txt: "화력 증가" }, relay: { atk: 1.15, txt: "화력 증가" },
};
// 출격 승리 조건: name · txt(한 줄) · w 전장 지형별 가중(없으면 1)
export const OBJ = {
  hunt: { name: "함선 격파", txt: "적 호위함을 격파" },
  capital: { name: "주력함 격침", txt: "적 주력함을 격침", w: { open: 2, lane: 1.5, hq: 2 } },
  ace: { name: "적장 격파", txt: "적 지휘관 기체를 격파", w: { storm: 1.6, cloud: 1.6, dust: 1.6, hq: 1.5 } },
  convoy: { name: "수송선 저격", txt: "빠져나가기 전에 수송선을 격침", w: { lane: 2.5, open: 1.5 } },
  escort: { name: "수송선 호위", txt: "아군 수송선을 지킨다", w: { lane: 2, dock: 2 } },
  base: { name: "숨겨진 기지", txt: "후보 가운데 진짜 기지를 파괴", w: { rock: 2.5, debris: 2.2, ice: 2.2, shade: 2.5, well: 1.6 } },
  hold: { name: "생존", txt: "제한 시간 동안 버틴다", w: { mine: 2, heat: 1.6, acid: 1.6 } },
  point: { name: "지점 점령", txt: "표시된 지점을 차지", w: { relay: 2, well: 1.6, magnet: 1.6, glare: 1.6 } },
  relay: { name: "통신탑 파괴", txt: "통신탑을 모두 파괴", w: { relay: 2.5, rock: 1.4, hq: 2, magnet: 1.6 } },
  block: { name: "증원 차단", txt: "적 증원을 막는다", w: { lane: 2, hq: 1.5, open: 1.3 } },
};
export const OKEYS = Object.keys(OBJ);
export const sectorMod = (S) => SMOD[S.k] || SMOD.open;
// 지휘관 전략
export const STRATS = {
  spear: { name: "집중 돌파", txt: "한 축으로 몰아친다 · 공세 우세 +30%" },
  wall: { name: "전선 유지", txt: "지키며 버틴다 · 아군 전장 피해 −25% · 수리 +50%" },
  flank: { name: "기습 우회", txt: "적 후방 전장에 함대 둘이 먼저 자리 잡는다" },
  raid: { name: "드론 강습", txt: "출격 성과 +40% · 재출격 대기 절반" },
  supply: { name: "보급 우선", txt: "에너지 +40% · 증원 빠름" },
};
// 달성 목표: n(행성 순번) → 필요한 수
export const GOALS = {
  sec: { name: (n) => `전장 ${n}곳 점령`, n: (p, ns) => Math.min(ns - 1, Math.ceil(ns * 0.6)) },
  sortie: { name: (n) => `출격 승리 ${n}회`, n: (p) => 2 + (p > 3 ? 1 : 0) },
  ace: { name: (n) => `적장 격파 ${n}회`, n: () => 1 },
  base: { name: () => "숨겨진 기지 파괴", n: () => 1 },
  hq: { name: () => "3분 넘게 남기고 적 본진 점령", n: () => 1 },
  kill: { name: (n) => `적 함대 ${n}개 격파`, n: (p) => 3 + (p >> 1) },
  keep: { name: () => "전장을 하나도 내주지 않기", n: () => 1 },
};
export const GOAL_PTS = 150, GOAL_TIERS = [[4, 400], [8, 800], [12, 1500], [16, 2500], [20, 4000]];   // 목표 하나마다 · 전쟁 전체 달성 수 단계(수, 포인트)
// 전술 카드: 전장에 끌어다 놓는다. buff 1 = 그 전장의 아군에게 · 0 = 그 전장의 적에게. dur 초 동안 그 전장의 싸움에 얹힌다 (mods). 같은 효과는 시간만 다시 채운다
export const CARDS = {
  fire: { name: "화력 집중", cost: 1, rar: 0, sec: 1, buff: 1, dur: 45, ic: "✦", txt: "아군 화력 +35%" },
  guard: { name: "방어 태세", cost: 1, rar: 0, sec: 1, buff: 1, dur: 60, ic: "⬢", txt: "아군 피해 −40%" },
  repair: { name: "야전 수리", cost: 1, rar: 0, sec: 1, buff: 1, dur: 45, ic: "✚", txt: "아군 전력 회복" },
  rush: { name: "급속 전개", cost: 1, rar: 0, sec: 1, buff: 1, dur: 40, ic: "➤", txt: "아군 이동 2배 · 증원 호출" },
  scan: { name: "정찰", cost: 1, rar: 0, sec: 1, buff: 0, dur: 90, ic: "◉", txt: "시야 확보 · 적 피해 +15%" },
  smoke: { name: "연막", cost: 1, rar: 0, sec: 1, buff: 0, dur: 45, ic: "☁", txt: "적 점령 속도 절반" },
  jam: { name: "교란", cost: 2, rar: 1, sec: 1, buff: 0, dur: 60, ic: "≋", txt: "적 화력 −30%" },
  snare: { name: "항로 봉쇄", cost: 2, rar: 1, sec: 1, buff: 0, dur: 60, ic: "⊘", txt: "적 이동 절반 · 수리 불가" },
  strike: { name: "궤도 포격", cost: 2, rar: 1, sec: 1, buff: 0, dur: 30, ic: "☄", txt: "적 전력 −8% · 지속 피해" },
  surge: { name: "총공세", cost: 3, rar: 2, sec: 1, buff: 1, dur: 40, ic: "▲", txt: "아군 화력 +25% · 우세 변화 +50%" },
};
export const FOE_TAC = { strike: "포격", push: "공세", reserve: "증원" };   // 적 전술 이름
export const CKEYS = Object.keys(CARDS);
const START_DECK = ["fire", "fire", "guard", "repair", "scan", "smoke", "jam", "strike"];

// ── 저장 ──
export function load() { const s = records.fleetwar; return s && s.v === VER ? s : null; }
export function store(s) { records.fleetwar = s; save(); }
export function clear() { delete records.fleetwar; save(); }

export function newState(diff = "normal", seed = (Math.random() * 2 ** 31) | 0) {
  const st = { v: VER, diff: DK[diff] ? diff : "normal", seed, lives: 0, done: [0, 0, 0, 0, 0, 0, 0], tries: [0, 0, 0, 0, 0, 0, 0], at: -1, th: null, deck: START_DECK.slice(),
    goals: 0, tier: 0, stats: { won: 0, lost: 0, sorties: 0, swon: 0 }, over: "", paid: 0, part: 0 };
  st.lives = DK[st.diff].lives;
  return st;
}
export const maxLives = (st) => DK[st.diff].lives;
export const conquered = (st) => st.done.reduce((a, b) => a + b, 0);
// 열린 행성: 점령하지 않은 행성 가운데 안쪽 두 곳
export function isOpen(st, i) { if (st.done[i] || st.over) return false; let n = 0; for (let j = 0; j < i; j++) if (!st.done[j]) n++; return n < 2; }

// ── 전역 만들기 ──
// 전장 자리: 아래 가운데 = 내 본진, 위 = 적 본진. 사이에 줄지어 놓고 조금씩 흩는다
const ROWS = { 4: [2, 2], 5: [2, 1, 2], 6: [2, 2, 2], 7: [2, 3, 2], 8: [3, 2, 3] };
function genSectors(o, p) {
  const M = map(p), n = NSEC[p], S = [], put = (x, z, hq) => S.push({ i: S.length, x, z, hq, c: hq === 1 ? 100 : hq === 2 ? -100 : 0, own: hq === 1 ? 1 : hq === 2 ? -1 : 0, nb: [], fx: {}, objs: [], k: "open", name: "" });
  put(TXA[M.start], TZA[M.start], 1);
  const bi = ri(o, 3); put(TXA[M.bases[bi]], TZA[M.bases[bi]], 2);
  const rows = ROWS[n - 2];
  rows.forEach((m, r) => { const z = ZM * (0.74 - (0.5 * (r + (rows.length === 2 ? 0.25 : 0))) / (rows.length - (rows.length === 2 ? 0.5 : 1))); for (let k = 0; k < m; k++) put(clamp(XM * ((k + 0.5) / m) + (rnd(o) - 0.5) * XM * 0.16 / m * 2, 9, XM - 9), clamp(z + (rnd(o) - 0.5) * 9, 16, ZM - 16), 0); });
  // 항로: 가까운 전장 셋까지(너무 멀면 잇지 않는다) + 모두 이어지게
  const d = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), link = (a, b) => { if (a !== b && !a.nb.includes(b.i)) { a.nb.push(b.i); b.nb.push(a.i); } };
  for (const a of S) { const L = S.filter((b) => b !== a && !(a.hq && b.hq)).sort((x, y) => d(a, x) - d(a, y)); L.slice(0, a.hq ? 2 : 3).forEach((b, k) => { if (k < 2 || d(a, b) < 44) link(a, b); }); }
  for (;;) { const seen = new Set([0]), q = [0]; for (let h = 0; h < q.length; h++) for (const j of S[q[h]].nb) if (!seen.has(j)) { seen.add(j); q.push(j); } if (seen.size === S.length) break; let best = null, bd = 1e9; for (const a of S) if (seen.has(a.i)) for (const b of S) if (!seen.has(b.i) && d(a, b) < bd) { bd = d(a, b); best = [a, b]; } link(best[0], best[1]); }
  if (S[0].nb.includes(1)) { S[0].nb.splice(S[0].nb.indexOf(1), 1); S[1].nb.splice(S[1].nb.indexOf(0), 1); }
  // 지형 종류: 가운데 둘레에서 가장 많은(열린 궤도 말고) 지형. 이름이 겹치면 방위를 붙인다
  const used = {}, kn = {};
  for (const s of S) {
    if (s.hq) { s.k = "hq"; s.name = s.hq === 1 ? "아군 본진" : "적 본진"; }
    else {
      const cnt = {}; let tot = 0; for (let i = 0; i < NT; i++) if (Math.hypot(TXA[i] - s.x, TZA[i] - s.z) < 8.5) { const k = TK[M.t[i]]; cnt[k] = (cnt[k] || 0) + 1; tot++; }
      let bk = "open", bn = tot * 0.3 / (1 + 1.6 * (kn.open || 0)); for (const k in cnt) { const v = cnt[k] / (1 + 1.6 * (kn[k] || 0)); if (k !== "open" && k !== "dock" && SECN[p][k] && cnt[k] > tot * 0.05 && v > bn) { bn = v; bk = k; } } kn[bk] = (kn[bk] || 0) + 1;
      s.k = bk; s.name = SECN[p][bk] || SECN[p].open; (used[s.name] = used[s.name] || []).push(s);
    }
    const ks = OKEYS.filter((k) => !(k === "escort" && s.hq === 2)), w = ks.map((k) => (OBJ[k].w && OBJ[k].w[s.k]) || 1), nob = 2 + (rnd(o) < 0.5 ? 1 : 0);
    while (s.objs.length < nob) { const k = wpick(o, ks, w); if (!s.objs.includes(k)) s.objs.push(k); }
  }
  for (const L of Object.values(used)) if (L.length > 1) { const cx = L.reduce((a, s) => a + s.x, 0) / L.length, cz = L.reduce((a, s) => a + s.z, 0) / L.length, wide = Math.max(...L.map((s) => Math.abs(s.x - cx))) >= Math.max(...L.map((s) => Math.abs(s.z - cz))); const tag = {}; for (const s of L) { let t = wide ? (s.x < cx ? "서" : "동") : s.z < cz ? "북" : "남"; tag[t] = (tag[t] || 0) + 1; s.name += " " + t + (tag[t] > 1 ? tag[t] : ""); } }
  return S;
}
// 전장 a 에서 b 까지 항로 걸음 수 (못 가면 99). pass(s) 가 false 인 전장은 지나지 않는다
export function hops(T, a, b, pass) { if (a === b) return 0; const D = new Int8Array(T.S.length).fill(-1), q = [a]; D[a] = 0; for (let h = 0; h < q.length; h++) for (const j of T.S[q[h]].nb) if (D[j] < 0 && (!pass || j === b || pass(T.S[j]))) { D[j] = D[q[h]] + 1; if (j === b) return D[j]; q.push(j); } return 99; }
function mkFleet(T, side, at, pw, flag) { const f = { id: T.F.length, side, at, to: -1, pg: 0, str: 1, pw, flag: flag ? 1 : 0, st: "idle", tk: rnd(T) * THINK, dead: 0, x: 0, z: 0, hx: 0, hz: side ? 1 : -1, fast: 1, eng: -1 }; T.F.push(f); return f; }
// 전략 후보 셋과 달성 목표 셋 (행성 · 시도마다 다르다)
function offer(o, p, ns) {
  const strats = shuffle(o, Object.keys(STRATS)).slice(0, 3), pool = shuffle(o, ["sortie", "ace", "base", "hq", "kill", "keep"]).slice(0, 2);
  return { strats, goals: ["sec", ...pool].map((k) => ({ k, n: GOALS[k].n(p, ns), v: 0, ok: 0 })) };
}
// 행성 p 의 전역을 새로 만든다 (전략을 고르기 전 — T.strat === "")
function genTheater(st, p) {
  const K = DK[st.diff], o = { seed: (st.seed ^ Math.imul(p + 1, 0x9e3779b1) ^ Math.imul(st.tries[p] + 1, 0x85ebca6b)) | 0 };
  const T = { p, seed: o.seed, t: 0, dur: durOf(p), S: genSectors(o, p), F: [], ev: [], strat: "", over: null, energy: E_START, eT: 0, hand: [], pile: [], refill: [], used: 0,
    sortieCd: 0, sortie: null, foeTac: 50 * K.tac + rnd(o) * 20, lostSec: 0, kills: 0, swon: 0, aces: 0, bases: 0, diff: st.diff, ai: [{ t: 0 }, { t: 1.2 }] };
  T.seed = o.seed;
  Object.assign(T, offer(T, p, T.S.length));
  // 처음 점령: 본진과 이어진 전장은 저마다의 편
  for (const s of T.S) if (!s.hq) { const a = hops(T, s.i, 0), b = hops(T, s.i, 1); if (a === 1 && b > 1) { s.c = 70; s.own = 1; } else if (b === 1 && a > 1) { s.c = -70; s.own = -1; } }
  mkFleet(T, 0, 0, 2, 1); mkFleet(T, 1, 1, 2 * K.n * FOE_K[p], 1);
  const mine = T.S.filter((s) => s.own === 1), theirs = T.S.filter((s) => s.own === -1);
  for (let i = 0; i < NALLY[p]; i++) mkFleet(T, 0, mine[(i + 1) % mine.length].i, 1);
  for (let i = 0; i < NFOE[p]; i++) mkFleet(T, 1, theirs[(i + 1) % theirs.length].i, K.n * FOE_K[p]);
  T.hand = shuffle(T, st.deck.map((_, i) => i)); T.pile = T.hand.splice(HAND); T.deck = st.deck.slice();
  place(T, 1);
  return T;
}
// 행성으로 들어간다 / 성계도로 나온다
export function enter(st, p) { if (!isOpen(st, p)) return "아직 갈 수 없습니다"; st.at = p; if (!st.th || st.th.p !== p || st.th.over) st.th = genTheater(st, p); st.th.ev = []; return ""; }
export function leave(st) { st.at = -1; }
// 전략을 고른다 (전역이 흐르기 시작한다)
export function choose(st, k) {
  const T = st.th; if (!T || T.strat || !T.strats.includes(k)) return false;
  T.strat = k;
  if (k === "flank") {
    // 적 본진과 이어진 전장 가운데 내 본진에서 가장 먼 곳에 함대 둘이 먼저 가 있다
    const c = T.S.filter((s) => !s.hq && s.nb.includes(1)).sort((a, b) => hops(T, b.i, 0) - hops(T, a.i, 0) || Math.abs(b.x - XM / 2) - Math.abs(a.x - XM / 2))[0];
    if (c) { c.c = 60; c.own = 1; c.fx.scan = 60; const L = T.F.filter((f) => f.side === 0 && !f.flag).slice(-2); for (const f of L) f.at = c.i; for (const f of T.F) if (f.side === 1 && f.at === c.i && !f.flag) f.at = 1; }
  } else if (k === "supply") T.energy = E_MAX;
  place(T, 1);
  return true;
}
const SK = (T, k) => T.strat === k;

// ── 전역 진행 ──
const ev = (T, e) => { if (T.ev.length < 60) T.ev.push(e); };
export const power = (f) => (f.dead ? 0 : f.pw * f.str);
// 전장 s 의 [아군, 적] 전력(와 있는 함대만)
export function forces(T, s) { let a = 0, b = 0; for (const f of T.F) if (!f.dead && f.at === s && f.to < 0) { if (f.side) b += power(f); else a += power(f); } return [a, b]; }
// 보이는가: 아군 전장 · 아군 함대가 있는 전장 · 아군 전장과 이어진 전장 · 정찰한 전장
export function visible(T, s) { const S = T.S[s]; if (S.own === 1 || S.fx.scan > T.t) return true; for (const f of T.F) if (!f.dead && f.side === 0 && f.at === s && f.to < 0) return true; for (const j of S.nb) if (T.S[j].own === 1) return true; return false; }
// 전장 s 에 걸린 효과가 싸움에 주는 보정 (상한 있음). a* = 아군 · b* = 적
export function mods(T, s) {
  const F = T.S[s].fx, t = T.t, o = (k) => F[k] > t;
  return { aAtk: Math.min(1.6, (o("fire") ? 1.35 : 1) * (o("surge") ? 1.25 : 1)), aDef: o("guard") ? 0.6 : 1, aReg: o("repair") ? 1 : 0, aFast: o("rush") ? 2 : 1,
    bAtk: o("jam") ? 0.7 : 1, bDef: o("scan") ? 1.15 : 1, bSlow: o("snare") ? 0.5 : 1, burn: o("strike") ? 1 : 0, bCap: o("smoke") ? 0.5 : 1, ctl: o("surge") ? 1.5 : 1 };
}
// 전장 s 에 지금 걸린 효과: [{ k, left, dur }]
export function effects(T, s) { const out = [], F = T.S[s].fx; for (const k in F) if (CARDS[k] && F[k] > T.t) out.push({ k, left: F[k] - T.t, dur: CARDS[k].dur }); return out; }
// 카드 k 를 전장 s 에 놓을 수 있는가: 되면 "", 안 되면 까닭
export function cardOk(T, k, s) {
  const C = CARDS[k], S = T.S[s]; if (!C || !S) return "전장에 끌어다 놓으세요";
  if (C.buff) { if (S.own !== 1 && !T.F.some((f) => f.side === 0 && !f.dead && (f.at === s || f.to === s))) return "아군이 없는 전장입니다"; }
  else if (k !== "scan" && !visible(T, s)) return "보이지 않는 전장입니다";
  return "";
}
export const count = (T) => { let a = 0, b = 0; for (const s of T.S) { if (s.own === 1) a++; else if (s.own === -1) b++; } return [a, b]; };
// 출격할 수 있는가: 아군 함대가 와 있거나 아군 전장과 이어진 전장 (조용한 아군 전장은 빼고)
export function canSortie(T, s) {
  const S = T.S[s], [a, b] = forces(T, s);
  if (T.over || !T.strat) return "지금은 나갈 수 없습니다";
  if (T.sortieCd > T.t) return "재정비 중입니다";
  if (S.own === 1 && S.c >= 100 && b <= 0) return "조용한 전장입니다";
  if (!(a > 0 || S.own === 1 || S.nb.some((j) => T.S[j].own === 1))) return "너무 깊은 전장입니다";
  return "";
}
// 함대 자리: 전장 가운데를 사이에 두고 편끼리 줄지어 선다 (아군은 내 본진 쪽). snap = 바로 그 자리에 놓는다
function place(T, snap, dt = 0) {
  const n = T.S.map(() => [0, 0]);
  for (const f of T.F) {
    if (f.dead) continue;
    const S = T.S[f.at], sg = f.side ? -1 : 1, k = n[f.at][f.side]++, col = ((k + 1) >> 1) * (k & 1 ? 1 : -1), row = (k / 5) | 0;
    let gx = S.x + col * 4.6 + (row ? 2.3 : 0), gz = S.z + sg * (4.2 + row * 4.4 + Math.abs(col) * 0.5);
    gx = clamp(gx, 2, XM - 2); gz = clamp(gz, 2, ZM - 2);
    if (f.to >= 0) { const D = T.S[f.to], dx = D.x - S.x, dz = D.z - S.z, e = f.pg * f.pg * (3 - 2 * f.pg); gx += dx * e; gz += dz * e; }
    if (snap) { f.x = gx; f.z = gz; continue; }
    const dx = gx - f.x, dz = gz - f.z, d = Math.hypot(dx, dz), v = Math.min(d, SPD * 2.2 * dt);
    if (d > 0.01) { f.x += (dx / d) * v; f.z += (dz / d) * v; if (d > 0.4) { f.hx = dx / d; f.hz = dz / d; } }
  }
}
function setOwn(T, S, own) {
  if (S.own === own) return;
  const was = S.own; S.own = own;
  if (was === 1) T.lostSec++;
  ev(T, { t: "own", s: S.i, own, was });
  if (S.hq === 2 && own === 1) T.over = { win: true, why: "hq" };
  else if (S.hq === 1 && own === -1) T.over = { win: false, why: "hq" };
}
export function addControl(T, s, d) { const S = T.S[s]; if (S.hq && d * (S.hq === 1 ? -1 : 1) > 0) d *= 0.55; S.c = clamp(S.c + d, -100, 100); if (S.c >= OWN_AT) setOwn(T, S, 1); else if (S.c <= -OWN_AT) setOwn(T, S, -1); else if ((S.own === 1 && S.c < 0) || (S.own === -1 && S.c > 0)) setOwn(T, S, 0); }
function killFleet(T, f) { f.dead = 1; f.str = 0; f.to = -1; f.st = "idle"; f.respT = T.t + RESPAWN * (f.side === 0 && SK(T, "supply") ? 0.6 : 1) * (f.flag ? 1.5 : 1); if (f.side) T.kills++; ev(T, { t: "die", f: f.id, x: f.x, z: f.z, side: f.side }); }
function hitFleet(T, f, d) { if (f.dead) return; f.str -= d; if (f.str <= 0.03) killFleet(T, f); }
function go(T, f, to, fast = 1) { if (to === f.at) return; f.to = to; f.pg = 0; f.fast = fast; }
// 편 side 의 함대 판단: 지키기 · 치기 · 앞으로 나가기 · 물러나 고치기
function think(T, f) {
  const side = f.side, me = side ? -1 : 1, S = T.S[f.at], [a, b] = forces(T, f.at), mine = side ? b : a, foe = side ? a : b, hqI = side ? 1 : 0, foeHq = side ? 0 : 1;
  const agg = side ? DK[T.diff].agg * (0.9 + T.p * 0.03) : SK(T, "wall") ? 0.75 : 1;
  // 물러나기: 전력이 바닥나면 가까운 아군 전장으로
  if (f.st === "fix") { if (f.str >= BACK) f.st = "idle"; else if (S.own === me && foe <= 0) return; }
  if (f.str < FLEE && !(f.flag && f.at === hqI)) {
    f.st = "fix";
    if (S.own === me && foe <= 0) return;
    let best = -1, bs = 1e9; for (const j of S.nb) { const N = T.S[j], fo = forces(T, j)[side ? 0 : 1]; const sc = (N.own === me ? 0 : 5) + fo * 3 + hops(T, j, hqI); if (sc < bs) { bs = sc; best = j; } }
    if (best >= 0) go(T, f, best);
    return;
  }
  if (foe > 0 && !(f.st === "fix")) { if (!(mine < foe * 0.45 && S.own !== me)) return; }   // 싸우는 중 (크게 밀리는 남의 전장이면 빠진다)
  if (f.flag) { if (f.at !== hqI) go(T, f, T.S[f.at].nb.slice().sort((x, y) => hops(T, x, hqI) - hops(T, y, hqI))[0]); return; }   // 기함은 본진을 지킨다
  // 머무는 값: 전선의 아군 전장을 혼자 지키고 있으면 높다
  const front = (N) => N.nb.some((j) => T.S[j].own !== me), alone = (j) => !T.F.some((o) => o !== f && !o.dead && o.side === side && (o.to < 0 ? o.at === j : o.to === j));
  let bestV = S.own === me ? (front(S) ? (alone(f.at) ? 1.05 : 0.45) : 0.05) : S.c * me < OWN_AT ? 1.3 : 0.3, best = -1;
  if (S.hq && S.own === me && alone(f.at)) bestV = 1.6;
  const spearPath = !side && SK(T, "spear") ? T.spear || (T.spear = spearRoute(T)) : null;
  for (const j of S.nb) {
    const N = T.S[j], fr = forces(T, j), nf = fr[side ? 0 : 1], nm = fr[side ? 1 : 0], going = T.F.filter((o) => o !== f && !o.dead && o.side === side && o.to === j).length, seen = side ? true : visible(T, j);
    let v;
    if (N.own === me) v = nf > 0 || T.F.some((o) => !o.dead && o.side !== side && o.to === j) ? 1.5 + (N.hq ? 2 : 0) - nm * 0.25 - going * 0.3 : front(N) && !front(S) ? 0.5 - (nm + going) * 0.12 : hops(T, j, foeHq) < hops(T, f.at, foeHq) && !front(S) ? 0.25 : -1;
    else { v = (1.0 + (N.hq ? 0.5 : 0) - (seen ? nf : 0.9) * 0.55 + Math.min(2, nm + going) * 0.28 + (N.own === 0 ? 0.15 : 0)) * agg; if (spearPath && spearPath.includes(j)) v *= 1.45; if (nf > (nm + going * 0.8 + f.str * f.pw) * 1.5) v -= 0.6; }
    v += rnd(T) * 0.16;
    if (v > bestV) { bestV = v; best = j; }
  }
  if (best >= 0) go(T, f, best, T.S[best].k === "lane" || S.k === "lane" ? 1.3 : 1);
}
// 집중 돌파의 축: 내 본진에서 적 본진까지 가장 짧은 길
function spearRoute(T) { const D = T.S.map((s) => hops(T, s.i, 1)), out = []; let cur = 0; while (cur !== 1 && out.length < 12) { cur = T.S[cur].nb.slice().sort((a, b) => D[a] - D[b] || T.S[a].c - T.S[b].c)[0]; out.push(cur); } return out; }
// 적 전술: 가끔 포격 · 화력 지원 · 예비대
function foeTactic(T) {
  const K = DK[T.diff], r = rnd(T);
  T.foeTac = T.t + (62 + rnd(T) * 30) * K.tac * (1 - T.p * 0.03);
  if (r < 0.4) { let best = -1, bs = 0; T.S.forEach((s) => { const [a, b] = forces(T, s.i); if (a > 0 && b > 0 && a > bs) { bs = a; best = s.i; } }); if (best >= 0) { for (const f of T.F) if (f.side === 0 && f.at === best && f.to < 0 && !f.dead) hitFleet(T, f, 0.14); ev(T, { t: "tac", k: "strike", s: best, side: 1 }); return; } }
  if (r < 0.75) { const L = T.S.filter((s) => s.own !== -1 && forces(T, s.i)[1] > 0); if (L.length) { const s = L[ri(T, L.length)]; addControl(T, s.i, -14); ev(T, { t: "tac", k: "push", s: s.i, side: 1 }); return; } }
  const d = T.F.find((f) => f.side === 1 && f.dead); if (d) { d.respT = T.t; ev(T, { t: "tac", k: "reserve", s: 1, side: 1 }); }
}
function goalTick(T) {
  const [a] = count(T), left = T.dur - T.t;
  for (const g of T.goals) {
    const v = g.k === "sec" ? a : g.k === "sortie" ? T.swon : g.k === "ace" ? T.aces : g.k === "base" ? T.bases : g.k === "kill" ? T.kills : g.k === "hq" ? (T.over && T.over.win && T.over.why === "hq" && left >= 180 ? 1 : 0) : g.k === "keep" ? (T.lostSec ? 0 : T.over && T.over.win ? 1 : 0) : 0;
    if (g.k === "sec") g.v = Math.max(g.v, v); else g.v = v;
    if (!g.ok && g.v >= g.n) { g.ok = 1; ev(T, { t: "goal", k: g.k }); }
  }
}
// 전역을 dt 초 진행한다 (전략을 고르기 전 · 끝난 뒤에는 흐르지 않는다)
export function step(T, dt) {
  if (T.over || !T.strat) return;
  T.t += dt;
  // 에너지 · 손패 채우기
  if (T.energy < E_MAX) { T.eT += dt * (SK(T, "supply") ? 1.4 : 1); if (T.eT >= E_RATE) { T.eT -= E_RATE; T.energy++; } } else T.eT = 0;
  for (let k = T.refill.length - 1; k >= 0; k--) if (T.refill[k].t <= T.t) { const r = T.refill.splice(k, 1)[0]; if (!T.pile.length) { T.pile = shuffle(T, T.deck.map((_, i) => i).filter((i) => !T.hand.includes(i))); } if (T.pile.length) T.hand[r.i] = T.pile.shift(); }
  // 이동 · 되살아나기
  for (const f of T.F) {
    if (f.dead) { if (T.t >= f.respT) { f.dead = 0; f.str = 0.65; f.at = f.side ? 1 : 0; f.to = -1; f.st = "idle"; const S = T.S[f.at]; f.x = S.x; f.z = S.z + (f.side ? -7 : 7); ev(T, { t: "warp", f: f.id }); } continue; }
    if (f.to >= 0) { const A = T.S[f.at], B = T.S[f.to]; f.pg += (dt * SPD * f.fast * (f.side ? (A.fx.snare > T.t || B.fx.snare > T.t ? 0.5 : 1) : (A.fx.rush > T.t || B.fx.rush > T.t ? 2 : 1))) / Math.max(8, Math.hypot(A.x - B.x, A.z - B.z)); if (f.pg >= 1) { f.at = f.to; f.to = -1; f.pg = 0; f.fast = 1; } }
  }
  // 전장마다: 교전 · 우세도 · 수리
  for (const S of T.S) {
    let a = 0, b = 0, na = 0, nb = 0;
    for (const f of T.F) if (!f.dead && f.at === S.i && f.to < 0) { if (f.side) { b += power(f); nb++; } else { a += power(f); na++; } }
    const M = SMOD[S.k] || SMOD.open, atk = M.atk || 1, X = mods(T, S.i);
    if (a > 0 && b > 0) {
      const defA = (S.own === 1 ? (M.def || 1) * (SK(T, "wall") ? 0.75 : 1) : 1) * X.aDef, defB = (S.own === -1 ? M.def || 1 : 1) * X.bDef, ae = a * X.aAtk, be = b * X.bAtk;
      const da = KD * be * atk * defA * dt, db = KD * ae * atk * defB * dt;
      for (const f of T.F) if (!f.dead && f.at === S.i && f.to < 0) { hitFleet(T, f, (f.side ? db / nb : da / na) / f.pw); if (!f.dead) f.eng = 1; }
      const d = ((ae - be) / (ae + be)) * (100 / TAU) * dt;
      addControl(T, S.i, d > 0 ? d * X.ctl * (SK(T, "spear") ? 1.3 : 1) : d * X.bCap);
    } else {
      if (a > 0) addControl(T, S.i, Math.min(1, a) * (100 / CAP_T) * dt * X.ctl * (SK(T, "spear") && S.own !== 1 ? 1.3 : 1));
      else if (b > 0) addControl(T, S.i, -Math.min(1, b) * (100 / CAP_T) * dt * X.bCap);
      for (const f of T.F) if (!f.dead && f.at === S.i && f.to < 0) { f.eng = -1; const me = f.side ? -1 : 1; if (S.own === me && f.str < 1 && !(f.side && X.bSlow < 1)) f.str = Math.min(1, f.str + REGEN * (M.reg || 1) * (f.side === 0 && SK(T, "wall") ? 1.5 : 1) * dt); }
    }
    if (X.aReg || X.burn) for (const f of T.F) if (!f.dead && f.at === S.i && f.to < 0) { if (f.side) { if (X.burn) hitFleet(T, f, 0.004 * dt); } else if (X.aReg && f.str < 1) f.str = Math.min(1, f.str + 0.012 * dt); }
    if (T.over) break;
  }
  // 판단
  if (!T.over) for (const f of T.F) if (!f.dead && f.to < 0 && (f.tk -= dt) <= 0) { f.tk = THINK * (0.8 + rnd(T) * 0.4); think(T, f); }
  if (!T.over && T.t >= T.foeTac) foeTactic(T);
  place(T, 0, dt);
  // 시간 종료: 점령한 전장 수로 판정 (같으면 우세도 합)
  if (!T.over && T.t >= T.dur) { const [a, b] = count(T); let sum = 0; for (const s of T.S) sum += s.c; T.over = { win: a > b || (a === b && sum > 0), why: "time" }; }
  goalTick(T);
}
// 손패 i 의 카드를 쓴다. 전장 카드면 sec 이 있어야 한다. 돌려주는 값: 안 되면 까닭, 되면 ""
export function playCard(T, i, sec = -1) {
  if (T.over || !T.strat) return "";
  const di = T.hand[i], k = di >= 0 ? T.deck[di] : null; if (!k) return "";
  const C = CARDS[k];
  if (T.energy < C.cost) return "에너지가 모자랍니다";
  const why = cardOk(T, k, sec); if (why) return why;
  const S = T.S[sec];
  S.fx[k] = T.t + C.dur;
  if (k === "strike") { for (const f of T.F) if (f.side === 1 && !f.dead && f.at === sec && f.to < 0) hitFleet(T, f, 0.08); }
  else if (k === "rush") { const L = T.F.filter((f) => f.side === 0 && !f.dead && !f.flag && f.to < 0 && f.at !== sec && f.st !== "fix" && T.S[f.at].nb.includes(sec)).sort((x, y) => forces(T, x.at)[1] - forces(T, y.at)[1] || y.str - x.str); if (L.length) { go(T, L[0], sec, 1.4); L[0].tk = 8; } }
  T.energy -= C.cost; T.hand[i] = -1; T.refill.push({ i, t: T.t + REFILL }); T.used++;
  ev(T, { t: "tac", k, s: sec, side: 0 });
  return "";
}

// ── 출격 ──
// 전장 s 로 출격한다: 승리 조건을 후보 가운데서 뽑는다. 돌려주는 값 = { s, obj, foe(적 세기 0.6~1.8), ally } (안 되면 null)
export function sortieStart(st, s) {
  const T = st.th; if (!T || canSortie(T, s)) return null;
  const S = T.S[s], [a, b] = forces(T, s), K = DK[T.diff];
  T.sortie = { s, obj: S.objs[ri(T, S.objs.length)], foe: clamp((0.75 + b * 0.22 + (S.hq === 2 ? 0.25 : 0) + T.p * 0.04) * K.fpv, 0.6, 1.9), ally: clamp(0.6 + a * 0.25, 0.5, 1.6), t0: T.t };
  S.fx.scan = Math.max(S.fx.scan || 0, T.t + 60); st.stats.sorties++;
  return T.sortie;
}
// 출격 끝: res = "win" | "fail"(격추) | "abort"(철수). 돌려주는 값 = { res, s, obj, dc(우세도 변화), own0, own1 }
export function sortieEnd(st, res) {
  const T = st.th, q = T && T.sortie; if (!q) return null;
  T.sortie = null;
  const S = T.S[q.s], c0 = S.c, own0 = S.own, raid = SK(T, "raid");
  if (!T.over) {
    if (res === "win") {
      for (const f of T.F) if (f.side === 1 && !f.dead && f.at === q.s && f.to < 0) hitFleet(T, f, SORTIE_HIT * (raid ? 1.4 : 1));
      addControl(T, q.s, SORTIE_WIN * (raid ? 1.4 : 1));
      T.swon++; st.stats.swon++; if (q.obj === "ace") { T.aces++; S.fx.jam = T.t + 60; } if (q.obj === "base") T.bases++;
      if (q.obj === "block") for (const f of T.F) if (f.side === 1 && f.dead) f.respT += 40;
      T.sortieCd = T.t + 4;
    } else { if (res === "fail") addControl(T, q.s, -SORTIE_FAIL); T.sortieCd = T.t + SORTIE_CD[res === "fail" ? 1 : 0] * (raid ? 0.5 : 1); }
    goalTick(T);
  }
  return { res, s: q.s, obj: q.obj, dc: Math.round(S.c - c0), own0, own1: S.own };
}

// ── 전역 끝 정산 ──
// 돌려주는 값 = { p, win, why, took(점령), over("" | "win" | "lose"), sec: [아군, 적], goals(이번에 달성한 수), goalList, tiers: [새로 넘은 단계 포인트…], card(새 카드), lives }
export function finishTheater(st) {
  const T = st.th; if (!T || !T.over || T.closed) return null;
  T.closed = 1; goalTick(T);
  const p = T.p, win = T.over.win, sec = count(T), got = T.goals.filter((g) => g.ok).length, tiers = [];
  st.goals += got;
  while (st.tier < GOAL_TIERS.length && st.goals >= GOAL_TIERS[st.tier][0]) tiers.push(GOAL_TIERS[st.tier++][1]);
  let card = null;
  if (win) { st.done[p] = 1; st.stats.won++; if (st.deck.length < DECK_MAX) { const o = { seed: T.seed ^ 0x51ed }; card = wpick(o, CKEYS, CKEYS.map((k) => [5, 3, 2][CARDS[k].rar])); st.deck.push(card); } if (conquered(st) === 7) st.over = "win"; }
  else { st.lives--; st.stats.lost++; st.tries[p]++; if (st.lives <= 0) st.over = "lose"; }
  const rep = { p, win, why: T.over.why, took: win, over: st.over, sec, goals: got, goalList: T.goals.map((g) => ({ k: g.k, n: g.n, ok: g.ok })), tiers, card, lives: st.lives, t: Math.round(T.t), swon: T.swon };
  st.at = -1; st.th = null;
  return rep;
}
// 시험·봇용: 전략을 고르고 끝까지 돌린다. bot(T) 를 주면 1초마다 부른다
export function runToEnd(st, bot, dt = 0.5) { const T = st.th; if (!T.strat) choose(st, T.strats[0]); let acc = 0; while (!T.over) { step(T, dt); T.ev.length = 0; if (bot && (acc += dt) >= 1) { acc = 0; bot(T); } } }
// 타일마다 어느 전장인가(가장 가까운 전장) + 전장 경계 타일인가. { sec: Uint8Array, edge: Uint8Array }
const STC = new Map();
export function sectorTiles(T) {
  let o = STC.get(T.seed); if (o) return o;
  const sec = new Uint8Array(NT), edge = new Uint8Array(NT);
  for (let i = 0; i < NT; i++) { let b = 0, bd = 1e9; for (const s of T.S) { const d = (TXA[i] - s.x) ** 2 + (TZA[i] - s.z) ** 2; if (d < bd) { bd = d; b = s.i; } } sec[i] = b; }
  for (let i = 0; i < NT; i++) for (const j of NB[i]) if (sec[j] !== sec[i]) { edge[i] = 1; break; }
  if (STC.size > 6) STC.clear();
  STC.set(T.seed, (o = { sec, edge })); return o;
}
