// 드론 태그 · 팩맨식 코인 수집 (혼자, 무기 없음)
//  · 단계마다 정해진 구역에 코인이 깔린다(비행로 위·틈새·다리 밑·지붕·좁은 통로·높은 하늘). 모두 먹으면 단계 완료
//  · 추격 드론이 쫓아온다. 닿으면 목숨 하나를 잃고(무적 3초) 출발점에서 다시. 목숨이 다하거나 제한 시간이 지나면 실패
//  · 역습 코어를 먹으면 잠깐(단계마다 4~10초) 추격 드론이 파랗게 질려 달아나고, 들이받으면 격파(200·400·800·1600점). 격파된 드론은 잠시 뒤 제 집에서 다시 나온다
//    역습이 끝나 갈 때는 깜빡이지 않고 2초에 걸쳐 원래 색으로 천천히 돌아온다
//  · 추격 드론 성격: 사냥개(곧장 추격) · 매복꾼(내가 향하는 앞쪽을 노림) · 순찰기(제 구역을 돌다 가까이 오면 추격) · 떠돌이(제멋대로 돌다 문득 달려듦)
//    20초 추격 → 5초 흩어짐(제 집 쪽으로) 을 되풀이. 남은 코인이 20% 아래면 사나워진다(일부 단계)
//  · 벽에 세게 부딪혀 부서지면 목숨은 그대로, 마지막 안전한 자리에서 다시 (그동안 추격 드론은 계속 온다)
//  · 점수: 코인 10 · 역습 코어 50 · 격파 200~1600 · 완료 보너스(남은 목숨 × 500 + 기준 시간보다 빠른 초 × 10)
//  · 별: 1 완료 · 2 기준 시간 안에 완료 · 3 기준 시간 안 + 목숨을 하나도 잃지 않음
import * as THREE from "../../vendor/three.module.min.js";
import { Mode } from "./base.js";
import { fmtTime } from "../config.js";
import { PAC, CHASER, STYLES, tagSubmit, TAG_N } from "./taglevels.js";
import { CoinField, makeCore, makeChaserModel, layoutCoins, mapLanes, seeded, openSpot } from "./tagcoins.js";

const _v = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _des = new THREE.Vector3();
const _hit = { depth: 0, normal: new THREE.Vector3(), collider: null };
const TYPE_K = { hound: 1, hawk: 1.05, sentry: 0.92, drifter: 0.88 };
const HUNT_T = 20, SCATTER_T = 5, CH_R = 1.3, TOUCH = 3.9;   // 모델을 키운 만큼 닿는 거리도 조금

export class TagPacMode extends Mode {
  constructor(session, cfg) {
    super(session, cfg);
    this.lv = Math.max(1, Math.min(TAG_N, cfg.tagLevel | 0 || 1));
    this.L = PAC[this.lv - 1];
    this.title = `드론 태그 · 코인 수집 ${this.lv}단계 · ${this.L.name}`;
    this.lives = this.L.lives; this.lost = 0;
    this.score = 0; this.got = 0; this.eaten = 0; this.chain = 0;
    this.fright = 0; this.inv = 0; this.phase = 0; this.scatter = false;
    this.respawnDelay = 1.2;
    this.safe = { pos: new THREE.Vector3(), yaw: 0 }; this._safeT = 0;
    this.raged = false; this._coinSnd = 0;
  }

