// [V2.18] 지금은 쓰지 않는다 — main.js 에서 등록을 해제했다(함대전은 전역 지도 위의 자동 대규모 전투). 파일만 남겨 둔다.
// [V2.17] 턴제 지역 전투(fleetwarui.js)에서 '출격' 을 고르면 열린다: cfg.fw.rb = 1 이면 결과(win/fail/abort)만 g.ui.fwSortieDone 으로 돌려 주고 전역 시간은 멈춰 있다
// 함대전 지원 출격 (게임 모드 "fleetwar") — 전역 맵(fleetwarcore.js)의 전장 하나에 드론으로 직접 들어간다. cfg.fw = { p, s, obj, foe, ally, name, k, hq }
//  · 전장 = 그 행성 곁의 우주(maps/fwzones.js). 양쪽 함선이 마주 서서 포를 주고받고, 함재 드론이 뒤엉킨다. 나는 그 사이로 들어간다
//  · 들어갈 때: 시점이 아군 함선 사이를 지나 내 드론으로 내려앉는다(2.6초, 누르면 건너뛴다)
//  · 승리 조건은 들어갈 때 하나가 정해진다 (FW.OBJ): 함선 격파 · 주력함 격침 · 적장 격파 · 수송선 저격 · 수송선 호위 · 숨겨진 기지 · 생존 · 지점 점령 · 통신탑 파괴 · 증원 차단
//    달성하면 바로 끝나고 그 전장의 우세가 크게 넘어온다. 격추되면 실패(우세가 조금 밀리고 한동안 다시 나갈 수 없다). 일시정지 화면의 '철수' 로 물러날 수 있다
//  · 싸우는 동안에도 전역은 흐른다: 화면 왼쪽 위에 전장마다 우세 막대 · 남은 시간. 전역이 끝나면 출격도 끝난다
//  · 그리기: 선체는 종류마다 InstancedMesh. 포탄·광선은 풀을 돌려 쓴다. 번쩍임·점멸·슬로모션 없음 (선체의 등은 늘 켜져 있다)
import * as THREE from "../../vendor/three.module.min.js";
import { registerMode } from "../session.js";
import { CombatMode } from "./combatmode.js";
import { drawCombatHud } from "../combathud.js";
import { fleetMats, turretGeos, allyShip, eiaShip, ailShip, megaShip } from "../fleetmodels.js";
import { toonMat } from "../toon.js";
import { FW_MID as MID } from "../maps/fwzones.js";
import * as FW from "../fleetwarcore.js";

const V3 = THREE.Vector3, PI = Math.PI;
const _a = new V3(), _b = new V3(), _c = new V3(), _d = new V3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), _s = new V3(), _e = new THREE.Euler();
const UP = new V3(0, 1, 0), ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rnd = (a, b) => a + Math.random() * (b - a);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const clock = (t) => `${Math.floor(Math.max(0, t) / 60)}:${String(Math.floor(Math.max(0, t) % 60)).padStart(2, "0")}`;

// 함선 제원: es 호위함 · cr 순양함 · bb 주력함 · fl 기함(본진) · tr 수송선
const SPEC = {
  es: { name: "호위함", hp: 520, sc: 0.66, spd: 16, turn: 0.42, rng: 190, n: 2, cd: 1.5, dmg: 9, pw: 1 },
  cr: { name: "순양함", hp: 1300, sc: 1.15, spd: 11, turn: 0.28, rng: 250, n: 4, cd: 1.9, dmg: 12, pw: 3 },
  bb: { name: "주력함", hp: 3400, sc: 1.8, big: true, spd: 6.5, turn: 0.17, rng: 330, n: 6, cd: 2.5, dmg: 20, beam: 200, pw: 8 },
  fl: { name: "기함", hp: 15000, sc: 1, big: true, mega: true, spd: 3.5, turn: 0.06, rng: 520, n: 10, cd: 2.2, dmg: 22, beam: 360, pw: 25 },
  tr: { name: "수송선", hp: 900, sc: 1.05, big: true, spd: 12, turn: 0.2, rng: 0, n: 0, cd: 9, dmg: 0, pw: 1 },
};
const TIER = { low: { cap: 5, shot: 100, deco: 10, bot: [2, 3] }, med: { cap: 7, shot: 170, deco: 22, bot: [3, 4] }, high: { cap: 9, shot: 280, deco: 44, bot: [3, 5] } };
const SHOT_V = 300, TIME_LIMIT = 240, SHIP_K = 0.3;   // 함선끼리의 포격은 약하게: 전장이 내가 있는 동안 버틴다
const TCOL = { ally: 0x7fd0ff, eia: 0xff6a4a, ail: 0xd070ff };
const NAMES = { ally: "연합", eia: "기계 함대", ail: "에일" };

function instFx(mat) { const m = mat.clone(); m.vertexShader = m.vertexShader.replace("modelViewMatrix * vec4(", "modelViewMatrix * instanceMatrix * vec4("); return m; }

