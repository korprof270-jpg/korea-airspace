// 돌파 작전 캠페인 진행 저장: 진영(지구 → 기계제국 → 에일)마다 미션 1→30를 한 번의 진행(run)으로 잇는다
//  · 미션마다 그 진영의 다른 맵에서 (campMap — 진영의 맵 목록은 보스 테마 표 bossdefs.js THEMES.fac 에서)
//  · records["strikeCamp:<진영>"] = { v: 1, m, pts, up, lives, cont, dead? }  (0 = 진행 없음, 없음(undefined) = 옛 기록을 아직 옮기지 않음)
//     m     다음에 할 미션 (1~30)
//     pts·up 지금의 ⓟ·업그레이드 (미션 도중에도 업그레이드·목숨 구입·스테이지 통과·나가기 때 함께 적는다 — 이어하기는 미션 처음부터, 산 것은 그대로)
//     lives 남은 목숨 (진행 전체에 5개, 미션 사이에 채우지 않는다. 미션 도중 잃으면 바로 줄여 적는다)
//     cont  이어하기(1회)를 썼는가   · dead: 목숨 0인 채로 나갔다 → 다음에 불러올 때 실패로 처리
//    records["strikeCampOp:<진영>"] = 그 캠페인에서 깬 가장 높은 미션 (15 → 다음 캠페인이 열린다 · 첫 승리 훈장)
//  · 목숨 0: 이어하기를 안 썼으면 그 미션 처음(ⓟ·업그레이드 그대로)부터 목숨 3개로, 이미 썼으면 진행을 지운다 (미션 1부터)
//  · 옛 기록(맵마다 작전을 골라 하던 때 records["strikeOp:<맵>"]): 진영의 맵 가운데 가장 멀리 간 것을 그 캠페인의 진행으로 옮긴다
import { records, save } from "../config.js";
import { MAPS } from "../maps/index.js";
import { THEMES } from "./bossdefs.js";

