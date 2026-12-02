// 드론 태그 점검: 두 방식 15단계를 모두 띄워 보고(코인이 충돌체 밖인지·몇 개 놓였는지), 코인 먹기·추격 드론 접촉·역습 코어·입금·격추 시 코인 떨어뜨리기·봇 수집·단계 완료와 잠금 해제를 흉내 낸다
//  node tools/dev/dronetag-check.cjs [shots]   (dev 서버 http://localhost:8765 가 sim/ 을 보여 주고 있어야 한다)
//  shots: 메뉴 격자·두 방식 플레이 화면을 800×380 · 1280×720 으로 찍어 tools/dev/shots/ 에 저장
const { chromium } = require("playwright");
const path = require("path"), fs = require("fs");
const ARGS = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"];
const URL = "http://localhost:8765/index.html";

async function open(b, vp) {
  const page = await b.newPage({ viewport: vp });
  const errs = [];
  page.on("pageerror", (e) => errs.push("PAGEERROR " + e.message + " " + (e.stack || "").split("\n").slice(1, 3).join(" | ")));
  await page.goto(URL);
  await page.waitForFunction(() => !!window.__game, null, { timeout: 30000 });
  return { page, errs };
}

async function checks(b) {
  const { page, errs } = await open(b, { width: 960, height: 540 });
  const out = await page.evaluate(async () => {
    const g = window.__game; g.ui.hide(); g.frame = () => {};
    const { Session } = await import("/js/session.js");
    const TL = await import("/js/modes/taglevels.js");
    const log = [], bad = [];
    const ok = (c, m) => { if (!c) bad.push(m); return c; };
    const mk = (v, n) => { if (g.session) { g.session.dispose(); g.session = null; } const L = (v === "pac" ? TL.PAC : TL.TEAM)[n - 1]; g.lastCfg = { mode: "dronetag", map: L.map, tagVar: v, tagLevel: n, difficulty: "normal" }; const s = (g.session = new Session(g, g.lastCfg)); g.state = "play"; return s; };
    const run = (s, n) => { for (let k = 0; k < n; k++) s.update(1 / 60); };
    const toRun = (s) => { for (let k = 0; k < 400 && s.mode.state !== "run"; k++) s.update(1 / 60); };
    // ── 1. 모든 단계 띄우기 ──
    for (const v of ["pac", "team"]) for (let n = 1; n <= 15; n++) {
      const t0 = performance.now();
      try {
        const s = mk(v, n), m = s.mode, w = s.world, C = m.coins, L = (v === "pac" ? TL.PAC : TL.TEAM)[n - 1];
        toRun(s); run(s, 60); s.render();
        let blocked = 0, act = 0;
        const p = new (s.player.body.pos.constructor)();
        for (let i = 0; i < C.max; i++) if (C.act[i]) { act++; C.pos(i, p); if (w.col.blocked(p, 1.0)) blocked++; }
        const want = v === "pac" ? L.coins : L.coins;
        ok(blocked === 0, `${v}${n}: 충돌체 속 코인 ${blocked}`);
        ok(act >= want * 0.8, `${v}${n}: 코인 ${act} / ${want}`);
        let extra = "";
        if (v === "pac") {
          const cb = m.cores.filter((c) => w.col.blocked(c.pos, 1.5)).length, hb = m.chasers.filter((c) => w.col.blocked(c.home, 1.3)).length;
          ok(cb === 0 && hb === 0, `${v}${n}: 막힌 코어 ${cb} · 막힌 추격 드론 집 ${hb}`);
          ok(m.chasers.length === L.chasers.length && m.cores.length === L.cores, `${v}${n}: 추격 드론·코어 수`);
          extra = `chasers ${m.chasers.length} cores ${m.cores.length} kinds ${JSON.stringify(m.kinds)}`;
        } else {
          const bots = m.combat.actors.filter((a) => a.kind === "bot").length;
          ok(bots === 9, `${v}${n}: 봇 ${bots}`);
          const kinds = m.spots.reduce((o, q) => ((o[q.kind] = (o[q.kind] || 0) + 1), o), {});
          extra = `bots ${bots} spots ${m.spots.length} hot ${m.hot.length} kinds ${JSON.stringify(kinds)}`;
        }
        log.push(`${v} ${String(n).padStart(2)} ${L.map.padEnd(9)} coins ${act}/${want} blocked ${blocked} ${extra} ${Math.round(performance.now() - t0)}ms`);
      } catch (e) { bad.push(`${v}${n}: ${e.message} ${e.stack.split("\n")[1]}`); }
    }
    // ── 2. 팩맨식: 코인 · 역습 코어 · 격파 · 접촉 · 완료와 잠금 해제 ──
    {
      const s = mk("pac", 1), m = s.mode, b = s.player.body, C = m.coins;
      toRun(s);
      m.chasers.forEach((c) => { c.state = "wait"; c.t = 999; });   // 흉내 내는 동안 추격 드론은 집에서 대기
      const i0 = C.nearest(b.pos.x, b.pos.y, b.pos.z), n0 = C.n, sc0 = m.score;
      C.pos(i0, b.pos); b.vel.set(0, 0, 0); run(s, 2);
      ok(C.n < n0 && m.score > sc0, "pac: 코인 먹기");
      log.push(`pac 코인 먹기: ${n0} → ${C.n}, 점수 ${sc0} → ${m.score}`);
      const core = m.cores[0]; b.pos.copy(core.pos); b.vel.set(0, 0, 0); run(s, 2);
      ok(m.fright > 0 && !core.on, "pac: 역습 코어");
      const ch = m.chasers[0]; ch.state = "fright"; ch.pos.copy(b.pos); run(s, 2);
      ok(ch.state === "dead" && m.eaten === 1, "pac: 역습 중 추격 드론 격파");
      log.push(`pac 역습 코어: fright ${m.fright.toFixed(1)}s, 격파 ${m.eaten}, 상태 ${ch.state}`);
      m.fright = 0; m.inv = 0; const lv0 = m.lives, c2 = m.chasers.find((c) => c.state !== "dead") || ch;
      c2.state = "hunt"; c2.t = 0; c2.pos.copy(b.pos); run(s, 1);
      ok(m.lives === lv0 - 1 && m.inv > 0, "pac: 추격 드론 접촉 → 목숨 -1");
      log.push(`pac 접촉: 목숨 ${lv0} → ${m.lives}, 보호 ${m.inv.toFixed(1)}s`);
      m.chasers.forEach((c) => { c.state = "wait"; c.t = 999; });
      m.inv = 999;
      const P = new (b.pos.constructor)();
      for (let guard = 0; guard < 300 && m.state === "run"; guard++) { const i = C.nearest(b.pos.x, b.pos.y, b.pos.z); if (i < 0) break; C.pos(i, P); b.pos.copy(P); b.vel.set(0, 0, 0); run(s, 1); }
      ok(m.state === "done" && m.result && m.result.win, "pac: 단계 완료");
      run(s, 100);
      ok(TL.tagStars("pac", 1) >= 1 && TL.tagUnlocked("pac", 2), "pac: 2단계 잠금 해제");
      const html = document.getElementById("ui").innerHTML;
      ok(html.includes('data-a="tagnext"'), "pac: 결과 화면 다음 단계 버튼");
      log.push(`pac 완료: ${m.result.title} 별 ${m.result.stars} 점수 ${m.score} · tagB:1=${TL.tagStars("pac", 1)} · 2단계 열림 ${TL.tagUnlocked("pac", 2)} · 3단계 잠김 ${!TL.tagUnlocked("pac", 3)} · 결과 버튼 ${html.includes('data-a="tagnext"')}`);
      g.ui.hide();
    }
    // ── 3. 팀 쟁탈: 코인 · 입금 · 격추 시 떨어뜨리기 · 봇 수집·입금 · 완료와 잠금 해제 ──
    {
      const s = mk("team", 1), m = s.mode, me = m.me, b = s.player.body, C = m.coins, c = m.combat;
      toRun(s);
      const i0 = C.nearest(b.pos.x, b.pos.y, b.pos.z); C.pos(i0, b.pos); b.vel.set(0, 0, 0); run(s, 2);
      ok(me.tagCarry >= 1, "team: 코인 먹기 → 운반 중");
      const carry = me.tagCarry, t0 = m.team[0];
      b.pos.copy(m.padGoal[0]); b.vel.set(0, 0, 0); run(s, 2);
      ok(m.team[0] === t0 + carry && me.tagCarry === 0, "team: 기지 입금");
      log.push(`team 먹기·입금: 운반 ${carry} → 팀 점수 ${t0} → ${m.team[0]}`);
      // 격추되면 떨어뜨림 (나 · 적 봇)
      const n0 = C.n; me.tagCarry = 7; const foe = c.actors.find((a) => a.kind === "bot" && a.team === 1);
      c.kill(me, foe); run(s, 1);
      let dropped = 0, dv = 0; for (let i = 0; i < C.max; i++) if (C.act[i] && C.tag[i] === 1) { dropped++; dv += C.val[i]; }
      ok(me.tagCarry === 0 && dv === 7, "team: 내가 격추되면 코인 7 떨어뜨림");
      log.push(`team 격추 떨어뜨리기: 코인 ${n0} → ${C.n} (떨어진 무더기 ${dropped}개, 합계 ${dv})`);
      foe.tagCarry = 3; foe.pos.set(m.mid.x, s.world.h(m.mid.x, m.mid.z) + 12, m.mid.z); c.kill(foe, null); run(s, 1);
      dv = 0; for (let i = 0; i < C.max; i++) if (C.act[i] && C.tag[i] === 1) dv += C.val[i];
      ok(dv === 10, "team: 적 봇도 떨어뜨림");
      // 봇이 실제로 코인을 모아 입금하는지: 60초
      for (let k = 0; k < 60 * 60; k++) s.update(1 / 60);
      const carryNow = c.actors.filter((a) => a.kind === "bot").map((a) => `${a.team ? "적" : "아"}${a.tagCarry}`).join(" ");
      ok(m.team[1] > 0 && m.team[0] - t0 - 0 >= 0, "team: 봇 입금");
      log.push(`team 60초 뒤: 팀 점수 아군 ${m.team[0]} : 적군 ${m.team[1]} · 봇 운반 [${carryNow}] · 남은 코인 ${C.n} · 큰 코인 ${m.big >= 0 ? "있음 (" + m.bigName + ")" : "없음"}`);
      m.team[0] = m.team[1] + 20; m.time = m.duration; run(s, 2);
      ok(m.state === "done" && m.result.win, "team: 시간 종료 승리");
      run(s, 100);
      ok(TL.tagStars("team", 1) >= 1 && TL.tagUnlocked("team", 2), "team: 2단계 잠금 해제");
      log.push(`team 완료: ${m.result.title} 별 ${m.result.stars} · tagA:1=${TL.tagStars("team", 1)} · 2단계 열림 ${TL.tagUnlocked("team", 2)}`);
      g.ui.hide();
    }
    if (g.session) { g.session.dispose(); g.session = null; }
    g.state = "menu";
    // 메뉴: 격자에 2단계가 열려 보이는지
    g.ui.sel.mode = "tag"; g.ui.sel.tagVar = "pac"; g.ui._group = "game"; g.ui.show("setup");
    const cells = [...document.querySelectorAll(".tlv")];
    ok(cells.length === 15 && !cells[1].disabled && cells[2].disabled, "menu: 격자 15칸 · 2단계 열림 · 3단계 잠김");
    log.push(`menu: 칸 ${cells.length}, 2단계 열림 ${!cells[1].disabled}, 3단계 잠김 ${cells[2].disabled}`);
    g.ui.show("main");
    return `${log.join("\n")}\n── 실패 ${bad.length}\n${bad.join("\n")}`;
  });
  await page.waitForTimeout(500);
  console.log(out);
  console.log(errs.slice(0, 8).join("\n") || "no page errors");
  await page.close();
}

