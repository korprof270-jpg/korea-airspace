// 함대전 구역 전투 (게임 모드 "fleetwar") — 행성 궤도 구역 하나의 우주 대함대전에 드론으로 직접 참가한다 (fleetwarui.js 의 구역 선택 → 출격)
//  · 전투 본체는 fleetwarcore.js 의 구역 전투(B): 수십 척의 대형함 · 수백 기의 전투기 · 주포/미사일/증원 워프가 30Hz 로 돈다. 그리는 것은 fleetwarmap.js SpaceBattle(호스트 모드)
//    → 세션 월드의 장면 안, 축척 FW_K 로 줄인 그룹에 함선 · 포화 · 폭발 · 워프 · 주포 지원이 그려진다 (배경 행성 · 지형은 maps/fwzones.js)
//  · 나는 FPV 드론: 기체 · 조종 · 무기 · 체력 · 재출격 규칙은 그대로 (우주라 공기 저항만 작다). 가까운 함선에는 충돌 · 피격용 대리 몸체(함선 몸통 · 약점)를 붙인다
//      - 적 전투기(적 드론) 격추 → B 의 전투기 하나 격추(제공권 단계) · 약점(포탑/엔진/실드 발생기/함교) 파괴 → 함선 능력 저하 · 몸통 피격 → 선체 피해
//      - 적 대형함이나 요새를 몇 초 조준하면(또는 [주포] 키/버튼) 아군 기함의 주포 지원: 충전(6초) → 굵은 빛줄기. 한 구역 1~3회 · 긴 재충전
//  · 단계 진행(2~4단계) · 시간 제한 · 증원 · 분기는 B 가 정한다. 안내는 홀로그램(fleetwarholo.js HoloUI): 작전 하달 패널 → HUD 구석 목표 아이콘 · 점수 배지 · 알림 · 주포 게이지
//  · 적은 마름모로 표시하지 않는다(combathud.js 가 함대전에서는 끈다): 목표는 꺾쇠(화면 안) · 가장자리 화살표(화면 밖)
//  · 다른 구역의 전황은 이 시간에도 흐른다(orbitStep). 끝나면 g.ui.fwZoneDone({ res, zi, ratio })
//  · 번쩍임 · 점멸 · 슬로모션 · 강한 흔들림 없음
import * as THREE from "../../vendor/three.module.min.js";
import { registerMode } from "../session.js";
import { CombatMode } from "./combatmode.js";
import { drawCombatHud } from "../combathud.js";
import { FW_MID as MID, FW_K as K, FW_SIZE } from "../maps/fwzones.js";
import { SpaceBattle } from "../fleetwarmap.js";
import { HoloUI } from "../fleetwarholo.js";
import * as FW from "../fleetwarcore.js";

