// 보스 부위 파괴 · 공격 중 약점 · 형태 변화 움직임 (3차 보스 원형 — bossbodies.js 의 M.parts · M.actWeak · def.form)
//  · 부위: 보스 몸에 붙은 맞는 구(prop 액터, 약점과 같은 방식 — 체력은 여기서 따로 센다). 맞힌 피해의 40% 는 보스에게도 들어간다
//    부위 체력이 다하면 그 묶음이 떨어져 나가고(파편 + 작은 폭발 + 그 자리에서 연기가 계속 오른다) 부위에 묶인 패턴을 더는 쓰지 못한다
//    (그 패턴을 쓰는 중이었다면 바로 끊기고, 보스가 잠깐 휘청인다). 화면 번쩍임·깜박임 없음, 글자 알림 없음
//  · 공격 중 약점: 그 패턴을 쓰는 동안에만 열리는 빛나는 구 (예: 레일포 충전 중 축전기) — 서서히 커졌다 줄어든다
//  · 마디(열차·지네)마다 몸 충돌 상자를 붙인다 (탄이 마디에 맞으면 보스 피해)
//  · 형태 변화(def.form[단계]): spd 걷는 빠르기 · orbit 비행 궤도 빠르기 · float 둥실 떠다니기 · drop 그 부위를 스스로 떼어 던진다
import * as THREE from "../../vendor/three.module.min.js";

const V3 = THREE.Vector3, _v = new V3(), _w = new V3();
const WEAK_HP = 1e6, WEAK_K = 2.2, PASS = 0.4;

