// 화면 느낌 점검: node tools/dev/feel-check.cjs [map]
// 비행(순항 → 선회 → 급가속) 중 프레임마다 화면 밝기 변화량과 카메라 흔들림(회전·이동·FOV) 변화량을 재고,
// 명중·피격·격추·폭발·충돌·긁힘 사건을 넣은 구간에서도 같은 값을 잰다. 예외가 나면 실패.
// 기준: 프레임 간 평균 밝기 변화 < 0.05, 사건 구간 카메라 오프셋 ≤ 3.2°, 프레임 간 회전 변화 ≤ 1.2°.
let chromium; try { ({ chromium } = require("playwright")); } catch (_) { ({ chromium } = require("/opt/node22/lib/node_modules/playwright")); }
const ARGS = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"];
const MAP = process.argv[2] || "city";
const LUM_MAX = 0.05, OFF_MAX = 3.2, DROT_MAX = 1.2;

(async () => {
  const b = await chromium.launch({ args: ARGS });
  const page = await b.newPage({ viewport: { width: 480, height: 270 } });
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
  const step = (f, ev) => page.evaluate(({ f, ev }) => {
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
    const cam = s.camera, cl = fe.clean;
    const dq = cam.quaternion.angleTo(cl.quat) * 57.2958;
    const out = { dq, dp: cam.position.distanceTo(cl.pos), dfov: cam.fov - cl.fov, flight: fe.flightDeg, hitShake: fe.hitShakeDeg, trauma: fe.trauma, speed: bd.speed, thrust: bd.thrust, fovNow: cam.fov };
    if (window.__f.prevQ) out.drot = cam.quaternion.angleTo(window.__f.prevQ) * 57.2958 - 0; else out.drot = 0;
    // 흔들림이 없는 카메라 자체의 회전 변화를 빼서, 효과가 더한 프레임 간 회전만 본다
    out.dclean = window.__f.prevC ? cl.quat.angleTo(window.__f.prevC) * 57.2958 : 0;
    window.__f.prevQ = cam.quaternion.clone(); window.__f.prevC = cl.quat.clone();
    return out;
  }, { f, ev });

  // 화면 평균 밝기 (0..1): 스크린샷을 페이지 안에서 64x36 으로 줄여 평균 휘도를 낸다
  const lum = async () => {
    const buf = await page.screenshot({ type: "png" });
    return page.evaluate(async (b64) => {
      const bmp = await createImageBitmap(await (await fetch("data:image/png;base64," + b64)).blob());
      const cv = new OffscreenCanvas(64, 36), g = cv.getContext("2d"); g.drawImage(bmp, 0, 0, 64, 36);
      const d = g.getImageData(0, 0, 64, 36).data; let sum = 0;
      for (let i = 0; i < d.length; i += 4) sum += (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255;
      return sum / (64 * 36);
    }, buf.toString("base64"));
  };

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
  const N = 230;
  for (let f = 0; f < N; f++) {
    const r = await step(f, { keys: KEYS(f), events: EV(f) });
    const L = await lum();
    r.lum = L; r.dlum = lastL === null ? 0 : Math.abs(L - lastL); lastL = L; r.f = f;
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
  if (errs.length) bad.push(...errs.slice(0, 3));
  console.log(bad.length ? "feel-check FAIL: " + bad.join(" | ") : `feel-check OK (lum<${LUM_MAX}, off<=${OFF_MAX}deg, dRot<=${DROT_MAX}deg/frame, no exceptions)`);
  await b.close();
  process.exit(bad.length ? 1 : 0);
})().catch((e) => { console.error("feel-check CRASH", e); process.exit(2); });
