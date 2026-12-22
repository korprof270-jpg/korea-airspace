// 돌파 작전 장치 임무 시험: 맵마다 장치 구역을 하나씩 골라 임무를 강제로 열고, 순간 이동·표적 격파로 끝까지 진행해 본다
//  방어 임무(장치 사수 hold · 거점 방어 seize): 시간으로 확보(점수 목표를 막아 둠) · 구역을 비우면 시간이 멈추는지 · 점수로 먼저 확보(+보너스)
//  + 작전 하나를 끝까지 돌려 다음 구역이 늘 이웃(비행로로 이어진 곳)에서만 골리는지 본다
//  + 스테이지 시작(V1.9x~ 미리 배치): 스테이지를 정하는 순간 첫 파가 구역에 놓여 있고(이동 단계에는 잠잠 — 쏘지 않는다), 순간 이동·자동 시작 없이
//    미리 놓인 적에게 교전 거리(m.agR) 안으로 다가가 발견하거나 구역(반경 m.enterR) 안에 들어서야 시작하는지 · 멀리 처진 윙맨이 따라붙는지 · 업그레이드 창(혼자)이 열려 있는 동안 시간이 멈추는지
//  사용: node tools/dev/strike-play.cjs [맵 ...] [--shots]   (--shots: 임무마다 스크린샷을 scratch 폴더에)
//  작전 15단계(V1.85~): 기본맵 id 는 기본맵에서 하는 작전 13~15로, 지역 맵 id(city_r1 등)는 그 묶음의 작전으로 시험한다 (OPN)
const { chromium } = require("playwright");
const args = process.argv.slice(2), SHOTS = args.includes("--shots"), maps = args.filter((a) => !a.startsWith("--"));
// --only=구역1,구역2 : 그 장치 구역 임무만 (뒤의 폴백·시작 흐름·작전 경로 검사는 건너뜀) — 같은 시험을 여러 번 돌릴 때
const ONLY = ((args.find((a) => a.startsWith("--only=")) || "").slice(7) || "").split(",").filter(Boolean);
const OUT = process.env.SHOT_DIR || ".";
const XK = ["breach", "collapse", "train"];   // 실내 장치 임무(strikeindoor.js): 진행 도중 장면을 찍는다
// 맵 id → 그 맵이 실제로 불려 오는 작전 묶음 (maps/stagevar.js OP_GROUPS 와 같게). k: 1 = 묶음 첫 작전 · 3 = 셋째(없으면 끝) · 8 = 묶음 마지막(최종전)
const GROUPS = { r1: [1, 5], r2: [6, 7], r3: [8, 12], base: [13, 15] };
const OPN = (id, k) => { const m = /_(r\d+)$/.exec(id), [a, b] = GROUPS[(m && m[1]) || "base"] || GROUPS.base; return k >= 8 ? b : Math.min(b, a + k - 1); };
(async () => {
  const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  const page = await b.newPage({ viewport: { width: 960, height: 540 } });
  const errs = []; page.on("pageerror", (e) => errs.push(e.message + " " + (e.stack || "").split("\n")[1]));
  await page.goto(`http://localhost:${process.env.PORT || 8765}/index.html`);
  await page.waitForFunction(() => !!window.__game, null, { timeout: 30000 });
  await page.evaluate(() => { window.__game.frame = () => {}; window.__game.ui.hide(); });
  let fails = 0;
  // 0) 옛 화물 운반(carry)이 어느 맵에도 남지 않았는지 + 모르는 종류는 안전하게 바뀌는지
  {
    const r = await page.evaluate(async () => {
      const Z = await import("/js/modes/strikezones.js"), M = await import("/js/modes/strikemissions.js"), all = Z.DEVS || {}, left = [], cnt = {};
      for (const [map, t] of Object.entries(all)) for (const [zn, d] of Object.entries(t)) { cnt[d.k] = (cnt[d.k] || 0) + 1; if (d.k === "carry" || d.pick || d.drop || !M.DEV_KINDS.includes(d.k)) left.push(`${map}/${zn}(${d.k})`); if (!(Z.ZONES[map] || []).some((z) => z.name === zn)) left.push(`${map}/${zn}: 구역 이름이 없음`); }
      return { left, cnt, maps: Object.keys(all).length, mt: Object.keys(M.MT_DEV || {}) };
    });
    console.log(`[DEVS] 맵 ${r.maps}개 · 종류별 ${JSON.stringify(r.cnt)} · MT_DEV ${r.mt.join(",")} · ${r.left.length ? "✗ carry/모르는 종류 남음: " + r.left.join(", ") : "✓ carry 없음"}`);
    if (r.left.length || r.mt.includes("carry")) fails++;
  }
  for (const id of maps.length ? maps : ["city", "canyon", "ailsea"]) {
    await page.evaluate((o) => { window.__ops = o; }, { o1: OPN(id, 1), o3: OPN(id, 3), o8: OPN(id, 8) });
    console.log(`[${id}] 작전 ${OPN(id, 1)}·${OPN(id, 3)}·${OPN(id, 8)}`);
    // 1) 장치 임무 강제 진행
    const kinds = await page.evaluate(async (id) => {
      const { ZONES } = await import("/js/modes/strikezones.js");
      return (ZONES[id] || []).filter((z) => z.dev).map((z) => z.name);
    }, id);
    for (const zn of kinds) {
      if (ONLY.length && !ONLY.includes(zn)) continue;
      const r = await page.evaluate(async ([id, zn, shots]) => {
        const g = window.__game, { Session } = await import("/js/session.js"), { zoneGoal } = await import("/js/modes/strikezones.js"), THREE = await import("/vendor/three.module.min.js");
        // 본진·출발 자리(작전마다 다름)에 따라 빠지는 구역이 있으니, 셋째 작전에서 빠지면 첫 작전으로 다시
        let s = null;
        for (const op of [window.__ops.o3, window.__ops.o1]) {
          if (g.session) { g.session.dispose(); g.session = null; }
          s = g.session = new Session(g, { mode: "strike", map: id, op, difficulty: "normal" }); g.state = "play";
          for (let i = 0; i < 400 && s.mode.state !== "run"; i++) s.update(1 / 30);
          if (s.mode.zones.some((z) => z.name === zn)) break;
        }
        const m = s.mode, me = m.me, log = [];
        // 스크린샷용: 몸을 P 에 두고 T 를 바라본 채 한 프레임 → 그리기 (이 뒤로 그리지 않으므로 화면에 남는다)
        const look = (P, T) => { const B = s.player.body; for (let i = 0; i < 3; i++) { B.pos.copy(P); B.vel.set(0, 0, 0); B.quat.setFromRotationMatrix(new THREE.Matrix4().lookAt(B.pos, T, new THREE.Vector3(0, 1, 0))); me.hp = me.maxHp; s.update(1 / 30); } s.render(); };
        const step = (n = 1, dt = 1 / 30) => { for (let i = 0; i < n; i++) s.update(dt); };
        for (let i = 0; i < 400 && m.state !== "run"; i++) step();
        const zi = m.zones.findIndex((z) => z.name === zn);
        if (zi < 0) return { skip: `${zn}: 이 맵 돌파 작전에서 빠진 구역` };
        const z = m.zones[zi], k = z.dev.k;
        // 1번 스테이지를 끝낸 것으로 하고 2번 스테이지로 이 구역을 강제로 연다
        m.phase = "rest";
        m.optsFor = 1; m.opts = [{ type: k, pos: m._gs(z.x, z.z, 25, 8).clone(), name: z.name, zi, goal: zoneGoal(z, k), dev: z.dev }]; m.pickIdx[1] = 0;
        m.cur = m.home.clone(); m.si = 0; m.st = Object.assign({}, m.st, { zi: undefined }); m._go(1);
        log.push(`이동 경로 꺾은 점 ${m.wps.length}개`);
        const tp = (p, up = 0) => { const B = s.player.body; B.pos.set(p.x, p.y + up, p.z); B.vel.set(0, 0, 0); };
        const snap = async (tag) => { if (!shots) return; s.render(); await new Promise((r) => setTimeout(r, 50)); window.__shotTag = tag; };
        // 미리 배치: 이동 단계인데 구역에 첫 파(임무 장치·지키는 적)가 이미 놓여 있다
        const pre0 = m.list.filter((a) => a.alive).length;
        if (m.phase !== "rest" || !pre0 || !m.mx) return { err: `스테이지를 정했는데 미리 놓인 적·장치가 없다 (phase ${m.phase}, 적 ${pre0}, mx ${!!m.mx})`, log };
        // 자동 시작 없음: 6초 기다려도 이동 단계 (잠잠한 적은 쏘지 않는다) → 구역 가장자리 안쪽으로 날아 들어가면 시작 (순간 이동 없음)
        //  단, 미리 놓인 적이 교전 거리(agR) 안으로 스스로 다가와 보이면 시작해도 정상 — 그보다 멀리서 시작되면 오류
        const nearE = () => { let d = 1e9; for (const a of m.list) if (a.alive) d = Math.min(d, m._apos(a).distanceTo(me.pos)); return d; };
        let hurt = 0, dAuto = -1;
        for (let i = 0; i < 180 && m.phase === "rest"; i++) { hurt += me.maxHp - me.hp; me.hp = me.maxHp; const d = nearE(); step(); if (m.phase !== "rest") dAuto = d; }
        if (hurt > 0) return { err: `교전 전인데 미리 놓인 적에게 맞았다 (피해 ${hurt.toFixed(0)})`, log };
        if (m.phase !== "rest" && dAuto > m.agR + 25) return { err: `교전 거리(${Math.round(m.agR)}m) 밖(${Math.round(dAuto)}m)에서 저절로 시작됨 (phase ${m.phase})`, log };
        const auto = m.phase !== "rest";
        const ent = m.target.clone().addScaledVector(m.axis, -(m.enterR - 8)); ent.y = Math.max(m.target.y, m.s.world.h(ent.x, ent.z)) + 25;
        let nIn = 0; while (m.phase === "rest" && nIn++ < 60) { tp(ent); step(); }
        step(2);   // 시작 직후 임무 첫 틱(연쇄 순서 잠금 등)
        const dStart = Math.hypot(me.pos.x - m.target.x, me.pos.z - m.target.z);
        log.push(`미리 놓인 적·장치 ${pre0} (교전 거리 ${Math.round(m.agR)}m) · ` + (auto ? `6초 대기 중 적이 ${Math.round(dAuto)}m 까지 다가와 발견 → 시작` : `6초 대기: 시작 안 됨 · 맞지 않음 · 구역 반경 ${Math.round(m.enterR)}m 안(중심까지 ${Math.round(dStart)}m)에 들어서자 ${nIn}프레임 만에 시작`));
        if (m.phase !== "fight" || !m.mx) return { err: `구역에 들어갔는데 임무가 시작되지 않음 (phase ${m.phase})`, log };
        const mx = m.mx, sub = () => m._devHud().sub;
        const plProjS = (p) => { const P = mx.pl ? mx.pl.P : [], S = mx.pl ? mx.pl.S : []; let bs = 0, bd = 1e18; for (let i = 1; i < P.length; i++) { const ax = P[i - 1].x, az = P[i - 1].z, dx = P[i].x - ax, dz = P[i].z - az, L2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((p.x - ax) * dx + (p.z - az) * dz) / L2)), d = (p.x - ax - dx * t) ** 2 + (p.z - az - dz * t) ** 2; if (d < bd) { bd = d; bs = S[i - 1] + t * Math.sqrt(L2); } } return bs; };
        log.push(`시작: ${sub()}`);
        let shot = null;
        // 시험 중 격추 방지·잡몹 정리 (임무 장치 — 약점·제어반·코어·잔해 벽·열차 차량 — 은 남긴다)
        const keep = () => { me.hp = me.maxHp; for (const a of m.list) if (a.alive && !a.wp && !a.isPlayer && !a.xcore && !a.bar && a.car === undefined) { a.remoteKill = true; m.combat.kill(a, null); } };
        if (k === "destroy" || k === "chain") {
          const parts = mx.parts.slice();
          if (k === "chain") {
            const hp = parts[1].hp; m.combat.damage(parts[1], 9999, me, parts[1].pos); log.push(`순서 밖 2번을 쏨 → ${parts[1].alive && parts[1].hp === hp ? "막힘(정상)" : "맞음(오류)"}`);
            if (!parts[1].alive) return { err: "연쇄: 순서 밖 표적이 맞았다", log };
          }
          tp(parts[0].pos, 8); keep(); step(2);
          if (shots) { m.s.camera.position.set(parts[0].pos.x + 20, parts[0].pos.y + 10, parts[0].pos.z + 20); s.render(); shot = "cap"; }
          for (const a of parts) { tp(a.pos, 8); keep(); step(2); m.combat.damage(a, 1e6, me, a.pos); step(2); log.push(`${a.name} 격파 → ${sub()}`); }
        } else if (k === "hold") {
          return { def: true, k };   // 방어 임무: 아래 defRun 으로 따로 본다
        } else if (k === "breach") {
          // 방화문 돌파: 문이 차례로만 열리는지 · 닫힌 문은 충돌체 · 제어반 보호막 · 갇힘 방지 · 마지막 문 뒤 코어
          const D = mx.doors, dyn = m.s.world.col.dyn;
          log.push(`문 ${D.length}개 (${D.map((d) => d.how).join(" → ")}) · 코어 보호막 ${mx.core.invulnerable ? "켜짐" : "꺼짐(오류)"} · 맨 처음 문 충돌체 ${dyn.includes(D[0].c) && !D[0].c.off ? "켜짐" : "없음(오류)"}`);
          if (!dyn.includes(D[0].c) || D[0].c.off || !mx.core.invulnerable) return { err: "문 충돌체/코어 보호막이 없다", log, k };
          m.combat.damage(mx.core, 1e6, me, mx.core.pos); step(2);
          if (!mx.core.alive) return { err: "보호막 코어가 맞았다", log, k };
          if (m.tight && D[1]) {   // 갇힘 방지: 닫힌 문 0·1 사이에 두면 2.5초 뒤 문 0 앞으로
            const q = D[0].p.clone().lerp(D[1].p, 0.5); q.y = D[0].f + 6; let n = 0; const B = s.player.body;
            tp(q); while (n++ < 150) { me.hp = me.maxHp; B.vel.set(0, 0, 0); step(); if (Math.hypot(B.pos.x - q.x, B.pos.z - q.z) > 4) break; }
            const side = B.pos.clone().sub(D[0].p).dot(D[0].n);
            log.push(`닫힌 문 1·2 사이에 둠 → ${(n / 30).toFixed(1)}초 뒤 ${side < 0 ? "문 1 앞으로 옮겨짐(정상)" : "그대로(오류)"}`);
            if (side >= 0) return { err: "갇힘 방지가 안 됨", log, k };
          }
          for (let i = 0; i < D.length; i++) {
            const dr = D[i];
            if (mx.di !== i) return { err: `문 순서가 어긋남 (di ${mx.di}, 기대 ${i})`, log, k };
            if (D[i + 1] && (D[i + 1].st !== "shut" || D[i + 1].c.off)) return { err: `문 ${i + 2}가 먼저 열려 있다`, log, k };
            const t0 = mx.t, front = dr.p.clone().addScaledVector(dr.n, -10); front.y = dr.f + 6;
            if (dr.how === "destroy") {
              const sh = dr.panel.invulnerable;
              tp(dr.pnl, 2); step(2); m.combat.damage(dr.panel, 1e6, me, dr.panel.pos); step(2);
              log.push(`문 ${i + 1} 제어반: 방의 적이 살아 있을 때 보호막 ${sh ? "켜짐" : "꺼짐"} · 쏘니 ${dr.panel.alive ? "막힘" : "부서짐"}`);
              keep(); step(3); if (dr.panel.alive) m.combat.damage(dr.panel, 1e6, me, dr.panel.pos);
            } else if (dr.how === "hold") {
              let n = 0; while (dr.st === "shut" && n++ < 30 * 20) { tp(dr.pnl, 1); keep(); step(); }
              log.push(`문 ${i + 1} 해킹: 제어반 곁 ${(n / 30).toFixed(1)}초`);
            } else {
              let n = 0; while (dr.st === "shut" && n++ < 30 * 30) { tp(front); keep(); step(); }
              log.push(`문 ${i + 1} 개방 사수: 문 앞 ${(n / 30).toFixed(1)}초`);
            }
            let n = 0; while (dr.st !== "open" && n++ < 150) { keep(); step(); if (i === 0 && shots && n === 24) { const T = dr.p.clone().setY(dr.f + dr.o.h * 0.5), P = T.clone().addScaledVector(dr.n, -26); P.y = dr.f + Math.min(dr.o.h * 0.6, 8); look(P, T); shot = "cap"; } }
            log.push(`  → 문 ${i + 1} ${dr.st === "open" && dr.c.off ? "열림(충돌체 꺼짐)" : "안 열림(오류)"} · ${sub()} · ${(mx.t - t0).toFixed(1)}초`);
            if (dr.st !== "open") return { err: `문 ${i + 1}이 열리지 않음`, log, k };
            keep(); tp(dr.room.clone().setY(dr.f + 6)); step(2);
          }
          log.push(`코어 보호막 ${mx.core.invulnerable ? "그대로(오류)" : "풀림"}`);
          tp(mx.core.pos, 6); keep(); step(2); m.combat.damage(mx.core, 1e6, me, mx.core.pos); step(3);
        } else if (k === "collapse") {
          // 붕괴 탈출: 표적을 부수면 2단계 · 붕괴에 잡히면 큰 피해 + 전선 앞으로 · 중간 지점 뒤 잡히면 중간 지점으로 · 잔해 벽 · 출구
          for (const a of mx.parts) { tp(a.pos, 8); keep(); step(2); a.shielded = false; a.invulnerable = false; m.combat.damage(a, 1e6, me, a.pos); step(2); }
          log.push(`표적 ${mx.n}개 파괴 → 단계 ${mx.ph} · 잔해 벽 ${mx.bars.length}개 ${mx.bars.every((b) => b.model.visible && !b.collider.off) ? "나타남(충돌체 켜짐)" : "안 나타남(오류)"} · 길 ${Math.round(mx.pl.L)}m`);
          if (mx.ph !== 2) return { err: "붕괴가 시작되지 않음", log, k };
          const pl = mx.pl, at = (sv) => { const P = pl.P, S = pl.S; let i = 1; while (i < S.length - 1 && S[i] < sv) i++; const t = Math.max(0, Math.min(1, (sv - S[i - 1]) / (S[i] - S[i - 1] || 1))); return P[i - 1].clone().lerp(P[i], t); };
          // (1) 출발점에 그대로 있으면 붕괴에 잡힌다
          let n = 0, hp0 = 0; while (!mx.caught && n++ < 30 * 30) { me.hp = me.maxHp; hp0 = me.hp; tp(at(2)); step(); }
          const s1 = mx.sMe;
          log.push(`출발점에 머묾 → ${(n / 30).toFixed(1)}초 뒤 붕괴에 휩쓸림 · 체력 ${Math.round(me.hp)}/${Math.round(hp0)} · 전선 ${Math.round(mx.fs)}m · 옮겨진 자리 ${Math.round(plProjS(me.pos))}m (${me.alive ? "살아 있음" : "격추(오류)"}) · ${sub()}`);
          if (!mx.caught || !me.alive || me.hp > hp0 * 0.7) return { err: "붕괴에 잡혀도 피해/이동이 없다", log, k };
          void s1;
          // (2) 길을 따라 날아간다 (초당 ~24m). 잔해 벽은 부수고 지나간다
          let sv = plProjS(me.pos), shotDone = false, guard = 0;
          while (m.phase === "fight" && guard++ < 30 * 120) {
            me.hp = me.maxHp;
            const bar = mx.bars.find((b) => b.alive && Math.abs(plProjS(b.pos) - sv) < 6);
            if (bar) { log.push(`${bar.name}: 길을 막음(충돌체 ${bar.collider.off ? "꺼짐" : "켜짐"}) → 부숨`); m.combat.damage(bar, 1e6, me, bar.pos); step(1); if (bar.collider.off !== true) return { err: "잔해 벽 충돌체가 남음", log, k }; }
            sv = Math.min(pl.L, sv + 0.8); tp(at(sv)); keep(); step();
            if (shots && !shotDone && mx.fs > 40 && sv - mx.fs > 36) { shotDone = true; const F = at(mx.fs), A = at(mx.fs + 30); look(A, F.clone().setY(F.y - 1)); shot = "cap"; tp(at(sv)); }
            // (3) 둘째 중간 지점을 지난 뒤 붕괴 뒤로 되돌아가면 → 그 중간 지점으로
            if (mx.cpi === mx.cpS.length - 1 && !mx.cpTest && mx.cpS[mx.cpi] > mx.fs + 45) {
              mx.cpTest = true; const c0 = mx.caught; let k2 = 0;
              while (mx.caught === c0 && k2++ < 60) { me.hp = me.maxHp; tp(at(Math.max(0, mx.fs - 1))); step(); }
              const ds = Math.abs(plProjS(me.pos) - mx.cpS[mx.cpi]);
              log.push(`중간 지점 ${mx.cpi + 1} 통과 뒤 붕괴 뒤로 돌아감 → ${mx.caught > c0 && ds < 3 ? "중간 지점으로 옮겨짐(정상)" : `오류 (휩쓸림 ${mx.caught}, 거리 ${ds.toFixed(1)})`}`);
              if (!(mx.caught > c0 && ds < 3)) return { err: "중간 지점 복귀가 안 됨", log, k };
              sv = plProjS(me.pos);
            }
          }
          log.push(`출구 도착 · 휩쓸림 ${mx.caught}번 · 중간 지점 ${mx.cpi + 1}/${mx.cpS.length} · 임무 ${(mx.t).toFixed(0)}초`);
        } else if (k === "train") {
          // 열차: 맨 뒤 차량만 맞는지 · 차례로 부수기 · 기관차
          const cars = mx.cars;
          log.push(`열차 ${cars.length}량(기관차 + 화차 ${cars.length - 1}, 포탑 화차 ${cars.filter((a) => a.head).length}) · 종점까지 ${Math.round(mx.sEnd - mx.s)}m · 속도 ${mx.V}m/s`);
          step(30 * 4);
          const moved = cars[0].pos.clone();
          for (let i = cars.length - 1; i >= 0; i--) {
            const a = cars[i];
            if (!a.alive) { log.push(`${a.name}: 윙맨이 먼저 부숨`); continue; }
            if (i > 0) { const b = cars[0], h = b.hp; m.combat.damage(b, 1e6, me, b.pos); if (b.hp !== h || !b.alive) return { err: "장갑 닫힌 기관차가 맞았다", log, k }; }
            tp(a.pos, 10); keep(); step(1);
            if (a.invulnerable) return { err: `맨 뒤 차량 ${a.name} 장갑이 안 열림`, log, k };
            m.combat.damage(a, 1e6, me, a.pos); step(2);
            if (i === cars.length - 1 && shots) { const q = cars[2].pos.clone(), d = cars[0].pos.clone().sub(cars[cars.length - 1].pos).setY(0).normalize(), sd = new THREE.Vector3(-d.z, 0, d.x); look(q.clone().addScaledVector(sd, 18).addScaledVector(d, -22).setY(q.y + 6), q); shot = "cap"; }
            log.push(`${a.name} ${a.alive ? "안 부서짐(오류)" : "격파"} → ${sub()}`);
          }
          log.push(`열차가 달린 거리 ${Math.round(moved.distanceTo(cars[0].pos))}m(4초 뒤부터) · 종점 전 격파 ${mx.end ? "아님" : "예"}`);
        }
        step(3);
        const ok = m.phase === "rest";
        log.push(ok ? `확보 → 정비 (ⓟ ${Math.floor(me.aos.pts)})` : `끝나지 않음: phase ${m.phase} · ${sub()}`);
        return { ok, log, k, shot };
      }, [id, zn, SHOTS]);
      if (r.skip) { console.log(`- ${id} ${r.skip}`); continue; }
      if (r.def) {   // 방어 임무: 시간 승리(구역 이탈 멈춤 포함) + 점수 승리
        for (const how of ["time", "score"]) {
          const d = await defRun(page, id, zn, "hold", how);
          if (!d.ok) fails++;
          console.log(`${d.ok ? "✓" : "✗"} ${id} · ${zn} [hold · ${how === "time" ? "시간" : "점수"}] ${d.err || ""}\n    ` + d.log.join("\n    "));
        }
        continue;
      }
      if (r.err || !r.ok) fails++;
      console.log(`${r.ok ? "✓" : "✗"} ${id} · ${zn} [${r.k}] ${r.err || ""}\n    ` + (r.log || []).join("\n    "));
      if (SHOTS && r.shot === "cap" && XK.includes(r.k)) { await page.evaluate(() => { const m = window.__game.session && window.__game.session.mode; if (m && m.shop && m.shop.open) m.shop.close(); }); await page.screenshot({ path: `${OUT}/strike_${id}_${r.k}_run.png` }); continue; }
      if (SHOTS && !XK.includes(r.k)) {   // 임무 시작 직후 장면: 첫 표적(제어점·화물)을 25m 앞에서 바라본다
        await page.evaluate(async ([id, zn]) => {
          const THREE = await import("/vendor/three.module.min.js");
          const g = window.__game, { Session } = await import("/js/session.js"), { zoneGoal } = await import("/js/modes/strikezones.js");
          if (g.session) { g.session.dispose(); g.session = null; }
          const s = (g.session = new Session(g, { mode: "strike", map: id, op: window.__ops.o3, difficulty: "normal" })); g.state = "play";
          const m = s.mode, step = (n = 1) => { for (let i = 0; i < n; i++) s.update(1 / 30); };
          for (let i = 0; i < 400 && m.state !== "run"; i++) step();
          const zi = m.zones.findIndex((z) => z.name === zn);
          if (zi < 0) return;   // 본진 위치(무작위 씨앗)에 따라 이번 세션에서 빠진 구역
          const z = m.zones[zi], k = z.dev.k;
          m.phase = "rest"; m.optsFor = 1; m.opts = [{ type: k, pos: m._gs(z.x, z.z, 25, 8).clone(), name: z.name, zi, goal: zoneGoal(z, k), dev: z.dev }]; m.pickIdx[1] = 0; m.si = 0; m._go(1);
          m._enter(); step(2);
          const mx = m.mx, T = (mx.parts ? mx.parts[0].pos : mx.cargo ? mx.cargo.pos : m._devPts()[0]).clone();
          const B = s.player.body, dir = new THREE.Vector3(T.x - m.target.x, 0, T.z - m.target.z); if (dir.lengthSq() < 1) dir.set(1, 0, 0); dir.normalize();
          const P = T.clone().addScaledVector(dir, -26); P.y = Math.max(T.y + 6, s.world.h(P.x, P.z) + 4);
          for (let i = 0; i < 20; i++) { B.pos.copy(P); B.vel.set(0, 0, 0); B.quat.setFromRotationMatrix(new THREE.Matrix4().lookAt(B.pos, T, new THREE.Vector3(0, 1, 0))); m.me.hp = m.me.maxHp; step(); }
          s.render();
        }, [id, zn]);
        await page.screenshot({ path: `${OUT}/strike_${id}_${r.k}_${kinds.indexOf(zn)}.png` });
      }
    }
    if (ONLY.length) continue;
    // 1b) 거점 방어(seize): seize 가 붙은 첫 구역에서 시간 승리 · 점수 승리
    {
      const zn = await page.evaluate(async (id) => { const { ZONES } = await import("/js/modes/strikezones.js"); const z = (ZONES[id] || []).find((z) => z.t.includes("seize")); return z && z.name; }, id);
      if (zn) for (const how of ["time", "score"]) {
        const d = await defRun(page, id, zn, "seize", how, SHOTS && how === "time");
        if (!d.ok) fails++;
        console.log(`${d.ok ? "✓" : "✗"} ${id} · ${zn} [seize · ${how === "time" ? "시간" : "점수"}] ${d.err || ""}\n    ` + d.log.join("\n    "));
      }
    }
    // 2) 제한 시간 지원(폴백): 첫 장치 구역에서 시간을 넘겨 본다 (방어 임무는 시간 자체가 끝이라 빼고)
    const fb = await page.evaluate(async (id) => {
      const g = window.__game, { Session } = await import("/js/session.js"), { zoneGoal } = await import("/js/modes/strikezones.js");
      if (g.session) { g.session.dispose(); g.session = null; }
      const s = (g.session = new Session(g, { mode: "strike", map: id, op: window.__ops.o1, difficulty: "normal" })); g.state = "play";
      const m = s.mode, step = (n = 1) => { for (let i = 0; i < n; i++) s.update(1 / 30); };
      for (let i = 0; i < 400 && m.state !== "run"; i++) step();
      const out = [];
      for (const z of m.zones.filter((z) => z.dev && z.dev.k !== "hold")) {
        const zi = m.zones.indexOf(z), k = z.dev.k;
        if (m.shop) m.shop.close();   // 확보 뒤 열린 업그레이드 창은 시간을 멈춘다
        m.phase = "rest"; m.optsFor = 1; m.opts = [{ type: k, pos: m._gs(z.x, z.z, 25, 8).clone(), name: z.name, zi, goal: zoneGoal(z, k), dev: z.dev }]; m.pickIdx[1] = 0; m.si = 0; m._go(1);
        m._enter(); step(2); m.mx.t = m.mx.tmax + 1;
        let n = 0; while (m.phase === "fight" && n++ < 1800) { m.me.hp = m.me.maxHp; step(); }
        out.push(`${z.name}[${k}] ${m.phase === "rest" ? "지원으로 끝남" : "안 끝남"}(${(n / 30).toFixed(1)}초)`);
      }
      return out;
    }, id);
    console.log("  폴백: " + fb.join(" · "));
    if (fb.some((x) => x.includes("안 끝남"))) fails++;
    // 2a) 장갑 열차를 놓치면: 종점에 멈춰 서고(모든 차량 장갑 열림) 수비대가 붙는다 — 그래도 부수면 끝 (막힘 없음)
    const esc = await page.evaluate(async (id) => {
      const g = window.__game, { Session } = await import("/js/session.js"), { zoneGoal } = await import("/js/modes/strikezones.js");
      if (g.session) { g.session.dispose(); g.session = null; }
      const s = (g.session = new Session(g, { mode: "strike", map: id, op: window.__ops.o3, difficulty: "normal" })); g.state = "play";
      const m = s.mode, step = (n = 1) => { for (let i = 0; i < n; i++) s.update(1 / 30); }, out = [];
      for (let i = 0; i < 400 && m.state !== "run"; i++) step();
      for (const z of m.zones.filter((z) => z.dev && z.dev.k === "train")) {
        if (m.shop) m.shop.close();
        const zi = m.zones.indexOf(z);
        m.phase = "rest"; m.optsFor = 1; m.opts = [{ type: "train", pos: m._gs(z.x, z.z, 25, 8).clone(), name: z.name, zi, goal: zoneGoal(z, "train"), dev: z.dev }]; m.pickIdx[1] = 0; m.si = 0; m._go(1);
        m._enter(); step(2);
        const mx = m.mx, n0 = m.list.filter((a) => a.alive).length; mx.s = mx.sEnd - 3;
        let n = 0; while (!mx.end && n++ < 300) { m.me.hp = m.me.maxHp; step(); }
        step(30 * 3);
        const al = mx.cars.filter((a) => a.alive), open = al.every((a) => !a.invulnerable), n1 = m.list.filter((a) => a.alive).length;
        const d = mx.cars[0].pos.distanceTo(mx.endP), hud = m._devHud().sub;
        for (const a of al) m.combat.damage(a, 1e6, m.me, a.pos);
        step(4);
        out.push(`${z.name}: 종점 ${mx.end ? "도착·멈춤" : "못 감(오류)"}(기관차-종점 ${d.toFixed(0)}m) · 장갑 ${open ? "모두 열림" : "닫힘(오류)"} · 적 ${n0} → ${n1}(수비대) · HUD "${hud}" · 남은 차량 부숨 → ${m.phase === "rest" ? "확보" : "안 끝남(오류)"}`);
      }
      return out;
    }, id);
    for (const x of esc) { const bad = x.includes("오류"); if (bad) fails++; console.log(`  ${bad ? "✗" : "✓"} 열차 놓침: ${x}`); }
    // 2b) 스테이지 시작 흐름: 첫 파는 미리 놓여 있고(잠잠), 출발 기지에서 날아가 교전 거리 안에서 발견하거나 구역에 들어서면 시작 · 확보 → 업그레이드 창(혼자: 시간 멈춤) → 닫고 다음 구역으로 다가가면 시작
    const flow = await page.evaluate(async (id) => {
      const g = window.__game, { Session } = await import("/js/session.js");
      if (g.session) { g.session.dispose(); g.session = null; }
      const s = (g.session = new Session(g, { mode: "strike", map: id, op: window.__ops.o3, difficulty: "normal" })); g.state = "play";
      const m = s.mode, me = m.me, B = s.player.body, step = (n = 1) => { for (let i = 0; i < n; i++) s.update(1 / 30); }, log = [];
      const tp = (p) => { B.pos.copy(p); B.vel.set(0, 0, 0); };
      for (let i = 0; i < 400 && m.state !== "run"; i++) step();
      const wing = () => m.combat.actors.filter((a) => a.kind === "bot" && a.team === 0 && a.ai && a.ai.leader === me);
      // 구역 쪽 (비행로를 따라) 가장자리 밖/안 자리
      const edge = (d) => { const T = m.target, from = m.wps && m.wps.length > 1 ? m.wps[m.wps.length - 2] : m.home, v = { x: from.x - T.x, z: from.z - T.z }, L = Math.hypot(v.x, v.z) || 1; const x = T.x + v.x / L * d, z = T.z + v.z / L * d; return { x, y: Math.max(T.y, s.world.h(x, z)) + 30, z, clone() { return this; } }; };
      const fly = (d, n) => { for (let i = 0; i < n && m.phase === "rest"; i++) { tp(edge(d)); me.hp = me.maxHp; step(); } };
      const nearE = () => { let d = 1e9; for (const a of m.list) if (a.alive) d = Math.min(d, m._apos(a).distanceTo(me.pos)); return d; };
      const dz = () => Math.hypot(me.pos.x - m.target.x, me.pos.z - m.target.z);
      // 그대로 기다린다: 미리 놓인 적은 쏘지 않고, 교전 거리(agR)보다 멀리서는 시작되지 않는다 (적이 스스로 agR 안으로 와 보이면 시작해도 정상)
      const wait = (frames) => { let hurt = 0, far = false; for (let i = 0; i < frames && m.phase === "rest"; i++) { hurt += me.maxHp - me.hp; me.hp = me.maxHp; B.vel.set(0, 0, 0); const d = nearE(), z = dz(); step(); if (m.phase !== "rest" && d > m.agR + 25 && z > m.enterR + 10) far = true; } return { hurt, far, ph: m.phase }; };
      // 길을 따라 구역으로 다가간다 (구역 중심에서 d0 → 0, 6m 씩): 시작된 순간의 구역 중심까지 거리 · 가장 가까운 적까지 거리
      const approach = (d0) => { for (let d = d0; d >= 0 && m.phase === "rest"; d -= 6) { tp(edge(d)); me.hp = me.maxHp; step(3); } return { dT: Math.round(dz()), dE: Math.round(nearE()) }; };
      const pre1 = m.list.filter((a) => a.alive).length, ag1 = Math.round(m.agR);
      const w1 = wait(300);
      const dHome = Math.hypot(me.pos.x - m.home.x, me.pos.z - m.home.z), lab = m.phase === "rest" ? m.missionObjective({}) : null;
      log.push(`첫 스테이지: 미리 놓인 적 ${pre1}기(교전 거리 ${ag1}m) · 출발 기지 근처(${Math.round(dHome)}m)에서 10초 대기 → ${w1.ph}${w1.ph === "rest" ? " (자동 시작 없음)" : " (적이 다가와 발견)"} · 맞은 피해 ${w1.hurt.toFixed(0)}${lab ? ` · 안내 "${lab.label}"` : ""} · 구역 반경 ${Math.round(m.enterR)}m`);
      let ok = pre1 > 0 && !w1.far && w1.hurt === 0 && dHome < 60;
      const far0 = Math.max(m.enterR + 12, Math.min(420, Math.round(dz())));
      if (m.phase === "rest") { tp(edge(far0 + 150)); step(2); }   // 처진 윙맨 확인용: 멀리서 다시 다가간다
      const a1 = approach(far0 + 150);
      const wd = wing().map((a) => Math.round(a.pos.distanceTo(me.pos)));
      log.push(`구역으로 접근: 중심까지 ${a1.dT}m(진입 반경 ${Math.round(m.enterR)}m) · 가장 가까운 적 ${a1.dE}m 에서 ${m.phase} · 멀리 처졌던 윙맨이 따라붙음: ${wd.join("/")}m`);
      ok = ok && m.phase === "fight" && (a1.dE <= ag1 + 25 || a1.dT <= m.enterR) && wd.length === 3 && wd.every((d) => d < 230)   // 220m 넘게 처지면 뒤로 옮겨 오므로 그 안이면 정상;
      step(30);
      for (const a of m.list) if (a.alive) { a.remoteKill = true; m.combat.kill(a, null); }
      m._cleared();
      // 업그레이드 창은 저절로 열리지 않는다 (사용자 결정) → ⓟ 판을 누른 것처럼 직접 열고, 열린 동안 시간이 멈추는지 본다
      const si = m.si, auto = !!(m.shop && m.shop.open);
      step(2); if (m.shop) m.shop.show();
      const open = !!(m.shop && m.shop.open), r0 = m.restAge;
      step(90);
      log.push(`확보 → 다음 스테이지 ${si + 1} (${m.st.name}) · 업그레이드 창 저절로 ${auto ? "열림 ✗" : "안 열림"} · 눌러서 ${open ? "열림" : "안 열림"} · 창이 열린 3초 동안 시간 ${r0.toFixed(2)} → ${m.restAge.toFixed(2)}`);
      ok = ok && !auto && open && m.phase === "rest" && Math.abs(m.restAge - r0) < 1e-6;
      const pre2 = m.list.filter((a) => a.alive).length, ag2 = Math.round(m.agR), d2 = Math.round(nearE());
      m.shop.close(); const w2 = wait(150);
      const a2 = approach(Math.round(dz()));
      fly(m.enterR - 6, 40);
      log.push(`다음 구역: 미리 놓인 적 ${pre2}기 (가장 가까운 ${d2}m · 교전 거리 ${ag2}m) · 창을 닫고 5초 그대로 → ${w2.ph} · 맞은 피해 ${w2.hurt.toFixed(0)} · 다가가자 중심까지 ${a2.dT}m · 적 ${a2.dE}m 에서 스테이지 ${m.si + 1} ${m.phase}`);
      ok = ok && pre2 > 0 && !w2.far && w2.hurt === 0 && m.phase === "fight" && m.si === si;
      return { ok, log };
    }, id);
    console.log(`  ${flow.ok ? "✓" : "✗"} 시작 흐름:\n    ` + flow.log.join("\n    "));
    if (!flow.ok) fails++;
    // 3) 작전 전체: 다음 구역이 이웃에서만
    const chain = await page.evaluate(async (id) => {
      const g = window.__game, { Session } = await import("/js/session.js"), res = [];
      for (let run = 0; run < 6; run++) {
        if (g.session) { g.session.dispose(); g.session = null; }
        const s = (g.session = new Session(g, { mode: "strike", map: id, op: window.__ops.o8, difficulty: "normal" })); g.state = "play";
        const m = s.mode, step = (n = 1) => { for (let i = 0; i < n; i++) s.update(1 / 30); };
        for (let i = 0; i < 400 && m.state !== "run"; i++) step();
        m.seed = 1000 + run * 7919;
        m.usedZ.clear(); m.si = -1; m.st = null; m.cur = m.home.clone(); m._go(0);
        const names = [], bad = [];
        let prev = -1;
        for (let si = 0; si < m.N - 1; si++) {
          const zi = m.st.zi; names.push(`${m.zones[zi].name}(${m.st.type})`);
          if (prev >= 0 && !m.route.links[prev].has(zi)) { const left = [...m.route.links[prev]].filter((j) => !m.usedZ.has(j) || j === zi); bad.push(`${m.zones[prev].name}→${m.zones[zi].name}${left.length > 1 ? " (이웃 아님!)" : " (이웃 소진 → 가까운 곳)"}`); }
          prev = zi;
          m._enter(); m._cleared(); m.me.hp = m.me.maxHp; step(2);
          if (m.si !== si + 1) { bad.push(`스테이지가 넘어가지 않음 si=${m.si}`); break; }
        }
        res.push(`  ${names.join(" → ")} → 요새${bad.length ? "   ※ " + bad.join(", ") : ""}`);
      }
      return res;
    }, id);
    console.log(`  작전 경로(작전 ${OPN(id, 8)}, 씨앗 6개):\n` + chain.join("\n"));
    if (chain.some((x) => x.includes("이웃 아님"))) fails++;
  }
  console.log(`\n실패 ${fails}건 · ` + (errs.length ? `페이지 오류 ${errs.length}: ${errs.slice(0, 4).join(" | ")}` : "페이지 오류 없음"));
  await b.close();
})();

