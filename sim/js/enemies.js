// 대형·지상 적 유닛: 전차, 대공 로봇, 공중 전투함·순양함, 거대로봇 (전투기는 combat.js 의 AI 드론 종류 "jet")
// 유닛 = 본체 액터(root) + 부위 액터(parts). 부위는 따로 조준·파괴되고, 파괴되면 떨어져 나가거나 주저앉는 등 동작이 바뀐다
import { shieldSkin } from "./shieldskin.js";
import { seen } from "./fairfire.js";
import * as THREE from "../vendor/three.module.min.js";
import { clamp } from "./config.js";
import { rollRank, rankStats, clampRank } from "./ranks.js";
import { decorateUnit } from "./factions.js";
import { foePaint } from "./foepaint.js";
import { FOE_SELF, armorMat, plainArmorMat, glowMat, chamferBox, paint, skinMesh, cylGeo, sphGeo, modelKit, trackRun } from "./unitskin.js";
import { mergeStatic } from "./mergemodel.js";
import { easeTurn, decay, rockBody, kickBody, gait, kickWalker } from "./motion.js";   // 관성·출렁임·걸음
import { makeMech } from "./titan.js";
import { modelHigh } from "./modeltier.js";
import { hiTank, hiWalker, hiShip } from "./unitdetail.js";   // 높음 품질 전용 잔 부품
import { Tactics, SHIP } from "./unittactics.js";   // 움직이며 쏘기 · 포위 · 엄호 · 지원 요청 · 함선 기동

const V3 = THREE.Vector3;
const _a = new V3(), _b = new V3(), _c = new V3(), _d = new V3(), _q = new THREE.Quaternion();
const UP = new V3(0, 1, 0);
// 외피: 칠({ mat, vc }) — 흰 바탕 금속 재질 하나에 부품 색을 정점에 굽는다 (unitskin.js). 마디마다 "외피 1 + 발광 1"회만 그린다
const lam = (c) => paint(c, 0.3, 0, FOE_SELF);
const glow = (c, k = 2.2) => glowMat(c, k);
// 적 몸통색(진영·종류별 — foepaint.js). mix: 회색 쇠 부품에 몸통색을 섞는 비율
const foe = (U, o, type, base) => ((o.team ?? 1) === 0 ? base : foePaint(U.c.s.cfg, type));
const lamMix = (c, tint, k) => lam(new THREE.Color(c).lerp(new THREE.Color(tint), k));
const K1 = modelKit(1), HP = Math.PI / 2;
function box(p, w, h, d, m, x = 0, y = 0, z = 0) { const me = skinMesh(chamferBox(w, h, d), m); me.position.set(x, y, z); me.castShadow = true; p.add(me); return me; }
function cyl(p, r1, r2, h, m, x = 0, y = 0, z = 0, seg = 10) { const me = skinMesh(cylGeo(r1, r2, h, seg), m); me.position.set(x, y, z); me.castShadow = true; p.add(me); return me; }
const BURNT = () => armorMat(0x1c1c1c);   // 격파된 차체 (그을린 색)
const _ailP = new THREE.Color(0x4a1f8c), _hsl = {};
// 에일 진영: 칠 색을 보랏빛으로 (factions.js 가 재질 색에 하는 것과 같은 규칙 — 칠은 색이 부품에 있다)
function tintAil(g) { g.traverse((m) => { const c = m.isMesh && m.userData.vc; if (!c) return; c.getHSL(_hsl); if (_hsl.l < 0.75) m.userData.vc = c.clone().lerp(_ailP, _hsl.s < 0.35 ? 0.6 : 0.3); }); }
function grp(p, x = 0, y = 0, z = 0) { const g = new THREE.Group(); g.position.set(x, y, z); p.add(g); return g; }
// 유압 실린더: 같은 그룹 안의 두 점 a→b 사이에 굵은 통 + 가는 막대
function piston(p, a, b, r, mOuter, mRod) {
  const A = new V3(...a), B = new V3(...b), mid = A.clone().lerp(B, 0.42), L = A.distanceTo(B);
  const q = new THREE.Quaternion().setFromUnitVectors(UP, B.clone().sub(A).normalize());
  const o = cyl(p, r, r, L * 0.55, mOuter, 0, 0, 0, 8); o.position.copy(A.clone().lerp(B, 0.27)); o.quaternion.copy(q);
  const i = cyl(p, r * 0.5, r * 0.5, L * 0.6, mRod, 0, 0, 0, 6); i.position.copy(A.clone().lerp(B, 0.7)); i.quaternion.copy(q);
  return mid;
}
// 환기 슬랫: 판 위에 어두운 가로살 n 개
function vents(p, w, h, n, m, x, y, z, depth = 0.12) { for (let k = 0; k < n; k++) box(p, w, h / n * 0.45, depth, m, x, y - h / 2 + (k + 0.5) * (h / n), z); }
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const turn = (cur, want, max) => cur + clamp(wrap(want - cur), -max, max);

export const UNIT_NAME = { tank: "전차", aa: "대공 로봇", frigate: "전투함", cruiser: "순양함", mech: "거대로봇", titan: "초거대로봇", siege: "아군 공성 로봇",
  lighttank: "경전차", heavytank: "중전차", missiletank: "미사일 전차", sniperbot: "저격 로봇", shieldbot: "방패 로봇", mortarbot: "포격 로봇",
  destroyer: "구축함", carrier: "항모", flagship: "기함" };
// 에일(외계) 진영 유닛 이름. 외피는 factions.js 의 decorateUnit
export const AIL_NAME = { tank: "갑각체", aa: "포자탑", frigate: "순항체", cruiser: "모함", mech: "거신체", titan: "거신", siege: "공성 거신체",
  lighttank: "질주 갑각체", heavytank: "철갑 갑각체", missiletank: "포자 발사체", sniperbot: "가시탑", shieldbot: "껍질탑", mortarbot: "포자 박격탑",
  destroyer: "쾌속 순항체", carrier: "둥지 모함", flagship: "여왕 모함" };
// 유닛 종류별 특징 (같은 몸체를 쓰되 크기·속도·화력·전술이 다르다)
export const UNIT_INFO = {
  tank: "균형형 주력 전차", lighttank: "빠르게 측면을 돌며 3연사", heavytank: "느리지만 전면 장갑이 두껍고 한 방이 크다", missiletank: "거리를 두고 미사일 4발 일제 사격",
  aa: "연사 대공포 + 미사일", sniperbot: "멀리서 충전 저격 — 빛줄기가 보이면 피하라", shieldbot: "정면 방패로 피해 대부분 차단 — 뒤나 옆을 노려라", mortarbot: "포격 경고 원 뒤 곡사 포탄",
  frigate: "균형형 전투함", destroyer: "빠르게 돌며 어뢰형 미사일 연사", cruiser: "포탑 다수 + 미사일", carrier: "자폭·소형 드론을 계속 띄운다", flagship: "주포 빔 · 근접 방공 · 두꺼운 장갑",
};
// 로봇 겉모습 배율 (판정 반경·지면 높이는 그대로). 3배
const ROBOT_VIS = 3;
const VT = {   // 전차 변형
  tank: {},
  lighttank: { S: 0.8, speed: 8, turn: 1.6, hp: 0.55, color: 0x8a7a48, burst: 3, dmg: 8, cool: 2.2, score: 200 },
  heavytank: { S: 1.3, speed: 2.6, turn: 0.5, hp: 2.4, color: 0x3a3f46, dmg: 34, cool: 3.8, front: 0.35, score: 450 },
  missiletank: { S: 1.0, speed: 3.6, hp: 0.9, color: 0x584a6a, salvo: 4, cool: 9, score: 350, range: 150 },
};
const VR = {   // 두 발 보행 로봇 변형
  aa: {},
  sniperbot: { hp: 0.8, color: 0x3d5a4a, snipe: true, range: 175, score: 350 },
  shieldbot: { hp: 1.5, color: 0x4a4a62, shield: true, score: 350 },
  mortarbot: { hp: 1.1, color: 0x6a5a3a, mortar: true, range: 160, score: 350 },
};
const VS = {   // 함선 변형 (big: 큰 선체)
  frigate: {},
  destroyer: { L: 0.8, speed: 2.2, hp: 0.7, slots: 2, torp: true, score: 650 },
  cruiser: {},
  carrier: { big: true, L: 1.1, hp: 1.2, slots: 2, carrier: true, score: 1600 },
  flagship: { big: true, L: 1.45, hp: 2.6, slots: 7, beam: true, pd: true, armor: 0.45, score: 2500 },
};

const RUSTY = { mech: 1, titan: 1, frigate: 1, destroyer: 1, cruiser: 1, carrier: 1, flagship: 1 };   // 어둡고 녹슨 외피를 입는 유닛 (거대로봇 · 전투함)
export class Units {
  constructor(combat) {
    this.c = combat; this.w = combat.w; this.s = combat.s;
    this.list = []; this.debris = [];
    this.tac = new Tactics(this);   // 0.5초마다 한 번 판단 (unittactics.js)
  }

  // type: tank | aa | frigate | cruiser | mech | titan | siege
  // o: { pos, name, hp(배율), scale, home, boss, rank, team(기본 1, siege 는 0),
  //      march: [점...] (V3·[x,z]·{x,z}) — 경로를 따라 걷는다, target: 액터 — 경로 끝에서 다가가 큰 피해(dmg, 기본 최대 체력 34%/찍기),
  //      onReach(root, target), escort: m(siege: 플레이어가 이 거리 안에 있어야 전진), speed(배율), yaw }
  // 행진 상태: root.march = { eta(초), progress(0..1), remaining(m), reached, done, halted, text("로봇 도달까지 N초") }
  spawn(type, o = {}) {
    const base = BASE[type] || type;
    // 거대로봇·거신·공성기·전투함은 가까이 나타나지 않는다(중·원거리에서 등장)
    if (FAR[type] && o.pos && !o.near && this.c.farFrom) { o = Object.assign({}, o, { pos: this.c.farFrom(o.pos.clone(), FAR[type]) }); if (o.home && !o.march) o.home = o.pos; }
    // 허공이 있는 맵: 지상 유닛은 가까운 땅으로 옮기고, 함선은 땅 높이보다 아래에 놓지 않는다
    if (o.pos && this.w.offLand(o.pos.x, o.pos.z)) {
      const w = this.w, q = w.nearLand(o.pos.x, o.pos.z);
      if (q) { const p = o.pos.clone(), same = o.home === o.pos; if (SHIP[base] || SHIP[type]) p.y = Math.max(p.y, w.h(q.x, q.z) + 30); else p.set(q.x, w.h(q.x, q.z), q.z); o = Object.assign({}, o, { pos: p }); if (same) o.home = p; }
    }
    // 계급: 포인트 색(o.tc)과 내구도·화력·조준 배율
    const rk = rankStats(o.rank !== undefined ? clampRank(o.rank) : rollRank(this.c.level, base));
    const ail = this.c.s.cfg.faction === "ail";
    const nm = o.name || (ail ? AIL_NAME[type] : UNIT_NAME[type]);
    o = Object.assign({}, o, { rk, tc: rk.color, hp: (o.hp || 1) * rk.hp, name: type === "siege" ? nm : `${rk.name} ${nm}` });
    const u = MAKE[type](this, o);
    if (ail) tintAil(u.group);
    if (this.c.s.cfg.faction) decorateUnit(u, base, this.c.s.cfg.faction);
    if (u.relink) u.relink();
    // 같은 재질 + 같이 움직이는 부품끼리 합쳐 그리기 호출을 줄인다 (움직이는 노드 = 모든 그룹)
    if (u.merge) u.merge();
    else { const L = []; u.group.traverse((q) => { if (!q.isMesh) L.push(q); }); u.group.userData.anim = L; mergeStatic(u.group); }
    if (RUSTY[type] || RUSTY[base]) u.group.userData.rust = true;   // 거대로봇·전투함: 어둡고 녹슨 외피 (toon.js — 장면에 들어올 때 입힌다)
    u.rk = rk; u.root.rk = rk; for (const p of u.parts) p.rk = rk;
    u.type = type; u.t = Math.random() * 10; u.cool = {};
    this.list.push(u);
    // 처음 보는 종류: 특징을 전투 기록에 한 줄 (판마다 한 번)
    const seen = this.seen || (this.seen = new Set());
    if (UNIT_INFO[type] && !seen.has(type) && type !== "siege" && this.c.s.hud) { seen.add(type); this.c.s.hud.feed(`신규 적 · ${UNIT_NAME[type]} — ${UNIT_INFO[type]}`, "#ffb02e"); }
    return u.root;
  }

  // 무작위 변형: "tank" | "robot" | "ship" | "bigship"
  pickKind(cls) {
    const L = { tank: ["tank", "tank", "lighttank", "heavytank", "missiletank"], robot: ["aa", "sniperbot", "shieldbot", "mortarbot"], ship: ["frigate", "destroyer", "destroyer"], bigship: ["cruiser", "carrier", "flagship"] }[cls] || [cls];
    return L[Math.floor(Math.random() * L.length)];
  }

