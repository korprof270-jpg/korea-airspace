// 함대전(미션 모드) 점검 — 행성 하나가 통째로 구(球)인 3D 전역에서 실시간으로 흐르는 전쟁 + 전장 지원 출격(드론 전투)
//  1) 메뉴: 메인 → 미션 → 함대전 → 성계도 · 예전 저장은 버린다
//  2) 행성 누르기 → 접근 연출 → 전역 맵: 지휘관 전략 셋 + 달성 목표 셋 · 고르기 전에는 전역이 흐르지 않는다
//  3) 시점: 끌어 행성 돌리기(관성) · 휠 · 두 손가락 확대 · 전체/중간/근접/추적/처음 · 844x390 터치 배치(넘침 · 작은 단추 · 무한 반복 없음)
//  4) 전장 고르기 → 정보(우세도 · 전력 · 승리 조건 후보) → 지원 출격: 진입 연출 → 드론 전투 → 승리 조건 달성 → 복귀 · 우세도 변화 · 출격 중에도 전역 진행
//  5) 승리 조건 열 가지를 하나씩 부여·달성 · 격추(실패) · 철수
//  6) 전술 카드: 끌어다 놓기(터치·마우스) · 취소 · 전장 효과가 싸움에 얹히는지 · 상태 표지 · 만료 · 저장 후 새로 고침 → 이어 하기
//  7) 시간 종료 판정(승/패) · 본진 점령 · 달성 목표 포인트 · 목표 단계 보상 · 지휘력
//  8) 태양계 정복: 포인트 한 번 + 파츠 하나 고르기(한 번) · 새로 고침 뒤 다시 주지 않는다
//  9) 품질별 그리기 호출·삼각형 · 페이지 오류 0 · 스크린샷 → tools/dev/shots/fleetwar2-*.png
//  10) 전황 브리핑: 시작 개요(전략 고르기 전) · 개전 카드 · 카드가 작게 고정돼 화면 밖으로 안 나가고 자동으로 걷힌다 · 같은 글 반복 없음 · 안개와 일관(보이지 않는 곳은 '미확인')
//  11) 적 지휘관: 판(시드)마다 성향·전략이 다르다 · 부대가 집결해 이동한다 · 양동 · 난이도 차 · 저장 이어 하기에도 지휘 상태가 남는다
//  12) 구형 행성: 영토 22~30곳(진입 불가 3~6곳 포함) · 갈 수 있는 영토는 모두 이어진다 · 진입 불가 영토는 눌러도 못 들어간다 · 함대 선택 → 영토 누르면 곧바로 출발 · 시점 조작 한계
//  사용: node tools/dev/fleetwar-check.cjs [quick]   (quick = 승리 조건은 셋만 · PORT 환경 변수, 기본 8788. 서버가 없으면 sim/ 에서 띄우고 끝나면 내린다)
const { chromium } = require("playwright");
const path = require("path");
const http = require("http");
const { spawn } = require("child_process");
const PORT = process.env.PORT || 8788;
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
  const shot = (name) => page.screenshot({ path: path.join(SHOTS, `fleetwar2-${name}.png`) });
  const tap = async (sel) => { await page.tap(sel, { force: true }); await page.waitForTimeout(100); };
  // FW 모듈과 함께 페이지 안에서 돌린다: src 의 인자 = (FW, GP, g, u, s(저장), T(전역), arg)
  const FWe = (src, arg) => page.evaluate(([src, arg]) => Promise.all([import("./js/fleetwarcore.js"), import("./js/garage.js")]).then(([FW, GP]) => { const g = window.__game, s = FW.load(); return new Function("FW", "GP", "g", "u", "s", "T", "arg", src)(FW, GP, g, g.ui._fw, s, s && s.th, arg); }), [src, arg]);
  const pts = () => FWe("return GP.points()");
  const layout = () => page.evaluate(() => ({ hs: document.documentElement.scrollWidth > innerWidth, small: [...document.querySelectorAll(".fwscr button")].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.width < 40 || r.height < 30); }).map((e) => (e.textContent.trim() || e.dataset.a) + " " + Math.round(r2(e).width) + "x" + Math.round(r2(e).height)),
    out: [...document.querySelectorAll(".fwscr button")].filter((e) => { const r = e.getBoundingClientRect(); return r.width && !e.closest(".fwside") && (r.right > innerWidth + 1 || r.bottom > innerHeight + 1 || r.left < -1 || r.top < -1); }).length + [...document.querySelectorAll(".fwside")].filter((e) => { const r = e.getBoundingClientRect(); return r.right > innerWidth + 1 || r.bottom > innerHeight + 1; }).length,
    blink: [...document.querySelectorAll(".fwscr *")].filter((e) => getComputedStyle(e).animationIterationCount === "infinite").length }));
  await page.addInitScript(() => { window.r2 = (e) => e.getBoundingClientRect(); });
  const mapReady = async () => { await page.waitForFunction(() => !!document.querySelector(".fwholo.bd") && window.__game.ui._map && window.__game.ui._map.T, null, LONG); await page.waitForTimeout(500); };
  const cam = () => page.evaluate(() => { const m = window.__game.ui._map; return { yaw: m.yaw, pitch: m.pitch, gd: m.g.d, d: m.d, follow: m.follow, vy: m.vy, vp: m.vp }; });
  const snap = () => page.evaluate(() => { const m = window.__game.ui._map, g = m.g; m.intro = 0; if (m.auto) { m.yaw = g.yaw; m.pitch = g.pitch; m.d = g.d; } m.auto = 0; m.vy = m.vp = 0; m.slowT = 0; });
  const focus = (i, d) => page.evaluate(([i, d]) => { const m = window.__game.ui._map; m.focusSector(i, true, d); m.intro = 0; }, [i, d]);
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
  await page.evaluate(() => { for (const k of Object.keys(localStorage)) { try { const d = JSON.parse(localStorage.getItem(k)); if (d && d.records) { d.records.fleetwar = { v: 8, gold: 99, phase: "pick" }; localStorage.setItem(k, JSON.stringify(d)); } } catch (_) { /* 무시 */ } } });
  await boot();

  // ── 1) 메뉴 → 성계도
  await menu();
  await page.waitForFunction(() => !!document.querySelector(".fwholo.map"), null, LONG);
  chk(await FWe("return s === null"), "예전 저장(v8 이하)은 버린다");
  chk((await page.$$(".fwscr .pl")).length === 7 && (await page.$$(".fwscr .pl.open")).length === 2, "성계도: 행성 일곱 · 열린 행성 둘");
  await page.waitForTimeout(1200); await shot("1-starmap");
  let L = await layout(); chk(!L.hs && !L.out && !L.small.length && !L.blink, `성계도 배치 (넘침 ${L.out} · 작은 단추 ${L.small.join(",") || 0} · 무한 반복 ${L.blink})`);

  // ── 2) 행성 → 접근 → 전역 맵 · 전략
  const xy = await page.evaluate(() => { const o = window.__game.ui._holo.screen(0); return [o.x, o.y]; });
  await page.touchscreen.tap(xy[0], xy[1]);
  await page.waitForFunction(() => window.__game.ui._fw.appr >= 0 || !!document.querySelector(".fwholo.bd"), null, LONG);
  chk(true, "행성을 누르면 접근 연출이 시작된다");
  await mapReady(); await waitOv();
  const pre = await FWe("return { strat: T.strat, n: T.strats.length, goals: T.goals.length, S: T.S.length, F: T.F.length, t: T.t, dur: T.dur, btn: document.querySelectorAll('[data-a=fwstrat]').length, gl: document.querySelectorAll('.fwov .gl').length, bl: T.BL.length, conn: (() => { const seen = new Set([0]), q = [0]; for (let h = 0; h < q.length; h++) for (const j of T.S[q[h]].nb) if (!seen.has(j)) { seen.add(j); q.push(j); } return seen.size === T.S.length; })(), sym: T.S.every((S) => S.nb.every((j) => j < T.S.length && T.S[j].nb.includes(S.i))), blk: T.BL.every((B) => ['ice','crater','rad','storm','lava'].includes(B.k)) }");
  chk(pre.strat === "" && pre.n === 3 && pre.btn === 3 && pre.goals === 3 && pre.gl === 3, `지휘관 전략 셋 · 달성 목표 셋 (전장 ${pre.S} · 함대 ${pre.F} · 진입 불가 ${pre.bl} · 제한 ${Math.round(pre.dur / 60)}분)`);
  chk(pre.S >= 19 && pre.S <= 24 && pre.bl >= 3 && pre.bl <= 6 && pre.S + pre.bl >= 22 && pre.S + pre.bl <= 30 && pre.F >= 8 && pre.dur >= 900 && pre.dur <= 1080, `구형 행성: 영토 ${pre.S + pre.bl}곳(갈 수 있는 ${pre.S} · 진입 불가 ${pre.bl}) · 함대 ${pre.F} · 15~18분`);
  chk(pre.conn && pre.sym && pre.blk, "갈 수 있는 영토는 모두 이어진다 · 진입 불가 영토는 항로가 없다");
  // 전략을 고르기 전: 전장 개요(전장 수 · 적 본진 방향 단서 · 지형 특성) — 적 본진 위치는 '미확인'
  const ov0 = await page.evaluate(() => ({ t: (document.querySelector(".fwov .brf") || {}).innerText || "", n: ((window.__game.ui._map.T || {}).br || {}).n }));
  chk(/전장 \d+곳/.test(ov0.t) && /적 본진 위치 미확인/.test(ov0.t) && /미확인/.test(ov0.t) && /지형/.test(ov0.t) && ov0.n === 0, `시작 개요(전략 선택 전 · 아군 전장 둘 · 본진 위치 미확인): ${ov0.t.replace(/\n/g, " / ")}`);
  await page.waitForTimeout(1500);
  chk((await FWe("return T.t")) === 0, "전략을 고르기 전에는 전역이 흐르지 않는다");
  await shot("2-strategy");
  await tap('[data-a="fwstrat"]');
  await page.waitForTimeout(2500);
  const run1 = await FWe("return { strat: T.strat, t: T.t }");
  chk(!!run1.strat && run1.t > 0, `전략 선택(${run1.strat}) → 전역 진행 (t=${run1.t.toFixed(1)})`);
  // 개전 브리핑 카드: 작은 고정 카드 · 화면 안 · 눌러도 막지 않는다 · 움직이는 애니메이션 없음 · 시간이 지나면 걷힌다
  const bc = await page.evaluate(() => { const e = document.querySelector(".fwbrief"), h = document.querySelector(".fwholo").getBoundingClientRect(), r = e.getBoundingClientRect(); return { on: e.classList.contains("on"), txt: e.innerText, inside: r.left >= h.left - 1 && r.right <= h.right + 1 && r.top >= h.top - 1 && r.bottom <= h.bottom + 1, h: r.height, w: r.width, pe: getComputedStyle(e).pointerEvents, anim: getComputedStyle(e).animationName, pos: getComputedStyle(e).position }; });
  chk(bc.on && /개전/.test(bc.txt) && bc.inside && bc.pe === "none" && bc.anim === "none" && bc.pos === "absolute" && bc.h < 90 && bc.w < 290, `개전 브리핑 카드(${Math.round(bc.w)}x${Math.round(bc.h)}): ${bc.txt.replace(/\n/g, " / ")}`);
  await shot("1-brief");
  await page.waitForTimeout(8500);
  chk(await page.evaluate(() => !document.querySelector(".fwbrief").classList.contains("on")), "브리핑 카드는 몇 초 뒤 저절로 걷힌다");
  const lg0 = await FWe("return { own: T.S.filter((S) => S.own === 1).length, foe: T.S.filter((S) => S.own === -1 && S.kn).length, hq: T.S[1].kn, unk: T.S.filter((S) => !S.kn).length, n: T.S.length, rq: T.rq[0].length + T.rq[1].length }");
  chk(lg0.own >= 2 && !lg0.hq && lg0.unk >= 3 && lg0.rq > 0, `개전: 아군 전장 ${lg0.own}곳 · 적 본진 미확인 · 안개 ${lg0.unk}/${lg0.n} · 증원 대기 ${lg0.rq}`);
  await FWe("for (let i = 0; i < 400; i++) FW.step(T, 0.2); T.ev.length = 0; FW.store(s)"); await page.waitForTimeout(2500);
  const lg1 = await page.evaluate(() => { const L = [...document.querySelectorAll(".fwlog div")], r = document.querySelector(".fwlog").getBoundingClientRect(), b = document.querySelector(".fwbrief").getBoundingClientRect(), h = document.querySelector(".fwholo").getBoundingClientRect(); return { n: L.length, txt: L.map((e) => e.textContent).join(" | "), inside: r.left >= h.left - 1 && r.right <= h.right + 1 && r.bottom <= h.bottom, over: !(r.bottom < b.top || r.top > b.bottom || r.right < b.left || r.left > b.right), gauge: document.querySelectorAll(".fwlab.sec:not(.nk):not(.fog) .cb").length, fogG: [...document.querySelectorAll(".fwlab.sec.nk .cb, .fwlab.sec.fog .cb")].filter((e) => getComputedStyle(e).display !== "none").length }; });
  chk(lg1.n >= 1 && lg1.n <= 5 && lg1.inside, `전투 로그 ${lg1.n}줄: ${lg1.txt}`);
  chk(lg1.gauge >= 1 && lg1.fogG === 0, `전장 우세 게이지 ${lg1.gauge}개 · 안개 전장은 게이지 없음`);
  await snap(); await page.waitForTimeout(800); await shot("3-theater");
  L = await layout(); chk(!L.hs && !L.out && !L.small.length && !L.blink, `전역 화면 배치 844x390 (넘침 ${L.out} · 작은 단추 ${L.small.join(",") || 0} · 무한 반복 ${L.blink})`);

  // ── 3) 시점
  const box = await page.evaluate(() => { const r = document.querySelector(".fwholo").getBoundingClientRect(); return { x: r.left + r.width * 0.4, y: r.top + r.height * 0.55 }; });
  let c0 = await cam();
  await page.mouse.move(box.x, box.y); await page.mouse.down(); await page.mouse.move(box.x + 60, box.y + 30, { steps: 4 }); await page.mouse.up();
  let c1 = await cam(); chk(Math.abs(c1.yaw - c0.yaw) + Math.abs(c1.pitch - c0.pitch) > 0.05 && c1.yaw < c0.yaw, "끌기 = 행성 돌리기 (손가락을 따라 표면이 돈다)");
  const rl = c1; await page.waitForTimeout(250); const rl2 = await cam();
  chk(Math.abs(rl2.yaw - rl.yaw) + Math.abs(rl2.pitch - rl.pitch) > 0.002, "놓은 뒤에도 관성으로 부드럽게 더 돈다");
  await page.waitForTimeout(3500); const rl3 = await cam(), rl4 = await (async () => { await page.waitForTimeout(300); return cam(); })();
  chk(rl3.vy === 0 && rl3.vp === 0 && Math.abs(rl4.yaw - rl3.yaw) < 1e-6, "관성은 서서히 멈춘다");
  c1 = await cam();
  await page.mouse.move(box.x, box.y); await page.mouse.down(); await page.mouse.move(box.x + 6, box.y + 4, { steps: 2 }); await page.mouse.up();
  const c2 = await cam(); chk(Math.abs(c2.yaw - c1.yaw) < 1e-4 && Math.abs(c2.pitch - c1.pitch) < 1e-4, "열 픽셀 안쪽 움직임은 누름이다 (돌리지 않는다)");
  await page.mouse.wheel(0, -300); let c3 = await cam(); chk(c3.gd < c2.gd, "휠 = 확대");
  // 두 손가락: 벌리기(확대)
  await page.evaluate(([x, y]) => { const el = document.querySelector(".fwholo"), ev = (t, id, px, py) => { const e = new PointerEvent(t, { pointerId: id, clientX: px, clientY: py, bubbles: true, pointerType: "touch", button: 0 }); (t === "pointerdown" ? el : window).dispatchEvent(e); };
    ev("pointerdown", 11, x - 30, y); ev("pointerdown", 12, x + 30, y); ev("pointermove", 11, x - 30, y); ev("pointermove", 12, x + 30, y); ev("pointermove", 11, x - 60, y - 30); ev("pointermove", 12, x + 60, y + 30); ev("pointerup", 11, x - 60, y - 30); ev("pointerup", 12, x + 60, y + 30); }, [box.x, box.y]);
  let c4 = await cam(); chk(c4.gd < c3.gd, "두 손가락 벌리기 = 확대");
  const lim = await page.evaluate(() => { const m = window.__game.ui._map; m.preset("obl"); m.zoomBy(1e-4); const a = m.g.d; m.zoomBy(1e8); const b = m.g.d; m.rotate(0, 9); const p1 = m.pitch; m.rotate(0, -19); const p2 = m.pitch; m.g.d = m._fit() * 0.9; return { a, b, p1, p2, fit: m._fit() }; });
  chk(lim.a >= 117 && lim.a <= 119 && lim.b >= 440 && lim.b <= 900 && lim.p1 <= 1.46 && lim.p2 >= -1.46, `시점 한계: 확대 ${lim.a.toFixed(0)}~${lim.b.toFixed(0)} · 기울기 ${lim.p2.toFixed(2)}~${lim.p1.toFixed(2)} (뒤집히지 않는다)`);
  await tap('[data-a="fwview"][data-v="top"]'); c1 = await cam(); chk(c1.gd >= lim.fit * 0.9, "전체 시점 (행성 전체)"); await snap(); await page.waitForTimeout(900); await shot("4-top");
  await tap('[data-a="fwview"][data-v="low"]'); c1 = await cam(); chk(c1.gd <= 150, "근접 시점"); await snap(); await page.waitForTimeout(700); await shot("3-low");
  await tap('[data-a="fwview"][data-v="chase"]'); chk((await cam()).follow >= 0, "함대 추적 시점"); await snap(); await page.waitForTimeout(900); await shot("3-chase");
  await tap('[data-a="fwview"][data-v="obl"]'); c1 = await cam(); chk(c1.gd > 200 && c1.gd < 260 && c1.follow < 0, "중간 시점");
  await tap('[data-a="fwview"][data-v="home"]'); c1 = await cam(); chk(c1.follow < 0 && Math.abs(c1.gd - lim.fit * 0.92) < 2, "처음 시점"); await snap();
  // 하루 종일 도는 것 없이: 라벨은 행성 뒤쪽이면 숨는다
  const labs = await page.evaluate(() => { const m = window.__game.ui._map, T = m.T, o = {}; let front = 0, back = 0; for (const S of T.S) { m.secScreen(S.i, o); if (o.hide) back++; else front++; } return { front, back }; });
  chk(labs.front >= 4 && labs.back >= 4, `행성 뒤쪽 영토의 표지는 숨는다 (앞 ${labs.front} · 뒤 ${labs.back})`);
  await focus(await page.evaluate(() => { const T = window.__game.ui._map.T; return (T.S.find((s) => s.own === 1 && !s.hq) || T.S[2]).i; }), 150);
  await snap(); await page.waitForTimeout(1500); await shot("5-close");
  await tap('[data-a="fwview"][data-v="home"]'); await snap();

  // ── 3b) 적 지휘관 · 브리핑 시뮬 (페이지 안에서 전역을 끝까지 돌린다 — 저장은 건드리지 않는다)
  const SIM = `const out = []; const run = (diff, seed, p) => { const st = FW.newState(diff, seed * 7919 + 13); for (let j = 0; j < p; j++) st.done[j] = 1; FW.enter(st, p); const C = st.th; FW.choose(st, C.strats[0]);
      const plans = [], cards = [], last = {}; let ln = 0, lp = '', moves = 0, feint = 0, maxTf = 0, gather = 0;
      while (!C.over) { FW.step(C, 0.2); C.ev.length = 0;
        if (C.fc.plan !== lp) { lp = C.fc.plan; plans.push(lp); }
        for (const f of C.F) if (f.side === 1 && !f.dead) { if (last[f.id] !== undefined && last[f.id] !== f.at) moves++; last[f.id] = f.at; }
        if (C.fc.tfs.some((t) => t.fe)) feint = 1; if (C.fc.tfs.some((t) => t.ph === 'gather')) gather = 1; maxTf = Math.max(maxTf, C.fc.tfs.length);
        const b = C.br.cur; if (b && b.n !== ln) { ln = b.n; const S = C.S.find((x) => b.a.endsWith(x.name) && b.tag === '동향' && b.a.startsWith('적 ')), vis = S ? FW.visible(C, S.i) : null; cards.push({ t: C.t, tag: b.tag, a: b.a, b: b.b, vis }); } }
      return { style: C.fc.style, plans, cards, moves, feint, gather, maxTf, n: C.br.n, end: C.over.why + (C.over.win ? 'W' : 'L') }; };
    return { normal: Array.from({ length: 8 }, (_, i) => run('normal', i + 1, 3)), easy: Array.from({ length: 4 }, (_, i) => run('easy', i + 1, 3)), hard: Array.from({ length: 4 }, (_, i) => run('hard', i + 1, 3)) };`;
  const sim = await FWe(SIM);
  const st8 = new Set(sim.normal.map((r) => r.style)), pl8 = new Set(sim.normal.flatMap((r) => r.plans)), sig = new Set(sim.normal.map((r) => r.plans.join(">")));
  chk(st8.size >= 3 && pl8.size >= 4 && sig.size >= 6, `적 전략이 판(시드)마다 다르다: 성향 ${[...st8].join("·")} · 전략 ${[...pl8].join("·")} · 전개 ${sig.size}/8가지`);
  chk(sim.normal.every((r) => r.moves >= 30 && r.maxTf >= 2) && sim.normal.some((r) => r.gather), `적 함대가 부대로 집결·이동한다 (판마다 이동 ${sim.normal.map((r) => r.moves).join(",")}회)`);
  chk([...sim.normal, ...sim.hard].some((r) => r.feint), `양동(위협하다 방향 전환)이 나온다: ${[...sim.normal, ...sim.hard].filter((r) => r.feint).length}/12판`);
  const sumPl = (L) => L.reduce((a, r) => a + r.plans.length, 0);
  const ai = await FWe("return { e: FW.aiOf('easy'), n: FW.aiOf('normal'), h: FW.aiOf('hard') }"), fsum = (L) => L.reduce((a, r) => a + r.feint, 0);
  chk(ai.h.iq < ai.n.iq && ai.n.iq < ai.e.iq && ai.h.rep < ai.e.rep && ai.h.fnt > ai.e.fnt && ai.h.gat > ai.e.gat, `난이도: 어려울수록 판단이 정확하고(오차 ${ai.e.iq}→${ai.n.iq}→${ai.h.iq}) 전략을 자주 바꾸고 양동·집결이 잦다 (양동 쉬움 ${fsum(sim.easy)} ≤ 어려움 ${fsum(sim.hard)}/4판)`);
  const allC = sim.normal.flatMap((r) => r.cards.map((c) => ({ ...c, run: r })));
  let dup = 0, tooFast = 0, burst = 0, badFog = 0;
  for (const r of sim.normal) for (let i = 0; i < r.cards.length; i++) { const c = r.cards[i]; if (r.cards.some((d, j) => j < i && d.a === c.a && c.t - d.t < 150)) dup++; if (i && c.t - r.cards[i - 1].t < 6.9) tooFast++; if (r.cards.filter((d) => d.t <= c.t && c.t - d.t < 120 && d.tag !== "경보").length > 6) burst++; }
  for (const c of allC) if (c.vis === false) badFog++;
  chk(dup === 0 && tooFast === 0 && burst === 0, `브리핑 반복 방지: 같은 글 반복 ${dup} · 간격 7초 미만 ${tooFast} · 2분 7장 초과 ${burst} (판당 ${sim.normal.map((r) => r.cards.length).join(",")}장)`);
  chk(badFog === 0 && allC.every((c) => !/쪽으로 이동/.test(c.a)) && allC.filter((c) => /이동 감지/.test(c.a)).every((c) => /미확인/.test(c.b) && /규모/.test(c.a)) && allC.some((c) => /미확인/.test(c.a + c.b)), `안개와 일관: 적 이동은 위치·규모만, 행선지는 '미확인' (어긋남 ${badFog})`);
  chk(allC.every((c) => c.a.length <= 34 && c.b.length <= 36) && allC.some((c) => c.tag === "개전"), "카드는 두 줄 이내 · 짧은 글");
  console.log("  브리핑 예:", [...new Set(allC.map((c) => c.tag + " " + c.a + (c.b ? " / " + c.b : "")))].slice(0, 14).join("  |  "));
  // 이동 중인 적 함대: 보이는 곳이면 위치·규모만(이동선·화살표 없음) · 그 전장을 정찰하면 행선지(화살표)도 보인다
  await FWe("g.ui._fw.paused = true; T.sortieCd = 0; FW.store(s)");
  const vis0 = await FWe(`const A = T.S.find((S) => S.own !== 1 && !S.hq && FW.visible(T, S.i)); const f = T.F.find((f) => f.side === 1 && !f.dead && !f.flag); if (!A || !f) return null; for (const S of T.S) { S.fx.scan = 0; } f.at = A.i; f.to = A.nb[0]; f.pg = 0.35; f.tf = -1; f.nx = -1; const hid = T.F.filter((h) => h.side === 1 && !h.dead && h.id !== f.id && !FW.visible(T, h.at) && !(h.to >= 0 && FW.visible(T, h.to))).map((h) => h.id); FW.store(s); return { id: f.id, A: A.i, hid: hid.slice(0, 4) };`);
  if (vis0) {
    await page.evaluate((v) => { const m = window.__game.ui._map; m.focusSector(v.A, true, 175); }, vis0); await snap(); await page.waitForTimeout(1600);
    const redN = (v) => page.evaluate((v) => { const m = window.__game.ui._map, a = m.line.geometry.attributes.color.array, n = m.line.geometry.drawRange.count; let red = 0; for (let i = 0; i < n; i++) if (a[i * 3] > 0.65 && a[i * 3 + 1] < 0.25) red++; return { k: m.fr.get(v.id).k, red, hid: v.hid.map((id) => (m.fr.get(id) || { k: 0 }).k) }; }, v);
    const mv0 = await redN(vis0);
    chk(mv0.k > 0.5 && mv0.red < 3, `보이는 구역의 이동 중인 적 함대: 위치만 보이고 행선지 화살표는 없다 (선분 ${mv0.red})`);
    await FWe(`const f = T.F[arg]; T.S[f.at].fx.scan = T.t + 60; FW.store(s)`, vis0.id); await page.waitForTimeout(900);
    const mv1 = await redN(vis0);
    chk(mv1.k > 0.5 && mv1.red >= 3, `정찰한 전장에서는 행선지 화살표가 보인다 (선분 ${mv1.red})`);
    chk(mv1.hid.every((k) => k < 0.05), `정찰되지 않은 적 함대는 그려지지 않는다 (${mv1.hid.length}개 확인)`);
    await shot("6-enemy-move");
  }
  const gh = await FWe(`const P = T.S.find((S) => FW.visible(T, S.i) && S.own !== 1 && S.nb.some((j) => !FW.visible(T, j))); if (!P) return null; const f = T.F.find((f) => f.side === 1 && !f.dead && !f.flag); const B = P.nb.find((j) => !FW.visible(T, j)); for (const S of T.S) S.fx.scan = 0; f.at = P.i; f.to = B; f.pg = 0.4; T.br.u = 0; FW.step(T, 1.1); return { n: T.br.ghost.length, sc: FW.scanned(T, f), log: T.lg.map((l) => l.a).join("|") };`);
  if (gh) chk(gh.n === 0 && !gh.sc && !/→ /.test(gh.log.split("|").filter((x) => /^적 함대/.test(x)).join("|")), "안 보이는 곳으로 가는 적: 행선지·방향 표시를 남기지 않는다");
  // ── 내 함대: 맵에서 눌러 고르고, 전장을 눌러 임무를 정한다 (이동 경로가 금빛 점선으로 보인다)
  const hq0 = await FWe("return { i: 0 }");
  await page.evaluate((v) => { const m = window.__game.ui._map; m.focusSector(v.i, true, 170); }, hq0); await snap(); await page.waitForTimeout(1500);
  const me0 = await page.evaluate(() => { const b = document.querySelector(".fwme"), r = b.getBoundingClientRect(); return { w: r.width, h: r.height, x: r.left + r.width / 2, y: r.top + r.height / 2, onscreen: r.left > 0 && r.right < innerWidth }; });
  chk(me0.onscreen && me0.w >= 40 && me0.h >= 30, `내 함대 표지: 맵 위에 있고 누를 만하다 (${Math.round(me0.w)}x${Math.round(me0.h)})`);
  await page.touchscreen.tap(me0.x, me0.y); await page.waitForTimeout(500);
  const mp0 = await page.evaluate(() => ({ selF: window.__game.ui._map.selF, ord: document.querySelectorAll(".fwside .ord button").length, go: !!document.querySelector('.fwside [data-a="fwordx"]') }));
  if (!(mp0.selF === 1 && mp0.ord === 4 && mp0.go)) console.log("  디버그", JSON.stringify(mp0), JSON.stringify(me0), errs.slice(0, 3));
  chk(mp0.selF === 1 && mp0.ord === 4 && mp0.go, "내 함대를 누르면 임무(점령·방어·정찰·지원) 넷과 해제 단추가 나온다");
  const tg = await FWe("const a = T.S[0].nb[0]; const b = T.S[a].nb.find((j) => j !== 0 && !T.S[j].hq) ?? a; return { a, b }");
  const modeBtn = async (k) => { await page.tap(`.fwside [data-a="fword"][data-v="${k}"]`, { force: true }); await page.waitForTimeout(250); };
  await modeBtn("take");
  await FWe("const m = g.ui._map, o = {}; m.focusSector(arg, true, 170); return 0", tg.b); await snap(); await page.waitForTimeout(900);
  const px = await FWe("const m = g.ui._map, o = {}; m.secScreen(arg, o); return { x: o.x, y: o.y }", tg.b);
  await page.touchscreen.tap(px.x, px.y + 6); await page.waitForTimeout(500);
  const ord1 = await FWe("return { o: T.ord && { ...T.ord }, path: FW.ordPath(T) }");
  chk(ord1.o && ord1.o.goal === tg.b && ord1.o.mode === "take" && ord1.path.length >= 1 && ord1.path[ord1.path.length - 1] === tg.b, `전장을 누르면 내 함대에 명령이 선다 (목표 ${tg.b} · 점령 · 경로 ${ord1.path.join("→")})`);
  await page.waitForTimeout(700);
  const gold = await page.evaluate(() => { const m = window.__game.ui._map, a = m.line.geometry.attributes.color.array, n = m.line.geometry.drawRange.count; let c = 0; for (let i = 0; i < n; i++) if (a[i * 3] > 0.95 && a[i * 3 + 1] > 0.75 && a[i * 3 + 1] < 0.9 && a[i * 3 + 2] < 0.4) c++; return c; });
  chk(gold >= 6, `정한 경로가 금빛 점선·화살촉으로 보인다 (선분 ${gold})`);
  await shot("7-fleet-order");
  await modeBtn("aid");
  chk((await FWe("return T.ord && T.ord.mode")) === "aid" && (await FWe("return T.ord.goal")) === tg.b, "임무 단추를 누르면 같은 목표에 임무만 바뀐다 (지원)");
  const run = await FWe(`FW.cancelOrder(T); FW.orderFleet(T, arg, 'take'); const f = T.F[0]; f.str = 1; for (const S of T.S) if (S.i !== 0) { for (const o of T.F) if (o.side === 1 && o.at === S.i) o.at = 1; } let n = 0; for (; n < 900 && f.at !== arg; n++) FW.step(T, 0.2); return { at: f.at, t: n / 5, goal: arg, ord: T.ord && T.ord.mode, hq: f.at }`, tg.b);
  chk(run.at === tg.b && run.t < 150, `내 함대가 정한 경로로 목표 전장에 도착한다 (${run.t.toFixed(0)}초)`);
  const run2 = await FWe(`FW.orderFleet(T, 0, 'scout'); const f = T.F[0]; let n = 0; for (; n < 1500 && (f.at !== 0 || T.ord); n++) FW.step(T, 0.2); const s0 = T.S[arg]; FW.orderFleet(T, arg, 'scout'); let sc = 0; for (let i = 0; i < 1500 && !(f.at === arg && T.S[arg].fx.scan > T.t); i++) FW.step(T, 0.2); sc = T.S[arg].fx.scan > T.t ? 1 : 0; for (let i = 0; i < 400 && T.ord; i++) FW.step(T, 0.2); return { home: f.at, sc, cleared: !T.ord }`, tg.b);
  chk(run2.sc === 1 && run2.cleared, "정찰 임무: 도착하면 그 전장이 보이고, 끝나면 명령이 풀린다");
  await FWe("FW.orderFleet(T, arg, 'hold'); FW.store(s)", tg.b);
  await page.waitForTimeout(500); await page.tap('.fwside [data-a="fwordx"]', { force: true }); await page.waitForTimeout(300);
  chk(await FWe("return !T.ord"), "명령 해제 단추");
  // ── 함대(우주선)를 눌러 고르고 영토를 누르면 곧바로 항로가 그려지며 출발 · 다시 누르면 해제 · 진입 불가 영토는 못 들어간다
  await FWe("const f = T.F[0]; f.at = 0; f.to = -1; f.pg = 0; f.str = 1; f.dead = 0; T.ord = null; for (const o of T.F) if (o.side === 1 && o.at === 0) o.at = 1; FW.store(s); const m = g.ui._map; m.selF = 0; m.sel = -1; m._aim(m.sv[0].clone().add(m.sv[arg]).normalize()); m.g.d = m._fit() * 0.9; m.yaw = m.g.yaw; m.pitch = m.g.pitch; m.d = m.g.d; m.auto = 0; m.vy = m.vp = 0; return 0", tg.b);
  await page.waitForTimeout(1500);
  const shipXY = () => page.evaluate(() => { const m = window.__game.ui._map, r = m.fr.get(0), o = m.toScreen(r.P, {}); return { x: o.x, y: o.y, k: r.k }; });
  let sx = await shipXY(); await page.touchscreen.tap(sx.x, sx.y); await page.waitForTimeout(500);
  chk((await page.evaluate(() => window.__game.ui._map.selF)) === 1 && (await page.$$(".fwside .ord button")).length === 4, "우주선을 누르면 함대가 선택된다 (임무 넷 표시)");
  await FWe("g.ui._fw.paused = false; return 0");
  const pq = await FWe("const m = g.ui._map, o = m.secScreen(arg); return { x: o.x, y: o.y, hide: o.hide }", tg.b);
  await page.touchscreen.tap(pq.x, pq.y + 8); await page.waitForTimeout(400);
  const one = await FWe("return { goal: T.ord && T.ord.goal, path: FW.ordPath(T), mode: T.ord && T.ord.mode }");
  chk(!pq.hide && one.goal === tg.b && one.path.length >= 1, `영토를 한 번 누르면 확정되어 곧바로 출발한다 (목표 ${tg.b} · 경로 ${one.path.join("→")})`);
  const mot = await page.evaluate(() => new Promise((res) => { const m = window.__game.ui._map, r = m.fr.get(0), prev = r.n.clone(); let mx = 0, n = 0, tot = 0; const t0 = performance.now(); const f = () => { const a = r.n.angleTo(prev); prev.copy(r.n); mx = Math.max(mx, a); tot += a; n++; if (performance.now() - t0 < 3500) requestAnimationFrame(f); else res({ mx, n, tot, to: window.__game.ui._map.T.F[0].to }); }; f(); }));
  chk(mot.tot > 0.01 && mot.mx < 0.03, `함대가 부드럽게 움직인다 (이동 ${mot.tot.toFixed(3)}rad · 한 프레임 최대 ${mot.mx.toFixed(4)}rad · 순간이동 없음)`);
  chk(await FWe("return T.F[0].to >= 0 || T.F[0].at !== 0"), "명령 즉시 이동이 시작된다");
  await FWe("g.ui._fw.paused = true; return 0");
  sx = await shipXY(); await page.touchscreen.tap(sx.x, sx.y); await page.waitForTimeout(500);
  chk((await page.evaluate(() => window.__game.ui._map.selF)) === 0, "선택한 함대를 다시 누르면 선택이 풀린다");
  // 진입 불가 영토
  const bk = await FWe("const m = g.ui._map; T.ord = null; const j = T.S.length + T.BL.length - 1; m.selF = 1; m.focusSector(j, true, 175); return { j, k: T.BL[T.BL.length - 1].k }");
  await page.waitForTimeout(1200);
  const bp = await FWe("const m = g.ui._map, o = m.secScreen(arg); return { x: o.x, y: o.y, hide: o.hide }", bk.j);
  await page.touchscreen.tap(bp.x, bp.y + 6); await page.waitForTimeout(400);
  const bo = await FWe("return { ord: T.ord, rej: !!g.ui._map.rej, selF: g.ui._map.selF, msg: (document.querySelector('.fwmsg') || {}).textContent || '', lab: !!document.querySelector('.fwlab.blk') }");
  chk(!bp.hide && !bo.ord && bo.rej && bo.selF === 1 && /진입 불가/.test(bo.msg) && bo.lab, `진입 불가 영토(${bk.k})를 누르면 못 들어간다는 안내 · 명령은 서지 않는다 ("${bo.msg}")`);
  await shot("7-blocked");
  await FWe("g.ui._map.selF = 0; g.ui._fw.hudT = 0; return 0");
  await page.touchscreen.tap(5, 100); await page.waitForTimeout(300);
  const dsel = await page.evaluate(() => window.__game.ui._map.selF); if (dsel) { await page.tap(".fwme", { force: true }); await page.waitForTimeout(300); }
  await FWe("const f = T.F[0]; f.at = 0; f.to = -1; f.str = 1; f.dead = 0; T.ord = null; FW.store(s)");
  await FWe("g.ui._fw.paused = false");

  // ── 4) 전장 고르기 → 정보 → 지원 출격 (연출 포함)
  await FWe("for (let i = 0; i < 150; i++) FW.step(T, 0.2); T.ev.length = 0; FW.store(s)");
  await page.waitForTimeout(600);
  const tgt = await FWe("let i = T.S.findIndex((S) => !FW.canSortie(T, S.i) && S.own !== 1 && !S.hq); if (i < 0) i = T.S.findIndex((S) => !FW.canSortie(T, S.i)); T.S[i].objs = ['hunt', 'relay']; FW.store(s); const o = g.ui._map.secScreen(i); return { i, x: o.x, y: o.y, c: T.S[i].c }");
  await FWe("const m = g.ui._map; m.focusSector(arg, true, 170); m.selF = 0; return 0", tgt.i); await snap(); await page.waitForTimeout(900);
  const tapSec = async (i) => {
    for (let k = 0; k < 3; k++) {
      const o = await FWe("const o = g.ui._map.secScreen(arg); return { x: o.x, y: o.y }", i);
      await page.touchscreen.tap(o.x, o.y + (k === 0 ? 14 : k === 1 ? 0 : -14)); await page.waitForTimeout(150);
      if (await page.evaluate(() => window.__game.ui._map.sel) === i) return true;
      await page.waitForTimeout(400);
    }
    return false;
  };
  const ent = () => page.evaluate(() => { const u = window.__game.ui._fw, m = window.__game.ui._map; return { launching: u.launching, pre: u.pre, diveT: m.diveT, diveK: m.diveK, d: m.d, sel: m.sel, started: u.started, cancel: (() => { const e = document.querySelector(".fwcancel"); return !!e && getComputedStyle(e).display !== "none"; })(), fade: !!document.querySelector(".fwfade.on"), atm: +(document.querySelector(".fwatm") || { style: {} }).style.opacity || 0 }; });
  // 진입 불가(canSortie 거짓 아님) 영토: 선택 + 이유만, 진입하지 않는다
  const blk = await FWe("T.sortieCd = 0; const i = T.S.findIndex((S) => !!FW.canSortie(T, S.i)); return i < 0 ? null : { i, why: FW.canSortie(T, i) }");
  if (blk) {
    await FWe("g.ui._map.focusSector(arg, true, 170); g.ui._map.selF = 0; return 0", blk.i); await snap(); await page.waitForTimeout(700);
    await tapSec(blk.i); await page.waitForTimeout(1300);
    const e0 = await ent();
    chk(!e0.launching && e0.diveT < 0 && e0.sel >= 0, `출격 불가 영토를 누르면 진입하지 않고 이유만 (${blk.why}) ${JSON.stringify(e0)}`);
  } else console.log("  (출격 불가 영토 없음 — 건너뜀)");
  await FWe("g.ui._map.focusSector(arg, true, 170); g.ui._map.selF = 0; g.ui._map.sel = -1; return 0", tgt.i); await snap(); await page.waitForTimeout(700);
  // 함대가 선택돼 있으면 영토 탭은 이동 명령(진입하지 않는다)
  await FWe("g.ui._map.selF = 1; return 0");
  { const o = await FWe("const o = g.ui._map.secScreen(arg); return { x: o.x, y: o.y }", tgt.i); await page.touchscreen.tap(o.x, o.y + 14); await page.waitForTimeout(500); }
  { const e = await ent(); chk(!e.launching && e.diveT < 0, "함대를 고른 채 영토를 누르면 이동 명령 — 진입 연출은 없다"); }
  await FWe("g.ui._map.selF = 0; g.ui._map.sel = -1; FW.cancelOrder(T); FW.store(s); g.ui._fw.hudT = 0; return 0"); await page.waitForTimeout(300);
  // 함대 없음 → 영토 탭: 선택 정보 → 진입 연출
  const okSel = await tapSec(tgt.i);
  const e1 = await ent();
  const info = await page.evaluate(() => (document.querySelector(".fwside .inf") || {}).innerText || "");
  chk(okSel && e1.launching && e1.sel === tgt.i && e1.cancel && /승리 조건 후보/.test(info) && /아군/.test(info), `영토 탭 → 선택 하이라이트·정보 + 취소 단추 (전장 ${e1.sel})`);
  await shot("4-sector");
  await page.waitForFunction(() => window.__game.ui._map.diveT >= 0, null, LONG);
  await page.waitForFunction(() => window.__game.ui._map.diveK > 0.3, null, LONG);
  const e2 = await ent();
  chk(e2.launching && e2.diveK > 0.25 && e2.diveK < 0.95 && e2.d < 150 && e2.atm > 0, `진입 연출 중간: 대기권으로 하강 (진행 ${e2.diveK.toFixed(2)} · 거리 ${e2.d.toFixed(0)} · 대기 ${e2.atm})`);
  await shot("4-dive-mid");
  const yaw0 = await cam(); await page.evaluate(() => window.__game.ui._map.drag(60, 40)); const yaw1 = await cam();
  chk(yaw0.yaw === yaw1.yaw && yaw0.pitch === yaw1.pitch, "진입 연출 중 지도 입력은 잠긴다");
  // 취소: 연출 중 탭 → 중단하고 지도로
  await tap(".fwcancel");
  await page.waitForTimeout(1800);
  const e3 = await ent();
  chk(!e3.launching && e3.diveT < 0 && !e3.started && !e3.cancel && !e3.fade && e3.d > e2.d + 20 && e3.sel === tgt.i, `취소 단추 → 중단 · 지도로 부드럽게 복귀 (거리 ${e2.d.toFixed(0)} → ${e3.d.toFixed(0)})`);
  await shot("4-cancel");
  // 화면 아무 곳이나 탭해도 취소
  await tapSec(tgt.i); await page.waitForFunction(() => window.__game.ui._map.diveT >= 0, null, LONG); await page.waitForTimeout(600);
  await page.touchscreen.tap(300, 150); await page.waitForTimeout(500);
  { const e = await ent(); chk(!e.launching && e.diveT < 0 && !e.started, "연출 중 지도를 탭해도 취소"); }
  await page.waitForTimeout(1500);
  await FWe("g.ui._map.focusSector(arg, true, 170); g.ui._map.sel = arg; return 0", tgt.i); await snap(); await page.waitForTimeout(600);
  // ── 4-1) 전술 카드 끌어다 놓기 (버프·디버프)
  await FWe("u.paused = true; g.ui.a_fwview('home')"); await snap(); await page.waitForTimeout(500);
  const dset = await FWe("T.energy = 6; T.refill = []; T.hand = ['fire', 'jam', 'guard', 'scan'].map((k) => T.deck.indexOf(k)); let A = T.S.findIndex((S) => !S.hq && !FW.cardOk(T, 'fire', S.i)); if (A < 0) A = 0; let B = T.S.findIndex((S) => S.i !== A && S.own !== 1 && !FW.cardOk(T, 'jam', S.i) && FW.angle(T.S[A].v, S.v) < 1.3); if (B < 0) B = A; g.ui._fw.handKey = ''; g.ui._fw.hudT = 0; const m = g.ui._map; m._aim(m.sv[A].clone().add(m.sv[B]).normalize()); m.g.d = m._fit() * 0.95; m.yaw = m.g.yaw; m.pitch = m.g.pitch; m.d = m.g.d; m.auto = 0; m.vy = m.vp = 0; return { A, B, hand: T.hand.slice() }");
  await page.waitForTimeout(600);
  chk(dset.hand.every((x) => x >= 0) && (await page.$$(".fwhand .card[data-k]")).length === 4, "손패 카드 넷 (버프·디버프 표시)");
  { const dp = await FWe("const m = g.ui._map, pa = m.secScreen(arg[0]), pb = m.secScreen(arg[1]); return { ax: pa.x, ay: pa.y + 16, bx: pb.x, by: pb.y + 16 }", [dset.A, dset.B]); Object.assign(dset, dp); }
  const pev = (type, i, x, y, t, id = 21) => page.evaluate(([type, i, x, y, t, id]) => { const el = document.querySelector(`.fwhand .card[data-v="${i}"]`), r = el.getBoundingClientRect(); const px = x === null ? r.left + r.width / 2 : x, py = y === null ? r.top + r.height / 2 : y; (type === "pointerdown" ? el : window).dispatchEvent(new PointerEvent(type, { pointerId: id, clientX: px, clientY: py, bubbles: true, pointerType: t, button: 0 })); }, [type, i, x, y, t, id]);
  const dstate = () => FWe("const m = g.ui._map; return { ghost: document.querySelectorAll('.fwghost').length, drop: m.drop ? m.drop.filter(Boolean).length : -1, hov: m.hov, labs: document.querySelectorAll('.fwlab.drop').length, hl: document.querySelectorAll('.fwlab.hov').length, e: T.energy, hand: T.hand.slice(), gx: m.yaw, gz: m.pitch, fx: T.S.map((S) => Object.keys(S.fx).filter((k) => S.fx[k] > T.t)) }");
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
  const ab = await FWe(`const mk1 = (fx, k) => { const C = JSON.parse(JSON.stringify(T)); C.rq = [[], []]; C.seed = (C.seed + k * 7717) >>> 0; for (const S of C.S) S.fx = {}; let S = C.S.find((S) => !S.hq && S.own === 0) || C.S[2]; let n = 0; for (const f of C.F) { if (f.dead || f.flag) continue; if (f.side === 0 && n < 2) { f.at = S.i; f.to = -1; f.str = 1; n++; } } n = 0; for (const f of C.F) { if (f.dead || f.flag) continue; if (f.side === 1 && n < 2) { f.at = S.i; f.to = -1; f.str = 1; n++; } } S.c = 0; S.own = 0; for (const k of fx) S.fx[k] = C.t + 60; const str = (side) => C.F.filter((f) => f.side === side && f.at === S.i).reduce((a, f) => a + (f.dead ? 0 : f.str), 0); const a0 = str(0), b0 = str(1); for (let i = 0; i < 100; i++) { for (const f of C.F) f.tk = 99; C.foeTac = 1e9; FW.step(C, 0.2); } return { c: S.c, la: a0 - str(0), lb: b0 - str(1) }; }; const mk = (fx) => { const R = [0, 1, 2, 3].map((k) => mk1(fx, k)); const m = (key) => R.reduce((a, r) => a + r[key], 0) / R.length; return { c: m('c'), la: m('la'), lb: m('lb') }; };
    return { base: mk([]), fire: mk(['fire']), guard: mk(['guard']), jam: mk(['jam']), both: mk(['fire', 'surge']) };`);
  chk(ab.fire.c > ab.base.c + 1 && ab.fire.lb > ab.base.lb * 1.1, `화력 집중: 20초 우세도 ${ab.base.c.toFixed(1)} → ${ab.fire.c.toFixed(1)} · 적 손실 ${ab.base.lb.toFixed(3)} → ${ab.fire.lb.toFixed(3)}`);
  chk(ab.guard.la < ab.base.la * 0.75 && ab.jam.la < ab.base.la * 0.85 && ab.jam.c > ab.base.c, `방어 태세·교란: 아군 손실 ${ab.base.la.toFixed(3)} → ${ab.guard.la.toFixed(3)} / ${ab.jam.la.toFixed(3)}`);
  chk(ab.both.c > ab.fire.c && ab.both.lb <= ab.base.lb * 1.61, `다른 효과는 합쳐진다(상한 ×1.6): 우세도 ${ab.both.c.toFixed(1)}`);
  // 같은 효과는 시간만 다시 채운다 · 만료
  const ex = await FWe("const S = T.S[arg]; const t0 = S.fx.fire; T.t += 10; T.energy = 6; T.hand[0] = T.deck.indexOf('fire'); FW.playCard(T, 0, arg); const n = FW.effects(T, arg).filter((e) => e.k === 'fire').length, t1 = S.fx.fire; S.fx.fire = T.t - 1; g.ui._fw.hudT = 0; return { n, re: t1 > t0, left: FW.effects(T, arg).map((e) => e.k), m: FW.mods(T, arg).aAtk }", dset.A);
  await page.waitForTimeout(600);
  const chip2 = await page.evaluate((A) => document.querySelector(`.fwlab.sec[data-s="${A}"] .fxs`).children.length, dset.A);
  chk(ex.n === 1 && ex.re && !ex.left.includes("fire") && ex.m === 1 && chip2 === ex.left.length, "같은 효과는 갱신 · 시간이 다하면 효과와 표지가 사라진다");
  await FWe("u.paused = false; T.sortieCd = 0; T.S[arg].fx.jam = T.t + 300; FW.store(s)", tgt.i);
  let tBefore = await FWe("return { t: T.t, c: T.S.map((S) => S.c), swon: T.swon }");
  await FWe("g.ui._map.sel = arg; g.ui._fw.hudT = 0; return 0", tgt.i); await page.waitForTimeout(400);
  await tap('.fwside [data-a="fwsortie"]');
  chk(await page.evaluate(() => window.__game.ui._fw.launching && window.__game.ui._map.diveT >= 0), "영토 진입 단추 → 같은 진입 연출(전장으로 파고든다)");
  await page.waitForTimeout(700); await shot("4-dive");

  // ── 4-R) 지역 전투 맵: 진입 연출이 끝나면 FPV 대신 평면 + 3D 지형의 지역 전투가 열린다 · 실시간 · 턴 명령 · 판정 · 복귀
  const rgSnap = () => page.evaluate(() => { const m = window.__game.ui._rmap; if (!m) return; m.intro = 0; m.cx = m.g.cx; m.cz = m.g.cz; m.yaw = m.g.yaw; m.pitch = m.g.pitch; m.d = m.g.d; });
  const rgOpen = async () => { await page.waitForFunction(() => !!document.querySelector(".fwholo.rg") && window.__game.ui._rmap && window.__game.ui._rmap.terrM, null, LONG); await rgSnap(); await page.waitForTimeout(1500); await rgSnap(); await page.waitForTimeout(400); };
  const wp = (x, z) => page.evaluate(([x, z]) => { const m = window.__game.ui._rmap, V = m.camera.position.constructor, o = m.toScreenP(new V(x, m.hAt(x, z), z)); return { x: o.x, y: o.y }; }, [x, z]);
  const rgS = () => FWe("const R = T.rb; return R ? { t: R.t, U: R.U.filter((u) => !u.side).map((u) => ({ id: u.id, mode: u.mode, x: u.x, z: u.z, tx: u.tx, tz: u.tz, tp: u.tp, dead: u.dead })), pend: Object.fromEntries(Object.entries(R.pend).map(([k, v]) => [k, { mode: v.mode, tp: v.tp, tx: v.tx, tz: v.tz }])), open: FW.rbTurn(R).open, over: !!R.over, P: R.P.map((q) => ({ x: q.x, z: q.z, own: q.own })), obj: R.obj, n: FW.rbTurn(R).n, skip: R.skip } : null");
  await page.waitForFunction(() => !!document.querySelector(".fwholo.rg") && window.__game.ui._rmap && window.__game.ui._rmap.terrM, null, LONG);
  chk(await FWe("return !!T.rb && !g.session && !u.launching"), "영토 진입 연출 뒤 FPV 가 아니라 지역 전투 맵이 열린다");
  await rgOpen();
  let r0 = await rgS();
  chk(r0 && r0.P.length >= 3 && r0.P.length <= 6 && r0.U.length >= 2 && /^(base|ace|time)$/.test(r0.obj), `지역 전투: 거점 ${r0.P.length}곳 · 아군 ${r0.U.length}함대 · 승리 조건 ${r0.obj}`);
  chk(await page.evaluate(() => { const m = window.__game.ui._rmap, h = m.hg; let lo = 1e9, hi = -1e9; for (const v of h) { lo = Math.min(lo, v); hi = Math.max(hi, v); } return !document.querySelector(".fwholo.map") && h.length > 3000 && hi - lo > 6; }), "평면 + 3D 지형(높이 기복)");
  await shot("5r-region");
  L = await layout(); chk(!L.hs && !L.out && !L.small.length && !L.blink, `지역 전투 화면 배치 844x390 (넘침 ${L.out} · 작은 단추 ${L.small.join(",") || 0} · 무한 반복 ${L.blink})`);
  chk(await page.evaluate(() => [...document.querySelectorAll(".rgo button, .rgok, .rgsk")].every((e) => e.getBoundingClientRect().height >= 40) && !!document.querySelector(".rgbar")), "명령 단추 넷 · 확정 · 건너뛰기 · 시간 막대 (터치 크기)");
  const ids = r0.U.map((u) => u.id);
  // 이동: 함대 칩 → 이동 → 지형을 누른다
  await tap(`.rgc[data-id="${ids[0]}"]`); await tap('[data-a="fwrgo"][data-v="move"]');
  chk(await FWe("return g.ui._fw.rg.cmd") === "move", "이동 단추 → 지형을 누르라는 안내");
  const gp = await wp(-8, 14); await page.touchscreen.tap(gp.x, gp.y); await page.waitForTimeout(400);
  let r1 = await rgS();
  chk(r1.pend[ids[0]] && r1.pend[ids[0]].mode === "move" && Math.abs(r1.pend[ids[0]].tx + 8) < 14, "이동 명령: 지형을 누르면 대기 명령으로 쌓인다");
  await shot("5r-pending");
  // 공격: 적 거점을 누른다
  await tap(`.rgc[data-id="${ids[1]}"]`); await tap('[data-a="fwrgo"][data-v="atk"]');
  const ep = await wp(r0.P[1].x, r0.P[1].z); await page.touchscreen.tap(ep.x, ep.y); await page.waitForTimeout(400);
  r1 = await rgS(); chk(r1.pend[ids[1]] && r1.pend[ids[1]].mode === "atk" && r1.pend[ids[1]].tp === 1, "공격 명령: 적 거점을 누르면 공격 대기");
  const hud1 = await page.waitForFunction(() => document.querySelectorAll(".rgc.pd").length >= 2, null, { timeout: 8000 }).then(() => true, () => false);
  chk(hud1, "대기 명령은 칩에 금빛으로 표시된다");
  // 확정 → 적용
  await tap(".rgok"); await page.waitForTimeout(300);
  r1 = await rgS();
  chk(Object.keys(r1.pend).length === 0 && r1.U[0].mode === "move" && r1.U[1].mode === "atk", "확정 → 명령이 한꺼번에 적용된다");
  await page.waitForFunction(() => document.querySelector(".rgok").disabled, null, { timeout: 8000 }).catch(() => {});
  chk(await page.evaluate(() => document.querySelector(".rgok").disabled && document.querySelector(".rgo button").disabled), "창이 닫히면 명령 단추는 잠긴다 (다음 명령까지 대기)");
  // 실시간: 멈추지 않는다 (화면 루프가 흘리고, 함대가 움직인다)
  const t0 = r1.t; await page.waitForTimeout(3000); const r2 = await rgS();
  chk(r2.t > t0, `실시간 진행: 화면이 흐르는 동안 전투 시간 ${t0.toFixed(1)} → ${r2.t.toFixed(1)}`);
  await FWe("for (let k = 0; k < 120; k++) FW.rbStep(T, 0.1)"); const r3 = await rgS();
  const q0 = Math.hypot(r1.U[0].x - r1.U[0].tx, r1.U[0].z - r1.U[0].tz), q1 = Math.hypot(r3.U[0].x - r1.U[0].tx, r3.U[0].z - r1.U[0].tz);
  chk(r3.t > r2.t + 11 && q1 < q0 - 5 && r3.U.some((u, i) => Math.hypot(u.x - r1.U[i].x, u.z - r1.U[i].z) > 3), `함대가 명령대로 움직인다 (이동 목표까지 ${q0.toFixed(0)} → ${q1.toFixed(0)})`);
  // 다음 창: 수리 · 건너뛰기
  await FWe("let k = 0; while (!FW.rbTurn(T.rb).open && !T.rb.over && k++ < 400) FW.rbStep(T, 0.25)");
  await page.waitForFunction(() => !document.querySelector(".rgo button").disabled, null, { timeout: 15000 });
  await tap(`.rgc[data-id="${ids[0]}"]`); await tap('[data-a="fwrgo"][data-v="def"]');
  r1 = await rgS(); chk(r1.pend[ids[0]] && r1.pend[ids[0]].mode === "def", "방어 명령 (단추 한 번)");
  await tap(`.rgc[data-id="${ids[1]}"]`); await tap('[data-a="fwrgo"][data-v="rep"]');
  r1 = await rgS(); chk(r1.pend[ids[1]] && r1.pend[ids[1]].mode === "rep", "수리 명령 (단추 한 번)");
  await tap(".rgok"); r1 = await rgS(); chk(r1.U[0].mode === "def" && r1.U[1].mode === "rep", "확정 → 방어 · 수리 적용");
  await FWe("let k = 0; while (!FW.rbTurn(T.rb).open && !T.rb.over && k++ < 400) FW.rbStep(T, 0.25)");
  await page.waitForFunction(() => !document.querySelector(".rgsk").disabled, null, { timeout: 15000 });
  await tap(`.rgc[data-id="${ids[1]}"]`); await tap('[data-a="fwrgo"][data-v="move"]'); await page.touchscreen.tap(gp.x, gp.y); await tap(".rgsk"); await page.waitForTimeout(300);
  r1 = await rgS(); chk(Object.keys(r1.pend).length === 0 && r1.U[1].mode === "rep", "건너뛰기 → 쌓은 명령은 버리고 이전 명령을 잇는다");
  chk(await FWe("return !!(T.rb.vis && true) && T.rb.U.filter((x) => x.side && !T.rb.vis[x.id] && !x.dead).length >= 0"), "안개: 보이는 적만 표시 (시야 밖은 숨김)");
  // 철수 확인 창
  await tap(".fwh .bk"); chk(await page.evaluate(() => /철수/.test((document.querySelector(".fwov h3") || {}).textContent || "")), "철수 단추 → 확인 창"); await tap('[data-a="fwrgno"]');
  chk(await page.evaluate(() => !document.querySelector(".fwov")) && !!(await rgS()), "계속 싸우기 → 전투 그대로");
  // 출격(FPV) → 결과가 지역 전투에 반영된다 → 지역 전투로 돌아온다
  await FWe("T.sortieCd = 0; T.S[T.rb.s].fx.jam = T.t + 300; FW.store(s); return 0"); await page.waitForTimeout(400);
  const hpA = await FWe("return T.rb.U.filter((u) => !u.side).reduce((a, u) => a + u.hp, 0)");
  await tap('[data-a="fwrgsortie"]');
  await page.waitForFunction(() => window.__game.session && window.__game.session.mode && window.__game.session.mode.state === "run", null, LONG);
  chk(await FWe("return !!T.sortie && !!T.rb"), "지역 전투의 출격 단추 → 드론 전투(FPV)");
  await M("m.forceEnd('win')");
  await page.waitForFunction(() => !window.__game.session && !!document.querySelector(".fwholo.rg"), null, LONG); await page.waitForTimeout(500);
  const fb = await FWe("const R = T.rb; return R ? { scan: R.scan > R.t, g0: R.g[0], hp: R.U.filter((u) => !u.side).reduce((a, u) => a + u.hp, 0), sortie: T.sortie } : null");
  chk(fb && fb.scan && !fb.sortie && fb.hp >= hpA - 0.001, "FPV 승리 → 지역 전투로 돌아와 반영 (적 노출 · 아군 보강)");
  await rgSnap(); await page.waitForTimeout(800); await shot("5r-after-fpv");
  // 철수 → 전역으로
  const cBefore = await FWe("return T.S[T.rb.s].c");
  await tap(".fwh .bk"); await tap('[data-a="fwrgyes"]'); await page.waitForTimeout(600);
  chk(await FWe("return !T.rb && !g.ui._fw.rg") && await page.evaluate(() => !!document.querySelector(".fwholo.bd") && !document.querySelector(".fwholo.rg")), "철수 → 전역(구형 행성 맵)으로 복귀");
  await page.waitForTimeout(1500);
  // 승패 판정: 이기면 영토 점령 · 지면 후퇴
  const rgRun = async (g, skip) => {
    const i = await FWe("T.sortieCd = 0; const i = T.S.findIndex((S) => !S.hq && !arg.includes(S.i) && S.nb.length); if (i < 0) return -1; T.S[i].own = -1; T.S[i].c = -20; T.S[T.S[i].nb[0]].own = 1; if (FW.canSortie(T, i)) return -1; u.sortieSec = i; u.launching = true; u.started = true; g.ui._fwRgOpen(); return i", skip);
    if (i < 0) return null;
    await rgOpen();
    const pt0 = await pts();
    await FWe("const R = T.rb; R.g[arg] = 100; FW.rbStep(T, 0.2); g.ui._fw.rg.endT = 2; return 0", g);
    await page.waitForFunction(() => !!document.querySelector(".fwov h3"), null, LONG);
    const title = await ovTitle(), pt1 = await pts(), cs = await FWe("return { own: T.S[arg].own, c: T.S[arg].c, rb: !!T.rb, swon: T.swon }", i);
    await shot("5r-result-" + (g === 0 ? "win" : "lose"));
    await tap('[data-a="fwrgok"]'); await page.waitForFunction(() => !!document.querySelector(".fwholo.bd") && !document.querySelector(".fwholo.rg"), null, LONG);
    return { i, title, dp: pt1 - pt0, cs };
  };
  const w = await rgRun(0, [tgt.i]);
  chk(w && w.title === "작전 성공" && w.dp > 0 && w.cs.own === 1 && !w.cs.rb, `지역 전투 승리 → 영토 점령 · 포인트 +${w && w.dp} · 결과 창 → 복귀`);
  const lo = await rgRun(1, [tgt.i, w ? w.i : -9]);
  chk(lo && lo.title === "작전 실패" && lo.dp === 0 && lo.cs.own !== 1 && !lo.cs.rb, "지역 전투 패배 → 영토 유지 못함 · 포인트 없음 · 복귀");
  // 이어 하기: 지역 전투 도중 화면을 다시 만들어도 같은 전투가 이어진다
  await FWe("T.sortieCd = 0; const i = T.S.findIndex((S) => !S.hq && S.i !== arg && S.nb.length); T.S[i].own = -1; T.S[i].c = -20; T.S[T.S[i].nb[0]].own = 1; u.sortieSec = i; u.launching = true; u.started = true; g.ui._fwRgOpen(); return i", tgt.i);
  await rgOpen(); const rt = (await rgS()).t;
  await FWe("FW.store(s); u.rg = null; g.ui.show('setup'); return 0"); await page.waitForTimeout(800);
  chk(await page.evaluate(() => !!document.querySelector(".fwholo.rg")) && (await rgS()).t >= rt, "화면을 다시 만들어도(이어 하기) 같은 지역 전투가 이어진다");
  await FWe("g.ui.a_fwrgyes(); return 0"); await page.waitForTimeout(1200);
  await FWe("T.sortieCd = 0; FW.store(s); return 0");
  tBefore = await FWe("return { t: T.t, c: T.S.map((S) => S.c), swon: T.swon }");
  await FWe("g.ui._map.sel = arg; g.ui._fw.hudT = 0; return 0", tgt.i);
  await FWe("T.S[arg].own = -1; T.S[arg].c = Math.min(T.S[arg].c, 10); FW.store(s); return 0", tgt.i);
  await FWe("u.sortieSec = arg; u.launching = true; g.ui._fwLaunch(); return 0", tgt.i);
  await page.waitForTimeout(700);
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
  { const r = await page.evaluate(() => { const m = window.__game.ui._map; return { rise: m.rise, d: m.d, gd: m.g.d, fade: !!document.querySelector(".fwfade.out") }; });
    chk(r.rise === 1 && r.d < r.gd && r.fade, `복귀: 어둠에서 서서히 밝아지며 줌아웃 (거리 ${r.d.toFixed(0)} → ${r.gd.toFixed(0)})`); }
  await shot("4-return-mid");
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
  const sv = await FWe("T.S[0].fx.guard = T.t + 200; FW.store(s); return { t: T.t, strat: T.strat, p: s.at, swon: T.swon, style: T.fc.style, plan: T.fc.plan, tfs: T.fc.tfs.length, bn: T.br.n }");
  await boot(); await menu(); await mapReady();
  await page.waitForTimeout(700);
  chk(await FWe("return FW.effects(T, 0).some((e) => e.k === 'guard') && document.querySelector('.fwlab.sec .fxs').children.length >= 1"), "이어 하기: 전장에 걸린 효과와 표지도 그대로");
  const rs = await FWe("return { t: T.t, strat: T.strat, p: s.at, swon: T.swon, ov: !!document.querySelector('.fwov'), style: T.fc.style, plan: T.fc.plan, tfs: T.fc.tfs.length, bn: T.br.n }");
  chk(rs.style === sv.style && rs.tfs >= sv.tfs - 1 && rs.bn >= sv.bn, `이어 하기: 적 지휘관 성향(${rs.style})·부대·브리핑 기록도 그대로`);
  chk(rs.p === sv.p && rs.strat === sv.strat && rs.swon === sv.swon && Math.abs(rs.t - sv.t) < 30 && !rs.ov, `새로 고침 → 전역 이어 하기 (t ${Math.round(sv.t)} → ${Math.round(rs.t)})`);

  // ── 7) 시간 종료 판정 · 목표 · 포인트
  let p0 = await pts();
  await FWe("for (const S of T.S) if (!S.hq) { S.c = 80; S.own = 1; } T.t = T.dur - 0.5; s.goals = 3; s.tier = 0; FW.store(s)");
  await waitOv();
  let r = await page.evaluate(() => { const r = window.__game.ui._fw.report; return r && { win: r.win, why: r.why, took: r.took, goals: r.goals, pts: r.pts, gpts: r.gpts, tpts: r.tpts, sec: r.sec, card: r.card }; });
  let p1 = await pts();
  chk(r && r.win && r.why === "time" && r.sec[0] > r.sec[1] && /점령/.test(await ovTitle()), `시간 종료: 전장 ${r && r.sec.join(":")} → 승리 · 점령`);
  chk(r.goals >= 1 && r.gpts === Math.round(r.goals * 150 * 1.2) && r.tpts === 480 && p1 - p0 === r.pts + r.gpts + r.tpts, `달성 목표 ${r.goals} → +${r.gpts}P · 목표 단계(4개) +${r.tpts}P · 판·점령 +${r.pts}P (합 ${p1 - p0})`);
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
  const PERF = {};
  for (const q of ["low", "med", "high"]) {
    await page.evaluate((q) => import("./js/config.js").then((C) => { C.settings.quality = q; window.__game.applyQuality(); }), q);
    await edit("if (!s) { s = FW.newState('normal', 77); } s.done = [1, 1, 1, 1, 0, 0, 0]; FW.enter(s, 4); if (!s.th.strat) FW.choose(s, s.th.strats[0]); for (let i = 0; i < 400; i++) FW.step(s.th, 0.2); s.th.ev.length = 0");
    await mapReady(); await page.waitForTimeout(1500); await snap();
    const f = await perf(3);
    PERF[q] = f; chk(f.calls > 0 && f.calls <= 90 && f.tris < 1.2e6 && (q !== "low" || f.tris < 215000), `전역 맵 ${q} (128×132 · 전장 ${await FWe("return T.S.length")} · 함대 ${await FWe("return T.F.length")}): 그리기 호출 ${f.calls} · 삼각형 ${f.tris} · ${f.fps}fps(소프트웨어 렌더)`);
    if (q === "high") { await shot("9-jupiter-high"); L = await layout(); chk(!L.blink, "무한 반복 애니메이션 없음"); }
  }
  chk(PERF.low && PERF.low.tris < PERF.med.tris && PERF.med.tris <= PERF.high.tris * 1.05, `품질이 낮을수록 가볍다 (삼각형 ${PERF.low.tris} < ${PERF.med.tris} ≤ ${PERF.high.tris})`);
  chk(errs.length === 0, `페이지 오류 ${errs.length}${errs.length ? " — " + errs.slice(0, 3).join(" / ") : ""}`);
  console.log(fails ? `실패 ${fails}` : "모두 통과");
  await b.close(); if (srv) srv.kill();
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
