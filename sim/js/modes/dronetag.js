// 드론 태그 (게임 모드 "dronetag") — 링 점령전. cfg.tagLevel = 1~15. 전용 맵(maps/tag_*.js)에서만 열린다
//  규칙은 한 줄: 링 안에 머물러 점령하고, 점령한 링마다 초당 1점 — 먼저 목표 점수에 닿는 팀이 이긴다
//  · 링 3개(가운데 하나는 높은 단계에서 자리를 옮김). 링 안에 우리 편만 있으면 호가 우리 색으로 차오르고, 다 차면 우리 링.
//    적만 있으면 거꾸로 적 색으로. 양쪽이 같이 있으면 겨루는 중(호박색 호가 멈춤)
//  · 링 색 = 주인(흰색 = 주인 없음, 파랑 = 우리, 빨강 = 적). 호가 차는 속도는 링 안 인원이 늘수록 빨라진다(한 기 기준 cap 초)
//  · 4(나 + AI 3) 대 3~5. 무기 사용, 격추되면 3초(AI 4.5초) 뒤 우리 진영 패드에서 재출격
//  AI 임무(판마다·주기적으로 바뀜): 점령(cap) · 사냥(hunt: 링 안 적을 노림) · 우회(flank: 옆에서 높이 돌아 들어옴)
//   · 매복(ambush: 링 옆 높은 곳에서 기다렸다 덮침) · 미끼(bait: 적을 끌어내 아군 쪽으로 물러남). 높은 단계에서는 집중 사격(한 적을 함께 노림)과 임무 교대
//  별: 1 승리 · 2 목표 점수의 25% 이상 앞섬 · 3 목표 점수의 50% 이상 앞섬
import * as THREE from "../../vendor/three.module.min.js";
import { registerMode } from "../session.js";
import { CombatMode } from "./combatmode.js";
import { TEAM_COLOR, TEAM_CSS } from "../combat.js";
import { drawCombatHud } from "../combathud.js";
import { fmtTime, records, save } from "../config.js";
import { SkyNav, NavDriver } from "./ctfnav.js";
import { tagArenaOf } from "./ctfsites.js";
import { PulseRings, ZoneRing } from "./ctfvis.js";

// ── 단계 표 ──
// 드론 태그 = 거점 점령전 (링 3개). 15단계 난이도 표 + 기록·잠금 해제
//  기록(records): tagA:<n> = 그 단계에서 받은 최고 별(0~3, 1 이상이면 통과 → 다음 단계 열림), tagAs:<n> = 최고 점수(우리 팀 점수)
//  (예전 '팀 코인 쟁탈' 기록 키를 그대로 쓴다: 저장된 진행은 유지, 의미만 '링 점령전'으로 바뀜. 팩맨식 tagB 기록은 더 읽지 않는다)

// 전술: cap 점령 · hold 지키기(항상 켜짐) · hunt 사냥 · flank 옆길 우회 · ambush 매복 · bait 미끼 · (focus 집중 사격은 L.focus)
//  단계 값: map 맵 · target 이기는 점수 · time 제한(초) · R 링 반지름(m) · cap 한 기가 점령(0→1)하는 데 걸리는 초 · mv 가운데 링이 자리를 옮기는 주기(0 = 고정)
//  foes 적 수(우리 편은 나 + AI 3) · aces/jets 적 중 에이스·전투기 수 · rank 적 기준 계급 · skill 적 실력 배율 · tac 쓰는 전술 · focus 집중 사격 · swap 역할 바꾸는 주기(초)
const NAMES = ["첫 점령", "두 번째 링", "높은 곳의 링", "옥상 쟁탈", "움직이는 가운데", "옆구리를 노려라", "매복 경보", "빈틈 없는 수비", "미끼와 덫", "숨 막히는 맞불", "세 링 독점", "정예 편대", "빠른 이동 링", "그림자 사냥", "최강 점령군"];
const MAPS_BY_N = (n) => (n % 2 ? "tag_nexus" : "tag_roofs");
const LV = (n) => {
  const k = n - 1;
  return {
    name: NAMES[k], map: MAPS_BY_N(n),
    target: 100 + 9 * n, time: n < 6 ? 210 : 200,
    R: Math.round(18 - k * 0.32), cap: +(5.2 - k * 0.14).toFixed(1),
    mv: n < 5 ? 0 : n < 9 ? 45 : n < 13 ? 35 : 28,
    foes: n <= 2 ? 3 : n <= 11 ? 4 : 5,
    aces: Math.max(0, Math.min(4, Math.floor((n - 2) / 3))), jets: n >= 10 ? 1 : 0,
    rank: Math.min(10, Math.round(0.5 + n * 0.62)), skill: +(0.62 + n * 0.045).toFixed(2),
    tac: n < 3 ? ["cap"] : n < 5 ? ["cap", "hunt"] : n < 8 ? ["cap", "hunt", "flank"] : n < 11 ? ["cap", "hunt", "flank", "ambush"] : ["cap", "hunt", "flank", "ambush", "bait"],
    focus: n >= 6, swap: n < 4 ? 0 : Math.round(40 - n * 1.6),
  };
};
const TEAM = Array.from({ length: 15 }, (_, i) => LV(i + 1));
const TAG_N = 15;
const TAC_NAME = { cap: "점령", hunt: "사냥", flank: "우회", ambush: "매복", bait: "미끼" };
const VAR = { team: { key: "tagA", list: TEAM, name: "거점 점령전", short: "링 점령", icon: "◎" } };

