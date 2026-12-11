// 조준 보조 (사용자 피드백 "자동 수평 모드에서는 기체가 앞으로 숙여 화면 가운데가 땅을 향해 적을 맞히기 어렵다")
// 네 기능 모두 설정(조종 → 조준)에서 켜고 끌 수 있다 — settings.aim
//   1. 수평 안정 조준(gimbal): ACRO 가 아닌 모드에서 총구(조준 방향)는 기체의 앞뒤·좌우 기울기를 무시하고
//      기수 방위를 따라 수평을 유지한다(카메라 기울기를 gimbalPitch 비율만큼만 따른다). 조준선은 이 방향을 화면에 투영한 곳에 그려지므로 보이는 곳 = 맞는 곳
//   2. 조준 보조 세기: 약(예전 그대로) · 중 · 강 — ACRO 가 아닌 모드에서 보조 원뿔을 넓히고 탄을 표적 예상 위치로 더 강하게 모은다 (ACRO 는 늘 '약')
//   3. 예상 위치 표시: 보조 중인 적(+ 앞쪽 가까운 적 2대)에 "여기를 쏴야 맞는다" 작은 고리 — 부드럽게 나타나고 사라진다(깜빡임 없음)
//   4. 자동 조준 버튼: 누르고 있는 동안 조준선 근처(25°) 가장 가까운 적을 따라가며 탄이 그쪽으로 완전히 꺾인다. 대신 레이저 피해 ×0.85
// 적 AI 는 영향 없음. 매 프레임 새 객체를 만들지 않는다
import * as THREE from "../vendor/three.module.min.js";
import { settings, clamp } from "./config.js";

const LASER_SPEED = 170;            // combat.js 의 플레이어 레이저 탄속과 같다
const DEG = Math.PI / 180;
// cone: 탄을 끌어당기는 원뿔(반각, rad) · pull: 예상 위치 쪽으로 꺾는 비율 · aim: '조준선에 걸림'(HUD 색·자동 사격) 원뿔
export const ASSIST = {
  weak: { cone: 0.075 * 1.1, pull: 0.8, aim: 0.06 * 1.1, keep: 1 },       // 예전 동작 그대로
  mid: { cone: 10 * DEG, pull: 0.94, aim: 7 * DEG, keep: 1.3 },
  strong: { cone: 15 * DEG, pull: 1, aim: 10 * DEG, keep: 1.3 },
};
export const ASSIST_NAMES = [["weak", "약"], ["mid", "중"], ["strong", "강"]];
const AUTO_CONE = 25 * DEG, AUTO_KEEP = 35 * DEG, AUTO_DMG = 0.85;
const XTRA_R = 150, XTRA_CONE = Math.cos(30 * DEG);   // 예상 위치를 함께 보여 줄 앞쪽 적: 거리 · 각도

const _ax = new THREE.Vector3(), _a = new THREE.Vector3();
const _s = {}, _t = {};

// 수평 안정 조준을 쓸지 (ACRO 는 늘 기체 고정)
export function gimbalOn(flightMode) {
  const A = settings.aim;
  return flightMode !== "ACRO" && (!A || A.gimbal !== false);
}
// out: 기체+카메라 상향각 방향(입력) → 수평 안정 조준 방향(출력). heading: 기수 방위
// camFwd 가 있으면 조준 방향이 카메라 정면에서 lim(rad) 넘게 벗어나지 않게 묶는다 (조준선이 화면 밖으로 나가지 않게)
export function gimbalAim(out, heading, camFwd, lim) {
  const A = settings.aim, k = A && A.gimbalPitch !== undefined ? A.gimbalPitch : 0.2;
  const e = Math.asin(clamp(out.y, -1, 1)) * k, ce = Math.cos(e);
  out.set(-Math.sin(heading) * ce, Math.sin(e), -Math.cos(heading) * ce);
  if (!camFwd) return out;
  const ang = Math.acos(clamp(out.dot(camFwd), -1, 1));
  if (ang > lim) {
    _ax.crossVectors(camFwd, out);
    if (_ax.lengthSq() < 1e-10) return out.copy(camFwd);
    out.copy(camFwd).applyAxisAngle(_ax.normalize(), lim);
  }
  return out;
}

