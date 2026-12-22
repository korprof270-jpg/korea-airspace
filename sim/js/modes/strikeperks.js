// 돌파 작전 업그레이드: 8종 × 최대 15단계(하드 20 · 헬 25). 단계표(비용) · 단계별 능력치 · 5/10/15/20/25단계 특수 효과(마일스톤)
//  · 난이도는 비용으로만 오른다 (적은 내 업그레이드에 맞춰 세지지 않는다). 1~5 완만 → 6~10 가파르게 → 11~15 더 가파르게
//  · 능력치는 1~5 단계마다 크게, 6~10 조금, 11~15 더 조금 (10 이후 체감) — 15단계가 지나치게 세지 않게
//  · 특수 효과는 내 기체에서만 돈다 (협동: 각자 자기 화면에서 계산, 적 피해·격추는 기존 동기화(처치 목록·보스 피해)로 퍼진다. 밀쳐 내기는 각자 화면 연출)
//  · combat.perk 로 붙는다: combat.js 가 사격·명중·미사일·피해·재출격·부스터·수리 때 이 객체의 훅을 부른다 (없으면 아무 일도 없다)
import * as THREE from "../../vendor/three.module.min.js";
import { clamp } from "../config.js";

export const S_MAX = 15, S_MS = [5, 10, 15, 20, 25];   // 상한은 난이도마다: 일반 15 · 하드 20 · 헬 25 (strikerun.js TIERS.upMax)
// S_COST[lv] = lv → lv+1 비용. 1~5 는 옛 값 그대로 (옛 이어 가기 기록과 맞게)
export const S_COST = [80, 140, 220, 320, 450, 560, 700, 860, 1040, 1250, 1500, 1800, 2150, 2550, 3000, 3300, 3600, 3900, 4200, 4600, 5000, 5400, 5800, 6300, 6800];
// 단계별 상승: 1~5 a, 6~10 b, 11~15 c
const tier = (l, a, b, c, d = c) => a * Math.min(l, 5) + b * clamp(l - 5, 0, 5) + c * clamp(l - 10, 0, 5) + d * clamp(l - 15, 0, 10);   // 16~25(하드·헬) d
const pct = (x) => Math.round(x * 100), f1 = (x) => (Math.round(x * 10) / 10).toString();
export const SV = {
  fire: (l) => tier(l, 0.12, 0.09, 0.06),                 // 레이저 피해 +
  mDmg: (l) => tier(l, 0.15, 0.1, 0.06),                  // 미사일 피해 +
  mCap: (l) => Math.min(l, 10) + Math.floor(clamp(l - 10, 0, 15) / 2),   // 미사일 탑재 +
  mStart: (l) => Math.floor(Math.min(l, 10) / 2),         // 출격 미사일 +
  armor: (l) => tier(l, 0.15, 0.1, 0.06),                 // 최대 체력 +
  shInt: (l) => 22 - tier(l, 2, 0.6, 0.3, 0.2),                // 실드 주기(초)
  shAmt: (l) => Math.round(tier(l, 25, 18, 10)),          // 실드 양
  regen: (l) => tier(l, 1.5, 1, 0.6),                     // 초당 회복
  amp: (l) => 1.5 + tier(l, 0.1, 0.06, 0.04),             // 부스터 피해 배율
  bDur: (l) => tier(l, 1, 0.6, 0.4),                      // 부스터 지속 +초
  gauge: (l) => tier(l, 0.15, 0.1, 0.06),                 // 스킬 충전 +
  heat: (l) => tier(l, 0.08, 0.04, 0.02, 0.01),                 // 과열 -
  cool: (l) => tier(l, 0.12, 0.08, 0.05),                 // 냉각 +
};
// 업그레이드 표 (AosShop 이 그린다). ms: 5·10·15·20·25단계 특수 효과 [이름, 설명]
export const SUP = {
  fire: { name: "레이저", icon: "✦", color: "#ff7a5a", txt: (l) => `피해 +${pct(SV.fire(l))}%`,
    ms: [["관통", "레이저가 첫 표적을 꿰뚫고 하나 더 맞힌다(60%) · 광선이 굵어짐"], ["연쇄 번개", "명중 때 20% 확률로 25m 안 다른 적에게 번개(50%)"], ["오버로드", "8발마다 굵은 금빛 광선 — 3배 피해, 모두 관통"], ["오버로드 가속", "8발이 아니라 5발마다 금빛 광선"], ["번개 폭풍", "연쇄 번개 확률 40% · 번개 피해 80%"]] },
  missile: { name: "미사일", icon: "➶", color: "#ff9f43", txt: (l) => `피해 +${pct(SV.mDmg(l))}% · 탑재 +${SV.mCap(l)}`,
    ms: [["분열탄", "터지면 작은 탄두 2발이 둘레 60m 적을 쫓는다(35%)"], ["유도 강화", "선회력 +60% · 비행 +30% · 락온 25% 빨리 · 푸른 꼬리"], ["집중 포화", "락온 발사 때 같은 표적에 2발 더(탄 1발만 · 8초마다)"], ["분열 강화", "분열 탄두 2발 → 4발"], ["연속 포화", "집중 포화가 4초마다"]] },
  armor: { name: "장갑", icon: "⬢", color: "#5ad1ff", txt: (l) => `체력 +${pct(SV.armor(l))}%`,
    ms: [["피해 감소", "받는 피해 -12%"], ["충돌 내성", "벽·지면 충돌 피해 절반 — 강한 충돌 최대 체력 20%(기본 40%) · 가벼운 충돌 ×0.5"], ["최후의 버팀", "스테이지마다 1번, 격추될 피해를 체력 1로 버티고 2초 무적"], ["중장갑", "받는 피해 -12% → -25%"], ["불굴", "최후의 버팀이 스테이지마다 2번"]] },
  shield: { name: "실드 발생기", icon: "◈", color: "#8aa8ff", txt: (l) => `${f1(SV.shInt(l))}초마다 실드 ${SV.shAmt(l)}`,
    ms: [["실드 반사", "실드가 막은 피해의 35%를 쏜 적에게 되돌림 · 실드가 보랏빛"], ["충전 충격파", "실드가 찰 때 둘레 22m 적을 밀쳐 내고 피해 40"], ["상시 실드", "3초 맞지 않으면 얇은 실드(40)가 늘 다시 찬다"], ["반사 강화", "되돌리는 피해 35% → 65%"], ["두꺼운 막", "상시 실드 40 → 90"]] },
  regen: { name: "자가 수리", icon: "✚", color: "#8cff4a", txt: (l) => `체력 회복 ${SV.regen(l).toFixed(1)}/초`,
    ms: [["처치 회복", "적을 처치할 때마다 체력 +4% (보스 +20%)"], ["응급 수리", "체력 40% 아래에서 수리 ×2.5 · 맞고 1.5초 뒤부터"], ["불사 회로", "교전 중에도 수리(50%) · 재출격하면 큰 실드 + 미사일 가득"], ["흡수 회로", "처치 회복 +4% → +8% (보스 +35%)"], ["재생 회로", "교전 중 수리 50% → 100%"]] },
  move: { name: "부스터 증폭", icon: "»", color: "#ffe14a", txt: (l) => `부스터 피해 ×${SV.amp(l).toFixed(2)} · 지속 +${f1(SV.bDur(l))}초`,   // 속도 업그레이드는 오히려 어려워서 부스터 피해 증폭으로 바꿨다 (키는 그대로 move)
    ms: [["질주 장갑", "부스터 중 속도 +20% · 받는 피해 -25%"], ["연쇄 질주", "부스터 중 처치하면 지속 +1.5초 (한 번에 최대 +6초)"], ["충격파", "부스터를 켜는 순간 30m 충격파 — 피해 80×증폭 · 밀쳐 냄"], ["돌격 장갑", "부스터 중 받는 피해 -25% → -45%"], ["대충격파", "충격파 반경 45m · 피해 두 배"]] },
  skill: { name: "스킬", icon: "✺", color: "#ffd24a", txt: (l) => `충전 +${pct(SV.gauge(l))}%`,
    ms: [["처치 충전", "적을 처치할 때 게이지 +5 추가"], ["재충전", "스킬이 끝나면 비용의 30%를 돌려받음 (다음 발동이 빨라짐)"], ["이중 충전", "게이지를 스킬 2번 분량까지 모아 둔다"], ["전투 충전", "처치 충전 +5 → +12"], ["순환 회로", "재충전 30% → 50%"]] },
  cool: { name: "냉각", icon: "❄", color: "#9fe8ff", txt: (l) => `과열 -${pct(SV.heat(l))}% · 냉각 +${pct(SV.cool(l))}%`,
    ms: [["냉각 폭발", "과열되는 순간 자동 냉각 — 둘레 18m 적에 냉기 피해 30 (10초마다)"], ["과열 사격", "과열 중에도 절반 속도로 계속 쏜다"], ["열기 모드", "열기가 높을수록 레이저 피해 최대 +40% · 광선이 주황빛"], ["혹한 폭발", "냉각 폭발 반경 28m · 피해 80 · 6초마다"], ["백열 모드", "열기 모드 최대 +40% → +75%"]] },
};
export const S_KEYS = Object.keys(SUP);
const _a = new THREE.Vector3(), _b = new THREE.Vector3();