const tagStars = (v, n) => records[`${VAR[v].key}:${n}`] | 0;
const tagBest = (v, n) => records[`${VAR[v].key}s:${n}`] | 0;
const tagUnlocked = (v, n) => n <= 1 || tagStars(v, n - 1) >= 1;
// 이번 판 기록: 별과 점수 중 더 좋은 것만 남긴다. 처음 통과했으면 true
function tagSubmit(v, n, stars, score) {
  const k = `${VAR[v].key}:${n}`, ks = `${VAR[v].key}s:${n}`, first = stars >= 1 && !(records[k] >= 1);
  let ch = false;
  if (stars > (records[k] | 0)) { records[k] = stars; ch = true; }
  if (score > (records[ks] | 0)) { records[ks] = Math.round(score); ch = true; }
  if (ch) save();
  return { first, best: records[ks] | 0, newBest: ch };
}

const NEUTRAL = 0xb8c4d8, RING_H = 26, ZY = 13;
const CALL = ["푸른 깃", "새벽별", "한울", "바람개비", "먹구름", "여우비", "번개", "그림자", "서리", "불씨"];
const V3 = (a) => new THREE.Vector3(a[0], a[1], a[2]);
const _v = new THREE.Vector3(), _u = new THREE.Vector3();
const pick = (arr) => arr[(Math.random() * arr.length) | 0];

export class TagTeamMode extends CombatMode {
  constructor(session, cfg) {
    super(session, cfg);
    this.lv = Math.max(1, Math.min(TAG_N, cfg.tagLevel | 0 || 1));
    this.L = TEAM[this.lv - 1];
    cfg.level = this.L.rank;
    this.duration = this.L.time;
    this.title = `드론 태그 · ${this.lv}단계 · ${this.L.name}`;
    this.score = [0, 0]; this.held = [0, 0]; this.endT = -1;
    this.stats = { flips: [0, 0], kills: 0, teleports: 0, replans: 0, firstContact: -1, swaps: 0, focus: 0, roles: {}, scoreLog: [], events: [], myIn: 0 };
    this._logT = 0; this.focus = [null, null]; this._focusT = [0, 0];
  }

