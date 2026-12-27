// 점령전 지도: 행성의 지역을 하나씩 빼앗으며 요새까지 올라간다. 함대가 지역에 닿으면 그 지역 맵에서 드론으로 싸운다 (화면 없음. fleetwarmap.js 의 SiegeView 가 그리고 fleetwarui.js 가 부른다)
//  B = { p 행성, N 자리들, E 길들, U 함대들, t, me 내 함대, ev 그림에 알릴 일, nt 한 줄 알림, over }
//  자리 n = { i, k: base 본진 | rg 지역 | fort 요새(끝 지역), r 지역 번호, rk 지역 종류, map 지역 맵, d 본진에서 몇 칸, x, z, own 0 우리 · 1 적, hp, m, cp 점령 진행, nm }
//  함대 u = { id, sd, nm, n 병력, m, dr 훈련도 0~100, ki 기력 0~100, st 능력치, h 바라보는 각, to 갈 자리, path, tg 노리는 함대, tk 전법, cm 지휘관 }
//  훈련도가 바닥나면 대열이 무너져 뒤로 달아난다. 기력은 싸우고 거점을 쥘수록 차고, 전법을 쓰면 줄어든다
import { heroById, CREW, edgeOf } from "./fleetform.js";
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), PI = Math.PI;
const rnd = (o) => { o.seed = (o.seed + 0x6d2b79f5) | 0; let t = Math.imul(o.seed ^ (o.seed >>> 15), o.seed | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const sk = (v) => 1 + (v - 5) * 0.045, D2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), EDG = { 1: 1.15, 0: 1, [-1]: 0.87 };
export const RX = 9.6, RZ = 7.2;   // 전장 지도의 반너비 (행성 자료의 half 가 여기에 맞는다)
export const DUR = 420, COST = 60, SFL = [1, 1.35, 1.75];
// ── 전법 ── 지휘관마다 하나. 기력 60 을 쓴다
export const TAC = {
  charge: { n: "돌격", d: "앞의 적에게 달려들어 크게 때린다", T: 6 }, volley: { n: "일제 포격", d: "가장 가까운 적에게 모든 포를 쏜다", T: 1.5 }, guard: { n: "방어진", d: "10초 동안 받는 피해가 절반이 된다", T: 10 },
  swarm: { n: "전투기 출격", d: "둘레의 적을 한꺼번에 공격한다", T: 5 }, raid: { n: "기습", d: "8초 동안 어디서 쳐도 뒤에서 친 것과 같다", T: 8 }, jam: { n: "교란", d: "둘레의 적이 9초 동안 약해진다", T: 9 },
};
const FTAC = { wolf: "charge", rock: "guard", pole: "volley", hawk: "volley", hive: "swarm", fog: "raid" }, FCM = { wolf: "doyun", rock: "baek", pole: "harin", hawk: "baek", hive: "bau", fog: "harin" }, HTAC = { gradon: "guard", bella: "volley", varga: "charge", eunha: "jam" };
// ── 계략 ── 한 판에 한 번씩
export const PLOT = { ast: { n: "소행성 낙하", d: "고른 곳에 떨어뜨린다", aim: 1 }, jam: { n: "통신 교란", d: "적 전체가 14초 동안 움직이지 못한다" }, fake: { n: "가짜 함대", d: "고른 곳으로 적을 끌어낸다", aim: 1 } };
// ── 대결 ── 공격 > 기습 > 방어 > 공격
export const DUEL = { atk: "공격", def: "방어", amb: "기습" }, DB = { atk: "amb", amb: "def", def: "atk" };
const HINT = { atk: ["적 기함이 정면으로 속도를 올린다", "적 포탑이 모두 이쪽을 향했다"], def: ["적 기함이 속도를 줄이고 옆을 보인다", "적 호위함이 기함 앞으로 모인다"], amb: ["적 기함이 조용히 옆으로 빠진다", "적이 엔진 불빛을 줄였다"] };

// s = { p, lv, seed, pl 행성 자료(maps/planets.js), got: [이미 얻은 지역], a: [우리 함대], e: [적 함대], g 요새 병력, core 본거지, nat 상대 나라 이름 } · 함대 { id, nm, fl, st, n, m, form, own }
export function makeSiege(s) {
  const B = { p: s.p, lv: s.lv, seed: s.seed | 0, s, t: 0, N: [], E: [], U: [], ev: [], nt: [], me: null, over: null, plot: { ast: 1, jam: 1, fake: 1 }, jamT: 0, fake: null, ast: [], duel: null, dq: null, dn: 0, K: 1 + 0.05 * Math.min(s.lv - 1, 14), aiT: 0 }, PL = s.pl, K = B.K, SX = RX / PL.half, SZ = RZ / PL.half, got = s.got || [];
  B.N.push({ i: 0, k: "base", x: PL.base[0] * SX, z: PL.base[1] * SZ, own: 0, hp: 1, m: 1, nm: "우리 진영", adj: [], cd: 0, ht: -99, d: 0 });
  PL.R.forEach((q, j) => { const i = j + 1, last = i === PL.R.length, m = last ? 4.4 + s.g * 0.46 : 2.7 * K, own = got.includes(j) ? 0 : 1; B.N.push({ i, r: j, k: last ? "fort" : "rg", rk: q.k, x: q.at[0] * SX, z: q.at[1] * SZ, own, hp: own ? m : m * 0.6, m, nm: q.nm, map: q.map || "", adj: [], cd: 0, ht: -99, d: 9 }); for (const k of q.need.length ? q.need : [-1]) B.E.push([k + 1, i]); });
  for (const [a, b] of B.E) { B.N[a].adj.push(b); B.N[b].adj.push(a); } for (let k = 0; k < 8; k++) for (const n of B.N) for (const j of n.adj) n.d = Math.min(n.d, B.N[j].d + 1); B.fort = B.N.length - 1; const N = B.N, used = {}, b0 = N[0], f0 = N[b0.adj[0]], fl = D2(b0, f0), fx = (f0.x - b0.x) / fl, fz = (f0.z - b0.z) / fl, toB = (n) => { const d = D2(n, b0); return [(b0.x - n.x) / d, (b0.z - n.z) / d]; };
  const mk = (sd, q, x, z, o = {}) => { const u = { id: B.U.length, src: q.id ?? -1, own: q.own, sd, nm: q.nm, st: q.st, n: q.n, m: q.m, form: q.form || "str", r: q.r || "main", sh: q.sh || 6, x, z, h: sd ? Math.atan2(-fx, -fz) : Math.atan2(fx, fz), dr: 0, dm: 0, ki: 20, at: 0, to: -1, path: [], fo: -1, tg: -1, tk: "charge", bf: "", bT: 0, wk: 0, brk: 0, ht: -99, out: 0, cm: null, sp: 0, ...o }; u.dm = clamp(46 + u.st.t * 5, 50, 100); u.dr = u.dm; B.U.push(u); return u; };
  s.a.forEach((q, j) => { const w = FCM[q.fl], id = q.fl ? (used[w] ? CREW.find((k) => !used[k]) : w) : ""; if (id) used[id] = 1; const u = mk(0, q, b0.x + (j ? -fx * 0.2 + fz * (j % 2 ? 1.1 : -1.1) : fx * 0.9), b0.z + (j ? -fz * 0.2 - fx * (j % 2 ? 1.1 : -1.1) : fz * 0.9), { tk: FTAC[q.fl] || (q.r === "wall" ? "guard" : q.r === "gun" ? "volley" : q.r === "fast" ? "raid" : "charge"), cm: id ? heroById(id) : null, at: 0, auto: j ? 1 + ((j - 1) % 2) : 0 }); if (!j) B.me = u; });
  // 지키는 쪽: 요새 병력을 나눠 관문과 요새 앞에 세우고, 가까이 있던 함대는 앞쪽 거점으로 나온다
  const held = N.filter((n) => n.k === "rg" && n.own).sort((a, b) => b.d - a.d), post = [B.fort, ...held.map((n) => n.i)], ng = clamp(Math.round(s.g / 3.4), 2, 4), EH = ["gradon", "bella", "varga", "eunha"], h0 = Math.abs(s.seed) % 4, gm = clamp(s.g / ng * 1.15, 3.2, 8.5), up = Math.min(s.lv - 1, 14), est = { a: 5 + up * 0.62, d: 5.5 + up * 0.62, s: 4, t: 4.5 + up * 0.2 }, G = [];
  for (let j = 0; j < ng; j++) G.push({ nm: j ? `수비 ${["", "제2", "제3", "제4"][j]}전대` : s.core ? "본거지 근위대" : "요새 수비대", st: est, n: gm * (j ? 1 : 1.25), m: gm * (j ? 1 : 1.25), own: s.eo, form: j ? "def" : "str", sh: 5 });
  G.forEach((q, j) => { const n = N[post[j % post.length]], h = !j && s.eo === -1 ? EH[h0] : ""; const [tx, tz] = toB(n), w = n.k === "fort" ? 2.1 : 1.1, v = j >= post.length ? 1.3 : 0.3; mk(1, q, n.x + tx * w - tz * v, n.z + tz * w + tx * v, { at: n.i, home: n.i, cm: h ? heroById(h) : { n: s.nat ? s.nat + " 사령관" : "", id: "" }, tk: HTAC[h] || "guard" }); });
  s.e.forEach((q, j) => { const L2 = held.slice().reverse(), n = L2.length ? L2[(j + 1) % L2.length] : N[B.fort], [tx, tz] = toB(n), h = s.eo === -1 ? EH[(h0 + 1 + j) % 4] : ""; q.st = { ...q.st, a: q.st.a + up * 0.45, d: q.st.d + up * 0.45 }; mk(1, q, n.x + tx * 0.9 + tz * 1.2, n.z + tz * 0.9 - tx * 1.2, { at: n.i, home: n.i, hunt: 1, cm: h ? heroById(h) : null, tk: HTAC[h] || "charge" }); });
  note(B, `${s.core ? "본거지" : "요새"}를 ${Math.floor(DUR / 60)}분 안에 함락하라`, 0); return B;
}
const EV = (B, e) => { if (B.ev.length < 80) B.ev.push(e); }, note = (B, t, sd = 0) => { if (B.nt.length < 5) B.nt.push({ t, sd }); };
export const live = (B, sd) => B.U.filter((u) => !u.out && (sd === undefined || u.sd === sd));
// 지나갈 수 있는 자리만 거쳐 가는 길 (적이 쥔 관문 · 포대 · 요새는 막혀 있어 그 앞에서 부숴야 한다. 끝자리는 막혀 있어도 된다)
const shut = (n, sd) => n.own !== sd && n.hp > 0 && n.k !== "pt";
export function pathTo(B, u, to) {
  const N = B.N, D = N.map(() => 1e9), P = N.map(() => -1), Q = new Set(); const s = u.at; D[s] = D2(u, N[s]); Q.add(s); for (const j of N[s].adj) if (!shut(N[j], u.sd) && D2(u, N[j]) + 0.01 < D2(N[s], N[j])) { D[j] = D2(u, N[j]); Q.add(j); }
  while (Q.size) { let i = -1; for (const q of Q) if (i < 0 || D[q] < D[i]) i = q; Q.delete(i); if (i !== s && shut(N[i], u.sd)) continue; for (const j of N[i].adj) { const d = D[i] + D2(N[i], N[j]); if (d < D[j] - 1e-6) { D[j] = d; P[j] = i; Q.add(j); } } }
  if (D[to] > 1e8) return null; const L = []; for (let k = to; k >= 0; k = P[k]) L.unshift(k); if (L.length > 1 && L[0] === s && D2(u, N[L[1]]) < D2(N[s], N[L[1]])) L.shift(); return L;
}
export const canGo = (B, to) => !!(B.me && !B.me.out && !(B.me.brk > 0) && pathTo(B, B.me, to));
export function go(B, u, to, tg = -1) { const L = pathTo(B, u, to); if (!L) return false; u.to = to; u.path = L; u.tg = tg; return true; }
export function chase(B, u, e) { return go(B, u, nearN(B, e), e.id); }
const nearN = (B, u) => B.N.reduce((b, n) => (D2(n, u) < D2(b, u) ? n : b)).i;
const spd = (u) => (0.3 + 0.055 * u.st.s) * (u.r === "fast" ? 1.25 : 1) * (u.brk > 0 ? 1.5 : u.bf === "charge" ? 2.1 : 1) * (u.wk > 0 ? 0.6 : 1);

export function step(B, dt) {
  if (B.over || B.duel) return; B.t += dt; if (B.jamT > 0) B.jamT -= dt; if (B.fake && (B.fake.T -= dt) <= 0) B.fake = null;
  for (const a of B.ast) if ((a.t -= dt) <= 0) { a.done = 1; for (const u of live(B)) { const d = D2(u, a); if (d < 2.3) { hurt(B, u, u.m * (u.sd ? 0.34 : 0.15) * (1 - d / 4), 20, null); } } for (const n of B.N) if (n.own && shut(n, 0) && D2(n, a) < 2.3) hitN(B, n, n.m * 0.4, 0); EV(B, { t: "ast", x: a.x, z: a.z }); } B.ast = B.ast.filter((a) => !a.done);
  const held = [0, 0]; for (const n of B.N) if (n.k === "rg") held[n.own]++;
  if ((B.aiT -= dt) <= 0) { B.aiT = 0.9; for (const u of live(B)) if (u !== B.me && !(u.brk > 0)) think(B, u); }
  for (const u of live(B)) {
    if (u.bT > 0 && (u.bT -= dt) <= 0) u.bf = ""; if (u.wk > 0) u.wk -= dt; u.ki = Math.min(100, u.ki + dt * (1 + 0.45 * held[u.sd]) * (u.sd ? 0.75 : 1)); const calm = B.t - u.ht > 4;
    if (calm) u.dr = Math.min(u.dm, u.dr + dt * 2.4); { const n = B.N[nearN(B, u)]; if (n.own === u.sd && D2(n, u) < 1.7 && calm && n.hp > 0) { u.n = Math.min(u.m, u.n + u.m * dt * (n.rk === "city" ? 0.02 : 0.011)); u.dr = Math.min(u.dm, u.dr + dt * 3); u.ki = Math.min(100, u.ki + dt * 1.5); } }
    if (u.brk > 0 && (u.brk -= dt) <= 0) { u.dr = u.dm * 0.55; u.path = []; u.to = -1; if (u === B.me) note(B, "내 함대가 다시 대열을 갖췄다", 1); }
    move(B, u, dt); fight(B, u, dt);
  }
  for (const u of live(B)) for (const v of live(B)) if (u.id < v.id) { const d = D2(u, v), R = u.sd === v.sd ? 1.4 : 0.9; if (d < R) { const k = (R - d) * 0.5 * Math.min(1, dt * 4), x = d > 0.01 ? (u.x - v.x) / d : (u.id % 2 ? 1 : -1), z = d > 0.01 ? (u.z - v.z) / d : 0.5; u.x += x * k; u.z += z * k; v.x -= x * k; v.z -= z * k; } }
  for (const n of B.N) nodeStep(B, n, dt);
  // 지휘관끼리 마주쳤다
  const m = B.me; if (!B.dq && m && !m.out && m.cm && !(m.brk > 0)) { const e = live(B, 1).find((u) => u.cm && u.cm.n && !u.dd && !(u.brk > 0) && D2(u, m) < 2.3); if (e) { B.dq = { e: e.id, T: 9 }; EV(B, { t: "dq", e: e.id }); } } else if (B.dq) { const e = B.U[B.dq.e]; if ((B.dq.T -= dt) <= 0 || e.out || m.out || e.brk > 0 || m.brk > 0) { e.dd = B.dq.T <= 0 ? 1 : e.dd; B.dq = null; } }
  if (B.N[B.fort].hp <= 0) B.over = { win: true, why: "fort" }; else if (!m || m.out && !live(B, 0).length) B.over = { win: false, why: "dead" }; else if (m.out) B.over = { win: false, why: "me" }; else if (B.N[0].own) B.over = { win: false, why: "base" }; else if (B.t >= DUR) B.over = { win: false, why: "time" };
}
function move(B, u, dt) {
  const N = B.N, f = foeOf(B, u); u.sp = 0; let tx, tz, stop = 0.12;
  if (u.sd && B.jamT > 0 && !(u.brk > 0)) return; const T = u.tg >= 0 && B.U[u.tg]; if (T && (T.out || T.brk > 0 && D2(T, u) > 4)) { u.tg = -1; }
  if (T && !T.out && D2(T, u) < 3.4) { tx = T.x; tz = T.z; stop = 1.25; }
  else if (u.path.length) { const n = N[u.path[0]]; tx = n.x; tz = n.z; if (shut(n, u.sd)) stop = n.k === "fort" ? 2.25 : 1.45; else if (u.path.length === 1) stop = 0.35; if (Math.hypot(tx - u.x, tz - u.z) <= stop + 0.05) { if (stop > 1) { face(u, tx, tz, dt); return; } u.at = n.i; u.path.shift(); return; } }
  else { if (T) go(B, u, nearN(B, T), u.tg); if (f) face(u, f.x, f.z, dt); return; }
  if (f && D2(f, u) < 1.5 && !(u.brk > 0) && !(T === f) && u !== B.me && u.bf !== "charge") { face(u, f.x, f.z, dt); return; }   // 앞에 적이 붙으면 먼저 싸운다
  const d = Math.hypot(tx - u.x, tz - u.z); if (d <= stop) { face(u, tx, tz, dt); return; } let blk = 0; for (const e of live(B, 1 - u.sd)) { const q = D2(e, u); if (q < 1.15 && ((e.x - u.x) * (tx - u.x) + (e.z - u.z) * (tz - u.z)) / (q * d) > 0.45) { blk = 1; break; } } if (blk && !(u.brk > 0)) { const e = f || T; if (e) face(u, e.x, e.z, dt); return; }   // 적 함대를 뚫고 지나갈 수는 없다
  const s = Math.min(d - stop, spd(u) * dt); u.x += (tx - u.x) / d * s; u.z += (tz - u.z) / d * s; u.sp = s / dt; if (!f || u === B.me && D2(f, u) > 1.7 || u.brk > 0) face(u, tx, tz, dt); else face(u, f.x, f.z, dt); if (u.path.length) { const n = N[u.path[0]]; if (D2(u, n) < D2(u, N[u.at])) u.at = shut(n, u.sd) ? u.at : n.i; }
}
const face = (u, x, z, dt) => { const a = wrap(Math.atan2(x - u.x, z - u.z) - u.h), k = (0.55 + 0.1 * u.st.s) * dt; u.h = wrap(u.h + clamp(a, -k, k)); };
const RNG = 2.5; const foeOf = (B, u) => { const p = u.tg >= 0 && B.U[u.tg]; if (p && !p.out && D2(p, u) < RNG) return p; let b = null, bd = RNG; for (const e of live(B, 1 - u.sd)) { const d = D2(e, u); if (d < bd) { bd = d; b = e; } } return b; };
export const sideOf = (e, u) => { const a = Math.abs(wrap(Math.atan2(u.x - e.x, u.z - e.z) - e.h)); return a < 1.05 ? 0 : a < 2.2 ? 1 : 2; };
const KF = 0.031;
const pow = (B, u) => KF * u.n * sk(u.st.a) * (0.55 + 0.45 * u.dr / 100) * (u.wk > 0 ? 0.6 : 1) * (u.bf === "charge" ? 1.9 : u.bf === "swarm" ? 1.3 : 1) * (u.sd ? 0.94 + 0.012 * B.lv : 1.08);
function fight(B, u, dt) {
  if (u.brk > 0) { u.fo = -1; return; } if (u.sd && B.jamT > 0 && !foeOf(B, u)) return; const e = foeOf(B, u); u.fo = e ? e.id : -1; const p = pow(B, u) * dt; u.nt = -1;
  if (e) { const q = u.bf === "raid" ? 2 : sideOf(e, u); u.fs = q; hurt(B, e, p * SFL[q] * EDG[edgeOf(u.form, e.form)], 0, u, q); u.ki = Math.min(100, u.ki + dt * 1.6); if (u.bf === "swarm") for (const g of live(B, 1 - u.sd)) if (g !== e && D2(g, u) < 3.4) hurt(B, g, p * 0.75, 0, u, 0); }
  for (const n of B.N) if (shut(n, u.sd) && D2(n, u) < (n.k === "fort" ? 2.7 : 1.9) && (!e || u.to === n.i)) { if (u === B.me ? u.to === n.i : u.sd || n.hp > n.m * 0.45) hitN(B, n, p * (e ? 0.5 : 1.15) * (u === B.me ? 1.45 : 0.6), u.sd);   /* 동맹은 거들기만 하고 마지막은 내 함대가 끝낸다. 내 함대는 가라고 한 지역만 친다 */  u.nt = n.i; if (!e) u.ki = Math.min(100, u.ki + dt * 0.8); break; }
}
function hitN(B, n, d, sd) { if (n.hp <= 0) return; n.hp -= d; n.ht = B.t; if (n.hp > 0) return; n.hp = 0; EV(B, { t: "fall", i: n.i }); if (n.k === "fort") return; own(B, n, sd); n.hp = n.m * 0.5; }
function own(B, n, sd) { n.own = sd; n.cp = 0; EV(B, { t: "cap", i: n.i, own: sd }); note(B, sd ? `${n.nm}${jo(n.nm)} 빼앗겼다` : `${n.nm} 점령${n.rk === "city" ? " · 여기서 병력을 빨리 채울 수 있다" : " · 길이 열렸다"}`, sd ? -1 : 1); }
const jo = (s) => { const c = s.charCodeAt(s.length - 1) - 0xac00; return c % 28 ? "을" : "를"; };
function hurt(B, u, d, dr, by, q = 0) {
  if (u.out) return; d *= (u.bf === "guard" ? 0.5 : 1) * (u.brk > 0 ? 0.8 : 1) / (sk(u.st.d) * (u.r === "wall" ? 1.2 : 1)); { const n = B.N[u.at]; if (n.own === u.sd && D2(n, u) < 1.7) d *= u.sd ? 0.86 : 0.9; } u.n -= d; u.ht = B.t;
  u.dr -= d / u.m * 105 * (q ? 1.25 : 1) * (u.bf === "guard" ? 0.7 : 1) + (dr || 0);
  if (u.n <= u.m * 0.07) { u.out = 1; u.n = 0; EV(B, { t: "die", u: u.id, sd: u.sd }); note(B, u === B.me ? "내 함대가 무너졌다" : `${u.nm} ${u.sd ? "격파" : "후퇴"}`, u.sd ? 1 : -1); if (by) { by.dr = Math.min(by.dm, by.dr + 15); by.ki = Math.min(100, by.ki + 20); } return; }
  if (u.dr <= 0 && !(u.brk > 0)) rout(B, u);
}
function rout(B, u) { u.dr = 0; u.brk = 8; u.bf = ""; u.bT = 0; const L = B.N.filter((n) => n.own === u.sd && D2(n, u) > 1.2).sort((a, b) => D2(a, u) - (u.sd ? a.d : -a.d) * 2 - D2(b, u) + (u.sd ? b.d : -b.d) * 2), n = L[0] || B.N[u.sd ? B.fort : 0]; go(B, u, n.i); EV(B, { t: "rout", u: u.id }); note(B, u === B.me ? "훈련도가 바닥났다 · 뒤로 물러난다" : `${u.nm}의 대열이 무너졌다`, u.sd ? 1 : -1); }
function nodeStep(B, n, dt) {
  if (n.hp < n.m && B.t - n.ht > 12) n.hp = Math.min(n.m, n.hp + n.m * 0.012 * dt);
  if (n.k === "base" || n.hp <= 0 || n.own && B.jamT > 0) return; const R = n.rk === "gun" ? 3.3 : n.k === "fort" ? 3 : 2.5; let b = null, bd = R; for (const u of live(B, 1 - n.own)) { const d = D2(u, n); if (d < bd) { bd = d; b = u; } }
  if ((n.cd -= dt) <= 0) { if (b) { n.cd = 1.7; hurt(B, b, (n.rk === "gun" ? 0.18 : n.k === "fort" ? 0.28 : 0.1) * B.K, 1.2, null); EV(B, { t: "gun", i: n.i, u: b.id }); } else n.cd = 0.2; }
}
// ── 스스로 움직이는 함대 ──
function think(B, u) {
  const F = live(B, 1 - u.sd).filter((e) => !(e.brk > 0)), near = F.slice().sort((a, b) => D2(a, u) - D2(b, u))[0], N = B.N;
  if (u.ki >= COST + (u.sd ? 8 : 0) && !u.bf && near && D2(near, u) < (u.tk === "volley" ? 3 : 2) && !(u.sd && B.jamT > 0)) tactic(B, u);
  if (u.sd && B.jamT > 0) return;
  if (u.sd && B.fake && D2(u, B.fake) < 7 && u.home !== B.fort) { go(B, u, B.fake.i); return; }
  if (u.n < u.m * 0.35 && B.t - u.ht > 1.5) { const s = N.filter((n) => n.own === u.sd).sort((a, b) => D2(a, u) - D2(b, u))[0]; if (s && !(near && D2(near, u) < 2)) { go(B, u, s.i); return; } }
  if (near && D2(near, u) < 2.6) { u.tg = near.id; return; } u.tg = -1;
  if (u.sd) {   // 지키는 함대는 제자리 둘레만, 나온 함대는 빼앗긴 곳을 되찾거나 내 쪽으로 온다
    const h = N[u.home]; if (near && D2(near, h) < (u.hunt ? 4.6 : 3)) { chase(B, u, near); return; }
    if (u.hunt) { const l = N.filter((n) => n.own === 0 && n.k !== "base" && !F.some((e) => D2(e, n) < 2)).sort((a, b) => D2(a, u) - D2(b, u))[0]; if (l && D2(l, u) < 6) { go(B, u, l.i); return; } if (B.t > 100 && near) { chase(B, u, near); return; } }
    if (D2(u, h) > (h.k === "fort" ? 2.6 : 1.2) && u.to !== h.i) go(B, u, h.i); return;
  }
  const m = B.me; if (u.path.length && u.to >= 0 && N[u.to].own) return; const T = N.filter((n) => n.own && n.i !== B.fort && pathTo(B, u, n.i)).sort((a, b) => D2(a, u.auto === 1 ? m : u) + (m.to === a.i ? (u.auto === 1 ? -4 : 2) : 0) - D2(b, u.auto === 1 ? m : u) - (m.to === b.i ? (u.auto === 1 ? -4 : 2) : 0)), t = m.to === B.fort || !T.length ? N[B.fort] : T[0]; if (!go(B, u, t.i) && T[0]) go(B, u, T[0].i);
}
// ── 지역 점령전 ── 내 함대가 적 지역 앞에 닿으면 그 지역 맵에서 드론으로 싸울 수 있다. near: 가까이 있어 도우러 올 함대
export function regionAt(B) { const m = B.me; if (B.over || !m || m.out || m.brk > 0) return null; return B.N.find((n) => n.k !== "base" && shut(n, 0) && m.to === n.i && D2(n, m) < (n.k === "fort" ? 2.7 : 1.75)) || null; }
// 지금 갈 수 있는 적 지역 (우리 땅과 맞닿은 곳)
export const fronts = (B) => B.N.filter((n) => n.k !== "base" && shut(n, 0) && n.adj.some((j) => !B.N[j].own)).sort((a, b) => a.d - b.d || a.i - b.i);
export const nearBy = (B, n, sd) => live(B, sd).filter((u) => u !== B.me && !(u.brk > 0) && D2(u, n) < 4.4);
// 어떤 작전으로 들어가나. 요새는 정면 돌파뿐이고, 암살에 한 번 실패한 지역은 경계가 심해 다시 노릴 수 없다
export const OPS = {
  front: { n: "정면 돌파", d: "함대와 함께 진지 셋을 부수고 대장을 잡는다", g: "이기면 병력 8% 회복" },
  sup: { n: "보급 끊기", d: "본대가 오기 전에 흩어진 시설 다섯을 부순다", g: "이기면 이웃 지역이 약해진다" },
  hunt: { n: "지휘관 암살", d: "혼자 숨어들어 대장만 잡고 빠져나온다", g: "이기면 가까운 적 함대 셋이 흩어진다" },
};
export const opsOf = (n) => (n.k === "fort" ? ["front"] : n.wary ? ["front", "sup"] : ["front", "sup", "hunt"]);
// 지역 맵에서 돌아왔다: ra 남은 병력의 몫. 이기면 지역을 얻고 둘레의 적은 흩어진다. 물러나면 뒤로 빠져 대열을 다시 갖춘다
export function regionDone(B, i, win, ra, op = "front") {
  const n = B.N[i], m = B.me; if (!n || !m || B.over) return; m.n = m.m * clamp(ra, 0.1, 1); m.tg = -1;
  if (!win && op === "hunt") { n.wary = 1; m.path = []; m.to = -1; m.sp = 0; note(B, `${n.nm}의 경계가 심해졌다`, -1); return; }   /* 함대는 싸우지 않았으니 그대로다 */
  if (!win) { n.hp = Math.max(n.m * 0.2, n.hp * 0.8); n.ht = B.t; rout(B, m); return; }
  if (op === "front") m.n = Math.min(m.m, m.n + m.m * 0.08); if (op === "sup") for (const j of n.adj) if (B.N[j].own && B.N[j].k !== "base") { B.N[j].weak = 1; B.N[j].hp *= 0.75; } if (op === "hunt") for (const u of live(B, 1).sort((a, b) => D2(a, n) - D2(b, n)).slice(0, 3)) { u.dr = Math.max(0, u.dr - 30); if (!(u.brk > 0)) rout(B, u); }
  for (const u of live(B, 1)) if (D2(u, n) < 3.4) { u.n *= 0.72; if (!(u.brk > 0)) rout(B, u); } m.dr = m.dm; m.ki = Math.min(100, m.ki + 30); m.path = []; EV(B, { t: "fall", i }); if (n.k === "fort") { n.hp = 0; B.over = { win: true, why: "fort" }; return; }
  own(B, n, 0); n.hp = n.m * 0.7; if (n.rk === "city") for (const u of live(B, 0)) u.n = Math.min(u.m, u.n + u.m * 0.1);
}
export const taken = (B) => B.N.filter((n) => n.r !== undefined && !n.own).map((n) => n.r);
// ── 전법 · 계략 ──
export function tactic(B, u) {
  if (u.out || u.brk > 0 || u.ki < COST || u.bf || B.over) return false; const T = TAC[u.tk], e = live(B, 1 - u.sd).sort((a, b) => D2(a, u) - D2(b, u))[0]; if ((u.tk === "volley" || u.tk === "charge") && !(e && D2(e, u) < 4)) return false;
  u.ki -= COST; u.bf = u.tk; u.bT = T.T; if (u.tk === "charge") { u.tg = e.id; e.dr -= 12; } else if (u.tk === "volley") hurt(B, e, 0.115 * u.n * sk(u.st.a) * SFL[sideOf(e, u)], 14, u); else if (u.tk === "jam") for (const g of live(B, 1 - u.sd)) { if (D2(g, u) < 3.6) g.wk = 9; } else if (u.tk === "guard") for (const g of live(B, u.sd)) if (D2(g, u) < 2.5) g.dr = Math.min(g.dm, g.dr + 15);
  EV(B, { t: "tac", u: u.id, k: u.tk, e: e ? e.id : -1 }); return true;
}
export function plot(B, k, x, z) {
  if (!B.plot[k] || B.over) return false; if (k === "ast") B.ast.push({ x, z, t: 2.4, T: 2.4 }); else if (k === "jam") B.jamT = 14; else { const n = B.N.filter((q) => q.k !== "fort").sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0]; B.fake = { x: n.x, z: n.z, i: n.i, T: 16 }; B.aiT = 0; }
  B.plot[k] = 0; EV(B, { t: "plot", k, x, z }); note(B, k === "ast" ? "소행성이 떨어진다" : k === "jam" ? "적의 통신이 끊겼다" : "적이 가짜 함대를 쫓는다", 1); return true;
}
// ── 일대일 대결 ── 먼저 두 번 이기면 끝. 낌새(hint)는 네 번에 세 번쯤 맞는다
export function duelStart(B) { if (!B.dq) return false; const e = B.U[B.dq.e]; e.dd = 1; B.dq = null; B.duel = { e: e.id, r: 0, w: [0, 0], L: [], end: 0 }; duelNext(B); return true; }
function duelNext(B) { const D = B.duel, K = ["atk", "def", "amb"], w = { charge: [5, 1, 3], guard: [2, 5, 2], volley: [4, 3, 2], jam: [2, 2, 5] }[B.U[D.e].tk] || [1, 1, 1]; let r = rnd(B) * (w[0] + w[1] + w[2]), i = 0; while ((r -= w[i]) > 0 && i < 2) i++; D.foe = K[i]; const s = rnd(B) < 0.75 ? D.foe : K[(rnd(B) * 3) | 0]; D.hint = HINT[s][(rnd(B) * 2) | 0]; D.r++; }
export function duelPick(B, k) {
  const D = B.duel; if (!D || D.end) return null; const f = D.foe, r = k === f ? 0 : DB[k] === f ? 1 : -1; if (r > 0) D.w[0]++; else if (r < 0) D.w[1]++; D.L.push([k, f, r]); if (D.w[0] >= 2 || D.w[1] >= 2 || D.r >= 6) D.end = D.w[0] > D.w[1] ? 1 : D.w[0] < D.w[1] ? -1 : 2; else duelNext(B); return { k, f, r };
}
export function duelEnd(B) {
  const D = B.duel; if (!D) return; B.duel = null; const e = B.U[D.e], m = B.me; EV(B, { t: "duel", u: D.end > 0 && D.end < 2 ? e.id : m.id, r: D.end });
  if (D.end === 1) { m.dr = Math.min(m.dm, m.dr + 25); m.ki = Math.min(100, m.ki + 30); hurt(B, e, e.m * 0.12, 55, m); note(B, "대결에서 이겼다 · 적의 훈련도가 크게 떨어졌다", 1); } else if (D.end === -1) { hurt(B, m, m.m * 0.08, 32, e); note(B, "대결에서 졌다 · 우리 훈련도가 떨어졌다", -1); } else note(B, "승부를 내지 못했다", 0);
}
// ── 시험용 자동 지휘 ──
export function bot(B, sk2 = 1) {
  const u = B.me; if (B.duel) { const h = Object.keys(HINT).find((k) => HINT[k].includes(B.duel.hint)), w = Object.keys(DB).find((k) => DB[k] === h); duelPick(B, sk2 > 1 ? w : ["atk", "def", "amb"][(rnd(B) * 3) | 0]); if (B.duel.end) duelEnd(B); return; } if (!u || u.out || B.over) return; if (B.dq && sk2 > 1) { duelStart(B); return; } if (u.brk > 0) return;
  const F = live(B, 1), e = F.slice().sort((a, b) => D2(a, u) - D2(b, u))[0]; if (u.ki >= COST && e && D2(e, u) < 2.2) tactic(B, u);
  if (sk2 > 1) { const g = F.find((q) => F.filter((r) => D2(r, q) < 2).length > 1); if (B.plot.ast && g) plot(B, "ast", g.x, g.z); if (B.plot.jam && B.t > 60 && e && D2(e, u) < 2.5) plot(B, "jam"); }
  if (u.n < u.m * 0.45 && sk2 > 1 && B.t - u.ht > 2) { const s = B.N.filter((n) => !n.own).sort((a, b) => D2(a, u) - D2(b, u))[0]; if (s) { go(B, u, s.i); return; } } if (u.n < u.m * 0.75 && sk2 > 1 && B.t - u.ht > 3 && B.t < 300 && B.N[nearN(B, u)].rk === "city" && !B.N[nearN(B, u)].own) return;
  if (e && D2(e, u) < 2.4) { u.tg = e.id; return; } const T = B.N.filter((n) => n.own && canGo(B, n.i)).sort((a, b) => D2(a, u) + (a.i === B.fort ? -2 : 0) - D2(b, u) - (b.i === B.fort ? -2 : 0))[0]; if (T && (u.to !== T.i || !u.path.length)) go(B, u, T.i);
}
// 끝난 뒤 병력 비율: { 우리 함대 번호: 남은 몫 }
export const remain = (B) => Object.fromEntries(B.U.filter((u) => u.src >= 0).map((u) => [u.src, u.out ? 0 : clamp(u.n / u.m, 0, 1)]));
