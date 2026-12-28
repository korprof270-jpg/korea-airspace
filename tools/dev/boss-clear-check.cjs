// 돌파 작전 · 보스 클리어 방식 검사 (modes/bossparts.js BossRig · bossbrain.js 유인 · strikegimmick.js 환경 피해)
//  보스마다 세 경로를 같은 화력(봇: 초당 DPS 피해를 겨눈 곳에 넣는다)으로 돌려 걸린 시간을 비교한다
//   ① 정면 화력전: 보스 몸만 쏜다 (장치가 살아 있어 막힌다 · 발전기가 회복시킨다 — 어렵지만 깰 수 있어야 한다)
//   ② 장치 파괴 → 코어 노출 → 격파: 추천 순서(방어막 발생기 먼저)로 장치를 부수고, 코어가 열려 있는 동안 몸을 쏜다
//   ③ 환경 이용: 연료 탱크·무너뜨리는 구조물 곁에 보스를 세우고 쏜 뒤 남은 체력을 정면으로
//  그 밖에: 장치 방치 시 회복·포대 사격, 재가동, EMP·환경 피해가 막을 뚫는지, 난이도(하드·헬)별 장치 수·노출 시간, 페이지 오류 0
//  사용: node tools/dev/boss-clear-check.cjs [정의 ...] [--noshots] [--dps=80] [--cap=240] [--tier=normal|hard|hell]   (서버 http://localhost:8787, sim/ 이 루트)
//  스크린샷: tools/dev/shots/bossclear-*.png
const { chromium } = (() => { try { return require("playwright"); } catch (e) { return require("/opt/node-tools/node_modules/playwright"); } })();
const path = require("path");
const args = process.argv.slice(2), SHOTS = !args.includes("--noshots");
const opt = (k, d) => { const a = args.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const DPS = +opt("dps", 80), CAP = +opt("cap", 900), TIER = opt("tier", "normal"), PORT = opt("port", "8787");
const ONLY = args.filter((a) => !a.startsWith("--"));
const OUT = path.join(__dirname, "shots");
// [정의, 차체 열쇠, 스테이지?, 맵]: 모든 정의를 한 번씩. 실내 정의는 실내 맵에서
const BODY = { ground: "turtle", ship: "cruiser", air: "gunMid" };
(async () => {
  require("fs").mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  const page = await b.newPage({ viewport: { width: 960, height: 540 } });
  const errs = []; page.on("pageerror", (e) => errs.push("PAGEERROR " + e.message + " " + (e.stack || "").split("\n").slice(1, 3).join(" "))); page.on("console", (m) => { if (m.type() === "error" && !/404/.test(m.text())) errs.push("CONSOLE " + m.text()); });
  if (process.env.DBG) page.on("console", (m) => { if (m.type() === "log") console.log("[page]", m.text()); });
  await page.goto(`http://localhost:${PORT}/index.html`);
  await page.waitForFunction(() => !!window.__game, null, { timeout: 120000 });
  await page.evaluate(() => { window.__game.frame = () => {}; window.__game.ui.hide(); try { localStorage.removeItem("fpv.bossHint"); localStorage.removeItem("fpv.gimSaid"); } catch (e) { /* */ } });
  const shot = async (name) => { if (!SHOTS) return; await page.evaluate(() => window.__bc.render()); await page.screenshot({ path: path.join(OUT, `bossclear-${name}.png`) }); };
  const defs = await page.evaluate(async () => { const D = await import("/js/modes/bossdefs.js"); return Object.entries(D.DEFS).map(([k, d]) => ({ k, type: d.type, indoor: !!d.indoor, grid: !!d.grid, mid: !!d.mid })); });
  const list = [...defs.filter((d) => !ONLY.length || ONLY.includes(d.k)), ...(!ONLY.length || ONLY.includes("final") ? [{ k: "final", type: "ground", indoor: false, final: true }] : [])];
  let curMap = "", fails = 0; const table = [];
  // 한 맵 세션 (기믹이 있는 구역을 열어 둔다)
  const boot = (map, tier) => page.evaluate(async ([map, tier]) => {
    const g = window.__game, { Session } = await import("/js/session.js"), THREE = await import("/vendor/three.module.min.js"), Z = await import("/js/modes/strikezones.js");
    if (g.session) { g.session.dispose(); g.session = null; }
    const op = /_r2$/.test(map) ? 6 : 13;
    const s = (g.session = new Session(g, { mode: "strike", map, op, difficulty: "normal", tier })); g.state = "play";
    for (let i = 0; i < 400 && s.mode.state !== "run"; i++) s.update(1 / 30);
    const m = s.mode, c = m.combat, me = m.me, B = s.player.body, V3 = THREE.Vector3;
    for (const a of c.actors.slice()) if (a.team === 0 && a !== me) c.removeActor(a);
    me.invulnerable = true;
    const T = { s, m, c, me, B, V3, THREE, Z, cap: 0 };
    T.step = (sec, dt = 1 / 30) => { for (let i = 0; i < Math.round(sec / dt); i++) { if (T.hold) { B.pos.copy(T.hold); B.vel.set(0, 0, 0); } me.hp = me.maxHp; if (T.each) T.each(dt); s.update(dt); } };
    T.clearFoes = (keep) => { for (const a of c.actors.slice()) if (a.team === 1 && a.alive && !a.gim && !(keep && keep(a))) { a.remoteKill = true; c.kill(a, null); } m.extras.length = 0; };
    T.force = (zn, type) => {
      const zi = m.zones.findIndex((z) => z.name === zn), z = m.zones[zi];
      m.phase = "rest"; const si = Math.min(m.N - 2, Math.max(1, m.si + 1));
      m.optsFor = si; m.opts = [{ type, pos: m._gs(z.x, z.z, 25, 8).clone(), name: z.name, zi, goal: Z.zoneGoal(z, type) }]; m.pickIdx[si] = 0;
      m.cur = m.home.clone(); m.si = si - 1; m.st = Object.assign({}, m.st, { zi: undefined }); m._go(si);
    };
    T.enter = () => { const ent = m.target.clone().addScaledVector(m.axis, -(m.enterR - 8)); ent.y = Math.max(m.target.y, s.world.h(ent.x, ent.z)) + 8; let n = 0; while (m.phase === "rest" && n++ < 90) { T.hold = new V3(ent.x, ent.y, ent.z); T.step(1 / 30); } T.step(0.1); return m.phase; };
    window.__bt = T;
    return { zones: m.zones.map((z) => [z.name, z.t.join("/")]), tight: !!m.indoor };
  }, [map, tier]);
  // 보스 하나 불러 세운다
  const spawn = (def, final, stage) => page.evaluate(([def, final, stage, tier]) => {
    const T = window.__bt, { m, s, c, me, V3, B } = T;
    const zn = (m.zones.find((z) => z.t.includes("fight")) || m.zones[0]).name;
    T.clearFoes(); m.endT = -1; m.bossDead = false; T.hold = null; T.each = null;   // 앞 경로의 보스를 치우면 _won() 이 걸리므로 되돌린다
    if (m.brains) for (const br of m.brains) br._cleanup();
    if (m.gim) m.gim.clear();   // 앞 경로에서 부서진 기믹을 새로 놓는다
    T.force(zn, "fight"); T.enter(); T.clearFoes();
    const tgt = m.target.clone();
    m._bossForce = def || undefined;
    const body = final ? "titan" : T.body;
    m.st.surf = false;
    const out = m._spawnBoss(body, stage || final, !!final, new V3(tgt.x, s.world.h(tgt.x, tgt.z), tgt.z));
    m.cut = null; s.player.frozen = false; s.debugCam = null; m.calmOn = false;
    for (const o of out.slice(1)) if (o.alive) { o.remoteKill = true; c.kill(o, null); }
    const a = out[0], br = m.brains.find((x) => x.a === a);
    a.calm = false; if (br) br.farT = undefined;
    T.a = a; T.br = br; T.def = def;
    T.view();
    T.step(1.0);
    const rig = br.rig;
    return { name: a.name, hp: Math.round(a.maxHp), themed: !!br.T, key: br.T ? br.T.key : null, roles: rig.roles.slice(), exMax: rig.exMaxT, built: rig.built, nDev: rig.devs.length, indoor: br.indoor };
  }, [def, final, stage, TIER]);
  // 페이지 안 도우미: 플레이어를 보스 앞 허공에 두고(보이게) 사격 시뮬레이션
  const install = () => page.evaluate(([DPS, CAP]) => {
    const T = window.__bt, { m, s, c, me, V3, B } = T;
    T.view = () => {
      const a = T.a; if (!a) return; const col = s.world.col; let best = null;
      const R0 = (a.bodyR || a.radius || 6) * 3 + 18;
      for (const dd of [R0, R0 * 0.7, R0 * 1.3, R0 * 0.5]) for (let k = 0; k < 16 && !best; k++) { const an = k * 0.3927 * (k % 2 ? 1 : -1) + Math.atan2(-m.axis.z, -m.axis.x), P = new V3(a.pos.x + Math.cos(an) * dd, 0, a.pos.z + Math.sin(an) * dd); P.y = Math.max(a.pos.y, s.world.h(P.x, P.z)) + 7; if (!col.blocked(P, 2.5) && col.visible(P, a.pos, 1.5)) best = P; }
      T.P = best || new V3(a.pos.x + R0, a.pos.y + 25, a.pos.z);
      T.hold = T.P.clone();
    };
    T.cam = (k = 1, up = 0.45, ang = 0.8) => { const a = T.a, R = (a.bodyR || a.radius || 6) * 3.6 * k + 10; s.debugCam = { pos: [a.pos.x + Math.cos(ang) * R, a.pos.y + R * up, a.pos.z + Math.sin(ang) * R], look: [a.pos.x, a.pos.y + (a.bodyR || 3) * 0.2, a.pos.z], fov: 62 }; };
    window.__bc = { render: () => { const d = s.debugCam; if (d) { s.camera.position.fromArray(d.pos); s.camera.lookAt(...d.look); s.camera.fov = d.fov; s.camera.updateProjectionMatrix(); s.camera.updateMatrixWorld(); } s.render(); } };
    // 공격 루프: 매 프레임 DPS 만큼 피해 (pick: 이번 프레임 겨눌 액터)
    T.run = (pick, until, dt = 1 / 20) => {
      const a = T.a, br = T.br, rig = br.rig, t0 = s.time; let hp0 = a.hp, n = 0; const tr = [];
      T.each = () => { T.view && 0; };
      while (a.alive && s.time - t0 < CAP && !(until && until())) {
        if (T.hold) { B.pos.copy(T.hold); B.vel.set(0, 0, 0); }
        const tg = pick(); if (tg && tg.alive) c.damage(tg, DPS * dt, me, tg.pos);
        me.hp = me.maxHp; s.update(dt); n++;
        if (n % 100 === 0) tr.push(Math.round((a.hp / a.maxHp) * 100));
      }
      return { built: rig.built, nd: rig.devs.length, cut: !!m.cut, t: +(s.time - t0).toFixed(1), dead: !a.alive, hpLeft: a.alive ? +(a.hp / a.maxHp).toFixed(3) : 0, healed: Math.round(rig.healed), broken: rig.broken, expN: rig.expN, brkN: br.brkN, rearm: rig.rearm, tr };
    };
    return true;
  }, [DPS, CAP]);
  // 장치를 부수는 순서: 방어막 발생기 → 센서 → 발전기 → 포대
  const ORDER = ["shield", "sensor", "gen", "battery"];
  for (const d of list) {
    const map = d.indoor ? "city_r2" : "canyon", stage = d.final || !d.mid;
    if (map !== curMap) { await boot(map, TIER); curMap = map; await install(); }
    await page.evaluate((t) => { window.__bt.body = t; }, d.indoor ? "turtle" : BODY[d.type] || "turtle");
    let info = null;
    for (const path of ["front", "dev", "env"]) {
      info = await spawn(d.final ? null : d.k, !!d.final, stage); await install();
      if (path === "front" || path === "dev") await page.evaluate(() => { const T = window.__bt; T.view(); T.step(0.2); });
      const tag = d.k;
      if (path === "dev") {
        await shot(`${tag}-devices`);
      }
      const r = await page.evaluate(([path, ORDER]) => {
        const T = window.__bt, { m, s, c, me, V3 } = T, a = T.a, br = T.br, rig = br.rig, G = m.gim;
        a.invulnerable = false;
        if (path !== "env" && m.gim) { m.gim.clear(); T.step(0.1); }   // 정면·장치 경로는 맵 기믹의 도움 없이
        const devAct = () => { if (rig.mode === "seq") { const d = rig.cur(); if (d) return d.act; } for (const r of ORDER) for (const d of rig.devs) if (d.alive && d.role === r && d.k > 0.4) return d.act; if (br.links) { const t = br.links.find((x) => x.alive); if (t) return t; } return null; };   // 방어망 코어는 연결된 포탑
        if (path === "front") return Object.assign({ path }, T.run(() => a));
        if (path === "dev") {
          const q0 = devAct(), h0 = q0 && q0.hp; if (q0) c.damage(q0, 50, me, q0.pos); const dbgQ = q0 && [h0, q0.hp, q0.invulnerable, q0.team, q0.alive, q0.hidden, q0.dead, q0.calm, q0.armor, q0.guardK, c.frozen, q0.remote, q0.isPlayer, q0.onBlocked ? 1 : 0, m.state, m.phase, s.time]; const out = T.run(() => (rig.exposed ? a : devAct() || a)); out.dbgQ = dbgQ;
          return Object.assign({ path }, out, { dbgD: rig.devs.map((d) => d.role + ":" + d.alive + ":" + d.k.toFixed(2) + ":" + (d.act && d.act.alive) + ":" + (d.act && Math.round(d.act.hp))), n: rig.roles.length, guard0: null });
        }
        // 환경: 연료 탱크·무너뜨리는 구조물 곁에 보스를 세우고 쏜다(기믹마다 유인·조준 6초를 더한다). 다 쓰면 남은 체력은 정면으로
        const G2 = G && G.L ? G.L : [], gnd = br.type === "ground";
        const gs = G2.filter((x) => x.k === "fuel" || (gnd && x.cat === "fall")).slice(0, 4);
        if (!gs.length) return { path, skip: "기믹 없음" };
        const t0 = s.time, hp0 = a.hp; let over = 0, used = 0; const kinds = [];
        for (const g of gs) {
          if (!a.alive) break;
          const bp = g.cat === "fall" ? g.pos.clone().addScaledVector(m.axis, g.d.H * 0.5) : g.pos.clone().addScaledVector(m.axis, 7);
          const pin = () => { if (a.unit) a.unit.group.position.set(bp.x, s.world.h(bp.x, bp.z), bp.z); else a.pos.set(bp.x, Math.max(a.pos.y, s.world.h(bp.x, bp.z) + 14), bp.z); br.center.set(bp.x, br.center.y, bp.z); br.anchors = [0, 1, 2, 3].map(() => new V3(bp.x, s.world.h(bp.x, bp.z), bp.z)); br.stagT = 0; br.patT = 99; br.act = null; };
          pin(); T.step(0.3);
          T.P = new V3(g.pos.x - m.axis.x * 34, g.pos.y + 10, g.pos.z - m.axis.z * 34); T.hold = T.P.clone();
          G.shoot(g, 9999); let tt = 0;
          while ((g.st === "fuse" || g.st === "fall" || g.st === "ready") && tt < 14) { T.step(0.1); tt += 0.1; pin(); }
          over += 6; used++; kinds.push(g.k);
        }
        const envPct = (hp0 - a.hp) / a.maxHp, tEnv = s.time - t0 + over;
        T.view(); const out = T.run(() => a);
        return { path, k: kinds.join("+"), n: used, envPct: +(envPct * 100).toFixed(1), envT: +tEnv.toFixed(1), total: +(tEnv + out.t).toFixed(1), dead: out.dead, t: +(tEnv + out.t).toFixed(1), hpLeft: out.hpLeft, stat: rig.envDmg };
      }, [path, ORDER]);
      d[path] = r;
      if (path === "dev") {
        // 장치 전부 부순 직후의 노출을 한 장 (다시 불러서 부수고 멈춘다)
      }
    }
    // 노출·장치·환경 스크린샷은 정의 하나(처음 것)와 최종만
    const cl = (r) => (r ? (r.skip ? `-(${r.skip})` : r.dead ? `${r.t}s` : `미달 ${(100 - r.hpLeft * 100).toFixed(0)}%/${r.t}s`) : "?");
    console.log(`${d.k.padEnd(14)} ${String(info.name).slice(0, 18).padEnd(18)} hp ${String(info.hp).padStart(6)} 장치 ${info.nDev}(${info.roles.join("/")}) 노출 ${info.exMax}s | 정면 ${cl(d.front)} 회복 ${d.front.healed} | 장치 ${cl(d.dev)} 노출 ${d.dev.expN}회 재가동 ${d.dev.rearm} 저지 ${d.front.brkN}·${d.dev.brkN} | 환경 ${d.env.skip ? d.env.skip : `${d.env.k} ${d.env.envPct}% → ${cl(d.env)}`}`);
    if (process.env.DBG) console.log(JSON.stringify({ d: d.dev }));
    table.push(d);
  }
  // ── 스크린샷 · 세부 검사 (정의 하나: 지상 스테이지 보스) ──
  if (SHOTS || args.includes("--detail")) {
    const D = ONLY.find((x) => x !== "final") || "b_colossus";
    if (curMap !== "canyon") { await boot("canyon", TIER); curMap = "canyon"; }
    await install();
    const info = await spawn(D, false, true); await install();
    await page.evaluate(() => { const T = window.__bt; T.view(); T.step(0.5); T.cam(1, 0.5, 0.8); });
    await shot("1-devices");   // 보스 둘레의 장치 · 방어막
    const g0 = await page.evaluate(() => { const T = window.__bt, { a, br } = T, rig = br.rig; T.step(0.2); return { guard: a.guardK, n: rig.devs.length, hud: a.rigHud }; });
    console.log(`[세부] ${D}: 장치 ${g0.n}개 · 받는 피해 ×${g0.guard.toFixed(2)} · HUD ${JSON.stringify(g0.hud)}`);
    // 방치: 회복 · 포대 사격
    const g1 = await page.evaluate(() => {
      const T = window.__bt, { m, s, c, me, a, br } = T, rig = br.rig; T.step(0.1);
      a.hp = a.maxHp * 0.7; const h0 = a.hp, s0 = rig.shots; me.invulnerable = true;
      T.step(30, 1 / 20);
      return { heal: Math.round(a.hp - h0), gen: rig.devs.filter((d) => d.role === "gen" && d.alive).length, shots: rig.shots - s0, bat: rig.devs.filter((d) => d.role === "battery").length, st: rig.st };
    });
    console.log(`[방치 30초] 발전기 ${g1.gen}개 → 보스 회복 ${g1.heal} · 포대 ${g1.bat}개 → 사격 ${g1.shots}발 · 방치 단계 ${g1.st}`);
    // 순서: 방어막 발생기를 부수면 받는 피해가 어떻게 달라지나
    const g2 = await page.evaluate(() => {
      const T = window.__bt, { c, me, a, br } = T, rig = br.rig, out = [];
      const kill = (d) => { c.damage(d.act, d.hp + 5, me, d.p); T.step(0.1); };
      out.push(["시작", +a.guardK.toFixed(2)]);
      for (const role of ["shield", "sensor", "gen", "battery"]) for (const d of rig.devs.slice()) if (d.alive && d.role === role) { kill(d); out.push([`${role} 파괴`, +a.guardK.toFixed(2)]); if (role === "shield") T.shieldDone = true; }
      return { out, exposed: rig.exposed, ex: +rig.ex.toFixed(1), core: !!(rig.core && rig.core.visible) };
    });
    console.log(`[장치 순서] ${g2.out.map((x) => x.join(" ")).join(" → ")} · 노출 ${g2.exposed} ${g2.ex}s`);
    await page.evaluate(() => { const T = window.__bt; T.step(1.2); T.cam(1.1, 0.4, 0.8); });
    await shot("2-core-exposed");
    // 노출이 끝나면 재가동
    const g3 = await page.evaluate(() => {
      const T = window.__bt, { a, br } = T, rig = br.rig; let t = 0; while (rig.exposed && t < 40) { T.step(0.5); t += 0.5; }
      T.step(1.5); return { t, alive: rig.devs.filter((d) => d.alive).length, hp: rig.devs.map((d) => Math.round(d.hp / d.max * 100)), guard: +a.guardK.toFixed(2), rearm: rig.rearm };
    });
    console.log(`[재가동] 노출 ${g3.t}초 뒤 장치 ${g3.alive}개 체력% ${g3.hp.join("/")} · 받는 피해 ×${g3.guard} · 재가동 ${g3.rearm}회`);
    await shot("3-rearm");
    // EMP: 장치가 있어도 막이 꺼지나
    const g4 = await page.evaluate(() => { const T = window.__bt, { a, br } = T; const g0 = a.guardK; br.gimEmp(6); T.step(0.2); const g1 = a.guardK; T.step(7); return { g0: +g0.toFixed(2), g1: +g1.toFixed(2), g2: +a.guardK.toFixed(2) }; });
    console.log(`[EMP] 받는 피해 ×${g4.g0} → ${g4.g1}(전원 차단) → ${g4.g2}(끝난 뒤)`);
    // 환경 이용: 구조물 곁에서 쏜다 (무너지는 중 · 넘어진 뒤) · 연료 탱크
    await spawn(D, false, true); await install();
    const e1 = await page.evaluate(() => {
      const T = window.__bt, { m, s, c, me, a, br, V3 } = T, G = m.gim, rig = br.rig;
      const g = G.L.find((x) => x.cat === "fall"); if (!g) return { skip: "구조물 없음" };
      const bp = g.pos.clone().addScaledVector(m.axis, g.d.H * 0.5);
      const pin = () => { if (a.unit) a.unit.group.position.set(bp.x, s.world.h(bp.x, bp.z), bp.z); br.center.set(bp.x, br.center.y, bp.z); br.anchors = [0, 1, 2, 3].map(() => new V3(bp.x, s.world.h(bp.x, bp.z), bp.z)); br.stagT = 0; br.patT = 99; br.act = null; };
      pin(); T.step(0.3);
      T.P = new V3(g.pos.x - m.axis.x * 40, g.pos.y + 14, g.pos.z - m.axis.z * 40); T.hold = T.P.clone();
      const hp0 = a.hp, guard0 = a.guardK; G.shoot(g, 9999);
      let t = 0; while (g.st !== "fall" && t < 5) { T.step(0.1); pin(); t += 0.1; }
      while (g.th < 0.5 && g.st === "fall" && t < 10) { T.step(0.1); pin(); t += 0.1; }
      const mid = g.pos.clone().addScaledVector(g.dir, g.d.H * 0.4); mid.y += 8;
      s.debugCam = { pos: [mid.x - g.dir.z * 55, mid.y + 18, mid.z + g.dir.x * 55], look: [mid.x, mid.y - 4, mid.z], fov: 60 };
      return { k: g.k, t, guard0: +guard0.toFixed(2), hp0 };
    });
    if (e1.skip) console.log("[환경] " + e1.skip); else {
      await shot("4-env-falling");
      const e2 = await page.evaluate(() => {
        const T = window.__bt, { m, s, a, br } = T, G = m.gim, g = G.L.find((x) => x.cat === "fall"), rig = br.rig; let t = 0; const hp0 = a.hp;
        while (g.st === "fall" && t < 12) { T.step(0.1); t += 0.1; }
        T.step(0.3);
        const p = g.pos.clone().addScaledVector(g.dir, g.d.H * 0.5); s.debugCam = { pos: [p.x - g.dir.z * 60, p.y + 24, p.z + g.dir.x * 60], look: [p.x, p.y, p.z], fov: 60 };
        return { st: g.st, dmgPct: +(((hp0 - a.hp) / a.maxHp) * 100).toFixed(1), env: Math.round(rig.envDmg), devLeft: rig.devs.filter((d) => d.alive).length, devs: rig.devs.length, stag: +br.stagT.toFixed(1) };
      });
      console.log(`[환경·무너짐] ${e1.k}: 쏘고 ${e1.t.toFixed(1)}초에 기움 → ${e2.st} · 보스 피해 ${e2.dmgPct}% (환경 누적 ${e2.env}) · 장치 ${e2.devLeft}/${e2.devs} 남음 · 휘청임 ${e2.stag}초 · 받는 피해 배율 ${e1.guard0}(막 뚫음)`);
      await shot("5-env-down");
    }
    // 연료 탱크 폭발 (보스가 곁에서)
    await spawn(D, false, true); await install();
    const f1 = await page.evaluate(() => {
      const T = window.__bt, { m, s, a, br, V3 } = T, G = m.gim, rig = br.rig, g = G.L.find((x) => x.k === "fuel"); if (!g) return { skip: "연료 탱크 없음" };
      const bp = g.pos.clone().addScaledVector(m.axis, 8);
      const pin = () => { if (a.unit) a.unit.group.position.set(bp.x, s.world.h(bp.x, bp.z), bp.z); br.center.set(bp.x, br.center.y, bp.z); br.anchors = [0, 1, 2, 3].map(() => new V3(bp.x, s.world.h(bp.x, bp.z), bp.z)); br.stagT = 0; br.patT = 99; br.act = null; };
      pin(); T.step(0.3);
      T.P = new V3(g.pos.x - m.axis.x * 38, g.pos.y + 10, g.pos.z - m.axis.z * 38); T.hold = T.P.clone();
      const hp0 = a.hp; G.shoot(g, 9999); let t = 0; while (g.st !== "gone" && t < 4) { T.step(0.1); pin(); t += 0.1; }
      T.step(0.35);
      s.debugCam = { pos: [g.pos.x + 26, g.pos.y + 14, g.pos.z + 26], look: [g.pos.x, g.pos.y + 3, g.pos.z], fov: 62 };
      return { dmgPct: +(((hp0 - a.hp) / a.maxHp) * 100).toFixed(1), devBroke: rig.broken, left: rig.devs.filter((d) => d.alive).length, n: rig.devs.length };
    });
    if (f1.skip) console.log("[환경] " + f1.skip); else { console.log(`[환경·연료 탱크] 보스 피해 ${f1.dmgPct}% · 곁의 장치 ${f1.devBroke}개 파괴(남은 ${f1.left}/${f1.n})`); await shot("6-env-fuel"); }
    // 환경 유인: 보스를 가만히 두고 90초 — 기믹 곁에 서는 횟수
    await spawn(D, false, true); await install();
    const l1 = await page.evaluate(() => {
      const T = window.__bt, { m, s, a, br } = T, G = m.gim; let near = 0, lures = 0, last = null, n = 0;
      const lethal = (g) => (g.cat === "fall" ? g.d.H * 0.8 : g.k === "fuel" ? g.d.R * 0.9 : g.k === "hv" ? g.d.L / 2 : g.k === "vent" ? g.d.R + 4 : 0);
      T.each = () => { n++; if (br.lureG && br.lureG !== last) { last = br.lureG; lures++; } for (const g of G.L) { const L = lethal(g); if (L && (g.st === "ready" || g.ph === "up" || g.ph === "live" || g.k === "vent") && Math.hypot(a.pos.x - g.pos.x, a.pos.z - g.pos.z) < L) { near++; break; } } };
      T.step(120, 1 / 20); T.each = null;
      return { sec: 120, nearPct: +(near / n * 100).toFixed(0), lures };
    });
    console.log(`[환경 유인] 120초: 보스가 기믹의 유효 반경 안에 있던 시간 ${l1.nearPct}% · 유인 이동 ${l1.lures}회`);
  }
  await page.evaluate(() => { const g = window.__game; if (g.session) { g.session.dispose(); g.session = null; } });
  console.log(errs.slice(0, 12).join("\n") || "페이지 오류 0");
  if (errs.length) fails++;
  await b.close();
  process.exit(fails ? 1 : 0);
})();
