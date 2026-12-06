// 함대전 (미션 모드 "fleetwar") — 규칙만 둔다. 화면·3D 와 무관 (fleetwarui.js · fleetwarholo.js · modes/fleetwar.js 가 쓴다)
//  · 행성 7개 = 전선 7곳. 진영: 0 = 나(연합) · 1 = 적(기계 함대) · 2 = 중립(에일 수비대, 움직이지 않는다)
//  · 한 라운드: 준비(상점에서 함선 구입 · 같은 함선 3척 = ★ 승급 · 전선에 배치) → 전투(모든 전선이 한꺼번에 싸운다) → 정산(행성 주인 · 지휘력 · 골드)
//    전투는 배치대로 자동으로 풀린다. 전선 하나를 골라 직접 출격할 수 있다(실시간, modes/fleetwar.js) — 나머지는 자동
//  · 함선은 가라앉아도 다음 라운드에 돌아온다. 전선에서 지면 지휘력이 깎인다
//  · 배치할 수 있는 곳: 내 행성과 항로로 이어진 이웃 행성 (상대 수도는 그 이웃 두 곳을 모두 차지해야). 전선마다 4척, 전체는 함대 한도까지
//  · 특성(배치한 함선의 ★ 합): 함포 · 어뢰 · 함재기 · 장갑 · 지원 — 단계마다 화력·내구가 오른다
//  · 행성: 수도(포대 3 · 수입 +1) · 조선소(상점 +1칸 · 함대 한도 +1) · 광산(수입 +2) · 요새(포대 3 · 장갑 +1)
//  · 승리: 행성 7개 모두 · 적 지휘력 0 · 적이 행성을 모두 잃음   패배: 수도 함락 · 내 지휘력 0
//  · 저장: records.fleetwar (v 2 — 예전 턴제 저장은 버린다)
import { records, save } from "./config.js";