export class StrikePerks {
  constructor(m) {
    this.m = m; this.c = m.combat; this.arcs = [];
    this.shotN = 0; this.ventT = 0; this.salvoT = 0; this.bExt = 0; this.ls = 1; this.arcT = 0;
    this.c.perk = this;
  }
  get up() { return this.m.me.aos.up; }
  has(k, n) { return (this.up[k] | 0) >= n; }
  get boostSpd() { return this.has("move", 5); }
  get hotFire() { return this.has("cool", 10); }
  get skill2() { return this.has("skill", 15); }
  newStage() { this.ls = this.has("armor", 25) ? 2 : 1; }
  _foes(pos, r, skip) {
    const c = this.c, p = c.player, out = [];
    for (const o of c.actors) if (o !== skip && o.alive && o.targetable && !o.noTarget && c.hostile(p, o) && o.kind !== "prop" && o.pos.distanceTo(pos) < r + (o.radius || 1)) out.push(o);
    return out;
  }
  _nearest(pos, r, skip, ex) {
    let best = null, bd = 1e9;
    for (const o of this._foes(pos, r, skip)) { if (ex && ex.indexOf(o) >= 0) continue; const d = o.pos.distanceToSquared(pos); if (d < bd) { bd = d; best = o; } }
    return best;
  }
  _push(o, from, k) { if (o.static || o.unit || o.bossBar || !o.vel) return; _a.copy(o.pos).sub(from); _a.y = Math.max(0.2, _a.y); o.vel.addScaledVector(_a.normalize(), k); }
  // 번개·반사 줄기: 지그재그 선 하나, 0.25초 동안 서서히 사라진다 (깜빡임 없음)
  _arc(a, b, col, life = 0.25) {
    const n = 7, pts = [], d = b.distanceTo(a);
    for (let i = 0; i <= n; i++) { const t = i / n, j = i && i < n ? d * 0.06 : 0; pts.push(new THREE.Vector3().lerpVectors(a, b, t).add(new THREE.Vector3((Math.random() - 0.5) * j, (Math.random() - 0.5) * j, (Math.random() - 0.5) * j))); }
    const ln = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: col, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    this.c.w.scene.add(ln); this.arcs.push({ ln, t: 0, life });
  }
  _toast(t, col) { this.m.s.hud.toast(t, col, 1.1, 18); }

