// 함대전 행성 맵 — 넓은 육각 타일 맵과 그 위의 함선, 아래에 깔린 행성을 그린다 (fleetwarui.js 가 쓴다)
//  · 타일 420칸은 InstancedBufferGeometry 하나(그리기 1회). 지형 무늬는 캔버스에 그린 아틀라스 한 장(그림 파일 없음)
//    타일마다 [지형 · 안개(0 못 봄 · 1 본 적 있음 · 2 지금 보임) · 표시(1 카드 범위 · 2 목적지 · 3 포격 예고)] 를 넘긴다. 타일은 반투명이라 아래의 행성이 비친다
//  · 지형 장식: 암석·잔해 덩어리 / 기뢰 / 수리 정거장 / 중계 위성 — 종류마다 InstancedMesh 하나. 못 본 타일의 장식은 그리지 않는다
//  · 함선: 주 전함 = megaShip(양쪽 한 척씩) · 기함 = 순양함 선체를 InstancedMesh 로(편마다 그리기 3회). 발밑 고리(편 색) · 고른 함선 고리 · 목적지 고리 · 카드 범위 고리는 고리 묶음 하나
//    내구 막대는 화면을 보는 네모 묶음 하나. 길(고른 함선 → 목적지)은 선 묶음 하나
//  · 포화: 빔 · 예광탄 · 굽어 날아가는 미사일은 길쭉한 상자 묶음 하나, 폭발은 번지는 빛 구(球) 묶음 하나, 기함의 드론 편대는 세모 셋짜리 묶음 하나(기함마다 하나씩만 뜬다)
//    모두 한 번 그리고 사그라진다 — 화면 전체 섬광·점멸·반복 없음
//  · 시점: 위에서 비스듬히 내려다본다. 끌어서 옮기기 · 두 손가락/휠 확대·축소
//  · 따로 캔버스를 만들지 않는다: 게임 렌더러로 이 장면을 그린다 (main.js → ui.fwFrame)
import * as THREE from "../vendor/three.module.min.js";
import * as FW from "./fleetwarcore.js";
import { planetTexture, ringTexture, ringGeo } from "./fleetwarholo.js";
import { fleetMats, allyShip, eiaShip, megaShip } from "./fleetmodels.js";

