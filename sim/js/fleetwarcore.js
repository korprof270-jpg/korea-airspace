// 함대전 (미션 모드 "fleetwar") — 규칙만 둔다. 화면·3D 와 무관 (fleetwarui.js · fleetwarholo.js · fleetwarboard.js 가 쓴다)
//  · 태양계 행성 7개(Mercury … Neptune)를 하나씩 점령한다. 열린 행성 = 아직 점령하지 않은 행성 가운데 안쪽 두 곳. 바깥으로 갈수록 적이 세다(위협 1~7)
//  · 편대 = 주 전함 1척 + 작은 기함 8척 + 기함마다 드론 8기까지 (한쪽 최대 1 + 8 + 64). 드론은 전투가 시작되면 기함에서 나온다
//  · 행성 하나 = 8×8 칸 판. 판은 6~8개 구역으로 나뉘고 구역마다 지형 효과가 다르다. 내 칸은 아래 세 줄, 적은 위 세 줄
//  · 한 라운드: 준비(드론 구입 · 강화 · 카드 · 정찰 · 배치) → 자동 전투(조종 없음, 전술 카드만 쓴다) → 정산
//    적 구역은 처음엔 보이지 않는다. 정찰하면 그 구역의 적 배치와 적 전술 하나가 드러난다(라운드마다 한 번 무료, 그 뒤로는 골드)
//    전투 중에도 정찰하지 않은 적은 가까이 가거나 쏘기 전까지 보이지 않아 먼저 노릴 수 없다
//  · 승리: 적 주 전함 격침. 패배: 내 주 전함 격침. 시간이 다 되면 남은 전력으로 판정
//    행성마다 정해진 횟수를 이기면 점령. 지면 지휘력이 하나 줄고, 0 이 되면 전쟁이 끝난다. 함선은 라운드마다 돌아온다
//  · 전술 카드: 덱에서 네 장을 뽑아 손에 든다. 전투 중 에너지로 쓰고, 쓴 자리는 덱에서 다시 채운다
//  · 저장: records.fleetwar (v 4 — 예전 저장은 버린다)
import { records, save } from "./config.js";

export const VER = 4, N = 8, MY_ROWS = 3, FOE_ROW = 5, HANGAR = 8, NFL = 8;
export const DIFFS = [["easy", "쉬움"], ["normal", "보통"], ["hard", "어려움"]];
const DK = { easy: { n: 0.75, lives: 5, tac: 0 }, normal: { n: 1, lives: 4, tac: 0 }, hard: { n: 1.15, lives: 3, tac: 1 } };
export const BATTLE_T = 75, SIGHT = 2.6, HIDE_SIGHT = 1.4;
export const E_MAX = 6, E_START = 3, E_RATE = 5, HAND = 4, REFILL = 2.5;
export const REROLL = 1, SCOUT_COST = 2, DECK_MAX = 14, UP_COST = [4, 6, 9, 12];

