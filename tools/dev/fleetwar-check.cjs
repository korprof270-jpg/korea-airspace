// 함대전(미션 모드) 점검
//  1) 메뉴: 메인 → 미션 → 함대전 → 뒤로(미션 목록) · 새 전쟁 시작 창(난이도)
//  2) 성계도: 행성 고르기 → 이동(전체·절반·취소) → 턴 종료(적 이동 · 생산) · 가로 넘침·작은 터치 대상 없음
//  3) 전투: 전투 창 → 자동 전투 / 출격(실시간: 함대 명령 · 강제 종료 · 끝까지) → 결과가 성계도에 반영
//  4) 승리·패배 조건, 저장 후 새로 고침 → 이어 하기, 규칙(자동 전투·적 지휘) 표본 검사
//  5) 보통 품질 프레임 시간(갱신 ms · 그리기 호출) — 같은 환경의 궤도 요새 팀전과 견준다
//  6) 844x390 스크린샷 → tools/dev/shots/fleetwar-*.png
//  사용: node tools/dev/fleetwar-check.cjs   (PORT 환경 변수, 기본 8772 · sim/ 에서 python3 -m http.server 8772)
const { chromium } = require("playwright");
const path = require("path");
const PORT = process.env.PORT || 8772;
const SHOTS = path.join(__dirname, "shots");
(async () => {
  const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
  let fails = 0;
  const chk = (ok, msg) => { console.log(`${ok ? "✓" : "✗"} ${msg}`); if (!ok) fails++; };
  const ctx = await b.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  const errs = []; page.on("pageerror", (e) => errs.push(e.message + " @ " + String(e.stack || "").split("\n").slice(1, 3).join(" | ")));
  const boot = async () => {
    await page.goto(`http://localhost:${PORT}/index.html`);
    await page.waitForFunction(() => !!window.__game, null, { timeout: 120000 });
    await page.evaluate(() => { const g = window.__game; if (g.ui.tut) g.ui.tut.skipAll(); g.autoQ = false; g.ui.show("main"); });
  };
  const shot = (name) => page.screenshot({ path: path.join(SHOTS, `fleetwar-${name}.png`) });
  const tap = async (sel) => { await page.tap(sel, { force: true }); await page.waitForTimeout(80); };
  const st = () => page.evaluate(() => { const u = window.__game.ui, r = JSON.parse(localStorage.getItem(Object.keys(localStorage).find((k) => { try { return JSON.parse(localStorage.getItem(k)).records; } catch (_) { return false; } })) || "{}").records || {}; return { screen: u.screen, mode: u.sel.mode, group: u._group, ml: !!document.querySelector(".hcards.wide.mlist"), fw: !!document.querySelector(".fwscr"), ov: (document.querySelector(".fwov h3") || {}).textContent || "", save: r.fleetwar || null }; });
  const layout = () => page.evaluate(() => ({ hs: document.documentElement.scrollWidth > innerWidth, small: [...document.querySelectorAll(".fwscr button")].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.width < 40 || r.height < 40); }).map((e) => e.textContent.trim() || e.getAttribute("aria-label")), hit: [...document.querySelectorAll(".fwscr .hit")].map((e) => e.getBoundingClientRect().width | 0) }));
  await boot();
  await page.evaluate(() => { for (const k of Object.keys(localStorage)) { try { const d = JSON.parse(localStorage.getItem(k)); if (d && d.records) { delete d.records.fleetwar; localStorage.setItem(k, JSON.stringify(d)); } } catch (_) { /* 무시 */ } } });
  await boot();

  // ── 1) 메뉴
  await tap('.hcard[data-v="mission"]');
  const cards = await page.$$eval(".hub.group .hcard", (els) => els.map((e) => e.querySelector(".htx b").textContent));
  chk(cards[cards.length - 1] === "함대전", `미션 목록 맨 아래에 함대전: ${cards.join(",")}`);
  await page.$eval('.hcard[data-v="fleetwar"]', (e) => e.scrollIntoView()); await page.waitForTimeout(400);
  await shot("menu");
  await tap('.hcard[data-v="fleetwar"]');
  let s = await st();
  chk(s.screen === "setup" && s.fw && s.mode === "fleetwar" && /행성 7개/.test(s.ov), `함대전 진입: 새 전쟁 창 (${s.ov})`);
  await shot("new");
  await tap(".fwscr .bk"); s = await st();
  chk(s.screen === "group" && s.ml, "뒤로 → 미션 목록");
  await tap('.hcard[data-v="fleetwar"]');
  await tap('[data-a="fwdiff"][data-v="normal"]');
  await tap('[data-a="fwstart"]'); s = await st();
  chk(s.save && s.save.turn === 1 && s.save.planets.length === 7 && s.save.diff === "normal", "시작 → 1턴 · 행성 7개 저장");
  let L = await layout();
  chk(!L.hs && !L.small.length, `성계도: 가로 넘침 없음 · 작은 단추 없음 ${L.small}`);
  chk(L.hit.length === 7 && L.hit.every((w) => w >= 44), `행성 터치 영역 44px 이상 (${L.hit.join(",")})`);
  await shot("map");

  // ── 2) 이동 · 턴
  await tap('.hit[data-v="0"]'); await tap('.hit[data-v="0"]');   // 고름 해제 → 다시 고름
  await tap('.hit[data-v="1"]');
  chk((await page.$$(".fwscr .mv button")).length === 3, "수도 → 청람: 전체 · 절반 · 취소");
  await shot("move");
  await tap('[data-a="fwmove"][data-v="0.5"]'); s = await st();
  chk(s.save.orders.length === 1 && s.save.orders[0].to === 1 && s.save.orders[0].f.cv === 2 && s.save.orders[0].f.cr === 1 && s.save.orders[0].f.bb === 1, `절반 이동 명령 (${JSON.stringify(s.save.orders[0] && s.save.orders[0].f)})`);
  await tap('.hit[data-v="2"]'); await tap('[data-a="fwmove"][data-v="1"]'); s = await st();
  chk(s.save.orders.length === 2 && s.save.orders[1].f.cv === 1 && s.save.orders[1].f.cr === 1 && s.save.orders[1].f.bb === 0, "남은 함선 전체를 적토로");
  await tap('[data-a="fwcancel"][data-v="2"]'); s = await st();
  chk(s.save.orders.length === 1, "명령 취소");
  await tap('.hit[data-v="1"]'); await tap('[data-a="fwmove"][data-v="1"]'); s = await st();
  chk(s.save.orders.length === 1 && s.save.orders[0].f.cv === 3 && s.save.orders[0].f.bb === 1, "같은 항로 명령은 새 것으로 바뀐다 (전체)");
  await shot("order");
  await tap('[data-a="fwend"]'); s = await st();
  chk(s.save.battle && s.save.battle.p === 1 && s.save.battle.atk === 0 && /청람 공격/.test(s.ov), `턴 종료 → 전투 창 (${s.ov})`);
  chk(await page.$eval('[data-a="fwend"]', (e) => e.disabled), "전투가 걸려 있으면 턴 종료 잠김");
  await shot("prompt");

  // ── 3) 자동 전투
  await tap('[data-a="fwauto"]'); s = await st();
  chk(!s.save.battle && /청람/.test(s.ov) && s.save.stats.battles === 1, `자동 전투 → 결과 창 (${s.ov})`);
  await shot("auto-result");
  await tap('[data-a="fwok"]'); s = await st();
  chk(s.save.turn === 2 && !s.ov, `2턴으로 (행성 ${s.save.planets.filter((p) => p.owner === 0).length}개)`);
  chk(s.save.planets[0].g.cr >= 1 && s.save.planets[6].g.cr >= 1, `생산: 수도에 순양함 (우리 ${JSON.stringify(s.save.planets[0].g)} · 적 ${JSON.stringify(s.save.planets[6].g)})`);

  // ── 저장 후 새로 고침 → 이어 하기
  const before = JSON.stringify(s.save);
  await boot();
  await tap('.hcard[data-v="mission"]'); await tap('.hcard[data-v="fleetwar"]'); s = await st();
  chk(s.fw && !s.ov && JSON.stringify(s.save) === before, "새로 고침 뒤 이어 하기 (저장 그대로)");

  // ── 4) 실시간 전투: 정해 둔 전투를 건다
  const setBattle = (fn) => page.evaluate((src) => { const g = window.__game; return import("./js/fleetwarcore.js").then((FW) => { const s = FW.load(); new Function("s", "FW", src)(s, FW); FW.store(s); g.ui._fw.res = null; g.ui.show("setup"); }); }, fn);
  await setBattle(`s.planets[0].g = FW.fleet(4, 3, 2); s.planets[3].owner = 1; s.planets[3].g = FW.fleet(5, 4, 1); s.orders = [{ from: 0, to: 1, f: FW.fleet(0, 0, 0) }]; s.orders = []; s.queue = [{ side: 0, from: 1, to: 3, f: FW.fleet(4, 3, 2) }]; s.planets[1].owner = 0; FW.step(s);`);
  s = await st();
  chk(s.save.battle && s.save.battle.p === 3 && s.save.battle.plat === 3 && /관문 공격/.test(s.ov), `요새 공격 전투 (포대 ${s.save.battle && s.save.battle.plat})`);
  await tap('[data-a="fwfly"]');
  await page.waitForFunction(() => window.__game.state === "play" && window.__game.session && window.__game.session.mode.arm, null, { timeout: 120000 });
  // 빨리 감기: 그리지 않고 갱신만 (소프트웨어 렌더러는 느리다). hold = 내 기체를 뒤에 세워 둔다
  const ff = (sec, hold = true) => page.evaluate(([sec, hold]) => { const g = window.__game, s = g.session, m = s.mode; g.autoQ = false; const t0 = performance.now(); let n = 0; for (let t = 0; t < sec && m.state !== "done"; t += 1 / 30, n++) { if (hold) { const b = s.player.body; b.pos.set(-150, 330, 0); b.vel.set(0, 0, 0); m.me.hp = m.me.maxHp; } s.update(1 / 30); } const A = m.arm; return { st: m.state, time: +m.time.toFixed(1), ms: +((performance.now() - t0) / Math.max(1, n)).toFixed(2), n: [A.total(0), A.total(1)], alive: [A.alive(0), A.alive(1)], ord: A.order.slice(), focus: !!A.focus[0], cmd: !!document.querySelector("#fwcmd") && !document.querySelector("#fwcmd").hidden }; }, [sec, hold]);
  const cam = async (c, ms = 1800) => { await page.evaluate((c) => { window.__game.session.debugCam = c; }, c); await page.waitForTimeout(ms); };
  let r = await ff(4.5);
  chk(r.st === "run" && r.alive[0] === 9 && r.n[1] === 10 + 3, `전투 시작: 우리 ${r.alive[0]}척 · 적 ${r.n[1]}(포대 3 포함)`);
  await page.waitForTimeout(1500);
  chk(await page.evaluate(() => { const e = document.querySelector("#fwcmd"); return !!e && !e.hidden && e.querySelectorAll("button").length === 4 && [...e.querySelectorAll("button")].every((x) => x.getBoundingClientRect().height >= 44 && x.getBoundingClientRect().width >= 44); }), "함대 명령 단추 4개 (44px 이상)");
  r = await ff(22);
  await cam({ pos: [-330, 400, 250], look: [60, 300, -20], fov: 68 }); await shot("battle-wide");
  await cam(null);
  // 일시정지하면 명령 단추가 숨는다
  await page.evaluate(() => window.__game.pause()); await page.waitForTimeout(400);
  chk(await page.evaluate(() => document.querySelector("#fwcmd").hidden), "일시정지: 명령 단추 숨김");
  await shot("pause");
  await page.evaluate(() => window.__game.resume()); await page.waitForTimeout(400);
  chk(await page.evaluate(() => !document.querySelector("#fwcmd").hidden), "재개: 명령 단추 다시 보임");
  // 명령: 돌격 · 방어 · 교전 (터치) / 집중 (조준한 적함)
  await page.tap('#fwcmd [data-k="charge"]'); r = await ff(0.2); chk(r.ord[0] === "charge", "명령: 돌격");
  await page.tap('#fwcmd [data-k="hold"]'); r = await ff(0.2); chk(r.ord[0] === "hold", "명령: 방어");
  await page.keyboard.press("KeyU"); r = await ff(0.2); chk(r.ord[0] === "engage", "명령: 교전 (키 U)");
  await page.evaluate(() => { const m = window.__game.session.mode, sh = m.arm.ships.find((x) => x.alive && x.side === 1 && x.type !== "pl"); m.combat.lock = sh.actor; m.command("focus"); m.combat.lock = null; });
  r = await ff(0.2, true); chk(r.focus, "명령: 집중 (조준한 적함)");
  await page.waitForTimeout(1200); await shot("battle-cmd");
  // 내 드론을 적함 옆에 두고 근접 방어 사격을 받는다 → 피해 · 재출격
  const flak = await page.evaluate(() => { const g = window.__game, s = g.session, m = s.mode, sh = m.arm.ships.find((x) => x.alive && x.side === 1); let min = m.me.hp, deaths0 = m.me.deaths; for (let i = 0; i < 30 * 25; i++) { if (m.me.alive) { s.player.body.pos.copy(sh.pos); s.player.body.pos.y += sh.R * 0.4 + 30; s.player.body.vel.set(0, 0, 0); } s.update(1 / 30); min = Math.min(min, m.me.hp); } return { min, deaths: m.me.deaths - deaths0, alive: m.me.alive }; });
  chk(flak.min < 150, `적함 옆에 멈춰 있으면 맞는다 (최저 체력 ${flak.min | 0} · 격추 ${flak.deaths})`);
  // 내 레이저로 적함 격침 → 집계
  const kill = await page.evaluate(() => { const m = window.__game.session.mode, sh = m.arm.ships.find((x) => x.alive && x.side === 1 && x.type === "cv") || m.arm.ships.find((x) => x.alive && x.side === 1); const n0 = m.arm.total(1); m.combat.damage(sh.actor, 99999, m.me, sh.pos); return { n0, n1: m.arm.total(1), mine: m.myKills, alive: sh.alive }; });
  chk(kill.n1 === kill.n0 - 1 && kill.mine === 1 && !kill.alive, "내가 적함 격침 → 척수·내 격침 집계");
  let ms = [];
  for (let i = 0; i < 30 && r.st !== "done"; i++) { r = await ff(15); ms.push(r.ms); }
  const res = await page.evaluate(() => { const m = window.__game.session.mode; return m.result && { win: m.result.win, title: m.result.title, lines: m.result.lines.map((l) => l.label + " " + l.value), fw: m.result.fleetwar }; });
  chk(r.st === "done" && res && (r.n[0] === 0 || r.n[1] === 0 || r.time >= 299), `전투가 끝까지 간다 (${r.time}초 · ${res && res.title} · ${res && res.lines.join(" / ")})`);
  chk(Math.max(...ms) < 4, `전투 갱신 시간 ${Math.max(...ms)}ms 이하/프레임 (보통 품질)`);
  await page.waitForFunction(() => window.__game.state === "result", null, { timeout: 60000 });
  await page.waitForTimeout(300);
  chk(!!(await page.$('[data-a="fwmap"]')) && !(await page.$('[data-a="restart"]')), "결과 화면: 성계도로 (다시 하기 없음)");
  await shot("result");
  await tap('[data-a="fwmap"]'); s = await st();
  const P3 = s.save.planets[3];
  chk(s.fw && !s.save.battle && (res.win ? P3.owner === 0 : P3.owner === 1) && s.save.stats.battles === 2, `성계도에 반영: 관문 주인 ${P3.owner} · 함대 ${JSON.stringify(P3.g)}`);
  chk(await page.evaluate(() => !document.querySelector("#fwcmd")), "전투가 끝나면 명령 단추가 사라진다");
  await shot("map-after");

  // ── 강제 종료(방어전 패배) → 수도 함락 = 패배
  await setBattle(`s.over = null; s.battle = null; s.planets[0].owner = 0; s.planets[0].g = FW.fleet(1, 0, 0); s.planets[1].owner = 1; s.planets[1].g = FW.fleet(0, 0, 0); s.queue = [{ side: 1, from: 1, to: 0, f: FW.fleet(3, 2, 1) }]; FW.step(s);`);
  s = await st();
  chk(s.save.battle && s.save.battle.atk === 1 && /한빛 방어/.test(s.ov), `수도 방어 전투 (${s.ov})`);
  await shot("prompt-defend");
  await tap('[data-a="fwfly"]');
  await page.waitForFunction(() => window.__game.state === "play" && window.__game.session && window.__game.session.mode.arm, null, { timeout: 120000 });
  r = await ff(5);
  chk(r.alive[0] === 1 + 2, `방어전: 우리 함선 1 + 포대 2 (${r.alive[0]})`);
  await page.evaluate(() => window.__game.session.mode.forceEnd(false));
  await page.waitForFunction(() => window.__game.state === "result", null, { timeout: 60000 });
  await tap('[data-a="fwmap"]'); s = await st();
  chk(s.save.over === "lose" && /패배/.test(s.ov), `수도 함락 → 패배 창 (${s.ov})`);
  await shot("lose");
  await tap('[data-a="fwnewyes"]'); s = await st();
  chk(!s.save && /행성 7개/.test(s.ov), "새 전쟁 → 시작 창");
  await tap('[data-a="fwdiff"][data-v="hard"]'); await tap('[data-a="fwstart"]'); s = await st();
  chk(s.save.diff === "hard" && s.save.planets[6].g.cr === 3, "어려움: 적 수도 순양함 +1");

  // ── 승리: 마지막 행성을 자동 전투로 점령
  await setBattle(`s.planets.forEach((p, i) => { p.owner = 0; p.g = FW.fleet(2, 1, 0); }); s.planets[6].owner = 1; s.planets[6].g = FW.fleet(1, 0, 0); s.planets[4].g = FW.fleet(8, 6, 3); s.queue = [{ side: 0, from: 4, to: 6, f: FW.fleet(8, 6, 3) }]; s.planets[4].g = FW.fleet(0, 0, 0); FW.step(s);`);
  await tap('[data-a="fwauto"]'); await tap('[data-a="fwok"]'); s = await st();
  chk(s.save.over === "win" && /승리/.test(s.ov), `행성 7개 → 승리 창 (${s.ov})`);
  await shot("win");

  // ── 규칙 표본: 자동 전투 · 적 지휘 60턴
  const sim = await page.evaluate(() => import("./js/fleetwarcore.js").then((FW) => {
    const out = { strong: 0, even: 0, fort: 0, games: [] };
    for (let i = 0; i < 200; i++) { if (FW.autoResolve(FW.fleet(6, 4, 2), FW.fleet(2, 1, 0), 0).win) out.strong++; if (FW.autoResolve(FW.fleet(3, 2, 1), FW.fleet(3, 2, 1), 0).win) out.even++; if (FW.autoResolve(FW.fleet(3, 2, 1), FW.fleet(3, 2, 1), 3).win) out.fort++; }
    const store0 = localStorage.getItem.bind(localStorage); void store0;
    for (const d of ["easy", "normal", "hard"]) { const s = FW.newState(d); let t = 0; for (; t < 60 && !s.over; t++) { FW.endTurn(s); while (s.battle) FW.resolve(s); } out.games.push({ d, over: s.over, turn: s.turn, enemy: FW.owned(s, 1), mine: FW.owned(s, 0) }); }
    FW.clear();
    return out;
  }));
  chk(sim.strong > 190 && sim.even > 40 && sim.even < 160 && sim.fort < sim.even, `자동 전투: 우세 ${sim.strong}/200 · 대등 ${sim.even}/200 · 요새 상대 ${sim.fort}/200`);
  chk(sim.games.every((g) => g.over === "lose" || g.enemy >= 3), `가만히 있으면 적이 넓힌다: ${sim.games.map((g) => `${g.d} ${g.over || "진행"} ${g.turn}턴 적 ${g.enemy}`).join(" · ")}`);

  // ── 5) 그리기 비용: 보통 품질, 같은 환경의 궤도 요새 팀전과 비교
  const perf = async (cfg) => {
    await page.evaluate((c) => { const g = window.__game; g.autoQ = false; g.startSession(c); }, cfg);
    await page.waitForFunction(() => window.__game.state === "play" && window.__game.session, null, { timeout: 120000 });
    await page.evaluate(() => { const g = window.__game; g.autoQ = false; g.session.mode.count = 0.05; g.renderer.info.autoReset = false; window.__fr = 0; if (!window.__raf) { window.__raf = 1; (function f() { window.__fr++; requestAnimationFrame(f); })(); } });
    await page.waitForTimeout(2500);
    await page.evaluate(() => { window.__game.renderer.info.reset(); window.__fr = 0; });
    await page.waitForTimeout(5000);
    const o = await page.evaluate(() => { const g = window.__game, r = g.renderer; return { fr: window.__fr, q: g.q, calls: r.info.render.calls, tris: r.info.render.triangles }; });
    await page.evaluate(() => window.__game.quit());
    return { fps: +(o.fr / 5).toFixed(1), q: o.q, calls: Math.round(o.calls / Math.max(1, o.fr)), tris: Math.round(o.tris / Math.max(1, o.fr)) };
  };
  const big = { p: 3, atk: 0, mine: { cv: 8, cr: 6, bb: 3 }, theirs: { cv: 8, cr: 6, bb: 3 }, plat: 3, style: "eia", diff: "normal" };
  const pf = await perf({ mode: "fleetwar", map: "fw_space", fwTest: true, fw: big, difficulty: "normal" });
  const po = await perf({ mode: "survival", variant: "tdm", map: "orbit", bots: 6 });
  chk(pf.q === "med" && pf.calls < 220 && pf.fps >= po.fps * 0.8, `보통 품질 최대 규모(9척+포대 대 9척): ${pf.fps}fps · 그리기 ${pf.calls}회 · 삼각형 ${pf.tris} (궤도 요새 팀전 ${po.fps}fps · ${po.calls}회 · ${po.tris})`);

  chk(!errs.length, `페이지 오류 없음 ${errs.slice(0, 3).join(" || ")}`);
  await b.close();
  console.log(fails ? `\n실패 ${fails}건` : "\n모두 통과");
  process.exit(fails ? 1 : 0);
})();
