// 함대전 함선 갤러리: 함급 × 진영을 줄 세워 찍고 삼각형 수를 잰다.  사용: node tools/dev/ship-gallery.cjs <out.png> [high|low] [dpr] [함급,함급...] [e] (dev 서버 8765)
const { chromium } = require("playwright"), [OUT, Q = "high", DPR = "1", KS = "flag,bat,cru,des,car,fi,sta", ONE = ""] = process.argv.slice(2);
(async () => {
  const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] }), p = await b.newPage({ viewport: { width: 1200, height: 800 }, deviceScaleFactor: +DPR }), E = [];
  p.on("pageerror", (e) => E.push(e.message)); p.on("console", (m) => m.type() === "error" && !/404/.test(m.text()) && E.push(m.text().slice(0, 400)));
  await p.goto("http://localhost:8765/index.html"); await p.waitForFunction(() => window.__game, null, { timeout: 40000 });
  const r = await p.evaluate(async ([Q, KS, ONE, HD]) => {
    window.__game.frame = () => {}; const THREE = await import("./vendor/three.module.min.js"); if (HD) (await import("./js/config.js")).settings.gfxStyle = "hd"; const M = await import("./js/fleetwarmap.js"), GF = await import("./js/gfx.js");
    document.body.innerHTML = ""; const R = new THREE.WebGLRenderer({ antialias: true }); R.setPixelRatio(devicePixelRatio); R.setSize(1200, 800); document.body.append(R.domElement); R.toneMapping = THREE.ACESFilmicToneMapping; R.autoClear = false;
    const sc = new THREE.Scene(); sc.background = new THREE.Color(0x0a0f1a); const sun = new THREE.DirectionalLight(0xfff2dc, 2.8); sun.position.set(-3, 4, 3); sc.add(sun, new THREE.HemisphereLight(0xbfd4ff, 0x30384c, 1.1));
    const hull = M.shipHull(), glow = new THREE.MeshBasicMaterial({ vertexColors: true }), out = {}, ks = KS.split(","), es = ONE ? [+ONE] : [0, 1]; const cells = []; for (const k of ks) for (const e of es) cells.push([k, e]);
    const cols = Math.min(cells.length, cells.length > 4 ? 4 : es.length), rows = Math.ceil(cells.length / cols), w = 1200 / cols, h = 800 / rows; R.setScissorTest(true); await new Promise((r) => setTimeout(r, HD ? 3000 : 1000));
    cells.forEach(([k, e], i) => { const g = M.hullGeo(k, e, Q === "low" ? 0 : 1), G = new THREE.Group(); G.add(new THREE.Mesh(g.hull, hull), new THREE.Mesh(g.glow, glow)); sc.add(G); out[k + e] = Math.round((g.hull.attributes.position.count + g.glow.attributes.position.count) / 3);
      const cam = new THREE.PerspectiveCamera(30, w / h, 0.01, 50), d = (k === "sta" ? 2.9 : 1.75) * Math.max(1, 1.4 / (w / h)); cam.position.set(-0.62, 0.42, 0.66).normalize().multiplyScalar(d); cam.lookAt(0, 0, 0); const x = (i % cols) * w, y = 800 - h * (1 + ((i / cols) | 0)); R.setViewport(x, y, w, h); R.setScissor(x, y, w, h); R.clear(); R.render(sc, cam); sc.remove(G); });
    window.__shot = R.domElement.toDataURL("image/png"); return out;
  }, [Q, KS, ONE, !!process.env.HD]);
  require("fs").writeFileSync(OUT, Buffer.from((await p.evaluate(() => window.__shot)).split(",")[1], "base64")); console.log("삼각형", JSON.stringify(r)); console.log("오류", E.length, E.slice(0, 3)); await b.close();
})();
