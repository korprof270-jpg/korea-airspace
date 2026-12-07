// 함대전 행성 판 — 체스판 같은 8×8 판과 그 위의 말(주 전함 · 기함 · 드론), 뒤에 걸린 행성을 그린다 (fleetwarui.js 가 쓴다)
//  · 판: 칸은 체스판처럼 밝고 어두운 칸이 번갈아 놓이고, 구역마다 빛깔과 무늬가 다르다(그림 파일 없이 캔버스에 그린다). 구역 경계선은 상태 색(아군 하늘 · 적 빨강 · 경합 주황 · 미확인 회색)
//    미확인 구역은 어두운 안개 상자가 덮고 "?" 가 뜬다
//  · 말: 주 전함 = megaShip(양쪽 한 척씩) · 기함 = 순양함 선체를 InstancedMesh 로(편마다 그리기 3회) · 드론 = 종류별 InstancedMesh 넷. 함선은 체스 말처럼 받침 위에 떠 있다
//    내구 막대는 InstancedMesh 하나(화면을 보는 네모). 포화는 선 묶음 하나, 폭발은 번지는 빛 구(球) 묶음 하나 — 화면 전체 섬광·점멸 없음
//  · 시점: 끌어서 돌리기 · 두 손가락/휠 확대. 확대할수록 고른 구역(전투 중엔 싸움이 벌어진 곳) 쪽으로 시점 중심이 옮겨 간다
//  · 따로 캔버스를 만들지 않는다: 게임 렌더러로 이 장면을 그린다 (main.js → ui.fwFrame)
import * as THREE from "../vendor/three.module.min.js";
import * as FW from "./fleetwarcore.js";
import { planetTexture, ringTexture, ringGeo } from "./fleetwarholo.js";
import { fleetMats, allyShip, eiaShip, megaShip } from "./fleetmodels.js";

