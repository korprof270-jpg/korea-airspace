// 전투 모드 공통 기반: 전투 시스템 연결, 충돌 피해, 기지 건설, 화물 운반
import * as THREE from "../../vendor/three.module.min.js";
import { Mode } from "./base.js";
import { Combat, TEAM_COLOR } from "../combat.js";
import { settings } from "../config.js";
import { Fleet, fleetWanted } from "../fleet.js";
import { SwarmWar, swarmWanted } from "../swarmwar.js";
import { Ambience, ambienceWanted } from "../ambience.js";
import { Chatter, installRadio } from "../radio.js";
import { Drama } from "../drama.js";
import { BossIntro, introSeen } from "./bossintro.js";

const _v = new THREE.Vector3();

export class CombatMode extends Mode {
  constructor(session, cfg) {
    super(session, cfg);
    this.respawnDelay = Infinity; // 재출격은 전투 시스템이 처리
    if (!cfg.net) installRadio(session);   // session.radioSay(who, line, opts): 동적 무전 (radio.js)
  }

  // 전투 사건(onKill·onDamage)을 모드의 처리기에 넘기기 전에 분위기·무전·반전 사건에도 알린다 (combat.js 는 그대로)
  initCombat(handlers = {}) {
    const h = Object.assign({}, handlers), k0 = handlers.onKill, d0 = handlers.onDamage;
    h.onKill = (a, k) => { const r = k0 ? k0(a, k) : undefined; this._evKill(a, k); return r; };
    h.onDamage = (a, amt, k) => { const r = d0 ? d0(a, amt, k) : undefined; if (this.chatter) this.chatter.onDamage(a, amt, k); return r; };
    this.combat = new Combat(this.s, h);
    this.me = this.combat.addPlayer(0);
    return this.combat;
  }

  // 컷신 중에는 조종 불가
  get locked() { return this.state !== "run" || !!this.cut; }

