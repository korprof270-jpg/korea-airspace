// 공정한 사선 (모든 전투 모드): 적은 실제로 보이는 표적만 쏘고, 벽·천장 속에 끼었거나 갇혀 맞힐 수 없는 적은 가장 가까운 열린 자리로 옮긴다
//  · lineOpen: 쏘는 쪽 몸체·표적 자신의 충돌체를 빼고 사선이 열려 있는지 (지형·천장 판·건물 모두 가린다)
//  · seen: 액터별로 0.25초 동안 결과를 기억한다 (매 프레임 광선을 쏘지 않게)
//  · FairFire: 0.5초마다 적 몇 기씩 돌아가며 (1) 몸이 충돌체에 박혔는지 (2) 오래 아무도 못 보고·움직이지 않고·사방이 막혔는지 살핀다
//    → 고리 모양으로 넓혀 가며 가장 가까운 열린 자리로 옮긴다 (지상 유닛은 평평한 바닥 자리). 자리가 없으면 그 모드의 출격 자리로 다시 나온다
//    dev 서버(localhost)에서는 콘솔에 한 줄 남기고, combat.fair.log 에 기록한다 (검사 도구용)
import * as THREE from "../vendor/three.module.min.js";

const V3 = THREE.Vector3, _p = new V3(), _q = new V3();
export const LOS_T = 0.25;   // 사선 판정을 다시 하는 간격(초)
const DEV = typeof location !== "undefined" && /^(localhost|127\.0\.0\.1)$/.test(location.hostname);

// from 에서 표적 t 까지 사선이 열려 있나. selfU: 쏘는 쪽 유닛(자기 몸체에는 가리지 않는다) · self: 쏘는 쪽 액터(코어·포탑처럼 제 충돌체를 가진 것)
export function lineOpen(c, from, t, selfU = null, self = null) {
  const col = c.w.col, L = (t.colliders || [t.collider, t.collider2]).concat(self ? self.colliders || [self.collider, self.collider2] : []), prev = [];
  for (const q of L) if (q) { prev.push(q.off); q.off = true; }
  try { return col.visible(from, t.pos, 1.2, selfU || null, t.unit || null); } finally { let i = 0; for (const q of L) if (q) q.off = prev[i++]; }
}
// 캐시한 사선 판정: 쏘는 쪽 액터 a 의 기억 칸(a.__los)에 표적·시각·결과를 둔다
export function seen(c, a, t, from, selfU = null, now = c.s.time) {
  const m = a.__los || (a.__los = { t: -1, tgt: null, v: false });
  if (m.tgt === t && now - m.t < LOS_T && now >= m.t) return m.v;
  m.tgt = t; m.t = now; m.v = lineOpen(c, from || a.pos, t, selfU, a);
  return m.v;
}

