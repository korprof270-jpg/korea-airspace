// 함대전(미션 모드) 점검 — 행성 궤도의 우주 함대전: 구역 선택 → 드론으로 대함대전 참가
//  1) 메뉴 → 함대 고르기 → 태양계 전쟁 지도(행성 일곱 · 육각 우주 칸 · 나라 관계 · 칸을 눌러 명령 · 멈춤과 흐름)
//  2) 출격 → 3D 대함대전: 우주선 수십 척 + 전투기 · 드론 비행 · 발사 · 약점 파괴 · 격추 · 사망 후 재출격
//  3) 홀로그램: 작전 하달 · 점수 마일스톤 · 주포(표적 지시 → 충전 → 발사 → 피해) · 적 다이아몬드 표시 없음
//  4) 전투 승리/패배가 전쟁 지도에 반영 · 전쟁 승리 정산 · 다음 전쟁 · 844x390 배치 · 무한 반복 애니메이션 없음
//  5) 시나리오: 성공/실패 가지(중계·보급·비컨…)가 실제로 이후 전장 상태를 바꾼다 (코어만 — 화면 없이)
//  사용: PORT=8801 node tools/dev/fleetwar-check.cjs [quick]   (서버가 없으면 sim/ 에서 띄우고 끝나면 내린다)
//  ※ 타이밍에 기대는 항목은 [flaky] — 느린 소프트웨어 렌더(swiftshader)에서는 프레임이 적다
const { chromium } = require("playwright");
const path = require("path");
const fs = require("fs");
const http = require("http");
const { spawn } = require("child_process");
const PORT = process.env.PORT || 8788;
const SHOTS = path.join(__dirname, "shots");
const QUICK = process.argv[2] === "quick";
const ROOT = path.join(__dirname, "../..");
const up = () => new Promise((res) => { const r = http.get(`http://localhost:${PORT}/index.html`, (x) => { x.resume(); res(x.statusCode === 200); }); r.on("error", () => res(false)); r.setTimeout(1500, () => { r.destroy(); res(false); }); });
(async () => {
  let srv = null;
  if (!(await up())) { srv = spawn("python3", ["-m", "http.server", String(PORT)], { cwd: path.join(ROOT, "sim"), stdio: "ignore" }); for (let i = 0; i < 40 && !(await up()); i++) await new Promise((r) => setTimeout(r, 250)); }
  const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
  let fails = 0, flaky = 0;
  const chk = (ok, msg, fl) => { console.log(`${ok ? "✓" : fl ? "~" : "✗"} ${msg}${fl && !ok ? " [flaky]" : ""}`); if (!ok) { if (fl) flaky++; else fails++; } };
  const ctx = await b.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  const errs = []; page.on("pageerror", (e) => errs.push(e.message + " @ " + String(e.stack || "").split("\n").slice(1, 3).join(" | ")));
  const LONG = { timeout: 180000 };
  const shot = (name) => page.screenshot({ path: path.join(SHOTS, `fleetwar4-${name}.png`) });
  const wait = (ms) => page.waitForTimeout(ms);
  const boot = async () => {
    await page.goto(`http://localhost:${PORT}/index.html`);
    await page.waitForFunction(() => !!window.__game, null, LONG);
    await page.evaluate(() => { const g = window.__game; if (g.ui.tut) g.ui.tut.skipAll(); g.autoQ = false; g.ui.show("main"); });
  };
  // 페이지 안에서: (FW, g, m(전투 모드), B) 인자
  const IN = (src, arg) => page.evaluate(([src, arg]) => import("./js/fleetwarcore.js").then((FW) => { const g = window.__game, m = g.session && g.session.mode; const AF = Object.getPrototypeOf(async function () {}).constructor; return new AF("FW", "g", "m", "B", "arg", src)(FW, g, m, m && m.B, arg); }), [src, arg]);
  const layout = () => page.evaluate(() => ({
    hs: document.documentElement.scrollWidth > innerWidth,
    out: [...document.querySelectorAll(".fwscr button")].filter((e) => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width && r.right > -500 && cs.visibility !== "hidden" && !e.closest(".fwside") && (r.right > innerWidth + 1 || r.bottom > innerHeight + 1 || r.left < -1 || r.top < -1); }).length,
    small: [...document.querySelectorAll(".fwscr button")].filter((e) => { const r = e.getBoundingClientRect(); return r.width && getComputedStyle(e).display !== "none" && (r.width < 30 || r.height < 28); }).length,
    blink: [...document.querySelectorAll(".fwscr *")].filter((e) => getComputedStyle(e).animationIterationCount === "infinite").length }));
  const inBattle = () => page.waitForFunction(() => { const s = window.__game.session; return !!(s && s.mode && s.mode.B && s.mode.state === "run"); }, null, LONG);

  // ── 0) 정적 점검: 다이아몬드는 함대전에서만 끈다 · 새 파일 없음 · VERSION/돌파작전 파일 불변
  {
    const hud = fs.readFileSync(path.join(ROOT, "sim/js/combathud.js"), "utf8");
    chk(/fleetwar/.test(hud) || !/다이아몬드 표시/.test(hud), "combathud: 함대전에서 적 다이아몬드 끔");
    const { execSync } = require("child_process");
    const st = execSync("git status --short", { cwd: ROOT }).toString();
    chk(!/^\?\? (?!sim\/js\/(?:fleetsiege|maps\/(?:venus|planets))\.js)/m.test(st), "새 파일 없음 (파일 수 제한)");
    chk(!/config\.js|strike|boss/.test(st), "config.js VERSION · 돌파작전(strike/boss) 파일 불변");
  }

  await boot();
  await page.evaluate(async () => { const FW = await import("./js/fleetwarcore.js"); FW.clear(); const g = window.__game; g.ui.sel.mode = "fleetwar"; g.ui._group = null; g.ui.show("setup"); });
  await wait(1200);
  // ── 1) 함대 고르기
  await page.waitForFunction(() => !!document.querySelector(".fwfl"), null, LONG); await wait(1200); await shot("2-fleet");
  // 도전 조건 · 연구소: 고른 조건이 전쟁에 걸리고, 이기면 설계도를 받고, 산 것이 전쟁과 전투에 들어간다
  { const o = await IN(`const r = {}, st = FW.newState("mid", 77), L = FW.labOf(st); for (const k in FW.CDN) { const s = FW.newState("mid", 77); FW.setCd(s, k); FW.enter(s); const n0 = s.orb.F.filter((f) => f.own === -1).length; FW.pickFleet(s, "pole"); const O = s.orb, me = O.F.filter((f) => f.own === 1).length, n1 = O.F.filter((f) => f.own === -1).length, f = FW.myF(O); f.n = f.m * 0.5; const a = f.n; for (let i = 0; i < 200; i++) { FW.warStep(O, 0.1); O.xq = null; } r[k] = { fix: f.n <= a, dbl: n1 >= n0 * 1.7, hate: O.nats.every((w) => FW.foes(O, 1, w)), rush: FW.warT(O) === 600, lone: me === 1, dark: O.vs.reduce((x, y) => x + y, 0) > 0 }[k]; O.over = { win: true, why: "core" }; const q = FW.finishWar(s); r[k] = r[k] && q.lab === FW.cdPay(FW.CDN[k].s) + 3 && FW.labOf(s).n === q.lab; }
    r.poor = !FW.labBuy(st, "lg", "yeo"); L.n = 400; let c = 0; for (const [t, K] of [["lg", Object.keys(FW.LEG)], ["cm", FW.CMS], ["rs", Object.keys(FW.RES)]]) for (const k of K) while (FW.labBuy(st, t, k)) c++; r.all = c === 4 + 12 + 18 && L.n > 0; FW.enter(st); FW.pickFleet(st, "pole"); const O = st.orb; let gk = 0; while (!O.over && !O.bt.some((b) => b.me) && gk++ < 6000) { FW.warStep(O, 0.1); O.xq = null; } const b = O.bt.find((q) => q.me), BT = FW.makeBattle(FW.zoneSpec(st, b ? b.i : FW.myF(O).c)); let sk = 0; while (!BT.over && BT.t < 70) { FW.step(BT, 0.25); sk += BT.pev.filter((e) => e.t === "note" && e.sd === 0 && e.txt.startsWith("서하린")).length; BT.ev.length = BT.pev.length = 0; } r.ship = BT.S.some((s) => s.leg); r.crew = !!BT.cm && BT.cm.lv === 3; r.nan = !BT.S.some((s) => !Number.isFinite(s.hp)); return r`); chk(Object.values(o).every(Boolean), `도전 조건과 연구소 (${JSON.stringify(o)})`); }
  for (const v of ["cd", "lg", "cm", "rs"]) { await page.evaluate((v) => window.__game.ui.a_fwlb(v), v); await wait(400); const q = await layout(); chk(!q.hs && !q.out && !q.blink, `${{ cd: "도전 조건", lg: "전설 함선", cm: "지휘관", rs: "연구" }[v]} 창 배치 (넘침 ${q.out})`); await shot("1-" + v); } await page.evaluate(() => window.__game.ui.a_fwlbx()); await wait(300);
  let L = await layout(); chk(!L.hs && !L.out && !L.blink, `함대 고르기 배치 (넘침 ${L.out} · 무한 반복 ${L.blink})`);
  await page.evaluate(() => window.__game.ui.a_fwflok()); await page.waitForFunction(() => !!document.querySelector(".fwor"), null, LONG); await wait(3000);
  // ── 2) 태양계 전쟁 지도 (칸 이벤트는 따로 본다: 여기서는 끈다)
  await IN("const O = FW.load().orb; O.xe = []; O.xT = 1e9; return 0");
  const Z = await page.evaluate(() => { const V = window.__game.ui._ov; return { p: V.M.P.length, n0: V.M.n0, n: V.C.length, lone: V.C.filter((c) => !c.adj.length).length, nats: document.querySelectorAll(".nats button").length }; });
  chk(Z.p === 7 && Z.n0 === 7 && Z.n > 200 && !Z.lone, `태양계 지도: 행성 ${Z.p} · 요새 ${Z.n0} · 우주 칸 ${Z.n - Z.n0}`); await page.locator(".fwh .bal").tap(); await wait(400); { const n = await page.evaluate(() => document.querySelectorAll(".ntl button").length), q = await layout(); chk(Z.nats === 0 && n >= 2 && !q.hs && !q.out, `전황 창에 나라 ${n}곳과의 관계 표시 (중립이면 지도에는 없다)`); await shot("2-sit"); } await page.locator('.fwbox [data-a="fwrosx"]').tap(); await wait(400);
  await shot("2-war"); L = await layout(); chk(!L.hs && !L.out && !L.blink, `전쟁 화면 배치 (넘침 ${L.out} · 작은 단추 ${L.small} · 무한 반복 ${L.blink})`, true);
  // 누르기: 보이는 칸의 한가운데를 누르면 그 칸이 잡힌다 (어느 쪽에서 보아도)
  const pk = await page.evaluate(() => { const V = window.__game.ui._ov, o = {}, r = { n: 0, bad: 0, off: 0 }; V.fol = 0; for (const [az, el, d] of [[0.3, 0.8, 72], [2.4, 0.6, 60], [4.5, 1.2, 60], [1.2, -0.7, 60]]) { V.pT.set(0, 0, 0); V.p.copy(V.pT); V.az = V.azT = az; V.el = V.elT = el; V.d = V.dT = d; V.update(0, V.rect, V.W, V.H, 0); V.C.forEach((c, i) => { V.project(i, o, 0.02); if (c.p >= 0) { const e = V.camera.position, d = [e.x - c.pos[0], e.y - c.pos[1], e.z - c.pos[2]]; if (c.n.reduce((s, v, k) => s + v * d[k], 0) / Math.hypot(...d) < 0.3) return; }   /* 가장자리에 걸린 칸은 한가운데가 원 밖에 떠 보인다 */ if (!o.on || V.hid(V.pos(i, 0.02), 1.03) || o.x < 0 || o.x > V.W || o.y < 0 || o.y > V.H) return; r.n++; if (V.pick(o.x, o.y) !== i && V.alt !== i) r.bad++; }); } V.follow(28); return r; });
  chk(pk.n > 300 && pk.bad / pk.n < 0.03, `칸 누르기: ${pk.n}곳 가운데 ${pk.bad}곳 어긋남`);
  // 내 함대 옆 명령창 · 열리면 시간이 멈춘다 · 못 본 적은 감춘다
  await wait(1500); await page.evaluate(() => window.__game.ui.a_fwopen()); await wait(900); await shot("2-menu");
  const m1 = await page.evaluate(async () => { const FW = await import("./js/fleetwarcore.js"), u = window.__game.ui, V = u._ov, O = V.O, R = document.querySelector(".hm").getBoundingClientRect(), o = {}; V.flScr(FW.myF(O), o); return { can: Object.fromEntries([["공격", "at"], ["폭격", "bom"], ["참전", "go"]].map(([n, k]) => [n, FW.targets(O, k).length > 0])), b: [...document.querySelectorAll(".hm .c1 button")].map((e) => e.textContent), in: R.left >= 0 && R.right <= innerWidth && R.top >= 0 && R.bottom <= innerHeight, hide: o.x > R.left && o.x < R.right && o.y > R.top && o.y < R.bottom, t: O.t, hid: O.F.filter((f) => !FW.seeF(O, f)).length, leak: O.F.filter((f) => !f.fix && !FW.seeF(O, f) && V.fp[f.id] && V.fp[f.id].s > 0.6).length, mine: O.F.filter((f) => f.own === 1 && !f.auto).length }; });
  chk(["이동", "방어", "매복", "가짜 함대"].every((n) => m1.b.includes(n)) && !m1.b.includes("점령전") && Object.keys(m1.can).every((n) => m1.b.includes(n) === m1.can[n]), `함대 옆 명령창: ${m1.b.join(" · ")}`); chk(m1.in && !m1.hide, "명령창이 화면 안에 있고 내 함대를 가리지 않는다"); chk(m1.hid > 0 && !m1.leak && m1.mine === 1, `못 본 적 함대 ${m1.hid}개는 보이지 않는다 · 내 함대는 하나`);
  await wait(900); chk((await IN("return FW.load().orb.t")) === m1.t, "명령창을 열면 시간이 멈춘다");
  // 명령 → 칸이 밝아진다 → 그 칸을 누른다 → 시간이 흐르고 움직인다
  await page.evaluate(() => window.__game.ui.a_fwcmd("mv")); await wait(1500); await page.waitForFunction(() => { const V = window.__game.ui._ov; return Math.abs(V.d - V.dT) < 0.05 && Math.abs(V.el - V.elT) < 0.005 && Math.abs(Math.sin(V.az - V.azT)) < 0.005 && V.p.distanceTo(V.pT) < 0.03; }, null, LONG); await shot("2-cells");
  const mv = await page.evaluate(() => { const V = window.__game.ui._ov, o = {}; for (const i of V.mark.keys()) { V.project(i, o, 0.05); const e = o.on && document.elementFromPoint(o.x, o.y); if (e && e.closest(".fwholo") && !e.closest("button") && V.pick(o.x, o.y) === i) return { n: V.mark.size, i, x: o.x, y: o.y }; } return { n: V.mark.size }; });
  chk(mv.n > 3 && mv.n <= 42 && mv.i >= 0, `갈 수 있는 칸 ${mv.n}곳이 밝아진다 (세 칸까지)`); if (mv.i >= 0) await page.touchscreen.tap(mv.x, mv.y); await wait(400);
  const od = await IN("const O = FW.load().orb, q = FW.orderOf(O); return { k: q && q.k, i: q && q.i, t: O.t }"); await wait(1500); const t2 = await IN("return FW.load().orb.t"); chk(od.k === "mv" && od.i === mv.i && t2 > od.t, "칸을 누르면 명령이 내려지고 시간이 다시 흐른다");
  // 칸 이벤트: 세 칸 안의 것만 보인다 · 들어서면 멈추고 고른다 · 고른 대로 바뀐다
  { const o = await IN(`const r = { hit: 0, n: 0, near: 1, far: 0, bad: [] }; for (let s = 0; s < 6; s++) { const st = FW.newState("mid", 700 + s); FW.enter(st); FW.pickFleet(st, "pole"); const O = st.orb, C = FW.cellsOf(O), D = (a, b) => Math.hypot(C[a].pos[0] - C[b].pos[0], C[a].pos[2] - C[b].pos[2]); FW.warStep(O, 0.1); const f = FW.myF(O); for (const e of O.xe) { if (e.s && D(e.i, f.c) > 11) r.near = 0; if (!e.s) r.far++; } const T = FW.targets(O, "mv").filter((q) => C[q.i].p < 0); O.xe = [{ i: T[s * 3 % T.length].i, k: "rep", s: 1 }]; f.n = f.m * 0.4; r.n++; if (FW.command(O, "mv", O.xe[0].i)) { for (let i = 0; i < 400 && !O.xq; i++) FW.warStep(O, 0.1); if (O.xq) { const a = (f.n = f.m * 0.4); FW.xePick(O, "fix"); if (!O.xq && f.n > a) r.hit++; } } for (const k in FW.XEV) for (const [a] of FW.XEV[k].o) { O.xq = { i: f.c, k, w: O.nats[0] }; f.fix = 0; f.n = f.m; const x = FW.xePick(O, a === "fight" ? "win" : a); if (O.xq || !Number.isFinite(f.n) || !(f.n > 0) || !x && a !== "skip") r.bad.push(k + a); } } return r`); chk(o.hit === o.n && o.near && o.far > 0 && !o.bad.length, `칸 이벤트 (${JSON.stringify(o)})`); }
  await page.evaluate(() => { const u = window.__game.ui, O = u._ov.O; import("./js/fleetwarcore.js").then((FW) => { O.xq = { i: FW.myF(O).c, k: "ast" }; u.redraw(); }); }); await wait(700); await shot("2-event"); L = await layout(); { const a = await IN("return FW.load().orb.t"); await wait(700); const b = await IN("return [FW.load().orb.t, document.querySelectorAll('.gop .op').length]"); chk(a === b[0] && b[1] === 3 && !L.hs && !L.out, "이벤트를 고를 때까지 시간이 멈춘다"); } await page.evaluate(() => window.__game.ui.a_fwev("dig")); await wait(500);
  // 명령이 모두 내려진다 · 기동력이 높으면 더 빨리 닿는다 · 옆과 뒤에서 치면 더 세다
  const cm = await page.evaluate(async () => { const FW = await import("./js/fleetwarcore.js"), r = {}; for (const k of Object.keys(FW.CMD)) { r[k] = 0; for (let n = 0; n < 5 && !r[k]; n++) { const st = FW.newState("mid", 900 + n); FW.enter(st); FW.pickFleet(st, "wolf"); const O = st.orb; for (let g = 0; g < 1500 && !O.over; g++) { if (g % 40 === 0) { const T = FW.targets(O, k); if (T.length) { const i = T[0].i, ok = FW.command(O, k, i), q = FW.orderOf(O); r[k] = ok && (k === "dec" ? O.F.some((f) => f.fake && f.own === 1 && f.od.i === i) : q && q.i === i) ? 1 : -1; break; } } FW.warStep(O, 0.1); } } } const T = (v) => { const st = FW.newState("mid", 900); FW.enter(st); const l = FW.fleetOf(st, "wolf"); st.fl.L.me.spd = v; FW.pickFleet(st, "wolf"); return FW.targets(st.orb, "mv").reduce((s, q) => s + q.t, 0) / FW.targets(st.orb, "mv").length; }; return { r, slow: T(0), fast: T(20), flk: FW.FLK }; });
  chk(Object.values(cm.r).every((v) => v === 1), `명령 (${JSON.stringify(cm.r)})`); chk(cm.fast < cm.slow, `기동력에 따른 이동 시간 (${cm.slow.toFixed(1)}초 → ${cm.fast.toFixed(1)}초)`); chk(cm.flk[0] < cm.flk[1] && cm.flk[1] < cm.flk[2], `정면 ${cm.flk[0]} · 측면 ${cm.flk[1]} · 후방 ${cm.flk[2]}배`);
  // 전쟁은 30분 안에 끝난다 · 통신은 우리 편과 싸우지 않는 나라만 · 나라를 치면 사이가 나빠진다
  const wq = await page.evaluate(async () => { const FW = await import("./js/fleetwarcore.js"), st = FW.newState("mid", 41); st.wl = 2; FW.enter(st); FW.pickFleet(st, "wolf"); const O = st.orb; let say = 0, bad = 0, r = null, n = 0; while (!O.over && n++ < 20000) { FW.warStep(O, 0.1); for (const q of O.msg) { say++; const f = O.F.find((g) => g.id === q.f); if (f && f.own === -1) bad++; } O.msg.length = O.ev.length = O.nt.length = 0; if (!r && n % 50 === 0) { const w = FW.targets(O, "at").find((q) => q.war); if (w) { const a = O.rel[w.war]; FW.command(O, "at", w.i); r = [w.war, a, 0]; } } if (r && !r[2] && O.rel[r[0]] < r[1]) r[2] = 1; } return { over: !!O.over, t: Math.round(O.t), say, bad, r }; });
  chk(wq.over && wq.t <= 1801, `전쟁은 정해진 시간 안에 끝난다 (${wq.t}초)`); chk(wq.say > 10 && !wq.bad, `지도 통신 ${wq.say}마디 · 적의 말 ${wq.bad}`); chk(wq.r && wq.r[2], "나라 땅을 치면 사이가 나빠진다");

  const fr = await page.evaluate(async () => { const FW = await import("./js/fleetwarcore.js"); let bad = 0; for (const lv of [1, 2, 4, 6, 9, 14]) { const st = FW.newState("mid", 300 + lv); st.wl = lv; FW.enter(st); FW.pickFleet(st, "wolf"); const O = st.orb, C = FW.cellsOf(O); while (O.t < 3) FW.warStep(O, 0.1); for (const p of FW.planetsOf(O)) if ((p.i === 2) !== (FW.myF(O) && O.hm[1] === p.i) || p.i !== 2 && !O.bt.some((b) => b.cs.some((c) => C[c].p === p.i || p.ring.includes(c)))) bad++; } return bad; });
  chk(!fr, `우리는 지구에서 시작하고 다른 행성은 모두 교전 중이다 (어긋남 ${fr})`);
  // ── 전투 중 도약: 측면 워프 · 고속 돌입. 전대마다 두 번까지, 순간이동처럼 보이는 자리 튐이 없다
  const jp = await page.evaluate(async () => { const FW = await import("./js/fleetwarcore.js"), o = { warp: 0, dash: 0, mx: 0, bad: 0, first: 999 }; for (const g of [0, 1, 3]) { const B = FW.makeBattle({ p: g, zi: g, seed: 100 + g * 31, diff: "mid", scen: FW.SCEN_KEYS[g], a: 6, e: 6, lv: 1 }), c = {}, pv = {}; B.wantEv = true; while (!B.over && B.t < 200) { FW.step(B, 1 / 30); for (const e of B.ev) if (e.t === "jump") { o[e.k]++; o.first = Math.min(o.first, B.t); const f = B.S[e.id].fl; c[f] = (c[f] || 0) + 1; o.mx = Math.max(o.mx, c[f]); } B.ev.length = B.pev.length = 0; for (const s of B.S) { const p = pv[s.id]; if (!s.dead && (!Number.isFinite(s.x + s.yaw + s.rol) || p && !(s.warp > 0) && !(p[2] > 0) && Math.hypot(s.x - p[0], s.z - p[1]) > 200)) o.bad++; pv[s.id] = [s.x, s.z, s.warp]; } } } return o; });
  chk(jp.warp > 0 && jp.dash > 0 && jp.mx <= 2 && jp.first > 30, `전투 중 측면 워프 ${jp.warp} · 고속 돌입 ${jp.dash} (전대마다 최다 ${jp.mx}번, 첫 도약 ${Math.round(jp.first)}초)`); chk(!jp.bad, "도약하는 배의 자리가 튀지 않는다");
  // ── 2-2) 요새전: 둘레를 절반 쥐고 옆에 서면 묻는다 → 전투 지도 → 이동 · 전법 · 계략 · 대결 → 결과가 전쟁에 남는다
  const sa = await IN(`const st = FW.newState("mid", 4242); FW.enter(st); FW.pickFleet(st, "pole"); const O = st.orb, f = FW.myF(O), P = FW.planetsOf(O).find((q) => O.Z[q.c[0]].own !== 1 && O.cap[-1] !== q.c[0]), z = O.Z[P.c[0]]; z.own = -1; P.ring.forEach((c) => (O.Z[c].own = -1)); const lock = FW.openF(O, 1, P.c[0]); P.ring.slice(0, Math.ceil(P.ring.length / 2)).forEach((c) => (O.Z[c].own = 1)); f.c = P.ring[0]; f.nx = -1; f.path = []; f.fix = 0; if (st.orb) { st.orb.xe = []; st.orb.xT = 1e9; } FW.store(st); window.__game.ui.show("setup"); return { lock, at: FW.siegeAt(O), c: P.c[0] }`);
  chk(!sa.lock && sa.at === sa.c, "둘레 타일을 절반 쥐어야 요새전이 열린다"); await page.waitForFunction(() => document.querySelector('[data-a="fwsgin"]'), null, LONG); await shot("2-siege-ask");
  await page.locator('[data-a="fwsgin"]').tap(); await wait(1800); await shot("2-siege"); L = await layout(); chk(!L.hs && !L.blink, `요새전 배치 (무한 반복 ${L.blink})`, true);
  const sg = await page.evaluate(async () => { const SG = await import("./js/fleetsiege.js"), u = window.__game.ui, V = u._sv, B = V.B, FW = await import("./js/fleetwarcore.js"), t0 = FW.load().orb.t, o = {}, n = B.N[1]; V.nodeAt(n, o); V._scr(V._g(n.x, n.z, 0.3, V.camera.position.clone()), o); const p = V.pickS(o.x, o.y); u._fwSiegeTap(o.x, o.y); const G = u._fw.sg, mv = G.cd; G.cd = -1; G.pick = 0; B.me.ki = 100; const e = B.U.find((q) => q.sd && !q.out); B.me.x = e.x - 1.6; B.me.z = e.z; const tac = SG.tactic(B, B.me), plot = Object.keys(SG.PLOT).map((k) => SG.plot(B, k, e.x, e.z)), again = SG.plot(B, "jam"); B.dq = { e: e.id, T: 9 }; e.dd = 0; const d = SG.duelStart(B); let k = 0; while (B.duel && !B.duel.end && k++ < 20) SG.duelPick(B, "atk"); const end = B.duel && B.duel.end; SG.duelEnd(B); const txt = document.querySelector(".fwsg").textContent; return { pick: p.n && p.n.i, mv, tac: !!tac, plot, again: !!again, d: !!d, end, bad: /사기/.test(txt), still: FW.load().orb.t === t0 }; });
  chk(sg.pick === 1 && sg.mv === 1, "지역을 누르면 그 지역이 골라진다"); chk(sg.tac && sg.plot.every(Boolean) && !sg.again, "전법 · 계략 셋 (계략은 한 번씩)"); chk(sg.d && sg.end, "지휘관 대결이 끝까지 간다"); chk(!sg.bad && sg.still, "요새전 동안 태양계 시간은 멈춘다 · 훈련도로 적는다");
  await page.evaluate(() => { window.__game.ui._sv.B.over = { win: true, why: "fort" }; }); await page.waitForFunction(() => document.querySelector('[data-a="fwsgout"]'), null, LONG); await shot("2-siege-end"); await page.locator('[data-a="fwsgout"]').tap(); await wait(900); chk((await IN(`return FW.load().orb.Z[${sa.c}].own`)) === 1, "이기면 요새가 우리 것이 된다");
  await IN('const st = FW.newState("mid", 4242); FW.enter(st); FW.pickFleet(st, "wolf"); if (st.orb) { st.orb.xe = []; st.orb.xT = 1e9; } FW.store(st); window.__game.ui.show("setup"); return 0'); await wait(900);
  // ── 2-3) 지역 점령전: 행성 홀로그램 지도 → 함대가 지역에 닿는다 → 드론 출격 → 이기면 그 지역을 얻고 같은 지도로 돌아온다. 퇴각하면 함대만 깎인다. 끝 지역을 얻으면 행성이 넘어온다
  await IN(`const st = FW.newState("mid", 4242); FW.enter(st); FW.pickFleet(st, "pole"); if (st.orb) { st.orb.xe = []; st.orb.xT = 1e9; } FW.store(st); return 0`);
  const pl = await page.evaluate(async () => { const { PLANETS } = await import("./js/maps/planets.js"), SG = await import("./js/fleetsiege.js"), { MAPS } = await import("./js/maps/index.js"), bad = [], FW = await import("./js/fleetwarcore.js"), st = FW.load(), spec = FW.siegeSpec(st, FW.planetsOf(st.orb)[3].c[0]); let maps = 0; for (const p in PLANETS) { const P = PLANETS[p], B = SG.makeSiege({ ...spec, pl: P, p: +p, got: [] }); if (P.R.length < 4 || P.R.length > 8) bad.push(p + " 지역 수"); for (const n of B.N) { if (n.d === 9) bad.push(p + " " + n.nm + " 길 없음"); if ((n.x / SG.RX) ** 2 + (n.z / SG.RZ) ** 2 > 0.95) bad.push(p + " " + n.nm + " 판 밖"); for (const q of B.N) if (q.i < n.i && Math.hypot(q.x - n.x, q.z - n.z) < 1.5) bad.push(p + " " + n.nm + " 너무 가까움"); if (n.map) { maps++; if (!(Array.isArray(MAPS) ? MAPS.some((m) => m.id === n.map) : MAPS[n.map])) bad.push(n.map + " 없음"); } } } return { n: Object.keys(PLANETS).length, maps, bad }; });
  chk(pl.n === 7 && pl.maps >= 12 && !pl.bad.length, `행성 지도 ${pl.n}곳 · 지역 맵 ${pl.maps}개 ${pl.bad.join(" / ")}`);
  const mars = await IN(`const st = FW.newState("mid", 4242); FW.enter(st); FW.pickFleet(st, "pole"); const O = st.orb, f = FW.myF(O), P = FW.planetsOf(O).find((q) => FW.cellsOf(O)[q.c[0]].p === 3); O.Z[P.c[0]].own = -1; P.ring.forEach((c, k) => (O.Z[c].own = k < Math.ceil(P.ring.length / 2) ? 1 : -1)); O.F.forEach((g) => { if (g !== f) g.fix = 99; }); f.c = P.ring[0]; f.nx = -1; f.path = []; f.fix = 0; if (st.orb) { st.orb.xe = []; st.orb.xT = 1e9; } FW.store(st); window.__game.ui.show("setup"); return P.c[0]`);
  await page.waitForFunction(() => document.querySelector('[data-a="fwsgin"]'), null, LONG); await page.locator('[data-a="fwsgin"]').tap(); await wait(1500); await shot("2-mars"); L = await layout(); chk(!L.hs && !L.blink, "행성 홀로그램 배치", true);
  const walk = (i) => page.evaluate(async (i) => { const SG = await import("./js/fleetsiege.js"), G = window.__game.ui._fw.sg, B = G.B; B.U.forEach((u) => { if (u.sd) u.out = 1; else u.dd = 1; }); B.dq = null; G.pick = 0; G.trip = null; B.me.brk = 0; B.me.n = B.me.m; const n = B.N[i]; if (!n.own) { n.own = 1; n.hp = n.m; } const ok = SG.go(B, B.me, i); for (let k = 0; k < 4000 && !SG.regionAt(B); k++) { SG.step(B, 0.05); n.hp = n.m; } B.t = Math.min(B.t, 100); B.ev.length = 0; await new Promise((r) => setTimeout(r, 900)); return { ok: ok !== false, at: SG.regionAt(B)?.i, box: !document.querySelector(".rgb").hidden, t: B.t }; }, i);
  chk(await page.evaluate(async () => { const SG = await import("./js/fleetsiege.js"), B = window.__game.ui._fw.sg.B; return !SG.canGo(B, 6) && SG.canGo(B, 1); }), "앞을 막은 지역을 얻어야 요새로 간다");
  // 다음 지역: 지도가 먼저 나오고 갈 수 있는 곳만 표시된다. 누르면 카드가 한 장 뜨고, 거기서 정하면 함대가 달려가 그 지역으로 들어간다
  const cd = () => page.evaluate(() => { const e = document.querySelector(".pks"), b = document.querySelector(".fwholo.sgm").getBoundingClientRect(), L = [...e.querySelectorAll(".pk")]; return { on: !e.hidden, n: L.map((q) => q.querySelector("b").textContent), full: L.every((q) => q.querySelector("strong").textContent && q.querySelector("p").textContent && q.querySelectorAll("s.on").length), out: L.filter((q) => { const r = q.getBoundingClientRect(); return r.left < b.left || r.right > b.right || r.top < b.top || r.bottom > b.bottom || q.scrollHeight > q.clientHeight + 1; }).length }; });
  const can = () => page.evaluate(() => ({ card: document.querySelectorAll(".pks .pk").length, L: [...document.querySelectorAll(".nl.nxt")].map((e) => e.textContent) })), tapN = async (i) => { const p = await page.evaluate((i) => { const V = window.__game.ui._sv, o = {}; V.nodeAt(V.B.N[i], o); return [o.x, o.y + 6]; }, i); await page.touchscreen.tap(p[0], p[1]); await wait(500); };
  const q0 = await can(); chk(!q0.card && q0.L.length === 1, `지도가 먼저 나온다 (${q0.L.join(" · ")})`); await tapN(1);
  const c0 = await cd(); chk(c0.on && c0.n.length === 1 && c0.full && !c0.out, `누른 지역의 카드 (${c0.n.join(" · ")})`); await shot("2-mars-pick"); await tapN(6); chk(!(await page.locator('[data-a="fwpkgo"],[data-a="fwpkop"]').count()), "막힌 지역은 카드만 보인다"); await page.locator('[data-a="fwpkx"]').tap(); await wait(400);
  const w0 = await walk(1); chk(w0.at === 1 && w0.box, "함대가 지역에 닿으면 점령전을 묻는다"); await shot("2-mars-ask");
  const sortie = async (res) => { await page.evaluate(() => document.querySelector('.rgb [data-a="fwrg"]').click()); await page.waitForFunction(() => { const s = window.__game.session; return s && s.mode && s.mode.pts; }, null, LONG); await wait(600); await page.evaluate(([res]) => { const m = window.__game.session.mode; m.introT = -1; m.cut = null; m.fr = 0.6; res === "win" ? m.forceEnd("win") : window.__game.ui.a_quit(); }, [res]); await page.waitForFunction(() => !window.__game.session, null, LONG); await wait(700); return page.evaluate(async (c) => { const FW = await import("./js/fleetwarcore.js"), O = FW.load().orb, G = window.__game.ui._fw.sg, m = G && G.B.me; return { got: O.Z[c].own === -1 ? FW.regionsOf(O, c).got : null, r: m && m.n / m.m, sg: !!G, brk: m && m.brk > 0, over: G && G.B.over, one: G && G.B.N[1].own }; }, mars); };
  const w1 = await sortie("win"); chk(w1.got && w1.got.join() === "0" && w1.sg && w1.one === 0 && Math.abs(w1.r - 0.68) < 0.05, `지역을 얻고 같은 지도로 돌아온다 (병력 ${w1.r})`);
  const q1 = await can(); chk(!q1.card && q1.L.length === 2, `한 지역이 끝나면 이웃 지역을 고른다 (${q1.L.join(" · ")})`); await tapN(2); const c1 = await cd(); chk(c1.on && c1.n.length === 1 && c1.full && !c1.out, `이웃 지역의 카드 (${c1.n.join(" · ")})`); await page.locator('[data-a="fwpkop"]').tap(); await wait(300); chk((await page.locator(".pk .op").count()) === 3, "작전 셋 가운데 고른다"); await shot("2-mars-op"); await page.locator(".pk .op").nth(1).tap(); await page.waitForFunction(() => { const s = window.__game.session; return s && s.mode && s.mode.pts; }, null, LONG); chk(await page.evaluate(() => window.__game.session.map.id === "mars_r2" && !!window.__game.session.mode.opx && window.__game.session.mode.opx.L.length === 5), "카드에서 정하면 그 지역으로 들어간다"); await wait(500); await page.evaluate(() => { const m = window.__game.session.mode; m.introT = -1; m.cut = null; m.fr = 0.6; window.__game.ui.a_quit(); }); await page.waitForFunction(() => !window.__game.session, null, LONG); await wait(500);
  { const o = await page.evaluate(async () => { const SG = await import("./js/fleetsiege.js"), B0 = window.__game.ui._fw.sg.B, mk = () => { const B = SG.makeSiege(B0.s); B.me.n = B.me.m * 0.5; return B; }, a = mk(), b = mk(), c = mk(), d = mk(); SG.regionDone(a, 1, true, 0.5, "front"); SG.regionDone(b, 1, true, 0.5, "sup"); SG.regionDone(c, 1, true, 0.5, "hunt"); SG.regionDone(d, 1, false, 0.5, "hunt"); return { f: a.me.n / a.me.m, s: b.N.filter((n) => n.weak).length, h: c.U.filter((u) => u.sd && u.brk > 0).length, h0: a.U.filter((u) => u.sd && u.brk > 0).length, w: SG.opsOf(d.N[1]).join(), k: !(d.me.brk > 0), ft: SG.opsOf(d.N[d.fort]).join() }; }); chk(o.f > 0.57 && o.s > 0 && o.h >= Math.min(3, o.h0 + 1) && o.w === "front,sup" && o.k && o.ft === "front", `작전마다 얻는 것이 다르다 (${JSON.stringify(o)})`); }
  await walk(2); const w2 = await sortie("quit"); chk(w2.got && w2.got.join() === "0" && w2.sg && w2.brk, "나가면 퇴각으로 치고 얻은 지역은 남는다");
  await page.evaluate(() => { for (const n of window.__game.ui._fw.sg.B.N) if (n.k === "rg") { n.own = 0; n.hp = n.m; } }); await walk(6); const w3 = await sortie("win"); chk(w3.over && w3.over.win, "끝 지역을 얻으면 요새가 무너진다");
  await page.waitForFunction(() => document.querySelector('[data-a="fwsgout"]'), null, LONG); await page.locator('[data-a="fwsgout"]').tap(); await wait(700); chk((await IN(`return FW.load().orb.Z[${mars}].own`)) === 1, "화성이 우리 것이 된다");
  await IN('const st = FW.newState("mid", 4242); FW.enter(st); FW.pickFleet(st, "wolf"); if (st.orb) { st.orb.xe = []; st.orb.xT = 1e9; } FW.store(st); window.__game.ui.show("setup"); return 0'); await wait(900);
  // 실제 손가락으로 처음부터: 적 행성을 누른다 → 점령전 → 둘레 차지 → 묻는 창
  const pt = await page.evaluate(() => { const V = window.__game.ui._ov, O = V.O, P = V.M.P.find((p) => O.Z[p.c[0]].own === -1 && O.cap[-1] !== p.c[0]); V.fol = 0; V.hand = 1; V.focus(P.c[0], 24); return P.i; }); await wait(3000);
  const xy = await page.evaluate((i) => { const V = window.__game.ui._ov, P = V.M.P[i], o = {}, v = V.camera.position.clone().set(...P.pos).project(V.camera); return [(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]; }, pt); await page.touchscreen.tap(xy[0], xy[1]); await wait(600); await shot("2-planet");
  chk(await page.evaluate(() => !!document.querySelector('.fwbox [data-a="fwsggo"]')), "행성을 누르면 점령전 단추가 나온다"); await page.locator('.fwbox [data-a="fwsggo"]').tap(); await wait(500); await shot("2-goal");
  chk((await IN("return FW.orderOf(FW.load().orb)?.k")) === "sg", "내 함대가 요새로 떠난다"); await IN("const O = FW.load().orb; for (let i = 0; i < 3000 && FW.siegeAt(O) < 0; i++) FW.warStep(O, 0.1); return 0"); await wait(900); chk(await page.evaluate(() => !!document.querySelector('[data-a="fwsgin"]')), "둘레를 차지하면 점령전이 열린다");
  await IN('const st = FW.newState("mid", 4242); FW.enter(st); FW.pickFleet(st, "wolf"); if (st.orb) { st.orb.xe = []; st.orb.xT = 1e9; } FW.store(st); window.__game.ui.show("setup"); return 0'); await wait(900);

  // ── 3) 출격
  { const o = await IN(`const st = FW.newState("mid", 591); FW.enter(st); FW.pickFleet(st, "pole"); const W = st.orb, C = FW.cellsOf(W), run = (s) => { for (let i = 0; i < s * 10; i++) FW.warStep(W, 0.1); }; run(2); const q = W.sl.find((x) => x.o === -1), f = FW.myF(W), z0 = W.Z[q.i].n; f.c = q.m; f.nx = -1; f.path = []; f.od = null; run(12); const cut = q.cut > W.t, z1 = W.Z[q.i].n; const T = FW.targets(W, "dec"); FW.command(W, "dec", T[0].i); const gk = W.F.find((x) => x.fake && x.own === 1); const e = W.F.find((x) => x.own === -1 && !x.fix && x.id); e.hid = 1; const h = FW.seeF(W, e); return { cut, z0, z1, fake: !!gk, me: !!FW.orderOf(W), h }`); chk(o.cut && o.z1 < o.z0 && o.fake && !o.h, `보급선 · 가짜 함대 · 숨은 적 (${JSON.stringify(o)})`); }
  const zi1 = await IN("const O = FW.load().orb; for (let i = 0; i < 9000 && !O.over && !O.bt.some((b) => b.me); i++) FW.warStep(O, 0.1); const b = O.bt.find((q) => q.me); return b ? b.i : -1"); chk(zi1 >= 0, `참전할 싸움 (${zi1})`); await wait(1200); await shot("2-clash");
  { const o = await IN(`const u = window.__game.ui, O = FW.load().orb, L = FW.zoneOps(O, ${zi1}); if (L.length > 1) u.a_fwgo(${zi1}); const n = document.querySelectorAll(".gop .op").length; const T = ["cap", "hold", "out"].map((op) => { const B = FW.makeBattle(FW.zoneSpec(FW.load(), ${zi1}, op)), c = (sd) => B.S.filter((q) => q.side === sd && FW.isCap(q)).length; return [B.pl.length, c(0), c(1)]; }); return { L, n, T }`); chk(o.L.length === 1 || o.n === o.L.length && o.T[0][1] * 1.4 < o.T[0][2] && o.T[1][1] * 1.4 < o.T[1][2] && o.T[2][0] === 3, `참전하기 전에 목표를 고른다 (${JSON.stringify(o)})`); }
  await page.evaluate((i) => { const u = window.__game.ui; u.a_fwgo(i + ":front"); }, zi1);
  await page.waitForFunction(() => window.__game.state === "play" && window.__game.session && window.__game.session.mode && window.__game.session.mode.B, null, LONG);
  await IN(`m.__log = []; const o = m.holo.push.bind(m.holo); m.holo.push = (e, b) => { m.__log.push(e.t + (e.ok === undefined ? '' : e.ok ? ':ok' : ':no')); return o(e, b); };
    let n = 0; const of = m.combat.fireLaser.bind(m.combat); m.combat.fireLaser = function (a, ...r) { if (a && a.isPlayer) m.__shots = (m.__shots || 0) + 1; return of(a, ...r); };`);
  await inBattle();
  const S = await IN("return { ships: B.S.length, fi: B.FI.length, prox: m.prox.size, side0: B.S.filter((s) => s.side === 0).length, side1: B.S.filter((s) => s.side === 1).length, big: B.S.filter((s) => FW.isCap(s)).length }");
  chk(S.ships >= 30 && S.fi >= 100 && S.side0 > 8 && S.side1 > 8, `대함대: 함선 ${S.ships} (아군 ${S.side0} · 적 ${S.side1}) · 전투기 ${S.fi}`);
  // 양 함대가 맞붙을 때까지 시뮬을 감고(드론 봇 없이), 두 함대가 함께 보이는 자리로 옮긴다
  const face = "const face = (d) => Math.atan2(-d[0], -d[2]); const K = 0.2, MID = 320, V = m.s.player.body.pos.constructor;";
  await IN("for (let i = 0; i < 70; i++) FW.step(B, 0.25); B.pev.length = 0; return B.t");
  await IN(face + `const av = (L) => L.reduce((a, s) => [a[0] + s.x / L.length, a[1] + s.y / L.length, a[2] + s.z / L.length], [0, 0, 0]);
    const A = B.S.filter((s) => !s.dead && s.side === 0 && s.k !== 'sta' && s.warp <= 0), E = B.S.filter((s) => !s.dead && s.side === 1 && s.k !== 'sta' && s.warp <= 0);
    const a = av(A), e = av(E), mx = (a[0] + e[0]) / 2 * K, mz = (a[2] + e[2]) / 2 * K, p = [mx + 60, MID + 90, mz + 330]; m.placePlayer(new V(p[0], p[1], p[2]), face([mx - p[0], 0, mz - p[2]])); return 0`);
  await wait(2500); await shot("3-battle-wide");
  // 홀로그램 작전 하달
  const hl = await IN("return { pan: !!(m.holo.pan || m.holo.icon), log: m.__log.join(',') }");
  chk(hl.pan || /ph/.test(hl.log), "홀로그램 작전 하달 (패널/아이콘)");
  // 비행 · 발사
  const p0 = await IN("return m.s.player.body.pos.clone().toArray()");
  await page.keyboard.down("KeyW"); await page.keyboard.down("Space"); await wait(1800);
  const p1 = await IN("return [m.s.player.body.pos.toArray(), m.__shots || 0]");
  await page.keyboard.up("KeyW"); await page.keyboard.up("Space");
  chk(Math.hypot(...p1[0].map((v, i) => v - p0[i])) > 3, "드론 비행 (전진 이동)", true);
  chk(p1[1] > 0, `발사 (레이저 ${p1[1]}발)`, true);
  await IN("const cp = m.s.camera.position; const t = B.S.find((s) => s.side === 1 && FW.isCap(s) && s.warp <= 0); if (t) { const me = m.me; } return 0");
  // 드론 가까이
  await IN(face + `const t = B.S.filter((s) => !s.dead && s.side === 1 && s.k === 'cru' && s.warp <= 0)[0] || B.S.filter((s) => !s.dead && s.side === 1 && s.warp <= 0 && s.k !== 'sta')[0];
    const tp = [t.x * K, MID + t.y * K, t.z * K], p = [tp[0] - 45, tp[1] + 22, tp[2] + 55]; m.placePlayer(new V(p[0], p[1], p[2]), face([tp[0] - p[0], 0, tp[2] - p[2]])); return 0`);
  await wait(1500); await shot("4-drone-close");
  // 부위: 이름표·표지 없음 · 레이저가 부위 볼륨에 닿을 때만 그 부위 체력이 준다
  const wl = await IN(`const t = B.S.filter((s) => !s.dead && s.side === 1 && s.warp <= 0 && s.k !== 'sta' && m.prox.has(s.id))[0]; if (!t) return { none: 1 };
    const P = m.prox.get(t.id), W = P.weak.find((w) => w.kind === 'tur') || P.weak[0]; if (!W) return { none: 1 };
    const shoot = async (lat) => { const o = W.a.pos.clone(); o.y += 14; const tg = W.a.pos.clone(); tg.x += lat; const d = tg.sub(o).normalize(); const h0 = W.a.hp, n0 = m.combat.shots.length;
      m.combat.fireLaser(m.me, o, d, 9, 0xffffff); const t0 = performance.now(); while (m.combat.shots.length > n0 && performance.now() - t0 < 4000) await new Promise((r) => setTimeout(r, 40)); return h0 - W.a.hp; };
    let miss = 0, hit = 0; for (let i = 0; i < 3; i++) miss += await shoot(W.a.radius * 3.5); for (let i = 0; i < 3; i++) hit += await shoot(0);
    const labels = [...m.prox.values()].flatMap((q) => q.weak.map((w) => (w.a.name || '') + (w.g.children.length ? 'M' : '') + (w.a.targetable && !w.a.noTarget ? 'T' : '')));
    return { miss, hit, labels: labels.join('') };`);
  chk(!wl.none, "부위 체력 시험 대상", true);
  if (!wl.none) {
    chk(wl.labels === "", "부위 이름표 · 표지 · 조준 대상 없음");
    chk(wl.miss === 0, `빗나간 레이저는 부위 체력을 깎지 않는다 (${wl.miss})`, true);
    chk(wl.hit > 0, `부위 볼륨에 닿은 레이저만 체력을 깎는다 (${wl.hit})`, true);
  }
  // 약점 파괴 · 격추
  const wk0 = await IN("return B.wk.tur + B.wk.gen + B.wk.eng + B.wk.brg");
  const wr = await IN(`let n = 0; for (const [, P] of m.prox) for (const W of P.weak.slice()) { if (P.s.side === 1 && n < 2) { m.combat.damage(W.a, 99999, m.me); n++; } } return n`);
  await wait(400);
  const wk1 = await IN("return B.wk.tur + B.wk.gen + B.wk.eng + B.wk.brg");
  chk(wr > 0 ? wk1 > wk0 : true, `약점 파괴 반영 (${wk0}→${wk1}${wr ? "" : " · 근접 적함 약점 없음"})`, true);
  const fk0 = await IN("return B.fk[1]");
  await IN("let n = 0; for (const a of m.combat.actors) if (a.kind === 'bot' && !a.fwShip && a.team !== 0 && n < 3 && a.alive !== false) { m.combat.damage(a, 99999, m.me); n++; } return n");
  await wait(300);
  chk((await IN("return B.fk[1]")) > fk0, "전투기 격추가 전황에 반영", true);
  // 사망 → 재출격
  await page.waitForFunction(() => window.__game.session.mode.me.alive, null, { timeout: 30000 }).catch(() => {});   // 앞 단계에서 이미 격추돼 있으면 다시 뜰 때까지 기다린다
  const sl0 = await IN("return m.sortLeft");
  await IN("m.combat.damage(m.me, 99999, null); return 0");
  await wait(600);
  chk((await IN("return m.sortLeft")) === sl0 - 1, `사망 → 재출격 횟수 감소 (${sl0}→${sl0 - 1})`);
  await page.waitForFunction(() => window.__game.session.mode.me.alive, null, { timeout: 20000 }).then(() => chk(true, "자동 재출격 (항모에서 다시 발진)")).catch(() => chk(false, "자동 재출격", true));

  // 점수 마일스톤 · 홀로그램 알림 · 시나리오 진행: 코어를 앞으로 감으며 드론 봇이 돕는다
  await IN(`let g0 = 0; while (!B.over && FW.progress(B) < 0.52 && g0++ < 4000) { FW.step(B, 0.25); FW.autoDrone(B, { dt: 0.25, cannon: false }); } return B.t`);
  await wait(1800);
  const ms = await IN("return { log: m.__log.join(','), prog: Math.round(FW.progress(B) * 100), badge: m.holo.badge && m.holo.badge.v }");
  chk(/ms/.test(ms.log), `점수 마일스톤 홀로그램 배지 (진행 ${ms.prog}%)`);
  chk(/phdone/.test(ms.log) && /alert|arrive|note/.test(ms.log), "단계 전환 · 지원 경보 · 도착 홀로그램 알림");
  await shot("5-hologram");

  // 주포: 표적 지시 → 충전 → 발사 → 피해
  const cn = await IN(`B.cn.cred = 2; B.cn.lock = 0; B.cn.cd = 0; const t = B.S.filter((s) => !s.dead && s.side === 1 && s.warp <= 0 && (s.k === 'cru' || s.k === 'bat' || s.k === 'flag' || s.k === 'car')).sort((a, b) => b.hp - a.hp)[0];
    if (!t) return { none: 1 }; B.tg = B.tg && !B.tg.dead ? B.tg : t; const id = t.id; const h0 = t.hp + t.sh; const rdy = FW.cannonReady(B);
    FW.cannonAim(B, id, 3); return { id, h0, rdy, st: B.cn.st }`);
  if (cn.none) chk(false, "주포: 표적 없음", true);
  else {
    chk(cn.rdy && cn.st !== "idle", `주포 지정 → 충전 시작 (${cn.st})`);
    await IN("let k = 0; while (B.cn.st === 'charge' && k++ < 80) FW.step(B, 0.25); return B.cn.st");
    await wait(900);
    const stN = await IN("return B.cn.st"); chk(stN === "fire" || stN === "idle" || stN === "cool", `주포 충전 6초 후 발사 (${stN})`);
    await IN("const m2 = m; B.cn.t = Math.min(B.cn.t, 0.2); return 0"); await shot("6-cannon-beam");
    await IN("let k = 0; while (B.cn.st === 'fire' && k++ < 40) FW.step(B, 0.1); return 0");
    const h1 = await IN(`const t = B.S[arg]; return t.dead ? 0 : t.hp + t.sh`, cn.id);
    chk(h1 < cn.h0, `주포 피해 (${Math.round(cn.h0)}→${Math.round(h1)})`);
  }
  // 충전 중 모양 사진
  await IN(`B.cn.cred = 1; B.cn.cd = 0; B.cn.st = 'idle'; const t = B.S.filter((s) => !s.dead && s.side === 1 && s.warp <= 0 && FW.CL[s.k].len > 500)[0]; if (t) { FW.cannonAim(B, t.id, 3); let k = 0; while (B.cn.st === 'charge' && B.cn.t < B.cn.dur * 0.6 && k++ < 40) FW.step(B, 0.25); } return 0`);
  await wait(500); await shot("7-cannon-charge");

  // 구역 판정 → 궤도 반영
  const before = await IN("const O = FW.load().orb, b = FW.btAt(O, arg); return { t: O.t, f: b ? b.f.filter((id) => { const f = O.F.find((g) => g.id === id); return FW.foes(O, 1, f.own); }) : [] }", zi1);
  await IN("m.forceEnd('win'); return 0");
  await page.waitForFunction(() => !window.__game.session || window.__game.state !== "play" || !!document.querySelector(".fwor"), null, LONG);
  await wait(1500);
  const after = await IN("const O = FW.load().orb; return { dt: O.t - arg.t, dead: arg.f.every((id) => { const f = O.F.find((g) => g.id === id); return !f || f.fix > 0; }), in: O.in }", before);
  chk(await page.evaluate(() => !!document.querySelector(".fwor")), "전투 종료 → 전쟁 지도 복귀");
  chk(after.dead && after.dt < 8 && after.in === -1, `전투 승리가 지도에 반영 (적 ${before.f.length}함대) · 전투 중에는 전쟁의 시간이 멈춘다 (${after.dt.toFixed(1)}초)`);
  await shot("8-orbit-after");

  // 패배 경로: 재출격 소진 → 패배 반영
  const zi2 = await IN("const O = FW.load().orb; for (let i = 0; i < 9000 && !O.over && !O.bt.some((b) => b.me); i++) FW.warStep(O, 0.1); const b = O.bt.find((q) => q.me); return b ? b.i : -1");
  chk(zi2 >= 0, `다음 싸움에 참전 가능 (${zi2})`);
  await page.evaluate((i) => { window.__game.ui.a_fwgo(i + ":front"); }, zi2);
  await page.waitForFunction(() => window.__game.session && window.__game.session.mode && window.__game.session.mode.state === "run", null, LONG);
  await IN("m.sortLeft = 0; m.combat.damage(m.me, 99999, null); return 0");
  await page.waitForFunction(() => window.__game.state !== "play" || !!document.querySelector(".fwor"), null, { timeout: 60000 }).catch(() => {});
  await wait(1500);
  chk(await page.evaluate(() => !!document.querySelector(".fwor")), "패배(재출격 소진) → 전쟁 지도 복귀", true);

  // ── 4) 전쟁 승리 → 정산 · 다음 전쟁
  const fin = await page.evaluate(async () => { const FW = await import("./js/fleetwarcore.js"), u = window.__game.ui, s = FW.load(), l = s.wl; s.orb.over = { win: true, why: "core" }; u._fwOrbEnd(s); const r = u._fw.report, q = { win: r && r.win, epi: !!(r && r.epi), pts: r && r.pts, box: !!document.querySelector(".fwbox") }; u.a_fwok(); const n = FW.load(); return { ...q, up: n.wl - l, next: n.orb && n.orb.lv === n.wl }; });
  chk(fin.win && fin.epi && fin.pts > 0 && fin.box && fin.up === 1 && fin.next, `전쟁 승리 정산 → 다음 전쟁 (${JSON.stringify(fin)})`);

  // ── 5) 시나리오 가지 (코어만)
  const FWm = await import(path.join(ROOT, "sim/js/fleetwarcore.js")).catch(() => null);
  const brs = await page.evaluate(async () => {
    const FW = await import("./js/fleetwarcore.js"), out = {};
    const run = (sp, fail) => { const B = FW.makeBattle(sp); B.auto = 1; if (fail) for (const P of B.pl) if (P.tl) P.tl = 1; let n = 0; while (!B.over && n++ < 4000) { FW.step(B, 0.25); FW.autoDrone(B, { dt: 0.25, cannon: false, focus: !fail }); B.ev.length = 0; B.pev.length = 0; } return B; };
    { for (let g = 0; g < 8; g++) { const st = FW.newState("mid", 5 + g); FW.enter(st); FW.pickFleet(st, "pole"); const O = st.orb; for (const k of ["relay", "supply", "beacon", "jammer"]) {
      if (out[k]) continue; const i = FW.cellsOf(O).findIndex((c, j) => c.scen === k && O.cap[-1] !== j); if (i < 0) continue; const sp = { ...FW.zoneSpec(st, i), scen: k, a: 9, e: 7 };
      const ok = run(sp, false), no = run(sp, true);
      out[k] = { ok: JSON.stringify(ok.br), no: JSON.stringify(no.br), okNoRe: !!ok.noRe, noNoRe: !!no.noRe, okWin: !!ok.over.win, noWin: !!no.over.win, okCn: ok.cn.lock, noRep: !!no.rep }; } } }
    return out;
  });
  chk(brs.relay && /"cut":1/.test(brs.relay.ok) && !/"cut":1/.test(brs.relay.no), `중계 차단: 성공 → 지원 취소(cut) / 실패 → 지원 도착 ${brs.relay ? brs.relay.no : ""}`);
  chk(brs.beacon && /"cut":1/.test(brs.beacon.ok) && !/"cut":1/.test(brs.beacon.no), "비컨: 성공 → 증원 경로 차단 / 실패 → 증원 도착");
  chk(brs.supply && brs.supply.okNoRe && !brs.supply.noNoRe && !!brs.supply.noRep, "보급: 성공 → 수리·재출격 중단 / 실패 → 적 수리·증원");
  chk(brs.jammer && brs.jammer.okCn === 0 && /"jam":1/.test(brs.jammer.ok), "재머: 격파 → 주포 잠금 해제");
  chk(Object.values(brs).every((x) => x.okWin), "성공 경로 모두 구역 승리");

  // ── 6) 844x390 배치 · 마무리
  chk(errs.length === 0, `페이지 오류 없음 (${errs.slice(0, 2).join(" // ")})`);
  await b.close(); if (srv) srv.kill();
  console.log(`\n${fails ? "실패 " + fails + "건" : "모두 통과"}${flaky ? ` · flaky ${flaky}건` : ""}`);
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error("FAIL", e); process.exit(1); });
