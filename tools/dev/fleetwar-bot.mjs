// 함대전 균형 점검: 규칙 봇이 전역을 끝까지 돌린다 (화면 없이 fleetwarcore.js 만).  node tools/dev/fleetwar-bot.mjs [판 수]
//  봇: 전략은 후보 가운데 아무거나 · 에너지가 차면 카드를 쓴다 · 나갈 수 있으면 전선의 전장으로 출격한다(80~110초 걸리고 skill 확률로 이긴다)
//  skill 0 = 드론 출격을 하지 않는다 (지역 전투만)
//  지역 전투(V2.14): 봇이 열 수 있는 영토마다 지역 전투를 열고, 명령 창마다 규칙대로 명령한다(한 곳에 모아 거점을 차례로 · 다친 함대는 수리 · 본진이 위협받으면 막는다)
//  사용: node tools/dev/fleetwar-bot.mjs [판 수] [skill 목록 — 쉼표, 기본 0,0.7] [rb: 1(기본) 지역 전투 사용 · 0 안 씀(옛 방식)]
globalThis.localStorage = { getItem() { return null; }, setItem() {} };
const FW = await import("../../sim/js/fleetwarcore.js");
const N = +process.argv[2] || 60, RBON = process.argv[4] !== "0";
let seed = 12345; const R = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);

// 지역 전투 명령: 창이 열릴 때마다 한 번
function rbOrders(T) {
  const R = T.rb; if (!R || R.over) return; const tn = FW.rbTurn(R); if (!tn.open || R.botN === tn.n) return; R.botN = tn.n;
  const A = R.U.filter((u) => !u.side && !u.dead), E = R.U.filter((u) => u.side && !u.dead && R.vis[u.id]), base = R.P[0], dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  if (!A.length) return;
  const ok = A.filter((u) => u.hp >= 0.34 || (u.mode === "rep" && u.hp >= 0.7));
  for (const u of A) if (!ok.includes(u)) FW.rbOrder(T, u.id, "rep");
  if (!ok.length) return FW.rbConfirm(R);
  const cx = ok.reduce((a, u) => a + u.x, 0) / ok.length, cz = ok.reduce((a, u) => a + u.z, 0) / ok.length;
  const threat = E.filter((e) => dist(e, base) < 48).sort((a, b) => dist(a, base) - dist(b, base))[0];
  // 목표 거점: 아군 거점에서 가까운 순으로 아직 내 것이 아닌 곳 (적 거점은 맨 끝)
  const pts = R.P.filter((q) => q.own !== 1).sort((a, b) => (a.base ? 1 : 0) - (b.base ? 1 : 0) || dist(a, base) - dist(b, base))[0];
  const near = E.filter((e) => Math.hypot(e.x - cx, e.z - cz) < 52).sort((a, b) => a.hp - b.hp)[0];
  const guard = threat && ok.length >= 3 ? ok.slice(-1) : [];
  for (const u of ok) {
    if (guard.includes(u)) { FW.rbOrder(T, u.id, "atk", { tgt: threat.id }); continue; }
    if (near && dist(u, near) < 60) FW.rbOrder(T, u.id, "atk", { tgt: near.id });
    else if (pts) FW.rbOrder(T, u.id, "atk", { tp: pts.i });
  }
  FW.rbConfirm(R);
}
function makeBot(st, skill) {
  let busy = 0;
  return (T) => {
    if (RBON) {
      if (T.rb) { rbOrders(T); if (skill && !T.sortie && !T.rb.over && !FW.canSortie(T, T.rb.s) && R() < 0.05) { if (FW.sortieStart(st, T.rb.s)) busy = T.t + 80 + R() * 30; } }
      else if (!T.sortie) {
        let best = -1, bs = -1e9;
        for (const s of T.S) { if (FW.canSortie(T, s.i)) continue; const [a, b] = FW.forces(T, s.i); const v = (a > 0 ? 25 : 0) + (b > 0 ? 18 : 0) + (s.own !== 1 ? 20 : 0) + (s.hq === 2 ? 30 : 0) - Math.abs(s.c - 10) * 0.2 - (s.own === 1 && b <= 0 ? 60 : 0) + R() * 10; if (v > bs) { bs = v; best = s.i; } }
        if (best >= 0 && bs > 15) FW.rbStart(st, best);
      }
    }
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
    if (T.sortie) { if (T.t >= busy) { const rep = FW.sortieEnd(st, R() < skill ? "win" : R() < 0.6 ? "fail" : "abort"); FW.rbSortieBonus(T, rep); } return; }
    if (RBON) return;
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
    const c = FW.count(T), w = T.over.win, why = T.over.why, t = T.t; if (T.sortie) FW.sortieEnd(st, "abort"); if (T.rb) FW.rbFinish(st, "abort");
    const rep = FW.finishTheater(st);
    if (w) win++; if (why === "hq") hq++; time += t; goals += rep.goals; sw += rep.swon; dsec += c[0] - c[1];
  }
  return `${String(Math.round((win / N) * 100)).padStart(3)}%(${String(Math.round((hq / N) * 100)).padStart(2)}/${Math.round(time / N / 60)}m/g${(goals / N).toFixed(1)})`;
}
for (const skill of (process.argv[3] ? process.argv[3].split(",").map(Number) : [0, 0.7])) {
  console.log(`\n출격 승률 ${skill} — 승률(본진으로 끝난 비율/평균 시간/달성 목표)`);
  for (const [d] of FW.DIFFS) console.log(d.padEnd(7), [0, 1, 2, 3, 4, 5, 6].map((p) => run(d, p, skill)).join(" "));
}