// ── 함선 전투 (배경이자 표적) ──
class Battle {
  constructor(mode, fw) {
    this.mode = mode; this.s = mode.s; this.c = mode.combat; this.w = this.s.world; this.fx = this.s.fx;
    const q = this.s.game.q === "ultra" ? "high" : this.s.game.q || "med";
    this.T = TIER[q] || TIER.med; this.q = q;
    this.style = ["ally", fw.p >= 4 ? "ail" : "eia"]; this.dk = fw.dk;
    this.mats = fleetMats(); this.fxMat = instFx(this.mats.fx);   // 효과 재질의 시간은 흐르게 두지 않는다 (등이 깜빡이지 않는다)
    this.ships = []; this.t = 0; this.batches = {}; this.slotN = [0, 0];
    this.mod = { aAtk: 1, aDef: 1, aReg: 0, bAtk: 1, bDef: 1, burn: 0 };   // 이 전장에 걸린 전술 카드 효과 (모드가 전역에서 읽어 넣는다)
    const scene = this.w.scene, hi = q === "high", cap = this.T.cap;
    const inst = (geo, mat, n) => { const im = new THREE.InstancedMesh(geo, mat, n); im.frustumCulled = false; im.count = 0; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); for (let i = 0; i < n; i++) im.setMatrixAt(i, ZERO); scene.add(im); return im; };
    const mega = [fw.hq === 1, fw.hq === 2];
    for (const side of [0, 1]) for (const kind of ["s", "b", "f"]) {
      if (kind === "f" && !mega[side]) continue;
      const st = this.style[side], n = kind === "f" ? 1 : kind === "b" ? 5 : cap + 4;
      const model = kind === "f" ? megaShip(st, this.mats, 3 + side) : (st === "ally" ? allyShip : st === "eia" ? eiaShip : ailShip)(kind === "b", this.mats, 3 + side * 10 + (kind === "b" ? 1 : 0));
      const ud = model.userData, meshes = [];
      if (ud.coneGeo) { ud.coneGeo.dispose(); ud.coneMat.dispose(); }
      for (const key of ["metal", "matte", "glow", "fx"]) {
        const src = ud.meshes[key]; if (!src) continue;
        const im = inst(src.geometry, key === "fx" ? this.fxMat : this.mats[key], n);
        if (key === "fx") { im.renderOrder = 3; src.material.dispose(); }
        meshes.push(im);
      }
      const B = { used: new Set(), meshes, TN: 0, cap: n, free: Array.from({ length: n }, (_, i) => n - 1 - i), L: ud.L, W: ud.W, H: ud.H, boxes: ud.boxes, geos: [] };
      if (hi || kind !== "s") {
        const tg = turretGeos(st), TN = ud.turrets.length;
        B.tb = inst(tg.body, this.mats.metal, n * TN); B.tr = inst(tg.barrel, this.mats.matte, n * TN); B.TN = TN; B.geos = [tg.body, tg.barrel];
        B.tl = ud.turrets.map((t) => { _q.setFromAxisAngle(UP, t.rest); if (t.under) _q.multiply(_q2.setFromAxisAngle(new V3(0, 0, 1), PI)); return { body: new THREE.Matrix4().compose(t.p, _q, _s.setScalar(t.s)).clone(), barrel: new THREE.Matrix4().compose(_a.set(0, 0.95, -0.9).multiplyScalar(t.s).applyQuaternion(_q).add(t.p), _q, _s.setScalar(t.s)).clone() }; });
      }
      this.batches[side + kind] = B;
    }
    const sg = new THREE.BoxGeometry(1, 1, 1); sg.translate(0, 0, 0.5);
    this.shotM = new THREE.InstancedMesh(sg, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }), this.T.shot);
    this.shotM.frustumCulled = false; this.shotM.count = 0; this.shotM.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.shotM.renderOrder = 20; scene.add(this.shotM);
    this.shots = []; for (let i = 0; i < this.T.shot; i++) this.shots.push({ on: false, delay: 0, t: 0, T: 1, from: new V3(), to: new V3(), q: new THREE.Quaternion(), col: new THREE.Color(), w: 1, len: 10, tgt: null, src: null, dmg: 0, hit: true });
    this.shotI = 0; this.shotGeo = sg;
    this.beamGeo = new THREE.CylinderGeometry(1, 1, 1, 8, 1, true); this.beamGeo.rotateX(PI / 2); this.beamGeo.translate(0, 0, 0.5);
    this.beams = [];
    for (let i = 0; i < 4; i++) {
      const m = new THREE.Mesh(this.beamGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
      m.visible = false; m.frustumCulled = false; m.renderOrder = 21; scene.add(m);
      this.beams.push({ m, on: false, t: 0, src: null, tgt: null, done: false, w: 1 });
    }
    // 멀리 뒤엉킨 함재기 떼 (장식): 편마다 인스턴스 하나
    this.deco = [];
    const dg = new THREE.ConeGeometry(0.7, 3.2, 4); dg.rotateX(-PI / 2); this.decoGeo = dg;
    for (const side of [0, 1]) {
      const n = this.T.deco, im = new THREE.InstancedMesh(dg, new THREE.MeshBasicMaterial({ color: new THREE.Color(TCOL[this.style[side]]).multiplyScalar(1.5), fog: false }), n);
      im.frustumCulled = false; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(im);
      const list = []; for (let i = 0; i < n; i++) list.push({ c: new V3(rnd(-170, 170), MID + rnd(-130, 130), rnd(-380, 380)), R: rnd(40, 110), ph: rnd(0, 6.28), sp: rnd(0.25, 0.5) * (Math.random() < 0.5 ? -1 : 1), tilt: rnd(-0.6, 0.6), k: rnd(1.3, 2.4) });
      this.deco.push({ im, list });
    }
    this.flakT = 2; this.sepT = 0;
    // 처음 배치: 기함(본진) → 주력함 → 순양함 → 호위함
    const n = [fw.ally, fw.foe], small = [[Math.round(1 + n[0] * 0.8), Math.round(1.5 + n[0] * 2)], [Math.round(0.6 + n[1] * 1.1), Math.round(1.2 + n[1] * 2.4)]];
    this.flag = [null, null];
    for (const side of [0, 1]) {
      if (mega[side]) this.flag[side] = this._spawn(side, "fl");
      for (let i = 0; i < (side && n[1] > 1.45 ? 2 : 1); i++) { const sh = this._spawn(side, "bb"); if (!this.flag[side]) this.flag[side] = sh; }
      let left = cap;
      for (let i = 0; i < small[side][0] && left > 0; i++, left--) this._spawn(side, "cr");
      for (let i = 0; i < small[side][1] && left > 0; i++, left--) this._spawn(side, "es");
    }
  }
  // 대형: 기함은 뒤 가운데, 주력함은 그 앞, 나머지는 양옆 줄
  _slot(side, type, i) {
    const sg = side ? 1 : -1;
    if (type === "fl") return new V3(sg * 470, MID - 20, 0);
    if (type === "bb") return new V3(sg * (300 + (i % 2) * 30), MID + (i % 2 ? 70 : -10), i % 2 ? 190 : (i ? -200 : 0));
    const col = i % 6, row = Math.floor(i / 6), zs = col % 2 ? 1 : -1, zi = col >> 1;
    return new V3(sg * (170 + row * 50 + zi * 24 + (type === "cr" ? 36 : -20)), MID + [64, -86, 18, -40, 112, -128][(col + row * 2) % 6], zs * (100 + zi * 120 + (row % 2 ? 44 : 0)));
  }
  // 함선 하나 띄우기. o: { warp(뛰어든다), home, hpK, path(곧게 가는 속도 벡터), name }
  _spawn(side, type, o = {}) {
    const S = SPEC[type], mega = !!S.mega, bk = side + (mega ? "f" : S.big ? "b" : "s"), B = this.batches[bk];
    if (!B || !B.free.length) return null;
    const idx = B.free.pop(), sg = side ? 1 : -1, st = this.style[side];
    B.used.add(idx); this._count(B);
    const i = type === "fl" || o.home ? 0 : type === "bb" ? this.ships.filter((x) => x.side === side && x.type === "bb").length : this.slotN[side]++;
    const home = o.home || this._slot(side, type, i), node = new THREE.Object3D();
    this.w.scene.add(node);
    const hp = S.hp * (o.hpK || 1) * (side ? this.dk : 1), sc = S.sc, hi = this.q === "high";
    const actor = this.c.addProp(node, { name: o.name || `${NAMES[st]} ${S.name}`, team: side, radius: mega ? 110 : B.L * sc * 0.36, hp, maxHp: hp, static: true, targetable: !!side, flagship: true, armor: 1 });
    actor.ai = { lastHit: null, lastHitT: 0 };
    const boxes = mega ? B.boxes : hi ? B.boxes.slice(0, S.big ? 4 : 2) : [[0, 0, 0, B.W * 0.42, B.H * 0.32, B.L * 0.44]];
    const cols = this.w.rider(node, boxes.map((b) => [b[0], b[1], b[2], b[3] * sc, b[4] * sc, b[5] * sc]), side ? "enemy" : "mover");
    for (const cc of cols) cc.owner = actor;
    actor.colliders = cols;
    const sh = { side, type, S, B, idx, sg, actor, mega, node, home, pos: home.clone(), vel: new V3(), yaw: side ? PI / 2 : -PI / 2, roll: 0, pitch: 0, tgt: null, force: null, tgtT: rnd(0, 1), cool: rnd(1, 3), beamT: mega ? rnd(4, 7) : rnd(6, 12), orb: Math.random() < 0.5 ? 1 : -1,
      alive: true, deadT: 0, dieT: mega ? 7 : 4, warpT: o.warp ? 1.1 : 0, sc, ek: mega ? 4.5 : sc, R: mega ? 105 : B.L * sc * 0.5, smokeT: 0, bob: rnd(0, 6.28), path: o.path || null, tag: o.tag || "", bornT: this.t };
    if (o.pos) sh.pos.copy(o.pos);
    if (o.warp) { sh.vel.copy(home).sub(sh.pos).setLength(70); this.fx.ring(sh.pos, TCOL[st], 30 * sc + 14, 0.8); }
    if (o.path) sh.yaw = Math.atan2(-o.path.x, -o.path.z);
    actor.fwShip = sh;
    this.ships.push(sh); this._place(sh);
    return sh;
  }
  _place(sh) {
    const B = sh.B, k = sh.deadT > 0 ? Math.max(0.001, 1 - Math.max(0, sh.deadT - (sh.dieT - 0.8)) / 0.8) : 1, wz = sh.warpT > 0 ? 1 + sh.warpT * 2.2 : 1;
    _e.set(sh.pitch, sh.yaw, sh.roll, "YXZ"); _q.setFromEuler(_e);
    _m.compose(sh.pos, _q, _s.set(sh.sc * k, sh.sc * k, sh.sc * k * wz));
    for (const im of B.meshes) im.setMatrixAt(sh.idx, _m);
    if (B.TN) for (let i = 0; i < B.TN; i++) { B.tb.setMatrixAt(sh.idx * B.TN + i, _m2.multiplyMatrices(_m, B.tl[i].body)); B.tr.setMatrixAt(sh.idx * B.TN + i, _m2.multiplyMatrices(_m, B.tl[i].barrel)); }
    B.dirty = true;
    sh.node.position.copy(sh.pos); sh.node.quaternion.copy(_q);
    sh.actor.pos.copy(sh.pos); sh.actor.vel.copy(sh.vel);
  }
  _hide(sh) {
    const B = sh.B;
    for (const im of B.meshes) im.setMatrixAt(sh.idx, ZERO);
    if (B.TN) for (let i = 0; i < B.TN; i++) { B.tb.setMatrixAt(sh.idx * B.TN + i, ZERO); B.tr.setMatrixAt(sh.idx * B.TN + i, ZERO); }
    B.dirty = true; B.free.push(sh.idx); B.free.sort((a, b) => b - a); B.used.delete(sh.idx); this._count(B);
  }
  _count(B) { let n = 0; for (const i of B.used) if (i + 1 > n) n = i + 1; for (const im of B.meshes) im.count = n; if (B.TN) { B.tb.count = n * B.TN; B.tr.count = n * B.TN; } }
  alive(side) { let n = 0; for (const sh of this.ships) if (sh.alive && sh.side === side) n++; return n; }
  strength(side) { let p = 0; for (const sh of this.ships) if (sh.alive && sh.side === side) p += sh.S.pw * (0.35 + 0.65 * sh.actor.hp / sh.actor.maxHp); return p; }
  remove(sh) { if (!sh.alive) return; sh.alive = false; sh.deadT = -1; sh.actor.alive = false; sh.actor.targetable = false; sh.node.visible = false; if (this.c.lock === sh.actor) { this.c.lock = null; this.c.lockT = 0; } this.fx.ring(sh.pos, TCOL[this.style[sh.side]], 30 * sh.sc + 14, 0.8); this._hide(sh); this.w.scene.remove(sh.node); }   // 전장을 벗어난다 (뛰어나간다)

  _pick(sh) {
    if (sh.force) return sh.force.alive ? sh.force : (sh.force = null);
    let best = null, bs = 1e9;
    for (const o of this.ships) {
      if (!o.alive || o.side === sh.side || o.warpT > 0) continue;
      let d = o.pos.distanceTo(sh.pos);
      if (o === sh.tgt) d *= 0.75;
      if (d < bs) { bs = d; best = o; }
    }
    return best;
  }
  update(dt, live) {
    this.t += dt;
    const me = this.c.player;
    for (const sh of this.ships) {
      if (!sh.alive) { if (sh.deadT > 0) this._dying(sh, dt); continue; }
      if (sh.actor.hp <= 0 || !sh.actor.alive) { this._sink(sh); continue; }
      if (live) { const X = this.mod, a = sh.actor; if (sh.side === 0 && X.aReg) a.hp = Math.min(a.maxHp, a.hp + a.maxHp * 0.01 * dt); else if (sh.side === 1 && X.burn && a.hp > a.maxHp * 0.15) a.hp -= a.maxHp * 0.004 * dt; }   // 야전 수리 · 궤도 포격
      this._move(sh, dt, live);
      if (live && sh.warpT <= 0 && sh.S.n) this._fire(sh, dt);
      if (sh.actor.hp < sh.actor.maxHp * 0.45 && (sh.smokeT -= dt) <= 0) { sh.smokeT = this.q === "low" ? 0.9 : 0.45; if (sh.pos.distanceToSquared(this.s.camera.position) < 500 * 500) this.fx.smoke(this._hullPoint(sh, _a), 2.5 + sh.ek * 4, 2.2, 0.1, 1.5); }
      this._place(sh);
    }
    if ((this.sepT -= dt) <= 0) { this.sepT = 0.25; this._separate(); }
    for (const k in this.batches) { const B = this.batches[k]; if (!B.dirty) continue; B.dirty = false; for (const im of B.meshes) im.instanceMatrix.needsUpdate = true; if (B.TN) { B.tb.instanceMatrix.needsUpdate = true; B.tr.instanceMatrix.needsUpdate = true; } }
    this._shots(dt, live); this._beams(dt); this._deco(dt);
    if (live) this._flak(dt, me);
  }
  _move(sh, dt, live) {
    const S = sh.S;
    if (sh.warpT > 0) { sh.warpT -= dt; sh.pos.addScaledVector(sh.vel, dt); sh.vel.multiplyScalar(1 - dt * 1.6); return; }
    if (sh.path) { if (live) sh.pos.addScaledVector(sh.path, dt); sh.vel.copy(sh.path); sh.pos.y += Math.sin(this.t * 0.4 + sh.bob) * dt * 0.6; return; }   // 수송선: 정해진 길을 곧게 간다
    if (live && (sh.tgtT -= dt) <= 0) { sh.tgtT = rnd(1.4, 2.6); sh.tgt = this._pick(sh); }
    const t = sh.tgt && sh.tgt.alive ? sh.tgt : null, goal = _a;
    if (!t || !live) goal.copy(sh.home);
    else if (sh.force) { _b.copy(sh.pos).sub(t.pos); _b.y *= 0.3; _b.setLength(S.rng * 0.6); goal.copy(t.pos).add(_b); }
    else {
      _b.copy(sh.pos).sub(t.pos); _b.y *= 0.3; const d = _b.length() || 1; _b.multiplyScalar(1 / d);
      _c.crossVectors(_b, UP).normalize();
      goal.copy(t.pos).addScaledVector(_b, S.rng * 0.85 + (t.mega ? 90 : 0)).addScaledVector(_c, sh.orb * (sh.mega ? 0 : 55));
      goal.y = sh.home.y + (t.pos.y - MID) * 0.35;
      if (Math.abs(goal.z) > 460) sh.orb = -Math.sign(goal.z);
      // 제 편 쪽 절반을 크게 벗어나지 않는다 (양쪽 진영이 마주 선 그림을 지킨다)
      goal.x = sh.sg > 0 ? Math.max(goal.x, 90) : Math.min(goal.x, -90);
    }
    goal.y += Math.sin(this.t * 0.3 + sh.bob) * 3;
    goal.x = clamp(goal.x, -640, 640); goal.z = clamp(goal.z, -520, 520); goal.y = clamp(goal.y, 150, 520);
    if (sh.mega) { goal.copy(sh.home); }
    _b.copy(goal).sub(sh.pos); const d = _b.length();
    _b.multiplyScalar(S.spd / Math.max(d, 30));
    sh.vel.lerp(_b, Math.min(1, dt * 0.55));
    sh.pos.addScaledVector(sh.vel, dt);
    const sp = Math.hypot(sh.vel.x, sh.vel.z);
    let want = sh.yaw;
    if (sp > S.spd * 0.45 || !t) { if (sp > 0.5) want = Math.atan2(-sh.vel.x, -sh.vel.z); }
    else { const a = Math.atan2(-(t.pos.x - sh.pos.x), -(t.pos.z - sh.pos.z)); want = Math.abs(wrap(a + PI / 2 - sh.yaw)) < Math.abs(wrap(a - PI / 2 - sh.yaw)) ? a + PI / 2 : a - PI / 2; }
    const dy = wrap(want - sh.yaw);
    sh.yaw += clamp(dy, -S.turn * dt, S.turn * dt);
    sh.roll += (clamp(-dy * 0.5, -0.16, 0.16) - sh.roll) * Math.min(1, dt * 0.9);
    sh.pitch += (clamp(sh.vel.y * 0.02, -0.08, 0.08) - sh.pitch) * Math.min(1, dt * 0.8);
  }
  _separate() {
    const L = this.ships;
    for (let i = 0; i < L.length; i++) { const a = L[i]; if (!a.alive || a.warpT > 0 || a.path) continue;
      for (let j = i + 1; j < L.length; j++) { const b = L[j]; if (!b.alive || b.warpT > 0 || b.path) continue;
        _a.copy(a.pos).sub(b.pos); if (a.mega || b.mega) _a.x *= 0.3; else _a.y *= 2; const d = _a.length(), need = (a.R + b.R) * 0.8;
        if (d >= need || d < 0.01) continue;
        _a.multiplyScalar((need - d) / d * 0.5); _a.y *= 0.5;
        if (!a.mega) a.vel.addScaledVector(_a, 0.35); if (!b.mega) b.vel.addScaledVector(_a, -0.35);
      } }
  }
  _hullPoint(sh, out) { return out.set(rnd(-0.3, 0.3) * sh.B.W * sh.sc, rnd(-0.2, 0.3) * sh.B.H * sh.sc, rnd(-0.4, 0.4) * sh.B.L * sh.sc).applyAxisAngle(UP, sh.yaw).add(sh.pos); }
  _shot(src, tgt, from, to, col, w, len, dmg, delay, hit) {
    const s = this.shots[this.shotI]; this.shotI = (this.shotI + 1) % this.shots.length;
    s.on = true; s.delay = delay; s.t = 0; s.from.copy(from); s.to.copy(to); s.T = Math.max(0.08, from.distanceTo(to) / SHOT_V);
    _m.lookAt(to, from, UP); s.q.setFromRotationMatrix(_m);
    s.col.set(col); s.w = w; s.len = len; s.tgt = tgt; s.src = src; s.dmg = dmg; s.hit = hit;
  }
  _fire(sh, dt) {
    const S = sh.S, t = sh.tgt;
    if (!t || !t.alive) return;
    const X = this.mod, d = t.pos.distanceTo(sh.pos), k = (sh.force ? 1.15 : SHIP_K) * (sh.side ? this.dk * X.bAtk : X.aAtk);
    if ((sh.cool -= dt) <= 0 && d < S.rng * 1.25) {
      sh.cool = S.cd * rnd(0.85, 1.2);
      const col = TCOL[this.style[sh.side]], acc = clamp(1.15 - d / (S.rng * 2.2), 0.45, 0.9) * (sh.side && X.bAtk < 1 ? 0.75 : 1);   // 교란: 적 함포가 덜 맞는다
      for (let i = 0; i < S.n; i++) {
        const hit = Math.random() < acc;
        this._hullPoint(sh, _c); this._hullPoint(t, _d);
        if (!hit) _d.add(_b.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).multiplyScalar(t.R * 1.3 + 14)).addScaledVector(_b.copy(_d).sub(_c).normalize(), 120);
        this._shot(sh, t, _c, _d, col, Math.min(3.2, 0.9 + S.pw * 0.2), Math.min(46, 16 + S.pw * 3), S.dmg * k, i * 0.07, hit);
      }
      if (sh.pos.distanceToSquared(this.s.camera.position) < 260 * 260) this.c.snd.playAt("elaser", sh.pos, this.s.camera, 0.35, 0.6 + 0.25 / Math.min(8, S.pw), 260);
    }
    if (S.beam && (sh.beamT -= dt) <= 0 && d < S.rng * 1.3) {
      const b = this.beams.find((x) => !x.on);
      sh.beamT = sh.mega ? rnd(7, 10) : rnd(9, 13);
      if (b) { b.on = true; b.t = 0; b.src = sh; b.tgt = t; b.done = false; b.m.material.color.set(TCOL[this.style[sh.side]]); b.dmg = S.beam * k; b.w = sh.mega ? 2.4 : 1; }
    }
  }
  _hurt(t, dmg, src) {
    if (!t.alive) return;
    const a = t.actor; a.hp -= dmg * (t.side ? this.mod.bDef : this.mod.aDef);
    if (a.ai && src) { a.ai.lastHit = src.actor; a.ai.lastHitT = 4; }
    if (a.hp <= 0) this._sink(t, src);
  }
  _shots(dt, live) {
    let n = 0;
    const cam = this.s.camera.position;
    for (const s of this.shots) {
      if (!s.on) continue;
      if (s.delay > 0) { s.delay -= dt; continue; }
      s.t += dt;
      if (s.t >= s.T) {
        s.on = false;
        if (s.hit && s.tgt && live) {
          if (s.tgt.fwPlayer) this.c.damage(s.tgt.fwPlayer, s.dmg, s.src ? s.src.actor : null, s.to);
          else { this._hurt(s.tgt, s.dmg, s.src); if (s.to.distanceToSquared(cam) < 380 * 380 && Math.random() < 0.6) this.fx.spark(s.to, s.col.getHex(), 5); }
        }
        continue;
      }
      _a.lerpVectors(s.from, s.to, s.t / s.T);
      _m.compose(_a, s.q, _s.set(s.w, s.w, Math.min(s.len, s.from.distanceTo(_a) + 0.5)));
      this.shotM.setMatrixAt(n, _m); this.shotM.setColorAt(n, s.col); n++;
    }
    this.shotM.count = n;
    this.shotM.instanceMatrix.needsUpdate = true; if (this.shotM.instanceColor) this.shotM.instanceColor.needsUpdate = true;
  }
  _beams(dt) {
    for (const b of this.beams) {
      if (!b.on) continue;
      b.t += dt;
      const k = b.t / 1.5;
      if (k >= 1 || !b.src.alive) { b.on = false; b.m.visible = false; continue; }
      _a.set(0, 0, -b.src.B.L * b.src.sc * 0.42).applyAxisAngle(UP, b.src.yaw).add(b.src.pos);
      _b.copy(b.tgt.pos);
      const len = _a.distanceTo(_b), env = Math.sin(k * PI);   // 천천히 밝아졌다 사그라든다 (한 번)
      b.m.visible = true; b.m.position.copy(_a); b.m.lookAt(_b); b.m.scale.set((1 + env * 2.6) * b.w, (1 + env * 2.6) * b.w, len);
      b.m.material.opacity = 0.75 * env;
      if (!b.done && k > 0.5) { b.done = true; if (b.tgt.alive) { this._hurt(b.tgt, b.dmg, b.src); if (_b.distanceToSquared(this.s.camera.position) < 450 * 450) this.fx.explosion(_b, 1.6); } }
    }
  }
  _deco(dt) {
    for (const D of this.deco) {
      let i = 0;
      for (const f of D.list) {
        f.ph += f.sp * dt;
        const c = Math.cos(f.ph), s = Math.sin(f.ph);
        _a.set(c * f.R, Math.sin(f.ph * 1.7) * f.R * 0.35 * f.tilt, s * f.R * 0.8).add(f.c);
        _b.set(-s * f.R, Math.cos(f.ph * 1.7) * f.R * 0.6 * f.tilt, c * f.R * 0.8).multiplyScalar(Math.sign(f.sp)).add(_a);
        _m.lookAt(_b, _a, UP); _q.setFromRotationMatrix(_m);
        D.im.setMatrixAt(i++, _m.compose(_a, _q, _s.setScalar(f.k)));
      }
      D.im.instanceMatrix.needsUpdate = true;
    }
  }
  // 적함 근접 방어 사격: 가까이 온 내 드론을 노린다. 빠르게 옆으로 움직이면 잘 맞지 않는다
  _flak(dt, me) {
    if (!me || !me.alive || (this.flakT -= dt) > 0) return;
    this.flakT = rnd(0.5, 0.9) / this.dk;
    let best = null, bd = 1e9;
    for (const sh of this.ships) if (sh.alive && sh.side === 1 && sh.warpT <= 0 && sh.S.n) { const d = sh.pos.distanceTo(me.pos) - sh.R; if (d < 150 && d < bd) { bd = d; best = sh; } }
    if (!best) return;
    const sp = me.vel.length(), p = clamp(0.5 - sp / 55 + (bd < 40 ? 0.12 : 0), 0.07, 0.5) * this.mod.bAtk;
    for (let i = 0; i < 2; i++) {
      const hit = i === 0 && Math.random() < p;
      this._hullPoint(best, _c);
      _d.copy(me.pos).addScaledVector(me.vel, Math.min(0.5, bd / SHOT_V));
      if (!hit) _d.add(_b.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).multiplyScalar(5)).addScaledVector(_b.copy(_d).sub(_c).normalize(), 60);
      this._shot(best, { fwPlayer: me, alive: true }, _c, _d, 0xffd28a, 0.3, 6, 6 * this.dk, i * 0.1, hit);
    }
  }
  _sink(sh, src) {
    if (!sh.alive) return;
    sh.alive = false; sh.deadT = 0.001; sh.actor.hp = 0;
    if (sh.actor.alive) { sh.actor.alive = false; if (this.c.lock === sh.actor) { this.c.lock = null; this.c.lockT = 0; } }
    sh.actor.targetable = false; sh.node.visible = false;
    for (const b of this.beams) if (b.on && b.src === sh) { b.on = false; b.m.visible = false; }
    const near = sh.mega || sh.pos.distanceToSquared(this.s.camera.position) < 700 * 700;
    if (near) { this.fx.explosion(sh.pos, 2 + sh.ek * 3); this.fx.ring(sh.pos, 0xffd9b0, sh.R * 1.6, 0.9); }
    this.c.snd.playAt("explode", sh.pos, this.s.camera, 0.9, 0.7, 700);
    this.mode.onShipDown(sh, src);
  }
  // 가라앉는 중: 기울며 처지고, 선체 여기저기서 터지다가 마지막에 크게 터지고 사라진다
  _dying(sh, dt) {
    const t0 = sh.deadT, T = sh.dieT, tb = T - 0.8; sh.deadT += dt;
    if (sh.deadT >= T) { sh.deadT = -1; this._hide(sh); this.w.scene.remove(sh.node); return; }
    sh.vel.multiplyScalar(1 - dt * 0.4); sh.vel.y -= dt * (sh.mega ? 1.2 : 2.2);
    sh.pos.addScaledVector(sh.vel, dt);
    sh.roll += dt * (sh.mega ? 0.04 : 0.11) * sh.orb; sh.pitch -= dt * (sh.mega ? 0.02 : 0.05);
    const near = sh.mega || sh.pos.distanceToSquared(this.s.camera.position) < 600 * 600, step = sh.mega ? 0.22 : 0.35;
    if (near && Math.floor(sh.deadT / step) !== Math.floor(t0 / step) && sh.deadT < tb) { this._hullPoint(sh, _a); this.fx.explosion(_a, 0.8 + sh.ek * 1.2); this.fx.smoke(_a, 3 + sh.ek * 4, 2.4, 0.08, 2); }
    if (t0 < tb && sh.deadT >= tb) {
      if (near) { this.fx.destroy(sh.pos, 2.5 + sh.ek * 3.5); this.fx.debrisBurst(sh.pos, 0x4a505e, this.q === "low" ? 8 : sh.mega ? 30 : 18, sh.mega ? 60 : 22, 0.8 + sh.ek); }
      this.c.snd.playAt("farboom", sh.pos, this.s.camera, 1, sh.mega ? 0.7 : 1, sh.mega ? 2000 : 900);
    }
    this._place(sh);
  }
  dispose() {
    const sc = this.w.scene;
    for (const k in this.batches) { const B = this.batches[k]; for (const im of [...B.meshes, B.tb, B.tr]) if (im) { sc.remove(im); im.dispose(); } for (const g of B.geos || []) g.dispose(); for (const im of B.meshes) im.geometry.dispose(); }
    sc.remove(this.shotM); this.shotM.dispose(); this.shotM.material.dispose(); this.shotGeo.dispose();
    for (const b of this.beams) { sc.remove(b.m); b.m.material.dispose(); } this.beamGeo.dispose();
    for (const D of this.deco) { sc.remove(D.im); D.im.material.dispose(); D.im.dispose(); } this.decoGeo.dispose();
    for (const sh of this.ships) sc.remove(sh.node);
    this.mats.dispose(); this.fxMat.dispose();
  }
}

