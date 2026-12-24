// 부위별 피해 — 맞은 자리에 따라 피해가 다르다. 화면에는 부위 표시를 두지 않는다
//  · 뒤(엔진·동력) ×1.5 · 위(머리·포탑·함교) ×1.35 · 다리·궤도 ×0.85 · 전차 정면 장갑 ×0.8 · 나머지 ×1
//  · 보스·중간 보스(BossZones): 한 부위에 피해가 쌓이면 그 부위가 부서진다(한 번씩). 부서진 자리는 찢긴 채 연기가 나고, 움직임과 공격이 달라진다
//      다리·궤도 → 절룩이며 느려지고 돌진을 못 한다, 대신 제자리에서 포격 · 뒤(동력) → 선회와 공격 간격이 느려지고 급강하·순간 이동을 못 한다, 대신 기뢰를 흘린다
//      위(눈·조준) → 사격이 흩어지고 정밀 저격을 못 한다, 대신 마구 훑어 쏜다
import * as THREE from "../vendor/three.module.min.js";

const V3 = THREE.Vector3, _p = new V3(), _w = new V3(), _b = new THREE.Box3(), _q = new THREE.Box3(), _m = new THREE.Matrix4();
const MUL = { back: 1.5, head: 1.35, leg: 0.85, front: 0.8, body: 1 };
const SHIP = /ship|cruiser|destroyer|carrier|flagship|frigate|corvette/i, TANK = /tank|artillery|spg|truck|flak|tread/i;

// 뿌리 기준 몸 상자 (보이는 메시만)
export function measure(root) {
  const inv = new THREE.Matrix4(); root.updateWorldMatrix(true, true); inv.copy(root.matrixWorld).invert(); _b.makeEmpty();
  const go = (o) => {
    if (!o.visible) return;
    if (o.isMesh && !o.isInstancedMesh && !o.userData.glowShell && o.geometry) { const g = o.geometry; if (!g.boundingBox) g.computeBoundingBox(); if (!g.boundingBox.isEmpty()) _b.union(_q.copy(g.boundingBox).applyMatrix4(_m.multiplyMatrices(inv, o.matrixWorld))); }
    for (const c of o.children) go(c);
  };
  go(root);
  if (_b.isEmpty()) return null;
  return { c: _b.getCenter(new V3()), h: _b.getSize(new V3()).multiplyScalar(0.5).max(new V3(0.1, 0.1, 0.1)) };
}
export const rootOf = (a) => (a.hz && a.hz.T ? a.hz.T.M.root : a.unit ? a.unit.group : a.model || null);
const typeOf = (a) => {
  if (a.hz && a.hz.T) return a.hz.b.type === "ground" ? (a.hz.T.M.legs.length ? "mech" : "tank") : "air";
  if (a.unit) return SHIP.test(a.unit.type) ? "air" : TANK.test(a.unit.type) ? "tank" : "mech";
  return a.kind === "turret" ? "turret" : "air";
};

// 맞은 자리 → 부위 이름
export function zoneAt(a, point) {
  const root = rootOf(a); if (!root) return "body";
  let z = a._zn; const ph = a.hz && a.hz.T ? a.hz.T.ph : 0;
  if (!z || z.root !== root || z.ph !== ph) { const q = measure(root); if (!q) return "body"; z = a._zn = { root, ph, t: typeOf(a), c: q.c, h: q.h }; }
  root.updateWorldMatrix(true, false); root.worldToLocal(_p.copy(point)).sub(z.c).divide(z.h);
  if (z.t === "turret") return _p.y > 0.2 ? "head" : "body";
  if (z.t === "air") return _p.z > 0.4 ? "back" : _p.y > 0.55 && Math.abs(_p.x) < 0.5 ? "head" : "body";
  if (_p.y < -0.35) return "leg";
  if (_p.z > 0.45) return "back";
  if (_p.y > 0.55) return "head";
  return z.t === "tank" && _p.z < -0.45 ? "front" : "body";
}
// 내 공격에만: 부위와 배율 (combat.damage)
export function zoneOf(a, attacker, point) {
  if (!point || !attacker || !attacker.isPlayer || a.isPlayer || a.weakOf || a.K && a.K.front || !(a.unit || a.kind === "bot" || a.kind === "bossfly" || a.kind === "turret") || a.shieldGen || a.bat && !a.model) return null;
  return zoneAt(a, point);
}
export const zoneMul = (z) => (z ? MUL[z] : 1);

