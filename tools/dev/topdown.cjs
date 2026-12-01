const { chromium } = require("playwright");
const MAPS = process.argv.slice(2);
(async () => {
  const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  for (const map of MAPS) {
    const page = await b.newPage({ viewport: { width: 900, height: 900 } });
    page.on("pageerror", (e) => console.log("PAGEERROR", e.message));
    await page.goto("http://localhost:8765/index.html"); await page.waitForFunction(() => !!window.__game, null, { timeout: 30000 });
    const info = await page.evaluate(async (map) => { const g = window.__game, w = (t) => new Promise((x) => setTimeout(x, t));
      [...document.querySelectorAll("button")].filter((b) => b.textContent.includes("건너뛰기")).forEach((b) => b.click());
      g.startSession({ mode: "freestyle", map, session: "free" });
      for (let k = 0; k < 150 && !(g.session && g.session.world); k++) await w(300); await w(2500);
      const s = g.session, W = s.world, THREE = await import("./vendor/three.module.min.js");
      document.querySelectorAll("#hud, .hud, canvas.hud, .tutfly").forEach((e) => (e.style.display = "none"));
      const S = W.size, cam = new THREE.OrthographicCamera(-S, S, S, -S, 1, 2000); cam.position.set(0, 900, 0); cam.up.set(0, 0, -1); cam.lookAt(0, 0, 0); cam.updateMatrixWorld();
      if (W.scene.fog) { W.scene.fog.near = 5000; W.scene.fog.far = 9000; if (W.scene.fog.density !== undefined) W.scene.fog.density = 0; }
      s.hold = true; const r = g.renderer; g.loop && (g._stop = true);
      window.__top = () => { r.setRenderTarget(null); r.render(W.scene, cam); };
      const { ZONES } = await import("./js/modes/strikezones.js");
      return { S, zones: (ZONES[map] || []).map((z) => [z.name, z.x, z.z, z.r]), keys: Object.keys(g) };
    }, map);
    await page.evaluate(() => { const f = () => { window.__top(); requestAnimationFrame(f); }; f(); const c = document.createElement("canvas"); });
    await page.waitForTimeout(800);
    // overlay zones
    await page.evaluate((info) => { const d = document.createElement("div"); d.style.cssText = "position:fixed;inset:0;z-index:99999;pointer-events:none"; document.body.appendChild(d);
      [...document.body.children].forEach((e) => { if (e !== d && e.tagName !== "CANVAS" && !e.querySelector("canvas")) e.style.visibility = "hidden"; });
      for (const [n, x, z, r] of info.zones) { const px = (x / info.S * 0.5 + 0.5) * 900, py = (z / info.S * 0.5 + 0.5) * 900, rr = r / info.S * 450; const e = document.createElement("div"); e.style.cssText = `position:absolute;left:${px - rr}px;top:${py - rr}px;width:${rr * 2}px;height:${rr * 2}px;border:2px solid #ff0;border-radius:50%;color:#fff;font:700 11px sans-serif;text-shadow:0 0 3px #000,0 0 3px #000;white-space:nowrap`; e.textContent = n; d.appendChild(e); } }, info);
    await page.waitForTimeout(300);
    await page.screenshot({ path: `top_${map}.png`, timeout: 180000 });
    console.log(map, info.S, info.zones.length);
    await page.close();
  }
  await b.close();
})();
