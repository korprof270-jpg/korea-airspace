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

// ── 이름난 함대 ── a 공격 · d 방어 · s 기동 · t 훈련 (1~10). sig 고유 대형(바탕 대형에 덧붙는 값)
export const FLEETS = [
  { id: "wolf", n: "이리떼 함대", c: "#ff9a5a", a: 8, d: 3, s: 8, t: 6, best: "atk", say: "공격력과 기동력이 높아 선제공격에 유리하다. 방어는 약하다", sig: { n: "이리떼", form: "atk", g: 0.08, v: 0.1, sh: { des: 1.5, cru: 1.15 }, tip: "구축함과 순양함의 화력이 크게 오른다" } },
  { id: "rock", n: "너럭바위 함대", c: "#8fb0c8", a: 4, d: 9, s: 3, t: 6, best: "def", say: "방어력이 가장 높아 버티는 싸움에 유리하다. 이동은 느리다", sig: { n: "통바위", form: "def", d: 0.12, g: 0.02, sh: { bat: 1.15, shd: 1.2, des: 1.6 }, tip: "구축함 같은 작은 배도 방어 효과를 크게 받는다" } },
  { id: "pole", n: "북극성 함대", c: "#8fe8ff", a: 6, d: 6, s: 5, t: 10, best: "all", say: "훈련도가 가장 높아 대형을 빨리 바꾸고 잘 흐트러지지 않는다", sig: { n: "한 몸", form: "str", g: 0.05, d: 0.06, sh: { bat: 1.7, flag: 1.4 }, tip: "움직임이 둔한 전함과 기함도 대형 효과를 크게 받는다" } },
  { id: "hawk", n: "매눈 함대", c: "#ffe08a", a: 7, d: 4, s: 4, t: 7, best: "str", say: "사거리가 길어 원거리 포격에 유리하다. 근접전에는 약하다", rng: 1.12, sig: { n: "먼눈", form: "str", g: 0.12, d: -0.05, sh: { bat: 1.6 }, tip: "전함의 포격 화력이 크게 오르고 방어는 조금 내려간다" } },
  { id: "hive", n: "벌집 함대", c: "#ffc861", a: 5, d: 5, s: 6, t: 5, best: "str", say: "전투기를 45% 더 띄워 제공권 장악에 유리하다", hang: 1.45, sig: { n: "벌집", form: "def", g: 0.1, d: -0.06, sh: { car: 2.2, aa: 1.4 }, tip: "항모와 방공함의 효과가 크게 오른다" } },
  { id: "fog", n: "밤안개 함대", c: "#b79cff", a: 6, d: 3, s: 9, t: 8, best: "str", say: "빠른 기동력으로 기습과 측면 공격에 유리하다. 방어는 약하다", dodge: 0.1, sig: { n: "옆구리", form: "atk", d: 0.14, v: 0.16, sh: { cru: 1.2 }, tip: "이동 속도가 크게 오르고 쐐기의 방어 약점이 줄어든다" } },
];
export const STATS = [["a", "공격"], ["d", "방어"], ["s", "기동"], ["t", "훈련"]];
export const UPMAX = 4;   // 능력치마다 올릴 수 있는 횟수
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

// ── 저장 (st.fs): 훈장 pt · 함대마다 올린 능력치 up ──
export function fsOf(st) { const f = st.fs && typeof st.fs === "object" ? st.fs : (st.fs = { pt: 0, up: {} }); if (!f.up) f.up = {}; f.pt = f.pt | 0; return f; }
export function statOf(st, id) { const F = fleetById(id); if (!F) return null; const u = fsOf(st).up[id] || {}, o = { id }; for (const [k] of STATS) o[k] = F[k] + (u[k] || 0); return o; }
export const upSum = (st, id) => Object.values(fsOf(st).up[id] || {}).reduce((a, n) => a + (n | 0), 0);
// cap: 파일럿 레벨 (한 함대에 올린 능력치 합이 넘지 못한다)
export function upFleet(st, id, k, cap = 99) { if (upSum(st, id) >= cap) return false; const f = fsOf(st), u = f.up[id] || (f.up[id] = {}); if (f.pt < 1 || !fleetById(id) || !STATS.some((q) => q[0] === k) || (u[k] || 0) >= UPMAX) return false; u[k] = (u[k] || 0) + 1; f.pt--; return true; }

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
export function planHeroes(r) {
  if (r() >= 0.62) return [];
  const pick = (sd, no) => { const L = HEROES.filter((h) => h.id !== no), w = L.map((h) => (sd ? 1 - h.al : h.al)), W = w.reduce((a, b) => a + b, 0); let x = r() * W; for (let i = 0; i < L.length; i++) if ((x -= w[i]) <= 0 && w[i] > 0) return L[i].id; return L[L.length - 1].id; };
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
