// 보스 등장 연출 검사 (bossintro.js): 모든 보스 정의를 돌파 작전에서 소환해
//  컷 발동 · 길이(보스 5.4초 · 중간 3.0초) · 구도(전신이 레터박스·이름 카드 안 화면에 들어오고 지형에 안 가림) · 등장 동작(보이는 몸이 움직였다가 제자리로) · 컷 중 피해 없음·전투 정지 · 조종사 시점 복귀(카메라 이어짐)
//  · 같은 보스는 한 번만 · 건너뛰기(키·탭, 0.3초 전 입력은 무시) 를 확인하고, 원형(아키타입)마다 등장 장면 연속 사진을 찍는다
//  사용: node tools/dev/boss-intro-check.cjs [보스 정의 ...]   (dev 서버 http://localhost:8768, PORT 환경 변수로 바꿀 수 있다)
//  사진: tools/dev/shots/boss-intro-<원형>-<1~4>.png
const { chromium } = require("playwright");
const path = require("path");
const OUT = path.join(__dirname, "shots");
const ONLY = process.argv.slice(2);
const PORT = process.env.PORT || 8768;
const CH = { ground: ["giant", "msltank"], ship: ["cruiser", "destK"], air: ["gunK", "gunMid"] };
const MAPS = { earth: "canyon", machine: "empire", ail: "ailsea" };
const VIEWPORTS = process.env.VP ? process.env.VP.split("x").map(Number) : [960, 540];
(async () => {
  require("fs").mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  const page = await b.newPage({ viewport: { width: VIEWPORTS[0], height: VIEWPORTS[1] } });
  const errs = []; page.on("pageerror", (e) => errs.push("PAGEERROR " + e.message + " " + (e.stack || "").split("\n").slice(1, 3).join(" ")));
  page.on("console", (m) => { if (m.type() === "error" && !/404/.test(m.text())) errs.push("CONSOLE " + m.text()); });
  await page.goto(`http://localhost:${PORT}/index.html`);
  await page.waitForFunction(() => !!window.__game, null, { timeout: 30000 });
  const defs = await page.evaluate(async () => {
    const D = await import("/js/modes/bossdefs.js");
    return Object.keys(D.DEFS).filter((k) => !D.DEFS[k].grid && !(D.DEFS[k].base && D.DEFS[k].mid)).map((k) => { const d = D.DEFS[k]; return [k, d.type, d.arch, !!d.mid, !!d.indoor, Object.entries(d.fac || { machine: 1 }).sort((x, y) => y[1] - x[1])[0][0]]; });
  });
  // 소환 (컷은 그대로 둔다). 조종사 옆에 적 드론 하나: 컷 동안 쏘지도 움직이지도 않아야 한다
  const spawn = (def, type, mid, indoor, fac, wake = false) => page.evaluate(async ([def, key, stage, map, op, wake]) => {
    const g = window.__game; g.ui.hide(); g.frame = () => {};
    if (g.session) { g.session.dispose(); g.session = null; }
    const { Session } = await import("/js/session.js");
    const s = (g.session = new Session(g, { mode: "strike", map, op, difficulty: "hard" })); g.state = "play";
    for (let i = 0; i < 240; i++) s.update(1 / 60);
    const m = s.mode, c = m.combat, me = m.me;
    const C = m.home.clone().addScaledVector(m.axis, m.tight ? 30 : 90); C.y = s.world.h(C.x, C.z);
    m.target = C.clone(); if (m.si < 0) m.si = 0; m.st = m.st || { name: "검사 구역" }; m.phase = "rest"; m.restAge = -1e9;
    m._bossForce = def; m.calmOn = false; m.pre = false; m._sayQ = null;
    m.cut = null; s.player.frozen = false; s.debugCam = null; m._introSeen = new Set();
    for (let i = 0; i < 5; i++) s.update(1 / 60);
    const foe = c.spawnBot({ kind: "grunt", team: 1, pos: s.player.body.pos.clone().addScaledVector(m.axis, 14), temp: true });
    for (let i = 0; i < 20; i++) s.update(1 / 60);
    me.invulnerable = false;
    if (wake) m._sayQ = true;   // 미리 놓인 보스: 등장 연출은 교전 시작 때 (strike.js 가 하는 그대로)
    const out = m._spawnBoss(key, stage, false, C), a = out[0];
    if (wake) { const B = m.preBoss; m._sayQ = null; m.preBoss = null; for (let i = 0; i < 30; i++) s.update(1 / 60); B[0][0].introWake = true; m._bossAnnounce(B[0], B[1], B[2]); }
    const br = m.brains.find((x) => x.a === a), I = m._intro, k = m.cut;
    const o = I && I.obj;
    window.__bi = { s, m, c, a, br, I, k, foe, key, stage, C, hp0: me.hp, foe0: foe.pos.clone(), base: o ? { p: o.position.clone(), q: o.quaternion.clone(), s: o.scale.clone() } : null, maxOff: 0, frames: 0, t: 0, camJump: 0, lastCam: null, tight: !!m.tight };
    return { cut: !!k, intro: !!I, style: I && I.style, arch: I && I.arch, dur: k && k.dur, mid: k && k.mid, name: a.name, themed: !!(br && br.T), def: br && br.T && br.T.key, frozen: s.player.frozen, tight: !!m.tight, camOk: 1 };
  }, [def, indoor ? "giant" : CH[type][mid ? 1 : 0], !mid, indoor ? "city" : MAPS[fac] || "empire", indoor ? 6 : 9, wake]);
  // 컷을 t 초까지(또는 끝날 때까지) 돌린다
  const run = (until) => page.evaluate((until) => {
    const B = window.__bi, { s, m, I } = B, o = I && I.obj;
    while (m.cut && B.t < until - 1e-6) {
      s.update(1 / 60); B.t += 1 / 60; B.frames++;
      if (m.cut && o) B.maxOff = Math.max(B.maxOff, o.position.distanceTo(I.base.p) * (I.applied ? 1 : 0), Math.abs(o.scale.y / I.base.s.y - 1) * 10 * (I.applied ? 1 : 0));
      const cp = s.camera.position.clone(); if (B.lastCam) B.camJump = Math.max(B.camJump, cp.distanceTo(B.lastCam)); B.lastCam = cp;
    }
    s.render();
    return { t: B.t, cut: !!m.cut, mix: m.cut ? m.cut.mix : 0 };
  }, until);
  // 정지 구간 구도 검사: 몸의 바운딩 박스 여덟 모서리를 화면(NDC)에 투영 → 좌우 ±0.98 · 위(레터박스 아래) 0.78 · 아래(이름 카드 위) -0.5 안, 몸 가운데가 지형에 안 가림
  const frame = () => page.evaluate(async () => {
    const T = await import("/vendor/three.module.min.js"), BI = await import("/js/modes/bossintro.js"), B = window.__bi, { s, I } = B, o = I && I.obj;
    if (!o) return { ok: true, why: "" };
    const cam = s.camera; cam.updateMatrixWorld(); cam.updateProjectionMatrix();
    const bx = BI.visibleBounds(o), pts = [];
    for (const x of [bx.min.x, bx.max.x]) for (const y of [bx.min.y, bx.max.y]) for (const z of [bx.min.z, bx.max.z]) pts.push(new T.Vector3(x, y, z).project(cam));
    const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y), behind = pts.some((p) => p.z > 1);
    const r = { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
    const c = bx.getCenter(new T.Vector3()), vis = s.world.col.visible(cam.position, c, 2, I.a.unit || null);
    const why = [];
    if (behind) why.push("몸이 카메라 뒤");
    if (r.x0 < -0.99 || r.x1 > 0.99) why.push(`가로 밖 ${r.x0.toFixed(2)}~${r.x1.toFixed(2)}`);
    if (r.y1 > 0.8) why.push(`위로 잘림 ${r.y1.toFixed(2)}`);
    if (r.y0 < -0.55) why.push(`이름 카드에 걸림 ${r.y0.toFixed(2)}`);
    if (!vis) why.push("가운데가 가려짐");
    return { ok: !why.length, why: why.join(", "), r, fov: cam.fov, d: cam.position.distanceTo(c), vis: I.camVis };
  });
  const after = () => page.evaluate(() => {
    const B = window.__bi, { s, m, c, a, I, foe } = B, o = I && I.obj, me = m.me;
    // 컷이 끝난 다음 프레임: 조종사 카메라와 이어지는지 (마지막 컷 프레임과의 거리)
    const back = o ? { dp: o.position.distanceTo(I.base.p), ds: o.scale.distanceTo(B.base.s), dq: 1 - Math.abs(o.quaternion.dot(I.base.q)), ap: I.applied } : null;
    const before = s.camera.position.clone(); s.update(1 / 60); const jump = s.camera.position.distanceTo(before);
    const r = { t: B.t, maxOff: B.maxOff, hp: me.hp, hp0: B.hp0, frozen: s.player.frozen, dbg: !!s.debugCam, intro: !!m._intro, foeMove: foe.pos.distanceTo(B.foe0), jump, camJump: B.camJump, bar: !!(a.bossBar), boss: !!s.game.music.boss };
    r.back = back;
    return r;
  });
  const again = () => page.evaluate(() => { const B = window.__bi, { m } = B; const out = m._spawnBoss(B.key, B.stage, false, B.C); return { cut: !!m.cut, same: out[0].name === B.a.name, name: out[0].name }; });
  const fails = [], report = [], seenArch = new Set();
  const cases = defs.filter((c) => !ONLY.length || ONLY.includes(c[0])).sort((x, y) => x[3] - y[3]);   // 사진은 스테이지 보스 것으로 (중간 보스는 뒤에)
  for (const [def, type, arch, mid, indoor, fac] of cases) {
    const r0 = await spawn(def, type, mid, indoor, fac);
    const tag = `${def} [${type}/${arch}${mid ? "/mid" : ""}${indoor ? "/indoor" : ""}]`;
    if (!r0.themed || r0.def !== def) { report.push(`-- ${tag}: 이 맵에서는 소환되지 않음 (${r0.def || r0.name}) — 건너뜀`); if (!indoor) fails.push(`${def}: 테마 보스가 아님`); continue; }
    if (!r0.cut || !r0.intro || !r0.frozen) { fails.push(`${def}: 컷이 시작되지 않음`); continue; }
    const want = mid ? 3.0 : 5.4;
    if (Math.abs(r0.dur - want) > 1e-6 || r0.mid !== mid) fails.push(`${def}: 컷 길이 ${r0.dur} (기대 ${want})`);
    const shots = !seenArch.has(arch + (indoor ? ":in" : "")); seenArch.add(arch + (indoor ? ":in" : ""));
    const marks = mid ? [0.5, 1.0, 1.6, 2.1] : [0.7, 1.7, 2.9, 3.7];
    for (let i = 0; i < marks.length; i++) { const st = await run(marks[i]); if (!st.cut) { fails.push(`${def}: 컷이 ${st.t.toFixed(2)}초에 일찍 끝남`); break; } if (shots) await page.screenshot({ path: `${OUT}/boss-intro-${arch}${indoor ? "-in" : ""}-${i + 1}.png` }); }
    // 구도: 정지 구간(등장 동작이 끝난 뒤)에서 전신 바운딩 박스를 화면에 투영
    await run(want - (mid ? 0.55 : 0.85) - 0.05);
    const fr = await frame();
    if (shots) await page.screenshot({ path: `${OUT}/boss-intro-${arch}${indoor ? "-in" : ""}-hold.png` });
    if (!fr.ok) fails.push(`${def}: 구도 문제 ${fr.why}`);
    await run(99);
    const r = await after();
    if (Math.abs(r.t - want) > 0.06) fails.push(`${def}: 컷이 ${r.t.toFixed(2)}초 걸림 (기대 ${want})`);
    if (r0.style !== "none" && r.maxOff < 1) fails.push(`${def}: 등장 동작이 보이지 않음 (최대 이동 ${r.maxOff.toFixed(2)})`);
    if (r.hp < r.hp0 - 1e-6) fails.push(`${def}: 컷 중 피해 ${r.hp0} → ${r.hp}`);
    if (r.foeMove > 0.6) fails.push(`${def}: 컷 중 적이 움직임 ${r.foeMove.toFixed(2)}m`);
    if (r.frozen || r.dbg || r.intro) fails.push(`${def}: 컷 뒤 정리 안 됨 frozen=${r.frozen} debugCam=${r.dbg} intro=${r.intro}`);
    if (r.back && (r.back.ap || r.back.ds > 1e-6 || r.back.dq > 2e-3 || r.back.dp > 0.6)) fails.push(`${def}: 몸이 제자리로 안 돌아옴 dp=${r.back.dp.toFixed(3)} ds=${r.back.ds.toExponential(1)} dq=${r.back.dq.toExponential(1)}`);
    if (r.jump > 1.5) fails.push(`${def}: 복귀 때 카메라가 튐 ${r.jump.toFixed(2)}m`);
    if (!r.bar) fails.push(`${def}: 체력바 없음`);
    if (!r.boss) fails.push(`${def}: 보스 곡으로 바뀌지 않음`);
    const ag = await again();
    if (ag.same && ag.cut) fails.push(`${def}: 같은 보스인데 컷이 또 나옴`);
    report.push(`ok ${tag} ${r0.name} · ${r0.style} · 구도 x${fr.r.x0.toFixed(2)}..${fr.r.x1.toFixed(2)} y${fr.r.y0.toFixed(2)}..${fr.r.y1.toFixed(2)} · ${r.t.toFixed(2)}초 · 최대 이동 ${r.maxOff.toFixed(1)}m · 복귀 카메라 차이 ${r.jump.toFixed(2)}m · 카메라 자리 ${fr.vis >= 5 ? "보임" : "일부 가림(" + fr.vis + "/6)"} · 재등장 컷 ${ag.same ? (ag.cut ? "있음(오류)" : "없음") : "다른 이름"}`);
  }
  // 미리 놓인(교전 전부터 서 있던) 보스: 하늘·땅속이 아니라 제자리에서 깨어난다
  if (!ONLY.length || ONLY.includes("wake")) for (const d of ["b_colossus", "b_halo"]) {
    const c0 = defs.find((c) => c[0] === d); if (!c0) continue;
    const r0 = await spawn(c0[0], c0[1], c0[3], c0[4], c0[5], true);
    if (!r0.cut || r0.style !== "wake") { fails.push(`깨어남(${d}): 컷 ${r0.cut} · 동작 ${r0.style}`); continue; }
    const marks = [0.7, 1.7, 2.9, 3.7];
    for (let i = 0; i < 4; i++) { await run(marks[i]); await page.screenshot({ path: `${OUT}/boss-intro-wake-${c0[2]}-${i + 1}.png` }); }
    await run(99); const r = await after();
    if (r.maxOff < 1) fails.push(`깨어남(${d}): 동작이 보이지 않음 ${r.maxOff.toFixed(2)}`);
    if (r.maxOff > 12) fails.push(`깨어남(${d}): 너무 크게 움직임 ${r.maxOff.toFixed(1)}m (제자리에서 깨어나야 한다)`);
    if (r.frozen || r.dbg || r.intro || r.hp < r.hp0 - 1e-6) fails.push(`깨어남(${d}): 정리·피해 문제`);
    report.push(`ok 깨어남 ${d}: wake · ${r.t.toFixed(2)}초 · 최대 이동 ${r.maxOff.toFixed(1)}`);
  }
  // 건너뛰기: 0.2초의 입력은 무시 · 0.6초에 키 → 0.35초 안에 끝 · 탭도 같다
  if (!ONLY.length) for (const how of ["key", "tap"]) {
    const c0 = defs.find((c) => c[0] === (how === "key" ? "b_colossus" : "m_hound")) || defs[0];
    await spawn(c0[0], c0[1], c0[3], c0[4], c0[5]);
    const ev = () => page.evaluate((how) => { window.dispatchEvent(how === "key" ? new KeyboardEvent("keydown", { key: "a" }) : new PointerEvent("pointerdown", { clientX: 300, clientY: 200 })); }, how);
    await run(0.2); await ev(); const s1 = await run(0.45);
    if (!s1.cut) fails.push(`건너뛰기(${how}): 0.2초 입력에 끝남 (0.3초 전 입력은 무시해야 한다)`);
    await ev(); const s2 = await run(99); const r = await after();
    if (s2.t > 0.45 + 0.9) fails.push(`건너뛰기(${how}): ${s2.t.toFixed(2)}초에 끝남`);
    if (r.frozen || r.dbg || r.intro || (r.back && (r.back.ap || r.back.ds > 1e-6 || r.back.dp > 0.6))) fails.push(`건너뛰기(${how}): 정리 안 됨`);
    if (r.jump > 1.5) fails.push(`건너뛰기(${how}): 복귀 때 카메라가 튐 ${r.jump.toFixed(2)}m`);
    report.push(`ok 건너뛰기(${how}) ${c0[0]}: ${s2.t.toFixed(2)}초에 끝 · 복귀 카메라 차이 ${r.jump.toFixed(2)}m`);
  }
  console.log(report.join("\n"));
  if (errs.length) console.log("오류:\n" + [...new Set(errs)].slice(0, 12).join("\n"));
  if (fails.length) console.log("실패:\n" + fails.join("\n"));
  console.log(fails.length || errs.length ? `boss intro FAILED (${fails.length} 실패, ${errs.length} 오류)` : `boss intro ok — ${report.filter((x) => x.startsWith("ok")).length} cases`);
  await b.close();
  process.exit(fails.length || errs.length ? 1 : 0);
})();