  start() {
    const s = this.s, w = s.world, L = this.L, rand = seeded(this.lv * 7919 + 13);
    const cx = L.c ? L.c[0] : 0, cz = L.c ? L.c[1] : 0;
    this.center = new THREE.Vector3(cx, w.h(cx, cz), cz);
    const st = openSpot(w, cx, cz, 4, rand, 18);
    this.startPos = st;
    this.coins = new CoinField(w.scene, Math.max(60, L.coins + 10));
    const spots = layoutCoins(w, { cx, cz, R: L.R, n: L.coins, weights: STYLES[L.style], lanes: mapLanes(s.map.id), avoid: [{ x: st.x, z: st.z, r: 7 }], rand });
    for (const p of spots) this.coins.add(p.x, p.y, p.z, 1);
    this.total = this.coins.n;
    this.kinds = spots.reduce((o, p) => ((o[p.kind] = (o[p.kind] || 0) + 1), o), {});
    // 역습 코어: 네 귀퉁이 쪽
    this.cores = [];
    for (let i = 0; i < L.cores; i++) {
      const a = Math.PI / 4 + i * Math.PI * 2 / Math.max(1, L.cores) + 0.3, p = openSpot(w, cx + Math.cos(a) * L.R * 0.62, cz + Math.sin(a) * L.R * 0.62, 5, rand, 16);
      const m = makeCore(); m.group.position.copy(p); w.scene.add(m.group);
      this.cores.push({ pos: p, m, on: true });
    }
    // 추격 드론: 구역 가장자리의 집에서 차례로 나온다
    this.chasers = L.chasers.map((type, i) => {
      const a = Math.PI + i * Math.PI * 2 / L.chasers.length + 0.4, home = openSpot(w, cx + Math.cos(a) * L.R * 0.85, cz + Math.sin(a) * L.R * 0.85, 8, rand, 20);
      const m = makeChaserModel(CHASER[type].color); m.group.position.copy(home); w.scene.add(m.group);
      return { type, i, m, home, pos: home.clone(), vel: new THREE.Vector3(), tgt: new THREE.Vector3(), state: "wait", t: 1 + i * 3, yaw: 0, fk: 0, mem: 0, roam: home.clone(), roamT: 0, stuck: 0, detour: 0, patA: rand() * 6.28 };
    });
    // 무적 표시: 내 기체를 감싸는 옅은 구 (밝기 고정)
    this.shield = new THREE.Mesh(new THREE.SphereGeometry(0.9 * s.player.cls.scale + 0.3, 16, 12), new THREE.MeshBasicMaterial({ color: 0x7fe6ff, transparent: true, opacity: 0.22, depthWrite: false }));
    this.shield.visible = false; s.player.model.add(this.shield);
    const yaw = Math.atan2(-(cx - st.x) || -1, -(cz - st.z) || -1);
    this.placePlayer(st, yaw);
    this.safe.pos.copy(st); this.safe.yaw = yaw;
  }

  respawnPoint() { return this.safe; }
  onReset() {
    super.onReset();
    if (this.state === "run") this.inv = Math.max(this.inv, 1.5);   // 부서진 뒤 다시: 잠깐 보호
  }

