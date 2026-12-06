// 함대전 (미션 모드 "fleetwar") — 성계도 턴 진행 규칙. 화면·3D 와 무관한 순수 규칙만 둔다 (fleetwarui.js · modes/fleetwar.js 가 쓴다)
//  · 행성 7개가 항로로 이어져 있다. 진영: 0 = 우리(연합) · 1 = 적(기계 함대) · 2 = 중립(에일 수비대, 움직이지 않는다)
//  · 함선 세 종류: 초계함(cv, 전력 1) · 순양함(cr, 전력 3) · 전함(bb, 전력 8)
//  · 행성 특성: 수도(순양함 생산 · 3턴마다 전함 · 방어 포대 2) · 조선소(순양함 + 초계함) · 광산(초계함 2) · 요새(초계함 1 · 방어 포대 3)
//  · 한 턴: ① 이동 명령(항로 한 칸, 전체·절반) → ② 턴 종료: 적도 움직인다 → ③ 도착한 곳에 다른 진영이 있으면 전투 → ④ 생산
//    내가 낀 전투는 직접 출격(실시간)하거나 자동 전투로 넘긴다. 전투 결과(남은 함선)가 그대로 성계도에 돌아온다
//  · 승리: 행성 7개 모두 점령 · 패배: 수도 함락. 수도를 잃은 적은 더 생산하지 못한다
//  · 저장: records.fleetwar (config.js save) — 전투 직전·직후·턴마다
import { records, save } from "./config.js";

export const CLS = { cv: { name: "초계함", pw: 1 }, cr: { name: "순양함", pw: 3 }, bb: { name: "전함", pw: 8 } };
export const KEYS = ["bb", "cr", "cv"];
export const PLAT_PW = 2;
export const TRAIT = {
  capital: { name: "수도", plat: 2 },
  yard: { name: "조선소", plat: 0 },
  mine: { name: "광산", plat: 0 },
  fort: { name: "요새", plat: 3 },
};
// x·y: 성계도 위 자리(0~1). hue: 행성 빛깔
export const PLANETS = [
  { name: "한빛", trait: "capital", x: 0.09, y: 0.5, hue: 205 },
  { name: "청람", trait: "yard", x: 0.3, y: 0.2, hue: 175 },
  { name: "적토", trait: "mine", x: 0.28, y: 0.82, hue: 22 },
  { name: "관문", trait: "fort", x: 0.5, y: 0.5, hue: 48 },
  { name: "백야", trait: "mine", x: 0.72, y: 0.18, hue: 265 },
  { name: "흑요", trait: "yard", x: 0.7, y: 0.8, hue: 320 },
  { name: "철혈", trait: "capital", x: 0.91, y: 0.5, hue: 0 },
];
export const LANES = [[0, 1], [0, 2], [1, 3], [2, 3], [3, 4], [3, 5], [4, 6], [5, 6], [1, 4], [2, 5]];
export const HOME = [0, 6];
export const DIFFS = [["easy", "쉬움"], ["normal", "보통"], ["hard", "어려움"]];
const DIFF = { easy: { margin: 1.6, extra: 0, skip: 4 }, normal: { margin: 1.3, extra: 0, skip: 0 }, hard: { margin: 1.15, extra: 1, skip: 0 } };
const CAP = 24;   // 한 행성에 머무는 함선 수 한계 (생산은 여기서 멈춘다)

export const fleet = (cv = 0, cr = 0, bb = 0) => ({ cv, cr, bb });
export const count = (f) => (f ? f.cv + f.cr + f.bb : 0);
export const power = (f) => (f ? f.cv * CLS.cv.pw + f.cr * CLS.cr.pw + f.bb * CLS.bb.pw : 0);
export const addFleet = (a, b) => { a.cv += b.cv; a.cr += b.cr; a.bb += b.bb; return a; };
export const neighbors = (i) => LANES.filter((l) => l.includes(i)).map((l) => (l[0] === i ? l[1] : l[0]));
export const platforms = (p) => TRAIT[PLANETS[p].trait].plat;
const rnd = (a, b) => a + Math.random() * (b - a);

export function newState(diff = "normal") {
  const d = DIFF[diff] ? diff : "normal";
  const g = [fleet(3, 2, 1), fleet(2, 1, 0), fleet(3, 0, 0), fleet(3, 2, 0), fleet(3, 0, 0), fleet(2, 1, 0), fleet(3, 2 + DIFF[d].extra, 1)];
  return {
    v: 1, diff: d, turn: 1, over: null,
    planets: PLANETS.map((_, i) => ({ owner: i === 0 ? 0 : i === 6 ? 1 : 2, g: g[i] })),
    orders: [],      // 내 이동 명령 { from, to, f }
    queue: [],       // 이번 턴에 아직 처리하지 않은 도착 { side, from, to, f }
    battle: null,    // 내가 고를 차례인 전투 { p, atk, def, af, df, plat, from }
    log: [],         // 지난 턴 소식 (짧은 문장)
    stats: { battles: 0, sunk: 0, lost: 0 },
  };
}
export function load() {
  const s = records.fleetwar;
  return s && s.v === 1 && Array.isArray(s.planets) && s.planets.length === 7 ? s : null;
}
export function store(s) { records.fleetwar = s; save(); }
export function clear() { delete records.fleetwar; save(); }

