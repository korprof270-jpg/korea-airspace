// 돌파 작전 · 새 장치 임무 셋 (실내 맵 위주, 구조가 맞으면 바깥 맵에도). StrikeMode 에 메서드로 얹는다 (installIndoor) — strikemissions.js 가 부른다
//  · 방화문 돌파 breach: 길을 따라 늘어선 방화문 3~4개를 차례로 연다. 문마다 여는 법이 다르다
//      destroy 제어반 파괴(그 방 적을 다 잡아야 제어반 보호막이 풀린다, 40초가 지나면 저절로) · hold 제어반 해킹(곁 12m 안에 머물면 12초, 비우면 천천히 줄어듦)
//      guard 개방 사수(문 40m 안에 들어서면 문이 스스로 열리기 시작 — 20초 버티기, 그동안 증원 둘)
//      문이 열리면 다음 방에 새 적 무리. 마지막 문이 열려야 안쪽 목표(코어)의 보호막이 풀린다. 문은 진짜 충돌체(위로 올라가며 열림)이고 한번 열리면 닫히지 않는다
//      갇힘 방지(실내): 닫힌 두 문 사이 구획에 2.5초 넘게 갇히면 앞 문 바깥으로 옮긴다
//  · 붕괴 터널 탈출 collapse: 깊숙한 표적(pts)을 부수면(1단계 — 실내는 지키는 무리가 살아 있는 동안 보호막) 터널이 무너지기 시작한다(2단계)
//      붕괴 전선(먼지 벽·떨어지는 잔해·뒤에 쌓이는 돌무더기, 번쩍임 없음)이 정해진 길(route)을 따라 출구로 다가온다 — 3초 뒤 출발, 5 → 8.5 m/s 로 25초에 걸쳐 빨라짐
//      길에는 부숴야 지나가는 잔해 벽(bars)과 매복(포탑·드론). 전선에 잡히면 큰 피해(최대 체력 40%, 죽지는 않음) + 마지막 중간 지점(cps)으로 — 전선에 40m 안쪽이면 전선 45m 앞
//      출구(길 끝) 18m 안에 누구든 닿으면 확보. 격추되면 그 중간 지점에서 다시 나온다
//  · 장갑 열차 추격 train: 기관차 + 화차(4~6량, 그중 포탑 화차)가 선로(track)를 따라 종점으로 달아난다(가속 5초, 실내 4.2 · 바깥 3.6 m/s)
//      맨 뒤 차량만 장갑이 열려 맞는다(하나씩), 화차를 다 부수면 기관차. 포탑 화차·기관차는 보이는 표적만 쏜다(fairfire 사선)
//      종점에 닿으면 멈춰 서고 지키는 적(포탑 둘 + 무리)이 붙는다 — 모든 차량이 맞는다(놓쳐도 끝나지 않음)
//  셋 모두 제한 시간(tmax)이 지나면 사령부 지원으로 끝난다(보너스 없음). 협동: 문·전선·열차 상태는 방장이 정해 pg.mx 로 알리고,
//  임무 도중 생기는 적은 모두 _reinforce 순번(rf)으로 — 순번마다 무엇을 낼지(rk)도 pg.mx 에 실어 팀원 목록 번호가 같게
import * as THREE from "../../vendor/three.module.min.js";
import { seen } from "../fairfire.js";
import { rolePick, tierOf, cntK } from "./strikeambush.js";

const V3 = THREE.Vector3, _a = new V3(), _b = new V3(), _c = new V3(), _d = new V3(), _e = new V3(), _q = new THREE.Quaternion(), _qi = new THREE.Quaternion(), _up = new V3(0, 1, 0), _m4 = new THREE.Matrix4();
// ═══ 줄거리용 임무 다섯 (정찰·구출·요격·호위·추적) ═══
// (strikeindoor.js 의 방화문·붕괴·열차와 같은 틀로 얹는다 — _setupX/_xTick/_xWave/_xHud/... 가 OPS_KINDS 면 여기로)
//  · 정찰·표적 지정 recon: 구역 안 세 지점 위에 4초씩 머문다(곁 16m) → 지정 끝, 지원 포격이 쓸어 간다.   · 구출 rescue: 같은 틀, 포로 세 곳 곁에서 5초씩
//  · 요격 intercept: 다른 구역에서 출발한 적 수송 무리가 이 구역으로 날아든다 — 다 잡으면 끝
//  · 추적 chase: 도주 호송대(우두머리 + 호위)가 목적지 구역으로 달아난다 — 우두머리를 잡으면 끝
//  · 호위 escort: 수송대(빛)가 이 구역에서 목적지 구역까지 천천히 간다 — 곁 50m 안에 적이 있으면 멈춘다. 가는 길에 매복 둘
//  모두 제한 시간이 지나면 사령부 지원으로 끝난다(보너스 없음). 협동: 진행(지점·거리)은 방장이 정해 pg.mx 로, 증원은 rk 순번 코드(0 일반 · 41/42 매복)
export const OPS_KINDS = ["recon", "rescue", "intercept", "escort", "chase"];
export const MT_OPS = {
  recon: { name: "정찰·표적 지정", icon: "🎯", css: "#7ad8ff", col: 0x7ad8ff, desc: "표적 세 곳 위에 머물러 지정하라 · 지원 포격이 쓸어 간다" },
  rescue: { name: "구출", icon: "🛟", css: "#8cff4a", col: 0x8cff4a, desc: "포로 세 곳 곁을 지켜 구조선이 닿게 하라" },
  intercept: { name: "요격", icon: "🛩", css: "#ff9a5a", col: 0xff9a5a, desc: "날아드는 적 수송 무리를 모두 격추하라" },
  escort: { name: "호위", icon: "🚚", css: "#5affc8", col: 0x5affc8, desc: "수송대 곁을 지켜 목적지까지 데려가라" },
  chase: { name: "추적", icon: "🎯", css: "#ff6ad0", col: 0xff6ad0, desc: "달아나는 호송대 우두머리를 따라잡아 격파하라" },
};
const VISIT = { recon: { T: 4, col: 0x7ad8ff, nm: "표적" }, rescue: { T: 5, col: 0x8cff4a, nm: "포로" } };
const SPEED = 13, HALT_R = 50;


