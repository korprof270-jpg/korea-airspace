// 돌파 작전 진행 저장: 맵마다 미션 1→15를 한 번의 진행(run)으로 잇는다
//  records["strikeRun:<기본맵>"] = { v: 1, m, pts, up, lives, cont, dead? }  (0 = 진행 없음, 없음(undefined) = 옛 기록을 아직 옮기지 않음)
//   m     다음에 할 미션 (1~15)
//   pts·up 그 미션을 시작할 때의 ⓟ·업그레이드 (미션 도중에는 바뀌지 않는다 — 이어하기는 늘 미션 처음부터)
//   lives 남은 목숨 (진행 전체에 7개, 미션 사이에 채우지 않는다. 미션 도중 잃으면 바로 줄여 적는다)
//   cont  이어하기(1회)를 썼는가   · dead: 목숨 0인 채로 나갔다 → 다음에 불러올 때 실패로 처리
//  목숨 0: 이어하기를 안 썼으면 그 미션 처음(ⓟ·업그레이드 그대로)부터 목숨 4개로, 이미 썼으면 진행을 지운다 (미션 1부터)
import { records, save } from "../config.js";

export const RUN_LIVES = 7, CONT_LIVES = 4, RUN_N = 15, M1_PTS = 150;
export const RUN_DIFF = ["easy", "easy", "easy", "normal", "normal", "normal", "normal", "normal", "normal", "hard", "hard", "hard", "hard", "hard", "hard"];
// 옛 기록(작전을 골라 하던 때)을 옮길 때·협동에 손님으로 낄 때만 쓰는 따라잡기 ⓟ (옛 출발 보급 표)
const CATCH_PTS = [150, 350, 600, 900, 1250, 1700, 2100, 2600, 3000, 3450, 3900, 4400, 5000, 5600, 6300];
const key = (map) => `strikeRun:${map}`;
const cl = (v, a, b) => Math.max(a, Math.min(b, v));
const tidy = (st) => ({ v: 1, m: cl(st.m | 0 || 1, 1, RUN_N), pts: Math.max(0, Math.floor(+st.pts || 0)), up: Object.assign({}, st.up || {}), lives: cl(st.lives | 0 || RUN_LIVES, 1, RUN_LIVES), cont: st.cont ? 1 : 0 });

// 저장된 진행 (없으면 null). 옛 기록 옮기기 · 목숨 0인 채로 나간 진행의 실패 처리도 여기서
export function loadRun(map) {
  const k = key(map); let st = records[k];
  if (st === undefined) {
    const done = cl(records[`strikeOp:${map}`] | 0, 0, RUN_N);   // 옛 기록: 깬 작전 가운데 가장 높은 것
    if (done < 1 || done >= RUN_N) return null;
    st = records[k] = { v: 1, m: done + 1, pts: CATCH_PTS[done], up: {}, lives: RUN_LIVES, cont: 0 }; save();
  }
  if (!st || typeof st !== "object") return null;
  if (st.dead) {
    if (st.cont) { records[k] = 0; save(); return null; }
    st = records[k] = Object.assign(tidy(st), { lives: CONT_LIVES, cont: 1 }); save();
  }
  return tidy(st);
}
export function saveRun(map, st) { records[key(map)] = tidy(st); save(); }
export function wipeRun(map) { records[key(map)] = 0; save(); }
export const runMission = (map) => { const st = loadRun(map); return st ? st.m : 1; };

// 미션 도중 목숨이 줄었다 (snap = 그 미션을 시작할 때의 { pts, up, lives, cont }). 산 목숨은 미션을 깨야 저장된다
export function markLives(map, m, snap, lives) {
  const k = key(map), cur = records[k];
  const st = cur && typeof cur === "object" && (cur.m | 0) === m ? cur : { v: 1, m, pts: snap.pts, up: Object.assign({}, snap.up), lives: snap.lives, cont: snap.cont ? 1 : 0 };
  if (lives <= 0) st.dead = 1; else { delete st.dead; st.lives = Math.min(st.lives | 0 || RUN_LIVES, lives); }
  records[k] = st; save();
}
// 미션 성공 → 다음 미션으로 (15를 깨면 진행 끝)
export function clearRun(map, m, pts, up, lives, cont) {
  if (m >= RUN_N) return wipeRun(map);
  saveRun(map, { m: m + 1, pts, up, lives: cl(lives | 0, 1, RUN_LIVES), cont });
}
// 미션 실패 → "cont": 이어하기(1회)를 써서 그 미션 처음으로 · "over": 진행 끝 (미션 1부터)
export function failRun(map, m, snap) {
  if (snap.cont) { wipeRun(map); return "over"; }
  saveRun(map, { m, pts: snap.pts, up: snap.up, lives: CONT_LIVES, cont: 1 });
  return "cont";
}
// 출격 설정 맞추기: 진행(cfg.run)이면 미션 번호·난이도는 늘 저장된 진행에서 (다시 시작·이어하기 모두 같은 길)
export function runCfg(cfg) {
  if (cfg && cfg.mode === "strike" && cfg.run) { cfg.op = runMission(cfg.map); cfg.difficulty = RUN_DIFF[cfg.op - 1]; }
  return cfg;
}
// 협동 손님: 방장의 미션에 낀다. 내 진행이 있으면 그 ⓟ·업그레이드로, 없으면 따라잡기 ⓟ (손님의 진행은 저장하지 않는다)
export function guestCarry(map, op) {
  const st = loadRun(map);
  return st ? { op, map, pts: Math.max(st.pts, st.m < op ? CATCH_PTS[op - 1] : 0), up: st.up, lives: RUN_LIVES } : { op, map, pts: CATCH_PTS[op - 1], up: {}, lives: RUN_LIVES };
}
