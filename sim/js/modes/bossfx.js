// 보스 연출 풀: 경고 표시(텔레그래프)와 보스 투사체 (돌파 작전 보스 두뇌가 쓴다)
//  · 경고 원 circle · 경고 선 line · 광선 beam · 충전 구 orb — 모두 서서히 나타났다 서서히 사라진다 (깜박임·번쩍임 없음)
//  · 투사체 proj: 기뢰·파편·포탄·포자 (중력·유도·수명, 땅이나 표적에 닿으면 콜백)
//  · 월드마다 한 벌만 만들어 재사용한다. 매 프레임 새 객체를 만들지 않는다
import * as THREE from "../../vendor/three.module.min.js";

const V3 = THREE.Vector3, _v = new V3(), _e = new V3(), _q = new THREE.Quaternion(), UPV = new V3(0, 1, 0);
const NC = 28, NL = 26, NB = 12, NO = 10, NP = 56;
// 땅 위 경고(원·선)는 보통 혼합 — 눈밭 같은 밝은 바닥에서도 보이게. 광선·충전 구는 가산 혼합(빛)
const mat = (add = true) => new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
// 빛 덩어리(광선·충전 구·투사체 후광)용 재질: 가운데가 밝은 심, 가장자리로 갈수록 스러지는 후광 (평평한 색 원통·공이 아니라 빛처럼 보인다)
//  core > 0 이면 가운데에 흰빛이 도는 뜨거운 심이 생긴다. color·opacity 는 보통 재질처럼 쓴다
function soft(core = 0) {
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: core > 0 ? THREE.DoubleSide : THREE.FrontSide, fog: false,
    uniforms: { color: { value: new THREE.Color(0xffffff) }, op: { value: 0 }, core: { value: core } },
    vertexShader: "varying vec3 vN; varying vec3 vV; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vV = -mv.xyz; gl_Position = projectionMatrix * mv; }",
    fragmentShader: `uniform vec3 color; uniform float op; uniform float core; varying vec3 vN; varying vec3 vV;
      void main(){ float f = abs(dot(normalize(vN), normalize(vV))); float halo = f * f;
        float c = core * smoothstep(0.72, 0.97, f);
        float a = op * (halo * (core > 0.0 ? 0.6 : 1.0) + c);
        gl_FragColor = vec4(mix(color, vec3(1.0), c * 0.7) * a, a); }`,
  });
  m.color = m.uniforms.color.value;
  Object.defineProperty(m, "opacity", { get() { return this.uniforms.op.value; }, set(v) { this.uniforms.op.value = v; } });
  return m;
}

