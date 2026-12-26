// 지상 유닛(전차 4종 · 보행 로봇 4종)·함선(전투함·구축함·순양함·항모·기함)의 전술: 움직이며 쏘고, 여럿이 함께 싸운다 (enemies.js 가 쓴다)
//  예전: 표적과 상관없이 본진 둘레의 아무 점으로 걸었고(로봇 3.2 m/s), 함선은 정해진 원 궤도만 돌았다 → 서서 쏘는 것처럼 보였다
//  · 0.5초마다 한 번만 판단한다 (매 프레임 경로 계산 없음 — 프레임마다 하는 일은 정해진 자리로 한 걸음 옮기는 것뿐)
//  · 지원 요청: 누가 표적을 보거나 맞으면(체력이 줄면) 둘레 CALL m 안의 같은 편 유닛·함선이 그 표적을 함께 쫓는다 (9초 동안 아무도 못 보면 순찰로 돌아간다)
//    — 교전 전 잠잠한 적(a.calm, strike.js)은 hostile 이 거짓이라 끼지 않는다. 사격은 여전히 제 눈에 보일 때만 (fairfire.js)
//  · 포위: 같은 표적을 쫓는 전열(전차·대공 로봇·방패 로봇)은 표적 둘레의 호 위에 자리를 나눠 받는다 — 무리가 클수록·난이도가 높을수록 호가 넓다
//    자리는 지금 방위 순서대로 주므로 서로 엇갈리지 않는다. 제자리에 닿아도 호를 따라 좌우로 계속 옮긴다(옆걸음)
//  · 엄호: 전열을 두 조로 나눠 4.5초씩 번갈아 — 한 조가 다가가는 동안 다른 조는 거리를 지키며 조금 빨리 쏜다 (다가가는 조는 조금 느리게 → 합친 화력은 비슷)
//  · 대형: 방패 로봇은 가장 가까이(앞), 포격 로봇은 가장 가까운 방패 로봇 뒤 28m, 미사일 전차·저격 로봇은 멀리서 — 표적이 다가오면 물러난다
//    경전차는 표적 둘레를 계속 돈다. 중전차는 멈추면 앞 장갑을 표적 쪽으로. 저격 로봇은 쏘고 나면 자리를 옮긴다
//  · 엄폐: 뒤쪽 유닛이 맞거나 체력이 낮으면 표적에게서 가려지는 가까운 자리(둘레 6곳만 살핀다)로 3.5초 숨었다가 다시 나온다
//  · 함선: 표적 둘레를 돌며 옆구리(현측)를 보인다. 여러 척이면 도는 방향을 엇갈려 양쪽에서 감싼다. 구축함은 뱃머리로 돌진(어뢰) ↔ 이탈을 번갈아,
//    기함은 주포 빔을 쏘기 전에 뱃머리를 표적 쪽으로 꺾어 들고(예고가 된다), 항모는 거리를 벌린다. 궤도 중심(home)에서 멀리 벗어나지 않는다
//  · 탄속·예고 시간·피해는 건드리지 않는다. 난이도(쉬움·보통·어려움 + 돌파 작전 하드·헬)는 호의 폭·움직이는 빠르기·엄호 사격 배율만 바꾼다
//  · 보스(isStageBoss·isMidBoss — bossbrain.js 가 직접 옮긴다)·행진 유닛·플레이어 편 함선·중립 거점 함선(AOS)은 예전 그대로
import * as THREE from "../vendor/three.module.min.js";
import { clamp } from "./config.js";
import { easeTurn } from "./motion.js";

const V3 = THREE.Vector3, _p = new V3(), _q = new V3(), PI = Math.PI;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const turn = (cur, want, max) => cur + clamp(wrap(want - cur), -max, max);
const TICK = 0.5, HOLD = 9, CALL = 170, PHASE = 4.5;

