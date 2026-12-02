// 깃발뺏기 점검: 맵마다 경기를 열어 장소·진영 도달 가능성, 줍기 → 운반 기체 격추 → 다른 장소 재등장, 귀환 승리, 시간 종료 승리,
//  AI 만으로 약 60초 진행(깃발 사건·막힌 기체·순간 복귀·프레임 시간)과 페이지 오류를 보고한다
//  node tools/dev/ctf-check.cjs [맵id,맵id...] [--ai=60] [--shots] [--author]
//   --shots: 메뉴·경기 화면·깃발 장소·운반 깃발 스크린숏 (1280×720, 800×380) → tools/dev/shots-ctf/
//   --author: 장소 후보(w.gaps 기반 자동 고르기)를 넓게 뽑아 출력 (ctfsites.js SITES 표를 손볼 때)
const { chromium } = require("playwright");
const path = require("path"), fs = require("fs");
const args = process.argv.slice(2);
const only = (args.find((a) => !a.startsWith("--")) || "").split(",").filter(Boolean);
const AI_SEC = +((args.find((a) => a.startsWith("--ai=")) || "--ai=60").slice(5));
const SHOTS = args.includes("--shots"), AUTHOR = args.includes("--author");
const URL = "http://localhost:8765/index.html";
const ARGS = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"];

async function boot(b, vp) {
  const page = await b.newPage({ viewport: vp });
  page.setDefaultTimeout(180000);
  const errs = []; page.on("pageerror", (e) => errs.push("PAGEERROR " + e.message + " " + (e.stack || "").split("\n")[1]));
  await page.goto(URL);
  await page.waitForFunction(() => !!window.__game, null, { timeout: 30000 });
  return { page, errs };
}

