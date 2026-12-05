// 높음(HIGH) 전용 소품 모델: 차·트럭·사람·스키·오토바이·보트·지게차·헬기·수송정을 상자·원뿔 덩어리가 아닌 쓸 만한 저폴리 모양으로 다시 짠다
// (옆모습 윤곽을 뽑아 올린 차체, 테 달린 바퀴, 창·등·거울, 관절 있는 사람). entities.js makeSubjectModel 이 높음일 때만 부른다
// 움직이는 부위(바퀴·팔다리·로터)만 anim 으로 남기고 나머지는 재질별로 합친다 (mergemodel.js). 불빛은 모두 꾸준히 켜져 있다
import * as THREE from "../vendor/three.module.min.js";
import { toonMat } from "./toon.js";
import { chamferBox } from "./unitskin.js";
import { mergeStatic } from "./mergemodel.js";

const PI = Math.PI;
const CACHE = new Map();
const memo = (k, f) => CACHE.get(k) || (CACHE.set(k, f()), CACHE.get(k));
const paint = (c) => memo("p" + c, () => toonMat({ color: c, spec: 0.7, shine: 80, rim: 0.35, env: 0.5, soft: 0.3, envEdge: 0.12 }));
const matte = (c) => memo("m" + c, () => toonMat({ color: c, spec: 0.12, shine: 14, rim: 0.2 }));
const metal = (c = 0xb4bdcb) => memo("x" + c, () => toonMat({ color: c, spec: 1, shine: 100, rim: 0.4, metal: true, env: 1.1, soft: 0.5, sheen: 0.3 }));
const GLASS = () => memo("glass", () => toonMat({ color: 0x1f3a58, spec: 1, shine: 130, rim: 0.5, rimColor: 0x9fd0ff, env: 1.0, soft: 0.4, envEdge: 0.2 }));
const RUBBER = () => matte(0x15171b);
const LAMP = () => memo("lamp", () => new THREE.MeshBasicMaterial({ color: new THREE.Color(0xfff2c0).multiplyScalar(1.6) }));
const TAIL = () => memo("tail", () => new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff2020).multiplyScalar(1.5) }));
const AMBER = () => memo("amb", () => new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffa000).multiplyScalar(1.6) }));
const GREENL = () => memo("grn", () => new THREE.MeshBasicMaterial({ color: new THREE.Color(0x30ff70).multiplyScalar(1.6) }));
const SKIN = () => matte(0xe0ac86);

