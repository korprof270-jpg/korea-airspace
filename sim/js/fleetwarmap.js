// 함대전 우주 전장(3D)
//  · SpaceBattle: 구역 전투 하나(fleetwarcore 의 B)를 그린다. 호스트 모드(host)면 드론 세션의 월드 장면 안, 축척 K 로 줄인 그룹에 함선 · 포화 · 폭발 · 증원 전이 · 주포 지원(충전 → 발사)을 그린다
//  · OrbitView: 행성 주위 구역 선택 화면 — 행성과 구역 표지, 구역마다 작은 함대전
//  · 함선: 진영 × 함급마다 InstancedMesh 한 묶음 + 전투기 떼. 화면 전체 번쩍임 · 강한 흔들림 없음
import * as THREE from "../vendor/three.module.min.js";
import * as FW from "./fleetwarcore.js";
import { planetTexture, ringTexture, ringGeo } from "./fleetwarholo.js";
import { toonMat, rustMat } from "./toon.js";
import { hdActive, hdSky } from "./gfx.js";
// 함선·전투기 선체 재질: 실사 설정이면 물리 기반 금속 (우주 배경이 비친다), 아니면 툰
function battleHull() {
  if (!hdActive()) return toonMat({ color: 0xffffff, vertexColors: true, spec: 0.7, shine: 70, rim: 0.55, rimEdge: 0.5, metal: true, env: 0.85, soft: 0.7, sheen: 0.35, side: THREE.DoubleSide });
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, metalness: 0.85, roughness: 0.36, envMapIntensity: 1.3, side: THREE.DoubleSide });
  m.userData.keepPbr = true;
  hdSky("space").then((t) => { if (t) { m.envMap = t; m.needsUpdate = true; } });
  return m;
}

