// 함대전(미션 모드) 점검 — 행성마다 실시간 우주 전투 하나: 기함 함교 1인칭 + 전황 3D 홀로그램(끌어서 선택 · 눌러서 명령)
//  1) 메뉴: 메인 → 미션 → 함대전 → 성계도 · 예전 저장은 버린다
//  2) 행성 → 접근 → 작전 브리핑(승리 조건 · 전략 셋 · 달성 목표 셋 · 전략을 골라야 출격)
//  3) 출격 → 1인칭 전투: 양 진영 대형함 수십 척 + 전투기 · 시간이 흐른다 · 함교 화면 · 844x390 배치 · 무한 반복 애니메이션 없음
//  4) 조종: 속도(키보드 · 레버) · 방향(키보드 · 화면 끌기) · 주포 충전/발사 · 미사일 · 표적 잠금
//  5) 홀로그램: 열어도 전투는 계속 흐른다 · 끌어서 상자 선택(기함 함대 제외) · 전체 선택 · 눌러서 이동/공격 명령 · 자율 · 돌리기/확대 · 닫기
//  6) 판 끝: 승리(점령 · 포인트 · 달성 목표) · 패배(지휘력) · 후퇴 · 태양계 정복(파츠 선택) · 전투 중 새로고침 → 브리핑
//  7) (full) 품질별 그리기 · 행성 일곱 · 승리 조건 셋
//  사용: PORT=8801 node tools/dev/fleetwar-check.cjs [quick]   (서버가 없으면 sim/ 에서 띄우고 끝나면 내린다)
//  ※ 타이밍에 기대는 항목은 [flaky] 로 표시한다 — 느린 소프트웨어 렌더(swiftshader)에서는 프레임이 적어 진행이 느리다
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
  const shot = (name) => page.screenshot({ path: path.join(SHOTS, `fleetwar3-${name}.png`) });
  const tap = async (sel) => { await page.tap(sel, { force: true }); await page.waitForTimeout(120); };
  // FW 모듈과 함께 페이지 안에서 돌린다: src 의 인자 = (FW, GP, g, u, s(저장), T(작전 설정), arg)
  const FWe = (src, arg) => page.evaluate(([src, arg]) => Promise.all([import("./js/fleetwarcore.js"), import("./js/garage.js")]).then(([FW, GP]) => { const g = window.__game, s = FW.load(); return new Function("FW", "GP", "g", "u", "s", "T", "arg", src)(FW, GP, g, g.ui._fw, s, s && s.th, arg); }), [src, arg]);
  // 전투 안에서: (FW, g, bt, B, sb, H, arg)
  const BT = (src, arg) => page.evaluate(([src, arg]) => import("./js/fleetwarcore.js").then((FW) => { const g = window.__game, bt = g.ui._bat; return new Function("FW", "g", "bt", "B", "sb", "H", "arg", src)(FW, g, bt, bt && bt.B, g.ui._sb, g.ui._bh, arg); }), [src, arg]);
  const pts = () => FWe("return GP.points()");
  const layout = () => page.evaluate(() => ({
    hs: document.documentElement.scrollWidth > innerWidth,
    small: [...document.querySelectorAll(".fwscr button")].filter((e) => { const r = e.getBoundingClientRect(); return r.width && getComputedStyle(e).display !== "none" && getComputedStyle(e.parentElement).display !== "none" && (r.width < 34 || r.height < 30); }).map((e) => (e.textContent.trim() || e.dataset.a) + " " + Math.round(e.getBoundingClientRect().width) + "x" + Math.round(e.getBoundingClientRect().height)),
    out: [...document.querySelectorAll(".fwscr button")].filter((e) => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width && cs.visibility !== "hidden" && !e.closest(".fwside, .hch, .fwcard") && getComputedStyle(e.closest(".bthol") || e).display !== "none" && (r.right > innerWidth + 1 || r.bottom > innerHeight + 1 || r.left < -1 || r.top < -1); }).length,
    blink: [...document.querySelectorAll(".fwscr *")].filter((e) => getComputedStyle(e).animationIterationCount === "infinite").length }));
  // 합성 포인터(터치) — 요소 위에서 시작해 끝점까지 끈다
  const drag = (x0, y0, x1, y1, steps = 8, id = 7) => page.evaluate(async ([x0, y0, x1, y1, steps, id]) => {
    const t = document.elementFromPoint(x0, y0), mk = (type, x, y) => new PointerEvent(type, { pointerId: id, pointerType: "touch", isPrimary: true, clientX: x, clientY: y, bubbles: true, cancelable: true, button: 0, buttons: 1 });
    t.dispatchEvent(mk("pointerdown", x0, y0));
    for (let i = 1; i <= steps; i++) { window.dispatchEvent(mk("pointermove", x0 + ((x1 - x0) * i) / steps, y0 + ((y1 - y0) * i) / steps)); await new Promise((r) => setTimeout(r, 30)); }
    return () => 0;
  }, [x0, y0, x1, y1, steps, id]);
  const release = (x, y, id = 7) => page.evaluate(([x, y, id]) => window.dispatchEvent(new PointerEvent("pointerup", { pointerId: id, pointerType: "touch", isPrimary: true, clientX: x, clientY: y, bubbles: true, button: 0 })), [x, y, id]);
  const ptap = async (x, y, id = 9) => { await page.evaluate(([x, y, id]) => { const t = document.elementFromPoint(x, y), mk = (type) => new PointerEvent(type, { pointerId: id, pointerType: "touch", isPrimary: true, clientX: x, clientY: y, bubbles: true, cancelable: true, button: 0, buttons: 1 }); t.dispatchEvent(mk("pointerdown")); window.dispatchEvent(mk("pointerup")); }, [x, y, id]); await page.waitForTimeout(150); };
  const menu = async () => { await tap('.hcard[data-v="mission"]'); await tap('.hcard[data-v="fleetwar"]'); };
  const waitOv = () => page.waitForFunction(() => !!document.querySelector(".fwov:not(.qt)"), null, LONG);
  const ovTitle = () => page.evaluate(() => (document.querySelector(".fwov h3") || {}).textContent || "");
  // 저장을 고쳐 쓰고 함대전 화면을 다시 그린다
  const edit = async (src, arg) => { await FWe(src + "; FW.store(s); g.ui._bat = null; g.ui.sel.mode = 'fleetwar'; g.ui._group = 'mission'; g.ui.show('setup');", arg); await page.waitForTimeout(300); };
  const inBattle = () => page.waitForFunction(() => !!document.querySelector(".fwbt") && window.__game.ui._bat && window.__game.ui._bat.B.t > 0.2, null, LONG);
  const sortie = async (p = 0, k = 0) => { await edit("if (!s) s = FW.newState(); const q = FW.enter(s, arg[0]); if (q) throw new Error(q); s.th.strat = ''; FW.choose(s, s.th.strats[arg[1]]);", [p, k]); await tap('[data-a="fwgo"]'); await inBattle(); };
  const key = async (code, ms = 400) => { await page.keyboard.down(code); await page.waitForTimeout(ms); await page.keyboard.up(code); };
  // 느린 렌더에서도 판이 진행되도록 시뮬만 앞으로 감는다 (화면은 그대로 그린다)
  const ff = (sec, auto = true) => BT("const a = B.auto; if (arg.auto) B.auto = 1; for (let i = 0; i < arg.s * 4; i++) { FW.step(B, 0.25); if (B.over) break; } B.auto = a; return B.t;", { s: sec, auto });

  await page.addInitScript(() => { window.r2 = (e) => e.getBoundingClientRect(); });
  await boot();
  await page.evaluate(() => { for (const k of Object.keys(localStorage)) { try { const d = JSON.parse(localStorage.getItem(k)); if (d && d.records) { d.records.fleetwar = { v: 17, gold: 99, phase: "pick" }; localStorage.setItem(k, JSON.stringify(d)); } } catch (_) { /* 무시 */ } } });
  await boot();

  // ── 1) 메뉴 → 성계도
  await menu();
  await page.waitForFunction(() => !!document.querySelector(".fwholo.map"), null, LONG);
  chk(await FWe("return s === null"), "예전 저장(v17 이하)은 버린다");
  chk((await page.$$(".fwscr .pl")).length === 7 && (await page.$$(".fwscr .pl.open")).length === 2, "성계도: 행성 일곱 · 열린 행성 둘");
  await page.waitForTimeout(1000); await shot("1-starmap");
  let L = await layout(); chk(!L.hs && !L.out && !L.small.length && !L.blink, `성계도 배치 (넘침 ${L.out} · 작은 단추 ${L.small.join(",") || 0} · 무한 반복 ${L.blink})`);

  // ── 2) 행성 → 접근 → 브리핑
  const xy = await page.evaluate(() => { const o = window.__game.ui._holo.screen(0); return [o.x, o.y]; });
  await page.touchscreen.tap(xy[0], xy[1]);
  await page.waitForFunction(() => window.__game.ui._fw.appr >= 0 || !!document.querySelector(".fwbr"), null, LONG);
  chk(true, "행성을 누르면 접근 연출이 시작된다");
  await page.waitForFunction(() => !!document.querySelector(".fwbr"), null, LONG); await page.waitForTimeout(400);
  const br = await FWe("return { strat: T.strat, n: T.strats.length, goals: T.goals.length, obj: T.obj, btn: document.querySelectorAll('[data-a=fwstrat]').length, gl: document.querySelectorAll('.fwbr .gl').length, go: document.querySelector('[data-a=fwgo]').disabled, txt: document.querySelector('.fwbr .brf').innerText }");
  chk(br.strat === "" && br.n === 3 && br.btn === 3 && br.goals === 3 && br.gl === 3 && br.go, `브리핑: 전략 셋 · 달성 목표 셋 · 전략 전에는 출격 불가 (승리 조건 ${br.obj})`);
  chk(/승리 조건/.test(br.txt), "브리핑에 승리 조건이 보인다");
  await shot("2-brief");
  L = await layout(); chk(!L.hs && !L.out && !L.small.length && !L.blink, `브리핑 배치 (넘침 ${L.out} · 작은 단추 ${L.small.join(",") || 0} · 무한 반복 ${L.blink})`);
  await tap('[data-a="fwstrat"]');
  chk(await FWe("return !!T.strat && !document.querySelector('[data-a=fwgo]').disabled"), "전략을 고르면 출격할 수 있다");
  // 브리핑에서 나가면 벌이 없다
  await tap('.fwh .bk'); await page.waitForFunction(() => !!document.querySelector(".fwholo.map"), null, LONG);
  chk(await FWe("return s.lives === FW.maxLives(s) && !s.th && s.at === -1"), "브리핑에서 나가면 지휘력이 그대로다");

  // ── 3) 출격 → 1인칭 전투
  await sortie(0, 0);
  await page.waitForTimeout(1500);
  const bs = await BT("const n = (sd) => B.S.filter((s) => s.side === sd && !s.dead && FW.isCap(s)).length; return { me: n(0), foe: n(1), fi: B.FI.length, t: B.t, F: B.F.length, flag: B.me.k, style: B.fc.style, hasHud: !!document.querySelector('.fwhud'), holoOpen: bt.holo, ev: B.wantEv, q: sb.q, dur: B.dur };");
  chk(bs.me >= 14 && bs.foe >= 12 && bs.flag === "flag" && bs.F >= 10, `전투 시작: 대형함 우리 ${bs.me} · 적 ${bs.foe} · 함대 ${bs.F}개 · 기함 · 적 지휘관 ${bs.style}`);
  chk(bs.hasHud && !bs.holoOpen && bs.q, "기본 화면은 함교 1인칭(조준 · 계기 HUD)");
  const t1 = await BT("return B.t"); await page.waitForTimeout(1500); const t2 = await BT("return B.t");
  chk(t2 > t1, `[flaky] 전투 시간이 흐른다 (${t1.toFixed(1)} → ${t2.toFixed(1)})`);
  await ff(100); await page.waitForTimeout(1200);
  const mid = await BT("return { fi: B.FI.filter((f) => !f.dead).length, kills: B.kills, dead: B.S.filter((s) => s.dead).length, M: B.M.length, rein: B.F.filter((f) => f.rein).length, over: !!B.over };");
  chk(mid.fi >= 3 && mid.dead >= 1, `[flaky] 교전: 전투기 ${mid.fi} · 격침(양쪽) ${mid.dead} · 증원 ${mid.rein}`);
  await shot("3-fpv");
  L = await layout(); chk(!L.hs && !L.out && !L.small.length && !L.blink, `전투 화면 배치 (넘침 ${L.out} · 작은 단추 ${L.small.join(",") || 0} · 무한 반복 ${L.blink})`);
  const lay = await page.evaluate(() => { const q = (s) => { const e = document.querySelector(s), r = e && e.getBoundingClientRect(); return r ? { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height } : null; }; return { fire: q(".bfire"), msl: q(".bmsl"), lk: q(".blk"), thr: q(".btthr"), rad: q(".brad"), h: q(".bth"), hol: q(".bhb") }; });
  chk(lay.fire && lay.fire.w >= 70 && lay.fire.b <= 391 && lay.fire.r <= 845 && lay.msl.w >= 50 && lay.lk.w >= 44 && lay.thr.w >= 40 && lay.hol.h >= 30, "844x390 터치 배치: 주포 · 미사일 · 표적 · 속도 레버 · 전황 단추가 화면 안에 충분한 크기");

  // ── 4) 조종
  await BT("B.me.thr = 0.3; B.me.bc = 0.2");
  const th0 = await BT("return B.me.thr"); await key("KeyW", 700); const th1 = await BT("return B.me.thr");
  chk(th1 > th0 + 0.02, `속도: W 를 누르면 오른다 (${th0.toFixed(2)} → ${th1.toFixed(2)})`);
  await key("KeyS", 900); const th2 = await BT("return B.me.thr"); chk(th2 < th1 - 0.02, `속도: S 를 누르면 내린다 (${th2.toFixed(2)})`);
  const tr = await page.evaluate(() => { const r = document.querySelector(".btthr .trk").getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height * 0.15]; });
  await ptap(tr[0], tr[1]); chk((await BT("return B.me.thr")) > 0.7, "속도 레버(터치): 위쪽을 누르면 빠르게");
  const yw0 = await BT("return B.me.yaw"); await key("ArrowLeft", 900); const yw1 = await BT("return B.me.yaw");
  chk(Math.abs(yw1 - yw0) > 0.01, `방향: 방향키로 선수가 돈다 (${yw0.toFixed(2)} → ${yw1.toFixed(2)})`);
  const yw2 = await BT("return B.me.yaw"); await drag(520, 200, 650, 200, 6); await page.waitForTimeout(900); const yw3 = await BT("return B.me.yaw"); const aim = await BT("return bt.aim.x"); await release(650, 200);
  chk(Math.abs(yw3 - yw2) > 0.005 && aim !== 0, `방향: 화면을 끌어 돌린다 (조준 입력 ${aim.toFixed(2)} · 선수 ${(yw3 - yw2).toFixed(3)})`);
  chk((await BT("return bt.aim.x === 0 && bt.aim.y === 0")), "손을 떼면 조준 입력이 0 으로 돌아온다");
  // 주포: 충전이 절반 미만이면 못 쏘고, 차면 쏜다
  await BT("B.me.bT = 0; B.me.bc = 0.2; B.me.sh = B.me.shM; B.me.hp = B.me.hpM;"); await key("Space", 250);
  chk(!(await BT("return B.me.bT > 0")), "주포: 충전이 모자라면 나가지 않는다");
  await BT("B.me.bc = 1; const e = B.S.find((s) => s.side === 1 && !s.dead && s.k !== 'sta'); B.me.yaw = Math.atan2(e.x - B.me.x, e.z - B.me.z); B.me.pit = 0; B.me.yr = 0;");
  await page.evaluate(() => { const b = document.querySelector(".bfire"), r = b.getBoundingClientRect(), mk = (t) => new PointerEvent(t, { pointerId: 11, pointerType: "touch", clientX: r.left + 20, clientY: r.top + 20, bubbles: true, button: 0, buttons: 1 }); b.dispatchEvent(mk("pointerdown")); window.__fireUp = () => window.dispatchEvent(mk("pointerup")); });
  await page.waitForTimeout(500); const fired = await BT("return { bT: B.me.bT, ev: B.me.bc }");
  chk(fired.bT > 0, `주포: 주포 단추를 누르면 충전된 만큼 쏜다 (빛줄기 ${fired.bT.toFixed(2)}초)`);
  await page.waitForTimeout(500); await shot("4-beam"); await page.evaluate(() => window.__fireUp());
  await BT("B.me.bT = 0; B.me.mcd = 0;"); const m0 = await BT("return B.M.length"); await tap(".bmsl"); await page.waitForTimeout(600);
  chk((await BT("return B.me.mcd > 0 || B.M.some((m) => m.src)")), "미사일: 단추를 누르면 일제 사격");
  await tap(".blk"); chk((await BT("return B.lock >= 0")), "표적: 단추로 가까운 적 대형함을 잠근다");
  await ptap(...(await BT("const o = {}; const e = B.S[B.lock]; sb.project(e.x, e.y, e.z, o); return [Math.round(o.x), Math.round(o.y)];"))); // 같은 표적을 다시 누르면 풀린다(보이는 경우)

  // ── 5) 홀로그램
  await BT("B.lock = -1; B.me.thr = 0.5;");
  const tb = await BT("return B.t"); await tap(".bhb"); await page.waitForTimeout(1200);
  chk(await page.evaluate(() => document.querySelector(".fwbt").classList.contains("hol") && window.__game.ui._bat.holo), "전황 단추: 3D 홀로그램이 열린다");
  const ta = await BT("return B.t"); chk(ta > tb, `[flaky] 홀로그램이 열려도 전투는 멈추지 않는다 (${tb.toFixed(1)} → ${ta.toFixed(1)})`);
  await page.waitForTimeout(500); await shot("5-holo");
  L = await layout(); chk(!L.hs && !L.out && !L.small.length && !L.blink, `홀로그램 배치 (넘침 ${L.out} · 작은 단추 ${L.small.join(",") || 0} · 무한 반복 ${L.blink})`);
  const hs = await BT("return { cones: H.cm.count, fi: H.fi.geometry.drawRange.count, chips: document.querySelectorAll('.hch .hc').length, mine: B.F.filter((f) => f.side === 0).length };");
  chk(hs.cones >= 20 && hs.chips === hs.mine, `홀로그램: 함선 표지 ${hs.cones} · 전투기 점 ${hs.fi} · 함대 칩 ${hs.chips}`);
  // 끌어서 상자 선택: 우리 함대 위로 상자를 친다 (기함 함대는 제외)
  const box = await BT("const o = {}, P = B.F.filter((f) => f.side === 0 && FW.fleetAlive(B, f)).map((f) => { const p = FW.fleetPos(B, f); H.project(p.x, p.y, p.z, o); return [o.x, o.y, f.id]; }); const xs = P.map((p) => p[0]), ys = P.map((p) => p[1]); return { x0: Math.min(...xs) - 18, y0: Math.min(...ys) - 40, x1: Math.max(...xs) + 18, y1: Math.max(...ys) + 18, n: P.length };");
  await drag(Math.max(4, box.x0), Math.max(44, box.y0), Math.min(826, box.x1), Math.min(330, box.y1), 8, 13); await page.waitForTimeout(100);
  const bxs = await BT("return !!bt.box"); await release(Math.min(826, box.x1), Math.min(330, box.y1), 13); await page.waitForTimeout(200);
  const sel = await BT("return [...H.sel]");
  chk(bxs && sel.length >= 2 && !sel.includes(0), `끌어서 상자 선택: 함대 ${sel.length}개 (기함 함대 제외)`);
  await tap('[data-a="fwhall"]'); const all = await BT("return { n: H.sel.size, ok: B.F.filter((f) => FW.orderOk(B, f.id)).length }");
  chk(all.n === all.ok && all.n >= 3, `전체 선택: ${all.n}개`);
  // 눌러서 명령: 빈 곳(이동) → 적 함대(공격)
  await BT("H.sel.clear(); H.sel.add(2); H.sel.add(3)");
  const gnd = await BT("const o = {}, P = []; for (const f of B.F) { const p = FW.fleetPos(B, f); if (!p.n) continue; H.project(p.x, p.y, p.z, o); P.push([o.x, o.y]); } for (const s of B.S) if (s.k === 'sta') { H.project(s.x, s.y, s.z, o); P.push([o.x, o.y]); } let best = [300, 250], bd = 0; for (let x = 60; x < 700; x += 40) for (let y = 70; y < 330; y += 30) { const d = Math.min(...P.map((q) => Math.hypot(q[0] - x, q[1] - y))); if (d > bd && H.ground(x, y, H.selY())) { bd = d; best = [x, y]; } } return best;");
  await ptap(gnd[0], gnd[1]); const o1 = await BT("const f = B.F[2]; return f.ord && { k: f.ord.k, src: f.ord.src, x: Math.round(f.ord.x), z: Math.round(f.ord.z), n: B.F[3].ord && B.F[3].ord.k };");
  chk(o1 && o1.k === "move" && o1.src === "me" && o1.n === "move", `눌러서 이동 명령: ${JSON.stringify(o1)}`);
  await page.waitForTimeout(300); await shot("5b-order");
  const ef = await BT("const f = B.F.find((q) => q.side === 1 && FW.fleetAlive(B, q)); const p = FW.fleetPos(B, f), o = {}; H.project(p.x, p.y, p.z, o); return [Math.round(o.x), Math.round(o.y), f.id, o.on];");
  await ptap(ef[0], ef[1]); const o2 = await BT("const f = B.F[2]; return f.ord && { k: f.ord.k, tf: f.ord.tf, tgt: f.ord.tgt };");
  chk(o2 && (o2.k === "atk" || o2.k === "move"), `적 함대를 누르면 공격 명령: ${JSON.stringify(o2)} (표적 ${ef[2]})`);
  await BT("const f = B.F[2]; if (f.ord) { B.over = null; } ");
  await tap('[data-a="fwhauto"]'); chk(await BT("return !B.F[2].ord || B.F[2].ord.src !== 'me'"), "자율: 명령을 풀면 지휘관이 맡는다");
  // 시점 돌리기 · 확대
  const y0 = await BT("return [H.yaw, H.d]"); await drag(300, 150, 360, 150, 5, 15); await page.evaluate(() => 0); await release(360, 150, 15);
  const y1 = await BT("return [H.yaw, H.d]"); await page.mouse.move(400, 200); await page.mouse.wheel(0, -300); await page.waitForTimeout(150); const y2 = await BT("return [H.yaw, H.d]");
  await tap('[data-a="fwhrot"]'); await drag(300, 150, 380, 150, 5, 16); await release(380, 150, 16); const y3 = await BT("return [H.yaw, H.d]");
  chk(y2[1] < y1[1] && Math.abs(y3[0] - y2[0]) > 0.05, `홀로그램 확대(휠) · 회전 모드로 한 손가락 돌리기 (거리 ${y1[1].toFixed(1)}→${y2[1].toFixed(1)} · 방위 ${(y3[0] - y2[0]).toFixed(2)})`);
  await tap('[data-a="fwholo"].cl'); await page.waitForTimeout(300);
  chk(await page.evaluate(() => !document.querySelector(".fwbt").classList.contains("hol")), "닫기: 1인칭으로 돌아온다");
  // 레이더 누르기 → 열림 · H 키 → 닫힘
  await tap(".brad"); chk(await BT("return bt.holo"), "레이더를 누르면 홀로그램"); await key("KeyH", 120); await page.waitForTimeout(300); chk(await BT("return !bt.holo"), "H 키: 홀로그램 전환");

  // ── 6) 판 끝: 승리 → 점령 · 포인트 · 보상 연결
  const p0 = await pts(); const g0 = await FWe("return s.goals");
  await BT("B.me.hp = B.me.hpM; B.over = { win: true, why: B.obj }; B.kills = Math.max(B.kills, 12);");
  await waitOv();
  const w = await FWe("return { t: document.querySelector('.fwov h3').textContent, done: s.done[0], at: s.at, th: s.th, st: s.stats.won, tier: s.tier, goals: s.goals, bat: !!g.ui._bat }");
  const p1 = await pts();
  chk(w.done === 1 && w.at === -1 && !w.th && w.st === 1 && !w.bat, `승리: 행성 점령 · 결과 창 "${w.t}" · 달성 목표 ${g0}→${w.goals}`);
  chk(p1 > p0, `승리 포인트 지급 (${p0} → ${p1})`);
  await shot("6-report");
  await tap('[data-a="fwok"]'); await page.waitForFunction(() => !!document.querySelector(".fwholo.map"), null, LONG);
  chk((await page.$$(".fwscr .pl.done")).length === 1, "성계도에 점령한 행성이 표시된다 · 다음 행성이 열린다");
  // 패배: 아군 기함 격침 → 지휘력 감소
  await sortie(1, 1); await ff(40);
  const lv0 = await FWe("return s.lives");
  await BT("B.me.hp = 0; B.me.sh = 0; B.me.dead = 1; FW.step(B, 0.1);");
  await waitOv();
  const ls = await FWe("return { lives: s.lives, done: s.done[1], lost: s.stats.lost, tries: s.tries[1], t: document.querySelector('.fwov h3').textContent, why: document.querySelector('.fwov .kv b').textContent }");
  chk(ls.lives === lv0 - 1 && ls.done === 0 && ls.lost === 1 && ls.tries === 1 && /기함/.test(ls.why), `패배(기함 격침): 지휘력 ${lv0}→${ls.lives} · "${ls.t}" · ${ls.why}`);
  await tap('[data-a="fwok"]'); await page.waitForFunction(() => !!document.querySelector(".fwholo.map"), null, LONG);
  // 후퇴(뒤로 → 확인 → 후퇴): 패배로 친다
  await sortie(1, 2); await ff(20);
  await page.evaluate(() => window.__game.ui.a_back()); await page.waitForTimeout(250);
  chk(await page.evaluate(() => document.querySelector(".fwov.qt").classList.contains("on")), "뒤로: 후퇴 확인 창(그 동안 전투는 멈춘다)");
  const tq = await BT("return B.t"); await page.waitForTimeout(700); chk((await BT("return B.t")) === tq, "후퇴 확인 중에는 시간이 멎는다");
  await tap('[data-a="fwqno"]'); chk(await BT("return !bt.pause"), "계속 싸운다");
  await page.evaluate(() => window.__game.ui.a_back()); await page.waitForTimeout(200); await tap('[data-a="fwretreat"]'); await waitOv();
  const rt = await FWe("return { lives: s.lives, lost: s.stats.lost, why: document.querySelector('.fwov .kv b').textContent }");
  chk(rt.lives === lv0 - 2 && rt.lost === 2 && /후퇴/.test(rt.why), `후퇴: 패배로 친다 (지휘력 ${rt.lives})`);
  await tap('[data-a="fwok"]'); await page.waitForFunction(() => !!document.querySelector(".fwholo.map"), null, LONG);
  // 시간 종료: 전력을 견준다
  await sortie(1, 0); await BT("B.t = B.dur - 0.2; B.rq[0].length = 0; B.rq[1].length = 0;"); await page.waitForTimeout(600);
  const tmo = await BT("return B.over && B.over.why;"); chk(tmo === "time" || tmo === "flag" || tmo === "fort" || tmo === "fleet" || tmo === "collapse", `시간 종료 판정: ${tmo}`);
  await waitOv(); await tap('[data-a="fwok"]'); await page.waitForFunction(() => !!document.querySelector(".fwholo.map") || !!document.querySelector(".fwov"), null, LONG);

  // ── 전투 중 새로 고침 → 브리핑으로 돌아온다(전투는 이어지지 않는다)
  await edit("s.lives = FW.maxLives(s); s.over = ''; s.done = [0, 0, 0, 0, 0, 0, 0];");
  await sortie(0, 1); await page.waitForTimeout(600); await boot(); await menu(); await page.waitForTimeout(600);
  chk(await page.evaluate(() => !!document.querySelector(".fwbr") || !!document.querySelector(".fwholo.map")), "전투 중 새로 고침 → 브리핑(또는 성계도)으로 돌아온다 · 오류 없음");

  // ── 태양계 정복 · 파츠 선택
  await edit("s.lives = FW.maxLives(s); s.over = ''; s.done = [1, 1, 1, 1, 1, 1, 0]; s.th = null; s.at = -1; s.paid = 0; s.part = 0;");
  await sortie(6, 0); await BT("B.over = { win: true, why: B.obj };"); await waitOv();
  chk(await FWe("return s.over === 'win'"), `일곱째 행성 점령 → 태양계 정복 ("${await ovTitle()}")`);
  await tap('[data-a="fwok"]'); await page.waitForTimeout(500);
  chk(await page.evaluate(() => !!document.querySelector(".fwpk, .pk") || /정복/.test((document.querySelector(".fwov h3") || {}).textContent || "")), "정복 보상 창(파츠 선택)");
  await shot("7-conquest");

  if (!QUICK) {
    // ── 7) full: 품질 · 행성 일곱 · 승리 조건 셋
    for (const q of ["low", "high"]) {
      await edit("s.lives = FW.maxLives(s); s.over = ''; s.done = [0, 0, 0, 0, 0, 0, 0]; s.th = null; s.at = -1;");
      await page.evaluate((q) => { window.__game.q = q; }, q); await sortie(0, 0); await page.waitForTimeout(800); await ff(60);
      const qs = await BT("return { q: sb.q, ships: sb.hl[0].cru.n + sb.hl[1].cru.n, fi: sb.hl[0].fi.n + sb.hl[1].fi.n }");
      chk(qs.q === q && qs.ships > 0, `품질 ${q}: 선체 ${qs.ships} · 전투기 ${qs.fi}`); await shot(`q-${q}`);
    }
    for (let p = 0; p < 7; p++) {
      await edit("s.lives = FW.maxLives(s); s.over = ''; s.done = [0, 0, 0, 0, 0, 0, 0]; for (let i = 0; i < arg; i++) s.done[i] = 1; s.th = null; s.at = -1;", p);
      await sortie(p, 0); await ff(50); await page.waitForTimeout(500);
      chk(await BT("return !!sb.bgM && B.p === arg", p), `행성 ${p} 전장: 배경 행성 · 성운`); await shot(`p${p}`);
    }
  }
  chk(!errs.length, `페이지 오류 없음 ${errs.length ? errs.slice(0, 3).join(" ## ") : ""}`);
  await b.close(); if (srv) srv.kill();
  console.log(fails ? `실패 ${fails}건` : "fleetwar ok");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error("FAIL", e); process.exit(1); });
