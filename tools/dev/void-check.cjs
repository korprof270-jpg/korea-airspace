// 허공이 있는 야외 맵(def.land)에서 적·목표가 땅 밖으로 나가는지: 작전의 모든 단계를 강제로 열어 전투를 돌리며 적 위치를 본다
//  떨어짐 = 가까운 땅보다 15m 넘게 아래 · 떠돎 = 땅에서 45m 넘게 바깥 · 지상 유닛은 땅 밖이면 바로 실패
//  사용: node tools/dev/void-check.cjs [진영:작전[:난이도] ...] [--port=8765]   (작전마다 창 하나씩 나란히)
const { chromium } = require("playwright"), args = process.argv.slice(2);
const port = ((args.find((a) => a.startsWith("--port=")) || "").slice(7)) || 8765, L = args.filter((a) => !a.startsWith("--"));
const ops = L.length ? L : ["machine:12", "ail:4", "ail:5", "ail:9"];
(async () => {
  const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  let bad = 0;
  await Promise.all(ops.map(async (key) => {
    const [c, n, tier = "normal"] = key.split(":"), page = await b.newPage({ viewport: { width: 320, height: 180 } }), errs = []; page.on("pageerror", (e) => errs.push(e.message));
    try {
      await page.goto(`http://localhost:${port}/index.html`); await page.waitForFunction(() => !!window.__game, null, { timeout: 60000 });
      const r = await page.evaluate(async ([c, n, tier]) => {
        const g = window.__game, { Session } = await import("/js/session.js"), R = await import("/js/modes/strikerun.js"), K = await import("/js/maps/orbit-kit.js");
        g.frame = () => {}; g.ui.hide();
        const s = g.session = new Session(g, { mode: "strike", camp: c, op: +n, map: R.campMap(c, +n), tier, difficulty: "normal" }); g.state = "play";
        const m = s.mode, w = s.world, land = w.def.id === "orbit" ? K.onFloor : (x, z) => w.def.land(x, z), out = [], t0 = performance.now();
        const near = (x, z) => { if (land(x, z)) return { d: 0, h: w.h(x, z) }; for (let r = 4; r < 200; r += 6) for (let k = 0; k < 16; k++) { const X = x + Math.cos(k * 0.3927) * r, Z = z + Math.sin(k * 0.3927) * r; if (land(X, Z)) return { d: r, h: w.h(X, Z) }; } return { d: 200, h: 0 }; };
        for (let i = 0; i < 400 && m.state !== "run"; i++) s.update(1 / 30);
        const seen = new Map(); let enemies = new Set(), low = 0;
        for (let si = 0; si < m.N; si++) {
          if (si) { m.phase = "rest"; for (const a of m.combat.actors) if (a.team === 1 && a.alive) m.combat.kill(a, null); m.pickIdx[si] = 0; m._go(si); }
          const C = m.target || m.cur, B = s.player.body;
          for (let f = 0; f < 900 && performance.now() - t0 < 80000; f++) {
            const a = f * 0.012; if (m.me) { m.me.hp = m.me.maxHp; } const x = C.x + Math.cos(a) * 30, z = C.z + Math.sin(a) * 30; B.pos.set(x, near(x, z).h + 22, z); B.vel.set(0, 0, 0);
            s.update(1 / 30);
            if (f % 15) continue;
            for (const e of m.combat.actors) {
              if (!e.alive || e.team !== 1 || e.pos.lengthSq() < 0.01) continue; enemies.add(e); const q = near(e.pos.x, e.pos.z), ship = e.unit && /frig|destr|cruis|carr|flag|ship/.test(e.unit.type || "");
              const why = e.pos.y < q.h - 15 ? "떨어짐" : q.d > 45 && !ship ? "떠돎" : e.unit && !ship && q.d > 14 && e.pos.y < q.h + 12 ? "지상이 허공에" : null;
              if (why && !seen.has(e)) seen.set(e, `${si + 1}단계 ${e.name || e.kind || "?"} ${why} (${[e.pos.x, e.pos.y, e.pos.z].map(Math.round)}) 땅까지 ${q.d}m`);
            }
          }
        }
        return { map: w.def.id, N: m.N, n: enemies.size, bad: [...seen.values()], sec: Math.round((performance.now() - t0) / 1000) };
      }, [c, n, tier]);
      bad += r.bad.length; console.log(`${r.bad.length ? "✗" : "✓"} ${key} ${r.map} ${r.N}단계 · 적 ${r.n} · 문제 ${r.bad.length} (${r.sec}s)${errs.length ? " 오류 " + errs[0] : ""}`); for (const x of r.bad.slice(0, 8)) console.log("   ", x);
    } catch (e) { bad++; console.log("✗", key, String(e.message).slice(0, 300)); }
  }));
  await b.close(); process.exit(bad ? 1 : 0);
})();
