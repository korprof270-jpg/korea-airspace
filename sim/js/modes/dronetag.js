// 드론 태그 (게임 모드 "dronetag"): cfg.tagVar = "team" (팀 코인 쟁탈) | "pac" (팩맨식 코인 수집, tagpac.js) · cfg.tagLevel = 1~15
//
// ── 팀 코인 쟁탈 규칙 ──
//  · 5대5: 나 + AI 아군 4기 대 AI 적 5기. 무기·아이템 그대로, 격추되면 몇 초 뒤 자기 기지에서 다시 출격
//  · 전장 가운데 둘레에 코인이 깔려 있고, 먹은 코인은 몇 초 뒤 다른 자리에 다시 생긴다. 다툼 지점(코인 무더기)은 35초마다 다시 채워진다
//  · 코인을 먹으면 '운반 중'이 된다. 자기 팀 기지(빛 기둥이 선 착륙장) 위로 돌아오면 운반 중인 코인이 모두 팀 점수로 입금된다
//    (자동 입금은 하지 않았다: 들고 돌아가는 길이 이 방식의 긴장이고, 운반자를 쫓고 지키는 싸움이 생긴다)
//  · 운반 중에 격추되면 들고 있던 코인이 그 자리에 무더기로 떨어지고 누구나 주울 수 있다(25초 뒤 사라짐)
//  · 45초마다 큰 코인(10점)이 다툼 지점에 나타난다 (처음은 30초). 위치는 모두에게 표시
//  · 시간이 끝났을 때 팀 점수(입금한 코인)가 상대보다 단계별 필요 점수 차보다 많으면 승리. 격추는 팀 점수에 들어가지 않는다
//  · 별: 1 승리 · 2 필요 점수 차 + 6 이상 · 3 필요 점수 차 + 15 이상
//  · AI: 들고 있는 코인이 정해진 수(적은 단계마다 7 → 2) 이상이거나, 체력이 낮거나, 끝나 갈 때 기지로 돌아가 입금.
//        사냥꾼 역할은 상대 운반자를 쫓아 격추, 수집꾼은 가장 가까운(같은 편이 노리지 않는) 코인 · 큰 코인을 우선
import * as THREE from "../../vendor/three.module.min.js";
import { registerMode } from "../session.js";
import { CombatMode } from "./combatmode.js";
import { drawCombatHud } from "../combathud.js";
import { fmtTime } from "../config.js";
import { TEAM, STYLES, tagSubmit, TAG_N } from "./taglevels.js";
import { CoinField, CarryIcons, layoutCoins, mapLanes, seeded, openSpot } from "./tagcoins.js";
import { TagPacMode } from "./tagpac.js";

const _v = new THREE.Vector3(), _a = new THREE.Vector3();
const DROP_LIFE = 25, BIG_FIRST = 30, BIG_EVERY = 45, HOT_EVERY = 35, RESPAWN_COIN = [6, 10];
const ALLY_NAMES = ["푸른 깃", "새벽별", "한울", "바람개비"];
const DIRS = ["동쪽", "남동쪽", "남쪽", "남서쪽", "서쪽", "북서쪽", "북쪽", "북동쪽"];

export class TagTeamMode extends CombatMode {
  constructor(session, cfg) {
    super(session, cfg);
    this.lv = Math.max(1, Math.min(TAG_N, cfg.tagLevel | 0 || 1));
    this.L = TEAM[this.lv - 1];
    cfg.level = this.L.rank;            // 적 기준 계급 (combat.js 가 읽는다)
    this.duration = this.L.time;
    this.title = `드론 태그 · 팀 쟁탈 ${this.lv}단계 · ${this.L.name}`;
    this.team = [0, 0];                  // 입금한 코인 (팀 점수)
    this.myBank = 0; this.myGot = 0; this.bigGot = [0, 0];
    this.respawnQ = [];                  // 다시 생길 코인: { t }
    this.big = -1; this.bigT = BIG_FIRST; this.hotT = HOT_EVERY;
  }

