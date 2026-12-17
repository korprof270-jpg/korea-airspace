// 돌파 작전 난이도(일반·하드·헬) 자동 진행: 단순한 자동 조종으로 미션을 실제 규칙대로(적 체력·피해·목숨 7개·ⓟ 업그레이드) 이어서 깨 본다 — 몇 미션까지 가는지
//  자동 조종: 가장 가까운 적을 45m 안팎에서 돌며(초속 18m) 조준·연사, 구역 사이는 초속 45m 로 이동, ⓟ는 싼 업그레이드부터 고르게, 목숨 3 이하면 500ⓟ로 하나 산다
//  사람보다 피하는 솜씨는 떨어지고(보스 예고를 읽지 않는다) 조준은 낫다 — 난이도 사이의 상대 비교용. 정비소 파츠는 기본 그대로(가장 약한 상태)
//  사용: node tools/dev/strike-tier-play.cjs [진영=earth] [난이도=hard] [시작 미션=1] [미션 수=3] [--port=8767] [--gear=N: 정비소 파츠를 Lv.N 으로]
const { chromium } = require("playwright");
const A = process.argv.slice(2), pos = A.filter((a) => !a.startsWith("--")), opt = (k, d) => { const a = A.find((x) => x.startsWith(`--${k}=`)); return a ? a.split("=")[1] : d; };
const CAMP = pos[0] || "earth", TIER = pos[1] || "hard", M0 = +(pos[2] || 1), N = +(pos[3] || 3), PORT = opt("port", "8767"), GEAR = +opt("gear", 0);
(async () => {
  const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  const page = await b.newPage({ viewport: { width: 844, height: 390 } });
  const errs = []; page.on("pageerror", (e) => errs.push(e.message + " " + (e.stack || "").split("\n")[1]));
  await page.goto(`http://localhost:${PORT}/index.html`);
  await page.waitForFunction(() => !!window.__game, null, { timeout: 30000 });
  await page.evaluate(async ([camp, tier, m0, gear]) => {
    const g = window.__game; g.frame = () => {}; g.ui.hide();
    const { Session } = await import("/js/session.js"), C = await import("/js/config.js"), R = await import("/js/modes/strikerun.js"), THREE = await import("/vendor/three.module.min.js"), GP = await import("/js/garage.js");
    C.settings.fx.reduceMotion = true;
    // 난이도를 연다 + 시작 미션 (앞 미션까지의 ⓟ는 옛 출발 보급 표만큼: 미션마다 대략 300~500ⓟ를 벌어 왔다고 본다)
    C.records["strikeCampOp:earth"] = 15; C.records["strikeCampOp:machine"] = 15; C.records["strikeCampOp:ail"] = 15;
    for (const c of ["earth", "machine", "ail"]) C.records[`strikeCampOp:${c}:hard`] = 15;
    if (gear > 0) { try { const S = GP.__state ? GP.__state() : null; if (S) for (const slot of GP.SLOTS) { S.parts[slot] = S.parts[slot] || { v: "std", lv: {} }; S.parts[slot].lv = S.parts[slot].lv || {}; S.parts[slot].lv[S.parts[slot].v || "std"] = gear; } } catch (e) { /* 없으면 기본 */ } }
    const CATCH = [150, 350, 600, 900, 1250, 1700, 2100, 2600, 3000, 3450, 3900, 4400, 5000, 5600, 6300];
    const up0 = (pts) => { const up = {}; return { pts, up }; };
    if (m0 > 1) R.saveRun(camp, { m: m0, pts: CATCH[m0 - 1] * 1.6, up: {}, lives: 7, cont: 0 }, tier); else R.wipeRun(camp, tier);
    const V3 = THREE.Vector3, _m = new THREE.Matrix4(), UP = new V3(0, 1, 0);
    const B = (window.BOT = { th: 0, log: [] });
    B.start = () => {
      if (g.session) { g.session.dispose(); g.session = null; }
      const s = (g.session = new Session(g, (g.lastCfg = { mode: "strike", variant: "strike", camp, tier, run: true, dda: false }))); g.state = "play";
      for (let i = 0; i < 500 && s.mode.state !== "run"; i++) s.update(1 / 30);
      const m = s.mode, c = m.combat, pl = s.player;
      // 조준: 무기 처리 직전에 조준 방향을 표적 예상 위치로
      const pw = c._playerWeapons.bind(c);
      c._playerWeapons = (dt) => { const t = B.tgt; if (t && t.alive) { const d = pl.body.pos.distanceTo(t.pos), q = t.pos.clone().addScaledVector(t.vel || new V3(), d / 300); pl.aimDir.copy(q).sub(pl.body.pos).normalize(); pl.aimPos.copy(pl.body.pos); } return pw(dt); };
      const ih = g.input.isHeld.bind(g.input); g.input.isHeld = (k) => (k === "fire" ? !!(B.tgt && B.tgt.alive && B.fire) : ih(k));
      B.src = {}; const dm = c.damage.bind(c); c.damage = (a, amt, att, pt) => { if (a === m.me && a.alive) { const h = a.hp + (a.shield || 0); dm(a, amt, att, pt); if (!att && !B.stk) B.stk = new Error().stack.split("\n").slice(2, 5).join(" | "); const k = att ? (att.bossBar ? "보스" : att.unit ? "지상·함선" : att.kind || "기타") : "지형·기믹"; B.src[k] = (B.src[k] || 0) + Math.max(0, h - a.hp - (a.shield || 0)); return; } return dm(a, amt, att, pt); };
      m.onImpact = () => {};   // 자동 조종이 벽·적에 스치는 충돌 피해는 뺀다 (사람 조작과 무관)
      B.s = s; B.m = m; B.t0 = m.time; B.stuck = 0; B.lastKills = 0; B.buyT = 0; B.dmgIn = 0; B.deaths = 0; B.lives0 = m.lives;
      // 사고 추락 방지(자동 조종이 벽에 스치는 것)는 실제 조작과 무관 — 충돌 피해만 뺀다
      return { n: m.op.n, lives: m.lives, pts: Math.floor(m.me.aos.pts), map: s.map.id };
    };
    const free = (w, p) => !w.col.solidAt(p, 1.2) && p.y > w.h(p.x, p.z) + 2.5;
    B.frame = () => {
      const s = B.s, m = B.m, c = m.combat, w = s.world, pl = s.player, body = pl.body, me = m.me, dt = 1 / 30;
      // 업그레이드: 1초마다, 낮은 단계부터 살 수 있는 만큼 (500ⓟ는 목숨용으로 남긴다 — 목숨 3 이하일 때)
      if ((B.buyT -= dt) <= 0 && m.upTable) {
        B.buyT = 1;
        if (m.lives <= 3 && me.aos.pts >= 500 && m.buyLife) m.buyLife();
        const K = m.upTable.KEYS.slice().sort((a, b) => me.aos.up[a] - me.aos.up[b]);
        for (const k of K) { const cost = m.cost(me, k); if (me.aos.pts - (m.lives <= 3 ? 500 : 0) >= cost) { m.wantBuy(k); break; } }
      }
      if (me.alive && !m.cut) {
        B.th += dt * (Math.sin(m.time * 0.9) > 0.3 ? 0.03 : 0.2);   // 느리게 돌다가 가끔 거의 멈춘다 (평범한 사람만큼 맞게)
        const C0 = m.target || body.pos;
        let tgt = null, bd = 1e9;
        if (m.phase === "fight") for (const o of c.actors) {
          if (!o.alive || o.team !== 1 || o.targetable === false || o.invulnerable || o.static && !o.node && !o.weakOf && !o.part && !o.core && !o.dev && !o.bossBar && !(o.maxHp > 0)) continue;
          const d = o.pos.distanceTo(body.pos) + (o.weakOf || o.part ? -30 : 0) + (o.pos.distanceTo(C0) > 500 ? 1e5 : 0);
          if (d < bd) { bd = d; tgt = o; }
        }
        // 장벽(보호막·포대·단말·출입구): 구역 앞에서는 장벽 목표를 먼저 — 발전기·포대는 쏘고, 단말·출입구는 그 자리까지 간다
        const G = m.phase === "rest" && m.gateGoal ? m.gateGoal() : null;
        if (!tgt && G && m.bar && !m.bar.open) for (const o of m.bar.objs || []) { if (!o.alive) continue; const d = o.pos.distanceTo(body.pos); if (d < bd) { bd = d; tgt = o; } }
        B.tgt = tgt;
        const p = new V3();
        if (tgt) {
          const big = Math.min(60, (tgt.radius || 2) * 1.2), tight = m.tight, low = m.st && m.st.type === "infil";
          let ok = false;
          for (const D of tight ? [22, 14, 8] : [45 + big, 30 + big, 18 + big]) {
            for (let k = 0; k < 10 && !ok; k++) {
              const a = B.th + k * 0.63;
              p.set(tgt.pos.x + Math.cos(a) * D, 0, tgt.pos.z + Math.sin(a) * D);
              const gy = w.h(p.x, p.z);
              p.y = low ? gy + 5 : Math.max(gy + 6, tgt.pos.y + (tight ? 1 : 8));
              if (free(w, p) && w.col.visible(p, tgt.pos, 0.8, tgt.unit || null)) ok = true;
            }
            if (ok) break;
          }
          if (!ok) { p.copy(tgt.pos); p.y += (tgt.radius || 2) + 6; }
          B.fire = true;
          const v = p.clone().sub(body.pos); const L = v.length();
          body.vel.copy(v).multiplyScalar(L > 0.01 ? Math.min(60, L / dt) / L : 0);
          if (L > 60 * dt) p.copy(body.pos).addScaledVector(v, (60 * dt) / L);   // 한 프레임에 2m 까지 (순간 이동하지 않는다)
          if (!free(w, p)) p.y += 4;
          body.pos.copy(p);
          _m.lookAt(body.pos, tgt.pos, UP); body.quat.setFromRotationMatrix(_m);
        } else {
          B.fire = false;
          // 이동: 다음 구역 쪽으로 (지상 25m, 실내는 순간 이동에 가깝게 구역 가운데 위로)
          const T = G && !(m.bar && m.bar.kind === "vent" && Math.hypot(body.pos.x - G.pos.x, body.pos.z - G.pos.z) < 26) ? G.pos : m.target; if (T) {   // 출입구는 문 앞에서 안쪽(구역 중심)으로 통과
            const v = new V3(T.x - body.pos.x, 0, T.z - body.pos.z), L = v.length(), sp = (m.tight ? 30 : 45) * dt;
            if (L > 12) { p.copy(body.pos).addScaledVector(v, Math.min(sp, L) / L); const gy = w.h(p.x, p.z); p.y = m.tight ? gy + 4 : Math.max(gy + 25, body.pos.y - 1); for (let i = 0; i < 6 && w.col.solidAt(p, 1.2); i++) p.y += 6; body.pos.copy(p); body.vel.copy(v).multiplyScalar(45 / Math.max(1, L)); _m.lookAt(body.pos, new V3(T.x, p.y, T.z), UP); body.quat.setFromRotationMatrix(_m); }
            else body.vel.set(0, 0, 0);
          }
        }
        body.angVel && body.angVel.set(0, 0, 0);
      } else B.tgt = null;
      const hp0 = me.hp + (me.shield || 0), al0 = me.alive;
      s.update(dt);
      if (al0 && me.alive) B.dmgIn += Math.max(0, hp0 - me.hp - (me.shield || 0));
      if (al0 && !me.alive) B.deaths++;
    };
    // 미션 하나: 끝나거나(승·패) 15분(게임 시간)이 지나거나 4분 동안 진척(격추·단계)이 없으면 멈춘다
    B.mission = (maxFrames) => {
      const m = B.m; let n = 0;
      while (n++ < maxFrames && m.state !== "done") {
        B.frame();
        const prog = m.kills * 10 + m.si * 1000 + m.wave * 100 + (m.phase === "fight" ? 1 : 0);
        if (prog !== B.lastProg) { B.lastProg = prog; B.stuck = 0; } else B.stuck += 1 / 30;
        if (B.stuck > 240 || m.time - B.t0 > 1500) return { done: false, why: B.stuck > 240 ? "stuck" : "time" };
      }
      return { done: m.state === "done" };
    };
    B.stat = () => { const m = B.m, me = m.me; return { n: m.op.n, state: m.state, win: !!m.bossDead, si: m.si, N: m.N, phase: m.phase, type: m.st && m.st.type, lives: m.lives, kills: m.kills, t: Math.round(m.time - B.t0), pts: Math.floor(me.aos.pts), up: Object.values(me.aos.up).join(""), dmgIn: Math.round(B.dmgIn), src: Object.entries(B.src).map(([k, v]) => `${k} ${Math.round(v)}`).join(" / "), stk: B.stk, deaths: B.deaths, hp: Math.round(me.hp), left: m.list.filter((a) => a.alive).length, boss: (m.list.find((a) => a.alive && a.bossBar) || {}).name, bossHp: (() => { const b = m.list.find((a) => a.alive && a.bossBar); return b ? Math.round(100 * b.hp / b.maxHp) : null; })() }; };
  }, [CAMP, TIER, M0, GEAR]);
  let cleared = 0;
  for (let i = 0; i < N; i++) {
    const st = await page.evaluate(() => window.BOT.start());
    const t0 = Date.now(); let r = null, last = null;
    for (let k = 0; k < 400; k++) {   // 600프레임(20초)씩 끊어 돌린다
      r = await page.evaluate(() => window.BOT.mission(600));
      last = await page.evaluate(() => window.BOT.stat());
      if (r.done || r.why) break;
    }
    const tag = last.win ? "✓ 성공" : r.why ? `… 멈춤(${r.why})` : "✗ 실패";
    console.log(`[${CAMP} ${TIER}] 미션 ${st.n} (${st.map}) ${tag} · 게임 ${last.t}초 · 실제 ${Math.round((Date.now() - t0) / 1000)}초 · 목숨 ${st.lives}→${last.lives} · 격추 ${last.kills} · 받은 피해 ${last.dmgIn} (${last.src}) · 추락 ${last.deaths} · ⓟ ${last.pts} · 업 ${last.up}${last.win ? "" : ` · 스테이지 ${last.si + 1}/${last.N} ${last.type} ${last.phase} 남은 적 ${last.left}${last.boss ? ` · ${last.boss} ${last.bossHp}%` : ""}`}`);
    if (!last.win) break;
    cleared++;
  }
  console.log(`[${CAMP} ${TIER}] 미션 ${M0}부터 ${cleared}/${N}개 연속 성공`);
  if (errs.length) console.log("page errors:", errs.slice(0, 5).join("\n"));
  await b.close();
})();
