const { chromium } = require("playwright");
const [id, ...ps] = process.argv.slice(2);
(async () => { const b = await chromium.launch({ args: ["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"] }); const p = await b.newPage();
await p.goto("http://localhost:8765/index.html"); await p.waitForFunction(() => !!window.__game, null, { timeout: 60000 });
const r = await p.evaluate(async ([id, ps]) => { const g = window.__game; g.ui.hide(); g.frame = () => {};
 const { Session } = await import("/js/session.js"); const s = (g.session = new Session(g, { mode: "strike", map: id, op: 1, difficulty: "normal" }));
 const m = s.mode, w = s.world, out = [];
 for (const q of ps) { const [x, y, z, r] = q.split(",").map(Number); const v = m._devP([x, y, z]); const h = w.col.hitBy(v, r || 1.5); const sp = m._space && m._space(x, z);
  out.push(`${q}: ${h ? JSON.stringify(Object.fromEntries(Object.entries(h).filter(([k,v]) => typeof v !== "function" && k !== "owner"))) : "free"} floor ${sp ? JSON.stringify(sp) : w.h(x, z)}`); }
 return out; }, [id, ps]); console.log(r.join("\n")); await b.close(); })();
