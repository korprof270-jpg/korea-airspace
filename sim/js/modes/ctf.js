// 깃발뺏기 (Capture the Flag) — 3대3 두 팀 · 전용 대칭 맵(maps/ctf_*.js) · 첫 3번 귀환(4분) · 같으면 연장 한 번
//  규칙은 한 줄: 적 깃발을 가져와 우리 기지에 닿으면 1점 (우리 깃발이 기지에 있어야 점수)
//  · 팀마다 깃발 하나가 기지 받침에 서 있다. 적 깃발에 닿으면 들고, 우리 기지(발광 판)에 닿으면 득점
//  · 운반자는 조금 느려지고 팀 색 띠를 끌며 모두에게 위치가 드러난다. 격추되면 그 자리에 떨어지고 12초 뒤 제자리로
//    떨어진 우리 깃발은 닿기만 하면 즉시 제자리로(되찾기). 적 깃발은 닿으면 집어 든다
//  · 운반자는 [교체]키로 가까운 아군에게 깃발을 던져 넘길 수 있다
//  · 역할(출격 전 선택): 스카우트(빠름 · 대시) / 건십(화력 · EMP) / 가드(튼튼 · 포탑 설치). [아이템]키 = 특수기(쿨다운). 아이템을 들고 있으면 아이템이 먼저
//  · 격추되면 3초 뒤 재출격: 지금 싸움이 있는 쪽에 가까운 출격 자리(기지 · 좌우 전진 패드)
//  AI: 팀원마다 한 가지 임무 — 러너(적 깃발 훔치기) · 호위(운반자·러너 곁에서 싸움) · 수비(우리 깃발 둘레 지키기·되찾기). 우리 깃발이 뺏기면 모두가 운반자를 쫓는다
//   러너는 판마다 다른 길(가운데·좌·우)을 고르고, 어려움에서는 운반자의 앞길을 예측해 막으며 특수기를 적극 쓴다
import * as THREE from "../../vendor/three.module.min.js";
import { CombatMode } from "./combatmode.js";
import { registerMode } from "../session.js";
import { TEAM_COLOR, TEAM_CSS } from "../combat.js";
import { submitRecord, records, save, fmtTime, clamp } from "../config.js";
import { drawCombatHud } from "../combathud.js";
import { buildFlag } from "../flagmodel.js";
import { SkyNav } from "./ctfnav.js";
import { arenaOf } from "./ctfsites.js";
import { PulseRings, Ribbon } from "./ctfvis.js";
import * as GP from "../garage.js";

export const CTF_TEAMS = ["청팀", "홍팀"];
const NAV_N = 24;
export const CTF = {
  per: 3, winCaps: 3, time: 240, overtime: 45,
  pickR: 4.6, baseR: 12, flagReturn: 12, throwSpd: 44, throwMax: 2.2,
  respawnMe: 3, respawnBot: 4.5,
};
// 역할 (loadout). hp·speed·dmg: 배율, cd: 특수기 재사용(초), carry: 운반 중 속도 배율
export const ROLES = {
  scout: { name: "스카우트", hp: 0.85, speed: 1.12, dmg: 0, carry: 0.96, cd: 8, job: "runner", sp: "대시", css: "#7fe6ff", icon: "≫" },
  gunner: { name: "건십", hp: 1.0, speed: 1.0, dmg: 0.3, carry: 0.88, cd: 13, job: "escort", sp: "EMP", css: "#b8c8ff", icon: "✺" },
  guard: { name: "가드", hp: 1.5, speed: 0.95, dmg: 0, carry: 0.84, cd: 18, job: "defender", sp: "포탑", css: "#ffd24a", icon: "▲" },
};
export const ROLE_IDS = ["scout", "gunner", "guard"];
export const DIFFS = {
  easy: { name: "쉬움", rank: 2, skill: 0.78, lead: 0, pass: false, special: false, hesitate: 2.6, lanes: 1 },
  normal: { name: "보통", rank: 4, skill: 1.0, lead: 0.8, pass: true, special: true, hesitate: 1.2, lanes: 3 },
  hard: { name: "어려움", rank: 6, skill: 1.14, lead: 1.8, pass: true, special: true, hesitate: 0.4, lanes: 3 },
};
const CALL = ["매", "독수리", "송골매", "참매", "올빼미", "까치", "제비", "두루미", "갈매기"];

const UP = new THREE.Vector3(0, 1, 0), DOWN = new THREE.Vector3(0, -1, 0);
const _v = new THREE.Vector3(), _u = new THREE.Vector3(), _w = new THREE.Vector3(), _q = new THREE.Vector3();
const mmss = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
const mkPath = () => { const a = []; for (let i = 0; i < NAV_N; i++) a.push(new THREE.Vector3()); a.n = 0; return a; };
const V3 = (a) => new THREE.Vector3(a[0], a[1], a[2]);

export class CtfMode extends CombatMode {
  constructor(session, cfg) {
    super(session, cfg);
    this.diffId = DIFFS[cfg.difficulty] ? cfg.difficulty : "normal";
    this.D = DIFFS[this.diffId];
    cfg.level = this.D.rank;
    this.role = ROLES[cfg.role] ? cfg.role : "scout";
    this.duration = CTF.time;
    this.title = "깃발뺏기";
    this.recKey = `ctf:${session.map.id}`;
    this.teams = CTF_TEAMS.map((name, id) => ({ id, name, css: TEAM_CSS[id], color: TEAM_COLOR[id], caps: 0, grabs: 0, returns: 0, kills: 0, deaths: 0, bots: [] }));
    this.endT = -1; this.ot = false; this.winTeam = -1;
    this._planLeft = 2;
    this.stats = { captures: [0, 0], returns: [0, 0], steals: [0, 0], drops: 0, passes: 0, specials: 0, kills: 0, teleports: 0, replans: 0, firstContact: -1, firstSteal: -1, events: [] };
    this.spCd = 0;           // 내 특수기 남은 시간
    this.turrets = [];
  }