// 구역 지형: spd 이동 · dspd 드론 이동 · rng 사거리 · dout 주는 피해 · din 받는 피해 · rate 공격 속도 · regen 함선 초당 내구(비율) · dburn 드론 초당 피해 · hide 은폐 · mine 기뢰
export const ZT = {
  open: { name: "열린 궤도", txt: "효과 없음", ic: "○" },
  lane: { name: "궤도 항로", txt: "이동 +30%", ic: "»", spd: 1.3 },
  glare: { name: "태양 섬광", txt: "사거리 −25%", ic: "☀", rng: 0.75 },
  heat: { name: "열기 지대", txt: "함선 초당 −1.2% · 드론 초당 피해", ic: "♨", regen: -0.012, dburn: 1.5 },
  shade: { name: "그늘", txt: "받는 피해 −20% · 은폐", ic: "◐", din: 0.8, hide: 1 },
  acid: { name: "산성 구름", txt: "받는 피해 +20%", ic: "☣", din: 1.2 },
  cloud: { name: "짙은 구름", txt: "은폐 · 사거리 −15%", ic: "☁", hide: 1, rng: 0.85 },
  relay: { name: "중계 위성", txt: "사거리 +25%", ic: "⌖", rng: 1.25 },
  dust: { name: "먼지 폭풍", txt: "주는 피해 −25% · 은폐", ic: "≋", dout: 0.75, hide: 1 },
  storm: { name: "가스 폭풍", txt: "주는 피해 −20% · 드론 초당 피해", ic: "§", dout: 0.8, dburn: 2 },
  magnet: { name: "자기권", txt: "드론 이동 +40%", ic: "∿", dspd: 1.4 },
  debris: { name: "고리 잔해", txt: "받는 피해 −25% · 이동 −20%", ic: "⁘", din: 0.75, spd: 0.8 },
  mine: { name: "기뢰밭", txt: "들어서면 피해", ic: "✸", mine: 1 },
  ice: { name: "얼음 구름", txt: "이동 −30% · 공격 속도 −15%", ic: "❄", spd: 0.7, rate: 0.85 },
  well: { name: "중력 우물", txt: "이동 −40%", ic: "◎", spd: 0.6 },
  dock: { name: "수리 정거장", txt: "함선 초당 +1.5%", ic: "✚", regen: 0.015 },
};
// 행성: r = 성계도 위 반지름 · need = 점령에 필요한 승리 · zones = [지형, 이름(없으면 지형 이름)] · map = 위(적 뒷줄) → 아래(내 뒷줄), 글자 = 구역
export const PLANETS = [
  { name: "Mercury", km: 4879, r: 0.55, feat: "가장 작은 행성 · 회색 크레이터", need: 1,
    zones: [["glare"], ["lane"], ["heat"], ["shade", "크레이터 그늘"], ["open"], ["dock"]],
    map: ["aaaaabbb", "aaaaabbb", "aaaaabbb", "cccccccc", "cccccccc", "dddeefff", "dddeefff", "dddeefff"] },
  { name: "Venus", km: 12104, r: 0.88, feat: "주황빛 두꺼운 구름", need: 2,
    zones: [["cloud"], ["lane"], ["acid"], ["dock"], ["open"], ["cloud"]],
    map: ["aaaabbbb", "aaaabbbb", "aaaabbbb", "cccccccc", "ccccccff", "ddeeeeff", "ddeeeeff", "ddeeeeff"] },
  { name: "Earth", km: 12756, r: 0.92, feat: "푸른 바다 · 흰 구름 · 달", need: 2,
    zones: [["shade", "달 그늘"], ["relay"], ["open"], ["mine"], ["lane"], ["relay"], ["dock"]],
    map: ["aaabbbcc", "aaabbbcc", "aaabbbcc", "ddddcccc", "ddddeeee", "ffggeeee", "ffggggee", "ffggggee"] },
  { name: "Mars", km: 6792, r: 0.68, feat: "붉은 사막 · 극지 얼음", need: 2,
    zones: [["dust"], ["shade", "위성 그늘"], ["mine"], ["dust"], ["lane"], ["open"], ["dock"]],
    map: ["aaaaabbb", "aaaaabbb", "cccccccc", "ddddcccc", "ddddeeee", "ffffeeee", "ffgggeee", "ffgggeee"] },
  { name: "Jupiter", km: 142984, r: 1.8, feat: "가장 큰 행성 · 줄무늬 · 대적점", need: 3,
    zones: [["storm"], ["magnet"], ["well"], ["storm", "대적점"], ["lane"], ["magnet"], ["dock"], ["open"]],
    map: ["aaaabbbb", "aaaabbbb", "ccaabbdd", "ccccdddd", "eeeeffff", "eeggffff", "gggghhhh", "gggghhhh"] },
  { name: "Saturn", km: 120536, r: 1.45, feat: "거대한 고리", need: 3,
    zones: [["debris"], ["mine"], ["lane", "고리 틈"], ["debris"], ["well"], ["lane"], ["debris"], ["dock"]],
    map: ["aaaccbbb", "aaaccbbb", "aaaccbbb", "dddddeee", "dddddeee", "gggffhhh", "gggffhhh", "gggffhhh"] },
  { name: "Neptune", km: 49528, r: 1.12, feat: "짙은 푸른빛 · 폭풍 띠", need: 3,
    zones: [["ice"], ["cloud", "암모니아 구름"], ["storm", "폭풍 띠"], ["well"], ["ice"], ["lane"], ["cloud", "암모니아 구름"], ["dock"]],
    map: ["aaabbbcc", "aaabbbcc", "aaddbbcc", "ddddeecc", "ddeeeeee", "fffegghh", "fffgghhh", "fffgghhh"] },
];
// 구역 표: 행성마다 한 번 계산. Z[p] = [{ i, t(지형 키), T(지형), name, tiles: [[c, r]], cx, cy, kind: "my" | "mid" | "foe" }]
const ZC = [];
export function zones(p) {
  if (ZC[p]) return ZC[p];
  const P = PLANETS[p], out = P.zones.map(([t, name], i) => ({ i, t, T: ZT[t], name: name || ZT[t].name, tiles: [], cx: 0, cy: 0, lx: 0, ly: 0, kind: "mid" }));
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) out[P.map[N - 1 - r].charCodeAt(c) - 97].tiles.push([c, r]);
  for (const z of out) {
    for (const [c, r] of z.tiles) { z.cx += c + 0.5; z.cy += r + 0.5; }
    z.cx /= z.tiles.length; z.cy /= z.tiles.length;
    z.kind = z.tiles.some(([, r]) => r >= FOE_ROW) ? "foe" : z.tiles.some(([, r]) => r < MY_ROWS) ? "my" : "mid";
    // 이름표 자리: 말을 가리지 않게 적 구역은 먼 변, 내 구역은 가까운 변, 가운데 구역은 한가운데
    const col = Math.min(N - 1, z.cx | 0), rs = z.tiles.filter(([c]) => c === col).map(([, r]) => r), any = rs.length ? rs : z.tiles.map(([, r]) => r);
    z.lx = z.cx; z.ly = z.kind === "foe" ? Math.max(...any) + 0.86 : z.kind === "my" ? Math.min(...any) + 0.14 : z.cy;
  }
  out.filter((z) => z.kind === "foe" && z.ly > N - 0.5).sort((a, b) => a.cx - b.cx).forEach((z, i) => { z.up = i % 2 === 1; });
  return (ZC[p] = out);
}
export const zoneAt = (p, x, y) => { const c = x < 0 ? 0 : x >= N ? N - 1 : x | 0, r = y < 0 ? 0 : y >= N ? N - 1 : y | 0; return PLANETS[p].map[N - 1 - r].charCodeAt(c) - 97; };

