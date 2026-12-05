// 높음(HIGH) 전용: 특수 기체(방패기·저격기·모함기)의 잔 부품. 재질별로 한 덩어리로 합쳐 그리기 호출 3회만 더한다
// combat.js decorKind 가 부른다. 진영(기계 = 산업 장갑·경고띠, 외계 = 키틴 돌기·생체 발광점)에 따라 겉모양을 바꾼다
import * as THREE from "../vendor/three.module.min.js";
import { toonMat } from "./toon.js";

const PI = Math.PI;
let MT = null;
function mats() {
  return MT || (MT = {
    dark: toonMat({ color: 0x2a2f38, spec: 0.5, shine: 45, rim: 0.35, env: 0.3 }),
    metal: toonMat({ color: 0xaab3c2, spec: 1, shine: 100, rim: 0.4, metal: true, env: 1.0, soft: 0.5 }),
    chitin: toonMat({ color: 0x2a1650, spec: 0.7, shine: 70, rim: 0.8, rimColor: 0xc060ff }),
    haz: toonMat({ color: 0xe6b21c, spec: 0.4, shine: 40, rim: 0.3 }),
    glowC: new THREE.MeshBasicMaterial({ color: new THREE.Color(0x7fe6ff).multiplyScalar(2) }),
    glowA: new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffb300).multiplyScalar(2) }),
    glowR: new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff2040).multiplyScalar(2.2) }),
    glowP: new THREE.MeshBasicMaterial({ color: new THREE.Color(0xe0b0ff).multiplyScalar(2.2) }),
  });
}
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
class Bag {
  constructor() { this.by = new Map(); }
  add(mk, geo, p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1]) {
    _q.setFromEuler(_e.set(r[0], r[1], r[2]));
    _m.compose(_p.set(p[0], p[1], p[2]), _q, _s.set(s[0], s[1], s[2]));
    const g = geo.clone(); g.applyMatrix4(_m);
    (this.by.get(mk) || this.by.set(mk, []).get(mk)).push(g);
  }
  flush(model) {
    const M = mats();
    for (const [mk, list] of this.by) {
      let nv = 0, ni = 0;
      for (const g of list) { nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
      const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), idx = new Uint32Array(ni); let vo = 0, io = 0;
      for (const g of list) {
        pos.set(g.attributes.position.array, vo * 3); nor.set(g.attributes.normal.array, vo * 3);
        if (g.index) for (let i = 0; i < g.index.count; i++) idx[io++] = vo + g.index.getX(i); else for (let i = 0; i < g.attributes.position.count; i++) idx[io++] = vo + i;
        vo += g.attributes.position.count; g.dispose();
      }
      const bg = new THREE.BufferGeometry();
      bg.setAttribute("position", new THREE.BufferAttribute(pos, 3)); bg.setAttribute("normal", new THREE.BufferAttribute(nor, 3)); bg.setIndex(new THREE.BufferAttribute(idx, 1)); bg.computeBoundingSphere();
      const me = new THREE.Mesh(bg, M[mk]); me.castShadow = mk === "dark" || mk === "metal" || mk === "chitin"; me.userData.keep = true; model.add(me);
    }
  }
}
const bx = (w, h, d) => new THREE.BoxGeometry(w, h, d), cy = (a, b, h, n = 8) => new THREE.CylinderGeometry(a, b, h, n), sp = (r) => new THREE.SphereGeometry(r, 6, 4), cn = (r, h, n = 6) => new THREE.ConeGeometry(r, h, n), to = (R, r, n = 14) => new THREE.TorusGeometry(R, r, 4, n);
const XR = [PI / 2, 0, 0];

export function hiKindDecor(model, kind, s) {
  const alien = model.userData.faction === "ail", B = new Bag(), body = alien ? "chitin" : "dark", acc = alien ? "glowP" : "haz";
  if (kind === "shield") {
    // 방패 방출기: 앞쪽 테두리를 따라 기둥 여섯 개와 꾸준한 청색 발광 끝, 안쪽 지지 살
    const R = 1.5 * s * Math.sin(PI * 0.42), z0 = -0.35 * s - 1.5 * s * Math.cos(PI * 0.42);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * PI * 2 + PI / 6, x = Math.cos(a) * R, y = Math.sin(a) * R;
      B.add(body, alien ? cn(0.1 * s, 0.5 * s, 5) : bx(0.12 * s, 0.12 * s, 0.5 * s), [x, y, z0 + 0.15 * s], alien ? [-PI / 2, 0, 0] : [0, 0, a]);
      B.add("glowC", sp(0.07 * s), [x, y, z0 - 0.12 * s]);
      B.add("metal", cy(0.025 * s, 0.025 * s, R * 0.98), [x * 0.5, y * 0.5, z0 + 0.4 * s], [0, 0, a - PI / 2]);
    }
    B.add("metal", to(R * 0.98, 0.025 * s, 28), [0, 0, z0 + 0.04 * s]);
    B.add(acc, bx(0.5 * s, 0.05 * s, 0.4 * s), [0, 0.36 * s, -0.1 * s]);
  } else if (kind === "sniper") {
    // 포신: 총구 제동기(홈) · 방열 고리 · 이각 · 조준경 통
    const z = -2.9 * s;
    B.add("metal", cy(0.13 * s, 0.13 * s, 0.38 * s, 8), [0, -0.12 * s, z - 0.12 * s], XR);
    for (let i = 0; i < 3; i++) B.add("dark", bx(0.3 * s, 0.03 * s, 0.05 * s), [0, -0.12 * s, z - 0.02 * s - i * 0.1 * s]);
    for (let i = 0; i < 5; i++) B.add(i % 2 ? "metal" : body, to(0.09 * s, 0.018 * s, 8), [0, -0.12 * s, -0.9 * s - i * 0.34 * s]);
    for (const sx of [-1, 1]) B.add("metal", cy(0.012 * s, 0.012 * s, 0.9 * s, 5), [sx * 0.18 * s, -0.42 * s, -1.2 * s], [0.4, 0, sx * 0.4]);
    B.add("metal", cy(0.07 * s, 0.07 * s, 0.7 * s, 8), [0, 0.3 * s, -0.8 * s], XR);
    B.add("glowR", cy(0.055 * s, 0.055 * s, 0.03 * s, 8), [0, 0.3 * s, -1.17 * s], XR);
    B.add(body, bx(0.18 * s, 0.14 * s, 0.3 * s), [0, 0.2 * s, -0.8 * s]);
  } else if (kind === "carrier") {
    // 격납 포드: 해치 선·볼트·경고띠·뒤 추진구
    for (const x of [-0.75, 0.75]) {
      const X = x * s;
      B.add(body, bx(0.5 * s, 0.02 * s, 0.9 * s), [X, -0.82 * s, 0]);
      B.add("metal", bx(0.02 * s, 0.4 * s, 1.5 * s), [X + Math.sign(x) * 0.36 * s, -0.55 * s, 0]);
      for (let i = 0; i < 4; i++) B.add("metal", sp(0.025 * s), [X + Math.sign(x) * 0.37 * s, -0.4 * s, (-0.7 + i * 0.47) * s]);
      B.add(acc, bx(0.5 * s, 0.03 * s, 0.14 * s), [X, -0.3 * s, 0.7 * s]);
      B.add("dark", cy(0.16 * s, 0.2 * s, 0.14 * s, 8), [X, -0.55 * s, 1.0 * s], XR);
      B.add(alien ? "glowP" : "glowA", cy(0.12 * s, 0.12 * s, 0.03 * s, 8), [X, -0.55 * s, 1.08 * s], XR);
    }
  }
  B.flush(model);
}
