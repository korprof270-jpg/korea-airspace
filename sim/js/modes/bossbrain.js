// 보스 두뇌: 유닛·드론 보스 위에 얹는 이동·패턴·기믹 (돌파 작전)
//  이동: 교전 구역 안의 거점 4곳을 돌며 자리를 바꾼다. 지상 보스는 직접 옮겨 지형·건물에 끼지 않는다
//  패턴(기존): barrage 원형 미사일 일제 사격 · sweep 레이저 휩쓸기 · slam 충격파(낮게 날면 맞는다) · rain 포격 비(경고 원)
//        summon 부하 소환 · charge 돌진 · shield 실드 발생기 기믹(체력 50%, 발생기를 다 부숴야 실드가 꺼진다)
//  패턴(추가): mines 유도 기뢰 · fan 회전 광선 부채 · gravity 인력장 · clones 분신 · cage 레이저 격자 · dive 급강하 폭격
//        carrier 드론 발진 · fissure 땅 균열 · blink 위상 도약(지상은 잠행) · wave 퍼지는 충격파 · lob 곡사 투척 · column 빛기둥 · cloud 잔류 구름
//  모든 공격은 미리 보인다(텔레그래프): 충전 구 · 경고 원 · 경고 선 · 옅은 예고 광선 — 서서히 짙어진다. 깜박임·화면 번쩍임 없음
//  테마: 맵마다 보스 모습·패턴 맛(이름·색·투사체)·움직임이 다르다 (bossdefs.js). 일반·중간 보스는 테마 보스로 갈아입기도 한다
//  체력 단계: 66% 아래 2단계(형태 변화·약점 노출, 패턴이 잦아진다), 33% 아래 3단계(더 빠르게). 등장·단계·격파 때 보스 대사 자막(bosslines.js)
import * as THREE from "../../vendor/three.module.min.js";
import { BossFx } from "./bossfx.js";
import { chooseDef, ThemedBoss, FinalDress, themeFor, compatible, DEFS } from "./bossdefs.js";
import { linesFor, sayLine, clearLines } from "./bosslines.js";

const V3 = THREE.Vector3, _v = new V3(), _w = new V3(), _u = new V3(), _p = new V3();
const SETS = {
  ground: ["barrage", "slam", "rain", "charge", "summon", "sweep"],
  ship: ["barrage", "sweep", "rain", "summon"],
  air: ["barrage", "sweep", "rain", "summon"],
};
// 패턴 기본 이름(경고 띠)·색. 맵 테마가 이름·색·투사체를 바꾼다 (bossdefs THEMES.fl)
const BASE = {
  barrage: { name: "미사일 일제 사격", col: 0xff5a3a }, sweep: { name: "레이저 휩쓸기", col: 0xff3040 }, slam: { name: "충격파 — 높이 떠라!", col: 0xff7a3a },
  rain: { name: "포격 비 — 경고 원 밖으로!", col: 0xff4a3a }, summon: { name: "부하 소환", col: 0xff8a3a }, charge: { name: "돌진!", col: 0xff5a3a },
  shield: { name: "실드 전개 — 발생기를 부숴라!", col: 0x5ab4ff },
  mines: { name: "유도 기뢰 살포 — 가까이 가지 마라!", col: 0xff5a3a, kind: "orb" }, fan: { name: "회전 광선 — 광선 사이로!", col: 0xff3050 },
  gravity: { name: "인력장 — 바깥으로 밀어 나가라!", col: 0xa070ff }, clones: { name: "분신 — 진짜를 찾아라!", col: 0x9fd8ff },
  cage: { name: "레이저 격자 — 틈으로 빠져나가라!", col: 0xff3a6a }, dive: { name: "급강하 폭격 — 경고 선 밖으로!", col: 0xff8a3a, puff: 0xb0a090 },
  carrier: { name: "드론 발진", col: 0xffb03a }, fissure: { name: "땅 균열 — 선 밖으로!", col: 0xff7a2a, puff: 0x9a8a78 },
  blink: { name: "위상 도약 — 나타날 자리를 피하라!", col: 0xb48cff, puff: 0xb0a090 }, wave: { name: "충격파 고리 — 높이 떠라!", col: 0xffa040, puff: 0xc8b8a0 },
  lob: { name: "곡사 포탄 — 경고 원 밖으로!", col: 0xff6a2a, proj: "orb", size: 1.2 }, column: { name: "빛기둥 — 빛 원 밖으로!", col: 0xffd060 },
  cloud: { name: "독성 구름 — 구름 밖으로!", col: 0x9aff6a, puff: 0x8aa070 },
};
const G_LOB = 30;

