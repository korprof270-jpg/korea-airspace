// 팀 파이트 (서바이벌 · variant "tf"): 레이저 태그풍 팀전 — 전용 맵(tf_hall · tf_plaza)에서 나 + AI 윙맨 대 AI 팀
//  규칙(짧게): 3판 2선승 · 한 판 110초 · 가운데 비콘을 차지해 막대를 내 쪽 끝까지 밀면 판 승리 · 상대를 모두 탈락시켜도 승리
//  · 맞아서 에너지(3칸)가 바닥나면 '태그 아웃': 6초 뒤 기지에서 복귀. 팀마다 '남은 부활' 수가 있어 0이 되면 더는 못 돌아온다
//  · 비콘 둘레(원통)에 한 팀만 있으면 막대가 그 팀 쪽으로 밀리고(사람 수만큼 빨라짐), 양 팀이 함께 있으면 멈춘다
//  · 시간이 끝나면 막대가 기운 쪽(같으면 남은 부활이 많은 쪽)이 이긴다
//  · 아이템 자리(맵마다 좌우 대칭): 수리 · 실드 · 과충전(연사) · 레이더(적 위치 8초) — 먹으면 즉시, 일정 시간 뒤 같은 자리에 다시
//  · 역할(출격 전에 고름): 스카우트(»질주) · 건너(ϟ과충전) · 가드(◈실드) — 특수 능력 1개(아이템 칸, 쓰면 재충전)
//  · AI: 점령(비콘 지키기) · 공격(적 추격) · 호위(리더 따라가기) — 다치면 수리 자리로, 길은 맵 격자 길찾기
//  기록 키는 예전 팀전과 같은 `survival:tdm:<맵>` (내 점수: 태그 100 · 비콘 점유 초당 8 · 판 승리 250 · 경기 승리 500)
import * as THREE from "../../vendor/three.module.min.js";
import { CombatMode } from "./combatmode.js";
import { ITEMS, TEAM_COLOR, TEAM_CSS } from "../combat.js";
import { submitRecord, records, fmtTime, clamp } from "../config.js";
import { drawCombatHud } from "../combathud.js";
import { rankStats, clampRank } from "../ranks.js";
import * as GP from "../garage.js";

// 레이더 아이템(적 위치 표시): 전투 시스템의 아이템 표에 한 줄 더한다 (다른 모드의 아이템 뽑기 목록에는 들어가지 않는다)
if (!ITEMS.ping) ITEMS.ping = { name: "레이더", color: 0x9fd8ff, instant: true, icon: "◎" };

export const TF = { rounds: 3, roundTime: 110, tagOut: 6, tickets: 3, capTime: 42, between: 4.2, ready: 3, ping: 8 };
export const TF_ROLES = {
  scout: { id: "scout", name: "스카우트", icon: "»", sp: "boost", spName: "질주", hp: 0.85, mis: 0, cd: 22, desc: "가볍고 빠름 · 특수: 질주(6초 가속)" },
  gunner: { id: "gunner", name: "건너", icon: "ϟ", sp: "overcharge", spName: "과충전", hp: 1, mis: 4, cd: 30, desc: "미사일 +4 · 특수: 과충전(10초 두 배 화력)" },
  guard: { id: "guard", name: "가드", icon: "◈", sp: "shield", spName: "실드", hp: 1.3, mis: 0, cd: 26, desc: "튼튼함 · 특수: 실드(10초 방어막)" },
};
const PAD_T = { repair: 12, shield: 20, overcharge: 24, ping: 24 };   // 아이템 자리 재생성(초)
const ROLE_GLYPH = { cap: "점", hunt: "공", sup: "호" };
const ALLY_ROLES = ["cap", "hunt", "sup", "hunt", "cap"], KINDS = ["ace", "grunt", "grunt", "ace", "grunt"];
const ENEMY_PLANS = [["cap", "hunt", "hunt", "sup", "hunt"], ["cap", "cap", "hunt", "hunt", "sup"], ["hunt", "cap", "sup", "hunt", "cap"]];
const WHY = { beacon: "비콘 점령", wipe: "전멸", time: "시간 종료", draw: "무승부" };
const _v = new THREE.Vector3(), _w = new THREE.Vector3();
const CALL = ["독수리", "송골매", "참매", "물수리"];

