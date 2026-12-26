// 함대전의 큰 장면 셋 (modes/fleetwar.js 가 돌린다)
//  · 적함 돌입: 실드가 걷힌 적 대형함의 격납고로 뛰어들어 → 내부를 지나 동력로를 부수고 → 제한 시간 안에 탈출하면 그 함선이 가라앉는다
//  · 적 기함 주포: 충전하는 동안 포구를 부수면 저지. 놓치면 아군 대형함 하나가 두 동강 난다
//  · 두 동강 난 선체: 조각이 충돌체로 떠다니고, 옆 함선과 부딪히면 그 배도 크게 다친다
// 번쩍임 · 점멸 없음: 빛은 모두 0.3초 넘게 걸려 켜지고 꺼진다
import * as THREE from "../../vendor/three.module.min.js";
import * as FW from "../fleetwarcore.js";
import { FW_MID as MID, FW_K as K } from "../maps/fwzones.js";
import { IN } from "../maps/fwinner.js";
const V3 = THREE.Vector3, _a = new V3(), _b = new V3(), _c = new V3(), _e = new THREE.Euler(), _q = new THREE.Quaternion(), _p = { x: 0, y: 0, on: false };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), HALFW = 0.12;
const CANN = { first: 45, gap: 85, chg: 34, max: 3, hp: 460 }, BOARD = { first: 25, gap: 60, max: 2, core: 620, esc: 24 };
const SZ = 5;

