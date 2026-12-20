// 서바이벌(단일 맵 '변경 지대' · 숨은 기지 수색) 점검
//  1) 메뉴: 서바이벌 카드 → 설정(맵 단계 없음 · 목표 줄) → 비행 시작 → 모드·맵·목표 확인
//  2) 구조: 넓이(팀 파이트 맵의 약 5배) · 스폰/아이템/기지 후보 자리 유효성 · 청팀 출격장과의 거리 · 길찾기 연결
//  3) 기지: 숨은 상태(표적·레이더 아님, 모델 없음) → 4.6 m 에서는 그대로 → 3.9 m 에서 발견 → 올라온 뒤 공격 가능 → 3곳 파괴 승리 → 기록
//  4) 점수전: 제한 시간이 끝나면 팀 점수 비교로 종료 → 기록
//  5) AI 경기(조종 없음): 첫 교전 시각 · 격추 수 · 프레임 시간
//  6) 화질별 삼각형 · 드로콜 (작은 맵 tf_plaza 와 비교)
//  7) --shots: tools/dev/shots/survival-*.png
//  사용: PORT=8773 node tools/dev/survival-check.cjs [--shots]   (sim/ 에서 python3 -m http.server 8773)
const { chromium } = require("playwright");
const path = require("path");
const PORT = process.env.PORT || 8773, SHOTS = process.argv.includes("--shots"), OUT = path.join(__dirname, "shots");
const MAP = "sv_frontier";
(async () => {
  const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  const page = await b.newPage({ viewport: { width: 1280, height: 720 } });
  page.setDefaultTimeout(0);
  const errs = []; page.on("pageerror", (e) => errs.push(e.message + " " + (e.stack || "").split("\n")[1]));
  let fails = 0;
  const chk = (ok, m) => { if (!ok) fails++; console.log(`  ${ok ? "✓" : "✗"} ${m}`); };
  await page.goto(`http://localhost:${PORT}/index.html`);
  await page.waitForFunction(() => !!window.__game, null, { timeout: 30000 });

  // ── 1) 메뉴 흐름 ──
  console.log("[메뉴]");
  await page.evaluate(() => { const u = window.__game.ui; if (u.tut) u.tut.skipAll(); u.show("main"); });
  await page.waitForTimeout(400);
  await page.click('.hcard[data-v="survival"]'); await page.waitForTimeout(500);
  let m = await page.evaluate(() => { const u = window.__game.ui; return { screen: u.screen, mode: u.sel.mode, sv: u.sel.svType, map: u.sel.map, maps: document.querySelectorAll(".mapcard").length, goal: [...document.querySelectorAll('[data-k="svGoal"]')].map((x) => x.textContent), steps: document.querySelectorAll("section.step").length, wide: document.documentElement.scrollWidth > innerWidth }; });
  chk(m.screen === "setup" && m.mode === "survival" && m.sv === "tf", "서바이벌 카드 → 설정");
  chk(m.map === MAP && m.maps === 0 && m.steps <= 1, `맵 선택 단계 없음 · 단일 맵 (${m.map}, 맵 카드 ${m.maps}, 단계 ${m.steps})`);
  chk(m.goal.join("/") === "기지 파괴/점수전", `목표 줄: ${m.goal.join("/")}`);
  chk(!m.wide, "설정 화면 가로 넘침 없음");
  if (SHOTS) await page.screenshot({ path: path.join(OUT, "survival-setup.png") });
  await page.click('[data-k="svGoal"][data-v="score"]'); await page.waitForTimeout(300);
  await page.click('[data-a="start"]');
  await page.waitForFunction(() => window.__game.session && window.__game.session.mode, null, { timeout: 60000 });
  m = await page.evaluate(() => { const s = window.__game.session; return { id: s.mode.id, map: s.map.id, goal: s.mode.goal, bases: s.mode.bases.length, n: s.mode.fighters.map((f) => f.length) }; });
  chk(m.id === "svhunt" && m.map === MAP && m.goal === "score" && m.bases === 3, `시작: 모드 ${m.id} · 맵 ${m.map} · 목표 ${m.goal} · 기지 ${m.bases} · 인원 ${m.n}`);
  await page.evaluate(() => { const g = window.__game; g.frame = () => {}; g.ui.hide(); });
  await page.waitForTimeout(300);

  const mk = (cfg) => page.evaluate(async (cfg) => {
    const g = window.__game, { Session } = await import("/js/session.js");
    if (g.session) { g.session.dispose(); g.session = null; }
    if (cfg.q) g.q = cfg.q;
    const t0 = performance.now();
    g.session = new Session(g, Object.assign({ mode: "survival", variant: "tf", map: "sv_frontier", size: 4, role: "gunner", difficulty: "normal", bots: 0, time: 0, noDirector: true, dda: false }, cfg)); g.state = "play";
    return Math.round(performance.now() - t0);
  }, cfg);

  // ── 파일럿: 능력치·패시브가 실제 전투에 적용되는지 ──
  console.log("[파일럿]");
  await page.evaluate(async () => { const GP = await import("/js/garage.js"), C = await import("/js/config.js"); C.records.gp.pl = { xp: 99999, pt: { aim: 10, tough: 10, rec: 10, agi: 8 } }; C.records.gp = { ...C.records.gp }; });
  await mk({ goal: "bases", q: "med" });
  const pc = await page.evaluate(async () => {
    const GP = await import("/js/garage.js"), g = window.__game, s = g.session, c = s.mode.combat, p = c.player, o = {};
    o.lv = GP.pilotLv(); o.fair = c.pFair; o.L = { hp: c.L.hp, rate: c.L.rate, guard: c.L.guard, regen: c.L.regen, thrust: c.L.thrust };
    o.match = Math.abs(c.L.rate - GP.loadout().rate) < 1e-9;
    o.fairFn = GP.pilotFair({ net: {} }) === false && GP.pilotFair({ pvp: {} }) === false && GP.pilotFair({ mode: "pvp" }) === false && GP.pilotFair({ mode: "survival" }) === true;
    // 과부하 사격: 4연속 격추
    const dead = () => ({ pos: s.camera.position.clone(), name: "t", color: 0x888888, radius: 1, kind: "bot" });
    try { for (let i = 0; i < 4; i++) c._myKill(dead(), 1); } catch (e) { o.err = String(e.message); }
    o.overload = c.overUntil > s.time && c.overCd > s.time;
    // 불굴: 치명 피해를 한 번 버틴다 (90초에 한 번)
    p.hp = 10; p.shield = 0; p.invulnerable = false; p.spawnGodT = 0; p.dodgeT = 0;
    c.damage(p, 9999, null, p.pos); o.grit1 = p.alive && p.hp > 0;
    p.hp = 10; p.shield = 0; c.damage(p, 9999, null, p.pos); o.grit2 = !p.alive;
    return o;
  });
  chk(pc.lv === 20 && pc.fair && pc.match && pc.L.hp >= 0.149 && pc.L.rate > 0.1 && pc.L.guard < -0.07 && pc.L.regen >= 0.79 && pc.L.thrust > 0.03, `전투에 능력치 적용: ${JSON.stringify(pc.L)}`);
  chk(pc.fairFn, "대전(온라인·PvP)은 능력치 꺼짐 판정");
  chk(pc.overload && !pc.err, `과부하 사격(4연속 격추) 발동 ${pc.err || ""}`);
  chk(pc.grit1 && pc.grit2, "불굴: 첫 치명 피해는 버티고 재사용 대기 중에는 쓰러짐");

  // ── 2) 구조 ──
  console.log("[구조]");
  const ms = await mk({ goal: "bases", q: "med" });
  const st = await page.evaluate(async () => {
    const g = window.__game, s = g.session, m = s.mode, tf = s.map.tf, col = s.world.col, w = s.world, { MAPS } = await import("/js/maps/index.js");
    const V = (x, y, z) => new (m.bpos.constructor)(x, y, z), out = { badSp: [], badPad: [], badSite: [], near: [], unreach: [] };
    const A = (id) => { const B = MAPS[id].bounds; return B[0] * 2 * B[1] * 2; };
    out.area = +(A("sv_frontier") / A("tf_plaza")).toFixed(2);
    tf.spawns.forEach((L, t) => L.forEach((p, i) => { if (col.blocked(V(...p), 1.6)) out.badSp.push(`t${t}#${i}`); }));
    tf.pads.forEach((d, i) => { if (col.hitBy(V(...d.p), 1.2)) out.badPad.push(`${d.t}#${i}@${d.p.map((v) => v.toFixed(0))}`); });
    const N = m.nav, a0 = N.nearest(V(...tf.spawns[0][0])), b0 = tf.spawns[0][0];
    tf.sites.forEach(([x, z, deg], i) => {
      const gy = w.h(x, z), a = (deg * Math.PI) / 180; let bad = "";
      for (const y of [1.2, 3, 5, 7, 9.5]) if (col.blocked(V(x, gy + y, z), y < 2 ? 0.8 : 2.4)) bad += ` 코어y${y}`;
      for (const k of [-1, 1]) { const tx = x + Math.cos(a) * 6.6 * k, tz = z - Math.sin(a) * 6.6 * k; if (col.blocked(V(tx, w.h(tx, tz) + 2.4, tz), 1.5)) bad += ` 포탑${k}`; if (Math.abs(w.h(tx, tz) - gy) > 2.2) bad += ` 포탑높이${k}(${(w.h(tx, tz) - gy).toFixed(1)})`; }
      let slope = 0; for (const [dx, dz] of [[3, 0], [-3, 0], [0, 3], [0, -3]]) slope = Math.max(slope, Math.abs(w.h(x + dx, z + dz) - gy));
      if (slope > 0.9) bad += ` 기울기${slope.toFixed(1)}`;
      if (bad) out.badSite.push(`#${i}${bad}`);
      const d = Math.hypot(x - b0[0], z - b0[2]); if (d < 140) out.near.push(`#${i}:${d.toFixed(0)}m`);
      const e = N.nearest(V(x, gy + 6, z)); if (!N.find(a0, e) || !N.clear(N.pts[e], V(x, gy + 4, z), 1.2)) out.unreach.push(`#${i}`);
    });
    out.padsUnreach = tf.pads.filter((d) => !N.find(a0, N.nearest(V(...d.p)))).map((d) => d.t);
    out.enemy = !!N.find(a0, N.nearest(V(...tf.spawns[1][0])));
    const seen = new Set([a0]), q = [a0]; while (q.length) { const i = q.pop(); for (const [j] of N.adj[i]) if (!seen.has(j)) { seen.add(j); q.push(j); } }
    out.pts = N.pts.length; out.connected = +(seen.size / N.pts.length).toFixed(3);
    // 판마다 고르는 세 자리: 서로 95 m 이상 (200번 뽑아 최소 거리)
    let minGap = 1e9; for (let k = 0; k < 200; k++) { const P = m._pickSites(); for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) minGap = Math.min(minGap, Math.hypot(P[i][0] - P[j][0], P[i][1] - P[j][1])); }
    out.minGap = Math.round(minGap);
    return out;
  });
  console.log(`  세션 생성 ${ms}ms · 길찾기 점 ${st.pts} · 연결 비율 ${st.connected}`);
  chk(st.area >= 4.5 && st.area <= 5.5, `넓이: 팀 파이트 맵(폐허 광장)의 ${st.area}배`);
  chk(!st.badSp.length, `스폰 막힘 없음 ${st.badSp}`);
  chk(!st.badPad.length, `아이템 자리 막힘 없음 ${st.badPad}`);
  chk(!st.badSite.length, `기지 후보 9곳: 코어·포탑 자리 비어 있고 평탄 ${st.badSite.join(" |")}`);
  chk(!st.near.length, `기지 후보 모두 청팀 출격장에서 140 m 이상 ${st.near}`);
  chk(!st.unreach.length && !st.padsUnreach.length && st.enemy && st.connected > 0.9, `길찾기: 후보 자리 ${st.unreach.length ? "✗" + st.unreach : "모두 도달"} · 아이템 ${st.padsUnreach} · 적 출격장 ${st.enemy}`);
  chk(st.minGap >= 95, `고른 세 자리 사이 최소 ${st.minGap} m`);

  // ── 3) 기지 파괴 목표: 은폐 → 4 m 발견 → 파괴 → 승리 → 기록 ──
  console.log("[기지 파괴]");
  await mk({ goal: "bases", sites: [0, 2, 4] });
  const r3 = await page.evaluate(async () => {
    const g = window.__game, s = g.session, m = s.mode, c = m.combat, me = m.me, B = s.player.body, o = {};
    const { records } = await import("/js/config.js"); delete records[m.recKey];
    g.input.isHeld = () => false;
    const step = (n) => { for (let i = 0; i < n; i++) s.update(1 / 30); };
    const park = (x, y, z, n = 1) => { for (let i = 0; i < n; i++) { B.pos.set(x, y, z); B.vel.set(0, 0, 0); s.update(1 / 30); } };
    step(30 * 4);   // 카운트다운
    o.state = m.state;
    const cores = () => c.actors.filter((a) => a.kind === "core").length, turs = () => c.actors.filter((a) => a.kind === "turret").length;
    o.hidden = { cores: cores(), turrets: turs(), states: m.bases.map((b) => b.state).join(","), obj: m.missionObjective({}) === null };
    for (const a of m.fighters[1]) { a.respawns = false; if (a.alive) c.kill(a, null); }   // 방해 없이 기지만 본다
    for (const a of m.fighters[0]) if (a !== me) { a.respawns = false; if (a.alive) c.kill(a, null); }
    me.invulnerable = true;
    const b0 = m.bases[0];
    park(b0.x + 4.6, b0.gy + 0.6, b0.z, 20); o.at46 = b0.state;
    park(b0.x + 3.9, b0.gy + 0.6, b0.z, 2); o.at39 = b0.state; o.found = m.found; o.score1 = Math.round(me.score);
    o.midTargetable = b0.core.targetable; o.midInv = b0.core.invulnerable; o.midY = +(b0.core.ty - b0.core.model.position.y).toFixed(1);
    c.damage(b0.core, 9999, me); o.midAlive = b0.core.alive;   // 올라오는 중에는 맞지 않는다
    park(b0.x + 9, b0.gy + 6, b0.z, 60); o.up = b0.state; o.upTargetable = b0.core.targetable; o.lid = +b0.lids[0].position.x.toFixed(1); o.turrets = b0.turrets.length;
    o.obj = (m.missionObjective({}) || {}).label;
    o.others = m.bases.slice(1).map((b) => b.state).join(",");
    for (const b of m.bases) {
      if (b.state === "hidden") { park(b.x + 2, b.gy + 1, b.z, 2); park(b.x + 10, b.gy + 6, b.z, 60); }
      c.damage(b.core, 99999, me); step(3);
    }
    o.down = m.down; o.left = b0.turrets.length + c.actors.filter((a) => a.kind === "turret" && a.alive).length;
    step(90);
    o.done = m.state; o.res = s.result && { title: s.result.title, win: s.result.win, stars: s.result.stars, lines: s.result.lines.map((l) => `${l.label} ${l.value}`) };
    o.rec = records[m.recKey]; o.key = m.recKey; o.t = Math.round(m.time);
    return o;
  });
  chk(r3.hidden.cores === 0 && r3.hidden.turrets === 0 && r3.hidden.states === "hidden,hidden,hidden" && r3.hidden.obj, `시작: 기지 셋 모두 은폐 (코어 액터 ${r3.hidden.cores}, 목표 표시 없음)`);
  chk(r3.at46 === "hidden", `4.6 m: 그대로 (${r3.at46})`);
  chk(r3.at39 === "rise" && r3.found === 1 && r3.score1 >= 150, `3.9 m: 발견 (${r3.at39}, 발견 ${r3.found}, 점수 ${r3.score1})`);
  chk(!r3.midTargetable && r3.midInv && r3.midAlive && r3.midY > 5, `올라오는 중: 표적 아님 · 피해 없음 (아직 ${r3.midY} m 아래)`);
  chk(r3.up === "up" && r3.upTargetable && r3.lid > 4 && r3.turrets === 2 && r3.obj === "적 기지", `올라온 뒤: 공격 가능 · 포탑 ${r3.turrets} · 덮개 ${r3.lid} m 열림 · 목표 "${r3.obj}"`);
  chk(r3.others === "hidden,hidden", `나머지 둘은 계속 은폐 (${r3.others})`);
  chk(r3.down === 3 && r3.left === 0, `3곳 파괴 (${r3.down}) · 남은 포탑 ${r3.left}`);
  chk(r3.done === "done" && r3.res && r3.res.win === true, `승리 결과: ${r3.res ? r3.res.title + " ★" + r3.res.stars + " · " + r3.res.lines.join(" · ") : r3.done}`);
  chk(r3.rec > 0, `기록 저장 ${r3.key} = ${r3.rec}`);

  // 시간 초과 패배 (기지 파괴 목표)
  await mk({ goal: "bases", limit: 6 });
  const r3b = await page.evaluate(() => { const s = window.__game.session; for (let i = 0; i < 30 * 12 && s.mode.state !== "done"; i++) s.update(1 / 30); return { st: s.mode.state, win: s.result && s.result.win }; });
  chk(r3b.st === "done" && r3b.win === false, `기지 파괴 목표: 시간 초과 → 패배 (${r3b.st}, ${r3b.win})`);

  // ── 4) 점수전 ──
  console.log("[점수전]");
  await mk({ goal: "score", limit: 40, sites: [1, 3, 8] });
  const r4 = await page.evaluate(async () => {
    const g = window.__game, s = g.session, m = s.mode, c = m.combat, me = m.me, B = s.player.body;
    const { records } = await import("/js/config.js"); delete records[m.recKey];
    g.input.isHeld = () => false; me.invulnerable = true;
    const park = (x, y, z, n) => { for (let i = 0; i < n; i++) { B.pos.set(x, y, z); B.vel.set(0, 0, 0); s.update(1 / 30); } };
    for (let i = 0; i < 120; i++) s.update(1 / 30);
    const b = m.bases[0]; park(b.x + 1, b.gy + 1, b.z, 2); park(b.x + 12, b.gy + 8, b.z, 60); c.damage(b.core, 99999, me);
    let early = false;
    for (let i = 0; i < 30 * 60 && m.state !== "done"; i++) { s.update(1 / 30); if (m.state === "done" && m.time < m.limit - 0.5) early = true; }
    return { st: m.state, early, t: +m.time.toFixed(1), score: m.score.map(Math.round), my: Math.round(me.score), res: s.result && { title: s.result.title, win: s.result.win, lines: s.result.lines.map((l) => `${l.label} ${l.value}`) }, rec: records[m.recKey], key: m.recKey };
  });
  chk(r4.st === "done" && !r4.early && Math.abs(r4.t - 40) < 1, `제한 시간(40초로 줄여 시험)에 종료: ${r4.t}s`);
  chk(r4.score[0] >= 650 && r4.res && r4.res.win === (r4.score[0] > r4.score[1]), `팀 점수 ${r4.score.join(" : ")} → ${r4.res && r4.res.title} · ${r4.res && r4.res.lines.join(" · ")}`);
  chk(r4.rec === r4.my && r4.my >= 650, `기록 저장 ${r4.key} = ${r4.rec}`);

  // ── 5) AI 경기 (조종 없음, 150초) ──
  console.log("[AI 경기]");
  await mk({ goal: "score", limit: 150 });
  const r5 = await page.evaluate(() => {
    const g = window.__game, s = g.session, m = s.mode, c = m.combat; g.input.isHeld = () => false;
    let first = null, t = 0, worst = 0, sum = 0, n = 0, stuck = 0; const kills = [0, 0], orig = m._onKill.bind(m), last = new Map();
    m._onKill = (a, k) => { if (a.kind === "bot" || a.kind === "player") kills[a.team ? 0 : 1]++; return orig(a, k); };
    while (m.state !== "done" && t < 200) {
      const t0 = performance.now(); s.update(1 / 30); const d = performance.now() - t0; t += 1 / 30; if (t > 5) { worst = Math.max(worst, d); sum += d; n++; }
      if (first === null) for (const a of [...m.fighters[0], ...m.fighters[1]]) if (a.kind === "bot" && a.alive && a.ai.target && a.ai.los && a.ai.target.kind !== "core") { first = t; break; }
      if (Math.round(t * 30) % 300 === 0) for (const a of [...m.fighters[0], ...m.fighters[1]]) if (a.kind === "bot" && a.alive) { const p = last.get(a); if (p && p.distanceTo(a.pos) < 1.5) stuck++; last.set(a, a.pos.clone()); }
    }
    const spread = [...m.fighters[1]].filter((a) => a.alive).map((a) => Math.round(a.pos.x));
    return { st: m.state, first: first && +first.toFixed(1), kills, score: m.score.map(Math.round), avg: +(sum / n).toFixed(2), worst: +worst.toFixed(1), stuck, spread, found: m.found };
  });
  console.log(`  첫 교전 ${r5.first}s · 격추 청 ${r5.kills[0]} / 홍 ${r5.kills[1]} · 팀 점수 ${r5.score.join(" : ")} · 갱신 평균 ${r5.avg}ms 최대 ${r5.worst}ms · 10초 동안 제자리 ${r5.stuck}회`);
  chk(r5.st === "done", "경기가 끝까지 진행");
  chk(r5.first !== null && r5.first < 45, `첫 교전 ${r5.first}s (45초 안)`);
  chk(r5.kills[0] + r5.kills[1] >= 6, `격추 합 ${r5.kills[0] + r5.kills[1]} (6 이상)`);
  chk(r5.found === 0, "조종하지 않으면 기지는 발견되지 않는다 (AI 가 대신 찾지 않음)");

  // ── 6) 화질별 삼각형 · 드로콜 ──
  console.log("[성능]");
  for (const q of ["high", "med", "low"]) {
    const P = {};
    for (const id of [MAP, "tf_plaza"]) {
      await mk({ map: id, q });
      P[id] = await page.evaluate(() => { const g = window.__game, s = g.session; for (let i = 0; i < 150; i++) s.update(1 / 30); const inf = g.renderer.info; inf.autoReset = false; inf.reset(); s.render(); const o = { calls: inf.render.calls, tris: inf.render.triangles }; inf.autoReset = true; return o; });
    }
    console.log(`  화질 ${q}: 변경 지대 삼각형 ${P[MAP].tris.toLocaleString()} · 드로콜 ${P[MAP].calls}  |  폐허 광장 삼각형 ${P.tf_plaza.tris.toLocaleString()} · 드로콜 ${P.tf_plaza.calls}`);
    chk(P[MAP].calls <= P.tf_plaza.calls * 1.35 + 12, `드로콜이 작은 맵 수준 (${P[MAP].calls} vs ${P.tf_plaza.calls})`);
    if (q === "high") chk(P[MAP].tris < 330000, `높음 화질 삼각형 ${P[MAP].tris.toLocaleString()} < 330k`);
  }

  // ── 7) 스크린샷 ──
  if (SHOTS) {
    await mk({ goal: "bases", q: "high", sites: [0, 2, 6] });
    const snap = async (name, cam, pre) => {
      await page.evaluate(async ([cam, pre]) => { const g = window.__game, s = g.session; if (pre) await (0, eval)(`(${pre})`)(s); window.__game.ui.hide(); document.querySelectorAll('.overlay,.result,.modal').forEach((e) => { e.style.display = 'none'; }); s.debugCam = cam || null; s.update(1 / 30); s.render(); }, [cam, pre ? pre.toString() : null]);
      await page.waitForTimeout(300);
      await page.screenshot({ path: path.join(OUT, `survival-${name}.png`) }); console.log("  shot", name);
    };
    await page.evaluate(() => { const s = window.__game.session; window.__game.input.isHeld = () => false; for (let i = 0; i < 30 * 5; i++) s.update(1 / 30); s.mode.me.invulnerable = true; });
    await snap("map-over", { pos: [0, 330, -150], look: [0, 0, -12], fov: 62 });
    await snap("map-west", { pos: [-230, 80, -90], look: [-20, 0, 0], fov: 70 });
    await snap("map-east", { pos: [215, 70, 60], look: [60, 0, -40], fov: 70 });
    await snap("town", { pos: [-98, 44, -92], look: [-40, 6, -34], fov: 70 });
    await snap("canyon", { pos: [100, 54, -30], look: [120, 4, -100], fov: 70 });
    const park = (x, y, z, look, n) => `(s) => { const B = s.player.body, T = new (B.pos.constructor)(${look}); for (let i = 0; i < ${n}; i++) { B.pos.set(${x}, ${y}, ${z}); B.vel.set(0, 0, 0); B.quat.setFromRotationMatrix(new (s.camera.matrix.constructor)().lookAt(B.pos, T, s.camera.up)); s.update(1 / 30); } }`;
    // 기지 은폐 상태: 안뜰 덮개를 9 m 밖에서 (발견 전)
    await snap("base-hidden", null, park(-34, 4.5, -47.5, "-34, 0.4, -35", 8));
    await snap("base-hidden-far", { pos: [-34, 30, -64], look: [-34, 0, -35], fov: 60 });
    // 발견 순간: 4 m 안으로 들어가 덮개가 열리는 중
    await snap("base-found", { pos: [-34, 7, -50], look: [-34, 1.5, -35], fov: 70 }, park(-34, 2.2, -38.4, "-34, 1, -35", 18));
    await snap("base-up", null, park(-34, 6, -52, "-34, 5, -35", 50));
    await snap("base-bridge", { pos: [48, 2, -16], look: [22, -3, 0], fov: 70 });
    // 교전: 조종 없이 60초 흘린 뒤 내 시점
    await page.evaluate(() => { const s = window.__game.session, m = s.mode, B = s.player.body; for (let i = 0; i < 30 * 40; i++) { s.update(1 / 30); } const e = m.fighters[1].find((a) => a.alive) || m.fighters[1][0]; for (let i = 0; i < 40; i++) { B.pos.set(e.pos.x - 16, e.pos.y + 3, e.pos.z - 10); B.vel.set(0, 0, 0); B.quat.setFromRotationMatrix(new (s.camera.matrix.constructor)().lookAt(B.pos, e.pos, s.camera.up)); window.__game.input.isHeld = (k) => k === "fire"; s.update(1 / 30); } });
    await snap("fight", null);
  }

  console.log(errs.length ? `페이지 오류 ${errs.length}건:\n  ` + errs.slice(0, 8).join("\n  ") : "페이지 오류 0");
  if (errs.length) fails++;
  console.log(fails ? `실패 ${fails}건` : "survival ok");
  await b.close(); process.exit(fails ? 1 : 0);
})();
