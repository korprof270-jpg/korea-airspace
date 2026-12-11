// 미로찾기 점검 (탈출 · 추격) — 한 층짜리 미로, 길 위의 점을 먹는 방식
//  1) 메뉴 길: 첫 페이지 → 미션 → 미로찾기 → 설정(역할 · 단계) → 뒤로 → 미션 목록
//  2) 24단계(탈출 12 · 추격 12) 모두: 맵 로드 · 모든 칸 연결 · 점이 전부 닿을 수 있는 자리(벽 속 아님, 뚫린 통로를 실제 충돌체 속에서 지나가도 막히지 않음)
//     · 승리(탈출: 점 전부 먹기 / 추격: 전부 잡기) · 기록(별·시간) 저장 · 그리기 호출
//  3) 탈출: 잡힘(목숨 → 실패) · 큰 점(추격 드론이 느려지고, 닿으면 제자리로) · 사람 없이 돌려 추격 드론이 벽 속으로 들어가지 않는지
//  4) 추격: 내버려 두면 12단계 모두 제한 시간 안에 점이 다 먹혀 패배 · 제한 시간까지 점이 남으면 승리 · 벽 속 검사
//  5) 페이지 오류, 844x390 터치 스크린숏 → tools/dev/shots/maze-*.png · maze-pac-*.png(1·6·12단계 탈출·추격, 복도, 큰 점)
//  사용: node tools/dev/maze-check.cjs   (PORT 환경 변수, 기본 8770 · sim/ 에서 python3 -m http.server 8770)
const { chromium } = require("playwright");
const path = require("path"), fs = require("fs");
const PORT = process.env.PORT || 8770, URL = `http://localhost:${PORT}/index.html`;
const SHOTS = path.join(__dirname, "shots");
const ARGS = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"];
let fails = 0;
const chk = (ok, msg) => { console.log(`${ok ? "✓" : "✗"} ${msg}`); if (!ok) fails++; };