  // ── 보스 ──
  // o: { name, sub, kind: "gunship"(중간 보스) | "boss"(보스), hp: 체력 배율, pos }
  spawnBoss(o) {
    const c = this.combat, mid = o.kind !== "boss";
    let b;
    if (o.unit) b = c.units.spawn(o.unit, { pos: o.pos, name: o.name, hp: o.hp || 1, scale: o.scale, home: o.pos, rank: o.rank });   // 전차·대공 로봇·전투함·순양함·거대로봇
    else { b = c.spawnBot({ kind: o.kind || "gunship", team: 1, name: o.name, pos: o.pos, hpScale: o.hp || (mid ? 2.5 : 0.6), rank: o.rank }); if (mid) { b.model.scale.multiplyScalar(1.35); c.fitBody(b); } }
    this.bossIntro(b, b.name, o.sub || (mid ? "중간 보스" : "보스"), mid);
    return b;
  }
  // 등장 컷 (bossintro.js): 카메라가 보스 앞(전신이 보이는 구도)으로 갔다가 조종사 시점으로 부드럽게 돌아온다 (보스 5.4초 · 중간 보스 3.0초).
  // 그동안 전투는 멈추고(탄·피해 없음) 보스의 등장 동작만 실시간으로 돈다. 같은 이름의 보스는 한 판에 한 번만
  bossIntro(a, name, sub, mid = false) {
    a.bossBar = { name, mid };
    const s = this.s, snd = s.game.sound;
    if (introSeen(this, name)) {   // 이미 본 보스: 컷 없이 이름만
      s.hud.toast(`${name} 출현!`, mid ? "#ffb02e" : "#ff4a5a", 1.6, 26); snd.play("bossalarm", 0.6);
      return;
    }
    if (this._intro) this._intro.end();
    const k = (this.cut = { t: 0, dur: mid ? 3.0 : 5.4, tIn: mid ? 0.6 : 0.9, tOut: mid ? 0.55 : 0.85, hold: mid ? 0.75 : 1.5, mixRaw: 0, mix: 0, out: false, a, name, sub, mid });
    try { this._intro = new BossIntro(this, k); } catch (e) { this._intro = null; }   // 연출을 만들지 못하면 컷 없이 바로 전투
    s.player.frozen = true;
    snd.play("bossalarm", mid ? 0.7 : 1);
    try { const mus = s.game.music; if (mus && mus.setBoss) mus.setBoss(true); } catch (_) { /* 보스 곡 전환 실패는 무시 */ }   // 보스 곡은 등장과 함께 (컷 동안에는 combat.update 가 돌지 않는다)
  }
  _cutEnd() {
    const k = this.cut, s = this.s;
    if (this._intro) { this._intro.end(); this._intro = null; }
    this.cut = null; s.debugCam = null; s.player.frozen = false;
    if (k) s.hud.toast(k.msg || `${k.name} 출현!`, k.mid ? "#ffb02e" : "#ff4a5a", k.msg ? 2.4 : 1.6, 26);   // msg: 모드가 정한 출현 문구 (예: 최종 웨이브)
  }
  _cutStep(dt) {
    const k = this.cut, a = k.a, s = this.s, I = this._intro;
    k.t += dt;
    const still = settings.fx && settings.fx.reduceMotion;   // '움직임 줄이기': 카메라가 날아가지 않고 바로 바뀐다
    if (!k.out && ((I && I.skip) || (k.t > 0.3 && s.game.input.take("fire")) || k.t >= k.dur - k.tOut || !a.alive)) {   // 화면 탭 · 아무 키 · 사격 버튼으로 건너뛰기
      k.out = true; k.skipped = k.t < k.dur - k.tOut - 1e-6;
      if (k.skipped) k.tOut = Math.min(k.tOut, 0.3);
    }
    k.mixRaw = Math.max(0, Math.min(1, k.mixRaw + (k.out ? -dt / k.tOut : dt / k.tIn)));
    if (k.out && (k.mixRaw <= 0 || still || !I)) return this._cutEnd();
    k.mix = still ? 1 : k.mixRaw * k.mixRaw * (3 - 2 * k.mixRaw);
    if (!I) return this._cutEnd();
    // 등장 동작: 카메라가 반쯤 갔을 때 시작해 돌아오기 직전에 끝난다. 건너뛰면 곧바로 제자리
    const t0 = k.tIn * 0.5, T = Math.max(0.2, k.dur - k.tOut - t0 - (k.hold || 0.2));   // 등장 동작이 끝난 뒤 hold 초는 정지한 구도로 보여 준다
    const e = k.skipped ? 1 : Math.max(0, Math.min(1, (k.t - t0) / T));
    k.e = e;
    I.pre();
    this._cutUnits(dt);
    if (!a.unit && a.model) a.model.position.copy(a.pos);
    if (!s.debugCam) s.debugCam = I.cam(k.mix, k.t / k.dur);
  }
  // 모드의 갱신이 모두 끝난 뒤(session.js): 보이는 몸에 등장 동작을 얹고 컷 카메라를 놓는다.
  // 모드별 update 가 컷 중에도 보스를 조금 옮길 수 있으므로(궤도 비행·걸어 들어오기) 맨 마지막에 얹어야 덮어쓰이지 않는다
  lateUpdate(dt) {
    const k = this.cut, I = this._intro;
    if (!k || !I || I.k !== k) return;
    I.post(k.e || 0, dt);
    this.s.debugCam = I.cam(k.mix, k.t / k.dur);
  }

  // 벽·지면 충돌은 추락 대신 피해
  onImpact(impact, hard) {
    // 부딪혀도 바로 격추되지 않는다 (V1.84): 세게 부딪히면 최대 체력의 40%, 가벼운 충돌은 예전 피해의 40%
    if (this.state !== "run" || impact <= 7.5) return;
    const k = Math.max(0.3, 1 + this.combat.L.crash);
    this.combat.damage(this.me, hard ? this.me.maxHp * 0.4 * k : (impact - 7.5) * 2.25 * 0.4 * k, null, this.s.player.body.pos);
  }

  // R: 제자리에서 기체를 바로 세움
  onReset() {
    const pl = this.s.player, b = pl.body;
    if (!this.me.alive) return;
    _v.copy(b.pos); _v.y += 1.2;
    pl.respawn(_v, b.heading);
  }