export function installOps(P) {
  Object.assign(P, {
    _oSetup(k, mx, d) {
      const C = this.target, w = this.s.world, z = this.zones && this.st.zi !== undefined ? this.zones[this.st.zi] : null, zr = Math.min((z && z.r) || 30, 45);
      mx.tmax = (d.tmax || TMAX[k]) + Math.round((this.op.k || this.op.n) * 8);
      mx.C = C.clone(); mx.zr = zr; mx.rfT = 24;
      const at = (q) => { const x = q[0], zz = q[1], y = this.tight ? this._airY(x, zz, 8) : w.h(x, zz) + 12; return new V3(x, y, zz); };
      const cnt = (n) => this._xCnt(n);
      if (VISIT[k]) {
        mx.n = 3; mx.vi = 0; mx.prog = 0; mx.T = VISIT[k].T; mx.shown = 0;
        const a0 = this.rr(0, Math.PI * 2), rr = Math.max(14, zr * 0.55);
        mx.P = [0, 1, 2].map((i) => { const a = a0 + (i * Math.PI * 2) / 3, x = C.x + Math.cos(a) * rr, zz = C.z + Math.sin(a) * rr; return this._barOpenAt(x, zz, 10) || at([x, zz]); });
        mx.orbs = mx.P.map((p) => this._orb(p, VISIT[k].col, 8));
        this._push(this._xGroup(["robot", 1, "drone", cnt(3)], C, zr * 0.6));
      } else if (k === "escort") {
        const to = d.to ? at(d.to) : C.clone().add(new V3(200, 0, 0));
        mx.from = C.clone().setY(this.tight ? this._airY(C.x, C.z, 8) : w.h(C.x, C.z) + 12); mx.to = to; mx.L = Math.max(80, Math.hypot(to.x - mx.from.x, to.z - mx.from.z)); mx.s = 0; mx.halt = false;
        mx.orb = this._orb(mx.from, VISIT.rescue.col, 10); mx.n = 1; mx.amb = [0.35, 0.7];
        this._push(this._xGroup(["robot", 1, "drone", cnt(2)], C, 18));
      } else {   // intercept · chase
        const F = d.from ? at(d.from) : C.clone();
        mx.dest = k === "chase" ? (d.to ? at(d.to) : C.clone().add(new V3(240, 0, 0))) : C.clone();
        const src = k === "chase" ? C : F;
        mx.grp = this._xGroup(k === "chase" ? ["ace", 1, "drone", cnt(3)] : ["drone", cnt(4 + Math.min(3, (this.op.n - 1) >> 2)), "jet", 1], src, 12, mx.dest);
        this._push(mx.grp); mx.n = mx.grp.length || 1;
        if (k === "chase" && mx.grp[0]) { mx.vip = mx.grp[0]; mx.vip.name = "도주 호송대장"; }
      }
    },
    _oTick(dt, mx) {
      const k = mx.k, t = this.s.time;
      if (VISIT[k]) {
        const cur = mx.P[mx.vi];
        if (this.auth && cur) {
          if (this._xAnyNear(cur, 16, 40)) mx.prog += dt; else mx.prog = Math.max(0, mx.prog - dt * 0.6);
          if (mx.prog >= mx.T) { mx.vi++; mx.prog = 0; }
        }
        if (mx.vi !== mx.shown) {   // 지점 하나 끝 (방장·팀원 모두)
          for (let i = mx.shown; i < mx.vi; i++) { if (mx.orbs[i]) mx.orbs[i].visible = false; this.combat.fx.ring(mx.P[i], VISIT[k].col, 18, 0.9); }
          mx.shown = mx.vi; this.s.hud.toast(`${VISIT[k].nm} ${mx.vi}/${mx.n} ${k === "recon" ? "지정" : "구출"}`, MT_OPS[k].css, 1.5, 22);
        }
        mx.orbs.forEach((g, i) => { if (g.visible) { g.rotation.y += dt * 0.8; g.userData.s.material.opacity = (i === mx.vi ? 0.14 + 0.04 * Math.sin(t * 3) : 0.06) + (i === mx.vi ? mx.prog / mx.T * 0.2 : 0); } });
        if (this.auth && (mx.rfT -= dt) <= 0) { mx.rfT = 26; this._xRf(0); }
        if (this.auth && mx.vi >= mx.n) { this._say([k === "recon" ? "표적 지정 완료. 지원 포격이 쓸어 간다." : "포로 확보. 구조선이 닿는다."], 0.2); this._devDone(); return; }
      } else if (k === "escort") {
        const O = mx.orb;
        let near = false;
        for (const a of this.list) if (a.alive && !a.isProp && !a.invulnerable && Math.hypot(a.pos.x - O.position.x, a.pos.z - O.position.z) < HALT_R && Math.abs(a.pos.y - O.position.y) < 70) { near = true; break; }
        mx.halt = near;
        if (this.auth) {
          if (!near && mx.s < mx.L) mx.s = Math.min(mx.L, mx.s + SPEED * dt);
          mx.ambI = mx.ambI || 0;
          if (mx.ambI < mx.amb.length && mx.s >= mx.amb[mx.ambI] * mx.L) { mx.ambI++; this._xRf(40 + mx.ambI); }
        } else if (!near && mx.s < mx.L) mx.s = Math.min(mx.L, mx.s + SPEED * dt);
        const f = mx.s / mx.L, q = mx.from.clone().lerp(mx.to, f);
        if (!this.tight) q.y = this.s.world.h(q.x, q.z) + 12;
        O.position.copy(q); O.rotation.y += dt * 0.8; O.userData.s.material.opacity = near ? 0.28 : 0.12;
        if (this.auth && (mx.rfT -= dt) <= 0) { mx.rfT = 30; this._xRf(0); }
        if (this.auth && mx.s >= mx.L - 0.5 && !near) { this._say(["수송대가 목적지에 닿았다."], 0.2); this._devDone(); return; }
      } else {
        const left = mx.grp.filter((a) => a.alive).length;
        mx.left = left;
        if (this.auth && k === "chase" ? (mx.vip && !mx.vip.alive) : this.auth && left === 0) { this._devDone(); return; }
        if (this.auth && (mx.rfT -= dt) <= 0) { mx.rfT = 30; this._xRf(0); }
      }
      if (this.auth && mx.t > mx.tmax && !mx.fb) { mx.fb = true; this._say(["사령부 지원이 도착했다. 상황 종료."], 0.2); this._devDone(); }
    },
    _oWave(code) {
      const mx = this.mx, cnt = (n) => this._xCnt(n), C = mx.k === "escort" && code >= 41 ? mx.orb.position.clone().lerp(mx.to, 0.15) : mx.C;
      if (code === 41 || code === 42) {
        C.y = this.tight ? this._airY(C.x, C.z, 8) : this.s.world.h(C.x, C.z);
        this._push(this._xGroup(["robot", 1, "drone", cnt(3)], C, 20, mx.orb.position.clone()));
        this.s.hud.toast("수송대 앞에 매복 — 쓸어내라", "#ff8a3a", 1.5, 22); return;
      }
      this._push(this._xGroup(["drone", cnt(2)], mx.C, this.tight ? 8 : 16));
      this.s.hud.toast("적 증원 접근", "#ff8a3a", 1.4, 22);
    },
    _oHud(mx) {
      const k = mx.k, rest = Math.max(0, Math.ceil(mx.tmax - mx.t)), tl = rest < 60 && !mx.fb ? ` · 지원까지 ${rest}초` : "";
      if (VISIT[k]) return { sub: `${VISIT[k].nm} ${mx.vi}/${mx.n} ${k === "recon" ? "지정" : "구출"}${tl}`, bar: (mx.vi + mx.prog / mx.T) / mx.n, hint: mx.vi < mx.n ? (mx.prog > 0 ? `${Math.ceil(mx.T - mx.prog)}초 더 — 표시 안에 머물러라` : "빛 표시 안으로 들어가 머물러라") : "" };
      if (k === "escort") return { sub: `수송대 ${Math.round(mx.s)}/${Math.round(mx.L)}m${mx.halt ? " · 멈춤" : ""}${tl}`, bar: mx.s / mx.L, warn: mx.halt, hint: mx.halt ? "수송대 곁의 적을 먼저 쓸어내라" : "" };
      if (k === "chase") return { sub: `도주 호송대 추적${tl}`, bar: mx.vip && mx.vip.alive ? 0.1 : 1, hint: mx.vip && mx.vip.alive ? "우두머리를 따라잡아 격파" : "" };
      return { sub: `수송 무리 ${mx.n - (mx.left || 0)}/${mx.n} 격추${tl}`, bar: (mx.n - (mx.left || 0)) / mx.n, hint: "" };
    },
    _oObjective(o, mx) {
      const k = mx.k; o.color = MT_OPS[k].css;
      if (VISIT[k]) { const p = mx.P[mx.vi]; if (!p) return null; o.pos = p; o.label = `${VISIT[k].nm} ${mx.vi + 1}/${mx.n}`; return o; }
      if (k === "escort") { o.pos = mx.orb.position; o.label = "수송대"; return o; }
      const me = this.me; let b = null, bd = 1e9;
      const L = k === "chase" ? (mx.vip && mx.vip.alive ? [mx.vip] : []) : mx.grp.filter((a) => a.alive);
      for (const a of L) { const q = a.pos.distanceTo(me.pos); if (q < bd) { bd = q; b = a; } }
      if (!b) return null; o.pos = b.pos; o.label = b.name; return o;
    },
    _oBonus(mx) {
      if (mx.fb) return [0, " · 사령부 지원"];
      return mx.t < 150 ? [90, ` · 신속 ${MT_OPS[mx.k].name}`] : [0, ""];
    },
    _oNet(mx) {
      const rk = mx.rk.slice(-40), r0 = mx.rk.length - rk.length;
      return ["o", VISIT[mx.k] ? mx.vi : Math.round((mx.s || 0) * 10) / 10, VISIT[mx.k] ? Math.round(mx.prog * 10) / 10 : 0, mx.fb ? 1 : 0, r0, rk];
    },
    _oApply(v, mx) {
      if (v[0] !== "o") return;
      if (VISIT[mx.k]) { const vi = Math.max(0, Math.min(mx.n, v[1] | 0)); if (vi > mx.vi) mx.vi = vi; mx.prog = Math.max(0, Math.min(30, +v[2] || 0)); }
      else if (mx.k === "escort") { const s = Math.max(0, Math.min(mx.L, +v[1] || 0)); if (Math.abs(s - mx.s) > 8) mx.s = s; else mx.s += (s - mx.s) * 0.3; }
      if (v[3]) mx.fb = true;
      const r0 = v[4] | 0, rk = v[5]; if (Array.isArray(rk)) rk.forEach((c, j) => { if (r0 + j >= mx.rk.length || mx.rk[r0 + j] === undefined) mx.rk[r0 + j] = c | 0; });
    },
  });
}

export const MT_X = {
  breach: { name: "방화문 돌파", icon: "🚪", css: "#5ac8ff", col: 0x5ac8ff, desc: "방화문을 차례로 열고 안쪽 목표를 부숴라" },
  collapse: { name: "붕괴 터널 탈출", icon: "🪨", css: "#e0a868", col: 0xe0a868, desc: "깊숙한 표적을 부수고, 무너지는 터널을 앞질러 출구로" },
  train: { name: "장갑 열차 추격", icon: "🚂", css: "#ff6ad0", col: 0xff6ad0, desc: "달아나는 장갑 열차를 맨 뒤부터 부수고 기관차를 멈춰라" },
  ...MT_OPS,
};
export const X_KINDS = ["breach", "collapse", "train", ...OPS_KINDS];
const isO = (k) => OPS_KINDS.includes(k);
const TMAX = { breach: 300, collapse: 280, train: 300, recon: 210, rescue: 230, intercept: 200, escort: 260, chase: 240 };
const HACK_T = 12, HACK_R = 12, GUARD_T = 20, GUARD_R = 40, SHIELD_MAX = 40;
const FRONT = { wait: 3, v0: 5, v1: 8.5, ramp: 25, back: 30, dmg: 0.4, safe: 40, ahead: 45, exitR: 18, side: 40 };
const CAR_L = 12, LOCO_L = 14, CAR_GAP = 1.6;

const glowMat = (c, o = 1) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(1.8), transparent: o < 1, opacity: o, depthWrite: o >= 1, fog: false });
const lam = (c, e = 0) => new THREE.MeshLambertMaterial({ color: c, emissive: e });