  // 평평하고 비어 있는 지상 자리 (x,z 주변 rad 안)
  groundSpot(x, z, rad = 40, need = 6, rnd = Math.random) {   // rnd: 씨앗 난수를 주면 협동에서 모두 같은 자리
    const w = this.w, p = new V3();
    let fb = null, fbN = 0;   // 다 실패하면: 땅 위이고 머리 위가 비어 있던 자리 중 덜 기운 곳 (없으면 처음 자리) — 멀리 엉뚱한 곳(암반 속)에 놓지 않게
    for (let i = 0; i < 60; i++) {
      const a = rnd() * 6.283, r = i ? rnd() * rad * (1 + i / 30) : 0;
      p.set(clamp(x + Math.cos(a) * r, -w.size + 20, w.size - 20), 0, clamp(z + Math.sin(a) * r, -w.size + 20, w.size - 20));
      if (w.def.land && (i < 56 || !w.def.indoor) && !w.def.land(p.x, p.z)) continue;   // 섬 맵: 틈 위는 건너뛴다
      p.y = w.h(p.x, p.z);
      if (w.waterY !== undefined && p.y <= w.waterY + 0.6) continue;   // 물속에는 지상 유닛을 놓지 않는다
      let flat = 0;
      for (let k = 0; k < 6; k++) if (Math.abs(w.h(p.x + Math.cos(k * 1.047) * need, p.z + Math.sin(k * 1.047) * need) - p.y) <= 2.2) flat++;
      _a.copy(p); _a.y += need * 0.8 + 1;
      const sunk = !!w.col.solidAt(_c.set(p.x, p.y + 0.8, p.z), 0.2);   /* 낮은 승강장·단 속에 발이 묻히는 자리는 건너뛴다 */
      if (flat === 6 && !sunk && !w.col.blocked(_a, need * 0.7)) return p;
      if (flat > fbN && !sunk && (!w.def.land || w.def.land(p.x, p.z)) && !w.col.blocked(_a.set(p.x, p.y + 3, p.z), 1.5)) { fbN = flat; fb = p.clone(); }
    }
    const wet = (px, pz) => w.waterY !== undefined && w.h(px, pz) <= w.waterY + 0.6;
    if (fb && !wet(fb.x, fb.z)) return p.copy(fb);
    if (wet(x, z) || fb) {   // 둘레가 온통 물: 가까운 뭍을 바깥으로 훑어 찾는다 (물속에 놓지 않는다)
      for (let r = 30; r <= 420; r += 20) for (let k = 0; k < 14; k++) {
        const a = (k / 14) * 6.283 + r * 0.31, qx = clamp(x + Math.cos(a) * r, -w.size + 20, w.size - 20), qz = clamp(z + Math.sin(a) * r, -w.size + 20, w.size - 20);
        if ((w.def.land && !w.def.land(qx, qz)) || wet(qx, qz)) continue;
        p.set(qx, w.h(qx, qz), qz); if (!w.col.blocked(_a.set(qx, p.y + need * 0.8 + 1, qz), need * 0.7)) return p;
      }
    }
    if (fb) return p.copy(fb);
    if (w.offLand(x, z)) { const q = w.nearLand(x, z); if (q) { x = q.x; z = q.z; } }   // 허공: 가장 가까운 땅으로
    p.set(x, w.h(x, z), z);
    return p;
  }

  // 몸체 충돌 상자에 주인을 붙인다: 그 상자에 맞은 탄·미사일은 주인 액터에게 피해를 준다
  own(cols, a) { for (const c of cols) c.owner = a; }

  actor(u, name, radius, hp, extra = {}) {
    const a = this.c.addProp(new THREE.Object3D(), Object.assign({ name, team: 1, radius, hp, maxHp: hp, static: true, unit: u }, extra));
    return a;
  }

  // 사거리 안에서 가장 가까운 적 (플레이어·드론)
  pick(u, from, range) {
    let best = null, bd = range;
    for (const o of this.c.actors) {
      if (!o.alive || o.static || !o.targetable || !this.c.hostile(u.root, o)) continue;
      const d = o.pos.distanceTo(from);
      if (d < bd) { bd = d; best = o; }
    }
    return best;
  }
  laser(u, from, dir, dmg, color, speed) {
    const c = this.c;
    if (u.cut) return;
    c.fireLaser(u.root, from, dir, dmg * u.rk.dmg, color, speed);
    c.fx.muzzle(from, dir, color, 2.4);
    c.snd.play("elaser", c.volAt(from) * 0.9, c.panAt(from), 0.7);
  }
  // 조준: from → 목표 예상 위치. 흩어짐 포함한 발사 방향을 out 에
  aim(from, t, speed, spread, out, u) {
    this.c._lead(from, t, speed, out).sub(from).normalize();
    spread *= (u ? u.rk.aim * (u.aimK || 1) : 1) * (1 + (1 - this.c.diff.aim) * 1.5);
    out.x += (Math.random() - 0.5) * spread; out.y += (Math.random() - 0.5) * spread; out.z += (Math.random() - 0.5) * spread;
    return out.normalize();
  }
  clear(from, t, u) { return this.w.col.visible(from, t.pos, 2, u || null); }   // 자기 몸체에는 가리지 않는다

  // 지상 이동: 목표점으로 몸을 돌리고 전진. 앞이 막히거나 턱이 높으면 다른 목표를 잡는다
  walk(u, dt, speed, turnRate, reach, probe) {
    if (u.hold !== undefined) return this.tac._hold(u, dt, probe);
    speed *= u.mvK || 1;   // 다리·궤도가 부서진 보스 (hitzones.js)
    const g = u.group, w = this.w;
    if (!u.goal || Math.hypot(u.goal.x - g.position.x, u.goal.z - g.position.z) < reach || u.stuck > 1.6 || (u.goalT -= dt) < 0) {
      const t = u.target, h = u.home;
      const cx = t && Math.random() < 0.6 ? (t.pos.x + h.x) / 2 : h.x, cz = t && Math.random() < 0.6 ? (t.pos.z + h.z) / 2 : h.z, a = Math.random() * 6.283, r = 10 + Math.random() * u.roam;
      u.goal = new V3(clamp(cx + Math.cos(a) * r, -w.size + 15, w.size - 15), 0, clamp(cz + Math.sin(a) * r, -w.size + 15, w.size - 15));
      u.stuck = 0; u.goalT = 14;
    }
    const want = Math.atan2(-(u.goal.x - g.position.x), -(u.goal.z - g.position.z));
    u.yaw = easeTurn(u, "yr", u.yaw, want, turnRate, dt, 4);
    g.rotation.y = u.yaw;
    const go = speed <= 0 || Math.abs(wrap(want - u.yaw)) > 0.9 ? 0 : speed;
    speed = u.vs = (u.vs || 0) + clamp(go - (u.vs || 0), -7 * dt, 4 * dt);   // 서서히 출발하고 멈춘다
    if (Math.abs(speed) < 0.05) { u.mx = u.mz = 0; return 0; }
    const fx = -Math.sin(u.yaw), fz = -Math.cos(u.yaw); u.mx = fx * speed; u.mz = fz * speed;
    const nx = g.position.x + fx * speed * dt, nz = g.position.z + fz * speed * dt;
    const gy = w.h(nx, nz);
    _a.set(nx + fx * probe, gy + probe * 0.9 + 1, nz + fz * probe);
    w.col.skip = this.tac.boss(u) ? null : u; const hitB = w.col.blocked(_a, probe * 0.45); w.col.skip = null;   // 제 몸체 상자는 무시 (중전차는 제 상자에 걸려 영영 못 움직였다). 보스는 bossbrain 이 옮기므로 예전 그대로
    if (Math.abs(gy - g.position.y) > probe * 0.25 + 0.4 || hitB || (w.offLand(nx, nz) && !w.offLand(g.position.x, g.position.z))) { u.stuck += dt; u.vs = u.mx = u.mz = 0; return 0; }
    g.position.set(nx, gy, nz); u.stuck = Math.max(0, u.stuck - dt * 0.5);
    return speed;
  }

  // 떨어져 나간 조각
  chunk(obj, vel, spin = 2) {
    obj.updateWorldMatrix(true, false);
    const p = new V3(), q = new THREE.Quaternion(), sc = new V3();
    obj.matrixWorld.decompose(p, q, sc);
    obj.removeFromParent();
    obj.position.copy(p); obj.quaternion.copy(q); obj.scale.copy(sc);
    this.w.scene.add(obj);
    this.debris.push({ obj, vel: vel.clone(), ax: new V3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(), spin, life: 9, down: false });
  }
  boom(pos, k = 1) { this.c.fx.explosion(pos, k); this.c.snd.play("explode", this.c.volAt(pos) * (0.5 + k * 0.15), this.c.panAt(pos)); this.c._blast(pos, k); }

  update(dt) {
    const c = this.c;
    this.tac.update(dt);
    for (const u of this.list) {
      u.t += dt;
      u.cut = !!this.s.mode.cut;
      for (const k in u.cool) u.cool[k] -= dt * (u.cdK || 1);
      if (u.tac && u.tac.on && u.tac.fireK !== 1 && u.cool.gun > 0) u.cool.gun -= dt * (u.tac.fireK - 1);   // 엄호 조는 조금 빨리, 다가가는 조는 조금 느리게 쏜다
      if (!u.root.alive && !u.dead) { u.dead = true; u.deadT = 0; for (const p of u.parts) if (p.alive) c.kill(p, null); if (u.onDeath) u.onDeath(); }
      if (u.dead) { u.deadT += dt; if (u._sv && u._sv.d > 0) { const v = u._sv, m = Math.min(v.d, dt * (0.6 + v.d)), p = u.group.position; v.d -= m; p.x += v.x * m; p.z += v.z * m; p.y = this.w.h(p.x, p.z); } if (u.dying) u.dying(dt); continue; }
      if (!u.root.targetable) continue;
      if ((u.think = (u.think || 0) - dt) <= 0) { u.think = 0.35; u.target = u.pickTarget ? u.pickTarget() : this.pick(u, u.root.pos, u.range); }
      // 공정한 사선: 움직이는 표적(플레이어·드론)은 실제로 보일 때만 겨눈다 (벽·천장 너머로 쏘지 않게, 0.25초 캐시 · fairfire.js)
      { const t = u.target; if (t && t.alive && !t.static && !seen(c, u.root, t, u.root.pos, u)) u.target = null; }
      u.update(dt);
    }
    for (let i = this.debris.length - 1; i >= 0; i--) {
      const d = this.debris[i];
      d.life -= dt;
      if (!d.down) {
        d.vel.y -= 16 * dt; d.obj.position.addScaledVector(d.vel, dt); d.obj.rotateOnAxis(d.ax, d.spin * dt);
        const gy = this.w.h(d.obj.position.x, d.obj.position.z);
        if (d.obj.position.y < gy + 0.4) { d.obj.position.y = gy + 0.4; d.down = true; c.fx.explosion(d.obj.position, 0.7); c.fx.smoke(d.obj.position, 1.6, 2, 0.12, 1.5); }
      } else if (Math.random() < dt * 3) c.fx.smoke(d.obj.position, 0.9, 1.6, 0.1, 0.6);
      if (d.life <= 0) { this.w.scene.remove(d.obj); this.debris.splice(i, 1); }
    }
    if (this.tfx) this.tfx.update(dt);
  }

  dispose() {
    for (const u of this.list) this.w.scene.remove(u.group);
    for (const d of this.debris) this.w.scene.remove(d.obj);
    if (this.tfx) { this.tfx.dispose(); this.tfx = null; }
  }
}