  start() {
    const s = this.s, w = s.world, L = this.L, A = tagArenaOf(s.map.id);
    this.A = A;
    const c = this.initCombat({
      onKill: (a, k) => this._onKill(a, k),
      onDamage: (a, amt, k) => { if (k && a && k.team !== a.team && this.stats.firstContact < 0 && (a.kind === "player" || a.kind === "bot")) this.stats.firstContact = this.time; },
      spawnPoint: (a) => this._spawn(a),
      botGoal: (a) => this._botGoal(a),
    });
    c.multi = true;
    this.nav = new SkyNav(w);
    this.drv = new NavDriver(this.nav, w, (a) => this._spawn(a).pos);
    // 링
    this.Z = A.zones.map((z, i) => {
      const p = V3(z.p), alts = (z.alt || []).map(V3);
      const Zn = { i, p, home: p.clone(), cyc: [p.clone(), ...alts], ci: 0, val: 0, owner: -1, nB: 0, nR: 0, ring: new ZoneRing(w.scene, L.R, RING_H), nextT: L.mv };
      Zn.ring.place(p); Zn.ring.set(NEUTRAL, NEUTRAL, 0, false);
      return Zn;
    });
    // 옮겨 갈 자리 표시 (가운데 링이 움직일 때만): 은은한 흰 판
    this.mid = this.Z.find((z) => z.cyc.length > 1) || null;
    if (this.mid && L.mv > 0) {
      this.nextMark = new PulseRings(w.scene, this.mid.cyc[1].clone().setY(w.h(this.mid.cyc[1].x, this.mid.cyc[1].z)), 0xffffff, L.R * 0.8);
    }
    // 진영 표지
    this.homes = A.spawns.map((list, t) => {
      const sp = list.map(V3), cx = sp.reduce((q, p) => q + p.x, 0) / sp.length, cz = sp.reduce((q, p) => q + p.z, 0) / sp.length;
      return { sp, rings: new PulseRings(w.scene, new THREE.Vector3(cx, w.h(cx, cz), cz), TEAM_COLOR[t], 16) };
    });
    // 나 · 팀원
    const sp = this._spawn(this.me);
    this.placePlayer(sp.pos, sp.yaw);
    this.teams = [[this.me], []];
    const nb = [3, L.foes];
    for (let t = 0; t < 2; t++) for (let i = 0; i < nb[t]; i++) {
      const kind = t === 0 ? "ace" : i < L.aces ? "ace" : i < L.aces + L.jets ? "jet" : "grunt";
      const b = c.spawnBot({ kind, team: t, respawns: true, rank: t ? L.rank : undefined, hpScale: kind === "grunt" ? 100 / 70 : t === 0 ? 1.15 : 1, name: `${t ? "홍" : "청"} ${CALL[(i + t * 5) % CALL.length]}` });
      if (t) b.ai.skill *= L.skill;
      b.tg = { role: "cap", stage: 0, ring: -1, t0: 0, until: 0, swapT: this.L.swap ? this.L.swap * (0.5 + Math.random()) : 1e9, orb: Math.random() * 6.28, orbT: 0, tx: new THREE.Vector3(), goal: new THREE.Vector3() };
      this.teams[t].push(b);
      const p = this._spawn(b).pos; b.pos.copy(p); b.model.position.copy(p);
      this._assign(b, true);
    }
    c.scatterPickups(6);
  }

  // ── 출격: 지금 싸움이 있는 링 쪽 패드 ──
  _hot(t) {
    let best = null, bs = -1;
    for (const z of this.Z) { const sc = (z.nB && z.nR ? 3 : 0) + (z.owner === 1 - t ? 2 : z.owner < 0 ? 1 : 0) + Math.random() * 0.5; if (sc > bs) { bs = sc; best = z; } }
    return best;
  }
  _spawn(a) {
    const t = a.team === 1 ? 1 : 0, H = this.homes[t], z = this.Z ? this._hot(t) : null;
    let p = H.sp[2];
    if (z) { let bd = 1e9; for (const q of H.sp) { const d = Math.abs(q.x - z.p.x); if (d < bd) { bd = d; p = q; } } }
    const pos = p.clone(); pos.x += (Math.random() - 0.5) * 5; pos.z += (Math.random() - 0.5) * 3;
    for (let i = 0; i < 8 && this.s.world.col.blocked(pos, 1.8); i++) pos.y += 2.5;
    if (a.nv) this.drv.reset(a);
    return { pos, yaw: Math.atan2(pos.x, pos.z) };
  }