// 드론: 값 · 내구 · 피해 · 재장전 · 사거리 · 속도. ★ 마다 STAR 배
export const DRONES = {
  i: { name: "요격", cost: 1, hp: 30, dmg: 5, cd: 0.5, rng: 0.7, spd: 2.4, c: "#7fe0ff", tag: "대 드론", txt: "빠르다 · 드론을 먼저 노린다" },
  b: { name: "폭격", cost: 2, hp: 42, dmg: 24, cd: 1.6, rng: 0.9, spd: 1.5, c: "#ffb44a", tag: "대 함선", txt: "함선에 큰 피해" },
  s: { name: "방패", cost: 2, hp: 110, dmg: 3, cd: 0.6, rng: 0.7, spd: 1.9, c: "#9fb4cc", tag: "호위", txt: "기함 곁을 지키고 적 드론을 끈다" },
  r: { name: "정비", cost: 2, hp: 34, dmg: 0, cd: 1, rng: 2.6, spd: 1.9, heal: 7, c: "#6fe08a", tag: "수리", txt: "가까운 함선을 고친다" },
};
export const DKEYS = ["i", "b", "s", "r"], DW = [36, 26, 20, 18];
export const STAR = [0, 1, 1.9, 3.6];
export const SHIPS = {
  bb: { name: "주 전함", hp: 1100, dmg: 44, cd: 1.6, rng: 4.2, spd: 0.35, aa: 5 },
  fl: { name: "기함", hp: 240, dmg: 9, cd: 0.9, rng: 2.4, spd: 0.6 },
};
export const UPS = { hull: { name: "전함 선체", txt: "주 전함 내구 +20%" }, gun: { name: "전함 주포", txt: "주 전함 피해 +20%" }, fl: { name: "기함 개장", txt: "기함 내구·피해 +15%" } };
// 전술 카드: cost 에너지 · rar 0 일반 1 희귀 2 영웅 · zone 1 = 구역을 골라 쓴다. 단계마다 효과 +25%
export const CARDS = {
  focus: { name: "집중 포화", cost: 1, rar: 0, zone: 1, txt: "구역의 적에게 피해 +30% · 8초" },
  guard: { name: "방어 진형", cost: 1, rar: 0, txt: "받는 피해 −35% · 6초" },
  ping: { name: "정찰 신호", cost: 1, rar: 0, txt: "적 전부 드러남 · 피해 +15% · 10초" },
  move: { name: "재배치", cost: 1, rar: 0, zone: 1, txt: "기함이 구역으로 빠르게 이동 · 7초" },
  repair: { name: "긴급 수리", cost: 2, rar: 1, txt: "함선 내구 18% 회복" },
  emp: { name: "EMP", cost: 2, rar: 1, zone: 1, txt: "구역의 적 2.5초 정지" },
  salvo: { name: "미사일 사격", cost: 2, rar: 1, zone: 1, txt: "구역의 적 6기에 피해" },
  boost: { name: "드론 과부하", cost: 2, rar: 1, txt: "드론 이동·연사 증가 · 6초" },
  wall: { name: "방벽", cost: 2, rar: 2, txt: "주 전함 보호막 · 8초" },
  orbit: { name: "궤도 포격", cost: 3, rar: 2, zone: 1, txt: "잠시 뒤 구역 전체에 큰 피해" },
};
export const CKEYS = Object.keys(CARDS), RAR = ["일반", "희귀", "영웅"], CARD_BUY = [2, 4, 6];
const START_DECK = ["focus", "focus", "guard", "guard", "ping", "move", "repair", "salvo"];
export const STANCE = { rush: { name: "돌격", txt: "모두 밀고 들어온다" }, hold: { name: "수비", txt: "제자리에서 버틴다" }, flank: { name: "기습", txt: "드론이 주 전함을 노린다" } };
const FOE_CARDS = [["guard", "focus"], ["guard", "focus", "repair"], ["focus", "repair", "salvo", "guard"], ["salvo", "emp", "repair", "boost"], ["salvo", "emp", "boost", "wall", "repair"], ["emp", "salvo", "boost", "wall", "orbit"], ["orbit", "emp", "salvo", "wall", "boost", "repair"]];
const FOE_N = [9, 16, 23, 31, 40, 50, 60], FOE_TAC = [1, 1, 2, 2, 3, 3, 3], FOE_UP = [0, 0, 1, 1, 2, 3, 3], FOE_S2 = [0, 0, 0.05, 0.1, 0.15, 0.2, 0.25];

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
  const st = { v: VER, diff: DK[diff] ? diff : "normal", seed, gold: 10, lives: 0, done: [0, 0, 0, 0, 0, 0, 0], wins: [0, 0, 0, 0, 0, 0, 0], rounds: [0, 0, 0, 0, 0, 0, 0], at: -1, foeAt: -1,
    fleet: { bb: { x: 3, y: 0 }, fl: [], up: { hull: 0, gun: 0, fl: 0 } }, deck: START_DECK.map((k) => ({ k, lv: 1 })), shop: [], cshop: [], hand: [], foe: null, scouted: [], free: 1, buys: 0, tac: 0,
    last: null, stats: { won: 0, lost: 0, rounds: 0 }, over: "", paid: 0 };
  st.lives = DK[st.diff].lives;
  for (let i = 0; i < NFL; i++) st.fleet.fl.push({ x: i, y: 1, d: [{ k: i % 4 === 3 ? "b" : "i", s: 1 }] });
  return st;
}
export const maxLives = (st) => DK[st.diff].lives;
export const conquered = (st) => st.done.reduce((a, b) => a + b, 0);
// 열린 행성: 점령하지 않은 행성 가운데 안쪽 두 곳
export function isOpen(st, i) { if (st.done[i] || st.over) return false; let n = 0; for (let j = 0; j < i; j++) if (!st.done[j]) n++; return n < 2; }
export const droneCount = (fl) => fl.reduce((a, f) => a + f.d.length, 0);

