// HUD·터치 개편 점검 (돌파 작전, 터치 844x390):
//  1) 버튼을 길게 누르면 옮기기 → 끌어 놓은 자리가 저장되고 새로 불러와도 그대로, 길게 누르면 동작하지 않음
//  2) 짧게 누르면 동작 (회피 충전이 줄어든다)
//  3) 아이템은 왼쪽 칸 → 오른쪽 칸 순서로 들어가고, 칸을 누르면 그 아이템을 쓴다 (다른 칸은 제자리)
//  4) 구역을 확보해도 업그레이드 창이 저절로 열리지 않고, ⓟ 판을 누르면 열린다
//  사용: node tools/dev/hud2-check.cjs   (PORT 환경 변수, 기본 8770)
const { chromium } = require("playwright");
const PORT = process.env.PORT || 8770;
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  const errs = []; page.on("pageerror", (e) => errs.push(e.message));
  let fails = 0;
  const chk = (ok, msg) => { console.log(`${ok ? "✓" : "✗"} ${msg}`); if (!ok) fails++; };
  const start = async () => {
    await page.waitForFunction(() => !!window.__game, null, { timeout: 120000 });
    await page.evaluate(() => { const g = window.__game; if (g.ui.tut) g.ui.tut.onFlight = () => {}; g.startSession({ mode: "strike", map: "city", op: 1, difficulty: "normal" }); });
    await page.waitForFunction(() => !!window.__game.session && !document.getElementById("touch").hidden, null, { timeout: 90000 });
    // 시험 중에는 화면 그리기 대신 직접 한 걸음씩 (느린 소프트웨어 렌더링)
    await page.evaluate(() => { const g = window.__game, s = g.session; g.frame = () => {}; for (let i = 0; i < 400 && s.mode.state !== "run"; i++) s.update(1 / 30); window.__step = (n = 1) => { for (let i = 0; i < n; i++) s.update(1 / 30); }; });
  };
  const center = (sel) => page.evaluate((sel) => { const r = document.querySelector(sel).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, sel);
  // CDP 터치: 누르고(ms 동안) 옮겨서 놓기
  const cdp = await ctx.newCDPSession(page);
  const touch = async (type, x, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y, id: 1 }] });
  const press = async (p, ms, to) => {
    await touch("touchStart", p.x, p.y);
    await page.waitForTimeout(ms);
    if (to) for (let i = 1; i <= 8; i++) { await touch("touchMove", p.x + ((to.x - p.x) * i) / 8, p.y + ((to.y - p.y) * i) / 8); await page.waitForTimeout(20); }
    await touch("touchEnd");
    await page.waitForTimeout(50);
  };

  await page.goto(`http://localhost:${PORT}/index.html`);
  await page.evaluate(() => { try { const k = Object.keys(localStorage).find((x) => /settings|fpv/.test(x)); void k; } catch (_) {} });
  await start();
  await page.evaluate(async () => { const T = await import("/js/touchlayout.js"); T.resetTouchPos(); });

  // 1) 길게 눌러 옮기기 (회피 버튼) — 동작은 하지 않아야 한다
  const d0 = await center("#touch .b-dodge");
  const n0 = await page.evaluate(() => { const p = window.__game.session.mode.combat.player; window.__step(2); return p.dodgeN; });
  await press(d0, 750, { x: 420, y: 120 });
  const r1 = await page.evaluate(() => { window.__step(3); const C = window.__game.session.mode.combat; return { n: C.player.dodgeN, pos: (window.__game.ui && 0) || JSON.parse(JSON.stringify((window.__set || null))), q: window.__game.input.queue.slice() }; });
  const d1 = await center("#touch .b-dodge");
  const saved = await page.evaluate(async () => { const C = await import("/js/config.js"); return C.settings.touchPos && C.settings.touchPos.dodge; });
  chk(Math.abs(d1.x - 420) < 4 && Math.abs(d1.y - 120) < 4 && saved && Math.abs(saved.x - 420 / 844) < 0.01, `길게 눌러 옮김: 회피 버튼 (${Math.round(d0.x)},${Math.round(d0.y)}) → (${Math.round(d1.x)},${Math.round(d1.y)}) · 저장 ${JSON.stringify(saved)}`);
  chk(r1.n === n0, `길게 누름은 동작하지 않음: 회피 충전 ${n0} → ${r1.n}`);
  // 새로 불러와도 그 자리
  await page.reload();
  await start();
  const d2 = await center("#touch .b-dodge");
  chk(Math.abs(d2.x - 420) < 4 && Math.abs(d2.y - 120) < 4, `다시 불러온 뒤 위치 유지 (${Math.round(d2.x)},${Math.round(d2.y)})`);

  // 2) 짧게 누르면 동작
  const n2 = await page.evaluate(() => { window.__step(2); return window.__game.session.mode.combat.player.dodgeN; });
  await press(d2, 60);
  const n3 = await page.evaluate(() => { window.__step(2); return window.__game.session.mode.combat.player.dodgeN; });
  chk(n3 === n2 - 1, `짧게 누르면 회피: 충전 ${n2} → ${n3}`);
  // 스킬 버튼 짧게
  const sk = await page.evaluate(() => { const k = window.__game.session.mode.combat.skill; k.gauge = 100; window.__step(1); return !!k.active; });
  await press(await center("#touch .b-skill"), 60);
  const sk2 = await page.evaluate(() => { window.__step(2); return !!window.__game.session.mode.combat.skill.active; });
  chk(!sk && sk2, `짧게 누르면 스킬 발동: ${sk} → ${sk2}`);

  // 3) 아이템 칸
  const it = await page.evaluate(() => {
    const C = window.__game.session.mode.combat, p = C.player; p.items.length = 0; p.itemSlot = [];
    C.give(p, "shield"); const a = C.slots(p).slice(); C.give(p, "boost"); const b2 = C.slots(p).slice();
    const full = C.canTake(p, "emp"); window.__step(1);
    const btn = (k) => { const e = document.querySelector(`#touch .b-slot[data-act="slot${k}"]`); return { empty: e.classList.contains("empty"), ic: e.querySelector(".skic").textContent }; };
    return { a, b: b2, full, s0: btn(0), s1: btn(1) };
  });
  chk(it.a.join() === "shield," && it.b.join() === "shield,boost" && !it.full, `집은 순서대로 왼쪽 → 오른쪽 칸: ${JSON.stringify(it.a)} → ${JSON.stringify(it.b)} · 두 칸이 차면 더 못 집음 ${!it.full}`);
  chk(!it.s0.empty && !it.s1.empty && it.s0.ic === "◈" && it.s1.ic === "»", `칸 버튼 아이콘: 왼쪽 ${it.s0.ic} · 오른쪽 ${it.s1.ic}`);
  await press(await center('#touch .b-slot[data-act="slot1"]'), 60);
  const it2 = await page.evaluate(() => { window.__step(2); const C = window.__game.session.mode.combat, p = C.player, e = document.querySelector('#touch .b-slot[data-act="slot1"]'); return { v: C.slots(p), boostT: p.boostT, empty1: e.classList.contains("empty") }; });
  chk(it2.v.join() === "shield," && it2.boostT > 0 && it2.empty1, `오른쪽 칸을 누르면 부스터 사용 (boostT ${it2.boostT.toFixed(1)}), 왼쪽 실드는 제자리 ${JSON.stringify(it2.v)} · 오른쪽 칸 빈 원`);
  const it3 = await page.evaluate(() => { const C = window.__game.session.mode.combat, p = C.player; C.give(p, "emp"); return C.slots(p); });
  chk(it3.join() === "shield,emp", `빈 오른쪽 칸에 새 아이템: ${JSON.stringify(it3)}`);
  const it4 = await page.evaluate(() => { const g = window.__game, C = g.session.mode.combat, p = C.player; g.input.queue.push("item"); window.__step(2); return { v: C.slots(p), sh: p.shield > 0 }; });
  chk(it4.v.join() === ",emp" && it4.sh, `[아이템] 키는 왼쪽 칸부터: 실드 사용 → ${JSON.stringify(it4.v)}`);

  // 4) 업그레이드 창: 확보 뒤 저절로 열리지 않고, ⓟ 판을 누르면 열린다
  const up = await page.evaluate(() => {
    const m = window.__game.session.mode;
    m.phase = "fight"; for (const a of m.list) if (a.alive) { a.remoteKill = true; m.combat.kill(a, null); }
    m._cleared(); window.__step(3);
    return { auto: !!m.shop.open, phase: m.phase };
  });
  chk(!up.auto && up.phase === "rest", `구역 확보 → 업그레이드 창 저절로 ${up.auto ? "열림" : "안 열림"} (phase ${up.phase})`);
  await page.evaluate(() => { window.__game.session.render(); window.__step(1); window.__game.session.render(); window.__step(1); });
  const hit = await page.evaluate(() => { const h = document.querySelector(".aos-shop-hit"); const r = h.getBoundingClientRect(); return { show: h.style.display, x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width }; });
  await press(hit, 60);
  const op = await page.evaluate(() => { const m = window.__game.session.mode; const o = m.shop.open; const t0 = m.restAge; window.__step(30); return { o, held: Math.abs(m.restAge - t0) < 1e-6 }; });
  chk(hit.show === "block" && op.o && op.held, `ⓟ 판(${Math.round(hit.x)},${Math.round(hit.y)}, 폭 ${Math.round(hit.w)})을 누르면 열림 ${op.o} · 열린 동안 시간 멈춤 ${op.held}`);

  await page.evaluate(async () => { const T = await import("/js/touchlayout.js"); T.resetTouchPos(); });
  chk(!errs.length, `페이지 오류 ${errs.length ? errs.join(" | ") : "없음"}`);
  console.log(fails ? `실패 ${fails}건` : "모두 통과");
  await b.close();
  process.exit(fails ? 1 : 0);
})();
