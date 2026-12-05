// 팀 파이트 스크린샷: 맵 개요 · 플레이어 시점 · HUD (데스크톱 1280x720, 폰 844x390 터치) → tools/dev/shots/tf-*.png
const { chromium } = require("playwright");
const OUT = "/home/user/korea-airspace/tools/dev/shots";
const maps = process.argv.slice(2).length ? process.argv.slice(2) : ["tf_hall", "tf_plaza"];
(async () => {
  const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  for (const dev of [{ n: "pc", vp: { width: 1280, height: 720 }, o: {} }, { n: "phone", vp: { width: 844, height: 390 }, o: { hasTouch: true, isMobile: true, deviceScaleFactor: 1 } }]) {
    const ctx = await b.newContext({ viewport: dev.vp, ...dev.o }), page = await ctx.newPage();
    page.setDefaultTimeout(0);
    page.on("pageerror", (e) => console.log("PAGEERROR", e.message, (e.stack || "").split("\n")[1]));
    await page.goto("http://localhost:8765/index.html");
    await page.waitForFunction(() => !!window.__game, null, { timeout: 30000 });
    await page.evaluate(() => { window.__game.frame = () => {}; window.__game.ui.hide(); });
    for (const id of maps) {
      await page.evaluate(async (id) => {
        const g = window.__game, { Session } = await import("/js/session.js");
        if (g.session) { g.session.dispose(); g.session = null; }
        g.q = "high";
        const s = (g.session = new Session(g, { mode: "survival", variant: "tf", map: id, size: 4, role: "gunner", difficulty: "normal", bots: 0, time: 0, noDirector: true, dda: false })); g.state = "play";
        for (let i = 0; i < 30 * 12; i++) s.update(1 / 30);   // 카운트다운을 지나 교전 중으로
      }, id);
      const snap = async (name, cam, steps = 0) => {
        await page.evaluate(([cam, steps]) => { const s = window.__game.session; if (cam) s.debugCam = cam; else s.debugCam = null; for (let i = 0; i < steps; i++) s.update(1 / 30); s.update(1 / 30); s.render(); }, [cam, steps]);
        await new Promise((r) => setTimeout(r, 250));
        await page.screenshot({ path: `${OUT}/tf-${id}-${dev.n}-${name}.png` }); console.log("shot", id, dev.n, name);
      };
      await snap("eye", null, 0);
      await snap("eye2", null, 240);
      if (dev.n === "pc") {
        const big = id === "tf_hall" ? { pos: [-74, 36, -40], look: [10, 10, 6], fov: 80 } : { pos: [-86, 50, -52], look: [0, 8, 0], fov: 75 };
        await snap("over", big, 0);
      }
    }
    await ctx.close();
  }
  await b.close();
})();
