// 격납고 경제: 포인트 · 퀘스트(일일/주간) · 업적 · 상점(외형·테마·효과) · 파츠(슬롯별 부품 교체 + 부품별 단계 업그레이드) · 스킬 강화
// 저장: records.gp = { pts, earned, owned:{}, eq:{}, parts:{slot:{v, lv:{부품:단계}}}, own:{slot:[부품]}, sk:{스킬:레벨}, stat:{}, ach:{}, daily:{key,list}, weekly:{key,list},
//                       md: 훈장 🎖 (Lv.11~20 강화), drops:[{t, kind, v, g, pts?}] (임무 보상 기록, 최근 30개),
//                       sp: 스킬 포인트 잔액, spb: 지금까지 산 SP 개수(값이 오른다), skf:{스킬:[Lv2, Lv3, Lv5 분기 0|1]},
//                       stars:{"슬롯.부품": ★0~5}, mats:{"슬롯.부품": 강화 재료(중복 파츠) 개수} }   (stars·mats 가 없던 옛 저장은 0 으로)
//   pl: 파일럿 { xp, pt:{사격·기동·내구·집중·회복 단계} } (없던 옛 저장은 Lv.1 · 능력치 0 으로 — pilotFix),
//  (옛 ox:{} · skox:{} 한계 돌파 기록은 migrate 에서 훈장으로 돌려주고 지운다)
// 등급(일반~전설)·가격·등급 보너스·임무 보상 확률은 grades.js
import { records, save, saveSoon, settings } from "./config.js";
import * as GR from "./grades.js";
import { SKILLS, SKILL_DEF, SKILL_MAX, SKILL_FORK_LV, SKILL_MS_LV, SKILL_SP_MAX, SKILL_TIER_SP, SKILL_TIER_PTS, skillStat, skillRows, skillMilestone, skillDesc, skillFork, skillMs, skillOpts } from "./skilldefs.js";

// ── 저장 상태 ──
let checked = null;   // 마지막으로 점검한 저장 객체 (옛 형식은 한 번만 고친다)
function S() {
  if (!records.gp || typeof records.gp !== "object" || Array.isArray(records.gp)) {
    records.gp = { pts: 300, earned: 0, owned: {}, eq: {}, parts: {}, own: {}, sk: {}, stat: {}, ach: {}, daily: null, weekly: null };
    // 격납고 이전에 이미 쓰던 외형은 그대로 쓸 수 있게
    const d = settings.drone, o = records.gp.owned;
    o[`frame:${d.frame}`] = o[`canopy:${d.canopy}`] = o[`skin:${d.skin}`] = o[`led:${d.ledMode}`] = o[`trail:${d.trail}`] = 1;
  }
  if (checked !== records.gp) { checked = records.gp; try { migrate(checked); } catch (_) { checked.parts = {}; checked.own = {}; checked.sk = {}; checked.skf = {}; } }
  if (pilotChecked !== records.gp) { pilotChecked = records.gp; pilotFix(records.gp); if (records.gp.pl.acct && typeof window !== "undefined") setTimeout(() => acctSync(), 2500); }   // 로그인 상태면 시작할 때 한 번 맞춘다
  return records.gp;
}
let pilotChecked = null;
// 옛 저장 → 지금 형식. 옛 파츠는 슬롯마다 단계가 하나({v, lv:숫자}) 였다: 그 단계를 같은 슬롯의 기본 부품(과 쓰던 부품)에 넘긴다.
// 옛 "아이템 모듈" 슬롯은 "실드 발생기" 로 이어진다. 어떤 값이 와도 던지지 않는다
function migrate(s) {
  const obj = (v) => v && typeof v === "object" && !Array.isArray(v);
  for (const k of ["owned", "eq", "parts", "own", "sk", "stat", "ach", "skf", "stars", "mats"]) if (!obj(s[k])) s[k] = {};
  for (const k of ["stars", "mats"]) for (const [id, n] of Object.entries(s[k])) {
    const [slot, v] = id.split("."), x = Math.floor(+n) || 0;
    if (!PARTS[slot] || !PARTS[slot].variants[v] || x <= 0) delete s[k][id]; else s[k][id] = k === "stars" ? Math.min(GR.STAR_MAX, x) : Math.min(999, x);
  }
  if (!Array.isArray(s.drops)) s.drops = [];
  s.pend = (Array.isArray(s.pend) ? s.pend : []).filter((p) => obj(p) && typeof p.kind === "string" && p.kind.startsWith("part.") && PARTS[p.kind.slice(5)] && PARTS[p.kind.slice(5)].variants[p.v]).slice(0, 2).map((p) => ({ kind: p.kind, v: p.v, g: GR.partGrade(p.kind.slice(5), p.v), rr: p.rr ? 1 : 0, up: p.up ? 1 : 0 }));
  s.drops = s.drops.filter((d) => obj(d) && typeof d.kind === "string").slice(-30);
  if (!(s.md >= 0)) s.md = 0;
  if (!(s.pts >= 0)) s.pts = 0;
  if (!(s.earned >= 0)) s.earned = 0;
  if (s.parts.module !== undefined) { if (s.parts.shield === undefined) s.parts.shield = s.parts.module; delete s.parts.module; }
  if (s.own.module !== undefined) { s.own.shield = [...(Array.isArray(s.own.shield) ? s.own.shield : []), ...(Array.isArray(s.own.module) ? s.own.module : [])]; delete s.own.module; }
  for (const slot of Object.keys(s.own)) if (!Array.isArray(s.own[slot])) s.own[slot] = [];
  for (const slot of Object.keys(s.parts)) {
    const p = s.parts[slot], Pt = PARTS[slot];
    if (!Pt || !obj(p)) { delete s.parts[slot]; continue; }
    const v = Pt.variants[p.v] ? p.v : "std", lv = {};
    if (obj(p.lv)) { for (const [k, n] of Object.entries(p.lv)) if (Pt.variants[k]) lv[k] = Math.max(0, Math.min(GR.PART_MAX, Math.floor(+n) || 0)); }
    else { const n = Math.max(0, Math.min(5, Math.floor(+p.lv) || 0)); if (n) { lv.std = n; if (v !== "std") lv[v] = n; } }
    s.parts[slot] = { v, lv };
  }
  for (const id of Object.keys(s.sk)) { const n = Math.floor(+s.sk[id]) || 1; s.sk[id] = Math.max(1, Math.min(SKILL_MAX, n)); }
  // 한계 돌파 폐지 (파츠 Lv.20 · 스킬 Lv.20 으로 흡수): 파츠(ox)·스킬(skox) 돌파에 쓴 훈장을 모두 돌려주고 기록을 지운다
  //  (+1·+2·+3 에 1·2·3개 → +n 이면 n(n+1)/2 개). 지우고 나면 다시 돌지 않는다
  for (const key of ["ox", "skox"]) {
    if (s[key] === undefined) continue;
    if (obj(s[key])) for (const v of Object.values(s[key])) { const n = Math.max(0, Math.min(3, Math.floor(+v) || 0)); s.md += (n * (n + 1)) / 2; }
    delete s[key];
  }
  // 스킬 트리: 옛 저장(레벨만 있던 때)은 이미 산 단계를 그대로 두고 (그만큼 SP 를 쓴 것으로 친다) 분기는 모두 A 로
  if (!(s.sp >= 0)) s.sp = 0; s.sp = Math.floor(s.sp);
  if (!(s.spb >= 0)) s.spb = 0; s.spb = Math.floor(s.spb);
  for (const id of Object.keys(s.skf)) if (!SKILLS[id]) delete s.skf[id];
  for (const id of Object.keys(SKILLS)) {
    const f = s.skf[id], ok = Array.isArray(f) ? f : [];
    if (f !== undefined || (s.sk[id] || 1) >= 2) s.skf[id] = SKILL_FORK_LV.map((_, i) => (ok[i] === 1 ? 1 : 0));
  }
}
export const points = () => S().pts;
let listeners = [];
export const onChange = (f) => listeners.push(f);
function changed() { save(); for (const f of listeners) f(); acctPoke(); }
let toastFn = null;   // 비행 중 알림 (세션 HUD)
export const setToast = (f) => (toastFn = f);
function notify(text, color = "#ffd24a") { if (toastFn) toastFn(text, color); pending.push({ text, color }); if (pending.length > 12) pending.shift(); }
const pending = [];
export const takeNotices = () => pending.splice(0);
// 지난 결과 화면 뒤로 모인 포인트 · 훈장 (결과 화면 보상 카드)
let gain = { pts: 0, md: 0, xp: 0, lv0: 0 };
export const takeGains = () => { const g = gain; gain = { pts: 0, md: 0, xp: 0, lv0: 0 }; g.xp = Math.round(g.xp); g.lv1 = pilotLv(); return g; };

export function addPoints(n, why) {
  const s = S();
  s.pts += n; s.earned += n; gain.pts += n;
  if (n > 0) pilotXpAdd(n * PXP_PTS);   // 포인트를 번 만큼 파일럿 경험치도
  changed();
  if (why) notify(`+${n}P  ${why}`);
}
export function spend(n) {
  const s = S();
  if (s.pts < n) return false;
  s.pts -= n; changed();
  return true;
}

// ── 퀘스트 ──
// ev: 이벤트 이름, n: 목표치. 진행은 ev() 로 쌓인다
const DAILY_POOL = [
  { id: "d_kill", ev: "kill", n: 12, pts: 120, text: "적 기체 12대 격추" },
  { id: "d_gate", ev: "gate", n: 40, pts: 100, text: "레이스 게이트 40개 통과" },
  { id: "d_trick", ev: "trick", n: 15, pts: 100, text: "트릭 15회 성공" },
  { id: "d_fly", ev: "fly", n: 300, pts: 80, text: "비행 5분", unit: "s" },
  { id: "d_item", ev: "item", n: 6, pts: 90, text: "아이템 6회 사용" },
  { id: "d_missile", ev: "missileHit", n: 6, pts: 110, text: "미사일 6발 명중" },
  { id: "d_stars", ev: "stars", n: 5, pts: 120, text: "별 5개 획득" },
  { id: "d_finish", ev: "finish", n: 3, pts: 90, text: "게임 3판 완료" },
  { id: "d_win", ev: "win", n: 2, pts: 120, text: "2번 승리(1위·임무 성공)" },
  { id: "d_turret", ev: "turret", n: 4, pts: 100, text: "포탑·지상 유닛 4개 파괴" },
  { id: "d_capture", ev: "capture", n: 3, pts: 120, text: "점령전 거점 3회 점령" },
  { id: "d_track", ev: "trackGood", n: 1, pts: 90, text: "트래킹 별 2개 이상 1회" },
];
const WEEKLY_POOL = [
  { id: "w_kill", ev: "kill", n: 80, pts: 600, text: "적 기체 80대 격추" },
  { id: "w_boss", ev: "boss", n: 3, pts: 600, text: "보스·중간 보스 3기 격파" },
  { id: "w_story", ev: "story", n: 4, pts: 700, text: "스토리 단계 4개 클리어" },
  { id: "w_gate", ev: "gate", n: 250, pts: 500, text: "레이스 게이트 250개 통과" },
  { id: "w_trick", ev: "trick", n: 100, pts: 500, text: "트릭 100회 성공" },
  { id: "w_fly", ev: "fly", n: 2400, pts: 500, text: "비행 40분", unit: "s" },
  { id: "w_stars", ev: "stars", n: 30, pts: 600, text: "별 30개 획득" },
  { id: "w_lesson", ev: "lesson", n: 3, pts: 500, text: "비행훈련 과목 3개 통과" },
  { id: "w_win", ev: "win", n: 10, pts: 650, text: "10번 승리" },
];
export const DAILY_BONUS = 150, WEEKLY_BONUS = 800;

function dayKey(d = new Date()) { return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; }
function weekKey(d = new Date()) {
  const t = new Date(d.getFullYear(), d.getMonth(), d.getDate()), dow = (t.getDay() + 6) % 7;
  t.setDate(t.getDate() - dow);   // 그 주 월요일
  return "W" + dayKey(t);
}
function seeded(key) { let h = 2166136261; for (const c of key) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909)) >>> 0) / 4294967296; }
function pick(pool, n, key) {
  const r = seeded(key), a = [...pool];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a.slice(0, n).map((q) => ({ id: q.id, prog: 0, done: false }));
}
export function quests() {
  const s = S(), dk = dayKey(), wk = weekKey();
  let dirty = false;
  if (!s.daily || s.daily.key !== dk) { s.daily = { key: dk, list: pick(DAILY_POOL, 3, dk), bonus: false }; dirty = true; }
  if (!s.weekly || s.weekly.key !== wk) { s.weekly = { key: wk, list: pick(WEEKLY_POOL, 3, wk), bonus: false }; dirty = true; }
  if (dirty) save();
  const full = (q, pool) => Object.assign({}, pool.find((p) => p.id === q.id), q);
  return { daily: s.daily.list.map((q) => full(q, DAILY_POOL)), weekly: s.weekly.list.map((q) => full(q, WEEKLY_POOL)), dailyBonus: s.daily.bonus, weeklyBonus: s.weekly.bonus };
}
// 다음 초기화까지 남은 시간(ms)
export function resetIn() {
  const now = new Date(), tom = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const mon = new Date(now.getFullYear(), now.getMonth(), now.getDate() + (8 - ((now.getDay() + 6) % 7 + 1)));
  return { daily: tom - now, weekly: mon - now };
}