// ── 모드 ──
export class FleetWarMode extends CombatMode {
  constructor(session, cfg) {
    super(session, cfg);
    const st = FW.load(), live = !!(cfg.fw && !cfg.fwTest && st && st.th && st.th.sortie);
    const b = Object.assign({ p: 3, s: -1, obj: "hunt", foe: 1, ally: 1, name: "", k: "open", hq: 0 }, cfg.fw || {});
    b.dk = { easy: 0.8, normal: 1, mid: 1.1, hard: 1.2 }[cfg.difficulty] || 1;
    this.fw = b; this.st = live ? st : null;
    if (!cfg.fw) cfg.fwTest = true;
    cfg.faction = b.p >= 4 ? "ail" : undefined;
    this.title = b.name || FW.PLANETS[b.p].name;
    this.ambience = null; this.chatter = null; this.drama = null;   // 지상 전장 분위기·무전·반전 사건은 쓰지 않는다
    this.count = 2.6; this._lastBeep = 0;   // 진입 연출 동안은 숫자·신호음 없이
    this.over = null; this.acc = 0; this.saveT = 0; this.items = []; this.own = [];
    this.O = { k: b.obj, n: 0, need: 1, t: 0, lost: 0 };
  }

  start() {
    const c = this.initCombat({ onKill: (a, k) => this._onKill(a, k), onDamage: (a, amt, k) => { if (a.fwShip && k && !k.isPlayer && !k.fwShip) a.hp = Math.min(a.maxHp, a.hp + amt); },   // 함재 드론은 함선에 피해를 주지 못한다 (함선은 함포와 내 드론만)
      spawnPoint: (a) => this._spawnPt(a), botGoal: (a) => this._botGoal(a) });
    c.barkNext = Infinity;   // 무전 없음
    this.arm = new Battle(this, this.fw);
    const sp = this._spawnPt(this.me);
    this.placePlayer(sp.pos, sp.yaw);
    this.p0 = sp.pos.clone();
    const T = this.arm.T, f = this.fw;
    for (let i = 0; i < T.bot[0]; i++) c.spawnBot({ kind: "ace", team: 0, respawns: true, name: `편대 ${i + 1}`, pos: this._spawnPt({ team: 0 }).pos });
    const ne = Math.max(2, Math.round(T.bot[1] * (0.6 + f.foe * 0.4)));
    for (let i = 0; i < ne; i++) c.spawnBot({ kind: i % 3 === 2 ? "jet" : i % 4 === 3 ? "ace" : "grunt", team: 1, respawns: true, pos: this._spawnPt({ team: 1 }).pos });
    this._setup();
    this._skip = () => { if (this.state === "countdown" && this.count > 0.5 && this.count < 2.3) this.count = 0.5; };
    addEventListener("pointerdown", this._skip); addEventListener("keydown", this._skip);
  }
  onGo() { try { this.s.game.music.setBoss(true); } catch (_) { /* 곡 전환 실패는 무시 */ } }