export const RUN_LIVES = 5, CONT_LIVES = 3, RUN_N = 30, OPEN_N = 15, M1_PTS = 150;
export const RUN_DIFF = ["easy", "easy", "easy", "normal", "normal", "normal", "normal", "normal", "normal", "hard", "hard", "hard", "hard", "hard", "hard", ...Array(15).fill("hard")];   // OPEN_N: 다음 진영·다음 난이도가 열리는 미션 (1막 끝)
// 캠페인: need 앞 캠페인(미션 15를 깨면 열린다) · hp/cnt 적 체력·수 배율(미션 표 OPS 값에 곱한다) · tbl 미션 1~15의 맵 (묶음 최종전 5·7·12·15는 어울리는 맵)
export const CAMPS = [
  { id: "earth", name: "지구", icon: "🌏", hp: 1, cnt: 1,
    tbl: ["city", "airbase", "canyon", "island", "factory", "canyon", "city", "snow", "island", "frost", "canyon", "airbase", "factory", "moon", "city",
      "frost", "canyon", "island", "snow", "airbase", "island", "airbase", "city", "factory", "canyon", "island", "airbase", "canyon", "airbase", "moon"] },   // 궁궐(palace)은 맵 목록에 없어 뺐다
  { id: "machine", name: "기계제국", icon: "⚙️", need: "earth", hp: 1.1, cnt: 1.06,
    tbl: ["outpost", "spaceport", "vault", "outpost", "foundry", "empire", "vault", "spaceport", "outpost", "foundry", "spaceport", "orbit", "vault", "foundry", "empire",
      "spaceport", "foundry", "outpost", "orbit", "vault", "empire", "foundry", "outpost", "spaceport", "vault", "orbit", "empire", "foundry", "spaceport", "orbit"] },
  { id: "ail", name: "에일", icon: "👾", need: "machine", hp: 1.2, cnt: 1.12,
    tbl: ["aildune", "ailwood", "ailsea", "ailsky", "ail", "ailwood", "ailsea", "aildune", "ailsky", "ailwood", "ailsea", "ailsky", "aildune", "ailsea", "ail",
      "ailsky", "aildune", "ailwood", "ailsea", "ail", "aildune", "ailsky", "ailwood", "ail", "ailsea", "aildune", "ailsky", "ailwood", "ailsea", "ail"] },
];
export const campOf = (id) => CAMPS.find((c) => c.id === id) || CAMPS[0];
// 난이도 단계 (진영마다 따로): 일반 15미션을 모두 깨면 그 진영의 하드, 하드 15미션을 모두 깨면 헬이 열린다. 진행·기록은 난이도마다 따로 저장
//  hp 적 체력 · dmg 적이 주는 피해 · cnt 적 수 · elite 적 구성 단계(tierInfo 에 더한다 — 에이스·방패기·저격기·중전차 비중) 
//  bossK 보스 체력 추가 배율(hp 에 곱한다 → 보스 하드 ×2.25·헬 ×3.5) · phases 보스 단계 수 · th 단계가 바뀌는 체력 비율 · add2 4단계 이후 전용 패턴(spiral 나선 · meteor 유성 낙하)
//  pat 보스 패턴 간격 · combo 보스 패턴 겹치기 확률 더하기 · dense 탄막 밀도(일제 사격 발수) · add 난이도 전용 보스 패턴(bosspatterns.js)
//  pts 정비소 포인트 배율 · medal 훈장 배율(올림) · luck 보상 운 더하기(상위 등급 확률) · 목숨·회복은 일반과 같다
//  일반은 옛 키 그대로(records["strikeCamp:<진영>"]) → 옛 세이브가 일반 진행으로 이어진다. 하드·헬은 키 뒤에 ":hard" · ":hell"
export const TIERS = [
  { id: "normal", name: "일반", icon: "", hp: 1, dmg: 1, cnt: 1, elite: 0, pat: 1, combo: 0, dense: 1, add: [], upMax: 15, pts: 1, medal: 1, luck: 0 },
  { id: "hard", name: "하드", icon: "🔥", need: "normal", hp: 1.5, dmg: 1.5, cnt: 1.5, elite: 0.25, pat: 0.78, combo: 0.2, dense: 1.35, add: ["cross"], add2: ["spiral"], bossK: 1.5, phases: 4, upMax: 20, th: [0.75, 0.5, 0.25], pts: 1.5, medal: 1.5, luck: 0.3 },
  { id: "hell", name: "헬", icon: "💀", need: "hard", hp: 2, dmg: 2.1, cnt: 2, elite: 0.5, pat: 0.62, combo: 0.35, dense: 1.6, add: ["cross", "bloom"], add2: ["spiral", "meteor"], bossK: 1.75, phases: 5, upMax: 25, th: [0.8, 0.6, 0.4, 0.2], pts: 2.2, medal: 2, luck: 0.6 },
];
export const tierInfo = (id) => TIERS.find((t) => t.id === id) || TIERS[0];
const sfx = (t) => { const T = tierInfo(t); return T.id === "normal" ? "" : `:${T.id}`; };
const FIN = new Set([5, 7, 12, 15, 20, 22, 27, 30]);
const _maps = {}, _tbl = {};
// 진영의 맵 (돌파 작전을 할 수 있는 기본맵): 보스 테마 표의 fac
export function campMaps(id) {
  return _maps[id] || (_maps[id] = Object.keys(THEMES).filter((k) => THEMES[k].fac === id && MAPS[k] && MAPS[k].combat));
}
// 미션 1~15 → 기본맵. 표에 없는 맵(지워진 맵)은 차례로 돌려 채우고, 한 번도 안 쓰인 맵은 겹치는 미션(최종전 제외)에 넣는다
export function campTable(id) {
  if (_tbl[id]) return _tbl[id];
  const L = campMaps(id), t = campOf(id).tbl.map((m, i) => (L.includes(m) ? m : L[i % L.length]));
  for (const m of L) if (!t.includes(m)) { const i = t.findIndex((x, j) => !FIN.has(j + 1) && t.indexOf(x) !== j); if (i >= 0) t[i] = m; }
  return (_tbl[id] = t);
}
export const campMap = (id, m) => campTable(campOf(id).id)[cl(m | 0 || 1, 1, RUN_N) - 1];
// 옛 출발 보급 표: 옛 기록을 옮길 때만 쓴다 (그 작전에서 새로 시작하면 받던 ⓟ)
const CATCH_PTS = [150, 350, 600, 900, 1250, 1700, 2100, 2600, 3000, 3450, 3900, 4400, 5000, 5600, 6300];
const key = (c, t) => `strikeCamp:${c}${sfx(t)}`, okey = (c, t) => `strikeCampOp:${c}${sfx(t)}`;
function cl(v, a, b) { return Math.max(a, Math.min(b, v)); }
const tidy = (st) => ({ v: 1, m: cl(st.m | 0 || 1, 1, RUN_N), pts: Math.max(0, Math.floor(+st.pts || 0)), up: Object.assign({}, st.up || {}), lives: cl(st.lives | 0 || RUN_LIVES, 1, RUN_LIVES), cont: st.cont ? 1 : 0 });