// ── 업적: 누적 기록이 단계를 넘을 때마다 포인트 ──
export const ACH = [
  { id: "kill", name: "격추왕", ev: "kill", tiers: [10, 50, 200, 600, 1500], pts: [100, 250, 500, 900, 1500], unit: "대" },
  { id: "gate", name: "게이트 러너", ev: "gate", tiers: [50, 300, 1000, 3000], pts: [100, 250, 500, 1000], unit: "개" },
  { id: "trick", name: "곡예사", ev: "trick", tiers: [30, 200, 800, 2500], pts: [100, 250, 500, 1000], unit: "회" },
  { id: "fly", name: "하늘의 시간", ev: "fly", tiers: [600, 3600, 14400, 36000], pts: [100, 300, 600, 1200], unit: "분", div: 60 },
  { id: "stars", name: "별 수집가", ev: "stars", tiers: [10, 50, 150, 400], pts: [150, 300, 600, 1200], unit: "개" },
  { id: "boss", name: "거인 사냥꾼", ev: "boss", tiers: [1, 5, 15, 40], pts: [150, 300, 600, 1200], unit: "기" },
  { id: "story", name: "이야기꾼", ev: "story", tiers: [5, 15, 30, 55], pts: [200, 400, 800, 1500], unit: "단계" },
  { id: "missile", name: "명사수", ev: "missileHit", tiers: [10, 60, 250, 800], pts: [100, 250, 500, 1000], unit: "발" },
  { id: "capture", name: "정복자", ev: "capture", tiers: [5, 30, 120], pts: [150, 400, 900], unit: "회" },
  { id: "item", name: "아이템 장인", ev: "item", tiers: [10, 80, 300], pts: [100, 250, 600], unit: "회" },
];
export function achState(a) {
  const s = S(), v = s.stat[a.ev] || 0, got = s.ach[a.id] || 0;
  return { v, got, next: a.tiers[got], max: got >= a.tiers.length };
}

// ── 이벤트: 게임 곳곳에서 호출 ──
export function ev(name, n = 1) {
  if (!n) return;
  const s = S();
  s.stat[name] = (s.stat[name] || 0) + n;
  if (PXP_EV[name]) pilotXpAdd(PXP_EV[name] * n);
  const q = quests();
  let any = false;
  for (const [key, bonus, label, pool, list] of [["daily", DAILY_BONUS, "일일", DAILY_POOL, s.daily.list], ["weekly", WEEKLY_BONUS, "주간", WEEKLY_POOL, s.weekly.list]]) {
    for (const it of list) {
      if (it.done) continue;
      const def = pool.find((p) => p.id === it.id);
      if (def.ev !== name) continue;
      it.prog = Math.min(def.n, it.prog + n); any = true;
      if (it.prog >= def.n) { it.done = true; addPoints(def.pts, `${label} 퀘스트 달성 · ${def.text}`); }
    }
    const box = s[key];
    if (!box.bonus && list.every((x) => x.done)) { box.bonus = true; addPoints(bonus, `${label} 퀘스트 모두 달성 보너스`); }
  }
  for (const a of ACH) {
    if (a.ev !== name) continue;
    let got = s.ach[a.id] || 0;
    while (got < a.tiers.length && s.stat[name] >= a.tiers[got]) { addPoints(a.pts[got], `업적 「${a.name}」 ${got + 1}단계`); got++; s.ach[a.id] = got; any = true; }
  }
  if (any) saveSoon();
  else if (Math.random() < 0.05) saveSoon();   // 비행 시간 같은 잦은 이벤트는 가끔만 저장
  void q;
}

// 게임 한 판이 끝났을 때: 결과 보상
export function onResult(cfg, r) {
  const stars = r.stars || 0, win = r.win !== false && (r.win === true || stars > 0);
  let pts = 25 + stars * 15 + (r.win ? 25 : 0);
  if (cfg.mode === "training") pts = 20 + stars * 10;
  const lines = [{ label: "기본 보상", value: `+${25 + (cfg.mode === "training" ? -5 : 0)}P` }];
  if (stars) lines.push({ label: `별 ${stars}개`, value: `+${stars * (cfg.mode === "training" ? 10 : 15)}P` });
  if (r.win && cfg.mode !== "training") lines.push({ label: "승리", value: "+25P" });
  if (r.story && r.story.passed && r.story.first) { pts += 100; lines.push({ label: "스토리 첫 클리어", value: "+100P" }); }
  // 돌파 작전: 단계가 오를수록 보상 포인트도 오른다 (작전 1 승리 +50 → 작전 15 승리 +1,500, 첫 승리는 그 절반을 더, 실패해도 단계 비례 약간)
  if (cfg.mode === "strike" && r.strikeOp) {
    const TK = STRIKE_TIER_PTS[r.strikeTier] || 1, TN = { hard: "하드 ", hell: "헬 " }[r.strikeTier] || "";   // 난이도 포인트 배율 (하드 ×1.5 · 헬 ×2.2)
    const n = r.strikeOp, k = Math.round((50 + (n - 1) * 100 + (n >= 13 ? 50 : 0)) * TK);
    const sw = !!r.strikeWin, add = sw ? k : Math.round(k * 0.2);
    pts += add; lines.push({ label: `${TN}미션 ${n} ${sw ? "승리" : "참가"}`, value: `+${add}P` });
    if (sw && r.strikeFirst) { const f = Math.round(k * 0.5); pts += f; lines.push({ label: "미션 첫 승리", value: `+${f}P` }); }
  }
  addPoints(pts);
  ev("finish");
  if (win) ev("win");
  if (stars) ev("stars", stars);
  if (cfg.mode === "tracking" && stars >= 2) ev("trackGood");
  if (r.story && r.story.passed && r.story.first) ev("story");
  if (r.training && r.training.passed) ev("lesson");
  claimParts();   // 지난 판에서 못 받은 파츠가 있으면 먼저 받는다
  const reward = win && cfg.mode !== "training" && !cfg.training;
  const look = reward ? rollLookDrop(cfg, r) : null;
  const parts = reward ? rollParts(cfg, r) : [];
  const gift = r.strikeGift ? { t: Date.now(), kind: r.strikeGift.kind, v: r.strikeGift.v, g: gradeOf(r.strikeGift.kind, r.strikeGift.v), gift: 1 } : null;   // 하드·헬 진영 완주 전용 외형 (strike.js 가 이미 지급 — 카드로 보여 준다)
  if (gift) lines.push({ label: "진영 완주 전용 외형", value: r.strikeGift.name });
  const drops = [...(gift ? [gift] : []), ...(look ? [look] : [])];
  return { pts, lines, notices: takeNotices(), got: takeGains(), drop: look, drops, parts: parts.length ? parts : null };
}

// ── 돌파 작전 난이도 보상 ──
// 포인트 배율 (strikerun.js TIERS.pts 와 같게)
export const STRIKE_TIER_PTS = { normal: 1, hard: 1.5, hell: 2.2 };
// 함대전 포인트(fleetwarui.js 가 준다 — 정복 때는 파츠 하나도 고른다): 난이도 배율 · 한 판(패/승, 행성이 바깥일수록 ×(1 + 0.2 × 순번)) · 행성 점령(×(1 + 0.25 × 순번)) · 태양계 정복(한 번)
export const FW_PTS_K = { easy: 0.8, normal: 1, mid: 1.2, hard: 1.4 };
export const FW_ROUND_PTS = [60, 220], FW_PLANET_PTS = 500, FW_WIN_PTS = 5000;
// 진영 완주 전용 외형: 하드 15미션 → 그 진영의 꼬리빛, 헬 15미션 → 그 진영의 스킨. 상점에서 살 수 없고 임무 보상으로도 나오지 않는다
//  (LED 는 넣지 않았다 — 꼬리빛은 한 가지 색으로 고르게 남고, 스킨의 빛나는 줄은 늘 같은 밝기다. 깜빡임 없음)
export const STRIKE_GIFTS = {
  "earth:hard": { kind: "trail", v: "#ffc46a", name: "귀환 금빛", how: "돌파 작전 지구 하드 완주" },
  "machine:hard": { kind: "trail", v: "#ff4a4a", name: "용광로 불씨", how: "돌파 작전 기계제국 하드 완주" },
  "ail:hard": { kind: "trail", v: "#b98cff", name: "어미별 보라", how: "돌파 작전 에일 하드 완주" },
  "earth:hell": { kind: "skin", v: "homeline", name: "귀환선", how: "돌파 작전 지구 헬 완주" },
  "machine:hell": { kind: "skin", v: "forge", name: "용광로", how: "돌파 작전 기계제국 헬 완주" },
  "ail:hell": { kind: "skin", v: "chorus", name: "합창", how: "돌파 작전 에일 헬 완주" },
};
const GIFT_OF = {}; for (const g of Object.values(STRIKE_GIFTS)) GIFT_OF[`${g.kind}:${g.v}`] = g;
export const giftInfo = (kind, v) => GIFT_OF[`${kind}:${v}`] || null;   // 전용 외형이면 { name, how }
// 지급 (이미 가졌으면 null). 반환 { kind, v, name }
export function grantStrikeGift(camp, tier) {
  const g = STRIKE_GIFTS[`${camp}:${tier}`];
  if (!g || owns(g.kind, g.v)) return null;
  S().owned[`${g.kind}:${g.v}`] = 1; changed();
  notify(`전용 외형 「${g.name}」 획득 — ${g.how}`, "#ffd24a");
  return { kind: g.kind, v: g.v, name: g.name };
}

// ── 임무 보상: 승리하면 외형 또는 파츠 하나 (확률·등급표는 grades.js "파츠 보상 · ★ 강화") ──
//  외형: 아직 없는 것만. 그 등급을 다 가졌으면 포인트로
//  파츠(기본 부품 제외): 가진 부품도 나온다 → 그 부품 강화 재료 +1 (dup). ★5 이거나 남은 ★ 를 다 올릴 재료가 있으면 포인트로 (max)
//  나눔: 아직 없는 외형이 남아 있으면 외형 50% · 파츠 50% (GR.PART_SHARE), 외형을 다 모았으면 늘 파츠
// 반환 { kind, v, g } 새 장비 · { kind:"part.슬롯", v, g, dup:1, mats } 강화 재료 · { kind:"part.슬롯", v, g, dup:1, max:1, pts } 포인트로 바뀐 중복 ·
//      { kind:"pts", g, pts } (외형 등급을 다 가져 포인트로) · null (꽝)
export function dropPool(g) {
  const out = [];
  for (const kind of GR.LOOK_BONUS_KINDS) for (const [v, p] of Object.entries(SHOP[kind].items)) if (p > 0 && gradeOf(kind, v) === g && !owns(kind, v) && !giftInfo(kind, v)) out.push({ kind, v });   // 돌파 작전 전용 외형은 뽑히지 않는다
  return out;
}
export function partPool(g) {
  const out = [];
  for (const slot of SLOTS) for (const [v, V] of Object.entries(PARTS[slot].variants)) if (V.price > 0 && GR.partGrade(slot, v) === g) out.push({ kind: `part.${slot}`, v });
  return out;
}
const lookLeft = () => [1, 2, 3, 4].some((g) => dropPool(g).length) || dropPool(0).length > 0;
export function rollDrop(cfg = {}, r = {}, rand = Math.random) {
  const L = GR.dropLuck(cfg, r);
  if (rand() >= GR.dropChance(L)) return null;
  const part = !lookLeft() || rand() < GR.PART_SHARE;
  return part ? grantPart(GR.rollPartGrade(L, rand), rand) : grantDrop(GR.rollGrade(L, rand), rand);
}
function logDrop(d) { const s = S(); s.drops.push(d); if (s.drops.length > 30) s.drops.splice(0, s.drops.length - 30); changed(); return d; }
// 외형 보상 (그 등급 외형을 다 가졌으면 포인트)
export function grantDrop(g, rand = Math.random) {
  const s = S(), pool = dropPool(g), t = Date.now();
  if (pool.length) {
    const it = pool[Math.floor(rand() * pool.length) % pool.length];
    s.owned[`${it.kind}:${it.v}`] = 1;
    return logDrop({ t, kind: it.kind, v: it.v, g });
  }
  const pts = Math.round((GR.LOOK_PRICE[g] * GR.REFUND_K) / 10) * 10;
  s.pts += pts; s.earned += pts;
  return logDrop({ t, kind: "pts", v: "", g, pts });
}
// 파츠 보상: 그 등급 부품 중 하나 (가졌으면 강화 재료 · 더 쓸 데 없으면 포인트). slot·v 를 주면 그 부품으로 (시험용)
export function grantPart(g, rand = Math.random, pick = null) {
  const s = S(), t = Date.now();
  const pool = pick ? [pick] : partPool(g);
  if (!pool.length) return grantDrop(g, rand);
  const it = pool[Math.floor(rand() * pool.length) % pool.length], slot = it.kind.slice(5), v = it.v;
  g = GR.partGrade(slot, v);
  if (!variantOwns(slot, v)) { (s.own[slot] = Array.isArray(s.own[slot]) ? s.own[slot] : []).push(v); return logDrop({ t, kind: it.kind, v, g }); }
  const id = `${slot}.${v}`;
  if (partMats(slot, v) >= GR.starMatsLeft(partStars(slot, v))) {
    const pts = GR.partDupPts(g); s.pts += pts; s.earned += pts;
    return logDrop({ t, kind: it.kind, v, g, dup: 1, max: 1, pts });
  }
  s.mats[id] = partMats(slot, v) + 1;
  return logDrop({ t, kind: it.kind, v, g, dup: 1, mats: s.mats[id] });
}
// ── 승리 보상 파츠 0~2개 · 다시뽑기 ──
// 뽑힌 파츠는 S().pend 에 '대기'로만 둔다 (인벤토리에는 아직 없음). 결과 화면을 닫거나 다음 판·화면으로 넘어갈 때 claimParts() 가 한꺼번에 반영한다
//  다시뽑기는 포인트만 바로 낸다 → 중간에 나가도 파츠는 대기 목록(저장됨) 그대로 반영된다
function rollLookDrop(cfg, r, rand = Math.random) {
  if (!lookLeft()) return null;
  const L = GR.dropLuck(cfg, r);
  return rand() < GR.dropChance(L) * GR.LOOK_SHARE ? grantDrop(GR.rollGrade(L, rand), rand) : null;
}
function rollParts(cfg, r, rand = Math.random) {
  const L = GR.dropLuck(cfg, r), n = GR.rollPartCount(L, rand), s = S();
  s.pend = [];
  for (let i = 0; i < n; i++) {
    const g = GR.rollPartGrade(L, rand), pool = partPool(g);
    if (!pool.length) continue;
    const it = pool[Math.floor(rand() * pool.length) % pool.length];
    s.pend.push({ kind: it.kind, v: it.v, g: GR.partGrade(it.kind.slice(5), it.v), rr: 0 });
  }
  changed();
  return pendingParts();
}
// 대기 파츠 목록 (카드 표시용): dup/max = 받으면 강화 재료·포인트가 되는지 (앞 카드와 같은 부품이면 그만큼 반영)
export function pendingParts() {
  const s = S(), seen = {}, out = [];
  (s.pend || []).forEach((p, i) => {
    const slot = p.kind.slice(5), id = `${slot}.${p.v}`, k = seen[id] || 0;
    let dup = variantOwns(slot, p.v) || k > 0, max = false, pts = 0;
    if (dup) { const mats = partMats(slot, p.v) + Math.max(0, k - (variantOwns(slot, p.v) ? 0 : 1)); max = mats >= GR.starMatsLeft(partStars(slot, p.v)); if (max) pts = GR.partDupPts(p.g); }
    seen[id] = k + 1;
    out.push({ i, kind: p.kind, v: p.v, g: p.g, rr: p.rr, up: p.up ? 1 : 0, dup: dup ? 1 : 0, max: max ? 1 : 0, pts, cost: p.rr ? 0 : rerollCost(p.g) });
  });
  return out;
}
export const rerollCost = (g) => GR.REROLL_PTS[Math.max(0, Math.min(4, g | 0))];
export const canReroll = (i) => { const p = (S().pend || [])[i]; return !!p && !p.rr && S().pts >= rerollCost(p.g); };
// 다시뽑기: 포인트를 내고 같은 등급의 다른 부품 (REROLL_UP 확률로 한 등급 위). 한 장에 한 번. 바뀐 카드 {…, up} 또는 null
export function rerollPart(i, rand = Math.random) {
  const s = S(), p = (s.pend || [])[i];
  if (!p || p.rr || !canReroll(i) || !spend(rerollCost(p.g))) return null;
  const up = p.g < 4 && rand() < GR.REROLL_UP[p.g];
  let pool = partPool(up ? p.g + 1 : p.g).filter((x) => !(x.kind === p.kind && x.v === p.v));
  if (!pool.length) pool = partPool(p.g).filter((x) => !(x.kind === p.kind && x.v === p.v));
  const it = pool.length ? pool[Math.floor(rand() * pool.length) % pool.length] : { kind: p.kind, v: p.v };
  p.kind = it.kind; p.v = it.v; p.g = GR.partGrade(it.kind.slice(5), it.v); p.rr = 1; p.up = up && pool.length ? 1 : 0;
  changed();
  return pendingParts()[i];
}
// 대기 파츠를 인벤토리에 반영 (없으면 아무것도 안 한다) → 받은 기록 배열
export function claimParts(rand = Math.random) {
  const s = S(), list = Array.isArray(s.pend) ? s.pend : [];
  if (!list.length) return [];
  s.pend = [];
  const out = list.map((p) => (PARTS[p.kind.slice(5)] && PARTS[p.kind.slice(5)].variants[p.v] ? grantPart(p.g, rand, { kind: p.kind, v: p.v }) : null)).filter(Boolean);
  changed();
  return out;
}
export const drops = () => S().drops.slice();
export const dropOdds = (cfg, r) => { const L = GR.dropLuck(cfg, r); return { luck: L, chance: GR.dropChance(L), w: GR.dropWeights(L), pw: GR.partDropWeights(L), part: lookLeft() ? GR.PART_SHARE : 1 }; };

