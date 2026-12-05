// 피격 체감 (플레이어 전용): 맞으면 기체가 맞은 반대쪽으로 밀리고 휘청이며, 맞은 것(레이저·미사일/폭발·충돌·실드·장갑)마다
// 다른 소리와 진동이 난다. 체력이 줄면 기체에서 불꽃이 튀고 연기가 끌리며 프로펠러 소리가 떨리고, 30% 아래에서는 화면 가장자리가
// 은은하게 붉어지고(feel.js) 느린 심장 박동이 들린다.
// combat.damage() 가 onHit() 을, combat.update() 가 update() 를 부른다. 봇에는 영향이 없다.
// 설정: settings.fx.hitShake(피격 흔들림 0~1 — 밀림·휘청임·피격 화면 흔들림) · settings.fx.dmgFx(손상 표시 — 불꽃·연기·붉은 테두리)
import * as THREE from "../vendor/three.module.min.js";
import { settings, clamp } from "./config.js";

const DEG = Math.PI / 180;
const _v = new THREE.Vector3(), _d = new THREE.Vector3(), _ax = new THREE.Vector3(), _src = new THREE.Vector3();
const _q = new THREE.Quaternion(), _qi = new THREE.Quaternion();
const Y = new THREE.Vector3(0, 1, 0);

// 종류별 세기: push 밀림 · wob 휘청임 · shake 화면 흔들림 · hurt 기본 피격음 음량
const KIND = {
  laser:   { push: 0.5, wob: 0.6, shake: 0.6, hurt: 0.55 },
  missile: { push: 1.4, wob: 1.3, shake: 1.2, hurt: 1 },
  blast:   { push: 1.2, wob: 1.1, shake: 1.1, hurt: 0.9 },    // 출처를 모르는 큰 피해(보스 패턴·광역 폭발)
  crash:   { push: 0.35, wob: 0.9, shake: 0.8, hurt: 0 },     // 충돌: 튕김은 물리가 이미 처리 — 작은 덜컹만 덧댄다
};
// 진동 패턴: [강, 약, ms, 다음까지 쉼 ms] …
const PAT = {
  laser:   [[0.22, 0.55, 45, 0]],
  missile: [[1, 0.8, 140, 50], [0.45, 0.65, 230, 0]],          // 쿵 — 파편이 드르륵
  blast:   [[0.9, 0.7, 130, 50], [0.4, 0.6, 200, 0]],
  crash:   [[0.75, 1, 90, 30], [0.35, 0.75, 170, 0]],          // 쾅 — 긁힘
  shield:  [[0, 0.38, 90, 0]],
  armor:   [[0.2, 0.75, 40, 0]],
};
// 장갑을 두른 기체: 끝에 짧은 금속성 떨림을 붙인 패턴 (휴대폰은 진동을 한 번에 보내야 해서 미리 이어 둔다)
const PAT_ARM = {};
for (const k of ["laser", "missile", "blast", "crash"]) PAT_ARM[k] = PAT[k].map((st, i, L) => (i === L.length - 1 ? [st[0], st[1], st[2], 30] : st)).concat(PAT.armor);
// 기체의 손상 지점 (기체 좌표, scale 1 기준: 팔 끝 넷 + 몸통 뒤)
const SPOTS = [[0.15, 0.02, -0.15], [-0.15, 0.02, -0.15], [0.15, 0.02, 0.15], [-0.15, 0.02, 0.15], [0, -0.03, 0.12]];

export class HitFeel {
  constructor(combat) {
    this.c = combat; this.s = combat.s;
    this.wob = [];                                  // 휘청임 슬롯 { ax(기체 좌표 축), A(rad), t, prev }
    for (let i = 0; i < 3; i++) this.wob.push({ ax: new THREE.Vector3(1, 0, 0), A: 0, t: 9, prev: 0 });
    this.sparkT = 1; this.smokeT = 0; this.beatT = 0;
    this.lowK = 0;                                  // 심장 박동 세기 0..1 (점검용)
    this.dmgK = 0;                                  // 손상 정도 0(50% 이상)..1(빈사) — 연기·불꽃·프로펠러 떨림
    this.last = { kind: "", dv: 0, wob: 0, shake: 0, sound: "", pat: "" };   // 마지막 피격 결과 (점검용)
    this.n = { spark: 0, smoke: 0, beat: 0 };       // 누적 횟수 (점검용)
  }