export const TRAITS = {
  gun: { name: "함포", c: "#ffb44a", at: [2, 4, 6], v: [0.15, 0.3, 0.5], txt: "함포 함선 화력" },
  torp: { name: "어뢰", c: "#3fe0c8", at: [2, 4], v: [0.25, 0.6], txt: "어뢰 함선 화력" },
  air: { name: "함재기", c: "#b58cff", at: [1, 3], v: [0.06, 0.15], txt: "모든 함선 화력" },
  armor: { name: "장갑", c: "#9fb4cc", at: [2, 4, 6], v: [0.15, 0.3, 0.5], txt: "장갑 함선 내구" },
  sup: { name: "지원", c: "#5fe08a", at: [2, 4], v: [0.08, 0.18], txt: "모든 함선 내구" },
};
export const TRAIT_KEYS = Object.keys(TRAITS);
// 함선 제원: 값 · 특성 · (실시간 전투용) 내구 · 축척 · 큰 선체 · 속도 · 선회 · 사거리 · 한 번에 쏘는 포탄 수 · 재장전 · 포탄 피해 · 주포 광선 · 굵기
export const SHIPS = {
  cv: { name: "초계함", cost: 1, tr: ["gun"], hp: 700, sc: 0.72, big: false, spd: 16, turn: 0.42, rng: 190, n: 3, cd: 1.3, dmg: 6, pw: 1 },
  dd: { name: "구축함", cost: 1, tr: ["torp"], hp: 520, sc: 0.6, big: false, spd: 19, turn: 0.5, rng: 170, n: 2, cd: 1.5, dmg: 14, pw: 1 },
  sp: { name: "수리함", cost: 2, tr: ["sup"], hp: 1500, sc: 0.95, big: false, spd: 12, turn: 0.3, rng: 210, n: 2, cd: 1.6, dmg: 6, heal: 45, pw: 2 },
  cr: { name: "순양함", cost: 2, tr: ["gun", "armor"], hp: 1800, sc: 1.2, big: false, spd: 11, turn: 0.28, rng: 250, n: 4, cd: 1.9, dmg: 13, pw: 3 },
  ca: { name: "항모", cost: 3, tr: ["air", "sup"], hp: 3000, sc: 1.5, big: true, spd: 8, turn: 0.2, rng: 380, n: 8, cd: 2.4, dmg: 9, pw: 4 },
  bb: { name: "전함", cost: 4, tr: ["gun", "armor"], hp: 4400, sc: 1.9, big: true, spd: 7, turn: 0.18, rng: 320, n: 6, cd: 2.6, dmg: 22, beam: 240, pw: 8 },
  fl: { name: "기함", cost: 5, tr: ["armor", "sup", "air"], hp: 6200, sc: 2.25, big: true, spd: 6, turn: 0.15, rng: 340, n: 8, cd: 2.4, dmg: 24, beam: 300, pw: 11 },
};
export const PLAT = { name: "방어 포대", hp: 1500, sc: 1.7, big: false, spd: 0, turn: 0.5, rng: 300, n: 4, cd: 2.2, dmg: 12.5, pw: 2, tr: [] };
export const KEYS = ["fl", "bb", "ca", "cr", "sp", "dd", "cv"];   // 큰 것부터
export const STAR_HP = [0, 1, 2.2, 4.6], STAR_DMG = [0, 1, 2, 4];
export const TRAIT = {
  capital: { name: "수도", plat: 3, txt: "포대 3 · 수입 +1" },
  yard: { name: "조선소", plat: 0, txt: "상점 +1칸 · 함대 한도 +1" },
  mine: { name: "광산", plat: 0, txt: "수입 +2" },
  fort: { name: "요새", plat: 3, txt: "포대 3 · 장갑 +1" },
};
// x·y: 성계도 위 자리(0~1) · h: 높이 · hue: 실시간 전투에서 보이는 행성 빛깔
export const PLANETS = [
  { name: "한빛", trait: "capital", x: 0.06, y: 0.5, h: 0, hue: 205 },
  { name: "청람", trait: "yard", x: 0.29, y: 0.14, h: 1.3, hue: 175 },
  { name: "적토", trait: "mine", x: 0.27, y: 0.88, h: -1.0, hue: 22 },
  { name: "관문", trait: "fort", x: 0.5, y: 0.5, h: 0.5, hue: 48 },
  { name: "백야", trait: "mine", x: 0.73, y: 0.12, h: 1.5, hue: 265 },
  { name: "흑요", trait: "yard", x: 0.71, y: 0.86, h: -1.2, hue: 320 },
  { name: "철혈", trait: "capital", x: 0.94, y: 0.5, h: 0, hue: 0 },
];
export const LANES = [[0, 1], [0, 2], [1, 3], [2, 3], [3, 4], [3, 5], [4, 6], [5, 6], [1, 4], [2, 5]];
export const HOME = [0, 6];
export const DIFFS = [["easy", "쉬움"], ["normal", "보통"], ["hard", "어려움"]];
const DIFF = { easy: { inc: -1, react: 0, margin: 1.35 }, normal: { inc: 0, react: 0, margin: 1.2 }, hard: { inc: 1, react: 1, margin: 1.1 } };
export const START_HP = 60, FRONT_CAP = 4, BENCH_CAP = 8, MAX_LVL = 7, REROLL = 1;
// 상점에 나오는 함선 값(1~5)의 비율 — 함대 단계마다
const ODDS = [null, [75, 25, 0, 0, 0], [58, 32, 10, 0, 0], [44, 33, 18, 5, 0], [32, 32, 22, 12, 2], [22, 30, 26, 17, 5], [15, 25, 28, 22, 10], [10, 20, 28, 27, 15]];
const BY_COST = [[], ["cv", "dd"], ["sp", "cr"], ["ca"], ["bb"], ["fl"]];
const GARRISON = [null, ["cr", "dd"], ["cr", "cv"], ["cr", "cr", "dd"], ["cr", "dd"], ["cr", "cv"], null];
const VAL = { capital: 8, yard: 4, mine: 3.5, fort: 4 };