  update(dt) {
    super.update(dt);
    const s = this.s, t = s.time;
    this.coins.update(dt, t);
    for (const c of this.cores) if (c.on) c.m.update(dt, t);
    if (this.state === "countdown") { this._chasers(0); return; }
    if (this.state !== "run") { this._chasers(0); return; }
    const pl = s.player, b = pl.body, me = b.pos;
    if (this.inv > 0) this.inv -= dt;
    this.shield.visible = this.inv > 0;
    // 마지막 안전한 자리 (부서지면 여기서 다시)
    if ((this._safeT -= dt) <= 0 && !pl.crashed) { this._safeT = 0.5; if (!s.world.col.blocked(me, 2.2) && me.y > s.world.h(me.x, me.z) + 1.5) { this.safe.pos.copy(me); this.safe.yaw = b.heading || 0; } }
    // 추격·흩어짐 주기
    this.phase += dt;
    const cyc = this.phase % (HUNT_T + SCATTER_T), sc = cyc > HUNT_T;
    if (sc !== this.scatter) { this.scatter = sc; if (!sc) for (const c of this.chasers) c.mem = 0; }
    if (this.fright > 0 && (this.fright -= dt) <= 0) { this.fright = 0; this.chain = 0; for (const c of this.chasers) if (c.state === "fright") c.state = "hunt"; }
    if (!pl.crashed) {
      // 코인
      const n = this.coins.collect(me.x, me.y, me.z, 3.4, (i) => {
        // 먹은 자리에서 금빛 조각이 튀고 고리가 퍼진다
        this.coins.pos(i, _v); s.fx.burst(_v, 0xffd66a, 16, 9, 0.5, 0.35, 2); s.fx.ring(_v, 0xffe48a, 4.5, 0.35); return true;
      });
      if (n) {
        this.got += n; this.score += n * 10;
        if (this._coinSnd <= 0) { s.game.sound.play("coin", 0.8); this._coinSnd = 0.05; }
        this._pop = 0.35;   // 점수판 살짝 커졌다 돌아온다
        if (!this.raged && this.L.rage && this.coins.n <= this.total * 0.2) { this.raged = true; s.hud.toast("추격 드론이 사나워졌습니다!", "#ff8a5a", 1.8, 22); }
        if (this.coins.n === 0) return this._end(true);
        if (this.coins.n === 10) s.hud.toast("남은 코인 10개 — 위치가 표시됩니다", "#ffd24a", 1.6, 20);
      }
      // 역습 코어
      for (const c of this.cores) {
        if (!c.on || c.pos.distanceTo(me) > 3.4) continue;
        c.on = false; c.m.group.visible = false;
        this.fright = this.L.coreT; this.chain = 0; this.score += 50;
        for (const ch of this.chasers) if (ch.state === "hunt" || ch.state === "fright") { ch.state = "fright"; ch.vel.multiplyScalar(-0.5); }
        s.fx.ring(c.pos, 0x6ff6ff, 6, 0.6); s.game.sound.play("shieldup");
        s.hud.toast(`역습! ${this.L.coreT}초 동안 추격 드론을 들이받으세요`, "#6ff6ff", 2, 24);
      }
    }
    if (this._coinSnd > 0) this._coinSnd -= dt;
    if (this._pop > 0) this._pop -= dt;
    this._chasers(dt);
    if (this.state === "run" && this.time >= this.L.limit) this._end(false, "time");
  }