  // ── 승리 조건 준비 ──
  _mat(c, o) { const m = toonMat(Object.assign({ color: c }, o)); this.own.push(m); return m; }
  _geo(g) { this.own.push(g); return g; }
  // 구조물(통신탑 · 기지): 바위 위에 선 작은 시설. 돌려주는 값 = { node, actor, pos, ... }
  _struct(kind, pos, hp, name, targetable = true) {
    const G = this._G || (this._G = { rock: this._geo(new THREE.IcosahedronGeometry(1, 1)), box: this._geo(new THREE.BoxGeometry(1, 1, 1)), cyl: this._geo(new THREE.CylinderGeometry(1, 1, 1, 10)), dish: this._geo(new THREE.ConeGeometry(1, 0.5, 14, 1, true)), dome: this._geo(new THREE.SphereGeometry(1, 14, 8, 0, PI * 2, 0, PI / 2)),
      mRock: this._mat(0x5a5650, { flatShading: true }), mDark: this._mat(0x2c313b), mHull: this._mat(0x6a7484), mRed: (() => { const m = new THREE.MeshBasicMaterial({ color: 0xff5a3a }); this.own.push(m); return m; })(), mAmb: (() => { const m = new THREE.MeshBasicMaterial({ color: 0xffc860 }); this.own.push(m); return m; })() });
    const node = new THREE.Group(), put = (g, m, x, y, z, sx, sy, sz, rx = 0, rz = 0) => { const e = new THREE.Mesh(g, m); e.position.set(x, y, z); e.scale.set(sx, sy, sz); e.rotation.set(rx, 0, rz); node.add(e); return e; };
    put(G.rock, G.mRock, 0, -14, 0, 20, 12, 18).rotation.y = rnd(0, 6);
    if (kind === "relay") {
      put(G.cyl, G.mDark, 0, 0, 0, 5, 4, 5); put(G.cyl, G.mHull, 0, 15, 0, 1.1, 28, 1.1); put(G.box, G.mDark, 0, 20, 0, 9, 0.6, 0.6); put(G.box, G.mDark, 0, 26, 0, 0.6, 0.6, 7);
      put(G.dish, G.mHull, 3.5, 12, 0, 5, 5, 5, 0, -PI / 2.6).material.side = THREE.DoubleSide; put(G.rock, G.mAmb, 0, 30, 0, 1.1, 1.1, 1.1);
    } else {
      put(G.dome, G.mHull, 0, -3, 0, 9, 8, 9); put(G.box, G.mDark, 9, -1, 3, 7, 5, 8); put(G.box, G.mDark, -8, -1, -4, 6, 4, 10); put(G.cyl, G.mDark, -4, 6, 5, 0.5, 9, 0.5);
      node.userData.lamp = put(G.rock, G.mAmb, 0, 5.6, 0, 1.2, 0.8, 1.2);
    }
    node.position.copy(pos); this.s.world.scene.add(node);
    const actor = this.combat.addProp(node, { name, team: 1, radius: 13, hp, maxHp: hp, static: true, targetable, flagship: true, armor: 1 });
    actor.ai = { lastHit: null, lastHitT: 0 }; actor.pos.copy(pos);
    const cols = this.s.world.rider(node, [[0, -14, 0, 16, 10, 15], [0, 4, 0, 8, 8, 8]], "enemy");
    for (const cc of cols.slice(1)) cc.owner = actor;
    actor.colliders = cols;
    const it = { kind, node, actor, pos: pos.clone(), alive: true, G };
    actor.fwItem = it; this.items.push(it);
    return it;
  }
  _wave(n, kinds, at) { for (let i = 0; i < n; i++) this.combat.spawnBot({ kind: kinds[i % kinds.length], team: 1, respawns: false, temp: true, pos: _a.copy(at).add(_b.set(rnd(-30, 30), rnd(-20, 20), rnd(-30, 30))).clone() }); }
  _setup() {
    const O = this.O, A = this.arm, f = this.fw, sgn = () => (Math.random() < 0.5 ? -1 : 1);
    const foes = (t) => A.ships.filter((x) => x.side === 1 && x.alive && (!t || x.type === t));
    if (O.k === "hunt") O.need = Math.min(3, foes().filter((x) => x.type === "es" || x.type === "cr").length) || 1;
    else if (O.k === "capital") { O.tgt = foes("bb")[0] || foes()[0]; if (O.tgt) O.tgt.actor.name = "적 주력함"; }
    else if (O.k === "ace") { O.ace = this.combat.spawnBot({ kind: "gunship", team: 1, respawns: false, name: "적장", hpScale: 2.1 * f.dk, pos: new V3(210, MID + 40, sgn() * 120) }); this._wave(2, ["ace"], _c.set(230, MID + 40, 0)); }
    else if (O.k === "convoy") { O.need = 2; O.left = 3; for (let i = 0; i < 3; i++) { const sh = A._spawn(1, "tr", { home: new V3(120 + i * 46, MID + 70 - i * 38, -470 - i * 60), path: new V3(0, 0, 12.5), name: "적 수송선", tag: "convoy" }); if (!sh) O.left--; } }
    else if (O.k === "escort") { O.tr = A._spawn(0, "tr", { home: new V3(-70, MID + 46, -450), path: new V3(0, 0, 10.5), name: "아군 수송선", hpK: 1.25 / f.dk, tag: "escort" }); O.raidT = [7, 30, 52]; }
    else if (O.k === "base") {
      const n = 4, real = (Math.random() * n) | 0; O.sites = [];
      for (let i = 0; i < n; i++) { const it = this._struct("base", new V3(60 + (i % 2) * 150 + rnd(-20, 20), MID + [-110, 120, 90, -130][i] + rnd(-20, 20), (i - 1.5) * 210 + rnd(-30, 30)), 650 * f.dk, "?", false); it.real = i === real; it.seen = false; it.trap = i % 2 ? "alarm" : "trap"; O.sites.push(it); }
    }
    else if (O.k === "hold") { O.need = 70; O.waveT = 6; }
    else if (O.k === "point") {
      O.need = 18; O.pos = new V3(rnd(-20, 60), MID + rnd(-70, 90), sgn() * rnd(60, 240)); O.R = 48;
      const g = this._geo(new THREE.TorusGeometry(O.R, 0.8, 6, 48)), m = new THREE.MeshBasicMaterial({ color: 0xffc860, transparent: true, opacity: 0.8, fog: false }); this.own.push(m);
      O.ring = new THREE.Mesh(g, m); O.ring.rotation.x = PI / 2; O.ring.position.copy(O.pos); this.s.world.scene.add(O.ring);
      const g2 = this._geo(new THREE.OctahedronGeometry(3)); O.core = new THREE.Mesh(g2, m); O.core.position.copy(O.pos); this.s.world.scene.add(O.core);
    }
    else if (O.k === "relay") { O.need = 3; for (let i = 0; i < 3; i++) this._struct("relay", new V3(80 + rnd(0, 110), MID + [90, -80, 30][i] + rnd(-20, 20), (i - 1) * 250 + rnd(-40, 40)), 420 * f.dk, "통신탑"); }
    else if (O.k === "block") { O.need = 3; O.pass = 0; O.maxPass = 3; O.nextT = 5; O.sent = 0; O.total = 6; }
  }
  // 승리 조건 진행 (run 상태에서 매 프레임)
  _objective(dt) {
    const O = this.O, A = this.arm, me = this.me;
    if (O.k === "capital") { if (!O.tgt || !O.tgt.alive) this._end("win"); }
    else if (O.k === "convoy") {
      for (const sh of A.ships) if (sh.alive && sh.tag === "convoy" && sh.pos.z > 480) { A.remove(sh); O.left--; O.lost++; }
      if (O.n >= O.need) this._end("win"); else if (O.n + O.left < O.need) this._end("lose");
    }
    else if (O.k === "escort") {
      const tr = O.tr;
      if (!tr || !tr.alive) return void this._end(tr ? "lose" : "win");
      if (tr.pos.z > 450) return void this._end("win");
      O.n = clamp((tr.pos.z + 450) / 900, 0, 1);
      if (O.raidT.length && this.time >= O.raidT[0]) { O.raidT.shift(); const sh = A._spawn(1, "es", { warp: true, pos: new V3(260, tr.pos.y + rnd(-40, 60), tr.pos.z + rnd(60, 160)), home: new V3(60, tr.pos.y + 30, tr.pos.z + 120), name: "습격함", tag: "raid" }); if (sh) sh.force = tr; this._wave(2, ["grunt", "kamikaze"], _c.set(200, tr.pos.y, tr.pos.z + 100)); }
    }
    else if (O.k === "base") {
      for (const it of O.sites) {
        if (it.seen || !me.alive || it.pos.distanceToSquared(me.pos) > 75 * 75) continue;
        it.seen = true;
        if (it.real) { it.actor.targetable = true; it.actor.name = "숨겨진 기지"; it.node.userData.lamp.material = it.G.mRed; this.note("기지 발견", "#ffd24a"); }
        else { it.alive = false; it.node.userData.lamp.visible = false; this.note(it.trap === "trap" ? "함정" : "경보 — 적 증원", "#ff8a7a"); this._wave(it.trap === "trap" ? 3 : 2, it.trap === "trap" ? ["kamikaze"] : ["ace", "grunt"], _c.copy(it.pos).add(_d.set(40, 30, 0))); }
      }
    }
    else if (O.k === "hold") {
      O.n = this.time;
      if ((O.waveT -= dt) <= 0) { O.waveT = 13; this._wave(2 + (this.time > 35 ? 1 : 0), ["grunt", "kamikaze", "ace"], _c.set(150, me.pos.y + 20, me.pos.z + rnd(-120, 120))); }
      if (this.time >= O.need) this._end("win");
    }
    else if (O.k === "point") {
      const inside = me.alive && me.pos.distanceToSquared(O.pos) < O.R * O.R;
      let foe = false; if (inside) for (const a of this.combat.actors) if (a.alive && a.team === 1 && a.kind !== "prop" && a.pos.distanceToSquared(O.pos) < O.R * O.R) { foe = true; break; }
      if (inside && !foe) O.n += dt;
      O.ring.material.color.setHex(inside ? (foe ? 0xff6a50 : 0x4fe0ff) : 0xffc860);
      if ((O.waveT = (O.waveT ?? 9) - dt) <= 0) { O.waveT = 16; this._wave(2, ["grunt", "ace"], _c.copy(O.pos).add(_d.set(120, 20, 0))); }
      if (O.n >= O.need) this._end("win");
    }
    else if (O.k === "block") {
      if (O.sent < O.total && this.time >= O.nextT) { O.nextT = this.time + 17; O.sent++; const z = (Math.random() < 0.5 ? -1 : 1) * rnd(260, 420), y = MID + rnd(-110, 120); A._spawn(1, "es", { warp: true, pos: new V3(610, y, z), home: new V3(200 + rnd(0, 60), y, z * 0.5), name: "증원함", hpK: 1.2, tag: "reinf" }); }
      for (const sh of A.ships) if (sh.alive && sh.tag === "reinf" && A.t - sh.bornT > 30) { sh.tag = ""; O.pass++; this.note("증원 합류", "#ff8a7a"); }
      if (O.n >= O.need) this._end("win"); else if (O.pass >= O.maxPass || (O.sent >= O.total && O.n + A.ships.filter((x) => x.alive && x.tag === "reinf").length < O.need)) this._end("lose");
    }
    else if (O.n >= O.need) this._end("win");
  }
  _onKill(a, k) {
    const O = this.O;
    if (a.isPlayer) return void this._end("fail");
    if (a.fwShip) this.arm._sink(a.fwShip, k && k.fwShip ? k.fwShip : null);
    else if (a === O.ace) this._end("win");
    else if (a.fwItem && a.fwItem.alive) {
      const it = a.fwItem; it.alive = false; it.node.visible = false;
      this.s.fx.destroy(it.pos, 4); this.s.fx.debrisBurst(it.pos, 0x4a505e, 14, 24, 1.4);
      if (it.kind === "relay") { O.n++; if (O.n < O.need) this.note(`통신탑 ${O.n}/${O.need}`, "#ffd24a"); }
      else if (it.real) this._end("win");
    }
  }
  onShipDown(sh) {
    const O = this.O;
    if (sh.side === 1) {
      if (O.k === "hunt" && (sh.type === "es" || sh.type === "cr")) O.n++;
      else if (O.k === "convoy" && sh.tag === "convoy") { O.n++; O.left--; }
      else if (O.k === "block" && sh.tag === "reinf") O.n++;
    }
  }
  note(text, color) { this.s.hud.toast(text, color, 1.6, 20); }

