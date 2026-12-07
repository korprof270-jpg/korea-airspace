// 함대전 균형 점검 — 규칙만 돌린다(화면 없음). 내 쪽도 규칙대로 움직이는 봇(runToEnd)으로 전쟁을 여러 번 치른다
//  사용: node tools/dev/fleetwar-bot.mjs [전쟁 수=40]
const FW = await import(new URL("../../sim/js/fleetwarcore.js", import.meta.url).href);
const N = +process.argv[2] || 40;
// 지형 비율
if (process.argv.includes("map")) for (let p = 0; p < 7; p++) { const M = FW.map(p), n = {}; for (const t of M.t) n[FW.TK[t]] = (n[FW.TK[t]] || 0) + 1; console.log(FW.PLANETS[p].name.padEnd(8), Object.entries(n).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(" · ")); }
function shop(st) { while (!FW.addShip(st)); for (let k = 0; k < 20; k++) { const ks = ["gun", "fl", "hull"].filter((x) => FW.upCost(st, x)).sort((a, b) => FW.upCost(st, a) - FW.upCost(st, b)); if (!ks.length || FW.upgrade(st, ks[0])) break; } }
for (const [diff, name] of FW.DIFFS) {
  let wars = 0, rounds = 0, wins = 0, T = 0, tmin = 1e9, tmax = 0, planets = 0, time = 0; const pw = Array(7).fill(0), pn = Array(7).fill(0);
  for (let s = 0; s < N; s++) {
    const st = FW.newState(diff, 1000 + s * 77);
    while (!st.over) {
      const p = [0, 1, 2, 3, 4, 5, 6].find((i) => FW.isOpen(st, i)); FW.enter(st, p); shop(st);
      const B = FW.newBattle(st, true); FW.runToEnd(B); const r = FW.finishBattle(st, B);
      rounds++; pn[p]++; T += B.t; tmin = Math.min(tmin, B.t); tmax = Math.max(tmax, B.t); if (r.why === "time") time++; if (r.win) { wins++; pw[p]++; }
    }
    if (st.over === "win") wars++; planets += FW.conquered(st);
  }
  console.log(`${name}: 판 승률 ${(wins / rounds * 100).toFixed(0)}% (${wins}/${rounds}) · 정복 ${wars}/${N} · 평균 점령 ${(planets / N).toFixed(1)} · 한 판 ${(T / rounds).toFixed(0)}초 (${tmin.toFixed(0)}~${tmax.toFixed(0)}) · 시간 판정 ${time} · 행성별 ${pw.map((w, i) => (pn[i] ? Math.round(w / pn[i] * 100) : "-")).join(" ")}`);
}
