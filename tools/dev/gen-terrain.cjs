// 돌파 작전 메뉴용 지형 홀로그램 데이터 생성: 지도마다 지형 높이를 64×64 으로 뽑아 sim/data/strike-terrain.json 에 담는다
//  사용: PORT=8765 node tools/dev/gen-terrain.cjs [맵id ...]    (서버: cd sim && python3 -m http.server 8765)
const { chromium } = require("playwright");
const fs = require("fs"), path = require("path");
// 미션 순서만 나눠 다시: OPS_ONLY=<진영>:<첫>-<끝> OUT=<파일> node tools/dev/gen-terrain.cjs  → 그 조각만 OUT 에 쓴다 (합치기는 손으로)
const ONLY = (process.env.OPS_ONLY || "").match(/^(\w+):(\d+)-(\d+)$/);
const PORT = process.env.PORT || "8765", N = 64;
(async () => {
  const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  const page = await b.newPage({ viewport: { width: 640, height: 360 } });
  const errs = []; page.on("pageerror", (e) => errs.push(e.message));
  await page.goto(`http://localhost:${PORT}/index.html`);
  await page.waitForFunction(() => !!window.__game, null, { timeout: 30000 });
  const ids = ONLY ? [] : process.argv.slice(2).length ? process.argv.slice(2) : await page.evaluate(async () => {
    const R = await import("/js/modes/strikerun.js"), S = await import("/js/maps/stagevar.js");
    const set = new Set();
    for (const c of R.CAMPS) for (let op = 1; op <= R.RUN_N; op++) set.add(S.strikeMapId(R.campMap(c.id, op), op));
    return [...set];
  });
  console.log("맵", ids.length, ids.join(","));
  const out = {};
  for (const id of ids) {
    try {
      await page.evaluate((id) => window.__game.startSession({ mode: "survival", map: id, variant: "tdm", bots: 1, time: 60, noDirector: true, difficulty: "normal" }), id);
      await page.waitForFunction(() => window.__game.session && window.__game.state === "play", null, { timeout: 90000 });
      const r = await page.evaluate(async (N) => {
        const T = await import("/vendor/three.module.min.js"); const w = window.__game.session.world, S = w.size || 200, hs = [];
        let lo = 1e9, hi = -1e9;
        for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = (i / (N - 1) * 2 - 1) * S, z = (j / (N - 1) * 2 - 1) * S; let h = w.h(x, z); if (w.col && w.col.raycast) { const d = w.col.raycast(new T.Vector3(x, 400, z), new T.Vector3(0, -1, 0), 800, 0.3, 0.1); if (d >= 0) h = Math.max(h, 400 - d); } hs.push(h); if (h < lo) lo = h; if (h > hi) hi = h; }
        const q = new Uint8Array(N * N); for (let k = 0; k < q.length; k++) q[k] = Math.round((hs[k] - lo) / Math.max(1, hi - lo) * 255);
        let s = ""; for (const v of q) s += String.fromCharCode(v);
        const Z = await import("/js/modes/strikezones.js"), B = await import("/js/maps/stagevar.js");
        const zs = (Z.ZONES[w.def.id] || Z.ZONES[B.baseOf(w.def.id)] || []).map((z) => [z.name, Math.round(z.x), Math.round(z.z), z.r, z.t]);
        return { s: S, lo: Math.round(lo), hi: Math.round(hi), h: btoa(s), z: zs, name: w.def.name };
      }, N);
      out[id] = r; console.log("✓", id, r.name, "size", r.s, "h", r.lo, "~", r.hi, "구역", r.z.length);
    } catch (e) { console.log("✗", id, String(e.message).slice(0, 100)); }
  }
  // 작전마다 구역 진행 순서 (진영 작전은 순서가 고정이다): _ops["진영:작전"] = { m: 맵id, o: [구역 이름...], g: 성문, f: 본진 }
  const ops = {};
  if (!process.argv.slice(2).length) {
    const camps = await page.evaluate(async () => (await import("/js/modes/strikerun.js")).CAMPS.map((c) => c.id));
    for (const c of ONLY ? [ONLY[1]] : camps) for (let op = ONLY ? +ONLY[2] : 1; op <= (ONLY ? +ONLY[3] : 30); op++) {
      try {
        const r = await page.evaluate(async ([c, op]) => {
          const R = await import("/js/modes/strikerun.js"), g = window.__game;
          if (g.session) { g.session.dispose(); g.session = null; g.state = "menu"; }
          g.startSession({ mode: "strike", camp: c, op, map: R.campMap(c, op), tier: "normal", party: "solo" });
          await new Promise((res, rej) => { let n = 0; const t = setInterval(() => { if (g.session && g.state === "play") { clearInterval(t); res(); } else if (++n > 300) { clearInterval(t); rej(new Error("시간 초과")); } }, 200); });
          const m = g.session.mode, o = [];
          if (m.zones) for (let si = 0; si < m.N - 1; si++) { const q = m._options(si); if (!q[0] || q[0].zi === undefined) break; o.push(q[0].name); }
          return { m: g.session.world.def.id, o, g: [Math.round(m.gate.x), Math.round(m.gate.z)], f: [Math.round(m.fin.x), Math.round(m.fin.z)], n: m.N };
        }, [c, op]);
        ops[c + ":" + op] = r; console.log("op", c, op, r.m, r.o.join(">"));
      } catch (e) { console.log("✗ op", c, op, String(e.message).slice(0, 100)); }
    }
  }
  if (Object.keys(ops).length) out._ops = ops;
  const f = process.env.OUT || path.join(__dirname, "../../sim/data/strike-terrain.json");
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, JSON.stringify(out));
  console.log("저장", f, (fs.statSync(f).size / 1024).toFixed(0) + "KB", "오류", errs.length);
  await b.close();
})();
