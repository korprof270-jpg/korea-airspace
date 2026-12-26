// 함대전의 대형 · 이름난 함대 · 훈련도 (화면 없음. fleetwarcore.js 가 전투에 얹고 fleetwarui.js 가 배치 판에 보여 준다)
//  · 판: 주인 없는 육각 구역 91칸(가로 13 × 세로 7, 번호 = 가로 * 7 + 세로). 전대 하나가 한 칸. 우리는 왼쪽 네 줄, 적은 오른쪽 네 줄에서 시작해 어디로든 옮긴다
//  · 열(전열 · 중열 · 후열)은 가장 가까운 적까지의 거리로 정해진다. 구역마다 지형이 있고 행성마다 다르다
//  · 대형: 쐐기(공격) · 방패벽(방어) · 초승달(전략) · 함대 고유 대형. 공격 > 전략 > 방어 > 공격 순으로 유리하다
//  · 보정은 함선마다 다르다: 대형의 덕을 보는 몫(SHARE) × 선 자리가 맞는 정도(FIT) × 대형을 지금 얼마나 잘 지키는가(결속)
//  · 훈련도 q(0~1): 높으면 제자리를 칼같이 지키고 함께 돌고 함께 쏜다. 낮으면 줄이 비뚤고, 지휘함을 잃으면 한동안 흩어진다
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const ROWN = ["전열", "중열", "후열"];
// g 화력 · d 방어 · v 속도
export const FORM = {
  atk: { n: "쐐기", ty: "공격", ic: "▲", g: 0.24, d: -0.08, v: 0.12, tip: "화력과 속도가 오른다. 측면과 후방이 약하다" },
  def: { n: "방패벽", ty: "방어", ic: "■", g: -0.06, d: 0.3, v: -0.12, tip: "정면 방어가 크게 오른다. 느려지고 후방이 매우 약하다" },
  str: { n: "초승달", ty: "전략", ic: "☾", g: 0.13, d: 0.12, v: 0.05, tip: "측면 공격에 강하고 약점이 적다. 큰 배는 효과를 덜 받는다" },
};
export const BEATS = { atk: "str", str: "def", def: "atk" };
// 대형의 덕을 보는 몫: 방어력이 낮은 배는 방패벽에 서도 효과가 작고, 굼뜬 배는 초승달을 못 따라간다
const SHARE = {
  atk: { flag: 0.7, bat: 0.8, cru: 1, des: 1.15, car: 0.3, sup: 0.3, shd: 0.6, ram: 1.3, mis: 0.7, snp: 0.7, aa: 0.8, gat: 0.3 },
  def: { flag: 1.05, bat: 1.15, cru: 0.75, des: 0.35, car: 0.4, sup: 0.4, shd: 1.35, ram: 0.6, mis: 0.5, snp: 0.7, aa: 0.7, gat: 0.6 },
  str: { flag: 0.6, bat: 0.5, cru: 1, des: 1.1, car: 1, sup: 0.9, shd: 0.7, ram: 0.8, mis: 1.25, snp: 1.25, aa: 0.9, gat: 0.8 },
};
// 열이 맞는 정도 [전열, 중열, 후열]
const FIT = { flag: [0.9, 1.05, 1], bat: [1.1, 1, 0.78], cru: [1.03, 1.05, 0.88], des: [1, 1, 0.85], car: [0.62, 0.9, 1.14], sup: [0.62, 0.92, 1.12], shd: [1.12, 1.05, 0.82], ram: [1.1, 0.95, 0.75], mis: [0.75, 1, 1.12], snp: [0.72, 1, 1.12], aa: [0.95, 1.08, 1], gat: [0.7, 1, 1.1] };
const ROWG = [1.08, 1, 0.9], ROWD = [0.96, 1.04, 1.15];
const SUP = { com: 1, rad: 1, rep: 1, ew: 1 };
const kind = (k, rl) => (rl ? (SUP[rl] ? "sup" : rl) : k);
// 함선 하나의 보정 (대형을 완벽히 지킬 때). g · d 대형 몫, f 자리 몫
export function shipFx(k, rl, row, form, sig) {
  const t = kind(k, rl), F = FORM[form], S = sig && sig.form === form ? sig : null, sh = (SHARE[form][t] || 0.5) * (S && S.sh && S.sh[t] ? S.sh[t] : 1);
  const up = (v) => (v > 0 ? v * sh : v), g = up(F.g + (S ? S.g || 0 : 0)), d = up(F.d + (S ? S.d || 0 : 0));
  return { g, d, v: F.v + (S ? S.v || 0 : 0), f: (FIT[t] || FIT.cru)[row] ?? 1, rg: ROWG[row], rd: ROWD[row] };
}
export const edgeOf = (a, b) => (BEATS[a] === b ? 1 : BEATS[b] === a ? -1 : 0);
export const EDGE = [0.4, 1, 1.75];   // 상성이 불리 · 비김 · 유리할 때 대형 효과의 배율

