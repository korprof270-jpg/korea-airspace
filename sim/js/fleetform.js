// 함대전의 대형 · 이름난 함대 · 훈련도 (화면 없음. fleetwarcore.js 가 전투에 얹고 fleetwarui.js 가 배치 판에 보여 준다)
//  · 판: 줄 셋(좌 · 중앙 · 우) × 열 셋(전열 · 중열 · 후열) = 칸 0~8 (열 * 3 + 줄). 전대 하나가 한 칸
//  · 대형: 쐐기(공격) · 방패벽(방어) · 초승달(전략) · 함대 고유 대형. 공격 > 전략 > 방어 > 공격 순으로 유리하다
//  · 보정은 함선마다 다르다: 대형의 덕을 보는 몫(SHARE) × 선 자리가 맞는 정도(FIT) × 대형을 지금 얼마나 잘 지키는가(결속)
//  · 훈련도 q(0~1): 높으면 제자리를 칼같이 지키고 함께 돌고 함께 쏜다. 낮으면 줄이 비뚤고, 지휘함을 잃으면 한동안 흩어진다
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const ROWN = ["전열", "중열", "후열"], LANES = ["좌", "중앙", "우"];
// g 화력 · d 방어 · v 속도
export const FORM = {
  atk: { n: "쐐기", ty: "공격", ic: "▲", g: 0.24, d: -0.08, v: 0.12, tip: "한 점을 뚫는다. 대신 맞으면 아프다" },
  def: { n: "방패벽", ty: "방어", ic: "■", g: -0.06, d: 0.3, v: -0.12, tip: "촘촘히 막고 버틴다. 작은 배는 덕을 덜 본다" },
  str: { n: "초승달", ty: "전략", ic: "☾", g: 0.13, d: 0.12, v: 0.05, tip: "양옆으로 감싸 쏜다. 큰 배는 돌기 버겁다" },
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
  { id: "wolf", n: "이리떼 함대", c: "#ff9a5a", a: 8, d: 3, s: 8, t: 6, best: "atk", say: "먼저 물고 본다. 구축함이 유난히 사납다", sig: { n: "이리떼", form: "atk", g: 0.08, v: 0.1, sh: { des: 1.5, cru: 1.15 }, tip: "구축함과 순양함이 앞다퉈 달려든다" } },
  { id: "rock", n: "너럭바위 함대", c: "#8fb0c8", a: 4, d: 9, s: 3, t: 6, best: "def", say: "느리지만 한 번도 줄이 뚫린 적이 없다", sig: { n: "통바위", form: "def", d: 0.12, g: 0.02, sh: { bat: 1.15, shd: 1.2, des: 1.6 }, tip: "작은 배까지 큰 배 그늘에 들인다" } },
  { id: "pole", n: "북극성 함대", c: "#8fe8ff", a: 6, d: 6, s: 5, t: 10, best: "all", say: "백 척이 한 척처럼 움직인다", sig: { n: "한 몸", form: "str", g: 0.05, d: 0.06, sh: { bat: 1.7, flag: 1.4 }, tip: "전함까지 칼같이 돌아 함께 쏜다" } },
  { id: "hawk", n: "매눈 함대", c: "#ffe08a", a: 7, d: 4, s: 4, t: 7, best: "str", say: "멀리서 먼저 맞힌다. 붙으면 약하다", rng: 1.12, sig: { n: "먼눈", form: "str", g: 0.12, d: -0.05, sh: { bat: 1.6 }, tip: "포가 멀리 나가고 더 세게 맞는다" } },
  { id: "hive", n: "벌집 함대", c: "#ffc861", a: 5, d: 5, s: 6, t: 5, best: "str", say: "전투기가 끝없이 나온다", hang: 1.45, sig: { n: "벌집", form: "def", g: 0.1, d: -0.06, sh: { car: 2.2, aa: 1.4 }, tip: "항모를 둘러싸고 전투기를 쏟아 낸다" } },
  { id: "fog", n: "밤안개 함대", c: "#b79cff", a: 6, d: 3, s: 9, t: 8, best: "str", say: "어느새 옆에 와 있다", dodge: 0.1, sig: { n: "옆구리", form: "atk", d: 0.14, v: 0.16, sh: { cru: 1.2 }, tip: "빠르게 옆을 찌르고 덜 맞는다" } },
];
export const STATS = [["a", "공격"], ["d", "방어"], ["s", "기동"], ["t", "훈련"]];
export const UPMAX = 4;   // 능력치마다 올릴 수 있는 횟수
// 행성마다 핵심 구역을 지키는 적의 이름난 함대
export const FOES = [
  { n: "불씨 돌격대", a: 6, d: 3, s: 8, t: 4, best: "atk", say: "빠르기만 하다. 줄은 엉성하다" },
  { n: "독버섯 전단", a: 6, d: 5, s: 3, t: 5, best: "def", say: "느릿느릿 막아서서 미사일을 쏜다" },
  { n: "까마귀 항모단", a: 5, d: 5, s: 6, t: 6, best: "str", say: "전투기로 양옆을 갉아먹는다" },
  { n: "붉은뿔 기동대", a: 7, d: 4, s: 7, t: 6, best: "atk", say: "들이받는 게 특기다" },
  { n: "먹구름 주력", a: 6, d: 7, s: 3, t: 7, best: "def", say: "전함을 벽처럼 세운다" },
  { n: "은고리 친위대", a: 5, d: 7, s: 5, t: 8, best: "def", say: "방패함이 빈틈없이 돌아간다" },
  { n: "서릿발 정예", a: 7, d: 6, s: 7, t: 9, best: "str", say: "우리가 쓴 대형을 보고 맞춰 나온다" },
];
export const fleetById = (id) => FLEETS.find((f) => f.id === id) || null;
export const drillOf = (t) => clamp(0.2 + t * 0.08, 0.2, 1);
export const drillN = (q) => (q >= 0.88 ? "정예" : q >= 0.7 ? "숙련" : q >= 0.5 ? "보통" : "오합지졸");

