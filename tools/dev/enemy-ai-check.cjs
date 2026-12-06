// 적 지상 유닛·함선 AI 점검: 움직이며 쏘는가 · 여럿이 에워싸는가 · 멀리 있던 무리가 합류하는가 (js/unittactics.js · enemies.js)
//  장면마다 정해진 시간 동안 유닛별 이동 거리 · 멈춰 있던 시간 비율 · 사격 횟수 · 플레이어와의 거리 · 플레이어 둘레 방위 분포를 잰다
//   ground   지상 8종(전차 4 · 보행 로봇 4)을 한쪽에 모아 놓고, 조종사는 떠 있다가 30초에 120m 옆으로 옮긴다 (재배치를 보는 장면)
//   ships    전투함·구축함·순양함·항모·기함 — 현측을 보이는 정도(0 = 뱃머리·고물 · 1 = 옆구리)도 잰다
//   support  가까운 무리(교전) + 190m 밖 무리(사거리 밖) — 먼 무리가 다가오는가
//   dodge    조종사가 22 m/s 로 옆으로 계속 나는 동안 맞은 피해 (피할 수 있는가 — 이전과 비슷해야 한다)
//  사용: node tools/dev/enemy-ai-check.cjs [--save 이름] [--compare 이름] [--shots] [--map airbase] [--seeds 3] [장면 ...]
//   --save before  → tools/dev/shots/enemy-ai-before.json 에 적는다 (고치기 전 커밋에서 한 번 — 예: git archive <커밋> sim 을 풀어 다른 포트로 띄우고 PORT=… 로)
//   --compare before → 그 수치와 나란히 찍는다 · --shots → tools/dev/shots/enemy-ai-<장면>-<n>.png
//   PORT 환경 변수 (기본 8770)
const { chromium } = require("playwright");
const fs = require("fs");
const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf("--" + k); return i >= 0 ? argv[i + 1] : d; };
const SAVE = opt("save", ""), CMP = opt("compare", ""), SHOTS = argv.includes("--shots"), MAP = opt("map", "airbase"), PORT = process.env.PORT || 8770;
const flagsWithArg = new Set(["--save", "--compare", "--map", "--seeds"]), SEEDS = +opt("seeds", 3);
const ONLY = argv.filter((a, i) => !a.startsWith("--") && !flagsWithArg.has(argv[i - 1]));
const OUT = __dirname + "/shots";
const SCENES = ["ground", "ships", "support", "dodge"].filter((s) => !ONLY.length || ONLY.includes(s));

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  const page = await b.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = []; page.on("pageerror", (e) => errs.push(e.message + " " + (e.stack || "").split("\n").slice(1, 3).join(" ")));
  await page.goto(`http://localhost:${PORT}/index.html`);
  await page.waitForFunction(() => !!window.__game, null, { timeout: 30000 });
  const res = {};
  const runs = {};
  for (const scene of SCENES) for (let seed = 0; seed < SEEDS; seed++) {
    await page.evaluate(async ({ scene, map, seed }) => {
      const g = window.__game; g.ui.hide(); g.frame = () => {};
      if (g.session) { g.session.dispose(); g.session = null; }
      // 씨앗 난수: 장면마다 같은 흐름
      let sd = 12345 + scene.length * 977 + seed * 7919; Math.random = () => ((sd = (sd * 1664525 + 1013904223) >>> 0) / 4294967296);
      const { Session } = await import("/js/session.js"), THREE = await import("/vendor/three.module.min.js"), V3 = THREE.Vector3;
      const s = (g.session = new Session(g, { mode: "strike", map, op: 3, difficulty: "normal" })); g.state = "play";
      for (let i = 0; i < 120; i++) s.update(1 / 60);
      const m = s.mode, c = m.combat, w = s.world, me = m.me, B = s.player.body;
      m.phase = "rest"; m.restAge = -1e9;   // 작전 흐름은 세워 둔다 (미리 놓인 적은 잠잠한 채 멀리)
      for (const id of ["bossLine"]) { const e = document.getElementById(id); if (e) e.style.visibility = "hidden"; }
      const C = m.home.clone().addScaledVector(m.axis, 70); C.y = w.h(C.x, C.z);
      const ax = m.axis.clone().setY(0).normalize(), lat = new V3(-ax.z, 0, ax.x);
      const at = (f, l) => { const p = C.clone().addScaledVector(ax, f).addScaledVector(lat, l); p.y = w.h(p.x, p.z); return p; };
      for (const a of c.actors.slice()) if (a !== me && a.team === 0 && a.alive && !a.static) c.removeActor(a);   // 윙맨은 뺀다 (적이 누구에게 죽는지 흔들리지 않게)
      const T = { s, m, c, w, me, B, C, at, units: [], t: 0, hurt: 0, V3 };
      const add = (type, f, l, grp = 0) => { const p = at(f, l), a = c.units.spawn(type, { pos: p, near: true, home: p.clone(), rank: 6 }); const u = a.unit; T.units.push({ type, a, u, grp, path: 0, still: 0, n: 0, shots: 0, dSum: 0, dMin: 1e9, dMax: 0, side: 0, last: u.group.position.clone(), cg: 0, d0: 0, brg: [] }); return a; };
      // 사격 횟수: 레이저·미사일은 발사 함수에서, 곡사 포격은 재장전 값이 뛰는 순간으로
      const by = new Map(); const find = (a) => by.get(a) || by.get(a && a.unit && a.unit.root);
      const fl = c.fireLaser.bind(c), fm = c.fireMissile.bind(c);
      c.fireLaser = (a, ...r) => { const e = find(a); if (e) e.shots++; return fl(a, ...r); };
      c.fireMissile = (a, ...r) => { const e = find(a); if (e) e.shots++; return fm(a, ...r); };
      let P = at(0, 0); P.y += 26;
      if (scene === "ground") { let i = 0; for (const k of ["tank", "lighttank", "heavytank", "missiletank", "aa", "sniperbot", "shieldbot", "mortarbot"]) { add(k, 75 + (i % 2) * 22, -42 + i * 12); i++; } }
      else if (scene === "ships") { P.y += 14; let i = 0; for (const k of ["frigate", "destroyer", "cruiser", "carrier", "flagship"]) { add(k, 120 + i * 12, -80 + i * 40); i++; } }
      else if (scene === "support") { add("aa", 60, -10); add("tank", 70, 14); add("shieldbot", 200, -20, 1); add("mortarbot", 215, 0, 1); add("tank", 205, 22, 1); add("frigate", 250, 0, 1); }
      else if (scene === "dodge") { let i = 0; for (const k of ["tank", "lighttank", "aa", "sniperbot", "shieldbot", "mortarbot", "missiletank"]) { add(k, 80 + (i % 2) * 20, -36 + i * 12); i++; } add("frigate", 130, 0); }
      for (const e of T.units) by.set(e.a, e);
      T.P = P; T.scene = scene; T.lat = lat; T.ax = ax;
      T.frame = (dt) => {
        const t = T.t;
        if (scene === "ground" && t >= 30) { P.copy(at(20, 120)); P.y += 26; }
        if (scene === "dodge") { const k = Math.sin(t * 22 / 60); P.copy(at(0, 60 * k)); P.y += 26 + 6 * Math.sin(t * 0.9); B.vel.copy(lat).multiplyScalar(22 * Math.cos(t * 22 / 60)); } else B.vel.set(0, 0, 0);
        B.pos.copy(P);
        T.hurt += me.maxHp - me.hp; me.hp = me.maxHp; me.alive = true;
        s.update(dt); T.t += dt;
        for (const e of T.units) {
          if (!e.a.alive) continue;
          const g = e.u.group.position, d = Math.hypot(g.x - e.last.x, g.z - e.last.z);
          e.path += d; if (d / dt < 0.3) e.still += dt; e.last.copy(g); e.n++;
          const dp = Math.hypot(g.x - P.x, g.z - P.z); e.dSum += dp; e.dMin = Math.min(e.dMin, dp); e.dMax = Math.max(e.dMax, dp); if (e.n === 60) e.d0 = dp; e.d1 = dp;
          const yaw = e.u.group.rotation.y, hx = -Math.sin(yaw), hz = -Math.cos(yaw); e.side += Math.abs(hx * (P.z - g.z) - hz * (P.x - g.x)) / Math.max(1, dp);
          if (e.type === "mortarbot") { const cg = e.u.cool.gun || 0; if (cg > e.cg + 1) e.shots++; e.cg = cg; }
        }
      };
      // 방위 분포: 플레이어에서 본 유닛 방위의 가장 큰 빈 틈 → 둘러싼 호(360 − 틈)
      T.arc = () => { const A = T.units.filter((e) => e.a.alive).map((e) => Math.atan2(e.u.group.position.z - P.z, e.u.group.position.x - P.x)).sort((x, y) => x - y); if (A.length < 2) return 0; let gap = A[0] + Math.PI * 2 - A[A.length - 1]; for (let i = 1; i < A.length; i++) gap = Math.max(gap, A[i] - A[i - 1]); return 360 - gap * 180 / Math.PI; };
      T.cam = (k = 1) => { const tgt = new V3(); let n = 0; for (const e of T.units) if (e.a.alive) { tgt.add(e.u.group.position); n++; } tgt.multiplyScalar(1 / Math.max(1, n)); tgt.lerp(P, 0.4); const d = 150 * k; s.camera.position.set(tgt.x - T.ax.x * d * 0.5 + T.lat.x * d * 0.35, tgt.y + d * 0.62, tgt.z - T.ax.z * d * 0.5 + T.lat.z * d * 0.35); s.camera.lookAt(tgt); s.camera.fov = 50; s.camera.updateProjectionMatrix(); s.camera.updateMatrixWorld(); if (w.follow) w.follow(s.camera, tgt); s.render(); s.render(); };
      window.__T = T;
    }, { scene, map: MAP, seed });
    const DUR = scene === "ground" ? 60 : scene === "dodge" ? 45 : 50, arcs = [], t0 = Date.now(); let cpu = 0;
    for (let sec = 0; sec < DUR; sec++) {
      cpu += await page.evaluate(() => { const T = window.__T, a = performance.now(); for (let i = 0; i < 30; i++) T.frame(1 / 30); return performance.now() - a; });
      arcs.push(await page.evaluate(() => window.__T.arc()));
      if (SHOTS && !seed && (sec === 8 || sec === 24 || sec === DUR - 4)) { await page.evaluate(() => window.__T.cam()); await page.screenshot({ path: `${OUT}/enemy-ai-${scene}-${sec}.png` }); }
    }
    const r = await page.evaluate(() => { const T = window.__T; return { hurt: Math.round(T.hurt), units: T.units.map((e) => ({ type: e.type, grp: e.grp, alive: e.a.alive, path: Math.round(e.path), still: +(e.still / Math.max(1e-6, e.n / 30)).toFixed(2), shots: e.shots, d: Math.round(e.dSum / Math.max(1, e.n)), dMin: Math.round(e.dMin), dMax: Math.round(e.dMax), d0: Math.round(e.d0), d1: Math.round(e.d1), side: +(e.side / Math.max(1, e.n)).toFixed(2) })) }; });
    const tail = arcs.slice(-20);
    r.arcEnd = Math.round(tail.reduce((a, x) => a + x, 0) / tail.length); r.arcMax = Math.round(Math.max(...arcs)); r.arcMid = scene === "ground" ? Math.round(arcs.slice(18, 30).reduce((a, x) => a + x, 0) / 12) : undefined;
    r.msPerFrame = +(cpu / (DUR * 30)).toFixed(2); r.dur = DUR;
    (runs[scene] || (runs[scene] = [])).push(r);
    void t0;
  }
  // 씨앗 여러 개의 평균 (한 번의 흐름은 작은 차이에도 크게 달라진다)
  const avg = (L, f, d = 0) => +(L.reduce((a, x) => a + f(x), 0) / L.length).toFixed(d);
  for (const sc of Object.keys(runs)) {
    const L = runs[sc], r0 = L[0];
    res[sc] = { dur: r0.dur, seeds: L.length, hurt: avg(L, (r) => r.hurt), arcEnd: avg(L, (r) => r.arcEnd), arcMax: avg(L, (r) => r.arcMax), arcMid: r0.arcMid === undefined ? undefined : avg(L, (r) => r.arcMid), msPerFrame: avg(L, (r) => r.msPerFrame, 2),
      units: r0.units.map((u, i) => ({ type: u.type, grp: u.grp, alive: L.every((r) => r.units[i].alive), path: avg(L, (r) => r.units[i].path), still: avg(L, (r) => r.units[i].still, 2), shots: avg(L, (r) => r.units[i].shots), d: avg(L, (r) => r.units[i].d), dMin: avg(L, (r) => r.units[i].dMin), dMax: avg(L, (r) => r.units[i].dMax), d0: avg(L, (r) => r.units[i].d0), d1: avg(L, (r) => r.units[i].d1), side: avg(L, (r) => r.units[i].side, 2) })) };
  }
  await b.close();
  if (SAVE) fs.writeFileSync(`${OUT}/enemy-ai-${SAVE}.json`, JSON.stringify(res, null, 1));
  const old = CMP && fs.existsSync(`${OUT}/enemy-ai-${CMP}.json`) ? JSON.parse(fs.readFileSync(`${OUT}/enemy-ai-${CMP}.json`, "utf8")) : null;
  const pad = (v, n) => String(v).padEnd(n), cmp = (a, b) => (b === undefined || b === null ? `${a}` : `${b}→${a}`);
  let bad = 0;
  for (const sc of Object.keys(res)) {
    const r = res[sc], o = old && old[sc];
    console.log(`\n── ${sc} (${r.dur}초 · ${MAP} · 씨앗 ${r.seeds}개 평균) ── 둘러싼 호 끝 20초 평균 ${cmp(r.arcEnd, o && o.arcEnd)}° · 최대 ${cmp(r.arcMax, o && o.arcMax)}°${r.arcMid !== undefined ? ` · 옮기기 전(18~30초) ${cmp(r.arcMid, o && o.arcMid)}°` : ""} · 조종사가 맞은 피해 ${cmp(r.hurt, o && o.hurt)} · 프레임당 ${cmp(r.msPerFrame, o && o.msPerFrame)}ms`);
    console.log(`  ${pad("유닛", 14)}${pad("이동 m", 14)}${pad("멈춘 비율", 14)}${pad("사격", 12)}${pad("평균 거리", 14)}${pad("처음→끝 거리", 22)}현측`);
    r.units.forEach((u, i) => { const p = o && o.units[i] && o.units[i].type === u.type ? o.units[i] : {};
      console.log(`  ${pad(u.type + (u.grp ? "*" : ""), 14)}${pad(cmp(u.path, p.path), 14)}${pad(cmp(u.still, p.still), 14)}${pad(cmp(u.shots, p.shots), 12)}${pad(cmp(u.d, p.d), 14)}${pad(`${u.d0}→${u.d1}` + (p.d1 !== undefined ? ` (전 ${p.d0}→${p.d1})` : ""), 22)}${cmp(u.side, p.side)}${u.alive ? "" : "  (격파)"}`); });
    const mv = r.units.reduce((a, u) => a + u.path, 0), sh = r.units.reduce((a, u) => a + u.shots, 0);
    console.log(`  합계: 이동 ${cmp(mv, o && o.units.reduce((a, u) => a + u.path, 0))}m · 사격 ${cmp(sh, o && o.units.reduce((a, u) => a + u.shots, 0))}회`);
    if (o && !SAVE) {   // 통과 기준 (이전 대비): 덜 움직이거나 사격이 크게 줄면 실패
      const mv0 = o.units.reduce((a, u) => a + u.path, 0), sh0 = o.units.reduce((a, u) => a + u.shots, 0);
      if (sc === "ships") {   // 함선은 예전에도 궤도를 돌았다 → 이동량이 아니라 표적과의 거리·현측으로 본다
        const m = (L, k) => L.reduce((a, u) => a + u[k], 0) / L.length;
        if (mv < mv0) { bad++; console.log("  ✗ 함선 이동 거리가 이전보다 줄었음"); }
        if (m(r.units, "d") > m(o.units, "d") * 0.8) { bad++; console.log("  ✗ 함선이 표적에 다가오지 않음 (평균 거리가 이전의 80% 넘음)"); }
        if (m(r.units, "side") < m(o.units, "side")) { bad++; console.log("  ✗ 현측을 보이는 정도가 이전보다 낮음"); }
      } else if (mv < mv0 * 1.3) { bad++; console.log("  ✗ 이동 거리가 이전의 1.3배에 못 미침"); }
      if (sc === "ground" && r.arcMid < o.arcMid + 40) { bad++; console.log("  ✗ 포위(둘러싼 호)가 이전보다 40° 넘게 넓어지지 않음"); }
      if (sh < sh0 * 0.7) { bad++; console.log("  ✗ 사격이 이전의 70% 아래"); }
      if (sc === "dodge" && r.hurt > Math.max(o.hurt * 1.6, o.hurt + 60)) { bad++; console.log("  ✗ 움직이는 조종사가 맞는 피해가 이전의 1.6배 넘음"); }
      if (sc === "support") { const far = r.units.filter((u) => u.grp); if (!far.some((u) => u.d1 < u.d0 - 40)) { bad++; console.log("  ✗ 먼 무리가 다가오지 않음"); } }
    }
  }
  if (errs.length) { bad++; console.log("\n페이지 오류:\n" + errs.slice(0, 6).join("\n")); }
  console.log(old && !SAVE ? `\n${bad ? `실패 ${bad}건` : "enemy-ai ok"}` : `\n(비교 기준 없음 — --compare before)${errs.length ? " · 오류 있음" : ""}`);
  process.exit(bad && old ? 1 : 0);
})();