// ── 전차 ──────────────────────────────────────────────────
function makeTank(U, o, vk = "tank") {
  const V = VT[vk] || {}, S = (o.scale || 1) * (V.S || 1), w = U.w, g = new THREE.Group(), BC = foe(U, o, vk, V.color || 0x4a5a3a), body = lam(BC), dark = lam(0x23272f), red = glow(o.tc);
  const p = U.groundSpot(o.pos ? o.pos.x : 0, o.pos ? o.pos.z : 0, 30, 5 * S);
  g.position.copy(p); g.scale.setScalar(S * ROBOT_VIS); w.scene.add(g);
  // ── 모델: 궤도(알약 꼴 띠·보기륜·기동륜) + 경사 전면 장갑 차체 + 쐐기 포탑 + 방열 덮개·제퇴기 달린 주포 ──
  const { B, C, T, P, L, R } = K1;
  const steel = lamMix(0x5c636e, BC, 0.3), rub = lam(0x15181e), lite = lamMix(BC, 0xfff0d8, 0.25), hz = lam(0xd9a21c), lamp = glow(0xfff0c0, 2), eye = glow(o.tc, 2.2);
  const TM = { rub, steel, dark, trim: steel, body };
  for (const x of [-1, 1]) {
    trackRun(K1, TM, g, x * 1.75, 0.8, 6.2, 1.1, 0, 6, x);
    B(g, 0.95, 0.1, 5.7, body, x * 1.78, 1.2, 0.05);                                                   // 흙받이
    for (let i = 0; i < 4; i++) B(g, 0.1, 0.5, 1.28, i % 2 ? lite : body, x * 2.2, 0.98, -1.95 + i * 1.32);   // 치마 장갑 (판마다 톤이 다르다)
    B(g, 0.5, 0.26, 1.3, dark, x * 1.72, 1.4, 1.3); B(g, 0.4, 0.2, 0.7, steel, x * 1.72, 1.36, -0.6);    // 공구함
    B(g, 0.34, 0.2, 0.1, lamp, x * 1.3, 1.62, -2.56, -0.42);                                           // 전조등
    L(g, [[0.13, 0], [0.15, 0.4], [0.2, 0.44], [0.2, 0.62], [0.12, 0.62]], steel, x * 1.1, 1.7, 2.85, 0, Math.PI, 0, 8);   // 배기구
  }
  P(g, [[-3.0, 0.78], [-2.62, 1.5], [2.75, 1.5], [2.95, 1.1], [2.95, 0.6], [-2.6, 0.48]], 2.9, dark, 0, 0, 0, 0, 0, 0, 0.06);           // 아래 차체
  P(g, [[-2.98, 1.4], [-1.55, 1.98], [2.5, 1.98], [2.92, 1.62], [2.92, 1.4]], 3.9, body, 0, 0, 0, 0, 0, 0, 0.08);                       // 윗 차체 (경사 전면)
  B(g, 3.3, 0.12, 0.1, red, 0, 1.3, -2.99, -0.5);                                                       // 계급 색 띠
  B(g, 2.2, 0.08, 0.5, lite, 0, 1.75, -2.15, -0.39);                                                    // 전면 덧장갑
  for (const x of [-1, 1]) B(g, 0.2, 0.3, 0.3, steel, x * 0.9, 0.75, -3.05);                            // 견인 고리
  B(g, 2.5, 0.06, 1.4, dark, 0, 2.0, 1.95); for (let i = 0; i < 4; i++) B(g, 2.3, 0.07, 0.16, steel, 0, 2.03, 1.5 + i * 0.3);   // 엔진 덮개 살
  B(g, 2.6, 0.5, 0.12, dark, 0, 1.3, 2.96); B(g, 2.4, 0.1, 0.14, hz, 0, 1.62, 2.94);
  const tur = grp(g, 0, 2.0, 0.2);
  C(tur, 1.18, 1.24, 0.2, dark, 0, 0.06, 0, 0, 0, 0, 14);
  T(tur, 2.5, 3.0, 1.9, 2.0, 0.85, body, 0, 0.56, 0, 0, 0, 0, 0.26);
  for (const x of [-1, 1]) {
    B(tur, 0.16, 0.56, 1.9, lite, x * 1.2, 0.5, 0.25, 0, 0, x * 0.34);                                  // 포탑 옆 덧장갑
    for (let i = 0; i < 3; i++) C(tur, 0.07, 0.07, 0.34, rub, x * 1.12, 0.92, -0.75 + i * 0.17, HP - 0.5, 0, 0, 6);   // 연막탄
  }
  B(tur, 1.9, 0.6, 0.9, dark, 0, 0.46, 1.75); for (let i = 0; i < 3; i++) B(tur, 2.0, 0.06, 0.96, steel, 0, 0.26 + i * 0.2, 1.75);   // 뒤 바구니
  C(tur, 0.4, 0.44, 0.3, steel, -0.5, 1.08, 0.45); C(tur, 0.34, 0.34, 0.07, dark, -0.5, 1.26, 0.45);   // 해치
  B(tur, 0.5, 0.36, 0.5, dark, 0.55, 1.14, -0.05); B(tur, 0.3, 0.16, 0.06, eye, 0.55, 1.16, -0.31);       // 조준 센서
  R(tur, [-0.85, 0.95, 1.2], [-0.95, 2.7, 1.5], 0.03, rub, 4); B(tur, 0.08, 0.08, 0.08, eye, -0.95, 2.73, 1.5);   // 안테나
  const gun = grp(tur, 0, 0.5, -1.3);
  T(gun, 1.2, 0.8, 0.8, 0.56, 0.7, dark, 0, 0, 0.1, -HP, 0, 0);                                          // 포 방순
  K1.gun(gun, 0.165, 4.1, rub, 0, 0, -0.1);
  if (modelHigh()) hiTank(K1, g, tur, gun, o, vk);   // 볼트 줄·견인 케이블·연료통·장갑 타일 (높음)
  const hit = grp(g), hitC = w.rider(hit, [[0, 1.2 * S, 0, 1.9 * S, 1.2 * S, 2.9 * S]], "enemy");
  const u = { group: g, parts: [], yaw: Math.random() * 6.28, home: p.clone(), roam: 35, range: 95, stuck: 0, goalT: 0, ty: 0, tp: 0 };
  u.root = U.actor(u, o.name || "전차", 2.9 * S, 300 * S * (o.hp || 1) * (V.hp || 1), { score: V.score || 250, cutR: 13 * S });
  U.own(hitC, u.root);
  if (V.range) u.range = V.range;
  if (V.salvo) {   // 미사일 전차: 포 대신 기울인 4연장 발사기 (발사관 안이 계급 색으로 빛난다)
    gun.visible = false; const LA = grp(tur, 0, 1.1, 0.1); T(LA, 2.0, 1.7, 1.9, 1.5, 0.95, dark, 0, 0, 0); B(LA, 2.1, 0.12, 1.2, steel, 0, 0.5, 0.1);
    for (let i = 0; i < 4; i++) { const tx = -0.6 + (i % 2) * 1.2, ty = Math.floor(i / 2) * 0.38 - 0.2; C(LA, 0.2, 0.2, 0.3, steel, tx, ty, -0.8, HP, 0, 0, 10); C(LA, 0.15, 0.15, 0.08, glow(o.tc, 1.6), tx, ty, -0.94, HP, 0, 0, 8); }
    for (const x of [-1, 1]) B(LA, 0.2, 0.5, 1.0, steel, x * 1.05, -0.3, 0.2);
    u.launcher = LA;
  }
  if (V.front) { const pl = lamMix(0x4a4e56, BC, 0.5); T(g, 3.9, 0.5, 3.7, 0.3, 1.35, pl, 0, 1.2, -3.12); for (const x of [-1, 0, 1]) B(g, 0.9, 0.5, 0.14, steel, x * 1.15, 1.25, -3.4); T(tur, 2.8, 0.4, 2.4, 0.26, 1.0, pl, 0, 0.55, -1.62, -0.3); for (const x of [-1, 1]) B(tur, 0.3, 0.9, 2.4, pl, x * 1.42, 0.5, 0.1, 0, 0, x * 0.34); }   // 중전차: 앞·옆 증가장갑
  if (vk === "lighttank") { B(tur, 0.5, 0.3, 0.8, dark, 0.55, 1.0, -0.6); K1.gun(tur, 0.07, 1.6, rub, 0.55, 1.0, -0.9); C(tur, 0.5, 0.5, 0.1, steel, 0.2, 1.35, 0.9, 0.5, 0, 0, 10); }   // 경전차: 동축 기관포 + 레이더 접시
  const muzzle = new V3();
  u.update = (dt) => {
    U.tac.drive(u, dt, V.speed || 4.5, V.turn || 0.8, 7, 3.2 * S);   // 교전 중: 전술 자리로 (아니면 예전 순찰 U.walk)
    if (V.front) {   // 정면에서 맞으면 장갑이 대부분 막는다
      const me = U.c.player; if (me) { _a.copy(me.pos).sub(g.position); const f = -Math.sin(u.yaw) * _a.x - Math.cos(u.yaw) * _a.z; u.root.armor = f > _a.length() * 0.5 ? V.front : 1; }
    }
    rockBody(u, w, dt, 6.4 * S, 4.2 * S);
    u.rec = decay(u.rec || 0, dt, 4.5); gun.position.z = -1.3 + u.rec * 0.85;   // 주포가 물러났다 제자리로
    u.root.pos.copy(g.position); u.root.pos.y += 1.5 * S;
    const t = u.target;
    if (!t) { u.ty = easeTurn(u, "tyr", u.ty, Math.sin(u.t * 0.31) * 0.9, 0.5, dt, 2); u.tp += (0.04 - u.tp) * Math.min(1, dt * 1.5); tur.rotation.y = u.ty; gun.rotation.x = u.tp; }   // 순찰: 포탑이 좌우를 살핀다
    if (t) {
      _a.copy(t.pos).sub(u.root.pos);
      u.ty = easeTurn(u, "tyr", u.ty, Math.atan2(-_a.x, -_a.z) - u.yaw, 1.4, dt, 12); u.tp += (clamp(Math.atan2(_a.y, Math.hypot(_a.x, _a.z)), -0.1, 1.0) - u.tp) * Math.min(1, dt * 7);
      tur.rotation.y = u.ty; gun.rotation.x = u.tp;
      if (!(u.cool.gun > 0) && Math.abs(wrap(Math.atan2(-_a.x, -_a.z) - u.yaw - u.ty)) < 0.1) {
        gun.updateWorldMatrix(true, false); muzzle.set(0, 0, -4.2).applyMatrix4(gun.matrixWorld);
        if (V.salvo) {   // 미사일 전차: 4발 일제 사격 (포 대신)
          if (!u.cut) { u.launcher.updateWorldMatrix(true, false); for (let i = 0; i < V.salvo; i++) { muzzle.set(-0.6 + (i % 2) * 1.2, 0.4, -0.9).applyMatrix4(u.launcher.matrixWorld); U.c.fireMissile(u.root, muzzle, _b.set(0, 0.6, 0).addScaledVector(_a.clone().normalize(), 1).normalize(), t, 24); } }
          u.cool.gun = V.cool;
        } else if (U.clear(muzzle, t, u)) {
          const n = V.burst || 1;
          u.burstN = u.burstN > 0 ? u.burstN - 1 : n - 1;
          u.cool.gun = u.burstN > 0 ? 0.22 : (V.cool || 2.6);
          U.laser(u, muzzle, U.aim(muzzle, t, 75, V.burst ? 0.05 : 0.03, _b, u), V.dmg || 20, vk === "heavytank" ? 0xff7a2a : 0xffb84a, vk === "heavytank" ? 60 : 75);
          U.c.fx.flash(muzzle, 0xffd9a0, vk === "heavytank" ? 3.4 : 2.2, 0.15);
          u.rec = V.burst ? 0.5 : 1; kickBody(u, u.ty, V.burst ? 0.2 : vk === "heavytank" ? 0.6 : 0.5);
        }
      }
    }
  };
  u.onDeath = () => { U.chunk(tur, new V3((Math.random() - 0.5) * 6, 13, (Math.random() - 0.5) * 6), 3); { const bm = BURNT(); g.traverse((m) => { if (m.isMesh && m.material.color) m.material = bm; }); } };
  u.dying = (dt) => { if (u.deadT < 14 && Math.random() < dt * 5) U.c.fx.smoke(_a.copy(g.position).setY(g.position.y + 1.6), 1.2, 2, 0.1, 0.8); };
  return u;
}

