// 미로찾기 (게임 모드 "maze") — cfg.mazeRole = "esc" 탈출 | "chase" 추격, cfg.mazeLevel = 1~12. 전용 맵 maze<n> (mazemap.js)
//  지붕 덮인 한 층짜리 미로. 길 위에 점이 6m 간격으로 깔려 있다 (점 전부 = InstancedMesh 하나)
//  탈출: 추격 드론을 피해 다니며 점을 모두 먹으면 통과. 닿으면 목숨 하나를 잃고 출발점으로 (목숨 3, 먹은 점은 그대로)
//        큰 점(초록)을 먹으면 잠시 추격 드론이 느려져 달아난다 — 그동안 닿으면 그 드론이 제자리로 돌아가 한동안 쉰다
//  추격: 내가 추격자. 탈출 드론들이 점을 먹고 다닌다 — 닿아서 잡는다. 전부 잡거나 제한 시간까지 점이 남으면 승리, 점이 다 먹히면 패배
//        탈출 드론이 큰 점을 먹으면 잠시 모두 빨라진다
//  AI 는 칸 단위 길찾기(너비 우선)로 칸 가운데를 이어 난다. 같은 칸·이웃 칸에서는 곧장 쫓는다
//  별(탈출): 1 통과 · 2 목숨 2개 이상 남김 · 3 목숨 그대로 + 기준 시간 안 / 별(추격): 1 승리 · 2 전부 잡음 · 3 전부 잡음 + 기준 시간 안
import * as THREE from "../../vendor/three.module.min.js";
import { registerMode } from "../session.js";
import { Mode } from "./base.js";
import { fmtTime } from "../config.js";
import { buildDrone, botLook } from "../dronemodel.js";
import { MAZE_N, CELL, WALL_H, DOT_Y, ROLES, layoutOf, mazeSubmit } from "./mazelevels.js";
import "./mazemap.js";

const clock = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
const DOT = 0xffe08a, BIG = 0x35ff7a, RED = 0xff3d4d, AMBER = 0xffb02e;
const CSS = { dot: "#ffe08a", red: "#ff5a66", green: "#35ff7a", amber: "#ffb02e", dark: "rgba(10,15,28,0.6)" };
const TAG_R = 2.3, CATCH_R = 2.9, ARRIVE = 2.2, EAT_R = 3.6, BOT_EAT_R = 2.8, BIG_S = 2.7, BOOST = 5;
const _v = new THREE.Vector3(), _m = new THREE.Matrix4(), _e = new THREE.Euler(0, 0, 0, "YXZ"), _c = new THREE.Color();
const yawTo = (dx, dz) => Math.atan2(-dx, -dz);

export class MazeMode extends Mode {
  constructor(session, cfg) {
    super(session, cfg);
    this.role = ROLES[cfg.mazeRole] ? cfg.mazeRole : "esc";
    this.lv = Math.max(1, Math.min(MAZE_N, cfg.mazeLevel | 0 || 1));
    const Lo = layoutOf(this.role, this.lv);
    this.M = Lo.M; this.S = Lo.S; this.lay = Lo;
    this.title = `미로찾기 · ${ROLES[this.role].name} ${this.lv}`;
    this.lives = this.S.lives || 0; this.caught = 0; this.grace = 0; this.power = 0; this.boost = 0; this.eaten = 0; this.still = 0;
    this.stats = { hits: 0, alerts: 0 };
    this.own = [];
  }

  cellPos(c, y = 3, out = new THREE.Vector3()) { return out.set(this.M.cx(c), y, this.M.cz(c)); }

