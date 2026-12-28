// 3차 보스 패턴 10종 (보스 두뇌 BossBrain 에 섞어 넣는다 — bossbrain.js)
//  rail 레일 저격: 조준선이 표적을 따라오다(1.6초) 멈춰 굵어지고(0.55초) 그 선으로 한 방 — 멈춘 뒤 옆으로 비키면 된다
//  tail 꼬리 광선: 꼬리 끝에서 옅은 예고 광선 → 같은 높이로 크게 휩쓴다 (높이를 바꾸거나 반대쪽으로)
//  downdraft 하강풍: 표적 머리 위로 옮겨 가 바닥에 원(1.6초) → 원 안을 아래·바깥으로 밀어내고 바닥 가까이면 피해
//  split 마디 분리: 열차·지네의 가운데 마디가 빛나다 떨어져 나와 표적을 쫓아 굴러온다 (부술 수 있다) — 끝나면 마디가 다시 자란다
//  wall 방패벽: 앞에 에너지 벽을 세우고 천천히 돈다 — 정면 사격은 거의 막히고 옆·뒤는 더 아프다 (돌아 들어가라)
//  grab 집게 돌진: 표적 쪽 경고 띠(1.1초) → 벽·턱 앞까지 튀어 나가 끝에서 집게를 닫는다 (띠 밖으로)
//  pods 꼬투리 포위 사격: 꼬투리가 표적 둘레에 고리로 서서 가운데를 겨눈 선(예고) → 그 선으로 한꺼번에 쏜다 (가운데에서 벗어나라)
//  tdash 변신 돌진: 지나갈 길에 옅은 광선(1.2초) → 그 길로 아주 빠르게 꿰뚫고, 지나간 자리에 잠깐 불길이 남는다
//  carpet 융단 폭격: 표적을 가로지르는 경고 원 줄 → 보스가 그 줄 위를 지나며 차례로 터뜨린다 (보스보다 높으면 안전)
//  ringsaw 고리 칼날: 표적 높이에 빛 고리(띠)가 생겨 바깥으로 퍼진다 — 위나 아래로 비켜라 (3단계는 두 겹)
//  난이도 전용 (돌파 작전 하드·헬 — strikerun.js TIERS.add, 어느 차체든 쓴다):
//   cross 십자 포화(하드~): 표적 쪽을 포함한 네 갈래 옅은 예고 광선(1.3초) → 그 선으로 한꺼번에 쏜다. 헬·3단계는 45° 돌려 한 번 더 (광선 사이로 비켜라)
//   bloom 탄막 고리(헬): 충전 구(0.9초) → 느린 빛 구슬 고리를 세 겹(3단계 네 겹)으로 내보낸다. 겹마다 반 칸씩 어긋난다 (틈으로 빠지거나 높이를 바꿔라)
//   spiral 나선 탄막(하드 4단계~): 충전 후 4초 동안 빛 구슬 팔이 돌며 이어서 나간다 (팔 사이 틈을 따라 돌거나 높이를 바꿔라)
//   meteor 유성 낙하(헬 5단계): 표적 둘레에 경고 원이 차례로 깔리고 1.8초 뒤부터 하나씩 터진다 (원 밖으로, 또는 높이 떠서)
//  모든 예고는 서서히 짙어지고 서서히 사라진다 (깜박임·화면 번쩍임 없음)
import * as THREE from "../../vendor/three.module.min.js";

const V3 = THREE.Vector3, _v = new V3(), _w = new V3(), _u = new V3(), _p = new V3(), _d = new V3();

export const PAT_BASE = {
  rail: { name: "레일 저격 — 조준선이 멈추면 비켜라!", col: 0xff3a5a }, tail: { name: "꼬리 광선 — 높이를 바꿔라!", col: 0xff4a30 },
  downdraft: { name: "하강풍 — 원 밖으로!", col: 0xbfe8ff, puff: 0xdfe8f0 }, split: { name: "마디 분리 — 쫓아오는 마디를 부숴라!", col: 0xffa040 },
  wall: { name: "방패벽 — 옆이나 뒤로 돌아라!", col: 0x6ad0ff }, grab: { name: "집게 돌진 — 띠 밖으로!", col: 0xff6a3a },
  pods: { name: "꼬투리 포위 — 가운데에서 벗어나라!", col: 0xd080ff }, tdash: { name: "변신 돌진 — 광선 밖으로!", col: 0xff7a30 },
  carpet: { name: "융단 폭격 — 경고 원 밖으로!", col: 0xff6a2a }, ringsaw: { name: "고리 칼날 — 위아래로 비켜라!", col: 0xffd060 },
  quad: { name: "사지 포화 — 조준선 밖으로!", col: 0xff5a3a }, gyre: { name: "회전 포화 — 광선 사이로 돌아라!", col: 0xff6a3a },
  spiral: { name: "나선 탄막 — 휘는 틈으로 돌아라!", col: 0xff8a5a, kind: "orb" }, meteor: { name: "유성 낙하 — 경고 원 밖으로!", col: 0xff9a3a },
  zones: { name: "구역 포격 — 빈 곳으로 빠져라!", col: 0xff7a3a }, march: { name: "전진 포격 — 열린 길로!", col: 0xff6a3a }, strafe: { name: "횡단 폭격 — 지나갈 길에서 비켜라!", col: 0xff6a2a },
  cross: { name: "십자 포화 — 광선 사이로!", col: 0xff4a6a }, bloom: { name: "탄막 고리 — 틈으로 빠져나가라!", col: 0xff7ad0, kind: "orb" },
};
// 패턴마다 쓸 수 있는 차체 (T: 테마 보스만) — bossdefs COMPAT 에 더해진다
export const PAT_COMPAT = { quad: ["groundT", "shipT", "airT"], gyre: ["groundT", "shipT", "airT"], rail: ["groundT", "shipT", "airT"], tail: ["groundT", "shipT", "airT"], downdraft: ["airT", "shipT"], split: ["groundT"], wall: ["groundT"], grab: ["groundT"], pods: ["groundT", "shipT", "airT"], tdash: ["airT"], carpet: ["airT", "shipT"], ringsaw: ["groundT", "shipT", "airT"], strafe: ["airT", "shipT"] };
// 이 패턴 동안은 두뇌가 거점 이동을 멈춘다 (패턴이 직접 옮기거나 제자리에서 버틴다)
export const PAT_HOLD = new Set(["strafe", "grab", "tdash", "wall", "carpet", "downdraft", "rail", "cross", "gyre"]);
// 함께 겹쳐 쓸 수 있는 가벼운 패턴 (높은 작전·어려움: 큰 패턴과 동시에) — 보스를 옮기지 않는 것만
export const OVERLAY = ["rain", "column", "mines", "lob", "ringsaw", "pods", "cloud"];

const wpos = (o, out) => { o.updateWorldMatrix(true, false); return out.setFromMatrixPosition(o.matrixWorld); };
function segDist(p, o, d, L) { _u.copy(p).sub(o); const t = Math.max(0, Math.min(L, _u.dot(d))); return _u.addScaledVector(d, -t).length(); }
const turnTo = (cur, want, max) => { let d = want - cur; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return cur + Math.max(-max, Math.min(max, d)); };