const gbx = (w, h, d) => chamferBox(w, h, d);
const gcy = (a, b, h, n = 10) => memo(`c${a},${b},${h},${n}`, () => new THREE.CylinderGeometry(a, b, h, n));
const gsp = (r, w = 10, h = 7) => memo(`s${r},${w},${h}`, () => new THREE.SphereGeometry(r, w, h));
const gto = (R, r, a = 5, b = 14) => memo(`t${R},${r},${a},${b}`, () => new THREE.TorusGeometry(R, r, a, b));
function put(g, geo, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  const me = new THREE.Mesh(geo, m); me.position.set(x, y, z); me.rotation.set(rx, ry, rz); me.scale.set(sx, sy, sz); me.castShadow = true; g.add(me); return me;
}
const grp = (parent, x = 0, y = 0, z = 0) => { const n = new THREE.Group(); n.position.set(x, y, z); parent.add(n); return n; };
// a → b 를 잇는 둥근 막대
const _u = new THREE.Vector3(0, 1, 0), _d = new THREE.Vector3();
function tube(g, m, a, b, r, seg = 6) {
  _d.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const len = _d.length(), me = put(g, gcy(r, r, 1, seg), m, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  me.quaternion.setFromUnitVectors(_u, _d.normalize()); me.scale.set(1, len, 1); return me;
}
// 옆 윤곽(앞 = +x, 높이 = y)을 폭 w 로 뽑아 올린 몸체. 앞이 -z 가 되도록 돌린다
function profile(pts, w, bevel = 0.04) {
  const sh = new THREE.Shape(); pts.forEach(([x, y], i) => (i ? sh.lineTo(x, y) : sh.moveTo(x, y)));
  const g = new THREE.ExtrudeGeometry(sh, { depth: w - bevel * 2, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1, curveSegments: 4 });
  g.translate(0, 0, -(w - bevel * 2) / 2); g.rotateY(PI / 2); return g;
}
// 위에서 본 윤곽(앞 = -z)을 높이 h 로 뽑아 올린 몸체
function plan(pts, h, y0 = 0, bevel = 0.05) {
  const sh = new THREE.Shape(); pts.forEach(([x, z], i) => (i ? sh.lineTo(x, -z) : sh.moveTo(x, -z)));
  const g = new THREE.ExtrudeGeometry(sh, { depth: h - bevel * 2, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1, curveSegments: 4 });
  g.rotateX(-PI / 2); g.translate(0, y0 + bevel, 0); return g;
}
const finish = (g, anim = []) => { g.userData.anim = anim; mergeStatic(g); return g; };

// 바퀴: 타이어 + 림 + 스포크 + 허브. 굴러가는 축 = x
function wheel(parent, x, y, z, R, W, rimC = 0xb4bdcb, spokes = 5) {
  const w = grp(parent, x, y, z), side = x < 0 ? -1 : 1;
  put(w, gcy(R, R, W, 16), RUBBER(), 0, 0, 0, 0, 0, PI / 2);
  put(w, gcy(R * 0.66, R * 0.66, W * 1.02, 14), metal(rimC), 0, 0, 0, 0, 0, PI / 2);
  put(w, gcy(R * 0.5, R * 0.5, W * 1.05, 14), matte(0x23262c), side * W * 0.01, 0, 0, 0, 0, PI / 2);
  for (let i = 0; i < spokes; i++) { const a = (i / spokes) * PI * 2; put(w, gbx(W * 0.2, R * 0.12, R * 0.52), metal(rimC), side * W * 0.5, Math.sin(a) * R * 0.3, Math.cos(a) * R * 0.3, -a, 0, 0); }
  put(w, gcy(R * 0.14, R * 0.14, W * 1.1, 8), metal(0x8a929e), 0, 0, 0, 0, 0, PI / 2);
  return w;
}
const rollTick = (ws, R) => (dt, speed) => { for (const w of ws) w.rotation.x -= (speed / R) * dt; };

// ── 승용차 (앞 -z, 길이 4.4) ──
export function hiCar(color = 0xd13b3b, sporty = false) {
  const g = new THREE.Group(), body = paint(color), dark = matte(0x1c1f26), chrome = metal(), glass = GLASS();
  const top = sporty ? 0.84 : 0.92, L = 2.2;
  put(g, profile(sporty ? [[-L, 0.36], [L, 0.36], [L + 0.04, 0.58], [1.55, 0.72], [0.4, top], [-1.8, top + 0.02], [-L, 0.8]] : [[-L, 0.38], [L, 0.38], [L + 0.04, 0.68], [1.5, 0.86], [0.85, top], [-1.7, top + 0.03], [-L, 0.86]], 1.82, 0.05), body);
  const cab = sporty ? [[-1.0, top], [0.9, top], [0.35, 1.28], [-0.75, 1.3], [-1.05, 1.1]] : [[-1.25, top], [1.05, top], [0.5, 1.44], [-0.85, 1.46]];
  put(g, profile(cab, 1.58, 0.03), glass);
  const roofY = sporty ? 1.3 : 1.46;
  put(g, gbx(1.6, 0.07, sporty ? 1.0 : 1.35), body, 0, roofY + 0.02, sporty ? -0.2 : -0.18);
  for (const sx of [-1, 1]) {
    put(g, gbx(0.06, 0.07, 0.07), dark, sx * 0.8, 1.15, 0.45);   // 기둥 선
    put(g, gbx(0.03, top - 0.42, 0.04), dark, sx * 0.915, 0.65 + (top - 0.42) / 2 - 0.2, -0.1);   // 문 이음
    put(g, gbx(0.03, top - 0.42, 0.04), dark, sx * 0.915, 0.65 + (top - 0.42) / 2 - 0.2, 0.95);
    put(g, gbx(0.04, 0.04, 0.2), chrome, sx * 0.92, 0.82, -0.3);                              // 손잡이
    put(g, gbx(0.2, 0.12, 0.14), body, sx * 1.0, 1.02, -0.72);                                  // 거울
    put(g, gbx(0.03, 0.02, 0.03), dark, sx * 0.93, 0.98, -0.7);
    put(g, gcy(0.43, 0.43, 0.02, 14), dark, sx * 0.915, 0.34, -1.4, 0, 0, PI / 2); put(g, gcy(0.43, 0.43, 0.02, 14), dark, sx * 0.915, 0.34, 1.4, 0, 0, PI / 2);   // 바퀴집
    put(g, gbx(0.34, 0.14, 0.05), LAMP(), sx * 0.62, 0.7, -L - 0.03); put(g, gbx(0.38, 0.05, 0.06), chrome, sx * 0.62, 0.78, -L - 0.03);   // 앞등
    put(g, gbx(0.4, 0.12, 0.05), TAIL(), sx * 0.66, 0.74, L + 0.03);                              // 뒷등
    put(g, gbx(0.1, 0.1, 0.1), AMBER(), sx * 0.84, 0.52, -L - 0.01);                              // 방향등 (꾸준히 켜짐)
    put(g, gbx(0.08, 0.2, 0.08), dark, sx * 0.78, 0.42, -L - 0.03);                               // 흡기
  }
  put(g, gbx(0.78, 0.2, 0.05), dark, 0, 0.58, -L - 0.03); put(g, gbx(0.7, 0.03, 0.06), chrome, 0, 0.64, -L - 0.035);   // 그릴
  put(g, gbx(1.86, 0.2, 0.2), dark, 0, 0.42, -L + 0.02); put(g, gbx(1.86, 0.18, 0.2), dark, 0, 0.44, L - 0.02);       // 범퍼
  put(g, gbx(0.46, 0.12, 0.03), matte(0xf2f2f2), 0, 0.5, L + 0.08);                              // 번호판
  put(g, gcy(0.05, 0.05, 0.2, 8), chrome, 0.55, 0.36, L + 0.1, PI / 2); 
  put(g, gbx(1.6, 0.05, 3.4), dark, 0, 0.33, 0);                                                 // 바닥
  put(g, gbx(1.0, 0.03, 0.8), dark, 0, top + 0.01, -1.3);                                         // 보닛 이음
  if (sporty) {
    put(g, gbx(0.34, 0.05, 0.6), dark, 0, top + 0.03, -1.1);                                     // 보닛 흡기
    put(g, gbx(1.74, 0.06, 0.45), body, 0, 1.18, L - 0.25);                                        // 날개
    for (const sx of [-1, 1]) { put(g, gbx(0.05, 0.3, 0.3), dark, sx * 0.55, 1.02, L - 0.25); put(g, gbx(0.05, 0.16, 0.5), body, sx * 0.87, 1.18, L - 0.25); put(g, gbx(0.06, 0.1, 2.6), dark, sx * 0.94, 0.42, 0); }
  }
  const ws = [], rim = sporty ? 0xe0c040 : 0xb4bdcb;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) ws.push(wheel(g, sx * 0.86, 0.34, sz * 1.4, 0.34, 0.26, rim));
  g.userData.tick = rollTick(ws, 0.34); g.userData.radius = 2.4;
  return finish(g, ws);
}