const rnd = (a, b) => a + Math.random() * (b - a);
export const neighbors = (i) => LANES.filter((l) => l.includes(i)).map((l) => (l[0] === i ? l[1] : l[0]));
export const dpsOf = (S) => (S.n * S.dmg / S.cd) * 0.7 + (S.beam ? S.beam / 11 : 0);
const PW0 = Math.sqrt(SHIPS.cv.hp * dpsOf(SHIPS.cv));
// 전력 수치(초계함 ★1 = 1): 화면 비교와 적 지휘 판단에 쓴다
export const unitPower = (u) => Math.sqrt(SHIPS[u.k].hp * STAR_HP[u.s] * (u.hk || 1) * dpsOf(SHIPS[u.k]) * STAR_DMG[u.s] * (u.dk || 1)) / PW0;
export const PLAT_PW = Math.sqrt(PLAT.hp * dpsOf(PLAT)) / PW0;
export const listPower = (L, plat = 0) => L.reduce((a, u) => a + unitPower(u), 0) + plat * PLAT_PW;

export function newState(diff = "normal") {
  const d = DIFF[diff] ? diff : "normal";
  const s = {
    v: 2, diff: d, round: 1, phase: "prep", over: null, hp: [START_HP, START_HP], nid: 1,
    planets: PLANETS.map((_, i) => ({ owner: i === 0 ? 0 : i === 6 ? 1 : 2, g: [] })),
    sides: [{ gold: 6, lvl: 1, shop: [], units: [] }, { gold: 6 + DIFF[d].inc, lvl: 1, shop: [], units: [] }],
    pend: null,      // 전투 대기: { fronts: [...] }
    last: null,      // 지난 라운드 보고
    stats: { won: 0, lost: 0, flown: 0, sunk: 0 },
  };
  GARRISON.forEach((g, i) => { if (g) s.planets[i].g = g.map((k) => ({ id: s.nid++, k, s: 1, at: i })); });
  rollShop(s, 0);
  aiBuild(s); aiPlace(s);
  return s;
}
export function load() {
  const s = records.fleetwar;
  return s && s.v === 2 && Array.isArray(s.planets) && s.planets.length === 7 && Array.isArray(s.sides) ? s : null;
}
export function store(s) { records.fleetwar = s; save(); }
export function clear() { delete records.fleetwar; save(); }

export const owned = (s, side) => s.planets.filter((p) => p.owner === side).length;
const ownedTrait = (s, side, t) => s.planets.filter((p, i) => p.owner === side && PLANETS[i].trait === t).length;
export const platforms = (s, p) => TRAIT[PLANETS[p].trait].plat;
// 배치할 수 있는 곳: 내 행성 · 내 행성과 이어진 곳. 상대 수도만은 그 이웃 행성을 모두 차지해야 칠 수 있다
export const canPlace = (s, side, p) => s.planets[p].owner === side || (p === HOME[1 - side] && s.planets[p].owner === 1 - side ? neighbors(p).every((n) => s.planets[n].owner === side) : neighbors(p).some((n) => s.planets[n].owner === side));
export const fleetCap = (s, side) => 2 + s.sides[side].lvl + ownedTrait(s, side, "yard");
export const shopSize = (s, side) => 4 + ownedTrait(s, side, "yard");
export const lvlCost = (s, side) => (s.sides[side].lvl >= MAX_LVL ? 0 : 3 + 2 * s.sides[side].lvl);
export const at = (s, side, p) => s.sides[side].units.filter((u) => u.at === p);
export const bench = (s) => s.sides[0].units.filter((u) => u.at < 0);
export const deployed = (s, side) => s.sides[side].units.filter((u) => u.at >= 0).length;
export const sellValue = (u) => SHIPS[u.k].cost * 3 ** (u.s - 1) - (u.s > 1 ? 1 : 0);
export function income(s, side, wins = 0) {
  const S = s.sides[side], o = { base: 4 + (side ? DIFF[s.diff].inc : 0), interest: Math.min(3, Math.floor(S.gold / 5)), planet: ownedTrait(s, side, "mine") * 2 + ownedTrait(s, side, "capital"), win: Math.min(2, wins) };
  o.total = o.base + o.interest + o.planet + o.win;
  return o;
}
// 특성 수: 배치한 함선의 ★ 합 (+ 요새: 장갑 1)
export function traitCounts(s, side) {
  const c = {}; for (const k of TRAIT_KEYS) c[k] = 0;
  for (const u of s.sides[side].units) if (u.at >= 0) for (const t of SHIPS[u.k].tr) c[t] += u.s;
  c.armor += ownedTrait(s, side, "fort");
  return c;
}
export function traitLevel(k, n) { const T = TRAITS[k]; let l = 0; while (l < T.at.length && n >= T.at[l]) l++; return l; }
// 특성이 주는 배율 { hp: 모든 함선, dmg: 모든 함선, t: { 특성: 값 } }
function mods(s, side) {
  const c = traitCounts(s, side), v = {};
  for (const k of TRAIT_KEYS) { const l = traitLevel(k, c[k]); v[k] = l ? TRAITS[k].v[l - 1] : 0; }
  return v;
}
// 전투에 나가는 함선 한 척 { id, k, s, hk(내구 배율), dk(화력 배율) } — ★ 배율은 따로 곱한다
function fit(u, m) {
  const tr = SHIPS[u.k].tr;
  return { id: u.id, k: u.k, s: u.s, hk: +((1 + m.sup) * (1 + (tr.includes("armor") ? m.armor : 0))).toFixed(3), dk: +((1 + m.air) * (1 + (tr.includes("gun") ? m.gun : 0)) * (1 + (tr.includes("torp") ? m.torp : 0))).toFixed(3) };
}
const NOMOD = { gun: 0, torp: 0, air: 0, armor: 0, sup: 0 };