export const PATTERNS = {
  _anchorPos(name, out) { const T = this.T, o = T && (T.M[name] || T.M.muzzle); return o ? wpos(o, out) : out.copy(this.a.pos); },
  _rayLen(from, dir, L) { const col = this.w.col; col.skip = this.a.unit || null; const d = col.raycast(from, dir, L, 1.5, 0.1); col.skip = null; return d < 0 ? L : Math.max(4, d); },

  // ── 레일 저격 ──
  _p_rail(t, fl, mid) {
    if (!t) return;
    const self = this, fx = this.fx, c = this.c, a = this.a, shots = this.ph === 3 && !mid ? 2 : 1, TRK = mid ? 1.8 : 1.6, LOCK = 0.55, LEN = 220;
    const from = new V3(), dir = new V3(), aim = new V3();
    this._anchorPos("railTip", from); dir.copy(t.pos).sub(from).normalize();
    const bm = fx.beam(this, from, dir, LEN, 0.22, fl.col, TRK, 99, 0.5);
    this.act = { k: "rail", t: 0, n: 0, t0: 0, fired: false, step(dt) {
      const tt = this.t - this.t0;
      self._anchorPos("railTip", from);
      if (tt < TRK) { if (t.alive) { aim.copy(t.pos); dir.lerp(_d.copy(aim).sub(from).normalize(), Math.min(1, dt * 5)).normalize(); } }   // 조준선이 표적을 따라온다
      const L = self._rayLen(from, dir, LEN);
      fx.setBeam(bm, from, dir, L, tt < TRK ? 0.22 : tt < TRK + LOCK ? 0.45 : 1.5);
      if (tt >= TRK + LOCK && !this.fired) {
        this.fired = true; this.n++;
        fx.beam(self, from, dir, L, 1.5, fl.col, 0.05, 0.22, 0.95);
        c.fx.muzzle(from, dir, fl.col, 3); c.snd.play("elaser", c.volAt(from), c.panAt(from), 0.5);
        _p.copy(from).addScaledVector(dir, L); c.fx.explosion(_p, 0.9); c.fx.burst(_p, fl.col, 14, 8, 0.6, 0.4, 3);
        for (const o of c.actors) { if (!self._ok(o)) continue; if (segDist(o.pos, from, dir, L) < 2.0 + (o.radius || 1) && self._reach(from, o)) c.damage(o, mid ? 40 : 55, a, o.pos); }
      }
      if (this.fired && tt > TRK + LOCK + 0.5) {
        if (this.n < shots) { this.t0 = this.t - (TRK - 0.9); this.fired = false; return true; }   // 3단계: 짧게 다시 겨눠 한 번 더
        return false;
      }
      return true;
    }, end() { fx.release(bm); } };
  },

  // ── 사지 포화 (최종 보스): 팔이 하나씩 겨눈다. 조준선이 따라오다 멈추고(0.4초) 그 선으로 연발 — 부서진 팔은 쏘지 못한다 ──
  _p_quad(t, fl) {
    const T = this.T, M = T && T.M; if (!t || !M || !M.armTip) return;
    const self = this, fx = this.fx, c = this.c, a = this.a, arms = [0, 1, 3, 2].filter((i) => M.armLive(i)); if (!arms.length) return;
    const GAP = this.ph === 3 ? 0.5 : 0.75, TRK = 0.9, LOCK = 0.4, N = this.ph === 3 ? 7 : 5, LEN = 200;
    const L = arms.map((i, n) => ({ i, t0: n * GAP, n: 0, lt: 0, len: LEN, from: new V3(), dir: new V3(), bm: null, done: false }));
    this.act = { k: "quad", t: 0, step(dt) {
      let live = false;
      for (const q of L) {
        const tt = this.t - q.t0;
        if (q.done) continue; live = true;
        if (tt < 0) continue;
        if (!M.armLive(q.i)) { q.done = true; if (q.bm) fx.release(q.bm); M.aim[q.i] = null; continue; }
        M.armTip(q.i, q.from);
        if (!q.bm) { q.dir.copy(t.pos).sub(q.from).normalize(); q.bm = fx.beam(self, q.from, q.dir, LEN, 0.2, fl.col, TRK, 99, 0.45); }
        if (tt < TRK && t.alive) q.dir.lerp(_d.copy(t.pos).sub(q.from).normalize(), Math.min(1, dt * 6)).normalize();
        M.aim[q.i] = q.dir;
        if ((q.lt -= dt) <= 0) { q.lt = 0.12; q.len = self._rayLen(q.from, q.dir, LEN); }
        fx.setBeam(q.bm, q.from, q.dir, q.len, tt < TRK ? 0.2 : 0.42);
        while (q.n < N && tt >= TRK + LOCK + q.n * 0.09) {
          q.n++; _w.copy(q.dir).multiplyScalar(60); _w.x += (Math.random() - 0.5) * 1.6; _w.y += (Math.random() - 0.5) * 1.6; _w.z += (Math.random() - 0.5) * 1.6;
          c.fireLaser(a, q.from, _w.normalize(), 11, fl.col, 170); M.kick(q.i);
          if (q.n === 1) { c.fx.muzzle(q.from, q.dir, fl.col, 2.2 * T.S); c.snd.play("elaser", c.volAt(q.from), c.panAt(q.from), 0.55); }
        }
        if (q.n >= N && tt > TRK + LOCK + N * 0.09 + 0.15) { q.done = true; fx.release(q.bm); M.aim[q.i] = null; }
      }
      return live;
    }, end() { for (const q of L) if (q.bm && !q.done) fx.release(q.bm); M.aim.fill(null); } };
  },

  // ── 회전 포화 (최종 보스): 네 팔을 사방으로 벌려 옅은 광선을 뻗고(1.4초) 몸을 통째로 돌린다 — 광선 사이에서 같은 쪽으로 돌거나 높이를 바꿔라 ──
  _p_gyre(t, fl) {
    const T = this.T, M = T && T.M; if (!t || !M || !M.armTip) return;
    const self = this, fx = this.fx, c = this.c, a = this.a, LEN = 160, PRE = 1.4, DUR = this.ph === 3 ? 6 : 5, W = (this.ph === 3 ? 0.62 : 0.48) * (Math.random() < 0.5 ? -1 : 1);
    const YAW = [0.785, -0.785, 2.356, -2.356], from = new V3(), L = [];
    const yaw0 = a.unit ? () => a.unit.group.rotation.y : () => T.yaw;
    const place = (q) => {
      M.armTip(q.i, from); const an = q.y + YAW[q.i] + M.spinY;
      const dh = Math.max(10, Math.hypot(t.pos.x - a.pos.x, t.pos.z - a.pos.z)), p = Math.max(-0.7, Math.min(0.5, Math.atan2(self._gyY - from.y, dh)));
      q.dir.set(-Math.sin(an) * Math.cos(p), Math.sin(p), -Math.cos(an) * Math.cos(p)); M.aim[q.i] = q.dir;
    };
    this._gyY = t.pos.y;
    for (let i = 0; i < 4; i++) if (M.armLive(i)) { const q = { i, y: yaw0(), dir: new V3(), len: LEN, lt: i * 0.03, bm: null }; place(q); q.bm = fx.beam(this, from, q.dir, LEN, 0.25, fl.col, PRE, 99, 0.5); L.push(q); }
    if (!L.length) return;
    M.spinning = true; let v = 0;
    this.act = { k: "gyre", t: 0, step(dt) {
      const on = this.t >= PRE, out = this.t > PRE + DUR;
      v += ((on && !out ? W : 0) - v) * Math.min(1, dt * 1.6); M.spinY += v * dt;   // 서서히 돌기 시작하고 서서히 멈춘다
      if (t.alive) self._gyY += Math.max(-3 * dt, Math.min(3 * dt, t.pos.y - self._gyY));   // 높이는 아주 느리게만 따라온다
      for (const q of L) {
        if (!q.bm) continue;
        if (!M.armLive(q.i)) { fx.release(q.bm); q.bm = null; M.aim[q.i] = null; continue; }
        q.y = yaw0(); place(q);
        if ((q.lt -= dt) <= 0) { q.lt = 0.12; q.len = self._rayLen(from, q.dir, LEN); }
        const g = Math.max(0, Math.min(1, (this.t - PRE) / 0.4)) * (out ? 0 : 1);
        fx.setBeam(q.bm, from, q.dir, q.len, 0.25 + 0.7 * g);
        if (on && !out) for (const o of c.actors) { if (!self._ok(o)) continue; if (segDist(o.pos, from, q.dir, q.len) < 1.3 + (o.radius || 1)) self._tick(o, 14, 0.35, o.pos, from); }
      }
      return this.t < PRE + DUR + 0.5;
    }, end() { for (const q of L) if (q.bm) fx.release(q.bm); M.aim.fill(null); M.spinning = false; } };
  },

  // ── 꼬리 광선 ──
  _p_tail(t, fl, mid) {
    if (!t) return;
    const self = this, fx = this.fx, c = this.c, a = this.a, LEN = 130, from = new V3(), d = new V3();
    this._anchorPos("tailTip", from);
    const base = Math.atan2(t.pos.x - from.x, t.pos.z - from.z), side = Math.random() < 0.5 ? -1 : 1, SW = mid ? 1.1 : 1.35, DUR = mid ? 2.8 : 2.4;
    const pitch = Math.max(-0.6, Math.min(0.35, Math.atan2(t.pos.y - from.y, Math.max(8, Math.hypot(t.pos.x - from.x, t.pos.z - from.z)))));
    const dirAt = (ang, out) => out.set(Math.sin(ang) * Math.cos(pitch), Math.sin(pitch), Math.cos(ang) * Math.cos(pitch));
    const bm = fx.beam(this, from, dirAt(base - side * SW, d), LEN, 0.35, fl.col, 1.2, 99, 0.7);
    this.act = { k: "tail", t: 0, lt: 0, L: LEN, step(dt) {
      self._anchorPos("tailTip", from);
      const e = Math.max(0, Math.min(1, (this.t - 1.2) / DUR)), ang = base - side * SW + side * 2 * SW * (e * e * (3 - 2 * e)), live = this.t >= 1.2;
      dirAt(ang, d);
      if ((this.lt -= dt) <= 0) { this.lt = 0.12; this.L = self._rayLen(from, d, LEN); }
      fx.setBeam(bm, from, d, this.L, live ? 1.2 : 0.35);
      if (live) for (const o of c.actors) { if (!self._ok(o)) continue; if (segDist(o.pos, from, d, this.L) < 1.6 + (o.radius || 1)) self._tick(o, 14, 0.35, o.pos, from); }
      return this.t < 1.2 + DUR + 0.2;
    }, end() { fx.release(bm); } };
  },

  // ── 하강풍 ──
  _p_downdraft(t, fl, mid) {
    const T = this.T; if (!T || !t) return;
    const self = this, fx = this.fx, c = this.c, a = this.a, R = mid ? 14 : 18, C = t.pos.clone(); C.y = this._gy(C);
    const up = C.clone(); up.y = Math.max(C.y + 24, Math.min(t.pos.y + 16, C.y + 60));
    if (this.indoor) up.y = Math.min(up.y, this._ceilY(C) - T.M.H - 2);
    T.goto = up; T.gotoSp = 34;
    const ring = fx.circle(this, _v.set(C.x, C.y + 0.3, C.z), R, fl.col, 1.6, 99, Math.max(6, up.y - C.y - 4), 0.3);
    this.act = { k: "downdraft", t: 0, step(dt) {
      const tt = this.t;
      if (tt < 1.6) return true;
      if (tt < 4.4) {
        const cx = a.pos.x, cz = a.pos.z, gy = self._gy(a.pos);
        ring.g.position.set(cx, gy + 0.3, cz);
        for (const o of c.actors) { if (!self._ok(o)) continue;
          const dx = o.pos.x - cx, dz = o.pos.z - cz, dh = Math.hypot(dx, dz); if (dh > R || o.pos.y > a.pos.y) continue;
          o.vel.y -= 22 * dt; if (dh > 0.1) { o.vel.x += (dx / dh) * 9 * dt; o.vel.z += (dz / dh) * 9 * dt; }
          if (o.pos.y - self._gy(o.pos) < 7) self._tick(o, 12, 0.4, o.pos, a.pos);
        }
        if (Math.random() < dt * 14) { const an = Math.random() * 6.283, r = Math.random() * R; c.fx.puff(_p.set(cx + Math.cos(an) * r, gy + 0.6, cz + Math.sin(an) * r), fl.puff || 0xdfe8f0, 2.2, 0.9, 3); }
        if (Math.random() < dt * 8) c.fx.puff(_p.set(cx + (Math.random() - 0.5) * 6, a.pos.y - 3, cz + (Math.random() - 0.5) * 6), fl.puff || 0xdfe8f0, 1.6, 0.7, 0.4);
        return true;
      }
      return false;
    }, end() { fx.release(ring); } };
  },

  // ── 마디 분리 ──
  _p_split(t, fl, mid) {
    const T = this.T, M = T && T.M, S = M && M.segs; if (!S || !t) return;
    const self = this, fx = this.fx, c = this.c, a = this.a, w = this.w;
    const want = (M.splitSegs || [2, 3]).concat(this.ph === 3 && !mid ? [(M.splitSegs || [2])[0] - 1] : []);
    const idx = want.filter((i) => i >= 0 && S.list[i] && S.list[i].parent === M.root && !S.off.has(i));
    if (!idx.length) return;
    for (const i of idx) fx.orb(this, S.list[i], _v.set(0, M.H * 0.5, 0), M.R * 0.45, fl.col, 1.0, 0.2, 0.4);
    const runs = [];
    this.act = { k: "split", t: 0, step(dt) {
      if (this.t < 1.0) return true;
      if (!this.go) {
        this.go = true;
        for (const i of idx) {
          const g = S.list[i]; g.updateWorldMatrix(true, false);
          const p = new V3(), q = new THREE.Quaternion(), sc = new V3(); g.matrixWorld.decompose(p, q, sc);
          S.off.add(i); g.removeFromParent(); g.position.copy(p); g.quaternion.copy(q); w.scene.add(g);
          const hp = Math.max(60, a.maxHp * (mid ? 0.025 : 0.03));
          const act = c.addProp(new THREE.Object3D(), { name: `${a.name} 마디`, team: 1, radius: M.R * 0.35 + 1, hp: 1e6, maxHp: 1e6, static: true, weakOf: a });
          act.pos.copy(p).setY(p.y + M.H * 0.4);
          runs.push({ i, g, act, hp, t: 0, life: 7, ang: 0 });
          c.fx.ring(p, fl.col, M.R * 0.6, 0.5); c.fx.puff(p, 0x9a8a78, 3, 1.2, 3);
        }
      }
      let alive = 0;
      for (const r of runs) {
        if (r.done) continue;
        r.t += dt; alive++;
        const g = r.g, lost = 1e6 - r.act.hp;
        if (lost > 0) { r.act.hp = 1e6; r.hp -= lost; c.fx.spark(r.act.pos, fl.col, 4); }
        let boom = r.hp <= 0 ? "broken" : r.t > r.life ? "time" : null;
        if (!boom && t.alive) {
          _v.set(t.pos.x - g.position.x, 0, t.pos.z - g.position.z); const dH = _v.length();
          const sp = (mid ? 12 : 14) * Math.min(1, r.t);
          if (dH > 0.5) { _v.multiplyScalar(1 / dH); const nx = g.position.x + _v.x * sp * dt, nz = g.position.z + _v.z * sp * dt, ny = w.h(nx, nz);
            if (Math.abs(ny - g.position.y) < 3 && !w.col.blocked(_p.set(nx, ny + 2, nz), 1.5)) { g.position.x = nx; g.position.z = nz; g.position.y = ny; }
            g.rotation.y = turnTo(g.rotation.y, Math.atan2(-_v.x, -_v.z) + Math.PI, dt * 4); }
          r.act.pos.copy(g.position); r.act.pos.y += M.H * 0.4;
          if (Math.random() < dt * 6) c.fx.puff(_p.copy(g.position).setY(g.position.y + 0.6), 0x9a8a78, 1.6, 0.8, 1.5);
          if (r.t > 1 && r.act.pos.distanceTo(t.pos) < M.R * 0.35 + 5) boom = "hit";
        }
        if (boom) {
          r.done = true; alive--;
          c.removeActor(r.act);
          if (boom === "broken") { c.fx.explosion(r.act.pos, 0.9); c.fx.burst(r.act.pos, fl.col, 16, 8, 0.6, 0.4, 3); }
          else self._boom(r.act.pos.clone(), 8, mid ? 22 : 28, fl.col, 1.1);
          // 마디가 열차로 돌아와 다시 자란다
          g.removeFromParent(); M.root.add(g); g.scale.setScalar(0.05); S.off.delete(r.i); r.grow = 0;
          self._regrow = self._regrow || []; self._regrow.push(g);
        }
      }
      return alive > 0 || this.t < 1.2;
    }, end() { for (const r of runs) if (!r.done) { r.done = true; c.removeActor(r.act); r.g.removeFromParent(); M.root.add(r.g); r.g.scale.setScalar(0.05); S.off.delete(r.i); (self._regrow = self._regrow || []).push(r.g); } } };
  },
  _regrowTick(dt) { const L = this._regrow; if (!L || !L.length) return; for (let i = L.length - 1; i >= 0; i--) { const g = L[i], k = Math.min(1, g.scale.x + dt * 0.7); g.scale.setScalar(k); if (k >= 1) L.splice(i, 1); } },

  // ── 방패벽 ──
  _p_wall(t, fl, mid) {
    const T = this.T, a = this.a, g = a.unit && a.unit.group; if (!T || !g || !t) return;
    const self = this, fx = this.fx, c = this.c, M = T.M, W = M.R * 1.1, H = M.H * 1.05, DUR = mid ? 5 : 6.5;
    const A = new V3(), B = new V3(), f = new V3(), r = new V3();
    const place = () => { const y = g.rotation.y; f.set(-Math.sin(y), 0, -Math.cos(y)); r.set(-f.z, 0, f.x); A.copy(g.position).addScaledVector(f, M.R * 0.85).addScaledVector(r, W); B.copy(g.position).addScaledVector(f, M.R * 0.85).addScaledVector(r, -W); A.y = B.y = self._gy(g.position) + 0.2; };
    place();
    const ln = fx.line(this, A, B, 0.8, fl.col, 0.8, 99, H, 0.45);
    const ar0 = a.armor;
    this.act = { k: "wall", t: 0, fire: 1.2, n: 0, step(dt) {
      if (t.alive) { const want = Math.atan2(-(t.pos.x - g.position.x), -(t.pos.z - g.position.z)); g.rotation.y = turnTo(g.rotation.y, want, dt * (mid ? 0.5 : 0.6)); if (a.unit.yaw !== undefined) a.unit.yaw = g.rotation.y; }
      place(); fx.setLine(ln, A, B, 0.8, H);
      if (this.t > 0.8 && t.alive) {
        _v.copy(t.pos).sub(a.pos).setY(0).normalize();
        a.armor = _v.dot(f) > 0.3 ? 0.08 : 1.3;   // 정면: 거의 막는다 · 옆·뒤: 더 아프다
        if ((this.fire -= dt) <= 0) {   // 벽 뒤에서 짧게 쏜다
          this.fire = this.n % 3 === 2 ? 1.3 : 0.22; this.n++;
          T.M.muzzle.updateWorldMatrix(true, false); _p.setFromMatrixPosition(T.M.muzzle.matrixWorld);
          if (self.w.col.visible(_p, t.pos, 2, a.unit)) { c._lead(_p, t, 80, _w).sub(_p).normalize(); c.fireLaser(a, _p, _w, mid ? 7 : 9, fl.col, 80); }
        }
      }
      return this.t < DUR;
    }, end() { a.armor = T.ph >= 2 ? 1 : ar0; fx.release(ln); } };
  },

  // ── 집게 돌진 ──
  _p_grab(t, fl, mid) {
    const T = this.T, a = this.a, g = a.unit && a.unit.group; if (!T || !g || !t) return;
    const self = this, fx = this.fx, c = this.c, col = this.w.col, M = T.M;
    const dir = new V3(t.pos.x - g.position.x, 0, t.pos.z - g.position.z); const D = dir.length(); if (D < 1) dir.set(0, 0, -1); dir.normalize();
    const Rb = Math.min(3, M.R * 0.4), hy = Math.min(M.cy, 4), MAXL = Math.min(mid ? 40 : 52, D + 8);
    let L = 0; col.skip = a.unit;
    for (let d = 2; d <= MAXL; d += 2) { const x = g.position.x + dir.x * d, z = g.position.z + dir.z * d, y = this.w.h(x, z); if (Math.abs(y - g.position.y) > 3 || col.solidAt(_p.set(x + dir.x * Rb, y + hy, z + dir.z * Rb), Rb)) break; L = d; }
    col.skip = null;
    if (L < 6) { this._start(this.type === "ground" ? "slam" : "barrage"); return; }
    const from = g.position.clone(), to = from.clone().addScaledVector(dir, L); to.y = this._gy(to);
    const W = M.R * 0.9 + 4, reach = M.R * 0.6 + 5;
    const ln = fx.line(this, _v.copy(from).setY(from.y + 0.3), _w.copy(to).setY(to.y + 0.3), W, fl.col, 1.1, 99, Math.min(10, M.H), 0.42);
    T.liftT = 0.25;
    this.act = { k: "grab", t: 0, hit: new Set(), step(dt) {
      const tt = this.t;
      if (tt < 1.1) { g.rotation.y = turnTo(g.rotation.y, Math.atan2(-dir.x, -dir.z), dt * 3); if (a.unit.yaw !== undefined) a.unit.yaw = g.rotation.y; return true; }
      T.liftT = 0;
      const e = Math.min(1, (tt - 1.1) / 0.5), k2 = 1 - (1 - e) * (1 - e);
      g.position.lerpVectors(from, to, k2); g.position.y = self._gy(g.position);
      if (Math.random() < 0.5) c.fx.puff(_v.copy(g.position).setY(g.position.y + 0.8), 0x9a8a78, 2.0, 0.9, 2);
      if (e >= 1 && !this.snap) {
        this.snap = true; _p.copy(g.position).addScaledVector(dir, M.R * 0.6); _p.y = self._gy(_p) + 1;
        c.fx.ring(_p, fl.col, reach, 0.5); c._blast(_p, 1.0); self.m.s.game.sound.play("explode");
        for (const o of c.actors) { if (!self._ok(o) || this.hit.has(o)) continue;
          if (o.pos.distanceTo(_p) < reach + (o.radius || 1) && o.pos.y - self._gy(o.pos) < M.H + 6 && self._reach(_p, o)) { this.hit.add(o); c.damage(o, mid ? 26 : 34, a, o.pos); _v.copy(a.pos).sub(o.pos).normalize(); o.vel.addScaledVector(_v, 10); }
        }
      }
      return tt < 1.1 + 0.5 + 0.6;
    }, end() { fx.release(ln); T.liftT = 0; } };
  },

  // ── 꼬투리 포위 사격 ──
  _p_pods(t, fl, mid) {
    if (!t) return;
    const self = this, fx = this.fx, c = this.c, a = this.a, T = this.T, n = mid ? 4 : this.ph === 3 ? 6 : 5, R = mid ? 20 : 24, vol = this.ph === 3 && !mid ? 2 : 1;
    const MP = T && T.M.pods && T.M.pods.length ? T.M.pods : null;
    const P = [], C = t.pos.clone(), beams = [];
    if (this.indoor) C.y = Math.min(C.y, this._ceilY(C) - 2);
    for (let i = 0; i < n; i++) {
      const src = MP ? wpos(MP[i % MP.length], new V3()) : a.pos.clone().add(_v.set(Math.cos(i) * 3, 2, Math.sin(i) * 3));
      const pr = fx.proj(this, src, _v.set(0, 0, 0), { kind: "spore", color: fl.col, size: 1.0, grav: 0, life: 99, ground: false, spin: 1.5 });
      P.push({ pr, from: src.clone(), to: new V3() });
    }
    if (MP) for (const q of MP) q.visible = false;
    const ring = (rot) => { for (let i = 0; i < n; i++) { const an = rot + (i / n) * Math.PI * 2; P[i].to.set(C.x + Math.cos(an) * R, C.y + (i % 2 ? 3 : -2), C.z + Math.sin(an) * R); if (P[i].to.y < this._gy(P[i].to) + 3) P[i].to.y = this._gy(P[i].to) + 3; } };
    ring(Math.random() * 6.28);
    this.act = { k: "pods", t: 0, v: 0, t0: 0, step(dt) {
      const tt = this.t - this.t0;
      for (const q of P) { if (q.pr.owner !== self || !q.pr.on) continue; const e = Math.min(1, tt / 1.3), k = e * e * (3 - 2 * e); q.pr.pos.lerpVectors(q.from, q.to, k); }
      if (tt >= 1.3 && !beams.length) for (const q of P) { _d.copy(C).sub(q.to); const L = _d.length() * 2; beams.push({ b: fx.beam(self, q.to, _d.normalize(), L, 0.2, fl.col, 1.1, 99, 0.6), q, d: _d.clone(), L }); }
      if (tt >= 1.3 && tt < 2.4) for (const B of beams) fx.setBeam(B.b, B.q.to, B.d, B.L, 0.2 + 0.25 * ((tt - 1.3) / 1.1));
      if (tt >= 2.4 && !this.fired) {
        this.fired = true; this.v++;
        for (const B of beams) { fx.setBeam(B.b, B.q.to, B.d, B.L, 1.1); c.fx.muzzle(B.q.to, B.d, fl.col, 2); }
        for (const o of c.actors) { if (!self._ok(o)) continue; for (const B of beams) if (segDist(o.pos, B.q.to, B.d, B.L) < 1.5 + (o.radius || 1)) { c.damage(o, mid ? 16 : 20, a, o.pos); break; } }
        c.snd.play("elaser", c.volAt(C) * 0.9, c.panAt(C), 0.8);
      }
      if (this.fired && tt > 2.75) {
        for (const B of beams) fx.release(B.b); beams.length = 0;
        if (this.v < vol && t.alive) { this.fired = false; C.copy(t.pos); for (const q of P) q.from.copy(q.pr.pos); ring(Math.random() * 6.28); this.t0 = this.t; return true; }   // 3단계: 고리를 다시 짜서 한 번 더
        return false;
      }
      return true;
    }, end() { for (const B of beams) fx.release(B.b); for (const q of P) if (q.pr.owner === self && q.pr.on) fx._kill(q.pr); if (MP) for (const q of MP) if (q.parent) q.visible = true; } };
  },

  // ── 변신 돌진 ──
  _p_tdash(t, fl, mid) {
    const T = this.T, a = this.a; if (!T || !t) return;
    const self = this, fx = this.fx, c = this.c, from = a.pos.clone(), dir = t.pos.clone().sub(from); const D = dir.length(); dir.normalize();
    const L = Math.min(170, D + 60), to = from.clone().addScaledVector(dir, L);
    const gyT = this._gy(to) + 6; if (to.y < gyT) to.y = gyT;
    if (this.indoor) to.y = Math.min(to.y, this._ceilY(to) - T.M.H);
    dir.copy(to).sub(from); const LL = dir.length(); dir.normalize();
    const pre = fx.beam(this, from, dir, LL, 1.6, fl.col, 1.2, 99, 0.35);
    T.goto = from.clone(); T.gotoSp = 20;
    const cur = new V3(), hit = new Set(), DT = mid ? 0.9 : 0.75;
    this.act = { k: "tdash", t: 0, step(dt) {
      const tt = this.t;
      if (tt < 1.2) return true;
      if (!this.go) { this.go = true; fx.release(pre); fx.beam(self, from, dir, LL, 1.0, fl.col, 0.05, 2.0, 0.6); c.snd.play("boost", c.volAt(a.pos), c.panAt(a.pos), 0.8); }   // 지나간 자리에 불길 (2초)
      const e = Math.min(1, (tt - 1.2) / DT);
      cur.lerpVectors(from, to, e); T.goto = cur; T.gotoSp = 900; T.snap = true;
      if (Math.random() < 0.8) c.fx.puff(_p.copy(a.pos), fl.col, 1.8, 0.6, 0.3);
      for (const o of c.actors) { if (!self._ok(o) || hit.has(o)) continue; if (o.pos.distanceTo(a.pos) < (a.radius || 4) + 4 && self._reach(a.pos, o)) { hit.add(o); c.damage(o, mid ? 24 : 32, a, o.pos); } }
      if (e >= 1) {
        const k = tt - 1.2 - DT;
        for (const o of c.actors) { if (!self._ok(o)) continue; if (segDist(o.pos, from, dir, LL) < 2.5 + (o.radius || 1)) self._tick(o, 8, 0.45, o.pos, o.pos); }   // 남은 불길
        T.goto = to; T.gotoSp = 30; T.snap = false;
        return k < 1.6;
      }
      return true;
    }, end() { fx.release(pre); T.goto = null; T.snap = false; } };
  },

  // ── 융단 폭격 ──
  _p_carpet(t, fl, mid) {
    const T = this.T, a = this.a; if (!T || !t) return;
    const self = this, fx = this.fx, c = this.c, n = mid ? 6 : 8, GAP = 11, R = 8;
    const tg = t.pos.clone(); tg.y = this._gy(tg);
    const dir = _v.copy(tg).sub(a.pos).setY(0); if (dir.lengthSq() < 1) dir.set(1, 0, 0); dir.normalize(); const dv = dir.clone();
    const s0 = tg.clone().addScaledVector(dv, -GAP * (n * 0.4)), spots = [];
    const alt = Math.max(26, Math.min(40, a.pos.y - this._gy(a.pos)));
    for (let i = 0; i < n; i++) { const p = s0.clone().addScaledVector(dv, i * GAP); if (this.indoor && this.w.def.land && !this.w.def.land(p.x, p.z)) continue; p.y = this._gy(p) + 0.3; spots.push({ p, at: 2.2 + i * 0.22, done: false }); }
    for (const s of spots) fx.circle(this, s.p, R, fl.col, s.at, 0, Math.min(alt - 4, 14), 0.42);
    const start = s0.clone().addScaledVector(dv, -18); start.y = this._gy(start) + alt;
    const end = s0.clone().addScaledVector(dv, GAP * n + 18); end.y = this._gy(end) + alt;
    if (this.indoor) { start.y = Math.min(start.y, this._ceilY(start) - T.M.H); end.y = Math.min(end.y, this._ceilY(end) - T.M.H); }
    T.goto = start; T.gotoSp = 40;
    const cur = new V3(), T0 = 2.2 - 18 / 50, DUR = (GAP * n + 36) / 50;
    this.act = { k: "carpet", t: 0, step() {
      const tt = this.t;
      if (tt >= T0) { const e = Math.min(1, (tt - T0) / DUR); cur.lerpVectors(start, end, e); T.goto = cur; T.gotoSp = 400; T.snap = true; }
      for (const s of spots) if (!s.done && tt >= s.at) {
        s.done = true; c.fx.explosion(s.p, 1.1); if (fl.puff) c.fx.puff(s.p, fl.puff, 2.6, 1.2, 3);
        c.snd.playAt ? c.snd.playAt("explode", s.p, self.m.s.camera, 0.4) : 0;
        self._hurt(s.p, R, mid ? 22 : 28, Math.max(6, a.pos.y - s.p.y - 2));   // 보스보다 높이 있으면 안전
      }
      return spots.some((s) => !s.done) || tt < T0 + DUR;
    }, end() { T.goto = null; T.snap = false; } };
  },

  // ══ 전장 전체를 쓰는 공격 (야외) ══
  // 구역 포격: 표적이 있는 곳과 그 둘레의 넓은 구역이 차례로 터진다. 구역 사이 빈 곳은 늘 안전하다
  _p_zones(t, fl, mid) {
    if (!t) return;
    const self = this, c = this.c, R = mid ? 20 : 26, n = mid ? 3 : this.ph === 3 ? 5 : 4, Z = [], a0 = Math.random() * Math.PI * 2;
    for (let i = 0; i < n; i++) {
      const an = a0 + (i / Math.max(1, n - 1)) * Math.PI * 2, d = i ? R * 2.5 : 0, p = new V3(t.pos.x + Math.cos(an) * d, 0, t.pos.z + Math.sin(an) * d); if (!this._inMap(p)) continue;
      p.y = this._gy(p) + 0.3; Z.push({ p, at: 2.6 + i * 0.75, n: 0 });
    }
    if (!Z.length) return;
    for (const z of Z) this.fx.circle(this, z.p, R, fl.col, z.at, 0, 4, 0.34);
    this.act = { k: "zones", t: 0, step() {
      for (const z of Z) while (z.n < 5 && this.t >= z.at + z.n * 0.1) {
        const an = z.n * 1.26 + a0, r = z.n ? R * 0.62 : 0; _p.set(z.p.x + Math.cos(an) * r, 0, z.p.z + Math.sin(an) * r); _p.y = self._gy(_p) + 0.4; c.fx.explosion(_p, 1.25);
        if (!z.n) { c.snd.playAt ? c.snd.playAt("explode", z.p, self.m.s.camera, 0.5) : 0; self._hurt(z.p, R, mid ? 24 : 32, 24); } z.n++;
      }
      return Z.some((z) => z.n < 5);
    } };
  },
  // 전진 포격: 보스 앞에서 시작한 포격 줄이 전장을 가로질러 밀려온다. 줄마다 한 칸이 비어 있다
  _p_march(t, fl, mid) {
    if (!t) return;
    const self = this, c = this.c, fx = this.fx, R = 11, W = 23, COL = mid ? 5 : 7, ROW = mid ? 5 : 7, STEP = 24, WARN = 1.7, GAP = 0.62;
    const o = this._pos().clone(), d = new V3(t.pos.x - o.x, 0, t.pos.z - o.z), D = d.length(); if (D < 1) d.set(1, 0, 0); d.normalize();
    const s0 = Math.max(16, D - STEP * (ROW - 2.5)), sx = -d.z, sz = d.x, L = []; let hole = (COL / 2) | 0;
    for (let r = 0; r < ROW; r++) {
      hole = Math.max(0, Math.min(COL - 1, hole + (Math.random() < 0.5 ? -1 : 1))); const q = { at: WARN + r * GAP, w: 0, done: 0, P: [] };
      for (let i = 0; i < COL; i++) { if (i === hole) continue; const k = (i - (COL - 1) / 2) * W, f = s0 + r * STEP, p = new V3(o.x + d.x * f + sx * k, 0, o.z + d.z * f + sz * k); if (!this._inMap(p)) continue; p.y = this._gy(p) + 0.3; q.P.push(p); }
      L.push(q);
    }
    this.act = { k: "march", t: 0, step() {
      for (const q of L) {
        if (!q.w && this.t >= q.at - WARN) { q.w = 1; for (const p of q.P) fx.circle(self, p, R, fl.col, WARN, 0, 2.5, 0.38); }
        if (!q.done && this.t >= q.at) { q.done = 1; q.P.forEach((p, i) => { c.fx.explosion(p, 1.05); if (!i && c.snd.playAt) c.snd.playAt("explode", p, self.m.s.camera, 0.42); self._hurt(p, R, mid ? 20 : 26, 14); }); }
      }
      return L.some((q) => !q.done);
    } };
  },
  // 횡단 폭격: 전장 한쪽 끝으로 물러났다가 표적 위를 지나 반대쪽 끝까지 폭탄을 떨어뜨리며 날아간다. 끝난 자리에 머문다
  _p_strafe(t, fl, mid) {
    const T = this.T, a = this.a; if (!T || !t) return;
    const self = this, c = this.c, fx = this.fx, HALF = mid ? 75 : 110, GAP = 14, R = mid ? 8 : 10, V = mid ? 46 : 54, T0 = 2.8, tg = t.pos.clone(), d = new V3(tg.x - a.pos.x, 0, tg.z - a.pos.z); if (d.lengthSq() < 1) d.set(1, 0, 0); d.normalize();
    const alt = Math.max(28, Math.min(44, a.pos.y - this._gy(a.pos))), at = (s) => { const p = new V3(tg.x + d.x * s, 0, tg.z + d.z * s); p.y = this._gy(p); return p; };
    let e = HALF; while (e > 30 && !this._inMap(at(e))) e -= 10; let b = -HALF; while (b < -30 && !this._inMap(at(b))) b += 10;
    const S0 = at(b), E = at(e); S0.y += alt; E.y += alt; const spots = []; for (let s = b + 20; s <= e - 6; s += GAP) { const p = at(s); p.y += 0.3; if (this._inMap(p)) spots.push({ p, s, done: 0, c: fx.circle(this, p, R, fl.col, T0, 9, 2.5, 0.38) }); }
    T.goto = S0; T.gotoSp = 60; const p0 = new V3(), cur = new V3(); let go = 0, dur = 1;
    this.act = { k: "strafe", t: 0, step() {
      if (this.t < T0) return true;
      if (!go) { go = 1; p0.copy(self._pos()); dur = Math.max(1, p0.distanceTo(E) / V); T.goto = cur; T.gotoSp = 400; T.snap = true; }
      const k = Math.min(1, (this.t - T0) / dur); cur.lerpVectors(p0, E, k); const s = (cur.x - tg.x) * d.x + (cur.z - tg.z) * d.z;
      for (const q of spots) if (!q.done && (s >= q.s || k >= 1)) { q.done = 1; fx.release(q.c); c.fx.explosion(q.p, 1.1); if (fl.puff) c.fx.puff(q.p, fl.puff, 2.6, 1.2, 3); if (c.snd.playAt) c.snd.playAt("explode", q.p, self.m.s.camera, 0.4); self._hurt(q.p, R, mid ? 22 : 28, Math.max(8, a.pos.y - q.p.y - 2)); }
      return k < 1;
    }, end() { for (const q of spots) if (!q.done) fx.release(q.c); T.goto = null; T.snap = false; if (go) { const P = self._pos(), u = a.unit; self.farGoal = new V3(P.x, self._gy(P), P.z); self.moveT = 5; if (u && u.home) { u.home.x = P.x; u.home.z = P.z; } } } };
  },

  // ── 십자 포화 (하드·헬) ──
  _p_cross(t, fl, mid) {
    if (!t) return;
    const self = this, fx = this.fx, c = this.c, a = this.a, LEN = mid ? 90 : 130, WARN = mid ? 1.5 : 1.3, FIRE = 0.35;
    const hell = !!(this.m.tier && this.m.tier.add && this.m.tier.add.length > 1), rounds = !mid && (hell || this.ph === 3) ? 2 : 1;
    const from = new V3(), d0 = new V3(), dirs = [0, 1, 2, 3].map(() => new V3()), lens = [0, 0, 0, 0];
    this._anchorPos("muzzle", from);
    d0.copy(t.pos).sub(from); const hd = Math.max(6, Math.hypot(d0.x, d0.z)), base = Math.atan2(d0.x, d0.z), pitch = Math.max(-0.9, Math.min(0.6, Math.atan2(d0.y, hd)));
    let beams = [];
    const aim = (rot) => { for (let i = 0; i < 4; i++) { const ang = base + rot + i * Math.PI / 2; dirs[i].set(Math.sin(ang) * Math.cos(pitch), Math.sin(pitch), Math.cos(ang) * Math.cos(pitch)); lens[i] = self._rayLen(from, dirs[i], LEN); } };
    const tele = (w) => { beams = dirs.map((d, i) => fx.beam(self, from, d, lens[i], 0.3, fl.col, w, 99, 0.45)); };
    aim(0); tele(WARN);
    this.act = { k: "cross", t: 0, n: 0, t0: 0, w: WARN, fired: false, hit: new Set(), step() {
      const tt = this.t - this.t0;
      if (tt >= this.w && !this.fired) {
        this.fired = true; this.n++; this.hit.clear();
        for (let i = 0; i < 4; i++) { fx.setBeam(beams[i], from, dirs[i], lens[i], 1.5); c.fx.muzzle(from, dirs[i], fl.col, 2.2); }
        c.snd.play("elaser", c.volAt(from), c.panAt(from), 0.6);
      }
      if (this.fired && tt < this.w + FIRE) {
        for (const o of c.actors) { if (!self._ok(o) || this.hit.has(o)) continue;
          for (let i = 0; i < 4; i++) if (segDist(o.pos, from, dirs[i], lens[i]) < 1.7 + (o.radius || 1) && self._reach(from, o)) { this.hit.add(o); c.damage(o, mid ? 22 : 30, a, o.pos); break; } }
      }
      if (this.fired && tt >= this.w + FIRE) {
        for (const b of beams) fx.release(b); beams = [];
        if (this.n >= rounds) return tt < this.w + FIRE + 0.3;
        if (tt >= this.w + FIRE + 0.5) { this.t0 = this.t; this.w = 1.0; this.fired = false; aim(Math.PI / 4); tele(1.0); }   // 45° 돌려 한 번 더 (짧은 예고)
      }
      return true;
    }, end() { for (const b of beams) fx.release(b); } };
  },

  // ── 탄막 고리 (헬) ──
  _p_bloom(t, fl, mid) {
    if (!t) return;
    const self = this, fx = this.fx, c = this.c, a = this.a, N = mid ? 8 : 10, WAVES = mid ? 2 : this.ph === 3 ? 4 : 3, SP = 19, CH = 0.9, GAPT = 0.75;
    const from = new V3(), d0 = new V3(), v = new V3();
    fx.orb(this, this._muz(), _v.set(0, 0, 0), (a.radius || 3) * 0.4 + 1.2, fl.col, CH, 0.05);
    let base = 0, pitch = 0;
    this.act = { k: "bloom", t: 0, n: 0, step() {
      if (this.t < CH + this.n * GAPT) return true;
      if (this.n >= WAVES) return false;
      self._anchorPos("muzzle", from);
      if (this.n === 0) { const tp = t.alive ? t.pos : a.pos; d0.copy(tp).sub(from); base = Math.atan2(d0.x, d0.z); pitch = Math.max(-0.9, Math.min(0.5, Math.atan2(d0.y, Math.max(6, Math.hypot(d0.x, d0.z))))); }
      const off = (this.n % 2) * (Math.PI / N);   // 겹마다 반 칸 어긋나게 — 첫 겹은 구슬 하나가 표적 쪽으로
      for (let i = 0; i < N; i++) {
        const ang = base + off + (i / N) * Math.PI * 2;
        v.set(Math.sin(ang) * Math.cos(pitch), Math.sin(pitch), Math.cos(ang) * Math.cos(pitch)).multiplyScalar(SP);
        fx.proj(self, from, v, { kind: fl.kind || "orb", color: fl.col, size: 1.15, grav: 0, life: 5.5, hitR: 1.5, spin: 1.5, ground: true,
          onHit: (p, o) => { if (self._reach(p, o)) { c.damage(o, mid ? 12 : 15, a, p); c.fx.burst(p, fl.col, 8, 6, 0.4, 0.3, 2); } } });
      }
      c.snd.play("elaser", c.volAt(from) * 0.7, c.panAt(from), 1.3);
      this.n++;
      return true;
    } };
  },

  // ── 나선 탄막 (하드 4단계~) ──
  _p_spiral(t, fl, mid) {
    if (!t) return;
    const self = this, fx = this.fx, c = this.c, a = this.a, ARMS = 3 + (this.sub > 1 ? 1 : 0), CH = 0.9, DUR = 4.2, GAPT = 0.22, SP = 17;
    const from = new V3(), v = new V3(), d0 = new V3();
    fx.orb(this, this._muz(), _v.set(0, 0, 0), (a.radius || 3) * 0.4 + 1.2, fl.col, CH, 0.05);
    this._anchorPos("muzzle", from); d0.copy(t.pos).sub(from);
    const ang0 = Math.atan2(d0.x, d0.z), pitch = Math.max(-0.7, Math.min(0.4, Math.atan2(d0.y, Math.max(6, Math.hypot(d0.x, d0.z))))), dirS = Math.random() < 0.5 ? -1 : 1;
    this.act = { k: "spiral", t: 0, n: 0, step() {
      if (this.t < CH) return true;
      if (this.t > CH + DUR) return false;
      if (this.t < CH + this.n * GAPT) return true;
      self._anchorPos("muzzle", from);
      const base = ang0 + dirS * this.n * 0.3;
      for (let i = 0; i < ARMS; i++) {
        const ang = base + (i / ARMS) * Math.PI * 2;
        v.set(Math.sin(ang) * Math.cos(pitch), Math.sin(pitch), Math.cos(ang) * Math.cos(pitch)).multiplyScalar(SP);
        fx.proj(self, from, v, { kind: fl.kind || "orb", color: fl.col, size: 1.0, grav: 0, life: 5, hitR: 1.4, spin: 1.5, ground: true,
          onHit: (p, o) => { if (self._reach(p, o)) { c.damage(o, mid ? 10 : 13, a, p); c.fx.burst(p, fl.col, 8, 6, 0.4, 0.3, 2); } } });
      }
      if (this.n % 4 === 0) c.snd.play("elaser", c.volAt(from) * 0.6, c.panAt(from), 1.2);
      this.n++;
      return true;
    } };
  },

  // ── 유성 낙하 (헬 5단계) ──
  _p_meteor(t, fl, mid) {
    if (!t) return;
    const self = this, fx = this.fx, c = this.c, a = this.a, N = mid ? 6 : 9, R = 7, tg = t.pos.clone(), spots = [];
    for (let i = 0; i < N; i++) {
      const an = Math.random() * Math.PI * 2, rad = i === 0 ? 0 : 8 + Math.random() * 26, p = new V3(tg.x + Math.cos(an) * rad, 0, tg.z + Math.sin(an) * rad);
      if (this.indoor && this.w.def.land && !this.w.def.land(p.x, p.z)) continue;
      p.y = this._gy(p) + 0.3; spots.push({ p, at: 1.8 + i * 0.28, done: false });
    }
    for (const s of spots) fx.circle(this, s.p, R, fl.col, s.at, 0, 14, 0.42);
    this.act = { k: "meteor", t: 0, step() {
      for (const s of spots) if (!s.done && this.t >= s.at) {
        s.done = true; c.fx.explosion(s.p, 1.1); c.fx.ring(s.p, fl.col, R, 0.5);
        c.snd.playAt ? c.snd.playAt("explode", s.p, self.m.s.camera, 0.4) : 0;
        self._hurt(s.p, R, mid ? 20 : 26, 10);
      }
      return spots.some((s) => !s.done);
    } };
  },

  // ── 고리 칼날 ──
  _p_ringsaw(t, fl, mid) {
    if (!t) return;
    const self = this, fx = this.fx, c = this.c, a = this.a, o0 = this._pos().clone(), MAX = mid ? 75 : 95, H = 3.2, SP = 22;
    const g0 = this._gy(o0), ys = [Math.max(g0 + 3, t.pos.y)];
    if (this.ph === 3 && !mid) ys.push(ys[0] - 9 < g0 + 3 || Math.random() < 0.5 ? ys[0] + 9 : ys[0] - 9);   // 두 겹: 다른 높이
    if (this.indoor) for (let i = 0; i < ys.length; i++) ys[i] = Math.min(ys[i], this._ceilY(o0) - 3);
    const R0 = (a.radius || 4) + 2, rings = ys.map((y, i) => ({ y, t0: 1.2 + i * 0.9, s: fx.circle(this, _v.set(o0.x, y - H / 2, o0.z), R0, fl.col, 1.2 + i * 0.9, 99, H, 0.6, true), hit: new Set() }));
    this.act = { k: "ringsaw", t: 0, step() {
      const tt = this.t; let live = false;
      for (const R of rings) {
        if (tt < R.t0) { live = true; continue; }
        const r = R0 + (tt - R.t0) * SP;
        if (r > MAX) { if (!R.off) { R.off = true; fx.release(R.s); } continue; }
        live = true; fx.resizeCircle(R.s, r, H);
        for (const o of c.actors) { if (!self._ok(o) || R.hit.has(o)) continue;
          const d = Math.hypot(o.pos.x - o0.x, o.pos.z - o0.z); if (Math.abs(d - r) > 2.4 + (o.radius || 1) || Math.abs(o.pos.y - R.y) > H * 0.5 + 1.2 + (o.radius || 1)) continue;
          if (!self._reach(_p.set(o0.x, R.y, o0.z), o)) continue;
          R.hit.add(o); c.damage(o, mid ? 20 : 26, a, o.pos);
        }
      }
      return live;
    }, end() { for (const R of rings) fx.release(R.s); } };
  },
};