// ── 우리 함대 여섯 ── a 공격 · d 방어 · s 기동 · t 훈련 (1~10). sig 고유 대형(바탕 대형에 덧붙는 값)
export const MYNM = "북극성 함대";   // 우리 함대는 이름이 하나다. 싸움마다 고르는 것은 스타일(ty)
export const FLEETS = [
  { id: "wolf", ty: "돌격형", n: "이리떼 함대", c: "#ff9a5a", a: 8, d: 3, s: 8, t: 6, best: "atk", say: "공격력과 기동력이 높아 선제공격에 유리하다. 방어는 약하다", sig: { n: "이리떼", form: "atk", g: 0.08, v: 0.1, sh: { des: 1.5, cru: 1.15 }, tip: "구축함과 순양함의 화력이 크게 오른다" } },
  { id: "rock", ty: "방어형", n: "너럭바위 함대", c: "#8fb0c8", a: 4, d: 9, s: 3, t: 6, best: "def", say: "방어력이 가장 높아 버티는 싸움에 유리하다. 이동은 느리다", sig: { n: "통바위", form: "def", d: 0.12, g: 0.02, sh: { bat: 1.15, shd: 1.2, des: 1.6 }, tip: "구축함 같은 작은 배도 방어 효과를 크게 받는다" } },
  { id: "pole", ty: "균형형", n: "북극성 함대", c: "#8fe8ff", a: 6, d: 6, s: 5, t: 10, best: "all", say: "훈련도가 가장 높아 대형을 빨리 바꾸고 잘 흐트러지지 않는다", sig: { n: "한 몸", form: "str", g: 0.05, d: 0.06, sh: { bat: 1.7, flag: 1.4 }, tip: "움직임이 둔한 전함과 기함도 대형 효과를 크게 받는다" } },
  { id: "hawk", ty: "포격형", n: "매눈 함대", c: "#ffe08a", a: 7, d: 4, s: 4, t: 7, best: "str", say: "사거리가 길어 원거리 포격에 유리하다. 근접전에는 약하다", rng: 1.12, sig: { n: "먼눈", form: "str", g: 0.12, d: -0.05, sh: { bat: 1.6 }, tip: "전함의 포격 화력이 크게 오르고 방어는 조금 내려간다" } },
  { id: "hive", ty: "항모형", n: "벌집 함대", c: "#ffc861", a: 5, d: 5, s: 6, t: 5, best: "str", say: "전투기를 45% 더 띄워 제공권 장악에 유리하다", hang: 1.45, sig: { n: "벌집", form: "def", g: 0.1, d: -0.06, sh: { car: 2.2, aa: 1.4 }, tip: "항모와 방공함의 효과가 크게 오른다" } },
  { id: "fog", ty: "기습형", n: "밤안개 함대", c: "#b79cff", a: 6, d: 3, s: 9, t: 8, best: "str", say: "빠른 기동력으로 기습과 측면 공격에 유리하다. 방어는 약하다", dodge: 0.1, sig: { n: "옆구리", form: "atk", d: 0.14, v: 0.16, sh: { cru: 1.2 }, tip: "이동 속도가 크게 오르고 쐐기의 방어 약점이 줄어든다" } },
];
// ── 휴마 연합 다섯 나라 ── 누리 대륙 서쪽의 나라들. 기계제국 앞에서는 한편이지만 우주에서는 땅을 두고 겨룬다. 관계에 따라 동맹도 적도 된다. look 배의 생김새(fleetwarmap.js NATS) · c 지도 색 · rel 처음 관계
// 나라 함대의 역할: 능력치 차이 [공격, 방어, 기동, 훈련] · 즐겨 쓰는 대형("" 는 나라 대형) · 특징
export const ROLES = {
  main: { n: "주력", st: [1, 1, 0, 1], f: "", say: "피해를 빨리 복구한다" },
  dash: { n: "돌격", st: [2, -1, 1, 0], f: "atk", say: "공격할 때 15% 강하다" },
  wall: { n: "방벽", st: [-1, 3, -1, 0], f: "def", say: "지킬 때 25% 강하다" },
  fast: { n: "기동", st: [0, -1, 3, 0], f: "atk", say: "한 차례에 세 칸 움직인다" },
  gun: { n: "포격", st: [2, -2, -1, 1], f: "str", say: "옆 지역의 싸움을 거든다" },
  air: { n: "항모", st: [1, 0, 1, -1], f: "str", say: "상대의 지형 이점을 절반으로 줄인다" },
};
// fl: 나라가 거느린 함대들 [이름, 역할, 함선 수]
export const NATIONS = [
  { id: "hanul", look: "pole", nat: "한울 공화국", s2: "한울", n: "수도 함대", fl: [["수도", "main", 8], ["새벽", "dash", 7], ["성문", "wall", 7], ["은하수", "gun", 6], ["전령", "fast", 6]], c: "#d9dcea", a: 6, d: 6, s: 5, t: 9, rel: 15, best: "str", say: "훈련도가 높고 능력치가 고르다" },
  { id: "haerim", look: "hawk", nat: "해림 해양국", s2: "해림", n: "등대 함대", fl: [["등대", "gun", 7], ["닻", "main", 6], ["밀물", "dash", 6], ["방파제", "wall", 6], ["수평선", "gun", 6], ["썰물", "fast", 5], ["갈매기", "air", 5]], c: "#6f78f0", a: 8, d: 4, s: 4, t: 7, rel: 0, best: "str", say: "공격력이 높고 사거리가 길다. 방어는 약하다" },
  { id: "bukseol", look: "fog", nat: "북설 연방", s2: "북설", n: "빙하 함대", fl: [["빙하", "main", 6], ["눈보라", "fast", 6], ["북풍", "dash", 6], ["설원", "wall", 5], ["서리", "fast", 5], ["고드름", "gun", 5]], c: "#c79af2", a: 6, d: 4, s: 9, t: 8, rel: -10, best: "atk", say: "가장 빠르고 기습에 유리하다. 방어는 약하다" },
  { id: "jeoksa", look: "rock", nat: "적사 자치령", s2: "적사", n: "붉은바위 함대", fl: [["붉은바위", "wall", 8], ["사암", "main", 8], ["협곡", "wall", 8], ["모래폭풍", "dash", 7], ["망치", "gun", 7]], c: "#d98f3e", a: 4, d: 9, s: 3, t: 6, rel: -5, best: "def", say: "방어력이 가장 높다. 이동이 느리다" },
  { id: "namdo", look: "hive", nat: "남도 군도 왕국", s2: "남도", n: "산호 함대", fl: [["산호", "air", 5], ["야자", "main", 5], ["화산섬", "dash", 6], ["조개", "wall", 5], ["파도", "fast", 5], ["무역풍", "air", 6], ["날치", "dash", 5], ["열대어", "fast", 5]], c: "#48d08a", a: 5, d: 5, s: 7, t: 5, rel: 10, best: "def", say: "전투기가 많고 기동이 빠르다. 훈련도가 낮다" },
];
export const OLDFL = { crane: "hawk", tusk: "rock" };   // 없어진 함대 → 이어받는 함대 (저장된 판)
export const STATS = [["a", "공격"], ["d", "방어"], ["s", "기동"], ["t", "훈련"]];
// 행성마다 핵심 구역을 지키는 적의 이름난 함대
export const FOES = [
  { n: "불씨 돌격대", a: 6, d: 3, s: 8, t: 4, best: "atk", say: "기동력이 높다. 훈련도와 방어가 낮다" },
  { n: "독버섯 전단", a: 6, d: 5, s: 3, t: 5, best: "def", say: "방어와 미사일 공격 위주다. 이동이 느리다" },
  { n: "까마귀 항모단", a: 5, d: 5, s: 6, t: 6, best: "str", say: "항모가 많아 전투기 공격이 강하다" },
  { n: "붉은뿔 기동대", a: 7, d: 4, s: 7, t: 6, best: "atk", say: "충각함으로 돌격한다. 방어가 약하다" },
  { n: "먹구름 주력", a: 6, d: 7, s: 3, t: 7, best: "def", say: "전함이 많아 방어와 화력이 높다. 이동이 느리다" },
  { n: "은고리 친위대", a: 5, d: 7, s: 5, t: 8, best: "def", say: "방패함이 많아 방어가 높고 훈련도도 높다" },
  { n: "서릿발 정예", a: 7, d: 6, s: 7, t: 9, best: "str", say: "모든 능력이 높고 우리 대형에 유리한 대형으로 맞선다" },
];
export const fleetById = (id) => FLEETS.find((f) => f.id === id) || null;
export const drillOf = (t) => clamp(0.2 + t * 0.08, 0.2, 1);
export const drillN = (q) => (q >= 0.88 ? "정예" : q >= 0.7 ? "숙련" : q >= 0.5 ? "보통" : "오합지졸");

