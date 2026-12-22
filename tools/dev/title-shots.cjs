// 타이틀 배경 컷 촬영: 실사 설정(gfxStyle hd · 품질 높음)으로 게임 장면을 1600×900 으로 찍는다 (계기·글자 없음)
//  사용: node tools/dev/title-shots.cjs <출력 폴더> [이름 ...]   (서버: cd sim && python3 -m http.server 8765 · 이름마다 창 하나, 둘씩 나란히)
const { chromium } = require("playwright"), path = require("path"), SC = require("./title-scenes.cjs");
const OUT = process.argv[2] || ".", want = process.argv.slice(3), SM = !!process.env.SMALL;
(async () => {
  const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  const Q = Object.keys(SC).filter((k) => !want.length || want.includes(k));
  const one = async (k) => {
    const page = await b.newPage({ viewport: SM ? { width: 800, height: 450 } : { width: 1600, height: 900 } }), errs = []; page.on("pageerror", (e) => errs.push(e.message)); const t0 = Date.now();
    try {
      await page.goto("http://localhost:8765/index.html"); await page.waitForFunction(() => !!window.__game, null, { timeout: 60000 });
      const info = await page.evaluate(async ([o, fn]) => {
        const g = window.__game, G = await import("/js/gfx.js"), C = await import("/js/config.js"), THREE = await import("/vendor/three.module.min.js"), { Session } = await import("/js/session.js");
        g.frame = () => {}; C.settings.gfxStyle = "hd"; C.settings.quality = "high"; if (g.applyQuality) g.applyQuality(); await new Promise((r) => G.hdSet(true, r));
        if (o.fleet) { const FW = await import("/js/fleetwarcore.js"), st = FW.newState(); FW.enter(st, 0); FW.store(st); g.ui.sel.mode = "fleetwar"; g.ui.show("setup"); g.ui._fw.sel = o.fleet; g.ui.a_fwgo(); for (let i = 0; i < 300 && !g.session; i++) await new Promise((r) => setTimeout(r, 100)); }
        else g.session = new Session(g, Object.assign({ map: o.map, difficulty: "normal", mode: "freestyle" }, o.cfg || {}));
        const s = g.session; g.state = "play"; g.ui.hide(); s.resize(innerWidth, innerHeight);
        const V = (a) => new THREE.Vector3(...a);
        for (let i = 0; i < (o.warm || 30); i++) s.update(1 / 30);
        await new Promise((r) => setTimeout(r, 1500));
        const cam = s.camera, B = s.player.body; let P = o.cam ? V(o.cam) : V((s.world.def.thumb||{pos:[0,20,40]}).pos), L = o.look ? V(o.look) : V((s.world.def.thumb||{look:[0,0,0]}).look);
        if (o.rel) { P.add(B.pos); L.add(B.pos); }
        if (fn) await (new Function("s", "THREE", "P", "L", "V", "return (async()=>{" + fn + "})()"))(s, THREE, P, L, V);
        const model = s.player.model || s.player.drone || s.player.group;
        cam.position.copy(P); cam.up.set(0, 1, 0); cam.lookAt(L); cam.fov = o.fov || 62; if (o.roll) cam.rotateZ(o.roll); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
        if (o.drone && model) {   // 드론을 화면의 [x, y] (−1~1), 거리 d 에 놓는다
          const [x, y, d, yaw = 0, pitch = -0.35, bank = 0.35] = o.drone, q = new THREE.Vector3(x, y, 0.5).unproject(cam).sub(cam.position).normalize().multiplyScalar(d).add(cam.position);
          let r = model; model.visible = true; model.traverse((m) => { m.visible = m.userData.hideFpv ? true : m.visible; m.layers.enable(0); });
          model.position.copy(q); model.quaternion.copy(cam.quaternion).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, bank, "YXZ"))); model.updateMatrixWorld(true);
        }
        document.querySelectorAll("body > *:not(canvas)").forEach((e) => (e.style.display = "none")); document.querySelector("#hud").style.display = "none";
        for (let i = 0; i < 3; i++) g.draw(s.world.scene, cam, s.world.bloom, s.world.exposure);
        window.__shot = () => { g.draw(s.world.scene, cam, s.world.bloom, s.world.exposure); };
        const cv = [...document.querySelectorAll("canvas")].find((c) => c.id !== "hud"); g.draw(s.world.scene, cam, s.world.bloom, s.world.exposure);
        return { t: document.title, url: cv.toDataURL("image/jpeg", 0.9), keys: Object.keys(s.player).join(","), pos: B.pos.toArray().map(Math.round), hd: G.hdActive(), q: s.world.quality };
      }, [Object.assign({}, SC[k], { fn: undefined }), SC[k].fn || ""]);
      require("fs").writeFileSync(path.join(OUT, k + ".jpg"), Buffer.from(info.url.split(",")[1], "base64")); delete info.url;
      console.log("✓", k, Math.round((Date.now() - t0) / 1000) + "s", process.env.V ? JSON.stringify(info) : "", errs[0] || "");
    } catch (e) { console.log("✗", k, String(e.message).slice(0, 300), errs[0] || ""); }
    await page.close();
  };
  await Promise.all([0, 1, 2].map(async () => { while (Q.length) await one(Q.shift()); }));
  await b.close();
})();
