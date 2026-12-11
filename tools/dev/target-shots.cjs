// 표적 표시 점검 스크린샷: 돌파 작전(city)에서 적 한 기를 두고 거리·방향·조준 상태를 바꿔 가며 HUD 를 찍는다
//  장면: near(45m) · mid(130m) · far(300m) · behind(화면 밖 — 가장자리 화살표) · aim(조준 중 + 락온) — 낮(op1) / 밤(op3)
//  사용: PORT=8775 TAG=before|after VP=844x390 node tools/dev/target-shots.cjs   → tools/dev/shots/target-<TAG>-<장면>-<VP>.png
const { chromium } = require("playwright");
const path = require("path");
const PORT = process.env.PORT || 8766, TAG = process.env.TAG || "after", OUT = path.join(__dirname, "shots");
const [W, H] = (process.env.VP || "844x390").split("x").map(Number), touch = W < 900;
const SCENES = (process.env.SCENES || "near,mid,far,behind,aim").split(",");
const OPS = (process.env.OPS || "1,3").split(",").map(Number);
(async () => {
  const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
  const ctx = await b.newContext({ viewport: { width: W, height: H }, hasTouch: touch, isMobile: touch });
  const page = await ctx.newPage();
  const errs = []; page.on("pageerror", (e) => errs.push(e.message));
  await page.goto(`http://localhost:${PORT}/index.html`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => !!window.__game, null, { timeout: 180000 });
  for (const op of OPS) {
    await page.evaluate((op) => { const g = window.__game; if (g.ui.tut) { g.ui.tut.skipAll(); g.ui.tut.onFlight = () => {}; } g.startSession({ mode: "strike", map: "city", op, difficulty: "normal" }); }, op);
    await page.waitForFunction(() => !!window.__game.session, null, { timeout: 120000 });
    await page.evaluate(() => { const g = window.__game; g.frame = () => {}; const s = g.session; for (let i = 0; i < 400 && s.mode.state !== "run"; i++) s.update(1 / 30); });
    for (const sc of SCENES) {
      const info = await page.evaluate(async ([sc, mark]) => {
        const g = window.__game, s = g.session, c = s.mode.combat, p = c.player, THREE = await import("/vendor/three.module.min.js");
        const C = await import("/js/config.js");
        if (mark) C.settings.hud.markSize = mark;
        const foes = c.actors.filter((a) => a.alive && a !== p && a.targetable && c.hostile(p, a) && !a.noTarget);
        if (!foes.length) return { err: "no foes" };
        foes.sort((a, b) => a.pos.distanceTo(p.pos) - b.pos.distanceTo(p.pos));
        const E = foes[0], B = s.player.body;
        const dist = { near: 45, mid: 130, far: 300, behind: 60, aim: 70 }[sc];
        const dir = new THREE.Vector3(0.6, 0.18, 0.78).normalize();   // 적 기준 내가 서는 방향
        const P = E.pos.clone().addScaledVector(dir, dist); if (P.y < 4) P.y = 4;
        const T = sc === "behind" ? P.clone().addScaledVector(dir, 100) : E.pos.clone();
        for (let i = 0; i < 6; i++) {
          B.pos.copy(P); B.vel.set(0, 0, 0);
          B.quat.setFromRotationMatrix(new THREE.Matrix4().lookAt(B.pos, T, new THREE.Vector3(0, 1, 0)));
          p.hp = p.maxHp; s.update(1 / 30);
        }
        if (sc === "aim") { for (let i = 0; i < 40; i++) { B.pos.copy(P); B.vel.set(0, 0, 0); B.quat.setFromRotationMatrix(new THREE.Matrix4().lookAt(B.pos, E.pos, new THREE.Vector3(0, 1, 0))); s.update(1 / 30); } }
        s.render();
        return { d: Math.round(E.pos.distanceTo(B.pos)), name: E.name, aim: !!c.aim, lock: !!c.lock };
      }, [sc, process.env.MARK ? +process.env.MARK : 0]);
      await page.waitForTimeout(150);
      await page.screenshot({ path: path.join(OUT, `target-${TAG}-${op === 1 ? "day" : "night"}-${sc}-${W}x${H}.png`) });
      console.log(`op${op} ${sc}`, JSON.stringify(info));
    }
    await page.evaluate(() => { const g = window.__game; if (g.session) { g.quit && g.quit(); } });
  }
  console.log("errs", errs.slice(0, 3));
  await b.close();
})();
