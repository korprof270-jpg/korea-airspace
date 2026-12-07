// 함대전(미션 모드) 점검 — 태양계 행성 7개 · 수도 고르기 · 기함 + 호위 편대 · 3D 홀로그램 성계도 · 행성별 전투 맵
//  1) 메뉴: 메인 → 미션 → 함대전 → 수도 행성 고르기(행성 정보 패널 · 영어 행성 이름 · 예전 이름 없음) → 시작
//  2) 준비: 상점 구입 · 새로 고침 · 3개 합쳐 ★2 · 지휘 단계 · 판매 / 기함 이동(호위가 따라간다) · 호위 배치(누르기 · 끌어다 놓기 · 되돌리기) · 호위 한도 · 기함 건조 · 홀로그램 돌리기/확대/행성 고르기
//  3) 전투: 전투 시작 → 전선 목록 → 모두 자동(재생 → 라운드 결과) / 출격(그 행성 맵에서 실시간 · 기함 · 강제 종료) → 결과가 성계도에 반영
//  4) 승리·패배, 저장 후 새로 고침 → 이어 하기, 규칙 표본(자동 전투 · 가만히 있으면 진다 · 호위 한도 30)
//  5) 보통 품질 최대 규모(기함 + 호위 30척씩) 프레임 시간·그리기 호출·삼각형 · 가로 넘침·작은 터치 대상 없음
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
  const OLD = /한빛|청람|적토|관문|백야|흑요|철혈/;
  const txt = () => page.$eval(".fwscr", (e) => e.innerText);
  const esc = (s) => me(s).units.filter((u) => u.k !== "fl");   // 호위 전대
  const fl = (s) => me(s).units.filter((u) => u.k === "fl");
  await boot();
  await page.evaluate(() => { for (const k of Object.keys(localStorage)) { try { const d = JSON.parse(localStorage.getItem(k)); if (d && d.records) { delete d.records.fleetwar; localStorage.setItem(k, JSON.stringify(d)); } } catch (_) { /* 무시 */ } } });
  await boot();

  // ── 1) 메뉴 → 수도 행성 고르기
  await tap('.hcard[data-v="mission"]');
  const cards = await page.$$eval(".hub.group .hcard", (els) => els.map((e) => e.querySelector(".htx b").textContent));
  chk(cards[cards.length - 1] === "함대전", `미션 목록 맨 아래에 함대전: ${cards.join(",")}`);
  await tap('.hcard[data-v="fleetwar"]');
  let s = await st();
  const labs = await page.$$eval(".fwlab b", (els) => els.map((e) => e.firstChild.textContent));
  chk(s.screen === "setup" && s.fw && s.mode === "fleetwar" && !s.save && !s.ov && labs.join(",") === "Mercury,Venus,Earth,Mars,Jupiter,Saturn,Neptune", `함대전 진입: 수도 고르기 · 행성 이름표 (${labs.join(",")})`);
  chk(!OLD.test(await txt()) && /수도 행성 선택/.test(await txt()), "예전 이름 없음 · 수도 행성 선택 안내");
  let L = await layout();
  chk(!L.hs && !L.small.length && !L.out, `고르기 화면: 가로 넘침 없음 · 작은 단추 없음 ${L.small} · 화면 밖 ${L.out}`);
  await page.waitForTimeout(1500); await shot("pick");
  await tapPlanet(5);
  let card = await page.$eval(".fwcard", (e) => e.innerText.replace(/\s+/g, " "));
  chk(/^Saturn/.test(card) && /120,536 km/.test(card) && /고리/.test(card) && /조선소/.test(card) && /적 수도 Venus · 2항로/.test(card) && /출발 난이도/.test(card), `행성을 누르면 정보 패널: ${card}`);
  chk(await page.evaluate(() => { const v = window.__game.ui._holo.view; return v.planets[5].owner === 0 && v.planets[1].owner === 1 && v.planets[5].sel; }), "홀로그램: 고른 행성 = 내 색 · 맞은편 = 적 색");
  await page.waitForTimeout(900); await shot("pick-saturn");
  await tapPlanet(4); await page.waitForTimeout(700); await shot("pick-jupiter");
  await tapPlanet(3);
  chk(await page.$eval('[data-a="fwstart"]', (e) => e.disabled) && /수도로 삼을 수 없습니다/.test(await txt()), "Mars(한가운데 요새)는 수도로 고를 수 없다");
  await tap('[data-a="fwstart"]'); s = await st(); chk(!s.save, "고를 수 없는 행성에서는 시작되지 않는다");
  await tap(".fwscr .bk"); s = await st();
  chk(s.screen === "group" && s.ml, "뒤로 → 미션 목록");
  await tap('.hcard[data-v="fleetwar"]');
  await tapPlanet(2);
  await tap('[data-a="fwdiff"][data-v="normal"]');
  await tap('[data-a="fwstart"]'); s = await st();
  chk(s.save && s.save.v === 3 && s.save.home.join() === "2,4" && s.save.round === 1 && s.save.phase === "prep" && s.save.planets.length === 7 && s.save.planets[2].owner === 0 && s.save.planets[4].owner === 1 && me(s).gold === 8 && me(s).shop.length === 4 && s.save.hp[0] === 60, `Earth 를 골라 시작 → 수도 Earth · 적 수도 Jupiter · 1라운드 · 골드 8 · 상점 4칸 (${me(s).shop})`);
  chk(fl(s).length === 1 && fl(s)[0].at === 2 && s.save.sides[1].units.some((u) => u.k === "fl"), "양쪽 기함 한 척씩 · 내 기함은 수도에");
  chk(!OLD.test(await txt()) && /Earth/.test(await page.$eval(".fwcard h3", (e) => e.textContent)), "전선 패널 = 행성 이름(Earth)");
  L = await layout();
  chk(!L.hs && !L.small.length && !L.out, `준비 화면: 가로 넘침 없음 · 작은 단추 없음 ${L.small} · 화면 밖 ${L.out}`);
  await page.waitForTimeout(1200); await shot("map");

  // ── 2) 상점: 구입 · 새로 고침 · 합치기 · 지휘 단계 · 판매
  await edit(`s.sides[0].gold = 30; s.sides[0].shop = ["cv", "cv", "cv", "cr"];`);
  await tap('[data-a="fwbuy"][data-v="0"]'); s = await st();
  chk(me(s).gold === 29 && esc(s).length === 1 && esc(s)[0].at === -1 && me(s).shop[0] === null, "구입: 골드 −1 · 대기 칸에 전대 하나 · 상점 칸 비움");
  await tap('[data-a="fwbuy"][data-v="1"]'); await tap('[data-a="fwbuy"][data-v="2"]'); s = await st();
  chk(esc(s).length === 1 && esc(s)[0].k === "cv" && esc(s)[0].s === 2 && /★2/.test(s.msg), `같은 전대 3개 → ★2 (${JSON.stringify(esc(s))} · 알림 "${s.msg}")`);
  await tap('[data-a="fwbuy"][data-v="3"]');
  await tap('[data-a="fwroll"]'); s = await st();
  chk(me(s).gold === 24 && me(s).shop.length === 4 && me(s).shop.every((k) => k), `새로 고침: 골드 −1 · 상점 다시 채움 (${me(s).shop})`);
  await tap('[data-a="fwlvl"]'); s = await st();
  chk(me(s).lvl === 2 && me(s).gold === 19, "지휘 2단계 (◆5)");
  await edit(`s.sides[0].shop = ["dd", "sp", "ca", "bb"];`);
  for (const i of [0, 1, 2, 3]) await tap(`[data-a="fwbuy"][data-v="${i}"]`);
  s = await st();
  chk(esc(s).length === 6 && me(s).gold === 19 - 1 - 2 - 3 - 4, `여러 종류 구입 (${esc(s).map((u) => u.k)})`);
  await page.waitForTimeout(300); await shot("shop");
  await tap('[data-a="fwsell"]'); await tap('.fwdock .fwu[aria-label="구축함"]'); await tap('.fwside .fwu[aria-label="기함"]'); await tap('[data-a="fwsell"]'); s = await st();
  chk(esc(s).length === 5 && me(s).gold === 10 && !esc(s).some((u) => u.k === "dd") && fl(s).length === 1, "판매: 구축함 → 골드 +1 · 기함은 팔 수 없다");

  // ── 배치: 기함이 있는 행성에만 호위 / 기함 이동(호위가 따라간다) / 끌어다 놓기 / 호위 한도 / 기함 건조
  await tap('.fwdock .fwu[aria-label="순양함"]'); s = await st();
  chk(esc(s).find((u) => u.k === "cr").at === 2, "대기 칸의 전대를 누르면 고른 전선(Earth)의 호위로");
  await tap('.fwside .fwu[aria-label="순양함"]'); s = await st();
  chk(esc(s).find((u) => u.k === "cr").at === -1, "전선의 전대를 누르면 대기 칸으로");
  await tapPlanet(1);
  chk(await page.evaluate(() => window.__game.ui._fw.sel === 1 && /Venus/.test(document.querySelector(".fwcard h3").textContent)), "홀로그램에서 행성을 눌러 전선 고르기 (Venus)");
  await tap('.fwdock .fwu[aria-label="전함"]'); s = await st();
  chk(esc(s).find((u) => u.k === "bb").at === -1 && /기함이 있는 행성/.test(s.msg), `기함이 없는 행성에는 호위를 둘 수 없다 ("${s.msg}")`);
  await tap('[data-a="fwflag"]'); s = await st();
  chk(fl(s)[0].at === 1, "기함 이동 → Venus");
  await tap('.fwdock .fwu[aria-label="전함"]'); await tap('.fwdock .fwu[aria-label="초계함 ★2"]'); s = await st();
  chk(esc(s).filter((u) => u.at === 1).length === 2, "Venus 편대에 전함 · 초계함★2 호위");
  await tapPlanet(0); await tap('[data-a="fwflag"]'); s = await st();
  chk(fl(s)[0].at === 0 && esc(s).filter((u) => u.at === 0).length === 2 && !esc(s).some((u) => u.at === 1), "기함을 Mercury 로 옮기면 호위도 따라간다");
  await tapPlanet(1); await tap('[data-a="fwflag"]');
  // 끌어다 놓기: 순양함 → Venus(1)
  { const box = await (await page.$('.fwdock .fwu[aria-label="순양함"]')).boundingBox(), [x, y] = await planetXY(1);
    await page.mouse.move(box.x + 20, box.y + 20); await page.mouse.down(); await page.mouse.move(box.x + 40, box.y - 10, { steps: 3 }); await page.mouse.move(x, y, { steps: 6 });
    await page.waitForTimeout(100); await shot("drag"); await page.mouse.up(); await page.waitForTimeout(450); }
  s = await st();
  chk(esc(s).find((u) => u.k === "cr").at === 1, "대기 칸 전대를 행성으로 끌어다 놓기 (순양함 → Venus)");
  await tap('.fwdock .fwu[aria-label="항모"]'); await tap('.fwdock .fwu[aria-label="수리함"]'); s = await st();
  const nShips = await page.evaluate(() => import("./js/fleetwarcore.js").then((FW) => { const s = FW.load(); return [FW.shipsOf(FW.at(s, 0, 1)), FW.escortCap(s, 0)]; }));
  chk(nShips[0] === 8 && nShips[1] === 12 && /호위 8\/12/.test(await txt()), `편대 = 기함 + 호위 ${nShips[0]}척 / 한도 ${nShips[1]} (지휘 2단계 10 + 보급 기지 2)`);
  await edit(`s.sides[0].lvl = 1; s.sides[0].units.push({ id: s.nid++, k: "dd", s: 1, at: -1 });`);
  await tap('.fwdock .fwu[aria-label="구축함"]'); s = await st();
  chk(esc(s).find((u) => u.k === "dd").at === -1 && /호위 한도 8/.test(s.msg), `호위 한도(8척)를 넘으면 막는다 ("${s.msg}")`);
  await edit(`s.sides[0].lvl = 2;`);
  await tap('[data-a="fwbuild"]'); s = await st();
  chk(fl(s).length === 2 && fl(s)[1].at === 2 && me(s).gold === 4, "기함 건조(◆6) → 둘째 기함은 수도 Earth 에");
  await tapPlanet(4); await tap('.fwdock .fwu[aria-label="구축함"]'); s = await st();
  chk(esc(s).find((u) => u.k === "dd").at === -1 && /이웃 행성/.test(await page.$eval(".fwcard .nt", (e) => e.textContent)) && !(await page.$('[data-a="fwflag"]')), "이어지지 않은 곳(적 수도 Jupiter)에는 배치할 수 없다");
  const tr = await page.$$eval(".fwtr span", (els) => els.map((e) => e.textContent + (e.classList.contains("on") ? "*" : "")));
  chk(tr.length === 5 && tr.some((t) => /함포.*\*/.test(t)), `특성 표시 (${tr.join(" | ")})`);
  await tapPlanet(1); await page.waitForTimeout(700); await shot("place");
  L = await layout(); chk(!L.hs && !L.small.length && !L.out, `배치 화면: 작은 단추 없음 ${L.small} · 화면 밖 ${L.out}`);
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
  chk(s.save.phase === "pick" && s.save.pend.fronts.some((f) => f.p === 1 && f.a[0].k === "fl") && /전투 1라운드/.test(s.ov) && (await page.$$('[data-a="fwfly"]')).length >= 1 && /Venus/.test(await page.$eval(".fwbox", (e) => e.innerText)), `전투 시작 → 출격할 전선 목록 (${s.save.pend.fronts.map((f) => f.p)})`);
  L = await layout(); chk(!L.small.length, `전선 목록: 작은 단추 없음 ${L.small}`);
  await page.waitForTimeout(300); await shot("fronts");
  // 새로 고침해도 전투 대기가 남는다
  await boot(); await tap('.hcard[data-v="mission"]'); await tap('.hcard[data-v="fleetwar"]'); s = await st();
  chk(s.save.phase === "pick" && /전투 1라운드/.test(s.ov), "새로 고침 뒤에도 전투 대기 그대로");
  await tap('[data-a="fwauto"]');
  chk(await page.evaluate(() => !!window.__game.ui._fw.play && !!window.__game.ui._holo.playing && !!document.querySelector(".fwskip")), "모두 자동 → 홀로그램 전투 재생");
  await page.waitForTimeout(1500); await shot("playback");
  await page.waitForFunction(() => !!window.__game.ui._fw.report, null, { timeout: 30000 }); s = await st();
  chk(/1라운드 결과/.test(s.ov) && s.save.round === 2 && s.save.phase === "prep" && s.save.planets[1].owner === 0, `재생 뒤 라운드 결과 · Venus 점령 (주인 ${s.save.planets.map((p) => p.owner).join("")})`);
  const rows = await page.$$eval(".fwbox .fr", (els) => els.map((e) => e.innerText.replace(/\s+/g, " ")));
  chk(rows.length >= 1 && rows.some((r) => /Venus.*점령/.test(r)) && !OLD.test(rows.join()), `결과 줄: ${rows.join(" / ")}`);
  await shot("report");
  await tap('[data-a="fwok"]'); s = await st();
  chk(!s.ov && me(s).gold > 4 && me(s).shop.every((k) => k) && me(s).shop.length === 5, `2라운드 준비: 수입 · 상점 새로(조선소 → 5칸) (골드 ${me(s).gold})`);
  chk(s.save.sides[1].units.length >= 2, `적도 함선을 모은다 (${s.save.sides[1].units.map((u) => u.k + u.s + "@" + u.at).join(" ")})`);
  await page.waitForTimeout(600); await shot("round2");

  // ── 저장 후 새로 고침 → 이어 하기
  const before = JSON.stringify(s.save);
  await boot();
  await tap('.hcard[data-v="mission"]'); await tap('.hcard[data-v="fleetwar"]'); s = await st();
  chk(s.fw && !s.ov && JSON.stringify(s.save) === before, "새로 고침 뒤 이어 하기 (저장 그대로)");

  // ── 4) 출격: Mars(요새 · 수비대) 공격 — 기함 + 호위 11척
  await edit(`const U = s.sides[0].units; U.length = 0; let id = 900; for (const [k, st] of [["fl", 1], ["bb", 2], ["cr", 1], ["ca", 1], ["sp", 1], ["cv", 1], ["dd", 1]]) U.push({ id: id++, k, s: st, at: 3 }); s.sides[0].lvl = 4; for (const u of s.sides[1].units) u.at = u.at === 3 ? -1 : u.at;`);
  await tap('[data-a="fwgo"]'); s = await st();
  const f3 = s.save.pend && s.save.pend.fronts.find((f) => f.p === 3);
  chk(s.save.phase === "pick" && f3 && f3.bs === 2 && f3.plat[1] === 3 && f3.a.length === 7 && f3.a[0].k === "fl" && f3.a[0].hk > 1, `Mars 공격 전선: 수비대 전대 ${f3 && f3.b.length} + 포대 3 · 기함 배율(지휘 4단계 ×${f3 && f3.a[0].hk})`);
  await tap('[data-a="fwfly"][data-v="3"]');
  await page.waitForFunction(() => window.__game.state === "play" && window.__game.session && window.__game.session.mode.arm, null, { timeout: 120000 });
  const ff = (sec, hold = true) => page.evaluate(([sec, hold]) => { const g = window.__game, s = g.session, m = s.mode; g.autoQ = false; const t0 = performance.now(); let n = 0; for (let t = 0; t < sec && m.state !== "done"; t += 1 / 30, n++) { if (hold) { const b = s.player.body; b.pos.set(-150, 330, 0); b.vel.set(0, 0, 0); m.me.hp = m.me.maxHp; } s.update(1 / 30); } const A = m.arm, F = A.flag[0]; return { st: m.state, time: +m.time.toFixed(1), ms: +((performance.now() - t0) / Math.max(1, n)).toFixed(2), n: [A.total(0), A.total(1)], alive: [A.alive(0), A.alive(1)], ord: A.order.slice(), focus: !!A.focus[0], types: A.ships.map((x) => x.side + x.type + (x.unit ? x.unit.s : "")), bb: A.ships.filter((x) => x.side === 0 && x.type === "bb").map((x) => Math.round(x.actor.maxHp)), map: s.cfg.map, mapName: s.world.def.name, title: m.title,
    flag: F && { mega: F.mega, len: F.B.L * F.sc, hp: Math.round(F.actor.maxHp), big: Math.max(...A.ships.filter((x) => !x.mega && x.type !== "pl").map((x) => x.B.L * x.sc)) }, eflag: A.hadFlag[1] }; }, [sec, hold]);
  const cam = async (c, ms = 1800) => { await page.evaluate((c) => { window.__game.session.debugCam = c; }, c); await page.waitForTimeout(ms); };
  let r = await ff(4.5);
  chk(r.map === "fw_mars" && r.mapName === "Mars" && /^Mars 공격/.test(r.title), `전투 맵 = 그 행성 (${r.map} · ${r.mapName} · "${r.title}")`);
  chk(r.st === "run" && r.alive[0] === 12 && r.n[1] === 15 + 3 && r.types.includes("0fl1") && r.types.includes("0bb2") && r.types.filter((t) => t === "0cv1").length === 3 && r.types.includes("1pl"), `실시간 전투: 기함 + 호위 11척(전대가 함선으로 풀린다) 대 수비대 15척 + 포대 3 (${r.types.join(",")})`);
  chk(r.flag && r.flag.mega && r.flag.len >= 400 && r.flag.len > r.flag.big * 3 && r.flag.hp > 26000 && !r.eflag, `초거대 기함: 길이 ${r.flag && r.flag.len}m (가장 큰 호위 ${r.flag && Math.round(r.flag.big)}m) · 내구 ${r.flag && r.flag.hp}`);
  chk(r.bb[0] > 5600 * 2.2, `★2 전함 내구 ${r.bb[0]} (기본 5600)`);
  await page.waitForTimeout(1500);
  chk(await page.evaluate(() => { const e = document.querySelector("#fwcmd"); return !!e && !e.hidden && e.querySelectorAll("button").length === 4; }), "함대 명령 단추 4개");
  r = await ff(10);
  await cam({ pos: [-560, 480, 430], look: [120, 250, -120], fov: 70 }); await shot("battle-wide");
  await cam({ pos: [-190, 400, 300], look: [-420, 300, -20], fov: 62 }); await shot("battle-flagship");
  await cam(null); await page.waitForTimeout(600); await shot("battle");
  await page.tap('#fwcmd [data-k="charge"]'); r = await ff(0.2); chk(r.ord[0] === "charge", "명령: 돌격");
  await page.keyboard.press("KeyU"); r = await ff(0.2); chk(r.ord[0] === "engage", "명령: 교전 (키 U)");
  // 수리함: 상한 아군을 고친다
  const heal = await page.evaluate(() => { const g = window.__game, s = g.session, m = s.mode, A = m.arm, bb = A.ships.find((x) => x.side === 0 && x.type === "bb"); if (!bb || !bb.alive) return null; bb.actor.hp = bb.actor.maxHp * 0.1; const h0 = bb.actor.hp; for (let i = 0; i < 60; i++) { for (const x of A.ships) if (x.side === 1) { x.cool = 99; x.beamT = 99; } for (const q of A.shots) q.on = false; s.update(1 / 30); } return bb.actor.hp - h0; });
  chk(heal === null || heal > 40, `수리함이 상한 전함을 고친다 (+${heal && heal.toFixed(0)} / 2초)`);
  const kill = await page.evaluate(() => { const m = window.__game.session.mode, sh = m.arm.ships.find((x) => x.alive && x.side === 1 && x.type !== "pl"); if (!sh) return null; const n0 = m.arm.total(1); m.combat.damage(sh.actor, 999999, m.me, sh.pos); return { n0, n1: m.arm.total(1), mine: m.myKills }; });
  chk(!kill || (kill.n1 === kill.n0 - 1 && kill.mine === 1), "내가 적함 격침 → 집계");
  // 기함이 가라앉으면: 화력 저하 · 명령 불가
  const down = await page.evaluate(() => { const g = window.__game, s = g.session, m = s.mode, A = m.arm; const m0 = A.morale(0); A._sink(A.flag[0], null); m.command("charge"); for (let i = 0; i < 12; i++) s.update(1 / 30); return { m0, m1: A.morale(0), ord: A.order[0], off: [...document.querySelectorAll("#fwcmd button")].every((b) => b.disabled) }; });
  chk(down.m0 === 1 && down.m1 < 1 && down.ord === "engage" && down.off, `기함 격침 → 화력 ×${down.m1} · 명령 불가`);
  await page.evaluate(() => window.__game.session.mode.forceEnd(true));
  await page.waitForFunction(() => window.__game.state === "result", null, { timeout: 60000 });
  await page.waitForTimeout(300);
  const res = await page.evaluate(() => { const m = window.__game.session.mode; return m.result && { win: m.result.win, title: m.result.title, fw: m.result.fleetwar }; });
  chk(res && res.win && /Mars 점령/.test(res.title) && res.fw.round && !!(await page.$('[data-a="fwmap"]')) && !(await page.$('[data-a="restart"]')), `결과 화면: ${res && res.title} · 성계도로 (다시 하기 없음)`);
  await shot("result");
  await tap('[data-a="fwmap"]'); s = await st();
  chk(s.fw && s.save.phase === "prep" && s.save.round === 3 && s.save.planets[3].owner === 0 && s.save.stats.flown === 1 && s.save.last.flown === 3, `성계도에 반영: Mars 점령 · 3라운드 (주인 ${s.save.planets.map((p) => p.owner).join("")})`);
  chk(await page.evaluate(() => !!window.__game.ui._fw.play), "돌아오면 그 라운드를 재생한다");
  chk(await page.evaluate(() => !document.querySelector("#fwcmd")), "전투가 끝나면 명령 단추가 사라진다");
  await page.evaluate(() => window.__game.ui._holo.skip()); await page.waitForTimeout(200); s = await st();
  chk(/2라운드 결과/.test(s.ov) && /출격/.test(await page.$eval(".fwbox", (e) => e.innerText)), "재생을 건너뛰면 바로 결과 (출격 표시)");
  await tap('[data-a="fwok"]');
  s = await st();
  chk(await page.evaluate(() => import("./js/fleetwarcore.js").then((FW) => FW.traitCounts(FW.load(), 0).armor)) >= 4, "요새(Mars) 점령 → 장갑 +1");

  // ── 패배: 수도 함락
  await edit(`for (const i of [1, 3]) s.planets[i].owner = 1; for (const u of s.sides[0].units) u.at = -1; const E = s.sides[1].units; E.length = 0; let id = 700; for (const k of ["fl", "bb", "bb", "cr", "cr"]) E.push({ id: id++, k, s: k === "fl" ? 1 : 2, at: 2 }); s.sides[1].lvl = 5; s.diff = "easy";`);
  await page.waitForTimeout(500); await shot("threat");
  await tap('[data-a="fwgo"]'); await page.waitForTimeout(200);
  chk(await page.evaluate(() => !!window.__game.ui._fw.play), "출격할 전선이 없으면 바로 재생");
  await page.evaluate(() => window.__game.ui._holo.skip()); await page.waitForTimeout(200); s = await st();
  chk(s.save.over === "lose" && s.save.planets[2].owner === 1 && /패배/.test(s.ov), `수도 함락 → 패배 (${s.ov})`);
  await tap('[data-a="fwok"]'); s = await st();
  chk(/수도 Earth 함락/.test(s.ov), `패배 창 (${s.ov})`);
  await page.waitForTimeout(500); await shot("lose");
  await tap('[data-a="fwnewyes"]'); s = await st();
  chk(!s.save && !s.ov && /수도 행성 선택/.test(await txt()), "새 전쟁 → 수도 고르기");
  await tapPlanet(6); await tap('[data-a="fwdiff"][data-v="hard"]'); await tap('[data-a="fwstart"]'); s = await st();
  chk(s.save.diff === "hard" && s.save.home.join() === "6,0" && s.save.sides[1].units.length >= 1, "Neptune 에서 어려움으로 시작 (적 수도 Mercury)");
  await page.waitForTimeout(700); await shot("neptune-start");

  // ── 승리: 마지막 행성 점령
  await edit(`s.planets.forEach((p, i) => { p.owner = i === 0 ? 1 : 0; p.g = []; }); const U = s.sides[0].units; U.length = 0; let id = 800; for (const k of ["fl", "bb", "bb", "cr", "ca"]) U.push({ id: id++, k, s: k === "fl" ? 1 : 2, at: 0 }); s.sides[0].lvl = 6; const E = s.sides[1].units; E.length = 0; E.push({ id: 880, k: "cv", s: 1, at: 0 });`);
  await page.waitForTimeout(600); await shot("final");
  await tap('[data-a="fwgo"]'); await tap('[data-a="fwauto"]'); await page.evaluate(() => window.__game.ui._holo.skip()); await page.waitForTimeout(200);
  await tap('[data-a="fwok"]'); s = await st();
  chk(s.save.over === "win" && s.save.paid === 1 && /승리/.test(s.ov), `행성 7개 → 승리 창 · 통일 보상 한 번 (${s.ov})`);
  await page.waitForTimeout(500); await shot("win");

  // ── 규칙 표본
  const sim = await page.evaluate(() => import("./js/fleetwarcore.js").then((FW) => {
    const mk = (...ks) => ks.map((k, i) => ({ id: i + 1, k: k.slice(0, 2), s: +(k[2] || 1), hk: 1, dk: 1 }));
    const out = { strong: 0, even: 0, fort: 0, star: 0, flag: 0, games: [], starts: [], cap: [] };
    for (let i = 0; i < 200; i++) { if (FW.simFront(mk("fl", "bb", "cr", "cr", "cv"), mk("fl", "cr", "cv")).win) out.strong++; if (FW.simFront(mk("fl", "cr", "cr", "cv"), mk("fl", "cr", "cr", "cv")).win) out.even++; if (FW.simFront(mk("fl", "cr", "cr", "cv"), mk("fl", "cr", "cr", "cv"), [0, 4]).win) out.fort++; if (FW.simFront(mk("cr2"), mk("cr", "cr")).win) out.star++; if (FW.simFront(mk("fl", "cr", "cr"), mk("bb", "bb", "bb", "cr", "cr")).win) out.flag++; }
    const saved = FW.load();
    for (const d of ["easy", "normal", "hard"]) { const s = FW.newState(d, 2); let t = 0; for (; t < 60 && !s.over; t++) { FW.startBattle(s); if (s.phase === "pick") FW.finishRound(s, null); } out.games.push({ d, over: s.over, round: s.round, enemy: FW.owned(s, 1) }); }
    for (let h = 0; h < 7; h++) { const I = FW.startInfo(h), s = I.ok ? FW.newState("normal", h) : null; out.starts.push(FW.PLANETS[h].name + (I.ok ? `→${FW.PLANETS[s.home[1]].name}(${I.hops})` : "×")); if (s && (s.home[1] !== 6 - h || FW.neighbors(h).length !== FW.neighbors(6 - h).length || FW.PLANETS[h].trait !== FW.PLANETS[6 - h].trait)) out.bad = 1; }
    // 호위 한도: 지휘 단계 1 → 7, 30척을 넘지 않는다
    const s = FW.newState("normal", 2); for (let l = 1; l <= 7; l++) { s.sides[0].lvl = l; out.cap.push(FW.escortCap(s, 0)); } s.planets.forEach((p) => { p.owner = 0; }); out.capMax = FW.escortCap(s, 0);
    s.sides[0].gold = 0; s.phase = "prep"; let id = 5000; for (let i = 0; i < 14; i++) s.sides[0].units.push({ id: id++, k: "cv", s: 1, at: -1 });
    for (const u of s.sides[0].units) if (u.k !== "fl") FW.place(s, u.id, 2);
    out.placed = FW.shipsOf(FW.at(s, 0, 2));
    FW.store(saved);
    return out;
  }));
  chk(sim.strong > 190 && sim.even > 50 && sim.even < 150 && sim.fort < 20 && sim.star > 100, `자동 전투: 우세 ${sim.strong}/200 · 대등 ${sim.even}/200 · 포대 4 상대 ${sim.fort}/200 · ★2 한 전대 대 ★1 두 전대 ${sim.star}/200 · 기함+순양함 2전대(31) 대 전함 3·순양함 2전대(31) ${sim.flag}/200`);
  chk(sim.games.every((g) => g.over === "lose" && g.round >= 4), `가만히 있으면 진다: ${sim.games.map((g) => `${g.d} ${g.over} ${g.round}라운드 적 ${g.enemy}`).join(" · ")}`);
  chk(!sim.bad && sim.starts.filter((x) => !x.endsWith("×")).length === 6, `수도 후보와 맞은편 적 수도(항로 수) — 좌우 대칭: ${sim.starts.join(" · ")}`);
  chk(sim.cap.join() === "8,12,16,20,24,28,30" && sim.capMax === 30 && sim.placed === 30, `호위 한도(보급 기지 포함) ${sim.cap.join("→")} · 최대 ${sim.capMax} · 초계함 14전대(42척)를 넣어도 ${sim.placed}척까지`);

  // ── 5) 그리기 비용: 보통 품질 최대 규모(기함 + 호위 30척씩 + 포대 3), 같은 환경의 궤도 요새 팀전과 비교
  const perf = async (cfg, warm = 2500) => {
    await page.evaluate((c) => { const g = window.__game; g.autoQ = false; g.startSession(c); }, cfg);
    await page.waitForFunction(() => window.__game.state === "play" && window.__game.session, null, { timeout: 120000 });
    await page.evaluate(() => { const g = window.__game; g.autoQ = false; g.session.mode.count = 0.05; g.renderer.info.autoReset = false; window.__fr = 0; if (!window.__raf) { window.__raf = 1; (function f() { window.__fr++; requestAnimationFrame(f); })(); } });
    await page.waitForTimeout(warm);
    await page.evaluate(() => { window.__game.renderer.info.reset(); window.__fr = 0; });
    await page.waitForTimeout(5000);
    const o = await page.evaluate(() => { const g = window.__game, r = g.renderer, A = g.session.mode.arm; return { fr: window.__fr, q: g.q, calls: r.info.render.calls, tris: r.info.render.triangles, shown: A ? [A.alive(0), A.alive(1)] : null, total: A ? [A.total(0), A.total(1)] : null }; });
    return { fps: +(o.fr / 5).toFixed(1), q: o.q, calls: Math.round(o.calls / Math.max(1, o.fr)), tris: Math.round(o.tris / Math.max(1, o.fr)), shown: o.shown, total: o.total };
  };
  const mk = (ks) => ks.map((k, i) => ({ id: -1 - i, k, s: k === "fl" ? 1 : 1 + (i % 2), hk: 1, dk: 1 }));
  const FLEET = ["fl", "bb", "bb", "bb", "bb", "ca", "ca", "ca", "cr", "cr", "cr", "cr", "cv", "cv", "cv", "dd", "dd"];   // 기함 + 호위 30척
  const big = (p) => ({ mode: "fleetwar", map: `fw_${["mercury", "venus", "earth", "mars", "jupiter", "saturn", "neptune"][p]}`, fwTest: true, fw: { p, atk: 0, mine: mk(FLEET), theirs: mk(FLEET), plat: [0, 3], style: "eia", diff: "normal" }, difficulty: "normal" });
  const pf = await perf(big(5), 4000);
  await cam({ pos: [-560, 480, 430], look: [120, 250, -120], fov: 70 }); await shot("battle-saturn");
  await page.evaluate(() => window.__game.quit());
  const po = await perf({ mode: "survival", variant: "tdm", map: "orbit", bots: 6 });
  await page.evaluate(() => window.__game.quit());
  chk(pf.q === "med" && pf.total[0] === 31 && pf.shown[0] <= 17 && pf.calls < 260 && pf.tris < 320000 && pf.fps >= po.fps * 0.5, `보통 품질 최대 규모(기함 + 호위 30척씩 · 화면에 ${pf.shown}척): ${pf.fps}fps · 그리기 ${pf.calls}회 · 삼각형 ${pf.tris} (궤도 요새 팀전 ${po.fps}fps · ${po.calls}회 · ${po.tris})`);
  // 다른 행성 전투 맵 (스크린샷)
  for (const p of [4, 2]) {
    await page.evaluate((c) => { const g = window.__game; g.autoQ = false; g.startSession(c); }, big(p));
    await page.waitForFunction(() => window.__game.state === "play" && window.__game.session && window.__game.session.mode.arm, null, { timeout: 120000 });
    await ff(6, false);
    await cam({ pos: [-560, 480, 430], look: [120, 250, -120], fov: 70 }); await shot(`battle-${["", "", "earth", "", "jupiter"][p]}`);
    await page.evaluate(() => window.__game.quit());
  }
  const maps = await page.evaluate(() => import("./js/maps/index.js").then((M) => Object.keys(M.MAPS).filter((k) => k.startsWith("fw_")).map((k) => k + ":" + M.MAPS[k].name)));
  chk(maps.length === 7 && maps.includes("fw_saturn:Saturn") && !maps.some((m) => /fw_space/.test(m)), `행성별 전투 맵 7개 (${maps.join(" ")})`);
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