  start() {
    const s = this.s, w = s.world, A = arenaOf(s.map.id);
    this.A = A;
    const c = this.initCombat({
      onKill: (a, k) => this._onKill(a, k),
      onDamage: (a, amt, k) => this._onDamage(a, amt, k),
      spawnPoint: (a) => this._spawn(a),
      botGoal: (a) => this._botGoal(a),
    });
    c.multi = true;
    this.nav = new SkyNav(w);
    // 기지·깃발
    this.bases = A.bases.map((b, t) => {
      const stand = V3(b.flag), pick = stand.clone().setY(stand.y + 3.2), air = stand.clone().setY(stand.y + 6);
      return { t, stand, pick, air, appr: V3(b.appr || [stand.x, stand.y + 10, stand.z * 0.7]), r: b.r || CTF.baseR, spawns: b.spawns.map(V3), fwd: b.fwd.map(V3), nest: b.nest.map(V3), rings: null };
    });
    this.flags = [0, 1].map((t) => this._mkFlag(t));
    for (const B of this.bases) B.rings = new PulseRings(w.scene, B.stand, TEAM_COLOR[B.t], B.r);
    // 내 역할·출발
    this._applyRole(this.me, this.role, true);
    const sp = this._spawn(this.me);
    this.placePlayer(sp.pos, sp.yaw);
    // 팀원 (나 + 둘 · 상대 셋). 아군 둘은 내 역할이 아닌 두 역할
    const mineIds = ROLE_IDS.filter((r) => r !== this.role);
    this.teams[0].bots.push(this.me);
    for (let t = 0; t < 2; t++) {
      const ids = t === 0 ? mineIds : ROLE_IDS;
      ids.forEach((rid, i) => {
        const R = ROLES[rid], b = c.spawnBot({ kind: "ace", team: t, respawns: true, rank: t ? this.D.rank : undefined, name: `${CTF_TEAMS[t][0]} ${R.name} ${CALL[(i + t * 4) % CALL.length]}` });
        this._applyRole(b, rid, false);
        if (t === 1) b.ai.skill *= this.D.skill;
        b.ctf = { job: R.job, loadout: rid, path: mkPath(), i: 0, key: "", replanT: 0, chkT: 3, chkD: 1e9, stuckN: 0, goal: new THREE.Vector3(), lane: -1, stationA: Math.random() * 6.28, stationT: 0, cd: 4 + Math.random() * 6, wait: 0, passCd: 0 };
        this.teams[t].bots.push(b);
        const p = this._spawn(b).pos; b.pos.copy(p); b.model.position.copy(p);
        b.ctf.wait = this.D.hesitate * Math.random();
      });
    }
    // 대칭 아이템
    for (const [x, y, z, type] of A.pick || []) for (const q of [1, -1]) c.addPickup(new THREE.Vector3(x * q, y, z * q), type);
    // 역할 특수기 연결 (combat.js 의 role 훅)
    const R0 = ROLES[this.role];
    c.role = {
      css: R0.css, key: () => `${this.spCd <= 0 ? 1 : 0}${this._carrying(this.me) ? 1 : 0}`,
      label: () => `${R0.icon} ${R0.sp}`, ready: () => this.spCd <= 0 && this.me.alive,
      use: () => this._playerSpecial(), alt: () => this._pass(this.me), altLabel: () => (this._carrying(this.me) ? "⇢ 넘기기" : ""),
    };
    this.tr = [new Ribbon(w.scene, TEAM_COLOR[0]), new Ribbon(w.scene, TEAM_COLOR[1])];
    // 기지 포탑: 가드 둥지마다 하나 (부서지면 30초 뒤 다시 선다). 깃발을 쉽게 들고 뛰지 못하게 하는 기본 수비
    this.sentries = [];
    for (const B of this.bases) for (const p of B.nest) this.sentries.push({ B, p, t: null, rt: 2 });
  }
  _sentryTick(dt) {
    const c = this.combat;
    for (const q of this.sentries) {
      if (q.t && q.t.alive) continue;
      if (q.t) { c.removeActor(q.t); q.t = null; q.rt = 30; }
      if ((q.rt -= dt) > 0) continue;
      q.t = c.spawnTurret(q.p.x, q.p.z, q.B.t, { y: q.p.y, free: false, name: "기지 포탑", hp: 150, range: 80 });
      this.s.fx.ring(q.t.pos, TEAM_COLOR[q.B.t], 7, 0.5);
    }
  }

  _mkFlag(t) {
    const w = this.s.world, B = this.bases[t], col = TEAM_COLOR[t];
    const F = { team: t, state: "home", carrier: null, thrower: null, noPick: 0, dropT: 0, air: null, airT: 0, pos: B.pick.clone(), model: buildFlag({ color: col, base: true, beam: true }), mini: buildFlag({ color: col, base: false, beam: true, scale: 0.42 }), ret: null };
    F.model.group.position.copy(B.stand);
    const g = new THREE.RingGeometry(0.9, 1, 48), m = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
    F.ret = new THREE.Mesh(g, m); F.ret.rotation.x = -Math.PI / 2; F.ret.visible = false; F.ret.renderOrder = 4;
    w.scene.add(F.model.group, F.mini.group, F.ret); F.mini.group.visible = false;
    return F;
  }

  // ── 역할 ──
  _applyRole(a, rid, mine) {
    const R = ROLES[rid];
    a.ctfRole = rid;
    if (a.isPlayer) {
      const c = this.combat;
      c.L = Object.assign({}, c.L, { laserDmg: (c.L.laserDmg || 0) + R.dmg });
      a.maxHp *= R.hp; a.hp = a.maxHp;
    } else {
      a.K = Object.assign({}, a.K, { speed: a.K.speed * R.speed, dmg: a.K.dmg * (1 + R.dmg), range: a.K.range * (rid === "gunner" ? 1.1 : 1) });
      a.maxHp *= R.hp; a.hp = a.maxHp;
      if (rid === "guard") { a.model.scale.multiplyScalar(1.15); this.combat.fitBody(a); } else if (rid === "scout") a.model.scale.multiplyScalar(0.92);
    }
    void mine;
  }
  _carrying(a) { return !!a && this.flags[1 - a.team].carrier === a; }