  update(dt) {
    this._extrasTick(dt);
    if (this.cut) return this._cutStep(dt);
    if (this._intro) { this._intro.end(); this._intro = null; }   // 컷이 밖에서 지워졌으면 등장 동작도 걷어낸다
    super.update(dt);
    if (this.state !== "countdown") this.combat.update(dt);
    this._fleetTick(dt, this.state === "run");
  }
  // 전장 분위기(ambience.js) · 동료 무전(radio.js) · 반전 사건(drama.js): 처음 갱신할 때 만든다. 온라인 경기에서는 무전·사건 없음
  _extrasTick(dt) {
    if (this.ambience === undefined) {
      const net = !!this.cfg.net;
      this.ambience = ambienceWanted(this) ? new Ambience(this) : null;
      this.chatter = !net && (this.cfg.story || this.cfg.wing) ? new Chatter(this) : null;
      this.drama = !net && this.combat && this.me && ["challenge", "survival", "conquest"].includes(this.cfg.mode) ? new Drama(this) : null;
    }
    if (this.ambience) this.ambience.update(dt);
    if (this.s._radioTick) this.s._radioTick(dt);
    if (this.chatter) this.chatter.update(dt);
    if (this.drama) this.drama.update(dt);
  }
  _evKill(a, k) {
    if (this.chatter) this.chatter.onKill(a, k);
    // 적이 떨어진 자리에 불타는 잔해 (드론·지상 유닛 본체. 내 기체·아군은 제외)
    if (this.ambience && a !== this.me && a.team !== (this.me ? this.me.team : 0) && (a.kind === "bot" || (a.unit && a.unit.root === a))) {
      this.ambience.wreck(a.pos, a.bossBar ? 3 : a.botKind === "gunship" || a.unit ? 2 : 1);
    }
  }
  // 대규모 전투의 기함 함대 (fleet.js)와 드론 함대전 (swarmwar.js): 처음 갱신할 때 만든다(모드 설정이 끝난 뒤). 컷신·카운트다운에는 순항만
  _fleetTick(dt, live) {
    if (this.fleet === undefined) this.fleet = fleetWanted(this) ? new Fleet(this) : null;
    if (this.fleet) this.fleet.update(dt, live && !this.cut);
    if (this.swarm === undefined) this.swarm = swarmWanted(this) ? new SwarmWar(this) : null;
    if (this.swarm) this.swarm.update(dt, live && !this.cut);
  }
  // 임무 막바지인지 (동료 무전 "거의 다 왔어"). 각 모드가 덮어쓴다
  nearEnd() { return false; }
  // 컷신 동안에도 유닛은 제자리 동작(걷기·포탑)을 이어 가되 쏘지는 않는다
  _cutUnits(dt) { this.combat.units.update(dt); this._fleetTick(dt, false); this.s.world.update(0); }

  finish(result) {
    this.combat.frozen = true;
    super.finish(result);
  }

  dispose() { if (this._intro) { this._intro.end(); this._intro = null; } if (this.ambience) this.ambience.dispose(); if (this.cargo) this.cargo.dispose(); if (this.fleet) this.fleet.dispose(); if (this.swarm) this.swarm.dispose(); this.combat.dispose(); }

  // HUD 목표: 조준·락온 중인 적이 우선, 없으면 임무 목표(각 모드의 missionObjective)
  hudObjective() {
    const c = this.combat, me = this.me;
    if (!c || !me || !me.alive || this.state === "done") return null;
    const o = this._ob || (this._ob = { pos: null, label: "", color: "", pill: true });
    o.dist = undefined;   // 같은 객체를 다시 쓰므로 지난 프레임의 길 거리를 지운다 (임무 목표가 필요하면 다시 채운다)
    const t = c.aim || (c.lock && c.lockT > 0.12 ? c.lock : null);
    if (t && t.alive) { o.pos = t.pos; o.label = t.name || "표적"; o.color = c.aim ? "#ff6a5a" : "#ffd24a"; return o; }
    return this.missionObjective(o);
  }
  // o 에 { pos, label, color } 를 채워 돌려준다. 없으면 null
  missionObjective() { return null; }

  // 팀 기지: 코어 + 주변 포탑 n개
  buildBase(x, z, team, turrets = 3, coreHp = 700) {
    const c = this.combat, core = c.spawnCore(x, z, team, { hp: coreHp, name: team === 0 ? "아군 코어" : "적 코어" });
    const list = [];
    for (let i = 0; i < turrets; i++) {
      const a = (i / turrets) * Math.PI * 2 + (team ? 0.5 : 1.6);
      list.push(c.spawnTurret(x + Math.cos(a) * 20, z + Math.sin(a) * 20, team, { name: team === 0 ? "아군 포탑" : "적 포탑" }));
    }
    return { core, turrets: list, pos: new THREE.Vector3(x, this.s.world.h(x, z), z) };
  }