// ── 트럭 (앞 -z) ──
export function hiTruck(color = 0x3d6b4f) {
  const g = new THREE.Group(), body = paint(color), cabM = paint(0xe4e4e4), dark = matte(0x1c1f26), chrome = metal(), glass = GLASS();
  put(g, gbx(2.5, 2.7, 6.2), body, 0, 2.1, 1.3);
  for (let i = 0; i < 8; i++) for (const sx of [-1, 1]) put(g, gbx(0.06, 2.5, 0.1), matte(0x2c4a38), sx * 1.27, 2.1, -1.6 + i * 0.8);   // 짐칸 늑골
  put(g, gbx(2.6, 0.12, 6.3), dark, 0, 3.5, 1.3); put(g, gbx(2.2, 0.06, 0.04), dark, 0, 2.1, 4.42);
  for (const sx of [-1, 1]) put(g, gbx(0.06, 2.4, 0.06), chrome, sx * 0.95, 2.1, 4.44);   // 뒷문 걸쇠
  put(g, profile([[-1.0, 0.0], [1.0, 0.0], [1.0, 1.1], [0.55, 2.2], [-1.0, 2.2]], 2.4, 0.06), cabM, 0, 0.85, -2.9);
  put(g, gbx(2.2, 0.8, 0.1), glass, 0, 2.15, -3.93, -0.22);
  for (const sx of [-1, 1]) {
    put(g, gbx(0.06, 0.7, 1.0), glass, sx * 1.22, 2.1, -3.1);
    put(g, gbx(0.2, 0.55, 0.12), dark, sx * 1.45, 2.2, -3.75); tube(g, dark, [sx * 1.25, 2.2, -3.6], [sx * 1.45, 2.2, -3.75], 0.03);   // 거울
    put(g, gbx(0.3, 0.18, 0.08), LAMP(), sx * 0.8, 1.15, -3.99);
    put(g, gbx(0.18, 0.12, 0.06), AMBER(), sx * 1.1, 1.5, -3.99);
    put(g, gbx(0.3, 0.14, 0.05), TAIL(), sx * 0.9, 0.9, 4.42);
    put(g, gbx(0.4, 0.6, 1.4), dark, sx * 1.3, 0.7, 0.4);   // 연료통
    put(g, gbx(0.06, 0.5, 0.5), dark, sx * 1.1, 0.6, 3.9);   // 흙받이 막
  }
  put(g, gbx(1.5, 0.7, 0.08), dark, 0, 1.0, -3.98); for (let i = 0; i < 4; i++) put(g, gbx(1.4, 0.03, 0.1), chrome, 0, 0.82 + i * 0.16, -4.0);   // 그릴
  put(g, gbx(2.5, 0.22, 0.3), dark, 0, 0.55, -4.0);   // 범퍼
  put(g, gbx(2.3, 0.3, 8.4), dark, 0, 0.75, 0.2);
  for (const sx of [-1, 1]) put(g, gbx(0.12, 0.28, 8.5), matte(0x3a3f48), sx * 0.8, 0.72, 0.2);   // 차대 빔
  put(g, gcy(0.1, 0.1, 1.6, 8), chrome, 1.0, 2.9, -2.1); put(g, gcy(0.12, 0.12, 0.06, 8), dark, 1.0, 3.72, -2.1);   // 배기관
  for (let i = 0; i < 3; i++) put(g, gbx(0.2, 0.1, 0.1), AMBER(), (i - 1) * 0.4, 3.35, -2.0);   // 지붕 표지등 (꾸준히 켜짐)
  const ws = [];
  for (const sx of [-1, 1]) for (const sz of [-2.8, 1.2, 3.2]) { ws.push(wheel(g, sx * 1.15, 0.5, sz, 0.5, 0.4, 0x9aa2ae, 6)); if (sz > 0) put(g, gcy(0.5, 0.5, 0.3, 14), RUBBER(), sx * 1.5, 0.5, sz, 0, 0, PI / 2); }
  g.userData.tick = rollTick(ws, 0.5); g.userData.radius = 4;
  return finish(g, ws);
}