// ── 상점: 외형 · 테마 · 효과 ──
// key: "frame:hexa" 처럼 종류:값. price 0 = 기본 제공
export const SHOP = {
  frame: { name: "프레임", items: { x: 0, stretch: 300, deadcat: 300, tri: 450, whoop: 500, hexa: 700, cross: 600, raptor: 750, viper: 800, phantom: 1000,
    micro: 350, plus: 400, squash: 450, lowrider: 500, vtail: 550, cinewhoop: 600, hrace: 650, lr7: 700, y6: 800, wedge: 850, octo: 950 } },
  canopy: { name: "캐노피", items: { pod: 0, racer: 200, battery: 200, cine: 250 } },
  skin: { name: "스킨", items: { solid: 0, stripe: 250, camo: 300, hazard: 350, carbon: 400, flame: 500,
    matte: 0, gradient: 200, checker: 250, digital: 300, tiger: 350, splatter: 350, hex: 400, dazzle: 450, neon: 550, circuit: 600, chrome: 700,
    homeline: 900, forge: 900, chorus: 900 } },   // 돌파 작전 헬 완주 전용 (STRIKE_GIFTS — 값은 등급 표시용, 살 수 없다)
  led: { name: "LED", items: { solid: 0, off: 0, blink: 120, rainbow: 450, breathe: 150, strobe: 200, police: 300 } },
  trail: { name: "연기 꼬리", items: { off: 0, "#ffffff": 100, "#ff5a1f": 200, "#21d4fd": 200, "#ff2bd6": 200, "#3dff7c": 200, "#ffc46a": 300, "#ff4a4a": 300, "#b98cff": 300 } },   // 뒤 셋: 돌파 작전 하드 완주 전용
  preset: { name: "색 조합", items: { 0: 0, 1: 150, 2: 150, 3: 200, 4: 150, 5: 250, 6: 150, 7: 200, 8: 0, 9: 200, 10: 250, 11: 0, 12: 250, 13: 200, 14: 250, 15: 300 } },
  paint: { name: "커스텀 페인트", items: { on: 600 } },
};
// 효과: 레이저(색·형태), 미사일, 부스트, 아이템 사용
export const FX = {
  laser: { name: "레이저 색", def: "sky", items: {
    sky: { name: "하늘", price: 0, color: 0x4dd8ff }, lime: { name: "라임", price: 250, color: 0x7dff4a }, gold: { name: "금빛", price: 350, color: 0xffd24a },
    rose: { name: "장미", price: 300, color: 0xff4a8a }, violet: { name: "보라", price: 350, color: 0xb36bff }, white: { name: "백광", price: 400, color: 0xf4f8ff }, red: { name: "진홍", price: 400, color: 0xff2d3d } } },
  beam: { name: "레이저 형태", def: "pulse", items: {
    pulse: { name: "펄스", price: 0, wk: 1, spark: 1 }, heavy: { name: "헤비 빔", price: 500, wk: 1.7, spark: 1.4 }, needle: { name: "니들", price: 400, wk: 0.65, spark: 0.8 }, nova: { name: "노바", price: 800, wk: 1.25, spark: 2.2 } } },
  missile: { name: "미사일 불꽃", def: "amber", items: {
    amber: { name: "앰버", price: 0, color: 0xffa030 }, ice: { name: "아이스", price: 250, color: 0x6ad8ff }, toxic: { name: "톡식", price: 250, color: 0x8dff4a }, plasma: { name: "플라즈마", price: 400, color: 0xd06bff }, white: { name: "화이트", price: 300, color: 0xffffff } } },
  boost: { name: "부스트 효과", def: "none", items: {
    none: { name: "없음", price: 0 }, flame: { name: "화염", price: 300, color: 0xff7a2a }, plasma: { name: "플라즈마", price: 400, color: 0x6ad8ff }, aurora: { name: "오로라", price: 600, rainbow: true }, void: { name: "보이드", price: 500, color: 0xa040ff } } },
  item: { name: "아이템 사용 효과", def: "none", items: {
    none: { name: "없음", price: 0 }, gold: { name: "금빛 고리", price: 250, color: 0xffd24a }, neon: { name: "네온 고리", price: 300, color: 0x21d4fd }, star: { name: "별가루", price: 450, color: 0xfff0a0, burst: true } } },
};
// 테마: 외형·효과를 한 번에 바꾸는 세트
export const THEMES = {
  silver: { name: "은빛 편대", price: 900, desc: "은빛 편대장 기체를 본뜬 냉철한 은청색", look: { frame: "x", canopy: "racer", skin: "stripe", frameColor: "#cfd9e6", accentColor: "#4aa3ff", propColor: "#9fd2ff", ledColor: "#4aa3ff", ledMode: "solid" }, fx: { laser: "sky", beam: "needle", missile: "ice", boost: "plasma", item: "neon" } },
  baekya: { name: "백야", price: 1100, desc: "라이벌의 순백 최신예기", look: { frame: "stretch", canopy: "racer", skin: "solid", frameColor: "#eef2f8", accentColor: "#e0b84a", propColor: "#ffffff", ledColor: "#ffffff", ledMode: "solid" }, fx: { laser: "white", beam: "pulse", missile: "white", boost: "flame", item: "gold" } },
  noeul: { name: "노을", price: 1200, desc: "버려졌던 시제기 XN-0 의 석양빛", look: { frame: "x", canopy: "cine", skin: "carbon", frameColor: "#2b2f39", accentColor: "#ff8a2a", propColor: "#ffc89a", ledColor: "#ffb060", ledMode: "blink" }, fx: { laser: "gold", beam: "heavy", missile: "amber", boost: "flame", item: "star" } },
  eia: { name: "에이아 레드", price: 1500, desc: "기계제국의 붉은 눈", need: "e5", look: { frame: "hexa", canopy: "battery", skin: "hazard", frameColor: "#141016", accentColor: "#ff2d3d", propColor: "#ff6b78", ledColor: "#ff2d3d", ledMode: "blink" }, fx: { laser: "red", beam: "nova", missile: "toxic", boost: "void", item: "neon" } },
  ail: { name: "에일 바이올렛", price: 1800, desc: "별의 저편에서 온 생체 결정", need: "s4", look: { frame: "tri", canopy: "pod", skin: "flame", frameColor: "#1c0d33", accentColor: "#c060ff", propColor: "#e0b0ff", ledColor: "#c060ff", ledMode: "rainbow" }, fx: { laser: "violet", beam: "nova", missile: "plasma", boost: "aurora", item: "star" } },
};

// ── 등급: 아이템마다 등급을 매기고 가격을 등급으로 다시 정한다 (기본 제공 = 무료 그대로) ──
const GRADE = {};   // "kind:v" → 등급 0~4
for (const [kind, S0] of Object.entries(SHOP)) for (const [v, p] of Object.entries(S0.items)) {
  const g = (GRADE[`${kind}:${v}`] = GR.lookGrade(kind, v, p));
  if (p > 0) S0.items[v] = GR.lookPrice(kind, g);
}
for (const [slot, F] of Object.entries(FX)) for (const [v, it] of Object.entries(F.items)) {
  const g = (GRADE[`fx.${slot}:${v}`] = GR.lookGrade(`fx.${slot}`, v, it.price));
  if (it.price > 0) it.price = GR.lookPrice(`fx.${slot}`, g);
}
for (const [id, t] of Object.entries(THEMES)) { const g = (GRADE[`theme:${id}`] = GR.lookGrade("theme", id, t.price)); t.price = GR.lookPrice("theme", g); }
// 외형 아이템 등급 (kind: frame·canopy·skin·led·trail·preset·paint·theme·fx.슬롯 · 파츠는 "part.슬롯")
export function gradeOf(kind, v) {
  if (kind.startsWith("part.")) return GR.partGrade(kind.slice(5), v);
  return GRADE[`${kind}:${v}`] ?? GR.lookGrade(kind, v);
}
export const gradeInfo = (kind, v) => GR.gradeOf(gradeOf(kind, v));
export { GRADES } from "./grades.js";
// 장착하면 붙는 등급 보너스 { 키: 값 } (외형: frame·canopy·skin·led·trail · 파츠: "part.슬롯")
export function gradeBonus(kind, v) {
  if (kind.startsWith("part.")) { const slot = kind.slice(5), V = PARTS[slot] && PARTS[slot].variants[v]; return V ? GR.partBonus(slot, v, V.per) : {}; }
  return GR.lookBonus(kind, v);
}
// 외형 종류 → settings.drone 의 키
export const LOOK_KEY = { frame: "frame", canopy: "canopy", skin: "skin", led: "ledMode", trail: "trail" };

// 외형이 주는 작은 성능 특성 (loadout 에 더해진다 · PvP 기본 수치에는 빠진다). tag: 카드에 붙는 성격
export const LOOK_FX = {
  frame: {
    hrace: { tag: "고속", fx: { thrust: 0.03, hp: -0.05 } },
    squash: { tag: "순간 가속", fx: { boost: 0.06, boostDur: -0.06 } },
    cinewhoop: { tag: "보호형", fx: { hp: 0.06, thrust: -0.03 } },
    octo: { tag: "중량형", fx: { hp: 0.1, mCap: 1, thrust: -0.05 } },
    wedge: { tag: "저피탐", fx: { crit: 0.03, hp: -0.04 } },
    plus: { tag: "정밀형", fx: { range: 0.05, boost: -0.04 } },
    y6: { tag: "생존형", fx: { hp: 0.05, boostDur: 0.06, thrust: -0.03 } },
    lr7: { tag: "장거리", fx: { itemDur: 0.08, boostDur: 0.08, boost: -0.08 } },
    micro: { tag: "경량", fx: { boost: 0.08, hp: -0.08 } },
    lowrider: { tag: "안정형", fx: { hp: 0.04, boost: -0.03 } },
    vtail: { tag: "곡예형", fx: { gauge: 0.05, hp: -0.03 } },
  },
};
export const lookFx = (kind, v) => (LOOK_FX[kind] && LOOK_FX[kind][v] && LOOK_FX[kind][v].fx) || null;
// 가격 → 등급 이름 (카드 테두리 색)
export function rarity(price) {
  if (!price) return { id: "base", name: "기본" };
  if (price < 300) return { id: "common", name: "일반" };
  if (price < 500) return { id: "rare", name: "고급" };
  if (price < 800) return { id: "epic", name: "희귀" };
  return { id: "legend", name: "전설" };
}

