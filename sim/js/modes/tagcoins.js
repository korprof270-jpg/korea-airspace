// 드론 태그 공용: 코인(인스턴스 묶음 하나로 수백 개) · 큰 코인 빛무리 · 역습 코어 · 추격 드론 모형 · 맵을 읽어 코인 자리를 고르는 배치기
//  코인: 금빛 원판 + 테두리 + 양면 문양(위에서 본 쿼드콥터: 고리 안의 X 프레임과 프로펠러 넷 · 이 게임 고유 문양)
//  천천히 돌고(한 바퀴 약 3초) 둥실 뜬다. 깜빡임·빠른 맥동 없음. 큰 코인은 2.4배 크기 + 늘 같은 밝기의 부드러운 빛무리
//  매 프레임 새 객체를 만들지 않는다 (행렬·벡터는 미리 만든 것만 쓴다)
import * as THREE from "../../vendor/three.module.min.js";
import { toonMat } from "../toon.js";

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _e = new THREE.Euler();
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _d = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0), DOWN = new THREE.Vector3(0, -1, 0);
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);

// 색을 입힌 여러 도형을 한 도형으로 합친다 (정점 색)
function mergeColored(parts) {
  const pos = [], nor = [], col = [], c = new THREE.Color();
  for (const [g0, color] of parts) {
    const g = g0.index ? g0.toNonIndexed() : g0;
    const P = g.attributes.position.array, N = g.attributes.normal.array;
    c.set(color);
    for (let i = 0; i < P.length; i += 3) { pos.push(P[i], P[i + 1], P[i + 2]); nor.push(N[i], N[i + 1], N[i + 2]); col.push(c.r, c.g, c.b); }
    g0.dispose(); if (g !== g0) g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  out.computeBoundingSphere();
  return out;
}
const at = (g, x, y, z, rx = 0, ry = 0, rz = 0) => { g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz))); g.translate(x, y, z); return g; };

// 코인 도형 (반지름 1, 면이 ±Z 를 본다)
function coinGeometry() {
  const GOLD = 0xffc23a, RIM = 0xc98410, EMB = 0xfff0a6, H = Math.PI / 2, parts = [];
  parts.push([at(new THREE.CylinderGeometry(1, 1, 0.22, 30), 0, 0, 0, H), GOLD]);
  parts.push([new THREE.TorusGeometry(1, 0.085, 6, 30), RIM]);
  for (const s of [-1, 1]) {
    parts.push([at(new THREE.TorusGeometry(0.78, 0.04, 4, 26), 0, 0, 0.115 * s), RIM]);   // 안쪽 고리
    for (const r of [Math.PI / 4, -Math.PI / 4]) parts.push([at(new THREE.BoxGeometry(1.0, 0.1, 0.05), 0, 0, 0.12 * s, 0, 0, r), EMB]);   // X 프레임
    parts.push([at(new THREE.CylinderGeometry(0.16, 0.16, 0.05, 12), 0, 0, 0.125 * s, H), EMB]);   // 몸통
    for (let k = 0; k < 4; k++) { const a = Math.PI / 4 + k * H; parts.push([at(new THREE.TorusGeometry(0.17, 0.035, 4, 14), Math.cos(a) * 0.46, Math.sin(a) * 0.46, 0.12 * s), EMB]); }   // 프로펠러 고리
  }
  return mergeColored(parts);
}

// 부드러운 빛무리 텍스처 (가운데가 밝고 바깥으로 사라지는 원)
let _glowTex = null;
function glowTex() {
  if (_glowTex) return _glowTex;
  const cv = document.createElement("canvas"); cv.width = cv.height = 64;
  const g = cv.getContext("2d"), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, "rgba(255,255,255,0.9)"); gr.addColorStop(0.35, "rgba(255,255,255,0.35)"); gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  _glowTex = new THREE.CanvasTexture(cv);
  return _glowTex;
}
export function glowSprite(color, size) {
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }));
  sp.scale.setScalar(size); sp.renderOrder = 6;
  return sp;
}