// 옛 기록 옮기기 (캠페인마다 한 번): 진영 맵들의 strikeOp 가운데 가장 높은 것 → 깬 미션 기록 + 그 다음 미션부터 이어하기 (목숨 7 · 이어하기 안 씀)
function migrate(c) {
  if (records[key(c)] !== undefined) return;
  let done = 0; for (const m of campMaps(c)) done = Math.max(done, cl(records[`strikeOp:${m}`] | 0, 0, RUN_N));
  if (!done) return;
  records[okey(c)] = Math.max(records[okey(c)] | 0, done);
  records[key(c)] = done < CATCH_PTS.length ? { v: 1, m: done + 1, pts: CATCH_PTS[done], up: {}, lives: RUN_LIVES, cont: 0 } : 0;
  save();
}
// 15 미션 때 끝까지 깬 진행 → 미션 16 부터 이어서 (한 번만)
function act2(c, t) {
  const f = `strikeAct2:${c}${sfx(t)}`; if (records[f]) return;
  const done = records[okey(c, t)] | 0; if (done < 15) return;
  records[f] = 1;
  if (done === 15 && !records[key(c, t)]) records[key(c, t)] = { v: 1, m: 16, pts: 12000, up: {}, lives: RUN_LIVES, cont: 0 };
  save();
}
// 캠페인에서 깬 가장 높은 미션 · 열렸는가 (앞 캠페인을 다 깼거나, 옛 기록으로 이미 진행이 있는 캠페인)
export const campDone = (c, t) => { migrate(c); return cl(records[okey(c, t)] | 0, 0, RUN_N); };
export function campOpen(c) { const C = campOf(c); return !C.need || campDone(C.need) >= OPEN_N || campDone(C.id) > 0 || !!loadRun(C.id); }
// 난이도가 열렸는가: 일반 = 진영이 열렸는가 · 하드 = 그 진영 일반 15 · 헬 = 그 진영 하드 15 (이미 진행·기록이 있으면 열린 채로)
export function tierOpen(c, t) {
  const C = campOf(c), T = tierInfo(t);
  if (!T.need) return campOpen(C.id);
  return campDone(C.id, T.need) >= OPEN_N || campDone(C.id, T.id) > 0 || !!loadRun(C.id, T.id);
}

