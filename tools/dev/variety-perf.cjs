// 적 기종별 삼각형 수·그리기 호출 수 (모델 한 개를 따로 센다): node tools/dev/variety-perf.cjs   (PORT 환경 변수, 기본 8765)
const { chromium } = require("playwright");
(async () => {
  const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  const page = await b.newPage({ viewport: { width: 800, height: 450 } });
  await page.goto(`http://localhost:${process.env.PORT || 8765}/index.html`);
  await page.waitForFunction(() => !!window.__game, null, { timeout: 30000 });
  const res = await page.evaluate(async (tier) => {
    const MT = await import("/js/modeltier.js"); MT.setModelTier(tier);
    const g = window.__game; g.ui.hide(); g.frame = () => {};
    if (g.session) { try { g.session.dispose(); } catch (_) {} g.session = null; }
    const { Session } = await import("/js/session.js");
    const s = (g.session = new Session(g, { mode: "strike", map: "airbase", op: 1, difficulty: "normal" })); g.state = "play";
    for (let i = 0; i < 120; i++) s.update(1 / 60);
    const c = s.mode.combat, out = {};
    for (const k of ["tank", "lighttank", "heavytank", "missiletank", "aa", "sniperbot", "shieldbot", "mortarbot", "mech", "titan", "siege", "frigate", "destroyer", "cruiser", "carrier", "flagship"]) {
      const a = c.units.spawn(k, { pos: s.mode.home.clone(), near: true, rank: 4 }), u = a.unit;
      let tris = 0, calls = 0;
      u.group.traverse((o) => { if (!o.isMesh) return; for (let v = o; v; v = v.parent) if (!v.visible) return; const ge = o.geometry, n = ge.index ? ge.index.count : ge.attributes.position.count; tris += (n / 3) * (o.isInstancedMesh ? o.count : 1); calls += Array.isArray(o.material) ? o.material.length : 1; });
      out[k] = [Math.round(tris), calls];
    }
    return out;
  }, process.env.TIER || "high");
  console.log(JSON.stringify(res));
  await b.close();
})();
