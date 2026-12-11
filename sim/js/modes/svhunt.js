// 서바이벌 (variant "tf" · 단일 맵 '변경 지대'): 넓은 맵의 팀 파이트 + 숨은 적 기지 3곳
//  · 나 + AI 윙맨 대 AI 팀. 맞아서 에너지가 바닥나면 6초 뒤 출격장에서 복귀(횟수 제한 없음), 한 판으로 끝난다
//  · 적 기지 3곳은 판마다 후보 자리(맵 tf.sites) 가운데 서로 멀리 떨어진 셋. 위장 덮개 아래 땅속에 있어 보이지 않고 레이더·표지에도 없다
//  · 내 드론이 덮개 4 m 안으로 들어가면 발견: 덮개가 옆으로 열리고 기지(코어 + 포탑 2)가 1.4초에 걸쳐 올라온다(번쩍임 없음). 그때부터 공격할 수 있다
//  · 목표 "bases": 제한 시간 안에 3곳을 모두 부수면 승리 / "score": 시간이 끝났을 때 팀 점수가 높은 쪽 승리
//  · 점수: 태그 100 · 기지 발견 150 · 기지 파괴 500 · 포탑 60 (팀 점수 = 팀원 합, 내 점수는 내가 한 몫)
//  기록 키 `survival:hunt:<목표>` (내 점수)
import * as THREE from "../../vendor/three.module.min.js";
import { CombatMode } from "./combatmode.js";
import { TeamFightMode, TFNav, TF_ROLES } from "./teamfight.js";
import { TEAM_CSS } from "../combat.js";
import { submitRecord, records, fmtTime, clamp } from "../config.js";
import { drawCombatHud } from "../combathud.js";
import { rankStats, clampRank } from "../ranks.js";

export const HUNT = { time: 360, tagOut: 6, findR: 4, rise: 1.4, bases: 3, minGap: 95, pts: { tag: 100, find: 150, base: 500, turret: 60, clear: 600, sec: 5 } };
const PAD_T = { repair: 12, shield: 20, overcharge: 24, ping: 24 };
const ALLY_ROLES = ["hunt", "sup", "cap", "hunt", "cap"], KINDS = ["ace", "grunt", "grunt", "ace", "grunt"];
const ENEMY_ROLES = ["cap", "hunt", "hunt", "cap", "hunt"];
const CALL = ["독수리", "송골매", "참매", "물수리"];
const sm = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const _v = new THREE.Vector3();

export class SurvivalHuntMode extends TeamFightMode {
  constructor(session, cfg) {
    super(session, cfg);
    this.id = "svhunt";
    this.goal = cfg.goal === "score" ? "score" : "bases";
    this.title = "서바이벌";
    this.recKey = `survival:hunt:${this.goal}`;
    this.limit = cfg.limit > 0 ? cfg.limit : HUNT.time;
    this.bases = []; this.found = 0; this.down = 0; this.score = [0, 0]; this.endT = 0;
  }

  get locked() { return this.state !== "run" || !!this.cut; }

