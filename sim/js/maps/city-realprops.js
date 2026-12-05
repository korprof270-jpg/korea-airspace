// 네온 시티 반실사 거리 소품·나무('높음' 품질 · world.real 일 때만 city.js 가 켠다)
//  · 빌드 시작에 realProps(w) 로 월드 배치 함수를 잠깐 감싸고, 끝에 realPropsFinish(w) 로 되돌린다
//    - 나뭇잎(foliage 덩어리) → 알파 테스트 잎 카드 묶음(종류별 잎 아틀라스, 둥근 법선으로 입체 음영). 바람 흔들림 없음(정지)
//    - 굵은 네온 막대(발광 상자·막대) → 가늘고 조금 어두운 선. 고리 네온은 city-kit.js ring 이 가늘게 그린다
//    - 가로등 → 가는 금속 기둥·굽은 팔·납작한 등기구 + 바닥의 따뜻한/차가운 빛 웅덩이 (빛줄기 원뿔 없음)
//  · 충돌체는 하나도 바꾸지 않는다: 원래 함수를 그대로 부르되 화면용 배치만 막는 mute() 를 쓴다
//  · 맵 난수(w.rand)는 건드리지 않는다: 이 모듈의 모양 난수는 따로 씨앗을 둔 rng / 위치 해시
//  · 깜박임 없음: 시간에 따라 변하는 값이 없다
import * as THREE from "../../vendor/three.module.min.js";
import { TRS, G } from "./city-kit.js";

import { mute, hsh, kitBegin } from "./real-kit.js";
export { mute };

const DEG = Math.PI / 180;
const _c = new THREE.Color();

// ── 설치 / 마무리: 공용 층(real-kit.js)은 World 가 켜고 끈다. 여기서는 도시 전용 추가분만 ──
export function realProps(w) { kitBegin(w); }   // (World 가 이미 켰으면 아무 일도 하지 않는다)
export function realPropsFinish(w) { if (w._rp) gutters(w); }

// ── 연석 옆 배수로: 블록 둘레 차도 가장자리의 더 어둡고 젖은 띠 + 일정 간격 빗물받이 (충돌 없음) ──
function gutters(w) {
  for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) {
    if (j === 1) continue;
    const cx = i * 60, cz = j * 60;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const gx = cx + dx * 23.3, gz = cz + dz * 23.3;
      w.box(gx, 0.004, gz, dx ? 0.6 : 45, 0.012, dx ? 45 : 0.6, 0x24262c, { col: false, ao: false, mat: "std:wetasphalt", tile: 9 });
      for (let t = -18; t <= 18; t += 12) w.box(gx + (dx ? 0 : t), 0.006, gz + (dz ? 0 : t), dx ? 0.45 : 0.9, 0.014, dx ? 0.9 : 0.45, 0x15171a, { col: false, ao: false, mat: "metal" });
    }
  }
}


// ── 신호등(가는 기둥·팔·작은 신호 상자·둥근 렌즈). 충돌체는 예전과 같다 ──
export function realSignal(w, px, pz, s, on, RED, YEL, GRN) {
  const D = 0x24282e, hx = px - s * 5.2;
  w.cyl(px, 0, pz, 0.14, 7.6, D, { mat: "metal", rt: 0.1 });                            // 충돌체 그대로(캡슐 0.14)
  mute(w, () => w.box(hx, 6.0, pz, 0.5, 1.5, 0.5, D));                                   // 신호 상자 충돌체만 (화면에는 아래의 가는 상자)
  w.pipe(px, 7.25, pz, hx - s * 0.2, 7.25, pz, 0.055, D, { col: false, mat: "metal" });
  w.pipe(px, 6.4, pz, px - s * 1.4, 7.25, pz, 0.03, D, { col: false, mat: "metal" });    // 팔 버팀대
  // 신호 상자 두 개(양쪽 진행 방향)를 등지게
  for (const fz of [-1, 1]) {
    const bz = pz + fz * 0.17;
    w.box(hx, 6.05, bz, 0.34, 1.08, 0.2, 0x1a1d22, { mat: "metal", col: false });
    [RED, YEL, GRN].forEach((c, i) => {
      const lit = on ? i === 2 : i === 0, ly = 6.95 - i * 0.34;
      w.mesh(G.cyl(14), TRS(hx, ly, bz + fz * 0.105, 0, 0.11, 0.02, 0.11, 90), new THREE.Color(c).multiplyScalar(lit ? 1 : 0.07).getHex(), lit ? "glow" : "paint");
      w.mesh(G.box(), TRS(hx, ly + 0.12, bz + fz * 0.16, 0, 0.28, 0.02, 0.12, fz * 20), 0x15171b, "metal");   // 차양
    });
  }
  w.box(hx, 7.13, pz, 0.12, 0.12, 0.12, D, { mat: "metal", col: false });
  // 기둥의 보행 신호(작은 상자 + 사람 모양 대신 점등 칸)
  w.box(px + s * 0.18, 2.6, pz, 0.26, 0.5, 0.22, 0x1a1d22, { mat: "metal", col: false });
  w.box(px + s * 0.32, 2.62, pz, 0.02, 0.32, 0.16, new THREE.Color(on ? GRN : RED).multiplyScalar(0.55).getHex(), { mat: "glow", col: false });
  w.box(px - s * 0.14, 1.0, pz, 0.12, 0.22, 0.1, 0x8a8f96, { mat: "metal", col: false });    // 보행 버튼
}