// 저장된 진행 (없으면 null). 목숨 0인 채로 나간 진행의 실패 처리도 여기서
export function loadRun(c, t) {
  migrate(c); act2(c, t);
  const k = key(c, t); let st = records[k];
  if (!st || typeof st !== "object") return null;
  if (st.dead) {
    if (st.cont) { records[k] = 0; save(); return null; }
    st = records[k] = Object.assign(tidy(st), { lives: CONT_LIVES, cont: 1 }); save();
  }
  return tidy(st);
}
export function saveRun(c, st, t) { records[key(c, t)] = tidy(st); save(); }
let _wipes = 0;   // '처음부터'로 지운 횟수 (판 도중 지웠으면 그 판을 나갈 때 진행을 되살리지 않는다 — strike._saveRun)
export const wipeCount = () => _wipes;
export function wipeRun(c, t) { migrate(c); records[key(c, t)] = 0; _wipes++; save(); }
export const runMission = (c, t) => { const st = loadRun(c, t); return st ? st.m : 1; };

// 미션 도중 목숨이 줄었다 (snap = 그 미션을 시작할 때의 { pts, up, lives, cont }). 산 목숨은 미션을 깨야 저장된다
export function markLives(c, m, snap, lives, t) {
  const k = key(c, t), cur = records[k];
  const st = cur && typeof cur === "object" && (cur.m | 0) === m ? cur : { v: 1, m, pts: snap.pts, up: Object.assign({}, snap.up), lives: snap.lives, cont: snap.cont ? 1 : 0 };
  if (lives <= 0) st.dead = 1; else { delete st.dead; st.lives = Math.min(st.lives | 0 || RUN_LIVES, lives); }
  records[k] = st; save();
}
// 미션 도중 지갑 저장 (업그레이드·목숨 구입, 스테이지 통과, 나가기): ⓟ·업그레이드·목숨을 한 번에 적는다 — 업그레이드만 남고 ⓟ만 사라지는 일이 없게
//  목숨 0(dead)으로 적힌 진행은 건드리지 않는다 (불러올 때 실패 처리)
export function markWallet(c, m, snap, w, t) {
  const k = key(c, t), cur = records[k];
  const st = cur && typeof cur === "object" && (cur.m | 0) === m ? cur : { v: 1, m, lives: snap.lives, cont: snap.cont ? 1 : 0 };
  if (st.dead) return;
  st.pts = Math.max(0, Math.floor(+w.pts || 0)); st.up = Object.assign({}, w.up || {});
  if (w.lives > 0) st.lives = cl(w.lives | 0, 1, RUN_LIVES);
  records[k] = st; save();
}
// 미션 성공 → 다음 미션으로 (15를 깨면 다음 캠페인·난이도가 열리고 30을 깨면 진행 끝). 돌려주는 값: 이 캠페인에서 처음 깬 미션인가
export function clearRun(c, m, pts, up, lives, cont, t) {
  const first = m > campDone(c, t);
  if (first) records[okey(c, t)] = m;
  if (m === 15) records[`strikeAct2:${c}${sfx(t)}`] = 1;
  if (m >= RUN_N) wipeRun(c, t); else saveRun(c, { m: m + 1, pts, up, lives: cl(lives | 0, 1, RUN_LIVES), cont }, t);
  return first;
}
// 미션 실패(목숨 0) → "cont": 이어하기(1회)를 써서 그 미션 처음으로, 목숨 3 · "over": 진행 끝 (미션 1부터)
export function failRun(c, m, snap, t) {
  if (snap.cont) { wipeRun(c, t); return "over"; }
  saveRun(c, { m, pts: snap.pts, up: snap.up, lives: CONT_LIVES, cont: 1 }, t);
  return "cont";
}
// 출격 설정 맞추기: 진행(cfg.run + cfg.camp)이면 미션 번호·맵·난이도는 늘 저장된 진행에서 (다시 시작·이어하기·협동 모두 같은 길)
export function runCfg(cfg) {
  if (cfg && cfg.mode === "strike" && cfg.run && cfg.camp) { cfg.camp = campOf(cfg.camp).id; cfg.tier = tierOpen(cfg.camp, cfg.tier) ? tierInfo(cfg.tier).id : "normal"; cfg.op = runMission(cfg.camp, cfg.tier); cfg.map = campMap(cfg.camp, cfg.op); cfg.difficulty = RUN_DIFF[cfg.op - 1]; }
  return cfg;
}