  start() {
    const s = this.s, w = s.world, tf = this.tf;
    const c = this.initCombat({
      onKill: (a, k) => this._onKill(a, k),
      spawnPoint: (a) => this._spawn(a),
      botGoal: (a) => this._botGoal(a),
      onPickup: (a, type) => this._onPickup(a, type),
    });
    c.multi = true;
    c.canTake = () => true;
    c.outText = (p) => `태그 아웃 — ${Math.max(0, p.respawnT || 0).toFixed(0)}초 뒤 복귀`;
    this.ambience = null; this.drama = null;
    this.bpos = new THREE.Vector3(...tf.beacon); this.bgy = w.h(tf.beacon[0], tf.beacon[2]);
    this.nav = new TFNav(w, tf.nav);

    const me = this.me, R = this.role, lvl = c.level;
    me.maxHp *= R.hp; me.hp = me.maxHp; me.missiles += R.mis; me.tfSlot = 0; me.tfRole = null;
    c.hpSegs = 3;
    const rk = rankStats(clampRank(lvl));
    this.fighters = [[me], []];
    for (let i = 1; i < this.n; i++) {
      const role = ALLY_ROLES[(i - 1) % ALLY_ROLES.length];
      const b = c.spawnBot({ kind: KINDS[i], team: 0, respawns: true, slot: i, name: (this.cfg.wing && this.cfg.wing[i - 1]) || CALL[(i - 1) % CALL.length], leader: role === "sup" ? me : null });
      b.hp = b.maxHp = b.maxHp * rk.hp; b.ai.skill *= rk.skill; b.K = Object.assign({}, b.K, { dmg: b.K.dmg * rk.dmg });
      b.tfSlot = i; b.tfRole = role; this.fighters[0].push(b);
    }
    for (let i = 0; i < this.n; i++) {
      const b = c.spawnBot({ kind: KINDS[i], team: 1, respawns: true, slot: i, rank: clampRank(lvl) });
      b.tfSlot = i; b.tfRole = ENEMY_ROLES[i % ENEMY_ROLES.length]; this.fighters[1].push(b);
    }
    this._slotSpawn = true;
    for (const t of [0, 1]) for (const a of this.fighters[t]) if (a !== me) { const sp = this._spawn(a); a.pos.copy(sp.pos); a.model.position.copy(a.pos); }
    this._slotSpawn = false;
    this.placePlayer(this._spawn(me).pos, (tf.yaw[0] * Math.PI) / 180);
    this.tickets = [99, 99];
    me.items.push(R.sp);
    this._padsMake();
    this._basesMake();
  }

  onGo() { this.s.hud.say(this.goal === "score" ? "제한 시간 점수전 · 숨은 기지는 가산점" : "숨은 적 기지 3곳을 찾아 파괴", "#bff8ff", 4); }