// 꺾은선 길: pts [[x,z], ...] → 점·누적 길이. at(s) 는 양 끝 밖으로도 늘여 잰다(열차 꼬리가 출발점 뒤에 있을 때)
function poly(pts, yOf) {
  const P = pts.map(([x, z]) => new V3(x, yOf(x, z), z)), S = [0];
  for (let i = 1; i < P.length; i++) S.push(S[i - 1] + Math.hypot(P[i].x - P[i - 1].x, P[i].z - P[i - 1].z));
  return { P, S, L: S[S.length - 1] };
}
function plAt(pl, s, out, dir) {
  const { P, S } = pl;
  let i = 1;
  while (i < P.length - 1 && S[i] < s) i++;
  const a = P[i - 1], b = P[i], t = (s - S[i - 1]) / (S[i] - S[i - 1] || 1);
  out.set(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * Math.max(0, Math.min(1, t)), a.z + (b.z - a.z) * t);
  if (dir) dir.set(b.x - a.x, 0, b.z - a.z).normalize();
  return out;
}
// 길 위 가장 가까운 점: s(누적 길이) · d(옆으로 떨어진 거리)
function plProj(pl, x, z) {
  const { P, S } = pl;
  let bd = 1e9, bs = 0;
  for (let i = 1; i < P.length; i++) {
    const a = P[i - 1], b = P[i], dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / l2)), d = Math.hypot(x - a.x - dx * t, z - a.z - dz * t);
    if (d < bd) { bd = d; bs = S[i - 1] + t * (S[i] - S[i - 1]); }
  }
  return { s: bs, d: bd };
}
const yawQ = (n) => _q.setFromAxisAngle(_up, Math.atan2(n.x, n.z));

