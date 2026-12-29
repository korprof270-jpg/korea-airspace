// 함대전 구역 전투 (게임 모드 "fleetwar") — 행성 궤도 구역 하나의 우주 대함대전에 드론으로 직접 참가한다 (fleetwarui.js 의 구역 선택 → 출격)
//  · 전투 본체는 fleetwarcore.js 의 구역 전투(B): 수십 척의 대형함 · 수백 기의 전투기 · 주포/미사일/증원 워프가 30Hz 로 돈다. 그리는 것은 fleetwarmap.js SpaceBattle(호스트 모드)
//    → 세션 월드의 장면 안, 축척 FW_K 로 줄인 그룹에 함선 · 포화 · 폭발 · 워프 · 주포 지원이 그려진다 (배경 행성 · 지형은 maps/fwzones.js)
//  · 나는 FPV 드론: 기체 · 조종 · 무기 · 체력 · 재출격 규칙은 그대로 (우주라 공기 저항만 작다). 가까운 함선에는 충돌 · 피격용 대리 몸체(함선 몸통 · 약점)를 붙인다
//      - 적 전투기(적 드론) 격추 → B 의 전투기 하나 격추(제공권 단계) · 약점(포탑/엔진/실드 발생기/함교) 파괴 → 함선 능력 저하 · 몸통 피격 → 선체 피해
//      - 적 대형함이나 요새를 몇 초 조준하면 아군 기함의 주포 지원: 충전(6초) → 굵은 빛줄기. 한 구역 1~3회 · 긴 재충전
//  · 단계 진행(2~4단계) · 시간 제한 · 증원 · 분기는 B 가 정한다. 안내는 홀로그램(fleetwarholo.js HoloUI): 작전 하달 패널 → HUD 구석 목표 아이콘 · 점수 배지 · 알림 · 주포 게이지
//  · 적은 마름모로 표시하지 않는다(combathud.js 가 함대전에서는 끈다): 목표는 꺾쇠(화면 안) · 가장자리 화살표(화면 밖)
//  · 끝나면 g.ui.fwZoneDone({ res, zi, ratio })
//  · 번쩍임 · 점멸 · 슬로모션 · 강한 흔들림 없음
import * as THREE from "../../vendor/three.module.min.js";
import { registerMode } from "../session.js";
import { CombatMode } from "./combatmode.js";
import { drawCombatHud } from "../combathud.js";
import { FW_MID as MID, FW_K as K, FW_SIZE, FW_LOW } from "../maps/fwzones.js";
import { SpaceBattle } from "../fleetwarmap.js";
import { HoloUI } from "../fleetwarholo.js";
import { FwEvents } from "./fwevents.js";
import { WarpGate } from "./planetwar.js";
import * as FW from "../fleetwarcore.js";
import { hullGeo } from "../fleetwarmap.js";
const KN = { flag: "기함", bat: "전함", car: "항모", cru: "순양함", des: "구축함" };
import { shipBoxes, shipSpot } from "../shipwreck.js";
import { HexHits } from "../shieldskin.js";
import { phoneLite } from "../modeltier.js";

const V3 = THREE.Vector3, PI = Math.PI, _rkM = new THREE.Matrix4();
const _a = new V3(), _b = new V3(), _c = new V3(), _d = new V3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, front: false, on: false };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rnd = (a, b) => a + Math.random() * (b - a);
const TIER = { low: { fi: 10, prox: 7, bot: [4, 5] }, med: { fi: 16, prox: 10, bot: [6, 8] }, high: { fi: 24, prox: 12, bot: [8, 11] } };
const SZ = 5;   // 함선을 그리는 크기 배율 (시뮬 길이 × 축척 × SZ)
const HULL_K = 3.2;   // 드론 레이저가 선체에 주는 피해 배율 (기본 기체로 구축함 약 3초 · 순양함 10초 · 전함 30초 — 부위를 부수면 훨씬 빠르다)
const WIDE = { v: 1.7, life: 1.45, mine: 2.55, sense: 3.2, bot: 1.8 };   // 사거리: 탄속 · 탄 수명 · 내 조준/락온 거리 · 드론 교전 거리 배율 (레이저 약 145 → 355 m)
const BST = { spd: 78, acc: 95, dash: 1.7 };   // 부스터: 목표 속도(m/s) · 가속 · 앞으로 돌진할 때 이어지는 시간(초)
// 부위 충돌 볼륨: 적 함선 모델(fleetwarmap.js shipGeo 의 e=1)의 엔진 · 포탑 · 발생기 · 함교 자리 (선체 좌표, 길이 단위). 이름표 · 표지 없음 — 레이저가 이 구에 닿을 때만 피해
const WPOS = {
  flag: { eng: [[-0.07, 0, -0.455], [0, 0, -0.455], [0.07, 0, -0.455]], tur: [[0.07, 0.056, 0.1], [-0.07, 0.056, 0.1], [0.07, 0.056, -0.05], [-0.07, 0.056, -0.05], [0.07, 0.056, 0.25], [-0.07, 0.056, 0.25]], gen: [[0, 0.1, -0.28]], brg: [[0, 0.09, -0.2]] },
  cru: { eng: [[-0.04, 0, -0.37], [0.04, 0, -0.37]], tur: [[0, 0.074, 0.02], [0, 0.05, 0.2], [0, 0.05, -0.25]], gen: [[0, 0.06, -0.03]], brg: [[0, 0.05, -0.12]] },
  des: { eng: [[-0.03, 0, -0.4], [0.03, 0, -0.4]], tur: [[0, 0.05, 0.1], [0, 0.05, -0.15]], gen: [[0, 0.05, 0]], brg: [[0, 0.045, -0.12]] },
  car: { eng: [[-0.09, 0, -0.42], [-0.03, 0, -0.42], [0.03, 0, -0.42], [0.09, 0, -0.42]], tur: [[0.12, 0.07, 0.1], [-0.12, 0.07, 0.1], [0.12, 0.07, -0.1], [-0.12, 0.07, -0.1]], gen: [[0, 0.06, 0.1]], brg: [[-0.12, 0.1, -0.2]] },
  sta: { eng: [[0, 0, -0.46]], tur: [[0, 0.1, 0.3], [0, 0.1, 0], [0, 0.1, -0.3], [0.1, 0.1, 0.15], [-0.1, 0.1, 0.15], [0.1, 0.1, -0.15], [-0.1, 0.1, -0.15], [0, 0.1, 0.45]], gen: [[0, 0.1, 0.55]], brg: [[0, 0, 0.66]] },
};
WPOS.bat = { ...WPOS.flag, tur: WPOS.flag.tur.map(([x, y, z]) => [x * 1.28, y * 1.5, z]), brg: [[0, 0.135, -0.2]], gen: [[0, 0.15, -0.28]] };
const WR_K = { tur: 0.04, eng: 0.05, gen: 0.05, brg: 0.055, mod: 0.085 };   // 충돌 구 반지름(길이 단위)
const WHP = { tur: 80, eng: 130, gen: 210, brg: 260, mod: 330 };
const SORTIES = { easy: 6, normal: 5, mid: 4, hard: 3 };
const CAPN = { flag: "기함", bat: "전함", cru: "순양함", des: "구축함", car: "항모", sta: "요새" };
const simToWorld = (s, o) => o.set(s.x * K, MID + s.y * K, s.z * K);

export class FleetWarMode extends CombatMode {
  constructor(session, cfg) {
    super(session, cfg);
    const fw = cfg.fw || { p: 0, zi: 0 };
    this.fw = fw; this.title = cfg.title || FW.PLANETS[fw.p].name;
    cfg.faction = fw.p >= 4 ? "ail" : undefined;
    this.ambience = null; this.chatter = null; this.drama = null;   // 지상 전장 분위기 · 무전 · 반전 사건은 쓰지 않는다
    this.cd = 1.8; this.count = 99; this._lastBeep = 0;   // 항모에서 발진: 숫자 · 신호음 · GO 없이 (cd 가 지나면 직접 시작)
    this.dk = { easy: 0.8, normal: 1, mid: 1.1, hard: 1.25 }[cfg.difficulty] || 1;
    this.sortLeft = SORTIES[cfg.difficulty] || 4; this.over = null; this.prox = new Map(); this.acc = 0; this.flakT = 2; this.proxT = 0; this.own = [];
    this.holo = new HoloUI(); this.holo.pht = FW.PHT; this.cnMsg = 0; this.sndN = 0; this.saveT = 0;
  }

