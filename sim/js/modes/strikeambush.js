// 돌파 작전 · 이동 중 매복 + 적 역할 섞기
//  · 매복: 구역에서 구역으로 가는 이동 길(m.wpFrom → m.wps, 실내는 길 안내 격자 길)에 작은 매복 0~2곳을 숨겨 둔다
//    - 종류: 요격 편대(드론 2~4) · 자폭기 짝 · 팝업 포대(실외) · 저격수(능선·옥상 높이에 뜬 저격기, 실외)
//    - 길 위 거리 s 에 놓고(출발 110m 뒤 ~ 구역 170m 앞), 조종사가 실제로 길을 따라 움직이며(수평 6m/s 넘게) 다가오면(실외 230m · 실내 120m) 그때 나타난다
//      드론은 길 앞쪽, 조종사에게서 안 보이는 자리(또는 150m 밖)에서 · 순간 이동(150m/s 넘는 이동)·업그레이드 창·세계 멈춤(hold) 동안은 터지지 않는다
//    - 구역 목표에 들지 않는다(m.list 밖) · 지나쳐 멀어지면(380m) 거둔다 · 구역 확보(_cleared)·다음 이동(_go) 때 모두 거둔다
//    - 수는 작전 번호·작전 안 단계에 따라 완만하게 · 적 수가 이미 많으면(32기) 미룬다
//    - 씨앗은 m.seed 에서 따로 (m.R · 맵 RNG 를 건드리지 않는다)
//  · 역할 섞기(rolePick): 무리 안의 "drone"·"tank"·"robot" 칸을 단계(tier 0~1)에 따라 가중 선택 — 뒤로 갈수록 에이스·방패기·저격기·스텔스기, 중전차·미사일 전차 비중이 커진다
import * as THREE from "../../vendor/three.module.min.js";

const V3 = THREE.Vector3, _v = new V3();
const mul32 = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const lerp = (a, b, t) => a + (b - a) * t;

// 작전·단계 세기 0~1: 작전 번호가 대부분, 작전 안 단계가 조금
export const tierOf = (m, si = m.si) => { const p = ((m.op.n || 1) - 1) / 14, q = m.N > 1 ? Math.max(0, si) / (m.N - 1) : 0; return Math.min(1, Math.max(0, p * 0.75 + q * 0.25 + (m.alertTier || 0) + (m.tierUp || 0))); };   // alertTier: 침투 전면 경보 (strikeinfil.js)
// 적 수 배율: 작전 배율(op.cnt) × 작전 안 뒤 단계일수록 (첫 단계 +0% → 마지막 단계 +20%(작전 1) ~ +45%(작전 15))
export const cntK = (m, si = m.si) => { const p = ((m.op.n || 1) - 1) / 14, q = m.N > 1 ? Math.max(0, si) / (m.N - 1) : 0; return m.op.cnt * (1 + q * (0.2 + 0.25 * p)) * (m.alertCnt || 1); };

// 역할 가중표 [이름, tier 0 가중, tier 1 가중]
const ROLES = {
  drone: [["grunt", 50, 20], ["kamikaze", 25, 16], ["ace", 15, 22], ["shield", 5, 15], ["sniper", 5, 13], ["stealth", 0, 10]],
  tank: [["tank", 2, 1.1], ["lighttank", 1.2, 0.5], ["heavytank", 0.4, 1.4], ["missiletank", 0.6, 1.2]],
  robot: [["aa", 1.3, 0.8], ["sniperbot", 0.8, 1.2], ["shieldbot", 0.6, 1.2], ["mortarbot", 0.8, 1.1]],
};
// r: 0~1 난수 하나 (한 번만 쓴다 — 무리 RNG 순서가 예전과 같은 수를 쓰게)
export function rolePick(kind, tier, r) {
  const T = ROLES[kind]; if (!T) return kind;
  let sum = 0; for (const e of T) sum += Math.max(0, lerp(e[1], e[2], tier));
  let x = r * sum;
  for (const e of T) { x -= Math.max(0, lerp(e[1], e[2], tier)); if (x < 0) return e[0]; }
  return T[T.length - 1][0];
}

