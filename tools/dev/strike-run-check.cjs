// 돌파 작전 캠페인 진행(지구 → 기계제국 → 에일, 캠페인마다 미션 1→30 · 목숨 5개 · 이어하기 1회) 시험 — js/modes/strikerun.js
//  캠페인 셋·잠금·미션→맵 표 → 새 캠페인 → 미션 1(출발 ⓟ 150뿐) → 강제 승리 → 저장: 미션 2 + ⓟ·업그레이드·목숨 그대로 → 목숨은 미션 사이에 채워지지 않음 · 목숨 구매는 7개까지
//  → 목숨 0: 이어하기(1회, 목숨 3개, 미션 시작 때의 ⓟ·업그레이드) → 또 0: 저장 삭제, 미션 1부터 · 옛 기록 옮기기 · 메뉴 단추(이어하기/처음부터) · 미션 15 승리 → 다음 캠페인 열림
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
    T.raw = (c) => C.records[`strikeCamp:${c}`];
    T.start = (cfg) => { if (g.session) { g.session.dispose(); g.session = null; } const s = (g.session = new Session(g, (g.lastCfg = cfg))); g.state = "play"; for (let i = 0; i < 400 && s.mode.state !== "run"; i++) s.update(1 / 30); return s.mode; };
    T.run = (camp) => T.start({ mode: "strike", variant: "strike", camp, run: true, dda: false });
    T.step = (n = 1) => { const s = g.session; for (let i = 0; i < n && s && s.mode.state !== "done"; i++) s.update(1 / 30); };
    T.die = () => { const m = g.session.mode, me = m.me; for (let i = 0; i < 300 && !me.alive; i++) T.step(); m.combat.kill(me, null); for (let i = 0; i < 300 && !me.alive && m.lives > 0; i++) T.step(); };
    T.shown = () => { const s = g.session; for (let i = 0; i < 80 && !s.resultShown; i++) s.update(1 / 30); return s.mode.result && s.mode.result.strike; };   // 결과 화면까지
    T.win = () => { const m = g.session.mode; m.bossDead = true; m._end(); return T.shown(); };
    T.fail = () => { const m = g.session.mode; for (let i = 0; i < 600 && m.state !== "done"; i++) T.step(); return T.shown(); };
    T.menu = (camp) => { if (g.session) { g.session.dispose(); g.session = null; } g.state = "menu"; Object.assign(g.ui.sel, { mode: "survival", svType: "strike", variant: "strike", party: "solo", camp }); g.ui.show("setup"); return [...document.querySelectorAll(".startbar button")].map((x) => x.textContent.trim()); };
    for (const k of Object.keys(C.records)) if (/^strike(Camp|CampOp|Op|Act2):/.test(k)) delete C.records[k];
    C.save();
  });
  // 0) 캠페인 셋 · 진영의 맵(보스 테마 표) · 미션→맵 표 · 잠금
  {
    const r = await page.evaluate(async () => {
      const { T } = window, R = T.R, { strikeMapId } = await import("/js/maps/stagevar.js"), { MAPS } = await import("/js/maps/index.js");
      const rows = R.CAMPS.map((c) => { const L = R.campMaps(c.id), t = R.campTable(c.id);
        T.chk(t.length === 30 && L.every((m) => t.includes(m)) && t.every((m) => L.includes(m)), `${c.name}: 맵 ${L.length}개 모두 한 번 이상 (${L.join(" ")})`);
        T.chk(t.every((m, i) => !!MAPS[strikeMapId(m, i + 1)]) && t.every((m, i) => i === 0 || m !== t[i - 1]), `${c.name}: 미션마다 불러올 맵이 있고 같은 맵이 잇달아 나오지 않음`);
        return `[${c.name} ×체력 ${c.hp} ×적 수 ${c.cnt}] ` + t.map((m, i) => `${i + 1}:${strikeMapId(m, i + 1)}`).join(" "); });
      T.chk(R.CAMPS.map((c) => c.id).join() === "earth,machine,ail", "캠페인 셋: 지구 · 기계제국 · 에일");
      T.chk(R.campOpen("earth") && !R.campOpen("machine") && !R.campOpen("ail"), "처음: 지구만 열림");
      const earth = R.campTable("earth"); T.chk([6, 7].every((n) => /_r2$/.test(strikeMapId(earth[n - 1], n))), `지구 미션 6·7(지하)은 실내 지역 맵: ${strikeMapId(earth[5], 6)} · ${strikeMapId(earth[6], 7)}`);
      T.menu("earth");
      const cards = [...document.querySelectorAll('[data-k="camp"]')].map((x) => `${(x.querySelector(".nm, .hn, b") || x).textContent.trim()}${x.disabled ? "(잠김)" : ""}${x.classList.contains("sel") ? "(선택)" : ""}`);
      T.chk(cards.length === 3 && /지구\(선택\)/.test(cards[0]) && /잠김/.test(cards[1]) && /잠김/.test(cards[2]) && !document.querySelector('[data-k="map"]'), `메뉴: 캠페인 카드 ${JSON.stringify(cards)} · 맵 고르기 없음`);
      return { rows, out: T.flush() };
    });
    console.log(r.rows.join("\n")); say(r.out);
  }
  await page.evaluate(() => document.querySelector('[data-k="camp"]').scrollIntoView({ block: "start" }));
  await page.screenshot({ path: path.join(OUT, "menu-campaigns-new.png") });
  // 1) 새 캠페인: 메뉴에는 시작 단추 하나 · 미션 1은 출발 ⓟ 150 · 목숨 7
  say(await page.evaluate(() => {
    const { T } = window, btn = T.menu("earth");
    T.chk(btn.length === 1 && /미션 1 시작/.test(btn[0]), `저장 없음 → 메뉴 단추: ${JSON.stringify(btn)}`);
    const m = T.run("earth"), me = m.me, s = window.__game.session;
    T.chk(m.op.n === 1 && m.runOn && Math.floor(me.aos.pts) === T.R.M1_PTS && m.lives === 5 && Object.values(me.aos.up).every((v) => v === 0), `미션 1 시작: 미션 ${m.op.n} · ⓟ ${me.aos.pts} · 목숨 ${m.lives} · 업그레이드 없음`);
    T.chk(s.cfg.map === T.R.campMap("earth", 1) && s.map.id === "city_r1", `미션 1의 맵: ${s.cfg.map} → ${s.map.id}`);
    T.chk(T.raw("earth") === undefined, "미션 1을 시작만 해서는 저장이 생기지 않는다");
    T.die(); T.die();
    const s1 = T.raw("earth");
    T.chk(m.lives === 3 && s1 && s1.m === 1 && s1.lives === 3 && s1.pts === 150, `목숨 2개 잃음 → 바로 저장: ${JSON.stringify(s1)}`);
    me.aos.pts = 777; const k = Object.keys(me.aos.up); me.aos.up[k[0]] = 3; me.aos.up[k[1]] = 2;
    const r = T.win(), s2 = T.R.loadRun("earth");
    T.chk(r && r.win && r.next === 2 && r.run && !r.cont, `미션 1 승리 → 결과: 다음 미션 ${r && r.next}`);
    T.chk(s2 && s2.m === 2 && s2.pts === 777 && s2.up[k[0]] === 3 && s2.up[k[1]] === 2 && s2.lives === 3 && s2.cont === 0, `저장: ${JSON.stringify(s2)}`);
    T.chk(T.C.records["strikeCampOp:earth"] === 1, `깬 미션 기록 strikeCampOp:earth = ${T.C.records["strikeCampOp:earth"]}`);
    const btn2 = [...document.querySelectorAll(".box .list button")].map((x) => x.textContent.replace(/\s+/g, " ").trim());
    T.chk(btn2.some((x) => /^다음: 미션 2 · 외곽 교란/.test(x)) && !btn2.includes("다시 하기"), `승리 화면 단추: ${JSON.stringify(btn2)}`);
    T.k = k; return T.flush();
  }));
  // 2) 미션 2: 다른 맵 · ⓟ·업그레이드·목숨 그대로 (보급 없음 · 목숨 안 채움) → 1개 잃고 승리 → 미션 3은 목숨 4
  say(await page.evaluate(() => {
    const { T } = window, k = T.k; window.__game.ui.hide(); const btn = T.menu("earth");
    T.chk(btn.length === 2 && btn[0] === "처음부터" && /이어하기 \(미션 2\)/.test(btn[1]), `저장 있음 → 메뉴 단추: ${JSON.stringify(btn)}`);
    let m = T.run("earth"), me = m.me;
    T.chk(m.op.n === 2 && Math.floor(me.aos.pts) === 777 && me.aos.up[k[0]] === 3 && me.aos.up[k[1]] === 2 && m.lives === 3, `미션 2 시작: 미션 ${m.op.n} · ⓟ ${me.aos.pts} · 목숨 ${m.lives} · ${k[0]} ${me.aos.up[k[0]]}`);
    T.chk(window.__game.session.cfg.difficulty === T.R.RUN_DIFF[1] && window.__game.session.cfg.map === T.R.campMap("earth", 2) && window.__game.session.cfg.map !== T.R.campMap("earth", 1), `난이도 ${window.__game.session.cfg.difficulty} · 맵 ${window.__game.session.map.id}`);
    T.die(); me.aos.pts = 900; T.win();
    m = T.run("earth"); me = m.me;
    T.chk(m.op.n === 3 && m.lives === 2 && Math.floor(me.aos.pts) === 900, `미션 3 시작: 목숨 ${m.lives} (채워지지 않음) · ⓟ ${me.aos.pts} · 맵 ${window.__game.session.map.id}`);
    // 목숨 구매: 1000ⓟ, 5개까지 — 산 목숨은 미션을 깨야 저장
    me.aos.pts = 5000; let n = 0; while (m.buyLife() && n < 10) n++;
    T.chk(m.lives === 5 && n === 3 && Math.floor(me.aos.pts) === 2000, `목숨 구매 ${n}번 → 목숨 ${m.lives} (최대 5) · ⓟ ${me.aos.pts}`);
    T.chk(T.R.loadRun("earth").lives === 5 && T.R.loadRun("earth").pts === 2000, `산 목숨과 ⓟ는 함께 바로 저장: ${JSON.stringify(T.R.loadRun("earth"))}`);
    return T.flush();
  }));
  // 3) 목숨 0 → 이어하기(1회): 미션 3 처음(ⓟ 900·업그레이드 그대로), 목숨 4
  say(await page.evaluate(() => {
    const { T } = window, m = window.__game.session.mode, me = m.me;
    me.aos.pts = 0; for (let i = 0; i < 7 && m.lives > 0; i++) T.die();
    const r = T.fail(), s = T.raw("earth");
    T.chk(m.lives === 0 && r && !r.win && r.cont === "cont", `목숨 0 → 실패 결과: cont=${r && r.cont}`);
    T.chk(s && s.m === 3 && s.pts === 0 && s.lives === 3 && s.cont === 1 && s.up[T.k[0]] === 3 && !s.dead, `저장: ${JSON.stringify(s)}`);
    const btn = [...document.querySelectorAll(".box .list button")].map((x) => x.textContent.replace(/\s+/g, " ").trim());
    T.chk(btn.includes("이어하기 (1회)") && !btn.some((x) => /다시 하기|미션 1부터/.test(x)), `실패 화면 단추: ${JSON.stringify(btn)}`);
    return T.flush();
  }));
  await page.evaluate(() => { const x = document.querySelector(".box .list"); if (x) x.scrollIntoView({ block: "end" }); });
  await page.screenshot({ path: path.join(OUT, "fail-continue.png") });
  // 4) 이어하기 → 미션 3, 목숨 4 → 또 목숨 0: 저장 삭제 · '미션 1부터'
  say(await page.evaluate(() => {
    const { T } = window; window.__game.ui.hide();
    let m = T.run("earth"), me = m.me;
    T.chk(m.op.n === 3 && m.lives === 3 && Math.floor(me.aos.pts) === 0 && m.cont === 1, `이어하기: 미션 ${m.op.n} · 목숨 ${m.lives} (3개) · ⓟ ${me.aos.pts}`);
    me.aos.pts = 0; for (let i = 0; i < 7 && m.lives > 0; i++) T.die();
    const r = T.fail();
    T.chk(r && r.cont === "over" && T.raw("earth") === 0 && T.R.loadRun("earth") === null, `두 번째 전멸: cont=${r && r.cont} · 저장 ${JSON.stringify(T.raw("earth"))}`);
    const btn = [...document.querySelectorAll(".box .list button")].map((x) => x.textContent.replace(/\s+/g, " ").trim());
    T.chk(btn.includes("미션 1부터") && !btn.includes("이어하기 (1회)"), `실패 화면 단추: ${JSON.stringify(btn)}`);
    return T.flush();
  }));
  await page.evaluate(() => { const x = document.querySelector(".box .list"); if (x) x.scrollIntoView({ block: "end" }); });
  await page.screenshot({ path: path.join(OUT, "fail-over.png") });
  say(await page.evaluate(() => {
    const { T } = window; window.__game.ui.hide();
    const btn = T.menu("earth"); T.chk(btn.length === 1 && /미션 1 시작/.test(btn[0]), `진행이 끝난 뒤 메뉴: ${JSON.stringify(btn)}`);
    const m = T.run("earth");
    T.chk(m.op.n === 1 && m.lives === 5 && Math.floor(m.me.aos.pts) === 150 && Object.values(m.me.aos.up).every((v) => v === 0), `다시 미션 1: ⓟ ${m.me.aos.pts} · 목숨 ${m.lives}`);
    // 목숨 0인 채로 나가기(부활 대기 중): 다음에 불러올 때 실패로 처리 → 이어하기를 쓴 것으로
    m.me.aos.pts = 1500; for (let i = 0; i < 7 && m.lives > 0; i++) T.die();
    T.chk(m.reviveWait > 0 && T.raw("earth").dead === 1, `목숨 0 · 부활 대기 ${m.reviveWait.toFixed(1)}초 · 저장 dead=${T.raw("earth").dead}`);
    const ok = m.selfRevive(); T.chk(ok && m.lives === 1 && !T.raw("earth").dead && T.raw("earth").lives === 1, `1000ⓟ 부활 → 목숨 ${m.lives} · 저장 ${JSON.stringify(T.raw("earth"))}`);
    T.die(); const s0 = T.raw("earth"); T.chk(m.lives === 0 && s0.dead === 1, "다시 목숨 0 (부활 대기)");
    const s = T.R.loadRun("earth");
    T.chk(s && s.m === 1 && s.lives === 3 && s.cont === 1 && s.pts === 500, `그대로 나갔다 오면: ${JSON.stringify(s)}`);
    return T.flush();
  }));
  // 5) 옛 기록 옮기기: 지구 맵들 가운데 가장 멀리 간 것(canyon 작전 8) → 지구 미션 9 · 기계제국 맵 하나가 15 → 기계제국 완료 → 에일 열림
  say(await page.evaluate(() => {
    const { T } = window, rec = T.C.records;
    for (const k of Object.keys(rec)) if (/^strike(Camp|CampOp|Op|Act2):/.test(k)) delete rec[k];
    rec["strikeOp:city"] = 3; rec["strikeOp:canyon"] = 8; rec["strikeOp:vault"] = 15; rec["strikeOp:aildune"] = 2;
    const btn = T.menu("earth"), s = T.raw("earth");
    T.chk(s && s.m === 9 && s.lives === 5 && s.cont === 0 && s.pts === 3000 && rec["strikeCampOp:earth"] === 8, `옛 기록(city 3 · canyon 8) → 지구 ${JSON.stringify(s)} · 깬 미션 ${rec["strikeCampOp:earth"]}`);
    T.chk(btn.length === 2 && /이어하기 \(미션 9\)/.test(btn[1]), `메뉴 단추: ${JSON.stringify(btn)}`);
    T.chk(/미션 9 · 폐허 교전/.test(document.body.textContent), "메뉴 미션 이름표: 미션 9 · 폐허 교전");
    T.chk(T.R.campDone("machine") === 15 && T.R.loadRun("machine").m === 16 && T.R.campOpen("machine") && T.R.campOpen("ail"), "옛 기록 vault 15 → 기계제국 완료(진행 없음, 미션 1부터) · 에일 열림");
    const a = T.R.loadRun("ail"); T.chk(a && a.m === 3 && a.pts === 600, `옛 기록 aildune 2 → 에일 ${JSON.stringify(a)}`);
    const cards = [...document.querySelectorAll('[data-k="camp"]')].map((x) => `${(x.querySelector(".nm, .hn, b") || x).textContent.trim()} ${(x.querySelector(".ds, .hd, small") || x).textContent.trim()}${x.disabled ? " (잠김)" : ""}`);
    T.chk(cards.length === 3 && !cards.some((x) => /잠김/.test(x)), `캠페인 카드: ${JSON.stringify(cards)}`);
    return T.flush();
  }));
  await page.evaluate(() => document.querySelector(".startbar").scrollIntoView({ block: "end" }));
  await page.screenshot({ path: path.join(OUT, "menu-continue-new.png") });
  await page.click('.startbar [data-a="strikenew"]');
  say(await page.evaluate(() => { const { T } = window, t = document.querySelector('.startbar [data-a="strikenew"]').textContent; T.chk(/지우고 처음부터\?/.test(t) && T.raw("earth"), `처음부터 한 번: "${t}" (아직 지우지 않음)`); return T.flush(); }));
  await page.screenshot({ path: path.join(OUT, "menu-new-confirm.png") });
  await page.click('.startbar [data-a="strikenew"]');
  await page.waitForFunction(() => window.__game.session && window.__game.session.mode && window.__game.state === "play", null, { timeout: 120000 });
  say(await page.evaluate(() => {
    const { T } = window, R = T.R, rec = T.C.records, m = window.__game.session.mode;
    T.chk(T.raw("earth") === 0 && m.op.n === 1 && m.runOn && m.lives === 5 && Math.floor(m.me.aos.pts) === 150, `처음부터 두 번: 저장 삭제 · 미션 ${m.op.n} · 목숨 ${m.lives} · ⓟ ${m.me.aos.pts}`);
    // 6) 시험·개발용 길: { mode, map, op } 는 그 미션을 바로 (저장을 읽지도 쓰지도 않는다)
    const before = JSON.stringify(rec), d = T.start({ mode: "strike", map: "city", op: 5, difficulty: "normal" });
    T.die();
    T.chk(d.op.n === 5 && !d.runOn && !d.camp && d.lives === 4 && d.op.hp === 1.08 && JSON.stringify(rec) === before, `op 지정: 미션 ${d.op.n} · 캠페인 배율 없음 · 기록 건드리지 않음`);
    // 7) 미션 15 승리 → 진행 끝 · 다음 캠페인 열림 (지구 → 기계제국 → 에일) · 뒤 캠페인은 적이 더 세다
    for (const k of Object.keys(rec)) if (/^strike(Camp|CampOp|Op|Act2):/.test(k)) delete rec[k];
    R.saveRun("earth", { m: 15, pts: 100, up: {}, lives: 2, cont: 1 }); rec["strikeCampOp:earth"] = 14;
    T.chk(!R.campOpen("machine"), "지구 미션 14까지: 기계제국 잠김");
    const z = T.run("earth"), r = T.win();
    T.chk(z.op.n === 15 && !r.done && r.next === 16 && T.raw("earth").m === 16 && R.campDone("earth") === 15 && R.campOpen("machine") && !R.campOpen("ail"), `지구 미션 15 승리 → 미션 16 · 기계제국 열림 · 에일은 아직 잠김`);
    R.saveRun("machine", { m: 15, pts: 100, up: {}, lives: 2, cont: 0 });
    const y = T.run("machine"), s = window.__game.session;
    T.chk(y.camp.id === "machine" && s.cfg.map === R.campMap("machine", 15) && Math.abs(y.op.hp - 1.78 * 1.1) < 1e-9 && Math.abs(y.op.cnt - 1.48 * 1.06 * 1.2) < 1e-9, `기계제국 미션 15: 맵 ${s.map.id} · 적 체력 ×${y.op.hp.toFixed(3)} · 적 수 ×${y.op.cnt.toFixed(3)}`);
    T.win();
    T.chk(R.campOpen("ail") && R.runMission("ail") === 1 && R.campMap("ail", 1) === "aildune", "기계제국 미션 15 승리 → 에일 열림");
    R.saveRun("earth", { m: 30, pts: 100, up: {}, lives: 2, cont: 1 }); rec["strikeCampOp:earth"] = 29;
    const q = T.run("earth"), qr = T.win(); T.chk(q.op.n === 30 && qr.done && !qr.next && T.raw("earth") === 0 && R.campDone("earth") === 30 && R.loadRun("earth") === null, "지구 미션 30 승리 → 진행 끝");
    delete rec["strikeAct2:earth"]; rec["strikeCampOp:earth"] = 15; const a2 = R.loadRun("earth"); T.chk(a2 && a2.m === 16 && a2.lives === 5 && a2.pts === 12000, `15 미션 때 끝낸 진행 → ${JSON.stringify(a2)}`);
    R.wipeRun("earth"); T.chk(R.loadRun("earth") === null, "이어 준 뒤 '처음부터' → 미션 1 (다시 만들지 않는다)");
    for (const k of Object.keys(rec)) if (/^strike(Camp|CampOp|Op|Act2):/.test(k)) delete rec[k];
    T.C.save();
    return T.flush();
  }));
  console.log(`\n실패 ${fails}건 · ${errs.length ? "페이지 오류: " + errs.join(" | ") : "페이지 오류 없음"}`);
  await b.close();
  process.exit(fails || errs.length ? 1 : 0);
})();