export const owns = (kind, v) => { const it = SHOP[kind] && SHOP[kind].items[v]; return it === 0 || !!S().owned[`${kind}:${v}`]; };
export const priceOf = (kind, v) => SHOP[kind].items[v];
export function buy(kind, v) {
  const p = priceOf(kind, v);
  if (owns(kind, v)) return true;
  if (giftInfo(kind, v)) return false;   // 돌파 작전 전용 외형은 살 수 없다
  if (!spend(p)) return false;
  S().owned[`${kind}:${v}`] = 1; changed();
  return true;
}
export const fxOwns = (slot, v) => FX[slot].items[v].price === 0 || !!S().owned[`fx.${slot}:${v}`];
export function fxBuy(slot, v) {
  if (fxOwns(slot, v)) return true;
  if (!spend(FX[slot].items[v].price)) return false;
  S().owned[`fx.${slot}:${v}`] = 1; changed(); return true;
}
export const fxEquipped = (slot) => S().eq[slot] || FX[slot].def;
export function fxEquip(slot, v) { if (!fxOwns(slot, v)) return false; S().eq[slot] = v; changed(); return true; }
export const themeOwns = (id) => !!S().owned[`theme:${id}`];
export function themeBuy(id) {
  if (themeOwns(id)) return true;
  if (!spend(THEMES[id].price)) return false;
  S().owned[`theme:${id}`] = 1; changed(); return true;
}
// 테마 장착: 외형과 효과를 테마 값으로 (그 테마로 쓰는 부품은 따로 사지 않아도 쓸 수 있게 소유 처리)
export function themeEquip(id) {
  const t = THEMES[id];
  if (!themeOwns(id)) return false;
  const s = S();
  for (const [k, v] of Object.entries(t.fx)) { s.owned[`fx.${k}:${v}`] = 1; s.eq[k] = v; }
  s.owned[`frame:${t.look.frame}`] = 1; s.owned[`canopy:${t.look.canopy}`] = 1; s.owned[`skin:${t.look.skin}`] = 1; s.owned[`led:${t.look.ledMode}`] = 1;
  Object.assign(settings.drone, t.look);
  s.eq.theme = id;
  changed();
  return true;
}

