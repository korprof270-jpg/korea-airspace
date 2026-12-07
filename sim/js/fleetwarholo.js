// 함대전 성계도 홀로그램 — 태양계 행성 7개 · 항로 · 양쪽 편대를 홀로그램으로 그린다 (fleetwarui.js 가 쓴다)
//  · 행성은 저마다의 빛깔·크기·생김새 그대로(그림 파일 없이 캔버스에 그려 만든 무늬): Mercury 회색 크레이터 · Venus 주황 구름 · Earth 바다·대륙·구름 + 달 · Mars 붉은 땅 + 극관
//    Jupiter 줄무늬 + 대적점 · Saturn 고리 · Neptune 짙은 파랑 + 폭풍 띠. 가장자리 빛(주인 색: 나 하늘 · 적 빨강 · 중립 보라)과 고정 주사선으로 홀로그램 느낌을 낸다
//    같은 무늬를 전투 맵(modes/fleetwar.js)의 배경 행성에도 쓴다 → planetTexture · ringTexture
//  · 따로 캔버스를 만들지 않는다: 메뉴 3D 대신 게임 렌더러로 이 장면을 그린다 (main.js → ui.fwFrame). 화면에서 차지할 자리(rect)에 맞춰 시점 중심을 옮긴다
//  · 끌어서 돌리기 · 두 손가락/휠로 확대 · 눌러서 행성 고르기 (입력은 fleetwarui.js 가 받아 drag/zoom/pick 을 부른다)
//  · 전투 재생(play): 전선마다 양쪽 함선이 포화를 주고받고, 진 쪽이 사그라든 뒤 행성 테두리 빛이 바뀐다
//  · 깜빡임 없음: 주사선은 고정 무늬, 빛은 일정. 움직임은 느린 자전 · 항로를 흐르는 점 · 부드러운 번짐뿐
import * as THREE from "../vendor/three.module.min.js";
import * as FW from "./fleetwarcore.js";

const V3 = THREE.Vector3, PI = Math.PI;
export const HOLO_BLOOM = { strength: 0.36, radius: 0.6, threshold: 0.72, ink: false, look: { ao: 0, scatter: 0, shafts: 0 } };
export const SIDE_COL = [0x4fe0ff, 0xff4f34, 0x8f9cff];
const GOLD = 0xffd24a, FLOOR = -2.6, PLAY_T = 3.4;
// 성계도 위 자리: 태양(왼쪽 밖)에서 바깥으로 지그재그
const P3 = [[-12.3, 0.2, 1.3], [-9.5, 0.9, -2.2], [-6.2, -0.3, 2.3], [-3.0, 0.6, -1.4], [1.6, -0.1, 2.2], [7.0, 1.0, -2.3], [12.0, 0.1, 1.5]].map((p) => new V3(...p));
const RAD = FW.PLANETS.map((p) => p.r);
const SELR = RAD.map((r, i) => (i === 5 ? r * 2.5 : r * 1.45 + 0.25));
const _v = new V3(), _c = new THREE.Color();
const add = (o) => Object.assign(o, { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
const lineMat = (color, opacity) => new THREE.LineBasicMaterial(add({ color, opacity }));
const fillMat = (color, opacity) => new THREE.MeshBasicMaterial(add({ color, opacity, side: THREE.DoubleSide }));
function circlePts(r, n = 48) { const a = []; for (let i = 0; i < n; i++) { const p = (i / n) * PI * 2, q = ((i + 1) / n) * PI * 2; a.push(Math.cos(p) * r, 0, Math.sin(p) * r, Math.cos(q) * r, 0, Math.sin(q) * r); } return a; }
function segGeo(arr) { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(arr, 3)); return g; }

// ── 행성 무늬 (캔버스) ──
const hsh = (x, y, s) => { let n = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1274126177); n = Math.imul(n ^ (n >>> 13), 1103515245); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
function vnoise(x, y, per, s) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy), w = (i) => ((i % per) + per) % per;
  const a = hsh(w(xi), yi, s), b = hsh(w(xi + 1), yi, s), c = hsh(w(xi), yi + 1, s), d = hsh(w(xi + 1), yi + 1, s);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}
