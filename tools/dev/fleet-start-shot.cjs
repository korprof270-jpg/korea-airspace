// 함대전 시작 자리 확인: 구역마다 출격 직후 화면을 찍고 표적까지 거리를 잰다.  사용: node tools/dev/fleet-start-shot.cjs <outdir> [행성:구역 ...]  (dev 서버 8765)
const { chromium } = require("playwright"), OUT = process.argv[2] || "/tmp", L = process.argv.slice(3).length ? process.argv.slice(3) : ["0:0", "0:2"];
(async () => {
  const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] }), p = await b.newPage({ viewport: { width: 960, height: 540 } }), E = [];
  p.on("pageerror", (e) => E.push(e.message)); p.on("console", (m) => m.type() === "error" && !/404/.test(m.text()) && E.push(m.text().slice(0, 300)));
  await p.goto("http://localhost:8765/index.html"); await p.waitForFunction(() => window.__game, null, { timeout: 40000 });
  for (const it of L) {
    const [pl, zi] = it.split(":").map(Number);
    const r = await p.evaluate(async ([pl, zi]) => {
      const FW = await import("./js/fleetwarcore.js"), Z = await import("./js/maps/fwzones.js"), g = window.__game, O = FW.newOrbit ? null : null;
      const zk = FW.ORBIT ? (FW.ORBIT[pl] || FW.ORBIT[Object.keys(FW.ORBIT)[pl]]) : null, def = zk && (zk.z || zk.zones || zk)[zi];
      const map = Z.fwMapId(pl, (def && def.k) || "low", zi), spec = { p: pl, zi, seed: 7 + zi, diff: "mid", scen: zi ? "carrier" : "ambush", a: 6, e: 6 };
      if (!FW.SCEN[spec.scen]) spec.scen = FW.SCEN_KEYS[zi % FW.SCEN_KEYS.length];
      await g.startSession({ mode: "fleetwar", map, difficulty: "mid", title: "x", fw: { p: pl, zi, spec } });
      await new Promise((r) => setTimeout(r, 200)); const s = g.session, m = s.mode; g.paused = true;
      for (let i = 0; i < 40; i++) s.update(1 / 30);
      const K = m.host.K, sz = m.host.sz, me = s.player.body.pos; let bd = 1e9, k = "";
      for (const q of m.B.S) if (!q.dead && q.side === 1 && q.warp <= 0) { const d = Math.hypot(q.x * K - me.x, q.y * K + m.root.position.y - me.y, q.z * K - me.z) - FW.CL[q.k].len * K * sz * 0.5; if (d < bd) { bd = d; k = q.k; } }
      return { map, scen: spec.scen, me: me.toArray().map(Math.round), near: Math.round(bd), k, ships: m.B.S.length };
    }, [pl, zi]).catch((e) => ({ err: e.message.slice(0, 300) }));
    await p.waitForTimeout(600); await p.screenshot({ path: `${OUT}/fs-${pl}-${zi}.png` }); console.log(it, JSON.stringify(r));
  }
  console.log("오류", E.length, E.slice(0, 3)); await b.close();
})();