export class AimAssist {
  constructor(c) {
    this.c = c;
    this.P = ASSIST.weak;
    this.auto = false;          // 자동 조준 버튼을 누르고 있다
    this.autoT = null;          // 자동 조준이 따라가는 적
    this.focus = null;          // 지금 보조 중인 적 (시야 확인됨)
    this.autoK = 0;             // AUTO 표시 페이드
    this.E = Array.from({ length: 4 }, () => ({ a: null, k: 0, m: 0, want: false, main: false, p: new THREE.Vector3() }));
    this.x1 = null; this.x2 = null; this.xT = 0;
  }
  reset() { this.auto = false; this.autoT = null; this.focus = null; }

  _ok(t) { const c = this.c; return t && t.alive && t.targetable && !t.cloaked && !t.noTarget && c.hostile(c.player, t); }
  _ang(t) {
    const pl = this.c.s.player;
    _a.copy(t.pos).sub(pl.aimPos);
    const d = _a.length();
    return d < 1 ? 0 : Math.acos(clamp(_a.dot(pl.aimDir) / d, -1, 1)) - Math.atan((t.radius || 1) / d) * 0.5;
  }

  // 매 프레임 (플레이어 무기 처리 시작에서)
  update(dt, inp) {
    const c = this.c, pl = c.s.player, A = settings.aim || {};
    while (inp.take("autoAim"));                    // 누름 엣지는 쓰지 않는다 (큐에 쌓이지 않게)
    this.P = pl.flightMode === "ACRO" ? ASSIST.weak : ASSIST[A.assist] || ASSIST.mid;
    this.auto = A.autoBtn !== false && inp.isHeld("autoAim");
    if (this.auto) {
      let t = this.autoT;
      if (!(this._ok(t) && t.pos.distanceTo(pl.aimPos) < c.aimRange * 1.1 && this._ang(t) < AUTO_KEEP && c._vis(pl.aimPos, t))) {
        t = c._aimTarget(AUTO_CONE, c.aimRange);
        if (t && !c._vis(pl.aimPos, t)) t = null;
      }
      this.autoT = t;
    } else this.autoT = null;
    // 보조 표적: 자동 조준 표적 > (방금까지 보조하던 적이 원뿔 ×keep 안이면 유지) > 원뿔 안 가장 가까운 적
    let f = this.autoT;
    if (!f) {
      const o = this.focus, P = this.P;
      if (P.keep > 1 && this._ok(o) && o.pos.distanceTo(pl.aimPos) < c.aimRange && this._ang(o) < P.cone * P.keep && c._vis(pl.aimPos, o)) f = o;
      else { f = c._aimTarget(P.cone, c.aimRange); if (f && !c._vis(pl.aimPos, f)) f = null; }
    }
    this.focus = f;
    this.autoK = clamp(this.autoK + (this.auto ? dt * 8 : -dt * 5), 0, 1);
    const tb = this._btn !== undefined ? this._btn : (this._btn = document.querySelector("#touch .b-auto"));   // 터치 '자동조준' 버튼: 설정으로 숨김 · 누르는 동안 강조
    if (tb) { const hid = A.autoBtn === false; if (tb.hidden !== hid) tb.hidden = hid; if (tb.classList.contains("on") !== this.auto) tb.classList.toggle("on", this.auto); }
    this._marks(dt, A.lead !== false);
  }

  // 발사 방향 d 를 보조 표적의 예상 위치 쪽으로 꺾는다. 반환: 레이저 피해 배율
  steer(d, tmp) {
    const pl = this.c.s.player, t = this.focus;
    if (t) {
      this.c._lead(pl.aimPos, t, LASER_SPEED, tmp).sub(pl.aimPos).normalize();
      d.lerp(tmp, t === this.autoT ? 1 : this.P.pull).normalize();
    }
    return this.auto ? AUTO_DMG : 1;
  }

