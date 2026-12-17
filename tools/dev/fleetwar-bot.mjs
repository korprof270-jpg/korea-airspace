// 함대전 균형 점검: 규칙 봇이 우주 전장 한 판을 끝까지 돌린다 (화면 없이 fleetwarcore.js 만).  node tools/dev/fleetwar-bot.mjs [판 수] [orders: 1(기본) 함대 명령을 준다 · 0 안 준다(자동만)] [난이도] [행성 목록 0,1,2…]
//  봇: 전략은 후보 가운데 아무거나. 우리 기함은 자동 조종(가장 가까운 대형함을 향해 가서 주포를 쏜다)
//  함대 명령(orders=1): 몇 초마다 놀고 있는 우리 함대에게 — 기함 가까이의 적 함대를 모두 같이 친다(집중), 약해진 함대는 기함 곁으로 물린다. 0 이면 아군 지휘관의 자동 운영만
globalThis.localStorage = { getItem() { return null; }, setItem() {} };
const FW = await import("../../sim/js/fleetwarcore.js");
const N = +process.argv[2] || 40, ORD = process.argv[3] !== "0";
let seed = 12345; const R = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);

function bot(B) {
  if (!ORD || B.t < 8) return;
  const me = B.me, mine = FW.myFleets(B).filter((f) => f.id !== 0 && FW.fleetAlive(B, f));
  if (!mine.length) return;
  // 기함에서 가장 가까운 적 함대 하나에 집중 (적 기함 함대면 더 가중)
  let tf = null, bd = 1e12;
  for (const f of B.F) { if (f.side !== 1 || !FW.fleetAlive(B, f)) continue; const p = FW.fleetPos(B, f); const d = Math.hypot(p.x - me.x, p.y - me.y, p.z - me.z) * (f.ships.includes(B.foeFlag) && B.obj === "flag" ? 0.7 : 1); if (d < bd) { bd = d; tf = f; } }
  for (const f of mine) {
    const hp = FW.fleetHp(B, f);
    if (hp < 0.3) { FW.order(B, [f.id], { k: "follow", tgt: me.id }); continue; }
    if (f.ord && f.ord.src === "me" && B.t - f.ord.t < 14 && f.ord.k === "atk") continue;
    if (tf) FW.order(B, [f.id], { k: "atk", tf: tf.id, tgt: -1 });
    else if (B.obj === "fort") FW.order(B, [f.id], { k: "atk", tf: -1, tgt: B.foeSta });
  }
}
function run(diff, p) {
  let win = 0, time = 0, goals = 0, hq = {}, kills = 0, lost = 0;
  for (let i = 0; i < N; i++) {
    const st = FW.newState(diff, (R() * 2 ** 31) | 0); for (let j = 0; j < p; j++) st.done[j] = 1;
    FW.enter(st, p); FW.choose(st, st.th.strats[(R() * 3) | 0]);
    const B = FW.runToEnd(st, bot);
    const w = B.over.win; const key = (B.over.win ? "W" : "L") + B.over.why[0]; hq[key] = (hq[key] || 0) + 1; if (w) win++; time += B.t; kills += B.kills; lost += B.lost;
    const rep = FW.finishBattle(st, B); goals += rep.goals;
  }
  return `${String(Math.round((win / N) * 100)).padStart(3)}%(${Math.round(time / N / 60 * 10) / 10}m/k${(kills / N).toFixed(0)}/l${(lost / N).toFixed(0)}/g${(goals / N).toFixed(1)}/${Object.keys(hq).sort().map((k) => k + hq[k]).join(" ")})`;
}
console.log(`\n함대 명령 ${ORD ? "지정" : "없음(자동만)"} — 승률(평균 시간/격침/손실/달성 목표/종료 사유 flag.fort.fleet.time.collapse), 행성 0~6`);
const ONLY = process.argv[4]; for (const [d] of FW.DIFFS) if (!ONLY || ONLY === d) console.log(d.padEnd(7), (process.argv[5] ? process.argv[5].split(",").map(Number) : [0, 1, 2, 3, 4, 5, 6]).map((p) => run(d, p)).join(" "));