const V3 = THREE.Vector3, PI = Math.PI;
const QN = {
  low: { fi: 110, spr: 520, neb: 1024, stars: 900, shots: 140, rock: 130, deb: 60, msl: 80, fxm: 0.5 },
  med: { fi: 260, spr: 1000, neb: 2048, stars: 1900, shots: 260, rock: 280, deb: 110, msl: 120, fxm: 0.8 },
  high: { fi: 420, spr: 1600, neb: 2048, stars: 3400, shots: 420, rock: 480, deb: 180, msl: 160, fxm: 1 },
};
const SIDE = [0x4fd8ff, 0xff5a40];
const _q2 = new THREE.Quaternion(), _v = new V3(), _v2 = new V3(), _v3 = new V3(), _q = new THREE.Quaternion(), _s = new V3(), _m = new THREE.Matrix4(), _c = new THREE.Color(), _e = new THREE.Euler();
const QPI = new THREE.Quaternion().setFromAxisAngle(new V3(0, 1, 0), PI);
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const smooth = (u) => u * u * (3 - 2 * u);
const fwdV = (s, o) => { const c = Math.cos(s.pit); o.set(Math.sin(s.yaw) * c, Math.sin(s.pit), Math.cos(s.yaw) * c); return o; };
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const hsh = (a, b) => { let n = Math.imul(a, 374761393) ^ Math.imul(b, 668265263); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
const add = (o) => Object.assign(o, { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
export function mapBloom(q) { return { strength: q === "high" ? 0.5 : 0.4, radius: 0.62, threshold: 0.8, ink: false, look: { ao: 0, scatter: 0, shafts: 0, vignette: 0.25, contrast: 0.2 } }; }

const NOISE3 = `float h3(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float n3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y), mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
  float fbm3(vec3 p){ float a = 0.0, k = 0.5; for (int i = 0; i < 3; i++) { a += k * n3(p); p = p * 2.03 + 11.7; k *= 0.5; } return a; }`;
// 성운: 방향 → 빛깔 (한 번 구워 둔다)
const NEB_FS = `varying vec2 vU; uniform vec3 c1; uniform vec3 c2; uniform vec3 bn; uniform float seed;
  ${NOISE3.replace("for (int i = 0; i < 3; i++)", "for (int i = 0; i < 6; i++)")}
  void main(){
    float lon = (vU.x - 0.5) * 6.2831853, lat = (vU.y - 0.5) * 3.1415927;
    vec3 d = vec3(cos(lat) * sin(lon), sin(lat), cos(lat) * cos(lon)), q = d * 1.7 + seed;
    float w = fbm3(q + vec3(fbm3(q * 1.6 + 3.1), fbm3(q * 1.6 + 7.7), fbm3(q * 1.6 + 1.3)) * 1.4);
    float band = exp(-pow(dot(d, bn) * 2.6, 2.0));
    float a = smoothstep(0.4, 0.82, w), b = smoothstep(0.46, 0.86, fbm3(d * 2.6 + seed * 1.7 + w));
    float dust = smoothstep(0.5, 0.78, fbm3(d * 4.2 + 5.0 + seed)) * band;
    vec3 col = vec3(0.0035, 0.005, 0.012);
    col += c1 * a * (0.22 + 0.9 * band) + c2 * b * (0.16 + 0.55 * a) + mix(c1, vec3(0.8, 0.85, 1.0), 0.6) * band * (0.05 + 0.14 * fbm3(d * 7.0));
    col += vec3(1.0, 0.9, 0.8) * pow(a * b, 2.0) * 0.5;
    col *= 1.0 - 0.75 * dust;
    gl_FragColor = vec4(col, 1.0);
  }`;
const SKY_FS = `varying vec3 vD; uniform sampler2D map; uniform vec3 sunDir; uniform vec3 sunC;
  void main(){ vec3 d = normalize(vD); vec2 uv = vec2(atan(d.x, d.z) / 6.2831853 + 0.5, asin(clamp(d.y, -1.0, 1.0)) / 3.1415927 + 0.5);
    vec3 col = texture2D(map, uv).rgb;
    float s = max(dot(d, sunDir), 0.0);
    col += sunC * (smoothstep(0.99984, 0.99996, s) * 3.0 + pow(s, 900.0) * 0.9 + pow(s, 60.0) * 0.16 + pow(s, 8.0) * 0.035);
    col += fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) / 255.0 - 0.002;
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;
// 화면을 보는 빛 덩이(가산) · 연기(반투명)
const SPR_VS = `uniform float uS; attribute vec3 iPos; attribute vec4 iCol; attribute float iSz; varying vec2 vU; varying vec4 vC;
  void main(){ vU = position.xy * 2.0; vC = iCol; vec4 mv = viewMatrix * modelMatrix * vec4(iPos, 1.0); mv.xy += position.xy * iSz * uS; gl_Position = projectionMatrix * mv; }`;
const SPR_ADD = `varying vec2 vU; varying vec4 vC; void main(){ float r = length(vU), a = max(0.0, 1.0 - r); a = a * a * 0.8 + pow(a, 7.0) * 0.7; gl_FragColor = vec4(vC.rgb * a * vC.a, 1.0); }`;
const SPR_SMK = `varying vec2 vU; varying vec4 vC; void main(){ float r = length(vU), a = smoothstep(1.0, 0.15, r); gl_FragColor = vec4(vC.rgb * (0.75 + 0.25 * (0.5 - vU.y * 0.5)), a * vC.a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;
const RING_VS = "varying vec2 vU; varying vec3 vW; void main(){ vU = uv; vec4 wp = modelMatrix * vec4(position, 1.0); vW = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }";

// 정점만 합친다 (col 을 주면 조각마다 빛깔을 정점 색으로)
function mergeGeo(list, cols) {
  let n = 0; const L = list.map((g) => { const q = g.index ? g.toNonIndexed() : g; n += q.attributes.position.count; return q; });
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = cols ? new Float32Array(n * 3) : null; let o = 0;
  L.forEach((g, gi) => { pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); if (col) { _c.set(cols[gi]); for (let k = 0; k < g.attributes.position.count; k++) col.set([_c.r, _c.g, _c.b], (o + k) * 3); } o += g.attributes.position.count; });
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.BufferAttribute(nor, 3)); if (col) g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  return g;
}

// ── 우주함선 모양 ── 길이 1(+z 가 선수, 위 +y)로 만들어 두고 함급 길이만큼 키워 쓴다. 진영마다 실루엣이 다르다:
//   아군 = 흰 은빛 · 매끈하게 뒤로 젖힌 날개 · 청록 불빛 / 적 = 흑철 · 각진 집게 · 가시 · 붉은 불빛
const PAL = [
  { hull: 0xe4eaf2, dark: 0x8793a6, trim: 0x4f6a8c, acc: 0x4fd8ff, gl2: 0xbff4ff },
  { hull: 0x5a4f58, dark: 0x2c262c, trim: 0x8a3030, acc: 0xff4a30, gl2: 0xffb080 },
];
class Parts {
  constructor() { this.h = []; this.hc = []; this.g = []; this.gc = []; }
  _a(geo, col, glow) { (glow ? this.g : this.h).push(geo); (glow ? this.gc : this.hc).push(col); return this; }
  box(w, h, l, x, y, z, col, glow, rot) { const g = new THREE.BoxGeometry(w, h, l); if (rot) g.applyMatrix4(_m.makeRotationFromEuler(_e.set(rot[0], rot[1], rot[2]))); g.translate(x, y, z); return this._a(g, col, glow); }
  // 앞(+z)이 rt · 뒤가 rb 인 원뿔대 — sx · sy 로 납작하게
  tube(rt, rb, l, x, y, z, col, seg = 8, sx = 1, sy = 1, glow) { const g = new THREE.CylinderGeometry(rt, rb, l, seg, 1); g.rotateX(PI / 2); g.scale(sx, sy, 1); g.translate(x, y, z); return this._a(g, col, glow); }
  ball(r, x, y, z, sx, sy, sz, col, glow) { const g = new THREE.SphereGeometry(r, 10, 6); g.scale(sx, sy, sz); g.translate(x, y, z); return this._a(g, col, glow); }
  // 위에서 본 다각형 판 [x, z] (좌우 대칭이면 sym)
  slab(pts, t, y, col, sym = true, glow) {
    for (const s of sym ? [1, -1] : [1]) { const sh = new THREE.Shape(); pts.forEach((p, i) => (i ? sh.lineTo(p[0] * s, p[1]) : sh.moveTo(p[0] * s, p[1]))); const g = new THREE.ExtrudeGeometry(sh, { depth: t, bevelEnabled: false }); g.rotateX(PI / 2); g.translate(0, y + t / 2, 0); this._a(g, col, glow); }
    return this;
  }
  done() { return { hull: mergeGeo(this.h, this.hc), glow: this.g.length ? mergeGeo(this.g, this.gc) : null }; }
}
function engines(S, P, xs, z, r, e) { for (const x of xs) { S.tube(r, r * 1.25, 0.06, x, 0.004, z, P.dark, e ? 5 : 8); S.tube(r * 0.9, r * 0.9, 0.012, x, 0.004, z - 0.034, P.acc, e ? 5 : 8, 1, 1, true); } }
function turret(S, P, x, y, z, s, e) { if (e) { S.box(0.05 * s, 0.022 * s, 0.05 * s, x, y, z, P.dark); S.box(0.01 * s, 0.01 * s, 0.09 * s, x, y + 0.01 * s, z + 0.05 * s, P.trim); } else { S.ball(0.03 * s, x, y, z, 1, 0.5, 1, P.dark); S.tube(0.004 * s, 0.005 * s, 0.085 * s, x - 0.009 * s, y + 0.006 * s, z + 0.05 * s, P.hull, 5); S.tube(0.004 * s, 0.005 * s, 0.085 * s, x + 0.009 * s, y + 0.006 * s, z + 0.05 * s, P.hull, 5); } }
function shipGeo(cl, e) {
  const P = PAL[e], S = new Parts();
  if (cl === "flag") {
    if (!e) {
      S.box(0.15, 0.07, 0.52, 0, 0, -0.09, P.hull).tube(0.012, 0.078, 0.36, 0, 0, 0.32, P.hull, 12, 1, 0.5).box(0.21, 0.085, 0.14, 0, 0.004, -0.37, P.dark)
        .box(0.06, 0.05, 0.16, 0, 0.06, -0.15, P.hull).box(0.04, 0.04, 0.07, 0, 0.105, -0.16, P.dark).box(0.046, 0.007, 0.012, 0, 0.112, -0.125, P.gl2, true).box(0.004, 0.06, 0.004, 0, 0.15, -0.17, P.trim)
        .slab([[0.07, 0.12], [0.17, -0.06], [0.18, -0.22], [0.07, -0.3]], 0.02, -0.004, P.hull).slab([[0.17, -0.06], [0.18, -0.22], [0.13, -0.2]], 0.028, -0.004, P.trim);
      for (const s of [-1, 1]) S.box(0.006, 0.012, 0.3, s * 0.078, 0.012, -0.02, P.acc, true).box(0.01, 0.014, 0.05, s * 0.18, -0.004, -0.2, P.acc, true);
      for (const z of [0.2, 0.06, -0.3]) turret(S, P, 0, 0.04, z, 1, 0);
      engines(S, P, [-0.09, -0.03, 0.03, 0.09], -0.455, 0.026, 0);
    } else {
      S.box(0.16, 0.06, 0.5, 0, 0, -0.1, P.dark).box(0.12, 0.04, 0.44, 0, 0.042, -0.08, P.hull).tube(0.0, 0.05, 0.32, 0, 0, 0.32, P.dark, 4, 1, 0.7)
        .slab([[0.02, 0.5], [0.085, 0.18], [0.14, 0.14], [0.13, 0.3], [0.06, 0.47]], 0.03, 0, P.hull).box(0.03, 0.01, 0.22, 0, 0.066, 0.0, P.acc, true)
        .box(0.06, 0.05, 0.08, 0, 0.09, -0.2, P.hull).box(0.05, 0.008, 0.012, 0, 0.098, -0.16, P.acc, true)
        .slab([[0.08, 0.0], [0.27, -0.3], [0.2, -0.28], [0.24, -0.45], [0.08, -0.36]], 0.022, 0, P.dark).slab([[0.08, 0.0], [0.2, -0.2], [0.08, -0.2]], 0.03, 0.01, P.trim);
      for (const z of [-0.12, -0.28, -0.4]) S.box(0.012, 0.11 - (z < -0.3 ? 0.04 : 0), 0.05, 0, 0.1, z, P.dark, false, [-0.5, 0, 0]);
      for (const s of [-1, 1]) { S.box(0.012, 0.012, 0.06, s * 0.23, -0.004, -0.4, P.acc, true); turret(S, P, s * 0.07, 0.056, 0.1, 1, 1); turret(S, P, s * 0.07, 0.056, -0.05, 1, 1); }
      engines(S, P, [-0.07, 0, 0.07], -0.455, 0.036, 1);
    }
  } else if (cl === "cap") {
    if (!e) {
      S.tube(0.03, 0.06, 0.62, 0, 0, -0.1, P.hull, 10, 1, 0.65).tube(0.008, 0.06, 0.28, 0, 0, 0.34, P.hull, 10, 1, 0.65).box(0.05, 0.04, 0.1, 0, 0.05, -0.18, P.dark).box(0.034, 0.006, 0.012, 0, 0.073, -0.15, P.gl2, true)
        .slab([[0.05, 0.2], [0.18, -0.2], [0.19, -0.34], [0.05, -0.32]], 0.016, -0.004, P.hull);
      for (const s of [-1, 1]) { S.tube(0.03, 0.038, 0.32, s * 0.17, 0, -0.3, P.dark, 8).tube(0.025, 0.025, 0.012, s * 0.17, 0, -0.466, P.acc, 8, 1, 1, true).box(0.004, 0.008, 0.2, s * 0.05, 0.02, 0.0, P.acc, true); }
      turret(S, P, 0, 0.032, 0.1, 0.9, 0); turret(S, P, 0, 0.032, -0.32, 0.9, 0); engines(S, P, [0], -0.43, 0.028, 0);
    } else {
      S.box(0.1, 0.06, 0.6, 0, 0, -0.08, P.dark).tube(0.0, 0.06, 0.3, 0, 0, 0.37, P.dark, 4, 1, 0.8).box(0.07, 0.04, 0.2, 0, 0.05, -0.12, P.hull).box(0.05, 0.007, 0.012, 0, 0.06, -0.03, P.acc, true)
        .slab([[0.05, 0.3], [0.22, 0.1], [0.24, 0.0], [0.05, -0.05]], 0.016, 0, P.hull).slab([[0.05, -0.1], [0.2, -0.3], [0.16, -0.42], [0.05, -0.34]], 0.016, 0, P.dark);
      for (const s of [-1, 1]) S.box(0.008, 0.08, 0.06, s * 0.2, 0.0, 0.07, P.trim).box(0.01, 0.01, 0.1, s * 0.04, 0.034, 0.1, P.acc, true);
      turret(S, P, 0, 0.074, 0.02, 0.8, 1); engines(S, P, [-0.04, 0.04], -0.37, 0.03, 1);
    }
  } else if (cl === "car") {
    if (!e) {
      S.box(0.3, 0.03, 0.74, 0, 0.01, -0.04, P.hull).slab([[-0.15, 0.33], [0.15, 0.33], [0.09, 0.5], [-0.09, 0.5]], 0.03, 0.01, P.hull, false).box(0.2, 0.06, 0.72, 0, -0.035, -0.06, P.dark).tube(0.05, 0.09, 0.2, 0, -0.04, 0.36, P.dark, 8, 1, 0.5)
        .box(0.05, 0.11, 0.15, 0.12, 0.07, -0.16, P.hull).box(0.044, 0.008, 0.014, 0.12, 0.12, -0.1, P.gl2, true).box(0.004, 0.05, 0.004, 0.12, 0.16, -0.16, P.trim)
        .box(0.008, 0.005, 0.62, -0.06, 0.027, 0, P.acc, true).box(0.008, 0.005, 0.62, 0.0, 0.027, 0, P.acc, true).box(0.16, 0.034, 0.006, 0, -0.02, -0.425, P.gl2, true)
        .slab([[0.15, 0.1], [0.27, -0.18], [0.27, -0.28], [0.15, -0.3]], 0.014, -0.01, P.hull);
      for (const s of [-1, 1]) S.box(0.014, 0.08, 0.12, s * 0.28, 0.0, -0.22, P.dark).box(0.012, 0.012, 0.18, s * 0.15, 0.03, 0.14, P.acc, true);
      engines(S, P, [-0.08, 0, 0.08], -0.42, 0.034, 0);
    } else {
      S.box(0.3, 0.03, 0.7, 0, 0.01, -0.06, P.dark).box(0.2, 0.06, 0.7, 0, -0.035, -0.08, P.hull).box(0.1, 0.04, 0.6, 0, 0.04, -0.08, P.trim)
        .slab([[0.02, 0.5], [0.07, 0.2], [0.16, 0.12], [0.15, 0.32], [0.09, 0.47]], 0.036, 0.008, P.dark).tube(0.0, 0.05, 0.3, 0, -0.03, 0.36, P.hull, 4, 1, 0.7)
        .box(0.006, 0.006, 0.55, -0.07, 0.03, -0.06, P.acc, true).box(0.006, 0.006, 0.55, 0.07, 0.03, -0.06, P.acc, true).box(0.16, 0.03, 0.006, 0, -0.02, -0.43, P.acc, true)
        .box(0.055, 0.12, 0.14, -0.12, 0.08, -0.2, P.hull).box(0.05, 0.008, 0.014, -0.12, 0.13, -0.15, P.acc, true);
      for (const z of [-0.1, -0.22, -0.34]) S.box(0.012, 0.09, 0.045, 0.12, 0.07, z, P.dark, false, [-0.4, 0, 0.3]);
      engines(S, P, [-0.09, -0.03, 0.03, 0.09], -0.42, 0.028, 1);
    }
  } else if (cl === "des") {
    if (!e) {
      S.tube(0.02, 0.045, 0.66, 0, 0, -0.07, P.hull, 8, 1, 0.7).tube(0.004, 0.02, 0.32, 0, 0, 0.35, P.hull, 8, 1, 0.7).ball(0.03, 0, 0.026, 0.1, 1, 0.8, 2.2, P.gl2, true)
        .slab([[0.03, 0.1], [0.2, -0.26], [0.2, -0.4], [0.03, -0.3]], 0.012, -0.004, P.hull).box(0.008, 0.08, 0.15, 0, 0.055, -0.32, P.dark, false, [0.3, 0, 0]).box(0.006, 0.006, 0.3, 0.036, 0.0, 0.0, P.acc, true).box(0.006, 0.006, 0.3, -0.036, 0.0, 0.0, P.acc, true);
      for (const s of [-1, 1]) S.box(0.012, 0.012, 0.06, s * 0.2, -0.004, -0.38, P.acc, true);
      engines(S, P, [-0.025, 0.025], -0.42, 0.022, 0);
    } else {
      S.box(0.08, 0.05, 0.62, 0, 0, -0.1, P.dark).tube(0.0, 0.05, 0.3, 0, 0, 0.36, P.dark, 4, 1, 0.8).box(0.05, 0.03, 0.16, 0, 0.04, -0.12, P.hull).box(0.034, 0.007, 0.012, 0, 0.05, -0.04, P.acc, true)
        .slab([[0.04, -0.05], [0.2, 0.2], [0.23, 0.12], [0.18, -0.3], [0.04, -0.34]], 0.012, 0, P.hull);
      for (const s of [-1, 1]) S.box(0.01, 0.05, 0.12, s * 0.21, 0.0, 0.14, P.trim).box(0.01, 0.01, 0.06, s * 0.2, 0, -0.3, P.acc, true);
      engines(S, P, [-0.03, 0.03], -0.4, 0.026, 1);
    }
  } else {   // esc: 호위정
    if (!e) {
      S.tube(0.015, 0.05, 0.7, 0, 0, -0.1, P.hull, 6, 1, 0.7).tube(0.002, 0.015, 0.3, 0, 0, 0.4, P.hull, 6, 1, 0.7).slab([[0.04, 0.1], [0.3, -0.3], [0.3, -0.42], [0.04, -0.36]], 0.02, -0.004, P.hull).ball(0.03, 0, 0.03, 0.15, 1, 0.8, 2, P.gl2, true).tube(0.03, 0.03, 0.02, 0, 0, -0.46, P.acc, 6, 1, 1, true);
    } else {
      S.box(0.1, 0.06, 0.7, 0, 0, -0.1, P.dark).tube(0.0, 0.05, 0.3, 0, 0, 0.4, P.dark, 4, 1, 1).slab([[0.04, 0.0], [0.3, -0.1], [0.28, -0.25], [0.04, -0.4]], 0.02, 0, P.hull).box(0.04, 0.012, 0.08, 0, 0.034, 0.05, P.acc, true).tube(0.034, 0.034, 0.02, 0, 0, -0.46, P.acc, 4, 1, 1, true);
    }
  }
  return S.done();
}

const LOOKS = [
  { sunC: 0xfff0d8, sky: 0x4a5878, gnd: 0x241c18, haze: 0x8a7a6a, n1: 0x6a3a1c, n2: 0x283a70, atm: [0.75, 0.68, 0.6, 0.2], bump: 2.4, spec: 0, det: 0.55, cl: null, ring: 0 },
  { sunC: 0xffe6b8, sky: 0x7a6840, gnd: 0x3a2008, haze: 0xd89a40, n1: 0x7a4a18, n2: 0x503070, atm: [1.0, 0.8, 0.4, 0.9], bump: 0.15, spec: 0, det: 0.25, cl: { col: 0xf6dc9c, cover: 0.56, sc: 2.1, st: 1.8, a: 0.5 }, ring: 0 },
  { sunC: 0xffffff, sky: 0x5a80c0, gnd: 0x0c1c38, haze: 0x5a94e0, n1: 0x1c4a80, n2: 0x5a2a78, atm: [0.35, 0.6, 1.0, 1.0], bump: 0.5, spec: 0.8, det: 0.3, cl: { col: 0xffffff, cover: 0.4, sc: 2.6, st: 1.0, a: 0.5 }, ring: 0 },
  { sunC: 0xffe0c0, sky: 0x70504a, gnd: 0x2a0e06, haze: 0xc8703c, n1: 0x80381c, n2: 0x2a3c78, atm: [1.0, 0.55, 0.4, 0.5], bump: 1.8, spec: 0, det: 0.6, cl: { col: 0xdfae88, cover: 0.22, sc: 3.0, st: 1.3, a: 0.42 }, ring: 0 },
  { sunC: 0xfff0dc, sky: 0x6a6070, gnd: 0x2a180c, haze: 0xd0a070, n1: 0x70401c, n2: 0x3a2a70, atm: [1.0, 0.85, 0.65, 0.45], bump: 0.05, spec: 0, det: 0.14, cl: { col: 0xf3e6cc, cover: 0.34, sc: 2.5, st: 5.0, a: 0.42 }, ring: 0 },
  { sunC: 0xfff2dc, sky: 0x6a6878, gnd: 0x241c10, haze: 0xc8b480, n1: 0x6a5020, n2: 0x283c78, atm: [1.0, 0.9, 0.65, 0.4], bump: 0.05, spec: 0, det: 0.1, cl: { col: 0xf4ead0, cover: 0.28, sc: 2.4, st: 5.0, a: 0.34 }, ring: 1 },
  { sunC: 0xe8f2ff, sky: 0x4a68c0, gnd: 0x060c30, haze: 0x3a68e0, n1: 0x1c3a90, n2: 0x40287a, atm: [0.4, 0.6, 1.0, 0.95], bump: 0.1, spec: 0, det: 0.2, cl: { col: 0xe8f2ff, cover: 0.3, sc: 2.8, st: 3.6, a: 0.46 }, ring: 0 },
];
for (const L of LOOKS) L.sunV = new V3();
const BG_FS = `varying vec3 vN; varying vec3 vW; varying vec2 vU; uniform sampler2D uMap; uniform vec3 uSun; uniform vec4 uAtm;
  void main(){ vec3 n = normalize(vN), v = normalize(cameraPosition - vW); float l = dot(n, uSun), d = smoothstep(-0.1, 0.6, l); vec3 c = texture2D(uMap, vU).rgb * (0.07 + 1.0 * d);
    float fr = 1.0 - max(dot(n, v), 0.0); c += uAtm.rgb * uAtm.a * pow(fr, 2.6) * (0.3 + 0.7 * d); gl_FragColor = vec4(c, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

// 정거장 · 전함 모양을 더한다 (함대 · 호위정은 위 shipGeo)
function stationGeo(e) {
  const P = PAL[e], S = new Parts();
  if (!e) {
    S.tube(0.09, 0.1, 0.9, 0, 0, 0, P.hull, 12).tube(0.02, 0.09, 0.2, 0, 0, 0.55, P.hull, 12).ball(0.07, 0, 0, 0.66, 1, 1, 1, P.gl2, true).tube(0.12, 0.12, 0.08, 0, 0, -0.46, P.dark, 10);
    S._a(new THREE.TorusGeometry(0.36, 0.045, 6, 32), P.hull, false);
    const tg2 = new THREE.TorusGeometry(0.36, 0.01, 4, 32); tg2.translate(0, 0, 0.05); S._a(tg2, P.acc, true);
    S.box(0.7, 0.03, 0.03, 0, 0, 0, P.dark).box(0.03, 0.7, 0.03, 0, 0, 0, P.dark);
    for (const s of [-1, 1]) { S.box(0.5, 0.012, 0.2, s * 0.32, 0, -0.3, P.trim).box(0.5, 0.004, 0.17, s * 0.32, 0.008, -0.3, 0x2a4a9a); S.box(0.05, 0.05, 0.2, s * 0.4, 0, 0.1, P.dark).box(0.012, 0.012, 0.06, s * 0.4, 0.03, 0.22, P.acc, true); }
    for (let i = 0; i < 8; i++) { const a = (i / 8) * PI * 2; S.box(0.03, 0.03, 0.03, Math.cos(a) * 0.36, Math.sin(a) * 0.36, 0.05, P.acc, true); }
    for (const z of [0.3, 0.0, -0.3]) turret(S, P, 0, 0.1, z, 1.4, 0);
  } else {
    S.box(0.22, 0.22, 0.8, 0, 0, 0, P.dark).box(0.14, 0.3, 0.5, 0, 0, 0.0, P.hull).tube(0.0, 0.14, 0.34, 0, 0, 0.56, P.dark, 4).box(0.3, 0.3, 0.12, 0, 0, -0.42, P.dark);
    S._a(new THREE.TorusGeometry(0.34, 0.06, 4, 8), P.dark, false);
    for (let i = 0; i < 8; i++) { const a = (i / 8) * PI * 2 + 0.2, g = new THREE.ConeGeometry(0.045, 0.3, 5); g.translate(0, 0.15, 0); g.rotateZ(a - PI / 2); g.translate(Math.cos(a) * 0.32, Math.sin(a) * 0.32, 0); S._a(g, P.hull, false); }
    S.box(0.5, 0.01, 0.01, 0, 0, 0.15, P.acc, true).box(0.01, 0.5, 0.01, 0, 0, 0.15, P.acc, true).box(0.08, 0.02, 0.4, 0, 0.12, 0.0, P.acc, true);
    S.slab([[0.1, 0.2], [0.5, -0.1], [0.5, -0.3], [0.1, -0.4]], 0.02, 0, P.trim, true);
    for (const z of [0.35, 0.05, -0.25]) { S.box(0.06, 0.06, 0.12, 0.13, 0.12, z, P.dark); S.box(0.06, 0.06, 0.12, -0.13, 0.12, z, P.dark); }
    engines(S, P, [-0.09, 0, 0.09], -0.5, 0.04, 1);
  }
  return S.done();
}
function hullGeo(k, e) {
  if (k === "sta") return stationGeo(e);
  if (k === "bat") { const g = shipGeo("flag", e); g.hull.scale(1.28, 1.5, 1); if (g.glow) g.glow.scale(1.28, 1.5, 1); return g; }
  if (k === "fi") return shipGeo("esc", e);
  return shipGeo(k === "cru" ? "cap" : k, e);
}
const HK = ["flag", "bat", "cru", "des", "car", "sta", "fi"];
// 행성별 암석 · 파편대: [개수 배율, 빛깔, 크기, 납작함]
const RK = [[1.1, 0x6b6560, 1, 0.8], [0.5, 0x8a6a40, 0.9, 0.8], [0.5, 0x8c93a0, 0.7, 0.8], [1.3, 0x8a5a3c, 1.2, 0.8], [1.0, 0x6a5a4e, 1, 0.8], [1.4, 0xcfd8e4, 0.9, 0.7], [1.0, 0x9ab8e0, 0.9, 0.7]];
const ZAX = new V3(0, 0, 1), BD = 6;   // 함교 도형을 카메라 앞 BD 에 둔다 (near 보다 멀리)

export class SpaceBattle {
  constructor(renderer, q = "med", host = null) {
    this.r = renderer; this.q = QN[q] ? q : "med"; this.Q = QN[this.q]; this.host = host;
    if (host) { this.scene = host.root; this.camera = host.camera; } else { this.scene = new THREE.Scene(); this.scene.background = new THREE.Color(0x02040a); this.camera = new THREE.PerspectiveCamera(64, 2, 3, 130000); this.scene.add(this.camera); }
    const sc = this.scene;
    this.sunV = new V3(-0.55, 0.3, -0.75).normalize(); this.t = 0; this.W = 1; this.H = 1; this.B = null; this.me = null;
    if (!host) { this.sun = new THREE.DirectionalLight(0xffffff, 2.8); sc.add(this.sun); sc.add(this.sun.target); this.hemi = new THREE.HemisphereLight(0xbfd4ff, 0x30384c, 1.1); sc.add(this.hemi); }
    this.mats = {
      hull: rustMat(battleHull(), 1, 0.9, 0.62),
      glow: new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true, fog: false }),
    };
    this.wrecks = new Map(); this.bolts = []; this.pt = [[], []]; this.deb = []; this.later = []; this.shakeT = 0; this.php = 1; this.cam = { x: 0, y: 0, z: 0, v: new V3() };
    this._eng = [];
    this.tmp = [];
    if (!host) { this._sky(); this._decor(); }
    this._ships(); this._fx(); if (!host) this._bridge();
  }
  // ── 배경 ──
  _sky() {
    const Q = this.Q, sc = this.scene;
    this.nebRT = new THREE.WebGLRenderTarget(Q.neb, Q.neb / 2, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping });
    this.nebMat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { c1: { value: new THREE.Color() }, c2: { value: new THREE.Color() }, bn: { value: new V3(0.25, 0.9, 0.36).normalize() }, seed: { value: 1 } }, vertexShader: "varying vec2 vU; void main(){ vU = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }", fragmentShader: NEB_FS });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(60000, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { map: { value: this.nebRT.texture }, sunDir: { value: new V3(0, 1, 0) }, sunC: { value: new THREE.Color() } },
      vertexShader: "varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }", fragmentShader: SKY_FS }));
    this.sky.frustumCulled = false; this.sky.renderOrder = -10; sc.add(this.sky);
    const n = Q.stars, pos = new Float32Array(n * 3), col = new Float32Array(n * 3), sz = new Float32Array(n), bn = this.nebMat.uniforms.bn.value;
    for (let i = 0; i < n; i++) {
      const a = hsh(i, 1) * PI * 2, y = hsh(i, 2) * 2 - 1, r = Math.sqrt(1 - y * y); _v.set(r * Math.cos(a), y, r * Math.sin(a));
      if (i % 5 < 3) _v.addScaledVector(bn, -_v.dot(bn) * (0.55 + 0.4 * hsh(i, 9))).normalize();
      const m = Math.pow(hsh(i, 3), 5), k = 0.35 + 0.65 * m + 0.25 * hsh(i, 6), tc = hsh(i, 4);
      pos.set([_v.x * 55000, _v.y * 55000, _v.z * 55000], i * 3); col.set([k * (tc > 0.7 ? 1 : 0.8 + tc * 0.25), k * (0.86 + 0.1 * tc), k * (tc < 0.35 ? 1 : 0.72 + 0.3 * (1 - tc))], i * 3); sz[i] = 1.3 + m * 4.2 + hsh(i, 5) * 0.9;
    }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.BufferAttribute(col, 3)); g.setAttribute("aS", new THREE.BufferAttribute(sz, 1));
    this.stars = new THREE.Points(g, new THREE.ShaderMaterial(add({ vertexColors: true, uniforms: { uPx: { value: 1 } }, vertexShader: "attribute float aS; uniform float uPx; varying vec3 vC; void main(){ vC = color; gl_PointSize = aS * uPx; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: "varying vec3 vC; void main(){ float r = length(gl_PointCoord - 0.5) * 2.0, a = max(0.0, 1.0 - r); gl_FragColor = vec4(vC * (a * a + pow(a, 6.0)), 1.0); }" })));
    this.stars.frustumCulled = false; this.stars.renderOrder = -9; sc.add(this.stars);
  }
  _look(p, seed) {
    const L = (this.L = LOOKS[p]), NU = this.nebMat.uniforms; NU.c1.value.set(L.n1); NU.c2.value.set(L.n2); NU.seed.value = 3.7 + p * 5.3 + (seed % 7);
    const r = this.r, old = r.getRenderTarget(), qs = new THREE.Scene(), qm = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.nebMat); qm.frustumCulled = false; qs.add(qm);
    r.setRenderTarget(this.nebRT); r.render(qs, this.camera); r.setRenderTarget(old); qm.geometry.dispose();
    this.sky.material.uniforms.sunDir.value.copy(this.sunV); this.sky.material.uniforms.sunC.value.set(L.sunC);
    this.sun.color.set(L.sunC); this.sun.position.copy(this.sunV).multiplyScalar(300); this.sun.target.position.set(0, 0, 0); this.hemi.color.set(L.sky).lerp(_c.set(0xffffff), 0.35); this.hemi.groundColor.set(L.gnd).lerp(_c.set(L.haze), 0.35);
  }
  _planet(p) {
    if (this.bgM) { this.scene.remove(this.bgM); this.bgM.geometry.dispose(); this.bgM.material.uniforms.uMap.value.dispose(); this.bgM.material.dispose(); }
    if (this.ringM) { this.scene.remove(this.ringM); this.ringM.geometry.dispose(); this.ringM.material.map.dispose(); this.ringM.material.dispose(); this.ringM = null; }
    const L = LOOKS[p], R = 7000 * FW.PLANETS[p].r, tex = planetTexture(p, 512), atm = new THREE.Vector4(...L.atm), P = new V3(2600, -R * 0.42 - 900, 17500 + R * 0.5);
    this.bgM = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), new THREE.ShaderMaterial({ uniforms: { uMap: { value: tex }, uSun: { value: this.sunV.clone() }, uAtm: { value: atm } }, vertexShader: "varying vec3 vN; varying vec3 vW; varying vec2 vU; void main(){ vU = uv; vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }", fragmentShader: BG_FS, fog: false, depthWrite: false }));
    this.bgM.scale.setScalar(R); this.bgM.position.copy(P); this.bgM.frustumCulled = false; this.bgM.renderOrder = -8; this.scene.add(this.bgM);
    if (L.ring) {
      this.ringM = new THREE.Mesh(ringGeo(1.25, 2.2, 96), new THREE.MeshBasicMaterial({ map: ringTexture(), transparent: true, side: THREE.DoubleSide, depthWrite: false, fog: false, opacity: 0.9 }));
      this.ringM.scale.setScalar(R); this.ringM.position.copy(P); this.ringM.rotation.set(0.32, 0, -0.22); this.ringM.frustumCulled = false; this.ringM.renderOrder = -7; this.scene.add(this.ringM);
    }
  }
  _decor() {
    const rg = new THREE.IcosahedronGeometry(1, 1), pa = rg.attributes.position;
    for (let i = 0; i < pa.count; i++) { const k = 0.82 + 0.3 * hsh((pa.getX(i) * 91) | 0, ((pa.getY(i) * 57 + pa.getZ(i) * 31) | 0) + 7); pa.setXYZ(i, pa.getX(i) * k, pa.getY(i) * k, pa.getZ(i) * k); }
    rg.computeVertexNormals();
    this.rock = new THREE.InstancedMesh(rg, toonMat({ color: 0xffffff, flat: true, rim: 0.35, rimEdge: 0.5, soft: 0.5 }), 500); this.rock.count = 0; this.rock.frustumCulled = false; this.scene.add(this.rock);
    const s1 = new THREE.BoxGeometry(1, 1, 1.6), s2 = new THREE.BoxGeometry(5, 0.1, 1.2), s4 = new THREE.CylinderGeometry(0.06, 0.06, 1.8, 4); s4.translate(0, 1.4, 0);
    this.relay = new THREE.InstancedMesh(mergeGeo([s1, s2, s4], [0xc8ccd4, 0x2a4a9a, 0x9098a0]), toonMat({ color: 0xffffff, vertexColors: true, emissive: 0x08241c, spec: 0.7, rim: 0.5, soft: 0.5 }), 40); this.relay.count = 0; this.relay.frustumCulled = false; this.scene.add(this.relay);
  }
  _setDecor(p, seed) {
    const Q = this.Q, [km, col, sz, fl] = RK[p], n = Math.min(500, Math.round(Q.rock * km)), M = this.rock; M.count = n;
    for (let i = 0; i < n; i++) {
      const h = (a) => hsh(i * 7 + a, seed & 0xffff), band = i % 3 !== 0;
      let x = (h(1) * 2 - 1) * FW.ARENA.x * 1.5, z = (h(2) * 2 - 1) * FW.ARENA.z * 1.6, y = (h(3) * 2 - 1) * FW.ARENA.y * 1.8;
      if (band) { const u = h(4) * 2 - 1; x = u * 9000; z = 2600 + u * 1500 + (h(5) - 0.5) * 1400; y = -300 + u * 500 + (h(6) - 0.5) * 900; }
      if (Math.abs(z) < 650 && Math.abs(Math.abs(x) - 4300) < 700) z += 1500;
      const r = (30 + Math.pow(h(7), 3) * 190) * sz;
      _q.setFromEuler(_e.set(h(8) * 6, h(9) * 6, h(10) * 6)); _s.set(r, r * fl, r * (0.7 + 0.4 * h(11))); _m.compose(_v.set(x, y, z), _q, _s); M.setMatrixAt(i, _m);
      M.setColorAt(i, _c.set(col).multiplyScalar(0.55 + 0.7 * h(12)));
    }
    M.instanceMatrix.needsUpdate = true; if (M.instanceColor) M.instanceColor.needsUpdate = true;
    const rn = p === 2 ? 24 : p <= 1 || p === 3 ? 9 : 4; this.relay.count = rn;
    for (let i = 0; i < rn; i++) { const h = (a) => hsh(i * 5 + a, seed & 0xfff), s = 14 + h(1) * 12; _q.setFromEuler(_e.set(h(2) * 6, h(3) * 6, h(4) * 6)); _m.compose(_v.set((h(5) * 2 - 1) * 8000, (h(6) - 0.5) * 2200, (h(7) * 2 - 1) * 5000), _q, _s.set(s, s, s)); this.relay.setMatrixAt(i, _m); }
    this.relay.instanceMatrix.needsUpdate = true;
  }
  _sprMesh(n, fs, additive) {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const P = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3), C = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4), S = new THREE.InstancedBufferAttribute(new Float32Array(n), 1);
    P.setUsage(THREE.DynamicDrawUsage); C.setUsage(THREE.DynamicDrawUsage); S.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute("iPos", P); g.setAttribute("iCol", C); g.setAttribute("iSz", S); g.instanceCount = 0;
    const o = { vertexShader: SPR_VS, fragmentShader: fs, transparent: true, depthWrite: false, fog: false, uniforms: { uS: { value: this.host ? this.host.K : 1 } } };
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial(additive ? add(o) : o)); m.frustumCulled = false; m.userData = { P, C, S, n }; this.scene.add(m); return m;
  }
  _ships() {
    const M = this.mats, sc = this.scene, cap = { flag: 3, bat: 40, cru: 90, des: 110, car: 40, sta: 2, fi: this.Q.fi };
    this.hl = [0, 1].map((e) => {
      const o = {};
      for (const k of HK) {
        const g = hullGeo(k, e), n = cap[k], im = new THREE.InstancedMesh(g.hull, M.hull, n); im.count = 0; im.frustumCulled = false; sc.add(im);
        const hm = { im, gm: null, n: 0, cap: n };
        if (g.glow) { const gm = new THREE.InstancedMesh(g.glow, M.glow, n); gm.count = 0; gm.frustumCulled = false; gm.renderOrder = 1; sc.add(gm); hm.gm = gm; }
        o[k] = hm;
      }
      return o;
    });
    const bx = new THREE.BoxGeometry(1, 1, 1), mk = (n, ro) => { const m = new THREE.InstancedMesh(bx, new THREE.MeshBasicMaterial(add({ color: 0xffffff })), n); m.count = 0; m.frustumCulled = false; m.renderOrder = ro; m.setColorAt(0, _c.set(0)); sc.add(m); return m; };
    this.beamO = mk(80, 5); this.beamI = mk(80, 6); this.boltM = mk(this.Q.shots, 5); this.mslM = mk(this.Q.msl, 5);
  }
  _fx() {
    this.sprA = this._sprMesh(this.Q.spr + 260, SPR_ADD, true); this.sprA.renderOrder = 6;
    this.sprS = this._sprMesh(this.Q.spr >> 1, SPR_SMK, false); this.sprS.renderOrder = 5;
    const dg = new THREE.TetrahedronGeometry(1, 0); dg.scale(1, 0.55, 0.8);
    this.debM = new THREE.InstancedMesh(dg, toonMat({ color: 0xffffff, flat: true, rim: 0.3, rimEdge: 0.5, soft: 0.4, emissive: 0x201008 }), this.Q.deb); this.debM.frustumCulled = false; this.debM.count = 0; this.scene.add(this.debM);
    for (let i = 0; i < this.Q.deb; i++) this.debM.setColorAt(i, _c.set(0x6a6a72));
  }
  // 함교: 카메라에 붙는 창틀 · 콘솔 (좌표 −1..1, 아래 scale 로 시야각에 맞춘다)
  _bridge() {
    const G = (this.bridge = new THREE.Group()); G.position.z = -BD; this.camera.add(G);
    const mat = (c) => new THREE.MeshBasicMaterial({ color: c, depthTest: false, depthWrite: false, fog: false, side: THREE.DoubleSide });
    const hole = [[-0.97, -0.5], [-0.9, 0.62], [-0.78, 0.9], [0.78, 0.9], [0.9, 0.62], [0.97, -0.5], [0.45, -0.64], [-0.45, -0.64]];
    const sh = new THREE.Shape(); sh.moveTo(-1.6, -1.2); sh.lineTo(1.6, -1.2); sh.lineTo(1.6, 1.2); sh.lineTo(-1.6, 1.2); sh.closePath();
    const hp = new THREE.Path(); hole.forEach((p, i) => (i ? hp.lineTo(p[0], p[1]) : hp.moveTo(p[0], p[1]))); hp.closePath(); sh.holes.push(hp);
    const fr = new THREE.Mesh(new THREE.ShapeGeometry(sh), mat(0x0a0e16)); fr.renderOrder = 100; G.add(fr);
    const con = new THREE.Shape(); con.moveTo(-1.6, -1.2); con.lineTo(1.6, -1.2); con.lineTo(1.6, -0.6); con.lineTo(0.5, -0.58); con.lineTo(0.42, -0.68); con.lineTo(-0.42, -0.68); con.lineTo(-0.5, -0.58); con.lineTo(-1.6, -0.6); con.closePath();
    const cm = new THREE.Mesh(new THREE.ShapeGeometry(con), mat(0x121a28)); cm.renderOrder = 101; G.add(cm);
    for (const s of [-1, 1]) { const st = new THREE.Shape(); st.moveTo(s * 0.78, 0.9); st.lineTo(s * 1.1, 0.9); st.lineTo(s * 0.97, -0.5); st.lineTo(s * 0.9, -0.5); st.closePath(); const sm = new THREE.Mesh(new THREE.ShapeGeometry(st), mat(0x161e2c)); sm.renderOrder = 101; G.add(sm); }
    const lm = (c, o) => new THREE.LineBasicMaterial({ color: c, transparent: true, opacity: o, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    const lp = []; for (let i = 0; i < hole.length; i++) { const a = hole[i], b = hole[(i + 1) % hole.length]; lp.push(a[0], a[1], 0.001, b[0], b[1], 0.001); }
    const lg = new THREE.BufferGeometry(); lg.setAttribute("position", new THREE.Float32BufferAttribute(lp, 3));
    const ln = new THREE.LineSegments(lg, lm(0x3fb8e0, 0.6)); ln.renderOrder = 103; G.add(ln);
    const sp = []; for (let i = 0; i < 9; i++) { const x = -0.38 + i * 0.095, y = -0.8 - (i % 3) * 0.05; sp.push(x, y, 0.001, x + 0.05, y, 0.001); }
    const sg = new THREE.BufferGeometry(); sg.setAttribute("position", new THREE.Float32BufferAttribute(sp, 3)); const sl = new THREE.LineSegments(sg, lm(0x4fd8ff, 0.35)); sl.renderOrder = 103; G.add(sl);
    G.traverse((o) => { o.frustumCulled = false; });
  }
  // ── 시작 ──
  bind(B) {
    this.B = B; B.wantEv = true; B.ev.length = 0; this.me = B.me; this.t = 0;
    if (!this.host) { this._look(B.p, B.seed); this._planet(B.p); this._setDecor(B.p, B.seed); }
    this.clearFx(); this.shakeT = 0; this.php = 1; this.debM.count = 0;
  }
  clearFx() { this.bolts.length = 0; this.pt[0].length = this.pt[1].length = 0; this.deb.length = 0; this.later.length = 0; this.wrecks.clear(); }
  resize(W, H) {
    this.W = W; this.H = H; const c = this.camera; c.aspect = W / H; c.fov = W / H < 1.6 ? 70 : 64; c.updateProjectionMatrix();
    const th = Math.tan((c.fov * PI) / 360); this.bridge.scale.set(BD * th * c.aspect, BD * th, 1); this.stars.material.uniforms.uPx.value = Math.min(2, window.devicePixelRatio || 1);
  }
  // 월드 → 화면(px). o.z > 1 이면 카메라 뒤
  project(x, y, z, o = { x: 0, y: 0, z: 0, on: false }) {
    _v.set(x, y, z).applyMatrix4(this.camera.matrixWorldInverse).applyMatrix4(this.camera.projectionMatrix); o.z = _v.z; o.on = _v.z > -1 && _v.z < 1 && Math.abs(_v.x) < 1.6 && Math.abs(_v.y) < 1.6;
    o.x = (_v.x * 0.5 + 0.5) * this.W; o.y = (-_v.y * 0.5 + 0.5) * this.H; return o;
  }
  // 카메라 좌표계(x 오른쪽 · y 위 · −z 앞)의 방향
  dirOf(x, y, z, o = { x: 0, y: 0, z: 0 }) { _v.set(x, y, z).applyMatrix4(this.camera.matrixWorldInverse); o.x = _v.x; o.y = _v.y; o.z = _v.z; return o; }
  // ── 효과 ──
  spr(kind, x, y, z, vx, vy, vz, T, s0, s1, col, a = 1, drag = 1.5) {
    const L = this.pt[kind], max = kind ? this.Q.spr >> 1 : this.Q.spr; if (L.length >= max) return; _c.set(col);
    L.push({ x, y, z, vx, vy, vz, t: 0, T, s0, s1, r: _c.r, g: _c.g, b: _c.b, a, drag });
  }
  boom(x, y, z, size, hot = 1) {
    const fx = this.Q.fxm;
    if (hdActive()) {   // 실사 톤: 짧은 백열 중심 → 주황 불덩이 → 오래 남는 검은 연기. 번쩍임 없이 서서히 커지고 사그라든다
      this.spr(0, x, y, z, 0, 0, 0, 0.7, size * 0.18, size * 0.7, 0xfff0d8, 0.5 * hot); this.spr(0, x, y, z, 0, 0, 0, 1.3, size * 0.35, size * 1.3, 0xff9a48, 0.62 * hot);
      this.spr(0, x, y, z, 0, 0, 0, 2.2, size * 0.3, size * 1.1, 0xb8481c, 0.4 * hot);
      const k2 = (this.t * 100) | 0;
      for (let i = 0, n = Math.round(9 * fx); i < n; i++) { const a = hsh(i, k2) * PI * 2, e = (hsh(i + 4, k2) - 0.5) * 2, v = size * (0.3 + hsh(i + 8, 3) * 0.8); this.spr(1, x, y, z, Math.cos(a) * v, e * v * 0.5, Math.sin(a) * v, 3.6, size * 0.35, size * 1.5, 0x26231f, 0.42, 1.1); }
      return;
    } this.spr(0, x, y, z, 0, 0, 0, 0.9, size * 0.4, size * 1.5, 0xffb060, 0.8 * hot); this.spr(0, x, y, z, 0, 0, 0, 1.4, size * 0.2, size * 0.8, 0xff6a20, 0.7 * hot);
    const k = (this.t * 100) | 0;
    for (let i = 0, n = Math.round(6 * fx); i < n; i++) { const a = hsh(i, k) * PI * 2, e = (hsh(i + 4, k) - 0.5) * 2, v = size * (0.4 + hsh(i + 8, 3)); this.spr(1, x, y, z, Math.cos(a) * v, e * v * 0.6, Math.sin(a) * v, 2.2, size * 0.3, size * 1.1, 0x40362e, 0.5, 1.2); }
  }
  debris(x, y, z, n, size, vel) {
    n = Math.round(n * this.Q.fxm); const k = (this.t * 71) | 0;
    for (let i = 0; i < n && this.deb.length < this.Q.deb; i++) {
      const a = hsh(i, k) * PI * 2, e = (hsh(i + 3, k) - 0.5) * 2.4, v = vel * (0.4 + hsh(i + 7, 5) * 0.9);
      this.deb.push({ x, y, z, vx: Math.cos(a) * Math.cos(e) * v, vy: Math.sin(e) * v, vz: Math.sin(a) * Math.cos(e) * v, rx: hsh(i, 9) * 6, ry: hsh(i, 10) * 6, sx: (hsh(i, 11) - 0.5) * 3, sy: (hsh(i, 12) - 0.5) * 3, sc: size * (0.3 + hsh(i, 13) * 0.9), t: 0, T: 6 + hsh(i, 14) * 4, hot: hsh(i, 15) < 0.35 ? 1 : 0 });
    }
  }
  bolt(a, b, col, w, T, len, hit) { if (this.bolts.length >= this.Q.shots) return; this.bolts.push({ a: a.clone(), b: b.clone(), col, w, T, t: 0, len, hit }); }
  _ev() {
    const B = this.B, L = B.ev, S = B.S; if (!L.length) return;
    for (const e of L) {
      if (e.t === "tr") {
        const a = S[e.a]; if (!a || a.dead) continue; const r = a.r, k = (this.t * 9) | 0;
        _v.set(a.x + (hsh(e.a, k) - 0.5) * r * 0.8, a.y + r * 0.08, a.z + (hsh(e.a + 3, k) - 0.5) * r * 0.8); _v2.set(e.x + (Math.random() - 0.5) * 30, e.y + (Math.random() - 0.5) * 30, e.z + (Math.random() - 0.5) * 30);
        this.bolt(_v, _v2, SIDE[e.side], 4.5, clamp(_v.distanceTo(_v2) / 2600, 0.12, 0.7), 110, 1);
      } else if (e.t === "fg") {
        const f = B.FI[e.a]; if (!f || f.dead) continue; _v.set(f.x, f.y, f.z); _v2.set(e.x + (Math.random() - 0.5) * 60, e.y + (Math.random() - 0.5) * 40, e.z + (Math.random() - 0.5) * 60);
        this.bolt(_v, _v2, SIDE[e.side], 2.6, clamp(_v.distanceTo(_v2) / 2400, 0.1, 0.4), 70, 1);
      } else if (e.t === "mhit") this.boom(e.x, e.y, e.z, 60, 0.7);
      else if (e.t === "mboom") this.boom(e.x, e.y, e.z, 34, 0.55);
      else if (e.t === "fkill") { this.spr(0, e.x, e.y, e.z, 0, 0, 0, 0.7, 8, 36, e.side ? 0xff8a50 : 0x9fe8ff, 0.8); if (this.Q.fxm > 0.6) this.debris(e.x, e.y, e.z, 2, 3, 70); }
      else if (e.t === "msl") { const a = S[e.a]; if (a) this.spr(0, a.x, a.y, a.z, 0, 0, 0, 0.6, a.r * 0.15, a.r * 0.5, 0xffe0a0, 0.55); }
      else if (e.t === "kill") {
        const s = S[e.id], r = s.r; this.boom(s.x, s.y, s.z, r * 1.6);
        this.wrecks.set(e.id, { t: 0, rx: (hsh(e.id, 1) - 0.5) * 0.25, ry: (hsh(e.id, 2) - 0.5) * 0.25, rz: (hsh(e.id, 3) - 0.5) * 0.3, sp: s.sp, x: s.x, y: s.y, z: s.z, yaw: s.yaw, pit: s.pit, rol: s.rol, fx: Math.sin(s.yaw) * Math.cos(s.pit), fy: Math.sin(s.pit), fz: Math.cos(s.yaw) * Math.cos(s.pit) });
        const n = e.k === "sta" ? 9 : e.k === "des" ? 3 : 5;
        for (let i = 0; i < n; i++) this.later.push({ t: 0.25 + i * (e.k === "sta" ? 0.35 : 0.22), x: s.x + (hsh(e.id + i, 1) - 0.5) * r * 1.3, y: s.y + (hsh(e.id + i, 2) - 0.5) * r * 0.4, z: s.z + (hsh(e.id + i, 3) - 0.5) * r * 1.3, size: r * (0.5 + 0.5 * hsh(i, e.id)) });
        this.debris(s.x, s.y, s.z, e.k === "des" ? 8 : 16, r * 0.07, r * 1.1);
      } else if (e.t === "warp") { const s = S[e.id]; if (s) this.spr(0, s.x, s.y, s.z, 0, 0, 0, 2.6, s.r * 0.4, s.r * 2.6, e.side ? 0xff8a60 : 0x7fd8ff, 0.7, 0); }
    }
    L.length = 0;
  }
  // ── 한 프레임 ──
  frame(dt, W, H) {
    const B = this.B; if (!B) return; if (!this.host && (W !== this.W || H !== this.H)) this.resize(W, H); dt = Math.min(dt, 0.1); this.t += dt;
    this._ev();
    for (let i = this.later.length - 1; i >= 0; i--) { const l = this.later[i]; if ((l.t -= dt) <= 0) { this.boom(l.x, l.y, l.z, l.size, 0.8); this.later.splice(i, 1); } }
    const S = B.S, me = B.me, E = this._eng;
    for (const e of [0, 1]) for (const k of HK) this.hl[e][k].n = 0;
    let ne = 0;
    for (const s of S) {
      const C = FW.CL[s.k], L = C.len * (this.host ? this.host.sz || 1 : 1), hm = this.hl[s.side][s.k];
      let wr = null, kt = 1;
      if (s.dead) { wr = this.wrecks.get(s.id); if (!wr) continue; wr.t += dt; if (wr.t > 22) continue; kt = wr.t > 14 ? 1 - (wr.t - 14) / 8 : 1; if (kt <= 0.02) continue; }
      if (hm.n >= hm.cap || (!this.host && s.me && !s.dead)) continue;
      let x = s.x, y = s.y, z = s.z, yaw = s.yaw, pit = s.pit, rol = s.rol;
      if (wr) { wr.x += wr.fx * wr.sp * dt; wr.y += wr.fy * wr.sp * dt; wr.z += wr.fz * wr.sp * dt; wr.sp *= Math.exp(-dt * 0.15); wr.yaw += wr.ry * dt; wr.pit += wr.rx * dt; wr.rol += wr.rz * dt; x = wr.x; y = wr.y; z = wr.z; yaw = wr.yaw; pit = wr.pit; rol = wr.rol; }
      if (s.k === "sta") rol = this.t * 0.05;
      _q.setFromEuler(_e.set(-pit, yaw, rol, "YXZ")); let sx = L * kt, sz = L * kt;
      if (s.warp > 0) {
        if (!s.wt) s.wt = s.fwarp || Math.max(2.6, s.warp); const u = clamp(s.warp / s.wt, 0, 1), a0 = hsh(s.id, 77) * PI * 2, off = (s.wt > 3 ? 2600 : 600) * u * u;
        if (this.tmp.length < 260) this.tmp.push([x + Math.cos(a0) * off, y + (hsh(s.id, 78) - 0.5) * off * 0.3, z + Math.sin(a0) * off, L * (0.25 + 0.9 * (1 - u)) + 24, s.side, 0.35 + 0.65 * (1 - u), s.side ? 0xff9a70 : 0x9fe4ff]);
        if (u > 0.3) continue;
        const w = u / 0.3; sx = L * (1 - w * 0.85) * 0.8; sz = L * (1 + w * 2.2);
      }
      _m.compose(_v.set(x, y, z), _q, _s.set(sx, sx, sz)); const i = hm.n++; hm.im.setMatrixAt(i, _m);
      hm.im.setColorAt(i, _c.setScalar(wr ? 0.28 : s.me ? 1.15 : 0.95));
      if (hm.gm) { hm.gm.setMatrixAt(i, _m); const th = wr ? (wr.t < 3 ? 0.4 * (1 - wr.t / 3) : 0) : s.k === "sta" ? 1 : clamp(0.55 + Math.max(0, s.thr || 0.6) * 0.6, 0.4, 1.2); hm.gm.setColorAt(i, _c.setScalar(th)); }
      if (!wr && s.k !== "sta" && ne < 240 && s.warp <= 0) { const bk = L * 0.46; E[ne++] = [x - Math.sin(yaw) * Math.cos(pit) * bk, y + Math.sin(pit) * bk, z - Math.cos(yaw) * Math.cos(pit) * bk, L * (0.22 + 0.12 * (s.thr || 0.5)), s.side, s.k === "des" ? 0.55 : 0.8]; }
      if (wr && wr.t < 12 && ((this.t * 60 | 0) + s.id) % 9 === 0) { this.spr(1, x + (Math.random() - 0.5) * L * 0.3, y, z + (Math.random() - 0.5) * L * 0.3, 0, 8, 0, 3.2, L * 0.12, L * 0.5, 0x2a2622, 0.5, 0.6); if (wr.t < 6 && Math.random() < 0.5) this.spr(0, x + (Math.random() - 0.5) * L * 0.3, y, z + (Math.random() - 0.5) * L * 0.2, 0, 0, 0, 0.8, L * 0.1, L * 0.3, 0xff7a30, 0.7); }
      else if (!wr && s.hp < s.hpM * 0.4 && s.k !== "sta" && ((this.t * 60 | 0) + s.id) % 14 === 0) this.spr(1, x, y, z, 0, 6, 0, 2.4, L * 0.1, L * 0.35, 0x34302a, 0.4, 0.6);
    }
    let nf = 0;
    for (const f of B.FI) {
      if (f.dead) continue; const hm = this.hl[f.side].fi; if (hm.n >= hm.cap) continue;
      _q.setFromEuler(_e.set(-f.pit, f.yaw, f.rol || 0, "YXZ")); _m.compose(_v.set(f.x, f.y, f.z), _q, _s.set(34, 34, 34)); const i = hm.n++; hm.im.setMatrixAt(i, _m); hm.im.setColorAt(i, _c.setScalar(1)); if (hm.gm) { hm.gm.setMatrixAt(i, _m); hm.gm.setColorAt(i, _c.setScalar(1)); } nf++;
    }
    for (const e of [0, 1]) for (const k of HK) { const h = this.hl[e][k]; h.im.count = h.n; h.im.instanceMatrix.needsUpdate = true; if (h.im.instanceColor) h.im.instanceColor.needsUpdate = true; if (h.gm) { h.gm.count = h.n; h.gm.instanceMatrix.needsUpdate = true; if (h.gm.instanceColor) h.gm.instanceColor.needsUpdate = true; } }
    if (this.host) { this.cam.v.copy(this.host.camLocal); } else { this._camera(dt, me); this.camera.updateMatrixWorld(true); this.camera.matrixWorldInverse.copy(this.camera.matrixWorld).invert(); }
    const cp = this.cam.v;
    // 주포 빛줄기: 서서히 켜지고 꺼진다
    let nb = 0;
    for (const s of S) {
      if (s.dead || !(s.bT > 0) || nb >= 80) continue; const C = FW.CL[s.k], dur = C.bm ? C.bm.dur : 1.5, el = dur - s.bT, env = clamp(Math.min(el / 0.3, s.bT / 0.4), 0, 1) * (0.55 + 0.45 * (s.bdmg || 1));
      const dx = s.bdx || 0, dy = s.bdy || 0, dz = s.bdz || 1, k = s.me ? s.r * 0.95 + 260 : s.r * 0.95, a = new V3(s.x + dx * k, s.y + dy * k, s.z + dz * k), b = new V3(s.bx, s.by, s.bz);
      const w = Math.max(10 + s.r * 0.06, _v3.copy(a).add(b).multiplyScalar(0.5).distanceTo(cp) * 0.0045) * (s.me ? 0.45 : s.k === "flag" || s.k === "sta" ? 1.4 : 1);
      if (hdActive()) { this._seg(this.beamO, nb, a, b, w * 4.2, SIDE[s.side], env * 0.1); this._seg(this.beamI, nb, a, b, w * 0.55, s.side ? 0xfff0e4 : 0xf4fcff, env); }   // 실사: 가는 백열 심 + 옅은 번짐
      else { this._seg(this.beamO, nb, a, b, w * 3.2, SIDE[s.side], env * 0.22); this._seg(this.beamI, nb, a, b, w, s.side ? 0xffe0d0 : 0xe8fcff, env * 0.9); }
      nb++;
      if (((this.t * 30) | 0) % 2 === 0) { this.spr(0, b.x, b.y, b.z, 0, 0, 0, 0.5, w * 3, w * 7, s.side ? 0xff8040 : 0x80e0ff, 0.6 * env); this.spr(0, a.x, a.y, a.z, 0, 0, 0, 0.4, w * 3, w * 6, SIDE[s.side], 0.5 * env); }
    }
    nb = this._cannon(dt, nb, cp);
    this.beamO.count = this.beamI.count = nb; this.beamO.instanceMatrix.needsUpdate = this.beamI.instanceMatrix.needsUpdate = true; if (nb) this.beamO.instanceColor.needsUpdate = this.beamI.instanceColor.needsUpdate = true;
    // 예광탄
    for (let i = this.bolts.length - 1; i >= 0; i--) { const b = this.bolts[i]; b.t += dt; if (b.t >= b.T) { if (b.hit) this.spr(0, b.b.x, b.b.y, b.b.z, 0, 0, 0, 0.45, 8, 38, b.col, 0.7); this.bolts.splice(i, 1); } }
    let nt = 0;
    for (const b of this.bolts) { const u = b.t / b.T, d = Math.max(1, b.a.distanceTo(b.b)), t0 = Math.max(0, u * d - b.len) / d; const A = new V3().lerpVectors(b.a, b.b, t0), Z = new V3().lerpVectors(b.a, b.b, u); this._seg(this.boltM, nt, A, Z, Math.max(b.w, Z.distanceTo(cp) * 0.0018), b.col, 1); nt++; }
    this.boltM.count = nt; this.boltM.instanceMatrix.needsUpdate = true; if (nt) this.boltM.instanceColor.needsUpdate = true;
    // 미사일
    let nm = 0;
    for (const m of B.M) {
      if (m.dead || nm >= this.Q.msl) continue; const a = new V3(m.x - m.vx * 0.07, m.y - m.vy * 0.07, m.z - m.vz * 0.07), b = new V3(m.x, m.y, m.z); this._seg(this.mslM, nm, a, b, 8, m.side ? 0xffa060 : 0xa0ecff, 1); nm++;
      if (((this.t * 60 | 0) + (m.id | 0)) % 3 === 0) this.spr(1, m.x, m.y, m.z, 0, 0, 0, 1.4, 8, 34, m.side ? 0x7a4a30 : 0x5a7a88, 0.35, 1);
    }
    this.mslM.count = nm; this.mslM.instanceMatrix.needsUpdate = true; if (nm) this.mslM.instanceColor.needsUpdate = true;
    this._sprites(dt, ne); this._debris(dt);
  }
  // 주포 지원: 충전(빛 알갱이가 포구로 모이고 고리가 돈다) → 발사(굵은 빛줄기, 서서히 켜지고 꺼진다). 플레이어가 줄기 가까이 있으면 흐리게
  _cannon(dt, nb, cp) {
    const B = this.B, c = B.cn; if (!c || c.st === "idle" || c.st === undefined) return nb;
    const from = B.S[c.from], tg = B.S[c.tgt]; if (!from || from.dead || !tg || tg.dead) return nb;
    fwdV(from, _v3); const R = from.r, mz = new V3(from.x + _v3.x * R * 0.98, from.y + _v3.y * R * 0.98, from.z + _v3.z * R * 0.98);
    if (c.st === "charge") {
      const u = clamp(c.t / c.dur, 0, 1), k = (this.t * 20) | 0;
      for (let i = 0; i < Math.round(3 * this.Q.fxm) + 1; i++) { const a = hsh(i, k) * PI * 2, e = (hsh(i + 5, k) - 0.5) * 2, r0 = R * (1.2 + 1.8 * (1 - u) + hsh(i + 9, k)); this.spr(0, mz.x + Math.cos(a) * r0, mz.y + e * r0 * 0.6, mz.z + Math.sin(a) * r0, -Math.cos(a) * r0 * 1.25, -e * r0 * 0.75, -Math.sin(a) * r0 * 1.25, 0.8, 14 + 10 * u, 5, 0x9fe8ff, 0.45 + 0.4 * u, 0); }
      this._core(mz, R * (0.12 + 0.5 * u * u), 0.25 + 0.6 * u);
      for (let g = 0; g < 3; g++) { const rr = R * (0.28 + g * 0.16), n = 14; for (let i = 0; i < n; i++) { const a = (i / n) * PI * 2 + this.t * (0.9 + g * 0.5) * (g % 2 ? -1 : 1); _v.set(Math.cos(a) * rr, Math.sin(a) * rr, 0); this._tmpAxis(mz, _v3, _v); this.tmp.push([_v.x, _v.y, _v.z, 9 + 7 * u, 0, (0.18 + 0.5 * u) * (0.6 + 0.4 * Math.sin(i + this.t * 2)), 0xb8f0ff]); } }
    } else if (c.st === "fire" && c.dx !== undefined) {
      const env = smooth(Math.min(c.t / 0.9, 1)) * smooth(Math.min((c.dur - c.t) / 0.9, 1));
      const a = mz, b = new V3(mz.x + c.dx * c.len, mz.y + c.dy * c.len, mz.z + c.dz * c.len);
      // 줄기와 카메라 사이 거리 → 가까우면 흐리게 (눈부심 방지)
      _v2.subVectors(cp, a); const L2 = c.len * c.len, tt = clamp(_v2.dot(_v3.set(c.dx, c.dy, c.dz)) / Math.max(1, c.len), 0, c.len), cd = _v2.addScaledVector(_v3, -tt).length(), dim = clamp(cd / 260, 0.18, 1);
      const w = Math.max(22, R * 0.13) * (0.6 + 0.4 * env);
      if (hdActive()) { this._seg(this.beamO, nb, a, b, w * 4.4, 0x8fe0ff, env * 0.09 * dim); this._seg(this.beamI, nb, a, b, w * 0.55, 0xf4fcff, env * 0.9 * dim); }
      else { this._seg(this.beamO, nb, a, b, w * 3.4, 0x8fe0ff, env * 0.18 * dim); this._seg(this.beamI, nb, a, b, w, 0xe8fcff, env * 0.8 * dim); }
      nb++;
      this._core(mz, R * 0.5 * env, 0.5 * env * dim);
      if (((this.t * 12) | 0) % 2 === 0) this.spr(0, b.x, b.y, b.z, 0, 0, 0, 0.7, w * 2, w * 6, 0xa0e8ff, 0.5 * env * dim);
      if (Math.random() < 0.3) this.boom(tg.x + (Math.random() - 0.5) * tg.r, tg.y + (Math.random() - 0.5) * tg.r * 0.3, tg.z + (Math.random() - 0.5) * tg.r, tg.r * 0.4, 0.7 * env);
    }
    return nb;
  }
  _core(p, size, a) { this.tmp.push([p.x, p.y, p.z, size, 0, a, 0xc8f4ff]); }
  _tmpAxis(mz, axis, v) { // 포구 방향(axis = 앞)을 z 로 하는 좌표계에서 v 를 월드로 (mz 에 더한다)
    const B = this.B, c = B.cn, from = B.S[c.from]; fwdV(from, axis); _q.setFromUnitVectors(ZAX, axis); v.applyQuaternion(_q).add(mz);
  }
  _seg(mesh, i, a, b, w, col, k) {
    _v3.subVectors(b, a); const len = Math.max(1, _v3.length()); _v3.divideScalar(len); _q.setFromUnitVectors(ZAX, _v3); _s.set(w, w, len);
    _m.compose(_v2.lerpVectors(a, b, 0.5), _q, _s); mesh.setMatrixAt(i, _m); mesh.setColorAt(i, _c.set(col).multiplyScalar(k));
  }
  _camera(dt, me) {
    const c = this.camera, sc = FW.CL.flag.len;
    _q.setFromEuler(_e.set(-me.pit, me.yaw, (me.rol || 0) * 0.6, "YXZ"));
    _v.set(0, 0.125 * sc, -0.14 * sc).applyQuaternion(_q); const tx = me.x + _v.x, ty = me.y + _v.y, tz = me.z + _v.z;
    this.cam.v.set(tx, ty, tz);
    const hpn = (me.hp + me.sh) / (me.hpM + me.shM); if (hpn < this.php - 0.004) this.shakeT = 0.6; this.php = hpn; this.shakeT = Math.max(0, this.shakeT - dt);
    const sk = this.shakeT * 0.0025 * Math.sin(this.t * 31);
    c.position.set(tx, ty, tz); c.quaternion.copy(_q).multiply(QPI); c.rotateX(sk); c.rotateZ(sk * 0.6);
  }
  _sprites(dt, ne) {
    const A = this.sprA.userData, Sm = this.sprS.userData; let n = 0; const E = this._eng;
    for (const e of this.tmp) { if (n >= A.n) break; const dd = _v.set(e[0], e[1], e[2]).distanceTo(this.cam.v), sz = Math.max(e[3], dd * 0.004); A.P.setXYZ(n, e[0], e[1], e[2]); _c.set(e[6] !== undefined ? e[6] : e[4] ? 0xff6a3c : 0x62c8ff); A.C.setXYZ(n, _c.r, _c.g, _c.b); A.C.setW(n, e[5]); A.S.setX(n, sz); n++; }
    this.tmp.length = 0;
    for (let i = 0; i < ne; i++) { const e = E[i], dd = _v.set(e[0], e[1], e[2]).distanceTo(this.cam.v), sz = Math.max(e[3], dd * 0.0055); A.P.setXYZ(n, e[0], e[1], e[2]); _c.set(e[4] ? 0xff6a3c : 0x62c8ff); A.C.setXYZ(n, _c.r, _c.g, _c.b); A.C.setW(n, e[5]); A.S.setX(n, sz); n++; }
    n = this._pstep(0, dt, A, n); A.P.needsUpdate = A.C.needsUpdate = A.S.needsUpdate = true; this.sprA.geometry.instanceCount = n;
    n = this._pstep(1, dt, Sm, 0); Sm.P.needsUpdate = Sm.C.needsUpdate = Sm.S.needsUpdate = true; this.sprS.geometry.instanceCount = n;
  }
  _pstep(kind, dt, U, n) {
    const L = this.pt[kind], max = U.n;
    for (let i = L.length - 1; i >= 0; i--) {
      const p = L[i]; p.t += dt; if (p.t >= p.T) { L[i] = L[L.length - 1]; L.pop(); continue; }
      const dr = Math.exp(-p.drag * dt); p.vx *= dr; p.vy *= dr; p.vz *= dr; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    }
    for (const p of L) {
      if (n >= max) break; const u = p.t / p.T, env = Math.min(1, u / 0.14) * Math.pow(1 - u, kind ? 1.2 : 1.6);
      U.P.setXYZ(n, p.x, p.y, p.z); U.C.setXYZ(n, p.r, p.g, p.b); U.C.setW(n, p.a * env); U.S.setX(n, p.s0 + (p.s1 - p.s0) * Math.sqrt(u)); n++;
    }
    return n;
  }
  _debris(dt) {
    const M = this.debM; let n = 0;
    for (let i = this.deb.length - 1; i >= 0; i--) { const d = this.deb[i]; d.t += dt; if (d.t >= d.T) { this.deb.splice(i, 1); continue; } d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt; d.rx += d.sx * dt; d.ry += d.sy * dt; }
    for (const d of this.deb) { const k = d.t > d.T - 1.5 ? (d.T - d.t) / 1.5 : 1; _q.setFromEuler(_e.set(d.rx, d.ry, d.rx * 0.5)); _m.compose(_v.set(d.x, d.y, d.z), _q, _s.set(d.sc * k, d.sc * k, d.sc * k)); M.setMatrixAt(n, _m); M.setColorAt(n, _c.set(d.hot && d.t < 2.5 ? 0xff8a40 : 0x6a6a72)); n++; }
    M.count = n; M.instanceMatrix.needsUpdate = true; if (M.instanceColor) M.instanceColor.needsUpdate = true;
  }
  dispose() {
    this.scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) { for (const u of Object.values(o.material.uniforms || {})) if (u.value && u.value.isTexture && (!this.nebRT || u.value !== this.nebRT.texture)) u.value.dispose(); if (o.material.map) o.material.map.dispose(); o.material.dispose(); } });
    for (const m of Object.values(this.mats)) m.dispose(); if (this.nebRT) { this.nebRT.dispose(); this.nebMat.dispose(); }
  }
}

// ══════════════════════════════════════════════════════════════════════════
//  OrbitView — 행성 주위 구역 선택 화면. 구역마다 작은 함대전이 실제로 돌아간다 (병력 수만큼 함선 · 포화 · 폭발)
//  · 구역 표지: 소유 색 고리 · 지형(암석 · 구름 · 정거장 · 잔해) · 구역을 잇는 항로
//  · 입력: pick(px, py) → 구역 번호 · drag(dx) 로 살짝 돌려 본다 · project(i) 로 HTML 이름표 자리를 얻는다
// ══════════════════════════════════════════════════════════════════════════
const OCAP = 24, OZ = 7, BOLTN = 56, BOOMN = 36;
const OCOL = { 1: 0x4fe0ff, "-1": 0xff5a40, 0: 0xb8c0d0 };
const ROCKK = ["rock", "debris", "ice", "shade", "mine"], CLOUDK = { cloud: 0x7aa0c8, dust: 0xa87850, storm: 0x5a6688, acid: 0xb8a23c, heat: 0xc8683a, glare: 0xd8c8a0 };
export class OrbitView {
  constructor(q = "med") {
    this.Q = QN[q] || QN.med; this.scene = new THREE.Scene(); this.scene.background = new THREE.Color(0x01030a);
    this.camera = new THREE.PerspectiveCamera(46, 2, 0.1, 400); this.W = 1; this.H = 1; this.t = 0; this.p = -1; this.yaw = 0; this.yawT = 0; this.sel = -1; this.O = null; this.zd = []; this.zg = [];
    const sc = this.scene, sun = new THREE.DirectionalLight(0xffffff, 2.6); sun.position.set(-6, 5, 8); sc.add(sun); this.sun = sun; sc.add(new THREE.HemisphereLight(0xbfd4ff, 0x20283a, 1.0));
    const n = 700, pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const a = hsh(i, 1) * PI * 2, y = hsh(i, 2) * 2 - 1, r = Math.sqrt(1 - y * y), k = 0.3 + 0.7 * Math.pow(hsh(i, 3), 3); pos.set([Math.cos(a) * r * 150, y * 150, Math.sin(a) * r * 150], i * 3); col.set([k, k * 0.95, k * (0.85 + 0.2 * hsh(i, 4))], i * 3); }
    const sg = new THREE.BufferGeometry(); sg.setAttribute("position", new THREE.BufferAttribute(pos, 3)); sg.setAttribute("color", new THREE.BufferAttribute(col, 3));
    this.stars = new THREE.Points(sg, new THREE.PointsMaterial({ size: 1.6, sizeAttenuation: false, vertexColors: true, fog: false })); sc.add(this.stars);
    this.root = new THREE.Group(); sc.add(this.root);
    this.hull = rustMat(toonMat({ color: 0xffffff, vertexColors: true, spec: 0.6, shine: 60, rim: 0.5, rimEdge: 0.5, metal: true, env: 0.8, soft: 0.7, sheen: 0.3, side: THREE.DoubleSide }), 1, 0.9, 0.7);
    this.glowM = new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true, fog: false });
    this.cls = {};
    for (const [k, sc0] of [["cru", 0.3], ["des", 0.2], ["flag", 0.62]]) for (const e of [0, 1]) {
      const g = hullGeo(k, e), cap = OZ * OCAP, im = new THREE.InstancedMesh(g.hull, this.hull, cap); im.count = 0; im.frustumCulled = false; this.root.add(im);
      let gm = null; if (g.glow) { gm = new THREE.InstancedMesh(g.glow, this.glowM, cap); gm.count = 0; gm.frustumCulled = false; this.root.add(gm); }
      this.cls[k + e] = { im, gm, n: 0, s: sc0, e };
    }
    const bx = new THREE.BoxGeometry(1, 1, 1), mk = (g, n, ro) => { const m = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial(add({ color: 0xffffff })), n); m.count = 0; m.frustumCulled = false; m.renderOrder = ro; m.setColorAt(0, _c.set(0)); this.root.add(m); return m; };
    this.boltM = mk(bx, BOLTN, 5); this.boomM = mk(new THREE.IcosahedronGeometry(1, 1), BOOMN, 6);
    this.bolts = []; this.booms = []; this.prev = [];
    this.planetM = null; this.ringM = null; this.hits = []; this.ray = new THREE.Raycaster(); this.lines = null;
  }
  // 행성 · 구역 표지를 다시 만든다
  set(p, O) {
    this.p = p; this.O = O; const Zd = FW.zonesOf(p), root = this.root;
    for (const o of [this.planetM, this.ringM, this.lines, ...this.zg]) if (o) { root.remove(o); o.traverse((x) => { if (x.geometry) x.geometry.dispose(); if (x.material && x.material !== this.hull) { if (x.material.map) x.material.map.dispose(); x.material.dispose(); } }); }
    this.zg = []; this.hits = []; this.prev = Zd.map(() => [0, 0]); this.bolts.length = 0; this.booms.length = 0;
    const R = 1.5 + 0.35 * FW.PLANETS[p].r, tex = planetTexture(p, 512);
    this.planetM = new THREE.Mesh(new THREE.SphereGeometry(R, 56, 36), new THREE.MeshLambertMaterial({ map: tex })); this.planetM.rotation.z = [0.03, 0.05, 0.41, 0.44, 0.05, -0.2, 0.3][p]; root.add(this.planetM); this.R = R;
    if (p === 5) { this.ringM = new THREE.Mesh(ringGeo(R * 1.28, R * 2.2, 96), new THREE.MeshBasicMaterial({ map: ringTexture(), transparent: true, side: THREE.DoubleSide, depthWrite: false, opacity: 0.85 })); this.ringM.rotation.x = 1.38; root.add(this.ringM); }
    const lp = [], lc = [];
    Zd.forEach((d, i) => {
      const g = new THREE.Group(), P = FW.zonePos(p, i, 0); g.position.set(P[0], P[1], P[2]); root.add(g); this.zg.push(g);
      const ring = new THREE.Mesh(new THREE.RingGeometry(1.12, 1.2, 64), new THREE.MeshBasicMaterial(add({ color: 0xffffff, opacity: 0.8, side: THREE.DoubleSide }))); ring.rotation.x = -PI / 2; g.add(ring); g.userData.ring = ring;
      const disc = new THREE.Mesh(new THREE.CircleGeometry(1.12, 48), new THREE.MeshBasicMaterial(add({ color: 0xffffff, opacity: 0.05, side: THREE.DoubleSide }))); disc.rotation.x = -PI / 2; g.add(disc); g.userData.disc = disc;
      
      this._feature(g, d, i);
      for (const j of d.adj) if (j > i) { lp.push(0, 0, 0, 0, 0, 0); lc.push(1, 1, 1, 1, 1, 1); }
    });
    const lg = new THREE.BufferGeometry(); lg.setAttribute("position", new THREE.Float32BufferAttribute(lp, 3)); lg.setAttribute("color", new THREE.Float32BufferAttribute(lc, 3));
    this.lines = new THREE.LineSegments(lg, new THREE.LineBasicMaterial(add({ vertexColors: true, opacity: 0.5 }))); root.add(this.lines);
    this._links = []; Zd.forEach((d, i) => { for (const j of d.adj) if (j > i) this._links.push([i, j]); });
    this._orbitExtras(p, Zd);
  }
  // 궤도선 · 위성 · 태양 방향: 구역이 왜 거기 있는지 보이게 (구역 자리에 쓰인 궤도와 위성 궤도를 가는 선으로)
  _orbitExtras(p, Zd) {
    const root = this.root, OB = FW.ORBIT[p], rad = new Set();
    if (this.ext) { root.remove(this.ext); this.ext.traverse((x) => { if (x.geometry) x.geometry.dispose(); if (x.material && x.material.dispose) x.material.dispose(); }); }
    const ext = (this.ext = new THREE.Group()); root.add(ext);
    for (const z of OB.zones) if (z[0] === "orb" || z[0] === "ring") rad.add(z[1]);
    const ring = (r, op, col) => { const pts = []; for (let i = 0; i <= 96; i++) { const a = (i / 96) * PI * 2; pts.push(new V3(Math.cos(a) * r, 0, Math.sin(a) * r)); } const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial(add({ color: col, opacity: op }))); ext.add(l); };
    for (const r of rad) ring(r, 0.2, 0x7fb8d8);
    this.moons = OB.moons.map((m) => { ring(m.a, 0.14, 0x9fb0c0); const mm = new THREE.Mesh(new THREE.SphereGeometry(m.sz * 1.8, 18, 12), new THREE.MeshLambertMaterial({ color: m.col })); ext.add(mm); return mm; });
    // 위성·라그랑주 연결선(행성 ↔ 위성, 위성 곁 구역 ↔ 위성) + 태양 방향선
    const n = 2 + OB.zones.length * 2 + OB.moons.length * 2; this.auxN = n;
    const ag = new THREE.BufferGeometry(); ag.setAttribute("position", new THREE.Float32BufferAttribute(new Float32Array(n * 3 * 2), 3));
    this.aux = new THREE.LineSegments(ag, new THREE.LineDashedMaterial(add({ color: 0x9fd4ec, opacity: 0.28, dashSize: 0.18, gapSize: 0.14 }))); this.aux.frustumCulled = false; ext.add(this.aux);
    const sa = OB.sun * PI / 180; this.sunDir = new V3(Math.cos(sa), 0.35, Math.sin(sa)).normalize(); this.sun.position.copy(this.sunDir).multiplyScalar(12);
    if (OB.zones.some((z) => z[0] === "sun")) { const sm = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 8), new THREE.MeshBasicMaterial({ color: 0xfff0c0, fog: false })); sm.position.copy(this.sunDir).multiplyScalar(9.6); sm.position.y = 0; ext.add(sm); this.sunMark = sm; }
  }
  _feature(g, d, i) {
    const k = d.k, r = (a) => hsh(i * 13 + a, this.p + 5);
    if (ROCKK.includes(k) || k === "open" || k === "lane") {
      const n = k === "open" || k === "lane" ? 6 : 16, rg = new THREE.IcosahedronGeometry(1, 0), m = new THREE.MeshLambertMaterial({ color: k === "ice" ? 0xc8d6e6 : k === "shade" ? 0x3a3c46 : 0x7a6e60, flatShading: true });
      const im = new THREE.InstancedMesh(rg, m, n); for (let j = 0; j < n; j++) { const a = r(j) * PI * 2, rr = 0.5 + r(j + 30) * 0.9, s = 0.04 + r(j + 60) * 0.1; _m.compose(_v.set(Math.cos(a) * rr, (r(j + 90) - 0.5) * 0.5, Math.sin(a) * rr), _q.identity(), _s.set(s, s * 0.7, s)); im.setMatrixAt(j, _m); } g.add(im);
      if (k === "mine") for (let j = 0; j < 8; j++) { const s = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 4), new THREE.MeshBasicMaterial({ color: 0xff5a3a })); s.position.set((r(j + 5) - 0.5) * 1.6, (r(j + 6) - 0.5) * 0.4, (r(j + 7) - 0.5) * 1.6); g.add(s); }
    } else if (CLOUDK[k] !== undefined) {
      for (let j = 0; j < 3; j++) { const s = new THREE.Mesh(new THREE.SphereGeometry(0.55 + r(j) * 0.25, 14, 10), new THREE.MeshBasicMaterial({ color: CLOUDK[k], transparent: true, opacity: 0.16, depthWrite: false })); s.position.set((r(j + 3) - 0.5) * 0.9, (r(j + 6) - 0.5) * 0.3, (r(j + 9) - 0.5) * 0.9); g.add(s); }
    } else {
      const m = new THREE.MeshLambertMaterial({ color: 0x8a94a4 }), t = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.035, 8, 28), m); t.rotation.x = PI / 2; g.add(t);
      const c = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.55, 8), m); g.add(c);
      const core = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), new THREE.MeshBasicMaterial({ color: k === "well" || k === "magnet" ? 0xb070ff : 0x6fe0ff })); core.position.y = 0.3; g.add(core);
    }
  }
  drag(dx) { this.yawT = clamp(this.yawT + dx * 0.004, -0.5, 0.5); }
  projectMoon(mi, o) {
    const m = this.moons && this.moons[mi]; if (!m) { o.on = false; return o; }
    _v.copy(m.position).add(_v2.set(0, -FW.ORBIT[this.p].moons[mi].sz * 1.8 - 0.1, 0)).applyMatrix4(this.root.matrixWorld).project(this.camera);
    o.x = (_v.x * 0.5 + 0.5) * this.W; o.y = (-_v.y * 0.5 + 0.5) * this.H; o.on = _v.z < 1; return o;
  }
  // 탭 판정: 표지 중심에서 화면 거리가 가장 가까운 구역 (넉넉하게 — 손가락 반지름)
  pick(px, py) {
    let best = -1, bd = (Math.max(34, Math.min(this.W, this.H) * 0.1)) ** 2; const o = { x: 0, y: 0, on: false };
    for (let i = 0; i < this.zg.length; i++) { this.project(i, o, 0.25); if (!o.on) continue; const d = (o.x - px) ** 2 + (o.y - py) ** 2; if (d < bd) { bd = d; best = i; } }
    return best;
  }
  project(i, o = { x: 0, y: 0, on: false }, up = 0.9) {
    const g = this.zg[i]; if (!g) { o.on = false; return o; }
    _v.copy(g.position).add(_v2.set(0, up, 0)).applyMatrix4(this.root.matrixWorld).project(this.camera);
    o.x = (_v.x * 0.5 + 0.5) * this.W; o.y = (-_v.y * 0.5 + 0.5) * this.H; o.on = _v.z < 1; return o;
  }
  // rect: 화면에서 이 장면이 차지할 자리(px) · W, H: 창 크기
  update(dt, rect, W, H) {
    this.W = W; this.H = H; dt = Math.min(dt, 0.1); this.t += dt;
    const c0 = this.camera, tn = Math.tan((c0.fov * PI) / 360); c0.aspect = W / H;
    this.dist = Math.max(11, (5.7 * H) / (rect.h * tn), (8.6 * H) / (rect.w * tn));
    c0.setViewOffset(W, H, W / 2 - (rect.x + rect.w / 2), H / 2 - (rect.y + rect.h / 2), W, H);
    const O = this.O, Zd = FW.zonesOf(this.p); if (!O) return;
    this.yaw += (this.yawT - this.yaw) * Math.min(1, dt * 3);
    const a = this.yaw, d = this.dist || 14.5; this.camera.position.set(Math.sin(a) * d * 0.2, d * 0.66, Math.cos(a) * d * 0.75); this.camera.lookAt(0, -0.4, 0.9); this.camera.updateMatrixWorld(true);
    this.planetM.rotation.y += dt * 0.02;
    this.zp = this.zp || Zd.map(() => [0, 0, 0]);
    Zd.forEach((dz, i) => { FW.zonePos(this.p, i, this.t, this.zp[i]); const q = this.zp[i]; this.zg[i].position.set(q[0], q[1], q[2]); });
    const OB = FW.ORBIT[this.p], mp = [0, 0, 0];
    OB.moons.forEach((m, mi) => { FW.moonPos(this.p, mi, this.t, mp); this.moons[mi].position.set(mp[0], 0, mp[2]); this.moons[mi].rotation.y += dt * 0.1; });
    if (this.lines) { const la = this.lines.geometry.attributes.position; this._links.forEach(([i, j], n) => { const a0 = this.zp[i], b0 = this.zp[j]; la.setXYZ(n * 2, a0[0], a0[1], a0[2]); la.setXYZ(n * 2 + 1, b0[0], b0[1], b0[2]); }); la.needsUpdate = true; }
    if (this.aux) {
      const ap = this.aux.geometry.attributes.position; let n = 0; const seg = (x0, y0, z0, x1, y1, z1) => { ap.setXYZ(n * 2, x0, y0, z0); ap.setXYZ(n * 2 + 1, x1, y1, z1); n++; };
      OB.moons.forEach((m, mi) => { if (OB.zones.some((z) => (z[0] === "L" || z[0] === "moon") && z[1] === mi)) { FW.moonPos(this.p, mi, this.t, mp); seg(0, 0, 0, mp[0], 0, mp[2]); } });
      OB.zones.forEach((z, i) => { if (z[0] === "moon" || z[0] === "L") { FW.moonPos(this.p, z[1], this.t, mp); const q = this.zp[i]; seg(q[0], 0, q[2], mp[0], 0, mp[2]); } else if (z[0] === "sun") { const q = this.zp[i]; seg(0, 0, 0, q[0], 0, q[2]); } });
      for (let k = n; k < this.auxN; k++) seg(0, 0, 0, 0, 0, 0);
      ap.needsUpdate = true; this.aux.computeLineDistances();
    }
    this.root.updateMatrixWorld(true);
    for (const k in this.cls) this.cls[k].n = 0;
    const put = (z, side, kind, x, y, zz, yaw) => { const c = this.cls[kind + side]; if (c.n >= OZ * OCAP) return; _q.setFromEuler(_e.set(0, yaw, 0)); _m.compose(_v.set(x, y, zz), _q, _s.setScalar(c.s)); c.im.setMatrixAt(c.n, _m); if (c.gm) c.gm.setMatrixAt(c.n, _m); c.n++; };
    const pos = (i, side, j, o) => { // 구역 i 의 side 편 j 번째 함선 자리
      const P = this.zp[i], sg = side ? 1 : -1, col = j % 4, row = (j / 4) | 0, ph = j * 1.7 + i;
      o.x = P[0] + sg * (0.3 + row * 0.1) + Math.sin(this.t * 0.45 + ph) * 0.05; o.z = P[2] + (col - 1.5) * 0.2 + Math.cos(this.t * 0.38 + ph) * 0.06; o.y = P[1] + (j % 3 - 1) * 0.07 + Math.sin(this.t * 0.3 + ph) * 0.03; return o;
    };
    Zd.forEach((dz, i) => {
      const z = O.Z[i], na = z.a > 0.08 ? clamp(Math.round(z.a * 1.7), 1, OCAP) : 0, ne = z.e > 0.08 ? clamp(Math.round(z.e * 1.7), 1, OCAP) : 0, pv = this.prev[i];
      for (const [side, n] of [[0, na], [1, ne]]) {
        if (n < pv[side]) for (let j = n; j < pv[side] && this.booms.length < BOOMN; j += 2) { pos(i, side, j, _v3); this.booms.push({ x: _v3.x, y: _v3.y, z: _v3.z, t: 0, T: 1.0, s: 0.2, col: side ? 0xff8a50 : 0x9fe8ff }); }
        pv[side] = n;
        for (let j = 0; j < n; j++) { const kind = j === 0 && (side ? z.e : z.a) >= 6 ? "flag" : j % 3 === 2 ? "des" : "cru"; pos(i, side, j, _v3); put(z, side, kind, _v3.x, _v3.y, _v3.z, side ? -PI / 2 : PI / 2); }
      }
      if (na && ne && this.bolts.length < BOLTN - 4) for (let k = 0; k < 2; k++) if (Math.random() < dt * (2.5 + Math.min(na, ne) * 0.35)) {
        const ja = (Math.random() * na) | 0, je = (Math.random() * ne) | 0, fromA = Math.random() < 0.5; pos(i, fromA ? 0 : 1, fromA ? ja : je, _v3); pos(i, fromA ? 1 : 0, fromA ? je : ja, _v2);
        this.bolts.push({ a: _v3.clone(), b: _v2.clone(), t: 0, T: 0.55 + Math.random() * 0.3, col: fromA ? 0x7fe8ff : 0xff7a5a, hit: Math.random() < 0.55 });
      }
      const g = this.zg[i], own = z.own, hot = na && ne ? 1 : 0, sel = this.sel === i ? 1 : 0, ring = g.userData.ring;
      ring.material.color.setHex(OCOL[own]); ring.material.opacity = 0.5 + 0.3 * sel + 0.1 * hot; g.userData.disc.material.color.setHex(OCOL[own]); g.userData.disc.material.opacity = 0.05 + 0.07 * sel;
      const s = (1 + 0.06 * sel) * 0.8; ring.scale.setScalar(s); g.userData.disc.scale.setScalar(0.8);
    });
    for (const k in this.cls) { const c = this.cls[k]; c.im.count = c.n; c.im.instanceMatrix.needsUpdate = true; if (c.gm) { c.gm.count = c.n; c.gm.instanceMatrix.needsUpdate = true; } }
    // 항로 빛깔
    if (this.lines) { const ca = this.lines.geometry.attributes.color; this._links.forEach(([i, j], n) => { const oi = O.Z[i].own, oj = O.Z[j].own, c = oi === 1 && oj === 1 ? [0.2, 0.8, 1] : oi === -1 && oj === -1 ? [0.9, 0.25, 0.2] : [0.45, 0.5, 0.62]; ca.setXYZ(n * 2, ...c); ca.setXYZ(n * 2 + 1, ...c); }); ca.needsUpdate = true; }
    // 포화
    let nb = 0;
    for (let i = this.bolts.length - 1; i >= 0; i--) { const b = this.bolts[i]; b.t += dt; if (b.t >= b.T) { if (b.hit && this.booms.length < BOOMN) this.booms.push({ x: b.b.x, y: b.b.y, z: b.b.z, t: 0, T: 0.8, s: 0.09, col: b.col }); this.bolts.splice(i, 1); } }
    for (const b of this.bolts) { const u = b.t / b.T, A = _v.lerpVectors(b.a, b.b, Math.max(0, u - 0.18)).clone(), Z = _v2.lerpVectors(b.a, b.b, u); _v3.subVectors(Z, A); const len = Math.max(0.01, _v3.length()); _v3.divideScalar(len); _q.setFromUnitVectors(ZAX, _v3); _m.compose(_v4.lerpVectors(A, Z, 0.5), _q, _s.set(0.012, 0.012, len)); this.boltM.setMatrixAt(nb, _m); this.boltM.setColorAt(nb, _c.set(b.col)); nb++; }
    this.boltM.count = nb; this.boltM.instanceMatrix.needsUpdate = true; if (nb) this.boltM.instanceColor.needsUpdate = true;
    let nm = 0;
    for (let i = this.booms.length - 1; i >= 0; i--) { const b = this.booms[i]; b.t += dt; if (b.t >= b.T) { this.booms.splice(i, 1); continue; } }
    for (const b of this.booms) { const u = b.t / b.T, env = Math.min(1, u / 0.18) * (1 - u) * (1 - u), sz = b.s * (0.5 + 1.8 * Math.sqrt(u)); _q.identity(); _m.compose(_v.set(b.x, b.y, b.z), _q, _s.setScalar(sz)); this.boomM.setMatrixAt(nm, _m); this.boomM.setColorAt(nm, _c.set(b.col).multiplyScalar(env * 0.9)); nm++; }
    this.boomM.count = nm; this.boomM.instanceMatrix.needsUpdate = true; if (nm) this.boomM.instanceColor.needsUpdate = true;
  }
  dispose() { this.scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material && o.material.dispose) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); } }); this.hull.dispose(); }
}
const _v4 = new V3();