  start() {
    const s = this.s, w = s.world, mc = s.map.combat, L = this.L, rand = seeded(this.lv * 104729 + 7);
    const c = this.initCombat({
      onKill: (a, k) => this._onKill(a, k),
      spawnPoint: (a) => this._spawn(a),
      botGoal: (a) => this._botGoal(a),
    });
    // 기지: 맵의 청·홍 진영 방향으로, 가운데에서 D 만큼
    const B0 = new THREE.Vector3(mc.blue[0], 0, mc.blue[1]), B1 = new THREE.Vector3(mc.red[0], 0, mc.red[1]);
    const M = B0.clone().add(B1).multiplyScalar(0.5), dir = B1.clone().sub(B0).setY(0).normalize(), D = Math.min(L.D, B0.distanceTo(B1) / 2);
    this.mid = M; this.D = D;
    this.pads = [0, 1].map((t) => {
      const q = M.clone().addScaledVector(dir, t ? D : -D), p = openSpot(w, q.x, q.z, 5, rand, 26);
      return this.buildPad(p.x, p.z, t, 9);
    });
    this.padGoal = this.pads.map((p) => p.pos.clone().setY(p.pos.y + 5));
    this.dir = dir;
    // 나: 아군 기지 앞
    const st = this.pads[0].pos.clone().addScaledVector(dir, 14); st.y = w.h(st.x, st.z) + 1.5;
    this.placePlayer(st, Math.atan2(-dir.x, -dir.z));
    this.me.tagCarry = 0;
    // 아군 4 (에이스) · 적 5 (에이스 L.aces, 전투기 L.jets, 나머지 일반)
    for (let i = 0; i < 4; i++) this._bot(0, "ace", i, i === 0 ? "hunter" : "collector", 4, ALLY_NAMES[i]);
    const nh = Math.round(5 * L.hunt);
    for (let i = 0; i < 5; i++) this._bot(1, i < L.aces ? "ace" : i < L.aces + L.jets ? "jet" : "grunt", i, i < nh ? "hunter" : "collector", L.bankAt + (i % 2));
    c.scatterPickups(L.items);
    // 코인: 전장 가운데 둘레. 다시 생길 자리까지 두 배로 미리 골라 둔다
    this.coins = new CoinField(w.scene, 240);
    this.coins.onExpire = () => {};
    const avoid = this.pads.map((p) => ({ x: p.pos.x, z: p.pos.z, r: 16 }));
    this.spots = layoutCoins(w, { cx: M.x, cz: M.z, R: D * 1.2, n: L.coins * 2, weights: STYLES[L.style], lanes: mapLanes(s.map.id), avoid, rand });
    for (let i = 0; i < Math.min(L.coins, this.spots.length); i++) { const p = this.spots[i]; this.coins.add(p.x, p.y, p.z, 1); }
    // 다툼 지점: 가운데 가까운 곳(틈새·구조물 밑 우선)에 코인 무더기
    const hs = layoutCoins(w, { cx: M.x, cz: M.z, R: Math.max(25, D * 0.45), n: L.hot, weights: { gap: 4, low: 2, open: 1, roof: 1 }, lanes: [], avoid, rand, spacing: 22 });
    this.hot = hs.map((p) => ({ x: p.x, y: p.y, z: p.z, name: this._placeName(p.x, p.z) }));
    if (!this.hot.length) this.hot.push({ x: M.x, y: w.h(M.x, M.z) + 10, z: M.z, name: "전장 가운데" });
    this._fillHot();
    this.icons = new CarryIcons(w.scene, 12);
    this._iconList = [];
    // 레이더에 코인을 얹는다 (combathud 의 레이더가 c.swarm.radar 를 부른다. 이 모드에서는 드론 함대전이 꺼져 있다)
    c.swarm = { radar: (dot, u) => this._radarDots(dot, u) };
  }

  _bot(team, kind, i, role, bankAt, name) {
    const c = this.combat;
    const b = c.spawnBot({ kind, team, respawns: true, hpScale: kind === "grunt" ? 100 / 70 : team === 0 ? 1.2 : 1, name });
    b.ai.skill *= team === 1 ? this.L.skill : 1;
    b.tagCarry = 0; b.tagRole = role; b.tagBankAt = bankAt; b.tagGoal = new THREE.Vector3(); b.tagCoin = -1; b.tagCoinT = 0; b.tagBan = -1; b.tagBanT = 0;
    const sp = this._spawn(b); b.pos.copy(sp.pos); b.model.position.copy(b.pos);
    return b;
  }