// ── 사람 (달리기·스키 공용 구성) ──
function limbPart(parent, m, len, rTop, rBot) { put(parent, gcy(rTop, rBot, len, 8), m, 0, -len / 2, 0); }
function person(o) {
  const g = new THREE.Group(), shirt = paint(o.color), pants = matte(o.pants), skin = SKIN();
  const hips = grp(g, 0, 0.98, 0), torso = grp(hips, 0, 0, 0);
  put(torso, gbx(0.36, 0.2, 0.22), pants, 0, 0.02, 0);                                      // 골반
  put(torso, gbx(0.4, 0.5, 0.22), shirt, 0, 0.3, 0); put(torso, gbx(0.44, 0.14, 0.24), shirt, 0, 0.52, 0);   // 가슴·어깨
  put(torso, gcy(0.05, 0.06, 0.1, 8), skin, 0, 0.62, 0);
  const head = grp(torso, 0, 0.74, 0);
  put(head, gsp(0.115, 12, 9), skin, 0, 0, 0, 0, 0, 0, 0.92, 1.08, 1.0);
  put(head, gsp(0.12, 12, 6), o.helmet ? paint(o.helmetC) : matte(0x2b1d14), 0, 0.03, 0.01, 0, 0, 0, 1, 0.78, 1.04);
  if (o.helmet) { put(head, gbx(0.2, 0.06, 0.06), matte(0x151515), 0, 0.01, -0.11); put(head, gbx(0.2, 0.025, 0.09), metal(0xffd24a), 0, 0.08, -0.09); }
  else put(head, gbx(0.24, 0.035, 0.1), matte(0xf2f2f2), 0, 0.06, -0.01);   // 머리띠
  put(head, gbx(0.03, 0.03, 0.03), matte(0xb98a6c), 0, -0.01, -0.12);   // 코
  const mkArm = (sx) => {
    const sh = grp(torso, sx * 0.25, 0.5, 0), el = grp(sh, 0, -0.27, 0);
    put(sh, gsp(0.065, 8, 6), shirt, 0, 0, 0); limbPart(sh, shirt, 0.27, 0.058, 0.05);
    limbPart(el, skin, 0.25, 0.045, 0.036); put(el, gsp(0.045, 7, 5), skin, 0, -0.26, 0);
    return { sh, el };
  };
  const mkLeg = (sx) => {
    const hp = grp(hips, sx * 0.1, 0, 0), kn = grp(hp, 0, -0.44, 0);
    limbPart(hp, o.shorts ? skin : pants, 0.44, 0.085, 0.065); if (o.shorts) put(hp, gcy(0.092, 0.09, 0.2, 8), pants, 0, -0.1, 0);
    put(kn, gsp(0.062, 7, 5), o.shorts ? skin : pants, 0, 0, 0); limbPart(kn, o.shorts ? skin : pants, 0.44, 0.06, 0.045);
    put(kn, gbx(0.1, 0.07, 0.26), matte(o.shoe), 0, -0.47, -0.05); put(kn, gbx(0.105, 0.025, 0.27), matte(0xf2f2f2), 0, -0.505, -0.05);
    return { hp, kn };
  };
  const aL = mkArm(-1), aR = mkArm(1), lL = mkLeg(-1), lR = mkLeg(1);
  if (o.bib) put(torso, gbx(0.2, 0.14, 0.01), matte(0xf2f2f2), 0, 0.33, -0.116);
  return { g, hips, torso, head, aL, aR, lL, lR };
}
export function hiRunner(color = 0xff5a1f) {
  const P = person({ color, pants: 0x23272f, shoe: 0x2a2f38, shorts: true, bib: true });
  let ph = 0;
  const { g } = P, all = [P.hips, P.torso, P.aL.sh, P.aR.sh, P.aL.el, P.aR.el, P.lL.hp, P.lR.hp, P.lL.kn, P.lR.kn];
  P.torso.rotation.x = -0.12;
  g.userData.tick = (dt, speed) => {
    ph += dt * (4 + speed * 1.6);
    const A = Math.min(1.0, 0.25 + speed * 0.14), a = Math.sin(ph) * A;
    P.lL.hp.rotation.x = a; P.lR.hp.rotation.x = -a;
    P.lL.kn.rotation.x = Math.max(0, -Math.cos(ph) * A) * 1.5 + 0.1; P.lR.kn.rotation.x = Math.max(0, Math.cos(ph) * A) * 1.5 + 0.1;
    P.aL.sh.rotation.x = -a * 0.9; P.aR.sh.rotation.x = a * 0.9; P.aL.el.rotation.x = -1.35; P.aR.el.rotation.x = -1.35;
    P.hips.position.y = 0.98 + Math.abs(Math.cos(ph)) * 0.04; P.torso.rotation.y = a * 0.12;
  };
  g.userData.radius = 1.0;
  return finish(g, all);
}
export function hiSkier(color = 0xff3d6a) {
  const P = person({ color, pants: 0x1d2a44, shoe: 0x1a1a1a, helmet: true, helmetC: 0xffffff });
  const { g } = P, body = new THREE.Group(); body.add(P.hips); g.add(body);
  P.hips.position.set(0, 0.62, 0.12); P.torso.rotation.x = -0.75; P.head.rotation.x = 0.55;
  P.lL.hp.rotation.x = -0.85; P.lR.hp.rotation.x = -0.85; P.lL.kn.rotation.x = 1.2; P.lR.kn.rotation.x = 1.2;
  P.aL.sh.rotation.set(-0.7, 0, -0.35); P.aR.sh.rotation.set(-0.7, 0, 0.35); P.aL.el.rotation.x = -0.6; P.aR.el.rotation.x = -0.6;
  put(P.head, gbx(0.2, 0.07, 0.04), GLASS(), 0, 0.02, -0.115);   // 고글
  for (const x of [-0.13, 0.13]) {
    const sk = grp(body, x, 0.03, 0);
    put(sk, gbx(0.1, 0.03, 1.5), paint(0xffd24a), 0, 0, 0.0); put(sk, gbx(0.1, 0.03, 0.3), paint(0xffd24a), 0, 0.045, -0.82, 0.32); put(sk, gbx(0.07, 0.015, 1.3), matte(0x222222), 0, 0.025, 0);
    put(sk, gbx(0.1, 0.06, 0.3), matte(0x222222), 0, 0.05, 0.1);   // 바인딩
    tube(body, metal(0x9aa4b4), [x * 2.5, 0.88, -0.55], [x * 3.0, 0.02, 0.25], 0.012, 5); put(body, gcy(0.05, 0.05, 0.01, 8), matte(0x333333), x * 3.0, 0.03, 0.25);
  }
  g.userData.radius = 1.0;
  let lean = 0, prev = 0;
  g.userData.tick = (dt) => {
    const yaw = g.rotation.y, turn = ((yaw - prev + PI * 3) % (PI * 2)) - PI; prev = yaw;
    lean += (Math.max(-0.6, Math.min(0.6, -turn / Math.max(dt, 1e-3) * 0.35)) - lean) * Math.min(1, dt * 4);
    body.rotation.z = lean;
  };
  return finish(g, [body]);
}

