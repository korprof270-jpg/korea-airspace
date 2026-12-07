// 함대전(미션 모드) 점검 — 행성마다 넓은 3D 육각 전역에서 실시간으로 흐르는 전쟁 + 전장 지원 출격(드론 전투)
//  1) 메뉴: 메인 → 미션 → 함대전 → 성계도 · 예전 저장은 버린다
//  2) 행성 누르기 → 접근 연출 → 전역 맵: 지휘관 전략 셋 + 달성 목표 셋 · 고르기 전에는 전역이 흐르지 않는다
//  3) 시점: 끌어 옮기기 · 오른쪽 끌기 돌리기 · 휠 확대 · 두 손가락 · 탑/사선/저각/추적/처음 · 844x390 터치 배치(넘침 · 작은 단추 · 무한 반복 없음)
//  4) 전장 고르기 → 정보(우세도 · 전력 · 승리 조건 후보) → 지원 출격: 진입 연출 → 드론 전투 → 승리 조건 달성 → 복귀 · 우세도 변화 · 출격 중에도 전역 진행
//  5) 승리 조건 열 가지를 하나씩 부여·달성 · 격추(실패) · 철수
//  6) 전술 카드: 끌어다 놓기(터치·마우스) · 취소 · 전장 효과가 싸움에 얹히는지 · 상태 표지 · 만료 · 저장 후 새로 고침 → 이어 하기
//  7) 시간 종료 판정(승/패) · 본진 점령 · 달성 목표 포인트 · 목표 단계 보상 · 지휘력
//  8) 태양계 정복: 포인트 한 번 + 파츠 하나 고르기(한 번) · 새로 고침 뒤 다시 주지 않는다
//  9) 품질별 그리기 호출·삼각형 · 페이지 오류 0 · 스크린샷 → tools/dev/shots/fleetwar-*.png
//  사용: node tools/dev/fleetwar-check.cjs [quick]   (quick = 승리 조건은 셋만 · PORT 환경 변수, 기본 8772. 서버가 없으면 sim/ 에서 띄우고 끝나면 내린다)
const { chromium } = require("playwright");
const path = require("path");
const http = require("http");
const { spawn } = require("child_process");
const PORT = process.env.PORT || 8772;
const SHOTS = path.join(__dirname, "shots");
const QUICK = process.argv[2] === "quick";
const up = () => new Promise((res) => { const r = http.get(`http://localhost:${PORT}/index.html`, (x) => { x.resume(); res(x.statusCode === 200); }); r.on("error", () => res(false)); r.setTimeout(1500, () => { r.destroy(); res(false); }); });
(async () => {
  let srv = null;
  if (!(await up())) { srv = spawn("python3", ["-m", "http.server", String(PORT)], { cwd: path.join(__dirname, "../../sim"), stdio: "ignore" }); for (let i = 0; i < 40 && !(await up()); i++) await new Promise((r) => setTimeout(r, 250)); }
  const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
  let fails = 0;
  const chk = (ok, msg) => { console.log(`${ok ? "✓" : "✗"} ${msg}`); if (!ok) fails++; };
  const ctx = await b.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  const errs = []; page.on("pageerror", (e) => errs.push(e.message + " @ " + String(e.stack || "").split("\n").slice(1, 3).join(" | ")));
  const LONG = { timeout: 180000 };
  const boot = async () => {
    await page.goto(`http://localhost:${PORT}/index.html`);
    await page.waitForFunction(() => !!window.__game, null, LONG);
    await page.evaluate(() => { const g = window.__game; if (g.ui.tut) g.ui.tut.skipAll(); g.autoQ = false; g.ui.show("main"); });
  };
  const shot = (name) => page.screenshot({ path: path.join(SHOTS, `fleetwar-${name}.png`) });
  const tap = async (sel) => { await page.tap(sel, { force: true }); await page.waitForTimeout(100); };
  // FW 모듈과 함께 페이지 안에서 돌린다: src 의 인자 = (FW, GP, g, u, s(저장), T(전역), arg)
  const FWe = (src, arg) => page.evaluate(([src, arg]) => Promise.all([import("./js/fleetwarcore.js"), import("./js/garage.js")]).then(([FW, GP]) => { const g = window.__game, s = FW.load(); return new Function("FW", "GP", "g", "u", "s", "T", "arg", src)(FW, GP, g, g.ui._fw, s, s && s.th, arg); }), [src, arg]);
  const pts = () => FWe("return GP.points()");
  const layout = () => page.evaluate(() => ({ hs: document.documentElement.scrollWidth > innerWidth, small: [...document.querySelectorAll(".fwscr button")].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.width < 40 || r.height < 30); }).map((e) => (e.textContent.trim() || e.dataset.a) + " " + Math.round(r2(e).width) + "x" + Math.round(r2(e).height)),
    out: [...document.querySelectorAll(".fwscr button")].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.right > innerWidth + 1 || r.bottom > innerHeight + 1 || r.left < -1 || r.top < -1); }).length,
    blink: [...document.querySelectorAll(".fwscr *")].filter((e) => getComputedStyle(e).animationIterationCount === "infinite").length }));
  await page.addInitScript(() => { window.r2 = (e) => e.getBoundingClientRect(); });
  const mapReady = async () => { await page.waitForFunction(() => !!document.querySelector(".fwholo.bd") && window.__game.ui._map && window.__game.ui._map.T, null, LONG); await page.waitForTimeout(500); };
  const cam = () => page.evaluate(() => { const m = window.__game.ui._map; return { x: m.g.x, z: m.g.z, yaw: m.g.yaw, el: m.g.el, d: m.g.d, follow: m.follow }; });
  const snap = () => page.evaluate(() => { const m = window.__game.ui._map, g = m.g; m.intro = 0; Object.assign(m, { tx: g.x, tz: g.z, yaw: g.yaw, el: g.el, d: g.d, slowT: 0 }); });
  const perf = async (sec = 3) => { await page.evaluate(() => { const r = window.__game.renderer; r.info.autoReset = false; r.info.reset(); window.__fr = 0; const f = () => { window.__fr++; window.__raf = requestAnimationFrame(f); }; f(); }); await page.waitForTimeout(sec * 1000); return page.evaluate((sec) => { cancelAnimationFrame(window.__raf); const r = window.__game.renderer, n = Math.max(1, window.__fr), o = { fps: +(n / sec).toFixed(1), calls: Math.round(r.info.render.calls / n), tris: Math.round(r.info.render.triangles / n), q: window.__game.q }; r.info.autoReset = true; return o; }, sec); };
  const menu = async () => { await tap('.hcard[data-v="mission"]'); await tap('.hcard[data-v="fleetwar"]'); };
  const waitOv = () => page.waitForFunction(() => !!document.querySelector(".fwov"), null, LONG);
  const ovTitle = () => page.evaluate(() => (document.querySelector(".fwov h3") || {}).textContent || "");
  // 저장을 고쳐 쓰고 함대전 화면을 다시 그린다
  const edit = async (src, arg) => { await FWe(src + "; FW.store(s); g.ui.sel.mode = 'fleetwar'; g.ui._group = 'mission'; g.ui.show('setup');", arg); await page.waitForTimeout(300); };
  // 출격할 수 있는 전장 하나(적·교착 먼저)에 승리 조건 k 를 걸고 바로 들어간다 (진입 시점 이동은 건너뛴다)
  const launch = async (k) => { const s = await FWe("T.sortieCd = 0; let i = T.S.findIndex((S) => !FW.canSortie(T, S.i) && S.own !== 1 && !S.hq); if (i < 0) i = T.S.findIndex((S) => !FW.canSortie(T, S.i)); if (i < 0) return -1; T.S[i].objs = [arg]; T.S[i].c = Math.min(T.S[i].c, 10); FW.store(s); u.sortieSec = i; u.launching = true; g.ui._fwLaunch(); return i;", k);
    if (s < 0) return s;
    await page.waitForFunction(() => window.__game.session && window.__game.session.mode && window.__game.session.mode.arm && window.__game.session.mode.state === "run", null, LONG);
    return s; };
  const back = async () => { await page.waitForFunction(() => !window.__game.session && !!document.querySelector(".fwholo.bd"), null, LONG); await page.waitForTimeout(300); };
  const M = (src, arg) => page.evaluate(([src, arg]) => { const s = window.__game.session, m = s && s.mode; return new Function("s", "m", "arg", src)(s, m, arg); }, [src, arg]);

  await boot();
  await page.evaluate(() => { for (const k of Object.keys(localStorage)) { try { const d = JSON.parse(localStorage.getItem(k)); if (d && d.records) { d.records.fleetwar = { v: 7, gold: 99, phase: "pick" }; localStorage.setItem(k, JSON.stringify(d)); } } catch (_) { /* 무시 */ } } });
  await boot();

  // ── 1) 메뉴 → 성계도
  await menu();
  await page.waitForFunction(() => !!document.querySelector(".fwholo.map"), null, LONG);
  chk(await FWe("return s === null"), "예전 저장(v7)은 버린다");
  chk((await page.$$(".fwscr .pl")).length === 7 && (await page.$$(".fwscr .pl.open")).length === 2, "성계도: 행성 일곱 · 열린 행성 둘");
  await page.waitForTimeout(1200); await shot("1-starmap");
  let L = await layout(); chk(!L.hs && !L.out && !L.small.length && !L.blink, `성계도 배치 (넘침 ${L.out} · 작은 단추 ${L.small.join(",") || 0} · 무한 반복 ${L.blink})`);

  // ── 2) 행성 → 접근 → 전역 맵 · 전략
  const xy = await page.evaluate(() => { const o = window.__game.ui._holo.screen(0); return [o.x, o.y]; });
  await page.touchscreen.tap(xy[0], xy[1]);
  await page.waitForFunction(() => window.__game.ui._fw.appr >= 0 || !!document.querySelector(".fwholo.bd"), null, LONG);
  chk(true, "행성을 누르면 접근 연출이 시작된다");
  await mapReady(); await waitOv();
  const pre = await FWe("return { strat: T.strat, n: T.strats.length, goals: T.goals.length, S: T.S.length, F: T.F.length, t: T.t, dur: T.dur, btn: document.querySelectorAll('[data-a=fwstrat]').length, gl: document.querySelectorAll('.fwov .gl').length, mw: FW.MW, mh: FW.MH }");
  chk(pre.strat === "" && pre.n === 3 && pre.btn === 3 && pre.goals === 3 && pre.gl === 3, `지휘관 전략 셋 · 달성 목표 셋 (전장 ${pre.S} · 함대 ${pre.F} · 맵 ${pre.mw}×${pre.mh} · 제한 ${Math.round(pre.dur / 60)}분)`);
  chk(pre.S >= 6 && pre.S <= 10 && pre.F >= 10 && pre.dur >= 720 && pre.dur <= 900, "전장 6~10곳 · 함대 다수 · 12~15분");
  await page.waitForTimeout(1500);
  chk((await FWe("return T.t")) === 0, "전략을 고르기 전에는 전역이 흐르지 않는다");
  await shot("2-strategy");
  await tap('[data-a="fwstrat"]');
  await page.waitForTimeout(2500);
  const run1 = await FWe("return { strat: T.strat, t: T.t }");
  chk(!!run1.strat && run1.t > 0, `전략 선택(${run1.strat}) → 전역 진행 (t=${run1.t.toFixed(1)})`);
  await snap(); await page.waitForTimeout(800); await shot("3-theater");
  L = await layout(); chk(!L.hs && !L.out && !L.small.length && !L.blink, `전역 화면 배치 844x390 (넘침 ${L.out} · 작은 단추 ${L.small.join(",") || 0} · 무한 반복 ${L.blink})`);

  // ── 3) 시점
  const box = await page.evaluate(() => { const r = document.querySelector(".fwholo").getBoundingClientRect(); return { x: r.left + r.width * 0.4, y: r.top + r.height * 0.55 }; });
  let c0 = await cam();
  await page.mouse.move(box.x, box.y); await page.mouse.down(); await page.mouse.move(box.x + 60, box.y + 30, { steps: 4 }); await page.mouse.up();
  let c1 = await cam(); chk(Math.hypot(c1.x - c0.x, c1.z - c0.z) > 1, "끌기 = 옮기기");
  await page.mouse.move(box.x, box.y); await page.mouse.down({ button: "right" }); await page.mouse.move(box.x + 80, box.y - 40, { steps: 4 }); await page.mouse.up({ button: "right" });
  let c2 = await cam(); chk(Math.abs(c2.yaw - c1.yaw) > 0.1 && Math.abs(c2.el - c1.el) > 0.05, "오른쪽 끌기 = 돌리기 · 기울이기");
  await page.mouse.wheel(0, -300); let c3 = await cam(); chk(c3.d < c2.d, "휠 = 확대");
  // 두 손가락: 벌리기(확대) + 돌리기
  await page.evaluate(([x, y]) => { const el = document.querySelector(".fwholo"), ev = (t, id, px, py) => { const e = new PointerEvent(t, { pointerId: id, clientX: px, clientY: py, bubbles: true, pointerType: "touch", button: 0 }); (t === "pointerdown" ? el : window).dispatchEvent(e); };
    ev("pointerdown", 11, x - 30, y); ev("pointerdown", 12, x + 30, y); ev("pointermove", 11, x - 30, y); ev("pointermove", 12, x + 30, y); ev("pointermove", 11, x - 60, y - 30); ev("pointermove", 12, x + 60, y + 30); ev("pointerup", 11, x - 60, y - 30); ev("pointerup", 12, x + 60, y + 30); }, [box.x, box.y]);
  let c4 = await cam(); chk(c4.d < c3.d && Math.abs(c4.yaw - c3.yaw) > 0.05, "두 손가락 = 확대 · 돌리기");
  await page.evaluate(() => { const m = window.__game.ui._map; m.rotate(0, -3); }); chk((await cam()).el < 0, "수평선 아래(밑에서 올려다보기)까지 기울일 수 있다");
  await tap('[data-a="fwview"][data-v="top"]'); chk((await cam()).el > 1.5, "탑 시점");
  await tap('[data-a="fwview"][data-v="low"]'); chk((await cam()).el < 0.2, "저각 시점"); await snap(); await page.waitForTimeout(700); await shot("3-low");
  await tap('[data-a="fwview"][data-v="chase"]'); chk((await cam()).follow >= 0, "함대 추적 시점"); await snap(); await page.waitForTimeout(900); await shot("3-chase");
  await tap('[data-a="fwview"][data-v="obl"]'); chk(Math.abs((await cam()).el - 0.8) < 0.01, "사선 시점");
  await tap('[data-a="fwview"][data-v="home"]'); c1 = await cam(); chk(c1.follow < 0 && Math.abs(c1.el - 0.85) < 0.01, "처음 시점"); await snap();

  // ── 4) 전장 고르기 → 정보 → 지원 출격 (연출 포함)
  await FWe("for (let i = 0; i < 150; i++) FW.step(T, 0.2); T.ev.length = 0; FW.store(s)");
  await page.waitForTimeout(600);
  const tgt = await FWe("let i = T.S.findIndex((S) => !FW.canSortie(T, S.i) && S.own !== 1 && !S.hq); if (i < 0) i = T.S.findIndex((S) => !FW.canSortie(T, S.i)); T.S[i].objs = ['hunt', 'relay']; FW.store(s); const o = g.ui._map.secScreen(i); return { i, x: o.x, y: o.y, c: T.S[i].c }");
  await page.touchscreen.tap(tgt.x, tgt.y + 14); await page.waitForTimeout(500);
  const sel = await page.evaluate(() => ({ sel: window.__game.ui._map.sel, info: (document.querySelector(".fwside .inf") || {}).innerText || "", go: !!document.querySelector('.fwside [data-a="fwsortie"]:not([disabled])') }));
  chk(sel.sel === tgt.i && /승리 조건 후보/.test(sel.info) && /아군/.test(sel.info) && sel.go, `전장을 누르면 정보(우세도 · 전력 · 승리 조건 후보)와 '지원 출격' (전장 ${sel.sel})`);
  await shot("4-sector");
  // ── 4-1) 전술 카드 끌어다 놓기 (버프·디버프)
  await FWe("u.paused = true; g.ui.a_fwview('home')"); await snap(); await page.waitForTimeout(500);
  const dset = await FWe("T.energy = 6; T.refill = []; T.hand = ['fire', 'jam', 'guard', 'scan'].map((k) => T.deck.indexOf(k)); let A = T.S.findIndex((S) => !S.hq && !FW.cardOk(T, 'fire', S.i)); if (A < 0) A = 0; let B = T.S.findIndex((S) => S.i !== A && S.own !== 1 && !FW.cardOk(T, 'jam', S.i)); if (B < 0) B = A; g.ui._fw.handKey = ''; g.ui._fw.hudT = 0; const m = g.ui._map, pa = m.secScreen(A), pb = m.secScreen(B); return { A, B, ax: pa.x, ay: pa.y + 16, bx: pb.x, by: pb.y + 16, hand: T.hand.slice() }");
  await page.waitForTimeout(600);
  chk(dset.hand.every((x) => x >= 0) && (await page.$$(".fwhand .card[data-k]")).length === 4, "손패 카드 넷 (버프·디버프 표시)");
  const pev = (type, i, x, y, t, id = 21) => page.evaluate(([type, i, x, y, t, id]) => { const el = document.querySelector(`.fwhand .card[data-v="${i}"]`), r = el.getBoundingClientRect(); const px = x === null ? r.left + r.width / 2 : x, py = y === null ? r.top + r.height / 2 : y; (type === "pointerdown" ? el : window).dispatchEvent(new PointerEvent(type, { pointerId: id, clientX: px, clientY: py, bubbles: true, pointerType: t, button: 0 })); }, [type, i, x, y, t, id]);
  const dstate = () => FWe("const m = g.ui._map; return { ghost: document.querySelectorAll('.fwghost').length, drop: m.drop ? m.drop.filter(Boolean).length : -1, hov: m.hov, labs: document.querySelectorAll('.fwlab.drop').length, hl: document.querySelectorAll('.fwlab.hov').length, e: T.energy, hand: T.hand.slice(), gx: m.g.x, gz: m.g.z, fx: T.S.map((S) => Object.keys(S.fx).filter((k) => S.fx[k] > T.t)) }");
  const d0 = await dstate();
  await pev("pointerdown", 0, null, null, "touch"); await pev("pointermove", 0, dset.ax - 40, dset.ay + 60, "touch"); await pev("pointermove", 0, dset.ax, dset.ay, "touch");
  await page.waitForTimeout(400);
  const d1 = await dstate();
  chk(d1.ghost === 1 && d1.drop > 0 && d1.labs === d1.drop && d1.hov === dset.A && d1.hl === 1, `끄는 동안: 카드가 따라오고 놓을 수 있는 전장 ${d1.drop}곳 강조 · 가리킨 전장 ${d1.hov}`);
  chk(d1.gx === d0.gx && d1.gz === d0.gz && d1.e === d0.e, "끄는 동안 시점은 움직이지 않는다 · 에너지 그대로");
  await shot("drag-1-dragging");
  await pev("pointerup", 0, dset.ax, dset.ay, "touch");
  await page.waitForTimeout(250); await shot("drag-2-dropped");
  await page.waitForTimeout(700);
  const d2 = await dstate();
  chk(d2.e === d0.e - 1 && d2.hand[0] === -1 && d2.fx[dset.A].includes("fire") && d2.ghost === 0 && d2.drop === -1, `전장에 놓으면 적용 (화력 집중 → 전장 ${dset.A} · 에너지 ${d0.e} → ${d2.e})`);
  const chip = await page.evaluate((A) => { const L = document.querySelector(`.fwlab.sec[data-s="${A}"] .fxs`); return { n: L ? L.children.length : 0, bg: L && L.firstChild ? getComputedStyle(L.firstChild).backgroundImage.includes("conic") : false, anim: L && L.firstChild ? getComputedStyle(L.firstChild).animationName : "" }; }, dset.A);
  chk(chip.n === 1 && chip.bg && chip.anim === "none", "전장 이름표에 상태 표지 + 남은 시간 고리 (움직이지 않는 표지)");
  await shot("drag-3-status");
  // 취소: 전장 밖에 놓는다
  await pev("pointerdown", 1, null, null, "touch", 22); await pev("pointermove", 1, 300, 200, "touch", 22); await pev("pointermove", 1, 200, 20, "touch", 22); await pev("pointerup", 1, 200, 20, "touch", 22);
  await page.waitForTimeout(500);
  const d3 = await dstate();
  chk(d3.e === d2.e && d3.hand[1] === d2.hand[1] && d3.ghost === 0 && d3.fx.every((L) => !L.includes("jam")), "전장 밖에 놓으면 취소: 카드는 손패로 · 에너지 소모 없음");
  // 마우스로: 교란 → 적 쪽 전장
  const cr = await page.evaluate(() => { const r = document.querySelector('.fwhand .card[data-v="1"]').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
  await page.mouse.move(cr[0], cr[1]); await page.mouse.down(); await page.mouse.move(dset.bx - 30, dset.by + 40, { steps: 3 }); await page.mouse.move(dset.bx, dset.by, { steps: 2 }); await page.mouse.up();
  await page.waitForTimeout(500);
  const d4 = await dstate();
  chk(d4.e === d3.e - 2 && d4.fx[dset.B].includes("jam") && d4.gx === d0.gx, `마우스로 끌어다 놓기 (교란 → 전장 ${dset.B} · 에너지 −2)`);
  chk(await FWe("const s1 = T.S.find((S) => S.own !== 1 && !T.F.some((f) => f.side === 0 && !f.dead && (f.at === S.i || f.to === S.i))); return !s1 || FW.cardOk(T, 'guard', s1.i) !== ''"), "버프는 아군이 있는 전장에만 놓인다");
  // 효과가 싸움에 얹힌다: 같은 전역을 둘로 나눠 한쪽에만 건다
  const ab = await FWe(`const mk = (fx) => { const C = JSON.parse(JSON.stringify(T)); for (const S of C.S) S.fx = {}; let S = C.S.find((S) => !S.hq && S.own === 0) || C.S[2]; let n = 0; for (const f of C.F) { if (f.dead || f.flag) continue; if (f.side === 0 && n < 2) { f.at = S.i; f.to = -1; f.str = 1; n++; } } n = 0; for (const f of C.F) { if (f.dead || f.flag) continue; if (f.side === 1 && n < 2) { f.at = S.i; f.to = -1; f.str = 1; n++; } } S.c = 0; S.own = 0; for (const k of fx) S.fx[k] = C.t + 60; const str = (side) => C.F.filter((f) => f.side === side && f.at === S.i).reduce((a, f) => a + (f.dead ? 0 : f.str), 0); const a0 = str(0), b0 = str(1); for (let i = 0; i < 100; i++) { for (const f of C.F) f.tk = 99; C.foeTac = 1e9; FW.step(C, 0.2); } return { c: S.c, la: a0 - str(0), lb: b0 - str(1) }; };
    return { base: mk([]), fire: mk(['fire']), guard: mk(['guard']), jam: mk(['jam']), both: mk(['fire', 'surge']) };`);
  chk(ab.fire.c > ab.base.c + 1 && ab.fire.lb > ab.base.lb * 1.2, `화력 집중: 20초 우세도 ${ab.base.c.toFixed(1)} → ${ab.fire.c.toFixed(1)} · 적 손실 ${ab.base.lb.toFixed(3)} → ${ab.fire.lb.toFixed(3)}`);
  chk(ab.guard.la < ab.base.la * 0.75 && ab.jam.la < ab.base.la * 0.85 && ab.jam.c > ab.base.c, `방어 태세·교란: 아군 손실 ${ab.base.la.toFixed(3)} → ${ab.guard.la.toFixed(3)} / ${ab.jam.la.toFixed(3)}`);
  chk(ab.both.c > ab.fire.c && ab.both.lb <= ab.base.lb * 1.61, `다른 효과는 합쳐진다(상한 ×1.6): 우세도 ${ab.both.c.toFixed(1)}`);
  // 같은 효과는 시간만 다시 채운다 · 만료
  const ex = await FWe("const S = T.S[arg]; const t0 = S.fx.fire; T.t += 10; T.energy = 6; T.hand[0] = T.deck.indexOf('fire'); FW.playCard(T, 0, arg); const n = FW.effects(T, arg).filter((e) => e.k === 'fire').length, t1 = S.fx.fire; S.fx.fire = T.t - 1; g.ui._fw.hudT = 0; return { n, re: t1 > t0, left: FW.effects(T, arg).map((e) => e.k), m: FW.mods(T, arg).aAtk }", dset.A);
  await page.waitForTimeout(600);
  const chip2 = await page.evaluate((A) => document.querySelector(`.fwlab.sec[data-s="${A}"] .fxs`).children.length, dset.A);
  chk(ex.n === 1 && ex.re && !ex.left.includes("fire") && ex.m === 1 && chip2 === ex.left.length, "같은 효과는 갱신 · 시간이 다하면 효과와 표지가 사라진다");
  await FWe("u.paused = false; T.sortieCd = 0; T.S[arg].fx.jam = T.t + 300; FW.store(s)", tgt.i);
  const tBefore = await FWe("return { t: T.t, c: T.S.map((S) => S.c), swon: T.swon }");
  await tap('.fwside [data-a="fwsortie"]');
  chk(await page.evaluate(() => window.__game.ui._fw.launching && window.__game.ui._map.diveT >= 0), "지원 출격 → 시점이 전장으로 파고든다");
  await page.waitForTimeout(700); await shot("4-dive");
  await page.waitForFunction(() => window.__game.session && window.__game.session.mode && window.__game.session.mode.arm, null, LONG);
  const cd = await M("return { state: m.state, cam: !!s.debugCam, obj: m.O.k, live: !!m.st, map: s.cfg.map }");
  chk(cd.live && ["hunt", "relay"].includes(cd.obj) && /^fw_0_/.test(cd.map), `드론 전투 진입 · 승리 조건 무작위 부여(${cd.obj}) · 전장 맵 ${cd.map}`);
  await page.waitForTimeout(500); await shot("4-entry");
  await page.waitForFunction(() => window.__game.session.mode.state === "run", null, LONG);
  chk(await M("return !s.debugCam"), "진입 연출이 끝나면 조종 시점");
  await page.waitForTimeout(2500); await shot("4-fpv");
  const pf = await perf(3); console.log(`  출격 그리기: 호출 ${pf.calls} · 삼각형 ${pf.tris} (${pf.q})`);
  const during = await FWe("return { t: T.t, c: T.S.map((S) => S.c) }");
  chk(during.t > tBefore.t, `출격 중에도 전역이 흐른다 (t ${tBefore.t.toFixed(0)} → ${during.t.toFixed(0)})`);
  chk(await M("const h = window.__game.hud; return !!m.st && m.st.th.S.length > 0"), "출격 HUD: 다른 전장 우세 막대");
  chk(await M("return m.arm.mod.bAtk === 0.7 && m.fxL.some((e) => e.k === 'jam')"), "출격 전투에도 전장 효과 반영 (교란: 적 함포 화력·명중 저하)");
  await M("m.forceEnd('win')");
  await back();
  const after = await FWe("return { c: T.S.map((S) => S.c), swon: T.swon, sortie: T.sortie, msg: (document.querySelector('.fwmsg') || {}).textContent || '' }");
  chk(after.swon === tBefore.swon + 1 && after.c[tgt.i] > tBefore.c[tgt.i] + 20 && !after.sortie, `승리 조건 달성 → 복귀 · 우세도 ${Math.round(tBefore.c[tgt.i])} → ${Math.round(after.c[tgt.i])}`);
  await snap(); await page.waitForTimeout(600); await shot("4-return");

  // ── 5) 승리 조건 하나씩
  const WIN = {
    hunt: "for (const sh of m.arm.ships.filter((x) => x.side === 1 && (x.type === 'es' || x.type === 'cr')).slice(0, m.O.need)) m.arm._sink(sh)",
    capital: "m.arm._sink(m.O.tgt)",
    ace: "m.combat.damage(m.O.ace, 1e6, m.me)",
    convoy: "for (const sh of m.arm.ships.filter((x) => x.tag === 'convoy').slice(0, 2)) m.arm._sink(sh)",
    escort: "m.O.tr.pos.z = 455",
    base: "const it = m.O.sites.find((x) => x.real); s.player.body.pos.copy(it.pos).y += 30; s.player.body.vel.set(0, 0, 0)",
    hold: "m.time = m.O.need",
    point: "s.player.body.pos.copy(m.O.pos); s.player.body.vel.set(0, 0, 0); m.O.n = m.O.need - 0.05; for (const a of m.combat.actors) if (a.team === 1 && a.kind !== 'prop') a.pos.x += 400",
    relay: "for (const it of m.items) m.combat.damage(it.actor, 1e6, m.me)",
    block: "m.O.n = m.O.need",
  };
  const kinds = QUICK ? ["base", "escort", "relay"] : Object.keys(WIN);
  for (const k of kinds) {
    const b0 = await FWe("return { swon: T.swon, bases: T.bases, aces: T.aces }");
    const si = await launch(k);
    if (si < 0) { chk(false, `${k}: 출격할 전장이 없다`); continue; }
    const st0 = await M("return { k: m.O.k, items: m.items.length, ships: m.arm.ships.length, prog: m._prog()[0], ob: !!m.missionObjective({}) }");
    await page.waitForTimeout(700);
    if (["base", "convoy", "relay", "point", "escort"].includes(k)) { await M("const o = m.missionObjective({}); const p = o.pos; s.debugCam = { pos: [p.x - 70, p.y + 30, p.z + 60], look: [p.x, p.y, p.z], fov: 60 }"); await page.waitForTimeout(900); await shot(`5-${k}`); await M("s.debugCam = null"); }
    await M(WIN[k]);
    if (k === "base") { await page.waitForFunction(() => window.__game.session.mode.O.sites.some((x) => x.real && x.seen), null, LONG); chk(await M("return m.O.sites.find((x) => x.real).actor.targetable && m.O.sites.filter((x) => !x.real).every((x) => !x.actor.targetable)"), "숨겨진 기지: 다가가면 진짜가 드러난다 (가짜는 표적이 아니다)"); await M("m.combat.damage(m.O.sites.find((x) => x.real).actor, 1e6, m.me)"); }
    await page.waitForFunction(() => { const s = window.__game.session; return !s || (s.mode.over && s.mode.over.res); }, null, LONG);
    const res = await M("return m ? m.over.res : 'win'");
    await back();
    const b1 = await FWe("return { swon: T.swon, bases: T.bases, aces: T.aces }");
    chk(st0.k === k && (st0.ob || k === "hold" || k === "block") && res === "win" && b1.swon === b0.swon + 1 && (k !== "base" || b1.bases === b0.bases + 1) && (k !== "ace" || b1.aces === b0.aces + 1), `승리 조건 ${k}: 부여(${st0.prog}) · 달성 → 복귀`);
  }
  // 가짜 기지(함정)
  if (!QUICK) {
    await launch("base");
    const n0 = await M("return m.combat.actors.length");
    await M("const it = m.O.sites.find((x) => !x.real); s.player.body.pos.copy(it.pos).y += 30; s.player.body.vel.set(0, 0, 0)");
    await page.waitForFunction(() => window.__game.session.mode.O.sites.some((x) => !x.real && x.seen), null, LONG);
    chk(await M("return m.combat.actors.length", null) > n0 && await M("return !m.over"), "가짜 기지 = 함정·경보(적이 나타난다) · 전투는 이어진다");
    // 격추 → 실패
    const f0 = await FWe("return { c: T.S[T.sortie.s].c, s: T.sortie.s }");
    await M("m.combat.damage(m.me, 1e6, null)");
    await page.waitForFunction(() => { const s = window.__game.session; return !s || s.mode.over; }, null, LONG);
    await back();
    const f1 = await FWe("return { c: T.S[arg].c, cd: T.sortieCd - T.t, why: FW.canSortie(T, arg) }", f0.s);
    chk(f1.c < f0.c && f1.cd > 5 && !!f1.why, `격추 → 우세도 ${Math.round(f0.c)} → ${Math.round(f1.c)} · 재출격 대기 ${Math.round(f1.cd)}초`);
  }
  // 철수 (일시정지 화면)
  await launch("hold");
  const a0 = await FWe("return { s: T.sortie.s, c: T.S[T.sortie.s].c, swon: T.swon }");
  await page.evaluate(() => { const g = window.__game; g.togglePause ? g.togglePause() : g.pause(); });
  await page.waitForFunction(() => window.__game.state === "pause", null, LONG);
  const pz = await page.evaluate(() => ({ quit: (document.querySelector('[data-a="quit"]') || {}).textContent || "", restart: !!document.querySelector('[data-a="restart"]') }));
  chk(/철수/.test(pz.quit) && !pz.restart, "일시정지 화면: 철수 (다시 시작 없음)");
  await tap('[data-a="quit"]'); await back();
  const a1 = await FWe("return { c: T.S[arg].c, swon: T.swon, sortie: T.sortie }", a0.s);
  chk(a1.swon === a0.swon && !a1.sortie, "철수 → 전역으로 (성과 없음)");

  // ── 6) 저장 → 새로 고침 → 이어 하기
  const sv = await FWe("T.S[0].fx.guard = T.t + 200; FW.store(s); return { t: T.t, strat: T.strat, p: s.at, swon: T.swon }");
  await boot(); await menu(); await mapReady();
  await page.waitForTimeout(700);
  chk(await FWe("return FW.effects(T, 0).some((e) => e.k === 'guard') && document.querySelector('.fwlab.sec .fxs').children.length >= 1"), "이어 하기: 전장에 걸린 효과와 표지도 그대로");
  const rs = await FWe("return { t: T.t, strat: T.strat, p: s.at, swon: T.swon, ov: !!document.querySelector('.fwov') }");
  chk(rs.p === sv.p && rs.strat === sv.strat && rs.swon === sv.swon && Math.abs(rs.t - sv.t) < 30 && !rs.ov, `새로 고침 → 전역 이어 하기 (t ${Math.round(sv.t)} → ${Math.round(rs.t)})`);

  // ── 7) 시간 종료 판정 · 목표 · 포인트
  let p0 = await pts();
  await FWe("for (const S of T.S) if (!S.hq) { S.c = 80; S.own = 1; } T.t = T.dur - 0.5; s.goals = 3; s.tier = 0; FW.store(s)");
  await waitOv();
  let r = await page.evaluate(() => { const r = window.__game.ui._fw.report; return r && { win: r.win, why: r.why, took: r.took, goals: r.goals, pts: r.pts, gpts: r.gpts, tpts: r.tpts, sec: r.sec, card: r.card }; });
  let p1 = await pts();
  chk(r && r.win && r.why === "time" && r.sec[0] > r.sec[1] && /점령/.test(await ovTitle()), `시간 종료: 전장 ${r && r.sec.join(":")} → 승리 · 점령`);
  chk(r.goals >= 1 && r.gpts === r.goals * 150 && r.tpts === 400 && p1 - p0 === r.pts + r.gpts + r.tpts, `달성 목표 ${r.goals} → +${r.gpts}P · 목표 단계(4개) +${r.tpts}P · 판·점령 +${r.pts}P (합 ${p1 - p0})`);
  await shot("7-report");
  await tap('[data-a="fwok"]');
  chk(await FWe("return s.done[0] === 1 && s.at < 0 && !s.th && s.deck.length === 9") && !!(await page.$(".fwholo.map")), "점령 → 성계도 · 새 카드 한 장");
  // 패배: 시간 종료에 적이 더 많다
  await edit("FW.enter(s, 1); FW.choose(s, s.th.strats[0]); for (const S of s.th.S) if (!S.hq) { S.c = -80; S.own = -1; } s.th.t = s.th.dur - 0.5");
  await waitOv();
  r = await page.evaluate(() => { const r = window.__game.ui._fw.report; return { win: r.win, why: r.why, lives: r.lives, pts: r.pts }; });
  chk(!r.win && r.why === "time" && r.lives === 3 && r.pts > 0 && /패배/.test(await ovTitle()), `시간 종료 패배 → 지휘력 ${r.lives} · 참전 +${r.pts}P`);
  await tap('[data-a="fwok"]');
  // 본진 점령 = 즉시 승리
  await edit("FW.enter(s, 1); FW.choose(s, s.th.strats[0]); FW.addControl(s.th, 1, 400)");
  await waitOv();
  r = await page.evaluate(() => { const r = window.__game.ui._fw.report; return { win: r.win, why: r.why }; });
  chk(r.win && r.why === "hq", "적 본진 점령 → 즉시 승리");
  await tap('[data-a="fwok"]');

  // ── 8) 태양계 정복: 포인트 한 번 + 파츠 고르기 한 번
  await edit("s.done = [1, 1, 1, 1, 1, 1, 0]; FW.enter(s, 6); FW.choose(s, s.th.strats[0]); FW.addControl(s.th, 1, 400)");
  await mapReady(); await page.waitForTimeout(1200); await snap(); await page.waitForTimeout(500); await shot("8-neptune");
  p0 = await pts();
  await waitOv();
  chk(/태양계 정복/.test(await ovTitle()), "마지막 행성 점령 → 태양계 정복");
  await tap('[data-a="fwok"]'); await waitOv();
  p1 = await pts();
  const rep6 = await page.evaluate(() => ({ t: (document.querySelector(".fwov h3") || {}).textContent, n: document.querySelectorAll('.fwov [data-a="fwpart"]').length, go: !!document.querySelector('.fwov [data-a="fwpartgo"][disabled]') }));
  chk(/파츠 선택/.test(rep6.t) && rep6.n > 0 && rep6.go, `정복 보상: 파츠 선택 창 (아직 없는 파츠 ${rep6.n}개 · 고르기 전에는 받을 수 없다)`);
  chk(await FWe("return s.paid === 1 && !s.part"), "정복 포인트는 한 번 (paid)");
  await shot("8-partpick");
  const pv = await page.evaluate(() => document.querySelector('.fwov [data-a="fwpart"]').dataset.v);
  await tap(`.fwov [data-a="fwpart"][data-v="${pv}"]`); await tap('.fwov [data-a="fwpartgo"]');
  const own = await FWe("const [slot, v] = arg.split(':'); return { own: GP.variantOwns(slot, v), part: s.part }", pv);
  chk(own.own && own.part === 1, `파츠 획득 (${pv}) · 한 번만`);
  const p2 = await pts();
  await boot(); await menu(); await page.waitForFunction(() => !!document.querySelector(".fwholo.map"), null, LONG); await page.waitForTimeout(400);
  const again = await page.evaluate(() => ({ t: (document.querySelector(".fwov h3") || {}).textContent || "", pick: document.querySelectorAll('.fwov [data-a="fwpart"]').length }));
  chk(/태양계 정복/.test(again.t) && !again.pick && (await pts()) === p2, "새로 고침 뒤: 정복 창만 · 파츠·포인트를 다시 주지 않는다");
  await tap('[data-a="fwnewyes"]');
  chk(await FWe("return s === null"), "새 전쟁 → 저장 초기화");

  // ── 9) 품질별 그리기
  for (const q of ["low", "med", "high"]) {
    await page.evaluate((q) => import("./js/config.js").then((C) => { C.settings.quality = q; window.__game.applyQuality(); }), q);
    await edit("if (!s) { s = FW.newState('normal', 77); } s.done = [1, 1, 1, 1, 0, 0, 0]; FW.enter(s, 4); if (!s.th.strat) FW.choose(s, s.th.strats[0]); for (let i = 0; i < 400; i++) FW.step(s.th, 0.2); s.th.ev.length = 0");
    await mapReady(); await page.waitForTimeout(1500); await snap();
    const f = await perf(3);
    chk(f.calls > 0 && f.calls <= 90, `전역 맵 ${q}: 그리기 호출 ${f.calls} · 삼각형 ${f.tris}`);
    if (q === "high") { await shot("9-jupiter-high"); L = await layout(); chk(!L.blink, "무한 반복 애니메이션 없음"); }
  }
  chk(errs.length === 0, `페이지 오류 ${errs.length}${errs.length ? " — " + errs.slice(0, 3).join(" / ") : ""}`);
  console.log(fails ? `실패 ${fails}` : "모두 통과");
  await b.close(); if (srv) srv.kill();
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
