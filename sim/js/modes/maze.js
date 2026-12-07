// 미로찾기 (게임 모드 "maze") — cfg.mazeRole = "esc" 탈출 | "chase" 추격, cfg.mazeLevel = 1~12. 전용 맵 maze<n> (mazemap.js)
//  탈출: 미로에 흩어진 열쇠를 다 모으면 출구 문이 열린다. 순찰하는 추격 드론에 닿으면 목숨 하나를 잃고 출발점으로 (목숨 3). 출구 방에 들어가면 승리
//  추격: 내가 추격자. 탈출 드론들이 열쇠를 모아 출구로 달아난다 — 닿아서 잡는다. 필요한 수를 잡으면 승리, 둘이 빠져나가거나 시간이 다 되면 패배
//  미로는 여러 층(2~5층)이 쌓인 구조. 층 사이는 바닥 구멍(수직 통로)으로 오르내린다 — 층마다 벽 발광색이 다르고, 지도 옆 막대가 지금 층을 알려 준다
//  AI 는 칸 단위 길찾기(너비 우선, 층 이동 포함)로 칸 가운데를 이어 난다. 같은 층의 같은 칸·이웃 칸에서는 곧장 쫓는다
//  별(탈출): 1 탈출 · 2 목숨 2개 이상 남김 · 3 목숨 그대로 + 기준 시간 안 / 별(추격): 1 승리 · 2 한 기도 안 놓침 · 3 안 놓침 + 기준 시간 안
import * as THREE from "../../vendor/three.module.min.js";
import { registerMode } from "../session.js";
import { Mode } from "./base.js";
import { fmtTime } from "../config.js";
const clock = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
import { buildDrone, botLook } from "../dronemodel.js";
import { MAZE_N, CELL, WALL_T, WALL_H, LH, LAYER_CSS, UP, DOWN, ROLES, layoutOf, mazeSubmit } from "./mazelevels.js";
import "./mazemap.js";

const GOLD = 0xffd24a, RED = 0xff3d4d, GREEN = 0x35ff7a, AMBER = 0xffb02e;
const CSS = { gold: "#ffd24a", red: "#ff5a66", green: "#35ff7a", white: "#e8f4ff", amber: "#ffb02e" };
const TAG_R = 2.3, CATCH_R = 2.9, ARRIVE = 2.2;
const _v = new THREE.Vector3(), _m = new THREE.Matrix4(), _e = new THREE.Euler(0, 0, 0, "YXZ");
const yawTo = (dx, dz) => Math.atan2(-dx, -dz);

// 열쇠 모양: 고리 + 자루 + 이 두 개를 한 덩어리로
let keyGeo = null;
function keyGeometry() {
  if (keyGeo) return keyGeo;
  const parts = [new THREE.TorusGeometry(0.42, 0.13, 6, 18).translate(0, 0.62, 0), new THREE.BoxGeometry(0.2, 1.0, 0.2).translate(0, -0.25, 0),
    new THREE.BoxGeometry(0.38, 0.16, 0.2).translate(0.2, -0.42, 0), new THREE.BoxGeometry(0.3, 0.16, 0.2).translate(0.16, -0.68, 0)];
  const pos = [];
  for (const p of parts) { const q = p.toNonIndexed(); pos.push(...q.attributes.position.array); q.dispose(); p.dispose(); }
  keyGeo = new THREE.BufferGeometry();
  keyGeo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  keyGeo.computeVertexNormals();
  return keyGeo;
}

export class MazeMode extends Mode {
  constructor(session, cfg) {
    super(session, cfg);
    this.role = ROLES[cfg.mazeRole] ? cfg.mazeRole : "esc";
    this.lv = Math.max(1, Math.min(MAZE_N, cfg.mazeLevel | 0 || 1));
    const Lo = layoutOf(this.role, this.lv);
    this.M = Lo.M; this.S = Lo.S; this.lay = Lo;
    this.title = `미로찾기 · ${ROLES[this.role].name} ${this.lv}`;
    this.lives = this.S.lives || 0; this.got = 0; this.caught = 0; this.escaped = 0; this.grace = 0; this.open = false; this.doorK = 0;
    this.stats = { hits: 0, alerts: 0 };
    this.own = [];
  }