// ── 상점 ──
function rollOne(lvl) {
  const o = ODDS[lvl]; let r = Math.random() * 100, c = 0;
  for (; c < 4; c++) { if (r < o[c]) break; r -= o[c]; }
  const L = BY_COST[c + 1]; return L[Math.floor(Math.random() * L.length)];
}
export function rollShop(s, side) { const S = s.sides[side]; S.shop = Array.from({ length: shopSize(s, side) }, () => rollOne(S.lvl)); }
function merge(s, side) {
  const U = s.sides[side].units; let up = null;
  for (let again = true; again;) {
    again = false;
    for (const k of KEYS) for (const st of [1, 2]) {
      const g = U.filter((u) => u.k === k && u.s === st);
      if (g.length < 3) continue;
      const three = g.slice(0, 3), keep = three.find((u) => u.at >= 0) || three[0];
      for (const u of three) if (u !== keep) U.splice(U.indexOf(u), 1);
      keep.s = st + 1; up = keep; again = true;
    }
  }
  return up;
}
const prep = (s) => !s.over && s.phase === "prep";
// 아래 동작들은 안 되면 까닭(짧은 글)을, 되면 "" 를 돌려준다
export function buy(s, i) {
  const S = s.sides[0], k = S.shop[i];
  if (!prep(s) || !k) return "지금은 살 수 없습니다";
  if (S.gold < SHIPS[k].cost) return "골드 부족";
  const pair = S.units.filter((u) => u.k === k && u.s === 1).length >= 2;
  if (bench(s).length >= BENCH_CAP && !pair) return "대기 칸이 가득 찼습니다";
  S.gold -= SHIPS[k].cost; S.shop[i] = null;
  S.units.push({ id: s.nid++, k, s: 1, at: -1 });
  const up = merge(s, 0);
  s.note = up ? `${SHIPS[up.k].name} ★${up.s}` : "";
  return "";
}
export function sell(s, id) {
  const S = s.sides[0], u = S.units.find((x) => x.id === id);
  if (!prep(s) || !u) return "지금은 팔 수 없습니다";
  S.gold += sellValue(u); S.units.splice(S.units.indexOf(u), 1);
  return "";
}
export function reroll(s) {
  const S = s.sides[0];
  if (!prep(s)) return "지금은 바꿀 수 없습니다";
  if (S.gold < REROLL) return "골드 부족";
  S.gold -= REROLL; rollShop(s, 0);
  return "";
}
export function levelUp(s) {
  const S = s.sides[0], c = lvlCost(s, 0);
  if (!prep(s) || !c) return "더 올릴 수 없습니다";
  if (S.gold < c) return "골드 부족";
  S.gold -= c; S.lvl++;
  return "";
}
// 배치: p = 행성 번호 · -1 = 대기 칸으로
export function place(s, id, p) {
  const u = s.sides[0].units.find((x) => x.id === id);
  if (!prep(s) || !u) return "지금은 옮길 수 없습니다";
  if (u.at === p) return "";
  if (p < 0) { u.at = -1; return ""; }
  if (!canPlace(s, 0, p)) return "내 행성과 이어진 곳에만 배치할 수 있습니다";
  if (at(s, 0, p).length >= FRONT_CAP) return `전선마다 ${FRONT_CAP}척까지`;
  if (u.at < 0 && deployed(s, 0) >= fleetCap(s, 0)) return `함대 한도 ${fleetCap(s, 0)}척`;
  u.at = p;
  return "";
}

