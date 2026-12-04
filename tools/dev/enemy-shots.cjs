// 적 유닛·보스 모델 근접 촬영 + 그리기 비용 측정 (외형 개선 전후 비교용)
//  사용: node tools/dev/enemy-shots.cjs <before|after|...> [이름 ...]   (dev 서버 http://localhost:8765)
//  결과: tools/dev/shots/enemy-<이름>-<꼬리표>.png (앞 3/4) · -<꼬리표>-b.png (뒤 3/4), 마지막에 perf 한 줄
const { chromium } = require("playwright");
const TAG = process.argv[2] || "after", ONLY = process.argv.slice(3);
const OUT = __dirname + "/shots";
// [이름, 종류, 인자]  종류: unit(Units.spawn) · turret · boss(원형 모델 직접) 
const CASES = [
  ["turret", "turret"],
  ["tank", "unit", "tank"], ["heavytank", "unit", "heavytank"], ["missiletank", "unit", "missiletank"], ["lighttank", "unit", "lighttank"],
  ["aa", "unit", "aa"], ["sniperbot", "unit", "sniperbot"], ["shieldbot", "unit", "shieldbot"], ["mortarbot", "unit", "mortarbot"],
  ["frigate", "unit", "frigate"], ["destroyer", "unit", "destroyer"], ["cruiser", "unit", "cruiser"], ["carrier", "unit", "carrier"], ["flagship", "unit", "flagship"],
  ["mech", "unit", "mech"], ["titan", "unit", "titan"],
  ["boss-strider", "boss", ["strider", "snow", 1.3]], ["boss-crawler", "boss", ["crawler", "foundry", 1.25]], ["boss-warden", "boss", ["warden", "empire", 1.2]], ["boss-raptor", "boss", ["raptor", "spaceport", 1.3]],
  ["boss-spider", "boss", ["spider", "city:in", 1.4]], ["boss-borer", "boss", ["borer", "city:in", 1.3]], ["boss-hive", "boss", ["hive", "vault", 1.3]],
  // 피해 단계 (체력 100·50·20%): 장갑판 탈락·피해 묶음·연기·열기
  ["boss-strider-d100", "boss", ["strider", "snow", 1.3, 1, 1.0]], ["boss-strider-d50", "boss", ["strider", "snow", 1.3, 2, 0.5]], ["boss-strider-d20", "boss", ["strider", "snow", 1.3, 3, 0.2]],
  ["boss-crawler-d100", "boss", ["crawler", "foundry", 1.25, 1, 1.0]], ["boss-crawler-d50", "boss", ["crawler", "foundry", 1.25, 2, 0.5]], ["boss-crawler-d20", "boss", ["crawler", "foundry", 1.25, 3, 0.2]],
  ["boss-warden-d100", "boss", ["warden", "empire", 1.2, 1, 1.0]], ["boss-warden-d50", "boss", ["warden", "empire", 1.2, 2, 0.5]], ["boss-warden-d20", "boss", ["warden", "empire", 1.2, 3, 0.2]],
  ["boss-hive-ail", "boss", ["hive", "ailsea", 1.3, 2]], ["boss-borer-p3", "boss", ["borer", "canyon", 1.3, 3, 0.25]], ["boss-spider-p3", "boss", ["spider", "vault", 1.4, 3, 0.25]],
  ["boss-strider-p3", "boss", ["strider", "island", 1.3, 3]], ["boss-crawler-p3", "boss", ["crawler", "factory", 1.25, 3]], ["boss-warden-ail", "boss", ["warden", "ailwood", 1.05, 2]], ["boss-raptor-ail", "boss", ["raptor", "ailsky", 1.3, 2]],
].filter((c) => !ONLY.length || ONLY.includes(c[0]));
const PERF = !ONLY.length || ONLY.includes("perf");
(async () => {
  require("fs").mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  const page = await b.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = []; page.on("pageerror", (e) => errs.push("PAGEERROR " + e.message + " " + (e.stack || "").split("\n").slice(1, 3).join(" ")));
  page.on("console", (m) => { if (m.type() === "error") errs.push("CONSOLE " + m.text()); });
  await page.goto("http://localhost:8765/index.html");
  await page.waitForFunction(() => !!window.__game, null, { timeout: 30000 });
  const start = (map = "airbase") => page.evaluate(async (map) => {
    const g = window.__game; g.ui.hide(); g.frame = () => {};
    if (g.session) { g.session.dispose(); g.session = null; }
    const { Session } = await import("/js/session.js");
    const s = (g.session = new Session(g, { mode: "strike", map, op: 3, difficulty: "normal" })); g.state = "play";
    for (let i = 0; i < 120; i++) s.update(1 / 60);
    const m = s.mode, c = m.combat;
    m.me.invulnerable = true; m.phase = "rest"; m.restAge = -1e9;
    for (const id of ["hud", "bossLine"]) { const e = document.getElementById(id); if (e) e.style.visibility = "hidden"; }
    const C = m.home.clone().addScaledVector(m.axis, 60); C.y = s.world.h(C.x, C.z);
    const P = s.player.body.pos; P.set(C.x, C.y + 400, C.z);   // 플레이어는 멀리 위로
    window.__es = {
      s, m, c, C,
      step(n) { for (let i = 0; i < n; i++) { P.set(C.x, C.y + 400, C.z); s.update(1 / 60); } },
      cam(p, r, h, az, el = 0.28, k = 2.4) { const d = r * k; s.debugCam = { pos: [p.x + Math.sin(az) * d, p.y + h * 0.5 + d * el, p.z + Math.cos(az) * d], look: [p.x, p.y + h * 0.5, p.z], fov: 42 }; },
      render() { const d = s.debugCam; if (d) { s.camera.position.fromArray(d.pos); s.camera.lookAt(...d.look); s.camera.fov = d.fov; s.camera.updateProjectionMatrix(); s.camera.updateMatrixWorld(); } if (s.world.follow) s.world.follow(s.camera, new (s.camera.position.constructor)(...d.look)); s.render(); },
    };
    return true;
  }, map);
  const shot = async (name) => { await page.evaluate(() => { window.__es.render(); window.__es.render(); }); await page.screenshot({ path: `${OUT}/${name}.png` }); };
  for (const [name, kind, arg] of CASES) {
    await start();
    const r = await page.evaluate(async ([kind, arg]) => {
      const E = window.__es, { s, m, c, C } = E, THREE = await import("/vendor/three.module.min.js");
      let obj, R, H, pos;
      if (kind === "turret") { const a = c.spawnTurret(C.x, C.z, 1, {}); obj = a.model; R = 3.2; H = 4; pos = obj.position.clone(); a.ai.range = 0; }
      else if (kind === "unit") {
        const a = c.units.spawn(arg, { pos: C.clone(), near: true, home: C.clone(), rank: 6 });
        const u = a.unit; obj = u.group; if (u.yaw !== undefined && !/frig|destr|cruis|carr|flag/.test(arg)) { u.yaw = 0; obj.rotation.y = 0; }
        if (/frig|destr|cruis|carr|flag/.test(arg)) { u.home.y = C.y + 60; u.alt = u.altWant = C.y + 60; u.altT = 1e9; u.ang = 0; u.R = 0.01; }   // 함선: 공중에 띄워 놓고 찍는다
        E.step(2);
        const bx = new THREE.Box3().setFromObject(obj), sz = bx.getSize(new THREE.Vector3());
        R = Math.max(sz.x, sz.z) * 0.5; H = sz.y; pos = bx.getCenter(new THREE.Vector3()); pos.y = bx.min.y;
        E.yaw = obj.rotation.y;
      } else {
        const [arch, th, sc, ph, hpF] = arg, bm = await import("/js/modes/bossmodels.js"), bd = await import("/js/modes/bossdefs.js");
        const [tk, ind] = th.split(":"), T0 = bd.THEMES[tk], T = ind ? bd.indoorTheme(T0) : T0;
        const M = bm.buildBossModel(arch, T.skin, T.deco, sc); obj = M.root;
        const air = /warden|raptor|hive/.test(arch);
        obj.position.copy(C); if (air) obj.position.y += 22;
        s.world.scene.add(obj);
        if (ph) {   // 단계: 장갑판 제거 · 펼침 · 약점 표시
          for (const p of M.plates) p.visible = false;
          for (const f of M.unfold) if (f.ph <= ph) { if (f.key === "scale") f.obj.scale.setScalar(f.to); else f.obj[f.key][f.axis] = f.to; }
          for (const w of M.weak) if (w.ph <= ph) w.obj.visible = true;
        }
        bm.glowTick(M, ph || 1, 1, hpF ?? 1);
        if (bm.lifeTick) {   // 생동감·피해: 1.5초 돌려 연기 기둥이 서게
          for (let i = 0, n = hpF !== undefined && hpF < 1 ? 240 : 90; i < n; i++) { bm.lifeTick(M, 1 / 60, { t: i / 60, ph: ph || 1, hp: hpF ?? 1, gait: i * 0.05, fx: hpF !== undefined ? c.fx : null }); E.step(1); }
        } else E.step(1);
        const bx = new THREE.Box3().setFromObject(obj), sz = bx.getSize(new THREE.Vector3());
        R = Math.max(sz.x, sz.z) * 0.5; H = sz.y; pos = bx.getCenter(new THREE.Vector3()); pos.y = bx.min.y;
      }
      E.t = { pos, R, H, yaw: E.yaw || 0 };
      const vis = (o) => { for (let q = o; q; q = q.parent) if (!q.visible) return false; return true; };   // 부모까지 보여야 그린다
      let meshes = 0, tris = 0; obj.traverse((o) => { if (o.isMesh && vis(o)) { meshes++; const g = o.geometry; tris += (g.index ? g.index.count : g.attributes.position.count) / 3; } });
      return { meshes, tris: Math.round(tris), smoke: c.fx.smokeP.live };
    }, [kind, arg]);
    console.log(`${name}: meshes(draw) ${r.meshes} tris ${r.tris} smoke ${r.smoke}`);
    await page.evaluate(() => { const E = window.__es, t = E.t; E.cam(t.pos, Math.max(t.R, t.H * 0.6), t.H, t.yaw + Math.PI + 0.7); });
    await shot(`enemy-${name}-${TAG}`);
    await page.evaluate(() => { const E = window.__es, t = E.t; E.cam(t.pos, Math.max(t.R, t.H * 0.6), t.H, t.yaw - 0.9, 0.42); });
    await shot(`enemy-${name}-${TAG}-b`);
  }
  if (PERF) {
    // 결전 장면: 최종 보스(초거대로봇) + 테마 보스 1 + 지상 유닛 8 + 포탑 2 + 함선 2 — 그리기 호출·삼각형
    await start();
    const r = await page.evaluate(async () => {
      const E = window.__es, { s, m, c, C } = E, THREE = await import("/vendor/three.module.min.js");
      const bm = await import("/js/modes/bossmodels.js"), bd = await import("/js/modes/bossdefs.js");
      const objs = [], at = (dx, dz) => { const p = C.clone(); p.x += dx; p.z += dz; return p; };
      const U = (t, dx, dz, o = {}) => { const a = c.units.spawn(t, Object.assign({ pos: at(dx, dz), near: true, home: at(dx, dz), rank: 6 }, o)); objs.push(a.unit.group); return a; };
      U("titan", 0, -60, { scale: 2.6 });
      ["tank", "heavytank", "missiletank", "lighttank"].forEach((t, i) => U(t, -45 + i * 30, 10));
      ["aa", "sniperbot", "shieldbot", "mortarbot"].forEach((t, i) => U(t, -45 + i * 30, 35));
      U("frigate", -60, -20); U("cruiser", 60, -30);
      for (const dx of [-20, 20]) objs.push(c.spawnTurret(C.x + dx, C.z + 55, 1, { free: false }).model);
      const T = bd.THEMES.snow, M = bm.buildBossModel("strider", T.skin, T.deco, 1.3); M.root.position.copy(at(50, 60)); s.world.scene.add(M.root); objs.push(M.root);
      E.step(30);
      // 유닛을 모두 화면에: 위에서 비스듬히
      let n = 0, tris = 0; for (const o of objs) o.traverse((q) => { if (q.isMesh && q.visible) { n++; const g = q.geometry; tris += (g.index ? g.index.count : g.attributes.position.count) / 3; } });
      s.debugCam = { pos: [C.x + 30, C.y + 150, C.z + 230], look: [C.x, C.y + 20, C.z], fov: 60 };
      const R = window.__game.renderer, info = R.info; info.autoReset = false;
      const measure = () => { E.render(); info.reset(); E.render(); return { calls: info.render.calls, tris: info.render.triangles }; };
      const all = measure();
      for (const o of objs) o.visible = false;
      const none = measure();
      for (const o of objs) o.visible = true;
      info.autoReset = true;
      return { unitMeshes: n, unitTris: Math.round(tris), frameCalls: all.calls, frameTris: all.tris, unitCalls: all.calls - none.calls, unitTrisDrawn: all.tris - none.tris, q: window.__game.q };
    });
    console.log("PERF " + TAG + " " + JSON.stringify(r));
    await shot(`enemy-finale-${TAG}`);
  }
  console.log(errs.slice(0, 12).join("\n") || "no page errors");
  await b.close();
})();