  start() {
    const s = this.s, sc = s.world.scene, M = this.M, own = (x) => { this.own.push(x); return x; };
    // 내 자리: 열린 쪽을 보고 선다
    const nb = M.nbrs(this.lay.me, [])[0];
    this.home = { pos: this.cellPos(this.lay.me, 2.2), yaw: nb === undefined ? 0 : yawTo(M.cx(nb) - M.cx(this.lay.me), M.cz(nb) - M.cz(this.lay.me)) };
    this.placePlayer(this.home.pos, this.home.yaw);
    this.pc = this.lay.me; this.Dp = M.dist(this.pc);
    // 점: 한 덩어리로 그린다. 먹힌 점은 크기 0
    this.dots = this.lay.dots.map((d, i) => ({ i, a: d.a, b: d.b, big: d.big, pos: new THREE.Vector3(d.x, DOT_Y, d.z), on: true, by: null }));
    this.total = this.left = this.dots.length;
    this.byCell = Array.from({ length: M.N }, () => []);   // 칸마다 그 칸에 걸친 점 (가운데 점 + 사방 통로 점)
    for (const d of this.dots) { this.byCell[d.a].push(d); if (d.b >= 0) this.byCell[d.b].push(d); }
    const im = (this.dotMesh = new THREE.InstancedMesh(own(new THREE.IcosahedronGeometry(0.36, 1)), own(new THREE.MeshBasicMaterial({ color: 0xffffff })), this.total));
    for (const d of this.dots) { im.setMatrixAt(d.i, _m.makeScale(d.big ? BIG_S : 1, d.big ? BIG_S : 1, d.big ? BIG_S : 1).setPosition(d.pos)); im.setColorAt(d.i, _c.set(d.big ? BIG : DOT)); }
    im.frustumCulled = false; sc.add(im);
    // 상대 드론
    const esc = this.role === "esc";
    this.bots = this.lay.foes.map((c, i) => {
      const model = buildDrone(botLook("racer", esc ? 1 : 0), 2.2, { halo: esc ? RED : AMBER });
      sc.add(model);
      const a = { i, model, home: c, cell: c, to: c, pos: this.cellPos(c, 3 + (i % 3) * 0.5), vel: new THREE.Vector3(), yaw: 0, roll: 0, state: "patrol", goal: -1, Dg: null, D: null, lost: 0, rest: 0, sc: 1, on: true, ph: i * 1.7, dot: null, flee: false, tire: 0, tired: 0 };
      model.position.copy(a.pos);
      return a;
    });
  }

  respawnPoint() {
    if (this.pc >= 0 && this.pc !== this.lay.me) return { pos: this.cellPos(this.pc, 2.2), yaw: this.s.player.body.heading };
    return this.home;
  }
  onImpact() {}   // 미로 벽에 부딪혀도 부서지지 않는다 (튕겨 나올 뿐)
  onGo() { this.s.hud.say(this.role === "esc" ? "점을 모두 먹으세요" : "점이 다 먹히기 전에 잡으세요", CSS.dot, 3.5); }

  _eat(d) {
    d.on = false; d.by = null; this.left--; this.eaten++;
    this.dotMesh.setMatrixAt(d.i, _m.makeScale(0, 0, 0).setPosition(d.pos)); this.dotMesh.instanceMatrix.needsUpdate = true;
  }

  // ── 진행 ──
  update(dt) {
    super.update(dt);
    const s = this.s, pl = s.player, p = pl.body.pos, M = this.M;
    for (const a of this.bots) if (a.on) a.model.userData.tick(dt, 0.4 + a.vel.length() / 30, s.time);
    if (this.state !== "run") return;
    const c = M.cellAt(p.x, p.z);
    if (c >= 0 && c !== this.pc) { this.pc = c; M.dist(c, this.Dp); this.still = 0; } else this.still += dt;   // still: 내가 한 칸에 머문 시간
    if (this.grace > 0) this.grace -= dt;
    if (this.power > 0) this.power -= dt;
    if (this.boost > 0) this.boost -= dt;
    if (this.role === "esc") this._escape(dt, pl, p); else this._chase(dt, pl, p);
  }