// ── 라운드 준비 ──
function rollShop(st) { st.shop = Array.from({ length: 5 }, () => wpick(st, DKEYS, DW)); }
function rollCards(st) { const pool = CKEYS.filter((k) => true), w = pool.map((k) => [5, 3, 1.2][CARDS[k].rar]); st.cshop = [wpick(st, pool, w), wpick(st, pool, w)]; }
function drawHand(st) { st.hand = shuffle(st, st.deck.map((_, i) => i)).slice(0, HAND); }
// 적 편대: 주 전함은 맨 뒷줄, 기함 8척은 태세에 따라 선다
function genFoe(st, p) {
  const K = DK[st.diff], w = st.wins[p], stance = wpick(st, ["rush", "hold", "flank"], p < 1 ? [1, 2, 0] : [3, 3, 2 + p * 0.3]);
  const used = new Set(), take = (rows, cols) => { for (let n = 0; n < 60; n++) { const c = cols[ri(st, cols.length)], r = rows[ri(st, rows.length)]; if (!used.has(c + r * 8)) { used.add(c + r * 8); return { x: c, y: r }; } } for (let r = 7; r >= FOE_ROW; r--) for (let c = 0; c < N; c++) if (!used.has(c + r * 8)) { used.add(c + r * 8); return { x: c, y: r }; } };
  const all = [0, 1, 2, 3, 4, 5, 6, 7], bb = take([7], [2, 3, 4, 5]), fl = [];
  for (let i = 0; i < NFL; i++) {
    const pos = stance === "rush" ? take(i < 6 ? [5] : [6], all) : stance === "hold" ? take([6, 6, 7, 5], [Math.max(0, bb.x - 2), Math.max(0, bb.x - 1), bb.x, Math.min(7, bb.x + 1), Math.min(7, bb.x + 2), ri(st, 8)]) : take([5, 6], i < 4 ? [0, 1, 2] : [5, 6, 7]);
    fl.push({ x: pos.x, y: pos.y, d: [] });
  }
  let n = Math.min(NFL * HANGAR, Math.round((FOE_N[p] + w * 2) * K.n));
  const dw = stance === "flank" ? [30, 40, 12, 18] : stance === "hold" ? [30, 18, 30, 22] : [40, 28, 16, 16];
  for (let i = 0; n > 0 && i < 400; i++) { const f = fl[ri(st, NFL)]; if (f.d.length >= HANGAR) continue; f.d.push({ k: wpick(st, DKEYS, dw), s: rnd(st) < FOE_S2[p] * (st.diff === "easy" ? 0.5 : 1) ? 2 : 1 }); n--; }
  const lv = Math.max(0, FOE_UP[p] - (st.diff === "easy" ? 1 : 0)), tn = FOE_TAC[p] + K.tac, pool = FOE_CARDS[p], tac = [];
  for (let i = 0; i < tn; i++) tac.push({ k: pool[ri(st, pool.length)], t: 7 + i * 10 + ri(st, 5), lv: p >= 5 ? 2 : 1 });
  return { bb, fl, up: { hull: lv, gun: lv, fl: Math.max(0, lv - 1) }, stance, tac };
}
function genRound(st, p) {
  st.foe = genFoe(st, p); st.foeAt = p; st.scouted = []; st.free = 1; st.buys = 0; st.tac = 0;
  rollShop(st); rollCards(st); drawHand(st);
}
// 행성으로 들어간다 / 성계도로 나온다
export function enter(st, p) { if (!isOpen(st, p)) return "아직 갈 수 없습니다"; st.at = p; if (st.foeAt !== p || !st.foe) genRound(st, p); return ""; }
export function leave(st) { st.at = -1; }

// ── 준비 단계 조작 (돌려주는 값: 안 되면 까닭, 되면 "") ──
function merge(f) {
  for (let again = true; again;) {
    again = false;
    for (const k of DKEYS) for (let s = 1; s < 3; s++) { const idx = []; f.d.forEach((d, i) => { if (d.k === k && d.s === s) idx.push(i); }); if (idx.length >= 3) { f.d = f.d.filter((_, i) => !idx.slice(0, 3).includes(i)); f.d.push({ k, s: s + 1 }); again = true; } }
  }
}
const canTake = (f, k) => f.d.length < HANGAR || f.d.filter((d) => d.k === k && d.s === 1).length >= 2;
// 상점 칸 slot 의 드론을 기함 fi 에 싣는다 (fi < 0 이면 빈자리가 가장 많은 기함)
export function buy(st, slot, fi = -1) {
  const k = st.shop[slot]; if (!k) return "";
  const D = DRONES[k]; if (st.gold < D.cost) return "골드가 모자랍니다";
  let f = st.fleet.fl[fi];
  if (!f || !canTake(f, k)) { if (f) return "격납고가 가득 찼습니다"; f = st.fleet.fl.filter((x) => canTake(x, k)).sort((a, b) => a.d.length - b.d.length)[0]; if (!f) return "격납고가 모두 가득 찼습니다"; }
  st.gold -= D.cost; st.shop[slot] = null; f.d.push({ k, s: 1 }); merge(f);
  return "";
}
export const sellValue = (d) => DRONES[d.k].cost * [0, 1, 3, 9][d.s] - (d.s > 1 ? 1 : 0);
export function sell(st, fi, di) { const f = st.fleet.fl[fi], d = f && f.d[di]; if (!d) return ""; st.gold += sellValue(d); f.d.splice(di, 1); return ""; }
export function reroll(st) { if (st.gold < REROLL) return "골드가 모자랍니다"; st.gold -= REROLL; rollShop(st); return ""; }
export const upCost = (st, k) => UP_COST[st.fleet.up[k]] || 0;
export function upgrade(st, k) { const c = upCost(st, k); if (!c) return "최대 단계입니다"; if (st.gold < c) return "골드가 모자랍니다"; st.gold -= c; st.fleet.up[k]++; return ""; }
export const cardUpCost = (c) => (c.lv >= 3 ? 0 : 3 + c.lv * 2 + CARDS[c.k].rar);
export function cardUp(st, i) { const c = st.deck[i]; if (!c) return ""; const n = cardUpCost(c); if (!n) return "최대 단계입니다"; if (st.gold < n) return "골드가 모자랍니다"; st.gold -= n; c.lv++; return ""; }
export function cardBuy(st, slot) { const k = st.cshop[slot]; if (!k) return ""; const n = CARD_BUY[CARDS[k].rar]; if (st.deck.length >= DECK_MAX) return "덱이 가득 찼습니다"; if (st.gold < n) return "골드가 모자랍니다"; st.gold -= n; st.cshop[slot] = null; st.deck.push({ k, lv: 1 }); return ""; }
// 말 옮기기: id 0 = 주 전함 · 1~8 = 기함. 내 칸(아래 세 줄)에만. 다른 말이 있으면 자리를 바꾼다
export const pieces = (st) => [st.fleet.bb, ...st.fleet.fl];
export function place(st, id, c, r) {
  const L = pieces(st), a = L[id]; if (!a) return "";
  if (r < 0 || r >= MY_ROWS || c < 0 || c >= N) return "내 구역에만 둘 수 있습니다";
  const b = L.find((q) => q.x === c && q.y === r);
  if (b && b !== a) { b.x = a.x; b.y = a.y; }
  a.x = c; a.y = r;
  return "";
}
export const pieceAt = (st, c, r) => pieces(st).findIndex((q) => q.x === c && q.y === r);
// 정찰: 적 구역 하나를 드러낸다 (그 구역의 적 배치 + 적 전술 하나)
export const scoutCost = (st) => (st.free > 0 ? 0 : SCOUT_COST + st.buys);
export function scout(st, z) {
  const Z = zones(st.at)[z]; if (!Z || Z.kind !== "foe") return "적 구역이 아닙니다";
  if (st.scouted.includes(z)) return "이미 정찰했습니다";
  const c = scoutCost(st); if (st.gold < c) return "골드가 모자랍니다";
  if (c) { st.gold -= c; st.buys++; } else st.free--;
  st.scouted.push(z); st.tac = Math.min(st.foe.tac.length, st.tac + 1);
  return "";
}
// 구역 z 에 있는 적 말: [{ k: "bb" | "fl", x, y, d }]
export function foeIn(st, z) { const p = st.at, F = st.foe, out = []; if (zoneAt(p, F.bb.x, F.bb.y) === z) out.push({ k: "bb", x: F.bb.x, y: F.bb.y, d: [] }); for (const f of F.fl) if (zoneAt(p, f.x, f.y) === z) out.push({ k: "fl", x: f.x, y: f.y, d: f.d }); return out; }
// 정찰하지 않은 구역의 어림 위협 0~3
export function threat(st, z) { let v = 0; for (const u of foeIn(st, z)) v += u.k === "bb" ? 4 : 1 + u.d.reduce((a, d) => a + STAR[d.s], 0) * 0.25; return v <= 0 ? 0 : v < 4 ? 1 : v < 9 ? 2 : 3; }
// 구역 상태(준비): "my" 아군 · "foe" 적 · "mid" 경합 · "unk" 미확인
export function zoneState(st, z) { const Z = zones(st.at)[z]; if (Z.kind === "my") return "my"; if (Z.kind === "mid") return "mid"; if (!st.scouted.includes(z)) return "unk"; return foeIn(st, z).length ? "foe" : "mid"; }