// ── 적 지휘 ──
function aiBuild(s) {
  const S = s.sides[1];
  for (let it = 0; it < 3; it++) {
    const shop = Array.from({ length: shopSize(s, 1) }, () => rollOne(S.lvl));
    const have = (k) => S.units.filter((u) => u.k === k && u.s === 1).length;
    shop.sort((a, b) => (have(b) - have(a)) || (SHIPS[b].cost - SHIPS[a].cost));
    for (const k of shop) {
      const c = SHIPS[k].cost, room = S.units.length < fleetCap(s, 1) + 1;
      if (S.gold < c || !(room || have(k) >= 2)) continue;
      S.gold -= c; S.units.push({ id: s.nid++, k, s: 1, at: -1 }); merge(s, 1);
    }
    const lc = lvlCost(s, 1);
    if (lc && S.units.length >= fleetCap(s, 1) && S.gold >= lc + (s.round < 4 ? 2 : 0)) { S.gold -= lc; S.lvl++; }
    if (S.gold < 5) break;
    S.gold -= REROLL;
  }
}
// 적 배치: 지킬 곳(내 함대가 와 있는 자기 행성)부터 채우고, 이길 만한 곳을 친다. 플레이어의 지금 배치를 보고 정한다
function aiPlace(s) {
  const S = s.sides[1], D = DIFF[s.diff], mE = mods(s, 1);
  for (const u of S.units) u.at = -1;
  let pool = S.units.slice().sort((a, b) => unitPower(b) - unitPower(a)).slice(0, fleetCap(s, 1));
  const m0 = mods(s, 0), T = [];
  for (let p = 0; p < 7; p++) {
    if (!canPlace(s, 1, p)) continue;
    const P = s.planets[p], pl = platforms(s, p), tr = PLANETS[p].trait;
    const mine = at(s, 0, p).map((u) => fit(u, m0));
    let opp = listPower(mine, P.owner === 0 ? pl : 0);
    if (P.owner === 2 && !mine.length) opp = listPower(P.g, P.g.length ? pl : 0);
    if (P.owner === 1) {
      const need = Math.max(0, opp * D.margin - pl * PLAT_PW), reach = canPlace(s, 0, p);
      T.push({ p, need: opp ? need : reach && p === HOME[1] ? 1 : 0, score: opp ? 20 + VAL[tr] : reach ? VAL[tr] * 0.3 : -1, def: true });
    } else {
      const need = Math.max(0.8, opp * D.margin);
      T.push({ p, need, score: (VAL[tr] + (P.owner === 0 ? 1.5 : 0) + (p === HOME[0] ? 6 : 0)) / (1 + need * 0.35) + Math.random() * 0.6, def: false });
    }
  }
  T.sort((a, b) => b.score - a.score);
  const used = [];
  for (const t of T) {
    if (t.score < 0 || !pool.length) continue;
    const pick = []; let pw = 0;
    for (const u of pool) { if (pw >= t.need || pick.length >= FRONT_CAP) break; pick.push(u); pw += unitPower(fit(u, mE)); }
    if (!pick.length || (pw < t.need && !(t.def && t.p === HOME[1]))) continue;   // 모자라면 그 전선은 넘긴다 (수도만은 있는 대로 지킨다)
    for (const u of pick) u.at = t.p;
    pool = pool.filter((u) => !pick.includes(u)); used.push(t.p);
  }
  // 남은 함선: 이미 싸우는 전선에 보태고, 없으면 내 쪽에 가장 가까운 자기 행성
  const fallback = T.filter((t) => t.def).sort((a, b) => b.score - a.score).map((t) => t.p);
  for (const u of pool) { const p = [...used, ...fallback].find((q) => at(s, 1, q).length < FRONT_CAP); if (p !== undefined) u.at = p; }
}
// 전투 직전 조정: 밀리는 전선에 한가한 함선을 보낸다 (쉬움·보통 0 · 어려움 1척)
function aiReact(s) {
  const m0 = mods(s, 0);
  for (let n = DIFF[s.diff].react; n > 0; n--) {
    const mE = mods(s, 1), need = [], idle = [];
    for (let p = 0; p < 7; p++) {
      if (!canPlace(s, 1, p)) continue;
      const P = s.planets[p], mine = at(s, 0, p), theirs = at(s, 1, p), pl = platforms(s, p);
      if (!mine.length) { if (P.owner === 1 || (P.owner === 2 && !P.g.length)) idle.push(...theirs.slice(P.owner === 1 ? 0 : 1)); continue; }
      const a = listPower(mine.map((u) => fit(u, m0)), P.owner === 0 ? pl : 0), b = listPower(theirs.map((u) => fit(u, mE)), P.owner === 1 ? pl : 0);
      if (b < a && theirs.length < FRONT_CAP && (P.owner === 1 || theirs.length)) need.push({ p, k: (VAL[PLANETS[p].trait] + (p === HOME[1] ? 20 : 0)) * (b > a * 0.5 ? 2 : 1) });
    }
    idle.push(...s.sides[1].units.filter((u) => u.at < 0).slice(0, Math.max(0, fleetCap(s, 1) - deployed(s, 1))));
    if (!need.length || !idle.length) return;
    need.sort((x, y) => y.k - x.k);
    idle.sort((x, y) => unitPower(y) - unitPower(x))[0].at = need[0].p;
  }
}

