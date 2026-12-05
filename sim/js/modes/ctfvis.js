// 깃발뺏기·드론 태그 공용 세계 속 표지 (모두 은은하고 꾸준하게: 깜빡임·번쩍임 없음)
//  PulseRings : 바닥에 깔린 팀 색 기지 판 + 천천히 퍼지는 고리 둘 (3.4초 주기, 부드럽게 옅어짐)
//  Ribbon     : 깃발 운반자 뒤에 끌리는 팀 색 띠 (가로·세로 두 겹, 꼬리로 갈수록 옅어짐)
//  ZoneRing   : 점령 링 — 소유자 색 기둥(옅은 유리) + 위·아래 테 + 진행 호(조각 수만 바뀐다) + 겨루는 중 표시
import * as THREE from "../../vendor/three.module.min.js";

const UP = new THREE.Vector3(0, 1, 0);
const _a = new THREE.Vector3(), _r = new THREE.Vector3();
const addMat = (c, op, o = {}) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: op, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false, ...o });

export class PulseRings {
  constructor(scene, pos, color, R, o = {}) {
    this.scene = scene; this.R = R; this.period = o.period || 3.4;
    this.g = new THREE.Group(); this.g.position.copy(pos); this.own = [];
    const k = (x) => { this.own.push(x); return x; };
    this.disc = new THREE.Mesh(k(new THREE.CircleGeometry(R, 40)), k(addMat(color, 0.1)));
    this.disc.rotation.x = -Math.PI / 2; this.disc.position.y = 0.12; this.disc.renderOrder = 2; this.g.add(this.disc);
    this.rim = new THREE.Mesh(k(new THREE.RingGeometry(R - 0.45, R, 56)), k(addMat(color, 0.55)));
    this.rim.rotation.x = -Math.PI / 2; this.rim.position.y = 0.14; this.rim.renderOrder = 2; this.g.add(this.rim);
    this.pulses = [0, 0.5].map(() => { const m = new THREE.Mesh(k(new THREE.RingGeometry(0.88, 1, 56)), k(addMat(color, 0.4))); m.rotation.x = -Math.PI / 2; m.position.y = 0.16; m.renderOrder = 3; this.g.add(m); return m; });
    scene.add(this.g);
  }
  setColor(c) { for (const m of [this.disc, this.rim, ...this.pulses]) m.material.color.setHex(c); }
  update(t, near = true) {
    this.g.visible = near;
    if (!near) return;
    this.pulses.forEach((m, i) => {
      const k = (t / this.period + i * 0.5) % 1, e = 1 - (1 - k) * (1 - k), s = this.R * (0.3 + 0.78 * e);
      m.scale.set(s, s, 1); m.material.opacity = 0.42 * (1 - k) * (1 - k);
    });
  }
  dispose() { this.scene.remove(this.g); for (const x of this.own) x.dispose(); }
}

export class Ribbon {
  constructor(scene, color, n = 26, w = 0.55) {
    this.scene = scene; this.n = n; this.w = w; this.pts = []; this.acc = 0; this.on = false;
    const V = n * 4;
    this.geo = new THREE.BufferGeometry();
    this.pos = new Float32Array(V * 3); this.col = new Float32Array(V * 3);
    const idx = [];
    for (let s = 0; s < 2; s++) for (let i = 0; i < n - 1; i++) { const a = (i * 2 + s * 2 * n) , b = a + 2; idx.push(a, a + 1, b, a + 1, b + 1, b); }
    this.geo.setAttribute("position", new THREE.BufferAttribute(this.pos, 3)); this.geo.setAttribute("color", new THREE.BufferAttribute(this.col, 3));
    this.geo.setIndex(idx);
    this.c = new THREE.Color(color);
    this.mat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
    this.mesh = new THREE.Mesh(this.geo, this.mat); this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 4;
    scene.add(this.mesh);
  }
  setColor(c) { this.c.setHex(c); }
  reset() { this.pts.length = 0; this.acc = 0; }
  // p: 현재 위치. 0.05 초마다 점 하나
  update(dt, p, on) {
    this.on = on; this.mesh.visible = on && this.pts.length > 2;
    if (!on) { this.pts.length = 0; return; }
    this.acc += dt;
    if (!this.pts.length || this.acc >= 0.05) { this.acc = 0; this.pts.unshift(p.clone()); if (this.pts.length > this.n) this.pts.pop(); }
    else this.pts[0].copy(p);
    const P = this.pts, n = this.n, pos = this.pos, col = this.col;
    for (let i = 0; i < n; i++) {
      const q = P[Math.min(i, P.length - 1)], q2 = P[Math.min(i + 1, P.length - 1)], f = (1 - i / (n - 1)), wd = this.w * (0.25 + 0.75 * f);
      _a.copy(q).sub(q2); if (_a.lengthSq() < 1e-6) _a.set(0, 0, 1); _a.normalize();
      _r.crossVectors(_a, UP); if (_r.lengthSq() < 1e-4) _r.set(1, 0, 0); _r.normalize();
      const b = f * f * 0.9;
      for (let s = 0; s < 2; s++) for (let e = 0; e < 2; e++) {
        const o = ((i * 2 + e) + s * 2 * n) * 3, sg = e ? 1 : -1;
        if (s === 0) { pos[o] = q.x; pos[o + 1] = q.y + sg * wd; pos[o + 2] = q.z; } else { pos[o] = q.x + _r.x * sg * wd; pos[o + 1] = q.y; pos[o + 2] = q.z + _r.z * sg * wd; }
        col[o] = this.c.r * b; col[o + 1] = this.c.g * b; col[o + 2] = this.c.b * b;
      }
    }
    this.geo.attributes.position.needsUpdate = true; this.geo.attributes.color.needsUpdate = true;
  }
  dispose() { this.scene.remove(this.mesh); this.geo.dispose(); this.mat.dispose(); }
}