// 방어 임무 하나를 강제로 열어 끝까지: how "time" = 점수 목표를 막아 두고 시간으로 (도중에 구역을 비워 멈춤 확인) · "score" = 다가오는 적을 내가 격추해 점수로
async function defRun(page, id, zn, k, how, shot) {
  const r = await page.evaluate(async ([id, zn, k, how, shot]) => {
    const g = window.__game, { Session } = await import("/js/session.js"), { zoneGoal } = await import("/js/modes/strikezones.js");
    if (g.session) { g.session.dispose(); g.session = null; }
    const s = (g.session = new Session(g, { mode: "strike", map: id, op: window.__ops.o3, difficulty: "normal" })); g.state = "play";
    const m = s.mode, me = m.me, log = [], step = (n = 1) => { for (let i = 0; i < n; i++) s.update(1 / 30); };
    for (let i = 0; i < 400 && m.state !== "run"; i++) step();
    const zi = m.zones.findIndex((z) => z.name === zn);
    if (zi < 0) return { ok: true, log: [`${zn}: 이 맵 돌파 작전에서 빠진 구역 — 건너뜀`] };
    const z = m.zones[zi];
    m.phase = "rest"; m.optsFor = 1; m.opts = [{ type: k, pos: m._gs(z.x, z.z, 25, 8).clone(), name: z.name, zi, goal: zoneGoal(z, k), dev: k === "hold" ? z.dev : null }]; m.pickIdx[1] = 0;
    m.cur = m.home.clone(); m.si = 0; m.st = Object.assign({}, m.st, { zi: undefined }); m._go(1);
    const B = s.player.body, C = m.target, tp = (p, up = 0) => { B.pos.set(p.x, p.y + up, p.z); B.vel.set(0, 0, 0); };
    for (let i = 0; i < 60 && m.phase === "rest"; i++) { tp(C, 8); step(); }   // 구역 한가운데로 들어가 바로 시작
    const mx = m.mx;
    if (m.phase !== "fight" || !mx || !mx.def) return { ok: false, err: `방어 임무가 시작되지 않음 (phase ${m.phase})`, log };
    const pts0 = me.aos.pts;
    log.push(`시작: ${m._devHud().sub} · 방어 구역 ${Math.round(mx.SL)}m · 무전 "${(s.cfg.radio || []).slice(-2).map((x) => x[2]).join(" / ")}"`);
    const hover = () => { me.hp = me.maxHp; tp(C, 14); };
    let n = 0, near20 = -1, far = -1;
    if (how === "time") {
      mx.need = 9999;   // 점수로는 못 끝나게
      while (m.phase === "fight" && n++ < 30 * 200) {
        // 20~32초: 구역을 크게 벗어나 본다 (6초 뒤 멈춰야)
        if (n > 600 && n <= 960) { me.hp = me.maxHp; tp(C.clone().add({ x: mx.SL + 90, y: 0, z: 0 }).setY(s.world.h(C.x + mx.SL + 90, C.z) + 30)); if (n === 601) far = mx.hold; if (n === 960) log.push(`구역 밖 12초: 버틴 시간 ${far.toFixed(1)} → ${mx.hold.toFixed(1)}초 (멈춤 ${mx.paused ? "예" : "아니오"}) · HUD "${m._devHud().hint}"`); }
        else hover();
        if (n === 590) { const al = m.list.filter((a) => a.alive), inn = al.filter((a) => Math.hypot(a.pos.x - C.x, a.pos.z - C.z) < mx.SL + 30); near20 = inn.length; log.push(`20초: 살아 있는 적 ${al.length} 중 구역 근처 ${inn.length} · 증원 ${m.rfN}회 · 점수 ${mx.score}`); }
        if (shot && n === 360) { s.render(); }
        step();
        if (shot && n === 360) break;
      }
      if (shot) return { ok: true, log, shot: true };
      if (n > 960 && far >= 0 && mx.hold - far > 0) { /* 멈춤 뒤 다시 흘렀다 */ }
      const ok = m.phase === "rest" && mx.win === "time" && far >= 0;
      log.push(`${ok ? "시간으로 확보" : "끝나지 않음/잘못된 승리"}: ${(n / 30).toFixed(1)}초 (목표 ${mx.T}초 + 이탈 멈춤) · win=${mx.win} · ⓟ +${Math.floor(me.aos.pts - pts0)}`);
      return { ok, log };
    } else {
      while (m.phase === "fight" && n++ < 30 * 200) {
        hover(); step();
        if (n % 15 === 0) { const a = m.list.filter((a) => a.alive && !a.invulnerable).sort((x, y) => x.pos.distanceTo(me.pos) - y.pos.distanceTo(me.pos))[0]; if (a) m.combat.damage(a, 1e6, me, a.pos); }   // 0.5초마다 가장 가까운 적을 격추
      }
      const ok = m.phase === "rest" && mx.win === "score" && mx.hold < mx.T;
      log.push(`${ok ? "점수로 확보" : "끝나지 않음/잘못된 승리"}: ${(n / 30).toFixed(1)}초 · 점수 ${mx.score}/${mx.need} · 시간 ${mx.hold.toFixed(1)}/${mx.T} · win=${mx.win} · ⓟ +${Math.floor(me.aos.pts - pts0)} (보너스 포함)`);
      return { ok, log };
    }
  }, [id, zn, k, how, !!shot]);
  if (r.shot) await page.screenshot({ path: `${process.env.SHOT_DIR || "."}/strike_${id}_def_${k}.png` });
  return r;
}
