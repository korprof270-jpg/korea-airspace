// 함대전 (미션 모드 "fleetwar") — 규칙과 전투 계산만 둔다. 화면·3D 와 무관 (fleetwarui.js · fleetwarmap.js · fleetwarholo.js · tools/dev/fleetwar-bot.mjs 가 쓴다)
//  · 태양계 행성 7개(Mercury … Neptune)를 하나씩 점령한다. 열린 행성 = 아직 점령하지 않은 행성 가운데 안쪽 두 곳. 바깥으로 갈수록 적이 세다(위협 1~7)
//  · 행성 하나 = 그 행성 궤도의 우주 전장 한 판(실시간). 넓은 3D 우주(ARENA)에서 양 진영의 함대(전함 · 순양함 · 구축함 · 항모 + 전투기 군집)가 맞붙는다
//    우리 편: 기함 함대(기함 1척이 플레이어의 1인칭 함교) + 예하 함대 넷. 적도 함대 다섯 + 증원(워프). 양쪽 모두 정거장 하나를 둔다
//  · 승리 목표(판마다 다르다): 적 기함 격침 · 적 요새(정거장) 파괴 · 적 주력 섬멸. 패배: 우리 기함 격침 · 우리 주력 붕괴. 시간이 끝나면 남은 전력 비교
//  · 플레이어: 기함을 직접 조종(스로틀 · 선회 · 피치) · 주포 조준 발사(충전식 · 관통) · 부포탑 자동 사격. 나머지 함대는 홀로그램에서 선택해 이동 · 공격 명령(명령이 없으면 아군 지휘관이 자동으로 운영)
//  · 적 지휘관: 판마다 성향(FSTY)이 정해지고 몇십 초마다 계획을 다시 짠다 — 집중 공세 · 견제 · 우회 · 방어 · 집결(양동 포함)
//  · 지휘관 전략: 판 시작 때 셋 가운데 하나를 고른다(집중 돌파 · 전선 유지 · 기습 우회 · 기동 타격 · 보급 우선). 달성 목표 셋 → 추가 포인트(GOAL_TIERS)
//  · 저장: records.fleetwar (v 18 — 예전 저장은 버린다). 전투는 화면에 들어와 있는 동안만 진행되고 저장하지 않는다(나가면 그 판은 처음부터)
import { records, save } from "./config.js";