const EMB_T = 0.9, BLIND_T = 8, CHECK = 0.5;
export class FairFire {
  constructor(c) { this.c = c; this.i = 0; this.acc = 0; this.log = []; this.moved = 0; }
  // 이 액터를 살필까: 플레이어에게 적대적인, 움직이는 적 (드론·비행 보스·지상/함선 유닛 본체)
  _watch(a) {
    const c = this.c, me = c.player;
    if (!a.alive || a.isPlayer || a.remote || a.kind === "player") return false;
    if (me ? !c.hostile(me, a) : a.team === 0) return false;
    if (a.kind === "bot" || a.kind === "bossfly") return true;
    return !!(a.unit && a.unit.root === a && a.unit.group && !a.unit.dead);
  }
  update(dt) {
    const c = this.c, L = c.actors, n = L.length;
    if (!n || c.s.mode && c.s.mode.cut) return;
    // 한 프레임에 몇 기씩: 모든 적을 대략 0.5초에 한 번
    this.acc += dt * n / CHECK;
    let k = Math.min(8, Math.floor(this.acc)); this.acc -= k;
    const now = c.s.time;
    while (k-- > 0) {
      if (this.i >= L.length) this.i = 0;
      const a = L[this.i++];
      if (!a || !this._watch(a)) continue;
      const f = a.__fair || (a.__fair = { at: now, emb: 0, blind: 0, ref: a.pos.clone(), still: 0 });
      const step = Math.min(2, now - f.at); f.at = now;
      if (step <= 0) continue;
      this._check(a, f, step, now);
    }
  }
  _check(a, f, dt, now) {
    const c = this.c, w = c.w, col = w.col, u = a.unit;
    // (1) 몸 가운데가 충돌체·땅속에 박혔나
    const r = Math.min(1.5, (a.bodyR || a.radius || 1) * 0.4);
    col.skip = u || null;
    const emb = !!col.solidAt(a.pos, r) || w.h(a.pos.x, a.pos.z, a.pos.y) > a.pos.y + 1;   // y: 층이 둘인 맵(city_r2)은 지금 층의 바닥
    col.skip = null;
    f.emb = emb ? f.emb + dt : 0;
    if (f.emb > EMB_T) { f.emb = 0; f.blind = 0; return this.relocate(a, "박힘"); }
    // (2) 아무 표적도 못 본 채 제자리 → 사방이 막혔으면(갇힘) 옮긴다
    let any = false;
    for (const o of c.actors) {
      if (!o.alive || o.static || o.targetable === false || !c.hostile(a, o)) continue;
      if (o.pos.distanceToSquared(a.pos) > 300 * 300) continue;
      if (seen(c, a, o, a.pos, u || null, now)) { any = true; break; }
    }
    if (a.pos.distanceToSquared(f.ref) > 9) { f.ref.copy(a.pos); f.blind = 0; }
    f.blind = any ? 0 : f.blind + dt;
    if (f.blind > BLIND_T) {
      f.blind = BLIND_T * 0.5;   // 갇히지 않았으면 몇 초 뒤 다시
      if (this.enclosed(a)) { f.blind = 0; this.relocate(a, "갇힘"); }
    }
  }
  // 사방(수평 8 + 위)이 몸 반경 + 6m 안에서 막혔나 → 플레이어가 맞힐 길이 없다
  enclosed(a) { return this.enclosedAt(a.pos, (a.bodyR || a.radius || 1) + 6, a.unit || null); }
  enclosedAt(p0, R, skipU = null) {
    const col = this.c.w.col;
    let open = 0;
    col.skip = skipU;
    try {
      for (let i = 0; i < 9; i++) {
        if (i < 8) { const an = (i / 8) * Math.PI * 2; _q.set(Math.cos(an), 0, Math.sin(an)); } else _q.set(0, 1, 0);
        _p.copy(p0).addScaledVector(_q, R);
        if (!col.blocked(_p, 0.6) && col.visible(p0, _p, 1.2, skipU)) open++;
        if (open >= 2) return false;
      }
    } finally { col.skip = null; }
    return true;
  }
  // 가장 가까운 열린 자리 (고리 모양으로 넓혀 가며). ground: 평평한 바닥 자리, 아니면 공중 자리
  spot(a, from) {
    const c = this.c, w = c.w, col = w.col, u = a.unit, lim = (w.size || 1e9) - 10;
    const ground = !!(u && u.group && !u.R), ship = !!(u && u.R);   // 함선(u.R: 궤도 반경)은 높이를 그대로
    const need = Math.max(2, Math.min(8, (a.bodyR || a.radius || 2) * (ground ? 0.8 : 1)));
    const land = w.def && w.def.land ? (x, z) => w.def.land(x, z) : () => true;
    col.skip = u || null;
    try {
      for (const R of [0, 4, 8, 13, 19, 26, 34, 44, 56, 70, 90]) {
        const nA = R ? Math.max(8, Math.round(R / 3)) : 1;
        for (let i = 0; i < nA; i++) {
          const an = (i / nA) * Math.PI * 2 + R * 0.37, x = from.x + Math.cos(an) * R, z = from.z + Math.sin(an) * R;
          if (Math.abs(x) > lim || Math.abs(z) > lim || !land(x, z)) continue;
          const gy = w.h(x, z);
          if (ground) {
            let flat = true;
            for (let k = 0; k < 6 && flat; k++) if (Math.abs(w.h(x + Math.cos(k * 1.047) * need, z + Math.sin(k * 1.047) * need) - gy) > 2.2) flat = false;
            if (!flat) continue;
            if (col.solidAt(_p.set(x, gy + need * 0.8 + 1, z), need * 0.7) || col.solidAt(_p.set(x, gy + Math.max(4, need * 1.8), z), 1)) continue;
            if (this.enclosedAt(_q.set(x, gy + need + 1, z).clone(), need + 6, u || null)) continue;
            return new V3(x, gy, z);
          }
          const ys = ship ? [from.y] : [from.y, gy + 10, gy + 18, gy + 6];
          for (const y of ys) {
            if (y < gy + need + 1 || y > (w.ceiling || 1e9) - need - 2) continue;
            if (!col.blocked(_p.set(x, y, z), need + 1.2)) { const q = new V3(x, y, z); if (!this.enclosedAt(q, need + 6, u || null)) return q; }
          }
        }
      }
    } finally { col.skip = null; }
    return null;
  }
  relocate(a, why) {
    const c = this.c, w = c.w, u = a.unit, from = a.pos.clone();
    let p = this.spot(a, u && u.group ? u.group.position : a.pos), how = "가까운 열린 자리";
    if (!p && c.h.spawnPoint) {   // 자리가 없으면 그 모드의 출격 자리 쪽에서 다시 나온다
      const sp = c.h.spawnPoint(a); if (sp && sp.pos) { p = this.spot(a, sp.pos) || null; how = "출격 자리"; }
    }
    if (!p) {
      if (a.temp || !u) { this._note(a, why, from, null, "제거"); c.kill(a, null); return; }
      return;
    }
    if (u && u.group) {
      const g = u.group;
      if (u.R) { u.home.x = p.x; u.home.z = p.z; g.position.x = p.x; g.position.z = p.z; }   // 함선: 궤도 중심째로
      else { g.position.copy(p); if (u.home && !u.march) u.home.set(p.x, u.home.y, p.z); }
      u.goal = null; u.stuck = 0;
      a.pos.x = p.x; a.pos.z = p.z;   // 높이는 다음 프레임 유닛 갱신이 맞춘다
    } else {
      a.pos.copy(p); if (a.vel) a.vel.set(0, 0, 0);
      if (a.model) a.model.position.copy(p);
      if (a.ai) { a.ai.goal = null; a.ai.roam = null; }
    }
    if (a.onRelocate) a.onRelocate(p);
    if (c.fx && c.fx.puff) c.fx.puff(p, 0xb0b8c8, 2.2, 0.8, 1.2);
    this.moved++;
    this._note(a, why, from, p, how);
  }
  _note(a, why, from, to, how) {
    const e = { name: a.name, why, how, from: [from.x, from.y, from.z].map(Math.round), to: to ? [to.x, to.y, to.z].map(Math.round) : null, t: +this.c.s.time.toFixed(1) };
    this.log.push(e); if (this.log.length > 60) this.log.shift();
    if (DEV) console.info(`[공정 사선] ${e.name} ${why} → ${how}`, e.from, "→", e.to);
  }
}