const TRIG = 230, TRIG_IN = 120, TRIG_TUR = 260, MAXV = 150, FAR = 380, CAP = 32;

export class StrikeAmbush {
  constructor(m) { this.m = m; this.A = []; this.leg = null; this.spd = 0; this.lp = null; this.log = []; }

  // 새 이동 구간 (m._go 가 경로·출발점을 정한 뒤): 남은 매복은 거두고, 이번 길의 매복을 정해 둔다 (자리는 첫 update 때 — 실내 길 격자가 필요)
  plan(si) {
    this.clear();
    const m = this.m, st = m.st;
    this.leg = null; this.spd = 0; this.lp = null;   // 속도는 새로 잰다 (앞 구간 비행 속도로 곧장 터지지 않게)
    if (!st || st.surf || !m.wps || !m.wps.length || !m.wpFrom) return;
    this.leg = { si, ready: false };
  }
  _build() {
    const m = this.m, w = m.s.world, leg = this.leg, tight = m.tight;
    leg.ready = true;
    // 길 꺾은선: 실외 = 비행로 꺾은 점 · 실내 = 길 안내 격자 길(실제로 지날 수 있는 칸)
    let P;
    if (tight) {
      if (m.wps.length < 2) return;   // 비행로가 없어 곧장 가는 길(벽을 뚫을 수 있다)은 쓰지 않는다
      const nav = m.guide && m.guide.nav; if (!nav) { leg.ready = false; return; }
      const a = m.wpFrom, b = m.target, path = nav.find(nav.near(a.x, a.z), nav.near(b.x, b.z));
      if (!path || path.length < 10) return;
      P = path.filter((_, i) => i % 3 === 0 || i === path.length - 1).map((k) => new V3(nav.cx(k), 0, nav.cz(k)));
      leg.nav = nav;
    } else P = [m.wpFrom.clone()].concat(m.wps.map((p) => p.clone()));
    const S = [0]; for (let i = 1; i < P.length; i++) S.push(S[i - 1] + Math.hypot(P[i].x - P[i - 1].x, P[i].z - P[i - 1].z));
    const L = S[S.length - 1]; leg.P = P; leg.S = S; leg.L = L;
    const R = mul32((m.seed ^ Math.imul(91000 + leg.si * 131 + Math.round(L), 2654435761)) >>> 0);
    const tier = tierOf(m, leg.si);
    // 출발 60m 뒤 ~ 구역 반경 40m 앞 (길이 짧으면 없음). 구역 교전이 먼저 시작돼도(교전 거리 m.agR) 구역 안에 들어서기 전까지는 터질 수 있다
    const s0 = Math.max(60, L * 0.2), s1 = L - ((m.enterR || 50) + 40);
    if (L < 160 || s1 - s0 < 30) return;
    let n = 1;
    const pTwo = Math.min(0.7, 0.1 + 0.04 * ((m.op.n || 1) - 1) + 0.1 * (leg.si / Math.max(1, m.N - 1))), pNone = Math.max(0, 0.3 - 0.03 * ((m.op.n || 1) - 1) - 0.1 * (leg.si / Math.max(1, m.N - 1)));
    const r0 = R(); if (r0 < pNone) n = 0; else if (r0 > 1 - pTwo && s1 - s0 > 150) n = 2;
    const kinds = tight ? [["flight", 3], ["kami", 2]] : [["flight", 3], ["kami", 2], ["turret", 2], ["sniper", 1.5 + tier]];
    const ks = kinds.reduce((a, k) => a + k[1], 0);
    const used = [];
    for (let i = 0; i < n; i++) {
      let s = null;
      for (let t = 0; t < 8 && s === null; t++) { const c = lerp(s0, s1, n === 2 ? (i + R()) / 2 : R()); if (used.every((u) => Math.abs(u - c) > 120)) s = c; }
      if (s === null) continue;
      used.push(s);
      let x = R() * ks, kind = kinds[0][0]; for (const k of kinds) { x -= k[1]; if (x < 0) { kind = k[0]; break; } }
      const ab = { kind, s, side: R() < 0.5 ? -1 : 1, r: R(), r2: R(), st: "plan", acts: [], tier };
      if (!this._anchor(ab)) continue;
      this.A.push(ab);
    }
  }
  // 길 위 거리 s 의 점·방향
  _at(s) {
    const { P, S } = this.leg; let i = 1; while (i < S.length - 1 && S[i] < s) i++;
    const t = Math.max(0, Math.min(1, (s - S[i - 1]) / (S[i] - S[i - 1] || 1)));
    const p = P[i - 1].clone().lerp(P[i], t), d = new V3(P[i].x - P[i - 1].x, 0, P[i].z - P[i - 1].z); if (d.lengthSq() < 1e-6) d.set(1, 0, 0); d.normalize();
    return { p, d };
  }
  // 조종사가 길 위 어디쯤인가: 가장 가까운 선분 위 거리 s · 길에서 벗어난 거리 d
  _proj(q) {
    const { P, S } = this.leg; let bs = 0, bd = 1e18;
    for (let i = 1; i < P.length; i++) {
      const ax = P[i - 1].x, az = P[i - 1].z, dx = P[i].x - ax, dz = P[i].z - az, L2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((q.x - ax) * dx + (q.z - az) * dz) / L2));
      const d = (q.x - ax - dx * t) ** 2 + (q.z - az - dz * t) ** 2; if (d < bd) { bd = d; bs = S[i - 1] + t * Math.sqrt(L2); }
    }
    return { s: bs, d: Math.sqrt(bd) };
  }
  _free(p, r = 2.5) { const w = this.m.s.world, lim = w.size - 25; if (Math.abs(p.x) > lim || Math.abs(p.z) > lim) return false; if (w.def.land && !w.def.land(p.x, p.z)) return false; return !w.col.blocked(p, r); }
  // 실내: 그 자리가 길 격자에서 지날 수 있는 칸이고 벽에서 4m 넘게 떨어졌나
  _navOk(x, z) { const nav = this.leg.nav; if (!nav) return true; const k = nav.idx(x, z); return k >= 0 && nav.ok[k] && nav.clr[k] >= 2; }
  // 매복 자리(anchor): 실외 포대·저격수는 길 옆, 드론은 길 위
  _anchor(ab) {
    const m = this.m, w = m.s.world, { p, d } = this._at(ab.s), side = new V3(-d.z, 0, d.x).multiplyScalar(ab.side);
    if (ab.kind === "turret") {
      for (let k = 0; k < 6; k++) {
        const off = 16 + ab.r * 26 + k * 6, g = m.combat.units.groundSpot(p.x + side.x * off, p.z + side.z * off, 10, 4, mul32(Math.round(ab.s * 7 + k)));
        _v.set(g.x, w.h(g.x, g.z) + 2, g.z);
        if (this._free(_v, 2) && w.col.visible(_v.clone().setY(_v.y + 4), new V3(p.x, w.h(p.x, p.z) + 14, p.z), 1)) { ab.at = new V3(g.x, w.h(g.x, g.z), g.z); return true; }
      }
      ab.kind = "flight";
    }
    if (ab.kind === "sniper") {
      for (let k = 0; k < 6; k++) {
        const off = 35 + ab.r * 35 + k * 8, x = p.x + side.x * off, z = p.z + side.z * off, q = new V3(x, w.h(x, z) + 30 + ab.r2 * 10, z);
        for (let j = 0; j < 12 && !this._free(q, 2.5); j++) q.y += 4;
        if (this._free(q, 2.5) && q.y - w.h(x, z) < 90 && w.col.visible(q, new V3(p.x, w.h(p.x, p.z) + 16, p.z), 1.5)) { ab.at = q; return true; }
      }
      ab.kind = "flight";
    }
    // 드론: 길 위 그 자리 (나타날 자리는 터질 때 앞쪽·안 보이는 곳으로 다시 고른다)
    const y = m._airY(p.x, p.z, m.tight ? 6 : 24), q = new V3(p.x, y, p.z);
    if (m.tight && !this._navOk(q.x, q.z)) return false;
    if (!this._free(q, 2) && !m.tight) for (let j = 0; j < 10 && !this._free(q, 2); j++) q.y += 4;
    if (!this._free(q, 2)) return false;
    ab.at = q; return true;
  }

  update(dt) {
    const m = this.m;
    if (!this.leg || m.state !== "run") return;
    if (!this.leg.ready) this._build();
    if (!this.A.length) return;
    const me = m.me, c = m.combat, hold = m.s.hold || (m.shop && m.shop.open);
    // 수평 속도(부드럽게): 순간 이동·재출격은 빼고
    const q = me.pos;
    if (this.lp && dt > 0) { const v = Math.hypot(q.x - this.lp.x, q.z - this.lp.z) / dt; if (v > MAXV) this.spd = 0; else this.spd += (v - this.spd) * Math.min(1, dt * 3); }
    this.lp = (this.lp || new V3()).copy(q);
    const P = m._pilots(), alive = !m.out && me.alive;
    const pr = alive ? this._proj(q) : null;
    let live = -1;
    for (const ab of this.A) {
      if (ab.st === "plan") {
        // 구역 안에 들어섰거나(교전 거리에서 먼저 시작돼도 구역 반경 밖이면 아직 길 위) 이동이 끝났으면: 아직 안 터진 매복은 없던 일로
        if ((m.phase !== "rest" && m.phase !== "fight") || m.si !== this.leg.si || (alive && m._dz(q) < (m.enterR || 50) + 10)) { ab.st = "gone"; continue; }
        if (!alive || hold || this.spd < 6 || !pr) continue;
        if (pr.s > ab.s + 40) { ab.st = "gone"; continue; }   // 이미 지나쳤다
        const tr = ab.kind === "turret" ? TRIG_TUR : m.tight ? TRIG_IN : TRIG, dA = q.distanceTo(ab.at);
        const onPath = pr.d < (m.tight ? 30 : 120) && pr.s >= ab.s - tr && pr.s > 40;
        if (!(onPath && dA < tr + 60) && !(dA < tr * 0.6 && pr.s > 40)) continue;
        if (live < 0) live = c.actors.reduce((n, a) => n + (a.team === 1 && a.alive ? 1 : 0), 0);
        if (live > CAP) continue;   // 적이 이미 많다: 조금 미룬다
        if (this._spring(ab, P, pr)) { ab.st = "live"; ab.t = 0; live += ab.acts.length; if (m.comms) m.comms.ev("ambush"); this.log.push({ si: this.leg.si, kind: ab.kind, n: ab.acts.length, at: ab.at.clone(), pos: ab.acts.map((a) => a.pos.clone()) }); }
      } else if (ab.st === "live") {
        ab.t += dt;
        ab.acts = ab.acts.filter((a) => a.alive);
        if (!ab.acts.length) { ab.st = "done"; continue; }
        // 지나쳐 멀리 떠났거나(380m), 구역 교전 중에 멀리 처졌으면 거둔다
        if (ab.acts.every((a) => m._nearP(P, a.pos) > FAR)) { for (const a of ab.acts) c.removeActor(a); ab.acts = []; ab.st = "done"; }
      }
    }
  }
  // 매복이 터진다: 적을 놓는다. 돌려주는 값: 놓았나
  _spring(ab, P, pr) {
    const m = this.m, w = m.s.world, c = m.combat, lvl = m.lvl * 0.9, tier = ab.tier, R = mul32(Math.round(ab.s * 13 + ab.r * 1e6));
    const out = ab.acts, mk = (kind, pos, home) => { const a = c.spawnBot({ kind, team: 1, pos, temp: true, hpScale: lvl }); if (a) { a.amb = true; if (a.ai) { a.ai.home = home || pos.clone(); a.ai.think = 0; } out.push(a); } return a; };
    if (ab.kind === "turret") {
      const t = c.spawnTurret(ab.at.x, ab.at.z, 1, { name: "매복 포대", hp: Math.round(160 * m.lvl), range: 105 });
      if (t) { t.amb = true; out.push(t); }
      if (tier > 0.45) { const p = ab.at.clone(); p.y = w.h(p.x, p.z) + 22; if (this._free(p, 2)) mk("grunt", p, ab.at.clone()); }   // 뒤 작전: 엄호 드론 하나
      return out.length > 0;
    }
    if (ab.kind === "sniper") {
      mk("sniper", ab.at.clone(), ab.at.clone());
      if (tier > 0.6) { const p = ab.at.clone(); p.y += 6; p.x += 6; if (this._free(p, 2)) mk("sniper", p, ab.at.clone()); }
      return out.length > 0;
    }
    // 드론(요격 편대·자폭기): 길 앞쪽(매복 자리 너머 30~90m), 조종사에게서 안 보이는 곳 또는 150m 밖 (실내 70m)
    const MIN = m.tight ? 70 : 150, tight = m.tight;
    let best = null, bk = -1e9;
    for (let k = 0; k < 10; k++) {
      const s = Math.min(this.leg.L - 30, Math.max(pr.s + 60, ab.s + 30 + k * 12)), { p, d } = this._at(s);
      const lat = tight ? 0 : (k % 2 ? 1 : -1) * ab.side * (40 + R() * 60), x = p.x - d.z * lat, z = p.z + d.x * lat;
      const q = new V3(x, m._airY(x, z, tight ? 6 : 22 + R() * 14), z);
      if (!this._free(q, 2.2) || (tight && !this._navOk(x, z))) continue;
      const dn = m._nearP(P, q), seen = m._seenBy(P, q);
      if (dn < (tight ? 35 : 80)) continue;
      const key = (seen ? 0 : 200) + Math.min(dn, MIN) - Math.abs(dn - 200) * 0.2;
      if (key > bk) { bk = key; best = q; }
      if (!seen && dn >= MIN * 0.6) break;
    }
    if (!best) return false;
    const home = this._at(Math.min(this.leg.L, pr.s + 20)).p;   // 조종사 바로 앞 길 위로 몰려든다
    home.y = m._airY(home.x, home.z, tight ? 6 : 20);
    const kinds = ab.kind === "kami" ? ["kamikaze", "kamikaze"].concat(tier > 0.5 ? ["kamikaze"] : []) : ["grunt", rolePick("drone", tier, R()), tier > 0.25 ? "ace" : "grunt"].concat(tier > 0.65 ? [rolePick("drone", tier, R())] : []);
    kinds.forEach((kd, i) => {
      const p = best.clone(); if (i) { p.x += (R() - 0.5) * (tight ? 4 : 12); p.z += (R() - 0.5) * (tight ? 4 : 12); p.y += (R() - 0.5) * (tight ? 1 : 4); }
      if (!this._free(p, 1.6)) p.copy(best).y += i * 1.5;
      if (!this._free(p, 1.4)) return;
      mk(kd, p, home);
    });
    return out.length > 0;
  }
  // 모두 거둔다 (구역 확보·다음 이동·끝)
  clear() {
    const c = this.m.combat;
    for (const ab of this.A) for (const a of ab.acts) if (a.alive) c.removeActor(a);
    this.A = [];
  }
  dispose() { this.clear(); this.leg = null; }
}