async function checks(b) {
  const { page, errs } = await boot(b, { width: 960, height: 540 });
  page.setDefaultTimeout(0);
  const maps = await page.evaluate(async () => { const S = await import("/js/modes/ctfsites.js"); return Object.keys(S.SITES); });
  const list = only.length ? maps.filter((m) => only.includes(m)) : maps;
  let fail = 0;
  for (const id of list) {
    const r = await page.evaluate(async ({ id, AI_SEC }) => {
      const g = window.__game; g.ui.hide(); g.frame = () => {};
      await import("/js/modes/ctf.js");
      const { Session } = await import("/js/session.js");
      const out = [], bad = [];
      const open = (diff = "normal") => { if (g.session) { g.session.dispose(); g.session = null; } const s = (g.session = new Session(g, { mode: "ctf", map: id, difficulty: diff, time: 300 })); g.state = "play"; return s; };
      const step = (s, sec) => { const n = Math.round(sec * 60); for (let i = 0; i < n; i++) s.update(1 / 60); };
      let s = open();
      const m = s.mode, w = s.world, col = w.col;
      // ① 장소·진영
      const want = m.sites.length;
      out.push(`sites ${want}: ` + m.sites.map((x) => `${x.name}(${x.kind})`).join(" · "));
      if (want < 2) bad.push("장소 2곳 미만");
      const tmp = []; for (let i = 0; i < 40; i++) tmp.push(new (m.flag.pos.constructor)()); tmp.n = 0;
      for (const st of m.sites) {
        if (col.blocked(st.pos, 1.5)) bad.push(`${st.name}: 깃발 자리 막힘`);
        const all = [st.top, ...st.path, st.pos];
        for (let i = 0; i < all.length - 1; i++) if (!col.visible(all[i], all[i + 1], 1)) bad.push(`${st.name}: 진입로 ${i} 구간 가림`);
        let okN = 0; for (const t of m.teams) if (m.nav.find(t.air, st.top, tmp)) okN++;
        if (okN < 8) bad.push(`${st.name}: 하늘길 연결 ${okN}/8`);
      }
      for (const t of m.teams) { if (col.blocked(t.air, 2)) bad.push(`${t.name} 진영 상공 막힘`); if (Math.abs(t.home.x) > w.size - 14 || Math.abs(t.home.z) > w.size - 14) bad.push(`${t.name} 진영 경계 밖`); }
      const minBase = Math.min(...m.teams.flatMap((a, i) => m.teams.slice(i + 1).map((b2) => a.home.distanceTo(b2.home))));
      out.push(`bases min gap ${minBase.toFixed(0)}m · nav ${m.nav.n}x${m.nav.n}`);
      step(s, 4);   // 카운트다운
      // ② 줍기 → 격추 → 다른 장소에 재등장
      const F = m.flag, me = m.me, pl = s.player;
      const site0 = F.site;
      pl.body.pos.copy(F.pos); pl.body.vel.set(0, 0, 0); step(s, 0.1);
      if (F.carrier !== me) bad.push("줍기 실패"); else out.push(`pickup ok @ ${site0.name}`);
      const killer = m.teams[1].bots[0];
      m.combat.kill(me, killer); step(s, 0.1);
      if (F.carrier) bad.push("격추 뒤에도 운반 중");
      step(s, 3);
      if (F.state !== "site") bad.push(`재등장 안 됨 (${F.state})`); else out.push(`respawn ok → ${F.site.name}${m.sites.length > 1 && F.site === site0 ? " (같은 곳!)" : ""}`);
      if (m.sites.length > 1 && F.site === site0) bad.push("같은 장소에 재등장");
      step(s, 3.5);   // 내 기체 재출격
      // ③ 귀환 승리 (그사이 AI 가 깃발을 가져갔으면 장소에 다시 세우고 시험한다)
      if (F.state !== "site") { if (F.carrier) m._drop(F.carrier, null); m._placeFlag(F.site); out.push("(AI 가 먼저 주움 → 다시 세움)"); }
      pl.body.pos.copy(F.pos); pl.body.vel.set(0, 0, 0); step(s, 0.1);
      if (F.carrier !== me) bad.push("두 번째 줍기 실패");
      pl.body.pos.copy(m.teams[0].air); pl.body.vel.set(0, 0, 0); step(s, 0.1);
      if (m.winTeam !== 0 || m.winHow !== "capture") bad.push(`귀환 승리 실패 (${m.winTeam}, ${m.winHow})`);
      step(s, 3);
      if (m.state !== "done" || !m.result || !m.result.win) bad.push("귀환 뒤 결과 없음"); else out.push(`capture win ok: ${m.result.title} · ${m.result.sub} · 1위 ${m.result.board.rows[0].name}`);
      // ④ 시간 종료 승리: 3팀이 들고 있을 때 시간이 다 되면
      s = open("hard"); const m2 = s.mode; step(s, 4);
      const b3 = m2.teams[3].bots[0]; b3.pos.copy(m2.flag.pos); step(s, 0.05);
      if (m2.flag.carrier !== b3) bad.push("AI 줍기 실패");
      m2.time = m2.duration - 0.02; step(s, 0.1);
      if (m2.winTeam !== 3 || m2.winHow !== "time") bad.push(`시간 종료 승리 실패 (${m2.winTeam}, ${m2.winHow})`); else out.push(`timeout win ok: ${m2.result.title} · ${m2.result.sub}`);
      // ④-2 들고 있다가 시간 종료 직전에 격추돼 깃발을 놓친 팀은 이기지 못한다
      s = open("hard"); const mL = s.mode; step(s, 4);
      const bL = mL.teams[4].bots[0]; bL.pos.copy(mL.flag.pos); step(s, 0.05);
      if (mL.flag.carrier !== bL) bad.push("AI 줍기 실패(②)"); else { mL.combat.kill(bL, null); step(s, 0.1); mL.time = mL.duration - 0.02; step(s, 0.1);
        if (mL.winTeam === 4) bad.push("놓친 팀이 시간 종료 승리함"); else out.push(`lost-before-timeout ok: winTeam ${mL.winTeam}`); }
      // ⑤ AI 만으로 진행 (내 기체는 진영에 떠 있다)
      s = open(); const m3 = s.mode; step(s, 4);
      s.player.frozen = true;
      const t0 = performance.now(), N = Math.round(AI_SEC * 60);
      let worst = 0;
      for (let i = 0; i < N; i++) { const a = performance.now(); s.update(1 / 60); const d = performance.now() - a; if (d > worst) worst = d; if (m3.state === "done") break; }
      const ms = (performance.now() - t0) / N;
      const st3 = m3.stats, stuck = [];
      for (const t of m3.teams) for (const b of t.bots) if (b.ctf && b.ctf.stuckN >= 3) stuck.push(b.name);
      const far = m3.teams.flatMap((t) => t.bots.filter((b) => b.ctf && b.alive).map((b) => b.pos.distanceTo(m3.flag.pos))).sort((a, b2) => a - b2);
      out.push(`AI ${AI_SEC}s: ${ms.toFixed(2)}ms/frame (worst ${worst.toFixed(1)}) · pickups ${st3.pickups} drops ${st3.drops} respawns ${st3.respawns} captures ${st3.captures} · teleports ${st3.teleports} replans ${st3.replans} · stuck now ${stuck.length}${stuck.length ? " " + stuck.join(",") : ""} · nearest bot to flag ${far[0] ? far[0].toFixed(0) : "-"}m · state ${m3.state}`);
      out.push("  events: " + st3.events.slice(0, 14).join(" | "));
      if (g.session) { g.session.dispose(); g.session = null; } g.state = "menu";
      return { out, bad };
    }, { id, AI_SEC });
    console.log(`== ${id} ${r.bad.length ? "FAIL" : "ok"}`);
    for (const l of r.out) console.log("  " + l);
    for (const l of r.bad) console.log("  !! " + l);
    if (r.bad.length) fail++;
  }
  console.log(`\nmaps ${list.length}, failed ${fail}`);
  console.log(errs.slice(0, 8).join("\n") || "no page errors");
  await page.close();
}