// R 표적과의 거리(m) · spd 교전 중 속도 배율(순찰 속도 기준) · jink 옆걸음 폭(m) · flank 전열(호 위 자리) · back 후열(멀리서, 다가오면 물러남)
export const GROUND = {
  tank: { R: 60, spd: 1.45, jink: 8, flank: 1 },
  lighttank: { R: 44, spd: 1.4, jink: 0, circle: 0.55 },
  heavytank: { R: 48, spd: 1.4, jink: 4, flank: 1, face: 1 },
  missiletank: { R: 105, spd: 1.4, jink: 7, back: 1 },
  aa: { R: 66, spd: 1.9, jink: 8, flank: 1 },
  sniperbot: { R: 125, spd: 1.75, jink: 6, back: 1, scoot: 1 },
  shieldbot: { R: 34, spd: 2.2, jink: 5, flank: 1, van: 1 },
  mortarbot: { R: 100, spd: 1.6, jink: 6, back: 1, tail: 1 },
};
// D 표적 둘레를 도는 거리 · v 교전 속도(m/s) · turn 선회(rad/s) · run 돌진↔이탈 · bow 주포 전에 뱃머리를 돌린다 · shy 거리를 벌린다
export const SHIP = {
  frigate: { D: 78, v: 9.5, turn: 0.38 },
  destroyer: { D: 85, v: 13, turn: 0.6, run: 1 },
  cruiser: { D: 98, v: 7.5, turn: 0.24 },
  carrier: { D: 135, v: 6, turn: 0.16, shy: 1 },
  flagship: { D: 112, v: 6, turn: 0.17, bow: 1 },
};

export class Tactics {
  constructor(U) { this.U = U; this.acc = Math.random() * TICK; this.n = 0; this.known = new Map(); this.groups = new Map(); this.stat = { ticks: 0, calls: 0, covers: 0 }; }

  // 공격성 0.6(쉬움)~1.2(헬): 호의 폭 · 속도 · 엄호 사격 배율
  agg() { const c = this.U.c, m = c.s.mode; return clamp((c.diff && c.diff.bot) || 0.8, 0.6, 1) + (m && m.tier && m.tier.elite ? m.tier.elite * 0.5 : 0); }
  boss(u) { const r = u.root; return !!(r.isStageBoss || r.isMidBoss || r.stBoss || r.bossBar || u.march); }
  _st(u) { return u.tac || (u.tac = { on: false, focus: null, fT: 0, hp: u.root.hp, sgn: this.n++ % 2 ? 1 : -1, ph: Math.random() * 6.283, fireK: 1, spdK: 1, covCD: 0, cg: 0, dn: 0, wT: 0, scT: 0 }); }

  update(dt) {
    if ((this.acc += dt) < TICK) return;
    this.acc = 0;
    if (this.U.s.mode && this.U.s.mode.cut) return;
    this.plan();
  }

