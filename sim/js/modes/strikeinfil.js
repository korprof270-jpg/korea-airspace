// 돌파 작전 · 침투 규칙: 레이더 천장 · 탐조 원뿔 · (실내) 감지 원뿔 + 레이저 선 → 경보 단계
//  · 바깥: 구역 위에 붉은 그물 천장(지면 + CEIL m, 지형을 따라간다)이 깔린다 — 그 위로 오르면 들킨다. 감시 기둥마다 탐조 원뿔이 천천히 돈다 — 원뿔 안에서 보이면 들킨다(낮게 날아도)
//  · 실내(m.tight): 높이 규칙 없음. 천장에 달린 감지 원뿔이 바닥을 훑고, 통로를 가로지르는 레이저 선이 천천히 오르내린다 — 닿으면 미터가 한 번에 오른다
//  · 경보 단계 (미터 det 0~1 — 화면의 막대 하나):
//      잠깐 걸림 → 미터만 오른다 · WATCH(0.6) 넘으면 작은 증원 한 무리(최대 2번, 0.3 아래로 내려가야 다시 걸린다)
//      1.0 = 전면 경보(그 스테이지 끝까지): 큰 증원이 바로 + 16초마다(작전 1~5: 2번 더 · 그 뒤: 3번 더), 적 구성 단계 +0.35 · 적 수 ×1.5 (strikeambush.js tierOf · cntK 가 m.alertTier · m.alertCnt 를 읽는다)
//      숨으면(천장 아래 · 원뿔 밖) 1.2초 뒤부터 초당 0.1씩 천천히 내려간다 (전면 경보는 내려가지 않는다)
//      한 번도 증원을 부르지 않고 끝내면 불이익 없음 + 들키지 않음 보너스(strike.js _cleared, 기존 120ⓟ)
//  · 글자 없이: 천장 그물 · 원뿔 · 바닥 원 · 레이저 선이 모두 보인다. 밝기는 일정(깜박임 없음). 침투가 처음일 때만 hud.say 한 줄
//  · 협동: 저마다 제 미터를 재고, 증원·전면 경보는 방장에게 알린다(al 필드 — 전면 경보는 +100). 방장이 정하면 모두 같은 무리가 나온다(pg.rf · pg.af)
//  · 자리 난수는 따로 (구역 자리에서 만든 씨앗) — 모드 RNG(m.R) 순서는 예전 그대로
import * as THREE from "../../vendor/three.module.min.js";

const V3 = THREE.Vector3, _v = new V3(), _w = new V3(), _a = new V3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new V3(), DOWN = new V3(0, -1, 0);
const mul32 = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

export const INFIL = {
  CEIL: 14,          // 레이더 천장 높이 (지면 위 m) — 그 아래는 못 본다
  RC: 95,            // 천장이 덮는 반경 (구역 중심에서)
  rCeil: 0.28,       // 천장 위: 초당 미터 상승
  rCone: 0.7,        // 원뿔 안(보일 때): 초당
  trip: 0.34,        // 레이저 선에 닿음: 한 번에 (1.2초 안에는 다시 걸리지 않는다)
  decay: 0.1, grace: 1.2,
  WATCH: 0.6, REARM: 0.3, smallMax: 2,
  fullEvery: 16, fullMax: 3, tier: 0.35, cnt: 1.5,
  mastH: 20, sweep: 0.45,   // 탐조 원뿔: 기둥 높이 · 도는 빠르기(rad/s)
};

let NET = null;
const netTex = () => {
  if (NET) return NET;
  const cv = document.createElement("canvas"); cv.width = cv.height = 64;
  const g = cv.getContext("2d"); g.fillStyle = "rgba(255,60,70,0.07)"; g.fillRect(0, 0, 64, 64);
  g.strokeStyle = "rgba(255,90,100,0.9)"; g.lineWidth = 2; g.strokeRect(1, 1, 62, 62);
  NET = new THREE.CanvasTexture(cv); NET.wrapS = NET.wrapT = THREE.RepeatWrapping;
  return NET;
};