  // 착륙장(운반 목적지) 표시
  buildPad(x, z, team, r = 7) {
    const w = this.s.world, y = w.h(x, z), col = team < 0 ? 0xffd24a : TEAM_COLOR[team];
    const g = new THREE.Group();
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.12, 28), new THREE.MeshLambertMaterial({ color: 0x2b313c }));
    disc.receiveShadow = true;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r - 0.4, 0.22, 6, 40), new THREE.MeshBasicMaterial({ color: col }));
    ring.rotation.x = Math.PI / 2; ring.position.y = 0.12;
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.5, r * 0.5, 40, 16, 1, true),
      new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide }));
    beam.position.y = 20;
    g.add(disc, ring, beam);
    g.position.set(x, y + 0.06, z);
    w.scene.add(g);
    return { pos: new THREE.Vector3(x, y, z), team, r, g, beam, done: false };
  }
}

// 화물 운반: 상자를 집어 착륙장으로 나른다
export class CargoSys {
  constructor(mode) {
    this.mode = mode; this.s = mode.s; this.combat = mode.combat;
    this.crates = [];
    this.geo = new THREE.BoxGeometry(1.5, 1.5, 1.5);
    this.mat = new THREE.MeshLambertMaterial({ color: 0xd9a441, emissive: 0x4a2f00 });
    this.strap = new THREE.MeshBasicMaterial({ color: 0xfff3c4 });
  }

  addCrate(x, z, lift = 1.2) {
    const w = this.s.world, home = new THREE.Vector3(x, w.h(x, z) + lift, z);
    const mesh = new THREE.Mesh(this.geo, this.mat);
    mesh.castShadow = true;
    const band = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.2, 1.56), this.strap);
    mesh.add(band);
    mesh.position.copy(home);
    w.scene.add(mesh);
    const c = { home, pos: home.clone(), mesh, carrier: null, state: "idle", t: 0 };
    this.crates.push(c);
    return c;
  }

  carried(actor) { return this.crates.find((c) => c.carrier === actor) || null; }
  nearestIdle(pos) {
    let best = null, bd = 1e9;
    for (const c of this.crates) if (c.state === "idle") { const d = c.pos.distanceTo(pos); if (d < bd) { bd = d; best = c; } }
    return best;
  }

  _release(c, respawn) {
    if (c.carrier && c.carrier.isPlayer) this.s.player.body.extraMass = 0;
    c.carrier = null; c.mesh.scale.setScalar(1);
    c.state = "respawn"; c.t = respawn; c.mesh.visible = false;
  }

  // pads: [{pos, team, r}], canCarry(actor) → bool, onDeliver(actor, pad, crate), 반환 없음
  update(dt, pads, canCarry, onDeliver) {
    const pl = this.s.player;
    for (const c of this.crates) {
      if (c.state === "respawn") {
        if ((c.t -= dt) <= 0) { c.state = "idle"; c.pos.copy(c.home); c.mesh.position.copy(c.home); c.mesh.visible = true; }
        continue;
      }
      if (c.state === "idle") {
        c.mesh.rotation.y += dt * 0.8;
        for (const a of this.combat.actors) {
          if (!a.alive || !canCarry(a) || this.carried(a)) continue;
          if (a.pos.distanceTo(c.pos) < 2.4 + a.radius) {
            c.carrier = a; c.state = "carried";
            if (a.isPlayer) { pl.body.extraMass = pl.body.spec.mass * 0.45; this.s.game.sound.play("pickup"); this.s.hud.toast("화물 적재 — 착륙장으로!", "#ffd24a", 1.4, 22); }
            break;
          }
        }
        continue;
      }
      const a = c.carrier;
      if (!a.alive) { this._release(c, 4); continue; }
      // 내가 들었을 때: 작게 줄여 더 아래에 매달고, 1인칭(FPV) 시야에서는 숨긴다 (화면을 가리지 않게. HUD 에 운반 중 표시가 따로 있다)
      const mine = a.isPlayer;
      c.pos.copy(a.pos); c.pos.y -= a.radius + (mine ? 1.3 : 0.9);
      c.mesh.position.copy(c.pos);
      c.mesh.rotation.y = 0;
      c.mesh.scale.setScalar(mine ? 0.45 : 1);
      c.mesh.visible = !(mine && pl.camMode === "fpv");
      for (const p of pads) {
        if (p.done || (p.team >= 0 && p.team !== a.team)) continue;
        if (Math.hypot(a.pos.x - p.pos.x, a.pos.z - p.pos.z) < p.r && a.pos.y - p.pos.y < 9) {
          this._release(c, 6);
          onDeliver(a, p, c);
          break;
        }
      }
    }
  }

  dispose() {
    for (const c of this.crates) this.s.world.scene.remove(c.mesh);
    this.geo.dispose(); this.mat.dispose(); this.strap.dispose();
    this.s.player.body.extraMass = 0;
  }
}