// ── 코인 묶음 ──
//  add(x, y, z, value, big, life) → 칸 번호(-1 이면 가득 참) · remove(i) · update(dt, t) 회전·수명
//  칸마다: x,y,z · val(값) · big · life(0 이면 영원, 아니면 남은 초) · tag(모드가 쓰는 표시)
export class CoinField {
  constructor(scene, max = 280, o = {}) {
    this.scene = scene; this.max = max;
    this.geo = coinGeometry();
    this.mat = toonMat({ vertexColors: true, emissive: 0x8a5a00, spec: 0.9, shine: 70, metal: true, rim: 0.5, rimColor: 0xfff2b0 });
    this.mesh = new THREE.InstancedMesh(this.geo, this.mat, max);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;     // 인스턴스가 맵 전체에 흩어져 있다
    this.mesh.castShadow = false;
    for (let i = 0; i < max; i++) this.mesh.setMatrixAt(i, ZERO);
    scene.add(this.mesh);
    this.x = new Float32Array(max); this.y = new Float32Array(max); this.z = new Float32Array(max);
    this.val = new Int16Array(max); this.big = new Uint8Array(max); this.act = new Uint8Array(max);
    this.life = new Float32Array(max); this.ph = new Float32Array(max); this.tag = new Int16Array(max);
    this.n = 0;                           // 살아 있는 코인 수
    this.scale = o.scale || 1.35;         // 보통 코인 크기 배율 (지름 약 2.7m — 맵을 가리지 않게. 줍는 거리는 모드에서 크게 둔다)
    // 코인마다 은은한 금빛 빛무리 (점 하나씩, 한 번에 그린다 · 밝기 고정)
    this.haloPos = new Float32Array(max * 3).fill(-1e5);
    const hg = new THREE.BufferGeometry(); hg.setAttribute("position", new THREE.BufferAttribute(this.haloPos, 3));
    this.halo = new THREE.Points(hg, new THREE.PointsMaterial({ map: glowTex(), color: 0xffcf4a, size: 5.5 * this.scale / 2.3, transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true }));
    this.halo.frustumCulled = false; this.halo.renderOrder = 5; scene.add(this.halo);
    // 큰 코인 빛무리 (몇 개만)
    this.glows = [];
    for (let i = 0; i < 4; i++) { const sp = glowSprite(0xffd66a, 9); sp.visible = false; scene.add(sp); this.glows.push({ sp, slot: -1 }); }
    this.onExpire = null;                 // (i) => 수명이 다해 사라질 때
  }
  add(x, y, z, value = 1, big = false, life = 0, tag = 0) {
    let i = -1;
    for (let k = 0; k < this.max; k++) if (!this.act[k]) { i = k; break; }
    if (i < 0) return -1;
    this.x[i] = x; this.y[i] = y; this.z[i] = z; this.val[i] = value; this.big[i] = big ? 1 : 0; this.act[i] = 1;
    this.life[i] = life; this.ph[i] = Math.random() * 6.28; this.tag[i] = tag;
    this.n++;
    if (big) { const g = this.glows.find((q) => q.slot < 0); if (g) { g.slot = i; g.sp.visible = true; g.sp.position.set(x, y, z); } }
    return i;
  }
  remove(i) {
    if (!this.act[i]) return;
    this.act[i] = 0; this.n--;
    this.mesh.setMatrixAt(i, ZERO);
    if (this.haloPos) { this.haloPos[i * 3 + 1] = -1e5; this.halo.geometry.attributes.position.needsUpdate = true; }
    if (this.big[i]) for (const g of this.glows) if (g.slot === i) { g.slot = -1; g.sp.visible = false; }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
  clear() { for (let i = 0; i < this.max; i++) if (this.act[i]) this.remove(i); }
  pos(i, out) { return out.set(this.x[i], this.y[i], this.z[i]); }
  // (x,y,z) 에서 r 안의 코인을 모두 넘긴다: fn(i) 가 true 면 먹은 것으로 지운다
  collect(x, y, z, r, fn) {
    let got = 0;
    for (let i = 0; i < this.max; i++) {
      if (!this.act[i]) continue;
      const rr = this.big[i] ? r + 2.2 : r, dx = this.x[i] - x, dy = this.y[i] - y, dz = this.z[i] - z;
      if (dx * dx + dy * dy + dz * dz < rr * rr && fn(i) !== false) { this.remove(i); got++; }
    }
    return got;
  }
  // 가장 가까운 코인 (filter(i) 로 거를 수 있다). 없으면 -1
  nearest(x, y, z, filter = null, maxD = 1e9) {
    let best = -1, bd = maxD * maxD;
    for (let i = 0; i < this.max; i++) {
      if (!this.act[i] || (filter && !filter(i))) continue;
      const dx = this.x[i] - x, dy = (this.y[i] - y) * 1.5, dz = this.z[i] - z, d = dx * dx + dy * dy + dz * dz;
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  }
  update(dt, t) {
    const sc = this.scale;
    for (let i = 0; i < this.max; i++) {
      if (!this.act[i]) continue;
      if (this.life[i] > 0 && (this.life[i] -= dt) <= 0) { const cb = this.onExpire; this.remove(i); if (cb) cb(i); continue; }
      const big = this.big[i], k = (big ? 2.4 : 1) * sc;
      // 수명이 3초 남은 떨어진 코인은 서서히 작아진다 (깜빡임 대신)
      const fade = this.life[i] > 0 && this.life[i] < 3 ? 0.35 + 0.65 * (this.life[i] / 3) : 1;
      _e.set(0, t * 2.1 + this.ph[i], 0); _q.setFromEuler(_e);
      _p.set(this.x[i], this.y[i] + Math.sin(t * 1.3 + this.ph[i]) * 0.25, this.z[i]);
      _s.setScalar(k * fade);
      this.mesh.setMatrixAt(i, _m.compose(_p, _q, _s));
      this.haloPos[i * 3] = _p.x; this.haloPos[i * 3 + 1] = _p.y; this.haloPos[i * 3 + 2] = _p.z;
    }
    this.mesh.instanceMatrix.needsUpdate = true; this.halo.geometry.attributes.position.needsUpdate = true;
    for (const g of this.glows) if (g.slot >= 0) { g.sp.position.set(this.x[g.slot], this.y[g.slot], this.z[g.slot]); g.sp.scale.setScalar(9 + Math.sin(t * 1.4) * 0.6); }   // 4.5초 주기로 아주 조금만 숨 쉰다
  }
  dispose() {
    this.scene.remove(this.mesh); this.mesh.dispose(); this.geo.dispose(); this.mat.dispose();
    if (this.halo) { this.scene.remove(this.halo); this.halo.geometry.dispose(); this.halo.material.dispose(); }
    for (const g of this.glows) { this.scene.remove(g.sp); g.sp.material.dispose(); }
  }
}

// 운반 중인 코인 표시: 기체 위에 작은 코인 하나 (값이 클수록 조금 크게). 인스턴스 묶음 하나
export class CarryIcons {
  constructor(scene, max = 12) {
    this.scene = scene; this.max = max;
    this.geo = coinGeometry();
    this.mat = toonMat({ vertexColors: true, emissive: 0x5a3a00, spec: 0.9, shine: 70, metal: true });
    this.mesh = new THREE.InstancedMesh(this.geo, this.mat, max);
    this.mesh.frustumCulled = false;
    for (let i = 0; i < max; i++) this.mesh.setMatrixAt(i, ZERO);
    scene.add(this.mesh);
  }
  // list: [{ pos, n, hide }] — n 개를 든 기체마다 하나
  update(list, t) {
    for (let i = 0; i < this.max; i++) {
      const a = list[i];
      if (!a || a.n <= 0 || a.hide) { this.mesh.setMatrixAt(i, ZERO); continue; }
      _e.set(0, t * 2.4 + i, 0); _q.setFromEuler(_e);
      _p.set(a.pos.x, a.pos.y + 2.4, a.pos.z);
      _s.setScalar(0.55 + Math.min(0.75, a.n * 0.05));
      this.mesh.setMatrixAt(i, _m.compose(_p, _q, _s));
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
  dispose() { this.scene.remove(this.mesh); this.mesh.dispose(); this.geo.dispose(); this.mat.dispose(); }
}

// ── 역습 코어: 하늘색 결정 + 직각으로 도는 보랏빛 고리 둘 + 빛무리 (코인과 확실히 다른 모양·색) ──
export function makeCore() {
  const g = new THREE.Group();
  const gem = new THREE.Mesh(new THREE.IcosahedronGeometry(1.0, 0), toonMat({ color: 0x5ff0ff, emissive: 0x0a6a80, spec: 0.8, shine: 60, rim: 0.6, flat: true }));
  const rmat = toonMat({ color: 0xc58cff, emissive: 0x4a1a80, spec: 0.5 });
  const r1 = new THREE.Mesh(new THREE.TorusGeometry(1.7, 0.09, 6, 36), rmat), r2 = new THREE.Mesh(new THREE.TorusGeometry(1.95, 0.07, 6, 36), rmat);
  r2.rotation.x = Math.PI / 2;
  const glow = glowSprite(0x6ff6ff, 8.5);
  g.add(gem, r1, r2, glow);
  return {
    group: g,
    update(dt, t) { gem.rotation.y += dt * 0.7; gem.rotation.x = Math.sin(t * 0.5) * 0.3; r1.rotation.y += dt * 0.5; r2.rotation.z += dt * 0.4; gem.position.y = Math.sin(t * 1.2) * 0.3; },
    dispose() { g.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); },
  };
}

// ── 추격 드론 모형 (팩맨식): 둥근 몸통 + 검은 눈가리개 띠와 가로 눈빛 + 네 팔 끝 회전날개 + 꼬리 지느러미 둘 ──
//  setFright(k): 0 = 원래 색, 1 = 겁먹은 파랑 (k 를 서서히 바꿔 깜빡임 없이 되돌아온다)
export function makeChaserModel(color) {
  const g = new THREE.Group();
  const base = new THREE.Color(color), blue = new THREE.Color(0x3a6dff), white = new THREE.Color(0xeaf4ff), eyeBase = new THREE.Color(0xfff6d0);
  const body = toonMat({ color, spec: 0.6, shine: 50, rim: 0.7, rimColor: 0xffffff });
  const dark = toonMat({ color: 0x1a1e28, spec: 0.5, shine: 40, rim: 0.3 });
  const eyeM = new THREE.MeshBasicMaterial({ color: eyeBase });
  const rotorM = new THREE.MeshBasicMaterial({ color: 0xdfe8f4, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide });
  const hull = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), body); hull.scale.set(1.15, 0.8, 1.15); hull.castShadow = true;
  const visor = new THREE.Mesh(new THREE.CylinderGeometry(1.17, 1.17, 0.42, 22, 1, true, Math.PI * 0.6, Math.PI * 0.8), dark);
  visor.rotation.y = Math.PI; visor.position.y = 0.12;
  const eye = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.12, 0.08), eyeM); eye.position.set(0, 0.14, -1.18);
  g.add(hull, visor, eye);
  const rotors = [];
  for (let k = 0; k < 4; k++) {
    const a = Math.PI / 4 + k * Math.PI / 2, x = Math.cos(a) * 1.55, z = Math.sin(a) * 1.55;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.14, 0.18), dark); arm.position.set(Math.cos(a) * 1.05, 0.1, Math.sin(a) * 1.05); arm.rotation.y = -a;
    const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.3, 10), body); pod.position.set(x, 0.18, z);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(0.62, 18), rotorM); disc.rotation.x = -Math.PI / 2; disc.position.set(x, 0.36, z);
    g.add(arm, pod, disc); rotors.push(disc);
  }
  for (const s of [-1, 1]) { const fin = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.5, 0.55), body); fin.position.set(0.35 * s, 0.55, 0.75); fin.rotation.z = 0.35 * s; g.add(fin); }
  // 잘 보이게: 몸통 테두리(뒷면만 그린 조금 큰 껍질, 밝기 고정) + 같은 색 빛무리
  const lineM = new THREE.MeshBasicMaterial({ color: base.clone().lerp(new THREE.Color(0xffffff), 0.25), side: THREE.BackSide, fog: false });
  const line = new THREE.Mesh(hull.geometry, lineM); line.scale.set(1.15 * 1.16, 0.8 * 1.22, 1.15 * 1.16); g.add(line);
  const halo = glowSprite(color, 9); halo.material.opacity = 0.6; halo.material.fog = false; g.add(halo);
  g.scale.setScalar(2);   // 예전보다 2배 크게
  let fk = -1;
  return {
    group: g,
    tick(dt) { for (const r of rotors) r.rotation.z += dt * 24; },   // 반투명 회전날개 원판 (밝기 변화 없음)
    setFright(k) {
      if (Math.abs(k - fk) < 0.01) return;
      fk = k;
      body.color.copy(base).lerp(blue, k); eyeM.color.copy(eyeBase).lerp(white, k); lineM.color.copy(base).lerp(new THREE.Color(0xffffff), 0.25).lerp(blue, k); halo.material.color.copy(base).lerp(blue, k);
    },
    dispose() { g.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); body.dispose(); dark.dispose(); eyeM.dispose(); rotorM.dispose(); lineM.dispose(); halo.material.dispose(); },
  };
}

