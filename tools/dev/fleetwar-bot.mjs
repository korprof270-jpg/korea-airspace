// 함대전 균형 점검: 규칙 봇이 전역을 끝까지 돌린다 (화면 없이 fleetwarcore.js 만).  node tools/dev/fleetwar-bot.mjs [판 수] [orders: 1(기본) 우리 함대에 목적지를 준다 · 0 안 준다(자동만)]
//  봇: 전략은 후보 가운데 아무거나 · 에너지가 차면 카드를 쓴다
//  우리 함대(기함 함대 + 예하 둘): orders=1 이면 몇 초마다 놀고 있는 함대에 목적지를 준다(위협받는 아군 전장 → 약한 적 · 중립 전장 → 적 본진), 도착해 점령을 마치면 명령을 푼다. 0 이면 아군 지휘관이 맡는다
//  대규모 전투: 한 편 함대 10~20개가 실시간으로 영토를 두고 다툰다(지역 전투 · 출격 없음)
globalThis.localStorage = { getItem() { return null; }, setItem() {} };
const FW = await import("../../sim/js/fleetwarcore.js");
const N = +process.argv[2] || 60, ORD = process.argv[3] !== "0";
let seed = 12345; const R = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);

// 우리 함대 목적지 (몇 초마다)
function orders(T) {
  if (T.t < (T.botO || 0)) return; T.botO = T.t + 6;
  for (const f of FW.mineOf(T)) {
    if (f.dead) continue;
    if (f.ord) { const S = T.S[f.ord.goal]; if (f.at === f.ord.goal && f.to < 0 && S.own === 1 && S.c >= 85 && FW.forces(T, S.i)[1] <= 0) FW.cancelOrder(T, f.id); continue; }
    if (f.st === "fix" || f.str < 0.5) continue;
    let best = -1, bs = -1e9;
    for (const S of T.S) {
      if (S.i === f.at) continue; const [a, b] = FW.forces(T, S.i), d = FW.hops(T, f.at, S.i); if (d > 4) continue;
      const adj = S.own === 1 || S.nb.some((j) => T.S[j].own === 1); if (!adj) continue;
      let v = (S.own === 1 ? (b > a ? 2.2 + b - a : -9) : 1.2 - b * 0.55 + (S.own === 0 ? 0.2 : 0)) + (S.hq === 2 ? 1.2 : 0) + (S.hq === 1 && b > 0 ? 2 : 0) - d * 0.25 + R() * 0.5 - a * 0.3;
      if (v > bs) { bs = v; best = S.i; }
    }
    if (best >= 0 && bs > 0.2) FW.orderFleet(T, f.id, best);
  }
}
function makeBot(st, ordOn) {
  return (T) => {
    if (ordOn) orders(T);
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
  };
}
function run(diff, p) {
  let win = 0, hq = 0, time = 0, goals = 0, sw = 0, dsec = 0;
  for (let i = 0; i < N; i++) {
    const st = FW.newState(diff, (R() * 2 ** 31) | 0); for (let j = 0; j < p; j++) { st.done[j] = 1; st.deck.push(FW.CKEYS[(R() * FW.CKEYS.length) | 0]); }
    FW.enter(st, p); const T = st.th; FW.choose(st, T.strats[(R() * 3) | 0]);
    FW.runToEnd(st, makeBot(st, ORD));
    const c = FW.count(T), w = T.over.win, why = T.over.why, t = T.t; 
    const rep = FW.finishTheater(st);
    if (w) win++; if (why === "hq") hq++; time += t; goals += rep.goals; sw += rep.con.units; dsec += c[0] - c[1];
  }
  return `${String(Math.round((win / N) * 100)).padStart(3)}%(${String(Math.round((hq / N) * 100)).padStart(2)}/${Math.round(time / N / 60)}m/g${(goals / N).toFixed(1)})`;
}
console.log(`\n우리 함대 목적지 ${ORD ? "지정" : "없음(자동만)"} — 승률(본진으로 끝난 비율/평균 시간/달성 목표), 행성 0~6`);
const ONLY = process.argv[4]; for (const [d] of FW.DIFFS) if (!ONLY || ONLY === d) console.log(d.padEnd(7), (process.argv[5] ? process.argv[5].split(",").map(Number) : [0, 1, 2, 3, 4, 5, 6]).map((p) => run(d, p)).join(" "));