// ── 대공 로봇 (두 발 보행) ─────────────────────────────────
function makeAA(U, o, vk = "aa") {
  const V = VR[vk] || {}, S = o.scale || 1, w = U.w, g = new THREE.Group(), BC = foe(U, o, vk, V.color || 0x55607a), body = lam(BC), dark = lam(0x22262e), eye = glow(o.tc);
  const p = U.groundSpot(o.pos ? o.pos.x : 0, o.pos ? o.pos.z : 0, 30, 4 * S);
  g.position.copy(p); g.scale.setScalar(S * ROBOT_VIS); w.scene.add(g);
  // ── 모델: 골반 축 → 허벅지(겉 장갑·유압 실린더) → 무릎 축 → 정강이 → 발 / 쐐기꼴 몸통(눈 = 가는 발광 틈) + 어깨 축 + 포 포드 + 미사일 함 ──
  const { B, C, T, P, L, R, Sp, Pi } = K1;
  const steel = lam(0x3a404c), metal = lamMix(0x6a717d, BC, 0.35), rub = lam(0x15181e), hz = lam(0xd9a21c), lite = lamMix(BC, 0xfff0d8, 0.25);
  const hip = grp(g, 0, 3.6, 0);
  C(hip, 0.34, 0.34, 2.5, metal, 0, 0, 0, 0, 0, HP, 12);
  T(hip, 1.3, 1.3, 1.9, 1.7, 0.9, dark, 0, -0.3, 0); B(hip, 0.9, 0.55, 0.3, body, 0, -0.35, -0.82, 0.2);
  const legs = [-1, 1].map((sx) => {
    const th = grp(hip, sx * 1.3, 0, 0);
    C(th, 0.52, 0.52, 0.82, metal, 0, 0, 0, 0, 0, HP, 12); C(th, 0.22, 0.22, 0.9, rub, 0, 0, 0, 0, 0, HP, 8);
    T(th, 0.6, 0.75, 0.85, 1.05, 2.0, dark, 0, -1.0, 0);
    B(th, 0.92, 1.3, 0.2, body, 0, -0.9, -0.56, 0.08); B(th, 0.16, 1.4, 0.95, lite, sx * 0.46, -0.9, 0);
    Pi(th, [-sx * 0.3, -0.3, 0.5], [-sx * 0.3, -1.9, 0.4], 0.12, steel, metal);
    const kn = grp(th, 0, -2.0, 0);
    C(kn, 0.42, 0.42, 0.86, metal, 0, 0, 0, 0, 0, HP, 12); C(kn, 0.17, 0.17, 0.93, eye, 0, 0, 0, 0, 0, HP, 8);
    T(kn, 0.45, 0.55, 0.72, 0.85, 1.7, body, 0, -0.85, 0.12);
    B(kn, 0.82, 0.62, 0.24, lite, 0, -0.2, -0.42, -0.15);
    Pi(kn, [0, -0.3, 0.55], [0, -1.5, 0.42], 0.1, steel, metal);
    Sp(kn, 0.3, metal, 0, -1.6, 0.05, 8);
    const ft = grp(kn, 0, -1.6, 0.05);   // 발목: 발바닥이 땅과 나란하게
    T(ft, 1.05, 1.9, 0.7, 1.1, 0.34, dark, 0, -0.16, -0.25);
    for (const tx of [-0.32, 0.32]) B(ft, 0.3, 0.24, 0.7, steel, tx, -0.2, -1.3);
    B(ft, 0.44, 0.24, 0.5, steel, 0, -0.2, 0.75);
    return { th, kn, ft, sx };
  });
  const top = grp(hip, 0, 0.3, 0);
  C(top, 0.9, 1.0, 0.3, metal, 0, 0.02, 0, 0, 0, 0, 12);
  P(top, [[-1.3, 0.2], [-1.5, 0.95], [-0.95, 1.7], [0.95, 1.78], [1.35, 1.25], [1.35, 0.2]], 2.5, body, 0, 0, 0, 0, 0, 0, 0.08);
  B(top, 2.7, 0.3, 2.5, dark, 0, 0.14, 0.02);
  B(top, 1.9, 0.46, 0.12, dark, 0, 0.6, -1.4, -0.26); B(top, 1.5, 0.18, 0.1, eye, 0, 0.62, -1.46, -0.26);   // 눈: 가는 발광 틈
  B(top, 1.9, 0.72, 0.08, lite, 0, 1.33, -1.26, 0.63);                                                    // 이마 덧장갑
  C(top, 0.36, 0.4, 0.3, steel, -0.65, 1.88, -0.2, 0, 0, 0, 10); Sp(top, 0.32, metal, -0.65, 2.02, -0.2, 10); B(top, 0.3, 0.12, 0.06, eye, -0.65, 2.04, -0.5);   // 센서 돔
  R(top, [0.9, 1.75, 0.7], [1.0, 3.5, 0.95], 0.035, rub, 4); B(top, 0.1, 0.1, 0.1, eye, 1.0, 3.53, 0.95);
  K1.V(top, 1.6, 0.8, 4, dark, metal, 0, 0.9, 1.38);
  for (const sx of [-1, 1]) { L(top, [[0.16, 0], [0.2, 0.4], [0.26, 0.45], [0.26, 0.6], [0.15, 0.6]], steel, sx * 0.7, 1.5, 1.25, 0, Math.PI, 0, 8); B(top, 0.3, 1.0, 1.7, lite, sx * 1.34, 0.85, 0); }
  C(top, 0.4, 0.4, 3.3, metal, 0, 0.9, 0, 0, 0, HP, 12);
  const pods = [-1, 1].map((sx) => {
    const pd = grp(top, sx * 1.9, 0.9, 0);
    T(pd, 0.85, 1.5, 0.7, 1.2, 0.9, dark, 0, 0, 0.05); B(pd, 0.9, 0.14, 1.1, metal, 0, 0.5, 0.1);
    C(pd, 0.34, 0.34, 0.5, steel, 0, -0.05, 0.9, HP, 0, 0, 10); B(pd, 0.05, 0.12, 1.0, hz, sx * 0.44, 0.25, 0.05);
    B(pd, 0.5, 0.72, 0.5, steel, 0, 0, -0.75);
    for (const y of [-0.2, 0.2]) K1.gun(pd, 0.085, 2.5, rub, 0, y, -0.45);
    return pd;
  });
  const rack = grp(top, 0, 1.9, 0.5);
  T(rack, 1.7, 1.3, 1.6, 1.1, 0.6, dark, 0, 0, 0);
  for (let k = 0; k < 4; k++) { C(rack, 0.16, 0.16, 0.08, metal, -0.55 + k * 0.37, 0.32, 0, 0, 0, 0, 8); C(rack, 0.1, 0.1, 0.06, glow(o.tc, 1.4), -0.55 + k * 0.37, 0.02, -0.66, HP, 0, 0, 6); }
  if (modelHigh()) hiWalker(K1, top, hip, o, V);   // 관절 볼트·방열판·종류별 장비 (높음)
  const hit = grp(g), hitC = w.rider(hit, [[0, 4.4 * S, 0, 1.5 * S, 1.1 * S, 1.4 * S]], "enemy");
  const u = { group: g, parts: [], yaw: Math.random() * 6.28, home: p.clone(), roam: 30, range: 110, stuck: 0, goalT: 0, ty: 0, ph: 0, burst: 0 };
  u.root = U.actor(u, o.name || "대공 로봇", 2.5 * S, 230 * S * (o.hp || 1) * (V.hp || 1), { score: V.score || 250, cutR: 14 * S });
  U.own(hitC, u.root);
  if (V.range) u.range = V.range;
  let shieldM = null;
  if (V.shield) {   // 방패 로봇: 몸 앞에 덧댄 보호판 (앞에서 쏘면 거의 안 박힌다)
    shieldM = { dir: new V3(0, 0, -1), k: null };
  }
  if (V.shield) for (const sx of [-1, 1]) { B(top, 0.2, 0.2, 1.1, metal, sx * 1.0, 0.9, -1.75); B(top, 0.26, 0.26, 0.12, glow(0x5ab4ff, 1.6), sx * 1.0, 0.9, -2.3); }   // 방패 투사기
  if (V.snipe) {   // 저격 로봇: 몸통을 꿰뚫는 긴 레일건 (쌍 레일 + 가속 고리 + 가운데 발광선)
    for (const pd of pods) pd.visible = false; const rail = grp(top, 0, 1.0, -0.4);
    B(rail, 0.6, 0.6, 1.8, dark); C(rail, 0.34, 0.34, 0.4, metal, 0, 0, -1.2, HP, 0, 0, 10);
    for (const y of [-0.15, 0.15]) B(rail, 0.16, 0.1, 4.6, steel, 0, y, -3.4);
    for (let i = 0; i < 4; i++) B(rail, 0.36, 0.46, 0.18, i % 2 ? metal : dark, 0, 0, -1.9 - i * 1.05);
    B(rail, 0.06, 0.1, 4.2, glow(o.tc, 1.4), 0, 0, -3.4); B(rail, 0.3, 0.44, 0.3, dark, 0, 0, -5.62);
    C(rail, 0.12, 0.12, 0.9, rub, 0.34, 0.2, -0.9, HP, 0, 0, 8);
    u.rail = rail;
  }
  if (V.mortar) {   // 포격 로봇: 굵은 곡사포 (포구 보강 테 + 받침)
    for (const pd of pods) pd.visible = false; const tube = grp(top, 0, 1.4, 0.3);
    L(tube, [[0.62, -0.1], [0.62, 0.45], [0.5, 0.5], [0.5, 1.85], [0.64, 1.9], [0.64, 2.15], [0.4, 2.15], [0.4, 1.5]], dark, 0, 0, 0, 0, 0, 0, 10, true);
    C(tube, 0.3, 0.3, 1.5, metal, 0, 0.2, 0, 0, 0, HP, 10); for (const sx of [-1, 1]) B(tube, 0.2, 0.9, 0.5, steel, sx * 0.72, 0.1, 0.1);
    tube.rotation.x = -0.6; u.tube = tube;
  }
  const mz = new V3(), beamM = V.snipe ? new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1, 6, 1, true), new THREE.MeshBasicMaterial({ color: 0xff3040, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false })) : null;
  if (beamM) { beamM.visible = false; w.scene.add(beamM); }
  const shells = [];
  u.update = (dt) => {
    // 포격 탄: 경고 원 → 낙하 → 범위 피해
    for (let i = shells.length - 1; i >= 0; i--) {
      const sh = shells[i]; sh.t -= dt;
      if (sh.t <= 0) {
        shells.splice(i, 1); U.boom(sh.p, 1.4);
        for (const a of U.c.actors) if (a.alive && a.targetable && U.c.hostile(u.root, a)) { const d = a.pos.distanceTo(sh.p); if (d < 11) U.c.damage(a, 26 * (1 - d / 13), u.root, sh.p); }
      } else if (Math.random() < dt * 8) U.c.fx.ring(sh.p, 0xff5a3a, 11, 0.3);
    }
    if (shieldM) { top.updateWorldMatrix(true, false); const e = top.matrixWorld.elements; shieldM.dir.set(-e[8], -e[9], -e[10]).normalize();   // 앞면 보호판: 막는 동안 피해가 없고, 많이 맞으면 깨진다
      if (!shieldM.k) shieldM.k = shieldSkin(u.root, { root: g, cover: 0.8, dir: shieldM.dir, hp: u.root.maxHp * 0.7 }); }
    U.tac.stride(u, dt, 3.2, 1.2, 6, 2.6 * S);
    gait(u, legs, hip, S * ROBOT_VIS, dt);
    top.rotation.x = -hip.rotation.x * 0.6; top.rotation.z = -hip.rotation.z * 0.7;   // 상체는 흔들림을 줄여 겨눈다
    pods.forEach((pd) => { pd.position.z = (pd.rec = decay(pd.rec || 0, dt, 9)) * 0.3; }); rack.position.y = 1.9 - (rack.rec = decay(rack.rec || 0, dt, 5)) * 0.25;
    if (u.rail) u.rail.position.z = -0.4 + (u.rec = decay(u.rec || 0, dt, 4)) * 0.8;
    if (u.tube) u.tube.position.y = 1.4 - (u.rec = decay(u.rec || 0, dt, 4)) * 0.45;
    u.root.pos.copy(g.position); u.root.pos.y += 4.4 * S;
    const t = u.target;
    if (!t) { u.ty = easeTurn(u, "tyr", u.ty, Math.sin(u.t * 0.43) * 0.8, 0.8, dt, 2); top.rotation.y = u.ty; u.pit = (u.pit || 0) * Math.max(0, 1 - dt * 2); for (const pd of pods) pd.rotation.x = u.pit; return; }   // 순찰: 상체가 둘레를 살핀다
    _a.copy(t.pos).sub(u.root.pos);
    const want = Math.atan2(-_a.x, -_a.z) - u.yaw, pit = clamp(Math.atan2(_a.y, Math.hypot(_a.x, _a.z)), -0.3, 1.35);
    u.ty = easeTurn(u, "tyr", u.ty, want, 2.4, dt, 12); top.rotation.y = u.ty; u.pit = (u.pit || 0) + (pit - (u.pit || 0)) * Math.min(1, dt * 8); for (const pd of pods) pd.rotation.x = u.pit;
    if (Math.abs(wrap(want - u.ty)) > 0.12) { if (beamM) beamM.visible = false; return; }
    if (V.snipe) {   // 충전 1.3초(빨간 조준선) → 강한 한 발
      u.rail.updateWorldMatrix(true, false); mz.set(0, 0, -5.8).applyMatrix4(u.rail.matrixWorld);
      if (!(u.cool.gun > 0) && U.clear(mz, t, u)) {
        u.charge = (u.charge || 0) + dt;
        beamM.visible = true; const L = mz.distanceTo(t.pos); beamM.scale.set(1, L, 1); beamM.position.copy(mz).lerp(t.pos, 0.5); beamM.lookAt(t.pos); beamM.rotateX(Math.PI / 2);
        beamM.material.opacity = 0.25 + 0.5 * Math.min(1, u.charge / 1.3);
        if (u.charge >= 1.3) { u.charge = 0; u.cool.gun = 5; beamM.visible = false; u.rec = 1; kickWalker(u, u.ty, 0.9); if (!(t.isPlayer && t.dodgeT > 0)) U.laser(u, mz, U.aim(mz, t, 220, 0.012, _b, u), 30, 0xff3040, 220); }
      } else { u.charge = 0; beamM.visible = false; }
      return;
    }
    if (V.mortar) {   // 목표 발밑에 경고 원 → 1.8초 뒤 낙하
      if (!(u.cool.gun > 0) && !u.cut) { u.cool.gun = 4.2; u.rec = 1; kickWalker(u, u.ty, 0.8); const p = t.pos.clone(); p.y = w.h(p.x, p.z) + 1; p.x += (Math.random() - 0.5) * 6; p.z += (Math.random() - 0.5) * 6; shells.push({ p, t: 1.8 }); U.c.fx.ring(p, 0xff5a3a, 11, 0.6); U.c.snd.play("warn", U.c.volAt(p) * 0.5, U.c.panAt(p)); }
      return;
    }
    if (!(u.cool.gun > 0)) {
      if (u.burst <= 0) u.burst = 6;
      const pd = pods[u.burst % 2]; pd.updateWorldMatrix(true, false); mz.set(0, 0, -3).applyMatrix4(pd.matrixWorld);
      if (U.clear(mz, t, u)) { U.laser(u, mz, U.aim(mz, t, 110, 0.05, _b, u), 5, 0xff5a3a, 110); u.burst--; u.cool.gun = u.burst > 0 ? 0.1 : 2.2; pd.rec = 1; kickWalker(u, u.ty, 0.12); } else { u.burst = 0; u.cool.gun = 0.6; }
    }
    if (!(u.cool.msl > 0) && _a.length() > 28) { u.cool.msl = 7.5; rack.rec = 1; rack.updateWorldMatrix(true, false); mz.set(0, 0.8, 0).applyMatrix4(rack.matrixWorld); if (!u.cut) U.c.fireMissile(u.root, mz, _b.set(0, 1, 0).addScaledVector(_a.normalize(), 0.6).normalize(), t, 26); }
  };
  u.onDeath = () => { for (const pd of pods) if (pd.visible) U.chunk(pd, new V3((Math.random() - 0.5) * 8, 8, (Math.random() - 0.5) * 8)); hit.visible = false; if (beamM) { beamM.visible = false; w.scene.remove(beamM); } if (shieldM && shieldM.k) shieldM.k.visible = false; };
  u.dying = (dt) => {   // 무릎이 꺾이며 앞으로 고꾸라진다
    const k = Math.min(1, u.deadT / 0.9), e = k * k;
    hip.position.y = 3.6 - 2.3 * e; hip.rotation.x = -1.1 * e; for (const l of legs) { l.th.rotation.x += (0.9 - l.th.rotation.x) * e; l.kn.rotation.x += (-1.5 - l.kn.rotation.x) * e; l.ft.rotation.x *= 1 - e; }
    if (k >= 1 && !u.fell) { u.fell = true; U.boom(_a.copy(g.position).setY(g.position.y + 1.5), 1.6); }
    if (u.deadT < 12 && Math.random() < dt * 4) U.c.fx.smoke(_a.copy(g.position).setY(g.position.y + 1.5), 1.1, 2, 0.1, 0.8);
  };
  return u;
}

