// 돌파 작전 업그레이드 시험 (최대 15단계 · 5/10/15단계 특수 효과)
//  · 8종을 모두 15까지 사며 단계별 비용·능력치를 확인 · 15에서 더 못 삼
//  · 특수 효과 24가지를 하나씩 일으켜 결과를 본다 (적을 세워 두고 쏘기 · 피해 받기 · 과열 · 부스터 · 처치 · 재출격)
//  · 이어 가기: 15단계(그리고 옛 기록 5단계 이하)를 다음 작전으로 · 구역 진입 시작(자동 시작 없음)
//  · 업그레이드 창 스크린샷 1280×720 · 800×380 · 400×800 (SHOT_DIR, 기본 현재 폴더)
//  사용: node tools/dev/strike-upgrades.cjs
const { chromium } = require("playwright");
const OUT = process.env.SHOT_DIR || ".";
(async () => {
  const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  const page = await b.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = []; page.on("pageerror", (e) => errs.push(e.message + " " + (e.stack || "").split("\n")[1]));
  await page.goto("http://localhost:8765/index.html");
  await page.waitForFunction(() => !!window.__game, null, { timeout: 30000 });
  await page.evaluate(() => { window.__game.frame = () => {}; window.__game.ui.hide(); });
  let fails = 0;
  const res = await page.evaluate(async () => {
    const g = window.__game, { Session } = await import("/js/session.js"), PK = await import("/js/modes/strikeperks.js");
    const THREE = await import("/vendor/three.module.min.js");
    const out = [], bad = [];
    const chk = (ok, msg) => { out.push(`${ok ? "✓" : "✗"} ${msg}`); if (!ok) bad.push(msg); };
    const near = (a, b, e = 1e-6) => Math.abs(a - b) <= e;
    const start = (cfg) => {
      if (g.session) { g.session.dispose(); g.session = null; }
      const s = (g.session = new Session(g, Object.assign({ mode: "strike", map: "city", op: 3, difficulty: "normal" }, cfg))); g.state = "play";
      const m = s.mode; for (let i = 0; i < 400 && m.state !== "run"; i++) s.update(1 / 30);
      return { s, m, c: m.combat, me: m.me, step: (n = 1) => { for (let i = 0; i < n; i++) s.update(1 / 30); } };
    };
    // ── 1) 비용·능력치: 8종 모두 15까지 ──
    let { s, m, c, me, step } = start();
    const L = c.L, L0 = m.L0, D = me.aos;
    D.pts = 1e6;
    const spent = {};
    for (const k of PK.S_KEYS) {
      const pay = [];
      for (let lv = 0; lv < 15; lv++) { const p0 = D.pts, ok = m.wantBuy(k); pay.push(ok ? Math.round(p0 - D.pts) : -1); }
      spent[k] = pay;
      chk(pay.join(",") === PK.S_COST.slice(0, 15).join(","), `${k}: 비용 ${pay.join("·")} (합 ${pay.reduce((a, b) => a + b, 0)})`);
      chk(m.wantBuy(k) === false && D.up[k] === 15 && m.cost(me, k) === Infinity, `${k}: 15에서 더 못 삼 (MAX)`);
    }
    const st = {
      laser: L.laserDmg - L0.laserDmg, mDmg: L.mDmg - L0.mDmg, mCap: L.mCap - (L0.mCap || 0), hp: me.maxHp, regen: L.regen - (L0.regen || 0),
      amp: c.boostAmp, bDur: (L.boostDur - (L0.boostDur || 0)) * 6, gauge: L.gauge - (L0.gauge || 0), heat: L.heat - (L0.heat || 0), cool: L.cool - (L0.cool || 0), spawnShield: L.spawnShield - (L0.spawnShield || 0), lockNeed: c.lockNeed / m.lockNeed0, crash: L.crash - (L0.crash || 0),
    };
    chk(near(st.laser, 1.35) && near(st.mDmg, 1.55) && st.mCap === 12 && near(st.hp, 150 * 2.55, 1e-3) && near(st.regen, 15.5) && near(st.amp, 2.5) && near(st.bDur, 10) && near(st.gauge, 1.55) && near(-st.heat, 0.7) && near(st.cool, 1.25) && st.spawnShield === 265 && near(st.lockNeed, 0.75) && near(st.crash, -0.5),
      `Lv15 능력치: 레이저 +${Math.round(st.laser * 100)}% · 미사일 +${Math.round(st.mDmg * 100)}% 탑재 +${st.mCap} · 체력 ${Math.round(st.hp)} · 회복 ${st.regen.toFixed(1)}/초 · 부스터 ×${st.amp.toFixed(2)} +${st.bDur.toFixed(1)}초 · 스킬 +${Math.round(st.gauge * 100)}% · 과열 ${Math.round(st.heat * 100)}% 냉각 +${Math.round(st.cool * 100)}% · 실드 ${st.spawnShield}/${PK.SV.shInt(15)}초 · 락온 ×${st.lockNeed} · 충돌 ${st.crash}`);
    const tab = PK.S_KEYS.map((k) => `${k}: ` + [1, 5, 10, 15].map((l) => `L${l} ${PK.SUP[k].txt(l)}`).join(" | "));
    // ── 2) 특수 효과 ──
    const w = s.world, P = s.player.body, inp = g.input;
    const hover = () => { P.pos.set(m.home.x, w.h(m.home.x, m.home.z) + 40, m.home.z); P.vel.set(0, 0, 0); P.quat.identity(); };
    const fwd = () => new THREE.Vector3(0, 0, -1).applyQuaternion(P.quat);
    const pinned = [];
    const bot = (dist, side = 0, up = 0, hp = 50) => { const a = c.spawnBot({ kind: "grunt", team: 1, hpScale: hp, pos: P.pos.clone().addScaledVector(fwd(), dist).add(new THREE.Vector3(side, up, 0)) }); a.stunT = 1e9; a.vel.set(0, 0, 0); a.p0 = a.pos.clone(); pinned.push(a); return a; };
    const pin = () => { for (const a of pinned) if (a.alive) { a.pos.copy(a.p0); a.vel.set(0, 0, 0); a.stunT = 1e9; } };
    const run = (n) => { for (let i = 0; i < n; i++) { pin(); me.hp = Math.max(me.hp, 1); step(); } };
    const clear = () => { for (const a of pinned) if (a.alive) { a.remoteKill = true; c.kill(a, null); } pinned.length = 0; c.shots.length = 0; for (const q of c.missiles) w.scene.remove(q.mesh); c.missiles.length = 0; };
    const reset = () => { me.hp = me.maxHp; me.shield = 0; me.shieldT = 0; me.spawnGodT = 0; me.dodgeT = 0; me.boostT = 0; me.hurtAt = -99; me.lsT = 0; m.shT = 1e9; };
    if (m.shop) m.shop.close();
    hover(); m.shT = 1e9; run(2);
    const rnd = Math.random;
    // 레이저 5 관통 · 15 오버로드
    { reset(); hover(); const a = bot(20, 0, 0), b2 = bot(32, 0, 0), h1 = a.hp, h2 = b2.hp; Math.random = () => 0.99;
      c.fireLaser(me, P.pos.clone().addScaledVector(fwd(), 2), fwd(), 9, 0xff0000); const sh = c.shots[c.shots.length - 1]; m.perks.shotN = 0; m.perks.laserShot(sh, me);
      run(10); Math.random = rnd;
      chk(sh.pierce === 0 && h1 - a.hp > 0 && h2 - b2.hp > 0 && near(h2 - b2.hp, (h1 - a.hp) * 0.6, 0.01), `레이저 5 관통: 앞 표적 -${(h1 - a.hp).toFixed(1)} · 뒤 표적 -${(h2 - b2.hp).toFixed(1)} (60%) · 굵기 ×${sh.wk.toFixed(2)}`);
      clear(); }
    { reset(); hover(); const a = bot(20), b2 = bot(30), b3 = bot(40), hs = [a.hp, b2.hp, b3.hp]; m.perks.shotN = 7; Math.random = () => 0.99;
      c.fireLaser(me, P.pos.clone().addScaledVector(fwd(), 2), fwd(), 9, 0xff0000); const sh = c.shots[c.shots.length - 1]; const d0 = sh.dmg; m.perks.laserShot(sh, me);
      const ovl = sh.ovl, mul = sh.dmg / d0; run(10); Math.random = rnd;
      const dm = [a, b2, b3].map((x, i) => hs[i] - x.hp);
      chk(ovl && near(mul, 3, 1e-9) && dm.every((x) => near(x, dm[0], 0.01) && x > 0) && sh.color === 0xffe9a0, `레이저 15 오버로드: 8발째 ×${mul} 금빛 · 세 표적 모두 -${dm.map((x) => x.toFixed(1)).join("/")}`);
      clear(); }
    // 레이저 10 연쇄 번개
    { reset(); hover(); const a = bot(20), b2 = bot(22, 12, 0), h2 = b2.hp; m.perks.shotN = 1; Math.random = () => 0.1;
      c.fireLaser(me, P.pos.clone().addScaledVector(fwd(), 2), fwd(), 9, 0xff0000); const sh = c.shots[c.shots.length - 1]; m.perks.laserShot(sh, me); sh.pierce = 0;
      run(6); const arcs = m.perks.arcs.length; Math.random = rnd; run(10);
      chk(h2 - b2.hp > 0 && arcs > 0 && m.perks.arcs.length === 0, `레이저 10 연쇄 번개: 옆 12m 적 -${(h2 - b2.hp).toFixed(1)} · 번개 줄기 ${arcs}개 → 0.25초 뒤 사라짐`);
      clear(); }
    // 미사일 5 분열탄 · 10 유도 강화 · 15 집중 포화
    { reset(); hover(); const a = bot(30, 0, 0, 200), b2 = bot(36, 15, 0, 200), h2 = b2.hp;
      c.fireMissile(me, P.pos.clone().addScaledVector(fwd(), 2), fwd(), a); const ms = c.missiles[c.missiles.length - 1];
      const turn = ms.turn, life = ms.life, col = ms.mesh.userData.col;
      let kids = 0; for (let i = 0; i < 60; i++) { run(1); kids = Math.max(kids, c.missiles.filter((q) => q.child).length); }
      chk(kids === 2 && h2 - b2.hp > 0, `미사일 5 분열탄: 터지며 작은 탄두 ${kids}발 · 옆 적 -${(h2 - b2.hp).toFixed(1)}`);
      chk(turn === 3.7 && near(life, 7.15, 1e-6) && col === 0x7fe6ff && near(c.lockNeed / m.lockNeed0, 0.75), `미사일 10 유도 강화: 선회 ${turn} (기본 2.3) · 비행 ${life.toFixed(2)}초 · 푸른 꼬리 · 락온 ×0.75`);
      const n0 = c.missiles.length; m.perks.salvoT = 0; m.perks.missileLaunched(me, a, P.pos.clone(), fwd()); const n1 = c.missiles.length; m.perks.missileLaunched(me, a, P.pos.clone(), fwd());
      chk(n1 - n0 === 2 && c.missiles.length === n1 && c.missiles.slice(n0).every((q) => q.target === a), `미사일 15 집중 포화: 락온 발사 때 같은 표적에 +${n1 - n0}발 · 8초 안에 다시는 안 나감`);
      clear(); }
    // 장갑 5 피해 감소 · 10 충돌 내성 · 15 최후의 버팀
    { reset(); hover(); run(1); reset(); const h0 = me.hp; c.damage(me, 100, null, me.pos);
      chk(near(h0 - me.hp, 88, 1e-6), `장갑 5 피해 감소: 100 → ${(h0 - me.hp).toFixed(1)}`);
      reset(); m.onImpact(30, true); chk(me.alive && near(me.maxHp - me.hp, me.maxHp * 0.2 * 0.88, 1e-6), `장갑 10 충돌 내성: 강한 충돌 → 최대 체력의 ${((1 - me.hp / me.maxHp) * 100).toFixed(1)}% (기본 40% → 20%, 장갑 5 감소 포함)`);
      reset(); const hS = me.hp; m.onImpact(17.5, false); chk(near(hS - me.hp, 10 * 2.25 * 0.4 * 0.5 * 0.88, 1e-6), `장갑 10 가벼운 충돌 피해 절반: ${(hS - me.hp).toFixed(2)} (기본 ${(10 * 2.25 * 0.4).toFixed(1)})`);
      reset(); m.perks.newStage(); me.hp = 20; c.damage(me, 500, null, me.pos); const a1 = me.alive, h1 = me.hp, col = c.shieldMesh.material.color.getHex(); run(1);
      const col2 = c.shieldMesh.material.color.getHex(), hB = me.hp; c.damage(me, 500, null, me.pos); const a2 = me.alive && me.hp === hB;
      me.spawnGodT = 0; me.lsT = 0; me.hp = 20; c.damage(me, 500, null, me.pos); const a3 = !me.alive;
      chk(a1 && h1 === 1 && a2 && a3 && col2 === 0xffd24a, `장갑 15 최후의 버팀: 치명타 → 체력 ${h1} · 2초 무적 중 피해 무시 · 금빛 실드 · 같은 스테이지 두 번째는 격추`);
      for (let i = 0; i < 200 && !me.alive; i++) run(1);
      m.perks.newStage(); me.spawnGodT = 0; me.hp = 20; c.damage(me, 500, null, me.pos); chk(me.alive && me.hp === 1, "장갑 15: 다음 스테이지에서 다시 1번"); }
    // 실드 5 반사 · 10 충전 충격파 · 15 상시 실드
    { reset(); hover(); run(1); reset(); const a = bot(15), h = a.hp; me.shield = 100; me.shieldT = 5; c.damage(me, 40, a, a.pos); run(1);
      chk(near(h - a.hp, 40 * 0.88 * c.diff.dmg * 0.35, 0.01) && c.shieldMesh.material.color.getHex() === 0xb48cff, `실드 5 반사: 실드가 막은 ${(40 * 0.88 * c.diff.dmg).toFixed(1)} 중 35% → 쏜 적 -${(h - a.hp).toFixed(1)} · 보랏빛 실드`);
      const b2 = bot(12, 6), h2 = b2.hp; b2.p0 = null; const v0 = b2.vel.length(); m.perks.onShieldCharge(me);
      chk(h2 - b2.hp >= 40 && b2.vel.length() > v0 + 5, `실드 10 충전 충격파: 12m 적 -${(h2 - b2.hp).toFixed(0)} · 밀려남 ${b2.vel.length().toFixed(1)}m/s`);
      clear(); reset(); me.hurtAt = -99; run(90); const sh1 = me.shield; run(150); const sh2 = me.shield;
      chk(sh1 > 35 && sh2 > 35 && me.shieldT > 0, `실드 15 상시 실드: 3초 맞지 않자 ${sh1.toFixed(0)} · 5초 더 지나도 ${sh2.toFixed(0)} (꺼지지 않음)`); }
    // 자가 수리 5 처치 회복 · 10 응급 수리 · 15 불사 회로
    { reset(); hover(); run(1); reset(); const a = bot(20); me.hp = me.maxHp * 0.5; const h0 = me.hp; c.kill(a, me);
      chk(near(me.hp - h0, me.maxHp * 0.04, 1e-6), `자가 수리 5 처치 회복: +${(me.hp - h0).toFixed(1)} (최대 체력 4%)`);
      reset(); me.hp = me.maxHp * 0.3; me.hurtAt = s.time - 2; let h1 = me.hp; run(15); const r10 = (me.hp - h1) / 0.5;
      reset(); me.hp = me.maxHp * 0.8; me.hurtAt = s.time - 0.5; h1 = me.hp; run(15); const r15 = (me.hp - h1) / 0.5;
      chk(near(r10, 15.5 * 2.5, 0.6), `자가 수리 10 응급 수리: 체력 30%, 맞고 2초 뒤 → ${r10.toFixed(1)}/초 (기본 15.5 ×2.5)`);
      chk(near(r15, 15.5 * 0.5, 0.4), `자가 수리 15 교전 중 수리: 맞은 지 0.5초 → ${r15.toFixed(1)}/초 (50%)`);
      clear(); reset(); me.missiles = 0; m.lives = 9; c.kill(me, null); for (let i = 0; i < 200 && !me.alive; i++) step();
      chk(me.alive && me.hp === me.maxHp && me.shield >= me.maxHp * 0.5 - 1e-6 && me.missiles === 8 + L.mCap, `자가 수리 15 불사 회로: 재출격 → 체력 ${Math.round(me.hp)} · 실드 ${Math.round(me.shield)} · 미사일 ${me.missiles}`); }
    // 부스터 증폭 5 질주 장갑 · 10 연쇄 질주 · 15 충격파
    { reset(); hover(); run(1); reset(); me.boostT = 5; const h0 = me.hp; c.damage(me, 100, null, me.pos); const dmg = h0 - me.hp; step(); const bst = P.boost;
      chk(near(dmg, 100 * 0.88 * 0.75, 1e-6) && near(bst, 1.2 * (1 + L.thrust), 1e-6), `부스터 증폭 5 질주 장갑: 부스터 중 받는 피해 100 → ${dmg.toFixed(1)} · 추력 ×${bst.toFixed(2)}`);
      reset(); me.boostT = 3; m.perks.bExt = 0; const a = bot(20), b0 = me.boostT; c.kill(a, me); const ext = me.boostT - b0;
      for (let i = 0; i < 6; i++) c.kill(bot(20 + i), me);
      chk(near(ext, 1.5, 1e-6) && near(m.perks.bExt, 6, 1e-9), `부스터 증폭 10 연쇄 질주: 처치 → 지속 +${ext.toFixed(1)}초 · 한 번에 최대 +${m.perks.bExt}초`);
      clear(); reset(); const e = bot(20, 0, 0, 200), he = e.hp; e.p0 = null; me.items = ["boost"]; me.sel = 0; c.useItem(me);
      chk(near(he - e.hp, 80 * c.boostAmp, 0.5) && e.vel.length() > 5 && me.boostT > 15, `부스터 증폭 15 충격파: 부스터 켜는 순간 20m 적 -${(he - e.hp).toFixed(0)} (80×${c.boostAmp.toFixed(2)}) · 밀려남 · 지속 ${me.boostT.toFixed(1)}초`);
      clear(); }
    // 스킬 5 처치 충전 · 10 재충전 · 15 이중 충전
    { reset(); hover(); run(1); reset(); const k = c.skill; k._end(); k.gauge = 0; const a = bot(20); c.kill(a, me);
      chk(near(k.gauge, 9 * (1 + L.gauge) + 5, 1e-6), `스킬 5 처치 충전: 처치 게이지 ${k.gauge.toFixed(2)} (보통 ${(9 * (1 + L.gauge)).toFixed(2)} + 5)`);
      chk(k.cap === Math.max(100, k.def.cost * 2), `스킬 15 이중 충전: 게이지 상한 ${k.cap} (비용 ${k.def.cost} ×2)`);
      k.gain(1e4); const full = k.gauge; k.activate(); const after = k.gauge; k._end(); const ref = k.gauge - after;
      chk(full === k.cap && after === k.cap - k.def.cost && k.ready() && near(ref, k.def.cost * 0.3, 1e-6), `스킬 10 재충전: 발동 ${full}→${after} · 끝나자 +${ref.toFixed(1)} (비용 30%) · 그래도 한 번 더 쓸 수 있음(이중 충전)`);
      clear(); }
    // 냉각 5 냉각 폭발 · 10 과열 사격 · 15 열기 모드
    { reset(); hover(); run(1); reset(); const a = bot(10, 4, 0), h = a.hp; m.perks.ventT = 0;
      inp.held.add("fire"); me.heat = 0.99; me.fireT = 0; me.overheated = false; run(1);
      const vent = !me.overheated && me.heat < 0.4 && m.perks.ventT > 9, hit = h - a.hp;
      me.heat = 0.99; me.fireT = 0; run(1); const ov = me.overheated;
      const n0 = c.shots.filter((q) => q.owner === me).length; let shots = 0, hmax = 0;
      for (let i = 0; i < 30; i++) { const before = c.shots.length; run(1); shots += Math.max(0, c.shots.length - before); hmax = Math.max(hmax, me.heat); }
      inp.held.delete("fire");
      chk(vent && hit >= 30, `냉각 5 냉각 폭발: 과열 순간 자동 냉각 (열기 ${me.heat.toFixed(2)}) · 18m 안 적 -${hit.toFixed(0)} · 10초 재사용`);
      chk(ov && shots >= 8 && hmax <= 1.0001, `냉각 10 과열 사격: 재사용 중 과열(${ov}) → 그래도 1초에 ${shots}발 (보통 약 ${Math.round(1 / 0.105)}발의 절반) · 열기는 안 쌓임`);
      me.overheated = false; me.heat = 0.8; c.fireLaser(me, P.pos.clone(), fwd(), 10, 0x00ff00); const sh = c.shots[c.shots.length - 1]; m.perks.shotN = 1; m.perks.laserShot(sh, me);
      chk(near(sh.dmg, 10 * 1.4, 1e-6) && sh.color !== 0x00ff00, `냉각 15 열기 모드: 열기 0.8 → 피해 ×${(sh.dmg / 10).toFixed(2)} · 광선 주황빛 #${sh.color.toString(16)}`);
      clear(); }
    // ── 3) 업그레이드 창 표시 확인 ──
    reset();
    for (const [k, v] of Object.entries({ fire: 15, missile: 10, armor: 5, shield: 7, regen: 0, move: 12, skill: 4, cool: 9 })) D.up[k] = v;
    m._applyStats(); D.pts = 2480;
    m.shop.show(); m.shop._draw(true);
    const card = m.shop.el.querySelector('button[data-up="fire"]'), pips = card.querySelectorAll(".pip i").length, msOn = card.querySelectorAll(".ms span.on").length;
    const det = m.shop.el.querySelector("[data-det]").textContent;
    chk(pips === 15 && msOn === 3 && m.shop.el.querySelector('button[data-up="armor"] [data-nx]').textContent.includes("→") && det.includes("Lv5") && det.includes("Lv15"), `업그레이드 창: 카드마다 칸 ${pips}개 · 레이저 특수 효과 ${msOn}/3 해금 · 다음 단계 "${m.shop.el.querySelector('button[data-up="armor"] [data-nx]').textContent}" · 비용 "${m.shop.el.querySelector('button[data-up="armor"] [data-cost]').textContent}"`);
    window.__shopM = m;
    return { out, bad, tab };
  });
  console.log(res.out.join("\n"));
  console.log("단계별 능력치:\n  " + res.tab.join("\n  "));
  fails += res.bad.length;
  // 스크린샷: 업그레이드 창 (레이저 카드 선택 → 아래 특수 효과 줄)
  await new Promise((r) => setTimeout(r, 900));
  await page.screenshot({ path: `${OUT}/upgrades_1280x720.png` });
  for (const [W, H] of [[800, 380], [400, 800]]) {
    await page.setViewportSize({ width: W, height: H });
    await page.evaluate(() => window.__shopM.shop._draw(true));
    await new Promise((r) => setTimeout(r, 700));
    await page.screenshot({ path: `${OUT}/upgrades_${W}x${H}.png` });
  }
  // 특수 효과 단계 구매: 창에서 칸을 눌러 산다 (upmax 소리 · 홀로그램 큰 효과) — 오류 없이
  const buy = await page.evaluate(async () => {
    const m = window.__shopM, D = m.me.aos, played = [], snd = m.s.game.sound, p0 = snd.play.bind(snd);
    snd.play = (n, ...a) => { played.push(n); return p0(n, ...a); };
    D.up.skill = 4; D.pts = 99999;
    const i = m.upTable.KEYS.indexOf("skill"); m.shop.sel = i; m.shop._buy(); const s5 = played.slice(-1)[0];
    m.shop._buy(); const s6 = played.slice(-1)[0];
    await new Promise((r) => setTimeout(r, 300));
    const fx = m.shop.fx.length, halo = m.shop.three && m.shop.three.halo ? m.shop.three.halo.children.length : -1;
    snd.play = p0;
    return { s5, s6, fx, halo, lv: D.up.skill };
  });
  const okBuy = buy.s5 === "upmax" && buy.s6 === "upgrade" && buy.lv === 6 && buy.halo > 0;
  console.log(`${okBuy ? "✓" : "✗"} 창에서 구매: 스킬 Lv5 → "${buy.s5}" · Lv6 → "${buy.s6}" · 홀로그램 효과 ${buy.fx}개 진행 중 · 특수 효과 고리 ${buy.halo}개`);
  if (!okBuy) fails++;
  await page.setViewportSize({ width: 800, height: 380 });
  await new Promise((r) => setTimeout(r, 900));
  await page.screenshot({ path: `${OUT}/upgrades_buy_800x380.png` });
  // ── 4) 이어 가기 · 구역 진입 시작 ──
  const carry = await page.evaluate(async () => {
    const g = window.__game, { Session } = await import("/js/session.js"), out = [], bad = [];
    const chk = (ok, msg) => { out.push(`${ok ? "✓" : "✗"} ${msg}`); if (!ok) bad.push(msg); };
    const start = (cfg) => { if (g.session) { g.session.dispose(); g.session = null; } const s = (g.session = new Session(g, Object.assign({ mode: "strike", map: "city", difficulty: "normal" }, cfg))); g.state = "play"; const m = s.mode; for (let i = 0; i < 400 && m.state !== "run"; i++) s.update(1 / 30); return m; };
    const hi = { fire: 15, missile: 15, armor: 12, shield: 10, regen: 15, move: 7, skill: 15, cool: 20 };
    let m = start({ op: 4, carry: { op: 4, map: "city", pts: 777, up: hi } });
    chk(m.carry && Math.floor(m.me.aos.pts) === 777 && Object.entries(hi).every(([k, v]) => m.me.aos.up[k] === Math.min(15, v)) && Math.round(m.me.maxHp) === Math.round(150 * (1 + 1.37)), `이어 가기(높은 단계): 작전 4로 ⓟ ${Math.floor(m.me.aos.pts)} · ${Object.entries(m.me.aos.up).map(([k, v]) => k + v).join(" ")} (20 → 15로 자름) · 체력 ${Math.round(m.me.maxHp)}`);
    const old = { fire: 5, missile: 3, armor: 5, shield: 2, regen: 0, move: 1, skill: 5, cool: 4 };
    m = start({ op: 5, carry: { op: 5, map: "city", pts: 300, up: old } });
    chk(Object.entries(old).every(([k, v]) => m.me.aos.up[k] === v) && Math.round(m.me.maxHp) === Math.round(150 * 1.75) && m.perks.has("fire", 5) && !m.perks.has("fire", 10), `이어 가기(옛 기록 ≤5): ${Object.entries(m.me.aos.up).map(([k, v]) => k + v).join(" ")} 그대로 · 체력 ${Math.round(m.me.maxHp)} · 레이저 5 특수 효과(관통) 바로 적용`);
    // 결과 화면의 carry 객체: 15단계 그대로 담긴다
    let fin = null; m.finish = (o) => { fin = o; }; m.bossDead = true; for (const k in m.me.aos.up) m.me.aos.up[k] = 15; m._end();
    chk(fin && fin.strike && Object.values(fin.strike.carry.up).every((v) => v === 15), `승리 → 다음 작전 carry: ${fin && fin.strike ? JSON.stringify(fin.strike.carry.up) : "없음"}`);
    // 구역 진입 시작
    m = start({ op: 3 }); const s = m.s, B = s.player.body;
    for (let i = 0; i < 600; i++) { B.vel.set(0, 0, 0); s.update(1 / 30); }
    const waited = m.phase;
    const T = m.target, R = m.enterR, dir = { x: T.x - m.home.x, z: T.z - m.home.z }, L = Math.hypot(dir.x, dir.z);
    const at = (d) => { B.pos.set(T.x - dir.x / L * d, s.world.h(T.x - dir.x / L * d, T.z - dir.z / L * d) + 60, T.z - dir.z / L * d); B.vel.set(0, 0, 0); };
    at(R + 15); for (let i = 0; i < 20; i++) { at(R + 15); s.update(1 / 30); } const outside = m.phase;
    at(R - 10); s.update(1 / 30); s.update(1 / 30);
    chk(waited === "rest" && outside === "rest" && m.phase === "fight", `구역 진입 시작: 20초 기다려도 ${waited} (자동 시작 없음) · 반경 ${Math.round(R)}m 밖 ${outside} · 안(높이 60m)에 들어서자 ${m.phase}`);
    return { out, bad };
  });
  console.log(carry.out.join("\n"));
  fails += carry.bad.length;
  console.log(`\n실패 ${fails}건 · ` + (errs.length ? `페이지 오류 ${errs.length}: ${errs.slice(0, 4).join(" | ")}` : "페이지 오류 없음"));
  await b.close();
  process.exit(fails || errs.length ? 1 : 0);
})();
