// 반실사 그래픽 전 맵 점검: 모든 맵(기본 + 지역 맵)을 한 번씩 불러 페이지 오류가 없는지 보고, 그리기 호출·삼각형 수를 잰다
//  사용: node tools/dev/real-allmaps.cjs [--q=high|med|low] [--shots=접두사] [--out=결과.json] [--strike=작전번호] [--jobs=3] [맵 ...]
//   --shots=tools/dev/shots/real3 --tag=after  →  tools/dev/shots/real3-<맵>-after.png
//   --strike=N : 자유 비행 대신 돌파 작전 N 단계 변형(stagevar)으로 불러 본다
//  카메라: 출발 지점에서 10m 위, 출발 방향 90m 앞을 본다 (맵마다 같은 규칙 → 앞뒤 비교가 된다)
const { chromium } = require("playwright");
const fs = require("fs");
const args = process.argv.slice(2), opt = (k, d) => { const a = args.find((x) => x.startsWith("--" + k + "=")); return a ? a.slice(k.length + 3) : d; };
const Q = opt("q", "high"), SHOTS = opt("shots", ""), TAG = opt("tag", "after"), OUT = opt("out", ""), STRIKE = +opt("strike", 0), JOBS = +opt("jobs", 3), PORT = process.env.PORT || 8765;
const CAMS = (() => { try { return JSON.parse(opt("cams", "") ? fs.readFileSync(opt("cams", ""), "utf8") : "{}"); } catch (_) { return {}; } })();
let maps = args.filter((a) => !a.startsWith("--"));
(async () => {
  const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
  if (!maps.length) {
    const p = await b.newPage(); await p.goto(`http://localhost:${PORT}/index.html`);
    maps = await p.evaluate(async () => Object.keys((await import("/js/maps/index.js")).MAPS)); await p.close();
  }
  const res = {}; let bad = 0; const queue = maps.slice();
  const one = async (id) => {
    const page = await b.newPage({ viewport: { width: 1024, height: 576 } });
    const errs = [];
    page.on("pageerror", (e) => errs.push(e.message));
    page.on("console", (m) => { if (m.type() === "error" && !/404|Failed to load resource/.test(m.text())) errs.push("console: " + m.text().slice(0, 240)); });
    await page.addInitScript(() => { try { localStorage.setItem("fpv-tutorial-v1", JSON.stringify({ done: { welcome: 1, main: 1, story: 1, hangar: 1, flight: 1 } })); } catch (_) {} });
    try {
      await page.goto(`http://localhost:${PORT}/index.html?` + Date.now(), { timeout: +opt("goto", 600000), waitUntil: "domcontentloaded" });
      await page.waitForFunction(() => !!window.__game, null, { timeout: +opt("goto", 600000) });
      const r = await page.evaluate(async ({ q, id, strike, cam }) => {
        const g = window.__game, w = (t) => new Promise((x) => setTimeout(x, t));
        [...document.querySelectorAll("button")].filter((b) => b.textContent.includes("건너뛰기")).forEach((b) => b.click());
        const { settings } = await import("./js/config.js"); settings.quality = q; g.applyQuality();
        g.startSession(strike ? { mode: "strike", map: id, op: strike, difficulty: "normal" } : { mode: "freestyle", map: id, session: "free" });
        for (let k = 0; k < 400 && !(g.session && g.session.world && g.state === "play"); k++) await w(300);
        if (!(g.session && g.session.world)) return { fail: "세션이 시작되지 않음" };
        await w(1200);
        const s = g.session; s.hold = true;
        document.querySelectorAll("#hud, canvas#hud, .tutfly, #touch").forEach((e) => (e.style.visibility = "hidden"));
        if (!cam) {
          const c = s.camera, d = c.getWorldDirection(c.position.clone()); d.y = 0; d.normalize();
          const p = s.player && s.player.pos ? s.player.pos : c.position;
          cam = { pos: [p.x - d.x * 6, p.y + 10, p.z - d.z * 6], look: [p.x + d.x * 90, p.y + 5, p.z + d.z * 90], fov: 72 };
        }
        s.debugCam = cam; await w(2500);
        const r = g.renderer; r.info.autoReset = false;
        s.update(0.016); g.draw(s.world.scene, s.camera, s.world.bloom, s.world.exposure); r.getContext().finish();
        r.info.reset(); g.draw(s.world.scene, s.camera, s.world.bloom, s.world.exposure);
        const calls = r.info.render.calls, tris = r.info.render.triangles; r.info.autoReset = true;
        return { q: g.q, real: !!s.world.real, calls, tris, geos: r.info.memory.geometries, progs: r.info.programs.length, cam };
      }, { q: Q, id, strike: STRIKE, cam: CAMS[id] || null });
      if (SHOTS && !r.fail) { await page.waitForTimeout(300); await page.screenshot({ path: `${SHOTS}-${id}-${TAG}.png`, timeout: 240000 }); }
      r.errs = errs; res[id] = r;
      if (errs.length || r.fail) bad++;
      console.log(`${errs.length || r.fail ? "✗" : "✓"} ${id} ${JSON.stringify(Object.assign({}, r, { cam: undefined }))}`);
    } catch (e) { bad++; res[id] = { fail: String(e.message).slice(0, 200), errs }; console.log(`✗ ${id} ${e.message.slice(0, 200)} ${errs.join(" | ")}`); }
    await page.close();
  };
  await Promise.all(Array.from({ length: JOBS }, async () => { while (queue.length) await one(queue.shift()); }));
  if (OUT) fs.writeFileSync(OUT, JSON.stringify(res, null, 1));
  console.log(`맵 ${maps.length}개 · 품질 ${Q}${STRIKE ? " · 작전 " + STRIKE : ""} · 실패 ${bad}건`);
  await b.close();
  process.exit(bad ? 1 : 0);
})();
