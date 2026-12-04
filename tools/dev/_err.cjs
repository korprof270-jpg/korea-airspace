const { chromium } = require("playwright");
(async () => { const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] }); const p = await b.newPage();
p.on("pageerror", (e) => console.log("PAGEERROR", e.message, e.stack)); p.on("console", (m) => { if (m.type() === "error") console.log("CONSOLE", m.text()); });
await p.goto("http://localhost:8765/index.html"); await p.waitForTimeout(6000); console.log("game", await p.evaluate(() => !!window.__game)); await b.close(); })();