// ── 길찾기: 맵이 정한 격자(tf.nav)에서 막히지 않은 점을 모아 이웃끼리 시야가 트이면 잇고 A* ──
export class TFNav {
  constructor(world, cfg) {
    this.col = world.col;
    const { step, ys, lim } = cfg, P = (this.pts = []);
    const R = 2.0;
    for (let x = -lim[0]; x <= lim[0] + 0.01; x += step) for (let z = -lim[1]; z <= lim[1] + 0.01; z += step) for (const y of ys) {
      const p = new THREE.Vector3(x, y, z);
      if (!this.col.blocked(p, R)) P.push(p);
    }
    const N = P.length, adj = (this.adj = Array.from({ length: N }, () => []));
    const reach = step * 1.75;
    for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) {
      const d = P[i].distanceTo(P[j]);
      if (d > reach) continue;
      if (this.clear(P[i], P[j], 1.4)) { adj[i].push([j, d]); adj[j].push([i, d]); }
    }
    this.g = new Float32Array(N); this.f = new Float32Array(N); this.from = new Int32Array(N); this.stamp = new Uint32Array(N); this.closed = new Uint32Array(N); this.st = 0;
  }
  // a → b 직선이 반경 r 로 지날 수 있는가
  clear(a, b, r = 1.3) {
    _w.copy(b).sub(a); const len = _w.length();
    if (len < 0.5) return true;
    _w.multiplyScalar(1 / len);
    return this.col.raycast(a, _w, len, 1.6, r) < 0;
  }
  // p 에서 가까운 점 (시야가 트인 것 우선)
  nearest(p) {
    let best = -1, bd = 1e9, bestC = -1, bcd = 1e9;
    const P = this.pts;
    for (let i = 0; i < P.length; i++) {
      const d = P[i].distanceToSquared(p);
      if (d < bd) { bd = d; best = i; }
      if (d < bcd && d < 900 && this.clear(p, P[i], 1.2)) { bcd = d; bestC = i; }
    }
    return bestC >= 0 ? bestC : best;
  }
  find(s, e) {
    const { adj, g, f, from, stamp, closed, pts } = this, stp = ++this.st;
    if (s < 0 || e < 0) return null;
    const hEst = (i) => pts[i].distanceTo(pts[e]);
    const heap = [s]; g[s] = 0; f[s] = hEst(s); from[s] = -1; stamp[s] = stp;
    const push = (i) => { heap.push(i); let k = heap.length - 1; while (k > 0) { const q = (k - 1) >> 1; if (f[heap[q]] <= f[heap[k]]) break; [heap[q], heap[k]] = [heap[k], heap[q]]; k = q; } };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let k = 0; for (;;) { const l = k * 2 + 1, r = l + 1; let m = k; if (l < heap.length && f[heap[l]] < f[heap[m]]) m = l; if (r < heap.length && f[heap[r]] < f[heap[m]]) m = r; if (m === k) break; [heap[m], heap[k]] = [heap[k], heap[m]]; k = m; } } return top; };
    let found = false;
    while (heap.length) {
      const cur = pop();
      if (closed[cur] === stp) continue;
      closed[cur] = stp;
      if (cur === e) { found = true; break; }
      for (const [j, d] of adj[cur]) {
        if (closed[j] === stp) continue;
        const ng = g[cur] + d;
        if (stamp[j] === stp && ng >= g[j]) continue;
        stamp[j] = stp; g[j] = ng; f[j] = ng + hEst(j); from[j] = cur; push(j);
      }
    }
    if (!found) return null;
    const out = [];
    for (let i = e; i >= 0; i = from[i]) out.push(i);
    return out.reverse();
  }
}

export class TeamFightMode extends CombatMode {
  constructor(session, cfg) {
    super(session, cfg);
    this.id = "tf";
    this.tf = session.map.tf;
    this.title = "서바이벌 · 팀 파이트";
    this.recKey = `survival:tdm:${session.map.id}`;
    this.role = TF_ROLES[cfg.role] || TF_ROLES.gunner;
    this.n = clamp(cfg.size || 4, 3, 5);
    this.phase = "play"; this.pt = 0; this.round = 1; this.wins = [0, 0]; this.log = [];
    this.bar = 0; this.rt = 0; this.ctrl = 0; this.contested = false; this.zoneN = [0, 0];
    this.tickets = [0, 0]; this.tags = [0, 0]; this.pingT = [0, 0]; this.buffs = [];
    this.pads = []; this.own = []; this.holdPts = 0; this.spT = -1; this.banner = null;
    this.score = [0, 0];
  }

  get locked() { return this.state !== "run" || !!this.cut || this.phase === "ready"; }

