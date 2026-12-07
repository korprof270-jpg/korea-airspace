// 미로찾기 점검 (탈출 · 추격) — 여러 층이 쌓인 미로
//  1) 메뉴 길: 첫 페이지 → 미션 → 미로찾기 → 설정(역할 · 단계) → 뒤로 → 미션 목록
//  2) 24단계(탈출 12 · 추격 12) 모두: 맵 로드 · 출발→출구 경로 존재(모든 칸 연결) · 그 경로를 실제 충돌체 속에서 따라가도 막히지 않음(층 이동 포함)
//     · 출발점·열쇠가 벽 속이 아님 · 승리(탈출: 열쇠 → 문 → 출구 / 추격: 잡기) · 기록(별·시간) 저장 · 그리기 호출
//  3) 드론 물리: 수직 통로로 오르내림 · 층 바닥에 내려앉음(뚫고 떨어지지 않음) · 천장에 막힘
//  4) 탈출: 추격 드론에 잡힘(목숨 → 실패) · 사람 없이 돌려 추격 드론이 층을 옮겨 다니고 벽·바닥 속으로 들어가지 않는지
//  5) 추격: 내버려 두면 탈출 드론이 층을 옮겨 열쇠를 모아 빠져나감 → 패배 · 벽 속 검사
//  6) 페이지 오류, 844x390 터치 스크린숏 → tools/dev/shots/maze-*.png · maze3d-*.png(1·6·12단계 탈출·추격: 수직 통로 · 층 막대)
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
  const shot = async (n) => { const f = n.startsWith("../") ? `${n.slice(3)}.png` : `maze-${n}.png`; await page.screenshot({ path: path.join(SHOTS, f) }); console.log(`  shot ${f}`); };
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
  const live = await page.evaluate(() => { const g = window.__game, m = g.session.mode; return { mode: g.session.cfg.mode, role: m.role, lv: m.lv, state: g.state, t: m.time }; });
  chk(live.mode === "maze" && live.role === "esc" && live.lv === 1 && live.state === "play" && live.t > 0, `시작 버튼 → 비행 중 ${JSON.stringify(live)}`);
  await shot("live-esc1");
  await page.evaluate(() => { const g = window.__game; g.quit(); g.ui.show("main"); });

  // ── 2) ~ 5) 경기 (시간을 손으로 돌린다)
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
    out.L = M.L; out.size = `${M.L}층 ${M.w}x${M.h}`; out.solvable = M.solvable; out.path = M.path; out.shafts = M.shafts.map((x) => x.length);
    out.spawnBlocked = w.col.blocked(m.home.pos.clone().setY(M.cy(m.lay.me) + 3), 1.2); out.keys = m.keys.length; out.bots = m.bots.length;
    out.keyBlocked = m.keys.filter((k) => w.col.blocked(k.pos, 1.5)).length;
    out.keyLayers = new Set(m.keys.map((k) => M.lk(k.c))).size;
    if (o.route) {   // 출발 → 출구 경로를 칸 가운데로 이어 가며 0.5m 마다 반경 0.9m 가 막히는지 (층 이동 = 구멍 가운데를 수직으로)
      const D = M.dist(M.exit), a = new THREE.Vector3(), c2 = new THREE.Vector3(), q = new THREE.Vector3();
      let c = M.start, hit = 0, vert = 0, steps = 0;
      while (c !== M.exit && steps < M.N) {
        const nx = M.step(c, D); if (nx === c) { hit += 999; break; }
        if (M.lk(nx) !== M.lk(c)) vert++;
        m.cellPos(c, 3, a); m.cellPos(nx, 3, c2);
        const len = a.distanceTo(c2);
        for (let t = 0; t <= len; t += 0.5) if (w.col.blocked(q.copy(a).lerp(c2, t / len), 0.9)) hit++;
        c = nx; steps++;
      }
      // 문 너머 출구 방까지 (문이 닫혀 있으면 문만 막는다)
      m.doorCol.off = true; m.cellPos(M.exit, 3, a);
      for (let t = 0; t <= 1; t += 0.05) if (w.col.blocked(q.copy(a).lerp(m.exitPos, t), 0.9)) hit++;
      m.doorCol.off = false;
      out.route = { steps, vert, hit };
      // 층 사이 바닥이 막혀 있는지: 구멍이 아닌 칸 가운데에서 위로 올라가면 반드시 막힌다
      let leak = 0;
      for (let c = 0; c < M.N - M.A; c++) if (!(M.open[c] & 16)) { m.cellPos(c, 9.5, q); if (!w.col.blocked(q, 0.3)) leak++; }
      out.leak = leak;
    }
    let inWall = 0, maxSpd = 0, moved = 0;
    const lay0 = m.bots.map((a) => M.layerAt(a.pos.y));
    const tp = (p, y) => { b.pos.set(p.x, y ?? p.y, p.z); b.vel.set(0, 0, 0); };
    const step = (n = 1) => { for (let i = 0; i < n && m.state === "run"; i++) { s.update(dt); m.bots.forEach((a, i) => { if (!a.on) return; if (w.col.blocked(a.pos, 0.9)) inWall++; maxSpd = Math.max(maxSpd, a.vel.length()); if (lay0[i] >= 0 && M.layerAt(a.pos.y) !== lay0[i]) { lay0[i] = -1; moved++; } }); } };
    const far = () => (o.role === "esc" ? m.cellPos(m.lay.me, 2.2) : (m.pc = -1, m.Dp.fill(-1), m.exitPos.clone().setY(m.exitY + 7.6)));   // 추격: 사람을 출구 방 천장에 붙여 두고 없는 셈 친다
    if (o.act === "win" && o.role === "esc") {
      out.doorShut = w.col.blocked(m.doorPos, 0.5);
      for (const k of m.keys) { m.grace = 9; tp(k.pos); step(2); }   // (열쇠 옆을 지나던 추격자에게 잡히지 않게 무적 시간을 준다)
      out.got = m.got; out.open = m.open; out.doorOff = !w.col.blocked(m.doorPos, 0.5);
      tp(m.exitPos.clone().setY(1)); step(3); out.lowExit = m.state;   // 아래층 같은 자리에서는 끝나지 않는다
      tp(m.exitPos); step(3);
    } else if (o.act === "caught") {
      out.lives0 = m.lives;
      for (let k = 0; k < 6 && m.state === "run"; k++) { const a = m.bots[0]; tp(a.pos); step(2); out.log.push(`lives ${m.lives}`); for (let i = 0; i < 100; i++) { tp(far()); step(1); } }
    } else if (o.act === "win" && o.role === "chase") {
      for (const a of m.bots) { if (m.state !== "run") break; tp(a.pos); step(2); }
    } else if (o.act === "phys") {   // 드론 물리 (조종 없이 속도만 준다). 탈출 역할: 추격 드론은 멀리 치운다
      const park = () => { for (const a of m.bots) a.pos.set(0, -500, 0); m.grace = 9; };
      const up = M.shafts[0][0], c0 = up, c1 = up + M.A;
      let solid = -1; for (let c = M.A; c < 2 * M.A; c++) if (!(M.open[c] & 32)) { solid = c; break; }
      b.reset(m.cellPos(c0, 3), 0);
      let hitUp = 0; for (let i = 0; i < 150; i++) { park(); b.vel.set(0, 5, 0); const y0 = b.pos.y; s.update(dt); if (b.pos.y < y0 + 0.02) hitUp++; if (b.pos.y > M.cy(c1) + 4) break; }
      out.up = { y: +b.pos.y.toFixed(1), pk: m.pk, pc: m.pc === c1, stuck: hitUp };
      let hitDn = 0; for (let i = 0; i < 150; i++) { park(); b.vel.set(0, -5, 0); const y0 = b.pos.y; s.update(dt); if (b.pos.y > y0 - 0.02) hitDn++; if (b.pos.y < 3) break; }
      out.down = { y: +b.pos.y.toFixed(1), pk: m.pk, stuck: hitDn };
      b.reset(m.cellPos(solid, 3), 0);
      for (let i = 0; i < 90; i++) { park(); b.vel.y = Math.min(b.vel.y, -4); s.update(dt); }
      out.floor = +(b.pos.y - M.cy(solid)).toFixed(2);
      b.reset(m.cellPos(solid, 3), 0);
      for (let i = 0; i < 90; i++) { park(); b.vel.set(0, 6, 0); s.update(dt); }
      out.ceil = +(b.pos.y - M.cy(solid)).toFixed(2); out.crashed = pl.crashed;
    } else {   // idle: 사람은 먼 구석에 붙들어 둔다
      const cap = (o.sec || 200) / dt; let seen = 0;
      for (let i = 0; i < cap && m.state === "run"; i++) { tp(far()); step(1); if (o.role === "esc" && m.bots.some((a) => a.state === "chase")) seen++; }
      out.cells = new Set(m.bots.map((a) => a.cell)).size; out.chaseFrames = seen;
    }
    out.state = m.state; out.time = +m.time.toFixed(1); out.inWall = inWall; out.maxSpd = +maxSpd.toFixed(1); out.spd = m.S.spd; out.limit = m.S.time; out.moved = moved;
    out.got2 = m.got; out.caught = m.caught; out.escaped = m.escaped; out.lives = m.lives; out.open2 = m.open; out.need = m.S.need;
    out.res = m.result && { win: m.result.win, stars: m.result.stars, title: m.result.title, next: m.result.maze.next };
    const key = o.role === "esc" ? "mzE" : "mzC";
    out.rec = { st: records[`${key}:${o.n}`] | 0, t: +records[`${key}t:${o.n}`] || 0 };
    out.saved = Object.keys(localStorage).some((k) => (localStorage.getItem(k) || "").includes(`"${key}:${o.n}"`));   // 저장소에 실제로 쓰였는가
    if (o.show && m.result) { g.showResult(m.result); }
    return out;
  }, o);

  // 24단계 모두: 로드 · 경로 · 승리 · 기록
  const want = [2, 2, 3, 3, 3, 4, 4, 4, 5, 5, 5, 5];
  let maxCalls = 0, maxTris = 0, r;
  for (const role of ["esc", "chase"]) for (let n = 1; n <= 12; n++) {
    r = await run({ role, n, act: "win", q: "med", route: true, show: role === "esc" && n === 1 });
    maxCalls = Math.max(maxCalls, r.calls); maxTris = Math.max(maxTris, r.tris);
    const okMap = r.L === want[n - 1] && r.solvable && r.path > 0 && r.route.hit === 0 && r.route.vert >= r.L - 1 && r.leak === 0 && r.shafts.every((x) => x >= 2) && !r.spawnBlocked && !r.keyBlocked;
    const okWin = role === "esc"
      ? r.doorShut && r.got === r.keys && r.open && r.doorOff && r.lowExit === "run" && r.state === "done" && r.res && r.res.win && r.res.stars === 3 && r.res.next === (n < 12 ? n + 1 : null)
      : r.state === "done" && r.res && r.res.win && r.caught === r.need;
    chk(okMap && okWin && r.rec.st >= 1 && r.rec.t > 0 && r.saved && r.calls < 120 && r.tris < 150000,
      `${role === "esc" ? "탈출" : "추격"} ${n}: ${r.size} · 경로 ${r.path}걸음(층 이동 ${r.route.vert}, 막힘 ${r.route.hit}, 바닥 샘 ${r.leak}) · 통로 ${r.shafts.join("/")} · 열쇠 ${r.keys}개 ${r.keyLayers}개 층 · ${r.res ? r.res.title : r.state} 별 ${r.rec.st} 기록 ${r.rec.t}s · ${r.tris} tris / ${r.calls} calls`);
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

  // 드론 물리: 수직 통로 · 바닥 · 천장
  for (const n of [1, 12]) {
    r = await run({ role: "esc", n, act: "phys", q: "med" });
    chk(r.up.pk === 1 && r.up.pc && r.up.stuck <= 2 && r.down.pk === 0 && r.down.stuck <= 2, `물리 ${n}: 수직 통로 오르기 ${JSON.stringify(r.up)} · 내려가기 ${JSON.stringify(r.down)}`);
    chk(r.floor > 0 && r.floor < 1.5 && r.ceil < 9 && r.ceil > 6, `물리 ${n}: 층 바닥에 내려앉음(바닥 위 ${r.floor}m) · 천장에 막힘(바닥 위 ${r.ceil}m)`);
  }

  r = await run({ role: "esc", n: 3, act: "caught" });
  chk(r.state === "done" && r.res && r.res.win === false && r.lives === 0, `탈출 3: 잡힘 ${r.log.join(" → ")} → ${r.res && r.res.title}`);
  for (const n of [2, 7, 12]) {
    r = await run({ role: "esc", n, act: "idle", sec: 150, q: "med" });
    chk(r.inWall === 0 && r.cells >= 1 && r.moved >= 1, `탈출 ${n}: 150초 순찰(${r.state}, 목숨 ${r.lives}) — 벽·바닥 속 ${r.inWall}회, 층을 옮긴 추격자 ${r.moved}/${r.bots}, 최고 속도 ${r.maxSpd}m/s (설정 ${r.spd}) · 추격 상태 프레임 ${r.chaseFrames}`);
  }
  for (const n of [1, 6, 12]) {
    r = await run({ role: "chase", n, act: "idle", sec: 400 });
    chk(r.inWall === 0 && r.state === "done" && r.res.win === false && r.escaped === 2 && r.open2 && r.time >= 40 && r.moved >= 2, `추격 ${n}: 내버려 두면 열쇠 ${r.got2}/${r.keys} → 탈출 ${r.escaped} (${r.time}초, 제한 ${r.limit}) · 층을 옮긴 탈출자 ${r.moved}/${r.bots} · 벽·바닥 속 ${r.inWall}회 · 최고 ${r.maxSpd}m/s`);
  }

  // ── 6) 경기 화면 스크린숏 (HUD 포함)
  //  at: start 출발점 · key 열쇠 앞 · bot 상대 앞 · door 열린 문 앞 · shaft 수직 통로를 오르는 중(통로 가운데, 층 사이 바닥 높이) · under 통로 아래(위를 올려다봄) · over 통로 위(내려다봄)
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
    const yawTo = (dx, dz) => Math.atan2(-dx, -dz), side = (c) => M.nbrs(c, []).find((x) => M.lk(x) === M.lk(c));
    const put = (p, yaw) => { b.reset(p.clone(), yaw); hy = p.y; };
    if (o.at === "key") { const k = m.keys[o.i || 0], nb = side(k.c), p = m.cellPos(nb, 3).lerp(k.pos, 0.2); put(p, yawTo(k.pos.x - p.x, k.pos.z - p.z)); }
    if (o.at === "bot") { const a = m.bots[0], nb = side(a.cell), p = m.cellPos(nb, 3); put(p, yawTo(a.pos.x - p.x, a.pos.z - p.z)); }
    if (o.at === "door") { for (const k of m.keys) { b.pos.copy(k.pos); s.update(dt); } const p = m.cellPos(M.exit, 3); p.z += 4; put(p, 0); for (let i = 0; i < 30; i++) { hold(); s.update(dt); } }
    const k = Math.min(o.k || 0, M.L - 2), c = k * M.A + M.shafts[k][o.i || 0], nb = side(c), nb2 = side(c + M.A);
    if (o.at === "shaft") put(m.cellPos(c, 8.2), nb2 === undefined ? 0 : yawTo(M.cx(nb2) - M.cx(c), M.cz(nb2) - M.cz(c)));
    if (o.at === "under") { const p = m.cellPos(nb, 2.4).lerp(m.cellPos(c, 2.4), 0.25); put(p, yawTo(M.cx(c) - p.x, M.cz(c) - p.z)); if (!o.far) s.debugCam = { pos: [p.x, p.y, p.z], look: [M.cx(c), M.cy(c) + 12, M.cz(c)], fov: 80 }; }   // far: 조종사 시점 그대로 (옆 칸에서 본 통로)
    if (o.at === "over") { const p = m.cellPos(nb2, 5).lerp(m.cellPos(c + M.A, 5), 0.3); put(p, yawTo(M.cx(c) - p.x, M.cz(c) - p.z)); s.debugCam = { pos: [p.x, p.y, p.z], look: [M.cx(c), M.cy(c) + 4, M.cz(c)], fov: 80 }; }
    if (o.top) s.debugCam = { pos: [0, 150, 30], look: [0, 0, 0], fov: 60 };
    for (let i = 0; i < 6; i++) { hold(); s.update(dt); }
    g.hud.toasts.length = 0;
    s.render();
    return { cam: s.player.camMode, pk: m.pk };
  }, o);
  await view({ role: "esc", n: 1, at: "start" }); await shot("esc1-start");
  await view({ role: "esc", n: 4, at: "key" }); await shot("esc4-key");
  await view({ role: "esc", n: 4, at: "bot" }); await shot("esc4-chaser");
  await view({ role: "esc", n: 2, at: "door" }); await shot("esc2-door-open");
  await view({ role: "chase", n: 5, at: "bot" }); await shot("chase5-escaper");
  await view({ role: "esc", n: 8, at: "start", q: "low" }); await shot("esc8-low");
  // 1 · 6 · 12 단계, 탈출 · 추격: 수직 통로 (오르는 중 · 아래에서 올려다봄 · 위에서 내려다봄)
  for (const n of [1, 6, 12]) for (const role of ["esc", "chase"]) {
    const k = n === 1 ? 0 : n === 6 ? 1 : 3;
    await view({ role, n, at: "shaft", k }); await shot(`../maze3d-${role}${n}-shaft`);
    await view({ role, n, at: role === "esc" ? "under" : "over", k }); await shot(`../maze3d-${role}${n}-${role === "esc" ? "under" : "over"}`);
  }
  await view({ role: "chase", n: 12, at: "start" }); await shot("../maze3d-chase12-start");
  await view({ role: "esc", n: 6, at: "under", k: 0, far: 1 }); await shot("../maze3d-esc6-corridor");
  await view({ role: "esc", n: 12, at: "key", i: 2, q: "low" }); await shot("../maze3d-esc12-key-low");

  // 데스크톱 1280x720 (지도 자리 확인)
  await page.setViewportSize({ width: 1280, height: 720 }); await page.waitForTimeout(300);
  await view({ role: "chase", n: 9, at: "bot", q: "high" }); await shot("chase9-desktop");
  await view({ role: "esc", n: 12, at: "shaft", k: 2, q: "high" }); await shot("../maze3d-esc12-desktop");
  chk(!errs.length, `페이지 오류 없음${errs.length ? ": " + errs.slice(0, 5).join(" | ") : ""}`);
  await b.close();
  console.log(fails ? `실패 ${fails}` : "모두 통과");
  process.exit(fails ? 1 : 0);
})();
