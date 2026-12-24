// 한 판의 게임: 월드 + 플레이어 + 모드 + 효과를 묶고 프레임마다 갱신/렌더
import * as THREE from "../vendor/three.module.min.js";
import { settings, FLIGHT_MODES, FLIGHT_MODE_INFO } from "./config.js";
import { World } from "./world.js";
import { hdBackdrop } from "./gfx.js";
import { Player, CAMERA_NAMES } from "./player.js";
import { FX } from "./fx.js";
import { Feel } from "./feel.js";
import { MAPS } from "./maps/index.js";
import { stageDef, strikeMapId } from "./maps/stagevar.js";
import { runCfg } from "./modes/strikerun.js";   // 돌파 작전 진행: 미션 번호는 저장된 진행에서
import { RaceMode } from "./modes/race.js";
import { TrackingMode } from "./modes/tracking.js";
import { FreestyleMode } from "./modes/freestyle.js";
import { SurvivalMode } from "./modes/survival.js";
import { TeamFightMode } from "./modes/teamfight.js";
import { SurvivalHuntMode } from "./modes/svhunt.js";
import { ChallengeMode } from "./modes/challenge.js";
import { TrainingMode } from "./modes/training.js";
import { ConquestMode } from "./modes/conquest.js";
import { PvpMode } from "./modes/pvp.js";
import { portrait, hasArt } from "./portraits.js";
import { CAST } from "./story.js";
import * as GP from "./garage.js";
import { metrics, judge } from "./objectives.js";
const _cp = new THREE.Vector3(), _cq = new THREE.Quaternion();

const MODES = { race: RaceMode, tracking: TrackingMode, freestyle: FreestyleMode, survival: SurvivalMode, challenge: ChallengeMode, training: TrainingMode, conquest: ConquestMode, pvp: PvpMode };
// 다른 모듈이 새 게임 모드를 붙일 때 (예: 점령전 AOS): registerMode("aos", AosMode)
export const registerMode = (id, cls) => { MODES[id] = cls; };

const SLOWMO_OFF = true;   // 격추·보스 등장 때의 슬로모션·히트스톱을 모두 끈다

export class Session {
  constructor(game, cfg) {
    this.game = game;
    this.cfg = cfg;
    this.hud = game.hud;
    // 돌파 작전: cfg.map 은 작전을 고른 기본맵(캠페인). 작전 묶음의 지역 맵이 있으면 그 맵을 불러온다 (없으면 기본맵, maps/stagevar.js strikeMapId)
    //  campaign = 기록·이어 가기·협동 방 기준 맵 id, map = 실제로 나는 맵
    runCfg(cfg);
    this.campaign = cfg.map;
    this.map = (cfg.mode === "strike" && MAPS[strikeMapId(cfg.map, cfg.op || 1)]) || MAPS[cfg.map];
    this.world = new World(stageDef(this.map, cfg), game.q || "med", game.renderer);   // 돌파 작전: 작전 단계별 변형 맵 (그 밖의 모드는 기본맵 그대로)
    hdBackdrop(this.world, this.map.id);   // 실사: 함대전 우주 · 도시 노을 하늘 (켠 사람만)
    this.camera = new THREE.PerspectiveCamera(settings.fov, innerWidth / innerHeight, 0.05, 4000);
    this.fx = new FX(this.world.scene);
    this.applyQuality(game.q || "med");
    this.feel = new Feel(this);
    game.sound.onPlay = (name, vol) => this.feel.onSound(name, vol);
    this.player = new Player(this);
    this.time = 0;
    this.timeK = 1;                    // 시간 배율 (히트스톱·슬로모션). 입력·화면 효과는 실제 시간으로 돈다
    this._slow = null;
    this.result = null;
    this.resultTimer = 0;
    this.mode = new (cfg.mode === "survival" && cfg.variant === "tf" ? (this.map.tf && this.map.tf.hunt ? SurvivalHuntMode : TeamFightMode) : MODES[cfg.mode])(this, cfg);   // 팀 파이트(레이저 태그풍 · 전용 맵)는 서바이벌의 별도 모드 클래스
    if (cfg.title) this.mode.title = cfg.title;   // 스토리 단계 이름
    GP.setToast((t, c) => this.hud.toast(t, c, 2, 18));   // 퀘스트·업적 달성 알림
    GP.pilotBegin(cfg);   // 연습 모드는 파일럿 경험치 없음
    if (!this.mode.combat && cfg.mode !== "training") { const L = GP.loadout(null, null, { pilot: GP.pilotFair(cfg) }); this.player.body.boost = 1 + L.thrust; this.player.body.agi = Math.max(0.7, Math.min(1.5, 1 + L.turn)); }   // 모터 업그레이드 (전투 없는 모드)
    this.mode.start();
    this.player.updateCamera(0, this.camera);
    game.input.flush();
  }

