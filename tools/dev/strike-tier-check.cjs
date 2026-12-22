// 돌파 작전 난이도 단계(일반 → 하드 → 헬) · 작전 중 통신 · 전용 보상 시험
//  해금 순서(진영마다) · 옛 세이브 옮기기 · 난이도별 배율(체력·수·피해·구성·보스 간격) · 하드/헬 보스 추가 패턴 발동 · 통신 문구 표시·대기열·끄기 · 보상(포인트·훈장·운·전용 외형) · 메뉴 탭
//  사용: node tools/dev/strike-tier-check.cjs [--port=8767]   (스크린샷: tools/dev/shots/strike-tier-*.png)
const { chromium } = require("playwright");
const path = require("path");
const PORT = ((process.argv.find((a) => a.startsWith("--port=")) || "").split("=")[1]) || process.env.PORT || "8767";
const SH = path.join(__dirname, "shots");
(async () => {
  const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  const page = await b.newPage({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
  const errs = []; page.on("pageerror", (e) => errs.push(e.message + " " + (e.stack || "").split("\n")[1]));
  await page.goto(`http://localhost:${PORT}/index.html`);
  await page.waitForFunction(() => !!window.__game, null, { timeout: 30000 });
  let fails = 0;
  const say = (r) => { for (const [ok, t] of r) { console.log(`${ok ? "✓" : "✗"} ${t}`); if (!ok) fails++; } };
  await page.evaluate(async () => {
    const g = window.__game; g.frame = () => {}; g.ui.hide();
    const { Session } = await import("/js/session.js");
    const T = (window.T = { R: await import("/js/modes/strikerun.js"), C: await import("/js/config.js"), GP: await import("/js/garage.js"), GR: await import("/js/grades.js"), CM: await import("/js/modes/strikecomms.js"), SY: await import("/js/story.js"), THREE: await import("/vendor/three.module.min.js"), out: [] });
    T.chk = (ok, t) => T.out.push([!!ok, t]);
    T.flush = () => T.out.splice(0);
    T.clear = () => { for (const k of Object.keys(T.C.records)) if (k.startsWith("strike")) delete T.C.records[k]; for (const c of ["earth", "machine", "ail"]) for (const x of ["", ":hard", ":hell"]) T.C.records[`strikeAct2:${c}${x}`] = 1; };   // 15 미션 때 끝낸 진행 잇기(미션 16)는 끈다 — strike-run-check 가 본다
    T.start = (cfg) => { if (g.session) { g.session.dispose(); g.session = null; } const s = (g.session = new Session(g, (g.lastCfg = cfg))); g.state = "play"; for (let i = 0; i < 500 && s.mode.state !== "run"; i++) s.update(1 / 30); return s.mode; };
    T.run = (camp, tier) => T.start({ mode: "strike", variant: "strike", camp, tier, run: true, dda: false });
    T.step = (n = 1) => { const s = g.session; for (let i = 0; i < n; i++) s.update(1 / 30); };
    T.shown = () => { const s = g.session; for (let i = 0; i < 80 && !s.resultShown; i++) s.update(1 / 30); return s.mode.result; };
    T.win = () => { const m = g.session.mode; m.bossDead = true; m._end(); return T.shown(); };
  });

  // 1) 해금 순서 · 세이브 옮기기
  say(await page.evaluate(() => {
    const { R, C, chk } = T; T.clear();
    chk(R.TIERS.map((t) => t.id).join() === "normal,hard,hell", "난이도 셋: 일반 · 하드 · 헬");
    chk(R.tierOpen("earth", "normal") && !R.tierOpen("earth", "hard") && !R.tierOpen("earth", "hell"), "처음: 지구 일반만 열림");
    C.records["strikeCampOp:earth"] = 14;
    chk(!R.tierOpen("earth", "hard"), "지구 일반 14까지: 하드 잠김");
    C.records["strikeCampOp:earth"] = 15;
    chk(R.tierOpen("earth", "hard") && !R.tierOpen("earth", "hell"), "지구 일반 15 → 지구 하드 열림 · 헬은 잠김");
    chk(R.tierOpen("machine", "normal") && !R.tierOpen("machine", "hard"), "기계제국: 일반은 열리고(지구 15) 하드는 잠김 — 진영마다 따로");
    C.records["strikeCampOp:earth:hard"] = 15;
    chk(R.tierOpen("earth", "hell") && !R.tierOpen("machine", "hell"), "지구 하드 15 → 지구 헬 열림 (다른 진영은 그대로)");
    const cfg = R.runCfg({ mode: "strike", run: true, camp: "machine", tier: "hell" });
    chk(cfg.tier === "normal", "잠긴 난이도로 출격 설정 → 일반으로 (runCfg)");
    // 진행은 난이도마다 따로
    R.saveRun("earth", { m: 4, pts: 900, up: { laser: 2 }, lives: 5, cont: 0 }, "hard");
    R.saveRun("earth", { m: 9, pts: 300, up: {}, lives: 5, cont: 0 });
    chk(R.loadRun("earth", "hard").m === 4 && R.loadRun("earth").m === 9 && !R.loadRun("earth", "hell"), "진행 저장: 일반 미션 9 · 하드 미션 4 · 헬 없음 (서로 건드리지 않는다)");
    chk(R.runCfg({ mode: "strike", run: true, camp: "earth", tier: "hard" }).op === 4, "하드 출격 → 하드 진행의 미션 4");
    R.wipeRun("earth", "hard");
    chk(!R.loadRun("earth", "hard") && R.loadRun("earth").m === 9, "하드 '처음부터' → 일반 진행은 그대로");
    // 옛 세이브: (a) 맵마다 작전을 고르던 때의 기록 (b) 난이도가 생기기 전의 진영 진행 → 둘 다 일반 진행으로
    T.clear(); C.records["strikeOp:city"] = 6;
    const a = R.loadRun("earth");
    chk(a && a.m === 7 && R.campDone("earth") === 6 && R.campDone("earth", "hard") === 0 && !R.loadRun("earth", "hard"), "옛 기록(strikeOp:city=6) → 지구 일반 미션 7부터 · 하드/헬 기록 없음");
    T.clear(); C.records["strikeCamp:machine"] = { v: 1, m: 11, pts: 4321, up: { armor: 7 }, lives: 3, cont: 1 }; C.records["strikeCampOp:machine"] = 10; C.records["strikeCampOp:earth"] = 15;
    const o = R.loadRun("machine");
    chk(o.m === 11 && o.pts === 4321 && o.lives === 3 && o.cont === 1 && o.up.armor === 7, "난이도 이전 세이브(strikeCamp:machine) → 일반 진행으로 그대로 이어진다");
    chk(JSON.stringify(Object.keys(C.records).filter((k) => /:(hard|hell)$/.test(k) && !k.startsWith("strikeAct2"))) === "[]", "옮기기는 하드·헬 키를 만들지 않는다");
    return T.flush();
  }));

  // 2) 난이도별 배율
  say(await page.evaluate(() => {
    const { R, C, chk } = T; T.clear();
    C.records["strikeCampOp:earth"] = 15; C.records["strikeCampOp:earth:hard"] = 15;
    const V = {};
    for (const t of ["normal", "hard", "hell"]) {
      const m = T.run("earth", t), c = m.combat, me = m.me;
      const foe = c.spawnBot({ kind: "grunt", team: 1, pos: me.pos.clone().add(new T.THREE.Vector3(30, 20, 0)), temp: true, hpScale: m.lvl });
      me.hp = me.maxHp; me.shield = 0; me.spawnGodT = 0; const h0 = me.hp; c.damage(me, 10, foe, me.pos); const took = h0 - me.hp;
      const grunts = m.list.filter((a) => a.alive);
      V[t] = { hp: m.op.hp, cnt: m.op.cnt, lvl: m.lvl, dmg: c.diff.dmg, took, up: m.tierUp, n: grunts.length, foeHp: foe.maxHp, lives: m.lives, title: m.title, tier: m.tier, rec: m.recKey };
      c.removeActor(foe);
    }
    const n = V.normal, h = V.hard, x = V.hell, TH = R.tierInfo("hard"), TX = R.tierInfo("hell"), near = (a, b) => Math.abs(a - b) < 0.02 * Math.max(1, Math.abs(b));
    T.V = V;
    chk(near(h.hp / n.hp, TH.hp) && near(x.hp / n.hp, TX.hp), `적 체력 배율: 하드 ×${(h.hp / n.hp).toFixed(2)} · 헬 ×${(x.hp / n.hp).toFixed(2)} (실제 적기 최대 체력 ${Math.round(n.foeHp)} → ${Math.round(h.foeHp)} → ${Math.round(x.foeHp)})`);
    chk(h.foeHp > n.foeHp * 1.1 && x.foeHp > h.foeHp * 1.1, `소환된 적기 체력이 단계마다 오른다 (×${(h.foeHp / n.foeHp).toFixed(2)} · ×${(x.foeHp / n.foeHp).toFixed(2)} — 기본 체력분이 있어 배율보다 조금 낮다)`);
    chk(near(h.took / n.took, TH.dmg) && near(x.took / n.took, TX.dmg), `적이 주는 피해: 같은 10 피해 → 일반 ${n.took.toFixed(1)} · 하드 ${h.took.toFixed(1)} · 헬 ${x.took.toFixed(1)}`);
    chk(near(h.cnt / n.cnt, TH.cnt) && near(x.cnt / n.cnt, TX.cnt), `적 수 배율: 하드 ×${(h.cnt / n.cnt).toFixed(2)} · 헬 ×${(x.cnt / n.cnt).toFixed(2)} (미션 1 첫 구역 미리 놓인 적 ${n.n} → ${h.n} → ${x.n})`);
    // 첫 구역은 판마다 달라 한 판 숫자로는 비교가 안 된다 → 여러 판 평균으로 본다
    const avg = {}; for (const t of ["normal", "hard", "hell"]) { let s = 0; for (let i = 0; i < 8; i++) { const m = T.run("earth", t); s += m.list.filter((a) => a.alive).length; } avg[t] = s / 8; }
    chk(avg.hell > avg.normal && avg.hard >= avg.normal * 0.95, `첫 구역 적 수 평균(8판): ${avg.normal.toFixed(1)} → ${avg.hard.toFixed(1)} → ${avg.hell.toFixed(1)}`);
    chk(n.up === 0 && h.up === TH.elite && x.up === TX.elite && x.up > h.up, `엘리트 비율(적 구성 단계 더하기): 하드 +${h.up} · 헬 +${x.up}`);
    chk(n.lives === 5 && h.lives === 5 && x.lives === 5, "목숨은 난이도와 무관하게 5개");
    chk(/하드/.test(h.title) && /헬/.test(x.title) && h.rec !== n.rec && x.rec !== h.rec, `제목·기록 키가 난이도마다 따로 (${h.title})`);
    return T.flush();
  }));
  // 엘리트 비율: 역할 뽑기 분포
  say(await page.evaluate(async () => {
    const { chk } = T, A = await import("/js/modes/strikeambush.js");
    const frac = (up) => { const m = { op: { n: 5 }, N: 4, si: 1, tierUp: up }, t = A.tierOf(m); let e = 0; for (let i = 0; i < 2000; i++) { const k = A.rolePick("drone", t, (i + 0.5) / 2000); if (k !== "grunt" && k !== "kamikaze") e++; } return e / 2000; };
    const a = frac(0), h = frac(T.R.tierInfo("hard").elite), x = frac(T.R.tierInfo("hell").elite);
    chk(h > a + 0.05 && x > h + 0.05, `엘리트(에이스·방패·저격·스텔스) 비율 — 미션 5: 일반 ${(a * 100).toFixed(0)}% · 하드 ${(h * 100).toFixed(0)}% · 헬 ${(x * 100).toFixed(0)}%`);
    return T.flush();
  }));

  // 2b) 이어하기: 미션 도중 산 업그레이드·남은 ⓟ·목숨을 함께 저장 (다음 미션 · 나갔다 다시 · 앱 재시작 · 실패 뒤 이어하기), 처음부터는 지운다
  say(await page.evaluate(() => {
    const { R, C, chk } = T; T.clear();
    const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    let m = T.run("earth", "normal"); const me = () => m.me.aos;
    me().pts += 2000; m.wantBuy("fire"); m.wantBuy("fire"); m.wantBuy("armor");
    const w1 = { pts: Math.floor(me().pts), up: { ...me().up } };
    let rec = C.records["strikeCamp:earth"];
    chk(rec && rec.m === 1 && rec.pts === w1.pts && same(rec.up, w1.up), `업그레이드를 사면 바로 저장: ⓟ ${rec && rec.pts} · 레이저 ${rec && rec.up.fire} · 장갑 ${rec && rec.up.armor}`);
    me().pts += 333;   // 산 뒤에 번 ⓟ → 나가기(dispose) 때 함께 저장
    const w2 = Math.floor(me().pts);
    m = T.run("earth", "normal");   // 나갔다가 다시 (이어하기)
    chk(m.op.n === 1 && Math.floor(me().pts) === w2 && same(me().up, w1.up), `나갔다 이어하기: 미션 1 처음부터, ⓟ ${Math.floor(me().pts)} · 업그레이드 그대로`);
    // 앱 재시작: 저장된 기록을 디스크 형식(JSON)으로 되살려도 같다
    const disk = JSON.parse(JSON.stringify(C.records["strikeCamp:earth"])); delete C.records["strikeCamp:earth"]; C.records["strikeCamp:earth"] = disk;
    m.lives = 5; m._runLives();
    m = T.run("earth", "normal");
    chk(same(me().up, w1.up) && Math.floor(me().pts) === w2 && m.lives === 5, `앱 재시작 뒤 이어하기: 업그레이드·ⓟ·목숨(5) 그대로`);
    // 목숨 사기: ⓟ와 목숨이 함께 저장 (ⓟ만 줄고 목숨은 사라지는 일 없음)
    me().pts += 1000; m.lives = 3; m.buyLife(); rec = C.records["strikeCamp:earth"];
    chk(rec.lives === 4 && rec.pts === Math.floor(me().pts), `목숨 사기: 목숨 ${rec.lives} · ⓟ ${rec.pts} 함께 저장`);
    // 다음 미션
    m.wantBuy("missile"); const w3 = { pts: Math.floor(me().pts), up: { ...me().up } };
    T.win(); m = T.run("earth", "normal");
    chk(m.op.n === 2 && same(me().up, w3.up) && Math.floor(me().pts) === w3.pts, `다음 미션(2): 업그레이드·ⓟ 그대로 (미사일 ${me().up.missile})`);
    // 실패 뒤 이어하기(1회): 미션 도중 산 업그레이드도 남는다
    me().pts += 900; m.wantBuy("shield"); const w4 = { up: { ...me().up } };
    m.lives = 0; m._runLives(); m._end(); T.shown();
    m = T.run("earth", "normal");
    chk(m.op.n === 2 && m.cont === 1 && m.lives === R.CONT_LIVES && same(me().up, w4.up), `목숨 0 → 이어하기: 미션 2 · 목숨 ${m.lives} · 실드 ${me().up.shield} 그대로`);
    // 난이도마다 따로
    chk(!R.loadRun("earth", "hard"), "하드 진행은 건드리지 않는다");
    // 처음부터 → 지움
    R.wipeRun("earth"); window.__game.session.mode.state = "done";
    m = T.run("earth", "normal");
    chk(m.op.n === 1 && me().pts === R.M1_PTS && Object.values(me().up).every((v) => v === 0), `처음부터: 미션 1 · ⓟ ${me().pts} · 업그레이드 0`);
    // 진행을 지운 뒤 나가도 되살아나지 않는다
    me().pts += 500; R.wipeRun("earth"); m = T.run("earth", "normal");
    chk(me().pts === R.M1_PTS, "처음부터 누른 뒤 판을 나가도 지운 진행이 되살아나지 않는다");
    // 옛 세이브(미션 시작 상태만 적힌 기록)도 그대로 읽힌다
    T.clear(); C.records["strikeCamp:earth"] = { v: 1, m: 4, pts: 1200, up: { fire: 3 }, lives: 6, cont: 0 };
    m = T.run("earth", "normal");
    chk(m.op.n === 4 && me().pts === 1200 && me().up.fire === 3 && m.lives === 5, "옛 세이브 형식 그대로 이어진다");
    window.__game.session.mode.state = "done"; T.clear();
    C.records["strikeCampOp:earth"] = 15; C.records["strikeCampOp:earth:hard"] = 15;   // 다음 시험(보스 난이도)이 쓰는 해금 상태로 되돌린다
    return T.flush();
  }));

  // 3) 보스: 간격 단축 · 추가 패턴 (하드 cross · 헬 cross+bloom) · 약점 구조 유지
  for (const tier of ["normal", "hard", "hell"]) {
    say(await page.evaluate((tier) => {
      const { chk, THREE } = T, m = T.run("earth", tier), c = m.combat, me = m.me, V3 = THREE.Vector3;
      // 교전 상태로 만들고 최종 보스를 직접 세운다
      m._launch && m.phase === "rest" && m._launch(); T.step(5);
      const L = m._spawnBoss("twin", true, true); m._push(L); if (m.cut && m.endCut) m.endCut();
      for (let i = 0; i < 200 && m.cut; i++) T.step();
      const boss = L[0], br = m.brains.find((q) => q.a === boss);
      const sets = br.sets.map((s) => s.join(","));
      const has = (i, k) => br.sets[i].includes(k);
      if (tier === "normal") chk(!br.sets.flat().includes("cross") && !br.sets.flat().includes("bloom"), "일반: 보스 패턴 목록에 난이도 전용 패턴 없음");
      if (tier === "hard") chk(!has(0, "cross") && has(1, "cross") && has(2, "cross") && !br.sets.flat().includes("bloom"), `하드: 2·3단계에 십자 포화(cross) — ${sets[1]}`);
      if (tier === "hell") chk(has(0, "cross") && has(1, "cross") && has(1, "bloom") && has(2, "bloom"), `헬: 1단계부터 십자 포화, 2·3단계에 탄막 고리(bloom) — ${sets[1]}`);
      // 간격: 패턴이 끝난 뒤 다음 패턴까지 (같은 단계·같은 미션)
      const pat = (m.tier && m.tier.pat) || 1;
      me.invulnerable = true;
      const keep = () => { me.hp = me.maxHp; };
      // 자연 발동: 보스 체력 60%(2단계)에서 최대 150초 돌려 어떤 패턴이 나오는지 · 간격 재기
      boss.hp = boss.maxHp * 0.6; br.shieldDone = true;
      const seen = {}, gaps = []; let lastEnd = -1, prev = null, t = 0;
      for (let i = 0; i < 30 * 150; i++) {
        keep(); boss.hp = Math.max(boss.hp, boss.maxHp * 0.6); T.step(); t += 1 / 30;
        const k = br.act && br.act.k !== "morph" ? br.act.k : null;
        if (k && !prev) { seen[k] = (seen[k] || 0) + 1; if (lastEnd >= 0) gaps.push(t - lastEnd); }
        if (!k && prev) lastEnd = t;
        prev = k;
        if (tier !== "normal" && seen.cross && (tier !== "hell" || seen.bloom) && gaps.length >= 4) break;
        if (tier === "normal" && gaps.length >= 5) break;
      }
      const gap = gaps.length ? gaps.slice().sort((a, b) => a - b)[gaps.length >> 1] : 0;   // 가운데 값 (멀리 있던 첫 간격 하나가 평균을 흔든다)
      T.gap = T.gap || {}; T.gap[tier] = gap;
      chk(gaps.length >= 3, `${tier}: 2단계 패턴 사이 평균 ${gap.toFixed(2)}초 (배율 ${pat}) · 나온 패턴 ${JSON.stringify(seen)}`);
      if (tier === "hard") chk(seen.cross > 0 && T.gap.hard < T.gap.normal * 0.95, `하드: 십자 포화가 실제로 발동 · 간격 ${T.gap.normal.toFixed(2)} → ${T.gap.hard.toFixed(2)}초`);
      if (tier === "hell") chk(seen.cross > 0 && seen.bloom > 0 && T.gap.hell < T.gap.hard, `헬: 십자 포화·탄막 고리 발동 · 간격 ${T.gap.hard.toFixed(2)} → ${T.gap.hell.toFixed(2)}초`);
      if (tier !== "normal") {
        // 십자 포화 맞는지 / 피할 수 있는지: 광선 위에 서 있으면 맞고, 예고 동안 사이로 비키면 안 맞는다
        const fire = (dodge) => {
          if (br.act) br._endAct(); if (br.act2) br._endAct2();
          me.invulnerable = false; me.spawnGodT = 0; me.dodgeT = 0; me.hp = me.maxHp; me.shield = 0;
          const P = br._pos().clone(); const p0 = new V3(P.x + 40, boss.pos.y, P.z);
          const B = g0.session.player.body; B.pos.copy(p0); B.vel.set(0, 0, 0); me.pos.copy(p0);
          br._start("cross"); const A = br.act; let hit = 0, k = A && A.k;
          for (let i = 0; i < 30 * 5 && br.act === A; i++) {
            const h0 = me.hp;
            if (dodge) { const d = new V3().copy(p0).sub(boss.pos); const ang = Math.atan2(d.x, d.z) + Math.PI / 8 * (A.n >= 1 || A.fired ? 1 : 1); const r = Math.hypot(d.x, d.z); const q = new V3(boss.pos.x + Math.sin(ang) * r, p0.y, boss.pos.z + Math.cos(ang) * r); B.pos.copy(q); me.pos.copy(q); } else { B.pos.copy(p0); me.pos.copy(p0); }
            B.vel.set(0, 0, 0); br.moveT = 9;
            br.act.t += 1 / 30; if (br.act.step(1 / 30) === false) br._endAct();
            br.fx.update(1 / 30, (T.ft = (T.ft || 1e6) + 1), c.actors);
            if (me.hp < h0) hit += h0 - me.hp; me.hp = me.maxHp;
          }
          me.invulnerable = true;
          return { k, hit };
        };
        const g0 = window.__game;
        const a = fire(false), d = fire(true);
        chk(a.k === "cross" && a.hit > 0, `${tier}: 십자 포화 — 광선 위에 있으면 맞는다 (피해 ${a.hit.toFixed(0)})`);
        chk(d.hit === 0, `${tier}: 십자 포화 — 예고 동안 광선 사이(22.5°)로 비키면 안 맞는다 (피해 ${d.hit.toFixed(0)})`);
      }
      if (tier === "hell") {
        if (br.act) br._endAct();
        const before = br.fx.projs.filter((p) => p.on).length; br._start("bloom"); const A = br.act; let max = 0;
        for (let i = 0; i < 30 * 5 && br.act === A; i++) { br.act.t += 1 / 30; if (br.act.step(1 / 30) === false) br._endAct(); max = Math.max(max, br.fx.projs.filter((p) => p.on).length); }
        chk(A.k === "bloom" && max - before >= 20, `헬: 탄막 고리 — 빛 구슬 ${max - before}개가 고리로 나간다`);
      }
      // 4·5단계 (하드 4 · 헬 5): 세트 수 · 체력 비율에 따라 단계가 바뀌고 4·5단계 전용 패턴(나선 · 유성)이 돈다
      {
        const want = { normal: 3, hard: 4, hell: 5 }[tier];
        chk(br.sets.length === want, `${tier}: 보스 단계 ${want}개 (세트 ${br.sets.length})`);
        if (tier !== "normal") chk(br.sets[3] && br.sets[3].includes("spiral"), `${tier}: 4단계에 나선 탄막(spiral)`);
        if (tier === "hell") chk(br.sets[4] && br.sets[4].includes("meteor") && br.sets[4].includes("spiral"), "헬: 5단계에 유성 낙하(meteor)");
        if (br.act) br._endAct();
        const fr = tier === "hell" ? [0.7, 0.5, 0.3, 0.1] : tier === "hard" ? [0.6, 0.4, 0.15] : [0.5, 0.2];
        const got = [];
        for (const f of fr) { boss.hp = boss.maxHp * f; for (let i = 0; i < 6; i++) T.step(); got.push(br.st); }
        chk(got.join() === (tier === "hell" ? "2,3,4,5" : tier === "hard" ? "2,3,4" : "2,3"), `${tier}: 체력 ${fr.map((x) => x * 100 + "%").join("·")} → 단계 ${got.join(",")}`);
        if (tier !== "normal") {
          const ks = tier === "hell" ? ["spiral", "meteor"] : ["spiral"];
          for (const k of ks) {
            if (br.act) br._endAct(); if (br.act2) br._endAct2();
            me.invulnerable = true; const before = br.fx.projs.filter((q) => q.on).length; let max = 0;
            br._start(k); const A = br.act; let n = 0;
            for (let i = 0; i < 30 * 9 && br.act === A; i++) { br.act.t += 1 / 30; if (br.act.step(1 / 30) === false) br._endAct(); br.fx.update(1 / 30, (T.ft = (T.ft || 1e6) + 1), c.actors); max = Math.max(max, br.fx.projs.filter((q) => q.on).length); n++; }
            chk(A && A.k === k && n > 20 && (k === "meteor" || max - before >= 10), `${tier}: ${k} 발동 · ${n}프레임${k === "spiral" ? ` · 구슬 ${max - before}개` : ""}`);
          }
        }
      }
      // 약점·히트 판정 구조는 그대로: 부위(약점) 수가 일반과 같다
      const parts = br.T && br.T.P ? br.T.P.list.length : -1;
      T.parts = T.parts || {}; T.parts[tier] = `${boss.name}|${parts}|${boss.radius && boss.radius.toFixed(1)}`;
      if (tier !== "normal") chk(T.parts[tier] === T.parts.normal, `${tier}: 보스 약점·크기 구조는 일반과 같다 (${T.parts[tier]})`);
      return T.flush();
    }, tier));
    if (tier !== "normal") {
      // 십자 포화 예고 장면
      await page.evaluate((tier) => {
        const g = window.__game, s = g.session, m = s.mode, br = m.brains.find((q) => q.a.stBoss), THREE = T.THREE, me = m.me;
        if (br.act) br._endAct();
        const P = br._pos(), B = s.player.body; B.pos.set(P.x + 55, P.y + 16, P.z + 20); B.vel.set(0, 0, 0);
        B.quat.setFromRotationMatrix(new THREE.Matrix4().lookAt(B.pos, new THREE.Vector3(P.x, P.y + 10, P.z), new THREE.Vector3(0, 1, 0)));
        br._start(tier === "hell" ? "bloom" : "cross");
        for (let i = 0; i < (tier === "hell" ? 62 : 34); i++) { B.pos.set(P.x + 55, P.y + 16, P.z + 20); B.vel.set(0, 0, 0); B.quat.setFromRotationMatrix(new THREE.Matrix4().lookAt(B.pos, new THREE.Vector3(br._pos().x, br._pos().y + 10, br._pos().z), new THREE.Vector3(0, 1, 0))); me.hp = me.maxHp; s.update(1 / 30); }
        s.render();
      }, tier);
      await page.screenshot({ path: path.join(SH, `strike-tier-boss-${tier}.png`) });
    }
  }

  // 4) 통신: 화자 · 한 줄씩 · 대기열 · 끄기 · 글자 수
  say(await page.evaluate(async () => {
    const { R, C, CM, SY, chk } = T; T.clear(); C.settings.hud.comms = true;
    // 자료 검사: 진영마다 15미션 시작·끝 줄, 화자는 아군 인물만, 한 줄 길이
    const ally = new Set(["서하린", "윤채아", "진세라", "유리", "아샤", "모아"]); let n = 0, long = [], bad = [];
    const each = (camp, L) => { for (const x of [].concat(L || [])) { if (typeof x !== "string") continue; n++; const [r, t] = x.split("|"); const who = CM.SPEAKERS[camp][r]; if (!ally.has(who) || !SY.CAST[who]) bad.push(x); if (t.replace("{n}", "").length > 28) long.push(`${t}(${t.length})`); } };
    const walk = (camp, o) => { if (typeof o === "string" || Array.isArray(o) && typeof o[0] === "string") return each(camp, o); if (o && typeof o === "object") for (const v of Object.values(o)) walk(camp, v); };
    for (const camp of ["earth", "machine", "ail"]) { walk(camp, CM.COMMS[camp]); chk(CM.COMMS[camp].m.length === 30 && CM.COMMS[camp].m.every((m) => m.s.length >= 1 && m.s.length <= 2 && m.e), `${camp}: 15미션 모두 시작 1~2줄 · 끝 1줄`); }
    chk(!bad.length, `화자는 모두 아군 스토리 인물 (${n}줄) ${bad.join(" / ")}`);
    chk(!long.length, `한 줄 28자 이하 ${long.join(" / ")}`);
    { // 이야기 줄기: 미션마다 구역 사이 이야기(i)가 단계 수-1 개 (각 1~2줄) · 같은 줄 반복 없음 · 하드/헬 묶음 줄
      const { OPS } = await import("/js/modes/strike.js"), seen = new Map(), dup = [], miss = [];
      const add = (camp, x, w) => { for (const l of [].concat(x)) { if (seen.has(l)) dup.push(`${l} (${seen.get(l)} · ${w})`); seen.set(l, w); } };
      for (const camp of ["earth", "machine", "ail"]) {
        CM.COMMS[camp].m.forEach((m, k) => {
          const N = OPS[k].stages; if (!m.i || m.i.length !== N - 1 || m.i.some((b) => b.length < 1 || b.length > 2)) miss.push(`${camp} ${k + 1}: 이야기 ${m.i && m.i.length}/${N - 1}`);
          add(camp, m.s, `${k + 1}시작`); add(camp, m.e, `${k + 1}끝`); (m.i || []).forEach((b, j) => add(camp, b, `${k + 1}-${j + 1}`)); if (m.b) add(camp, m.b, `${k + 1}보스`);
        });
        for (const t of ["hard", "hell"]) for (const bd of ["A", "B", "C", "D"]) { const x = CM.COMMS[camp][t].x[bd]; if (!x || x.length !== 2) miss.push(`${camp} ${t} ${bd}`); else add(camp, x, `${t}${bd}`); }
      }
      chk(!miss.length, `이야기 줄기: 45미션 모두 구역 사이 이야기 (단계 수 - 1) · 하드/헬 묶음 줄 ${miss.join(" / ")}`);
      chk(!dup.length, `이야기 줄 중복 없음 ${dup.join(" / ")}`);
    }
    const sp = Object.values(CM.SPEAKERS).map((s) => `${s.c}·${s.o}`);
    chk(new Set(Object.values(CM.SPEAKERS).flatMap((s) => [s.c, s.o])).size === 6, `진영마다 지휘·관제가 다르다: ${sp.join(" / ")}`);
    for (const camp of ["earth", "machine", "ail"]) for (const t of ["hard", "hell"]) { let ok = true; for (let i = 1; i <= 30; i++) { const s = CM.storyLines(camp, t, i, "start"), e = CM.storyLines(camp, t, i, "clear"); if (s.length !== 1 || e.length !== 1 || !s[0] || !e[0] || (s[0] === CM.COMMS[camp].m[i - 1].s[0]) !== (i > 15 && i < 30)) ok = false; } chk(ok, `${camp} ${t}: 30미션 시작·끝 변주 줄`); }
    // 표시
    const m = T.run("earth", "normal"), cm = m.comms, s = window.__game.session;
    chk(!!cm && !s.cfg.radio, "진영 진행: 통신 줄 사용 · 아래쪽 사령부 무전 패널은 쓰지 않는다");
    T.step(60);
    chk(cm.cur && cm.cur.who === "서하린" && cm.cur.text === "오메가는 끝났는데 저놈들은 안 멈췄어.", `미션 시작: "${cm.cur && cm.cur.who} — ${cm.cur && cm.cur.text}"`);
    chk(cm.q.length === 1 && cm.q[0].who === "윤채아", "둘째 줄(윤채아)은 대기열에서 기다린다 — 한 번에 한 줄");
    return T.flush();
  }));
  await page.evaluate(() => { window.__game.session.render(); });
  await page.screenshot({ path: path.join(SH, "strike-tier-comms-start.png") });
  say(await page.evaluate(() => {
    const { C, CM, chk } = T, m = window.__game.session.mode, cm = m.comms, h = window.__game.session.hud;
    const r = cm.rect, L = h.L;
    chk(r && r.x >= 0 && r.y < h.H * 0.45 && r.x + r.w < L.cx - 40 * h.u && r.w <= 245 && r.h <= 80, `자리: 왼쪽 홀로그램 패널 (x ${Math.round(r.x)}~${Math.round(r.x + r.w)}, y ${Math.round(r.y)}~${Math.round(r.y + r.h)} / 화면 ${h.W}x${h.H}) — 가운데·아래와 겹치지 않는다`);
    { const el = document.getElementById("holo"), f = el && el.querySelector(".hf"), cs = el && getComputedStyle(el), fr = f && f.getBoundingClientRect();
      chk(el && el.querySelector(".hn").textContent === cm.cur.who && el.querySelector(".ht").textContent === cm.cur.text && /harin_normal\.webp/.test(f.style.backgroundImage) && fr.width > 30, `홀로그램: 얼굴(전신 그림을 CSS 배경으로 자름 ${Math.round(fr && fr.width)}px) + 이름 + 말`);
      chk(cs && cs.animationName === "none" && getComputedStyle(el, "::after").animationName === "none", "홀로그램: 애니메이션 없음 (스캔라인 고정)");
      const dz = document.querySelector("#touch .b-dodge"), d0 = dz && dz.getBoundingClientRect(), hr = el.getBoundingClientRect();
      chk(!d0 || !d0.width || d0.bottom <= hr.top || d0.left >= hr.right, `홀로그램이 회피 버튼(기본 자리)과 겹치지 않는다 (버튼 아래 ${d0 ? Math.round(d0.bottom) : "-"} ≤ 패널 위 ${Math.round(hr.top)})`); }
    T.step(Math.ceil((CM.SHOW + CM.GAP) * 30) + 3);
    chk(cm.cur && cm.cur.who === "윤채아", `${CM.SHOW}초 뒤 다음 줄: "${cm.cur && cm.cur.who} — ${cm.cur && cm.cur.text}"`);
    const t0 = cm.log[0].at, t1 = cm.log[1].at;
    chk(t1 - t0 >= CM.SHOW && t1 - t0 < CM.SHOW + 0.6, `줄 사이 ${(t1 - t0).toFixed(2)}초 (표시 ${CM.SHOW}초 + 틈)`);
    // 사건 줄: 진입 · 경보 · 매복 · 보스 · 목숨 · 다음 구역
    T.step(100); cm.q.length = 0; cm.cur = null;
    const evs = [["enter", { type: "infil" }], ["alarm", {}], ["ambush", {}], ["boss", {}], ["order", { type: "fight", name: "천변" }], ["life", {}]];
    const got = evs.map(([e, o]) => cm.ev(e, o));
    chk(got.slice(0, 4).every(Boolean), "사건(구역 진입·경보·매복·보스)마다 한 줄씩 들어간다");
    chk(cm.q.length <= CM.QMAX, `대기열은 최대 ${CM.QMAX}줄 (지금 ${cm.q.length})`);
    chk(!cm.ev("alarm"), "같은 사건(경보)은 잇달아 되풀이하지 않는다");
    const n0 = cm.log.length; T.step(Math.ceil((CM.SHOW + CM.GAP) * 30 * 2.2));
    const two = cm.log.slice(n0);
    chk(two.length >= 2 && two.every((x, i) => !i || x.at - two[i - 1].at >= CM.SHOW), `대기열에서 차례로: ${two.map((x) => x.text).join(" → ")}`);
    cm.q.length = 0; cm.cur = null; cm.ev("order", { type: "fight", name: "천변" }); T.step(12);
    chk(cm.cur && /천변/.test(cm.cur.text), `다음 구역 한 줄: "${cm.cur && cm.cur.text}"`);
    // 오래 기다린 줄은 버린다
    cm.q.length = 0; cm.cur = null; cm.push("o|시험 줄", { ttl: 0.5 }); cm.push("o|앞 줄", { front: true }); T.step(Math.ceil((CM.SHOW + CM.GAP) * 30) + 20);
    chk(!cm.log.some((x) => x.text === "시험 줄"), "제때 못 나간 줄(유효 0.5초)은 버린다");
    // 끄기
    C.settings.hud.comms = false; cm.q.length = 0; cm.cur = null;
    const off = cm.ev("boss") || cm.ev("start") || cm.push("o|꺼진 줄"); T.step(40);
    chk(!off && !cm.cur && !cm.q.length, "설정(HUD 항목 '작전 통신 문구')을 끄면 아무 줄도 뜨지 않는다");
    chk(C.HUD_ITEMS.some((x) => x[0] === "comms") && C.DEFAULTS.hud.comms === true, "설정 화면 HUD 항목에 토글 '작전 통신 문구' (기본 켜짐)");
    C.settings.hud.comms = true;
    return T.flush();
  }));
  // 실제 흐름에서 뜨는지: 구역 진입 · 보스
  say(await page.evaluate(() => {
    const { chk } = T, m = T.run("ail", "normal"), cm = m.comms;
    T.step(20); m._launch(); T.step(Math.ceil(30 * 11));
    const L = cm.log.map((x) => `${x.who}:${x.text}`);
    chk(cm.log.length >= 3 && cm.log[0].who === "아샤" && cm.log.some((x) => x.who === "모아"), `에일 미션 1 흐름: ${L.join(" → ")}`);
    cm.q.length = 0; cm.cur = null; const B = m._spawnBoss("twin", true, true); m._push(B); for (let i = 0; i < 300 && m.cut; i++) T.step(); T.step(20);
    chk(cm.cur || cm.log.length > L.length, `보스 등장 줄: "${(cm.cur || cm.log[cm.log.length - 1]).text}"`);
    return T.flush();
  }));
  await page.evaluate(() => { const s = window.__game.session; s.render(); });
  await page.screenshot({ path: path.join(SH, "strike-tier-comms-boss.png") });

  // 5) 보상: 포인트·훈장 배율 · 상위 등급 확률 · 완주 전용 외형
  say(await page.evaluate(() => {
    const { R, C, GP, GR, chk } = T; T.clear();
    for (const c of ["earth", "machine", "ail"]) { C.records[`strikeCampOp:${c}`] = 15; C.records[`strikeCampOp:${c}:hard`] = 14; }
    const pts = (tier, n = 5) => { const r = GP.onResult({ mode: "strike", variant: "strike" }, { win: true, stars: 3, strikeOp: n, strikeWin: true, strikeFirst: false, strikeTier: tier, strike: { op: n, tier } }); return r.lines.find((l) => /미션 5/.test(l.label)).value; };
    const pn = pts("normal"), ph = pts("hard"), px = pts("hell");
    chk(pn === "+450P" && ph === "+675P" && px === "+990P", `미션 5 승리 포인트: 일반 ${pn} · 하드 ${ph} · 헬 ${px}`);
    const L = (tier) => GR.dropLuck({ mode: "strike", variant: "strike", op: 5, difficulty: "normal" }, { stars: 3, strikeTier: tier, strike: { op: 5, tier } });
    const w = (tier) => GR.partDropWeights(L(tier)), lw = (tier) => GR.dropWeights(L(tier));
    chk(L("hard") > L("normal") && L("hell") > L("hard"), `보상 운: 일반 ${L("normal").toFixed(2)} · 하드 ${L("hard").toFixed(2)} · 헬 ${L("hell").toFixed(2)}`);
    const pc = (x) => (x * 100).toFixed(1) + "%";
    chk(w("hell")[4] > w("hard")[4] && w("hard")[4] > w("normal")[4] && w("hell")[3] > w("normal")[3], `파츠 영웅/전설 확률: 일반 ${pc(w("normal")[3])}/${pc(w("normal")[4])} · 하드 ${pc(w("hard")[3])}/${pc(w("hard")[4])} · 헬 ${pc(w("hell")[3])}/${pc(w("hell")[4])}`);
    chk(lw("hell")[4] > lw("normal")[4], `외형 전설 확률: 일반 ${pc(lw("normal")[4])} · 하드 ${pc(lw("hard")[4])} · 헬 ${pc(lw("hell")[4])}`);
    // 훈장: 미션 5 (기본 2)
    const medal = (tier) => { R.saveRun("earth", { m: 5, pts: 0, up: {}, lives: 5, cont: 0 }, tier); if (tier !== "normal") C.records[`strikeCampOp:earth${tier === "normal" ? "" : ":" + tier}`] = 14; else C.records["strikeCampOp:earth"] = 15; if (tier === "hell") C.records["strikeCampOp:earth:hard"] = 15; const m0 = GP.medals(); T.run("earth", tier); T.win(); return GP.medals() - m0; };
    C.records["strikeCampOp:earth:hell"] = 14;
    const mn = medal("normal"), mh = medal("hard"), mx = medal("hell");
    chk(mn === 2 && mh === 3 && mx === 4, `미션 5 훈장(첫 승리 아님): 일반 ${mn} · 하드 ${mh} · 헬 ${mx}`);
    // 전용 외형: 하드 15 완주 → 꼬리빛, 헬 15 완주 → 스킨 (진영마다)
    const names = [];
    for (const camp of ["earth", "machine", "ail"]) for (const tier of ["hard", "hell"]) {
      const G = GP.STRIKE_GIFTS[`${camp}:${tier}`];
      C.records[`strikeCampOp:${camp}:hard`] = tier === "hard" ? 29 : 30; if (tier === "hell") C.records[`strikeCampOp:${camp}:hell`] = 29;
      R.saveRun(camp, { m: 30, pts: 0, up: {}, lives: 5, cont: 0 }, tier);
      const had = GP.owns(G.kind, G.v), pool0 = [0, 1, 2, 3, 4].flatMap((g) => GP.dropPool(g)).some((x) => x.kind === G.kind && x.v === G.v), buy0 = GP.buy(G.kind, G.v);
      const m = T.run(camp, tier), r = T.win();
      const card = r.reward && (r.reward.drops || []).find((d) => d.gift);
      names.push(`${camp} ${tier}: ${G.kind === "trail" ? "꼬리빛" : "스킨"} 「${G.name}」`);
      chk(!had && !pool0 && !buy0 && GP.owns(G.kind, G.v) && r.strikeGift && r.strikeGift.v === G.v && card && card.v === G.v && R.campDone(camp, tier) === 30, `${camp} ${tier} 완주 → 전용 ${G.kind} 「${G.name}」 지급 (그 전에는 없음 · 뽑기에 안 나옴 · 살 수 없음) + 보상 카드`);
      if (tier === "hard") chk(R.tierOpen(camp, "hell"), `${camp} 하드 완주 → 헬 열림`);
    }
    // 다시 깨도 중복 지급 없음
    R.saveRun("earth", { m: 30, pts: 0, up: {}, lives: 5, cont: 0 }, "hell"); T.run("earth", "hell"); const r2 = T.win();
    chk(!r2.strikeGift, "이미 받은 전용 외형은 다시 주지 않는다");
    // 일반 완주에는 전용 외형 없음
    R.saveRun("earth", { m: 30, pts: 0, up: {}, lives: 5, cont: 0 }); T.run("earth", "normal"); chk(!T.win().strikeGift, "일반 완주에는 전용 외형이 없다");
    T.names = names;
    return T.flush();
  }));
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(SH, "strike-tier-reward.png") });

  // 6) 메뉴: 난이도 탭 (잠금 · 고르기 · 진행 따로)
  say(await page.evaluate(async () => {
    const { R, C, chk } = T, g = window.__game; T.clear();
    if (g.session) { g.session.dispose(); g.session = null; } g.state = "menu";
    C.records["strikeCampOp:earth"] = 15; R.saveRun("earth", { m: 3, pts: 500, up: {}, lives: 6, cont: 0 }, "hard");
    Object.assign(g.ui.sel, { mode: "survival", svType: "strike", variant: "strike", camp: "earth", tier: "normal", party: "solo" });
    g.ui.show("setup");
    const q = (s) => [...g.ui.root.querySelectorAll(s)];
    let tabs = q(".hseg[aria-label=\"난이도\"] button");
    chk(tabs.length === 3 && tabs.map((b) => b.textContent.trim()).join() === "일반,하드,헬", "돌파 작전 화면 머리줄에 난이도 탭 일반 · 하드 · 헬");
    chk(!tabs[0].disabled && !tabs[1].disabled && tabs[2].disabled && !!tabs[2].querySelector(".dlock") && tabs[0].classList.contains("on"), "지구: 일반(고름) · 하드(열림) · 헬(자물쇠)");
    chk(q(".hhead .hseg").length === 2 && q(".hhead .hseg")[1].textContent.includes("혼자"), "혼자/협동 전환은 그대로 (난이도 탭과 나란히)");
    const hr = g.ui.root.querySelector(".hhead").getBoundingClientRect(), tr = q(".hhead .hseg").map((e) => e.getBoundingClientRect()), h1 = g.ui.root.querySelector(".hhead h2").getBoundingClientRect();
    const r1 = document.createRange(); r1.selectNodeContents(g.ui.root.querySelector(".hhead h2")); const tw = r1.getBoundingClientRect();
    chk(tr[0].right <= tr[1].left + 1 && tr[1].right <= hr.right + 1 && tw.right <= tr[0].left, `머리줄 안에서 겹치지 않는다 (제목 ~${Math.round(tw.right)} · 난이도 ${Math.round(tr[0].left)}~${Math.round(tr[0].right)} · 인원 ${Math.round(tr[1].left)}~${Math.round(tr[1].right)} / ${innerWidth})`);
    tabs[1].click(); tabs = q(".hseg[aria-label=\"난이도\"] button");
    chk(g.ui.sel.tier === "hard" && tabs[1].classList.contains("on"), "하드 탭을 누르면 하드로");
    const sub = q(".lst .hcard")[0].textContent;
    chk(/2 \/ 30/.test(sub) && /이어하기/.test(g.ui.root.querySelector(".startbar").textContent), `타일·단추가 하드 진행을 보여 준다 (${sub.trim()})`);
    q('.lst .hcard')[1].click();
    chk(g.ui.sel.camp === "machine" && g.ui._stier() === "normal" && q(".hseg[aria-label=\"난이도\"] button")[1].disabled, "기계제국(하드 잠김)을 고르면 일반으로 돌아가고 하드 탭은 자물쇠");
    q('.lst .hcard')[0].click(); q(".hseg[aria-label=\"난이도\"] button")[1].click();
    return T.flush();
  }));
  await page.screenshot({ path: path.join(SH, "strike-tier-menu.png") });
  say(await page.evaluate(async () => {
    const { R, chk } = T, g = window.__game;
    g.ui.root.querySelector('.startbar [data-a="start"]').click();
    for (let i = 0; i < 50 && !g.session; i++) await new Promise((r) => setTimeout(r, 100));
    const s = g.session, m = s && s.mode;
    chk(m && m.tier.id === "hard" && m.op.n === 3 && s.cfg.tier === "hard", `이어하기 → 하드 미션 3으로 출격 (${m && m.title})`);
    if (g.session) { g.quit ? g.quit() : (g.session.dispose(), g.session = null); }
    return T.flush();
  }));

  // 7) 작전 구도(장벽): 3진영 × 15 = 45작전 모두 — 구역 순서(외곽 → 중심부) · 장벽이 실제로 막는지(충돌) · 갇히지 않는지 · 해제 조건 → 부드러운 소멸 → 다음 구역 → 끝까지
  //    (스테이지마다: 장벽 종류·반지름 · 재출격 자리 바깥 · 목표가 열린 자리 · 벽에 부딪혀 안 들어가지지 · 해제 뒤 충돌 상자 정리 · 구역 진입 → 교전 → 확보 → 다음 단계)
  const onlyOp = ((process.argv.find((a) => a.startsWith("--ops=")) || "").split("=")[1] || "").split(",").filter(Boolean).map(Number);
  const flows = [];
  for (const camp of ["earth", "machine", "ail"]) {
    const res = await page.evaluate(async ([camp, only]) => {
      const { R, chk } = T, g = window.__game, THREE = await import("/vendor/three.module.min.js"), V3 = THREE.Vector3, out = [];
      T.clear();
      for (let op = 1; op <= R.RUN_N; op++) {
        if (only.length && !only.includes(op)) continue;
        R.saveRun(camp, { m: op, pts: 2000, up: {}, lives: 5, cont: 0 });
        const m = T.run(camp, "normal"), s = m.s, me = m.me, B = s.player.body, w = s.world, col = w.col, bad = [], flow = [];
        const step = (n = 1) => { for (let i = 0; i < n; i++) { me.hp = me.maxHp; s.update(1 / 30); } };
        const tp = (p, up = 0) => { B.pos.set(p.x, p.y + up, p.z); B.vel.set(0, 0, 0); };
        const kill = (a) => { if (a.alive) { a.remoteKill = true; m.combat.kill(a, null); } };
        const kindsSeen = [];
        for (let si = 0; si < m.N; si++) {
          const zn = m.zones && m.st.zi !== undefined ? m.zones[m.st.zi].name : m.st.name, b = m.bar;
          // 줄거리(strikezones.js)대로: 구역 이름 · 임무 · 경유 · 장벽은 줄거리가 정한 단계에만
          const PLm = await import("/js/modes/strikezones.js"), PL = PLm.plotOf(camp, op), sp = PL && !m.st.last ? PL.st[si] : null;
          if (!PL) bad.push("줄거리 없음");
          else if (sp) {
            if (zn !== sp.z) bad.push(`스테이지 ${si + 1}: 구역 ${zn} ≠ 줄거리 ${sp.z}`);
            if (m.st.type !== sp.t) bad.push(`스테이지 ${si + 1}(${zn}): 임무 ${m.st.type} ≠ 줄거리 ${sp.t}`);
            for (const v of sp.v || []) if (!(m.st.via && m.st.via.some((i) => m.zones[i].name === v))) bad.push(`스테이지 ${si + 1}: 경유 ${v} 없음`);
            if (sp.v && !m.wps.some((q) => q.nm)) bad.push(`스테이지 ${si + 1}: 경유 경로점 없음`);
            if (!!sp.bar !== !!b && !(sp.bar && m.barSkip)) bad.push(`스테이지 ${si + 1}: 장벽 ${b ? b.kind : "없음"} ≠ 줄거리 ${sp.bar || "없음"}`);
            if (sp.bar && b && b.kind !== sp.bar && !(sp.bar === "vent" && b.kind === "shield")) bad.push(`스테이지 ${si + 1}: 장벽 종류 ${b.kind} ≠ ${sp.bar}`);
            if (!!sp.evt !== !!m.evt && !(sp.evt && !m.evt)) bad.push(`스테이지 ${si + 1}: 사건 ${m.evt ? m.evt.kind : "없음"} ≠ ${sp.evt || "없음"}`);
            if (sp.bar && !b) bad.push(`스테이지 ${si + 1}(${zn}) 줄거리의 장벽이 안 섬 (${m.barSkip || "?"})`);
          } else if (PL && m.st.last) { if (!!PL.fb !== !!b && !(PL.fb && m.barSkip)) bad.push(`최종전 장벽 ${b ? b.kind : "없음"} ≠ 줄거리 ${PL.fb || "없음"}`); }
          if (si === 0) { if (b) bad.push("첫 구역에 장벽이 있다"); }
          else if (!b) { /* 줄거리가 장벽을 정하지 않은 단계 */ }
          else {
            kindsSeen.push(b.kind);
            const C = b.C, dMe = Math.hypot(me.pos.x - C.x, me.pos.z - C.z), dSp = Math.hypot(m.sp.pos.x - C.x, m.sp.pos.z - C.z);
            if (!(dMe > b.R + 12)) bad.push(`스테이지 ${si + 1}: 조종사가 장벽 안/가까이 (${Math.round(dMe)} ≤ ${Math.round(b.R)}+12)`);
            if (!(dSp > b.R + 12)) bad.push(`스테이지 ${si + 1}: 재출격 자리가 장벽 안 (${Math.round(dSp)})`);
            if (!m.gateBlocked()) bad.push("gateBlocked 가 거짓");
            for (const p of b.pts || []) { if ((() => { const h = col.hitBy(p, 3); return h === true || (h && !h.owner); })() || (b.kind !== "vent" && Math.hypot(p.x - C.x, p.z - C.z) < b.R + 2)) bad.push(`스테이지 ${si + 1}: 목표 자리가 막혔거나 장벽 안`); }
            const o = m.missionObjective({}); if (!o || !o.label) bad.push(`스테이지 ${si + 1}: 이동 단계 목표 표시 없음`);
            if (!/\d|출입구|%/.test(m._objText())) bad.push(`스테이지 ${si + 1}: 목표 글자 ${m._objText()}`);
            // 물리: 벽 쪽(출입구 반대편)에서 중심으로 날아 들어가 본다 → 벽에 막혀야
            const aw = b.kind === "vent" ? b.gapA + Math.PI : b.a0, from = new V3(C.x + Math.cos(aw) * (b.R + 22), 0, C.z + Math.sin(aw) * (b.R + 22));
            from.y = w.h(from.x, from.z) + 16; let minD = 1e9;
            tp(from);
            for (let i = 0; i < 70; i++) { const d = new V3(C.x - B.pos.x, 0, C.z - B.pos.z).normalize(); B.vel.set(d.x * 38, 0, d.z * 38); step(); minD = Math.min(minD, Math.hypot(B.pos.x - C.x, B.pos.z - C.z)); }
            if (!(minD > b.R - 5)) bad.push(`스테이지 ${si + 1} ${b.kind}: 벽을 통과함 (중심까지 ${Math.round(minD)}m < 반지름 ${Math.round(b.R)})`);
            if (m.phase !== "rest" || m.si !== si) bad.push(`스테이지 ${si + 1}: 장벽이 막은 채 시작됨`);
            // 중심에 순간 이동해도(벽 안) 장벽이 풀리기 전엔 시작하지 않는다 (출입구는 안에 들면 풀리니 제외)
            if (b.kind !== "vent") { m.agHit = true; tp(C, 14); step(40); if (m.phase !== "rest") bad.push(`스테이지 ${si + 1}: 장벽이 안 풀렸는데 교전이 시작됨`); m.agHit = false; }
            // 해제
            if (b.kind === "shield" || b.kind === "battery" || b.kind === "hack") {
              if (b.kind === "hack" && (b.orb || b.prog !== undefined || !b.objs.length)) bad.push("hack 장벽이 아직 머물기형이다 (orb/prog/목표 없음)");
              tp(from); for (const a of b.objs) if (!a.alive) bad.push("목표가 이미 죽어 있다"); for (const a of b.objs) m.combat.damage(a, 1e7, me, a.pos); step(2);
            } else {
              const ang = b.gapA, out0 = new V3(C.x + Math.cos(ang) * (b.R + 30), 0, C.z + Math.sin(ang) * (b.R + 30)); out0.y = b.gp.y; tp(out0);
              for (let i = 0; i < 90 && !b.open; i++) { const d = new V3(C.x - B.pos.x, 0, C.z - B.pos.z).normalize(); B.vel.set(d.x * 30, 0, d.z * 30); step(); }
              if (!b.open) bad.push(`출입구를 날아 들어갈 수 없음 (막힘)`);
            }
            const opened = b.open;
            if (!opened) bad.push(`스테이지 ${si + 1} ${b.kind}: 해제되지 않음`);
            // 부드러운 소멸: 해제 뒤 곧바로 모두 사라지지 않고 서서히 (0.3초 넘게)
            const mt = m.bar && m.bar.mats[0], o0 = mt ? mt.userData.o : 1, sm = [];
            for (const n of [6, 12, 12]) { step(n); sm.push(m.bar && m.bar.mats[0] ? m.bar.mats[0].opacity : 0); }
            if (!mt || !(sm[0] < o0 && sm[0] > sm[1] && sm[1] > sm[2] && sm[2] > 0)) bad.push(`소멸이 부드럽지 않다 (${o0.toFixed(3)} → ${sm.map((x) => x.toFixed(3)).join(" → ")})`);
            step(70);
            if (m.bar) bad.push("해제 2.3초 뒤에도 장벽이 남음");
            if (col.dyn.some((c) => c.tag === "barrier" && !c.off)) bad.push("장벽 충돌 상자가 남음");
          }
          // 구역에 들어서 교전 시작
          const T0 = m.target.clone(); tp(T0, 10); let n = 0; while (m.phase === "rest" && n++ < 90) { tp(T0, 10); step(); }
          if (m.phase !== "fight") { bad.push(`스테이지 ${si + 1}: 구역에 들어서도 시작 안 됨`); break; }
          // 체류형(빛 고리·구체 안에 머무르기) 없음: 진행 고리·구체·기둥이 없고, 문은 제어반 파괴, 정찰·구출은 목표물 파괴
          { const mx = m.mx; if (mx) {
            if (mx.orbs || mx.ring || mx.col) bad.push(`${m.st.type}: 체류형 표시(orbs/ring/col)가 남음`);
            if (mx.doors && mx.doors.some((d) => d.orb || d.how !== "destroy")) bad.push("방화문에 머물기형이 남음");
            if (mx.k === "recon" || mx.k === "rescue") { if (!mx.parts || mx.parts.length !== 3 || mx.parts.some((a) => !a.alive)) bad.push(`${mx.k}: 부술 목표 3기가 아님`); }
          } if (m.evt && (m.evt.orb || m.evt.prog !== undefined)) bad.push("구역 사건에 머물기형이 남음"); }
          flow.push(`${zn}[${m.st.type}]${b ? `·장벽:${b.kind}` : ""}${m.evt ? `·${m.evt.kind}` : ""}`);
          if (m.mx && m.mx.xk && !m.st.last) { const h = m._devHud(), ob = m.missionObjective({}); if (!h || !h.sub) bad.push(`${m.st.type}: HUD 글자 없음`); if (!ob && m.st.type !== "chase") bad.push(`${m.st.type}: 목표 표시 없음`); }
          if (m.st.last || m.st.surfA) { if (!m.list.some((a) => a.alive)) bad.push("마지막 단계에 적이 없음"); break; }
          for (const a of m.list) kill(a); for (const a of m.extras) kill(a); for (const q of m.evt && m.evt.local || []) kill(q);
          m._cleared(); step(4);
          if (m.si !== si + 1) { bad.push(`스테이지가 넘어가지 않음 si=${m.si}`); break; }
        }
        flow.push(`${m.N}단계`);
        out.push({ camp, op, map: s.map.id, ok: !bad.length, bad, flow: flow.join(" → ") });
      }
      return out;
    }, [camp, onlyOp]);
    flows.push(...res);
  }
  for (const f of flows) { console.log(`${f.ok ? "✓" : "✗"} ${f.camp} 미션 ${f.op} (${f.map}): ${f.flow}${f.ok ? "" : "\n    " + f.bad.join("\n    ")}`); if (!f.ok) fails++; }
  console.log(`작전 구도 ${flows.filter((f) => f.ok).length}/${flows.length}개 작전: 장벽 → 해제 → 다음 구역 → 최종 단계 진행`);
  if (!onlyOp.length) { if (flows.length !== 45) { console.log("✗ 45작전이 아님"); fails++; } }

  console.log("전용 보상:", (await page.evaluate(() => T.names)).join(" · "));
  if (errs.length) { console.log("page errors:\n" + errs.slice(0, 8).join("\n")); fails += errs.length; }
  console.log(fails ? `strike-tier-check: 실패 ${fails}건` : "strike-tier-check: all ok");
  await b.close();
  process.exit(fails ? 1 : 0);
})();