export class BossBrain {
  // a: 보스 액터(유닛 root 또는 드론), type: ground | ship | air, o: { center, stage(스테이지 보스 여부), extras(소환 부하를 넣을 배열) }
  constructor(mode, a, type, o = {}) {
    this.m = mode; this.c = mode.combat; this.w = mode.s.world; this.a = a; this.type = type;
    this.stage = !!o.stage; this.extras = o.extras || [];
    this.center = o.center.clone();
    this.fx = BossFx.get(this.w);
    if (!mode._bossLines) { mode._bossLines = true; clearLines(); }   // 새 판: 앞 판에서 남은 자막을 지운다
    this.map = mode.s.map ? mode.s.map.id : "";
    this.th = themeFor(this.map);
    // 테마 보스로 갈아입기 (일반·중간 보스) · 최종 보스는 테마 장갑만
    let dk = null; try { dk = chooseDef(mode, a, type); } catch (e) { dk = null; }
    this.T = dk ? new ThemedBoss(this, dk) : null;
    this.D = !this.T && a.stBoss && a.unit ? new FinalDress(this) : null;
    const sc = this.T ? 1 + this.T.S * 1.6 : (a.unit && a.unit.group.scale.x) || 1, R = type === "ship" ? 55 : type === "air" ? 45 : Math.min(32 + sc * 9, 95);   // 큰 보스일수록 넓게 움직인다
    this.anchors = [0, 1, 2, 3].map((i) => {
      const ang = (i / 4) * Math.PI * 2 + 0.4, x = this.center.x + Math.cos(ang) * R, z = this.center.z + Math.sin(ang) * R;
      const p = type === "ground" && this.c.units ? this.c.units.groundSpot(x, z, 25, this.T ? Math.max(8, this.T.M.R) : 8).clone() : new V3(x, this.w.h(x, z), z);
      return p;
    });
    this.ai = 0; this.moveT = 3; this.patT = 4;
    this.sets = this._sets();
    this.seq = this.sets[0];
    this.pi = 0; this.act = null; this.shieldDone = !this.stage; this.warn = null; this.warnT = 0; this.gens = []; this.shells = [];
    this.decoys = []; this.clouds = []; this.hitT = new Map(); this.flc = {};
    this.lastPos = this._pos().clone(); this.stuckT = 0;
    this.goal = new V3();
    // 대사: 등장(컷신이 끝난 뒤) · 2단계 · 3단계 · 격파 — 보스당 각각 한 번
    this.lines = linesFor(this.th.fac, this.map, a.name); this.said = {}; this.introT = 0.8;
    this.lineCol = a.stBoss || a.isStageBoss ? "#ff5a66" : "#ffb02e";
  }
  get alive() { return this.a.alive; }
  get themed() { return !!this.T; }
  _pos() { return this.a.unit ? this.a.unit.group.position : this.a.pos; }
  _target() {
    const me = this.m.me;
    if (me && me.alive && me.targetable !== false) return me;
    let best = null, bd = 1e9;
    for (const o of this.c.actors) if (o.alive && o.team === 0 && o.targetable !== false && !o.static) { const d = o.pos.distanceTo(this.a.pos); if (d < bd) { bd = d; best = o; } }
    return best;
  }
  // 단계별 패턴 목록: 테마 보스는 정의 + 맵 대표 패턴, 원래 보스는 기존 목록 + 맵 대표 패턴
  _sets() {
    const T = this.T, sig = (this.th.sig || []).filter((k) => compatible(k, this.type, !!T));
    const uniq = (L) => [...new Set(L)];
    if (T) {
      const d = T.def, n = d.mid ? 1 : 2;
      return [uniq(d.p1), uniq(d.p2.concat(sig.slice(0, n))), uniq(d.p3.concat(sig))];
    }
    const base = (SETS[this.type] || SETS.air).slice(0, this.stage ? 99 : 3).filter((k) => compatible(k, this.type, false));
    return [base, uniq(base.concat(sig.slice(0, 1))), uniq(base.concat(sig, ["rain"]))];
  }
  _fl(k) { return this.flc[k] || (this.flc[k] = Object.assign({}, BASE[k] || {}, (this.th.fl || {})[k] || {})); }
  _say(k) { this.warn = this._fl(k).name || k; this.warnT = 1.8; }
  _line(ev) {
    if (this.said[ev]) return;
    this.said[ev] = true;
    const L = this.lines[ev]; if (!L || !L.length) return;
    const first = this.lines.first[ev], txt = first && Math.random() < 0.6 ? first : L[Math.floor(Math.random() * L.length)];   // 맵·최종 보스 전용 줄을 먼저
    let n = 0; for (const o of this.c.actors) if (o.alive && o.bossBar && o.targetable) n++;
    sayLine(this.a.name, txt, this.lineCol, ev === "down" ? 3.4 : 3.8, this.m.s.hud, n);
  }
  // 범위 피해: 우리 편(플레이어·윙맨)에게만. lowOnly: 지면 위 이 높이까지만 맞는다
  _hurt(p, r, dmg, lowOnly = 0) {
    for (const o of this.c.actors) {
      if (!o.alive || o.team !== 0 || o.static || o.targetable === false) continue;
      const d = Math.hypot(o.pos.x - p.x, o.pos.z - p.z);
      if (d > r) continue;
      if (lowOnly && o.pos.y - this.w.h(o.pos.x, o.pos.z) > lowOnly) continue;
      this.c.damage(o, dmg * (1 - (d / r) * 0.6), this.a, p);
    }
  }
  _hurt3(p, r, dmg) {
    for (const o of this.c.actors) {
      if (!o.alive || o.team !== 0 || o.static || o.targetable === false) continue;
      const d = o.pos.distanceTo(p); if (d > r + (o.radius || 1)) continue;
      this.c.damage(o, dmg * (1 - Math.min(1, d / r) * 0.5), this.a, p);
    }
  }
  // 이어지는 피해(광선·격자·구름): 같은 대상은 cd 초에 한 번
  _tick(o, dmg, cd, p) {
    const now = this.m.s.time, last = this.hitT.get(o) || -99;
    if (now - last < cd) return;
    this.hitT.set(o, now); this.c.damage(o, dmg, this.a, p || o.pos);
  }
  _boom(p, r, dmg, col, k = 1) { const c = this.c; c.fx.explosion(p, 0.9 * k); c.fx.ring(p, col || 0xffb03a, r, 0.5); c.snd.playAt ? c.snd.playAt("explode", p, this.m.s.camera, 0.5) : 0; this._hurt3(p, r, dmg); }
  _gy(p) { return this.w.h(p.x, p.z); }
  _muz() { return this.T ? this.T.M.muzzle : this.a.pos; }
  _mid() { return !this.stage; }
  _ok(o) { return o.alive && o.team === 0 && !o.static && o.targetable !== false; }   // 패턴이 맞힐 수 있는 우리 편 (매 프레임 클로저를 만들지 않게 for 문에서 쓴다)

  update(dt) {
    const a = this.a, c = this.c;
    if (!a.alive) { this._cleanup(); return; }
    this.fx.update(dt, this.m.s.time, c.actors);
    if (this.T && this.T.type === "air") this.T.update(dt);   // 비행 테마 보스는 두뇌가 직접 날린다 (유닛 목록 밖)
    if (this.warnT > 0) this.warnT -= dt;
    if (this.m.cut) return;
    if (this.introT > 0 && (this.introT -= dt) <= 0) this._line("intro");
    const f = a.hp / a.maxHp, ph = f < 0.33 ? 3 : f < 0.66 ? 2 : 1;
    if (ph !== this.ph) {
      if (this.ph && ph > this.ph) {
        this.m.s.hud.toast(ph === 3 ? `${a.name} 격노!` : `${a.name} 2단계`, "#ff3d4d", 1.8, 26); this.m.s.game.sound.play("warn");
        this._morph(ph);
      }
      this.ph = ph; this.seq = this.sets[ph - 1] || this.seq;
    }
    if (this.D) this.D.update(this.m.s.time);
    // 실드 기믹 (스테이지 보스, 체력 50%)
    if (!this.shieldDone && f < 0.5 && !(this.act && this.act.k === "morph")) this._shieldOn();
    if (this.gens.length) this._shieldTick();
    this._move(dt);
    this._shellTick(dt);
    this._decoyTick(dt);
    this._cloudTick(dt);
    // 진행 중인 패턴
    if (this.act) { this.act.t += dt; if (this.act.step(dt) === false) this._endAct(); return; }
    if ((this.patT -= dt) > 0) return;
    this.patT = (ph === 3 ? 3.2 : ph === 2 ? 4.6 : 6.2) * (this.stage ? 1 : 1.25);
    const list = this.seq, k = list[this.pi++ % list.length];
    this._start(k);
  }
  _endAct() { const A = this.act; this.act = null; if (A && A.end) A.end(); if (this.T) { this.T.liftT = 0; this.T.goto = null; this.T.snap = false; } }

