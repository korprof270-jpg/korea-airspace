// 함대전(미션 모드) 점검 — 오토체스식 라운드 · 3D 홀로그램 성계도
//  1) 메뉴: 메인 → 미션 → 함대전 → 뒤로(미션 목록) · 새 전쟁 창(난이도)
//  2) 준비: 상점 구입 · 새로 고침 · 3척 합쳐 ★2 · 함대 한도 · 판매 / 배치(누르기 · 끌어다 놓기 · 되돌리기) · 한도 · 홀로그램 돌리기/확대/행성 고르기
//  3) 전투: 전투 시작 → 전선 목록 → 모두 자동(재생 → 라운드 결과) / 출격(실시간 · 강제 종료) → 결과가 성계도에 반영
//  4) 승리·패배, 저장 후 새로 고침 → 이어 하기, 규칙 표본(자동 전투 · 가만히 있으면 진다)
//  5) 보통 품질 프레임 시간(실시간 전투) · 가로 넘침·작은 터치 대상 없음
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
  const st = () => page.evaluate(() => { const u = window.__game.ui, r = JSON.parse(localStorage.getItem(Object.keys(localStorage).find((k) => { try { return JSON.parse(localStorage.getItem(k)).records; } catch (_) { return false; } })) || "{}").records || {}; return { screen: u.screen, mode: u.sel.mode, group: u._group, ml: !!document.querySelector(".hcards.wide.mlist"), fw: !!document.querySelector(".fwscr"), ov: (document.querySelector(".fwov h3") || {}).textContent || "", msg: (document.querySelector(".fwmsg") || {}).textContent || "", save: r.fleetwar || null }; });
  const me = (s) => s.save.sides[0];
  const layout = () => page.evaluate(() => ({ hs: document.documentElement.scrollWidth > innerWidth, small: [...document.querySelectorAll(".fwscr button")].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.width < 40 || r.height < 40); }).map((e) => (e.textContent.trim() || e.getAttribute("aria-label")) + " " + (e.getBoundingClientRect().width | 0) + "x" + (e.getBoundingClientRect().height | 0)), out: [...document.querySelectorAll(".fwscr button, .fwscr .fwlab")].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.right > innerWidth + 1 || r.bottom > innerHeight + 1 || r.left < -1); }).length }));
  // 저장된 전쟁을 고쳐 쓴다
  const edit = (src) => page.evaluate((src) => { const g = window.__game; return import("./js/fleetwarcore.js").then((FW) => { const s = FW.load(); new Function("s", "FW", src)(s, FW); FW.store(s); Object.assign(g.ui._fw, { play: null, report: null }); g.ui.show("setup"); }); }, src);
  const planetXY = (i) => page.evaluate((i) => { const o = window.__game.ui._holo.screen(i); return [o.x, o.y]; }, i);
  const tapPlanet = async (i) => { await page.waitForTimeout(120); const [x, y] = await planetXY(i); await page.touchscreen.tap(x, y); await page.waitForTimeout(120); };
  await boot();
  await page.evaluate(() => { for (const k of Object.keys(localStorage)) { try { const d = JSON.parse(localStorage.getItem(k)); if (d && d.records) { delete d.records.fleetwar; localStorage.setItem(k, JSON.stringify(d)); } } catch (_) { /* 무시 */ } } });
  await boot();

  // ── 1) 메뉴
  await tap('.hcard[data-v="mission"]');
  const cards = await page.$$eval(".hub.group .hcard", (els) => els.map((e) => e.querySelector(".htx b").textContent));
  chk(cards[cards.length - 1] === "함대전", `미션 목록 맨 아래에 함대전: ${cards.join(",")}`);
  await tap('.hcard[data-v="fleetwar"]');
  let s = await st();
  chk(s.screen === "setup" && s.fw && s.mode === "fleetwar" && /행성 7개/.test(s.ov), `함대전 진입: 새 전쟁 창 (${s.ov})`);
  await page.waitForTimeout(900); await shot("new");
  await tap(".fwscr .bk"); s = await st();
  chk(s.screen === "group" && s.ml, "뒤로 → 미션 목록");
  await tap('.hcard[data-v="fleetwar"]');
  await tap('[data-a="fwdiff"][data-v="normal"]');
  await tap('[data-a="fwstart"]'); s = await st();
  chk(s.save && s.save.v === 2 && s.save.round === 1 && s.save.phase === "prep" && s.save.planets.length === 7 && me(s).gold === 6 && me(s).shop.length === 4 && s.save.hp[0] === 60, `시작 → 1라운드 · 골드 6 · 상점 4칸 (${me(s).shop})`);
  chk(!(await page.$('[data-a="fwend"]')) && !/턴/.test(await page.$eval(".fwscr", (e) => e.innerText)), "턴 종료 단추 없음");
  let L = await layout();
  chk(!L.hs && !L.small.length && !L.out, `준비 화면: 가로 넘침 없음 · 작은 단추 없음 ${L.small} · 화면 밖 ${L.out}`);
  await page.waitForTimeout(1200); await shot("map");

  // ── 2) 상점: 구입 · 새로 고침 · 합치기 · 한도 · 판매
  await edit(`s.sides[0].gold = 30; s.sides[0].shop = ["cv", "cv", "cv", "cr"];`);
  await tap('[data-a="fwbuy"][data-v="0"]'); s = await st();
  chk(me(s).gold === 29 && me(s).units.length === 1 && me(s).units[0].at === -1 && me(s).shop[0] === null, "구입: 골드 −1 · 대기 칸에 한 척 · 상점 칸 비움");
  await tap('[data-a="fwbuy"][data-v="1"]'); await tap('[data-a="fwbuy"][data-v="2"]'); s = await st();
  chk(me(s).units.length === 1 && me(s).units[0].k === "cv" && me(s).units[0].s === 2 && /★2/.test(s.msg), `같은 함선 3척 → ★2 (${JSON.stringify(me(s).units)} · 알림 "${s.msg}")`);
  await tap('[data-a="fwbuy"][data-v="3"]');
  await tap('[data-a="fwroll"]'); s = await st();
  chk(me(s).gold === 24 && me(s).shop.length === 4 && me(s).shop.every((k) => k), `새로 고침: 골드 −1 · 상점 다시 채움 (${me(s).shop})`);
  await tap('[data-a="fwlvl"]'); s = await st();
  chk(me(s).lvl === 2 && me(s).gold === 19, "함대 한도 +1 (◆5)");
  await edit(`s.sides[0].shop = ["dd", "sp", "ca", "bb"];`);
  for (const i of [0, 1, 2, 3]) await tap(`[data-a="fwbuy"][data-v="${i}"]`);
  s = await st();
  chk(me(s).units.length === 6 && me(s).gold === 19 - 1 - 2 - 3 - 4, `여러 종류 구입 (${me(s).units.map((u) => u.k)})`);
  await page.waitForTimeout(300); await shot("shop");
  await tap('[data-a="fwsell"]'); await tap('.fwdock .fwu[aria-label="구축함"]'); await tap('[data-a="fwsell"]'); s = await st();
  chk(me(s).units.length === 5 && me(s).gold === 10 && !me(s).units.some((u) => u.k === "dd"), "판매: 구축함 → 골드 +1");

  // ── 배치: 대기 칸 → 고른 전선(수도) / 전선 → 대기 칸 / 행성 고르기 / 끌어다 놓기 / 한도
  await tap('.fwdock .fwu[aria-label="순양함"]'); s = await st();
  chk(me(s).units.find((u) => u.k === "cr").at === 0, "대기 칸의 함선을 누르면 고른 전선(한빛)에 배치");
  await tap('.fwside .fwu[aria-label="순양함"]'); s = await st();
  chk(me(s).units.find((u) => u.k === "cr").at === -1, "전선의 함선을 누르면 대기 칸으로");
  await tapPlanet(1);
  chk(await page.evaluate(() => window.__game.ui._fw.sel === 1 && /청람/.test(document.querySelector(".fwcard h3").textContent)), "홀로그램에서 행성을 눌러 전선 고르기 (청람)");
  await tap('.fwdock .fwu[aria-label="전함"]'); await tap('.fwdock .fwu[aria-label="초계함 ★2"]'); s = await st();
  chk(me(s).units.filter((u) => u.at === 1).length === 2, "청람 전선에 전함 · 초계함★2 배치");
  // 끌어다 놓기: 순양함 → 적토(2)
  { const box = await (await page.$('.fwdock .fwu[aria-label="순양함"]')).boundingBox(), [x, y] = await planetXY(2);
    await page.mouse.move(box.x + 20, box.y + 20); await page.mouse.down(); await page.mouse.move(box.x + 40, box.y - 10, { steps: 3 }); await page.mouse.move(x, y, { steps: 6 });
    await page.waitForTimeout(100); await shot("drag"); await page.mouse.up(); await page.waitForTimeout(150); }
  s = await st();
  chk(me(s).units.find((u) => u.k === "cr").at === 2, "대기 칸 함선을 행성으로 끌어다 놓기 (순양함 → 적토)");
  await tapPlanet(1);
  await tap('.fwdock .fwu[aria-label="항모"]'); await tap('.fwdock .fwu[aria-label="수리함"]'); s = await st();
  chk(me(s).units.filter((u) => u.at >= 0).length === 4 && /함대 한도 4/.test(s.msg), `함대 한도(4척)를 넘으면 막는다 ("${s.msg}")`);
  await tapPlanet(6); await tap('.fwdock .fwu[aria-label="수리함"]'); s = await st();
  chk(me(s).units.find((u) => u.k === "sp").at === -1 && /이웃 행성/.test(await page.$eval(".fwcard .nt", (e) => e.textContent)), "이어지지 않은 곳(적 수도)에는 배치할 수 없다");
  const tr = await page.$$eval(".fwtr span", (els) => els.map((e) => e.textContent + (e.classList.contains("on") ? "*" : "")));
  chk(tr.length === 5 && tr.some((t) => /함포.*\*/.test(t)), `특성 표시 (${tr.join(" | ")})`);
  await tapPlanet(1); await page.waitForTimeout(700); await shot("place");
  // 홀로그램: 끌어서 돌리기 · 휠 확대
  const cam0 = await page.evaluate(() => { const h = window.__game.ui._holo; return [h.az, h.el, h.zoom]; });
  { const r = await (await page.$(".fwholo")).boundingBox(); await page.mouse.move(r.x + r.width * 0.5, r.y + 30); await page.mouse.down(); await page.mouse.move(r.x + r.width * 0.5 + 120, r.y + 70, { steps: 8 }); await page.mouse.up();
    await page.mouse.wheel(0, -300); await page.waitForTimeout(500); }
  const cam1 = await page.evaluate(() => { const h = window.__game.ui._holo; return [h.az, h.el, h.zoom]; });
  chk(Math.abs(cam1[0] - cam0[0]) > 0.5 && cam1[1] !== cam0[1] && cam1[2] < cam0[2], `끌어서 돌리기 · 휠 확대 (방위 ${cam0[0].toFixed(2)} → ${cam1[0].toFixed(2)} · 확대 ${cam1[2].toFixed(2)})`);
  chk(await page.evaluate(() => window.__game.ui._fw.sel === 1), "돌리는 동안에는 행성이 골라지지 않는다");
  await shot("rotate");
  // 두 손가락 확대 (포인터 이벤트 흉내)
  const z = await page.evaluate(() => { const h = window.__game.ui._holo, el = document.querySelector(".fwholo"), r = el.getBoundingClientRect(), z0 = h.zoom; const ev = (t, id, x, y) => el.dispatchEvent(new PointerEvent(t, { pointerId: id, clientX: x, clientY: y, bubbles: true, pointerType: "touch" })); const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    ev("pointerdown", 11, cx - 40, cy); ev("pointerdown", 12, cx + 40, cy); ev("pointermove", 11, cx - 45, cy); ev("pointermove", 12, cx + 120, cy); ev("pointermove", 11, cx - 120, cy); ev("pointerup", 11, cx - 120, cy); ev("pointerup", 12, cx + 120, cy); return [z0, h.zoom]; });
  chk(z[1] < z[0], `두 손가락 벌리기 → 확대 (${z[0].toFixed(2)} → ${z[1].toFixed(2)})`);
  await page.evaluate(() => { const h = window.__game.ui._holo; h.az = -0.06; h.el = 0.5; h.zoom = 1; });

  // ── 3) 전투: 전선 목록 → 모두 자동 → 재생 → 결과
  await tap('[data-a="fwgo"]'); s = await st();
  chk(s.save.phase === "pick" && s.save.pend.fronts.length >= 2 && /전투 1라운드/.test(s.ov) && (await page.$$('[data-a="fwfly"]')).length === 2, `전투 시작 → 출격할 전선 목록 (${s.save.pend.fronts.map((f) => f.p)})`);
  L = await layout(); chk(!L.small.length, `전선 목록: 작은 단추 없음 ${L.small}`);
  await page.waitForTimeout(300); await shot("pick");
  // 새로 고침해도 전투 대기가 남는다
  await boot(); await tap('.hcard[data-v="mission"]'); await tap('.hcard[data-v="fleetwar"]'); s = await st();
  chk(s.save.phase === "pick" && /전투 1라운드/.test(s.ov), "새로 고침 뒤에도 전투 대기 그대로");
  await tap('[data-a="fwauto"]');
  chk(await page.evaluate(() => !!window.__game.ui._fw.play && !!window.__game.ui._holo.playing && !!document.querySelector(".fwskip")), "모두 자동 → 홀로그램 전투 재생");
  await page.waitForTimeout(1500); await shot("playback");
  await page.waitForFunction(() => !!window.__game.ui._fw.report, null, { timeout: 30000 }); s = await st();
  chk(/1라운드 결과/.test(s.ov) && s.save.round === 2 && s.save.phase === "prep" && s.save.planets[1].owner === 0, `재생 뒤 라운드 결과 · 청람 점령 (주인 ${s.save.planets.map((p) => p.owner).join("")})`);
  const rows = await page.$$eval(".fwbox .fr", (els) => els.map((e) => e.innerText.replace(/\s+/g, " ")));
  chk(rows.length >= 2 && rows.some((r) => /청람.*점령/.test(r)), `결과 줄: ${rows.join(" / ")}`);
  await shot("report");
  await tap('[data-a="fwok"]'); s = await st();
  chk(!s.ov && me(s).gold > 10 && me(s).shop.every((k) => k) && me(s).shop.length === 5, `2라운드 준비: 수입 · 상점 새로(조선소 → 5칸) (골드 ${me(s).gold})`);
  chk(s.save.sides[1].units.length >= 2, `적도 함선을 모은다 (${s.save.sides[1].units.map((u) => u.k + u.s + "@" + u.at).join(" ")})`);
  await page.waitForTimeout(600); await shot("round2");

  // ── 저장 후 새로 고침 → 이어 하기
  const before = JSON.stringify(s.save);
  await boot();
  await tap('.hcard[data-v="mission"]'); await tap('.hcard[data-v="fleetwar"]'); s = await st();
  chk(s.fw && !s.ov && JSON.stringify(s.save) === before, "새로 고침 뒤 이어 하기 (저장 그대로)");

  // ── 4) 출격: 관문(요새 · 수비대) 공격
  await edit(`const U = s.sides[0].units; U.length = 0; let id = 900; for (const [k, st] of [["bb", 2], ["cr", 1], ["ca", 1], ["sp", 1]]) U.push({ id: id++, k, s: st, at: 3 }); s.sides[0].lvl = 4; for (const u of s.sides[1].units) u.at = u.at === 3 ? -1 : u.at;`);
  await tap('[data-a="fwgo"]'); s = await st();
  const f3 = s.save.pend && s.save.pend.fronts.find((f) => f.p === 3);
  chk(s.save.phase === "pick" && f3 && f3.bs === 2 && f3.plat[1] === 3 && f3.a.length === 4 && f3.a[0].hk > 1, `관문 공격 전선: 수비대 ${f3 && f3.b.length}척 + 포대 3 · 특성 배율 (내구 ×${f3 && f3.a[0].hk} 화력 ×${f3 && f3.a[0].dk})`);
  await tap('[data-a="fwfly"][data-v="3"]');
  await page.waitForFunction(() => window.__game.state === "play" && window.__game.session && window.__game.session.mode.arm, null, { timeout: 120000 });
  const ff = (sec, hold = true) => page.evaluate(([sec, hold]) => { const g = window.__game, s = g.session, m = s.mode; g.autoQ = false; const t0 = performance.now(); let n = 0; for (let t = 0; t < sec && m.state !== "done"; t += 1 / 30, n++) { if (hold) { const b = s.player.body; b.pos.set(-150, 330, 0); b.vel.set(0, 0, 0); m.me.hp = m.me.maxHp; } s.update(1 / 30); } const A = m.arm; return { st: m.state, time: +m.time.toFixed(1), ms: +((performance.now() - t0) / Math.max(1, n)).toFixed(2), n: [A.total(0), A.total(1)], alive: [A.alive(0), A.alive(1)], ord: A.order.slice(), focus: !!A.focus[0], types: A.ships.map((x) => x.side + x.type + (x.unit ? x.unit.s : "")), hp: A.ships.filter((x) => x.side === 0).map((x) => Math.round(x.actor.maxHp)) }; }, [sec, hold]);
  const cam = async (c, ms = 1800) => { await page.evaluate((c) => { window.__game.session.debugCam = c; }, c); await page.waitForTimeout(ms); };
  let r = await ff(4.5);
  chk(r.st === "run" && r.alive[0] === 4 && r.alive[1] === 3 + 3 && r.types.includes("0bb2") && r.types.includes("0ca1") && r.types.includes("1pl"), `실시간 전투: 우리 4척(전함★2 · 순양함 · 항모 · 수리함) 대 수비대 3 + 포대 3 (${r.types.join(",")})`);
  chk(r.hp[0] > 4400 * 2.2, `★2 전함 내구 ${r.hp[0]} (기본 4400)`);
  await page.waitForTimeout(1500);
  chk(await page.evaluate(() => { const e = document.querySelector("#fwcmd"); return !!e && !e.hidden && e.querySelectorAll("button").length === 4; }), "함대 명령 단추 4개");
  r = await ff(14);
  await cam({ pos: [-330, 400, 250], look: [60, 300, -20], fov: 68 }); await shot("battle-wide");
  await cam(null);
  await page.tap('#fwcmd [data-k="charge"]'); r = await ff(0.2); chk(r.ord[0] === "charge", "명령: 돌격");
  await page.keyboard.press("KeyU"); r = await ff(0.2); chk(r.ord[0] === "engage", "명령: 교전 (키 U)");
  // 수리함: 상한 아군을 고친다
  const heal = await page.evaluate(() => { const g = window.__game, s = g.session, m = s.mode, A = m.arm, bb = A.ships.find((x) => x.side === 0 && x.type === "bb"); if (!bb || !bb.alive) return null; for (const x of A.ships) if (x.side === 1) x.cool = 99; bb.actor.hp = bb.actor.maxHp * 0.5; const h0 = bb.actor.hp; for (let i = 0; i < 60; i++) { for (const x of A.ships) if (x.side === 1) { x.cool = 99; x.beamT = 99; } s.update(1 / 30); } return bb.actor.hp - h0; });
  chk(heal === null || heal > 40, `수리함이 상한 전함을 고친다 (+${heal && heal.toFixed(0)} / 2초)`);
  const kill = await page.evaluate(() => { const m = window.__game.session.mode, sh = m.arm.ships.find((x) => x.alive && x.side === 1 && x.type !== "pl"); if (!sh) return null; const n0 = m.arm.total(1); m.combat.damage(sh.actor, 999999, m.me, sh.pos); return { n0, n1: m.arm.total(1), mine: m.myKills }; });
  chk(!kill || (kill.n1 === kill.n0 - 1 && kill.mine === 1), "내가 적함 격침 → 집계");
  await page.waitForTimeout(800); await shot("battle");
  await page.evaluate(() => window.__game.session.mode.forceEnd(true));
  await page.waitForFunction(() => window.__game.state === "result", null, { timeout: 60000 });
  await page.waitForTimeout(300);
  const res = await page.evaluate(() => { const m = window.__game.session.mode; return m.result && { win: m.result.win, title: m.result.title, fw: m.result.fleetwar }; });
  chk(res && res.win && /관문 점령/.test(res.title) && res.fw.round && !!(await page.$('[data-a="fwmap"]')) && !(await page.$('[data-a="restart"]')), `결과 화면: ${res && res.title} · 성계도로 (다시 하기 없음)`);
  await shot("result");
  await tap('[data-a="fwmap"]'); s = await st();
  chk(s.fw && s.save.phase === "prep" && s.save.round === 3 && s.save.planets[3].owner === 0 && s.save.stats.flown === 1 && s.save.last.flown === 3, `성계도에 반영: 관문 점령 · 3라운드 (주인 ${s.save.planets.map((p) => p.owner).join("")})`);
  chk(await page.evaluate(() => !!window.__game.ui._fw.play), "돌아오면 그 라운드를 재생한다");
  chk(await page.evaluate(() => !document.querySelector("#fwcmd")), "전투가 끝나면 명령 단추가 사라진다");
  await page.evaluate(() => window.__game.ui._holo.skip()); await page.waitForTimeout(200); s = await st();
  chk(/2라운드 결과/.test(s.ov) && /출격/.test(await page.$eval(".fwbox", (e) => e.innerText)), "재생을 건너뛰면 바로 결과 (출격 표시)");
  await tap('[data-a="fwok"]');
  s = await st();
  chk(await page.evaluate(() => import("./js/fleetwarcore.js").then((FW) => FW.traitCounts(FW.load(), 0).armor)) >= 4, "요새 점령 → 장갑 +1");

  // ── 패배: 수도 함락
  await edit(`for (const i of [1, 2]) s.planets[i].owner = 1; for (const u of s.sides[0].units) u.at = -1; const E = s.sides[1].units; E.length = 0; let id = 700; for (const k of ["bb", "bb", "cr", "cr"]) E.push({ id: id++, k, s: 2, at: 0 }); s.sides[1].lvl = 5; s.diff = "easy";`);
  await page.waitForTimeout(500); await shot("threat");
  await tap('[data-a="fwgo"]'); await page.waitForTimeout(200);
  chk(await page.evaluate(() => !!window.__game.ui._fw.play), "출격할 전선이 없으면 바로 재생");
  await page.evaluate(() => window.__game.ui._holo.skip()); await page.waitForTimeout(200); s = await st();
  chk(s.save.over === "lose" && s.save.planets[0].owner === 1 && /패배/.test(s.ov), `수도 함락 → 패배 (${s.ov})`);
  await tap('[data-a="fwok"]'); s = await st();
  chk(/수도 함락/.test(s.ov), `패배 창 (${s.ov})`);
  await page.waitForTimeout(500); await shot("lose");
  await tap('[data-a="fwnewyes"]'); s = await st();
  chk(!s.save && /행성 7개/.test(s.ov), "새 전쟁 → 시작 창");
  await tap('[data-a="fwdiff"][data-v="hard"]'); await tap('[data-a="fwstart"]'); s = await st();
  chk(s.save.diff === "hard" && s.save.sides[1].units.length >= 1, "어려움으로 시작");

  // ── 승리: 마지막 행성 점령
  const pts0 = await page.evaluate(() => import("./js/garage.js").then((G) => G.points ? G.points() : null)).catch(() => null);
  await edit(`s.planets.forEach((p, i) => { p.owner = i === 6 ? 1 : 0; p.g = []; }); const U = s.sides[0].units; U.length = 0; let id = 800; for (const k of ["fl", "bb", "bb", "cr"]) U.push({ id: id++, k, s: 2, at: 6 }); s.sides[0].lvl = 6; const E = s.sides[1].units; E.length = 0; E.push({ id: 880, k: "cv", s: 1, at: 6 });`);
  await page.waitForTimeout(600); await shot("final");
  await tap('[data-a="fwgo"]'); await tap('[data-a="fwauto"]'); await page.evaluate(() => window.__game.ui._holo.skip()); await page.waitForTimeout(200);
  await tap('[data-a="fwok"]'); s = await st();
  chk(s.save.over === "win" && s.save.paid === 1 && /승리/.test(s.ov), `행성 7개 → 승리 창 · 통일 보상 한 번 (${s.ov})`);
  void pts0;
  await page.waitForTimeout(500); await shot("win");

  // ── 규칙 표본
  const sim = await page.evaluate(() => import("./js/fleetwarcore.js").then((FW) => {
    const mk = (...ks) => ks.map((k, i) => ({ id: i + 1, k: k.slice(0, 2), s: +(k[2] || 1), hk: 1, dk: 1 }));
    const out = { strong: 0, even: 0, fort: 0, star: 0, games: [] };
    for (let i = 0; i < 200; i++) { if (FW.simFront(mk("bb", "cr", "cr", "cv"), mk("cr", "cv")).win) out.strong++; if (FW.simFront(mk("cr", "cr", "cv"), mk("cr", "cr", "cv")).win) out.even++; if (FW.simFront(mk("cr", "cr", "cv"), mk("cr", "cr", "cv"), [0, 3]).win) out.fort++; if (FW.simFront(mk("cr2"), mk("cr", "cr")).win) out.star++; }
    const saved = FW.load();
    for (const d of ["easy", "normal", "hard"]) { const s = FW.newState(d); let t = 0; for (; t < 60 && !s.over; t++) { FW.startBattle(s); if (s.phase === "pick") FW.finishRound(s, null); } out.games.push({ d, over: s.over, round: s.round, enemy: FW.owned(s, 1) }); }
    FW.store(saved);
    return out;
  }));
  chk(sim.strong > 190 && sim.even > 50 && sim.even < 150 && sim.fort < 20 && sim.star > 110, `자동 전투: 우세 ${sim.strong}/200 · 대등 ${sim.even}/200 · 포대 3 상대 ${sim.fort}/200 · ★2 한 척 대 ★1 두 척 ${sim.star}/200`);
  chk(sim.games.every((g) => g.over === "lose" && g.round >= 4), `가만히 있으면 진다: ${sim.games.map((g) => `${g.d} ${g.over} ${g.round}라운드 적 ${g.enemy}`).join(" · ")}`);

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
  const mk = (ks) => ks.map((k, i) => ({ id: -1 - i, k, s: 1 + (i % 2), hk: 1, dk: 1 }));
  const big = { p: 3, atk: 0, mine: mk(["fl", "bb", "ca", "cr"]), theirs: mk(["fl", "bb", "ca", "cr"]), plat: [0, 3], style: "eia", diff: "normal" };
  const pf = await perf({ mode: "fleetwar", map: "fw_space", fwTest: true, fw: big, difficulty: "normal" });
  const po = await perf({ mode: "survival", variant: "tdm", map: "orbit", bots: 6 });
  chk(pf.q === "med" && pf.calls < 220 && pf.fps >= po.fps * 0.6, `보통 품질 최대 규모(4척 대 4척 + 포대 3): ${pf.fps}fps · 그리기 ${pf.calls}회 · 삼각형 ${pf.tris} (궤도 요새 팀전 ${po.fps}fps · ${po.calls}회 · ${po.tris})`);
  // 홀로그램 화면의 그리기 비용
  await page.evaluate(() => { const g = window.__game; g.ui.sel.mode = "fleetwar"; g.ui.show("setup"); g.renderer.info.autoReset = false; });
  await page.waitForTimeout(1500);
  await page.evaluate(() => { window.__game.renderer.info.reset(); window.__fr = 0; });
  await page.waitForTimeout(3000);
  const ph = await page.evaluate(() => { const r = window.__game.renderer; return { fr: window.__fr, calls: Math.round(r.info.render.calls / Math.max(1, window.__fr)), tris: Math.round(r.info.render.triangles / Math.max(1, window.__fr)) }; });
  chk(ph.calls < 260 && ph.tris < 60000, `홀로그램 성계도: ${(ph.fr / 3).toFixed(1)}fps · 그리기 ${ph.calls}회 · 삼각형 ${ph.tris}`);

  chk(!errs.length, `페이지 오류 없음 ${errs.slice(0, 3).join(" || ")}`);
  await b.close();
  console.log(fails ? `\n실패 ${fails}건` : "\n모두 통과");
  process.exit(fails ? 1 : 0);
})();