  // 지점 이름: 가까운 틈새 이름, 없으면 가운데에서 본 방위
  _placeName(x, z) {
    let best = null, bd = 14;
    for (const g of this.s.world.gaps) { const d = Math.hypot(g.pos.x - x, g.pos.z - z); if (d < bd) { bd = d; best = g; } }
    if (best) return best.name;
    const dx = x - this.mid.x, dz = z - this.mid.z;
    if (Math.hypot(dx, dz) < this.D * 0.25) return "전장 가운데";
    return "가운데 " + DIRS[((Math.round(Math.atan2(dz, dx) / (Math.PI / 4)) % 8) + 8) % 8];
  }

  _fillHot() {
    const w = this.s.world, C = this.coins;
    for (const hp of this.hot) {
      for (let k = 0; k < 6; k++) {
        const a = k * Math.PI / 3, r = k ? 4 : 0, x = hp.x + Math.cos(a) * r, z = hp.z + Math.sin(a) * r, y = hp.y + (k % 2) * 1.2;
        _v.set(x, y, z);
        if (w.col.blocked(_v, 1.2)) continue;
        if (C.nearest(x, y, z, null, 2.5) >= 0) continue;
        C.add(x, y, z, 1, false, 0, 2);
      }
    }
  }

  _spawn(a) {
    const w = this.s.world, P = this.pads[a.team === 1 ? 1 : 0].pos;
    const ang = Math.random() * Math.PI * 2, r = 10 + Math.random() * 10;
    const p = new THREE.Vector3(P.x + Math.cos(ang) * r, 0, P.z + Math.sin(ang) * r);
    p.y = w.h(p.x, p.z) + (a.isPlayer ? 2 : 8 + Math.random() * 6);
    for (let i = 0; i < 14 && w.col.blocked(p, 1.6); i++) p.y += 3;
    const dir = a.team === 1 ? -1 : 1;
    return { pos: p, yaw: Math.atan2(-this.dir.x * dir, -this.dir.z * dir) };
  }

  // ── 봇 판단 (_think 마다, 0.2~0.4초) ──
  _botGoal(a) {
    if (this.state !== "run") return null;
    const c = this.combat, C = this.coins, ai = a.ai, now = this.time, left = this.duration - this.time;
    const base = this.padGoal[a.team], dBase = a.pos.distanceTo(base);
    // 1. 입금하러 간다
    if (a.tagCarry >= a.tagBankAt || (a.tagCarry > 0 && (left < 25 || a.hp < a.maxHp * 0.35 || (a.tagCarry >= 2 && dBase < 45)))) return base;
    // 2. 상대 운반자 사냥 (사냥꾼은 멀리까지, 수집꾼은 가까울 때만)
    let tgt = null, bs = 0;
    const far = a.tagRole === "hunter" ? 170 : 55;
    for (const o of c.actors) {
      if (!o.alive || !o.tagCarry || !c.hostile(a, o) || !o.targetable) continue;
      if (a.tagRole !== "hunter" && o.tagCarry < 3) continue;
      const d = o.pos.distanceTo(a.pos);
      if (d > far) continue;
      const sc = o.tagCarry / (20 + d);
      if (sc > bs) { bs = sc; tgt = o; }
    }
    if (tgt) {
      ai.target = tgt; ai.los = c._vis(a.pos, tgt, 1.5);
      return a.pos.distanceTo(tgt.pos) > ai.range + 12 || !ai.los ? tgt.pos : null;   // 가까우면 목표를 비워 직접 교전(사격)
    }
    // 3. 사냥꾼: 가까이 보이는 적과는 싸운다
    if (a.tagRole === "hunter" && ai.target && ai.los && ai.target.pos.distanceTo(a.pos) < 32) return null;
    // 4. 큰 코인
    if (this.big >= 0 && C.act[this.big] && C.big[this.big]) {
      C.pos(this.big, a.tagGoal);
      if (a.tagRole !== "hunter" || a.tagGoal.distanceTo(a.pos) < 120) return a.tagGoal;
    }
    // 5. 같은 편이 노리지 않는 가장 가까운 코인 (8초 넘게 못 먹은 코인은 한동안 거른다)
    if (a.tagCoin >= 0 && (!C.act[a.tagCoin] || now - a.tagCoinT > 8)) { if (C.act[a.tagCoin]) { a.tagBan = a.tagCoin; a.tagBanT = now + 15; } a.tagCoin = -1; }
    if (a.tagCoin < 0) {
      const mine = this._claims(a);
      const i = C.nearest(a.pos.x, a.pos.y, a.pos.z, (j) => !mine.has(j) && !(j === a.tagBan && now < a.tagBanT));
      if (i >= 0) { a.tagCoin = i; a.tagCoinT = now; }
    }
    if (a.tagCoin >= 0) return C.pos(a.tagCoin, a.tagGoal);
    return null;
  }
  // 같은 편 다른 봇이 노리는 코인
  _claims(a) {
    const set = this._cl || (this._cl = new Set());
    set.clear();
    for (const o of this.combat.actors) if (o !== a && o.alive && o.team === a.team && o.tagCoin >= 0) set.add(o.tagCoin);
    return set;
  }

