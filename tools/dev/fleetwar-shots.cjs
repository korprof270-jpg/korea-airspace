// 함대전 3D 맵 스크린샷 — 행성별 지형 · 여러 시점 · 대규모 교전 (tools/dev/shots/fleetwar-*.png)
//  사용: node tools/dev/fleetwar-shots.cjs [행성 번호…]   (PORT 기본 8772, Q=low|med|high 기본 high, VP=1280x720)
const { chromium } = require("playwright");
const path = require("path");
const http = require("http");
const { spawn } = require("child_process");
const PORT = process.env.PORT || 8772, Q = process.env.Q || "high", [VW, VH] = (process.env.VP || "1280x720").split("x").map(Number);
const SHOTS = path.join(__dirname, "shots");
const up = () => new Promise((res) => { const r = http.get(`http://localhost:${PORT}/index.html`, (x) => { x.resume(); res(x.statusCode === 200); }); r.on("error", () => res(false)); r.setTimeout(1500, () => { r.destroy(); res(false); }); });
(async () => {
  let srv = null;
  if (!(await up())) { srv = spawn("python3", ["-m", "http.server", String(PORT)], { cwd: path.join(__dirname, "../../sim"), stdio: "ignore" }); for (let i = 0; i < 40 && !(await up()); i++) await new Promise((r) => setTimeout(r, 250)); }
  const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
  const page = await (await b.newContext({ viewport: { width: VW, height: VH } })).newPage();
  const errs = []; page.on("pageerror", (e) => errs.push(e.message + " @ " + String(e.stack || "").split("\n").slice(1, 3).join(" | "))); page.on("console", (m) => { if (m.type() === "error") errs.push("console: " + m.text()); });
  try {
    await page.goto(`http://localhost:${PORT}/index.html`);
    await page.waitForFunction(() => !!window.__game, null, { timeout: 120000 });
    const list = process.argv.slice(2).filter((a) => /^\d$/.test(a)).map(Number), planets = list.length ? list : [0, 5, 4, 6];
    const shot = async (name) => { await page.waitForTimeout(700); await page.screenshot({ path: path.join(SHOTS, `fleetwar-${name}.png`) }); console.log("shot", name); };
    const view = (o) => page.evaluate((o) => { const m = window.__game.ui._map, g = m.g; Object.assign(g, o); Object.assign(m, { tx: g.x, tz: g.z, yaw: g.yaw, el: g.el, d: g.d }); }, o);
    for (const p of planets) {
      const name = await page.evaluate(([p, Q]) => import("./js/fleetwarcore.js").then((FW) => import("./js/config.js").then((C) => { const g = window.__game; if (g.ui.tut) g.ui.tut.skipAll(); C.settings.quality = Q; g.applyQuality(); const st = FW.newState("normal", 77 + p); st.done = st.done.map((_, i) => (i < p ? 1 : 0)); FW.enter(st, p); FW.store(st); const u = g.ui._fwU(); u.B = null; u.P = null; u.pKey = ""; g.ui.sel.mode = "fleetwar"; g.ui.show("setup"); return FW.PLANETS[p].name.toLowerCase(); })), [p, Q]);
      await page.waitForFunction(() => window.__game.ui._map && window.__game.ui._map.intro === 0, null, { timeout: 180000 });
      await shot(`3d-${name}`);
      await page.evaluate(() => import("./js/fleetwarcore.js").then((FW) => { const B = window.__game.ui._fw.P; B.vis.fill(2); }));
      await view({ x: 24, z: 96, yaw: 0.5, el: 0.42, d: 30 }); await shot(`3d-${name}-low`);
      await view({ x: 24, z: 66, yaw: 0, el: 1.2, d: 120 }); await shot(`3d-${name}-top`);
      await view({ x: 22, z: 70, yaw: -0.9, el: 0.6, d: 46 }); await shot(`3d-${name}-orbit`);
      await view({ x: 24, z: 50, yaw: 0.15, el: 0.22, d: 44 }); await shot(`3d-${name}-horizon`);
      if (p === planets[0]) {
        // 대규모 교전: 양쪽을 가운데에 붙여 놓고 몇 턴 돌린다
        await page.evaluate(() => import("./js/fleetwarcore.js").then((FW) => { const g = window.__game; g.ui.a_fwgo(); const B = g.ui._fw.B; for (const u of B.units) { const k = u.id % 9, r = u.side ? 62 : 67, c = 6 + k * 2; const t = r * FW.MW + c; u.x = u.ax = FW.tileX(t); u.z = u.az = FW.tileZ(t); u.ti = u.dest = t; u.path.length = 0; if (u.k === "bb") { u.hp = u.max *= 4; } else u.hp = u.max *= 3; } B.vis.fill(2); FW.execute(B); g.ui._fw.ph = "run"; }));
        await view({ x: 24, z: 97, yaw: 0.35, el: 0.5, d: 26 }); await page.waitForTimeout(3500); await shot(`3d-battle1`);
        await view({ x: 24, z: 96, yaw: -0.7, el: 0.3, d: 15 }); await page.waitForTimeout(1500); await shot(`3d-battle2`);
        await view({ x: 22, z: 96, yaw: 2.4, el: 0.9, d: 40 }); await page.waitForTimeout(1200); await shot(`3d-battle3`);
        const info = await page.evaluate(() => { const g = window.__game, r = g.renderer; r.info.autoReset = false; r.info.reset(); return new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(() => { const o = { calls: r.info.render.calls, tris: r.info.render.triangles, drones: g.ui._map.dCnt.reduce((a, b) => a + b, 0) }; r.info.autoReset = true; res(o); }))); });
        console.log("render (2 frames)", JSON.stringify(info));
      }
    }
  } finally { console.log(errs.length ? "errors:\n" + errs.slice(0, 12).join("\n") : "no page errors"); await b.close(); if (srv) srv.kill(); }
})();