  update(dt) {
    const c = this.c, p = c.player;
    if (this.ventT > 0) this.ventT -= dt;
    if (this.salvoT > 0) this.salvoT -= dt;
    if (this.arcT > 0) this.arcT -= dt;
    for (let i = this.arcs.length - 1; i >= 0; i--) { const A = this.arcs[i]; A.t += dt; A.ln.material.opacity = 0.95 * Math.max(0, 1 - A.t / A.life); if (A.t >= A.life) { c.w.scene.remove(A.ln); A.ln.geometry.dispose(); A.ln.material.dispose(); this.arcs.splice(i, 1); } }
    if (!p) return;
    // 실드 색: 최후의 버팀 무적 금빛 · 실드 반사 보랏빛 · 기본 청록
    if (c.shieldMesh) c.shieldMesh.material.color.setHex(this.m.s.time < (p.lsT || 0) ? 0xffd24a : this.has("shield", 5) ? 0xb48cff : 0x21d4fd);
    if (c.shieldMesh && this.m.s.time < (p.lsT || 0) && p.alive) c.shieldMesh.visible = true;
    // 실드 15: 3초 맞지 않으면 얇은 실드(40)가 다시 찬다
    if (this.has("shield", 15) && p.alive) {
      const TH = this.has("shield", 25) ? 90 : 40;
      if (this.m.s.time - (p.hurtAt || -99) > 3 && (p.shield || 0) < TH) p.shield = Math.min(TH, (p.shield || 0) + TH * 0.5 * dt);
      if (p.shield > 0 && p.shield <= TH) p.shieldT = Math.max(p.shieldT || 0, 1);   // 얇은 실드는 시간이 지나도 꺼지지 않는다
    }
  }

