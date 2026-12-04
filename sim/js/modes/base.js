// 게임 모드 공통: 카운트다운, 추락 후 재배치, 구역 이탈, 결과 처리
import * as THREE from "../../vendor/three.module.min.js";

export class Mode {
  constructor(session, cfg) {
    this.s = session;
    this.cfg = cfg;
    this.time = 0;                 // 진행 시간(카운트다운 제외)
    this.state = "countdown";      // countdown | run | done
    this.count = 3.6;
    this._lastBeep = 4;
    this.result = null;
    this.respawnDelay = 1.5;
    this.combat = null;
    this.title = "";
  }

  get locked() { return this.state !== "run"; }

  // 월드 생성 직후 호출. 플레이어 시작 위치를 정한다
  start() {
    const sp = this.s.map.spawn || { pos: [0, 0.3, 0], yaw: 0 };
    this.placePlayer(new THREE.Vector3(...sp.pos), (sp.yaw || 0) * Math.PI / 180);
  }

  placePlayer(pos, yaw) {
    const w = this.s.world, p = pos.clone();
    const gy = w.h(p.x, p.z, p.y) + this.s.player.body.radius + 0.05;
    if (p.y < gy) p.y = gy;
    this.s.player.setSpawn(p, yaw);
    this.s.player.respawn();
    this._free = null; this._embT = 0;
  }

  respawnPoint() { return this.s.player.spawn; }

  physicsStep() {}

  // 충돌: 세게 부딪히면 추락 처리
  onImpact(impact, hard) { if (hard && this.state === "run") this.s.player.breakUp(); }

  onReset() {
    const r = this.respawnPoint();
    this.s.player.respawn(r.pos, r.yaw);
  }

  update(dt) {
    const s = this.s, pl = s.player, b = pl.body;
    if (this.state === "countdown") {
      this.count -= dt;
      const n = Math.ceil(this.count);
      if (n < this._lastBeep && n >= 1 && n <= 3) { this._lastBeep = n; s.game.sound.play("beep"); }
      if (this.count <= 0) { this.state = "run"; s.game.sound.play("go"); s.hud.toast("GO!", "#35ff7a", 0.9, 54); this.onGo(); }
      return;
    }
    if (this.state === "run") this.time += dt;
    // 추락 → 잠시 후 재배치
    if (pl.crashed && pl.crashTimer > this.respawnDelay) this.onReset();
    // 구역 경계: 경고·폭파 없이 보이지 않는 벽처럼 막는다 (바깥으로 향하던 속도만 없앤다)
    const R = s.world.size + 40, top = s.world.ceiling + 40, v = b.vel;
    if (b.pos.x > R) { b.pos.x = R; if (v.x > 0) v.x = 0; } else if (b.pos.x < -R) { b.pos.x = -R; if (v.x < 0) v.x = 0; }
    if (b.pos.z > R) { b.pos.z = R; if (v.z > 0) v.z = 0; } else if (b.pos.z < -R) { b.pos.z = -R; if (v.z < 0) v.z = 0; }
    if (b.pos.y > top) { b.pos.y = top; if (v.y > 0) v.y = 0; }
    const gy = s.world.h(b.pos.x, b.pos.z, b.pos.y);   // y: 층이 둘인 맵(city_r2 지상·지하)에서 지금 층의 바닥
    if (b.pos.y < gy - 5) { b.pos.y = gy + 1; if (v.y < 0) v.y = 0; }   // 지형 속으로 빠졌을 때는 조용히 위로
    // 충돌체 속에 박힘(벽·건물·암반 안에서 다시 나왔거나 밀려 들어감): 0.3초 넘게 중심이 막힌 곳에 있으면 마지막으로 비어 있던 자리로
    //  (층이 둘인 맵에서 건물 속 부활 → 바닥 밑 암반으로 밀려나 '보이는 건물은 통과, 허공에서 부딪힘'이 되던 문제)
    if (this._rsN !== pl.respawnN) { this._rsN = pl.respawnN; this._free = null; this._embT = 0; }
    if (!pl.crashed && !b.disabled) {
      const col = s.world.col;
      if (col.blocked(b.pos, 0)) {
        if ((this._embT = (this._embT || 0) + dt) > 0.3 && this._free) { b.pos.copy(this._free); v.set(0, 0, 0); this._embT = 0; }
      } else {
        this._embT = 0;
        if (!col.blocked(b.pos, b.radius + 0.4)) (this._free || (this._free = b.pos.clone())).copy(b.pos);
      }
    }
  }

  onOutOfBounds() {
    this.s.hud.toast("신호 끊김 — 재배치", "#ff6b5a");
    this.onReset();
  }

  onGo() {}

  // HUD 에 알려 줄 현재 목표(거리계·나침반·레이더가 사용): { pos: Vector3, label, color, dist?, pill? } 또는 null
  hudObjective() { return null; }

  // 카운트다운 숫자 (숫자가 바뀔 때마다 튀어나오듯)
  hudCountdown(h) {
    if (this.state !== "countdown") return;
    const n = Math.ceil(this.count), g = h.g;
    if (n >= 1 && n <= 3) {
      const f = n - this.count, sc = 1 + Math.max(0, 0.22 - f) * 2.6;
      g.save(); g.translate(h.W / 2, h.H * 0.4); g.scale(sc, sc);
      h.text(String(n), 0, 0, { size: 104, align: "center", base: "middle", color: n === 1 ? "#ff8a2a" : "#ffd24a" });
      g.restore();
    } else if (n > 3) h.text("준비", h.W / 2, h.H * 0.4, { size: 46, align: "center", base: "middle", color: "#fff" });
  }

  hud() {}

  finish(result) {
    if (this.state === "done") return;
    this.state = "done";
    this.result = result;
    this.s.game.sound.play(result.win === false ? "fail" : "win");
    this.s.onFinish(result);
  }

  dispose() {}
}

// 별점: 기준값 배열 [1성, 2성, 3성] 대비 (lower=true 면 작을수록 좋음)
export function stars(value, th, lower = false) {
  let n = 0;
  for (const t of th) if (lower ? value <= t : value >= t) n++;
  return n;
}