// ── 시드 난수 (단계마다 같은 배치) ──
export function seeded(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// 맵의 비행로(*-outer.js 의 LANES: 배열 또는 객체, 원소는 점 배열 또는 { pts })를 점 배열 목록으로
export function laneList(L) {
  if (!L) return [];
  const arr = Array.isArray(L) ? L : Object.values(L);
  return arr.map((e) => (Array.isArray(e) ? e : e && e.pts)).filter((p) => Array.isArray(p) && p.length > 1);
}

// ── 코인 자리 고르기 ──
//  world: World · o: { cx, cz, R, n, weights: STYLES[...], lanes: [[x,z]...] 목록, avoid: [{x,z,r}], rand, spacing }
//  반환: [{ x, y, z, kind }] — 모두 충돌체 밖이고(반경 1.4m 여유) 하늘이나 열린 곳으로 이어지는 자리
export function layoutCoins(world, o) {
  const col = world.col, rand = o.rand || Math.random, R = o.R, cx = o.cx || 0, cz = o.cz || 0, sp = o.spacing || 3.4;
  const B = world.def && world.def.bounds, lim = world.size - 14, top = B && B[2] ? B[2] - 4 : world.ceiling - 6, lx = B ? B[0] - 6 : lim, lz = B ? B[1] - 6 : lim;   // 실내 맵은 벽 안쪽까지만
  const out = [], W = o.weights || { open: 1 };
  const free = (x, y, z, r = 1.4) => { _v.set(x, y, z); return !col.blocked(_v, r); };
  const inside = (x, z) => Math.abs(x) < lx && Math.abs(z) < lz && Math.hypot(x - cx, z - cz) <= R + 6 && !(o.avoid || []).some((a) => Math.hypot(x - a.x, z - a.z) < a.r);
  const spaced = (x, y, z) => { for (const c of out) { const dx = c.x - x, dy = c.y - y, dz = c.z - z; if (dx * dx + dy * dy + dz * dz < sp * sp) return false; } return true; };
  // 위로 열려 있나 (하늘까지 막힘 없음)
  const sky = (x, y, z) => { _v.set(x, y, z); return col.raycast(_v, UP, Math.min(70, Math.max(2, top - y)), 1.0, 0.3) < 0; };
  // 드론이 들어갈 수 있는 자리인가: 하늘이 보이거나, 옆으로 보이는 열린 곳(한두 번 건너)에서 하늘이 보이면 된다
  const reach = (x, y, z) => {
    if (sky(x, y, z)) return true;
    const hop = (px, py, pz, dist, depth) => {
      for (let k = 0; k < 8; k++) {
        const a = k * Math.PI / 4 + 0.2;
        for (const dd of dist) {
          const qx = px + Math.cos(a) * dd, qz = pz + Math.sin(a) * dd;
          _w.set(px, py, pz); _d.set(qx, py, qz);
          if (Math.abs(qx) > lx + 4 || Math.abs(qz) > lz + 4 || !free(qx, py, qz, 1.2) || !col.visible(_w, _d, 1.0)) continue;
          if (sky(qx, py, qz)) return true;
          if (depth > 0 && hop(qx, py, qz, [10], depth - 1)) return true;
        }
      }
      return false;
    };
    return hop(x, y, z, [8, 16], 1);
  };
  const ok = (x, y, z, r = 1.4) => y < top && y > world.h(x, z) + 1.2 && inside(x, z) && free(x, y, z, r) && spaced(x, y, z) && reach(x, y, z);
  const push = (x, y, z, kind) => { out.push({ x, y, z, kind }); return true; };
  const disc = () => { const a = rand() * Math.PI * 2, r = Math.sqrt(rand()) * R; return [cx + Math.cos(a) * r, cz + Math.sin(a) * r]; };
  // 한 줄로 늘어선 코인 (팩맨 느낌): 시작점 + 방향, 각 자리마다 따로 검사
  const chain = (x, y, z, dx, dz, n, step, kind, yFn = null) => {
    let c = 0;
    for (let k = 0; k < n && out.length < o.n; k++) {
      const px = x + dx * step * k, pz = z + dz * step * k, py = yFn ? yFn(px, pz) : y;
      if (ok(px, py, pz)) { push(px, py, pz, kind); c++; } else if (k === 0) return 0;
    }
    return c;
  };
  // 방식별 만들기: 하나 이상 놓으면 true
  const gaps = (world.gaps || []).filter((g) => inside(g.pos.x, g.pos.z)).sort(() => rand() - 0.5);
  let gi = 0;
  const used = new Set();
  const lanes = [];
  for (const pts of o.lanes || []) for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
    if (inside(ax, az) || inside(bx, bz) || inside((ax + bx) / 2, (az + bz) / 2)) lanes.push([ax, az, bx, bz]);
  }
  const make = {
    open: () => { const [x, z] = disc(), a = rand() * Math.PI * 2, h0 = 3 + rand() * 9; return chain(x, 0, z, Math.cos(a), Math.sin(a), 3 + ((rand() * 3) | 0), 5, "open", (px, pz) => world.h(px, pz) + h0) > 0; },
    high: () => { const [x, z] = disc(), y = Math.min(top - 4, world.h(x, z) + 22 + rand() * 18); return ok(x, y, z) && push(x, y, z, "high"); },
    lane: () => {
      if (!lanes.length) return make.open();
      const [ax, az, bx, bz] = lanes[(rand() * lanes.length) | 0], L = Math.hypot(bx - ax, bz - az), t = rand();
      const ux = (bx - ax) / L, uz = (bz - az) / L, h0 = 3.5 + rand() * 3;
      return chain(ax + (bx - ax) * t, 0, az + (bz - az) * t, ux, uz, 4, 6, "lane", (px, pz) => Math.max(world.h(px, pz), -0.5) + h0) > 0;
    },
    gap: () => {
      for (let tries = 0; tries < gaps.length; tries++) {
        const g = gaps[gi++ % Math.max(1, gaps.length)];
        if (!g || used.has(g)) continue;
        used.add(g);
        let c = 0;
        for (const lz of [0, -5, 5]) {
          _v.set(0, -g.h * 0.15, lz).applyQuaternion(g.q).add(g.pos);
          const x = _v.x, y = _v.y, z = _v.z;   // ok() 가 _v 를 덮어쓴다
          if (ok(x, y, z, 1.2)) { push(x, y, z, "gap"); c++; }
        }
        if (c) return true;
      }
      return false;
    },
    roof: () => {
      for (let tries = 0; tries < 30; tries++) {
        const [x, z] = disc(), gy = world.h(x, z), y0 = Math.min(top, gy + 95);
        _v.set(x, y0, z);
        const d = col.raycast(_v, DOWN, y0 - gy - 0.5, 0.5, 0.05);
        if (d < 0) continue;
        const roof = y0 - d;
        if (roof - gy < 5) continue;
        if (ok(x, roof + 2.3, z, 1.3) && free(x, roof + 5, z, 1.3)) { push(x, roof + 2.3, z, "roof"); return true; }
      }
      return false;
    },
    low: () => {
      for (let tries = 0; tries < 45; tries++) {
        const [x, z] = disc(), y = Math.max(world.h(x, z), -0.5) + 2.2;
        if (!free(x, y, z, 1.3)) continue;
        _v.set(x, y, z);
        const d = col.raycast(_v, UP, 14, 0.5, 0.05);
        if (d < 2.2) continue;   // 머리 위가 막혀 있어야 '구조물 밑'
        if (ok(x, y, z, 1.3)) { push(x, y, z, "low"); return true; }
      }
      return false;
    },
    tight: () => {
      for (let tries = 0; tries < 45; tries++) {
        const [x, z] = disc(), y = world.h(x, z) + 4 + rand() * 10;
        if (!free(x, y, z, 1.4)) continue;
        _v.set(x, y, z);
        if (col.nearest(_v, 5) > 3.3) continue;   // 벽에 바짝 붙은 곳
        if (ok(x, y, z, 1.4)) { push(x, y, z, "tight"); return true; }
      }
      return false;
    },
  };
  const keys = Object.keys(W).filter((k) => W[k] > 0 && make[k]), sum = keys.reduce((q, k) => q + W[k], 0);
  const pick = () => { let r = rand() * sum; for (const k of keys) if ((r -= W[k]) <= 0) return k; return keys[0] || "open"; };
  for (let guard = 0; out.length < o.n && guard < o.n * 12; guard++) {
    const k = pick();
    if (!make[k]()) make.open();
  }
  return out;
}

