// 미로찾기 점검 (탈출 · 추격)
//  1) 메뉴 길: 첫 페이지 → 미션 → 미로찾기 → 설정(역할 · 단계) → 뒤로 → 미션 목록
//  2) 탈출: 열쇠 줍기 → 문 열림 → 출구 승리 · 추격 드론에 잡힘(목숨 → 실패) · 사람 없이 돌려 추격 드론이 벽 속으로 들어가지 않는지
//  3) 추격: 탈출 드론 잡기 → 승리 · 내버려 두면 열쇠를 모아 빠져나감 → 패배 · 벽 속 검사
//  4) 삼각형 · 그리기 호출(보통 품질), 기록 저장, 페이지 오류, 844x390 터치 스크린숏 → tools/dev/shots/maze-*.png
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
  const shot = async (n) => { await page.screenshot({ path: path.join(SHOTS, `maze-${n}.png`) }); console.log(`  shot maze-${n}.png`); };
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

  // ── 2) · 3) 경기 (시간을 손으로 돌린다)
  const run = (o) => page.evaluate(async (o) => {
    const g = window.__game; g.ui.hide(); g.frame = () => {};
    const { settings, records } = await import("/js/config.js");
    if (o.q) { settings.quality = o.q; g.applyQuality(); }
    const { Session } = await import("/js/session.js");
    if (g.session) { g.session.dispose(); g.session = null; }
    const cfg = { mode: "maze", map: `maze${o.n}`, mazeRole: o.role, mazeLevel: o.n };
    g.lastCfg = cfg;
    const s = (g.session = new Session(g, cfg)); g.state = "play";
    const m = s.mode, w = s.world, pl = s.player, b = pl.body, dt = 1 / 30, out = { log: [] };
    for (let i = 0; i < 400 && m.state !== "run"; i++) s.update(dt);
    const info = g.renderer.info; info.autoReset = false; info.reset(); s.render(); out.calls = info.render.calls; out.tris = info.render.triangles; info.autoReset = true;
    out.spawnBlocked = w.col.blocked(m.home.pos.clone().setY(3), 1.2); out.keys = m.keys.length; out.bots = m.bots.length;
    out.keyBlocked = m.keys.filter((k) => w.col.blocked(k.pos, 1.5)).length;
    let inWall = 0, maxSpd = 0;
    const tp = (p, y) => { b.pos.set(p.x, y ?? p.y, p.z); b.vel.set(0, 0, 0); };
    const step = (n = 1) => { for (let i = 0; i < n && m.state === "run"; i++) { s.update(dt); for (const a of m.bots) if (a.on) { if (w.col.blocked(a.pos, 0.9)) inWall++; maxSpd = Math.max(maxSpd, a.vel.length()); } } };
    const far = () => (o.role === "esc" ? m.cellPos(m.lay.me, 2.2) : (m.pc = -1, m.Dp.fill(-1), m.exitPos.clone().setY(7.6)));   // 추격: 사람을 출구 방 천장에 붙여 두고 없는 셈 친다
    if (o.act === "win" && o.role === "esc") {
      out.doorShut = w.col.blocked(m.doorPos, 0.5);
      for (const k of m.keys) { tp(k.pos); step(2); }
      out.got = m.got; out.open = m.open; out.doorOff = !w.col.blocked(m.doorPos, 0.5);
      tp(m.exitPos); step(3);
    } else if (o.act === "caught") {
      out.lives0 = m.lives;
      for (let k = 0; k < 6 && m.state === "run"; k++) { const a = m.bots[0]; tp(a.pos); step(2); out.log.push(`lives ${m.lives}`); for (let i = 0; i < 100; i++) { tp(far()); step(1); } }
    } else if (o.act === "win" && o.role === "chase") {
      for (const a of m.bots) { if (m.state !== "run") break; tp(a.pos); step(2); }
    } else {   // idle: 사람은 먼 구석에 붙들어 둔다
      const cap = (o.sec || 200) / dt; let seen = 0;
      for (let i = 0; i < cap && m.state === "run"; i++) { tp(far()); step(1); if (o.role === "esc" && m.bots.some((a) => a.state === "chase")) seen++; }
      out.cells = new Set(m.bots.map((a) => a.cell)).size; out.chaseFrames = seen;
    }
    out.state = m.state; out.time = +m.time.toFixed(1); out.inWall = inWall; out.maxSpd = +maxSpd.toFixed(1); out.spd = m.S.spd;
    out.got2 = m.got; out.caught = m.caught; out.escaped = m.escaped; out.lives = m.lives; out.open2 = m.open;
    out.res = m.result && { win: m.result.win, stars: m.result.stars, title: m.result.title, next: m.result.maze.next };
    out.rec = { st: records[`${o.role === "esc" ? "mzE" : "mzC"}:${o.n}`] | 0 };
    if (o.show && m.result) { g.showResult(m.result); }
    return out;
  }, o);

  let r = await run({ role: "esc", n: 1, act: "win", q: "med", show: true });
  console.log(`  탈출 1 [med] 플레이어 시점 ${r.tris} tris / ${r.calls} calls`);
  chk(!r.spawnBlocked && !r.keyBlocked, "탈출 1: 출발점·열쇠가 벽 속이 아님");
  chk(r.doorShut && r.got === r.keys && r.open && r.doorOff, `탈출 1: 열쇠 ${r.got}/${r.keys} → 문 열림 (닫혀 있을 때 막힘 ${r.doorShut}, 열린 뒤 통과 ${r.doorOff})`);
  chk(r.state === "done" && r.res && r.res.win && r.res.stars === 3 && r.res.next === 2 && r.rec.st === 3, `탈출 1: 출구 승리 ${JSON.stringify(r.res)} · 기록 별 ${r.rec.st}`);
  await page.waitForTimeout(150);
  chk(await page.evaluate(() => !!document.querySelector('[data-a="mazenext"]') && !!document.querySelector('[data-a="mazemenu"]')), "결과 화면: 다음 단계 · 단계 목록 버튼");
  await shot("result");
  await click('[data-a="mazemenu"]'); s = await st();
  chk(s.screen === "setup" && s.mz && s.group === "mission", "단계 목록으로 → 설정 화면");
  chk(await page.evaluate(() => !document.querySelectorAll(".mazescr .mlv")[1].disabled), "2단계 열림");

  r = await run({ role: "esc", n: 3, act: "caught" });
  chk(r.state === "done" && r.res && r.res.win === false && r.lives === 0, `탈출 3: 잡힘 ${r.log.join(" → ")} → ${r.res && r.res.title}`);
  for (const n of [2, 7, 12]) {
    r = await run({ role: "esc", n, act: "idle", sec: 120, q: "med" });
    chk(r.inWall === 0 && r.cells >= 1, `탈출 ${n}: 120초 순찰(${r.state}, 목숨 ${r.lives}) — 벽 속 ${r.inWall}회, 최고 속도 ${r.maxSpd}m/s (설정 ${r.spd}) · ${r.tris} tris / ${r.calls} calls · 추격 상태 프레임 ${r.chaseFrames}`);
    chk(r.calls < 120 && r.tris < 150000, `탈출 ${n}: 그리기 호출·삼각형 적음`);
  }
  r = await run({ role: "chase", n: 1, act: "win" });
  chk(r.state === "done" && r.res && r.res.win && r.caught === 2, `추격 1: 잡기 ${r.caught} → ${JSON.stringify(r.res)}`);
  for (const n of [1, 6, 12]) {
    r = await run({ role: "chase", n, act: "idle", sec: 260 });
    chk(r.inWall === 0 && r.state === "done" && r.res.win === false && r.escaped === 2 && r.open2 && r.time >= 40, `추격 ${n}: 내버려 두면 열쇠 ${r.got2}/${r.keys} → 탈출 ${r.escaped} (${r.time}초, 제한 ${110 + n * 10}) · 벽 속 ${r.inWall}회 · 최고 ${r.maxSpd}m/s`);
  }

  // ── 4) 경기 화면 스크린숏 (HUD 포함)
  const view = (o) => page.evaluate(async (o) => {
    const g = window.__game; g.ui.hide(); g.frame = () => {};
    const { settings } = await import("/js/config.js"); settings.quality = o.q || "med"; g.applyQuality();
    const { Session } = await import("/js/session.js");
    if (g.session) { g.session.dispose(); g.session = null; }
    const s = (g.session = new Session(g, { mode: "maze", map: `maze${o.n}`, mazeRole: o.role, mazeLevel: o.n })); g.state = "play"; g._touchLayer(); g.hud.toasts.length = 0;
    const m = s.mode, b = s.player.body, dt = 1 / 30;
    for (let i = 0; i < 400 && m.state !== "run"; i++) s.update(dt);
    const hold = () => { b.pos.y = 3; b.vel.set(0, 0, 0); };
    for (let i = 0; i < 60; i++) { hold(); s.update(dt); }
    if (o.at === "key") { const k = m.keys[0], nb = m.M.nbrs(k.c, [])[0]; b.pos.set((m.M.cx(nb) * 0.8 + k.pos.x * 0.2), 3, (m.M.cz(nb) * 0.8 + k.pos.z * 0.2)); b.reset(b.pos.clone(), Math.atan2(-(k.pos.x - b.pos.x), -(k.pos.z - b.pos.z))); }
    if (o.at === "bot") { const a = m.bots[0], nb = m.M.nbrs(a.cell, [])[0]; b.reset(m.cellPos(nb, 3), Math.atan2(-(a.pos.x - m.M.cx(nb)), -(a.pos.z - m.M.cz(nb)))); }
    if (o.at === "door") { for (const k of m.keys) { b.pos.copy(k.pos); s.update(dt); } const c = m.M.exit; b.reset(m.cellPos(c, 3).add({ x: 0, y: 0, z: 4 }), 0); for (let i = 0; i < 30; i++) { hold(); s.update(dt); } }
    if (o.top) s.debugCam = { pos: [0, 150, 30], look: [0, 0, 0], fov: 60 };
    for (let i = 0; i < 4; i++) { hold(); s.update(dt); }
    s.render();
    return { cam: s.player.camMode };
  }, o);
  await view({ role: "esc", n: 1, at: "start" }); await shot("esc1-start");
  await view({ role: "esc", n: 4, at: "key" }); await shot("esc4-key");
  await view({ role: "esc", n: 4, at: "bot" }); await shot("esc4-chaser");
  await view({ role: "esc", n: 2, at: "door" }); await shot("esc2-door-open");
  await view({ role: "chase", n: 5, at: "bot" }); await shot("chase5-escaper");
  await view({ role: "esc", n: 8, at: "start", q: "low" }); await shot("esc8-low");

  // 데스크톱 1280x720 (지도 자리 확인)
  await page.setViewportSize({ width: 1280, height: 720 }); await page.waitForTimeout(300);
  await view({ role: "chase", n: 9, at: "bot", q: "high" }); await shot("chase9-desktop");
  chk(!errs.length, `페이지 오류 없음${errs.length ? ": " + errs.slice(0, 5).join(" | ") : ""}`);
  await b.close();
  console.log(fails ? `실패 ${fails}` : "모두 통과");
  process.exit(fails ? 1 : 0);
})();