// ── 공중 전투함 · 순양함 ───────────────────────────────────
// 전투함 선체: 뾰족한 이물의 압출 선체 + 용골 + 상갑판 + 함교(창문 띠) + 마스트·레이더 + 엔진 노즐 + 측면 장갑·발광선·항행등
function hullShape(pts) {
  const s = new THREE.Shape();
  pts.forEach(([x, z], i) => (i ? s.lineTo(x, -z) : s.moveTo(x, -z)));
  s.closePath();
  return s;
}
function shipSlab(g, outline, h, y, m, bevel = 0.35) {
  const geo = new THREE.ExtrudeGeometry(hullShape(outline), { depth: Math.max(0.05, h - 2 * bevel), bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1, curveSegments: 6 });
  geo.translate(0, 0, -(h - 2 * bevel) / 2); geo.rotateX(-Math.PI / 2);
  const me = skinMesh(geo, m); me.position.y = y; g.add(me); return me;
}
function shipHull(g, Lh, Wd, Ht, big, hullM, dark, trim, eng, u) {
  const W2 = Wd / 2, steel = lam(0x8a93a3), deck = lam(big ? 0x2c3342 : 0x343b4a), win = glow(0xffe0a0, 1.8), red = glow(0xff3030, 2.4), hazard = lam(0xd9a21c);
  // 주 선체 (위에서 본 외곽선: 앞이 뾰족)
  const main = [[0, -Lh * 0.64], [W2 * 0.55, -Lh * 0.48], [W2, -Lh * 0.26], [W2, Lh * 0.4], [W2 * 0.85, Lh * 0.5], [-W2 * 0.85, Lh * 0.5], [-W2, Lh * 0.4], [-W2, -Lh * 0.26], [-W2 * 0.55, -Lh * 0.48]];
  shipSlab(g, main, Ht, 0, hullM);
  // 용골 (아래로 좁아지는 배)
  shipSlab(g, main.map(([x, z]) => [x * 0.7, z * 0.92]), Ht * 0.5, -Ht * 0.6, dark);
  shipSlab(g, main.map(([x, z]) => [x * 0.35, z * 0.8]), Ht * 0.35, -Ht * 0.95, hullM, 0.2);
  // 갑판 판 (살짝 어두운 색) + 이물 쪽 경사판
  shipSlab(g, main.map(([x, z]) => [x * 0.92, z * 0.95]), 0.25, Ht * 0.52, deck, 0.08);
  // 측면 발광선 두 줄 + 항행등 줄
  for (const sx of [-1, 1]) {
    box(g, 0.18, 0.28, Lh * 0.62, trim, sx * (W2 + 0.05), -Ht * 0.15, Lh * 0.06);
    box(g, 0.12, 0.14, Lh * 0.5, trim, sx * (W2 * 0.72 + 0.05), -Ht * 0.68, Lh * 0.05);
    for (let k = 0; k < (big ? 9 : 6); k++) box(g, 0.25, 0.25, 0.25, k % 3 ? win : red, sx * (W2 + 0.1), Ht * 0.25, -Lh * 0.2 + k * (Lh * 0.62) / (big ? 9 : 6));
    // 측면 장갑판(겹판) + 스폰슨
    for (let k = 0; k < 3; k++) box(g, 0.4, Ht * 0.55, Lh * 0.17, steel, sx * (W2 + 0.2), Ht * 0.05, -Lh * 0.12 + k * Lh * 0.19);
    const sp = box(g, Wd * 0.55, 0.6, Lh * 0.24, hullM, sx * (W2 + Wd * 0.2), -Ht * 0.35, Lh * 0.24); sp.rotation.z = sx * -0.2;
    box(g, Wd * 0.4, 0.15, Lh * 0.2, hazard, sx * (W2 + Wd * 0.22), -Ht * 0.18, Lh * 0.24).rotation.z = sx * -0.2;
  }
  // 이물 장식: 뾰족 장갑 + 센서 띠
  box(g, 0.25, 0.12, Lh * 0.14, trim, 0, Ht * 0.68, -Lh * 0.46);
  box(g, Wd * 0.5, Ht * 0.25, 0.3, dark, 0, Ht * 0.1, -Lh * 0.47);
  // 미사일 발사관 격자 (앞갑판)
  for (let i = 0; i < 2; i++) for (let j = 0; j < 4; j++) box(g, 0.7, 0.18, 0.7, dark, (i - 0.5) * 1.1, Ht * 0.68, -Lh * (big ? 0.2 : 0.12) + (j - 1.5) * 0.95);
  // 상부 구조물: 2단 데크 + 함교 (경사진 앞면 + 창문 띠)
  const sz = Lh * 0.12;
  box(g, Wd * 0.62, Ht * 0.7, Lh * 0.24, hullM, 0, Ht * 0.95, sz);
  box(g, Wd * 0.5, Ht * 0.6, Lh * 0.16, hullM, 0, Ht * 1.55, sz + Lh * 0.01);
  const br = box(g, Wd * 0.44, Ht * 0.5, Lh * 0.06, hullM, 0, Ht * 2.0, sz - Lh * 0.05); br.rotation.x = 0.35;
  box(g, Wd * 0.42, 0.28, 0.12, win, 0, Ht * 2.05, sz - Lh * 0.075).rotation.x = 0.35;          // 함교 창
  for (const sx of [-1, 1]) box(g, 0.12, 0.25, Lh * 0.18, win, sx * Wd * 0.31, Ht * 1.05, sz);       // 옆 창문 띠
  vents(g, Wd * 0.4, Ht * 0.4, 4, dark, 0, Ht * 1.5, sz + Lh * 0.09, 0.2);
  // 마스트 + 가로대 + 회전 레이더 + 경고등 + 안테나
  const mast = grp(g, 0, Ht * 2.2, sz + Lh * 0.03);
  cyl(mast, 0.18, 0.28, Ht * 1.4, steel, 0, Ht * 0.7, 0, 8);
  box(mast, Wd * 0.45, 0.14, 0.14, steel, 0, Ht * 1.0, 0); box(mast, Wd * 0.3, 0.12, 0.12, steel, 0, Ht * 1.3, 0);
  u.radar = grp(mast, 0, Ht * 1.45, 0);
  box(u.radar, Wd * 0.38, 0.5, 0.12, steel, 0, 0.25, 0); box(u.radar, Wd * 0.36, 0.15, 0.14, trim, 0, 0.45, -0.02);
  u.beacon = box(mast, 0.3, 0.3, 0.3, red, 0, Ht * 1.75, 0); u.beacon.userData.keep = true;   // 깜박이므로 합치지 않는다
  for (const sx of [-1, 1]) { cyl(mast, 0.04, 0.04, 2.4, dark, sx * Wd * 0.2, Ht * 1.15, 0, 4).rotation.z = sx * 0.3; box(mast, 0.12, 0.12, 0.12, win, sx * Wd * 0.22, Ht * 1.0, 0); }
  // 뒷갑판: 착함 표시 + 격납고 문
  box(g, Wd * 0.7, Ht * 0.65, 0.2, dark, 0, Ht * 0.1, Lh * 0.505);
  for (let k = 0; k < 3; k++) box(g, Wd * 0.66, 0.06, 0.22, steel, 0, -Ht * 0.12 + k * Ht * 0.18, Lh * 0.51);
  // 엔진: 큰 노즐 셋(가운데) + 옆 포드 둘
  const nz = Lh * 0.5;
  for (const [ex, ey, r] of [[0, 0.2, Ht * 0.32], [-W2 * 0.5, -Ht * 0.2, Ht * 0.24], [W2 * 0.5, -Ht * 0.2, Ht * 0.24]]) {
    cyl(g, r * 1.15, r * 1.3, 2.2, dark, ex, ey, nz + 0.6, 12).rotation.x = Math.PI / 2;
    cyl(g, r * 1.32, r * 1.32, 0.3, steel, ex, ey, nz + 1.7, 12).rotation.x = Math.PI / 2;
    cyl(g, r * 0.9, r * 0.9, 0.2, eng, ex, ey, nz + 1.75, 12).rotation.x = Math.PI / 2;
    cyl(g, r * 0.45, r * 0.45, 0.25, glow(0xffffff, 2.2), ex, ey, nz + 1.8, 10).rotation.x = Math.PI / 2;
  }
  for (const sx of [-1, 1]) {
    const px = sx * (W2 + Wd * 0.38);
    cyl(g, 1.0, 1.15, Lh * 0.22, dark, px, -Ht * 0.45, Lh * 0.3, 12).rotation.x = Math.PI / 2;
    cyl(g, 1.05, 1.05, 0.3, trim, px, -Ht * 0.45, Lh * 0.2, 12).rotation.x = Math.PI / 2;
    cyl(g, 0.75, 0.75, 0.2, eng, px, -Ht * 0.45, Lh * 0.41 + 0.05, 12).rotation.x = Math.PI / 2;
  }
  // ── 2차 세부: 갑판 가장자리 리벳 줄 · 고물 경고 띠 · 근접 방공 돔 · 안테나 배열 · 연통 (합쳐지므로 그리기 호출은 그대로) ──
  const rivet = lam(0x9aa3b2), dome = lam(0xc8ccd4);
  for (const sx of [-1, 1]) {
    for (let k = 0; k < (big ? 22 : 14); k++) cyl(g, 0.09, 0.09, 0.08, rivet, sx * (W2 * 0.9), Ht * 0.66, -Lh * 0.24 + k * (Lh * 0.62) / (big ? 22 : 14), 6);
    const px = sx * Wd * 0.34, py = Ht * 0.66, pz = Lh * 0.36;   // 근접 방공 돔 (선체에 바로 붙여 합친다)
    cyl(g, 0.55, 0.65, 0.5, dark, px, py + 0.25, pz, 10); { const dm = skinMesh(sphGeo(0.55, 10, 7), dome); dm.position.set(px, py + 0.62, pz); g.add(dm); } box(g, 0.16, 0.16, 0.9, dark, px + 0.12, py + 0.62, pz - 0.5);
    cyl(g, 0.32, 0.4, Ht * 0.9, dark, sx * Wd * 0.14, Ht * 1.5, sz + Lh * 0.1, 10); cyl(g, 0.36, 0.36, 0.14, steel, sx * Wd * 0.14, Ht * 1.95, sz + Lh * 0.1, 10);
  }
  for (let k = 0; k < 6; k++) box(g, Wd * 0.1, 0.06, 0.5, k % 2 ? dark : hazard, (k - 2.5) * Wd * 0.11, Ht * 0.66, Lh * 0.47);
  for (let k = 0; k < 3; k++) box(g, 0.08, 1.2 + k * 0.3, 0.08, steel, Wd * 0.2, Ht * 2.4 + 0.6, sz + Lh * 0.08 - k * 0.6);
  // 엔진 화염: 노즐 높이(z)가 같은 것끼리 묶어 길이만 천천히 바뀐다 (밝기 고정 — 깜박임 없음)
  u.flames = [];
  const fl = (z, pts) => { const fg = grp(g, 0, 0, z); for (const [x, y, r] of pts) for (const [kr, kl, mt] of [[1, 1, SHIP_FL[0]], [0.5, 1.4, SHIP_FL[1]]]) { const me = new THREE.Mesh(shipFlameGeo(), mt); me.position.set(x, y, 0); me.scale.set(r * kr, r * kr, r * 3.2 * kl); me.renderOrder = 4; fg.add(me); } u.flames.push(fg); };
  fl(nz + 1.85, [[0, 0.2, Ht * 0.3], [-W2 * 0.5, -Ht * 0.2, Ht * 0.22], [W2 * 0.5, -Ht * 0.2, Ht * 0.22]]);
  fl(Lh * 0.41 + 0.15, [[-(W2 + Wd * 0.38), -Ht * 0.45, 0.7], [W2 + Wd * 0.38, -Ht * 0.45, 0.7]]);
  if (modelHigh()) hiShip(K1, g, Lh, Wd, Ht, big, u);   // 난간·사다리·해치·함교 창틀 (높음)
}
// 함선 엔진 화염 재질(가산, 모든 함선 공유) · 뒤(+Z)로 뻗는 원뿔 (길이 1)
const SHIP_FL = [new THREE.MeshBasicMaterial({ color: 0x5ad8ff, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }), new THREE.MeshBasicMaterial({ color: 0xe8fbff, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })];
let _sfg = null;
const shipFlameGeo = () => _sfg || (_sfg = (() => { const q = new THREE.ConeGeometry(1, 1, 10, 1, true); q.translate(0, -0.5, 0); q.rotateX(-Math.PI / 2); return q; })());