// ── 전투 ──
// 전선 하나: { p, own, a: 내 함선, b: 상대 함선, bs: 상대(1 적 · 2 수비대), plat: [내 포대, 상대 포대] }
function buildFronts(s) {
  const out = [], m = [mods(s, 0), mods(s, 1)];
  for (let p = 0; p < 7; p++) {
    const P = s.planets[p], pl = platforms(s, p);
    const a = at(s, 0, p).map((u) => fit(u, m[0])), e = at(s, 1, p).map((u) => fit(u, m[1])), g = P.g.map((u) => fit(u, NOMOD));
    if (a.length && e.length) out.push({ p, own: P.owner, a, b: e, bs: 1, plat: [P.owner === 0 ? pl : 0, P.owner === 1 ? pl : 0] });
    else if (a.length && P.owner !== 0) out.push({ p, own: P.owner, a, b: P.owner === 2 ? g : [], bs: P.owner, plat: [0, P.owner === 1 || g.length ? pl : 0] });
    else if (e.length && P.owner !== 1) out.push({ p, own: P.owner, a: [], b: e, bs: 1, plat: [P.owner === 0 ? pl : 0, 0], g: P.owner === 2 ? g : [], gp: P.owner === 2 && g.length ? pl : 0 });
  }
  return out;
}
const empty = (f, side) => !(side ? f.b.length + f.plat[1] : f.a.length + f.plat[0]);
// 내가 출격할 수 있는 전선: 내 함선이 있고 상대도 있는 곳
export const joinable = (f) => f.a.length > 0 && !empty(f, 1);
export const frontPower = (f) => [listPower(f.a, f.plat[0]), listPower(f.b, f.plat[1])];

