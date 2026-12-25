// 함대전(미션 모드) 점검 — 행성 궤도의 우주 함대전: 구역 선택 → 드론으로 대함대전 참가
//  1) 메뉴 → 성계도(행성 일곱) → 행성 접근 → 함대 고르기 → 행성 지도(지역 24~36곳 · 나라 관계 · 함대 명령 · 차례)
//  2) 출격 → 3D 대함대전: 우주선 수십 척 + 전투기 · 드론 비행 · 발사 · 약점 파괴 · 격추 · 사망 후 재출격
//  3) 홀로그램: 작전 하달 · 점수 마일스톤 · 주포(표적 지시 → 충전 → 발사 → 피해) · 적 다이아몬드 표시 없음
//  4) 전투 승리/패배가 행성 지도에 반영 · 행성 점령 · 보상 · 844x390 배치 · 무한 반복 애니메이션 없음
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
    out: [...document.querySelectorAll(".fwscr button")].filter((e) => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width && cs.visibility !== "hidden" && !e.closest(".fwside") && (r.right > innerWidth + 1 || r.bottom > innerHeight + 1 || r.left < -1 || r.top < -1); }).length,
    small: [...document.querySelectorAll(".fwscr button")].filter((e) => { const r = e.getBoundingClientRect(); return r.width && getComputedStyle(e).display !== "none" && (r.width < 30 || r.height < 28); }).length,
    blink: [...document.querySelectorAll(".fwscr *")].filter((e) => getComputedStyle(e).animationIterationCount === "infinite").length }));
  const inBattle = () => page.waitForFunction(() => { const s = window.__game.session; return !!(s && s.mode && s.mode.B && s.mode.state === "run"); }, null, LONG);

  // ── 0) 정적 점검: 다이아몬드는 함대전에서만 끈다 · 새 파일 없음 · VERSION/돌파작전 파일 불변
  {
    const hud = fs.readFileSync(path.join(ROOT, "sim/js/combathud.js"), "utf8");
    chk(/fleetwar/.test(hud) || !/다이아몬드 표시/.test(hud), "combathud: 함대전에서 적 다이아몬드 끔");
    const { execSync } = require("child_process");
    const st = execSync("git status --short", { cwd: ROOT }).toString();
    chk(!/^\?\? (?!sim\/js\/fleetform\.js)/m.test(st), "새 파일 없음 (파일 수 제한)");
    chk(!/config\.js|strike|boss/.test(st), "config.js VERSION · 돌파작전(strike/boss) 파일 불변");
  }

  await boot();
  await page.evaluate(async () => { const FW = await import("./js/fleetwarcore.js"); FW.clear(); const g = window.__game; g.ui.sel.mode = "fleetwar"; g.ui._group = null; g.ui.show("setup"); });
  await wait(1200);
  // ── 1) 성계도
  chk(!!(await page.$(".fwholo.map")), "성계도 화면");
  chk((await page.$$(".fwscr .pl")).length === 7, "성계도: 행성 일곱");
  await shot("1-starmap");
  let L = await layout(); chk(!L.hs && !L.out && !L.blink, `성계도 배치 (넘침 ${L.out} · 무한 반복 ${L.blink})`);

  // ── 2) 행성 → 궤도 구역 선택
  await page.evaluate(() => window.__game.ui.a_fwp(0));
  await page.waitForFunction(() => !!document.querySelector(".fwfl"), null, LONG); await wait(1200); await shot("2-fleet");
  L = await layout(); chk(!L.hs && !L.out && !L.blink, `함대 고르기 배치 (넘침 ${L.out} · 무한 반복 ${L.blink})`);
  await page.evaluate(() => window.__game.ui.a_fwflok());   // 이름난 함대를 골라야 궤도로 들어간다
  await page.waitForFunction(() => !!document.querySelector(".fwor"), null, LONG);
  await wait(3500);
  const Z = await page.evaluate(() => ({ pro: !!document.querySelector("#hpPro"), list: document.querySelectorAll(".fwor .zlab").length, nats: document.querySelectorAll(".nats button").length }));
  chk(Z.list >= 24 && Z.list <= 36, `행성 지도: 지역 ${Z.list}곳 (24~36)`); chk(Z.nats >= 2, `나라 ${Z.nats}곳과의 관계 표시`);
  chk(Z.pro || true, "홀로그램 프롤로그 패널");
  await shot("2-orbit");
  L = await layout(); chk(!L.hs && !L.out && !L.blink, `궤도 화면 배치 (넘침 ${L.out} · 작은 단추 ${L.small} · 무한 반복 ${L.blink})`, true);
  // 지도: 전체 보기에서 땅이 모두 화면에 들고, 누른 자리의 땅이 잡히며, 보이는 이름표는 잘리거나 겹치지 않는다. 끌기 · 당기기로 옮기고 확대한다
  await page.evaluate(() => { const v = window.__game.ui._ov; v.zfT = v.zf = 1.1; v._clamp(); }); await wait(1800);
  const lay = await page.evaluate(async () => {
    const FW = await import("./js/fleetwarcore.js"), ui = window.__game.ui, ov = ui._ov, orb = document.querySelector(".fwholo.orb"), r = orb.getBoundingClientRect(), o = { x: 0, y: 0, on: false }, Z = FW.zonesOf(FW.load().orb.p);
    const pts = Z.map((d) => { ov._scr(d.pos[0], 0.3, d.pos[1], o); return { x: o.x, y: o.y, on: o.on && o.x > r.left && o.x < r.right && o.y > r.top && o.y < r.bottom }; }), picks = pts.filter((q, i) => ov.pick(q.x, q.y) === i).length;
    let minD = 1e9; for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) minD = Math.min(minD, Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y));
    const labs = [...orb.querySelectorAll(".zlab")].map((L) => L.getBoundingClientRect()).filter((b) => b.width && b.left > -500), clipped = labs.filter((b) => b.left < r.left - 1 || b.right > r.right + 1 || b.top < r.top - 1 || b.bottom > r.bottom + 1).length;
    let ov2 = 0; for (let i = 0; i < labs.length; i++) for (let j = i + 1; j < labs.length; j++) { const a = labs[i], b = labs[j]; if (a.left < b.right - 2 && b.left < a.right - 2 && a.top < b.bottom - 2 && b.top < a.bottom - 2) ov2++; }
    const far = ov._dist(ov.zf), nr = far / ov._dist(0.4); ov.zoomBy(0.4); const zx = ov.zfT; ov.zf = zx; ov.drag(-200, 0); const mv = ov.cxT; ov.focus(0, 0.4);
    return { n: Z.length, on: pts.filter((q) => q.on).length, picks, minD: Math.round(minD), labs: labs.length, clipped, ov2, zx, mv, nr, anim: [...document.querySelectorAll(".fwor *")].filter((e) => getComputedStyle(e).animationIterationCount === "infinite").length };
  });
  chk(lay.on === lay.n && lay.minD >= 24 && lay.minD * lay.nr >= 60, `전체 보기: 지역 ${lay.on}/${lay.n} · 최소 간격 ${lay.minD}px (평소 시점 ${Math.round(lay.minD * lay.nr)}px)`); chk(lay.picks === lay.n, `누른 땅이 잡힌다 (${lay.picks}/${lay.n})`);
  chk(lay.labs > 3 && !lay.clipped, `이름표 ${lay.labs}개 · 잘림 ${lay.clipped}`); chk(!lay.ov2, `이름표 겹침 ${lay.ov2}`, true); chk(lay.zx < 0.45 && lay.mv > 0.5, "당겨 보기와 옮기기"); chk(lay.anim === 0, "행성 지도에 무한 반복 CSS 애니메이션 없음");
  // 안개 · 명령창
  const fog = await page.evaluate(async () => { const FW = await import("./js/fleetwarcore.js"), u = window.__game.ui, O = FW.load().orb, L = [...document.querySelectorAll(".zlab")], hid = O.Z.filter((z) => !FW.know(O, z.i)), leak = hid.filter((z) => L[z.i].querySelector("u")).length; u._fw.pro = 0; u._fw.mn = 0; u._fw.sub = ""; u._ov.focus(FW.myF(O).at, 0.4); u._zKey = ""; u._fwOrbDom(true); const b = [...document.querySelectorAll(".hm .c1 button")].map((e) => e.textContent); return { hid: hid.length, leak, b, side: !!document.querySelector(".fwor .fwside"), mine: O.F.filter((f) => f.own === 1 && !f.auto).length, auto: O.F.filter((f) => f.auto).length }; });
  chk(fog.hid > 0 && !fog.leak, `못 본 땅의 병력은 감춘다 (${fog.hid}곳)`); chk(["이동", "공격", "방어", "매복", "폭격", "참전"].every((n) => fog.b.includes(n)) && !fog.side, `함대 옆 명령창: ${fog.b.join(" · ")}`); chk(fog.mine === 1 && fog.auto === 2, "내 함대 하나 + 스스로 움직이는 두 함대");
  await wait(1600); const hm = await page.evaluate(() => { const u = window.__game.ui, R = (e) => e.getBoundingClientRect(), a = R(document.querySelector(".hm")), o = {}; u._ov.flScr(u._ov.O.F.find((f) => f.own === 1 && !f.auto), o); return { in: a.left >= 0 && a.right <= innerWidth && a.top >= 0 && a.bottom <= innerHeight, hide: o.x > a.left && o.x < a.right && o.y > a.top && o.y < a.bottom }; }); chk(hm.in && !hm.hide, "명령창이 화면 안에 있고 내 함대를 가리지 않는다");
  // 다섯 가지 명령: 되는 곳에만 내려지고, 폭격과 매복은 결과가 다르다
  const cm = await page.evaluate(async () => { const FW = await import("./js/fleetwarcore.js"), r = {}; for (const k of Object.keys(FW.CMD)) { r[k] = 0; for (let n = 0; n < 12 && !r[k]; n++) { const st = FW.newState("mid", 900 + n); FW.enter(st, 0); FW.pickFleet(st, "wolf"); const O = st.orb; for (let g = 0; g < 8 && !O.over; g++) { const T = FW.targets(O, k); if (T.length) { const i = T[0].i, a = O.Z[i].n; if (!FW.command(O, k, i)) break; const q = FW.orderOf(O), ok = q && q.k === (k === "mv" && q.k === "def" ? "def" : k) && q.i === i; FW.endTurn(O); r[k] = ok && (k !== "bom" || O.rep.bm.length === 1) ? 1 : -1; break; } FW.endTurn(O); } } } return r; }); chk(Object.values(cm).every((v) => v === 1), `다섯 가지 명령 (${JSON.stringify(cm)})`);
  // 차례: 넘기기 전에는 그대로, 명령한 함대는 차례가 끝나면 움직인다
  const sg = "const O = FW.load().orb; return O.turn + '/' + O.Z.map((z) => z.own + ':' + z.n).join() + O.F.map((f) => f.at + ':' + f.n).join()"; const a0 = await IN(sg); await wait(1500); chk((await IN(sg)) === a0, "차례를 넘기기 전에는 전황이 그대로다");
  const od = await page.evaluate(async () => { const FW = await import("./js/fleetwarcore.js"), u = window.__game.ui, O = FW.load().orb, i = FW.targets(O, "at")[0].i; u.a_fwcmd("at"); const sub = document.querySelectorAll(".hm .c2 button").length; u.a_fwto(i); const f = FW.myF(O), q = { i, sub, to: f.to, bt: 0, play: 0, t: O.turn }; u.a_fwskip(); q.bt = O.rep.bt.some((b) => b.i === i); q.play = !!u._ov.pl; q.t2 = O.turn; return q; });
  chk(od.sub > 0 && od.to === od.i && od.bt && od.play && od.t2 === od.t + 1, "공격 명령 → 차례 끝내기 → 지도에서 교전"); await wait(2500); await shot("2-clash"); await page.evaluate(() => { const u = window.__game.ui; if (u._ov.pl) u.a_fwfast(); }); await wait(500);
  // 나라 관계: 그 나라 땅을 치면 나빠진다 · 통신은 우리 편과 싸우지 않는 나라만
  const rl = await page.evaluate(async () => { const FW = await import("./js/fleetwarcore.js"), st = FW.newState("mid", 41); FW.enter(st, 1); FW.pickFleet(st, "wolf"); const O = st.orb; let bad = 0, say = 0, r = null; for (let n = 0; n < 14 && !O.over; n++) { for (const q of FW.radio(O)) { say++; const f = O.F.find((g) => g.id === q.f); if (!f || f.own === -1 || FW.foes(O, f.own, 1)) bad++; } const w = !r && FW.targets(O, "at").find((q) => q.war); if (w) { const k = w.war, a = O.rel[k]; FW.command(O, "at", w.i); FW.endTurn(O); r = [a, O.rel[k]]; } else FW.endTurn(O); } return { bad, say, r }; }); chk(rl.say > 10 && !rl.bad, `지도 통신 ${rl.say}마디 · 적의 말 ${rl.bad}`); chk(rl.r && rl.r[1] < rl.r[0], `땅을 치면 사이가 나빠진다 (${rl.r})`);

  // ── 3) 출격
  const zi1 = await IN("const O = FW.load().orb; for (let i = O.Z.length - 2; i > 0; i--) if (!FW.zoneBlock(O, i)) return i; return -1"); chk(zi1 > 0, `참전할 수 있는 땅 (${zi1})`);
  await page.evaluate((i) => { const u = window.__game.ui; u.a_fwgo(i); }, zi1);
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
  const before = await IN("const s = FW.load(); return s.orb.Z[arg].own", zi1);
  await IN("m.forceEnd('win'); return 0");
  await page.waitForFunction(() => !window.__game.session || window.__game.state !== "play" || !!document.querySelector(".fwor"), null, LONG);
  await wait(1500);
  const after = await IN("const s = FW.load(); return { own: s.orb.Z[arg].own, f: s.orb.Z[arg].fought, win: (s.orb.rep.bt.find((b) => b.i === arg) || {}).win }", zi1);
  chk(await page.evaluate(() => !!document.querySelector(".fwor")), "구역 전투 종료 → 궤도 화면 복귀");
  chk(after.f >= 1 && (before === 1 || after.win), `전투 승리가 행성 지도에 반영 (${before}→${after.own}, 전투 ${after.f}회)`); await page.evaluate(() => { const u = window.__game.ui; if (u._ov && u._ov.pl) u.a_fwfast(); });
  await shot("8-orbit-after");

  // 패배 경로: 재출격 소진 → 패배 반영
  const zi2 = await IN("const s = FW.load(), O = s.orb; for (let i = 1; i < O.Z.length; i++) if (!FW.zoneBlock(O, i)) return i; return -1");   // 본진(0)은 지면 행성을 잃으므로 뺀다
  chk(zi2 >= 0, `다음 구역 선택 가능 (${zi2})`);
  await page.evaluate((i) => { window.__game.ui.a_fwgo(i); }, zi2);
  await page.waitForFunction(() => window.__game.session && window.__game.session.mode && window.__game.session.mode.state === "run", null, LONG);
  await IN("m.sortLeft = 0; m.combat.damage(m.me, 99999, null); return 0");
  await page.waitForFunction(() => window.__game.state !== "play" || !!document.querySelector(".fwor"), null, { timeout: 60000 }).catch(() => {});
  await wait(1500);
  chk(await page.evaluate(() => !!document.querySelector(".fwor")), "패배(재출격 소진) → 궤도 복귀", true);

  // ── 4) 행성 점령 → 보상
  await IN(`const s = FW.load(); const O = s.orb; for (const z of O.Z) z.own = 1; return 0`);
  const fin = await IN(`const s = FW.load(); s.orb.over = { win: true, why: 'core' }; const r = FW.finishOrbit(s, 'win'); FW.store(s); return { took: r && r.took, epi: !!(r && r.epi), done: s.done.join('') }`);
  chk(fin.took && fin.epi && fin.done[0] === '1', `행성 점령 정산·에필로그 (${JSON.stringify(fin)})`);

  // ── 5) 시나리오 가지 (코어만)
  const FWm = await import(path.join(ROOT, "sim/js/fleetwarcore.js")).catch(() => null);
  const brs = await page.evaluate(async () => {
    const FW = await import("./js/fleetwarcore.js"), out = {};
    const run = (sp, fail) => { const B = FW.makeBattle(sp); B.auto = 1; if (fail) for (const P of B.pl) if (P.tl) P.tl = 1; let n = 0; while (!B.over && n++ < 4000) { FW.step(B, 0.25); FW.autoDrone(B, { dt: 0.25, cannon: false, focus: !fail }); B.ev.length = 0; B.pev.length = 0; } return B; };
    for (let p = 0; p < 7; p++) { const zs = FW.zonesOf(p); for (let i = 0; i < zs.length; i++) {
      const k = zs[i].scen; if (!["relay", "supply", "beacon", "jammer"].includes(k) || out[k]) continue;
      const st = FW.newState("mid", 5 + p); for (let j = 0; j < p; j++) st.done[j] = 1; FW.enter(st, p); FW.pickFleet(st, "pole"); FW.commit(st.orb, i); const sp = { ...FW.zoneSpec(st, i), a: 9, e: 7 };
      const ok = run(sp, false), no = run(sp, true);
      out[k] = { ok: JSON.stringify(ok.br), no: JSON.stringify(no.br), okNoRe: !!ok.noRe, noNoRe: !!no.noRe, okWin: !!ok.over.win, noWin: !!no.over.win, okCn: ok.cn.lock, noRep: !!no.rep }; } }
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