export const owned = (s, side) => s.planets.filter((p) => p.owner === side).length;
// from 에서 이미 명령으로 빠진 함선을 뺀 나머지
export function avail(s, from) {
  const f = { ...s.planets[from].g };
  for (const o of s.orders) if (o.from === from) { f.cv -= o.f.cv; f.cr -= o.f.cr; f.bb -= o.f.bb; }
  return f;
}
// 이동 명령: part = 1(전체) | 0.5(절반, 올림). 같은 항로의 앞선 명령은 새 것으로 바뀐다
export function order(s, from, to, part = 1) {
  if (s.over || s.battle || s.queue.length) return false;
  if (!s.planets[from] || s.planets[from].owner !== 0 || !neighbors(from).includes(to)) return false;
  s.orders = s.orders.filter((o) => !(o.from === from && o.to === to));
  const a = avail(s, from), f = fleet();
  for (const k of KEYS) f[k] = part >= 1 ? a[k] : Math.ceil(a[k] * part);
  if (!count(f)) return false;
  s.orders.push({ from, to, f });
  return true;
}
export function cancel(s, from, to) { s.orders = s.orders.filter((o) => !(o.from === from && (to === undefined || o.to === to))); }

// ── 자동 전투: 라운드마다 서로 전력에 비례한 피해를 주고받는다. 싼 함선부터 가라앉는다. 포대는 수비 쪽에만 ──
export function autoResolve(af, df, plat = 0, kA = 1, kD = 1) {
  const A = { ...af }, D = { ...df };
  let pl = plat, ca = 0, cd = 0;
  const order = ["cv", "cr", "bb"];
  const hit = (F, dmg, isDef) => {
    if (isDef) while (pl > 0 && dmg >= PLAT_PW) { pl--; dmg -= PLAT_PW; }
    for (const k of order) while (F[k] > 0 && dmg >= CLS[k].pw) { F[k]--; dmg -= CLS[k].pw; }
    return dmg;
  };
  for (let r = 0; r < 60 && count(A) && (count(D) || pl > 0); r++) {
    const da = power(A) * 0.3 * kA * rnd(0.8, 1.2) + ca, dd = (power(D) + pl * PLAT_PW) * 0.3 * kD * rnd(0.8, 1.2) + cd;
    cd = hit(A, dd, false); ca = hit(D, da, true);
  }
  const win = count(A) > 0 && !count(D);
  if (!win && !count(D) && !count(A)) D.cv = 1;   // 서로 전멸이면 수비가 한 척 남긴다
  return { win, af: A, df: D };
}

// ── 적 지휘: 인접한 곳 중 이길 만한 곳을 치고, 후방 함대는 전선으로 보낸다 ──
function dist(s, from, pred) {
  const seen = new Set([from]); let cur = [from];
  for (let d = 0; cur.length; d++) { const nx = []; for (const p of cur) { if (pred(p)) return d; for (const n of neighbors(p)) if (!seen.has(n)) { seen.add(n); nx.push(n); } } cur = nx; }
  return 99;
}
function aiOrders(s) {
  const D = DIFF[s.diff], out = [], P = s.planets, incoming = {};
  const VAL = { capital: 6, yard: 4, mine: 3, fort: 3 };
  for (let i = 0; i < 7; i++) {
    if (P[i].owner !== 1) continue;
    const f = { ...P[i].g }; if (!count(f)) continue;
    const nb = neighbors(i);
    const threat = Math.max(0, ...nb.filter((n) => P[n].owner === 0).map((n) => power(P[n].g)));
    const keepPw = i === HOME[1] ? Math.max(4, threat * 0.6) : threat * 0.25;
    // 남길 함선: 싼 것부터 keepPw 만큼
    const keep = fleet(); let kp = 0;
    for (const k of ["cv", "cr", "bb"]) while (kp < keepPw && keep[k] < f[k]) { keep[k]++; kp += CLS[k].pw; }
    const send = fleet(f.cv - keep.cv, f.cr - keep.cr, f.bb - keep.bb), sp = power(send);
    if (sp <= 0) continue;
    let best = null, bs = 0;
    for (const n of nb) {
      if (P[n].owner === 1) continue;
      const need = (power(P[n].g) + platforms(n) * PLAT_PW) * D.margin + 1 - (incoming[n] || 0);
      if (sp < need) continue;
      const sc = VAL[PLANETS[n].trait] + (P[n].owner === 0 ? 2 : 0) + (n === HOME[0] ? 6 : 0) + Math.random();
      if (sc > bs) { bs = sc; best = n; }
    }
    if (best !== null) { out.push({ side: 1, from: i, to: best, f: send }); incoming[best] = (incoming[best] || 0) + sp; continue; }
    // 칠 곳이 없으면: 전선이 아닌 곳의 함대는 우리 행성 쪽으로 한 칸
    const here = dist(s, i, (p) => P[p].owner !== 1);
    if (here > 1 || (here === 1 && !nb.some((n) => P[n].owner === 0))) {
      const d0 = dist(s, i, (p) => P[p].owner === 0);
      const to = nb.filter((n) => P[n].owner === 1).sort((a, b) => dist(s, a, (p) => P[p].owner === 0) - dist(s, b, (p) => P[p].owner === 0))[0];
      if (to !== undefined && dist(s, to, (p) => P[p].owner === 0) < d0) out.push({ side: 1, from: i, to, f: send });
    }
  }
  return out;
}