  // ── 출격 자리: 지금 싸움이 있는 쪽에 가까운 곳 ──
  _spawn(a) {
    const t = a.team === 1 ? 1 : 0, B = this.bases[t], F = this.flags;
    let act = null;
    if (F[t].state !== "home") act = F[t].pos;                                   // 우리 깃발이 나갔다: 그쪽 수비
    else if (F[1 - t].carrier && F[1 - t].carrier.team === t) act = F[1 - t].carrier.pos;   // 우리 운반자: 앞에서 합류
    else if (F[1 - t].state !== "home") act = F[1 - t].pos;
    let pos;
    if (act) {
      let best = null, bd = 1e9;
      for (const p of [B.spawns[1], ...B.fwd]) { const d = Math.hypot(p.x - act.x, p.z - act.z) + (p === B.spawns[1] ? -25 : 0); if (d < bd) { bd = d; best = p; } }
      pos = best.clone();
    } else pos = B.spawns[a.isPlayer ? 1 : (Math.random() * 3) | 0].clone();
    if (!a.isPlayer) { pos.x += (Math.random() - 0.5) * 6; pos.z += (Math.random() - 0.5) * 6; }
    for (let i = 0; i < 8 && this.s.world.col.blocked(pos, 1.8); i++) pos.y += 2.5;
    if (a.ctf) { a.ctf.key = ""; a.ctf.stuckN = 0; a.ctf.chkD = 1e9; a.ctf.lane = -1; a.ctf.wait = this.D.hesitate * Math.random(); }
    if (a.ctfK0) { a.K = a.ctfK0; a.ctfK0 = null; }
    return { pos, yaw: Math.atan2(B.stand.x, B.stand.z) };
  }

  _ev(s) { const E = this.stats.events; if (E.length < 300) E.push(`${this.time.toFixed(1)}s ${s}`); }

  // ── 깃발 ──
  _setCarried(F, a) {
    F.state = "carried"; F.carrier = a; F.air = null; F.dropT = 0;
    if (a.kind === "bot") { a.ctfK0 = a.ctfK0 || a.K; const R = ROLES[a.ctfRole]; a.K = Object.assign({}, a.K, { speed: a.K.speed * R.carry, accel: a.K.accel * 0.92 }); a.ctf.key = ""; }
  }
  _steal(F, a) {
    this._setCarried(F, a);
    this.teams[a.team].grabs++; this.stats.steals[a.team]++;
    if (this.stats.firstSteal < 0) this.stats.firstSteal = this.time;
    this._ev(`steal ${a.name}`);
    if (a.isPlayer) { this.s.game.sound.play("pickup"); GP.ev("capture"); } else this.s.game.sound.play(a.team === 0 ? "lock" : "warn", 0.8);
    this.s.fx.ring(a.pos, TEAM_COLOR[F.team], 8, 0.5);
    this._reset();
  }
  _returnHome(F, a) {
    F.state = "home"; F.carrier = null; F.air = null; F.dropT = 0; F.ret.visible = false;
    this.stats.returns[F.team]++; if (a) this.teams[a.team].returns++;
    this._ev(`return ${F.team}${a ? " by " + a.name : ""}`);
    this.s.fx.ring(this.bases[F.team].pick, TEAM_COLOR[F.team], 14, 0.6);
    if (a && a.isPlayer) this.s.game.sound.play("lock");
    this._reset();
  }
  _drop(F, pos) {
    const a = F.carrier;
    if (a && a.ctfK0) { a.K = a.ctfK0; a.ctfK0 = null; }
    F.state = "dropped"; F.carrier = null; F.air = null; F.dropT = CTF.flagReturn;
    F.pos.copy(pos); this._freePos(F.pos);
    this.stats.drops++; this._ev(`drop ${F.team}`);
    this._reset();
  }
  _freePos(p) { const w = this.s.world; p.y = Math.max(p.y, w.h(p.x, p.z) + 1.6); for (let i = 0; i < 10 && w.col.blocked(p, 1.2); i++) p.y += 1.6; }
  _reset() { for (const t of this.teams) for (const b of t.bots) if (b.ctf) b.ctf.key = ""; }

  _capture(a) {
    const t = this.teams[a.team], F = this.flags[1 - a.team];
    t.caps++; this.stats.captures[a.team]++;
    if (a.ctfK0) { a.K = a.ctfK0; a.ctfK0 = null; }
    this._ev(`capture ${a.name} → ${this.teams[0].caps}:${this.teams[1].caps}`);
    if (a.team === 0 && t.caps === 1) submitRecord(`ctf:fast:${this.s.map.id}`, Math.round(this.time * 10) / 10, true);
    this._returnHomeSilent(F);
    const B = this.bases[a.team];
    this.s.fx.ring(B.pick, TEAM_COLOR[a.team], 26, 0.9); this.s.fx.ring(B.pick, 0xffffff, 16, 0.7); this.s.fx.burst(B.pick, TEAM_COLOR[a.team], 40, 18, 0.9, 0.5, 0);
    this.s.game.sound.play(a.team === 0 ? "lap" : "warn");
    if (this.ot || t.caps >= CTF.winCaps) this._end(a.team);
  }
  _returnHomeSilent(F) { F.state = "home"; F.carrier = null; F.air = null; F.dropT = 0; F.ret.visible = false; this._reset(); }

  _pass(a) {
    if (!this._carrying(a) || !a.alive || this.state !== "run") return false;
    const F = this.flags[1 - a.team], T = this.teams[a.team];
    let best = null, bd = 90;
    const hb = this.bases[a.team].stand, mine = Math.hypot(a.pos.x - hb.x, a.pos.z - hb.z);
    for (const o of T.bots) {
      if (o === a || !o.alive) continue;
      const d = o.pos.distanceTo(a.pos);
      if (!a.isPlayer && Math.hypot(o.pos.x - hb.x, o.pos.z - hb.z) > mine - 20) continue;   // AI 는 기지에 더 가까운 아군에게만 넘긴다
      if (d < bd && this.s.world.col.visible(a.pos, o.pos, 2)) { bd = d; best = o; }
    }
    if (!best) return false;
    if (a.ctfK0) { a.K = a.ctfK0; a.ctfK0 = null; }
    F.state = "air"; F.carrier = null; F.air = best; F.airT = CTF.throwMax; F.thrower = a; F.noPick = 0.7; F.pos.copy(a.pos);
    this.stats.passes++; this._ev(`pass ${a.name}→${best.name}`);
    this.s.game.sound.play("whoosh", 0.8);
    this._reset();
    return true;
  }

