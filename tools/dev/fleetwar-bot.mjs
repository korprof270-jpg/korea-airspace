// 함대전 균형 점검 (화면 없이 fleetwarcore.js 만)
//  전쟁: node tools/dev/fleetwar-bot.mjs war [판 수] [전쟁 단계] [솜씨 0 가만히 · 1 가까운 곳 정면 · 2 옆/뒤와 승산을 본다] [드론 참전 0|1]
//  전투: node tools/dev/fleetwar-bot.mjs battle [판 수] [전쟁 단계] [passive: 1 이면 드론이 아무것도 안 함]   — 전쟁 중에 실제로 벌어진 우리 싸움을 드론 봇이 끝까지 치른다
//  교전은 전투판(fleettac.js)을 양쪽 다 스스로 움직여 치른다. HU 사람 솜씨 보정 (1.15 면 공격 · 방어를 15% 올려 친다)
//  환경값: UP 단계마다 오르는 강화 (기본 3) · FLT 함대 · CD 도전 조건(fix,dbl…) · LAB 전설 함선,지휘관,단계,연구 단계 (yeo,harin,3,3)
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
const FW = await import("../../sim/js/fleetwarcore.js"), [MODE = "war", ...A] = process.argv.slice(2), [N = 6, LV = 1, SK = 0, DR = 0] = A.map(Number), SG = await import("../../sim/js/fleetsiege.js"), { PLANETS } = await import("../../sim/js/maps/planets.js"), TC = await import("../../sim/js/fleettac.js"), HU = +process.env.HU || 1, ct = [0, 0, 0, 0], why = {}, L = [], FL = process.env.FLT || "pole"; let W = 0;
const war = (g) => { const st = FW.newState("mid", 1000 + g * 77), up = Math.min(20, (LV - 1) * (+process.env.UP || 3)); st.wl = LV; FW.fleetOf(st, FL); for (const k in st.fl.L.me) st.fl.L.me[k] = k === "trn" ? 0 : up; if (process.env.CD) for (const k of process.env.CD.split(",")) FW.setCd(st, k); if (process.env.LAB) { const [le, ce, cl, rs] = process.env.LAB.split(","), X = FW.labOf(st); if (le) { X.lg[le] = 1; X.le = le; } if (ce) { X.cm[ce] = +cl || 1; X.ce = ce; } for (const k in FW.RES) X.rs[k] = +rs || 0; } FW.enter(st); FW.pickFleet(st, FL); return st; };
const drain = (O) => { O.ev.length = O.nt.length = O.msg.length = 0; };
if (MODE === "battle") {
  for (let g = 0; g < N; g++) { const st = war(g), O = st.orb; let n = 0; while (!O.over && !O.bt.some((b) => b.me) && n++ < 9000) { FW.warStep(O, 0.1); drain(O); } const b = O.bt.find((q) => q.me); if (!b) { L.push("-"); continue; } const sp = FW.zoneSpec(st, b.i), B = FW.runZone(sp, { passive: SK === 1 }), o = FW.zoneOutcome(B); W += o.win ? 1 : 0; const k = (o.win ? "W:" : "L:") + o.why; why[k] = (why[k] || 0) + 1; L.push(`${o.win ? "W" : "L"}${Math.round(o.t)}s(${sp.a.toFixed(1)}:${sp.e.toFixed(1)})`); }
} else for (let g = 0; g < N; g++) {
  const st = war(g), O = st.orb, C = FW.cellsOf(O), NF = O.cd.fix ? 0.45 : 1; let nx = 3, dr = 0, sgT = 0; const sg = [];
  while (!O.over) {
    FW.warStep(O, 0.1); drain(O); delete O.loot; const f = FW.myF(O); if (O.ct) { const s = FW.ctSpec(O), T = TC.makeTac({ ...s, op: "front", a: s.a.map((q, i) => (i ? q : { ...q, k: q.k * HU })) }); TC.autoRun(T); ct[0]++; ct[1] += T.over.win ? 1 : 0; ct[2] += T.turn; ct[3] += s.e.length; FW.ctEnd(O, T); }
    if (SK && O.t > sgT) { const i = FW.siegeAt(O); if (i >= 0 && f.n > f.m * (SK > 1 ? 0.7 * NF : 0.35)) { sgT = O.t + 20; const B = SG.makeSiege({ ...FW.siegeSpec(st, i), pl: PLANETS[C[i].p] }), core = O.cap[-1] === i; let b = 0; while (!B.over) { SG.step(B, 0.1); B.ev.length = B.nt.length = 0; if ((b += 0.1) > 0.8) { b = 0; SG.bot(B, SK); } } FW.siegeResult(O, i, B.over.win, SG.remain(B), B.N[B.fort].hp / B.N[B.fort].m); sg.push((core ? "본" : "") + (B.over.win ? "O" : "X")); continue; } }
    if (SK && O.t > nx) {
      nx = O.t + (SK > 1 ? 2 : 5); if (!f.fix) {
        const od = FW.orderOf(O), rp = O.cd.fix && !od && f.tg < 0 && f.n < f.m * 0.7 && O.xe && FW.targets(O, "mv").filter((q) => O.xe.some((e) => e.s && e.i === q.i && e.k === "rep")).sort((a, b) => a.t - b.t)[0]; if (rp) FW.command(O, "mv", rp.i); else if (SK > 1 && f.n < f.m * 0.3 && f.tg >= 0 && !(od && od.k === "mv")) { const T = FW.targets(O, "def").filter((q) => C[q.i].p >= 0 || C[q.i].rg >= 0).sort((a, b) => a.t - b.t)[0]; if (T) FW.command(O, "mv", T.i) || FW.command(O, "def", T.i); }
        else if (!od && f.tg < 0 && f.n > f.m * (SK > 1 ? 0.75 * NF : 0.4)) {
          const E = C[O.cap[-1]].pos, D = (i) => Math.hypot(C[i].pos[0] - E[0], C[i].pos[2] - E[2]), T = FW.targets(O, "at").filter((q) => !q.war), v = (q) => Math.min(q.r, 2) + q.sd * 0.3 - q.t / 40 - D(q.i) * 0.03, K = SK > 1 ? T.filter((q) => q.r > 1.05).sort((a, b) => v(b) - v(a)) : T;
          const RT = !(K[0] && C[K[0].i].p >= 0) ? FW.targets(O, "mv").filter((q) => C[q.i].rg >= 0 && !FW.allied(O, 1, O.Z[q.i].own) && (!O.Z[q.i].own || FW.foes(O, 1, O.Z[q.i].own))).filter((q) => { const w = O.Z[FW.planetsOf(O)[C[q.i].rg].c[0]].own; return w && FW.foes(O, 1, w); }).sort((a, b) => a.t + D(a.i) * 0.5 - b.t - D(b.i) * 0.5)[0] : null;
          if (RT && !(K[0] && K[0].t < RT.t)) FW.command(O, "mv", RT.i); else if (K[0]) FW.command(O, "at", K[0].i); else { const M = FW.targets(O, "mv").filter((q) => D(q.i) > 5).sort((a, b) => D(a.i) - D(b.i))[0]; const S = FW.fortsOf(O).find((q) => !q.lock); if (S && f.n > f.m * 0.85 * NF) FW.command(O, "sg", S.i); else if (M && f.n > f.m * 0.9 * NF && D(M.i) < D(f.c) - 1) FW.command(O, "mv", M.i); }
        }
      }
    }
    if (DR && O.t > 60 && dr < O.t / 240) { const b = O.bt.find((q) => q.me && q.f.includes(f.id) && O.t - q.t0 > 6); if (b && !f.fix) { FW.zoneResult(O, b.i, "win", 0.6); dr++; } }
  }
  W += O.over.win ? 1 : 0; const k = O.over.why + (O.over.win ? "+" : "-"); why[k] = (why[k] || 0) + 1; L.push(`${Math.round(O.t / 60)}분${O.over.win ? "승" : "패"}·${Math.round(O.pt)}점[${sg.join("")}]`);
}
console.log(`${MODE} ${LV}단계 ${SK}/${DR}: ${W}/${N} 승`, JSON.stringify(why), `교전 ${(ct[0] / N).toFixed(1)}번 · 이김 ${Math.round(ct[1] / Math.max(1, ct[0]) * 100)}% · ${(ct[2] / Math.max(1, ct[0])).toFixed(1)}턴 · 적 ${(ct[3] / Math.max(1, ct[0])).toFixed(2)}`, L.join(" "));