// ── 보스 몸 부위: 쌓인 피해 → 파괴 → 움직임·패턴 변화 ──
const NEED = { leg: 0.13, back: 0.16, head: 0.13 };   // 부서지는 데 드는 피해 (보스 체력 비율)
const LOSE = { leg: ["charge", "tdash", "slam"], back: ["blink", "dive", "downdraft"], head: ["rail"] };
const GAIN = { leg: ["barrage", "rain"], back: ["mines", "cloud"], head: ["sweep", "fan"] };
let WM = null, EM = null, BX = null;
// 찢긴 자리: 휘고 그을린 판 몇 장과 식어 가는 속살 (빛은 약하고 일정)
const RC = new THREE.Raycaster();
export function scar(parent, wp, r, center) {
  // 맞은 자리에서 몸 가운데로 쏘아 처음 닿는 겉면에 붙인다 (허공에 뜨지 않게)
  if (center) { _w.copy(center).sub(wp); const L = _w.length(); if (L > 0.1) { RC.set(wp, _w.divideScalar(L)); RC.far = L; RC.near = 0; const h = RC.intersectObject(parent, true).find((x) => { let o = x.object; if (o.isInstancedMesh || o.userData.glowShell || (o.material && o.material.transparent)) return false; while (o) { if (!o.visible) return false; o = o.parent; } return true; }); if (h) wp = h.point.clone(); } }
  WM = WM || new THREE.MeshLambertMaterial({ color: 0x14110f }); EM = EM || new THREE.MeshBasicMaterial({ color: 0x7a2a0c }); BX = BX || new THREE.BoxGeometry(1, 1, 1);
  const g = new THREE.Group(); parent.updateWorldMatrix(true, false); parent.worldToLocal(g.position.copy(wp));
  const k = 1 / (parent.getWorldScale(_w).x || 1);
  for (let i = 0; i < 7; i++) { const m = new THREE.Mesh(BX, i ? WM : EM), s = r * k * (i ? 0.35 + Math.random() * 0.5 : 0.5); m.scale.set(s, i ? s * 0.12 : s * 0.5, s * (i ? 0.7 : 1)); if (i) { m.position.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(r * k * 0.9); m.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6); } g.add(m); }
  parent.add(g); return g;
}
export class BossZones {
  constructor(b) { this.b = b; this.T = b.T; this.c = b.c; this.a = b.a; this.sum = { leg: 0, back: 0, head: 0 }; this.gone = new Set(); this.smk = []; }
  hit(z, amount, point) {
    if (!(z in this.sum) || this.gone.has(z) || !this.a.alive) return;
    this.sum[z] += amount;
    if (this.sum[z] >= this.a.maxHp * NEED[z] * (this.b.stage ? 1 : 1.15)) this.break(z, point);
  }
  break(z, point) {
    const { b, T, a, c } = this, at = _p.copy(point).clone(), r = Math.max(1.2, Math.min(6, (T ? T.M.R : a.radius || 3) * 0.24));
    this.gone.add(z);
    const host = T ? T.M.body : a.unit ? a.unit.group : a.model;
    if (host) this.smk.push({ o: scar(host, at, r, a.pos), r });
    c.fx.explosion(at, 1 + Math.min(1.4, r * 0.25)); c.fx.debrisBurst(at, 0x2a2420, 12, 12, 0.2 + r * 0.09); c.fx.debrisBurst(at, 0x6a5a4c, 6, 9, 0.16 + r * 0.06);
    for (let i = 0; i < 3; i++) c.fx.smoke(at, r, 2.4, 0.1, r);
    if (c.snd.playAt) c.snd.playAt("explode", at, c.s.camera, 0.8);
    const u = a.unit;
    if (z === "leg") { b.mvK = 0.5; if (u) u.mvK = 0.5; if (T) T.limp = 1; }
    else if (z === "back") { b.slowK = 1.22; if (u) u.cdK = 0.75; if (T) { T.orbK *= 0.62; T.turnK = 0.55; } }
    else { if (T) T.blur = 0.14; if (u) u.aimK = 2.4; }
    b.adapt(LOSE[z], GAIN[z]); b.stagger(1.5);
  }
  tick(dt) { for (const s of this.smk) if (Math.random() < dt * 1.2) { s.o.getWorldPosition(_p); this.c.fx.smoke(_p, s.r * 0.4, 2, 0.08, s.r * 0.5); if (Math.random() < 0.15) this.c.fx.burst(_p, 0xffa050, 3, 4, 0.4, 0.12, 8); } }
}