// ── 파츠: 슬롯 8개. 슬롯마다 성격이 다른 부품 4~5종 중 하나를 장착하고, 부품마다 0~20단계 업그레이드. 3·5·10단계에서 추가 효과 ──
//  Lv.0→10 은 포인트만, Lv.10→20 은 포인트 + 훈장 🎖 (grades.js upMedalOf)
// base: 장착만 해도 붙는 특성(장단점) · per: 단계마다 (Lv.6~10 은 per 의 60%, Lv.11~20 은 40% — Lv.10 합 8배, Lv.20 합 12배.
//  옛 Lv.10 + 한계 돌파 +3 은 8 + 3×1.2 = 11.6배였다)
// b3/b5/b10: 3·5·10단계 추가 효과 (b10 을 따로 적지 않으면 b5 의 60% — partB10). 모두 0 기준 가산치
export const UP_COST = GR.UP_BASE;   // 일반 등급 기준 (실제 비용은 upCost: 등급 배율이 붙는다)
export const PART_MAX = GR.PART_MAX;
export const PART_PT_MAX = GR.PART_PT_MAX;   // 여기까지는 포인트만
export const PER_HI = 0.6, PER_X = 0.4;   // Lv.6~10 · Lv.11~20 단계마다 per 배율
export const perMul = (lv) => Math.min(lv, 5) + Math.max(0, Math.min(lv, 10) - 5) * PER_HI + Math.max(0, lv - 10) * PER_X;
// 수치 표기: pct 는 %, good -1 은 낮을수록 좋은 값
export const STATS = {
  hp: { name: "내구도", pct: 1 }, guard: { name: "받는 피해", pct: 1, good: -1 }, crash: { name: "충돌 피해", pct: 1, good: -1 }, regen: { name: "체력 재생", unit: "/초" },
  thrust: { name: "추력", pct: 1 }, turn: { name: "선회 반응", pct: 1 }, boost: { name: "부스트 추력", pct: 1 }, boostDur: { name: "부스트 지속", pct: 1 },
  itemDur: { name: "아이템 지속", pct: 1 }, overDur: { name: "과충전 지속", pct: 1 }, gauge: { name: "스킬 충전", pct: 1 }, gaugeStart: { name: "시작 스킬 게이지", unit: "" },
  laserDmg: { name: "레이저 피해", pct: 1 }, rate: { name: "연사 속도", pct: 1 }, spread: { name: "확산 보조탄", unit: "발" }, spreadK: { name: "보조탄 피해", pct: 1 },
  crit: { name: "치명타 확률", pct: 1 }, critK: { name: "치명타 피해", pct: 1 }, heat: { name: "과열 누적", pct: 1, good: -1 }, cool: { name: "냉각 속도", pct: 1 },
  mDmg: { name: "미사일 피해", pct: 1 }, mStart: { name: "출격 미사일", unit: "발" }, mCap: { name: "미사일 최대", unit: "발" }, lock: { name: "락온 시간", pct: 1, good: -1 }, range: { name: "조준·락온 거리", pct: 1 },
  shieldK: { name: "실드량", pct: 1 }, spawnShield: { name: "출격 실드", unit: "" }, repair: { name: "수리량", pct: 1 }, emp: { name: "EMP 범위", pct: 1 },
};
export function statText(k, v) {
  const S0 = STATS[k]; if (!S0) return "";
  const n = S0.pct ? Math.round(v * 1000) / 10 : Math.round(v * 10) / 10;
  return `${S0.name} ${n > 0 ? "+" : ""}${n}${S0.pct ? "%" : S0.unit || ""}`;
}
export const statGood = (k, v) => (v * ((STATS[k] && STATS[k].good) || 1) >= 0);
export const effText = (e) => Object.entries(e || {}).map(([k, v]) => statText(k, v)).join(" · ");
export const PARTS = {
  armor: { name: "프레임·장갑", short: "장갑", icon: "🛡", variants: {
    std: { name: "카본 장갑", price: 0, tag: "균형형", desc: "가볍고 무난한 기본 장갑판.", per: { hp: 0.06 }, b3: { crash: -0.2 }, b5: { shieldK: 0.3 } },
    ti: { name: "티타늄 중장갑", price: 1000, tag: "중장갑", desc: "두꺼운 판으로 버티지만 그만큼 무겁다.", base: { hp: 0.08, thrust: -0.04 }, per: { hp: 0.09 }, b3: { regen: 1 }, b5: { guard: -0.1 } },
    light: { name: "경량 골조", price: 900, tag: "경량", desc: "장갑을 덜어 내 가볍다. 맞으면 아프다.", base: { thrust: 0.05, hp: -0.1 }, per: { thrust: 0.015, hp: 0.03 }, b3: { crash: -0.3 }, b5: { boost: 0.15 } },
    reactive: { name: "반응 장갑", price: 1100, tag: "피해 감소", desc: "맞는 순간 터지며 충격을 흘리는 블록. 받는 피해가 줄지만 내구도는 낮다.", base: { guard: -0.07, hp: -0.04 }, per: { guard: -0.015, hp: 0.03 }, b3: { spawnShield: 40 }, b5: { hp: 0.1 } },
    bumper: { name: "범퍼 케이지", price: 950, tag: "출격 보호", desc: "기체를 두르는 보호 봉. 출격 직후를 실드로 버티지만 무게 때문에 느리다.", base: { spawnShield: 50, thrust: -0.03 }, per: { hp: 0.05 }, b3: { regen: 0.6 }, b5: { guard: -0.06 } } } },
  motor: { name: "모터·추진", short: "모터", icon: "⚙", variants: {
    std: { name: "표준 모터", price: 0, tag: "균형형", desc: "어디에나 무난한 기본 모터.", per: { thrust: 0.025 }, b3: { boost: 0.1 }, b5: { thrust: 0.05 } },
    race: { name: "레이싱 모터", price: 900, tag: "최고 속도", desc: "높은 회전수로 빠르지만 열이 많이 난다.", base: { thrust: 0.03, heat: 0.08 }, per: { thrust: 0.035 }, b3: { boost: 0.12 }, b5: { thrust: 0.06 } },
    torque: { name: "고토크 덕트", price: 1000, tag: "부스트 특화", desc: "큰 덕트로 순간 가속이 강하다. 평소엔 조금 둔하다.", base: { boost: 0.15, thrust: -0.03 }, per: { boost: 0.06, thrust: 0.01 }, b3: { boostDur: 0.25 }, b5: { crash: -0.25 } },
    eco: { name: "저발열 효율 모터", price: 950, tag: "저발열", desc: "방열 지느러미로 열을 덜 낸다. 레이저를 오래 쏘기 좋지만 부스트 힘은 약하다.", base: { heat: -0.08, boostDur: 0.08, boost: -0.1 }, per: { thrust: 0.02, boostDur: 0.03 }, b3: { cool: 0.15 }, b5: { thrust: 0.04 } },
    jet: { name: "제트 보조 추진기", price: 1150, tag: "폭발 가속", desc: "작은 제트 노즐로 부스트가 폭발적이다. 대신 짧게 끝나고 열이 오른다.", base: { boost: 0.24, boostDur: -0.18, heat: 0.06 }, per: { boost: 0.05 }, b3: { thrust: 0.03 }, b5: { boostDur: 0.22 } } } },
  battery: { name: "배터리·동력", short: "배터리", icon: "🔋", variants: {
    std: { name: "리튬 배터리", price: 0, tag: "균형형", desc: "아이템 효과를 오래 유지하는 기본 전원.", per: { itemDur: 0.06 }, b3: { spawnShield: 40 }, b5: { boostDur: 0.3 } },
    cell: { name: "고밀도 셀", price: 900, tag: "대용량", desc: "용량이 큰 대신 무겁다.", base: { itemDur: 0.08, thrust: -0.03 }, per: { itemDur: 0.08 }, b3: { boostDur: 0.25 }, b5: { regen: 1.5 } },
    cap: { name: "축전기 뱅크", price: 1000, tag: "스킬 특화", desc: "순간 방전으로 스킬 게이지가 빨리 찬다. 아이템 지속은 짧다.", base: { gauge: 0.1, itemDur: -0.12 }, per: { gauge: 0.05 }, b3: { overDur: 0.3 }, b5: { gaugeStart: 25 } },
    solar: { name: "태양광 날개", price: 1000, tag: "자가 회복", desc: "펼친 패널로 비행 중 조금씩 기체를 고친다. 아이템·스킬 충전은 조금 느리다.", base: { regen: 0.6, itemDur: -0.05, gauge: -0.04 }, per: { regen: 0.2 }, b3: { itemDur: 0.1 }, b5: { regen: 1 } },
    reactor: { name: "소형 리액터", price: 1150, tag: "과충전", desc: "빛나는 노심이 과충전을 길게 끌고 스킬 게이지를 미리 채운다. 열이 많다.", base: { overDur: 0.25, gaugeStart: 15, heat: 0.08 }, per: { overDur: 0.05, gauge: 0.02 }, b3: { gaugeStart: 15 }, b5: { gauge: 0.12 } } } },
  laser: { name: "레이저 포", short: "레이저", icon: "⚡", variants: {
    std: { name: "펄스 레이저", price: 0, tag: "균형형", desc: "연사와 위력이 고른 기본 포.", per: { laserDmg: 0.05 }, b3: { heat: -0.15 }, b5: { crit: 0.1 } },
    rapid: { name: "속사형 개틀링", price: 1000, tag: "속사", desc: "세 포신이 돌며 빠르게 쏜다. 한 발은 약하고 금방 달아오른다.", base: { rate: 0.35, laserDmg: -0.22 }, per: { laserDmg: 0.04 }, b3: { rate: 0.1 }, b5: { crit: 0.08 } },
    rail: { name: "고출력 레일", price: 1100, tag: "고출력", desc: "긴 포신에서 묵직한 한 발. 연사가 느리다.", base: { laserDmg: 0.3, rate: -0.22, heat: 0.15 }, per: { laserDmg: 0.07 }, b3: { crit: 0.08 }, b5: { critK: 0.5 } },
    scatter: { name: "확산형 트라이빔", price: 1200, tag: "확산", desc: "좌우로 보조탄 두 발을 함께 쏜다. 가까울수록 강하고 주탄은 약하다.", base: { spread: 2, laserDmg: -0.25, heat: 0.1 }, per: { laserDmg: 0.05 }, b3: { spreadK: 0.15 }, b5: { crit: 0.06, spreadK: 0.1 } },
    ion: { name: "이온 블래스터", price: 1150, tag: "치명 · EMP", desc: "코일로 가속한 이온탄. 치명타가 아프고 EMP 를 넓힌다. 기본 위력은 낮다.", base: { critK: 0.4, crit: 0.03, laserDmg: -0.12, heat: 0.05 }, per: { crit: 0.012, laserDmg: 0.03 }, b3: { emp: 0.3 }, b5: { critK: 0.4 } } } },
  missile: { name: "미사일 포드", short: "미사일", icon: "🚀", variants: {
    std: { name: "표준 포드", price: 0, tag: "균형형", desc: "락온이 빠른 기본 포드.", per: { lock: -0.05 }, b3: { mCap: 2 }, b5: { mDmg: 0.25 } },
    swarm: { name: "다연장 포드", price: 1000, tag: "물량", desc: "작은 탄을 많이 싣는다. 한 발은 약하다.", base: { mStart: 2, mCap: 2, mDmg: -0.2 }, per: { mDmg: 0.05 }, b3: { mStart: 2 }, b5: { lock: -0.3 } },
    heavy: { name: "대형 탄두 포드", price: 1100, tag: "한 방", desc: "큰 탄두 두 발. 강력하지만 적게 싣고 락온이 느리다.", base: { mDmg: 0.35, mStart: -1, lock: 0.15 }, per: { mDmg: 0.07 }, b3: { mCap: 1 }, b5: { mDmg: 0.2, lock: -0.15 } },
    seeker: { name: "추적 미사일 레일", price: 1050, tag: "빠른 락온", desc: "탐색기 렌즈가 달린 가는 탄. 멀리서 빨리 잡지만 탄두가 작다.", base: { lock: -0.25, range: 0.08, mDmg: -0.15 }, per: { lock: -0.04 }, b3: { mStart: 1 }, b5: { mDmg: 0.2 } },
    scout: { name: "경량 포드", tag: "가벼움", desc: "가벼워서 기체가 빠르고 락온도 빠르다. 싣는 양이 적다.", price: 1, base: { thrust: 0.02, lock: -0.08, mCap: -1 }, per: { mDmg: 0.03, lock: -0.02 }, b3: { thrust: 0.015 }, b5: { mDmg: 0.15 } } } },
  sensor: { name: "센서·조준", short: "센서", icon: "📡", variants: {
    std: { name: "기본 센서", price: 0, tag: "균형형", desc: "조준 보조 거리를 넓히는 기본 센서.", per: { range: 0.04 }, b3: { lock: -0.1 }, b5: { crit: 0.05 } },
    scope: { name: "정밀 조준경", price: 900, tag: "치명타", desc: "약점을 짚어 치명타를 노린다. 탐지 범위는 좁다.", base: { crit: 0.04, range: -0.1 }, per: { crit: 0.015 }, b3: { laserDmg: 0.06 }, b5: { critK: 0.5 } },
    radar: { name: "광역 레이더", price: 900, tag: "탐지", desc: "멀리서 먼저 잡는다. 회전 안테나가 무겁다.", base: { range: 0.15, thrust: -0.02 }, per: { range: 0.06, lock: -0.03 }, b3: { gauge: 0.12 }, b5: { mCap: 2 } },
    ew: { name: "전자전 재머", price: 950, tag: "EMP · 스킬", desc: "채찍 안테나로 적 회로를 교란한다. EMP 범위와 스킬 충전이 늘지만 조준 거리는 줄어든다.", base: { emp: 0.4, gauge: 0.06, range: -0.08 }, per: { emp: 0.08 }, b3: { lock: -0.1 }, b5: { gauge: 0.1 } },
    wide: { name: "광각 카메라", tag: "빠른 락온", desc: "넓게 보고 빨리 잡는다. 멀리 있는 적은 잘 안 잡힌다.", price: 1, base: { lock: -0.12, range: -0.06 }, per: { lock: -0.03 }, b3: { crit: 0.03 }, b5: { range: 0.08 } } } },
  shield: { name: "실드 발생기", short: "실드", icon: "⬢", variants: {
    std: { name: "표준 발생기", price: 0, tag: "균형형", desc: "실드와 수리 효율을 고르게 올린다.", per: { shieldK: 0.05, repair: 0.04 }, b3: { emp: 0.25 }, b5: { spawnShield: 40 } },
    tac: { name: "반응형 방벽", price: 900, tag: "실드 특화", desc: "두꺼운 실드를 두르지만 수리 효율이 떨어진다.", base: { shieldK: 0.12, repair: -0.15 }, per: { shieldK: 0.08 }, b3: { spawnShield: 60 }, b5: { guard: -0.08 } },
    nano: { name: "나노 수리기", price: 1000, tag: "회복", desc: "실드 대신 기체를 스스로 고친다.", base: { regen: 0.5, shieldK: -0.15 }, per: { repair: 0.1 }, b3: { regen: 1 }, b5: { regen: 1, hp: 0.08 } },
    cap: { name: "흡수 실드 코어", price: 1000, tag: "출격 실드", desc: "회전 고리가 에너지를 모아 두꺼운 출격 실드를 만든다. 수리 효율과 추력이 조금 준다.", base: { spawnShield: 60, repair: -0.1, thrust: -0.02 }, per: { shieldK: 0.05, spawnShield: 10 }, b3: { guard: -0.05 }, b5: { shieldK: 0.2 } },
    lite: { name: "경량 발생기", tag: "가벼움", desc: "작고 가벼워 기체가 빨라진다. 실드는 얇다.", price: 1, base: { thrust: 0.02, spawnShield: 20, shieldK: -0.1 }, per: { shieldK: 0.04, repair: 0.02 }, b3: { spawnShield: 30 }, b5: { thrust: 0.015 } } } },
  cooler: { name: "냉각기", short: "냉각", icon: "❄", variants: {
    std: { name: "방열판", price: 0, tag: "균형형", desc: "레이저 열을 빨리 식히는 기본 방열판.", per: { cool: 0.05 }, b3: { heat: -0.08 }, b5: { overDur: 0.2 } },
    cryo: { name: "극저온 냉각기", price: 900, tag: "지속 사격", desc: "냉매 탱크로 과열을 크게 늦춘다. 탱크가 무겁다.", base: { heat: -0.12, thrust: -0.03 }, per: { heat: -0.04 }, b3: { cool: 0.25 }, b5: { laserDmg: 0.08 } },
    vent: { name: "터보 벤트", price: 900, tag: "가속 보조", desc: "배기열을 뒤로 뿜어 부스트를 돕는다. 식히는 힘은 약하다.", base: { boostDur: 0.12, cool: -0.08 }, per: { boostDur: 0.05, cool: 0.03 }, b3: { overDur: 0.3 }, b5: { boost: 0.12 } },
    liquid: { name: "수랭 순환기", price: 950, tag: "급속 냉각", desc: "냉각관으로 열을 빠르게 뺀다. 연사가 오래 가지만 펌프 무게로 부스트가 약하다.", base: { cool: 0.2, heat: -0.04, boost: -0.07 }, per: { cool: 0.06 }, b3: { rate: 0.06 }, b5: { overDur: 0.25 } },
    fan: { name: "소형 냉각 팬", tag: "가벼움", desc: "팬으로 빨리 식힌다. 바람구멍을 내느라 기체가 약해진다.", price: 1, base: { cool: 0.12, hp: -0.04 }, per: { cool: 0.05 }, b3: { heat: -0.05 }, b5: { cool: 0.12 } } } },
  prop: { name: "프로펠러", short: "프로펠러", icon: "✣", variants: {
    std: { name: "표준 프로펠러", price: 0, tag: "균형형", desc: "무난한 기본 프로펠러.", per: { thrust: 0.008, turn: 0.01 }, b3: { turn: 0.04 }, b5: { boost: 0.05 } },
    wide: { name: "넓은 날 프로펠러", price: 1, tag: "선회", desc: "날이 넓어 방향을 빨리 바꾼다. 부스트 힘은 약하다.", base: { turn: 0.1, boost: -0.05 }, per: { turn: 0.02 }, b3: { crash: -0.1 }, b5: { thrust: 0.02 } },
    fast: { name: "고속 프로펠러", price: 1, tag: "직선 속도", desc: "직선에서 빠르다. 방향을 바꿀 때 둔하다.", base: { thrust: 0.04, turn: -0.08 }, per: { thrust: 0.012 }, b3: { boost: 0.06 }, b5: { boostDur: 0.12 } },
    fold: { name: "접이식 프로펠러", price: 1, tag: "충돌 보호", desc: "부딪히면 접혀서 덜 다친다. 추력은 조금 낮다.", base: { crash: -0.3, boostDur: 0.08, thrust: -0.02 }, per: { crash: -0.03, turn: 0.015 }, b3: { turn: 0.06 }, b5: { guard: -0.04 } },
    duct: { name: "보호링 프로펠러", price: 1, tag: "방어 · 선회", desc: "둘레를 감싼 링이 충격을 막고 방향도 빨리 바꾼다. 링 무게 때문에 부스트가 약하다.", base: { guard: -0.04, turn: 0.12, boost: -0.12 }, per: { turn: 0.015, hp: 0.015 }, b3: { crash: -0.25 }, b5: { thrust: 0.03 } } } },
  esc: { name: "변속기", short: "변속기", icon: "⎍", variants: {
    std: { name: "표준 변속기", price: 0, tag: "균형형", desc: "모터 출력을 고르게 다루는 기본 변속기.", per: { boost: 0.015, turn: 0.008 }, b3: { boostDur: 0.06 }, b5: { thrust: 0.02 } },
    burst: { name: "순간 출력 변속기", price: 1, tag: "부스트", desc: "부스트가 강해진다. 그만큼 열이 난다.", base: { boost: 0.1, heat: 0.05 }, per: { boost: 0.025 }, b3: { boostDur: 0.08 }, b5: { boost: 0.08 } },
    fine: { name: "정밀 변속기", price: 1, tag: "정밀 조종", desc: "스틱에 바로 반응한다. 부스트는 짧다.", base: { turn: 0.12, boostDur: -0.08 }, per: { turn: 0.02 }, b3: { crit: 0.02 }, b5: { crash: -0.2 } },
    regen: { name: "회생 변속기", price: 1, tag: "스킬 충전", desc: "속도를 줄일 때 남는 힘으로 스킬을 충전한다. 추력은 조금 낮다.", base: { gauge: 0.08, regen: 0.3, thrust: -0.02 }, per: { gauge: 0.02 }, b3: { regen: 0.4 }, b5: { gaugeStart: 12 } },
    over: { name: "고전압 변속기", price: 1, tag: "출력 최대", desc: "추력과 연사를 함께 끌어올린다. 기체에 무리가 가고 열이 많다.", base: { thrust: 0.04, rate: 0.08, hp: -0.06, heat: 0.08 }, per: { thrust: 0.008, rate: 0.01 }, b3: { boost: 0.1 }, b5: { rate: 0.06 } } } },
  fc: { name: "비행 제어기", short: "제어기", icon: "▣", variants: {
    std: { name: "표준 제어기", price: 0, tag: "균형형", desc: "자세를 잡아 주는 기본 제어기.", per: { turn: 0.012, lock: -0.01 }, b3: { crash: -0.1 }, b5: { turn: 0.06 } },
    sport: { name: "스포츠 제어기", price: 1, tag: "민첩", desc: "움직임이 날카롭다. 안전장치를 꺼서 부딪히면 더 아프다.", base: { turn: 0.15, crash: 0.15 }, per: { turn: 0.025 }, b3: { thrust: 0.015 }, b5: { boost: 0.06 } },
    safe: { name: "안전 제어기", price: 1, tag: "안정", desc: "충돌과 피격에 강하다. 움직임은 조금 둔하다.", base: { crash: -0.25, guard: -0.03, turn: -0.08 }, per: { hp: 0.02, crash: -0.02 }, b3: { spawnShield: 25 }, b5: { guard: -0.04 } },
    gun: { name: "사격 보조 제어기", price: 1, tag: "명중 · 치명", desc: "조준을 도와 치명타와 락온이 좋아진다. 아이템 지속은 짧다.", base: { crit: 0.03, lock: -0.08, itemDur: -0.1 }, per: { crit: 0.006, lock: -0.015 }, b3: { range: 0.06 }, b5: { critK: 0.2 } },
    ace: { name: "에이스 제어기", price: 1, tag: "고수용", desc: "선회와 치명타, 스킬 충전이 모두 좋다. 기체를 가볍게 하느라 내구도를 크게 깎았다.", base: { turn: 0.12, crit: 0.03, gauge: 0.05, hp: -0.1 }, per: { turn: 0.015, laserDmg: 0.012 }, b3: { rate: 0.05 }, b5: { critK: 0.25 } } } },
  ant: { name: "통신 안테나", short: "안테나", icon: "⌁", variants: {
    std: { name: "표준 안테나", price: 0, tag: "균형형", desc: "기본 통신 안테나.", per: { range: 0.012, itemDur: 0.015 }, b3: { gauge: 0.03 }, b5: { range: 0.05 } },
    long: { name: "장거리 안테나", price: 1, tag: "먼 조준", desc: "멀리서도 조준이 된다. 길어서 선회가 둔하다.", base: { range: 0.1, turn: -0.05 }, per: { range: 0.02 }, b3: { lock: -0.06 }, b5: { range: 0.08 } },
    relay: { name: "중계 안테나", price: 1, tag: "스킬 충전", desc: "아군 신호를 받아 스킬이 빨리 찬다. 조준 거리는 줄어든다.", base: { gauge: 0.08, range: -0.06 }, per: { gauge: 0.02 }, b3: { emp: 0.15 }, b5: { gaugeStart: 12 } },
    supply: { name: "보급 안테나", price: 1, tag: "보급", desc: "미사일을 더 받아 출격하고 아이템이 오래간다. 스킬은 천천히 찬다.", base: { mStart: 1, itemDur: 0.12, gauge: -0.06 }, per: { itemDur: 0.025, repair: 0.02 }, b3: { mCap: 1 }, b5: { mStart: 1 } },
    cmd: { name: "지휘 안테나", price: 1, tag: "지휘", desc: "미사일과 과충전, 시작 스킬까지 지원받는다. 장비가 무거워 추력과 선회가 떨어진다.", base: { mCap: 2, overDur: 0.15, gaugeStart: 15, thrust: -0.03, turn: -0.05 }, per: { overDur: 0.03, gauge: 0.012 }, b3: { mStart: 1 }, b5: { gauge: 0.08 } } } },
};
export const SLOTS = Object.keys(PARTS);
for (const [slot, Pt] of Object.entries(PARTS)) for (const [v, V] of Object.entries(Pt.variants)) V.price = V.price > 0 ? GR.PART_PRICE[Math.max(1, GR.partGrade(slot, v))] : 0;
// 10단계 추가 효과: 부품에 b10 이 없으면 b5 의 60% (발 · 실드 같은 정수 단위는 반올림, 최소 1)
const INT_STAT = { mStart: 1, mCap: 1, spread: 1, gaugeStart: 1, spawnShield: 1 };
for (const Pt of Object.values(PARTS)) for (const V of Object.values(Pt.variants)) if (!V.b10) V.b10 = Object.fromEntries(Object.entries(V.b5 || {}).map(([k, x]) => [k, INT_STAT[k] ? Math.sign(x) * Math.max(1, Math.round(Math.abs(x) * 0.6)) : Math.round(x * 0.6 * 1000) / 1000]));
// 업그레이드 비용: Lv.lv → lv+1 (등급이 높을수록 비싸다). 20단계면 Infinity · upMedals: 함께 드는 훈장 (Lv.10 까지 0)
export const upCost = (slot, v, lv = partLv(slot, v)) => GR.upCostOf(GR.partGrade(slot, v), lv);
// 파일럿 레벨이 모든 강화의 한계다: 파츠 · 스킬 · 능력치는 레벨까지, ★ 은 레벨 4마다 하나 (이미 올려 둔 것은 깎지 않는다)
export const upCap = (max = PILOT_MAX) => Math.min(max, pilotLv());
export const starCap = () => Math.floor(pilotLv() / 4);
export const starNeed = (st) => (st + 1) * 4;   // ★st → st+1 에 필요한 레벨
export const upMedals = (lv) => GR.upMedalOf(lv);
const clampLv = (n) => Math.max(0, Math.min(PART_MAX, Math.floor(+n) || 0));
// 장착 부품과 그 단계. 저장값이 이상하면 기본 부품으로
export function partOf(slot) {
  const p = S().parts[slot], Pt = PARTS[slot];
  const v = p && Pt.variants[p.v] && variantOwns(slot, p.v) ? p.v : "std";
  return { v, lv: partLv(slot, v) };
}
export function partLv(slot, v) { const p = S().parts[slot]; return clampLv(p && p.lv && p.lv[v]); }
export const variantOwns = (slot, v) => !!PARTS[slot].variants[v] && (PARTS[slot].variants[v].price === 0 || (S().own[slot] || []).includes(v));
export function variantBuy(slot, v) {
  if (!PARTS[slot] || !PARTS[slot].variants[v]) return false;
  if (variantOwns(slot, v)) return true;
  if (!spend(PARTS[slot].variants[v].price)) return false;
  const s = S(); (s.own[slot] = Array.isArray(s.own[slot]) ? s.own[slot] : []).push(v); changed(); return true;
}
function slotRec(slot) { const s = S(); let p = s.parts[slot]; if (!p || typeof p !== "object" || typeof p.lv !== "object" || !p.lv) p = s.parts[slot] = { v: (p && p.v) || "std", lv: {} }; return p; }
export function variantEquip(slot, v) {
  if (!PARTS[slot] || !variantOwns(slot, v)) return false;
  slotRec(slot).v = v; changed(); return true;
}
// 업그레이드: 부품마다 단계가 따로 있다 (v 를 주지 않으면 장착 중인 부품)
export function upgrade(slot, v) {
  if (!PARTS[slot]) return false;
  v = v || partOf(slot).v;
  if (!variantOwns(slot, v)) return false;
  const lv = partLv(slot, v), cost = upCost(slot, v, lv), md = upMedals(lv), s = S();
  if (lv >= PART_MAX || lv >= upCap() || !(s.pts >= cost) || !((s.md || 0) >= md)) return false;   // 포인트·훈장 둘 다 있어야 (한쪽만 빠지지 않게 먼저 확인)
  s.pts -= cost; s.md = (s.md || 0) - md;
  slotRec(slot).lv[v] = lv + 1; changed(); return true;
}
// 부품 하나가 주는 효과 합 (단계 lv)
export function partEffect(slot, v, lv) {
  const V = PARTS[slot].variants[v] || PARTS[slot].variants.std, e = {};
  const add = (o, k = 1) => { for (const [key, val] of Object.entries(o || {})) e[key] = (e[key] || 0) + val * k; };
  add(V.base); add(V.per, perMul(lv));
  if (lv >= 3) add(V.b3);
  if (lv >= 5) add(V.b5);
  if (lv >= 10) add(V.b10);
  return e;
}
// ── ★ 강화 (Lv 업그레이드와 따로): 중복 파츠(강화 재료)로 ★0~5. ★ 하나마다 단계마다 효과의 8% (grades.js STAR_*) ──
const sid = (slot, v) => `${slot}.${v}`;
export const STAR_MAX = GR.STAR_MAX, STAR_K = GR.STAR_K;
export const partStars = (slot, v) => Math.max(0, Math.min(GR.STAR_MAX, Math.floor(+(S().stars || {})[sid(slot, v)]) || 0));
export const partMats = (slot, v) => Math.max(0, Math.floor(+(S().mats || {})[sid(slot, v)]) || 0);
// ★st → st+1 에 드는 것 { mats, pts } (★5 면 null)
export const starCost = (st) => (st >= GR.STAR_MAX ? null : { mats: GR.STAR_MATS[st], pts: GR.STAR_PTS[st] });
export function starUp(slot, v) {
  if (!PARTS[slot] || !PARTS[slot].variants[v] || !variantOwns(slot, v)) return false;
  const st = partStars(slot, v), c = starCost(st), s = S();
  if (!c || st >= starCap() || partMats(slot, v) < c.mats || !(s.pts >= c.pts)) return false;
  s.pts -= c.pts;
  const left = partMats(slot, v) - c.mats; if (left > 0) s.mats[sid(slot, v)] = left; else delete s.mats[sid(slot, v)];
  s.stars[sid(slot, v)] = st + 1; changed(); return true;
}
// ★ 가 더하는 효과: per × (단계 배율 + 등급 배율) × 8% × ★
export function partStarBonus(slot, v, lv, st = partStars(slot, v)) {
  const V = PARTS[slot] && PARTS[slot].variants[v], e = {};
  if (!V || !(st > 0)) return e;
  const k = (perMul(lv) + GR.PGK[GR.partGrade(slot, v)]) * GR.STAR_K * st;
  for (const [key, val] of Object.entries(V.per || {})) e[key] = Math.round(val * k * 1e4) / 1e4;
  return e;
}
// 기체 외형용: 슬롯별 장착 부품 { slot: { v, lv } }. over = { slot, v } 를 주면 그 슬롯만 바꿔 본다(미리보기)
export function partLook(over) {
  const o = {};
  for (const slot of SLOTS) o[slot] = over && over.slot === slot && PARTS[slot].variants[over.v] ? { v: over.v, lv: over.lv ?? partLv(slot, over.v) } : partOf(slot);
  return o;
}

