// 함대전(미션 모드) 점검 — 행성마다 세로로 긴 3D 육각 지형에서 벌이는 턴제 함대전
//  1) 메뉴: 메인 → 미션 → 함대전 → 성계도(열린 행성 둘) · 예전 저장은 버린다
//  2) 행성 누르기 → 접근 연출 → 3D 맵(28 × 90칸 · 고도) 배치 화면: 내 함선을 눌러 시작 구역 안에서 옮긴다 · 적은 안개 속
//  3) 편대 강화 · 카드 · 저장 후 새로 고침 → 이어 하기(배치 그대로)
//  4) 전투(턴제): 명령 단계(멈춤 · 고르기 · 이동 · 공격 · 카드) → 실행(한 턴이 흐른다) → 다음 명령 단계 … 안개 · 2배속 · 고지 사거리 · 능선 시야 가림
//     드론 편대(전력이 줄면 수가 준다) · 포화 · 적 전술 · 깜빡이는 요소 없음 · 전투 중 새로 고침 → 그 턴부터 이어 하기
//  5) 시점: 끌어 옮기기 · 두 손가락 돌리기·확대 · 오른쪽 끌기 · 휠 · 처음 시점 단추 · 작은 지도
//  6) 적 주 전함 격침 → 점령 · 내 주 전함 격침 → 패배 · 턴 한도 판정 · 건너뛰기 · 지휘력 0 → 전쟁 끝 · 태양계 정복 보상(한 번)
//  7) 규칙 표본 · 보통/낮음/높음 품질 그리기 호출·삼각형 · 가로 넘침·작은 터치 대상 없음 · 844x390 스크린샷 → tools/dev/shots/fleetwar-*.png
//  사용: node tools/dev/fleetwar-check.cjs [pc]   (pc = 키보드·마우스 부분만 · PORT 환경 변수, 기본 8772. 서버가 없으면 sim/ 에서 띄우고 끝나면 내린다)
const { chromium } = require("playwright");
const path = require("path");
const http = require("http");
const { spawn } = require("child_process");
const PORT = process.env.PORT || 8772;
const SHOTS = path.join(__dirname, "shots");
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
  const boot = async () => {
    await page.goto(`http://localhost:${PORT}/index.html`);
    await page.waitForFunction(() => !!window.__game, null, { timeout: 120000 });
    await page.evaluate(() => { const g = window.__game; if (g.ui.tut) g.ui.tut.skipAll(); g.autoQ = false; g.ui.show("main"); });
  };
  const shot = (name) => page.screenshot({ path: path.join(SHOTS, `fleetwar-${name}.png`) });
  const tap = async (sel) => { await page.tap(sel, { force: true }); await page.waitForTimeout(80); };
  const st = () => page.evaluate(() => { const u = window.__game.ui, r = JSON.parse(localStorage.getItem(Object.keys(localStorage).find((k) => { try { return JSON.parse(localStorage.getItem(k)).records; } catch (_) { return false; } })) || "{}").records || {};
    return { screen: u.screen, mode: u.sel.mode, ml: !!document.querySelector(".hcards.wide.mlist"), fw: !!document.querySelector(".fwscr"), map: !!document.querySelector(".fwholo.map"), bd: !!document.querySelector(".fwholo.bd"), ov: (document.querySelector(".fwov h3") || {}).textContent || "", msg: (document.querySelector(".fwmsg") || {}).textContent || "", save: r.fleetwar || null, ui: u._fw ? { sel: [...u._fw.sel], appr: u._fw.appr, battle: !!u._fw.B, arm: u._fw.arm, speed: u._fw.speed, paused: u._fw.paused } : null }; });
  const layout = () => page.evaluate(() => ({ hs: document.documentElement.scrollWidth > innerWidth, small: [...document.querySelectorAll(".fwscr button")].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.width < 40 || r.height < 40); }).map((e) => (e.textContent.trim() || e.getAttribute("aria-label")) + " " + (e.getBoundingClientRect().width | 0) + "x" + (e.getBoundingClientRect().height | 0)),
    out: [...document.querySelectorAll(".fwscr button")].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.right > innerWidth + 1 || r.bottom > innerHeight + 1 || r.left < -1 || r.top < -1); }).length,
    blink: [...document.querySelectorAll(".fwscr *")].filter((e) => getComputedStyle(e).animationIterationCount === "infinite").length }));
  // 저장된 전쟁을 고쳐 쓴다
  const edit = (src) => page.evaluate((src) => { const g = window.__game; return import("./js/fleetwarcore.js").then((FW) => { const s = FW.load(); new Function("s", "FW", src)(s, FW); FW.store(s); g.ui.show("setup"); }); }, src);
  const pts = () => page.evaluate(() => import("./js/garage.js").then((GP) => GP.points()));
  const planetXY = (i) => page.evaluate((i) => { const o = window.__game.ui._holo.screen(i); return [o.x, o.y]; }, i);
  const tapPlanet = async (i) => { await page.waitForTimeout(150); const [x, y] = await planetXY(i); await page.touchscreen.tap(x, y); await page.waitForTimeout(120); };
  const mapReady = async () => { await page.waitForFunction(() => !!document.querySelector(".fwholo.bd") && window.__game.ui._map && window.__game.ui._map.intro === 0, null, { timeout: 120000 }); await page.waitForTimeout(600); };
  // 월드 좌표(x, z)를 화면 가운데로 옮겨 놓고 누른다
  const tapWorld = async (x, z, h = 0) => { await page.evaluate(([x, z]) => window.__game.ui._map.focus(x, z, true), [x, z]); await page.waitForTimeout(350); const o = await page.evaluate(([x, z, h]) => { const m = window.__game.ui._map; return m.toScreen(x, z, m.hAt(x, z) + h); }, [x, z, h]); await page.touchscreen.tap(o.x, o.y); await page.waitForTimeout(150); };
  const tapTile = (i) => page.evaluate((i) => import("./js/fleetwarcore.js").then((FW) => [FW.tileX(i), FW.tileZ(i)]), i).then(([x, z]) => tapWorld(x, z));
  // 전투를 빠르게 돌린다 (화면 프레임과 별개로 규칙만 n초 진행). auto = 내 쪽도 규칙대로
  const run = (sec, auto = false) => page.evaluate(([sec, auto]) => import("./js/fleetwarcore.js").then((FW) => { const B = window.__game.ui._fw.B; B.auto = auto; for (let i = 0; i < sec * 10 && !B.over; i++) { if (B.phase === "cmd") FW.execute(B); FW.step(B, 0.1); } while (B.phase === "run" && !B.over) FW.step(B, 0.1); B.auto = false; window.__game.ui._fw.ph = B.phase; return B.t; }), [sec, auto]);
  const bat = () => page.evaluate(() => { const u = window.__game.ui._fw, B = u.B || u.P; if (!B) return null; const U = B.units, n = (f) => U.filter(f).length, v = [0, 0, 0]; for (const x of B.vis) v[x]++;
    return { t: B.t, turn: B.turn, turns: B.turns, phase: B.phase, tt: B.tt, sq: U.filter((x) => x.k === "fl" && x.side === 0).map((x) => x.sq), over: B.over, n: U.length, energy: B.energy, hand: B.hand.slice(), used: B.used, ships: [n((x) => x.side === 0 && x.alive), n((x) => x.side === 1 && x.alive)], seen: n((x) => x.side === 1 && x.seen), vis: v, buf: Object.keys(B.buf[0]), tac: B.tac.map((t) => t.done), pend: B.pend.length, pings: B.pings.length, cards: B.hand.map((i) => (i < 0 ? "" : B.deck[i].k)),
      mine: U.filter((x) => x.side === 0).map((x) => ({ id: x.id, k: x.k, x: x.x, z: x.z, ti: x.ti, path: x.path.length, dest: x.dest, atk: x.atk, hp: x.hp / x.max, alive: x.alive })), foe: U.filter((x) => x.side === 1).map((x) => ({ id: x.id, k: x.k, x: x.x, z: x.z, seen: x.seen, hp: x.hp / x.max })), start: B.M.start }; });
  // 승패를 정해 놓고 끝낸다: 지는 쪽 주 전함을 1 로 깎고(호위는 멀리 치운다) 이기는 쪽 주 전함을 곁에 세운다
  const force = async (win) => { for (let i = 0; i < 8; i++) { await page.evaluate((win) => { const B = window.__game.ui._fw.B; if (!B || B.over) return; const w = B.bb[win ? 0 : 1], l = B.bb[win ? 1 : 0]; l.hp = 1; l.shield = 0; l.stun = 9; for (const x of B.units) if (x.side === l.side && x !== l) { x.x = l.x < 24 ? 46 : 1; x.z = l.z < 60 ? 110 : 20; x.path.length = 0; x.stun = 99; } w.hp = w.max; w.stun = 0; w.path.length = 0; w.x = l.x + (win ? -3 : 3); w.z = l.z; w.ax = w.x; w.az = w.z; B.buf = [{}, {}]; }, win); await run(3); const B = await page.evaluate(() => { const B = window.__game.ui._fw.B; return !B || !!B.over; }); if (B) break; } };
  const waitOv = () => page.waitForFunction(() => !!document.querySelector(".fwov"), null, { timeout: 120000 });
  const perf = async (sec = 3) => { await page.evaluate(() => { const r = window.__game.renderer; r.info.autoReset = false; r.info.reset(); window.__fr = 0; const f = () => { window.__fr++; window.__raf = requestAnimationFrame(f); }; f(); }); await page.waitForTimeout(sec * 1000); return page.evaluate((sec) => { cancelAnimationFrame(window.__raf); const r = window.__game.renderer, n = Math.max(1, window.__fr), o = { fps: +(n / sec).toFixed(1), calls: Math.round(r.info.render.calls / n), tris: Math.round(r.info.render.triangles / n), q: window.__game.q }; r.info.autoReset = true; return o; }, sec); };
  const txt = () => page.$eval(".fwscr", (e) => e.innerText);
  const FWe = (src, arg) => page.evaluate(([src, arg]) => import("./js/fleetwarcore.js").then((FW) => new Function("FW", "g", "u", "arg", src)(FW, window.__game, window.__game.ui._fw, arg)), [src, arg]);
  const cam = () => page.evaluate(() => { const m = window.__game.ui._map; return { x: m.g.x, z: m.g.z, yaw: m.g.yaw, el: m.g.el, d: m.g.d }; });
  const view = (o) => page.evaluate((o) => { const m = window.__game.ui._map, g = m.g; Object.assign(g, o); Object.assign(m, { tx: g.x, tz: g.z, yaw: g.yaw, el: g.el, d: g.d }); }, o);
  const cmdReady = () => page.waitForFunction(() => { const B = window.__game.ui._fw.B; return !B || B.over || B.phase === "cmd"; }, null, { timeout: 120000 });
  const menu = async () => { await tap('.hcard[data-v="mission"]'); await tap('.hcard[data-v="fleetwar"]'); };
  if (process.argv[2] !== "pc") {
  await boot();
  await page.evaluate(() => { for (const k of Object.keys(localStorage)) { try { const d = JSON.parse(localStorage.getItem(k)); if (d && d.records) { d.records.fleetwar = { v: 5, gold: 99 }; localStorage.setItem(k, JSON.stringify(d)); } } catch (_) { /* 무시 */ } } });
  await boot();

  // ── 1) 메뉴 → 성계도
  await tap('.hcard[data-v="mission"]');
  const cards = await page.$$eval(".hub.group .hcard", (els) => els.map((e) => e.querySelector(".htx b").textContent));
  chk(cards[cards.length - 1] === "함대전", `미션 목록 맨 아래에 함대전: ${cards.join(",")}`);
  await tap('.hcard[data-v="fleetwar"]');
  let s = await st();
  const labs = await page.$$eval(".fwlab b", (els) => els.map((e) => e.textContent));
  chk(s.screen === "setup" && s.map && labs.join(",") === "Mercury,Venus,Earth,Mars,Jupiter,Saturn,Neptune", `함대전 진입: 성계도 · 행성 이름표 (${labs.join(",")})`);
  chk(await FWe("return FW.load() === null && FW.VER === 6"), "예전 저장(v5)은 버린다 → 새 전쟁부터");
  const rows = await page.$$eval(".fwside .pl", (els) => els.map((e) => (e.disabled ? "x" : "o")).join(""));
  chk(rows === "ooxxxxx", `열린 행성 = 안쪽 둘 (${rows})`);
  let L = await layout();
  chk(!L.hs && !L.small.length && !L.out && !L.blink, `성계도: 가로 넘침 없음 · 작은 단추 없음 ${L.small} · 화면 밖 ${L.out} · 무한 반복 애니메이션 ${L.blink}`);
  await page.waitForTimeout(1200); await shot("map");
  await tapPlanet(3); s = await st();
  chk(s.map && /아직 갈 수 없습니다/.test(s.msg), `잠긴 행성(Mars)을 누르면 그대로: "${s.msg}"`);
  await tap('[data-a="fwdiff"][data-v="normal"]');

  // ── 2) 접근 → 3D 맵 · 배치
  await tapPlanet(0); s = await st();
  chk(s.save && s.save.v === 6 && s.ui.appr === 0 && s.map, "Mercury 를 누르면 전쟁이 시작되고 접근 연출이 돈다");
  await page.waitForFunction(() => window.__game.ui._holo.appK > 0.8, null, { timeout: 60000 });
  await shot("approach");
  await mapReady(); s = await st();
  let B = await bat();
  chk(s.bd && s.save.at === 0 && B.phase === "deploy" && B.mine.length === 9 && B.foe.length === 9, `접근 끝 → Mercury 3D 맵 배치 화면 · 주 전함 1 + 기함 8 대 적 1 + 8 (${B.phase})`);
  const mi = await FWe(`return FW.PLANETS.map((P, p) => { const M = FW.map(p), n = {}; let lo = 9, hi = -9; for (const t of M.t) n[FW.TK[t]] = (n[FW.TK[t]] || 0) + 1; for (const h of M.h) { lo = Math.min(lo, h); hi = Math.max(hi, h); }
    const s0 = FW.newState("normal", 5); s0.at = p; s0.foe = { seed: 1, up: { hull: 0, gun: 0, fl: 0, wing: 0 }, stance: "scout", base: 0, tac: [] }; const Bq = FW.newBattle(s0, true); FW.begin(Bq); const reach = M.bases.every((b) => FW.order(Bq, [0], b) === 1);
    return { tiles: M.t.length, kinds: Object.keys(n).length, reach, span: hi - lo, top: Bq.units.filter((u) => u.side === 1).every((u) => FW.trow(u.ti) < 12), bot: Bq.units.filter((u) => u.side === 0).every((u) => FW.inDeploy(M, u.ti)), sig: Array.from(M.t).join("").slice(0, 600) }; })`);
  chk(mi.every((m) => m.tiles === 2520 && m.kinds >= 5 && m.reach && m.span > 1.5 && m.top && m.bot) && new Set(mi.map((m) => m.sig)).size === 7, `행성마다 세로로 긴 맵 28 × 90 = 2520칸 · 지형 5가지 이상 · 고도 차 ${mi.map((m) => m.span.toFixed(1)).join("/")} · 아군은 아래 시작 구역 · 적은 위 · 본진까지 길이 통한다 · 일곱 맵이 모두 다르다`);
  chk(B.seen === 0 && B.vis[2] > 60 && B.vis[0] > 2000 && B.vis[2] + B.vis[1] + B.vis[0] === 2520, `안개: 내 편대 둘레 ${B.vis[2]}칸만 보이고 ${B.vis[0]}칸은 어둡다 · 적은 하나도 보이지 않는다`);
  const terr = await page.evaluate(() => { const m = window.__game.ui._map; let v = 0; const ys = new Set(); for (const t of m.terr) { const p = t.geometry.attributes.position; v += p.count; for (let i = 1; i < p.array.length; i += 301) ys.add(Math.round(p.array[i] * 10)); } return { chunks: m.terr.length, v, ys: ys.size, drones: m.dCnt.reduce((a, b) => a + b, 0), per: m.dN }; });
  chk(terr.chunks === 10 && terr.v > 40000 && terr.ys > 20, `지형은 입체: 조각 ${terr.chunks - 1}개 + 옆면 · 정점 ${terr.v} · 서로 다른 높이 ${terr.ys}가지`);
  L = await layout();
  chk(!L.hs && !L.small.length && !L.out && !L.blink && (await page.$$(".fwmini")).length === 1 && (await page.$$('[data-a="fwview"]')).length === 1, `배치 화면: 가로 넘침 없음 · 작은 단추 없음 ${L.small} · 화면 밖 ${L.out} · 무한 반복 ${L.blink} · 작은 지도 · 처음 시점 단추`);
  await shot("prep");
  // 배치: 기함 하나를 눌러 고르고 시작 구역의 빈 칸으로 옮긴다
  const free = await FWe(`const P = u.P, used = new Set(P.units.map((x) => x.ti)); for (let i = (FW.MH - 3) * FW.MW + 4; i < FW.NT; i++) if (FW.inDeploy(P.M, i) && !used.has(i)) return i; return -1;`);
  await tapWorld(B.mine[3].x, B.mine[3].z, 0.9); s = await st();
  chk(s.ui.sel.join() === "3", `배치: 함선을 누르면 고른다 (${s.ui.sel})`);
  await tapTile(free); B = await bat(); s = await st();
  chk(B.mine[3].ti === free && s.save.dep && s.save.dep[3] === free && s.ui.sel.length === 0, `시작 구역의 칸을 누르면 그리로 옮긴다 (저장된다)`);
  await FWe(`u.sel.add(3);`); await tapTile(60 * 28 + 10); B = await bat(); s = await st();
  chk(B.mine[3].ti === free && /시작 구역 밖/.test(s.msg), `시작 구역 밖으로는 옮길 수 없다: "${s.msg}"`);
  await FWe(`u.sel.clear();`);
  const lane = await FWe(`const P = u.P; for (let i = 0; i < FW.NT; i++) if (P.vis[i] === 2 && FW.TK[P.M.t[i]] !== "open" && !P.units.some((x) => FW.hexDist(x.ti, i) < 3)) return [i, FW.tileType(P.M, i).name]; return [-1, ""];`);
  await tapTile(lane[0]); s = await st();
  chk(lane[0] >= 0 && s.msg.includes(lane[1]) && /고도/.test(s.msg), `타일을 누르면 지형 이름과 고도: "${s.msg}"`);

  // ── 3) 시점: 옮기기 · 돌리기 · 확대 · 처음으로
  let c0 = await cam();
  await page.mouse.move(400, 200); await page.touchscreen.tap(1, 1).catch(() => {});
  const cdp = await ctx.newCDPSession(page);
  const touch = (type, pts) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
  await touch("touchStart", [[400, 200]]); for (let i = 1; i <= 6; i++) await touch("touchMove", [[400 - i * 15, 200 + i * 8]]); await touch("touchEnd", []);
  let c1 = await cam();
  chk(Math.hypot(c1.x - c0.x, c1.z - c0.z) > 2 && c1.yaw === c0.yaw, `한 손가락으로 끌면 맵을 옮긴다 (${(c1.x - c0.x).toFixed(1)}, ${(c1.z - c0.z).toFixed(1)})`);
  await touch("touchStart", [[300, 200], [500, 200]]);
  for (let i = 1; i <= 8; i++) { const a = i * 0.09, r = 100 + i * 8; await touch("touchMove", [[400 - Math.cos(a) * r, 200 - Math.sin(a) * r], [400 + Math.cos(a) * r, 200 + Math.sin(a) * r]]); }
  await touch("touchEnd", []);
  let c2 = await cam();
  chk(Math.abs(c2.yaw - c1.yaw) > 0.4 && c2.d < c1.d * 0.8, `두 손가락: 돌리기(${(c2.yaw - c1.yaw).toFixed(2)}rad) · 확대(${c1.d.toFixed(0)} → ${c2.d.toFixed(0)})`);
  await page.waitForTimeout(700); await shot("orbit");
  await tap('[data-a="fwview"]'); let c3 = await cam();
  chk(Math.abs(c3.yaw) < 0.01 && c3.d === 34 && Math.abs(c3.el - 0.8) < 0.01, "처음 시점 단추 → 방향·기울기·거리가 처음으로");
  const mr = await page.$eval(".fwmini", (e) => { const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height * 0.2]; });
  await page.touchscreen.tap(mr[0], mr[1]); let c4 = await cam();
  chk(c4.z < 40, `작은 지도를 누르면 그리로 시점 이동 (z ${c4.z.toFixed(0)})`);
  await FWe(`g.ui._map.focus(FW.tileX(u.P.M.start), FW.tileZ(u.P.M.start) - 8, true);`);

  // ── 4) 편대 · 카드 · 저장 이어 하기
  await tap('[data-a="fwup"][data-v="wing"]'); s = await st();
  chk(s.save.fleet.up.wing === 1 && s.save.gold === 4 && (await page.$$('[data-a="fwup"]')).length === 4, "강화: 드론 편대 1단계 (골드 8 → 4) · 강화 네 가지");
  B = await bat(); chk(B.mine[3].ti === free, "편대를 고쳐도 배치는 그대로");
  await tap('[data-a="fwtab"][data-v="card"]');
  await edit(`s.cshop = ["emp", "orbit"]; s.gold = 40;`);
  await tap('[data-a="fwcbuy"][data-v="0"]'); s = await st();
  chk(s.save.deck.length === 9 && s.save.deck[8].k === "emp" && s.save.gold === 36, "새 카드 구입 → 덱 9장");
  await tap('[data-a="fwdeck"]'); await page.waitForTimeout(150);
  L = await layout(); chk(!L.small.length && !L.out, `덱 창: 작은 단추 없음 ${L.small}`);
  await shot("deck");
  await tap('[data-a="fwcup"][data-v="0"]'); s = await st();
  chk(s.save.deck[0].lv === 2, "카드 강화 Lv2");
  await tap('[data-a="fwdeck"]');
  const before = JSON.stringify(s.save);
  await boot(); await menu(); await mapReady(); s = await st(); B = await bat();
  chk(s.bd && JSON.stringify(s.save) === before && B.mine[3].ti === free, "새로 고침 뒤에도 같은 행성 맵 · 같은 편대·골드·덱·배치");

  // ── 5) 전투: 명령 단계 → 실행 → 다음 턴
  await edit(`s.deck = ["guard", "focus", "ping", "salvo"].map((k) => ({ k, lv: 1 })); s.foe.stance = "scout"; s.foe.base = 1; s.foe.tac = [{ k: "guard", t: 3, lv: 1 }];`);
  await tap('[data-a="fwgo"]'); s = await st(); B = await bat();
  chk(s.ui.battle && B.phase === "cmd" && B.turn === 1 && B.turns === 24 && B.ships.join() === "9,9" && B.energy === 3 && s.save.bat && s.save.bat.turn === 1, `전투 시작: 턴 1/${B.turns} 명령 단계 · 함선 9 대 9 · 에너지 3 · 턴 시작 저장`);
  chk((await page.$$(".card.hand")).length === 4 && (await page.$$('[data-a="fwexec"]')).length === 1 && /턴 1\/24/.test(await txt()), "전투 화면: 카드 네 장 + 전체 · 집결 · 후퇴 · 실행 · 턴 표시");
  const t0 = B.t; await page.waitForTimeout(900); B = await bat();
  chk(B.t === t0 && B.phase === "cmd", "명령 단계에서는 시간이 흐르지 않는다");
  await FWe(`for (const x of u.B.units) if (x.side === 1) x.stun = 999;`);
  await tapWorld(B.mine[0].x, B.mine[0].z, 1.2); s = await st();
  chk(s.ui.sel.join() === "0", `주 전함을 누르면 고른다 (${s.ui.sel})`);
  await tap('[data-a="fwall"]'); s = await st();
  chk(s.ui.sel.length === 9, "전체 단추 → 모두 고른다");
  const dest = await FWe(`const B = u.B; for (let c = 12; c < 18; c++) { const i = 70 * FW.MW + c; if (!FW.tileType(B.M, i).block) return i; } return 70 * FW.MW + 12;`);
  await tapTile(dest); B = await bat();
  chk(B.mine.every((x) => x.path > 0) && B.mine[0].dest === dest && new Set(B.mine.map((x) => x.dest)).size === 9 && B.t === t0, `타일을 누르면 이동 명령: 모두 길이 잡히고(${B.mine.map((x) => x.path).join(",")}칸) 아직 움직이지 않는다`);
  await view({ x: 24, z: 122, yaw: 0.3, el: 0.62, d: 30 }); await page.waitForTimeout(900); await shot("command");
  const vis0 = B.vis[2], p0 = B.mine.map((x) => [x.x, x.z]);
  await tap('[data-a="fwexec"]'); B = await bat();
  chk(B.phase === "run" && await page.$eval('[data-a="fwexec"]', (e) => e.disabled), "실행 → 한 턴이 흐르기 시작한다 (실행 단추 잠김)");
  await page.waitForTimeout(1500); B = await bat();
  const moving = B.mine.filter((x, i) => Math.hypot(x.x - p0[i][0], x.z - p0[i][1]) > 0.3).length;
  chk(moving >= 7 && B.tt > 0.1, `실행 중: ${moving}척이 움직인다 (${B.tt.toFixed(1)}초)`);
  await tapTile(dest + 3); const B1 = await bat();
  chk(B1.mine[0].dest === dest, "실행 중에는 명령을 내릴 수 없다");
  await tap('[data-a="fwspeed"]'); s = await st(); chk(s.ui.speed === 2, "2배속");
  await cmdReady(); await page.waitForTimeout(400); B = await bat(); s = await st();
  chk(B.phase === "cmd" && B.turn === 2 && Math.abs(B.t - 9) < 0.01 && s.save.bat.turn === 2 && /턴 2/.test(s.msg + (await txt())), `한 턴(9초)이 지나면 멈추고 턴 2 명령 단계 · 저장`);
  chk(B.vis[2] + B.vis[1] > vis0 + 30 && B.vis[1] > 10, `안개: 턴 사이에도 시야 갱신 — 지나온 곳 ${B.vis[1]}칸은 흐리게, 지금 시야 ${B.vis[2]}칸`);
  await tap('[data-a="fwspeed"]');
  L = await layout();
  chk(!L.hs && !L.small.length && !L.out && !L.blink, `전투 화면: 가로 넘침 없음 · 작은 단추 없음 ${L.small} · 화면 밖 ${L.out} · 무한 반복 애니메이션 ${L.blink}`);
  // 전투 중 새로 고침 → 그 턴부터
  await boot(); await menu(); await mapReady(); s = await st(); B = await bat();
  chk(s.ui.battle && B.phase === "cmd" && B.turn === 2 && B.ships.join() === "9,9" && B.mine[0].dest === dest, `전투 중 새로 고침 → 턴 2 명령 단계부터 이어 한다 (함선 자리·길 그대로)`);
  await run(27); B = await bat();
  chk(B.turn === 5 && B.phase === "cmd", `턴 반복: 실행 3번 → 턴 ${B.turn}`);

  // ── 6) 교전 · 드론 편대 · 포화
  await FWe(`const B = u.B; for (const x of B.units) { x.stun = 0; const k = x.id % 9, t = (x.side ? 61 : 66) * FW.MW + 5 + k * 2; x.x = x.ax = FW.tileX(t); x.z = x.az = FW.tileZ(t); x.ti = x.dest = t; x.path.length = 0; x.hp = x.max *= 3; }`);
  await view({ x: 24, z: 96, yaw: 0.35, el: 0.5, d: 27 });
  const hp0 = (await bat()).foe.reduce((a, x) => a + x.hp, 0);
  await tap('[data-a="fwexec"]'); await page.waitForTimeout(4500);
  B = await bat();
  const fx = await page.evaluate(() => { const m = window.__game.ui._map; return { shots: m.shots.filter((x) => x.on).length, parts: m.parts[0].length + m.parts[1].length, drones: m.dCnt.reduce((a, b) => a + b, 0), per: m.dN, both: m.dCnt.slice(0, 8).some((x) => x) && m.dCnt.slice(8).some((x) => x), sw: (() => { let far = 0; for (let i = 0; i < m.dT; i++) if (m.dOn[i]) { const r = m.rs.get(((i / m.dN / 8) | 0) * 9 + 1 + (((i / m.dN) | 0) % 8)); if (r && Math.hypot(m.dp[i * 3] - r.x, m.dp[i * 3 + 2] - r.z) > 3) far++; } return far; })() }; });
  chk(B.seen > 0 && B.foe.reduce((a, x) => a + x.hp, 0) < hp0, `적이 시야에 들어오면 보이고(${B.seen}척) 사거리 안에서 저절로 싸운다`);
  chk(fx.shots + fx.parts > 10 && fx.both && fx.sw > 20, `포화(탄 ${fx.shots} · 빛/연기 ${fx.parts}) · 드론 ${fx.drones}기(편대당 ${fx.per}) · ${fx.sw}기가 기함을 떠나 표적으로 떼 지어 간다`);
  await shot("battle");
  await view({ x: 24, z: 96, yaw: -0.7, el: 0.32, d: 16 }); await page.waitForTimeout(1500); await shot("battle2");
  await cmdReady(); B = await bat();
  chk(Math.min(...B.sq) < 0.9, `드론 편대 전력이 줄어든다 (${B.sq.map((x) => x.toFixed(2)).join(" ")})`);
  const dn = await page.evaluate(() => { const m = window.__game.ui._map, B = window.__game.ui._fw.B; return B.units.filter((x) => x.side === 0 && x.k === "fl" && x.alive).every((x) => m.dCnt[x.id - 1] === Math.max(1, Math.ceil(m.dN * x.sq))); });
  chk(dn, "편대 전력만큼 드론 수도 준다");
  const hk = await FWe(`const M = u.B.M; let hi = 0, lo = 0; for (let i = 0; i < FW.NT; i++) { if (M.h[i] > M.h[hi] && !FW.tileType(M, i).block) hi = i; if (M.h[i] < M.h[lo]) lo = i; } return [FW.highK(M, hi, lo), FW.highK(M, lo, hi)];`);
  chk(hk[0] > 1.05 && hk[1] < 0.95, `고도: 높은 데서 내려 쏘면 사거리 ×${hk[0].toFixed(2)} · 올려 쏘면 ×${hk[1].toFixed(2)}`);
  const fs = B.foe.find((x) => x.seen && x.hp > 0);
  if (fs) { await FWe(`u.sel.clear(); u.sel.add(1); u.sel.add(2);`); await view({ x: 24, z: 96, yaw: 0, el: 0.8, d: 30 }); await tapWorld(fs.x, fs.z, 0.9); B = await bat(); chk(B.mine[1].atk === fs.id && B.mine[2].atk === fs.id, "함선을 고른 채 보이는 적을 누르면 공격 명령"); }
  else chk(false, "보이는 적이 없다");

  // ── 7) 카드 (명령 단계에만)
  await FWe(`const B = u.B; for (const x of B.units) x.hp = x.max; B.used = 0; B.hand = [0, 1, 2, 3]; B.pile = []; B.dis = []; B.refill = []; B.buf = [{}, {}]; B.pings = []; B.pend = []; B.energy = 6; u.handKey = ""; u.sel.clear();`);
  await page.waitForTimeout(400); B = await bat();
  const gi = B.cards.indexOf("guard"), fi = B.cards.indexOf("focus"), pi = B.cards.indexOf("ping");
  await tap(`.card.hand[data-v="${gi}"]`); B = await bat();
  chk(B.buf.includes("guard") && B.hand[gi] === -1 && B.used === 1 && B.energy === 5, `카드(방어 진형)를 누르면 바로 쓴다 · 에너지 ${B.energy}`);
  await tap(`.card.hand[data-v="${fi}"]`); s = await st();
  chk(s.ui.arm === fi && /지점을 누르세요/.test(s.msg), "지점 카드(집중 포화)를 누르면 지점 고르기");
  await shot("battle-cards");
  await tapWorld(B.foe[0].x, B.foe[0].z); B = await bat(); s = await st();
  chk(s.ui.arm === -1 && B.buf.includes("focus") && B.used === 2, "맵의 타일을 누르면 그 지점에 카드를 쓴다");
  const far = 30 * 28 + 3, v0 = await page.evaluate((i) => window.__game.ui._fw.B.vis[i], far);
  await tap(`.card.hand[data-v="${pi}"]`); await tapTile(far); B = await bat();
  chk(v0 !== 2 && B.pings === 1 && await page.evaluate((i) => window.__game.ui._fw.B.vis[i], far) === 2, "정찰 신호: 누른 지점 둘레가 밝아진다");
  await view({ x: 24, z: 70, yaw: 0, el: 1.1, d: 90 }); await page.waitForTimeout(1500); await shot("fog");
  await FWe(`FW.execute(u.B); u.ph = "run";`); await page.waitForTimeout(300);
  chk(await page.$eval(".card.hand[data-c]", (e) => e.disabled) && (await FWe(`return FW.playCard(u.B, 3, 100)`)) !== "", "실행 중에는 카드를 쓸 수 없다");
  await run(40); B = await bat();
  chk(B.tac.every((x) => x), `적도 전술을 쓴다 (${B.tac.length}개)`);
  await FWe(`for (const x of u.B.units) if (x.side === 1) x.stun = 99;`);
  await tap('[data-a="fwrally"]');
  chk(await FWe(`const B = u.B; return B.units.filter((x) => x.side === 0 && x.alive && x.k === "fl").every((x) => x.atk < 0 && FW.hexDist(x.dest, B.bb[0].ti) <= 6);`), "집결: 기함이 주 전함 곁으로 모인다");
  await tap('[data-a="fwback"]');
  chk(await FWe(`const B = u.B; return B.units.filter((x) => x.side === 0 && x.alive).every((x) => FW.hexDist(x.dest, B.M.start) <= 6);`), "후퇴: 모두 시작점으로 길을 잡는다");

  // ── 8) 승리 · 패배 · 턴 한도
  const pp0 = await pts();
  await force(true);
  await waitOv(); s = await st();
  const pp1 = await pts();
  chk(s.ov === "Mercury 점령" && s.map && s.save.done[0] === 1 && s.save.at === -1 && !s.save.bat && pp1 - pp0 === 220 + 500, `적 주 전함 격침 → 승리 → Mercury 점령 · 새 카드 · 포인트 +${pp1 - pp0}`);
  await shot("conquest");
  await tap('[data-a="fwok"]'); s = await st();
  chk(!s.ov && await page.evaluate(() => window.__game.ui._holo.view.planets.map((p) => p.st).join()) === "done,open,open,lock,lock,lock,lock", "성계도: 다음 열린 행성 Venus·Earth");
  await tapPlanet(1); await page.waitForTimeout(300);
  await page.touchscreen.tap(300, 200);
  await page.waitForFunction(() => !!document.querySelector(".fwholo.bd"), null, { timeout: 20000 }); await mapReady(); s = await st();
  chk(s.save.at === 1 && s.bd, "접근 중에 누르면 건너뛴다 → Venus 맵");
  const foe0 = s.save.foe.seed, lv0 = s.save.lives;
  await tap('[data-a="fwgo"]');
  await force(false);
  await waitOv(); s = await st();
  chk(s.ov === "패배" && s.save.lives === lv0 - 1 && !s.save.done[1] && s.bd && s.save.at === 1 && s.save.foe.seed !== foe0, `내 주 전함 격침 → 패배 · 지휘력 ${lv0} → ${s.save.lives} · 같은 행성에서 다시 준비`);
  await shot("lose");
  await tap('[data-a="fwok"]');
  await tap('[data-a="fwgo"]');
  await FWe(`const B = u.B; for (const x of B.units) x.stun = 9999; B.turn = B.turns; B.bb[1].hp *= 0.5;`);
  await tap('[data-a="fwexec"]'); await run(10); await waitOv(); s = await st();
  chk(s.ov === "Venus 점령" && /판정/.test(await txt()), `턴 한도 → 남은 전력으로 판정 (${s.ov})`);
  await tap('[data-a="fwok"]');
  await tapPlanet(2); await page.waitForTimeout(300); await page.touchscreen.tap(300, 200); await mapReady();
  await tap('[data-a="fwgo"]'); await tap('[data-a="fwskip"]'); await waitOv(); s = await st();
  chk(/패배|점령/.test(s.ov) && s.save.rounds[2] === 1 && !s.ui.battle, `건너뛰기 → 바로 판정 (${s.ov})`);
  await tap('[data-a="fwok"]'); s = await st();
  // 지휘력 0 → 전쟁 끝
  await edit(`s.lives = 1; s.at = -1;`);
  const open1 = await FWe(`return [0, 1, 2, 3, 4].filter((i) => FW.isOpen(FW.load(), i))[0]`);
  await tapPlanet(open1); await page.touchscreen.tap(300, 200); await mapReady();
  await tap('[data-a="fwgo"]');
  await force(false);
  await waitOv(); s = await st();
  chk(/지휘력 소진/.test(s.ov) && s.save.over === "lose" && s.map, `지휘력 0 → 전쟁 끝 (${s.ov})`);
  await tap('[data-a="fwnewyes"]'); s = await st();
  chk(!s.save && s.map, "새 전쟁 → 처음부터");

  // ── 9) 태양계 정복 보상은 한 번
  await FWe(`const s = FW.newState("normal", 11); s.done = [1, 1, 1, 1, 1, 1, 0]; FW.store(s); g.ui.show("setup");`);
  await tapPlanet(6); await page.touchscreen.tap(300, 200); await mapReady(); s = await st();
  chk(s.save.at === 6, "Neptune 맵");
  const p2 = await pts();
  await tap('[data-a="fwgo"]');
  await force(true);
  await waitOv(); s = await st();
  const p3 = await pts();
  chk(s.ov === "태양계 정복" && s.save.over === "win" && s.save.paid === 1 && p3 - p2 === Math.round(220 * 2.2) + Math.round(500 * 2.5) + 5000, `일곱 행성 점령 → 태양계 정복 · 포인트 +${p3 - p2} (판 + 점령 + 정복 5000)`);
  await page.waitForTimeout(1200); await shot("victory");
  await page.evaluate(() => window.__game.ui.show("setup")); chk(await pts() === p3, "정복 보상은 한 번만");
  await tap('[data-a="fwnewyes"]');

  // ── 10) 규칙 표본
  const rule = await FWe(`const out = { wins: 0, n: 0, t: 0, same: true };
    for (let i = 0; i < 4; i++) { const s = FW.newState("normal", 500 + i); FW.enter(s, 0); const B1 = FW.newBattle(s, true), a = FW.runToEnd(B1), B2 = FW.newBattle(s, true), b = FW.runToEnd(B2); out.n++; out.t += B2.turn; if (a.win) out.wins++; if (a.win !== b.win || B1.t !== B2.t) out.same = false; }
    const e = FW.newState("easy", 3), h = FW.newState("hard", 3); FW.enter(e, 1); FW.enter(h, 1); const Be = FW.newBattle(e, true), Bh = FW.newBattle(h, true);
    out.diff = [Be.bb[1].max | 0, Bh.bb[1].max | 0, e.lives, h.lives, h.foe.tac.length - e.foe.tac.length];
    const M = FW.map(0); let ridge = 0; for (let i = 0; i < FW.NT; i++) if (FW.tileType(M, i).block) ridge++;
    out.ridge = ridge; return out;`);
  chk(rule.same && rule.wins >= 3, `자동 판정: 같은 판은 같은 결과 · Mercury ${rule.wins}/${rule.n}승 (평균 ${(rule.t / rule.n).toFixed(0)}턴)`);
  chk(rule.diff[0] < rule.diff[1] && rule.diff[2] > rule.diff[3] && rule.diff[4] === 1, `난이도: 적 주 전함 내구 쉬움 ${rule.diff[0]} < 어려움 ${rule.diff[1]} · 지휘력 ${rule.diff[2]} > ${rule.diff[3]} · 어려움은 적 전술 +1`);

  // ── 11) 행성마다 3D 지형 · 품질별 그리기 호출
  const names = ["mercury", "venus", "earth", "mars", "jupiter", "saturn", "neptune"];
  for (const p of [0, 4, 5, 6]) {
    await FWe(`const s = FW.newState("normal", 21 + arg); for (let i = 0; i < arg; i++) s.done[i] = 1; FW.enter(s, arg); FW.store(s); u.B = null; u.report = null; u.pKey = ""; g.ui.show("setup");`, p);
    await mapReady(); await page.waitForTimeout(500); await shot(`hex-${names[p]}-fog`);
    await FWe(`u.P.vis.fill(2);`); await view({ x: 24, z: 92, yaw: 0.45, el: 0.45, d: 34 });
    await page.waitForTimeout(1300); await shot(`hex-${names[p]}`);
    if (p === 5) {
      const pp = await perf();
      chk(pp.q === "med" && pp.calls < 70 && pp.tris < 260000, `보통 품질 배치 화면: 그리기 ${pp.calls}회 · 삼각형 ${pp.tris} · ${pp.fps}fps`);
      await tap('[data-a="fwgo"]');
      await FWe(`const B = u.B; for (const x of B.units) { const k = x.id % 9, t = (x.side ? 61 : 66) * FW.MW + 5 + k * 2; x.x = x.ax = FW.tileX(t); x.z = x.az = FW.tileZ(t); x.ti = x.dest = t; x.path.length = 0; x.hp = x.max *= 4; } B.vis.fill(2); FW.execute(B); u.ph = "run";`);
      await view({ x: 24, z: 96, yaw: 0.3, el: 0.6, d: 34 }); await page.waitForTimeout(3000);
      const pb = await perf(); const dr = await page.evaluate(() => window.__game.ui._map.dCnt.reduce((a, b) => a + b, 0));
      chk(pb.calls < 80 && pb.tris < 320000 && dr > 250, `보통 품질 대규모 교전(1 + 8 씩 · 드론 ${dr}기): 그리기 ${pb.calls}회 · 삼각형 ${pb.tris} · ${pb.fps}fps`);
      await shot("battle-max");
      await tap('[data-a="fwskip"]'); await waitOv(); await tap('[data-a="fwok"]');
    }
  }
  for (const q of ["low", "high"]) {
    await FWe(`const s = FW.newState("normal", 41); FW.enter(s, 0); FW.store(s); u.B = null; u.report = null; u.pKey = ""; return import("./js/config.js").then((C) => { C.settings.quality = arg; g.applyQuality(); g.ui.show("setup"); });`, q);
    await mapReady(); await tap('[data-a="fwgo"]');
    await FWe(`const B = u.B; for (const x of B.units) { const k = x.id % 9, t = (x.side ? 61 : 66) * FW.MW + 5 + k * 2; x.x = x.ax = FW.tileX(t); x.z = x.az = FW.tileZ(t); x.ti = x.dest = t; x.path.length = 0; x.hp = x.max *= 4; } B.vis.fill(2); FW.execute(B); u.ph = "run";`);
    await view({ x: 24, z: 96, yaw: 0.3, el: 0.6, d: 34 }); await page.waitForTimeout(2500);
    const pq = await perf(2), dr = await page.evaluate(() => [window.__game.ui._map.dCnt.reduce((a, b) => a + b, 0), window.__game.ui._map.q]);
    chk(pq.q === q && dr[1] === q && pq.calls < 90 && (q === "low" ? dr[0] <= 192 && pq.tris < 200000 : dr[0] > 400), `${q === "low" ? "낮음" : "높음"} 품질 대규모 교전: 그리기 ${pq.calls}회 · 삼각형 ${pq.tris} · 드론 ${dr[0]}기 · ${pq.fps}fps`);
    await shot(`battle-${q}`);
    await tap('[data-a="fwskip"]'); await waitOv(); await tap('[data-a="fwok"]').catch(() => {});
  }
  await page.evaluate(() => import("./js/config.js").then((C) => { C.settings.quality = "med"; window.__game.applyQuality(); }));
  }
  // 키보드 · 마우스 (넓은 화면)
  const pc = await (await b.newContext({ viewport: { width: 1280, height: 720 } })).newPage(); pc.on("pageerror", (e) => errs.push("pc " + e.message));
  await pc.goto(`http://localhost:${PORT}/index.html`); await pc.waitForFunction(() => !!window.__game, null, { timeout: 120000 });
  await pc.evaluate(() => import("./js/fleetwarcore.js").then((FW) => { const g = window.__game; if (g.ui.tut) g.ui.tut.skipAll(); g.autoQ = false; const s = FW.newState("normal", 31); s.done = [1, 1, 1, 1, 0, 0, 0]; FW.enter(s, 4); FW.store(s); g.ui.sel.mode = "fleetwar"; g.ui.show("setup"); }));
  await pc.waitForFunction(() => !!document.querySelector(".fwholo.bd") && window.__game.ui._map && window.__game.ui._map.intro === 0, null, { timeout: 120000 }); await pc.waitForTimeout(800);
  await pc.click('[data-a="fwgo"]'); await pc.waitForTimeout(300);
  const pcam = () => pc.evaluate(() => { const m = window.__game.ui._map; return { x: m.g.x, z: m.g.z, yaw: m.g.yaw, el: m.g.el, d: m.g.d }; });
  const q0 = await pcam();
  await pc.keyboard.down("ArrowRight"); await pc.waitForTimeout(600); await pc.keyboard.up("ArrowRight");
  await pc.mouse.move(600, 300); await pc.mouse.down({ button: "right" }); await pc.mouse.move(700, 340, { steps: 5 }); await pc.mouse.up({ button: "right" });
  await pc.mouse.wheel(0, -300);
  const q1 = await pcam();
  chk(q1.x > q0.x + 0.5 && Math.abs(q1.yaw - q0.yaw) > 0.3 && q1.el !== q0.el && q1.d < q0.d, `PC: 방향키 옮기기 · 오른쪽 끌기 돌리기·기울이기 · 휠 확대 (yaw ${q1.yaw.toFixed(2)} · 거리 ${q1.d.toFixed(0)})`);
  await pc.mouse.move(500, 300); await pc.mouse.down(); await pc.mouse.move(560, 330, { steps: 4 }); await pc.mouse.up();
  const q2 = await pcam(); chk(Math.hypot(q2.x - q1.x, q2.z - q1.z) > 0.5 && q2.yaw === q1.yaw, "PC: 왼쪽 끌기로 옮기기");
  await pc.keyboard.press("Digit0"); await pc.keyboard.press("KeyF"); await pc.waitForTimeout(900);
  const o2 = await pc.evaluate(() => import("./js/fleetwarcore.js").then((FW) => { const m = window.__game.ui._map, i = 78 * FW.MW + 14; return m.toScreen(FW.tileX(i), FW.tileZ(i), m.M.h[i]); }));
  await pc.mouse.click(o2.x, o2.y, { button: "right" }); await pc.waitForTimeout(200);
  const k2 = await pc.evaluate(() => { const u = window.__game.ui._fw; return [u.sel.size, u.B.units.filter((x) => x.side === 0 && x.path.length).length]; });
  chk(k2[0] === 9 && k2[1] === 9, `PC: F 전체 고르기 · 마우스 오른쪽 단추로 이동 명령 (${k2[1]}척)`);
  await pc.keyboard.press("Space"); await pc.waitForFunction(() => window.__game.ui._fw.B.t > 0, null, { timeout: 30000 }).catch(() => {});
  const sp = await pc.evaluate(() => { const B = window.__game.ui._fw.B; return [B.phase, B.t, B.turn]; }); chk(sp[0] === "run" && sp[1] > 0 || sp[2] > 1, `PC: Space = 실행 (${sp})`);
  await pc.screenshot({ path: path.join(SHOTS, "fleetwar-pc.png") });
  await pc.close();

  chk(errs.length === 0, `페이지 오류 없음 ${errs.slice(0, 3).join(" / ")}`);
  console.log(fails ? `\n실패 ${fails}건` : "\n모두 통과");
  await b.close();
  if (srv) srv.kill();
  process.exit(fails ? 1 : 0);
})();
