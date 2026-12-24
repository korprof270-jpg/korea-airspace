// 보스 부위 파괴 · 공격 중 약점 · 형태 변화 움직임 (3차 보스 원형 — bossbodies.js 의 M.parts · M.actWeak · def.form)
//  · 부위: 보스 몸에 붙은 맞는 구(prop 액터, 약점과 같은 방식 — 체력은 여기서 따로 센다). 맞힌 피해의 40% 는 보스에게도 들어간다
//    부위 체력이 다하면 그 묶음이 떨어져 나가고(파편 + 작은 폭발 + 그 자리에서 연기가 계속 오른다) 부위에 묶인 패턴을 더는 쓰지 못한다
//    (그 패턴을 쓰는 중이었다면 바로 끊기고, 보스가 잠깐 휘청인다). 화면 번쩍임·깜박임 없음, 글자 알림 없음
//  · 공격 중 약점: 그 패턴을 쓰는 동안에만 열리는 빛나는 구 (예: 레일포 충전 중 축전기) — 서서히 커졌다 줄어든다
//  · 마디(열차·지네)마다 몸 충돌 상자를 붙인다 (탄이 마디에 맞으면 보스 피해)
//  · 형태 변화(def.form[단계]): spd 걷는 빠르기 · orbit 비행 궤도 빠르기 · float 둥실 떠다니기 · drop 그 부위를 스스로 떼어 던진다
import * as THREE from "../../vendor/three.module.min.js";
import { scar } from "../hitzones.js";   // 부서진 자리
import { shieldSkin } from "../shieldskin.js";   // 장갑에 붙는 보호판

const V3 = THREE.Vector3, _v = new V3(), _w = new V3();
const WEAK_HP = 1e6, WEAK_K = 2.2, PASS = 0.4;