  // 히트스톱/슬로모션: dur 초 동안 시간을 min 배로 (hold 비율만큼 머물렀다가 부드럽게 원래대로)
  // '움직임 줄이기' 설정이면 하지 않는다. 더 강한(느린) 요청이 이미 진행 중이면 무시
  slowMo(dur, min, hold = 0.35) {
    if (SLOWMO_OFF || (settings.fx && settings.fx.reduceMotion) || this.cfg.net) return;   // 슬로모션은 쓰지 않는다(사용자 요청). 온라인 경기도 마찬가지
    const s = this._slow;
    if (s && s.t < s.dur && s.min <= min) return;
    this._slow = { t: 0, dur, min, hold };
  }
  _timeScale(dt) {
    const s = this._slow;
    if (!s) return 1;
    s.t += dt;
    if (s.t >= s.dur || this.result) { this._slow = null; return 1; }
    const k = s.t / s.dur;
    if (k < s.hold) return s.min;
    const e = (k - s.hold) / (1 - s.hold);
    return s.min + (1 - s.min) * e * e;
  }

  update(dt0) {
    const g = this.game, inp = g.input, pl = this.player, mode = this.mode;
    this.timeK = this._timeScale(dt0);
    const dt = this.hold ? 0 : dt0 * this.timeK;   // hold: 업그레이드 창 등으로 세계를 잠시 멈춤 (혼자 할 때)
    this.time += dt;
    if (mode.state === "run" && !pl.crashed && !pl.body.onGround) GP.ev("fly", dt);
    // 지난 프레임의 화면 흔들림을 걷어낸다: 모드·판정 코드는 흔들리지 않은 카메라만 본다
    this.feel.restore(this.camera);

    // 공통 조작: 시점·비행 모드·리셋
    if (inp.take("camera")) this.hud.toast(`시점: ${CAMERA_NAMES[pl.cycleCamera()]}`, "#9fd8ff", 1.2, 20);
    let fm = null;
    for (let i = 0; i < FLIGHT_MODES.length; i++) if (inp.take(`mode${i + 1}`)) fm = FLIGHT_MODES[i];
    for (let i = FLIGHT_MODES.length + 1; i <= 5; i++) inp.take(`mode${i}`);
    if (inp.take("modeNext")) fm = FLIGHT_MODES[(FLIGHT_MODES.indexOf(pl.flightMode) + 1) % FLIGHT_MODES.length];
    if (fm && pl.setFlightMode(fm)) { this.hud.toast(`${FLIGHT_MODE_INFO[fm].label} — ${FLIGHT_MODE_INFO[fm].ko}`, "#9fd8ff", 1.4, 22); g.sound.play("click"); }
    if (inp.take("reset") && mode.state === "run") mode.onReset();

    inp.enabled = !mode.locked || mode.state === "done";
    const ctl = inp.update(dt0);
    if (this.cfg.net && g.state === "pause") { ctl.throttle = pl.flightMode === "ACRO" ? -0.2 : 0; ctl.pitch = ctl.roll = ctl.yaw = 0; }   // 온라인 일시정지: 멈추지 않고 제자리 비행
    if (mode.state === "done") { ctl.throttle = pl.flightMode === "ACRO" ? -0.2 : 0; ctl.pitch = ctl.roll = ctl.yaw = 0; }

    pl.update(dt, ctl);
    mode.update(dt);
    this.world.update(dt);
    if (mode.lateUpdate) mode.lateUpdate(dt);   // 보스 등장 컷: 모든 갱신이 끝난 뒤 등장 동작·컷 카메라 (combatmode.js)
    pl.updateCamera(dt, this.camera);
    if (this.debugCam) {
      // mix(0~1)가 있으면 조종사 시점과 컷 카메라 사이를 섞는다 (보스 등장 컷: 부드럽게 갔다가 돌아온다 — bossintro.js)
      const d = this.debugCam, cam = this.camera, k = d.mix === undefined ? 1 : Math.max(0, Math.min(1, d.mix));
      if (k < 1) { _cp.copy(cam.position); _cq.copy(cam.quaternion); }
      const f0 = cam.fov;
      cam.position.fromArray(d.pos); cam.lookAt(...d.look); cam.fov = d.fov || 60;
      if (k < 1) { cam.position.lerpVectors(_cp, cam.position, k); cam.quaternion.slerpQuaternions(_cq, cam.quaternion, k); cam.fov = f0 + (cam.fov - f0) * k; }
      cam.updateProjectionMatrix();
    }
    this.feel.update(dt0, this.camera);   // 컷신 카메라에도 흔들림이 얹히도록 그 뒤에
    this.camera.updateMatrixWorld();
    this.camera.matrixWorldInverse.copy(this.camera.matrixWorld).invert();
    this.world.follow(this.camera, pl.body.pos);
    this.fx.update(dt, this.camera, this.hud.H);
    g.sound.motor(pl.body.disabled ? 0 : pl.body.thrust, pl.body.speed, true);

    if (this.result) {
      this.resultTimer += dt0;
      if (this.resultTimer > 1.4 && !this.resultShown) { this.resultShown = true; g.showResult(this.result); }
    }
  }