  start() {
    const s = this.s, w = s.world, tf = this.tf;
    const c = this.initCombat({
      onKill: (a, k) => this._onKill(a, k),
      spawnPoint: (a) => this._spawn(a),
      botGoal: (a) => this._botGoal(a),
      onPickup: (a, type) => this._onPickup(a, type),
    });
    c.multi = true;   // 드론 고리를 팀 색으로 (청 · 홍)
    c.canTake = () => true;   // 아이템 자리는 즉시 적용이라 칸이 차 있어도 먹는다
    c.outText = (p) => (p.respawns ? `태그 아웃 — ${Math.max(0, p.respawnT || 0).toFixed(0)}초 뒤 복귀` : "탈락 — 이번 판은 관전");
    this.ambience = null; this.drama = null;   // 전용 맵: 먼 전장 연기·사건 없음
    this.bpos = new THREE.Vector3(...tf.beacon); this.bgy = w.h(tf.beacon[0], tf.beacon[2]);
    this.nav = new TFNav(w, tf.nav);

    const me = this.me, R = this.role, lvl = c.level;
    me.maxHp *= R.hp; me.hp = me.maxHp; me.missiles += R.mis; me.tfSlot = 0; me.tfRole = null;
    c.hpSegs = 3;
    const rk = rankStats(clampRank(lvl));
    const plan = ENEMY_PLANS[(Math.random() * ENEMY_PLANS.length) | 0];
    this.fighters = [[me], []];
    for (let i = 1; i < this.n; i++) {   // 아군 윙맨
      const role = ALLY_ROLES[(i - 1) % ALLY_ROLES.length];
      const b = c.spawnBot({ kind: KINDS[i], team: 0, respawns: true, slot: i, name: (this.cfg.wing && this.cfg.wing[i - 1]) || CALL[(i - 1) % CALL.length], leader: role === "sup" ? me : null });
      b.hp = b.maxHp = b.maxHp * rk.hp; b.ai.skill *= rk.skill; b.K = Object.assign({}, b.K, { dmg: b.K.dmg * rk.dmg });   // 아군도 같은 급 (계급 표시 없이 능력만)
      b.tfSlot = i; b.tfRole = role; this.fighters[0].push(b);
    }
    for (let i = 0; i < this.n; i++) {   // 적 팀
      const b = c.spawnBot({ kind: KINDS[i], team: 1, respawns: true, slot: i, rank: clampRank(lvl) });
      b.tfSlot = i; b.tfRole = plan[i]; this.fighters[1].push(b);
    }
    this._linkLeaders();
    this._slotSpawn = true;
    for (const t of [0, 1]) for (const a of this.fighters[t]) if (a !== me) { const sp = this._spawn(a); a.pos.copy(sp.pos); a.model.position.copy(a.pos); }
    this._slotSpawn = false;
    const sp = this._spawn(me);
    this.placePlayer(sp.pos, (this.tf.yaw[0] * Math.PI) / 180);
    this.tickets = [this.n * TF.tickets, this.n * TF.tickets];
    me.items.push(R.sp);
    this._beaconMake();
    this._padsMake();
  }

  onGo() { this.s.hud.say("중앙 비콘을 차지해 막대를 채우세요 · 상대 전멸도 승리", "#bff8ff", 4); }

