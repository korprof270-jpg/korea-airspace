const { chromium } = require("playwright");
(async () => {
  const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
  const page = await b.newPage({ viewport: { width: 960, height: 540 } });
  const errs = []; page.on("pageerror", (e) => errs.push("PAGEERROR " + e.message + " " + (e.stack || "").split("\n")[1]));
  await page.goto("http://localhost:8765/index.html");
  await page.waitForFunction(() => !!window.__game, null, { timeout: 30000 });
  const out = await page.evaluate(async () => {
    const g = window.__game; g.ui.hide(); g.frame = () => {};
    const SY = await import("/js/story.js"); const { Session } = await import("/js/session.js");
    const bad = []; let n = 0;
    for (const st of SY.story().flat) {
      try { if (g.session) { g.session.dispose(); g.session = null; } const s = (g.session = new Session(g, SY.stageConfig(st))); g.state = "play"; for (let k = 0; k < 300; k++) s.update(1 / 60); n++; }
      catch (e) { bad.push(st.id + ": " + e.message); }
    }
    if (g.session) { g.session.dispose(); g.session = null; } g.state = "menu";
    g.ui.show("hangar");
    return `stages ok ${n}, failed ${bad.length}\n` + bad.join("\n");
  });
  await page.waitForTimeout(800);
  console.log(out); console.log(errs.slice(0, 5).join("\n") || "no page errors"); await b.close();
})();