  _anchor(side) { const f = this.arm.flag[side]; if (f && f.alive) return f; let best = null; for (const sh of this.arm.ships) if (sh.alive && sh.side === side && sh.warpT <= 0 && !sh.path && (!best || sh.S.pw > best.S.pw)) best = sh; return best; }
  _spawnPt(a) {
    const side = a.team === 1 ? 1 : 0, sh = this.arm && this._anchor(side), sg = side ? 1 : -1;
    const pos = !sh ? new V3(sg * 280 + rnd(-10, 10), MID + rnd(-10, 20), rnd(-30, 30))
      : sh.mega ? sh.pos.clone().add(new V3(-sg * rnd(150, 190), rnd(34, 50), rnd(-60, 60)))
        : sh.pos.clone().add(new V3(-sg * (sh.R * 0.4 + 26) + rnd(-8, 8), sh.B.H * sh.sc * 0.6 + 16 + rnd(0, 8), rnd(-20, 20)));
    return { pos, yaw: side ? PI / 2 : -PI / 2 };
  }
  _botGoal(a) {
    if (a.ai.target || a.ai.goal) return null;
    const g = a.fwG || (a.fwG = new V3()), sh = this._anchor(a.team === 1 ? 1 : 0), ph = this.time * 0.25 + a.id, r = sh && sh.mega ? 150 : 70;
    if (sh) g.set(Math.cos(ph) * r, (sh.mega ? 80 : 26) + Math.sin(ph * 0.7) * 14, Math.sin(ph) * r).add(sh.pos); else g.set(0, MID, 0);
    return g;
  }

