// 정비소 부품 그림 점검: 부품 전 종류 썸네일을 한 장에 모아 찍고, 정비소 분류 화면과 결과 화면 보상 카드를 844×390 으로 찍는다
// 쓰는 법: (cd sim && python3 -m http.server 8771) 를 켜 두고  node tools/dev/part-real-shots.cjs [after|before] [high|med]
//  → tools/dev/shots/part-real-<꼬리표>-*.png
const { chromium } = require("playwright");
const path = require("path");
const PORT = process.env.PORT || 8771, TAG = process.argv[2] || "after", TIER = process.argv[3] || "high";
const SHOTS = path.join(__dirname, "shots"), P = (n) => path.join(SHOTS, `part-real-${TAG}-${n}.png`);

(async () => {
  const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  const ctx = await b.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  const errs = [];
  page.on("pageerror", (e) => errs.push(e.message));
  page.on("console", (m) => { if (m.type() === "error" || /썸네일/.test(m.text())) errs.push(m.text()); });
  await page.addInitScript(() => { try { localStorage.setItem("fpv-tutorial-v1", JSON.stringify({ done: { welcome: 1, main: 1, story: 1, hangar: 1, flight: 1 } })); } catch (_) {} });
  await page.goto(`http://localhost:${PORT}/index.html`);
  await page.waitForFunction(() => !!window.__game, null, { timeout: 30000 });
  await page.evaluate(() => { [...document.querySelectorAll("button")].filter((x) => x.textContent.includes("건너뛰기")).forEach((x) => x.click()); });
  // 모든 썸네일을 부탁하고 다 될 때까지 기다린다
  const info = await page.evaluate(async ([tier, quick]) => {
    const GP = await import("/js/garage.js"), MT = await import("/js/modeltier.js"), DM = await import("/js/dronemodel.js");
    MT.setModelTier(tier);
    const T = window.__game.thumbs, t0 = performance.now();
    const list = [];
    for (const slot of GP.SLOTS) for (const v of Object.keys(GP.PARTS[slot].variants)) for (const lv of (quick ? [5] : [0, 5])) list.push(["part", `${slot}.${v}.${lv}`, `${GP.PARTS[slot].variants[v].name} Lv${lv}`]);
    for (const id of Object.keys(DM.FRAMES).slice(0, quick ? 6 : 99)) list.push(["frame", id, DM.FRAMES[id].name || id]);
    for (const id of Object.keys(DM.CANOPIES)) list.push(["canopy", id, DM.CANOPIES[id].name || id]);
    for (const id of Object.keys(DM.SKINS).slice(0, 8)) list.push(["look", `skin:${id}`, id]);
    list.push(["look", "led:solid", "led"], ["look", "trail:#ff5a1f", "trail"]);
    for (const k of ["part", "frame", "canopy", "look"]) { for (const [kk, id] of list) if (kk === k) delete T[k][id]; T.want(k, list.filter((x) => x[0] === k).map((x) => x[1])); }
    await new Promise((res) => { const iv = setInterval(() => { if (list.every(([k, id]) => T[k][id]) || performance.now() - t0 > 400000) { clearInterval(iv); res(); } }, 100); });
    const ms = performance.now() - t0;
    const el = document.createElement("div"); el.id = "prg";
    el.style.cssText = "position:fixed;inset:0;z-index:99999;background:#0b1020;overflow:auto;display:grid;grid-template-columns:repeat(10,1fr);gap:4px;padding:6px;align-content:start;font:10px sans-serif;color:#cfd8e8";
    el.innerHTML = list.map(([k, id, nm]) => `<div><img src="${T[k][id] || ""}" style="width:100%;display:block;border-radius:4px"><div style="white-space:nowrap;overflow:hidden">${nm}</div></div>`).join("");
    document.body.appendChild(el);
    return { n: list.length, done: list.filter(([k, id]) => T[k][id]).length, ms: Math.round(ms), bytes: list.reduce((a, [k, id]) => a + (T[k][id] || "").length, 0) };
  }, [TIER, !!process.env.QUICK]);
  console.log("썸네일", JSON.stringify(info));
  await page.setViewportSize({ width: 1600, height: 1500 });
  await page.waitForTimeout(400);
  await page.screenshot({ path: P(`all-${TIER}`) });
  // 크게 보는 판 (부품 Lv5 만)
  await page.evaluate(() => { const el = document.getElementById("prg"); el.style.gridTemplateColumns = "repeat(6,1fr)"; [...el.children].forEach((c) => { if (/Lv0$/.test(c.textContent)) c.remove(); }); });
  await page.waitForTimeout(300);
  await page.screenshot({ path: P(`big-${TIER}`), fullPage: false });
  await page.evaluate(() => document.getElementById("prg").remove());
  await page.setViewportSize({ width: 844, height: 390 });
  // 정비소: 분류마다
  const cats = await page.evaluate(async () => { const GP = await import("/js/garage.js"); window.__game.ui.show("hangar"); return [...GP.SLOTS.map((s) => "part." + s), "frame", "canopy"]; });
  for (const c of process.env.QUICK ? [] : cats) {
    await page.evaluate((c) => window.__game.ui.a_hgcat(c), c);
    await page.waitForTimeout(1800);
    await page.screenshot({ path: P(`hangar-${c.replace("part.", "")}`), timeout: 120000 });
  }
  // 보상 카드
  await page.evaluate(() => {
    const g = window.__game;
    g.state = "result";
    g.ui.show("result", { title: "작전 성공!", sub: "미션 5 · 시험", stars: 3, win: true, lines: [{ label: "점수", value: "12840" }],
      reward: { pts: 640, lines: [], notices: [], got: { pts: 1240, md: 2 }, drops: [
        { kind: "part.laser", v: "scatter", g: 4 }, { kind: "frame", v: "raptor", g: 3 }, { kind: "part.motor", v: "torque", g: 3, dup: 1, mats: 3 },
        { kind: "part.armor", v: "bumper", g: 2, dup: 1, max: 1, pts: 950 }, { kind: "part.battery", v: "reactor", g: 3 }, { kind: "skin", v: "camo", g: 1 } ] } });
  }).catch((e) => errs.push("showResult " + e.message));
  await page.waitForTimeout(2500);
  await page.screenshot({ path: P("reward"), timeout: 120000 });
  console.log(errs.length ? "오류:\n" + errs.slice(0, 10).join("\n") : "오류 없음");
  await b.close();
})();