  // 형태 변화: 잠깐 공격을 멈추고(1.8초) 장갑을 떨구고 부품을 펼친다. 증기가 피어오른다
  _morph(ph) {
    if (this.act) this._endAct();
    if (this.T) this.T.phase(ph); if (this.D) this.D.phase(ph);
    this._line(ph === 3 ? "ph3" : "ph2");
    const c = this.c, a = this.a, self = this, col = this.th.skin.glow;
    this.fx.orb(this, this._muz(), _v.set(0, 0, 0), (a.radius || 4) * 0.9, col, 1.6, 0.1, 0.35);
    this.act = { k: "morph", t: 0, step() {
      if (Math.random() < 0.25) c.fx.smoke(_p.copy(a.pos).add(_u.set((Math.random() - 0.5) * a.radius, Math.random() * a.radius * 0.6, (Math.random() - 0.5) * a.radius)), 1.2, 2, 0.12, 1);
      return this.t < 1.8;
    }, end() { self.patT = Math.min(self.patT, 1.2); } };
  }

  // 이동: 거점을 차례로 (돌진·급강하 중에는 패턴이 직접 옮긴다)
  _move(dt) {
    const a = this.a, u = a.unit;
    if ((this.moveT -= dt) <= 0) { this.moveT = this.ph === 3 ? 6 : 9; this.ai = (this.ai + 1 + Math.floor(Math.random() * 2)) % this.anchors.length; }
    const goal = this.anchors[this.ai];
    if (this.act && (this.act.k === "charge" || this.act.k === "blink" || this.act.k === "dive" || this.act.k === "morph")) return;
    if (this.type === "ground" && u) {
      const g = u.group; _v.copy(goal).sub(g.position).setY(0);
      const big = this.T ? 1 + this.T.S : g.scale.x, L = _v.length(), sp = (u.type === "titan" ? 4 + big * 0.6 : this.T && this.T.float ? 4.2 : 6.5) * dt;   // 초거대일수록 보폭이 크다
      if (L > 2) { g.position.addScaledVector(_v.normalize(), Math.min(sp, L)); g.position.y = this.w.h(g.position.x, g.position.z); const yaw = turnTo(g.rotation.y, Math.atan2(-_v.x, -_v.z), dt * (this.T ? 1.2 : 99)); if (u.yaw !== undefined) u.yaw = yaw; g.rotation.y = yaw; }
      if (u.home) u.home.copy(goal);
      if (!u.goal) u.goal = new V3();
      u.goal.copy(goal);
    } else if (u && u.home) {   // 함선: 궤도 중심을 옮긴다
      u.home.x += (goal.x - u.home.x) * Math.min(1, dt * 0.25); u.home.z += (goal.z - u.home.z) * Math.min(1, dt * 0.25);
    } else if (a.ai) a.ai.home = goal;
  }
  // 순간 이동 (분신·위상 도약)
  _place(p) {
    const a = this.a, u = a.unit;
    if (u) { u.group.position.x = p.x; u.group.position.z = p.z; if (this.type === "ground") u.group.position.y = this.w.h(p.x, p.z); else u.group.position.y = p.y; if (u.home) { u.home.x = p.x; u.home.z = p.z; } }
    else { a.pos.copy(p); if (a.model) a.model.position.copy(p); }
  }
  _anchorAway() { let i = (this.ai + 1 + Math.floor(Math.random() * 3)) % 4; if (i === this.ai) i = (i + 1) % 4; return i; }

  _start(k) {
    const a = this.a, c = this.c, self = this, fx = this.fx, T = this.T, ph = this.ph || 1, mid = this._mid();
    if (!compatible(k, this.type, !!T)) k = k === "charge" ? "lob" : k === "dive" ? "fan" : "barrage";
    if (k === "charge" && this.type !== "ground") k = "rain";
    this._say(k);
    const t = this._target(), fl = this._fl(k);
    if (k === "barrage") {
      const n = this.ph === 3 ? 14 : this.ph === 2 ? 11 : 8;
      fx.orb(this, this._muz(), _v.set(0, 0, 0), (a.radius || 3) * 0.45 + 1, fl.col, 0.85, 0.05);
      this.act = { k, t: 0, n: 0, step() {
        if (this.t < 0.85) return true;
        if (this.n >= n) return false;
        const i = this.n++, ang = (i / n) * Math.PI * 2, from = _v.copy(a.pos).add(_w.set(Math.cos(ang) * 3, 3, Math.sin(ang) * 3));
        const dir = _u.set(Math.cos(ang), 0.8, Math.sin(ang)).normalize();
        if (t && t.alive) c.fireMissile(a, from, dir, t, 18, i % 2 === 1);
        return true;
      } };
    } else if (k === "sweep") {
      const base = t ? Math.atan2(t.pos.x - a.pos.x, t.pos.z - a.pos.z) : 0, dirS = Math.random() < 0.5 ? -1 : 1;
      const ty0 = t && t.alive ? t.pos.y : a.pos.y, d0 = _w.set(Math.sin(base - dirS * 1.1), 0, Math.cos(base - dirS * 1.1));
      d0.y = (ty0 - a.pos.y - 2) / 60; d0.normalize();
      const pre = fx.beam(this, _v.copy(a.pos).setY(a.pos.y + 2), d0, 90, 0.35, fl.col, 1.0, 0, 0.5);   // 시작 방향을 옅은 광선으로 예고
      this.act = { k, t: 0, fireT: 0, step(dt) {
        const tt = this.t;
        if (tt < 1) return true;
        if (tt > 3.2) return false;
        if ((this.fireT -= dt) > 0) return true;
        this.fireT = 0.07;
        const ang = base + dirS * (-1.1 + (tt - 1) / 2.2 * 2.2), ty = t && t.alive ? t.pos.y : a.pos.y;
        const from = _v.copy(a.pos).setY(a.pos.y + 2), d = _w.set(Math.sin(ang) * 60, ty - from.y, Math.cos(ang) * 60).normalize();
        c.fireLaser(a, from, d, 8, fl.col, 170);
        return true;
      }, end() { fx.release(pre); } };
    } else if (k === "slam") {
      const big = T ? 1 + T.S * 1.5 : (a.unit && a.unit.group.scale.x) || 1, p = this._pos().clone(), R = (this.ph >= 2 ? 40 : 32) * Math.min(2.2, Math.max(1, big / 3));   // 초거대 보스는 충격파도 크다
      p.y = this._gy(p) + 0.3;
      fx.circle(this, p, R, fl.col, 1.3, 0, 16, 0.42);   // 높이 16m 벽 = 그 위로 떠라
      if (T) T.liftT = 1;
      this.act = { k, t: 0, step() {
        if (this.t < 1.3) return true;
        if (T) T.liftT = 0;
        c.fx.explosion(p, 3); c.fx.ring(p, 0xffb03a, R, 0.6); c._blast(p, 3); self.m.s.game.sound.play("explode");
        self._hurt(p, R, 42, 16);
        return false;
      } };
    } else if (k === "rain") {
      const n = this.ph === 3 ? 7 : 5;
      for (let i = 0; i < n; i++) {
        const base = t && t.alive ? t.pos : this.center, p = new V3(base.x + (Math.random() - 0.5) * 30, 0, base.z + (Math.random() - 0.5) * 30);
        p.y = this.w.h(p.x, p.z) + 0.4;
        const s = { p, t: 1.4 + i * 0.18 };
        fx.circle(this, p, 9, fl.col, s.t, 0, 4, 0.45);
        this.shells.push(s);
      }
    } else if (k === "summon") {
      for (let i = 0; i < (this.ph === 3 ? 4 : 3); i++) {
        const p = a.pos.clone().add(new V3((Math.random() - 0.5) * 20, 6 + Math.random() * 8, (Math.random() - 0.5) * 20));
        const b = c.spawnBot({ kind: i % 2 ? "kamikaze" : "grunt", team: 1, pos: p, temp: true, name: "호위 드론" });
        if (b) { b.ai.home = this.center; this.extras.push(b); c.fx.ring(p, 0xff8a3a, 4, 0.4); }
      }
    } else if (k === "charge") {
      const g = a.unit ? a.unit.group : null;
      if (!g || !t) { this.act = null; return; }
      const from = g.position.clone(), to = t.pos.clone(); to.y = this.w.h(to.x, to.z);
      const dir = new V3().copy(to).sub(from).setY(0); const L = Math.min(70, dir.length()); dir.normalize(); to.copy(from).addScaledVector(dir, L); to.y = this.w.h(to.x, to.z);
      fx.line(this, _v.copy(from).setY(from.y + 0.3), _w.copy(to).setY(to.y + 0.3), 10 + (a.radius || 3), fl.col, 1.0, 1.2, 3, 0.4);
      if (T) T.liftT = 0.4;
      this.act = { k, t: 0, hit: new Set(), step() {
        if (this.t < 1) return true;
        if (T) T.liftT = 0;
        const k2 = Math.min(1, (this.t - 1) / 1.1);
        g.position.lerpVectors(from, to, k2); g.position.y = self.w.h(g.position.x, g.position.z);
        g.rotation.y = Math.atan2(-dir.x, -dir.z); if (a.unit.yaw !== undefined) a.unit.yaw = g.rotation.y;
        if (Math.random() < 0.5) c.fx.smoke(_v.copy(g.position).setY(g.position.y + 1), 1.4, 2, 0.1, 0.6);
        for (const o of c.actors) if (o.alive && o.team === 0 && !o.static && !this.hit.has(o) && o.pos.distanceTo(g.position) < 10 + (a.radius || 3)) { this.hit.add(o); c.damage(o, 38, a, o.pos); }
        if (k2 >= 1) { c.fx.explosion(g.position, 1.6); return false; }
        return true;
      } };
    } else if (k === "mines") this._mines(t, fl, mid);
    else if (k === "fan") this._fan(t, fl, mid);
    else if (k === "gravity") this._gravity(t, fl, mid);
    else if (k === "clones") this._clones(t, fl, mid);
    else if (k === "cage") this._cage(t, fl, mid);
    else if (k === "dive") this._dive(t, fl, mid);
    else if (k === "carrier") this._carrier(t, fl, mid);
    else if (k === "fissure") this._fissure(t, fl, mid);
    else if (k === "blink") this._blink(t, fl, mid);
    else if (k === "wave") this._wave(t, fl, mid);
    else if (k === "lob") this._lob(t, fl, mid);
    else if (k === "column") this._column(t, fl, mid);
    else if (k === "cloud") this._cloud(t, fl, mid);
    void ph;
  }

