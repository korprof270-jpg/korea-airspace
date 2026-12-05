// 모델 갤러리: 플레이어 드론·적 드론/전투기·지상 유닛·함선·아이템·깃발을 한 줄로 세워 찍고, 모델별 삼각형·그리기 호출을 잰다
//  사용: node tools/dev/model-gallery.cjs <before|after|...> [--tier=high|med|low] [그룹 ...]   (dev 서버 http://localhost:8765)
//   그룹: player air ground ships items flags close perf   (생략하면 전부)
//   결과: tools/dev/shots/model-<꼬리표>.png (전체 모음 시트) + model-<그룹>-<꼬리표>.png (그룹별) + model-close-*-<꼬리표>.png (근접)
//         마지막에 PERF 표(모델 한 개를 따로 그린 삼각형·그리기 호출) → tools/dev/shots/model-perf-<꼬리표>.json
const { chromium } = require("playwright");
const fs = require("fs");
const args = process.argv.slice(2);
const TAG = args.find((a) => !a.startsWith("--") && /^(before|after)/.test(a)) || "after";
const TIER = (args.find((a) => a.startsWith("--tier=")) || "--tier=high").slice(7);
const GROUPS = args.filter((a) => !a.startsWith("--") && a !== TAG);
const want = (k) => !GROUPS.length || GROUPS.includes(k);
const GMAP = process.env.GMAP || "airbase", GOP = +(process.env.GOP || 1);
const OUT = __dirname + "/shots";
const W = 1280, H = 640;

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  const page = await b.newPage({ viewport: { width: W, height: H } });
  const errs = []; page.on("crash", () => console.log("PAGE CRASH")); page.on("close", () => console.log("PAGE CLOSED"));
  page.on("pageerror", (e) => errs.push("PAGEERROR " + e.message + " " + (e.stack || "").split("\n").slice(1, 3).join(" ")));
  page.on("console", (m) => { if (m.type() === "error") errs.push("CONSOLE " + m.text()); });
  await page.addInitScript(() => { try { localStorage.setItem("fpv-tutorial-v1", JSON.stringify({ done: { welcome: 1, main: 1, story: 1, hangar: 1, flight: 1 } })); } catch (_) {} });
  await page.goto("http://localhost:8765/index.html");
  await page.waitForFunction(() => !!window.__game, null, { timeout: 30000 });

  // 세션 하나를 만들어 무대로 쓴다 (faction: undefined=휴마 연합 · eia=에이아 기계 · ail=에일 외계)
  const stage = (faction) => page.evaluate(async ([faction, tier, GMAP, GOP]) => {
    try { const MT = await import("/js/modeltier.js"); MT.setModelTier(tier); } catch (_) {}
    const g = window.__game; g.ui.hide(); g.frame = () => {};
    if (g.session) { g.session.dispose(); g.session = null; }
    const { Session } = await import("/js/session.js");
    const cfg = { mode: "strike", map: GMAP, op: GOP, difficulty: "normal" }; if (faction) cfg.faction = faction;
    const s = (g.session = new Session(g, cfg)); g.state = "play";
    for (let i = 0; i < 120; i++) s.update(1 / 60);
    const m = s.mode, c = m.combat;
    m.me.invulnerable = true; m.phase = "rest"; m.restAge = -1e9;
    for (const a of [...c.actors]) if (a.kind === "bot" || a.kind === "turret") { a.alive = false; if (a.model) a.model.visible = false; }
    for (const u of c.units.list) if (u.group) u.group.visible = false;
    for (const id of ["hud", "bossLine", "combatHud", "chud"]) { const e = document.getElementById(id); if (e) e.style.visibility = "hidden"; }
    const C = m.home.clone().addScaledVector(m.axis, 60); C.y = s.world.h(C.x, C.z);
    const THREE = await import("/vendor/three.module.min.js");
    const G = (window.__gal = { s, m, c, C, THREE, objs: [] });
    G.step = (n) => { for (let i = 0; i < n; i++) { s.player.body.pos.set(C.x, C.y + 600, C.z); s.update(1 / 60); } };
    // 모델 줄 세우기 결과를 한 화면에: objs 의 합친 상자에 맞춰 카메라를 놓는다
    G.shoot = (az, el, k = 1.0, fov = 36, look = null) => {
      const bx = new THREE.Box3(); for (const o of G.objs) bx.union(new THREE.Box3().setFromObject(o));
      const ctr = look ? new THREE.Vector3(...look) : bx.getCenter(new THREE.Vector3()), sz = bx.getSize(new THREE.Vector3());
      const wid = Math.max(sz.x, sz.z * 0.6, sz.y * 1.6), asp = innerWidth / innerHeight;
      const d = (Math.max(wid / asp, sz.y * 1.1) / 2 / Math.tan((fov * Math.PI) / 360)) * k + sz.z * 0.5;
      s.camera.position.set(ctr.x + Math.sin(az) * Math.cos(el) * d, ctr.y + Math.sin(el) * d, ctr.z + Math.cos(az) * Math.cos(el) * d);
      s.camera.lookAt(ctr); s.camera.fov = fov; s.camera.updateProjectionMatrix(); s.camera.updateMatrixWorld();
      if (s.world.follow) s.world.follow(s.camera, ctr);
      s.render(); s.render();
    };
    G.clear = () => { for (const o of G.objs) o.visible = false; G.objs = []; };
    return { C: C.toArray(), tier };
  }, [faction, TIER, GMAP, GOP]);

  const snap = async (name) => page.screenshot({ path: `${OUT}/model-${name}-${TAG}.png` });
  const lineup = async (name, builder, cam = [0.5, 0.2, 1.0, 36]) => {
    const r = await page.evaluate(async ([src, cam]) => {
      const G = window.__gal; G.clear();
      const fn = new Function("G", "return (async () => {" + src + "})()");
      const info = await fn(G);
      G.shoot(...cam);
      return info || null;
    }, [builder, cam]);
    await snap(name);
    return r;
  };

  // ───────── 플레이어 드론 ─────────
  if (want("player") || want("close")) {
    await stage();
    if (want("player")) {
      for (const [nm, FR] of [["player-a", ["x", "stretch", "deadcat", "whoop"]], ["player-b", ["hexa", "tri", "hrace", "cinewhoop"]], ["player-c", ["lr7", "wedge", "micro", "octo"]], ["player-d", ["raptor", "viper", "cross", "phantom"]]]) {
        await lineup(nm, `
          const DM = await import("/js/dronemodel.js"), CF = await import("/js/config.js"), GP = await import("/js/garage.js");
          const FR = ${JSON.stringify(FR)}, sc = 5, sp = 1.5, CAN = ["pod", "racer", "battery", "cine"];
          FR.forEach((fr, i) => {
            const look = { ...CF.settings.drone, frame: fr, canopy: CAN[i % 4], skin: i % 5 === 1 ? "hazard" : i % 5 === 3 ? "camo" : "solid" };
            const d = DM.buildDrone(look, sc, { parts: GP.partLook() });
            d.position.set(G.C.x + (i - (FR.length - 1) / 2) * sp, G.C.y + 250, G.C.z); d.rotation.y = 0.5; G.s.world.scene.add(d); d.userData.tick(0.016, 0, 0); G.objs.push(d);
          });
        `, [0.12, 0.2, 0.85, 34]);
      }
    }
    if (want("close")) {
      for (const [nm, look, cam] of [
        ["drone-x", { frame: "x", canopy: "battery" }, [0.55, 0.42, 1.0]],
        ["drone-x-fpv", { frame: "x", canopy: "racer", skin: "carbon" }, [-0.5, 0.2, 1.0]],
        ["drone-raptor", { frame: "raptor", canopy: "pod" }, [0.6, 0.3, 1.0]],
      ]) {
        await lineup("close-" + nm, `
          const DM = await import("/js/dronemodel.js"), CF = await import("/js/config.js"), GP = await import("/js/garage.js");
          const d = DM.buildDrone({ ...CF.settings.drone, ...${JSON.stringify(look)} }, 6, { parts: GP.partLook() });
          d.position.set(G.C.x, G.C.y + 250, G.C.z); G.s.world.scene.add(d); d.userData.tick(0.016, 0, 0); G.objs.push(d);
        `, [cam[0], cam[1], 0.62, 30]);
      }
      // 프로펠러 · 카메라 근접 (가까운 곳)
      await lineup("close-prop-cam", `
        const DM = await import("/js/dronemodel.js"), CF = await import("/js/config.js");
        const d = DM.buildDrone({ ...CF.settings.drone, frame: "x", canopy: "racer" }, 10, {});
        d.position.set(G.C.x, G.C.y + 250, G.C.z); G.s.world.scene.add(d); d.userData.tick(0.016, 0.7, 0); G.objs.push(d);
      `, [0.45, 0.28, 0.5, 30, null]);
    }
  }

  // ───────── 적 드론·전투기 · 아군 윙맨 (진영별) ─────────
  const airKinds = ["grunt", "ace", "kamikaze", "gunship", "jet", "shield", "sniper", "carrier"];
  const FACT = [[undefined, "earth"], ["eia", "machine"], ["ail", "ail"]];
  if (want("air") || want("ground") || want("ships") || want("close")) {
    for (const [fac, fname] of FACT) {
      await stage(fac);
      if (want("air")) {
        await lineup("air-" + fname, `
          const kinds = ${JSON.stringify(airKinds)}, C = G.C;
          kinds.forEach((k, i) => {
            const p = C.clone(); p.x += (i - (kinds.length - 1) / 2) * 8.5; p.y += 250;
            const a = G.c.spawnBot({ kind: k, team: 1, pos: p, rank: 5 }); a.ai.cool = 1e9; a.vel.set(0, 0, 0); a.model.rotation.y = 0; a.model.quaternion.identity(); a.model.visible = true; a.model.userData.tick && a.model.userData.tick(0.016, 0.4, 0);
            a.model.rotateY(0.5); G.objs.push(a.model);
          });
          ${fac ? "" : `const wp = G.c.spawnBot({ kind: "ace", team: 0, pos: C.clone().add({ x: 0, y: 250, z: 0 }), rank: 0 }); wp.ai.cool = 1e9; wp.model.position.set(C.x - 4, C.y + 250, C.z - 6); wp.model.quaternion.identity(); wp.model.rotateY(0.5); wp.model.userData.tick && wp.model.userData.tick(0.016, 0.4, 0); G.objs.push(wp.model);`}
        `, [0.18, 0.24, 1.0, 34]);
      }
      if (want("ground")) {
        await lineup("ground-" + fname, `
          const kinds = ["tank", "lighttank", "heavytank", "missiletank", "aa", "sniperbot", "shieldbot", "mortarbot"], C = G.C;
          kinds.forEach((k, i) => {
            const p = C.clone(); p.x += (i - (kinds.length - 1) / 2) * 15; p.y = G.s.world.h(p.x, p.z);
            const a = G.c.units.spawn(k, { pos: p, near: true, home: p.clone(), rank: 6 }); const u = a.unit; u.group.visible = true;
            G.objs.push(u.group); G.us = (G.us || []).concat(u);
          });
          G.step(2);
          G.us.forEach((u, i) => { const p = C.clone(); p.x += (i - (G.us.length - 1) / 2) * 15; p.y = G.s.world.h(p.x, p.z); u.group.position.copy(p); u.group.rotation.y = 0.55; u.yaw = 0.55; u.group.visible = true; });
        `, [0.2, 0.3, 1.0, 36]);
        await lineup("mech-" + fname, `
          const C = G.C, kinds = ["mech", "titan"];
          kinds.forEach((k, i) => {
            const p = C.clone(); p.x += (i ? 38 : -22); p.y = G.s.world.h(p.x, p.z);
            const a = G.c.units.spawn(k, { pos: p, near: true, home: p.clone(), rank: 6 }); const u = a.unit; u.group.visible = true; G.objs.push(u.group); (G.us = G.us || []).push(u);
          });
          G.step(2);
          G.us.slice(-2).forEach((u, i) => { u.group.rotation.y = 0.5; u.yaw = 0.5; });
        `, [0.2, 0.22, 0.95, 38]);
      }
      if (want("ships")) {
        await lineup("ships-" + fname, `
          const C = G.C, kinds = ["frigate", "destroyer", "cruiser", "carrier"];
          const xs = [-95, -45, 25, 135];
          kinds.forEach((k, i) => {
            const p = C.clone(); p.x += xs[i]; p.y = C.y + 70;
            const a = G.c.units.spawn(k, { pos: p, near: true, home: p.clone(), rank: 6 }); const u = a.unit; u.group.visible = true;
            u.home.y = C.y + 70; u.alt = u.altWant = C.y + 70; u.altT = 1e9; u.ang = 0; u.R = 0.01; G.objs.push(u.group); (G.us = G.us || []).push(u);
          });
          G.step(2);
          G.us.forEach((u, i) => { const p = C.clone(); p.x += xs[i]; p.y = C.y + 70; u.group.position.copy(p); u.group.rotation.y = 0.5; });
        `, [0.25, 0.2, 1.0, 40]);
      }
      if (want("close") && fac === undefined) {
        for (const [k, ra] of [["tank", [0.7, 0.3, 0.7]], ["aa", [0.6, 0.25, 0.8]]]) {
          await lineup("close-" + k, `
            const C = G.C, p = C.clone();
            const a = G.c.units.spawn("${k}", { pos: p, near: true, home: p.clone(), rank: 6 }); const u = a.unit; u.group.visible = true; G.objs.push(u.group);
            G.step(2); u.group.position.copy(p); u.group.rotation.y = 0; u.yaw = 0;
          `, [ra[0], ra[1], ra[2], 36]);
        }
        await lineup("close-jet", `
          const a = G.c.spawnBot({ kind: "jet", team: 1, pos: G.C.clone().add({ x: 0, y: 250, z: 0 }), rank: 5 }); a.ai.cool = 1e9; a.model.quaternion.identity(); a.model.rotateY(0.6); G.objs.push(a.model);
        `, [0.6, 0.28, 0.75, 34]);
        await lineup("close-grunt", `
          const a = G.c.spawnBot({ kind: "grunt", team: 1, pos: G.C.clone().add({ x: 0, y: 250, z: 0 }), rank: 5 }); a.ai.cool = 1e9; a.model.quaternion.identity(); a.model.rotateY(0.6); G.objs.push(a.model);
        `, [0.6, 0.28, 0.75, 34]);
      }
    }
  }

  // ───────── 아이템 · 깃발 ─────────
  if (want("items") || want("flags")) {
    await stage();
    if (want("items")) {
      await lineup("items", `
        const IM = await import("/js/itemmodels.js"), CF = await import("/js/config.js");
        const L = [["repair", 0x35ff7a], ["missiles", 0xff8a1f], ["shield", 0x5fd8ff], ["boost", 0xffd21f], ["overcharge", 0xff5ad6], ["emp", 0xb44cff]];
        L.forEach(([t, c], i) => { const m = IM.makeItemModel(t, c); m.position.set(G.C.x + (i - 2.5) * 3.2, G.C.y + 250, G.C.z); m.rotation.y = 0.5; m.scale.setScalar(1.3); G.s.world.scene.add(m); G.objs.push(m); });
      `, [0.15, 0.18, 1.0, 34]);
    }
    if (want("flags")) {
      await lineup("flags", `
        const FM = await import("/js/flagmodel.js");
        const L = [{ base: true, beam: false }, { color: 0xff2d3d, base: false, scale: 1.4 }, { color: 0x2f8cff, base: false, scale: 1.4 }, { color: 0xb44cff, base: true, scale: 1.0 }];
        L.forEach((o, i) => { const f = FM.buildFlag(o); f.group.position.set(G.C.x + (i - 1.5) * 7, G.C.y, G.C.z); G.s.world.scene.add(f.group); f.tick(0.5, 0.5, 0.2); G.objs.push(f.group); });
      `, [0.2, 0.18, 0.9, 40]);
    }
  }

  // ───────── 모델별 비용 (한 개를 따로 그린다) ─────────
  if (want("perf")) {
    const out = {};
    for (const [fac, fname] of FACT) {
      await stage(fac);
      const r = await page.evaluate(async (fac) => {
        const G = window.__gal, { THREE, c, s, C } = G, R = window.__game.renderer, info = R.info, res = {};
        const DM = await import("/js/dronemodel.js"), CF = await import("/js/config.js"), GP = await import("/js/garage.js"), MM = await import("/js/mergemodel.js"), IM = await import("/js/itemmodels.js");
        const cam = new THREE.PerspectiveCamera(40, 16 / 9, 0.01, 4000);
        const meas = (obj, big = 1) => {
          const par = obj.parent, sc = new THREE.Scene(); sc.add(new THREE.HemisphereLight(0xffffff, 0x333333, 1));
          const bx = new THREE.Box3().setFromObject(obj), ctr = bx.getCenter(new THREE.Vector3()), d = bx.getSize(new THREE.Vector3()).length() * 1.6 + 0.1;
          cam.position.set(ctr.x + d * 0.6, ctr.y + d * 0.3, ctr.z + d * 0.7); cam.lookAt(ctr); cam.far = d * 10; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
          sc.add(obj); info.autoReset = false; R.render(sc, cam); info.reset(); R.render(sc, cam);
          const o = { calls: info.render.calls, tris: info.render.triangles }; info.autoReset = true;
          sc.remove(obj); if (par) par.add(obj); return o;
        };
        if (!fac) {
          for (const fr of ["x", "hexa", "whoop", "raptor"]) res["player:" + fr] = meas(DM.buildDrone({ ...CF.settings.drone, frame: fr, canopy: "battery" }, 1, { parts: GP.partLook() }));
          res["player:x-noparts"] = meas(DM.buildDrone({ ...CF.settings.drone, frame: "x", canopy: "racer" }, 1, {}));
          for (const t of ["repair", "missiles", "shield", "boost", "overcharge", "emp"]) res["item:" + t] = meas(IM.makeItemModel(t, 0xffaa33));
          const FM = await import("/js/flagmodel.js"); res["flag"] = meas(FM.buildFlag({ base: true, beam: true }).group); res["flag-banner"] = meas(FM.buildFlag({ base: false, scale: 1.7 }).group);
        }
        for (const k of ["grunt", "ace", "kamikaze", "gunship", "jet", "shield", "sniper", "carrier", "boss"]) {
          const a = c.spawnBot({ kind: k, team: 1, pos: C.clone().add({ x: 0, y: 8, z: 0 }), rank: 5 }); a.model.visible = true; res["air:" + k] = meas(a.model);
        }
        if (!fac) { const a = c.spawnBot({ kind: "ace", team: 0, pos: C.clone().add({ x: 0, y: 8, z: 0 }), rank: 0 }); res["air:wingman-ace"] = meas(a.model); }
        for (const k of ["tank", "lighttank", "heavytank", "missiletank", "aa", "sniperbot", "shieldbot", "mortarbot", "mech", "titan", "frigate", "destroyer", "cruiser", "carrier", "flagship"]) {
          const p = C.clone(); p.y = s.world.h(p.x, p.z);
          const a = c.units.spawn(k, { pos: p, near: true, home: p.clone(), rank: 6 }); const u = a.unit; u.group.visible = true; res["unit:" + k] = meas(u.group);
        }
        return res;
      }, fac);
      for (const k in r) out[(fac || "earth") + "/" + k] = r[k];
    }
    fs.writeFileSync(`${OUT}/model-perf-${TAG}.json`, JSON.stringify({ tier: TIER, perf: out }, null, 1));
    console.log("PERF " + TAG + " tier=" + TIER);
    for (const k in out) console.log(k.padEnd(28), String(out[k].tris).padStart(8), "tris", String(out[k].calls).padStart(4), "calls");
  }
  console.log(errs.slice(0, 12).join("\n") || "no page errors");
  await b.close();
})();