  _flagTick(dt) {
    const c = this.combat, w = this.s.world;
    for (const F of this.flags) {
      const B = this.bases[F.team];
      if (F.noPick > 0) F.noPick -= dt;
      if (F.state === "home") F.pos.copy(B.pick);
      else if (F.state === "carried") {
        const a = F.carrier;
        if (!a.alive) { this._drop(F, a.pos); }
        else F.pos.set(a.pos.x, a.pos.y + a.radius * 0.5 + 0.2, a.pos.z);
      } else if (F.state === "air") {
        const to = F.air;
        if (!to || !to.alive || (F.airT -= dt) <= 0) this._drop(F, F.pos);
        else { _v.copy(to.pos).sub(F.pos); const d = _v.length(); if (d < CTF.pickR + to.radius) { if (to.team === F.thrower.team) { _v.copy(to.pos); F.thrower = null; this._setCarried(this.flags[F.team], to); this._ev(`catch ${to.name}`); } } else F.pos.addScaledVector(_v, Math.min(d, CTF.throwSpd * dt) / d); }
      } else if (F.state === "dropped") {
        if ((F.dropT -= dt) <= 0) this._returnHome(F, null);
      }
      // 줍기 · 되찾기
      if ((F.state === "home" || F.state === "dropped" || F.state === "air") && F.noPick <= 0) {
        for (const a of c.actors) {
          if (!a.alive || (a.kind !== "player" && a.kind !== "bot") || a.team > 1 || a.stunT > 0) continue;
          const r = CTF.pickR + a.radius;
          if (a.pos.distanceToSquared(F.pos) > r * r) continue;
          if (a.team !== F.team) { if (!this._carrying(a)) { this._steal(F, a); break; } }
          else if (F.state === "dropped") { this._returnHome(F, a); break; }
          else if (F.state === "air") { this._returnHome(F, a); break; }
        }
      }
      // 득점: 운반자가 우리 기지에 닿았고 우리 깃발이 기지에 있다
      if (F.state === "carried") {
        const a = F.carrier, MB = this.bases[a.team];
        if (Math.hypot(a.pos.x - MB.stand.x, a.pos.z - MB.stand.z) < MB.r + a.radius && a.pos.y - MB.stand.y > -4 && a.pos.y - MB.stand.y < 32 && this.flags[a.team].state === "home") this._capture(a);
      }
      // 모형
      const cam = this.s.camera, near = cam.position.distanceToSquared(B.stand) < 230 * 230;
      F.model.group.visible = F.state === "home";
      if (F.state === "home" && near) F.model.tick(dt, this.time, 0);
      const m = F.mini.group, up = F.state !== "home";
      m.visible = up && !(F.state === "carried" && F.carrier.isPlayer && this.s.player.camMode === "fpv");
      if (up) {
        m.position.copy(F.pos); m.scale.setScalar(F.state === "carried" ? 1 : 1.7);
        const a = F.carrier; if (a) { const sp = Math.hypot(a.vel.x, a.vel.z); if (sp > 1) m.rotation.y = Math.atan2(a.vel.z, -a.vel.x); }
        if (m.visible) F.mini.tick(dt, this.time, F.carrier ? clamp(Math.hypot(F.carrier.vel.x, F.carrier.vel.z) / 25, 0, 1) : 0.2);
      }
      // 되찾기 고리: 떨어진 깃발 둘레에서 12초 동안 줄어든다
      if (F.state === "dropped") { const k = F.dropT / CTF.flagReturn, s2 = 2.2 + 6 * k; F.ret.visible = true; F.ret.position.set(F.pos.x, F.pos.y - 0.6, F.pos.z); F.ret.scale.set(s2, s2, 1); } else F.ret.visible = false;
    }
    // 띠: 운반자 뒤
    for (let t = 0; t < 2; t++) { const F = this.flags[1 - t], R = this.tr[t]; R.update(dt, F.pos, F.state === "carried" && F.carrier.team === t && !(F.carrier.isPlayer && this.s.player.camMode === "fpv" && false)); }
    // 기지 판
    const cam = this.s.camera;
    for (const B of this.bases) B.rings.update(this.time, cam.position.distanceToSquared(B.stand) < 420 * 420);
  }

  // ── 사건 ──
  _onDamage(a, amt, k) {
    if (k && a && k.team !== a.team && this.stats.firstContact < 0 && (a.kind === "player" || a.kind === "bot")) this.stats.firstContact = this.time;
  }
  _onKill(a, k) {
    if (a.kind !== "player" && a.kind !== "bot") return;
    if (a.team < 2) { this.teams[a.team].deaths++; a.respawnT = a.isPlayer ? CTF.respawnMe : CTF.respawnBot; }
    if (k && k !== a && k.team !== a.team && k.team < 2) { this.teams[k.team].kills++; this.stats.kills++; k.score += 100; }
    for (const F of this.flags) if (F.carrier === a) this._drop(F, a.pos);
    for (const F of this.flags) if (F.air === a) this._drop(F, F.pos);
    if (a.ctfK0) { a.K = a.ctfK0; a.ctfK0 = null; }
  }