// ── 차량 모양(옆모습을 밀어낸 몸통 + 유리 띠 + 바퀴). front = +1 이면 +z 가 앞 ──
let CAR = null;
function profile(pts) { const s = new THREE.Shape(); pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); s.closePath(); return s; }
function carGeos() {
  if (CAR) return CAR;
  const arch = (c) => { const o = []; for (let i = 0; i <= 6; i++) { const a = (i / 6) * Math.PI; o.push([c + Math.cos(a) * 0.4, 0.3 + Math.sin(a) * 0.4]); } return o; };
  const body = profile([[-2.2, 0.3], ...arch(-1.35).reverse(), ...arch(1.35).reverse(), [2.18, 0.3], [2.24, 0.6], [2.1, 0.82], [1.05, 0.98], [0.35, 1.43], [-1.0, 1.38], [-1.55, 0.93], [-2.14, 0.86], [-2.25, 0.6]]);
  const glass = profile([[-1.56, 0.945], [-1.03, 1.38], [0.42, 1.405], [1.06, 0.997], [1.0, 0.95]]);   // 몸통 경사면보다 2cm 바깥, 지붕선 아래
  const ex = (shape, wd) => {
    const g = new THREE.ExtrudeGeometry(shape, { depth: wd, bevelEnabled: false, curveSegments: 4 });
    g.translate(0, 0, -wd / 2); g.rotateY(-Math.PI / 2);   // 모양 x(길이) → z, 밀어낸 방향 → x
    // 위로 갈수록 좁아지는 지붕(텀블홈)
    const P = g.attributes.position;
    for (let i = 0; i < P.count; i++) { const y = P.getY(i), k = y > 0.9 ? 1 - Math.min(1, (y - 0.9) / 0.53) * 0.16 : 1; P.setX(i, P.getX(i) * k); }
    g.computeVertexNormals(); g.computeBoundingBox();
    return g;
  };
  const wheel = new THREE.CylinderGeometry(0.34, 0.34, 0.22, 16); wheel.rotateZ(Math.PI / 2); wheel.computeBoundingBox();
  const hub = new THREE.CylinderGeometry(0.2, 0.2, 0.235, 10); hub.rotateZ(Math.PI / 2); hub.computeBoundingBox();
  return (CAR = { body: ex(body, 1.78), glass: ex(glass, 1.8), wheel, hub });
}
// 차 한 대의 부품 목록: [지오메트리, 행렬, 색, 재질 이름]
export function carParts(x, y, z, ry, color, lightsOn = false) {
  const C = carGeos(), out = [];
  const put = (g, lx, ly, lz, col, mat, sx = 1, sy = 1, sz = 1) => { const c = Math.cos(ry * DEG), s = Math.sin(ry * DEG); out.push([g, TRS(x + lx * c + lz * s, y + ly, z - lx * s + lz * c, ry, sx, sy, sz).clone(), col, mat]); };
  put(C.body, 0, 0, 0, color, "paint");
  put(C.glass, 0, 0, 0, 0x0c1016, "paint");
  for (const sx of [-1, 1]) for (const sz of [-1.35, 1.35]) { put(C.wheel, sx * 0.79, 0.34, sz, 0x141518, "std"); put(C.hub, sx * 0.79, 0.34, sz, 0x6a7078, "metal"); }
  for (const sx of [-1, 1]) {
    put(G.box(), sx * 0.62, 0.7, 2.19, lightsOn ? 0xfff0d0 : 0xb8bec6, lightsOn ? "glow" : "metal", 0.36, 0.09, 0.05);
    put(G.box(), sx * 0.64, 0.78, -2.2, lightsOn ? 0xff2020 : 0x5a0e10, lightsOn ? "glow" : "paint", 0.34, 0.08, 0.05);
  }
  put(G.box(), 0, 0.42, 2.23, 0x16181c, "std", 1.5, 0.14, 0.04);    // 앞 그릴
  return out;
}
// 주차 차량: 충돌 상자는 예전 그대로, 화면에는 실제 비율의 차
export function realParkedCar(w, x, z, color, flip) {
  mute(w, () => w.box(x, 0.25, z, 1.8, 0.8, 4.3, color, { mat: "paint" }));
  _c.set(color); const hsl = {}; _c.getHSL(hsl);
  const col = new THREE.Color().setHSL(hsl.h, hsl.s * 0.7, Math.min(0.62, hsl.l * 0.85)).getHex();
  for (const [g, m, c, mat] of carParts(x, 0.02, z, flip ? 180 : 0, col)) w.mesh(g, m, c, mat);
}
// 움직이는 차량 인스턴스용 병합 지오메트리(앞 = -z). 몸통은 흰색(인스턴스 색이 곱해진다)
export function carFleetGeo(Geo) {
  const body = new Geo(), lite = new Geo();
  for (const [g, m, c, mat] of carParts(0, 0, 0, 180, 0xffffff)) if (mat !== "glow") body.add(g, m, c);
  for (const sx of [-1, 1]) { lite.box(sx * 0.62, 0.66, -2.22, 0.36, 0.09, 0.05, 0xfff0d0); lite.box(sx * 0.64, 0.74, 2.22, 0.34, 0.08, 0.05, 0xff2020); }
  return { body, lite };
}

