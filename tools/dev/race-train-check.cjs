// 레이싱 전용 맵·비행훈련장 점검
//  node tools/dev/race-train-check.cjs [--part=race,train,old,perf,shots,top] [--maps=id,id] [--q=high] [--ai=1]
//   race  : 새 코스마다 — 출발 자리·게이트 중심·틀(외곽선)이 지형·구조물 속에 있지 않은지, 게이트 사이 레이싱 라인이 막히지 않았는지,
//           라인을 따라 날아(1.4배 게이트 판정 그대로) 모든 게이트를 차례로 통과하고 랩이 끝나는지(가운데 · 가장자리 0.6 오프셋),
//           AI 라이벌 5기가 끝까지 완주하는지
//   train : 훈련장 3곳 × 과목 — 과목이 불러와지고, 첫 과제가 가능한지(표지가 막힌 곳에 있지 않은지·출발 자리가 비어 있는지),
//           과목의 모든 과제 지점(링·정점·착륙장)이 막힌 곳에 있지 않은지
//   old   : 옛 코스(기존 맵 전부)의 1.4배 게이트가 구조물·지형에 파묻히지 않는지 (보고만)
//   perf  : 새 맵·훈련장의 삼각형·그리기 호출 수 (높음/보통)
//   shots : 스크린숏 → tools/dev/shots/race-*.png · train-*.png  (휴대폰 844x390 터치 · 데스크톱 1280x720, HUD 포함)
//   top   : 위에서 본 지도 + 코스 → tools/dev/shots/race-top-<맵>.png
const { chromium } = require("playwright");
const path = require("path"), fs = require("fs");
const args = process.argv.slice(2), opt = (k, d) => { const a = args.find((x) => x.startsWith("--" + k + "=")); return a ? a.slice(k.length + 3) : d; };
const PORT = opt("port", process.env.PORT || 8765), URL = `http://localhost:${PORT}/index.html`;
const PARTS = opt("part", "race,train,old,perf").split(","), ONLY = opt("maps", "").split(",").filter(Boolean), Q = opt("q", "high"), AI_LAPS = +opt("ai", 1);
const SHOTS = path.join(__dirname, "shots");
const ARGS = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"];
const has = (p) => PARTS.includes(p);