  plan() {
    const U = this.U, c = U.c, now = c.s.time, agg = this.agg(), L = [];
    this.stat.ticks++;
    for (const u of U.list) {
      const k = GROUND[u.type] ? 1 : SHIP[u.type] ? 2 : 0;
      if (!k) continue;
      const T = this._st(u);
      if (u.dead || !u.root.alive || !u.root.targetable || this.boss(u)) { T.on = false; T.sees = false; T.hit = false; continue; }
      T.k = k; T.hit = u.root.hp < T.hp - 0.5; T.hp = u.root.hp;
      const t = u.target;
      if (t && t.alive && !t.static) { T.focus = t; T.fT = now + HOLD; T.sees = true; this._know(t, now); } else T.sees = false;
      L.push(u);
    }
    // 맞았는데 아무도 안 보인다 → 가장 가까운 적을 쫓는다
    for (const u of L) {
      const T = u.tac;
      if (!T.hit || T.sees || (T.focus && T.focus.alive && now < T.fT)) continue;
      let best = null, bd = 320;
      for (const o of c.actors) { if (!o.alive || o.static || !o.targetable || o.cloaked || !c.hostile(u.root, o)) continue; const d = o.pos.distanceTo(u.root.pos); if (d < bd) { bd = d; best = o; } }
      if (best) { T.focus = best; T.fT = now + HOLD; this._know(best, now); }
    }
    // 지원 요청: 제 눈에 표적이 없는 유닛은 둘레의 같은 편이 보고 있는(또는 방금 맞은) 표적을 넘겨받는다
    const callR = CALL * (0.8 + agg * 0.4);
    for (const u of L) {
      const T = u.tac;
      if (T.sees) continue;
      let best = null, bd = callR * (T.focus ? 1.25 : 1);
      for (const o of L) {
        const O = o.tac;
        if (o === u || o.root.team !== u.root.team || !(O.sees || (O.hit && O.focus)) || !O.focus || !O.focus.alive) continue;
        let d = Math.hypot(o.group.position.x - u.group.position.x, o.group.position.z - u.group.position.z);
        if (O.focus === T.focus) d *= 0.5;   // 쫓던 표적을 쉽게 바꾸지 않는다
        if (d < bd) { bd = d; best = O.focus; }
      }
      if (best) { if (T.focus !== best) this.stat.calls++; T.focus = best; T.fT = Math.max(T.fT, now + 6); }
    }
    // 무리 짓기 (표적별)
    const G = this.groups; G.clear();
    for (const u of L) {
      const T = u.tac, f = T.focus;
      const ext = T.k === 1 && !T.sees && u.goal && u.goalT > 13.9;   // 다른 쪽(구역으로 걸어 들어오는 길 — strike.js _inGTick)이 목표를 주고 있다
      T.on = !!(f && f.alive && now < T.fT && !ext && c.hostile(u.root, f) && this.known.has(f));
      if (!T.on) { if (!(f && f.alive && now < T.fT)) T.focus = null; T.det = null; T.cov = null; T.goal = null; T.wy = undefined; T.fireK = 1; continue; }
      let g = G.get(f); if (!g) G.set(f, (g = { gr: [], sh: [] }));
      (T.k === 1 ? g.gr : g.sh).push(u);
    }
    for (const [f, g] of G) { const K = this.known.get(f); if (g.gr.length) this._ground(g.gr, K, now, agg); if (g.sh.length) this._ships(g.sh, K, now, agg); }
    if (this.known.size > 12) for (const [f, K] of this.known) if (!f.alive || now - K.t > 30) this.known.delete(f);
  }
  _know(f, now) { let K = this.known.get(f); if (!K) this.known.set(f, (K = { x: 0, z: 0, y: 0, t: 0 })); K.x = f.pos.x; K.z = f.pos.z; K.y = f.pos.y; K.t = now; }

