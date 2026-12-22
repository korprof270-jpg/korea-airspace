// 돌파 작전 배치 검사(자기 몸·포탑 자체 충돌은 뺀다): 작전마다 단계를 차례로 열어, 놓인 적·장치·목표가 구조물 속·땅 밑·물속에 있지 않은지 본다
//  사용: node tools/dev/strike-spawn-check.cjs <진영:작전> ... | --slice k/n (지역 맵 작전 전부를 n 등분한 k 번째) [--shots]   (서버: cd sim && python3 -m http.server 8765)
const { chromium } = require("playwright");
const A = process.argv.slice(2), SH = A.includes("--shots"), OUT = process.env.OUT || ".";
(async () => {
  const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  const page = await b.newPage({ viewport: { width: 800, height: 450 } });
  const errs = []; page.on("pageerror", (e) => errs.push(e.message + " " + (e.stack || "").split("\n")[1]));
  await page.goto(`http://localhost:${process.env.PORT || 8765}/index.html`); await page.waitForFunction(() => !!window.__game, null, { timeout: 30000 });
  await page.evaluate(() => { window.__game.frame = () => {}; window.__game.ui.hide(); });
  let L = A.filter((a) => /^\w+:\d+$/.test(a));
  const si = A.indexOf("--slice");
  if (si >= 0) { const [k, n] = A[si + 1].split("/").map(Number); const all = await page.evaluate(async () => { const R = await import("/js/modes/strikerun.js"), S = await import("/js/maps/stagevar.js"), P = await import("/js/modes/regionplan.js"), o = []; for (const c of R.CAMPS) for (let i = 1; i <= 30; i++) if (P.PLAN[S.strikeMapId(R.campMap(c.id, i), i)]) o.push(c.id + ":" + i); return o; }); L = all.filter((_, i) => i % n === k); }
  let bad = 0;
  for (const a of L) {
    const [c, op] = a.split(":");
    const r = await page.evaluate(async ([c, op]) => {
      const g = window.__game, R = await import("/js/modes/strikerun.js"), { Session } = await import("/js/session.js");
      if (g.session) { g.session.dispose(); g.session = null; }
      const s = (g.session = new Session(g, { mode: "strike", camp: c, op: +op, map: R.campMap(c, +op), tier: "normal", party: "solo" })); g.state = "play";
      const m = s.mode, w = s.world, out = [], seen = []; for (let i = 0; i < 400 && m.state !== "run"; i++) s.update(1 / 30);
      const bh = w.h(m.home.x, m.home.z); if (w.waterY !== undefined && bh < w.waterY) out.push("출발 기지가 물속"); if (w.col.solidAt(s.player.body.pos.clone().setY(s.player.body.pos.y + 0.8), 0.3)) out.push("출발 자리가 막힘");
      const chk = (tag) => { let n = 0; for (const e of m.list) { if (!e.alive || e.isPlayer) continue; n++; const p = m._apos(e), h = w.h(p.x, p.z), nm = (e.name || e.type || e.kind || "?") + "@" + [p.x, p.y, p.z].map(Math.round); if (p.y < h - 1.2) out.push(`${tag} 땅 밑 ${nm} (${(p.y - h).toFixed(1)})`); if (w.waterY !== undefined && p.y < w.waterY - 0.3) out.push(`${tag} 물속 ${nm}`); const B = w.col.solidAt(p.clone().setY(p.y + 1.2), 0.1); if (B && !e.wp && !B.owner && !B.dyn && B.tag !== "turret") out.push(`${tag} 구조물 속 ${nm} ${typeof B.tag === "string" ? B.tag : ""}`); } return n; };
      for (let i = 0; i < m.N; i++) {
        try {
          if (i) { m.phase = "rest"; if (m._options && i < m.N - 1) { m.opts = m._options(i); m.optsFor = i; m.pickIdx[i] = 0; } m._go(i); }
          for (let k = 0; k < 20; k++) { s.player.body.vel.set(0, 0, 0); m.me.hp = m.me.maxHp; s.update(1 / 30); }
          const t = m.target, th = t && w.h(t.x, t.z); seen.push(`${(m.st && m.st.name) || i}:${chk("[" + (i + 1) + "]")}`);
          if (t && w.waterY !== undefined && th < w.waterY && t.y < w.waterY) out.push(`[${i + 1}] 목표가 물속`);
        } catch (e) { out.push(`[${i + 1}] 오류 ${e.message.slice(0, 80)} ${(e.stack || "").split("\n")[1]}`); }
      }
      return { id: w.def.id, seen, out };
    }, [c, op]).catch((e) => ({ id: "?", seen: [], out: [e.message.slice(0, 200)] }));
    if (r.out.length) bad++; console.log(r.out.length ? "✗" : "✓", a, r.id, r.seen.join(" · ")); for (const o of r.out.slice(0, 8)) console.log("    ", o);
    if (SH) { await page.evaluate(() => { const g = window.__game, m = g.session.mode, w = g.session.world; const f = m.fin, c = g.session.camera, h = m.gate; c.position.set(h.x - (f.x - h.x) * 0.5, w.h(h.x, h.z) + 60, h.z - (f.z - h.z) * 0.5); c.lookAt(f.x, w.h(f.x, f.z) + 20, f.z); g.renderer.setRenderTarget(null); g.renderer.render(w.scene, c); }); await page.screenshot({ path: `${OUT}/sp_${c}_${op}.jpg`, type: "jpeg", quality: 80 }); }
  }
  console.log(bad ? `문제 ${bad}개 작전` : "문제 없음", errs.length ? "오류 " + errs.slice(0, 3).join(" | ") : ""); await b.close(); process.exit(bad || errs.length ? 1 : 0);
})();
