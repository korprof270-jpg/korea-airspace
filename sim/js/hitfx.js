// 내 공격이 맞은 자리의 연출 (combat.js damage() 가 부른다)
//  · 불꽃 크기는 거리에 맞춰 키운다 — 멀리 있는 적도 맞은 게 보이게 (예전에는 크기가 고정이라 50m 밖에서는 점이었다)
//  · 재질별: 장갑 = 녹은 쇳물 불똥 + 파편 + 옅은 연기 · 실드 = 푸른 물결 고리 · 막힘(방패·장갑판) = 흰 도탄
//  · 체력이 2/3 · 1/3 을 지날 때 장갑판이 떨어져 나간다
//  · 번쩍임은 쓰지 않는다 (깜박임에 민감한 사용자): 달궈진 자국은 서서히 켜지고 식으며, 연사하면 겹쳐서 이어진다. 적 몸을 덮지 않게 불똥은 바깥으로 튄다
import * as THREE from "../vendor/three.module.min.js";
import { clamp } from "./config.js";

const _d = new THREE.Vector3(), _at = new THREE.Vector3(), _u = new THREE.Vector3(), _w = new THREE.Vector3(), _v = new THREE.Vector3(), _c = new THREE.Color();
const R = Math.random;

export class HitFx {
  constructor(combat) { this.c = combat; this.fx = combat.fx; this.soundT = -1; }

  // 화면에서 보이는 거리: 시야각이 넓으면 그만큼 작게 보이므로 더 멀다고 친다 (60° 기준)
  _far(p) { const cam = this.c.s.camera; return p.distanceTo(cam.position) * Math.tan(cam.fov * Math.PI / 360) / 0.577; }

  // 맞은 자리(_at)와 탄이 온 방향(_d), 화면 배율을 구한다
  _aim(a, point) {
    const me = this.c.player, from = me ? me.pos : this.c.s.camera.position;
    _d.copy(point || a.pos).sub(from); const l = _d.length(); if (l > 1e-3) _d.multiplyScalar(1 / l); else _d.set(0, 0, -1);
    if (point) _at.copy(point); else _at.copy(a.pos).addScaledVector(_d, -(a.radius || 1) * 0.8);
    _at.addScaledVector(_d, -0.15);
    this.k = clamp(this._far(_at) / 20, 1, (a.radius || 1) > 6 ? 9 : 5);
    _u.set(_d.y, _d.z, _d.x).cross(_d).normalize(); _w.crossVectors(_d, _u);
  }

  // 불똥 줄기: back = 탄이 온 쪽으로 되튀는 정도 (1 뒤로 · -1 뚫고 앞으로), side = 옆으로 벌어지는 정도
  _streaks(n, col, speed, back, side, life, w, vel) {
    _c.set(col); n = Math.max(2, Math.round(n * Math.max(0.5, this.fx.density)));
    const sk = Math.pow(this.k, 0.8);
    for (let i = 0; i < n; i++) {
      const t = R() * 6.283, s = side * (0.45 + R() * 0.55), v = speed * 1.35 * sk * (0.4 + R() * 0.7);   // 크게 하되 바깥으로 멀리 — 적 몸은 가리지 않는다
      _v.copy(_d).multiplyScalar(-back * (0.4 + R() * 0.6)).addScaledVector(_u, Math.cos(t) * s).addScaledVector(_w, Math.sin(t) * s).multiplyScalar(v);
      if (vel) _v.add(vel);
      this.fx.streak.spawn(_at.x, _at.y, _at.z, _v.x, _v.y, _v.z, _c.r, _c.g, _c.b, life * (0.6 + R() * 0.7), w * 4 * this.k * (0.7 + R() * 0.6), 11, 0.075);
    }
  }