// ── 저장 (st.fs) ── last 마지막에 고른 함대. 강화 단계는 fleetwarcore.js fleetOf 가 함대마다 따로 둔다
export function fsOf(st) { return st.fs && typeof st.fs === "object" ? st.fs : (st.fs = {}); }
export function statOf(st, id) { const F = fleetById(id); if (!F) return null; const o = { id }; for (const [k] of STATS) o[k] = F[k]; return o; }

// ── 육각 구역 ── 한 변 500, 이웃 사이 866
export const HC = 13, HR = 7, HEXN = HC * HR, HEXS = 500, HEXD = 866;
export const HX = Array.from({ length: HEXN }, (_, i) => { const c = (i / HR) | 0, r = i % HR; return { c, r, x: (c - (HC - 1) / 2) * 750, z: (r - (HR - 1) / 2) * HEXD + (c % 2 ? 216.5 : -216.5) }; });
export function hexAt(x, z) { let b = -1, bd = 1e12; for (let i = 0; i < HEXN; i++) { const d = (HX[i].x - x) ** 2 + (HX[i].z - z) ** 2; if (d < bd) { bd = d; b = i; } } return b; }
export const hexDist = (a, b) => Math.hypot(HX[a].x - HX[b].x, HX[a].z - HX[b].z);
const toHex = (sd, c) => { const r = (c / 3) | 0; return (sd ? HC - 4 + r : 3 - r) * HR + 1 + (c % 3) * 2; };   // 대형의 기본 자리(열 * 3 + 줄) → 시작 구역
export const HOMEN = 4 * HR;   // 배치할 수 있는 구역 수 (왼쪽 네 줄)
export const homeRow = (sd, c) => (sd ? [0, 1, 2, 2][clamp(HX[c].c - HC + 4, 0, 3)] : [2, 2, 1, 0][clamp(HX[c].c, 0, 3)]);
// ── 바라보는 방향 ── 맞는 피해의 배율 [정면, 측면, 후방]. 방패벽은 앞이 단단한 대신 뒤가 무르고, 초승달은 고르게 버틴다
export const FACE = { atk: [0.95, 1.3, 1.5], def: [0.76, 1.18, 1.7], str: [1, 1.12, 1.35] };
export const sideOf = (yaw, dx, dz) => { let a = Math.atan2(dx, dz) - yaw; a = Math.abs(a - Math.round(a / (2 * Math.PI)) * 2 * Math.PI); return a < 1.15 ? 0 : a < 2.2 ? 1 : 2; };
// ── 지형 ── look: rock 떠 있는 바위 · veil 구름 · high 높은 봉우리 · pit 깊은 골짜기 · wreck 잔해. g 화력 · d 방어 · v 속도 · h 1초에 고쳐지는 몫(음수면 닳는다)
const T = (n, look, g, d, v, h = 0) => ({ n, look, g, d, v, h });
export const TERR = [
  [T("운석 구덩이", "pit", 0, 0.2, -0.1), T("절벽", "high", 0.16, 0, 0), T("돌무더기", "rock", 0, 0.24, -0.25), T("태양풍 길목", "veil", 0.22, -0.12, 0.1)],
  [T("화산", "high", 0.18, 0, 0), T("산성 구름", "veil", 0, 0.28, 0, -0.0016), T("용암 골", "pit", 0.22, -0.12, 0), T("돌무더기", "rock", 0, 0.24, -0.25)],
  [T("산맥", "high", 0.14, 0.05, 0), T("구름바다", "veil", -0.04, 0.22, 0), T("위성 잔해", "wreck", 0, 0.05, -0.1, 0.0035), T("바다", "pit", 0, 0, 0.25)],
  [T("큰 화산", "high", 0.18, 0, 0), T("협곡", "pit", -0.04, 0.26, -0.1), T("먼지구름", "veil", -0.06, 0.26, 0), T("돌무더기", "rock", 0, 0.24, -0.25)],
  [T("구름 봉우리", "high", 0.16, 0, 0), T("폭풍의 눈", "pit", 0.26, 0, -0.35), T("가스 띠", "veil", 0, 0.1, 0.3), T("잡힌 소행성", "rock", 0, 0.24, -0.25)],
  [T("고리 얼음", "rock", 0, 0.26, -0.25), T("얼음 안개", "veil", -0.04, 0.24, 0), T("구름 봉우리", "high", 0.16, 0, 0), T("버려진 조선소", "wreck", 0, 0.05, -0.1, 0.0035)],
  [T("얼음 절벽", "high", 0.16, 0.04, 0), T("돌풍 길", "veil", 0.04, 0, 0.4), T("검은 소용돌이", "pit", 0.26, 0, -0.35), T("얼음덩이", "rock", 0, 0.24, -0.25)],
];
// 구역마다 지형 번호 (0 = 트인 하늘, 1~4 = TERR). 같은 지형이 두세 칸씩 뭉친다
export function terrOf(p, seed) {
  let s = (seed ^ 0x51f15e) | 0; const r = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const o = new Array(HEXN).fill(0); for (let n = 0; n < 17; n++) { const k = 1 + (n % 4), a = HR + ((r() * (HEXN - 2 * HR)) | 0); if (o[a]) { if (r() < 0.8) n--; continue; } o[a] = k; const nb = []; for (let i = 0; i < HEXN; i++) if (!o[i] && hexDist(i, a) < 900) nb.push(i); for (let j = 0, m = 1 + ((r() * 2) | 0); j < m && nb.length; j++) o[nb.splice((r() * nb.length) | 0, 1)[0]] = k; }
  return o;
}