  // ── 숨은 기지: 후보 자리에서 서로 멀리 떨어진 셋을 고르고 위장 덮개를 놓는다 ──
  _pickSites() {
    const S = this.tf.sites, n = HUNT.bases;
    if (Array.isArray(this.cfg.sites) && this.cfg.sites.length === n) return this.cfg.sites.map((i) => S[i]);   // 점검용: 자리 고정
    for (let gap = HUNT.minGap; gap >= 0; gap -= 15) for (let k = 0; k < 60; k++) {
      const idx = S.map((_, i) => i).sort(() => Math.random() - 0.5).slice(0, n);
      let ok = true;
      for (let i = 0; i < n && ok; i++) for (let j = i + 1; j < n; j++) if (Math.hypot(S[idx[i]][0] - S[idx[j]][0], S[idx[i]][1] - S[idx[j]][1]) < gap) { ok = false; break; }
      if (ok) return idx.map((i) => S[i]);
    }
    return S.slice(0, n);
  }
  _basesMake() {
    const w = this.s.world, own = this.own;
    const geo = (x) => { own.push(x); return x; };
    const lidM = new THREE.MeshLambertMaterial({ color: 0x55603c }), netM = new THREE.MeshLambertMaterial({ color: 0x3c4630 }), rimM = new THREE.MeshLambertMaterial({ color: 0x2c3028 });
    own.push(lidM, netM, rimM);
    const half = geo(new THREE.CylinderGeometry(4.2, 4.2, 0.3, 20, 1, false, 0, Math.PI)), bar = geo(new THREE.BoxGeometry(0.22, 0.08, 7.4)), rim = geo(new THREE.TorusGeometry(4.3, 0.14, 5, 28));
    const pit = geo(new THREE.CircleGeometry(4.1, 24)), pitM = new THREE.MeshBasicMaterial({ color: 0x15171a }); own.push(pitM);
    this._pickSites().forEach(([x, z, deg], i) => {
      const gy = w.h(x, z), g = new THREE.Group(), lids = [];
      g.position.set(x, gy + 0.22, z); g.rotation.y = ((deg || 0) * Math.PI) / 180;
      for (const s of [1, -1]) {
        const L = new THREE.Group(), m = new THREE.Mesh(half, lidM);
        m.rotation.y = s > 0 ? 0 : Math.PI; m.receiveShadow = true; L.add(m);   // 반원 둘: +x 쪽과 -x 쪽
        for (const dx of [1.1, 2.3, 3.4]) { const b = new THREE.Mesh(bar, netM); b.position.set(s * dx, 0.17, 0); b.scale.z = Math.sqrt(Math.max(0.05, 1 - (dx / 4.2) ** 2)) * 1.1; L.add(b); }
        for (const dz of [-2.2, 0, 2.2]) { const b = new THREE.Mesh(bar, netM); b.rotation.y = Math.PI / 2; b.position.set(s * 1.9, 0.17, dz); b.scale.z = 0.5; L.add(b); }
        g.add(L); lids.push(L);
      }
      const rm = new THREE.Mesh(rim, rimM); rm.rotation.x = Math.PI / 2; g.add(rm);
      const hole = new THREE.Mesh(pit, pitM); hole.rotation.x = -Math.PI / 2; hole.position.y = -0.1; g.add(hole);
      w.scene.add(g);
      this.bases.push({ i, x, z, gy, deg: deg || 0, g, lids, state: "hidden", t: 0, core: null, turrets: [], center: new THREE.Vector3(x, gy + 0.6, z) });
    });
  }
  _discover(b) {
    const c = this.combat, s = this.s, me = this.me, lvl = 1 + 0.12 * Math.max(0, (c.level || 1) - 1);
    b.state = "rise"; b.t = 0; this.found++;
    const core = (b.core = c.spawnCore(b.x, b.z, 1, { hp: Math.round(520 * lvl), name: "적 기지" }));
    core.huntBase = b; core.ty = core.model.position.y; core.dy = 11;
    const a = (b.deg * Math.PI) / 180;
    for (const k of [-1, 1]) {
      const tx = b.x + Math.cos(a) * 6.6 * k, tz = b.z - Math.sin(a) * 6.6 * k;
      const t = c.spawnTurret(tx, tz, 1, { free: false, hp: Math.round(110 * lvl), range: 70, name: "기지 포탑" });
      t.huntTurret = b; t.ty = t.model.position.y; t.dy = 4.5; b.turrets.push(t);
    }
    for (const o of [core, ...b.turrets]) {   // 다 올라올 때까지: 맞지 않고 · 쏘지 않고 · 부딪히지 않는다
      o.targetable = false; o.invulnerable = true; o.model.position.y = o.ty - o.dy;
      for (const k of ["collider", "collider2"]) if (o[k]) o[k].off = true;
    }
    me.score += HUNT.pts.find; this.score[0] += HUNT.pts.find;
    s.hud.say(`적 기지 발견 ${this.found}/${HUNT.bases}`, "#ffd24a", 2.6);
    s.game.sound.play("lock", 0.6);
  }
  _basesTick(dt) {
    const me = this.me;
    for (const b of this.bases) {
      if (b.state === "hidden") { if (me.alive && me.pos.distanceTo(b.center) < HUNT.findR) this._discover(b); continue; }
      if (b.state === "rise") {
        b.t += dt;
        const k = sm(b.t / HUNT.rise);
        b.lids[0].position.x = k * 4.6; b.lids[1].position.x = -k * 4.6;   // 덮개가 양옆으로 미끄러진다
        for (const o of [b.core, ...b.turrets]) o.model.position.y = o.ty - o.dy * (1 - k);
        if (b.t >= HUNT.rise) {
          b.state = "up";
          for (const o of [b.core, ...b.turrets]) { o.targetable = true; o.invulnerable = false; for (const q of ["collider", "collider2"]) if (o[q]) o[q].off = false; }
        }
      } else if (b.state === "down" && b.turrets.length) {   // 기지가 부서지면 남은 포탑도 꺼진다
        for (const t of b.turrets) if (t.alive) this.combat.removeActor(t);
        b.turrets.length = 0;
      }
    }
  }
  _upBase(pos) {   // 발견되어 아직 서 있는 기지 가운데 가장 가까운 것
    let best = null, bd = 1e9;
    for (const b of this.bases) if (b.state === "up" || b.state === "rise") { const d = Math.hypot(b.x - pos.x, b.z - pos.z); if (d < bd) { bd = d; best = b; } }
    return best;
  }