export class InfilWatch {
  // sents: [{ x, z, y }] 감시 기둥 자리 (strike.js 가 예전과 같은 난수 순서로 고른다) · RR: 예전 탐지 반경 (원뿔이 도는 크기의 기준)
  constructor(m, sents, RR) {
    this.m = m; this.w = m.s.world; this.me = m.me; this.tight = !!m.tight; this.low = this.w.quality === "low";
    this.det = 0; this.cleanT = 9; this.lvl = 0; this.small = 0; this.armed = true; this.full = false; this.fullT = 0; this.fullN = 0; this.tripT = 0; this.losT = 0;
    this.why = ""; this.objs = []; this.log = [];
    this.fullMax = (m.op.n || 1) <= 5 ? INFIL.fullMax - 1 : INFIL.fullMax;   // 전면 경보 뒤 더 오는 무리: 작전 1~5 는 2번, 그 뒤 3번
    const w = this.w, C = m.target, sc = w.scene, R = mul32((Math.round(C.x * 3) * 73856093) ^ (Math.round(C.z * 3) * 19349663) ^ 0x51f1);
    const add = (o) => { o.userData.keep = true; sc.add(o); this.objs.push(o); return o; };
    // ── 원뿔 (탐조등 / 감지기) ──
    this.cones = [];
    for (let i = 0; i < sents.length; i++) {
      const s = sents[i]; let top = s.y + INFIL.mastH, rho = RR * 0.55, rs = 8 + Math.min(4, (m.op.k || 1) * 0.6);
      if (this.tight) { const sp = m._space ? m._space(s.x, s.z) : null, ch = sp ? sp.ceil - s.y : 12; top = s.y + clamp(ch - 0.6, 5, 16); rho = 5; rs = 5; }
      this.cones.push({ x: s.x, z: s.z, y: s.y, top, rho, rs, ph: R() * 6.283, dir: i % 2 ? -1 : 1, A: new V3(s.x, top, s.z), G: new V3(), in: false });
    }
    const n = this.cones.length;
    if (n) {
      const cg = new THREE.ConeGeometry(1, 1, 20, 1, true); cg.translate(0, -0.5, 0);   // 꼭짓점이 원점, 아래(-y)로 길이 1 · 밑면 반지름 1
      this.coneM = add(new THREE.InstancedMesh(cg, new THREE.MeshBasicMaterial({ color: 0xff4a50, transparent: true, opacity: 0.13, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }), n));
      const dg = new THREE.CircleGeometry(1, 28); dg.rotateX(-Math.PI / 2);
      this.spotM = add(new THREE.InstancedMesh(dg, new THREE.MeshBasicMaterial({ color: 0xff5a5a, transparent: true, opacity: 0.3, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2 }), n));
      for (const o of [this.coneM, this.spotM]) { o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); o.frustumCulled = false; o.renderOrder = 3; }
      // 기둥 (바깥) / 천장 감지기 (실내): 한 덩어리
      const P = [], N = [];
      for (const c of this.cones) {
        const parts = this.tight ? [[new THREE.BoxGeometry(1.4, 0.6, 1.4), 0, c.top + 0.3 - c.y, 0]] : [[new THREE.CylinderGeometry(0.5, 0.8, INFIL.mastH, 8), 0, INFIL.mastH / 2, 0], [new THREE.BoxGeometry(2.2, 1.4, 2.2), 0, INFIL.mastH + 0.4, 0]];
        for (const [g0, x, y, z] of parts) { const g = g0.toNonIndexed(); g.translate(c.x + x, c.y + y, c.z + z); P.push(...g.attributes.position.array); N.push(...g.attributes.normal.array); g.dispose(); g0.dispose(); }
      }
      const pg = new THREE.BufferGeometry(); pg.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); pg.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3));
      add(new THREE.Mesh(pg, new THREE.MeshLambertMaterial({ color: 0x3a404c })));
    }
    // ── 바깥: 레이더 천장 (지형을 따라가는 그물 한 장) ──
    if (!this.tight) {
      const RC = INFIL.RC, seg = this.low ? 14 : 24, g = new THREE.PlaneGeometry(RC * 2, RC * 2, seg, seg); g.rotateX(-Math.PI / 2);
      const pos = g.attributes.position, uv = g.attributes.uv, idx = [];
      for (let i = 0; i < pos.count; i++) { const x = pos.getX(i) + C.x, z = pos.getZ(i) + C.z; pos.setXYZ(i, x, w.h(x, z) + INFIL.CEIL, z); uv.setXY(i, x / 9, z / 9); }
      const I = g.index.array;
      for (let i = 0; i < I.length; i += 3) { let cx = 0, cz = 0; for (let k = 0; k < 3; k++) { cx += pos.getX(I[i + k]); cz += pos.getZ(I[i + k]); } if (Math.hypot(cx / 3 - C.x, cz / 3 - C.z) < RC) idx.push(I[i], I[i + 1], I[i + 2]); }   // 둥글게 오려 낸다
      g.setIndex(idx); g.computeBoundingSphere();
      this.sheet = add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: netTex(), transparent: true, opacity: 0.4, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })));
      this.sheet.renderOrder = 2;
    }
    // ── 실내: 레이저 선 (통로·방을 가로지른다, 천천히 오르내린다) ──
    this.beams = [];
    if (this.tight) {
      const col = w.col, want = 3;
      for (let i = 0; i < 40 && this.beams.length < want; i++) {
        const a = R() * 6.283, r = 9 + R() * 20, x = C.x + Math.cos(a) * r, z = C.z + Math.sin(a) * r, f = w.h(x, z);
        if ((w.def.land && !w.def.land(x, z)) || Math.abs(f - C.y) > 4 || col.blocked(_v.set(x, f + 3, z), 1)) continue;
        const an = R() * Math.PI, dx = Math.cos(an), dz = Math.sin(an);
        const d1 = col.raycast(_v.set(x, f + 3, z), _w.set(dx, 0, dz), 30, 0.8, 0.2), d2 = col.raycast(_v.set(x, f + 3, z), _w.set(-dx, 0, -dz), 30, 0.8, 0.2);
        if (d1 < 0 || d2 < 0 || d1 + d2 < 6) continue;   // 벽에서 벽까지 닿는 선만
        const A = new V3(x - dx * d2, f, z - dz * d2), B = new V3(x + dx * d1, f, z + dz * d1);
        if (this.beams.some((b) => b.A.clone().lerp(b.B, 0.5).distanceTo(_v.copy(A).lerp(B, 0.5)) < 8)) continue;
        if (m.sp && m.sp.pos && Math.hypot(m.sp.pos.x - x, m.sp.pos.z - z) < 12) continue;
        const sp = m._space ? m._space(x, z) : null, hi = clamp(((sp ? sp.ceil : f + 9) - f) - 1.5, 3.5, 8);
        this.beams.push({ A, B, f, lo: 1.6, hi, ph: R() * 6.283, y: f + 3 });
      }
      if (this.beams.length) {
        this.beamM = add(new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.16, 0.16), new THREE.MeshBasicMaterial({ color: 0xff3a48, transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false }), this.beams.length));
        this.beamM.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.beamM.frustumCulled = false;
      }
    }
    this._pose(0);
  }
  _pose(t) {
    const w = this.w;
    this.cones.forEach((c, i) => {
      const a = c.ph + c.dir * INFIL.sweep * t, gx = c.x + Math.cos(a) * c.rho, gz = c.z + Math.sin(a) * c.rho;
      c.G.set(gx, w.h(gx, gz), gz);
      _a.copy(c.G).sub(c.A); const L = _a.length(); _a.multiplyScalar(1 / L);
      _q.setFromUnitVectors(DOWN, _a);
      this.coneM.setMatrixAt(i, _m.compose(c.A, _q, _s.set(c.rs, L, c.rs)));
      this.spotM.setMatrixAt(i, _m.compose(_v.set(c.G.x, c.G.y + 0.25, c.G.z), _q.identity(), _s.set(c.rs, 1, c.rs)));
    });
    if (this.coneM) { this.coneM.instanceMatrix.needsUpdate = true; this.spotM.instanceMatrix.needsUpdate = true; }
    this.beams.forEach((b, i) => {
      b.y = b.f + b.lo + (b.hi - b.lo) * (0.5 + 0.5 * Math.sin(b.ph + t * 0.9));   // 주기 7초로 오르내린다
      _a.copy(b.B).sub(b.A); const L = _a.length();
      _q.setFromUnitVectors(_w.set(1, 0, 0), _a.multiplyScalar(1 / L));
      this.beamM.setMatrixAt(i, _m.compose(_v.copy(b.A).lerp(b.B, 0.5).setY(b.y), _q, _s.set(L, 1, 1)));
    });
    if (this.beamM) this.beamM.instanceMatrix.needsUpdate = true;
  }
  // 지금 걸린 것: "" | "ceil" | "cone" (레이저 선은 tick 에서 따로)
  _seen() {
    const me = this.me, w = this.w, C = this.m.target, p = me.pos;
    if (!me.alive || (this.m.gim && this.m.gim.smokeOn)) return "";   // 연막 안: 보이지 않는다
    for (const c of this.cones) {
      _a.copy(c.G).sub(c.A); const L2 = _a.lengthSq(), t = _v.copy(p).sub(c.A).dot(_a) / L2;
      c.in = t > 0.06 && t < 1.08 && _v.addScaledVector(_a, -t).length() < c.rs * t + 0.8;
    }
    const hit = this.cones.filter((c) => c.in);
    if (hit.length) {
      if ((this.losT -= 1) <= 0) { this.losT = 6; this.los = hit.some((c) => w.col.visible(c.A, p, 1.5)); }   // 가려져 있으면 못 본다 (6프레임마다)
      if (this.los) return "cone";
    } else this.losT = 0;
    if (!this.tight && Math.hypot(p.x - C.x, p.z - C.z) < INFIL.RC && p.y - w.h(p.x, p.z) > INFIL.CEIL) return "ceil";
    return "";
  }
  // 매 프레임. 돌려주는 값: "" | "small"(작은 증원) | "full"(전면 경보 시작) | "wave"(전면 경보 중 다음 무리)
  tick(dt) {
    const m = this.m, me = this.me, t = m.s.time;
    this._pose(t);
    const why = this._seen();
    let add = why === "cone" ? INFIL.rCone * dt : why === "ceil" ? INFIL.rCeil * dt : 0;
    if ((this.tripT -= dt) <= 0 && me.alive && !(m.gim && m.gim.smokeOn)) for (const b of this.beams) {
      _a.copy(b.B).sub(b.A).setY(0); const L2 = _a.lengthSq(), k = clamp(((me.pos.x - b.A.x) * _a.x + (me.pos.z - b.A.z) * _a.z) / L2, 0, 1);
      if (Math.hypot(me.pos.x - b.A.x - _a.x * k, me.pos.z - b.A.z - _a.z * k, me.pos.y - b.y) < 1.3) { add += INFIL.trip; this.tripT = INFIL.grace; this.log.push({ t: +t.toFixed(2), ev: "trip" }); m.s.game.sound.play("beep"); break; }
    }
    this.why = why || (add > 0 ? "trip" : "");
    if (add > 0) { this.cleanT = 0; this.det = Math.min(1, this.det + add); }
    else if ((this.cleanT += dt) > INFIL.grace && !this.full) this.det = Math.max(0, this.det - INFIL.decay * dt);
    if (this.full) {
      this.det = 1;
      if (this.fullN < this.fullMax && (this.fullT -= dt) <= 0) { this.fullT = INFIL.fullEvery; this.fullN++; this.log.push({ t: +t.toFixed(2), ev: "wave" }); return "wave"; }
      return "";
    }
    if (this.det >= 1) { this.latch(); this.log.push({ t: +t.toFixed(2), ev: "full" }); return "full"; }
    if (this.det < INFIL.REARM) this.armed = true;
    if (this.det >= INFIL.WATCH && this.armed && this.small < INFIL.smallMax) { this.armed = false; this.small++; this.lvl = Math.max(this.lvl, 1); this.log.push({ t: +t.toFixed(2), ev: "small" }); return "small"; }
    return "";
  }
  latch() { if (this.full) return; this.full = true; this.lvl = 2; this.det = 1; this.fullT = INFIL.fullEvery; if (this.sheet) this.sheet.material.opacity = 0.55; }
  // 화면: 탐지 막대 하나 (글자 없음). 눈금 = 작은 증원 · 전면 경보
  hud(h, cx, u) {
    if (this.det <= 0.02 && !this.full) return;
    const g = h.g, bw = 200 * u, bx = cx - bw / 2, by = h.H * 0.66, bh = 7 * u;
    g.fillStyle = "rgba(0,0,0,0.5)"; g.fillRect(bx, by, bw, bh);
    g.fillStyle = this.full ? "#ff2f3a" : this.det >= INFIL.WATCH ? "#ff7a2a" : "#ffc02e"; g.fillRect(bx, by, bw * this.det, bh);
    g.fillStyle = "rgba(255,255,255,0.8)"; g.fillRect(bx + bw * INFIL.WATCH - u, by - 2 * u, 2 * u, bh + 4 * u);
    // 눈 그림 (막대 왼쪽)
    const ex = bx - 14 * u, ey = by + bh / 2;
    g.strokeStyle = this.full ? "#ff2f3a" : "#ffd0a0"; g.lineWidth = 1.6 * u; g.beginPath(); g.moveTo(ex - 8 * u, ey); g.quadraticCurveTo(ex, ey - 7 * u, ex + 8 * u, ey); g.quadraticCurveTo(ex, ey + 7 * u, ex - 8 * u, ey); g.stroke();
    g.fillStyle = g.strokeStyle; g.beginPath(); g.arc(ex, ey, 2.4 * u, 0, 6.283); g.fill();
  }
  dispose() {
    const sc = this.w.scene;
    for (const o of this.objs) { sc.remove(o); if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }
    this.objs = [];
  }
}