  _onKill(a, k) {
    const h = this.s.hud, me = this.me;
    const drone = a.kind === "player" || a.kind === "bot";
    if (!drone) return;
    if (k && k !== a) h.feed(`${k.name} ▸ ${a.name}`, k === me ? "#ffd24a" : a === me ? "#ff6b5a" : "#cfd8e3");
    if (a.tagCarry > 0) {
      const n = a.tagCarry;
      this._drop(a.pos, n);
      a.tagCarry = 0;
      h.feed(`${a.name} 코인 ${n}개 떨어뜨림`, "#ffd24a");
      if (k === me) h.toast(`${a.name} 격추 — 코인 ${n}개를 떨어뜨렸습니다!`, "#ffd24a", 1.6, 22);
      if (a === me) h.toast(`격추! 코인 ${n}개를 떨어뜨렸습니다`, "#ff8a7a", 1.8, 22);
    } else if (k === me) h.toast(`${a.name} 격추`, "#ffd24a", 1.1, 20);
  }
  // 떨어진 코인 무더기: 최대 10개로 나눠 둘레에
  _drop(pos, n) {
    const w = this.s.world, pieces = Math.min(n, 10);
    let rest = n;
    for (let k = 0; k < pieces; k++) {
      const v = k === pieces - 1 ? rest : Math.floor(n / pieces); rest -= v;
      const a = k / pieces * Math.PI * 2, r = pieces > 1 ? 2.5 + (k % 3) : 0;
      _a.set(pos.x + Math.cos(a) * r, Math.max(pos.y, w.h(pos.x, pos.z) + 2), pos.z + Math.sin(a) * r);
      if (w.col.blocked(_a, 1)) _a.copy(pos);
      this.coins.add(_a.x, _a.y, _a.z, v, false, DROP_LIFE, 1);
    }
    this.s.fx.burst(pos, 0xffd66a, 14, 6, 0.6, 0.22, 6);
  }