const V3 = THREE.Vector3, PI = Math.PI, N = FW.N;
export const BOARD_BLOOM = { strength: 0.3, radius: 0.5, threshold: 0.86, ink: false, look: { ao: 0, scatter: 0, shafts: 0 } };
export const STATE_COL = { my: "#4fe0ff", foe: "#ff5a40", mid: "#ffb44a", unk: "#8f95b8", "": "#5d6f8c" };
const SIDE = [0x7fe6ff, 0xff6a48], SHOT = [0x9ff0ff, 0xff8a5a];
const _v = new V3(), _v2 = new V3(), _q = new THREE.Quaternion(), _s = new V3(), _m = new THREE.Matrix4(), _c = new THREE.Color(), _e = new THREE.Euler(), UP = new V3(0, 1, 0);
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0), GOLDC = new THREE.Color(1, 0.86, 0.4);
const wx = (x) => x - N / 2, wz = (y) => N / 2 - y;
const ease = (k) => (k < 0 ? 0 : k > 1 ? 1 : k * k * (3 - 2 * k));
// 구역 지형 빛깔 [밝은 칸, 어두운 칸, 무늬]
const PAL = {
  open: ["#42516d", "#2e3a54", "#7f93b8"], lane: ["#2f7590", "#20566e", "#8fe0ff"], glare: ["#c2a352", "#987a34", "#fff2b0"], heat: ["#b0562f", "#823a22", "#ffb070"],
  shade: ["#2c3150", "#1c2036", "#6a74a8"], acid: ["#93a030", "#6b7720", "#e6f27a"], cloud: ["#737a92", "#535970", "#c8cfe6"], relay: ["#2f8872", "#1f6252", "#8ff0d0"],
  dust: ["#a0663c", "#764828", "#e8b080"], storm: ["#927050", "#694d32", "#e6c8a0"], magnet: ["#6050a8", "#43367c", "#c0b0ff"], debris: ["#958f7c", "#6e6a5a", "#e8e2c8"],
  mine: ["#84323e", "#5c212b", "#ff9aa0"], ice: ["#74b0d0", "#4d86a8", "#e8f8ff"], well: ["#3d2c62", "#271b46", "#a890e8"], dock: ["#2f9250", "#206c38", "#a8ffc0"],
};
const hsh = (a, b) => { let n = Math.imul(a, 374761393) ^ Math.imul(b, 668265263); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
// 칸 하나의 무늬 (g: 2d, x·y: 칸 왼쪽 위, T: 칸 크기)
function pattern(g, t, x, y, T, c, r) {
  const R = (k) => hsh(c * 31 + k, r * 17 + k * 7), cx = x + T / 2, cy = y + T / 2;
  g.lineWidth = Math.max(1.5, T * 0.022); g.lineCap = "round";
  const L = (a, b, d, e) => { g.beginPath(); g.moveTo(x + a * T, y + b * T); g.lineTo(x + d * T, y + e * T); g.stroke(); };
  if (t === "lane") for (const o of [0.3, 0.55]) { g.beginPath(); g.moveTo(x + 0.32 * T, y + (o + 0.16) * T); g.lineTo(cx, y + o * T); g.lineTo(x + 0.68 * T, y + (o + 0.16) * T); g.stroke(); }
  else if (t === "glare") { for (let i = 0; i < 5; i++) { const a = -0.2 + i * 0.42; L(0.5 + Math.cos(a) * 0.14, 0.5 + Math.sin(a) * 0.14 - 0.0, 0.5 + Math.cos(a) * 0.36, 0.5 + Math.sin(a) * 0.36); L(0.5 - Math.cos(a) * 0.14, 0.5 - Math.sin(a) * 0.14, 0.5 - Math.cos(a) * 0.36, 0.5 - Math.sin(a) * 0.36); } g.beginPath(); g.arc(cx, cy, T * 0.09, 0, 7); g.fill(); }
  else if (t === "heat") for (const o of [0.3, 0.5, 0.7]) { g.beginPath(); for (let i = 0; i <= 8; i++) { const px = x + (0.2 + i * 0.075) * T, py = y + (o + Math.sin(i * 1.5 + c) * 0.045) * T; i ? g.lineTo(px, py) : g.moveTo(px, py); } g.stroke(); }
  else if (t === "shade") { g.beginPath(); g.arc(cx, cy, T * 0.2, 0.6, 0.6 + PI * 1.2); g.stroke(); g.beginPath(); g.arc(cx + T * 0.07, cy - T * 0.05, T * 0.2, 1.3, 3.5); g.stroke(); }
  else if (t === "acid") for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(x + (0.22 + R(i) * 0.56) * T, y + (0.22 + R(i + 9) * 0.56) * T, T * (0.035 + R(i + 5) * 0.05), 0, 7); g.stroke(); }
  else if (t === "cloud") for (let i = 0; i < 3; i++) { const px = x + (0.28 + R(i) * 0.44) * T, py = y + (0.3 + R(i + 4) * 0.4) * T, rr = T * (0.14 + R(i + 8) * 0.1), gr = g.createRadialGradient(px, py, 0, px, py, rr); gr.addColorStop(0, g.strokeStyle); gr.addColorStop(1, "rgba(0,0,0,0)"); const f = g.fillStyle; g.fillStyle = gr; g.globalAlpha *= 0.8; g.fillRect(px - rr, py - rr, rr * 2, rr * 2); g.globalAlpha /= 0.8; g.fillStyle = f; }
  else if (t === "relay") { for (const rr of [0.12, 0.22, 0.32]) { g.beginPath(); g.arc(cx, cy + T * 0.12, T * rr, PI * 1.2, PI * 1.8); g.stroke(); } g.beginPath(); g.arc(cx, cy + T * 0.12, T * 0.04, 0, 7); g.fill(); }
  else if (t === "dust") for (let i = 0; i < 5; i++) { const a = 0.15 + R(i) * 0.5, b = 0.2 + i * 0.14; L(a, b, a + 0.24, b - 0.07); }
  else if (t === "storm") for (const o of [0.34, 0.62]) { g.beginPath(); for (let i = 0; i <= 10; i++) { const px = x + (0.14 + i * 0.072) * T, py = y + (o + Math.sin(i * 0.9 + r * 2 + o * 9) * 0.07) * T; i ? g.lineTo(px, py) : g.moveTo(px, py); } g.stroke(); }
  else if (t === "magnet") for (const s of [-1, 1]) for (const rr of [0.16, 0.28]) { g.beginPath(); g.ellipse(cx + s * T * rr * 0.6, cy, T * rr * 0.6, T * rr, 0, 0, 7); g.stroke(); }
  else if (t === "debris") for (let i = 0; i < 5; i++) { const px = x + (0.18 + R(i) * 0.64) * T, py = y + (0.18 + R(i + 6) * 0.64) * T, rr = T * (0.03 + R(i + 3) * 0.045); g.beginPath(); for (let k = 0; k < 5; k++) { const a = k * 1.257 + R(i + k), q = rr * (0.7 + R(i * 5 + k) * 0.6); k ? g.lineTo(px + Math.cos(a) * q, py + Math.sin(a) * q) : g.moveTo(px + Math.cos(a) * q, py + Math.sin(a) * q); } g.closePath(); g.fill(); }
  else if (t === "mine") { g.beginPath(); g.arc(cx, cy, T * 0.085, 0, 7); g.fill(); for (let k = 0; k < 8; k++) { const a = k * PI / 4; L(0.5 + Math.cos(a) * 0.1, 0.5 + Math.sin(a) * 0.1, 0.5 + Math.cos(a) * 0.18, 0.5 + Math.sin(a) * 0.18); } }
  else if (t === "ice") for (let k = 0; k < 3; k++) { const a = k * PI / 3 + 0.26; L(0.5 - Math.cos(a) * 0.24, 0.5 - Math.sin(a) * 0.24, 0.5 + Math.cos(a) * 0.24, 0.5 + Math.sin(a) * 0.24); }
  else if (t === "well") for (const rr of [0.1, 0.2, 0.31]) { g.beginPath(); g.arc(cx, cy, T * rr, 0, 7); g.stroke(); }
  else if (t === "dock") { g.lineWidth = T * 0.07; L(0.5, 0.32, 0.5, 0.68); L(0.32, 0.5, 0.68, 0.5); }
  else { g.beginPath(); g.arc(cx, cy, T * 0.03, 0, 7); g.fill(); }
}
// 구역 경계선 (이웃 칸이 다른 구역이거나 판 가장자리인 변)
function borders(g, p, T, z, col, w, inset = 0) {
  const at = (c, r) => (c < 0 || r < 0 || c >= N || r >= N ? -1 : FW.zoneAt(p, c, r));
  g.strokeStyle = col; g.lineWidth = w; g.lineCap = "square"; g.beginPath();
  for (const [c, r] of FW.zones(p)[z].tiles) {
    const x0 = c * T + inset, x1 = (c + 1) * T - inset, y0 = (N - 1 - r) * T + inset, y1 = (N - r) * T - inset;
    if (at(c, r + 1) !== z) { g.moveTo(x0 - (at(c - 1, r) === z ? inset * 2 : 0), y0); g.lineTo(x1 + (at(c + 1, r) === z ? inset * 2 : 0), y0); }
    if (at(c, r - 1) !== z) { g.moveTo(x0 - (at(c - 1, r) === z ? inset * 2 : 0), y1); g.lineTo(x1 + (at(c + 1, r) === z ? inset * 2 : 0), y1); }
    if (at(c - 1, r) !== z) { g.moveTo(x0, y0 - (at(c, r + 1) === z ? inset * 2 : 0)); g.lineTo(x0, y1 + (at(c, r - 1) === z ? inset * 2 : 0)); }
    if (at(c + 1, r) !== z) { g.moveTo(x1, y0 - (at(c, r + 1) === z ? inset * 2 : 0)); g.lineTo(x1, y1 + (at(c, r - 1) === z ? inset * 2 : 0)); }
  }
  g.stroke();
}
function boardCanvas(p, S) {
  const cv = document.createElement("canvas"); cv.width = cv.height = S;
  const g = cv.getContext("2d"), T = S / N, Z = FW.zones(p);
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
    const z = Z[FW.zoneAt(p, c, r)], P = PAL[z.t], x = c * T, y = (N - 1 - r) * T, lt = (c + r) % 2 === 1;
    g.fillStyle = lt ? P[0] : P[1]; g.fillRect(x, y, T, T);
    // 칸 모서리: 왼쪽 위는 밝게, 오른쪽 아래는 어둡게 (살짝 도드라진 타일)
    g.fillStyle = "rgba(255,255,255,.10)"; g.fillRect(x, y, T, T * 0.03); g.fillRect(x, y, T * 0.03, T);
    g.fillStyle = "rgba(0,0,0,.22)"; g.fillRect(x, y + T * 0.97, T, T * 0.03); g.fillRect(x + T * 0.97, y, T * 0.03, T);
    g.globalAlpha = lt ? 0.3 : 0.38; g.strokeStyle = g.fillStyle = P[2]; pattern(g, z.t, x, y, T, c, r); g.globalAlpha = 1;
  }
  for (const z of Z) borders(g, p, T, z.i, "rgba(4,8,18,.85)", T * 0.06);
  return cv;
}