  // 한 기 움직이기: 목표 점(tp)을 향해 속도를 부드럽게 맞춘다
  _fly(a, tp, spd, dt) {
    _v.copy(tp).sub(a.pos);
    const d = _v.length();
    if (d > 0.01) _v.multiplyScalar(Math.min(spd, d * 3) / d);
    a.vel.lerp(_v, Math.min(1, dt * 5));
    a.pos.addScaledVector(a.vel, dt);
    const sp = Math.hypot(a.vel.x, a.vel.z);
    if (sp > 0.6) { let dy = yawTo(a.vel.x, a.vel.z) - a.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); a.yaw += dy * Math.min(1, dt * 6); a.roll += (-dy * 1.2 - a.roll) * Math.min(1, dt * 5); }
    a.model.position.copy(a.pos);
    a.model.quaternion.setFromEuler(_e.set(-Math.min(0.35, sp * 0.03), a.yaw, Math.max(-0.5, Math.min(0.5, a.roll))));
    return d;
  }
  _reached(a) { return Math.hypot(this.M.cx(a.to) - a.pos.x, this.M.cz(a.to) - a.pos.z) < ARRIVE; }
  // 칸 to 가운데로 가는 목표 점 (높이는 조금씩만 바꾼다)
  _aim(a, hy, out) { return out.set(this.M.cx(a.to), a.pos.y + Math.max(-1, Math.min(1, hy - a.pos.y)), this.M.cz(a.to)); }
  // 나에게서 가장 멀어지는 이웃 칸 (막다른 칸은 꺼린다)
  _away(a, D) {
    const M = this.M, Dp = this.Dp, nb = this._nb || (this._nb = []), nb2 = this._nb2 || (this._nb2 = []);
    let best = a.cell, bs = Dp[a.cell] * 10 - 3;
    for (const b of M.nbrs(a.cell, nb)) {
      const sc = Dp[b] * 10 - (D ? D[b] : 0) + (M.nbrs(b, nb2).length === 1 ? -14 : 0) + Math.random();
      if (sc > bs) { bs = sc; best = b; }
    }
    return best;
  }

  // ── 탈출: 내가 점을 먹고, 추격 드론이 쫓는다 ──
  _escape(dt, pl, p) {
    const M = this.M, S = this.S, hot = this.grace <= 0 && !pl.crashed, weak = this.power > 0;
    if (this.pc >= 0 && !pl.crashed) for (const d of this.byCell[this.pc]) {
      if (!d.on || Math.hypot(d.pos.x - p.x, d.pos.z - p.z) > EAT_R) continue;
      this._eat(d);
      if (d.big) { this.power = S.power; this.s.game.sound.play("pickup"); this.s.fx.ring(d.pos, BIG, 2.6, 0.5); for (const a of this.bots) { a.state = "patrol"; a.goal = -1; a.to = a.cell; } }
      else this.s.game.sound.play("vblip", 0.55, 0, this.eaten % 2 ? 1 : 1.18);
      if (this.left <= 0) return this._end(true);
    }
    for (const a of this.bots) {
      const k = weak || a.rest > 0 ? 0.68 : 1;   // 힘이 빠진 동안 작아진다 (서서히)
      if (a.sc !== k) { a.sc += Math.max(-dt * 1.5, Math.min(dt * 1.5, k - a.sc)); a.model.scale.setScalar(a.sc); }
      if (a.rest > 0) { a.rest -= dt; this._fly(a, this.cellPos(a.home, 3, _v), S.spd, dt); continue; }
      if (weak) {   // 달아난다. 닿으면 제자리로 돌려보낸다
        if (a.pos.distanceToSquared(p) < CATCH_R * CATCH_R && !pl.crashed) {
          this.s.game.sound.play("killc"); this.s.fx.ring(a.pos, BIG, 2.6, 0.45);
          a.cell = a.to = a.home; this.cellPos(a.home, 3, a.pos); a.vel.set(0, 0, 0); a.model.position.copy(a.pos); a.rest = 4; a.state = "patrol"; a.goal = -1;
          continue;
        }
        if (this._reached(a)) { a.cell = a.to; a.to = this._away(a, null); }
        this._fly(a, this._aim(a, 3, _v), S.spd * 0.5, dt);
        continue;
      }
      const d = this.Dp[a.cell], see = hot && d >= 0 && (d <= 1 || (d <= S.sight && M.los(a.cell, this.pc, S.sight)));
      if (see) { if (a.state !== "chase") { a.state = "chase"; this.stats.alerts++; this.s.game.sound.play("warn", 0.5); } a.lost = 0; }
      else if (a.state === "chase" && (a.lost += dt) > 3.5 + this.lv * 0.15) { a.state = "patrol"; a.goal = -1; }
      let spd = S.spd * 0.55, ty = 3.1 + Math.sin(this.time * 0.8 + a.ph) * 0.5;
      if (a.state === "chase") {
        spd = S.spd; ty = Math.max(1.2, Math.min(WALL_H - 1.5, p.y));
        if (hot && d >= 0 && d <= 1) {   // 같은 칸·이웃 칸: 곧장
          const ca = M.cellAt(a.pos.x, a.pos.z);
          a.to = a.cell = ca >= 0 ? ca : a.cell;
          _v.set(p.x, a.pos.y + Math.max(-1, Math.min(1, ty - a.pos.y)), p.z);
          this._fly(a, _v, spd, dt);
          if (a.pos.distanceToSquared(p) < TAG_R * TAG_R) return this._hit();
          continue;
        }
        if (this._reached(a)) { a.cell = a.to; a.to = M.step(a.cell, this.Dp); }
      } else if (this._reached(a)) {
        a.cell = a.to;
        if (a.goal < 0 || a.cell === a.goal) { a.goal = (Math.random() * M.N) | 0; a.Dg = M.dist(a.goal, a.Dg || undefined); }
        a.to = M.step(a.cell, a.Dg);
      }
      this._fly(a, this._aim(a, ty, _v), spd, dt);
      if (hot && a.pos.distanceToSquared(p) < TAG_R * TAG_R) return this._hit();
    }
  }
  _hit() {
    const s = this.s, pl = s.player;
    this.lives--; this.stats.hits++;
    s.game.sound.play("hurt", 0.8); s.fx.burst(pl.body.pos, RED, 14, 7, 0.5, 0.2, 6);
    if (this.lives <= 0) return this._end(false);
    s.hud.say("잡혔습니다 — 출발점에서 다시", CSS.red, 2.6);
    pl.respawn(this.home.pos, this.home.yaw);
    this.pc = this.lay.me; this.M.dist(this.pc, this.Dp); this.grace = 3;
    for (const a of this.bots) { a.cell = a.to = a.home; this.cellPos(a.home, 3, a.pos); a.vel.set(0, 0, 0); a.state = "patrol"; a.goal = -1; a.lost = 0; a.rest = 0; a.model.position.copy(a.pos); }
  }

  // ── 추격: 탈출 드론이 점을 먹고, 내가 쫓는다 ──
  // 다음 칸 정하기: 쫓기면 달아나고, 아니면 가장 가까운 점으로 (다른 기체가 맡은 점은 미룬다)
  _decide(a) {
    const M = this.M, Dp = this.Dp, D = (a.D = M.dist(a.cell, a.D || undefined));
    const d = Dp[a.cell];
    a.flee = this.still < 6 && d >= 0 && d <= (this.lv > 6 ? 4 : 3);   // 추격자가 한자리에 오래 서 있으면 겁내지 않고 그 둘레 점도 먹으러 온다
    let best = null, bc = 1e9;
    for (const k of this.dots) {
      if (!k.on) continue;
      const c = (k.b < 0 ? D[k.a] : Math.min(D[k.a], D[k.b]) + 0.5) + (k.by && k.by !== a && k.by.on ? 4 : 0) + ((k.i * 7 + a.i * 3) % 5) * 0.05;
      if (c < bc) { bc = c; best = k; }
    }
    if (a.dot && a.dot !== best && a.dot.by === a) a.dot.by = null;
    a.dot = best; if (best) best.by = a;
    if (a.flee || !best) { a.to = this._away(a, null); return; }
    // 통로 점: 한쪽 끝 칸에 있으면 건너편으로, 아니면 가까운 끝 칸으로
    let t = best.b < 0 ? best.a : a.cell === best.a ? best.b : a.cell === best.b ? best.a : D[best.a] <= D[best.b] ? best.a : best.b;
    const nb = this._nb || (this._nb = []);
    for (let g = 0; g < M.N && D[t] > 1; g++) { let nx = t; for (const b of M.nbrs(t, nb)) if (D[b] === D[t] - 1) { nx = b; break; } if (nx === t) break; t = nx; }
    a.to = D[t] === 1 ? t : a.cell;
  }
  _chase(dt, pl, p) {
    const S = this.S;
    for (const a of this.bots) {
      if (!a.on) continue;
      if (a.pos.distanceToSquared(p) < CATCH_R * CATCH_R && !pl.crashed) {
        a.on = false; a.model.visible = false; if (a.dot && a.dot.by === a) a.dot.by = null;
        this.caught++; this.s.game.sound.play("killc"); this.s.fx.burst(a.pos, AMBER, 16, 8, 0.5, 0.22, 6); this.s.fx.ring(a.pos, AMBER, 2.6, 0.45);
        if (this.caught >= S.need) return this._end(true);
        continue;
      }
      for (const d of this.byCell[a.cell]) if (d.on && Math.hypot(d.pos.x - a.pos.x, d.pos.z - a.pos.z) < BOT_EAT_R) {
        this._eat(d);
        if (d.big) { this.boost = BOOST; this.s.game.sound.play("warn", 0.5); this.s.fx.ring(d.pos, BIG, 2.6, 0.5); }
        if (this.left <= 0) return this._end(false);
      }
      if (this.pc === a.to && a.to !== a.cell && this.still < 6) a.to = a.cell;   // 가려던 칸에 추격자가 들어왔다: 되돌아간다
      if (this._reached(a)) { a.cell = a.to; this._decide(a); }
      // 오래 달아나면 지친다: 5초 넘게 쫓기면 3.5초 동안 느려진다
      if (a.tired > 0) a.tired -= dt;
      else if (a.flee) { if ((a.tire += dt) > 5) { a.tire = 0; a.tired = 3.5; } }
      else a.tire = Math.max(0, a.tire - dt * 0.6);
      const spd = S.spd * (a.tired > 0 ? 0.6 : a.flee ? 1.1 : 1) * (this.boost > 0 ? 1.3 : 1);
      this._fly(a, this._aim(a, 3 + Math.sin(this.time * 0.9 + a.ph) * 0.6, _v), spd, dt);
    }
    if (this.time >= S.time) return this._end(true);   // 제한 시간까지 점이 남아 있으면 승리
  }

  _end(win) {
    if (this.state === "done") return;
    const S = this.S, esc = this.role === "esc", t = this.time, all = this.caught >= S.need;
    const stars = !win ? 0 : esc ? 1 + (this.lives >= 2 ? 1 : 0) + (this.lives >= S.lives && t <= S.par ? 1 : 0) : 1 + (all ? 1 : 0) + (all && t <= S.par ? 1 : 0);
    const rec = mazeSubmit(this.role, this.lv, stars, t);
    const next = win && this.lv < MAZE_N ? this.lv + 1 : null;
    this.won = win;
    const lines = esc
      ? [{ label: "시간", value: `${fmtTime(t)} (기준 ${fmtTime(S.par)})` }, { label: "먹은 점", value: `${this.eaten} / ${this.total}` }, { label: "남은 목숨", value: `${Math.max(0, this.lives)} / ${S.lives}` }]
      : [{ label: "시간", value: `${fmtTime(t)} (기준 ${fmtTime(S.par)})` }, { label: "잡은 탈출자", value: `${this.caught} / ${S.need}` }, { label: "남은 점", value: `${this.left} / ${this.total}` }];
    this.finish({
      title: win ? (esc ? "탈출 성공" : "추격 성공") : esc ? "탈출 실패" : "추격 실패", sub: `미로찾기 · ${ROLES[this.role].name} ${this.lv}단계`,
      win, stars, record: win && rec.best, lines,
      maze: { role: this.role, level: this.lv, next, passed: win },
    });
  }

  // ── HUD ──
  // 세계 속 표지 하나: (탈출) 점이 몇 개 안 남으면 가장 가까운 점 · (추격) 가장 가까운 탈출자
  _target() {
    const p = this.s.player.body.pos;
    let best = null, bd = 1e9;
    if (this.role === "esc") {
      if (this.left > 6) return null;
      for (const d of this.dots) if (d.on) { const q = d.pos.distanceToSquared(p); if (q < bd) { bd = q; best = d; } }
      return best ? { pos: best.pos, color: CSS.dot, label: "점" } : null;
    }
    for (const a of this.bots) if (a.on) { const q = a.pos.distanceToSquared(p); if (q < bd) { bd = q; best = a; } }
    return best ? { pos: best.pos, color: CSS.amber, label: "탈출자" } : null;
  }
  hudObjective() { return this.state === "run" ? this._target() : null; }

  _wallPath() {
    if (this._wp) return this._wp;
    const { w, h, open } = this.M, P = new Path2D();
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const o = open[j * w + i];
      if (!(o & 1)) { P.moveTo(i, j); P.lineTo(i + 1, j); }
      if (!(o & 8)) { P.moveTo(i, j); P.lineTo(i, j + 1); }
    }
    P.moveTo(0, h); P.lineTo(w, h); P.lineTo(w, 0);
    return (this._wp = P);
  }
  // 작은 미로 지도 (북쪽이 위): 벽 · 남은 점 · 큰 점 · 나 · 상대
  _map(h) {
    const g = h.g, L = h.L, M = this.M, u = h.u, R = L.radarR, cs = (R * 2) / Math.max(M.w, M.h);
    const mw = M.w * cs, mh = M.h * cs, x0 = L.radarX + R - mw, y0 = L.touch ? L.radarY - R : L.radarY + R - mh;
    const X = (wx) => x0 + (wx / CELL + M.w / 2) * cs, Y = (wz) => y0 + (wz / CELL + M.h / 2) * cs;
    g.save();
    g.fillStyle = "rgba(8,12,24,0.62)"; g.fillRect(x0 - 3 * u, y0 - 3 * u, mw + 6 * u, mh + 6 * u);
    g.translate(x0, y0); g.scale(cs, cs);
    g.lineWidth = 1.3 * u / cs; g.strokeStyle = "rgba(160,176,220,0.9)"; g.lineCap = "round"; g.stroke(this._wallPath());
    g.restore();
    const esc = this.role === "esc", r = Math.max(1, cs * 0.07);
    g.fillStyle = CSS.dot;
    for (const d of this.dots) if (d.on && !d.big) g.fillRect(X(d.pos.x) - r, Y(d.pos.z) - r, r * 2, r * 2);
    const dot = (wx, wz, q, col) => { g.fillStyle = col; g.beginPath(); g.arc(X(wx), Y(wz), q, 0, 6.283); g.fill(); };
    for (const d of this.dots) if (d.on && d.big) dot(d.pos.x, d.pos.z, Math.max(2.4 * u, r * 2.6), CSS.green);
    for (const a of this.bots) if (a.on) dot(a.pos.x, a.pos.z, (esc && (this.power > 0 || a.rest > 0) ? 2 : 2.9) * u, esc ? CSS.red : CSS.amber);
    const b = this.s.player.body, q = 5 * u;
    g.save(); g.translate(X(b.pos.x), Y(b.pos.z)); g.rotate(-b.heading);
    g.beginPath(); g.moveTo(0, -q); g.lineTo(q * 0.7, q * 0.75); g.lineTo(0, q * 0.35); g.lineTo(-q * 0.7, q * 0.75); g.closePath();
    g.fillStyle = "#ffffff"; g.fill(); g.lineWidth = 1.2 * u; g.strokeStyle = "#0b0f1a"; g.stroke();
    g.restore();
  }

  hud(h) {
    this.hudCountdown(h);
    if (h.lvl === "off") return;
    const u = h.u, g = h.g, L = h.L, S = this.S, esc = this.role === "esc", cam = this.s.camera, p = this.s.player.body.pos;
    this._map(h);
    if (this.state !== "run") return;
    if (esc) h.objLine(`남은 점 ${this.left}`, CSS.dot, clock(this.time));
    else h.objLine(`탈출자 ${S.need - this.caught}`, CSS.amber, clock(Math.max(0, S.time - this.time)));
    // 나침반 아래: 남은 점 막대 (먹힐수록 줄어든다) · 탈출은 그 옆에 목숨, 아래 가는 줄 = 큰 점 효과 남은 시간
    const bw = 150 * u, bh = Math.max(6 * u, 4), x = L.cx - bw / 2, y = L.subY + 2 * u;
    g.fillStyle = CSS.dark; g.fillRect(x, y, bw, bh);
    g.fillStyle = esc ? CSS.dot : CSS.amber; g.fillRect(x, y, bw * this.left / this.total, bh);
    g.lineWidth = 1.2 * u; g.strokeStyle = "rgba(255,255,255,0.5)"; g.strokeRect(x, y, bw, bh);
    const pw = esc ? this.power / S.power : this.boost / BOOST;
    if (pw > 0) { g.fillStyle = esc ? CSS.green : CSS.red; g.fillRect(x, y + bh + 3 * u, bw * Math.min(1, pw), Math.max(3 * u, 2)); }
    if (esc) for (let i = 0; i < S.lives; i++) {
      g.beginPath(); g.arc(x + bw + 14 * u + i * 13 * u, y + bh / 2, 4.4 * u, 0, 6.283);
      g.fillStyle = i < this.lives ? "#ff5a7a" : CSS.dark; g.fill();
      g.lineWidth = 1.2 * u; g.strokeStyle = "rgba(255,255,255,0.5)"; g.stroke();
    }
    const t = this._target();
    if (t) h.marker(t.pos, cam, t.color, "", t.pos.distanceTo(p));
    if (esc && this.power <= 0) for (const a of this.bots) if (a.state === "chase" && a.rest <= 0) h.marker(a.pos, cam, CSS.red, "");
  }

  dispose() {
    const sc = this.s.world.scene;
    for (const a of this.bots || []) { sc.remove(a.model); a.model.userData.dispose(); }
    if (this.dotMesh) { sc.remove(this.dotMesh); this.dotMesh.dispose(); }
    for (const x of this.own) x.dispose();
  }
}

registerMode("maze", MazeMode);
