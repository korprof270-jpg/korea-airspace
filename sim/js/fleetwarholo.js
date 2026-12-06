// 함대전 성계도 홀로그램 — 행성 7개 · 항로 · 양쪽 함대를 푸른 홀로그램으로 그린다 (fleetwarui.js 가 쓴다)
//  · 따로 캔버스를 만들지 않는다: 메뉴 3D 대신 게임 렌더러로 이 장면을 그린다 (main.js → ui.fwFrame). 화면에서 차지할 자리(rect)에 맞춰 시점 중심을 옮긴다
//  · 끌어서 돌리기 · 두 손가락/휠로 확대 · 눌러서 행성 고르기 (입력은 fleetwarui.js 가 받아 drag/zoom/pick 을 부른다)
//  · 전투 재생(play): 전선마다 양쪽 함선이 포화를 주고받고, 진 쪽이 사그라든 뒤 행성 빛깔이 바뀐다
//  · 깜빡임 없음: 주사선은 고정 무늬, 빛은 일정. 움직임은 느린 회전 · 항로를 흐르는 점 · 부드러운 번짐뿐
import * as THREE from "../vendor/three.module.min.js";
import * as FW from "./fleetwarcore.js";

const V3 = THREE.Vector3, PI = Math.PI;
export const HOLO_BLOOM = { strength: 0.62, radius: 0.6, threshold: 0.5, ink: false, look: { ao: 0, scatter: 0, shafts: 0 } };
export const SIDE_COL = [0x4fe0ff, 0xff4f34, 0x8f9cff];
const GOLD = 0xffd24a, FLOOR = -2.6, PLAY_T = 3.4;
const P3 = FW.PLANETS.map((p) => new V3((p.x - 0.5) * 25, p.h * 0.6, (p.y - 0.5) * 10));
const RAD = FW.PLANETS.map((p) => (p.trait === "capital" ? 1.25 : 1));
const _v = new V3(), _c = new THREE.Color();
const add = (o) => Object.assign(o, { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
const lineMat = (color, opacity) => new THREE.LineBasicMaterial(add({ color, opacity }));
const fillMat = (color, opacity) => new THREE.MeshBasicMaterial(add({ color, opacity, side: THREE.DoubleSide }));
function circlePts(r, n = 48) { const a = []; for (let i = 0; i < n; i++) { const p = (i / n) * PI * 2, q = ((i + 1) / n) * PI * 2; a.push(Math.cos(p) * r, 0, Math.sin(p) * r, Math.cos(q) * r, 0, Math.sin(q) * r); } return a; }
function segGeo(arr) { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(arr, 3)); return g; }
// 위도·경도 선으로 된 구
function globeGeo(r) {
  const a = [], N = 28;
  for (const lat of [-0.9, -0.45, 0, 0.45, 0.9]) { const y = Math.sin(lat) * r, rr = Math.cos(lat) * r; for (let i = 0; i < N; i++) { const p = (i / N) * PI * 2, q = ((i + 1) / N) * PI * 2; a.push(Math.cos(p) * rr, y, Math.sin(p) * rr, Math.cos(q) * rr, y, Math.sin(q) * rr); } }
  for (let m = 0; m < 6; m++) { const th = (m / 6) * PI; for (let i = 0; i < N; i++) { const p = (i / N) * PI * 2, q = ((i + 1) / N) * PI * 2; a.push(Math.cos(p) * Math.cos(th) * r, Math.sin(p) * r, Math.cos(p) * Math.sin(th) * r, Math.cos(q) * Math.cos(th) * r, Math.sin(q) * r, Math.cos(q) * Math.sin(th) * r); } }
  return segGeo(a);
}
// 함선 꼴(뱃머리 +x). 종류마다 다른 윤곽 — 면은 옅게, 모서리 선은 또렷하게
function shipGeos() {
  const rx = (g) => g.rotateZ(-PI / 2), G = {
    cv: rx(new THREE.ConeGeometry(0.17, 0.62, 4)),
    dd: rx(new THREE.ConeGeometry(0.11, 0.8, 3)),
    sp: new THREE.OctahedronGeometry(0.25),
    cr: rx(new THREE.CylinderGeometry(0.07, 0.2, 0.86, 6)),
    ca: new THREE.BoxGeometry(1.05, 0.09, 0.4),
    bb: rx(new THREE.CylinderGeometry(0.1, 0.3, 1.2, 6)),
    fl: rx(new THREE.CylinderGeometry(0.12, 0.4, 1.5, 8)),
    pl: new THREE.CylinderGeometry(0.2, 0.26, 0.14, 8),
  }, out = {};
  for (const k in G) out[k] = { fill: G[k], edge: new THREE.EdgesGeometry(G[k]) };
  return out;
}

export class Holo {
  constructor() {
    const sc = (this.scene = new THREE.Scene());
    sc.background = new THREE.Color(0x030812);
    this.camera = new THREE.PerspectiveCamera(38, 2, 0.5, 200);
    this.az = -0.06; this.el = 0.5; this.zoom = 1; this.d0 = 26; this.vaz = 0; this.t = 0;
    this.rect = { x: 0, y: 0, w: 1, h: 1 }; this.W = 1; this.H = 1;
    this.geos = shipGeos();
    this.fill = SIDE_COL.map((c) => fillMat(c, 0.2)); this.edge = SIDE_COL.map((c) => lineMat(c, 0.95));
    this.pipGeo = new THREE.OctahedronGeometry(0.075); this.pipMat = new THREE.MeshBasicMaterial(add({ color: GOLD, opacity: 0.95 }));
    this.ringGeo = new THREE.TorusGeometry(1, 0.016, 4, 56); this.ringGeo.rotateX(PI / 2);
    this._floor(); this._planets(); this._lanes(); this._dust(); this._shots();
    this.view = null; this.playing = null; this.pulses = [];
  }

  // 바닥: 둥근 격자 + 옅은 빛 원반
  _floor() {
    const a = [];
    for (const r of [4, 8, 12, 16]) a.push(...circlePts(r, 72));
    for (let i = 0; i < 16; i++) { const p = (i / 16) * PI * 2; a.push(Math.cos(p) * 4, 0, Math.sin(p) * 4, Math.cos(p) * 16, 0, Math.sin(p) * 16); }
    const grid = new THREE.LineSegments(segGeo(a), lineMat(0x2f7fd0, 0.26)); grid.position.y = FLOOR; this.scene.add(grid);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(16, 56), new THREE.ShaderMaterial(add({
      vertexShader: "varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: "varying vec2 vU; void main(){ float d = distance(vU, vec2(0.5)) * 2.0; float a = (1.0 - smoothstep(0.0, 1.0, d)) * 0.16 + (1.0 - smoothstep(0.9, 1.0, d)) * 0.03; gl_FragColor = vec4(0.12, 0.42, 0.9, 1.0) * a; }",
    })));
    disc.rotation.x = -PI / 2; disc.position.y = FLOOR - 0.02; this.scene.add(disc);
  }
  _planets() {
    this.pl = FW.PLANETS.map((D, i) => {
      const g = new THREE.Group(), R = RAD[i]; g.position.copy(P3[i]); this.scene.add(g);
      const color = new THREE.Color(SIDE_COL[2]);
      // 속: 가장자리가 밝은 구 + 고정 주사선
      const core = new THREE.Mesh(new THREE.SphereGeometry(R, 28, 18), new THREE.ShaderMaterial(add({
        uniforms: { uC: { value: color } },
        vertexShader: "varying vec3 vN; varying vec3 vV; varying float vY; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); vY = position.y; gl_Position = projectionMatrix * mv; }",
        fragmentShader: "uniform vec3 uC; varying vec3 vN; varying vec3 vV; varying float vY; void main(){ float f = 1.0 - abs(dot(normalize(vN), normalize(vV))); float scan = 0.72 + 0.28 * smoothstep(0.35, 0.65, fract(vY * 7.0)); float a = (0.1 + 0.8 * f * f) * scan; gl_FragColor = vec4(uC * a, 1.0); }",
      })));
      const wire = new THREE.LineSegments(globeGeo(R * 1.01), lineMat(color, 0.3)); wire.material.color = color;
      const ring = new THREE.Mesh(this.ringGeo, fillMat(color, 0.95)); ring.material.color = color; ring.scale.setScalar(R * 1.55); ring.rotation.z = 0.32; ring.rotation.x = 0.12;
      const stem = new THREE.Line(segGeo([0, -R, 0, 0, FLOOR - P3[i].y, 0]), lineMat(color, 0.35)); stem.material.color = color;
      const base = new THREE.LineSegments(segGeo(circlePts(0.75, 36)), lineMat(color, 0.6)); base.material.color = color; base.position.y = FLOOR - P3[i].y;
      // 배치할 수 있는 곳: 바닥의 넓은 고리 · 고른 곳: 흰 고리 둘
      const can = new THREE.LineSegments(segGeo(circlePts(1.5, 48)), lineMat(0x9fe8ff, 0.55)); can.position.y = FLOOR - P3[i].y; can.visible = false;
      const sel = new THREE.Group();
      const s1 = new THREE.Mesh(this.ringGeo, fillMat(0xffffff, 0.9)); s1.scale.setScalar(R * 2.0);
      const s2 = new THREE.Mesh(this.ringGeo, fillMat(0xffffff, 0.7)); s2.scale.setScalar(1.9); s2.position.y = FLOOR - P3[i].y;
      sel.add(s1, s2); sel.visible = false;
      g.add(core, wire, ring, stem, base, can, sel);
      const fleet = new THREE.Group(); g.add(fleet);
      return { g, R, color, to: new THREE.Color(SIDE_COL[2]), wire, sel, can, fleet, ships: [] };
    });
  }
  _lanes() {
    this.lanes = FW.LANES.map(([a, b]) => {
      const d = _v.copy(P3[b]).sub(P3[a]).normalize(), A = P3[a].clone().addScaledVector(d, RAD[a] * 1.6), B = P3[b].clone().addScaledVector(d, -RAD[b] * 1.6);
      const m = lineMat(0x3a78c8, 0.4), l = new THREE.Line(segGeo([A.x, A.y, A.z, B.x, B.y, B.z]), m); this.scene.add(l);
      return { a, b, A, B, m };
    });
    // 항로를 따라 천천히 흐르는 점
    const n = this.lanes.length * 3, g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    this.flow = new THREE.Points(g, new THREE.PointsMaterial(add({ size: 3.2, sizeAttenuation: false, vertexColors: true, opacity: 0.85 }))); this.flow.frustumCulled = false; this.scene.add(this.flow);
  }
  _dust() {
    const N = 260, pos = new Float32Array(N * 3); let sd = 4177; const r = () => ((sd = (sd * 1664525 + 1013904223) >>> 0) / 4294967296);
    for (let i = 0; i < N; i++) { pos[i * 3] = (r() * 2 - 1) * 26; pos[i * 3 + 1] = (r() * 2 - 1) * 9 + 1; pos[i * 3 + 2] = (r() * 2 - 1) * 20; }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    this.scene.add(new THREE.Points(g, new THREE.PointsMaterial(add({ size: 1.6, sizeAttenuation: false, color: 0x6fa8ff, opacity: 0.5 }))));
  }
  _shots() {
    const N = (this.shotN = 56), g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(N * 6), 3)); g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(N * 6), 3));
    this.shotL = new THREE.LineSegments(g, new THREE.LineBasicMaterial(add({ vertexColors: true, opacity: 1 }))); this.shotL.frustumCulled = false; this.shotL.visible = false; this.scene.add(this.shotL);
    // 포탄 머리: 밝은 점 (선만으로는 가늘어 잘 보이지 않는다)
    const hg = new THREE.BufferGeometry(); hg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(N * 3), 3)); hg.setAttribute("color", new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    this.shotP = new THREE.Points(hg, new THREE.PointsMaterial(add({ size: 4.5, sizeAttenuation: false, vertexColors: true, opacity: 1 }))); this.shotP.frustumCulled = false; this.shotP.visible = false; this.scene.add(this.shotP);
    this.shots = Array.from({ length: N }, () => ({ on: false, t: 0, T: 1, a: new V3(), b: new V3(), c: 0 })); this.shotI = 0;
  }

  // 함선 한 척의 그림
  _glyph(k, s, side) {
    const o = new THREE.Group(), G = this.geos[k], sc = [1.35, 1.35, 1.7, 2.05][s];
    const body = new THREE.Group(); body.add(new THREE.Mesh(G.fill, this.fill[side]), new THREE.LineSegments(G.edge, this.edge[side])); body.scale.setScalar(sc);
    if (side) body.rotation.y = PI;
    o.add(body);
    for (let i = 0; i < (s > 1 ? s : 0); i++) { const p = new THREE.Mesh(this.pipGeo, this.pipMat); p.position.set((i - (s - 1) / 2) * 0.22, 0.36 * sc, 0); o.add(p); }
    return o;
  }
  // 화면 상태를 그림에 반영. view.planets[i] = { owner, sel, can, a: { side, list: [{ k, s }], plat }, b: { … } }
  sync(view) {
    this.view = view;
    view.planets.forEach((v, i) => {
      const P = this.pl[i];
      P.to.set(SIDE_COL[v.owner]); P.sel.visible = !!v.sel; P.can.visible = !!v.can && !v.sel;
      for (const sh of P.ships) P.fleet.remove(sh.o);
      P.ships = [];
      [v.a, v.b].forEach((F, fi) => {
        if (!F) return;
        const dir = fi ? 1 : -1, n = F.list.length;
        F.list.forEach((u, j) => {
          const big = FW.SHIPS[u.k].big, a = (j - (n - 1) / 2) * (n > 3 ? 0.52 : 0.6), rr = P.R + 1.25 + (big ? 0.3 : 0), o = this._glyph(u.k, u.s, F.side);
          o.position.set(dir * Math.cos(a) * rr, (j % 2 ? 0.22 : -0.16), Math.sin(a) * rr * 1.15);
          P.fleet.add(o); P.ships.push({ o, fi, i: j, y: o.position.y, ph: i * 1.7 + j * 0.9 + fi, k: 1, dead: false });
        });
        for (let j = 0; j < (F.plat || 0); j++) {
          const a = (j - ((F.plat - 1) / 2)) * 0.8, o = this._glyph("pl", 1, F.side);
          o.position.set(dir * Math.cos(a) * (P.R + 0.42), 0.95, Math.sin(a) * (P.R + 0.42));
          P.fleet.add(o); P.ships.push({ o, fi, i: n + j, y: 0.95, ph: j, k: 1, dead: false, pl: true });
        }
      });
    });
    const own = view.planets.map((v) => v.owner);
    for (const L of this.lanes) { const s = own[L.a] === own[L.b] ? own[L.a] : -1; L.m.color.set(s === 0 ? 0x4fd8ff : s === 1 ? 0xc8523a : 0x3a78c8); L.m.opacity = s === 0 ? 0.75 : s === 1 ? 0.6 : 0.4; L.side = s; }
  }

  // 전투 재생: report = FW.finishRound 의 보고. 끝나면 done()
  play(report, done) {
    const B = [];
    for (const f of report.fronts) {
      const P = this.pl[f.p], k = PLAY_T / Math.max(1, f.T);
      const deaths = f.deaths.length ? f.deaths.map((d) => ({ t: 0.5 + d.t * k * 0.85, fi: d.side, i: d.i })) : f.fight ? P.ships.filter((s) => s.fi === (f.win ? 1 : 0)).map((s, j) => ({ t: 1.6 + j * 0.3, fi: s.fi, i: s.i })) : [];
      B.push({ f, P, deaths, shotT: 0.3 + Math.random() * 0.2, fight: f.fight });
    }
    this.playing = { t: 0, B, done, flip: false };
    this.shotL.visible = this.shotP.visible = true;
  }
  skip() { const p = this.playing; if (!p) return; this._endPlay(); }
  _endPlay() {
    const p = this.playing; if (!p) return;
    this.playing = null; this.shotL.visible = this.shotP.visible = false; for (const s of this.shots) s.on = false;
    p.done && p.done();
  }
  _pulse(i, col) {
    const m = new THREE.Mesh(this.ringGeo, fillMat(col, 0.8)); m.position.copy(P3[i]); this.scene.add(m);
    this.pulses.push({ m, t: 0, R: this.pl[i].R });
  }
  _play(dt) {
    const p = this.playing; p.t += dt;
    for (const b of p.B) {
      const alive = (fi) => b.P.ships.filter((s) => s.fi === fi && !s.dead);
      if (b.fight && p.t < PLAY_T && (b.shotT -= dt) <= 0) {
        b.shotT = 0.07 + Math.random() * 0.07;
        const fi = Math.random() < 0.5 ? 0 : 1, A = alive(fi), T = alive(1 - fi);
        if (A.length && T.length) {
          const s = this.shots[this.shotI]; this.shotI = (this.shotI + 1) % this.shotN;
          const a = A[Math.floor(Math.random() * A.length)], t = T[Math.floor(Math.random() * T.length)];
          s.on = true; s.t = 0; s.T = 0.42; s.a.copy(a.o.position).add(b.P.g.position); s.b.copy(t.o.position).add(b.P.g.position); s.c = SIDE_COL[(fi ? b.f.bs : b.f.as) || 0];
        }
      }
      for (const d of b.deaths) if (!d.done && p.t >= d.t) { d.done = true; const s = b.P.ships.find((x) => x.fi === d.fi && x.i === d.i); if (s) s.dead = true; }
    }
    if (!p.flip && p.t >= PLAY_T) {
      p.flip = true;
      for (const b of p.B) { b.P.to.set(SIDE_COL[b.f.own1]); if (b.f.own1 !== b.f.own0 || b.fight) this._pulse(b.f.p, SIDE_COL[b.f.own1]); for (const s of b.P.ships) if (s.fi === (b.f.win ? 1 : 0) && b.fight) s.dead = true; }
    }
    if (p.t >= PLAY_T + 1.3) this._endPlay();
  }

  // 시점
  drag(dx, dy) { this.az -= dx * 0.008; this.el = Math.max(0.12, Math.min(1.4, this.el + dy * 0.006)); }
  zoomBy(k) { this.zoom = Math.max(0.5, Math.min(1.5, this.zoom * k)); }
  _cam() {
    const r = this.rect, c = this.camera, t = Math.tan((c.fov * PI) / 360);
    c.aspect = this.W / this.H;
    this.d0 = Math.max(16.4 / (t * (r.w / this.H)), 5.4 / (t * (r.h / this.H)));
    const d = this.d0 * this.zoom, ce = Math.cos(this.el);
    c.position.set(Math.sin(this.az) * ce * d, Math.sin(this.el) * d - 0.7, Math.cos(this.az) * ce * d);
    c.lookAt(0, -0.7, 0);
    c.setViewOffset(this.W, this.H, this.W / 2 - (r.x + r.w / 2), this.H / 2 - (r.y + r.h / 2), this.W, this.H);
    c.updateMatrixWorld();
  }
  // 행성 i 의 화면 자리 { x, y, r(반지름 px), z }
  screen(i, out = {}) {
    _v.copy(P3[i]).project(this.camera);
    out.x = (_v.x * 0.5 + 0.5) * this.W; out.y = (-_v.y * 0.5 + 0.5) * this.H; out.z = _v.z;
    const dist = this.camera.position.distanceTo(P3[i]);
    out.r = (RAD[i] * this.H * 0.5) / (Math.tan((this.camera.fov * PI) / 360) * dist);
    return out;
  }
  // 화면 좌표에서 가장 가까운 행성 (없으면 -1)
  pick(x, y) {
    let best = -1, bd = 1e9; const o = {};
    for (let i = 0; i < P3.length; i++) { this.screen(i, o); const d = Math.hypot(o.x - x, o.y - y), lim = Math.max(44, o.r * 2.6); if (d < lim && d < bd) { bd = d; best = i; } }
    return best;
  }

  frame(dt, rect, W, H) {
    this.rect = rect; this.W = W; this.H = H; this.t += dt;
    this._cam();
    const t = this.t;
    for (const P of this.pl) {
      P.color.lerp(P.to, Math.min(1, dt * 3));
      P.wire.rotation.y = t * 0.07;
      for (const s of P.ships) {
        s.k += ((s.dead ? 0 : 1) - s.k) * Math.min(1, dt * 5);
        s.o.visible = s.k > 0.02; s.o.scale.setScalar(Math.max(0.001, s.k));
        s.o.position.y = s.y + Math.sin(t * 0.7 + s.ph) * 0.05;
      }
    }
    // 흐르는 점
    const fp = this.flow.geometry.attributes.position, fc = this.flow.geometry.attributes.color;
    this.lanes.forEach((L, li) => { _c.set(L.side === 0 ? 0x8fe6ff : L.side === 1 ? 0xff9a7a : 0x6f9fe0); for (let j = 0; j < 3; j++) { const k = (t * 0.07 + j / 3 + li * 0.13) % 1, e = Math.sin(k * PI); _v.lerpVectors(L.A, L.B, L.side === 1 ? 1 - k : k); fp.setXYZ(li * 3 + j, _v.x, _v.y, _v.z); fc.setXYZ(li * 3 + j, _c.r * e, _c.g * e, _c.b * e); } });
    fp.needsUpdate = true; fc.needsUpdate = true;
    if (this.playing) this._play(dt);
    // 포화
    if (this.shotL.visible) {
      const sp = this.shotL.geometry.attributes.position, scol = this.shotL.geometry.attributes.color, hp = this.shotP.geometry.attributes.position, hc = this.shotP.geometry.attributes.color;
      this.shots.forEach((s, i) => {
        if (s.on && (s.t += dt) >= s.T) s.on = false;
        if (!s.on) { sp.setXYZ(i * 2, 0, -99, 0); sp.setXYZ(i * 2 + 1, 0, -99, 0); hp.setXYZ(i, 0, -99, 0); return; }
        const k = s.t / s.T, k2 = Math.min(1, k + 0.3);
        _v.lerpVectors(s.a, s.b, k); sp.setXYZ(i * 2, _v.x, _v.y, _v.z); _v.lerpVectors(s.a, s.b, k2); sp.setXYZ(i * 2 + 1, _v.x, _v.y, _v.z); hp.setXYZ(i, _v.x, _v.y, _v.z); hc.setXYZ(i, 1, 0.92, 0.75);
        _c.set(s.c); scol.setXYZ(i * 2, _c.r * 0.4, _c.g * 0.4, _c.b * 0.4); scol.setXYZ(i * 2 + 1, _c.r, _c.g, _c.b);
      });
      sp.needsUpdate = true; scol.needsUpdate = true; hp.needsUpdate = true; hc.needsUpdate = true;
    }
    // 번지는 고리 (천천히 넓어지며 사라진다)
    for (let i = this.pulses.length - 1; i >= 0; i--) {
      const u = this.pulses[i]; u.t += dt; const k = u.t / 1.1;
      if (k >= 1) { this.scene.remove(u.m); u.m.material.dispose(); this.pulses.splice(i, 1); continue; }
      u.m.scale.setScalar(u.R * (1.6 + k * 2.4)); u.m.material.opacity = 0.8 * (1 - k) * (1 - k);
    }
  }
}