const PVS = "varying vec3 vN; varying vec3 vW; varying vec2 vU; void main(){ vU = uv; vN = normalize(mat3(modelMatrix) * normal); vec4 wp = modelMatrix * vec4(position, 1.0); vW = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }";
const PFS = `varying vec3 vN; varying vec3 vW; varying vec2 vU; uniform sampler2D map; uniform vec3 sunDir; uniform vec4 atm;
  void main(){
    vec3 n = normalize(vN), c = pow(texture2D(map, vU).rgb, vec3(1.25));
    float l = dot(n, sunDir), k = (0.07 + 0.93 * smoothstep(-0.15, 0.45, l)) * 0.62;
    float f = 1.0 - max(dot(n, normalize(cameraPosition - vW)), 0.0);
    gl_FragColor = vec4(c * k + atm.rgb * atm.a * (pow(f, 2.6) * 0.9 + pow(f, 7.0) * 0.6) * smoothstep(-0.25, 0.3, l), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;
// 배경 행성: R 반지름 · pos 자리 · atm 대기 테두리 빛 · sun 해 방향 · tilt
const BACK = [
  { R: 13, pos: [7, -17, -12], atm: [0.6, 0.55, 0.5, 0.15], sun: [-0.75, 0.5, 0.2], disc: 5 },
  { R: 17, pos: [6, -21, -13], atm: [1.0, 0.8, 0.4, 0.8], sun: [-0.7, 0.55, 0.3], disc: 2.6 },
  { R: 17, pos: [6, -21, -13], atm: [0.35, 0.6, 1.0, 0.85], sun: [-0.65, 0.6, 0.35], disc: 1.8 },
  { R: 14, pos: [7, -18, -12], atm: [1.0, 0.55, 0.4, 0.4], sun: [-0.65, 0.6, 0.35], disc: 1.3 },
  { R: 26, pos: [9, -30, -16], atm: [1.0, 0.85, 0.65, 0.3], sun: [-0.6, 0.65, 0.4], disc: 0.8 },
  { R: 10, pos: [7, -15, -14], atm: [1.0, 0.9, 0.65, 0.3], sun: [-0.6, 0.65, 0.4], disc: 0.6 },
  { R: 17, pos: [6, -21, -13], atm: [0.4, 0.6, 1.0, 0.75], sun: [-0.6, 0.65, 0.4], disc: 0.4 },
];

export class Board {
  constructor() {
    const sc = (this.scene = new THREE.Scene());
    sc.background = new THREE.Color(0x02050c);
    this.camera = new THREE.PerspectiveCamera(38, 2, 0.2, 400);
    this.az = 0; this.el = 0.66; this.zoom = 1; this.zoomTo = 1; this.tx = 0; this.tz = 0; this.fx = N / 2; this.fy = N / 2; this.intro = 0; this.t = 0;
    this.rect = { x: 0, y: 0, w: 1, h: 1 }; this.W = 1; this.H = 1; this.p = -1; this.rs = new Map(); this.back = null;
    this.sun = new THREE.DirectionalLight(0xffffff, 2.6); sc.add(this.sun); sc.add(new THREE.HemisphereLight(0xbfd4ff, 0x30384c, 1.5));
    this.mats = fleetMats();
    this._stars(); this._boardMesh(); this._pieces(); this._fx();
  }
  _stars() {
    const n = 420, pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const a = hsh(i, 1) * PI * 2, b = Math.acos(hsh(i, 2) * 2 - 1), k = 0.35 + hsh(i, 3) * 0.65; pos.set([Math.sin(b) * Math.cos(a) * 180, Math.cos(b) * 180, Math.sin(b) * Math.sin(a) * 180], i * 3); col.set([k, k, k * (0.9 + hsh(i, 4) * 0.2)], i * 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    const m = new THREE.Points(g, new THREE.PointsMaterial({ size: 1.7, sizeAttenuation: false, vertexColors: true, fog: false })); m.frustumCulled = false; this.scene.add(m);
  }
  _boardMesh() {
    const pg = new THREE.PlaneGeometry(N, N); pg.rotateX(-PI / 2);
    this.tile = new THREE.Mesh(pg, new THREE.MeshBasicMaterial({ color: 0xffffff })); this.scene.add(this.tile);
    this.ovCv = document.createElement("canvas"); this.ovCv.width = this.ovCv.height = 512;
    this.ovTex = new THREE.CanvasTexture(this.ovCv); this.ovTex.colorSpace = THREE.SRGBColorSpace;
    this.ov = new THREE.Mesh(pg, new THREE.MeshBasicMaterial({ map: this.ovTex, transparent: true, depthWrite: false })); this.ov.position.y = 0.004; this.ov.renderOrder = 1; this.scene.add(this.ov);
    // 판 테두리: 두툼한 어두운 틀 + 내 쪽(하늘) · 적 쪽(빨강) 빛 띠
    const frame = new THREE.Mesh(new THREE.BoxGeometry(N + 0.7, 0.36, N + 0.7), new THREE.MeshLambertMaterial({ color: 0x1a2236 })); frame.position.y = -0.185; this.scene.add(frame);
    const lip = new THREE.Mesh(new THREE.BoxGeometry(N + 0.16, 0.05, N + 0.16), new THREE.MeshLambertMaterial({ color: 0x3a4764 })); lip.position.y = -0.03; this.scene.add(lip);
    const bar = (z, c) => { const m = new THREE.Mesh(new THREE.BoxGeometry(N + 0.7, 0.06, 0.07), new THREE.MeshBasicMaterial({ color: c })); m.position.set(0, -0.06, z); this.scene.add(m); };
    bar(N / 2 + 0.36, 0x4fe0ff); bar(-N / 2 - 0.36, 0xff5a40);
    // 미확인 구역의 안개 상자
    this.fog = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.34, 1), new THREE.MeshBasicMaterial({ color: 0x1a2038, transparent: true, opacity: 0.6, depthWrite: false }), N * N);
    this.fog.count = 0; this.fog.renderOrder = 2; this.fog.frustumCulled = false; this.scene.add(this.fog);
  }
  _pieces() {
    const M = this.mats, sc = this.scene;
    // 주 전함 (편마다 한 척)
    this.big = ["ally", "eia"].map((style) => { const g = megaShip(style, M, 3), w = new THREE.Group(); g.scale.setScalar(1.95 / 440); g.position.y = 0.1; w.add(g); w.visible = false; sc.add(w); return w; });
    // 기함: 순양함(격납 통로가 뚫린 큰 선체)의 세 재질을 InstancedMesh 로
    this.car = [allyShip, eiaShip].map((f) => {
      const g = f(true, M, 5), ms = g.userData.meshes, list = [];
      for (const k of ["metal", "matte", "glow"]) { if (!ms[k]) continue; const im = new THREE.InstancedMesh(ms[k].geometry, M[k], FW.NFL); im.count = 0; im.frustumCulled = false; sc.add(im); list.push(im); }
      if (ms.fx) { ms.fx.geometry.dispose(); ms.fx.material.dispose(); }
      g.userData.coneGeo && g.userData.coneGeo.dispose(); g.userData.coneMat && g.userData.coneMat.dispose();
      return list;
    });
    // 받침: 원반 + 가는 기둥 (체스 말의 발)
    const base = new THREE.CylinderGeometry(0.33, 0.38, 0.05, 24), stem = new THREE.CylinderGeometry(0.018, 0.018, 0.3, 6); stem.translate(0, 0.17, 0); base.translate(0, 0.03, 0);
    const bg = mergeGeo([base, stem]);
    this.base = new THREE.InstancedMesh(bg, new THREE.MeshLambertMaterial({ color: 0xffffff }), 2 + FW.NFL * 2); this.base.count = 0; this.base.frustumCulled = false; sc.add(this.base);
    // 드론: 요격 = 가는 화살 · 폭격 = 굵은 쐐기 · 방패 = 납작한 육각 · 수리 = 고리
    const dart = new THREE.ConeGeometry(0.05, 0.24, 4); dart.rotateX(-PI / 2);
    const bomb = new THREE.ConeGeometry(0.09, 0.22, 5); bomb.rotateX(-PI / 2); bomb.scale(1.25, 0.6, 1);
    const shld = new THREE.CylinderGeometry(0.1, 0.1, 0.04, 6); shld.rotateX(PI / 2); shld.rotateY(0);
    const rep = new THREE.TorusGeometry(0.075, 0.028, 5, 10); rep.rotateX(PI / 2);
    const dm = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x3a4a5a });
    this.dr = {}; this.drN = {};
    for (const [k, geo] of [["i", dart], ["b", bomb], ["s", shld], ["r", rep]]) { const im = new THREE.InstancedMesh(geo, dm, FW.NFL * FW.HANGAR * 2); im.count = 0; im.frustumCulled = false; sc.add(im); this.dr[k] = im; }
    // 내구 막대
    const n = 2 + FW.NFL * 2, hg = new THREE.InstancedBufferGeometry(); hg.setAttribute("position", new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3)); hg.setIndex([0, 1, 2, 0, 2, 3]);
    this.hpP = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); this.hpV = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); hg.setAttribute("iPos", this.hpP); hg.setAttribute("iVal", this.hpV); hg.instanceCount = 0;
    this.hp = new THREE.Mesh(hg, new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, fog: false, uniforms: { uAsp: { value: 1 } },
      vertexShader: "attribute vec3 iPos; attribute vec4 iVal; uniform float uAsp; varying vec2 vU; varying vec4 vV; void main(){ vU = position.xy + 0.5; vV = iVal; vec4 c = projectionMatrix * viewMatrix * vec4(iPos, 1.0); c.xy += position.xy * vec2(iVal.z / uAsp, 0.015) * 2.0 * c.w; gl_Position = c; }",
      fragmentShader: "varying vec2 vU; varying vec4 vV; void main(){ vec3 col = vV.y < 0.5 ? vec3(0.31, 0.88, 1.0) : vec3(1.0, 0.38, 0.26); float edge = step(0.12, vU.y) * step(vU.y, 0.88) * step(0.012, vU.x) * step(vU.x, 0.988); vec3 c = vU.x < vV.x ? col : vec3(0.08, 0.1, 0.14); if (vV.w > 0.5 && vU.x < vV.x) c = mix(c, vec3(1.0), 0.55); gl_FragColor = vec4(mix(vec3(0.0), c, edge), 0.92); }" }));
    this.hp.frustumCulled = false; this.hp.renderOrder = 9; sc.add(this.hp);
    // 고른 말의 고리
    this.sel = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.022, 6, 40), new THREE.MeshBasicMaterial({ color: 0xffffff })); this.sel.rotation.x = PI / 2; this.sel.visible = false; sc.add(this.sel);
  }
  _fx() {
    const add = (o) => Object.assign(o, { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    const NS = (this.shotN = 140), g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(NS * 6), 3)); g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(NS * 6), 3));
    this.shotL = new THREE.LineSegments(g, new THREE.LineBasicMaterial(add({ vertexColors: true }))); this.shotL.frustumCulled = false; this.scene.add(this.shotL);
    this.shots = Array.from({ length: NS }, () => ({ on: false, t: 0, T: 1, a: new V3(), b: new V3(), c: 0, len: 0.3 })); this.shotI = 0;
    const NB = (this.boomN = 40);
    this.boom = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 12, 8), new THREE.MeshBasicMaterial(add({ color: 0xffffff })), NB); this.boom.frustumCulled = false; this.boom.count = NB; this.scene.add(this.boom);
    this.booms = Array.from({ length: NB }, () => ({ on: false, t: 0, T: 1, p: new V3(), r: 1, c: 0 })); this.boomI = 0;
    for (let i = 0; i < NB; i++) { this.boom.setMatrixAt(i, ZERO); this.boom.setColorAt(i, _c.set(0)); }
  }

  // 행성 p 의 판과 배경을 만든다
  setPlanet(p, low) {
    if (this.p === p) return;
    this.p = p; this.rs.clear(); this.clearFx();
    const m = this.tile.material; if (m.map) m.map.dispose();
    m.map = new THREE.CanvasTexture(boardCanvas(p, low ? 512 : 1024)); m.map.colorSpace = THREE.SRGBColorSpace; m.map.anisotropy = 4; m.needsUpdate = true;
    if (this.back) { this.scene.remove(this.back); this.back.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) { for (const u of Object.values(o.material.uniforms || {})) if (u.value && u.value.isTexture) u.value.dispose(); o.material.dispose(); } }); }
    const V = BACK[p], sun = new V3(...V.sun).normalize(), G = (this.back = new THREE.Group()); this.scene.add(G);
    this.sun.position.copy(sun).multiplyScalar(30);
    const ball = (R, pi, atm, seg, w) => new THREE.Mesh(new THREE.SphereGeometry(R, seg, Math.round(seg * 0.6)), new THREE.ShaderMaterial({ fog: false, uniforms: { map: { value: planetTexture(pi, w) }, sunDir: { value: sun }, atm: { value: new THREE.Vector4(...atm) } }, vertexShader: PVS, fragmentShader: PFS }));
    const tilt = new THREE.Group(); tilt.position.set(...V.pos); tilt.rotation.set([-1, -1, -1, -1, -1.3, 0.42, -1.25][p], 0, [0.1, 0.12, 0.3, 0.3, 0.14, 0.36, 0.3][p]); G.add(tilt);   // 줄무늬·점이 보이게 자전축을 뒤로 눕힌다 (Saturn 은 고리가 판 뒤로 걸리게 세운다)
    this.planet = ball(V.R, p, V.atm, 56, low ? 512 : 1024); tilt.add(this.planet);
    this.planet.rotation.y = [0.6, 1.2, 2.2, 0.8, 0.2, 0.4, -0.2][p];
    if (p === 5) {
      const ring = new THREE.Mesh(ringGeo(V.R * 1.3, V.R * 2.35, 96), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, uniforms: { map: { value: ringTexture() } },
        vertexShader: "varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
        fragmentShader: "uniform sampler2D map; varying vec2 vU; void main(){ vec4 c = texture2D(map, vU); gl_FragColor = vec4(c.rgb * 0.62, c.a * 0.9);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}" }));
      tilt.add(ring);
    }
    if (p === 2) { const moon = ball(2.2, 7, [0.5, 0.5, 0.5, 0.05], 24, 128); moon.position.set(-17, -3, -22); G.add(moon); }
    if (p === 3) for (const [x, y, z, r] of [[-15, -2, -20, 0.9], [-9, 1, -26, 0.6]]) { const mo = ball(r, 7, [0.5, 0.45, 0.4, 0.05], 12, 128); mo.position.set(x, y, z); mo.scale.set(1.3, 0.9, 1); G.add(mo); }
    // 해: 멀리 걸린 빛 덩이 (밝기 일정). 안쪽 행성일수록 크다
    const sm = new THREE.Mesh(new THREE.SphereGeometry(V.disc * 2.2, 20, 12), new THREE.ShaderMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
      vertexShader: "varying vec3 vN; varying vec3 vV; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }",
      fragmentShader: "varying vec3 vN; varying vec3 vV; void main(){ float f = max(dot(normalize(vN), normalize(vV)), 0.0); gl_FragColor = vec4(mix(vec3(1.0, 0.6, 0.25), vec3(1.0, 0.95, 0.8), f * f) * pow(f, 2.2), 1.0); }" }));
    sm.position.set(-38, -6, -52); G.add(sm);
  }
  // 구역 상태를 판 위에 그린다. states[z] = "my" | "foe" | "mid" | "unk" | "" · opt = { selZone, place(내 칸 강조), target(구역 고르는 중), tile: [c, r](고른 말의 칸), mark: [구역…](예고) }
  setZones(states, opt = {}) {
    const key = states.join() + "|" + JSON.stringify(opt); if (key === this._zk) return; this._zk = key;
    const g = this.ovCv.getContext("2d"), S = 512, T = S / N, p = this.p, Z = FW.zones(p);
    g.clearRect(0, 0, S, S);
    let nf = 0;
    for (const z of Z) {
      const st = states[z.i];
      if (st === "unk") {
        g.fillStyle = "rgba(10,13,28,.62)"; for (const [c, r] of z.tiles) { g.fillRect(c * T, (N - 1 - r) * T, T, T); _m.makeTranslation(wx(c + 0.5), 0.18, wz(r + 0.5)); this.fog.setMatrixAt(nf++, _m); }
        g.fillStyle = "rgba(200,206,240,.5)"; g.font = `900 ${T * 0.5}px sans-serif`; g.textAlign = "center"; g.textBaseline = "middle";
        for (const [c, r] of z.tiles) if ((c + r) % 2 === 0) g.fillText("?", (c + 0.5) * T, (N - 1 - r + 0.52) * T);
      }
      if (opt.place && z.kind === "my") { g.fillStyle = "rgba(79,224,255,.13)"; for (const [c, r] of z.tiles) if (r < FW.MY_ROWS) g.fillRect(c * T, (N - 1 - r) * T, T, T); }
      if (opt.mark && opt.mark.includes(z.i)) { g.fillStyle = "rgba(255,196,90,.22)"; for (const [c, r] of z.tiles) g.fillRect(c * T, (N - 1 - r) * T, T, T); }
      borders(g, p, T, z.i, STATE_COL[st] || STATE_COL[""], st ? 4.5 : 2.5, 4.5);
    }
    if (opt.target) for (const z of Z) borders(g, p, T, z.i, "rgba(255,240,170,.95)", 2.5, 9);
    if (opt.selZone >= 0 && Z[opt.selZone]) borders(g, p, T, opt.selZone, "#ffffff", 3.5, 9);
    if (opt.tile) { g.strokeStyle = "#ffffff"; g.lineWidth = 3; g.strokeRect(opt.tile[0] * T + 5, (N - 1 - opt.tile[1]) * T + 5, T - 10, T - 10); }
    this.fog.count = nf; this.fog.instanceMatrix.needsUpdate = true;
    this.ovTex.needsUpdate = true;
  }
  clearFx() { for (const s of this.shots) s.on = false; for (const b of this.booms) b.on = false; }
  reset() { this.rs.clear(); this.clearFx(); }
  startIntro() { this.intro = 1; }

  // 전투 이벤트 → 포화 · 폭발
  _pos(u, out) { const r = this.rs.get(u.id); return out.set(wx(r ? r.x : u.x), r ? r.h : 0.4, wz(r ? r.y : u.y)); }
  _shot(a, b, c, T, len) { const s = this.shots[this.shotI]; this.shotI = (this.shotI + 1) % this.shotN; s.on = true; s.t = 0; s.T = T; s.a.copy(a); s.b.copy(b); s.c = c; s.len = len; }
  _boom(p, r, c, T) { const b = this.booms[this.boomI]; this.boomI = (this.boomI + 1) % this.boomN; b.on = true; b.t = 0; b.T = T; b.p.copy(p); b.r = r; b.c = c; }
  events(B) {
    const U = B.units;
    for (const e of B.ev) {
      if (e.t === "shot") {
        const a = U[e.a], b = U[e.b]; if (!(a.side === 0 || a.seen) && !(b.side === 0 || b.seen)) continue;
        this._pos(a, _v); this._pos(b, _v2);
        if (e.k === "bb") { this._shot(_v, _v2, a.side ? 0xffb060 : 0xc8f4ff, 0.3, 0.55); this._shot(_v.clone().setY(_v.y + 0.03), _v2, a.side ? 0xff7040 : 0x6fd8ff, 0.3, 0.55); this._boom(_v2, 0.2, a.side ? 0xff9050 : 0x9fe8ff, 0.35); }
        else this._shot(_v, _v2, SHOT[a.side], e.k === "fl" ? 0.24 : 0.16, e.k === "fl" ? 0.4 : 0.5);
      } else if (e.t === "die") { const u = U[e.id]; if (u.side === 1 && !u.seen) continue; this._pos(u, _v); this._boom(_v, u.k === "bb" ? 1.3 : u.drone ? 0.16 : 0.6, 0xffa050, u.k === "bb" ? 1.1 : u.drone ? 0.35 : 0.7); if (!u.drone) this._boom(_v, u.k === "bb" ? 0.7 : 0.32, 0xfff0c0, 0.5); }
      else if (e.t === "heal") { this._pos(U[e.a], _v); this._pos(U[e.b], _v2); if (U[e.a].side === 0 || U[e.a].seen) this._shot(_v, _v2, 0x6fe08a, 0.3, 1); }
      else if (e.t === "missile") { const b = U[e.b]; this._pos(b, _v2); _v.set(_v2.x + (e.side ? 1 : -1) * 0.6, 3.2, _v2.z + (e.side ? -2.5 : 2.5)); this._shot(_v, _v2, e.side ? 0xff9a60 : 0xffe08a, 0.42, 0.3); this._boom(_v2, 0.3, 0xffb060, 0.5); }
      else if (e.t === "strike") { for (const [c, r] of B.Z[e.z].tiles) { _v.set(wx(c + 0.5), 0.2, wz(r + 0.5)); this._boom(_v, 0.5, e.side ? 0xff7040 : 0xffd070, 0.7); } }
      else if (e.t === "mine") { const u = U[e.id]; if (u.side === 0 || u.seen) { this._pos(u, _v); this._boom(_v, u.drone ? 0.14 : 0.3, 0xff7080, 0.4); } }
    }
    B.ev.length = 0;
  }

  // 시점
  drag(dx, dy) { this.az -= dx * 0.007; this.el = Math.max(0.3, Math.min(1.35, this.el + dy * 0.005)); }
  zoomBy(k) { this.zoomTo = Math.max(0.42, Math.min(1.12, this.zoomTo * k)); }
  focus(x, y) { this.fx = x; this.fy = y; }
  _cam(dt) {
    const r = this.rect, c = this.camera, t = Math.tan((c.fov * PI) / 360);
    c.aspect = this.W / this.H;
    this.zoom += (this.zoomTo - this.zoom) * Math.min(1, dt * 6);
    const el = this.el + this.intro * 0.3, se = Math.sin(el), halfH = (N * 0.5 + 0.5) * se + 0.9 * Math.cos(el);
    const d0 = Math.max(4.9 / (t * (r.w / this.H)), halfH / (t * (r.h / this.H))) * 1.04;
    const d = d0 * this.zoom * (1 + ease(this.intro) * 1.5), kf = Math.max(0, Math.min(1, (1 - this.zoom) * 2.2));
    const gx = wx(this.fx) * kf, gz = wz(this.fy) * kf + (1 - kf) * 0.55;
    this.tx += (gx - this.tx) * Math.min(1, dt * 3); this.tz += (gz - this.tz) * Math.min(1, dt * 3);
    const ce = Math.cos(el);
    c.position.set(this.tx + Math.sin(this.az) * ce * d, se * d, this.tz + Math.cos(this.az) * ce * d);
    c.lookAt(this.tx, 0.15, this.tz);
    c.setViewOffset(this.W, this.H, this.W / 2 - (r.x + r.w / 2), this.H / 2 - (r.y + r.h / 2), this.W, this.H);
    c.updateMatrixWorld(); c.updateProjectionMatrix();
  }
  // 판 좌표 (x, y, 높이) → 화면 { x, y, z }
  toScreen(x, y, h = 0, out = {}) { _v.set(wx(x), h, wz(y)).project(this.camera); out.x = (_v.x * 0.5 + 0.5) * this.W; out.y = (-_v.y * 0.5 + 0.5) * this.H; out.z = _v.z; return out; }
  // 화면 좌표 → 판 위의 칸 { c, r, x, y } (판 밖이면 null)
  pickTile(sx, sy) {
    const c = this.camera; _v.set((sx / this.W) * 2 - 1, -(sy / this.H) * 2 + 1, 0.5).unproject(c); _v.sub(c.position).normalize();
    if (_v.y > -0.001) return null;
    const k = -c.position.y / _v.y, X = c.position.x + _v.x * k, Z = c.position.z + _v.z * k, x = X + N / 2, y = N / 2 - Z;
    if (x < 0 || y < 0 || x >= N || y >= N) return null;
    return { c: x | 0, r: y | 0, x, y };
  }
  // 화면 좌표에 가장 가까운 함선(드론 제외)의 id (없으면 -1)
  pickShip(sx, sy, units) { let best = -1, bd = 30; const o = {}; for (const u of units) { if (u.drone || !u.alive || (u.side === 1 && !u.seen)) continue; this.toScreen(u.x, u.y, u.k === "bb" ? 0.5 : 0.35, o); const d = Math.hypot(o.x - sx, o.y - sy); if (d < bd) { bd = d; best = u.id; } } return best; }

  // 한 프레임. units = 전투의 B.units 또는 준비 화면의 말 목록(같은 꼴: id · side · k · s · x · y · hp · max · seen · alive · drone …). selId = 고른 말
  frame(dt, rect, W, H, units, selId = -1, now = 0) {
    this.rect = rect; this.W = W; this.H = H; this.t += dt;
    if (this.intro > 0) this.intro = Math.max(0, this.intro - dt / 1.1);
    this._cam(dt);
    if (this.planet) this.planet.rotation.y += dt * 0.006;
    const cnt = { i: 0, b: 0, s: 0, r: 0 }, car = [0, 0]; let nb = 0, nh = 0; this.big[0].visible = this.big[1].visible = false; this.sel.visible = false;
    const k1 = Math.min(1, dt * 12), t = this.t;
    for (const u of units) {
      let r = this.rs.get(u.id);
      if (!r) { r = { x: u.x, y: u.y, a: u.side ? PI : 0, k: u.alive ? 1 : 0, h: 0 }; this.rs.set(u.id, r); }
      const show = u.side === 0 || u.seen;
      r.k += ((u.alive && show ? 1 : 0) - r.k) * Math.min(1, dt * (u.alive ? 6 : 5));
      if (r.k < 0.02) continue;
      r.x += (u.x - r.x) * k1; r.y += (u.y - r.y) * k1;
      // 뱃머리: 겨눈 쪽(없으면 가는 쪽, 그것도 없으면 앞)
      let hx = u.fx, hy = u.fy; if (hx === undefined || u.tgt < 0) { hx = u.vx; hy = u.vy; } if (hx === undefined || u.dock) { hx = 0; hy = u.side ? -1 : 1; }
      const ta = Math.atan2(-hx, hy); let da = ta - r.a; da = Math.atan2(Math.sin(da), Math.cos(da)); r.a += da * Math.min(1, dt * (u.drone ? 9 : u.k === "bb" ? 1.6 : 3.5));
      // 쏠 때 살짝 내지른다
      const fa = now - (u.fire || -9), lunge = fa >= 0 && fa < 0.22 ? Math.sin((fa / 0.22) * PI) * (u.drone ? 0.05 : u.k === "bb" ? 0.1 : 0.09) : 0;
      const X = wx(r.x) - Math.sin(r.a) * lunge, Z = wz(r.y) - Math.cos(r.a) * lunge;
      if (u.drone) {
        const im = this.dr[u.k], n = cnt[u.k]++, sc = r.k * [0, 1, 1.35, 1.75][u.s] * (u.dock ? 0.85 : 1);
        r.h = u.dock ? 0.12 : 0.5 + ((u.id * 7) % 5) * 0.045 + Math.sin(t * 1.1 + u.id) * 0.02;
        _m.compose(_v.set(X, r.h, Z), _q.setFromEuler(_e.set(0, r.a, 0)), _s.setScalar(sc)); im.setMatrixAt(n, _m);
        _c.set(SIDE[u.side]); if (u.s > 1) _c.lerp(GOLDC, u.s === 2 ? 0.35 : 0.6); if (u.stun > 0) _c.multiplyScalar(0.45); im.setColorAt(n, _c);
        continue;
      }
      const bb = u.k === "bb"; r.h = (bb ? 0.52 : 0.4) + Math.sin(t * 0.7 + u.id) * 0.012;
      _q.setFromEuler(_e.set(0, r.a, 0));
      if (bb) { const g = this.big[u.side]; g.visible = true; g.position.set(X, r.h, Z); g.quaternion.copy(_q); g.scale.setScalar(r.k); }
      else { const n = car[u.side]++; _m.compose(_v.set(X, r.h, Z), _q, _s.setScalar(r.k * 0.0145)); for (const im of this.car[u.side]) im.setMatrixAt(n, _m); }
      _s.set(bb ? 1.5 : 1, r.h / 0.4, bb ? 1.5 : 1).multiplyScalar(r.k); _m.compose(_v.set(X, 0, Z), _q.identity(), _s); this.base.setMatrixAt(nb, _m);
      this.base.setColorAt(nb++, _c.set(u.side ? 0xc8442e : 0x2fa8d8));
      if (u.id === selId) { this.sel.visible = true; this.sel.position.set(X, 0.07, Z); this.sel.scale.setScalar(bb ? 1.5 : 1); }
      if (u.alive && u.max > 1) { this.hpP.setXYZ(nh, X, r.h + (bb ? 0.62 : 0.34), Z); this.hpV.setXYZW(nh, Math.max(0, u.hp / u.max), u.side, bb ? 0.13 : 0.075, u.shield > 0 ? 1 : 0); nh++; }
    }
    for (const k in this.dr) { const im = this.dr[k]; im.count = cnt[k]; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; }
    for (let s = 0; s < 2; s++) for (const im of this.car[s]) { im.count = car[s]; im.instanceMatrix.needsUpdate = true; }
    this.base.count = nb; this.base.instanceMatrix.needsUpdate = true; if (this.base.instanceColor) this.base.instanceColor.needsUpdate = true;
    this.hp.geometry.instanceCount = nh; this.hpP.needsUpdate = true; this.hpV.needsUpdate = true; this.hp.material.uniforms.uAsp.value = W / H;
    // 포화
    const sp = this.shotL.geometry.attributes.position, scol = this.shotL.geometry.attributes.color;
    this.shots.forEach((s, i) => {
      if (s.on && (s.t += dt) >= s.T) s.on = false;
      if (!s.on) { sp.setXYZ(i * 2, 0, -99, 0); sp.setXYZ(i * 2 + 1, 0, -99, 0); return; }
      const k = s.t / s.T, k0 = Math.max(0, k * (1 + s.len) - s.len), k2 = Math.min(1, k * (1 + s.len));
      _v.lerpVectors(s.a, s.b, k0); sp.setXYZ(i * 2, _v.x, _v.y, _v.z); _v.lerpVectors(s.a, s.b, k2); sp.setXYZ(i * 2 + 1, _v.x, _v.y, _v.z);
      _c.set(s.c); scol.setXYZ(i * 2, _c.r * 0.35, _c.g * 0.35, _c.b * 0.35); scol.setXYZ(i * 2 + 1, _c.r, _c.g, _c.b);
    });
    sp.needsUpdate = true; scol.needsUpdate = true;
    // 폭발: 천천히 부풀며 사그라지는 빛
    this.booms.forEach((b, i) => {
      if (b.on && (b.t += dt) >= b.T) { b.on = false; this.boom.setMatrixAt(i, ZERO); }
      if (!b.on) return;
      const k = b.t / b.T, f = (1 - k) * (1 - k) * Math.min(1, k * 8);
      _m.compose(b.p, _q.identity(), _s.setScalar(b.r * (0.35 + 0.65 * Math.sqrt(k)))); this.boom.setMatrixAt(i, _m); this.boom.setColorAt(i, _c.set(b.c).multiplyScalar(f * 0.75));
    });
    this.boom.instanceMatrix.needsUpdate = true; if (this.boom.instanceColor) this.boom.instanceColor.needsUpdate = true;
  }
}
// 정점 위치·법선만 합친다 (받침용)
function mergeGeo(list) {
  let n = 0; const L = list.map((g) => { const q = g.index ? g.toNonIndexed() : g; n += q.attributes.position.count; return q; });
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3); let o = 0;
  for (const g of L) { pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); o += g.attributes.position.count; }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  return g;
}