  update(dt) {
    const s = this.s, A = this.arm, b = s.player.body;
    // 진입 연출: 아군 함선 뒤 위에서 내 드론 자리로 내려앉는다. 끝자락에 조종 시점으로 섞여 들어간다
    if (this.state === "countdown") {
      const T0 = 2.6, k = clamp(1 - this.count / T0, 0, 1), e = k * k * (3 - 2 * k), p = this.p0;
      const cam = this._cam || (this._cam = { pos: [0, 0, 0], look: [0, 0, 0], fov: 62, mix: 1 });
      cam.pos[0] = p.x - 230 * (1 - e) - 7; cam.pos[1] = p.y + 90 * (1 - e) * (1 - e) + 2; cam.pos[2] = p.z + 130 * (1 - e) * (1 - e * 0.5);
      cam.look[0] = p.x + 220; cam.look[1] = p.y - 30 * (1 - e); cam.look[2] = p.z - 40 * (1 - e);
      cam.mix = clamp((1 - k) / 0.22, 0, 1); cam.fov = 62 + 10 * e;
      s.debugCam = cam;
      if (this.count - dt <= 0) { this.state = "run"; s.debugCam = null; this.onGo(); }
    }
    super.update(dt);
    // 전역은 계속 흐른다
    const st = this.st, Tt = st && st.th;
    if (Tt && !this.over) {
      this.acc += dt; let n = 0;
      while (this.acc >= 0.2 && !Tt.over && n++ < 10) { FW.step(Tt, 0.2); this.acc -= 0.2; }
      Tt.ev.length = 0;
      if ((this.saveT += dt) > 8) { this.saveT = 0; FW.store(st); }
      if (Tt.over) this._end("abort");
      if ((this.modT = (this.modT || 0) - dt) <= 0 && Tt.S[this.fw.s]) { this.modT = 0.5; Object.assign(A.mod, FW.mods(Tt, this.fw.s)); this.fxL = FW.effects(Tt, this.fw.s); }
    }
    if (this.state === "countdown") { A.update(dt, false); return; }
    A.update(dt, this.state === "run" && !this.over);
    if (b.pos.y < 110) b.vel.y += (110 - b.pos.y) * 0.9 * dt + 12 * dt;   // 보이지 않는 바닥 대신: 낮게 내려가면 부드럽게 밀어 올린다
    if (this.O.core) this.O.core.rotation.y += dt * 0.5;
    if (this.over) { if ((this.over.t += dt) > 1.5 && !this.left) { this.left = true; setTimeout(() => this._leave(), 0); } return; }
    if (this.state !== "run") return;
    this._objective(dt);
    if (!this.over && this.time >= TIME_LIMIT) this._end("lose");
  }
  // 끝: win 달성 · fail 격추 · lose 조건 실패 · abort 철수/전역 종료. 잠깐 뒤 전역 화면으로 돌아간다
  _end(res) {
    if (this.over || this.state === "done") return;
    if (this.state === "countdown") { this.state = "run"; this.s.debugCam = null; }
    this.over = { res, t: 0 }; this.combat.frozen = true;
    this.s.game.sound.play(res === "win" ? "win" : res === "abort" ? "click" : "fail");
  }
  _leave() {
    const res = this.over ? this.over.res : "abort", st = this.st, g = this.s.game;
    if (g.session !== this.s) return;
    if (this.fw.rb) { g.ui.fwSortieDone({ res: res === "lose" ? "fail" : res }); return; }   // 지역 전투(턴제)에서 나온 출격: 결과를 돌려 주고 같은 턴으로
    if (st && st.th) { const rep = FW.sortieEnd(st, res === "lose" ? "fail" : res); FW.store(st); g.ui.fwSortieDone(rep); return; }
    if (this.st) { g.ui.fwSortieDone(null); return; }
    this.state = "run"; this.finish({ win: res === "win", title: res === "win" ? `${FW.OBJ[this.O.k].name} 달성` : "출격 실패", sub: this.title, lines: [] });
  }
  // 일시정지 화면의 '철수'
  abort() { if (!this.over) this.over = { res: "abort", t: 9 }; this.left = true; this._leave(); if (this.s.game.session === this.s) this.s.game.quit(); }
  // 시험·개발용: 바로 끝낸다
  forceEnd(res = "win") { this._end(res); if (this.over) this.over.t = 9; }