(async () => {
  fs.mkdirSync(SHOTS, { recursive: true });
  const b = await chromium.launch({ args: ARGS });
  const ctx = await b.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  page.setDefaultTimeout(0);
  const errs = []; page.on("pageerror", (e) => errs.push(e.message + " " + (e.stack || "").split("\n")[1]));
  await page.goto(URL);
  await page.waitForFunction(() => !!window.__game, null, { timeout: 120000 });
  await page.evaluate(() => { const g = window.__game; if (g.ui.tut) g.ui.tut.skipAll(); g.ui.show("main"); });
  const shot = async (n) => { const f = `maze-${n}.png`; await page.screenshot({ path: path.join(SHOTS, f) }); console.log(`  shot ${f}`); };
  const click = async (sel) => { await page.click(sel); await page.waitForTimeout(80); };
  const st = () => page.evaluate(() => { const u = window.__game.ui; return { screen: u.screen, group: u._group, mode: u.sel.mode, mz: !!document.querySelector(".mazescr") }; });

  // ── 1) 메뉴
  await click('.hcard[data-v="mission"]');
  let names = await page.$$eval(".hub.group .hcard .htx b", (els) => els.map((e) => e.textContent));
  chk(names.includes("미로찾기") && names[0] === "돌파 작전", `미션 목록: ${names.join(",")}`);
  await shot("menu-mission");
  await click('.hub.group .hcard[data-v="maze"]');
  let s = await st();
  chk(s.screen === "setup" && s.mz && s.mode === "maze", "미로찾기 → 설정 화면");
  const cells = await page.$$eval(".mazescr .mlv", (els) => els.map((e) => ({ dis: e.disabled, h: e.getBoundingClientRect().height, w: e.getBoundingClientRect().width })));
  chk(cells.length === 12 && !cells[0].dis && cells.slice(1).every((c) => c.dis), `단계 12칸, 처음에는 1단계만 열림`);
  chk(cells.every((c) => c.h >= 44 && c.w >= 44), `단계 칸 터치 크기 44px 이상 (${Math.round(cells[0].w)}x${Math.round(cells[0].h)})`);
  chk(!(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)), "설정 화면: 가로 넘침 없음");
  const startVis = await page.evaluate(() => { const r = document.querySelector('.mazescr [data-a="start"]').getBoundingClientRect(); return r.bottom <= innerHeight + 1 && r.top >= 0 && r.height >= 44; });
  chk(startVis, "시작 버튼이 화면 안에 보임 (844x390)");
  await shot("setup-esc");
  await click('.mazescr .seg button[data-v="chase"]');
  chk(await page.evaluate(() => window.__game.ui.sel.mazeRole === "chase" && !!document.querySelector('.mazescr .seg button.on[data-v="chase"]')), "역할 전환: 추격");
  await shot("setup-chase");
  await click('.mazescr .seg button[data-v="esc"]');
  await click(".mazescr .head .back"); s = await st();
  names = await page.$$eval(".hub.group .hcard .htx b", (els) => els.map((e) => e.textContent));
  chk(s.screen === "group" && s.group === "mission" && names.includes("미로찾기"), "뒤로 → 미션 목록");
  await click(".hhead .back"); s = await st(); chk(s.screen === "main", "뒤로 → 첫 페이지");

  // 실제 시작 흐름 (게임 루프 그대로): 미션 → 미로찾기 → 시작 → 카운트다운 → 비행
  await click('.hcard[data-v="mission"]'); await click('.hub.group .hcard[data-v="maze"]'); await click('.mazescr [data-a="start"]');
  await page.waitForFunction(() => { const g = window.__game; return g.session && g.session.mode.state === "run"; }, null, { timeout: 300000 });   // 소프트웨어 렌더러는 느리다
  await page.waitForTimeout(3000);
  const live = await page.evaluate(() => { const g = window.__game, m = g.session.mode; return { mode: g.session.cfg.mode, role: m.role, lv: m.lv, state: g.state, t: m.time, dots: m.total }; });
  chk(live.mode === "maze" && live.role === "esc" && live.lv === 1 && live.state === "play" && live.t > 0 && live.dots > 20, `시작 버튼 → 비행 중 ${JSON.stringify(live)}`);
  await shot("live-esc1");
  await page.evaluate(() => { const g = window.__game; g.quit(); g.ui.show("main"); });

  // ── 2) ~ 4) 경기 (시간을 손으로 돌린다)
  const run = (o) => page.evaluate(async (o) => {
    const g = window.__game; g.ui.hide(); g.frame = () => {};
    const { settings, records } = await import("/js/config.js");
    const THREE = await import("/vendor/three.module.min.js");
    if (o.q) { settings.quality = o.q; g.applyQuality(); }
    const { Session } = await import("/js/session.js");
    if (g.session) { g.session.dispose(); g.session = null; }
    const cfg = { mode: "maze", map: `maze${o.n}`, mazeRole: o.role, mazeLevel: o.n };
    g.lastCfg = cfg;
    const s = (g.session = new Session(g, cfg)); g.state = "play";
    const m = s.mode, M = m.M, w = s.world, pl = s.player, b = pl.body, dt = 1 / 30, out = { log: [] };
    for (let i = 0; i < 400 && m.state !== "run"; i++) s.update(dt);
    s.update(dt);
    const info = g.renderer.info; info.autoReset = false; info.reset(); s.render(); out.calls = info.render.calls; out.tris = info.render.triangles; info.autoReset = true;
    out.size = `${M.w}x${M.h}`; out.solvable = M.solvable; out.dots = m.total; out.big = m.dots.filter((d) => d.big).length; out.bots = m.bots.length;
    out.spawnBlocked = w.col.blocked(m.home.pos.clone().setY(3), 1.2);
    if (o.route) {
      // 점이 닿을 수 있는 자리인가: 출발 칸에서 그 점의 칸까지 길이 있고, 점 둘레 1.2m 가 비어 있다
      const D = M.dist(m.lay.me), q = new THREE.Vector3(), a = new THREE.Vector3(), c2 = new THREE.Vector3();
      out.dotBad = m.dots.filter((d) => D[d.a] < 0 || (d.b >= 0 && D[d.b] < 0) || w.col.blocked(d.pos, 1.2)).length;
      // 뚫린 통로를 모두 실제 충돌체 속에서 지나가 본다 (칸 가운데 → 이웃 칸 가운데, 0.5m 마다 반경 0.9m)
      let hit = 0, edges = 0;
      for (let c = 0; c < M.N; c++) for (const nx of M.nbrs(c, [])) {
        if (nx < c) continue; edges++;
        m.cellPos(c, 3, a); m.cellPos(nx, 3, c2);
        for (let t = 0; t <= 12; t += 0.5) if (w.col.blocked(q.copy(a).lerp(c2, t / 12), 0.9)) hit++;
      }
      // 통로마다 점 하나, 칸마다(내 출발 칸 빼고) 점 하나
      out.route = { edges, hit, count: m.total === edges + M.N - 1 };
      // 지붕: 칸 가운데에서 위로 나갈 수 없다
      let leak = 0; for (let c = 0; c < M.N; c++) { m.cellPos(c, 9.5, q); if (!w.col.blocked(q, 0.3)) leak++; }
      out.leak = leak;
    }
    let inWall = 0, maxSpd = 0;
    const tp = (p, y) => { b.pos.set(p.x, y ?? p.y, p.z); b.vel.set(0, 0, 0); };
    const step = (n = 1) => { for (let i = 0; i < n && m.state === "run"; i++) { s.update(dt); m.bots.forEach((a) => { if (!a.on) return; if (w.col.blocked(a.pos, 0.9)) inWall++; maxSpd = Math.max(maxSpd, a.vel.length()); }); } };
    const corner = () => m.cellPos(m.lay.me, o.role === "esc" ? 2.2 : 7.6);   // 추격: 사람을 출발 칸 천장에 붙여 둔다 (탈출 드론이 밑으로 지나가도 안 잡힌다)
    if (o.act === "win" && o.role === "esc") {
      let n = 0;
      for (const d of m.dots) { if (m.state !== "run") break; m.grace = 9; if (d.on) { tp(d.pos); step(2); n++; } if (n === 3) out.left3 = m.total - m.left; }   // (지나가던 추격자에게 잡히지 않게 무적 시간을 준다)
    } else if (o.act === "caught") {
      out.lives0 = m.lives; const e0 = (m.grace = 0);
      for (let k = 0; k < 6 && m.state === "run"; k++) { const a = m.bots[0]; m.power = 0; a.rest = 0; tp(a.pos); step(2); out.log.push(`lives ${m.lives}`); for (let i = 0; i < 100; i++) { m.grace = Math.max(m.grace, 0.1); tp(corner()); step(1); } m.grace = e0; }
    } else if (o.act === "power") {
      const d = m.dots.find((x) => x.big), a = m.bots[0];
      m.grace = 9; tp(d.pos); step(2); out.power = +m.power.toFixed(1); out.bigEaten = !d.on;
      tp(corner()); m.grace = 0; maxSpd = 0; step(45); out.weakSpd = +maxSpd.toFixed(1); out.weakState = m.state;   // 1.5초 동안: 느리게 달아나고, 나를 잡지 않는다
      out.sc = +a.sc.toFixed(2);
      tp(a.pos); step(2); out.rest = +a.rest.toFixed(1); out.lives = m.lives; out.home = a.cell === a.home;
      tp(corner()); m.power = 0.05; m.grace = 9; step(140); out.after = { power: m.power <= 0, rest: a.rest <= 0, sc: +a.sc.toFixed(2) };
    } else if (o.act === "win" && o.role === "chase") {
      for (const a of m.bots) { if (m.state !== "run") break; tp(a.pos); step(2); }
    } else if (o.act === "timeout") {   // 제한 시간 직전으로 돌린 뒤 한 걸음
      tp(corner()); step(30); out.leftAt = m.left; m.time = m.S.time - 0.01; step(2);
    } else {   // idle: 사람은 구석에 붙들어 둔다
      const cap = (o.sec || 200) / dt; let seen = 0;
      for (let i = 0; i < cap && m.state === "run"; i++) { tp(corner()); step(1); if (o.role === "esc" && m.bots.some((a) => a.state === "chase")) seen++; }
      out.cells = new Set(m.bots.map((a) => a.cell)).size; out.chaseFrames = seen;
    }
    out.state = m.state; out.time = +m.time.toFixed(1); out.inWall = inWall; out.maxSpd = +maxSpd.toFixed(1); out.spd = m.S.spd; out.limit = m.S.time; out.par = m.S.par;
    out.left = m.left; out.caught = m.caught; out.lives = out.lives ?? m.lives; out.need = m.S.need;
    out.res = m.result && { win: m.result.win, stars: m.result.stars, title: m.result.title, next: m.result.maze.next };
    const key = o.role === "esc" ? "mzE" : "mzC";
    out.rec = { st: records[`${key}:${o.n}`] | 0, t: +records[`${key}t:${o.n}`] || 0 };
    out.saved = Object.keys(localStorage).some((k) => (localStorage.getItem(k) || "").includes(`"${key}:${o.n}"`));   // 저장소에 실제로 쓰였는가
    if (o.show && m.result) { g.showResult(m.result); }
    return out;
  }, o);

  // 24단계 모두: 로드 · 점 · 승리 · 기록
  let maxCalls = 0, maxTris = 0, r;
  for (const role of ["esc", "chase"]) for (let n = 1; n <= 12; n++) {
    r = await run({ role, n, act: "win", q: "med", route: true, show: role === "esc" && n === 1 });
    maxCalls = Math.max(maxCalls, r.calls); maxTris = Math.max(maxTris, r.tris);
    const okMap = r.solvable && r.dotBad === 0 && r.route.hit === 0 && r.route.count && r.leak === 0 && !r.spawnBlocked && r.big >= 1;
    const okWin = role === "esc"
      ? r.left3 === 3 && r.left === 0 && r.state === "done" && r.res && r.res.win && r.res.stars === 3 && r.res.next === (n < 12 ? n + 1 : null)
      : r.state === "done" && r.res && r.res.win && r.caught === r.need && r.res.stars === 3;
    chk(okMap && okWin && r.rec.st >= 1 && r.rec.t > 0 && r.saved && r.calls < 120 && r.tris < 150000,
      `${role === "esc" ? "탈출" : "추격"} ${n}: ${r.size} · 점 ${r.dots}(큰 점 ${r.big}, 못 닿는 점 ${r.dotBad}) · 통로 ${r.route.edges}(막힘 ${r.route.hit}) · 상대 ${r.bots} · ${role === "esc" ? `기준 ${r.par}s` : `제한 ${r.limit}s`} · ${r.res ? r.res.title : r.state} 별 ${r.rec.st} 기록 ${r.rec.t}s · ${r.tris} tris / ${r.calls} calls`);
    if (role === "esc" && n === 1) {
      await page.waitForTimeout(150);
      chk(await page.evaluate(() => !!document.querySelector('[data-a="mazenext"]') && !!document.querySelector('[data-a="mazemenu"]')), "결과 화면: 다음 단계 · 단계 목록 버튼");
      await shot("result");
      await click('[data-a="mazemenu"]'); s = await st();
      chk(s.screen === "setup" && s.mz && s.group === "mission", "단계 목록으로 → 설정 화면");
      chk(await page.evaluate(() => !document.querySelectorAll(".mazescr .mlv")[1].disabled), "2단계 열림");
    }
  }
  console.log(`  최대 ${maxTris} tris / ${maxCalls} calls (보통 품질, 플레이어 시점)`);
  for (const q of ["low", "high"]) { r = await run({ role: "esc", n: 12, act: "win", q }); chk(r.calls < 120 && r.state === "done", `탈출 12 [${q}]: ${r.tris} tris / ${r.calls} calls`); }

  r = await run({ role: "esc", n: 3, act: "caught" });
  chk(r.state === "done" && r.res && r.res.win === false && r.lives === 0 && r.left > 0, `탈출 3: 잡힘 ${r.log.join(" → ")} → ${r.res && r.res.title}`);
  for (const n of [1, 8]) {
    r = await run({ role: "esc", n, act: "power" });
    chk(r.bigEaten && r.power > 3 && r.weakSpd < r.spd * 0.6 && r.weakState === "run" && r.sc < 1 && r.rest > 3 && r.home && r.lives === 3 && r.after.power && r.after.rest && r.after.sc === 1,
      `탈출 ${n}: 큰 점 → 효과 ${r.power}초 · 추격 드론 최고 ${r.weakSpd}m/s (평소 ${r.spd}) · 닿으면 제자리로(쉼 ${r.rest}초, 목숨 ${r.lives}) · 끝나면 원래대로 ${JSON.stringify(r.after)}`);
  }
  for (const n of [2, 7, 12]) {
    r = await run({ role: "esc", n, act: "idle", sec: 150, q: "med" });
    chk(r.inWall === 0 && r.cells >= 1, `탈출 ${n}: 150초 순찰(${r.state}, 목숨 ${r.lives}) — 벽 속 ${r.inWall}회, 최고 속도 ${r.maxSpd}m/s (설정 ${r.spd}) · 추격 상태 프레임 ${r.chaseFrames}`);
  }
  for (let n = 1; n <= 12; n++) {
    r = await run({ role: "chase", n, act: "idle", sec: 600 });
    chk(r.inWall === 0 && r.state === "done" && r.res.win === false && r.left === 0 && r.time < r.limit * 0.8 && r.time > 40, `추격 ${n}: 내버려 두면 ${r.time}초에 점 ${r.dots}개가 다 먹힘 (제한 ${r.limit}) → ${r.res && r.res.title} · 벽 속 ${r.inWall}회 · 최고 ${r.maxSpd}m/s`);
  }
  r = await run({ role: "chase", n: 4, act: "timeout" });
  chk(r.state === "done" && r.res.win && r.res.stars === 1 && r.left > 0, `추격 4: 제한 시간까지 점 ${r.left}개 남음 → ${r.res.title} 별 ${r.res.stars}`);

  // ── 5) 경기 화면 스크린숏 (HUD 포함)
  //  at: start 출발점 · bot 상대 앞 · big 큰 점 앞 · hall 가장 긴 곧은 복도 끝 · eaten 점을 절반쯤 먹은 뒤 · power 큰 점을 먹은 직후(추격 드론 앞)
  const view = (o) => page.evaluate(async (o) => {
    const g = window.__game; g.ui.hide(); g.frame = () => {};
    const { settings } = await import("/js/config.js"); settings.quality = o.q || "med"; g.applyQuality();
    const { Session } = await import("/js/session.js");
    if (g.session) { g.session.dispose(); g.session = null; }
    const s = (g.session = new Session(g, { mode: "maze", map: `maze${o.n}`, mazeRole: o.role, mazeLevel: o.n })); g.state = "play"; g._touchLayer(); g.hud.toasts.length = 0;
    const m = s.mode, M = m.M, b = s.player.body, dt = 1 / 30;
    for (let i = 0; i < 400 && m.state !== "run"; i++) s.update(dt);
    let hy = b.pos.y;
    const hold = () => { b.pos.y = hy; b.vel.set(0, 0, 0); m.grace = 9; };
    for (let i = 0; i < 60; i++) { hold(); s.update(dt); }
    const yawTo = (dx, dz) => Math.atan2(-dx, -dz);
    const put = (p, yaw) => { b.reset(p.clone(), yaw); hy = p.y; };
    const face = (c, t, y = 4.2, k = 0) => { const p = m.cellPos(c, y); const q = m.cellPos(t, y); p.lerp(q, k); put(p, yawTo(q.x - p.x, q.z - p.z)); };
    if (o.at === "eaten" || o.at === "power") { let n = 0; for (const d of m.dots) { if (d.big || n++ % 2) continue; b.pos.copy(d.pos); m.pc = -1; s.update(dt); } }
    if (o.at === "bot") { const a = m.bots[0]; face(M.nbrs(a.cell, [])[0], a.cell); }
    if (o.at === "big") { const d = m.dots.find((x) => x.big && x.on); face(M.nbrs(d.a, [])[0], d.a, 4.2, 0.25); }
    if (o.at === "power") { const d = m.dots.find((x) => x.big); b.pos.copy(d.pos); s.update(dt); const a = m.bots[0]; face(M.nbrs(a.cell, [])[0], a.cell); for (let i = 0; i < 20; i++) { hold(); s.update(dt); } }
    if (o.at === "hall" || o.at === "eaten") {   // 가장 긴 곧은 복도
      let best = [0, 0, 0];
      for (let c = 0; c < M.N; c++) for (const [bit, d] of [[2, 1], [4, M.w]]) { let e = c, n = 0; while (M.open[e] & bit) { e += d; n++; } if (n > best[2]) best = [c, e, n]; }
      face(best[0], best[1]);
    }
    if (o.top) s.debugCam = { pos: [0, 150, 30], look: [0, 0, 0], fov: 60 };
    for (let i = 0; i < 6; i++) { hold(); s.update(dt); }
    g.hud.toasts.length = 0;
    s.render();
    return { left: m.left, total: m.total };
  }, o);
  await view({ role: "esc", n: 1, at: "start" }); await shot("pac-esc1-start");
  await view({ role: "esc", n: 1, at: "hall" }); await shot("pac-esc1-hall");
  await view({ role: "esc", n: 6, at: "start" }); await shot("pac-esc6-start");
  await view({ role: "esc", n: 6, at: "big" }); await shot("pac-esc6-bigdot");
  await view({ role: "esc", n: 6, at: "power" }); await shot("pac-esc6-power");
  await view({ role: "esc", n: 6, at: "bot" }); await shot("pac-esc6-chaser");
  await view({ role: "esc", n: 12, at: "start" }); await shot("pac-esc12-start");
  await view({ role: "esc", n: 12, at: "hall" }); await shot("pac-esc12-hall");
  await view({ role: "esc", n: 12, at: "eaten" }); await shot("pac-esc12-half-eaten");
  await view({ role: "esc", n: 8, at: "hall", q: "low" }); await shot("pac-esc8-low");
  for (const n of [1, 6, 12]) { await view({ role: "chase", n, at: "start" }); await shot(`pac-chase${n}-start`); }
  await view({ role: "chase", n: 6, at: "bot" }); await shot("pac-chase6-runner");
  await view({ role: "chase", n: 12, at: "hall" }); await shot("pac-chase12-hall");
  // 설정 화면 12단계 (미로 그림)
  await page.evaluate(async () => { const g = window.__game; const { records } = await import("/js/config.js"); for (let n = 1; n <= 12; n++) { records[`mzE:${n}`] = records[`mzE:${n}`] || 1; } g.quit(); Object.assign(g.ui.sel, { mode: "maze", mazeRole: "esc", mazeLv_esc: 12 }); g.ui._group = "mission"; g.ui.show("setup"); });
  await page.waitForTimeout(200); await shot("pac-setup12");

  // 데스크톱 1280x720 (지도 자리 확인)
  await page.setViewportSize({ width: 1280, height: 720 }); await page.waitForTimeout(300);
  await view({ role: "chase", n: 9, at: "bot", q: "high" }); await shot("pac-chase9-desktop");
  await view({ role: "esc", n: 12, at: "hall", q: "high" }); await shot("pac-esc12-desktop");
  chk(!errs.length, `페이지 오류 없음${errs.length ? ": " + errs.slice(0, 5).join(" | ") : ""}`);
  await b.close();
  console.log(fails ? `실패 ${fails}` : "모두 통과");
  process.exit(fails ? 1 : 0);
})();