// 가로(경도)로 이어지는 무늬 잡음. u·v = 0~1
function fbm(u, v, per, s, oct = 4) { let a = 0, amp = 0.5, f = 1, n = 0; for (let o = 0; o < oct; o++) { a += amp * vnoise(u * per * f, v * per * 0.5 * f, per * f, s + o * 31); n += amp; amp *= 0.5; f *= 2; } return a / n; }
const hx = (h) => [(h >> 16) & 255, (h >> 8) & 255, h & 255];
const mix = (a, b, k) => { k = k < 0 ? 0 : k > 1 ? 1 : k; return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]; };
const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const wrapU = (d) => d - Math.round(d);
// 타원 얼룩: 가운데 1 → 가장자리 0 을 넘어 음수
const spot = (u, v, cu, cv, ru, rv) => 1 - Math.hypot(wrapU(u - cu) / ru, (v - cv) / rv);
const C = {
  me: [hx(0x4a4744), hx(0xb5aea4), hx(0xddd6ca)],
  ve: [hx(0xa9621a), hx(0xf2d283), hx(0xfff1c4)],
  ea: [hx(0x0c2f6e), hx(0x1f66b8), hx(0x3f8a3c), hx(0x9a8450), hx(0xffffff), hx(0x245c2e)],
  ma: [hx(0x8a3517), hx(0xd56d3c), hx(0x53261a), hx(0xf6f1ea)],
  sa: [hx(0xbfa167), hx(0xf0e2b6), hx(0x9d8c6c)],
  ne: [hx(0x15309a), hx(0x3d73ea), hx(0x9cc0ff), hx(0x0d1c66), hx(0xeef5ff)],
};
const JB = [[0, 0x7d6f62], [0.1, 0xa8937a], [0.19, 0xdccaa6], [0.27, 0xe3d2b0], [0.3, 0xa9683c], [0.4, 0xb9774a], [0.43, 0xe6d6b6], [0.5, 0xd9c193], [0.54, 0xe2d0ae], [0.57, 0x9c4f2e], [0.66, 0xb06a40], [0.69, 0xe0cfac], [0.76, 0xc09a70], [0.8, 0xdccaa8], [0.87, 0xa58e76], [1, 0x7a6c60]].map(([t, c]) => [t, hx(c)]);
let CRATERS = null;
const PAINT = [
  // Mercury: 회색 바탕 + 크레이터
  (u, v) => {
    if (!CRATERS) { CRATERS = []; for (let i = 0; i < 52; i++) CRATERS.push([hsh(i, 1, 5), 0.1 + hsh(i, 2, 5) * 0.8, 0.012 + hsh(i, 3, 5) ** 2 * 0.06]); }
    let c = mix(C.me[0], C.me[1], sm(0.25, 0.75, fbm(u, v, 8, 11, 5)));
    const cl = Math.max(0.25, Math.cos((v - 0.5) * PI));
    for (const [cu, cv, r] of CRATERS) { const d = Math.hypot(wrapU(u - cu) * 2 * cl, v - cv) / r; if (d < 1) c = mix(c, C.me[0], 0.75 - 0.45 * d); else if (d < 1.3) c = mix(c, C.me[2], (1.3 - d) / 0.3 * 0.7); }
    return c;
  },
  // Venus: 주황빛 구름 띠가 소용돌이친다
  (u, v) => {
    const w = fbm(u, v, 6, 21, 4), lat = v + (w - 0.5) * 0.16 + 0.025 * Math.sin(u * PI * 6 + v * 9), b = 0.5 + 0.5 * Math.sin(lat * 30 + w * 4);
    return mix(mix(C.ve[0], C.ve[1], 0.2 + 0.6 * b + 0.25 * (fbm(u, v, 14, 23, 3) - 0.5)), C.ve[2], sm(0.58, 0.8, w) * 0.6);
  },
  // Earth: 바다 · 대륙 · 극지 얼음 · 구름
  (u, v) => {
    const n = fbm(u, v, 6, 31, 5), lat = Math.abs(v - 0.5) * 2, land = sm(0.52, 0.56, n + (0.5 - lat) * 0.06);
    let c = mix(C.ea[0], C.ea[1], sm(0.36, 0.53, n));
    c = mix(c, mix(mix(C.ea[5], C.ea[2], fbm(u, v, 16, 33, 3)), C.ea[3], sm(0.3, 0.7, fbm(u, v, 10, 35, 3)) * (1 - sm(0.1, 0.55, Math.abs(lat - 0.3)))), land);
    c = mix(c, C.ea[4], sm(0.85, 0.92, lat + (n - 0.5) * 0.25));
    const cl = fbm(u + 0.3 * fbm(u, v, 5, 37, 2), v, 12, 39, 4);
    return mix(c, C.ea[4], sm(0.57, 0.74, cl) * 0.85);
  },
  // Mars: 붉은 땅 · 어두운 지대 · 흰 극관
  (u, v) => {
    const n = fbm(u, v, 7, 41, 5), lat = Math.abs(v - 0.5) * 2;
    let c = mix(C.ma[0], C.ma[1], sm(0.25, 0.75, n));
    c = mix(c, C.ma[2], sm(0.55, 0.7, fbm(u, v, 5, 43, 4)) * 0.7 * (1 - sm(0.5, 0.8, lat)));
    return mix(c, C.ma[3], sm(0.74, 0.8, lat + (n - 0.5) * 0.12 + (v < 0.5 ? 0.03 : -0.03)));
  },
  // Jupiter: 줄무늬 + 대적점 (남반구, 화면 쪽 경도 0.25)
  (u, v) => {
    const t = fbm(u, v, 10, 51, 4), lat = Math.max(0, Math.min(0.999, v + (t - 0.5) * 0.04 + 0.006 * Math.sin(u * PI * 12 + v * 40)));
    let i = 0; while (JB[i + 1][0] < lat) i++;
    let c = mix(JB[i][1], JB[i + 1][1], sm(JB[i][0], JB[i + 1][0], lat));
    c = mix(c, [255, 250, 240], (fbm(u * 2 % 1, v, 20, 53, 3) - 0.5) * 0.3);
    const e = spot(u, v, 0.25, 0.64, 0.06, 0.06);
    if (e > -0.35) c = e > 0 ? mix(c, hx(0xb8341c), 0.6 + 0.4 * sm(0, 0.5, e)) : mix(c, hx(0xf6ead6), (e + 0.35) / 0.35 * 0.6);
    return c;
  },
  // Saturn: 옅은 금빛 띠 (고리는 따로)
  (u, v) => {
    const lat = v + (fbm(u, v, 8, 61, 3) - 0.5) * 0.02, b = 0.5 + 0.5 * Math.sin(lat * 30);
    return mix(mix(C.sa[0], C.sa[1], 0.25 + 0.6 * b), C.sa[2], sm(0.6, 1, Math.abs(v - 0.5) * 2) * 0.8);
  },
  // Neptune: 짙은 파랑 · 밝은 폭풍 띠 · 검은 점과 흰 구름
  (u, v) => {
    const n = fbm(u, v, 8, 71, 4), lat = v + (n - 0.5) * 0.04;
    let c = mix(C.ne[0], C.ne[1], 0.35 + 0.3 * Math.sin(lat * 18) + (n - 0.5) * 0.5);
    c = mix(c, C.ne[2], Math.max(0, 1 - Math.abs(lat - 0.36) / 0.045) * (0.45 + 0.5 * fbm(u, v, 20, 73, 3)));
    c = mix(c, C.ne[3], sm(0, 0.4, spot(u, v, 0.3, 0.6, 0.05, 0.055)) * 0.9);
    c = mix(c, C.ne[4], sm(0.2, 0.7, spot(u, v, 0.27, 0.675, 0.05, 0.012)) * 0.9);
    return mix(c, C.ne[4], sm(0.66, 0.8, fbm(u, v * 3, 16, 75, 3)) * Math.max(0, 1 - Math.abs(lat - 0.5) / 0.1) * 0.6);
  },
  // 달 (Earth 곁)
  (u, v) => mix(hx(0x55555a), hx(0xb9b9bd), sm(0.3, 0.7, fbm(u, v, 8, 81, 4))),
];
const CANV = {};
function planetCanvas(i, w) {
  const key = i + ":" + w; if (CANV[key]) return CANV[key];
  const h = w >> 1, cv = document.createElement("canvas"); cv.width = w; cv.height = h;
  const g = cv.getContext("2d"), im = g.createImageData(w, h), d = im.data, f = PAINT[i];
  for (let y = 0, o = 0; y < h; y++) for (let x = 0; x < w; x++, o += 4) { const c = f((x + 0.5) / w, (y + 0.5) / h); d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = 255; }
  g.putImageData(im, 0, 0);
  return (CANV[key] = cv);
}
// 행성 i (0 Mercury … 6 Neptune · 7 달)의 무늬. w = 가로 픽셀(세로는 절반). 쓰고 나면 dispose
export function planetTexture(i, w = 256) {
  const t = new THREE.CanvasTexture(planetCanvas(i, w)); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4;
  return t;
}
// Saturn 고리: 안쪽 → 바깥쪽 (C · B · 카시니 틈 · A · 엥케 틈)
export function ringTexture() {
  if (!CANV.ring) {
    const cv = (CANV.ring = document.createElement("canvas")); cv.width = 256; cv.height = 4;
    const g = cv.getContext("2d"), im = g.createImageData(256, 4), d = im.data;
    for (let x = 0; x < 256; x++) {
      const t = x / 255, n = 0.75 + 0.25 * hsh(x >> 1, 3, 9);
      let a = t < 0.02 ? 0 : t < 0.2 ? 0.28 : t < 0.6 ? 0.95 : t < 0.67 ? 0.05 : t < 0.9 ? 0.75 : t < 0.92 ? 0.1 : t < 0.985 ? 0.6 : 0;
      const c = mix(hx(0x9c8a6a), hx(0xf1e3bd), t < 0.2 ? 0.2 : t < 0.6 ? 0.9 * n : 0.6 * n);
      for (let y = 0; y < 4; y++) { const o = (y * 256 + x) * 4; d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = 255 * a * n; }
    }
    g.putImageData(im, 0, 0);
  }
  const t = new THREE.CanvasTexture(CANV.ring); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
// 고리 원반: uv.x = 안쪽 0 → 바깥쪽 1
export function ringGeo(r0, r1, seg = 72) {
  const g = new THREE.RingGeometry(r0, r1, seg, 1), P = g.attributes.position, U = g.attributes.uv;
  for (let i = 0; i < P.count; i++) U.setXY(i, (Math.hypot(P.getX(i), P.getY(i)) - r0) / (r1 - r0), 0.5);
  g.rotateX(-PI / 2);
  return g;
}

// 함선 꼴(뱃머리 +x). 기함은 길고 큰 쐐기 + 함교, 호위는 종류마다 다른 윤곽
function shipGeos() {
  const rx = (g) => g.rotateZ(-PI / 2), G = {
    cv: rx(new THREE.ConeGeometry(0.17, 0.62, 4)),
    dd: rx(new THREE.ConeGeometry(0.11, 0.8, 3)),
    sp: new THREE.OctahedronGeometry(0.25),
    cr: rx(new THREE.CylinderGeometry(0.07, 0.2, 0.86, 6)),
    ca: new THREE.BoxGeometry(1.05, 0.09, 0.4),
    bb: rx(new THREE.CylinderGeometry(0.1, 0.3, 1.2, 6)),
    fl: rx(new THREE.CylinderGeometry(0.1, 0.52, 2.5, 4)).scale(1, 0.55, 1),
    pl: new THREE.CylinderGeometry(0.2, 0.26, 0.14, 8),
  }, out = {};
  for (const k in G) out[k] = { fill: G[k], edge: new THREE.EdgesGeometry(G[k]) };
  return out;
}
const PLANET_VS = "varying vec3 vN; varying vec3 vV; varying vec3 vO; varying vec2 vU; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); vO = normal; vU = uv; gl_Position = projectionMatrix * mv; }";

export class Holo {
  constructor() {
    const sc = (this.scene = new THREE.Scene());
    sc.background = new THREE.Color(0x030812);
    this.camera = new THREE.PerspectiveCamera(38, 2, 0.5, 200);
    this.az = -0.06; this.el = 0.5; this.zoom = 1; this.d0 = 26; this.vaz = 0; this.t = 0;
    this.rect = { x: 0, y: 0, w: 1, h: 1 }; this.W = 1; this.H = 1;
    this.geos = shipGeos();
    this.fill = SIDE_COL.map((c) => fillMat(c, 0.2)); this.edge = SIDE_COL.map((c) => lineMat(c, 0.95)); this.solid = SIDE_COL.map((c) => fillMat(c, 0.62));
    this.pipGeo = new THREE.OctahedronGeometry(0.075); this.pipMat = new THREE.MeshBasicMaterial(add({ color: GOLD, opacity: 0.95 }));
    this.ringGeo = new THREE.TorusGeometry(1, 0.016, 4, 56); this.ringGeo.rotateX(PI / 2);
    this._floor(); this._sun(); this._planets(); this._lanes(); this._dust(); this._shots();
    this.view = null; this.playing = null; this.pulses = [];
  }

  // 바닥: 둥근 격자 + 옅은 빛 원반
  _floor() {
    const a = [];
    for (const r of [4, 8, 12, 16]) a.push(...circlePts(r, 72));
    for (let i = 0; i < 16; i++) { const p = (i / 16) * PI * 2; a.push(Math.cos(p) * 4, 0, Math.sin(p) * 4, Math.cos(p) * 16, 0, Math.sin(p) * 16); }
    const grid = new THREE.LineSegments(segGeo(a), lineMat(0x2f7fd0, 0.22)); grid.position.y = FLOOR; this.scene.add(grid);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(16, 56), new THREE.ShaderMaterial(add({
      vertexShader: "varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: "varying vec2 vU; void main(){ float d = distance(vU, vec2(0.5)) * 2.0; float a = (1.0 - smoothstep(0.0, 1.0, d)) * 0.13 + (1.0 - smoothstep(0.9, 1.0, d)) * 0.03; gl_FragColor = vec4(0.12, 0.42, 0.9, 1.0) * a; }",
    })));
    disc.rotation.x = -PI / 2; disc.position.y = FLOOR - 0.02; this.scene.add(disc);
  }
  // 태양: 왼쪽 끝의 은은한 빛 덩이 (밝기 일정)
  _sun() {
    const m = new THREE.Mesh(new THREE.SphereGeometry(3.4, 32, 20), new THREE.ShaderMaterial(add({
      vertexShader: PLANET_VS,
      fragmentShader: "varying vec3 vN; varying vec3 vV; void main(){ float f = max(dot(normalize(vN), normalize(vV)), 0.0); gl_FragColor = vec4(mix(vec3(1.0, 0.42, 0.08), vec3(1.0, 0.86, 0.5), f * f) * pow(f, 1.6) * 0.8, 1.0); }",
    })));
    m.position.set(-18.2, 0.3, 0); this.scene.add(m);
  }
  _planets() {
    const L = new V3(-0.7, 0.4, 0.6).normalize();
    const FS = `uniform sampler2D map; uniform vec3 uC; uniform vec3 uL; uniform float uS; varying vec3 vN; varying vec3 vV; varying vec3 vO; varying vec2 vU;
      void main(){ vec3 c = texture2D(map, vU).rgb; vec3 n = normalize(vN);
        float l = dot(normalize(mat3(viewMatrix) * uL), n);
        c *= 0.4 + 0.52 * smoothstep(-0.4, 0.75, l);
        float f = 1.0 - abs(dot(n, normalize(vV)));
        float scan = 0.87 + 0.13 * smoothstep(0.35, 0.65, fract(vO.y * uS));
        gl_FragColor = vec4(c * scan + uC * (pow(f, 2.6) * 0.62 + 0.02), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`;
    const body = (R, tex, color, seg = 40) => new THREE.Mesh(new THREE.SphereGeometry(R, seg, Math.round(seg * 0.6)), new THREE.ShaderMaterial({ fog: false, uniforms: { map: { value: tex }, uC: { value: color }, uL: { value: L }, uS: { value: 7 } }, vertexShader: PLANET_VS, fragmentShader: FS }));
    this.pl = FW.PLANETS.map((D, i) => {
      const g = new THREE.Group(), R = RAD[i], fy = FLOOR - P3[i].y; g.position.copy(P3[i]); this.scene.add(g);
      const color = new THREE.Color(SIDE_COL[2]);
      const tilt = new THREE.Group(); tilt.rotation.set(i === 5 ? 0.3 : i === 4 || i === 6 ? -0.28 : 0.08, 0, [0.02, 0.05, 0.4, 0.42, 0.06, 0.42, 0.45][i]); g.add(tilt);
      const core = body(R, planetTexture(i, i >= 4 || i === 2 ? 512 : 256), color); tilt.add(core);
      // 가장자리 너머로 번지는 빛 (주인 색)
      const halo = new THREE.Mesh(new THREE.SphereGeometry(R * 1.2, 28, 16), new THREE.ShaderMaterial(add({ side: THREE.BackSide, uniforms: { uC: { value: color } }, vertexShader: PLANET_VS,
        fragmentShader: "uniform vec3 uC; varying vec3 vN; varying vec3 vV; void main(){ float f = abs(dot(normalize(vN), normalize(vV))); gl_FragColor = vec4(uC * pow(f, 2.6) * 0.5, 1.0); }" })));
      g.add(halo);
      let moon = null;
      if (i === 2) { moon = body(0.2, planetTexture(7, 128), color, 16); moon.material.uniforms.uS.value = 0; g.add(moon); }
      if (i === 5) {
        const ring = new THREE.Mesh(ringGeo(R * 1.28, R * 2.3), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, uniforms: { map: { value: ringTexture() } },
          vertexShader: "varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
          fragmentShader: "uniform sampler2D map; varying vec2 vU; void main(){ vec4 c = texture2D(map, vU); gl_FragColor = vec4(c.rgb * 0.8, c.a * 0.92);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}" }));
        ring.renderOrder = 2; tilt.add(ring);
      }
      const stem = new THREE.Line(segGeo([0, -R, 0, 0, fy, 0]), lineMat(color, 0.35)); stem.material.color = color;
      const base = new THREE.LineSegments(segGeo(circlePts(0.75, 36)), lineMat(color, 0.6)); base.material.color = color; base.position.y = fy;
      // 수도: 바닥의 금빛 고리 · 배치할 수 있는 곳: 바닥의 넓은 고리 · 고른 곳: 흰 고리 둘
      const cap = new THREE.LineSegments(segGeo([...circlePts(1.0, 40), ...circlePts(1.12, 40)]), lineMat(GOLD, 0.9)); cap.position.y = fy; cap.visible = false;
      const can = new THREE.LineSegments(segGeo(circlePts(1.5, 48)), lineMat(0x9fe8ff, 0.55)); can.position.y = fy; can.visible = false;
      const sel = new THREE.Group();
      const s1 = new THREE.Mesh(this.ringGeo, fillMat(0xffffff, 0.9)); s1.scale.setScalar(SELR[i]); if (i === 5) s1.rotation.copy(tilt.rotation);
      const s2 = new THREE.Mesh(this.ringGeo, fillMat(0xffffff, 0.7)); s2.scale.setScalar(1.9); s2.position.y = fy;
      sel.add(s1, s2); sel.visible = false;
      g.add(stem, base, cap, can, sel);
      const fleet = new THREE.Group(); g.add(fleet);
      return { g, R, color, to: new THREE.Color(SIDE_COL[2]), core, moon, sel, can, cap, fleet, ships: [] };
    });
  }
  _lanes() {
    this.lanes = FW.LANES.map(([a, b]) => {
      const d = _v.copy(P3[b]).sub(P3[a]).normalize(), A = P3[a].clone().addScaledVector(d, RAD[a] * 1.25 + 0.15), B = P3[b].clone().addScaledVector(d, -RAD[b] * 1.25 - 0.15);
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

  // 함선 그림: 기함·포대는 면 + 모서리 선, 호위 전대는 작은 면 하나 (그리기 호출을 아낀다)
  _glyph(k, s, side) {
    const o = new THREE.Group(), G = this.geos[k], big = k === "fl" || k === "pl";
    const body = new THREE.Group();
    if (big) body.add(new THREE.Mesh(G.fill, this.fill[side]), new THREE.LineSegments(G.edge, this.edge[side])); else body.add(new THREE.Mesh(G.fill, this.solid[side]));
    body.scale.setScalar(k === "fl" ? 0.85 : big ? 1.2 : [0.8, 0.8, 1.05, 1.3][s]);
    if (side) body.rotation.y = PI;
    o.add(body);
    if (k === "fl") { const p = new THREE.Mesh(this.pipGeo, this.pipMat); p.scale.setScalar(1.4); p.position.set(0, 0.42, 0); o.add(p); }
    return o;
  }
  // 화면 상태를 그림에 반영. view = { home: [내 수도, 적 수도] | null, planets: [{ owner, sel, can, a: { side, list: [{ k, s }], plat }, b: { … } }] }
  sync(view) {
    this.view = view;
    view.planets.forEach((v, i) => {
      const P = this.pl[i], R = P.R;
      P.to.set(SIDE_COL[v.owner]); P.sel.visible = !!v.sel; P.can.visible = !!v.can && !v.sel; P.cap.visible = !!view.home && view.home.includes(i);
      for (const sh of P.ships) P.fleet.remove(sh.o);
      P.ships = [];
      [v.a, v.b].forEach((F, fi) => {
        if (!F) return;
        // 편대는 행성 앞쪽(시점 쪽)에: 내 편은 왼쪽, 상대는 오른쪽. 기함이 가운데, 호위는 그 앞에 줄지어 선다
        const dir = fi ? 1 : -1, n = F.list.length, bx = dir * (R * 0.5 + 1.0), bz = R * 0.75 + 0.9;
        let e = 0;
        F.list.forEach((u, j) => {
          const o = this._glyph(u.k, u.s, F.side);
          if (u.k === "fl") o.position.set(bx, -0.1, bz);
          else { const col = e % 4, row = Math.floor(e / 4); o.position.set(bx + (col - 1.5) * 0.52 * -dir, -0.45 + (col % 2 ? 0.12 : 0), bz + 0.62 + row * 0.42); e++; }
          P.fleet.add(o); P.ships.push({ o, fi, i: j, y: o.position.y, ph: i * 1.7 + j * 0.9 + fi, k: 1, dead: false });
        });
        for (let j = 0; j < (F.plat || 0); j++) {
          const a = (j - ((F.plat - 1) / 2)) * 0.7, o = this._glyph("pl", 1, F.side), rr = R + 0.4;
          o.position.set(dir * Math.cos(a) * rr * 0.55, R * 0.8 + 0.35, Math.sin(a) * rr - (i === 5 ? 0 : 0));
          P.fleet.add(o); P.ships.push({ o, fi, i: n + j, y: o.position.y, ph: j, k: 1, dead: false, pl: true });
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
    this.d0 = Math.max(15.6 / (t * (r.w / this.H)), 6.3 / (t * (r.h / this.H)));
    const d = this.d0 * this.zoom, ce = Math.cos(this.el);
    c.position.set(Math.sin(this.az) * ce * d, Math.sin(this.el) * d - 0.2, Math.cos(this.az) * ce * d);
    c.lookAt(0, -0.2, 0);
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
    for (let i = 0; i < P3.length; i++) { this.screen(i, o); const d = Math.hypot(o.x - x, o.y - y), lim = Math.max(40, o.r * 1.5); if (d < lim && d < bd) { bd = d; best = i; } }
    return best;
  }

  frame(dt, rect, W, H) {
    this.rect = rect; this.W = W; this.H = H; this.t += dt;
    this._cam();
    const t = this.t;
    for (const P of this.pl) {
      P.color.lerp(P.to, Math.min(1, dt * 3));
      P.core.rotation.y = P === this.pl[4] || P === this.pl[6] ? Math.sin(t * 0.09) * 0.45 : t * 0.05;   // 느린 자전 (Jupiter · Neptune 은 점이 보이게 조금씩만 돈다)
      if (P.moon) P.moon.position.set(Math.cos(t * 0.12) * P.R * 1.9, 0.25, Math.sin(t * 0.12) * P.R * 1.9);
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
      u.m.scale.setScalar(u.R * (1.3 + k * 2.0) + 0.4); u.m.material.opacity = 0.8 * (1 - k) * (1 - k);
    }
  }
}
