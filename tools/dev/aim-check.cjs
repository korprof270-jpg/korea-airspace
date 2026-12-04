// 조준 보조 점검 (aimassist.js): ANGLE 모드에서 기체를 앞으로 숙인 채 60m 앞 같은 높이의 적에게 N발을 쏴 명중률을 잰다
//  기능별 끄기/켜기 · 움직이는 표적(표적을 겨냥 vs 예상 위치 고리를 겨냥) · 자동 조준 버튼 · ACRO 는 예전과 같은지
//  node tools/dev/aim-check.cjs [N]   (dev 서버 http://localhost:8765 가 sim/ 을 보여 주고 있어야 한다)
//  스크린숏: tools/dev/shots/aim-*.png
const { chromium } = require("playwright");
const path = require("path"), fs = require("fs");
const ARGS = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"];
const N = +process.argv[2] || 80;
const SHOTS = path.join(__dirname, "shots");

(async () => {
  fs.mkdirSync(SHOTS, { recursive: true });
  const b = await chromium.launch({ args: ARGS });
  const page = await b.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = []; page.on("pageerror", (e) => errs.push("PAGEERROR " + e.message + " " + (e.stack || "").split("\n")[1]));
  await page.goto("http://localhost:8765/index.html");
  await page.waitForFunction(() => !!window.__game, null, { timeout: 30000 });
  await page.evaluate(() => window.__game.startSession({ mode: "survival", map: "city", variant: "tdm", bots: 7, time: 300, noDirector: true, difficulty: "normal", dda: true }));
  await page.waitForFunction(() => window.__game.session && window.__game.state === "play", null, { timeout: 60000 });
  await page.evaluate(async (N) => {
    const g = window.__game; g.frame = () => {};
    const s = g.session, c = s.mode.combat || s.combat, pl = s.player, b = pl.body, p = c.player;
    const { settings } = await import("/js/config.js");
    const V = b.pos.constructor, Q = b.quat.constructor;
    for (let k = 0; k < 600 && s.mode.state !== "run"; k++) s.update(1 / 60);
    // 시험장: 맵 위 높은 하늘(장애물 없음). 플레이어는 고정, 표적 하나만 남기고 나머지는 멀리 치운다
    const H = 140, base = new V(0, H, 0);
    const T = c.actors.find((a) => a.kind === "bot" && c.hostile(p, a));
    const tv = new V(), t0 = new V(); let tt = 0;
    c._bot = (a, dt) => {
      if (a === T) { tt += dt; a.pos.copy(t0).addScaledVector(tv, tt); a.vel.copy(tv); }
      else { a.pos.set(3000 + a.id * 50 || 3000, -500, 3000); a.vel.set(0, 0, 0); }
      if (a.model) a.model.position.copy(a.pos);
    };
    let hits = 0;
    const dmg0 = c.damage.bind(c);
    c.damage = (a, amt, att, pt) => { if (a === T && att === p) hits++; if (a === p) return; return dmg0(a, amt, att, pt); };
    window.__aim = { g, s, c, pl, b, p, T, settings, V, Q, tv, t0, base, H,
      setT(pos, vel) { t0.copy(pos); tv.copy(vel); tt = 0; T.pos.copy(pos); T.vel.copy(vel); T.alive = true; T.hp = T.maxHp = 1e9; T.cloaked = false; },
      hits: () => hits, resetHits() { hits = 0; } };
  }, N);

  // 한 시험: cfg = { mode, gimbal, assist, auto, pitch, camTilt, tvel:[x,y,z], aimAt:"none"|"target"|"lead", dist }
  const trial = (cfg) => page.evaluate(({ cfg, N }) => {
    const A = window.__aim, { s, c, pl, b, p, T, settings, V, Q } = A, inp = s.game.input;
    Object.assign(settings.aim, { gimbal: cfg.gimbal, assist: cfg.assist, lead: true, autoBtn: true });
    settings.camTilt = cfg.camTilt; pl.flightMode = cfg.mode;
    const yaw0 = 0, fwd = new V(0, 0, -1), dist = cfg.dist || 60;
    const tp = A.base.clone().addScaledVector(fwd, dist);
    if (cfg.tstart) tp.add(new V(...cfg.tstart));
    A.setT(tp, new V(...(cfg.tvel || [0, 0, 0])));
    pl.frozen = true; b.vel.set(0, 0, 0); b.pos.copy(A.base); p.alive = true; p.stunT = 0; p.invulnerable = true;
    const qy = new Q(), qp = new Q(), X = new V(1, 0, 0), Y = new V(0, 1, 0), tmp = new V();
    const aimYaw = () => {
      let yaw = yaw0;
      if (cfg.aimAt === "target" || cfg.aimAt === "lead") {
        const e = cfg.aimAt === "lead" && c.aimA ? c.aimA.E.find((x) => x.a === T) : null;
        tmp.copy(e ? e.p : T.pos).sub(b.pos);
        yaw = Math.atan2(-tmp.x, -tmp.z);
      }
      qy.setFromAxisAngle(Y, yaw); qp.setFromAxisAngle(X, -cfg.pitch * Math.PI / 180);
      b.quat.copy(qy).multiply(qp); b.heading = yaw;
    };
    aimYaw();
    for (let k = 0; k < 20; k++) { aimYaw(); s.update(1 / 60); }   // 조준 방향·보조 표적이 자리 잡게
    A.resetHits();
    inp.held.add("fire"); if (cfg.auto) inp.held.add("autoAim");
    const n0 = p.shotN || 0;
    let guard = 0, dev = 0, devN = 0;
    while ((p.shotN || 0) - n0 < N && guard++ < 6000) {
      p.heat = 0; p.overheated = false; aimYaw(); s.update(1 / 60);
      tmp.copy(T.pos).sub(pl.aimPos).normalize(); dev += Math.acos(Math.min(1, tmp.dot(pl.aimDir))); devN++;
    }
    inp.held.delete("fire");
    for (let k = 0; k < 40; k++) { aimYaw(); s.update(1 / 60); }   // 날아가는 탄이 닿을 때까지
    inp.held.delete("autoAim");
    const shots = (p.shotN || 0) - n0;
    return { shots, hits: A.hits(), rate: Math.round((A.hits() / shots) * 100), aimErr: +((dev / devN) * 180 / Math.PI).toFixed(1) };
  }, { cfg, N });

  const rows = [];
  const run = async (label, cfg) => { const r = await trial(cfg); rows.push(`${label.padEnd(58)} ${String(r.hits).padStart(3)}/${r.shots}  ${String(r.rate).padStart(3)}%   조준선-표적 각 ${r.aimErr}°`); return r; };
  const OFF = { gimbal: false, assist: "weak", auto: false };
  console.log(`N = ${N} 발 / 시험, 표적 60m 앞 같은 높이 (정지 표적은 기체가 표적 방위를 향함)`);
  for (const [pitch, tilt] of [[25, 0], [45, 25], [25, 25]]) {
    rows.push(`── ANGLE · 기체 앞으로 ${pitch}° · 카메라 상향각 ${tilt}° · 정지 표적 ──`);
    const B = { mode: "ANGLE", pitch, camTilt: tilt };
    await run("모두 끔 (예전 동작)", { ...B, ...OFF });
    await run("1 수평 안정 조준만", { ...B, ...OFF, gimbal: true });
    await run("2 조준 보조 중 만", { ...B, ...OFF, assist: "mid" });
    await run("2 조준 보조 강 만", { ...B, ...OFF, assist: "strong" });
    await run("4 자동 조준 버튼만", { ...B, ...OFF, auto: true });
    await run("기본값 (수평 안정 + 보조 중)", { ...B, gimbal: true, assist: "mid", auto: false });
  }
  rows.push(`── 움직이는 표적: 60m 앞을 옆으로 15 m/s 가로지름 · ANGLE 25° · 상향각 25° · 수평 안정 켬 ──`);
  const MV = { mode: "ANGLE", pitch: 25, camTilt: 25, gimbal: true, tvel: [15, 0, 0], tstart: [-12, 0, 0], auto: false };
  await run("보조 약 · 표적 자체를 겨냥 (예상 위치 없이)", { ...MV, assist: "weak", aimAt: "target" });
  await run("보조 약 · 예상 위치 고리를 겨냥", { ...MV, assist: "weak", aimAt: "lead" });
  await run("보조 중 · 표적 자체를 겨냥", { ...MV, assist: "mid", aimAt: "target" });
  await run("보조 약 · 앞만 봄(표적이 -9°→+13° 지나감, 4 m/s) · 자동 조준 버튼", { ...MV, tvel: [4, 0, 0], tstart: [-10, 0, 0], assist: "weak", aimAt: "none", auto: true });
  await run("같은 상황 · 자동 조준 없이 (보조 약)", { ...MV, tvel: [4, 0, 0], tstart: [-10, 0, 0], assist: "weak", aimAt: "none", auto: false });
  rows.push(`── 정지 표적이 조준선에서 옆으로 약 12° (ANGLE 25° · 상향각 25° · 수평 안정 켬) ──`);
  const SD = { mode: "ANGLE", pitch: 25, camTilt: 25, gimbal: true, tstart: [12.5, 0, 0], auto: false };
  for (const a of ["weak", "mid", "strong"]) await run(`보조 ${a}`, { ...SD, assist: a });
  await run("보조 약 + 자동 조준 버튼", { ...SD, assist: "weak", auto: true });
  rows.push(`── ACRO (예전과 같아야 함) · 기체 앞으로 25° · 상향각 0° ──`);
  const AC = { mode: "ACRO", pitch: 25, camTilt: 0 };
  await run("ACRO · 모두 끔", { ...AC, ...OFF });
  await run("ACRO · 수평 안정 켬 + 보조 강 (무시되어야 함)", { ...AC, gimbal: true, assist: "strong", auto: false });
  const acro = await page.evaluate(() => {
    const A = window.__aim, { pl, b, settings, V, Q } = A;
    const q = new Q().setFromAxisAngle(new V(1, 0, 0), settings.camTilt * Math.PI / 180).premultiply(b.quat);
    const ref = new V(0, 0, -1).applyQuaternion(q);
    return { diff: ref.distanceTo(pl.aimDir), assist: A.c.aimA.P.cone };
  });
  rows.push(`ACRO 조준 방향 = 기체×상향각 차이 ${acro.diff.toExponential(1)} · 보조 원뿔 ${acro.assist.toFixed(4)} rad (약 = 0.0825)`);
  console.log(rows.join("\n"));

  // ── 스크린숏: 조준선(수평 안정) · 예상 위치 고리 · AUTO ──
  const shot = async (name, cfg, auto) => {
    await page.evaluate(({ cfg, auto }) => {
      const A = window.__aim, { s, c, pl, b, p, T, settings, V, Q } = A, inp = s.game.input;
      Object.assign(settings.aim, { gimbal: cfg.gimbal, assist: cfg.assist, lead: true, autoBtn: true });
      settings.camTilt = cfg.camTilt; pl.flightMode = cfg.mode;
      A.setT(A.base.clone().add(new V(...cfg.tstart)), new V(...cfg.tvel));
      const q = new Q().setFromAxisAngle(new V(1, 0, 0), -cfg.pitch * Math.PI / 180);
      b.quat.copy(new Q().setFromAxisAngle(new V(0, 1, 0), cfg.yaw || 0)).multiply(q); b.heading = cfg.yaw || 0;
      inp.held.delete("fire"); if (auto) inp.held.add("autoAim"); else inp.held.delete("autoAim");
      for (let k = 0; k < 30; k++) s.update(1 / 60);
      s.hud.toasts.length = 0; if (s.mode.banner) s.mode.banner = null;
      s.render();
    }, { cfg, auto });
    await page.screenshot({ path: path.join(SHOTS, name) });
  };
  await shot("aim-gimbal-off.png", { mode: "ANGLE", gimbal: false, assist: "weak", camTilt: 25, pitch: 45, tstart: [0, 0, -40], tvel: [0, 0, 0] }, false);
  await shot("aim-gimbal-on.png", { mode: "ANGLE", gimbal: true, assist: "mid", camTilt: 25, pitch: 45, tstart: [0, 0, -40], tvel: [0, 0, 0] }, false);
  await shot("aim-lead.png", { mode: "ANGLE", gimbal: true, assist: "mid", camTilt: 25, pitch: 25, tstart: [-2, 0, -35], tvel: [15, 0, 0] }, false);
  await shot("aim-auto.png", { mode: "ANGLE", gimbal: true, assist: "weak", camTilt: 25, pitch: 25, yaw: 0.25, tstart: [-4, 2, -35], tvel: [6, 0, 0] }, true);
  console.log("스크린숏: " + ["aim-gimbal-off", "aim-gimbal-on", "aim-lead", "aim-auto"].map((n) => path.join(SHOTS, n + ".png")).join(" "));
  console.log(errs.slice(0, 5).join("\n") || "no page errors");
  await b.close();
})();