export const VER = 18;
export const DIFFS = [["easy", "쉬움"], ["normal", "보통"], ["mid", "중상"], ["hard", "어려움"]];
export const DEFAULT_DIFF = "mid";   // 난이도 선택 없음: 보통과 어려움 사이로 고정
export const PLANETS = [
  { name: "Mercury", km: 4879, r: 0.55 },
  { name: "Venus", km: 12104, r: 0.88 },
  { name: "Earth", km: 12756, r: 0.92 },
  { name: "Mars", km: 6792, r: 0.68 },
  { name: "Jupiter", km: 142984, r: 1.8 },
  { name: "Saturn", km: 120536, r: 1.45 },
  { name: "Neptune", km: 49528, r: 1.12 },
];
const PI = Math.PI;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const wrap = (a) => { while (a > PI) a -= 2 * PI; while (a < -PI) a += 2 * PI; return a; };
function rnd(o) { let t = (o.seed = (o.seed + 0x6d2b79f5) | 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
function wpick(o, keys, w) { let s = 0; for (const x of w) s += x; let v = rnd(o) * s; for (let i = 0; i < keys.length; i++) if ((v -= w[i]) < 0) return keys[i]; return keys[keys.length - 1]; }
function shuffle(o, a) { for (let i = a.length - 1; i > 0; i--) { const j = (rnd(o) * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; }

// ── 전장과 함급 ──
//  ARENA = 전장 상자의 절반 크기(가로 x · 높이 y · 세로 z). 우리 편은 −x 쪽 · 적은 +x 쪽에서 시작한다
export const ARENA = { x: 5600, y: 1500, z: 3600 };
//  len 길이 · hp 선체 · sh 보호막 · v 최고 속도 · tr 최대 선회(rad/초) · lag 선회가 붙는 데 걸리는 시간(클수록 무겁다) · pw 전력 값
//  bm 주포(레이저: dmg 한 번 · rng 사거리 · chg 충전 초 · dur 쏘는 초) · tu 부포탑(dmg 한 발 · rng · cd 간격 · n 포탑 수) · ms 미사일(n 발 · dmg · cd · rng)
export const CL = {
  flag: { name: "기함", len: 250, hp: 2200, sh: 1500, v: 64, tr: 0.2, lag: 1.1, pw: 10, bm: { dmg: 560, rng: 2300, chg: 6, dur: 1.6 }, tu: { dmg: 12, rng: 1000, cd: 0.5, n: 6 }, ms: { n: 6, dmg: 70, cd: 12, rng: 2500 } },
  bat: { name: "전함", len: 190, hp: 1500, sh: 900, v: 76, tr: 0.26, lag: 0.9, pw: 6, bm: { dmg: 360, rng: 2000, chg: 7, dur: 1.4 }, tu: { dmg: 10, rng: 900, cd: 0.55, n: 4 }, ms: { n: 4, dmg: 60, cd: 13, rng: 2200 } },
  cru: { name: "순양함", len: 130, hp: 720, sh: 400, v: 108, tr: 0.4, lag: 0.7, pw: 3, bm: { dmg: 150, rng: 1700, chg: 6, dur: 1.2 }, tu: { dmg: 8, rng: 800, cd: 0.5, n: 3 }, ms: { n: 3, dmg: 50, cd: 12, rng: 1900 } },
  des: { name: "구축함", len: 86, hp: 280, sh: 150, v: 150, tr: 0.7, lag: 0.45, pw: 1.2, bm: null, tu: { dmg: 6, rng: 700, cd: 0.45, n: 2 }, ms: { n: 3, dmg: 45, cd: 10, rng: 1600 } },
  car: { name: "항모", len: 170, hp: 1000, sh: 560, v: 64, tr: 0.22, lag: 1.0, pw: 4, bm: null, tu: { dmg: 6, rng: 760, cd: 0.6, n: 3 }, ms: null, hang: 16 },
  sta: { name: "정거장", len: 360, hp: 7000, sh: 4000, v: 0, tr: 0, lag: 1, pw: 0, bm: { dmg: 380, rng: 2300, chg: 8, dur: 1.5 }, tu: { dmg: 10, rng: 1000, cd: 0.4, n: 8 }, ms: { n: 6, dmg: 60, cd: 11, rng: 2400 } },
  fi: { name: "전투기", len: 16, hp: 32, sh: 0, v: 430, tr: 2.6, lag: 0.12, pw: 0.08 },
};
const HPK = 3.6;   // 함선 내구 배율 (전투가 몇 분 이어지게)
const FI_DMG = 3.0, FI_RNG = 520, FI_CD = 0.11, FI_VS_CAP = 0.2, TU_VS_FI = 1.5;
export const CAPK = ["flag", "bat", "cru", "des", "car"];   // 대형함(전력에 센다)

// ── 난이도 · 수치 ──
//  n 적 전력 배율 · lives 지휘력 · agg 적 공세 · tac 적 판단 간격 배율 · iq 적 판단의 오차(작을수록 정확) · fnt 양동 빈도 · rep 계획 다시 짜는 간격 배율 · gat 집결 때 이만큼 모이면 출발
const AK = { iq: 0.3, fnt: 0.4, rep: 1, gat: 0.7 };   // 아군 지휘관의 값
const DK = { easy: { n: 0.78, lives: 5, agg: 0.9, iq: 0.9, fnt: 0.1, rep: 1.4, gat: 0.4 }, normal: { n: 1.0, lives: 4, agg: 1, iq: 0.45, fnt: 0.5, rep: 1, gat: 0.65 }, mid: { n: 1.12, lives: 4, agg: 1.05, iq: 0.27, fnt: 0.6, rep: 0.9, gat: 0.7 }, hard: { n: 1.3, lives: 3, agg: 1.15, iq: 0.1, fnt: 0.8, rep: 0.75, gat: 0.8 } };
const FOE_K = [0.84, 0.9, 0.94, 0.96, 0.96, 0.98, 1.0];
export const durOf = (p) => 540 + p * 20;
export const CON_PTS = 36;   // 우리 편의 활약 한 단위(대형함 격침 · 기함 포 피해)당 포인트
export const MINE_N = 5;     // 우리 함대 수(기함 함대 포함)

// 지휘관 전략
export const STRATS = {
  spear: { name: "집중 돌파", txt: "한 축으로 몰아친다 · 아군 화력 +12%", tip: "추천: 적 기함 방향으로 한 줄기로 전진" },
  wall: { name: "전선 유지", txt: "버티며 쏜다 · 아군 보호막 재생 2배", tip: "추천: 기함 주포로 접근하는 적을 맞이한다" },
  flank: { name: "기습 우회", txt: "순양 전대가 적 후방에서 시작한다", tip: "추천: 앞뒤에서 함께 조인다" },
  raid: { name: "기동 타격", txt: "아군 함선 속도 +18%", tip: "추천: 빈틈을 빠르게 찌른다" },
  supply: { name: "보급 우선", txt: "증원이 빠르고 한 번 더 온다", tip: "추천: 오래 버티면 유리하다" },
};
// 승리 목표
export const OBJ = {
  flag: { name: "적 기함 격침", txt: "적 기함을 격침하면 승리" },
  fort: { name: "적 요새 파괴", txt: "적 정거장(요새)을 파괴하면 승리" },
  fleet: { name: "적 주력 섬멸", txt: "적 전력을 거의 모두 쓰러뜨리면 승리" },
};
// 달성 목표: n(행성 순번) → 필요한 수
export const GOALS = {
  kill: { name: (n) => `적 대형함 ${n}척 격침`, n: (p) => 7 + p },
  mkill: { name: (n) => `기함 주포로 대형함 ${n}척 격침`, n: (p) => 2 + (p > 3 ? 2 : 1) },
  ace: { name: () => "적 기함 격침", n: () => 1 },
  keep: { name: (n) => `대형함 손실 ${n}척 이하로 승리`, n: () => 2 },
  fast: { name: () => "3분 넘게 남기고 승리", n: () => 1 },
  hull: { name: () => "기함 선체 60% 이상 남기고 승리", n: () => 1 },
};
export const GOAL_PTS = 150, GOAL_TIERS = [[4, 400], [8, 800], [12, 1500], [16, 2500], [20, 4000]];   // 목표 하나마다 · 전쟁 전체 달성 수 단계(수, 포인트)

// 적 지휘관 성향: dw = 난이도별 비중 · w = 계획 비중
export const FSTY = {
  rush: { name: "공세 집중", tip: "한 축으로 몰아치는 편", dw: { easy: 0.8, normal: 1.2, hard: 1.2 }, w: { assault: 4, raid: 1, flank: 1, defend: 0.5, mass: 1.5 } },
  spread: { name: "분산 견제", tip: "여러 곳을 동시에 흔드는 편", dw: { easy: 1.5, normal: 1, hard: 0.9 }, w: { assault: 1, raid: 4, flank: 1.5, defend: 1, mass: 0.5 } },
  ambush: { name: "우회 기습", tip: "빈틈을 돌아 후방을 노리는 편", dw: { easy: 0.5, normal: 1, hard: 1.3 }, w: { assault: 1, raid: 1.5, flank: 4, defend: 0.8, mass: 1 } },
  turtle: { name: "방어 우선", tip: "지키다가 역습하는 편", dw: { easy: 1.8, normal: 0.8, hard: 0.4 }, w: { assault: 1, raid: 1, flank: 0.7, defend: 4, mass: 2 } },
  mass: { name: "증원 집중", tip: "한꺼번에 모아 치는 편", dw: { easy: 0.6, normal: 1, hard: 1.2 }, w: { assault: 1.5, raid: 0.5, flank: 1, defend: 1, mass: 4 } },
};
export const aiOf = (diff) => { const { iq, fnt, rep, gat } = DK[diff] || DK.normal; return { iq, fnt, rep, gat }; };
export const FPLAN = { assault: "집중 공세", raid: "견제", flank: "우회", defend: "방어", mass: "집결" };

// ── 저장 ──
export function load() { const s = records.fleetwar; return s && s.v === VER ? s : null; }
export function store(s) { records.fleetwar = s; save(); }
export function clear() { delete records.fleetwar; save(); }
export function newState(diff = DEFAULT_DIFF, seed = (Math.random() * 2 ** 31) | 0) {
  const st = { v: VER, diff: DK[diff] ? diff : DEFAULT_DIFF, seed, lives: 0, done: [0, 0, 0, 0, 0, 0, 0], tries: [0, 0, 0, 0, 0, 0, 0], at: -1, th: null, goals: 0, tier: 0, stats: { won: 0, lost: 0 }, over: "", paid: 0, part: 0 };
  st.lives = DK[st.diff].lives;
  return st;
}
export const maxLives = (st) => DK[st.diff].lives;
export const conquered = (st) => st.done.reduce((a, b) => a + b, 0);
// 열린 행성: 점령하지 않은 행성 가운데 안쪽 두 곳
export function isOpen(st, i) { if (st.done[i] || st.over) return false; let n = 0; for (let j = 0; j < i; j++) if (!st.done[j]) n++; return n < 2; }

// 판 시작 전의 설정(저장에 담긴다): 전략 후보 셋 · 달성 목표 셋 · 승리 목표
function offer(o, p) {
  const strats = shuffle(o, Object.keys(STRATS)).slice(0, 3), pool = shuffle(o, ["mkill", "ace", "keep", "fast", "hull"]).slice(0, 2);
  return { strats, goals: ["kill", ...pool].map((k) => ({ k, n: GOALS[k].n(p), v: 0, ok: 0 })) };
}
export function enter(st, p) {
  if (!isOpen(st, p)) return "아직 갈 수 없습니다";
  st.at = p;
  if (!st.th || st.th.p !== p) {
    const o = { seed: (st.seed ^ Math.imul(p + 1, 0x9e3779b1) ^ Math.imul(st.tries[p] + 1, 0x85ebca6b)) | 0 };
    st.th = Object.assign({ p, seed: o.seed, strat: "", obj: wpick(o, ["flag", "fort", "fleet"], [4, 3, 3]), diff: st.diff }, offer(o, p));
  }
  return "";
}
export function leave(st) { st.at = -1; st.th = null; }
export function choose(st, k) { const T = st.th; if (!T || T.strat || !T.strats.includes(k)) return false; T.strat = k; return true; }

// ══════════════════════════════════════════════════════════════════════════
//  전투 (B): 한 판. 시간은 step(B, dt) 로 흐른다
//  B.S 함선(대형함 · 정거장, id = 번호) · B.FI 전투기 · B.M 미사일 · B.F 함대 · B.me 우리 기함 · B.in 우리 기함의 조종 입력
//  B.ev 화면에 알릴 사건(B.wantEv 가 켜져 있을 때만 쌓는다)
// ══════════════════════════════════════════════════════════════════════════
// 함대 구성(함급 목록 · 첫째가 대장)
const TPL = [["flag", "cru", "des", "des"], ["bat", "bat", "cru"], ["cru", "cru", "cru", "des", "des"], ["car", "car", "des", "des"], ["cru", "cru", "des", "des", "des"]];
const FNAME = ["기함 함대", "전함 전대", "순양 전대", "항모 전단", "기동 전대"];
const WAVE = [["cru", "cru", "des", "des"], ["bat", "cru", "des"], ["car", "cru", "des", "des"], ["cru", "cru", "des"]];
const HOME = [[-3500, 0, 0], [3200, 0, 0]];   // 진영의 본진
const FPOS = [[0, 0, 0], [320, 80, -900], [320, -60, 900], [-420, 140, -1700], [-300, -120, 1700]];   // 본진 기준 함대 자리(앞 +x 쪽 기준, 적은 부호를 뒤집는다)
const STA = [[-4700, 0, 0], [4500, 0, 0]];
const fwd = (s, o) => { const c = Math.cos(s.pit); o.x = Math.sin(s.yaw) * c; o.y = Math.sin(s.pit); o.z = Math.cos(s.yaw) * c; return o; };
const _f = { x: 0, y: 0, z: 0 }, _g = { x: 0, y: 0, z: 0 };
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

function mkShip(B, side, k, fl, x, y, z, yaw) {
  const C = CL[k], s = { id: B.S.length, side, k, fl, x, y, z, yaw, pit: 0, rol: 0, sp: C.v * 0.35, yr: 0, pr: 0, hp: C.hp * HPK, hpM: C.hp * HPK, sh: C.sh * HPK, shM: C.sh * HPK, shT: 99, r: C.len * 0.5, dead: 0,
    tgt: -1, fT: rnd(B) * 0.6, fc: [], ff: [], bc: 0.2 + rnd(B) * 0.4, bT: 0, bt: -1, bx: 0, by: 0, bz: 0, tcd: rnd(B) * 0.5, mcd: 3 + rnd(B) * 8, fi: 0, fh: C.hang || 0, lcd: 0, rcd: 0, warp: 0, slot: [0, 0, 0], thr: 0.7, bdmg: 1, mine: 0 };
  B.S.push(s); return s;
}
function mkFleet(B, side, tpl, name, x, y, z, yaw, warp = 0) {
  const f = { id: B.F.length, side, name, ships: [], lead: -1, ord: null, mine: 0, rein: warp ? 1 : 0, eng: 0 };
  tpl.forEach((k, i) => {
    const col = i % 2 ? 1 : -1, row = Math.ceil(i / 2), s = mkShip(B, side, k, f.id, x, y, z, yaw);
    s.slot = [i ? col * (150 + row * 40) : 0, i ? (rnd(B) - 0.5) * 60 : 0, i ? -(160 + row * 190) : 0]; f.ships.push(s.id); if (warp) s.warp = 2.4 + i * 0.5;
  });
  f.lead = f.ships[0]; B.F.push(f); place(B, f, x, y, z, yaw); return f;
}
// 함대를 대장 자리(x, y, z)와 방향 yaw 에 맞춰 대형으로 세운다
function place(B, f, x, y, z, yaw) {
  const cs = Math.cos(yaw), sn = Math.sin(yaw);
  for (const id of f.ships) { const s = B.S[id], [lx, ly, lz] = s.slot; s.x = x + lx * cs + lz * sn; s.y = y + ly; s.z = z - lx * sn + lz * cs; s.yaw = yaw; s.pit = 0; }
}
const scaleTpl = (B, tpl, m) => { const out = []; tpl.forEach((k, i) => { if (!i) { out.push(k); return; } let n = Math.floor(m) + (rnd(B) < m - Math.floor(m) ? 1 : 0); if (k === "car" && m < 1) n = 1; for (let j = 0; j < Math.max(n, k === "des" ? 0 : 1); j++) out.push(k); }); return out; };

// 전투를 만든다. st.th 의 전략 · 승리 목표 · 시드를 쓴다
export function makeBattle(st) {
  const T = st.th, p = T.p, K = DK[st.diff] || DK.mid;
  const B = { p, seed: T.seed ^ 0x5bd1e995, t: 0, dur: durOf(p), diff: st.diff, strat: T.strat, obj: T.obj, goals: T.goals, S: [], FI: [], M: [], F: [], ev: [], wantEv: false, over: null, K,
    in: { dthr: 0, yaw: 0, pit: 0, fire: 0, msl: 0 }, lock: -1, kills: 0, mkill: 0, lost: 0, mdmg: 0, aces: 0, fid: 0, rq: [[], []], pwT: [1, 1], nid: 0, sk: 0 };
  const m = K.n * FOE_K[p], mA = 1.0;
  // 정거장: 양쪽에 하나씩 (적 요새는 목표일 때만 단단하다)
  for (const sd of [0, 1]) { const s = mkShip(B, sd, "sta", -1, STA[sd][0], 0, STA[sd][2], sd ? -PI / 2 : PI / 2); if (sd && T.obj !== "fort") { s.hp *= 0.55; s.hpM *= 0.55; s.sh *= 0.55; s.shM *= 0.55; } s.sp = 0; B[sd ? "foeSta" : "mySta"] = s.id; }
  // 함대
  for (let sd = 0; sd < 2; sd++) for (let i = 0; i < 5; i++) {
    const sg = sd ? -1 : 1, H = HOME[sd], P = FPOS[i], yaw = sd ? -PI / 2 : PI / 2;
    const tpl = sd ? scaleTpl(B, TPL[i], m) : TPL[i].slice();
    const f = mkFleet(B, sd, tpl, FNAME[i], H[0] + P[0] * sg, H[1] + P[1], H[2] + P[2] * sg, yaw); f.mine = sd === 0 ? 1 : 0;
  }
  B.me = B.S[B.F[0].lead]; B.me.me = 1; B.me.thr = 0.6; B.me.sp = CL.flag.v * 0.4;
  B.foeFlag = B.S[B.F.find((f) => f.side === 1).lead].id;
  // 전략 효과
  if (T.strat === "flank") { const f = B.F[2]; place(B, f, 2300, 0, (rnd(B) < 0.5 ? 1 : -1) * 2700, -PI / 2); f.ord = { k: "hold", src: "ai", t: 0 }; }
  // 증원: 시각표
  const sup = T.strat === "supply";
  for (let i = 0; i < (sup ? 4 : 3); i++) B.rq[0].push({ t: (sup ? 85 : 110) + i * (sup ? 90 : 105), tpl: WAVE[i % 4].slice() });
  for (let i = 0; i < 4; i++) B.rq[1].push({ t: 80 + i * 88 / K.agg, tpl: scaleTpl(B, WAVE[i % 4], m), name: "증원 함대" });
  // 지휘관
  B.fc = { sd: 1, style: wpick(B, Object.keys(FSTY), Object.keys(FSTY).map((k) => FSTY[k].dw[st.diff] ?? (FSTY[k].dw.normal + FSTY[k].dw.hard) / 2)), plan: "", next: 2, hist: [], K };
  B.ac = { sd: 0, style: { spear: "rush", wall: "turtle", flank: "ambush", raid: "spread", supply: "mass" }[T.strat] || "rush", plan: "", next: 2, hist: [], K: AK };
  for (const sd of [0, 1]) { B.pwT[sd] = 0; for (const s of B.S) if (s.side === sd && CAPK.includes(s.k)) B.pwT[sd] += CL[s.k].pw; for (const w of B.rq[sd]) for (const k of w.tpl) B.pwT[sd] += CL[k].pw; }
  return B;
}
const ev = (B, e) => { if (B.wantEv && B.ev.length < 400) B.ev.push(e); };

// ── 전력 ──
export const isCap = (s) => CAPK.includes(s.k);
export function power(B, sd) { let a = 0; for (const s of B.S) if (!s.dead && s.side === sd && isCap(s) && !s.warp) a += CL[s.k].pw * Math.max(0, (s.hp + s.sh * 0.4) / (s.hpM + s.shM * 0.4)); return a; }
export const ratio = (B, sd) => power(B, sd) / Math.max(1, B.pwT[sd]);
export const fleetPower = (B, f) => { let a = 0; for (const id of f.ships) { const s = B.S[id]; if (!s.dead) a += CL[s.k].pw * Math.max(0, (s.hp + s.sh * 0.4) / (s.hpM + s.shM * 0.4)); } return a; };
export const fleetAlive = (B, f) => f.ships.filter((id) => !B.S[id].dead).length;
export const fleetHp = (B, f) => { let a = 0, b = 0; for (const id of f.ships) { const s = B.S[id]; b += s.hpM + s.shM; if (!s.dead) a += s.hp + s.sh; } return b ? a / b : 0; };
export const fleetPos = (B, f, o = { x: 0, y: 0, z: 0 }) => { let n = 0; o.x = o.y = o.z = 0; for (const id of f.ships) { const s = B.S[id]; if (s.dead) continue; o.x += s.x; o.y += s.y; o.z += s.z; n++; } if (n) { o.x /= n; o.y /= n; o.z /= n; } o.n = n; return o; };
export const myFleets = (B) => B.F.filter((f) => f.mine);
export const fleetLead = (B, f) => { const l = B.S[f.lead]; if (l && !l.dead) return l; for (const id of f.ships) if (!B.S[id].dead) { f.lead = id; return B.S[id]; } return null; };

// ── 피해 ──
function hurt(B, e, dmg, src) {
  if (e.dead || e.warp > 0) return;
  if (src && src.me && isCap(e)) B.mdmg += dmg;
  e.shT = 0;
  if (e.sh > 0) { const a = Math.min(e.sh, dmg); e.sh -= a; dmg -= a; }
  if (dmg > 0) e.hp -= dmg;
  if (e.hp <= 0) kill(B, e, src);
}
function kill(B, e, src) {
  e.dead = 1; e.hp = 0; e.bT = 0; ev(B, { t: "kill", id: e.id, k: e.k, side: e.side, x: e.x, y: e.y, z: e.z });
  if (!isCap(e) && e.k !== "sta") return;
  if (e.side === 1) { B.kills++; if (src && (src.me || src.mfi)) B.mkill++; if (e.id === B.foeFlag) B.aces++; } else B.lost++;
  if (e.id === B.me.id) B.over = B.over || { win: false, why: "flag" };
}
function hurtFi(B, f, dmg) { if (f.dead) return; f.hp -= dmg; if (f.hp <= 0) { f.dead = 1; ev(B, { t: "fkill", id: f.id, x: f.x, y: f.y, z: f.z, side: f.side }); const c = B.S[f.home]; if (c && !c.dead) c.fi = Math.max(0, c.fi - 1); } }
const acc = (d, r) => clamp(1.0 - (d / r) * 0.65, 0.3, 1);

// ── 움직임 ──
//  함선: 방향(yaw · pit)이 선회 속도 한도 안에서 늦게 따라가고, 속도도 가속 한도 안에서 오른다 — 큰 함선일수록 무겁다
function steer(s, tx, ty, tz, vw, dt, K = 1) {
  const C = CL[s.k], dx = tx - s.x, dy = ty - s.y, dz = tz - s.z, h = Math.hypot(dx, dz);
  let ey = wrap(Math.atan2(dx, dz) - s.yaw), ep = clamp(Math.atan2(dy, h), -1.1, 1.1) - s.pit;
  if (h < 1e-3) ey = 0;
  const tr = C.tr * (s.hp < s.hpM * 0.3 ? 0.7 : 1) * K, lg = Math.min(1, dt / C.lag);
  s.yr += (clamp(ey * 1.5, -tr, tr) - s.yr) * lg; s.pr += (clamp(ep * 1.5, -tr * 0.7, tr * 0.7) - s.pr) * lg;
  advance(s, vw, dt, K);
}
function advance(s, vw, dt, K = 1) {
  const C = CL[s.k], ac = C.v * (s.k === "fi" ? 2 : 0.3) * K;
  s.yaw = wrap(s.yaw + s.yr * dt); s.pit = clamp(s.pit + s.pr * dt, -1.2, 1.2);
  s.sp += clamp(vw - s.sp, -ac * dt * 1.4, ac * dt);
  fwd(s, _f); s.x += _f.x * s.sp * dt; s.y += _f.y * s.sp * dt; s.z += _f.z * s.sp * dt;
  s.rol += (clamp(-s.yr / Math.max(0.1, C.tr) * 0.55, -0.7, 0.7) - s.rol) * Math.min(1, dt * 2.2);
  // 전장 가장자리: 안쪽으로 돌린다
  const A = ARENA; if (Math.abs(s.x) > A.x || Math.abs(s.y) > A.y || Math.abs(s.z) > A.z) { s.x = clamp(s.x, -A.x * 1.04, A.x * 1.04); s.y = clamp(s.y, -A.y * 1.05, A.y * 1.05); s.z = clamp(s.z, -A.z * 1.04, A.z * 1.04); }
}

// ── 명령 ──
//  ord = { k: "move" | "atk" | "follow" | "hold", x, y, z, tf(적 함대 번호) | tgt(함선 번호), src: "me" | "ai", then(도착 뒤 명령) }
export function order(B, ids, o) {
  for (const id of ids) { const f = B.F[id]; if (!f || !f.mine || f.side !== 0 || id === 0) continue; if (!o) { f.ord = null; continue; } f.ord = Object.assign({ src: "me", t: B.t }, o); f.held = 0; ev(B, { t: "ord", f: id }); }
  return "";
}
export const orderOk = (B, id) => { const f = B.F[id]; return !!(f && f.mine && id !== 0 && fleetAlive(B, f)); };
function nearestFoeFleet(B, sd, x, y, z, noise = 0) {
  let best = null, bd = 1e12;
  for (const f of B.F) { if (f.side === sd) continue; const p = fleetPos(B, f, _g); if (!p.n) continue; const d = Math.hypot(p.x - x, p.y - y, p.z - z) * (1 + noise * rnd(B)); if (d < bd) { bd = d; best = f; } }
  return best;
}
// 함대의 길잡이(대장)가 가야 할 곳과 그곳에서 설 거리 · 속도 배율
function goalOf(B, f, L) {
  const o = f.ord; let g = null;
  if (!o) return null;
  if (o.k === "move") { g = { x: o.x, y: o.y, z: o.z, stand: 220, mv: 1 }; }
  else if (o.k === "follow") { const t = B.S[o.tgt]; if (!t || t.dead) { f.ord = null; return null; } fwd(t, _f); g = { x: t.x - _f.x * 500, y: t.y, z: t.z - _f.z * 500, stand: 160, mv: 1, rel: t }; }
  else if (o.k === "atk") {
    let t = o.tgt >= 0 ? B.S[o.tgt] : null;
    if (!t || t.dead) { const tf = o.tf >= 0 ? B.F[o.tf] : null; if (tf && fleetAlive(B, tf)) { const p = fleetPos(B, tf, _g); g = { x: p.x, y: p.y, z: p.z, stand: 0, tf }; } else { f.ord = o.then ? Object.assign({ src: o.src, t: B.t }, o.then) : null; return goalOf(B, f, L); } }
    else g = { x: t.x, y: t.y, z: t.z, stand: 0, tgt: t };
    const C = CL[L.k], rg = (C.bm ? C.bm.rng : C.ms ? C.ms.rng : C.tu.rng) * 0.62;
    g.stand = rg + (g.tgt ? g.tgt.r : 150) * 0.4; g.mv = 1; g.atk = 1;
  } else if (o.k === "hold") { g = { x: L.x, y: L.y, z: L.z, stand: 1e9, mv: 0 }; }
  return g;
}
function fleetStep(B, f, dt) {
  const L = fleetLead(B, f); if (!L) return;
  f.eng = 0; for (const id of f.ships) { const s = B.S[id]; if (!s.dead && s.fc.length && s.fc[0].d < 1700) { f.eng = 1; break; } }
  if (L.me) return;   // 우리 기함은 플레이어(시험에서는 자동 조종)가 몬다
  const g = goalOf(B, f, L), K = f.side === 0 ? (B.strat === "raid" ? 1.18 : 1) : 1;
  if (!g) { // 명령이 없다: 제자리에서 가까운 적을 향해 천천히
    const t = L.fc[0] ? B.S[L.fc[0].id] : null; if (t) steer(L, t.x, t.y, t.z, CL[L.k].v * 0.25, dt, K); else steer(L, L.x + Math.sin(L.yaw) * 500, L.y, L.z + Math.cos(L.yaw) * 500, CL[L.k].v * 0.2, dt, K); return;
  }
  const d = Math.hypot(g.x - L.x, g.y - L.y, g.z - L.z), V = CL[L.k].v;
  let vw = V * 0.85;
  if (g.mv === 0) vw = 0; else if (d < g.stand) vw = f.eng ? V * 0.12 : V * clamp(d / Math.max(g.stand, 200), 0, 0.5) * 0.6; else if (d < g.stand + 500) vw = V * (0.3 + 0.55 * (d - g.stand) / 500);
  if (g.mv === 0 && L.fc[0]) { const t = B.S[L.fc[0].id]; steer(L, t.x, t.y, t.z, 0, dt, K); L.sp *= 1 - dt * 0.8; }
  else if (d < g.stand && g.atk) { const t = g.tgt || (L.fc[0] && B.S[L.fc[0].id]); if (t) steer(L, t.x, t.y, t.z, vw, dt, K); else steer(L, g.x, g.y, g.z, vw, dt, K); }
  else steer(L, g.x, g.y, g.z, vw, dt, K);
  // 도착
  if (f.ord && f.ord.k === "move" && d < (f.ord.r0 || 0) + 260) { const o = f.ord; if (o.then) { f.ord = Object.assign({ src: o.src, t: B.t }, o.then); } else { f.ord = { k: "hold", src: o.src, t: B.t, hold: 1 }; } }
  if (f.ord && f.ord.hold && B.t - f.ord.t > 26 && f.ord.src === "me") f.ord = null;   // 우리 명령으로 도착한 함대는 잠시 뒤 자동으로
}
// 대장이 아닌 함선: 대형 자리를 따라간다 (대장의 수평 방향을 기준)
function followStep(B, s, dt, K) {
  const f = B.F[s.fl], L = fleetLead(B, f); if (!L || L === s) return;
  const cs = Math.cos(L.yaw), sn = Math.sin(L.yaw), lx = s.slot[0], lz = s.slot[2], tx = L.x + lx * cs + lz * sn, tz = L.z - lx * sn + lz * cs, ty = L.y + s.slot[1];
  const d = Math.hypot(tx - s.x, ty - s.y, tz - s.z), V = CL[s.k].v;
  const vw = clamp(L.sp + d * 0.35, 0, V * 1.1);
  if (d < 90 && L.sp < 12) { const t = s.fc[0] ? B.S[s.fc[0].id] : null; if (t && t.k !== "sta" && s.fc[0].d < 1500) { steer(s, t.x, t.y, t.z, 0, dt, K); s.sp *= 1 - dt; return; } }
  steer(s, d < 60 ? s.x + Math.sin(L.yaw) * 200 : tx, d < 60 ? s.y : ty, d < 60 ? s.z + Math.cos(L.yaw) * 200 : tz, vw, dt, K);
}

// ── 사격 ──
//  주변의 적을 정리해 둔다(s.fc = 대형함 · 정거장, s.ff = 전투기 — 가까운 순 몇 개)
function refoe(B, s) {
  const fc = [], ff = [], R = 2900, sd = 1 - s.side;
  for (const e of B.S) { if (e.dead || e.side !== sd || e.warp > 0) continue; const d = Math.hypot(e.x - s.x, e.y - s.y, e.z - s.z); if (d < R) fc.push({ id: e.id, d }); }
  fc.sort((a, b) => a.d - b.d); if (fc.length > 6) fc.length = 6;
  for (const e of B.FI) { if (e.dead || e.side !== sd) continue; const d = Math.hypot(e.x - s.x, e.y - s.y, e.z - s.z); if (d < 1100) ff.push({ id: e.id, d }); }
  ff.sort((a, b) => a.d - b.d); if (ff.length > 4) ff.length = 4;
  s.fc = fc; s.ff = ff;
}
function rayHits(B, s, ox, oy, oz, dx, dy, dz, rng, out) {
  out.length = 0;
  for (const e of B.S) {
    if (e.dead || e.side === s.side || e.warp > 0) continue;
    const rx = e.x - ox, ry = e.y - oy, rz = e.z - oz, t = rx * dx + ry * dy + rz * dz; if (t < 0 || t > rng + e.r) continue;
    const px = rx - dx * t, py = ry - dy * t, pz = rz - dz * t, d2 = px * px + py * py + pz * pz, R = e.r * 0.8 + 28; if (d2 > R * R) continue;
    out.push({ e, t });
  }
  out.sort((a, b) => a.t - b.t); return out;
}
const _hits = [];
function beamTick(B, s, dt) {
  const C = CL[s.k], bm = C.bm, o = s.k === "sta" ? 0 : 0;
  fwd(s, _f); const ox = s.x + _f.x * s.r * 0.9, oy = s.y + _f.y * s.r * 0.9, oz = s.z + _f.z * s.r * 0.9;
  let dx = _f.x, dy = _f.y, dz = _f.z;
  if (!s.me) { const t = s.bt >= 0 ? B.S[s.bt] : null; if (t && !t.dead) { const d = Math.hypot(t.x - ox, t.y - oy, t.z - oz) || 1; dx = (t.x - ox) / d; dy = (t.y - oy) / d; dz = (t.z - oz) / d; } }
  else if (B.lock >= 0) { const t = B.S[B.lock]; if (t && !t.dead) { const d = Math.hypot(t.x - ox, t.y - oy, t.z - oz) || 1, ux = (t.x - ox) / d, uy = (t.y - oy) / d, uz = (t.z - oz) / d, dot = ux * dx + uy * dy + uz * dz; if (dot > 0.992) { dx += (ux - dx) * 0.8; dy += (uy - dy) * 0.8; dz += (uz - dz) * 0.8; const l = Math.hypot(dx, dy, dz); dx /= l; dy /= l; dz /= l; } } }
  const hits = rayHits(B, s, ox, oy, oz, dx, dy, dz, bm.rng, _hits);
  const per = (bm.dmg * s.bdmg * (s.side === 0 && B.strat === "spear" ? 1.12 : 1)) / bm.dur;
  let end = bm.rng;
  for (let i = 0; i < hits.length && i < 4; i++) { hurt(B, hits[i].e, per * dt / (1 + i * 0.45), s); if (i === 0) end = Math.min(bm.rng, hits[i].t); }
  if (!hits.length && s.me) { /* 허공 */ }
  s.bx = ox + dx * end; s.by = oy + dy * end; s.bz = oz + dz * end; s.bdx = dx; s.bdy = dy; s.bdz = dz;
}
function fireTurrets(B, s, dt) {
  const C = CL[s.k], tu = C.tu; if (!tu) return;
  if ((s.tcd -= dt) > 0) return;
  s.tcd = tu.cd * (0.8 + rnd(B) * 0.4);
  const fi = s.ff[0], cp = s.fc[0], bonus = s.side === 0 && B.strat === "spear" ? 1.12 : 1;
  // 미사일 요격 (가끔)
  if (B.M.length && rnd(B) < 0.25) for (const m of B.M) { if (m.dead || m.side === s.side) continue; if (Math.hypot(m.x - s.x, m.y - s.y, m.z - s.z) < 650) { if (rnd(B) < 0.35) { m.dead = 1; ev(B, { t: "mboom", x: m.x, y: m.y, z: m.z }); } ev(B, { t: "tr", a: s.id, x: m.x, y: m.y, z: m.z, side: s.side }); return; } }
  if (fi && fi.d < tu.rng && (!cp || cp.d > tu.rng * 0.6 || rnd(B) < 0.7)) {
    const e = B.FI[fi.id]; hurtFi(B, e, tu.dmg * tu.n * TU_VS_FI * 0.5 * acc(fi.d, tu.rng) * bonus * (0.6 + rnd(B) * 0.8)); ev(B, { t: "tr", a: s.id, f: e.id, x: e.x, y: e.y, z: e.z, side: s.side }); return;
  }
  if (cp && cp.d < tu.rng * (B.S[cp.id].k === "sta" ? 1.3 : 1)) { const e = B.S[cp.id]; hurt(B, e, tu.dmg * tu.n * 0.5 * acc(cp.d, tu.rng) * bonus, s); ev(B, { t: "tr", a: s.id, b: e.id, x: e.x, y: e.y, z: e.z, side: s.side, n: tu.n }); }
}
function launchMsl(B, s, t) {
  const ms = CL[s.k].ms; fwd(s, _f);
  for (let i = 0; i < ms.n; i++) B.M.push({ side: s.side, x: s.x + _f.x * s.r * 0.4 + (rnd(B) - 0.5) * s.r * 0.5, y: s.y + (rnd(B) - 0.5) * 40, z: s.z + _f.z * s.r * 0.4 + (rnd(B) - 0.5) * s.r * 0.5, vx: _f.x * 160, vy: _f.y * 160 + 90, vz: _f.z * 160, tgt: t.id, t: 0, dmg: ms.dmg * (s.side === 0 && B.strat === "spear" ? 1.12 : 1), dead: 0, src: s.me ? 1 : 0, id: B.nid++ });
  ev(B, { t: "msl", a: s.id, b: t.id, n: ms.n });
}
function fireMissiles(B, s, dt) {
  const ms = CL[s.k].ms; if (!ms) return;
  if ((s.mcd -= dt) > 0) return;
  const t = s.fc[0] && B.S[s.fc[0].id]; if (!t || s.fc[0].d > ms.rng || s.fc[0].d < 350 || B.M.length > 140) { s.mcd = 1.2; return; }
  s.mcd = ms.cd * (0.85 + rnd(B) * 0.3); launchMsl(B, s, t);
}
function missileStep(B, dt) {
  for (let i = B.M.length - 1; i >= 0; i--) {
    const m = B.M[i]; if (m.dead) { B.M[i] = B.M[B.M.length - 1]; B.M.pop(); continue; }
    m.t += dt; let t = B.S[m.tgt];
    if (!t || t.dead) { // 가까운 적으로 바꾼다
      t = null; let bd = 1500; for (const e of B.S) if (!e.dead && e.side !== m.side && !e.warp) { const d = Math.hypot(e.x - m.x, e.y - m.y, e.z - m.z); if (d < bd) { bd = d; t = e; } } if (t) m.tgt = t.id; else if (m.t > 5) { m.dead = 1; continue; }
    }
    if (t) {
      const dx = t.x - m.x, dy = t.y - m.y, dz = t.z - m.z, d = Math.hypot(dx, dy, dz) || 1, sp = Math.hypot(m.vx, m.vy, m.vz) || 1, V = Math.min(620, sp + 360 * dt), k = Math.min(1, dt * 2.6);
      m.vx += ((dx / d) * V - m.vx) * k; m.vy += ((dy / d) * V - m.vy) * k; m.vz += ((dz / d) * V - m.vz) * k;
      if (d < t.r * 0.55 + 20) { hurt(B, t, m.dmg, m.src ? B.me : null); ev(B, { t: "mhit", x: m.x, y: m.y, z: m.z, id: t.id, side: m.side }); m.dead = 1; continue; }
    }
    m.x += m.vx * dt; m.y += m.vy * dt; m.z += m.vz * dt;
    if (m.t > 9) m.dead = 1;
  }
}
// 전투기 편대
function fighterStep(B, f, dt) {
  const C = CL.fi, home = B.S[f.home], sd = f.side;
  if ((f.tT -= dt) <= 0) {   // 표적 다시 고르기
    f.tT = 0.6 + rnd(B) * 0.6; let t = null, bd = 950;
    for (const e of B.FI) { if (e.dead || e.side === sd) continue; const d = Math.hypot(e.x - f.x, e.y - f.y, e.z - f.z); if (d < bd) { bd = d; t = e; } }
    if (t) { f.tf = t.id; f.tc = -1; } else {
      f.tf = -1; let b2 = 2600; const ox = home && !home.dead ? home.x : f.x, oy = home && !home.dead ? home.y : f.y, oz = home && !home.dead ? home.z : f.z;
      for (const e of B.S) { if (e.dead || e.side === sd || e.warp > 0) continue; const d = Math.hypot(e.x - ox, e.y - oy, e.z - oz) * (e.k === "car" ? 0.7 : e.k === "des" ? 0.9 : 1); if (d < b2) { b2 = d; t = e; } }
      f.tc = t ? t.id : -1;
    }
  }
  let tx, ty, tz, tv = 0;
  const T = f.tf >= 0 ? B.FI[f.tf] : null, S = f.tc >= 0 ? B.S[f.tc] : null;
  if (T && !T.dead) { const d = Math.hypot(T.x - f.x, T.y - f.y, T.z - f.z), lead = d / C.v * 0.8; tx = T.x + (T.vx || 0) * lead; ty = T.y + (T.vy || 0) * lead; tz = T.z + (T.vz || 0) * lead; tv = 1; f.mode = 0; }
  else if (S && !S.dead) {
    const d = Math.hypot(S.x - f.x, S.y - f.y, S.z - f.z);
    if (f.mode === 1) { f.bk -= dt; tx = f.x + f.bx * 600; ty = f.y + f.by * 600; tz = f.z + f.bz * 600; if (f.bk <= 0) f.mode = 0; }
    else { tx = S.x + f.off[0] * S.r; ty = S.y + f.off[1] * S.r * 0.5; tz = S.z + f.off[2] * S.r; if (d < S.r * 0.7 + 70) { f.mode = 1; f.bk = 1.6 + rnd(B) * 1.2; const a = rnd(B) * 6.28, e = (rnd(B) - 0.5) * 0.8; fwd(f, _f); f.bx = _f.x * 0.7 + Math.cos(a) * 0.5; f.by = _f.y * 0.5 + Math.sin(e); f.bz = _f.z * 0.7 + Math.sin(a) * 0.5; const l = Math.hypot(f.bx, f.by, f.bz); f.bx /= l; f.by /= l; f.bz /= l; } }
    tv = 1;
  } else if (home && !home.dead) { const a = B.t * 0.18 + f.ph; tx = home.x + Math.cos(a) * (home.r * 2.2); ty = home.y + Math.sin(a * 1.3) * 160; tz = home.z + Math.sin(a) * (home.r * 2.2); tv = 0.6; }
  else { f.hp -= dt * 2; if (f.hp <= 0) hurtFi(B, f, 99); tx = f.x + Math.sin(f.yaw) * 500; ty = f.y; tz = f.z + Math.cos(f.yaw) * 500; tv = 0.4; }
  const px = f.x, py = f.y, pz = f.z;
  steer(f, tx, ty, tz, C.v * (tv >= 1 ? 0.95 : tv) * (f.mode === 1 ? 1 : 1) * (sd === 0 && B.strat === "raid" ? 1.1 : 1), dt);
  f.vx = (f.x - px) / dt; f.vy = (f.y - py) / dt; f.vz = (f.z - pz) / dt;
  // 사격
  if ((f.cd -= dt) <= 0) {
    f.cd = FI_CD * (0.8 + rnd(B) * 0.5);
    fwd(f, _f); const bonus = sd === 0 && B.strat === "spear" ? 1.12 : 1;
    if (T && !T.dead) { const dx = T.x - f.x, dy = T.y - f.y, dz = T.z - f.z, d = Math.hypot(dx, dy, dz); if (d < FI_RNG && (dx * _f.x + dy * _f.y + dz * _f.z) / d > 0.93) { if (rnd(B) < 0.34) hurtFi(B, T, FI_DMG * 2.2 * bonus); if ((B.sk++ & 3) === 0) ev(B, { t: "fg", a: f.id, f: T.id, x: T.x, y: T.y, z: T.z, side: sd }); } }
    else if (S && !S.dead && f.mode === 0) { const dx = S.x - f.x, dy = S.y - f.y, dz = S.z - f.z, d = Math.hypot(dx, dy, dz); if (d < FI_RNG + S.r * 0.4 && (dx * _f.x + dy * _f.y + dz * _f.z) / d > 0.9) { hurt(B, S, FI_DMG * FI_VS_CAP * bonus * 1.6, null); if ((B.sk++ & 3) === 0) ev(B, { t: "fg", a: f.id, b: S.id, x: S.x, y: S.y, z: S.z, side: sd }); } }
  }
}
function launch(B, c, n) {
  for (let i = 0; i < n; i++) {
    fwd(c, _f); const a = rnd(B) * 6.28, f = { id: B.FI.length, side: c.side, k: "fi", home: c.id, x: c.x + _f.x * c.r * 0.5 + Math.cos(a) * c.r * 0.3, y: c.y + (rnd(B) - 0.5) * 40, z: c.z + _f.z * c.r * 0.5 + Math.sin(a) * c.r * 0.3, yaw: c.yaw, pit: 0, rol: 0, sp: 250, yr: 0, pr: 0, hp: CL.fi.hp, dead: 0, tT: rnd(B) * 0.5, tf: -1, tc: -1, cd: rnd(B) * 0.2, mode: 0, bk: 0, off: [rnd(B) - 0.5, rnd(B) - 0.5, rnd(B) - 0.5], ph: rnd(B) * 6.28, vx: 0, vy: 0, vz: 0, bx: 0, by: 0, bz: 0 };
    B.FI.push(f); c.fi++; c.fh--; ev(B, { t: "launch", id: f.id, side: c.side });
  }
}
// ── 증원 ──
function reinforce(B, sd, w) {
  const sg = sd ? -1 : 1, H = HOME[sd], z = (rnd(B) - 0.5) * 2200, f = mkFleet(B, sd, w.tpl, w.name || `증원 함대 ${B.F.filter((q) => q.side === sd && q.rein).length + 1}`, H[0] - sg * 900, (rnd(B) - 0.5) * 300, z, sd ? -PI / 2 : PI / 2, 1);
  f.mine = sd === 0 ? 1 : 0;
  for (const id of f.ships) ev(B, { t: "warp", id, side: sd });
}

// ── 지휘관 ──
//  계획 하나 = 함대마다 명령을 내린다(처음 몇 번은 모여서 나아간다). 명령은 도착(이동) · 표적 격파(공격)까지 이어지고, 교전 중이던 함대는 계획이 바뀌어도 대개 그대로 싸운다
function aiFleets(B, sd) { return B.F.filter((f) => f.side === sd && fleetAlive(B, f) && !(f.ord && f.ord.src === "me") && f.id !== 0); }
const fpos = (B, f) => { const p = fleetPos(B, f, _g); return [p.x, p.y, p.z]; };
function plan(B, C) {
  const sd = C.sd, K = C.K, sg = sd ? -1 : 1, me = aiFleets(B, sd); if (!me.length) return;
  const sta = B.S[sd ? B.foeSta : B.mySta], home = sta && !sta.dead ? sta : { x: HOME[sd][0], y: 0, z: 0 }, first = !C.hist.length;
  const W = Object.assign({}, FSTY[C.style].w), myP = power(B, sd), foeP = power(B, 1 - sd), rel = myP / Math.max(0.5, foeP);
  if (rel < 0.7) { W.defend *= 2.5; W.mass *= 1.6; W.assault *= 0.6; } else if (rel > 1.3) { W.assault *= 1.8; W.defend *= 0.4; } else W.defend *= 0.5;
  let threatened = false; if (sta && !sta.dead && sta.fc && sta.fc[0] && sta.fc[0].d < 2600) { W.defend *= 3; threatened = true; }
  if (B.t > B.dur * 0.65 && rel > 1) W.assault *= 1.6;
  const pk = Object.keys(W), pl = first ? "mass" : wpick(B, pk, pk.map((k) => W[k])); C.plan = pl; C.hist.push(pl);
  const cen = { x: 0, y: 0, z: 0 }; for (const f of me) { const p = fleetPos(B, f, _g); cen.x += p.x / me.length; cen.y += p.y / me.length; cen.z += p.z / me.length; }
  const foeMain = nearestFoeFleet(B, sd, cen.x, cen.y, cen.z, K.iq * 0.4);
  const keep = (f) => f.eng && f.ord && f.ord.k === "atk" && f.ord.tf >= 0 && B.F[f.ord.tf] && fleetAlive(B, B.F[f.ord.tf]) && rnd(B) < 0.7;
  const goal = () => (sd ? { k: "atk", tf: -1, tgt: B.me.id } : { k: "atk", tf: -1, tgt: B.foeSta });
  const atk = (f, tf) => { f.ord = Object.assign(tf ? { k: "atk", tf: tf.id, tgt: -1 } : goal(), { src: "ai", t: B.t }); };
  const mv = (f, x, y, z, then) => { f.ord = { k: "move", x, y, z, r0: 0, src: "ai", t: B.t, then: then || null }; };
  const atkNear = (f) => atk(f, nearestFoeFleet(B, sd, ...fpos(B, f), K.iq * 0.5));
  const thenAtk = (tf) => (tf ? { k: "atk", tf: tf.id, tgt: -1 } : goal());
  const flankPt = () => ({ x: -sg * 800 + (sd ? -1 : 1) * 0, y: (rnd(B) - 0.5) * 500, z: (rnd(B) < 0.5 ? 1 : -1) * 3000 });
  const stage = (f, i) => mv(f, sg * -1 * 0 + (sd ? 1600 : -1900) + (rnd(B) - 0.5) * 500, (rnd(B) - 0.5) * 300, ((i % 5) - 2) * 700 + (rnd(B) - 0.5) * 300, thenAtk(foeMain));
  if (pl === "assault") { for (const f of me) { if (keep(f)) continue; if (foeMain && rnd(B) < 0.55) atk(f, foeMain); else atkNear(f); } }
  else if (pl === "mass") { me.forEach((f, i) => stage(f, i)); }
  else if (pl === "defend") { for (const f of me) { if (keep(f)) continue; const fo = nearestFoeFleet(B, sd, home.x, 0, 0), p = fo && fleetPos(B, fo); if (fo && p && Math.hypot(p.x - home.x, p.z - home.z) < 3400) atk(f, fo); else mv(f, home.x + sg * 1100, (rnd(B) - 0.5) * 300, (rnd(B) - 0.5) * 1800); } }
  else if (pl === "raid") {
    const fast = me.slice().sort((a, b) => CL[B.S[b.lead].k].v - CL[B.S[a.lead].k].v).slice(0, Math.max(1, me.length >> 2));
    me.forEach((f, i) => { if (keep(f)) return; if (fast.includes(f)) { const fp = flankPt(), car = B.F.find((q) => q.side !== sd && fleetAlive(B, q) && q.ships.some((id) => B.S[id].k === "car" && !B.S[id].dead)); mv(f, fp.x, fp.y, fp.z, thenAtk(car || foeMain)); } else stage(f, i); });
  } else if (pl === "flank") {
    const ord = me.slice().sort((a, b) => fleetPower(B, b) - fleetPower(B, a)), f0 = ord[0], fp = flankPt(), ff = B.F.find((q) => q.side !== sd && fleetAlive(B, q) && q.ships.includes(sd ? B.me.id : B.foeFlag));
    mv(f0, fp.x, fp.y, fp.z, thenAtk(ff || foeMain)); ord.slice(1).forEach((f) => { if (!keep(f)) atk(f, foeMain); });
  }
  // 적 기함 함대는 뒤를 지킨다 (공세 · 집결이 아닐 때)
  if (sd === 1 && !["assault", "mass"].includes(pl)) { const ff = B.F.find((q) => q.side === 1 && q.ships.includes(B.foeFlag)); if (ff && fleetAlive(B, ff)) mv(ff, home.x - 1200, 0, (rnd(B) - 0.5) * 900); }
  // 양동: 한 함대가 엉뚱한 곳으로 향하다 방향을 바꾼다
  if (me.length > 3 && !first && !threatened && pl !== "defend" && rnd(B) < K.fnt * 0.45) { const f = me[(rnd(B) * me.length) | 0], fp = flankPt(); mv(f, fp.x * 0.6, fp.y, fp.z, thenAtk(foeMain)); }
  C.next = B.t + (first ? 38 : 34 + rnd(B) * 22) * K.rep;
}
function cmdTick(B, C) { if (B.t >= C.next) plan(B, C); }
// 모이는 계획: 충분히 모였으면 공세로
function massTick(B, C) {}

// ── 전투를 dt 초 진행한다 ──
export function step(B, dt) {
  if (B.over) return;
  B.t += dt;
  // 증원
  for (const sd of [0, 1]) { const q = B.rq[sd]; while (q.length && B.t >= q[0].t) reinforce(B, sd, q.shift()); }
  // 지휘관
  cmdTick(B, B.ac); cmdTick(B, B.fc);
  // 우리 기함 조종
  playerStep(B, B.me, dt);
  // 함대 · 함선
  for (const f of B.F) fleetStep(B, f, dt);
  const sK = (sd) => (sd === 0 && B.strat === "wall" ? 2 : 1);
  for (const s of B.S) {
    if (s.dead) continue;
    if (s.warp > 0) { s.warp -= dt; continue; }
    const C = CL[s.k];
    if ((s.fT -= dt) <= 0) { s.fT = 0.5 + rnd(B) * 0.3; refoe(B, s); }
    if (s.k !== "sta" && !s.me && s.fl >= 0) { const f = B.F[s.fl]; if (f.lead !== s.id) followStep(B, s, dt, f.side === 0 && B.strat === "raid" ? 1.18 : 1); else if (B.auto === undefined) { /* 대장은 fleetStep 이 몬다 */ } }
    // 보호막 재생 · 정거장 수리
    s.shT += dt; if (s.shT > 5 && s.sh < s.shM) s.sh = Math.min(s.shM, s.sh + s.shM * 0.025 * sK(s.side) * dt);
    if (s.k !== "sta" && s.hp < s.hpM) { const st = B.S[s.side ? B.foeSta : B.mySta]; if (st && !st.dead && Math.hypot(st.x - s.x, st.y - s.y, st.z - s.z) < 800) s.hp = Math.min(s.hpM, s.hp + s.hpM * 0.012 * dt); }
    // 주포
    if (C.bm) {
      if (s.bT > 0) { s.bT -= dt; beamTick(B, s, dt); if (s.bT <= 0) { s.bT = 0; s.bc = 0; } }
      else {
        const bm = C.bm; s.bc = Math.min(1, s.bc + dt / bm.chg);
        if (!s.me && s.bc >= 1) {   // 자동 사격: 사거리 안의 대형함 가운데 가장 가까운 것
          const e = s.fc[0] && B.S[s.fc[0].id]; if (e && s.fc[0].d < bm.rng * 0.95) { fwd(s, _f); const dx = e.x - s.x, dy = e.y - s.y, dz = e.z - s.z, d = s.fc[0].d; if ((dx * _f.x + dy * _f.y + dz * _f.z) / d > (s.k === "sta" ? -1 : -0.2)) { s.bT = bm.dur; s.bt = e.id; s.bdmg = 1; ev(B, { t: "beam", id: s.id, big: s.k === "flag" || s.k === "sta" ? 1.6 : s.k === "bat" ? 1.2 : 1 }); } }
        }
      }
    }
    fireTurrets(B, s, dt); if (C.ms && !s.me) fireMissiles(B, s, dt);
    if (s.k === "car") {
      if (s.fh > 0 && s.fi < C.hang && (s.lcd -= dt) <= 0 && (s.fc[0] && s.fc[0].d < 3200 || s.ff.length || B.t < 2)) { s.lcd = 0.5; launch(B, s, 2); }
      if (s.fh + s.fi < C.hang && (s.rcd -= dt) <= 0) { s.rcd = 3.5; s.fh++; }
    }
  }
  for (const f of B.FI) if (!f.dead) fighterStep(B, f, dt);
  // 전투기 정리 (죽은 것은 목록에서 빼지 않는다 — id 가 번호이므로 가끔 한꺼번에 줄인다)
  if (B.FI.length > 400 && B.t - (B.fiClean || 0) > 20) { B.fiClean = B.t; /* id 유지를 위해 비우지 않는다 */ }
  missileStep(B, dt);
  // 전력 · 승패
  B.pwA = ratio(B, 0); B.pwE = ratio(B, 1);
  winCheck(B);
}
function playerStep(B, s, dt) {
  if (s.dead) return; const C = CL.flag, I = B.in;
  if (!B.auto) {
    s.thr = clamp(s.thr + I.dthr * dt * 0.6, -0.3, 1); I.dthr = 0;
    const lg = Math.min(1, dt / C.lag);
    s.yr += (clamp(I.yaw, -1, 1) * C.tr - s.yr) * lg; s.pr += (clamp(I.pit, -1, 1) * C.tr * 0.75 - s.pr) * lg;
    advance(s, s.thr * C.v * (B.strat === "raid" ? 1.18 : 1), dt);
  } else {
    // 자동 조종(시험 · 봇): 아군 대형함의 중심에서 조금 앞에 서서 가장 가까운 대형함을 향한다
    let cx = 0, cy = 0, cz = 0, n = 0; for (const q of B.S) if (!q.dead && q.side === 0 && q !== s && isCap(q) && q.k !== "des") { cx += q.x; cy += q.y; cz += q.z; n++; }
    if (n) { cx /= n; cy /= n; cz /= n; } else { cx = s.x; cy = s.y; cz = s.z; }
    const e = s.fc[0] && B.S[s.fc[0].id] || B.S[B.foeFlag];
    if (e && !e.dead) {
      const d = Math.hypot(e.x - s.x, e.y - s.y, e.z - s.z), hx = e.x - cx, hz = e.z - cz, hl = Math.hypot(hx, hz) || 1, gx = cx + (hx / hl) * 450, gz = cz + (hz / hl) * 450, gd = Math.hypot(gx - s.x, gz - s.z);
      if (s.fc[0] && d < 1650) steer(s, e.x, e.y, e.z, C.v * 0.12, dt, 1); else steer(s, gx, cy, gz, gd > 300 ? C.v * 0.75 : C.v * 0.2, dt, 1);
    }
  }
  // 미사일: 누르면 잠근 적(없으면 가장 가까운 적)에게 일제 사격
  if (s.mcd > 0) s.mcd -= dt;
  if (I.msl) { I.msl = 0; const t = B.lock >= 0 && B.S[B.lock] && !B.S[B.lock].dead ? B.S[B.lock] : s.fc[0] && B.S[s.fc[0].id]; if (s.mcd <= 0 && t && B.M.length < 140) { s.mcd = CL.flag.ms.cd; launchMsl(B, s, t); } }
  // 주포: 충전은 자동 · 누르면 발사 (절반 넘게 찼을 때부터 · 덜 찬 만큼 약하다)
  if (s.bT > 0) return;
  let ok = I.fire && s.bc >= 0.5 && C.bm;
  if (ok && B.auto) { const e = s.fc[0] && B.S[s.fc[0].id]; if (!e) ok = false; else { fwd(s, _f); const d = s.fc[0].d; ok = d < C.bm.rng * 0.95 && (((e.x - s.x) * _f.x + (e.y - s.y) * _f.y + (e.z - s.z) * _f.z) / d) > 0.985; } }
  if (ok) { s.bT = C.bm.dur; s.bdmg = s.bc; s.bt = -1; ev(B, { t: "beam", id: s.id, big: 1.9 * (0.6 + 0.4 * s.bc) }); }
}
// 우리 기함의 주포를 쏜다(UI 가 누르는 순간 한 번)
export function fireMain(B) { B.in.fire = 1; }
export const mslReady = (B) => B.me.mcd <= 0;
function winCheck(B) {
  const me = B.me, T = B.t;
  if (B.over) return;
  const a = B.pwA, e = B.pwE;
  if (me.dead) { B.over = { win: false, why: "flag" }; return; }
  if (B.obj === "flag" && B.S[B.foeFlag].dead) B.over = { win: true, why: "flag" };
  else if (B.obj === "fort" && B.S[B.foeSta].dead) B.over = { win: true, why: "fort" };
  else if (B.obj === "fleet" && e < 0.16) B.over = { win: true, why: "fleet" };
  else if (e < 0.05 && !B.rq[1].length) B.over = { win: true, why: "fleet" };
  else if (a < 0.1 && !B.rq[0].length) B.over = { win: false, why: "collapse" };
  else if (T >= B.dur) B.over = { win: a > e, why: "time" };
}

// ── 판 끝 정산 ──
//  돌려주는 값 = { p, win, why, took(점령), over("" | "win" | "lose"), goals(이번에 달성한 수), goalList, tiers, lives, t, con }
export function goalTick(B, st) {
  const win = B.over && B.over.win, left = B.dur - B.t;
  for (const g of B.goals) {
    const v = g.k === "kill" ? B.kills : g.k === "mkill" ? B.mkill : g.k === "ace" ? B.aces : g.k === "keep" ? (win && B.lost <= g.n ? 1 : 0) : g.k === "fast" ? (win && left >= 180 ? 1 : 0) : g.k === "hull" ? (win && B.me.hp >= B.me.hpM * 0.6 ? 1 : 0) : 0;
    g.v = v; if (!g.ok && v >= (g.k === "keep" || g.k === "fast" || g.k === "hull" ? 1 : g.n)) g.ok = 1;
  }
}
export function finishBattle(st, B) {
  const T = st.th; if (!T || !B.over || T.closed) return null;
  T.closed = 1; goalTick(B, st);
  const p = T.p, win = B.over.win, got = B.goals.filter((g) => g.ok).length, tiers = [];
  st.goals += got;
  while (st.tier < GOAL_TIERS.length && st.goals >= GOAL_TIERS[st.tier][0]) tiers.push(GOAL_TIERS[st.tier++][1]);
  if (win) { st.done[p] = 1; st.stats.won++; if (conquered(st) === 7) st.over = "win"; }
  else { st.lives--; st.stats.lost++; st.tries[p]++; if (st.lives <= 0) st.over = "lose"; }
  const rep = { p, win, why: B.over.why, took: win, over: st.over, goals: got, goalList: B.goals.map((g) => ({ k: g.k, n: g.n, ok: g.ok })), tiers, lives: st.lives, t: Math.round(B.t), obj: B.obj, kills: B.kills, lost: B.lost, ratio: [Math.round(B.pwA * 100), Math.round(B.pwE * 100)],
    con: { kill: B.mkill, dmg: Math.round(B.mdmg), units: Math.round(Math.min(10, B.mkill + B.mdmg / 4000 + B.aces) * 10) / 10 } };
  st.at = -1; st.th = null;
  return rep;
}

// ── 시험·봇 ──
// 우리 기함 자동 조종 + 함대 명령을 주는 봇으로 끝까지 돌린다. bot(B) 를 주면 1초마다 부른다
export function runToEnd(st, bot, dt = 0.25) {
  const T = st.th; if (!T.strat) choose(st, T.strats[0]);
  const B = makeBattle(st); B.auto = 1; B.in.fire = 1; let acc = 0;
  while (!B.over) { step(B, dt); if (bot && (acc += dt) >= 1) { acc = 0; bot(B); } B.ev.length = 0; }
  return B;
}
