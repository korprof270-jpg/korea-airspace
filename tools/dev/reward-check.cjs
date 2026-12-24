// 보상 · 파츠 ★ 강화 점검
//  1) 등급 분포: 운(luck) 단계마다 외형·파츠 등급을 10,000 번 굴려 비율을 찍는다
//  2) 동작: 중복 파츠 → 강화 재료, ★ 강화가 재료를 쓰고 loadout 수치를 올림, ★5 중복 → 포인트, 옛 저장(stars·mats 없음) 불러오기
//  3) 화면: 결과 화면 보상 카드(844×390 터치 · 1280×720)와 정비소 파츠 ★ 패널을 찍는다 → tools/dev/shots/reward-*.png
// 쓰는 법: (cd sim && python3 -m http.server 8771) 를 켜 두고  node tools/dev/reward-check.cjs
const { chromium } = require("playwright");
const path = require("path");
const PORT = process.env.PORT || 8771;
const SHOTS = path.join(__dirname, "shots");

async function open(b, vp, touch) {
  const ctx = await b.newContext({ viewport: vp, hasTouch: !!touch, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errs = [];
  page.on("pageerror", (e) => errs.push(e.message));
  await page.goto(`http://localhost:${PORT}/index.html`);
  await page.waitForFunction(() => !!window.__game, null, { timeout: 30000 });
  await page.evaluate(() => { [...document.querySelectorAll("button")].filter((x) => x.textContent.includes("건너뛰기")).forEach((x) => x.click()); });
  return { ctx, page, errs };
}

// 결과 화면용 가짜 보상: 포인트 · 훈장 · 전설 파츠 · 외형 · 중복(강화 재료) · ★5 중복(포인트)
const FAKE = `({
  title: "작전 성공!", sub: "미션 5 · 시험", stars: 3, win: true,
  lines: [{ label: "점수", value: "12840" }, { label: "격추", value: "37" }],
  reward: { pts: 640, lines: [], notices: [], got: { pts: 1240, md: 2 }, drops: [
    { kind: "part.laser", v: "scatter", g: 4 },
    { kind: "frame", v: "raptor", g: 3 },
    { kind: "part.motor", v: "torque", g: 3, dup: 1, mats: 3 },
    { kind: "part.armor", v: "bumper", g: 2, dup: 1, max: 1, pts: 950 },
  ] },
})`;

(async () => {
  const b = await chromium.launch();
  let fail = 0;
  const ok = (c, msg) => { console.log(`${c ? "ok  " : "FAIL"} ${msg}`); if (!c) fail++; };

  // ── 1 · 2: 분포 · 동작 ──
  {
    const { ctx, page, errs } = await open(b, { width: 1280, height: 720 });
    const r = await page.evaluate(async () => {
      const GR = await import("/js/grades.js"), GP = await import("/js/garage.js"), C = await import("/js/config.js");
      const out = { dist: [], checks: [] };
      // 시드 난수 (돌릴 때마다 같은 결과)
      let seed = 12345; const rand = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
      const N = 10000;
      for (const L of [0, 0.4, 0.8, 1.2]) {
        const lk = [0, 0, 0, 0, 0], pt = [0, 0, 0, 0, 0];
        for (let i = 0; i < N; i++) { lk[GR.rollGrade(L, rand)]++; pt[GR.rollPartGrade(L, rand)]++; }
        out.dist.push({ L, chance: GR.dropChance(L), look: lk.map((n) => n / N), part: pt.map((n) => n / N), lookW: GR.dropWeights(L), partW: GR.partDropWeights(L) });
      }
      // 실제 rollDrop 나눔 (새 저장에서 10,000 번 · 외형이 남아 있는 동안)
      const backup = JSON.stringify(C.records.gp || null);
      const fresh = () => { C.records.gp = { pts: 0, earned: 0, owned: {}, eq: {}, parts: {}, own: {}, sk: {}, stat: {}, ach: {}, daily: null, weekly: null }; };
      fresh();
      let parts = 0, looks = 0, none = 0;
      for (let i = 0; i < 2000; i++) { const d = GP.rollDrop({ difficulty: "normal" }, { stars: 3 }, rand); if (!d) none++; else if (d.kind.startsWith("part.")) parts++; else looks++; }
      out.split = { parts, looks, none, n: 2000 };

      const c = (ok, msg) => out.checks.push([!!ok, msg]);
      // 동작 점검
      fresh(); C.records.gp.pts = 100000; C.records.gp.pl = { xp: 99999, pt: {}, v2: 1 };
      const one = () => 0.01;
      let d = GP.grantPart(3, one, { kind: "part.armor", v: "ti" });
      c(d && !d.dup && GP.variantOwns("armor", "ti"), `새 파츠 획득 → 보유 (${JSON.stringify(d)})`);
      GP.variantEquip("armor", "ti");
      d = GP.grantPart(3, one, { kind: "part.armor", v: "ti" });
      c(d.dup && d.mats === 1 && GP.partMats("armor", "ti") === 1, `중복 파츠 → 강화 재료 1 (${JSON.stringify(d)})`);
      const hp0 = GP.loadout().hp, pts0 = GP.points();
      c(GP.starUp("armor", "ti"), "★0 → ★1 강화");
      const hp1 = GP.loadout().hp;
      c(GP.partStars("armor", "ti") === 1 && GP.partMats("armor", "ti") === 0, `★1 · 재료 0 (재료 ${GP.partMats("armor", "ti")})`);
      c(hp1 > hp0, `loadout 내구도 ${hp0.toFixed(4)} → ${hp1.toFixed(4)}`);
      c(pts0 - GP.points() === GR.STAR_PTS[0], `포인트 ${GR.STAR_PTS[0]} 소모`);
      c(!GP.starUp("armor", "ti"), "재료 부족이면 ★ 강화 안 됨");
      // 남은 ★ 를 모두 올릴 재료(2+3+4+5=14) 까지만 모이고, 그 위는 포인트
      for (let i = 0; i < 14; i++) GP.grantPart(3, one, { kind: "part.armor", v: "ti" });
      c(GP.partMats("armor", "ti") === 14, `재료 14 (${GP.partMats("armor", "ti")})`);
      const ptsA = GP.points(); d = GP.grantPart(3, one, { kind: "part.armor", v: "ti" });
      c(d.max && d.pts === GR.partDupPts(3) && GP.points() - ptsA === d.pts && GP.partMats("armor", "ti") === 14, `남는 중복 → 포인트 ${d.pts}`);
      for (let i = 0; i < 4; i++) GP.starUp("armor", "ti");
      const hp5 = GP.loadout().hp;
      c(GP.partStars("armor", "ti") === 5 && GP.partMats("armor", "ti") === 0, `★5 · 재료 0`);
      const lv = GP.partLv("armor", "ti"), per = GP.PARTS.armor.variants.ti.per.hp, want = per * (GP.perMul(lv) + GR.PGK[3]) * 0.4;
      c(Math.abs(hp5 - hp0 - want) < 1e-3, `★5 = 단계 효과 +40% (내구도 +${(hp5 - hp0).toFixed(4)}, 기대 +${want.toFixed(4)})`);
      const ptsB = GP.points(); d = GP.grantPart(3, one, { kind: "part.armor", v: "ti" });
      c(d.max && GP.points() - ptsB === GR.partDupPts(3), `★5 중복 → 포인트 ${d.pts}`);
      // Lv 업그레이드는 그대로
      const lvA = GP.partLv("armor", "ti"); GP.upgrade("armor", "ti");
      c(GP.partLv("armor", "ti") === lvA + 1, `Lv 업그레이드 그대로 (Lv.${lvA} → ${GP.partLv("armor", "ti")})`);
      // 구매도 그대로
      const ptsC = GP.points(); c(GP.variantBuy("laser", "rail") && ptsC - GP.points() === GP.PARTS.laser.variants.rail.price, "파츠 구매 그대로");
      // 옛 저장
      C.records.gp = { pts: 500, earned: 900, owned: { "frame:hexa": 1 }, eq: {}, parts: { armor: { v: "ti", lv: 3 } }, own: { armor: ["ti"] }, sk: {}, stat: {}, ach: {}, daily: null, weekly: null, md: 2 };
      let L0 = null; try { L0 = GP.loadout(); } catch (e) { c(false, "옛 저장 loadout 오류 " + e.message); }
      c(L0 && GP.partStars("armor", "ti") === 0 && GP.partMats("armor", "ti") === 0 && C.records.gp.stars && C.records.gp.mats && GP.points() === 500, "옛 저장(stars·mats 없음) 불러오기 → ★0 · 재료 0");
      // 결과 보상: 훈장 · 포인트 집계
      GP.takeGains(); GP.addMedals(2); const rw = GP.onResult({ mode: "combat", difficulty: "normal" }, { win: true, stars: 2 });
      c(rw.got && rw.got.md === 2 && rw.got.pts >= rw.pts, `결과 보상 집계 got=${JSON.stringify(rw.got)} drop=${JSON.stringify(rw.drop)}`);
      // ── 파츠 개수 0~2 · 다시뽑기 ──
      for (const L of [0, 0.6, 1.2]) {
        const cnt = [0, 0, 0]; for (let i = 0; i < N; i++) cnt[GR.rollPartCount(L, rand)]++;
        const od = GR.partCountOdds(L);
        out.cnt = out.cnt || []; out.cnt.push({ L, m: cnt.map((n) => n / N), e: od });
        c(od.every((x, i) => Math.abs(cnt[i] / N - x) < 0.02) && Math.abs(od[0] + od[1] + od[2] - 1) < 1e-9, `파츠 개수 L=${L}: 측정 ${cnt.map((n) => (n / N * 100).toFixed(1)).join("/")} · 기대 ${od.map((x) => (x * 100).toFixed(1)).join("/")}`);
      }
      fresh(); C.records.gp.pts = 5000;
      let maxN = 0, zero = 0, sumN = 0;
      for (let i = 0; i < 400; i++) { const rw = GP.onResult({ mode: "combat", difficulty: "normal" }, { win: true, stars: 1 }); const n = rw.parts ? rw.parts.length : 0; maxN = Math.max(maxN, n); if (!n) zero++; sumN += n; }
      c(maxN <= 2 && zero > 0 && sumN > 0, `onResult 400판: 최대 ${maxN}개 · 0개 ${zero}판 · 평균 ${(sumN / 400).toFixed(2)}`);
      let lossN = 0; for (let i = 0; i < 50; i++) { const rw = GP.onResult({ mode: "combat", difficulty: "normal" }, { win: false, stars: 0 }); if (rw.parts) lossN++; }
      c(lossN === 0, "패배 → 파츠 없음");
      // 대기 → 반영
      fresh(); C.records.gp.pts = 5000;
      C.records.gp.pend = [{ kind: "part.laser", v: "rail", g: 2, rr: 0 }, { kind: "part.armor", v: "ti", g: 3, rr: 0 }];
      GP.points();
      let pp = GP.pendingParts();
      c(pp.length === 2 && !GP.variantOwns("laser", "rail") && !GP.variantOwns("armor", "ti"), "대기 파츠는 아직 인벤토리에 없음");
      c(pp[0].cost === GR.REROLL_PTS[2] && pp[1].cost === GR.REROLL_PTS[3], `비용 희귀 ${pp[0].cost} · 영웅 ${pp[1].cost}`);
      const p0 = GP.points(), r1 = GP.rerollPart(0, () => 0.5);
      c(r1 && r1.rr === 1 && !r1.up && r1.g === 2 && (r1.kind !== "part.laser" || r1.v !== "rail") && p0 - GP.points() === GR.REROLL_PTS[2], `다시뽑기: 같은 등급 다른 부품 (${r1 && r1.kind}.${r1 && r1.v}) · 포인트 ${p0 - GP.points()}`);
      c(!GP.variantOwns(r1.kind.slice(5), r1.v) && !GP.canReroll(0) && GP.rerollPart(0) === null && GP.points() === p0 - GR.REROLL_PTS[2], "교환해도 인벤토리 그대로 · 한 장 1회 제한");
      const r2 = GP.rerollPart(1, () => 0.0);
      c(r2 && r2.up === 1 && r2.g === 4, `승급 (확률 ${GR.REROLL_UP[3]}): 영웅 → 전설 ${r2 && r2.v}`);
      // 전설은 승급 없음 · 같은 등급만
      fresh(); C.records.gp.pts = 5000; C.records.gp.pend = [{ kind: "part.laser", v: "scatter", g: 4, rr: 0 }]; GP.points();
      const r3 = GP.rerollPart(0, () => 0.0);
      c(r3 && r3.g === 4 && !r3.up && r3.v !== "scatter", "전설: 같은 등급 다른 부품만");
      // 포인트 부족
      fresh(); C.records.gp.pts = 299; C.records.gp.pend = [{ kind: "part.laser", v: "rapid", g: 1, rr: 0 }]; GP.points();
      c(!GP.canReroll(0) && GP.rerollPart(0) === null && GP.points() === 299, "포인트 부족 → 다시뽑기 안 됨");
      // 승급 확률 측정
      const upN = {}; for (const g of [1, 2, 3]) { let u = 0; for (let i = 0; i < N; i++) { if (rand() < GR.REROLL_UP[g]) u++; } upN[g] = u / N; }
      out.up = upN;
      // 반영 (대기 → 인벤토리) · 두 번째 호출은 아무 일 없음
      fresh(); C.records.gp.pend = [{ kind: "part.laser", v: "rail", g: 2, rr: 1 }, { kind: "part.laser", v: "rail", g: 2, rr: 0 }]; GP.points();
      pp = GP.pendingParts();
      c(pp[0].dup === 0 && pp[1].dup === 1, "같은 부품 두 장: 앞 새것 · 뒤 재료");
      const cl = GP.claimParts();
      c(cl.length === 2 && GP.variantOwns("laser", "rail") && GP.partMats("laser", "rail") === 1 && GP.pendingParts().length === 0 && GP.claimParts().length === 0, "반영: 새 부품 + 재료 1 · 대기 비움 · 중복 반영 없음");
      // 다음 판 시작 시 못 받은 대기분도 반영
      C.records.gp.pend = [{ kind: "part.motor", v: "race", g: 1, rr: 0 }];
      GP.onResult({ mode: "training" }, { win: false });
      c(GP.variantOwns("motor", "race"), "다음 결과 때 이전 대기분 반영");
      // 망가진 대기 저장
      C.records.gp = { pts: 5, pend: [null, { kind: "part.x", v: "q" }, { kind: "part.laser", v: "nope" }, { kind: "part.laser", v: "ion", g: 9 }, 7, { kind: "part.laser", v: "rapid" }, { kind: "part.armor", v: "ti" }] };
      let okm = true; try { GP.points(); } catch (e) { okm = false; }
      c(okm && GP.pendingParts().length === 2 && GP.pendingParts()[0].g === 3, "망가진 대기 저장 정리 (2장만 남음)");
      C.records.gp = JSON.parse(backup);
      return out;
    });
    const pc = (x) => (x * 100).toFixed(2).padStart(6) + "%";
    console.log("grade            일반     고급     희귀     영웅     전설");
    for (const d of r.dist) {
      console.log(`L=${d.L.toFixed(1)} (보상 ${Math.round(d.chance * 100)}%)`);
      console.log(`  외형 측정  ${d.look.map(pc).join(" ")}`);
      console.log(`  외형 기대  ${d.lookW.map(pc).join(" ")}`);
      console.log(`  파츠 측정  ${d.part.map(pc).join(" ")}`);
      console.log(`  파츠 기대  ${d.partW.map(pc).join(" ")}`);
    }
    console.log(`rollDrop 2000회 (normal · 별 3): 파츠 ${r.split.parts} · 외형 ${r.split.looks} · 꽝 ${r.split.none}`);
    console.log("파츠 개수 0/1/2: " + r.cnt.map((d) => `L=${d.L} ${d.e.map((x) => Math.round(x * 100)).join("/")}%`).join(" · "));
    console.log("승급 확률 고급/희귀/영웅: " + [1, 2, 3].map((g) => `${Math.round(r.up[g] * 100)}%`).join("/"));
    for (const [c, m] of r.checks) ok(c, m);
    ok(!errs.length, `page errors: ${errs.length ? errs.join(" | ") : "none"}`);
    await ctx.close();
  }

  // ── 3: 화면 ──
  for (const [name, vp, touch] of [["844x390", { width: 844, height: 390 }, true], ["1280x720", { width: 1280, height: 720 }, false]]) {
    const { ctx, page, errs } = await open(b, vp, touch);
    // 결과 화면
    await page.evaluate(async (src) => {
      const C = await import("/js/config.js"), GP = await import("/js/garage.js");
      C.records.gp = { pts: 1000, earned: 0, owned: {}, eq: {}, parts: {}, own: { armor: ["ti"] }, sk: {}, stat: {}, ach: {}, daily: null, weekly: null, md: 0, pend: [{ kind: "part.laser", v: "scatter", g: 4, rr: 0 }, { kind: "part.motor", v: "race", g: 1, rr: 0 }] };
      GP.points();
      const g = window.__game, r = eval(src);
      r.reward.parts = [1, 1];
      g.state = "result"; g.ui.show("result", r);
    }, FAKE);
    await page.waitForFunction(() => document.querySelectorAll(".rwc img").length >= 4, null, { timeout: 20000 }).catch(() => {});
    await page.waitForTimeout(1400);
    const box = await page.evaluate(() => { const r = document.querySelector(".rwrow"); return r ? { sw: r.scrollWidth, cw: r.clientWidth, n: r.children.length, h: r.getBoundingClientRect().height } : null; });
    ok(box && box.n === 8, `${name} 결과 카드 ${box && box.n}장 (행 ${box && box.cw}px, 내용 ${box && box.sw}px)`);
    await page.screenshot({ path: path.join(SHOTS, `reward-${name}.png`) });
    // 다시뽑기 버튼: 전설(2000) 은 포인트 1000 이라 꺼짐 · 고급(300) 은 켜짐 → 눌러 교환
    const rr = await page.evaluate(() => [...document.querySelectorAll(".rwc-rr")].map((b) => ({ dis: b.disabled, t: b.textContent })));
    ok(rr.length === 2 && rr[0].dis === true && rr[1].dis === false, `${name} 다시뽑기 버튼 ${JSON.stringify(rr)}`);
    await page.evaluate(() => { const b = document.querySelectorAll(".rwc-rr")[1]; b.scrollIntoView({ inline: "center" }); });
    await page.click(".rwc-rr:not(:disabled)");
    await page.waitForTimeout(250);
    await page.screenshot({ path: path.join(SHOTS, `reward-${name}-reroll-mid.png`) });
    await page.waitForTimeout(900);
    const af = await page.evaluate(async () => { const GP = await import("/js/garage.js"); return { x: [...document.querySelectorAll(".rwc-x")].map((e) => e.textContent), btn: document.querySelectorAll(".rwc-rr").length, pts: GP.points(), own: GP.variantOwns("motor", "race"), sum: document.querySelector(".rwsum").textContent, n: document.querySelectorAll(".rwc").length }; });
    ok(af.x.length === 1 && af.btn === 1 && af.pts === 700 && !af.own && af.n === 8, `${name} 교환 후: ${JSON.stringify(af)}`);
    await page.screenshot({ path: path.join(SHOTS, `reward-${name}-reroll.png`) });
    // 카드가 보이게 스크롤해서 한 장 더
    await page.evaluate(() => { const r = document.querySelector(".rwrow"); if (r) r.scrollIntoView({ block: "center" }); });
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(SHOTS, `reward-${name}-cards.png`) });
    // 움직임 줄이기: 애니메이션 없음
    const still = await page.evaluate(async (src) => {
      const C = await import("/js/config.js"); const g = window.__game;
      const was = C.settings.fx.reduceMotion; C.settings.fx.reduceMotion = true;
      g.ui.show("result", eval(src));
      const a = getComputedStyle(document.querySelector(".rwc")).animationName;
      C.settings.fx.reduceMotion = was; return a;
    }, FAKE);
    ok(still === "none", `${name} 움직임 줄이기 → 애니메이션 ${still}`);
    // 정비소 파츠 ★ 패널
    await page.evaluate(async () => {
      const C = await import("/js/config.js"), GP = await import("/js/garage.js"), g = window.__game;
      C.records.gp = { pts: 50000, earned: 0, owned: {}, eq: {}, parts: { laser: { v: "rail", lv: { rail: 4 } } }, own: { laser: ["rail", "scatter"] }, sk: {}, stat: {}, ach: {}, daily: null, weekly: null, md: 3, pl: { xp: 99999, pt: {}, v2: 1 }, stars: { "laser.rail": 2, "laser.scatter": 5 }, mats: { "laser.rail": 3, "laser.rapid": 1 } };
      GP.points();
      g.state = "menu"; g.ui._hc = "part.laser"; g.ui._hsel = null; g.ui.show("hangar");
    });
    await page.waitForTimeout(1500);
    await page.evaluate(() => { [...document.querySelectorAll("button")].filter((x) => /건너뛰기/.test(x.textContent)).forEach((x) => x.click()); });
    await page.waitForTimeout(1000);
    await page.evaluate(() => { const s = document.querySelector(".hg-star"); if (s) s.scrollIntoView({ block: "end" }); });
    await page.waitForTimeout(300);
    const star = await page.evaluate(() => { const s = document.querySelector(".hg-star"); const bt = s && s.querySelector("button.star"); return s ? { txt: s.textContent.replace(/\s+/g, " ").trim(), en: bt ? !bt.disabled : null, cards: document.querySelectorAll(".hg-it .hg-stars").length } : null; });
    ok(star && star.en === true && /재료 3\/3/.test(star.txt), `${name} ★ 패널: ${star && star.txt} · 버튼 ${star && star.en ? "켜짐" : "꺼짐"} · 카드 ★ ${star && star.cards}`);
    await page.screenshot({ path: path.join(SHOTS, `reward-garage-${name}.png`) });
    // 상세 카드만 크게
    const det = await page.$(".hg-card");
    if (det) await det.screenshot({ path: path.join(SHOTS, `reward-garage-${name}-det.png`) });
    // 강화 버튼 누르기 → ★3
    const after = await page.evaluate(async () => {
      const GP = await import("/js/garage.js");
      const before = GP.loadout().laserDmg; document.querySelector(".hg-star button.star").click();
      await new Promise((r) => setTimeout(r, 300));
      return { st: GP.partStars("laser", "rail"), mt: GP.partMats("laser", "rail"), d: GP.loadout().laserDmg - before, txt: (document.querySelector(".hg-star") || {}).textContent };
    });
    ok(after.st === 3 && after.mt === 0 && after.d > 0, `${name} ★ 강화 버튼 → ★${after.st} · 재료 ${after.mt} · 레이저 피해 +${(after.d * 100).toFixed(2)}%p`);
    ok(!errs.length, `${name} page errors: ${errs.length ? errs.join(" | ") : "none"}`);
    await ctx.close();
  }
  await b.close();
  console.log(fail ? `FAILED ${fail}` : "reward-check all ok");
  process.exit(fail ? 1 : 0);
})();
