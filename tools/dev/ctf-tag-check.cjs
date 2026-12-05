// 깃발뺏기 · 드론 태그(링 점령전) 점검 — 전용 맵 4곳(ctf_ridge · ctf_yard · tag_nexus · tag_roofs)
//  1) 맵 점검: 맵마다 높음·보통 품질로 열어 삼각형 수 · 그리기 호출, 출격·깃발·링 자리가 벽 속이 아닌지, 하늘길 내비로 깃발·링까지 길이 있는지
//  2) 경기 점검: 사람 대신 '길잡이 따라 목표로 가는 스크립트 플레이어' + AI 로 판 전체를 돌려 점수 진행·귀환/되찾기/링 뺏기·첫 교전 시간·격추·판 길이·
//     페이지 오류, 목표 순환(깃발 훔침 → 되찾음 · 링 점령), 승패, 기록 저장을 확인
//  3) --shots: 경기장 전경 · 플레이어 시점(arena-*.png), HUD 가 보이는 경기 화면(ctf-*.png · tag-*.png; 휴대폰 844×390 터치 · 데스크톱 1280×720)
//  node tools/dev/ctf-tag-check.cjs [--vp=phone|desktop(스크린숏 크기만)] [--maps] [--play] [--shots] [--only=맵id,..] [--sec=N(경기당 시뮬레이션 최대 초)]   (아무것도 안 주면 --maps --play)
const { chromium } = require("playwright");
const path = require("path"), fs = require("fs");
const args = process.argv.slice(2);
const flag = (n) => args.includes("--" + n), opt = (n, d) => { const a = args.find((x) => x.startsWith(`--${n}=`)); return a ? a.slice(n.length + 3) : d; };
const ALL = ["ctf_ridge", "ctf_yard", "tag_nexus", "tag_roofs"];
const only = opt("only", "").split(",").filter(Boolean), MAPS = only.length ? ALL.filter((m) => only.includes(m)) : ALL;
const SEC = +opt("sec", 330);
const DO_SHOTS = flag("shots"), DO_MAPS = flag("maps") || (!DO_SHOTS && !flag("play")), DO_PLAY = flag("play") || (!DO_SHOTS && !flag("maps"));
const URL = "http://localhost:8765/index.html";
const ARGS = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"];
const SHOT_DIR = path.join(__dirname, "shots");
let fails = 0; const bad = (m) => { fails++; console.log("  FAIL " + m); };