  // ── AI: 임무 정하기 ──
  _zScore(a, z) {
    const t = a.team, mates = this.teams[t].filter((o) => o !== a && o.alive && o.tg && o.tg.ring === z.i).length;
    let sc = 40 - a.pos.distanceTo(z.p) * 0.12 - mates * 18;
    if (z.owner === t && z.val * (t ? -1 : 1) > 0.95 && !(z.nR > z.nB)) sc -= 30;    // 이미 우리 링이고 안전하면 덜 급하다
    if (z.owner !== t) sc += 12;
    if (z.nR && t === 0 || z.nB && t === 1) sc += 6;
    return sc;
  }
  _bestRing(a, enemyOnly) {
    let best = null, bs = -1e9;
    for (const z of this.Z) { if (enemyOnly && z.owner === a.team) continue; const sc = this._zScore(a, z); if (sc > bs) { bs = sc; best = z; } }
    return best || this.Z[0];
  }
  _assign(a, first = false) {
    const g = a.tg, L = this.L, t = a.team, tac = L.tac;
    const mine = this.score[t], theirs = this.score[1 - t], behind = mine < theirs - 8;
    const pool = [];
    for (const r of tac) {
      let wgt = r === "cap" ? 3 : r === "hunt" ? 2 : r === "flank" ? (behind ? 3 : 2) : r === "ambush" ? 1.5 : 1.2;
      if (r === g.role && !first) wgt *= 0.25;
      if (t === 0 && (r === "bait")) wgt *= 0.5;
      pool.push([r, wgt]);
    }
    let sum = pool.reduce((q, p) => q + p[1], 0), x = Math.random() * sum, role = pool[0][0];
    for (const [r, wgt] of pool) { x -= wgt; if (x <= 0) { role = r; break; } }
    if (first && this.teams[t].indexOf(a) <= 1) role = "cap";           // 각 팀 처음 두 기는 항상 점령으로 시작
    g.role = role; g.stage = 0; g.t0 = this.time; g.orbT = 0; g.until = this.time + 14 + Math.random() * 10; g.ring = this._bestRing(a, false).i;
    g.swapT = L.swap ? this.time + L.swap * (0.6 + Math.random() * 0.8) : 1e9;
    this.stats.roles[role] = (this.stats.roles[role] | 0) + 1;
    if (!first) { this.stats.swaps++; this.drv.reset(a); }
  }

  _enemies(a) { return this.teams[1 - a.team].filter((o) => o.alive); }
  _inRing(p, z, r = 0) { return Math.hypot(p.x - z.p.x, p.z - z.p.z) < this.L.R + r && Math.abs(p.y - z.p.y) < ZY; }

  // 집중 사격: 팀마다 2초에 한 번, 링 안에 있는 적 중 체력이 낮은 쪽을 정한다
  _pickFocus(t) {
    if (this.time < this._focusT[t]) return;
    this._focusT[t] = this.time + 2;
    let best = null, bs = -1;
    for (const e of this.teams[1 - t]) {
      if (!e.alive) continue;
      let sc = (1 - e.hp / e.maxHp) * 40 + 10;
      for (const z of this.Z) if (this._inRing(e.pos, z, 4)) { sc += 25; break; }
      let near = 0; for (const o of this.teams[t]) if (o.alive && o.pos.distanceTo(e.pos) < 90) near++;
      sc += near * 6;
      if (sc > bs) { bs = sc; best = e; }
    }
    if (best !== this.focus[t]) { this.focus[t] = best; if (best) this.stats.focus++; }
  }