  cellPos(c, y = 3, out = new THREE.Vector3()) { return out.set(this.M.cx(c), this.M.cy(c) + y, this.M.cz(c)); }   // y = 그 층 바닥에서의 높이

  start() {
    const s = this.s, w = s.world, sc = w.scene, M = this.M, S = this.S, own = (x) => { this.own.push(x); return x; };
    // 내 자리: 열린 쪽을 보고 선다
    const nb = M.nbrs(this.lay.me, []).find((c) => M.lk(c) === M.lk(this.lay.me));
    this.home = { pos: this.cellPos(this.lay.me, 2.2), yaw: nb === undefined ? 0 : yawTo(M.cx(nb) - M.cx(this.lay.me), M.cz(nb) - M.cz(this.lay.me)) };
    this.placePlayer(this.home.pos, this.home.yaw);
    this.pc = this.lay.me; this.pk = M.lk(this.pc); this.Dp = M.dist(this.pc);
    // 출구 문 (맨 위층 북동쪽 끝 칸의 북쪽) + 출구 방
    const dx = M.cx(M.exit), dz = M.cz(M.exit) - CELL / 2, ey = (this.exitY = M.cy(M.exit));
    this.exitPos = new THREE.Vector3(dx, ey + 3, dz - CELL / 2);
    this.doorPos = new THREE.Vector3(dx, ey + 3, dz);
    const dw = CELL - WALL_T + 0.1;
    this.door = new THREE.Group(); this.door.position.set(dx, ey, dz);
    const slab = new THREE.Mesh(own(new THREE.BoxGeometry(dw, WALL_H, 0.7)), own(new THREE.MeshStandardMaterial({ color: 0x1b2136, roughness: 0.6 })));
    slab.position.y = WALL_H / 2; this.door.add(slab);
    this.doorMat = own(new THREE.MeshBasicMaterial({ color: RED }));
    const barG = own(new THREE.BoxGeometry(dw - 1.4, 0.35, 0.9));
    for (const y of [2.2, 4.5, 6.8]) { const b = new THREE.Mesh(barG, this.doorMat); b.position.y = y; this.door.add(b); }
    sc.add(this.door);
    this.doorCol = w.col.addBox(new THREE.Vector3(dx, ey + WALL_H / 2, dz), new THREE.Vector3(dw / 2, WALL_H / 2, 0.5), null, "door");
    // 열쇠
    const kg = keyGeometry();
    this.keyMat = own(new THREE.MeshBasicMaterial({ color: GOLD }));
    this.keys = this.lay.keys.map((c, i) => {
      const m = new THREE.Mesh(kg, this.keyMat), pos = this.cellPos(c, 3.2);
      m.scale.setScalar(1.7); m.position.copy(pos); m.rotation.y = i * 1.1; sc.add(m);
      return { c, pos, m, on: true, by: null };
    });
    // 상대 드론
    const esc = this.role === "esc";
    this.bots = this.lay.foes.map((c, i) => {
      const model = buildDrone(botLook("racer", esc ? 1 : 0), 2.2, { halo: esc ? RED : AMBER });
      sc.add(model);
      const a = { i, model, home: c, cell: c, to: c, pos: this.cellPos(c, 3 + (i % 3) * 0.5), vel: new THREE.Vector3(), yaw: 0, roll: 0, state: "patrol", goal: -1, Dg: null, lost: 0, on: true, ph: i * 1.7, key: null, flee: false, out: false, pick: false, pickT: 0, tire: 0, tired: 0 };
      model.position.copy(a.pos);
      return a;
    });
  }

  respawnPoint() {
    if (this.role === "esc" && this.pc >= 0 && this.pc !== this.lay.me) return { pos: this.cellPos(this.pc, 2.2), yaw: this.s.player.body.heading };
    return this.home;
  }
  onImpact() {}   // 미로 벽에 부딪혀도 부서지지 않는다 (튕겨 나올 뿐)
  onGo() { this.s.hud.say(this.role === "esc" ? "열쇠를 모아 출구로" : "탈출자를 잡으세요", CSS.gold, 3.5); }

