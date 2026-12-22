// 돌파 작전 장벽(보호막 발전기 등) 목표 자리 검사: 모든 진영·작전·단계에서 목표가 맵 안(가장자리 여유)·뭍 위·막히지 않은 자리에 있는지
//  사용: node tools/dev/bar-scan.cjs [진영:작전 ...]   (서버: cd sim && python3 -m http.server 8765)
const { chromium } = require("playwright");
(async () => {
  const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  const page = await b.newPage({ viewport: { width: 640, height: 360 } });
  const errs = []; page.on("pageerror", (e) => errs.push(e.message));
  await page.goto("http://localhost:8765/index.html"); await page.waitForFunction(() => !!window.__game, null, { timeout: 30000 });
  let list = process.argv.slice(2);
  if (!list.length) list = await page.evaluate(async () => { const R = await import("/js/modes/strikerun.js"); const o = []; for (const c of R.CAMPS) for (let n = 1; n <= 15; n++) o.push(c.id + ":" + n); return o; });
  let bad = 0;
  for (const key of list) {
    const [c, op] = key.split(":");
    try {
      const rows = await page.evaluate(async ([c, op]) => {
        const R = await import("/js/modes/strikerun.js"), g = window.__game;
        if (g.session) { g.session.dispose(); g.session = null; g.state = "menu"; }
        g.startSession({ mode: "strike", camp: c, op: +op, map: R.campMap(c, +op), tier: "normal", party: "solo" });
        await new Promise((res, rej) => { let n = 0; const t = setInterval(() => { if (g.session && g.state === "play") { clearInterval(t); res(); } else if (++n > 300) { clearInterval(t); rej(new Error("시간 초과")); } }, 200); });
        const m = g.session.mode, w = g.session.world, out = [];
        for (let si = 1; si < m.N; si++) {
          try {
            m.si = si; m.st = m._stageOf(si); m.target = m.st.pos.clone(); m.cur = m.cur || m.home.clone(); m._gatePlan();
            const bar = m.bar; if (!bar) { out.push({ si, none: m.barSkip || "-" }); continue; }
            const pts = (bar.pts || []).map((p) => ({ x: Math.round(p.x), y: Math.round(p.y), z: Math.round(p.z), h: Math.round(w.h(p.x, p.z)), wet: w.waterY !== undefined && w.h(p.x, p.z) <= w.waterY + 0.6, off: w.offLand(p.x, p.z), edge: Math.max(Math.abs(p.x), Math.abs(p.z)) > w.size - 44 }));
            out.push({ si, kind: bar.kind, R: Math.round(bar.R), size: w.size, pts });
          } catch (e) { out.push({ si, err: String(e.message).slice(0, 80) }); }
        }
        return { map: w.def.id, out };
      }, [c, op]);
      for (const r of rows.out) {
        if (r.err) { console.log("✗", key, rows.map, "st", r.si, r.err); bad++; continue; }
        if (r.none) continue;
        const flagged = r.pts.filter((p) => p.wet || p.edge || p.off);
        if (flagged.length) { bad++; console.log("✗", key, rows.map, "stage", r.si, r.kind, "size", r.size, JSON.stringify(flagged)); }
      }
      console.log("·", key, rows.map, rows.out.filter((r) => r.kind).map((r) => r.kind).join(","));
    } catch (e) { console.log("✗", key, String(e.message).slice(0, 100)); bad++; }
  }
  console.log(bad ? `문제 ${bad}건` : "장벽 목표 자리 모두 정상", errs.length ? "페이지 오류 " + errs[0] : "");
  await b.close();
})();
