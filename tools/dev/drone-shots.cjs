// 드론 모델 근접 촬영 + 그리기 비용 측정 (외형 개선 전후 비교용)
//  사용: node tools/dev/drone-shots.cjs <before|after|...> [hangar chase fpv enemies perf studio]   (dev 서버 http://localhost:8765)
//  결과: tools/dev/shots/drone-<이름>-<꼬리표>.png, 마지막에 PERF 줄 (기체 한 대의 그리기 호출·삼각형)
const { chromium } = require("playwright");
const TAG = process.argv[2] || "after", ONLY = process.argv.slice(3);
const want = (k) => !ONLY.length || ONLY.includes(k);
const OUT = __dirname + "/shots";
(async () => {
  require("fs").mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  const page = await b.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = []; page.on("pageerror", (e) => errs.push("PAGEERROR " + e.message + " " + (e.stack || "").split("\n").slice(1, 3).join(" ")));
  page.on("console", (m) => { if (m.type() === "error") errs.push("CONSOLE " + m.text()); });
  await page.addInitScript(() => { try { localStorage.setItem("fpv-tutorial-v1", JSON.stringify({ done: { welcome: 1, main: 1, story: 1, hangar: 1, flight: 1 } })); } catch (_) {} });
  await page.goto("http://localhost:8765/index.html");
  await page.waitForFunction(() => !!window.__game, null, { timeout: 30000 });
  if (want("hangar")) {
    await page.evaluate(() => { [...document.querySelectorAll("button")].filter((x) => x.textContent.includes("건너뛰기")).forEach((x) => x.click()); window.__game.ui.show("hangar"); });
    await page.waitForTimeout(7000);
    await page.screenshot({ path: `${OUT}/drone-hangar-${TAG}.png`, timeout: 120000 });
  }
  // 비행 장면 (돌파 작전 · 공군기지)
  await page.evaluate(async () => {
    const g = window.__game; g.ui.hide(); g.frame = () => {};
    if (g.session) { g.session.dispose(); g.session = null; }
    const { Session } = await import("/js/session.js");
    const s = (g.session = new Session(g, { mode: "strike", map: "airbase", op: 3, difficulty: "normal" })); g.state = "play";
    for (let i = 0; i < 120; i++) s.update(1 / 60);
    const m = s.mode, c = m.combat;
    m.me.invulnerable = true; m.phase = "rest"; m.restAge = -1e9;
    for (const a of c.actors) if (a.kind === "bot") { a.alive = false; if (a.model) a.model.visible = false; }
    const C = m.home.clone().addScaledVector(m.axis, 60); C.y = s.world.h(C.x, C.z) + 14;
    window.__ds = { s, m, c, C, render() { const d = s.debugCam; if (d) { s.camera.position.fromArray(d.pos); s.camera.lookAt(...d.look); s.camera.fov = d.fov; s.camera.updateProjectionMatrix(); s.camera.updateMatrixWorld(); } s.render(); } };
  });
  const hud = (v) => page.evaluate((v) => { for (const id of ["hud", "bossLine", "combatHud", "chud"]) { const e = document.getElementById(id); if (e) e.style.visibility = v ? "" : "hidden"; } }, v);
  if (want("chase") || want("fpv")) {
    for (const cm of ["chase", "fpv"]) {
      if (!want(cm)) continue;
      await page.evaluate((cm) => {
        const { s, C } = window.__ds, P = s.player, B = P.body;
        P.camMode = cm; s.debugCam = null;
        for (let i = 0; i < 40; i++) { B.pos.copy(C); B.vel.set(0, 0, 0); s.update(1 / 60); }
        s.render();
      }, cm);
      await page.screenshot({ path: `${OUT}/drone-${cm}-${TAG}.png` });
    }
  }
  // 적 드론 근접: 기본 종류마다 한 대씩
  const KINDS = ["warm", "grunt", "ace", "kamikaze", "gunship", "racer", "jet", "sniper", "boss"];
  if (want("enemies")) {
    await hud(false);
    for (const kind of KINDS) {
      await page.evaluate(async (kind) => {
        const { s, c, C } = window.__ds, THREE = await import("/vendor/three.module.min.js");
        const ob = window.__ds.bot; if (ob) { if (ob.fake) s.world.scene.remove(ob.model); else c.removeActor(ob); }
        let a;
        if (kind === "racer") {   // 경주 상대 외형 (전투 종류는 아님)
          const DM = await import("/js/dronemodel.js"), MM = await import("/js/mergemodel.js");
          const model = DM.buildDrone(DM.botLook("racer", 1), 2.6, { halo: 0xe8f4ff }); MM.mergeStatic(model); s.world.scene.add(model); model.updateMatrixWorld(true);
          a = { model, pos: new THREE.Vector3(), alive: true, fake: true };
          a.pos.copy(C); model.position.copy(C);
        } else a = c.spawnBot({ kind: kind === "warm" ? "grunt" : kind, team: 1, pos: C.clone(), rank: 4 });
        a.ai && (a.ai.cool = 1e9); a.vel && a.vel.set(0, 0, 0);
        window.__ds.bot = a;
        const P = s.player.body.pos;
        for (let i = 0; i < 90; i++) { P.set(C.x, C.y + 300, C.z); a.pos.copy(C); a.model.position.copy(C); a.model.quaternion.identity(); if (a.vel) a.vel.set(0, 0, 0); s.update(1 / 60); }
        const bx = new THREE.Box3().setFromObject(a.model), R = bx.getSize(new THREE.Vector3()).length() * 0.5;
        const az = Math.PI + 0.75, d = R * (kind === "jet" ? 1.6 : kind === "sniper" ? 1.1 : 1.35);
        s.debugCam = { pos: [C.x + Math.sin(az) * d, C.y + d * 0.42, C.z + Math.cos(az) * d], look: [C.x, C.y, C.z], fov: 40 };
        window.__ds.render(); window.__ds.render();
        const gr = c.glow.recs.get(a.model);
        return { st: [a.alive, a.targetable, a.cloaked, a.hidden], glow: gr ? [gr.shells.length, +gr.k.toFixed(2), gr.shells.map((x) => x.visible).join()] : null, R, pos: a.model.position.toArray().map((v) => +v.toFixed(1)), C: C.toArray().map((v) => +v.toFixed(1)), alive: a.alive };
      }, kind).then((r) => console.log(kind, JSON.stringify(r)));
      await page.screenshot({ path: `${OUT}/drone-enemy-${kind}-${TAG}.png` });
    }
    await page.evaluate(() => { const { c } = window.__ds; const ob = window.__ds.bot; if (ob) { if (ob.fake) window.__ds.s.world.scene.remove(ob.model); else c.removeActor(ob); } window.__ds.bot = null; });
  }
  // 플레이어 기체 정밀 근접 (비행 장면 안, 여러 프레임 형태)
  if (want("studio")) {
    await hud(false);
    const FR = ["x", "hrace", "lr7", "whoop", "hexa", "cinewhoop"];
    for (const fr of FR) {
      await page.evaluate(async (fr) => {
        const { s, C } = window.__ds, DM = await import("/js/dronemodel.js"), CF = await import("/js/config.js"), GP = await import("/js/garage.js");
        if (window.__ds.st) { s.world.scene.remove(window.__ds.st); window.__ds.st.userData.dispose(); }
        const look = { ...CF.settings.drone, frame: fr, canopy: fr === "x" ? "battery" : CF.settings.drone.canopy };
        const d = DM.buildDrone(look, 4, { parts: GP.partLook() }); d.position.copy(C); s.world.scene.add(d); window.__ds.st = d;
        d.userData.tick(0.016, 0, 0);
        s.player.body.pos.set(C.x, C.y + 300, C.z);
        for (let i = 0; i < 4; i++) s.update(1 / 60);
        d.userData.tick(0.016, 0, 0);
        const az = 0.65 + Math.PI, dist = 1.3;
        s.debugCam = { pos: [C.x + Math.sin(az) * dist, C.y + 0.75, C.z + Math.cos(az) * dist], look: [C.x, C.y + 0.05, C.z], fov: 38 };
        window.__ds.render(); window.__ds.render();
      }, fr);
      await page.screenshot({ path: `${OUT}/drone-studio-${fr}-${TAG}.png` });
    }
    await page.evaluate(() => { const { s } = window.__ds; if (window.__ds.st) { s.world.scene.remove(window.__ds.st); window.__ds.st.userData.dispose(); window.__ds.st = null; } });
  }
  if (want("perf")) {
    const r = await page.evaluate(async () => {
      const THREE = await import("/vendor/three.module.min.js"), DM = await import("/js/dronemodel.js"), MM = await import("/js/mergemodel.js"), CF = await import("/js/config.js"), GP = await import("/js/garage.js");
      const R = window.__game.renderer, info = R.info, out = {};
      const cam = new THREE.PerspectiveCamera(40, 16 / 9, 0.01, 100); cam.position.set(0, 1.5, 4); cam.lookAt(0, 0, 0);
      const meas = (model, merge) => {
        if (merge) MM.mergeStatic(model);
        const sc = new THREE.Scene(); sc.add(new THREE.HemisphereLight(0xffffff, 0x333333, 1)); sc.add(model);
        model.userData.tick && model.userData.tick(0.016, 0.5, 0);
        info.autoReset = false; R.render(sc, cam); info.reset(); R.render(sc, cam);
        const o = { calls: info.render.calls, tris: info.render.triangles }; info.autoReset = true;
        let tex = 0; model.traverse((q) => { if (q.material && q.material.map) tex++; });
        model.userData.dispose && model.userData.dispose();
        return o;
      };
      out.player = meas(DM.buildDrone(CF.settings.drone, 1, { parts: GP.partLook() }), false);
      out.playerNoParts = meas(DM.buildDrone(CF.settings.drone, 1), true);
      for (const k of ["grunt", "ace", "kamikaze", "gunship", "racer", "boss"]) out[k] = meas(DM.buildDrone(DM.botLook(k, 1), 2.6, { halo: 0xff0000 }), true);
      const EN = await import("/js/enemies.js"); out.jet = meas(EN.buildJet(0xff3040), true);
      // 20 기 전투 장면 비용 (공군기지 맵에서 전후 차이)
      const { s, c, C } = window.__ds, bots = [];
      const kinds = ["grunt", "grunt", "grunt", "ace", "ace", "kamikaze", "kamikaze", "gunship", "jet", "grunt"];
      s.debugCam = { pos: [C.x, C.y + 60, C.z + 90], look: [C.x, C.y, C.z], fov: 60 };
      s.render(); info.autoReset = false; info.reset(); s.render(); const base = { calls: info.render.calls, tris: info.render.triangles }; info.autoReset = true;
      for (let i = 0; i < 20; i++) { const p = C.clone(); p.x += (i % 5 - 2) * 12; p.z += Math.floor(i / 5) * 12 - 18; const a = c.spawnBot({ kind: kinds[i % kinds.length], team: 1, pos: p, rank: i % 8 }); a.ai.cool = 1e9; bots.push(a); }
      for (let i = 0; i < 30; i++) { for (const a of bots) { a.vel.set(0, 0, 0); } s.update(1 / 60); }
      s.debugCam = { pos: [C.x, C.y + 60, C.z + 90], look: [C.x, C.y, C.z], fov: 60 };
      s.render(); info.autoReset = false; info.reset(); s.render(); const all = { calls: info.render.calls, tris: info.render.triangles }; info.autoReset = true;
      out.bots20 = { calls: all.calls - base.calls, tris: all.tris - base.tris };
      return out;
    });
    console.log("PERF " + TAG + " " + JSON.stringify(r));
    await page.screenshot({ path: `${OUT}/drone-swarm-${TAG}.png`, timeout: 180000 });
  }
  console.log(errs.slice(0, 12).join("\n") || "no page errors");
  await b.close();
})();