async function boot(b, vp, touch = false) {
  const ctx = await b.newContext({ viewport: vp, hasTouch: touch, isMobile: touch, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  page.setDefaultTimeout(0);
  const errs = [];
  page.on("pageerror", (e) => errs.push("PAGEERROR " + e.message + " " + (e.stack || "").split("\n")[1]));
  page.on("console", (m) => { if (m.type() === "error" && !/404|Failed to load resource/.test(m.text())) errs.push("console: " + m.text().slice(0, 200)); });
  await page.addInitScript(() => { try { localStorage.setItem("fpv-tutorial-v1", JSON.stringify({ done: { welcome: 1, main: 1, story: 1, hangar: 1, flight: 1 } })); } catch (_) {} });
  await page.goto(URL, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => !!window.__game, null, { timeout: 120000 });
  return { page, errs, ctx };
}

// ── 페이지 안에서 쓰는 공용 도구 (문자열로 넣는다) ──
const LIB = `
window.__lib = {
  async open(cfg, q) {
    const g = window.__game; g.ui.hide(); g.frame = () => {};
    const { settings } = await import("/js/config.js"); settings.quality = q || "high"; g.applyQuality();
    const { Session } = await import("/js/session.js");
    if (g.session) { g.session.dispose(); g.session = null; }
    const s = (g.session = new Session(g, cfg)); g.state = "play";
    return s;
  },
  // 게이트 모양 표본점(월드): 틀 위의 점들 / 통과 구멍 안쪽의 점들
  gatePts(G, THREE, k = 1) {
    const out = [], inner = [], V = (x, y) => new THREE.Vector3(x, y, 0).applyQuaternion(G.q).add(G.pos);
    if (G.type === "ring" || G.type === "hoop") { const R = G.r * k; for (let j = 0; j < 24; j++) { const a = j / 24 * Math.PI * 2; out.push(V(Math.cos(a) * (R + 0.2), Math.sin(a) * (R + 0.2))); if (j % 3 === 0) inner.push(V(Math.cos(a) * R * 0.6, Math.sin(a) * R * 0.6)); } }
    else if (G.type === "zone") { const F = G.face; F.lo.forEach((lo, i) => { for (const t of [0.35, 0.5, 0.65]) if (F.hi[i] - lo > 3) inner.push(V((F.x0 + i * F.dx) * 0.85, lo + (F.hi[i] - lo) * t)); }); }   // 지형 단면: 칸마다 뚫린 높이의 가운데
    else if (G.type === "flag") { for (let i = 0; i < 8; i++) for (const s of [-1, 1]) out.push(V(s * G.w / 2, 0.5 + (G.h - 0.5) * i / 7)); }
    else if (G.type === "square") { const hw = G.w / 2 * k, hh = G.h / 2 * k; for (let k = 0; k < 8; k++) { const t = k / 8; for (const [x, y] of [[-hw + 2 * hw * t, -hh], [hw, -hh + 2 * hh * t], [hw - 2 * hw * t, hh], [-hw, hh - 2 * hh * t]]) out.push(V(x * 1.04, y * 1.04)); } for (const [x, y] of [[-0.6, -0.6], [0.6, -0.6], [0.6, 0.6], [-0.6, 0.6]]) inner.push(V(hw * x, hh * y)); }
    else { const R = (G.r || 3) * k; for (let j = 0; j <= 12; j++) { const a = j / 12 * Math.PI; out.push(V(Math.cos(a) * (R + 0.2), Math.sin(a) * (R + 0.2))); } }
    return { out, inner };
  },
};
`;

async function raceChecks(b, which = "new") {
  const { page, errs } = await boot(b, { width: 960, height: 540 });
  await page.evaluate(LIB);
  const maps = await page.evaluate(async (which) => { const I = await import("/js/maps/index.js"); return (which === "old" ? I.MAP_LIST : I.RACE_MAP_LIST).filter((m) => m.tracks && m.tracks.length).map((m) => ({ id: m.id, tracks: m.tracks.map((t) => t.id) })); }, which);
  let fail = 0;
  for (const m of maps) {
    if (ONLY.length && !ONLY.includes(m.id)) continue;
    for (const tid of m.tracks) {
      const r = await page.evaluate(async ({ id, tid, Q, AI_LAPS, which }) => {
        const THREE = await import("/vendor/three.module.min.js");
        const L = window.__lib, bad = [], out = [];
        const t0 = performance.now();
        const s = await L.open({ mode: "race", map: id, track: tid, laps: 2, rivals: 5, difficulty: "hard" }, Q);
        const buildMs = Math.round(performance.now() - t0);
        const m = s.mode, w = s.world, col = w.col, n = m.gates.length;
        out.push(`gates ${n} (구간 ${m.gates.filter((g) => g.type === "zone").length} · 1.8배 ${m.gates.filter((g) => g.type !== "zone" && (g.def.k || 1.8) === 1.8).length}) · line ${m.L.toFixed(0)}m · build ${buildMs}ms`);
        const body = s.player.body;
        // 출발 자리
        if (col.blocked(body.pos, 0.7) && body.pos.y - w.h(body.pos.x, body.pos.z) > 0.6 && col.blocked(body.pos, 0.2)) bad.push("출발 자리가 막힘");   // 출발대(기둥 위 발판)에 서 있는 것은 막힘이 아니다
        const sp = body.pos, g0 = m.gates[0].center(new THREE.Vector3());
        out.push(`start→gate1 ${sp.distanceTo(g0).toFixed(0)}m, agl ${(sp.y - w.h(sp.x, sp.z)).toFixed(1)}`);
        // 게이트 중심·틀·구멍
        m.gates.forEach((G, i) => {
          const c = G.center(new THREE.Vector3());
          if (col.blocked(c, 1.2)) bad.push(`게이트 ${i + 1} 중심이 막힘`);
          const { out: ring, inner } = L.gatePts(G, THREE);
          const nb = ring.filter((p) => col.blocked(p, 0.25)).length, ni = inner.filter((p) => col.blocked(p, 0.6)).length;
          if (nb && which === "old") {   // 예전 코스: 1.4배 이전 크기에서도 막혀 있었는지 가른다
            const g0 = L.gatePts(G, THREE, 1 / (G.def.k || 1.4)), nb0 = g0.out.filter((p) => col.blocked(p, 0.25)).length;
            if (nb > nb0 + 1) bad.push(`게이트 ${i + 1}(${G.type}) 1.4배로 새로 막힘 ${nb0}→${nb}/${ring.length}`); else out.push(`(예전부터) 게이트 ${i + 1} 틀 ${nb0}→${nb}`);
          } else if (nb) bad.push(`게이트 ${i + 1}(${G.type}) 틀 ${nb}/${ring.length}곳이 지형·구조물 속`);
          if (ni && !(G.type === "zone" && ni <= Math.max(2, G.face.lo.length * 0.35))) { const ni0 = which === "old" ? L.gatePts(G, THREE, 1 / (G.def.k || 1.4)).inner.filter((p) => col.blocked(p, 0.6)).length : 0; if (ni > ni0) bad.push(`게이트 ${i + 1} 구멍 안쪽이 막힘 ${ni0}→${ni}`); }
          const minR = G.type === "zone" ? Math.min(G.w / 2, G.hi) : G.type === "flag" ? G.w / 2 : G.type === "square" ? Math.min(G.w, G.h) / 2 : G.r;
          if (minR < 2.6) bad.push(`게이트 ${i + 1} 너무 작음 ${minR.toFixed(2)}`);
        });
        // 레이싱 라인(곡선)이 막히지 않았는가
        const cv = m.curve, Ltot = m.L; let blockedAt = [], clearMin = 99;
        const P = new THREE.Vector3(), step = 1.5;
        for (let d = 0; d < Ltot; d += step) {
          cv.getPointAt(Math.min(1, d / Ltot), P);
          const agl = P.y - w.h(P.x, P.z);
          if (agl < 1.6) blockedAt.push("지면 " + agl.toFixed(1) + " @" + d.toFixed(0) + "m(" + P.x.toFixed(0) + "," + P.y.toFixed(0) + "," + P.z.toFixed(0) + ")");
          else { const hit = col.solidAt(P, 1.3); if (hit) { const q = hit.c || hit.a, r1 = (v) => Math.round(v); blockedAt.push("구조물 @" + d.toFixed(0) + "m(" + P.x.toFixed(0) + "," + P.y.toFixed(0) + "," + P.z.toFixed(0) + ") ← 충돌체 " + (hit.type === 0 ? "상자" : hit.type === 1 ? "구" : "캡슐") + " 중심 " + [r1(q.x), r1(q.y), r1(q.z)] + (hit.h ? " 반크기 " + [r1(hit.h.x), r1(hit.h.y), r1(hit.h.z)] : "")); } else clearMin = Math.min(clearMin, col.nearest(P, 6)); }
        }
        if (blockedAt.length && which === "old") out.push("(예전부터) 라인이 막힌 표본 " + blockedAt.length + "곳 — 게이트 크기와 무관"); else if (blockedAt.length) bad.push("라인이 막힘 " + blockedAt.length + "곳: " + blockedAt.slice(0, 5).join(" ; "));
        out.push("line clearance min " + clearMin.toFixed(1) + "m");
        // 날아서 통과: 카운트다운을 넘긴 뒤, 라인을 따라 0.5 m 씩 옮기며 physicsStep (offset: 가장자리 0.6)
        const pass = (off) => {
          m.state = "run"; m.next = 0; m.passed = 0; m.lap = 0; m.lapTimes = []; m._states();
          const prev = new THREE.Vector3(), cur = new THREE.Vector3(), tan = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
          const open = !m.loop, laps = m.laps, total = open ? Ltot + 3 : Ltot * (laps + 1) + 2;   // 열린 코스: 출발점에서 끝까지 한 번
          let d = open ? 0 : Ltot - 10; cv.getPointAt(((d % Ltot) + Ltot) % Ltot / Ltot, prev);
          let gi = 0;
          for (; d < total && m.state === "run"; d += 0.5) {
            const u = open ? Math.min(1, d / Ltot) : (((d % Ltot) + Ltot) % Ltot) / Ltot;
            cv.getPointAt(u, cur); cv.getTangentAt(u, tan); if (open && d > Ltot) cur.addScaledVector(tan, d - Ltot);
            right.crossVectors(tan, up).normalize();
            const g = m.gates[m.next], mr = g ? (g.type === "zone" ? Math.min(-g.lo, g.hi) : g.type === "flag" ? 3 : g.type === "square" ? Math.min(g.w, g.h) / 2 : g.r) : 0;
            cur.addScaledVector(right, off[0] * mr).addScaledVector(up, off[1] * mr);
            m.physicsStep(prev, cur); prev.copy(cur);
          }
          return { state: m.state, passed: m.passed, need: open ? n : n * laps + 1, lap: m.lap };
        };
        for (const off of (which === "old" ? [] : [[0, 0], [0.6, 0], [-0.6, 0], [0, 0.6], [0, -0.6]])) {
          const r = pass(off);
          if (r.state !== "done" || r.passed < r.need) bad.push(`통과 실패 offset ${off} → ${r.state} ${r.passed}/${r.need}`);
        }
        // AI 라이벌 완주 (laps=AI_LAPS)
        const s2 = await L.open({ mode: "race", map: id, track: tid, laps: AI_LAPS, rivals: 7, difficulty: "hard" }, Q);
        const m2 = s2.mode; m2._join(); let t = 0;
        const cap = (m2.L * AI_LAPS) / 7 + 30;
        for (let i = 0; i < 60 * 5; i++) s2.update(1 / 60);   // 카운트다운
        for (; t < cap; t += 1 / 30) { s2.update(1 / 30); if (m2.bots.every((x) => x.finished)) break; }
        const fin = m2.bots.filter((x) => x.finished).length;
        out.push(`AI finish ${fin}/${m2.bots.length} in ${t.toFixed(0)}s (line ${m2.L.toFixed(0)}m)`);
        if (fin < m2.bots.length) bad.push("AI 미완주 " + fin + "/" + m2.bots.length);
        return { bad, out };
      }, { id: m.id, tid, Q, AI_LAPS, which });
      const bad = r.bad.length;
      fail += bad ? 1 : 0;
      console.log(`${bad ? "✗" : "✓"} race ${m.id}/${tid}\n   ` + r.out.join("\n   ") + (bad ? "\n   !! " + r.bad.join("\n   !! ") : ""));
    }
  }
  if (errs.length) { fail++; console.log("페이지 오류:\n" + errs.slice(0, 6).join("\n")); }
  await page.close();
  return fail;
}


// ── 위에서 본 지도 + 코스 (개발용) ──
async function topShots(b) {
  const { page } = await boot(b, { width: 1000, height: 1000 });
  await page.evaluate(LIB);
  const maps = await page.evaluate(async () => (await import("/js/maps/index.js")).RACE_MAP_LIST.map((m) => ({ id: m.id, tracks: m.tracks.map((t) => t.id) })));
  for (const m of maps) {
    if (ONLY.length && !ONLY.includes(m.id)) continue;
    await page.evaluate(async ({ id, tid, Q }) => {
      const THREE = await import("/vendor/three.module.min.js");
      const s = await window.__lib.open({ mode: "race", map: id, track: tid, laps: 1, rivals: 0 }, Q), W = s.world, g = window.__game;
      document.querySelectorAll("#hud, .hud, canvas.hud, #touch, .tutfly").forEach((e) => (e.style.display = "none"));
      const S = W.size + 30, cam = new THREE.OrthographicCamera(-S, S, S, -S, 1, 3000);
      cam.position.set(0, 1500, 0); cam.up.set(0, 0, -1); cam.lookAt(0, 0, 0); cam.updateMatrixWorld();
      if (W.scene.fog) { W.scene.fog.near = 9000; W.scene.fog.far = 19000; }
      const cols = [0xff3030, 0x30ffff];
      const tracks = (await import("/js/maps/index.js")).MAPS[id].tracks;
      tracks.forEach((t, k) => {
        const mode = k === 0 ? s.mode : null;
        const pts = t.gates.map((q) => new THREE.Vector3(q.p[0], 400, q.p[2]));
        if (t.loop !== false) pts.push(pts[0].clone());
        const ln = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: cols[k % 2], depthTest: false, transparent: true }));
        ln.renderOrder = 99; W.scene.add(ln);
        t.gates.forEach((q, i) => { const sp = new THREE.Mesh(new THREE.SphereGeometry(i === 0 ? 7 : 4, 8, 6), new THREE.MeshBasicMaterial({ color: i === 0 ? 0xffffff : cols[k % 2], depthTest: false, transparent: true })); sp.position.set(q.p[0], 400, q.p[2]); sp.renderOrder = 100; W.scene.add(sp); });
      });
      g.state = "play"; s.hold = true; g.frame = () => {};
      g.renderer.setRenderTarget(null); g.renderer.render(W.scene, cam);
      window.__topRender = () => { g.renderer.setRenderTarget(null); g.renderer.render(W.scene, cam); };
      const f = () => { window.__topRender(); requestAnimationFrame(f); }; f();
    }, { id: m.id, tid: m.tracks[0], Q });
    await page.waitForTimeout(800);
    const out = path.join(SHOTS, `race-top-${m.id}.png`);
    await page.screenshot({ path: out, timeout: 240000 });
    console.log("top → " + path.relative(process.cwd(), out));
  }
  await page.close();
}