  // ── 지상: 호 위 자리 · 엄호 조 · 대형 ──
  _ground(L, F, now, agg) {
    const U = this.U, w = U.w, indoor = !!w.def.indoor, kR = (indoor ? 0.55 : 1) * (agg < 0.7 ? 1.15 : 1);
    let sx = 0, sz = 0;
    for (const u of L) { const T = u.tac, g = u.group.position; T.d = Math.hypot(g.x - F.x, g.z - F.z); T.b = Math.atan2(g.z - F.z, g.x - F.x); sx += Math.cos(T.b); sz += Math.sin(T.b); }
    const b0 = Math.atan2(sz, sx), fl = L.filter((u) => GROUND[u.type].flank), n = fl.length;
    const arc = Math.min((2.45 + (agg - 0.6) * 4.6), 0.9 * (0.7 + 0.5 * agg) * (n - 1));   // 쉬움 140° · 보통 193° · 어려움 245° · 헬 300° 까지
    fl.sort((a, b) => wrap(a.tac.b - b0) - wrap(b.tac.b - b0));
    fl.forEach((u, j) => { u.tac.sb = b0 + (n > 1 ? (j / (n - 1) - 0.5) * arc : 0); u.tac.team = j % 2; });
    const phase = Math.floor(now / PHASE) % 2, coverK = 0.95 + 0.25 * (agg - 0.6) / 0.6;   // 엄호 조 사격 배율: 쉬움 0.95 · 보통 1.03 · 어려움 1.12 · 헬 1.2 (다가가는 조는 0.8)
    let covered = false;
    for (const u of L) {
      const T = u.tac, P = GROUND[u.type], g = u.group.position, low = u.root.hp < u.root.maxHp * 0.35;
      T.fx = F.x; T.fz = F.z;
      let R = P.R * kR * (low ? 1.4 : 1), b = T.b, spd = P.spd * (0.85 + 0.25 * agg);
      T.fireK = 1;
      if (P.flank) {
        b = T.sb;
        if (n > 1) {
          if (T.team === phase) { R *= 0.85; spd *= 1.15; T.fireK = 0.8; }                       // 다가가는 조
          else { R = clamp(T.d, R, Math.max(R, u.range - 12)); T.fireK = coverK; }                // 엄호 조: 사거리 안이면 거리를 지키며 쏜다
        }
      } else if (P.circle) { b = T.b + T.sgn * P.circle; T.fireK = 0.85; }                                            // 경전차: 표적 둘레를 돈다
      else if (P.tail) {                                                                          // 포격 로봇: 가장 가까운 방패 로봇 뒤
        let van = null, vd = 1e9;
        for (const o of L) if (GROUND[o.type].van) { const d = Math.hypot(o.group.position.x - g.x, o.group.position.z - g.z); if (d < vd) { vd = d; van = o; } }
        if (van) { b = van.tac.b; R = Math.max(55 * kR, van.tac.d + 28); }
      }
      if (P.scoot) { const cg = u.cool.gun || 0; if (cg > T.cg + 2) T.scT = now + 3.5; T.cg = cg; if (now < T.scT) b += T.sgn * 0.28; }   // 저격: 쏘고 나면 옆으로
      if (P.jink) b += (P.jink / Math.max(20, R)) * Math.sin(now * 0.785 + T.ph);
      // 엄폐: 후열이 맞았거나 체력이 낮다 (한 번에 한 기만 살핀다)
      if (T.hit && !covered && now > T.covCD && (P.back || low)) { covered = true; T.covCD = now + 10; const cv = this._cover(u, F); if (cv) { T.cov = { x: cv.x, z: cv.z, t: now + 3.5 }; this.stat.covers++; } else T.scT = now + 3; }
      if (T.cov && now > T.cov.t) T.cov = null;
      T.spdK = spd * (T.cov ? 1.15 : 1);
      if (T.cov) { T.goal = T.goal || { x: 0, z: 0 }; T.goal.x = T.cov.x; T.goal.z = T.cov.z; continue; }
      // 자리: 맵 안 · 본진에서 너무 멀지 않게 · 서 있을 수 있는 곳 (안 되면 거리·방위를 조금 바꿔 본다)
      const leash = u.leash || (u.root.isNeutral ? 45 : indoor ? 70 : 150), lim = w.size - 18;   // 중립 거점 감시자(AOS)는 제 거점 둘레에서만
      let ok = false, x = 0, z = 0;
      for (let i = 0; i < 5 && !ok; i++) {
        const r = R + (i === 1 ? 14 : i === 2 ? -14 : 0), bb = b + (i === 3 ? 0.4 : i === 4 ? -0.4 : 0);
        x = clamp(F.x + Math.cos(bb) * r, -lim, lim); z = clamp(F.z + Math.sin(bb) * r, -lim, lim);
        const hd = Math.hypot(x - u.home.x, z - u.home.z); if (hd > leash) { x = u.home.x + (x - u.home.x) * leash / hd; z = u.home.z + (z - u.home.z) * leash / hd; }
        ok = this._stand(u, x, z);
      }
      if (!ok) { x = g.x; z = g.z; }
      T.goal = T.goal || { x: 0, z: 0 }; T.goal.x = x; T.goal.z = z;
    }
  }
  _stand(u, x, z) {
    const w = this.U.w;
    if (w.def.land && !w.def.land(x, z)) return false;
    _p.set(x, w.h(x, z) + 3.2, z);
    w.col.skip = u; const b = w.col.blocked(_p, 1.4); w.col.skip = null;
    return !b;
  }
  // 표적에게서 가려지는 가까운 자리 (둘레 6곳 · 18~30m)
  _cover(u, F) {
    const w = this.U.w, g = u.group.position, a0 = Math.random() * 6.283;
    for (let i = 0; i < 6; i++) {
      const a = a0 + i * 1.047, r = 18 + (i % 3) * 6, x = g.x + Math.cos(a) * r, z = g.z + Math.sin(a) * r;
      if (Math.abs(x) > w.size - 18 || Math.abs(z) > w.size - 18 || !this._stand(u, x, z)) continue;
      const y = w.h(x, z); if (Math.abs(y - g.y) > 5) continue;
      _p.set(x, y + 3.5, z); _q.set(F.x, F.y, F.z).sub(_p); const L = _q.length(); _q.multiplyScalar(Math.min(1, 60 / Math.max(1, L))).add(_p);   // 가까운 60m 만 본다 (가림막은 곁에 있어야 쓸모 있다)
      if (!w.col.visible(_p, _q, 3, u)) return { x, z };
    }
    return null;
  }

