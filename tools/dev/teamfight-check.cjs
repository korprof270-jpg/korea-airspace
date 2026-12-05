// 팀 파이트 점검: 두 전용 맵(tf_hall · tf_plaza)에서 AI 대 AI 전체 경기(+ 스크립트 플레이어)를 헤드리스로 돌려
//  라운드 · 점수 · 첫 교전 시각 · 격추 · 비콘 점령 · 스폰/아이템 자리 유효성 · 길찾기 연결 · 페이지 오류 · 높음/보통 화질 삼각형·드로콜을 출력
//  사용: node tools/dev/teamfight-check.cjs [맵 ...] [--shots] [--size=4] [--diff=normal]
const { chromium } = require("playwright");
const args = process.argv.slice(2), SHOTS = args.includes("--shots");
const opt = (k, d) => ((args.find((a) => a.startsWith(`--${k}=`)) || "").split("=")[1]) || d;
const maps = args.filter((a) => !a.startsWith("--")); const MAPS = maps.length ? maps : ["tf_hall", "tf_plaza"];
const IDLE = args.includes("--idle");
const SIZE = +opt("size", 4), DIFF = opt("diff", "normal");
(async () => {
  const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  const page = await b.newPage({ viewport: { width: 960, height: 540 } });
  page.setDefaultTimeout(0);
  const errs = []; page.on("pageerror", (e) => errs.push(e.message + " " + (e.stack || "").split("\n")[1]));
  await page.goto("http://localhost:8765/index.html");
  await page.waitForFunction(() => !!window.__game, null, { timeout: 30000 });
  await page.evaluate(() => { window.__game.frame = () => {}; window.__game.ui.hide(); });
  let fails = 0;
  const bad = (m) => { fails++; console.log("  ✗ " + m); };
  for (const id of MAPS) {
    console.log(`[${id}] 인원 ${SIZE}:${SIZE} · 난이도 ${DIFF}`);
    // 1) 구조 점검: 스폰 · 아이템 · 비콘 · 길찾기
    const st = await page.evaluate(async ([id, size, diff]) => {
      const g = window.__game, { Session } = await import("/js/session.js");
      if (g.session) { g.session.dispose(); g.session = null; }
      const s = (g.session = new Session(g, { mode: "survival", variant: "tf", map: id, size, role: "gunner", difficulty: diff, bots: 0, time: 0, noDirector: true, dda: false })); g.state = "play";
      const m = s.mode, tf = s.map.tf, col = s.world.col, out = { badSp: [], badPad: [], nav: {}, pts: m.nav.pts.length };
      const inside = (p, r) => col.blocked({ x: p[0], y: p[1], z: p[2], clone() { return this; }, ...{} }, r);
      const V = (p) => new (m.bpos.constructor)(p[0], p[1], p[2]);
      tf.spawns.forEach((L, t) => L.forEach((p, i) => { if (col.blocked(V(p), 1.6)) out.badSp.push(`t${t}#${i}`); }));
      tf.pads.forEach((d, i) => { const h = col.hitBy(V(d.p), 1.2); if (h) out.badPad.push(`${d.t}#${i}@${d.p}` + (h === true ? " terrain" : ` by c=(${h.c.x.toFixed(0)},${h.c.y.toFixed(0)},${h.c.z.toFixed(0)})`)); });
      out.beaconBlocked = col.blocked(V(tf.beacon), 1.5);
      // 연결: 한쪽 스폰 → 비콘 · 모든 아이템 · 반대 스폰
      const N = m.nav, key = (p) => N.nearest(V(p)), a0 = key(tf.spawns[0][0]);
      const reach = (p) => { const e = key(p); const r = N.find(a0, e); return !!r; };
      out.nav.beacon = reach(tf.beacon); out.nav.enemyBase = reach(tf.spawns[1][0]);
      out.nav.pads = tf.pads.filter((d) => !reach([d.p[0], d.p[1], d.p[2]])).map((d) => d.t);
      // 최소 비행로: 격자 점들 사이 틈이 8m 이상인 간선이 있는가는 clear(r=1.4)로 보장 — 연결된 점 비율
      const seen = new Set([a0]), q = [a0]; while (q.length) { const i = q.pop(); for (const [j] of N.adj[i]) if (!seen.has(j)) { seen.add(j); q.push(j); } }
      out.nav.connected = +(seen.size / N.pts.length).toFixed(3);
      return out;
    }, [id, SIZE, DIFF]);
    console.log(`  스폰 막힘 ${st.badSp.length ? "✗ " + st.badSp : "없음"} · 아이템 자리 막힘 ${st.badPad.length ? "✗ " + st.badPad : "없음"} · 비콘 ${st.beaconBlocked ? "✗ 막힘" : "열림"} · 길찾기 점 ${st.pts}`);
    console.log(`  연결: 비콘 ${st.nav.beacon} · 적 기지 ${st.nav.enemyBase} · 닿지 않는 아이템 ${JSON.stringify(st.nav.pads)} · 최대 덩어리 비율 ${st.nav.connected}`);
    if (st.badSp.length || st.badPad.length || st.beaconBlocked || !st.nav.beacon || !st.nav.enemyBase || st.nav.pads.length || st.nav.connected < 0.9) bad("구조 점검 실패");

    // 2) 전체 경기 (스크립트 플레이어: 비콘 쪽으로 길찾기로 이동, 교전 중이면 제자리)
    const r = await page.evaluate(async ([id, size, diff, shots, IDLE]) => {
      const g = window.__game, THREE = await import("/vendor/three.module.min.js");
      const m = g.session.mode, s = g.session, me = m.me;
      const kills = [0, 0], t0 = performance.now(); let firstContact = null, t = 0, steps = 0, capEv = 0, ticketMin = [1e9, 1e9], maxPh = {};
      const orig = m._onKill.bind(m); m._onKill = (a, k) => { kills[a.team === 0 ? 1 : 0]++; if (firstContact === null) firstContact = t; return orig(a, k); };
      const sp0 = s.player;
      while (m.state !== "done" && t < 900 && steps < 60000) {
        // 스크립트 플레이어
        if (!IDLE && me.alive && m.phase === "play") {
          const goal = m._steer ? m._steer(me, m.bpos) : null;
          const tgt = goal || m.bpos, B = sp0.body, d = tgt.clone().sub(B.pos), L = d.length();
          if (L > 3) { d.multiplyScalar(14 / L); B.vel.lerp(d, 0.1); B.pos.addScaledVector(B.vel, 1 / 30); }
          // 가장 가까운 적을 바라보고 쏜다 (사람 대신 간단한 사수)
          let nt = null, nd = 1e9; for (const e of m.fighters[1]) if (e.alive) { const dd = e.pos.distanceTo(B.pos); if (dd < nd && dd < 90 && s.world.col.raycast(B.pos, e.pos.clone().sub(B.pos).normalize(), dd, 1.6, 0.3) < 0) { nd = dd; nt = e; } }
          if (nt) B.quat.setFromRotationMatrix(new THREE.Matrix4().lookAt(B.pos, nt.pos, new THREE.Vector3(0, 1, 0)));
          g.input.isHeld = (k) => k === "fire" && !!nt;
        }
        s.update(1 / 30); t += 1 / 30; steps++;
        if (firstContact === null) for (const a of m.fighters[0]) if (a.kind === "bot" && a.ai.target && a.ai.los && a.ai.target.team !== a.team) { firstContact = t; break; }
        ticketMin = ticketMin.map((v, i) => Math.min(v, m.tickets[i]));
      }
      return { done: m.state, t: +t.toFixed(0), wins: m.wins, log: m.log.map((l) => `R${m.log.indexOf(l) + 1}:${l.win === 0 ? "청" : l.win === 1 ? "홍" : "무"}(${l.why},${l.rt.toFixed(0)}s)`), score: Math.round(me.score), kills, firstContact: firstContact === null ? null : +firstContact.toFixed(1), ticketMin, wall: Math.round((performance.now() - t0) / 1000), tags: m.tags, teamWin: m.teamWin, phase: m.phase };
    }, [id, SIZE, DIFF, SHOTS, IDLE]);
    console.log(`  경기 ${r.done} · 시뮬 ${r.t}s(실제 ${r.wall}s) · 라운드 ${r.log.join(" ")} · 승수 청 ${r.wins[0]} : 홍 ${r.wins[1]} · 내 점수 ${r.score}`);
    console.log(`  격추 청 ${r.kills[0]} / 홍 ${r.kills[1]} · 첫 교전 ${r.firstContact}s · 최저 티켓 ${r.ticketMin} · 비콘 승 ${r.log.filter((x) => x.includes("beacon")).length}라운드`);
    if (r.done !== "done") bad(`경기가 끝나지 않음 (phase ${r.phase})`);
    if (r.firstContact === null || r.firstContact > 40) bad(`첫 교전이 느림 (${r.firstContact})`);
    if (r.kills[0] + r.kills[1] < 4) bad("격추가 너무 적음");

    // 3) 화질별 삼각형 · 드로콜
    for (const q of ["high", "med", "low"]) {
      const p = await page.evaluate(async ([id, q, size, diff]) => {
        const g = window.__game; g.q = q;
        const { Session } = await import("/js/session.js");
        if (g.session) { g.session.dispose(); g.session = null; }
        const s = (g.session = new Session(g, { mode: "survival", variant: "tf", map: id, size, role: "gunner", difficulty: diff, bots: 0, time: 0, noDirector: true, dda: false })); g.state = "play";
        for (let i = 0; i < 60; i++) s.update(1 / 30);
        const inf = g.renderer.info; inf.autoReset = false; inf.reset(); s.render();
        const o = { calls: inf.render.calls, tris: inf.render.triangles }; inf.autoReset = true; return o;
      }, [id, q, SIZE, DIFF]);
      console.log(`  화질 ${q}: 삼각형 ${p.tris.toLocaleString()} · 드로콜 ${p.calls}`);
      if (q === "high" && p.tris > 250000) bad(`높음 화질 삼각형 ${p.tris} > 250k`);
    }
  }
  console.log(errs.length ? `페이지 오류 ${errs.length}건:\n  ` + errs.slice(0, 6).join("\n  ") : "페이지 오류 없음");
  if (errs.length) fails++;
  console.log(fails ? `실패 ${fails}건` : "teamfight ok");
  await b.close(); process.exit(fails ? 1 : 0);
})();