  // ── 유도 기뢰: 둘레로 퍼졌다가(무장 1.4초 — 테두리가 서서히 짙어진다) 가까운 표적을 천천히 쫓는다 ──
  _mines(t, fl, mid) {
    const a = this.a, n = (mid ? 4 : 6) + (this.ph === 3 ? 2 : 0), self = this;
    this.fx.orb(this, this._muz(), _v.set(0, 0, 0), (a.radius || 3) * 0.4 + 1, fl.col, 0.7, 0);
    this.act = { k: "mines", t: 0, n: 0, step() {
      if (this.t < 0.7) return true;
      if (this.n >= n) return false;
      if (this.t < 0.7 + this.n * 0.12) return true;
      const i = this.n++, ang = (i / n) * Math.PI * 2 + Math.random() * 0.3;
      _v.copy(a.pos).add(_w.set(Math.cos(ang) * 4, 1, Math.sin(ang) * 4));
      _u.set(Math.cos(ang) * 11, 2 + Math.random() * 3, Math.sin(ang) * 11);
      self.fx.proj(self, _v, _u, { kind: fl.kind || "orb", color: fl.col, size: 1.0, grav: 0, drag: 0.9, life: 10, target: t, turn: 0.8, speed: 9, seek: 50, arm: 1.4, hitR: 1.8, ground: true, spin: 1.2,
        onHit: (p) => self._boom(p, 6, 20, fl.col), onEnd: (p) => self._boom(p, 6, 20, fl.col, 0.8) });
      return true;
    } };
  }
  // ── 회전 광선 부채: 옅은 예고 광선(1.3초) → 굵어져 천천히 돈다. 광선 사이 틈으로 ──
  _fan(t, fl, mid) {
    const a = this.a, fx = this.fx, self = this, n = Math.max(2, (this.ph === 3 ? 5 : this.ph === 2 ? 4 : 3) - (mid ? 1 : 0));
    const base = t ? Math.atan2(t.pos.x - a.pos.x, t.pos.z - a.pos.z) + Math.PI / n : 0, spin = (Math.random() < 0.5 ? -1 : 1) * (this.ph === 3 ? 0.55 : 0.42);
    const pitch = t ? Math.max(-0.5, Math.min(0.3, Math.atan2(t.pos.y - a.pos.y, Math.max(10, Math.hypot(t.pos.x - a.pos.x, t.pos.z - a.pos.z))))) : -0.1;
    const LEN = 140, beams = [];
    const dirAt = (i, ang, out) => { const q = ang + (i / n) * Math.PI * 2; return out.set(Math.sin(q) * Math.cos(pitch), Math.sin(pitch), Math.cos(q) * Math.cos(pitch)); };
    for (let i = 0; i < n; i++) beams.push(fx.beam(this, a.pos, dirAt(i, base, _w), LEN, 0.35, fl.col, 1.3, 99, 0.7));
    this.fx.orb(this, this._muz(), _v.set(0, 0, 0), (a.radius || 3) * 0.45 + 1, fl.col, 1.3, 3.8);
    this.act = { k: "fan", t: 0, step(dt) {
      const ang = base + Math.max(0, this.t - 1.3) * spin, live = this.t >= 1.3;
      for (let i = 0; i < n; i++) {
        dirAt(i, ang, _w); fx.setBeam(beams[i], a.pos, _w, LEN, live ? 1.3 : 0.35);
        if (!live) continue;
        for (const o of self.c.actors) { if (!self._ok(o)) continue; if (segDist(o.pos, a.pos, _w, LEN) < 1.5 + (o.radius || 1)) self._tick(o, 13, 0.35); }
      }
      return this.t < 5.2;
    }, end() { for (const b of beams) fx.release(b); } };
  }
  // ── 인력장: 바닥 경고 원 + 충전 구 → 3.5초 동안 보스 쪽으로 끌어당기고, 끝에 한 번 터진다 ──
  _gravity(t, fl, mid) {
    const a = this.a, fx = this.fx, self = this, R = mid ? 48 : 60, g0 = _p.copy(a.pos); g0.y = this._gy(g0) + 0.3;
    const ring = fx.circle(this, g0.clone(), R, fl.col, 1.2, 99, 8, 0.32);
    this.fx.orb(this, this._muz(), _v.set(0, 0, 0), 9, fl.col, 4.6, 0.1, 0.3);
    this.act = { k: "gravity", t: 0, step(dt) {
      ring.g.position.set(a.pos.x, self._gy(a.pos) + 0.3, a.pos.z);
      if (this.t < 1.2) return true;
      if (this.t < 4.7) {
        for (const o of self.c.actors) { if (!self._ok(o)) continue;
          _v.copy(a.pos).sub(o.pos); const d = _v.length(); if (d > R || d < 0.1) continue;
          o.vel.addScaledVector(_v.multiplyScalar(1 / d), (6 + 16 * (1 - d / R)) * dt);
          if (d < 9 + (a.radius || 3)) self._tick(o, 10, 0.4);
        }
        if (Math.random() < dt * 8) { const an = Math.random() * 6.283; self.c.fx.puff(_v.set(a.pos.x + Math.cos(an) * R * 0.7, a.pos.y - 4 + Math.random() * 8, a.pos.z + Math.sin(an) * R * 0.7), fl.col, 0.6, 1.2, 0.2); }
        return true;
      }
      self._boom(_v.copy(a.pos), 16 + (a.radius || 3), 24, fl.col, 1.2);
      return false;
    }, end() { fx.release(ring); } };
  }
  // ── 분신: 다른 거점에 보스와 똑같은 모습 2~3개 (서서히 커지며 나타남). 진짜는 자리를 바꿀 수도 ──
  _clones(t, fl, mid) {
    const a = this.a, c = this.c, T = this.T, fx = this.fx, self = this, n = mid ? 2 : 3;
    if (!T) return;
    const spots = [];
    for (let i = 0; i < 4 && spots.length < n; i++) if (i !== this.ai) spots.push(this.anchors[i]);
    const yOff = this.type === "ground" ? 0 : a.pos.y - this._gy(a.pos);
    const swap = Math.random() < 0.5 ? 0 : -1;   // 절반은 진짜가 첫 분신 자리로 옮긴다
    const P = spots.map((s) => { const p = s.clone(); p.y = this._gy(p) + yOff; return p; });
    for (const p of P) fx.circle(this, _v.set(p.x, this._gy(p) + 0.3, p.z), (a.radius || 4) * 1.2, fl.col, 0.8, 0, 6, 0.4);
    this.act = { k: "clones", t: 0, step() {
      if (this.t < 0.8) return true;
      const old = self._pos().clone();
      P.forEach((p, i) => {
        let at = p;
        if (swap === 0 && i === 0) { self._place(p); at = old.clone(); if (self.type !== "ground") at.y = old.y; }
        const model = T.cloneModel(); self.w.scene.add(model);
        const ds = c.addProp(model, { name: a.name, team: 1, radius: a.radius, hp: 1e6, maxHp: 1e6, static: true, decoy: true });
        ds.pos.copy(at); if (self.type !== "ground") ds.pos.y = at.y; else ds.pos.y = self._gy(at) + T.M.cy;
        model.position.set(at.x, self.type === "ground" ? self._gy(at) : at.y, at.z); model.rotation.y = Math.random() * 6.28; model.scale.setScalar(0.2);
        self.decoys.push({ a: ds, m: model, t: 0, life: 12, hp: (mid ? 40 : 70), fire: 1 + i * 0.4, col: fl.col });
        c.fx.ring(ds.pos, fl.col, (a.radius || 4) * 1.5, 0.6);
      });
      return false;
    } };
  }
  _decoyTick(dt) {
    const c = this.c, t = this._target();
    for (let i = this.decoys.length - 1; i >= 0; i--) {
      const d = this.decoys[i]; d.t += dt;
      const lost = 1e6 - d.a.hp, gone = lost >= d.hp || d.t > d.life || !this.a.alive;
      const k = Math.min(1, d.t / 0.8) * (d.t > d.life - 0.6 ? Math.max(0, (d.life - d.t) / 0.6) : 1);
      d.m.scale.setScalar(0.2 + 0.8 * k);
      d.m.rotation.y += dt * 0.3;
      if (gone) {
        if (lost >= d.hp) { c.fx.ring(d.a.pos, d.col, 8, 0.6); c.fx.burst(d.a.pos, d.col, 24, 8, 0.8, 0.5, 2); }   // 분신이 흩어진다 (점수 없음)
        c.removeActor(d.a); this.w.scene.remove(d.m); this.decoys.splice(i, 1); continue;
      }
      if (t && t.alive && (d.fire -= dt) <= 0 && d.t > 0.8) {
        d.fire = 1.6;
        _v.copy(d.a.pos); _w.copy(t.pos).sub(_v).normalize();
        c.fireLaser(this.a, _v, _w, 6, d.col, 70);
      }
    }
  }
  // ── 레이저 격자: 표적 둘레에 네 벽(한 벽에 틈) → 1.4초 뒤 좁혀 온다. 틈이나 위(36m 넘게)로 빠져나가라 ──
  _cage(t, fl, mid) {
    if (!t) return;
    const fx = this.fx, self = this, C = t.pos.clone(); C.y = this._gy(C);
    const H = 36, h0 = 26, h1 = mid ? 10 : 8, gapSide = Math.floor(Math.random() * 4), GAP = 7, segs = [];
    const corners = (h, out) => { out[0].set(C.x - h, C.y, C.z - h); out[1].set(C.x + h, C.y, C.z - h); out[2].set(C.x + h, C.y, C.z + h); out[3].set(C.x - h, C.y, C.z + h); return out; };
    const K = [new V3(), new V3(), new V3(), new V3()], A = new V3(), B = new V3(), M1 = new V3(), M2 = new V3();
    const S = [];   // [a, b] 선분
    const build = (h) => {
      corners(h, K); S.length = 0;
      for (let i = 0; i < 4; i++) {
        const p = K[i], q = K[(i + 1) % 4];
        if (i === gapSide) { const m = Math.max(0.05, 0.5 - GAP / (2 * h) * 0.5); S.push([p, M1.lerpVectors(p, q, m)]); S.push([M2.lerpVectors(p, q, 1 - m), q]); }
        else S.push([p, q]);
      }
    };
    build(h0);
    for (let i = 0; i < 5; i++) segs.push(fx.line(this, i < S.length ? S[i][0] : C, i < S.length ? S[i][1] : C, 0.6, fl.col, 1.4, 99, H, 0.3));
    this.act = { k: "cage", t: 0, step() {
      const tt = this.t, live = tt > 1.4, e = Math.min(1, Math.max(0, (tt - 1.4) / 3.2)), h = h0 + (h1 - h0) * e * e * (3 - 2 * e);
      build(h);
      for (let i = 0; i < segs.length; i++) if (i < S.length) fx.setLine(segs[i], S[i][0], S[i][1], live ? 0.9 : 0.6, H);
      if (live) for (const o of self.c.actors) { if (!self._ok(o)) continue;
        if (o.pos.y - C.y > H) continue;
        for (const [p, q] of S) if (segDist2D(o.pos, p, q) < 1.4 + (o.radius || 1)) { self._tick(o, 14, 0.35); break; }
      }
      return tt < 5.2;
    }, end() { for (const s of segs) fx.release(s); void A; void B; } };
  }
  // ── 급강하 폭격: 땅에 경고 선 → 출발점으로 올라갔다가 선을 따라 낮게 훑으며 폭탄 ──
  _dive(t, fl, mid) {
    const T = this.T, a = this.a, fx = this.fx, self = this, c = this.c;
    if (!T || !t) return;
    const tg = t.pos.clone(); tg.y = this._gy(tg);
    const dir = _v.copy(tg).sub(a.pos).setY(0); if (dir.lengthSq() < 1) dir.set(1, 0, 0); dir.normalize();
    const L = mid ? 110 : 140, s0 = tg.clone().addScaledVector(dir, -L * 0.45), s1 = tg.clone().addScaledVector(dir, L * 0.55);
    s0.y = this._gy(s0); s1.y = this._gy(s1);
    const ln = fx.line(this, _w.copy(s0).setY(s0.y + 0.3), _u.copy(s1).setY(s1.y + 0.3), 12, fl.col, 1.6, 99, 3, 0.42);
    const up = s0.clone(); up.y += 34; const cur = new V3(), hit = new Set();
    T.goto = up; T.gotoSp = 60;
    this.act = { k: "dive", t: 0, bomb: 0, step(dt) {
      const tt = this.t;
      if (tt < 1.6) return true;
      const e = Math.min(1, (tt - 1.6) / (mid ? 1.5 : 1.8));
      cur.lerpVectors(s0, s1, e); cur.y = self._gy(cur) + 9 + Math.sin(e * Math.PI) * -2;
      T.goto = cur; T.gotoSp = 400; T.snap = true;
      if ((this.bomb -= dt) <= 0) { this.bomb = 0.17; _p.copy(a.pos); _p.y = self._gy(_p) + 0.5; c.fx.explosion(_p, 0.8); if (fl.puff) c.fx.puff(_p, fl.puff, 2.6, 1.3, 3); self._hurt(_p, 7, 20, 18); }
      for (const o of self.c.actors) { if (!self._ok(o)) continue; if (!hit.has(o) && o.pos.distanceTo(a.pos) < (a.radius || 3) + 3) { hit.add(o); c.damage(o, 26, a, o.pos); } }
      return e < 1;
    }, end() { fx.release(ln); } };
  }
  // ── 드론 발진: 격납구가 밝아진 뒤 차례로 출격 (살아 있는 부하 8기까지) ──
  _carrier(t, fl, mid) {
    const a = this.a, c = this.c, self = this, n = mid ? 2 : 2 + (this.ph || 1);
    this.fx.orb(this, this.T ? this.T.M.body : a.pos, _v.set(0, this.T ? -(this.T.M.H * 0.4) : -2, 0), 2.6, fl.col, 1.0, 0.8);
    this.act = { k: "carrier", t: 0, n: 0, step() {
      if (this.t < 1.0) return true;
      let alive = 0; for (const e of self.extras) if (e.alive) alive++;
      if (this.n >= n || alive >= 8) return false;
      if (this.t < 1.0 + this.n * 0.35) return true;
      this.n++;
      const p = _v.copy(a.pos).add(_w.set((Math.random() - 0.5) * 6, -2, (Math.random() - 0.5) * 6)).clone();
      if (p.y < self._gy(p) + 6) p.y = self._gy(p) + 6;
      const b = c.spawnBot({ kind: this.n % 2 ? "kamikaze" : "grunt", team: 1, pos: p, temp: true, name: "발진 드론" });
      if (b) { b.ai.home = self.center; self.extras.push(b); c.fx.ring(p, fl.col, 4, 0.5); }
      return true;
    } };
  }
  // ── 땅 균열: 보스 발밑에서 뻗는 경고 선(1.5초) → 균열이 바깥으로 달려 나가며 솟는다 (낮게 있으면 맞는다) ──
  _fissure(t, fl, mid) {
    const a = this.a, fx = this.fx, self = this, c = this.c, T = this.T;
    const n = Math.max(2, 3 + (this.ph >= 2 ? 1 : 0) + (this.ph === 3 ? 1 : 0) - (mid ? 1 : 0)), L = mid ? 60 : 78, W = fl.big ? 9 : 6, low = fl.big ? 18 : 14;
    const o0 = this._pos().clone(); o0.y = this._gy(o0);
    const base = t ? Math.atan2(t.pos.x - o0.x, t.pos.z - o0.z) : Math.random() * 6.28, spread = 0.55;
    const lines = [];
    for (let i = 0; i < n; i++) {
      const ang = base + (i - (n - 1) / 2) * spread, d = new V3(Math.sin(ang), 0, Math.cos(ang)), e = o0.clone().addScaledVector(d, L); e.y = this._gy(e);
      lines.push({ d, e, s: fx.line(this, _v.copy(o0).setY(o0.y + 0.2), _w.copy(e).setY(e.y + 0.2), W, fl.col, 1.5, fl.linger ? 1.2 + fl.linger : 1.2, 2.2, 0.45), hit: new Set() });
    }
    if (T) T.liftT = 1;
    this.act = { k: "fissure", t: 0, step() {
      const tt = this.t;
      if (tt < 1.5) return true;
      if (T) T.liftT = 0;
      if (!this.stomp) { this.stomp = true; c.fx.ring(_v.copy(o0).setY(o0.y + 0.5), fl.col, 10, 0.5); c._blast(o0, 1.5); self.m.s.game.sound.play("explode"); }
      const front = Math.min(L, (tt - 1.5) * 75), lingerOn = fl.linger && tt < 1.5 + 1.2 + fl.linger;
      for (const ln of lines) {
        if (front < L && Math.random() < 0.7) { _p.copy(o0).addScaledVector(ln.d, front); _p.y = self._gy(_p) + 0.5; c.fx.puff(_p, fl.puff || 0x9a8a78, fl.big ? 3.4 : 2.4, 1.1, 2); if (Math.random() < 0.4) c.fx.burst(_p, fl.col, 6, 6, 0.5, 0.4, 8); }
        for (const o of self.c.actors) { if (!self._ok(o)) continue;
          const gy = self._gy(o.pos); if (o.pos.y - gy > low) continue;
          _v.copy(o.pos).sub(o0); const along = _v.x * ln.d.x + _v.z * ln.d.z; if (along < 0 || along > front) continue;
          const side = Math.abs(_v.x * ln.d.z - _v.z * ln.d.x); if (side > W / 2 + (o.radius || 1)) continue;
          if (!ln.hit.has(o)) { ln.hit.add(o); self.c.damage(o, 28, a, o.pos); }
          else if (lingerOn) self._tick(o, 7, 0.5);
        }
      }
      return tt < 1.5 + (fl.linger ? 1.2 + fl.linger : 1.4);
    } };
  }
  // ── 위상 도약 / 잠행: 도착 자리에 경고 원(1.2초) → 사라졌다가(작아지며·땅속으로) 그 자리에서 솟는다 ──
  _blink(t, fl, mid) {
    const T = this.T, a = this.a, fx = this.fx, self = this, c = this.c;
    if (!T) return;
    const idx = this._anchorAway(), dst = this.anchors[idx].clone();
    if (this.type !== "ground") dst.y = this._gy(dst) + (this.type === "ship" ? T.alt : T.alt);
    const R = (a.radius || 4) * 1.6 + 4, gp = _v.set(dst.x, this._gy(dst) + 0.3, dst.z).clone();
    fx.circle(this, gp, R, fl.col, 1.3, 0.4, 10, 0.45);
    T.sinkT = 1;
    this.act = { k: "blink", t: 0, step() {
      if (this.t < 0.4 && fl.puff && self.type === "ground" && Math.random() < 0.6) c.fx.puff(_p.copy(a.pos).setY(self._gy(a.pos) + 0.5), fl.puff, 3, 1.2, 4);
      if (this.t < 1.3) return true;
      if (!this.moved) {
        this.moved = true; self._place(dst); self.ai = idx; T.sinkT = 0; T.sink = Math.min(T.sink, 1);
        c.fx.ring(gp, fl.col, R, 0.6);
        if (self.type === "ground") { c.fx.explosion(gp, 1.4); if (fl.puff) for (let i = 0; i < 6; i++) c.fx.puff(gp, fl.puff, 3.5, 1.4, 6); self._hurt(gp, R, 30, 16); }
        else self._hurt3(_p.copy(dst), R, 22);
      }
      return this.t < 2.0;
    }, end() { T.sinkT = 0; } };
    void mid;
  }
  // ── 충격파 고리: 충전(1.1초) 뒤 바닥을 따라 퍼진다. 7m 위로 떠 있으면 피한다 (3단계는 두 겹) ──
  _wave(t, fl, mid) {
    const a = this.a, fx = this.fx, self = this, o0 = this._pos().clone(); o0.y = this._gy(o0) + 0.2;
    const nW = this.ph === 3 && !mid ? 2 : 1, MAX = mid ? 70 : 88, H = 7, rings = [];
    fx.circle(this, o0, (a.radius || 4) + 4, fl.col, 1.1, 0, H, 0.5);
    if (this.T) this.T.liftT = 1;
    this.act = { k: "wave", t: 0, step() {
      const tt = this.t;
      if (tt < 1.1) return true;
      if (self.T) self.T.liftT = 0;
      for (let i = 0; i < nW; i++) {
        const t0 = 1.1 + i * 1.3; if (tt < t0) continue;
        if (!rings[i]) { rings[i] = { s: fx.circle(self, o0, 4, fl.col, 0.05, 99, H, 0.55), hit: new Set() }; self.c._blast(o0, 1.2); }
        const r = 4 + (tt - t0) * 24, R = rings[i];
        if (r > MAX) { fx.release(R.s); continue; }
        fx.resizeCircle(R.s, r, H);
        if (Math.random() < 0.5) { const an = Math.random() * 6.283; _p.set(o0.x + Math.sin(an) * r, 0, o0.z + Math.cos(an) * r); _p.y = self._gy(_p) + 0.5; self.c.fx.puff(_p, fl.puff || 0xc8b8a0, 2.2, 0.9, 1.5); }
        for (const o of self.c.actors) { if (!self._ok(o)) continue;
          if (R.hit.has(o)) continue;
          const d = Math.hypot(o.pos.x - o0.x, o.pos.z - o0.z); if (Math.abs(d - r) > 2.5 + (o.radius || 1)) continue;
          if (o.pos.y - self._gy(o.pos) > H) continue;
          R.hit.add(o); self.c.damage(o, 24, a, o.pos);
        }
      }
      return tt < 1.1 + (nW - 1) * 1.3 + MAX / 24 + 0.1;
    }, end() { for (const R of rings) if (R) fx.release(R.s); } };
  }
  // ── 곡사 투척: 떨어질 자리마다 경고 원, 포탄이 포물선을 그리며 날아가 그 원에 떨어진다 ──
  _lob(t, fl, mid) {
    const a = this.a, fx = this.fx, self = this, c = this.c, n = (mid ? 4 : 5) + ((this.ph || 1) - 1) * 2;
    const base = t ? t.pos : this.center;
    this.fx.orb(this, this._muz(), _v.set(0, 0, 0), (a.radius || 3) * 0.35 + 1, fl.col, 0.6, 0);
    if (this.T) this.T.liftT = 0.5;
    this.act = { k: "lob", t: 0, n: 0, step() {
      if (this.t < 0.6) return true;
      if (this.n >= n) return false;
      if (this.t < 0.6 + this.n * 0.14) return true;
      const i = this.n++, spot = new V3(base.x + (i ? (Math.random() - 0.5) * 44 : 0), 0, base.z + (i ? (Math.random() - 0.5) * 44 : 0));
      spot.y = self._gy(spot) + 0.3;
      const from = self.T ? (self.T.M.muzzle.updateWorldMatrix(true, false), _v.setFromMatrixPosition(self.T.M.muzzle.matrixWorld)) : _v.copy(a.pos).setY(a.pos.y + 3);
      const TT = 1.5 + Math.random() * 0.5, vel = _w.set((spot.x - from.x) / TT, (spot.y - from.y + 0.5 * G_LOB * TT * TT) / TT, (spot.z - from.z) / TT);
      fx.circle(self, spot, 7, fl.col, TT, 0, 3, 0.45);
      fx.proj(self, from, vel, { kind: fl.proj || "orb", color: fl.col, size: fl.size || 1.2, grav: G_LOB, life: TT + 1, spin: 2, ground: true, onEnd: (p) => self._boom(p, 7, 24, fl.col) });
      return true;
    }, end() { if (self.T) self.T.liftT = 0; } };
  }
  // ── 빛기둥: 경고 원(1.6초, 높은 벽) → 하늘에서 기둥이 내려와 잠깐 머물다 서서히 사라진다 ──
  _column(t, fl, mid) {
    const fx = this.fx, self = this, c = this.c, n = (mid ? 3 : 4) + ((this.ph || 1) - 1), base = t ? t.pos : this.center, R = 6.5;
    const spots = [];
    for (let i = 0; i < n; i++) { const p = new V3(base.x + (i ? (Math.random() - 0.5) * 40 : 0), 0, base.z + (i ? (Math.random() - 0.5) * 40 : 0)); p.y = this._gy(p) + 0.3; spots.push({ p, at: 1.6 + i * 0.28, done: false }); fx.circle(this, p, R, fl.col, 1.6 + i * 0.28, 0, 30, 0.42); }
    this.act = { k: "column", t: 0, step() {
      for (const s of spots) if (!s.done && this.t >= s.at) {
        s.done = true;
        fx.beam(self, _v.copy(s.p).setY(s.p.y + 130), _w.set(0, -1, 0), 130, R * 0.55, fl.col, 0.18, 0.5, 0.75);
        c.fx.ring(s.p, fl.col, R * 1.6, 0.6); c.fx.burst(s.p, fl.col, 18, 9, 0.6, 0.5, 4);
        for (const o of self.c.actors) { if (!self._ok(o)) continue; if (Math.hypot(o.pos.x - s.p.x, o.pos.z - s.p.z) < R + (o.radius || 1) && o.pos.y < s.p.y + 130) self.c.damage(o, 30, self.a, o.pos); }
        c.snd.playAt ? c.snd.playAt("explode", s.p, self.m.s.camera, 0.4) : 0;
      }
      return spots.some((s) => !s.done) || this.t < spots[spots.length - 1].at + 0.6;
    } };
  }
  // ── 잔류 구름: 보스에게서 피어나 표적 쪽으로 천천히 흐른다 (안에 있으면 조금씩 피해) ──
  _cloud(t, fl, mid) {
    const a = this.a, n = (mid ? 2 : 3) + (this.ph === 3 ? 1 : 0);
    for (let i = 0; i < n; i++) {
      const p = a.pos.clone().add(_w.set((Math.random() - 0.5) * 10, (Math.random() - 0.5) * 4, (Math.random() - 0.5) * 10));
      const goal = t ? t.pos.clone().add(_u.set((Math.random() - 0.5) * 30, (Math.random() - 0.5) * 8, (Math.random() - 0.5) * 30)) : this.center.clone().setY(a.pos.y);
      const s = this.fx.orb(this, p, _v.set(0, 0, 0), 9, fl.col, 1.6, 8, 0.28);
      this.clouds.push({ p, goal, s, t: 0, life: 9.6, col: fl.col, puff: fl.puff || fl.col });
    }
  }
  _cloudTick(dt) {
    for (let i = this.clouds.length - 1; i >= 0; i--) {
      const cl = this.clouds[i]; cl.t += dt;
      if (cl.t > cl.life || !cl.s.on || cl.s.owner !== this) { this.clouds.splice(i, 1); continue; }
      _v.copy(cl.goal).sub(cl.p); const d = _v.length(); if (d > 1) cl.p.addScaledVector(_v, Math.min(1, 4 * dt / d));
      if (Math.random() < dt * 3) this.c.fx.smoke(cl.p, 2.5, 2, 0.2, 5);
      if (cl.t < 1.2 || cl.t > cl.life - 0.6) continue;
      for (const o of this.c.actors) { if (!this._ok(o)) continue; if (o.pos.distanceTo(cl.p) < 8.5 + (o.radius || 1)) this._tick(o, 6, 0.45); }
    }
  }