// 장착 상태 → 전투·비행 배율 (모두 0 기준의 가산치). over: 미리보기용 { slot, v, lv }
// lookOver: 외형 미리보기 { frame, canopy, skin, ledMode, trail } 중 일부 (주지 않은 것은 지금 외형)
export function loadout(over, lookOver, opt) {
  const L = { thrust: 0, turn: 0, boost: 0, heat: 0, cool: 0, itemDur: 0, boostDur: 0, overDur: 0, spawnShield: 0, regen: 0, hp: 0, guard: 0, crash: 0, shieldK: 0, laserDmg: 0, rate: 0, spread: 0, spreadK: 0, crit: 0, critK: 0, lock: 0, range: 0, mCap: 0, mDmg: 0, mStart: 0, repair: 0, emp: 0, gauge: 0, gaugeStart: 0 };
  const look = partLook(over);
  for (const slot of SLOTS) for (const [k, v] of Object.entries(partEffect(slot, look[slot].v, look[slot].lv))) L[k] = (L[k] || 0) + v;
  for (const slot of SLOTS) for (const [k, x] of Object.entries(gradeBonus(`part.${slot}`, look[slot].v))) L[k] = (L[k] || 0) + x;   // 부품 등급 보너스
  for (const slot of SLOTS) for (const [k, x] of Object.entries(partStarBonus(slot, look[slot].v, look[slot].lv, over && over.slot === slot && over.st !== undefined ? over.st : undefined))) L[k] = (L[k] || 0) + x;   // ★ 강화
  const lk = (kind) => (lookOver && lookOver[LOOK_KEY[kind]] !== undefined ? lookOver[LOOK_KEY[kind]] : settings.drone[LOOK_KEY[kind]]);
  const fr = lk("frame");
  for (const [k, v] of Object.entries(lookFx("frame", fr) || {})) L[k] = (L[k] || 0) + v;
  for (const kind of GR.LOOK_BONUS_KINDS) { const v = lk(kind); if (v !== undefined && (owns(kind, v) || (lookOver && lookOver[LOOK_KEY[kind]] !== undefined))) for (const [k, x] of Object.entries(GR.lookBonus(kind, v))) L[k] = (L[k] || 0) + x; }   // 외형 등급 보너스 (가진 것만)
  const f = (slot) => FX[slot].items[fxEquipped(slot)] || FX[slot].items[FX[slot].def];
  if (!opt || opt.pilot !== false) applyPilot(L);   // 파일럿 능력치·패시브 (대전은 opt.pilot=false)
  L.fx = { laser: f("laser").color, beam: f("beam"), missile: f("missile").color, boost: f("boost"), item: f("item") };
  return L;
}
// PvP: 파츠 능력치를 모두 뺀 기본(0단계 기본 부품) 수치. 외형 효과(레이저·미사일·부스트 색)는 그대로
export function baseLoadout() {
  const L = loadout();
  for (const k of Object.keys(L)) if (k !== "fx") L[k] = 0;
  for (const [k, v] of Object.entries(Object.assign({}, ...SLOTS.map((slot) => partEffect(slot, "std", 0))))) L[k] = v;
  return L;
}
// 종합 성능 (1 = 기본 기체). 격납고 요약 막대용
export const RATINGS = [["speed", "기동"], ["fire", "화력"], ["def", "방어"], ["util", "지원"]];
export function ratings(L = loadout()) {
  const laser = Math.max(0.1, 1 + L.laserDmg) * Math.max(0.2, 1 + L.rate) * (1 + L.crit * (1 + L.critK)) * (1 + L.spread * (0.4 + L.spreadK) * 0.5);
  const msl = Math.max(0.1, 1 + L.mDmg) * (1 + (L.mStart + L.mCap * 0.5) / 8);
  return {
    speed: (1 + L.thrust) * (1 + L.boost * 0.3 + L.boostDur * 0.12),
    fire: laser * 0.7 + msl * 0.3,
    def: ((1 + L.hp) / Math.max(0.4, 1 + L.guard)) * (1 + L.shieldK * 0.2 + L.spawnShield / 400 + L.regen * 0.06 + L.repair * 0.1 - L.crash * 0.1),
    util: 1 - L.heat * 0.4 + L.cool * 0.4 + L.itemDur * 0.3 + L.overDur * 0.2 + L.gauge * 0.6 + L.gaugeStart / 100 - L.lock * 0.3 + L.range * 0.3 + L.emp * 0.1,
  };
}

// ── 스킬: 상점에서 사서 격납고에서 하나 장착. 스킬마다 Lv.1~20 스킬 트리 (Lv.2·3·5 는 두 갈래 분기, Lv.10·15·20 은 이정표 특수 효과, 나머지는 수치 단계) ──
//  단계는 스킬 포인트(SP)로 산다. SP 는 포인트로 사고, 살 때마다 값이 조금씩 오른다 (오래 쓰는 포인트 소비처). Lv.11~20 은 포인트·훈장도 든다
export { SKILLS, SKILL_MAX, SKILL_FORK_LV, SKILL_MS_LV, SKILL_SP_MAX, SKILL_TIER_SP, SKILL_TIER_PTS, skillRows, skillMilestone, skillFork, skillMs };
export const SP_BASE = 100, SP_STEP = 25, SP_SQ = 0.6;                       // n 번째 SP 값 = 100 + 25n + 0.6n² (10P 단위)
export const spPrice = (n = S().spb) => Math.round((SP_BASE + SP_STEP * n + SP_SQ * n * n) / 10) * 10;
export const spPoints = () => S().sp || 0;
export const spBought = () => S().spb || 0;
export function spBuy() {
  const s = S(), price = spPrice(s.spb || 0);
  if (!spend(price)) return false;
  s.sp = (s.sp || 0) + 1; s.spb = (s.spb || 0) + 1; changed(); return true;
}
export const RESPEC_COST = { 2: 150, 3: 300, 5: 600 };   // 고른 분기 바꾸기 (포인트)
export const skillOwns = (id) => !!SKILLS[id] && (SKILLS[id].price === 0 || !!S().owned[`skill:${id}`]);
export function skillBuy(id) {
  if (!SKILLS[id]) return false;
  if (skillOwns(id)) return true;
  if (!skillOpen(id)) return false;   // 파일럿 레벨이 모자라면 살 수 없다 (이미 가진 스킬은 그대로 쓴다)
  if (!spend(SKILLS[id].price)) return false;
  S().owned[`skill:${id}`] = 1; changed(); return true;
}
export const skillEquipped = () => (skillOwns(S().eq.skill) ? S().eq.skill : SKILL_DEF);
export function skillEquip(id) { if (!skillOwns(id)) return false; S().eq.skill = id; changed(); return true; }
export const skillLvEff = (id) => skillLv(id);   // 전투에 쓰는 레벨 (옛 한계 돌파가 없어져 저장 레벨과 같다)
export const skillLv = (id) => Math.max(1, Math.min(SKILL_MAX, Math.floor(+(S().sk || {})[id]) || 1));
// 분기 선택 [Lv2, Lv3, Lv5] (0 = A, 1 = B). 아직 사지 않은 단계도 0 으로 채워 돌려준다
export const skillBr = (id) => { const f = (S().skf || {})[id]; return SKILL_FORK_LV.map((_, i) => (Array.isArray(f) && f[i] === 1 ? 1 : 0)); };
// 단계 lv 에서 고른 갈래 (0/1), 아직 안 샀거나 분기 단계가 아니면 -1
export const skillChoice = (id, lv) => { const i = SKILL_FORK_LV.indexOf(lv); return i < 0 || skillLv(id) < lv ? -1 : skillBr(id)[i]; };
export const skillStatOf = (id, lv = skillLvEff(id), br = skillBr(id)) => skillStat(id, lv, br);
export const skillOptsOf = (id, lv = skillLvEff(id), br = skillBr(id)) => skillOpts(id, lv, br);
export const skillDescOf = (id, lv = skillLvEff(id), br = skillBr(id)) => skillDesc(id, lv, br);
export { skillStat, skillDesc, skillOpts };
// 단계 nl 을 사는 데 드는 것 { sp, pts, md } (Lv.11~20 은 SP + 포인트 + 훈장)
export const skillCost = (nl) => ({ sp: SKILL_TIER_SP[nl] || 0, pts: SKILL_TIER_PTS[nl] || 0, md: nl > SKILL_SP_MAX ? GR.upMedalOf(nl - 1) : 0 });
// 다음 단계 사기: 분기 단계면 c(0/1)로 갈래를 고른다. SP·포인트·훈장 중 하나라도 모자라면 false (아무것도 빠지지 않는다)
export function skillUp(id, c = 0) {
  if (!skillOwns(id)) return false;
  const lv = skillLv(id), nl = lv + 1, { sp: need, pts, md } = skillCost(nl), s = S();
  if (lv >= SKILL_MAX || lv >= upCap() || !((s.sp || 0) >= need) || !(s.pts >= pts) || !((s.md || 0) >= md)) return false;
  s.pts -= pts; s.md = (s.md || 0) - md;
  const i = SKILL_FORK_LV.indexOf(nl);
  if (i >= 0) { const f = skillBr(id); f[i] = c === 1 ? 1 : 0; s.skf[id] = f; }
  else if (!s.skf[id]) s.skf[id] = skillBr(id);
  s.sp -= need; (s.sk = s.sk && typeof s.sk === "object" ? s.sk : {})[id] = nl; changed(); return true;
}
// 고른 분기 바꾸기 (재설정): 이미 산 분기 단계만, 포인트 RESPEC_COST
export function skillRespec(id, lv, c) {
  const i = SKILL_FORK_LV.indexOf(lv), cur = skillChoice(id, lv);
  if (i < 0 || cur < 0 || (c !== 0 && c !== 1) || cur === c) return false;
  if (!spend(RESPEC_COST[lv])) return false;
  const s = S(), f = skillBr(id); f[i] = c; s.skf[id] = f; changed(); return true;
}
// 지금까지 이 스킬에 쓴 SP
export const skillSpSpent = (id) => { let n = 0; for (let l = 2; l <= skillLv(id); l++) n += SKILL_TIER_SP[l]; return n; };