// ── 배치 ── 전대 순서: 기함 · 전함 · 순양 · 항모 · 지원 · (지원군)
const CELL9 = { atk: [4, 1, 0, 8, 7, 5], def: [4, 0, 2, 7, 6, 1], str: [4, 3, 2, 6, 7, 0] };
export const CELLS = Object.fromEntries(Object.entries(CELL9).map(([k, v]) => [k, v.map((c) => toHex(0, c))]));   // 우리가 시작하는 구역
export const BASEFORM = (form, fl) => (form === "sig" ? (fl && fl.sig ? fl.sig.form : "str") : FORM[form] ? form : "def");
export function depOf(d) {   // 저장된 배치를 바로잡는다 (칸이 겹치면 기본 자리로)
  const form = d && (d.form === "sig" || FORM[d.form]) ? d.form : "def", c = d && Array.isArray(d.cells) ? d.cells.slice(0, 6).map((v) => v | 0) : [];
  const ok = d && d.h === 2 && c.length === 6 && c.every((v) => v >= 0 && v < HOMEN) && new Set(c).size === 6; return { h: 2, form, cells: ok ? c : CELLS[form] ? CELLS[form].slice() : CELLS.str.slice() };
}
// 적의 배치: 훈련도가 낮으면 자리를 잘못 세우고, 높으면 우리가 지난번에 쓴 대형을 받아치는 대형으로 나온다
export function foeDeploy(p, core, diff, seed, last) {
  let s = seed | 0; const r = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const F = core ? FOES[p] : null, dq = { easy: -0.15, normal: -0.05, mid: 0, hard: 0.12 }[diff] || 0, q = clamp(F ? drillOf(F.t) + dq : 0.28 + 0.065 * p + dq + r() * 0.08, 0.15, 1);
  const K = ["atk", "def", "str"], ct = K.find((k) => BEATS[k] === last), pref = FOES[p].best;
  const form = ct && r() < q * q * 0.8 ? ct : r() < 0.55 ? pref : K[(r() * 3) | 0], cells = CELL9[form].slice();
  const bad = Math.round((1 - q) * 2.6 * r()); for (let i = 0; i < bad; i++) { const a = 1 + ((r() * 4) | 0), b = 1 + ((r() * 4) | 0);[cells[a], cells[b]] = [cells[b], cells[a]]; }
  if (r() < 0.5) for (let i = 0; i < 6; i++) { const c = cells[i]; cells[i] = c - (c % 3) + 2 - (c % 3); }   // 좌우 뒤집기
  return { form, cells: cells.map((c) => toHex(1, c)), q, st: F ? { a: F.a, d: F.d, s: F.s, t: F.t } : null, n: F ? F.n : "", say: F ? F.say : "" };
}