// ── 전투 ──
// 유닛: { id, side, k, s, drone, x, y, hp, max, dmg, cd, rng, spd, own(기함 id), bay, seen, z, … }
function mkShip(B, side, k, pos, up, bay) {
  const S = SHIPS[k], hk = k === "bb" ? 1 + 0.2 * up.hull : 1 + 0.15 * up.fl, dk = k === "bb" ? 1 + 0.2 * up.gun : 1 + 0.15 * up.fl;
  const u = { id: B.units.length, side, k, s: 1, drone: false, x: pos.x + 0.5, y: pos.y + 0.5, hx: pos.x + 0.5, hy: pos.y + 0.5, hp: S.hp * hk, max: S.hp * hk, dmg: S.dmg * dk, cd: S.cd, rng: S.rng, spd: S.spd, own: -1, bay: bay ? bay.slice() : null, lt: 0.6 + B.units.length * 0.05,
    seen: side === 0, alive: true, tgt: -1, cdT: 0.5 + (B.units.length % 5) * 0.15, aaT: 0, rt: 0, stun: 0, z: 0, zin: -1, shield: 0, orphan: false, fire: 0, hd: side ? -1 : 1 };
  u.z = zoneAt(B.p, u.x, u.y); B.units.push(u); return u;
}
function mkDrone(B, own, d) {
  const D = DRONES[d.k], m = STAR[d.s], n = B.units.length, a = n * 2.4;
  const u = { id: n, side: own.side, k: d.k, s: d.s, drone: true, x: own.x + Math.cos(a) * 0.15, y: own.y + Math.sin(a) * 0.15, hx: 0, hy: 0, hp: D.hp * m, max: D.hp * m, dmg: D.dmg * m, heal: (D.heal || 0) * m, cd: D.cd, rng: D.rng, spd: D.spd, own: own.id, bay: null,
    seen: own.seen, alive: true, tgt: -1, cdT: 0.3, aaT: 0, rt: (n % 4) * 0.1, stun: 0, z: own.z, zin: -1, shield: 0, orphan: false, fire: 0, hd: own.side ? -1 : 1, ang: a };
  B.units.push(u); return u;
}
// st 의 지금 배치로 전투를 만든다. quiet = 화면 이벤트를 쌓지 않는다(자동 판정용)
export function newBattle(st, quiet = false) {
  const p = st.at, F = st.foe, B = { p, t: 0, seed: (st.seed ^ 0x5bd1e995) | 0, units: [], ev: [], quiet, over: null, energy: E_START, eT: 0, hand: [], pile: [], dis: [], refill: [], deck: st.deck.map((c) => ({ k: c.k, lv: c.lv })),
    buf: [{}, {}], pend: [], stance: ["norm", F.stance], tac: F.tac.map((t) => ({ k: t.k, t: t.t, lv: t.lv, done: false })), bb: [null, null], lost: [{ fl: 0, dr: 0 }, { fl: 0, dr: 0 }], scouted: st.scouted.slice(), used: 0, Z: zones(p), hpT: 0 };
  B.bb[0] = mkShip(B, 0, "bb", st.fleet.bb, st.fleet.up, null);
  for (const f of st.fleet.fl) mkShip(B, 0, "fl", f, st.fleet.up, f.d);
  B.bb[1] = mkShip(B, 1, "bb", F.bb, F.up, null);
  for (const f of F.fl) mkShip(B, 1, "fl", f, F.up, f.d);
  for (const u of B.units) if (u.side === 1 && B.scouted.includes(u.z)) u.seen = true;
  B.hand = st.hand.slice(0, HAND).map((i) => i);
  B.pile = shuffle(B, st.deck.map((_, i) => i).filter((i) => !B.hand.includes(i)));
  while (B.hand.length < HAND) B.hand.push(-1);
  return B;
}
const ev = (B, e) => { if (!B.quiet) B.ev.push(e); };
const bufOn = (B, side, k) => { const b = B.buf[side][k]; return b && b.until > B.t ? b : null; };
function kill(B, u, by) {
  if (!u.alive) return;
  u.alive = false; u.hp = 0; ev(B, { t: "die", id: u.id });
  if (u.drone) B.lost[u.side].dr++;
  else if (u.k === "fl") { B.lost[u.side].fl++; for (const d of B.units) if (d.alive && d.own === u.id) d.orphan = true; }
  else if (u.k === "bb") B.over = { win: u.side === 1, why: "bb" };
}
function hurt(B, src, e, dmg) {
  let m = 1;
  if (src) {
    m = 0.75;   // 전투가 너무 빨리 끝나지 않게
    const sz = B.Z[src.z].T;
    if (sz.dout) m *= sz.dout;
    if (src.orphan) m *= 0.7;
    const pg = bufOn(B, src.side, "ping"); if (pg) m *= 1 + 0.15 * pg.p;
    const fc = bufOn(B, src.side, "focus"); if (fc && fc.z === e.z) m *= 1 + 0.3 * fc.p;
    if (src.side === 0) e.seen = true;
    if (src.side === 1 && !src.seen) src.seen = true;   // 쏘면 드러난다
    src.rev = B.t + 1.2;
  }
  const ez = B.Z[e.z].T;
  if (ez.din) m *= ez.din;
  const gd = bufOn(B, e.side, "guard"); if (gd) m *= Math.max(0.3, 1 - 0.35 * gd.p);
  dmg *= m;
  if (e.shield > 0) { const a = Math.min(e.shield, dmg); e.shield -= a; dmg -= a; }
  e.hp -= dmg;
  if (e.hp <= 0) kill(B, e, src);
}
const sees = (B, u, e, d) => { if (e.side === 1 && !e.seen) return false; if (B.Z[e.z].T.hide && d > HIDE_SIGHT && !(e.rev > B.t) && !bufOn(B, u.side, "ping")) return false; return true; };
function pick(B, u) {
  let best = -1, bs = 1e9; const fc = bufOn(B, u.side, "focus"), flank = B.stance[u.side] === "flank";
  for (const e of B.units) {
    if (!e.alive || e.side === u.side) continue;
    const d = Math.hypot(e.x - u.x, e.y - u.y);
    if (!sees(B, u, e, d)) continue;
    let s = d;
    if (u.k === "i") s += e.drone ? 0 : 3;
    else if (u.k === "b") s += e.drone ? 6 : flank && e.k === "bb" ? -4 : 0;
    else if (u.k === "bb") s += e.drone ? 2.5 : 0;
    else if (u.k === "s") { if (d > 1.7) continue; }
    else if (u.k === "r") continue;
    if (e.k === "s" && u.drone) s -= 1;
    if (fc && fc.z === e.z) s -= 4;
    if (s < bs) { bs = s; best = e.id; }
  }
  return best;
}
// 카드 효과 (양쪽이 같이 쓴다). z = 구역(없으면 −1)
function effect(B, side, k, lv, z) {
  const p = 1 + 0.25 * (lv - 1), foe = (f) => { for (const e of B.units) if (e.alive && e.side !== side && (z < 0 || e.z === z)) f(e); }, mine = (f) => { for (const e of B.units) if (e.alive && e.side === side) f(e); };
  ev(B, { t: "card", side, k, z });
  if (k === "focus") B.buf[side].focus = { until: B.t + 8, z, p };
  else if (k === "guard") B.buf[side].guard = { until: B.t + 6, p };
  else if (k === "ping") { B.buf[side].ping = { until: B.t + 10, p }; if (side === 0) for (const e of B.units) if (e.side === 1) e.seen = true; }
  else if (k === "move") B.buf[side].move = { until: B.t + 7, z };
  else if (k === "repair") mine((e) => { if (!e.drone) e.hp = Math.min(e.max, e.hp + e.max * 0.18 * p); });
  else if (k === "emp") foe((e) => { e.stun = Math.max(e.stun, (e.k === "bb" ? 1.2 : 2.5) * p); if (side === 0) e.seen = true; });
  else if (k === "salvo") { const L = []; foe((e) => L.push(e)); shuffle(B, L); for (const e of L.slice(0, 6)) { if (side === 0) e.seen = true; ev(B, { t: "missile", side, b: e.id }); hurt(B, null, e, 48 * p); } }
  else if (k === "boost") B.buf[side].boost = { until: B.t + 6 * p, p };
  else if (k === "wall") { const b = B.bb[side]; if (b.alive) { b.shield = 260 * p; b.shT = B.t + 8; } }
  else if (k === "orbit") B.pend.push({ t: B.t + 1.8, side, z, p });
}
// 손패 i 의 카드를 쓴다. 구역 카드면 z 가 있어야 한다
export function playCard(B, i, z = -1) {
  if (B.over) return "";
  const di = B.hand[i], c = di >= 0 && B.deck[di]; if (!c) return "";
  const C = CARDS[c.k];
  if (B.energy < C.cost) return "에너지가 모자랍니다";
  if (C.zone && !(z >= 0 && z < B.Z.length)) return "구역을 고르세요";
  B.energy -= C.cost; B.hand[i] = -1; B.dis.push(di); B.refill.push({ i, t: B.t + REFILL }); B.used++;
  effect(B, 0, c.k, c.lv, C.zone ? z : -1);
  return "";
}
// 적이 카드를 쓸 구역: 내 유닛이 가장 많이 몰린 곳
function foeZone(B) { const n = B.Z.map(() => 0); for (const u of B.units) if (u.alive && u.side === 0) n[u.z] += u.drone ? 1 : u.k === "bb" ? 6 : 3; let b = 0; for (let i = 1; i < n.length; i++) if (n[i] > n[b]) b = i; return b; }
const clampB = (v) => (v < 0.2 ? 0.2 : v > N - 0.2 ? N - 0.2 : v);