  // ── AI ──
  // 넓은 맵: 멀리 있는 목표는 직선 시야 검사를 건너뛰고 격자 길만 따른다
  _steer(a, T) {
    const nav = this.nav, now = this.s.time, st = a.tfn || (a.tfn = { path: null, i: 0, t: -9, to: new THREE.Vector3() });
    const d2 = a.pos.distanceToSquared(T);
    if (d2 < 90 * 90 && nav.clear(a.pos, T, 1.2)) { st.path = null; return T; }
    if (!st.path || now - st.t > (d2 > 150 * 150 ? 3 : 1.5) || st.to.distanceToSquared(T) > (d2 > 150 * 150 ? 900 : 64)) {
      st.path = nav.find(nav.nearest(a.pos), nav.nearest(T)); st.i = 0; st.t = now; st.to.copy(T);
    }
    const P = nav.pts, path = st.path;
    if (!path || !path.length) return T;
    for (let k = 0; k < 3 && st.i < path.length - 1 && (a.pos.distanceToSquared(P[path[st.i]]) < 49 || nav.clear(a.pos, P[path[st.i + 1]], 1.2)); k++) st.i++;
    return P[path[st.i]];
  }
  _botGoal(a) {
    if (a.kind !== "bot" || this.state !== "run") return null;
    const ai = a.ai, tg = ai.target, role = a.tfRole || "hunt", now = this.s.time;
    if (a.hp < a.maxHp * 0.45) { const p = this._pad(a, "repair", 130); if (p) return this._steer(a, p.pos); }
    if (tg && ai.los && tg.pos.distanceTo(a.pos) < 64) return null;   // 마주친 적과는 교전
    const pp = this._padGrab(a);
    if (pp) return this._steer(a, pp.pos);
    const h = a._hold || (a._hold = new THREE.Vector3());
    if (role === "cap") {
      const b = this._upBase(a.pos);
      if (a.team === 0) {   // 아군 공격조: 드러난 기지로
        ai.focus = b ? "core" : null;
        if (b) return this._steer(a, h.set(b.x, b.gy + 12, b.z));
      } else if (b) {       // 적 수비조: 드러난 기지를 지킨다
        const ph = (a.tfSlot || 0) * 2.4 + Math.floor(now / 6) * 1.3;
        return this._steer(a, h.set(b.x + Math.cos(ph) * 20, b.gy + 14, b.z + Math.sin(ph) * 20));
      } else {              // 드러난 기지가 없으면 후보 자리 사이를 순찰 (진짜 자리만 돌지는 않는다)
        const S = this.tf.sites;
        if (a._pat === undefined || now > a._patT || Math.hypot(a.pos.x - S[a._pat][0], a.pos.z - S[a._pat][1]) < 24) { a._pat = (Math.random() * S.length) | 0; a._patT = now + 40; }
        const q = S[a._pat];
        return this._steer(a, h.set(q[0], Math.max(0, this.s.world.h(q[0], q[1])) + 16, q[1]));
      }
    }
    if (role === "sup") {
      const L = ai.leader;
      if (L && L.alive) { if (L.pos.distanceTo(a.pos) > 46) return this._steer(a, L.pos); return tg && !ai.los ? this._steer(a, tg.pos) : null; }
    }
    let best = null, bd = 1e9;
    for (const o of this.fighters[1 - a.team]) { if (!o.alive) continue; const d = o.pos.distanceTo(a.pos); if (d < bd) { bd = d; best = o; } }
    return this._steer(a, best ? best.pos : this.bpos);
  }

  // ── 사건 ──
  _onKill(a, k) {
    const h = this.s.hud, me = this.me, P = HUNT.pts;
    if (a.huntBase) {
      a.huntBase.state = "down"; this.down++;
      this.score[0] += P.base; me.score += k === me ? P.base : P.base * 0.4;
      h.feed(`적 기지 파괴 ${this.down}/${HUNT.bases}`, "#ffd24a");
      return;
    }
    if (a.huntTurret) { this.score[0] += P.turret; if (k === me) me.score += P.turret; return; }
    if (a.kind !== "bot" && a.kind !== "player") return;
    if (k && k !== a && k.team !== a.team) {
      this.score[1 - a.team] += P.tag;
      if (k.kind === "bot" || k.kind === "player") { this.tags[k.team]++; if (k === me) me.score += P.tag; h.feed(`${k.name} ▸ ${a.name}`, k === me ? "#ffd24a" : a === me ? "#ff6b5a" : TEAM_CSS[k.team]); }
      else h.feed(`${a.name} 추락`, "#9fb4c8");
    } else h.feed(`${a.name} 추락`, "#9fb4c8");
    a.respawnT = HUNT.tagOut;
  }