async function shots(b) {
  const dir = path.join(__dirname, "shots"); fs.mkdirSync(dir, { recursive: true });
  for (const vp of [{ width: 800, height: 380 }, { width: 1280, height: 720 }]) {
    const { page, errs } = await open(b, vp);
    const tag = `${vp.width}x${vp.height}`;
    await page.evaluate(() => { const ui = window.__game.ui; ui.sel.mode = "tag"; ui.sel.tagVar = "team"; ui._group = "game"; ui.show("group"); });
    await page.waitForTimeout(800); await page.screenshot({ path: path.join(dir, `tag-group-${tag}.png`) });
    await page.evaluate(() => { const ui = window.__game.ui; ui.show("setup"); });
    await page.waitForTimeout(900); await page.screenshot({ path: path.join(dir, `tag-menu-${tag}.png`) });
    await page.evaluate(() => { const el = document.querySelector('[data-step="2"]'); if (el) el.scrollIntoView(); });
    await page.waitForTimeout(400); await page.screenshot({ path: path.join(dir, `tag-grid-${tag}.png`) });
    // 플레이 화면: 소프트웨어 렌더러는 매우 느리므로 게임 루프를 멈추고 직접 갱신한 뒤 한 장씩 그린다
    await page.evaluate(() => { const g = window.__game; g.ui.hide(); g.frame = () => {}; });
    for (const [v, n] of [["pac", 3], ["team", 2]]) {
      await page.evaluate(async ([v, n]) => {
        const g = window.__game, M = await import("/js/modes/taglevels.js"), { Session } = await import("/js/session.js");
        if (g.session) { g.session.dispose(); g.session = null; }
        const L = (v === "pac" ? M.PAC : M.TEAM)[n - 1];
        g.lastCfg = { mode: "dronetag", map: L.map, tagVar: v, tagLevel: n, difficulty: "normal" };
        const s = (g.session = new Session(g, g.lastCfg)); g.state = "play"; g.dt = 1 / 60;
        s.resize(innerWidth, innerHeight);
        for (let k = 0; k < 400 && s.mode.state !== "run"; k++) s.update(1 / 60);
        for (let k = 0; k < (v === "team" ? 900 : 60); k++) s.update(1 / 60);   // 팀: 15초 진행 (봇이 흩어져 코인을 줍는 중)
        const m = s.mode, b = s.player.body, C = m.coins, p = b.pos.clone();
        if (m.chasers) { m.inv = 999; m.chasers.forEach((c, i) => { c.state = "hunt"; c.pos.set(b.pos.x + 8 + i * 5, b.pos.y + 3, b.pos.z - 24); }); }
        const i = C.nearest(p.x, p.y, p.z);
        if (i >= 0) {
          const q = C.pos(i, p.clone()), dx = q.x - b.pos.x, dz = q.z - b.pos.z, d = Math.hypot(dx, dz) || 1, st = q.clone();
          st.x -= dx / d * 10; st.z -= dz / d * 10; st.y = q.y + 1.5;
          s.player.respawn(st, Math.atan2(dx, dz) + Math.PI);
        }
        for (let k = 0; k < 20; k++) s.update(1 / 60);
        g.hud.toasts.length = 0; g.hud.feedLines.length = 0;   // 앞 화면에서 남은 알림 지우기
        s.render();
      }, [v, n]);
      await page.screenshot({ path: path.join(dir, `tag-${v}-${tag}.png`) });
      if (v === "pac") {   // 역습 중 모습
        await page.evaluate(() => { const s = window.__game.session, m = s.mode, b = s.player.body; const p = b.pos.clone(); b.pos.copy(m.cores[0].pos); s.update(1 / 60); s.player.respawn(p, b.heading); m.chasers.forEach((c, i) => { c.pos.set(p.x + 6 + i * 5, p.y + 2, p.z - 18); }); for (let k = 0; k < 30; k++) s.update(1 / 60); s.render(); });
        await page.screenshot({ path: path.join(dir, `tag-pac-fright-${tag}.png`) });
      }
    }
    await page.evaluate(() => { const g = window.__game; if (g.session) { g.session.dispose(); g.session = null; } g.state = "menu"; });
    console.log(tag, errs.slice(0, 5).join("\n") || "no page errors");
    await page.close();
  }
  console.log("shots →", dir);
}

(async () => {
  const b = await chromium.launch({ args: ARGS });
  try {
    if (process.argv.includes("shots")) await shots(b);
    else await checks(b);
  } finally { await b.close(); }
})();
