// 적 붉은 윤곽선(enemyglow.js) 실제 게임 화면 확인: 돌파 작전을 정식으로 시작해(카운트다운 끝·첫 비행 안내 끔) 적을 하나씩 소환하고,
//  플레이어(1인칭 카메라)를 정해진 거리에 두고 적을 바라보게 한 뒤 몇 프레임 돌려 찍는다 (게임의 실제 렌더 경로 s.render — 블룸·톤매핑·HUD 포함)
//  사용: node tools/dev/outline-check.cjs [이름 ...] [--map=airbase] [--op=3] [--dist=40,120] [--tag=꼬리표] [--hud] [--fov=도]
//    --hud: 비행 HUD 를 남긴다(기본은 숨겨 윤곽선만 잘 보이게) · --fov: 시야각 고정(기본은 게임 설정 값)
//    op: 기본맵 작전 번호 (airbase 1 = 낮 · 3 = 해 질 녘 · 6 = 밤). 결과: tools/dev/shots/outline-<이름>-<거리>[-꼬리표].png
//    이름: tank heavy missile light · aa sniper shield mortar · turret · strider crawler spider titan (그 밖은 ALL 참고)
//  각 장면마다 껍질 수·고른 부품 넓이 비율·화면 안 붉은 화소 수를 한 줄씩 찍는다 (붉은 화소 0 이면 ✗)
const { chromium } = require("playwright");
const argv = process.argv.slice(2), opt = (k, d) => { const a = argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const MAP = opt("map", "airbase"), OP = +opt("op", 3), DISTS = opt("dist", "40,120").split(",").map(Number), TAG = opt("tag", ""), HUD = argv.includes("--hud"), FOVO = +opt("fov", 0);
const OUT = __dirname + "/shots";
// [이름, 종류, 인자]  unit: Units.spawn 종류 · turret · boss: [테마 보스 정의(null=원래 모습), 차체 열쇠, 맵(없으면 MAP), 작전]
const ALL = [
  ["tank", "unit", "tank"], ["heavy", "unit", "heavytank"], ["missile", "unit", "missiletank"], ["light", "unit", "lighttank"],
  ["aa", "unit", "aa"], ["sniper", "unit", "sniperbot"], ["shield", "unit", "shieldbot"], ["mortar", "unit", "mortarbot"],
  ["turret", "turret"],
  ["strider", "boss", ["b_colossus", "giant"]], ["crawler", "boss", ["b_forge", "turtle"]], ["warden", "boss", ["b_halo", "cruiser"]], ["raptor", "boss", ["b_manta", "gunK"]],
  ["spider", "boss", ["i_spider", "turtle", "city", 6]], ["titan", "boss", [null, "titan"]],
  ["frigate", "unit", "frigate"], ["mech", "unit", "mech"],
];
const DEF = ["tank", "heavy", "missile", "light", "aa", "sniper", "shield", "mortar", "turret", "strider", "crawler", "spider", "titan"];
const names = argv.filter((a) => !a.startsWith("--"));
const CASES = ALL.filter((c) => (names.length ? names : DEF).includes(c[0]));

(async () => {
  require("fs").mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
  const page = await b.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = []; page.on("pageerror", (e) => errs.push("PAGEERROR " + e.message + " " + (e.stack || "").split("\n").slice(1, 3).join(" ")));
  page.on("console", (m) => { if (m.type() === "error") errs.push("CONSOLE " + m.text()); });
  // 첫 비행 안내·메뉴 둘러보기를 이미 본 것으로 (localStorage "fpv-tutorial-v1")
  await page.addInitScript(() => { try { localStorage.setItem("fpv-tutorial-v1", JSON.stringify({ done: { welcome: 1, main: 1, story: 1, hangar: 1, flight: 1 } })); } catch (_) { /* 무시 */ } });
  await page.goto("http://localhost:8765/index.html");
  await page.waitForFunction(() => !!window.__game, null, { timeout: 30000 });

  // 세션 시작: 카운트다운이 끝나 mode.state === "run" 이 되고, 등장 컷신이 끝날 때까지 돌린다
  const start = (map, op) => page.evaluate(async ([map, op, hud]) => {
    const g = window.__game; g.ui.hide(); g.frame = () => {};
    if (g.ui.tut) { g.ui.tut.mark("flight"); g.ui.tut.stopFlight(); }
    if (g.session) { g.session.dispose(); g.session = null; }
    const { Session } = await import("/js/session.js");
    const s = (g.session = new Session(g, { mode: "strike", map, op, difficulty: "normal" })); g.state = "play";
    let n = 0;
    for (; n < 900 && s.mode.state !== "run"; n++) s.update(1 / 30);
    for (let i = 0; i < 60; i++) s.update(1 / 30);   // GO! 뒤 2초 더 (출발 연출·토스트가 지나가게)
    const m = s.mode;
    if (m.state !== "run") return { err: `카운트다운이 끝나지 않음 (state ${m.state})` };
    m.cut = null; s.player.frozen = false;
    m.me.invulnerable = true; m.phase = "rest"; m.restAge = -1e9;
    if (!hud) for (const id of ["hud", "bossLine"]) { const e = document.getElementById(id); if (e) e.style.visibility = "hidden"; }
    const tut = document.querySelector(".tutfly");
    return { ok: true, frames: n, state: m.state, tut: !!tut, tight: !!m.tight, night: !!(s.world.def.env && s.world.def.env.night) };
  }, [map, op, HUD]);

  for (const [name, kind, arg] of CASES) {
    const map = (kind === "boss" && arg[2]) || MAP, op = (kind === "boss" && arg[3]) || OP;
    const st = await start(map, op);
    if (st.err) { console.log(`${name}: ✗ ${st.err}`); continue; }
    const sp = await page.evaluate(async ([kind, arg]) => {
      const g = window.__game, s = g.session, m = s.mode, c = m.combat, THREE = await import("/vendor/three.module.min.js");
      // 소환 자리: 출발 기지에서 진행 방향으로 70m (실내는 가까운 방 안의 평평한 곳)
      const C = m.home.clone().addScaledVector(m.axis, m.tight ? 25 : 70); C.y = s.world.h(C.x, C.z);
      let a, vis;
      if (kind === "turret") { a = c.spawnTurret(C.x, C.z, 1, {}); a.ai.range = 0; vis = a.model; }
      else if (kind === "unit") {
        a = c.units.spawn(arg, { pos: C.clone(), near: true, home: C.clone(), rank: 6 });
        if (/frig|destr|cruis|carr|flag/.test(arg)) { const u = a.unit; u.home.y = C.y + 40; u.alt = u.altWant = C.y + 40; u.altT = 1e9; u.R = 0.01; }
        vis = a.unit.group;
      } else {
        const [def, key] = arg;
        m._bossForce = def;   // null = 테마 없이 원래 모습 (최종 보스 초거대로봇)
        if (m.si < 0) m.si = 0; m.st = m.st || { name: "검사 구역" }; m.target = C.clone();
        const out = m._spawnBoss(key, true, def === null, C);
        a = out[0]; vis = a.unit ? a.unit.group : a.model;
        for (const e of out.slice(1)) if (e !== a) c.removeActor ? c.removeActor(e) : (e.alive = false);   // 호위기는 치운다
        m.cut = null; s.player.frozen = false; s.debugCam = null;
      }
      window.__oc = { a, vis, C, THREE };
      for (let i = 0; i < 20; i++) s.update(1 / 30);
      return { name: a.name, kind: a.kind };
    }, [kind, arg]);
    for (const D of DISTS) {
      const r = await page.evaluate(async ([D, FOV]) => {
        const g = window.__game, s = g.session, m = s.mode, { a, vis, THREE } = window.__oc;
        const box = new THREE.Box3(), ctr = new THREE.Vector3(), sz = new THREE.Vector3();
        const B = s.player.body, up = new THREE.Vector3(0, 1, 0);
        // 카메라(=플레이어 1인칭) 자리: 적 바깥면(가로 반경)에서 출발 기지 쪽으로 D m, 약간 위(12°). 프레임마다 적 중심을 다시 재서 따라간다
        //  방향: 출발 기지 쪽에서 시작해 30°씩 돌려 가며, 카메라에서 적 중심·위쪽까지 지형·구조물에 가리지 않는 첫 방향
        box.setFromObject(vis); box.getCenter(ctr); box.getSize(sz);
        const R0 = Math.max(sz.x, sz.z) * 0.5 + 1;
        // 가림 판정: 장면의 불투명 메시(적 자신·윤곽 껍질·하늘·투명 효과 제외)에 실제 광선을 쏜다 (충돌 상자가 없는 크레인·기둥도 잡힌다)
        const occl = [];
        s.world.scene.traverse((o) => {
          if (!o.isMesh || !o.visible || o.userData.glowShell) return;
          for (let q = o; q; q = q.parent) { if (q === vis || q.visible === false) return; }
          const mt = o.material; if (!mt || Array.isArray(mt) || mt.transparent || mt.depthWrite === false) return;
          if (mt.side === THREE.BackSide || o.isSky || o.name === "sky") return;   // 하늘 돔
          occl.push(o);
        });
        const rc = new THREE.Raycaster();
        const clear = (P) => {
          for (const yk of [0.1, 0.5, 0.9]) {
            const T = ctr.clone(); T.y = box.min.y + sz.y * yk;
            const d = T.clone().sub(P), L = d.length(); d.normalize();
            rc.set(P, d); rc.far = Math.max(1, L - R0 * 0.6);
            if (rc.intersectObjects(occl, false).length) return false;
            for (let t = 0.05; t < 1; t += 0.05) { const q = P.clone().addScaledVector(d, (L - R0) * t); if (q.y < s.world.h(q.x, q.z) + 0.3) return false; }
          }
          return true;
        };
        const camAt = (az) => {
          const dir = m.axis.clone().negate().applyAxisAngle(up, az); dir.y = 0; dir.normalize();
          const DD = D + R0 - 1, P = ctr.clone().addScaledVector(dir, DD * Math.cos(0.21)); P.y = ctr.y + DD * Math.sin(0.21);
          P.y = Math.max(P.y, s.world.h(P.x, P.z) + 3);
          return P;
        };
        let AZ = 0.6;
        let found = false;
        for (let k = 0; k < 24 && !found; k++) { const az = 0.6 + (k % 2 ? -1 : 1) * Math.ceil(k / 2) * 0.27; if (clear(camAt(az))) { AZ = az; found = true; } }
        const place = () => {
          box.setFromObject(vis); box.getCenter(ctr); box.getSize(sz);
          const dir = m.axis.clone().negate().applyAxisAngle(up, AZ); dir.y = 0; dir.normalize();
          const DD = D + R0 - 1, P = ctr.clone().addScaledVector(dir, DD * Math.cos(0.21)); P.y = ctr.y + DD * Math.sin(0.21);
          P.y = Math.max(P.y, s.world.h(P.x, P.z) + 3);
          B.pos.copy(P); B.vel.set(0, 0, 0);
          B.quat.setFromRotationMatrix(new THREE.Matrix4().lookAt(P, ctr, up));
          s.debugCam = { pos: [P.x, P.y, P.z], look: [ctr.x, ctr.y, ctr.z], fov: FOV || (s.camera.fov > 1 ? s.camera.fov : 70) };
          m.me.hp = m.me.maxHp;
        };
        for (let i = 0; i < 24; i++) { place(); s.update(1 / 30); }   // 껍질 생성·0.3초 페이드인이 끝나게
        place(); s.update(1 / 60); s.render();
        // 윤곽선 기록: 껍질 수, 고른 부품의 넓이 합 / 후보 전체 넓이 합
        const rec = m.combat.glow.recs.get(vis);
        let shells = 0, picked = [], vk = 0;
        if (rec) { shells = rec.shells.length; for (const sh of rec.shells) { picked.push(sh.parent.geometry.attributes.position.count); if (sh.visible) vk++; } }
        // 윤곽선이 실제로 그린 화소 수: 이 적의 껍질만 잠깐 숨기고 다시 그려 비교 → 붉게 바뀐 화소 (배경의 붉은 하늘·건물은 세지 않는다)
        const gl = g.renderer.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
        const grab = () => { const b = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, b); return b; };
        const off = () => { if (rec) for (const sh of rec.shells) sh.visible = false; s.render(); const b = grab(); if (rec) for (const sh of rec.shells) sh.visible = true; return b; };
        const pOff = off(); s.render(); const pOn = grab();   // 마지막에 윤곽선이 켜진 화면이 남는다 (스크린샷용)
        let red = 0; for (let i = 0; i < pOn.length; i += 4) if (pOn[i] - pOff[i] > 40 && pOn[i] > pOn[i + 1] * 1.6) red++;
        const dist = s.camera.position.distanceTo(ctr);
        return { found, shells, vk, tier: rec && rec.tier, k: rec && rec.k, picked, red, dist: Math.round(dist), size: sz.toArray().map((v) => +v.toFixed(1)) };
      }, [D, FOVO]);
      const file = `${OUT}/outline-${name}-${D}${TAG ? "-" + TAG : ""}.png`;
      await page.screenshot({ path: file });
      console.log(`${name} @${map}/op${op}${st.night ? "(night)" : ""} ${D}m: ${r.red ? "✓" : "✗"}${r.found ? "" : " (가리지 않는 방향 못 찾음)"} shells ${r.shells} (visible ${r.vk}, tier ${r.tier}, k ${r.k}) verts ${r.picked.join("/")} redPx ${r.red} dist ${r.dist} size ${r.size.join("x")} — ${sp.name}${st.tut ? " [안내 창이 남아 있음!]" : ""}`);
    }
  }
  console.log(errs.slice(0, 12).join("\n") || "no page errors");
  await b.close();
})();