  _shellTick(dt) {
    for (let i = this.shells.length - 1; i >= 0; i--) {
      const s = this.shells[i]; s.t -= dt;
      if (s.t <= 0) { this.shells.splice(i, 1); this.c.fx.explosion(s.p, 1.3); this.c.snd.playAt ? this.c.snd.playAt("explode", s.p, this.m.s.camera, 0.6) : 0; this._hurt(s.p, 9, 30); }
    }
  }
  // 실드: 보스는 무적, 둘레에 발생기 3개. 다 부수면 꺼진다
  _shieldOn() {
    this.shieldDone = true;
    const a = this.a, c = this.c;
    a.invulnerable = true; this._say("shield");
    this.m.s.hud.toast(`${a.name} 실드 전개 — 실드 발생기 3개를 부수세요!`, "#5ab4ff", 2.6, 26);
    const r = (a.radius || 4) * 2.2 + 6;
    this.bubble = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 14), new THREE.MeshBasicMaterial({ color: 0x5ab4ff, transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    this.w.scene.add(this.bubble);
    for (let i = 0; i < 3; i++) {
      const ang = (i / 3) * Math.PI * 2, x = this.center.x + Math.cos(ang) * 32, z = this.center.z + Math.sin(ang) * 32;
      const g = c.spawnTurret(x, z, 1, { name: "실드 발생기" });
      g.hp = g.maxHp = 260; g.shieldGen = true;
      this.gens.push(g);
    }
  }
  _shieldTick() {
    const a = this.a;
    if (this.bubble) { this.bubble.position.copy(a.pos); this.bubble.material.opacity = 0.15 + 0.05 * Math.sin(this.m.s.time * 2.4); }   // 느린 맥동 (주기 2.6초)
    if (this.gens.every((g) => !g.alive)) {
      this.gens = []; a.invulnerable = false;
      if (this.bubble) { this.w.scene.remove(this.bubble); this.bubble.geometry.dispose(); this.bubble.material.dispose(); this.bubble = null; }
      this.m.s.hud.toast("실드 해제 — 지금이 기회!", "#35ff7a", 2, 26); this.m.s.game.sound.play("lap");
    }
  }
  objective() { const g = this.gens.find((x) => x.alive); return g || null; }
  _cleanup() {
    if (this.cleaned) return;
    this.cleaned = true;
    if (!this.a.alive) this._line("down"); else clearLines();   // 격파: 마지막 한 줄 · 판 종료(살아 있는 채 정리): 자막 지우기
    if (this.bubble) { this.w.scene.remove(this.bubble); this.bubble = null; }
    for (const g of this.gens) if (g.alive) this.c.kill(g, null);
    for (const d of this.decoys) { this.c.removeActor(d.a); this.w.scene.remove(d.m); }
    this.decoys = []; this.clouds = [];
    if (this.T) this.T.cleanup(); if (this.D) this.D.cleanup();
    this.fx.releaseAll(this);
    this.gens = []; this.shells = []; this.act = null;
  }
}

// 점 p 에서 (o, 방향 d(단위), 길이 L) 선분까지 거리
function segDist(p, o, d, L) { _u.copy(p).sub(o); const t = Math.max(0, Math.min(L, _u.dot(d))); return _u.addScaledVector(d, -t).length(); }
function segDist2D(p, a, b) { const dx = b.x - a.x, dz = b.z - a.z, L2 = dx * dx + dz * dz || 1; const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / L2)); return Math.hypot(p.x - (a.x + dx * t), p.z - (a.z + dz * t)); }
function turnTo(cur, want, max) { let d = want - cur; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return cur + Math.max(-max, Math.min(max, d)); }
export { DEFS };