async function author(b) {
  const { page } = await boot(b, { width: 640, height: 360 });
  const out = await page.evaluate(async (only) => {
    const g = window.__game; g.ui.hide(); g.frame = () => {};
    const { MAP_LIST } = await import("/js/maps/index.js");
    const { World } = await import("/js/world.js");
    const S = await import("/js/modes/ctfsites.js");
    const res = [], r1 = (v) => Math.round(v * 10) / 10;
    for (const m of MAP_LIST) {
      if (only.length && !only.includes(m.id)) continue;
      const w = new World(m, "low", g.renderer);
      const L = S.autoSites(w, 10, [], { gap: 0.18, min: 2.5 });
      res.push(`${m.id} (size ${w.size}, want ${S.siteCount(w.size)})`);
      for (const s of L) res.push(`    { n: ${JSON.stringify(s.name)}, p: [${[s.pos.x, s.pos.y, s.pos.z].map(r1)}], path: [${s.path.map((q) => `[${[q.x, q.y, q.z].map(r1)}]`).join(", ")}] },  // ${s.kind} · 점수 ${s.score}`);
      w.dispose();
    }
    return res.join("\n");
  }, only);
  console.log(out);
  await page.close();
}

async function shots(b) {
  const dir = path.join(__dirname, "shots-ctf"); fs.mkdirSync(dir, { recursive: true });
  const map = only[0] || "canyon";
  for (const vp of [{ width: 1280, height: 720, tag: "1280" }, { width: 800, height: 380, tag: "phone" }]) {
    const { page, errs } = await boot(b, { width: vp.width, height: vp.height });
    // 메뉴: 게임 모드 → 깃발뺏기 설정 (처음 하는 사람 안내는 끈다)
    await page.evaluate(() => { const u = window.__game.ui; if (u.tut) u.tut.skipAll(); u._group = "game"; u.show("group"); });
    await page.waitForTimeout(900);
    await page.screenshot({ path: path.join(dir, `menu-group-${vp.tag}.png`) });
    await page.evaluate(() => window.__game.ui.a_sub("ctf"));
    await page.waitForTimeout(900);
    await page.screenshot({ path: path.join(dir, `menu-setup-${vp.tag}.png`) });
    // 경기 시작
    await page.evaluate((map) => { const g = window.__game; g.ui.sel.map = map; g.ui._persist && g.ui._persist(); g.startSession({ mode: "ctf", map, difficulty: "normal", time: 300 }); }, map);
    // 소프트웨어 렌더링은 느리므로 카운트다운·초반 몇 초는 직접 갱신해 넘긴다
    await page.waitForFunction(() => !!(window.__game.session && window.__game.session.mode.flag), null, { timeout: 240000, polling: 500 });
    await page.evaluate(() => { const s = window.__game.session; for (let i = 0; i < 60 * 9; i++) s.update(1 / 60); });
    await page.waitForTimeout(1500);
    await page.screenshot({ path: path.join(dir, `match-${vp.tag}.png`) });
    // 깃발 장소: 진입로 첫 점에서 깃발을 바라본다 (3인칭)
    await page.evaluate(() => {
      const s = window.__game.session, m = s.mode;
      if (m.flag.state !== "site") { if (m.flag.carrier) m._drop(m.flag.carrier, null); m._placeFlag(m.flag.site); }
      const st = m.flag.site, A = st.path[st.path.length - 1];
      s.player.camMode = "chase";
      s.player.body.pos.copy(A).lerp(st.pos, 0.25); s.player.body.vel.set(0, 0, 0);
      s.player.body.heading = Math.atan2(-(st.pos.x - A.x), -(st.pos.z - A.z));
      s.player.frozen = true;
    });
    await page.waitForTimeout(1500);
    await page.screenshot({ path: path.join(dir, `site-${vp.tag}.png`) });
    // 운반: 깃발을 줍고 3인칭으로
    await page.evaluate(() => { const s = window.__game.session, m = s.mode; s.player.frozen = false; if (m.flag.state !== "site") { if (m.flag.carrier) m._drop(m.flag.carrier, null); m._placeFlag(m.flag.site); } s.player.body.pos.copy(m.flag.pos); s.update(1 / 60); s.player.body.pos.y += 5; s.player.body.vel.set(0, 0, 0); for (let i = 0; i < 20; i++) s.update(1 / 60); });
    await page.waitForTimeout(1500);
    await page.screenshot({ path: path.join(dir, `carry-${vp.tag}.png`) });
    console.log(`shots ${vp.tag}: ${errs.slice(0, 4).join(" | ") || "no page errors"}`);
    await page.close();
  }
}

(async () => {
  const b = await chromium.launch({ args: ARGS });
  try {
    if (AUTHOR) await author(b);
    else if (SHOTS) await shots(b);
    else await checks(b);
  } finally { await b.close(); }
})();
