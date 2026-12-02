// 필드 아이템 모양 — 둥근 보석 대신 무엇인지 한눈에 알아보는 물건 모양
//  repair 수리 키트(흰 상자 + 초록 십자) · missiles 미사일 팩(받침 위 미사일 셋) · shield 실드(방패 문장)
//  boost 부스터(꼬리날개 달린 추진 통 + 노란 분사구) · overcharge 과충전(분홍 띠 배터리 + 번개) · emp EMP(손잡이 달린 방전 장치 + 집게)
//  makeItemModel(type, color) → THREE.Group (지름 약 2.4 m, 가운데가 원점). 재질은 종류별로 한 번만 만들어 함께 쓴다
import * as THREE from "../vendor/three.module.min.js";
import { toonMat } from "./toon.js";

const MATS = {};
const mats = (type, color) => {
  if (MATS[type]) return MATS[type];
  const glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(2.0) });
  return (MATS[type] = {
    glow,
    white: toonMat({ color: 0xf2f4f8 }),
    dark: toonMat({ color: 0x2c323e }),
    metal: toonMat({ color: 0x9aa4b4 }),
    tint: toonMat({ color: new THREE.Color(color).multiplyScalar(0.85).getHex() }),
  });
};
const G = {};
const geo = (k, f) => G[k] || (G[k] = f());
const box = (w, h, d) => geo(`b${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d));
const cyl = (rt, rb, h, s = 14) => geo(`c${rt},${rb},${h},${s}`, () => new THREE.CylinderGeometry(rt, rb, h, s));
const cone = (r, h, s = 14) => geo(`k${r},${h},${s}`, () => new THREE.ConeGeometry(r, h, s));

function add(g, geom, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(geom, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); g.add(m); return m;
}

const BUILD = {
  repair(g, M) {
    add(g, box(2.0, 1.3, 1.1), M.white);                       // 상자
    add(g, box(2.06, 0.14, 1.16), M.dark, 0, 0.42, 0);          // 뚜껑 이음
    add(g, box(0.9, 0.16, 0.2), M.dark, 0, 0.78, 0);            // 손잡이
    add(g, box(0.16, 0.3, 0.2), M.dark, -0.38, 0.66, 0); add(g, box(0.16, 0.3, 0.2), M.dark, 0.38, 0.66, 0);
    for (const s of [-1, 1]) {                                  // 앞뒤 초록 십자
      add(g, box(0.9, 0.28, 0.06), M.glow, 0, -0.05, s * 0.57);
      add(g, box(0.28, 0.9, 0.06), M.glow, 0, -0.05, s * 0.57);
    }
  },
  missiles(g, M) {
    add(g, box(2.0, 0.22, 1.2), M.dark, 0, -0.75, 0);           // 받침
    for (const x of [-0.6, 0, 0.6]) {
      add(g, cyl(0.22, 0.22, 1.5), M.white, x, 0.05, 0);        // 몸통
      add(g, cone(0.22, 0.5), M.glow, x, 1.05, 0);              // 탄두(주황)
      add(g, box(0.6, 0.3, 0.05), M.tint, x, -0.55, 0);         // 꼬리날개
      add(g, box(0.05, 0.3, 0.6), M.tint, x, -0.55, 0);
    }
    add(g, box(2.0, 0.12, 0.16), M.metal, 0, -0.1, 0.25);       // 묶는 띠
  },
  shield(g, M) {
    // 방패: 위는 넓고 아래로 좁아지는 판 + 흰 테 + 가운데 빛나는 문장
    const s = new THREE.Shape();
    s.moveTo(-1.0, 0.95); s.lineTo(1.0, 0.95); s.lineTo(1.0, 0.1); s.quadraticCurveTo(0.95, -0.75, 0, -1.2); s.quadraticCurveTo(-0.95, -0.75, -1.0, 0.1); s.closePath();
    const plate = geo("shieldPlate", () => { const e = new THREE.ExtrudeGeometry(s, { depth: 0.22, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.08, bevelSegments: 1 }); e.translate(0, 0, -0.11); return e; });
    add(g, plate, M.white);
    const inner = geo("shieldInner", () => { const e = new THREE.ShapeGeometry(s); e.scale(0.72, 0.72, 1); return e; });
    add(g, inner, M.tint, 0, 0.02, 0.2); add(g, inner, M.tint, 0, 0.02, -0.2, 0, Math.PI, 0);
    for (const z of [0.23, -0.23]) { add(g, box(0.22, 0.95, 0.04), M.glow, 0, 0.05, z); add(g, box(0.75, 0.22, 0.04), M.glow, 0, 0.2, z); }
  },
  boost(g, M) {
    // 옆으로 누운 추진 통: 앞 코, 몸통의 노란 띠, 뒤 노즐과 빛나는 분사
    const r = (x) => [x, 0, 0, 0, 0, Math.PI / 2];
    add(g, cyl(0.42, 0.42, 1.5), M.white, ...r(0));
    add(g, cone(0.42, 0.6), M.dark, ...r(1.05)).rotation.z = -Math.PI / 2;
    add(g, cyl(0.44, 0.44, 0.16), M.glow, ...r(0.35)); add(g, cyl(0.44, 0.44, 0.16), M.glow, ...r(-0.25));
    add(g, cyl(0.3, 0.46, 0.4), M.metal, ...r(-0.95));
    add(g, cone(0.3, 0.9), M.glow, ...r(-1.55)).rotation.z = Math.PI / 2;   // 분사 불꽃
    for (const a of [0, 1, 2, 3]) { const t = (a * Math.PI) / 2; add(g, box(0.5, 0.38, 0.06), M.tint, -0.6, Math.cos(t) * 0.55, Math.sin(t) * 0.55, t, 0, 0); }   // 꼬리날개 넷
  },
  overcharge(g, M) {
    add(g, cyl(0.6, 0.6, 1.6, 18), M.dark);                    // 배터리 몸통
    add(g, cyl(0.62, 0.62, 0.22, 18), M.glow, 0, 0.35, 0); add(g, cyl(0.62, 0.62, 0.22, 18), M.glow, 0, -0.3, 0);
    add(g, cyl(0.28, 0.28, 0.25, 12), M.metal, 0, 0.92, 0);    // + 단자
    // 앞뒤 번개 표시
    for (const z of [0.62, -0.62]) {
      add(g, box(0.16, 0.55, 0.04), M.white, 0.08, 0.28, z, 0, 0, -0.45);
      add(g, box(0.16, 0.55, 0.04), M.white, -0.08, -0.12, z, 0, 0, -0.45);
      add(g, box(0.36, 0.13, 0.04), M.white, 0, 0.08, z);
    }
  },
  emp(g, M) {
    add(g, box(0.7, 1.1, 0.7), M.dark, 0, -0.2, 0);            // 본체
    add(g, box(0.76, 0.14, 0.76), M.glow, 0, 0.1, 0); add(g, box(0.76, 0.14, 0.76), M.glow, 0, -0.45, 0);
    add(g, cyl(0.12, 0.12, 0.7, 8), M.metal, 0, 0.7, 0);       // 가운데 기둥
    add(g, geo("empCore", () => new THREE.IcosahedronGeometry(0.32, 0)), M.glow, 0, 1.12, 0);
    for (const a of [0, 1, 2]) {                                // 방전 집게 셋
      const ang = (a / 3) * Math.PI * 2, x = Math.cos(ang) * 0.48, z = Math.sin(ang) * 0.48;
      add(g, cyl(0.06, 0.06, 0.9, 6), M.metal, x, 0.55, z, Math.sin(ang) * 0.4, 0, -Math.cos(ang) * 0.4);
      add(g, geo("empTip", () => new THREE.SphereGeometry(0.1, 8, 6)), M.glow, x * 1.45, 0.98, z * 1.45);
    }
  },
};

export function makeItemModel(type, color) {
  const g = new THREE.Group(), M = mats(type, color);
  (BUILD[type] || BUILD.repair)(g, M);
  g.traverse((o) => { if (o.isMesh) o.castShadow = false; });
  return g;
}
