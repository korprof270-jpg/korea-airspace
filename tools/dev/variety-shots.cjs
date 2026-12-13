// 외형 비교 사진: 보스 원형(지상 · 공중/함선) · 거대 기체(거대로봇·초거대로봇·공성 로봇) · 함급(전투함~기함) · 전차/대공 변형을 종류별로 나란히 찍는다
//  사용: node tools/dev/variety-shots.cjs [꼬리표]   (dev 서버 PORT 환경 변수, 기본 8765)
//  사진: tools/dev/shots/variety-<그룹>-<꼬리표>.png  (그룹: boss-ground-a/b boss-air boss-ship giants ships tanks bots)
const { chromium } = require("playwright");
const fs = require("fs");
const TAG = process.argv[2] || "after";
const OUT = __dirname + "/shots", PORT = process.env.PORT || 8765;
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  const page = await b.newPage({ viewport: { width: 1600, height: 640 } });
  const errs = []; page.on("pageerror", (e) => errs.push("PAGEERROR " + e.message)); page.on("console", (m) => { if (m.type() === "error" && !/404/.test(m.text())) errs.push("CONSOLE " + m.text()); });
  await page.goto(`http://localhost:${PORT}/index.html`);
  await page.waitForFunction(() => !!window.__game, null, { timeout: 30000 });
  await page.evaluate(async (MAP) => {
    const g = window.__game; g.ui.hide(); g.frame = () => {};
    if (g.session) { try { g.session.dispose(); } catch (_) {} g.session = null; }
    const { Session } = await import("/js/session.js");
    const s = (g.session = new Session(g, { mode: "strike", map: MAP, op: 1, difficulty: "normal" })); g.state = "play";
    for (let i = 0; i < 120; i++) s.update(1 / 60);
    const m = s.mode, c = m.combat; m.me.invulnerable = true; m.phase = "rest"; m.restAge = -1e9;
    for (const a of [...c.actors]) if (a.kind === "bot" || a.kind === "turret") { a.alive = false; if (a.model) a.model.visible = false; }
    for (const u of c.units.list) if (u.group) u.group.visible = false;
    for (const id of ["hud", "bossLine", "combatHud", "chud"]) { const e = document.getElementById(id); if (e) e.style.visibility = "hidden"; }
    const C = m.home.clone().addScaledVector(m.axis, -70); C.y = s.world.h(C.x, C.z);
    const THREE = await import("/vendor/three.module.min.js");
    const G = (window.__gal = { s, m, c, C, THREE, objs: [] });
    G.step = (n) => { for (let i = 0; i < n; i++) { s.player.body.pos.set(C.x, C.y + 600, C.z); s.update(1 / 60); } };
    G.shoot = (az, el, k = 1.0, fov = 34) => {
      const bx = new THREE.Box3(); for (const o of G.objs) bx.union(new THREE.Box3().setFromObject(o));
      const ctr = bx.getCenter(new THREE.Vector3()), sz = bx.getSize(new THREE.Vector3()), asp = innerWidth / innerHeight;
      const wid = Math.max(sz.x, sz.y * 1.6), d = (Math.max(wid / asp, sz.y * 1.15) / 2 / Math.tan((fov * Math.PI) / 360)) * k + sz.z * 0.4;
      s.camera.position.set(ctr.x + Math.sin(az) * Math.cos(el) * d, ctr.y + Math.sin(el) * d, ctr.z + Math.cos(az) * Math.cos(el) * d);
      s.camera.lookAt(ctr); s.camera.fov = fov; s.camera.updateProjectionMatrix(); s.camera.updateMatrixWorld();
      if (s.world.follow) s.world.follow(s.camera, ctr);
      s.render(); s.render();
    };
    G.row = (list, { ang = 2.6, gap = 0.12, y = C.y, ground = false } = {}) => {
      const sizes = list.map((o) => { o.rotation.set(0, ang, 0); o.updateMatrixWorld(true); const bb = new THREE.Box3().setFromObject(o); return { bb, w: Math.max(bb.getSize(new THREE.Vector3()).x, 0.01) }; });
      const total = sizes.reduce((a, q) => a + q.w * (1 + gap), 0); let cur = C.x - total / 2;
      list.forEach((o, i) => { const { bb, w } = sizes[i], ctr = bb.getCenter(new THREE.Vector3()), off = ctr.sub(o.position); o.position.set(cur + w / 2 - off.x, ground ? y - (bb.min.y - o.position.y) : y - off.y, C.z - off.z); o.updateMatrixWorld(true); cur += w * (1 + gap); });
    };
    G.pad = (hw, hd) => {
      let top = -1e9; for (let i = 0; i <= 12; i++) for (let j = 0; j <= 8; j++) top = Math.max(top, s.world.h(C.x - hw + (2 * hw * i) / 12, C.z - hd + (2 * hd * j) / 8));
      const pm = new THREE.Mesh(new THREE.BoxGeometry(hw * 2, 0.6, hd * 2), new THREE.MeshLambertMaterial({ color: 0x9aa0a8 }));
      pm.position.set(C.x, top - 0.15, C.z); s.world.scene.add(pm); (G.pads = G.pads || []).push(pm); return top + 0.15;
    };
    G.clear = () => { for (const o of G.objs.concat(G.pads || [])) { o.visible = false; if (o.removeFromParent) o.removeFromParent(); } G.objs = []; G.pads = []; G.us = []; };
  }, process.env.VMAP || "airbase");
  const run = async (name, src, cam) => {
    await page.evaluate(async ([src, cam]) => { const G = window.__gal; G.clear(); await new Function("G", "return (async () => {" + src + "})()")(G); G.shoot(...cam); }, [src, cam]);
    await page.screenshot({ path: `${OUT}/variety-${name}-${TAG}.png` });
  };
  const NORM = 24;
  const bossRow = (archs, cam) => `
    const D = await import("/js/modes/bossdefs.js"), BM = await import("/js/modes/bossmodels.js"), MT = await import("/js/modeltier.js");
    const th = D.THEMES.empire.skin, L = [];
    for (const arch of ${JSON.stringify(archs)}) {
      const def = Object.values(D.DEFS).find((d) => d.arch === arch && !d.indoor) || Object.values(D.DEFS).find((d) => d.arch === arch);
      const M = BM.buildBossModel(arch, def.arch === "strider" || true ? th : th, "gold", def.s, "high");
      G.s.world.scene.add(M.root);
      { const bb = new G.THREE.Box3().setFromObject(M.root), h = bb.getSize(new G.THREE.Vector3()), k = ${NORM} / Math.max(h.y, h.x * 0.55, h.z * 0.55); M.root.scale.multiplyScalar(k); }   // 키를 맞춰 실루엣만 비교한다
      L.push(M.root); G.objs.push(M.root);
    }
    const y = G.pad(120, 50); G.row(L, { ang: 2.6, gap: 0.1, y, ground: ${cam}, });`;
  await run("boss-ground-a", bossRow(["strider", "walker", "tripod", "spider", "brawler", "knight"], true), [0.25, 0.2, 0.9, 34]);
  await run("boss-ground-b", bossRow(["sniper", "hound", "scorpion", "crawler", "borer", "serpent", "centipede"], true), [0.25, 0.2, 0.9, 34]);
  await run("boss-air", bossRow(["raptor", "heli", "tilt", "wing", "morph"], false), [0.25, 0.25, 0.9, 34]);
  await run("boss-ship", bossRow(["warden", "hive", "gyro", "blimp", "swarm"], false), [0.25, 0.25, 0.9, 34]);
  const unitRow = (kinds, ground, air) => `
    const C = G.C, L = [], y = ${ground ? "G.pad(160, 60)" : "C.y + 250"};
    for (const k of ${JSON.stringify(kinds)}) {
      const a = G.c.units.spawn(k, { pos: C.clone(), near: true, home: C.clone(), rank: 6 }); const u = a.unit; u.group.visible = true;
      ${air ? "u.home.y = C.y + 250; u.alt = u.altWant = C.y + 250; u.altT = 1e9; u.ang = 0; u.R = 0.01;" : ""}
      L.push(u.group); G.objs.push(u.group); G.us.push(u);
    }
    G.step(2); G.us.forEach((u) => { u.group.visible = true; });
    G.row(L, { ang: 2.6, gap: 0.12, y, ground: ${ground} });`;
  await run("giants", unitRow(["mech", "titan", "siege"], true, false), [0.25, 0.2, 1.0, 38]);
  await run("ships", unitRow(["frigate", "destroyer", "cruiser", "carrier", "flagship"], false, true), [0.25, 0.2, 1.1, 38]);
  await run("tanks", unitRow(["tank", "lighttank", "heavytank", "missiletank"], true, false), [0.25, 0.22, 1.0, 34]);
  await run("bots", unitRow(["aa", "sniperbot", "shieldbot", "mortarbot"], true, false), [0.25, 0.22, 1.0, 34]);
  console.log(errs.length ? "오류:\n" + [...new Set(errs)].slice(0, 8).join("\n") : "variety-shots ok");
  await b.close();
})();