  // 한 걸음 (지형 턱·건물·다른 유닛에 막히면 false). 제 몸체 상자는 무시한다
  step(u, fx, fz, ds, probe) {
    const w = this.U.w, g = u.group, nx = g.position.x + fx * ds, nz = g.position.z + fz * ds;
    if (Math.abs(nx) > w.size - 12 || Math.abs(nz) > w.size - 12 || (w.def.land && !w.def.land(nx, nz))) return false;
    const gy = w.h(nx, nz);
    if (Math.abs(gy - g.position.y) > probe * 0.25 + 0.4) return false;
    _p.set(nx + fx * probe, gy + probe * 0.9 + 1, nz + fz * probe);
    w.col.skip = u; let b = w.col.hitBy(_p, probe * 0.45);
    if (b && b !== true && u.nav) {   /* 길로 다니는 전차: 부서진 전차는 옆으로 밀어내고, 서로 엉키면 잠깐 겹쳐 빠져나간다 */
      const off = [], now = this.U.c.s.time; for (let i = 0; i < 4 && b && b !== true && b.owner && b.owner.unit; i++) {
        const o = b.owner, q = o.unit; if (!o.alive) { b.off = true; const x = q.group.position.x - g.position.x, z = q.group.position.z - g.position.z, s = x * fz - z * fx > 0 ? 1 : -1; if (!q._sv) q._sv = { x: fz * s, z: -fx * s, d: 4.2 }; }
        else if (q.nav && ((u.stuck || 0) > 0.8 || u._gh > now)) { if (!(u._gh > now)) u._gh = now + 2.5; b.off = true; off.push(b); } else break; b = w.col.hitBy(_p, probe * 0.45);
      } for (const c of off) c.off = false;
    } w.col.skip = null;
    if (b) return false;
    g.position.set(nx, gy, nz);
    return true;
  }
  // 막혔다: 옆으로 돌아가는 임시 목표 (좌우를 번갈아, 거듭 막히면 더 멀리)
  _detour(u, fx, fz) {
    const T = u.tac, g = u.group.position, sd = Math.floor(T.dn++ / 2) % 2 ? -T.sgn : T.sgn, r = 10 + 4 * Math.min(T.dn, 4);   // 같은 쪽으로 두 번, 그래도 막히면 반대쪽
    if (T.dn > 5) { T.dn = 0; T.wT = this.U.c.s.time + 4; u.goal = null; return; }   // 거듭 막힌다 → 4초 동안 예전 순찰 걸음(아무 쪽)으로 빠져나온다
    T.det = { x: g.x + (-fz * sd - fx * 0.3) * r, z: g.z + (fx * sd - fz * 0.3) * r, t: this.U.c.s.time + 2.2 };
    u.stuck = 0;
  }
  _aim(u) { const T = u.tac; if (T.det && (this.U.c.s.time > T.det.t || Math.hypot(T.det.x - u.group.position.x, T.det.z - u.group.position.z) < 2.5)) T.det = null; return T.det || T.goal; }

