// 화면 느낌 점검: node tools/dev/feel-check.cjs [map]
// 비행(순항 → 선회 → 급가속) 중 프레임마다 화면 밝기 변화량과 카메라 흔들림(회전·이동·FOV) 변화량을 재고,
// 명중·피격·격추·폭발·충돌·긁힘 사건을 넣은 구간에서도 같은 값을 잰다. 예외가 나면 실패.
// 기준: 프레임 간 평균 밝기 변화 < 0.05, 카메라 오프셋 ≤ 3.2°, 프레임 간 회전 변화 ≤ 1.2°, 프레임 간 FOV 변화 ≤ 1°.
let chromium; try { ({ chromium } = require("playwright")); } catch (_) { ({ chromium } = require("/opt/node22/lib/node_modules/playwright")); }
const ARGS = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"];
const MAP = process.argv[2] || "city";
const LUM_MAX = 0.05, OFF_MAX = 3.2, DROT_MAX = 1.2, DFOV_MAX = 1.0;

(async () => {
  const b = await chromium.launch({ args: ARGS });
  const page = await b.newPage({ viewport: { width: 320, height: 180 } });
  const errs = []; page.on("pageerror", (e) => errs.push("PAGEERROR " + e.message));
  await page.goto("http://localhost:8765/index.html");
  await page.waitForFunction(() => !!window.__game, null, { timeout: 30000 });
  await page.evaluate((map) => window.__game.startSession({ mode: "survival", map, variant: "tdm", bots: 5, time: 300, noDirector: true, difficulty: "normal", dda: true }), MAP);
  await page.waitForFunction(() => window.__game.session && window.__game.state === "play", null, { timeout: 60000 });
  await page.evaluate(async () => {
    const g = window.__game; g.frame = () => {};
    const s = g.session, c = s.mode.combat, pl = s.player, bd = pl.body, p = c.player;
    for (let k = 0; k < 600 && s.mode.state !== "run"; k++) s.update(1 / 60);
    const { settings } = await import("/js/config.js");
    const V = bd.pos.constructor;
    pl.camMode = "fpv"; p.invulnerable = true;
    bd.reset(new V(0, 60, 0), 0);
    const bot = c.actors.find((a) => a.kind === "bot" && c.hostile(p, a));
    window.__f = { g, s, c, pl, bd, p, V, bot, settings, keys: g.input.keys, prev: null };
  });

  // 한 프레임: 입력 + 사건 → update → render → 카메라 측정
  const step = (f, ev, wantLum) => page.evaluate(({ f, ev, wantLum }) => {
    const { s, c, pl, bd, p, V, bot, keys, g } = window.__f;
    keys.clear();
    for (const k of ev.keys || []) keys.add(k);
    const fe = s.feel, src = bd.pos.clone().add(new V(25, 0, -25));
    for (const e of ev.events || []) {
      if (e === "hit") fe.emit("hit", 12, bot);
      else if (e === "kill") fe.emit("kill", 2, bot);
      else if (e === "kill4") fe.emit("kill", 4, bot);
      else if (e === "hurt") fe.emit("hurt", 30, src);
      else if (e === "blast") fe.emit("blast", 0.9, src);
      else if (e === "impact") { bd.impactN.set(0, 1, 0); fe.emit("impact", 12, { hard: false, n: bd.impactN }); }
      else if (e === "scrape") fe.emit("scrape", 1);
      else if (e === "hitshake") fe.hitShake(2.5, 0.4);
    }
    s.update(1 / 60); s.render();
    // 화면 합성(3D + HUD 효과 레이어)의 평균 휘도: 렌더 직후 같은 틱에서 64x36 으로 줄여 읽는다
    let ls = 0;
    if (wantLum) {   // WebGL 캔버스 읽기가 느려서(스위프트셰이더) 사건 구간은 매 프레임, 그 밖은 3프레임마다 잰다
    if (!window.__f.lc) { window.__f.lc = document.createElement("canvas"); window.__f.lc.width = 64; window.__f.lc.height = 36; window.__f.lg = window.__f.lc.getContext("2d", { willReadFrequently: true }); }
    const lg = window.__f.lg; lg.clearRect(0, 0, 64, 36);
    lg.drawImage(document.getElementById("gl"), 0, 0, 64, 36); lg.drawImage(document.getElementById("hud"), 0, 0, 64, 36);
    const ld = lg.getImageData(0, 0, 64, 36).data;
    for (let i = 0; i < ld.length; i += 4) ls += (0.2126 * ld[i] + 0.7152 * ld[i + 1] + 0.0722 * ld[i + 2]) / 255;
    }
    const cam = s.camera, cl = fe.clean;
    const dq = cam.quaternion.angleTo(cl.quat) * 57.2958;
    const out = { lum: wantLum ? ls / 2304 : null, dq, dp: cam.position.distanceTo(cl.pos), dfov: cam.fov - cl.fov, flight: fe.flightDeg, hitShake: fe.hitShakeDeg, trauma: fe.trauma, speed: bd.speed, thrust: bd.thrust, fovNow: cam.fov };
    if (window.__f.prevQ) out.drot = cam.quaternion.angleTo(window.__f.prevQ) * 57.2958 - 0; else out.drot = 0;
    // 흔들림이 없는 카메라 자체의 회전 변화를 빼서, 효과가 더한 프레임 간 회전만 본다
    out.dclean = window.__f.prevC ? cl.quat.angleTo(window.__f.prevC) * 57.2958 : 0;
    window.__f.prevQ = cam.quaternion.clone(); window.__f.prevC = cl.quat.clone();
    return out;
  }, { f, ev, wantLum });

  // 시나리오: 0-40 순항(스로틀 최대) · 40-90 좌우 선회 · 90-110 급가속/감속 · 110-190 사건 · 190-230 긁힘/충돌
  const rows = []; let lastL = null;
  const KEYS = (f) => {
    if (f < 40) return ["KeyW"];
    if (f < 65) return ["KeyW", "KeyA", "ArrowUp"];
    if (f < 90) return ["KeyW", "KeyD", "ArrowUp", "ArrowRight"];
    if (f < 100) return ["KeyW", "ArrowUp"];
    if (f < 110) return ["KeyS"];
    return ["KeyW", "ArrowUp"];
  };
  const EV = (f) => {
    const e = [];
    if (f >= 115 && f < 135 && f % 3 === 0) e.push("hit");
    if (f === 120) e.push("hurt");
    if (f === 130) e.push("kill");
    if (f === 140) e.push("blast");
    if (f === 150) e.push("hitshake");
    if (f === 160) e.push("kill4");
    if (f >= 170 && f < 190 && f % 4 === 0) e.push("scrape");
    if (f === 195) e.push("impact");
    if (f === 205) { e.push("hurt"); e.push("blast"); }
    return e;
  };
  const N = 215;
  for (let f = 0; f < N; f++) {
    const wl = (f >= 112 && f <= 210) || f % 3 === 0;
    const r = await step(f, { keys: KEYS(f), events: EV(f) }, wl);
    if (process.env.FC_LOG && f % 10 === 0) console.log("frame", f, Date.now() % 100000);
    r.f = f; r.dlum = 0;
    if (r.lum !== null) { if (lastL !== null) r.dlum = Math.abs(r.lum - lastL.v) / (f - lastL.f); lastL = { v: r.lum, f }; }   // 건너뛴 프레임 수로 나눠 프레임당 변화로 환산
    rows.push(r);
  }
  const max = (a, k, lo = 0, hi = N) => Math.max(...a.slice(lo, hi).map((r) => r[k]));
  const offRot = rows.map((r, i) => (i ? Math.abs(r.dq - rows[i - 1].dq) : 0));
  rows.forEach((r, i) => { r.ddq = offRot[i]; r.ddfov = i ? Math.abs(r.dfov - rows[i - 1].dfov) : 0; });
  const seg = (name, lo, hi) => ({ seg: name, maxLumJump: +max(rows, "dlum", lo, hi).toFixed(4), maxCamOffDeg: +max(rows, "dq", lo, hi).toFixed(3), maxOffDeltaDegPerFrame: +max(rows, "ddq", lo, hi).toFixed(3), maxOffPosM: +max(rows, "dp", lo, hi).toFixed(4), maxFovOffDeg: +Math.max(...rows.slice(lo, hi).map((r) => Math.abs(r.dfov))).toFixed(3), maxFovDeltaPerFrame: +max(rows, "ddfov", lo, hi).toFixed(3), maxFlightLayerDeg: +max(rows, "flight", lo, hi).toFixed(3), maxSpeed: +max(rows, "speed", lo, hi).toFixed(1) });
  const S = [seg("cruise", 5, 40), seg("turns", 40, 90), seg("accel/brake", 90, 110), seg("events", 110, 190), seg("contact", 190, 230), seg("ALL", 5, N)];
  for (const x of S) console.log(JSON.stringify(x));
  const events = S[3], all = S[5];
  const bad = [];
  if (all.maxLumJump >= LUM_MAX) bad.push(`luminance jump ${all.maxLumJump} >= ${LUM_MAX}`);
  if (Math.max(events.maxCamOffDeg, S[4].maxCamOffDeg) > OFF_MAX) bad.push(`camera offset > ${OFF_MAX} deg`);
  if (all.maxOffDeltaDegPerFrame > DROT_MAX) bad.push(`per-frame rotation change > ${DROT_MAX} deg`);
  if (all.maxFovDeltaPerFrame > DFOV_MAX) bad.push(`per-frame FOV change > ${DFOV_MAX} deg`);
  if (errs.length) bad.push(...errs.slice(0, 3));
  console.log(bad.length ? "feel-check FAIL: " + bad.join(" | ") : `feel-check OK (lum<${LUM_MAX}, off<=${OFF_MAX}deg, dRot<=${DROT_MAX}deg/frame, dFov<=${DFOV_MAX}deg/frame, no exceptions)`);
  await b.close();
  process.exit(bad.length ? 1 : 0);
})().catch((e) => { console.error("feel-check CRASH", e); process.exit(2); });