// ── 오토바이 ──
export function hiBike(color = 0x21d4fd) {
  const g = new THREE.Group(), pnt = paint(color), dark = matte(0x1a1d24), chrome = metal(), suit = paint(0x23272f);
  const ws = [wheel(g, 0, 0.33, -0.75, 0.33, 0.12, 0xb4bdcb, 6), wheel(g, 0, 0.33, 0.75, 0.33, 0.14, 0xb4bdcb, 6)];
  put(g, gbx(0.3, 0.32, 0.5), dark, 0, 0.5, 0.05);                                                   // 엔진
  for (let i = 0; i < 4; i++) put(g, gbx(0.34, 0.02, 0.4), chrome, 0, 0.4 + i * 0.07, 0.05);       // 방열핀
  put(g, gbx(0.26, 0.2, 0.55), pnt, 0, 0.84, -0.2, -0.12);                                         // 연료통
  put(g, gbx(0.2, 0.08, 0.5), dark, 0, 0.8, 0.5, 0.08);                                             // 안장
  put(g, gbx(0.24, 0.18, 0.3), pnt, 0, 0.78, 0.95, 0.35);                                          // 꼬리 덮개
  tube(g, chrome, [0, 0.82, -0.62], [0, 0.34, -0.74], 0.03);                                         // 포크
  for (const sx of [-1, 1]) { tube(g, chrome, [sx * 0.07, 0.8, -0.62], [sx * 0.07, 0.34, -0.75], 0.022); tube(g, dark, [sx * 0.05, 0.4, 0.2], [sx * 0.08, 0.34, 0.75], 0.02); }
  tube(g, chrome, [-0.3, 1.0, -0.62], [0.3, 1.0, -0.62], 0.018);                                    // 핸들
  put(g, gcy(0.1, 0.12, 0.12, 10), LAMP(), 0, 0.92, -0.75, PI / 2);                                // 전조등
  put(g, gbx(0.1, 0.05, 0.03), TAIL(), 0, 0.82, 1.13);
  tube(g, chrome, [0.14, 0.32, 0.1], [0.17, 0.4, 1.1], 0.045); put(g, gcy(0.05, 0.065, 0.2, 8), chrome, 0.17, 0.4, 1.15, PI / 2);   // 배기관
  const rider = grp(g, 0, 0, 0);
  put(rider, gbx(0.36, 0.5, 0.26), suit, 0, 1.12, 0.15, -0.75);
  put(rider, gsp(0.15, 12, 9), paint(color), 0, 1.38, -0.18); put(rider, gbx(0.2, 0.07, 0.05), GLASS(), 0, 1.38, -0.32);
  for (const sx of [-1, 1]) { tube(rider, suit, [sx * 0.2, 1.26, -0.05], [sx * 0.28, 1.05, -0.45], 0.05); tube(rider, suit, [sx * 0.28, 1.05, -0.45], [sx * 0.3, 1.0, -0.62], 0.04); tube(rider, suit, [sx * 0.14, 0.9, 0.35], [sx * 0.2, 0.72, -0.05], 0.065); tube(rider, suit, [sx * 0.2, 0.72, -0.05], [sx * 0.17, 0.4, 0.15], 0.05); put(rider, gbx(0.08, 0.06, 0.2), dark, sx * 0.17, 0.38, 0.08); }
  g.userData.tick = rollTick(ws, 0.33); g.userData.radius = 1.2;
  return finish(g, ws);
}

