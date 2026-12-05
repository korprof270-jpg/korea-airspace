// 돌파 작전 · 이동 중 매복 + 적 역할 섞기 점검 (modes/strikeambush.js)
//  맵·작전마다 작전 하나를 처음부터 끝까지: 각 이동 구간을 비행로를 따라 40m/s 로 날아가며
//   · 구간마다 정해진 매복(종류·길 위 자리), 실제로 터진 매복, 나타난 적이 길(꺾은선)에서 얼마나 떨어졌는지, 지형·벽 속(충돌체)·실내 격자 밖에 나타났는지
//   · (교전 거리에서 구역 교전이 먼저 시작돼도 구역 반경 안까지는 길을 따라 계속 난다 — 매복은 그때까지 터질 수 있다)
//   · 터질 때 조종사까지 거리 · 구간 동안 맞은 피해(참고) · 정지 상태 5초 동안 매복이 터지지 않는지(멈춰 있으면 안 터진다)
//  + 작전 첫/마지막 쪽 스테이지마다 교전 파(_fightWaves)의 적 수·역할 구성 (실제로 _group 으로 놓아 세고 지운다)
//  사용: node tools/dev/ambush-check.cjs [맵:작전 ...]   (기본: city_r1:1 city_r1:5 city_r2:6 island_r3:10 city:15 canyon:13)
const { chromium } = require("playwright");
const args = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const RUNS = (args.length ? args : ["city_r1:1", "city_r1:5", "city_r2:6", "island_r3:10", "city:15", "canyon:13"]).map((s) => { const [m, o] = s.split(":"); return { map: m, op: +o || 1 }; });
(async () => {
  const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  const page = await b.newPage({ viewport: { width: 960, height: 540 } });
  const errs = []; page.on("pageerror", (e) => errs.push(e.message + " " + (e.stack || "").split("\n")[1]));
  await page.goto("http://localhost:8765/index.html");
  await page.waitForFunction(() => !!window.__game, null, { timeout: 30000 });
  await page.evaluate(() => { window.__game.frame = () => {}; window.__game.ui.hide(); });
  let bad = 0;
  for (const R of RUNS) {
    const r = await page.evaluate(async ({ map, op }) => {
      const g = window.__game, { Session } = await import("/js/session.js");
      if (g.session) { g.session.dispose(); g.session = null; }
      const s = (g.session = new Session(g, { mode: "strike", map, op, difficulty: "normal" })); g.state = "play";
      const m = s.mode, me = m.me, B = s.player.body, w = s.world, col = w.col, step = (n = 1) => { for (let i = 0; i < n; i++) s.update(1 / 30); };
      for (let i = 0; i < 400 && m.state !== "run"; i++) step();
      const out = { map, op, N: m.N, indoor: !!w.def.indoor, legs: [], mix: [], issues: [] };
      const live = () => m.combat.actors.filter((a) => a.team === 1 && a.alive);
      for (let si = 0; si < m.N && m.state === "run"; si++) {
        if (m.si !== si) break;
        step(2);   // 매복 자리 정하기 (첫 update — 실내 길 격자)
        const A = m.amb, leg = A.leg, L = leg && leg.L ? Math.round(leg.L) : 0;
        const plan = A.A.map((ab) => `${ab.kind}@${Math.round(ab.s)}m`);
        // 정지 5초: 터지면 안 된다
        const n0 = A.log.length; let hurt0 = 0;
        for (let i = 0; i < 150; i++) { hurt0 += me.maxHp - me.hp; me.hp = me.maxHp; B.vel.set(0, 0, 0); step(); }
        if (A.log.length > n0) out.issues.push(`스테이지 ${si + 1}: 멈춰 있는데 매복이 터짐`);
        // 길을 따라 40m/s 로 (실외: 지형 위 24m · 실내: 길 격자 높이)
        const P = leg && leg.P ? leg.P : [m.wpFrom || me.pos.clone()].concat(m.wps || [m.target]);
        let hurt = 0, peak = 0, k = 1, pos = P[0].clone(), stuck = 0;
        const sp = 40 / 30;
        while ((m.phase === "rest" || m._dz(me.pos) > m.enterR) && k < P.length && stuck++ < 30 * 120) {   // 교전 거리에서 먼저 시작돼도 구역 안까지 길을 따라
          const t = P[k], dx = t.x - pos.x, dz = t.z - pos.z, d = Math.hypot(dx, dz);
          if (d <= sp) { pos.set(t.x, 0, t.z); k++; } else { pos.x += (dx / d) * sp; pos.z += (dz / d) * sp; }
          const y = m._airY(pos.x, pos.z, m.tight ? 5 : 24); const q = pos.clone().setY(y);
          for (let j = 0; j < 20 && col.blocked(q, 1.2); j++) q.y += 3;
          B.pos.copy(q); B.vel.set(0, 0, 0);
          hurt += me.maxHp - me.hp; me.hp = me.maxHp; step();
          peak = Math.max(peak, live().length);
        }
        // 구간의 매복 기록
        const got = A.log.filter((e) => e.si === si).map((e) => {
          const pr = leg && leg.P ? A._proj(e.at) : { d: 0 };
          const ds = e.pos.map((p) => Math.round(leg && leg.P ? A._proj(p).d : 0));
          const inside = e.pos.filter((p, i) => (e.kind === "turret" && i === 0 ? col.blocked(p.clone().setY(p.y + 5.5), 1.0) : col.blocked(p, 0.6)) || (w.def.land && !w.def.land(p.x, p.z)) || (leg && leg.nav && !A._navOk(p.x, p.z))).length;
          const under = e.pos.filter((p) => p.y < w.h(p.x, p.z) - 0.5).length;
          if (inside || under) out.issues.push(`스테이지 ${si + 1}: ${e.kind} 매복 ${inside + under}기가 지형·벽 속`);
          return `${e.kind}×${e.n}(자리-길 ${Math.round(pr.d)}m · 적-길 ${ds.join("/")}m${inside ? ` · 벽속 ${inside}` : ""})`;
        });
        out.legs.push(`스테이지 ${si + 1} ${m.st.type}${m.st.surf ? "(지상)" : ""} · 길 ${L}m · 정한 매복 [${plan.join(", ") || "없음"}] · 터진 매복 [${got.join(", ") || "없음"}] · 적 최대 ${peak} · 이동 피해 ${Math.round(hurt)} · 정지 피해 ${Math.round(hurt0)}`);
        if (m.phase === "rest") { const T = m.target.clone(); T.y = Math.max(T.y, w.h(T.x, T.z)) + 20; for (let i = 0; i < 60 && m.phase === "rest"; i++) { B.pos.copy(T); B.vel.set(0, 0, 0); me.hp = me.maxHp; step(); } }
        if (si === m.N - 1 || m.st.last) break;
        for (const a of m.list) if (a.alive) { a.remoteKill = true; m.combat.kill(a, null); }
        m._cleared(); if (m.shop) m.shop.close(); step(2);
        const left = m.amb.A.reduce((n, ab) => n + ab.acts.filter((a) => a.alive).length, 0);
        if (left) out.issues.push(`스테이지 ${si + 1} 확보 뒤 매복 적 ${left}기가 남음`);
      }
      // 역할 구성: 스테이지마다 교전 파를 실제로 놓아 센다
      const tierOf = (await import("/js/modes/strikeambush.js")).tierOf, cntK = (await import("/js/modes/strikeambush.js")).cntK;
      for (let si = 0; si < m.N; si++) {
        m.si = si;
        const W = m._fightWaves(si).filter((x) => Array.isArray(x)), tally = {}; let n = 0;
        for (const spec of W) { m._rng(si * 10); for (const a of m._group(spec, m.target)) { const k = a.botKind || (a.unit && a.unit.type) || a.kind; tally[k] = (tally[k] || 0) + 1; n++; m.combat.removeActor(a); } }
        out.mix.push(`  스테이지 ${si + 1}: tier ${tierOf(m, si).toFixed(2)} · 수 배율 ${cntK(m, si).toFixed(2)} · 졸개 파 ${W.length}개 ${n}기 — ${Object.entries(tally).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(", ")}`);
      }
      g.session.dispose(); g.session = null;
      return out;
    }, R);
    console.log(`[${r.map} · 작전 ${r.op}${r.indoor ? " · 실내" : ""}] 스테이지 ${r.N}개`);
    for (const l of r.legs) console.log("  " + l);
    console.log("  교전 파 구성:"); for (const l of r.mix) console.log("  " + l);
    if (r.issues.length) { bad += r.issues.length; console.log("  ✗ " + r.issues.join("\n  ✗ ")); } else console.log("  ✓ 문제 없음");
  }
  console.log(`\n문제 ${bad}건 · ${errs.length ? "페이지 오류:\n" + errs.slice(0, 5).join("\n") : "페이지 오류 없음"}`);
  await b.close();
})();
