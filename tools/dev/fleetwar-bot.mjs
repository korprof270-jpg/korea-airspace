// 함대전 균형 점검 (화면 없이 fleetwarcore.js 만)
//  전쟁: node tools/dev/fleetwar-bot.mjs war [판 수] [전쟁 단계] [솜씨 0 가만히 · 1 가까운 곳 정면 · 2 옆/뒤와 승산을 본다] [드론 참전 0|1]
//  전투: node tools/dev/fleetwar-bot.mjs battle [판 수] [전쟁 단계] [passive: 1 이면 드론이 아무것도 안 함]   — 전쟁 중에 실제로 벌어진 우리 싸움을 드론 봇이 끝까지 치른다
//  환경값: UP 단계마다 오르는 강화 (기본 3) · FLT 함대
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
const FW = await import("../../sim/js/fleetwarcore.js"), [MODE = "war", ...A] = process.argv.slice(2), [N = 6, LV = 1, SK = 0, DR = 0] = A.map(Number), why = {}, L = [], FL = process.env.FLT || "pole"; let W = 0;
const war = (g) => { const st = FW.newState("mid", 1000 + g * 77), up = Math.min(20, (LV - 1) * (+process.env.UP || 3)); st.wl = LV; for (const q of FW.FF.FLEETS) { FW.fleetOf(st, q.id); if (q.id === FL) for (const k in st.fl.L[FL]) st.fl.L[FL][k] = k === "trn" ? 0 : up; } FW.enter(st); FW.pickFleet(st, FL); return st; };
const drain = (O) => { O.ev.length = O.nt.length = O.msg.length = 0; };
if (MODE === "battle") {
  for (let g = 0; g < N; g++) { const st = war(g), O = st.orb; let n = 0; while (!O.over && !O.bt.some((b) => b.me) && n++ < 9000) { FW.warStep(O, 0.1); drain(O); } const b = O.bt.find((q) => q.me); if (!b) { L.push("-"); continue; } const sp = FW.zoneSpec(st, b.i), B = FW.runZone(sp, { passive: SK === 1 }), o = FW.zoneOutcome(B); W += o.win ? 1 : 0; const k = (o.win ? "W:" : "L:") + o.why; why[k] = (why[k] || 0) + 1; L.push(`${o.win ? "W" : "L"}${Math.round(o.t)}s(${sp.a.toFixed(1)}:${sp.e.toFixed(1)})`); }
} else for (let g = 0; g < N; g++) {
  const st = war(g), O = st.orb, C = FW.cellsOf(O); let nx = 3, dr = 0;
  while (!O.over) {
    FW.warStep(O, 0.1); drain(O); const f = FW.myF(O);
    if (SK && O.t > nx) {
      nx = O.t + (SK > 1 ? 2 : 5); if (!f.fix) {
        const od = FW.orderOf(O); if (SK > 1 && f.n < f.m * 0.3 && f.tg >= 0 && !(od && od.k === "mv")) { const T = FW.targets(O, "def").filter((q) => C[q.i].p >= 0).sort((a, b) => a.t - b.t)[0]; if (T) FW.command(O, "mv", T.i) || FW.command(O, "def", T.i); }
        else if (!od && f.tg < 0 && f.n > f.m * (SK > 1 ? 0.75 : 0.4)) {
          const E = C[O.cap[-1]].pos, D = (i) => Math.hypot(C[i].pos[0] - E[0], C[i].pos[2] - E[2]), T = FW.targets(O, "at").filter((q) => !q.war), v = (q) => Math.min(q.r, 2) + q.sd * 0.3 - q.t / 40 - D(q.i) * 0.03, K = SK > 1 ? T.filter((q) => q.r > 1.05).sort((a, b) => v(b) - v(a)) : T;
          if (K[0]) FW.command(O, "at", K[0].i); else if (SK > 1) { const M = FW.targets(O, "mv").filter((q) => D(q.i) > 5).sort((a, b) => D(a.i) - D(b.i))[0]; if (M && f.n > f.m * 0.9 && D(M.i) < D(f.c) - 1) FW.command(O, "mv", M.i); }
        }
      }
    }
    if (DR && O.t > 60 && dr < O.t / 240) { const b = O.bt.find((q) => q.me && q.f.includes(f.id) && O.t - q.t0 > 6); if (b && !f.fix) { FW.zoneResult(O, b.i, "win", 0.6); dr++; } }
  }
  W += O.over.win ? 1 : 0; const k = O.over.why + (O.over.win ? "+" : "-"); why[k] = (why[k] || 0) + 1; L.push(`${Math.round(O.t / 60)}분${O.over.win ? "승" : "패"}·${Math.round(O.pt)}점`);
}
console.log(`${MODE} ${LV}단계 ${SK}/${DR}: ${W}/${N} 승`, JSON.stringify(why), L.join(" "));