  // ── 특수기 ──
  _forward(a, out) {
    if (a.isPlayer) return out.copy(this.s.player.aimDir).normalize();
    if (a.vel.lengthSq() > 4) return out.copy(a.vel).normalize();
    return out.set(0, 0, a.team ? -1 : 1);
  }
  _special(a) {
    const rid = a.ctfRole, c = this.combat, fx = this.s.fx, R = ROLES[rid];
    this.stats.specials++;
    if (rid === "scout") {
      this._forward(a, _q);
      a.vel.addScaledVector(_q, 30); a.boostT = Math.max(a.boostT, 1.6);
      fx.ring(a.pos, 0x7fe6ff, 5, 0.4); fx.burst(a.pos, 0x7fe6ff, 18, 12, 0.5, 0.3, 0);
      this.s.game.sound.playAt("whoosh", a.pos, this.s.camera, 0.9);
    } else if (rid === "gunner") {
      fx.flash(a.pos, 0x9fc0ff, 24, 0.4); fx.ring(a.pos, 0xb8d0ff, 40, 0.5); fx.burst(a.pos, 0xb8c8ff, 40, 30, 0.45, 0.35, 0);
      for (const o of c.actors) if (c.hostile(a, o) && (o.kind === "bot" || o.kind === "player") && o.pos.distanceTo(a.pos) < 38) {
        o.stunT = 2.2;
        if (o.isPlayer) this.s.feel.emit("stun"); else fx.spark(o.pos, 0xb8c8ff, 8);
      }
      this.s.game.sound.playAt("emp", a.pos, this.s.camera, 0.9);
    } else {
      this._turret(a);
      this.s.game.sound.playAt("item", a.pos, this.s.camera, 0.9);
    }
    this._ev(`special ${rid} ${a.name}`);
    return R.cd;
  }
  _playerSpecial() {
    const me = this.me;
    if (!me.alive || this.spCd > 0 || this.state !== "run" || me.stunT > 0) return;
    this.spCd = this._special(me);
  }
  // 포탑: 발밑 바닥에 설치 (몸 아래로 쏜 광선이 처음 막히는 곳). 한 기체당 하나, 25초
  _turret(a) {
    const w = this.s.world, c = this.combat;
    for (let i = this.turrets.length - 1; i >= 0; i--) if (this.turrets[i].owner === a) { c.removeActor(this.turrets[i].t); this.turrets.splice(i, 1); }
    const d = w.col.raycast(a.pos, DOWN, 60, 0.5, 0.4), y = d > 0 ? a.pos.y - d + 0.5 : w.h(a.pos.x, a.pos.z);
    const t = c.spawnTurret(a.pos.x, a.pos.z, a.team, { y, free: false, name: "방어 포탑", hp: 130, range: 75 });
    this.turrets.push({ owner: a, t, life: 25 });
    this.s.fx.ring(t.pos, TEAM_COLOR[a.team], 6, 0.5);
  }

  // ── AI ──
  _alive(a) { return a && a.alive; }
  _botGoal(a) {
    const C = a.ctf;
    if (!C || this.state !== "run") return null;
    const T = a.team, mine = this.flags[T], theirs = this.flags[1 - T], B = this.bases[T], EB = this.bases[1 - T], ai = a.ai, D = this.D;
    ai.leash = null;
    const tg = ai.target, td = tg ? tg.pos.distanceTo(a.pos) : 1e9;
    // 출격 직후 머뭇거림 (판마다 타이밍이 달라진다)
    if (C.wait > 0) { C.wait -= 0.3; return null; }
    this._aiSpecial(a, tg, td);
    // ① 내가 운반 중: 우리 기지로 (우리 깃발이 없으면 기지 위에서 버틴다)
    if (theirs.carrier === a) {
      if (D.pass && C.passCd <= 0 && (a.hp < a.maxHp * 0.4 || a.stunT > 0) && tg && td < 50) { C.passCd = 8; if (this._pass(a)) return null; }
      C.passCd -= 0.3;
      if (mine.state !== "home") return this._goBase(a, "homeW", B, true);
      return this._goBase(a, "home", B, false);
    }
    // ② 우리 깃발이 떨어졌다: 가장 가까운 아군이 되찾으러
    if (mine.state === "dropped" || mine.state === "air") {
      const me = this._closestAlly(a, mine.pos);
      if (me === a) return this._goPoint(a, "ret", mine.pos);
    }
    // ③ 우리 깃발이 뺏겼다: 운반자를 쫓는다 (러너는 적 깃발이 가깝고 홈이면 맞훔치기)
    if (mine.state === "carried") {
      const car = mine.carrier, dE = a.pos.distanceTo(theirs.pos);
      if (C.job === "runner" && theirs.state !== "carried" && dE < 70 && dE < a.pos.distanceTo(car.pos)) return this._goFlag(a, "steal", EB, theirs.pos);
      if (tg === car || (this.combat._vis(a.pos, car, 2) && a.pos.distanceTo(car.pos) < (D.lead > 1 ? 150 : 110))) { ai.target = car; ai.los = true; return null; }
      _v.copy(car.pos).addScaledVector(car.vel, D.lead);
      return this._goPoint(a, "chase", _v, true);
    }
    // ④ 임무
    if (C.job === "defender") return this._defend(a, B, tg, td);
    if (C.job === "escort") return this._escort(a, T, theirs, EB, tg, td);
    return this._run(a, T, theirs, EB, tg, td);
  }
  _closestAlly(a, p) {
    let best = null, bd = 1e9;
    for (const o of this.teams[a.team].bots) if (o.alive && (o.kind === "bot" || o.isPlayer && false)) { const d = o.pos.distanceTo(p); if (d < bd) { bd = d; best = o; } }
    return best;
  }
  _defend(a, B, tg, td) {
    const C = a.ctf, ai = a.ai, c = this.combat;
    // 기지 둘레 위협: 가장 가까운 침입자
    let th = null, bd = 62;
    for (const o of this.teams[1 - a.team].bots) { if (!o.alive) continue; const d = o.pos.distanceTo(B.stand); if (d < bd) { bd = d; th = o; } }
    if (th) {
      if (C.loadout === "guard" && bd < 48 && C.cd <= 0 && !this.turrets.some((x) => x.owner === a)) this._useSp(a);
      ai.target = th; ai.los = c._vis(a.pos, th, 2); ai.leash = B.air; ai.leashR = 34;
      return null;
    }
    if ((C.stationT -= 0.3) <= 0) { C.stationT = 8 + Math.random() * 6; C.stationA = Math.random() * 6.28; }
    const r = 14 + (C.stationA % 1) * 8;
    _v.set(B.stand.x + Math.cos(C.stationA) * r, B.stand.y + 7 + (C.stationA % 2) * 3, B.stand.z + Math.sin(C.stationA) * r);
    if (tg && td < 40) { ai.leash = B.air; ai.leashR = 34; return null; }
    return C.goal.copy(_v);
  }
  _escort(a, T, theirs, EB, tg, td) {
    const C = a.ctf, ai = a.ai, W = this.teams[T].bots;
    const car = theirs.carrier && theirs.carrier.team === T ? theirs.carrier : null;
    let lead = car;
    if (!lead) { lead = W.find((o) => o !== a && o.alive && o.ctf && o.ctf.job === "runner") || (T === 0 && this.me.alive && this.me.ctfRole === "scout" ? this.me : null); }
    if (!lead) lead = this.me.alive && T === 0 ? this.me : null;
    if (!car && lead && a.pos.distanceTo(lead.pos) > 120) lead = null;   // 리더가 너무 멀면 혼자 앞으로 나간다
    if (car || lead) {
      const L = car || lead;
      if (tg && (td < 36 || tg.pos.distanceTo(L.pos) < 40)) return null;
      if (a.pos.distanceTo(L.pos) > 26) return this._goPoint(a, "esc", this._beside(L, C), true);
      return tg && td < 55 ? null : C.goal.copy(this._beside(L, C));
    }
    // 러너가 없다: 앞으로 나가 적 깃발을 노린다
    return this._run(a, T, theirs, EB, tg, td);
  }
  _beside(L, C) { _w.set(L.vel.x, 0, L.vel.z); if (_w.lengthSq() < 1) _w.set(0, 0, 1); _w.normalize(); return _u.set(L.pos.x - _w.x * 10 + _w.z * 9, L.pos.y + 3, L.pos.z - _w.z * 10 - _w.x * 9); }
  _run(a, T, theirs, EB, tg, td) {
    const C = a.ctf, ai = a.ai, A = this.A, D = this.D;
    // 팀원이 이미 들고 있으면 곁에서 호위
    if (theirs.state === "carried" && theirs.carrier.team === T && theirs.carrier !== a) { const L = theirs.carrier; if (tg && td < 36) return null; return this._goPoint(a, "esc", this._beside(L, C), true); }
    // 길 고르기 (출격마다 한 번)
    if (C.lane < 0) { const r = Math.random(); C.lane = D.lanes === 1 ? 0 : r < 0.4 ? 0 : r < 0.7 ? 1 : 2; }
    const dFlag = a.pos.distanceTo(theirs.pos);
    if (tg && td < (dFlag < 60 ? 12 : 17) && dFlag > 22) return null;   // 바로 붙은 적만 상대하고 깃발로
    // 가는 길: 아직 적 진영 앞이 멀면 길 지점을 먼저 거친다
    const lane = A.lane[C.lane], ln = V3(lane);
    const dEBase = Math.hypot(a.pos.x - EB.stand.x, a.pos.z - EB.stand.z), dLane = Math.hypot(a.pos.x - ln.x, a.pos.z - ln.z);
    const myHalf = T === 0 ? a.pos.z < 0 : a.pos.z > 0;
    if (myHalf && dLane > 14 && dEBase > 60 && Math.abs(a.pos.z) > 8) return this._goPoint(a, "lane" + C.lane, ln, false);
    return this._goFlag(a, "steal", EB, theirs.pos);
  }

