// 돌파 작전 진행(맵마다 미션 1→15 · 목숨 7개 · 이어하기 1회) 시험 — js/modes/strikerun.js
//  새 맵 → 미션 1(출발 ⓟ 150뿐) → 강제 승리 → 저장: 미션 2 + ⓟ·업그레이드·목숨 그대로 → 목숨은 미션 사이에 채워지지 않음 · 목숨 구매는 7개까지
//  → 목숨 0: 이어하기(1회, 목숨 4개, 미션 시작 때의 ⓟ·업그레이드) → 또 0: 저장 삭제, 미션 1부터 · 옛 기록 옮기기 · 메뉴 단추(이어하기/처음부터)
//  사용: node tools/dev/strike-run-check.cjs   (SHOT_DIR=폴더 로 스크린샷 자리 지정)
const { chromium } = require("playwright");
const path = require("path");
const OUT = process.env.SHOT_DIR || "/tmp/claude-0/-home-user/1b458f86-960e-5244-bd16-d3566aa39a56/scratchpad/run";
(async () => {
  const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  const page = await b.newPage({ viewport: { width: 960, height: 540 } });
  const errs = []; page.on("pageerror", (e) => errs.push(e.message + " " + (e.stack || "").split("\n")[1]));
  await page.goto("http://localhost:8765/index.html");
  await page.waitForFunction(() => !!window.__game, null, { timeout: 30000 });
  let fails = 0;
  const say = (r) => { for (const [ok, t] of r) { console.log(`${ok ? "✓" : "✗"} ${t}`); if (!ok) fails++; } };
  // 공통 도구: 세션 만들기 · 내 기체 격추 · 강제 승리
  await page.evaluate(async () => {
    const g = window.__game; g.frame = () => {}; g.ui.hide();
    const { Session } = await import("/js/session.js"), R = await import("/js/modes/strikerun.js"), C = await import("/js/config.js");
    const T = (window.T = { R, C, out: [] });
    T.chk = (ok, t) => T.out.push([!!ok, t]);
    T.flush = () => T.out.splice(0);
    T.raw = (map) => C.records[`strikeRun:${map}`];
    T.start = (cfg) => { if (g.session) { g.session.dispose(); g.session = null; } const s = (g.session = new Session(g, (g.lastCfg = cfg))); g.state = "play"; for (let i = 0; i < 400 && s.mode.state !== "run"; i++) s.update(1 / 30); return s.mode; };
    T.run = (map) => T.start({ mode: "strike", variant: "strike", map, run: true, dda: false });
    T.step = (n = 1) => { const s = g.session; for (let i = 0; i < n && s && s.mode.state !== "done"; i++) s.update(1 / 30); };
    T.die = () => { const m = g.session.mode, me = m.me; m.combat.kill(me, null); for (let i = 0; i < 300 && !me.alive && m.lives > 0; i++) T.step(); };
    T.win = () => { const m = g.session.mode; m.bossDead = true; m._end(); return g.ui._lastStrike; };
    T.fail = () => { const m = g.session.mode; for (let i = 0; i < 600 && m.state !== "done"; i++) T.step(); return g.ui._lastStrike; };
    T.menu = (map) => { if (g.session) { g.session.dispose(); g.session = null; } g.state = "menu"; Object.assign(g.ui.sel, { mode: "survival", svType: "strike", variant: "strike", party: "solo", map }); g.ui.show("setup"); return [...document.querySelectorAll(".startbar button")].map((x) => x.textContent.trim()); };
    for (const k of Object.keys(C.records)) if (/^strike(Run|Op):/.test(k)) delete C.records[k];
    C.save();
  });
  // 1) 새 맵: 메뉴에는 시작 단추 하나 · 미션 1은 출발 ⓟ 150 · 목숨 7
  say(await page.evaluate(() => {
    const { T } = window, btn = T.menu("city");
    T.chk(btn.length === 1 && /미션 1 시작/.test(btn[0]), `저장 없음 → 메뉴 단추: ${JSON.stringify(btn)}`);
    const m = T.run("city"), me = m.me;
    T.chk(m.op.n === 1 && m.runOn && Math.floor(me.aos.pts) === T.R.M1_PTS && m.lives === 7 && Object.values(me.aos.up).every((v) => v === 0), `미션 1 시작: 미션 ${m.op.n} · ⓟ ${me.aos.pts} · 목숨 ${m.lives} · 업그레이드 없음`);
    T.chk(T.raw("city") === undefined, "미션 1을 시작만 해서는 저장이 생기지 않는다");
    T.die(); T.die();
    const s1 = T.raw("city");
    T.chk(m.lives === 5 && s1 && s1.m === 1 && s1.lives === 5 && s1.pts === 150, `목숨 2개 잃음 → 바로 저장: ${JSON.stringify(s1)}`);
    me.aos.pts = 777; const k = Object.keys(me.aos.up); me.aos.up[k[0]] = 3; me.aos.up[k[1]] = 2;
    const r = T.win(), s2 = T.R.loadRun("city");
    T.chk(r && r.win && r.next === 2 && r.run && !r.cont, `미션 1 승리 → 결과: 다음 미션 ${r && r.next}`);
    T.chk(s2 && s2.m === 2 && s2.pts === 777 && s2.up[k[0]] === 3 && s2.up[k[1]] === 2 && s2.lives === 5 && s2.cont === 0, `저장: ${JSON.stringify(s2)}`);
    T.chk(T.C.records["strikeOp:city"] === 1, `깬 미션 기록 strikeOp:city = ${T.C.records["strikeOp:city"]}`);
    T.k = k; return T.flush();
  }));
  // 2) 미션 2: ⓟ·업그레이드·목숨 그대로 (보급 없음 · 목숨 안 채움) → 1개 잃고 승리 → 미션 3은 목숨 4
  say(await page.evaluate(() => {
    const { T } = window, k = T.k, btn = T.menu("city");
    T.chk(btn.length === 2 && btn[0] === "처음부터" && /이어하기 \(미션 2\)/.test(btn[1]), `저장 있음 → 메뉴 단추: ${JSON.stringify(btn)}`);
    let m = T.run("city"), me = m.me;
    T.chk(m.op.n === 2 && Math.floor(me.aos.pts) === 777 && me.aos.up[k[0]] === 3 && me.aos.up[k[1]] === 2 && m.lives === 5, `미션 2 시작: 미션 ${m.op.n} · ⓟ ${me.aos.pts} · 목숨 ${m.lives} · ${k[0]} ${me.aos.up[k[0]]}`);
    T.chk(window.__game.session.cfg.difficulty === T.R.RUN_DIFF[1], `난이도 ${window.__game.session.cfg.difficulty}`);
    T.die(); me.aos.pts = 900; T.win();
    m = T.run("city"); me = m.me;
    T.chk(m.op.n === 3 && m.lives === 4 && Math.floor(me.aos.pts) === 900, `미션 3 시작: 목숨 ${m.lives} (채워지지 않음) · ⓟ ${me.aos.pts}`);
    // 목숨 구매: 500ⓟ, 7개까지 — 산 목숨은 미션을 깨야 저장
    me.aos.pts = 5000; let n = 0; while (m.buyLife() && n < 10) n++;
    T.chk(m.lives === 7 && n === 3 && Math.floor(me.aos.pts) === 3500, `목숨 구매 ${n}번 → 목숨 ${m.lives} (최대 7) · ⓟ ${me.aos.pts}`);
    T.chk(T.R.loadRun("city").lives === 4 && T.R.loadRun("city").pts === 900, `미션 도중 저장은 시작 때 그대로: ${JSON.stringify(T.R.loadRun("city"))}`);
    return T.flush();
  }));
  // 3) 목숨 0 → 이어하기(1회): 미션 3 처음(ⓟ 900·업그레이드 그대로), 목숨 4
  say(await page.evaluate(() => {
    const { T } = window, m = window.__game.session.mode, me = m.me;
    me.aos.pts = 0; for (let i = 0; i < 7 && m.lives > 0; i++) T.die();
    const r = T.fail(), s = T.raw("city");
    T.chk(m.lives === 0 && r && !r.win && r.cont === "cont", `목숨 0 → 실패 결과: cont=${r && r.cont}`);
    T.chk(s && s.m === 3 && s.pts === 900 && s.lives === 4 && s.cont === 1 && s.up[T.k[0]] === 3 && !s.dead, `저장: ${JSON.stringify(s)}`);
    const btn = [...document.querySelectorAll(".box .list button")].map((x) => x.textContent.trim());
    T.chk(btn.includes("이어하기 (1회)") && !btn.some((x) => /다시 하기|미션 1부터/.test(x)), `실패 화면 단추: ${JSON.stringify(btn)}`);
    return T.flush();
  }));
  await page.screenshot({ path: path.join(OUT, "fail-continue.png") });
  // 4) 이어하기 → 미션 3, 목숨 4 → 또 목숨 0: 저장 삭제 · '미션 1부터'
  say(await page.evaluate(() => {
    const { T } = window; window.__game.ui.hide();
    let m = T.run("city"), me = m.me;
    T.chk(m.op.n === 3 && m.lives === 4 && Math.floor(me.aos.pts) === 900 && m.cont === 1, `이어하기: 미션 ${m.op.n} · 목숨 ${m.lives} · ⓟ ${me.aos.pts}`);
    me.aos.pts = 0; for (let i = 0; i < 7 && m.lives > 0; i++) T.die();
    const r = T.fail();
    T.chk(r && r.cont === "over" && T.raw("city") === 0 && T.R.loadRun("city") === null, `두 번째 전멸: cont=${r && r.cont} · 저장 ${JSON.stringify(T.raw("city"))}`);
    const btn = [...document.querySelectorAll(".box .list button")].map((x) => x.textContent.trim());
    T.chk(btn.includes("미션 1부터") && !btn.includes("이어하기 (1회)"), `실패 화면 단추: ${JSON.stringify(btn)}`);
    return T.flush();
  }));
  await page.screenshot({ path: path.join(OUT, "fail-over.png") });
  say(await page.evaluate(() => {
    const { T } = window; window.__game.ui.hide();
    const btn = T.menu("city"); T.chk(btn.length === 1 && /미션 1 시작/.test(btn[0]), `진행이 끝난 뒤 메뉴: ${JSON.stringify(btn)}`);
    const m = T.run("city");
    T.chk(m.op.n === 1 && m.lives === 7 && Math.floor(m.me.aos.pts) === 150 && Object.values(m.me.aos.up).every((v) => v === 0), `다시 미션 1: ⓟ ${m.me.aos.pts} · 목숨 ${m.lives}`);
    // 목숨 0인 채로 나가기(부활 대기 중): 다음에 불러올 때 실패로 처리 → 이어하기를 쓴 것으로
    m.me.aos.pts = 500; for (let i = 0; i < 7 && m.lives > 0; i++) T.die();
    T.chk(m.reviveWait > 0 && T.raw("city").dead === 1, `목숨 0 · 부활 대기 ${m.reviveWait.toFixed(1)}초 · 저장 dead=${T.raw("city").dead}`);
    const ok = m.selfRevive(); T.chk(ok && m.lives === 1 && !T.raw("city").dead && T.raw("city").lives === 1, `200ⓟ 부활 → 목숨 ${m.lives} · 저장 ${JSON.stringify(T.raw("city"))}`);
    T.die(); const s0 = T.raw("city"); T.chk(m.lives === 0 && s0.dead === 1, "다시 목숨 0 (부활 대기)");
    const s = T.R.loadRun("city");
    T.chk(s && s.m === 1 && s.lives === 4 && s.cont === 1 && s.pts === 150, `그대로 나갔다 오면: ${JSON.stringify(s)}`);
    return T.flush();
  }));
  // 5) 옛 기록 옮기기: strikeOp:canyon = 8 → 이어하기 (미션 9) · 처음부터(두 번 눌러 확인)
  say(await page.evaluate(() => {
    const { T } = window; T.C.records["strikeOp:canyon"] = 8; T.C.records["strikeOp:island"] = 15; delete T.C.records["strikeRun:canyon"];
    const btn = T.menu("canyon"), s = T.raw("canyon");
    T.chk(s && s.m === 9 && s.lives === 7 && s.cont === 0 && s.pts === 3000, `옛 기록(작전 8까지) → ${JSON.stringify(s)}`);
    T.chk(btn.length === 2 && /이어하기 \(미션 9\)/.test(btn[1]), `메뉴 단추: ${JSON.stringify(btn)}`);
    T.chk(/미션 9 · 폐허 교전/.test(document.querySelector(".pane").textContent), "메뉴 미션 이름표: 미션 9 · 폐허 교전");
    T.chk(T.R.loadRun("island") === null && T.R.runMission("island") === 1, "옛 기록 15(모두 깸) → 진행 없음, 미션 1부터");
    const g = T.R.guestCarry("city", 6), g2 = T.R.guestCarry("canyon", 9);
    T.chk(g.pts === 1700 && g.lives === 7 && g2.pts === 3000, `협동 손님: 진행이 뒤처지면 따라잡기 ⓟ ${g.pts} · 같은 미션이면 내 ⓟ ${g2.pts}`);
    return T.flush();
  }));
  await page.evaluate(() => document.querySelector(".startbar").scrollIntoView({ block: "end" }));
  await page.screenshot({ path: path.join(OUT, "menu-continue-new.png") });
  await page.click('.startbar [data-a="strikenew"]');
  say(await page.evaluate(() => { const { T } = window, t = document.querySelector('.startbar [data-a="strikenew"]').textContent; T.chk(/지우고 처음부터\?/.test(t) && T.raw("canyon"), `처음부터 한 번: "${t}" (아직 지우지 않음)`); return T.flush(); }));
  await page.screenshot({ path: path.join(OUT, "menu-new-confirm.png") });
  await page.click('.startbar [data-a="strikenew"]');
  await page.waitForFunction(() => window.__game.session && window.__game.session.mode && window.__game.state === "play", null, { timeout: 120000 });
  say(await page.evaluate(() => {
    const { T } = window, m = window.__game.session.mode;
    T.chk(T.raw("canyon") === 0 && m.op.n === 1 && m.runOn && m.lives === 7 && Math.floor(m.me.aos.pts) === 150, `처음부터 두 번: 저장 삭제 · 미션 ${m.op.n} · 목숨 ${m.lives} · ⓟ ${m.me.aos.pts}`);
    // 6) 시험·개발용 길: { mode, map, op } 는 그 미션을 바로 (저장을 읽지도 쓰지도 않는다)
    const before = JSON.stringify(T.raw("city")), d = T.start({ mode: "strike", map: "city", op: 5, difficulty: "normal" });
    T.die();
    T.chk(d.op.n === 5 && !d.runOn && d.lives === 6 && JSON.stringify(T.raw("city")) === before, `op 지정: 미션 ${d.op.n} · 진행 저장 건드리지 않음`);
    // 미션 15 승리 → 진행 끝
    T.R.saveRun("city", { m: 15, pts: 100, up: {}, lives: 2, cont: 1 });
    const z = T.run("city"); const r = T.win();
    T.chk(z.op.n === 15 && r.done && !r.next && T.raw("city") === 0, `미션 15 승리 → 진행 끝 (저장 ${JSON.stringify(T.raw("city"))})`);
    for (const k of Object.keys(T.C.records)) if (/^strike(Run|Op):/.test(k)) delete T.C.records[k];
    T.C.save();
    return T.flush();
  }));
  console.log(`\n실패 ${fails}건 · ${errs.length ? "페이지 오류: " + errs.join(" | ") : "페이지 오류 없음"}`);
  await b.close();
  process.exit(fails || errs.length ? 1 : 0);
})();