export class FwEvents {
  constructor(m) {
    this.m = m; this.wk = new Map(); this.cT = CANN.first; this.cN = 0; this.ch = null; this.bT = BOARD.first; this.bN = 0; this.gate = null; this.in = null; this.fade = 0; this.go = null; this.tick = 0; this.own = [];
    const mk = (g, mt) => { const o = new THREE.Mesh(g, mt); o.visible = false; o.userData.toonDone = true; m.s.world.scene.add(o); this.own.push(o); return o; }, basic = (c, o = 1) => new THREE.MeshBasicMaterial({ color: c, transparent: o < 1, opacity: o, fog: false, depthWrite: o >= 1 });
    this.orb = mk(new THREE.IcosahedronGeometry(1, 3), basic(0xff7a30, 0.55)); this.orb2 = mk(new THREE.IcosahedronGeometry(0.55, 3), basic(0xffc890));
    // 격납고 입구: 어두운 문틀과 안쪽 등
    const G = (this.door = new THREE.Group()), dk = new THREE.MeshLambertMaterial({ color: 0x3b3430 }), hole = basic(0x0a0706), lamp = basic(0xffa050); this.doorM = [dk, hole, lamp];
    const bx = (x, y, z, a, b, c, mt) => { const o = new THREE.Mesh(new THREE.BoxGeometry(a, b, c), mt); o.position.set(x, y, z); G.add(o); };
    bx(0, 6.4, 0, 21, 2.4, 9, dk); bx(0, -6.4, 0, 21, 2.4, 9, dk); bx(-9.4, 0, 0, 2.4, 11, 9, dk); bx(9.4, 0, 0, 2.4, 11, 9, dk); bx(0, 0, -3.4, 17, 11, 0.6, hole);
    for (const s of [-1, 1]) { bx(0, s * 4.9, -4.55, 16, 0.35, 0.3, lamp); bx(0, s * 3.1, -3.8, 10, 0.22, 0.2, lamp); bx(s * 5.2, 0, -3.8, 0.22, 6.4, 0.2, lamp); }
    G.visible = false; G.userData.toonDone = true; m.s.world.scene.add(G);
    // 동력로
    const R = (this.core = new THREE.Group()); this.coreM = [new THREE.MeshBasicMaterial({ color: 0xff8a3a }), new THREE.MeshLambertMaterial({ color: 0x4a423c })];
    R.add(new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.2, 20, 20), this.coreM[0])); for (let i = 0; i < 4; i++) { const t = new THREE.Mesh(new THREE.TorusGeometry(4.6, 0.7, 8, 24), this.coreM[1]); t.rotation.x = Math.PI / 2; t.position.y = -7.5 + i * 5; R.add(t); }
    R.position.copy(IN.core); R.userData.toonDone = true; m.s.world.scene.add(R);
  }
  get inside() { return !!this.in; }
  say(l) { this.m.B.pev.push({ t: "say", l }); }
  note(txt, sd = 0) { this.m.B.pev.push({ t: "note", txt, sd }); }
  w(s, o) { return o.set(s.x * K, MID + s.y * K, s.z * K); }
  len(s) { return FW.CL[s.k].len * K * SZ; }
  loc(s, x, y, z, o) { _e.set(-s.pit, s.yaw, s.rol || 0, "YXZ"); return o.set(x, y, z).multiplyScalar(this.len(s)).applyQuaternion(_q.setFromEuler(_e)).add(this.w(s, _c)); }
  held(s) { const B = this.m.B; return s === B.tg && B.ph.i < B.sinkIdx; }   // 앞 단계가 남은 표적함은 아직 가라앉으면 안 된다

  update(dt) {
    const m = this.m, B = m.B, me = m.s.player.body;
    if (this.go) this._go(dt); else this.fade = Math.max(0, this.fade - dt / 0.45);
    this._wrecks(dt, B, me);
    if (m.over || m.state !== "run") { if (this.ch) this._chEnd(); return; }
    if (this.in) this._inside(dt, B, me); else this._gate(dt, B, me);
    this._cannon(dt, B, me);
  }

  // ── 적 기함 주포 ──
  _cannon(dt, B, me) {
    const c = this.ch;
    if (!c) {
      if (this.in || this.cN >= CANN.max || (this.cT -= dt) > 0) return; this.cT = 6;
      let best = null, bd = 1500; for (const s of B.S) { if (s.dead || s.side !== 1 || s.warp > 0 || (s.k !== "flag" && s.k !== "bat")) continue; const d = this.w(s, _a).distanceTo(me.pos) - (s.k === "flag" ? 500 : 0); if (d < bd) { bd = d; best = s; } }
      if (!best) return;
      const tg = this._victim(B, best); if (!tg) return;
      const node = new THREE.Object3D(), hp = CANN.hp * (0.85 + 0.3 * m_dk(this.m)); this.m.s.world.scene.add(node);
      const a = this.m.combat.addProp(node, { name: "주포 포구", team: 1, radius: 5.5, hp, maxHp: hp, static: true, targetable: true, armor: 1 }); a.fwMz = 1; a.ai = { lastHit: null, lastHitT: 0 };
      this.ch = { s: best, tg, a, node, t: 0, mt: 0 }; this.cN++;
      this.say(`c|저 큰 놈이 우리 ${tg.k === "car" ? "항모" : "전함"}한테 주포를 겨눴다. 쏘기 전에 포구부터 막아!`); return;
    }
    c.t += dt; const s = c.s; if (s.dead) { this._chEnd(); return; }
    if (c.tg.dead) { c.tg = this._victim(B, s); if (!c.tg) { this._chEnd(); return; } }
    this.loc(s, 0, 0, 0.49, _a); if (c.a) { c.node.position.copy(_a); c.a.pos.copy(_a); }
    if (!c.fire) {
      const u = clamp(c.t / CANN.chg, 0, 1), r = 1.4 + 4.2 * u; this.orb.visible = this.orb2.visible = true; this.orb.position.copy(_a); this.orb2.position.copy(_a); this.orb.scale.setScalar(r * 1.35); this.orb2.scale.setScalar(r * 1.2);
      if ((c.mt -= dt) <= 0) { c.mt = 0.14; const f = _b.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() * 0.8).normalize(), R = 26 / K, sb = this.m.sb; const x = _a.x / K, y = (_a.y - MID) / K, z = _a.z / K; sb.spr(0, x + f.x * R, y + f.y * R, z + f.z * R, -f.x * R / 0.9, -f.y * R / 0.9, -f.z * R / 0.9, 0.9, 7, 2, 0xffa050, 0.5, 0.05); }
      if (c.t >= CANN.chg) { c.fire = 0.001; s.bT = 3.2; s.bt = c.tg.id; s.bdmg = 1; s.big = 3; this._drop(c); this.m.combat.snd.playAt("farboom", _a, this.m.s.camera, 1, 0.6, 1600); }
      return;
    }
    c.fire += dt; const k = clamp(1 - c.fire / 2.6, 0, 1); this.orb.scale.setScalar(7.5 * k + 0.01); this.orb2.scale.setScalar(6.7 * k + 0.01);
    if (!c.done && c.fire > 1.5) { c.done = 1; const p = this.w(c.tg, _b).clone(); FW.sink(B, c.tg.id); this._shake(p, 0.8, 900); this.say("c|막지 못했다. 아군 함선 한 척이 격침됐어. 다음 발은 꼭 막아."); }
    if (c.fire > 3) this._chEnd();
  }
  // 노려지는 아군: 기함과 호위 대상은 빼고 가까운 대형함
  _victim(B, s) { let t = null, bd = 1e9; for (const q of B.S) { if (q.dead || q.side !== 0 || q.me || q.id === B.me.id || q.id === B.esc || q.warp > 0 || !["bat", "car", "cru"].includes(q.k)) continue; const d = Math.hypot(q.x - s.x, q.y - s.y, q.z - s.z) + (q.k === "cru" ? 1500 : 0); if (d < bd) { bd = d; t = q; } } return t; }
  _drop(c) { if (!c.a) return; const C = this.m.combat; if (C.actors.includes(c.a)) C.removeActor(c.a); this.m.s.world.scene.remove(c.node); c.a = null; }
  _chEnd() { const c = this.ch; if (!c) return; this._drop(c); if (c.s) c.s.big = 0; this.ch = null; this.cT = CANN.gap; this.orb.visible = this.orb2.visible = false; }
  // 포구 · 동력로가 부서졌다
  onKill(a) {
    const m = this.m;
    if (a.fwMz && this.ch) { const s = this.ch.s, p = a.pos.clone(); this._chEnd(); m.sb.boom(p.x / K, (p.y - MID) / K, p.z / K, 110); m.sb.debris(p.x / K, (p.y - MID) / K, p.z / K, 26, 14, 200); m.s.fx.destroy(p, 1.6); this._shake(p, 0.7, 500); s.tuk = (s.tuk ?? 1) * 0.6; FW.ram(m.B, s.id, 0.3, !this.held(s)); this.say("c|포구를 부쉈다! 저 배는 이제 못 쏜다. 전 함대, 밀어붙여!"); return true; }
    if (a.fwCore && this.in) { this.in.esc = BOARD.esc; m.combat.removeActor(a); this.in.a = null; m.s.fx.destroy(IN.core, 1.8); this._shake(IN.core, 0.8, 300); this.note(`${BOARD.esc}초 안에 탈출`, 1); return true; }
    return false;
  }

  // ── 돌입 ──
  _gate(dt, B, me) {
    const g = this.gate;
    if (!g) {
      if (this.bN >= BOARD.max || (this.bT -= dt) > 0 || this.go) return; this.bT = 1.5;
      let best = null, bd = 760; for (const s of B.S) { if (s.dead || s.side !== 1 || s.warp > 0 || !["flag", "bat", "car"].includes(s.k) || this.held(s) || (this.ch && this.ch.s === s) || (s.sh > s.shM * 0.06 && B.t < 100)) continue; const d = this.w(s, _a).distanceTo(me.pos); if (d < bd) { bd = d; best = s; } }
      if (!best) return;
      this.loc(best, 1, 0, 0, _a).sub(this.w(best, _b)); const sd = _a.dot(_b.copy(me.pos).sub(this.w(best, _c))) > 0 ? 1 : -1;
      this.gate = { s: best, sd, t: 0 }; this.door.visible = true; this.say("c|저 배 격납고가 열렸다. 안으로 들어가면 동력로를 직접 부술 수 있다.");
    }
    const q = this.gate, s = q.s; q.t += dt;
    if (s.dead || q.t > 75) { this.gate = null; this.door.visible = false; this.bT = 20; return; }
    this.loc(s, q.sd * (HALFW * (s.k === "car" ? 1.35 : 1)), -0.005, 0.03, this.door.position); _e.set(0, s.yaw - q.sd * Math.PI / 2, 0); this.door.quaternion.setFromEuler(_e);   // -Z 가 바깥
    if (this.door.position.distanceTo(me.pos) < 13 && this.m.me.alive) { this.bN++; this._start(() => this._enter(s)); }
  }
  _start(fn) { if (this.go) return; const p = this.m.me; this.go = { t: 0, fn, inv: p.invulnerable }; p.invulnerable = true; }
  _go(dt) { const g = this.go; g.t += dt; if (!g.did) { this.fade = clamp(g.t / 0.35, 0, 1); if (g.t >= 0.4) { g.did = 1; g.fn(); } } else { this.fade = clamp(1 - (g.t - 0.5) / 0.5, 0, 1); if (g.t > 1.4) { this.m.me.invulnerable = g.inv; this.go = null; } } }
  _enter(s) {
    const m = this.m, hp = BOARD.core * (0.8 + 0.3 * m_dk(m)); this.gate = null; this.door.visible = false; if (this.ch) this._chEnd();
    const a = m.combat.addProp(new THREE.Object3D(), { name: "동력로", team: 1, radius: 4.8, hp, maxHp: hp, static: true, targetable: true, armor: 1 }); a.pos.copy(IN.core); a.fwCore = 1; a.ai = { lastHit: null, lastHitT: 0 };
    m.edgeR = 9000; this.core.visible = true; this.in = { s, a, t: 0, esc: 0, bt: 0, mobs: [] };
    for (const q of m.combat.missiles) if (q.target === m.me) q.target = null;   // 밖에서 쫓아오던 미사일은 놓친다
    m.s.player.respawn(IN.start.clone(), IN.yaw);
    for (const p of IN.mobs) { const b = m.combat.spawnBot({ kind: "grunt", team: 1, respawns: false, temp: true, pos: p.clone(), hpScale: 0.6 }); b.fwIn = p.clone(); b.ai.range = 22; this.in.mobs.push(b); }
    this.note("동력로를 부숴라", 1);
  }
  _inside(dt, B, me) {
    const I = this.in, m = this.m; I.t += dt;
    if (I.a) { I.a.pos.copy(IN.core); const k = 0.55 + 0.45 * I.a.hp / I.a.maxHp; this.coreM[0].color.setRGB(1 * k, 0.5 * k * k, 0.2 * k * k); }
    else { this.coreM[0].color.lerp(_col.set(0x2a1208), Math.min(1, dt * 1.5)); }
    if (!(I.esc > 0) || I.out) return;
    I.esc -= dt;
    // 뒤에서 무너져 온다: 남은 시간만큼 터널을 따라 폭발이 쫓아온다
    if ((I.bt -= dt) <= 0) { I.bt = 0.34; const u = clamp(1 - I.esc / BOARD.esc, 0, 1); _a.copy(IN.core).lerp(IN.exit, u * 0.95).add(_b.set((Math.random() - 0.5) * 11, (Math.random() - 0.3) * 8, (Math.random() - 0.5) * 12)); if (_a.distanceTo(me.pos) > 9) { m.s.fx.debrisBurst(_a, 0x6a5a50, 6, 10, 0.7); m.s.fx.flame(_a, 1.6, 0.9, 1.6); m.s.fx.smoke(_a, 1.8, 1.6, 0.1, 1.2); m.combat.snd.playAt("farboom", _a, m.s.camera, 0.5, 1.2, 200); } this._shake(_a, 0.22, 90); }
    if (me.pos.distanceTo(IN.exit) < 11) { I.out = 1; this._start(() => this._leave(true)); }
    else if (I.esc <= 0) { I.out = 1; if (m.me.alive) { m.me.invulnerable = false; m.me.shield = 0; m.combat.damage(m.me, 9999, null, me.pos); } }
  }
  // 밖으로: 그 함선 옆에서 배가 갈라지는 모습을 보며 나온다
  _leave(ok) {
    const I = this.in; if (!I) return; const m = this.m, C = m.combat; this.in = null; m.edgeR = 0; this.bT = BOARD.gap;
    if (I.a && C.actors.includes(I.a)) C.removeActor(I.a); for (const b of I.mobs) if (C.actors.includes(b)) C.removeActor(b);
    if (!I.a) this.boom = { s: I.s, t: ok ? 1.5 : 0.2 };
    if (!ok) return;
    const s = I.s, L = this.len(s); this.w(s, _a); const rx = Math.cos(s.yaw), rz = -Math.sin(s.yaw), pos = new V3(); let sd = 1;
    for (const [q, d] of [[1, 1], [-1, 1], [1, 1.5], [-1, 1.5], [1, 0.75]]) { sd = q; pos.copy(_a).addScaledVector(_b.set(rx, 0, rz), q * (L * 0.45 * d + 45)); pos.y += 14; if (!m.s.world.col.blocked(pos, 12)) break; }
    const fx = -rx * sd, fz = -rz * sd; m.s.player.respawn(pos, Math.atan2(-fx, -fz)); m.s.player.body.vel.set(-fx * 14, 2, -fz * 14);
  }
  onDeath() { if (this.go && !this.go.did) this.go = null, this.m.me.invulnerable = false; if (this.in) this._leave(false); }

  // ── 갈라진 선체 ──
  _wrecks(dt, B, me) {
    if (this.boom && (this.boom.t -= dt) <= 0) { const s = this.boom.s; this.boom = null; if (!s.dead) { this._shake(this.w(s, _a), 0.9, 700); FW.sink(B, s.id); this.note("적 함선 격침"); } }
    const sb = this.m.sb; if ((this.tick -= dt) > 0) { for (const [, W] of this.wk) this._put(W); return; } this.tick = 0.2;
    for (const [id, wr] of sb.wrecks) {
      if (!wr.h) continue; let W = this.wk.get(id); const s = B.S[id], L = FW.CL[s.k].len * K * SZ, r = FW.CL[s.k].len * SZ * 0.2;
      if (!W) { const X = this.m._hullBoxes(s)[0]; W = { wr, n: wr.h.map(() => { const n = new THREE.Object3D(); this.m.s.world.scene.add(n); this.m.s.world.rider(n, [[0, 0, 0, X[3] * 0.85, X[4] * 0.9, L * 0.17]], "mover"); return n; }), hit: new Set([id]), L }; this.wk.set(id, W); }
      this._put(W); if (wr.t < 2.4 || wr.t > 26) continue;
      wr.h.forEach((h) => { for (const q of B.S) { if (q.dead || q.warp > 0 || W.hit.has(q.id) || !FW.isCap(q)) continue; const d = Math.hypot(q.x - h.x, q.y - h.y, q.z - h.z), R = r + FW.CL[q.k].len * SZ * 0.26; if (d > R || Math.abs(q.y - h.y) > R * 0.6) continue; W.hit.add(q.id); const x = (q.x + h.x) / 2, y = (q.y + h.y) / 2, z = (q.z + h.z) / 2; sb.boom(x, y, z, r * 1.3); sb.debris(x, y, z, 18, r * 0.12, r * 0.9); FW.ram(B, q.id, q.id === B.me.id || q.id === B.esc ? 0.04 : 0.24, !this.held(q)); this._shake(_a.set(x * K, MID + y * K, z * K), 0.6, 420); h.vx *= -0.3; h.vz *= -0.3; h.ry += 0.12; } });
    }
    for (const [id, W] of this.wk) if (!sb.wrecks.has(id) || W.wr.t > 30) { for (const n of W.n) { n.visible = false; this.m.s.world.scene.remove(n); } this.wk.delete(id); }
  }
  _put(W) { W.n.forEach((n, i) => { const h = W.wr.h[i]; n.position.set(h.x * K, MID + h.y * K, h.z * K); _e.set(-h.pit, h.yaw, h.rol, "YXZ"); n.quaternion.setFromEuler(_e); n.visible = W.wr.t < 30; }); }
  _shake(p, k, r) { const m = this.m, u = clamp(1 - p.distanceTo(m.s.camera.position) / r, 0, 1) * k, fe = m.s.feel; if (u < 0.02 || !fe) return; if (fe.trauma < u) fe.addTrauma(u - fe.trauma); fe.rumble(Math.min(1, u * 1.3), u * 0.8, 160 + u * 300); m.combat.snd.playAt("farboom", p, m.s.camera, 0.9, 0.85, 1200); }

  // ── 화면 ──
  hud(h) {
    const g = h.g, u = h.u, cam = this.m.s.camera, me = this.m.s.player.body.pos, mark = (p, r, col, txt) => { h.project(p, cam, _p); if (_p.on) h.bracket(p, cam, r, col, txt, 1, 2); else this.m._edgeArrow(h, _p, col, txt); };
    const bar = (txt, k, col) => { const w = 210 * u, x = h.W / 2 - w / 2, y = h.L.subY + 16 * u; h.text(txt, h.W / 2, y - 9 * u, { size: 13, align: "center", base: "middle", color: "#f4efe6" }); g.fillStyle = "rgba(8,12,18,0.6)"; g.fillRect(x - u, y, w + 2 * u, 6 * u); g.fillStyle = col; g.fillRect(x, y + u, w * clamp(k, 0, 1), 4 * u); };
    if (this.m.over) return; if (this.in) {
      const I = this.in;
      if (I.a) { const v = this._next(me); if (v !== IN.core || me.distanceTo(v) > 45) mark(v, v === IN.core ? 5 : 2.5, "#ffb060", v === IN.core ? "동력로" : `${Math.round(me.distanceTo(IN.core))}m`); if (I.a.hp < I.a.maxHp) bar("동력로", I.a.hp / I.a.maxHp, "#ff9a4a"); }
      else { mark(me.z > IN.out[0].z + 1 ? IN.out[0] : IN.exit, 4, "#7fe8ff", "탈출구"); bar(`탈출 ${Math.max(0, Math.ceil(I.esc))}초`, I.esc / BOARD.esc, "#7fe8ff"); }
    } else {
      if (this.ch && this.ch.a) { const c = this.ch; mark(c.a.pos, 7, "#ff9a4a", `포구 ${Math.round(c.a.pos.distanceTo(me))}m`); bar(`적 주포 발사 ${Math.max(0, Math.ceil(CANN.chg - c.t))}초 전`, c.t / CANN.chg, "#ff8a4a"); }
      if (this.gate) mark(this.door.position, 9, "#7fe8ff", `격납고 ${Math.round(this.door.position.distanceTo(me))}m`);
    }
    if (this.fade > 0) { g.fillStyle = `rgba(3,4,8,${this.fade})`; g.fillRect(0, 0, h.W, h.H); }
  }
  // 내부 길잡이: 지금 보이는 가장 먼 길목
  _next(me) {
    const G = IN.guide, z = me.z - IN.start.z, x = me.x - IN.start.x; if (z > -98 && x > -9) return G[1]; if (z > -118 && x > -78) return G[2]; if (z > -178) return z > -112 ? G[3] : IN.core; return IN.core;
  }
  dispose() {
    const sc = this.m.s.world.scene; for (const o of this.own) { sc.remove(o); o.geometry.dispose(); o.material.dispose(); }
    for (const G of [this.door, this.core]) { sc.remove(G); G.traverse((o) => o.geometry && o.geometry.dispose()); } for (const x of [...this.doorM, ...this.coreM]) x.dispose();
    for (const [, W] of this.wk) for (const n of W.n) sc.remove(n);
  }
}
const _col = new THREE.Color(), m_dk = (m) => m.dk || 1;