// ── 훈장 🎖: 돌파 작전 3단계 이상을 이기면 받는다. 파츠 Lv.11~20 · 스킬 Lv.11~20 강화에 포인트와 함께 든다 ──

// ── 파일럿: 조종사 한 명의 성장. 경험치(포인트를 번 만큼 + 격추)로 Lv.1~20 → 능력치는 포인트로 사고 파일럿 레벨까지만 오른다, 레벨에 따라 스킬 해금 ──
//  능력치 5가지는 각각 최대 20단계, 단계마다 효과가 작다 (파츠 효과에 더해지고, 아래 PILOT_CAP 을 넘겨 올리지는 않는다)
//  대전(온라인·PvP)에서는 능력치가 꺼진다 (loadout(…, { pilot:false }) · baseLoadout). 연습 모드(비행훈련·자유 비행)는 경험치가 없다
export const PILOT_MAX = 20, PSTAT_MAX = 20;
const PST_OLD = 2, PST_OLDP = 200;   // 옛 방식(레벨마다 공짜 능력치 2)에서 남은 몫 → 하나에 200P 로 바꿔 준다
export const pstatCost = (n) => Math.round((150 * Math.pow(n + 1, 1.35)) / 50) * 50;   // n → n+1 단계: 150P 부터, 높을수록 비싸다
export const pstatEff = (n) => Math.min(n, 10) + Math.max(0, n - 10) * 0.6;            // 11단계부터는 효과 60%
const PXP_PTS = 0.2;                                   // 포인트 1 → 경험치 0.2
const PXP_EV = { kill: 1, boss: 14, capture: 4, turret: 0.5 };   // 격추 · 보스 · 점령 · 포탑
export const pilotNeed = (lv) => (lv >= PILOT_MAX ? 0 : 50 + 20 * (lv - 1) + 2 * (lv - 1) * (lv - 1));   // Lv.lv → lv+1 에 드는 경험치
const PXP_CUM = [0]; for (let l = 1; l < PILOT_MAX; l++) PXP_CUM.push(PXP_CUM[l - 1] + pilotNeed(l));
const lvOfXp = (xp) => { let l = 1; while (l < PILOT_MAX && xp >= PXP_CUM[l]) l++; return l; };
export const PSTATS = {
  aim:   { name: "사격", icon: "◎", per: { rate: 0.012, range: 0.01 },                       tx: "연사 +1.2% · 조준 거리 +1%" },
  agi:   { name: "기동", icon: "»", per: { thrust: 0.005, boost: 0.01 },                      tx: "추력 +0.5% · 부스트 +1%" },
  tough: { name: "내구", icon: "⬢", per: { hp: 0.015, guard: -0.008 },                        tx: "내구도 +1.5% · 받는 피해 −0.8%" },
  focus: { name: "집중", icon: "✦", per: { gauge: 0.012, lock: -0.015, cool: 0.01 },         tx: "스킬 충전 +1.2% · 락온 −1.5% · 냉각 +1%" },
  rec:   { name: "회복", icon: "✚", per: { regen: 0.08, spawnShield: 4 },                    tx: "재생 +0.08/초 · 출격 실드 +4" },
};
export const PSTAT_IDS = Object.keys(PSTATS);
// 파츠와 합쳐도 넘지 않는 합계 상한 (이미 파츠만으로 넘은 값은 건드리지 않는다 — 파일럿이 더해 키우지 않을 뿐)
const PILOT_CAP = { hp: 2.5, guard: -0.6, rate: 1.2, range: 0.8, thrust: 0.5, boost: 1.4, gauge: 1, lock: -0.65, cool: 1, regen: 6, spawnShield: 300, heat: -0.6, crit: 0.4, gaugeStart: 80 };
// 해금 목록: kind "skill" = 그 레벨부터 해당 스킬을 살 수 있다(장착은 스킬 탭 하나, 버튼도 하나) · "pas" = 자동 패시브
export const PILOT_SKILLS = [
  { id: "dash",     lv: 2,  kind: "skill", skill: "overdrive", name: "순간 가속",      tx: "오버드라이브 해금 — 잠깐 크게 빨라진다" },
  { id: "calm",     lv: 3,  kind: "pas", name: "침착한 손",      tx: "과열 누적 −8%", L: { heat: -0.08 } },
  { id: "scan",     lv: 4,  kind: "pas", name: "정찰 시야",      tx: "조준·락온 거리 +12%", L: { range: 0.12 } },
  { id: "aid",      lv: 5,  kind: "pas", name: "응급 수습",      tx: "출격 실드 +25", L: { spawnShield: 25 } },
  { id: "guard",    lv: 6,  kind: "skill", skill: "aegis", name: "방어막",           tx: "이지스 방벽 해금 — 막고 되돌려 보낸다" },
  { id: "sharp",    lv: 7,  kind: "pas", name: "정밀 사격",      tx: "치명타 확률 +3%", L: { crit: 0.03 } },
  { id: "salvo",    lv: 8,  kind: "skill", skill: "swarm", name: "유도탄 일제사격",   tx: "스웜 미사일 해금 — 여럿을 한꺼번에" },
  { id: "quick",    lv: 9,  kind: "pas", name: "재출격 숙련",    tx: "재출격 대기 3초 → 2초" },
  { id: "overload", lv: 10, kind: "pas", name: "과부하 사격",    tx: "4연속 격추하면 5초간 연사 +35% (30초마다)" },
  { id: "pulse",    lv: 12, kind: "skill", skill: "emp", name: "EMP 펄스",          tx: "EMP 쇼크웨이브 해금 — 주변 적을 멈춘다" },
  { id: "strike",   lv: 14, kind: "skill", skill: "orbital", name: "궤도 포격",     tx: "궤도 포격 해금 — 한 지점을 쓸어 낸다" },
  { id: "grit",     lv: 16, kind: "pas", name: "불굴",           tx: "쓰러질 피해를 한 번 버틴다 (90초마다)" },
  { id: "ace",      lv: 18, kind: "pas", name: "에이스",         tx: "시작 스킬 게이지 +20 · 충전 +6%", L: { gaugeStart: 20, gauge: 0.06 } },
];
let xpOn = true;
// ── 파일럿 캐릭터: 누구로 날지 고른다 (레벨 · 능력치는 함께 쓴다) ──
//  st: 타고난 능력치(1 = 찍은 능력치 두 단계 몫 · 음수 = 약점) · L: 늘 붙는 특성 효과 · tr: 전투 중 특성(combat.js 의 pc) · tx: 특성 설명
export const PCHARS = {
  base:   { who: "",       name: "기본 파일럿", role: "이름 없는 신입",            st: { aim: 2, agi: 2, tough: 2, focus: 2, rec: 2 },   tn: "빨리 배운다", tx: "경험치 +20%" },
  harin:  { who: "서하린", name: "서하린", role: "편대장 · 콜사인 은빛",      st: { aim: 5, agi: 2, tough: -1, focus: 3, rec: 0 },  tn: "급소 읽기",   tx: "치명타 확률 +6%", L: { crit: 0.06 } },
  doyun:  { who: "차도윤", name: "차도윤", role: "라이벌 · 최신예기 백야",    st: { aim: 2, agi: 6, tough: -2, focus: 2, rec: 0 },  tn: "멈추지 않는다", tx: "격추하면 2초간 연사 +15% · 부스트 +10%", L: { boost: 0.1 } },
  bau:    { who: "바우",   name: "바우",   role: "중장갑 담당 · 콜사인 곰",   st: { aim: 0, agi: -2, tough: 7, focus: 0, rec: 3 },  tn: "곰 가죽",     tx: "내구도가 절반 아래면 받는 피해 −20%" },
  yuri:   { who: "유리",   name: "유리",   role: "전자전 · 편대 막내",        st: { aim: 0, agi: 3, tough: -2, focus: 7, rec: 0 },  tn: "먼저 잡는 눈", tx: "락온 −15% · 조준 거리 +10%", L: { lock: -0.15, range: 0.1 } },
  hanbyul:{ who: "한별",   name: "한별",   role: "구조 드론 의무관",          st: { aim: -1, agi: 1, tough: 3, focus: 0, rec: 6 },  tn: "응급 처치",   tx: "격추할 때마다 내구도 4% 회복" },
  luka:   { who: "루카",   name: "루카",   role: "청동 편대 에이스",          st: { aim: 4, agi: 4, tough: -1, focus: 0, rec: 1 },  tn: "기세",        tx: "연속 격추마다 연사 +6% (최대 +30%)" },
  kang:   { who: "강 교관", name: "강 교관", role: "휴마 연합 비행단 교관",   st: { aim: 3, agi: -1, tough: 2, focus: 4, rec: 1 },  tn: "노련함",      tx: "과열 −12% · 시작 스킬 게이지 +25", L: { heat: -0.12, gaugeStart: 25 } },
};
export const pilotChar = () => (PCHARS[S().pl.ch] ? S().pl.ch : "base");
export function pilotPick(id) { if (!PCHARS[id] || pilotChar() === id) return false; S().pl.ch = id; changed(); return true; }
// 한 판을 시작할 때: 연습 모드는 경험치가 없다
export function pilotBegin(cfg) { xpOn = !(cfg && (cfg.mode === "training" || cfg.mode === "freestyle" || cfg.training)); }
// 대전(온라인·PvP)이 아니면 능력치를 쓴다
export const pilotFair = (cfg) => !(cfg && (cfg.net || cfg.pvp || cfg.mode === "pvp"));
// 저장 점검: 없거나 이상하면 Lv.1 · 능력치 0. 능력치는 레벨을 넘지 못한다
function pilotFix(s) {
  const o = (v) => v && typeof v === "object" && !Array.isArray(v);
  if (!o(s.pl)) s.pl = { xp: 0, pt: {} };
  s.pl.xp = Number.isFinite(+s.pl.xp) && +s.pl.xp > 0 ? Math.min(PXP_CUM[PILOT_MAX - 1], +s.pl.xp) : 0;
  if (!o(s.pl.pt)) s.pl.pt = {};
  const lv = lvOfXp(s.pl.xp); let left = (lv - 1) * PST_OLD;
  for (const id of PSTAT_IDS) { const n = Math.max(0, Math.floor(+s.pl.pt[id]) || 0); s.pl.pt[id] = Math.min(n, lv, PSTAT_MAX); left -= s.pl.pt[id]; }
  if (!s.pl.v2) { s.pl.v2 = 1; if (left > 0) { s.pts = (s.pts || 0) + left * PST_OLDP; notify(`남은 능력치 ${left} → +${(left * PST_OLDP).toLocaleString()}P`, "#9fe8ff"); } }
  for (const id of Object.keys(s.pl.pt)) if (!PSTATS[id]) delete s.pl.pt[id];
  const a = s.pl.acct;
  if (!(o(a) && typeof a.name === "string" && /^[0-9a-f]+$/.test(a.id || "") && /^[0-9a-f]{64}$/.test(a.h || ""))) delete s.pl.acct;
  if (typeof s.pl.last !== "string") delete s.pl.last;
  if (!Object.hasOwn(PCHARS, s.pl.ch)) delete s.pl.ch;
}
export const pilotLv = () => lvOfXp(S().pl.xp);
export function pilotXp() {
  const xp = S().pl.xp, lv = lvOfXp(xp), need = pilotNeed(lv), cur = xp - PXP_CUM[lv - 1];
  return { lv, xp, cur: lv >= PILOT_MAX ? 0 : cur, need, frac: lv >= PILOT_MAX ? 1 : Math.min(1, cur / need), max: lv >= PILOT_MAX };
}
function pilotXpAdd(n) {
  if (!xpOn || !(n > 0)) return;
  const p = S().pl, lv0 = lvOfXp(p.xp); if (pilotChar() === "base") n *= 1.2;
  if (!gain.lv0) gain.lv0 = lv0;
  const before = p.xp; p.xp = Math.min(PXP_CUM[PILOT_MAX - 1], p.xp + n); gain.xp += p.xp - before;
  const lv1 = lvOfXp(p.xp);
  if (lv1 > lv0) {
    notify(`파일럿 Lv.${lv1} · 강화 한계 Lv.${lv1}`, "#9fe8ff");
    for (const k of PILOT_SKILLS) if (k.lv > lv0 && k.lv <= lv1) notify(`새 ${k.kind === "skill" ? "스킬" : "패시브"} · ${k.name}`, "#9fe8ff");
  }
}
export const pilotStat = (id) => (PSTATS[id] ? S().pl.pt[id] || 0 : 0);
export const pilotSpent = () => PSTAT_IDS.reduce((a, id) => a + pilotStat(id), 0);
// 능력치 한 단계 사기: 파일럿 레벨까지만. 반환 "" 성공 · "max" · "lv" 레벨 한계 · "pts" 포인트 부족
export function pilotBuyWhy(id) { const n = pilotStat(id); return !PSTATS[id] || n >= PSTAT_MAX ? "max" : n >= pilotLv() ? "lv" : S().pts >= pstatCost(n) ? "" : "pts"; }
export function pilotBuy(id) { const w = pilotBuyWhy(id); if (w) return w; const s = S(), n = pilotStat(id); s.pts -= pstatCost(n); s.pl.pt[id] = n + 1; changed(); return ""; }
export const pilotHas = (id) => { const k = PILOT_SKILLS.find((x) => x.id === id); return !!k && pilotLv() >= k.lv; };
// 스킬을 살 수 있는 파일럿 레벨 (표에 없으면 처음부터)
export const skillReq = (id) => { const k = PILOT_SKILLS.find((x) => x.skill === id); return k ? k.lv : 1; };
export const skillOpen = (id) => skillOwns(id) || pilotLv() >= skillReq(id);
// 능력치·패시브가 주는 효과 합 (미리보기용으로도)
export function pilotEffect() {
  const e = {};
  const C = PCHARS[pilotChar()]; for (const id of PSTAT_IDS) { const n = pstatEff(pilotStat(id)) + (C.st[id] || 0) * 2; if (n) for (const [k, v] of Object.entries(PSTATS[id].per)) e[k] = (e[k] || 0) + v * n; }
  if (C.L) for (const [key, v] of Object.entries(C.L)) e[key] = (e[key] || 0) + v;
  for (const k of PILOT_SKILLS) if (k.L && pilotLv() >= k.lv) for (const [key, v] of Object.entries(k.L)) e[key] = (e[key] || 0) + v;
  return e;
}
function applyPilot(L) {
  const e = pilotEffect();
  for (const [k, v] of Object.entries(e)) {
    const cap = PILOT_CAP[k], cur = L[k] || 0;
    if (cap === undefined) { L[k] = cur + v; continue; }
    const nv = cur + v; if (cap < 0 ? v > 0 : v < 0) { L[k] = nv; continue; }   // 약점은 그대로 깎는다
    L[k] = cap < 0 ? Math.min(cur, Math.max(nv, cap)) : Math.max(cur, Math.min(nv, cap));   // 이미 상한을 넘은 값은 그대로, 파일럿이 더해 넘기지는 않는다
  }
}