  _aiSpecial(a, tg, td) {
    const C = a.ctf, D = this.D;
    if ((C.cd -= 0.3) > 0 || !D.special || a.stunT > 0) return;
    const L = C.loadout, carrying = this._carrying(a);
    if (L === "scout") { if ((carrying && tg && td < 60) || (!carrying && tg && td > 45 && Math.random() < 0.12)) this._useSp(a); }
    else if (L === "gunner") { let n = 0; for (const o of this.teams[1 - a.team].bots) if (o.alive && o.pos.distanceTo(a.pos) < 34) n++; if (n >= 2 || (n >= 1 && a.hp < a.maxHp * 0.4)) this._useSp(a); }
    // 가드는 _defend 에서
  }
  _useSp(a) { if (a.ctf.cd > 0) return; a.ctf.cd = this._special(a) + Math.random() * 3; }

  // 경로 따라 가기 ─────────────
  _goBase(a, key, B, hold) { return this._goVia(a, key, B.appr, hold ? B.air : B.pick, B.stand); }
  _goFlag(a, key, B, p) { return this._goVia(a, key, B.appr, p, B.stand); }
  // 길목(appr) → 목표. 목표 근처(수평 45 m)에서 시야가 트였으면 곧장
  _goVia(a, key, appr, p, stand) {
    const near = Math.hypot(a.pos.x - stand.x, a.pos.z - stand.z) < 46;
    if (near && this.s.world.col.visible(a.pos, p, 2.5)) return this._go(a, key + ":d", p, true);
    if (near) { return this._go(a, key + ":a", appr, true); }
    return this._go(a, key + ":n", appr, false);
  }
  _goPoint(a, key, p, moving = false) { return this._go(a, key, p, moving); }
  _go(a, key, tgt, direct) {
    const C = a.ctf, P = C.path, now = this.time;
    if (direct && a.pos.distanceToSquared(tgt) < 80 * 80 && this.s.world.col.visible(a.pos, tgt, 2.5)) { C.key = key + "~"; P.n = 0; return C.goal.copy(tgt); }
    if (C.key !== key || now > C.replanT || P.n === 0) {
      if (this._planLeft <= 0) { if (C.key === key && C.i < P.n) return P[C.i]; return C.goal.copy(tgt); }
      this._planLeft--;
      C.key = key; C.replanT = now + 3.5 + Math.random(); C.i = 0; C.chkD = 1e9; C.chkT = 3; this.stats.replans++;
      this.nav.find(a.pos, tgt, P);
    }
    return C.i < P.n ? P[C.i] : C.goal.copy(tgt);
  }
  _navTick(dt) {
    for (const t of this.teams) for (const a of t.bots) {
      const C = a.ctf;
      if (!C || !a.alive) continue;
      const P = C.path, g = a.ai.goal;
      if (P.n && C.i < P.n && g === P[C.i]) {
        const last = C.i === P.n - 1, R = last ? 2.5 : 7;
        if (a.pos.distanceToSquared(g) < R * R && !last) { C.i++; a.ai.goal = P[C.i]; C.chkD = 1e9; }
      }
      const goal = a.ai.goal;
      if (!goal) { C.stuckN = 0; C.chkD = 1e9; continue; }
      if ((C.chkT -= dt) > 0) continue;
      C.chkT = 3;
      const d = a.pos.distanceTo(goal);
      if (d > 6 && d > C.chkD - 4) {
        C.stuckN++;
        if (C.stuckN === 2 || C.stuckN === 4) { C.key = ""; this._unstick(a); } else if (C.stuckN >= 6) this._teleport(a);
      } else C.stuckN = Math.max(0, C.stuckN - 1);
      C.chkD = d;
    }
  }
  _unstick(a) {
    const C = a.ctf, w = this.s.world;
    _v.copy(a.pos); _v.y += 10;
    if (w.col.blocked(_v, 2) || !w.col.visible(a.pos, _v, 1.5)) _v.copy(a.pos).addScaledVector(_w.set(Math.random() - 0.5, 0, Math.random() - 0.5).normalize(), 10);
    a.vel.multiplyScalar(0.3); a.ai.orbit = -a.ai.orbit;
    C.goal.copy(_v); a.ai.goal = C.goal; C.path.n = 0; this.stats.replans++;
  }
  _teleport(a) {
    const C = a.ctf;
    this.stats.teleports++; this._ev(`teleport ${a.name} (${C.key})`);
    a.pos.copy(this._spawn(a).pos); a.vel.set(0, 0, 0); a.model.position.copy(a.pos);
    C.stuckN = 0; C.key = ""; C.chkD = 1e9; a.ai.goal = null; a.ai.think = 0;
  }

