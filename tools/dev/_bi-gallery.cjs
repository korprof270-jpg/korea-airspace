// 보스 전시장: 모든 보스 몸(기존 + 3차 16종)을 소환해 단계별 사진 · 부위 파괴 · 단계 진행 · 격파를 검사하고
//  보스마다 삼각형·그리기 호출 수, 작전 → 보스 배정표를 찍는다
//  사용: node tools/dev/boss-gallery.cjs [보스 정의 ...]   (dev 서버 http://localhost:8768)
//  사진: tools/dev/shots/boss-<정의>-p<단계>.png · boss-lineup.png
const { chromium } = require("playwright");
const path = require("path");
const OUT = path.join(__dirname, "shots");
const ONLY = process.argv.slice(2);
// 차체: 종류별 (스테이지 보스 / 중간 보스)
const CH = { ground: ["giant", "msltank"], ship: ["cruiser", "destK"], air: ["gunK", "gunMid"] };
// 진영별 맵 (피부색)
const MAPS = { earth: "canyon", machine: "empire", ail: "ailsea" };
(async () => {
  require("fs").mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  const page = await b.newPage({ viewport: { width: 960, height: 540 } });
  const errs = []; page.on("pageerror", (e) => errs.push("PAGEERROR " + e.message + " " + (e.stack || "").split("\n").slice(1, 3).join(" ")));
  page.on("console", (m) => { if (m.type() === "error") errs.push("CONSOLE " + m.text()); });
  await page.goto("http://localhost:8768/index.html");
  await page.waitForFunction(() => !!window.__game, null, { timeout: 30000 });
  const shot = async (name) => {   // 계기판(HUD)은 가리고 3D 화면만
    await page.evaluate(() => { for (const e of document.body.children) if (e.id !== "gl" && !e.querySelector("#gl") && e.tagName !== "SCRIPT") { e.dataset.galHide = e.style.visibility; e.style.visibility = "hidden"; } window.__bt.render(); });
    await page.screenshot({ path: `${OUT}/${name}.png` });
    await page.evaluate(() => { for (const e of document.body.children) if (e.dataset.galHide !== undefined) { e.style.visibility = e.dataset.galHide; delete e.dataset.galHide; } });
  };

  // 정의 목록 · 성능(품질별 모델 단독) · 배정표
  const info = await page.evaluate(async () => {
    const D = await import("/js/modes/bossdefs.js"), BM = await import("/js/modes/bossmodels.js");
    const defs = Object.keys(D.DEFS).filter((k) => { const d = D.DEFS[k]; return !d.indoor && !d.grid && !(d.base && d.mid); });
    const perf = {};
    for (const k of defs) {
      const d = D.DEFS[k], fac = Object.entries(d.fac || { machine: 1 }).sort((x, y) => y[1] - x[1])[0][0];
      const th = D.THEMES[{ earth: "canyon", machine: "empire", ail: "ailsea" }[fac]];
      perf[k] = {};
      for (const q of ["low", "med", "high"]) {
        const M = BM.buildBossModel(d.arch, th.skin, th.deco, d.s, q);
        let tris = 0, calls = 0;
        M.root.traverse((o) => { if (!o.isMesh || !o.visible) return; let v = o; while (v) { if (!v.visible) return; v = v.parent; } const g = o.geometry, n = g.index ? g.index.count : g.attributes.position.count; const mats = Array.isArray(o.material) ? o.material.length : 1; tris += (n / 3) * (o.isInstancedMesh ? o.count : 1); calls += mats; });
        perf[k][q] = { tris: Math.round(tris), calls, parts: M.parts.length, aw: M.actWeak.length };
        M.root.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
      }
    }
    // 배정표: 맵 × 작전 × 스테이지 → 종류별 스테이지 보스 / 중간 보스 (실내 작전 6·7 제외)
    const table = {};
    for (const map of ["city", "empire", "ailsea"]) {
      table[map] = [];
      for (let op = 1; op <= 15; op++) {
        if (op === 6 || op === 7) { table[map].push(`op${String(op).padStart(2)} (실내 작전: 실내 보스)`); continue; }
        const row = [];
        for (let si = 0; si < 5; si++) {
          const sl = (op - 1) * 6 + si, f = (k) => (k || "-").replace(/^n_/, "").replace(/^m_|^b_/, (x) => x);
          row.push(`s${si + 1} 지${f(D.pickSlot(map, "ground", "stage", sl))}/${f(D.pickSlot(map, "ground", "mid", sl))} 함${f(D.pickSlot(map, "ship", "stage", sl))}/${f(D.pickSlot(map, "ship", "mid", sl))} 공${f(D.pickSlot(map, "air", "stage", sl))}/${f(D.pickSlot(map, "air", "mid", sl))}`);
        }
        table[map].push(`op${String(op).padStart(2)} ` + row.join(" | "));
      }
    }
    return { defs: defs.map((k) => [k, D.DEFS[k].type, D.DEFS[k].arch, !!D.DEFS[k].mid, D.DEFS[k].noun, Object.entries(D.DEFS[k].fac || { machine: 1 }).sort((x, y) => y[1] - x[1])[0][0]]), perf, table };
  });
  const cases = info.defs.filter((c) => !ONLY.length || ONLY.includes(c[0]));
  const report = [];
  const fails = [];
  for (const [def, type, arch, mid, noun, fac] of cases) {
    const key = CH[type][mid ? 1 : 0], map = MAPS[fac] || "empire";
    const r0 = await page.evaluate(async ([def, key, stage, map]) => {
      const g = window.__game; g.ui.hide(); g.frame = () => {};
      if (g.session) { g.session.dispose(); g.session = null; }
      const { Session } = await import("/js/session.js");
      const s = (g.session = new Session(g, { mode: "strike", map, op: 9, difficulty: "hard" })); g.state = "play";
      for (let i = 0; i < 240; i++) s.update(1 / 60);
      const m = s.mode, c = m.combat, me = m.me;
      me.invulnerable = true;
      const C = m.home.clone().addScaledVector(m.axis, 90); C.y = s.world.h(C.x, C.z);
      m.target = C.clone(); if (m.si < 0) m.si = 0; m.st = m.st || { name: "검사 구역" }; m.phase = "rest"; m.restAge = -1e9;
      m._bossForce = def; m.calmOn = false; m.pre = false;   // 미리 놓인 적(교전 전 대기) 모드 끄기
      const out = m._spawnBoss(key, stage, false, C);
      m.cut = null; s.player.frozen = false; s.debugCam = null;
      const a = out[0], br = m.brains.find((x) => x.a === a);
      const P = s.player.body.pos;
      const cam = (k = 1, up = 0.45) => { const T = br.T, R = T ? T.M.R : a.radius || 6, p = a.pos, d = R * 3.0 * k; const q = [p.x + d * 0.85, p.y + d * up + (T ? T.M.H * 0.3 : 0), p.z + d * 0.7]; let hm = 0; for (let i = 0; i <= 8; i++) { const f = i / 8; hm = Math.max(hm, s.world.h(p.x + (q[0] - p.x) * f, p.z + (q[2] - p.z) * f)); } q[1] = Math.max(q[1], hm + R * 1.1); s.debugCam = { pos: q, look: [p.x, p.y + (T ? T.M.H * 0.35 : 0), p.z], fov: 55 }; };   // 사이 지형에 가리지 않게 높인다
      const step = (sec) => { for (let i = 0; i < Math.round(sec * 60); i++) { P.copy(a.pos).addScaledVector(m.axis, -45); P.y = Math.max(a.pos.y + 2, s.world.h(P.x, P.z) + 8); s.update(1 / 60); } };
      window.__bt = { s, m, c, a, br, cam, step, render: () => { const d = s.debugCam; if (d) { s.camera.position.fromArray(d.pos); s.camera.lookAt(...d.look); s.camera.fov = d.fov; s.camera.updateProjectionMatrix(); s.camera.updateMatrixWorld(); } s.render(); } };
      step(1); cam();
      const T = br.T;
      return { name: a.name, themed: !!T, def: T && T.key, sets: br.sets, hp: Math.round(a.maxHp), parts: T ? T.P.list.map((L) => `${L.p.key}→${L.p.skills.join("+")}`) : [], aw: T ? T.M.actWeak.map((q) => q.acts.join("+")) : [] };
    }, [def, key, !mid, map]);
    if (!r0.themed || r0.def !== def) { fails.push(`${def}: 테마 보스가 아님 (${r0.def})`); report.push(`== ${def}: NOT THEMED (${r0.def})`); continue; }
    const pf = info.perf[def];
    report.push(`== ${def} [${type}/${arch}${mid ? "/mid" : ""}] @${map} ${r0.name} hp=${r0.hp}  tris low/med/high ${pf.low.tris}/${pf.med.tris}/${pf.high.tris}  draws ${pf.low.calls}/${pf.med.calls}/${pf.high.calls}`);
    if (r0.parts.length) report.push(`   parts: ${r0.parts.join(", ")}${r0.aw.length ? "  · 공격 중 약점: " + r0.aw.join(", ") : ""}`);
    report.push(`   p1 ${r0.sets[0].join(",")} | p2 ${r0.sets[1].join(",")} | p3 ${r0.sets[2].join(",")}`);
    await shot(`boss-${def}-p1`);
    // 패턴을 하나씩 (예외 없이 돌아가는지)
    const pat = await page.evaluate((all) => {
      const { br, step, a } = window.__bt, bad = [];
      br.shieldDone = true;
      for (const k of all) {
        try { if (br.act) br._endAct(); br._start(k); br.patT = 99; step(2.2); if (br.act) br._endAct(); if (br.act2) br._endAct2(); step(0.4); } catch (e) { bad.push(k + ":" + e.message); }
        a.hp = a.maxHp;
      }
      return bad;
    }, [...new Set(r0.sets.flat())]);
    if (pat.length) { fails.push(`${def}: 패턴 예외 ${pat.join(" ")}`); report.push(`   pattern errors: ${pat.join(" ")}`); }
    // 2단계 → 부위 파괴 → 3단계 → 격파
    const r2 = await page.evaluate(() => {
      const { a, br, step, cam } = window.__bt;
      a.hp = a.maxHp * 0.6; br.patT = 99; step(2.4); cam();
      return { ph: br.ph, cut: !!window.__bt.m.cut, frozen: !!window.__bt.c.frozen, alive: a.alive, hp: a.hp / a.maxHp, brainOk: window.__bt.m.brains.includes(br) };
    });
    if (process.env.DBG) console.log(def, JSON.stringify(r2));
    await shot(`boss-${def}-p2`);
    const rp = await page.evaluate(() => {
      const { a, br, c, m, step } = window.__bt, P = br.T.P, out = { broke: 0, total: P.list.length, dis: [] };
      for (const L of P.list) {
        if (!L.alive) { out.broke++; continue; }
        const h0 = a.hp;
        c.damage(L.act, L.max * 1.02 + 1, m.me, L.act.pos); step(0.1);
        if (!L.alive) out.broke++;
        a.hp = Math.min(a.maxHp * 0.55, Math.max(a.hp, h0));   // 부위 피해의 보스 몫으로 단계가 넘어가지 않게
      }
      out.dis = [...P.dis];
      // 일반 약점 · 공격 중 약점 피해 배율
      const w = c.actors.find((x) => x.alive && x.weakOf === a && !x.part);
      if (w) { const h0 = a.hp; c.damage(w, 10, m.me, w.pos); step(0.05); out.weak = +(h0 - a.hp).toFixed(1); }
      return out;
    });
    report.push(`   parts broken ${rp.broke}/${rp.total} · disabled [${rp.dis.join(",")}] · weak hit 10 → boss -${rp.weak ?? "none"}`);
    if (rp.broke < rp.total) fails.push(`${def}: 부위 ${rp.total - rp.broke}개가 안 부서짐`);
    const r3 = await page.evaluate(() => {
      const { a, br, step, cam } = window.__bt;
      a.hp = a.maxHp * 0.3; br.patT = 99; step(2.6); cam();
      return { ph: br.ph };
    });
    await shot(`boss-${def}-p3`);
    const rk = await page.evaluate(() => {
      const { a, c, m, step } = window.__bt;
      a.invulnerable = false; c.damage(a, (a.hp + 1) / Math.max(0.05, a.armor || 1), m.me, a.pos); step(1.5);
      const left = c.actors.filter((x) => x.alive && (x.weakOf === a || x.bossPart === a)).length;
      return { dead: !a.alive, brains: m.brains.length, left };
    });
    report.push(`   phases 1→${r2.ph}→${r3.ph} · dead=${rk.dead} brainsLeft=${rk.brains} leftovers=${rk.left}`);
    if (r2.ph !== 2 || r3.ph !== 3) fails.push(`${def}: 단계 진행 ${r2.ph}/${r3.ph}`);
    if (!rk.dead || rk.left) fails.push(`${def}: 격파 실패 dead=${rk.dead} left=${rk.left}`);
    console.log(report.splice(0).join("\n"));
  }
  // 줄 세운 사진: 3차 16종 + 기존 몸 (모델만 땅 위에 줄지어)
  if (!ONLY.length || process.env.LINEUP) {
    await page.evaluate(async () => {
      const g = window.__game; if (g.session) { g.session.dispose(); g.session = null; }
      const { Session } = await import("/js/session.js");
      const D = await import("/js/modes/bossdefs.js"), BM = await import("/js/modes/bossmodels.js");
      const s = (g.session = new Session(g, { mode: "strike", map: "canyon", op: 9, difficulty: "normal" })); g.state = "play";
      for (let i = 0; i < 120; i++) s.update(1 / 60);
      const m = s.mode, w = s.world;
      const keys = [...D.NEW_DEFS, "b_colossus", "b_forge", "b_halo", "b_manta", "b_hive", "m_skiff"];
      const ax = m.axis.clone(), side = ax.clone().set(-ax.z, 0, ax.x), O = m.home.clone().addScaledVector(ax, 160); O.y = w.h(O.x, O.z) + 220;
      const cols = 8, gap = 30;
      keys.forEach((k, i) => {
        const d = D.DEFS[k], fac = Object.entries(d.fac || { machine: 1 }).sort((x, y) => y[1] - x[1])[0][0];
        const th = D.THEMES[{ earth: "canyon", machine: "empire", ail: "ailsea" }[fac]];
        const M = BM.buildBossModel(d.arch, th.skin, th.deco, d.s * 0.9, "high");
        const r = Math.floor(i / cols), cI = i % cols;
        const p = O.clone().addScaledVector(side, (cI - (cols - 1) / 2) * gap).addScaledVector(ax, r * gap * 0.5);
        p.y = O.y - r * 16;   // 하늘 위 진열대 (배경이 비어 실루엣이 잘 보인다)
        M.root.position.copy(p); M.root.rotation.y = Math.atan2(-ax.x, -ax.z) + 0.6;
        s.world.scene.add(M.root);
      });
      const E = O.clone().addScaledVector(ax, -92); E.y = O.y + 22;
      const L = O.clone().addScaledVector(ax, 20); L.y = O.y - 14;
      s.debugCam = { pos: E.toArray(), look: L.toArray(), fov: 72 };
      window.__bt = { render: () => { const d = s.debugCam; s.camera.position.fromArray(d.pos); s.camera.lookAt(...d.look); s.camera.fov = d.fov; s.camera.updateProjectionMatrix(); s.camera.updateMatrixWorld(); s.render(); } };
    });
    await page.evaluate(() => { const s = window.__game.session; for (let i = 0; i < 3; i++) s.update(1 / 60); });
    await shot("boss-lineup");
  }
  await page.evaluate(() => { const g = window.__game; if (g.session) { g.session.dispose(); g.session = null; } });
  console.log(report.join("\n"));
  console.log("\n== 작전 → 보스 배정 (스테이지 보스/중간 보스 · 지=지상 함=부유 공=비행) ==");
  for (const map in info.table) { console.log(`-- ${map}`); console.log(info.table[map].join("\n")); }
  console.log("\n" + (fails.length ? "FAIL\n" + fails.join("\n") : `all ${cases.length} bosses ok`));
  console.log(errs.slice(0, 15).join("\n") || "no page errors");
  await b.close();
})();