// ── 저장 (st.fs): 훈장 pt · 함대마다 올린 능력치 up ──
export function fsOf(st) { const f = st.fs && typeof st.fs === "object" ? st.fs : (st.fs = { pt: 0, up: {} }); if (!f.up) f.up = {}; f.pt = f.pt | 0; return f; }
export function statOf(st, id) { const F = fleetById(id); if (!F) return null; const u = fsOf(st).up[id] || {}, o = { id }; for (const [k] of STATS) o[k] = F[k] + (u[k] || 0); return o; }
export function upFleet(st, id, k) { const f = fsOf(st), u = f.up[id] || (f.up[id] = {}); if (f.pt < 1 || !fleetById(id) || !STATS.some((q) => q[0] === k) || (u[k] || 0) >= UPMAX) return false; u[k] = (u[k] || 0) + 1; f.pt--; return true; }

// ── 배치 ── 전대 순서: 기함 · 전함 · 순양 · 항모 · 지원 · (지원군)
export const CELLS = { atk: [4, 1, 0, 8, 7, 5], def: [4, 0, 2, 7, 6, 1], str: [4, 3, 2, 6, 7, 0] };
export const BASEFORM = (form, fl) => (form === "sig" ? (fl && fl.sig ? fl.sig.form : "str") : FORM[form] ? form : "def");
export function depOf(d) {   // 저장된 배치를 바로잡는다 (칸이 겹치면 기본 자리로)
  const form = d && (d.form === "sig" || FORM[d.form]) ? d.form : "def", c = d && Array.isArray(d.cells) ? d.cells.slice(0, 6).map((v) => v | 0) : [];
  const ok = c.length === 6 && c.every((v) => v >= 0 && v < 9) && new Set(c).size === 6; return { form, cells: ok ? c : CELLS[form] ? CELLS[form].slice() : CELLS.str.slice() };
}
// 적의 배치: 훈련도가 낮으면 자리를 잘못 세우고, 높으면 우리가 지난번에 쓴 대형을 받아치는 대형으로 나온다
export function foeDeploy(p, core, diff, seed, last) {
  let s = seed | 0; const r = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const F = core ? FOES[p] : null, dq = { easy: -0.15, normal: -0.05, mid: 0, hard: 0.12 }[diff] || 0, q = clamp(F ? drillOf(F.t) + dq : 0.28 + 0.065 * p + dq + r() * 0.08, 0.15, 1);
  const K = ["atk", "def", "str"], ct = K.find((k) => BEATS[k] === last), pref = FOES[p].best;
  const form = ct && r() < q * q * 0.8 ? ct : r() < 0.55 ? pref : K[(r() * 3) | 0], cells = CELLS[form].slice();
  const bad = Math.round((1 - q) * 2.6 * r()); for (let i = 0; i < bad; i++) { const a = 1 + ((r() * 4) | 0), b = 1 + ((r() * 4) | 0);[cells[a], cells[b]] = [cells[b], cells[a]]; }
  if (r() < 0.5) for (let i = 0; i < 6; i++) { const c = cells[i]; cells[i] = c - (c % 3) + 2 - (c % 3); }   // 좌우 뒤집기
  return { form, cells, q, st: F ? { a: F.a, d: F.d, s: F.s, t: F.t } : null, n: F ? F.n : "", say: F ? F.say : "" };
}

// ── 대형의 모양: 함대 안의 자리 [옆, 위, 앞] 를 바꾼다 ──
export function shape(form, q, k, rl) {
  const [x, y, z] = q, a = Math.abs(x), back = k === "car" || SUP[rl] || rl === "mis" || rl === "snp";
  if (form === "atk") return back ? [x * 0.8, y, z - 220] : [x * 0.9, y * 0.8, z * 0.5 + 420 - a * 0.85];
  if (form === "def") return back ? [x * 0.75, y, z] : [x * 0.8, y * 0.6 + (Math.round(a / 320) % 2 ? 190 : -110), z * 0.35 + 120];
  return back ? [x * 0.9, y, z] : [x * 1.2, y, z * 0.4 - 260 + a * 0.75];
}
export const ROWB = [100, 560, 1350], FLAGB = [700, 880, 1500];   // 전선에서 물러서는 거리