  // 전차: 차체를 목표 쪽으로 돌려 전진, 목표가 바로 뒤면 후진. 닿으면 표적 쪽으로 차체를 돌린다
  drive(u, dt, speed, turnRate, reach, probe) {
    const T = u.tac, U = this.U; if (u.hold !== undefined) return this._hold(u, dt, probe); if (u.nav) return this._road(u, dt, speed, turnRate, probe);
    if (!T || !T.on || !T.goal || U.c.s.time < T.wT) return U.walk(u, dt, speed, turnRate, reach, probe);
    if (u.goalT > 0) u.goalT -= dt;
    const g = u.group, q = this._aim(u), dx = q.x - g.position.x, dz = q.z - g.position.z, d = Math.hypot(dx, dz);
    if (d < 1) { if (GROUND[u.type].face || !T.det) u.yaw = easeTurn(u, "yr", u.yaw, Math.atan2(-(T.fx - g.position.x), -(T.fz - g.position.z)), turnRate, dt, 4); g.rotation.y = u.yaw; return this._roll(u, 0, dt, probe); }
    let want = Math.atan2(-dx, -dz), sg = 1;
    if (Math.abs(wrap(want - u.yaw)) > 2.2 && d < 28) { sg = -1; want = wrap(want + PI); }
    u.yaw = easeTurn(u, "yr", u.yaw, want, turnRate * 1.5, dt, 4); g.rotation.y = u.yaw;
    const df = Math.abs(wrap(want - u.yaw));
    if (df > 1.3) return this._roll(u, 0, dt, probe);
    const v = Math.min(speed * T.spdK * (sg < 0 ? 0.6 : 1) * Math.max(0.3, Math.cos(df)), Math.max(1.5, d * 1.5));   // 자리 가까이서는 천천히 (뚝 서지 않게)
    const fx = -Math.sin(u.yaw) * sg, fz = -Math.cos(u.yaw) * sg;
    if (this._roll(u, v * sg, dt, probe) < 0) { u.stuck = (u.stuck || 0) + dt; if (u.stuck > 0.7) this._detour(u, fx, fz); return 0; }
    u.stuck = Math.max(0, (u.stuck || 0) - dt * 0.5); if ((T.okT = (T.okT || 0) + dt) > 3) { T.okT = 0; T.dn = 0; }
    return v;
  }
  // 대형을 지키고 선다 (u.hold = 바라볼 방향각). 표적이 있으면 차체를 조금만 돌린다
  _hold(u, dt, probe) { const b = u.hold; let w = Math.atan2(-Math.cos(b), -Math.sin(b)); const T = u.tac; if (T && T.on && T.fx !== undefined) w += clamp(wrap(Math.atan2(-(T.fx - u.group.position.x), -(T.fz - u.group.position.z)) - w), -0.5, 0.5); u.yaw = easeTurn(u, "yr", u.yaw, w, 0.5, dt, 4); u.group.rotation.y = u.yaw; return this._roll(u, 0, dt, probe); }
  // 길로 다니는 전차 (u.nav = modes/planetops.js RoadNav): 가라는 곳(u.march) → 싸울 자리 → 제 자리 둘레 순찰. 앞차와 거리를 두고, 막히면 다른 길로 돈다
  _road(u, dt, speed, turnRate, probe) {
    const T = u.tac, g = u.group.position, U = this.U, now = U.c.s.time; let W = u.march; if (W && Math.hypot(W.x - g.x, W.z - g.z) < 12) W = u.march = null;
    if (!W) { if (T && T.on && T.goal) W = T.goal; else if (u.slot) W = u.slot; else { if (!u.pat || now > u.pat.t) { const a = Math.random() * 6.283, r = 12 + Math.random() * 46; u.pat = { x: u.home.x + Math.cos(a) * r, z: u.home.z + Math.sin(a) * r, t: now + 9 + Math.random() * 8 }; } W = u.pat; } }
    const q = u.nav.steer(u, W, dt, now); if (!q) return this._roll(u, 0, dt, probe); const dx = q.x - g.x, dz = q.z - g.z, d = Math.hypot(dx, dz);
    if (q.end && d < 4.5) { if (T && T.on && T.fx !== undefined) u.yaw = easeTurn(u, "yr", u.yaw, Math.atan2(-(T.fx - g.x), -(T.fz - g.z)), turnRate * 0.6, dt, 4); u.group.rotation.y = u.yaw; return this._roll(u, 0, dt, probe); }
    const want = Math.atan2(-dx, -dz); u.yaw = easeTurn(u, "yr", u.yaw, want, turnRate * 1.6, dt, 4); u.group.rotation.y = u.yaw; const df = Math.abs(wrap(want - u.yaw)); if (df > 1.1) return this._roll(u, 0, dt, probe);
    const fx = -Math.sin(u.yaw), fz = -Math.cos(u.yaw); let v = speed * (u.march ? 1.25 : (T && T.on && T.spdK) || 0.8) * Math.max(0.35, Math.cos(df)); for (const o of U.list) { if (o === u || !o.nav || o.dead) continue; const ox = o.group.position.x - g.x, oz = o.group.position.z - g.z, f = ox * fx + oz * fz; if (f > 0 && f < 15 && Math.abs(ox * fz - oz * fx) < 4.5) v = Math.min(v, Math.max(0, (f - 9.5) * 1.2)); }
    if (this._roll(u, v, dt, probe) < 0 || v < 0.3) { u.stuck = (u.stuck || 0) + dt; if (u.stuck > 1.4) { u.stuck = 0; u.nv.av = u.nav.at(g.x + fx * 9, g.z + fz * 9); u.nv.re = 1; u.nv.t = 0; u.vs = -2.5; this.step(u, -fx, -fz, 0.6, probe); } return 0; } u.stuck = Math.max(0, (u.stuck || 0) - dt); return v;
  }
  // 전차 굴러가기: 바라는 속도(v, 뒤로는 음수)까지 서서히. 막히면 -1
  _roll(u, v, dt, probe) {
    const s = u.vs = (u.vs || 0) + clamp(v - (u.vs || 0), -6 * dt, 6 * dt), sg = s < 0 ? -1 : 1;
    if (Math.abs(s) < 0.03) return 0;
    if (!this.step(u, -Math.sin(u.yaw) * sg, -Math.cos(u.yaw) * sg, Math.abs(s) * dt, probe)) { u.vs = 0; return -1; }
    return Math.abs(s);
  }
  // 보행 로봇의 한 걸음: 바라는 속도 벡터까지 서서히. 막히면 -1
  _tread(u, vx, vz, dt, probe) {
    let ax = vx - (u.mx || 0), az = vz - (u.mz || 0); const al = Math.hypot(ax, az), am = 9 * dt; if (al > am) { ax *= am / al; az *= am / al; }
    u.mx = (u.mx || 0) + ax; u.mz = (u.mz || 0) + az;
    const s = Math.hypot(u.mx, u.mz); u.vs = s;
    if (s < 0.05) return 0;
    if (!this.step(u, u.mx / s, u.mz / s, s * dt, probe)) { u.mx = u.mz = u.vs = 0; return -1; }
    return s;
  }
  // 보행 로봇: 어느 쪽으로든 걷는다(옆걸음·뒷걸음은 조금 느리게). 몸은 걷는 쪽으로 천천히 돈다
  stride(u, dt, speed, turnRate, reach, probe) {
    const T = u.tac, U = this.U; if (u.hold !== undefined) return this._hold(u, dt, probe);
    if (!T || !T.on || !T.goal || U.c.s.time < T.wT) return U.walk(u, dt, speed, turnRate, reach, probe);
    if (u.goalT > 0) u.goalT -= dt;
    const g = u.group, q = this._aim(u), dx = q.x - g.position.x, dz = q.z - g.position.z, d = Math.hypot(dx, dz);
    if (d < 0.8) { u.yaw = easeTurn(u, "yr", u.yaw, Math.atan2(-(T.fx - g.position.x), -(T.fz - g.position.z)), turnRate, dt, 4); g.rotation.y = u.yaw; return this._tread(u, 0, 0, dt, probe); }
    const want = Math.atan2(-dx, -dz);
    u.yaw = easeTurn(u, "yr", u.yaw, want, turnRate * 1.6, dt, 4); g.rotation.y = u.yaw;
    const df = Math.abs(wrap(want - u.yaw)), v = Math.min(speed * T.spdK * (df < 0.7 ? 1 : df < 1.8 ? 0.72 : 0.55), Math.max(1.2, d * 1.5));
    const fx = dx / d, fz = dz / d;
    if (this._tread(u, fx * v, fz * v, dt, probe) < 0) { u.stuck = (u.stuck || 0) + dt; if (u.stuck > 0.6) this._detour(u, fx, fz); return 0; }
    u.stuck = Math.max(0, (u.stuck || 0) - dt * 0.5); if ((T.okT = (T.okT || 0) + dt) > 3) { T.okT = 0; T.dn = 0; }
    return v;
  }