  // ── 진행 ──
  update(dt) {
    super.update(dt);
    if (this.state !== "run" || this.cut || !this.flags) return;
    const me = this.me, pl = this.s.player;
    if (me.alive) {
      const R = ROLES[this.role];
      pl.body.boost *= R.speed * (this._carrying(me) ? R.carry : 1);
    }
    if (this.spCd > 0) this.spCd -= dt;
    this._flagTick(dt); this._sentryTick(dt);
    this._navTick(dt);
    this._planLeft = 2;
    for (let i = this.turrets.length - 1; i >= 0; i--) { const q = this.turrets[i]; if ((q.life -= dt) <= 0 || !q.t.alive) { if (q.t.alive) { this.s.fx.ring(q.t.pos, 0xcfd8e3, 5, 0.4); } this.combat.removeActor(q.t); this.turrets.splice(i, 1); } }
    if (this.endT > 0 && (this.endT -= dt) <= 0) return this._end(this.winTeam);
    if (this.time >= this.duration + (this.ot ? CTF.overtime : 0) && this.state === "run") {
      const [a, b] = [this.teams[0].caps, this.teams[1].caps];
      if (!this.ot && a === b) { this.ot = true; this._ev("overtime"); this.s.game.sound.play("warn"); return; }
      this._end(a > b ? 0 : b > a ? 1 : -1);
    }
  }
  onGo() { this.s.hud.say("적 깃발을 가져와 우리 기지에 닿으세요", "#ffd24a", 4.5); }

  _end(win) {
    if (this.state === "done") return;
    const T0 = this.teams[0], T1 = this.teams[1], me = this.me, map = this.s.map.id, won = win === 0;
    this.winTeam = win;
    const rank = won ? 1 : win < 0 ? 2 : 3;
    const rec = submitRecord(`ctf:rank:${map}`, rank, true);
    const recP = T0.caps > 0 && submitRecord(`ctf:pts:${map}`, T0.caps);
    if (won) { records[`ctf:wins:${map}`] = (records[`ctf:wins:${map}`] | 0) + 1; save(); }
    const stars = won ? 1 + (T0.caps - T1.caps >= 2 ? 1 : 0) + (T1.caps === 0 ? 1 : 0) : 0;
    const rows = this.combat.actors.filter((x) => x.kind === "player" || x.kind === "bot").sort((x, y) => x.team - y.team).map((x) => ({ name: `${x.name}${x.isPlayer ? " (나)" : ""}`, me: x.isPlayer, vals: [x.kills, x.deaths] }));
    this.finish({
      title: won ? "승리!" : win < 0 ? "무승부" : "패배", sub: `깃발뺏기 · ${this.s.map.name} · ${ROLES[this.role].name} · ${DIFFS[this.diffId].name} · ${T0.caps} : ${T1.caps}`,
      win: won, record: rec || recP, stars, board: { cols: ["격추", "피격추"], rows },
      lines: [{ label: "귀환 (우리 : 적)", value: `${T0.caps} : ${T1.caps}` }, { label: "깃발 되찾기", value: `${T0.returns}` }, { label: "내 격추", value: `${me.kills}` }, { label: "경기 시간", value: mmss(this.time) },
        ...(records[`ctf:fast:${map}`] ? [{ label: "최단 첫 귀환", value: fmtTime(records[`ctf:fast:${map}`]) }] : [])],
    });
  }

  nearEnd() { return this.endT < 0 && this.duration - this.time < 25 && !this.ot; }

  missionObjective(o) {
    const me = this.me, T = me.team, mine = this.flags[T], theirs = this.flags[1 - T];
    o.pos = this._objP || (this._objP = new THREE.Vector3());
    if (theirs.carrier === me) { o.pos.copy(this.bases[T].pick); o.label = "기지"; o.color = TEAM_CSS[T]; return o; }
    if (mine.state === "carried") { o.pos.copy(mine.pos); o.label = "운반자"; o.color = TEAM_CSS[1 - T]; return o; }
    o.pos.copy(theirs.pos); o.label = theirs.carrier ? "아군" : "깃발"; o.color = TEAM_CSS[1 - T]; return o;
  }