// ── 보트 ──
export function hiBoat(color = 0xf2f2f2) {
  const g = new THREE.Group(), hullM = paint(color), deck = matte(0x9b6a36), stripe = paint(0xd13b3b), glass = GLASS(), chrome = metal(), dark = matte(0x22262e);
  const hull = grp(g, 0, 0, 0);
  const P = [[-1.0, 2.8], [-1.0, -1.2], [-0.7, -2.4], [0, -3.7], [0.7, -2.4], [1.0, -1.2], [1.0, 2.8]].map(([x, z]) => [x, z]);
  put(hull, plan(P, 0.65, 0.02, 0.06), hullM);
  put(hull, plan(P.map(([x, z]) => [x * 0.9, z * 0.97]), 0.04, 0.68, 0.0), deck);
  put(hull, plan(P.map(([x, z]) => [x * 1.02, z * 1.0]), 0.12, 0.3, 0.0), stripe);
  put(hull, gbx(1.6, 0.8, 1.5), hullM, 0, 1.0, -0.2); put(hull, gbx(1.5, 0.35, 0.05), glass, 0, 1.2, -0.97, 0.3);
  for (const sx of [-1, 1]) put(hull, gbx(0.04, 0.3, 1.1), glass, sx * 0.81, 1.15, -0.2);
  put(hull, gbx(1.7, 0.06, 1.6), stripe, 0, 1.43, -0.2);
  put(hull, gbx(1.5, 0.35, 0.5), dark, 0, 0.9, 1.1); put(hull, gbx(1.4, 0.1, 0.4), matte(0xf2f2f2), 0, 1.1, 1.1);   // 뒤 좌석
  tube(hull, chrome, [0, 0.7, -1.4], [0, 1.2, -1.4], 0.025); tube(hull, chrome, [-0.8, 0.7, -2.0], [-0.8, 1.0, -2.0], 0.02); tube(hull, chrome, [0.8, 0.7, -2.0], [0.8, 1.0, -2.0], 0.02); tube(hull, chrome, [-0.8, 1.0, -2.0], [0, 0.9, -3.5], 0.015); tube(hull, chrome, [0.8, 1.0, -2.0], [0, 0.9, -3.5], 0.015);   // 난간
  put(hull, gbx(0.5, 0.5, 0.35), dark, 0, 0.75, 2.95); put(hull, gcy(0.04, 0.04, 0.55, 6), chrome, 0, 0.45, 3.1);   // 선외기
  for (const sx of [-1, 1]) { put(hull, gcy(0.05, 0.05, 0.08, 6), chrome, sx * 0.9, 0.72, -2.0); put(hull, gbx(0.09, 0.09, 0.09), sx > 0 ? GREENL() : TAIL(), sx * 0.55, 0.8, -2.3); }   // 항해등 (꾸준히 켜짐)
  tube(hull, chrome, [0, 1.43, -0.3], [0, 2.1, -0.3], 0.02); put(hull, gbx(0.18, 0.1, 0.03), TAIL(), 0, 2.15, -0.3);
  let ph = 0;
  g.userData.tick = (dt) => { ph += dt * 1.6; hull.position.y = Math.sin(ph) * 0.03; hull.rotation.z = Math.sin(ph * 0.8) * 0.012; hull.rotation.x = Math.sin(ph * 0.6) * 0.01; };
  g.userData.radius = 3;
  return finish(g, [hull]);
}

// ── 지게차 ──
export function hiForklift(color = 0xf5a623) {
  const g = new THREE.Group(), body = paint(color), dark = matte(0x1c1f26), steel = metal(0x838995);
  put(g, gbx(1.2, 0.7, 1.7), body, 0, 0.75, 0.45);                                                   // 몸체
  put(g, gbx(1.15, 0.9, 0.7), body, 0, 0.85, 1.2);                                                   // 균형추
  put(g, gbx(0.9, 0.12, 0.9), dark, 0, 1.25, 0.35, -0.06); put(g, gbx(0.8, 0.5, 0.1), dark, 0, 1.55, 0.78, 0.15);   // 좌석
  put(g, gbx(0.3, 0.06, 0.3), dark, 0, 1.55, -0.1, -0.7); tube(g, dark, [0, 1.2, -0.1], [0, 1.5, -0.1], 0.02);   // 핸들
  for (const [x, z] of [[-0.55, -0.35], [0.55, -0.35], [-0.55, 1.0], [0.55, 1.0]]) put(g, gbx(0.07, 1.25, 0.07), dark, x, 1.85, z);   // 보호 기둥
  put(g, gbx(1.25, 0.07, 1.5), dark, 0, 2.5, 0.33); for (let i = 0; i < 6; i++) put(g, gbx(1.2, 0.025, 0.04), steel, 0, 2.55, -0.3 + i * 0.25);
  put(g, gbx(0.2, 0.1, 0.1), AMBER(), 0, 2.62, 0.3);                                                  // 경광등 (꾸준히 켜짐)
  for (const sx of [-1, 1]) { put(g, gbx(0.09, 2.4, 0.12), steel, sx * 0.4, 1.4, -0.85); put(g, gbx(0.06, 2.3, 0.05), dark, sx * 0.4, 1.4, -0.93); put(g, gbx(0.09, 0.12, 0.45), dark, sx * 0.4, 2.55, -0.7); }
  put(g, gbx(1.0, 0.1, 0.1), steel, 0, 0.55, -0.9); put(g, gbx(1.0, 0.7, 0.06), steel, 0, 0.95, -0.95);   // 캐리지
  for (const sx of [-1, 1]) { put(g, gbx(0.12, 0.06, 1.3), steel, sx * 0.3, 0.3, -1.55); put(g, gbx(0.12, 0.06, 0.25), steel, sx * 0.3, 0.32, -2.25, -0.12); put(g, gbx(0.12, 0.7, 0.08), steel, sx * 0.3, 0.62, -0.92); put(g, gbx(0.06, 0.1, 0.15), TAIL(), sx * 0.4, 0.8, 1.56); put(g, gbx(0.1, 0.08, 0.06), LAMP(), sx * 0.45, 1.0, -0.2); }
  tube(g, steel, [-0.2, 0.55, -0.95], [-0.2, 1.7, -0.9], 0.03); tube(g, steel, [0.2, 0.55, -0.95], [0.2, 1.7, -0.9], 0.03);   // 유압 실린더
  put(g, gbx(1.1, 0.16, 1.1), matte(0x9b6b3d), 0, 0.42, -1.5); for (let i = 0; i < 3; i++) put(g, gbx(1.1, 0.06, 0.28), matte(0x7b5230), 0, 0.31, -1.1 - i * 0.4);   // 팔레트
  put(g, gbx(0.9, 0.7, 0.9), matte(0xb8935c), 0, 0.85, -1.5); put(g, gbx(0.92, 0.04, 0.2), matte(0xe8e0cc), 0, 0.85, -1.5);   // 화물
  const ws = [];
  for (const sx of [-1, 1]) { ws.push(wheel(g, sx * 0.62, 0.3, -0.5, 0.3, 0.25, 0x9aa2ae, 6)); ws.push(wheel(g, sx * 0.55, 0.24, 1.15, 0.24, 0.2, 0x9aa2ae, 5)); }
  g.userData.tick = (dt, speed) => { for (let i = 0; i < ws.length; i++) ws[i].rotation.x -= (speed / (i % 2 ? 0.24 : 0.3)) * dt; };
  g.userData.radius = 1.8;
  return finish(g, ws);
}

