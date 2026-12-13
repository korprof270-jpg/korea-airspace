// 함대전 균형 점검: 규칙 봇이 전역을 끝까지 돌린다 (화면 없이 fleetwarcore.js 만).  node tools/dev/fleetwar-bot.mjs [판 수]
//  봇: 전략은 후보 가운데 아무거나 · 에너지가 차면 카드를 쓴다 · 나갈 수 있으면 전선의 전장으로 출격한다(80~110초 걸리고 skill 확률로 이긴다)
//  skill 0 = 출격하지 않는다(전역이 저절로 흐를 때의 승률)
//  사용: node tools/dev/fleetwar-bot.mjs [판 수] [skill 목록 — 쉼표, 기본 0,0.7]
globalThis.localStorage = { getItem() { return null; }, setItem() {} };
const FW = await import("../../sim/js/fleetwarcore.js");
const N = +process.argv[2] || 60;
let seed = 12345; const R = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);

function makeBot(st, skill) {
  let busy = 0;
  return (T) => {
    // 카드
    for (let i = 0; i < FW.HAND; i++) {
      const di = T.hand[i]; if (di < 0) continue; const k = T.deck[di], C = FW.CARDS[k]; if (T.energy < C.cost) continue;
      let sec = -1, bs = -1e9;
      for (const S of T.S) {
        if (FW.cardOk(T, k, S.i) || S.fx[k] > T.t) continue;
        const [a, b] = FW.forces(T, S.i), fight = a > 0 && b > 0; let v = -1e9;
        if (k === "fire" || k === "surge") v = fight ? 2 - Math.abs(a - b) : -1e9;
        else if (k === "guard" || k === "jam") v = fight ? b - a + 1 : -1e9;
        else if (k === "repair") v = a > 0 ? T.F.filter((f) => f.side === 0 && !f.dead && f.at === S.i && f.str < 0.7).length - 0.5 : -1e9;
        else if (k === "rush") v = fight && a < b ? 1 : -1e9;
        else if (k === "strike") v = b > 0 ? b : -1e9;
        else if (k === "smoke") v = b > a && S.own !== -1 ? 1 + b - a : -1e9;
        else if (k === "snare") v = b > 1 && S.own === -1 ? b : -1e9;
        else if (k === "scan") v = fight && T.energy >= 4 ? a : -1e9;
        if (v > bs) { bs = v; sec = S.i; }
      }
      if (sec < 0 || bs <= 0) continue;
      FW.playCard(T, i, sec);
    }
    // 출격
    if (!skill) return;
    if (T.sortie) { if (T.t >= busy) FW.sortieEnd(st, R() < skill ? "win" : R() < 0.6 ? "fail" : "abort"); return; }
    let best = -1, bs = -1e9;
    for (const s of T.S) { if (FW.canSortie(T, s.i)) continue; const [a, b] = FW.forces(T, s.i); const v = (s.hq === 2 ? 30 : 0) + (s.hq === 1 ? 60 : 0) + (s.own !== 1 ? 20 : 0) + (b > 0 ? 15 : 0) - Math.abs(s.c - 10) * 0.3 + R() * 10; if (v > bs) { bs = v; best = s.i; } }
    if (best >= 0 && FW.sortieStart(st, best)) busy = T.t + 80 + R() * 30;
  };
}
function run(diff, p, skill) {
  let win = 0, hq = 0, time = 0, goals = 0, sw = 0, dsec = 0;
  for (let i = 0; i < N; i++) {
    const st = FW.newState(diff, (R() * 2 ** 31) | 0); for (let j = 0; j < p; j++) { st.done[j] = 1; st.deck.push(FW.CKEYS[(R() * FW.CKEYS.length) | 0]); }
    FW.enter(st, p); const T = st.th; FW.choose(st, T.strats[(R() * 3) | 0]);
    FW.runToEnd(st, makeBot(st, skill));
    const c = FW.count(T), w = T.over.win, why = T.over.why, t = T.t; if (T.sortie) FW.sortieEnd(st, "abort");
    const rep = FW.finishTheater(st);
    if (w) win++; if (why === "hq") hq++; time += t; goals += rep.goals; sw += rep.swon; dsec += c[0] - c[1];
  }
  return `${String(Math.round((win / N) * 100)).padStart(3)}%(${String(Math.round((hq / N) * 100)).padStart(2)}/${Math.round(time / N / 60)}m/g${(goals / N).toFixed(1)})`;
}
for (const skill of (process.argv[3] ? process.argv[3].split(",").map(Number) : [0, 0.7])) {
  console.log(`\n출격 승률 ${skill} — 승률(본진으로 끝난 비율/평균 시간/달성 목표)`);
  for (const [d] of FW.DIFFS) console.log(d.padEnd(7), [0, 1, 2, 3, 4, 5, 6].map((p) => run(d, p, skill)).join(" "));
}