  // ── 레이저 ──
  laserShot(sh, p) {
    const c = this.c;
    if (this.has("cool", 15)) { const k = clamp((p.heat - 0.2) / 0.6, 0, 1); sh.dmg *= 1 + (this.has("cool", 25) ? 0.75 : 0.4) * k; if (k > 0.45) sh.color = new THREE.Color(sh.color).lerp(new THREE.Color(0xff8a2a), k).getHex(); sh.heatK = k; }
    if (this.has("fire", 5)) { sh.pierce = 1; sh.pk = 0.6; sh.wk = (sh.wk || 1) * 1.25; }
    if (this.has("fire", 15) && ++this.shotN % (this.has("fire", 20) ? 5 : 8) === 0) {
      sh.dmg *= 3; sh.pierce = 99; sh.pk = 1; sh.color = 0xffe9a0; sh.wk = (sh.wk || 1) * 2.4; sh.sk = (sh.sk || 1) * 2; sh.ovl = true;
      c.snd.play("laser", 0.9, 0, 0.55);
    }
  }
  laserHit(s, victim, pt) {
    if (!s.owner || !s.owner.isPlayer || !this.has("fire", 10) || Math.random() >= (this.has("fire", 25) ? 0.4 : 0.2)) return;
    const o = this._nearest(pt, 25, victim, s.hit);
    if (!o) return;
    this._arc(pt.clone(), o.pos.clone(), 0xbff4ff);
    this.c.fx.spark(o.pos, 0xbff4ff, 8);
    this.c.damage(o, s.dmg * (this.has("fire", 25) ? 0.8 : 0.5), s.owner, o.pos);
  }
  // 과열되는 순간 (true 를 돌려주면 과열 대신 자동 냉각)
  onOverheat(p) {
    if (!this.has("cool", 5) || this.ventT > 0) return false;
    const c = this.c, X = this.has("cool", 20), R = X ? 28 : 18; this.ventT = X ? 6 : 10; p.heat = 0.25;
    c.fx.ring(p.pos, 0x9fe8ff, R, 0.55); c.fx.burst(p.pos, 0xd8f8ff, 36, 18, 0.6, 0.3, 0);
    c.snd.play("shieldup", 0.8);
    for (const o of this._foes(p.pos, R)) { c.damage(o, X ? 80 : 30, p, o.pos); c.fx.spark(o.pos, 0x9fe8ff, 6); }
    this._toast("❄ 냉각 폭발 — 자동 냉각", "#9fe8ff");
    return true;
  }

  // ── 미사일 ──
  missile(m) {
    if (this.has("missile", 10)) {
      m.turn = 3.7; m.life *= 1.3;
      const g = m.mesh.userData.glow; if (g && !m.child) g.material.color.setHex(0x7fe6ff).multiplyScalar(2.2);
      m.mesh.userData.col = 0x7fe6ff;
    }
  }
  missileLaunched(p, target, origin, dir) {
    if (!this.has("missile", 15) || !target || !target.alive || this.salvoT > 0) return;
    const c = this.c; this.salvoT = this.has("missile", 25) ? 4 : 8;
    _b.set(1, 0, 0).applyQuaternion(this.m.s.player.body.quat);
    for (const sd of [-1, 1]) {
      c.fireMissile(p, _a.copy(origin).addScaledVector(_b, sd * 1.4), dir, target, 55, true);
      const ms = c.missiles[c.missiles.length - 1]; if (ms) ms.salvo = true;
    }
    this._toast("➶ 집중 포화!", "#ff9f43");
  }
  missileBoom(m, direct) {
    if (m.child || !m.owner || !m.owner.isPlayer || !this.has("missile", 5)) return;
    const c = this.c, L = this._foes(m.pos, 60).sort((x, y) => x.pos.distanceToSquared(m.pos) - y.pos.distanceToSquared(m.pos));
    const N = this.has("missile", 20) ? 4 : 2, T = L.filter((o) => o !== direct).slice(0, N);
    if (direct && direct.alive && T.length < N) T.push(direct);
    if (!T.length) return;
    for (let i = 0; i < N; i++) {
      const t = T[i % T.length];
      _a.copy(m.pos).add(_b.set((i % 2 ? 1 : -1) * (0.8 + (i >> 1) * 0.8), 1.2, 0));
      c.fireMissile(m.owner, _a, _b.copy(t.pos).sub(_a), t, 55, true);
      const ch = c.missiles[c.missiles.length - 1];
      if (ch) { ch.dmg = m.dmg * 0.35; ch.child = true; ch.life = 2.6; ch.mesh.scale.setScalar(0.6); }
    }
  }