  update(dt) {
    super.update(dt);
    const s = this.s, t = s.time, C = this.coins;
    if (!C) return;
    C.update(dt, t);
    const list = this._iconList; list.length = 0;
    for (const a of this.combat.actors) if (a.alive && a.tagCarry > 0) list.push({ pos: a.pos, n: a.tagCarry, hide: a.isPlayer && s.player.camMode === "fpv" });
    this.icons.update(list, t);
    if (this.state !== "run") return;
    const h = s.hud;
    // 먹기 · 입금
    for (const a of this.combat.actors) {
      if (!a.alive || (a.kind !== "bot" && a.kind !== "player") || a.tagCarry === undefined) continue;
      const r = a.isPlayer ? 3.4 : 3.4;   // 코인이 커진 만큼
      C.collect(a.pos.x, a.pos.y, a.pos.z, r, (i) => {
        const v = C.val[i], big = C.big[i], dropped = C.tag[i] === 1;
        a.tagCarry += v;
        if (big) { this.big = -1; this.bigGot[a.team === 1 ? 1 : 0]++; h.feed(`${a.name} 큰 코인 획득!`, a.team === 0 ? "#8cc4ff" : "#ff8a94"); }
        if (!dropped && C.tag[i] !== 2 && !big) this.respawnQ.push(RESPAWN_COIN[0] + Math.random() * (RESPAWN_COIN[1] - RESPAWN_COIN[0]));
        if (a.isPlayer) {
          this.myGot += v;
          s.game.sound.play(big ? "upmax" : "coin", big ? 1 : 0.8);
          C.pos(i, this._cv || (this._cv = new THREE.Vector3())); s.fx.burst(this._cv, 0xffd66a, big ? 40 : 16, big ? 14 : 9, 0.55, big ? 0.6 : 0.35, 2); s.fx.ring(this._cv, 0xffe48a, big ? 10 : 4.5, big ? 0.6 : 0.35);
          if (big) h.toast("큰 코인 획득! +10 — 기지로 돌아가 입금하세요", "#ffd24a", 2, 24);
        }
        return true;
      });
      if (a.tagCarry > 0) {
        const P = this.pads[a.team === 1 ? 1 : 0];
        if (Math.hypot(a.pos.x - P.pos.x, a.pos.z - P.pos.z) < P.r + 4 && a.pos.y - P.pos.y < 40) {
          const n = a.tagCarry; a.tagCarry = 0;
          this.team[a.team === 1 ? 1 : 0] += n;
          if (a.isPlayer) this.myBank += n;
          s.fx.ring(P.pos.clone().setY(P.pos.y + 1), a.team === 0 ? 0x5aa9ff : 0xff5a66, 10, 0.6);
          h.feed(`${a.name} 코인 ${n}개 입금 (${a.team === 0 ? "아군" : "적군"})`, a.team === 0 ? "#8cc4ff" : "#ff8a94");
          if (a.isPlayer) { h.toast(`입금 +${n}`, "#35ff7a", 1.5, 28); s.game.sound.play("lap"); }
        }
      }
    }
    // 코인 다시 생기기
    for (let i = this.respawnQ.length - 1; i >= 0; i--) {
      if ((this.respawnQ[i] -= dt) > 0) continue;
      this.respawnQ.splice(i, 1);
      this._respawnCoin();
    }
    if ((this.hotT -= dt) <= 0) { this.hotT = HOT_EVERY; this._fillHot(); }
    // 큰 코인
    if ((this.bigT -= dt) <= 0) { this.bigT = BIG_EVERY; if (this.big < 0 || !C.act[this.big]) this._spawnBig(); }
    if (this.time >= this.duration) this._end();
  }
  _respawnCoin() {
    const C = this.coins, sp = this.spots, actors = this.combat.actors;
    for (let tries = 0; tries < 12; tries++) {
      const p = sp[(Math.random() * sp.length) | 0];
      if (C.nearest(p.x, p.y, p.z, null, 3) >= 0) continue;
      if (actors.some((a) => a.alive && a.kind !== "core" && Math.abs(a.pos.x - p.x) + Math.abs(a.pos.z - p.z) < 14)) continue;   // 누가 바로 옆에 있는 자리는 피한다
      C.add(p.x, p.y, p.z, 1);
      return;
    }
  }
  _spawnBig() {
    const hp = this.hot[(Math.random() * this.hot.length) | 0], w = this.s.world;
    _v.set(hp.x, hp.y + 3, hp.z);
    if (w.col.blocked(_v, 2.6)) _v.y = hp.y;
    this.big = this.coins.add(_v.x, _v.y, _v.z, 10, true, 0, 3);
    if (this.big < 0) return;
    this.bigName = hp.name;
    this.s.hud.toast(`큰 코인(10점) 등장 — ${hp.name}`, "#ffd24a", 2.4, 26);
    this.s.hud.feed(`큰 코인 등장 · ${hp.name}`, "#ffd24a");
    this.s.game.sound.play("gate");
  }