export class BossFx {
  // 월드마다 하나 (여러 보스가 함께 쓴다)
  static get(w) { if (!w._bossFx || w._bossFx.dead) w._bossFx = new BossFx(w); return w._bossFx; }
  constructor(w) {
    this.w = w; this.sc = w.scene; this.stamp = -1;
    const disc = new THREE.CircleGeometry(1, 40); disc.rotateX(-Math.PI / 2);
    const wall = new THREE.CylinderGeometry(1, 1, 1, 40, 1, true); wall.translate(0, 0.5, 0);
    const box = new THREE.BoxGeometry(1, 1, 1); box.translate(0, 0.5, 0);
    const tube = new THREE.CylinderGeometry(1, 1, 1, 10, 1, true); tube.translate(0, 0.5, 0);
    const ball = new THREE.SphereGeometry(1, 16, 12);
    this.geos = [disc, wall, box, tube, ball];
    this.circles = []; this.lines = []; this.beams = []; this.orbs = []; this.projs = [];
    this.tl = [this.circles, this.lines, this.beams, this.orbs];   // 매 프레임 배열을 새로 만들지 않게
    for (let i = 0; i < NC; i++) {
      const g = new THREE.Group(), m1 = mat(false), m2 = mat(false), d = new THREE.Mesh(disc, m1), wl = new THREE.Mesh(wall, m2);
      d.renderOrder = 3; wl.renderOrder = 3; g.add(d, wl); g.visible = false; this.sc.add(g);
      this.circles.push({ g, mats: [m1, m2], wall: wl, on: false });
    }
    for (let i = 0; i < NL; i++) { const m = mat(false), me = new THREE.Mesh(box, m); me.visible = false; me.renderOrder = 3; this.sc.add(me); this.lines.push({ g: me, mats: [m], on: false }); }
    for (let i = 0; i < NB; i++) { const m = soft(0.8), me = new THREE.Mesh(tube, m); me.visible = false; me.renderOrder = 3; this.sc.add(me); this.beams.push({ g: me, mats: [m], on: false, dir: new V3(), from: new V3(), len: 0, w: 1 }); }
    for (let i = 0; i < NO; i++) { const m = soft(0.35), me = new THREE.Mesh(ball, m); me.visible = false; me.renderOrder = 3; this.sc.add(me); this.orbs.push({ g: me, mats: [m], on: false, follow: null, off: new V3() }); }
    // 투사체: 모양별 지오메트리 공유, 재질은 칸마다(색)
    this.pgeo = { orb: new THREE.SphereGeometry(1, 12, 9), shard: new THREE.OctahedronGeometry(1, 0), box: new THREE.BoxGeometry(1.4, 1, 1), spore: new THREE.IcosahedronGeometry(1, 0) };
    for (let i = 0; i < NP; i++) {
      const m = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, fog: false }), me = new THREE.Mesh(this.pgeo.orb, m);
      const gm = soft(), halo = new THREE.Mesh(ball, gm); halo.scale.setScalar(1.9); me.add(halo);
      me.visible = false; this.sc.add(me);
      this.projs.push({ g: me, m, gm, on: false, pos: new V3(), vel: new V3(), t: 0 });
    }
  }

  // 공통 상태: warn 동안 0 → op 로 차오르고, hold 동안 유지, 0.45초에 걸쳐 사라진다
  _arm(s, owner, color, warn, hold, op) {
    s.on = true; s.owner = owner; s.t = 0; s.warn = Math.max(0.05, warn); s.hold = hold; s.fade = 0.45; s.op = op; s.end = -1; s.hot = false;
    for (const m of s.mats) m.color.set(color);
    s.g.visible = true;
    return s;
  }
  _slot(L) { for (const s of L) if (!s.on) return s; let b = L[0]; for (const s of L) if (s.t > b.t) b = s; return b; }
  // 경고 원 (지면 원판 + 낮은 벽). r 반경, h 벽 높이
  // band: 바닥 원판 없이 테두리 띠만 (공중 고리 칼날처럼 하늘 높이에 그리는 경고)
  circle(owner, pos, r, color, warn, hold = 0, h = 5, op = 0.5, band = false) {
    const s = this._arm(this._slot(this.circles), owner, color, warn, hold, op);
    s.g.position.copy(pos); s.g.scale.set(r, 1, r); s.wall.scale.y = h; s.r = r; s.g.children[0].visible = !band;
    return s;
  }
  resizeCircle(s, r, h) { s.g.scale.set(r, 1, r); if (h !== undefined) s.wall.scale.y = h; s.r = r; }
  // 경고 선 (a → b, 폭 wd, 높이 h): 땅 위에 세운 얇은 띠
  line(owner, a, b, wd, color, warn, hold = 0, h = 3, op = 0.45) {
    const s = this._arm(this._slot(this.lines), owner, color, warn, hold, op);
    this.setLine(s, a, b, wd, h);
    return s;
  }
  setLine(s, a, b, wd, h) {
    _v.subVectors(b, a); const L = Math.hypot(_v.x, _v.z);
    s.g.position.set((a.x + b.x) / 2, Math.min(a.y, b.y), (a.z + b.z) / 2);
    s.g.rotation.set(0, Math.atan2(_v.x, _v.z), 0);
    s.g.scale.set(wd, h, Math.max(0.1, L));
  }
  // 광선 (from 에서 dir 쪽으로 len, 굵기 wd)
  beam(owner, from, dir, len, wd, color, warn, hold = 0, op = 0.6) {
    const s = this._arm(this._slot(this.beams), owner, color, warn, hold, op);
    this.setBeam(s, from, dir, len, wd);
    return s;
  }
  setBeam(s, from, dir, len, wd) {
    s.from.copy(from); s.dir.copy(dir).normalize(); s.len = len; s.w = wd;
    s.g.position.copy(from); _q.setFromUnitVectors(UPV, s.dir); s.g.quaternion.copy(_q); s.g.scale.set(wd, len, wd);
  }
  // 충전 구: obj(Object3D·액터 pos)를 따라다니며 warn 동안 커진다
  orb(owner, follow, off, size, color, warn, hold = 0, op = 0.55) {
    const s = this._arm(this._slot(this.orbs), owner, color, warn, hold, op);
    s.follow = follow; s.off.copy(off || _v.set(0, 0, 0)); s.size = size;
    this._orbPos(s);
    return s;
  }
  _orbPos(s) {
    const f = s.follow; if (!f) return;
    if (f.isObject3D) { f.updateWorldMatrix(true, false); s.g.position.copy(s.off).applyMatrix4(f.matrixWorld); }
    else s.g.position.copy(f).add(s.off);
  }
  // 바로 사라지기 시작 (0.45초 페이드)
  release(s) { if (s && s.on && s.end < 0) s.end = s.t; }
  // 이 주인의 표시를 모두 끈다 (보스가 죽었을 때)
  releaseAll(owner) {
    for (const L of this.tl) for (const s of L) if (s.on && s.owner === owner) this.release(s);
    for (const p of this.projs) if (p.on && p.owner === owner) this._kill(p);
  }

  // 투사체. o: { kind, color, size, grav, life, target(액터), turn(유도 세기), speed, hitR, onHit(p, actor), onEnd(p) }
  proj(owner, pos, vel, o) {
    const p = this._slot(this.projs);
    if (p.on) this._kill(p);
    p.on = true; p.owner = owner; p.t = 0; p.pos.copy(pos); p.vel.copy(vel); p.o = o;
    p.g.geometry = this.pgeo[o.kind || "orb"] || this.pgeo.orb;
    p.m.color.set(o.color || 0xff6a3a); p.gm.color.set(o.color || 0xff6a3a); p.gm.opacity = 0.35;
    p.g.scale.setScalar(o.size || 1); p.g.position.copy(pos); p.g.visible = true;
    return p;
  }
  _kill(p) { p.on = false; p.g.visible = false; p.o = null; }

  // 한 프레임에 한 번만 (여러 보스가 불러도)
  update(dt, time, actors) {
    if (time === this.stamp) return;
    this.stamp = time;
    for (const L of this.tl) for (const s of L) {
      if (!s.on) continue;
      s.t += dt;
      let k;
      if (s.end >= 0) k = 1 - (s.t - s.end) / s.fade;
      else if (s.t < s.warn) k = s.t / s.warn;
      else { k = 1; s.hot = true; if (s.hold >= 0 && s.t > s.warn + s.hold) s.end = s.t; }
      if (k <= 0 && s.end >= 0) { s.on = false; s.g.visible = false; s.follow = null; continue; }
      k = Math.max(0, Math.min(1, k));
      // 경고 동안은 옅게 차오르고, 발동(hot) 후에는 조금 더 진하게 — 둘 다 부드럽게 이어진다
      const o = s.op * (s.hot ? 1 : 0.35 + 0.65 * k) * (s.end >= 0 ? k : Math.min(1, k * 1.2));
      for (let i = 0; i < s.mats.length; i++) s.mats[i].opacity = o * (i === 0 && s.wall ? 0.55 : 1);
      if (s.size !== undefined && L === this.orbs) { this._orbPos(s); s.g.scale.setScalar(s.size * (0.25 + 0.75 * (s.end >= 0 ? 1 : Math.min(1, s.t / s.warn)))); }
    }
    const w = this.w;
    for (const p of this.projs) {
      if (!p.on) continue;
      const o = p.o; p.t += dt;
      if (o.target && o.target.alive && o.turn && p.t > (o.arm || 0)) {   // 유도: 속도 방향을 표적 쪽으로 천천히 돌린다
        _v.subVectors(o.target.pos, p.pos); const d = _v.length();
        if (d < (o.seek || 1e9)) { _v.multiplyScalar((o.speed || 12) / Math.max(1, d)); p.vel.lerp(_v, Math.min(1, dt * o.turn)); }
      }
      if (o.drag) p.vel.multiplyScalar(Math.max(0, 1 - o.drag * dt));
      p.vel.y -= (o.grav || 0) * dt;
      p.pos.addScaledVector(p.vel, dt);
      p.g.position.copy(p.pos);
      if (o.spin) { p.g.rotation.x += dt * o.spin; p.g.rotation.y += dt * o.spin * 0.7; }
      if (o.arm) p.gm.opacity = p.t < o.arm ? 0.15 + 0.25 * (p.t / o.arm) : 0.45;   // 무장되면 테두리가 짙어진다 (서서히)
      let end = p.t > (o.life || 6);
      const gy = w.h(p.pos.x, p.pos.z);
      if (!end && o.ground !== false && p.pos.y < gy + 0.3) end = true;
      if (!end && o.hitR && actors) {
        for (const a of actors) {
          if (!a.alive || a.team !== 0 || a.static || a.targetable === false) continue;
          if (a.pos.distanceToSquared(p.pos) < (o.hitR + (a.radius || 1)) ** 2) { if (o.onHit) o.onHit(p.pos, a); end = true; break; }
        }
      }
      if (end) { const cb = o.onEnd; _e.copy(p.pos); this._kill(p); if (cb) cb(_e); }   // 콜백은 위치 사본을 받는다 (칸이 곧 재사용될 수 있다)
    }
  }
  dispose() {
    this.dead = true;
    for (const L of [this.circles, this.lines, this.beams, this.orbs, this.projs]) for (const s of L) { this.sc.remove(s.g); if (s.mats) for (const m of s.mats) m.dispose(); if (s.m) { s.m.dispose(); s.gm.dispose(); } }
    for (const g of this.geos) g.dispose();
    for (const k in this.pgeo) this.pgeo[k].dispose();
  }
}