  // ── 진행 ──
  update(dt) {
    super.update(dt);
    const s = this.s, pl = s.player, p = pl.body.pos, M = this.M;
    // 층 단위 가시성: 내 층과 바로 위·아래 층(구멍으로 보이는 범위)의 열쇠·드론만 그린다
    const pk = M.layerAt(p.y), near = (y) => Math.abs(M.layerAt(y) - pk) <= 1;
    for (const k of this.keys) if (k.on && (k.m.visible = near(k.pos.y))) { k.m.rotation.y += dt * 0.9; k.m.position.y = k.pos.y + Math.sin(this.s.time * 1.3 + k.c) * 0.18; }
    if (this.open && this.doorK < 1) { this.doorK = Math.min(1, this.doorK + dt / 1.4); const e = this.doorK * this.doorK * (3 - 2 * this.doorK); this.door.position.y = this.exitY + e * (WALL_H - 0.4); }
    for (const a of this.bots) if (a.on && (a.model.visible = near(a.pos.y))) a.model.userData.tick(dt, 0.4 + a.vel.length() / 30, s.time);
    if (this.state !== "run") return;
    const c = M.cellAt(p.x, p.y, p.z);
    this.pk = M.layerAt(p.y);
    if (c >= 0 && c !== this.pc) { this.pc = c; M.dist(c, this.Dp); }
    if (this.grace > 0) this.grace -= dt;
    if (this.role === "esc") this._escape(dt, pl, p); else this._chase(dt, pl, p);
  }

