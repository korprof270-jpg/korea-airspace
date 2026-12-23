// 돌파 작전 임무 순서 시험: 캠페인 미션을 처음부터 본진 앞까지 — 구역마다 전원 끊기 → 본 임무 → 마무리 → 다음 구역이 차례로 되는지
//  사용: PORT=8765 node tools/dev/strike-steps-check.cjs earth:1 machine:12 ...   (SHOT_DIR 를 주면 마무리 장면을 찍는다)
const { chromium } = require("playwright");
(async () => {
  const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] }), p = await b.newPage({ viewport: { width: 1100, height: 620 } });
  let bad = 0; p.on("pageerror", (e) => { bad++; console.log("ERR", e.stack.slice(0, 400)); });
  await p.goto(`http://localhost:${process.env.PORT || 8765}/index.html`); await p.waitForFunction(() => !!window.__game);
  await p.evaluate(() => { window.__game.frame = () => {}; window.__game.ui.hide(); });
  for (const arg of process.argv.slice(2)) {
    const [c, op] = arg.split(":");
    const first = await p.evaluate(async ({ c, op }) => {
      const g = window.__game, { Session } = await import("/js/session.js"), R = await import("/js/modes/strikerun.js"); if (g.session) g.session.dispose();
      const s = (g.session = new Session(g, { mode: "strike", camp: c, op: +op, map: R.campMap(c, +op), tier: "normal", party: "solo" })); g.state = "play";
      const m = s.mode; for (let i = 0; i < 500 && m.state !== "run"; i++) s.update(1 / 30); m.me.invulnerable = true; m.comms.push = ((f) => function (l, o) { (window.__said = window.__said || []).push((l || "").replace("{n}", (o && o.n) || "")); return f.call(this, l, o); })(m.comms.push); return `${s.world.def.id} N${m.N}`;
    }, { c, op });
    console.log(`[${arg}] ${first}`);
    for (let z = 0; z < 6; z++) {
      const r = await p.evaluate(async () => {
        const s = window.__game.session, m = s.mode, B = s.player.body, log = [], step = (n) => { for (let i = 0; i < n; i++) { m.me.hp = m.me.maxHp; m.lives = 5; s.update(1 / 30); } }, tp = (q, up = 6) => { B.pos.set(q.x, q.y + up, q.z); B.vel.set(0, 0, 0); };
        if (m.st.last || m.st.surfA) return { end: 1, steps: m._stepList().map((x) => x[0]), name: m.st.name };
        const si = m.si, name = m.st.name, type = m.st.type, H = (t) => t.map((x) => (x[1] ? "✓" : "") + x[0]).join(" → "); log.push(H(m._stepList()));
        if (m.phase === "rest") { tp(m.target, 25); m._enter(); } step(3); log.push(H(m._stepList()));
        window.__said = []; const kill = (a) => { a.invulnerable = false; m.combat.kill(a, m.me); };
        let pw = 0; if (m.mx && m.mx.pw) { pw = m.mx.pw.length; if (!m.mx.parts.every((a) => a.shielded)) log.push("✗ 보호막 없음"); for (const a of m.mx.pw) kill(a); step(2); if (m.mx.parts.some((a) => a.shielded)) log.push("✗ 보호막이 안 풀림"); }
        let t = 0; const xk = m.mx && m.mx.xk;
        while (m.phase === "fight" && !m.task && m.si === si && t < 400) { const mx = m.mx; if (xk || (mx && mx.def)) { if (t > 6) m._devDone(); } else for (const a of m.list.slice()) if (a.alive && !a.invulnerable) kill(a); step(3); t++; }
        const task = m.task ? { l: m._objText(), n: m.task.n } : null; if (m.task) log.push(H(m._stepList()));
        return { si, name, type, pw, task, log, t, map: s.world.def.id, items: m.task ? m.task.items.map((x) => x.p.toArray()) : 0 };
      });
      if (r.end) { console.log(`  본진 ${r.name}: ${r.steps.join(" → ")}`); break; }
      if (process.env.SHOT_DIR && r.task) { await p.evaluate(() => { const s = window.__game.session, m = s.mode, q = m.task.items[0].p, B = s.player.body; for (let i = 0; i < 40; i++) { B.pos.set(q.x + 24, q.y + 9, q.z + 22); B.vel.set(0, 0, 0); s.update(1 / 60); } B.quat.setFromUnitVectors(B.pos.clone().set(0, 0, -1), B.pos.clone().set(-24, -7, -22).normalize()); s.update(1 / 120); s.render(); }); await p.screenshot({ path: `${process.env.SHOT_DIR}/step_${c}_${op}_${r.si}.jpg`, type: "jpeg", quality: 85 }); }
      const e = await p.evaluate((si) => {
        const s = window.__game.session, m = s.mode, B = s.player.body; let n = 0;
        while (m.task && n++ < 30) { const it = m.task.items.find((x) => x.on); if (!it) break; if (it.a) m.combat.kill(it.a, m.me); else { B.pos.copy(it.p).setY(it.p.y + 5); B.vel.set(0, 0, 0); } m.me.hp = m.me.maxHp; m.lives = 5; s.update(1 / 30); s.update(1 / 30); }
        return { next: m.si, ph: m.phase, nm: m.st.name, said: (window.__said || []).slice(-6) };
      }, r.si);
      const ok = e.next === r.si + 1 && (r.task || r.type === "collapse") && !r.log.some((x) => x.startsWith("✗")); if (!ok) bad++;
      console.log(`  ${ok ? "✓" : "✗"} ${r.si + 1} ${r.name}(${r.type}) 전원 ${r.pw} · 마무리 ${r.task ? r.task.l + "/" + r.task.n : "없음"} → ${e.nm} ${ok ? "" : JSON.stringify(r) + JSON.stringify(e)}\n     ${r.log.join("\n     ")}\n     “${e.said.join(" / ")}”`);
      if (e.next === r.si) break;
    }
  }
  console.log(bad ? `문제 ${bad}` : "문제 0"); await b.close(); process.exit(bad ? 1 : 0);
})().catch((e) => { console.log(e); process.exit(1); });