const NAME = (i) => PLANETS[i].name;
function take(s, p, side, f) { s.planets[p].owner = side; s.planets[p].g = { ...f }; }

// ── 턴 종료: 출발 → 도착 대기열. 이어서 step() ──
export function endTurn(s) {
  if (s.over || s.battle || s.queue.length) return;
  s.log = [];
  const moves = [...s.orders.map((o) => ({ side: 0, ...o })), ...aiOrders(s)];
  s.orders = [];
  for (const m of moves) { const g = s.planets[m.from].g; for (const k of KEYS) { m.f[k] = Math.min(m.f[k], g[k]); g[k] -= m.f[k]; } }
  s.queue = moves.filter((m) => count(m.f));
  step(s);
}
// 도착을 하나씩 처리한다. 내가 낀 전투를 만나면 s.battle 에 올리고 멈춘다 (resolve 뒤 다시 부른다)
export function step(s) {
  while (!s.battle && s.queue.length) {
    const m = s.queue.shift(), P = s.planets[m.to];
    if (P.owner === m.side) { addFleet(P.g, m.f); continue; }
    if (!count(P.g) && !platforms(m.to)) { take(s, m.to, m.side, m.f); s.log.push(`${m.side ? "적이" : "우리가"} ${NAME(m.to)} 점령`); continue; }
    const b = { p: m.to, atk: m.side, def: P.owner, af: m.f, df: { ...P.g }, plat: platforms(m.to), from: m.from };
    if (m.side === 0 || P.owner === 0) { s.battle = b; break; }
    const r = autoResolve(b.af, b.df, b.plat);
    applyBattle(s, b, r, false);
  }
  if (!s.battle && !s.queue.length) finishTurn(s);
  store(s);
}
function applyBattle(s, b, r, mine) {
  const lostA = count(b.af) - count(r.af), lostD = count(b.df) - count(r.df);
  if (r.win) take(s, b.p, b.atk, r.af); else s.planets[b.p].g = { ...r.df };
  if (mine) { s.stats.battles++; s.stats.sunk += b.atk === 0 ? lostD : lostA; s.stats.lost += b.atk === 0 ? lostA : lostD; }
  const who = b.atk === 0 ? "우리가" : "적이";
  s.log.push(r.win ? `${who} ${NAME(b.p)} 점령` : b.atk === 0 ? `${NAME(b.p)} 공격 실패` : b.def === 0 ? `${NAME(b.p)} 방어 성공` : `적의 ${NAME(b.p)} 공격 실패`);
  if (s.planets[HOME[0]].owner !== 0) s.over = "lose";
}
// 내가 낀 전투 결과 반영. r = { win(공격 쪽 승리), af, df } — 자동 전투면 r 을 비운다
export function resolve(s, r) {
  const b = s.battle; if (!b) return null;
  const hard = s.diff === "hard" ? 1.1 : s.diff === "easy" ? 0.85 : 1;
  const out = r || autoResolve(b.af, b.df, b.plat, b.atk === 1 ? hard : 1, b.def === 1 ? hard : 1);
  s.battle = null;
  applyBattle(s, b, out, true);
  const res = { ...b, win: out.win, ra: out.af, rd: out.df };
  s.last = res;
  if (s.over) { s.queue = []; store(s); } else step(s);
  return res;
}
function finishTurn(s) {
  const D = DIFF[s.diff];
  if (owned(s, 0) === 7) s.over = "win";
  if (s.planets[HOME[0]].owner !== 0) s.over = "lose";
  if (s.over) return;
  s.turn++;
  const enemyAlive = s.planets[HOME[1]].owner === 1;
  s.planets.forEach((P, i) => {
    if (P.owner === 2 || (P.owner === 1 && (!enemyAlive || (D.skip && s.turn % D.skip === 0)))) return;
    if (count(P.g) >= CAP) return;
    const t = PLANETS[i].trait, g = P.g;
    if (t === "capital") { g.cr++; if (s.turn % 3 === 0) g.bb++; if (P.owner === 1 && s.turn % 3 === 1) g.cv += D.extra; }
    else if (t === "yard") { g.cr++; g.cv++; }
    else if (t === "mine") g.cv += 2;
    else g.cv++;
  });
}
// 행성의 한 턴 생산 (화면 표시용)
export const PROD = { capital: "순양함 1 · 3턴마다 전함", yard: "순양함 1 · 초계함 1", mine: "초계함 2", fort: "초계함 1" };