  // ── 매 프레임 ──
  update(dt) {
    CombatMode.prototype.update.call(this, dt);
    if (this.state !== "run" || this.cut) return;
    for (const p of this.pads) { if (!p.active && !p._tf) { p.t = PAD_T[p.type]; p._tf = true; } else if (p.active) p._tf = false; }
    for (let i = 0; i < 2; i++) if (this.pingT[i] > 0 && (this.pingT[i] -= dt) <= 0 && i !== 0) for (const b of this.fighters[i]) if (b._pingBuff) { b._pingBuff = false; b.ai.skill /= 1.12; }
    this._special(dt);
    this._basesTick(dt);
    if (this.endT > 0) { if ((this.endT -= dt) <= 0) this._end(); return; }
    if (this.goal === "bases" && this.down >= HUNT.bases) this.endT = 1.6;   // 마지막 폭발을 본 뒤 결과로
    else if (this.time >= this.limit) this._end();
  }

  _end() {
    if (this.state === "done") return;
    const me = this.me, S = this.score, P = HUNT.pts, all = this.down >= HUNT.bases, left = Math.max(0, this.limit - this.time);
    let win, draw = false;
    if (this.goal === "bases") { win = all; if (win) me.score += Math.round(left) * P.sec; }
    else { if (all) { S[0] += P.clear; me.score += P.clear; } win = S[0] > S[1]; draw = S[0] === S[1]; }
    const sc = Math.round(me.score), rec = submitRecord(this.recKey, sc);
    this.won = win;
    const stars = this.goal === "bases" ? (win ? (left > this.limit * 0.35 ? 3 : 2) : this.down > 0 ? 1 : 0) : win ? (all ? 3 : 2) : this.found > 0 || draw ? 1 : 0;
    const rows = [...this.fighters[0], ...this.fighters[1]].map((a) => ({ name: `${a.name} · ${a.team ? "홍팀" : "청팀"}`, me: a === me, vals: [Math.round(a === me ? a.score : a.kills * P.tag), a.kills, a.deaths] }));
    this.finish({
      title: win ? "승리!" : draw ? "무승부" : "패배", sub: `서바이벌 · ${this.s.map.name} · ${this.goal === "score" ? "점수전" : "기지 파괴"}`,
      win: win || (draw ? undefined : false), record: rec, stars,
      board: { cols: ["점수", "태그", "탈락"], rows },
      lines: [{ label: "기지 (발견 · 파괴)", value: `${this.found} · ${this.down} / ${HUNT.bases}` }, { label: "팀 점수 (청 : 홍)", value: `${Math.round(S[0])} : ${Math.round(S[1])}` }, { label: "내 점수", value: `${sc}` }, { label: "최고 기록", value: `${records[this.recKey] || sc}` }],
    });
  }
  get teamWin() { return this.state === "done" ? this.won === true : this.goal === "bases" ? this.down >= HUNT.bases : this.score[0] > this.score[1]; }

  // 목표 표시는 발견한 기지만 (찾지 못한 기지는 방향도 알려 주지 않는다)
  missionObjective(o) {
    const b = this.me.alive ? this._upBase(this.me.pos) : null;
    if (!b || !b.core) return null;
    o.pos = b.core.pos; o.label = "적 기지"; o.color = TEAM_CSS[1];
    return o;
  }

