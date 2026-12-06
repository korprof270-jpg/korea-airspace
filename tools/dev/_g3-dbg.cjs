const { chromium } = require("playwright");
(async () => {
  const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
  const page = await (await b.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
  await page.goto("http://localhost:8766/index.html");
  await page.waitForFunction(() => !!window.__game, null, { timeout: 120000 });
  const r = await page.evaluate(() => { const g = window.__game, u = g.ui, p = g.padui; if (u.tut) u.tut.skipAll(); u.a_hub("game");
    const out = {}; const cards = [...document.querySelectorAll(".hcard")];
    out.rects = cards.map((c) => { const r = c.getBoundingClientRect(); return [c.dataset.v, Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)]; });
    for (const c of cards) for (const d of ["up", "down", "left", "right"]) { p._focus(c); p._nav(d); out[c.dataset.v + ":" + d] = p.cur && (p.cur.dataset.v || p.cur.className); }
    return out; });
  console.log(JSON.stringify(r));
  await b.close();
})();