// ── 개발용 카메라 샷: --cam=맵,x,y,z,lx,ly,lz[,fov] (여러 번) ──
async function camShots(b) {
  const cams = args.filter((a) => a.startsWith("--cam=")).map((a) => a.slice(6).split(","));
  if (!cams.length) return;
  const { page, errs } = await boot(b, { width: 1280, height: 720 });
  await page.evaluate(LIB);
  let cur = "", idx = 0;
  for (const c of cams) {
    const id = c[0], v = c.slice(1).map(Number), tag = opt("tag", "dev");
    if (cur !== id) {
      await page.evaluate(async ({ id, Q }) => {
        const M = (await import("/js/maps/index.js")).MAPS[id];
        const s = await window.__lib.open(M.tracks && M.tracks.length ? { mode: "race", map: id, track: M.tracks[0].id, laps: 1, rivals: 0 } : { mode: "freestyle", map: id, session: "free" }, Q);
        document.querySelectorAll("#hud, .hud, canvas.hud, #touch, .tutfly").forEach((e) => (e.style.display = "none"));
        s.hold = true;
      }, { id, Q });
      cur = id;
    }
    await page.evaluate(async (v) => {
      const g = window.__game, s = g.session; s.debugCam = { pos: v.slice(0, 3), look: v.slice(3, 6), fov: v[6] || 70 };
      s.update(0.016); g.draw(s.world.scene, s.camera, s.world.bloom, s.world.exposure);
      g.renderer.getContext().finish();
    }, v);
    const out = path.join(SHOTS, `race-${tag}-${id}-${idx++}.png`);
    await page.screenshot({ path: out, timeout: 240000 });
    console.log("cam → " + path.relative(process.cwd(), out));
  }
  if (errs.length) console.log("errors:", errs.slice(0, 4).join("\n"));
  await page.close();
}