export function step(B, dt) {
  if (B.over) return;
  B.t += dt;
  // 에너지 · 손패
  if (B.energy < E_MAX && (B.eT += dt) >= E_RATE) { B.eT -= E_RATE; B.energy++; }
  for (let i = B.refill.length - 1; i >= 0; i--) { const r = B.refill[i]; if (B.t < r.t) continue; if (!B.pile.length) { B.pile = shuffle(B, B.dis.splice(0)); } if (B.pile.length) { B.hand[r.i] = B.pile.pop(); ev(B, { t: "draw", i: r.i }); } B.refill.splice(i, 1); }
  // 적 전술
  for (const t of B.tac) if (!t.done && B.t >= t.t) { t.done = true; effect(B, 1, t.k, t.lv, CARDS[t.k].zone ? foeZone(B) : -1); }
  for (let i = B.pend.length - 1; i >= 0; i--) { const q = B.pend[i]; if (B.t < q.t) continue; B.pend.splice(i, 1); ev(B, { t: "strike", side: q.side, z: q.z }); for (const e of B.units) if (e.alive && e.side !== q.side && e.z === q.z) { if (q.side === 0) e.seen = true; hurt(B, null, e, (e.drone ? 90 : 130) * q.p); } }
  const U = B.units, n0 = U.length, pingMe = bufOn(B, 0, "ping");
  // 구역 효과 · 드러남
  for (let i = 0; i < n0; i++) {
    const u = U[i]; if (!u.alive) continue;
    u.z = zoneAt(B.p, u.x, u.y);
    const T = B.Z[u.z].T;
    if (u.drone) { if (T.dburn) { u.hp -= T.dburn * dt; if (u.hp <= 0) { kill(B, u); continue; } } }
    else if (T.regen) { u.hp = Math.min(u.max, u.hp + u.max * T.regen * dt); if (u.hp <= 0) { u.hp = 1; } }
    if (u.zin !== u.z) { u.zin = u.z; if (T.mine && B.t > 0.2) { ev(B, { t: "mine", id: u.id }); hurt(B, null, u, u.drone ? u.max * 0.35 : u.max * 0.07); if (!u.alive) continue; } }
    if (u.shield > 0 && B.t > u.shT) u.shield = 0;
    if (u.side === 1 && !u.seen) {
      const lim = T.hide && !pingMe ? HIDE_SIGHT : SIGHT;
      for (let j = 0; j < n0; j++) { const m = U[j]; if (m.alive && m.side === 0 && Math.abs(m.x - u.x) < lim && Math.abs(m.y - u.y) < lim && Math.hypot(m.x - u.x, m.y - u.y) < lim) { u.seen = true; break; } }
    }
  }
  // 발진
  for (let i = 0; i < n0; i++) { const u = U[i]; if (u.alive && u.bay && u.bay.length && (u.lt -= dt) <= 0) { u.lt = 0.28; const d = mkDrone(B, u, u.bay.shift()); ev(B, { t: "launch", id: d.id }); } }
  // 판단 · 이동 · 사격
  for (let i = 0; i < U.length; i++) {
    const u = U[i]; if (!u.alive) continue;
    if (u.stun > 0) { u.stun -= dt; continue; }
    const T = B.Z[u.z].T, fw = u.side ? -1 : 1, st = B.stance[u.side], boost = u.drone && bufOn(B, u.side, "boost");
    if ((u.rt -= dt) <= 0) { u.rt = 0.4; u.tgt = pick(B, u); }
    let e = u.tgt >= 0 ? U[u.tgt] : null; if (e && !e.alive) { e = null; u.tgt = -1; u.rt = 0; }
    const rng = u.rng * (T.rng || 1), d = e ? Math.hypot(e.x - u.x, e.y - u.y) : 0;
    let gx = u.x, gy = u.y, sp = u.spd * (T.spd || 1) * (u.drone ? (T.dspd || 1) * (boost ? 1.5 : 1) : 1), go = false;
    const own = u.drone ? (U[u.own].alive ? U[u.own] : B.bb[u.side]) : null;
    if (u.k === "s" || u.k === "r") {
      const a = u.ang, ax = own.x + Math.cos(a) * 0.45, ay = own.y + (u.k === "s" ? fw * 0.55 : -fw * 0.4) + Math.sin(a) * 0.25;
      if (u.k === "s" && e) { gx = e.x; gy = e.y; go = d > rng * 0.85; } else { gx = ax; gy = ay; go = Math.hypot(gx - u.x, gy - u.y) > 0.12; }
      if (u.k === "r") {
        let b = null, bf = 0.999;
        for (let j = 0; j < U.length; j++) { const m = U[j]; if (m.alive && !m.drone && m.side === u.side && m.hp / m.max < bf && Math.hypot(m.x - u.x, m.y - u.y) < u.rng) { bf = m.hp / m.max; b = m; } }
        if (b) { b.hp = Math.min(b.max, b.hp + u.heal * dt); if ((u.cdT -= dt) <= 0) { u.cdT = 0.7; ev(B, { t: "heal", a: u.id, b: b.id }); } }
      }
    } else if (u.drone) {
      if (e) { gx = e.x + Math.cos(u.ang) * rng * 0.5; gy = e.y + Math.sin(u.ang) * rng * 0.5; go = d > rng * 0.9; }
      else { const eb = B.bb[1 - u.side]; if (eb.seen || u.side === 1) { gx = eb.x; gy = eb.y; } else { gx = u.x; gy = u.y + fw * 2; } go = true; }
    } else {
      const mv = u.k === "fl" && bufOn(B, u.side, "move");
      if (mv) { const Z = B.Z[mv.z], tl = Z.tiles[(u.id * 3) % Z.tiles.length]; gx = tl[0] + 0.5; gy = tl[1] + 0.5; sp *= 2.6; go = Math.hypot(gx - u.x, gy - u.y) > 0.2; }
      else if (e) { gx = e.x; gy = e.y; go = d > rng * (st === "rush" ? 0.65 : 0.88); }
      else if (st !== "hold") { const eb = B.bb[1 - u.side]; if (eb.seen || u.side === 1) { gx = eb.x; gy = eb.y; } else { gx = u.x; gy = u.y + fw * 2; } go = true; }
      if (!mv && st === "hold" && go) { const lim = u.hy + fw * 1.2; if (fw > 0 ? u.y >= lim : u.y <= lim) go = false; }
      // 같은 편 함선끼리 겹치지 않게 밀어낸다
      for (let j = 0; j < n0; j++) { const m = U[j]; if (m === u || !m.alive || m.drone || m.side !== u.side) continue; const dx = u.x - m.x, dy = u.y - m.y, q = Math.hypot(dx, dy); if (q < 0.75 && q > 0.001) { u.x = clampB(u.x + (dx / q) * (0.75 - q) * 0.2); u.y = clampB(u.y + (dy / q) * (0.75 - q) * 0.2); } }
    }
    if (go) { const dx = gx - u.x, dy = gy - u.y, q = Math.hypot(dx, dy) || 1, m = Math.min(q, sp * dt); u.x = clampB(u.x + (dx / q) * m); u.y = clampB(u.y + (dy / q) * m); u.vx = dx / q; u.vy = dy / q; }
    if (e) { u.fx = (e.x - u.x) / (d || 1); u.fy = (e.y - u.y) / (d || 1); }
    u.cdT -= dt * (T.rate || 1) * (boost ? 1.4 : 1);
    if (u.k !== "r" && e && d <= rng + 0.05 && u.cdT <= 0 && u.dmg > 0) {
      u.cdT = u.cd; u.fire = B.t;
      const mul = u.k === "bb" ? (e.drone ? 0.5 : 1) : u.k === "b" ? (e.drone ? 0.35 : 1) : u.k === "i" ? (e.drone ? 1 : 0.5) : 1;
      ev(B, { t: "shot", a: u.id, b: e.id, k: u.k });
      hurt(B, u, e, u.dmg * mul);
    }
    // 주 전함 부포: 가까운 드론을 쏜다
    if (u.k === "bb" && (u.aaT -= dt) <= 0) {
      u.aaT = 0.45; let b = null, bd = 1.9;
      for (let j = 0; j < U.length; j++) { const m = U[j]; if (m.alive && m.drone && m.side !== u.side) { const q = Math.hypot(m.x - u.x, m.y - u.y); if (q < bd && sees(B, u, m, q)) { bd = q; b = m; } } }
      if (b) { ev(B, { t: "shot", a: u.id, b: b.id, k: "aa" }); hurt(B, u, b, SHIPS.bb.aa); }
    }
    if (B.over) return;
  }
  if (!B.over && B.t >= BATTLE_T) { const a = power(B, 0), b = power(B, 1); B.over = { win: a > b, why: "time" }; }
}
// 남은 전력 (0~1): 주 전함 절반 · 기함과 드론 절반
export function power(B, side) {
  let bb = 0, hp = 0, mx = 0;
  for (const u of B.units) { if (u.side !== side) continue; if (u.k === "bb") bb = Math.max(0, u.hp) / u.max; else { mx += u.max; hp += u.alive ? u.hp : 0; if (u.bay) for (const d of u.bay) { const v = DRONES[d.k].hp * STAR[d.s]; mx += v; if (u.alive) hp += v; } } }
  return bb * 0.5 + (mx ? hp / mx : 0) * 0.5;
}
// 전투 중 구역 상태: "my" · "foe" · "mid"(양쪽) · "unk"(정찰 안 됨, 드러난 적 없음) · ""(비어 있음)
export function battleZones(B) {
  const a = B.Z.map(() => 0), b = B.Z.map(() => 0), h = B.Z.map(() => 0);
  for (const u of B.units) { if (!u.alive) continue; if (u.side === 0) a[u.z]++; else if (u.seen) b[u.z]++; else h[u.z]++; }
  return B.Z.map((Z, i) => (a[i] && b[i] ? "mid" : a[i] ? "my" : b[i] ? "foe" : Z.kind === "foe" && !B.scouted.includes(i) && (h[i] || B.t < 1) ? "unk" : ""));
}
export function runToEnd(B) { B.quiet = true; for (let i = 0; i < 4000 && !B.over; i++) step(B, 0.1); return B.over; }