// ── 거리 소품(반실사판). f = ob(...) 배치 함수, GY = 보도 높이. 모두 충돌 없음 ──
const MET = 0x3a3f46, WOOD = 0x6e5236;
export const REAL_ITEM = {
  bench(w, f, GY) {
    for (let k = 0; k < 4; k++) f(0, GY + 0.43, -0.2 + k * 0.12, 1.8, 0.035, 0.09, WOOD, { mat: "std:wood", tile: 2 });
    for (let k = 0; k < 3; k++) f(0, GY + 0.56 + k * 0.13, -0.3 - k * 0.02, 1.8, 0.08, 0.03, WOOD, { mat: "std:wood", tile: 2, rx: -12 });
    for (const k of [-0.72, 0.72]) { f(k, GY, -0.02, 0.05, 0.43, 0.06, MET, { mat: "metal" }); f(k, GY, 0.2, 0.05, 0.43, 0.06, MET, { mat: "metal" }); f(k, GY + 0.4, 0, 0.05, 0.05, 0.5, MET, { mat: "metal" }); f(k, GY + 0.43, -0.3, 0.05, 0.45, 0.05, MET, { mat: "metal", rx: -12 }); }
  },
  bin(w, f, GY) {
    const [x, z] = f.pos(0, 0);
    w.cyl(x, GY, z, 0.26, 0.86, 0x4a5058, { mat: "metal", col: false, rt: 0.28 });
    w.cyl(x, GY + 0.86, z, 0.3, 0.06, 0x2c3036, { mat: "metal", col: false });
    w.cyl(x, GY + 0.92, z, 0.22, 0.05, 0x22262b, { mat: "metal", col: false, rt: 0.12 });
  },
  bollards(w, f, GY) {
    for (const k of [-1.4, 0, 1.4]) {
      const [x, z] = f.pos(k, 0);
      w.cyl(x, GY, z, 0.09, 0.86, 0x2e3238, { mat: "metal", col: false, rt: 0.08 });
      w.cyl(x, GY + 0.68, z, 0.092, 0.05, 0xc8ccd2, { mat: "metal", col: false });          // 반사 띠
      w.sph(x, GY + 0.86, z, 0.08, 0x2e3238, { mat: "metal", col: false, sy: 0.5 });
    }
  },
  hydrant(w, f, GY) {
    const [x, z] = f.pos(0, 0);
    w.cyl(x, GY, z, 0.17, 0.08, 0x8a1e18, { mat: "paint", col: false });
    w.cyl(x, GY + 0.08, z, 0.12, 0.5, 0xb0281f, { mat: "paint", col: false });
    w.sph(x, GY + 0.58, z, 0.13, 0xb0281f, { mat: "paint", col: false, sy: 0.7 });
    w.cyl(x, GY + 0.66, z, 0.035, 0.08, 0x8a8f96, { mat: "metal", col: false });
    f(0, GY + 0.32, 0, 0.42, 0.09, 0.09, 0x9a2219, { mat: "paint" });
  },
  signpost(w, f, GY) {
    const [x, z] = f.pos(0, 0), c = [0x2a5fb8, 0xb8322a, 0xf0f0f0][(hsh(x, z, 5) * 3) | 0];
    w.cyl(x, GY, z, 0.035, 2.9, 0x9aa0a8, { mat: "metal", col: false });
    const [sx, sz] = f.pos(0, 0.05);
    w.mesh(G.cyl(20), TRS(sx, GY + 2.45, sz, f.ry, 0.32, 0.02, 0.32, 90), c, "paint");
    w.mesh(G.cyl(20), TRS(sx, GY + 2.45, sz, f.ry, 0.34, 0.015, 0.34, 90), 0xe8e8e8, "paint");
  },
  planter(w, f, GY) {
    f(0, GY, 0, 2.4, 0.5, 0.9, 0x7a7c80, { mat: "std:concrete", tile: 3 });
    f(0, GY + 0.5, 0, 2.2, 0.04, 0.7, 0x2a2420);
    for (const k of [-0.75, -0.25, 0.25, 0.75]) { const [x, z] = f.pos(k, (hsh(k, f.ry, 3) - 0.5) * 0.2); w.mesh(G.leaf(0), TRS(x, GY + 0.82, z, 0, 0.42, 0.38, 0.4), 0x3c6a34, "foliage"); }
  },
  vending(w, f, GY) {
    f(0, GY, -0.2, 0.95, 1.88, 0.72, 0x2c3440, { mat: "paint" });
    f(0, GY + 0.95, 0.165, 0.78, 0.82, 0.03, 0x9fb4c8, { mat: "glow" });                // 진열창(은은한 백색)
    f(0, GY + 0.92, 0.18, 0.8, 0.86, 0.02, 0x1a1e24, { mat: "metal" });
    f(0.28, GY + 0.45, 0.17, 0.16, 0.36, 0.03, 0x15181d, { mat: "metal" });
    f(-0.12, GY + 0.12, 0.17, 0.5, 0.18, 0.04, 0x0e1014, { mat: "metal" });
    const [x, z] = f.pos(0, 1.2); w.pool(x, 0.2, z, 2.2, 0xdfe8ff, 0.18);
  },
  aframe(w, f, GY) {
    f(0, GY, 0.1, 0.62, 1.0, 0.04, 0x22262c, { mat: "metal", rx: -12 });
    f(0, GY, -0.1, 0.62, 1.0, 0.04, 0x22262c, { mat: "metal", rx: 12 });
    f(0, GY + 0.2, 0.15, 0.5, 0.62, 0.012, 0xe8dcc8, { mat: "paint", rx: -12 });
  },
  shelter(w, f, GY) {
    for (const k of [-1.95, 1.95]) for (const d of [-0.7, 0.55]) f(k, GY, d, 0.07, 2.55, 0.07, MET, { mat: "metal" });
    f(0, GY + 2.55, -0.05, 4.4, 0.08, 1.75, 0x2a2e34, { mat: "metal", rx: 3 });
    f(0, GY + 2.5, -0.05, 4.2, 0.02, 1.5, 0xfff0d8, { mat: "glow" });                    // 지붕 밑 조명(얇게)
    f(0, GY + 0.15, -0.7, 3.8, 2.3, 0.03, 0x9cc4dc, { mat: "glass" });
    f(1.95, GY + 0.35, 0, 0.05, 1.8, 1.15, 0xd8e2ec, { mat: "glow" });                   // 광고 조명 상자
    f(1.95, GY + 0.3, 0, 0.09, 1.9, 1.25, 0x1e2228, { mat: "metal" });
    for (let k = 0; k < 3; k++) f(0, GY + 0.45, -0.5 + k * 0.1, 2.4, 0.03, 0.08, WOOD, { mat: "std:wood", tile: 2 });
    for (const k of [-1, 1]) f(k, GY, -0.4, 0.05, 0.45, 0.05, MET, { mat: "metal" });
    const [x, z] = f.pos(0, 0.6); w.pool(x, 0.2, z, 3.8, 0xffe6c0, 0.3);
    f(-2.5, GY, 0.5, 0.06, 2.9, 0.06, 0x8a909c, { mat: "metal" });   // 정류장 표지 기둥 (표지판은 원본 함수가 간판으로 붙인다)
  },
};