// 자동 전투: 1초 단위. 장갑 함선이 앞에서 먼저 맞는다. 수리함은 가장 많이 상한 아군을 고친다. 오래 끌면 피해가 커진다
//  돌려주는 값 { win(A 쪽 승리), a: 남은 id, b: 남은 id, deaths: [{ t, side, i }] (i = 함선 다음에 포대 순서), T }
export function simFront(A, B, plat = [0, 0], defender = 1) {
  const mk = (L, n) => [...L.map((u) => { const S = SHIPS[u.k]; return { id: u.id, hp: S.hp * STAR_HP[u.s] * u.hk, max: S.hp * STAR_HP[u.s] * u.hk, dps: dpsOf(S) * STAR_DMG[u.s] * u.dk, heal: (S.heal || 0) * u.s, front: S.tr.includes("armor") ? 0 : 1 }; }),
    ...Array.from({ length: n }, () => ({ id: 0, hp: PLAT.hp, max: PLAT.hp, dps: dpsOf(PLAT), heal: 0, front: 1, pl: true }))];
  const X = [mk(A, plat[0]), mk(B, plat[1])], deaths = [];
  const alive = (L) => L.filter((u) => u.hp > 0);
  let t = 0;
  for (; t < 40 && alive(X[0]).length && alive(X[1]).length; t++) {
    const hit = [];
    for (const side of [0, 1]) {
      const foes = alive(X[1 - side]).sort((a, b) => a.front - b.front), mates = alive(X[side]);
      for (const u of mates) {
        const tg = Math.random() < 0.65 ? foes[0] : foes[Math.floor(Math.random() * foes.length)];
        hit.push([tg, u.dps * rnd(0.8, 1.2) * (1 + t / 20)]);
        if (u.heal) { const w = mates.filter((x) => !x.pl).sort((a, b) => a.hp / a.max - b.hp / b.max)[0]; if (w) hit.push([w, -u.heal]); }
      }
    }
    for (const [u, d] of hit) { if (u.hp <= 0) continue; u.hp = Math.min(u.max, u.hp - d); if (u.hp <= 0) { const sd = X[0].includes(u) ? 0 : 1; deaths.push({ t: t + 1, side: sd, i: X[sd].indexOf(u) }); } }
  }
  const n = [alive(X[0]).length, alive(X[1]).length];
  let win = n[0] > 0 && n[1] === 0;
  if (n[0] && n[1]) { const fr = (L) => L.reduce((a, u) => a + Math.max(0, u.hp), 0) / L.reduce((a, u) => a + u.max, 0); const fa = fr(X[0]), fb = fr(X[1]); win = fa === fb ? defender === 0 : fa > fb; }
  if (!n[0] && !n[1]) win = defender === 0;
  const ids = (L) => alive(L).filter((u) => !u.pl).map((u) => u.id);
  return { win, a: win ? ids(X[0]) : [], b: win ? [] : ids(X[1]), deaths, T: Math.max(1, t) };
}

