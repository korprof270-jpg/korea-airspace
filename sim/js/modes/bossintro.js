// 보스 등장 연출: 짧은 카메라 컷 + 원형(아키타입)별 등장 동작 + 먼지·파편 + 등장음
//  · 컷: 조종사 시점 → 보스 앞 낮은 자리 → 조종사 시점으로 부드럽게 돌아온다 (보스 2.0초 · 중간 보스 1.1초). 그동안 전투는 멈춘다
//    (CombatMode.update 가 combat.update 를 부르지 않는다 — 탄·피해 없음). 슬로모션 없음: 등장 동작만 실시간으로 돈다
//  · 등장 동작은 '보이는 몸'(유닛 그룹·드론 모델)만 옮긴다. 판정 위치·충돌 상자·체력은 그대로이고, 컷이 끝나면 제자리로 돌아와 있다
//      drop    하늘에서 착지 (strider·walker·tripod·hound·spider + 일반 지상 유닛) — 착지 먼지·파편
//      biped   착지 → 웅크렸다 일어서며 몸을 돌려 세운다 (brawler·knight·sniper)
//      burrow  땅을 뚫고 솟아오른다 (crawler·borer·serpent·centipede·scorpion) — 솟는 동안 흙먼지·파편
//      descend 구름 위에서 천천히 내려온다 (warden·gyro·blimp·swarm·hive + 일반 함선)
//      flyin   먼 곳에서 기울여 날아 들어와 기수를 든다 (raptor·heli·tilt·wing·morph + 일반 드론 보스)
//      wake    교전 전부터 서 있던(미리 놓인) 보스: 제자리에서 웅크렸다 일어선다 / 떠오르며 수평을 잡는다 (a.introWake)
//  · 화면 번쩍임·섬광 없음: 레터박스는 서서히 들어오고, 효과는 먼지·파편·카메라 흔들림뿐
//  · 건너뛰기: 화면 탭 · 아무 키 · 사격 버튼. 같은 이름의 보스는 한 판에 한 번만 컷을 보여 준다
import * as THREE from "../../vendor/three.module.min.js";
import { settings } from "../config.js";
import { modelHigh } from "../modeltier.js";
import { indoorSpace } from "./bossdefs.js";