  _botGoal(a) {
    if (this.state !== "run" || !a.tg) return null;
    const g = a.tg, ai = a.ai, L = this.L, t = a.team, now = this.time, drv = this.drv;
    // 임무 교대
    if (now > g.until || (L.swap && now > g.swapT)) this._assign(a);
    if (L.focus) this._pickFocus(t);
    const foc = L.focus ? this.focus[t] : null;
    // 지금 가까이서 싸우는 중이면 그 자리에서 맞선다 (링에 묶인 채)
    const tg = ai.target, near = tg && tg.alive && ai.los ? tg.pos.distanceTo(a.pos) : 1e9;
    const myRing = this.Z.find((z) => this._inRing(a.pos, z, 3));
    let ring = this.Z[g.ring] || this.Z[0];
    if (foc && foc.alive && g.role !== "cap" && a.pos.distanceTo(foc.pos) < 95 && g.role !== "bait") { ai.target = foc; ai.los = this.combat._vis(a.pos, foc, 1.5); }
    const fight = (z, why) => { ai.leash = z.p; ai.leashR = L.R * 1.6; };
    ai.leash = null;
    if (near < 24 && g.role !== "bait") { if (myRing) fight(myRing); return null; }
    switch (g.role) {
      case "hunt": {
        // 링 안(또는 곧 들어갈) 적 중 가까운 쪽을 쫓는다
        let best = null, bs = 1e9;
        for (const e of this._enemies(a)) { const d = e.pos.distanceTo(a.pos) - (this.Z.some((z) => this._inRing(e.pos, z, 8)) ? 40 : 0); if (d < bs) { bs = d; best = e; } }
        if (!best) break;
        ai.target = best; ai.los = this.combat._vis(a.pos, best, 1.5);
        if (a.pos.distanceTo(best.pos) < ai.range + 10 && ai.los) return null;
        return drv.go(a, "h" + best.name, _u.copy(best.pos), true);
      }
      case "flank": {
        if (g.stage === 0) {
          const side = a.name.length % 2 ? 1 : -1, off = Math.max(34, L.R * 2.6);
          _u.set(-(ring.p.z - this.homes[t].sp[2].z), 0, ring.p.x - this.homes[t].sp[2].x).normalize();       // 진영→링 방향에 수직
          g.tx.copy(ring.p).addScaledVector(_u, off * side); g.tx.y = ring.p.y + 10;
          if (this.s.world.col.blocked(g.tx, 2.5)) g.tx.y += 8;
          g.stage = 1; g.t0 = now; drv.reset(a);
        }
        if (g.stage === 1) {
          if (a.pos.distanceTo(g.tx) < 14 || now - g.t0 > 9) { g.stage = 2; g.t0 = now; drv.reset(a); } else return drv.go(a, "fx" + ring.i, g.tx, true);
        }
        ring = this._bestRing(a, true); g.ring = ring.i;
        break;
      }
      case "ambush": {
        if (g.stage === 0) {
          const away = _u.copy(ring.p).sub(this.homes[1 - t].sp[2]).setY(0).normalize();                    // 적 진영 반대쪽(링 너머)
          g.tx.copy(ring.p).addScaledVector(away, -L.R * 1.3).setY(ring.p.y + 8);
          if (this.s.world.col.blocked(g.tx, 2.5)) g.tx.y += 8;
          g.stage = 1; g.t0 = now; drv.reset(a);
        }
        if (g.stage === 1) {
          const enemyIn = this._enemies(a).some((e) => this._inRing(e.pos, ring, 6));
          if (a.pos.distanceTo(g.tx) > 10) return drv.go(a, "ax" + ring.i, g.tx, true);
          ai.leash = g.tx; ai.leashR = 16;
          if (enemyIn || now - g.t0 > 13) { g.stage = 2; drv.reset(a); } else { g.orb += 0.02; return _v.copy(g.tx).add(_u.set(Math.cos(g.orb) * 3, 0, Math.sin(g.orb) * 3)); }
        }
        break;
      }
      case "bait": {
        const foes = this._enemies(a);
        if (g.stage === 0) {
          let best = null, bs = 1e9;
          for (const e of foes) { const d = e.pos.distanceTo(a.pos); if (d < bs) { bs = d; best = e; } }
          if (!best) break;
          ai.target = best; ai.los = this.combat._vis(a.pos, best, 1.5);
          if (a.pos.distanceTo(best.pos) < 55 && ai.los) { g.stage = 1; g.t0 = now; drv.reset(a); }
          else return drv.go(a, "bt" + best.name, _u.copy(best.pos), true);
        }
        if (g.stage === 1) {
          // 아군이 가장 모인 링으로 물러난다 (뒤쫓는 적을 아군 사격 속으로 끌어들임)
          let bz = ring, bs = -1;
          for (const z of this.Z) { const n = z.nB * (t ? 0 : 1) + z.nR * (t ? 1 : 0) + (z.owner === t ? 1 : 0); if (n > bs) { bs = n; bz = z; } }
          g.tx.copy(bz.p).setY(bz.p.y);
          if (now - g.t0 > 6 || a.pos.distanceTo(g.tx) < L.R) { g.stage = 2; }
          else return drv.go(a, "bb" + bz.i, g.tx, true);
        }
        break;
      }
      default: break;
    }
    // 점령(기본): 링 안에서는 링 안을 천천히 돌며 버틴다
    ring = g.role === "cap" ? (this.Z[g.ring] || ring) : ring;
    if (g.role === "cap" && now - g.t0 > 1 && this._zScore(a, ring) < 10) { g.ring = this._bestRing(a, false).i; ring = this.Z[g.ring]; drv.reset(a); }
    if (this._inRing(a.pos, ring, -2)) {
      fight(ring);
      if (tg && tg.alive && ai.los && near < 55) return null;
      if (now > g.orbT) { g.orb += 1.3 + Math.random(); g.orbT = now + 2.5; }
      _v.set(Math.cos(g.orb) * L.R * 0.45, 2, Math.sin(g.orb) * L.R * 0.45).add(ring.p); return g.goal.copy(_v);
    }
    return drv.go(a, "z" + ring.i + "@" + ring.ci, ring.p, true);
  }