export function installIndoor(P) {
  installOps(P);
  Object.assign(P, {
    // 움직이는 충돌 상자 (문·열차·잔해 벽). 임무가 끝나면 _mxFree 가 거둔다
    _xBox(h, tag) { const c = this.s.world.col.addDynamic(h, tag); (this.dynC || (this.dynC = [])).push(c); return c; },
    _mxFree() {
      if (!this.dynC || !this.dynC.length) return;
      const col = this.s.world.col, S = new Set(this.dynC);
      col.dyn = col.dyn.filter((c) => !S.has(c)); this.dynC.length = 0;
    },
    _xPlace(c, p, n, vel) { c.c.copy(p); yawQ(n); c.q.copy(_q); c.qi.copy(_q).invert(); if (vel) c.vel.copy(vel); else c.vel.set(0, 0, 0); },
    // 적 무리를 C 둘레 R m 안에 (실내: 열린 바닥만, 공중은 천장 아래). 무리의 home 은 C
    _xGroup(spec, C, R = 10, home = null) {
      const c = this.combat, w = this.s.world, rnd = this.rr, pick = this.rp, lvl = this.lvl, out = [], H = home || C.clone(), S = this._inState(C);   // S: 조종사 코앞·눈앞에는 나타나지 않게 (strike.js _okSpot · _inbound)
      const INSW = { ship: "drone", carrier: "robot", mech: "robot" }, KND = { tank: ["tank", "lighttank", "missiletank"], robot: ["aa", "sniperbot", "shieldbot", "mortarbot"] };
      for (let i = 0; i < spec.length; i += 2) {
        const kind = this.tight && INSW[spec[i]] ? INSW[spec[i]] : spec[i], n = spec[i + 1];
        for (let j = 0; j < n; j++) {
          let x = C.x + rnd(-R, R), z = C.z + rnd(-R, R);
          if (w.def.land && !w.def.land(x, z)) { x = C.x + rnd(-2, 2); z = C.z + rnd(-2, 2); }
          let a = null;
          if (KND[kind]) {
            const type = kind === "robot" ? rolePick("robot", tierOf(this), this.R()) : pick(KND[kind]), g = this._inGround(this._gs(x, z, Math.max(8, R), 6).clone(), S), gp = S.gp;
            a = c.units.spawn(type, { pos: g, near: true, home: H.clone(), hp: lvl, scale: this._fit(type, 1, g) });
            if (a) this._lift(a.unit.group);
            if (gp) this._inWalk(a, gp);
          } else {
            const p = new V3(x, this._airY(x, z, rnd(8, 16)), z), bk = kind === "drone" ? rolePick("drone", tierOf(this), this.R()) : kind, path = this._inAir(p, S);
            a = c.spawnBot({ kind: bk, team: 1, pos: p, temp: true, hpScale: lvl });
            if (a && a.ai) a.ai.home = H;
            this._inFly(a, path);
          }
          if (a) out.push(a);
        }
      }
      return out;
    },
    _xCnt(n) { return Math.min(9, Math.max(1, Math.round(n * cntK(this)))); },
    _xFloor(x, z) { const sp = this.tight ? this._space(x, z) : null; return sp ? sp.floor : this.s.world.h(x, z); },
    _xP(q) { return q.length > 3 || q[3] ? this._devP(q) : new V3(q[0], q[1], q[2]); },
    // 증원 순번(rf) 하나를 rk 코드로 기록하고 낸다 (방장만 부른다 — 팀원은 같은 코드를 pg.mx 로 받아 같은 무리를 낸다)
    _xRf(code) { if (!this.auth) return; this.mx.rk.push(code); this._reinforce(); },
    _xHomeAll(L, H) { for (const a of L) { if (a.ai) a.ai.home = H; else if (a.unit && a.unit.home && !a.unit.R) a.unit.home.set(H.x, a.unit.home.y, H.z); } return L; },
    // 실내 파괴·연쇄·붕괴 1단계: 약점마다 지키는 무리 + 보호막 (무리를 다 잡으면, 또는 40초 뒤 풀림)
    _xPacks(parts) {
      for (const a of parts) {
        a.pack = this._xGroup(["robot", 1, "drone", this._xCnt(1.4)], a.pos.clone().setY(this._xFloor(a.pos.x, a.pos.z)), 9, a.pos.clone());
        this._push(a.pack);
        const sh = new THREE.Mesh(new THREE.SphereGeometry(4.2, 18, 12), new THREE.MeshBasicMaterial({ color: 0x5ab4ff, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
        sh.position.copy(a.pos); this.s.world.scene.add(sh); this.gfx.push(sh);
        a.shM = sh; a.shielded = true; a.invulnerable = true; a.shT = 0;
      }
    },
    _xPackTick(parts, dt, active = () => true) {
      for (const a of parts) {
        if (!a.alive) { if (a.shM) a.shM.visible = false; continue; }
        if (!a.shielded) continue;
        if (active(a)) a.shT += dt;
        if (!a.pack.some((e) => e.alive) || a.shT > SHIELD_MAX) {
          a.shielded = false; a.invulnerable = false; if (a.shM) a.shM.visible = false;
          this.combat.fx.ring(a.pos, 0x5ab4ff, 9, 0.6);
          if (this.me.alive && a.pos.distanceTo(this.me.pos) < 220) this.s.hud.toast(`${a.name} 보호막 해제`, "#9fd8ff", 1.2, 20);
        } else if (a.shM) { a.invulnerable = true; a.shM.material.opacity = 0.16 + 0.05 * Math.sin(this.s.time * 3); }
      }
    },
    _xShieldLeft(a) { return a && a.shielded ? a.pack.filter((e) => e.alive).length : 0; },

    _setupX(k) {
      const d = this.st.dev || {}, op = this.op.k || this.op.n;
      const mx = (this.mx = { k, xk: true, t: 0, tmax: (d.tmax || TMAX[k]) + Math.round(op * 10), fb: false, done: false, n: 1, rk: [], rfT: 18, pts: this._devPts() });
      this.rfN = 0; this.cp = 0;
      if (isO(k)) this._oSetup(k, mx, d);
      else if (k === "breach") this._setupBreach(mx, d);
      else if (k === "collapse") this._setupCollapse(mx, d);
      else this._setupTrain(mx, d);
    },
    _xTick(dt) {
      const mx = this.mx;
      mx.t += dt;
      if (isO(mx.k)) return this._oTick(dt, mx);
      if (mx.k === "breach") return this._breachTick(dt, mx);
      if (mx.k === "collapse") return this._collapseTick(dt, mx);
      return this._trainTick(dt, mx);
    },
    // 증원 순번 k (strike.js _reinforce → 같은 씨앗): 코드대로 무리를 낸다
    _xWave(k) {
      const mx = this.mx, code = mx.rk[k] !== undefined ? mx.rk[k] : 0, cnt = (n) => this._xCnt(n);
      if (isO(mx.k)) return this._oWave(code);
      if (mx.k === "breach") {
        const D = mx.doors;
        if (code >= 1 && code <= D.length) {   // 문 code 가 열렸다 → 그 뒤 방에 새 무리 (마지막은 코어 방)
          const dr = D[code - 1], last = code === D.length, C = dr.room;
          const spec = last ? ["tank", 1, "robot", 1, "drone", cnt(2)] : this.rp([["robot", 1, "drone", cnt(2)], ["tank", 1, "drone", cnt(2)], ["robot", cnt(1), "drone", cnt(1), "ace", 1]]);
          const L = this._xGroup(spec, C, this.tight ? 8 : 14); this._push(L);
          if (!last && D[code]) D[code].grp = L; else mx.coreGrp = L;
          return;
        }
        const C = mx.di < D.length ? mx.roomC(mx.di) : mx.coreP;   // 0: 지금 방 둘레로 증원 / 100: 개방 사수 증원
        this._push(this._xGroup(code === 100 ? ["drone", cnt(2), "robot", 1] : ["drone", cnt(2)], C, this.tight ? 9 : 16));
        this.s.hud.toast(code === 100 ? "적이 문 앞으로 몰려온다 — 버텨라" : "적 증원 접근", "#ff8a3a", 1.4, 22);
        return;
      }
      if (mx.k === "collapse") {
        if (code === 21 || code === 22) {   // 탈출로 매복: 길의 40% · 75% 지점에 포탑 하나 + 드론
          const s = mx.pl.L * (code === 21 ? 0.4 : 0.75), p = plAt(mx.pl, s, new V3(), _d), side = new V3(-_d.z, 0, _d.x);
          const q = p.clone().addScaledVector(side, this.tight ? 6 : 14), t = this.combat.spawnTurret(q.x, q.z, 1, { name: "매복 포탑", hp: Math.round(130 * this.lvl), range: 70 });
          this._push([t]); this._push(this._xGroup(["drone", cnt(2)], p, 6, p.clone()));
          return;
        }
        const C = mx.ph === 2 ? plAt(mx.pl, Math.min(mx.pl.L, mx.fs + 70), new V3()) : this.target;
        this._push(this._xGroup(["drone", cnt(2)], C, this.tight ? 8 : 16));
        this.s.hud.toast("적 증원 접근", "#ff8a3a", 1.4, 22);
        return;
      }
      // train: 31 = 종점 수비대 (포탑 둘 + 로봇 + 드론), 0 = 열차 호위 드론
      if (code === 31) {
        const E = mx.endP, dir = mx.endDir, side = new V3(-dir.z, 0, dir.x);
        for (const s of [-1, 1]) { const q = E.clone().addScaledVector(side, s * (this.tight ? 7 : 16)).addScaledVector(dir, -10); const t = this.combat.spawnTurret(q.x, q.z, 1, { name: "종점 포탑", hp: Math.round(170 * this.lvl), range: 85 }); this._push([t]); }
        this._push(this._xGroup(["robot", 1, "drone", cnt(3)], E.clone().addScaledVector(dir, -20), this.tight ? 8 : 16, E.clone()));
        return;
      }
      this._push(this._xGroup(["drone", cnt(2)], mx.home, this.tight ? 6 : 14, mx.home));
      this.s.hud.toast("열차 호위 드론 접근", "#ff8a3a", 1.4, 22);
    },

    // ───────── 방화문 돌파 ─────────
    _setupBreach(mx, d) {
      const w = this.s.world, M = MT_X.breach, hpP = Math.round(150 * this.lvl);
      mx.doors = (d.doors || []).map((o, i) => {
        const fx = o.p[0], fz = o.p[1], f = o.y !== undefined ? o.y : this._xFloor(fx, fz), pnl = this._xP(o.panel);
        const n = new V3(fx - pnl.x, 0, fz - pnl.z); if (o.n) n.set(o.n[0], 0, o.n[1]); n.normalize();   // 지나가는 방향 (제어반 쪽 → 문 너머)
        const g = new THREE.Group(); g.position.set(fx, f, fz); yawQ(n); g.quaternion.copy(_q);
        const slab = new THREE.Group(), body = new THREE.Mesh(new THREE.BoxGeometry(o.w + 1, o.h + 0.6, 1.2), lam(0x3c424c, 0x0a0c10));
        slab.add(body);
        for (const k of [0.28, 0.72]) { const st = new THREE.Mesh(new THREE.BoxGeometry(o.w + 1.02, 0.5, 1.26), glowMat(0xffb030, 0.85)); st.position.y = (k - 0.5) * o.h; slab.add(st); }
        const bar = new THREE.Mesh(new THREE.BoxGeometry(o.w * 0.6, 0.7, 1.32), glowMat(M.col, 0.9)); bar.position.y = -o.h * 0.5 + 2; bar.scale.x = 0.001; slab.add(bar);
        const num = new THREE.Mesh(new THREE.BoxGeometry(1.4 + i * 1.6, 1.4, 1.34), glowMat(0xffffff, 0.8)); num.position.y = o.h * 0.5 - 2; slab.add(num);   // 문 번호 칸 (넓이로 1~4)
        slab.position.y = o.h / 2; g.add(slab);
        const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.7, 10, 8), new THREE.MeshBasicMaterial({ color: 0xff3a3a, fog: false })); lamp.position.set(0, Math.min(o.h - 1, o.h * 0.5 + 3), -1); slab.add(lamp);
        for (const s of [-1, 1]) { const post = new THREE.Mesh(new THREE.BoxGeometry(1, o.h, 2), lam(0x2a2e36)); post.position.set(s * (o.w / 2 + 0.2), o.h / 2, 0); g.add(post); }
        w.scene.add(g); this.gfx.push(g);
        const c = this._xBox(new V3(o.w / 2 + 0.5, o.h / 2 + 0.3, 0.7), "door");
        const dr = { i, o, n, f, g, slab, bar, lamp, c, open: 0, st: "shut", how: o.how || "destroy", prog: 0, p: new V3(fx, f, fz), pnl, room: new V3(o.room[0], 0, o.room[1]), grp: null, actT: 0, on: false };
        dr.room.y = this._xFloor(dr.room.x, dr.room.z);
        this._xPlace(c, _a.set(fx, f + o.h / 2, fz), n);
        if (dr.how === "destroy") { dr.panel = this._wpActor(pnl, `방화문 ${i + 1} 제어반`, hpP, M.col); dr.panel.wi = i; dr.panel.invulnerable = true; this._push([dr.panel]); dr.panel.core.scale.setScalar(0.7); dr.panel.ring.scale.setScalar(0.7); dr.panel.ring2.scale.setScalar(0.7); }
        else dr.orb = this._orb(pnl, dr.how === "hold" ? 0x5affc8 : 0xffd24a, dr.how === "hold" ? 5 : 7);
        return dr;
      });
      mx.n = mx.doors.length; mx.di = 0;
      const r0 = d.room0 ? new V3(d.room0[0], 0, d.room0[1]) : mx.doors[0].pnl.clone();
      r0.y = this._xFloor(r0.x, r0.z);
      mx.roomC = (i) => (i === 0 ? r0 : mx.doors[i - 1].room);
      // 안쪽 목표: 코어 (마지막 문이 열릴 때까지 보호막)
      const cp = this._xP(d.core);
      const core = this.combat.spawnCore(cp.x, cp.z, 1, { name: d.coreN || "방어 코어", hp: Math.round((this.tight ? 1300 : 1100) * this.lvl) });
      core.name = d.coreN || "방어 코어"; core.invulnerable = true; core.xcore = true; mx.core = core; mx.coreP = core.pos.clone();
      const sh = new THREE.Mesh(new THREE.SphereGeometry(7, 22, 14), new THREE.MeshBasicMaterial({ color: 0x5ab4ff, transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
      sh.position.copy(core.pos); w.scene.add(sh); this.gfx.push(sh); mx.coreSh = sh;
      this._push([core]);
      // 첫 방 무리 (문 1 앞)
      mx.doors[0].grp = this._xGroup(["robot", 1, "drone", this._xCnt(2)], r0, this.tight ? 8 : 14); this._push(mx.doors[0].grp);
      mx.doors[0].on = true; mx.rfT = 24; mx.trapT = 0;
      this._say([`${d.n || "방화문"} ${mx.n}개가 길을 막았다. 하나씩 열고 들어가라.`, "문마다 여는 법이 다르다. 제어반을 부수거나, 해킹하거나, 열리는 동안 버텨라."], 0.3);
    },
    _breachOpen(i) {
      const mx = this.mx, dr = mx.doors[i];
      if (!dr || dr.st !== "shut") return;
      dr.st = "opening"; dr.bar.scale.x = 1; dr.lamp.material.color.set(0x3aff7a);
      if (dr.orb) dr.orb.visible = false;
      if (dr.panel && dr.panel.alive) { dr.panel.invulnerable = false; dr.panel.remoteKill = true; this.combat.kill(dr.panel, null); }
      mx.di = Math.max(mx.di, i + 1);
      this.s.game.sound.play("lap"); this.combat.fx.ring(dr.p.clone().setY(dr.f + 3), 0x5ac8ff, dr.o.w * 0.7, 0.8);
      const last = i === mx.n - 1;
      this.s.hud.toast(last ? `방화문 ${i + 1}/${mx.n} 열림 — 안쪽 ${mx.core.name}을 부숴라!` : `방화문 ${i + 1}/${mx.n} 열림 — 다음 방을 쓸어라`, MT_X.breach.css, 2, 24);
      if (last) { mx.core.invulnerable = false; mx.core.bossBar = { name: mx.core.name, mid: true }; if (mx.coreSh) mx.coreSh.visible = false; this._say(["마지막 문이 열렸다. 코어 보호막이 내려갔다, 부숴라."], 0.2); }
      else { const nx = mx.doors[i + 1]; nx.on = true; nx.actT = 0; }
      this._xRf(i + 1);
    },
    _breachTick(dt, mx) {
      const me = this.me, D = mx.doors, t = this.s.time;
      // 문 움직임 (모두 제 화면에서): 2.5초 동안 위로 올라간다. 다 열리면 충돌 상자를 끈다
      for (const dr of D) {
        if (dr.st === "opening") {
          const o0 = dr.open; dr.open = Math.min(1, dr.open + dt / 2.5);
          const up = dr.open * (dr.o.h + 1);
          dr.slab.position.y = dr.o.h / 2 + up;
          if (dr.open >= 1) { dr.st = "open"; dr.c.off = true; }
          else this._xPlace(dr.c, _a.set(dr.p.x, dr.f + dr.o.h / 2 + up, dr.p.z), dr.n, _b.set(0, ((dr.open - o0) * (dr.o.h + 1)) / Math.max(dt, 1e-3), 0));
        }
        if (dr.orb && dr.orb.visible) dr.orb.userData.ring.rotation.z += dt * (dr.on ? 1.6 : 0.3);
        if (dr.panel && dr.panel.alive) { dr.panel.core.rotation.y += dt * 1.4; dr.panel.ring.rotation.z += dt * 0.8; }
      }
      const cur = D[mx.di];
      if (cur) {
        cur.actT += dt;
        if (cur.how === "destroy") {
          const pn = cur.panel, guarded = cur.grp && cur.grp.some((e) => e.alive) && cur.actT < SHIELD_MAX;
          if (pn.alive) { pn.invulnerable = guarded; pn.ring.visible = !guarded; pn.core.scale.setScalar(guarded ? 0.55 : 0.75 + 0.06 * Math.sin(t * 5)); }
          if (this.auth && !pn.alive) this._breachOpen(mx.di);
        } else if (cur.how === "hold") {
          if (this.auth) {
            const near = this._xAnyNear(cur.pnl, HACK_R, 10);
            cur.prog = near ? Math.min(HACK_T, cur.prog + dt) : Math.max(0, cur.prog - dt * 0.5);
            if (near && !cur.half && cur.prog > HACK_T / 2) { cur.half = true; this._xRf(0); }
            if (cur.prog >= HACK_T) this._breachOpen(mx.di);
          }
          cur.bar.scale.x = Math.max(0.001, cur.prog / HACK_T);
        } else {   // guard: 문 앞 40m 안에 들어서면 문이 스스로 열리기 시작 — 버텨라
          if (this.auth) {
            if (!cur.go && this._xAnyNear(cur.p, GUARD_R, 60)) { cur.go = true; this._xRf(100); this._say(["문 개방 장치 가동. 열릴 때까지 문 앞을 지켜라."], 0.1); }
            if (cur.go) { const p0 = cur.prog; cur.prog = Math.min(GUARD_T, cur.prog + dt); if (p0 < GUARD_T * 0.55 && cur.prog >= GUARD_T * 0.55) this._xRf(100); }
            if (cur.prog >= GUARD_T) this._breachOpen(mx.di);
          }
          cur.bar.scale.x = Math.max(0.001, cur.prog / GUARD_T);
        }
      }
      if (mx.coreSh && mx.coreSh.visible) mx.coreSh.material.opacity = 0.14 + 0.05 * Math.sin(t * 3);
      // 갇힘 방지 (실내): 닫힌 두 문 사이 구획에 2.5초 넘게 있으면 앞 문 바깥으로
      if (this.tight && cur && me.alive && !this.out) {
        const nx = D[mx.di + 1], side = _a.copy(me.pos).sub(cur.p).dot(cur.n);
        let trapped = false;
        if (nx && nx.st === "shut" && side > 1.5) {
          const ax = nx.p.x - cur.p.x, az = nx.p.z - cur.p.z, l2 = ax * ax + az * az || 1, u = ((me.pos.x - cur.p.x) * ax + (me.pos.z - cur.p.z) * az) / l2;
          const lat = Math.abs((me.pos.x - cur.p.x) * az - (me.pos.z - cur.p.z) * ax) / Math.sqrt(l2);
          trapped = u > 0 && u < 1 && lat < Math.max(cur.o.w, nx.o.w) / 2 + 3;
        }
        mx.trapT = trapped ? mx.trapT + dt : 0;
        if (mx.trapT > 2.5) {
          mx.trapT = 0;
          const q = cur.p.clone().addScaledVector(cur.n, -12); q.y = cur.f + 6;
          const B = this.s.player.body; B.pos.copy(q); B.vel.set(0, 0, 0);
          this.s.hud.toast("닫힌 방화문 사이에 갇혀 문 앞으로 옮겼다", "#9fd8ff", 1.8, 22);
        }
      }
      if (this.auth && (mx.rfT -= dt) <= 0) { mx.rfT = 24; this._xRf(0); }
      if (mx.t > mx.tmax && !mx.fb && this.auth) {
        mx.fb = true; this._say(["시간이 없다. 공병대가 문을 날리고 지원 폭격으로 코어를 친다."]);
        for (let i = mx.di; i < mx.n; i++) this._breachOpen(i);
        if (mx.core.alive) { mx.core.invulnerable = false; this.combat.kill(mx.core, null); }
      }
      if (this.auth && !mx.core.alive) this._devDone();
    },
    // 누가(나·팀원) p 둘레 수평 R · 높이 H 안에 있나
    _xAnyNear(p, R, H) {
      const me = this.me, ok = (q) => Math.hypot(q.x - p.x, q.z - p.z) < R && Math.abs(q.y - p.y) < H;
      if (me.alive && !this.out && ok(me.pos)) return true;
      if (this.co && this.ng.online) for (const q of this.ng.players()) if (!q.me && q.actor && q.actor.alive !== false && !this.ng.field(q.id, "out") && ok(q.actor.pos)) return true;
      return false;
    },
    _breachHud(mx) {
      const cur = mx.doors[mx.di], rest = Math.max(0, Math.ceil(mx.tmax - mx.t)), tl = rest < 60 && !mx.fb ? ` · 지원까지 ${rest}초` : "";
      if (!cur) return { sub: `방화문 ${mx.n}/${mx.n} 열림 · ${mx.core.name} 파괴${tl}`, bar: 1, hint: mx.core.alive ? `${mx.core.name}을 부숴라` : "" };
      let hint = "", part = 0;
      if (cur.how === "destroy") { const g = cur.grp ? cur.grp.filter((e) => e.alive).length : 0; hint = cur.panel.invulnerable ? `제어반 보호막 — 이 방의 적 ${g}기를 먼저 (${Math.max(0, Math.ceil(SHIELD_MAX - cur.actT))}초 뒤 저절로)` : `방화문 ${mx.di + 1} 제어반을 부숴라`; }
      else if (cur.how === "hold") { part = cur.prog / HACK_T; hint = `제어반 해킹 ${Math.floor(part * 100)}% — 곁 ${HACK_R}m 안에 머물러라`; }
      else { part = cur.prog / GUARD_T; hint = cur.go ? `문 여는 중 ${Math.ceil(GUARD_T - cur.prog)}초 — 문 앞을 지켜라` : `방화문 ${mx.di + 1} 앞 ${GUARD_R}m 안으로 — 개방 장치가 돈다`; }
      return { sub: `방화문 ${mx.di}/${mx.n} 열림 · 문 ${mx.di + 1}: ${{ destroy: "제어반 파괴", hold: "해킹", guard: "개방 사수" }[cur.how]}${tl}`, bar: (mx.di + part) / (mx.n + 1), hint };
    },
    _breachObj(o, mx) {
      const cur = mx.doors[mx.di];
      if (!cur) { o.pos = mx.core.pos; o.label = mx.core.name; return o; }
      if (cur.how === "destroy" && cur.panel.invulnerable && cur.grp) {
        let b = null, bd = 1e9; for (const a of cur.grp) if (a.alive) { const q = a.pos.distanceTo(this.me.pos); if (q < bd) { bd = q; b = a; } }
        if (b) { o.pos = b.pos; o.label = `${b.name} (제어반 보호막)`; o.color = "#ff6a5a"; return o; }
      }
      o.pos = cur.how === "guard" ? cur.p.clone().setY(cur.f + 4) : cur.pnl; o.label = `방화문 ${mx.di + 1}/${mx.n} · ${{ destroy: "제어반", hold: "해킹", guard: "개방 사수" }[cur.how]}`;
      return o;
    },

    // ───────── 붕괴 터널 탈출 ─────────
    _setupCollapse(mx, d) {
      const w = this.s.world, M = MT_X.collapse, pts = mx.pts, hp = Math.round(200 * this.lvl);
      mx.ph = 1; mx.caught = 0; mx.cpi = -1; mx.fs = -FRONT.back; mx.fw = FRONT.wait; mx.fv = 0; mx.ft = 0; mx.cd = 0; mx.rfT = 20;
      mx.parts = pts.map((p, i) => { const a = this._wpActor(p, `${d.n || "표적"}${pts.length > 1 ? ` ${i + 1}` : ""}`, hp, M.col); a.wi = i; return a; });
      mx.n = mx.parts.length;
      this._push(mx.parts);
      for (let i = 0; i < Math.min(2, pts.length); i++) { const p = pts[i]; const t = this.combat.spawnTurret(p.x + (i ? -10 : 10), p.z + 8, 1, { name: "방어 포탑", hp: Math.round(130 * this.lvl), range: 75 }); this._push([t]); }
      if (this.tight) this._xPacks(mx.parts); else this._push(this._group(["robot", 1, "drone", this._xCnt(3)], this.target, 0, 45));
      const yOf = (x, z) => this._xFloor(x, z) + (d.ry || 7);
      mx.pl = poly(d.route, yOf);
      mx.cpS = (d.cps || []).map((i) => mx.pl.S[Math.min(i, mx.pl.S.length - 1)]);
      mx.exit = mx.pl.P[mx.pl.P.length - 1].clone();
      // 잔해 벽: 2단계에서 나타나 길을 막는다 (부숴야 지나감). 목록 번호가 모두 같게 지금 만들어 둔다
      mx.bars = (d.bars || []).map((b, i) => {
        const n = new V3(b.n[0], 0, b.n[1]).normalize(), f = b.y !== undefined ? b.y : this._xFloor(b.p[0], b.p[1]), g = new THREE.Group();
        g.position.set(b.p[0], f, b.p[1]); yawQ(n); g.quaternion.copy(_q);
        const R = this.R, rock = lam(0x6a6052), dark = lam(0x4a443c);
        for (let k = 0; k < 14; k++) {
          const s = 2 + R() * 3.4, m = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), k % 3 ? rock : dark);
          m.position.set((R() - 0.5) * b.w, Math.min(b.h - 1, s * 0.6 + R() * b.h * 0.85), (R() - 0.5) * 2.4); m.rotation.set(R() * 3, R() * 3, R() * 3); g.add(m);
        }
        const fill = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, 1.6), dark); fill.position.y = b.h / 2; g.add(fill);
        const mark = new THREE.Mesh(new THREE.OctahedronGeometry(1.2), glowMat(0xff8a3a)); mark.position.set(0, b.h * 0.45, -1.4); g.add(mark);
        g.visible = false; w.scene.add(g); this.gfx.push(g);
        const a = this.combat.addProp(g, { name: `잔해 벽 ${i + 1}`, team: 1, radius: 5, hp: Math.round(240 * this.lvl), maxHp: Math.round(240 * this.lvl) });
        a.pos.set(b.p[0], f + b.h * 0.45, b.p[1]).addScaledVector(n, -1); a.targetable = false; a.invulnerable = true; a.bar = true;
        const c = this._xBox(new V3(b.w / 2 + 0.5, b.h / 2 + 0.4, 1.4), "rubble"); this._xPlace(c, _a.set(b.p[0], f + b.h / 2, b.p[1]), n); c.off = true; c.owner = a; a.collider = c;
        this._push([a]);
        return a;
      });
      this._say([`${d.n || "표적"}을 부수면 이 구간이 무너진다.`, `부수는 즉시 ${d.exitN || "출구"} 쪽으로 빠져나와라. 붕괴보다 빨리.`], 0.3);
    },
    _collapseStart(mx) {
      const w = this.s.world, d = this.st.dev || {};
      mx.ph = 2; mx.fs = -FRONT.back; mx.fw = FRONT.wait; mx.ft = 0;
      for (const a of mx.bars) if (a.alive) { a.model.visible = true; a.targetable = true; a.invulnerable = false; a.collider.off = false; }
      // 먼지 벽 + 돌무더기 + 떨어지는 잔해 (부드럽게, 번쩍임 없음)
      const g = new THREE.Group(), dust = new THREE.MeshBasicMaterial({ color: 0x8a7a66, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide, fog: true });
      const W = this.tight ? 34 : 60, H = this.tight ? 30 : 40;
      const wall = new THREE.Mesh(new THREE.PlaneGeometry(W, H), dust); wall.position.y = H / 2 - 4; g.add(wall);
      const wall2 = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ color: 0x5a5046, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide })); wall2.position.set(0, H / 2 - 4, -5); g.add(wall2);
      const haze = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ color: 0xa89880, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide })); haze.position.set(0, H / 2 - 4, 6); g.add(haze);
      w.scene.add(g); this.gfx.push(g); mx.fg = g; mx.haze = haze;
      const rockG = new THREE.DodecahedronGeometry(1, 0), rockM = lam(0x6a6052);
      const fall = new THREE.InstancedMesh(rockG, rockM, 18); fall.frustumCulled = false; w.scene.add(fall); this.gfx.push(fall);
      mx.fall = { m: fall, it: [...Array(18)].map((_, i) => ({ s: -99, y: 0, v: 0, x: 0, sz: 0.6 + (i % 5) * 0.35, t: i * 0.11 })) };
      const pile = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), lam(0x564c42), 60); pile.count = 0; pile.frustumCulled = false; w.scene.add(pile); this.gfx.push(pile);
      mx.pile = { m: pile, next: 0 };
      mx.rumT = 0;
      // 출구 · 중간 지점 표시
      this._pillar(mx.exit.clone().setY(mx.exit.y - (d.ry || 7)), 0x5aff7a, false);
      mx.cpM = mx.cpS.map((s) => this._orb(plAt(mx.pl, s, new V3()), 0x5aff7a, this.tight ? 6 : 10));
      this.s.game.sound.play("rumble"); this.s.game.sound.play("warn");
      this.s.hud.toast("⚠ 터널이 무너진다 — 출구로!", MT_X.collapse.css, 2.6, 28);
      this._say([`붕괴가 시작됐다. ${d.exitN || "출구"}까지 쉬지 말고 날아라.`, "잔해 벽은 부숴서 뚫어라. 붕괴에 잡히면 크게 다친다."], 0.1);
      if (this.auth) { this._xRf(21); this._xRf(22); }
    },
    _collapseTick(dt, mx) {
      const me = this.me, w = this.s.world, t = this.s.time;
      if (mx.ph === 1) {
        for (const a of mx.parts) if (a.alive) { a.core.rotation.y += dt * 1.4; a.ring.rotation.z += dt * 0.8; a.ring2.rotation.y += dt * 0.6; }
        if (this.tight) this._xPackTick(mx.parts, dt, (a) => a.pos.distanceTo(me.pos) < 90);
        if (this.auth && (mx.rfT -= dt) <= 0) { mx.rfT = 20; this._xRf(0); }
        if (!mx.parts.some((a) => a.alive)) this._collapseStart(mx);
        else if (mx.t > mx.tmax && !mx.fb && this.auth) { mx.fb = true; this._say(["시간이 없다. 구조대가 다른 길로 데리러 간다. 구역을 비워라."]); this._devDone(); }
        return;
      }
      // 전선 (방장이 움직이고, 팀원은 받은 값으로 따라간다)
      if (this.auth) {
        if (mx.fw > 0) mx.fw -= dt;
        else { mx.ft += dt; mx.fv = FRONT.v0 + (FRONT.v1 - FRONT.v0) * Math.min(1, mx.ft / FRONT.ramp); mx.fs = Math.min(mx.pl.L - 4, mx.fs + mx.fv * dt); }
      } else if (mx.fw <= 0) mx.fs = Math.min(mx.pl.L - 4, mx.fs + mx.fv * dt);
      const F = plAt(mx.pl, mx.fs, _a, _d), fy = this._xFloor(F.x, F.z);
      mx.fg.position.set(F.x, fy, F.z); yawQ(_d); mx.fg.quaternion.copy(_q);
      mx.haze.material.opacity = 0.18 + 0.06 * Math.sin(t * 1.3);
      // 떨어지는 잔해: 전선 앞 0~14m 천장에서
      const fl = mx.fall, sp = this.tight ? this._space(F.x, F.z) : null, ceil = sp ? sp.ceil - 1 : fy + 30, m4 = _m4;
      fl.it.forEach((r, i) => {
        r.t -= dt;
        if (r.t <= 0 && (r.s < -50 || r.y < r.fy)) { r.s = mx.fs + Math.random() * 14; r.x = (Math.random() - 0.5) * (this.tight ? 18 : 30); r.y = ceil; r.v = 0; r.t = 0.2 + Math.random() * 0.8; }
        if (r.s > -50) { r.v += 22 * dt; r.y -= r.v * dt; }
        const p = plAt(mx.pl, r.s, _b, _c), side = _c.set(-_c.z, 0, _c.x);
        r.fy = this._xFloor(p.x, p.z) - 1;
        m4.compose(_b.set(p.x + side.x * r.x, Math.max(r.fy, r.y), p.z + side.z * r.x), _q.setFromAxisAngle(_up, i + t), _c.setScalar(r.sz));
        fl.m.setMatrixAt(i, m4);
      });
      fl.m.instanceMatrix.needsUpdate = true;
      // 전선 뒤 돌무더기 (8m 마다)
      const pl = mx.pile;
      while (pl.next < 60 && pl.next * 8 - FRONT.back + 6 < mx.fs) {
        const s = pl.next * 8 - FRONT.back, p = plAt(mx.pl, s, _b, _c), side = new V3(-_c.z, 0, _c.x), k = pl.next, j = (k * 37) % 11 - 5;
        m4.compose(_b.set(p.x + side.x * j, this._xFloor(p.x, p.z) + 1.5, p.z + side.z * j), _q.setFromAxisAngle(_up, k), _c.set(5 + (k % 3), 3 + (k % 4), 5));
        pl.m.setMatrixAt(k, m4); pl.next++; pl.m.count = pl.next; pl.m.instanceMatrix.needsUpdate = true;
      }
      if ((mx.rumT -= dt) <= 0 && mx.fw <= 0) { mx.rumT = 1.6; this.s.game.sound.playAt("rumble", F, this.s.camera, 0.5, 1, 220); }
      // 나: 중간 지점 · 붙잡힘
      mx.cd = Math.max(0, mx.cd - dt);
      if (me.alive && !this.out) {
        const pr = plProj(mx.pl, me.pos.x, me.pos.z);
        mx.sMe = pr.s; mx.dMe = pr.d;
        for (let i = mx.cpi + 1; i < mx.cpS.length; i++) if (pr.s >= mx.cpS[i] && pr.d < FRONT.side) { mx.cpi = i; this.s.hud.toast(`중간 지점 ${i + 1}/${mx.cpS.length} 통과`, "#5aff7a", 1.4, 22); if (mx.cpM[i]) mx.cpM[i].visible = false; }
        if (pr.d < FRONT.side && pr.s - mx.fs < 2 && mx.cd <= 0 && mx.fw <= 0) this._collapseCaught(mx);
      }
      if (this.auth && (mx.rfT -= dt) <= 0) { mx.rfT = 22; this._xRf(0); }
      // 출구: 누구든 닿으면 확보
      if (this.auth && this._xAnyNear(mx.exit, FRONT.exitR, 16)) this._devDone();
      else if (mx.t > mx.tmax && !mx.fb && this.auth) { mx.fb = true; this._say(["구조대가 출구 쪽 잔해를 걷어 냈다. 모두 빠져나왔다."]); this._devDone(); }
    },
    _collapseCaught(mx) {
      const me = this.me, B = this.s.player.body;
      mx.caught++; mx.cd = 3;
      me.hp = Math.max(me.maxHp * 0.12, me.hp - me.maxHp * FRONT.dmg); me.hurtAt = this.s.time;
      let s = mx.cpi >= 0 ? mx.cpS[mx.cpi] : -1;
      if (s < mx.fs + FRONT.safe) s = Math.min(mx.pl.L - 8, mx.fs + FRONT.ahead);
      const p = plAt(mx.pl, s, new V3());
      B.pos.copy(p); B.vel.set(0, 0, 0);
      this.s.game.sound.play("hurt");
      this.s.hud.toast(mx.cpi >= 0 && s === mx.cpS[mx.cpi] ? "붕괴에 휩쓸렸다! 마지막 중간 지점으로" : "붕괴에 휩쓸렸다! 잔해 너머로 겨우 빠져나왔다", "#ff8a5a", 2, 24);
    },
    // 격추되면 다시 나오는 자리 (strike.js _spawn): 2단계면 전선 앞 중간 지점
    _xSpawn() {
      const mx = this.mx;
      if (!mx || mx.k !== "collapse" || mx.ph !== 2 || mx.done) return null;
      let s = mx.cpi >= 0 ? mx.cpS[mx.cpi] : -1;
      if (s < mx.fs + FRONT.safe) s = Math.min(mx.pl.L - 8, mx.fs + FRONT.ahead);
      const p = plAt(mx.pl, s, new V3(), _d);
      return { pos: p, yaw: Math.atan2(-_d.x, -_d.z) };
    },
    _collapseHud(mx) {
      const rest = Math.max(0, Math.ceil(mx.tmax - mx.t)), tl = rest < 60 && !mx.fb ? ` · 지원까지 ${rest}초` : "", d = this.st.dev || {};
      if (mx.ph === 1) {
        const n = mx.parts.filter((a) => a.alive).length, near = mx.parts.filter((a) => a.alive).sort((x, y) => x.pos.distanceTo(this.me.pos) - y.pos.distanceTo(this.me.pos))[0];
        return { sub: `${d.n || "표적"} ${mx.n - n}/${mx.n} 파괴 · 다 부수면 붕괴 시작${tl}`, bar: (mx.n - n) / mx.n, hint: near && near.shielded ? `${near.name} 보호막 — 지키는 적 ${this._xShieldLeft(near)}기를 먼저` : "" };
      }
      const sMe = mx.sMe !== undefined ? mx.sMe : 0, toExit = Math.max(0, Math.round(mx.pl.L - sMe)), gap = Math.round(sMe - mx.fs);
      return { sub: `탈출! ${d.exitN || "출구"}까지 ${toExit}m · 붕괴 ${mx.fw > 0 ? `${Math.ceil(mx.fw)}초 뒤 시작` : `${Math.max(0, gap)}m 뒤`}${mx.caught ? ` · 휩쓸림 ${mx.caught}` : ""}${tl}`, bar: Math.max(0, Math.min(1, sMe / mx.pl.L)), warn: gap < 25 && mx.fw <= 0, hint: gap < 25 && mx.fw <= 0 ? "⚠ 붕괴가 바로 뒤에 — 속도를 내라" : mx.bars.some((a) => a.alive && a.pos.distanceTo(this.me.pos) < 60) ? "잔해 벽을 부숴서 뚫어라" : `중간 지점 ${mx.cpi + 1}/${mx.cpS.length}` };
    },
    _collapseObj(o, mx) {
      const me = this.me;
      if (mx.ph === 1) {
        let b = null, bd = 1e9; for (const a of mx.parts) if (a.alive) { const q = a.pos.distanceTo(me.pos); if (q < bd) { bd = q; b = a; } }
        if (b && b.shielded) { let e = null, ed = 1e9; for (const x of b.pack) if (x.alive) { const q = x.pos.distanceTo(me.pos); if (q < ed) { ed = q; e = x; } } if (e) { o.pos = e.pos; o.label = `${e.name} (보호막)`; o.color = "#ff6a5a"; return o; } }
        if (b) { o.pos = b.pos; o.label = b.name; return o; }
        return null;
      }
      const bar = mx.bars.find((a) => a.alive && plProj(mx.pl, a.pos.x, a.pos.z).s > (mx.sMe || 0) - 4 && plProj(mx.pl, a.pos.x, a.pos.z).s < (mx.sMe || 0) + 60);
      if (bar) { o.pos = bar.pos; o.label = bar.name; o.color = "#ff8a3a"; return o; }
      const s = Math.min(mx.pl.L, (mx.sMe || 0) + 35);
      o.pos = s >= mx.pl.L - 1 ? mx.exit : plAt(mx.pl, s, new V3()); o.label = `${(this.st.dev && this.st.dev.exitN) || "출구"} ${Math.max(0, Math.round(mx.pl.L - (mx.sMe || 0)))}m`; o.color = "#5aff7a";
      return o;
    },

    // ───────── 장갑 열차 추격 ─────────
    _setupTrain(mx, d) {
      const w = this.s.world, nCar = Math.max(4, Math.min(6, d.cars || 5)), tur = new Set(d.tur || [2, 4]), lvl = this.lvl;
      const ty = d.ty, yOf = (x, z) => (ty !== undefined ? ty : this._xFloor(x, z));
      mx.pl = poly(d.track, yOf);
      mx.V = d.v || (this.tight ? 4.2 : 3.6); mx.v = 0; mx.end = false; mx.home = new V3();
      const lens = [LOCO_L].concat(Array(nCar).fill(CAR_L)), off = []; let acc = 0;
      for (const L of lens) { off.push(acc + L / 2); acc += L + CAR_GAP; }
      mx.s = d.s0 !== undefined ? d.s0 : acc;   // 머리(기관차 앞) 위치 — 기본은 꼬리가 선로 시작점에
      mx.sEnd = mx.pl.L - 2;
      mx.endP = mx.pl.P[mx.pl.P.length - 1].clone(); mx.endDir = mx.pl.P[mx.pl.P.length - 1].clone().sub(mx.pl.P[mx.pl.P.length - 2]).setY(0).normalize();
      const body = lam(0x2c3038, 0x07080a), armor = lam(0x3a3f48, 0x08090c), dark = lam(0x16181c);
      mx.cars = lens.map((L, i) => {
        const loco = i === 0, isT = !loco && tur.has(i), g = new THREE.Group();
        const hull = new THREE.Mesh(new THREE.BoxGeometry(3.4, loco ? 4.2 : 3.2, L - 0.4), loco ? armor : body); hull.position.y = 1.2 + (loco ? 2.1 : 1.6); g.add(hull);
        const under = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.9, L - 1.6), dark); under.position.y = 0.75; g.add(under);
        for (const s of [-1, 1]) for (const e of [-1, 1]) { const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.4, 10), dark); wh.rotation.z = Math.PI / 2; wh.position.set(s * 1.35, 0.55, e * (L / 2 - 2.2)); g.add(wh); }
        const strip = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.35, L - 1), glowMat(0xff3a4a, 0.8)); strip.position.y = loco ? 3.4 : 2.6; g.add(strip);
        if (loco) {
          const cab = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.8, 4.2), armor); cab.position.set(0, 6.2, -L / 2 + 3.4); g.add(cab);
          const plow = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.2, 1.4), dark); plow.position.set(0, 0.7, L / 2 - 0.2); plow.rotation.x = -0.5; g.add(plow);
          for (const s of [-1, 1]) { const hl = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.4, 0.1), glowMat(0xfff0c8)); hl.position.set(s * 1.1, 2.4, L / 2 - 0.15); g.add(hl); }
        } else if (!isT) { const crate = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.6, L - 3), lam(0x3a4a34)); crate.position.y = 5.0; g.add(crate); }
        let head = null;
        if (isT) {
          head = new THREE.Group(); head.position.y = 5.2; g.add(head);
          const base = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.5, 0.8, 10), armor); head.add(base);
          const box = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.0, 2.2), armor); box.position.y = 0.8; head.add(box);
          for (const sx of [-0.45, 0.45]) { const br = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 2.2, 8), dark); br.rotation.x = Math.PI / 2; br.position.set(sx, 0.8, 1.9); head.add(br); }
          const eye = new THREE.Mesh(new THREE.BoxGeometry(1.84, 0.16, 2.24), glowMat(0xff3a4a)); eye.position.y = 1.15; head.add(eye);
        }
        w.scene.add(g); this.gfx.push(g);
        const hp = Math.round((loco ? 640 : isT ? 300 : 240) * lvl);
        const a = this.combat.addProp(g, { name: loco ? `${d.n || "장갑 열차"} 기관차` : `${isT ? "포탑 화차" : "화차"} ${i}`, team: 1, radius: loco ? 4.6 : 4.2, hp, maxHp: hp });
        a.car = i; a.L = L; a.off = off[i]; a.strip = strip; a.head = head; a.tur = isT || loco ? { cool: 1 + i * 0.4, burst: 0, yaw: 0, think: 0, tgt: null } : null; a.locoGun = loco; a.invulnerable = true;
        const c = this._xBox(new V3(1.8, loco ? 3.2 : 2.6, L / 2 - 0.2), "train"); c.owner = a; a.collider = c;
        a.yc = loco ? 3.3 : 2.8;
        return a;
      });
      mx.n = mx.cars.length;
      this._push(mx.cars);
      this._trainPose(mx, 0);
      // 호위
      this._push(this._xGroup(["drone", this._xCnt(2)], mx.home, this.tight ? 6 : 14, mx.home));
      mx.rfT = 18;
      this._say([`${d.n || "장갑 열차"}가 출발한다. 종점에 닿기 전에 멈춰라.`, "맨 뒤 차량부터 장갑이 열린다. 하나씩 끊어 내고 기관차를 부숴라."], 0.3);
    },
    _trainPose(mx, dt) {
      for (const a of mx.cars) {
        const sc = mx.s - a.off, pf = plAt(mx.pl, sc + a.L * 0.42, _a), pb = plAt(mx.pl, sc - a.L * 0.42, _b);
        _c.copy(pf).add(pb).multiplyScalar(0.5); _d.copy(pf).sub(pb).setY(0); if (_d.lengthSq() < 1e-6) _d.set(0, 0, 1); _d.normalize();
        const g = a.model; g.position.copy(_c); yawQ(_d); g.quaternion.copy(_q);
        _e.copy(a.pos);
        a.pos.set(_c.x, _c.y + a.yc, _c.z);
        if (dt > 0) a.vel.copy(a.pos).sub(_e).multiplyScalar(1 / dt); else a.vel.set(0, 0, 0);
        if (a.alive) this._xPlace(a.collider, a.pos, _d, a.vel);
        if (a.car === 0) mx.home.copy(a.pos);
      }
    },
    _trainTick(dt, mx) {
      const t = this.s.time, c = this.combat;
      if (this.auth && !mx.end) {
        mx.v = Math.min(mx.V, mx.v + (mx.V / 5) * dt);
        mx.s = Math.min(mx.sEnd, mx.s + mx.v * dt);
        if (mx.s >= mx.sEnd && mx.cars.some((a) => a.alive)) {
          mx.end = true; mx.v = 0;
          this._say(["열차가 종점에 섰다. 수비대가 붙는다. 남은 차량을 마저 부숴라."], 0.1);
          this.s.hud.toast("열차가 종점에 섰다 — 남은 차량을 마저 부숴라", MT_X.train.css, 2.4, 24);
          this._xRf(31);
        }
      } else if (!this.auth && !mx.end) mx.s = Math.min(mx.sEnd, mx.s + mx.v * dt);
      this._trainPose(mx, dt);
      // 장갑: 맨 뒤 화차만 열림 (화차를 다 부수면 기관차) · 종점에서는 모두
      const alive = mx.cars.filter((a) => a.alive), rear = alive.length ? alive[alive.length - 1] : null;
      for (const a of alive) {
        const open = mx.end || a === rear;
        a.invulnerable = !open;
        a.strip.material.color.set(open ? 0xff4a5a : 0x401018).multiplyScalar(open ? 1.8 + 0.3 * Math.sin(t * 4) : 1);
        if (open && a.car === 0 && !a.bossBar) a.bossBar = { name: a.name, mid: true };
      }
      // 포탑 화차 · 기관차 사격: 보이는 표적만 (fairfire)
      for (const a of alive) if (a.tur && (a.head || mx.end || alive.length <= 2)) this._trainGun(a, dt, mx);
      if (this.auth && (mx.rfT -= dt) <= 0) { mx.rfT = 18; this._xRf(0); }
      if (mx.t > mx.tmax && !mx.fb && this.auth && alive.length) { mx.fb = true; this._say(["지원 폭격 투하. 남은 차량을 날린다."]); for (const a of alive) { a.invulnerable = false; c.kill(a, null); } }
      if (this.auth && !alive.length) this._devDone();
    },
    _trainGun(a, dt, mx) {
      const c = this.combat, T = a.tur;
      if ((T.think -= dt) <= 0) {
        T.think = 0.3; let best = null, bd = 90;
        for (const o of c.actors) {
          if (!c.hostile(a, o) || o.static || o.targetable === false) continue;
          const dd = o.pos.distanceTo(a.pos);
          if (dd < bd && seen(c, a, o, _a.copy(a.pos).setY(a.pos.y + 2.4))) { bd = dd; best = o; }
        }
        T.tgt = best;
      }
      const tg = T.tgt; T.cool -= dt;
      if (!tg || !tg.alive) return;
      const o = _b.copy(a.pos).setY(a.pos.y + 2.4), dir = _c.copy(tg.pos).sub(o);
      if (a.head) { const l = _d.copy(dir).applyQuaternion(_qi.copy(a.model.quaternion).invert()); a.head.rotation.y = Math.atan2(l.x, l.z); }
      if (T.cool > 0) return;
      if (T.burst <= 0) T.burst = 3;
      T.burst--; T.cool = T.burst > 0 ? 0.15 : (mx.end ? 1.2 : 1.7);
      dir.normalize();
      const spread = 0.02 + (1 - c.diff.aim) * 0.07;
      dir.x += (Math.random() - 0.5) * spread; dir.y += (Math.random() - 0.5) * spread; dir.z += (Math.random() - 0.5) * spread; dir.normalize();
      o.addScaledVector(dir, 2.6);
      c.fireLaser(a, o, dir, a.locoGun ? 8 : 7, 0xffa040, 86);
      c.fx.muzzle(o, dir, 0xffa040, 2);
      c.snd.playAt("elaser", a.pos, this.s.camera, 0.5);
    },
    _trainHud(mx) {
      const alive = mx.cars.filter((a) => a.alive).length, rem = Math.max(0, Math.round(mx.sEnd - mx.s)), rest = Math.max(0, Math.ceil(mx.tmax - mx.t)), tl = rest < 60 && !mx.fb ? ` · 지원까지 ${rest}초` : "";
      const eta = mx.V > 0 ? Math.ceil(rem / mx.V + Math.max(0, mx.V - mx.v) / (mx.V / 5) / 2) : 0;   // 가속 중이면 그만큼 더
      return {
        sub: `열차 ${mx.n - alive}/${mx.n} 격파 · ${mx.end ? "종점에 멈춤" : `종점까지 ${rem}m (${eta}초)`}${tl}`, bar: (mx.n - alive) / mx.n, warn: !mx.end && eta < 15,
        hint: mx.end ? "열차가 종점에 섰다 — 수비대를 뚫고 남은 차량을 부숴라" : alive === 1 ? "기관차 장갑이 열렸다 — 부숴라!" : "맨 뒤 차량만 장갑이 열렸다 — 하나씩 끊어 내라",
      };
    },
    _trainObj(o, mx) {
      const alive = mx.cars.filter((a) => a.alive);
      const a = mx.end ? alive.sort((x, y) => x.pos.distanceTo(this.me.pos) - y.pos.distanceTo(this.me.pos))[0] : alive[alive.length - 1];
      if (!a) return null;
      o.pos = a.pos; o.label = a.name;
      return o;
    },

    // ── 공통: HUD · 목표 · 보너스 · 협동 ──
    _xHud() { const mx = this.mx; if (isO(mx.k)) return this._oHud(mx); return mx.k === "breach" ? this._breachHud(mx) : mx.k === "collapse" ? this._collapseHud(mx) : this._trainHud(mx); },
    _xObjective(o) { const mx = this.mx; o.color = MT_X[mx.k].css; if (isO(mx.k)) return this._oObjective(o, mx); return mx.k === "breach" ? this._breachObj(o, mx) : mx.k === "collapse" ? this._collapseObj(o, mx) : this._trainObj(o, mx); },
    _xBonus() {
      const mx = this.mx;
      if (isO(mx.k)) return this._oBonus(mx);
      if (mx.fb) return [0, " · 사령부 지원"];
      if (mx.k === "breach") return mx.t < 150 ? [120, " · 신속 돌파"] : [0, ""];
      if (mx.k === "collapse") return mx.caught ? [0, ` · 붕괴에 ${mx.caught}번 휩쓸림`] : [150, " · 붕괴에 한 번도 안 잡힘"];
      return mx.end ? [0, " · 종점에서 마무리"] : [150, " · 종점 전에 격파"];
    },
    _xNet() {
      const mx = this.mx, rk = mx.rk.slice(-40), r0 = mx.rk.length - rk.length;
      if (isO(mx.k)) return this._oNet(mx);
      if (mx.k === "breach") { const cur = mx.doors[mx.di]; return ["b", mx.di, cur ? Math.round(cur.prog * 10) / 10 : 0, cur && cur.go ? 1 : 0, mx.fb ? 1 : 0, r0, rk]; }
      if (mx.k === "collapse") return ["c", mx.ph, Math.round(mx.fs * 10) / 10, Math.round(mx.fv * 10) / 10, Math.round(mx.fw * 10) / 10, mx.fb ? 1 : 0, r0, rk];
      return ["t", Math.round(mx.s * 10) / 10, Math.round(mx.v * 10) / 10, mx.end ? 1 : 0, mx.fb ? 1 : 0, r0, rk];
    },
    _xApply(v) {
      const mx = this.mx, R = (i) => { const r0 = v[i] | 0, rk = v[i + 1]; if (Array.isArray(rk)) rk.forEach((c, j) => { if (r0 + j >= mx.rk.length || mx.rk[r0 + j] === undefined) mx.rk[r0 + j] = c | 0; }); };
      if (isO(mx.k)) return this._oApply(v, mx);
      if (mx.k === "breach" && v[0] === "b") {
        const di = Math.max(0, Math.min(mx.n, v[1] | 0));
        for (let i = mx.di; i < di; i++) this._breachOpen(i);
        const cur = mx.doors[mx.di]; if (cur) { cur.prog = Math.max(0, Math.min(60, +v[2] || 0)); cur.go = !!v[3]; }
        if (v[4]) mx.fb = true; R(5);
      } else if (mx.k === "collapse" && v[0] === "c") {
        if ((v[1] | 0) === 2 && mx.ph === 1) { for (const a of mx.parts) if (a.alive) { a.remoteKill = true; this.combat.kill(a, null); } this._collapseStart(mx); }
        if (mx.ph === 2) { const fs = Math.max(-FRONT.back, Math.min(mx.pl.L, +v[2] || 0)); if (Math.abs(fs - mx.fs) > 6) mx.fs = fs; else mx.fs += (fs - mx.fs) * 0.3; mx.fv = Math.max(0, Math.min(20, +v[3] || 0)); mx.fw = Math.max(0, +v[4] || 0); }
        if (v[5]) mx.fb = true; R(6);
      } else if (mx.k === "train" && v[0] === "t") {
        const s = Math.max(-200, Math.min(mx.sEnd, +v[1] || 0)); if (Math.abs(s - mx.s) > 8) mx.s = s; else mx.s += (s - mx.s) * 0.3;
        mx.v = Math.max(0, Math.min(20, +v[2] || 0)); if (v[3] && !mx.end) { mx.end = true; mx.s = mx.sEnd; }
        if (v[4]) mx.fb = true; R(5);
      }
    },
  });
}
