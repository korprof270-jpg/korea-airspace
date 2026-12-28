// 돌파 작전 단계별 변형 검사: 맵마다 작전 1~15 의 돌파 작전 세션을 만들어 (작전 묶음의 지역 맵이 있으면 그 맵 — 줄마다 실제 맵 id·변형 번호 v)
//  · 페이지 오류가 없는지 · 변형 구조물(충돌 태그 "sv")이 구역 중심·장치 점·비행로·출발·스폰·요새·결전장을 막지 않는지
//  · 기본맵 대비 삼각형 증가(+20% 이내) · 배치를 건너뛴 항목(비워 둘 곳에 걸린 at 좌표 등)을 찍는다
//  사용: node tools/dev/stagevar-check.cjs [맵 ...] [--ops 1,5,8] [--shots] [--out 폴더]   (기본 작전: 묶음마다 첫·최종전 1,5,6,7,8,12,13,14,15 — 전부는 --ops 1-15)
//   --shots: 작전마다 출발 기지 위에서 요새 쪽을 본 스크린샷 (<out>/sv_<맵>_op<n>.png, 기본 폴더는 현재 폴더)
const { chromium } = require("playwright");
const args = process.argv.slice(2);
const SHOTS = args.includes("--shots");
const opsArg = args.includes("--ops") ? args[args.indexOf("--ops") + 1] : null;
const OUT = args.includes("--out") ? args[args.indexOf("--out") + 1] : ".";
const skip = new Set([opsArg, OUT]);
const maps0 = args.filter((a) => !a.startsWith("--") && !skip.has(a));
const OPS = opsArg === "1-15" ? Array.from({ length: 15 }, (_, i) => i + 1) : opsArg ? opsArg.split(",").map(Number) : [1, 5, 6, 7, 8, 12, 13, 14, 15];
(async () => {
  const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  const page = await b.newPage({ viewport: { width: 960, height: 540 } });
  const errs = []; page.on("pageerror", (e) => errs.push(e.message + " " + (e.stack || "").split("\n")[1]));
  await page.goto(`http://localhost:${process.env.PORT || 8765}/index.html`);
  await page.waitForFunction(() => !!window.__game, null, { timeout: 30000 });
  await page.evaluate(() => { window.__game.frame = () => {}; window.__game.ui.hide(); });
  const maps = maps0.length ? maps0 : await page.evaluate(async () => { const { MAP_LIST } = await import("/js/maps/index.js"); return MAP_LIST.filter((m) => m.combat && m.size >= 230 && m.size < 460).map((m) => m.id); });
  let bad = 0, overTri = 0;
  const open = (id, op, noStage) => page.evaluate(async ([id, op, noStage]) => {
    const g = window.__game, { Session } = await import("/js/session.js");
    if (g.session) { g.session.dispose(); g.session = null; }
    const s = (g.session = new Session(g, { mode: "strike", map: id, op, difficulty: "normal", noStage })); g.state = "play";
    let tri = 0;
    s.world.scene.traverse((o) => { if (!o.isMesh || !o.geometry || (o.userData && o.userData.shadowOnly)) return; const gm = o.geometry, n = gm.index ? gm.index.count / 3 : gm.attributes.position.count / 3; tri += n * (o.isInstancedMesh ? o.count : 1); });
    return { tri: Math.round(tri), mid: s.map.id };
  }, [id, op, !!noStage]);
  for (const id of maps) {
    const T0 = {};   // 실제로 불려 온 맵(기본맵·지역 맵)마다 변형 없는 삼각형 수
    const base0 = await open(id, 13, true); T0[base0.mid] = base0.tri;
    console.log(`== ${id}  기본맵 삼각형 ${base0.tri}`);
    for (const op of OPS) {
      const e0 = errs.length;
      let tri = 0, r;
      try {
        const o = await open(id, op, false); tri = o.tri;
        if (T0[o.mid] === undefined) { T0[o.mid] = (await open(id, op, true)).tri; console.log(`   (지역 맵 ${o.mid} 삼각형 ${T0[o.mid]})`); tri = (await open(id, op, false)).tri; }
        r = await page.evaluate(async () => {
          const g = window.__game, s = g.session, m = s.mode, w = s.world, col = w.col, SV = w.stage;
          const { ZONES } = await import("/js/modes/strikezones.js"), { LANES } = await import("/js/modes/strikelanes.js");
          for (let i = 0; i < 30; i++) s.update(1 / 30);
          const sv = col.items.filter((c) => c.tag === "sv"), probs = [];
          const P = (x, y, z) => ({ x, y, z, distanceToSquared(o) { return (this.x - o.x) ** 2 + (this.y - o.y) ** 2 + (this.z - o.z) ** 2; } });
          const V = new (s.camera.position.constructor)();
          const hit = (x, z, ups, r) => { for (const u of ups) { V.set(x, w.h(x, z) + u, z); for (const c of sv) if (!(w.def._surf && c.c && c.c.y < V.y - 40) && col._dist(c, V) < r) return true; } return false; };
          for (const z of ZONES[w.def.id] || []) {
            if (hit(z.x, z.z, [4, 15, 30], Math.min(z.r || 25, 30) * 0.85)) probs.push(`구역 중심 막힘: ${z.name}`);
            const d = z.dev;
            if (d) for (const q of [...(d.pts || []), ...(d.pick ? [d.pick] : []), ...(d.drop ? [d.drop] : [])]) { const p = m._devP(q); V.set(p.x, p.y, p.z); if (sv.some((c) => col._dist(c, V) < 5)) probs.push(`장치 점 막힘: ${z.name} (${q.slice(0, 3).join(",")})`); }
          }
          let laneN = 0;
          for (const L of LANES[w.def.id] || []) for (let i = 1; i < L.length; i++) {
            const [ax, az] = L[i - 1], [bx, bz] = L[i], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 6));
            for (let k = 0; k <= n; k++) { const x = ax + ((bx - ax) * k) / n, z = az + ((bz - az) * k) / n; laneN++; if (hit(x, z, [5, 12], 9)) { probs.push(`비행로 막힘 (${x.toFixed(0)},${z.toFixed(0)})`); break; } }
          }
          if (hit(m.home.x, m.home.z, [4, 12], 20)) probs.push("출발 기지 막힘");
          const sp = w.def.spawn && w.def.spawn.pos; if (sp && hit(sp[0], sp[2], [3], 10)) probs.push("기본 스폰 막힘");
          { const sf = w.def._surf; if (w.stage && w.stage.surface) w.def._surf = true;   /* 지상 출구 광장 최종전: 지상 바닥 높이로 잰다 (지하 구조물은 상관없다) */ if (hit(m.fin.x, m.fin.z, [5, 20], 85)) probs.push("요새 자리 막힘"); w.def._surf = sf; }
          if (hit(m.gate.x, m.gate.z, [5, 15], 30)) probs.push("결전장 막힘");
          const dF = SV ? Math.hypot(m.fin.x - SV.fin[0], m.fin.z - SV.fin[1]) : 0;
          if (dF > 40) probs.push(`요새가 예상 자리에서 ${dF.toFixed(0)}m 벗어남`);
          const zn = m.zones ? m.zones.length : 0;
          return { mid: w.def.id, v: SV && SV.v, name: SV ? SV.name : "(변형 없음)", authored: SV && SV.authored, wx: SV && SV.weather, sv: sv.length, placed: SV ? SV.placed.length : 0, skipped: SV ? SV.skipped : [], probs, laneN, zn, home: [Math.round(m.home.x), Math.round(m.home.z)], fog: [Math.round(w.scene.fog.near), Math.round(w.scene.fog.far)], night: w.night, N: m.N, lives: m.lives, pts: Math.floor(m.me.aos.pts) };
        });
      } catch (e) { r = { probs: ["예외: " + e.message], skipped: [] }; }
      const pe = errs.slice(e0);
      if (pe.length) r.probs.push(`페이지 오류 ${pe.length}: ${pe[0]}`);
      const t0 = r.mid ? T0[r.mid] : 0, dT = t0 ? (tri - t0) / t0 : 0;
      if (dT > 0.2) { overTri++; r.probs.push(`삼각형 +${(dT * 100).toFixed(1)}% (> 20%)`); }
      if (r.probs.length) bad++;
      console.log(`${r.probs.length ? "✗" : "✓"} ${id} 작전 ${op} [${r.mid || "?"} v${r.v ?? "?"}] · ${r.name}${r.authored ? "" : " (자동)"} · 날씨 ${r.wx || "없음"}${r.night ? " · 밤" : ""} · 안개 ${r.fog} · 출발 ${r.home} · 구조물 ${r.placed}곳(충돌 ${r.sv}) · 삼각형 ${dT >= 0 ? "+" : ""}${(dT * 100).toFixed(1)}% · 구역 ${r.zn} · 스테이지 ${r.N} · 목숨 ${r.lives} · ⓟ ${r.pts}`
        + (r.skipped.length ? `\n    건너뜀: ${r.skipped.slice(0, 8).join(", ")}${r.skipped.length > 8 ? ` 외 ${r.skipped.length - 8}` : ""}` : "") + (r.probs.length ? `\n    문제: ${r.probs.join(" | ")}` : ""));
      if (SHOTS) {
        await page.evaluate(() => {
          // 변형 구조물이 가장 많이 모인 곳을 출발 기지 쪽에서 비스듬히 내려다본다 (없으면 출발 기지에서 요새 쪽)
          const s = window.__game.session, m = s.mode, w = s.world, H = m.home, ax = m.axis, P = (w.stage && w.stage.placed) || [];
          let best = null, bn = 0;
          for (const p of P) { const n = P.filter((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < 70).length; if (n > bn) { bn = n; best = p; } }
          let pos, look;
          if (best) { const dx = best[0] - H.x, dz = best[1] - H.z, d = Math.hypot(dx, dz) || 1, cx = best[0] - (dx / d) * 50, cz = best[1] - (dz / d) * 50; pos = [cx, Math.max(w.h(cx, cz), w.h(best[0], best[1])) + 62, cz]; look = [best[0], w.h(best[0], best[1]) + 4, best[1]]; }
          else { pos = [H.x - ax.x * 30, w.h(H.x, H.z) + 32, H.z - ax.z * 30]; const lx = H.x + ax.x * 160, lz = H.z + ax.z * 160; look = [lx, w.h(lx, lz) + 8, lz]; }
          s.debugCam = { pos, look, fov: 70 };
          for (const c of document.querySelectorAll("canvas")) if (c !== window.__game.renderer.domElement) c.style.visibility = "hidden";
          for (let i = 0; i < 4; i++) s.update(1 / 30);
          s.render();
        });
        await page.screenshot({ path: `${OUT}/sv_${id}_op${op}.png` });
        await page.evaluate(() => { for (const c of document.querySelectorAll("canvas")) c.style.visibility = ""; });
      }
    }
  }
  await page.evaluate(() => { const g = window.__game; if (g.session) { g.session.dispose(); g.session = null; } });
  console.log(`\n문제 있는 단계 ${bad}개 (삼각형 초과 ${overTri}) · ` + (errs.length ? `페이지 오류 ${errs.length}: ${errs.slice(0, 3).join(" | ")}` : "페이지 오류 없음"));
  await b.close();
})();