  // 승리 조건 표시: [글자, 0~1 진행(없으면 -1)]
  _prog() {
    const O = this.O, nm = FW.OBJ[O.k].name;
    if (O.k === "hold") return [`${nm} ${clock(O.need - this.time)}`, this.time / O.need];
    if (O.k === "point") return [nm, O.n / O.need];
    if (O.k === "escort") return [nm, O.n];
    if (O.k === "capital") return [nm, O.tgt ? 1 - clamp(O.tgt.actor.hp / O.tgt.actor.maxHp, 0, 1) : 1];
    if (O.k === "ace") return [nm, O.ace ? 1 - clamp(O.ace.hp / O.ace.maxHp, 0, 1) : 1];
    if (O.k === "base") return [`${nm} ${O.sites.filter((x) => x.seen).length}/${O.sites.length}`, -1];
    if (O.k === "block") return [`${nm} ${O.n}/${O.need}`, -1];
    return [`${nm} ${O.n}/${O.need}`, -1];
  }
  missionObjective(o) {
    const O = this.O, me = this.me; let p = null, label = FW.OBJ[O.k].name;
    const near = (L) => { let bd = 1e12; for (const x of L) { const d = x.pos.distanceToSquared(me.pos); if (d < bd) { bd = d; p = x.pos; } } };
    if (O.k === "capital" && O.tgt && O.tgt.alive) p = O.tgt.pos;
    else if (O.k === "ace" && O.ace && O.ace.alive) p = O.ace.pos;
    else if (O.k === "escort" && O.tr && O.tr.alive) { const r = this.arm.ships.find((x) => x.alive && x.tag === "raid"); p = r ? r.pos : O.tr.pos; label = r ? "습격함" : "수송선"; }
    else if (O.k === "point") p = O.pos;
    else if (O.k === "convoy") near(this.arm.ships.filter((x) => x.alive && x.tag === "convoy"));
    else if (O.k === "block") near(this.arm.ships.filter((x) => x.alive && x.tag === "reinf"));
    else if (O.k === "hunt") near(this.arm.ships.filter((x) => x.alive && x.side === 1 && (x.type === "es" || x.type === "cr")));
    else if (O.k === "relay") near(this.items.filter((x) => x.alive));
    else if (O.k === "base") { const real = O.sites.find((x) => x.real && x.seen && x.alive); if (real) p = real.pos; else { near(O.sites.filter((x) => !x.seen)); label = "?"; } }
    if (!p) return null;
    o.pos = p; o.label = label; o.color = "#ffd24a";
    return o;
  }