  render() {
    this.game.draw(this.world.scene, this.camera, this.world.bloom, this.world.exposure);
    const h = this.hud;
    h.clear();
    this.feel.draw(h);
    if (!this.mode.cut) h.drawFlight(this, this.game.dt);   // 보스 컷신 중에는 비행 계기를 숨긴다
    this.mode.hud(h);
    if (this.mode.swarm) this.mode.swarm.hud(h);   // 드론 함대전: 함대 전력 막대 + 무전
    this._radio(h);
    this._objHud(h);
    if (!this.mode.cut) h.drawToasts(this.game.dt);   // 보스 등장 컷 중에는 알림·전투 기록 줄을 가린다 (컷이 끝난 뒤에 이어서 보인다)
  }

  // 스토리 목표 체크리스트 (오른쪽 가운데): ✔ 달성 · ● 유지 중 · ✖ 실패 · ○ 판정 대기
  _objHud(h) {
    const L = this.cfg.objectives, m0 = this.mode;
    if (!L || m0.cut || h.lvl === "off" || m0.state === "countdown" && m0.time < 0) return;
    const u = h.u, m = metrics(m0), w = 230 * u, lh = 19 * u, ph = 26 * u + L.length * lh, x = h.L.r - w, y = h.H * 0.36;
    h.plate(x, y, w, ph, { accent: "#ffd24a", side: "right", skew: 0.04 });
    const got = L.filter((o) => judge(o, m).ok && (judge(o, m).final || judge(o, m).keep)).length;
    h.text(`목표 ${this.cfg.need}개 이상 달성`, x + 12 * u, y + 13 * u, { size: 11.5, base: "middle", bold: true, color: "#ffd24a", shadow: false });
    L.forEach((o, i) => {
      const j = judge(o, m), yy = y + 30 * u + i * lh;
      const mark = j.ok && j.final ? "✔" : j.ok && j.keep ? "●" : !j.ok && j.final ? "✖" : "○";
      const col = mark === "✔" ? "#35ff7a" : mark === "●" ? "#9fe8b8" : mark === "✖" ? "#ff6b5a" : "#b4c2d4";
      h.text(mark, x + 14 * u, yy, { size: 12, base: "middle", color: col, shadow: false });
      h.text((o.req ? "★ " : "") + o.text, x + 30 * u, yy, { size: 12, base: "middle", color: mark === "✖" ? "#ff9a8a" : "#fff", shadow: false });
    });
    void got;
  }

