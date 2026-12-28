// 보스 두뇌: 유닛·드론 보스 위에 얹는 이동·패턴·기믹 (돌파 작전)
//  이동: 교전 구역 안의 거점 4곳을 돌며 자리를 바꾼다. 지상 보스는 직접 옮겨 지형·건물에 끼지 않는다
//  패턴(기존): barrage 원형 미사일 일제 사격 · sweep 레이저 휩쓸기 · slam 충격파(낮게 날면 맞는다) · rain 포격 비(경고 원)
//        summon 부하 소환 · charge 돌진 · shield 실드 발생기 기믹(체력 50%, 발생기를 다 부숴야 실드가 꺼진다)
//  패턴(추가): mines 유도 기뢰 · fan 회전 광선 부채 · gravity 인력장 · clones 분신 · cage 레이저 격자 · dive 급강하 폭격
//        carrier 드론 발진 · fissure 땅 균열 · blink 위상 도약(지상은 잠행) · wave 퍼지는 충격파 · lob 곡사 투척 · column 빛기둥 · cloud 잔류 구름
//  모든 공격은 미리 보인다(텔레그래프): 충전 구 · 경고 원 · 경고 선 · 옅은 예고 광선 — 서서히 짙어진다. 깜박임·화면 번쩍임 없음
//  테마: 맵마다 보스 모습·패턴 맛(이름·색·투사체)·움직임이 다르다 (bossdefs.js). 일반·중간 보스는 테마 보스로 갈아입기도 한다
//  체력 단계: 66% 아래 2단계(형태 변화·약점 노출, 패턴이 잦아진다), 33% 아래 3단계(더 빠르게). 등장·단계·격파 때 보스 대사 자막(bosslines.js)
//  실내 패턴: drop 천장 낙하(천장 거미) · web 고압선 그물(천장 아래 격자) · bore 굴착 돌진(벽까지 곧게) — 실내 보스는 방 높이·폭에 맞춰 줄인다
//  공정한 사선: 표적이 보이지 않으면 공격 패턴을 시작하지 않는다(소환만 예외). 범위 공격도 벽·천장 너머로는 맞지 않는다(_reach)
import * as THREE from "../../vendor/three.module.min.js";
import { BossFx } from "./bossfx.js";
import { chooseDef, ThemedBoss, FinalDress, themeFor, compatible, DEFS, indoorTheme, indoorSpace } from "./bossdefs.js";
import { shieldSkin } from "../shieldskin.js";   // 장갑에 붙는 보호판
import { seen } from "../fairfire.js";
import { linesFor, sayLine, clearLines } from "./bosslines.js";
import { PATTERNS, PAT_BASE, PAT_HOLD, OVERLAY } from "./bosspatterns.js";
import { BossZones } from "../hitzones.js";   // 몸 부위: 쌓인 피해로 부서지고 움직임·패턴이 바뀐다
import { BossRig, Evolve } from "./bossparts.js";   // 보스 장치 (코어 노출) — 장치를 부수면 방어가 풀리고 코어가 드러난다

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
  web: { name: "그물 격자 — 틈으로 빠져나가라!", col: 0x5af0ff }, drop: { name: "천장 낙하 — 빛 원 밖으로!", col: 0xffb030 }, bore: { name: "굴착 돌진 — 옆으로 비켜라!", col: 0xffb030, puff: 0x8a7a68 },
};
Object.assign(BASE, PAT_BASE);   // 3차 패턴 10종 (bosspatterns.js): rail · tail · downdraft · split · wall · grab · pods · tdash · carpet · ringsaw
// 저지: 큰 공격을 하는 동안 집중 사격으로 막대를 채우면 공격이 끊기고 잠시 무방비가 된다 (몸으로 들이받는 공격·소환은 끊지 못한다)
const BREAKABLE = new Set(["zones", "march", "barrage", "sweep", "slam", "rain", "fan", "gravity", "wave", "lob", "column", "rail", "quad", "gyre", "tail", "spiral", "meteor", "cross", "bloom", "carpet", "pods", "fissure"]);
const BRK_CD = 13, BRK_STAG = 2.6;
const FREE = new Set(["summon", "carrier"]);   // 표적이 안 보여도 시작하는 패턴 (부하 소환)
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
    this.G = o.def && DEFS[o.def] && DEFS[o.def].grid ? DEFS[o.def] : null;   // 방어망 코어 (모델 없음: 코어 + 연결된 벽면 포탑)
    this.links = o.links || null; this.linkM = [];
    // 체력: 단계마다 변신하며 오래 버틴다. 첫 작전과 업그레이드 없이는 버거운 뒤쪽·상위 난이도는 덜 불린다
    { const n = (mode.op && mode.op.n) || 1, tr = (mode.tier && mode.tier.id) || "normal", k = 1 + (0.5 * (n <= 2 ? 0.6 : n > 20 ? 0.75 : 1) * (tr === "hell" ? 0.45 : tr === "hard" ? 0.5 : 1)); a.maxHp = Math.round(a.maxHp * k); a.hp = a.maxHp; }
    // 테마 보스로 갈아입기 (일반·중간 보스) · 최종 보스는 테마 장갑만
    let dk = null; if (!this.G) try { dk = chooseDef(mode, a, type); } catch (e) { dk = null; }
    this.T = dk ? new ThemedBoss(this, dk) : null;
    this.D = !this.T && !this.G && a.stBoss && a.unit ? new FinalDress(this) : null;
    this.dis = new Set(); if (!this.G) a.hz = new BossZones(this);
    this.evo = new Evolve(this);   // 단계가 오를 때 몸에 돋는 무장
    this.rig = new BossRig(this);   // 장치 2~4개 (원형마다 다르다). 방어망 코어는 연결된 벽면 포탑이 장치 역할
    this.indoor = !!(this.T && this.T.indoor) || !!this.G;
    if (this.T && this.T.indoor) this.th = this.T.th;
    else if (this.G) { const it = indoorTheme(this.th); this.th = Object.assign({}, this.th, { skin: it.skin, fl: it.fl, sig: [] }); }
    const sc = this.T ? 1 + this.T.S * 1.6 : (a.unit && a.unit.group.scale.x) || 1;
    let R = o.R || (type === "ship" ? 55 : type === "air" ? 45 : Math.min(32 + sc * 9, 95));   // 큰 보스일수록 넓게 움직인다
    if (this.indoor) { const sp = indoorSpace(this.w, this.center.x, this.center.z); R = Math.min(R, sp ? Math.max(6, sp.w * 0.32) : 20); }
    this.R0 = R;
    this.anchors = this._anchors(this.center, R);
    // 넓은 전장: 야외 보스는 가까운 거점 4곳 말고도 전장 바깥쪽 거점까지 크게 옮겨 다닌다
    this.wide = !this.indoor && !(this.m.st && this.m.st.surf && type === "ground"); this.wideR = this.stage ? 165 : 115; this.farI = 0;
    this.far = this.wide ? this._farAnchors(this.center) : [];
    this.reachC = new Map();
    a.onRelocate = (p) => { this.center.set(p.x, this.center.y, p.z); this.anchors = this._anchors(this.center, Math.max(6, this.R0 * 0.6)); this.anchors0 = null; this.lureI = -1; this.far = this.wide ? this._farAnchors(this.center) : []; this.farGoal = null; };   // 갇혀서 옮겨지면 거점도 그 둘레로
    this.ai = 0; this.moveT = 3; this.patT = 4;
    this.sets = this._sets();
    this.seq = this.sets[0];
    this.pi = 0; this.act = null; this.shieldDone = !this.stage || this.rig.roles.length > 0 || !!this.G; this.warn = null; this.warnT = 0; this.gens = []; this.shells = [];   // 옛 실드 발생기 기믹은 장치(BossRig)가 대신한다
    this.decoys = []; this.clouds = []; this.hitT = new Map(); this.flc = {};
    this.lastPos = this._pos().clone(); this.stuckT = 0; this.lureI = -1; this.anchors0 = null;
    this.goal = new V3();
    // 대사: 등장(컷신이 끝난 뒤) · 2단계 · 3단계 · 격파 — 보스당 각각 한 번
    this.brk = null; this.brkCd = 5; this.brkOpen = 0; this.brkN = 0; this.fireW = 0; this.fireT = 0; this.fireP = 0;   // fireP: 요즘 화력(초당) — 막대 크기를 그 사람 화력에 맞춘다
    a.breakHit = (n) => { this.fireW += n; if (this.brk) this.brk.v += n; };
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
  // 거점 4곳: 지상 보스는 평평하고 빈 바닥. 실내는 가운데에서 보이고(벽 너머 방이 아니고) 그 몸이 들어갈 공간이 있는 곳만
  _anchors(C, R) {
    const type = this.type, T = this.T, col = this.w.col, out = [];
    const need = T ? Math.max(8, T.M.foot || T.M.R) : 8;
    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2 + 0.4, x = C.x + Math.cos(ang) * R, z = C.z + Math.sin(ang) * R;
      let p = type === "ground" && this.c.units ? this.c.units.groundSpot(x, z, this.indoor ? Math.min(25, R) : 25, this.indoor ? Math.min(need, 5) : need).clone() : new V3(x, this.w.h(x, z), z);
      if (this.indoor) {
        const up = T ? Math.min(T.M.H * 0.5, 4) + 1 : 3;
        _v.set(C.x, this.w.h(C.x, C.z) + up, C.z); _w.set(p.x, p.y + up, p.z);
        if (!col.visible(_v, _w, 1.5, this.a.unit || null) || !this._roomFor(p)) p = null;
      }
      if (p) out.push(p);
    }
    while (out.length < 2) out.push(new V3(C.x + (out.length ? 3 : -3), this.w.h(C.x, C.z), C.z));
    while (out.length < 4) out.push(out[out.length % 2].clone());
    return out;
  }
  // 바깥 거점: 둘레 8방향에서 지형 안쪽이고 설 수 있는 곳
  _inMap(p) { const lim = (this.w.size || 300) - 60; return Math.abs(p.x) < lim && Math.abs(p.z) < lim && !this.w.offLand(p.x, p.z) && !(this.w.def.land && !this.w.def.land(p.x, p.z)); }
  _farAnchors(C) {
    const out = [], need = this.T ? Math.max(8, this.T.M.foot || this.T.M.R) : 8;
    for (let i = 0; i < 8; i++) for (const k of [1, 0.75]) {
      const an = (i / 8) * Math.PI * 2 + 0.2, x = C.x + Math.cos(an) * this.wideR * k, z = C.z + Math.sin(an) * this.wideR * k; _w.set(x, 0, z); if (!this._inMap(_w)) continue;
      const p = this.type === "ground" && this.c.units ? this.c.units.groundSpot(x, z, 22, need).clone() : new V3(x, this._gy(_w), z); if (!this._inMap(p) || Math.hypot(p.x - x, p.z - z) > 40) continue;
      out.push(p); break;
    }
    return out;
  }
  // 다음 바깥 거점: 지금 자리에서 멀고, 표적에게서 너무 멀지도 가깝지도 않은 곳
  _pickFar() {
    const t = this._target(), P = this._pos(), L = this.far.filter((p) => { const d = Math.hypot(p.x - P.x, p.z - P.z), q = t ? Math.hypot(p.x - t.pos.x, p.z - t.pos.z) : 80; return d > 60 && q > 35 && q < 190; });
    return L.length ? L[Math.floor(Math.random() * L.length)] : null;
  }
  // 이 자리에 보스 몸이 들어가나 (실내: 천장 높이·폭)
  _roomFor(p) {
    const T = this.T; if (!T) return true;
    const sp = indoorSpace(this.w, p.x, p.z);
    return !sp || (sp.ceil - sp.floor >= T.M.H * 1.25 && sp.w >= T.M.R * 1.6);
  }
  _ceilY(p) { const sp = this.indoor ? indoorSpace(this.w, p.x, p.z) : null; return sp && !sp.sky ? sp.ceil : this._gy(p) + 130; }
  // 범위 공격이 o 에 닿나: 효과 자리 p(조금 띄워)에서 o 까지 벽·천장이 막지 않아야 (대상마다 0.2초 기억)
  _reach(p, o) {
    const now = this.m.s.time, m = this.reachC.get(o);
    if (m && now - m.t < 0.2 && m.p.distanceToSquared(p) < 16) return m.v;
    _p.copy(p); _p.y += 1.2;
    const a = this.a, L = [a.collider, a.collider2], prev = L.map((q) => q && q.off);   // 코어처럼 제 충돌체를 가진 보스는 그것을 빼고
    for (const q of L) if (q) q.off = true;
    const v = this.w.col.visible(_p, o.pos, 1.5, a.unit || null, o.unit || null);
    L.forEach((q, i) => { if (q) q.off = prev[i]; });
    if (m) { m.t = now; m.p.copy(p); m.v = v; } else this.reachC.set(o, { t: now, p: p.clone(), v });
    return v;
  }
  // 보스가 지금 표적을 보나 (몸 가운데 = 맞는 곳에서, 0.25초 기억)
  _sees(t) { return !!t && seen(this.c, this.a, t, this.a.pos, this.a.unit || null, this.m.s.time); }
  // 단계별 패턴 목록: 테마 보스는 정의 + 맵 대표 패턴, 원래 보스는 기존 목록 + 맵 대표 패턴
  //  난이도(m.tier.add — 하드 "cross" · 헬 "cross"+"bloom", bosspatterns.js): 스테이지 보스는 2·3단계(헬은 1단계부터 첫 패턴), 중간 보스는 3단계(헬은 2단계부터)에 끼워 넣는다
  // 보스 단계 경계(체력 비율): 일반 [0.66, 0.33] · 하드 4단계 · 헬 5단계 (중간 보스는 한 단계 적게, 하드 이하는 3단계)
  _th() {
    const tr = this.m.tier, th = (tr && tr.th) || [0.66, 0.33];
    return this.stage ? th : th.length > 3 ? th.slice(0, 3) : th.slice(0, 2);
  }
  _sets() {
    const S = this._sets1(), tr = this.m.tier, ex = ((tr && tr.add2) || []).filter((k) => compatible(k, this.type, !!this.T)), nSub = Math.max(0, this._th().length - 2);
    if (nSub && S.length >= 3 && ex.length) for (let i = 1; i <= nSub; i++) S.push([...new Set(S[2].concat(ex.slice(0, Math.min(ex.length, i))))]);   // 4단계: 3단계 패턴 + 나선 · 5단계: 거기에 유성 낙하
    return S;
  }
  // 전장 전체를 쓰는 공격: 스테이지 보스는 1단계부터, 중간 보스는 2단계부터
  _setsW() {
    const S = this._sets0(); if (this.G || this.indoor || !this.wide) return S;
    const run = compatible("strafe", this.type, !!this.T), W = this.stage ? [["zones"], run ? ["march", "strafe"] : ["march", "zones"], run ? ["strafe", "march", "zones"] : ["march", "zones"]] : [[], ["zones"], [run ? "strafe" : "march"]];
    return S.map((L, i) => { const o = L.filter((k) => !W[i].includes(k)); W[i].forEach((k, j) => o.splice(Math.min(o.length, 1 + j * 2), 0, k)); return o; });
  }
  _sets1() {
    const S = this._setsW(), add = (this.m.tier && this.m.tier.add) || [];
    if (!add.length) return S;
    const hell = add.length > 1, from = this.stage ? 1 : hell ? 1 : 2;
    return S.map((L, i) => { const A = i >= from ? add : this.stage && hell && i === 0 ? add.slice(0, 1) : []; if (!A.length) return L; const o = L.filter((k) => !A.includes(k)); o.splice(Math.min(1, o.length), 0, ...A); return o; });
  }
  _sets0() {
    const T = this.T, sig = (this.th.sig || []).filter((k) => compatible(k, this.type, !!T));
    const uniq = (L) => [...new Set(L)];
    if (this.G) return [this.G.p1, this.G.p2, this.G.p3];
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
      if (!this._reach(p, o)) continue;
      this.c.damage(o, dmg * (1 - (d / r) * 0.6), this.a, p);
    }
  }
  _hurt3(p, r, dmg) {
    for (const o of this.c.actors) {
      if (!o.alive || o.team !== 0 || o.static || o.targetable === false) continue;
      const d = o.pos.distanceTo(p); if (d > r + (o.radius || 1)) continue;
      if (!this._reach(p, o)) continue;
      this.c.damage(o, dmg * (1 - Math.min(1, d / r) * 0.5), this.a, p);
    }
  }
  // 이어지는 피해(광선·격자·구름): 같은 대상은 cd 초에 한 번
  _tick(o, dmg, cd, p, from) {
    const now = this.m.s.time, last = this.hitT.get(o) || -99;
    if (now - last < cd) return;
    if (!this._reach(from || this.a.pos, o)) return;   // 벽 너머로는 닿지 않는다
    this.hitT.set(o, now); this.c.damage(o, dmg, this.a, p || o.pos);
  }
  _boom(p, r, dmg, col, k = 1) { const c = this.c; c.fx.explosion(p, 0.9 * k); c.fx.ring(p, col || 0xffb03a, r, 0.5); c.snd.playAt ? c.snd.playAt("explode", p, this.m.s.camera, 0.5) : 0; this._hurt3(p, r, dmg); }
  _gy(p) { return this.w.flyH ? this.w.flyH(p.x, p.z) : this.w.h(p.x, p.z); }   // 허공 위에서는 가까운 땅 높이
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
    // 단계: 일반 3단계(체력 66%·33%), 하드 4단계 · 헬 5단계(보스 체력 비율은 tier.th). 형태 변화·기존 패턴 강화는 3단계까지(ph), 그 뒤는 sub(속도·패턴·이펙트 강화)
    const f = a.hp / a.maxHp, TH = this._th();
    let st = 1; for (const x of TH) if (f < x) st++;
    if (this.st && st > this.st + 1) st = this.st + 1;
    st = Math.max(st, this.st || 1);   // 회복해도 앞 단계로 돌아가지 않는다
    a.gateHp = st <= TH.length ? Math.max(1, a.maxHp * TH[st - 1] - 1) : 0;   // 이번 단계에서 깎을 수 있는 데까지
    const ph = Math.min(3, st), sub = Math.max(0, st - 3);
    if (st !== this.st) {
      if (this.st && st > this.st) {
        const last = st === TH.length + 1;
        this.m.s.hud.toast(last ? `${a.name} 격노!` : `${a.name} ${st}단계`, "#ff3d4d", 1.8, 26); this.m.s.game.sound.play("warn");
        if (ph > (this.ph || 1)) this._morph(ph); else this._enrage(sub);
        this.rig.newPhase(st); this.evo.grow(st);
      }
      this.st = st; this.sub = sub; this.ph = ph; this.seq = this.sets[sub ? 2 + sub : ph - 1] || this.seq;
    }
    if (this.D) this.D.update(this.m.s.time);
    if (this.links) this._linkTick();
    this._breakTick(dt);
    this.rig.update(dt); this.evo.update(dt); if (a.hz) a.hz.tick(dt);
    // 실드 기믹 (스테이지 보스, 체력 50%)
    if (!this.shieldDone && f < 0.5 && !(this.act && this.act.k === "morph")) this._shieldOn();
    if (this.gens.length) this._shieldTick();
    // 맵 기믹(strikegimmick.js): EMP — 그동안 실드·방어망이 꺼지고 약점이 열린다(받는 피해 +40%) · 휘청임 — 그동안 움직이지도 공격하지도 않는다
    if (this.empT > 0) {
      this.empT -= dt; a.invulnerable = false; if (this.bubble) this.bubble.visible = false;
      if (this.empT <= 0) { this.empT = 0; if (a.armor === this.empUp) a.armor = this.empAr; if (this.bubble) this.bubble.visible = true; if (this.gens.length) a.invulnerable = true; }
    }
    if (this.stagT > 0) { this.stagT -= dt; this.patT = Math.max(this.patT, 0.4); if (Math.random() < dt * 5) c.fx.smoke(_p.copy(a.pos).add(_u.set((Math.random() - 0.5) * (a.radius || 3), (a.radius || 3) * 0.4, (Math.random() - 0.5) * (a.radius || 3))), 1.1, 1.6, 0.14, 1); }
    else this._move(dt);
    this._shellTick(dt);
    this._decoyTick(dt);
    this._cloudTick(dt);
    this._regrowTick(dt);
    // 겹친 가벼운 패턴 (높은 작전·어려움)
    if (this.act2) { this.act2.t += dt; if (this.act2.step(dt) === false) this._endAct2(); }
    // 진행 중인 패턴
    if (this.act) { this.act.t += dt; if (this.act.step(dt) === false) this._endAct(); return; }
    if ((this.patT -= dt) > 0) return;
    const k = this._next();
    if (!FREE.has(k) && !this._sees(this._target())) { this.patT = 0.6; return; }   // 공정한 사선: 보이지 않으면 기다린다 (그동안 거점을 옮긴다)
    this.pi++;
    const opN = (this.m.op && this.m.op.n) || 1;
    this.patT = (ph === 3 ? 3.2 : ph === 2 ? 4.6 : 6.2) * (this.stage ? 1 : 1.25) * this.rig.patK() * (1 - 0.05 * this.rig.st) * (1 - Math.min(0.2, (opN - 1) * 0.015)) * ((this.m.tier && this.m.tier.pat) || 1) * (1 - 0.1 * (this.sub || 0)) * (this.slowK || 1);   // 뒤 작전일수록 조금 잦게 · 난이도(하드·헬): 공격 간격 단축
    this._start(k);
    if (this.act && BREAKABLE.has(this.act.k) && this.brkCd <= 0 && !(this.rig.ex > 0)) this.brk = { v: 0, need: Math.max(170, Math.min(1100, this.fireP * (this.stage ? 2.1 : 1.7))), act: this.act };
    this._combo(k);
  }
  _breakTick(dt) {
    if ((this.fireT += dt) >= 1) { this.fireP = Math.max(this.fireP * 0.985, this.fireW / this.fireT); this.fireT = this.fireW = 0; }
    if (this.brkCd > 0) this.brkCd -= dt;
    if (this.brkOpen > 0) this.brkOpen -= dt;
    const B = this.brk; this.a.brkHud = B ? Math.min(1, B.v / B.need) : 0; this.a.brkOn = !!B;
    if (!B) return;
    if (this.act !== B.act) { this.brk = null; this.brkCd = 3; return; }   // 못 끊었다: 곧 다시 기회가 온다
    if (B.v < B.need) return;
    this.brk = null; this.brkCd = BRK_CD; this.brkOpen = BRK_STAG; this.brkN++;
    this.gimStagger(BRK_STAG);
    this.c.fx.ring(this.a.pos, 0xffd27a, (this.a.radius || 4) * 2, 0.7);
    this.m.s.hud.toast("공격 저지! 지금 몰아쳐라", "#ffd27a", 1.6, 24); this.m.s.game.sound.play("lap");
  }
  // 다음 패턴: 부서진 부위에 묶인 패턴은 건너뛴다 (모두 막히면 기본 사격 휩쓸기)
  // 부위를 잃으면: lose 패턴을 버리고 gain 가운데 이 차체가 쓸 수 있는 것을 모든 단계에 끼운다 (못 쓰게 된 것만큼 다른 공격으로 바꾼다)
  adapt(lose, gain) {
    for (const k of lose) this.dis.add(k);
    if (this.act && this.dis.has(this.act.k)) this._endAct();
    if (this.act2 && this.dis.has(this.act2.k)) this._endAct2();
    const P = this.T && this.T.P, ok = (q) => !this.dis.has(q) && (!P || P.has(q)) && compatible(q, this.type, !!this.T), k = gain.find((q) => ok(q) && !this.seq.includes(q)) || gain.find(ok);
    if (k) for (const L of this.sets) if (!L.includes(k)) L.splice(Math.min(1, L.length), 0, k);
  }
  stagger(t) { if (this.act && this.act.k !== "morph") this._endAct(); this.stagT = Math.max(this.stagT || 0, t); }
  _next() {
    const L = this.seq, P = this.T && this.T.P;
    for (let i = 0; i < L.length; i++) { const k = L[(this.pi + i) % L.length]; if ((!P || P.has(k)) && !this.dis.has(k)) { this.pi += i; return k; } }
    return "sweep";
  }
  // 패턴 겹치기: 작전 4부터, 뒤 작전·어려움·3단계일수록 자주 — 큰 패턴과 함께 가벼운 패턴 하나(보스를 옮기지 않는 것)를 동시에
  _comboK() {
    const op = this.m.op || {}, n = op.n || 1, hard = op.diff === "hard" || ((this.m.s.cfg || {}).difficulty === "hard");
    const tc = (this.m.tier && this.m.tier.combo) || 0;   // 난이도(하드·헬): 패턴 겹치기가 잦아진다 (미션 1~3 에서도 조금)
    if (!this.T) return 0;
    if (n <= 3) return tc * (this.stage ? 0.6 : 0.3) + (this.stage && this.ph === 3 ? 0.12 : 0);
    let k = ((Math.min(n, 18) - 3) / 12) * 0.5 + (hard ? 0.12 : 0) + (this.ph === 3 ? 0.28 : this.ph === 2 ? 0.14 : 0) + tc + 0.08 * (this.sub || 0);
    if (!this.stage) k *= 0.5;
    return Math.min(0.7, k);
  }
  _combo(k) {
    if (this.act2 || !this.act || Math.random() >= this._comboK()) return;
    const all = new Set(this.sets.flat()), P = this.T && this.T.P;
    const L = OVERLAY.filter((q) => q !== k && all.has(q) && (!P || P.has(q)) && !this.dis.has(q) && compatible(q, this.type, !!this.T));
    if (!L.length) return;
    const k2 = L[Math.floor(Math.random() * L.length)], keep = this.act, w0 = this.warn, wt = this.warnT;
    this.act = null;
    this._start(k2);
    this.act2 = this.act; this.act = keep; this.warn = w0; this.warnT = wt;
  }
  _endAct2() { const A = this.act2; this.act2 = null; if (A && A.end) A.end(); }
  _endAct() { const A = this.act; this.act = null; if (A && A.end) A.end(); if (this.T) { this.T.liftT = 0; this.T.goto = null; this.T.snap = false; } }

  // 형태 변화: 잠깐 공격을 멈추고(2.4초, 그동안 맞지 않는다) 장갑을 떨구고 부품을 펼친다. 증기가 피어오른다
  _morph(ph) {
    if (this.act) this._endAct();
    if (this.act2) this._endAct2();
    if (this.T) this.T.phase(ph); if (this.D) this.D.phase(ph);
    this._line(ph === 3 ? "ph3" : "ph2");
    const c = this.c, a = this.a, self = this, col = this.th.skin.glow;
    this.fx.orb(this, this._muz(), _v.set(0, 0, 0), (a.radius || 4) * 0.9, col, 1.6, 0.1, 0.35);
    this.act = { k: "morph", t: 0, step() {
      if (Math.random() < 0.25) c.fx.smoke(_p.copy(a.pos).add(_u.set((Math.random() - 0.5) * a.radius, Math.random() * a.radius * 0.6, (Math.random() - 0.5) * a.radius)), 1.2, 2, 0.12, 1);
      return this.t < 2.4;
    }, end() { self.patT = Math.min(self.patT, 1.2); } };
  }

  // 4·5단계: 모습은 3단계 그대로, 잠깐 멈추고 고리가 퍼지며 더 빨라지고 공격이 거세진다
  _enrage(sub) {
    this._morph(3);
    const T = this.T, a = this.a;
    if (T) T.spdK = (T.spdK || 1) * 1.12;
    this.c.fx.ring(_p.copy(a.pos), this.th.skin.glow, (a.radius || 4) * 2.2, 0.9);
  }

  // 이동: 거점을 차례로 (돌진·급강하 중에는 패턴이 직접 옮긴다)
  _move(dt) {
    const a = this.a, u = a.unit;
    if ((this.moveT -= dt) <= 0) { this.moveT = this.ph === 3 ? 6 : 9; this.ai = (this.ai + 1 + Math.floor(Math.random() * 2)) % this.anchors.length; this._lure();
      this.farGoal = this.lureI < 0 && this.far.length && (this.farI++ % 3) !== 2 && this.farT === undefined ? this._pickFar() : null;   // 세 번에 두 번은 전장을 가로질러 옮긴다
      if (this.farGoal) this.moveT += 5; }
    const goal = this.farGoal || this.anchors[this.ai], run = this.farGoal ? 1 : 0;
    if (this.act && (this.act.k === "charge" || this.act.k === "blink" || this.act.k === "dive" || this.act.k === "morph" || this.act.k === "drop" || this.act.k === "bore" || PAT_HOLD.has(this.act.k))) return;
    if (this.type === "ground" && u) {
      const g = u.group; _v.copy(goal).sub(g.position).setY(0);
      const big = this.T ? 1 + this.T.S : g.scale.x, L = _v.length(), sp = (u.type === "titan" ? 4 + big * 0.6 : this.T && this.T.float ? 4.2 : 6.5) * (this.T ? this.T.spdK : 1) * (this.mvK || 1) * (run ? 2.3 : 1) * dt;   // 초거대일수록 보폭이 크다
      if (L > 2) {
        // 한 걸음 앞이 턱(높이 차 3m 넘게)이거나 벽·건물이면 서서 다음 거점으로 (벽·지하 방 위 칸을 뚫고 걷지 않게)
        _v.normalize(); const nx = g.position.x + _v.x * Math.min(sp, L), nz = g.position.z + _v.z * Math.min(sp, L), ny = this.w.h(nx, nz);
        const r = this.T ? Math.min(3, this.T.M.R * 0.4) : Math.min(3, (a.radius || 3) * 0.5), hy = this.T ? Math.min(this.T.M.cy, 4) : 2.5;
        this.w.col.skip = u; const wall = Math.abs(ny - g.position.y) > 3 || (this.w.offLand(nx, nz) && !this.w.offLand(g.position.x, g.position.z)) || !!this.w.col.solidAt(_p.set(nx + _v.x * r, ny + hy, nz + _v.z * r), r); this.w.col.skip = null;
        if (wall) { this.moveT = Math.min(this.moveT, 0.3); this.farGoal = null; }
        else { g.position.set(nx, ny, nz); const yaw = turnTo(g.rotation.y, Math.atan2(-_v.x, -_v.z), dt * (this.T ? 1.2 : 99)); if (u.yaw !== undefined) u.yaw = yaw; g.rotation.y = yaw; }
      }
      if (u.home) u.home.copy(goal);
      if (!u.goal) u.goal = new V3();
      u.goal.copy(goal);
    } else if (u && u.home) {   // 함선: 궤도 중심을 옮긴다
      const dx = goal.x - u.home.x, dz = goal.z - u.home.z, L = Math.hypot(dx, dz), k = run && L > 1 ? Math.min(1, (24 * dt) / L) : Math.min(1, dt * 0.25); u.home.x += dx * k; u.home.z += dz * k;
    } else if (a.ai) { a.ai.home = goal; if (this.T) this.T.dash = run; }
  }
  // 환경 유인: 아직 쓸 수 있는 맵 기믹(무너뜨리는 구조물·연료 탱크·고압선·분출구) 곁으로 다음 거점을 옮긴다 — 보스가 그 곁에 서 있을 때 쏘면 큰 피해
  //  (무너지는 쪽은 쏜 쪽 반대 · 곁에 보스가 있으면 보스 쪽으로 쓰러진다 — strikegimmick _up_fall)
  _lure() {
    if (this.lureI >= 0 && this.anchors0) { this.anchors[this.lureI].copy(this.anchors0[this.lureI]); this.lureI = -1; }
    const G = this.m.gim, t = this._target();
    if (!G || !G.L || !G.L.length || !t || Math.random() > 0.55 || this.rig.exposed) return;
    let best = null, bd = 150;
    for (const g of G.L) {
      const gnd = this.type === "ground";   // 공중·함선 보스는 솟는 불길(연료 탱크·분출구)에만 끌린다
      const ok = g.cat === "fall" ? gnd && g.st === "ready" : g.k === "fuel" ? g.st === "ready" : g.k === "hv" ? gnd && (g.ph === "up" || g.ph === "live") : g.k === "vent";
      if (!ok) continue;
      const d = Math.hypot(g.pos.x - this.a.pos.x, g.pos.z - this.a.pos.z); if (d < bd) { bd = d; best = g; }
    }
    if (!best) return;
    const g = best, p = _p.set(g.pos.x, 0, g.pos.z);
    if (g.k === "hv") p.set((g.A.x + g.B.x) / 2, 0, (g.A.z + g.B.z) / 2);
    else if (g.k !== "vent") { _u.set(g.pos.x - t.pos.x, 0, g.pos.z - t.pos.z); if (_u.lengthSq() < 1) _u.set(0, 0, 1); _u.normalize(); p.addScaledVector(_u, g.cat === "fall" ? g.d.H * 0.5 : 6); }
    if (this.w.def.land && !this.w.def.land(p.x, p.z)) return;
    if (!this.anchors0) this.anchors0 = this.anchors.map((q) => q.clone());
    p.y = this._gy(p);
    this.anchors[this.ai].copy(p); this.lureI = this.ai; this.lureG = g;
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
    if (k === "drop" && !(T && T.def.climb)) k = "slam";                  // 천장 낙하는 천장 거미만
    if (k === "bore" && !(T && this.type === "ground")) k = this.type === "ground" ? "charge" : "sweep";
    this._say(k);
    const t = this._target(), fl = this._fl(k);
    if (k === "barrage") {
      const n = Math.round((this.ph === 3 ? 14 : this.ph === 2 ? 11 : 8) * ((this.m.tier && this.m.tier.dense) || 1) * (1 + 0.15 * (this.sub || 0)));   // 난이도: 탄막 밀도
      fx.orb(this, this._muz(), _v.set(0, 0, 0), (a.radius || 3) * 0.45 + 1, fl.col, 0.85, 0.05);
      this.act = { k, t: 0, n: 0, step() {
        if (this.t < 0.85) return true;
        if (this.n >= n) return false;
        const i = this.n++, ang = (i / n) * Math.PI * 2, from = _v.copy(a.pos).add(_w.set(Math.cos(ang) * 3, 3, Math.sin(ang) * 3));
        const dir = _u.set(Math.cos(ang), self.indoor ? 0.15 : 0.8, Math.sin(ang)).normalize();   // 실내: 천장에 박히지 않게 낮게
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
        const M = T && T.M, arm = M && M.armTip ? M.nextArm(this.n = (this.n || 0) + 1) : -1;
        if (arm >= 0) { for (let i = 0; i < 4; i++) (M.aim[i] || (M.aim[i] = new V3())).copy(d); M.armTip(arm, from); M.kick(arm); }   // 네 팔이 함께 휩쓴다
        c.fireLaser(a, from, d, 8, fl.col, 170);
        return true;
      }, end() { fx.release(pre); if (T && T.M.aim) T.M.aim.fill(null); } };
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
        if (this.indoor && this.w.def.land && !this.w.def.land(p.x, p.z)) { p.x = base.x; p.z = base.z; }
        p.y = this.w.h(p.x, p.z) + 0.4;
        const s = { p, t: 1.4 + i * 0.18 };
        fx.circle(this, p, 9, fl.col, s.t, 0, 4, 0.45);
        this.shells.push(s);
      }
    } else if (k === "summon") {
      for (let i = 0; i < (this.ph === 3 ? 4 : 3); i++) {
        const p = a.pos.clone().add(new V3((Math.random() - 0.5) * 20, 6 + Math.random() * 8, (Math.random() - 0.5) * 20));
        if (this.indoor) { p.x = a.pos.x + (p.x - a.pos.x) * 0.4; p.z = a.pos.z + (p.z - a.pos.z) * 0.4; p.y = Math.min(p.y, this._ceilY(p) - 3); }   // 실내: 천장 아래·가까이
        const b = c.spawnBot({ kind: i % 2 ? "kamikaze" : "grunt", team: 1, pos: p, temp: true, name: "호위 드론" });
        if (b) { b.ai.home = this.center; this.extras.push(b); c.fx.ring(p, 0xff8a3a, 4, 0.4); }
      }
    } else if (k === "charge") {
      const g = a.unit ? a.unit.group : null;
      if (!g || !t) { this.act = null; return; }
      const from = g.position.clone(), to = t.pos.clone(); to.y = this.w.h(to.x, to.z);
      const dir = new V3().copy(to).sub(from).setY(0); let L = Math.min(70, dir.length()); dir.normalize();
      if (this.w.offLand) for (let q = 3; q <= L + 6; q += 3) if (this.w.offLand(from.x + dir.x * q, from.z + dir.z * q)) { L = Math.max(0, q - 9); break; }   // 땅 끝에서 멈춘다 (허공으로 떨어지지 않게)
      to.copy(from).addScaledVector(dir, L); to.y = this.w.h(to.x, to.z);
      fx.line(this, _v.copy(from).setY(from.y + 0.3), _w.copy(to).setY(to.y + 0.3), 10 + (a.radius || 3), fl.col, 1.0, 1.2, 3, 0.4);
      if (T) T.liftT = 0.4;
      this.act = { k, t: 0, hit: new Set(), step() {
        if (this.t < 1) return true;
        if (T) T.liftT = 0;
        const k2 = Math.min(1, (this.t - 1) / 1.1);
        g.position.lerpVectors(from, to, k2); g.position.y = self.w.h(g.position.x, g.position.z);
        g.rotation.y = Math.atan2(-dir.x, -dir.z); if (a.unit.yaw !== undefined) a.unit.yaw = g.rotation.y;
        if (Math.random() < 0.5) c.fx.smoke(_v.copy(g.position).setY(g.position.y + 1), 1.4, 2, 0.1, 0.6);
        for (const o of c.actors) if (o.alive && o.team === 0 && !o.static && !this.hit.has(o) && o.pos.distanceTo(g.position) < 10 + (a.radius || 3) && self._reach(a.pos, o)) { this.hit.add(o); c.damage(o, 38, a, o.pos); }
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
    else if (k === "web") this._cage(t, fl, mid, true);
    else if (k === "drop") this._drop(t, fl, mid);
    else if (k === "bore") this._bore(t, fl, mid);
    else if (this["_p_" + k]) this["_p_" + k](t, fl, mid);   // 3차 패턴 (bosspatterns.js)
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
    const LEN = 140, beams = [], lens = [], col = this.w.col;
    const dirAt = (i, ang, out) => { const q = ang + (i / n) * Math.PI * 2; return out.set(Math.sin(q) * Math.cos(pitch), Math.sin(pitch), Math.cos(q) * Math.cos(pitch)); };
    for (let i = 0; i < n; i++) beams.push(fx.beam(this, a.pos, dirAt(i, base, _w), LEN, 0.35, fl.col, 1.3, 99, 0.7));
    this.fx.orb(this, this._muz(), _v.set(0, 0, 0), (a.radius || 3) * 0.45 + 1, fl.col, 1.3, 3.8);
    this.act = { k: "fan", t: 0, lt: 0, step(dt) {
      const ang = base + Math.max(0, this.t - 1.3) * spin, live = this.t >= 1.3;
      const re = (this.lt -= dt) <= 0; if (re) this.lt = 0.15;   // 광선 길이: 벽·천장에서 끊는다 (0.15초마다 다시 잰다)
      for (let i = 0; i < n; i++) {
        dirAt(i, ang, _w);
        if (re || lens[i] === undefined) { col.skip = a.unit || null; const d = col.raycast(a.pos, _w, LEN, 2, 0.1); col.skip = null; lens[i] = d < 0 ? LEN : Math.max(4, d); }
        const Li = lens[i];
        fx.setBeam(beams[i], a.pos, _w, Li, live ? 1.3 : 0.35);
        if (!live) continue;
        for (const o of self.c.actors) { if (!self._ok(o)) continue; if (segDist(o.pos, a.pos, _w, Li) < 1.5 + (o.radius || 1)) self._tick(o, 13, 0.35); }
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
          _v.copy(a.pos).sub(o.pos); const d = _v.length(); if (d > R || d < 0.1 || !self._reach(a.pos, o)) continue;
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
        if (!this.w.col.visible(d.a.pos, t.pos, 1.5)) continue;   // 분신도 보일 때만 쏜다
        _v.copy(d.a.pos); _w.copy(t.pos).sub(_v).normalize();
        c.fireLaser(this.a, _v, _w, 6, d.col, 70);
      }
    }
  }
  // ── 레이저 격자: 표적 둘레에 네 벽(한 벽에 틈) → 1.4초 뒤 좁혀 온다. 틈이나 위(36m 넘게)로 빠져나가라 ──
  // web: 실내 고압선 그물 — 같은 격자를 천장 아래 높이·방 폭에 맞춰 (보스 둘레가 아니라 표적 둘레)
  _cage(t, fl, mid, web = false) {
    if (!t) return;
    const fx = this.fx, self = this, C = t.pos.clone(); C.y = this._gy(C);
    const sp = this.indoor || web ? indoorSpace(this.w, C.x, C.z) : null, room = sp && !sp.sky;
    const H = room ? Math.max(6, Math.min(36, sp.ceil - C.y - 0.4)) : 36, h0 = room ? Math.max(10, Math.min(26, sp.w * 0.5)) : 26, h1 = mid ? 10 : 8, gapSide = Math.floor(Math.random() * 4), GAP = 7, segs = [];
    const C2 = C.clone(); C2.y += Math.min(3, H * 0.4);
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
        for (const [p, q] of S) if (segDist2D(o.pos, p, q) < 1.4 + (o.radius || 1)) { self._tick(o, 14, 0.35, o.pos, C2); break; }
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
      for (const o of self.c.actors) { if (!self._ok(o)) continue; if (!hit.has(o) && o.pos.distanceTo(a.pos) < (a.radius || 3) + 3 && self._reach(a.pos, o)) { hit.add(o); c.damage(o, 26, a, o.pos); } }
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
      if (self.indoor) p.y = Math.min(p.y, self._ceilY(p) - 3);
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
          if (!self._reach(o0, o)) continue;   // 벽 너머로 균열이 넘어가지 않는다
          if (!ln.hit.has(o)) { ln.hit.add(o); self.c.damage(o, 28, a, o.pos); }
          else if (lingerOn) self._tick(o, 7, 0.5, o.pos, o0);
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
          if (o.pos.y - self._gy(o.pos) > H || !self._reach(o0, o)) continue;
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
      if (self.indoor && i && self.w.def.land && !self.w.def.land(spot.x, spot.z)) { spot.x = base.x; spot.z = base.z; }   // 실내: 암반 위는 고르지 않는다
      spot.y = self._gy(spot) + 0.3;
      const from = self.T ? (self.T.M.muzzle.updateWorldMatrix(true, false), _v.setFromMatrixPosition(self.T.M.muzzle.matrixWorld)) : _v.copy(a.pos).setY(a.pos.y + 3);
      let TT = 1.5 + Math.random() * 0.5;
      if (self.indoor) {   // 실내: 포물선 꼭대기가 천장 아래에 머물게 날아가는 시간을 줄인다
        const room = Math.min(self._ceilY(from), self._ceilY(spot)) - 1.5 - Math.max(from.y, spot.y);
        for (let k = 0; k < 14; k++) { const vy = (spot.y - from.y + 0.5 * G_LOB * TT * TT) / TT; if (vy <= 0 || (vy * vy) / (2 * G_LOB) <= Math.max(0.5, room)) break; TT *= 0.85; }
      }
      const vel = _w.set((spot.x - from.x) / TT, (spot.y - from.y + 0.5 * G_LOB * TT * TT) / TT, (spot.z - from.z) / TT);
      fx.circle(self, spot, 7, fl.col, TT, 0, 3, 0.45);
      fx.proj(self, from, vel, { kind: fl.proj || "orb", color: fl.col, size: fl.size || 1.2, grav: G_LOB, life: TT + 1, spin: 2, ground: true, onEnd: (p) => self._boom(p, 7, 24, fl.col) });
      return true;
    }, end() { if (self.T) self.T.liftT = 0; } };
  }
  // ── 빛기둥: 경고 원(1.6초, 높은 벽) → 하늘에서 기둥이 내려와 잠깐 머물다 서서히 사라진다 ──
  _column(t, fl, mid) {
    const fx = this.fx, self = this, c = this.c, n = (mid ? 3 : 4) + ((this.ph || 1) - 1), base = t ? t.pos : this.center, R = 6.5;
    const spots = [];
    for (let i = 0; i < n; i++) { const p = new V3(base.x + (i ? (Math.random() - 0.5) * 40 : 0), 0, base.z + (i ? (Math.random() - 0.5) * 40 : 0)); if (this.indoor && i && !(this.w.def.land ? this.w.def.land(p.x, p.z) : true)) { p.x = base.x; p.z = base.z; } p.y = this._gy(p) + 0.3; spots.push({ p, at: 1.6 + i * 0.28, done: false }); fx.circle(this, p, R, fl.col, 1.6 + i * 0.28, 0, Math.min(30, this._ceilY(p) - p.y - 0.5), 0.42); }
    for (const s of spots) s.top = Math.min(s.p.y + 130, self._ceilY(s.p) - 0.3);   // 실내: 하늘이 아니라 천장에서 내려온다
    this.act = { k: "column", t: 0, step() {
      for (const s of spots) if (!s.done && this.t >= s.at) {
        s.done = true;
        const Hc = Math.max(2, s.top - s.p.y);
        fx.beam(self, _v.copy(s.p).setY(s.top), _w.set(0, -1, 0), Hc, R * 0.55, fl.col, 0.18, 0.5, 0.75);
        c.fx.ring(s.p, fl.col, R * 1.6, 0.6); c.fx.burst(s.p, fl.col, 18, 9, 0.6, 0.5, 4);
        for (const o of self.c.actors) { if (!self._ok(o)) continue; if (Math.hypot(o.pos.x - s.p.x, o.pos.z - s.p.z) < R + (o.radius || 1) && o.pos.y < s.top && self._reach(s.p, o)) self.c.damage(o, 30, self.a, o.pos); }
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
      for (const o of this.c.actors) { if (!this._ok(o)) continue; if (o.pos.distanceTo(cl.p) < 8.5 + (o.radius || 1)) this._tick(o, 6, 0.45, o.pos, cl.p); }
    }
  }

  // ── 천장 낙하 (천장 거미): 천장으로 기어올라(1초) 표적 머리 위로 옮겨 가고, 바닥에 빛 원(2.4초) → 그대로 떨어져 내려찍는다 ──
  _drop(t, fl, mid) {
    const T = this.T, a = this.a, fx = this.fx, self = this, c = this.c, g = a.unit && a.unit.group;
    if (!T || !g || !t) return;
    const R = T.M.R * 1.1 + (mid ? 3 : 5), dst = t.pos.clone(); dst.y = this._gy(dst);
    // 머리 위로 갈 수 있는 자리: 바닥이 열려 있고 몸이 들어가는 곳 (아니면 지금 자리에서)
    const land = this.w.def.land ? (x, z) => this.w.def.land(x, z) : () => true;
    if (!land(dst.x, dst.z) || Math.abs(dst.y - g.position.y) > 3 || !this._roomFor(dst)) dst.copy(g.position);
    const circ = fx.circle(this, _v.set(dst.x, dst.y + 0.3, dst.z).clone(), R, fl.col, 2.4, 0.2, Math.min(14, T.cH * 0.6), 0.45);
    const from = g.position.clone();
    T.climbT = 1;
    this.act = { k: "drop", t: 0, step(dt) {
      const tt = this.t;
      if (tt < 2.4) {   // 기어올라 머리 위로 (천장에 붙은 채 옮긴다)
        if (tt > 0.8) { const e = Math.min(1, (tt - 0.8) / 1.4); g.position.x = from.x + (dst.x - from.x) * e; g.position.z = from.z + (dst.z - from.z) * e; g.position.y = self._gy(g.position); }
        return true;
      }
      if (!this.fell) { this.fell = true; T.climbT = 0; }
      if (T.climb > 0.08) return tt < 4;
      if (!this.hit) {
        this.hit = true; fx.release(circ);
        _p.copy(g.position); _p.y = self._gy(_p) + 0.3;
        c.fx.explosion(_p, 1.6); c.fx.ring(_p, fl.col, R, 0.6); c._blast(_p, 2); self.m.s.game.sound.play("explode");
        for (let i = 0; i < 5; i++) c.fx.puff(_p, 0x9a8a78, 3, 1.2, 4);
        self._hurt(_p, R, mid ? 28 : 36);
      }
      return tt < 3.2;
    }, end() { T.climbT = 0; fx.release(circ); } };
  }
  // ── 굴착 돌진 (굴착 드릴): 표적 쪽으로 벽에 닿을 때까지 곧게 (터널 폭만 한 경고 띠 1.2초) → 드릴을 돌리며 내달린다. 끝에서 벽을 들이받아 돌 부스러기 ──
  _bore(t, fl, mid) {
    const T = this.T, a = this.a, fx = this.fx, self = this, c = this.c, g = a.unit && a.unit.group, col = this.w.col;
    if (!T || !g || !t) return;
    const dir = new V3(t.pos.x - g.position.x, 0, t.pos.z - g.position.z); if (dir.lengthSq() < 1) dir.set(0, 0, -1); dir.normalize();
    const Rb = T.M.R * 0.45, hy = Math.min(T.M.cy, 4), MAXL = mid ? 70 : 95;
    let L = 0; col.skip = a.unit;
    for (let d = 2; d <= MAXL; d += 2) {   // 앞으로 2m 씩: 바닥 턱·벽·건물에 닿기 전까지
      const x = g.position.x + dir.x * d, z = g.position.z + dir.z * d, y = this.w.h(x, z);
      if (Math.abs(y - g.position.y) > 2.5 || col.solidAt(_p.set(x + dir.x * Rb, y + hy, z + dir.z * Rb), Rb)) break;
      L = d;
    }
    col.skip = null;
    if (L < 8) { this._start("lob"); return; }   // 달릴 길이 없으면 곡사로
    const from = g.position.clone(), to = from.clone().addScaledVector(dir, L); to.y = this._gy(to);
    const W = T.M.R * 1.3 + 3;
    const ln = fx.line(this, _v.copy(from).setY(from.y + 0.3), _w.copy(to).setY(to.y + 0.3), W, fl.col, 1.2, 99, Math.min(8, T.M.H), 0.42);
    T.liftT = 0.3; T.drillSp = 3;
    this.act = { k: "bore", t: 0, hit: new Set(), step(dt) {
      const tt = this.t;
      if (tt < 1.2) { g.rotation.y = turnTo(g.rotation.y, Math.atan2(-dir.x, -dir.z), dt * 3); if (a.unit.yaw !== undefined) a.unit.yaw = g.rotation.y; return true; }
      T.liftT = 0; T.drillSp = 7;
      const e = Math.min(1, ((tt - 1.2) * (mid ? 26 : 32)) / L), k2 = e * e * (3 - 2 * e) * 0.5 + e * 0.5;
      g.position.lerpVectors(from, to, k2); g.position.y = self._gy(g.position);
      g.rotation.y = Math.atan2(-dir.x, -dir.z); if (a.unit.yaw !== undefined) a.unit.yaw = g.rotation.y;
      if (Math.random() < 0.6) c.fx.puff(_v.copy(g.position).addScaledVector(dir, T.M.R * 0.8).setY(g.position.y + 1), fl.puff || 0x8a7a68, 2.4 * T.S, 1, 2);
      for (const o of c.actors) if (self._ok(o) && !this.hit.has(o) && o.pos.distanceTo(a.pos) < W * 0.5 + (o.radius || 1) + 1 && self._reach(a.pos, o)) { this.hit.add(o); c.damage(o, mid ? 30 : 40, a, o.pos); }
      if (e >= 1) {
        if (!this.bang) {
          this.bang = true; _p.copy(g.position).addScaledVector(dir, T.M.R * 0.9); _p.y = self._gy(_p) + 1.5;
          c.fx.explosion(_p, 1.4); c._blast(_p, 1.6); for (let i = 0; i < 6; i++) c.fx.puff(_p, fl.puff || 0x8a7a68, 3.2, 1.4, 5);
          self._hurt3(_p, 9, mid ? 16 : 22); self.m.s.game.sound.play("explode");
        }
        return tt < 1.2 + L / (mid ? 26 : 32) + 0.6;
      }
      return true;
    }, end() { fx.release(ln); T.drillSp = 1; T.liftT = 0; } };
  }
  // ── 방어망 코어: 연결된 벽면 포탑이 하나라도 살아 있으면 코어는 무적. 코어 → 포탑 연결선(고정 빛, 깜빡임 없음) ──
  _linkTick() {
    const a = this.a, L = this.links, sc = this.w.scene;
    if (!this.linkM.length && L.length) {
      const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(this.th.skin.glow).multiplyScalar(1.4), transparent: true, opacity: 0.55, depthWrite: false });
      this.linkMat = mat; this.linkGeo = new THREE.CylinderGeometry(0.12, 0.12, 1, 6, 1, true);
      for (const tr of L) { const m = new THREE.Mesh(this.linkGeo, mat); sc.add(m); this.linkM.push(m); }
    }
    let alive = 0;
    L.forEach((tr, i) => {
      const m = this.linkM[i]; if (!m) return;
      if (!tr.alive) { m.visible = false; return; }
      alive++;
      _v.copy(a.pos); _w.copy(tr.pos); const d = _v.distanceTo(_w);
      m.position.copy(_v).lerp(_w, 0.5); m.scale.set(1, d, 1); m.quaternion.setFromUnitVectors(_u.set(0, 1, 0), _w.sub(_v).normalize()); m.visible = true;
    });
    if (alive) { if (!this.linkOn) { this.linkOn = true; } this.linkGuard = this.empT > 0 ? 1 : 0.14; }   // 연결된 포탑이 살아 있는 동안 코어를 단단히 (무적이 아니다 — 뚫고 들어갈 수는 있다)
    else if (this.linkOn) {
      this.linkOn = false; this.linkGuard = 1.6;   // 포탑을 다 부수면 코어가 드러난다 (받는 피해 ↑)
      this.m.s.hud.toast(`${a.name} 방어망 해제 — 코어를 노려라!`, "#35ff7a", 2.2, 24); this.m.s.game.sound.play("lap");
      if (this.linkMat) this.linkMat.opacity = 0;
    }
    if (this.linkMat && alive) this.linkMat.opacity = 0.45 + 0.1 * Math.sin(this.m.s.time * 2.2);   // 느린 맥동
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
    this.m.s.hud.toast(`${a.name} 실드 전개 — 발생기 3개를 부수거나 쏴서 깨라!`, "#5ab4ff", 2.6, 26);
    this.bubble = shieldSkin(a, { max: 18, hp: a.maxHp * 0.2, brk: () => { for (const g of this.gens) if (g.alive) c.kill(g, null); } });
    for (let i = 0; i < 3; i++) {
      const ang = (i / 3) * Math.PI * 2, x = this.center.x + Math.cos(ang) * 32, z = this.center.z + Math.sin(ang) * 32;
      const g = c.spawnTurret(x, z, 1, { name: "실드 발생기" });
      g.hp = g.maxHp = 260; g.shieldGen = true;
      this.gens.push(g);
    }
  }
  _shieldTick() {
    const a = this.a;
    if (this.gens.every((g) => !g.alive)) {
      this.gens = []; a.invulnerable = false;
      if (this.bubble) { this.bubble.visible = false; this.bubble = null; }
      this.m.s.hud.toast("실드 해제 — 지금이 기회!", "#35ff7a", 2, 26); this.m.s.game.sound.play("lap");
    }
  }
  objective() { const g = this.gens.find((x) => x.alive); return g || this.rig.objective(); }
  // ── 맵 기믹이 부르는 것 (strikegimmick.js) ──
  // 휘청임: 쓰던 패턴이 끊기고 sec 초 동안 멈춘다 (겹쳐 맞으면 긴 쪽)
  gimStagger(sec) {
    if (!this.a.alive || this.cleaned) return;
    if (this.act && this.act.k !== "morph") this._endAct();
    if (this.act2) this._endAct2();
    this.stagT = Math.max(this.stagT || 0, sec); this.patT = Math.max(this.patT, sec);
    if (this.T && this.T.chg !== undefined) this.T.chg = 0;
    const u = this.a.unit;   // 차체 무장도 그동안 쉰다 (스킬 EMP 와 같은 방식)
    if (u && u.cool) { for (const k in u.cool) u.cool[k] = Math.max(u.cool[k] || 0, sec); u.cool.gun = Math.max(u.cool.gun || 0, sec); u.cool.msl = Math.max(u.cool.msl || 0, sec); }
  }
  // EMP: sec 초 동안 휘청임 + 실드·방어망 꺼짐 + 약점 노출(공격 중 약점이 모두 열리고 받는 피해 ×1.4)
  gimEmp(sec) {
    if (!this.a.alive || this.cleaned) return;
    this.gimStagger(sec);
    if (!(this.empT > 0)) { this.empAr = this.a.armor; this.empUp = this.a.armor = (this.a.armor || 1) * 1.4; }
    this.empT = Math.max(this.empT || 0, sec);
  }
  _cleanup() {
    if (this.cleaned) return;
    this.cleaned = true; this.a.gateHp = 0; this.a.breakHit = null; this.a.brkOn = false; this.brk = null; this.evo.cleanup();
    if (!this.a.alive) { this.rig.finish(); this._line("down"); } else clearLines();   // 격파: 방식별 보너스 + 마지막 한 줄 · 판 종료(살아 있는 채 정리): 자막 지우기
    if (this.bubble) { this.bubble.visible = false; this.bubble = null; }
    for (const g of this.gens) if (g.alive) this.c.kill(g, null);
    for (const m of this.linkM) this.w.scene.remove(m);
    this.linkM = []; if (this.linkGeo) { this.linkGeo.dispose(); this.linkMat.dispose(); this.linkGeo = null; }
    if (this.links) { for (const tr of this.links) if (tr.alive) this.c.kill(tr, null); this.links = null; }
    for (const d of this.decoys) { this.c.removeActor(d.a); this.w.scene.remove(d.m); }
    this.decoys = []; this.clouds = [];
    if (this.act2) this._endAct2();
    if (this.act) { const A = this.act; this.act = null; if (A.end) try { A.end(); } catch (e) { /* 정리 중 */ } }
    if (this.T) this.T.cleanup(); if (this.D) this.D.cleanup();
    this.rig.cleanup();
    this.fx.releaseAll(this);
    this.gens = []; this.shells = []; this.act = null;
  }
}

// 점 p 에서 (o, 방향 d(단위), 길이 L) 선분까지 거리
function segDist(p, o, d, L) { _u.copy(p).sub(o); const t = Math.max(0, Math.min(L, _u.dot(d))); return _u.addScaledVector(d, -t).length(); }
function segDist2D(p, a, b) { const dx = b.x - a.x, dz = b.z - a.z, L2 = dx * dx + dz * dz || 1; const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / L2)); return Math.hypot(p.x - (a.x + dx * t), p.z - (a.z + dz * t)); }
function turnTo(cur, want, max) { let d = want - cur; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return cur + Math.max(-max, Math.min(max, d)); }
Object.assign(BossBrain.prototype, PATTERNS);
export { DEFS };