  get teamWin() { return this.state === "done" ? this.won === true : this.team[0] - this.team[1] > this.L.margin; }
  nearEnd() { return this.duration - this.time < 25 && this.duration - this.time > 3; }

  _end() {
    if (this.state === "done") return;
    const L = this.L, c = this.combat, me = this.me, [a, b] = this.team, diff = a - b, win = diff > L.margin;
    const stars = win ? 1 + (diff >= L.margin + 6 ? 1 : 0) + (diff >= L.margin + 15 ? 1 : 0) : 0;
    const rec = tagSubmit("team", this.lv, stars, a);
    const next = win && this.lv < TAG_N ? this.lv + 1 : null;
    this.won = win;
    const rows = c.board().filter((x) => x.kind === "bot" || x.kind === "player").sort((x, y) => x.team - y.team || y.kills - x.kills)
      .map((x) => ({ name: `${x.name} · ${x.team === 0 ? "아군" : "적군"}`, me: x === me, vals: [x.kills, x.deaths] }));
    this.finish({
      title: win ? "승리!" : diff === 0 ? "무승부" : diff > 0 ? "점수 차 부족" : "패배", sub: `팀 쟁탈 ${this.lv}단계 · ${L.name} · 아군 ${a} : ${b} 적군`,
      win, stars, record: rec.newBest && a > 0, board: { cols: ["격추", "피격추"], rows },
      lines: [{ label: "팀 점수 (아군 : 적군)", value: `${a} : ${b}` }, { label: "승리 조건", value: L.margin ? `${L.margin}점 차 초과` : "앞서기" },
        { label: "내가 입금한 코인", value: `${this.myBank} (주운 코인 ${this.myGot})` }, { label: "큰 코인 (아군 : 적군)", value: `${this.bigGot[0]} : ${this.bigGot[1]}` },
        { label: "내 격추 / 피격추", value: `${me.kills} / ${me.deaths}` }, { label: "시간", value: fmtTime(this.duration) }, { label: "최고 팀 점수", value: `${rec.best}` },
        ...(win && rec.first && next ? [{ label: "잠금 해제", value: `${next}단계 · ${TEAM[next - 1].name}` }] : [])],
      tag: { variant: "team", level: this.lv, next, nextName: next ? TEAM[next - 1].name : "", passed: win },
    });
  }

  // HUD 목표: 들고 있으면 아군 기지, 아니면 큰 코인, 아니면 가까운 코인
  missionObjective(o) {
    const me = this.me, C = this.coins;
    if (!C || this.state !== "run") return null;
    o.pos = this._objP || (this._objP = new THREE.Vector3());   // 조준 중에는 o.pos 가 적 위치를 가리키므로 늘 내 벡터로 바꿔 끼운다
    if (me.tagCarry > 0) { o.pos.copy(this.padGoal[0]); o.label = `기지에 입금 (${me.tagCarry})`; o.color = "#35ff7a"; return o; }
    if (this.big >= 0 && C.act[this.big]) { C.pos(this.big, o.pos); o.label = "큰 코인"; o.color = "#ffd24a"; return o; }
    const i = C.nearest(me.pos.x, me.pos.y, me.pos.z);
    if (i < 0) return null;
    C.pos(i, o.pos); o.label = "코인"; o.color = "#ffd24a";
    return o;
  }

  _radarDots(dot, u) {
    const C = this.coins, p = this._rp || (this._rp = new THREE.Vector3());
    for (let i = 0; i < C.max; i++) if (C.act[i] && !C.big[i]) dot(C.pos(i, p), "rgba(255,214,90,0.85)", 1.4 * u, 0);
    if (this.big >= 0 && C.act[this.big]) dot(C.pos(this.big, p), "#ffd24a", 3.6 * u, 2);
    for (const P of this.pads) dot(P.pos, P.team === 0 ? "#5aa9ff" : "#ff5a66", 3.4 * u, 1);
  }