const V3 = THREE.Vector3, PI = Math.PI, NT = FW.NT;
export const MAP_BLOOM = { strength: 0.32, radius: 0.5, threshold: 0.84, ink: false, look: { ao: 0, scatter: 0, shafts: 0 } };
export const XM = (FW.MW - 0.5) * FW.SX, ZM = (FW.MH - 1) * FW.SZ;
const SIDE = [0x4fd8ff, 0xff5a40], EL = 0.96, NSHIP = 2 + FW.NFL_MAX * 2;
const _v = new V3(), _v2 = new V3(), _v3 = new V3(), _q = new THREE.Quaternion(), _s = new V3(), _m = new THREE.Matrix4(), _c = new THREE.Color(), _e = new THREE.Euler(), ZAX = new V3(0, 0, 1);
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const ease = (k) => (k < 0 ? 0 : k > 1 ? 1 : k * k * (3 - 2 * k));
const hsh = (a, b) => { let n = Math.imul(a, 374761393) ^ Math.imul(b, 668265263); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
// 지형 빛깔 [바탕, 무늬, 불투명도]
export const PAL = {
  open: ["#26324c", "#6f86b0", 0.1], lane: ["#1c6f90", "#8fe0ff", 0.46], glare: ["#b08f3a", "#fff2b0", 0.52], heat: ["#a0472a", "#ffb070", 0.58],
  shade: ["#161a30", "#6a74a8", 0.78], acid: ["#7a8720", "#e6f27a", 0.54], cloud: ["#646b84", "#d4daee", 0.64], relay: ["#1d7460", "#8ff0d0", 0.48],
  dust: ["#90592f", "#e8b080", 0.64], storm: ["#80603c", "#f0d2a8", 0.6], magnet: ["#4f409a", "#c0b0ff", 0.54], debris: ["#7c7662", "#e8e2c8", 0.5],
  mine: ["#62222d", "#ff9aa0", 0.46], ice: ["#4a8db4", "#e8f8ff", 0.58], well: ["#2a1c50", "#a890e8", 0.74], dock: ["#1c7c3c", "#a8ffc0", 0.56], rock: ["#34343c", "#8a8a96", 0.66],
};
const AC = 6, AR = 3;
// 타일 한 칸의 무늬 (g: 2d · x·y: 네모 왼쪽 위 · T: 네모 크기 · s: 난수 씨)
function pattern(g, t, x, y, T, s) {
  const R = (k) => hsh(s * 31 + k, k * 7 + 3), cx = x + T / 2, cy = y + T / 2;
  g.lineWidth = Math.max(1.5, T * 0.028); g.lineCap = "round";
  const L = (a, b, d, e) => { g.beginPath(); g.moveTo(x + a * T, y + b * T); g.lineTo(x + d * T, y + e * T); g.stroke(); };
  const blob = (px, py, rr, n = 6) => { g.beginPath(); for (let k = 0; k < n; k++) { const a = (k / n) * PI * 2 + R(k + px), q = rr * (0.7 + R(k * 5 + py) * 0.5); k ? g.lineTo(px + Math.cos(a) * q, py + Math.sin(a) * q) : g.moveTo(px + Math.cos(a) * q, py + Math.sin(a) * q); } g.closePath(); g.fill(); };
  if (t === "lane") for (const o of [0.26, 0.48]) { g.beginPath(); g.moveTo(x + (o + 0.0) * T, y + 0.34 * T); g.lineTo(x + (o + 0.16) * T, cy); g.lineTo(x + o * T, y + 0.66 * T); g.stroke(); }
  else if (t === "glare") { for (let i = 0; i < 6; i++) { const a = i * PI / 3 + 0.26; L(0.5 + Math.cos(a) * 0.15, 0.5 + Math.sin(a) * 0.15, 0.5 + Math.cos(a) * 0.34, 0.5 + Math.sin(a) * 0.34); } g.beginPath(); g.arc(cx, cy, T * 0.09, 0, 7); g.fill(); }
  else if (t === "heat") for (const o of [0.32, 0.5, 0.68]) { g.beginPath(); for (let i = 0; i <= 8; i++) { const px = x + (0.22 + i * 0.07) * T, py = y + (o + Math.sin(i * 1.5 + o * 9) * 0.045) * T; i ? g.lineTo(px, py) : g.moveTo(px, py); } g.stroke(); }
  else if (t === "shade") { g.beginPath(); g.arc(cx, cy, T * 0.22, 0.6, 0.6 + PI * 1.2); g.stroke(); g.beginPath(); g.arc(cx + T * 0.08, cy - T * 0.05, T * 0.2, 1.3, 3.5); g.stroke(); }
  else if (t === "acid") for (let i = 0; i < 5; i++) { g.beginPath(); g.arc(x + (0.26 + R(i) * 0.48) * T, y + (0.26 + R(i + 9) * 0.48) * T, T * (0.035 + R(i + 5) * 0.05), 0, 7); g.stroke(); }
  else if (t === "cloud") for (let i = 0; i < 4; i++) { const px = x + (0.3 + R(i) * 0.4) * T, py = y + (0.3 + R(i + 4) * 0.4) * T, rr = T * (0.16 + R(i + 8) * 0.1), gr = g.createRadialGradient(px, py, 0, px, py, rr); gr.addColorStop(0, g.strokeStyle); gr.addColorStop(1, "rgba(0,0,0,0)"); const f = g.fillStyle; g.fillStyle = gr; g.fillRect(px - rr, py - rr, rr * 2, rr * 2); g.fillStyle = f; }
  else if (t === "relay") { for (const rr of [0.12, 0.22, 0.32]) { g.beginPath(); g.arc(cx, cy + T * 0.12, T * rr, PI * 1.2, PI * 1.8); g.stroke(); } g.beginPath(); g.arc(cx, cy + T * 0.12, T * 0.04, 0, 7); g.fill(); }
  else if (t === "dust") for (let i = 0; i < 6; i++) { const a = 0.2 + R(i) * 0.36, b = 0.26 + i * 0.1; L(a, b, a + 0.24, b - 0.06); }
  else if (t === "storm") for (const o of [0.36, 0.6]) { g.beginPath(); for (let i = 0; i <= 10; i++) { const px = x + (0.18 + i * 0.064) * T, py = y + (o + Math.sin(i * 0.9 + o * 9) * 0.07) * T; i ? g.lineTo(px, py) : g.moveTo(px, py); } g.stroke(); }
  else if (t === "magnet") for (const sgn of [-1, 1]) for (const rr of [0.14, 0.25]) { g.beginPath(); g.ellipse(cx + sgn * T * rr * 0.6, cy, T * rr * 0.6, T * rr, 0, 0, 7); g.stroke(); }
  else if (t === "debris") for (let i = 0; i < 6; i++) blob(x + (0.24 + R(i) * 0.52) * T, y + (0.24 + R(i + 6) * 0.52) * T, T * (0.03 + R(i + 3) * 0.04), 5);
  else if (t === "rock") for (let i = 0; i < 3; i++) blob(x + (0.32 + R(i) * 0.36) * T, y + (0.32 + R(i + 6) * 0.36) * T, T * (0.1 + R(i + 3) * 0.08), 7);
  else if (t === "mine") { g.beginPath(); g.arc(cx, cy, T * 0.07, 0, 7); g.stroke(); for (let k = 0; k < 8; k++) { const a = k * PI / 4; L(0.5 + Math.cos(a) * 0.1, 0.5 + Math.sin(a) * 0.1, 0.5 + Math.cos(a) * 0.17, 0.5 + Math.sin(a) * 0.17); } }
  else if (t === "ice") for (let k = 0; k < 3; k++) { const a = k * PI / 3 + 0.26; L(0.5 - Math.cos(a) * 0.24, 0.5 - Math.sin(a) * 0.24, 0.5 + Math.cos(a) * 0.24, 0.5 + Math.sin(a) * 0.24); }
  else if (t === "well") for (const rr of [0.1, 0.2, 0.31]) { g.beginPath(); g.arc(cx, cy, T * rr, 0, 7); g.stroke(); }
  else if (t === "dock") { g.lineWidth = T * 0.07; L(0.5, 0.34, 0.5, 0.66); L(0.34, 0.5, 0.66, 0.5); }
}
let ATLAS = null;
function atlas() {
  if (ATLAS) return ATLAS;
  const CW = 166, CH = 192, cv = document.createElement("canvas"); cv.width = CW * AC; cv.height = CH * AR;
  const g = cv.getContext("2d");
  FW.TK.forEach((t, k) => {
    const P = PAL[t], x = (k % AC) * CW, y = ((k / AC) | 0) * CH;
    g.fillStyle = P[0]; g.fillRect(x, y, CW, CH);
    g.save(); g.beginPath(); g.rect(x, y, CW, CH); g.clip();
    g.globalAlpha = t === "open" ? 0 : 0.55; g.strokeStyle = g.fillStyle = P[1]; pattern(g, t, x, y + (CH - CW) / 2, CW, k + 1); g.restore();
  });
  const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace; tx.generateMipmaps = false; tx.minFilter = tx.magFilter = THREE.LinearFilter;
  return (ATLAS = tx);
}

const PVS = "varying vec3 vN; varying vec3 vW; varying vec2 vU; void main(){ vU = uv; vN = normalize(mat3(modelMatrix) * normal); vec4 wp = modelMatrix * vec4(position, 1.0); vW = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }";
const PFS = `varying vec3 vN; varying vec3 vW; varying vec2 vU; uniform sampler2D map; uniform vec3 sunDir; uniform vec4 atm;
  void main(){
    vec3 n = normalize(vN), c = pow(texture2D(map, vU).rgb, vec3(1.25));
    float l = dot(n, sunDir), k = (0.08 + 0.92 * smoothstep(-0.15, 0.45, l)) * 0.4;
    float f = 1.0 - max(dot(n, normalize(cameraPosition - vW)), 0.0);
    gl_FragColor = vec4(c * k + atm.rgb * atm.a * (pow(f, 2.6) * 0.9 + pow(f, 7.0) * 0.6) * smoothstep(-0.25, 0.3, l), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;
// 아래에 깔리는 행성: R 반지름 · pos 맵 가운데에서 본 자리 · atm 대기 테두리 빛 · sun 해 방향 · rot 자전축 기울기 · spin 처음 자전각 · rock 암석 빛깔
const BACK = [
  { R: 50, pos: [-2, -58, -12], atm: [0.6, 0.55, 0.5, 0.15], sun: [-0.5, 0.75, 0.42], rot: [-1.0, 0.1], spin: 0.6, rock: 0x8a8378 },
  { R: 64, pos: [0, -72, -14], atm: [1.0, 0.8, 0.4, 0.8], sun: [-0.5, 0.75, 0.42], rot: [-1.0, 0.12], spin: 1.2, rock: 0x8a8378 },
  { R: 64, pos: [0, -72, -14], atm: [0.35, 0.6, 1.0, 0.85], sun: [-0.45, 0.78, 0.44], rot: [-1.0, 0.3], spin: 2.2, rock: 0x8f959c },
  { R: 54, pos: [0, -62, -12], atm: [1.0, 0.55, 0.4, 0.4], sun: [-0.45, 0.78, 0.44], rot: [-1.0, 0.3], spin: 0.8, rock: 0x8a5a44 },
  { R: 110, pos: [0, -120, -16], atm: [1.0, 0.85, 0.65, 0.3], sun: [-0.4, 0.8, 0.45], rot: [-1.25, 0.1], spin: 0.2, rock: 0x8a8378 },
  { R: 42, pos: [10, -58, -30], atm: [1.0, 0.9, 0.65, 0.3], sun: [-0.4, 0.8, 0.45], rot: [0.5, 0.3], spin: 0.4, rock: 0xcfd6dc },
  { R: 70, pos: [0, -78, -14], atm: [0.4, 0.6, 1.0, 0.75], sun: [-0.4, 0.8, 0.45], rot: [-1.2, 0.3], spin: -0.2, rock: 0xa8d4ea },
];

export class HexMap {
  constructor() {
    const sc = (this.scene = new THREE.Scene());
    sc.background = new THREE.Color(0x02050c);
    this.camera = new THREE.PerspectiveCamera(38, 2, 0.3, 900);
    this.cx = XM * 0.2; this.cz = ZM / 2; this.gx = this.cx; this.gz = this.cz; this.d = 20; this.dTo = 20; this.intro = 0; this.t = 0; this.hover = -1;
    this.rect = { x: 0, y: 0, w: 1, h: 1 }; this.W = 1; this.H = 1; this.p = -1; this.rs = new Map(); this.back = null; this.M = null;
    this.vis = new Uint8Array(NT).fill(255); this.mk = new Uint8Array(NT); this.mineN = -1; this.markKey = "";
    this.sun = new THREE.DirectionalLight(0xffffff, 2.6); sc.add(this.sun); sc.add(new THREE.HemisphereLight(0xbfd4ff, 0x30384c, 1.5));
    this.mats = fleetMats();
    this._stars(); this._tiles(); this._decor(); this._ships(); this._fx();
  }
  _stars() {
    const n = 520, pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const a = hsh(i, 1) * PI * 2, b = Math.acos(hsh(i, 2) * 2 - 1), k = 0.35 + hsh(i, 3) * 0.65; pos.set([XM / 2 + Math.sin(b) * Math.cos(a) * 420, Math.cos(b) * 420, ZM / 2 + Math.sin(b) * Math.sin(a) * 420], i * 3); col.set([k, k, k * (0.9 + hsh(i, 4) * 0.2)], i * 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    const m = new THREE.Points(g, new THREE.PointsMaterial({ size: 1.7, sizeAttenuation: false, vertexColors: true, fog: false })); m.frustumCulled = false; this.scene.add(m);
  }
  _tiles() {
    const g = new THREE.InstancedBufferGeometry(), pos = [0, 0, 0], edge = [0], idx = [];
    for (let k = 0; k < 6; k++) { const a = k * PI / 3; pos.push(Math.sin(a) * 0.985, 0, Math.cos(a) * 0.985); edge.push(1); idx.push(0, 1 + k, 1 + ((k + 1) % 6)); }
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("aEdge", new THREE.Float32BufferAttribute(edge, 1)); g.setIndex(idx);
    const ip = new Float32Array(NT * 2); for (let i = 0; i < NT; i++) { ip[i * 2] = FW.tileX(i); ip[i * 2 + 1] = FW.tileZ(i); }
    g.setAttribute("iPos", new THREE.InstancedBufferAttribute(ip, 2));
    this.tDat = new THREE.InstancedBufferAttribute(new Float32Array(NT * 3), 3); g.setAttribute("iDat", this.tDat); g.instanceCount = NT;
    this.tile = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, uniforms: { map: { value: atlas() }, uA: { value: FW.TK.map((k) => PAL[k][2]) } },
      vertexShader: `attribute vec2 iPos; attribute vec3 iDat; attribute float aEdge; varying vec2 vU; varying float vE; varying vec3 vD; varying float vH;
        void main(){ vE = aEdge; vD = iDat; float k = floor(iDat.x + 0.5); vec2 l = vec2(position.x / 1.7320508 + 0.5, position.z / 2.0 + 0.5); l = mix(vec2(0.02), vec2(0.98), l);
          vU = vec2((mod(k, ${AC}.0) + l.x) / ${AC}.0, 1.0 - (floor(k / ${AC}.0) + l.y) / ${AR}.0); vH = fract(sin(dot(iPos, vec2(12.9898, 78.233))) * 43758.5453);
          gl_Position = projectionMatrix * viewMatrix * vec4(position.x + iPos.x, 0.0, position.z + iPos.y, 1.0); }`,
      fragmentShader: `uniform sampler2D map; uniform float uA[${FW.TK.length}]; varying vec2 vU; varying float vE; varying vec3 vD; varying float vH;
        void main(){ vec3 c = texture2D(map, vU).rgb * (0.86 + 0.28 * vH); float a = uA[int(vD.x + 0.5)], rim = smoothstep(0.9, 0.95, vE); vec3 col; float al;
          if (vD.y < 0.5) { col = vec3(0.004, 0.007, 0.016) + vec3(0.008, 0.012, 0.024) * rim; al = 0.9; }
          else if (vD.y < 1.5) { float g = dot(c, vec3(0.3, 0.5, 0.2)); col = mix(vec3(g), c, 0.55) * 0.5 + vec3(0.03, 0.045, 0.07) * rim; al = a * 0.32 + 0.62; }
          else { col = c + vec3(0.07, 0.11, 0.17) * rim; al = max(a, rim * 0.45); }
          if (vD.z > 0.5) { vec3 m = vD.z < 1.5 ? vec3(1.0, 0.72, 0.2) : vD.z < 2.5 ? vec3(0.12, 0.7, 1.0) : vec3(1.0, 0.25, 0.08); col = mix(col, m, 0.22 + 0.5 * rim); al = max(al, 0.5); }
          gl_FragColor = vec4(col, al);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` }));
    this.tile.frustumCulled = false; this.tile.renderOrder = 1; this.scene.add(this.tile);
  }
  _decor() {
    const sc = this.scene, inst = (geo, mat, n, ro = 0) => { const im = new THREE.InstancedMesh(geo, mat, n); im.count = 0; im.frustumCulled = false; im.renderOrder = ro; sc.add(im); return im; };
    const rg = new THREE.IcosahedronGeometry(1, 0); rg.scale(1, 0.72, 0.88);
    this.rock = inst(rg, new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true }), 700);
    const mg = new THREE.OctahedronGeometry(0.16, 0);
    this.mineM = inst(mg, new THREE.MeshLambertMaterial({ color: 0x6a2a32, emissive: 0xa02a30, flatShading: true }), 80);
    const d1 = new THREE.TorusGeometry(0.5, 0.07, 6, 20); d1.rotateX(PI / 2); const d2 = new THREE.CylinderGeometry(0.14, 0.14, 0.5, 8), d3 = new THREE.BoxGeometry(1, 0.05, 0.1), d4 = new THREE.BoxGeometry(0.1, 0.05, 1);
    this.dockM = inst(mergeGeo([d1, d2, d3, d4]), new THREE.MeshLambertMaterial({ color: 0x9fd8b0, emissive: 0x123a20 }), 4);
    const s1 = new THREE.BoxGeometry(0.16, 0.16, 0.22), s2 = new THREE.BoxGeometry(0.7, 0.02, 0.18), s3 = new THREE.ConeGeometry(0.1, 0.12, 8); s3.translate(0, 0.14, 0);
    this.relayM = inst(mergeGeo([s1, s2, s3]), new THREE.MeshLambertMaterial({ color: 0xb8e8dc, emissive: 0x0c3a30 }), 40);
  }
  _ships() {
    const M = this.mats, sc = this.scene;
    this.big = ["ally", "eia"].map((style) => { const g = megaShip(style, M, 3), w = new THREE.Group(); g.scale.setScalar(3.4 / 440); w.add(g); w.visible = false; sc.add(w); return w; });
    this.car = [allyShip, eiaShip].map((f) => {
      const g = f(true, M, 5), ms = g.userData.meshes, list = []; this.flK = 1.9 / (g.userData.L || 120);
      for (const k of ["metal", "matte", "glow"]) { if (!ms[k]) continue; const im = new THREE.InstancedMesh(ms[k].geometry, M[k], FW.NFL_MAX); im.count = 0; im.frustumCulled = false; sc.add(im); list.push(im); }
      if (ms.fx) { ms.fx.geometry.dispose(); ms.fx.material.dispose(); }
      g.userData.coneGeo && g.userData.coneGeo.dispose(); g.userData.coneMat && g.userData.coneMat.dispose();
      return list;
    });
    const add = (o) => Object.assign(o, { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    // 고리 묶음: 발밑(편 색) · 고른 함선 · 목적지 · 카드 범위
    const rgm = new THREE.RingGeometry(0.9, 1, 40); rgm.rotateX(-PI / 2);
    this.ringN = 64; this.ring = new THREE.InstancedMesh(rgm, new THREE.MeshBasicMaterial(add({ color: 0xffffff, side: THREE.DoubleSide })), this.ringN); this.ring.count = 0; this.ring.frustumCulled = false; this.ring.renderOrder = 3; sc.add(this.ring);
    this.fxRings = [];
    // 내구 막대
    const hg = new THREE.InstancedBufferGeometry(); hg.setAttribute("position", new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3)); hg.setIndex([0, 1, 2, 0, 2, 3]);
    this.hpP = new THREE.InstancedBufferAttribute(new Float32Array(NSHIP * 3), 3); this.hpV = new THREE.InstancedBufferAttribute(new Float32Array(NSHIP * 4), 4); hg.setAttribute("iPos", this.hpP); hg.setAttribute("iVal", this.hpV); hg.instanceCount = 0;
    this.hp = new THREE.Mesh(hg, new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, fog: false, uniforms: { uAsp: { value: 1 } },
      vertexShader: "attribute vec3 iPos; attribute vec4 iVal; uniform float uAsp; varying vec2 vU; varying vec4 vV; void main(){ vU = position.xy + 0.5; vV = iVal; vec4 c = projectionMatrix * viewMatrix * vec4(iPos, 1.0); c.xy += position.xy * vec2(iVal.z / uAsp, 0.016) * 2.0 * c.w; gl_Position = c; }",
      fragmentShader: "varying vec2 vU; varying vec4 vV; void main(){ vec3 col = vV.y < 0.5 ? vec3(0.31, 0.88, 1.0) : vec3(1.0, 0.38, 0.26); float edge = step(0.12, vU.y) * step(vU.y, 0.88) * step(0.012, vU.x) * step(vU.x, 0.988); vec3 c = vU.x < vV.x ? col : vec3(0.08, 0.1, 0.14); if (vV.w > 0.5 && vU.x < vV.x) c = mix(c, vec3(1.0), 0.55); gl_FragColor = vec4(mix(vec3(0.0), c, edge), 0.92); }" }));
    this.hp.frustumCulled = false; this.hp.renderOrder = 9; sc.add(this.hp);
    // 길
    const NL = (this.lineN = 260), lg = new THREE.BufferGeometry(); lg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(NL * 6), 3)); lg.setDrawRange(0, 0);
    this.line = new THREE.LineSegments(lg, new THREE.LineBasicMaterial(add({ color: 0x4fd8ff, opacity: 0.6 }))); this.line.frustumCulled = false; this.line.renderOrder = 3; sc.add(this.line);
  }
  _fx() {
    const add = (o) => Object.assign(o, { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    const NS = (this.shotN = 220);
    this.shotM = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(add({ color: 0xffffff })), NS); this.shotM.frustumCulled = false; this.shotM.renderOrder = 5; this.scene.add(this.shotM);
    this.shots = Array.from({ length: NS }, () => ({ on: false, t: 0, T: 1, m: 0, a: new V3(), b: new V3(), c: new V3(), col: 0, len: 0.3, w: 0.05, boom: 0 })); this.shotI = 0;
    const NB = (this.boomN = 48);
    this.boom = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 12, 8), new THREE.MeshBasicMaterial(add({ color: 0xffffff })), NB); this.boom.frustumCulled = false; this.boom.renderOrder = 6; this.scene.add(this.boom);
    this.booms = Array.from({ length: NB }, () => ({ on: false, t: 0, T: 1, p: new V3(), r: 1, c: 0 })); this.boomI = 0;
    for (let i = 0; i < NS; i++) { this.shotM.setMatrixAt(i, ZERO); this.shotM.setColorAt(i, _c.set(0)); }
    for (let i = 0; i < NB; i++) { this.boom.setMatrixAt(i, ZERO); this.boom.setColorAt(i, _c.set(0)); }
    // 드론 편대: 세모 셋이 쐐기꼴로
    const dart = (x, z) => { const g = new THREE.ConeGeometry(0.1, 0.42, 4); g.rotateX(-PI / 2); g.translate(x, 0, z); return g; };
    const NWG = (this.wingN = NSHIP);
    this.wingM = new THREE.InstancedMesh(mergeGeo([dart(0, -0.16), dart(-0.28, 0.2), dart(0.28, 0.2)]), new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x556270 }), NWG); this.wingM.frustumCulled = false; this.scene.add(this.wingM);
    this.wings = Array.from({ length: NWG }, () => ({ on: false, t: 0, T: 1, a: 0, b: new V3(), side: 0, hit: false }));
    for (let i = 0; i < NWG; i++) { this.wingM.setMatrixAt(i, ZERO); this.wingM.setColorAt(i, _c.set(0xffffff)); }
  }

  // 행성 p 의 맵과 배경을 만든다
  setPlanet(p, low) {
    if (this.p === p) return;
    this.p = p; this.M = FW.map(p); this.rs.clear(); this.clearFx(); this.vis.fill(255); this.mineN = -1; this.markKey = "";
    const t = this.M.t, D = this.tDat; for (let i = 0; i < NT; i++) D.setXYZ(i, t[i], 0, 0); D.needsUpdate = true;
    if (this.back) { this.scene.remove(this.back); this.back.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) { for (const u of Object.values(o.material.uniforms || {})) if (u.value && u.value.isTexture) u.value.dispose(); o.material.dispose(); } }); }
    const V = BACK[p], sun = new V3(...V.sun).normalize(), G = (this.back = new THREE.Group()); G.position.set(XM / 2, 0, ZM / 2); this.scene.add(G);
    this.sun.position.copy(sun).multiplyScalar(30); this.rockCol = V.rock;
    const ball = (R, pi, atm, seg, w) => new THREE.Mesh(new THREE.SphereGeometry(R, seg, Math.round(seg * 0.6)), new THREE.ShaderMaterial({ fog: false, uniforms: { map: { value: planetTexture(pi, w) }, sunDir: { value: sun }, atm: { value: new THREE.Vector4(...atm) } }, vertexShader: PVS, fragmentShader: PFS }));
    const tilt = new THREE.Group(); tilt.position.set(...V.pos); tilt.rotation.set(V.rot[0], 0, V.rot[1]); G.add(tilt);
    this.planet = ball(V.R, p, V.atm, 64, low ? 512 : 1024); tilt.add(this.planet); this.planet.rotation.y = V.spin;
    if (p === 5) {
      const ring = new THREE.Mesh(ringGeo(V.R * 1.3, V.R * 2.35, 96), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, uniforms: { map: { value: ringTexture() } },
        vertexShader: "varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
        fragmentShader: "uniform sampler2D map; varying vec2 vU; void main(){ vec4 c = texture2D(map, vU); gl_FragColor = vec4(c.rgb * 0.55, c.a * 0.85);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}" }));
      tilt.add(ring);
    }
    if (p === 2) { const moon = ball(5, 7, [0.5, 0.5, 0.5, 0.05], 24, 128); moon.position.set(-34, -10, -30); G.add(moon); }
    if (p === 3) for (const [x, y, z, r] of [[-30, -8, -26, 2], [22, -6, -34, 1.4]]) { const mo = ball(r, 7, [0.5, 0.45, 0.4, 0.05], 12, 128); mo.position.set(x, y, z); mo.scale.set(1.3, 0.9, 1); G.add(mo); }
  }
  clearFx() {
    this.shots.forEach((s, i) => { s.on = false; this.shotM.setMatrixAt(i, ZERO); }); this.booms.forEach((b, i) => { b.on = false; this.boom.setMatrixAt(i, ZERO); }); this.wings.forEach((w, i) => { w.on = false; this.wingM.setMatrixAt(i, ZERO); });
    this.shotM.instanceMatrix.needsUpdate = this.boom.instanceMatrix.needsUpdate = this.wingM.instanceMatrix.needsUpdate = true; this.fxRings.length = 0;
  }
  reset() { this.rs.clear(); this.clearFx(); }
  startIntro() { this.intro = 1; }

  // ── 안개 · 장식 · 표시 ──
  _sync(B, sel) {
    const vis = B.vis, D = this.tDat, t = this.M.t; let ch = false, mines = 0;
    for (let i = 0; i < NT; i++) { if (B.mine[i]) mines++; if (vis[i] !== this.vis[i]) { this.vis[i] = vis[i]; D.setY(i, vis[i]); ch = true; } }
    if (mines !== this.mineN) { this.mineN = mines; ch = true; for (let i = 0; i < NT; i++) if (FW.TK[t[i]] === "mine") D.setX(i, B.mine[i] ? t[i] : FW.TI.open); }
    // 표시: 카드 범위(가리킨 타일 둘레) · 포격 예고 · 고른 함선의 목적지
    let key = this.hover + "|"; for (const q of B.pend) key += q.x.toFixed(1) + "," + q.z.toFixed(1) + ";"; for (const id of sel) { const u = B.units[id]; if (u && u.alive && u.path.length) key += "d" + u.dest; }
    if (key !== this.markKey) {
      this.markKey = key; const mk = this.mk; mk.fill(0);
      for (const id of sel) { const u = B.units[id]; if (u && u.alive && u.path.length) mk[u.dest] = 2; }
      const area = (x, z, v) => { for (let i = 0; i < NT; i++) if (Math.hypot(FW.tileX(i) - x, FW.tileZ(i) - z) <= FW.AREA) mk[i] = v; };
      if (this.hover >= 0) area(FW.tileX(this.hover), FW.tileZ(this.hover), 1);
      for (const q of B.pend) area(q.x, q.z, 3);
      for (let i = 0; i < NT; i++) D.setZ(i, mk[i]); ch = true;
    }
    if (!ch) return;
    D.needsUpdate = true;
    let nr = 0, nm = 0, nd = 0, ns = 0; const rc = this.rockCol;
    for (let i = 0; i < NT; i++) {
      const v = vis[i]; if (!v) continue;
      const k = FW.TK[t[i]], x = FW.tileX(i), z = FW.tileZ(i), dim = v === 2 ? 1 : 0.38;
      if (k === "rock" || k === "debris") {
        const big = k === "rock", n = big ? 3 : 3;
        for (let j = 0; j < n && nr < 700; j++) {
          const a = hsh(i, j * 3 + 1) * PI * 2, rr = (big ? 0.45 : 0.62) * Math.sqrt(hsh(i, j * 3 + 2)), s = big ? 0.3 + hsh(i, j * 3 + 3) * 0.34 : 0.07 + hsh(i, j * 3 + 3) * 0.1;
          _m.compose(_v.set(x + Math.cos(a) * rr, big ? 0.12 + s * 0.3 : 0.1 + hsh(i, j + 40) * 0.3, z + Math.sin(a) * rr), _q.setFromEuler(_e.set(a * 3, a * 5, a * 7)), _s.setScalar(s)); this.rock.setMatrixAt(nr, _m);
          this.rock.setColorAt(nr++, _c.set(rc).multiplyScalar(dim * (0.7 + hsh(i, j + 9) * 0.4)));
        }
      } else if (k === "mine" && B.mine[i]) { for (let j = 0; j < 2 && nm < 80; j++) { const a = hsh(i, j + 21) * PI * 2; _m.compose(_v.set(x + Math.cos(a) * 0.4, 0.22, z + Math.sin(a) * 0.4), _q.identity(), _s.setScalar(dim < 1 ? 0.7 : 1)); this.mineM.setMatrixAt(nm++, _m); } }
      else if (k === "dock" && nd < 4) { _m.compose(_v.set(x, 0.3, z), _q.identity(), _s.setScalar(1.15)); this.dockM.setMatrixAt(nd++, _m); }
      else if (k === "relay" && ns < 40) { _m.compose(_v.set(x, 0.42, z), _q.setFromEuler(_e.set(0.3, hsh(i, 5) * 6, 0.2)), _s.setScalar(1)); this.relayM.setMatrixAt(ns++, _m); }
    }
    for (const [im, n] of [[this.rock, nr], [this.mineM, nm], [this.dockM, nd], [this.relayM, ns]]) { im.count = n; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; }
  }

  // ── 전투 이벤트 → 포화 · 폭발 ──
  _pos(u, out) { const r = this.rs.get(u.id); return out.set(r ? r.x : u.x, r ? r.h : 0.6, r ? r.z : u.z); }
  _shot(m, a, b, col, T, w, len = 0.3, delay = 0, boom = 0) { const s = this.shots[this.shotI]; this.shotI = (this.shotI + 1) % this.shotN; s.on = true; s.t = -delay; s.T = T; s.m = m; s.a.copy(a); s.b.copy(b); s.col = col; s.w = w; s.len = len; s.boom = boom; return s; }
  _boom(p, r, c, T) { const b = this.booms[this.boomI]; this.boomI = (this.boomI + 1) % this.boomN; b.on = true; b.t = 0; b.T = T; b.p.copy(p); b.r = r; b.c = c; }
  _ringFx(x, z, r, col, T, grow = 1) { this.fxRings.push({ x, z, r, col, t: 0, T, grow }); if (this.fxRings.length > 10) this.fxRings.shift(); }
  // 굽어 날아가는 미사일 n 발
  _missiles(a, b, n, col, side) {
    for (let i = 0; i < n; i++) {
      const sgn = i % 2 ? 1 : -1, k = 0.9 + ((i >> 1) % 3) * 0.7;
      _v3.subVectors(b, a); const len = _v3.length() || 1, px = -_v3.z / len, pz = _v3.x / len;
      const s = this._shot(2, a, _v3.set(b.x + (hsh(i, this.shotI) - 0.5) * 0.6, b.y, b.z + (hsh(i + 7, this.shotI) - 0.5) * 0.6), col, 0.8 + len * 0.035, 0.085, 0.11, i * 0.07, 0.3);
      s.c.set((a.x + b.x) / 2 + px * sgn * k * (1 + len * 0.08), a.y + 1.2 + k * 0.5, (a.z + b.z) / 2 + pz * sgn * k * (1 + len * 0.08));
      // 꼬리 연기: 같은 길을 따라가는 가늘고 긴 줄
      const tr = this._shot(2, a, s.b, _c.set(col).multiplyScalar(0.3).getHex(), s.T, 0.04, 0.34, i * 0.07); tr.c.copy(s.c);
    }
  }
  events(B) {
    const U = B.units;
    for (const e of B.ev) {
      if (e.t === "shot") {
        const a = U[e.a], b = U[e.b]; if (!(a.side === 0 || a.seen) && !(b.side === 0 || b.seen)) continue;
        this._pos(a, _v); this._pos(b, _v2); const big = a.k === "bb";
        if (e.k === "beam") { this._shot(1, _v, _v2, a.side ? 0xff7a48 : 0x7fdcff, 0.42, 0.13); this._shot(1, _v, _v2, a.side ? 0xffd0a0 : 0xe8fbff, 0.3, 0.05); this._boom(_v2, 0.42, a.side ? 0xff9050 : 0x9fe8ff, 0.45); }
        else if (e.k === "gun") { this._shot(0, _v, _v2, a.side ? 0xff9a60 : 0x9ff0ff, 0.24, 0.05, 0.4); this._shot(0, _v, _v2, a.side ? 0xff9a60 : 0x9ff0ff, 0.24, 0.05, 0.4, 0.09); }
        else if (e.k === "msl") this._missiles(_v, _v2, e.n, a.side ? 0xffa060 : 0xffe9b0, a.side);
        else if (e.k === "wing") { const w = this.wings[e.a % this.wingN]; if (!w.on) { w.on = true; w.t = 0; w.T = 2.6; w.a = e.a; w.b.copy(_v2); w.side = a.side; w.hit = false; } else if (big === false) this._shot(0, _v, _v2, a.side ? 0xff9a60 : 0x9ff0ff, 0.3, 0.04, 0.3); }
      } else if (e.t === "die") { const u = U[e.id]; this._pos(u, _v); const big = u.k === "bb"; this._boom(_v, big ? 2.6 : 1.1, 0xffa050, big ? 1.4 : 0.8); this._boom(_v, big ? 1.4 : 0.6, 0xfff0c0, big ? 0.9 : 0.5); if (big) for (let i = 0; i < 4; i++) this._boom(_v2.set(_v.x + (hsh(i, 3) - 0.5) * 2.4, _v.y, _v.z + (hsh(i, 5) - 0.5) * 2.4), 0.8, 0xff8040, 0.7 + i * 0.25); }
      else if (e.t === "missile") { const b = U[e.b]; this._pos(b, _v2); const own = B.bb[e.side]; if (own.alive && (e.side === 0 || own.seen)) this._pos(own, _v); else _v.set(_v2.x + (e.side ? 4 : -4), 6, _v2.z + 3); this._missiles(_v, _v2, 3, e.side ? 0xff9a60 : 0xffe08a, e.side); }
      else if (e.t === "strike") { for (let i = 0; i < 7; i++) { const a = i * 0.9, rr = i ? FW.AREA * 0.62 : 0; _v2.set(e.x + Math.cos(a) * rr, 0.3, e.z + Math.sin(a) * rr); _v.set(_v2.x + 1.5, 16, _v2.z - 5); this._shot(0, _v, _v2, e.side ? 0xff7040 : 0xffd070, 0.3, 0.16, 0.5, i * 0.07, 1.1); } this._ringFx(e.x, e.z, FW.AREA, e.side ? 0xff7040 : 0xffd070, 0.9, 0); }
      else if (e.t === "mine") { const u = U[e.id]; if (u.side === 0 || u.seen) { this._pos(u, _v); this._boom(_v, 0.7, 0xff7080, 0.5); } }
      else if (e.t === "card") {
        const C = FW.CARDS[e.k], col = e.side ? 0xff6a48 : e.k === "repair" ? 0x6fe08a : 0x7fe6ff;
        if (C.pt) { if (e.side === 0 || B.vis[FW.tileAt(e.x, e.z)] === 2) this._ringFx(e.x, e.z, e.k === "ping" ? 8.5 : FW.AREA, e.side ? 0xff6a48 : 0xffd070, 1.1); }
        else for (const u of U) if (u.alive && u.side === e.side && (u.side === 0 || u.seen) && (e.k !== "wall" || u.k === "bb")) this._ringFx(u.x, u.z, u.k === "bb" ? 2 : 1.2, col, 0.9);
      }
    }
    B.ev.length = 0;
  }

  // ── 시점 ──
  _k() { return (2 * this.d * Math.tan((this.camera.fov * PI) / 360)) / this.H; }
  drag(dx, dy) { const k = this._k(); this.gx = Math.max(0, Math.min(XM, this.gx - dx * k)); this.gz = Math.max(0, Math.min(ZM, this.gz - (dy * k) / Math.sin(EL))); this.cx = this.gx; this.cz = this.gz; }
  pan(dx, dz) { this.gx = Math.max(0, Math.min(XM, this.gx + dx)); this.gz = Math.max(0, Math.min(ZM, this.gz + dz)); }
  zoomBy(k) { this.dTo = Math.max(10, Math.min(this.dMax || 40, this.dTo * k)); }
  focus(x, z, snap) { this.gx = Math.max(0, Math.min(XM, x)); this.gz = Math.max(0, Math.min(ZM, z)); if (snap) { this.cx = this.gx; this.cz = this.gz; } }
  // 지금 화면에 들어오는 맵 범위의 반 너비 · 반 높이(월드)
  viewHalf() { const t = Math.tan((this.camera.fov * PI) / 360); return [this.d * t * (this.rect.w / this.H), (this.d * t * (this.rect.h / this.H)) / Math.sin(EL)]; }
  _cam(dt) {
    const r = this.rect, c = this.camera, t = Math.tan((c.fov * PI) / 360);
    c.aspect = this.W / this.H;
    this.dMax = Math.max((XM / 2 + 2.5) / (t * (r.w / this.H)), ((ZM / 2 + 2.2) * Math.sin(EL) + 1) / (t * (r.h / this.H)));
    if (this.dTo > this.dMax) this.dTo = this.dMax;
    this.d += (this.dTo - this.d) * Math.min(1, dt * 7);
    this.cx += (this.gx - this.cx) * Math.min(1, dt * 6); this.cz += (this.gz - this.cz) * Math.min(1, dt * 6);
    const d = this.d * (1 + ease(this.intro) * 0.9), el = EL + this.intro * 0.25;
    c.position.set(this.cx, Math.sin(el) * d, this.cz + Math.cos(el) * d);
    c.lookAt(this.cx, 0, this.cz);
    c.setViewOffset(this.W, this.H, this.W / 2 - (r.x + r.w / 2), this.H / 2 - (r.y + r.h / 2), this.W, this.H);
    c.updateMatrixWorld(); c.updateProjectionMatrix();
  }
  // 월드 (x, z, 높이) → 화면 { x, y }
  toScreen(x, z, h = 0, out = {}) { _v.set(x, h, z).project(this.camera); out.x = (_v.x * 0.5 + 0.5) * this.W; out.y = (-_v.y * 0.5 + 0.5) * this.H; out.z = _v.z; return out; }
  // 화면 좌표 → 타일 번호 (맵 밖이면 -1)
  pickTile(sx, sy) {
    const c = this.camera; _v.set((sx / this.W) * 2 - 1, -(sy / this.H) * 2 + 1, 0.5).unproject(c); _v.sub(c.position).normalize();
    if (_v.y > -0.001) return -1;
    const k = -c.position.y / _v.y, x = c.position.x + _v.x * k, z = c.position.z + _v.z * k, i = FW.tileAt(x, z);
    return Math.hypot(FW.tileX(i) - x, FW.tileZ(i) - z) < 1.05 ? i : -1;
  }
  // 화면 좌표에 가장 가까운 함선의 id (없으면 -1). side 0 = 내 함선 · 1 = 보이는 적. out.d = 그 거리(px)
  pickShip(sx, sy, units, side, out) { let best = -1, bd = 34; const o = {}; for (const u of units) { if (!u.alive || u.side !== side || (side === 1 && !u.seen)) continue; this.toScreen(u.x, u.z, 0.5, o); const d = Math.hypot(o.x - sx, o.y - sy) - (u.k === "bb" ? 10 : 0); if (d < bd) { bd = d; best = u.id; } } if (out) out.d = bd; return best; }

  // 한 프레임. B = 전투(준비 화면에서는 미리 만들어 둔 전투) · sel = 고른 함선 id 들
  frame(dt, rect, W, H, B, sel) {
    this.rect = rect; this.W = W; this.H = H; this.t += dt;
    if (this.intro > 0) this.intro = Math.max(0, this.intro - dt / 1.2);
    this._cam(dt);
    if (this.planet) this.planet.rotation.y += dt * 0.004;
    this._sync(B, sel);
    const U = B.units, car = [0, 0], t = this.t, k1 = Math.min(1, dt * 12), fk = this.flK; let nh = 0, nr = 0, nl = 0;
    this.big[0].visible = this.big[1].visible = false;
    const R = this.ring, ring = (x, z, r, col, y = 0.04) => { if (nr >= this.ringN) return; _m.compose(_v.set(x, y, z), _q.identity(), _s.setScalar(r)); R.setMatrixAt(nr, _m); R.setColorAt(nr++, col); };
    const lp = this.line.geometry.attributes.position;
    for (const u of U) {
      let r = this.rs.get(u.id);
      if (!r) { r = { x: u.x, z: u.z, a: u.side ? PI / 2 : -PI / 2, k: 0, h: 0.6 }; this.rs.set(u.id, r); }
      const show = u.alive && (u.side === 0 || u.seen), bb = u.k === "bb";
      r.k += ((show ? 1 : 0) - r.k) * Math.min(1, dt * 5);
      r.x += (u.x - r.x) * k1; r.z += (u.z - r.z) * k1;
      if (r.k < 0.02) continue;
      // 뱃머리: 가는 쪽, 서 있으면 겨눈 쪽
      const hx = u.path.length || u.tgt < 0 || u.fx === undefined ? u.hx : u.fx, hz = u.path.length || u.tgt < 0 || u.fx === undefined ? u.hz : u.fz;
      let da = Math.atan2(-hx, -hz) - r.a; da = Math.atan2(Math.sin(da), Math.cos(da)); r.a += da * Math.min(1, dt * (bb ? 1.5 : 3));
      r.h = (bb ? 0.95 : 0.62) + Math.sin(t * 0.6 + u.id) * 0.015;
      _q.setFromEuler(_e.set(0, r.a, 0));
      if (bb) { const g = this.big[u.side]; g.visible = true; g.position.set(r.x, r.h, r.z); g.quaternion.copy(_q); g.scale.setScalar(r.k); }
      else { const n = car[u.side]++; _m.compose(_v.set(r.x, r.h, r.z), _q, _s.setScalar(r.k * fk)); for (const im of this.car[u.side]) im.setMatrixAt(n, _m); }
      ring(r.x, r.z, (bb ? 1.5 : 0.82) * r.k, _c.set(SIDE[u.side]).multiplyScalar(u.stun > 0 ? 0.2 : 0.5));
      if (u.side === 0 && sel.has(u.id)) {
        ring(r.x, r.z, bb ? 1.78 : 1.05, _c.set(0xbfe8ff).multiplyScalar(0.5), 0.05);
        if (u.path.length && nl < this.lineN - u.path.length - 1) { let px = r.x, pz = r.z; for (const j of u.path) { const qx = FW.tileX(j), qz = FW.tileZ(j); lp.setXYZ(nl * 2, px, 0.08, pz); lp.setXYZ(nl * 2 + 1, qx, 0.08, qz); nl++; px = qx; pz = qz; } ring(FW.tileX(u.dest), FW.tileZ(u.dest), 0.5, _c.set(0x4fd8ff), 0.06); }
      }
      if (u.alive) { this.hpP.setXYZ(nh, r.x, r.h + (bb ? 1.0 : 0.55), r.z); this.hpV.setXYZW(nh, Math.max(0, u.hp / u.max), u.side, bb ? 0.07 : 0.04, u.shield > 0 ? 1 : 0); nh++; }
    }
    // 카드 효과 고리(한 번 번지고 사라진다) · 집중 포화 범위 · 포격 예고
    for (let i = this.fxRings.length - 1; i >= 0; i--) { const f = this.fxRings[i]; if ((f.t += dt) >= f.T) { this.fxRings.splice(i, 1); continue; } const k = f.t / f.T; ring(f.x, f.z, f.r * (f.grow ? 0.25 + 0.75 * Math.sqrt(k) : 1), _c.set(f.col).multiplyScalar((1 - k) * (1 - k)), 0.07); }
    for (let s = 0; s < 2; s++) { const fc = B.buf[s].focus; if (fc && fc.until > B.t) ring(fc.x, fc.z, FW.AREA, _c.set(s ? 0xff5a40 : 0xffd070).multiplyScalar(0.55), 0.06); }
    for (const q of B.pend) ring(q.x, q.z, FW.AREA, _c.set(q.side ? 0xff5a40 : 0xffb050).multiplyScalar(0.8), 0.06);
    R.count = nr; R.instanceMatrix.needsUpdate = true; if (R.instanceColor) R.instanceColor.needsUpdate = true;
    lp.needsUpdate = true; this.line.geometry.setDrawRange(0, nl * 2);
    for (let s = 0; s < 2; s++) for (const im of this.car[s]) { im.count = car[s]; im.instanceMatrix.needsUpdate = true; }
    this.hp.geometry.instanceCount = nh; this.hpP.needsUpdate = true; this.hpV.needsUpdate = true; this.hp.material.uniforms.uAsp.value = W / H;
    this._drawFx(dt, B);
  }
  _drawFx(dt, B) {
    const SM = this.shotM, bez = (s, k, out) => { const j = 1 - k; return out.set(j * j * s.a.x + 2 * j * k * s.c.x + k * k * s.b.x, j * j * s.a.y + 2 * j * k * s.c.y + k * k * s.b.y, j * j * s.a.z + 2 * j * k * s.c.z + k * k * s.b.z); };
    this.shots.forEach((s, i) => {
      if (!s.on) return;
      s.t += dt;
      if (s.t >= s.T) { s.on = false; SM.setMatrixAt(i, ZERO); if (s.boom) this._boom(s.b, s.boom, s.col, 0.45); return; }
      if (s.t < 0) { SM.setMatrixAt(i, ZERO); return; }
      const k = s.t / s.T; let f = 1;
      if (s.m === 1) { _v.copy(s.a); _v2.copy(s.b); f = (1 - k) * (1 - k) * Math.min(1, k * 10); }
      else if (s.m === 2) { bez(s, Math.max(0, k - s.len), _v); bez(s, k, _v2); f = Math.min(1, k * 6); }
      else { const k0 = Math.max(0, k * (1 + s.len) - s.len), k2 = Math.min(1, k * (1 + s.len)); _v.lerpVectors(s.a, s.b, k0); _v2.lerpVectors(s.a, s.b, k2); }
      _v3.subVectors(_v2, _v); const len = _v3.length(); if (len < 0.001) { SM.setMatrixAt(i, ZERO); return; }
      _q.setFromUnitVectors(ZAX, _v3.multiplyScalar(1 / len)); _m.compose(_v.add(_v2).multiplyScalar(0.5), _q, _s.set(s.w, s.w, len)); SM.setMatrixAt(i, _m); SM.setColorAt(i, _c.set(s.col).multiplyScalar(f));
    });
    SM.instanceMatrix.needsUpdate = true; if (SM.instanceColor) SM.instanceColor.needsUpdate = true;
    // 드론 편대: 기함에서 나가 목표를 스치고 돌아온다
    const WM = this.wingM;
    this.wings.forEach((w, i) => {
      if (!w.on) return;
      const u = B.units[w.a]; w.t += dt;
      if (w.t >= w.T || !u) { w.on = false; WM.setMatrixAt(i, ZERO); return; }
      this._pos(u, _v); const k = w.t / w.T, out = k < 0.5, kk = ease(out ? k / 0.45 : (1 - k) / 0.5), side = out ? 1 : -1;
      _v3.subVectors(w.b, _v); const len = _v3.length() || 1, px = (-_v3.z / len) * side, pz = (_v3.x / len) * side, arc = Math.sin(Math.min(1, kk) * PI);
      _v2.set(_v.x + _v3.x * Math.min(1, kk) + px * arc * 1.1, _v.y + 0.25 + arc * 0.5, _v.z + _v3.z * Math.min(1, kk) + pz * arc * 1.1);
      if (!w.hit && k >= 0.42) { w.hit = true; this._shot(0, _v2, w.b, w.side ? 0xff9a60 : 0x9ff0ff, 0.16, 0.04, 0.5); this._boom(w.b, 0.3, w.side ? 0xff9050 : 0x9fe8ff, 0.4); }
      const prev = w.p || (w.p = new V3()); if (w.t <= dt * 1.5) prev.copy(_v);
      _v3.subVectors(_v2, prev); if (_v3.lengthSq() > 1e-6) w.ang = Math.atan2(-_v3.x, -_v3.z); prev.copy(_v2);
      _m.compose(_v2, _q.setFromEuler(_e.set(0, w.ang || 0, 0)), _s.setScalar(Math.min(1, k * 8, (1 - k) * 8))); WM.setMatrixAt(i, _m); WM.setColorAt(i, _c.set(w.side ? 0xff8a6a : 0x9fe6ff));
    });
    WM.instanceMatrix.needsUpdate = true; if (WM.instanceColor) WM.instanceColor.needsUpdate = true;
    // 폭발: 천천히 부풀며 사그라지는 빛
    this.booms.forEach((b, i) => {
      if (!b.on) return;
      if ((b.t += dt) >= b.T) { b.on = false; this.boom.setMatrixAt(i, ZERO); return; }
      const k = b.t / b.T, f = (1 - k) * (1 - k) * Math.min(1, k * 8);
      _m.compose(b.p, _q.identity(), _s.setScalar(b.r * (0.35 + 0.65 * Math.sqrt(k)))); this.boom.setMatrixAt(i, _m); this.boom.setColorAt(i, _c.set(b.c).multiplyScalar(f * 0.7));
    });
    this.boom.instanceMatrix.needsUpdate = true; if (this.boom.instanceColor) this.boom.instanceColor.needsUpdate = true;
  }
}
// 정점 위치·법선만 합친다
function mergeGeo(list) {
  let n = 0; const L = list.map((g) => { const q = g.index ? g.toNonIndexed() : g; n += q.attributes.position.count; return q; });
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3); let o = 0;
  for (const g of L) { pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); o += g.attributes.position.count; }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  return g;
}