  // ── 받는 피해 ──
  dmgIn(a, amt) {
    if (this.has("armor", 5)) amt *= this.has("armor", 20) ? 0.75 : 0.88;
    if (this.has("move", 5) && a.boostT > 0) amt *= this.has("move", 20) ? 0.55 : 0.75;
    return amt;
  }
  reflect(a, attacker, s) {
    if (!this.has("shield", 5) || !attacker || attacker === a || !attacker.alive || attacker.remote || attacker.kind === "core" || !this.c.hostile(a, attacker)) return;
    if (this.arcT <= 0) { this.arcT = 0.18; this._arc(a.pos.clone(), attacker.pos.clone(), 0xc8a8ff, 0.2); }
    this.c.damage(attacker, s * (this.has("shield", 20) ? 0.65 : 0.35), a, attacker.pos);
  }
  lastStand(a) {
    if (!this.has("armor", 15) || !this.ls) return false;
    const c = this.c, t = this.m.s.time;
    this.ls--; a.hp = 1; a.spawnGodT = Math.max(a.spawnGodT || 0, t + 2); a.lsT = t + 2;
    c.fx.ring(a.pos, 0xffd24a, 10, 0.6); c.fx.burst(a.pos, 0xffe9a0, 30, 10, 0.6, 0.3, 0);
    c.snd.play("shieldup", 1);
    this.m.s.hud.toast("⬢ 최후의 버팀! 2초 무적", "#ffd24a", 1.8, 24);
    return true;
  }
  // ── 수리 ── 시간(맞은 뒤 지난 초)에 따른 수리 배율 (0 = 수리 안 함)
  regenK(p, since) {
    const low = this.has("regen", 10) && p.hp < p.maxHp * 0.4;
    if (since > (low ? 1.5 : 4)) return low ? 2.5 : 1;
    return this.has("regen", 25) ? 1 : this.has("regen", 15) ? 0.5 : 0;
  }
  onRespawn(a) {
    if (!this.has("regen", 15)) return;
    const c = this.c;
    a.hp = a.maxHp; a.shield = Math.max(a.shield || 0, a.maxHp * 0.5); a.shieldT = Math.max(a.shieldT || 0, 8);
    a.missiles = Math.max(a.missiles, 8 + (c.L.mCap || 0));
    c.fx.ring(a.pos, 0x8cff4a, 8, 0.5);
    this._toast("✚ 불사 회로 — 실드·미사일 가득", "#8cff4a");
  }

  // ── 부스터 ──
  onBoost(a) {
    this.bExt = 0;
    if (!this.has("move", 15)) return;
    const c = this.c, X = this.has("move", 25), R = X ? 45 : 30, amp = (c.boostAmp || 1) * (X ? 2 : 1);
    c.fx.ring(a.pos, 0xffe14a, R, 0.6); c.fx.flash(a.pos, 0xfff0a0, 6, 0.25); c.fx.burst(a.pos, 0xffe14a, 40, 22, 0.5, 0.3, 0);
    c.snd.play("explode", 0.55, 0, 1.3);
    for (const o of this._foes(a.pos, R)) { c.damage(o, 80 * amp, a, o.pos); this._push(o, a.pos, 22); }
  }

  // ── 처치 (strike._onKill 이 부른다) ──
  onKill(a) {
    const c = this.c, p = c.player;
    if (!p || !p.alive) return;
    const boss = a.isStageBoss || a.isMidBoss || a.stBoss;
    if (this.has("regen", 5)) p.hp = Math.min(p.maxHp, p.hp + p.maxHp * (this.has("regen", 20) ? (boss ? 0.35 : 0.08) : boss ? 0.2 : 0.04));
    if (this.has("move", 10) && p.boostT > 0 && this.bExt < 6) { const add = Math.min(1.5, 6 - this.bExt); this.bExt += add; p.boostT += add; c.fx.ring(p.pos, 0xffe14a, 5, 0.3); }
    if (this.has("skill", 5) && c.skill && !c.skill.active) c.skill.gauge = Math.min(c.skill.cap, c.skill.gauge + (this.has("skill", 20) ? 12 : 5));
  }
  onSkillEnd(k) {
    if (!this.has("skill", 10)) return;
    k.gauge = Math.min(k.cap, k.gauge + k.def.cost * (this.has("skill", 25) ? 0.5 : 0.3));
    this.c.fx.ring(this.c.player.pos, 0xffd24a, 6, 0.35);
  }
  // 실드 발생기가 찼을 때 (strike.update)
  onShieldCharge(me) {
    if (!this.has("shield", 10)) return;
    const c = this.c;
    c.fx.ring(me.pos, 0x8aa8ff, 22, 0.55);
    for (const o of this._foes(me.pos, 22)) { c.damage(o, 40, me, o.pos); this._push(o, me.pos, 18); }
  }
  dispose() {
    for (const A of this.arcs) { this.c.w.scene.remove(A.ln); A.ln.geometry.dispose(); A.ln.material.dispose(); }
    this.arcs.length = 0;
    if (this.c.perk === this) this.c.perk = null;
  }
}