  _onKill(a, k) {
    if (a.kind !== "player" && a.kind !== "bot") return;
    if (a.team < 2) a.respawnT = a.isPlayer ? 3 : 4.5;
    if (k && k !== a && k.team !== a.team && k.team < 2) { this.stats.kills++; k.score += 100; }
  }

  // ── 진행 ──
  _ev(s) { const E = this.stats.events; if (E.length < 200) E.push(`${this.time.toFixed(1)}s ${s}`); }
  update(dt) {
    super.update(dt);
    if (this.state !== "run" || this.cut || !this.Z) return;
    const w = this.s.world, c = this.combat, L = this.L, cam = this.s.camera;
    this.drv.tick(dt, this.combat.actors.filter((a) => a.kind === "bot" && a.tg));
    this.stats.teleports = this.drv.stats.teleports; this.stats.replans = this.drv.stats.replans;
    for (const z of this.Z) { z.nB = 0; z.nR = 0; }
    for (const a of c.actors) {
      if (!a.alive || (a.kind !== "player" && a.kind !== "bot") || a.stunT > 0 || a.team > 1) continue;
      for (const z of this.Z) if (this._inRing(a.pos, z, a.radius)) { if (a.team === 0) z.nB++; else z.nR++; if (a.isPlayer) this.stats.myIn += dt; }
    }
    this.held[0] = this.held[1] = 0;
    for (const z of this.Z) {
      const only = z.nB && !z.nR ? 0 : z.nR && !z.nB ? 1 : -1;
      if (only >= 0) {
        const n = only ? z.nR : z.nB, rate = (1 + 0.35 * (n - 1)) / L.cap, dv = rate * dt * (only ? -1 : 1);
        const old = z.val;
        z.val = Math.max(-1, Math.min(1, z.val + dv));
        // 주인 바뀜: 가득 차면 그 팀 링, 0 을 지나면 주인 없음
        let ow = z.owner;
        if (z.val >= 1) ow = 0; else if (z.val <= -1) ow = 1;
        else if (z.owner === 0 && z.val <= 0) ow = -1; else if (z.owner === 1 && z.val >= 0) ow = -1;
        if (ow !== z.owner) { this._flip(z, ow); }
        void old;
      }
      if (z.owner >= 0) { this.held[z.owner]++; this.score[z.owner] += dt; }
      const col = z.owner < 0 ? NEUTRAL : TEAM_COLOR[z.owner];
      z.ring.set(col, z.val >= 0 ? TEAM_COLOR[0] : TEAM_COLOR[1], Math.abs(z.val), z.nB > 0 && z.nR > 0);
      z.ring.setVisible(cam.position.distanceToSquared(z.p) < 700 * 700);
    }
    // 가운데 링 이동
    if (this.mid && L.mv > 0) {
      const z = this.mid;
      if ((z.nextT -= dt) <= 0) {
        z.nextT = L.mv; z.ci = (z.ci + 1) % z.cyc.length;
        z.p.copy(z.cyc[z.ci]); z.ring.place(z.p); z.val = 0; if (z.owner >= 0) this._flip(z, -1, true); z.owner = -1;
        const nx = z.cyc[(z.ci + 1) % z.cyc.length];
        this.nextMark.g.position.set(nx.x, w.h(nx.x, nx.z), nx.z);
        for (const t of this.teams) for (const b of t) if (b.nv) this.drv.reset(b);
        this.s.game.sound.play("gate");
        this.s.fx.ring(z.p, 0xffffff, L.R * 0.9, 0.6);
      }
    }
    for (let t = 0; t < 2; t++) this.homes[t].rings.update(this.time, cam.position.distanceToSquared(this.homes[t].rings.g.position) < 420 * 420);
    if (this.nextMark) this.nextMark.update(this.time, true);
    if ((this._logT -= dt) <= 0) { this._logT = 15; this.stats.scoreLog.push(`${Math.round(this.time)}s ${Math.round(this.score[0])}:${Math.round(this.score[1])}`); }
    if (this.endT > 0 && (this.endT -= dt) <= 0) return this._end();
    if (this.endT < 0 && (this.score[0] >= L.target || this.score[1] >= L.target || this.time >= this.duration)) { this.endT = 0.01; }
  }
  _flip(z, ow, silent) {
    const old = z.owner; z.owner = ow;
    if (silent) return;
    if (ow >= 0) { this.stats.flips[ow]++; this._ev(`ring${z.i} → ${ow ? "red" : "blue"}`); this.s.fx.ring(z.p, TEAM_COLOR[ow], this.L.R * 1.1, 0.7); this.s.game.sound.play(ow === 0 ? "lap" : "warn", 0.9); }
    else if (old >= 0) { this._ev(`ring${z.i} lost by ${old ? "red" : "blue"}`); this.s.fx.ring(z.p, NEUTRAL, this.L.R, 0.5); }
  }
  onGo() { this.s.hud.say("링 안에 머물러 점령하세요 · 링마다 초당 1점", "#ffd24a", 4.5); }
  nearEnd() { return this.endT < 0 && this.duration - this.time < 25; }