// 가운데에서 가까운 열린 자리 (출발·집 자리): 지면 위 h m, 막히지 않은 곳
export function openSpot(world, x, z, h = 6, rand = Math.random, maxR = 30) {
  for (let i = 0; i < 40; i++) {
    const a = rand() * Math.PI * 2, r = i === 0 ? 0 : rand() * maxR, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
    const lim = world.size - 15, B = world.def && world.def.bounds;
    if (Math.abs(px) > (B ? B[0] - 8 : lim) || Math.abs(pz) > (B ? B[1] - 8 : lim)) continue;
    const py = Math.max(world.h(px, pz), -0.5) + h;
    _v.set(px, py, pz);
    if (!world.col.blocked(_v, 3)) return new THREE.Vector3(px, py, pz);
  }
  for (let y = world.h(x, z) + h; y < world.ceiling - 5; y += 4) { _v.set(x, y, z); if (!world.col.blocked(_v, 3)) return _v.clone(); }
  return new THREE.Vector3(x, world.h(x, z) + h, z);
}

// 맵별 주 비행로 (재디자인 맵의 *-outer.js). 없는 맵은 빈 목록 → 비행로 코인 대신 빈 하늘
import { LANES as L_ail } from "../maps/ail-outer.js";
import { LANES as L_aildune } from "../maps/aildune-outer.js";
import { LANES as L_ailsea } from "../maps/ailsea-outer.js";
import { LANES as L_ailsky } from "../maps/ailsky-outer.js";
import { LANES as L_ailwood } from "../maps/ailwood-outer.js";
import { LANES as L_airbase } from "../maps/airbase-outer.js";
import { LANES as L_canyon } from "../maps/canyon-outer.js";
import { LANES as L_empire } from "../maps/empire-outer.js";
import { LANES as L_factory } from "../maps/factory-outer.js";
import { LANES as L_foundry } from "../maps/foundry-outer.js";
import { LANES as L_frost } from "../maps/frost-outer.js";
import { LANES as L_island } from "../maps/island-outer.js";
import { LANES as L_moon } from "../maps/moon-outer.js";
import { LANES as L_orbit } from "../maps/orbit-outer.js";
import { LANES as L_outpost } from "../maps/outpost-outer.js";
import { LANES as L_snow } from "../maps/snow-outer.js";
import { LANES as L_spaceport } from "../maps/spaceport-outer.js";
import { LANES as L_vault } from "../maps/vault-outer.js";
const MAP_LANES = { ail: L_ail, aildune: L_aildune, ailsea: L_ailsea, ailsky: L_ailsky, ailwood: L_ailwood, airbase: L_airbase, canyon: L_canyon, empire: L_empire, factory: L_factory,
  foundry: L_foundry, frost: L_frost, island: L_island, moon: L_moon, orbit: L_orbit, outpost: L_outpost, snow: L_snow, spaceport: L_spaceport, vault: L_vault };
export const mapLanes = (id) => laneList(MAP_LANES[id]);
