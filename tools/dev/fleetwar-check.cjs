// 함대전(미션 모드) 점검 — 행성을 하나씩 점령하는 오토체스식 3D 판
//  1) 메뉴: 메인 → 미션 → 함대전 → 성계도(영어 행성 이름 · 열린 행성 둘 · 잠긴 행성은 눌러도 그대로)
//  2) 행성 누르기 → 접근 연출(누르면 건너뛴다) → 행성 판: 구역 6~8개(지형 효과가 서로 다름) · 적 구역은 미확인
//  3) 정찰(무료 한 번 → 골드) → 적 배치·전술 드러남 / 배치(주 전함 · 기함 8 · 드론 8기까지) / 드론 구입·합치기·판매 · 새로 고침 · 강화 · 카드 구입·강화
//  4) 자동 전투: 드론 발진 · 안개 · 카드(바로 쓰는 것 · 구역을 고르는 것) · 적 전술 · 2배속 · 시점 · 건너뛰기 · 깜빡이는 요소 없음
//  5) 승리 → 점령 → 다음 행성 · 패배 → 지휘력 · 전쟁 끝 · 태양계 정복 보상(한 번) · 저장 후 새로 고침 → 이어 하기
//  6) 보통 품질 최대 규모(1 + 8 + 64 씩) 그리기 호출·삼각형 · 낮음/높음 품질 · 가로 넘침·작은 터치 대상 없음
//  7) 844x390 스크린샷 → tools/dev/shots/fleetwar-*.png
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
  const st = () => page.evaluate(() => { const u = window.__game.ui, r = JSON.parse(localStorage.getItem(Object.keys(localStorage).find((k) => { try { return JSON.parse(localStorage.getItem(k)).records; } catch (_) { return false; } })) || "{}").records || {};
    return { screen: u.screen, mode: u.sel.mode, ml: !!document.querySelector(".hcards.wide.mlist"), fw: !!document.querySelector(".fwscr"), map: !!document.querySelector(".fwholo.map"), bd: !!document.querySelector(".fwholo.bd"), ov: (document.querySelector(".fwov h3") || {}).textContent || "", msg: (document.querySelector(".fwmsg") || {}).textContent || "", save: r.fleetwar || null, ui: u._fw ? { piece: u._fw.piece, zone: u._fw.zone, appr: u._fw.appr, battle: !!u._fw.B, arm: u._fw.arm, speed: u._fw.speed, cam: u._fw.cam } : null }; });
  const layout = () => page.evaluate(() => ({ hs: document.documentElement.scrollWidth > innerWidth, small: [...document.querySelectorAll(".fwscr button")].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.width < 40 || r.height < 40); }).map((e) => (e.textContent.trim() || e.getAttribute("aria-label")) + " " + (e.getBoundingClientRect().width | 0) + "x" + (e.getBoundingClientRect().height | 0)),
    out: [...document.querySelectorAll(".fwscr button")].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.right > innerWidth + 1 || r.bottom > innerHeight + 1 || r.left < -1 || r.top < -1); }).length,
    blink: [...document.querySelectorAll(".fwscr *")].filter((e) => getComputedStyle(e).animationIterationCount === "infinite").length }));
  // 저장된 전쟁을 고쳐 쓴다
  const edit = (src) => page.evaluate((src) => { const g = window.__game; return import("./js/fleetwarcore.js").then((FW) => { const s = FW.load(); new Function("s", "FW", src)(s, FW); FW.store(s); g.ui.show("setup"); }); }, src);
  const pts = () => page.evaluate(() => import("./js/garage.js").then((GP) => GP.points()));
  const planetXY = (i) => page.evaluate((i) => { const o = window.__game.ui._holo.screen(i); return [o.x, o.y]; }, i);
  const tapPlanet = async (i) => { await page.waitForTimeout(150); const [x, y] = await planetXY(i); await page.touchscreen.tap(x, y); await page.waitForTimeout(120); };
  const boardReady = async () => { await page.waitForFunction(() => !!document.querySelector(".fwholo.bd") && window.__game.ui._board && window.__game.ui._board.intro === 0, null, { timeout: 120000 }); await page.waitForTimeout(700); };
  const tapTile = async (c, r) => { await page.waitForTimeout(250); const o = await page.evaluate(([c, r]) => window.__game.ui._board.toScreen(c + 0.5, r + 0.5, 0), [c, r]); await page.touchscreen.tap(o.x, o.y); await page.waitForTimeout(150); };
  // 전투를 빠르게 돌린다 (화면 프레임과 별개로 규칙만 n초 진행)
  const run = (sec) => page.evaluate((sec) => import("./js/fleetwarcore.js").then((FW) => { const B = window.__game.ui._fw.B; for (let i = 0; i < sec * 10 && !B.over; i++) FW.step(B, 0.1); return B.t; }), sec);
  const bat = () => page.evaluate(() => { const B = window.__game.ui._fw.B; if (!B) return null; const U = B.units, n = (f) => U.filter(f).length; return { t: B.t, over: B.over, n: U.length, energy: B.energy, hand: B.hand.slice(), used: B.used, ships: [n((u) => u.side === 0 && !u.drone), n((u) => u.side === 1 && !u.drone)], drones: [n((u) => u.side === 0 && u.drone), n((u) => u.side === 1 && u.drone)], seen: n((u) => u.side === 1 && u.seen), hidden: n((u) => u.side === 1 && !u.seen), buf: Object.keys(B.buf[0]), fbuf: Object.keys(B.buf[1]), tac: B.tac.map((t) => t.done), pend: B.pend.length, cards: B.hand.map((i) => (i < 0 ? "" : B.deck[i].k)) }; });
  // 승패를 정해 놓고 끝까지 돌린다
  const force = async (win) => { await page.evaluate((win) => { const B = window.__game.ui._fw.B; for (const u of B.units) { const lose = (u.side === 1) === win; if (lose) { u.hp = Math.min(u.hp, 1); u.shield = 0; u.stun = 99; if (u.side === 1) u.seen = true; } else { u.hp = u.max; u.stun = 0; } } }, win); for (let i = 0; i < 30; i++) { const B = await bat(); if (!B || B.over) break; await run(3); await page.evaluate((win) => { const B = window.__game.ui._fw.B; if (B) for (const u of B.units) if (u.alive && (u.side === 1) === win) { u.hp = Math.min(u.hp, 1); u.stun = 99; u.seen = true; } }, win); } };
  const waitOv = () => page.waitForFunction(() => !!document.querySelector(".fwov"), null, { timeout: 120000 });
  const perf = async (sec = 3) => { await page.evaluate(() => { const r = window.__game.renderer; r.info.autoReset = false; r.info.reset(); window.__fr = 0; const f = () => { window.__fr++; window.__raf = requestAnimationFrame(f); }; f(); }); await page.waitForTimeout(sec * 1000); return page.evaluate((sec) => { cancelAnimationFrame(window.__raf); const r = window.__game.renderer, n = Math.max(1, window.__fr), o = { fps: +(n / sec).toFixed(1), calls: Math.round(r.info.render.calls / n), tris: Math.round(r.info.render.triangles / n), q: window.__game.q }; r.info.autoReset = true; return o; }, sec); };
  const OLD = /한빛|청람|적토|관문|백야|흑요|철혈|수도|출격/;
  const txt = () => page.$eval(".fwscr", (e) => e.innerText);
  await boot();
  await page.evaluate(() => { for (const k of Object.keys(localStorage)) { try { const d = JSON.parse(localStorage.getItem(k)); if (d && d.records) { delete d.records.fleetwar; localStorage.setItem(k, JSON.stringify(d)); } } catch (_) { /* 무시 */ } } });
  await boot();

  // ── 1) 메뉴 → 성계도
  await tap('.hcard[data-v="mission"]');
  const cards = await page.$$eval(".hub.group .hcard", (els) => els.map((e) => e.querySelector(".htx b").textContent));
  chk(cards[cards.length - 1] === "함대전", `미션 목록 맨 아래에 함대전: ${cards.join(",")}`);
  await tap('.hcard[data-v="fleetwar"]');
  let s = await st();
  const labs = await page.$$eval(".fwlab b", (els) => els.map((e) => e.textContent));
  chk(s.screen === "setup" && s.map && !s.save && labs.join(",") === "Mercury,Venus,Earth,Mars,Jupiter,Saturn,Neptune", `함대전 진입: 성계도 · 행성 이름표 (${labs.join(",")})`);
  chk(!OLD.test(await txt()), "예전 이름·낱말 없음");
  const rows = await page.$$eval(".fwside .pl", (els) => els.map((e) => (e.disabled ? "x" : "o")).join(""));
  chk(rows === "ooxxxxx" && await page.evaluate(() => window.__game.ui._holo.view.planets.map((p) => p.st).join()) === "open,open,lock,lock,lock,lock,lock", `열린 행성 = 안쪽 둘 (${rows})`);
  let L = await layout();
  chk(!L.hs && !L.small.length && !L.out && !L.blink, `성계도: 가로 넘침 없음 · 작은 단추 없음 ${L.small} · 화면 밖 ${L.out} · 무한 반복 애니메이션 ${L.blink}`);
  await page.waitForTimeout(1200); await shot("map");
  await tapPlanet(3); s = await st();
  chk(!s.save && s.map && /아직 갈 수 없습니다/.test(s.msg), `잠긴 행성(Mars)을 누르면 그대로: "${s.msg}"`);
  await tap(".fwscr .bk"); s = await st();
  chk(s.screen === "group" && s.ml, "뒤로 → 미션 목록");
  await tap('.hcard[data-v="fleetwar"]');
  await tap('[data-a="fwdiff"][data-v="normal"]');

  // ── 2) 행성 누르기 → 접근 → 행성 판
  await tapPlanet(0); s = await st();
  chk(s.save && s.save.v === 4 && s.ui.appr === 0 && s.map && await page.evaluate(() => document.querySelector(".fwscr").classList.contains("appr")), "Mercury 를 누르면 전쟁이 시작되고 접근 연출이 돈다 (옆 패널·이름표 숨김)");
  await page.waitForFunction(() => window.__game.ui._holo.appK > 0.8, null, { timeout: 60000 });
  const ap = await page.evaluate(() => { const h = window.__game.ui._holo, o = h.screen(0); return { k: h.appK, r: o.r }; });
  chk(ap.r > 60, `접근 중: 행성이 화면에 크게 (반지름 ${ap.r | 0}px · 진행 ${(ap.k * 100) | 0}%)`);
  await shot("approach");
  await boardReady(); s = await st();
  const F = s.save.fleet;
  chk(s.bd && s.save.at === 0 && F.fl.length === 8 && F.bb && F.fl.every((f) => f.d.length >= 1 && f.d.length <= 8) && s.save.foe && s.save.foe.fl.length === 8, `접근 끝 → Mercury 판 · 주 전함 1 + 기함 8 (드론 ${F.fl.reduce((a, f) => a + f.d.length, 0)}) · 적도 1 + 8`);
  const zi = await page.evaluate(() => import("./js/fleetwarcore.js").then((FW) => FW.PLANETS.map((P, p) => { const Z = FW.zones(p); return { n: Z.length, kinds: [...new Set(Z.map((z) => z.t))].length, my: Z.filter((z) => z.kind === "my").length, foe: Z.filter((z) => z.kind === "foe").length, mid: Z.filter((z) => z.kind === "mid").length, tiles: Z.reduce((a, z) => a + z.tiles.length, 0), empty: Z.filter((z) => !z.tiles.length).length, fx: Z.filter((z) => z.t !== "open" && !(z.T.spd || z.T.dspd || z.T.rng || z.T.dout || z.T.din || z.T.rate || z.T.regen || z.T.dburn || z.T.hide || z.T.mine)).length }; })));
  chk(zi.every((z) => z.n >= 6 && z.n <= 8 && z.kinds >= 5 && z.my >= 2 && z.foe >= 2 && z.tiles === 64 && !z.empty && !z.fx), `행성마다 구역 6~8개 · 지형 5가지 이상 · 내 구역/적 구역 둘 이상: ${zi.map((z) => `${z.n}(${z.kinds})`).join(" ")}`);
  const zl = await page.$$eval(".fwz", (els) => els.map((e) => e.innerText.replace(/\s+/g, " ").trim()));
  chk(zl.length === 6 && zl.filter((t) => /▲|\?/.test(t)).length === 2 && zi[0].mid === 1, `구역 이름표 6개 · 적 구역 둘은 미확인(어림 위협만): ${zl.join(" | ")}`);
  chk(await page.evaluate(() => { const u = window.__game.ui._fw.units; return u.filter((x) => x.side === 1 && x.seen).length === 0 && u.filter((x) => x.side === 0 && !x.drone).length === 9 && window.__game.ui._board.fog.count > 0; }), "적은 처음엔 하나도 보이지 않는다 (안개 상자가 덮는다)");
  L = await layout();
  chk(!L.hs && !L.small.length && !L.out && !L.blink, `준비 화면: 가로 넘침 없음 · 작은 단추 없음 ${L.small} · 화면 밖 ${L.out} · 무한 반복 애니메이션 ${L.blink}`);
  chk(!OLD.test(await txt()), "행성 판에도 예전 이름·낱말 없음");
  await shot("board");

  // ── 3) 정찰
  await tapTile(1, 6); s = await st();
  let card = await page.$eval(".fwcard", (e) => e.innerText.replace(/\s+/g, " "));
  chk(s.ui.zone === 0 && /태양 섬광/.test(card) && /미확인/.test(card) && /사거리 −25%/.test(card) && /정찰\s*무료/.test(card), `적 구역을 누르면: ${card}`);
  const g0 = s.save.gold;
  await tap('[data-a="fwscout"]'); s = await st();
  card = await page.$eval(".fwcard", (e) => e.innerText.replace(/\s+/g, " "));
  const seen1 = await page.evaluate(() => window.__game.ui._fw.units.filter((x) => x.side === 1 && x.seen && !x.drone).length);
  chk(s.save.scouted.join() === "0" && s.save.gold === g0 && s.save.tac === 1 && seen1 > 0 && /기함|주 전함|적 없음/.test(card), `무료 정찰 → 그 구역의 적 ${seen1}척이 드러나고 적 전술 하나 공개: ${card.slice(0, 60)}`);
  const intel = await page.$eval(".intel", (e) => e.innerText);
  chk(/적 태세 (돌격|수비|기습)/.test(intel) && !/전술 \?/.test(intel), `적 정보: ${intel}`);
  await page.evaluate(() => window.__game.ui._board.zoomBy(0.62)); await page.waitForTimeout(2500); await shot("zone-fog");
  await page.evaluate(() => window.__game.ui._board.zoomBy(3));
  await tapTile(6, 6); await tap('[data-a="fwscout"]'); s = await st();
  chk(s.save.scouted.length === 2 && s.save.gold === g0 - 2 && s.save.buys === 1, `두 번째 정찰은 골드 2 (${g0} → ${s.save.gold})`);
  await tapTile(6, 6); await tapTile(6, 6);
  chk((await page.$$('[data-a="fwscout"]')).length === 0, "정찰한 구역에는 정찰 단추가 없다");

  // ── 4) 배치
  await page.waitForTimeout(1500);
  await tapTile(2, 1); s = await st();
  chk(s.ui.piece === 3, `기함을 누르면 고른다 (말 ${s.ui.piece})`);
  await tapTile(2, 2); s = await st();
  chk(s.save.fleet.fl[2].x === 2 && s.save.fleet.fl[2].y === 2, "내 칸을 누르면 그리로 옮긴다");
  await tapTile(5, 1); s = await st();
  chk(s.ui.piece === 6, "다른 기함을 누르면 그 기함을 고른다");
  await edit(`0`); await page.evaluate(() => { window.__game.ui._fw.piece = 3; window.__game.ui.redraw(); });
  await page.evaluate(() => import("./js/fleetwarcore.js").then((FW) => { const s = FW.load(); FW.place(s, 3, 3, 0); FW.store(s); window.__game.ui.redraw(); })); s = await st();
  chk(s.save.fleet.bb.x === 2 && s.save.fleet.bb.y === 2 && s.save.fleet.fl[2].x === 3 && s.save.fleet.fl[2].y === 0, "말이 있는 칸으로 옮기면 자리를 바꾼다 (주 전함 ↔ 기함)");
  chk(await page.evaluate(() => import("./js/fleetwarcore.js").then((FW) => !!FW.place(FW.load(), 3, 3, 4))), "내 칸(아래 세 줄) 밖에는 둘 수 없다");
  await page.evaluate(() => import("./js/fleetwarcore.js").then((FW) => { const s = FW.load(); FW.place(s, 0, 3, 0); FW.store(s); window.__game.ui._fw.piece = 3; window.__game.ui.redraw(); }));
  await page.waitForTimeout(1200); await shot("placement");

  // ── 5) 드론 · 강화 · 카드
  await edit(`s.gold = 40; s.shop = ["i", "i", "i", "b", "r"]; s.fleet.fl[2].d = [];`);
  await page.evaluate(() => { window.__game.ui._fw.piece = 3; window.__game.ui.redraw(); });
  await tap('[data-a="fwbuy"][data-v="0"]'); s = await st();
  chk(s.save.gold === 39 && s.save.fleet.fl[2].d.length === 1 && s.save.shop[0] === null, "드론 구입 → 고른 기함의 격납고로 · 골드 −1 · 상점 칸 비움");
  await tap('[data-a="fwbuy"][data-v="1"]'); await tap('[data-a="fwbuy"][data-v="2"]'); s = await st();
  chk(s.save.fleet.fl[2].d.length === 1 && s.save.fleet.fl[2].d[0].s === 2, "같은 드론 셋 → ★2 하나로 합쳐진다");
  await tap('[data-a="fwbuy"][data-v="3"]'); s = await st();
  chk(s.save.fleet.fl[2].d.length === 2 && s.save.gold === 35, "폭격 드론 구입 (골드 2)");
  await tap('[data-a="fwsell"][data-v="1"]'); s = await st();
  chk(s.save.fleet.fl[2].d.length === 1 && s.save.gold === 37, "격납고의 드론을 누르면 판매 (값 그대로 돌려받는다)");
  await edit(`s.fleet.fl[2].d = Array.from({ length: 8 }, (_, i) => ({ k: i < 4 ? "b" : "s", s: 2 })); s.shop = ["r", "r", "r", "r", "r"];`);
  await page.evaluate(() => { window.__game.ui._fw.piece = 3; window.__game.ui.redraw(); });
  await tap('[data-a="fwbuy"][data-v="0"]'); s = await st();
  chk(s.save.fleet.fl[2].d.length === 8 && /가득/.test(s.msg), `격납고는 8기까지: "${s.msg}"`);
  await tap('[data-a="fwroll"]'); s = await st();
  chk(s.save.gold === 36 && s.save.shop.every((k) => k), "새로 고침: 골드 −1 · 상점 다섯 칸");
  await tap('[data-a="fwtab"][data-v="up"]'); await tap('[data-a="fwup"][data-v="hull"]'); s = await st();
  chk(s.save.fleet.up.hull === 1 && s.save.gold === 32, "강화: 전함 선체 1단계 (골드 4)");
  await tap('[data-a="fwtab"][data-v="card"]');
  const hand = await page.$$eval(".fwdock span.card .nm", (els) => els.map((e) => e.textContent));
  chk(hand.length === 4 && s.save.hand.length === 4 && s.save.deck.length === 8, `이번 라운드 손패 네 장: ${hand.join(", ")}`);
  await page.waitForTimeout(300); await shot("cards");
  await edit(`s.cshop = ["emp", "orbit"]; s.gold = 40;`);
  await tap('[data-a="fwcbuy"][data-v="0"]'); s = await st();
  chk(s.save.deck.length === 9 && s.save.deck[8].k === "emp" && s.save.gold === 36, "새 카드 구입 (희귀 4골드) → 덱 9장");
  await tap('[data-a="fwdeck"]'); await page.waitForTimeout(150);
  L = await layout(); chk(!L.small.length && !L.out, `덱 창: 작은 단추 없음 ${L.small}`);
  await shot("deck");
  await tap('[data-a="fwcup"][data-v="0"]'); s = await st();
  chk(s.save.deck[0].lv === 2 && s.save.gold === 31, "카드 강화 Lv2 (골드 5)");
  await tap('[data-a="fwdeck"]');

  // ── 6) 저장 → 새로 고침 → 이어 하기
  const before = JSON.stringify(s.save);
  await boot();
  await tap('.hcard[data-v="mission"]'); await tap('.hcard[data-v="fleetwar"]'); await boardReady(); s = await st();
  chk(s.bd && JSON.stringify(s.save) === before, "새로 고침 뒤에도 같은 행성 판 · 같은 배치·골드·정찰");

  // ── 7) 자동 전투
  await edit(`s.scouted = [0]; s.foe.fl.forEach((f, i) => { f.x = i; f.y = 5; }); s.foe.bb.x = 3; s.foe.bb.y = 7; s.hand = [s.deck.findIndex((c) => c.k === "guard"), s.deck.findIndex((c) => c.k === "focus"), s.deck.findIndex((c) => c.k === "ping"), s.deck.findIndex((c) => c.k === "salvo")]; s.fleet.fl[2].d = [{ k: "i", s: 1 }, { k: "b", s: 1 }];`);
  const want = await page.evaluate(() => import("./js/fleetwarcore.js").then((FW) => { const s = FW.load(); return [FW.droneCount(s.fleet.fl), FW.droneCount(s.foe.fl), s.foe.tac.length]; }));
  await tap('[data-a="fwgo"]'); s = await st(); let B = await bat();
  chk(s.ui.battle && B.n === 18 && B.ships.join() === "9,9" && B.energy === 3 && B.cards.join() === "guard,focus,ping,salvo", `전투 시작: 함선 9 대 9 · 에너지 3 · 손패 ${B.cards}`);
  chk(B.hidden === 3 && B.seen === 6, `정찰한 구역의 적만 보인다 (보임 ${B.seen} · 숨음 ${B.hidden})`);
  chk((await page.$$(".fwside")).length === 0 && (await page.$$(".card.hand")).length === 4 && (await page.$$('[data-a="fwgo"]')).length === 0, "전투 화면: 옆 패널 없이 판 + 카드 네 장 (조종 없음)");
  await run(5); B = await bat();
  chk(B.drones[0] === want[0] && B.drones[1] === want[1], `드론 발진: 아군 ${B.drones[0]}/${want[0]} · 적 ${B.drones[1]}/${want[1]}`);
  await page.waitForTimeout(1500);
  L = await layout();
  chk(!L.hs && !L.small.length && !L.out && !L.blink, `전투 화면: 가로 넘침 없음 · 작은 단추 없음 ${L.small} · 화면 밖 ${L.out} · 무한 반복 애니메이션 ${L.blink}`);
  await tap('.card.hand[data-v="0"]'); B = await bat();
  chk(B.energy <= 3 && B.buf.includes("guard") && B.hand[0] === -1 && B.used === 1, `카드(방어 진형)를 누르면 바로 쓴다 · 에너지 ${B.energy} · 손패 자리 비움`);
  await tap('.card.hand[data-v="1"]'); s = await st();
  chk(s.ui.arm === 1 && /구역을 누르세요/.test(s.msg) && await page.$eval('.card.hand[data-v="1"]', (e) => e.classList.contains("arm")), "구역 카드(집중 포화)를 누르면 구역 고르기");
  await shot("battle-cards");
  await tapTile(1, 6); B = await bat(); s = await st();
  chk(s.ui.arm === -1 && B.buf.includes("focus") && B.used === 2 && B.hand[1] === -1, "판의 구역을 누르면 그 구역에 카드를 쓴다");
  await run(4); B = await bat();
  chk(B.hand[0] >= 0 && B.hand[1] >= 0, `쓴 자리는 덱에서 다시 채운다 (${B.cards})`);
  const eb = B.energy; await page.evaluate(() => { window.__game.ui._fw.B.energy = 0; }); await page.waitForTimeout(500);
  chk(await page.$eval('.card.hand[data-v="2"]', (e) => e.disabled), "에너지가 모자라면 카드를 쓸 수 없다");
  await page.evaluate((e) => { window.__game.ui._fw.B.energy = e; }, eb);
  await tap('[data-a="fwspeed"]'); s = await st(); chk(s.ui.speed === 2, "2배속");
  await tap('[data-a="fwspeed"]');
  await tap('[data-a="fwcam"]'); s = await st(); chk(s.ui.cam === "all", "시점: 전체");
  await page.evaluate(() => { const g = window.__game, B = g.ui._fw.B; for (const u of B.units) if (!u.drone) { u.hp = u.max; } });
  await page.waitForTimeout(4000); await shot("battle");
  const fxN = await page.evaluate(() => { const bd = window.__game.ui._board; return bd.shots.filter((x) => x.on).length + bd.booms.filter((x) => x.on).length; });
  chk(fxN > 0, `포화·폭발이 판 위에 그려진다 (${fxN})`);
  await tap('[data-a="fwcam"]'); await page.waitForTimeout(3500); await shot("battle-zoom");
  await run(30); B = await bat();
  chk(B.tac.every((x) => x) && B.tac.length === want[2], `적도 전술을 쓴다 (${B.tac.length}개)`);
  const p0 = await pts();
  await force(true);
  await waitOv(); s = await st();
  const p1 = await pts();
  chk(s.ov === "Mercury 점령" && s.map && s.save.done[0] === 1 && s.save.at === -1 && s.save.deck.length === 10 && p1 - p0 === 220 + 500, `적 주 전함 격침 → 승리 → Mercury 점령(1승) · 새 카드 · 포인트 +${p1 - p0}`);
  await shot("conquest");
  await tap('[data-a="fwok"]'); s = await st();
  const view = await page.evaluate(() => window.__game.ui._holo.view.planets.map((p) => p.st).join());
  chk(!s.ov && view === "done,open,open,lock,lock,lock,lock" && await page.evaluate(() => window.__game.ui._holo.pl[0].own.visible), `성계도: Mercury 에 아군 색 고리 · 다음 열린 행성 Venus·Earth (${view})`);
  await page.waitForTimeout(1500); await shot("map-conquered");

  // ── 8) 다음 행성: 접근 건너뛰기 · 여러 번 이겨야 점령 · 패배
  await tapPlanet(1); await page.waitForTimeout(300);
  await page.touchscreen.tap(300, 200);
  const t0 = Date.now(); await page.waitForFunction(() => !!document.querySelector(".fwholo.bd"), null, { timeout: 20000 }); await boardReady(); s = await st();
  chk(s.save.at === 1 && s.bd, `접근 중에 누르면 건너뛴다 → Venus 판 (${Date.now() - t0}ms)`);
  const foe0 = JSON.stringify(s.save.foe);
  await tap('[data-a="fwgo"]');
  await force(true);
  await waitOv(); s = await st();
  chk(s.ov === "승리" && s.bd && s.save.wins[1] === 1 && !s.save.done[1] && s.save.rounds[1] === 1 && JSON.stringify(s.save.foe) !== foe0 && s.save.scouted.length === 0 && s.save.free === 1, "Venus 1승(2승 필요) → 다음 라운드: 적 배치가 바뀌고 다시 안개 · 무료 정찰 1");
  await tap('[data-a="fwok"]');
  const lv0 = s.save.lives;
  await tap('[data-a="fwgo"]');
  await force(false);
  await waitOv(); s = await st();
  chk(s.ov === "패배" && s.save.lives === lv0 - 1 && s.save.wins[1] === 1 && s.bd, `내 주 전함 격침 → 패배 · 지휘력 ${lv0} → ${s.save.lives}`);
  await shot("lose");
  await tap('[data-a="fwok"]');
  await tap('[data-a="fwgo"]'); await tap('[data-a="fwskip"]'); await waitOv(); s = await st();
  chk(/승리|패배|점령/.test(s.ov) && s.save.rounds[1] === 3 && !s.ui.battle, `건너뛰기 → 바로 판정 (${s.ov})`);
  await tap('[data-a="fwok"]'); s = await st();
  if (s.save.at === 1) { await tap(".fwscr .bk"); s = await st(); chk(s.map && s.save.at === -1 && s.save.foeAt === 1, "← 성계도로 (행성 진행은 남는다)"); }
  // 지휘력 0 → 전쟁 끝
  await edit(`s.lives = 1; s.at = -1;`);
  const open1 = await page.evaluate(() => import("./js/fleetwarcore.js").then((FW) => [0, 1, 2, 3].filter((i) => FW.isOpen(FW.load(), i))[0]));
  await tapPlanet(open1); await page.touchscreen.tap(300, 200); await boardReady();
  await tap('[data-a="fwgo"]');
  await force(false);
  await waitOv(); s = await st();
  chk(/지휘력 소진/.test(s.ov) && s.save.over === "lose" && s.map, `지휘력 0 → 전쟁 끝 (${s.ov})`);
  await tap('[data-a="fwnewyes"]'); s = await st();
  chk(!s.save && s.map, "새 전쟁 → 처음부터");

  // ── 9) 태양계 정복 보상은 한 번
  await page.evaluate(() => import("./js/fleetwarcore.js").then((FW) => { const s = FW.newState("normal", 11); s.done = [1, 1, 1, 1, 1, 1, 0]; s.wins[6] = 2; FW.store(s); window.__game.ui.show("setup"); }));
  await tapPlanet(6); await page.touchscreen.tap(300, 200); await boardReady(); s = await st();
  chk(s.save.at === 6 && (await page.$$(".fwz")).length === 8, "Neptune 판: 구역 8개");
  const p2 = await pts();
  await tap('[data-a="fwgo"]');
  await force(true);
  await waitOv(); s = await st();
  const p3 = await pts();
  chk(s.ov === "태양계 정복" && s.save.over === "win" && s.save.paid === 1 && p3 - p2 === Math.round(220 * 2.2) + Math.round(500 * 2.5) + 5000, `일곱 행성 점령 → 태양계 정복 · 포인트 +${p3 - p2} (라운드 + 점령 + 정복 5000)`);
  await page.waitForTimeout(1200); await shot("victory");
  await page.evaluate(() => window.__game.ui.show("setup")); chk(await pts() === p3, "정복 보상은 한 번만");
  await tap('[data-a="fwnewyes"]');

  // ── 10) 규칙 표본: 자동 판정 · 안개 · 전력
  const rule = await page.evaluate(() => import("./js/fleetwarcore.js").then((FW) => {
    const out = { wins: 0, n: 0, t: 0, same: true, cap: true };
    for (let i = 0; i < 6; i++) { const s = FW.newState("normal", 500 + i); FW.enter(s, 0); for (let k = 0; k < 5; k++) FW.buy(s, k); const a = FW.runToEnd(FW.newBattle(s, true)), B2 = FW.newBattle(s, true); const b = FW.runToEnd(B2); out.n++; out.t += B2.t; if (a.win) out.wins++; if (a.win !== b.win) out.same = false; }
    const s = FW.newState("normal", 9); for (const f of s.fleet.fl) { f.d = Array.from({ length: 8 }, () => ({ k: "b", s: 3 })); if (!FW.buy(Object.assign(s, { gold: 99, shop: ["i", "i", "i", "i", "i"] }), 0, s.fleet.fl.indexOf(f))) out.cap = false; }
    const e = FW.newState("easy", 3), h = FW.newState("hard", 3); FW.enter(e, 1); FW.enter(h, 1);
    out.diff = [FW.droneCount(e.foe.fl), FW.droneCount(h.foe.fl), e.lives, h.lives, h.foe.tac.length - e.foe.tac.length];
    return out;
  }));
  chk(rule.same && rule.wins >= 4 && rule.cap, `자동 판정: 같은 배치는 같은 결과 · Mercury 첫 라운드 ${rule.wins}/${rule.n}승 (평균 ${(rule.t / rule.n).toFixed(0)}초) · 격납고 8기 한도`);
  chk(rule.diff[0] < rule.diff[1] && rule.diff[2] > rule.diff[3] && rule.diff[4] === 1, `난이도: 적 드론 쉬움 ${rule.diff[0]} < 어려움 ${rule.diff[1]} · 지휘력 ${rule.diff[2]} > ${rule.diff[3]} · 어려움은 적 전술 +1`);

  // ── 11) 행성마다 판 모습 · 최대 규모 성능 (보통 품질)
  const names = ["mercury", "venus", "earth", "mars", "jupiter", "saturn", "neptune"];
  for (let p = 0; p < 7; p++) {
    await page.evaluate((p) => import("./js/fleetwarcore.js").then((FW) => { const s = FW.newState("normal", 21 + p); for (let i = 0; i < p; i++) s.done[i] = 1; for (const f of s.fleet.fl) f.d = Array.from({ length: 8 }, (_, j) => ({ k: "ibsr"[(j + f.x) % 4], s: 1 + (j % 4 === 0) })); FW.enter(s, p); for (const f of s.foe.fl) f.d = Array.from({ length: 8 }, (_, j) => ({ k: "ibsr"[j % 4], s: 1 })); s.scouted = FW.zones(p).filter((z) => z.kind === "foe").slice(0, 1).map((z) => z.i); FW.store(s); const u = window.__game.ui; u._fw.B = null; u._fw.report = null; u.show("setup"); }), p);
    await boardReady(); await page.waitForTimeout(600); await shot(`board-${names[p]}`);
    if (p === 5) {
      const pp = await perf();
      chk(pp.q === "med" && pp.calls < 70 && pp.tris < 120000, `보통 품질 준비 화면(1 + 8 + 64): 그리기 ${pp.calls}회 · 삼각형 ${pp.tris} · ${pp.fps}fps`);
      await tap('[data-a="fwgo"]'); await run(6); await page.waitForTimeout(2500);
      B = await bat(); const pb = await perf();
      chk(B.n === 146 && pb.calls < 80 && pb.tris < 160000, `보통 품질 전투 최대 규모(유닛 ${B.n}): 그리기 ${pb.calls}회 · 삼각형 ${pb.tris} · ${pb.fps}fps`);
      await shot("battle-max");
      await tap('[data-a="fwskip"]'); await waitOv(); await tap('[data-a="fwok"]');
    }
  }
  // 낮음 · 높음 품질
  for (const q of ["low", "high"]) {
    await page.evaluate((q) => import("./js/config.js").then((C) => { C.settings.quality = q; const g = window.__game; g.applyQuality(); g.ui._board.p = -1; g.ui.show("setup"); }), q);
    await boardReady(); const pq = await perf(2);
    chk(pq.q === q && pq.calls < 90, `${q === "low" ? "낮음" : "높음"} 품질 행성 판: 그리기 ${pq.calls}회 · 삼각형 ${pq.tris}`);
  }
  await page.evaluate(() => import("./js/config.js").then((C) => { C.settings.quality = "med"; window.__game.applyQuality(); }));
  await tap(".fwscr .bk"); await page.waitForTimeout(600);
  const ph = await perf(2);
  chk(ph.calls < 120 && ph.tris < 60000, `성계도: 그리기 ${ph.calls}회 · 삼각형 ${ph.tris}`);

  chk(errs.length === 0, `페이지 오류 없음 ${errs.slice(0, 3).join(" / ")}`);
  console.log(fails ? `\n실패 ${fails}건` : "\n모두 통과");
  await b.close();
  process.exit(fails ? 1 : 0);
})();