  // ── 화면 ──
  hud(h) {
    const u = h.u, L = h.L, s = this.s, c = this.combat, me = this.me, g = h.g;
    drawCombatHud(c, h);
    if (this.cut) return;
    this.hudCountdown(h);
    if (h.lvl === "off") return;
    const left = Math.max(0, this.limit - this.time);
    h.timer(fmtTime(left), left < 30 && this.state === "run" ? "#ff6b5a" : "#fff", "#ff3d5a");
    // 시계 양옆: 팀 점수
    const tw = 86 * u, th = 32 * u, ty = L.t + 4 * u;
    h.plate(L.cx - 92 * u - tw, ty, tw, th, { accent: TEAM_CSS[0], skew: 0.16 });
    h.text(`${Math.round(this.score[0])}`, L.cx - 100 * u, ty + 17 * u, { size: 18, align: "right", base: "middle", mono: true, color: "#8cc4ff", shadow: false });
    h.plate(L.cx + 92 * u, ty, tw, th, { accent: TEAM_CSS[1], side: "right", skew: 0.16 });
    h.text(`${Math.round(this.score[1])}`, L.cx + 104 * u, ty + 17 * u, { size: 18, base: "middle", mono: true, color: "#ff8a94", shadow: false });
    // 기지 셋 (나침반 아래): 빈 마름모 = 못 찾음 · 붉은 마름모 = 찾음 · 어두운 마름모에 가로줄 = 파괴
    const N = this.bases.length, by = L.subY + 14 * u, r = 7 * u;
    const order = [...this.bases].sort((a, b) => (a.state === "hidden") - (b.state === "hidden") || (b.state === "down") - (a.state === "down"));
    order.forEach((b, i) => {
      const x = L.cx + (i - (N - 1) / 2) * 24 * u;
      g.beginPath(); g.moveTo(x, by - r); g.lineTo(x + r, by); g.lineTo(x, by + r); g.lineTo(x - r, by); g.closePath();
      if (b.state === "hidden") { g.fillStyle = "rgba(6,10,22,0.7)"; g.fill(); g.lineWidth = 2 * u; g.strokeStyle = "#aeb8c8"; g.stroke(); }
      else if (b.state === "down") { h.fill2("#56607a", 2); g.fillStyle = "#e8ecf4"; g.fillRect(x - r * 0.62, by - 1.2 * u, r * 1.24, 2.4 * u); }
      else h.fill2("#ff3d5a", 2);
    });
    // 역할 특수 능력 (왼쪽 위)
    const R = this.role, has = me.items.includes(R.sp), sw = 150 * u, sh = 34 * u, sx = L.l, sy = L.t;
    h.plate(sx, sy, sw, sh, { accent: has ? "#ffd24a" : "#5b6880", skew: 0.2 });
    h.text(R.icon, sx + 22 * u, sy + sh / 2 + 1 * u, { size: 20, align: "center", base: "middle", color: has ? "#ffd24a" : "#8090a8", shadow: false });
    h.text(`${R.name} · ${R.spName}`, sx + 38 * u, sy + 12 * u, { size: 11.5, base: "middle", color: has ? "#fff" : "#9aa8bd", shadow: false });
    if (has) h.text(`[${h.keyName("item", "아이템 버튼").replace(/ 키$/, "").replace(/ 버튼$/, "")}] 사용`, sx + 38 * u, sy + 25 * u, { size: 10.5, base: "middle", color: "#ffd24a", shadow: false });
    else h.bar(sx + 38 * u, sy + 21 * u, sw - 50 * u, 6 * u, this.spT < 0 ? 0 : 1 - this.spT / R.cd, "#7a8aa8");
    // 발견한 기지 표지(고정) · 레이더 아이템
    if (me.alive) {
      for (const b of this.bases) if (b.state === "up" && b.core.alive) { const d = b.core.pos.distanceTo(me.pos); if (d > 30) h.marker(b.core.pos, s.camera, TEAM_CSS[1], "기지", d); }
      if (this.pingT[0] > 0) for (const a of this.fighters[1]) if (a.alive) h.marker(a.pos, s.camera, TEAM_CSS[1], "", a.pos.distanceTo(me.pos));
    }
    void _v;
  }

  dispose() {
    const w = this.s.world;
    for (const b of this.bases) w.scene.remove(b.g);
    super.dispose();
  }
}
void TF_ROLES;