// ── 비행훈련: 과목 17개를 새 훈련장에서 연다 → 훈련 구역이 비었는지, 과제를 순서대로 해낼 수 있는지 ──
async function trainChecks(b) {
  const { page, errs } = await boot(b, { width: 960, height: 540 });
  await page.evaluate(LIB);
  const ids = await page.evaluate(async () => (await import("/js/training.js")).LESSONS.map((l) => l.id));
  let fail = 0;
  for (const lid of ids) {
    const r = await page.evaluate(async ({ lid, Q }) => {
      const THREE = await import("/vendor/three.module.min.js");
      const TR = await import("/js/training.js");
      const l = TR.LESSONS.find((x) => x.id === lid), bad = [], out = [];
      const s = await window.__lib.open(TR.lessonConfig(l), Q), m = s.mode, w = s.world, col = w.col, b = s.player.body;
      out.push(`${s.map.id}`);
      if (m.state === "demo") m.endDemo();
      for (let i = 0; i < 60 * 5 && m.state !== "run"; i++) s.update(1 / 60);
      if (m.state !== "run") bad.push("시작이 안 됨 state=" + m.state);
      // 훈련 구역: 좌우 ±30 · 앞 -6~56 · 높이 1.5~46 에 충돌체가 없어야 하고 바닥은 평평
      let nb = 0, nh = 0;
      for (let r = -30; r <= 30; r += 5) for (let f = -6; f <= 56; f += 5) {
        const p = m.P([r, 0, f]); if (Math.abs(w.h(p.x, p.z) - m.ground) > 0.3) nh++;
        for (let y = 1.5; y <= 46; y += 4.5) { const q = m.P([r, y, f]); if (col.blocked(q, 1.0)) nb++; }
      }
      if (nb) bad.push("훈련 구역 안 충돌체 표본 " + nb + "곳"); if (nh) bad.push("훈련 구역 바닥이 평평하지 않음 " + nh + "곳");
      if (col.blocked(b.pos, 0.6) && b.pos.y - w.h(b.pos.x, b.pos.z) > 0.6) bad.push("출발 자리가 막힘");
      // 과제를 하나씩 해내기 (재현 가능한 종류는 직접 움직여 확인, 그 밖의 종류는 구역만 확인)
      const done = [];
      const hold = (pos, sec, vel) => { for (let t = 0; t < sec; t += 1 / 60) { b.pos.copy(pos); b.vel.copy(vel || new THREE.Vector3()); b.omega.set(0, 0, 0); b.quat.identity(); b.onGround = false; s.update(1 / 60); } };
      for (let k = 0; k < l.tasks.length && m.state === "run"; k++) {
        const t = m.task, ti = m.ti, g = m.ground;
        if (!t) break;
        if (t.type === "alt") { const y = (t.min + (t.max ?? t.min + 4)) / 2 + (t.max ? 0 : 1); hold(m.P([0, y, 8]), (t.hold || 0) + 1.5); }
        else if (t.type === "hover") hold(t.w.clone(), t.hold + 1.2);
        else if (t.type === "rings") { for (const q of t.w.slice()) { const n = t.n[t.w.indexOf(q)]; if (col.blocked(q, 1.0)) bad.push("링 자리가 막힘 " + [q.x, q.y, q.z].map((v) => v.toFixed(0))); const a = q.clone().addScaledVector(n, -2), c = q.clone().addScaledVector(n, 2); m.physicsStep(a, c); } }
        else if (t.type === "speed") hold(m.P([0, 6, 10]), 1.0, m.fwd.clone().multiplyScalar(t.kmh / 3.6 + 4));
        else { if (t.type === "land" && t.p && col.blocked(m.P([t.p[0], 0.6, t.p[2]]), 0.4)) bad.push("착륙장이 막힘"); done.push(t.type); m.done(); }
        if (m.state === "run" && m.ti === ti) { bad.push(`과제 ${ti + 1}(${t.type}) 못 해냄`); break; }
      }
      out.push(`tasks ${l.tasks.length}` + (done.length ? ` (구역만 확인: ${done.join(",")})` : ""));
      if (m.ti < l.tasks.length) bad.push("과목이 끝나지 않음 ti=" + m.ti);
      return { bad, out };
    }, { lid, Q });
    fail += r.bad.length ? 1 : 0;
    console.log(`${r.bad.length ? "✗" : "✓"} train ${lid}  ${r.out.join(" · ")}` + (r.bad.length ? "\n   !! " + r.bad.join("\n   !! ") : ""));
  }
  if (errs.length) { fail++; console.log("페이지 오류:\n" + errs.slice(0, 6).join("\n")); }
  await page.close();
  return fail;
}