// ── 파일럿 이름·코드: 다른 기기에서 이어 하기 ──
//  서버는 없고, claude.ai 아티팩트의 공유 DB(window.claude.use("db"))를 쓴다 → 쓸 수 없는 환경(github.io 등)에서는 기기 저장만 된다
//  문서 pilots/<이름을 16진수로> = { name, h: SHA-256("정규화이름:코드"), v, p: 진행, t: 시각 }.  코드는 해시로만 올린다
//  이름은 중복 불가(acquire 로 선점 후 확인). 받은 값은 믿지 않고 범위를 검사해 적용한다
const NAME_RE = /^[0-9a-z가-힣_-]{2,12}$/, CODE_RE = /^[0-9A-Za-z]{4,12}$/;
export const pilotNorm = (n) => String(n || "").normalize("NFC").toLowerCase().replace(/\s+/g, "");
export const pilotNameOk = (n) => NAME_RE.test(pilotNorm(n));
export const pilotCodeOk = (c) => CODE_RE.test(String(c || ""));
const hex = (u8) => [...u8].map((b) => b.toString(16).padStart(2, "0")).join("");
const nameId = (n) => hex(new TextEncoder().encode(pilotNorm(n)));
async function sha(t) {
  const sub = typeof crypto !== "undefined" && crypto.subtle;
  if (!sub) throw new Error("nocrypto");
  return hex(new Uint8Array(await sub.digest("SHA-256", new TextEncoder().encode(t))));
}
const hashOf = (n, c) => sha(`${pilotNorm(n)}:${c}`);
const tmo = (p, ms = 10000) => Promise.race([p, new Promise((_, rj) => setTimeout(() => rj(new Error("timeout")), ms))]);
let dbP = null, dbAt = 0;
// 공유 DB (없으면 null). 못 얻었으면 30초 뒤에 다시 시도
export function pilotDb() {
  if (dbP && (dbAt === 0 || Date.now() - dbAt < 30000)) return dbP;
  dbAt = 0;
  dbP = (async () => {
    const c = typeof window !== "undefined" ? window.claude : null;
    if (!c || typeof c.use !== "function") return null;
    try { const db = await Promise.race([c.use("db"), new Promise((r) => setTimeout(() => r(null), 11000))]); return db && typeof db.doc === "function" ? db : null; } catch (_) { return null; }
  })().then((db) => { if (!db) dbAt = Date.now(); return db; });
  return dbP;
}
export const pilotDbReset = () => { dbP = null; dbAt = 0; };   // (점검용) 다시 찾기
export const pilotAcct =() => { const a = S().pl.acct; return a ? { name: a.name, id: a.id } : null; };
// 지금 진행을 올릴 작은 객체
function pilotPack() {
  const s = S(), sk = {}, skf = {}, own = [];
  for (const id of Object.keys(SKILLS)) {
    if (SKILLS[id].price > 0 && s.owned[`skill:${id}`]) own.push(id);
    if ((s.sk[id] || 1) > 1) sk[id] = skillLv(id);
    if (Array.isArray(s.skf[id])) skf[id] = skillBr(id);
  }
  return { xp: Math.round(s.pl.xp * 10) / 10, pt: { ...s.pl.pt }, ch: pilotChar(), eq: skillEquipped(), own, sk, skf };
}
// 받은 진행을 검사해 적용 (손상·조작된 값은 범위로 깎는다)
function pilotApply(p) {
  const s = S(), num = (v, lo, hi) => Math.max(lo, Math.min(hi, Number.isFinite(+v) ? +v : lo));
  if (!p || typeof p !== "object") return false;
  s.pl.xp = num(p.xp, 0, PXP_CUM[PILOT_MAX - 1]);
  s.pl.pt = {}; if (p.pt && typeof p.pt === "object") for (const id of PSTAT_IDS) s.pl.pt[id] = Math.floor(num(p.pt[id], 0, PSTAT_MAX));
  if (typeof p.ch === "string" && PCHARS[p.ch]) s.pl.ch = p.ch;
  if (Array.isArray(p.own)) for (const id of p.own) if (typeof id === "string" && SKILLS[id] && SKILLS[id].price > 0) s.owned[`skill:${id}`] = 1;
  if (p.sk && typeof p.sk === "object") for (const id of Object.keys(SKILLS)) { const n = Math.floor(num(p.sk[id], 1, SKILL_MAX)); if (n > (s.sk[id] || 1)) { s.sk[id] = n; if (Array.isArray(p.skf && p.skf[id])) s.skf[id] = SKILL_FORK_LV.map((_, i) => (p.skf[id][i] === 1 ? 1 : 0)); } }
  if (typeof p.eq === "string" && SKILLS[p.eq] && skillOwns(p.eq)) s.eq.skill = p.eq;
  pilotFix(s);
  return true;
}
const cleanDoc = (d) => (d && typeof d === "object" && typeof d.h === "string" && /^[0-9a-f]{64}$/.test(d.h) ? d : null);
const DEV = Math.random().toString(36).slice(2, 10);
// 등록: 이름이 비어 있으면 만들고 지금 진행을 올린다. 반환 { ok, msg }
export async function pilotRegister(name, code) {
  if (!pilotNameOk(name)) return { ok: false, msg: "이름은 2~12자 (한글·영문·숫자·_ -)" };
  if (!pilotCodeOk(code)) return { ok: false, msg: "코드는 영문·숫자 4~12자" };
  const db = await pilotDb(); if (!db) return { ok: false, msg: "이 환경에서는 쓸 수 없습니다" };
  try {
    const h = await hashOf(name, code), ref = db.doc(`pilots/${nameId(name)}`);
    if (typeof ref.acquire === "function") { const r = await tmo(ref.acquire({ holder: DEV, ttlMs: 8000 })); if (!r || !r.acquired) return { ok: false, msg: "잠시 뒤 다시 시도하세요" }; }
    const snap = await tmo(ref.get());
    if (snap.exists && cleanDoc(snap.data())) return { ok: false, msg: "이미 사용 중인 이름입니다" };
    const pack = pilotPack();
    await tmo(ref.set({ name: String(name).trim().slice(0, 12), h, v: 1, p: pack, t: Date.now() }));
    const s = S(); s.pl.acct = { name: String(name).trim().slice(0, 12), id: nameId(name), h }; s.pl.last = JSON.stringify(pack); changed();
    return { ok: true, msg: "등록했습니다" };
  } catch (e) { return { ok: false, msg: "연결하지 못했습니다" }; }
}
// 로그인(다른 기기): 이름+코드가 맞으면 진행을 내려받아 이 기기를 그 파일럿으로
export async function pilotLogin(name, code) {
  if (!pilotNameOk(name) || !pilotCodeOk(code)) return { ok: false, msg: "이름 또는 코드가 맞지 않습니다" };
  const db = await pilotDb(); if (!db) return { ok: false, msg: "이 환경에서는 쓸 수 없습니다" };
  try {
    const h = await hashOf(name, code), snap = await tmo(db.doc(`pilots/${nameId(name)}`).get()), d = snap.exists ? cleanDoc(snap.data()) : null;
    if (!d || d.h !== h) return { ok: false, msg: "이름 또는 코드가 맞지 않습니다" };
    pilotApply(d.p);
    const s = S(); s.pl.acct = { name: typeof d.name === "string" ? d.name.slice(0, 12) : String(name).trim(), id: nameId(name), h }; s.pl.last = JSON.stringify(pilotPack()); changed();
    return { ok: true, msg: "불러왔습니다" };
  } catch (e) { return { ok: false, msg: "연결하지 못했습니다" }; }
}
export function pilotLogout() { const s = S(); delete s.pl.acct; delete s.pl.last; changed(); return { ok: true, msg: "로그아웃했습니다" }; }
// 변경: 현재 코드 확인 → 이름이 다르면 새 이름 등록 후 옛 문서 삭제, 새 코드가 있으면 코드 변경
export async function pilotChange(name, code, newCode) {
  const s = S(), a = s.pl.acct; if (!a) return { ok: false, msg: "로그인이 필요합니다" };
  const nc = newCode ? newCode : code;
  if (!pilotNameOk(name)) return { ok: false, msg: "이름은 2~12자 (한글·영문·숫자·_ -)" };
  if (!pilotCodeOk(nc) || !pilotCodeOk(code)) return { ok: false, msg: "코드는 영문·숫자 4~12자" };
  const db = await pilotDb(); if (!db) return { ok: false, msg: "이 환경에서는 쓸 수 없습니다" };
  try {
    if ((await hashOf(a.name, code)) !== a.h) return { ok: false, msg: "코드가 맞지 않습니다" };
    const nid = nameId(name), h = await hashOf(name, nc), pack = pilotPack();
    if (nid === a.id) {
      await tmo(db.doc(`pilots/${a.id}`).set({ name: String(name).trim().slice(0, 12), h, v: 1, p: pack, t: Date.now() }));
      a.name = String(name).trim().slice(0, 12); a.h = h; s.pl.last = JSON.stringify(pack); changed();
      return { ok: true, msg: "코드를 바꿨습니다" };
    }
    const ref = db.doc(`pilots/${nid}`);
    if (typeof ref.acquire === "function") { const r = await tmo(ref.acquire({ holder: DEV, ttlMs: 8000 })); if (!r || !r.acquired) return { ok: false, msg: "잠시 뒤 다시 시도하세요" }; }
    const snap = await tmo(ref.get());
    if (snap.exists && cleanDoc(snap.data())) return { ok: false, msg: "이미 사용 중인 이름입니다" };
    await tmo(ref.set({ name: String(name).trim().slice(0, 12), h, v: 1, p: pack, t: Date.now() }));
    try { await tmo(db.doc(`pilots/${a.id}`).delete()); } catch (_) { /* 옛 문서는 다음에 정리 */ }
    s.pl.acct = { name: String(name).trim().slice(0, 12), id: nid, h }; s.pl.last = JSON.stringify(pack); changed();
    return { ok: true, msg: "이름을 바꿨습니다" };
  } catch (e) { return { ok: false, msg: "연결하지 못했습니다" }; }
}
// 맞추기: 원격에 더 앞선 진행(경험치)이 있으면 받아 오고, 아니면 바뀐 내 진행을 올린다. 한 번에 하나만 쓴다
let syncing = false, syncTimer = 0;
export async function acctSync() {
  const s = S(), a = s.pl.acct;
  if (!a || syncing) return false;
  syncing = true;
  try {
    const db = await pilotDb(); if (!db) return false;
    const ref = db.doc(`pilots/${a.id}`), snap = await tmo(ref.get()), d = snap.exists ? cleanDoc(snap.data()) : null;
    if (d && d.h !== a.h) { delete s.pl.acct; delete s.pl.last; changed(); return false; }   // 다른 기기에서 코드를 바꿨다: 다시 로그인해야 한다
    const mine = pilotPack(), str = JSON.stringify(mine);
    if (d && d.p && Number(d.p.xp) > mine.xp + 0.05 && str === s.pl.last) { pilotApply(d.p); s.pl.last = JSON.stringify(pilotPack()); changed(); return true; }   // 내가 안 바꿨고 원격이 앞섰다
    if (d && d.p && Number(d.p.xp) > mine.xp + 0.05 && str !== s.pl.last) pilotApply({ ...mine, xp: Number(d.p.xp), pt: d.p.pt });   // 둘 다 바뀌었으면 경험치가 큰 쪽
    const now = pilotPack(), ns = JSON.stringify(now);
    if (!d || ns !== s.pl.last) { await tmo(ref.set({ name: a.name, h: a.h, v: 1, p: now, t: Date.now() })); }
    s.pl.last = ns; save();
    return true;
  } catch (_) { return false; } finally { syncing = false; }
}
function acctPoke() {
  if (typeof window === "undefined" || !records.gp || !records.gp.pl || !records.gp.pl.acct || syncTimer) return;
  syncTimer = setTimeout(() => { syncTimer = 0; acctSync(); }, 4000);
}
export const medals = () => S().md || 0;
export function addMedals(n, why) { if (!(n > 0)) return; const s = S(); s.md = (s.md || 0) + n; gain.md += n; changed(); if (why) notify(`+${n}🎖  ${why}`, "#ffb02e"); }
