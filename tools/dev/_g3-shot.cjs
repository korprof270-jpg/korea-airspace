const { chromium } = require("playwright");
const out = process.argv[2];
(async () => {
  const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
  for (const [tag, w, h, touch] of [["844x390", 844, 390, true], ["1280x720", 1280, 720, false], ["390x844", 390, 844, true], ["390x844-pc", 390, 844, false]]) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch });
    const page = await ctx.newPage(); page.on("pageerror", (e) => console.log("ERR", e.message));
    await page.goto("http://localhost:8766/index.html");
    await page.waitForFunction(() => !!window.__game, null, { timeout: 120000 });
    await page.evaluate(() => { const g = window.__game, u = g.ui; if (u.tut) u.tut.skipAll(); u.show("main"); });
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `${out}/main-${tag}.png` });
    await page.evaluate(() => window.__game.ui.a_hub("game"));
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `${out}/game-${tag}.png` });
    await ctx.close();
  }
  await b.close();
})();