  _openDoor() {
    if (this.open) return;
    this.open = true; this.doorCol.off = true; this.doorMat.color.setHex(GREEN);
    this.s.game.sound.play("door");
    this.s.hud.say(this.role === "esc" ? "출구가 열렸습니다" : "출구가 열렸습니다 — 막으세요", CSS.green, 3);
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
  // 가려던 칸에 닿았는가. 층을 옮기는 중이면 그 층 높이까지 다 올라가야(내려가야) 닿은 것 — 바닥 턱에 걸리지 않는다
  _reached(a) {
    const M = this.M;
    if (Math.hypot(M.cx(a.to) - a.pos.x, M.cz(a.to) - a.pos.z) >= ARRIVE) return false;
    const hy = a.pos.y - M.cy(a.to);
    return M.lk(a.to) === M.lk(a.cell) && a.to !== a.cell ? hy > 1 && hy < WALL_H - 1 : Math.abs(hy - 3) < 1.3;
  }
  // 칸 to 로 가는 목표 점. 같은 층이면 높이는 조금씩만 바꾸고, 층 이동이면 구멍 가운데를 곧게 오르내린다
  _aim(a, hy, out) {
    const M = this.M, ty = M.cy(a.to) + hy;
    return out.set(M.cx(a.to), M.lk(a.to) === M.lk(a.cell) ? a.pos.y + Math.max(-1, Math.min(1, ty - a.pos.y)) : ty, M.cz(a.to));
  }

  // ── 탈출: 추격 드론 ──
  _escape(dt, pl, p) {
    const M = this.M, S = this.S, hot = this.grace <= 0 && !pl.crashed;
    // 열쇠 줍기
    for (const k of this.keys) if (k.on && k.pos.distanceToSquared(p) < 3.2 * 3.2) {
      k.on = false; k.m.visible = false; this.got++;
      this.s.game.sound.play("keys"); this.s.fx.ring(k.pos, GOLD, 2.4, 0.5);
      if (this.got >= this.keys.length) this._openDoor();
      else if (S.hear) {   // 가장 가까운 순찰 드론이 소리 난 곳을 살피러 온다
        let best = null, bd = 1e9; const D = M.dist(k.c);
        for (const a of this.bots) if (a.state === "patrol" && D[a.cell] < bd) { bd = D[a.cell]; best = a; }
        if (best) { best.goal = k.c; best.Dg = D; }
      }
    }
    // 출구
    if (this.open && p.z < this.doorPos.z - 2.5 && Math.abs(p.x - this.doorPos.x) < CELL / 2 && p.y > this.exitY) return this._end(true);
    for (const a of this.bots) {
      const d = this.Dp[a.cell], see = hot && d >= 0 && (d <= 1 || (d <= S.sight && M.los(a.cell, this.pc, S.sight)));
      if (see) { if (a.state !== "chase") { a.state = "chase"; this.stats.alerts++; this.s.game.sound.play("warn", 0.5); } a.lost = 0; }
      else if (a.state === "chase" && (a.lost += dt) > 3.5 + this.lv * 0.15) { a.state = "patrol"; a.goal = -1; }
      let spd = S.spd * 0.55, ty = 3.1 + Math.sin(this.time * 0.8 + a.ph) * 0.5;   // ty: 층 바닥에서의 높이
      if (a.state === "chase") {
        const by = M.cy(a.cell);
        spd = S.spd; ty = M.lk(a.cell) === this.pk ? Math.max(1.2, Math.min(WALL_H - 1.5, p.y - by)) : 3;
        if (hot && d >= 0 && d <= 1 && M.lk(a.cell) === M.lk(this.pc) && Math.abs(a.pos.y - by - 3) < 2) {   // 같은 층의 같은 칸·이웃 칸: 곧장
          const ca = M.cellAt(a.pos.x, by + 1, a.pos.z);
          a.to = a.cell = ca >= 0 ? ca : a.cell;
          _v.set(p.x, a.pos.y + Math.max(-1, Math.min(1, by + ty - a.pos.y)), p.z);
          this._fly(a, _v, spd, dt);
          if (hot && a.pos.distanceToSquared(p) < TAG_R * TAG_R) return this._hit();
          continue;
        }
        if (this._reached(a)) { a.cell = a.to; a.to = M.step(a.cell, this.Dp); }
      } else if (this._reached(a)) {
        a.cell = a.to;
        if (a.goal < 0 || a.cell === a.goal) { a.goal = (Math.random() * M.N) | 0; a.Dg = M.dist(a.goal); }
        a.to = M.step(a.cell, a.Dg);
      }
      this._fly(a, this._aim(a, M.lk(a.to) === M.lk(a.cell) ? ty : 3, _v), spd, dt);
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
    for (const a of this.bots) { a.cell = a.to = a.home; this.cellPos(a.home, 3, a.pos); a.vel.set(0, 0, 0); a.state = "patrol"; a.goal = -1; a.lost = 0; a.model.position.copy(a.pos); }
  }

  // ── 추격: 탈출 드론 ──
  _pickKey(a) {
    // 열쇠를 맡는 기체는 절반까지만 (나머지는 돌아다니며 눈길을 끈다). 맡은 열쇠는 겹치지 않는다
    const D = this.M.dist(a.cell); let best = null, bd = 1e9, busy = 0;
    for (const b of this.bots) if (b !== a && b.on && b.key && b.key.on) busy++;
    if (busy < Math.ceil(this.bots.length / 2)) for (const k of this.keys) { if (!k.on || (k.by && k.by !== a && k.by.on)) continue; if (D[k.c] >= 0 && D[k.c] < bd) { bd = D[k.c]; best = k; } }
    if (a.key && a.key !== best && a.key.by === a) a.key.by = null;
    a.key = best; if (best) best.by = a;
    return best;
  }
  _decide(a) {
    const M = this.M, Dp = this.Dp, k0 = this.open ? null : this._pickKey(a);
    if (!this.open && !k0 && (a.wander === undefined || a.wander === a.cell)) a.wander = (Math.random() * M.N) | 0;
    const goal = this.open ? M.exit : k0 ? k0.c : a.wander;
    if (goal !== a.goal || !a.Dg) { a.goal = goal; a.Dg = M.dist(goal, a.Dg || undefined); }
    const d = Dp[a.cell], commit = this.open && a.Dg[a.cell] <= 1;
    a.flee = !commit && d >= 0 && d <= (this.lv > 6 ? 4 : 3);
    if (!a.flee) { a.to = M.step(a.cell, a.Dg); return; }
    let best = a.cell, bs = -1e9;
    for (const b of M.nbrs(a.cell, this._nb || (this._nb = []))) {
      const sc = Dp[b] * 10 - a.Dg[b] + (M.nbrs(b, this._nb2 || (this._nb2 = [])).length === 1 ? -14 : 0) + Math.random();
      if (sc > bs) { bs = sc; best = b; }
    }
    a.to = best;
  }
  _chase(dt, pl, p) {
    const M = this.M, S = this.S;
    for (const a of this.bots) {
      if (!a.on) continue;
      if (a.pos.distanceToSquared(p) < CATCH_R * CATCH_R && !pl.crashed) {
        a.on = false; a.model.visible = false; if (a.key && a.key.by === a) a.key.by = null;
        this.caught++; this.s.game.sound.play("killc"); this.s.fx.burst(a.pos, AMBER, 16, 8, 0.5, 0.22, 6); this.s.fx.ring(a.pos, AMBER, 2.6, 0.45);
        if (this.caught >= S.need) return this._end(true);
        continue;
      }
      // 출구 방으로 빠져나가는 중
      if (a.out) {
        if (this._fly(a, this.exitPos, S.spd, dt) < 2) { a.on = false; a.model.visible = false; this.escaped++; this.s.game.sound.play("warn", 0.6); this.s.fx.ring(this.exitPos, GREEN, 3, 0.5); if (this.escaped >= 2) return this._end(false); }
        continue;
      }
      if (this.pc === a.to && a.to !== a.cell && !(this.open && a.to === M.exit)) a.to = a.cell;   // 가려던 칸에 추격자가 들어왔다: 되돌아간다
      // 열쇠 푸는 중: 제자리에 떠 있다. 추격자가 두 칸 안으로 오면 그만두고 달아난다 (처음부터 다시)
      if (a.pick) {
        const k = a.key, d = this.Dp[a.cell];
        if (!k || !k.on || (d >= 0 && d <= 2)) { a.pick = false; a.pickT = 0; this._decide(a); }
        else {
          this._fly(a, _v.copy(k.pos).setY(k.pos.y + 1.3), S.spd, dt);
          k.m.scale.setScalar(1.7 * (1 - 0.55 * a.pickT / S.pick));
          if ((a.pickT += dt) >= S.pick) {
            k.on = false; k.m.visible = false; k.by = null; a.key = null; a.pick = false; a.pickT = 0; this.got++;
            this.s.game.sound.play("keys", 0.5); this.s.fx.ring(k.pos, GOLD, 2, 0.4);
            if (this.got >= this.keys.length) { this._openDoor(); for (const b of this.bots) b.Dg = null; }
            this._decide(a);
          }
          continue;
        }
      }
      if (this._reached(a)) {
        a.cell = a.to;
        if (this.open && a.cell === M.exit) { a.out = true; continue; }
        this._decide(a);
        const k = a.key;
        if (!a.flee && k && k.on && k.c === a.cell && !this.open) { a.pick = true; a.pickT = 0; k.m.scale.setScalar(1.7); continue; }
      }
      // 오래 달아나면 지친다: 5초 넘게 쫓기면 3.5초 동안 느려진다
      if (a.tired > 0) a.tired -= dt;
      else if (a.flee) { if ((a.tire += dt) > 5) { a.tire = 0; a.tired = 3.5; } }
      else a.tire = Math.max(0, a.tire - dt * 0.6);
      this._fly(a, this._aim(a, 3 + Math.sin(this.time * 0.9 + a.ph) * 0.6, _v), a.tired > 0 ? S.spd * 0.6 : a.flee ? S.spd * 1.1 : S.spd, dt);
    }
    if (this.time >= S.time) return this._end(true);   // 시간을 버티면(탈출자 둘이 빠져나가기 전에) 승리
    // 남은 탈출자가 모자라 더는 못 채우는 경우는 없다(need = 전체 - 1, 둘이 나가면 패배)
  }

  _end(win) {
    if (this.state === "done") return;
    const S = this.S, esc = this.role === "esc", t = this.time;
    const stars = !win ? 0 : esc ? 1 + (this.lives >= 2 ? 1 : 0) + (this.lives >= S.lives && t <= S.par ? 1 : 0) : 1 + (this.escaped === 0 ? 1 : 0) + (this.escaped === 0 && t <= S.par ? 1 : 0);
    const rec = mazeSubmit(this.role, this.lv, stars, t);
    const next = win && this.lv < MAZE_N ? this.lv + 1 : null;
    this.won = win;
    const lines = esc
      ? [{ label: "시간", value: `${fmtTime(t)} (기준 ${fmtTime(S.par)})` }, { label: "열쇠", value: `${this.got} / ${this.keys.length}` }, { label: "남은 목숨", value: `${Math.max(0, this.lives)} / ${S.lives}` }]
      : [{ label: "시간", value: `${fmtTime(t)} (기준 ${fmtTime(S.par)})` }, { label: "잡은 탈출자", value: `${this.caught} / ${S.need}` }, { label: "놓친 탈출자", value: `${this.escaped}` }];
    this.finish({
      title: win ? (esc ? "탈출 성공" : "추격 성공") : esc ? "탈출 실패" : "추격 실패", sub: `미로찾기 · ${ROLES[this.role].name} ${this.lv}단계`,
      win, stars, record: win && rec.best, lines,
      maze: { role: this.role, level: this.lv, next, passed: win },
    });
  }

  // ── HUD ──
  _target() {
    const p = this.s.player.body.pos;
    if (this.role === "esc") {
      if (this.open) return { pos: this.exitPos, color: CSS.green, label: "출구", c: this.M.exit };
      let best = null, bd = 1e9;
      for (const k of this.keys) if (k.on) { const d = k.pos.distanceToSquared(p); if (d < bd) { bd = d; best = k; } }
      return best ? { pos: best.pos, color: CSS.gold, label: "열쇠", c: best.c } : null;
    }
    let best = null, bd = 1e9;
    for (const a of this.bots) if (a.on) { const d = a.pos.distanceToSquared(p); if (d < bd) { bd = d; best = a; } }
    return best ? { pos: best.pos, color: CSS.amber, label: "탈출자", c: best.cell } : null;
  }
  // 목표가 다른 층에 있으면: 그리로 가는 길에서 처음 만나는 수직 통로(바닥 구멍)를 가리킨다. 색 = 건너갈 층 색
  _via(t) {
    const M = this.M, pc = this.pc;
    if (!t || pc < 0 || M.lk(t.c) === this.pk || M.lk(pc) !== this.pk) return t;
    const r = this._rt || (this._rt = { pc: -1, tc: -1, D: null, pos: new THREE.Vector3(), k: 0, ok: false });
    if (r.pc !== pc || r.tc !== t.c) {
      if (r.tc !== t.c) r.D = M.dist(t.c, r.D || undefined);
      r.pc = pc; r.tc = t.c; r.ok = false;
      for (let c = pc, i = 0; i < M.N; i++) {
        const nx = M.step(c, r.D);
        if (nx === c) break;
        if (M.lk(nx) !== M.lk(c)) { r.k = M.lk(nx); r.pos.set(M.cx(c), Math.max(M.cy(c), M.cy(nx)) - 0.5, M.cz(c)); r.ok = true; break; }
        c = nx;
      }
    }
    return r.ok ? { pos: r.pos, color: LAYER_CSS[r.k], label: t.label } : t;
  }
  hudObjective() {
    if (this.state !== "run") return null;
    const t = this._via(this._target());
    return t ? { pos: t.pos, label: t.label, color: t.color } : null;
  }

  _wallPath(k) {
    const W = this._wp || (this._wp = []);
    if (W[k]) return W[k];
    const M = this.M, { w, h, open, A } = M, P = new Path2D(), top = k === M.L - 1;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const o = open[k * A + j * w + i];
      if (!(o & 1) && !(top && j === 0 && i === w - 1)) { P.moveTo(i, j); P.lineTo(i + 1, j); }
      if (!(o & 8)) { P.moveTo(i, j); P.lineTo(i, j + 1); }
    }
    P.moveTo(0, h); P.lineTo(w, h); P.lineTo(w, 0);
    return (W[k] = P);
  }
  // 작은 미로 지도 (북쪽이 위, 지금 있는 층만): 벽(층 색) · 수직 통로(채운 네모 = 위로, 빈 네모 = 아래로, 색 = 이어지는 층) · 열쇠 · 문 · 나 · 상대
  //  (탈출 역할에서는 가까이 있거나 나를 쫓는 추격자만). 왼쪽 막대 = 층 (지금 층이 밝고 길다, 옆 점 = 그 층에 남은 열쇠·탈출자·열린 출구)
  _map(h) {
    const g = h.g, L = h.L, M = this.M, u = h.u, R = L.radarR, cs = (R * 2) / Math.max(M.w, M.h + 0.6), K = this.pk, A = M.A;
    const mw = M.w * cs, mh = M.h * cs, x0 = L.radarX + R - mw, y0 = L.touch ? L.radarY - R + cs * 0.6 : L.radarY + R - mh;
    const X = (wx) => x0 + (wx / CELL + M.w / 2) * cs, Y = (wz) => y0 + (wz / CELL + M.h / 2) * cs;
    g.save();
    g.fillStyle = "rgba(8,12,24,0.62)"; g.fillRect(x0 - 3 * u, y0 - cs * 0.6 - 2 * u, mw + 6 * u, mh + cs * 0.6 + 5 * u);
    g.translate(x0, y0); g.scale(cs, cs);
    g.lineWidth = 1.3 * u / cs; g.strokeStyle = LAYER_CSS[K]; g.lineCap = "round"; g.stroke(this._wallPath(K));
    for (let c = 0; c < A; c++) {
      const o = M.open[K * A + c], i = c % M.w, j = (c / M.w) | 0;
      if (o & DOWN) { g.strokeStyle = LAYER_CSS[K - 1]; g.strokeRect(i + 0.27, j + 0.27, 0.46, 0.46); }
      if (o & UP) { g.fillStyle = LAYER_CSS[K + 1]; const q = o & DOWN ? 0.38 : 0.27; g.fillRect(i + q, j + q, 1 - q * 2, 1 - q * 2); }
    }
    if (K === M.L - 1) { g.strokeStyle = this.open ? CSS.green : CSS.red; g.lineWidth = 2.4 * u / cs; g.beginPath(); g.moveTo(M.w - 0.85, 0); g.lineTo(M.w - 0.15, 0); g.stroke(); }
    g.restore();
    const dot = (wx, wz, r, col) => { g.fillStyle = col; g.beginPath(); g.arc(X(wx), Y(wz), r * u, 0, 6.283); g.fill(); };
    const esc = this.role === "esc", has = this._has || (this._has = []);
    has.length = M.L; has.fill(null);
    for (const k of this.keys) if (k.on) { if (M.lk(k.c) === K) dot(k.pos.x, k.pos.z, 2.2, CSS.gold); if (esc) has[M.lk(k.c)] = CSS.gold; }
    for (const a of this.bots) {
      if (!a.on) continue;
      const ak = M.layerAt(a.pos.y);
      if (!esc) has[ak] = CSS.amber;
      if (ak !== K || (esc && a.state !== "chase" && !(this.Dp[a.cell] >= 0 && this.Dp[a.cell] <= 4))) continue;
      dot(a.pos.x, a.pos.z, 2.6, esc ? CSS.red : CSS.amber);
    }
    if (this.open && esc) { has.fill(null); has[M.L - 1] = CSS.green; }
    const b = this.s.player.body, px = X(b.pos.x), py = Y(Math.max(b.pos.z, -M.h * CELL / 2 - CELL * 0.5)), a = -b.heading, r = 5 * u;
    g.save(); g.translate(px, py); g.rotate(a);
    g.beginPath(); g.moveTo(0, -r); g.lineTo(r * 0.7, r * 0.75); g.lineTo(0, r * 0.35); g.lineTo(-r * 0.7, r * 0.75); g.closePath();
    g.fillStyle = "#ffffff"; g.fill(); g.lineWidth = 1.2 * u; g.strokeStyle = "#0b0f1a"; g.stroke();
    g.restore();
    // 층 막대: 아래층이 아래. 지도 왼쪽에 붙인다
    const bh = Math.max(8 * u, 6), gap = Math.max(3 * u, 2), bw = Math.max(20 * u, 15), dr = Math.max(2.4 * u, 2), rx = x0 - 3 * u - gap * 3, yb = y0 + mh + 3 * u;
    g.fillStyle = "rgba(8,12,24,0.62)"; g.fillRect(rx - bw - dr * 4 - gap, yb - M.L * (bh + gap) - gap, bw + dr * 4 + gap * 2, M.L * (bh + gap) + gap);
    for (let k = 0; k < M.L; k++) {
      const y = yb - (k + 1) * (bh + gap), on = k === K, wd = on ? bw : bw * 0.62;
      g.globalAlpha = on ? 1 : 0.45; g.fillStyle = LAYER_CSS[k]; g.fillRect(rx - wd, y, wd, bh);
      g.globalAlpha = 1;
      if (on) { g.lineWidth = 1.2 * u; g.strokeStyle = "#ffffff"; g.strokeRect(rx - wd, y, wd, bh); }
      if (has[k]) { g.fillStyle = has[k]; g.beginPath(); g.arc(rx - bw - dr * 2, y + bh / 2, dr, 0, 6.283); g.fill(); }
    }
  }

  hud(h) {
    this.hudCountdown(h);
    if (h.lvl === "off") return;
    const u = h.u, g = h.g, L = h.L, S = this.S, esc = this.role === "esc", cam = this.s.camera, p = this.s.player.body.pos;
    this._map(h);
    if (this.state !== "run") return;
    const n = this.keys.length;
    if (esc) h.objLine(this.open ? "출구로" : `열쇠 ${this.got}/${n}`, this.open ? CSS.green : CSS.gold, clock(this.time));
    else h.objLine(`남은 탈출자 ${Math.max(0, S.need - this.caught)}`, this.open ? CSS.red : CSS.amber, clock(Math.max(0, S.time - this.time)));
    // 목표 줄 아래: 열쇠 칸(모은 만큼 채움) · 탈출은 목숨, 추격은 놓친 수
    const y = L.subY + 4 * u, step = 13 * u, w = (n - 1) * step;   // 나침반 아래 줄
    for (let i = 0; i < n; i++) {
      const x = L.cx - w / 2 + i * step, on = i < this.got;
      g.beginPath(); g.moveTo(x, y - 5 * u); g.lineTo(x + 5 * u, y); g.lineTo(x, y + 5 * u); g.lineTo(x - 5 * u, y); g.closePath();
      g.fillStyle = on ? (esc ? CSS.gold : CSS.red) : "rgba(10,15,28,0.6)"; g.fill();
      g.lineWidth = 1.2 * u; g.strokeStyle = on ? "#0b0f1a" : "rgba(255,255,255,0.45)"; g.stroke();
    }
    const m = esc ? S.lives : 2, k = esc ? this.lives : this.escaped, bx = L.cx + w / 2 + 20 * u;
    for (let i = 0; i < m; i++) {
      g.beginPath(); g.arc(bx + i * 13 * u, y, 4.4 * u, 0, 6.283);
      g.fillStyle = esc ? (i < k ? "#ff5a7a" : "rgba(10,15,28,0.6)") : i < k ? CSS.red : "rgba(10,15,28,0.6)"; g.fill();
      g.lineWidth = 1.2 * u; g.strokeStyle = "rgba(255,255,255,0.5)"; g.stroke();
    }
    // 세계 속 표지: 지금 목표 하나 + (탈출) 나를 쫓는 추격자
    const t = this._via(this._target());
    if (t) h.marker(t.pos, cam, t.color, "", t.pos.distanceTo(p));
    if (esc) { for (const a of this.bots) if (a.state === "chase") h.marker(a.pos, cam, CSS.red, ""); }
    else if (this.open) h.marker(this.exitPos, cam, CSS.green, "");
  }

  dispose() {
    const sc = this.s.world.scene;
    for (const a of this.bots || []) { sc.remove(a.model); a.model.userData.dispose(); }
    for (const k of this.keys || []) sc.remove(k.m);
    if (this.door) sc.remove(this.door);
    for (const x of this.own) x.dispose();
  }
}

registerMode("maze", MazeMode);