const V3 = THREE.Vector3, _v = new V3(), _w = new V3(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
const STYLE = {
  strider: "drop", walker: "drop", tripod: "drop", hound: "drop", spider: "drop",
  brawler: "biped", knight: "biped", sniper: "biped",
  crawler: "burrow", borer: "burrow", serpent: "burrow", centipede: "burrow", scorpion: "burrow",
  warden: "descend", gyro: "descend", blimp: "descend", swarm: "descend", hive: "descend",
  raptor: "flyin", heli: "flyin", tilt: "flyin", wing: "flyin", morph: "flyin",
};
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const sm = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const outCubic = (x) => 1 - Math.pow(1 - clamp(x, 0, 1), 3);
const outBack = (x) => { x = clamp(x, 0, 1); const c = 1.70158; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };

// 한 판에 한 번: 같은 이름(뒤 번호 제외)의 보스는 다시 컷을 보여 주지 않는다
export function introSeen(mode, name) {
  const S = mode._introSeen || (mode._introSeen = new Set()), key = String(name || "").replace(/\s+\d+$/, "");
  if (S.has(key)) return true;
  S.add(key); return false;
}
export const introStyle = (arch) => STYLE[arch] || null;

export class BossIntro {
  // k: 컷 상태 { t, dur, a, mid, ... } (combatmode.js bossIntro 가 만든다)
  constructor(mode, k) {
    const s = mode.s, a = k.a, w = s.world;
    this.m = mode; this.s = s; this.k = k; this.a = a; this.w = w;
    const br = mode.brains ? mode.brains.find((b) => b.a === a) : null, T = br && br.T;
    this.T = T || null;
    this.obj = a.unit ? a.unit.group : a.model || null;
    this.P = (a.unit ? a.unit.group.position : a.pos).clone();   // 보이는 몸의 제자리 (지상 = 발밑)
    this.H = T ? T.M.H : (a.radius || 4) * 1.4; this.R = T ? T.M.R : a.bodyR || a.radius || 4;
    const gy = w.h(this.P.x, this.P.z, this.P.y + 1);
    this.gy = gy; this.alt = this.P.y - gy;
    let st = T ? STYLE[T.def.arch] || (T.type === "ground" ? "drop" : T.type === "ship" ? "descend" : "flyin") : null;
    if (!st) st = !this.obj || a.static || a.kind === "core" || a.kind === "turret" ? "none" : a.unit ? ((br && br.type === "ship") || this.alt > 14 ? "descend" : "drop") : "flyin";
    if (a.introWake && st !== "none") st = "wake";   // 교전 전부터 서 있던(미리 놓인) 보스: 하늘·땅속에서 오지 않고 제자리에서 깨어난다
    this.land = st === "wake" ? !!a.unit && !((br && br.type === "ship") || this.alt > 14) : st === "drop" || st === "biped" || st === "burrow";
    this.style = st; this.arch = T ? T.def.arch : a.unit ? "unit" : a.botKind || a.kind;
    this.ground = this.land;
    // 실내: 방 높이 안에서만 움직인다
    const indoor = !!(br && br.indoor) || !!(w.def && w.def.space && w.def.space(this.P.x, this.P.z));
    const sp = indoor ? indoorSpace(w, this.P.x, this.P.z) : null, room = sp ? Math.max(1, sp.ceil - this.P.y - this.H * (this.ground ? 1.05 : 0.6)) : 1e9;
    this.indoor = indoor;
    this.Hd = Math.min(room, st === "descend" ? Math.max(42, this.H * 2.6) : st === "flyin" ? 26 : Math.max(30, this.H * 2.6));
    // 날아 들어오는 쪽: 조종사 반대편(보스 뒤)에서
    const pp = s.player.body.pos;
    this.back = new V3(this.P.x - pp.x, 0, this.P.z - pp.z); if (this.back.lengthSq() < 1) this.back.set(0, 0, -1); this.back.normalize();
    this.far = indoor ? Math.min(22, sp ? sp.w * 0.4 : 22) : Math.max(75, this.R * 7);
    this.side = Math.random() < 0.5 ? -1 : 1;
    this.fxK = modelHigh() ? 1 : w.quality === "low" ? 0.3 : 0.5;   // 파티클: 보통·낮음에서는 줄인다
    this.dustC = (T && T.th && T.th.fl && ((T.th.fl.fissure && T.th.fl.fissure.puff) || (T.th.fl.wave && T.th.fl.wave.puff))) || 0x8a7d6c;
    this.base = { p: new V3(), q: new THREE.Quaternion(), s: new V3() }; this.applied = false; this.ev = {}; this.fxT = 0;
    this.off = new V3();
    this._cam();
    // 건너뛰기: 화면 탭 · 아무 키 (Esc 는 일시정지라 제외)
    this.skip = false;
    this._on = (e) => {
      if (mode.cut !== k) return this._unlisten();
      if (e.type === "keydown" && (e.repeat || e.key === "Escape")) return;
      if (k.t > 0.3) this.skip = true;
    };
    if (typeof window !== "undefined") { window.addEventListener("keydown", this._on); window.addEventListener("pointerdown", this._on); }
  }
  _unlisten() { if (typeof window !== "undefined" && this._on) { window.removeEventListener("keydown", this._on); window.removeEventListener("pointerdown", this._on); } this._on = null; }

  // 카메라 자리: 조종사 쪽 비스듬한 앞, 낮은 높이에서 올려다본다. 벽에 가리지 않는 자리를 고른다
  _cam() {
    const a = this.a, w = this.w, P = this.P, H = this.H, pp = this.s.player.body.pos;
    const R0 = a.cutR || (a.radius || 4) * 2.2 + 5, base = Math.atan2(pp.x - P.x, pp.z - P.z);
    const ly = this.ground ? P.y + H * 0.54 : P.y + (this.T ? H * 0.1 : 0);
    this.look = new V3(P.x, ly, P.z);
    let best = null;
    const r0 = Math.max(R0 * 1.25, this.ground ? H * 1.7 : this.R * 3.6);   // 몸 전체가 화면에 들어오는 거리 (키 큰 이족형·큰 함선)
    for (const r of [r0, r0 * 0.72, r0 * 0.48]) {
      for (const da of [0.5 * this.side, -0.5 * this.side, 1.15 * this.side, -1.15 * this.side, 0, Math.PI]) {
        const an = base + da, x = P.x + Math.sin(an) * r, z = P.z + Math.cos(an) * r;
        let y = this.ground ? P.y + Math.max(2.2, H * 0.2) : P.y - Math.min(H * 0.35, 8);
        y = Math.max(y, w.h(x, z, ly) + 1.8);
        _v.set(x, y, z);
        if (!best) best = { p: _v.clone(), r };
        if (w.col.blocked(_v, 1) || !w.col.visible(_v, this.look, 1.5, a.unit || null)) continue;
        best = { p: _v.clone(), r }; this.camOk = true;
        break;
      }
      if (this.camOk) break;
    }
    this.lookOff = this.look.clone().sub(P);
    this.camOff = best.p.clone().sub(P);
    this.camP = best.p; this.camD = new V3().subVectors(this.look, best.p).normalize();
  }

  // 유닛 갱신 전에: 지난 프레임에 얹은 등장 동작을 걷어낸다 (게임 쪽 코드는 늘 제자리만 본다)
  pre() {
    if (!this.applied) return;
    const o = this.obj, b = this.base;
    o.position.copy(b.p); o.quaternion.copy(b.q); o.scale.copy(b.s); this.applied = false;
  }
  // 유닛 갱신 뒤에: 등장 동작을 얹는다. e: 0(시작) → 1(제자리)
  post(e, dt) {
    const o = this.obj, off = this.off.set(0, 0, 0), b = this.base;
    if (o) { b.p.copy(o.position); b.q.copy(o.quaternion); b.s.copy(o.scale); this.P.copy(b.p); this.look.copy(b.p).add(this.lookOff); if (!this.ground) this.camP.copy(b.p).add(this.camOff); }   // 컷 중에도 조금 움직이는 보스(궤도 비행)를 따라간다
    if (!o || this.style === "none" || e >= 1) { this._events(1, dt); return; }
    let rx = 0, ry = 0, rz = 0, sy = 1, sxz = 1;
    const st = this.style, Hd = this.Hd, HIT = 0.62;
    if (st === "drop" || st === "biped") {
      const f = clamp(e / HIT, 0, 1), x = Math.max(0, e - HIT);
      off.y = Hd * (1 - f * f);
      const sq = Math.exp(-x * 9) * Math.cos(x * 20) * (e >= HIT ? 1 : 0);   // 착지 충격: 눌렸다 되돌아온다
      sy = 1 - 0.16 * sq; sxz = 1 + 0.07 * sq;
      if (st === "biped") {
        const up = outBack((e - HIT - 0.06) / (1 - HIT - 0.06));
        if (e >= HIT) sy = 0.7 + 0.3 * up; else sy = 1 - 0.3 * sm((e - 0.3) / (HIT - 0.3));   // 웅크려 내려와 일어선다
        ry = -1.25 * this.side * (1 - sm((e - HIT + 0.08) / (1 - HIT + 0.04)));                 // 몸을 돌려 세운다
      } else rx = 0.1 * (1 - f);
    } else if (st === "wake") {
      if (this.land) { const up = outBack(e / 0.62); sy = 0.78 + 0.22 * up; sxz = 1 + 0.05 * (1 - up); rx = 0.13 * (1 - sm(e / 0.62)); ry = -0.5 * this.side * (1 - sm(e / 0.8)); }   // 웅크렸다 일어서며 돌아본다
      else { const f = outCubic(e); off.y = -Math.min(this.H * 0.45, 7) * (1 - f); rz = 0.2 * this.side * (1 - sm(e)); rx = 0.12 * (1 - f); }                                             // 가라앉아 있다가 떠오르며 수평을 잡는다
    } else if (st === "burrow") {
      const x = clamp(e / 0.86, 0, 1), f = 1 - (1 - x) * (1 - x), sh = (1 - f) * this.R * 0.045;
      off.y = -this.H * 1.08 * (1 - f);
      off.x = Math.sin(e * 61) * sh; off.z = Math.cos(e * 47) * sh;
      rx = -0.16 * (1 - f); rz = 0.05 * Math.sin(e * 23) * (1 - f);
    } else if (st === "descend") {
      const f = outCubic(e);
      off.y = Hd * (1 - f); off.addScaledVector(this.back, Hd * 0.35 * (1 - f));
      rx = 0.14 * (1 - f); ry = -0.45 * this.side * (1 - sm(e)); rz = 0.06 * Math.sin(e * 5) * (1 - f);
    } else if (st === "flyin") {
      const f = outCubic(e), g = 1 - f;
      off.addScaledVector(this.back, this.far * g); off.y = Hd * g * g + Math.sin(e * Math.PI) * Hd * 0.12;
      _w.set(-this.back.z, 0, this.back.x); off.addScaledVector(_w, this.side * this.far * 0.3 * g * g);
      rz = 0.85 * this.side * Math.sin(Math.PI * clamp(e * 1.15, 0, 1)) * (1 - e * 0.4);   // 기울여 돌아 들어온다
      rx = 0.3 * Math.sin(Math.PI * clamp((e - 0.55) / 0.45, 0, 1));                        // 끝에서 기수를 든다
    }
    o.position.add(off);
    if (rx || ry || rz) o.quaternion.multiply(_q.setFromEuler(_e.set(rx, ry, rz, "YXZ")));
    if (sy !== 1 || sxz !== 1) { o.scale.x *= sxz; o.scale.z *= sxz; o.scale.y *= sy; }
    this.applied = true;
    this._events(e, dt);
  }

  // 먼지·파편·소리 (번쩍임 없음)
  _events(e, dt) {
    const s = this.s, fx = s.fx, snd = s.game.sound, ev = this.ev, st = this.style, K = this.fxK, R = this.R, P = this.P;
    const vol = this.k.mid ? 0.7 : 1, gy = this.gy, HIT = 0.62;
    const ringDust = (n, sz, sp, rr) => {
      for (let i = 0; i < n; i++) { const an = Math.random() * 6.283, r = rr * (0.6 + Math.random() * 0.5); _v.set(P.x + Math.cos(an) * r, 0, P.z + Math.sin(an) * r); _v.y = this.w.h(_v.x, _v.z, gy + 1) + 0.4; fx.dust(_v, 2, sz, sp, this.dustC, 1.5); }
    };
    if (st === "none") { if (!ev.hit && e >= 0.5) { ev.hit = true; snd.play("bossthud", 0.6 * vol); } return; }
    if (st === "wake") {
      if (!ev.hit && e >= 0.5) {
        ev.hit = true; snd.play("bossthud", (this.land ? 0.8 : 0.55) * vol, 0, this.land ? 1 : 1.15); s.feel.addTrauma(this.k.mid ? 0.15 : 0.28);
        if (this.land || this.alt < 40) ringDust(Math.round(10 * K) + 2, clamp(R * 0.42, 1.2, 4.5), clamp(R * 0.7, 3, 9), R * 0.9);
      }
      return;
    }
    if (!ev.start) {
      ev.start = true;
      if (st === "burrow") snd.play("bossrumble", 0.9 * vol);
      else if (st === "descend") snd.play("bossdescend", 0.8 * vol);
      else if (st === "flyin") snd.play("bosswhoosh", 0.8 * vol);
      else snd.play("bosswhoosh", 0.45 * vol, 0, 0.6);
    }
    this.fxT -= dt;
    const tick = this.fxT <= 0; if (tick) this.fxT = 0.05 / Math.max(0.3, K);
    if (st === "drop" || st === "biped") {
      if (!ev.hit && e >= HIT) {
        ev.hit = true;
        snd.play("bossthud", vol); s.feel.addTrauma(this.k.mid ? 0.3 : 0.5); if (s.feel.rumble) s.feel.rumble(0.8, 0.5, 260);
        _v.set(P.x, gy + 0.5, P.z);
        ringDust(Math.round(16 * K) + 3, clamp(R * 0.5, 1.2, 5), clamp(R * 0.9, 3, 12), R * 0.8);
        fx.debrisBurst(_v, 0x6a6258, Math.round(18 * K) + 2, clamp(R * 1.3, 8, 20), clamp(R * 0.07, 0.3, 0.8));
        fx.ring(_v, this.dustC, R * 2.2, 0.7);
      }
      if (ev.hit && tick && e < 0.9) ringDust(1, clamp(R * 0.4, 1, 4), 2, R * 1.1);
    } else if (st === "burrow") {
      if (tick && e < 0.86) {
        ringDust(Math.round(2 * K) + 1, clamp(R * 0.42, 1.2, 4.5), clamp(R * 0.6, 3, 9), R * 0.75);
        if (Math.random() < 0.7) { _v.set(P.x + (Math.random() - 0.5) * R, gy + 0.6, P.z + (Math.random() - 0.5) * R); fx.debrisBurst(_v, 0x5e554a, Math.round(3 * K) + 1, clamp(R * 1.2, 8, 18), clamp(R * 0.06, 0.25, 0.7)); }
        s.feel.addTrauma(0.035);
      }
      if (!ev.hit && e >= 0.8) { ev.hit = true; snd.play("bossthud", 0.9 * vol); s.feel.addTrauma(this.k.mid ? 0.25 : 0.4); if (s.feel.rumble) s.feel.rumble(0.7, 0.5, 240); _v.set(P.x, gy + 0.5, P.z); fx.ring(_v, this.dustC, R * 2, 0.7); ringDust(Math.round(10 * K) + 2, clamp(R * 0.5, 1.2, 5), clamp(R * 0.8, 3, 10), R); }
    } else if (st === "descend") {
      // 구름을 뚫고 내려온다: 선체 둘레에 옅은 구름 덩이
      if (tick && e < 0.7 && this.obj) {
        const o = this.obj.position;
        for (let i = 0; i < Math.round(2 * K) + 1; i++) { const an = Math.random() * 6.283; _v.set(o.x + Math.cos(an) * R * 0.9, o.y + (Math.random() - 0.2) * this.H * 0.5, o.z + Math.sin(an) * R * 0.9); fx.dust(_v, 1, clamp(R * 0.55, 2, 7), 1.5, 0xb9c2cc, 1.6); }
      }
      if (!ev.hit && e >= 0.82) {
        ev.hit = true; snd.play("bossthud", 0.7 * vol, 0, 0.85); s.feel.addTrauma(this.k.mid ? 0.15 : 0.25);
        if (this.alt < 70) ringDust(Math.round(10 * K) + 2, clamp(R * 0.45, 1.2, 4.5), clamp(R * 0.8, 3, 10), R * 0.9);   // 내리누르는 바람에 바닥 먼지
      }
    } else if (st === "flyin") {
      if (tick && e < 0.85 && this.obj) { const o = this.obj.position; _v.set(o.x, o.y, o.z).addScaledVector(this.back, R * 0.6); fx.dust(_v, 1, clamp(R * 0.3, 0.8, 3), 0.8, 0xaab2bc, 0.9); }
      if (!ev.hit && e >= 0.8) { ev.hit = true; snd.play("bossthud", 0.55 * vol, 0, 1.15); s.feel.addTrauma(this.k.mid ? 0.12 : 0.2); if (this.alt < 40) ringDust(Math.round(8 * K) + 2, clamp(R * 0.4, 1, 4), clamp(R * 0.8, 3, 9), R); }
    }
  }

  // 컷 카메라 (session.js debugCam): mix 0 = 조종사 시점 · 1 = 보스 앞
  cam(mix, push) {
    const still = settings.fx && settings.fx.reduceMotion, p = this.camP, d = this.camD, L = this.look, o = this.off;
    const dolly = still ? 0 : sm(push) * Math.min(this.R * 0.5, 6);
    // 등장 동작을 절반쯤 따라 본다 (내려오는 몸·솟는 몸이 화면 안에 들어오게). 날아 들어오는 보스는 올 쪽을 살짝만
    const f = still ? 0 : this.style === "flyin" ? 0.12 : this.style === "burrow" ? 0.2 : 0.42;
    return { pos: [p.x + d.x * dolly, p.y + d.y * dolly, p.z + d.z * dolly], look: [L.x + o.x * f, L.y + o.y * f, L.z + o.z * f], fov: 58 - 7 * sm(push), mix };
  }

  end() { this.pre(); this._unlisten(); }
}
