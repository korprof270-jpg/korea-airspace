// 돌파 작전 맵 기믹 · 침투 규칙 검사 (modes/strikegimmick.js · modes/strikeinfil.js)
//  1) 맵마다 구역을 모두 훑어 기믹 자리를 놓아 본다 — 종류·수, 구조물 속에 묻힌 것(✗), 같은 씨앗이면 같은 자리인지
//  2) 교전 구역 하나를 실제로 열고 보스를 불러 종류마다 한 번씩 써 본다:
//     무너뜨리기(손상 단계 → 쓰러짐 → 보스 피해·휘청임 · 선 충돌체 꺼짐/누운 충돌체) · 포탑 · EMP(실드 꺼짐·약점·받는 피해) · 방벽(탄 막힘)
//     · 연료 탱크 · 분출구 · 고압선(보스·나 피해) · 수리대(회복·충전량) · 연막(적이 나를 놓침) · 엄폐 블록
//  3) 침투 구역: 천장·원뿔(실내: 레이저 선) → 잠깐 걸림(미터만) → 작은 증원 → 전면 경보(적 수·구성) → 숨으면 내려감 → 들키지 않고 확보(보너스)
//  사용: node tools/dev/gimmick-check.cjs [맵 ...] [--noshots]    (기본: city canyon factory island city_r2)   dev 서버 http://localhost:8765
//  스크린샷: tools/dev/shots/gimmick-*.png (HUD 포함)
const { chromium } = require("playwright");
const path = require("path");
const args = process.argv.slice(2), SHOTS = !args.includes("--noshots"), maps = args.filter((a) => !a.startsWith("--"));
const OUT = path.join(__dirname, "shots");
const GROUPS = { r1: 1, r2: 6, r3: 8, base: 13 };
const OPN = (id) => { const m = /_(r\d+)$/.exec(id); return GROUPS[(m && m[1]) || "base"]; };
(async () => {
  require("fs").mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  const page = await b.newPage({ viewport: { width: 960, height: 540 } });
  const errs = []; page.on("pageerror", (e) => errs.push(e.message + " " + (e.stack || "").split("\n").slice(1, 3).join(" ")));
  await page.goto("http://localhost:8765/index.html");
  await page.waitForFunction(() => !!window.__game, null, { timeout: 30000 });
  await page.evaluate(() => { window.__game.frame = () => {}; window.__game.ui.hide(); });
  let fails = 0;
  const shot = async (name) => { if (!SHOTS) return; await page.evaluate(() => window.__gt.s.render()); await page.screenshot({ path: path.join(OUT, `gimmick-${name}.png`) }); };
  const say = (r) => { for (const l of r.log) console.log("   " + l); if (r.fail && r.fail.length) { fails += r.fail.length; for (const f of r.fail) console.log("   ✗ " + f); } };
  // 페이지 안 도우미 (window.__gt)
  const boot = (id) => page.evaluate(async ([id, op]) => {
    const g = window.__game, { Session } = await import("/js/session.js"), THREE = await import("/vendor/three.module.min.js"), Z = await import("/js/modes/strikezones.js"), GM = await import("/js/modes/strikegimmick.js"), IN = await import("/js/modes/strikeinfil.js");
    if (g.session) { g.session.dispose(); g.session = null; }
    const s = (g.session = new Session(g, { mode: "strike", map: id, op, difficulty: "normal" })); g.state = "play";
    for (let i = 0; i < 400 && s.mode.state !== "run"; i++) s.update(1 / 30);
    const m = s.mode, c = m.combat, me = m.me, B = s.player.body, V3 = THREE.Vector3;
    for (const a of c.actors.slice()) if (a.team === 0 && a !== me) c.removeActor(a);   // 윙맨 없이 (피해를 따로 재려고)
    const T = {
      s, m, c, me, V3, THREE, GM, IN, Z, id, hold: null,
      step(sec, dt = 1 / 30) { for (let i = 0; i < Math.round(sec / dt); i++) { if (T.hold) { B.pos.copy(T.hold); B.vel.set(0, 0, 0); } if (T.god) me.hp = me.maxHp; if (T.each) T.each(); s.update(dt); } },
      tp(p, up = 0) { T.hold = new V3(p.x, p.y + up, p.z); B.pos.copy(T.hold); B.vel.set(0, 0, 0); },
      look(P, Tg) { T.hold = P.clone(); for (let i = 0; i < 3; i++) { B.pos.copy(P); B.vel.set(0, 0, 0); B.quat.setFromRotationMatrix(new THREE.Matrix4().lookAt(P, Tg, new V3(0, 1, 0))); s.update(1 / 60); } s.debugCam = null; },
      // at 이 보이는 자리 (둘레를 돌며 찾는다) 에서 바라본다
      view(at, dist = 30, up = 9, a0 = 0) {
        const col = s.world.col; let best = null;
        for (const dd of [dist, dist * 0.7, dist * 1.4]) for (let k = 0; k < 16 && !best; k++) { const an = a0 + k * 0.3927 * (k % 2 ? 1 : -1), P = new V3(at.x + Math.cos(an) * dd, 0, at.z + Math.sin(an) * dd); P.y = Math.max(at.y, s.world.h(P.x, P.z)) + up; if (!col.blocked(P, 2.5) && col.visible(P, at, 1.5)) best = P; }
        best = best || new V3(at.x + dist, at.y + up + 20, at.z);
        T.look(best, at); return best;
      },
      cam(pos, at) { s.debugCam = { pos: [pos.x, pos.y, pos.z], look: [at.x, at.y, at.z], fov: 62 }; s.update(1 / 120); },
      clearFoes(keep) { for (const a of c.actors.slice()) if (a.team === 1 && a.alive && !a.gim && !a.gimTest && !(keep && keep(a))) { a.remoteKill = true; c.kill(a, null); } m.extras.length = 0; },
      // 구역을 강제로 연다 (다음 스테이지로)
      force(zn, type) {
        const zi = m.zones.findIndex((z) => z.name === zn), z = m.zones[zi];
        m.phase = "rest"; const si = Math.min(m.N - 2, Math.max(1, m.si + 1));
        m.optsFor = si; m.opts = [{ type, pos: m._gs(z.x, z.z, 25, 8).clone(), name: z.name, zi, goal: Z.zoneGoal(z, type) }]; m.pickIdx[si] = 0;
        m.cur = m.home.clone(); m.si = si - 1; m.st = Object.assign({}, m.st, { zi: undefined }); m._go(si);
      },
      enter() { const ent = m.target.clone().addScaledVector(m.axis, -(m.enterR - 8)); ent.y = Math.max(m.target.y, s.world.h(ent.x, ent.z)) + 8; let n = 0; while (m.phase === "rest" && n++ < 90) { T.tp(ent); T.step(1 / 30); } T.step(0.1); return m.phase; },
      // 보스를 p 에 세워 둔다 (거점도 그 자리로)
      boss(p) {
        if (T.B && T.B.alive) { const a = T.B, br = T.br; if (a.unit) a.unit.group.position.set(p.x, s.world.h(p.x, p.z), p.z); a.pos.set(p.x, a.unit ? a.pos.y : s.world.h(p.x, p.z) + 14, p.z); br.center.set(p.x, br.center.y, p.z); br.anchors = [0, 1, 2, 3].map(() => new V3(p.x, s.world.h(p.x, p.z), p.z)); br.stagT = 0; br.patT = 99; T.step(0.1); return a; }
        m.st.surf = false;
        const out = m._spawnBoss(m.tight ? "turtle" : "turtle", true, false, new V3(p.x, s.world.h(p.x, p.z), p.z)); m.cut = null; s.player.frozen = false;
        for (const o of out.slice(1)) if (o.alive) { o.remoteKill = true; c.kill(o, null); }
        T.B = out[0]; T.br = m.brains.find((x) => x.a === T.B); T.B.calm = false; m.calmOn = false; if (T.br) { T.br.shieldDone = true; T.br.farT = undefined; }
        return T.boss(p);
      },
      ev(from = 0) { return m.gim.ev.slice(from); },
    };
    window.__gt = T;
    return { zones: m.zones.map((z) => [z.name, z.t.join("/")]), tight: !!m.indoor, lvl: +m.lvl.toFixed(2), op };
  }, [id, OPN(id)]);

  for (const id of maps.length ? maps : ["city", "canyon", "factory", "island", "city_r2"]) {
    const info = await boot(id);
    console.log(`\n[${id}] 작전 ${info.op} · 구역 ${info.zones.length} · 적 배율 ${info.lvl}${info.tight ? " · 실내" : ""}`);
    // ── 1) 모든 구역에 놓아 보기 ──
    {
      const r = await page.evaluate(() => {
        const T = window.__gt, { m, s } = T, G = m.gim, log = [], fail = [];
        if (!G || !G.T) return { log: ["이 맵에는 기믹 표가 없다"], fail: ["표 없음"] };
        const tot = {}; let nIn = 0, n = 0, nz = 0, best = null, bestN = 0;
        const st0 = m.st, tg0 = m.target, sp0 = m.sp;
        for (const z of m.zones) for (const type of z.t.includes("fight") ? ["fight"] : [z.t[0]]) {
          const pos = m._gs(z.x, z.z, 25, 8).clone();
          m.st = { type, name: z.name, pos }; m.target = pos; m.sp = { pos: pos.clone().addScaledVector(m.axis, -60) };
          G.key = ""; G.stage();
          const a = G.list(), a2 = (G.key = "", G.stage(), G.list());
          if (JSON.stringify(a) !== JSON.stringify(a2)) fail.push(`${z.name}: 다시 놓으니 자리가 다르다`);
          const bad = G.L.filter((g) => G.inside(g));
          nIn += bad.length; n += a.length; nz++;
          for (const g of a) tot[g.k] = (tot[g.k] || 0) + 1;
          if (bad.length) fail.push(`${z.name}: 구조물 속 ${bad.map((g) => g.k).join(",")}`);
          log.push(`${z.name}(${type}) ${a.length}개: ${a.map((g) => g.k).join(" ")}`);
          if (type === "fight" && a.length > bestN) { bestN = a.length; best = z.name; }
        }
        G.clear(); m.st = st0; m.target = tg0; m.sp = sp0; G.stage();
        log.push(`→ 구역 ${nz}곳 · 기믹 ${n}개 · 종류별 ${JSON.stringify(tot)} · 구조물 속 ${nIn}개 · 다시 놓기 ${fail.some((f) => /다르다/.test(f)) ? "✗" : "같은 자리 ✓"}`);
        return { log, fail, best };
      });
      say(r); info.best = r.best;
    }
    // ── 2) 교전 구역 하나를 열고 종류마다 써 보기 (기믹이 가장 많이 놓인 교전 구역) ──
    const zf = info.zones.find((z) => z[0] === info.best) || info.zones.find((z) => /fight/.test(z[1])) || info.zones[0];
    {
      const r = await page.evaluate(([zn]) => {
        const T = window.__gt, { m, s, GM } = T, G = m.gim, log = [], fail = [];
        T.force(zn, "fight");
        for (const k of Object.keys(GM.GIM_KINDS)) if (!G.L.some((g) => g.k === k) && !(m.tight && GM.GIM_KINDS[k].cat === "fall")) G.add(k);   // 꾸러미에 없는 종류도 하나씩
        log.push(`교전 구역 "${zn}" — 기믹 ${G.L.length}개 (꾸러미 + 시험용 추가)`);
        for (const g of G.L) { const ins = G.inside(g); if (ins) fail.push(`${g.k} 구조물 속`); log.push(`  ${g.k.padEnd(8)} ${g.cat.padEnd(4)} (${g.pos.x.toFixed(0)}, ${g.pos.y.toFixed(1)}, ${g.pos.z.toFixed(0)}) 중심에서 ${Math.hypot(g.pos.x - m.target.x, g.pos.z - m.target.z).toFixed(0)}m${ins ? " ✗ 구조물 속" : ""}`); }
        const ph = T.enter(); T.god = true;
        { const d = T.c.addProp(new T.THREE.Object3D(), { name: "시험", team: 1, radius: 0.1, hp: 1e9, maxHp: 1e9, static: true, invulnerable: true, targetable: false, gimTest: true, noTarget: true, radarHide: true }); d.pos.set(m.target.x, m.target.y - 500, m.target.z); m._push([d]); }   // 구역이 확보되어 넘어가지 않게 (남은 적 하나로 센다)
        T.clearFoes(); m.wave = 99;   // 다음 파가 저절로 나오지 않게
        if (ph !== "fight") fail.push(`구역에 들어갔는데 교전이 시작되지 않음 (${ph})`);
        return { log, fail, kinds: G.L.map((g) => g.k) };
      }, [zf[0]]);
      say(r);
      // 전경
      await page.evaluate(() => { const T = window.__gt, { m, V3 } = T, C = m.target; T.cam(new V3(C.x - m.axis.x * 70, C.y + 46, C.z - m.axis.z * 70), new V3(C.x, C.y + 4, C.z)); });
      await shot(`${id}-arena`);
      await page.evaluate(() => { window.__gt.s.debugCam = null; });

      // 무너뜨리기
      for (const fk of ["crane", "tower", "chimney", "pillar"]) {
        if (!r.kinds.includes(fk)) continue;
        const r1 = await page.evaluate(([fk]) => {
          const T = window.__gt, { m, s, V3, GM } = T, G = m.gim, g = G.L.find((x) => x.k === fk && x.st === "ready"), log = [], fail = [], col = s.world.col;
          const d = g.d, p = g.pos, dir = new V3(m.target.x - p.x, 0, m.target.z - p.z).normalize();   // 중심 쪽으로 쓰러뜨린다
          const P = p.clone().addScaledVector(dir, -32); P.y = Math.max(p.y, s.world.h(P.x, P.z)) + 9; T.tp(P);
          const bp = p.clone().addScaledVector(dir, d.H * 0.55), a = T.boss(bp), br = T.br, e0 = G.ev.length;
          const up0 = !!col.solidAt(new V3(p.x, p.y + d.H * 0.5, p.z), 0.5); window.__ft0 = null;
          const hp0 = a.hp; a.invulnerable = false;
          const st = [];
          for (let i = 0; i < 3; i++) { G.shoot(g, g.max * 0.35); T.step(0.5); st.push(`${g.stage}단계(기울기 ${(g.th * 57.3).toFixed(1)}°)`); }
          log.push(`${fk}: 체력 ${Math.round(g.max)} · 손상 ${st.join(" → ")} → ${g.st}`);
          const fe = G.ev.slice(e0).find((x) => x.k === "fall" && x.stage === 3);
          window.__fall = { g, P, bp, t: 0, hp0, e0, up0, t0: fe ? fe.t : s.time };
          return { log, fail };
        }, [fk]);
        say(r1);
        const r2 = await page.evaluate(() => {
          const T = window.__gt, { m, s, V3 } = T, F = window.__fall, g = F.g; let t = 0;
          while (g.st === "fall" && g.th < 0.75 && t < 12) { T.step(0.1); t += 0.1; T.boss(F.bp); }
          F.t = t; { const d = g.d, p = g.pos, sv = F.P.clone(); F.P2 = T.view(new V3(p.x + g.dir.x * 6, p.y + d.H * 0.45, p.z + g.dir.z * 6), 42, 12, Math.atan2(-g.dir.x, g.dir.z)); T.hold = sv; T.tp(sv); }
          return { th: g.th };
        });
        void r2; await shot(`${id}-${fk}-falling`);
        const r3 = await page.evaluate(() => {
          const T = window.__gt, { m, s, V3 } = T, G = m.gim, F = window.__fall, g = F.g, a = T.B, br = T.br, col = s.world.col, log = [], fail = [], d = g.d, p = g.pos;
          let t = F.t; while (g.st === "fall" && t < 14) { T.step(0.05); t += 0.05; if (g.st === "fall") T.boss(F.bp); }
          const ev = G.ev.slice(F.e0).filter((e) => e.k === "collapse"), eb = ev.find((e) => e.what === "boss"), dmg = F.hp0 - a.hp, stag = br ? br.stagT : 0;
          const upOff = !col.solidAt(new V3(p.x, p.y + d.H * 0.6, p.z), 0.5), mid = g.lie ? g.lie.c.clone() : p.clone();
          const lie = !!g.lie && col.dyn.includes(g.lie) && !!col.solidAt(mid, 0.6);
          log.push(`  쓰러짐 ${(s.time - F.t0).toFixed(1)}초(끝 각도 ${(g.th * 57.3).toFixed(0)}°) → 보스 "${a.name}" 피해 ${Math.round(dmg)} / ${Math.round(a.maxHp)} (${((dmg / a.maxHp) * 100).toFixed(1)}%) · 휘청임 ${stag.toFixed(1)}초 · 선 충돌체 ${F.up0 ? "있음" : "없음(오류)"} → ${upOff ? "꺼짐" : "남음(오류)"} · 누운 충돌체 ${lie ? "생김(엄폐물)" : "없음(오류)"}`);
          if (g.st !== "down") fail.push("쓰러지지 않음");
          if (!(dmg > 0) || !eb) fail.push("쓰러진 자리의 보스가 피해를 받지 않음");
          if (!(stag > 2)) fail.push("보스가 휘청이지 않음");
          if (!F.up0 || !upOff || !lie) fail.push("충돌체가 바뀌지 않음");
          T.view(new V3(mid.x, mid.y + 2, mid.z), 36, 12, Math.atan2(-g.dir.x, g.dir.z));
          return { log, fail };
        });
        say(r3); await shot(`${id}-${fk}-down`);
        break;   // 맵마다 한 종류만 끝까지 (나머지는 자리 검사로)
      }

      // 가동 장치 · 위험 지대 · 생존 보조
      const r4 = await page.evaluate(() => {
        const T = window.__gt, { m, s, c, me, V3, GM } = T, G = m.gim, log = [], fail = [], col = s.world.col, find = (k) => G.L.find((x) => x.k === k);
        const hov = (g, sec) => { T.tp(new V3(g.sw.x, g.sw.y + 3.5, g.sw.z)); const pn = g.acts.find((a) => Math.hypot(a.pos.x - g.sw.x, a.pos.z - g.sw.z) < 3) || g.acts[0]; if (pn && g.st === "ready") pn.hp -= 5; T.step(sec); };   // 제어반을 쏴서 켠다 (고리에 머무는 방식은 없다)
        const foe = (p, kind = "grunt") => { const e = c.spawnBot({ kind, team: 1, pos: p.clone(), temp: true, hpScale: 50 }); e.ai.home = p.clone(); return e; };
        let g;
        // 포탑: 제어반을 쏴 켠다 → 적이 맞는다 → 20초 뒤 꺼지고 45초 뒤 다시
        if ((g = find("turret"))) {
          T.boss(g.pos.clone().addScaledVector(m.axis, 300));
          let ep = null; for (let k = 0; k < 12 && !ep; k++) { const q = new V3(g.pos.x + Math.cos(k * 0.5236) * 28, g.pos.y + 10, g.pos.z + Math.sin(k * 0.5236) * 28); if (!col.blocked(q, 2) && col.visible(g.tur.pos, q, 1.5)) ep = q; }   // 포탑에서 보이는 자리
          ep = ep || new V3(g.pos.x, g.pos.y + 24, g.pos.z);
          const e = foe(ep); e.stunT = 99;
          T.each = () => { e.stunT = 99; e.pos.copy(ep); e.vel.set(0, 0, 0); };
          hov(g, 0.5); const half = g.st; hov(g, 0.8); const on = g.st, hp0 = e.hp; T.step(5); const dps = (hp0 - e.hp) / 5;
          T.tp(new V3(g.sw.x - m.axis.x * 20, g.sw.y + 6, g.sw.z - m.axis.z * 20)); T.step(16); const off = g.st, tg = g.tur.targetable; T.step(g.d.cd - 1); const st1 = g.st; T.step(1.6);
          log.push(`turret: 고리 0.5초 ${half} → 1.3초 ${on} · 적에게 초당 ${dps.toFixed(0)} 피해 · ${g.d.on}초 뒤 ${off}(표적 ${tg ? "켜짐(오류)" : "꺼짐"}) · 대기 ${g.d.cd}초 뒤 ${st1} → ${g.st}`);
          if (on !== "on" || !(dps > 5) || off !== "cd" || g.st !== "ready") fail.push("포탑 가동/대기 흐름이 다르다");
          T.each = null; e.remoteKill = true; c.kill(e, null);
        }
        // EMP: 실드 켠 보스 → 실드 꺼짐 · 휘청임 · 받는 피해 ×1.4 → 끝나면 되돌아옴
        if ((g = find("emp"))) {
          const a = T.boss(g.pos.clone().addScaledVector(m.axis, 25)), br = T.br; br._shieldOn(); T.step(0.2);
          const sh0 = a.invulnerable, ar0 = a.armor; G.shoot(g, 5); T.step(0.3);
          const sh1 = a.invulnerable, emp = br.empT, stag = br.stagT, ar1 = a.armor, hp0 = a.hp; c.damage(a, 100, me, a.pos); const got = hp0 - a.hp;
          T.step(g.d.on + 0.3); const sh2 = a.invulnerable, ar2 = a.armor;
          log.push(`emp: 제어반을 쏴 가동 · 실드 ${sh0 ? "켜짐" : "꺼짐"} → ${sh1 ? "그대로(오류)" : "꺼짐"} ${emp.toFixed(1)}초 · 휘청임 ${stag.toFixed(1)}초 · 피해 100 → ${got.toFixed(0)} (장갑 ${ar0 ?? 1} → ${(+ar1).toFixed(2)}) · 끝난 뒤 실드 ${sh2 ? "다시 켜짐" : "꺼진 채(오류)"} · 장갑 ${ar2 ?? 1} · 대기 ${g.d.cd}초`);
          if (!sh0 || sh1 || !(emp > 5) || !(got > 100) || !sh2 || ar2 !== ar0) fail.push("EMP 효과가 다르다");
          for (const x of br.gens) if (x.alive) c.kill(x, null); T.step(0.2);
        }
        // 방벽: 켜면 충돌체 · 적 탄이 막힌다 · 15초 뒤 꺼진다
        if ((g = find("wall"))) {
          T.boss(g.pos.clone().addScaledVector(m.axis, 300));
          const mid = new V3(g.pos.x, g.pos.y + 4, g.pos.z), c0 = !!col.solidAt(mid, 0.3); hov(g, 1.3); const c1 = !!col.solidAt(mid, 0.3), st = g.st;
          const n = new V3(Math.sin(g.yaw), 0, Math.cos(g.yaw)), from = mid.clone().addScaledVector(n, 14), e = foe(from); e.stunT = 99;
          T.tp(new V3(mid.x - n.x * 7, mid.y, mid.z - n.z * 7)); T.god = false; me.hp = me.maxHp; me.shield = 0; const hp0 = me.hp;
          for (let i = 0; i < 6; i++) { c.fireLaser(e, from, n.clone().negate(), 20, 0xff4040); T.step(0.25); }
          const blocked = hp0 - me.hp; T.god = true; e.remoteKill = true; c.kill(e, null);
          T.step(g.d.on); const c2 = !!col.solidAt(mid, 0.3);
          log.push(`wall: 충돌체 ${c0 ? "켜짐(오류)" : "꺼짐"} → 가동 ${st} ${c1 ? "켜짐" : "꺼짐(오류)"} · 벽 너머 적 탄 6발(120) → 내 피해 ${blocked.toFixed(0)} · ${g.d.on}초 뒤 ${c2 ? "남음(오류)" : "꺼짐"} · 대기 ${g.d.cd}초`);
          if (c0 || !c1 || blocked > 0 || c2) fail.push("방벽이 막지 못함");
        }
        return { log, fail };
      });
      say(r4);
      // 연료 탱크 (스크린샷: 터지기 전 범위 고리)
      if (r.kinds.includes("fuel")) {
        await page.evaluate(() => { const T = window.__gt, { m, V3 } = T, g = m.gim.L.find((x) => x.k === "fuel"); const P = new V3(g.pos.x - m.axis.x * 34, g.pos.y + 10, g.pos.z - m.axis.z * 34); T.boss(g.pos.clone().addScaledVector(m.axis, 9)); void P; T.view(new V3(g.pos.x, g.pos.y + 3, g.pos.z), 34, 10); });
        await shot(`${id}-fuel`);
        const r5 = await page.evaluate(() => {
          const T = window.__gt, { m, s, c, me, V3 } = T, G = m.gim, g = G.L.find((x) => x.k === "fuel"), a = T.B, br = T.br, log = [], fail = [];
          a.invulnerable = false; const hp0 = a.hp, e0 = G.ev.length; T.god = false; me.hp = me.maxHp; me.shield = 0;
          T.tp(new V3(g.pos.x - m.axis.x * 12, g.pos.y + 6, g.pos.z - m.axis.z * 12));
          G.shoot(g, 200); T.step(0.4); const fuse = g.st; let t = 0.4; while (g.st === "fuse" && t < 3) { T.step(0.05); t += 0.05; }
          const eb = G.ev.slice(e0).find((x) => x.k === "fuel" && x.what === "boom") || {}, dmg = hp0 - a.hp, meD = eb.me || 0, stag = br.stagT; T.god = true;
          log.push(`fuel: 쏘면 ${fuse} → ${t.toFixed(2)}초 뒤 폭발(반경 ${g.d.R}m) · 9m 곁 보스 피해 ${Math.round(dmg)} (${((dmg / a.maxHp) * 100).toFixed(1)}%) · 휘청임 ${stag.toFixed(1)}초 · 12m 곁 내 피해 ${meD.toFixed(0)} / ${me.maxHp.toFixed(0)}`);
          if (g.st !== "gone" || !(dmg > 0) || !(meD > 0)) fail.push("연료 탱크 폭발 피해가 없다");
          return { log, fail };
        });
        say(r5); await page.evaluate(() => window.__gt.step(0.5)); await shot(`${id}-fuel-boom`);
      }
      const r6 = await page.evaluate(() => {
        const T = window.__gt, { m, s, c, me, V3 } = T, G = m.gim, log = [], fail = [], find = (k) => G.L.find((x) => x.k === k);
        let g;
        if ((g = find("vent"))) {   // 분출구: 보스를 올려 두고 한 주기
          const a = T.boss(g.pos), br = T.br; a.invulnerable = false; T.tp(new V3(g.pos.x - m.axis.x * 30, g.pos.y + 8, g.pos.z - m.axis.z * 30));
          let t = 0; while (g.ph !== "idle" && t < 12) { T.step(0.05); t += 0.05; } while (g.ph !== "warn" && t < 24) { T.step(0.05); t += 0.05; }
          const t0 = s.time; let n = 0; while (g.ph === "warn" && n++ < 200) { T.step(0.05); }
          const tw = s.time - t0, t1 = s.time, hp0 = a.hp; let stag = 0; n = 0; while (g.ph === "on" && n++ < 200) { T.step(0.05); stag = Math.max(stag, br.stagT); }
          const to = s.time - t1;
          const dmg = hp0 - a.hp;
          T.god = false; me.hp = me.maxHp; me.shield = 0; T.boss(g.pos.clone().addScaledVector(m.axis, 300)); T.tp(new V3(g.pos.x, g.pos.y + 6, g.pos.z));
          t = 0; while (g.ph !== "on" && t < 12) { T.step(0.05); t += 0.05; } const h1 = me.hp; T.step(1); const meD = h1 - me.hp; T.god = true;
          log.push(`vent(${g.lava ? "용암" : "증기"}): 예고 ${tw.toFixed(1)}초(바닥 원이 차오름) → 분출 ${to.toFixed(1)}초 · 보스 피해 ${Math.round(dmg)} (${((dmg / a.maxHp) * 100).toFixed(1)}%, 초당 ${Math.round(dmg / to)}) · 휘청임 ${stag.toFixed(1)}초 · 내 피해 초당 ${meD.toFixed(0)}`);
          if (!(dmg > 0) || !(meD > 0) || !(stag > 0)) fail.push("분출구 피해가 없다");
        }
        if ((g = find("hv"))) {   // 고압선: 보스를 선 아래에 두고 애자를 쏜다
          const midp = g.A.clone().lerp(g.B, 0.5), a = T.boss(midp), br = T.br; a.invulnerable = false; T.tp(new V3(midp.x - Math.sin(g.yaw) * 30, midp.y + 9, midp.z - Math.cos(g.yaw) * 30));
          const hp0 = a.hp; G.shoot(g, 100); T.step(0.9); const ph = g.ph; T.step(1); const stag = br.stagT; T.step(g.d.on); const dmg = hp0 - a.hp;
          log.push(`hv: 애자를 쏘면 끊어짐 → ${ph} · 감전 ${g.d.on}초(폭 ${g.d.R * 2}m × ${g.d.L}m) · 보스 피해 ${Math.round(dmg)} (${((dmg / a.maxHp) * 100).toFixed(1)}%) · 휘청임 ${stag.toFixed(1)}초 · 끝 ${g.ph}`);
          if (!(dmg > 0) || g.ph !== "dead") fail.push("고압선 피해가 없다");
        }
        if ((g = find("repair"))) {   // 수리대
          T.god = false; me.hp = 30; T.tp(new V3(g.pos.x, g.pos.y + 4, g.pos.z)); T.boss(g.pos.clone().addScaledVector(m.axis, 300)); T.clearFoes((a) => a === T.B);
          T.step(2); const h2 = me.hp - 30; T.tp(new V3(g.pos.x, g.pos.y + 20, g.pos.z)); const h3 = me.hp; T.step(1); const hi = me.hp - h3;
          T.tp(new V3(g.pos.x, g.pos.y + 4, g.pos.z)); let t = 0; while (g.charge > 0 && t < 40) { if (me.hp > me.maxHp - 20) me.hp = 30; T.step(0.5); t += 0.5; }
          log.push(`repair: 고리 안 낮게 2초 → +${h2.toFixed(0)} (초당 ${g.d.rate}) · 20m 위에서는 +${hi.toFixed(0)} · 충전량 ${g.d.charge} → 다 쓰면 ${g.charge <= 0 ? "꺼짐" : "남음(오류)"} (회복 합계 ${Math.round(g.healed)})`);
          if (!(h2 > 20) || hi > 0.5 || g.charge > 0) fail.push("수리대가 다르다");
          T.god = true;
        }
        if ((g = find("smoke"))) {   // 연막: 안에서는 적이 나를 놓친다
          const e = c.spawnBot({ kind: "grunt", team: 1, pos: new V3(g.pos.x + m.axis.x * 40, g.pos.y + 12, g.pos.z + m.axis.z * 40), temp: true, hpScale: 50 });
          T.tp(new V3(g.sw.x, g.sw.y + 3.5, g.sw.z)); { const pn = g.acts.find((a) => Math.hypot(a.pos.x - g.sw.x, a.pos.z - g.sw.z) < 3) || g.acts[0]; if (g.st === "ready") pn.hp -= 5; } T.step(0.9); const tg0 = e.ai.target === me, h0 = c.hostile(e, me);
          T.step(0.5); const st = g.st; T.tp(new V3(g.pos.x, g.pos.y + 4, g.pos.z)); T.step(1.5); const tg1 = e.ai.target === me, h1 = c.hostile(e, me);
          T.tp(new V3(g.pos.x - m.axis.x * 30, g.pos.y + 6, g.pos.z - m.axis.z * 30)); T.step(1.2); const h2 = c.hostile(e, me); T.step(g.d.on); const st2 = g.st;
          log.push(`smoke: 가동 전 적이 나를 ${tg0 ? "겨눔" : "아직"}(적대 ${h0}) → ${st} · 연막 안: 표적 ${tg1 ? "그대로(오류)" : "놓침"}(적대 ${h1}) · 연막 밖: 적대 ${h2} · ${g.d.on}초 뒤 ${st2} · 대기 ${g.d.cd}초`);
          if (st !== "on" || tg1 || h1 || !h2) fail.push("연막이 다르다");
          e.remoteKill = true; c.kill(e, null);
        }
        if ((g = find("cover"))) { const ok = g.cols.length === 3 && g.cols.every((x) => !!s.world.col.solidAt(x.c, 0.3)); log.push(`cover: 블록 3개 충돌체 ${ok ? "✓" : "✗"}`); if (!ok) fail.push("엄폐 블록 충돌체 없음"); }
        log.push(`그리기: 표식 점 ${m.gim.marks.geometry.drawRange.count}개(1회) · 바닥 고리 ${m.gim.rings ? "1회" : "없음"} · 기믹 모델 ${G.L.reduce((n, x) => n + x.meshes.length, 0)}회`);
        return { log, fail };
      });
      say(r6);
      // 장치 가동 장면 (EMP 파동 · 방벽 · 포탑)
      await page.evaluate(() => {
        const T = window.__gt, { m, V3 } = T, G = m.gim; for (const g of G.L) if (g.sw && g.st !== "ready") { g.st = "ready"; g.cd = 0; g.mark = 1; }
        const w = G.L.find((x) => x.k === "wall") || G.L.find((x) => x.k === "emp"); if (!w) return;
        T.tp(new V3(w.sw.x, w.sw.y + 30, w.sw.z)); G.shoot(w, 5); T.step(0.5); T.view(new V3(w.pos.x, w.pos.y + 4, w.pos.z), 26, 7, w.yaw + 2.2);
      });
      await shot(`${id}-device`);
      await page.evaluate(() => { const T = window.__gt, { m, V3 } = T, g = m.gim.L.find((x) => x.k === "repair"); if (!g) return; g.charge = g.d.charge * 0.6; T.me.hp = T.me.maxHp * 0.5; T.god = false; m.gim.ringDirty = true; T.view(new V3(g.pos.x, g.pos.y + 2, g.pos.z), 22, 7); T.god = true; });
      await shot(`${id}-repair`);
      const vk = await page.evaluate(() => { const T = window.__gt, { m, V3 } = T, g = m.gim.L.find((x) => x.k === "vent"); if (!g) return false; const P = new V3(g.pos.x - m.axis.x * 26, g.pos.y + 8, g.pos.z - m.axis.z * 26); T.tp(P); let t = 0; while (!(g.ph === "on" && g.t > 0.8) && t < 14) { T.step(0.05); t += 0.05; } T.view(new V3(g.pos.x, g.pos.y + 7, g.pos.z), 28, 8); return true; });
      if (vk) await shot(`${id}-vent`);
    }
    // ── 3) 침투 ──
    const zi = info.zones.find((z) => /infil/.test(z[1]));
    if (zi) {
      const r7 = await page.evaluate(([zn]) => {
        const T = window.__gt, { m, s, c, me, V3, IN } = T, I0 = IN.INFIL, log = [], fail = [];
        T.clearFoes(); T.B = null; T.god = true;
        T.force(zn, "infil");
        const I = m.inf; if (!I) return { log: ["침투 감시가 만들어지지 않음"], fail: ["inf 없음"] };
        log.push(`침투 구역 "${zn}" — ${I.tight ? `실내: 감지 원뿔 ${I.cones.length} · 레이저 선 ${I.beams.length}` : `천장 ${I0.CEIL}m(반경 ${I0.RC}m) · 탐조 원뿔 ${I.cones.length}(바닥 원 반경 ${I.cones[0].rs.toFixed(1)}m, ${I0.sweep}rad/s)`} · 기믹 ${m.gim.L.map((g) => g.k).join(" ") || "없음"}`);
        const ph = T.enter(); if (ph !== "fight") fail.push("침투 구역이 시작되지 않음");
        T.clearFoes((a) => a.node); for (const a of m.list) if (a.node) { a.stunT = 1e9; }   // 노드만 남기고(쏘지 않게)
        T.each = () => { for (const a of m.list) if (a.node && a.alive) a.stunT = 99; };
        // 원뿔 밖의 안전한 자리 (낮게)
        const C = m.target, safe = () => { for (let k = 0; k < 40; k++) { const an = k * 0.7, r = 6 + k * 1.2, p = new V3(C.x + Math.cos(an) * r, 0, C.z + Math.sin(an) * r); p.y = s.world.h(p.x, p.z) + 5; if (s.world.col.blocked(p, 2)) continue; if (I.cones.every((q) => Math.hypot(q.x - p.x, q.z - p.z) > q.rho + q.rs + 3) && I.beams.every((b) => { const A = b.A, B = b.B, dx = B.x - A.x, dz = B.z - A.z, t = Math.max(0, Math.min(1, ((p.x - A.x) * dx + (p.z - A.z) * dz) / (dx * dx + dz * dz))); return Math.hypot(p.x - A.x - dx * t, p.z - A.z - dz * t) > 3; })) return p; } return new V3(C.x, s.world.h(C.x, C.z) + 5, C.z); };
        const low = safe(), high = low.clone(); high.y = s.world.h(low.x, low.z) + I0.CEIL + 12;
        window.__inf = { low, high };
        T.tp(low); T.step(3); log.push(`  숨은 채 3초: 미터 ${I.det.toFixed(2)} · 증원 ${m.rfN}`);
        if (I.det > 0.01) fail.push("숨어 있는데 미터가 오른다");
        const n0 = () => m.list.filter((a) => a.alive && !a.node).length;
        // 걸리기 · 숨기: 바깥은 천장 위/아래, 실내는 레이저 선 위/안전한 자리
        const node = T.each, b0 = I.beams[0];
        const viol = () => { if (I.tight) { const mid = b0.A.clone().lerp(b0.B, 0.5); T.tp(new V3(mid.x, b0.y, mid.z)); T.each = () => { node(); T.hold.y = b0.y; }; } else T.tp(high); };
        const hide = () => { T.each = node; T.tp(low); };
        if (I.tight && !b0) { log.push("  (레이저 선이 놓이지 않아 단계 시험은 건너뜀)"); return { log, fail }; }
        const rate = I.tight ? `닿을 때마다 +${I0.trip}` : `초당 ${I0.rCeil}`, what = I.tight ? "레이저 선에 닿음" : "천장 위";
        {
          // 잠깐 걸림 → 미터만
          viol(); T.step(1); const d1 = I.det, rf1 = m.rfN; hide(); T.step(I0.grace + 2); const d2 = I.det;
          log.push(`  ${what} 1초: 미터 ${d1.toFixed(2)} (${rate}) · 증원 ${rf1} → 숨으면 ${(I0.grace + 2).toFixed(1)}초 뒤 ${d2.toFixed(2)} (${I0.grace}초 뒤부터 초당 -${I0.decay})`);
          if (!(d1 > 0.2) || rf1 !== 0 || !(d2 < d1)) fail.push("잠깐 걸림이 다르다");
          // 계속 걸림 → 작은 증원
          viol(); let t = 0; while (m.rfN === 0 && t < 8) { T.step(0.1); t += 0.1; }
          const small = n0(), st1 = m.stealth, kinds1 = m.list.filter((a) => a.alive && !a.node).map((a) => a.botKind || (a.unit && a.unit.type) || a.kind);
          log.push(`  계속 ${what} ${t.toFixed(1)}초 → 미터 ${I.det.toFixed(2)} ≥ ${I0.WATCH}: 작은 증원 ${small}기 (${kinds1.join(",")}) · 들키지 않음 보너스 ${st1 ? "남음(오류)" : "사라짐"}`);
          if (!small || m.alFullAt >= 0) fail.push("작은 증원이 다르다");
          // 전면 경보
          const tier0 = m.alertTier; t = 0; while (m.alFullAt < 0 && t < 8) { T.step(0.1); t += 0.1; }
          const all = m.list.filter((a) => a.alive && !a.node), kinds2 = all.slice(small).map((a) => a.botKind || (a.unit && a.unit.type) || a.kind);
          log.push(`  +${t.toFixed(1)}초 → 전면 경보: 큰 증원 ${all.length - small}기 (${kinds2.join(",")}) · 적 구성 단계 +${m.alertTier} · 적 수 ×${m.alertCnt} (전 ${tier0}/×1)`);
          if (m.alFullAt < 0 || !(all.length - small > small) || m.alertCnt !== I0.cnt) fail.push("전면 경보가 다르다");
          // 숨어도 내려가지 않고, 16초마다 무리가 더 온다 (최대 3번)
          hide(); const rf0 = m.rfN; T.step(I0.fullEvery * 3 + 4); const d3 = I.det;
          log.push(`  전면 경보 중 숨어서 ${I0.fullEvery * 3 + 4}초: 미터 ${d3.toFixed(2)}(그대로) · 무리 +${m.rfN - rf0} (${I0.fullEvery}초마다, 최대 ${I.fullMax}) · 적 ${n0()}기`);
          if (d3 < 1 || m.rfN - rf0 !== I.fullMax) fail.push("전면 경보 뒤 증원이 다르다");
        }
        void c;
        return { log, fail };
      }, [zi[0]]);
      say(r7);
      // 장면: 천장 아래에서 올려다봄 · 미터가 찬 상태
      await page.evaluate(() => { const T = window.__gt, { m, V3 } = T, F = window.__inf, I = m.inf, c0 = I.cones[0]; T.each = null; const P = F.low.clone(); P.y += 2; T.look(P, new V3(c0.x, c0.y + 12, c0.z)); });
      await shot(`${id}-infil-alert`);
      // 새 침투 구역: 원뿔(실내는 레이저 선) · 들키지 않고 확보
      const zi2 = info.zones.filter((z) => /infil/.test(z[1]))[1] || zi;
      const r8 = await page.evaluate(([zn]) => {
        const T = window.__gt, { m, s, c, me, V3, IN } = T, I0 = IN.INFIL, log = [], fail = [];
        T.clearFoes(); T.force(zn, "infil"); const I = m.inf; T.enter(); T.clearFoes((a) => a.node);
        T.each = () => { for (const a of m.list) if (a.node && a.alive) a.stunT = 99; };
        log.push(`침투 구역 "${zn}" (새로) — 경보 초기화: 단계 +${m.alertTier} · ×${m.alertCnt} · 미터 ${I.det.toFixed(2)}`);
        if (m.alertTier || m.alertCnt !== 1) fail.push("전면 경보가 다음 스테이지에 남았다");
        // 원뿔 바닥 원 한가운데 낮게 (기둥에서 보이는 자리)
        // 원뿔 바닥 원 한가운데 낮게 (기둥에서 보이는 원뿔을 차례로 — 지형·구조물에 가려진 원뿔은 보지 못하는 것이 맞다)
        let seen = null, tried = 0;
        for (const cn of I.cones) {
          if (seen) break; tried++;
          T.each = () => { for (const a of m.list) if (a.node && a.alive) a.stunT = 99; I._pose(s.time); T.hold.set(cn.G.x, cn.G.y + 4, cn.G.z); };
          I.det = 0; T.tp(new V3(cn.G.x, cn.G.y + 4, cn.G.z)); const d0 = I.det; T.step(0.5); const d1 = I.det;
          if (d1 - d0 > 0.2) seen = [d0, d1, I.why];
        }
        if (seen) log.push(`  원뿔 안 낮게 0.5초: 미터 ${seen[0].toFixed(2)} → ${seen[1].toFixed(2)} (초당 ${I0.rCone}) · 걸린 까닭 ${seen[2]} (원뿔 ${tried}번째)`);
        else { log.push(`  원뿔 ${tried}개 모두에서 미터가 오르지 않음`); fail.push("원뿔이 보지 못한다"); }
        I.det = 0;
        T.each = () => { for (const a of m.list) if (a.node && a.alive) a.stunT = 99; };
        if (I.tight && I.beams.length) {
          const b = I.beams[0], mid = b.A.clone().lerp(b.B, 0.5); T.tp(window.__inf.low); T.step(I0.grace + 0.2);
          T.each = () => { for (const a of m.list) if (a.node && a.alive) a.stunT = 99; T.hold.y = b.y; };
          const d0 = I.det; T.tp(new V3(mid.x, b.y, mid.z)); T.step(0.2); const d1 = I.det; T.step(0.6); const d2 = I.det;
          log.push(`  레이저 선(길이 ${b.A.distanceTo(b.B).toFixed(0)}m, 높이 ${b.lo.toFixed(1)}~${b.hi.toFixed(1)}m 오르내림)에 닿음: 미터 ${d0.toFixed(2)} → ${d1.toFixed(2)} (+${I0.trip}) · 0.6초 더 닿아 있어도 ${d2.toFixed(2)} (${I0.grace}초 안에는 다시 걸리지 않음)`);
          if (!(d1 - d0 > 0.3) || d2 - d1 > 0.05) fail.push("레이저 선이 다르다");
          const hi = mid.clone(); hi.y = b.f + 30; T.each = () => { for (const a of m.list) if (a.node && a.alive) a.stunT = 99; };
        }
        if (I.tight) { const p = window.__inf.low.clone(); p.y += 6; T.tp(p); T.step(1.5); log.push(`  실내: 높이 규칙 없음 — 높이 올라가 1.5초: 걸린 까닭 "${I.why}"`); if (I.why === "ceil") fail.push("실내에 천장 규칙이 걸린다"); }
        return { log, fail };
      }, [zi2[0]]);
      say(r8);
      await page.evaluate(() => { const T = window.__gt, { m, V3 } = T, I = m.inf, C = m.target; T.each = null; const q = I.beams[0], c0 = I.cones[0]; if (I.tight && q) { const mid = q.A.clone().lerp(q.B, 0.5), d = q.B.clone().sub(q.A).normalize(); T.look(new V3(mid.x + d.z * 9, q.f + 3.5, mid.z - d.x * 9), new V3(mid.x, q.f + 3, mid.z)); } else T.cam(new V3(C.x - m.axis.x * 105, C.y + 40, C.z - m.axis.z * 105), new V3(c0 ? (C.x + c0.x) / 2 : C.x, C.y + 8, c0 ? (C.z + c0.z) / 2 : C.z)); });
      await shot(`${id}-infil-view`);
      const r9 = await page.evaluate(() => {
        const T = window.__gt, { m, s, c, me } = T, log = [], fail = []; s.debugCam = null;
        // 들키지 않고 확보 (새 구역에서): 낮게 숨은 채 노드를 모두 부순다
        const zn = (m.zones.find((z) => z.t.includes("infil") && !m.usedZ.has(m.zones.indexOf(z))) || m.zones.find((z) => z.t.includes("infil"))).name;
        T.clearFoes(); T.force(zn, "infil"); T.enter(); T.clearFoes((a) => a.node); T.each = () => { for (const a of m.list) if (a.node && a.alive) a.stunT = 99; };
        const I = m.inf, p0 = me.aos.pts; T.tp(window.__inf.low); m.inf.det = 0; I.cleanT = 9;
        const C = m.target; T.tp({ x: C.x, y: s.world.h(C.x, C.z) + 4, z: C.z }); T.each = () => { for (const a of m.list) if (a.node && a.alive) a.stunT = 99; I.det = Math.min(I.det, 0.3); };   // (원뿔이 지나가도 증원까지는 안 가게)
        for (const a of m.list) if (a.node && a.alive) c.damage(a, 1e6, me, a.pos); T.step(0.3);
        const got = me.aos.pts - p0;
        log.push(`"${zn}" 들키지 않고 확보: 증원 ${m.rfN} · 보너스 포함 +${got}ⓟ (들키지 않음 +120ⓟ 포함)`);
        if (m.rfN !== 0 || !(got >= 120)) fail.push("들키지 않은 확보 보상이 다르다");
        T.each = null;
        return { log, fail };
      });
      say(r9);
    } else console.log("   (침투 구역 없음)");
  }
  // 표에 든 맵 · 지역 맵이 표를 찾는지
  {
    const r = await page.evaluate(async () => {
      const GM = await import("/js/modes/strikegimmick.js"), Z = await import("/js/modes/strikezones.js");
      return Object.keys(Z.ZONES).map((id) => [id, !!GM.gimTable(id)]);
    });
    console.log(`\n기믹 표가 있는 맵: ${r.filter((x) => x[1]).map((x) => x[0]).join(", ")}`);
    console.log(`없는 맵(기믹 없음 — 나중에 표만 채우면 된다): ${r.filter((x) => !x[1]).map((x) => x[0]).join(", ")}`);
  }
  console.log(`\n${fails ? `✗ 실패 ${fails}건` : "✓ 실패 0건"} · ${errs.length ? `페이지 오류 ${errs.length}건:\n` + errs.slice(0, 8).join("\n") : "페이지 오류 없음"}`);
  await b.close();
  process.exit(fails || errs.length ? 1 : 0);
})();