// 함급별 실루엣 (구축함 · 순양함 · 항모 · 기함): 선체 비율은 makeShip 의 WK/HK, 여기서는 그 급만의 구조물과 움직임을 더한다.
//  · 구축함  날렵한 칼날 이물 · 상어 지느러미 꼬리날개 · 현측 어뢰 발사관 · 주황 포인트
//  · 순양함  현측 미사일 상자 · 높은 격자 마스트와 이중 레이더
//  · 항모    넓고 납작한 비행갑판(왼쪽으로 튀어나옴) · 오른쪽 섬 모양 함교 · 사선 착함 선 · 함미 격납고 문(드론을 띄울 때 열린다)
//  · 기함    넓은 선체 · 현측 장갑 날개(주포 충전 때 열린다) · 쌍 굴뚝 · 등줄기 · 큰 레이돔 · 고물 포대
//  움직이는 것은 모두 자기 그룹(마디)이라 합쳐 그려도 움직인다. 밝기는 고정 — 깜박임 없음
function shipKind(g, vk, Lh, Wd, Ht, hullM, dark, trim, u) {
  const W2 = Wd / 2, steel = lam(0x8a93a3), win = glow(0xffe0a0, 1.8), sz = Lh * 0.12, XR = Math.PI / 2;
  const acc = glow(vk === "destroyer" ? 0xffa030 : vk === "carrier" ? 0xffd24a : vk === "flagship" ? 0xff4a4a : 0x5ad8ff, 1.7), white = lam(0xdfe3ea);
  const tick = [];
  if (vk === "destroyer") {
    const bl = box(g, 0.3, Ht * 1.5, Lh * 0.24, trim, 0, Ht * 0.25, -Lh * 0.56); bl.rotation.x = -0.55;       // 칼날 이물
    box(g, 0.14, 0.14, Lh * 0.6, acc, 0, Ht * 0.72, -Lh * 0.1);                                                  // 등줄 포인트
    for (const sx of [-1, 1]) {
      const fin = grp(g, sx * W2 * 0.78, Ht * 0.55, Lh * 0.36); fin.rotation.z = sx * 0.4;                        // 상어 지느러미 꼬리날개 (천천히 흔들린다)
      box(fin, 0.2, Ht * 1.8, Lh * 0.2, dark, 0, Ht * 0.9, 0).rotation.x = 0.35; box(fin, 0.22, 0.2, Lh * 0.17, acc, 0, Ht * 1.65, -0.5).rotation.x = 0.35;
      tick.push((t) => { fin.rotation.z = sx * (0.4 + 0.05 * Math.sin(t * 0.9 + sx)); });
      for (let k = 0; k < 3; k++) { cyl(g, 0.3, 0.3, Lh * 0.2, steel, sx * (W2 + 0.5), -Ht * 0.05 + k * 0.52, -Lh * 0.12, 8).rotation.x = XR; cyl(g, 0.22, 0.22, 0.1, acc, sx * (W2 + 0.5), -Ht * 0.05 + k * 0.52, -Lh * 0.22 - 0.05, 8).rotation.x = XR; }   // 어뢰 발사관
      box(g, 0.1, 0.2, Lh * 0.7, acc, sx * (W2 + 0.18), Ht * 0.42, 0);
    }
  } else if (vk === "cruiser") {
    for (const sx of [-1, 1]) {
      box(g, Wd * 0.28, Ht * 0.75, Lh * 0.3, hullM, sx * W2 * 0.98, Ht * 0.58, -Lh * 0.05);                      // 현측 미사일 상자
      for (let i = 0; i < 2; i++) for (let j = 0; j < 4; j++) box(g, Wd * 0.1, 0.12, Lh * 0.05, j % 2 ? dark : acc, sx * W2 * (0.98 + (i ? 0.12 : -0.12)), Ht * 0.98, -Lh * 0.05 - Lh * 0.1 + j * Lh * 0.067);
    }
    const mx = 0, my = Ht * 2.35;   // 높은 격자 마스트 (세 다리)
    for (const [dx, dz] of [[-1, 0.6], [1, 0.6], [0, -0.7]]) { const leg = cyl(g, 0.07, 0.1, Ht * 2.2, steel, mx + dx * Wd * 0.16, my + Ht * 0.9, sz + Lh * 0.02 + dz * 1.2, 5); leg.rotation.z = -dx * 0.06; }
    for (const yy of [0.5, 1.3, 2.0]) box(g, Wd * 0.3, 0.07, 0.07, steel, 0, my + yy * Ht * 0.8, sz + Lh * 0.02);
    const dish = grp(g, 0, my + Ht * 2.35, sz + Lh * 0.02);                                                      // 이중 레이더: 반대로 돈다
    box(dish, Wd * 0.46, 0.5, 0.1, white, 0, 0.3, 0); box(dish, 0.1, 0.5, Wd * 0.3, white, 0, 0.9, 0); cyl(dish, 0.1, 0.1, 0.7, dark, 0, 0.1, 0, 6);
    tick.push((t, dt) => { dish.rotation.y -= dt * 1.1; });
  } else if (vk === "carrier") {
    const deckM = lam(0x2a303c);
    box(g, Wd * 0.62, 0.45, Lh * 0.62, deckM, -W2 - Wd * 0.28, Ht * 0.52, Lh * 0.02);                            // 왼쪽으로 튀어나온 갑판
    for (const z of [-0.22, 0.0, 0.22]) box(g, 0.25, Ht * 0.7, 0.25, dark, -W2 - Wd * 0.46, Ht * 0.18, Lh * z);
    box(g, 0.28, 0.07, Lh * 0.55, acc, -W2 - Wd * 0.08, Ht * 0.78, Lh * 0.03).rotation.y = 0.08;                // 사선 착함 선
    for (const z of [-0.28, 0.2]) box(g, Wd * 0.34, 0.1, Lh * 0.1, lam(0x3a4252), W2 * 0.3, Ht * 0.84, Lh * z);   // 승강기 판
    const isl = grp(g, W2 + Wd * 0.18, Ht * 0.5, Lh * 0.12);                                                      // 오른쪽 섬 모양 함교
    box(isl, Wd * 0.34, Ht * 2.1, Lh * 0.15, hullM, 0, Ht * 1.0, 0); box(isl, Wd * 0.38, 0.24, Lh * 0.13, win, 0, Ht * 1.75, -Lh * 0.01); box(isl, Wd * 0.3, Ht * 0.5, Lh * 0.1, dark, 0, Ht * 2.2, 0.2);
    cyl(isl, 0.1, 0.14, Ht * 1.2, steel, 0.2, Ht * 3.1, 0, 6);
    const rad = grp(isl, 0.2, Ht * 3.75, 0); box(rad, Wd * 0.3, 0.4, 0.1, white, 0, 0.2, 0); tick.push((t, dt) => { rad.rotation.y += dt * 1.3; });
    const hg = grp(g, 0, 0, Lh * 0.535);                                                                          // 함미 격납고 문: 드론을 띄울 때 위로 열린다
    box(hg, Wd * 0.8, Ht * 0.7, 0.18, steel, 0, Ht * 0.1, 0); box(hg, Wd * 0.7, 0.1, 0.2, acc, 0, Ht * 0.38, 0.02);
    u.hangar = hg; u.hangarH = Ht * 0.75;
  } else if (vk === "flagship") {
    box(g, 0.3, Ht * 1.0, Lh * 0.5, dark, 0, Ht * 1.0, -Lh * 0.02);                                              // 등줄기
    for (const sx of [-1, 1]) {
      const wing = grp(g, sx * (W2 + 0.1), Ht * 0.2, Lh * 0.05);                                                  // 현측 장갑 날개 (주포 충전 때 벌어진다)
      const wa = box(wing, Wd * 0.6, Ht * 0.45, Lh * 0.56, hullM, sx * Wd * 0.28, 0, 0); box(wing, 0.14, 0.1, Lh * 0.5, acc, sx * Wd * 0.56, Ht * 0.24, 0); void wa;
      wing.rotation.z = -sx * 0.2; u.wings = (u.wings || []).concat([{ n: wing, sx }]);
      cyl(g, 0.55, 0.7, Ht * 2.4, dark, sx * Wd * 0.2, Ht * 1.4, Lh * 0.3, 10); cyl(g, 0.62, 0.62, 0.16, steel, sx * Wd * 0.2, Ht * 2.65, Lh * 0.3, 10); cyl(g, 0.45, 0.45, 0.06, acc, sx * Wd * 0.2, Ht * 2.7, Lh * 0.3, 10);   // 쌍 굴뚝
      box(g, Wd * 0.22, 0.5, Lh * 0.1, hullM, sx * Wd * 0.28, Ht * 0.85, Lh * 0.4); for (const bx of [-0.2, 0.2]) K1.gun(g, 0.1, 2.2, dark, sx * Wd * 0.28 + bx * Wd * 0.12, Ht * 1.1, Lh * 0.4);   // 고물 포대
    }
    const rd = skinMesh(sphGeo(Wd * 0.2, 12, 8), white); rd.position.set(0, Ht * 3.1, sz - Lh * 0.02); g.add(rd); cyl(g, 0.3, 0.4, Ht * 0.8, dark, 0, Ht * 2.7, sz - Lh * 0.02, 8);   // 큰 레이돔
    tick.push((t, dt) => { const open = u.beamT > 0 || (u.cool && u.cool.beam > 5.5) ? 0.62 : 0.2; for (const w of u.wings) w.n.rotation.z += (-w.sx * open - w.n.rotation.z) * Math.min(1, dt * 2); });
  }
  if (tick.length) u.kindTick = (dt) => { for (const f of tick) f(u.t, dt); };
}