  // ── 함선: 표적 둘레를 돌며 현측을 보인다 → 바라는 뱃머리 방위(T.wy)·속도(T.wv) ──
  _ships(L, F, now, agg) {
    const U = this.U, w = U.w, kD = (w.def.indoor ? 0.6 : 1) * (agg < 0.7 ? 1.15 : 1), lim = w.size - 45;
    L.forEach((u, i) => {
      const T = u.tac, P = SHIP[u.type], g = u.group.position;
      if (T.side === undefined) T.side = i % 2 ? 1 : -1;                                           // 도는 방향을 엇갈려 양쪽에서 감싼다
      const rx = g.x - F.x, rz = g.z - F.z, d = Math.max(1, Math.hypot(rx, rz)), ox = rx / d, oz = rz / d, tx = -oz * T.side, tz = ox * T.side, D = P.D * kD;
      let dx, dz, v = P.v * (0.85 + 0.25 * agg);
      const err = clamp((d - D) / D, -1, 1);
      dx = tx * (1 - 0.6 * Math.abs(err)) - ox * err; dz = tz * (1 - 0.6 * Math.abs(err)) - oz * err;
      if (err > 0.5) v *= 1.35;                                                                    // 멀면 서둘러 다가온다
      if (P.run) {                                                                                 // 구축함: 뱃머리 돌진(어뢰) ↔ 이탈
        if (!T.mode) { T.mode = "run"; T.mT = now + 8; }
        if (T.mode === "run" && (d < 55 || now > T.mT)) { T.mode = "break"; T.mT = now + 7; }
        else if (T.mode === "break" && now > T.mT) { T.mode = "run"; T.mT = now + 8; }
        if (T.mode === "run") { dx = -ox + tx * 0.15; dz = -oz + tz * 0.15; v *= 1.4; }
      } else if (P.bow && ((u.cool.beam || 0) < 2.2 || u.beamT > 0)) { dx = tx * 0.55 - ox * 0.85; dz = tz * 0.55 - oz * 0.85; v *= 0.6; }   // 기함: 주포를 쏘기 전에 뱃머리를 표적 쪽으로 꺾어 든다 (느려진다)
      else if (P.shy && d < 85 * kD) { dx = ox + tx * 0.3; dz = oz + tz * 0.3; v *= 1.4; }          // 항모: 물러난다
      // 다른 함선과 겹치지 않게 · 궤도 중심에서 멀리 가지 않게 · 맵 안
      for (const o of U.list) { if (o === u || !SHIP[o.type] || o.dead) continue; const ex = g.x - o.group.position.x, ez = g.z - o.group.position.z, e = Math.hypot(ex, ez); if (e < 60 && e > 0.1) { const k = (1 - e / 60) * 1.6; dx += (ex / e) * k; dz += (ez / e) * k; } }
      const hx = u.home.x - g.x, hz = u.home.z - g.z, hd = Math.hypot(hx, hz), leash = (u.R || 70) + 70;
      if (hd > leash) { const k = Math.min(2.5, (hd - leash) / 30); dx += (hx / hd) * k; dz += (hz / hd) * k; }
      if (Math.abs(g.x) > lim) dx -= Math.sign(g.x) * 2; if (Math.abs(g.z) > lim) dz -= Math.sign(g.z) * 2;
      T.wy = Math.atan2(-dx, -dz); T.wv = v;
    });
  }
  // 이 함선이 스스로 기동하나 (보스·플레이어 편은 예전 궤도 그대로)
  shipFree(u) { const me = this.U.c.player; return !!(SHIP[u.type] && me && u.root.team !== me.team && !u.root.isNeutral && !this.boss(u)); }
}