export class BossParts {
  constructor(T) {
    this.T = T; this.c = T.c; this.a = T.a; this.M = T.M; this.w = T.w;
    this.list = []; this.dis = new Set(); this.smk = []; this.aw = []; this.riders = []; this.broke = 0;
    const a = this.a, c = this.c, base = a.maxHp || 1000;
    for (const p of this.M.parts) {
      const act = c.addProp(new THREE.Object3D(), { name: a.name, team: 1, radius: p.r + 0.4, hp: WEAK_HP, maxHp: WEAK_HP, static: true, weakOf: a, bossPart: a, part: true });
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
      if (on && !q.act) q.act = c.addProp(new THREE.Object3D(), { name: a.name, team: 1, radius: q.wp.r * 1.6 + 0.6, hp: WEAK_HP, maxHp: WEAK_HP, static: true, weakOf: a });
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
    // 잃은 무기 대신 다른 공격으로 바꾸고, 부위를 잃을 때마다 조금씩 거칠어진다(공격 간격 −6%). 잃은 반대쪽으로 몸이 쏠린다
    scar(M.body, _v, Math.max(1, L.p.r * 0.55), a.pos);
    b.adapt([], b.type === "ground" ? ["wave", "lob", "barrage", "mines", "fan"] : ["fan", "mines", "barrage", "sweep"]);
    b.slowK = (b.slowK || 1) * 0.94;
    { M.root.updateWorldMatrix(true, false); const x = M.root.worldToLocal(_w.copy(_v)).x; if (Math.abs(x) > 0.5) T.tilt = Math.max(-0.12, Math.min(0.12, (T.tilt || 0) + Math.sign(x) * 0.05)); }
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

// ═════ 보스 장치 (코어 노출 클리어) ═════
//  보스 둘레에 떠 있는 장치 2~4개 — 발전기 · 방어막 발생기 · 무장 포대 · 센서 (보스 원형마다 구성·개수가 다르다). 모두 쏘아 부술 수 있고 제 체력을 따로 센다
//  · 장치가 살아 있는 만큼 보스가 받는 피해가 줄어든다(a.guardK — combat.damage). 방어막 발생기가 가장 크게 막는다 → 먼저 부수면 쉬워진다
//  · 장치를 다 부수면 코어가 드러난다: 제한 시간(난이도가 높을수록 짧다) 동안 받는 피해 ×2.5 + 휘청임. 시간이 끝나면 장치가 70% 체력으로 재가동한다
//  · 방치하면 벌을 받는다: 발전기는 보스를 천천히 회복시키고, 무장 포대는 플레이어를 쏘며(예고선 1.2초), 오래 두면 둘 다 세진다. 센서는 보스 공격 간격을 줄인다
//  · 장치를 하나도 안 부수고 정면 화력만으로도 깰 수 있다(막히는 만큼 오래 걸린다 — 격파 보너스는 가장 크다). 환경 기믹(strikegimmick.js)은 막을 뚫고 큰 피해를 준다 — envHit · envBlast
//  · 모양은 단순 도형(고정 색·느린 회전), 깜박임·번쩍임 없음
const ROLES = {
  shield: { name: "방어막 발생기", col: 0x4aa8ff, w: 2.6 },
  gen: { name: "발전기", col: 0xffc21a, w: 1.2 },
  battery: { name: "무장 포대", col: 0xff6a4a, w: 1.0 },
  sensor: { name: "센서", col: 0x6dffa0, w: 1.0 },
};
const ROLE_ORDER = ["shield", "sensor", "gen", "battery"];   // 부수기 쉬운 순서 (표식이 가리키는 차례)
const ARCH_RIG = {
  strider: ["gen", "battery", "shield", "sensor"], crawler: ["battery", "shield", "gen", "battery"], warden: ["shield", "sensor", "shield", "gen"], raptor: ["sensor", "shield", "battery", "gen"],
  spider: ["sensor", "gen", "battery", "shield"], borer: ["gen", "battery", "shield", "sensor"], hive: ["shield", "gen", "sensor", "gen"], serpent: ["battery", "gen", "shield", "battery"],
  centipede: ["sensor", "battery", "gen", "shield"], walker: ["shield", "battery", "gen", "battery"], brawler: ["gen", "shield", "battery", "sensor"], sniper: ["sensor", "shield", "gen", "battery"],
  knight: ["shield", "gen", "shield", "battery"], hound: ["battery", "sensor", "gen", "shield"], tripod: ["gen", "sensor", "battery", "shield"], scorpion: ["battery", "gen", "sensor", "shield"],
  gyro: ["shield", "sensor", "battery", "gen"], blimp: ["gen", "shield", "battery", "sensor"], swarm: ["shield", "gen", "sensor", "battery"], heli: ["sensor", "battery", "shield", "gen"],
  tilt: ["gen", "sensor", "shield", "battery"], wing: ["battery", "shield", "sensor", "gen"], morph: ["sensor", "gen", "shield", "battery"],
  // 테마 정의가 없는 원래 보스 (지상·함선·비행·최종)
  lord: ["shield", "gen", "battery", "sensor"], lordA: ["shield", "gen", "battery", "sensor"],
  ground: ["battery", "gen", "shield", "sensor"], ship: ["shield", "gen", "battery", "sensor"], air: ["sensor", "shield", "battery", "gen"], final: ["shield", "gen", "battery", "sensor"],
};
const GUARD = 0.55, EXP_K = 2.5, REARM_HP = 0.7;   // 장치가 전부 살아 있으면 받는 피해 ×0.45 · 코어 노출 중 ×2.5
// 격파 보너스(점수): 정면 돌파가 가장 크다 (가장 어렵다). 장치 파괴는 장치 하나당 조금 더
const STYLE_K = { "정면 돌파": 1, "환경 이용": 0.6, "장치 파괴": 0.45, "복합": 0.7 };
const UPV = new V3(0, 1, 0), _u = new V3();
const hashS = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
const clampN = (x, a, b) => Math.max(a, Math.min(b, x));
const hex = (n) => "#" + n.toString(16).padStart(6, "0");
// 처음 몇 번만 짧은 안내 한 줄 (strikegimmick 과 같은 방식 — 기기에 횟수를 적는다)
const HINT_KEY = "fpv.bossHint", HINT_MAX = 3;
const hintLoad = () => { try { return JSON.parse(localStorage.getItem(HINT_KEY) || "{}") || {}; } catch (e) { return {}; } };
const hintSave = (o) => { try { localStorage.setItem(HINT_KEY, JSON.stringify(o)); } catch (e) { /* 저장 못 해도 그만 */ } };

let RG = null;
const rg = () => RG || (RG = {
  oct: new THREE.OctahedronGeometry(1, 0), torus: new THREE.TorusGeometry(1, 0.1, 6, 20), cyl: new THREE.CylinderGeometry(1, 1, 1, 10), box: new THREE.BoxGeometry(1, 1, 1), ball: new THREE.SphereGeometry(1, 12, 9),
  cone: new THREE.ConeGeometry(1, 1, 10, 1, true), tube: new THREE.CylinderGeometry(1, 1, 1, 6, 1, true).translate(0, 0.5, 0),
  dark: new THREE.MeshLambertMaterial({ color: 0x2a3140, side: THREE.DoubleSide }), mid: new THREE.MeshLambertMaterial({ color: 0x4a5262, side: THREE.DoubleSide }),
  glow: Object.fromEntries(Object.entries(ROLES).map(([k, r]) => [k, new THREE.MeshBasicMaterial({ color: new THREE.Color(r.col).multiplyScalar(1.4), toneMapped: false, fog: false })])),
  link: Object.fromEntries(Object.entries(ROLES).map(([k, r]) => [k, new THREE.MeshBasicMaterial({ color: r.col, transparent: true, opacity: 0.38, depthWrite: false, toneMapped: false, fog: false })])),
});
// 장치 모양 (단순 도형). userData: spin 천천히 도는 것 · pv 포대 머리(표적 쪽으로) · tip 충전되는 포구 빛
function devMesh(role, s) {
  const G = rg(), g = new THREE.Group(), gl = G.glow[role];
  const add = (geo, mat, x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0, par = g) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.rotation.set(rx, ry, rz); par.add(m); return m; };
  if (role === "shield") { add(G.oct, G.dark, 0, 0, 0, 0.9 * s, 0.9 * s, 0.9 * s); g.userData.spin = add(G.torus, gl, 0, 0, 0, 1.45 * s, 1.45 * s, 1.45 * s, Math.PI / 2); add(G.ball, gl, 0, 0, 0, 0.36 * s, 0.36 * s, 0.36 * s); }
  else if (role === "gen") {
    add(G.cyl, G.dark, 0, 0, 0, 0.8 * s, 0.75 * s, 0.8 * s); for (const y of [-0.3, 0.3]) add(G.cyl, gl, 0, y * s, 0, 0.86 * s, 0.1 * s, 0.86 * s);
    add(G.cone, G.mid, 0, 0.95 * s, 0, 0.6 * s, 0.7 * s, 0.6 * s); for (const a of [0, 2.1, 4.2]) add(G.box, G.mid, Math.cos(a) * 0.95 * s, -0.1 * s, Math.sin(a) * 0.95 * s, 0.14 * s, 0.9 * s, 0.5 * s, 0, -a);
  } else if (role === "battery") {
    add(G.box, G.dark, 0, 0, 0, 1.4 * s, 0.8 * s, 1.4 * s);
    const pv = new THREE.Group(); pv.position.y = 0.6 * s; g.add(pv); g.userData.pv = pv;
    add(G.box, G.mid, 0, 0, 0, 0.9 * s, 0.5 * s, 0.9 * s, 0, 0, 0, pv);
    for (const x of [-0.28, 0.28]) add(G.cyl, G.dark, x * s, 0.02 * s, -0.85 * s, 0.1 * s, 1.2 * s, 0.1 * s, Math.PI / 2, 0, 0, pv);
    g.userData.tip = add(G.ball, gl, 0, 0.02 * s, -1.5 * s, 0.22 * s, 0.22 * s, 0.22 * s, 0, 0, 0, pv);
  } else {
    add(G.ball, G.dark, 0, 0, 0, 0.8 * s, 0.8 * s, 0.8 * s); g.userData.spin = add(G.cone, G.mid, 0, 0.5 * s, 0, 1.25 * s, 0.7 * s, 1.25 * s); add(G.ball, gl, 0, 0.5 * s, 0, 0.3 * s, 0.3 * s, 0.3 * s);
  }
  g.traverse((o) => { o.userData.keep = true; });
  return g;
}

export class BossRig {
  constructor(b) {
    this.b = b; this.a = b.a; this.c = b.c; this.w = b.w; this.m = b.m;
    this.devs = []; this.built = false; this.ex = 0; this.exMax = 0; this.expN = 0; this.rearm = 0;
    this.broken = 0; this.envDmg = 0; this.healed = 0; this.shots = 0; this.neg = 0; this.st = 0; this.clk = 0; this.hintT = 0; this.hinted = {};
    this.stats = { style: "", bonus: 0 }; this.done = false; this.dome = null; this.core = null;
    const a = this.a, T = b.T, tier = (b.m.tier && b.m.tier.id) || "normal", mid = !b.stage && !a.stBoss;
    const arch = T ? T.def.arch : a.stBoss ? "final" : b.type, key = T ? T.key : a.name || "", L = ARCH_RIG[arch] || ARCH_RIG.ground;
    this.fin = arch === "final" || !!(T && T.def.lord) || !!a.stBoss;   // 최종 보스는 체력이 커서 정면 돌파 부담을 줄인다 (방어 ×0.56 · 회복 절반)
    let n = a.stBoss ? 4 : b.stage ? 3 : 2; if (tier !== "normal") n = Math.min(4, n + 1);
    const rot = mid || !T ? hashS(key) % 4 : 0, roles = [];
    for (let i = 0; i < n; i++) roles.push(L[(i + rot) % L.length]);
    this.roles = b.G ? [] : roles;   // 방어망 코어는 연결된 벽면 포탑이 장치다 (bossbrain _linkTick)
    this.exMaxT = (tier === "hell" ? 9.5 : tier === "hard" ? 12 : 15) * (mid ? 0.85 : 1);
    this.share = (mid ? 0.07 : 0.05) * (tier === "hell" ? 1.3 : tier === "hard" ? 1.15 : 1);
    this.ang0 = (hashS(key + "a") % 628) / 100;
  }
  get on() { return this.devs.length > 0 || !!this.b.links; }
  get exposed() { return this.ex > 0; }
  _bodyR() { const a = this.a; return a.bodyR || a.radius || 3; }
  // 처음 한 번(컷신이 끝난 뒤) 장치를 보스 둘레에 만든다
  _build() {
    this.built = true;
    const R = this._bodyR(), s = clampN(R * 0.2, 1.1, 3.2), hp0 = Math.max(160, this.a.maxHp * this.share);
    this.roles.forEach((role, i) => {
      const d = { role, i, hp: hp0, max: hp0, alive: true, s, k: 0, p: new V3(), act: null, mesh: devMesh(role, s), link: new THREE.Mesh(rg().tube, rg().link[role]), fire: 3 + i * 1.3, chg: 0, n: 0, dir: new V3(), ph: i * 1.7, wt: 0, pull: 1 };
      d.link.userData.keep = true; d.link.renderOrder = 2;
      this.w.scene.add(d.mesh, d.link);
      this._spot(d, 0, true); d.mesh.position.copy(d.p); d.mesh.scale.setScalar(0.01);
      this._arm(d);
      this.devs.push(d);
    });
    if (this.devs.some((d) => d.role === "shield")) {
      this.dome = shieldSkin(this.a, { max: 18, hp: this.a.maxHp * 0.12, brk: () => { for (const d of this.devs) if (d.alive && d.role === "shield") this.breakDev(d); } });
    }
    this._hud();
  }
  _arm(d) { d.act = this.c.addProp(new THREE.Object3D(), { name: `${this.a.name} ${ROLES[d.role].name}`, team: 1, radius: d.s * 1.5 + 0.5, hp: WEAK_HP, maxHp: WEAK_HP, static: true, weakOf: this.a, part: true, rigDev: d }); d.act.pos.copy(d.p); }
  // 장치 자리: 보스 둘레를 천천히 돈다. 땅·천장·벽에 박히지 않게
  _spot(d, dt, snap) {
    const a = this.a, b = this.b, n = this.roles.length, R = this._bodyR(), t = this.clk;
    const ang = this.ang0 + (d.i / n) * Math.PI * 2 + t * 0.09, rr = (R * 1.05 + 3.5 + (d.i % 2) * 2.2) * d.pull;
    const x = a.pos.x + Math.cos(ang) * rr, z = a.pos.z + Math.sin(ang) * rr;
    let y = a.pos.y + clampN(R * 0.3, 1.5, 8) * (d.i % 2 ? 1.1 : -0.1) + Math.sin(t * 0.8 + d.ph) * 0.5;
    y = Math.max(y, this.w.h(x, z) + 2.4 + d.s);
    if (b.indoor) y = Math.min(y, b._ceilY(_v.set(x, y, z)) - 2 - d.s);
    _w.set(x, y, z);
    if (snap) d.p.copy(_w); else d.p.lerp(_w, Math.min(1, dt * 3));
  }
  _wall(d) {   // 0.4초마다: 벽·건물 속이면 보스 쪽으로 당긴다
    if (this.w.col.solidAt(_v.copy(d.p), d.s * 1.2)) d.pull = Math.max(0.2, d.pull - 0.25); else if (d.pull < 1) d.pull = Math.min(1, d.pull + 0.05);
  }
  _hud() {
    this.a.rigHud = this.on && !this.done ? { devs: this.devs.map((d) => ({ col: hex(ROLES[d.role].col), on: d.alive })), ex: this.ex > 0 ? this.ex / this.exMax : 0, exs: Math.ceil(this.ex), left: this.devs.filter((d) => d.alive).length } : null;
  }
  // 받는 피해 배율 (a.guardK)
  guard() {
    const b = this.b;
    if (this.ex > 0) return EXP_K;
    if (b.empT > 0) return EXP_K * 0.7;                                    // EMP(전력 장치): 전원이 끊겨 막이 꺼지고 코어가 드러난다 (장갑 ×1.4 는 따로)
    if (b.links) return b.linkGuard === undefined ? 1 : b.linkGuard;      // 방어망 코어: 연결된 포탑이 살아 있는 동안
    let live = 0, tot = 0; for (const d of this.devs) { tot += ROLES[d.role].w; if (d.alive) live += ROLES[d.role].w; }
    return tot ? 1 - GUARD * (this.fin ? 0.8 : 1) * (live / tot) : 1;
  }
  patK() { return this.devs.some((d) => d.alive && d.role === "sensor") ? 0.85 : 1; }   // 센서가 살아 있으면 공격 간격이 줄어든다
  objective() {
    if (this.ex > 0) return { pos: this.a.pos, label: `코어 노출 ${Math.ceil(this.ex)}초`, col: "#9ff0ff" };
    for (const r of ROLE_ORDER) for (const d of this.devs) if (d.alive && d.role === r && d.k > 0.5) return { pos: d.p, label: ROLES[r].name, col: hex(ROLES[r].col) };
    return null;
  }

  update(dt) {
    const a = this.a, b = this.b, c = this.c;
    if (!a.alive || this.done) return;
    if (!this.built) { if (this.roles.length) this._build(); else { a.guardK = this.guard(); return; } }
    this.clk += dt;
    const me = this.m.me;
    let liveN = 0, gen = 0;
    for (const d of this.devs) {
      if (!d.alive) continue;
      liveN++; if (d.role === "gen") gen++;
      d.k = Math.min(1, d.k + dt * 1.1);
      if ((d.wt -= dt) <= 0) { d.wt = 0.4; this._wall(d); }
      this._spot(d, dt, false);
      d.mesh.visible = true; d.mesh.position.copy(d.p); d.mesh.scale.setScalar(Math.max(0.01, d.k * d.k * (3 - 2 * d.k)));
      const U = d.mesh.userData; if (U.spin) { U.spin.rotation.z += dt * 0.6; U.spin.rotation.y += dt * 0.4; }
      // 연결선: 보스 → 장치 (고정 빛)
      _v.copy(a.pos); _u.copy(d.p).sub(_v); const L = _u.length() || 1;
      d.link.visible = true; d.link.position.copy(_v); d.link.scale.set(0.09 * d.s, L, 0.09 * d.s); d.link.quaternion.setFromUnitVectors(UPV, _u.multiplyScalar(1 / L));
      // 맞은 만큼 (제 체력을 따로 센다)
      d.act.pos.copy(d.p);
      const lost = WEAK_HP - d.act.hp;
      if (lost > 0) { d.act.hp = WEAK_HP; d.hp -= lost; c.fx.spark(d.p, ROLES[d.role].col, 4); if (d.hp <= 0) { this.breakDev(d); continue; } }
      if (d.hp < d.max * 0.5 && Math.random() < dt * 2.2) c.fx.smoke(d.p, d.s * 0.7, 1.6, 0.12, d.s * 0.5);
      if (d.role === "battery") this._battery(d, dt, me);   // 방치하면 쏜다
    }
    if (this.done) return;
    // 방어막 (장치가 살아 있고 EMP·노출이 아닐 때)
    if (this.dome) {
      const sh = this.devs.some((d) => d.alive && d.role === "shield" && d.k > 0.2) && !(b.empT > 0) && !(this.ex > 0);
      this.dome.visible = sh;
    }
    // 방치: 시간이 갈수록 세진다 (장치 하나를 부수면 잠시 풀린다). 발전기는 보스를 회복시킨다
    if (liveN && !(this.ex > 0)) {
      this.neg += dt; this.st = Math.min(3, Math.floor(this.neg / 22));
      if (gen && a.hp < a.maxHp) { const h = Math.min(a.maxHp - a.hp, a.maxHp * 0.0003 * (this.fin ? 0.5 : 1) * gen * (1 + this.st * 0.25) * dt); a.hp += h; this.healed += h; }
    } else this.st = 0;
    // 코어 노출: 제한 시간 (거의 다 깼으면 끝까지 열려 있다)
    if (this.ex > 0) {
      const held = a.hp < a.maxHp * 0.2;
      if (!held) this.ex -= dt;
      if (this.core) {
        const k = clampN((this.exMax - this.ex) / 0.8, 0, 1) * (held ? 1 : clampN(this.ex / 0.8, 0, 1));   // 서서히 켜지고 서서히 꺼진다
        this.core.visible = k > 0.01; this.core.position.copy(a.pos); this.core.scale.setScalar(this._bodyR() * (0.35 + 0.15 * k)); this.core.material.opacity = 0.5 * k;
      }
      if (this.ex <= 0 && !held) this._rearm();
    } else if (this.core) this.core.visible = false;
    a.guardK = this.guard();
    if ((this.hintT -= dt) <= 0) { this.hintT = 0.25; this._hud(); this._hint(); }
  }
  // 무장 포대: 충전(예고선 1.2초, 포구 빛이 서서히 커진다) → 3연사. 방치할수록 간격이 짧아진다
  _battery(d, dt, me) {
    const a = this.a, b = this.b, U = d.mesh.userData, tip = U.tip;
    if (U.pv && me && me.alive) U.pv.rotation.y = Math.atan2(-(me.pos.x - d.p.x), -(me.pos.z - d.p.z));
    if (d.k < 1 || !me || !me.alive || this.ex > 0 || b.empT > 0 || b.stagT > 0) { d.chg = 0; d.n = 0; if (tip) tip.scale.setScalar(0.22 * d.s); return; }
    if (d.chg === 0) {
      if ((d.fire -= dt) > 0) return;
      if (!b._sees(me) || d.p.distanceTo(me.pos) > 150) { d.fire = 0.8; return; }
      d.chg = 0.001; d.dir.copy(me.pos).sub(d.p).normalize();
      b.fx.beam(b, d.p, d.dir, 130, 0.22, ROLES.battery.col, 1.2, 0, 0.4);
      return;
    }
    d.chg += dt; if (tip) tip.scale.setScalar(d.s * (0.22 + 0.4 * Math.min(1, d.chg / 1.2)));
    while (d.chg >= 1.2 + d.n * 0.22 && d.n < 3) { d.n++; this.c.fireLaser(a, d.p, d.dir, 9, ROLES.battery.col, 150); this.shots++; }
    if (d.n >= 3) { d.n = 0; d.chg = 0; d.fire = Math.max(3.2, 7.2 - this.st * 1.3); if (tip) tip.scale.setScalar(0.22 * d.s); }
  }
  breakDev(d) {
    if (!d.alive) return;
    d.alive = false; this.broken++; this.neg = Math.max(0, this.neg - 22);
    const c = this.c, b = this.b, R = ROLES[d.role], me = this.m.me;
    c.removeActor(d.act); d.act = null;
    d.mesh.visible = false; d.link.visible = false;
    c.fx.explosion(d.p, 0.8 + d.s * 0.25); c.fx.burst(d.p, R.col, 14, 9, 0.6, 0.3, 6); for (let i = 0; i < 2; i++) c.fx.smoke(d.p, d.s, 2, 0.1, d.s);
    if (c.snd && c.snd.playAt) c.snd.playAt("explode", d.p, this.m.s.camera, 0.7);
    if (me && me.alive) me.score += 120;
    const left = this.devs.filter((x) => x.alive).length;
    this.m.s.hud.toast(`${R.name} 파괴${left ? ` · 남은 장치 ${left}` : ""}`, hex(R.col), 1.1, 20);
    b.patT = Math.max(b.patT, 1.2);
    if (d.role === "sensor") b.patT += 0.8;   // 눈이 먼 보스: 잠깐 굼뜨다
    this._hud();
    if (!left) this._expose();
  }
  _expose() {
    const a = this.a, b = this.b;
    this.ex = this.exMax = this.exMaxT; this.expN++; this.neg = 0;
    if (!this.core) { this.core = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), new THREE.MeshBasicMaterial({ color: 0xaaf2ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); this.core.userData.keep = true; this.w.scene.add(this.core); }
    b.gimStagger(2.4);
    this.m.s.hud.toast(`${a.name} 코어 노출 — 집중 사격! (${Math.round(this.exMax)}초)`, "#9ff0ff", 2.2, 24);
    this.m.s.game.sound.play("lap");
    this._hud();
  }
  _rearm() {
    this.rearm++; this.ex = 0; this.neg = 0;
    for (const d of this.devs) { d.alive = true; d.hp = d.max * REARM_HP; d.k = 0; d.chg = 0; d.n = 0; d.fire = 4 + d.i; d.pull = 1; this._arm(d); this._spot(d, 0, true); d.mesh.position.copy(d.p); d.mesh.scale.setScalar(0.01); d.mesh.visible = true; }
    this.m.s.hud.toast("장치 재가동 — 다시 부숴라", "#ffb02e", 1.8, 22);
    this._hud();
  }
  // 환경 기믹(strikegimmick.js)이 보스에게 준 피해 (막을 뚫는다) · 그 폭발이 닿는 장치는 크게 상한다
  envHit(amt) { this.envDmg += Math.max(0, amt); }
  envBlast(p, R, frac) {
    for (const d of this.devs) if (d.alive && d.p.distanceTo(p) < R) { d.hp -= d.max * frac; this.c.fx.spark(d.p, ROLES[d.role].col, 6); if (d.hp <= 0) this.breakDev(d); }
  }
  // 첫 안내: 장치(보스가 나온 뒤 3초) · 환경(12초 뒤 아직 안 열렸을 때). 갈래마다 기기에 3번까지만
  _hint() {
    const hud = this.m.s.hud;
    const say = (k, txt, col) => { if (this.hinted[k]) return; this.hinted[k] = 1; const S = hintLoad(); if ((S[k] | 0) >= HINT_MAX) return; S[k] = (S[k] | 0) + 1; hintSave(S); hud.say(txt, col); };
    if (this.clk > 3 && this.devs.length) say("dev", "◆ 장치를 부수면 코어가 열린다", "#8ad0ff");
    if (this.clk > 12 && !(this.ex > 0) && this.m.gim && this.m.gim.L.some((g) => (g.k === "fuel" || g.cat === "fall" || g.k === "hv") && g.st !== "gone" && g.st !== "down" && g.ph !== "dead")) say("env", "◆ 보스를 연료 탱크·크레인 곁으로 끌어 쏴라", "#ffb02e");
  }
  // 격파: 방식에 따라 보너스 (정면 돌파가 가장 크다)
  finish() {
    if (this.done || !this.built) return null;
    this.done = true;
    const a = this.a, b = this.b, me = this.m.me;
    const env = this.envDmg >= a.maxHp * 0.18, dev = this.expN > 0 || this.broken >= 2;
    const style = env && dev ? "복합" : env ? "환경 이용" : dev ? "장치 파괴" : "정면 돌파";
    const base = a.stBoss ? 2000 : b.stage ? 1000 : 400, bonus = Math.round((base * STYLE_K[style] + (dev ? this.broken * 60 : 0)) / 10) * 10;
    this.stats = { style, bonus, broken: this.broken, expN: this.expN, rearm: this.rearm, envDmg: Math.round(this.envDmg), healed: Math.round(this.healed), shots: this.shots, n: this.roles.length };
    if (me) me.score += bonus;
    const m = this.m; m.bossStyles = (m.bossStyles || []).concat([{ name: a.name, style, bonus }]); if (a.stBoss) m.finalStyle = style;
    m.s.hud.toast(`${style} 격파  +${bonus}`, "#ffd24a", 1.8, 22);
    return this.stats;
  }
  cleanup() {
    for (const d of this.devs) {
      if (d.act && d.act.alive) this.c.removeActor(d.act);
      this.w.scene.remove(d.mesh, d.link); d.mesh.visible = false;
    }
    if (this.dome) { this.dome.dispose(); this.dome = null; }
    if (this.core) { this.w.scene.remove(this.core); this.core.geometry.dispose(); this.core.material.dispose(); this.core = null; }
    this.a.guardK = 0; this.a.rigHud = null; this.devs = []; this.done = true;
  }
}
