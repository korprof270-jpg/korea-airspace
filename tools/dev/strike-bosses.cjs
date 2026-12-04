// 돌파 작전 테마 보스 검사: 보스마다 그 진영 맵에서 소환 → 패턴을 하나씩 → 2·3단계(형태 변화·약점) → 격파
//  사용: node tools/dev/strike-bosses.cjs [출력 폴더] [보스 정의 ...]   (dev 서버 http://localhost:8765)
const { chromium } = require("playwright");
const OUT = process.argv[2] || "/tmp/boss-shots";
const ONLY = process.argv.slice(3);
// [정의, 차체 열쇠, 스테이지 보스?, 맵]
const CASES = [
  ["m_stalker", "sniperK", false, "snow"], ["m_hound", "msltank", false, "factory"], ["m_bastion", "destK", false, "ailsea"],
  ["m_skiff", "gunMid", false, "airbase"], ["m_wisp", "gunMid", false, "vault"],
  ["b_colossus", "giant", true, "island"], ["b_forge", "turtle", true, "foundry"], ["b_halo", "cruiser", true, "empire"],
  ["b_manta", "gunK", true, "ailsky"], ["b_hive", "carrier", true, "ailwood"],
  [null, "titan", true, "moon"],   // 최종 보스(원래 모습 + 테마 장갑·핵심·대사)
].filter((c) => !ONLY.length || ONLY.includes(c[0] || "final"));
(async () => {
  require("fs").mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  const page = await b.newPage({ viewport: { width: 960, height: 540 } });
  const errs = []; page.on("pageerror", (e) => errs.push("PAGEERROR " + e.message + " " + (e.stack || "").split("\n").slice(1, 3).join(" ")));
  page.on("console", (m) => { if (m.type() === "error") errs.push("CONSOLE " + m.text()); });
  await page.goto("http://localhost:8765/index.html");
  await page.waitForFunction(() => !!window.__game, null, { timeout: 30000 });
  const shot = async (name) => { await page.evaluate(() => window.__bt.render()); await page.screenshot({ path: `${OUT}/${name}.png` }); };
  const report = [];
  for (const [def, key, stage, map] of CASES) {
    const tag = def || "final_" + key;
    const r0 = await page.evaluate(async ([def, key, stage, map]) => {
      const g = window.__game; g.ui.hide(); g.frame = () => {};
      if (g.session) { g.session.dispose(); g.session = null; }
      const { Session } = await import("/js/session.js");
      const s = (g.session = new Session(g, { mode: "strike", map, op: key === "titan" ? 2 : 3, difficulty: "normal" })); g.state = "play";
      for (let i = 0; i < 300; i++) s.update(1 / 60);
      const m = s.mode, c = m.combat, me = m.me;
      me.invulnerable = true;
      const C = m.home.clone().addScaledVector(m.axis, 90); C.y = s.world.h(C.x, C.z);
      m.target = C.clone(); if (m.si < 0) m.si = 0; m.st = m.st || { name: "검사 구역" }; m.phase = "rest"; m.restAge = -1e9;   // 구역 진입으로 시작하지 않게
      if (def) m._bossForce = def;
      const out = m._spawnBoss(key, stage, !def, C);
      m.cut = null; s.player.frozen = false; s.debugCam = null;
      const a = out[0], br = m.brains.find((x) => x.a === a);
      // 플레이어를 보스 앞 공중에 (패턴이 겨냥하도록)
      const P = s.player.body.pos; P.copy(a.pos).addScaledVector(m.axis, -45); P.y = Math.max(a.pos.y, s.world.h(P.x, P.z) + 8);
      const cam = (k = 1, up = 0.5) => { const p = a.pos, d = (a.radius || 6) * 4.2 * k; s.debugCam = { pos: [p.x + d * 0.8, p.y + d * up, p.z + d * 0.75], look: [p.x, p.y, p.z], fov: 60 }; };
      const step = (sec) => { for (let i = 0; i < Math.round(sec * 60); i++) { P.copy(a.pos).addScaledVector(m.axis, -45); P.y = Math.max(a.pos.y + 2, s.world.h(P.x, P.z) + 8); s.update(1 / 60); } };
      window.__bt = { s, m, c, a, br, cam, step, render: () => { const d = s.debugCam; if (d) { s.camera.position.fromArray(d.pos); s.camera.lookAt(...d.look); s.camera.fov = d.fov; s.camera.updateProjectionMatrix(); s.camera.updateMatrixWorld(); } s.render(); } };
      step(1); cam();
      return { name: a.name, themed: !!br.T, def: br.T && br.T.key, sets: br.sets, hp: Math.round(a.maxHp), r: a.radius };
    }, [def, key, stage, map]);
    report.push(`== ${tag} @${map}: ${r0.name} themed=${r0.themed} hp=${r0.hp} r=${r0.r.toFixed(1)}\n   p1 ${r0.sets[0].join(",")}\n   p2 ${r0.sets[1].join(",")}\n   p3 ${r0.sets[2].join(",")}`);
    await shot(`${tag}_p1`);
    const all = [...new Set(r0.sets.flat())];
    for (const k of all) {
      const r = await page.evaluate((k) => {
        const { br, step, cam, a } = window.__bt;
        br.a.invulnerable = false; br.shieldDone = true;
        if (br.act) br._endAct();
        br._start(k); br.patT = 99;
        step(k === "dive" || k === "blink" ? 1.4 : 1.0); cam(1.6, 0.7);
        return { act: br.act ? br.act.k : null, alive: a.alive };
      }, k);
      await shot(`${tag}_pat_${k}`);
      await page.evaluate(() => { const { br, step } = window.__bt; step(3.5); if (br.act) br._endAct(); });
      report.push(`   pattern ${k}: act=${r.act}`);
    }
    for (const [f, ph] of [[0.6, 2], [0.3, 3]]) {
      const r = await page.evaluate(([f]) => {
        const { a, br, step, cam, c } = window.__bt;
        a.hp = a.maxHp * f; br.shieldDone = true; br.patT = 99;
        step(2.6); cam();
        const weak = c.actors.filter((x) => x.alive && x.weakOf === a).length;
        const line = document.getElementById("bossLine");
        return { ph: br.ph, weak, armor: a.armor, line: line && line.classList.contains("on") ? line.textContent : "", plates: br.T ? br.T.M.plates.length : br.D ? (br.D.plates || []).length : -1 };
      }, [f]);
      await shot(`${tag}_p${ph}`);
      report.push(`   phase ${r.ph}: weak=${r.weak} armor=${r.armor} plates=${r.plates} line="${r.line}"`);
    }
    // 약점 피해 검사 + 격파
    const rk = await page.evaluate(() => {
      const { a, c, m, step } = window.__bt;
      const w = c.actors.find((x) => x.alive && x.weakOf === a);
      let wk = "none";
      if (w) { const h0 = a.hp; c.damage(w, 10, m.me, w.pos); step(0.05); wk = (h0 - a.hp).toFixed(1); }
      a.invulnerable = false; c.damage(a, a.hp + 1, m.me, a.pos);
      step(1.2);
      const line = document.getElementById("bossLine");
      const left = c.actors.filter((x) => x.alive && (x.weakOf === a || x.decoy)).length;
      return { wk, dead: !a.alive, brains: m.brains.length, left, line: line && line.classList.contains("on") ? line.textContent : "" };
    });
    await shot(`${tag}_down`);
    report.push(`   weak hit 10 → boss -${rk.wk} · dead=${rk.dead} brainsLeft=${rk.brains} leftovers=${rk.left} line="${rk.line}"`);
  }
  await page.evaluate(() => { const g = window.__game; if (g.session) { g.session.dispose(); g.session = null; } });
  console.log(report.join("\n"));
  console.log(errs.slice(0, 12).join("\n") || "no page errors");
  await b.close();
})();