  // 명중. kind: hp | armor | shield
  hit(a, amount, point, kind) {
    const now = this.c.s.time, fx = this.fx;
    if (now - (a._hfxT ?? -1) < (this.c._sk > 0 ? 0.16 : 0.045) && (amount < 14 || this.c._sk > 0)) return;   // 스킬 연사는 더 드물게   // 지속 피해·산탄이 한꺼번에 들어와도 입자가 넘치지 않게
    a._hfxT = now;
    this._aim(a, point);
    const k = this.k, big = clamp(amount / 30, 0, 1), vel = a.vel && !a.static ? a.vel : null, vx = vel ? vel.x : 0, vy = vel ? vel.y : 0, vz = vel ? vel.z : 0;
    if (kind === "shield") {
      this._streaks(15 + big * 8, 0x7fd8ff, 9, 0.35, 1.2, 0.36, 0.022, vel);
      if (now - (a._hfxR ?? -1) > 0.22) { a._hfxR = now; fx.ring(_at, 0x86dcff, Math.max(1.8 * k, (a.radius || 1) * 1.6), 0.5); }
    } else if (kind === "armor") {
      this._streaks(15 + big * 7, 0xe6eef6, 14, 0.6, 1, 0.32, 0.02, vel);
    } else {
      this._streaks(16 + big * 14, 0xffb45a, 11, 0.6, 1.15, 0.52, 0.024, vel);
      this._streaks(7 + big * 6, 0xffe2b0, 15, 0.35, 1.3, 0.36, 0.017, vel);
      // 달궈진 자국: 적을 따라가며 천천히 식는다 (주황 → 검붉은색)
      fx.glow.spawn(_at.x, _at.y, _at.z, vx, vy, vz, 1, 0.5, 0.16, 0.5 + big * 0.25, (0.4 + big * 0.36) * k, 0, 0.3, 0.1, 0.9, 0.8);
      if (now - (a._hfxS ?? -1) > 0.13) {
        a._hfxS = now;
        const t = 0.2 + R() * 0.08;
        fx.vol.spawnVol(_at.x, _at.y, _at.z, vx * 0.6 - _d.x * 1.5, vy * 0.6 + 0.8, vz * 0.6 - _d.z * 1.5, t, t, t * 1.04, 0.65 + big * 0.45, (0.3 + big * 0.32) * k, -0.5, 1.8, 0.3, 4, 0.08, 0.26);
        if (big > 0.2 || R() < 0.5) fx.debrisBurst(_at, a.color || 0x6a727e, 3 + Math.round(big * 3), 8 * Math.sqrt(k), 0.1 * k);
      }
    }
    this._push(a, amount);
    if (now - this.soundT > 0.06) {
      this.soundT = now;
      const vol = 0.62 * (0.5 + big * 0.5) * clamp(1.25 - k * 0.14, 0.55, 1);
      this.c.feel.cue(kind === "shield" ? "hitshd" : kind === "armor" ? "hitric" : "hitmet", vol, this.c.panAt ? this.c.panAt(_at) : 0, 0.92 + R() * 0.16);
    }
    if (kind !== "shield") this._stage(a);
  }

  // 맞은 쪽으로 밀린다: 작은 기체는 확실히, 큰 기체는 조금
  _push(a, amount) {
    if (a.kind !== "bot" || a.static || a.remote || !a.vel || !a.ai) return;
    const heavy = a.botKind === "boss" || a.botKind === "gunship" || a.bossBar ? 6 : 1;
    a.vel.addScaledVector(_d, Math.min(5, 0.8 + 26 * amount / Math.max(20, a.maxHp)) / heavy);
  }

  // 장갑 파손: 체력 2/3 · 1/3 을 지날 때 한 번씩
  _stage(a) {
    const f = a.hp / Math.max(1, a.maxHp), st = f <= 0 ? 3 : f < 0.34 ? 2 : f < 0.67 ? 1 : 0;
    if (st < (a._hfxG | 0)) a._hfxG = st;   // 되살아났거나 회복한 적
    if (st === (a._hfxG | 0) || st === 3) return;
    a._hfxG = st;
    const fx = this.fx, r = Math.max(0.6, Math.min(6, a.radius || 1)), k = Math.min(this.k, 3);
    this._streaks(26, 0xffa648, 17, 0.5, 1.2, 0.7, 0.032, null);
    fx.ring(_at, 0xffc88a, r * 2 + 1.6 * this.k, 0.55);
    fx.debrisBurst(_at, a.color || 0x6a727e, 8 + st * 3, 10 + r * 1.8, 0.17 * k + r * 0.09);
    fx.wreckBurst(_at, a.color || 0x6a727e, 2 + st, 7 + r, 0.22 * k + r * 0.15, a.static ? null : a.vel);
    for (let i = 0; i < 2 + st; i++) fx.flame(_at, 0.42 * k + r * 0.26, 0.65, r * 0.5);
    this.c.feel.emit("armorbreak", st, a);
  }

  // 내 미사일이 맞음: 파편과 불똥이 진행 방향으로 뿜고, 땅 가까이면 흙이 솟는다
  missile(pos, dir, direct) {
    const fx = this.fx;
    _at.copy(pos); _d.copy(dir); _u.set(_d.y, _d.z, _d.x).cross(_d).normalize(); _w.crossVectors(_d, _u);
    const dist = pos.distanceTo(this.c.s.camera.position);
    this.k = clamp(this._far(pos) / 30, 1, 3.5);
    this._streaks(direct ? 34 : 18, 0xffc070, 26, -0.8, 1, 0.75, 0.03, null);
    fx.ring(pos, 0xffd9b0, 14 * Math.sqrt(this.k), 0.75);
    if (direct) {
      fx.debrisBurst(pos, direct.color || 0x4a505a, 13, 18, 0.3 * Math.sqrt(this.k));
      fx.later.push({ t: 0.16, f: ((p) => () => { for (let i = 0; i < 4; i++) fx.flame(p, 1.6, 1.0, 2.4); fx.burst(p, 0xffb060, 14, 14, 0.5, 0.2, 10); })(pos.clone()) });
      this.c.feel.emit("mhit", clamp(1.15 - dist / 220, 0.35, 1), direct);
    }
  }

  // 격추: 마지막 한 발이 날아간 쪽으로 파편이 쏟아진다
  kill(a, big) {
    this._aim(a, a.pos);
    this._streaks(40 + big * 14, 0xffb860, 27 + big * 5, -0.8, 1, 1.0, 0.03, null);
    this._streaks(14, 0xffe4b8, 30, -0.3, 1.2, 0.6, 0.02, null);
  }
}
