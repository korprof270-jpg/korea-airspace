// 깃발뺏기 점검: 맵마다 경기를 열어 장소 7~9곳(막힘·진입로·하늘길·서로 떨어진 거리)·진영, 다음 장소 고르기(같은 곳 반복 없음·먼 곳),
//  줍기 → 운반 기체 격추 → 예고한 다른 장소 재등장, 세 팀 차례 귀환(1·2·3점, 새 깃발은 다른 장소), 시간 종료 점수 순위(들고 있는 깃발은 0점),
//  뒤집기(깃발 둘 3점 팀을 넷째 깃발 4점으로 이김), AI 만으로 약 60초 진행(깃발 사건·막힌 기체·순간 복귀·프레임 시간)과 페이지 오류를 보고한다
//  node tools/dev/ctf-check.cjs [맵id,맵id...] [--ai=60] [--shots] [--author]
//   --shots: 메뉴·경기 화면(점수판·이번 깃발 값)·득점 직후(다음 깃발 예고)·깃발 장소·운반 깃발 스크린숏 (1280×720, 800×380) → tools/dev/shots-ctf/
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
      const S = await import("/js/modes/ctfsites.js");
      const { Session } = await import("/js/session.js");
      const out = [], bad = [];
      const open = (diff = "normal") => { if (g.session) { g.session.dispose(); g.session = null; } const s = (g.session = new Session(g, { mode: "ctf", map: id, difficulty: diff, time: 300 })); g.state = "play"; return s; };
      const step = (s, sec) => { const n = Math.round(sec * 60); for (let i = 0; i < n; i++) s.update(1 / 60); };
      let s = open();
      const m = s.mode, w = s.world, col = w.col;
      // ① 장소·진영: 표의 장소 7~9곳이 모두 살아남았는지 · 막힘·진입로·하늘길 · 서로 떨어진 거리
      const want = m.sites.length, table = (S.SITES[id] || []).length;
      out.push(`sites ${want}/${table}: ` + m.sites.map((x) => `${x.name}(${x.kind})`).join(" · "));
      if (want < 7 || want > 9) bad.push(`장소 ${want}곳 (7~9곳이어야 함)`);
      if (want !== table) bad.push(`표 ${table}곳 중 ${table - want}곳이 확인에서 빠짐: ${(S.SITES[id] || []).filter((x) => !m.sites.find((y) => y.name === x.n)).map((x) => x.n).join(", ")}`);
      const tmp = []; for (let i = 0; i < 40; i++) tmp.push(new (m.flag.pos.constructor)()); tmp.n = 0;
      for (const st of m.sites) {
        if (col.blocked(st.pos, 1.5)) bad.push(`${st.name}: 깃발 자리 막힘`);
        const all = [st.top, ...st.path, st.pos];
        for (let i = 0; i < all.length - 1; i++) if (!col.visible(all[i], all[i + 1], 1)) bad.push(`${st.name}: 진입로 ${i} 구간 가림`);
        let okN = 0; for (const t of m.teams) if (m.nav.find(t.air, st.top, tmp)) okN++;
        if (okN < 8) bad.push(`${st.name}: 하늘길 연결 ${okN}/8`);
      }
      let minPair = 1e9, pairName = "";
      for (let i = 0; i < m.sites.length; i++) for (let j = i + 1; j < m.sites.length; j++) {
        const A = m.sites[i].pos, B = m.sites[j].pos, d = Math.hypot(A.x - B.x, A.z - B.z);
        if (d < minPair) { minPair = d; pairName = `${m.sites[i].name}↔${m.sites[j].name}`; }
      }
      const spreadMin = Math.max(18, w.size * 0.13);
      out.push(`spread: min pair ${minPair.toFixed(0)}m (기준 ${spreadMin.toFixed(0)}m, ${pairName})`);
      if (minPair < spreadMin) bad.push(`장소가 몰림: ${pairName} ${minPair.toFixed(0)}m`);
      for (const t of m.teams) { if (col.blocked(t.air, 2)) bad.push(`${t.name} 진영 상공 막힘`); if (Math.abs(t.home.x) > w.size - 14 || Math.abs(t.home.z) > w.size - 14) bad.push(`${t.name} 진영 경계 밖`); }
      const minBase = Math.min(...m.teams.flatMap((a, i) => m.teams.slice(i + 1).map((b2) => a.home.distanceTo(b2.home))));
      const siteBase = Math.min(...m.sites.flatMap((st) => m.teams.map((t) => Math.hypot(st.pos.x - t.home.x, st.pos.z - t.home.z))));
      out.push(`bases min gap ${minBase.toFixed(0)}m · nearest site↔base ${siteBase.toFixed(0)}m · nav ${m.nav.n}x${m.nav.n}`);
      // ①-2 다음 장소 고르기: 40번 바꿔도 같은 곳이 연달아 나오지 않고, 평균적으로 먼 곳을 고른다
      {
        let prev = m.sites[0], same = 0, dSum = 0, allSum = 0, n = 0;
        for (let k = 0; k < 40; k++) { const nx = S.pickSite(m.sites, prev); if (nx === prev) same++; dSum += nx.pos.distanceTo(prev.pos); prev = nx; }
        for (const a of m.sites) for (const b2 of m.sites) if (a !== b2) { allSum += a.pos.distanceTo(b2.pos); n++; }
        out.push(`pickSite x40: same-as-prev ${same} · avg jump ${(dSum / 40).toFixed(0)}m vs avg pair ${(allSum / n).toFixed(0)}m`);
        if (same) bad.push(`다음 장소가 같은 곳 ${same}번`);
        if (dSum / 40 < allSum / n) bad.push("다음 장소가 먼 곳을 고르지 않음");
      }
      step(s, 4);   // 카운트다운
      const F = m.flag, me = m.me, pl = s.player;
      // 시험 도우미: 살아 있는 그 팀 AI 로 깃발 줍기 (다른 기체가 먼저 주우면 놓게 하고 다시)
      const waitSite = (mm, ss) => { for (let i = 0; i < 200 && mm.flag.state !== "site"; i++) step(ss, 0.05); };
      const bot = (mm, k) => mm.teams[k].bots.find((b2) => b2.alive && b2.kind === "bot") || mm.teams[k].bots[0];
      const grab = (mm, ss, a) => {
        for (let k = 0; k < 6; k++) {
          waitSite(mm, ss);
          if (!a.alive) a.alive = true;
          if (a.isPlayer) { ss.player.body.pos.copy(mm.flag.pos); ss.player.body.vel.set(0, 0, 0); } else { a.pos.copy(mm.flag.pos); a.vel.set(0, 0, 0); }
          step(ss, 1 / 60);
          if (mm.flag.carrier === a) return true;
          if (mm.flag.carrier) mm._drop(mm.flag.carrier, null);
        }
        return false;
      };
      const bring = (mm, ss, a) => { const t = mm.teams[a.team]; if (a.isPlayer) { ss.player.body.pos.copy(t.air); ss.player.body.vel.set(0, 0, 0); } else { a.pos.copy(t.air); a.vel.set(0, 0, 0); } step(ss, 1 / 60); };
      // ② 줍기 → 격추 → 다른 장소에 재등장 (점수 없음)
      const site0 = F.site;
      if (!grab(m, s, me)) bad.push("줍기 실패"); else out.push(`pickup ok @ ${site0.name} (값 ${m.flagValue()}점)`);
      m.combat.kill(me, m.teams[1].bots[0]); step(s, 0.1);
      if (F.carrier) bad.push("격추 뒤에도 운반 중");
      const ann = F.next;
      step(s, 3);
      if (F.state !== "site") bad.push(`재등장 안 됨 (${F.state})`); else out.push(`respawn ok → ${F.site.name}${F.site === site0 ? " (같은 곳!)" : ""}${F.site === ann ? " (예고대로)" : " (예고와 다름!)"}`);
      if (F.site === site0) bad.push("같은 장소에 재등장");
      if (F.site !== ann) bad.push("예고한 장소와 다른 곳에 재등장");
      if (m.capN !== 0 || m.teams.some((t) => t.pts)) bad.push("격추로 점수가 생김");
      // ③ 세 팀이 차례로 귀환: 1점 · 2점 · 3점, 새 깃발은 매번 다른 장소(예고한 곳)에
      s = open(); const mC = s.mode; step(s, 4);
      const caps = [];
      for (const k of [1, 2, 3]) {
        const a = bot(mC, k), prevSite = mC.flag.site, val = mC.flagValue();
        if (!grab(mC, s, a)) { bad.push(`${k}팀 줍기 실패`); break; }
        bring(mC, s, a);
        const t = mC.teams[k];
        if (t.pts !== val || t.caps !== 1) bad.push(`${t.name} 귀환 점수 ${t.pts} (기대 ${val})`);
        if (mC.flag.state !== "wait" || !mC.flag.next) bad.push(`${t.name} 귀환 뒤 다음 깃발 예고 없음 (${mC.flag.state})`);
        const nx = mC.flag.next;
        if (nx === prevSite) bad.push("다음 깃발 예고가 같은 장소");
        step(s, 2.5);
        if (mC.flag.state !== "wait") bad.push(`3초 전에 새 깃발 (${mC.flag.state})`);
        step(s, 0.7);
        if (mC.flag.state === "site" && mC.flag.site === prevSite) bad.push(`새 깃발이 같은 장소 (${prevSite.name})`);
        caps.push(`${t.name}+${t.pts}@${prevSite.name}→${mC.flag.site ? mC.flag.site.name : "-"}`);
      }
      out.push(`3 captures: ${caps.join(" | ")} · next value ${mC.flagValue()}`);
      if (mC.flagValue() !== 4) bad.push(`세 번 귀환 뒤 깃발 값 ${mC.flagValue()} (기대 4)`);
      // ③-2 시간 종료: 점수 순위 (3팀 3점 > 2팀 2점 > 1팀 1점). 끝나는 순간 4팀이 깃발을 들고 있어도 점수 없음
      {
        const a4 = bot(mC, 4);
        if (!grab(mC, s, a4)) bad.push("4팀 줍기 실패");
        mC.time = mC.duration - 0.02; step(s, 0.1);
        const rk = mC.ranking().map((t) => `${t.short}${t.pts}`).join(" ");
        if (mC.state !== "done" || mC.winTeam !== 3 || mC.winHow !== "time") bad.push(`시간 종료 승리 실패 (${mC.winTeam}, ${mC.winHow}, ${mC.state})`);
        else out.push(`timeout ranking ok: ${rk} · winner ${mC.teams[mC.winTeam].name} · ${mC.result.title} · ${mC.result.sub} · board1 ${mC.result.board.rows[0].name} ${mC.result.board.rows[0].vals.join("/")}`);
        const r = mC.ranking();
        if (r[0].id !== 3 || r[1].id !== 2 || r[2].id !== 1) bad.push(`순위가 점수순이 아님: ${rk}`);
        if (mC.teams[4].pts) bad.push("시간 종료 순간 들고 있던 팀에 점수");
      }
      // ④ 뒤집기: 1팀이 1·2번째(3점), 2팀이 3번째(3점), 우리(나)가 4번째(4점) 깃발 하나로 1위
      s = open("hard"); const mB = s.mode; step(s, 4);
      for (const k of [1, 1, 2, 0]) {
        const a = k === 0 ? mB.me : bot(mB, k);
        if (k === 0 && !mB.me.alive) { mB.me.alive = true; }
        if (!grab(mB, s, a)) { bad.push(`뒤집기: ${k}팀 줍기 실패`); break; }
        bring(mB, s, a);
        step(s, 3.2);
      }
      mB.time = mB.duration - 0.02; step(s, 0.1);
      {
        const T = mB.teams, rk = mB.ranking().map((t) => `${t.short}${t.pts}(${t.caps})`).join(" ");
        if (T[0].pts !== 4 || T[1].pts !== 3 || T[1].caps !== 2 || T[2].pts !== 3) bad.push(`뒤집기 점수 이상: ${rk}`);
        if (mB.winTeam !== 0 || !mB.result || !mB.result.win) bad.push(`뒤집기 실패: winTeam ${mB.winTeam} · ${rk}`);
        else out.push(`comeback ok: ${rk} · ${mB.result.title} · ${mB.result.sub}`);
      }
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
      out.push(`AI ${AI_SEC}s: ${ms.toFixed(2)}ms/frame (worst ${worst.toFixed(1)}) · pickups ${st3.pickups} drops ${st3.drops} respawns ${st3.respawns} captures ${st3.captures} (pts ${m3.teams.map((t) => t.pts).join("/")}) · teleports ${st3.teleports} replans ${st3.replans} · stuck now ${stuck.length}${stuck.length ? " " + stuck.join(",") : ""} · nearest bot to flag ${far[0] ? far[0].toFixed(0) : "-"}m · state ${m3.state}`);
      out.push("  events: " + st3.events.slice(0, 14).join(" | "));
      if (m3.state === "done") bad.push("AI 60초 안에 경기가 끝남 (점수제: 시간 종료 전에는 끝나지 않아야 함)");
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
    // 점수판이 비어 보이지 않게: 앞서 깃발 셋이 귀환한 것처럼 (자팀 3 · 우리 2 · 황팀 1) → 이번 깃발 4점
    await page.evaluate(() => { const s = window.__game.session, m = s.mode; for (let i = 0; i < 60 * 9; i++) s.update(1 / 60); m.capN = 3; const T = m.teams; T[2].pts = 3; T[2].caps = 1; T[0].pts = 2; T[0].caps = 1; T[5].pts = 1; T[5].caps = 1; });
    await page.waitForTimeout(1500);
    await page.screenshot({ path: path.join(dir, `match-${vp.tag}.png`) });
    // 득점 직후: 내가 깃발을 들고 우리 진영에 닿는다 → 다음 깃발 예고(대기 중) 화면
    await page.evaluate(() => {
      const s = window.__game.session, m = s.mode, b = s.player.body;
      if (m.flag.state !== "site") { if (m.flag.carrier) m._drop(m.flag.carrier, null); m._placeFlag(m.flag.site); }
      b.pos.copy(m.flag.pos); b.vel.set(0, 0, 0); s.update(1 / 60);
      b.pos.copy(m.teams[0].air); b.vel.set(0, 0, 0); for (let i = 0; i < 100; i++) s.update(1 / 60);
    });
    await page.waitForTimeout(1200);
    await page.screenshot({ path: path.join(dir, `scored-${vp.tag}.png`) });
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
