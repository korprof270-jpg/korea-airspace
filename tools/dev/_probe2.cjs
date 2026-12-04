const { chromium } = require("playwright");
(async () => { const b = await chromium.launch({ args: ["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"] }); const p = await b.newPage();
await p.goto("http://localhost:8765/index.html"); await p.waitForFunction(() => !!window.__game, null, { timeout: 60000 });
const r = await p.evaluate(async () => { const g = window.__game; g.ui.hide(); g.frame = () => {};
 const C = await import("/js/collide.js"); const K = Object.values(C).find(v => v && v.prototype && v.prototype.addSphere); const o = K.prototype.addSphere, out = [];
 K.prototype.addSphere = function (c, r, tag) { if (Math.abs(c.z + 166) < 3 && (Math.abs(c.x + 101.4) < 1 || Math.abs(c.x + 137.9) < 1)) out.push(new Error().stack.split("\n").slice(2, 6).join(" | ")); return o.call(this, c, r, tag); };
 const { Session } = await import("/js/session.js"); g.session = new Session(g, { mode: "strike", map: "city_r2", op: 1, difficulty: "normal" }); return out; });
console.log(r.join("\n")); await b.close(); })();