  // ── 추격 드론 ──
  _chasers(dt) {
    const s = this.s, w = s.world, col = w.col, pl = s.player, b = pl.body, me = b.pos, L = this.L, t = s.time;
    const rage = this.raged ? 1.15 : 1, frK = this.fright;
    for (const c of this.chasers) {
      // 색: 역습 중 파랑, 끝나기 2초 전부터 천천히 원래 색으로
      const want = c.state === "fright" ? (frK > 2 ? 1 : frK / 2) : 0;
      c.fk += (want - c.fk) * Math.min(1, dt * 6);
      c.m.setFright(c.fk); c.m.tick(dt);
      if (c.state === "dead") {
        c.m.group.visible = false;
        if ((c.t -= dt) <= 0) { c.state = "wait"; c.t = 1.5; c.pos.copy(c.home); c.vel.set(0, 0, 0); c.m.group.visible = true; s.fx.ring(c.home, CHASER[c.type].color, 4, 0.5); }
        continue;
      }
      if (c.state === "wait" || dt === 0) {
        c.m.group.position.set(c.pos.x, c.pos.y + Math.sin(t * 1.5 + c.i) * 0.4, c.pos.z);
        if (dt > 0 && (c.t -= dt) <= 0) c.state = this.fright > 0 ? "fright" : "hunt";
        continue;
      }
      const sp = L.speed * TYPE_K[c.type] * rage * (c.state === "fright" ? 0.6 : 1);
      this._target(c, me, b);
      // 조향: 목표 쪽 + 장애물 회피(앞을 살펴 막혔으면 비켜 오르기) + 지면·천장 + 서로 겹치지 않기
      _des.copy(c.tgt).sub(c.pos);
      const d = _des.length();
      _des.multiplyScalar(sp / Math.max(d, 1.5));
      if (c.detour > 0) { c.detour -= dt; _des.y += sp * 0.9; }
      _b.copy(c.pos).addScaledVector(c.vel, 0.45);
      if (col.querySphere(_b, CH_R + 1.4, _hit) && _hit.collider) { _des.addScaledVector(_hit.normal, sp * 1.2); _des.y += sp * 0.35; }
      const gy = Math.max(w.h(c.pos.x, c.pos.z), -1) + 2;
      if (c.pos.y < gy + 1) _des.y += (gy + 1 - c.pos.y) * 3;
      if (c.pos.y > w.ceiling - 10) _des.y -= (c.pos.y - (w.ceiling - 10)) * 2;
      for (const o of this.chasers) {
        if (o === c || o.state === "dead") continue;
        const dd = c.pos.distanceTo(o.pos);
        if (dd < 4 && dd > 0.01) _des.addScaledVector(_a.copy(c.pos).sub(o.pos), (4 - dd) * 2 / dd);
      }
      _a.copy(_des).sub(c.vel);
      const am = sp * 2.4 * dt, al = _a.length();
      if (al > am) _a.multiplyScalar(am / al);
      c.vel.add(_a);
      _a.copy(c.pos);
      const n = Math.min(5, Math.max(1, Math.ceil(c.vel.length() * dt / (CH_R * 0.5))));
      for (let k = 0; k < n; k++) {
        c.pos.addScaledVector(c.vel, dt / n);
        for (let it = 0; it < 3 && col.querySphere(c.pos, CH_R, _hit); it++) {
          c.pos.addScaledVector(_hit.normal, _hit.depth + 0.01);
          const vn = c.vel.dot(_hit.normal); if (vn < 0) c.vel.addScaledVector(_hit.normal, -1.2 * vn);
        }
      }
      const lim = w.size - 6; c.pos.x = Math.max(-lim, Math.min(lim, c.pos.x)); c.pos.z = Math.max(-lim, Math.min(lim, c.pos.z));
      // 막혀서 거의 못 움직이면 잠깐 위로 비켜 간다
      if (c.pos.distanceTo(_a) < sp * dt * 0.25 && d > 4) { if ((c.stuck += dt) > 1.2) { c.stuck = 0; c.detour = 1.4; } } else c.stuck = Math.max(0, c.stuck - dt);
      // 모형: 진행 방향을 보고 가속 쪽으로 살짝 기운다
      if (c.vel.x * c.vel.x + c.vel.z * c.vel.z > 0.3) { const want2 = Math.atan2(-c.vel.x, -c.vel.z); let dy = want2 - c.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); c.yaw += Math.max(-dt * 5, Math.min(dt * 5, dy)); }
      const g = c.m.group; g.position.copy(c.pos); g.rotation.set(-Math.min(0.35, c.vel.length() * 0.015), c.yaw, 0, "YXZ");
      // 닿았나
      if (pl.crashed || this.state !== "run") continue;
      if (c.pos.distanceTo(me) < TOUCH) {
        if (c.state === "fright") this._eat(c);
        else if (this.inv <= 0) { this._caught(c); return; }
      }
    }
  }
  // 성격별 목표 지점
  _target(c, me, b) {
    const L = this.L, d = c.pos.distanceTo(me), dt = this.s.game.dt || 0.016;
    if (c.state === "fright") {   // 나에게서 멀어지는 쪽 (구역 밖으로 너무 나가지 않게 가운데로 살짝 당김)
      c.tgt.copy(c.pos).sub(me).setY(0).normalize().multiplyScalar(30).add(c.pos);
      c.tgt.lerp(this.center, 0.15); c.tgt.y = Math.max(c.pos.y, this.s.world.h(c.tgt.x, c.tgt.z) + 6);
      return;
    }
    if (this.scatter && d > 14) { c.tgt.copy(c.home); return; }
    if (c.type === "hound" || d < 12) { c.tgt.copy(me); return; }
    if (c.type === "hawk") {   // 내 속도 방향 앞쪽 (최대 30m)
      _v.copy(b.vel).multiplyScalar(1.6); if (_v.length() > 30) _v.setLength(30);
      c.tgt.copy(me).add(_v); return;
    }
    if (c.type === "sentry") {
      if (d < L.sight) c.mem = 6;
      if (c.mem > 0) { c.mem -= dt; c.tgt.copy(me); return; }
      c.patA += dt * 0.35;
      c.tgt.set(c.home.x + Math.cos(c.patA) * 24, c.home.y + 2, c.home.z + Math.sin(c.patA) * 24);
      return;
    }
    // drifter: 떠돌다가 가까우면 가끔 달려든다
    if (c.mem > 0) { c.mem -= dt; c.tgt.copy(me); return; }
    if ((c.roamT -= dt) <= 0) {
      c.roamT = 4 + Math.random() * 3;
      if (d < L.sight * 0.85 && Math.random() < 0.55) { c.mem = 4; c.tgt.copy(me); return; }
      const a = Math.random() * Math.PI * 2, r = Math.random() * L.R;
      c.roam.set(this.center.x + Math.cos(a) * r, 0, this.center.z + Math.sin(a) * r);
      c.roam.y = this.s.world.h(c.roam.x, c.roam.z) + 6 + Math.random() * 10;
    }
    c.tgt.copy(c.roam);
  }
  _eat(c) {
    const s = this.s, pts = 200 * Math.pow(2, Math.min(3, this.chain));
    this.chain++; this.eaten++; this.score += pts;
    c.state = "dead"; c.t = 7 + Math.random() * 3;
    s.fx.destroy(c.pos, 0.7); s.fx.burst(c.pos, 0x7fa8ff, 14, 7, 0.6, 0.25, 4);
    s.game.sound.play("killc");
    s.hud.toast(`${CHASER[c.type].name} 격파  +${pts}`, "#8cc4ff", 1.3, 22);
  }
  _caught(c) {
    const s = this.s, pl = s.player;
    this.lives--; this.lost++;
    s.fx.destroy(pl.body.pos, 0.8); s.game.sound.play("explode", 0.8); s.feel.emit("death");
    if (this.lives <= 0) { pl.breakUp(); return this._end(false, "lives"); }
    s.hud.toast(`${CHASER[c.type].name}에게 잡혔습니다 — 남은 목숨 ${this.lives}`, "#ff8a7a", 2, 22);
    // 출발점에서 다시 · 추격 드론은 집으로 돌아가 차례로 다시 나온다
    this.inv = 3;
    pl.respawn(this.startPos, this.safe.yaw);
    for (const ch of this.chasers) if (ch.state !== "dead") { ch.state = "wait"; ch.t = 1.5 + ch.i * 1.2; ch.pos.copy(ch.home); ch.vel.set(0, 0, 0); }
    this.fright = 0; this.chain = 0;
  }

  _end(win, why) {
    if (this.state === "done") return;
    const L = this.L, t = this.time, under = t <= L.par;
    let bonus = 0;
    if (win) bonus = this.lives * 500 + Math.max(0, Math.round(L.par - t)) * 10;
    this.score += bonus;
    const stars = win ? 1 + (under ? 1 : 0) + (under && this.lost === 0 ? 1 : 0) : 0;
    const rec = tagSubmit("pac", this.lv, stars, this.score);
    const next = win && this.lv < TAG_N ? this.lv + 1 : null;
    this.won = win;
    this.finish({
      title: win ? "단계 완료!" : why === "time" ? "시간 초과" : "추격 드론에게 잡혔습니다",
      sub: `코인 수집 ${this.lv}단계 · ${L.name}`, win, stars, record: rec.newBest && this.score > 0,
      lines: [{ label: "점수", value: `${this.score}${bonus ? ` (완료 보너스 +${bonus})` : ""}` }, { label: "코인", value: `${this.got} / ${this.total}` }, { label: "시간", value: `${fmtTime(t)} (기준 ${fmtTime(L.par)})` },
        { label: "남은 목숨", value: `${Math.max(0, this.lives)} / ${L.lives}` }, { label: "격파한 추격 드론", value: `${this.eaten}` }, { label: "최고 점수", value: `${rec.best}` },
        ...(win && rec.first && next ? [{ label: "잠금 해제", value: `${next}단계 · ${PAC[next - 1].name}` }] : [])],
      tag: { variant: "pac", level: this.lv, next, nextName: next ? PAC[next - 1].name : "", passed: win },
    });
  }

  hudObjective() {
    if (this.state !== "run") return null;
    const me = this.s.player.body.pos, i = this.coins.nearest(me.x, me.y, me.z);
    if (i < 0) return null;
    const o = this._ob || (this._ob = { pos: new THREE.Vector3(), label: "코인", color: "#ffd24a" });
    this.coins.pos(i, o.pos);
    return o;
  }

  hud(h) {
    this.hudCountdown(h);
    if (h.lvl === "off") return;
    const u = h.u, L = h.L, s = this.s, cam = s.camera, me = s.player.body.pos, full = h.lvl === "full";
    const left = Math.max(0, this.L.limit - this.time);
    h.timer(fmtTime(left), left < 30 ? "#ff6b5a" : "#fff", "#ffd24a");
    // 왼쪽 위: 코인 · 점수 · 목숨
    const pw = 196 * u, ph = (full ? 74 : 40) * u, x = L.l, y = L.t;
    h.plate(x, y, pw, ph, { accent: "#ffd24a", skew: full ? 0.1 : 0.2 });
    h.text("코인", x + 20 * u, y + 20 * u, { size: 12, base: "middle", color: "#b4c2d4", shadow: false });
    const pk = this._pop > 0 ? this._pop / 0.35 : 0;   // 먹은 순간 숫자가 잠깐 커지고 하얗게 (0.35초)
    h.text(`${this.total - this.coins.n} / ${this.total}`, x + pw - 14 * u, y + 20 * u, { size: 22 + 6 * pk, align: "right", base: "middle", mono: true, color: pk > 0.3 ? "#ffffff" : "#ffe08a", shadow: false });
    if (full) {
      h.text(`점수 ${this.score}`, x + 14 * u, y + 44 * u, { size: 13, base: "middle", color: "#fff", shadow: false });
      h.text("목숨 " + "◆".repeat(Math.max(0, this.lives)) + "◇".repeat(Math.max(0, this.L.lives - this.lives)), x + pw - 14 * u, y + 44 * u, { size: 13, align: "right", base: "middle", color: "#ff8a9a", shadow: false });
      h.text(`${this.lv}단계 · ${this.L.name}`, x + 14 * u, y + 63 * u, { size: 11, base: "middle", color: "#9fb4c8", shadow: false });
    }
    // 역습 시간
    if (this.fright > 0) {
      h.banner(`역습! 추격 드론을 들이받으세요  ${this.fright.toFixed(1)}`, L.subY + 18 * u, "#6ff6ff", 15);
      h.bar(L.cx - 90 * u, L.subY + 40 * u, 180 * u, 6 * u, this.fright / this.L.coreT, "#6ff6ff");
    } else if (this.inv > 0) h.banner(`보호 ${this.inv.toFixed(1)}초`, L.subY + 18 * u, "#7fe6ff", 14);
    // 가까운 추격 드론 표시 (70m 안)
    for (const c of this.chasers) {
      if (c.state === "dead" || c.state === "wait") continue;
      const d = c.pos.distanceTo(me);
      if (d < 160) h.marker(_v.copy(c.pos).setY(c.pos.y + 5.5), cam,   // 표시는 기체 위로 띄워 기체를 가리지 않게
         c.state === "fright" ? "#7fa8ff" : CHASER[c.type].css, CHASER[c.type].name, d);
    }
    // 남은 코인이 적으면 모두 표시 · 역습 코어
    if (this.coins.n <= 10) for (let i = 0; i < this.coins.max; i++) if (this.coins.act[i]) { this.coins.pos(i, _v); if (_v.distanceTo(me) > 25) h.marker(_v, cam, "#ffd24a", "", _v.distanceTo(me)); }
    else { // 가장 가까운 코인 3개는 늘 표시 (어디로 갈지 알 수 있게)
      const near = [];
      for (let i = 0; i < this.coins.max; i++) if (this.coins.act[i]) { const d = Math.hypot(this.coins.x[i] - me.x, this.coins.y[i] - me.y, this.coins.z[i] - me.z); if (near.length < 3 || d < near[near.length - 1][0]) { near.push([d, i]); near.sort((x, y) => x[0] - y[0]); if (near.length > 3) near.pop(); } }
      for (const [d, i] of near) if (d > 12) { this.coins.pos(i, _v); h.marker(_v, cam, "#ffd24a", "코인", d); }
    }
    for (const c of this.cores) if (c.on && c.pos.distanceTo(me) < 120) h.marker(c.pos, cam, "#6ff6ff", "역습 코어", c.pos.distanceTo(me));
    this._radar(h);
  }

  // 오른쪽 레이더: 코인(금색 점) · 역습 코어(하늘색 마름모) · 추격 드론(성격 색, 역습 중 파랑)
  _radar(h) {
    if (!h.vis("radar")) return;
    const g = h.g, u = h.u, L = h.L, R = L.radarR, cx = L.radarX, cy = L.radarY, b = this.s.player.body, yaw = b.heading || 0, range = 120;
    g.beginPath(); g.arc(cx, cy, R, 0, 7); g.fillStyle = "rgba(10,16,30,0.62)"; g.fill();
    g.lineWidth = 3 * u; g.strokeStyle = "#0b0f1a"; g.stroke();
    g.lineWidth = 1.5 * u; g.strokeStyle = "rgba(255,220,120,0.3)"; g.beginPath(); g.arc(cx, cy, R * 0.5, 0, 7); g.stroke();
    const cs = Math.cos(yaw), sn = Math.sin(yaw), lim = R - 4 * u;
    const dot = (x, z, col, size, shape) => {
      const dx = x - b.pos.x, dz = z - b.pos.z;
      let rx = dx * cs - dz * sn, ry = dx * sn + dz * cs;
      const d = Math.hypot(rx, ry);
      if (d > range) { if (shape === 0) return; rx *= range / d; ry *= range / d; }
      rx = rx / range * lim; ry = ry / range * lim;
      g.beginPath();
      if (shape === 2) { g.moveTo(cx + rx, cy + ry - size * 1.3); g.lineTo(cx + rx + size, cy + ry); g.lineTo(cx + rx, cy + ry + size * 1.3); g.lineTo(cx + rx - size, cy + ry); g.closePath(); }
      else g.arc(cx + rx, cy + ry, size, 0, 7);
      g.fillStyle = col; g.fill();
      if (shape) { g.lineWidth = 1.2 * u; g.strokeStyle = "#0b0f1a"; g.stroke(); }
    };
    const C = this.coins;
    for (let i = 0; i < C.max; i++) if (C.act[i]) dot(C.x[i], C.z[i], "rgba(255,214,90,0.9)", 1.5 * u, 0);
    for (const c of this.cores) if (c.on) dot(c.pos.x, c.pos.z, "#6ff6ff", 3.2 * u, 2);
    for (const c of this.chasers) if (c.state !== "dead") dot(c.pos.x, c.pos.z, c.state === "fright" ? "#7fa8ff" : CHASER[c.type].css, 3.4 * u, 1);
    g.beginPath(); g.moveTo(cx, cy - 6 * u); g.lineTo(cx + 4.5 * u, cy + 4.5 * u); g.lineTo(cx, cy + 2 * u); g.lineTo(cx - 4.5 * u, cy + 4.5 * u); g.closePath();
    g.fillStyle = "#fff"; g.fill();
  }

  dispose() {
    const sc = this.s.world.scene;
    if (this.coins) this.coins.dispose();
    for (const c of this.cores || []) { sc.remove(c.m.group); c.m.dispose(); }
    for (const c of this.chasers || []) { sc.remove(c.m.group); c.m.dispose(); }
    if (this.shield) { this.s.player.model.remove(this.shield); this.shield.geometry.dispose(); this.shield.material.dispose(); }
  }
}