// ── 정산 ── 돌려주는 보고: { p, round, win, why, t, lost, gold: { base, win, interest, planet, total }, took(점령), card(새 카드), over, rank }
export function finishBattle(st, B) {
  const p = st.at, win = !!(B.over && B.over.win), rep = { p, round: st.rounds[p] + 1, win, why: B.over ? B.over.why : "", t: Math.round(B.t), lost: B.lost, used: B.used, took: false, card: "", over: "", lives0: st.lives, pw: [power(B, 0), power(B, 1)] };
  st.rounds[p]++; st.stats.rounds++;
  const g = { base: 5, win: win ? 3 : 1, interest: Math.min(2, Math.floor(st.gold / 10)), planet: 0 };
  if (win) {
    st.stats.won++; st.wins[p]++;
    if (st.wins[p] >= PLANETS[p].need) {
      st.done[p] = 1; rep.took = true; g.planet = 6 + p * 2; st.at = -1; st.foe = null; st.foeAt = -1;
      const pool = CKEYS.filter((k) => CARDS[k].rar > 0);
      if (st.deck.length < DECK_MAX) { rep.card = pool[ri(st, pool.length)]; st.deck.push({ k: rep.card, lv: 1 }); }
      if (conquered(st) >= 7) { st.over = "win"; rep.over = "win"; }
    }
  } else { st.stats.lost++; st.lives--; if (st.lives <= 0) { st.over = "lose"; rep.over = "lose"; st.at = -1; } }
  g.total = g.base + g.win + g.interest + g.planet; st.gold += g.total; rep.gold = g; rep.lives = st.lives;
  if (!rep.took && !st.over) genRound(st, p);
  st.last = rep;
  return rep;
}