const V3 = THREE.Vector3, PI = Math.PI;
const _a = new V3(), _b = new V3(), _c = new V3(), _d = new V3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, front: false, on: false };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rnd = (a, b) => a + Math.random() * (b - a);
const TIER = { low: { prox: 5, bot: [2, 3] }, med: { prox: 8, bot: [3, 5] }, high: { prox: 10, bot: [4, 7] } };
const SZ = 2.5;   // 함선을 그리는 크기 배율 (시뮬 길이 × 축척 × SZ)
const HULL_K = 14, WCOL = { tur: 0xffa04a, eng: 0xffe070, gen: 0x70c8ff, brg: 0xff6a6a }, WNAME = { tur: "포탑", eng: "엔진", gen: "실드 발생기", brg: "함교" };
const WHP = { tur: 36, eng: 54, gen: 90, brg: 108 }, WR = { tur: 1.7, eng: 2.3, gen: 3.2, brg: 2.8 };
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
    this.holo = new HoloUI(); this.cnMsg = 0; this.sndN = 0; this.saveT = 0;
  }

  start() {
    const s = this.s, fw = this.fw, q = s.game.q === "ultra" ? "high" : s.game.q || "med";
    this.T = TIER[q] || TIER.med; this.q = q;
    s.slowMo = () => {};   // 함대전: 슬로모션 없음
    const c = this.initCombat({ onKill: (a, k) => this._onKill(a, k), onDamage: (a, amt, k) => this._onDamage(a, amt, k), spawnPoint: (a) => this._spawnPt(a), botGoal: (a) => this._botGoal(a) });
    c.barkNext = Infinity;
    const st = FW.load(); this.st = st && st.orb && st.orb.p === fw.p ? st : null;
    this.B = FW.makeBattle(fw.spec || { p: fw.p, zi: 0, seed: 7, diff: this.cfg.difficulty || "mid", scen: "ambush", a: 6, e: 6 });
    const B = this.B; B.wantEv = true; B.auto = 1;
    const root = (this.root = new THREE.Group()); root.scale.setScalar(K); root.position.set(0, MID, 0); s.world.scene.add(root);
    this.host = { root, camera: s.camera, K, sz: SZ, camLocal: new V3() };
    this.sb = new SpaceBattle(s.game.renderer, q, this.host); this.sb.bind(B);
    s.player.body.dragK = 0.4;
    // 보이지 않는 포대(함포 사격의 주인) · 약점 표지 재료
    this.flakA = c.addProp(new THREE.Object3D(), { name: "함포", team: 1, radius: 1, hp: 1e6, maxHp: 1e6, static: true, targetable: false, noTarget: true, invulnerable: true });
    this.wg = new THREE.SphereGeometry(1, 12, 8); this.wr = new THREE.TorusGeometry(1.5, 0.08, 6, 20);
    this.wm = {}; for (const k in WCOL) this.wm[k] = new THREE.MeshBasicMaterial({ color: WCOL[k], transparent: true, opacity: 0.85, fog: false });
    this.own.push(this.wg, this.wr, ...Object.values(this.wm));
    const sp = this._spawnPt(this.me); this.placePlayer(sp.pos, sp.yaw);
    for (let i = 0; i < this.T.bot[0]; i++) c.spawnBot({ kind: "ace", team: 0, respawns: true, name: `편대 ${i + 1}`, pos: this._spawnPt({ team: 0 }).pos });
    const ne = Math.round(this.T.bot[1] * (0.7 + 0.3 * this.dk));
    for (let i = 0; i < ne; i++) c.spawnBot({ kind: i % 3 === 2 ? "jet" : i % 4 === 3 ? "ace" : "grunt", team: 1, respawns: true, pos: this._spawnPt({ team: 1 }).pos });
    this.cnKey = 0;
  }

  // ── 위치 ──
  _ships(side, pred) { const out = []; for (const s of this.B.S) if (!s.dead && s.side === side && s.warp <= 0 && (!pred || pred(s))) out.push(s); return out; }
  _anchor(side) {
    const L = this._ships(side, (s) => s.k === "car"); if (L.length) return L[(Math.random() * L.length) | 0];
    const f = this._ships(side, (s) => FW.isCap(s)); return f.length ? f[(Math.random() * f.length) | 0] : null;
  }
  _spawnPt(a) {
    const side = a.team === 1 ? 1 : 0, sh = this.B && this._anchor(side);
    if (!sh) return { pos: new V3(side ? 600 : -600, MID, rnd(-100, 100)), yaw: side ? PI / 2 : -PI / 2 };
    const L = FW.CL[sh.k].len * K * SZ, pos = simToWorld(sh, new V3());
    pos.x += (side ? -1 : 1) * L * 0.25 + rnd(-6, 6); pos.y += L * 0.22 + 16 + rnd(0, 10); pos.z += rnd(-L * 0.12, L * 0.12);
    return { pos, yaw: side ? PI / 2 : -PI / 2 };
  }
  _botGoal(a) {
    if (a.ai.target || a.ai.goal) return null;
    const side = a.team === 1 ? 1 : 0, B = this.B, g = a.fwG || (a.fwG = new V3());
    let t = null;
    if (side === 0) { const P = B.pl && B.pl[B.ph.i], r = P && P.ref ? B.S[B.ref[P.ref]] : B.tg; t = r && !r.dead ? r : null; }   // 아군 편대: 지금 단계의 표적 쪽으로
    if (!t) { const L = this._ships(side, (s) => FW.isCap(s)); t = L.length ? L[(a.id * 7) % L.length] : null; }
    if (!t) return null;
    const ph = this.time * 0.25 + a.id, R = Math.max(40, FW.CL[t.k].len * K * SZ * 0.9);
    simToWorld(t, g); g.x += Math.cos(ph) * R; g.y += Math.sin(ph * 0.7) * R * 0.25 + 8; g.z += Math.sin(ph) * R;
    return g;
  }

  // ── 대리 몸체: 가까운 대형함 · 약점 ──
  _hullBoxes(s) { const L = FW.CL[s.k].len * K * SZ; return s.k === "sta" ? [[0, 0, 0, L * 0.4, L * 0.2, L * 0.4]] : [[0, 0, 0, L * 0.17, L * 0.1, L * 0.47], [0, L * 0.12, -L * 0.12, L * 0.07, L * 0.06, L * 0.13]]; }
  _mkProxy(s) {
    const c = this.combat, w = this.s.world, node = new THREE.Object3D(); w.scene.add(node);
    const nm = (s.side ? "적 " : "아군 ") + (s.giant ? "거대 기함" : CAPN[s.k]), enemy = s.side === 1;
    const a = c.addProp(node, { name: nm, team: s.side, radius: FW.CL[s.k].len * K * SZ * 0.4, hp: 1000, maxHp: 1000, static: true, targetable: enemy, flagship: true, armor: 1 });
    a.fwShip = s; a.ai = { lastHit: null, lastHitT: 0 };
    const cols = w.rider(node, this._hullBoxes(s), enemy ? "enemy" : "mover"); for (const cc of cols) cc.owner = a; a.colliders = cols;
    const P = { s, node, a, cols, weak: [] }; if (!s.wp0 && s.wp) s.wp0 = { ...s.wp };
    this._place(P);
    if (enemy && s.wp) for (const kind of ["tur", "eng", "gen", "brg"]) for (let i = 0; i < s.wp[kind]; i++) P.weak.push(this._mkWeak(P, kind, i));
    return P;
  }
  // 약점 표지: 함선 몸통 위 (선체 좌표 · 길이 단위)
  _wOff(s, kind, i, o) {
    const n = s.wp0 && s.wp0[kind] || 1;
    if (kind === "tur") o.set((i % 2 ? 1 : -1) * 0.075, 0.1, 0.34 - Math.floor(i / 2) * 0.22 - (i % 2) * 0.05);
    else if (kind === "eng") o.set((i - (n - 1) / 2) * 0.1, 0.0, -0.5);
    else if (kind === "gen") o.set(0, 0.17, 0.1);
    else o.set(0, 0.23, -0.1);
    return o;
  }
  _mkWeak(P, kind, i) {
    const s = P.s;
    const g = new THREE.Group(), r = WR[kind] * (0.6 + FW.CL[s.k].len * K * SZ / 40), sph = new THREE.Mesh(this.wg, this.wm[kind]), ring = new THREE.Mesh(this.wr, this.wm[kind]);
    sph.scale.setScalar(r * 0.6); ring.scale.setScalar(r); ring.rotation.x = PI / 2; g.add(sph, ring); this.s.world.scene.add(g);
    const hp = WHP[kind] * (0.8 + 0.3 * this.dk);
    const a = this.combat.addProp(g, { name: WNAME[kind], team: 1, radius: r * 1.1, hp, maxHp: hp, static: true, targetable: true, armor: 1 });
    a.fwW = { id: s.id, kind, i }; a.ai = { lastHit: null, lastHitT: 0 };
    return { a, g, kind, i };
  }
  _place(P) {
    const s = P.s; simToWorld(s, P.node.position); _e.set(-s.pit, s.yaw, s.rol || 0, "YXZ"); P.node.quaternion.setFromEuler(_e);
    P.a.pos.copy(P.node.position); P.a.vel.set(Math.sin(s.yaw) * s.sp * K, 0, Math.cos(s.yaw) * s.sp * K);
    const pc = FW.hullPct(s); P.a.maxHp = 1000; P.a.hp = Math.max(1, pc * 1000); P.a.fwHp = pc;
    const L = FW.CL[s.k].len * K * SZ;
    for (const W of P.weak) { if (!W.a.alive) continue; this._wOff(s, W.kind, W.i, _a).multiplyScalar(L).applyQuaternion(P.node.quaternion).add(P.node.position); W.g.position.copy(_a); W.a.pos.copy(_a); W.g.visible = s.warp <= 0; }
  }
  _dropProxy(P) {
    const c = this.combat, sc = this.s.world.scene;
    for (const W of P.weak) { sc.remove(W.g); if (W.a.alive || c.actors.includes(W.a)) c.removeActor(W.a); }
    for (const cc of P.cols) cc.off = true;
    if (c.actors.includes(P.a)) c.removeActor(P.a);
    sc.remove(P.node); this.prox.delete(P.s.id);
  }
  _syncProxies() {
    const cp = this.s.camera.position, near = [];
    for (const s of this.B.S) { if (s.dead || s.warp > 0 || !FW.isCap(s) && s.k !== "sta") continue; const d = simToWorld(s, _b).distanceTo(cp) - FW.CL[s.k].len * K * SZ * 0.5; if (d < 520) near.push([d, s]); }
    near.sort((x, y) => x[0] - y[0]);
    const want = new Set(near.slice(0, this.T.prox).filter((x) => x[0] < 420 || this.prox.has(x[1].id)).map((x) => x[1].id));
    for (const [id, P] of this.prox) if (!want.has(id) || P.s.dead) this._dropProxy(P);
    for (const id of want) if (!this.prox.has(id)) { const P = this._mkProxy(this.B.S[id]); this.prox.set(id, P); }
  }

  // ── 전투 사건 ──
  _onDamage(a, amt, k) {
    if (a.fwShip) {
      const s = a.fwShip;
      if (k && k.isPlayer && !s.dead) FW.hullHit(this.B, s.id, amt * HULL_K);
      a.hp = Math.max(1, FW.hullPct(s) * 1000); return;
    }
    if (a.fwW) { if (!(k && k.isPlayer)) a.hp = Math.min(a.maxHp, a.hp + amt); return; }
  }
  _onKill(a, k) {
    const B = this.B;
    if (a.isPlayer) { if (--this.sortLeft < 0 && !this.over) this._end("lose"); else if (!this.over) this.s.hud.toast(`재출격 — 남은 ${Math.max(0, this.sortLeft)}회`, "#7fe6ff", 1.4, 18); return; }
    if (a.fwW) {
      const w = a.fwW, P = this.prox.get(w.id);
      if (FW.weakHit(B, w.id, w.kind)) { this.s.fx.destroy(a.pos, 1.4); this.s.fx.debrisBurst(a.pos, 0x6a6a72, 8, 10, 0.8); this.s.hud.toast(`${WNAME[w.kind]} 파괴`, "#ffd24a", 1.2, 20); }
      if (P) { const W = P.weak.find((x) => x.a === a); if (W) { this.s.world.scene.remove(W.g); P.weak.splice(P.weak.indexOf(W), 1); } }
      this.combat.removeActor(a);
      return;
    }
    if (a.kind === "bot" && !a.fwShip) {   // 드론(전투기) 격추 → B 의 전투기 하나
      const side = a.team === 1 ? 1 : 0; FW.fighterDown(B, side, (a.pos.x) / K, (a.pos.y - MID) / K, a.pos.z / K);
    }
  }
  _end(res) {
    if (this.over || this.state === "done") return;
    if (this.state === "countdown") this.state = "run";
    this.over = { res, t: 0 }; this.combat.frozen = res !== "abort";
    this.s.game.sound.play(res === "win" ? "win" : res === "abort" ? "click" : "fail");
    this.holo.notes.push({ txt: res === "win" ? "구역 확보" : res === "lose" ? "작전 실패" : "철수", sd: res === "win" ? 0 : 1, age: 0, dur: 3.5, big: 1 });
  }
  _leave() {
    if (this.left) return; this.left = true;
    const g = this.s.game, res = this.over ? this.over.res : "abort", B = this.B;
    if (g.session !== this.s) return;
    const rep = { res, zi: this.fw.zi, ratio: clamp(FW.ratio_(B, 0), 0.2, 1), out: FW.zoneOutcome(B) };
    g.ui.fwZoneDone(rep);
  }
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
  _cannon(dt) {
    const B = this.B, c = this.combat; if (!B.cn || !this.me.alive || this.state !== "run") return;
    let id = -1; const a = c.aim; if (a && a.fwShip && this._bigTarget(a.fwShip)) id = a.fwShip.id; else if (a && a.fwW && this._bigTarget(B.S[a.fwW.id])) id = a.fwW.id; else id = this._viewTarget();
    const inp = this.s.game.input;
    if (inp.take("cannon")) {
      if (id >= 0 && FW.cannonReady(B)) { FW.cannonAim(B, id, 2.3); this.s.hud.toast("주포 지원 요청", "#7fe8ff", 1.2, 18); }
      else this.s.hud.toast(B.cn.lock ? "주포 잠김 — 재머를 파괴하세요" : B.cn.cred <= 0 ? "주포 충전 점수 부족" : B.cn.cd > 0 ? "주포 재충전 중" : "대형함을 조준하세요", "#9fdcec", 1.3, 16);
    } else FW.cannonAim(B, id, dt);
    this.cnId = id;
  }

  // ── 함포 사격: 가까운 적함이 내 드론을 노린다 ──
  _flak(dt) {
    const me = this.me; if (!me.alive || this.over || (this.flakT -= dt) > 0) return;
    this.flakT = rnd(0.45, 0.8) / this.dk;
    let best = null, bd = 1e9; const mp = this.s.camera.position;
    for (const [, P] of this.prox) { const s = P.s; if (s.side !== 1 || s.dead || s.warp > 0 || s.tuk < 0.2) continue; const d = P.node.position.distanceTo(me.pos) - FW.CL[s.k].len * K * SZ * 0.4; if (d < 230 && d < bd) { bd = d; best = P; } }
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

  update(dt) {
    const s = this.s, B = this.B, b = s.player.body;
    if (this.state === "countdown") { this.count = 99; if ((this.cd -= dt) <= 0) this.state = "run"; }
    super.update(dt);
    b.dragK = 0.4;
    // 전투 sim (30Hz)
    this.acc += dt; let n = 0;
    while (this.acc >= 1 / 30 && n++ < 4) { FW.step(B, 1 / 30); this.acc -= 1 / 30; }
    if (n >= 4) this.acc = 0;
    if (B.pev.length) { for (const e of B.pev) this.holo.push(e, B); B.pev.length = 0; }
    this._events(B);
    // 다른 구역의 전황
    const O = this.st && this.st.orb;
    if (O && !this.over) { FW.orbitStep(O, dt, this.fw.zi); O.ev.length = 0; if ((this.saveT += dt) > 8) { this.saveT = 0; FW.store(this.st); } if (O.over) this._end("abort"); }
    // 그리기
    this.host.camLocal.copy(s.camera.position).sub(this.root.position).multiplyScalar(1 / K);
    this.sb.frame(dt, innerWidth, innerHeight);
    if ((this.proxT -= dt) <= 0) { this.proxT = 0.25; this._syncProxies(); }
    for (const [, P] of this.prox) this._place(P);
    this.holo.update(dt);
    if (b.pos.y < 40) b.vel.y += (40 - b.pos.y) * 0.9 * dt + 10 * dt;   // 보이지 않는 바닥 대신: 낮게 내려가면 부드럽게 밀어 올린다
    if (this.over) { if ((this.over.t += dt) > 3 && !this.left) setTimeout(() => this._leave(), 0); return; }
    if (this.state === "run") { this._cannon(dt); this._flak(dt); }
    if (B.over && !this.over) this._end(B.over.win ? "win" : "lose");
    this.time = B.t;
  }
  _events(B) {
    // 소리: 큰 함선이 가라앉을 때 (렌더러가 B.ev 를 비우기 전에 훑는다)
    this.sndN = 0;
    for (const e of B.ev) if (e.t === "kill" && e.k !== "des" && this.sndN++ < 2) { _a.set(e.x * K, MID + e.y * K, e.z * K); if (_a.distanceTo(this.s.camera.position) < 1600) this.combat.snd.playAt("farboom", _a, this.s.camera, 0.9, 0.8, 1600); }
  }

  // ── HUD ──
  hud(h) {
    drawCombatHud(this.combat, h);
    const g = h.g, u = h.u, L = h.L, B = this.B, cam = this.s.camera;
    if (this.state === "countdown") { const k = clamp(1 - this.cd / 1.8, 0, 1); if (k < 0.5) { g.fillStyle = `rgba(2,5,12,${1 - k / 0.5})`; g.fillRect(0, 0, h.W, h.H); } return; }
    // 홀로그램 브리핑
    const dots = [], A = FW.ARENA;
    for (const s of B.S) if (!s.dead && s.warp <= 0 && FW.isCap(s)) dots.push({ x: clamp(s.x / A.x, -1, 1), z: clamp(s.z / A.z, -1, 1), s: s.side, id: s.id });
    this.holo.draw(h, B, { dots });
    // 목표: 꺾쇠(화면 안) · 가장자리 화살표(화면 밖) — 마름모 없음
    const P = B.pl && B.pl[B.ph.i], me = this.me;
    if (P && me.alive && !this.over && h.lvl !== "off") {
      let t = P.ref ? B.S[B.ref[P.ref]] : B.tg; if (P.k === "gen" || P.k === "eng" || P.k === "tur") t = B.tg;
      if (t && !t.dead && t.warp <= 0) {
        simToWorld(t, _a); const d = _a.distanceTo(cam.position), pr = h.project(_a, cam, _p), R = FW.CL[t.k].len * K * SZ * 0.55;
        if (pr.on) { if (!this.prox.has(t.id)) h.bracket(_a, cam, R, "#7fe8ff", `${P.op || "표적"} ${Math.round(d)}m`, 1, 2); else { g.save(); g.globalAlpha = 0.9; h.text(`${Math.round(d)}m`, _p.x, _p.y - Math.min(h.H * 0.3, R / Math.max(d, 1) * h.H) - 8 * u, { size: 12, color: "#7fe8ff", align: "center", shadow: false }); g.restore(); } }
        else this._edgeArrow(h, _p, "#7fe8ff", `${Math.round(d)}m`);
      }
    }
    // 아래: 재출격 · 전력
    const w = 150 * u, x = L.cx - w / 2, y = L.t + 4 * u;
    h.text(`재출격 ${Math.max(0, this.sortLeft)}`, L.r - 12 * u, L.t + 10 * u, { size: 11, color: "#9fdcec", align: "right", shadow: false, base: "middle" });
    g.fillStyle = "rgba(255,106,80,0.5)"; g.fillRect(x, y + 2 * u, w, 3 * u); g.fillStyle = "rgba(79,224,255,0.85)"; const ra = FW.ratio_(B, 0), re = FW.ratio_(B, 1); g.fillRect(x, y + 2 * u, w * clamp(ra / Math.max(0.01, ra + re), 0, 1), 3 * u);
    if (this.over) { const k = clamp((this.over.t - 0.5) / 1.2, 0, 1); if (k > 0) { g.fillStyle = `rgba(2,5,12,${0.55 * k})`; g.fillRect(0, 0, h.W, h.H); } }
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
    this.s.player.body.dragK = 1;
    for (const [, P] of [...this.prox]) { try { this._dropProxy(P); } catch (_) { /* 정리 실패는 무시 */ } }
    if (this.sb) this.sb.dispose();
    if (this.root) this.s.world.scene.remove(this.root);
    for (const x of this.own) x.dispose();
    if (this.st && !this.left) FW.store(this.st);
    super.dispose();
  }
}

registerMode("fleetwar", FleetWarMode);