// ── 헬리콥터 ──
export function hiHeli(color = 0xd13b3b) {
  const g = new THREE.Group(), body = paint(color), dark = matte(0x22262e), glass = memo("hglass", () => toonMat({ color: 0x7ec8ff, spec: 1, shine: 120, rim: 0.6, env: 1.0, soft: 0.4, transparent: true, opacity: 0.85 })), chrome = metal(), white = paint(0xf0f0f0);
  put(g, gsp(1.1, 18, 12), body, 0, 1.4, 0.1, 0, 0, 0, 1, 0.9, 1.5);                                 // 동체
  put(g, gsp(0.8, 16, 10), glass, 0, 1.5, -1.0, 0, 0, 0, 1, 0.82, 0.9);                              // 조종석 유리
  for (const sx of [-1, 1]) { tube(g, dark, [sx * 0.62, 1.0, -1.05], [sx * 0.55, 2.0, -0.7], 0.025); put(g, gbx(0.03, 0.7, 0.9), dark, sx * 1.04, 1.4, 0.4); put(g, gbx(0.05, 0.1, 0.3), chrome, sx * 1.06, 1.35, 0.1); }   // 문
  put(g, gbx(1.0, 0.5, 1.1), dark, 0, 2.35, 0.4); put(g, gcy(0.28, 0.32, 0.3, 10), dark, 0, 2.6, 0.2);   // 엔진 덮개
  put(g, gcy(0.12, 0.2, 3.4, 10), body, 0, 1.75, 2.45, PI / 2 + 0.04); put(g, gcy(0.07, 0.12, 0.9, 8), body, 0, 1.78, 4.4, PI / 2);
  put(g, gbx(0.07, 1.1, 0.7), body, 0, 2.25, 4.1, 0.2); put(g, gbx(1.0, 0.05, 0.35), body, 0, 1.85, 3.7);   // 꼬리날개·수평 안정판
  put(g, gcy(0.07, 0.07, 0.04, 8), TAIL(), 0, 2.85, 4.15, PI / 2);
  for (const sx of [-1, 1]) { put(g, gbx(0.08, 0.08, 2.5), dark, sx * 0.78, 0.28, -0.1); put(g, gbx(0.08, 0.08, 0.5), dark, sx * 0.78, 0.4, -1.45, 0.6); tube(g, dark, [sx * 0.7, 0.28, -0.8], [sx * 0.5, 1.0, -0.6], 0.03); tube(g, dark, [sx * 0.7, 0.28, 0.7], [sx * 0.5, 1.0, 0.6], 0.03); put(g, gbx(0.08, 0.08, 0.08), sx > 0 ? GREENL() : TAIL(), sx * 1.0, 1.1, -0.9); }   // 스키드·항법등
  put(g, gbx(1.3, 0.06, 0.06), dark, 0, 0.3, -0.6); put(g, gbx(1.3, 0.06, 0.06), dark, 0, 0.3, 0.7);
  put(g, gbx(0.5, 0.14, 0.14), LAMP(), 0, 0.85, -1.85);   // 탐조등
  put(g, gcy(0.1, 0.12, 0.45, 8), dark, 0, 2.85, 0.1); put(g, gcy(0.2, 0.2, 0.08, 10), chrome, 0, 3.1, 0.1);
  put(g, gcy(2.4, 2.4, 0.005, 36), memo("blur", () => new THREE.MeshBasicMaterial({ color: 0xcfd6e0, transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide })), 0, 3.12, 0.1).castShadow = false;   // 로터 잔상 (정적)
  const rotor = grp(g, 0, 3.1, 0.1);
  for (let i = 0; i < 4; i++) { const b = grp(rotor); b.rotation.y = (i * PI) / 2; put(b, gbx(0.2, 0.035, 2.2), dark, 0, 0, 1.3); put(b, gbx(0.13, 0.03, 1.0), dark, 0, 0, 2.9); put(b, gbx(0.2, 0.04, 0.12), white, 0, 0, 3.4); }
  const tail = grp(g, 0.14, 2.45, 4.2);
  for (let i = 0; i < 2; i++) { const b = grp(tail); b.rotation.x = (i * PI) / 2; put(b, gbx(0.03, 0.85, 0.1), dark, 0, 0, 0); }
  put(g, gcy(0.04, 0.04, 0.1, 6), chrome, 0.1, 2.45, 4.2, 0, 0, PI / 2);
  g.userData.tick = (dt) => { rotor.rotation.y += dt * 28; tail.rotation.x += dt * 40; };
  g.userData.radius = 3;
  return finish(g, [rotor, tail]);
}