  start() {
    const s = this.s, fw = this.fw, q = s.game.q === "ultra" ? "high" : s.game.q || "med";
    this.T = TIER[q] || TIER.med; this.q = q;
    s.slowMo = () => {};   // 함대전: 슬로모션 없음
    const c = this.initCombat({ onKill: (a, k) => this._onKill(a, k), onDamage: (a, amt, k, p) => this._onDamage(a, amt, k, p), spawnPoint: (a) => this._spawnPt(a), botGoal: (a) => this._botGoal(a) });
    c.barkNext = Infinity; c.wide = WIDE; c.aimRange *= WIDE.sense; c.lockRange *= WIDE.sense;
    const st = FW.load(); this.st = st && st.orb ? st : null;
    const jB = fw.B; fw.B = null;   // 지휘하던 전투에 중간 참전: 그 전투를 그대로 잇는다
    this.B = jB || FW.makeBattle(fw.spec || { p: fw.p, zi: 0, seed: 7, diff: this.cfg.difficulty || "mid", scen: "ambush", a: 6, e: 6 }); this._rocks();
    const B = this.B; B.wantEv = true; B.auto = 1; this.sortLeft += B.up.re; this.hp0 = this.me.maxHp; this.me.maxHp *= B.up.mh; this.me.hp = this.me.maxHp;
    const root = (this.root = new THREE.Group()); root.scale.setScalar(K); root.position.set(0, MID, 0); s.world.scene.add(root);
    this.host = { root, camera: s.camera, K, sz: SZ, camLocal: new V3() };
    this.sb = new SpaceBattle(s.game.renderer, q, this.host); this.sb.bind(B); for (const q of B.S) if (q.k === "sta") this._shapeBoxes(q);   /* 요새의 충돌 몸은 미리 만들어 둔다 */
    s.player.body.dragK = 0.3;
    // 보이지 않는 포대(함포 사격의 주인) · 약점 표지 재료
    this.flakA = c.addProp(new THREE.Object3D(), { name: "", noTarget: true, team: 1, radius: 1, hp: 1e6, maxHp: 1e6, static: true, targetable: false, noTarget: true, invulnerable: true });
    const sp = this._spawnPt(this.me); this.placePlayer(sp.pos, sp.yaw);
    for (let i = 0; i < this.T.bot[0]; i++) c.spawnBot({ kind: "ace", team: 0, respawns: true, name: `편대 ${i + 1}`, pos: this._spawnPt({ team: 0 }).pos });
    const ne = Math.round(this.T.bot[1] * (0.7 + 0.3 * this.dk));
    for (let i = 0; i < ne; i++) c.spawnBot({ kind: i % 3 === 2 ? "jet" : i % 4 === 3 ? "ace" : "grunt", team: 1, respawns: true, pos: this._spawnPt({ team: 1 }).pos });
    this.cnKey = 0; this.big = new FwEvents(this);
  }
  // 시작 전 검은 화면에서 한 번: 전투 중에 처음 나올 효과까지 모두 그려 셰이더를 미리 만들어 둔다 (처음 나오는 순간 멈칫하지 않게)
  _warm() {
    const s = this.s, fx = s.fx, sb = this.sb, back = [];
    if (!fx.hex) fx.hex = new HexHits(fx.scene); if (!sb.hex) sb.hex = new HexHits(sb.scene, 72);
    s.world.scene.traverse((o) => {
      if (o.isInstancedMesh && !o.instanceColor && o.material && o.material.isMaterial && o.count === 0) { o.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(o.instanceMatrix.count * 3).fill(1), 3); }
      if (!o.visible || ((o.isMesh || o.isPoints || o.isLine) && o.frustumCulled)) { back.push([o, o.visible, o.frustumCulled]); o.visible = true; o.frustumCulled = false; }
    });
    try { s.game.draw(s.world.scene, s.camera, s.world.bloom, s.world.exposure); } catch (e) { console.warn("미리 그리기 실패", e); }
    for (const [o, v, f] of back) { o.visible = v; o.frustumCulled = f; }
  }
  // 먼 드론은 큰 덩어리만 그린다 (기체 하나가 그리기 호출 16번)
  _botLod(dt) {
    if ((this.blT = (this.blT || 0) - dt) > 0) return; this.blT = 0.3; const cp = this.s.camera.position, D = phoneLite() || this.q === "low" ? 55 : 110;
    for (const a of this.combat.actors) {
      if (a === this.me || a.kind !== "bot" || !a.model) continue;
      if (!a.fwLod) {
        const L = []; a.model.updateWorldMatrix(true, true);
        a.model.traverse((o) => { if (!o.isMesh || !o.geometry) return; const g = o.geometry; if (!g.boundingSphere) g.computeBoundingSphere(); L.push([g.boundingSphere.radius * o.matrixWorld.getMaxScaleOnAxis(), o]); });
        a.fwLod = L.sort((x, y) => y[0] - x[0]).slice(5).map((x) => x[1]); a.fwFar = false;
      }
      const far = a.pos.distanceTo(cp) > D + (a.fwFar ? -8 : 8); if (far === a.fwFar) continue; a.fwFar = far; for (const o of a.fwLod) o.layers.mask = far ? 0 : 1;
    }
  }

  // ── 위치 ──
  _ships(side, pred) { const out = []; for (const s of this.B.S) if (!s.dead && s.side === side && s.warp <= 0 && (!pred || pred(s))) out.push(s); return out; }
  _anchor(side) {
    const L = this._ships(side, (s) => s.k === "car"); if (L.length) return L[(Math.random() * L.length) | 0];
    const f = this._ships(side, (s) => FW.isCap(s)); return f.length ? f[(Math.random() * f.length) | 0] : null;
  }
  _spawnPt(a) {
    const side = a.team === 1 ? 1 : 0, sh = this.B && this._anchor(side);
    if (a === this.me && this.B) { const n = this._nearPt(); if (n) return n; }
    if (!side && a !== this.me && this.me && this.me.alive && this.state) { const p = this.me.pos, y = this.s.player.body.yaw || 0, k = (this.wingN = ((this.wingN || 0) + 1) % 6), sx = (k % 2 ? 1 : -1) * (14 + k * 5), bk = -6 - k * 5; return { pos: new V3(p.x + Math.cos(y) * sx - Math.sin(y) * bk, Math.max(60, p.y + 3 + (k % 3) * 4), p.z - Math.sin(y) * sx - Math.cos(y) * bk), yaw: y }; }   // 편대 드론은 내 양옆에서 함께 나간다
    if (!sh) return { pos: new V3(side ? 600 : -600, MID, rnd(-100, 100)), yaw: side ? PI / 2 : -PI / 2 };
    const out = this.B && a !== this.me && this._deck(side); if (out) return out;
    const L = FW.CL[sh.k].len * K * SZ, pos = simToWorld(sh, new V3());
    pos.x += (side ? -1 : 1) * L * 0.25 + rnd(-6, 6); pos.y += L * 0.22 + 16 + rnd(0, 10); pos.z += rnd(-L * 0.12, L * 0.12);
    return { pos, yaw: side ? PI / 2 : -PI / 2 };
  }
  // 출격 자리: 내 둘레의 그쪽 함선 가운데 하나의 옆구리 (전장 저편이 아니라 눈앞의 함선에서 나온다)
  _deck(side) {
    const me = this.s.player.body.pos, L = [], q = _c; if (!this.state || !this.me) return null;
    for (const s of this._ships(side, (s) => FW.isCap(s))) { const d = simToWorld(s, q).distanceTo(me); if (d < 620) L.push([d + (s.k === "car" ? -160 : 0) + Math.random() * 220, s]); }
    if (!L.length) return null; L.sort((x, y) => x[0] - y[0]); const s = L[0][1], n = (s.fwDk = (s.fwDk || 0) + 1), len = FW.CL[s.k].len * K * SZ, sd = n % 2 ? 1 : -1;
    const pos = simToWorld(s, new V3()), rx = Math.cos(s.yaw), rz = -Math.sin(s.yaw), w = len * 0.17 + 6; pos.x += rx * sd * w + Math.sin(s.yaw) * len * 0.12; pos.z += rz * sd * w + Math.cos(s.yaw) * len * 0.12; pos.y = Math.max(50, pos.y + (n % 3 - 1) * 5);
    if (this.s.world.col.blocked(pos, 3)) return null;
    this._launchFx(pos, rx * sd, rz * sd); return { pos, yaw: Math.atan2(-rx * sd, -rz * sd), out: [rx * sd, rz * sd] };
  }
  // 발진 불꽃: 갑판에서 바깥으로 짧게 뿜는 분사
  _launchFx(p, x, z) { const fx = this.s.fx; if (p.distanceTo(this.s.camera.position) > 420) return; for (let i = 0; i < 4; i++) fx.puff(_a.set(p.x - x * i * 1.6, p.y, p.z - z * i * 1.6), 0xffb070, 0.9 - i * 0.12, 1.6, 0.5); this.combat.snd.playAt("whoosh", p, this.s.camera, 0.35, 1, 260); }
  // 부스터: 앞으로 돌진하거나 부스터 아이템을 쓰면 보는 쪽으로 힘껏 밀어 준다
  _boost(dt) {
    const p = this.me, b = this.s.player.body; if (!p.alive || this.state !== "run") { this.bst = 0; return; }
    if (p.dodgeSeq !== this.dsq) { this.dsq = p.dodgeSeq; if (p.dodgeSeq && p.dodgeF) this.bst = BST.dash; }
    const on = this.bst > 0 || p.boostT > 0; this.bst = Math.max(0, (this.bst || 0) - dt); this.bsK = clamp((this.bsK || 0) + (on ? dt / 0.25 : -dt / 0.4), 0, 1); if (!on) return;
    const top = this.big.inside ? 36 : BST.spd, d = this.s.player.aimDir, v = b.vel.dot(d); if (v < top) b.vel.addScaledVector(d, Math.min(top - v, BST.acc * this.bsK * dt));
    b.vel.addScaledVector(_a.copy(b.vel).addScaledVector(d, -b.vel.dot(d)), -Math.min(0.9, 2.2 * dt));   // 옆으로 흐르는 속도는 줄여 보는 쪽으로 곧게 나간다
  }
  // 자리가 비었는가: 둘레 30m 와 표적 쪽 눈앞(정면 · 위 · 아래)을 바위 · 난파선이 막지 않는다
  _clear(p, dir) {
    const col = this.s.world.col, o = _c.copy(p); if (col.blocked(o, 30)) return false;
    for (const up of [0, 0.35, 0.7, -0.25]) for (const sd of [-0.35, 0, 0.35]) { _d.set(-dir.x + dir.z * sd, up, -dir.z - dir.x * sd).normalize(); for (let d = 35; d <= 120; d += 28) if (col.blocked(_b.copy(p).addScaledVector(_d, d), 12)) return false; }
    return true;
  }
  // 내 출격 자리: 표적에 가장 가까운 아군 대형함의 바로 뒤 위 — 아군 함선이 눈앞에서 적과 맞붙는 모습을 보며 나간다. 함선 몸통과 겹치면 옆으로 비킨다
  _nearPt() {
    const B = this.B, own = this._anchor(0), foe = this._ships(1, (s) => FW.isCap(s) || s.k === "sta"); if (!own || !foe.length) return null;
    const P = B.pl && B.pl[B.ph.i], r = P ? FW.phTgt(B) : null, o = simToWorld(own, new V3()), q = new V3();
    let t = r && !r.dead && r.side === 1 && r.warp <= 0 ? r : null;
    if (!t) { let bd = 1e9; for (const s of foe) { const d = simToWorld(s, q).distanceTo(o); if (d < bd) { bd = d; t = s; } } }
    const T = simToWorld(t, new V3()), dir = o.sub(T); dir.y = 0; const dist = dir.length() || 1; dir.divideScalar(dist);
    let w = null, wd = 1e9; for (const s of this._ships(0, (s) => s.k === "bat" || s.k === "cru" || s.k === "flag")) { const d = simToWorld(s, q).distanceTo(T); if (d < wd) { wd = d; w = s; } }
    if (!w) return null; const A = simToWorld(w, new V3()), Lw = FW.CL[w.k].len * K * SZ; dir.copy(A).sub(T); dir.y = 0; dir.normalize();
    const side = new V3(-dir.z, 0, dir.x), pos = new V3();
    // 눈앞에 아군 함선이 여섯 척쯤 들어올 때까지 뒤로 물린다
    let back = Lw * 0.5 + 40; const near = this._ships(0, (s) => FW.isCap(s)).map((s) => simToWorld(s, new V3()));
    for (; back < Lw * 0.5 + 180; back += 20) { let n = 0; pos.copy(A).addScaledVector(dir, back); for (const v of near) { q.copy(v).sub(pos); const d = q.length(); if (d < 420 && d > 20 && -q.dot(dir) / d > 0.62) n++; } if (n >= 6) break; }
    for (let i = 0; i < 15; i++) {
      pos.copy(A).addScaledVector(dir, back).addScaledVector(side, 28 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 40); pos.y = Math.max(60, A.y + Lw * 0.05 - (i > 3 ? 45 : 8));
      if (!B.S.some((s) => !s.dead && s.warp <= 0 && (FW.isCap(s) || s.k === "sta") && simToWorld(s, q).distanceTo(pos) < FW.CL[s.k].len * K * SZ * 0.5 + 25) && this._clear(pos, dir)) break;
    }
    return { pos, yaw: Math.atan2(dir.x, dir.z) };
  }
  _botGoal(a) {
    if (a.ai.target || a.ai.goal) return null; if (a.fwIn) return a.fwIn;
    const side = a.team === 1 ? 1 : 0, B = this.B, g = a.fwG || (a.fwG = new V3());
    let t = null;
    if (side === 0) { const P = B.pl && B.pl[B.ph.i], r = FW.phTgt(B), gd = P && P.k === "grd" && r && (FW.hunters(B)[a.id % 3] || this._foeBy(r)); t = gd || r; }   // 아군 편대: 지금 단계의 표적 쪽으로
    if (!t) { const L = this._ships(side, (s) => FW.isCap(s)); t = L.length ? L[(a.id * 7) % L.length] : null; }
    if (!t) return null;
    const ph = this.time * 0.25 + a.id, R = Math.max(40, FW.CL[t.k].len * K * SZ * 0.9);
    simToWorld(t, g); g.x += Math.cos(ph) * R; g.y += Math.sin(ph * 0.7) * R * 0.25 + 8; g.z += Math.sin(ph) * R;
    return g;
  }

  _foeBy(s) { let b = null, bd = 2400; for (const q of this._ships(1, (e) => FW.isCap(e))) { const d = Math.hypot(q.x - s.x, q.y - s.y, q.z - s.z); if (d < bd) { bd = d; b = q; } } return b; }

  // ── 대리 몸체: 가까운 대형함 · 약점 ──
  // 선체 충돌 상자: 모델 몸통에 바짝 붙인다 — 부위 구(WPOS)가 표면 밖으로 튀어나와 레이저가 먼저 닿게
  _hullBoxes(s) {
    const L = FW.CL[s.k].len * K * SZ; if (s.k === "sta") return [[0, 0, 0, L * 0.4, L * 0.2, L * 0.4]];
    const H = { flag: [0.09, 0.04, 0.4, -0.06], bat: [0.115, 0.06, 0.4, -0.06], cru: [0.065, 0.04, 0.4, -0.08], des: [0.05, 0.03, 0.38, -0.07], car: [0.15, 0.045, 0.4, -0.04] }[s.k] || [0.07, 0.04, 0.4, -0.06];
    return [[0, 0, H[3] * L, H[0] * L, H[1] * L, H[2] * L]];
  }
  // 이 함선의 실제 외관 도형 (한 번만 만든다)
  _geo(s) { const k = this.sb._key(s), G = this.geoC || (this.geoC = {}), n = s.side ? this.B.spec.nat || "" : "", q = k + s.side + n; return [q, G[q] || (G[q] = hullGeo(k, s.side, 0, n).hull)]; }
  _shapeBoxes(s) { const [q, g] = this._geo(s), L = FW.CL[s.k].len * K * SZ; return shipBoxes(q, g).map((b) => b.map((v) => v * L)); }
  // 암석: 맵이 뿌린 바위를 전투에 넘기고, 움직이기 시작한 바위의 그림과 충돌체를 따라 옮긴다
  _rocks() { const L = this.s.world.fwRocks || []; this.rk = L; FW.setRocks(this.B, L.map((q) => ({ x: q[0] / K, y: (q[1] - MID) / K, z: q[2] / K, r: Math.max(q[3], q[4], q[5]) * 0.9 / K }))); }
  // 행성 환경의 모습: 구름 · 먼지가 짙어지고(산성비 · 모래 · 돌풍) 햇빛이 천천히 세진다(태양 폭발). 2.5초에 걸쳐 바뀐다
  _wxLook(B) {
    const w = this.s.world, x = B.wx; if (!x) return; const e = x.k * x.k * (3 - 2 * x.k), P = w.fwPuff || [], g = [1.4, 2.0, 1, 2.4, 1.3, 1.2, 2.0][B.p];
    for (const q of P) q.u.value = Math.min(0.75, q.a * (1 + (g - 1) * e));
    if (B.p === 0 && w.sun) { if (this.sun0 === undefined) this.sun0 = w.sun.intensity; w.sun.intensity = this.sun0 * (1 + 0.7 * e); }
  }
  _rockSync() {
    const R = this.B.R; if (!R) return; const d = new Set();
    for (const r of R) {
      if (!r.on && !r.mv && !r.dead) continue; const q = this.rk[r.id]; if (!q || q.gone) continue;
      if (!q.node) { q.node = new THREE.Object3D(); q.node.rotation.set(q[7] * 6.3, q[7] * 17.1, q[7] * 9.7); q.q0 = q.node.quaternion.clone(); this.s.world.scene.add(q.node); q.col.off = true; q.dc = this.s.world.rider(q.node, [[0, 0, 0, q[3] * 0.9, q[4] * 0.9, q[5] * 0.9]], "mover"); q.dc[0].type = 3; }
      simToWorld(r, q.node.position); q.node.quaternion.setFromEuler(_e.set(r.rx || 0, r.ry || 0, r.rz || 0)).multiply(q.q0); r.mv = 0;
      if (r.dead) { q.gone = 1; q.node.visible = false; this.s.world.unrider(q.dc); _a.setScalar(0.0001); } else _a.set(q[3], q[4], q[5]);
      q.im.setMatrixAt(q.ix, _rkM.compose(q.node.position, q.node.quaternion, _a)); d.add(q.im);
    }
    for (const im of d) im.instanceMatrix.needsUpdate = true;
  }
  _mkProxy(s) {
    const c = this.combat, w = this.s.world, node = new THREE.Object3D(); w.scene.add(node);
    const nm = (s.side ? "적 " : "아군 ") + (s.leg ? "전설 함선" : s.mb ? this.B.bs.name : s.giant ? "거대 기함" : s.rl ? FW.ROLE[s.rl].name : CAPN[s.k]), enemy = s.side === 1;
    const a = c.addProp(node, { name: nm, team: s.side, radius: FW.CL[s.k].len * K * SZ * 0.4, hp: 1000, maxHp: 1000, static: true, targetable: enemy, flagship: true, armor: 1 });
    a.fwShip = s; a.ai = { lastHit: null, lastHitT: 0 }; a.hitR = Math.max(1, FW.CL[s.k].len * K * SZ * 0.08);   // 몸 구는 작게 — 몸통 맞춤은 충돌 상자가 받고, 부위는 자기 구에 닿을 때만
    const cols = w.rider(node, this._shapeBoxes(s), enemy ? "enemy" : "mover"); for (const cc of cols) cc.owner = a; a.colliders = cols;
    const P = { s, node, a, cols, weak: [] }; if (!s.wp0 && s.wp) s.wp0 = { ...s.wp };
    this._place(P);
    if (enemy && s.wp0) for (const kind of ["mod", "tur", "eng", "gen", "brg"]) {
      if (!s.wp0[kind]) continue; const idx = []; for (let i = 0; i < s.wp0[kind]; i++) if (!(s.wdead && s.wdead[kind] && s.wdead[kind].includes(i))) idx.push(i);
      for (const i of idx.slice(0, Math.max(0, s.wp[kind]))) P.weak.push(this._mkWeak(P, kind, i));
    }
    return P;
  }
  // 약점 표지: 함선 몸통 위 (선체 좌표 · 길이 단위)
  _wOff(s, kind, i, o) {
    if (kind === "mod") { const p = this.sb.modSpot(s); return s.rl === "ram" ? o.set(0, -0.05, 0.46) : s.rl === "gat" ? o.set(0, 0.24, 0.26) : o.set(p[0], p[1] + (s.rl === "shd" ? (s.k === "cru" ? 0.06 : 0.05) : 0.075), p[2]); }
    const T = (WPOS[s.k] || WPOS.cru)[kind], G = this._geo(s), q = shipSpot(G[0], G[1], kind, T[i % T.length]); return o.set(q[0], q[1], q[2]);
  }
  _mkWeak(P, kind, i) {
    const s = P.s, g = new THREE.Group(), r = Math.max(1.6, FW.CL[s.k].len * K * SZ * WR_K[kind]);
    const hp = WHP[kind] * (0.8 + 0.3 * this.dk);
    const a = this.combat.addProp(g, { name: "", team: 1, radius: r, hp, maxHp: hp, static: true, targetable: true, noTarget: true, armor: 1 });   // noTarget: 조준 · 락온 대상 아님 — 맞으면 피해만
    a.fwW = { id: s.id, kind, i }; a.ai = { lastHit: null, lastHitT: 0 }; a.weakOf = P.a;   // 몸 구보다 먼저 맞는다
    return { a, g, kind, i };
  }
  _place(P) {
    const s = P.s; simToWorld(s, P.node.position); _e.set(-s.pit - (s.lp || 0), s.yaw, s.k === "sta" ? this.sb.t * 0.05 : (s.rol || 0) + (s.lr || 0), "YXZ"); P.node.quaternion.setFromEuler(_e);
    P.a.pos.copy(P.node.position); P.a.vel.set(Math.sin(s.yaw) * s.sp * K, 0, Math.cos(s.yaw) * s.sp * K);
    const pc = FW.hullPct(s); P.a.maxHp = 1000; P.a.hp = Math.max(1, pc * 1000); P.a.fwHp = pc;
    const L = FW.CL[s.k].len * K * SZ;
    for (const W of P.weak) { if (!W.a.alive) continue; this._wOff(s, W.kind, W.i, _a).multiplyScalar(L).applyQuaternion(P.node.quaternion).add(P.node.position); W.g.position.copy(_a); W.a.pos.copy(_a); }
  }
  _dropProxy(P) {
    const c = this.combat, sc = this.s.world.scene;
    for (const W of P.weak) { sc.remove(W.g); if (W.a.alive || c.actors.includes(W.a)) c.removeActor(W.a); }
    this.s.world.unrider(P.cols);
    if (c.actors.includes(P.a)) c.removeActor(P.a);
    sc.remove(P.node); this.prox.delete(P.s.id);
  }
  _syncProxies() {
    const cp = this.s.camera.position, near = [];
    for (const s of this.B.S) { if (s.dead || s.warp > 0 || !FW.isCap(s) && s.k !== "sta") continue; const d = simToWorld(s, _b).distanceTo(cp) - FW.CL[s.k].len * K * SZ * 0.5; if (s.side ? d < 700 : d < 170) near.push([s.side ? d - (s.id === this.eyeId ? 900 : 200) : d, s, d]); }
    near.sort((x, y) => x[0] - y[0]);
    const want = new Set(near.slice(0, this.T.prox).filter((x) => x[2] < (x[1].side ? 620 : 140) || this.prox.has(x[1].id)).map((x) => x[1].id));
    for (const [id, P] of this.prox) if (!want.has(id) || P.s.dead) this._dropProxy(P);
    for (const id of want) if (!this.prox.has(id)) { const P = this._mkProxy(this.B.S[id]); this.prox.set(id, P); }
  }

  // 지금 바라보는 적함 (구축함까지): 이 배는 언제나 맞는 몸을 갖는다
  _eye() {
    const cam = this.s.camera; cam.getWorldDirection(_c); let bd = 0.985, id = -1;
    for (const s of this.B.S) { if (s.dead || s.side !== 1 || s.warp > 0 || !FW.isCap(s)) continue; simToWorld(s, _a).sub(cam.position); const d = _a.length(); if (d > 700) continue; const k = _a.dot(_c) / d + Math.min(0.03, FW.CL[s.k].len * K * SZ / d * 0.06); if (k > bd) { bd = k; id = s.id; } }
    if (id !== this.eyeId) { this.eyeId = id; if (id >= 0 && !this.prox.has(id)) this.proxT = 0; }
  }
  // 조준선이 적함의 몸 어디에든 닿으면 그 배가 표적이다 (뱃머리나 꼬리를 겨눠도, 가운데가 바위에 가려도). 앞을 막은 것이 있으면 null
  _hullRay(max) {
    const pl = this.s.player, o = pl.aimPos, d = pl.aimDir; let best = null, bt = max;
    for (const [, P] of this.prox) {
      if (P.s.side !== 1 || !P.a.alive) continue; const R = P.R || (P.R = Math.max(...P.cols.map((c) => c.R + _a.copy(c.h).length())) + FW.CL[P.s.k].len * K * SZ * 0.5);
      _a.copy(P.node.position).sub(o); const f = _a.dot(d); if (f < -R || f - R > bt || _a.lengthSq() - f * f > R * R) continue;
      for (const c of P.cols) {
        _b.copy(o).sub(c.c).applyQuaternion(c.qi); _c.copy(d).applyQuaternion(c.qi); let t0 = 0, t1 = bt; const pad = 1.2 + f * 0.012;
        for (const k of ["x", "y", "z"]) { const h = c.h[k] + pad; if (Math.abs(_c[k]) < 1e-6) { if (Math.abs(_b[k]) > h) { t0 = 1; t1 = 0; break; } continue; } let a = (-h - _b[k]) / _c[k], b = (h - _b[k]) / _c[k]; if (a > b) { const q = a; a = b; b = q; } if (a > t0) t0 = a; if (b < t1) t1 = b; if (t0 > t1) break; }
        if (t0 <= t1 && t0 < bt) { bt = t0; best = P; }
      }
    }
    if (!best) return null;
    for (const c of best.cols) c.off = true;
    const hit = this.s.world.col.raycast(o, d, Math.max(0, bt - 4), 3); for (const c of best.cols) c.off = false;
    return hit < 0 ? best.a : null;
  }

  // ── 전투 사건 ──
  // 선체에 맞은 자리: 한곳에 피해가 쌓이면 그 자리가 뚫린다
  _breach(s, p, d) {
    const P = this.prox.get(s.id); if (!P || !p) return; const L = FW.CL[s.k].len * K * SZ; _q.copy(P.node.quaternion).invert(); _c.copy(p).sub(P.node.position).applyQuaternion(_q).multiplyScalar(1 / L);
    const Z = s.zn || (s.zn = []); let z = null; for (const q of Z) if (Math.hypot(q.x - _c.x, q.y - _c.y, q.z - _c.z) < 0.075) { z = q; break; }
    if (!z) { z = { x: _c.x, y: _c.y, z: _c.z, d: 0, n: 0 }; Z.push(z); if (Z.length > 14) Z.shift(); } z.d += d;
    if (z.d > s.hpM * 0.07 && z.n < 4) { z.d = 0; z.n++; this.sb.partBreak(s, "pl", z.x, z.y, z.z); this.s.fx.spark(p, 0xffd27a, 12); this.combat.snd.playAt("farboom", p, this.s.camera, 0.6, 1.2, 700); }
  }
  _onDamage(a, amt, k, p) {
    if (a.fwShip) {
      const s = a.fwShip; if (k && k.isPlayer && !s.dead && s.sh <= 0) this._breach(s, p, amt * HULL_K * this.B.up.me);
      if (p && k && !s.dead && s.sh > 0) { const q = k.pos || this.me.pos; this.sb.shieldAt(s, p.x / K, (p.y - MID) / K, p.z / K, q.x / K, (q.y - MID) / K, q.z / K, 0.8); }
      if (k && k.isPlayer && !s.dead) FW.hullHit(this.B, s.id, amt * HULL_K * this.B.up.me);
      a.hp = Math.max(1, FW.hullPct(s) * 1000); return;
    }
    if (a.fwW) { if (!(k && k.isPlayer)) a.hp = Math.min(a.maxHp, a.hp + amt); else this.s.fx.spark(a.pos, 0xffd27a, 4); return; }
  }
  _onKill(a, k) {
    const B = this.B;
    if (a.isPlayer && this.big) this.big.onDeath(); if ((a.fwMz || a.fwCore) && this.big.onKill(a)) return; if (a.fwIn) return;
    if (a.isPlayer) { if (--this.sortLeft < 0 && !this.over) this._end("lose"); else if (!this.over) this.s.hud.toast(`재출격 — 남은 ${Math.max(0, this.sortLeft)}회`, "#7fe6ff", 1.4, 18); return; }
    if (a.fwF) { FW.fiKill(B, a.fwF.id); if (this.fiM) this.fiM.delete(a.fwF); this.combat.removeActor(a); return; }
    if (a.fwW) {
      const w = a.fwW, P = this.prox.get(w.id);
      if (FW.weakHit(B, w.id, w.kind)) {   // 레이저가 부위 구에 닿아 체력이 다한 경우만 — 불꽃 · 연기 · 부품 이탈, 이후 그 자리에서 연기가 오른다
        const sh = B.S[w.id]; sh.wdead = sh.wdead || {}; (sh.wdead[w.kind] = sh.wdead[w.kind] || []).push(w.i);
        this._wOff(sh, w.kind, w.i, _b); if (w.kind !== "mod") this.sb.partBreak(sh, w.kind, _b.x, _b.y, _b.z); this.s.fx.destroy(a.pos, 1.4); this.s.fx.debrisBurst(a.pos, w.kind === "eng" ? 0xffb060 : 0x6a6a72, 10, 12, 0.9); this.s.fx.spark(a.pos, 0xffd27a, 14);
      }
      if (P) { const W = P.weak.find((x) => x.a === a); if (W) { this.s.world.scene.remove(W.g); P.weak.splice(P.weak.indexOf(W), 1); } }
      this.combat.removeActor(a);
      return;
    }
    if (a.kind === "bot" && !a.fwShip) {   // 드론(전투기) 격추 → B 의 전투기 하나
      const side = a.team === 1 ? 1 : 0; FW.fighterDown(B, side, (a.pos.x) / K, (a.pos.y - MID) / K, a.pos.z / K); this.sb.fboom(a.pos.x / K, (a.pos.y - MID) / K, a.pos.z / K, a.team === 1 ? 1.25 : 0.9);
    }
  }
  _end(res) {
    if (this.over || this.state === "done") return;
    if (this.state === "countdown") this.state = "run";
    this.over = { res, t: 0 }; this.combat.frozen = res !== "abort";
    this.s.game.sound.play(res === "win" ? "win" : res === "abort" ? "click" : "fail");
    this.holo.notes.push({ txt: res === "win" ? (this.fw.spec && FW.ZOP[this.fw.spec.op] || {}).w || (this.fw.spec && this.fw.spec.last ? "본거지 함락" : "요새를 되찾았다") : res === "lose" ? "작전 실패" : "퇴각", sd: res === "win" ? 0 : 1, age: 0, dur: 3.5, big: 1 });
  }
  _leave() {
    if (this.left) return; this.left = true;
    const g = this.s.game, res = this.over ? this.over.res : "abort", B = this.B;
    if (g.session !== this.s) return;
    const deaths = this.me ? this.me.deaths || 0 : 0;
    const rep = { res, zi: this.fw.zi, op: this.fw.spec && this.fw.spec.op, B, deaths, ratio: clamp(FW.ratio_(B, 0), 0.2, 1), out: FW.zoneOutcome(B) };
    if (this.st) { if (B.bp) { FW.fleetOf(this.st).bp += B.bp; B.bp = 0; } FW.store(this.st); }
    g.ui.fwZoneDone(rep);
  }
  // 전장 지도에서 포인트를 썼다: 드론 강화는 내 기체에 바로 반영한다
  abort() { if (this.left) return; if (!this.over) this.over = { res: "abort", t: 9 }; this._leave(); }
  forceEnd(res = "win") { this._end(res); if (this.over) this.over.t = 9; }

  // ── 주포 지원 ──
  _bigTarget(s) { return s && !s.dead && s.side === 1 && s.warp <= 0 && (s.k === "sta" || s.k === "flag" || s.k === "bat" || s.k === "car" || s.k === "cru"); }
  _viewTarget() {
    const cam = this.s.camera, B = this.B; cam.getWorldDirection(_c); let best = -1, bd = Math.cos(0.1);
    for (const s of B.S) {
      if (!this._bigTarget(s)) continue; simToWorld(s, _a).sub(cam.position); const d = _a.length(); if (d < 25) continue;
      const dot = _a.divideScalar(d).dot(_c) + Math.min(0.02, FW.CL[s.k].len * K * SZ / d * 0.2); if (dot > bd) { bd = dot; best = s.id; }
    }
    return best;
  }
  _onAim(s) { const cam = this.s.camera; cam.getWorldDirection(_c); simToWorld(s, _a).sub(cam.position); const d = _a.length() || 1; return _a.divideScalar(d).dot(_c) > Math.cos(Math.min(0.5, 0.09 + FW.CL[s.k].len * K * SZ * 0.5 / d)); }
  _cannon(dt) {
    const B = this.B, c = this.combat; if (!B.cn || !this.me.alive || this.state !== "run") return;
    let id = -1; const a = c.aim; if (a && a.fwShip && this._bigTarget(a.fwShip)) id = a.fwShip.id; else if (a && a.fwW && this._bigTarget(B.S[a.fwW.id])) id = a.fwW.id; else id = this._viewTarget();
    const mk = B.pl && B.pl[B.ph.i]; if (mk && mk.k === "mark") { const q = FW.phTgt(B); if (q && this._onAim(q)) id = q.id; FW.markAim(B, id, dt); this.cnId = id; return; }   // 포격 유도: 표적을 겨누고 있으면 함대가 쏜다
    FW.cannonAim(B, id, dt);   // 버튼 없이: 대형함을 2초쯤 조준하고 있으면 저절로 요청된다
    this.cnId = id;
  }

  // ── 함포 사격: 가까운 적함이 내 드론을 노린다 ──
  _flak(dt) {
    const me = this.me; if (!me.alive || this.over || (this.flakT -= dt) > 0) return;
    this.flakT = rnd(0.45, 0.8) / this.dk;
    let best = null, bd = 1e9; const mp = this.s.camera.position;
    for (const [, P] of this.prox) { const s = P.s; if (s.side !== 1 || s.dead || s.warp > 0 || s.tuk < 0.2) continue; const d = P.node.position.distanceTo(me.pos) - FW.CL[s.k].len * K * SZ * 0.4; if (d < 340 && d < bd) { bd = d; best = P; } }
    if (!best) return;
    const sp = me.vel.length(), hit = clamp(0.5 - sp / 55 + (bd < 40 ? 0.1 : 0), 0.06, 0.5) * best.s.tuk;
    for (let i = 0; i < 2; i++) {
      _a.set((Math.random() - 0.5) * 0.9, 0.12, (Math.random() - 0.5) * 0.9).multiplyScalar(FW.CL[best.s.k].len * K * SZ * 0.4).applyQuaternion(best.node.quaternion).add(best.node.position);
      _b.copy(me.pos).addScaledVector(me.vel, Math.min(0.6, bd / 120));
      if (!(i === 0 && Math.random() < hit)) _b.add(_c.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).multiplyScalar(7));
      _d.copy(_b).sub(_a).normalize();
      this.combat.fireLaser(this.flakA, _a, _d, 6 * this.dk, 0xff8a60, 120);
    }
  }

  // 가까운 적 전투기는 진짜로 맞고 진짜로 쏜다: 전투 sim 의 전투기마다 맞는 몸을 붙이고, 나를 노리는 전투기는 레이저를 쏜다
  _fighters(dt) {
    const B = this.B, c = this.combat, M = this.fiM || (this.fiM = new Map()), me = this.me;
    if ((this.fiT = (this.fiT || 0) - dt) <= 0) {
      this.fiT = 0.2; const L = [], cp = this.s.camera.position;
      if (!this.big.inside && me.alive) for (const f of B.FI) { if (f.dead || f.side !== 1) continue; const d = _a.set(f.x * K, MID + f.y * K, f.z * K).distanceTo(cp); if (d < 330) L.push([d - (M.has(f) ? 40 : 0) - (f.tp ? 80 : 0), f]); }
      L.sort((x, y) => x[0] - y[0]); const want = new Set(L.slice(0, this.T.fi).map((x) => x[1]));
      for (const [f, a] of M) if (!want.has(f) && a.alive) { c.removeActor(a); M.delete(f); }
      for (const f of want) if (!M.has(f)) { const hp = 24 * this.dk, a = c.addProp(new THREE.Object3D(), { name: "", team: 1, radius: 3.6, hp, maxHp: hp, targetable: true, armor: 1 }); a.static = false; a.fwF = f; a.ai = { lastHit: null, lastHitT: 0 }; M.set(f, a); }
    }
    for (const [f, a] of M) {
      if (f.dead || B.FI[f.id] !== f || !a.alive) { if (c.actors.includes(a)) c.removeActor(a); M.delete(f); continue; }
      a.pos.set(f.x * K, MID + f.y * K, f.z * K); a.vel.set((f.vx || 0) * K, (f.vy || 0) * K, (f.vz || 0) * K); if (a.model) a.model.position.copy(a.pos);
    }
    if (B.pf && B.pf.length) {
      if (me.alive && !this.over && !this.big.inside && this.state === "run") for (const id of B.pf) {
        const f = B.FI[id]; if (!f || f.dead) continue; const own = M.get(f) || this.flakA;
        _a.set(f.x * K, MID + f.y * K, f.z * K); const d = _a.distanceTo(me.pos); _b.copy(me.pos).addScaledVector(me.vel, Math.min(0.7, d / 160));
        if (Math.random() > 0.3) _b.add(_c.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).multiplyScalar(6));
        _d.copy(_b).sub(_a).normalize(); _a.addScaledVector(_d, 4); c.fireLaser(own, _a, _d, 3.5 * this.dk, 0xff8a60, 95);
      }
      B.pf.length = 0;
    }
  }
  _smoke(dt) {
    if ((this.smT = (this.smT || 0) - dt) > 0) return; this.smT = 0.16;
    for (const [, P] of this.prox) {
      const sh = P.s; if (!sh.wdead || sh.dead) continue; const L = FW.CL[sh.k].len * K * SZ;
      for (const kind in sh.wdead) for (const i of sh.wdead[kind]) { this._wOff(sh, kind, i, _a).multiplyScalar(L).applyQuaternion(P.node.quaternion).add(P.node.position); this.s.fx.smoke(_a, L * 0.03, 1.8, 0.1, 0.5); if (kind === "eng" || Math.random() < 0.3) this.s.fx.spark(_a, 0xff9a50, 2); }
    }
  }
  update(dt) {
    const s = this.s, B = this.B, b = s.player.body;
    if (!this.warm) this.warm = 1; else if (this.warm === 1) { this.warm = 2; this._warm(); }   // 두 번째 갱신: 툰 재질로 바뀐 뒤
    this._botLod(dt); this.combat.hullA = this.state === "run" && !this.big.inside && this.me.alive ? this._hullRay(this.combat.aimRange) : null; this._eye();
    if (this.state === "countdown") { this.count = 99; if ((this.cd -= dt) <= 0) this.state = "run"; }
    { const k = this.acut && this.cut; if (k) this.cut = null; super.update(dt); if (k) this.cut = k; }   /* 지원 함대를 비추는 동안에도 싸움은 이어진다 */
    b.dragK = this.big.inside ? 1 : 0.3; this._boost(dt);
    // 전투 sim (30Hz)
    B.dr.on = this.me.alive && !this.over ? 1 : 0; if (!this.big.inside) { B.dr.x = b.pos.x / K; B.dr.z = b.pos.z / K; B.dr.y = (b.pos.y - MID) / K; B.dr.vx = b.vel.x / K; B.dr.vy = b.vel.y / K; B.dr.vz = b.vel.z / K; } else B.dr.y = undefined;   // 내가 있는 줄은 조금 더 잘 민다
    this.acc += dt; let n = 0;
    while (this.acc >= 1 / 30 && n++ < 4) { FW.step(B, 1 / 30); this.acc -= 1 / 30; } this._rockSync(); this._wxLook(B);
    if (n >= 4) this.acc = 0;
    if (B.pev.length) { for (const e of B.pev) this.holo.push(e, B); B.pev.length = 0; }
    this._events(B);
    const O = this.st && this.st.orb;
    if (O && !this.over) { this.B.live = 1; if ((this.saveT += dt) > 20) { this.saveT = 0; FW.store(this.st); } }
    // 그리기
    this.host.camLocal.copy(s.camera.position).sub(this.root.position).multiplyScalar(1 / K);
    this.sb.frame(dt, innerWidth, innerHeight);
    if ((this.proxT -= dt) <= 0) { this.proxT = 0.25; this._syncProxies(); }
    for (const [, P] of this.prox) this._place(P);
    this._fighters(dt);
    if (this.wpA) { const w = this.wpA, s = B.S[w.id]; if (!w.on && s && s.warp <= 0) { w.on = 1; simToWorld(s, _a); const d = _a.distanceTo(this.s.camera.position); this.combat.snd.playAt("farboom", _a, this.s.camera, 0.8, 1.6, 1600); if (d < 700 && this.s.feel) { this.s.feel.addTrauma(0.3 * (1 - d / 700)); this.s.feel.rumble(0.4, 0.3, 200); } } if ((w.t -= dt) <= 0) this.wpA = null; }
    this.holo.bp = this.st ? FW.fleetOf(this.st).bp : -1; this.holo.update(dt); this.big.update(dt);
    if (!this.big.inside) this._space(dt, b);
    this._arrTick(dt);
    if (this.over) { if ((this.over.t += dt) > 3 && !this.left) setTimeout(() => this._leave(), 0); return; }
    if (this.state === "run") { if (!this.big.inside) { this._cannon(dt); this._flak(dt); } this._smoke(dt); }
    if (B.over && !this.over) this._end(B.over.win ? "win" : "lose");
    this.time = B.t;
  }
  // ── 지원 함대의 등장 ── 도착할 자리 뒤에 관문이 열리고 함대가 줄지어 튀어나온다. 큰 증원이면 카메라가 잠깐 그 앞을 비춘다
  //  · 비추는 동안 내 드론은 제자리에 멈추고 다치지 않는다 · 화면을 누르면 바로 돌아온다 · 50초에 한 번까지만
  _arrive(sd, L) {
    const B = this.B, fl = [...new Set(L.map((s) => s.fl))].map((i) => B.F[i]).filter(Boolean), cap = L.filter((s) => FW.isCap(s)); if (!cap.length) return;
    (this.arr = this.arr || []).push({ sd, L: cap, fl, wait: 0, gates: null, big: cap.length >= 5 || fl.some((f) => f.hero) || cap.some((s) => s.giant || s.k === "flag" || s.k === "bat") });
  }
  _arrTick(dt) {
    for (const G of this.wgs || []) { G.update(dt); } if (this.wgs) this.wgs = this.wgs.filter((G) => !G.done);
    if (this.acut) this._acutTick(dt); if (!this.arr) return;
    for (const a of this.arr) {
      const S = a.L.filter((s) => !s.dead && s.warp > 0); if (!S.length) { a.done = 1; continue; } const w0 = Math.min(...S.map((s) => s.warp)); if (w0 > 2.2) continue; a.done = 1;
      for (const f of a.fl.slice(0, 3)) {   // 함대마다 관문 하나: 맨 뒤 배의 꽁무니에 선다
        const M = S.filter((s) => s.fl === f.id); if (!M.length) continue; const s0 = M[0], d = new V3(Math.sin(s0.yaw), 0, Math.cos(s0.yaw)), c = new V3(); let bk = 0, wd = 0; for (const s of M) c.add(simToWorld(s, _a)); c.multiplyScalar(1 / M.length);
        for (const s of M) { const l = FW.CL[s.k].len * K * SZ, q = simToWorld(s, _a).sub(c), u = q.dot(d); bk = Math.min(bk, u - l * 0.62); wd = Math.max(wd, Math.hypot(q.x * d.z - q.z * d.x, q.y) + l * 0.3); }
        const G = new WarpGate(this.s.world.scene, c.addScaledVector(d, bk - 6), d, clamp(wd * 1.25, 34, 190), a.sd ? 0xa8482a : 0x3f7f9e); G.hold = 0.5 - Math.max(...M.map((s) => s.warp)) - 0.9; (this.wgs = this.wgs || []).push(G);
      }
      this.combat.snd.playAt("whoosh", simToWorld(S[0], _a), this.s.camera, 1, 0.42, 2200);
      if (a.big && !this.acut && this.state === "run" && !this.over && this.me.alive && !this.big.inside && !this.big.fade && this.B.t > (this.acN || 6)) this._acut(a, S);
    }
    this.arr = this.arr.filter((a) => !a.done);
  }
  _acut(a, S) {
    const s0 = S[0], F = new V3(Math.sin(s0.yaw), 0, Math.cos(s0.yaw)), sd = new V3(F.z, 0, -F.x), C = new V3(), col = this.s.world.col; const pw = (f) => (f.hero ? 99 : 0) + S.reduce((q, s) => q + (s.fl === f.id ? FW.CL[s.k].len : 0), 0), fm = a.fl.slice().sort((x, y) => pw(y) - pw(x))[0], T = S.filter((s) => s.fl === fm.id); let R = 0; /* 대장 함대를 가까이서 본다 */ for (const s of T) C.add(simToWorld(s, _a)); C.multiplyScalar(1 / T.length); for (const s of T) R = Math.max(R, simToWorld(s, _a).distanceTo(C) + FW.CL[s.k].len * K * SZ * 0.55); R = clamp(R, 46, 320);
    let best = null, bs = -1e9; for (const x of [1, -1]) for (const up of [0.3, 0.7, -0.35]) {   // 바위나 다른 배가 가리지 않는 쪽에서 본다
      const p = C.clone().addScaledVector(F, R * 1.2).addScaledVector(sd, x * R * 0.78); p.y += up * R * 0.8; let k = -Math.abs(up - 0.3) * 1.5; for (let i = 0; i <= 8; i++) if (col.blocked(_b.copy(p).lerp(C, i / 9), i ? 8 : 26)) k -= i ? 1.2 : 6; for (const o of this.B.S) if (!o.dead && o.warp <= 0 && FW.isCap(o) && simToWorld(o, _b).distanceTo(p) < FW.CL[o.k].len * K * SZ * 0.6 + 40) k -= 4; if (k > bs) { bs = k; best = { p, x }; }
    }
    const N = {}; for (const s of S) N[s.k] = (N[s.k] || 0) + 1; const h = a.fl.find((f) => f.hero), nm = h ? h.name.split(" · ") : null;
    this.acut = { t: 0, D: 4.3, C, F, sd: sd.multiplyScalar(best.x), p: best.p, R, a, S, inv: this.me.invulnerable, l1: nm ? nm[0] : a.sd ? "적 지원 함대" : "아군 지원 함대", l2: nm && nm[1] ? nm[1] : "", l3: ["flag", "bat", "car", "cru", "des"].filter((k) => N[k]).map((k) => `${KN[k]} ${N[k]}`).join("  ") };
    this.cut = { intro: 1 }; this.s.player.frozen = true; this.me.invulnerable = true; this.acN = this.B.t + 50;
    this._skip = () => { const c = this.acut; if (c && c.t > 0.4) c.t = Math.max(c.t, c.D - 0.55); }; addEventListener("pointerdown", this._skip, true); addEventListener("keydown", this._skip, true);
  }
  _acutTick(dt) {
    const c = this.acut, ez = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); }; c.t += dt; if (c.t >= c.D || this.over || !this.me.alive) return this._acutEnd();
    const u = c.t / c.D, mix = Math.min(ez(c.t / 0.6), ez((c.D - c.t) / 0.55)), p = _a.copy(c.p).addScaledVector(c.F, c.R * 0.35 * u).addScaledVector(c.sd, c.R * 0.3 * u), l = _b.copy(c.C).addScaledVector(c.F, c.R * (-0.5 + 0.6 * ez(u * 1.3)));
    this.s.debugCam = { pos: [p.x, p.y + c.R * 0.08 * u, p.z], look: [l.x, l.y, l.z], fov: 62, mix };
    for (const s of c.S) if (!s._bm && s.warp <= 0) { s._bm = 1; if ((c.bm = (c.bm || 0) + 1) < 5) { this.combat.snd.playAt("farboom", simToWorld(s, _a), this.s.camera, 0.7, 1.5, 2000); if (this.s.feel) this.s.feel.addTrauma(s.k === "des" ? 0.12 : 0.22); } }
  }
  _acutEnd() {
    const c = this.acut; if (!c) return; this.acut = null; this.cut = null; this.s.debugCam = null; if (!this.over) this.s.player.frozen = false; this.me.invulnerable = c.inv; removeEventListener("pointerdown", this._skip, true); removeEventListener("keydown", this._skip, true); this.wpA = this.wpA || { sd: c.a.sd, id: c.S[0].id, t: 5, on: 1 };
  }
  _acutHud(h) {
    const c = this.acut, g = h.g, u = h.u, k = clamp(Math.min(c.t / 0.5, (c.D - c.t) / 0.45), 0, 1), b = h.H * 0.085 * k, col = c.a.sd ? "#ffb294" : "#a8e4ff"; g.save(); g.fillStyle = "rgba(2,4,9,0.92)"; g.fillRect(0, 0, h.W, b); g.fillRect(0, h.H - b, h.W, b);
    const q = clamp((c.t - 0.7) / 0.5, 0, 1) * k, x = Math.max(h.L.l, h.W * 0.06), y = h.H * 0.76; g.globalAlpha = q; g.fillStyle = col; g.fillRect(x, y - 24 * u, 3 * u, (c.l3 ? 54 : 32) * u);
    h.text(c.l1, x + 12 * u, y, { size: 27, color: "#fff" }); if (c.l2) h.text(c.l2, x + 12 * u, y - 30 * u, { size: 14, color: col }); if (c.l3) h.text(c.l3, x + 12 * u, y + 22 * u, { size: 14, color: col }); g.restore();
  }
  // 우주 공간: 싸움터의 두 배 가까이 나갈 수 있고, 아주 멀리 나가면 벽에 부딪히는 대신 서서히 힘이 돌려세운다
  _space(dt, b) {
    this.edgeR = 2700; this.topR = 2300; const k = (d) => Math.min(1.6, Math.max(0, d) / 260) * 34 * dt, p = b.pos;
    b.vel.x -= Math.sign(p.x) * k(Math.abs(p.x) - 2100); b.vel.z -= Math.sign(p.z) * k(Math.abs(p.z) - 2100); b.vel.y -= k(p.y - 1700); b.vel.y += k(FW_LOW + 420 - p.y);
    const S = this.s.world.fwSky; if (S) for (const q of S) q.m.position.copy(q.p).addScaledVector(this.s.camera.position, 1).add(_c.set(0, -MID, 0));   // 배경 행성은 다가가도 가까워지지 않는다
  }
  // 아군 함선에 부딪히면 튕기기만 하고 다치지 않는다
  onImpact(v, hard) { const c = this.s.player.body.impactC; if (c && c.owner && c.owner.team === 0) return; super.onImpact(v, hard); }
  _events(B) {
    // 격침 알림 · 전투 포인트 · 증원 워프
    if (B.bp > 0 && this.st) { FW.fleetOf(this.st).bp += B.bp; B.bp = 0; }
    let come = null;
    for (const e of B.ev) {
      if (e.t === "warp" && e.in && B.S[e.id] && !B.S[e.id].jw) (come || (come = [[], []]))[B.S[e.id].side].push(B.S[e.id]);   /* 전장 안에서 뛰는 도약은 뺀다 */
      if (e.t === "kill") {
        if (e.side === 1 || e.k !== "des") this.holo.kill(e);
        if (e.my && this.me.alive) { this.s.game.sound.play("bigkill"); const f = this.s.feel; if (f) { f.addTrauma(e.k === "des" ? 0.35 : 0.55); f.rumble(0.9, 0.7, e.k === "des" ? 260 : 480); } }
      } else if (e.t === "rise") { this.combat.snd.playAt("farboom", simToWorld(B.S[e.id], _a), this.s.camera, 1, 0.55, 2400); if (this.me.alive && this.s.feel) { this.s.feel.addTrauma(0.45); this.s.feel.rumble(0.8, 0.6, 420); } }
      else if (e.t === "jump") this.combat.snd.playAt("whoosh", simToWorld(B.S[e.id], _a), this.s.camera, 0.8, e.k === "dash" ? 0.8 : 0.6, 1400);
      else if (e.t === "warp" && e.in) { const w = this.wpA; if (!w || w.sd !== e.side || w.t < 5) { this.wpA = { sd: e.side, id: e.id, t: 7, on: 0 }; this.combat.snd.playAt("whoosh", simToWorld(B.S[e.id], _a), this.s.camera, 0.9, 0.5, 1600); } }
    }
    if (come) come.forEach((L, sd) => { if (L.length) this._arrive(sd, L); });
    // 소리: 큰 함선이 가라앉을 때 (렌더러가 B.ev 를 비우기 전에 훑는다)
    this.sndN = 0;
    if (this.me.alive) for (const e of B.ev) if (e.t === "rock") { _a.set(e.x * K, MID + e.y * K, e.z * K); const d = _a.distanceTo(this.s.camera.position); if (d < 700 && this.time > (this.rkS || 0)) { this.rkS = this.time + 0.4; this.combat.snd.playAt("farboom", _a, this.s.camera, 0.55, 0.7, 700); if (d < 160 && this.s.feel) this.s.feel.addTrauma(0.25 * (1 - d / 160)); } }
    // 울림: 가까운 폭발 · 격침 · 주포가 화면과 손에 전해진다 (거리에 따라 부드럽게 줄어든다)
    const cam = this.s.camera.position, fe = this.s.feel; let tr = 0, rs = 0;
    for (const e of B.ev) {
      if (e.t === "launch") {   // 가까운 함선에서 전투기가 줄지어 튀어나온다
        const f = B.FI[e.id]; if (f && (this.lfN = (this.lfN || 0) + 1) % 2) { _a.set(f.x * K, MID + f.y * K, f.z * K); const c = B.S[e.c], x = f.x - c.x, z = f.z - c.z, l = Math.hypot(x, z) || 1; this._launchFx(_a, x / l, z / l); }
        continue;
      }
      let k = 0, r = 0;
      if (e.t === "kill") { k = e.k === "des" ? 0.34 : e.k === "cru" ? 0.5 : 0.75; r = e.k === "des" ? 260 : 520; } else if (e.t === "mhit") { k = 0.16; r = 170; } else if (e.t === "fkill") { k = 0.08; r = 70; }
      else if (e.t === "beam") { const q = B.S[e.id]; if (q) { simToWorld(q, _a); const d = _a.distanceTo(cam), u = clamp(1 - d / 300, 0, 1); tr = Math.max(tr, 0.24 * u); rs = Math.max(rs, 0.4 * u); if (this.time > (this.bmS || 0) && d < 700) { this.bmS = this.time + 0.7; this.combat.snd.playAt("farboom", _a, this.s.camera, 0.5, 1.5, 900); } } continue; }
      if (!k) continue; _a.set(e.x * K, MID + e.y * K, e.z * K); const d = _a.distanceTo(cam), u = clamp(1 - d / r, 0, 1); tr = Math.max(tr, k * u); rs = Math.max(rs, k * 1.2 * u);
      if (e.t !== "fkill" && d < 500 && this.time > (this.hitS || 0)) { this.hitS = this.time + 0.35; this.combat.snd.playAt("farboom", _a, this.s.camera, e.t === "kill" ? 0.8 : 0.35, 1.15, 700); }
    }
    if (B.cn && B.cn.st === "fire") { tr = Math.max(tr, 0.3); rs = Math.max(rs, 0.5); }
    if (tr > 0.02 && fe && this.me.alive && fe.trauma < tr) fe.addTrauma(tr - fe.trauma);
    if (rs > 0.05 && fe) fe.rumble(Math.min(1, rs), Math.min(1, rs * 0.7), 90 + rs * 260);
    for (const e of B.ev) if (e.t === "kill" && e.k !== "des" && this.sndN++ < 2) { _a.set(e.x * K, MID + e.y * K, e.z * K); if (_a.distanceTo(this.s.camera.position) < 1600) this.combat.snd.playAt("farboom", _a, this.s.camera, 0.9, 0.8, 1600); }
  }

  // ── HUD ──
  hud(h) {
    if (this.acut) return this._acutHud(h);
    drawCombatHud(this.combat, h, { radar: false });   // 레이더 대신 전장 지도 단추
    const g = h.g, u = h.u, L = h.L, B = this.B, cam = this.s.camera;
    if (this.state === "countdown") { const k = clamp(1 - this.cd / 1.8, 0, 1); if (k < 0.5) { g.fillStyle = `rgba(2,5,12,${1 - k / 0.5})`; g.fillRect(0, 0, h.W, h.H); } return; }
    // 홀로그램 브리핑
    const dots = [], A = FW.ARENA;
    for (const s of B.S) if (!s.dead && s.warp <= 0 && FW.isCap(s)) dots.push({ x: clamp(s.x / A.x, -1, 1), z: clamp(s.z / A.z, -1, 1), s: s.side, id: s.id });
    this.holo.draw(h, B, { dots });
    // 목표: 꺾쇠(화면 안) · 가장자리 화살표(화면 밖) — 마름모 없음
    const P = B.pl && B.pl[B.ph.i], me = this.me;
    this.big.hud(h);
    if (this.wpA && !this.big.inside && me.alive && !this.over && h.lvl !== "off") {   // 증원이 튀어나오는 자리를 잠깐 가리킨다
      const w = this.wpA, s = B.S[w.id], col = w.sd ? "#ff9a80" : "#8fe0ff"; if (s && !s.dead) { simToWorld(s, _a); const pr = h.project(_a, cam, _p); g.save(); g.globalAlpha = clamp(w.t / 1.2, 0, 1) * clamp((7 - w.t) / 0.5, 0, 1) * 0.95; if (pr.on) h.text(`${w.sd ? "적" : "아군"} 증원 ${Math.round(_a.distanceTo(cam.position))}m`, _p.x, _p.y - 34 * u, { size: 13, color: col, align: "center" }); else this._edgeArrow(h, _p, col, w.sd ? "적 증원" : "아군 증원"); g.restore(); }
    }
    if (P && !this.big.inside && !this.big.fade && me.alive && !this.over && h.lvl !== "off") {
      if (P.k === "grd") for (const s of FW.hunters(B).map((s) => [s, simToWorld(s, _a).distanceTo(cam.position)]).sort((x, y) => x[1] - y[1]).slice(0, 4)) { simToWorld(s[0], _a); if (h.project(_a, cam, _p).on) h.bracket(_a, cam, FW.CL[s[0].k].len * K * SZ * 0.5, "#ff9a80", `추격함 ${Math.round(s[1])}m`, 1, 2); }
      const t = FW.phTgt(B), CO = t && !t.side ? "#9fffb0" : "#7fe8ff";   // 지켜야 할 아군은 연두색
      if (t) {
        simToWorld(t, _a); const d = _a.distanceTo(cam.position), pr = h.project(_a, cam, _p), R = FW.CL[t.k].len * K * SZ * 0.55;
        if (pr.on) { if (!this.prox.has(t.id)) h.bracket(_a, cam, R, CO, `${t.side ? (P.k === "lane" ? "전선의 적" : P.op || "표적") : "지킬 배"} ${Math.round(d)}m`, 1, 2); else { g.save(); g.globalAlpha = 0.9; h.text(`${Math.round(d)}m`, _p.x, _p.y - Math.min(h.H * 0.3, R / Math.max(d, 1) * h.H) - 8 * u, { size: 12, color: CO, align: "center", shadow: false }); g.restore(); } }
        else this._edgeArrow(h, _p, CO, `${t.side ? "" : "지킬 배 "}${Math.round(d)}m`);
      }
    }
    if (this.state === "run" && !this.over) this._mini(h);
    h.text(`재출격 ${Math.max(0, this.sortLeft)}`, L.r - 12 * u, this.mapRect(h).y + this.mapRect(h).h + 11 * u, { size: 11, color: "#9fdcec", align: "right", shadow: false, base: "middle" });
    if (this.over) { const k = clamp((this.over.t - 0.5) / 1.2, 0, 1); if (k > 0) { g.fillStyle = `rgba(2,5,12,${0.55 * k})`; g.fillRect(0, 0, h.W, h.H); } }
  }
  // 작은 전장 지도: 왼쪽이 우리, 오른쪽이 적. 줄 셋의 전선이 이어진 선으로 보이고 함선은 실제 자리에 찍힌다. 누르면 전체 전장이 열린다
  mapRect(h) { const L = h.L, u = h.u, w = clamp(176 * u, 132, 220), hh = w * 0.62; return { x: L.r - 12 * u - w, y: L.touch ? L.radarY - L.radarR : L.t + 4 * u, w, h: hh }; }
  _mini(h) {
    const g = h.g, u = h.u, B = this.B, r = this.mapRect(h), AX = 5700, AZ = 3500, S = this.frS || (this.frS = [0, 0, 0]), X = (x) => r.x + r.w * clamp(0.5 + x / AX * 0.5, 0.02, 0.98), Y = (z) => r.y + r.h * clamp(0.5 + z / AZ * 0.5, 0.03, 0.97);
    g.save(); g.beginPath(); g.rect(r.x, r.y, r.w, r.h); g.clip(); g.fillStyle = "rgba(4,14,26,0.62)"; g.fillRect(r.x, r.y, r.w, r.h);
    const P = []; for (let i = 0; i < 3; i++) { S[i] += (B.fr[i].v - S[i]) * 0.06; P.push([X(S[i] * 2500), r.y + r.h * (i + 0.5) / 3]); }
    const line = () => { g.lineTo(P[0][0], r.y); for (const q of P) g.lineTo(q[0], q[1]); g.lineTo(P[2][0], r.y + r.h); };
    g.fillStyle = "rgba(70,150,190,0.26)"; g.beginPath(); g.moveTo(r.x, r.y); line(); g.lineTo(r.x, r.y + r.h); g.fill();
    g.fillStyle = "rgba(200,80,56,0.24)"; g.beginPath(); g.moveTo(r.x + r.w, r.y); line(); g.lineTo(r.x + r.w, r.y + r.h); g.fill();
    g.strokeStyle = "rgba(240,248,252,0.75)"; g.lineWidth = 1.2 * u; g.beginPath(); g.moveTo(P[0][0], r.y); line(); g.stroke();
    for (let sd = 0; sd < 2; sd++) {
      g.fillStyle = sd ? "#ff8a6c" : "#7fd8ff"; g.beginPath();
      for (const s of B.S) { if (s.dead || s.side !== sd || s.warp > 0 || s.k === "fi") continue; const x = X(s.x), y = Y(s.z); if (s.k === "sta") { g.rect(x - 2.6 * u, y - 2.6 * u, 5.2 * u, 5.2 * u); continue; } const l = (s.k === "flag" ? 5.4 : s.k === "bat" || s.k === "car" ? 4.2 : s.k === "cru" ? 3.3 : 2.4) * u, a = Math.sin(s.yaw), b = Math.cos(s.yaw); g.moveTo(x + a * l, y + b * l); g.lineTo(x - a * l * 0.8 - b * l * 0.55, y - b * l * 0.8 + a * l * 0.55); g.lineTo(x - a * l * 0.8 + b * l * 0.55, y - b * l * 0.8 - a * l * 0.55); g.closePath(); }
      g.fill();
    }
    const t = FW.phTgt(B); if (t) { const x = X(t.x), y = Y(t.z); g.strokeStyle = t.side ? "#ffe2a0" : "#9fffb0"; g.lineWidth = 1.4 * u; g.beginPath(); g.arc(x, y, 6.5 * u, 0, PI * 2); g.stroke(); }
    if (this.me.alive) { const d = this.s.camera.getWorldDirection(_a), n = Math.hypot(d.x, d.z) || 1, a = d.x / n, b = d.z / n, x = X(B.dr.x), y = Y(B.dr.z), l = 6 * u; g.fillStyle = "#fff2b8"; g.strokeStyle = "rgba(0,0,0,0.7)"; g.lineWidth = u; g.beginPath(); g.moveTo(x + a * l, y + b * l); g.lineTo(x - a * l * 0.7 - b * l * 0.7, y - b * l * 0.7 + a * l * 0.7); g.lineTo(x - a * l * 0.25, y - b * l * 0.25); g.lineTo(x - a * l * 0.7 + b * l * 0.7, y - b * l * 0.7 - a * l * 0.7); g.closePath(); g.fill(); g.stroke(); }
    g.restore(); g.save(); g.strokeStyle = "rgba(127,232,255,0.55)"; g.lineWidth = u; g.strokeRect(r.x, r.y, r.w, r.h);
    const e = 7 * u, ex = r.x + r.w - 5 * u, ey = r.y + 5 * u; g.strokeStyle = "#eaffff"; g.lineWidth = 1.5 * u; g.beginPath(); g.moveTo(ex - e, ey); g.lineTo(ex, ey); g.lineTo(ex, ey + e); g.moveTo(ex, ey); g.lineTo(ex - e, ey + e); g.stroke(); g.restore();
    if (!h.L.touch) h.text("N", r.x + 8 * u, r.y + 11 * u, { size: 11, color: "#bfe6f2", align: "center", shadow: false, base: "middle" });
  }
  // 화면 가장자리의 방향 화살표 (마름모 아님)
  _edgeArrow(h, p, col, label) {
    const g = h.g, u = h.u, W = h.W, H = h.H, cx = W / 2, cy = H / 2;
    let ang = Math.atan2(-p.vy, p.vx); if (!p.front) ang = Math.atan2(-p.vy * 0.35, p.vx || 1);
    const m = 34 * u, rx = W / 2 - m, ry = H / 2 - m, c = Math.cos(ang), s = Math.sin(ang), k = Math.min(rx / Math.max(1e-3, Math.abs(c)), ry / Math.max(1e-3, Math.abs(s)));
    h.chevron(cx + c * k, cy + s * k, ang, 9 * u, col);
    h.text(label, cx + c * (k - 24 * u), cy + s * (k - 24 * u), { size: 11, color: col, align: "center", base: "middle", shadow: false });
  }

  dispose() {
    this._acutEnd(); for (const G of this.wgs || []) G.dispose(); this.wgs = null;
    this.s.player.body.dragK = 1;
    for (const [, P] of [...this.prox]) { try { this._dropProxy(P); } catch (_) { /* 정리 실패는 무시 */ } }
    if (this.big) this.big.dispose(); if (this.sb) this.sb.dispose();
    if (this.root) this.s.world.scene.remove(this.root);
    for (const x of this.own) x.dispose();
    if (this.st && !this.left) FW.store(this.st);
    super.dispose();
  }
}

registerMode("fleetwar", FleetWarMode);