// 전투 시작: 적이 마지막으로 조정하고, 전선을 정한다. 출격할 곳이 없으면 바로 정산까지 간다
export function startBattle(s) {
  if (!prep(s)) return false;
  aiReact(s);
  s.pend = { fronts: buildFronts(s) };
  s.phase = "pick"; s.note = "";
  if (!s.pend.fronts.some(joinable)) finishRound(s, null);
  else store(s);
  return true;
}
const stars = (L, ids) => L.filter((u) => ids.includes(u.id)).reduce((a, u) => a + u.s, 0);
// 정산. flown = 내가 직접 치른 전선 { p, win, a: 남은 내 함선 id, b: 남은 상대 함선 id } (없으면 모두 자동)
export function finishRound(s, flown) {
  if (s.over || s.phase !== "pick" || !s.pend) return null;
  const rep = { round: s.round, fronts: [], hp0: s.hp.slice(), gold0: s.sides[0].gold, flown: flown ? flown.p : -1 };
  let wins = [0, 0];
  for (const f of s.pend.fronts) {
    const P = s.planets[f.p], line = { p: f.p, own0: f.own, a: f.a, b: f.b, bs: f.bs, plat: f.plat, dmg: [0, 0], fight: false };
    let r;
    if (f.g && (f.g.length || f.gp)) {
      // 적이 수비대를 친다 (나는 없다)
      r = simFront(f.g, f.b, [f.gp, 0], 0); line.a = f.g; line.as = 2; line.plat = [f.gp, 0]; line.fight = true;
      if (r.win) { P.g = P.g.filter((u) => r.a.includes(u.id)); s.hp[1] -= (line.dmg[1] = 1); } else { P.owner = 1; P.g = []; }
    } else if (empty(f, 0) || empty(f, 1)) {
      // 빈 곳 점령
      const w = empty(f, 1) ? 0 : 1; r = { win: w === 0, a: f.a.map((u) => u.id), b: f.b.map((u) => u.id), deaths: [], T: 1 };
      if (P.owner === 1 - w) s.hp[1 - w] -= (line.dmg[1 - w] = 2);
      P.owner = w; P.g = [];
    } else {
      r = flown && flown.p === f.p ? { win: !!flown.win, a: flown.a || [], b: flown.b || [], deaths: [], T: 1, flown: true } : simFront(f.a, f.b, f.plat, f.own === 0 ? 0 : 1);
      line.fight = true;
      const w = r.win ? 0 : f.bs;
      if (f.bs === 2) { if (r.win) { P.owner = 0; P.g = []; } else { P.g = P.g.filter((u) => r.b.includes(u.id)); s.hp[0] -= (line.dmg[0] = 1); } }
      else {
        const l = 1 - w, d = 1 + Math.min(4, w === 0 ? stars(f.a, r.a) : stars(f.b, r.b)) + (f.own === l ? 1 : 0);
        s.hp[l] -= (line.dmg[l] = d);
        if (P.owner !== w) { P.owner = w; P.g = []; }
        wins[w]++;
        if (w === 0) s.stats.won++; else s.stats.lost++;
      }
    }
    line.win = r.win; line.ra = r.a; line.rb = r.b; line.deaths = r.deaths; line.T = r.T; line.flown = !!r.flown; line.own1 = P.owner;
    rep.fronts.push(line);
  }
  s.hp[0] = Math.max(0, s.hp[0]); s.hp[1] = Math.max(0, s.hp[1]);
  if (flown) s.stats.flown++;
  s.pend = null; s.phase = "prep";
  // 끝났는가
  if (s.planets[HOME[0]].owner !== 0 || s.hp[0] <= 0) s.over = "lose";
  else if (owned(s, 0) === 7 || s.hp[1] <= 0 || owned(s, 1) === 0) s.over = "win";
  rep.over = s.over;
  if (!s.over) {
    // 이어지지 않게 된 전선의 함선은 물러난다
    for (const side of [0, 1]) for (const u of s.sides[side].units) if (u.at >= 0 && !canPlace(s, side, u.at)) u.at = -1;
    // 함대 한도를 넘으면(조선소를 잃었을 때) 약한 함선부터 대기 칸으로
    for (const side of [0, 1]) { const dep = s.sides[side].units.filter((u) => u.at >= 0).sort((a, b) => unitPower(a) - unitPower(b)); for (let i = 0; i < dep.length - fleetCap(s, side); i++) dep[i].at = -1; }
    rep.inc = income(s, 0, wins[0]);
    s.sides[0].gold += rep.inc.total; s.sides[1].gold += income(s, 1, wins[1]).total;
    s.round++;
    rollShop(s, 0);
    aiBuild(s); aiPlace(s);
  }
  s.last = rep;
  store(s);
  return rep;
}
// 실시간 전투 설정 (modes/fleetwar.js): 대기 중인 전선 p
export function battleCfg(s, p) {
  const f = s && s.pend && s.pend.fronts.find((x) => x.p === p && joinable(x));
  if (!f) return null;
  return { p, atk: f.own === 0 ? 1 : 0, mine: f.a.map((u) => ({ ...u })), theirs: f.b.map((u) => ({ ...u })), plat: f.plat.slice(), style: f.bs === 2 ? "ail" : "eia", diff: s.diff };
}