  hud(h) {
    const u = h.u, L = h.L, s = this.s, c = this.combat, me = this.me, cam = s.camera;
    drawCombatHud(c, h);
    this.hudCountdown(h);
    if (h.lvl === "off") return;
    const full = h.lvl === "full", left = Math.max(0, this.duration - this.time);
    h.timer(fmtTime(left), left < 20 ? "#ff6b5a" : "#fff", "#ffd24a");
    // 팀 점수: 시계 양옆
    const tw = 78 * u, th = 32 * u, ty = L.t + 4 * u;
    h.plate(L.cx - 92 * u - tw, ty, tw, th, { accent: "#5aa9ff", skew: 0.16 });
    h.text(`${this.team[0]}`, L.cx - 100 * u, ty + 17 * u, { size: 20, align: "right", base: "middle", mono: true, color: "#8cc4ff", shadow: false });
    h.plate(L.cx + 92 * u, ty, tw, th, { accent: "#ff5a66", side: "right", skew: 0.16 });
    h.text(`${this.team[1]}`, L.cx + 104 * u, ty + 17 * u, { size: 20, base: "middle", mono: true, color: "#ff8a94", shadow: false });
    h.text("아군", L.cx - 92 * u - tw / 2, ty + th + 10 * u, { size: 10.5, align: "center", base: "middle", color: "#8cc4ff" });
    h.text("적군", L.cx + 92 * u + tw / 2, ty + th + 10 * u, { size: 10.5, align: "center", base: "middle", color: "#ff8a94" });
    if (this.L.margin && full) h.text(`승리: ${this.L.margin}점 차 초과`, L.cx, ty + th + 24 * u, { size: 10.5, align: "center", base: "middle", color: "#ffd24a" });
    // 왼쪽 위: 운반 중 · 입금
    const pw = 184 * u, ph = (full ? 60 : 36) * u, x = L.l, y = L.t;
    h.plate(x, y, pw, ph, { accent: "#ffd24a", skew: full ? 0.1 : 0.2 });
    h.text("운반 중", x + 20 * u, y + 19 * u, { size: 12, base: "middle", color: "#b4c2d4", shadow: false });
    h.text(`${me.tagCarry || 0}`, x + pw - 14 * u, y + 19 * u, { size: 26, align: "right", base: "middle", mono: true, color: me.tagCarry ? "#ffe08a" : "#fff", shadow: false });
    if (full) h.text(`입금 ${this.myBank} · 격추 ${me.kills}`, x + 14 * u, y + 46 * u, { size: 12.5, base: "middle", color: "#9fe8b8", shadow: false });
    if (me.alive && me.tagCarry >= 5 && this.state === "run") h.banner(`코인 ${me.tagCarry}개 운반 중 — 기지로 돌아가 입금!`, L.subY + 34 * u, "#ffd24a", 14);
    if (this.state !== "run" || !me.alive) return;
    // 큰 코인 · 내 기지(운반 중) · 코인을 많이 든 상대
    const C = this.coins;
    if (this.big >= 0 && C.act[this.big]) { C.pos(this.big, _v); h.marker(_v, cam, "#ffd24a", "큰 코인 10", _v.distanceTo(me.pos)); }
    if (me.tagCarry > 0) { const P = this.padGoal[0]; if (P.distanceTo(me.pos) > 30) h.marker(P, cam, "#35ff7a", "아군 기지", P.distanceTo(me.pos)); }
    for (const a of c.actors) if (a.alive && a.team === 1 && a.tagCarry >= 5) h.marker(a.pos, cam, "#ff8a94", `코인 ${a.tagCarry}`, a.pos.distanceTo(me.pos));
  }

  dispose() {
    if (this.coins) this.coins.dispose();
    if (this.icons) this.icons.dispose();
    for (const p of this.pads || []) { this.s.world.scene.remove(p.g); p.g.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); }
    if (this.combat) this.combat.swarm = null;
    super.dispose();
  }
}

// 하나의 모드 이름으로 두 방식을 연다 (Session 은 new MODES[cfg.mode](session, cfg) 로 만든다 — 생성자가 실제 모드 객체를 돌려준다)
class DroneTagMode {
  constructor(session, cfg) { return cfg.tagVar === "pac" ? new TagPacMode(session, cfg) : new TagTeamMode(session, cfg); }
}
registerMode("dronetag", DroneTagMode);