// ── 성능: 맵마다 삼각형·드로콜 (HIGH/MED/LOW) ──
async function perfChecks(b) {
  const { page, errs } = await boot(b, { width: 960, height: 540 });
  await page.evaluate(LIB);
  const maps = await page.evaluate(async () => (await import("/js/maps/index.js")).RACE_MAP_LIST.concat((await import("/js/maps/index.js")).TRAIN_MAP_LIST).map((m) => ({ id: m.id, race: !!(m.tracks && m.tracks.length), t: m.tracks && m.tracks[0] && m.tracks[0].id })));
  let fail = 0;
  for (const m of maps) {
    if (ONLY.length && !ONLY.includes(m.id)) continue;
    const row = [];
    for (const q of ["high", "med", "low"]) {
      const r = await page.evaluate(async ({ id, t, race, q }) => {
        const s = await window.__lib.open(race ? { mode: "race", map: id, track: t, laps: 1, rivals: 5 } : { mode: "freestyle", map: id, session: "free" }, q), g = window.__game;
        for (let i = 0; i < 90; i++) s.update(1 / 60);
        g.renderer.info.reset(); g.draw(s.world.scene, s.camera, s.world.bloom, s.world.exposure);
        const inf = g.renderer.info.render; return { tris: inf.triangles, calls: inf.calls };
      }, { id: m.id, t: m.t, race: m.race, q });
      row.push(`${q} ${(r.tris / 1000).toFixed(0)}k tris / ${r.calls} calls`);
      if (q === "high" && r.tris > 300000) { fail++; row.push("!! 삼각형 30만 초과"); }
    }
    console.log(`perf ${m.id}: ` + row.join(" · "));
  }
  if (errs.length) { fail++; console.log("페이지 오류:\n" + errs.slice(0, 6).join("\n")); }
  await page.close();
  return fail;
}

(async () => {
  const b = await chromium.launch({ args: ARGS });
  let fail = 0;
  if (has("top")) await topShots(b);
  if (args.some((a) => a.startsWith("--cam="))) await camShots(b);
  if (has("race")) fail += await raceChecks(b);
  if (has("old")) fail += await raceChecks(b, "old");
  if (has("train")) fail += await trainChecks(b);
  if (has("perf")) fail += await perfChecks(b);
  console.log(fail ? `실패 ${fail}건` : "모두 통과");
  await b.close();
  process.exit(fail ? 1 : 0);
})();