export class BossParts {
  constructor(T) {
    this.T = T; this.c = T.c; this.a = T.a; this.M = T.M; this.w = T.w;
    this.list = []; this.dis = new Set(); this.smk = []; this.aw = []; this.riders = []; this.broke = 0;
    const a = this.a, c = this.c, base = a.maxHp || 1000;
    for (const p of this.M.parts) {
      const act = c.addProp(new THREE.Object3D(), { name: `${a.name} ${p.name}`, team: 1, radius: p.r + 0.4, hp: WEAK_HP, maxHp: WEAK_HP, static: true, weakOf: a, bossPart: a, part: true });
      this.list.push({ p, act, hp: base * p.hp, max: base * p.hp, alive: true });
    }
    for (const q of this.M.actWeak) {   // wp: weakPt 가 돌려준 구(mesh) — 반지름은 M.weak 목록에서
      const o = q.wp.obj || q.wp, e = this.M.weak.find((x) => x.obj === o);
      this.aw.push({ wp: { obj: o, r: q.wp.r || (e ? e.r : 1) }, acts: q.acts, act: null, k: 0 });
    }
    // 마디 충돌 상자
    const S = this.M.segs, B = this.M.segBox;
    if (S && B && a.unit) for (const g of S.list) { const cols = this.w.rider(g, [B], "enemy"); for (const col of cols) col.owner = a; this.riders.push(g); }
    this._pos();
  }
  has(k) { return !this.dis.has(k); }
  _pos() {
    for (const L of this.list) if (L.alive) { const o = L.p.obj; o.updateWorldMatrix(true, false); L.act.pos.copy(L.p.off).applyMatrix4(o.matrixWorld); }
  }
  tick(dt) {
    const c = this.c, a = this.a;
    if (!a.alive) return;
    this._pos();
    for (const L of this.list) {
      if (!L.alive || !L.act.alive) continue;   // 판 정리로 지워진 부위는 건너뛴다
      const lost = WEAK_HP - L.act.hp;
      if (lost <= 0) continue;
      L.act.hp = WEAK_HP; L.hp -= lost;
      const me = this.T.m.me, amt = lost * PASS;
      if (amt > 0) c.damage(a, amt, a.hp <= amt && me && me.alive ? me : null, L.act.pos);
      if (L.hp <= 0) this.breakPart(L);
    }
    // 떨어져 나간 자리: 연기 (느리게, 부위마다 초당 2~3번)
    for (const s of this.smk) if (Math.random() < dt * 2.6) { s.obj.getWorldPosition(_v); c.fx.smoke(_v, s.r, 2.4, 0.12, s.r * 0.8); if (Math.random() < 0.08) c.fx.burst(_v, 0xffc070, 3, 4, 0.4, 0.12, 8); }
    // 공격 중 약점
    const act = this.T.b.act, k0 = act ? act.k : null, me = this.T.m.me;
    for (const q of this.aw) {
      const on = ((!!k0 && q.acts.includes(k0)) || this.T.b.empT > 0) && a.alive;   // EMP(맵 기믹) 동안은 모두 열린다
      q.k = Math.max(0, Math.min(1, q.k + dt * (on ? 1.6 : -2.2)));
      const o = q.wp.obj; o.visible = q.k > 0.02; if (o.visible) o.scale.setScalar(0.05 + 0.95 * q.k);
      if (on && !q.act) q.act = c.addProp(new THREE.Object3D(), { name: `${a.name} 약점`, team: 1, radius: q.wp.r * 1.6 + 0.6, hp: WEAK_HP, maxHp: WEAK_HP, static: true, weakOf: a });
      if (q.act) {
        o.getWorldPosition(q.act.pos);
        const lost = WEAK_HP - q.act.hp;
        if (lost > 0) { q.act.hp = WEAK_HP; const amt = lost * WEAK_K, ar = a.armor; a.armor = 1; c.damage(a, amt, a.hp <= amt && me && me.alive ? me : null, q.act.pos); a.armor = ar; c.fx.spark(q.act.pos, 0xffe066, 8); }
        if (!on && q.k < 0.3) { c.removeActor(q.act); q.act = null; }
      }
    }
  }
  // 부위 떨어져 나감
  breakPart(L, toss = 1) {
    if (!L.alive) return;
    L.alive = false; this.broke++;
    const c = this.c, a = this.a, T = this.T, M = this.M, o = L.p.obj, b = T.b;
    c.removeActor(L.act);
    o.updateWorldMatrix(true, false); _v.copy(L.p.off).applyMatrix4(o.matrixWorld);
    // 연기 자리: 떨어진 묶음이 있던 곳 (부모에 붙인 빈 물체)
    if (o.parent) { const an = new THREE.Object3D(); an.position.copy(o.position); o.parent.add(an); this.smk.push({ obj: an, r: Math.max(0.8, L.p.r * 0.7) }); }
    // 묶음을 떼어 던진다 (움직임·펼침 목록에서 빼고)
    T.unf = T.unf.filter((x) => !inside(x.f.obj, o));
    M.spin = M.spin.filter((x) => !inside(x.obj, o));
    M.spinZ = M.spinZ.filter((x) => !inside(x.obj, o));
    for (const r of this.w.riders || []) if (r.src === o) { r.src = dummy(); r.c.off = true; }
    _w.copy(_v).sub(a.pos).setY(0); if (_w.lengthSq() < 0.01) _w.set(Math.random() - 0.5, 0, Math.random() - 0.5); _w.normalize().multiplyScalar(6 * toss).setY(7 + 3 * toss);
    if (c.units && c.units.chunk) c.units.chunk(o, _w, 2.4); else o.visible = false;
    c.fx.explosion(_v, 0.9 + Math.min(1.2, L.p.r * 0.25));
    for (let i = 0; i < 3; i++) c.fx.smoke(_v, Math.max(1, L.p.r), 2.2, 0.1, Math.max(1, L.p.r));
    c.fx.burst(_v, 0xffb060, 14, 9, 0.6, 0.3, 6);
    if (c.snd && c.snd.playAt) c.snd.playAt("explode", _v, T.m.s.camera, 0.7);
    if (L.p.key === "rotor" && M.jets) M.jets.scale.setScalar(1);   // 회전익을 잃은 헬기: 비상 분사로 난다
    // 묶인 패턴: 같은 패턴을 맡은 다른 부위가 모두 부서졌을 때만 못 쓴다
    for (const k of L.p.skills) if (!this.list.some((x) => x.alive && x.p.skills.includes(k))) this.dis.add(k);
    if (b.act && this.dis.has(b.act.k)) b._endAct();
    if (b.act2 && this.dis.has(b.act2.k)) b._endAct2();
    b.patT = Math.max(b.patT, 1.6);   // 잠깐 휘청인다
    if (T.chg !== undefined) T.chg = 0;
  }
  // 형태 변화: 단계별 움직임 바꾸기
  phase(ph) {
    const f = (this.T.def.form || {})[ph]; if (!f) return;
    const T = this.T;
    if (f.spd) T.spdK = f.spd;
    if (f.orbit) T.orbK = f.orbit;
    if (f.float) T.float = true;
    if (f.drop) { const L = this.list.find((x) => x.p.key === f.drop && x.alive); if (L) this.breakPart(L, 1.4); }
  }
  cleanup() {
    for (const L of this.list) if (L.alive && L.act.alive) this.c.removeActor(L.act);
    for (const q of this.aw) if (q.act && q.act.alive) { this.c.removeActor(q.act); q.act = null; }
    this.smk = [];
    if (this.riders.length) { const set = new Set(this.riders); for (const r of this.w.riders || []) if (set.has(r.src)) { r.src = dummy(); r.c.off = true; } this.riders = []; }
  }
}
function inside(x, root) { while (x) { if (x === root) return true; x = x.parent; } return false; }
let DUM = null;
const dummy = () => { if (!DUM) { DUM = new THREE.Object3D(); DUM.visible = false; } return DUM; };
