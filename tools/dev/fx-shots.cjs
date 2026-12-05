// 전투 효과 촬영 + 깜박임 점검 (효과 개선 전후 비교용)
//  사용: node tools/dev/fx-shots.cjs <before|after|...> [맵=city] [품질=high]   (dev 서버 http://localhost:8765)
//  결과: tools/dev/shots/fx-<장면>-<꼬리표>.png · 폭발 장면의 프레임별 평균 밝기(최대 변화) · 그리기 호출/파티클 수
const { chromium } = require("playwright");
const TAG = process.argv[2] || "after", MAP = process.argv[3] || "city", Q = process.argv[4] || "high";
const ONLY = (process.env.SCENES || "").split(",").filter(Boolean), on = (k) => !ONLY.length || ONLY.includes(k);   // SCENES=explosion,tracers,damaged,bosshit,worst
const OUT = __dirname + "/shots";
(async () => {
  require("fs").mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  const page = await b.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = []; page.on("pageerror", (e) => errs.push("PAGEERROR " + e.message + " " + (e.stack || "").split("\n").slice(1, 3).join(" ")));
  page.on("console", (m) => { if (m.type() === "error") errs.push("CONSOLE " + m.text()); });
  await page.goto("http://localhost:8765/index.html");
  await page.waitForFunction(() => !!window.__game, null, { timeout: 30000 });
  const start = () => page.evaluate(async ([map, q]) => {
    const g = window.__game; g.ui.hide(); g.frame = () => {};
    let sd = 12345; Math.random = () => ((sd = (sd * 1664525 + 1013904223) >>> 0) / 4294967296);   // 전후 비교가 되게 난수 고정
    if (g.session) { g.session.dispose(); g.session = null; }
    const cfgm = await import("/js/config.js"); cfgm.settings.quality = q; if (g.applyQuality) g.applyQuality(); else g.q = q;
    const { Session } = await import("/js/session.js");
    const s = (g.session = new Session(g, { mode: "strike", map, op: 3, difficulty: "normal" })); g.state = "play";
    if (s.applyQuality) s.applyQuality(q);
    for (let i = 0; i < 120; i++) s.update(1 / 60);
    for (let i = 0; i < 600 && s.mode.state !== "run"; i++) s.update(1 / 30);   // 카운트다운이 끝나야 전투(탄·미사일)가 돈다
    const m = s.mode, c = m.combat;
    m.me.invulnerable = true; m.phase = "rest"; m.restAge = -1e9;
    for (const id of ["hud", "bossLine"]) { const e = document.getElementById(id); if (e) e.style.visibility = "hidden"; }
    // 넓게 트인 자리: 본진 앞 여러 후보 가운데 주변이 가장 덜 막힌 곳
    let C = null, best = -1;
    for (let k = 20; k <= 160; k += 20) for (const sx of [-40, 0, 40]) {
      const p = m.home.clone().addScaledVector(m.axis, k); p.x += m.axis.z * sx; p.z -= m.axis.x * sx; p.y = s.world.h(p.x, p.z);
      let free = 0; for (let a = 0; a < 8; a++) for (const r of [8, 16, 26]) { const t = p.clone(); t.x += Math.cos(a * 0.785) * r; t.z += Math.sin(a * 0.785) * r; t.y += 3; if (!s.world.col.blocked(t, 1)) free++; }
      if (free > best) { best = free; C = p; }
    }
    const P = s.player.body.pos;
    const cvs = document.createElement("canvas"); cvs.width = 96; cvs.height = 54; const g2 = cvs.getContext("2d", { willReadFrequently: true });
    window.__fx = {
      s, m, c, C, hold: true,
      step(n) { for (let i = 0; i < n; i++) { if (this.hold) { P.set(C.x, C.y + 400, C.z); s.player.body.vel.set(0, 0, 0); } m.me.hp = m.me.maxHp; s.update(1 / 60); } },
      cam(pos, look, fov = 55) { s.debugCam = { pos, look, fov }; },
      render() { const d = s.debugCam; if (d) { s.camera.position.fromArray(d.pos); s.camera.lookAt(...d.look); s.camera.fov = d.fov; s.camera.updateProjectionMatrix(); s.camera.updateMatrixWorld(); } s.render(); },
      luma() { this.render(); g2.drawImage(g.renderer.domElement, 0, 0, 96, 54); const d = g2.getImageData(0, 0, 96, 54).data; let L = 0, mx = 0; for (let i = 0; i < d.length; i += 4) { const l = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]; L += l; if (l > 250) mx++; } return [L / (d.length / 4) / 255, mx / (d.length / 4)]; },
      calls() { const info = g.renderer.info; info.autoReset = false; this.render(); info.reset(); this.render(); const r = { calls: info.render.calls, tris: info.render.triangles, points: info.render.points }; info.autoReset = true; return r; },
      live() { const f = s.fx, o = {}; for (const k of ["glow", "smokeP", "trailP", "vol", "streak"]) if (f[k] && f[k].live !== undefined) o[k] = f[k].live; o.bolts = f._bi | 0; return o; },
      // 효과가 쓰는 그리기 호출 수: fx 가 가진 물체 가운데 지금 보이는 것
      fxCalls() { const f = s.fx, seen = new Set(); let n = 0; const add = (o) => { if (o && o.isObject3D && !seen.has(o)) { seen.add(o); if (o.visible) n++; } };
        for (const k in f) { const v = f[k]; add(v); if (v && v.points) add(v.points); if (v && v.mesh) add(v.mesh); if (Array.isArray(v)) for (const e of v) if (e && e.m) add(e.m); } return n; },
      clearEnemies() { for (const a of c.actors.slice()) if (a !== m.me && a.alive) { a.alive = false; if (a.model) a.model.visible = false; if (a.unit && a.unit.group) a.unit.group.visible = false; } },
    };
    window.__fx.clearEnemies();
    return { q: g.q, density: s.fx.density, C: C.toArray() };
  }, [MAP, Q]);
  const shot = async (name) => { await page.evaluate(() => { window.__fx.render(); window.__fx.render(); }); await page.screenshot({ path: `${OUT}/fx-${name}-${TAG}.png` }); };
  const ev = (f, a) => page.evaluate(f, a);

  if (on("explosion")) {
  // ── 1) 폭발: 지면 근처 격파 폭발. 프레임별 평균 밝기 기록
  console.log("start", JSON.stringify(await start()));
  const base = await ev(() => { const E = window.__fx, C = E.C; E.cam([C.x + 26, C.y + 7, C.z + 14], [C.x, C.y + 4, C.z], 55); E.step(20); return { l: E.luma(), d: E.calls() }; });
  const series = [];
  await ev(async () => { const E = window.__fx, THREE = await import("/vendor/three.module.min.js"); E.at = new THREE.Vector3(E.C.x, E.C.y + 2.5, E.C.z); E.c.fx.destroy(E.at, 1.4); E.c.fx.debrisBurst(E.at, 0x8a93a6, 14, 14, 0.4); if (E.c.fx.wreckBurst) E.c.fx.wreckBurst(E.at, 0x8a93a6, 5, 11, 0.7); });
  let peak = null;
  const marks = { 5: "explosion-t0", 20: "explosion", 75: "explosion-t1", 170: "explosion-t3" };
  for (let f = 0; f < 180;) {
    let to = f + 1; while (to < 180 && !marks[to - 1]) to++;      // 다음 촬영 프레임까지 한 번에
    const r = await ev((n) => { const E = window.__fx, o = []; for (let i = 0; i < n; i++) { E.step(1); o.push(E.luma()[0]); } return o; }, to - f);
    series.push(...r); f = to;
    if (marks[f - 1]) { await shot(marks[f - 1]); if (f - 1 === 20) peak = await ev(() => ({ d: window.__fx.calls(), live: window.__fx.live(), fxc: window.__fx.fxCalls() })); }
  }
  let mj = 0, mi = 0; for (let i = 1; i < series.length; i++) { const d = Math.abs(series[i] - series[i - 1]); if (d > mj) { mj = d; mi = i; } }
  let rev = 0; for (let i = 2; i < series.length; i++) { const a = series[i - 1] - series[i - 2], b2 = series[i] - series[i - 1]; if (a * b2 < 0 && Math.abs(a) > 0.012 && Math.abs(b2) > 0.012) rev++; }
  console.log(`[explosion] base luma ${base.l[0].toFixed(3)} · peak ${Math.max(...series).toFixed(3)} · max frame jump ${mj.toFixed(4)} @f${mi} (first jump ${Math.abs(series[0] - base.l[0]).toFixed(4)}) · reversals>1.2% ${rev}`);
  console.log(`  luma f0-11: ${series.slice(0, 12).map((v) => v.toFixed(3)).join(" ")}`);
  console.log(`  draw calls idle ${base.d.calls} → peak ${peak.d.calls} (tris ${base.d.tris} → ${peak.d.tris}) · FX 호출 ${peak.fxc} · live ${JSON.stringify(peak.live)}`);

  // ── 1b) 가까운 폭발 (10m): 화면을 하얗게 덮지 않는지
  {
    const r = await ev(async () => {
      const E = window.__fx, C = E.C; E.step(240);
      E.cam([C.x + 10, C.y + 4, C.z + 3], [C.x, C.y + 3, C.z], 60); E.step(2);
      const b0 = E.luma(), ser = [];
      E.c.fx.destroy(E.at, 2.2);
      let white = 0;
      for (let f = 0; f < 90; f++) { E.step(1); const l = E.luma(); ser.push(l[0]); white = Math.max(white, l[1]); }
      let mj = Math.abs(ser[0] - b0[0]); for (let i = 1; i < ser.length; i++) mj = Math.max(mj, Math.abs(ser[i] - ser[i - 1]));
      return { b0: b0[0], pk: Math.max(...ser), mj, white, first: ser.slice(0, 8).map((v) => +v.toFixed(3)) };
    });
    console.log(`[close blast 10m ×2.2] base ${r.b0.toFixed(3)} · peak ${r.pk.toFixed(3)} · max frame jump ${r.mj.toFixed(4)} · 포화(>250) 화면 비율 최대 ${(r.white * 100).toFixed(1)}% · ${r.first.join(" ")}`);
    await ev(() => { const E = window.__fx; E.c.fx.destroy(E.at, 2.2); E.step(14); });
    await shot("explosion-close");
  }

  }
  if (on("tracers")) {
  // ── 2) 예광탄 + 미사일 연기
  await start();
  await ev(async () => {
    const E = window.__fx, { c, m, C } = E, THREE = await import("/vendor/three.module.min.js"), V = THREE.Vector3;
    E.cam([C.x + 2, C.y + 9, C.z + 20], [C.x, C.y + 8.5, C.z], 60);
    const dirA = new V(1, 0.03, -0.12).normalize(), dirB = new V(-1, 0.02, -0.1).normalize();
    const foe = c.actors.find((a) => a.team !== 0 && a !== m.me) || m.me;
    for (let f = 0; f < 34; f++) {
      if (f % 4 === 0) { c.fireLaser(m.me, new V(C.x - 60, C.y + 8 + (f % 8) * 0.12, C.z + 2), dirA, 0, 0x4ad8ff); c.fireLaser(foe, new V(C.x + 60, C.y + 10.5, C.z - 3), dirB, 0, 0xff4a3a); }
      if (f === 2) c.fireMissile(m.me, new V(C.x - 34, C.y + 5.5, C.z - 2), new V(1, 0.05, 0).normalize(), null, 0, true);
      if (f === 8) c.fireMissile(m.me, new V(C.x - 34, C.y + 12.5, C.z - 6), new V(1, -0.02, 0.05).normalize(), null, 0, true);
      E.step(1);
    }
  });
  await shot("tracers");
  const trc = await ev(() => ({ d: window.__fx.calls(), live: window.__fx.live() }));
  console.log(`[tracers] draw calls ${trc.d.calls} · live ${JSON.stringify(trc.live)}`);
  // 총구 섬광 가까이
  await ev(async () => {
    const E = window.__fx, { c, m, C } = E, THREE = await import("/vendor/three.module.min.js"), V = THREE.Vector3;
    E.step(200);
    const o = new V(C.x, C.y + 6, C.z), d = new V(1, 0, 0);
    E.cam([C.x + 1.5, C.y + 6.6, C.z + 4], [C.x + 1.2, C.y + 6, C.z], 50);
    for (let f = 0; f < 3; f++) { c.fx.muzzle(o, d, 0xffb060, 1.2); E.step(1); }
  });
  await shot("muzzle");

  }
  if (on("damaged")) {
  // ── 3) 손상된 드론: 꼬리 연기·불
  await start();
  await ev(async () => {
    const E = window.__fx, { c, m, C, s } = E, THREE = await import("/vendor/three.module.min.js"), V = THREE.Vector3;
    const a = c.spawnBot({ kind: "grunt", team: 1, pos: new V(C.x - 20, C.y + 9, C.z), rank: 3 });
    a.ai.think = 1e9; a.hp = a.maxHp * 0.18; a.rearDmg = 1; a.invulnerable = true;
    E.bot = a;
    for (let f = 0; f < 110; f++) {
      a.pos.set(C.x - 20 + f * 0.33, C.y + 9 + Math.sin(f * 0.05) * 0.8, C.z); a.model.position.copy(a.pos); if (a.vel) a.vel.set(20, 0, 0);
      a.model.quaternion.setFromAxisAngle(new V(0, 1, 0), Math.PI / 2); a.ai.think = 1e9; a.ai.cool = 1e9; a.stunT = 1;
      E.cam([a.pos.x + 3.5, a.pos.y + 1.2, a.pos.z + 6.5], [a.pos.x - 2.5, a.pos.y + 0.2, a.pos.z], 50);
      E.step(1);
      a.pos.set(C.x - 20 + f * 0.33, C.y + 9 + Math.sin(f * 0.05) * 0.8, C.z); a.model.position.copy(a.pos);
    }
  });
  await shot("damaged");
  // 격추: 몸통이 연기를 끌며 떨어져 땅에 처박힌다
  await ev(() => { const E = window.__fx, a = E.bot, C = E.C; a.invulnerable = false; a.vel && a.vel.set(14, 2, 0); E.c.kill(a, E.m.me); E.cam([a.pos.x + 12, C.y + 6, a.pos.z + 26], [a.pos.x + 6, C.y + 5, a.pos.z], 55); E.step(34); });
  await shot("crash");
  await ev(() => window.__fx.step(70));
  await shot("crash-t1");

  }
  if (on("bosshit")) {
  // ── 4) 보스(거대 유닛) 피격: 레이저·미사일 명중
  await start();
  await ev(async () => {
    const E = window.__fx, { c, m, C, s } = E, THREE = await import("/vendor/three.module.min.js"), V = THREE.Vector3;
    const a = c.units.spawn("mech", { pos: C.clone(), near: true, home: C.clone(), rank: 6 });
    a.invulnerable = false; a.maxHp = a.hp = 1e7;
    E.step(3);
    const bx = new THREE.Box3().setFromObject(a.unit.group), ctr = bx.getCenter(new V()), sz = bx.getSize(new V());
    const from = new V(ctr.x + 46, ctr.y + 6, ctr.z + 30), d = ctr.clone().sub(from).normalize();
    E.cam([ctr.x + 17, ctr.y + sz.y * 0.25, ctr.z + 24], [ctr.x, ctr.y + sz.y * 0.05, ctr.z], 50);
    for (let f = 0; f < 60; f++) {
      if (f % 3 === 0) { const o = from.clone(); o.y += (f % 9) * 0.25 - 1; o.x += (f % 6) * 0.2; c.fireLaser(m.me, o, ctr.clone().add(new V(0, (f % 9) * 0.3 - 1.2, (f % 5) * 0.3 - 0.6)).sub(o).normalize(), 6, 0x4ad8ff); }
      if (f === 4 || f === 16) c.fireMissile(m.me, from.clone().add(new V(0, 2, 0)), d, a, 40, true);
      E.step(1);
    }
  });
  await shot("bosshit");
  const bh = await ev(() => ({ d: window.__fx.calls(), live: window.__fx.live() }));
  console.log(`[bosshit] draw calls ${bh.d.calls} · live ${JSON.stringify(bh.live)}`);

  }
  if (on("worst")) {
  // ── 5) 최악의 경우: 폭발 6개 동시 + 탄 60발 — 그리기 호출·파티클 수·fx.update 시간
  await start();
  const worst = await ev(async () => {
    const E = window.__fx, { c, m, C, s } = E, THREE = await import("/vendor/three.module.min.js"), V = THREE.Vector3;
    E.cam([C.x + 40, C.y + 16, C.z + 40], [C.x, C.y + 6, C.z], 60);
    const idle = E.calls();
    for (let i = 0; i < 6; i++) { const p = new V(C.x + (i % 3) * 12 - 12, C.y + 3 + (i > 2 ? 9 : 0), C.z + (i > 2 ? -8 : 4)); c.fx.destroy(p, 1 + (i % 3) * 0.4); c.fx.debrisBurst(p, 0x8a93a6, 12, 12, 0.4); c.fx.wreckBurst(p, 0x8a93a6, 4, 10, 0.6); }
    let mx = {}, t = 0, n = 0, pk = idle, fxc = 0;
    for (let f = 0; f < 120; f++) {
      if (f < 60) c.fireLaser(m.me, new V(C.x - 30, C.y + 8 + (f % 10), C.z + (f % 7)), new V(1, 0, 0), 0, 0x4ad8ff);
      E.step(1);
      const t0 = performance.now(); for (let k = 0; k < 20; k++) s.fx.update(0, s.camera, 720); t += (performance.now() - t0) / 20; n++;
      const l = E.live(); for (const k in l) mx[k] = Math.max(mx[k] || 0, l[k]);
      if (f === 25) pk = E.calls();
      fxc = Math.max(fxc, E.fxCalls());
    }
    return { idle, pk, mx, fxc, upd: +(t / n).toFixed(3) };
  });
  console.log(`[worst] draw calls idle ${worst.idle.calls} → ${worst.pk.calls} (FX ${worst.pk.calls - worst.idle.calls}) · tris +${worst.pk.tris - worst.idle.tris} · FX 물체 그리기 호출 최대 ${worst.fxc} · max live ${JSON.stringify(worst.mx)} · fx.update ${worst.upd} ms`);
  await shot("worst");
  }
  console.log(errs.length ? "ERRORS:\n" + errs.slice(0, 12).join("\n") : "페이지 오류 없음");
  await b.close();
})();
