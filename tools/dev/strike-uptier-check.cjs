// 난이도별 업그레이드 상한(일반 15 · 하드 20 · 헬 25)과 20·25단계 효과, 정비소 화면.  사용: node tools/dev/strike-uptier-check.cjs [그림 폴더]
const { chromium } = require("playwright"); const OUT = process.argv[2] || "/tmp";
(async () => {
  const b = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader"] }), page = await b.newPage({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2 }), errs = []; let bad = 0;
  page.on("pageerror", (e) => errs.push(String(e).slice(0, 200)));
  await page.goto(`http://localhost:${process.env.PORT || 8765}/index.html`); await page.waitForFunction(() => window.__game && window.__game.ui, null, { timeout: 60000 });
  for (const tier of ["normal", "hard", "hell"]) {
    const r = await page.evaluate(async (tier) => {
      const g = window.__game, R = await import("/js/modes/strikerun.js"), PK = await import("/js/modes/strikeperks.js"), C = await import("/js/config.js"), { Session } = await import("/js/session.js"), out = [];
      const chk = (ok, t) => out.push((ok ? "✓ " : "✗ ") + t), max = { normal: 15, hard: 20, hell: 25 }[tier];
      for (const t of ["", ":hard", ":hell"]) { C.records["strikeAct2:earth" + t] = 1; C.records["strikeCampOp:earth" + t] = 15; }
      R.saveRun("earth", { m: 3, pts: 1e6, up: { fire: 40 }, lives: 9, cont: 0 }, tier);
      if (g.session) g.session.dispose(); g.ui.hide(); g.session = new Session(g, (g.lastCfg = { mode: "strike", variant: "strike", camp: "earth", tier, run: true, dda: false })); g.state = "play";
      const s = g.session, m = s.mode; for (let i = 0; i < 400 && m.state !== "run"; i++) s.update(1 / 30);
      const D = m.me.aos, c = m.combat; chk(m.lives === 5, `목숨 ${m.lives} (저장 9 → 5)`); chk(D.up.fire === max, `저장 40 → 레이저 ${D.up.fire}`);
      let sum = 0; for (const k of PK.S_KEYS) { while (m.wantBuy(k)); sum += D.up[k]; } chk(sum === max * 8, `모두 사면 합 ${sum} = ${max}×8`); chk(D.pts > 0 && m.cost(m.me, "fire") === Infinity, `남은 ⓟ ${Math.floor(D.pts)}`);
      for (let i = 0; i < 90; i++) s.update(1 / 30);
      const v = []; for (const k of PK.S_KEYS) v.push(`${k} ${PK.SUP[k].txt(max)}`); chk(!/NaN|undefined/.test(v.join()), v.join(" | "));
      const heat = Object.entries(c.L || {}).filter(([k, x]) => typeof x === "number" && (!isFinite(x) || x <= -1)); chk(!heat.length, `능력치 이상 없음 ${JSON.stringify(heat)}`);
      const P = m.perks, me = m.me; P.newStage(); me.shield = 0; me.spawnGodT = 0;
      out.push("· 최후의 버팀 남은 횟수 시작값 " + (P.newStage(), P.ls)); chk(P.ls === (max === 25 ? 2 : 1), "버팀 횟수");
      me.hp = me.maxHp; me.shield = 0; me.shieldT = 0; for (let i = 0; i < 300; i++) { me.hp = me.maxHp; s.update(1 / 30); } chk(me.shield >= (max === 25 ? 90 : 40), `실드 ${Math.round(me.shield)}`);
      const foe = c.spawnBot({ kind: "grunt", team: 1, pos: me.pos.clone().add({ x: 20, y: 6, z: 0 }), temp: true }); for (let i = 0; i < 200; i++) { me.hp = me.maxHp; s.input && (s.input.fire = true); s.update(1 / 30); }
      chk(m.state === "run" && foe, "전투 200프레임 오류 없음"); D.up.armor = 4; D.up.shield = 12; D.up.move = max - 3; m.shop.show ? m.shop.toggle(true) : 0; for (let i = 0; i < 20; i++) s.update(1 / 30); return out;
    }, tier).catch((e) => ["✗ " + String(e).split("\n").slice(0, 3).join(" ")]);
    for (const l of r) { if (l[0] === "✗") bad++; console.log(`[${tier}] ${l}`); }
    await page.waitForTimeout(400); await page.screenshot({ path: `${OUT}/up-${tier}.png` });
  }
  console.log(`실패 ${bad} · 페이지 오류 ${errs.length} ${errs.join(" | ")}`); await b.close(); process.exit(bad || errs.length ? 1 : 0);
})();