  _end() {
    if (this.state === "done") return;
    const L = this.L, me = this.me, a = Math.round(this.score[0]), b = Math.round(this.score[1]), diff = a - b;
    const win = diff > 0 && (this.score[0] >= L.target || this.time >= this.duration || this.score[0] > this.score[1]);
    const stars = win ? 1 + (diff >= L.target * 0.25 ? 1 : 0) + (diff >= L.target * 0.5 ? 1 : 0) : 0;
    const rec = tagSubmit("team", this.lv, stars, a);
    const next = win && this.lv < TAG_N ? this.lv + 1 : null;
    this.won = win; this.stats.final = [a, b];
    const rows = this.combat.actors.filter((x) => x.kind === "bot" || x.kind === "player").sort((x, y) => x.team - y.team || y.kills - x.kills)
      .map((x) => ({ name: `${x.name}${x.isPlayer ? " (나)" : ""} · ${x.team === 0 ? "청" : "홍"}`, me: x.isPlayer, vals: [x.kills, x.deaths] }));
    this.finish({
      title: win ? "승리!" : diff === 0 ? "무승부" : "패배", sub: `링 점령전 ${this.lv}단계 · ${L.name} · ${a} : ${b}`,
      win, stars, record: rec.newBest && a > 0, board: { cols: ["격추", "피격추"], rows },
      lines: [{ label: "점수 (우리 : 적)", value: `${a} : ${b} (목표 ${L.target})` }, { label: "링을 빼앗은 횟수", value: `${this.stats.flips[0]} (적 ${this.stats.flips[1]})` },
        { label: "내가 링 안에 있던 시간", value: `${Math.round(this.stats.myIn)}초` }, { label: "내 격추 / 피격추", value: `${me.kills} / ${me.deaths}` }, { label: "경기 시간", value: fmtTime(this.time) }, { label: "최고 점수", value: `${rec.best}` },
        ...(win && rec.first && next ? [{ label: "잠금 해제", value: `${next}단계 · ${TEAM[next - 1].name}` }] : [])],
      tag: { variant: "team", level: this.lv, next, nextName: next ? TEAM[next - 1].name : "", passed: win },
    });
  }

