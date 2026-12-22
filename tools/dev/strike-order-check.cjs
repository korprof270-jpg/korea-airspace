// 돌파 작전 구역 순서 검사: 일반·하드·헬에서 같은 작전의 구역 순서가 메뉴 홀로그램 데이터(data/strike-terrain.json _ops)와 같은지
//  사용: node tools/dev/strike-order-check.cjs   (서버: cd sim && python3 -m http.server 8765)
const { chromium } = require("playwright");
(async () => {
  const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  const page = await b.newPage({ viewport: { width: 640, height: 360 } });
  const errs = []; page.on("pageerror", (e) => errs.push(e.message));
  await page.goto(`http://localhost:${process.env.PORT || 8765}/index.html`); await page.waitForFunction(() => !!window.__game, null, { timeout: 30000 });
  const cases = [["earth", 1], ["earth", 4], ["earth", 8], ["machine", 11], ["machine", 12], ["machine", 15], ["ail", 14]];
  let bad = 0;
  for (const [c, op] of cases) for (const tier of ["normal", "hard", "hell"]) {
    const r = await page.evaluate(async ([c, op, tier]) => {
      const R = await import("/js/modes/strikerun.js"), g = window.__game, T = await (await fetch("data/strike-terrain.json")).json();
      if (g.session) { g.session.dispose(); g.session = null; g.state = "menu"; }
      g.startSession({ mode: "strike", camp: c, op, map: R.campMap(c, op), tier, party: "solo" });
      await new Promise((res, rej) => { let n = 0; const t = setInterval(() => { if (g.session && g.state === "play") { clearInterval(t); res(); } else if (++n > 300) { clearInterval(t); rej(new Error("시간 초과")); } }, 200); });
      const m = g.session.mode, o = [];
      if (m.zones) for (let si = 0; si < m.N - 1; si++) { const q = m._options(si); if (!q[0] || q[0].zi === undefined) break; o.push(q[0].name); }
      return { got: o.join(">"), want: (T._ops[c + ":" + op] || { o: [] }).o.join(">"), N: m.N };
    }, [c, op, tier]);
    const ok = r.got === r.want && r.got.length > 0; if (!ok) bad++;
    console.log(ok ? "✓" : "✗", c, op, tier, "N", r.N, r.got, ok ? "" : " ≠ " + r.want);
  }
  console.log(bad ? `실패 ${bad}건` : "순서 모두 일치", errs.length ? "오류 " + errs[0] : "");
  await b.close();
})();