  _S() { return clamp(settings.fx ? settings.fx.hitShake ?? 0.7 : 0.7, 0, 1); }
  _dmgOn() { return !settings.fx || settings.fx.dmgFx !== false; }

  // 피해 종류 추정: 호출한 곳을 고치지 않고 지금 날아다니는 탄·미사일로 알아낸다
  _kind(attacker, point, amount) {
    const c = this.c, p = c.player;
    if (!attacker && point && point === p.pos) return "crash";                              // combatmode.onImpact
    if (point) for (const m of c.missiles) if (m.pos === point) return "missile";            // 직격 · 폭풍
    if (attacker && point) for (const s of c.shots) if (s.owner === attacker) return "laser";
    if (amount >= 18 || (attacker && (attacker.botKind === "boss" || attacker.raidBoss || attacker.unit))) return "blast";
    return "laser";
  }

  // 플레이어가 맞음. shieldAmt > 0 이면 실드가 흡수한 양, hpAmt 는 체력에서 깎인 양 (둘 다 한 번의 damage 호출 안에서)
  onHit(attacker, point, shieldAmt, hpAmt) {
    const c = this.c, s = this.s, p = c.player, pl = s.player, b = pl.body, cam = s.camera, snd = c.snd;
    if (!p || !p.alive && hpAmt <= 0) return;
    const kind = this._kind(attacker, point, shieldAmt + hpAmt), K = KIND[kind];
    // 출처: 폭발은 터진 자리, 그 밖에는 쏜 기체 (없으면 맞은 지점)
    const pt = point && point !== p.pos && point.distanceToSquared(p.pos) > 0.01 ? point : null;
    const src = (kind === "missile" || kind === "blast") && pt ? pt : attacker && attacker !== p ? attacker.pos : pt;
    // 밀려나는 방향: 출처 → 기체. 충돌이면 부딪힌 면의 법선
    if (kind === "crash") _d.copy(b.impactN);
    else if (src) { _d.copy(b.pos).sub(src); if (_d.lengthSq() < 1e-4) _d.set(Math.random() - 0.5, 0.2, Math.random() - 0.5); }
    else _d.set(Math.random() - 0.5, 0.15, Math.random() - 0.5);
    _d.normalize();
    _src.copy(b.pos).addScaledVector(_d, -6);         // 소리를 낼 위치 (맞은 쪽)
    const mh = p.maxHp || 150, total = shieldAmt + hpAmt;
    const a = clamp(total / (mh * 0.25), 0, 1);       // 피해 세기 0..1 (최대 체력의 25% 이상이면 최대)
    const absorb = hpAmt <= 0 ? 0.4 : 1;              // 실드가 다 막았으면 약하게
    const S = this._S(), pitch = () => 0.92 + Math.random() * 0.16;
    const L = this.last;
    L.kind = hpAmt > 0 ? kind : "shield"; L.dv = 0; L.wob = 0; L.shake = 0; L.sound = ""; L.pat = "";

    // 1) 밀림 · 휘청임 · 화면 흔들림 (조종 불능이 아닐 때만, 설정 0% 면 없음)
    if (S > 0 && !b.disabled && !pl.frozen) {
      const dv = Math.min(4, (0.4 + 3.2 * a) * K.push) * absorb * S;
      _v.copy(_d); _v.y *= 0.5;                       // 위아래로는 덜 밀린다 (지면에 처박히지 않게)
      b.vel.addScaledVector(_v, dv);
      L.dv = dv;
      // 휘청임: 맞은 반대쪽으로 기체 윗면이 기울었다가 비행 컨트롤러가 되돌린다 (감쇠 진동, 합이 0 이라 자세가 틀어진 채 남지 않는다)
      const A = Math.min(14, (2 + 10 * a) * K.wob) * absorb * S * DEG;
      _qi.copy(b.quat).invert();
      _v.copy(_d).negate().applyQuaternion(_qi);       // 기체 좌표: 기체 → 출처
      _ax.crossVectors(_v, Y);
      if (_ax.lengthSq() < 0.02) _ax.set(Math.random() - 0.5, 0, Math.random() - 0.5);   // 위·아래에서 맞음: 아무 수평축
      _ax.normalize();
      _ax.y += (Math.random() - 0.5) * 0.5; _ax.normalize();   // 요(yaw)도 살짝
      let w = this.wob[0];
      for (const o of this.wob) if (o.t > w.t) w = o;  // 가장 오래된 슬롯
      w.ax.copy(_ax); w.A = A; w.t = 0; w.prev = 0;
      L.wob = A / DEG;
      // 화면 흔들림: 피해에 비례, 0.15~0.4초 동안 매끄럽게 잦아든다
      const amp = Math.min(2.5, (0.4 + 1.8 * a) * K.shake) * absorb * S;
      if (s.feel.hitShake) s.feel.hitShake(amp, 0.15 + 0.25 * a);
      L.shake = amp;
    }

    // 2) 소리: 종류마다 다른 소리 + 맞은 쪽으로 패닝 (내 기체 소리라 거리 감쇠 없음)
    const at = (name, vol) => { snd.playAt(name, _src, cam, vol, pitch(), 0); L.sound += (L.sound ? "+" : "") + name; };
    if (shieldAmt > 0) {
      at("shield", clamp(shieldAmt / 15, 0.4, 1));
      at("hitglass", clamp(0.45 + shieldAmt / 40, 0.45, 1));
    }
    if (hpAmt > 0) {
      const v = clamp(hpAmt / 20, 0.3, 1);
      if (K.hurt > 0) at("hurt", v * K.hurt);
      if (kind === "laser") at("hitlaser", 0.6 + 0.4 * v);
      else if (kind === "missile" || kind === "blast") at("hitboom", 0.65 + 0.35 * v);
      else if (kind === "crash") at("hitcrash", clamp(0.45 + hpAmt / 40, 0.45, 1));
      const armored = (c.L && c.L.guard < -0.05) || (p.armor && p.armor < 0.95);
      if (armored) at("hitping", 0.5 + 0.3 * v);
    }

    // 3) 진동: 종류별 패턴 (설정 '진동' 이 꺼져 있으면 input 이 무시)
    const inp = s.game.input;
    if (inp && inp.rumblePattern) {
      const armored = hpAmt > 0 && ((c.L && c.L.guard < -0.05) || (p.armor && p.armor < 0.95));
      const pk = hpAmt > 0 ? kind : "shield", pat = armored ? PAT_ARM[pk] : PAT[pk];
      const k = hpAmt > 0 ? 0.45 + 0.55 * a : clamp(0.6 + shieldAmt / 40, 0.6, 1);
      const ms = inp.rumblePattern(pat, k);
      if (ms > 0) { L.pat = pk + (armored ? "+armor" : ""); if (s.feel) s.feel.patHold = ms / 1000; }
    }
  }

