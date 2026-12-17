// 함대전(미션 모드) 점검 — 평면 3D 지형의 전역 맵 하나에서 양쪽 함대 10~20개가 실시간으로 싸운다 (지역 전투 · 드론 출격 없음). 끌어 이동 · 휠/두 손가락 확대
//  1) 메뉴: 메인 → 미션 → 함대전 → 성계도 · 예전 저장은 버린다
//  2) 행성 → 전역 맵: 지휘관 전략 셋 + 달성 목표 셋 · 고르기 전에는 전역이 흐르지 않는다 · 평면 영토 · 진입 불가 영토 · 함대 수(한 편 10~20)
//  3) 시점: 끌기 = 이동(회전 없음) · 휠/두 손가락 = 확대(손가락 위치 기준) · 전체/근접 · 더블 탭 = 영토로 확대 · 844x390 터치 배치(넘침 · 작은 단추 · 무한 반복 없음)
//  4) 우리 함대(기함 + 예하 둘): 이름표를 눌러 고르고 영토를 눌러 목적지만 정한다 · 경로 · 도착 후 자동 전투 · 명령 해제 · 영토 정보의 파견 단추 · 지역 전투/출격 표현 없음
//  5) 대규모 전투: 한 영토에 양쪽 함대가 모여 맞붙는다(포화 · 폭발 · 잔해) · 아군 지휘관도 자동으로 부대를 짠다 · 우리 함대의 활약이 보상에 반영
//  6) 전술 카드 끌어다 놓기 · 효과가 싸움에 얹히는지 · 상태 표지 · 만료
//  7) 저장 → 새로 고침 → 이어 하기 · 시간 종료/본진 판정 · 목표 포인트 · 태양계 정복 · 품질별 그리기 · 브리핑 · 적 지휘관
//  사용: node tools/dev/fleetwar-check.cjs [quick]   (PORT 환경 변수, 기본 8788. 서버가 없으면 sim/ 에서 띄우고 끝나면 내린다)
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
    out: [...document.querySelectorAll(".fwscr button")].filter((e) => { const r = e.getBoundingClientRect(); return r.width && !e.closest(".fwside") && !e.classList.contains("fwme") && (r.right > innerWidth + 1 || r.bottom > innerHeight + 1 || r.left < -1 || r.top < -1); }).length + [...document.querySelectorAll(".fwside")].filter((e) => { const r = e.getBoundingClientRect(); return r.right > innerWidth + 1 || r.bottom > innerHeight + 1; }).length,
    blink: [...document.querySelectorAll(".fwscr *")].filter((e) => getComputedStyle(e).animationIterationCount === "infinite").length }));
  await page.addInitScript(() => { window.r2 = (e) => e.getBoundingClientRect(); });
  const mapReady = async () => { await page.waitForFunction(() => !!document.querySelector(".fwholo.bd") && window.__game.ui._map && window.__game.ui._map.T, null, LONG); await page.waitForTimeout(500); };
  const perf = async (sec = 3) => { await page.evaluate(() => { const r = window.__game.renderer; r.info.autoReset = false; r.info.reset(); window.__fr = 0; const f = () => { window.__fr++; window.__raf = requestAnimationFrame(f); }; f(); }); await page.waitForTimeout(sec * 1000); return page.evaluate((sec) => { cancelAnimationFrame(window.__raf); const r = window.__game.renderer, n = Math.max(1, window.__fr), o = { fps: +(n / sec).toFixed(1), calls: Math.round(r.info.render.calls / n), tris: Math.round(r.info.render.triangles / n), q: window.__game.q }; r.info.autoReset = true; return o; }, sec); };
  const menu = async () => { await tap('.hcard[data-v="mission"]'); await tap('.hcard[data-v="fleetwar"]'); };
  const waitOv = () => page.waitForFunction(() => !!document.querySelector(".fwov"), null, LONG);
  const ovTitle = () => page.evaluate(() => (document.querySelector(".fwov h3") || {}).textContent || "");
  // 저장을 고쳐 쓰고 함대전 화면을 다시 그린다
  const edit = async (src, arg) => { await FWe(src + "; FW.store(s); g.ui.sel.mode = 'fleetwar'; g.ui._group = 'mission'; g.ui.show('setup');", arg); await page.waitForTimeout(300); };
  // 출격할 수 있는 전장 하나(적·교착 먼저)에 승리 조건 k 를 걸고 바로 들어간다 (진입 시점 이동은 건너뛴다)
  const M = (src, arg) => page.evaluate(([src, arg]) => { const s = window.__game.session, m = s && s.mode; return new Function("s", "m", "arg", src)(s, m, arg); }, [src, arg]);

  const cam = () => page.evaluate(() => { const m = window.__game.ui._map; return { cx: m.cx, cz: m.cz, d: m.d, gd: m.g.d, gx: m.g.cx, gz: m.g.cz, yaw: m.yaw, pitch: m.pitch, dMin: m.dMin, dMax: m.dMax }; });
  const snap = () => page.evaluate(() => { const m = window.__game.ui._map, g = m.g; m.intro = 0; m.dv = null; Object.assign(m, { cx: g.cx, cz: g.cz, pitch: g.pitch, d: g.d }); m.vx = m.vz = 0; });
  const focus = (i, d) => page.evaluate(([i, d]) => { const m = window.__game.ui._map; m.focusSector(i, true, d); m.intro = 0; }, [i, d]);
  const back = async () => { await page.waitForFunction(() => !!document.querySelector(".fwholo.bd"), null, LONG); await page.waitForTimeout(300); };
  await boot();
  await page.evaluate(() => { for (const k of Object.keys(localStorage)) { try { const d = JSON.parse(localStorage.getItem(k)); if (d && d.records) { d.records.fleetwar = { v: 8, gold: 99, phase: "pick" }; localStorage.setItem(k, JSON.stringify(d)); } } catch (_) { /* 무시 */ } } });
  await boot();

  // ── 1) 메뉴 → 성계도
  await menu();
  await page.waitForFunction(() => !!document.querySelector(".fwholo.map"), null, LONG);
  chk(await FWe("return s === null"), "예전 저장(v8 이하)은 버린다");
  chk((await page.$$(".fwscr .pl")).length === 7 && (await page.$$(".fwscr .pl.open")).length === 2, "성계도: 행성 일곱 · 열린 행성 둘");
  await page.waitForTimeout(1200); await shot("1-starmap");
  let L = await layout(), L2; chk(!L.hs && !L.out && !L.small.length && !L.blink, `성계도 배치 (넘침 ${L.out} · 작은 단추 ${L.small.join(",") || 0} · 무한 반복 ${L.blink})`);

  // ── 2) 행성 → 접근 → 전역 맵 · 전략
  const xy = await page.evaluate(() => { const o = window.__game.ui._holo.screen(0); return [o.x, o.y]; });
  await page.touchscreen.tap(xy[0], xy[1]);
  await page.waitForFunction(() => window.__game.ui._fw.appr >= 0 || !!document.querySelector(".fwholo.bd"), null, LONG);
  chk(true, "행성을 누르면 접근 연출이 시작된다");
  await mapReady(); await waitOv();
  const pre = await FWe("return { strat: T.strat, n: T.strats.length, goals: T.goals.length, S: T.S.length, F: T.F.length, t: T.t, dur: T.dur, btn: document.querySelectorAll('[data-a=fwstrat]').length, gl: document.querySelectorAll('.fwov .gl').length, bl: T.BL.length, conn: (() => { const seen = new Set([0]), q = [0]; for (let h = 0; h < q.length; h++) for (const j of T.S[q[h]].nb) if (!seen.has(j)) { seen.add(j); q.push(j); } return seen.size === T.S.length; })(), sym: T.S.every((S) => S.nb.every((j) => j < T.S.length && T.S[j].nb.includes(S.i))), blk: T.BL.every((B) => ['ice','crater','rad','storm','lava'].includes(B.k)) }");
  chk(pre.strat === "" && pre.n === 3 && pre.btn === 3 && pre.goals === 3 && pre.gl === 3, `지휘관 전략 셋 · 달성 목표 셋 (전장 ${pre.S} · 함대 ${pre.F} · 진입 불가 ${pre.bl} · 제한 ${Math.round(pre.dur / 60)}분)`);
  chk(pre.S >= 12 && pre.S <= 24 && pre.bl >= 2 && pre.bl <= 6 && pre.F >= 8 && pre.dur >= 900 && pre.dur <= 1080 && (await page.evaluate(() => { const m = window.__game.ui._map; return m.sites.length === m.T.S.length + m.T.BL.length && m.sites.length >= 14; })), `평면 전역: 영토 ${pre.S + pre.bl}곳(갈 수 있는 ${pre.S} · 진입 불가 ${pre.bl}) · 함대 ${pre.F} · 15~18분`);
  chk(await FWe("return T.cr === 0 || T.cr === undefined || T.cr < 1") && !(await page.evaluate(() => /구/.test(String(window.__game.ui._map.constructor.name)) || !!window.__game.ui._map.planet)), "구(球) 행성 없음 · 평면 지도");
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

  // ── 3) 시점: 끌기=이동, 휠/핀치=확대, 회전 없음, 전체/근접, 더블 탭
  const box = await page.evaluate(() => { const r = document.querySelector(".fwholo").getBoundingClientRect(); return { x: r.left + r.width * 0.4, y: r.top + r.height * 0.5 }; });
  await page.evaluate(() => { const m = window.__game.ui._map; m.preset("near"); m.intro = 0; Object.assign(m, { cx: m.g.cx, cz: m.g.cz, pitch: m.g.pitch, d: m.g.d }); });
  let c0 = await cam();
  await page.mouse.move(box.x, box.y); await page.mouse.down(); await page.mouse.move(box.x + 70, box.y + 30, { steps: 5 }); await page.mouse.up();
  await page.waitForTimeout(300);
  let c1 = await cam(); chk(Math.hypot(c1.gx - c0.gx, c1.gz - c0.gz) > 5 && c1.yaw === c0.yaw && Math.abs(c1.pitch - c0.pitch) < 1e-6, `끌기 = 지도 이동 (이동 ${Math.hypot(c1.gx - c0.gx, c1.gz - c0.gz).toFixed(0)} · 회전 없음)`);
  await page.waitForTimeout(2500); c0 = await cam(); await page.waitForTimeout(400); c1 = await cam();
  chk(Math.abs(c1.cx - c0.cx) + Math.abs(c1.cz - c0.cz) < 1e-3, "끌고 놓은 뒤 서서히 멈춘다");
  c0 = await cam();
  await page.mouse.move(box.x, box.y); await page.mouse.down(); await page.mouse.move(box.x + 5, box.y + 3, { steps: 2 }); await page.mouse.up();
  c1 = await cam(); chk(Math.hypot(c1.gx - c0.gx, c1.gz - c0.gz) < 1.5, "열 픽셀 안쪽 움직임은 누름이다 (지도가 밀리지 않는다)");
  // 휠: 커서 아래 지점이 제자리
  const gp0 = await page.evaluate(([x, y]) => { const m = window.__game.ui._map, p = m.pickGround(x, y); return p && { x: p.x, z: p.z }; }, [box.x, box.y]);
  await page.mouse.move(box.x, box.y); await page.mouse.wheel(0, -300); await page.waitForTimeout(600);
  c1 = await cam(); chk(c1.gd < c0.gd, "휠 = 확대");
  await page.evaluate(() => { const m = window.__game.ui._map; m.intro = 0; Object.assign(m, { cx: m.g.cx, cz: m.g.cz, pitch: m.g.pitch, d: m.g.d }); });
  const gp1 = await page.evaluate(([x, y]) => { const m = window.__game.ui._map, p = m.pickGround(x, y); return p && { x: p.x, z: p.z }; }, [box.x, box.y]);
  chk(gp0 && gp1 && Math.hypot(gp0.x - gp1.x, gp0.z - gp1.z) < Math.max(6, c0.gd * 0.06), `확대는 커서 아래 지점 기준 (어긋남 ${gp0 && gp1 ? Math.hypot(gp0.x - gp1.x, gp0.z - gp1.z).toFixed(1) : "?"})`);
  await page.evaluate(([x, y]) => { const el = document.querySelector(".fwholo"), ev = (t, id, px, py) => { const e = new PointerEvent(t, { pointerId: id, clientX: px, clientY: py, pointerType: "touch", bubbles: true, isPrimary: id === 11, button: 0, buttons: t === "pointerup" ? 0 : 1 }); el.dispatchEvent(e); };
    ev("pointerdown", 11, x - 20, y); ev("pointerdown", 12, x + 20, y); for (let k = 1; k <= 6; k++) { ev("pointermove", 11, x - 20 - k * 8, y); ev("pointermove", 12, x + 20 + k * 8, y); } ev("pointerup", 11, x - 68, y); ev("pointerup", 12, x + 68, y); }, [box.x, box.y]);
  await page.waitForTimeout(500); let c4 = await cam(); chk(c4.gd < c1.gd - 1, "두 손가락 벌리기 = 확대");
  const lim = await page.evaluate(() => { const m = window.__game.ui._map; m.zoomBy(1e-4); const a = m.g.d; m.zoomBy(1e8); const b = m.g.d; return { a, b, dMin: m.dMin, dMax: m.dMax, yaw: m.yaw }; });
  chk(lim.a <= lim.dMin * 1.05 && lim.b >= lim.dMax * 0.95 && lim.b <= lim.dMax * 1.01 && lim.yaw === 0, `확대 한계 ${lim.a.toFixed(0)}~${lim.b.toFixed(0)}`);
  await tap('[data-a="fwview"][data-v="all"]'); await page.waitForTimeout(300); c1 = await cam(); chk(c1.gd >= lim.dMax * 0.6, "전체 시점 (지도 전체)"); await snap(); await page.waitForTimeout(500); await shot("3-all");
  await tap('[data-a="fwview"][data-v="near"]'); c1 = await cam(); chk(c1.gd <= 150, "근접 시점"); await snap(); await page.waitForTimeout(500); await shot("3-near");
  chk(!(await page.$('[data-a="fwview"][data-v="top"]')) && !(await page.$('[data-a="fwview"][data-v="chase"]')), "시점 단추는 전체 · 근접 둘");
  await tap('[data-a="fwview"][data-v="all"]'); await snap(); await page.waitForTimeout(400);
  // 더블 탭 = 영토로 확대
  const dt = await page.evaluate(() => { const m = window.__game.ui._map, T = m.T, fs = T.F.map((f) => m.fleetScreen({}, f.id)).filter(Boolean), far = (o) => !o.hide && o.y > 70 && o.y < 300 && o.x > 30 && o.x < 600 && fs.every((q) => Math.hypot(q.x - o.x, q.y - o.y) > 70), S = T.S.find((s) => !s.hq && far(m.secScreen(s.i))) || T.S[2], o = m.secScreen(S.i); return { i: S.i, x: o.x, y: o.y + 8 }; });
  await page.evaluate(([x, y]) => { const el = document.querySelector(".fwholo"), ev = (t) => el.dispatchEvent(new PointerEvent(t, { pointerId: 31, clientX: x, clientY: y, pointerType: "touch", bubbles: true, isPrimary: true, button: 0, buttons: t === "pointerup" ? 0 : 1 })); ev("pointerdown"); ev("pointerup"); ev("pointerdown"); ev("pointerup"); }, [dt.x, dt.y]); await page.waitForTimeout(1200);
  c1 = await cam(); chk(c1.gd < lim.dMax * 0.6 && (await page.evaluate(() => window.__game.ui._map.sel)) === dt.i, `더블 탭 = 영토로 확대 (거리 ${c1.gd.toFixed(0)})`);
  await snap(); await page.waitForTimeout(500); await shot("3-focus");
  await tap('[data-a="fwview"][data-v="all"]'); await snap();
  chk(!(await page.evaluate(() => !!document.querySelector(".fwatm"))), "대기권 장식 없음");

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

  // ── 4) 우리 함대: 이름표를 눌러 고르고 영토를 눌러 목적지를 정한다
  await FWe("g.ui._fw.paused = true; for (const f of T.F) if (f.mine) { f.at = 0; f.to = -1; f.ord = null; f.tf = -1; f.dead = 0; f.str = 1; } FW.store(s)");
  await page.evaluate(() => { const m = window.__game.ui._map; m.focusSector(0, true, 190); m.sel = -1; m.selF = -1; }); await snap(); await page.waitForTimeout(2200);
  const lab = await page.evaluate(() => [...document.querySelectorAll(".fwme")].map((b) => { const r = b.getBoundingClientRect(); return { id: +b.dataset.f, t: b.textContent, w: r.width, h: r.height, x: r.left + r.width / 2, y: r.top + r.height / 2, on: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight }; }));
  chk(lab.length === 3 && lab.map((q) => q.id).join() === (await FWe("return T.F.filter((f) => f.mine).map((f) => f.id).join()")), `우리 함대 이름표 ${lab.length}개: ${lab.map((q) => q.t).join(" · ")}`);
  chk(lab.every((q) => q.on && q.w >= 40 && q.h >= 30), "이름표: 맵 위에 있고 누를 만하다");
  chk(await FWe("return T.F.filter((f) => f.mine).length === 3 && T.F[0].mine && T.F.filter((f) => f.side === 0 && !f.mine).length >= 7"), "우리 함대는 기함 함대 + 예하 둘 · 나머지 아군은 지휘관이 맡는다");
  const fl = await page.evaluate(() => document.querySelectorAll(".fwside .fl").length);
  chk(fl === 3, "옆 칸에 우리 함대 목록 셋");
  await page.touchscreen.tap(lab[1].x, lab[1].y); await page.waitForTimeout(500);
  const mp0 = await page.evaluate(() => ({ selF: window.__game.ui._map.selF, ord: document.querySelectorAll(".fwside .ord button").length, clr: !!document.querySelector('.fwside [data-a="fwordx"]'), txt: (document.querySelector(".fwside .inf") || {}).innerText || "" }));
  chk(mp0.selF === lab[1].id && mp0.ord === 0 && mp0.clr && /목적지/.test(mp0.txt), "이름표를 누르면 그 함대가 골라진다 (임무 선택 없음 · 목적지만)");
  const tg = await FWe("const f = T.F[arg]; const a = T.S[f.at].nb.find((j) => !T.S[j].hq) ?? T.S[f.at].nb[0]; const b = T.S[a].nb.find((j) => j !== f.at && !T.S[j].hq) ?? a; return { a, b }", lab[1].id);
  await FWe("g.ui._map.focusSector(arg, true, 190); return 0", tg.b); await snap(); await page.waitForTimeout(900);
  const px = await FWe("const o = g.ui._map.secScreen(arg); return { x: o.x, y: o.y }", tg.b);
  await page.touchscreen.tap(px.x, px.y + 6); await page.waitForTimeout(500);
  const ord1 = await FWe("const f = T.F[arg]; return { o: f.ord && { ...f.ord }, path: FW.ordPath(T, arg), other: T.F.filter((x) => x.mine && x.id !== arg && x.ord).length }", lab[1].id);
  chk(ord1.o && ord1.o.goal === tg.b && ord1.path.length >= 1 && ord1.other === 0, `영토를 누르면 그 함대만 목적지가 정해진다 (경로 ${ord1.path && ord1.path.length}칸)`);
  await shot("7-fleet-order");
  // 함대 둘 더: 각자 따로 목적지
  const o2 = await FWe("let n = 0; for (const f of T.F.filter((x) => x.mine && x.id !== arg)) { const a = T.S[f.at].nb.find((j) => !T.S[j].hq) ?? T.S[f.at].nb[0]; if (!FW.orderFleet(T, f.id, a)) n++; } FW.store(s); return n", lab[1].id);
  chk(o2 === 2 && await FWe("return T.F.filter((f) => f.mine && f.ord).length === 3"), "우리 함대 셋 모두 따로 목적지를 정할 수 있다");
  const run = await FWe(`FW.cancelOrder(T, arg.id); FW.orderFleet(T, arg.id, arg.b); const f = T.F[arg.id]; f.str = 1; f.st = 'idle'; for (const S of T.S) for (const k of Object.keys(S.fx)) delete S.fx[k]; let n = 0; for (; n < 2000 && !(f.at === arg.b && f.to < 0); n++) { FW.step(T, 0.2); f.str = Math.max(f.str, 0.9); } T.ev.length = 0; return { at: f.at, t: n * 0.2, keep: !!f.ord }`, { id: lab[1].id, b: tg.b });
  chk(run.at === tg.b && run.t < 220 && run.keep, `우리 함대가 정한 경로로 목적지에 도착해 머문다 (${run.t.toFixed(0)}초)`);
  await FWe("g.ui._map.selF = arg; g.ui._fw.hudT = 0; return 0", lab[1].id); await page.waitForTimeout(500);
  await tap('.fwside [data-a="fwordx"]'); await page.waitForTimeout(200);
  chk(await FWe("return !T.F[arg].ord", lab[1].id), "명령 해제 → 다시 자동");
  await FWe("for (const f of T.F) if (f.mine) FW.cancelOrder(T, f.id); for (const f of T.F) if (f.mine) { f.at = f.flag ? 0 : T.S[0].nb[0]; f.to = -1; f.str = 1; f.dead = 0; } FW.store(s); return 0"); await page.waitForTimeout(400);
  // 진입 불가 영토
  const bk = await FWe("const m = g.ui._map; const j = T.S.length + T.BL.length - 1; m.selF = 0; m.focusSector(j, true, 175); return { j, k: T.BL[T.BL.length - 1].k }");
  await snap(); await page.waitForTimeout(900);
  const bp = await FWe("const o = g.ui._map.secScreen(arg); return { x: o.x, y: o.y, hide: o.hide }", bk.j);
  await page.touchscreen.tap(bp.x, bp.y + 6); await page.waitForTimeout(400);
  const bo = await FWe("return { ord: T.F[0].ord, rej: !!g.ui._map.rej, msg: (document.querySelector('.fwmsg') || {}).textContent || '' }");
  chk(!bp.hide && !bo.ord && bo.rej && /진입 불가/.test(bo.msg), `진입 불가 영토(${bk.k})를 누르면 못 들어간다`);
  await shot("7-blocked");
  await FWe("g.ui._map.selF = -1; g.ui._map.sel = -1; g.ui._fw.hudT = 0; FW.store(s); return 0");
  // ── 4b) 영토 → 정보 + 우리 함대 파견 단추 (전투 지휘 · 출격 · 진입 연출 없음)
  await FWe("for (let i = 0; i < 100; i++) FW.step(T, 0.2); T.ev.length = 0; FW.store(s)");
  const tgt = await FWe("let i = T.S.findIndex((S) => S.own !== 1 && !S.hq && S.kn); if (i < 0) i = T.S.findIndex((S) => !S.hq && S.i > 1); return { i }");
  const tapSec = async (i) => { for (let k = 0; k < 3; k++) { const o = await FWe("const o = g.ui._map.secScreen(arg); return { x: o.x, y: o.y }", i); await page.touchscreen.tap(o.x, o.y + (k === 0 ? 10 : k === 1 ? 0 : -10)); await page.waitForTimeout(250); if ((await page.evaluate(() => window.__game.ui._map.sel)) === i) return true; } return false; };
  await FWe("g.ui._map.focusSector(arg, true, 170); g.ui._map.selF = -1; g.ui._map.sel = -1; g.ui._fw.paused = true; return 0", tgt.i); await snap(); await page.waitForTimeout(700);
  const okSel = await tapSec(tgt.i); await page.waitForTimeout(400);
  const info = await page.evaluate(() => ({ t: (document.querySelector(".fwside .inf") || {}).innerText || "", go: [...document.querySelectorAll('.fwside [data-a="fwgo"]')].map((b) => b.getBoundingClientRect().height), enter: !!document.querySelector('.fwside [data-a="fwenter"]') }));
  chk(okSel && info.go.length === 3 && info.go.every((h) => h >= 28) && !info.enter && !(await page.evaluate(() => /FPV|출격|지역 전투|전투 지휘/.test(document.body.innerText))), `영토를 누르면 정보 + 우리 함대 파견 단추 ${info.go.length}개 · 지역 전투/출격 표현 없음`);
  await shot("4-sector");
  await tap('.fwside [data-a="fwgo"][data-v="2"]'); await page.waitForTimeout(400);
  chk(await FWe("return !!T.F[2].ord && T.F[2].ord.goal === arg", tgt.i), "파견 단추 → 그 함대의 목적지가 된다");
  await FWe("FW.cancelOrder(T, 2); FW.store(s); g.ui._map.selF = -1; g.ui._fw.hudT = 0; return 0");
  L2 = await layout(); chk(!L2.hs && !L2.out && !L2.small.length && !L2.blink, `영토 선택 화면 배치 (넘침 ${L2.out} · 작은 단추 ${L2.small.join(",") || 0} · 무한 반복 ${L2.blink})`);
  await FWe("g.ui._map.focusSector(arg, true, 170); g.ui._map.sel = arg; return 0", tgt.i); await snap(); await page.waitForTimeout(600);
  // ── 4-1) 전술 카드 끌어다 놓기 (버프·디버프)
  await FWe("u.paused = true; g.ui.a_fwview('home')"); await snap(); await page.waitForTimeout(500);
  const dset = await FWe("T.energy = 6; T.refill = []; T.hand = ['fire', 'jam', 'guard', 'scan'].map((k) => T.deck.indexOf(k)); let A = T.S.findIndex((S) => !S.hq && !FW.cardOk(T, 'fire', S.i)); if (A < 0) A = 0; let B = T.S.findIndex((S) => S.i !== A && S.own !== 1 && !FW.cardOk(T, 'jam', S.i) && Math.hypot(T.S[A].p[0] - S.p[0], T.S[A].p[1] - S.p[1]) < 80); if (B < 0) B = A; g.ui._fw.handKey = ''; g.ui._fw.hudT = 0; const m = g.ui._map; const a = m.sites[A], b = m.sites[B]; Object.assign(m.g, { cx: (a.x + b.x) / 2, cz: (a.z + b.z) / 2, pitch: 0.82, d: 210 }); m._clampG(); m.dv = null; Object.assign(m, { cx: m.g.cx, cz: m.g.cz, pitch: m.g.pitch, d: m.g.d }); return { A, B, hand: T.hand.slice() }");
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
  const ab = await FWe(`const mk1 = (fx, k) => { const C = JSON.parse(JSON.stringify(T)); C.rq = [[], []]; C.seed = (C.seed + k * 7717) >>> 0; for (const S of C.S) S.fx = {}; let S = C.S.find((S) => !S.hq && S.own === 0) || C.S[2]; let n = 0; for (const f of C.F) { if (f.dead || f.flag) continue; if (f.side === 0 && n < 2) { f.at = S.i; f.to = -1; f.str = 1; n++; } } n = 0; for (const f of C.F) { if (f.dead || f.flag) continue; if (f.side === 1 && n < 2) { f.at = S.i; f.to = -1; f.str = 1; n++; } } S.c = 0; S.own = 0; for (const k of fx) S.fx[k] = C.t + 60; const ids = [C.F.filter((f) => f.side === 0 && f.at === S.i && !f.dead), C.F.filter((f) => f.side === 1 && f.at === S.i && !f.dead)]; const str = (side) => ids[side].reduce((a, f) => a + (f.dead ? 0 : f.str), 0); const a0 = str(0), b0 = str(1); for (let i = 0; i < 100; i++) { for (const f of C.F) f.tk = 99; C.foeTac = 1e9; FW.step(C, 0.2); } return { c: S.c, la: a0 - str(0), lb: b0 - str(1) }; }; const mk = (fx) => { const R = [0, 1, 2, 3].map((k) => mk1(fx, k)); const m = (key) => R.reduce((a, r) => a + r[key], 0) / R.length; return { c: m('c'), la: m('la'), lb: m('lb') }; };
    return { base: mk([]), fire: mk(['fire']), guard: mk(['guard']), jam: mk(['jam']), both: mk(['fire', 'surge']) };`);
  chk(ab.fire.c > ab.base.c + 1 && ab.fire.lb > ab.base.lb * 1.03, `화력 집중: 20초 우세도 ${ab.base.c.toFixed(1)} → ${ab.fire.c.toFixed(1)} · 적 손실 ${ab.base.lb.toFixed(3)} → ${ab.fire.lb.toFixed(3)}`);
  chk(ab.guard.la < ab.base.la * 0.75 && ab.jam.la < ab.base.la * 0.85 && ab.jam.c > ab.base.c, `방어 태세·교란: 아군 손실 ${ab.base.la.toFixed(3)} → ${ab.guard.la.toFixed(3)} / ${ab.jam.la.toFixed(3)}`);
  chk(ab.both.c > ab.fire.c && ab.both.lb <= ab.base.lb * 1.61, `다른 효과는 합쳐진다(상한 ×1.6): 우세도 ${ab.both.c.toFixed(1)}`);
  // 같은 효과는 시간만 다시 채운다 · 만료
  const ex = await FWe("const S = T.S[arg]; const t0 = S.fx.fire; T.t += 10; T.energy = 6; T.hand[0] = T.deck.indexOf('fire'); FW.playCard(T, 0, arg); const n = FW.effects(T, arg).filter((e) => e.k === 'fire').length, t1 = S.fx.fire; S.fx.fire = T.t - 1; g.ui._fw.hudT = 0; return { n, re: t1 > t0, left: FW.effects(T, arg).map((e) => e.k), m: FW.mods(T, arg).aAtk }", dset.A);
  await page.waitForTimeout(600);
  const chip2 = await page.evaluate((A) => document.querySelector(`.fwlab.sec[data-s="${A}"] .fxs`).children.length, dset.A);
  chk(ex.n === 1 && ex.re && !ex.left.includes("fire") && ex.m === 1 && chip2 === ex.left.length, "같은 효과는 갱신 · 시간이 다하면 효과와 표지가 사라진다");
  await FWe("u.paused = false; T.S[arg].fx.jam = T.t + 300; FW.store(s)", tgt.i);
  await FWe("g.ui._map.sel = arg; g.ui._fw.hudT = 0; return 0", tgt.i); await page.waitForTimeout(400);
  // ── 5) 대규모 전투: 한 편 함대 10~20개 · 한 영토에서 맞붙는 연출 · 아군 지휘관 · 활약 보상
  await FWe("g.ui._fw.paused = true; for (const S of T.S) S.fx = {}; FW.store(s); return 0");
  const cnt = await FWe("return { a: T.F.filter((f) => f.side === 0).length + T.rq[0].length, e: T.F.filter((f) => f.side === 1).length + T.rq[1].length, ac: T.ac.style, now: T.F.length }");
  chk(cnt.a >= 10 && cnt.a <= 20 && cnt.e >= 10 && cnt.e <= 20 && cnt.e >= cnt.a, `한 편 함대 수: 아군 ${cnt.a} · 적 ${cnt.e} (증원 포함 · 10~20)`);
  // 한 영토에 양쪽 함대를 모은다 (우리 함대 포함) → 실시간으로 맞붙는다
  const mb = await FWe(`const mid = T.S.filter((S) => !S.hq).sort((a, b) => Math.hypot(a.p[0], a.p[1]) - Math.hypot(b.p[0], b.p[1]))[0].i; let a = 0, e = 0;
    for (const f of T.F) { if (f.dead) { f.dead = 0; } if (f.side === 0 && a < 9) { a++; } else if (f.side === 1 && !f.flag && e < 9) { e++; } else continue; f.at = mid; f.to = -1; f.ord = null; f.tf = -1; f.str = 1; f.st = 'idle'; }
    T.S[mid].own = 0; T.S[mid].c = 0; T.S[mid].kn = 1; T.S[mid].fx.scan = T.t + 999; FW.store(s); const m = g.ui._map; m.focusSector(mid, true, 150); m.intro = 0; m.sel = -1; m.selF = -1; return { mid, a, e }`);
  chk(mb.a >= 8 && mb.e >= 8, `한 영토에 아군 ${mb.a}함대 · 적 ${mb.e}함대가 모였다`);
  await FWe("u.paused = false; return 0"); await snap(); await page.waitForTimeout(6000);
  const bt = await FWe(`const m = g.ui._map, S = T.S[arg]; const hl = m.hull.map((h) => h.flag.n + h.cap.n + h.car.n + h.des.n), es = m.hull.map((h) => h.esc.n); return { eg: S.eg, fighting: T.F.filter((f) => !f.dead && f.at === arg && f.to < 0 && f.eng > 0).length, ships: hl, esc: es, shots: m.shots.filter((q) => q.on).length, fr: [...m.fr.values()].filter((r) => r.k > 0.3).length, fxs: m.later.length + m.wrecks.length + m.deb.length, drones: [...m.dOn].reduce((x, y) => x + y, 0), t: T.t }`, mb.mid);
  chk(bt.eg === 1 && bt.fighting >= 8, `영토 위에서 함대끼리 맞붙는다 (교전 함대 ${bt.fighting}개)`);
  chk(bt.ships[0] >= 5 && bt.ships[1] >= 5 && bt.fr >= 10 && bt.shots > 0 && bt.drones > 0, `지도 위에 함선 아군 ${bt.ships[0]} · 적 ${bt.ships[1]} (호위함 ${bt.esc[0]}+${bt.esc[1]} · 드론 ${bt.drones} · 화망 ${bt.shots} · 폭발·잔해 효과 ${bt.fxs})`);
  await shot("5-battle-near"); await page.waitForTimeout(2500); await shot("5-battle-near2");
  // 격침 · 연쇄 폭발 · 잔해
  const k0 = await FWe("return T.kills");
  await FWe("let n = 0; for (const f of T.F) if (!f.dead && f.at === arg && f.to < 0 && f.side === 1 && !f.flag && n < 3) { f.str = 0.05; n++; } return 0", mb.mid);
  await FWe("for (let i = 0; i < 12; i++) FW.step(T, 0.2); return 0");
  await page.waitForTimeout(1200);
  const fx = await FWe("const m = g.ui._map; return { w: m.wrecks.length, deb: m.deb.length, later: m.later.length, k: T.kills }"); fx.k -= k0;
  chk(fx.w + fx.deb + fx.later > 0 && fx.k >= 1, `격침 → 불붙은 잔해 · 파편 · 연쇄 폭발 (잔해 ${fx.w} · 파편 ${fx.deb} · 예약 ${fx.later})`);
  await shot("5-battle-boom");
  // LOD: 멀리서는 호위함 · 드론을 접고 불빛만, 가까이서는 상세
  await page.evaluate(() => { const m = window.__game.ui._map; m.resetView(true); }); await page.waitForTimeout(1800);
  const far = await FWe("const m = g.ui._map; return { d: m.d, farD: m.farD, esc: m.hull[0].esc.n + m.hull[1].esc.n, drones: [...m.dOn].reduce((x, y) => x + y, 0), calls: g.renderer.info.render.calls }");
  chk(far.d > far.farD * 1.2 && far.esc === 0 && far.drones === 0, `멀리서는 가볍게: 호위함 ${far.esc} · 드론 ${far.drones} (카메라 ${far.d.toFixed(0)} > ${(far.farD * 1.2).toFixed(0)})`);
  await shot("5-battle-far");
  await FWe("g.ui._map.focusSector(arg, true, 110); return 0", mb.mid); await snap(); await page.waitForTimeout(2500);
  const nr = await FWe("const m = g.ui._map; return { esc: m.hull[0].esc.n + m.hull[1].esc.n, drones: [...m.dOn].reduce((x, y) => x + y, 0) }");
  chk(nr.esc > 0 && nr.drones > 0, `가까이서는 상세: 호위함 ${nr.esc} · 드론 ${nr.drones}`);
  await shot("5-battle-close");
  await FWe("u.paused = true; return 0");
  // 아군 지휘관: 우리 함대가 아무것도 안 해도 아군이 부대를 짜 영토를 차지한다 (페이지 안 시뮬 · 저장은 건드리지 않는다)
  const ally = await FWe(`const st = FW.newState('mid', 4242); st.done[0] = st.done[1] = 1; FW.enter(st, 2); const C = st.th; FW.choose(st, C.strats[0]); const plans = new Set(), mv = new Set(); let maxTf = 0, own0 = FW.count(C)[0];
    for (let i = 0; i < 1500; i++) { FW.step(C, 0.2); C.ev.length = 0; if (C.ac.plan) plans.add(C.ac.plan); maxTf = Math.max(maxTf, C.ac.tfs.length); for (const f of C.F) if (f.side === 0 && !f.dead && f.to >= 0) mv.add(f.id); }
    return { plans: [...plans], maxTf, moved: mv.size, mine: [2, 3].filter((i) => mv.has(i)).length, own0, own1: FW.count(C)[0], style: C.ac.style, strat: C.strat }`);
  chk(ally.plans.length >= 2 && ally.maxTf >= 1 && ally.moved >= 4 && ally.mine >= 1 && ally.own1 > ally.own0, `아군 지휘관이 전체 구도를 자동으로 운영한다: 성향 ${ally.style} · 전략 ${ally.plans.join("·")} · 움직인 함대 ${ally.moved} (우리 함대 ${ally.mine}/2) · 영토 ${ally.own0} → ${ally.own1}`);
  // 우리 함대의 활약(점령 · 격파)은 집계된다
  const con = await FWe(`const st = FW.newState('mid', 99); st.done[0] = st.done[1] = 1; FW.enter(st, 2); const C = st.th; FW.choose(st, C.strats[0]); const f = C.F[2], S = C.S.find((x) => x.own === 0 || (x.own === -1 && !x.hq)) || C.S[3]; const foe = C.F.find((x) => x.side === 1 && !x.flag); foe.at = f.at; foe.to = -1; foe.str = 0.04; FW.step(C, 0.2); const k0 = C.mkill; f.at = S.i; f.to = -1; S.own = -1; S.c = -40; for (let i = 0; i < 300 && S.own !== 1; i++) { FW.step(C, 0.2); f.at = S.i; f.to = -1; for (const o of C.F) if (o.side === 1 && o.at === S.i) o.at = 1; } C.ev.length = 0; return { kill: C.mkill, cap: C.mcap, own: S.own }`);
  chk(con.kill >= 1 && con.cap >= 1, `우리 함대 곁에서 적 함대를 격파하면 격파 ${con.kill} · 영토를 차지하면 점령 ${con.cap}으로 집계`);
  await FWe("T.t = T.t; FW.store(s); g.ui.show('setup'); return 0"); await page.waitForTimeout(400); await mapReady();
    await FWe("FW.store(s); return 0");  // ── 6) 저장 → 새로 고침 → 이어 하기
  const sv = await FWe("T.S[0].fx.guard = T.t + 200; FW.store(s); return { t: T.t, strat: T.strat, p: s.at, swon: T.mcap, style: T.fc.style, plan: T.fc.plan, tfs: T.fc.tfs.length, bn: T.br.n }");
  await boot(); await menu(); await mapReady();
  await page.waitForTimeout(700);
  chk(await FWe("return FW.effects(T, 0).some((e) => e.k === 'guard') && document.querySelector('.fwlab.sec .fxs').children.length >= 1"), "이어 하기: 전장에 걸린 효과와 표지도 그대로");
  const rs = await FWe("return { t: T.t, strat: T.strat, p: s.at, swon: T.mcap, ov: !!document.querySelector('.fwov'), style: T.fc.style, plan: T.fc.plan, tfs: T.fc.tfs.length, bn: T.br.n }");
  chk(rs.style === sv.style && rs.tfs >= sv.tfs - 1 && rs.bn >= sv.bn, `이어 하기: 적 지휘관 성향(${rs.style})·부대·브리핑 기록도 그대로`);
  chk(rs.p === sv.p && rs.strat === sv.strat && rs.swon === sv.swon && Math.abs(rs.t - sv.t) < 30 && !rs.ov, `새로 고침 → 전역 이어 하기 (t ${Math.round(sv.t)} → ${Math.round(rs.t)})`);

  // ── 7) 시간 종료 판정 · 목표 · 포인트
  let p0 = await pts();
  await FWe("for (const S of T.S) if (!S.hq) { S.c = 80; S.own = 1; } T.mcap = 3; T.mkill = 2; T.mdmg = 4; T.t = T.dur - 0.5; s.goals = 3; s.tier = 0; FW.store(s)");
  await waitOv();
  let r = await page.evaluate(() => { const r = window.__game.ui._fw.report; return r && { win: r.win, why: r.why, took: r.took, goals: r.goals, pts: r.pts, gpts: r.gpts, tpts: r.tpts, cpts: r.cpts, con: r.con, sec: r.sec, card: r.card }; });
  let p1 = await pts();
  chk(r && r.win && r.why === "time" && r.sec[0] > r.sec[1] && /점령/.test(await ovTitle()), `시간 종료: 전장 ${r && r.sec.join(":")} → 승리 · 점령`);
  chk(r.goals >= 1 && r.gpts === Math.round(r.goals * 150 * 1.2) && r.tpts === 480 && p1 - p0 === r.pts + r.cpts + r.gpts + r.tpts && r.con.cap === 3 && r.con.kill === 2 && r.cpts === Math.round(r.con.units * 36 * 1.2), `달성 목표 ${r.goals} → +${r.gpts}P · 목표 단계(4개) +${r.tpts}P · 판·점령 +${r.pts}P · 우리 함대 활약 +${r.cpts}P (합 ${p1 - p0})`);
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
    PERF[q] = f; chk(f.calls > 0 && f.calls <= 90 && f.tris < 1.2e6 && (q !== "low" || f.tris < 215000), `전역 맵 ${q} (전장 ${await FWe("return T.S.length")} · 함대 ${await FWe("return T.F.length")}): 그리기 호출 ${f.calls} · 삼각형 ${f.tris} · ${f.fps}fps(소프트웨어 렌더)`);
    if (q === "high") { await shot("9-jupiter-high"); L = await layout(); chk(!L.blink, "무한 반복 애니메이션 없음"); }
  }
  chk(PERF.low && PERF.low.tris < PERF.med.tris && PERF.med.tris <= PERF.high.tris * 1.05, `품질이 낮을수록 가볍다 (삼각형 ${PERF.low.tris} < ${PERF.med.tris} ≤ ${PERF.high.tris})`);
  chk(errs.length === 0, `페이지 오류 ${errs.length}${errs.length ? " — " + errs.slice(0, 3).join(" / ") : ""}`);
  console.log(fails ? `실패 ${fails}` : "모두 통과");
  await b.close(); if (srv) srv.kill();
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
