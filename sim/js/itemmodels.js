// 필드 아이템 모양 — 둥근 보석 대신 무엇인지 한눈에 알아보는 물건 모양
//  repair 수리 키트(흰 상자 + 초록 십자) · missiles 미사일 팩(받침 위 미사일 셋) · shield 실드(방패 문장)
//  boost 부스터(꼬리날개 달린 추진 통 + 노란 분사구) · overcharge 과충전(분홍 띠 배터리 + 번개) · emp EMP(손잡이 달린 방전 장치 + 집게)
//  makeItemModel(type, color) → THREE.Group (지름 약 2.4 m, 가운데가 원점). 재질은 종류별로 한 번만 만들어 함께 쓴다
import * as THREE from "../vendor/three.module.min.js";
import { toonMat } from "./toon.js";
import { modelHigh } from "./modeltier.js";
import { chamferBox } from "./unitskin.js";
import { mergeStatic } from "./mergemodel.js";

const MATS = {};
const mats = (type, color) => {
  const HI = modelHigh(), key = type + (HI ? "#h" : "");
  if (MATS[key]) return MATS[key];
  const glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(2.0) });
  // 높음: 도장 플라스틱(은은한 반사) · 밀링 금속(하늘 반사) · 고무 · 노랑 경고띠 · 구리선 — 발광은 꾸준히 켜짐
  if (HI) return (MATS[key] = {
    glow,
    white: toonMat({ color: 0xf2f4f8, spec: 0.5, shine: 60, rim: 0.4, env: 0.35, envEdge: 0.1 }),
    dark: toonMat({ color: 0x2c323e, spec: 0.5, shine: 40, rim: 0.35, env: 0.3, envEdge: 0.1 }),
    metal: toonMat({ color: 0xb4bdcb, spec: 1, shine: 110, rim: 0.4, metal: true, env: 1.2, soft: 0.5, sheen: 0.3 }),
    tint: toonMat({ color: new THREE.Color(color).multiplyScalar(0.85).getHex(), spec: 0.5, shine: 55, rim: 0.4, env: 0.3 }),
    rubber: toonMat({ color: 0x1b1d22, spec: 0.12, shine: 12, rim: 0.2 }),
    hazard: toonMat({ color: 0xe6b21c, spec: 0.45, shine: 45, rim: 0.3 }),
    copper: toonMat({ color: 0xc27a3c, spec: 0.85, shine: 75, rim: 0.3, metal: true, env: 0.7, soft: 0.4 }),
  });
  return (MATS[key] = {
    glow,
    white: toonMat({ color: 0xf2f4f8 }),
    dark: toonMat({ color: 0x2c323e }),
    metal: toonMat({ color: 0x9aa4b4 }),
    tint: toonMat({ color: new THREE.Color(color).multiplyScalar(0.85).getHex() }),
  });
};
const G = {};
const geo = (k, f) => G[k] || (G[k] = f());
const box = (w, h, d) => (modelHigh() ? geo(`cb${w},${h},${d}`, () => chamferBox(w, h, d)) : geo(`b${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d)));   // 높음: 모서리를 살짝 깎는다
const cyl = (rt, rb, h, s = 14) => geo(`c${rt},${rb},${h},${s}`, () => new THREE.CylinderGeometry(rt, rb, h, s));
const cone = (r, h, s = 14) => geo(`k${r},${h},${s}`, () => new THREE.ConeGeometry(r, h, s));
const tor = (r, t, a = 6, b = 20, arc = Math.PI * 2) => geo(`t${r},${t},${a},${b},${arc}`, () => new THREE.TorusGeometry(r, t, a, b, arc));
const cbox = (w, h, d) => geo(`cb${w},${h},${d}`, () => chamferBox(w, h, d));   // 모서리를 깎은 상자 (높음)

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

// ── 높음: 볼트·걸쇠·경첩·권선·띠·냉각 홈 같은 잔 부품을 더한다 (본체는 같다) ──
const bolt = (g, M, x, y, z, ax = "y", r = 0.035) => { const m = add(g, cyl(r, r, 0.035, 6), M.metal, x, y, z); if (ax === "z") m.rotation.x = Math.PI / 2; else if (ax === "x") m.rotation.z = Math.PI / 2; return m; };
const HI_EXTRA = {
  repair(g, M) {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(g, cbox(0.24, 0.24, 0.24), M.rubber, sx * 0.94, 0.58, sz * 0.5);          // 모서리 보호대
    for (const sx of [-0.52, 0.52]) {
      add(g, cbox(0.24, 0.34, 0.07), M.metal, sx, 0.4, 0.58); add(g, cbox(0.12, 0.1, 0.09), M.dark, sx, 0.52, 0.6); bolt(g, M, sx, 0.3, 0.62, "z");   // 앞 걸쇠
      add(g, cyl(0.06, 0.06, 0.34, 8), M.metal, sx, 0.42, -0.57).rotation.z = Math.PI / 2;                                               // 뒤 경첩
    }
    for (let x = -0.8; x <= 0.81; x += 0.32) bolt(g, M, x, 0.52, 0.565, "z", 0.028);                                                      // 뚜껑 볼트 줄
    add(g, cbox(0.5, 0.26, 0.04), M.dark, 0.56, -0.12, 0.57); add(g, cbox(0.06, 0.06, 0.05), M.glow, 0.4, -0.12, 0.6);                    // 라벨판 + 상태등(꾸준히 켜짐)
    for (let k = 0; k < 3; k++) add(g, cbox(0.5, 0.05, 0.04), M.hazard, -0.55, -0.22 + k * 0.1, 0.57);                                    // 경고 띠
    for (const sz of [-1, 1]) for (let k = -1; k <= 1; k++) add(g, cbox(0.04, 0.9, 0.04), M.dark, 1.015, -0.05, sz * 0.3 + k * 0.0 + (k === 0 ? 0 : k * 0.15));   // 옆면 리브
  },
  missiles(g, M) {
    for (const x of [-0.6, 0, 0.6]) {
      for (const y of [0.52, -0.2]) add(g, tor(0.225, 0.022, 6, 18), M.dark, x, y, 0).rotation.x = Math.PI / 2;                                // 몸통 이음 띠
      add(g, tor(0.2, 0.03, 6, 16), M.metal, x, 0.79, 0).rotation.x = Math.PI / 2;                                                           // 탄두 결합 링
      add(g, geo("seeker", () => new THREE.SphereGeometry(0.08, 8, 5)), M.dark, x, 1.3, 0);                                                    // 탐색기 창
      add(g, cbox(0.12, 0.34, 0.12), M.metal, x, -0.78, 0.25);                                                                                // 받침 걸이
    }
    for (const sx of [-0.9, 0.9]) for (const sz of [-0.46, 0.46]) bolt(g, M, sx, -0.62, sz);                                                  // 받침 볼트
    for (let k = 0; k < 6; k++) add(g, cbox(0.12, 0.18, 0.04), M.hazard, -0.8 + k * 0.32, -0.75, 0.62);                                       // 받침 앞 경고 띠
    add(g, cbox(0.3, 0.2, 0.08), M.metal, 0, -0.1, 0.42); bolt(g, M, 0, -0.1, 0.47, "z");                                                     // 묶음 띠 버클
  },
  shield(g, M) {
    // 테두리 볼트: 방패 윤곽을 따라 앞뒤 면에
    const s = new THREE.Shape();
    s.moveTo(-1.0, 0.95); s.lineTo(1.0, 0.95); s.lineTo(1.0, 0.1); s.quadraticCurveTo(0.95, -0.75, 0, -1.2); s.quadraticCurveTo(-0.95, -0.75, -1.0, 0.1); s.closePath();
    const P = s.getSpacedPoints(26);
    for (let i = 0; i < P.length - 1; i += 2) for (const z of [0.275, -0.275]) bolt(g, M, P[i].x * 0.9, P[i].y * 0.9 + 0.04, z, "z", 0.04);
    for (const z of [0.3, -0.3]) add(g, geo("shieldBoss", () => new THREE.SphereGeometry(0.15, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2)), M.metal, 0, 0.2, z).rotation.x = z > 0 ? Math.PI / 2 : -Math.PI / 2;   // 가운데 돌기
    add(g, cbox(2.1, 0.12, 0.34), M.dark, 0, 0.95, 0);                                                                                            // 윗 테
  },
  boost(g, M) {
    const r = (x) => [x, 0, 0];
    for (const x of [0.75, 0.05, -0.55]) { const m = add(g, tor(0.43, 0.02, 6, 20), M.dark, ...r(x)); m.rotation.y = Math.PI / 2; }              // 통 이음 홈
    const hose = add(g, tor(0.26, 0.045, 6, 14, Math.PI), M.rubber, 0.1, 0.43, 0); hose.rotation.z = 0; hose.rotation.x = 0;                    // 연료 호스 고리
    for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; bolt(g, M, -0.78, Math.cos(a) * 0.4, Math.sin(a) * 0.4, "x", 0.03); }        // 노즐 플랜지 볼트
    for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2 + 0.3; add(g, cbox(0.3, 0.04, 0.05), M.dark, -1.0, Math.cos(a) * 0.38, Math.sin(a) * 0.38).rotation.x = -a + Math.PI / 2; }   // 열 배출 홈
    add(g, cbox(0.2, 0.2, 0.2), M.metal, 0.55, 0.0, 0.43);                                                                                      // 연료 밸브
    bolt(g, M, 0.55, 0.0, 0.55, "z", 0.05);
  },
  overcharge(g, M) {
    for (const y of [0.78, 0.02, -0.7]) add(g, tor(0.61, 0.016, 6, 22), M.rubber, 0, y, 0).rotation.x = Math.PI / 2;                            // 수축 포장 이음
    add(g, cyl(0.24, 0.24, 0.16, 6), M.metal, 0, 1.0, 0); add(g, tor(0.2, 0.03, 6, 16), M.copper, 0, 1.1, 0).rotation.x = Math.PI / 2;           // + 단자 너트 · 구리 와셔
    for (let k = 0; k < 4; k++) { const a = (k / 4) * Math.PI * 2 + 0.4; add(g, cbox(0.07, 0.3, 0.05), M.dark, Math.cos(a) * 0.5, 0.62, Math.sin(a) * 0.5).rotation.y = -a + Math.PI / 2; }   // 배기 홈
    for (let k = 0; k < 5; k++) add(g, cbox(0.1, 0.16, 0.04), M.hazard, -0.3 + k * 0.15, -0.55, 0.61).rotation.z = 0.6;                        // 아래 경고 줄무늬
    add(g, cyl(0.1, 0.1, 0.1, 6), M.metal, 0, -0.85, 0);                                                                                       // − 단자
  },
  emp(g, M) {
    for (let k = 0; k < 7; k++) add(g, tor(0.14, 0.025, 5, 14), M.copper, 0, 0.45 + k * 0.075, 0).rotation.x = Math.PI / 2;                      // 구리 코일 권선
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { add(g, cyl(0.07, 0.07, 0.24, 8), M.metal, sx * 0.25, 0.47, sz * 0.25); add(g, cyl(0.075, 0.075, 0.04, 8), M.dark, sx * 0.25, 0.6, sz * 0.25); }   // 축전기 넷
    for (const y of [0.0, 0.18]) add(g, tor(0.46, 0.018, 5, 18), M.metal, 0, 1.12, 0).rotation.set(y * 3, y * 2, 0);                              // 코어 보호 고리 둘
    const hd = add(g, tor(0.28, 0.04, 6, 14, Math.PI), M.metal, 0.38, -0.2, 0); hd.rotation.z = -Math.PI / 2;                                  // 손잡이
    for (const sz of [-1, 1]) { bolt(g, M, -0.2, 0.1, sz * 0.36, "z", 0.03); bolt(g, M, 0.2, 0.1, sz * 0.36, "z", 0.03); }
    for (let k = 0; k < 3; k++) add(g, cbox(0.1, 0.1, 0.04), M.hazard, -0.15 + k * 0.15, -0.55, 0.36);                                          // 아래 경고
  },
};

export function makeItemModel(type, color) {
  const g = new THREE.Group(), M = mats(type, color), HI = modelHigh();
  (BUILD[type] || BUILD.repair)(g, M);
  if (HI) {
    (HI_EXTRA[type] || HI_EXTRA.repair)(g, M);
    g.userData.anim = [];   // 움직이는 부품 없음 → 같은 재질끼리 한 덩어리로 (그리기 호출을 줄인다)
    g.updateMatrixWorld(true); mergeStatic(g);
  }
  g.traverse((o) => { if (o.isMesh) o.castShadow = false; });
  return g;
}