// ── 제국 수송정 ──
export function hiShuttle(color = 0x8a1018) {
  const g = new THREE.Group(), hull = paint(0x1b1e25), trim = paint(color), dark = matte(0x0e1014), steel = metal(0x5a616d), seam = matte(0x08090c);
  const eye = memo("eyeM", () => new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff2a36).multiplyScalar(2.2) })), thr = memo("thrM", () => new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff7a2a).multiplyScalar(2.4) }));
  put(g, gbx(2.6, 1.3, 6.2), hull, 0, 1.5, 0); put(g, gbx(2.0, 0.9, 1.8), hull, 0, 1.45, -3.7, 0.22);
  put(g, gbx(2.1, 0.22, 0.08), eye, 0, 1.75, -4.58); put(g, gbx(2.7, 0.18, 6.3), trim, 0, 2.2, 0);
  put(g, gbx(2.2, 0.9, 3.0), steel, 0, 0.55, 0.6);
  for (const z of [-0.3, 0.6, 1.5]) put(g, gbx(2.3, 0.94, 0.12), dark, 0, 0.55, z);
  put(g, gbx(0.2, 1.5, 1.6), trim, 0, 2.9, 2.5);
  for (let i = 0; i < 5; i++) put(g, gbx(2.62, 0.03, 0.04), seam, 0, 1.5 + (i % 2) * 0.3 - 0.15, -2.4 + i * 1.3);   // 패널 이음
  for (const sx of [-1, 1]) {
    for (let i = 0; i < 6; i++) put(g, gsp(0.045, 5, 4), steel, sx * 1.31, 1.9, -2.6 + i * 1.05);
    put(g, gbx(0.06, 0.5, 1.6), seam, sx * 1.31, 1.45, 0.4); for (let i = 0; i < 4; i++) put(g, gbx(0.05, 0.04, 1.3), steel, sx * 1.33, 1.3 + i * 0.12, 0.4);   // 방열 슬랫
    put(g, gbx(0.5, 0.3, 0.7), dark, sx * 0.7, 2.45, -1.0); put(g, gcy(0.06, 0.06, 0.8, 6), steel, sx * 0.5, 2.75, 1.2);   // 센서·안테나
    put(g, gbx(0.12, 0.12, 0.12), eye, sx * 0.95, 2.5, -2.2);
    put(g, gbx(0.5, 0.06, 0.3), matte(0xe6b21c), sx * 1.25, 2.0, 2.4);   // 경고띠
  }
  put(g, gcy(0.3, 0.3, 0.1, 10), dark, 0, 2.35, -0.2); put(g, gcy(0.18, 0.22, 0.2, 10), steel, 0, 2.5, -0.2);
  const pods = [];
  for (const x of [-1.9, 1.9]) for (const z of [-1.9, 2.1]) {
    put(g, gbx(1.0, 0.25, 0.5), hull, x * 0.8, 1.4, z); put(g, gcy(0.62, 0.72, 0.7, 12), dark, x, 1.25, z);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * PI * 2; put(g, gbx(0.06, 0.55, 0.12), steel, x + Math.cos(a) * 0.68, 1.25, z + Math.sin(a) * 0.68, 0, -a, 0); }
    put(g, gcy(0.55, 0.55, 0.05, 12), seam, x, 0.92, z);
    pods.push(put(g, gcy(0.5, 0.5, 0.08, 12), thr, x, 0.88, z));
    put(g, gto(0.66, 0.06, 6, 16), steel, x, 1.6, z, PI / 2);
  }
  for (const x of [-1.3, 1.3]) put(g, gbx(0.1, 0.1, 0.1), eye, x, 1.5, 3.15);
  let t = 0;
  g.userData.tick = (dt) => { t += dt; const k = 0.96 + Math.sin(t * 2.2) * 0.03; for (const p of pods) p.scale.set(k, 1, k); };   // 천천히 숨 쉬는 추진 불빛
  g.userData.radius = 3.2;
  return finish(g, pods);
}

export const HI_PROPS = { car: (c) => hiCar(c ?? 0xd13b3b), sportscar: (c) => hiCar(c ?? 0xffc400, true), truck: hiTruck, runner: hiRunner, boat: hiBoat, forklift: hiForklift, skier: hiSkier, bike: hiBike, heli: hiHeli, shuttle: hiShuttle,
  supercar: (c) => { const k = hiCar(c ?? 0xff2d3d, true); k.scale.set(1.05, 0.85, 1.12); return k; } };