function makeShip(U, o, big, vk) {
  const V = VS[vk || (big ? "cruiser" : "frigate")] || {};
  const w = U.w, g = new THREE.Group(), hullM = lam(foe(U, o, vk || (big ? "cruiser" : "frigate"), { flagship: 0x4c2f3c, carrier: 0x6b6d58, destroyer: 0x8190a6, cruiser: 0x35506e }[vk || (big ? "cruiser" : "")] || 0x556178)), dark = lam(0x262c39), trim = glow(o.tc, 1.8), eng = glow(vk === "destroyer" ? 0xffb040 : 0x5ad8ff, 2.6);
  const kL = V.L || 1, WK = { destroyer: 0.78, carrier: 1.5, flagship: 1.22 }[vk] || 1, HK = { destroyer: 0.9, carrier: 0.85, flagship: 1.15 }[vk] || 1;   // 급마다 폭·높이 비율이 다르다 (날렵한 구축함 · 넓고 납작한 항모 · 두툼한 기함)
  const Lh = (big ? 46 : 28) * kL, Wd = (big ? 9 : 6.5) * Math.sqrt(kL) * WK, Ht = (big ? 5 : 4) * Math.sqrt(kL) * HK;
  const home = o.home || o.pos || new V3(0, 0, 0), alt = Math.max(w.h(home.x, home.z) + (big ? 46 : 36), (o.pos ? o.pos.y : 0));
  const u = { group: g, parts: [], home: new V3(home.x, Math.min(alt, w.ceiling - 12), home.z), ang: Math.random() * 6.28, R: Math.min(w.size * 0.45, big ? 85 : 65), range: 130, yaw: 0 };
  const u0type = vk || (big ? "cruiser" : "frigate");
  w.scene.add(g);
  shipHull(g, Lh, Wd, Ht, big, hullM, dark, trim, eng, u);
  if (vk) shipKind(g, vk, Lh, Wd, Ht, hullM, dark, trim, u); else if (big) shipKind(g, "cruiser", Lh, Wd, Ht, hullM, dark, trim, u);
  const hit = grp(g), hitC = w.rider(hit, [[0, 0, 0, Wd * 0.5, Ht * 0.5, Lh * 0.4], [0, Ht * 0.9, Lh * 0.12, Wd * 0.25, Ht * 0.5, Lh * 0.08], [0, 0, -Lh * 0.44, Wd * 0.36, Ht * 0.4, Lh * 0.11]], "enemy");
  u.root = U.actor(u, o.name || (big ? "순양함" : "전투함"), (big ? 9 : 6.5) * kL, (big ? 1300 : 650) * (o.hp || 1) * (V.hp || 1), { score: V.score || (big ? 1500 : 700), armor: V.armor || 0.6, cutR: (big ? 52 : 36) * kL });
  U.own(hitC, u.root);   // 선체 어디를 맞혀도 본체 피해 (함포가 남아 있는 동안은 장갑 0.6배)
  // 포탑(부위): 갑판 위·아래
  let slots = big ? [[0, 1, -0.32], [0, 1, -0.1], [0, -1, -0.2], [0, -1, 0.15], [0, 1, 0.3]] : [[0, 1, -0.25], [0, -1, 0], [0, 1, 0.3]];
  if (V.slots === 7) slots = [[0, 1, -0.38], [0, 1, -0.2], [0, 1, 0.05], [0, 1, 0.3], [0, -1, -0.25], [0, -1, 0.05], [0, -1, 0.3]];
  else if (V.slots) slots = slots.slice(0, V.slots);
  if (V.carrier) { const deckM = lam(0x2a303c); box(g, Wd * 1.25, 0.5, Lh * 0.8, deckM, 0, Ht * 0.55, 0.05 * Lh); for (let i = 0; i < 6; i++) box(g, 0.3, 0.06, 2.2, glow(0xffd24a, 1.4), 0, Ht * 0.55 + 0.3, -Lh * 0.32 + i * Lh * 0.12); }   // 비행갑판
  if (vk === "flagship") { box(g, Wd * 0.45, Ht * 1.2, Lh * 0.12, hullM, 0, Ht * 1.3, Lh * 0.12); const mainG = grp(g, 0, Ht * 0.75, -Lh * 0.44); K1.gun(mainG, 0.72, 7.3, dark, 0, 0, 0, eng); box(mainG, 2.6, 1.8, 2.4, hullM, 0, 0, 0.6); for (let i = 0; i < 3; i++) cyl(mainG, 1.0, 1.0, 0.14, trim, 0, 0, -2.6 - i * 0.9, 12).rotation.x = Math.PI / 2; u.mainG = mainG; }   // 기함: 높은 함교 + 함수 주포
  u.turrets = slots.map(([x, sy, z], i) => {
    const tg = grp(g, x, sy * (Ht * 0.5 + 0.1), z * Lh); if (sy < 0) tg.rotation.z = Math.PI;
    const base = grp(tg); cyl(base, 1.3, 1.5, 0.7, dark, 0, 0.35, 0, 10);
    cyl(base, 1.38, 1.38, 0.1, trim, 0, 0.72, 0, 12);                                             // 포탑 받침 발광 고리
    const head = grp(tg, 0, 0.9, 0); K1.T(head, 1.8, 2.0, 1.3, 1.3, 0.9, hullM, 0, 0, 0, 0, 0, 0, 0.2); box(head, 1.9, 0.2, 2.1, dark, 0, -0.4, 0); box(head, 0.5, 0.3, 0.5, dark, 0.45, 0.55, 0.3); box(head, 0.9, 0.1, 0.06, trim, 0, 0.1, -0.86);
    const gun = grp(head, 0, 0, -0.8); box(gun, 1.1, 0.5, 0.5, dark, 0, 0, 0.1);
    for (const bx of [-0.35, 0.35]) K1.gun(gun, 0.11, 2.75, dark, bx, 0, -0.1);
    const a = U.actor(u, "함포", 1.9, 130 * (o.hp || 1), { score: 120 });
    u.parts.push(a);
    return { a, tg, head, gun, yaw: 0, cool: 1 + i * 0.4, sy };
  });
  const mz = new V3(), tw = new V3(), inv = new THREE.Matrix4(), probe = new V3();
  // 지금 자리와 조금 앞 궤도에서 선체가 지형·건물에 닿지 않는 가장 낮은 고도 (자기 몸체 상자는 무시)
  const safeAltAt = (px, pz, yaw) => {
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw), top = w.ceiling - Ht - 6;
    let y = u.home.y;
    for (let k = -2; k <= 2; k++) {
      const sx = px + fx * k * Lh * 0.27, sz = pz + fz * k * Lh * 0.27;
      y = Math.max(y, w.h(sx, sz) + Ht * 1.6 + 6);
      w.col.skip = u;
      for (let n = 0; n < 24 && y < top; n++) { probe.set(sx, y, sz); if (!w.col.blocked(probe, Wd * 0.75 + Ht * 0.5)) break; y += 2.5; }
      w.col.skip = null;
    }
    return Math.min(y, top);
  };
  const safeAlt = (ang) => safeAltAt(u.home.x + Math.cos(ang) * u.R, u.home.z + Math.sin(ang) * u.R, Math.atan2(Math.sin(ang), -Math.cos(ang)));
  u.alt = safeAlt(u.ang);
  const drones = [], SP = SHIP[u0type] || SHIP.frigate, base = 5.5 * (V.speed || 1);
  u.update = (dt) => {
    // 기동(unittactics.js): 표적이 있으면 그 둘레를 돌며 현측을 보이고, 없으면 예전 궤도(home 둘레 반지름 R, 각 u.ang)를 따라간다.
    //  K = 자유 기동 상태 { x, z, yaw, v }. 밖에서 u.ang 을 바꾸면(strike.js 가 등장 자리를 옮길 때) 그 궤도 자리에서 다시 시작한다. 보스·아군 함선은 예전 궤도 그대로
    let K = u.kin; const free = U.tac.shipFree(u);
    if (free && (!K || K.ang !== u.ang)) K = u.kin = { x: u.home.x + Math.cos(u.ang) * u.R, z: u.home.z + Math.sin(u.ang) * u.R, yaw: Math.atan2(Math.sin(u.ang), -Math.cos(u.ang)), v: base, bank: 0, ang: u.ang };
    if (!free) K = u.kin = null;
    u.ang += (base / u.R) * dt;
    let px, pz, bank = 0;
    if (!K) {
      px = u.home.x + Math.cos(u.ang) * u.R; pz = u.home.z + Math.sin(u.ang) * u.R;
      if ((u.altT = (u.altT || 0) - dt) <= 0) { u.altT = 0.3; u.altWant = Math.max(safeAlt(u.ang), safeAlt(u.ang + 18 / u.R), safeAlt(u.ang + 36 / u.R)); }
      u.yaw = Math.atan2(Math.sin(u.ang), -Math.cos(u.ang));
    } else {
      K.ang = u.ang;
      const T = u.tac; let wy, wv, tr = SP.turn;
      if (T && T.on && T.wy !== undefined) { wy = T.wy; wv = T.wv; }
      else {   // 궤도 위 조금 앞의 점을 따라간다
        const la = u.ang + 16 / u.R, cx = u.home.x + Math.cos(la) * u.R - K.x, cz = u.home.z + Math.sin(la) * u.R - K.z;
        wy = Math.atan2(-cx, -cz); wv = base * clamp(Math.hypot(cx, cz) / 16, u.R < 20 ? 0 : 0.6, 1.8); tr = Math.max(tr, (base / u.R) * 1.6);
      }
      const dy = easeTurn(K, "yr", K.yaw, wy, tr, dt, 1.6) - K.yaw;   // 무거운 배: 서서히 꺾이고 서서히 멈춘다
      K.yaw += dy; K.v += clamp(wv - K.v, -3 * dt, 4 * dt);
      const lim = w.size - 20;
      K.x = clamp(K.x - Math.sin(K.yaw) * K.v * dt, -lim, lim); K.z = clamp(K.z - Math.cos(K.yaw) * K.v * dt, -lim, lim);
      K.bank += (clamp((dy / Math.max(dt, 1e-3)) / tr, -1, 1) * 0.13 - K.bank) * Math.min(1, dt * 1.2);   // 선회하는 쪽으로 천천히 기운다
      px = K.x; pz = K.z; u.yaw = K.yaw; bank = K.bank;
      if ((u.altT = (u.altT || 0) - dt) <= 0) { u.altT = 0.3; const fx = -Math.sin(K.yaw), fz = -Math.cos(K.yaw); u.altWant = Math.max(safeAltAt(px, pz, K.yaw), safeAltAt(px + fx * 18, pz + fz * 18, K.yaw), safeAltAt(px + fx * 36, pz + fz * 36, K.yaw)); }
    }
    u.alt += clamp(u.altWant - u.alt, -6 * dt, 9 * dt);   // 앞에 산·건물이 있으면 미리 떠오르고, 지나가면 천천히 내려온다
    g.position.set(px, u.alt + Math.sin(u.t * 0.4) * 2, pz);
    g.rotation.set(0, u.yaw, Math.sin(u.t * 0.5) * 0.04 - 0.06 + bank);
    if (u.radar) u.radar.rotation.y += dt * 1.6;   // 경고등은 켜진 채 그대로 (깜박임 없음)
    if (u.kindTick) u.kindTick(dt);
    if (u.hangar) { const want = (u.cool.launch || 0) > 6.5 ? u.hangarH : 0; u.hangar.position.y += (want - u.hangar.position.y) * Math.min(1, dt * 2.5); }
    if (u.flames) for (let i = 0; i < u.flames.length; i++) u.flames[i].scale.z = 1 + 0.08 * Math.sin(u.t * 2.1 + i * 1.7) + 0.04 * Math.sin(u.t * 3.4 + i);
    // 피해 연기: 60% 아래 함교 뒤에서 한 줄기, 30% 아래 고물에서 한 줄기 더 + 가끔 작은 불티
    { const rf = u.root.hp / u.root.maxHp;
      if (rf < 0.6 && Math.random() < dt * (3 + 8 * (0.6 - rf))) { _a.set(Wd * 0.15, Ht * 1.9, Lh * 0.16).applyMatrix4(g.matrixWorld); U.c.fx.smoke(_a, 2.0 + (0.6 - rf) * 3, 3.2, 0.15, 1.2); }
      if (rf < 0.3 && Math.random() < dt * 5) { _a.set(-Wd * 0.3, Ht * 0.8, Lh * 0.36).applyMatrix4(g.matrixWorld); U.c.fx.smoke(_a, 2.2, 3, 0.12, 1.2); if (Math.random() < 0.08) U.c.fx.burst(_a, 0xffc070, 4, 4, 0.45, 0.14, 9); } }
    u.root.pos.copy(g.position);
    const alive = u.turrets.filter((t) => t.a.alive).length;
    u.root.armor = alive ? (V.armor || 0.6) : V.armor ? 0.8 : 1;   // 기함은 포탑이 다 부서져도 장갑이 남는다
    const t = u.target;
    g.updateWorldMatrix(true, true);
    for (const tr of u.turrets) {
      if (!tr.a.alive) { if (!tr.gone) { tr.gone = true; U.chunk(tr.head, new V3((Math.random() - 0.5) * 8, 4, (Math.random() - 0.5) * 8)); } if (Math.random() < dt * 2) U.c.fx.smoke(tr.a.pos, 0.9, 1.6, 0.1, 0.5); continue; }
      tr.a.pos.setFromMatrixPosition(tr.head.matrixWorld);
      tr.cool -= dt;
      if (!t) continue;
      // 포탑 기준 좌표로 목표 방향을 구해 돌린다
      inv.copy(tr.tg.matrixWorld).invert(); tw.copy(t.pos).applyMatrix4(inv);
      if (tw.y < -1.5) continue;                                   // 갑판 반대편은 못 쏜다
      tr.yaw = easeTurn(tr, "yr", tr.yaw, Math.atan2(-tw.x, -tw.z), 2.2, dt, 10); tr.head.rotation.y = tr.yaw;
      tr.gun.rotation.x = clamp(Math.atan2(tw.y - 0.9, Math.hypot(tw.x, tw.z)), -0.05, 1.3);
      if (tr.cool <= 0 && Math.abs(wrap(Math.atan2(-tw.x, -tw.z) - tr.yaw)) < 0.12) {
        tr.gun.updateWorldMatrix(true, false); mz.set(0, 0, -3).applyMatrix4(tr.gun.matrixWorld);
        if (U.clear(mz, t, u)) { tr.cool = 1.5; U.laser(u, mz, U.aim(mz, t, 100, 0.045, _b, u), 7, 0xff4a5a, 100); } else tr.cool = 0.5;
      }
    }
    if (big && !V.carrier && t && !(u.cool.msl > 0)) { u.cool.msl = 6.5; for (const sx of [-1, 1]) { mz.set(sx * Wd * 0.4, Ht * 0.7, -Lh * 0.1).applyMatrix4(g.matrixWorld); if (!u.cut) U.c.fireMissile(u.root, mz, _b.set(sx * 0.4, 1, 0).normalize(), t, 28); } }
    // 구축함: 함수에서 어뢰형 미사일 2발 연사 (자주)
    if (V.torp && t && !(u.cool.torp > 0) && !u.cut) { u.cool.torp = 4; for (const sx of [-1, 1]) { mz.set(sx * 1.2, 0, -Lh * 0.55).applyMatrix4(g.matrixWorld); U.c.fireMissile(u.root, mz, _b.set(-Math.sin(u.yaw), -0.1, -Math.cos(u.yaw)).normalize(), t, 30); } }
    // 항모: 소형 드론을 띄운다 (동시에 최대 4기)
    if (V.carrier && !(u.cool.launch > 0) && !u.cut) {
      u.cool.launch = 9;
      for (let i = drones.length - 1; i >= 0; i--) if (!drones[i].alive) drones.splice(i, 1);
      if (drones.length < 4 && U.c.spawnBot) { mz.set(0, Ht * 0.8, Lh * 0.3).applyMatrix4(g.matrixWorld); const b = U.c.spawnBot({ kind: Math.random() < 0.5 ? "kamikaze" : "grunt", team: u.root.team, pos: mz.clone(), temp: true, name: "함재 드론" }); if (b) { drones.push(b); U.c.fx.ring(mz, 0xffd24a, 5, 0.4); } }
    }
    // 기함: 함수 주포 빔 (경고 1초 뒤 굵은 빔) + 근접 방공(가까운 미사일을 떨어뜨린다)
    if (V.beam && t && u.mainG && !u.cut) {
      u.mainG.updateWorldMatrix(true, false); mz.set(0, 0, -7.5).applyMatrix4(u.mainG.matrixWorld);
      if (!(u.cool.beam > 0) && !u.beamT && U.clear(mz, t, u)) { u.beamT = 1; U.c.fx.flash(mz, 0xff3040, 5, 1); U.c.snd.play("warn", U.c.volAt(mz) * 0.6, U.c.panAt(mz)); }
      if (u.beamT && (u.beamT -= dt) <= 0) { u.beamT = 0; u.cool.beam = 7; U.laser(u, mz, U.aim(mz, t, 260, 0.02, _b, u), 40, 0xff3040, 260); U.c.fx.flash(mz, 0xffb0b0, 6, 0.3); }
    }
    if (V.pd && !(u.cool.pd > 0)) {
      u.cool.pd = 0.6;
      for (const m of U.c.missiles || []) if (m.alive !== false && m.owner && m.owner.isPlayer && m.pos && m.pos.distanceTo(g.position) < Lh * 0.9 && Math.random() < 0.45) { m.life = 0; U.c.fx.explosion(m.pos, 0.6); break; }
    }
  };
  u.onDeath = () => { u.vy = 0; u.rollV = (Math.random() < 0.5 ? -1 : 1) * 0.35; U.boom(g.position, 3); };
  u.dying = (dt) => {   // 불타며 기울어 추락
    if (u.sunk) return;
    u.vy -= 7 * dt; g.position.y += u.vy * dt; g.rotation.z += u.rollV * dt; g.rotation.x -= 0.12 * dt;
    g.position.x += -Math.sin(u.yaw) * 4 * dt; g.position.z += -Math.cos(u.yaw) * 4 * dt;
    if (Math.random() < dt * 5) { _a.set((Math.random() - 0.5) * Wd, (Math.random() - 0.5) * Ht, (Math.random() - 0.5) * Lh * 0.8).applyQuaternion(g.quaternion).add(g.position); U.c.fx.explosion(_a, 1.2); U.c.fx.smoke(_a, 2.2, 2.4, 0.1, 2); }
    if (g.position.y < w.h(g.position.x, g.position.z) + Ht * 0.4) { u.sunk = true; U.boom(g.position, 5); g.visible = false; hit.visible = false; }
  };
  return u;
}