  // ── 아이템 자리 (맵이 정한 대칭 목록) ──
  _padsMake() {
    const c = this.combat;
    for (const d of this.tf.pads) {
      const p = c.addPickup(new THREE.Vector3(...d.p), d.t);
      p.fixed = true;
      p.g.children[3].scale.set(0.3, 1, 0.3); p.beamMat.opacity = 0.34;   // 빛기둥은 가늘게 (가까이 가도 화면을 덮지 않게)
      this._padModel(p, d.t);
      this.pads.push(p);
    }
  }
  _padModel(p, t) {
    const col = ITEMS[t].color, g = new THREE.Group(), own = this.own;
    const basic = (k = 1.7) => { const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(k) }); own.push(m); return m; };
    const geo = (x) => { own.push(x); return x; };
    const add = (gm, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo(gm), m); o.position.set(x, y, z); g.add(o); return o; };
    if (t === "repair") { add(new THREE.BoxGeometry(2.4, 0.8, 0.8), basic()); add(new THREE.BoxGeometry(0.8, 2.4, 0.8), basic()); }
    else if (t === "shield") {
      const hex = add(new THREE.CylinderGeometry(1.5, 1.5, 0.45, 6), basic(1.3)); hex.rotation.x = Math.PI / 2;
      const ir = add(new THREE.TorusGeometry(0.85, 0.12, 6, 6), basic(2.4)); ir.position.z = 0.28;
    } else if (t === "overcharge") {
      const sh = new THREE.Shape(); sh.moveTo(0.5, 1.5); sh.lineTo(-0.9, -0.1); sh.lineTo(-0.1, -0.1); sh.lineTo(-0.5, -1.5); sh.lineTo(0.9, 0.2); sh.lineTo(0.1, 0.2); sh.closePath();
      const eg = new THREE.ExtrudeGeometry(sh, { depth: 0.6, bevelEnabled: false }); eg.translate(0, 0, -0.3);
      add(eg, basic());
    } else {
      add(new THREE.SphereGeometry(0.55, 14, 10), basic(2));
      const a = add(new THREE.TorusGeometry(1.3, 0.1, 6, 28), basic(1.6)); a.rotation.x = Math.PI / 2;
      const b = add(new THREE.TorusGeometry(1.3, 0.1, 6, 28), basic(1.6)); b.rotation.y = Math.PI / 2;
    }
    // 받침: 바닥(또는 발판)에서 올라오는 기둥 + 넓은 원판 (색 고정, 깜빡임 없음)
    const pole = add(new THREE.CylinderGeometry(0.16, 0.16, 2.6, 6), basic(0.8), 0, -1.9, 0); pole.userData.fixed = true;
    p.g.remove(p.gem); p.g.add(g); p.gem = g;
    const disc = new THREE.Mesh(geo(new THREE.CylinderGeometry(2.3, 2.6, 0.35, 6)), basic(0.75)); disc.position.y = -3.2; p.g.add(disc);
    g.scale.setScalar(1.15);
  }

  // ── 비콘 (가운데 원통 구역) ──
  _beaconMake() {
    const w = this.s.world, tf = this.tf, R = tf.zoneR, H = tf.zoneY[1], gy = this.bgy, own = this.own;
    const g = (this.bg = new THREE.Group());
    const mat = (this.bmat = new THREE.MeshBasicMaterial({ color: 0xe8ecf4, fog: false }));
    const soft = (this.bsoft = new THREE.MeshBasicMaterial({ color: 0xe8ecf4, transparent: true, opacity: 0.14, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    const fillM = (this.bfillM = new THREE.MeshBasicMaterial({ color: 0x2f8cff, transparent: true, opacity: 0.55, depthWrite: false, fog: false }));
    const geo = (x) => { own.push(x); return x; };
    own.push(mat, soft, fillM);
    const ring = new THREE.Mesh(geo(new THREE.TorusGeometry(R, 0.28, 6, 72)), mat); ring.rotation.x = Math.PI / 2; ring.position.y = 0.35;
    const disc = new THREE.Mesh(geo(new THREE.CircleGeometry(R, 56)), soft); disc.rotation.x = -Math.PI / 2; disc.position.y = 0.22;
    const wall = new THREE.Mesh(geo(new THREE.CylinderGeometry(R, R, H, 48, 1, true)), soft); wall.position.y = H / 2;
    wall.material = new THREE.MeshBasicMaterial({ color: 0xe8ecf4, transparent: true, opacity: 0.05, depthWrite: false, side: THREE.DoubleSide, fog: false }); own.push(wall.material); this.bwall = wall.material;
    const top = new THREE.Mesh(geo(new THREE.TorusGeometry(R, 0.2, 6, 72)), mat); top.rotation.x = Math.PI / 2; top.position.y = H;
    const gem = (this.bgem = new THREE.Group());
    const oct = new THREE.Mesh(geo(new THREE.OctahedronGeometry(2.3, 0)), mat); gem.add(oct);
    const r1 = new THREE.Mesh(geo(new THREE.TorusGeometry(3.6, 0.14, 6, 40)), mat); r1.rotation.x = Math.PI / 2; gem.add(r1);
    const r2 = new THREE.Mesh(geo(new THREE.TorusGeometry(3.6, 0.14, 6, 40)), mat); r2.rotation.set(0.5, 0, 0.7); gem.add(r2);
    gem.position.y = this.bpos.y - gy;
    // 충전 기둥: 막대가 기운 쪽 팀 색으로 아래에서부터 차오른다 (한눈에 누가 앞서는지)
    const col = (this.bcol = new THREE.Mesh(geo(new THREE.CylinderGeometry(1.5, 1.5, 1, 14, 1, true)), fillM)); col.visible = false;
    g.add(ring, disc, wall, top, gem, col);
    g.position.set(this.bpos.x, gy, this.bpos.z);
    w.scene.add(g);
    this._bcol = new THREE.Color(0xe8ecf4); this._bcolT = new THREE.Color(0xe8ecf4);
  }
  _beaconTick(dt) {
    const H = this.tf.zoneY[1];
    const ctl = this.contested ? 3 : this.ctrl > 0 ? 0 : this.ctrl < 0 ? 1 : -1;
    this._bcolT.setHex(ctl === 3 ? 0xffb02e : ctl >= 0 ? TEAM_COLOR[ctl] : 0xe8ecf4);
    this._bcol.lerp(this._bcolT, Math.min(1, dt * 6));   // 색은 0.2초에 걸쳐 바뀐다 (번쩍임 없음)
    this.bmat.color.copy(this._bcol).multiplyScalar(1.5); this.bsoft.color.copy(this._bcol); this.bwall.color.copy(this._bcol);
    this.bgem.rotation.y += dt * 0.5;
    const a = Math.abs(this.bar);
    this.bcol.visible = a > 0.01;
    if (a > 0.01) {
      this.bfillM.color.setHex(TEAM_COLOR[this.bar > 0 ? 0 : 1]).multiplyScalar(1.3);
      this.bcol.scale.set(1, a * H * 0.9, 1); this.bcol.position.y = (a * H * 0.9) / 2;
    }
  }

  // ── 출현 · 재출격 자리 ──
  _spawn(a) {
    const list = this.tf.spawns[a.team], col = this.s.world.col, c = this.combat;
    let pick = null;
    if (this._slotSpawn) pick = list[(a.tfSlot || 0) % list.length];
    else {
      let bd = -1;
      for (const q of list) {
        _v.set(q[0], q[1], q[2]);
        let d = 1e9; for (const o of c.actors) if (o !== a && o.alive && (o.kind === "bot" || o.kind === "player")) d = Math.min(d, o.pos.distanceTo(_v));
        d += Math.random() * 3;
        if (d > bd && !col.blocked(_v, 1.8)) { bd = d; pick = q; }
      }
      pick = pick || list[0];
    }
    const p = new THREE.Vector3(pick[0], pick[1], pick[2]);
    for (let i = 0; i < 8 && col.blocked(p, 1.6); i++) p.y += 2;
    if (a.isPlayer) p.y = Math.min(p.y, pick[1]);
    return { pos: p, yaw: (this.tf.yaw[a.team] * Math.PI) / 180 };
  }

  _linkLeaders() {
    const c1 = this.fighters[1];
    const cap = c1.find((b) => b.tfRole === "cap") || c1[0];
    for (const b of c1) b.ai.leader = b.tfRole === "sup" ? (b === cap ? null : cap) : null;
  }

  // ── AI ──
  _steer(a, T) {
    const nav = this.nav, now = this.s.time, st = a.tfn || (a.tfn = { path: null, i: 0, t: -9, to: new THREE.Vector3() });
    if (nav.clear(a.pos, T, 1.2)) { st.path = null; return T; }
    if (!st.path || now - st.t > 1.5 || st.to.distanceToSquared(T) > 64) {
      st.path = nav.find(nav.nearest(a.pos), nav.nearest(T)); st.i = 0; st.t = now; st.to.copy(T);
    }
    const P = nav.pts, path = st.path;
    if (!path || !path.length) return T;
    for (let k = 0; k < 3 && st.i < path.length - 1 && (a.pos.distanceToSquared(P[path[st.i]]) < 36 || nav.clear(a.pos, P[path[st.i + 1]], 1.2)); k++) st.i++;
    return P[path[st.i]];
  }
  _pad(a, type, maxD) {
    let best = null, bd = maxD;
    for (const p of this.pads) if (p.active && p.type === type) { const d = p.pos.distanceTo(a.pos); if (d < bd) { bd = d; best = p; } }
    return best;
  }
  _padGrab(a) {
    let best = null, bd = 34;
    for (const p of this.pads) {
      if (!p.active || p.type === "repair") continue;
      const d = p.pos.distanceTo(a.pos);
      if (d >= bd) continue;
      let mine = true;   // 같은 팀에서 이 자리에 가장 가까운 기체만 간다
      for (const o of this.fighters[a.team]) if (o !== a && o.alive && o.kind === "bot" && o.pos.distanceTo(p.pos) < d - 4) { mine = false; break; }
      if (mine) { bd = d; best = p; }
    }
    return best;
  }
  _botGoal(a) {
    if (this.phase !== "play" || a.kind !== "bot") return null;
    const ai = a.ai, tg = ai.target, role = a.tfRole || "hunt", tf = this.tf, bp = this.bpos;
    if (a.hp < a.maxHp * 0.45) { const p = this._pad(a, "repair", 150); if (p) return this._steer(a, p.pos); }
    if (tg && ai.los && tg.pos.distanceTo(a.pos) < (role === "cap" ? 42 : 60)) return null;   // 마주친 적과는 교전
    const pp = this._padGrab(a);
    if (pp && !(role === "cap" && this.zoneN[a.team] <= 1 && Math.hypot(a.pos.x - bp.x, a.pos.z - bp.z) < tf.zoneR)) return this._steer(a, pp.pos);
    if (role === "cap") {
      const d2 = Math.hypot(a.pos.x - bp.x, a.pos.z - bp.z);
      if (d2 < tf.zoneR * 0.85 && a.pos.y > this.bgy && a.pos.y < this.bgy + tf.zoneY[1]) {   // 구역 안: 비콘 둘레를 천천히 돌며 버틴다
        const ph = this.s.time * 0.35 + (a.tfSlot || 0) * 2.1, h = a._hold || (a._hold = new THREE.Vector3());
        return h.set(bp.x + Math.cos(ph) * 5, bp.y + ((a.tfSlot || 0) % 2 ? 3 : -3), bp.z + Math.sin(ph) * 5);
      }
      return this._steer(a, bp);
    }
    if (role === "sup") {
      const L = ai.leader;
      if (!L || !L.alive) { a.tfRole = "hunt"; return null; }
      if (L.pos.distanceTo(a.pos) > 42) return this._steer(a, L.pos);
      return tg && !ai.los ? this._steer(a, tg.pos) : null;
    }
    // 공격: 가까운 적 (홀수 번째는 우리 비콘 쪽에 가까운 적을 노려 수비를 겸한다)
    let best = null, bd = 1e9;
    const base = a.tfSlot % 2 ? this.tf.spawns[a.team][0] : null;
    for (const o of this.fighters[1 - a.team]) {
      if (!o.alive) continue;
      const d = base ? Math.hypot(o.pos.x - base[0], o.pos.z - base[2]) : o.pos.distanceTo(a.pos);
      if (d < bd) { bd = d; best = o; }
    }
    return best ? this._steer(a, best.pos) : this._steer(a, bp);
  }

  // ── 사건 ──
  _onKill(a, k) {
    if (a.kind !== "bot" && a.kind !== "player") return;
    const t = a.team, h = this.s.hud, me = this.me;
    if (k && k !== a && k.team !== t && (k.kind === "bot" || k.kind === "player")) {
      this.tags[k.team]++;
      if (k === me) me.score += 100;
      h.feed(`${k.name} ▸ ${a.name}`, k === me ? "#ffd24a" : a === me ? "#ff6b5a" : TEAM_CSS[k.team]);
    } else h.feed(`${a.name} 추락`, "#9fb4c8");
    a.respawnT = TF.tagOut;
    if (this.tickets[t] > 0) this.tickets[t]--; else { a.respawns = false; a.respawnT = 0; }
  }
  _onPickup(a, type) {
    const c = this.combat;
    if (a.isPlayer) {
      if (type === "ping") { const i = a.items.lastIndexOf("ping"); if (i >= 0) a.items.splice(i, 1); }
      else if (type === "shield" || type === "overcharge") { const i = a.items.lastIndexOf(type); if (i >= 0) { a.sel = i; c.useItem(a, type); } }
    }
    if (type === "ping") {
      this.pingT[a.team] = TF.ping;
      if (a.team !== 0) for (const b of this.fighters[a.team]) if (b.kind === "bot" && !b._pingBuff) { b._pingBuff = true; b.ai.skill *= 1.12; }
    }
  }

  // ── 매 프레임 ──
  update(dt) {
    super.update(dt);
    if (this.state !== "run" || this.cut) return;
    const c = this.combat;
    this._beaconTick(dt);
    // 아이템 자리: 먹은 자리는 정해진 시간 뒤(수리 12 · 실드 20 · 과충전 24 · 레이더 24초) 같은 자리에서 다시
    for (const p of this.pads) { if (!p.active && !p._tf) { p.t = PAD_T[p.type]; p._tf = true; } else if (p.active) p._tf = false; }
    for (let i = 0; i < 2; i++) if (this.pingT[i] > 0 && (this.pingT[i] -= dt) <= 0 && i !== 0) for (const b of this.fighters[i]) if (b._pingBuff) { b._pingBuff = false; b.ai.skill /= 1.12; }
    this._special(dt);
    if (this.phase === "play") {
      this.rt += dt;
      this._beacon(dt);
      this._checkEnd();
    } else if ((this.pt -= dt) <= 0) {
      if (this.phase === "between") this._nextRound();
      else if (this.phase === "ready") this._go();
      else if (this.phase === "final") this._end();
    }
    void c;
  }
  // 역할 특수 능력: 쓰면 재충전 시간 뒤에 아이템 칸으로 다시 들어온다
  _special(dt) {
    const me = this.me, R = this.role;
    if (me.items.includes(R.sp)) { this.spT = -1; return; }
    if (!me.alive || this.phase !== "play") return;
    if (this.spT < 0) this.spT = R.cd;
    if ((this.spT -= dt) <= 0) { me.items.push(R.sp); this.spT = -1; this.s.game.sound.play("pickup", 0.6); }
  }
  _beacon(dt) {
    const c = this.combat, bp = this.bpos, tf = this.tf, n = this.zoneN;
    n[0] = n[1] = 0;
    const y0 = this.bgy + tf.zoneY[0], y1 = this.bgy + tf.zoneY[1];
    for (const t of [0, 1]) for (const a of this.fighters[t]) if (a.alive && a.pos.y > y0 - 1 && a.pos.y < y1 && Math.hypot(a.pos.x - bp.x, a.pos.z - bp.z) < tf.zoneR) n[t]++;
    this.contested = n[0] > 0 && n[1] > 0;
    this.ctrl = this.contested ? 0 : n[0] ? 1 : n[1] ? -1 : 0;
    if (this.ctrl) {
      const k = n[this.ctrl > 0 ? 0 : 1];
      this.bar = clamp(this.bar + (this.ctrl * dt / TF.capTime) * (1 + 0.3 * (k - 1)), -1, 1);
      if (this.ctrl > 0 && this.me.alive && n[0] && this.me.pos.y > y0 - 1 && Math.hypot(this.me.pos.x - bp.x, this.me.pos.z - bp.z) < tf.zoneR) { this.me.score += 8 * dt; this.holdPts += 8 * dt; }
    }
    if (this.bar >= 1) this._endRound(0, "beacon"); else if (this.bar <= -1) this._endRound(1, "beacon");
    void c;
  }
  _out(t) { return this.fighters[t].every((a) => !a.alive && !a.respawns); }
  _checkEnd() {
    const o0 = this._out(0), o1 = this._out(1);
    if (o0 && o1) return this._endRound(-1, "draw");
    if (o0) return this._endRound(1, "wipe");
    if (o1) return this._endRound(0, "wipe");
    if (this.rt >= TF.roundTime) {
      const b = this.bar, t = this.tickets;
      this._endRound(b > 0.02 ? 0 : b < -0.02 ? 1 : t[0] > t[1] ? 0 : t[1] > t[0] ? 1 : -1, "time");
    }
  }
  _endRound(win, why) {
    if (this.phase !== "play") return;
    const c = this.combat, me = this.me, g = this.s.game;
    this.phase = "between"; this.pt = TF.between; c.frozen = true; c.hold = true;
    if (win >= 0) { this.wins[win]++; if (win === 0) { me.score += 250; if (why === "beacon") GP.ev("capture"); } }
    this.log.push({ win, why, bar: this.bar, rt: this.rt });
    this.banner = { win, why, round: this.round };
    g.sound.play(win === 0 ? "lap" : win === 1 ? "warn" : "click", 0.8);
    if (this.wins[0] >= 2 || this.wins[1] >= 2 || this.log.length >= TF.rounds) { this.phase = "final"; this.pt = TF.between; }
  }
  _nextRound() {
    const c = this.combat, me = this.me, pl = this.s.player;
    this.round++; this.rt = 0; this.bar = 0; this.ctrl = 0; this.contested = false; this.banner = null;
    this.tickets = [this.n * TF.tickets, this.n * TF.tickets]; this.pingT = [0, 0];
    const plan = ENEMY_PLANS[(Math.random() * ENEMY_PLANS.length) | 0];
    this.fighters[1].forEach((b, i) => { b.tfRole = plan[i]; });
    this._linkLeaders();
    this._slotSpawn = true;
    for (const t of [0, 1]) for (const a of this.fighters[t]) {
      a.respawns = true; a.respawnT = 0; a.shield = 0; a.shieldT = 0; a.boostT = 0; a.overT = 0;
      if (a.kind === "bot") { if (a._pingBuff) { a._pingBuff = false; a.ai.skill /= 1.12; } a.tfn = null; }
      if (a.tfRole && a.kind === "bot" && a.ai.leader && a.tfRole !== "sup") a.ai.leader = null;
      c._respawn(a);
      if (a.kind === "bot") { a.model.position.copy(a.pos); a.ai.goal = null; }
    }
    this._slotSpawn = false;
    me.items.length = 0; me.items.push(this.role.sp); me.sel = 0; this.spT = -1;
    for (const p of this.pads) if (!p.active) { p.active = true; p.g.visible = true; p._tf = false; }
    this.phase = "ready"; this.pt = TF.ready; pl.frozen = true;
  }
  _go() {
    this.phase = "play"; this.combat.frozen = false; this.combat.hold = false; this.s.player.frozen = false;
    this.s.game.sound.play("go", 0.6);
  }

  _end() {
    if (this.state === "done") return;
    const c = this.combat, me = this.me, W = this.wins;
    const win = W[0] > W[1], draw = W[0] === W[1];
    if (win) me.score += 500;
    const sc = Math.round(me.score), rec = submitRecord(this.recKey, sc);
    this.won = win;
    const rows = [...this.fighters[0], ...this.fighters[1]].map((a) => ({ name: `${a.name} · ${a.team ? "홍팀" : "청팀"}`, me: a === me, vals: [Math.round(a.score), a.kills, a.deaths] }));
    this.finish({
      title: win ? "승리!" : draw ? "무승부" : "패배", sub: `팀 파이트 · ${this.s.map.name} · 라운드 ${W[0]} : ${W[1]}`,
      win: win || (draw ? undefined : false), record: rec, stars: win ? (W[1] === 0 ? 3 : 2) : W[0] > 0 || draw ? 1 : 0,
      board: { cols: ["점수", "태그", "탈락"], rows },
      lines: [{ label: "라운드 (청 : 홍)", value: `${W[0]} : ${W[1]}` }, { label: "팀 태그 (청 : 홍)", value: `${this.tags[0]} : ${this.tags[1]}` }, { label: "내 점수", value: `${sc}` }, { label: "최고 기록", value: `${records[this.recKey] || sc}` }],
    });
    void c;
  }
  get teamWin() { return this.state === "done" ? this.won === true : this.wins[0] > this.wins[1] || (this.wins[0] === this.wins[1] && this.bar > 0); }

  missionObjective(o) {
    o.pos = this.bpos; o.label = "비콘"; o.color = this.ctrl > 0 ? TEAM_CSS[0] : this.ctrl < 0 ? TEAM_CSS[1] : "#e8ecf4";
    return o;
  }

  // ── 화면 ──
  hud(h) {
    const u = h.u, L = h.L, s = this.s, c = this.combat, me = this.me, g = h.g;
    drawCombatHud(c, h);
    if (this.cut) return;
    this.hudCountdown(h);
    if (h.lvl === "off") return;
    const full = h.lvl === "full";
    const left = this.phase === "play" ? Math.max(0, TF.roundTime - this.rt) : this.phase === "ready" ? TF.roundTime : 0;
    h.timer(fmtTime(left), left < 15 && this.phase === "play" ? "#ff6b5a" : "#fff", "#ff3d5a");
    // 시계 양옆: 남은 부활 + 이긴 판 (● 이김 · ○ 아직)
    const tw = 78 * u, th = 32 * u, ty = L.t + 4 * u;
    h.plate(L.cx - 92 * u - tw, ty, tw, th, { accent: TEAM_CSS[0], skew: 0.16 });
    h.text(`${this.tickets[0]}`, L.cx - 100 * u, ty + 17 * u, { size: 20, align: "right", base: "middle", mono: true, color: "#8cc4ff", shadow: false });
    h.plate(L.cx + 92 * u, ty, tw, th, { accent: TEAM_CSS[1], side: "right", skew: 0.16 });
    h.text(`${this.tickets[1]}`, L.cx + 104 * u, ty + 17 * u, { size: 20, base: "middle", mono: true, color: "#ff8a94", shadow: false });
    for (let k = 0; k < 2; k++) for (const t of [0, 1]) {
      const x = t ? L.cx + (96 + k * 14) * u : L.cx - (96 + k * 14) * u, y = ty + th + 9 * u;
      g.beginPath(); g.arc(x, y, 4.2 * u, 0, 7);
      if (this.wins[t] > k) h.fill2(TEAM_CSS[t], 2); else { g.lineWidth = 2 * u; g.strokeStyle = TEAM_CSS[t]; g.stroke(); }
    }
    // 비콘 막대 (나침반 아래): 왼쪽 청 · 오른쪽 홍, 가운데 표시는 지금 누가 잡고 있는지
    const bw = 250 * u, bh = 11 * u, bx = L.cx - bw / 2, by = L.subY + 8 * u;
    g.fillStyle = "rgba(6,10,22,0.82)"; g.fillRect(bx - 2 * u, by - 2 * u, bw + 4 * u, bh + 4 * u);
    if (this.bar > 0) { g.fillStyle = TEAM_CSS[0]; g.fillRect(L.cx - (this.bar * bw) / 2, by, (this.bar * bw) / 2, bh); }
    else if (this.bar < 0) { g.fillStyle = TEAM_CSS[1]; g.fillRect(L.cx, by, (-this.bar * bw) / 2, bh); }
    g.fillStyle = "rgba(255,255,255,0.85)"; g.fillRect(L.cx - 1 * u, by - 4 * u, 2 * u, bh + 8 * u);
    const hc = this.contested ? "#ffb02e" : this.ctrl > 0 ? TEAM_CSS[0] : this.ctrl < 0 ? TEAM_CSS[1] : "#e8ecf4";
    g.beginPath(); g.moveTo(L.cx, by + bh + 3 * u); g.lineTo(L.cx + 6 * u, by + bh + 12 * u); g.lineTo(L.cx - 6 * u, by + bh + 12 * u); g.closePath(); h.fill2(hc, 1.5);
    // 역할 특수 능력 (왼쪽 위)
    const R = this.role, has = me.items.includes(R.sp), sw = 150 * u, sh = 34 * u, sx = L.l, sy = L.t;
    h.plate(sx, sy, sw, sh, { accent: has ? "#ffd24a" : "#5b6880", skew: 0.2 });
    h.text(R.icon, sx + 22 * u, sy + sh / 2 + 1 * u, { size: 20, align: "center", base: "middle", color: has ? "#ffd24a" : "#8090a8", shadow: false });
    h.text(`${R.name} · ${R.spName}`, sx + 38 * u, sy + 12 * u, { size: 11.5, base: "middle", color: has ? "#fff" : "#9aa8bd", shadow: false });
    if (has) h.text(`[${h.keyName("item", "아이템 버튼").replace(/ 키$/, "").replace(/ 버튼$/, "")}] 사용`, sx + 38 * u, sy + 25 * u, { size: 10.5, base: "middle", color: "#ffd24a", shadow: false });
    else h.bar(sx + 38 * u, sy + 21 * u, sw - 50 * u, 6 * u, this.spT < 0 ? 0 : 1 - this.spT / R.cd, "#7a8aa8");
    // 비콘 · 아군 역할 표시 · 레이더
    if (me.alive) {
      const d = this.bpos.distanceTo(me.pos);
      if (d > this.tf.zoneR + 4) h.marker(this.bpos, s.camera, hc, "비콘", d);
      if (this.pingT[0] > 0) for (const a of this.fighters[1]) if (a.alive) h.marker(a.pos, s.camera, TEAM_CSS[1], "", a.pos.distanceTo(me.pos));
      if (full) for (const a of this.fighters[0]) {
        if (a === me || !a.alive) continue;
        const sp = h.project(a.pos, s.camera, h._s), dd = a.pos.distanceTo(s.camera.position);
        if (sp.on && dd < 160) h.text(ROLE_GLYPH[a.tfRole] || "", sp.x, sp.y - clamp(900 / dd, 20, 60) * u, { size: 13, align: "center", color: TEAM_CSS[0] });
      }
    }
    // 판 시작 · 끝 안내
    if (this.phase === "ready") {
      const n = Math.ceil(this.pt);
      h.text(`ROUND ${this.round}`, L.cx, h.H * 0.3, { size: 22, align: "center", color: "#ffd24a" });
      if (n >= 1 && n <= 3) h.text(String(n), L.cx, h.H * 0.4, { size: 96, align: "center", base: "middle", color: n === 1 ? "#ff8a2a" : "#ffd24a" });
    } else if ((this.phase === "between" || this.phase === "final") && this.banner) {
      const b = this.banner, col = b.win === 0 ? TEAM_CSS[0] : b.win === 1 ? TEAM_CSS[1] : "#cfd8e3";
      h.banner(`라운드 ${b.round} · ${b.win === 0 ? "청팀 승리" : b.win === 1 ? "홍팀 승리" : "무승부"}`, h.H * 0.3, col, 26);
      h.text(WHY[b.why], L.cx, h.H * 0.3 + 34 * u, { size: 14, align: "center", color: "#cfd8e3" });
    }
  }

  dispose() {
    const w = this.s.world;
    if (this.bg) w.scene.remove(this.bg);
    for (const o of this.own) if (o.dispose) o.dispose();
    for (const b of this.buffs) void b;
    super.dispose();
  }
}