  // 스토리 무전: 정해진 시각에 동료 얼굴과 한 줄 대사를 4.5초 띄운다
  _radio(h) {
    const R = this.cfg.radio, m = this.mode;
    if (!R || m.state !== "run" || m.cut || h.lvl === "off") return;
    const cur = R.find(([at]) => m.time >= at && m.time < at + 4.5);
    if (!cur) return;
    const [at, who, line] = cur, e = m.time - at, out = (at + 4.5 - m.time) * 3;
    // 홀로그램 통신 화면: 가운데 선에서 펼쳐지고, 글자는 한 자씩 찍히며, 끝날 때 접혀 사라진다
    const k = Math.min(1, e * 5, out), alpha = Math.min(1, e * 8, out + 0.2);
    const u = h.u, L = h.L, g = h.g, w = Math.min(470 * u, h.W - 32 * u), ph = 62 * u, x = L.cx - w / 2, y = L.conTop - ph - 70 * u;
    const col = CAST[who] || "#5ff0ff";
    g.save(); g.globalAlpha = alpha;
    const P = h.holo(x, y, w, ph, { col, k, t: m.time, emit: [L.cx, L.conTop - 8 * u] });
    if (k > 0.85) {
      g.save(); g.beginPath(); g.rect(x, P.y, w, P.h); g.clip();
      const src = portrait(who, "normal");
      if (src) {
        this._rimg = this._rimg || {};
        let img = this._rimg[who];
        if (!img) { img = this._rimg[who] = new Image(); img.src = src; }
        if (img.complete && img.naturalWidth) {
          const ix = x + 8 * u + P.gx, iy = y + 5 * u, iw = 50 * u, ih = ph - 10 * u;
          g.save(); g.beginPath(); g.rect(ix, iy, iw, ih); g.clip(); g.globalAlpha *= 0.82;
          if (hasArt(who)) { const kk = img.naturalWidth / 1200; g.drawImage(img, 330 * kk, 70 * kk, 540 * kk, 580 * kk, ix - 2 * u, iy - 3 * u, 54 * u, 58 * u); } else g.drawImage(img, 90, 70, 220, 240, ix - 2 * u, iy - 3 * u, 54 * u, 58 * u);
          g.globalCompositeOperation = "source-atop"; g.fillStyle = col + "40"; g.fillRect(ix, iy, iw, ih);   // 홀로그램 색조
          g.globalCompositeOperation = "source-over"; g.fillStyle = "#00000030"; for (let yy = iy; yy < iy + ih; yy += 2.5 * u) g.fillRect(ix, yy, iw, u);
          g.restore();
          g.strokeStyle = col + "88"; g.lineWidth = u; g.strokeRect(ix, iy, iw, ih);
        }
      }
      const tx = x + (src ? 68 : 16) * u + P.gx, n = Math.max(0, Math.floor((e - 0.2) * 34));   // 초당 34자 타자
      h.holoText(`◢ ${who}`, tx, y + 17 * u, { size: 11.5, base: "middle", bold: true, color: col });
      h.text("● REC", x + w - 12 * u, y + 15 * u, { size: 9, base: "middle", align: "right", color: Math.sin(m.time * 6) > 0 ? "#ff5a5a" : "#ff5a5a44", shadow: false, mono: true });
      h.holoText(line.slice(0, n) + (n < line.length && Math.sin(m.time * 20) > 0 ? "▌" : ""), tx, y + 40 * u, { size: 14, base: "middle", color: "#eafcff", glow: col, blur: 6 });
      g.restore();
    }
    g.restore();
  }

  // 그래픽 단계에 따른 파티클 수·시야 거리. 안개가 완전히 덮는 거리 너머는 그리지 않는다(낮음은 안개 끝, 보통은 1.6배)
  applyQuality(q) {
    this.fx.density = q === "low" ? 0.45 : q === "med" ? 0.75 : 1;
    const fog = this.world.scene.fog, ff = fog && fog.far ? fog.far : 2000;
    const want = Math.max(q === "low" ? 600 : 900, ff * (q === "low" ? 1.05 : 1.6), this._skyFar());
    this.camera.far = q === "high" ? 4000 : Math.min(4000, want);
    this.camera.updateProjectionMatrix();
  }

  // 안개를 받지 않는 먼 배경(행성·달·오로라·별 등)까지는 잘리지 않도록: 그 물체들의 가장 먼 거리 + 맵 크기
  _skyFar() {
    if (this._sky !== undefined) return this._sky;
    let far = 0;
    const sp = new THREE.Sphere();
    this.world.scene.traverse((o) => {
      const m = o.material;
      if (!m || (Array.isArray(m) ? !m.some((x) => x.fog === false) : m.fog !== false)) return;
      o.updateWorldMatrix(true, false);
      if (o.isSprite) { const sc = o.getWorldScale(new THREE.Vector3()); far = Math.max(far, o.getWorldPosition(sp.center).length() + Math.max(sc.x, sc.y)); return; }
      const g = o.geometry;
      if (!g) return;
      if (!g.boundingSphere) g.computeBoundingSphere();
      sp.copy(g.boundingSphere).applyMatrix4(o.matrixWorld);
      far = Math.max(far, sp.center.length() + sp.radius);
    });
    return (this._sky = far > 0 ? far + this.world.size * 1.5 : 0);
  }

  resize(w, h) {
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  onFinish(result) { this.result = result; this.resultTimer = 0; }

  dispose() {
    this.mode.dispose();
    this.player.dispose();
    this.fx.dispose();
    this.feel.dispose();
    this.game.sound.onPlay = null;
    this.world.dispose();
    this.game.sound.motor(0, 0, false);
  }
}