const MAKE = {
  tank: makeTank, aa: makeAA, frigate: (U, o) => makeShip(U, o, false), cruiser: (U, o) => makeShip(U, o, true), mech: makeMech,
  lighttank: (U, o) => makeTank(U, o, "lighttank"), heavytank: (U, o) => makeTank(U, o, "heavytank"), missiletank: (U, o) => makeTank(U, o, "missiletank"),
  sniperbot: (U, o) => makeAA(U, o, "sniperbot"), shieldbot: (U, o) => makeAA(U, o, "shieldbot"), mortarbot: (U, o) => makeAA(U, o, "mortarbot"),
  destroyer: (U, o) => makeShip(U, o, false, "destroyer"), carrier: (U, o) => makeShip(U, o, true, "carrier"), flagship: (U, o) => makeShip(U, o, true, "flagship"),
  titan: (U, o) => makeMech(U, Object.assign({ scale: 2.4, boss: true }, o)),                                   // 초거대로봇: 큰 거대로봇
  siege: (U, o) => makeMech(U, Object.assign({ scale: 1.5, team: 0, siege: true, speed: 1.4 }, o)),                        // 아군 공성 로봇 (호위하면 전진)
};
// 계급·이름·진영 외피는 같은 모델을 쓰는 기본 종류로
const BASE = { titan: "mech", siege: "mech", lighttank: "tank", heavytank: "tank", missiletank: "tank", sniperbot: "aa", shieldbot: "aa", mortarbot: "aa", destroyer: "frigate", carrier: "cruiser", flagship: "cruiser" };
const FAR = { titan: 230, mech: 190, frigate: 170, cruiser: 190, destroyer: 160, carrier: 200, flagship: 230 };   // 등장 최소 거리(m)

// ── 전투기 모델 (AI 드론 종류 "jet" 이 쓴다): 기수는 -Z ──
// 매끈한 회전체 동체 + 기수 옆 칭(chine) + 물방울 캐노피 + 옆구리 흡입구 + 후퇴익 + 바깥으로 기운 쌍 수직꼬리 + 꽃잎 노즐.
// 외피는 칠(정점 색) 한 덩어리, 발광(계급 색 띠·캐노피·노즐 불꽃)만 따로 → 그리기 호출 6회 안팎. 지오메트리 원형은 모든 전투기가 공유
// 크기(날개폭 ±2.9m · 길이 −3.6~+3.6m, ×1.25)는 예전 모델과 같다 (명중 판정 radius 는 combat.js KINDS.jet)
let _jet = null, _jetGlass = null;
function jetGeo() {
  if (_jet) return _jet;
  const lathe = (prof, seg, sy) => { const g = new THREE.LatheGeometry(prof.map(([r, z]) => new THREE.Vector2(Math.max(0.001, r), z)), seg); g.rotateX(Math.PI / 2); g.scale(1, sy, 1); return g; };
  // 위에서 본 외곽선 [[x, z], ...] 을 두께 t 의 판으로 (거울상은 점을 뒤집어 따로 만든다 — 음수 배율은 합칠 때 면이 뒤집힌다)
  const plate = (o, t, mir) => {
    const s = new THREE.Shape(), pts = mir ? o.map(([x, z]) => [-x, z]).reverse() : o;
    pts.forEach(([x, z], i) => (i ? s.lineTo(x, -z) : s.moveTo(x, -z))); s.closePath();
    const b = t * 0.3, g = new THREE.ExtrudeGeometry(s, { depth: t - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b * 0.8, bevelSegments: 1, curveSegments: 2 });
    g.translate(0, 0, -(t - 2 * b) / 2); g.rotateX(-Math.PI / 2); return g;
  };
  const wing = [[0.42, -0.95], [2.72, 1.02], [2.72, 1.52], [0.42, 1.4]], tailH = [[0.42, 1.55], [1.55, 2.2], [1.55, 2.5], [0.42, 2.35]], chine = [[0.3, -3.05], [0.6, -1.2], [0.62, -0.5], [0.3, -0.5]];
  // 수직꼬리: 옆에서 본 외곽선 (x = 높이) → 세워서 쓴다
  const fin = [[0, 1.0], [1.12, 1.82], [1.12, 2.2], [0, 2.25]];
  _jet = {
    body: lathe([[0, -3.6], [0.1, -3.35], [0.2, -2.95], [0.32, -2.3], [0.42, -1.6], [0.5, -0.8], [0.52, 0.6], [0.5, 1.6], [0.44, 2.15], [0.38, 2.35]], 14, 0.82),
    spine: lathe([[0, -1.3], [0.16, -0.9], [0.2, 0.2], [0.16, 1.6], [0, 2.1]], 8, 0.9),
    nozzle: new THREE.CylinderGeometry(0.36, 0.31, 0.5, 14, 1, true),
    ring: new THREE.TorusGeometry(0.37, 0.05, 5, 16),
    petal: new THREE.BoxGeometry(0.1, 0.03, 0.42),
    canopy: new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2),
    cframe: new THREE.TorusGeometry(1, 0.05, 4, 16, Math.PI),
    wingR: plate(wing, 0.12), wingL: plate(wing, 0.12, true), tailR: plate(tailH, 0.08), tailL: plate(tailH, 0.08, true),
    chineR: plate(chine, 0.05), chineL: plate(chine, 0.05, true), fin: plate(fin, 0.08),
    intake: chamferBox(0.36, 0.46, 1.5), mouth: new THREE.BoxGeometry(0.28, 0.36, 0.05),
    msl: new THREE.CylinderGeometry(0.07, 0.07, 1.25, 8), mslNose: new THREE.ConeGeometry(0.07, 0.24, 8), mslFin: new THREE.BoxGeometry(0.28, 0.02, 0.16),
    rail: new THREE.BoxGeometry(0.1, 0.1, 1.15), probe: new THREE.CylinderGeometry(0.018, 0.03, 0.6, 5),
    flame: new THREE.CylinderGeometry(0.3, 0.05, 1.4, 10, 1, true), core: new THREE.CircleGeometry(0.3, 14), vent: new THREE.BoxGeometry(0.06, 0.38, 0.6),
  };
  for (const k in _jet) _jet[k].userData.shared = true;
  return _jet;
}
const _jetHi = { b: {}, c: {}, t: {} };
export function buildJet(color) {
  const G = jetGeo(), g = new THREE.Group();
  const body = paint(0x606a7b), belly = paint(0x8c95a4), dark = paint(0x23272e), trim = paint(0x3b4250), steel = paint(0xa9b1bd);
  const tc = glow(color, 2), fire = glow(0xffa040, 2.6), hot = glow(0xffc070, 2.2);
  if (!_jetGlass) {   // 캐노피 유리: 짙은 청색 + 강한 하늘 반사 (모든 전투기 공유)
    _jetGlass = new THREE.MeshStandardMaterial({ color: 0x1a3050, roughness: 0.08, metalness: 0.5 });
    _jetGlass.userData.toon = { spec: 1, shine: 150, rim: 0.8, rimColor: 0xbfe0ff, env: 1.5, envEdge: 0.07 };
    _jetGlass.userData.shared = true; _jetGlass.dispose = () => {};
  }
  const put = (geo, m, x = 0, y = 0, z = 0) => { const me = skinMesh(geo, m); me.position.set(x, y, z); me.castShadow = true; g.add(me); return me; };
  put(G.body, body); put(G.spine, trim, 0, 0.3, 0.1);
  put(G.chineR, body, 0, -0.02, 0); put(G.chineL, body, 0, -0.02, 0);
  // 캐노피 + 틀
  const cp = put(G.canopy, _jetGlass, 0, 0.3, -1.75); cp.scale.set(0.3, 0.34, 0.95);
  const cf = put(G.cframe, dark, 0, 0.3, -1.55); cf.scale.set(0.3, 0.34, 1);
  // 날개 · 수평꼬리 · 흡입구 · 수직꼬리 · 날개 끝 계급 띠와 미사일
  put(G.wingR, body, 0, -0.02, 0); put(G.wingL, body, 0, -0.02, 0);
  put(G.tailR, body, 0, -0.02, 0.05); put(G.tailL, body, 0, -0.02, 0.05);
  for (const sx of [-1, 1]) {
    put(G.intake, trim, sx * 0.56, -0.08, -0.35);
    put(G.mouth, dark, sx * 0.56, -0.08, -1.1);
    const f = put(G.fin, body, sx * 0.36, 0.28, 0); f.rotation.z = Math.PI / 2 + sx * 0.38;
    put(G.vent, dark, sx * 0.34, 0.36, 0.25).rotation.z = sx * 0.4;
    put(G.rail, tc, sx * 2.8, 0.0, 1.22);
    const mx = sx * 2.8, my = -0.13, mz = 1.0;
    put(G.msl, belly, mx, my, mz).rotation.x = Math.PI / 2;
    put(G.mslNose, steel, mx, my, mz - 0.74).rotation.x = -Math.PI / 2;
    for (const r of [0, Math.PI / 2]) put(G.mslFin, dark, mx, my, mz + 0.52).rotation.z = r;
    put(G.msl, belly, sx * 1.35, -0.22, 0.45).rotation.x = Math.PI / 2;           // 날개 아래 미사일
    put(G.mslNose, steel, sx * 1.35, -0.22, -0.29).rotation.x = -Math.PI / 2;
  }
  // 꽃잎 노즐 + 안쪽 불빛 + 기수 탐침
  put(G.nozzle, dark, 0, 0, 2.55).rotation.x = Math.PI / 2;
  put(G.ring, steel, 0, 0, 2.32);
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2, p = put(G.petal, steel, Math.cos(a) * 0.33, Math.sin(a) * 0.33 * 0.92, 2.62); p.rotation.set(0, 0, a + Math.PI / 2); }
  put(G.core, hot, 0, 0, 2.45).rotation.y = Math.PI;
  put(G.probe, steel, 0, 0, -3.85).rotation.x = Math.PI / 2;
  if (modelHigh()) {   // 높음: 패널 이음·조종석 틀·흡기구 테·날개 끝 항법등·안테나·조절판 경첩·미사일 레일
    const bx = (w, h, d) => (_jetHi.b[`${w}|${h}|${d}`] ||= new THREE.BoxGeometry(w, h, d)), cy = (a, b, h, n = 8) => (_jetHi.c[`${a}|${b}|${h}|${n}`] ||= new THREE.CylinderGeometry(a, b, h, n)), tr = (R, r) => (_jetHi.t[`${R}|${r}`] ||= new THREE.TorusGeometry(R, r, 4, 14));
    for (const sx of [-1, 1]) {
      for (let i = 0; i < 4; i++) put(bx(0.025, 0.012, 0.5 - i * 0.04), dark, sx * (0.9 + i * 0.45), 0.03, 0.55 - i * 0.04).rotation.y = sx * 0.12;   // 날개 윗면 패널 선
      put(bx(1.8, 0.012, 0.03), dark, sx * 1.6, 0.03, 1.05);                                                                              // 보조익 경첩
      put(bx(0.9, 0.012, 0.03), dark, sx * 0.9, 0.04, 2.0);                                                                               // 승강타 경첩
      const lip = put(tr(0.2, 0.025), steel, sx * 0.56, -0.08, -1.12); lip.scale.set(1, 1.15, 1);                                         // 흡기구 테
      put(cy(0.04, 0.04, 0.3, 6), steel, sx * 0.34, 0.7, 0.35);                                                                           // 꼬리 안테나
      put(cy(0.03, 0.03, 0.05, 6), hot, sx * 2.95, 0.0, 0.7).rotation.x = Math.PI / 2;                                                    // 날개 끝 항법등 (꾸준히 켜짐)
      for (let i = 0; i < 3; i++) put(bx(0.02, 0.015, 0.3), dark, sx * 0.12, 0.34, -1.0 - i * 0.34);                                      // 캐노피 틀 갈빗대
      put(bx(0.08, 0.12, 0.5), trim, sx * 1.35, -0.12, 0.45);                                                                             // 파일런
    }
    put(bx(0.5, 0.012, 0.03), dark, 0, 0.45, -0.3); put(bx(0.012, 0.012, 1.4), dark, 0, 0.5, 0.2);                                       // 등 해치 이음
    for (let i = 0; i < 8; i++) put(cy(0.02, 0.02, 0.012, 5), steel, (i % 2 ? 1 : -1) * 0.3, 0.42, -2.2 + i * 0.35);                    // 볼트
  }
  // 애프터버너 불꽃: 추력에 따라 길이만 부드럽게 변한다 (흔들림·깜빡임 없음)
  const fl = new THREE.Mesh(G.flame, fire); fl.rotation.x = -Math.PI / 2; fl.position.z = 3.45; g.add(fl);
  g.scale.setScalar(1.25);
  let k = 0.9;
  g.userData.tick = (dt, thr = 0.5) => { k += (0.7 + thr * 0.9 - k) * Math.min(1, dt * 4); fl.scale.set(1, k, 1); };
  g.userData.anim = [fl];
  g.userData.dispose = () => {};   // 지오메트리·재질은 공유 (합친 사본은 GC)
  return g;
}
