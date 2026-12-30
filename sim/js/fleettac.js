// 턴제 함대전 — 전투판의 규칙과 적의 판단 (화면 없음. fleettacview.js 가 그리고 fleetwarui.js 가 부른다)
//  함대 하나가 지휘함과 전대 넷으로 나뉘어 육각 칸 위에서 번갈아 움직인다. 전대는 지휘함 가까이 있으면 강해지고, 지휘함이 무너지면 그 함대는 모두 물러난다
//  T = { W, H, tr 칸마다 지형, U 전대들, G 함대들, turn, side 지금 차례 0 우리 · 1 적, op 목표, max 마지막 턴, over }
//  전대 u = { id, g 함대 번호, sd, k 함급, n 병력 0~10, c 칸, a, d, mv, r [가까이, 멀리], mvd 움직였다, act 공격했다, gd 방어 태세 }
//  함대 G = { sd, fid 전쟁 지도의 함대 번호, own, nm, cm 지휘관, sk 필살기, cd 남은 턴, auto 스스로 움직인다, out 물러났다 }
import { heroById } from "./fleetform.js";
import { PLANETS } from "./maps/planets.js";
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const rnd = (T) => { T.seed = (T.seed + 0x6d2b79f5) | 0; let t = Math.imul(T.seed ^ (T.seed >>> 15), T.seed | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
export const W = 24, H = 15, MAXN = 10, AURA = 2;
const FAR = 1.07;   // 넓은 판에서는 적이 띄엄띄엄 닿으니 그만큼 세게
const OF = 3;   // 양 끝에서 이만큼 안쪽에서 시작한다 (뒤로 돌아갈 자리)
// 함급: 전함 > 순양함 > 구축함 > 전함. 항모는 멀리서만 친다
export const KIND = {
  flag: { n: "지휘함", a: 8, d: 9, mv: 5, r: [1, 2], ds: "쓰러지면 끝. 두 칸 안 전대 공격 +15%" },
  bat: { n: "전함", a: 9, d: 8, mv: 4, r: [1, 2], ds: "순양함에 강함" },
  cru: { n: "순양함", a: 8.5, d: 7, mv: 5, r: [1, 1], ds: "구축함에 강함" },
  des: { n: "구축함", a: 8, d: 5.5, mv: 7, r: [1, 1], ds: "전함에 강함" },
  car: { n: "항모", a: 8, d: 4.5, mv: 4, r: [2, 3], ds: "멀리서 공격. 붙으면 약함" },
  sta: { n: "요새", a: 8.5, d: 10, mv: 0, r: [1, 2], ds: "부수면 승리" },
  dep: { n: "기지", a: 5, d: 8, mv: 0, r: [1, 1], ds: "부수면 승리" },
  tur: { n: "포탑", a: 8, d: 5.5, mv: 0, r: [1, 3], ds: "세 칸까지 포격" },
  tra: { n: "수송함", a: 2.5, d: 10, mv: 1, r: [1, 1], ds: "오른쪽 끝으로 도망감" },
  col: { n: "정거장", a: 4, d: 10, mv: 0, r: [1, 2], ds: "부서지면 패배" },
};
// 습격으로 얻는 장비: 그 전쟁이 끝날 때까지 내 함대에 붙는다
export const PART = {
  gun: { n: "대구경 주포", d: "공격 +10%" }, arm: { n: "이중 장갑", d: "방어 +10%" }, eng: { n: "도약 엔진", d: "이동 +1" },
  sco: { n: "정밀 조준기", d: "전함·지휘함 사거리 +1" }, com: { n: "지휘 컴퓨터", d: "지휘력 2 더 갖고 시작" }, rep: { n: "수리 드론", d: "지휘함 근처 턴마다 +2" }, shd: { n: "보호막 발생기", d: "첫 적 차례 피해 절반" },
};
export const BEAT = { bat: "cru", cru: "des", des: "bat" };
export const edge = (a, b) => (BEAT[a.k] === b.k ? 1 : BEAT[b.k] === a.k ? -1 : 0);
// 지형: c 드는 이동력 · d 막는 피해 · far 멀리서 쏠 수 없다 · no 못 지나간다
export const TERR = [
  { n: "우주", c: 1, d: 0, ds: "" },
  { n: "소행성 지대", c: 2, d: 0.28, ds: "피해 −28%, 이동 느림" },
  { n: "성운", c: 1, d: 0.1, far: 1, ds: "멀리서 못 맞힘" },
  { n: "큰 바위", c: 99, d: 0, no: 1, ds: "못 지나감" },
  { n: "블랙홀", c: 99, d: 0, no: 1, ds: "적을 밀어 넣으면 피해 5" },
  { n: "떠도는 기뢰", c: 99, d: 0, no: 1, ds: "쏘면 터져서 옆 칸까지 피해 3" },
];
// 행성의 땅에서는 이름만 바뀐다
const PIT = ["용암 구덩이", "용암 구덩이", "깊은 바다", "협곡", "소용돌이", "소용돌이", "얼음 틈"], PTN = ["평지", "언덕", "짙은 안개", "산", "", "연료 탱크"];
export const terN = (T, k) => (!T.gr ? TERR[k].n : k === 4 ? PIT[T.gr.p] : PTN[k]);
// 땅 높이(0~1 로 고른 값) — 판의 칸과 화면의 땅이 같은 함수를 쓴다. 판의 한 칸은 약 48m
export const GU = 28;
export const cellXZ = (i) => { const c = i % W, r = (i / W) | 0; return [(c + (r & 1) * 0.5 - (W - 0.5) / 2) * Math.sqrt(3), (r - (H - 1) / 2) * 1.5]; };
export function groundH(gr, x, z) { const P = PLANETS[gr.p], L = P.half * 0.97, X = clamp(gr.at[0] + x * GU, -L, L), Z = clamp(gr.at[1] + z * GU, -L, L); return P.h(X, Z); }
// 거점: 멈춰 서면 우리 것이 된다
export const SPOT = { rep: { n: "수리소", d: "선 전대 턴마다 +2" }, gun: { n: "포대", d: "세 칸 안 적에게 턴마다 2" }, com: { n: "통신소", d: "지휘력 +1" } };
const SPK = { tank: ["rep", "gun", "com"], gun: ["gun", "com", "gun"], city: ["rep", "com", "rep"], mine: ["com", "rep", "gun"], ship: ["gun", "rep", "com"], fort: ["gun", "com", "gun"] };
// 대형: 쐐기 > 초승달 > 방패벽 > 쐐기. 턴마다 한 번 바꿀 수 있다
export const FORMS = { wedge: { n: "쐐기", d: "공격 +10%", b: "moon" }, moon: { n: "초승달", d: "협공 +25%", b: "wall" }, wall: { n: "방패벽", d: "피해 −10%, 옆·뒤 덜 아픔", b: "wedge" } };
export const triF = (a, b) => (!a || !b ? 0 : FORMS[a].b === b ? 1 : FORMS[b].b === a ? -1 : 0);
export function setForm(T, g, k) { if (!FORMS[k] || g.fmd || g.fm === k || g.post) return false; g.fm = k; g.fmd = 1; return true; }
// 지휘력: 턴마다 하나, 적을 격파하면 하나 더. 다섯까지
export const CPM = 5, CMD = { fix: { n: "긴급 수리", c: 1, d: "전대 하나 +3" }, push: { n: "밀쳐내기", c: 2, d: "가까운 적을 두 칸 민다" }, again: { n: "한 번 더", c: 2, d: "움직인 전대가 다시 움직인다" }, ult: { n: "", c: 4, d: "" } };
// 필살기: 내 함대는 지휘력 4, 나머지 함대는 CD 턴마다
export const CD = 4;
export const SKILL = {
  charge: { n: "돌격", d: "이번 턴 공격 +30%" }, volley: { n: "일제 포격", d: "다섯 칸 안 범위 포격", aim: 1 },
  guard: { n: "방어진", d: "다음 적 차례 피해 절반" }, swarm: { n: "전투기 출격", d: "네 칸 안 모든 적 공격" },
  raid: { n: "기습", d: "이번 턴 이동 +1, 반격 없음" }, jam: { n: "교란", d: "다음 적 차례 적 공격 −40%" },
};
const FTAC = { wolf: "charge", rock: "guard", pole: "volley", hawk: "volley", hive: "swarm", fog: "raid" }, FCM = { wolf: "doyun", rock: "baek", pole: "harin", hawk: "baek", hive: "bau", fog: "harin" }, HTAC = { gradon: "guard", bella: "volley", varga: "charge", eunha: "jam" }, EH = ["gradon", "bella", "varga", "eunha"], RTAC = { wall: "guard", gun: "volley", fast: "raid", air: "swarm" };
// 목표
export const GOAL = {
  front: { n: "정면 승부", d: "적 지휘함 격침", t: 16 },
  hold: { n: "버티기", d: "7턴 버티기", g: "적 절반, 우리 회복", t: 7 },
  out: { n: "포위 탈출", d: "지휘함을 왼쪽 끝으로", g: "기지로 복귀", t: 12 },
  base: { n: "거점 습격", d: "적 기지 파괴", t: 16 },
  cut: { n: "보급로 차단", d: "수송함 2척 격침", t: 12 },
  save: { n: "구원", d: "정거장 8턴 지키기", t: 8 },
  siege: { n: "점령전", d: "적 요새 파괴", t: 20 },
};

// ── 육각 칸 ── 한 줄 건너 반 칸씩 밀린 판
export const cr = (i) => [i % W, (i / W) | 0];
const ax = (i) => { const [c, r] = cr(i); return [c - ((r - (r & 1)) >> 1), r]; };
export const dist = (a, b) => { const [q, r] = ax(a), [s, t] = ax(b), x = q - s, z = r - t; return Math.max(Math.abs(x), Math.abs(z), Math.abs(x + z)); };
const ADJ = Array.from({ length: W * H }, (_, i) => { const [c, r] = cr(i), o = r & 1, L = [[c + 1, r], [c - 1, r], [c + o, r - 1], [c + o - 1, r - 1], [c + o, r + 1], [c + o - 1, r + 1]]; return L.filter(([x, y]) => x >= 0 && x < W && y >= 0 && y < H).map(([x, y]) => y * W + x); });
export const adj = (i) => ADJ[i];
export const ang = (a, b) => { const p = cellXZ(a), q = cellXZ(b); return Math.atan2(q[1] - p[1], q[0] - p[0]); };
const dA = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
// 어디를 맞나: 0 앞 · 1 옆 · 2 뒤. 요새나 포탑은 앞뒤가 없다
export const sideOf = (u, e, c = u.c) => { if (!KIND[e.k].mv || e.k === "tra" || e.h === undefined) return 0; const a = dA(e.h, ang(e.c, c)); return a > 2.5 ? 2 : a > 1.62 ? 1 : 0; };
const faceNear = (T, u) => { let b = null, d = 99; for (const e of T.U) if (e.n > 0 && e.sd !== u.sd) { const q = dist(e.c, u.c); if (q < d) { d = q; b = e; } } if (b) u.h = ang(u.c, b.c); };
export const at = (T, c) => T.U.find((u) => u.n > 0 && u.c === c) || null;
export const live = (T, sd) => T.U.filter((u) => u.n > 0 && (sd === undefined || u.sd === sd));
export const EXIT = Array.from({ length: H }, (_, r) => r * W);

// ── 판 만들기 ──
//  s = { seed, lv 전쟁 단계, op 목표, sd 우리가 어디서 덮쳤나 0 정면 1 옆 2 뒤, amb 1 우리가 매복 · -1 적이 매복, by 0 우리가 걸었다 · 1 적이 걸었다, p 가까운 행성, a: [우리 함대], e: [적 함대] }
//  함대 = { id, nm, own, fl, r, st { a, d, s, t }, n, m, bst 공격 배율, k 강함 배율, cm }
const sk = (v) => 1 + (v - 5) * 0.04;
const MR = (H - 1) >> 1, TPL = ["flag", "bat", "cru", "des", "car"], XTRA = ["cru", "des", "bat"];
export function makeTac(s) {
  const T = { W, H, s, seed: s.seed | 0, tr: new Array(W * H).fill(0), U: [], G: [], sp: [], cp: 1, turn: 1, side: s.by ? 1 : 0, op: GOAL[s.op] ? s.op : "front", max: 0, over: null, n: 0, log: [] }; T.max = GOAL[T.op].t;
  // 지형: 두 함대가 서는 자리는 비워 두고 가운데에 뭉쳐 놓는다
  T.gr = s.gr || null; const mid = [], put = (k, n, sz) => { for (let j = 0; j < n; j++) { let c = mid[(rnd(T) * mid.length) | 0]; for (let q = 0; q < sz; q++) { if (T.tr[c] === 0) T.tr[c] = k; const L = ADJ[c].filter((i) => mid.includes(i)); if (!L.length) break; c = L[(rnd(T) * L.length) | 0]; } } };
  for (let i = 0; i < W * H; i++) { const c = i % W; if (c > OF + 2 && c < W - OF - 3) mid.push(i); } const TR = s.ter || [3, 2, 2];
  if (T.gr) {   // 행성의 땅: 높은 곳은 산과 언덕, 낮은 곳은 구덩이
    const h = T.tr.map((_, i) => groundH(T.gr, ...cellXZ(i))), S = h.slice().sort((a, b) => a - b), q = (k) => S[Math.min(S.length - 1, (k * S.length) | 0)]; T.gr = { ...T.gr, lo: q(0.02), a: q(0.72), b: q(0.88), hi: S[S.length - 1] }; const flat = T.gr.hi - T.gr.lo < 6;
    if (flat) { put(1, 6, 3); put(3, 3, 2); } else { for (const i of mid) if (h[i] >= T.gr.b) T.tr[i] = 3; else if (h[i] >= T.gr.a) T.tr[i] = 1; } put(2, 4, 3); const L = mid.filter((i) => T.tr[i] === 0).sort((a, b) => h[a] - h[b]).slice(0, 26); for (let j = 0; j < 6 && L.length; j++) T.tr[L.splice((rnd(T) * L.length) | 0, 1)[0]] = 4; put(5, T.gr.k === "mine" ? 11 : 7, 1);
  } else { put(1, TR[0] * 2 + 2, 3); put(2, TR[1] * 2 + 1, 3); put(3, TR[2] * 2 + 1, 1); put(4, 3, 1); put(5, 7, 1); }
  if (T.gr) SPK[T.gr.k || "tank"].forEach((k, j) => { const c = near(T, [[9, 3], [11, 7], [14, 11]][j].reduce((x, y) => x + y * W) + ((rnd(T) * 2) | 0)); T.tr[c] = 0; T.sp.push({ c, k, sd: j === 2 ? 1 : -1 }); });
  if (!open(T)) for (let i = 0; i < T.tr.length; i++) if (T.tr[i] === 3) T.tr[i] = 1;
  if (!open(T)) for (let i = 0; i < T.tr.length; i++) if (T.tr[i] > 2) T.tr[i] = 0;
  s.a.forEach((f, j) => group(T, 0, f, j, j ? ["bat", "cru", "des"].slice(0, 2) : TPL));
  s.e.forEach((f, j) => { const x = s.x !== undefined ? s.x : s.lv >= 15 ? 3 : s.lv >= 10 ? 2 : s.lv >= 5 ? 1 : 0; group(T, 1, f, j, f.tp || (j ? ["cru", "des"] : [...TPL, ...XTRA.slice(0, x)])); });
  posts(T, s); perks(T, s);
  // 덮친 쪽의 덕: 옆이나 뒤에서 치거나 매복에 걸리면 처음부터 배를 잃고 시작한다
  const cut = s.amb > 0 ? 0.25 : s.sd === 2 ? 0.2 : s.sd === 1 ? 0.1 : 0, vic = s.amb < 0 ? 0 : 1, k = s.amb < 0 ? 0.12 : cut; if (k) for (const u of T.U) if (u.sd === vic) u.n = Math.max(1, Math.round(u.n * (1 - k))); T.cut = [vic, k];
  if (T.op === "out") { const to = (u, c, r) => { u.c = -1; u.c = near(T, clamp(r, 0, H - 1) * W + c); }, L = T.U.filter((u) => !u.sd); for (const u of L) { const [c, r] = cr(u.c); to(u, c + 5, r); } let j = 0; for (const u of T.U) if (u.sd && !u.ld && (u.k === "des" || u.k === "cru") && j < 3) to(u, 2, [4, 11, 8][j++]); }   /* 포위: 적 몇이 탈출구 앞을 막고 있다 */
  for (const u of T.U) u.h = u.sd ? Math.PI : 0; T.G.forEach((g, i) => { if (!g.post) g.fm = i ? ["wedge", "wall", "moon"][(rnd(T) * 3) | 0] : "wedge"; }); if (T.pt.has("com")) T.cp += 2;
  begin(T); return T;
}
const no = (T, c) => TERR[T.tr[c]].no;
function open(T) { const S = new Set([MR * W]), Q = [MR * W]; while (Q.length) for (const j of ADJ[Q.pop()]) if (!S.has(j) && !no(T, j)) { S.add(j); Q.push(j); } return T.tr.every((k, i) => TERR[k].no || S.has(i)); }
// 싸우기 전 자리 잡기: 왼쪽 일곱 줄 안에서 옮기거나 서로 바꾼다
export const depOk = (T, c) => c >= 0 && c % W < OF + 4 && !no(T, c) && !(at(T, c) && at(T, c).g !== 0);
export function place(T, u, c) { if (u.g !== 0 || !depOk(T, c) || c === u.c) return false; const o = at(T, c); if (o) o.c = u.c; u.c = c; return true; }
// 자리 [앞으로 몇 칸, 가운데 줄에서 몇 칸]
const POS = { flag: [1, 0], bat: [3, -1], cru: [3, 1], des: [3, 3], car: [1, -2] }, PX = [[2, -3], [1, 2], [1, -1]], P2 = [[[1, 3], [0, 2]], [[1, -3], [0, -3]]], P3 = [[[1, -3], [0, -3]], [[1, 3], [0, 3]]];
function group(T, sd, f, j, tpl) {
  const cm = f.cm !== undefined ? f.cm : f.fl ? FCM[f.fl] : f.own === -1 ? EH[Math.abs(T.seed + j) % 4] : "", h = cm ? heroById(cm) : null, g = T.G.length, k = (f.k || 1) * (sd ? FAR : 1), ms = clamp(Math.floor((f.st.s - 4) / 3), 0, 2);
  T.G.push({ sd, fid: f.id, own: f.own, nm: f.nm, fl: f.fl || "", cm: h, sk: f.sk || FTAC[f.fl] || HTAC[cm] || RTAC[f.r] || "charge", cd: 1, auto: !sd && j ? 1 : 0, out: 0, m: 0, buff: "", nf: tpl.includes("flag") ? 0 : 1 });   // nf 지휘함 없이 온 전대
  tpl.forEach((kk, i) => {
    const K = KIND[kk], [f0, r0] = j ? (j > 1 ? P3 : P2)[sd ? 1 : 0][i] || [0, 3] : i < 5 ? POS[kk] : PX[i - 5], r = clamp(MR + (sd ? -r0 : r0) + (j > 1 ? Math.sign(r0) : 0), 0, H - 1), c = sd ? W - 1 - OF - f0 : OF + f0; let t = r * W + c; if (at(T, t) || no(T, t)) t = near(T, t);
    const u = { id: T.U.length, g, sd, k: kk, n: clamp(Math.round(MAXN * f.n / f.m), 2, MAXN), c: t, a: K.a * sk(f.st.a) * k * (f.bst || 1), d: K.d * sk(f.st.d) * k, mv: K.mv + ms, r: K.r, mvd: 0, act: 0, gd: 0, ld: kk === "flag" }; if (u.ld && f.boss) { u.bs = f.boss - 1; u.b0 = f.boss; u.a *= 1.06; u.d *= 1.08; u.r = [1, 3]; T.G[g].boss = 1; } T.U.push(u); T.G[g].m += u.n;
  });
}
// 스테이지에만 있는 것: 요새와 포탑, 기지, 수송함, 지켜야 할 정거장. key 를 어떻게 하느냐로 승부가 난다
function posts(T, s) {
  const own = s.e[0] ? s.e[0].own : -1, n = s.tn || 0, TP = [[16, 4], [16, 10], [15, 7], [17, 6], [17, 9]].slice(0, n).map(([c, r]) => ["tur", c, r]);
  const add = (sd, nm, L, ow, K) => { const g = T.G.length; T.G.push({ sd, fid: -20 - g, own: ow, nm, fl: "", cm: null, sk: "guard", cd: 99, auto: sd ? 0 : 1, out: 0, m: 0, buff: "", nf: 1, post: 1 }); for (const [k, c, r, key] of L) { const Q = KIND[k]; let t = r * W + c; if (no(T, t)) T.tr[t] = 0; if (at(T, t)) { const o = at(T, t); o.c = -1; o.c = near(T, t === c + r * W ? t + (sd ? -1 : 1) : t); } T.tr[t] = 0; T.U.push({ id: T.U.length, g, sd, k, n: MAXN, c: t, a: Q.a * K, d: Q.d * K, mv: Q.mv, r: Q.r, mvd: 0, act: 0, gd: 0, ld: false, key: key ? 1 : 0 }); T.G[g].m += MAXN; } }, K = s.pk || 1;
  if (T.op === "siege") for (const u of T.U) if (u.bs !== undefined) u.key = 1;   /* 요새를 지키는 보스도 무너뜨려야 한다 */
  if (T.op === "siege") add(1, s.pn || "요새 수비대", [["sta", W - 1 - OF, MR, 1], ...TP], own, K); else if (T.op === "base") add(1, "기지 수비대", [["dep", W - 2 - OF, MR, 1], ...TP], own, K);
  else if (T.op === "cut") add(1, "수송 선단", [["tra", 13, 3, 1], ["tra", 14, 7, 1], ["tra", 13, 11, 1]], own, K); else if (T.op === "save") add(0, s.sn || "아군 정거장", [["col", OF + 2, MR, 1]], s.so || 1, 1);
}
// 습격으로 얻은 장비를 내 함대에 붙이고, 올 지원을 적어 둔다
function perks(T, s) {
  const P = (T.pt = new Set(s.pt || [])), g = T.G[0]; for (const u of T.U) if (u.g === 0) { if (P.has("gun")) u.a *= 1.1; if (P.has("arm")) u.d *= 1.1; if (P.has("eng")) u.mv++; if (P.has("sco") && (u.k === "bat" || u.k === "flag")) u.r = [u.r[0], u.r[1] + 1]; }
  T.rn = (s.rein || []).map((r) => ({ ...r, r: Math.round(r.r * (H - 1) / 6) }));
}
// 지원 함대 { at 몇째 턴, sd, r 줄, f 함대, tp 전대들 }: 그 턴이 열릴 때 워프해 온다. 한 턴 전에 알려진다
export const comes = (T) => (T.rn || []).filter((r) => !r.in && r.at === T.turn + 1);
function warpIn(T) {
  for (const r of T.rn || []) if (!r.in && r.at <= T.turn) { r.in = 1; const n0 = T.U.length, j = T.G.filter((g) => g.sd === r.sd && !g.post).length; group(T, r.sd, r.f, Math.max(1, Math.min(2, j)), r.tp || ["cru", "des"]); const L = T.U.slice(n0); for (const u of L) u.c = -1; L.forEach((u, i) => { u.c = near(T, clamp(r.r + i, 0, H - 1) * W + (r.sd ? W - 1 : 0)); }); T.wp.push({ sd: r.sd, L: L.map((u) => u.id), nm: r.f.nm, boss: r.f.boss ? 1 : 0 }); }
}
function near(T, t) { const S = new Set([t]), Q = [t]; while (Q.length) { const i = Q.shift(); if (!at(T, i) && !no(T, i)) return i; for (const j of ADJ[i]) if (!S.has(j)) { S.add(j); Q.push(j); } } return t; }

// ── 움직임 ── 적 옆에 서면 거기서 멈춘다
export function reach(T, u, mv = u.mv + (T.G[u.g].buff === "raid" ? 1 : 0)) {
  const R = { [u.c]: { t: 0, b: -1 } }, Q = [u.c], E = new Set(live(T, 1 - u.sd).map((e) => e.c)), F = new Set(live(T, u.sd).filter((q) => q !== u).map((q) => q.c)), hot = (c) => ADJ[c].some((j) => E.has(j));
  while (Q.length) { let b = 0; for (let k = 1; k < Q.length; k++) if (R[Q[k]].t < R[Q[b]].t) b = k; const i = Q.splice(b, 1)[0]; if (i !== u.c && hot(i)) continue; for (const j of ADJ[i]) { if (E.has(j) || TERR[T.tr[j]].no) continue; const t = R[i].t + TERR[T.tr[j]].c; if (t <= mv && (!R[j] || t < R[j].t)) { R[j] = { t, b: i }; if (!Q.includes(j)) Q.push(j); } } }
  for (const c in R) if (F.has(+c)) R[c].x = 1; return R;   // x: 지나갈 수는 있어도 멈출 수 없다 (우리 배가 있다)
}
export const pathOf = (R, c) => { const P = []; for (let k = c; R[k] && k >= 0; k = R[k].b) P.unshift(k); return P; };
export function move(T, u, c) { const R = reach(T, u); if (u.mvd || u.act || !R[c] || R[c].x || c === u.c) return null; const P = pathOf(R, c); u.c0 = u.c; u.h0 = u.h; u.c = c; u.mvd = 1; if (P.length > 1) u.h = ang(P[P.length - 2], c); land(T, u); if (T.op === "out" && u === T.U[0]) check(T); return P; }
export function undo(T, u) { if (!u.mvd || u.act || u.c0 === undefined) return false; u.c = u.c0; u.h = u.h0; u.mvd = 0; if (u.cap) { u.cap[0].sd = u.cap[1]; u.cap = null; } return true; }
function land(T, u) { u.cap = null; const s = T.sp.find((q) => q.c === u.c); if (s && s.sd !== u.sd && u.k !== "tra") { u.cap = [s, s.sd]; s.sd = u.sd; } }

// ── 공격 ──
export const canHit = (T, u, e, c = u.c) => { const d = dist(c, e.c); return d >= u.r[0] && d <= u.r[1] && !(d > 1 && TERR[T.tr[e.c]].far); };
export const inAura = (T, u, c = u.c) => T.U.some((q) => q.ld && q.g === u.g && q.n > 0 && (q === u || dist(q.c, c) <= AURA));
const mob = (T, u, e, c) => live(T, u.sd).filter((q) => q !== u && q.c !== c && dist(q.c, e.c) === 1).length;   // 협공: 같은 편이 둘러쌀수록 세다
export const guards = (T, e) => Math.min(3, live(T, e.sd).filter((q) => q !== e && q.g === e.g && dist(q.c, e.c) <= AURA).length);   // 호위: 지휘함은 가까이 있는 전대가 많을수록 덜 다친다
const buff = (T, sd, k) => T.G.some((g) => g.sd === sd && !g.out && g.buff === k);
export function power(T, u, e, c = u.c, ce = e.c, n = u.n, ctr = 0) {
  const ed = edge(u, e); let v = 2.8 * (u.a / e.d) * (0.35 + 0.65 * n / MAXN) * (ed > 0 ? 1.35 : ed < 0 ? 0.74 : 1) * (inAura(T, u, c) ? 1.15 : 1) / (inAura(T, e, ce) ? 1.15 : 1) * (1 - TERR[T.tr[ce]].d) / (e.gd ? 1.25 : 1);
  const fu = T.G[u.g].fm, fe = T.G[e.g].fm, tr = triF(fu, fe); v *= tr > 0 ? 1.1 : tr < 0 ? 0.92 : 1; if (fe === "wall") v *= 0.9;
  if (ctr) v *= 0.8; else { const sd = sideOf(u, e, c), w = fe === "wall"; v *= 1 + (fu === "moon" ? 0.25 : 0.15) * Math.min(2, mob(T, u, e, c)); v *= sd > 1 ? (w ? 1.3 : 1.5) : sd ? (w ? 1.12 : 1.25) : 1; if (fu === "wedge") v *= 1.1; if (T.tr[c] === 2) v *= 1.25; } if (T.G[u.g].buff === "charge") v *= 1.3; if (buff(T, e.sd, "guard")) v *= 0.5; if (buff(T, e.sd, "jam")) v *= 0.6; if (e.ld) v *= 1 - 0.13 * guards(T, e); return v;
}
// 때리면 어떻게 되는지 미리 본다 { d 주는 피해, c 받는 피해, kill, mob, ed, aura }
export function forecast(T, u, e, c = u.c) {
  const d = Math.min(e.n, Math.max(1, Math.round(power(T, u, e, c)))), left = e.n - d, D = dist(c, e.c), can = left > 0 && D >= e.r[0] && D <= e.r[1] && !(D > 1 && TERR[T.tr[c]].far) && T.G[u.g].buff !== "raid" && sideOf(u, e, c) < 2;   /* 뒤를 치면 되쏘지 못한다 */
  return { sd: sideOf(u, e, c), fog: T.tr[c] === 2, tri: triF(T.G[u.g].fm, T.G[e.g].fm), mk: T.G[u.g].fm === "moon" ? 25 : 15, d, c: can ? Math.min(u.n, Math.max(1, Math.round(power(T, e, u, e.c, c, left, 1)))) : 0, kill: left <= 0, mob: Math.min(2, mob(T, u, e, c)), ed: edge(u, e), aura: inAura(T, u, c), ea: inAura(T, e), far: D > 1 };
}
export function attack(T, u, e) {
  if (u.act || !canHit(T, u, e)) return null; const f = forecast(T, u, e), R = { t: "atk", u: u.id, e: e.id, un: u.n, en: e.n, ...f, dead: [], out: [] }; e.n -= f.d; u.n -= f.c; u.act = u.mvd = 1; u.gd = 0; u.h = ang(u.c, e.c); if (e.n <= 0) down(T, e, R); if (u.n <= 0) down(T, u, R); check(T); return R;
}
function down(T, u, R) { if (u.bs > 0) { u.bs--; u.n = MAXN; u.a *= 1.12; T.G[u.g].cd = 0; R.ph = u.id; return; }   /* 보스는 쓰러질 때마다 다시 일어나 더 세진다 */ u.n = 0; if (u.sd) T.cp = Math.min(CPM, T.cp + 1); R.dead.push(u.id); if (!u.ld) return; const G = T.G[u.g]; G.out = 1; for (const q of T.U) if (q.g === u.g && q.n > 0) { q.gone = q.n; q.n = 0; R.out.push(q.id); } }
// 공격하지 않고 턴을 마치면 방어 태세
export function wait(T, u) { u.act = u.mvd = 1; u.gd = 1; faceNear(T, u); }
// 연료 탱크나 기뢰를 쏜다: 그 칸과 옆 칸이 모두 다친다 (우리 배도)
export const blastOk = (T, u, k, c = u.c) => T.tr[k] === 5 && dist(c, k) >= u.r[0] && dist(c, k) <= Math.max(2, u.r[1]);
export const blastL = (T, k) => live(T).filter((q) => dist(q.c, k) === 1);
export function blast(T, u, k) { if (u.act || !blastOk(T, u, k)) return null; const R = { t: "bl", u: u.id, c: k, hit: [], dead: [], out: [] }; T.tr[k] = 0; u.act = u.mvd = 1; u.gd = 0; u.h = ang(u.c, k); for (const q of blastL(T, k)) hurtN(T, q, 3, R); check(T); return R; }
function hurtN(T, q, d, R) { if (q.n <= 0) return; d = Math.min(q.n, d); q.n -= d; R.hit.push([q.id, d]); if (q.n <= 0) down(T, q, R); }
// ── 지휘력으로 내리는 명령 ── x: 겨눈 전대
export const cmdL = (T, k) => (k === "fix" ? live(T, 0).filter((u) => u.g === 0 && u.n < MAXN) : k === "again" ? live(T, 0).filter((u) => u.g === 0 && u.act && !u.ag) : k === "push" ? live(T, 1).filter((e) => KIND[e.k].mv && live(T, 0).some((u) => u.g === 0 && dist(u.c, e.c) <= 2)) : []);
export const cmdOk = (T, k) => T.side === 0 && !T.over && T.cp >= CMD[k].c && (k === "ult" ? skillOk(T, T.G[0]) : cmdL(T, k).length > 0);
export function pushTo(T, e) {   // 가까운 우리 전대의 반대쪽으로 두 칸. 막히면 부딪히고 구덩이면 크게 다친다
  const u = live(T, 0).filter((q) => q.g === 0).sort((a, b) => dist(a.c, e.c) - dist(b.c, e.c))[0], a = ang(u.c, e.c), P = [e.c]; let d = 0; for (let i = 0; i < 2; i++) { const c = P[P.length - 1], n = ADJ[c].slice().sort((x, y) => dA(ang(c, x), a) - dA(ang(c, y), a))[0]; if (dA(ang(c, n), a) > 0.8) { d = 2; break; } if (T.tr[n] === 4) { d = 5; break; } if (no(T, n) || at(T, n)) { d = 2; break; } P.push(n); } return { P, d };
}
export function command(T, k, x) {
  if (!cmdOk(T, k) || !cmdL(T, k).includes(x)) return null; T.cp -= CMD[k].c; const R = { t: "cm", k, u: x.id, hit: [], dead: [], out: [] };
  if (k === "fix") { R.up = Math.min(3, MAXN - x.n); x.n += R.up; } else if (k === "again") { x.act = x.mvd = x.gd = 0; x.ag = 1; delete x.c0; } else { const { P, d } = pushTo(T, x); R.p = P; x.c = P[P.length - 1]; if (d) hurtN(T, x, d, R); } check(T); return R;
}

// ── 필살기 ── e: 겨눌 적 (일제 포격)
export const skillOk = (T, g) => !g.nf && !g.out && (g === T.G[0] ? T.cp >= CMD.ult.c : g.cd <= 0) && !g.buff && T.side === g.sd;
const flagOf = (T, g) => T.U.find((u) => u.ld && T.G[u.g] === g);
export const skillT = (T, g) => { const f = flagOf(T, g), R = g.sk === "volley" ? 5 : 4; return live(T, 1 - g.sd).filter((e) => dist(f.c, e.c) <= R); };
export function skill(T, g, e) {
  if (!skillOk(T, g)) return null; const f = flagOf(T, g), R = { t: "sk", g: T.G.indexOf(g), k: g.sk, hit: [], dead: [], out: [] }, k = f.a / 8, hurt = (q, v) => { const d = Math.min(q.n, Math.max(1, Math.round(v * k * 7.5 / q.d * (buff(T, q.sd, "guard") ? 0.5 : 1)))); q.n -= d; R.hit.push([q.id, d]); if (q.n <= 0) down(T, q, R); };
  if (g.sk === "volley") { if (!e || !skillT(T, g).includes(e)) return null; const L = live(T, 1 - g.sd).filter((q) => q !== e && dist(q.c, e.c) === 1); hurt(e, 3.2); for (const q of L) if (q.n > 0) hurt(q, 1.8); }
  else if (g.sk === "swarm") { const L = skillT(T, g); if (!L.length) return null; for (const q of L) if (q.n > 0) hurt(q, 1.9); } else g.buff = g.sk;
  if (g === T.G[0]) T.cp -= CMD.ult.c; else g.cd = g.boss ? 2 : CD; check(T); return R;
}

// ── 차례 ──
function begin(T) {   // 이 편의 차례가 열린다: 지휘함 옆의 전대는 배를 조금 고친다
  T.heal = []; T.shot = []; if (T.side === 0 && T.n) T.cp = Math.min(CPM, T.cp + 1 + T.sp.filter((q) => q.k === "com" && q.sd === 0).length);
  for (const q of T.sp) if (q.sd === T.side && T.n > 1) { const u = at(T, q.c); if (q.k === "rep" && u && u.sd === q.sd && u.n < MAXN) { u.n = Math.min(MAXN, u.n + 2); T.heal.push(u.id); } if (q.k === "gun") { const e = live(T, 1 - q.sd).filter((x) => dist(x.c, q.c) <= 3).sort((a, b) => dist(a.c, q.c) - dist(b.c, q.c) || a.n - b.n)[0]; if (e) { const R = { hit: [], dead: [], out: [] }; hurtN(T, e, 2, R); T.shot.push({ c: q.c, e: e.id, sd: q.sd }); } } }
  for (const g of T.G) if (g.sd === T.side) { g.fmd = 0; if (T.G.indexOf(g) && g.fm && T.n > 1 && rnd(T) < 0.4) { const w = (T.G.find((x) => x.sd !== g.sd && !x.out && x.fm) || {}).fm, k = Object.keys(FORMS).find((x) => FORMS[x].b === w); if (k && k !== g.fm) { g.fm = k; g.fmd = 1; } } }
  for (const g of T.G) if (g.sd === T.side) { g.buff = ""; if (g.cd > 0) g.cd--; } for (const u of live(T, T.side)) { u.mvd = u.act = u.gd = u.ag = 0; u.cap = null; delete u.c0; const rp = u.g === 0 && T.pt.has("rep") ? 2 : 1; if (T.n > 1 && !u.ld && u.n < MAXN && T.U.some((q) => q.ld && q.g === u.g && q.n > 0 && dist(q.c, u.c) <= rp)) { u.n = Math.min(MAXN, u.n + rp); if (!T.heal.includes(u.id)) T.heal.push(u.id); } }
}
export function endPhase(T) {
  if (T.over) return; for (const u of live(T, T.side)) if (!u.act) wait(T, u); T.n++; T.side = 1 - T.side; if (T.side === (T.s.by ? 1 : 0)) { T.turn++; if (T.turn > T.max && !T.over) T.over = T.op === "hold" || T.op === "save" ? { win: true, why: T.op } : { win: false, why: "time", draw: 1 }; } T.wp = []; if (!T.over) { if (T.side === (T.s.by ? 1 : 0)) warpIn(T); begin(T); if (T.side && T.pt.has("shd") && !T.shd) { T.shd = 1; T.G[0].buff = "guard"; } } check(T);
}
function check(T) {
  if (T.over) return; const me = T.U[0]; if (me.n <= 0) T.over = { win: false, why: "flag" }; else if (T.op === "save" && !T.U.some((u) => !u.sd && u.key && u.n > 0)) T.over = { win: false, why: "col", draw: 1 }; else if (T.op === "siege" || T.op === "base") { if (!T.U.some((u) => u.sd && u.key && u.n > 0)) T.over = { win: true, why: T.op }; }
  else if (T.op === "cut") { const K = T.U.filter((u) => u.key), e = K.filter((u) => u.esc).length, k = K.filter((u) => u.n <= 0 && !u.esc).length; if (k >= 2) T.over = { win: true, why: "cut" }; else if (e >= 2) T.over = { win: false, why: "esc", draw: 1 }; }
  else if (!T.U.some((u) => u.sd && u.ld && u.n > 0) && !(T.rn || []).some((r) => r.sd && !r.in && r.f.boss)) T.over = { win: true, why: "win" }; else if (T.op === "out" && T.n > 0 && me.c % W === 0) T.over = { win: true, why: "out" };
}
// 지도로 돌아갈 때 함대마다 남은 몫
export const left = (T) => T.G.map((g, i) => ({ id: g.fid, sd: g.sd, out: g.out, k: T.U.filter((u) => u.g === i).reduce((a, u) => a + u.n, 0) / Math.max(1, g.m) }));

// ── 스스로 움직이는 전대 ── 때려서 얻는 것과 되맞는 것을 견준다. 한 번에 전대 하나씩 움직이고 그 일을 돌려준다
const PRI = { tra: -2, sta: -1, tur: -1, dep: -1, col: -1, car: 0, bat: 1, cru: 2, des: 3, flag: 4 };
export function aiStep(T, sd = T.side, only) {   // only: 이 함대들만 (우리 편의 함께 싸우는 함대)
  if (T.over) return null; const mine = (g) => g.sd === sd && !g.out && (!only || only(g));
  for (const g of T.G) if (mine(g) && skillOk(T, g)) { const f = flagOf(T, g), E = live(T, 1 - sd), nr = E.filter((e) => live(T, sd).some((u) => dist(u.c, e.c) <= u.mv + u.r[1])).length; if (g.sk === "volley") { const L = skillT(T, g).map((e) => ({ e, s: (e.ld ? 2 : 1) + E.filter((q) => dist(q.c, e.c) === 1).length + (e.n <= 3 ? 1 : 0) })).sort((a, b) => b.s - a.s)[0]; if (L && L.s >= 2) return skill(T, g, L.e); } else if (g.sk === "swarm" ? skillT(T, g).length >= 2 : nr >= (g.sk === "guard" || g.sk === "jam" ? 3 : 2)) { const r = skill(T, g); if (r) return r; } }
  if (sd === 0 && mine(T.G[0]) && T.side === 0) { const w = cmdL(T, "fix").sort((a, b) => a.n - b.n)[0]; if (w && w.n <= (T.cp >= 5 ? 8 : 4) && T.cp >= 1) { const r = command(T, "fix", w); if (r) return r; } }
  const SP = (c) => T.sp.some((q) => q.c === c && q.sd !== sd), L = live(T, sd).filter((u) => !u.act && mine(T.G[u.g])).sort((a, b) => PRI[a.k] - PRI[b.k] || a.id - b.id); if (!L.length) return null; const E = live(T, 1 - sd), me0 = T.U[0]; let best = null;
  if (L[0].k === "tra") {   // 수송함은 싸우지 않고 오른쪽 끝으로 도망감
    const u = L[0], R = reach(T, u); let b = null; for (const c in R) if (!R[c].x) { const s = (c % W) * 2 - Math.abs(((c / W) | 0) - MR) * 0.1 - R[c].t * 0.01; if (!b || s > b.s) b = { c: +c, s }; } const P = b && b.c !== u.c ? move(T, u, b.c) : null; wait(T, u); if (u.c % W === W - 1) { u.esc = u.n; u.n = 0; } check(T); return { t: "mv", u: u.id, p: P };
  }
  const threat = (c, u) => E.reduce((s, e) => s + (dist(e.c, c) <= e.mv + e.r[1] ? 0.32 * power(T, e, u, e.c, c) : 0), 0);
  for (const u of L) { const R = u.mvd ? { [u.c]: { t: 0 } } : reach(T, u); for (const c in R) { if (R[c].x) continue; for (const e of E) { if (!canHit(T, u, e, +c)) continue; const f = forecast(T, u, e, +c); let s = f.d * 1.05 + (f.kill ? 4 + (e.ld ? 14 : 0) : 0) + (e.ld ? f.d * 0.7 : 0) - f.c * 0.6 - (f.c >= u.n ? 5 : 0) + TERR[T.tr[c]].d * 2 + (inAura(T, u, +c) ? 0.4 : 0) + (SP(+c) ? 0.9 : 0) - (u.ld ? threat(+c, u) * 1.1 + (f.c >= u.n ? 20 : 0) : 0) - (u.k === "car" && ADJ[c].some((j) => E.some((q) => q.c === j)) ? 1.5 : 0) + rnd(T) * 0.3; if (T.op === "out" && sd && e.ld) s += 1.5; if (e.key) s += f.d * (sd ? 0.45 : 0.9) + (f.kill ? 9 : 0); if (!best || s > best.s) best = { u, c: +c, e, s }; } } }
  if (best && best.s > (best.u.ld ? 1.2 : 0.2)) { const { u, c, e } = best, P = c !== u.c ? move(T, u, c) : null, r = attack(T, u, e); if (r) r.p = P; return r; }
  if (T.op === "out" && !sd && me0.n > 0 && !me0.act && L.includes(me0)) { const R = me0.mvd ? {} : reach(T, me0); let b = null; for (const c in R) if (!R[c].x) { const s = -(c % W) * 1.6 - threat(+c, me0) * 0.25; if (!b || s > b.s) b = { c: +c, s }; } if (b && b.c !== me0.c && b.c % W < me0.c % W) { const P = move(T, me0, b.c); if (!E.some((e) => canHit(T, me0, e))) wait(T, me0); check(T); return { t: "mv", u: me0.id, p: P }; } }
  // 칠 상대가 없으면 다가간다. 지휘함은 전대 뒤를 따른다
  const u = L[0], R = u.mvd ? {} : reach(T, u), G = T.U.filter((q) => q.g === u.g && q.n > 0 && !q.ld), KE = E.filter((e) => e.key), goal = u.ld && G.length ? G : T.op === "out" && sd ? [me0] : KE.length && (!sd || u.id % 2) ? KE : E, hd = !u.mv || (T.op === "hold" || T.op === "save") && !sd || sd && (T.op === "siege" || T.op === "base") && T.turn < 3 && !E.some((e) => dist(e.c, u.c) <= u.mv + u.r[1] + 2); let b = null;
  if (!hd) for (const c in R) { if (R[c].x) continue; const d = Math.min(...goal.map((e) => dist(e.c, +c))), s = u.ld ? -Math.abs(d - 1) - threat(+c, u) * 0.5 + TERR[T.tr[c]].d : -Math.abs(d - (u.k === "car" ? 3 : u.r[1])) + TERR[T.tr[c]].d * 1.5 + (inAura(T, u, +c) ? 0.5 : 0) + (SP(+c) ? 1.6 : 0) - R[c].t * 0.01; if (!b || s > b.s) b = { c: +c, s }; }
  const P = b && b.c !== u.c ? move(T, u, b.c) : null; wait(T, u); return { t: "mv", u: u.id, p: P };
}
// 끝까지 맡긴다. 화면 없이 바로 결과만
export function autoRun(T) { let n = 0; while (!T.over && n++ < 900) if (!aiStep(T)) endPhase(T); if (!T.over) T.over = { win: false, why: "time", draw: 1 }; return T; }