async function boot(b, vp, o = {}) {
  const ctx = await b.newContext({ viewport: vp, hasTouch: !!o.touch, isMobile: !!o.touch, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  page.setDefaultTimeout(0);
  const errs = []; page.on("pageerror", (e) => errs.push("PAGEERROR " + e.message + " " + (e.stack || "").split("\n")[1]));
  await page.goto(URL);
  await page.waitForFunction(() => !!window.__game, null, { timeout: 60000 });
  return { page, errs, ctx };
}
const modeOf = (id) => (id.startsWith("ctf") ? "ctf" : "dronetag");

// ── 1) 맵 점검 ──
async function mapChecks(b) {
  const { page, errs } = await boot(b, { width: 960, height: 540 });
  for (const id of MAPS) {
    for (const q of ["high", "med"]) {
      const r = await page.evaluate(async ({ id, q, mode }) => {
        const g = window.__game; g.ui.hide(); g.frame = () => {};
        await import("/js/modes/ctf.js"); await import("/js/modes/dronetag.js");
        const { settings } = await import("/js/config.js"); settings.quality = q; g.applyQuality();
        const { Session } = await import("/js/session.js");
        if (g.session) { g.session.dispose(); g.session = null; }
        const t0 = performance.now();
        const cfg = mode === "ctf" ? { mode, map: id, difficulty: "normal", role: "scout" } : { mode, map: id, tagVar: "team", tagLevel: 1 };
        const s = (g.session = new Session(g, cfg)); g.state = "play";
        const bt = Math.round(performance.now() - t0), m = s.mode, w = s.world;
        for (let i = 0; i < 400 && m.state !== "run"; i++) s.update(1 / 30);
        for (let i = 0; i < 10; i++) s.update(1 / 30);
        const info = g.renderer.info; info.autoReset = false; info.reset(); s.render(); const eye = { calls: info.render.calls, tris: info.render.triangles };
        // 전경에서 본 최대치 (공중 높은 곳)
        s.debugCam = { pos: [0, 150, mode === "ctf" ? -10 : -10], look: [0, 0, 0], fov: 70 }; s.update(1 / 30);
        info.reset(); s.render(); const top = { calls: info.render.calls, tris: info.render.triangles }; info.autoReset = true; s.debugCam = null;
        const V = (a) => ({ x: a.x, y: a.y, z: a.z });
        const spots = [], P = (name, p) => spots.push({ name, p: V(p), blocked: w.col.blocked(p, 1.6) });
        const reach = [];
        const nav = m.nav, path = []; for (let i = 0; i < 24; i++) path.push(new (m.me.pos.constructor)()); path.n = 0;
        const tryPath = (name, a, b2) => { const ok = nav.find(a, b2, path); const last = path[path.n - 1]; reach.push({ name, ok, n: path.n, end: last ? last.distanceTo(b2) : -1 }); };
        if (mode === "ctf") {
          for (const B of m.bases) {
            B.spawns.forEach((p, i) => P(`b${B.t}.spawn${i}`, p)); B.fwd.forEach((p, i) => P(`b${B.t}.fwd${i}`, p)); B.nest.forEach((p, i) => P(`b${B.t}.nest${i}(+2.5m: 포탑은 바닥 위)`, { x: p.x, y: p.y + 2.5, z: p.z }));
            P(`b${B.t}.pick`, B.pick); P(`b${B.t}.appr`, B.appr);
          }
          for (let t = 0; t < 2; t++) { tryPath(`spawn${t}→enemy flag`, m.bases[t].spawns[1], m.bases[1 - t].pick); tryPath(`enemy flag→home${t}`, m.bases[1 - t].pick, m.bases[t].pick); tryPath(`fwd${t}→enemy flag`, m.bases[t].fwd[0], m.bases[1 - t].pick); }
        } else {
          for (let t = 0; t < 2; t++) m.homes[t].sp.forEach((p, i) => P(`team${t}.spawn${i}`, p));
          for (const z of m.Z) for (const p of z.cyc) P(`ring${z.i}.p`, p);
          for (let t = 0; t < 2; t++) for (const z of m.Z) for (const p of z.cyc) tryPath(`team${t}.spawn→ring${z.i}`, m.homes[t].sp[2], p);
        }
        return { bt, q: w.quality, real: w.real, eye, top, spots: spots.filter((x) => x.blocked), nSpots: spots.length, reach };
      }, { id, q, mode: modeOf(id) });
      const perf = `HIGH/MED 삼각형·호출`;
      console.log(`${id} [${q}] build ${r.bt}ms quality=${r.q} real=${r.real || "-"} · 플레이어 시점 ${r.eye.tris} tris / ${r.eye.calls} calls · 전경 ${r.top.tris} tris / ${r.top.calls} calls (${perf})`);
      if (r.spots.length) bad(`${id} [${q}] 벽 속 자리 ${r.spots.map((x) => x.name).join(", ")}`);
      const nr = r.reach.filter((x) => !x.ok || x.end > 4);
      if (nr.length) bad(`${id} [${q}] 길 없음 ${nr.map((x) => `${x.name}(ok=${x.ok}, end ${x.end.toFixed(1)}m)`).join(", ")}`);
      if (q === "high" && r.top.tris > 250000) bad(`${id} 높음 삼각형 ${r.top.tris} > 250000`);
    }
    // 맵 선택 목록: 전용 맵은 다른 모드에 안 나온다
  }
  const lst = await page.evaluate(async () => { const M = await import("/js/maps/index.js"); return { list: M.MAP_LIST.map((m) => m.id), all: Object.keys(M.MAPS) }; });
  for (const id of ALL) { if (lst.list.includes(id)) bad(`${id} 이 일반 맵 목록에 보임`); if (!lst.all.includes(id)) bad(`${id} 이 MAPS 에 없음`); }
  console.log(errs.slice(0, 4).join("\n") || "맵 점검: 페이지 오류 없음");
  await page.close();
}

// ── 2) 경기 점검 ──
async function playOne(page, cfg, sec) {
  return page.evaluate(async ({ cfg, sec }) => {
    const g = window.__game; g.ui.hide(); g.frame = () => {};
    await import("/js/modes/ctf.js"); await import("/js/modes/dronetag.js");
    const { Session } = await import("/js/session.js"); const C = await import("/js/config.js");
    if (g.session) { g.session.dispose(); g.session = null; }
    const rec0 = JSON.stringify(Object.fromEntries(Object.entries(C.records).filter(([k]) => /^(ctf|tag)/.test(k))));
    const s = (g.session = new Session(g, cfg)); g.state = "play";
    const m = s.mode, me = m.me, body = s.player.body, ctf = cfg.mode === "ctf";
    const t0 = performance.now();
    for (let i = 0; i < 600 && m.state !== "run"; i++) s.update(1 / 30);
    const path = []; for (let i = 0; i < 24; i++) path.push(body.pos.clone()); path.n = 0; let pi = 0, key = "", rp = 0;
    const log = []; let ft = 0, worst = 0;
    const goalOf = () => {
      if (ctf) { const T = me.team, th = m.flags[1 - T], mine = m.flags[T]; if (th.carrier === me) return m.bases[T].pick; if (mine.state !== "home" && mine.state !== "carried") return mine.pos; return th.carrier ? m.bases[T].appr : th.pos; }
      let best = null, bs = -1e9; for (const z of m.Z) { const sc = (z.owner !== 0 ? 30 : 0) - me.pos.distanceTo(z.p) * 0.2; if (sc > bs) { bs = sc; best = z; } } return best.p;
    };
    const steps = Math.round(sec * 30);
    for (let k = 0; k < steps && m.state === "run"; k++) {
      const a = performance.now(); s.update(1 / 30); worst = Math.max(worst, performance.now() - a);
      // 스크립트 플레이어: 길잡이 경로를 따라 28 m/s (속도는 직접 옮기고 body.vel 은 0) 로 목표로 간다 (살아 있을 때만)
      if (me.alive && !cfg.idle) {
        const goal = goalOf(), kk = goal.x.toFixed(0) + goal.z.toFixed(0);
        if (kk !== key || (rp -= 1 / 30) < 0) { key = kk; rp = 3; m.nav.find(body.pos, goal, path); pi = 0; }
        const wp = path[Math.min(pi, path.n - 1)], dx = wp.x - body.pos.x, dy = wp.y - body.pos.y, dz = wp.z - body.pos.z, d = Math.hypot(dx, dy, dz) || 1;
        if (d < 5 && pi < path.n - 1) pi++;
        const sp = Math.min(28 / 30, d); body.pos.x += dx / d * sp; body.pos.y += dy / d * sp; body.pos.z += dz / d * sp; body.vel.set(0, 0, 0);
      }
      if (k % 450 === 449) log.push(ctf ? `${m.time.toFixed(0)}s ${m.teams[0].caps}:${m.teams[1].caps}` : `${m.time.toFixed(0)}s ${Math.round(m.score[0])}:${Math.round(m.score[1])}`);
    }
    const ended = m.state === "done";
    for (let i = 0; i < 90 && m.state !== "done" && ended === false && false; i++) s.update(1 / 30);
    const rec1 = Object.fromEntries(Object.entries(C.records).filter(([k]) => /^(ctf|tag)/.test(k)));
    const st = m.stats, out = { state: m.state, time: +m.time.toFixed(1), ms: Math.round(performance.now() - t0), worstMs: Math.round(worst), log, kills: st.kills, fc: st.firstContact, teleports: st.teleports, replans: st.replans, rec: rec1, recChanged: JSON.stringify(rec1) !== rec0, myKills: me.kills, myDeaths: me.deaths };
    if (ctf) Object.assign(out, { caps: m.teams.map((t) => t.caps), steals: st.steals, returns: st.returns, drops: st.drops, passes: st.passes, specials: st.specials, firstSteal: st.firstSteal, win: m.winTeam });
    else Object.assign(out, { score: m.score.map(Math.round), flips: st.flips, swaps: st.swaps, focus: st.focus, roles: st.roles, myIn: Math.round(st.myIn), target: m.L.target, won: m.won, stars: m.state === "done" ? (cfg.tagLevel ? null : null) : null });
    return out;
  }, { cfg, sec });
}
async function playChecks(b) {
  const { page, errs } = await boot(b, { width: 960, height: 540 });
  const runs = [];
  for (const id of MAPS) {
    if (modeOf(id) === "ctf") for (const diff of ["easy", "normal", "hard"]) runs.push({ id, cfg: { mode: "ctf", map: id, difficulty: diff, role: ["scout", "gunner", "guard"][runs.length % 3], time: 240 }, label: `${id} ${diff}` });
    else for (const lv of id === "tag_nexus" ? [1, 5, 9, 13, 15] : [2, 6, 10, 14]) runs.push({ id, cfg: { mode: "dronetag", map: id, tagVar: "team", tagLevel: lv }, label: `${id} L${lv}` });
  }
  const sum = { ctfCaps: 0, ctfRet: 0, ctfSteal: 0, ctfRuns: 0, tagFlips: 0, tagRuns: 0, fcs: [], lens: [] };
  for (const r of runs) {
    const o = await playOne(page, r.cfg, SEC);
    const ctf = r.cfg.mode === "ctf";
    console.log(`${r.label}: ${o.state} ${o.time}s (${o.ms}ms, 최악 프레임 ${o.worstMs}ms) · 진행 ${o.log.join(" ")} · 격추 ${o.kills} (나 ${o.myKills}/${o.myDeaths}) · 첫 교전 ${o.fc < 0 ? "-" : o.fc.toFixed(1) + "s"} · 순간이동 ${o.teleports} 재탐색 ${o.replans}`);
    if (ctf) {
      console.log(`    귀환 ${o.caps.join(":")} · 훔침 ${o.steals.join("/")} · 되찾음 ${o.returns.join("/")} · 떨굼 ${o.drops} · 넘김 ${o.passes} · 특수기 ${o.specials} · 첫 훔침 ${o.firstSteal < 0 ? "-" : o.firstSteal.toFixed(1) + "s"}`);
      sum.ctfRuns++; sum.ctfCaps += o.caps[0] + o.caps[1]; sum.ctfRet += o.returns[0] + o.returns[1]; sum.ctfSteal += o.steals[0] + o.steals[1];
      if (o.steals[0] + o.steals[1] === 0) bad(`${r.label}: 깃발 훔침 없음`);
      if (o.state !== "done") bad(`${r.label}: ${SEC}초 안에 안 끝남`);
    } else {
      console.log(`    점수 ${o.score.join(":")}/${o.target} · 링 뺏은 횟수 ${o.flips.join("/")} · 임무 교대 ${o.swaps} · 집중 사격 ${o.focus} · 임무 ${JSON.stringify(o.roles)} · 내가 링 안 ${o.myIn}초 · 승 ${o.won}`);
      sum.tagRuns++; sum.tagFlips += o.flips[0] + o.flips[1];
      if (o.flips[0] + o.flips[1] < 2) bad(`${r.label}: 링 점령이 거의 없음`);
      if (o.state !== "done") bad(`${r.label}: ${SEC}초 안에 안 끝남`);
      if (!o.rec[`tagAs:${r.cfg.tagLevel}`] && o.score[0] > 0) bad(`${r.label}: 기록(tagAs:${r.cfg.tagLevel}) 저장 안 됨`);
      if (o.won && !(o.rec[`tagA:${r.cfg.tagLevel}`] >= 1)) bad(`${r.label}: 이겼는데 별 기록 없음`);
    }
    if (o.fc >= 0) sum.fcs.push(o.fc); sum.lens.push(o.time);
    if (o.teleports > 6) bad(`${r.label}: 순간이동 ${o.teleports}회 (길 막힘)`);
    if (ctf && o.state === "done" && !o.rec[`ctf:rank:${r.id}`]) bad(`${r.label}: 기록(ctf:rank) 저장 안 됨`);
  }
  const avg = (a) => (a.length ? (a.reduce((x, y) => x + y, 0) / a.length).toFixed(1) : "-");
  console.log(`요약: 평균 첫 교전 ${avg(sum.fcs)}s · 평균 판 길이 ${avg(sum.lens)}s · 깃발뺏기 ${sum.ctfRuns}판 귀환 ${sum.ctfCaps} 되찾음 ${sum.ctfRet} 훔침 ${sum.ctfSteal} · 태그 ${sum.tagRuns}판 링 뺏기 ${sum.tagFlips}`);
  if (sum.ctfRuns && sum.ctfCaps === 0) bad("깃발뺏기 귀환(득점)이 한 번도 없음");
  if (sum.ctfRuns && sum.ctfSteal > 0 && sum.ctfRet === 0) bad("훔친 깃발이 한 번도 안 돌아옴(되찾기 없음)");
  console.log(errs.slice(0, 6).join("\n") || "경기 점검: 페이지 오류 없음");
  if (errs.length) bad(`페이지 오류 ${errs.length}건`);
  await page.close();
}

// ── 3) 스크린숏 ──
async function shots(b) {
  fs.mkdirSync(SHOT_DIR, { recursive: true });
  // 경기장 전경 · 플레이어 시점 (HUD 없이 장면만)
  const { page, errs } = await boot(b, { width: 1280, height: 720 });
  const CAMS = {
    ctf_ridge: { over: [[170, 110, -230], [0, 8, 0]], eye: [[0, 24, -150], [0, 12, 40]] },
    ctf_yard: { over: [[-190, 120, -210], [0, 4, 0]], eye: [[0, 16, -150], [0, 8, 40]] },
    tag_nexus: { over: [[150, 100, -190], [0, 14, 0]], eye: [[0, 24, -118], [0, 20, 20]] },
    tag_roofs: { over: [[160, 110, -190], [0, 20, 0]], eye: [[0, 40, -118], [0, 26, 20]] },
  };
  for (const id of MAPS) for (const k of ["over", "eye"]) {
    await page.evaluate(async ({ id, mode, cam }) => {
      const g = window.__game; g.ui.hide(); g.frame = () => {};
      await import("/js/modes/ctf.js"); await import("/js/modes/dronetag.js");
      const { settings } = await import("/js/config.js"); settings.quality = "high"; g.applyQuality();
      const { Session } = await import("/js/session.js");
      if (g.session) { g.session.dispose(); g.session = null; }
      const cfg = mode === "ctf" ? { mode, map: id, difficulty: "normal", role: "scout" } : { mode, map: id, tagVar: "team", tagLevel: 1 };
      const s = (g.session = new Session(g, cfg)); g.state = "play";
      for (let i = 0; i < 400 && s.mode.state !== "run"; i++) s.update(1 / 30);
      for (let i = 0; i < 240; i++) s.update(1 / 30);
      s.debugCam = { pos: cam[0], look: cam[1], fov: 62 }; for (let i = 0; i < 3; i++) s.update(1 / 30); s.render();
    }, { id, mode: modeOf(id), cam: CAMS[id][k] });
    await page.screenshot({ path: path.join(SHOT_DIR, `arena-${id}-${k === "over" ? "overview" : "eye"}.png`) });
    console.log(`arena-${id}-${k === "over" ? "overview" : "eye"}.png`);
  }
  console.log(errs.slice(0, 4).join("\n") || "arena shots: 페이지 오류 없음");
  await page.close();
  // HUD 경기 화면 (실제 프레임 루프)
  for (const vp of [{ width: 844, height: 390, tag: "phone", touch: true }, { width: 1280, height: 720, tag: "desktop", touch: false }].filter((v) => !opt("vp", "") || v.tag === opt("vp", ""))) {
    for (const spec of [{ n: "ctf", mode: "ctf", map: "ctf_ridge", cfg: { difficulty: "normal", role: "scout", time: 240 } }, { n: "ctf-yard", mode: "ctf", map: "ctf_yard", cfg: { difficulty: "normal", role: "guard", time: 240 } },
      { n: "tag", mode: "dronetag", map: "tag_nexus", cfg: { tagVar: "team", tagLevel: 5 } }, { n: "tag-roofs", mode: "dronetag", map: "tag_roofs", cfg: { tagVar: "team", tagLevel: 8 } }]) {
      const { page: p, errs: e2 } = await boot(b, { width: vp.width, height: vp.height }, { touch: vp.touch });
      await p.evaluate(() => { const u = window.__game.ui; if (u.tut) u.tut.skipAll(); });
      // 메뉴 화면 (설정)
      if (spec.n === "ctf" || spec.n === "tag") {
        await p.evaluate((sub) => { const g = window.__game; g.ui._group = "game"; g.ui.show("group"); setTimeout(() => g.ui.a_sub(sub), 300); }, spec.mode === "ctf" ? "ctf" : "tag");
        await p.waitForTimeout(2500);
        await p.screenshot({ path: path.join(SHOT_DIR, `${spec.n}-menu-${vp.tag}.png`) });
      }
      await p.evaluate((sp) => { const g = window.__game; g.startSession({ mode: sp.mode, map: sp.map, ...sp.cfg }); }, spec);
      await p.waitForFunction(() => { const s = window.__game.session; return !!(s && s.mode); }, null, { timeout: 240000, polling: 500 });
      // 카운트다운은 실제 프레임이 느리면 오래 걸리니 직접 갱신해 넘긴다
      await p.evaluate(() => { const s = window.__game.session; const b = s.player.body, y0 = b.pos.y; for (let i = 0; i < 900 && s.mode.state !== "run"; i++) { b.pos.y = y0; b.vel.set(0, 0, 0); s.update(1 / 30); } });
      // 소프트웨어 렌더링은 느리므로 몇십 초는 직접 갱신해 앞으로 보낸다 (경기 장면이 보이게)
      await p.evaluate((sp) => { const s = window.__game.session, m = s.mode; const b = s.player.body, y0 = b.pos.y, n = sp.mode === "ctf" ? 30 * 40 : 30 * 25; for (let i = 0; i < n && m.state === "run"; i++) { if (m.me.alive) { b.pos.y = y0; b.vel.set(0, 0, 0); } s.update(1 / 30); } }, spec);
      await p.waitForTimeout(2500);
      await p.screenshot({ path: path.join(SHOT_DIR, `${spec.n}-${vp.tag}.png`) });
      console.log(`${spec.n}-${vp.tag}.png ${e2.slice(0, 2).join(" | ") || "ok"}`);
      await p.context().close();
    }
  }
}

(async () => {
  const b = await chromium.launch({ args: ARGS });
  try {
    if (DO_MAPS) await mapChecks(b);
    if (DO_PLAY) await playChecks(b);
    if (DO_SHOTS) await shots(b);
  } finally { await b.close(); }
  console.log(fails ? `실패 ${fails}건` : "모두 통과");
  process.exit(fails ? 1 : 0);
})();
