// 최종 보스 확인: 맵:작전 마다 최종 보스를 불러 사진 · 단계 진행 · 부위 파괴 · 격파 · 오류. 사용: node tools/dev/final-boss-shot.cjs <저장 폴더> <진영:작전:보스열쇠> ...   (dev 서버 8765 · Q=high|med|low)
const { chromium } = require("playwright"); const OUT = process.argv[2] || ".", C = process.argv.slice(3);
(async () => {
  const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] }), page = await b.newPage({ viewport: { width: 960, height: 540 } });
  const errs = []; page.on("pageerror", (e) => errs.push(e.message + " " + (e.stack || "").split("\n")[1])); page.on("console", (m) => { if (m.type() === "error" && !/404/.test(m.text())) errs.push(m.text().slice(0, 400)); if (/Shader|WebGL.*ERROR/i.test(m.text())) errs.push(m.text().slice(0, 600)); });
  await page.goto("http://localhost:8765/index.html"); await page.waitForFunction(() => !!window.__game, null, { timeout: 60000 });
  for (const q of C) {
    const [camp, op, key] = q.split(":");
    const r = await page.evaluate(async ([camp, op, key, Q]) => {
      const g = window.__game, T = await import("/vendor/three.module.min.js"), R = await import("/js/modes/strikerun.js"), { Session } = await import("/js/session.js"); g.ui.hide(); g.frame = () => {};
      if (g.session) { g.session.dispose(); g.session = null; } if (Q && g.applyQuality) { (await import("/js/config.js")).settings.quality = Q; g.applyQuality(); }
      const s = (g.session = new Session(g, { mode: "strike", camp, op: +op, map: R.campMap(camp, +op), tier: "normal", difficulty: "normal" })); g.state = "play"; for (let i = 0; i < 120; i++) s.update(1 / 60);
      const m = s.mode; m.me.invulnerable = true; if (m.si < 0) m.si = 0; m.st = m.st || { name: "x" }; m.phase = "rest"; m.restAge = -1e9; m.calmOn = false; m.pre = false;
      const P0 = m.home.clone().addScaledVector(m.axis, 90); P0.y = s.world.h(P0.x, P0.z); m.target = P0;
      const out = m._spawnBoss(key, key !== "mid", key.startsWith("*") ? false : true, P0), a = out[0], br = m.brains.find((x) => x.a === a); m.cut = null; if (m._intro) { m._intro.end(); m._intro = null; } s.player.frozen = false; s.debugCam = null;
      document.querySelectorAll("#hud,#touch,#ui").forEach((e) => (e.style.visibility = "hidden"));
      window.__b = { s, m, a, br, T, g, shot(az, el, k) { const M = br.T.M, c = new T.PerspectiveCamera(46, 960 / 540, 0.5, 4000), p = a.pos, d = M.H * k; c.position.set(p.x + Math.sin(az) * Math.cos(el) * d, p.y + Math.sin(el) * d, p.z + Math.cos(az) * Math.cos(el) * d); c.position.y = Math.max(c.position.y, s.world.h(c.position.x, c.position.z) + 3); c.lookAt(p); c.updateMatrixWorld(); g.draw(s.world.scene, c, s.world.bloom, s.world.exposure); } };
      const yaw = a.unit ? a.unit.group.rotation.y : 0; window.__b.yaw = yaw;
      for (let i = 0; i < 200; i++) s.update(1 / 60);
      let tri = 0, n = 0; br.T.M.root.traverse((o) => { if (o.isMesh) { n++; tri += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; } });
      return { map: s.map.id, name: a.name, def: br.T.key, S: +br.T.S.toFixed(2), H: +br.T.M.H.toFixed(1), tri: Math.round(tri), n, parts: br.T.P.list.length, hp: Math.round(a.hp), wall: s.world.offLand ? s.world.offLand(a.pos.x, a.pos.z) : 0 };
    }, [camp, op, key, process.env.Q || ""]);
    console.log(q, JSON.stringify(r)); const nm = `${OUT}/fb-${camp}-${op}`;
    for (const [i, v] of [[0.5, 0.12, 1.25], [2.7, 0.35, 1.3]].entries()) { await page.evaluate((v) => { const B = window.__b, y = B.a.unit ? B.a.unit.group.rotation.y : B.br.T.yaw; B.shot(y + Math.PI + v[0], v[1], v[2]); }, v); await page.screenshot({ path: `${nm}-${i}.png` }); }
    // 공격 자세: 사지 포화 · 회전 포화 · 일제 사격
    for (const [k, n] of [["quad", 50], ["gyre", 90], ["barrage", 36]]) { await page.evaluate(([k, n]) => { const { s, a, br, m } = window.__b, P = s.player.body.pos; if (br.act) br._endAct(); P.set(a.pos.x + 60, a.pos.y + 6, a.pos.z + 70); br._start(k); br.patT = 99; for (let i = 0; i < n; i++) { P.set(a.pos.x + 60, a.pos.y + 6, a.pos.z + 70); s.update(1 / 30); } window.__b.shot(0.9, 0.25, 1.7); }, [k, n]); await page.screenshot({ path: `${nm}-${k}.png` }); }
    const r2 = await page.evaluate(() => { const { s, a, br, m } = window.__b, L = [], acts = new Set(), p0 = a.pos.clone(); let mv = 0; const run = (n) => { for (let i = 0; i < n; i++) { s.update(1 / 30); if (br.act) acts.add(br.act.k); mv = Math.max(mv, a.pos.distanceTo(p0)); } }; for (const k of ["quad", "gyre", "sweep", "barrage", "rain"]) { if (br.act) br._endAct(); br._start(k); br.patT = 99; run(k === "gyre" ? 260 : 150); if (br.act) br._endAct(); L.push(k + (m.me.dmgIn || "")); } br.patT = 1; a.hp = a.maxHp * 0.6; run(300); L.push("ph" + br.T.ph); br.T.P.breakPart(br.T.P.list[0]); a.hp = a.maxHp * 0.3; run(300); L.push("ph" + br.T.ph, "weak" + br.T.weak.length, "nan" + Number.isNaN(a.pos.x)); return { L, acts: [...acts], mv: Math.round(mv) }; });
    await page.evaluate(() => { const B = window.__b, y = B.a.unit ? B.a.unit.group.rotation.y : B.br.T.yaw; B.shot(y + Math.PI - 0.5, 0.1, 1.25); }); await page.screenshot({ path: `${nm}-2.png` });
    const r3 = await page.evaluate(() => { const { s, a, m } = window.__b; m.combat.damage(a, 1e9, m.me, a.pos); for (let i = 0; i < 75; i++) s.update(1 / 30); window.__b.shot(0.9, 0.2, 1.6); return { alive: a.alive }; }); await page.screenshot({ path: `${nm}-dead.png` });
    console.log("  ", JSON.stringify(r2), JSON.stringify(r3));
  }
  console.log("오류", errs.length, [...new Set(errs)].slice(0, 6).join("\n")); await b.close();
})();