// ── 대형의 모양: 함대 안의 자리 [옆, 위, 앞] 를 바꾼다 ──
export function shape(form, q, k, rl) {
  const [x, y, z] = q, a = Math.abs(x), back = k === "car" || SUP[rl] || rl === "mis" || rl === "snp";
  if (form === "atk") return back ? [x * 0.8, y, z - 220] : [x * 0.9, y * 0.8, z * 0.5 + 420 - a * 0.85];
  if (form === "def") return back ? [x * 0.75, y, z] : [x * 0.8, y * 0.6 + (Math.round(a / 320) % 2 ? 190 : -110), z * 0.35 + 120];
  return back ? [x * 0.9, y, z] : [x * 1.2, y, z * 0.4 - 260 + a * 0.75];
}
export const ROWB = [100, 560, 1350], FLAGB = [700, 880, 1500];   // 전선에서 물러서는 거리

// ══ 영웅 ══
// 함대전 영웅: 휴마 연합 · 기계제국 · 에일의 이름난 지휘관이 자기 함대를 이끌고 전투 중에 워프해 온다 (적으로도 아군으로도)
//  a 공격 · d 방어 · s 기동 · t 훈련: 누구나 합이 24. cmd 는 살아 있는 동안 같은 편 모두가 받는 지휘 효과, sk 는 되풀이해 쓰는 고유 기술
//  al: 아군으로 올 확률. 그림은 img/heroes.webp 의 칸 번호(가로 4)
export const FAC = { hu: { n: "휴마 연합", c: "#7fc8ff" }, em: { n: "기계제국", c: "#ff9a6a" }, ail: { n: "에일", c: "#c79cff" } };
export const HEROES = [
  { id: "baek", im: 0, n: "백강", fac: "hu", fl: "등대 함대", al: 0.85, a: 4, d: 8, s: 4, t: 8, tpl: ["bat", "cru:shd", "cru:shd", "cru", "des"], cmd: { d: 0.08 }, sk: { k: "hold", n: "전열 사수", cd: 42, tip: "10초 동안 같은 편이 받는 피해 −25%" } },
  { id: "harin", im: 1, n: "서하린", fac: "hu", fl: "은빛 편대", al: 1, a: 6, d: 4, s: 8, t: 6, tpl: ["car", "car", "des:aa", "cru"], cmd: { v: 0.1, g: 0.03 }, sk: { k: "wing", n: "일제 출격", cd: 36, tip: "전투기를 한꺼번에 띄운다" } },
  { id: "doyun", im: 2, n: "차도윤", fac: "hu", fl: "백야 함대", al: 0.75, a: 9, d: 3, s: 7, t: 5, hp: 1.2, tpl: ["bat", "cru", "cru", "des", "des"], cmd: { g: 0.07 }, sk: { k: "mark", n: "약점 포착", cd: 34, tip: "적함 한 척이 9초 동안 피해를 60% 더 받는다" } },
  { id: "bau", im: 3, n: "바우", fac: "hu", fl: "큰곰 함대", al: 1, a: 6, d: 8, s: 4, t: 6, tpl: ["bat", "cru:rep", "cru", "des", "des"], cmd: { d: 0.06 }, sk: { k: "fix", n: "긴급 수리", cd: 40, tip: "같은 편 배를 모두 조금씩 고친다" } },
  { id: "gradon", im: 4, n: "그라돈", fac: "em", fl: "강철 요새단", al: 0.3, a: 5, d: 10, s: 2, t: 7, tpl: ["bat", "bat", "cru:shd", "cru:shd"], cmd: { d: 0.09 }, sk: { k: "wall", n: "성채 전개", cd: 44, tip: "같은 편 보호막을 다시 채운다" } },
  { id: "bella", im: 5, n: "벨라", fac: "em", fl: "붉은눈 저격대", al: 0.3, a: 9, d: 3, s: 4, t: 8, hp: 1.2, tpl: ["bat:snp", "bat:snp", "cru:ew", "des"], cmd: { g: 0.06 }, sk: { k: "snipe", n: "장거리 저격", cd: 32, tip: "가장 큰 배 한 척을 멀리서 크게 때린다" } },
  { id: "varga", im: 6, n: "바르가", fac: "em", fl: "강습 군단", al: 0.2, a: 8, d: 6, s: 6, t: 4, tpl: ["bat", "des:ram", "des:ram", "cru", "des"], cmd: { g: 0.05, v: 0.05 }, sk: { k: "rush", n: "돌격 명령", cd: 40, tip: "10초 동안 같은 편 화력 +20%, 속도 +35%" } },
  { id: "eunha", im: 7, n: "은하", fac: "em", fl: "유성 전대", al: 0.5, a: 6, d: 5, s: 8, t: 5, hp: 1.3, tpl: ["cru", "cru:ew", "cru", "des", "des"], cmd: { v: 0.08, d: 0.03 }, sk: { k: "jam", n: "전파 교란", cd: 40, tip: "9초 동안 상대편 화력 −25%" } },
  { id: "karta", im: 8, n: "카르타", fac: "ail", fl: "보랏빛 창", al: 0.2, a: 8, d: 6, s: 5, t: 5, tpl: ["bat", "cru:mis", "cru:mis", "des"], cmd: { g: 0.06 }, sk: { k: "rain", n: "미사일 폭우", cd: 42, tip: "함대가 미사일을 한꺼번에 쏟아붓는다" } },
  { id: "asha", im: 9, n: "아샤", fac: "ail", fl: "그믐달 전대", al: 0.7, a: 7, d: 3, s: 9, t: 5, hp: 1.7, tpl: ["cru", "cru", "des", "des", "des:aa"], cmd: { v: 0.08, g: 0.03 }, sk: { k: "blink", n: "그림자 도약", cd: 38, tip: "적 뒤로 짧게 워프해 화력 +30%로 기습한다" } },
  { id: "nirva", im: 10, n: "니르바", fac: "ail", fl: "여제 근위대", al: 0.15, a: 5, d: 6, s: 4, t: 9, tpl: ["bat", "cru:rep", "cru:shd", "cru"], cmd: { d: 0.05, g: 0.04 }, sk: { k: "gate", n: "성문 개방", cd: 48, tip: "워프 문을 열어 호위함을 부른다" } },
];
export const heroById = (id) => HEROES.find((h) => h.id === id) || null;
export const HSTAT = [["a", "공격"], ["d", "방어"], ["s", "기동"], ["t", "훈련"]];
export const SHEET = { url: "img/heroes.webp", z: 256, c: 4, r: 3 };
export const cellOf = (h) => [h.im % SHEET.c, (h.im / SHEET.c) | 0];
// 이 전투에 누가 언제 오는가. r: 난수 함수. 절반 남짓한 전투에 한 명, 그 가운데 일부는 맞수가 뒤따라온다
export function planHeroes(r, ban = []) {
  if (r() >= 0.62) return [];
  const pick = (sd, no) => { const L = HEROES.filter((h) => h.id !== no && !ban.includes(h.id)), w = L.map((h) => (sd ? 1 - h.al : h.al)), W = w.reduce((a, b) => a + b, 0); let x = r() * W; for (let i = 0; i < L.length; i++) if ((x -= w[i]) <= 0 && w[i] > 0) return L[i].id; return L[L.length - 1].id; };
  const sd = r() < 0.55 ? 0 : 1, id = pick(sd, ""), t = 55 + r() * 80, o = [{ t, sd, id }];
  if (r() < 0.45) o.push({ t: t + 35 + r() * 50, sd: 1 - sd, id: pick(1 - sd, id) });
  return o;
}
let _im = null;
// 캔버스에 얼굴을 그린다. 그림이 아직 안 왔으면 false
export function drawFace(g, h, x, y, s) {
  if (!_im) { _im = new Image(); _im.src = SHEET.url; }
  if (!_im.complete || !_im.naturalWidth) return false; const [c, r] = cellOf(h); g.drawImage(_im, c * SHEET.z, r * SHEET.z, SHEET.z, SHEET.z, x, y, s, s); return true;
}
export const faceCss = (h) => { const [c, r] = cellOf(h); return `background:url(${SHEET.url}) ${c / (SHEET.c - 1) * 100}% ${r / (SHEET.r - 1) * 100}%/${SHEET.c * 100}% ${SHEET.r * 100}%`; };