  // ── 예상 위치 고리 ──
  _want(a, main) {
    let free = null, low = null;
    for (const e of this.E) {
      if (e.a === a) { e.want = true; e.main = main; return; }
      if (!e.a && !free) free = e;
      if (!e.want && (!low || e.k < low.k)) low = e;
    }
    const e = free || low;
    if (!e) return;
    e.a = a; e.k = 0; e.m = main ? 1 : 0; e.want = true; e.main = main;
  }
  _pickExtra() {
    const c = this.c, pl = c.s.player;
    let a1 = null, a2 = null, d1 = XTRA_R, d2 = XTRA_R;
    for (const o of c.actors) {
      if (!this._ok(o) || o.kind === "prop") continue;
      _a.copy(o.pos).sub(pl.aimPos);
      const d = _a.length();
      if (d >= d2 || d < 3 || _a.dot(pl.aimDir) < d * XTRA_CONE) continue;
      if (d < d1) { a2 = a1; d2 = d1; a1 = o; d1 = d; } else { a2 = o; d2 = d; }
    }
    this.x1 = a1 && c._vis(pl.aimPos, a1) ? a1 : null;
    this.x2 = a2 && c._vis(pl.aimPos, a2) ? a2 : null;
  }
  _marks(dt, on) {
    const pl = this.c.s.player;
    for (const e of this.E) e.want = false;
    if (on) {
      if ((this.xT -= dt) <= 0) { this.xT = 0.2; this._pickExtra(); }
      if (this.focus) this._want(this.focus, true);
      if (this.x1 && this.x1 !== this.focus && this._ok(this.x1)) this._want(this.x1, false);
      if (this.x2 && this.x2 !== this.focus && this._ok(this.x2)) this._want(this.x2, false);
    }
    for (const e of this.E) {
      if (!e.a) continue;
      if (!this._ok(e.a)) { e.a = null; e.k = 0; continue; }
      e.k = clamp(e.k + (e.want ? dt * 6 : -dt * 4), 0, 1);
      e.m = clamp(e.m + (e.main && e.want ? dt * 6 : -dt * 6), 0, 1);
      if (e.k <= 0 && !e.want) { e.a = null; continue; }
      this.c._lead(pl.aimPos, e.a, LASER_SPEED, e.p);
    }
  }

  // HUD: 예상 위치 고리 + AUTO 표시 (조준선을 그린 뒤 호출)
  draw(h) {
    const g = h.g, u = h.u, c = this.c, cam = c.s.camera, pl = c.s.player, K = h.mk || 1;
    for (const e of this.E) {
      if (!e.a || e.k <= 0.01) continue;
      h.project(e.p, cam, _s);
      if (!_s.front) continue;
      h.project(e.a.pos, cam, _t);
      const auto = e.a === this.autoT, col = auto ? "#ffd24a" : "#7fe6ff", al = e.k * (0.5 + 0.5 * e.m);
      const dx = _s.x - _t.x, dy = _s.y - _t.y, off = Math.hypot(dx, dy), r = (5 + 2.5 * e.m) * u * K;
      if (_t.front && off > r + 4 * u) {   // 표적 → 예상 위치 가는 선
        const k = (r + 1 * u) / off;
        g.beginPath(); g.moveTo(_t.x, _t.y); g.lineTo(_s.x - dx * k, _s.y - dy * k);
        h.fade(al * 0.45); g.lineWidth = 1.4 * u; g.strokeStyle = col; g.stroke();
      }
      h.fade(al);
      g.beginPath(); g.arc(_s.x, _s.y, r, 0, Math.PI * 2);
      h.stroke2(col, (1.6 + 0.8 * e.m) * u * Math.min(K, 1.5));
      g.beginPath(); g.arc(_s.x, _s.y, 1.4 * u, 0, Math.PI * 2); g.fillStyle = col; g.fill();
    }
    // 자동 조준: 표적 둘레 금색 모서리 꺾쇠 + 조준선 옆 AUTO
    if (this.autoK > 0.01) {
      const t = this.autoT;
      if (t) {
        h.project(t.pos, cam, _t);
        if (_t.front) {
          const d = Math.max(1, t.pos.distanceTo(cam.position)), px = clamp((t.radius || 1) * 1.3 * h.H / (2 * Math.tan(cam.fov * DEG / 2)) / d, 10 * u * K, 60 * u * K), q = px * 0.45;
          g.beginPath();
          for (let i = 0; i < 4; i++) {
            const sx = i & 1 ? 1 : -1, sy = i & 2 ? 1 : -1, x = _t.x + sx * px, y = _t.y + sy * px;
            g.moveTo(x - sx * q, y); g.lineTo(x, y); g.lineTo(x, y - sy * q);
          }
          h.fade(this.autoK); h.stroke2("#ffd24a", 2.6 * u * Math.min(K, 1.5));
        }
      }
      _a.copy(pl.aimPos).addScaledVector(pl.aimDir, 80);
      h.project(_a, cam, _s);
      if (_s.front) {
        h.fade(this.autoK * (t ? 1 : 0.6));
        h.text(t ? "AUTO" : "AUTO —", _s.x - 44 * u, _s.y + 24 * u, { size: 12, align: "right", color: t ? "#ffd24a" : "#c9b98a" });   // 왼쪽 아래: 오른쪽의 HIT·LOCK 글자와 겹치지 않게
      }
    }
    h.fade(1);
  }
}