  // HUD 목표: 가장 급한 링
  missionObjective(o) {
    if (!this.Z || this.state !== "run") return null;
    const me = this.me; let best = null, bs = -1e9;
    for (const z of this.Z) { const sc = (z.owner !== 0 ? 30 : 0) - me.pos.distanceTo(z.p) * 0.2 + (z.nR && z.owner === 0 ? 20 : 0); if (sc > bs) { bs = sc; best = z; } }
    if (!best) return null;
    o.pos = this._objP || (this._objP = new THREE.Vector3()); o.pos.copy(best.p);
    o.label = best.owner === 0 ? "지키기" : "점령"; o.color = best.owner === 0 ? TEAM_CSS[0] : "#ffd24a"; return o;
  }

  hud(h) {
    const u = h.u, L = h.L, s = this.s, me = this.me, g = h.g, cam = s.camera;
    drawCombatHud(this.combat, h);
    if (this.cut) return;
    this.hudCountdown(h);
    if (h.lvl === "off" || !this.Z) return;
    const left = Math.max(0, this.duration - this.time);
    h.timer(fmtTime(left), left < 20 ? "#ff6b5a" : "#fff", null);
    const tw = 74 * u, th = 38 * u, ty = L.t + 2 * u, tgt = this.L.target;
    for (let t = 0; t < 2; t++) {
      const x = t === 0 ? L.cx - 92 * u - tw : L.cx + 92 * u, col = TEAM_CSS[t];
      h.plate(x, ty, tw, th, { accent: col, side: t ? "right" : undefined, skew: 0.16 });
      h.text(`${Math.floor(this.score[t])}`, x + tw / 2 + (t ? 8 : -8) * u, ty + th / 2 + 1 * u, { size: 24, align: "center", base: "middle", mono: true, color: "#fff", shadow: false });
      // 목표까지 막대
      const bx = x + (t ? 10 * u : 4 * u), bw = tw - 14 * u, by = ty + th + 4 * u;
      g.fillStyle = "rgba(255,255,255,0.18)"; g.fillRect(bx, by, bw, 3 * u);
      g.fillStyle = col; g.fillRect(bx + (t ? bw * (1 - Math.min(1, this.score[t] / tgt)) : 0), by, bw * Math.min(1, this.score[t] / tgt), 3 * u);
    }
    // 링 세 개: 시계 아래 작은 원 (색 = 주인, 호 = 진행)
    const ry = ty + th + 20 * u, rr = 8 * u;
    this.Z.forEach((z, i) => {
      const x = L.cx + (i - 1) * 26 * u;
      g.save(); g.lineWidth = 3 * u;
      g.fillStyle = "rgba(10,15,28,0.6)"; g.beginPath(); g.arc(x, ry, rr + 2 * u, 0, 6.283); g.fill();
      g.strokeStyle = z.owner < 0 ? "rgba(255,255,255,0.3)" : TEAM_CSS[z.owner]; g.beginPath(); g.arc(x, ry, rr, 0, 6.283); g.stroke();
      if (z.owner < 0 || Math.abs(z.val) < 1) { g.strokeStyle = z.nB && z.nR ? "#ffc23a" : z.val >= 0 ? TEAM_CSS[0] : TEAM_CSS[1]; g.beginPath(); g.arc(x, ry, rr - 3 * u, -Math.PI / 2, -Math.PI / 2 + 6.283 * Math.abs(z.val)); g.stroke(); }
      g.restore();
    });
    // 링 표지
    if (me.alive && this.state === "run") for (const z of this.Z) {
      const col = z.owner < 0 ? "#cfd8e8" : TEAM_CSS[z.owner];
      h.marker(z.p, cam, z.nB && z.nR ? "#ffc23a" : col, "", z.p.distanceTo(me.pos));
    }
  }

  dispose() {
    for (const z of this.Z || []) z.ring.dispose();
    for (const H of this.homes || []) H.rings.dispose();
    if (this.nextMark) this.nextMark.dispose();
    super.dispose();
  }
}

// 모드 이름 하나: Session 은 new MODES[cfg.mode](session, cfg)
registerMode("dronetag", TagTeamMode);
