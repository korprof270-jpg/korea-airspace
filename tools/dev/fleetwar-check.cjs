// 함대전(미션 모드) 점검 — 행성마다 넓은 육각 타일 맵에서 벌이는 실시간 함대전
//  1) 메뉴: 메인 → 미션 → 함대전 → 성계도(영어 행성 이름 · 열린 행성 둘 · 잠긴 행성은 눌러도 그대로)
//  2) 행성 누르기 → 접근 연출(누르면 건너뛴다) → 육각 맵 준비 화면: 타일 420칸 · 행성마다 다른 지형 · 적은 안개 속
//  3) 편대(기함 추가 6척까지 · 강화) · 카드(구입 · 덱 강화) · 저장 후 새로 고침 → 이어 하기
//  4) 전투(실시간): 함선 고르기 · 타일 이동 명령(길 찾기 · 타일 사이를 이어서 움직인다) · 안개(시야 · 본 곳은 흐리게) · 일시 정지 · 2배속
//     자동 교전 · 적 공격 명령 · 카드(바로 쓰는 것 · 지점을 고르는 것) · 집결 · 후퇴 · 적 전술 · 깜빡이는 요소 없음
//  5) 적 주 전함 격침 → 점령 · 내 주 전함 격침 → 패배 · 건너뛰기 · 지휘력 0 → 전쟁 끝 · 태양계 정복 보상(한 번)
//  6) 규칙 표본(같은 판은 같은 결과 · 난이도) · 행성 7개 맵 모습 · 보통/낮음/높음 품질 그리기 호출 · 가로 넘침·작은 터치 대상 없음
//  7) 844x390 스크린샷 → tools/dev/shots/fleetwar-*.png
//  사용: node tools/dev/fleetwar-check.cjs   (PORT 환경 변수, 기본 8772. 서버가 없으면 sim/ 에서 띄우고 끝나면 내린다)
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
  const tapWorld = async (x, z, h = 0) => { await page.evaluate(([x, z]) => window.__game.ui._map.focus(x, z, true), [x, z]); await page.waitForTimeout(350); const o = await page.evaluate(([x, z, h]) => window.__game.ui._map.toScreen(x, z, h), [x, z, h]); await page.touchscreen.tap(o.x, o.y); await page.waitForTimeout(150); };
  const tapTile = (i) => page.evaluate((i) => import("./js/fleetwarcore.js").then((FW) => [FW.tileX(i), FW.tileZ(i)]), i).then(([x, z]) => tapWorld(x, z));
  // 전투를 빠르게 돌린다 (화면 프레임과 별개로 규칙만 n초 진행). auto = 내 쪽도 규칙대로
  const run = (sec, auto = false) => page.evaluate(([sec, auto]) => import("./js/fleetwarcore.js").then((FW) => { const B = window.__game.ui._fw.B; B.auto = auto; for (let i = 0; i < sec * 10 && !B.over; i++) FW.step(B, 0.1); B.auto = false; return B.t; }), [sec, auto]);
  const bat = () => page.evaluate(() => { const u = window.__game.ui._fw, B = u.B || u.P; if (!B) return null; const U = B.units, n = (f) => U.filter(f).length, v = [0, 0, 0]; for (const x of B.vis) v[x]++;
    return { t: B.t, over: B.over, n: U.length, energy: B.energy, hand: B.hand.slice(), used: B.used, ships: [n((x) => x.side === 0 && x.alive), n((x) => x.side === 1 && x.alive)], seen: n((x) => x.side === 1 && x.seen), vis: v, buf: Object.keys(B.buf[0]), tac: B.tac.map((t) => t.done), pend: B.pend.length, pings: B.pings.length, cards: B.hand.map((i) => (i < 0 ? "" : B.deck[i].k)),
      mine: U.filter((x) => x.side === 0).map((x) => ({ id: x.id, k: x.k, x: x.x, z: x.z, ti: x.ti, path: x.path.length, dest: x.dest, atk: x.atk, hp: x.hp / x.max, alive: x.alive })), foe: U.filter((x) => x.side === 1).map((x) => ({ id: x.id, k: x.k, x: x.x, z: x.z, seen: x.seen, hp: x.hp / x.max })), start: B.M.start }; });
  // 승패를 정해 놓고 끝낸다: 지는 쪽 주 전함을 1 로 깎고(호위는 멀리 치운다) 이기는 쪽 주 전함을 곁에 세운다
  const force = async (win) => { for (let i = 0; i < 8; i++) { await page.evaluate((win) => { const B = window.__game.ui._fw.B; if (!B || B.over) return; const w = B.bb[win ? 0 : 1], l = B.bb[win ? 1 : 0]; l.hp = 1; l.shield = 0; l.stun = 9; for (const x of B.units) if (x.side === l.side && x !== l) { x.x = l.x < 24 ? 46 : 1; x.z = l.z < 10 ? 20 : 1; x.path.length = 0; x.stun = 99; } w.hp = w.max; w.stun = 0; w.path.length = 0; w.x = l.x + (win ? -3 : 3); w.z = l.z; w.ax = w.x; w.az = w.z; B.buf = [{}, {}]; }, win); await run(3); const B = await page.evaluate(() => { const B = window.__game.ui._fw.B; return !B || !!B.over; }); if (B) break; } };
  const waitOv = () => page.waitForFunction(() => !!document.querySelector(".fwov"), null, { timeout: 120000 });
  const perf = async (sec = 3) => { await page.evaluate(() => { const r = window.__game.renderer; r.info.autoReset = false; r.info.reset(); window.__fr = 0; const f = () => { window.__fr++; window.__raf = requestAnimationFrame(f); }; f(); }); await page.waitForTimeout(sec * 1000); return page.evaluate((sec) => { cancelAnimationFrame(window.__raf); const r = window.__game.renderer, n = Math.max(1, window.__fr), o = { fps: +(n / sec).toFixed(1), calls: Math.round(r.info.render.calls / n), tris: Math.round(r.info.render.triangles / n), q: window.__game.q }; r.info.autoReset = true; return o; }, sec); };
  const OLD = /한빛|청람|적토|관문|백야|흑요|철혈|수도|출격|체스|구역/;
  const txt = () => page.$eval(".fwscr", (e) => e.innerText);
  await boot();
  await page.evaluate(() => { for (const k of Object.keys(localStorage)) { try { const d = JSON.parse(localStorage.getItem(k)); if (d && d.records) { d.records.fleetwar = { v: 4, gold: 99 }; localStorage.setItem(k, JSON.stringify(d)); } } catch (_) { /* 무시 */ } } });
  await boot();

  // ── 1) 메뉴 → 성계도
  await tap('.hcard[data-v="mission"]');
  const cards = await page.$$eval(".hub.group .hcard", (els) => els.map((e) => e.querySelector(".htx b").textContent));
  chk(cards[cards.length - 1] === "함대전", `미션 목록 맨 아래에 함대전: ${cards.join(",")}`);
  await tap('.hcard[data-v="fleetwar"]');
  let s = await st();
  const labs = await page.$$eval(".fwlab b", (els) => els.map((e) => e.textContent));
  chk(s.screen === "setup" && s.map && labs.join(",") === "Mercury,Venus,Earth,Mars,Jupiter,Saturn,Neptune", `함대전 진입: 성계도 · 행성 이름표 (${labs.join(",")})`);
  chk(await page.evaluate(() => import("./js/fleetwarcore.js").then((FW) => FW.load() === null && FW.VER === 5)), "예전 저장(v4)은 버린다 → 새 전쟁부터");
  chk(!OLD.test(await txt()), "예전 이름·낱말 없음");
  const rows = await page.$$eval(".fwside .pl", (els) => els.map((e) => (e.disabled ? "x" : "o")).join(""));
  chk(rows === "ooxxxxx" && await page.evaluate(() => window.__game.ui._holo.view.planets.map((p) => p.st).join()) === "open,open,lock,lock,lock,lock,lock", `열린 행성 = 안쪽 둘 (${rows})`);
  let L = await layout();
  chk(!L.hs && !L.small.length && !L.out && !L.blink, `성계도: 가로 넘침 없음 · 작은 단추 없음 ${L.small} · 화면 밖 ${L.out} · 무한 반복 애니메이션 ${L.blink}`);
  await page.waitForTimeout(1200); await shot("map");
  await tapPlanet(3); s = await st();
  chk(s.map && /아직 갈 수 없습니다/.test(s.msg), `잠긴 행성(Mars)을 누르면 그대로: "${s.msg}"`);
  await tap(".fwscr .bk"); s = await st();
  chk(s.screen === "group" && s.ml, "뒤로 → 미션 목록");
  await tap('.hcard[data-v="fleetwar"]');
  await tap('[data-a="fwdiff"][data-v="normal"]');

  // ── 2) 행성 누르기 → 접근 → 육각 맵
  await tapPlanet(0); s = await st();
  chk(s.save && s.save.v === 5 && s.ui.appr === 0 && s.map && await page.evaluate(() => document.querySelector(".fwscr").classList.contains("appr")), "Mercury 를 누르면 전쟁이 시작되고 접근 연출이 돈다 (옆 패널·이름표 숨김)");
  await page.waitForFunction(() => window.__game.ui._holo.appK > 0.8, null, { timeout: 60000 });
  const ap = await page.evaluate(() => { const h = window.__game.ui._holo, o = h.screen(0); return { k: h.appK, r: o.r }; });
  chk(ap.r > 60, `접근 중: 행성이 화면에 크게 (반지름 ${ap.r | 0}px · 진행 ${(ap.k * 100) | 0}%)`);
  await shot("approach");
  await mapReady(); s = await st();
  let B = await bat();
  chk(s.bd && s.save.at === 0 && s.save.fleet.n === 4 && B.mine.length === 5 && B.foe.length === 1 + s.save.foe.n && s.save.foe.n >= 4 && s.save.foe.n <= 6, `접근 끝 → Mercury 육각 맵 · 주 전함 1 + 기함 4 · 적 1 + ${s.save.foe.n}`);
  const mi = await page.evaluate(() => import("./js/fleetwarcore.js").then((FW) => FW.PLANETS.map((P, p) => { const M = FW.map(p), n = {}; for (const t of M.t) n[FW.TK[t]] = (n[FW.TK[t]] || 0) + 1; const s0 = FW.newState("normal", 5); s0.at = p; s0.foe = { seed: 1, n: 4, up: { hull: 0, gun: 0, fl: 0 }, stance: "scout", base: 0, tac: [] };
    const Bq = FW.newBattle(s0, true), reach = M.bases.every((b) => FW.order(Bq, [0], b) === 1); return { tiles: M.t.length, kinds: Object.keys(n).length, open: n.open, top: Object.entries(n).filter(([k]) => k !== "open").sort((a, b) => b[1] - a[1]).slice(0, 2).map(([k]) => FW.TT[k].name).join("·"), reach, sig: Array.from(M.t).join("") }; })));
  chk(mi.every((m) => m.tiles === 420 && m.kinds >= 5 && m.reach && m.open < 320) && new Set(mi.map((m) => m.sig)).size === 7, `행성마다 육각 타일 420칸 · 지형 5가지 이상 · 본진 후보까지 길이 통한다 · 일곱 맵이 모두 다르다: ${mi.map((m) => `${m.kinds}(${m.top})`).join(" ")}`);
  chk(B.seen === 0 && B.vis[2] > 20 && B.vis[0] > 250 && B.vis[2] + B.vis[1] + B.vis[0] === 420, `안개: 내 편대 둘레 ${B.vis[2]}칸만 보이고 ${B.vis[0]}칸은 어둡다 · 적은 하나도 보이지 않는다`);
  L = await layout();
  chk(!L.hs && !L.small.length && !L.out && !L.blink, `준비 화면: 가로 넘침 없음 · 작은 단추 없음 ${L.small} · 화면 밖 ${L.out} · 무한 반복 애니메이션 ${L.blink}`);
  chk(!OLD.test(await txt()) && (await page.$$(".fwmini")).length === 1, "육각 맵 화면에도 예전 이름·낱말 없음 · 작은 지도 있음");
  await shot("prep");
  const lane = await page.evaluate(() => import("./js/fleetwarcore.js").then((FW) => { const P = window.__game.ui._fw.P; for (let i = 0; i < FW.NT; i++) if (P.vis[i] === 2 && FW.TK[P.M.t[i]] !== "open" && FW.TK[P.M.t[i]] !== "rock") return [i, FW.tileType(P.M, i).name]; return [-1, ""]; }));
  await tapTile(lane[0]); s = await st();
  chk(lane[0] >= 0 && s.msg.includes(lane[1]), `준비 화면에서 타일을 누르면 지형 이름: "${s.msg}"`);
  await tapTile(8 * 28 + 20); s = await st();
  chk(s.msg === "미확인", `안개 속 타일은 "${s.msg}"`);

  // ── 3) 편대 · 카드
  await tap('[data-a="fwship"]'); s = await st(); B = await bat();
  chk(s.save.fleet.n === 5 && s.save.gold === 0 && B.mine.length === 6, "기함 추가: 골드 8 → 0 · 기함 5척 (맵에도 한 척 늘어난다)");
  await edit(`s.gold = 60;`);
  await tap('[data-a="fwship"]'); s = await st();
  chk(s.save.fleet.n === 6 && s.save.gold === 48 && await page.$eval('[data-a="fwship"]', (e) => e.disabled && /최대/.test(e.innerText)), "기함은 6척까지 (그 뒤로는 살 수 없다)");
  await tap('[data-a="fwup"][data-v="hull"]'); s = await st();
  chk(s.save.fleet.up.hull === 1 && s.save.gold === 44, "강화: 전함 선체 1단계 (골드 4)");
  await page.waitForTimeout(400); await shot("fleet");
  await tap('[data-a="fwtab"][data-v="card"]');
  await edit(`s.cshop = ["emp", "orbit"]; s.gold = 40;`);
  await tap('[data-a="fwcbuy"][data-v="0"]'); s = await st();
  chk(s.save.deck.length === 9 && s.save.deck[8].k === "emp" && s.save.gold === 36, "새 카드 구입 (희귀 4골드) → 덱 9장");
  await tap('[data-a="fwdeck"]'); await page.waitForTimeout(150);
  L = await layout(); chk(!L.small.length && !L.out, `덱 창: 작은 단추 없음 ${L.small}`);
  await shot("deck");
  await tap('[data-a="fwcup"][data-v="0"]'); s = await st();
  chk(s.save.deck[0].lv === 2 && s.save.gold === 31, "카드 강화 Lv2 (골드 5)");
  await tap('[data-a="fwdeck"]');

  // ── 4) 저장 → 새로 고침 → 이어 하기
  const before = JSON.stringify(s.save);
  await boot();
  await tap('.hcard[data-v="mission"]'); await tap('.hcard[data-v="fleetwar"]'); await mapReady(); s = await st();
  chk(s.bd && JSON.stringify(s.save) === before, "새로 고침 뒤에도 같은 행성 맵 · 같은 편대·골드·덱");

  // ── 5) 전투: 고르기 · 이동 명령 · 안개
  await edit(`s.deck = ["guard", "focus", "ping", "salvo"].map((k) => ({ k, lv: 1 })); s.foe.stance = "scout"; s.foe.base = 1; s.foe.tac = [{ k: "guard", t: 3, lv: 1 }];`);
  await tap('[data-a="fwgo"]'); s = await st(); B = await bat();
  chk(s.ui.battle && B.ships.join() === `7,${1 + s.save.foe.n}` && B.energy === 3 && B.cards.slice().sort().join() === "focus,guard,ping,salvo", `전투 시작: 함선 7 대 ${B.ships[1]} · 에너지 3 · 손패 ${B.cards}`);
  chk((await page.$$(".card.hand")).length === 4 && (await page.$$('[data-a="fwgo"]')).length === 0 && (await page.$$('[data-a="fwall"],[data-a="fwrally"],[data-a="fwback"]')).length === 3, "전투 화면: 카드 네 장 + 전체 · 집결 · 후퇴");
  const vis0 = B.vis[2];
  await page.evaluate(() => { for (const x of window.__game.ui._fw.B.units) if (x.side === 1) x.stun = 999; });   // 이동·안개를 보는 동안 적은 멈춰 둔다
  await tapWorld(B.mine[0].x, B.mine[0].z, 0.6); s = await st();
  chk(s.ui.sel.join() === "0", `주 전함을 누르면 고른다 (${s.ui.sel})`);
  await tapWorld(B.mine[0].x, B.mine[0].z, 0.6); s = await st();
  chk(s.ui.sel.length === 0, "다시 누르면 뺀다");
  await tap('[data-a="fwall"]'); s = await st();
  chk(s.ui.sel.length === 7, "전체 단추 → 모두 고른다");
  const dest = await page.evaluate(() => import("./js/fleetwarcore.js").then((FW) => { const B = window.__game.ui._fw.B; for (let c = 8; c < 13; c++) { const i = 7 * FW.MW + c; if (!FW.tileType(B.M, i).block) return i; } return 7 * FW.MW + 8; }));
  await tapTile(dest); B = await bat();
  const dests = new Set(B.mine.map((u) => u.dest));
  chk(B.mine.every((u) => u.path > 0) && B.mine[0].dest === dest && dests.size === 7, `타일을 누르면 이동 명령: 모두 길을 찾아 간다 (주 전함은 그 타일, 나머지는 둘레에 나눠 선다 · 길 ${B.mine.map((u) => u.path).join(",")}칸)`);
  await page.evaluate(() => { const m = window.__game.ui._map, b = window.__game.ui._fw.B.bb[0]; m.focus(b.x + 6, b.z, true); m.dTo = 19; });
  await page.waitForTimeout(1500); await shot("move");
  const p0 = B.mine.map((u) => [u.x, u.z]);
  await page.waitForTimeout(2500); B = await bat();
  const moved = B.mine.filter((u, i) => Math.hypot(u.x - p0[i][0], u.z - p0[i][1]) > 0.05).length;
  const between = await page.evaluate(() => import("./js/fleetwarcore.js").then((FW) => window.__game.ui._fw.B.units.filter((u) => u.side === 0 && Math.hypot(u.x - FW.tileX(u.ti), u.z - FW.tileZ(u.ti)) > 0.02).length));
  chk(moved >= 5 && between >= 3, `실시간으로 움직인다: ${moved}척이 이동 중 · ${between}척이 타일과 타일 사이를 지나는 중 (칸 사이를 이어서 움직인다)`);
  await tap('[data-a="fwpause"]'); s = await st(); const tp = (await bat()).t; await page.waitForTimeout(700);
  chk(s.ui.paused && (await bat()).t === tp, "일시 정지: 시간이 멈춘다");
  await tap('[data-a="fwpause"]');
  await tap('[data-a="fwspeed"]'); s = await st(); chk(s.ui.speed === 2 && !s.ui.paused, "2배속");
  await tap('[data-a="fwspeed"]');
  await run(28); B = await bat();
  chk(B.vis[2] > 20 && B.vis[1] > 15 && B.vis[2] + B.vis[1] > vis0 + 15 && B.mine[0].ti === dest, `안개: 지나온 곳 ${B.vis[1]}칸은 흐리게 남고 지금 시야 ${B.vis[2]}칸 (처음 ${vis0}칸) · 주 전함이 목적지에 닿았다`);
  await page.evaluate(() => { const m = window.__game.ui._map; m.dTo = 99; m.focus(22, 10.5, true); });
  await page.waitForTimeout(1500); await shot("fog");
  const fogPix = await page.evaluate(() => { const m = window.__game.ui._map, d = m.tDat.array; let a = 0, b2 = 0, c = 0; for (let i = 0; i < 420; i++) { const v = d[i * 3 + 1]; if (v === 0) a++; else if (v === 1) b2++; else c++; } return [a, b2, c]; });
  chk(fogPix[0] === B.vis[0] && fogPix[1] === B.vis[1] && fogPix[2] === B.vis[2], `맵 타일에 안개 세 단계가 그대로 그려진다 (어둠 ${fogPix[0]} · 흐림 ${fogPix[1]} · 밝음 ${fogPix[2]})`);
  L = await layout();
  chk(!L.hs && !L.small.length && !L.out && !L.blink, `전투 화면: 가로 넘침 없음 · 작은 단추 없음 ${L.small} · 화면 밖 ${L.out} · 무한 반복 애니메이션 ${L.blink}`);

  // ── 6) 자동 교전
  await page.evaluate(() => { for (const x of window.__game.ui._fw.B.units) x.stun = 0; });
  const hp0 = (await bat()).foe.reduce((a, u) => a + u.hp, 0);
  for (let i = 0; i < 80; i++) { await run(1.5, true); B = await bat(); if (B.over || (B.seen && await page.evaluate(() => { const B = window.__game.ui._fw.B; return B.units.filter((x) => x.side === 0 && x.tgt >= 0 && B.t - x.fire < 1.2).length >= 2; }))) break; }
  chk(B.seen > 0 && B.foe.reduce((a, u) => a + u.hp, 0) < hp0, `적이 시야에 들어오면 보이고(${B.seen}척) 사거리 안에서 저절로 싸운다 (${B.t.toFixed(0)}초)`);
  await page.evaluate(() => { const g = window.__game, u = g.ui._fw, B = u.B; for (const x of B.units) x.hp = x.max; B.used = 0; B.hand = [0, 1, 2, 3]; B.pile = []; B.dis = []; B.refill = []; B.buf = [{}, {}]; B.pings = []; B.pend = []; u.handKey = ""; const f = B.units.find((x) => x.side === 1 && x.alive && x.seen) || B.bb[0]; g.ui._map.focus((f.x + B.bb[0].x) / 2, (f.z + B.bb[0].z) / 2, true); g.ui._map.dTo = 18; });
  await page.waitForTimeout(3500); await shot("battle");
  const fxN = await page.evaluate(() => { const m = window.__game.ui._map; return m.shots.filter((x) => x.on).length + m.booms.filter((x) => x.on).length + m.wings.filter((x) => x.on).length; });
  chk(fxN > 0, `포화(빔 · 미사일 · 드론 편대 · 폭발)가 맵 위에 그려진다 (${fxN})`);
  await page.waitForTimeout(2500); await shot("battle2");
  B = await bat(); const fs = B.foe.find((u) => u.seen && u.hp > 0);
  if (fs) { await page.evaluate(() => { const u = window.__game.ui._fw; u.sel.clear(); u.sel.add(1); u.sel.add(2); }); await tapWorld(fs.x, fs.z, 0.6); B = await bat(); chk(B.mine[1].atk === fs.id && B.mine[2].atk === fs.id, "함선을 고른 채 보이는 적을 누르면 쫓아가 친다"); }
  else chk(false, "보이는 적이 없다");

  // ── 7) 카드
  const gi = B.cards.indexOf("guard"), fi = B.cards.indexOf("focus"), pi = B.cards.indexOf("ping");
  await page.evaluate(() => { window.__game.ui._fw.B.energy = 6; }); await page.waitForTimeout(300);
  await tap(`.card.hand[data-v="${gi}"]`); B = await bat();
  chk(B.buf.includes("guard") && B.hand[gi] === -1 && B.used === 1 && B.energy === 5, `카드(방어 진형)를 누르면 바로 쓴다 · 에너지 ${B.energy} · 손패 자리 비움`);
  await tap(`.card.hand[data-v="${fi}"]`); s = await st();
  chk(s.ui.arm === fi && /지점을 누르세요/.test(s.msg) && await page.$eval(`.card.hand[data-v="${fi}"]`, (e) => e.classList.contains("arm")), "지점 카드(집중 포화)를 누르면 지점 고르기");
  await shot("battle-cards");
  await tapWorld(B.foe[0].x, B.foe[0].z); B = await bat(); s = await st();
  chk(s.ui.arm === -1 && B.buf.includes("focus") && B.used === 2 && B.hand[fi] === -1, "맵의 타일을 누르면 그 지점에 카드를 쓴다");
  const far = 14 * 28 + 1, v0 = await page.evaluate((i) => window.__game.ui._fw.B.vis[i], far);
  await tap(`.card.hand[data-v="${pi}"]`); await tapTile(far); B = await bat();
  chk(v0 !== 2 && B.pings === 1 && await page.evaluate((i) => window.__game.ui._fw.B.vis[i], far) === 2, "정찰 신호: 누른 지점 둘레가 밝아진다");
  await run(4); B = await bat();
  chk(B.hand[gi] >= 0 && B.hand[fi] >= 0, `쓴 자리는 덱에서 다시 채운다 (${B.cards})`);
  await page.evaluate(() => { window.__game.ui._fw.B.energy = 0; }); await page.waitForTimeout(500);
  chk(await page.$eval(".card.hand[data-c]", (e) => e.disabled), "에너지가 모자라면 카드를 쓸 수 없다");
  await run(30); B = await bat();
  chk(B.tac.every((x) => x), `적도 전술을 쓴다 (${B.tac.length}개)`);
  // 집결 · 후퇴
  await page.evaluate(() => { const B = window.__game.ui._fw.B; for (const x of B.units) if (x.side === 1) { x.stun = 99; } });
  await tap('[data-a="fwrally"]'); B = await bat();
  const gather = await page.evaluate(() => import("./js/fleetwarcore.js").then((FW) => { const B = window.__game.ui._fw.B; return B.units.filter((u) => u.side === 0 && u.alive && u.k === "fl").every((u) => u.atk < 0 && FW.hexDist(u.dest, B.bb[0].ti) <= 2); }));
  chk(gather, "집결: 기함이 주 전함 곁으로 모인다");
  await page.evaluate(() => window.__game.ui._fw.sel.clear());
  await tap('[data-a="fwback"]'); await run(1); B = await bat();
  const near = await page.evaluate(() => import("./js/fleetwarcore.js").then((FW) => { const B = window.__game.ui._fw.B; return B.units.filter((u) => u.side === 0 && u.alive).every((u) => FW.hexDist(u.dest, B.M.start) <= 2); }));
  chk(near && B.mine.filter((u) => u.alive).every((u) => u.path > 0), "후퇴: 모두 시작점으로 돌아간다");

  // ── 8) 승리 · 패배
  const pp0 = await pts();
  await force(true);
  await waitOv(); s = await st();
  const pp1 = await pts();
  chk(s.ov === "Mercury 점령" && s.map && s.save.done[0] === 1 && s.save.at === -1 && s.save.deck.length === 5 && pp1 - pp0 === 220 + 500, `적 주 전함 격침 → 승리 → Mercury 점령 · 새 카드 · 포인트 +${pp1 - pp0}`);
  await shot("conquest");
  await tap('[data-a="fwok"]'); s = await st();
  const view = await page.evaluate(() => window.__game.ui._holo.view.planets.map((p) => p.st).join());
  chk(!s.ov && view === "done,open,open,lock,lock,lock,lock" && await page.evaluate(() => window.__game.ui._holo.pl[0].own.visible), `성계도: Mercury 에 아군 색 고리 · 다음 열린 행성 Venus·Earth (${view})`);
  await page.waitForTimeout(1500); await shot("map-conquered");
  await tapPlanet(1); await page.waitForTimeout(300);
  await page.touchscreen.tap(300, 200);
  const t0 = Date.now(); await page.waitForFunction(() => !!document.querySelector(".fwholo.bd"), null, { timeout: 20000 }); await mapReady(); s = await st();
  chk(s.save.at === 1 && s.bd, `접근 중에 누르면 건너뛴다 → Venus 맵 (${Date.now() - t0}ms)`);
  const foe0 = s.save.foe.seed, lv0 = s.save.lives;
  await tap('[data-a="fwgo"]');
  await force(false);
  await waitOv(); s = await st();
  chk(s.ov === "패배" && s.save.lives === lv0 - 1 && !s.save.done[1] && s.bd && s.save.at === 1 && s.save.foe.seed !== foe0, `내 주 전함 격침 → 패배 · 지휘력 ${lv0} → ${s.save.lives} · 같은 행성에서 다시 준비(적 배치는 새로)`);
  await shot("lose");
  await tap('[data-a="fwok"]');
  await tap('[data-a="fwgo"]'); await tap('[data-a="fwskip"]'); await waitOv(); s = await st();
  chk(/패배|점령/.test(s.ov) && s.save.rounds[1] === 2 && !s.ui.battle, `건너뛰기 → 바로 판정 (${s.ov})`);
  await tap('[data-a="fwok"]'); s = await st();
  if (s.save.at === 1) { await tap(".fwscr .bk"); s = await st(); chk(s.map && s.save.at === -1 && s.save.foeAt === 1, "← 성계도로 (행성 진행은 남는다)"); }
  // 지휘력 0 → 전쟁 끝
  await edit(`s.lives = 1; s.at = -1;`);
  const open1 = await page.evaluate(() => import("./js/fleetwarcore.js").then((FW) => [0, 1, 2, 3].filter((i) => FW.isOpen(FW.load(), i))[0]));
  await tapPlanet(open1); await page.touchscreen.tap(300, 200); await mapReady();
  await tap('[data-a="fwgo"]');
  await force(false);
  await waitOv(); s = await st();
  chk(/지휘력 소진/.test(s.ov) && s.save.over === "lose" && s.map, `지휘력 0 → 전쟁 끝 (${s.ov})`);
  await tap('[data-a="fwnewyes"]'); s = await st();
  chk(!s.save && s.map, "새 전쟁 → 처음부터");

  // ── 9) 태양계 정복 보상은 한 번
  await page.evaluate(() => import("./js/fleetwarcore.js").then((FW) => { const s = FW.newState("normal", 11); s.done = [1, 1, 1, 1, 1, 1, 0]; s.fleet.n = 6; FW.store(s); window.__game.ui.show("setup"); }));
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

  // ── 10) 규칙 표본: 자동 판정 · 난이도 · 태세
  const rule = await page.evaluate(() => import("./js/fleetwarcore.js").then((FW) => {
    const out = { wins: 0, n: 0, t: 0, same: true };
    for (let i = 0; i < 6; i++) { const s = FW.newState("normal", 500 + i); FW.enter(s, 0); const B1 = FW.newBattle(s, true), a = FW.runToEnd(B1), B2 = FW.newBattle(s, true), b = FW.runToEnd(B2); out.n++; out.t += B2.t; if (a.win) out.wins++; if (a.win !== b.win || B1.t !== B2.t) out.same = false; }
    const e = FW.newState("easy", 3), h = FW.newState("hard", 3); FW.enter(e, 1); FW.enter(h, 1); const Be = FW.newBattle(e, true), Bh = FW.newBattle(h, true);
    out.diff = [Be.bb[1].max | 0, Bh.bb[1].max | 0, e.lives, h.lives, h.foe.tac.length - e.foe.tac.length];
    const stn = [0, 6].map((p) => { const n = { scout: 0, rally: 0, attack: 0 }; for (let i = 0; i < 40; i++) { const s = FW.newState("normal", 900 + i); for (let j = 0; j < p; j++) s.done[j] = 1; FW.enter(s, p); n[s.foe.stance]++; } return n; });
    out.stance = stn; return out;
  }));
  chk(rule.same && rule.wins >= 4, `자동 판정: 같은 판은 같은 결과 · Mercury ${rule.wins}/${rule.n}승 (평균 ${(rule.t / rule.n).toFixed(0)}초)`);
  chk(rule.diff[0] < rule.diff[1] && rule.diff[2] > rule.diff[3] && rule.diff[4] === 1, `난이도: 적 주 전함 내구 쉬움 ${rule.diff[0]} < 어려움 ${rule.diff[1]} · 지휘력 ${rule.diff[2]} > ${rule.diff[3]} · 어려움은 적 전술 +1`);
  chk(rule.stance[0].scout > rule.stance[0].attack && rule.stance[1].attack > rule.stance[1].scout, `적 태세는 위협에 따라: Mercury 정찰 ${rule.stance[0].scout}·집결 ${rule.stance[0].rally}·공격 ${rule.stance[0].attack} / Neptune 정찰 ${rule.stance[1].scout}·집결 ${rule.stance[1].rally}·공격 ${rule.stance[1].attack}`);

  // ── 11) 행성마다 맵 모습(안개를 걷고 전체) · 최대 규모 성능 (보통 품질)
  const names = ["mercury", "venus", "earth", "mars", "jupiter", "saturn", "neptune"];
  for (let p = 0; p < 7; p++) {
    await page.evaluate((p) => import("./js/fleetwarcore.js").then((FW) => { const s = FW.newState("normal", 21 + p); for (let i = 0; i < p; i++) s.done[i] = 1; s.fleet.n = 6; FW.enter(s, p); s.foe.n = 6; FW.store(s); const u = window.__game.ui; u._fw.B = null; u._fw.report = null; u._fw.pKey = ""; u.show("setup"); }), p);
    await mapReady(); await page.waitForTimeout(500); await shot(`hex-${names[p]}-fog`);
    await page.evaluate(() => { const g = window.__game.ui; g._fw.P.vis.fill(2); g._map.dTo = 99; g._map.focus(24, 10.5, true); });
    await page.waitForTimeout(1300); await shot(`hex-${names[p]}`);
    if (p === 5) {
      const pp = await perf();
      chk(pp.q === "med" && pp.calls < 70 && pp.tris < 140000, `보통 품질 준비 화면(맵 전체): 그리기 ${pp.calls}회 · 삼각형 ${pp.tris} · ${pp.fps}fps`);
      await tap('[data-a="fwgo"]');
      for (let i = 0; i < 40; i++) { await run(3, true); B = await bat(); if (B.over || B.mine.some((u) => u.hp < 0.98)) break; }
      await page.evaluate(() => { const g = window.__game.ui, B = g._fw.B; B.vis.fill(2); for (const x of B.units) { x.hp = x.max; x.seen = true; } g._map.dTo = 99; });
      await page.waitForTimeout(2500);
      B = await bat(); const pb = await perf();
      chk(B.n === 14 && pb.calls < 80 && pb.tris < 180000, `보통 품질 전투 최대 규모(1 + 6 씩 · 교전 중): 그리기 ${pb.calls}회 · 삼각형 ${pb.tris} · ${pb.fps}fps`);
      await shot("battle-max");
      await tap('[data-a="fwskip"]'); await waitOv(); await tap('[data-a="fwok"]');
    }
  }
  // 낮음 · 높음 품질
  for (const q of ["low", "high"]) {
    await page.evaluate((q) => import("./js/config.js").then((C) => { C.settings.quality = q; const g = window.__game; g.applyQuality(); g.ui._map.p = -1; g.ui.show("setup"); }), q);
    await mapReady(); const pq = await perf(2);
    chk(pq.q === q && pq.calls < 90, `${q === "low" ? "낮음" : "높음"} 품질 육각 맵: 그리기 ${pq.calls}회 · 삼각형 ${pq.tris}`);
  }
  await page.evaluate(() => import("./js/config.js").then((C) => { C.settings.quality = "med"; window.__game.applyQuality(); }));
  await tap(".fwscr .bk"); await page.waitForTimeout(600);
  const ph = await perf(2);
  chk(ph.calls < 120 && ph.tris < 60000, `성계도: 그리기 ${ph.calls}회 · 삼각형 ${ph.tris}`);
  // 키보드 · 마우스 (넓은 화면)
  const pc = await (await b.newContext({ viewport: { width: 1280, height: 720 } })).newPage(); pc.on("pageerror", (e) => errs.push("pc " + e.message));
  await pc.goto(`http://localhost:${PORT}/index.html`); await pc.waitForFunction(() => !!window.__game, null, { timeout: 120000 });
  await pc.evaluate(() => import("./js/fleetwarcore.js").then((FW) => { const g = window.__game; if (g.ui.tut) g.ui.tut.skipAll(); g.autoQ = false; const s = FW.newState("normal", 31); s.done = [1, 1, 1, 1, 1, 0, 0]; s.fleet.n = 6; FW.enter(s, 5); FW.store(s); g.ui.sel.mode = "fleetwar"; g.ui.show("setup"); }));
  await pc.waitForFunction(() => !!document.querySelector(".fwholo.bd") && window.__game.ui._map, null, { timeout: 60000 }); await pc.waitForTimeout(1500);
  await pc.click('[data-a="fwgo"]'); await pc.waitForTimeout(300);
  const cx0 = await pc.evaluate(() => window.__game.ui._map.gx);
  await pc.keyboard.down("ArrowRight"); await pc.waitForTimeout(600); await pc.keyboard.up("ArrowRight");
  await pc.keyboard.press("KeyF"); await pc.keyboard.press("Space");
  const k1 = await pc.evaluate(() => { const u = window.__game.ui; return { gx: u._map.gx, sel: u._fw.sel.size, paused: u._fw.paused }; });
  chk(k1.gx > cx0 + 0.5 && k1.sel === 7 && k1.paused, `키보드: 방향키로 시점 이동 · F 전체 고르기 · Space 일시 정지`);
  await pc.keyboard.press("Space");
  const o2 = await pc.evaluate(() => import("./js/fleetwarcore.js").then((FW) => { const m = window.__game.ui._map; m.focus(14, 10.5, true); return new Promise((r) => setTimeout(() => r(m.toScreen(FW.tileX(7 * 28 + 8), FW.tileZ(7 * 28 + 8), 0)), 400)); }));
  await pc.mouse.click(o2.x, o2.y, { button: "right" }); await pc.waitForTimeout(200);
  const k2 = await pc.evaluate(() => window.__game.ui._fw.B.units.filter((u) => u.side === 0 && u.path.length).length);
  chk(k2 === 7, `마우스 오른쪽 단추로 이동 명령 (${k2}척)`);
  await pc.mouse.move(640, 300); await pc.mouse.wheel(0, -300); await pc.waitForTimeout(2500);
  await pc.screenshot({ path: path.join(SHOTS, "fleetwar-pc.png") });
  await pc.close();

  chk(errs.length === 0, `페이지 오류 없음 ${errs.slice(0, 3).join(" / ")}`);
  console.log(fails ? `\n실패 ${fails}건` : "\n모두 통과");
  await b.close();
  if (srv) srv.kill();
  process.exit(fails ? 1 : 0);
})();