// ══ 전투 중 통신 ══ 전대를 맡은 지휘관 셋과 관제가 그때그때 상황을 말한다 (글자만)
//  k 상황마다 사람별 한마디. {t} 전대 · {e} 적 전대 · {f} 유리한 대형 · {l} 줄
export const FORMR = { atk: "쐐기로", def: "방패벽으로", str: "초승달로" };
export const CREW = ["baek", "harin", "doyun", "bau"], OPER = { id: "", n: "윤채아", fl: "관제" };
export const TALK = {
  // 지휘 중: 적의 작전
  chg: { baek: "적이 이쪽으로 달려든다. 사수 명령을 주게. 버텨 보겠네.", harin: "우리 쪽으로 오고 있어. 사수로 받아치자.", doyun: "정면으로 온다고? 좋아, 사수 걸어. 부딪히면 저쪽이 깨져.", bau: "저 녀석들 이리로 온다! 사수만 걸어 줘, 내가 막을게.", "": "{t} 쪽으로 돌격해 와요. 사수 명령이면 막을 수 있어요." },
  flk: { baek: "{e} 하나가 뒤로 돌고 있네. 누구든 돌격시켜서 끊어 주게.", harin: "{e}, 우리 뒤를 노리네. 돌격으로 먼저 끊어 줘.", doyun: "뒤로 돌아오는 놈 있어. 그쪽에 돌격 하나 붙여.", bau: "내 뒤로 누가 온다! 돌격시켜서 좀 막아 줘!", "": "적 {e}, {t} 뒤로 돌아가요. 그 적을 찍어서 돌격시켜 주세요." },
  foc: { baek: "포가 전부 이쪽을 보는군. 재정비로 잠깐 빼 주게.", harin: "다들 우리만 노리고 있어. 재정비로 빼 줘.", doyun: "포가 전부 이쪽으로 온다. 오래 못 버텨. 재정비로 빼 줘.", bau: "다 우리만 쏜다! 재정비로 잠깐 빼 줘!", "": "적 포가 {t}에 몰려요. 재정비로 빼면 헛방이에요." },
  brk: { baek: "적 {e} 쪽이 흔들리네. 지금 몰아치게.", harin: "적 {e} 무너졌어. 지금 돌격하자.", doyun: "{e} 대열이 깨졌어. 지금 치면 끝나.", bau: "적 {e} 흔들린다! 지금 밀자!", "": "적 {e}, 대열이 무너졌어요. 지금이 기회예요." },
  // 지휘 중: 우리 전대의 처지
  tired: { baek: "다들 지쳤네. 재정비로 숨 좀 돌리게 해 주게.", harin: "다들 손이 느려졌어. 재정비로 교대하자.", doyun: "애들 손이 느려졌어. 재정비 한 번 돌리자.", bau: "우리 쪽 다들 지쳤어. 재정비로 잠깐만 빼 줘." },
  back: { baek: "등 뒤에서 쏘고 있네. 자리를 옮기는 게 좋겠어.", harin: "뒤에서 맞고 있어. 칸 좀 옮겨 줘.", doyun: "뒤를 잡혔어. 여기 있으면 못 버텨. 옮겨 줘.", bau: "뒤에서 계속 맞는다! 다른 칸으로 옮겨 줘." },
  iso: { baek: "우리만 떨어져 있네. 옆에 한 전대 붙여 주게.", harin: "우리만 너무 멀리 나왔어. 옆 좀 채워 줘.", doyun: "혼자 맡기엔 너무 많아. 한 전대만 보내 줘.", bau: "여기 우리뿐이야! 누가 옆에 좀 와 줘." },
  gun: { baek: "주포가 찼네. 적이 뭉친 데로 쏘게.", harin: "주포 준비됐어. 큰 배보다 뭉친 곳을 노려 봐.", doyun: "주포 찼다. 아껴 두지 말고 써.", bau: "주포 다 찼다! 적이 모인 데로 쏘자!", "": "주포 충전 끝났어요. 적이 모인 데를 찍어 주세요." },
  // 대형
  fbad: { baek: "저 대형엔 우리가 불리하네. {f} 바꾸면 할 만해.", harin: "대형이 안 맞아. {f} 바꾸자.", doyun: "상대가 우리 대형을 읽었어. {f} 바꾸자.", bau: "이 대형으론 힘들어. {f} 바꾸면 어때?", "": "지금은 대형이 안 맞아요. {f} 바꾸는 게 좋겠어요." },
  fgood: { baek: "대형은 우리가 유리하네. 서두를 것 없어.", harin: "대형은 우리가 유리해. 좋아, 이대로 가자.", doyun: "대형은 잘 골랐네. 이대로 가.", bau: "대형 잘 맞았다! 이대로 쭉 가자." },
  // 시작할 때: 이번 전술
  oatk: { baek: "쐐기로 가네. 한 점을 뚫고, 옆은 서로 봐 주게.", harin: "쐐기로 갈게. 빠르게 파고들자. 멈추면 옆을 맞아.", doyun: "쐐기로 간다. 먼저 때리고 먼저 빠지자.", bau: "쐐기로 간다! 내 뒤에 바짝 붙어." },
  odef: { baek: "방패벽이네. 적이 먼저 오게 두고, 지치면 그때 치세.", harin: "방패벽으로 갈게. 정면은 단단하니까 뒤만 조심해.", doyun: "방패벽이다. 먼저 나서지 마. 뒤만 안 내주면 돼.", bau: "방패벽이다! 앞은 나한테 맡겨. 뒤만 봐 줘." },
  ostr: { baek: "초승달로 감싸네. 양쪽 끝이 먼저 나가야 하네.", harin: "초승달로 갈게. 옆으로 돌아서 감싸자.", doyun: "초승달이다. 옆은 내가 먼저 돌게.", bau: "초승달로 감싸자. 빠져나갈 틈 없게." },
  // 기동: 줄을 지키던 전대가 크게 움직인다
  msw: { baek: "우리 전대가 옆으로 크게 돌겠네. 정면은 부탁하네.", harin: "옆으로 돌아갈게. 적이 고개 돌리면 그때 쳐.", doyun: "옆으로 돌아간다. 앞에서 시선 좀 끌어 줘.", bau: "우리 옆으로 돈다! 길 비켜 줘!" },
  mup: { baek: "고도를 올리겠네. 위에서 내려다보고 쏘지.", harin: "위로 올라갈게. 위에서 내려칠 거야.", doyun: "위로 올라간다. 아래는 부탁해.", bau: "위로 올라간다! 머리 위 조심해." },
  mdn: { baek: "적 배 밑으로 파고들겠네. 아래쪽은 포가 적어.", harin: "아래로 들어갈게. 배 밑은 포가 적거든.", doyun: "밑으로 들어간다. 저긴 포가 안 닿거든.", bau: "밑으로 들어가 볼게! 위에서 좀 쏴 줘." },
  mgo: { baek: "우리 전대가 앞장서겠네. 뒤를 받쳐 주게.", harin: "거리를 좁힐게. 따라와.", doyun: "앞으로 나간다. 늦으면 먼저 끝낸다.", bau: "앞으로 간다! 내 뒤에 붙어!" },
  // 전황
  win: { baek: "기울었네. 방심하지 말고 하나씩 끝내게.", harin: "우리가 앞서고 있어. 무리하지 말고 약한 데부터 하자.", doyun: "거의 다 왔다. 다친 배부터 정리하자.", bau: "이기고 있다! 조금만 더 힘내자!", "": "우리 쪽으로 기울었어요. 이대로면 돼요." },
  lose: { baek: "밀리고 있네. 흩어지지 말고 한데 모이게.", harin: "좀 밀리네. 모여서 하나씩 끊자.", doyun: "상황이 안 좋아. 한 척에 포를 모으자.", bau: "밀린다…… 다들 모여! 모이면 버틸 수 있어.", "": "밀리고 있어요. 지원 함대를 부르는 것도 방법이에요." },
  lost: { baek: "{t}, 더는 연락이 없네. 빈자리를 메워야 해.", harin: "{t}, 응답이 없어. ……남은 쪽으로 자리를 메우자.", doyun: "{t} 응답이 없어. ……갚아 주자.", bau: "{t}가 당했어! 우리가 자리를 메우자." },
  // 드론으로 싸울 때
  lz: { baek: "{l}이 밀리고 있네. 손이 비면 그쪽을 도와주게.", harin: "{l}이 밀리고 있어. 네가 가 줘.", doyun: "{l}이 무너지기 직전이야. 빨리 가 줘.", bau: "{l} 좀 도와줘! 거기가 뚫리면 우리 기함까지 온다.", "": "{l} 전선이 밀려요. 그쪽 먼저 봐 주세요." },
  lw: { baek: "{l}은 우리가 잡았네. 다른 데를 도와도 되네.", harin: "{l}은 정리됐어. 다른 쪽으로 가 봐.", doyun: "{l}은 거의 끝났어. 다른 쪽을 도와줘.", bau: "{l}은 걱정 마! 내가 보고 있을게." },
  dbad: { baek: "대형이 안 맞아 우리가 밀릴 걸세. 자네가 큰 배를 흔들어 주게.", harin: "대형은 저쪽이 유리해. 네가 틈을 만들어 줘.", doyun: "대형은 저쪽이 유리해. 네가 뒤를 흔들어 줘.", bau: "정면은 좀 힘들겠다. 네가 뒤에서 도와줘!" },
};
// 할 말이 없을 때 가끔: 도움말과 잡담 (c 지휘 · d 드론)
export const CHAT = {
  baek: { c: ["높은 곳을 먼저 잡게. 거기서 쏘면 더 아프지.", "지친 전대를 앞에 두지 말게. 교대가 절반이야.", "항모는 뒤에 두게. 앞에 서면 오래 못 버티네.", "급할수록 대열을 먼저 맞추게. 흩어지면 진다네."], d: ["큰 배는 옆이나 뒤에서 치게. 정면은 장갑이 두껍네.", "보호막이 벗겨진 배부터 끝내게. 다시 차기 전에.", "암석 뒤로 숨으면 포를 피할 수 있네.", "자네가 배 한 척만 묶어 줘도 우리는 편해지네."] },
  harin: { c: ["옆부터 잡아. 옆을 내주면 못 이겨.", "한 척에 집중해. 나눠 쏘면 하나도 못 잡아.", "순양 전대는 빨라. 우회는 우리한테 맡겨.", "서두르지 마. 멈춰 놓고 봐도 돼."], d: ["전투기가 붙으면 속도를 올려. 멈추면 맞아.", "수리하는 배가 있으면 그것부터 끊어 줘.", "하나만 끝까지 물고 늘어져. 옮겨 다니면 손해야.", "부스터는 빠질 때 쓸 만큼 남겨 둬."] },
  doyun: { c: ["뒤에서 치면 피해가 훨씬 커. 우회를 써 봐.", "적도 지쳐. 오래 싸운 놈부터 골라.", "쉬는 전대가 있으면 앞으로 보내. 손이 모자라.", "정면은 피해만 커. 옆을 노려."], d: ["정면으로 들어가지 마. 포가 다 거기를 보고 있어.", "작은 배부터 줄여. 호위가 없으면 큰 배도 약해져.", "잘하고 있어. 뒤는 내가 볼게.", "큰 포탑은 느려. 돌기 전에 지나가."] },
  bau: { c: ["수리받을 데가 있으면 거기 세워 줘. 금방 튼튼해져.", "둘씩 붙여 줘. 옆에 누가 있으면 덜 맞아.", "사수 걸린 배는 웬만해선 안 넘어가. 믿어도 돼.", "다들 무사히 돌아가자. 한 척도 빠지지 말고."], d: ["많이 맞았으면 우리 뒤로 와. 가려 줄게.", "우리 배 옆에 붙어 있어. 포가 같이 막아 줘.", "무리하지 마! 위험하면 바로 빠져나와.", "급하게 들어가지 마. 틈은 꼭 생겨."] },
};
