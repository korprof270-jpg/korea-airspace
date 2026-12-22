// 줄거리 단계가 실제 맵에서 그대로 서는지: 구역 이름·임무가 표와 같은가, 구역 자리가 열려 있는가.  사용: node tools/dev/plot-run-check.cjs <진영> <첫 미션> <끝 미션>
const { chromium } = require("playwright"); const [, , CAMP, A, B] = process.argv;
(async () => {
  const b = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader"] }), page = await b.newPage({ viewport: { width: 640, height: 300 } }), errs = [];
  page.on("pageerror", (e) => errs.push(String(e).slice(0, 200)));
  await page.goto(`http://localhost:${process.env.PORT || 8765}/index.html`); await page.waitForFunction(() => window.__game && window.__game.ui, null, { timeout: 60000 });
  let bad = 0;
  for (let n = +A; n <= +B; n++) {
    const r = await page.evaluate(async ([camp, n, pv]) => {
      const g = window.__game, R = await import("/js/modes/strikerun.js"), Z = await import("/js/modes/strikezones.js"), C = (await import("/js/config.js"));
      const out = []; if (pv) { const V = await import("/js/maps/stagevar.js"); V.PICK[n][V.strikeMapId(R.campMap(camp, n), n)] = pv; }
      for (const c of ["earth", "machine", "ail"]) C.records[`strikeAct2:${c}`] = 1;
      C.records["strikeCampOp:earth"] = 15; C.records["strikeCampOp:machine"] = 15;
      R.saveRun(camp, { m: n, pts: 0, up: {}, lives: 5, cont: 0 });
      if (g.session) { g.session.dispose(); g.session = null; }
      const { Session } = await import("/js/session.js"); g.session = new Session(g, (g.lastCfg = { mode: "strike", variant: "strike", camp, tier: "normal", run: true, dda: false })); g.state = "play"; for (let i = 0; i < 300 && g.session.mode.state !== "run"; i++) g.session.update(1 / 30);
      const m = g.session.mode, P = Z.plotOf(camp, n), id = g.session.map.id, w = g.session.world;
      if (m.op.n !== n) out.push(`미션 ${m.op.n}`);
      P.st.forEach((sp, si) => { const s = m._plotStage(si); if (!s) { const f = (Z.ZONES[id] || []).find((q) => q.name === sp.z); out.push(`${sp.z}: 구역이 빠짐 (${f && f.x},${f && f.z} 물높이 ${w.waterY} 땅 ${f && w.h(f.x, f.z).toFixed(1)} · 본진 ${Math.hypot(f.x - m.fin.x, f.z - m.fin.z) | 0} 성문 ${Math.hypot(f.x - m.gate.x, f.z - m.gate.z) | 0} 출발 ${Math.hypot(f.x - m.home.x, f.z - m.home.z) | 0} 변형 ${w.stage && w.stage.op})`); } else { if (s.type !== sp.t) out.push(`${sp.z}: ${sp.t} → ${s.type}`); if ([4, 8, 14, 22].every((h) => w.col.blocked(s.pos.clone().setY(s.pos.y + h), 1.5))) out.push(`${sp.z}: 자리가 막힘`); } });
      return { id, out, v: m.N };
    }, [CAMP, n, +(process.env.PV || 0)]).catch((e) => ({ id: "?", out: [String(e).split("\n")[0].slice(0, 200)] }));
    if (r.out.length) bad++; console.log(r.out.length ? "✗" : "✓", `${CAMP}:${n} ${r.id} 단계 ${r.v}`, r.out.join(" · "));
  }
  console.log(`${CAMP} ${A}-${B} 문제 ${bad} · 페이지 오류 ${errs.length} ${errs.join(" | ")}`); await b.close(); process.exit(bad || errs.length ? 1 : 0);
})();