  // 매 프레임 (combat.update)
  update(dt) {
    const c = this.c, s = this.s, p = c.player, pl = s.player, b = pl.body;
    if (!p) return;
    const alive = p.alive && !pl.broken, hpK = clamp(p.hp / p.maxHp, 0, 1);
    if (alive && !this._alive) this.reset();          // 리스폰
    this._alive = alive;

    // 휘청임 적용: 감쇠 진동 θ(t) = A·e^(-t/0.16)·sin(2π·4.5·t) 의 이번 프레임 변화만큼 자세를 돌린다
    for (const w of this.wob) {
      if (w.t > 1) continue;
      w.t += dt;
      const th = w.t > 1 ? 0 : w.A * Math.exp(-w.t / 0.16) * Math.sin(w.t * 28.3);
      const d = th - w.prev; w.prev = th;
      if (alive && !b.disabled && Math.abs(d) > 1e-6) { _q.setFromAxisAngle(w.ax, d); b.quat.multiply(_q).normalize(); }
    }

    // 빈사 심장 박동: 체력 30% 아래, 1.5초(30%)→1.2초(빈사) 간격의 낮은 쿵-쿵. 회복·격추되면 멈춘다
    const low = alive && !c.frozen && !s.result ? clamp((0.3 - hpK) / 0.25, 0, 1) : 0;
    this.lowK = low;
    c.snd.lowHp(low);
    if (low > 0) {
      if ((this.beatT -= dt) <= 0) {
        this.beatT = 1.5 - 0.3 * low; this.n.beat++;
        if (s.feel) s.feel.rumble(0.1 + 0.15 * low, 0, 60);   // 박동에 맞춘 아주 약한 진동
      }
    } else this.beatT = 0.1;

    // 손상 표현: 50% 아래 옅은 연기, 25% 아래 짙은 연기 + 잦은 불꽃. 1인칭에서는 조종석 효과가 대신한다
    this.dmgK = alive ? clamp((0.5 - hpK) / 0.4, 0, 1) : 0;
    if (c.snd.motorDamage) c.snd.motorDamage(this.dmgK);
    if (!alive || hpK >= 0.5 || !this._dmgOn() || pl.camMode === "fpv" || c.frozen) { this.sparkT = Math.max(this.sparkT, 0.3); return; }
    const fx = s.fx, sc = pl.cls.scale || 1, heavy = hpK < 0.25;
    if ((this.smokeT -= dt) <= 0) {
      this.smokeT = heavy ? 0.06 : 0.13;
      _v.set(0, -0.05, 0.12).multiplyScalar(sc).applyQuaternion(b.quat).add(b.pos);   // 몸통 뒤 아래
      const tn = (heavy ? 0.1 : 0.3) * (0.8 + Math.random() * 0.4), sz = (heavy ? 0.16 : 0.1) * sc;
      // 가는 연기 줄기: 기체 속도를 이어받아 천천히 뒤처지며 살짝 가라앉는다 (1.5m 뒤 추적 카메라 앞을 가리지 않게, 가까운 입자는 fx.trail 이 옅게)
      fx.trail(_v.x, _v.y, _v.z, b.vel.x * 0.85 + (Math.random() - 0.5) * 0.3, Math.min(0, b.vel.y * 0.85) - 0.45 - Math.random() * 0.3, b.vel.z * 0.85 + (Math.random() - 0.5) * 0.3,
        tn, (heavy ? 1.0 : 0.7) * (0.8 + Math.random() * 0.4), sz * (0.8 + Math.random() * 0.4));
      if (heavy && fx.flame && Math.random() < 0.3) fx.flame(_v, 0.11 * sc, 0.32, 0.03 * sc);   // 빈사: 연기 밑동에 작은 불길이 샌다
      this.n.smoke++;
    }
    if ((this.sparkT -= dt) <= 0) {
      this.sparkT = heavy ? 0.35 + Math.random() * 0.55 : 1 + Math.random();
      const sp = SPOTS[(Math.random() * SPOTS.length) | 0];
      _v.set(sp[0], sp[1], sp[2]).multiplyScalar(sc).applyQuaternion(b.quat).add(b.pos);
      _d.set(sp[0], 0.12, sp[2]).applyQuaternion(b.quat).normalize();             // 바깥·위로 튄다
      fx.cone(_v, _d, Math.random() < 0.3 ? 0xffffff : 0xffb24a, heavy ? 7 : 4, 3.5, 0.9, 0.32, 0.07 * sc, 9);
      this.n.spark++;
    }
  }

  // 리스폰·정리: 진행 중인 휘청임을 지운다 (연기·불꽃·박동은 체력에서 바로 계산되므로 저절로 멈춘다)
  reset() { for (const w of this.wob) { w.t = 9; w.prev = 0; w.A = 0; } this.lowK = 0; this.dmgK = 0; }
}