  // ── 화면 ──
  _glyph(g, x, y, s, color, state, alpha = 1) {
    g.save(); g.globalAlpha *= alpha; g.lineWidth = Math.max(1.5, s * 0.1); g.strokeStyle = color; g.fillStyle = color;
    g.beginPath(); g.moveTo(x - s * 0.45, y + s * 0.6); g.lineTo(x - s * 0.45, y - s * 0.6); g.stroke();
    g.beginPath(); g.moveTo(x - s * 0.45, y - s * 0.6); g.lineTo(x + s * 0.5, y - s * 0.28); g.lineTo(x - s * 0.45, y + s * 0.04); g.closePath();
    if (state === "home") g.fill(); else { if (state === "dropped") g.setLineDash([s * 0.18, s * 0.14]); g.stroke(); if (state === "carried") { g.globalAlpha *= 0.5; g.fill(); } }
    g.restore();
  }
  _roleGlyph(g, x, y, s, rid, color) {
    g.save(); g.strokeStyle = color; g.fillStyle = color; g.lineWidth = Math.max(2, s * 0.12); g.lineCap = "round"; g.lineJoin = "round";
    if (rid === "scout") { for (let i = 0; i < 3; i++) { const o = (i - 1) * s * 0.42; g.beginPath(); g.moveTo(x + o - s * 0.2, y - s * 0.4); g.lineTo(x + o + s * 0.15, y); g.lineTo(x + o - s * 0.2, y + s * 0.4); g.stroke(); } }
    else if (rid === "gunner") { for (const r of [0.2, 0.42, 0.64]) { g.beginPath(); g.arc(x, y, s * r, 0, 6.283); g.stroke(); } g.beginPath(); g.arc(x, y, s * 0.08, 0, 6.283); g.fill(); }
    else { g.beginPath(); g.moveTo(x, y - s * 0.55); g.lineTo(x + s * 0.5, y + s * 0.4); g.lineTo(x - s * 0.5, y + s * 0.4); g.closePath(); g.stroke(); g.beginPath(); g.arc(x, y + s * 0.05, s * 0.1, 0, 6.283); g.fill(); }
    g.restore();
  }
  hud(h) {
    const u = h.u, L = h.L, s = this.s, me = this.me, g = h.g, cam = s.camera;
    drawCombatHud(this.combat, h);
    if (this.cut) return;
    this.hudCountdown(h);
    if (h.lvl === "off" || !this.flags) return;
    const left = Math.max(0, this.duration + (this.ot ? CTF.overtime : 0) - this.time);
    h.timer(this.ot ? `${fmtTime(left)}` : fmtTime(left), left < 20 ? "#ff6b5a" : this.ot ? "#ffd24a" : "#fff", this.ot ? "#ffd24a" : null);
    // 점수 + 깃발 상태
    const tw = 70 * u, th = 40 * u, ty = L.t + 2 * u;
    for (let t = 0; t < 2; t++) {
      const x = t === 0 ? L.cx - 92 * u - tw : L.cx + 92 * u, F = this.flags[t], col = TEAM_CSS[t];
      h.plate(x, ty, tw, th, { accent: col, side: t ? "right" : undefined, skew: 0.16 });
      h.text(`${this.teams[t].caps}`, x + tw / 2 + (t ? 8 : -8) * u, ty + th / 2 + 1 * u, { size: 26, align: "center", base: "middle", mono: true, color: "#fff", shadow: false });
      this._glyph(g, x + (t ? tw - 14 * u : 14 * u), ty + th / 2, 9 * u, col, F.state === "home" ? "home" : F.state === "carried" ? "carried" : "dropped");
      // 이긴 점수 눈금 (작은 점 3개)
      for (let k = 0; k < CTF.winCaps; k++) { g.fillStyle = k < this.teams[t].caps ? col : "rgba(255,255,255,0.22)"; g.beginPath(); g.arc(x + tw / 2 + (k - 1) * 8 * u + (t ? 8 : -8) * u, ty + th + 6 * u, 2.4 * u, 0, 6.283); g.fill(); }
    }
    // 특수기 표지 (아래 가운데 위쪽)
    const R = ROLES[this.role], sx = L.cx, sy = L.conTop - 42 * u, rr = 18 * u, ready = this.spCd <= 0, carry = this._carrying(me);
    g.save();
    g.fillStyle = "rgba(10,15,28,0.62)"; g.beginPath(); g.arc(sx, sy, rr + 3 * u, 0, 6.283); g.fill();
    g.strokeStyle = "rgba(255,255,255,0.2)"; g.lineWidth = 3 * u; g.beginPath(); g.arc(sx, sy, rr, 0, 6.283); g.stroke();
    g.strokeStyle = R.css; g.globalAlpha = ready ? 1 : 0.8; g.beginPath(); g.arc(sx, sy, rr, -Math.PI / 2, -Math.PI / 2 + 6.283 * (1 - Math.max(0, this.spCd) / ROLES[this.role].cd)); g.stroke();
    g.restore();
    this._roleGlyph(g, sx, sy, 9 * u, this.role, ready ? R.css : "rgba(255,255,255,0.45)");
    if (!L.touch) h.text(h.keyName("item", ""), sx, sy + rr + 11 * u, { size: 10, align: "center", base: "middle", color: "#9fb0c6", shadow: false });
    if (carry && !L.touch) { this._glyph(g, sx + 44 * u, sy, 9 * u, TEAM_CSS[1 - me.team], "carried"); h.text(h.keyName("itemNext", ""), sx + 44 * u, sy + rr + 11 * u, { size: 10, align: "center", base: "middle", color: "#9fb0c6", shadow: false }); }
    // 표지: 적 깃발(운반 중이면 운반자) · 내 깃발이 뺏기면 운반자 · 들고 있으면 우리 기지
    if (me.alive && this.state === "run") {
      const T = me.team, mine = this.flags[T], theirs = this.flags[1 - T];
      if (theirs.carrier === me) h.marker(this.bases[T].air, cam, TEAM_CSS[T], "", this.bases[T].air.distanceTo(me.pos));
      else h.marker(theirs.pos, cam, TEAM_CSS[1 - T], "", theirs.pos.distanceTo(me.pos));
      if (mine.state !== "home") h.marker(mine.pos, cam, mine.state === "dropped" ? "#ffffff" : TEAM_CSS[1 - T], "", mine.pos.distanceTo(me.pos));
    }
  }

  dispose() {
    for (const F of this.flags || []) { F.model.dispose(); F.mini.dispose(); this.s.world.scene.remove(F.ret); F.ret.geometry.dispose(); F.ret.material.dispose(); }
    for (const B of this.bases || []) if (B.rings) B.rings.dispose();
    for (const r of this.tr || []) r.dispose();
    if (this.combat) this.combat.role = null;
    super.dispose();
  }
}

registerMode("ctf", CtfMode);