  hud(h) {
    drawCombatHud(this.combat, h);
    const g = h.g, u = h.u, L = h.L;
    if (this.state === "countdown") { const k = clamp(1 - this.count / 2.6, 0, 1); if (k < 0.18) { g.fillStyle = `rgba(2,5,12,${1 - k / 0.18})`; g.fillRect(0, 0, h.W, h.H); } return; }   // 어둠에서 밝아진다 (전역 화면의 어두워짐을 잇는다)
    if (h.lvl !== "off") {
      // 위 가운데: 승리 조건 한 줄 + 진행 막대
      const [txt, k] = this._prog(), w = 190 * u, y = L.t + 2 * u;
      h.plate(L.cx - w / 2, y, w, 30 * u, { accent: "#ffd24a", skew: 0.14 });
      h.text(txt, L.cx, y + (k >= 0 ? 12 : 15) * u, { size: 15, align: "center", base: "middle", color: "#fff", shadow: false });
      if (k >= 0) { g.fillStyle = "rgba(255,255,255,0.16)"; g.fillRect(L.cx - w / 2 + 14 * u, y + 22 * u, w - 28 * u, 3 * u); g.fillStyle = "#ffd24a"; g.fillRect(L.cx - w / 2 + 14 * u, y + 22 * u, (w - 28 * u) * clamp(k, 0, 1), 3 * u); }
      // 왼쪽 위: 전역 — 남은 시간 · 전장마다 우세 막대 (지금 전장은 밝게)
      const Tt = this.st && this.st.th;
      if (Tt) {
        const x = L.l + 8 * u, y0 = L.t + 46 * u, bw = 44 * u;
        h.text(clock(Tt.dur - Tt.t), x, y0, { size: 13, mono: true, color: "#cfe0f5", base: "middle" });
        const sp = Tt.S.length > 10 ? 4.6 : 7, th = Tt.S.length > 10 ? 2.4 : 3;   // 전장이 많으면 막대를 촘촘하게
        Tt.S.forEach((S, i) => {
          const yy = y0 + (10 + i * sp) * u, me = i === this.fw.s;
          g.fillStyle = "#ff6a50"; g.fillRect(x, yy, bw, (me ? th + 1 : th) * u); g.fillStyle = "#4fe0ff"; g.fillRect(x, yy, bw * (S.c + 100) / 200, (me ? th + 1 : th) * u);
          if (me) { g.fillStyle = "#fff"; g.fillRect(x - 4 * u, yy, 2 * u, (th + 1) * u); }
        });
      }
      if (this.fxL && this.fxL.length) { let x = L.l + 62 * u; const y0 = L.t + 46 * u; for (const e of this.fxL) { const C = FW.CARDS[e.k]; h.text(C.ic, x, y0, { size: 13, color: C.buff ? "#7fe6c8" : "#c0a0ff", base: "middle" }); x += 15 * u; } }   // 이 전장에 걸린 전술 효과
      // 목표물 꺾쇠
      const cam = this.s.camera, O = this.O;
      if (this.me.alive && !this.over) {
        for (const it of this.items) if (it.alive && (it.kind === "relay" || !it.seen || it.real)) h.bracket(it.pos, cam, 14, it.kind === "base" && !it.seen ? "#b4c2d4" : "#ffd24a", null);
        if (O.k === "escort" && O.tr && O.tr.alive) h.bracket(O.tr.pos, cam, 30, "#4fe0ff", null);
      }
    }
    // 끝: 어둡게 잦아든다
    if (this.over) { const k = clamp((this.over.t - 0.5) / 0.9, 0, 1); if (this.over.t < 1.2 && this.over.res !== "abort") h.text(this.over.res === "win" ? `${FW.OBJ[this.O.k].name} 달성` : this.over.res === "fail" ? "격추" : "실패", L.cx, h.H * 0.36, { size: 30, align: "center", base: "middle", color: this.over.res === "win" ? "#7fe6ff" : "#ff9a8a" }); g.fillStyle = `rgba(2,5,12,${k})`; g.fillRect(0, 0, h.W, h.H); }
  }

  dispose() {
    removeEventListener("pointerdown", this._skip); removeEventListener("keydown", this._skip);
    this.s.debugCam = null;
    const sc = this.s.world.scene;
    for (const it of this.items) sc.remove(it.node);
    if (this.O.ring) { sc.remove(this.O.ring); sc.remove(this.O.core); }
    if (this.arm) this.arm.dispose();
    for (const x of this.own) x.dispose();
    super.dispose();
  }
}

registerMode("fleetwar", FleetWarMode);