// 점령 링. 반경 r, 높이 h(기둥). 진행 호는 같은 링 지오메트리의 그리기 범위만 바꾼다 (재생성 없음)
const SEG = 64;
export class ZoneRing {
  constructor(scene, r, h = 26) {
    this.scene = scene; this.r = r; this.h = h; this.own = [];
    const k = (x) => { this.own.push(x); return x; };
    this.g = new THREE.Group();
    this.col = new THREE.Mesh(k(new THREE.CylinderGeometry(1, 1, h, 40, 1, true)), k(addMat(0xffffff, 0.07)));
    this.col.position.y = h / 2; this.col.renderOrder = 3; this.g.add(this.col);
    this.glassTop = new THREE.Mesh(k(new THREE.RingGeometry(0.93, 1, SEG)), k(addMat(0xffffff, 0.5))); this.glassTop.rotation.x = -Math.PI / 2; this.glassTop.position.y = h; this.g.add(this.glassTop);
    this.base = new THREE.Mesh(k(new THREE.RingGeometry(0.93, 1, SEG)), k(addMat(0xffffff, 0.55))); this.base.rotation.x = -Math.PI / 2; this.base.position.y = 0.05; this.g.add(this.base);
    this.disc = new THREE.Mesh(k(new THREE.CircleGeometry(1, 48)), k(addMat(0xffffff, 0.07))); this.disc.rotation.x = -Math.PI / 2; this.disc.position.y = 0.04; this.g.add(this.disc);
    // 진행 호: 굵은 링 (위 · 아래 두 겹으로 어디서 봐도 보이게)
    this.arcG = new THREE.RingGeometry(0.84, 0.93, SEG); this.own.push(this.arcG);
    this.arcM = k(addMat(0xffffff, 0.95)); this.arcs = [0, h].map((y) => { const m = new THREE.Mesh(this.arcG, this.arcM); m.rotation.x = -Math.PI / 2; m.position.y = y + 0.1; m.renderOrder = 4; this.g.add(m); return m; });
    this.arcG.setDrawRange(0, 0);
    this.g.children.forEach((m) => { if (m !== this.col) m.renderOrder = Math.max(m.renderOrder, 2); });
    this.col.scale.set(r, 1, r); for (const m of [this.glassTop, this.base, this.disc, ...this.arcs]) m.scale.set(r, r, 1);
    scene.add(this.g);
    this.k = -1;
  }
  place(p) { this.g.position.copy(p); this.g.position.y -= this.h / 2; }
  setRadius(r) { this.r = r; this.col.scale.set(r, 1, r); for (const m of [this.glassTop, this.base, this.disc, ...this.arcs]) m.scale.set(r, r, 1); }
  // owner 색(hex) · 진행 호 색 · 진행 0..1 · 겨루는 중이면 호를 호박색으로
  set(ownerColor, arcColor, prog, contested) {
    this.col.material.color.setHex(ownerColor); this.glassTop.material.color.setHex(ownerColor); this.base.material.color.setHex(ownerColor); this.disc.material.color.setHex(ownerColor);
    this.arcM.color.setHex(contested ? 0xffc23a : arcColor);
    const n = Math.round(Math.max(0, Math.min(1, prog)) * SEG);
    if (n !== this.k) { this.k = n; this.arcG.setDrawRange(0, n * 6); }
  }
  setVisible(v) { this.g.visible = v; }
  dispose() { this.scene.remove(this.g); for (const x of this.own) x.dispose(); }
}
