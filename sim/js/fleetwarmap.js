// 함대전 우주 전장(3D)
//  · SpaceBattle: 구역 전투 하나(fleetwarcore 의 B)를 그린다. 호스트 모드(host)면 드론 세션의 월드 장면 안, 축척 K 로 줄인 그룹에 함선 · 포화 · 폭발 · 증원 전이 · 주포 지원(충전 → 발사)을 그린다
//  · OrbitView: 행성 작전 지도 — 구역마다 맡은 땅과 양쪽 병력, 다음 공격과 지원의 화살
//  · 함선: 진영 × 함급마다 InstancedMesh 한 묶음 + 전투기 떼. 화면 전체 번쩍임 · 강한 흔들림 없음
import * as THREE from "../vendor/three.module.min.js";
import * as FW from "./fleetwarcore.js";
import { planetTexture, ringTexture, ringGeo } from "./fleetwarholo.js";
import { toonMat, rustMat } from "./toon.js";
import { phoneLite } from "./modeltier.js";
import { HexHits } from "./shieldskin.js";
import { shipParts, lookOf, LOOKS_N } from "./fleetships.js";
import { hdActive, hdSky } from "./gfx.js";
import { HN, holeRow, clearHoles, setHole, holeMat, holeAttr, gutsGeo, shipSpot } from "./shipwreck.js";
// 함선·전투기 선체 재질: 늘 물리 기반 금속. 실사 설정이면 우주 배경까지 비친다
function battleHull() {
  const hd = hdActive(), m = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, metalness: hd ? 0.72 : 0.28, roughness: hd ? 0.42 : 0.58, envMapIntensity: 1.3, side: THREE.DoubleSide });
  m.userData.keepPbr = true;
  if (hd) hdSky("space").then((t) => { if (t) { m.envMap = t; m.needsUpdate = true; } });
  return m;
}

const V3 = THREE.Vector3, PI = Math.PI;
const QN = {
  low: { fi: 180, spr: 640, neb: 1024, stars: 900, shots: 190, rock: 130, deb: 90, msl: 80, fxm: 0.5 },
  med: { fi: 380, spr: 1300, neb: 2048, stars: 1900, shots: 340, rock: 280, deb: 170, msl: 120, fxm: 0.8 },
  phone: { fi: 240, spr: 780, neb: 1024, stars: 1200, shots: 230, rock: 160, deb: 90, msl: 90, fxm: 0.6 },   // 휴대폰 보통
  high: { fi: 420, spr: 2100, neb: 2048, stars: 3400, shots: 520, rock: 480, deb: 260, msl: 160, fxm: 1 },
};
const SIDE = [0x4fd8ff, 0xff5a40];
const _q3 = new THREE.Quaternion(), _q4 = new THREE.Quaternion(), _m2 = new THREE.Matrix4(), _s2 = new V3(), _q2 = new THREE.Quaternion(), _v = new V3(), _v2 = new V3(), _v3 = new V3(), _q = new THREE.Quaternion(), _s = new V3(), _m = new THREE.Matrix4(), _c = new THREE.Color(), _e = new THREE.Euler();
const QPI = new THREE.Quaternion().setFromAxisAngle(new V3(0, 1, 0), PI);
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const smooth = (u) => u * u * (3 - 2 * u);
const fwdV = (s, o) => { const c = Math.cos(s.pit); o.set(Math.sin(s.yaw) * c, Math.sin(s.pit), Math.cos(s.yaw) * c); return o; };
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const hsh = (a, b) => { let n = Math.imul(a, 374761393) ^ Math.imul(b, 668265263); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
const add = (o) => Object.assign(o, { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
// 보호막 겉면의 반지름 (선체 길이 단위: 옆 · 위 · 앞뒤)
const SHE = { flag: [0.24, 0.2, 0.6], bat: [0.24, 0.19, 0.6], cru: [0.25, 0.18, 0.6], car: [0.28, 0.2, 0.6], des: [0.26, 0.2, 0.6], sta: [0.6, 0.45, 0.6] }, _sa = new V3(), _sb = new V3(), _sc = new V3();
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

// ── 우주함선 모양 ── 길이 1(+z 가 선수, 위 +y)로 만들어 두고 함급 길이만큼 키워 쓴다. 함급마다 뼈대부터 다르다:
//   기함 = 층층이 쌓은 사령탑 · 전함 = 3연장 주포와 두꺼운 장갑띠 · 순양함 = 수직 발사관과 좌우 추진 포드 · 구축함 = 칼날 선체 · 항모 = 비행갑판과 격납고
//   아군 = 해군 회색 · 푸른 불빛 / 적 = 그을린 철판을 덧댄 각진 선체 · 충각 · 주황 불빛.  lod 0(낮은 품질 · 전황 지도) 은 잔 부품을 뺀다
const PAL = [
  { hull: 0xa3abb3, dark: 0x4a525b, trim: 0x64788c, acc: 0x4fd8ff, gl2: 0xffe2b0, deck: 0x6d757d },
  { hull: 0x77675c, dark: 0x3a322f, trim: 0x84402e, acc: 0xff5a30, gl2: 0xffa860, deck: 0x51463f },
];
class Parts {
  constructor(lod = 1) { this.h = []; this.hc = []; this.g = []; this.gc = []; this.lod = lod; }
  _a(geo, col, glow) { (glow ? this.g : this.h).push(geo); (glow ? this.gc : this.hc).push(col); return this; }
  box(w, h, l, x, y, z, col, glow, rot) { const g = new THREE.BoxGeometry(w, h, l); if (rot) g.applyMatrix4(_m.makeRotationFromEuler(_e.set(rot[0], rot[1], rot[2]))); g.translate(x, y, z); return this._a(g, col, glow); }
  // 앞(+z)이 rt · 뒤가 rb 인 원뿔대 — sx · sy 로 납작하게
  tube(rt, rb, l, x, y, z, col, seg = 8, sx = 1, sy = 1, glow, open) { const g = new THREE.CylinderGeometry(rt, rb, l, seg, 1, !!open); g.rotateX(PI / 2); g.scale(sx, sy, 1); g.translate(x, y, z); return this._a(g, col, glow); }
  ball(r, x, y, z, sx, sy, sz, col, glow) { const g = new THREE.SphereGeometry(r, 10, 6); g.scale(sx, sy, sz); g.translate(x, y, z); return this._a(g, col, glow); }
  // 위에서 본 다각형 판 [x, z] (좌우 대칭이면 sym)
  slab(pts, t, y, col, sym = true, glow) {
    for (const s of sym ? [1, -1] : [1]) { const sh = new THREE.Shape(); pts.forEach((p, i) => (i ? sh.lineTo(p[0] * s, p[1]) : sh.moveTo(p[0] * s, p[1]))); const g = new THREE.ExtrudeGeometry(sh, { depth: t, bevelEnabled: false }); g.rotateX(PI / 2); g.translate(0, y + t / 2, 0); this._a(g, col, glow); }
    return this;
  }
  // 옆에서 본 다각형 판 [z, y] (지느러미 · 충각): 두께 t, 가로 자리 x
  fin(pts, t, x, col, glow) { const sh = new THREE.Shape(); pts.forEach((p, i) => (i ? sh.lineTo(-p[0], p[1]) : sh.moveTo(-p[0], p[1]))); const g = new THREE.ExtrudeGeometry(sh, { depth: t, bevelEnabled: false }); g.translate(0, 0, -t / 2); g.rotateY(PI / 2); g.translate(x, 0, 0); return this._a(g, col, glow); }
  // 모깎기한 팔각 단면을 이어 만든 선체. secs = [z, 반폭, 위, 아래, 모깎기 0..1] (뒤 → 앞)
  loft(secs, col, x = 0, top) {
    const ring = ([z, w, t, b, c = 0.35]) => { const a = w * c, h = ((t - b) / 2) * c; return [[w, t - h], [w - a, t], [a - w, t], [-w, t - h], [-w, b + h], [a - w, b], [w - a, b], [w, b + h]].map((p) => [p[0] + x, p[1], z]); };
    const R = secs.map(ring), P = [], T = [];
    const quad = (L, a, b, c, d) => L.push(...a, ...b, ...c, ...a, ...c, ...d);
    for (let i = 0; i < R.length - 1; i++) for (let j = 0; j < 8; j++) { const k = (j + 1) % 8; quad(top !== undefined && j === 1 ? T : P, R[i][j], R[i][k], R[i + 1][k], R[i + 1][j]); }
    const A = R[0], Z = R[R.length - 1]; for (let j = 1; j < 7; j++) { P.push(...A[0], ...A[j + 1], ...A[j]); P.push(...Z[0], ...Z[j], ...Z[j + 1]); }
    for (const [L, c] of [[P, col], [T, top]]) if (L.length) { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(L, 3)); g.computeVertexNormals(); this._a(g, c); }
    return this;
  }
  done() { return { hull: mergeGeo(this.h, this.hc), glow: this.g.length ? mergeGeo(this.g, this.gc) : null }; }
}
// 엔진: 종 모양 노즐 + 안쪽 빛
function engines(S, P, xs, z, r, e, y = 0.004) {
  const n = S.lod ? 12 : 7;
  for (const x of xs) {
    S.tube(r * 0.72, r * 1.16, 0.055, x, y, z + 0.004, P.dark, n, 1, 1, false, true).tube(r * 1.0, r * 1.0, 0.03, x, y, z + 0.04, P.deck, n).tube(r * 0.7, r * 0.7, 0.008, x, y, z + 0.012, P.acc, n, 1, 1, true);
    if (S.lod) S.tube(r * 1.2, r * 1.2, 0.008, x, y, z - 0.02, P.trim, n, 1, 1, false, true);
  }
}
// ── 역할 장비: 멀리서도 무슨 배인지 알아보게 크게 붙인다 (선체 길이 = 1). 도는 부분은 r2 에 따로 ──
//  com 큰 접시 둘 + 높은 안테나 · rad 도는 넓은 판 · shd 배를 두르는 고리 + 심 · aa 촘촘한 작은 포 + 둥근 덮개 · rep 양옆 크레인 팔(노란 줄) · ew 사방으로 뻗은 가시
export const MODZ = { com: -0.04, rad: 0.02, shd: 0.02, aa: 0.06, rep: 0, ew: 0 };
function dish(S, P, x, y, z, r, tilt) { const g = new THREE.CylinderGeometry(r, r * 0.22, r * 0.36, 18, 1, true); g.rotateX(PI / 2); g.rotateX(tilt); g.translate(x, y, z); S._a(g, P.hull); S.tube(r * 0.05, r * 0.05, r * 0.7, x, y - Math.sin(tilt) * r * 0.3, z + r * 0.3, P.dark, 6).ball(r * 0.1, x, y - Math.sin(tilt) * r * 0.62, z + r * 0.62, 1, 1, 1, P.acc, true); }
const MODG = {
  com(S, P) { for (const [x, z, r, h, t] of [[0, 0.05, 0.085, 0.1, -0.35], [0, -0.13, 0.062, 0.075, 0.2]]) { S.box(0.016, h, 0.016, x, h / 2, z - 0.01, P.dark).box(0.05, 0.012, 0.05, x, 0.006, z - 0.01, P.deck); dish(S, P, x, h, z, r, t); } S.box(0.007, 0.26, 0.007, 0.03, 0.13, -0.04, P.trim).box(0.05, 0.004, 0.004, 0.03, 0.2, -0.04, P.trim).box(0.034, 0.004, 0.004, 0.03, 0.235, -0.04, P.trim).ball(0.006, 0.03, 0.262, -0.04, 1, 1, 1, P.acc, true); },
  rad(S, P) { S.box(0.03, 0.09, 0.03, 0, 0.045, 0, P.dark).tube(0.034, 0.034, 0.02, 0, 0.09, 0, P.deck, 12).box(0.07, 0.014, 0.07, 0, 0.007, 0, P.deck); },
  shd(S, P) { const g = new THREE.TorusGeometry(0.17, 0.0125, 6, 6); g.translate(0, 0.005, 0); S._a(g, P.hull); for (let i = 0; i < 6; i++) { const a = (i / 6) * PI * 2, c = Math.cos(a), n = Math.sin(a), h = a + PI / 6, c2 = Math.cos(h) * 0.147, n2 = Math.sin(h) * 0.147; S.box(0.042, 0.034, 0.05, c * 0.17, 0.005 + n * 0.17, 0, P.dark, false, [0, 0, a]).box(0.006, 0.07, 0.03, c2 * 0.95, 0.005 + n2 * 0.95, 0, P.acc, true, [0, 0, h]); } for (const a of [0.5, 2.64]) S.box(0.15, 0.012, 0.016, Math.cos(a) * 0.09, Math.sin(a) * 0.09, 0, P.trim, false, [0, 0, a]); S.ball(0.03, 0, 0.045, 0, 1, 0.9, 1.3, P.hull); },
  aa(S, P) { S.ball(0.045, 0, 0.012, -0.12, 1, 0.8, 1, P.hull).box(0.012, 0.006, 0.06, 0, 0.05, -0.12, P.acc, true); for (const [x, z] of [[0.05, 0.1], [-0.05, 0.1], [0.06, 0], [-0.06, 0], [0, 0.05], [0.05, -0.2], [-0.05, -0.2]]) { S.box(0.026, 0.022, 0.03, x, 0.016, z, P.hull); for (const o of [-0.007, 0.007]) S.box(0.005, 0.005, 0.07, x + o, 0.045, z + 0.03, P.dark, false, [-0.7, 0, 0]); } },
  rep(S, P) { for (const x of [1, -1]) { S.box(0.03, 0.03, 0.03, x * 0.06, 0.015, 0, P.dark).box(0.012, 0.16, 0.012, x * 0.1, 0.085, 0.02, P.hull, false, [0.2, 0, -x * 0.55]).box(0.01, 0.01, 0.2, x * 0.145, 0.155, 0.12, P.trim, false, [0.12, x * 0.15, 0]).box(0.028, 0.03, 0.034, x * 0.16, 0.13, 0.22, P.dark); for (let i = 0; i < 4; i++) S.box(0.014, 0.0145, 0.016, x * (0.137 + i * 0.006), 0.163 - i * 0.005, 0.06 + i * 0.042, 0xd8a02a, false, [0.12, x * 0.15, 0]); } S.box(0.08, 0.05, 0.12, 0, 0.02, -0.06, P.hull).box(0.05, 0.006, 0.08, 0, 0.047, -0.06, 0xd8a02a); },
  ew(S, P) { S.ball(0.04, 0, 0.03, 0, 1, 1, 1.4, P.hull); for (let i = 0; i < 14; i++) { const a = (i / 7) * PI * 2, z = i < 7 ? 0.05 : -0.06, l = 0.15 + (i % 3) * 0.035, c = Math.cos(a + (i > 6 ? 0.4 : 0)), n = Math.sin(a + (i > 6 ? 0.4 : 0)); if (n < -0.5) continue; const g = new THREE.CylinderGeometry(0.001, 0.007, l, 5); g.translate(0, l / 2, 0); g.rotateZ(Math.atan2(-c, n)); g.translate(0, 0.03, z); S._a(g, P.trim); S.ball(0.006, c * l, 0.03 + n * l, z, 1, 1, 1, P.acc, true); } },
};
// 적 전용: ram 앞으로 뻗은 두꺼운 뿔 · mis 등에 진 발사통 · snp 배보다 긴 포 · gat 이중 고리
Object.assign(MODG, {
  ram(S, P) { const c = new THREE.CylinderGeometry(0.004, 0.06, 0.34, 8); c.rotateX(PI / 2); c.translate(0, -0.05, 0.5); S._a(c, P.hull); for (let i = 0; i < 3; i++) { const t = new THREE.TorusGeometry(0.052 - i * 0.012, 0.008, 6, 14); t.translate(0, -0.05, 0.37 + i * 0.07); S._a(t, P.dark); } for (const x of [1, -1]) S.box(0.02, 0.05, 0.24, x * 0.05, -0.045, 0.3, P.dark, false, [0, -x * 0.16, 0]).box(0.012, 0.014, 0.2, x * 0.062, -0.02, 0.34, P.trim, false, [0, -x * 0.16, 0]); },
  mis(S, P) { for (const z of [0.12, -0.02, -0.16]) for (const x of [1, -1]) { S.box(0.07, 0.05, 0.1, x * 0.05, 0.045, z, P.hull, false, [-0.5, 0, 0]).box(0.076, 0.012, 0.104, x * 0.05, 0.028, z, P.dark, false, [-0.5, 0, 0]); for (let i = 0; i < 6; i++) S.tube(0.008, 0.008, 0.02, x * 0.05 + (i % 3 - 1) * 0.021, 0.082 + (i > 2 ? 0.018 : 0), z + 0.05 + (i > 2 ? -0.005 : 0.007), P.dark, 6); } S.box(0.03, 0.03, 0.4, 0, 0.015, -0.02, P.deck); },
  snp(S, P) { S.box(0.07, 0.05, 0.2, 0, 0.03, -0.08, P.hull).box(0.05, 0.03, 0.12, 0, 0.07, -0.1, P.dark).tube(0.02, 0.024, 0.62, 0, 0.045, 0.32, P.hull, 10).tube(0.031, 0.031, 0.05, 0, 0.045, 0.62, P.dark, 10); for (let i = 0; i < 5; i++) S.tube(0.03, 0.03, 0.018, 0, 0.045, 0.1 + i * 0.095, P.trim, 10); S.box(0.006, 0.006, 0.4, 0.024, 0.062, 0.26, P.acc, true).box(0.006, 0.006, 0.4, -0.024, 0.062, 0.26, P.acc, true); },
  gat(S, P) { for (const [R, z, w] of [[0.27, 0.22, 0.02], [0.2, 0.32, 0.015]]) { const t = new THREE.TorusGeometry(R, w, 8, 40); t.translate(0, 0, z); S._a(t, P.hull); const q = new THREE.TorusGeometry(R - w * 1.1, 0.004, 5, 40); q.translate(0, 0, z); S._a(q, P.acc, true); for (let i = 0; i < 6; i++) { const a = (i / 6) * PI * 2 + (R > 0.25 ? 0.5 : 0); S.box(0.05, 0.05, 0.05, Math.cos(a) * R, Math.sin(a) * R, z, P.dark, false, [0, 0, a]); } } for (const a of [0.6, 2.54, 3.74, 5.68]) S.box(0.2, 0.018, 0.03, Math.cos(a) * 0.15, Math.sin(a) * 0.15, 0.21, P.dark, false, [0, 0, a]); },
});
Object.assign(MODZ, { ram: 0, mis: 0, snp: 0, gat: 0 });
const HULLMOD = { shd: 1, ram: 1, gat: 1 };   // 갑판이 아니라 선체 자체에 두르는 것
const MODR = { rad(S, P) { S.box(0.26, 0.085, 0.012, 0, 0.145, 0, P.hull).box(0.27, 0.008, 0.02, 0, 0.19, 0, P.trim).box(0.27, 0.008, 0.02, 0, 0.1, 0, P.trim).box(0.012, 0.09, 0.03, 0, 0.145, -0.014, P.dark); for (let i = -3; i < 4; i++) if (i) S.box(0.024, 0.06, 0.004, i * 0.034, 0.145, 0.008, P.dark); S.box(0.22, 0.004, 0.004, 0, 0.145, 0.011, P.acc, true); } };
// 포탑: 받침 + 비스듬한 포실 + n 연장 포신 (dir −1 이면 뒤를 본다)
function turret(S, P, x, y, z, s, n = 2, dir = 1, bl = 0.085) {
  if (!S.lod) { S.box(0.05 * s, 0.022 * s, 0.055 * s, x, y, z, P.dark).box(0.024 * s, 0.008 * s, bl * s, x, y + 0.004 * s, z + dir * (0.02 + bl / 2) * s, P.deck); return; }
  const h = 0.024 * s, w = 0.029 * s;
  const c = new THREE.CylinderGeometry(0.027 * s, 0.031 * s, 0.016 * s, 10); c.translate(x, y - 0.012 * s, z); S._a(c, P.dark);
  const F = [[-0.034, 0.8, 0.8], [-0.012, 1, 1], [0.014, 1, 1], [0.036, 0.74, 0.5]].map(([q, a, b]) => [z + q * s * dir, w * a, y + h * b, y - 0.006 * s, 0.3]); if (dir < 0) F.reverse();
  S.loft(F, P.hull, x, P.deck);
  for (let i = 0; i < n; i++) { const o = (i - (n - 1) / 2) * 0.017 * s, q = z + dir * (0.03 + bl / 2) * s; S.tube(0.0042 * s, 0.0042 * s, bl * s, x + o, y + 0.007 * s, q, P.dark, 6).tube(0.0062 * s, 0.0062 * s, 0.012 * s, x + o, y + 0.007 * s, q + dir * (bl / 2) * s, P.deck, 6); }
}
// 잔 부품: 네모 구역 안에 배관함 · 환기구 · 승강구를 흩뿌린다
function greeble(S, P, x0, x1, y, z0, z1, n, seed) {
  if (!S.lod) return;
  for (let i = 0; i < n; i++) { const a = hsh(i, seed), b = hsh(i, seed + 1), c = hsh(i, seed + 2), w = 0.006 + 0.016 * a, l = 0.008 + 0.028 * b, h = 0.003 + 0.008 * c; S.box(w, h * 2, l, x0 + (x1 - x0) * hsh(i, seed + 3), y, z0 + (z1 - z0) * hsh(i, seed + 4), c > 0.6 ? P.dark : c > 0.25 ? P.deck : P.trim); }
}
// 사령탑: 층마다 조금씩 좁아지는 상자 + 창 띠 + 마스트
function tower(S, P, x, y, z, w, l, floors, fh, mast = 0.05) {
  for (let i = 0; i < floors; i++) { const k = 1 - i * 0.17, yy = y + fh * i; S.loft([[z - (l * k) / 2, (w * k) / 2, yy + fh, yy, 0.25], [z + l * k * 0.3, (w * k) / 2, yy + fh, yy, 0.25], [z + (l * k) / 2, w * k * 0.36, yy + fh * 0.8, yy, 0.25]], i % 2 ? P.deck : P.hull, x); }
  const t = y + fh * floors, k = 1 - (floors - 1) * 0.17;
  S.box(w * k * 0.74, fh * 0.16, 0.003, x, t - fh * 0.42, z + l * k * 0.44, P.gl2, true);
  if (!S.lod) return;
  S.box(w * k * 1.35, fh * 0.2, l * k * 0.24, x, t - fh * 0.1, z, P.dark).box(0.0035, mast, 0.0035, x, t + mast / 2, z - l * 0.1, P.dark).box(0.026, 0.0025, 0.0025, x, t + mast * 0.62, z - l * 0.1, P.dark).box(0.018, 0.0025, 0.0025, x, t + mast * 0.85, z - l * 0.1, P.dark).ball(0.009, x + w * 0.2, t + 0.006, z + l * 0.12, 1, 1, 1, P.hull);
}
// 수직 발사관: 뚜껑 격자
function vls(S, P, x, y, z, nx, nz, d = 0.013) { S.box(nx * d + 0.006, 0.006, nz * d + 0.006, x, y, z, P.dark); if (S.lod) for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) S.box(d * 0.74, 0.004, d * 0.74, x + (i - (nx - 1) / 2) * d, y + 0.0045, z + (j - (nz - 1) / 2) * d, P.hull); }
const SHIPS = {
  // 기함: 긴 선체 · 5층 사령탑 · 3연장 주포 셋 · 옆구리 격납고
  flag0(S, P) {
    S.loft([[-0.44, 0.066, 0.036, -0.038, 0.3], [-0.38, 0.092, 0.046, -0.046, 0.3], [-0.1, 0.088, 0.044, -0.048, 0.32], [0.12, 0.07, 0.038, -0.042, 0.36], [0.34, 0.036, 0.026, -0.03, 0.4], [0.5, 0.008, 0.01, -0.012, 0.4]], P.hull, 0, P.deck)
      .loft([[-0.36, 0.03, -0.044, -0.082, 0.4], [0.02, 0.034, -0.044, -0.088, 0.4], [0.2, 0.012, -0.036, -0.056, 0.4]], P.dark)
      .loft([[-0.36, 0.05, 0.066, 0.04, 0.3], [-0.06, 0.052, 0.066, 0.04, 0.3], [0.0, 0.034, 0.052, 0.036, 0.3]], P.hull, 0, P.deck);
    tower(S, P, 0, 0.064, -0.2, 0.066, 0.12, 5, 0.02, 0.07); tower(S, P, 0, 0.064, -0.32, 0.044, 0.05, 2, 0.018, 0.04);
    for (const s of [-1, 1]) {
      S.loft([[-0.36, 0.014, 0.024, -0.026, 0.3], [-0.06, 0.018, 0.026, -0.028, 0.3], [0.08, 0.006, 0.014, -0.018, 0.3]], P.trim, s * 0.1).box(0.003, 0.02, 0.09, s * 0.1185, -0.002, -0.16, 0xb08a58, true).box(0.01, 0.005, 0.1, s * 0.117, 0.013, -0.16, P.dark).box(0.01, 0.005, 0.1, s * 0.117, -0.016, -0.16, P.dark);
      greeble(S, P, s * 0.06, s * 0.082, 0.046, -0.34, 0.02, 14, 11 + s); turret(S, P, s * 0.108, 0.028, -0.3, 0.5, 2, 1, 0.06); turret(S, P, s * 0.106, 0.03, -0.03, 0.5, 2, 1, 0.06);
    }
    turret(S, P, 0, 0.034, 0.24, 1.05, 3); turret(S, P, 0, 0.046, 0.12, 1.15, 3); turret(S, P, 0, 0.076, -0.01, 1.0, 3); turret(S, P, 0, 0.052, -0.4, 0.9, 3, -1, 0.06);
    engines(S, P, [-0.062, 0, 0.062], -0.462, 0.027, 0, 0.004); engines(S, P, [-0.03, 0.03], -0.45, 0.014, 0, -0.03);
  },
  // 적 기함: 갈라진 충각 · 등뼈 장갑판 · 덧댄 어깨 장갑
  flag1(S, P) {
    S.loft([[-0.44, 0.09, 0.034, -0.036, 0.2], [-0.3, 0.1, 0.05, -0.05, 0.22], [0.1, 0.092, 0.046, -0.046, 0.24], [0.26, 0.09, 0.044, -0.034, 0.2], [0.34, 0.05, 0.026, -0.024, 0.2]], P.dark, 0, P.deck)
      .loft([[-0.38, 0.034, -0.04, -0.09, 0.3], [0.0, 0.04, -0.04, -0.1, 0.3], [0.2, 0.014, -0.03, -0.06, 0.3]], P.hull);
    tower(S, P, 0, 0.044, -0.2, 0.074, 0.11, 3, 0.02, 0.06);
    S.loft([[-0.33, 0.028, 0.105, 0.04, 0.4], [-0.25, 0.022, 0.095, 0.04, 0.4]], P.trim).tube(0.017, 0.017, 0.06, 0, 0.098, -0.28, P.acc, 8, 1, 1, true);
    for (const z of [-0.36, -0.405]) S.fin([[z - 0.03, 0.03], [z - 0.05, 0.14], [z - 0.025, 0.14], [z + 0.025, 0.03]], 0.01, 0, P.hull);
    for (const s of [-1, 1]) {
      S.loft([[0.2, 0.034, 0.03, -0.03, 0.2], [0.36, 0.03, 0.026, -0.026, 0.2], [0.5, 0.005, 0.006, -0.012, 0.2]], P.hull, s * 0.062)
        .slab([[0.09, 0.14], [0.155, 0.06], [0.2, -0.22], [0.235, -0.42], [0.15, -0.36], [0.09, -0.38]], 0.022, -0.002, P.hull).slab([[0.12, 0.05], [0.165, -0.02], [0.185, -0.18], [0.12, -0.2]], 0.034, 0, P.dark)
        .box(0.006, 0.012, 0.1, s * 0.186, 0, -0.2, P.acc, true).fin([[-0.42, 0], [-0.46, 0.05], [-0.3, 0.05], [-0.26, 0]], 0.008, s * 0.2, P.trim);
      greeble(S, P, s * 0.03, s * 0.09, 0.05, -0.38, 0.0, 14, 31 + s);
      for (const [z, k] of [[0.25, 0.9], [0.1, 1], [-0.05, 1]]) turret(S, P, s * 0.07, 0.052, z, k, 2);
    }
    S.box(0.007, 0.006, 0.26, 0, 0.049, 0.08, P.acc, true).box(0.024, 0.008, 0.3, 0, 0.046, 0.08, P.hull); engines(S, P, [-0.07, 0, 0.07], -0.455, 0.032, 1);
  },
  // 전함: 넓은 쇄빙 선수 · 두꺼운 장갑띠 · 3연장 주포 넷
  bat0(S, P) {
    S.loft([[-0.43, 0.09, 0.054, -0.05, 0.25], [-0.36, 0.124, 0.064, -0.064, 0.25], [0.06, 0.124, 0.062, -0.064, 0.25], [0.28, 0.088, 0.05, -0.052, 0.3], [0.44, 0.04, 0.034, -0.03, 0.35], [0.5, 0.02, 0.018, -0.016, 0.4]], P.hull, 0, P.deck)
      .loft([[-0.32, 0.066, 0.092, 0.056, 0.3], [-0.02, 0.066, 0.092, 0.056, 0.3], [0.06, 0.04, 0.072, 0.054, 0.3]], P.hull, 0, P.deck);
    tower(S, P, 0, 0.09, -0.15, 0.076, 0.1, 4, 0.024, 0.06); S.loft([[-0.29, 0.02, 0.142, 0.09, 0.4], [-0.24, 0.022, 0.148, 0.09, 0.4]], P.dark);
    for (const s of [-1, 1]) {
      for (let i = 0; i < 6; i++) S.loft([[-0.35 + i * 0.09, 0.012, 0.032, -0.036, 0.3], [-0.268 + i * 0.09, 0.012, 0.032, -0.036, 0.3]], i % 2 ? P.trim : P.dark, s * (0.13 - Math.max(0, i - 4) * 0.012));
      for (const z of [-0.28, -0.12, 0.04]) turret(S, P, s * 0.094, 0.07, z, 0.52, 2, 1, 0.055);
      greeble(S, P, s * 0.07, s * 0.09, 0.064, -0.34, 0.1, 12, 51 + s); S.box(0.003, 0.005, 0.3, s * 0.1255, 0.044, -0.14, P.gl2, true);
    }
    turret(S, P, 0, 0.056, 0.3, 1.35, 3); turret(S, P, 0, 0.082, 0.16, 1.45, 3); turret(S, P, 0, 0.1, -0.33, 1.1, 3, -1); turret(S, P, 0, 0.066, -0.4, 0.8, 3, -1, 0.06);
    engines(S, P, [-0.082, -0.028, 0.028, 0.082], -0.452, 0.027, 0, 0.018); engines(S, P, [-0.055, 0, 0.055], -0.448, 0.02, 0, -0.03);
  },
  // 적 전함: 망치머리 충각 · 층진 장갑 · 옆 포곽
  bat1(S, P) {
    S.loft([[-0.44, 0.1, 0.05, -0.05, 0.18], [-0.3, 0.128, 0.076, -0.07, 0.2], [0.14, 0.118, 0.074, -0.066, 0.2], [0.3, 0.11, 0.066, -0.05, 0.2]], P.dark, 0, P.deck)
      .loft([[0.27, 0.15, 0.05, -0.056, 0.25], [0.36, 0.17, 0.044, -0.056, 0.25], [0.46, 0.13, 0.016, -0.036, 0.25], [0.5, 0.1, 0.0, -0.016, 0.25]], P.hull).box(0.2, 0.006, 0.004, 0, 0.02, 0.462, P.acc, true);
    tower(S, P, 0, 0.074, -0.2, 0.09, 0.12, 3, 0.03, 0.05); S.loft([[-0.33, 0.034, 0.16, 0.06, 0.4], [-0.25, 0.028, 0.14, 0.06, 0.4]], P.trim).tube(0.02, 0.02, 0.07, 0, 0.15, -0.285, P.acc, 8, 1, 1, true);
    for (const s of [-1, 1]) {
      for (let i = 0; i < 4; i++) S.box(0.02, 0.1 - i * 0.006, 0.1, s * (0.142 - (i % 2) * 0.006), -0.004, -0.28 + i * 0.125, i % 2 ? P.trim : P.hull, false, [0, 0, s * 0.18]);
      for (const z of [0.25, 0.1, -0.05]) turret(S, P, s * 0.0896, 0.08, z, 1.15, 2);
      for (const z of [-0.2, 0.0]) { S.tube(0.008, 0.008, 0.1, s * 0.166, -0.012, z + 0.07, P.dark, 6).box(0.03, 0.03, 0.06, s * 0.154, -0.012, z, P.dark); }
      S.fin([[-0.46, 0.02], [-0.5, 0.12], [-0.4, 0.12], [-0.32, 0.04]], 0.012, s * 0.1, P.hull); greeble(S, P, s * 0.05, s * 0.12, 0.076, -0.4, -0.08, 16, 71 + s);
    }
    engines(S, P, [-0.07, 0, 0.07], -0.455, 0.034, 1); engines(S, P, [-0.035, 0.035], -0.45, 0.02, 1, -0.036);
  },
  // 순양함: 날씬한 선체 · 앞 갑판 수직 발사관 · 좌우 추진 포드
  cru0(S, P) {
    S.loft([[-0.42, 0.034, 0.032, -0.034, 0.3], [-0.3, 0.056, 0.04, -0.044, 0.3], [0.08, 0.05, 0.036, -0.044, 0.34], [0.3, 0.03, 0.026, -0.032, 0.38], [0.5, 0.005, 0.01, -0.008, 0.4]], P.hull, 0, P.deck).loft([[-0.28, 0.034, 0.056, 0.036, 0.3], [-0.03, 0.036, 0.056, 0.036, 0.3]], P.hull, 0, P.deck);
    tower(S, P, 0, 0.054, -0.11, 0.056, 0.09, 3, 0.02, 0.06); vls(S, P, 0, 0.037, 0.08, 4, 7); vls(S, P, 0, 0.057, -0.24, 4, 5);
    turret(S, P, 0, 0.034, 0.21, 0.85, 2); turret(S, P, 0, 0.042, -0.34, 0.8, 2, -1, 0.06);
    for (const s of [-1, 1]) {
      S.slab([[0.045, -0.12], [0.13, -0.2], [0.13, -0.32], [0.045, -0.3]], 0.018, -0.004, P.trim).loft([[-0.42, 0.024, 0.026, -0.03, 0.4], [-0.2, 0.028, 0.03, -0.034, 0.4], [-0.08, 0.01, 0.012, -0.016, 0.4]], P.hull, s * 0.15, P.dark).box(0.003, 0.005, 0.13, s * 0.1785, 0, -0.27, P.acc, true);
      S.box(0.003, 0.004, 0.2, s * 0.053, 0.018, -0.1, P.gl2, true); turret(S, P, s * 0.044, 0.046, -0.02, 0.42, 2, 1, 0.06); greeble(S, P, s * 0.036, s * 0.05, 0.04, -0.28, 0.0, 9, 91 + s);
    }
    engines(S, P, [-0.15, 0.15], -0.44, 0.026, 0, -0.002); engines(S, P, [0], -0.445, 0.026, 0);
  },
  // 적 순양함: 두 갈래 집게 선수 · 가운데 포문
  cru1(S, P) {
    S.loft([[-0.38, 0.056, 0.03, -0.034, 0.2], [-0.26, 0.066, 0.044, -0.044, 0.22], [0.1, 0.054, 0.046, -0.04, 0.22], [0.24, 0.042, 0.04, -0.03, 0.22]], P.dark, 0, P.deck).loft([[-0.24, 0.036, 0.062, 0.04, 0.3], [0.05, 0.034, 0.064, 0.04, 0.3]], P.hull);
    tower(S, P, 0, 0.048, -0.13, 0.054, 0.08, 2, 0.02, 0.05); S.tube(0.016, 0.016, 0.03, 0, 0.066, -0.04, P.acc, 8, 1, 1, true).tube(0.016, 0.02, 0.14, 0, 0.0, 0.3, P.hull, 8, 1, 1, false, true).tube(0.013, 0.013, 0.004, 0, 0, 0.33, P.acc, 8, 1, 1, true);
    for (const s of [-1, 1]) {
      S.loft([[-0.16, 0.02, 0.02, -0.024, 0.25], [0.12, 0.034, 0.026, -0.028, 0.25], [0.34, 0.022, 0.018, -0.02, 0.25], [0.48, 0.004, 0.004, -0.01, 0.25]], P.hull, s * 0.1).slab([[0.05, 0.12], [0.1, 0.08], [0.1, -0.08], [0.05, -0.06]], 0.02, 0, P.trim)
        .slab([[0.05, -0.12], [0.18, -0.28], [0.2, -0.42], [0.05, -0.34]], 0.014, 0, P.hull).box(0.004, 0.008, 0.2, s * 0.136, 0, 0.12, P.acc, true).fin([[-0.4, 0], [-0.45, 0.06], [-0.34, 0.05], [-0.28, 0]], 0.007, s * 0.17, P.trim); greeble(S, P, s * 0.036, s * 0.058, 0.044, -0.3, 0.06, 9, 111 + s);
    }
    turret(S, P, 0, 0.05, 0.18, 0.8, 2); turret(S, P, 0, 0.07, 0.02, 0.85, 2); turret(S, P, 0, 0.05, -0.25, 0.75, 2, -1, 0.06); engines(S, P, [-0.04, 0.04], -0.385, 0.03, 1);
  },
  // 구축함: 칼날 선체 · 주포 하나 · 옆구리 어뢰관 · 큰 엔진
  des0(S, P) {
    S.loft([[-0.4, 0.04, 0.034, -0.036, 0.3], [-0.24, 0.05, 0.036, -0.04, 0.32], [0.1, 0.034, 0.028, -0.036, 0.36], [0.5, 0.003, 0.012, -0.004, 0.4]], P.hull, 0, P.deck);
    tower(S, P, 0, 0.034, -0.08, 0.046, 0.1, 2, 0.022, 0.07); turret(S, P, 0, 0.034, 0.12, 0.9, 1, 1, 0.1); vls(S, P, 0, 0.036, -0.2, 3, 4, 0.014); S.loft([[-0.33, 0.016, 0.062, 0.03, 0.3], [-0.26, 0.016, 0.066, 0.03, 0.3]], P.dark);
    for (const s of [-1, 1]) {
      S.slab([[0.04, -0.16], [0.13, -0.32], [0.13, -0.4], [0.04, -0.34]], 0.012, -0.006, P.trim).fin([[-0.4, 0], [-0.43, 0.07], [-0.37, 0.07], [-0.3, 0]], 0.008, s * 0.125, P.hull).box(0.003, 0.004, 0.16, s * 0.046, 0.014, -0.12, P.gl2, true);
      for (const y of [0.004, -0.018]) S.tube(0.009, 0.009, 0.12, s * 0.05, y, 0.0, P.dark, 6); greeble(S, P, s * 0.026, s * 0.04, 0.036, -0.34, 0.02, 7, 131 + s);
    }
    engines(S, P, [-0.03, 0.03], -0.42, 0.03, 0);
  },
  // 적 구축함: 짧고 굵은 송곳니 · 세 갈래 꼬리날개
  des1(S, P) {
    S.loft([[-0.4, 0.05, 0.03, -0.034, 0.2], [-0.22, 0.062, 0.04, -0.044, 0.22], [0.14, 0.046, 0.036, -0.036, 0.22], [0.34, 0.026, 0.018, -0.026, 0.25], [0.5, 0.004, -0.012, -0.022, 0.25]], P.dark, 0, P.deck);
    tower(S, P, 0, 0.036, -0.12, 0.046, 0.08, 2, 0.017, 0.05); S.tube(0.012, 0.012, 0.03, 0, 0.05, 0.0, P.acc, 8, 1, 1, true).fin([[-0.42, 0.02], [-0.48, 0.13], [-0.4, 0.13], [-0.28, 0.03]], 0.01, 0, P.trim);
    for (const s of [-1, 1]) { S.loft([[-0.2, 0.012, 0.022, -0.026, 0.25], [0.12, 0.018, 0.02, -0.022, 0.25], [0.3, 0.004, 0.006, -0.012, 0.25]], P.hull, s * 0.066).slab([[0.05, -0.1], [0.17, -0.26], [0.2, -0.46], [0.15, -0.4], [0.05, -0.34]], 0.014, -0.004, P.hull).box(0.004, 0.008, 0.1, s * 0.172, 0, -0.33, P.acc, true); greeble(S, P, s * 0.03, s * 0.052, 0.04, -0.34, 0.04, 7, 151 + s); }
    turret(S, P, 0, 0.044, 0.1, 0.8, 2); turret(S, P, 0, 0.046, -0.21, 0.7, 2, -1, 0.05); engines(S, P, [-0.03, 0.03], -0.405, 0.026, 1);
  },
  // 항모: 각진 비행갑판 · 활주선 · 오른쪽 함교 · 옆과 뒤 격납고 입구 · 세워 둔 전투기
  car0(S, P) {
    S.loft([[-0.42, 0.09, 0.0, -0.075, 0.25], [-0.3, 0.11, 0.004, -0.085, 0.25], [0.2, 0.1, 0.004, -0.08, 0.3], [0.42, 0.05, 0.0, -0.05, 0.35], [0.48, 0.02, -0.004, -0.03, 0.4]], P.hull)
      .slab([[-0.17, -0.44], [0.15, -0.44], [0.15, 0.24], [0.11, 0.5], [-0.09, 0.5], [-0.11, 0.3], [-0.2, 0.1], [-0.2, -0.22]], 0.014, 0.014, P.deck, false).slab([[-0.176, -0.446], [0.156, -0.446], [0.156, 0.24], [0.115, 0.506], [-0.095, 0.506], [-0.116, 0.302], [-0.207, 0.1], [-0.207, -0.224]], 0.007, 0.004, P.dark, false);
    for (const x of [-0.03, 0.05]) for (let i = 0; i < (S.lod ? 7 : 3); i++) S.box(0.004, 0.002, 0.05, x, 0.0222, S.lod ? 0.0 + i * 0.07 : 0.05 + i * 0.16, P.gl2, true);
    S.box(0.004, 0.002, 0.52, -0.1, 0.0222, -0.12, P.acc, true, [0, 0.2, 0]).box(0.05, 0.003, 0.055, 0.122, 0.0225, 0.03, P.dark).box(0.05, 0.003, 0.055, 0.122, 0.0225, -0.34, P.dark);
    tower(S, P, 0.128, 0.02, -0.17, 0.042, 0.13, 4, 0.022, 0.06); tower(S, P, 0.128, 0.02, -0.07, 0.036, 0.045, 2, 0.02, 0.03);
    for (const s of [-1, 1]) for (const z of [-0.2, 0.06]) S.box(0.006, 0.03, 0.11, s * 0.107, -0.026, z, P.dark).box(0.003, 0.018, 0.09, s * 0.1105, -0.028, z, P.gl2, true);
    S.box(0.13, 0.03, 0.004, 0, -0.022, -0.424, P.gl2, true); for (const [x, z] of [[-0.14, -0.3], [-0.14, -0.22], [-0.14, -0.14], [0.115, 0.12], [0.115, 0.19]]) if (S.lod) S.slab([[x, z + 0.03], [x + 0.005, z + 0.006], [x + 0.02, z - 0.012], [x + 0.005, z - 0.018], [x - 0.005, z - 0.018], [x - 0.02, z - 0.012], [x - 0.005, z + 0.006]], 0.007, 0.026, P.hull, false);
    turret(S, P, -0.16, 0.012, 0.24, 0.5, 2); turret(S, P, 0.165, 0.0, 0.28, 0.5, 2); engines(S, P, [-0.066, 0, 0.066], -0.442, 0.03, 0, -0.055);
  },
  // 적 항모: 갈비뼈 격납고 · 붉은 발진구 · 두 갈래 갑판
  car1(S, P) {
    S.loft([[-0.43, 0.11, 0.03, -0.04, 0.2], [-0.3, 0.13, 0.04, -0.06, 0.2], [0.24, 0.12, 0.04, -0.056, 0.2], [0.4, 0.06, 0.02, -0.03, 0.25]], P.dark, 0, P.deck).box(0.005, 0.004, 0.56, -0.028, 0.041, -0.04, P.acc, true).box(0.005, 0.004, 0.56, 0.028, 0.041, -0.04, P.acc, true).box(0.046, 0.004, 0.56, 0, 0.0405, -0.04, P.dark);
    for (let i = 0; i < 6; i++) { const z = -0.32 + i * 0.105; for (const s of [-1, 1]) { S.fin([[z, -0.066], [z - 0.012, 0.056], [z + 0.03, 0.056], [z + 0.026, -0.066]], 0.03, s * 0.135, i % 2 ? P.trim : P.hull); if (i < 5) S.box(0.004, 0.026, 0.05, s * 0.131, -0.008, z + 0.065, P.gl2, true); } }
    tower(S, P, -0.12, 0.05, -0.2, 0.06, 0.12, 3, 0.028, 0.05); S.tube(0.02, 0.02, 0.04, 0, 0.06, 0.1, P.acc, 8, 1, 1, true).box(0.05, 0.02, 0.06, 0, 0.046, 0.1, P.hull);
    for (const s of [-1, 1]) { S.loft([[0.2, 0.034, 0.034, -0.04, 0.2], [0.36, 0.028, 0.026, -0.03, 0.2], [0.5, 0.006, 0.0, -0.014, 0.2]], P.hull, s * 0.094); turret(S, P, s * 0.12, 0.066, 0.1, 0.8, 2); turret(S, P, s * 0.12, 0.066, -0.1, 0.8, 2); greeble(S, P, s * 0.035, s * 0.1, 0.041, -0.38, -0.2, 9, 171 + s); }
    engines(S, P, [-0.09, -0.03, 0.03, 0.09], -0.435, 0.026, 1);
  },
  // 전투기 (수백 기: 부품을 아낀다)
  fi0(S, P) {
    S.loft([[-0.42, 0.05, 0.036, -0.04, 0.4], [0.05, 0.05, 0.04, -0.04, 0.4], [0.5, 0.008, 0.004, -0.012, 0.4]], P.hull).loft([[-0.1, 0.018, 0.068, 0.03, 0.5], [0.06, 0.022, 0.074, 0.03, 0.5], [0.24, 0.008, 0.034, 0.02, 0.5]], 0x18242e)
      .slab([[0.045, 0.14], [0.33, -0.26], [0.33, -0.36], [0.045, -0.32]], 0.014, -0.004, P.deck);
    for (const s of [-1, 1]) S.box(0.044, 0.05, 0.3, s * 0.07, -0.006, -0.14, P.dark).fin([[-0.4, 0.02], [-0.5, 0.15], [-0.4, 0.15], [-0.24, 0.02]], 0.01, s * 0.075, P.trim).box(0.01, 0.01, 0.22, s * 0.32, -0.004, -0.24, P.dark).tube(0.026, 0.026, 0.012, s * 0.055, 0, -0.43, P.acc, 6, 1, 1, true);
  },
  fi1(S, P) {
    S.loft([[-0.4, 0.05, 0.034, -0.04, 0.2], [0.0, 0.066, 0.044, -0.044, 0.25], [0.34, 0.03, 0.012, -0.024, 0.25]], P.dark).slab([[0.05, 0.1], [0.17, 0.2], [0.15, 0.5], [0.24, 0.12], [0.32, -0.3], [0.2, -0.24], [0.05, -0.34]], 0.018, 0, P.hull).box(0.05, 0.014, 0.05, 0, 0.034, 0.12, P.acc, true, [0.3, 0, 0]);
    S.fin([[-0.36, 0.03], [-0.5, 0.17], [-0.36, 0.13], [-0.1, 0.03]], 0.012, 0, P.trim); for (const s of [-1, 1]) S.tube(0.028, 0.028, 0.012, s * 0.03, 0, -0.41, P.acc, 5, 1, 1, true);
  },
  // 정거장: 회전 고리 모듈 · 태양판 · 정박 팔
  sta0(S, P) {
    S.loft([[-0.46, 0.08, 0.08, -0.08, 0.55], [-0.3, 0.1, 0.1, -0.1, 0.55], [0.36, 0.1, 0.1, -0.1, 0.55], [0.56, 0.06, 0.06, -0.06, 0.55]], P.hull).ball(0.06, 0, 0, 0.6, 1, 1, 1, P.dark).tube(0.05, 0.05, 0.02, 0, 0, 0.655, P.gl2, 12, 1, 1, true).tube(0.12, 0.12, 0.06, 0, 0, 0.18, P.deck, 14).tube(0.12, 0.12, 0.06, 0, 0, -0.16, P.trim, 14).tube(0.11, 0.11, 0.04, 0, 0, -0.46, P.dark, 12);
    const n = S.lod ? 20 : 10; for (let i = 0; i < n; i++) { const a = (i / n) * PI * 2, c = Math.cos(a), s = Math.sin(a), rot = [0, 0, a]; S.box(0.05, (PI * 2 * 0.36) / n * 1.02, i % 5 ? 0.09 : 0.12, c * 0.36, s * 0.36, 0, i % 5 ? P.hull : P.dark, false, rot); S.box(0.004, 0.05, 0.012, c * 0.387, s * 0.387, 0.02, P.gl2, true, rot); if (!(i % 5)) S.box(0.26, 0.026, 0.03, c * 0.22, s * 0.22, 0, P.dark, false, rot); }
    for (const s of [-1, 1]) { S.box(0.5, 0.014, 0.014, s * 0.32, 0, -0.3, P.dark); for (let i = 0; i < 4; i++) S.box(0.1, 0.004, 0.2, s * (0.18 + i * 0.112), 0.004, -0.3, 0x2a3c5e); S.box(0.012, 0.02, 0.24, s * 0.14, 0, 0.42, P.trim).box(0.03, 0.03, 0.05, s * 0.14, 0, 0.55, P.dark); greeble(S, P, s * 0.03, s * 0.05, 0.1, -0.28, 0.34, 14, 191 + s); }
    for (const z of [0.3, 0.0, -0.3]) turret(S, P, 0, 0.12, z, 1.4, 2);
  },
  // 적 요새: 겹겹 장갑 덩어리 · 뿔 고리
  sta1(S, P) {
    S.loft([[-0.48, 0.15, 0.13, -0.15, 0.25], [-0.36, 0.13, 0.1, -0.12, 0.25], [0.4, 0.12, 0.1, -0.12, 0.25], [0.56, 0.08, 0.08, -0.08, 0.3], [0.74, 0.012, 0.012, -0.012, 0.3]], P.dark, 0, P.deck).loft([[-0.24, 0.06, 0.16, -0.18, 0.3], [0.22, 0.06, 0.15, -0.17, 0.3]], P.hull).tube(0.04, 0.04, 0.05, 0, 0.1, 0.55, P.acc, 8, 1, 1, true);
    for (let i = 0; i < 12; i++) { const a = (i / 12) * PI * 2 + 0.13, c = Math.cos(a), s = Math.sin(a), rot = [0, 0, a]; S.box(0.09, 0.172, i % 2 ? 0.16 : 0.11, c * 0.33, s * 0.33, 0, i % 3 ? P.dark : P.trim, false, rot); if (i % 2) { const g = new THREE.ConeGeometry(0.04, 0.24, 5); g.translate(0, 0.12, 0); g.rotateZ(a - PI / 2); g.translate(c * 0.35, s * 0.35, 0); S._a(g, P.hull); } else S.box(0.2, 0.04, 0.05, c * 0.2, s * 0.2, 0, P.hull, false, rot).box(0.004, 0.09, 0.02, c * 0.377, s * 0.377, 0, P.acc, true, rot); }
    for (const s of [-1, 1]) { S.slab([[0.1, 0.2], [0.3, 0.06], [0.52, -0.2], [0.5, -0.34], [0.1, -0.4]], 0.03, 0, P.hull).box(0.2, 0.008, 0.006, s * 0.3, 0.018, -0.1, P.acc, true); for (const z of [0.15, -0.15]) turret(S, P, s * 0.1, 0.11, z, 1.1, 2); greeble(S, P, s * 0.07, s * 0.1, 0.102, -0.34, 0.36, 14, 211 + s); }
    for (const z of [0.45, 0.3, 0, -0.3]) turret(S, P, 0, z === 0 ? 0.165 : 0.112, z, 1.2, 2); tower(S, P, 0, 0.12, -0.42, 0.12, 0.1, 3, 0.035, 0.08); engines(S, P, [-0.09, 0, 0.09], -0.5, 0.04, 1);
  },
};
Object.assign(SHIPS, shipParts({ engines, turret, greeble, tower, vls }));   // 새 외관이 위의 같은 이름을 덮어쓴다
export const shipHull = () => {
  const m = rustMat(plateMat(battleHull()), 1, 0.62, 0.8), prev = m.onBeforeCompile, key = m.customProgramCacheKey.call(m);
  m.onBeforeCompile = function (sh, r) { prev.call(this, sh, r); sh.fragmentShader = sh.fragmentShader.replaceAll("uRust.y", "( uRust.y * ( vColor.b > vColor.r * 1.02 ? 0.1 : 0.8 ) )")
    .replace("base *= 0.72 + 0.5 * r2.g;", "float cl = vColor.b > vColor.r * 1.02 ? 1.0 : 0.35; base *= mix( 0.72 + 0.5 * r2.g, 1.12, cl * 0.85 );").replace("run ) * 0.75 )", "run ) * 0.75 * ( 1.0 - cl * 0.85 ) )"); };   // 푸른 기가 도는 아군 도장은 녹이 덜 슨다
  m.customProgramCacheKey = () => key + "|side"; return m;
};
// k 뒤에 모양 글자를 붙일 수 있다 (bat|b)
// ── 휴마 연합 다섯 나라 함대의 생김새 (우리 함대 여섯은 기본 모양) ── 색(p) · 몸통 비율(w: 가로, 세로) · 나라마다 덧붙이는 구조물(f). h 선체 반폭, t 갑판 높이
const NHW = { flag: [0.13, 0.07], bat: [0.13, 0.064], cru: [0.09, 0.05], des: [0.066, 0.04], car: [0.15, 0.058] };
const NATS = {
  // 한울 공화국: 방어막을 닮은 둥근 등판과 뿔 달린 뱃머리. 흰 선체 · 하늘색 · 밀밭의 금빛
  pole: { p: { hull: 0xbcc4ce, dark: 0x232c44, trim: 0xc79a3c, acc: 0x58a8ff, deck: 0x3563a8 }, w: [1.04, 1], f(S, P, k, h, t) {
    if (k !== "car") { S.ball(1, 0, t * 0.5, -0.02, h * 0.92, t * 1.15, 0.2, P.deck); for (let i = 0; i < 5; i++) { const z = -0.15 + i * 0.065, q = Math.sqrt(1 - ((z + 0.02) / 0.2) ** 2); for (const s of [-1, 0, 1]) S.tube(0, 0.006, 0.03, s * h * 0.45 * q, t * (0.5 + 1.15 * q * (s ? 0.86 : 1)) + 0.012, z, P.trim, 5); } }
    S.fin([[0.36, t * 0.3], [0.52, t * 1.9], [0.58, t * 2.0], [0.55, t * 1.1], [0.5, -t * 0.4]], 0.03, 0, P.trim); for (const s of [-1, 1]) S.tube(0.001, 0.008, 0.09, s * 0.026, t * 1.95, 0.56, P.hull, 6);
  } },
  // 남도 군도 왕국: 넓은 삼각 날개와 날개 끝 발진관. 산호초의 청록과 흰 모래
  hive: { p: { hull: 0x2f8f80, dark: 0x173a3c, trim: 0xd8d2bc, acc: 0x7affd8, deck: 0xd07a5c }, w: [1.06, 0.95], f(S, P, k, h, t) {
    S.slab([[h * 0.7, -0.4], [h * 2.3, -0.36], [h * 2.35, -0.22], [h * 0.75, 0.14]], 0.014, 0.008, P.hull).slab([[h * 1.2, -0.36], [h * 1.5, -0.36], [h * 1.5, -0.12], [h * 1.2, -0.04]], 0.016, 0.01, P.trim);
    for (const s of [-1, 1]) { S.tube(0.017, 0.02, 0.22, s * h * 2.3, 0, -0.26, P.dark, 8).tube(0.011, 0.011, 0.006, s * h * 2.3, 0, -0.147, P.acc, 8, 1, 1, true).fin([[-0.42, 0], [-0.46, 0.1], [-0.38, 0.1], [-0.28, 0]], 0.01, s * h * 1.5, P.trim); }
  } },
  // 적사 자치령: 두꺼운 옆 장갑과 쐐기 앞판. 사암의 황토빛과 협곡 강의 청록 띠
  rock: { p: { hull: 0xa86a42, dark: 0x3a2620, trim: 0x2f8a88, acc: 0xffe6a0, deck: 0x6e4a38 }, w: [1.18, 1.08], f(S, P, k, h, t) {
    for (const s of [-1, 1]) { for (let i = 0; i < 4; i++) S.box(0.03, t * 1.9, 0.13, s * (h * 1.24), -0.004, -0.31 + i * 0.145, i % 2 ? P.dark : P.hull, false, [0, 0, s * 0.12]); S.box(0.006, 0.01, 0.54, s * (h * 1.24 + 0.018), t * 0.5, -0.09, P.trim); }
    S.loft([[0.24, h * 0.95, t * 0.7, -t * 0.8, 0.3], [0.34, h * 0.8, t * 0.62, -t * 0.75, 0.3], [0.46, h * 0.42, t * 0.35, -t * 0.55, 0.3], [0.53, h * 0.12, 0, -t * 0.4, 0.3]], P.hull).box(h * 1.5, 0.008, 0.014, 0, t * 0.68, 0.32, P.trim);
  } },
  // 해림 해양국: 뱃머리 밖으로 뻗은 긴 포와 높은 돛대. 짙은 바다색에 등대의 붉은 띠
  hawk: { p: { hull: 0x3f5280, dark: 0x1a2236, trim: 0xb83a40, acc: 0xbfe0ff, deck: 0xb4b9c1 }, w: [0.96, 1.05], f(S, P, k, h, t) {
    for (const s of [-1, 1]) S.tube(0.009, 0.014, 0.56, s * h * 0.62, t * 0.95, 0.34, P.dark, 8).tube(0.014, 0.014, 0.03, s * h * 0.62, t * 0.95, 0.61, P.deck, 8).box(0.036, 0.034, 0.12, s * h * 0.62, t * 0.9, 0.04, P.hull);
    S.box(0.012, 0.2, 0.018, 0, t + 0.1, -0.1, P.dark).box(h * 1.4, 0.006, 0.008, 0, t + 0.15, -0.1, P.trim).box(h * 0.9, 0.006, 0.008, 0, t + 0.185, -0.1, P.trim).box(h * 1.9, 0.004, 0.02, 0, t * 0.98, 0.2, P.trim);
  } },
  // 북설 연방: 초승달 날개와 등줄기의 얼음 볏, 뒤쪽 레이더 접시. 눈빛 선체와 빙하의 푸른색
  fog: { p: { hull: 0xb4c4d2, dark: 0x3c5068, trim: 0x5a9cc8, acc: 0xc8f0ff, deck: 0x7cb8d8 }, w: [0.9, 0.9], f(S, P, k, h, t) {
    S.slab([[h * 0.6, 0.12], [h * 1.5, 0.04], [h * 2.1, -0.16], [h * 2.2, -0.42], [h * 1.75, -0.2], [h * 1.2, -0.1], [h * 0.6, -0.1]], 0.012, 0.004, P.trim);
    for (let i = 0; i < 5; i++) { const z = -0.34 + i * 0.1, a = 0.11 - Math.abs(i - 2) * 0.02; S.fin([[z, t * 0.8], [z - 0.05, t + a], [z + 0.012, t + a * 0.8], [z + 0.05, t * 0.8]], 0.008, 0, P.deck); }
    if (k !== "car") S.tube(0.008, 0.008, 0.05, 0, t + 0.03, -0.4, P.dark, 6).tube(0.05, 0.012, 0.022, 0, t + 0.07, -0.38, P.hull, 14);
  } },
};
const natOf = (B) => (B && B.spec.nat) || "";   // 상대가 휴마 연합의 나라일 때 그 나라의 배 모양
// 상대 함선 모양을 그 나라 것으로 바꿔 끼운다. L = { 함급: { im, gm, dm } }
function natSwap(L, nat, lod) { for (const kk in L) { const o = L[kk], k = kk.replace("_", ""); if (!NHW[k.split("|")[0]]) continue; const g = hullGeo(k, 1, lod(kk), nat), put = (im, q) => { if (!im || !q) return; if (o.dm) q.setAttribute("aDmg", o.dm); im.geometry.dispose(); im.geometry = q; }; put(o.im, g.hull); put(o.gm, g.glow); } }
export function hullGeo(k, e, lod = 1, nat = "") {
  const [q, v = ""] = k.split("|"), S = new Parts(lod), N = NATS[nat], P = N ? { ...PAL[0], ...N.p } : PAL[e]; SHIPS[N ? q + 0 : q + e + v](S, P);
  // 배마다 고정된 회색·푸른색을 나라 색으로 옮긴다: 짙은 빛깔 → 띠, 어두운 곳 → 그늘, 나머지 → 선체(밝기 차이는 남긴다)
  if (N) S.hc = S.hc.map((c) => { if (Object.values(N.p).includes(c)) return c; const o = _c.set(c).getHSL({}), L = o.l; return o.s > 0.24 && L < 0.62 ? N.p.trim : L < 0.2 ? N.p.dark : L < 0.42 ? N.p.deck : _c.set(N.p.hull).multiplyScalar(clamp(0.55 + L * 0.75, 0.7, 1.2)).getHex(); });
  if (N && NHW[q]) { for (const g of S.h.concat(S.g)) g.scale(N.w[0], N.w[1], 1); N.f(S, P, q, NHW[q][0] * N.w[0], NHW[q][1] * N.w[1]); } return S.done();
}
// 장갑판 이음새 · 판마다 다른 빛깔 · 옆면 창 불빛 (선체 좌표로 그려 텍스처가 필요 없다). 멀어서 선이 화소보다 가늘어지면 서서히 사라진다 (아른거림 없음)
const PLATE = /* glsl */ `
  float plWin = 0.0, plV = 0.5, plFar = 0.0, plVent = 0.0; vec2 plB = vec2( 0.0 ), plPu = vec2( 0.0 );
  {
    vec3 an = abs( normalize( vPlN ) ); vec2 pu = an.y > max( an.x, an.z ) ? vPlP.zx : an.x > an.z ? vPlP.zy : vPlP.xy;
    vec2 fw = max( fwidth( pu ), vec2( 1e-6 ) ); float px = max( fw.x, fw.y );
    float row = floor( pu.y / 0.031 ), rh = fract( sin( row * 57.31 ) * 917.7 ); vec2 g = vec2( pu.x / ( 0.075 + 0.11 * rh ) + rh * 7.0, pu.y / 0.031 ); vec2 id = floor( g ), f = fract( g );
    plV = fract( sin( dot( id, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 );
    if ( plV > 0.74 ) { vec2 g2 = g * vec2( 2.0, 2.0 ); f = fract( g2 ); vec2 i2 = floor( g2 ); plV = fract( sin( dot( i2, vec2( 39.35, 11.135 ) ) ) * 24634.634 ); g = g2; }
    vec2 e = min( f, 1.0 - f ) / max( abs( fw / vec2( 0.075 + 0.11 * rh, 0.031 ) ), vec2( 1e-5 ) ); float far = clamp( 0.0032 / px, 0.0, 1.0 );
    float seam = ( 1.0 - smoothstep( 0.3, 1.1, min( e.x, e.y ) ) ) * far;
    diffuseColor.rgb *= ( 1.0 - 0.42 * seam ) * mix( 1.0, 0.91 + 0.18 * plV, 0.35 + 0.65 * far );
    // 판 모서리의 깎인 면 · 판마다 조금씩 다른 기울기 · 환기 격자 · 잔 이음새 · 흘러내린 때 (법선은 아래 PLATE_N 이 기울인다)
    plFar = far; plPu = pu; vec2 bv = smoothstep( vec2( 0.13, 0.2 ), vec2( 0.03, 0.05 ), min( f, 1.0 - f ) ) * sign( f - 0.5 ); plB = bv * 0.55 + ( vec2( fract( plV * 7.31 ), fract( plV * 13.7 ) ) - 0.5 ) * 0.2;
    float nr = clamp( 0.0011 / px - 0.25, 0.0, 1.0 ); vec2 g4 = fract( g * vec2( 3.0, 4.0 ) + plV * 5.0 ), e4 = min( g4, 1.0 - g4 ); float hp = fract( plV * 91.7 );
    if ( hp > 0.55 ) diffuseColor.rgb *= 1.0 - 0.3 * nr * ( 1.0 - smoothstep( 0.03, 0.09, min( e4.x, e4.y ) ) );
    if ( hp < 0.16 ) { vec2 c = abs( f - 0.5 ); plVent = step( c.x, 0.36 ) * step( c.y, 0.3 ); float sl = abs( fract( f.x * 9.0 ) - 0.5 ); diffuseColor.rgb *= 1.0 - plVent * ( 0.3 + 0.35 * nr * smoothstep( 0.32, 0.18, sl ) ); plB += vec2( ( fract( f.x * 9.0 ) - 0.5 ) * 1.2 * nr, 0.0 ) * plVent; }
    else if ( hp > 0.93 ) diffuseColor.rgb *= mix( 1.0, 1.18, far );
    else if ( hp > 0.88 && vColor.r >= vColor.b ) diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * vec3( 1.35, 0.72, 0.5 ), far * 0.8 );
    float dr = fract( sin( floor( pu.x / 0.0042 ) * 91.3 + id.y * 17.0 ) * 4371.3 ); diffuseColor.rgb *= 1.0 - 0.12 * nr * step( 0.72, dr ) * smoothstep( 0.0, 1.0, f.y ) * step( 0.5, an.x );
    vec2 w = pu / vec2( 0.0062, 0.0115 ), wi = floor( w ), wf = abs( fract( w ) - 0.5 ); float wr = fract( sin( dot( wi, vec2( 7.13, 157.31 ) ) ) * 9631.17 ), wl = fract( sin( wi.y * 41.7 + floor( wi.x / 9.0 ) * 17.3 ) * 731.3 );
    plWin = step( 0.74, wl ) * step( 0.35, wr ) * step( 0.6, an.x ) * ( 1.0 - smoothstep( 0.2, 0.3, wf.x ) ) * ( 1.0 - smoothstep( 0.1, 0.16, wf.y ) ) * clamp( 0.0024 / px - 0.35, 0.0, 1.0 );
  }`;
const PLATE_N = /* glsl */ `
  { vec3 q0 = dFdx( - vViewPosition ), q1 = dFdy( - vViewPosition ); vec2 s0 = dFdx( plPu ), s1 = dFdy( plPu ); float dt = s0.x * s1.y - s1.x * s0.y;
    if ( abs( dt ) > 1e-14 && max( length( s0 ), length( s1 ) ) < 0.02 ) { vec3 T = normalize( q0 * s1.y - q1 * s0.y ) * sign( dt ), Bi = normalize( q1 * s0.x - q0 * s1.x ) * sign( dt ); normal = normalize( normal + ( T * plB.x + Bi * plB.y ) * plFar ); } }`;
function plateMat(m) {
  const prev = m.onBeforeCompile, key0 = m.customProgramCacheKey ? m.customProgramCacheKey.call(m) : "";
  m.onBeforeCompile = function (sh, r) {
    if (prev) prev.call(this, sh, r);
    sh.vertexShader = "varying vec3 vPlP; varying vec3 vPlN;\n" + sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n  vPlP = position; vPlN = normal;");
    sh.fragmentShader = "varying vec3 vPlP; varying vec3 vPlN;\n" + sh.fragmentShader.replace("#include <color_fragment>", "#include <color_fragment>\n" + PLATE)
      .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\n" + PLATE_N)
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\n  roughnessFactor = clamp( roughnessFactor + ( plV - 0.5 ) * 0.42, 0.05, 1.0 );")
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n  totalEmissiveRadiance += vec3( 1.0, 0.72, 0.4 ) * plWin * 0.9;");
  };
  m.customProgramCacheKey = () => key0 + "|plate2"; return m;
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

const CUTZ = -0.02, XSEC = { flag: [0.075, 0.034], bat: [0.095, 0.05], cru: [0.055, 0.034], car: [0.13, 0.036] };
// 도형을 z = c 평면에서 잘라 한쪽(sd > 0: 앞)만 남긴다
export function cutZ(g0, sd, c) {
  const g = g0.index ? g0.toNonIndexed() : g0, N = Object.keys(g.attributes), A = N.map((n) => g.attributes[n]), O = N.map(() => []), P = g.attributes.position, d = (i) => (P.getZ(i) - c + 0.012 * Math.sin(P.getX(i) * 160 + P.getY(i) * 230)) * sd;
  const put = (a, b, t) => A.forEach((q, k) => { const z = q.itemSize; for (let j = 0; j < z; j++) { const u = q.array[a * z + j]; O[k].push(u + (q.array[b * z + j] - u) * t); } });
  for (let i = 0; i < P.count; i += 3) {
    const v = [i, i + 1, i + 2], D = v.map(d), poly = []; if (D.every((x) => x < 0)) continue;
    for (let j = 0; j < 3; j++) { const a = j, b = (j + 1) % 3; if (D[a] >= 0) poly.push([v[a], v[a], 0]); if (D[a] >= 0 !== D[b] >= 0) poly.push([v[a], v[b], D[a] / (D[a] - D[b])]); }
    for (let j = 1; j + 1 < poly.length; j++) for (const q of [poly[0], poly[j], poly[j + 1]]) put(...q);
  }
  const o = new THREE.BufferGeometry(); N.forEach((n, k) => o.setAttribute(n, new THREE.Float32BufferAttribute(O[k], A[k].itemSize, false))); return o;
}
const HK = ["flag", "bat", "cru", "des", "car", "sta", "fi"], HKA = [0, 1].map((e) => { const L = HK.slice(0, 6).flatMap((k) => (LOOKS_N[k + e] || [""]).map((v) => (v ? k + "|" + v : k))); return [...L, ...L.map((k) => k + "_"), "fi"]; });   // 뒤에 _ : 먼 함선용 간단한 모델
// 행성별 암석 · 파편대: [개수 배율, 빛깔, 크기, 납작함]
const RK = [[1.1, 0x6b6560, 1, 0.8], [0.5, 0x8a6a40, 0.9, 0.8], [0.5, 0x8c93a0, 0.7, 0.8], [1.3, 0x8a5a3c, 1.2, 0.8], [1.0, 0x6a5a4e, 1, 0.8], [1.4, 0xcfd8e4, 0.9, 0.7], [1.0, 0x9ab8e0, 0.9, 0.7]];
const ZAX = new V3(0, 0, 1), BD = 6;   // 함교 도형을 카메라 앞 BD 에 둔다 (near 보다 멀리)

export class SpaceBattle {
  constructor(renderer, q = "med", host = null) {
    this.r = renderer; this.q = QN[q] ? q : "med"; this.Q = QN[this.q === "med" && host && phoneLite() ? "phone" : this.q]; this.lodD = this.Q === QN.phone || this.q === "low" ? 3.2 : 5; this.host = host;
    if (host) { this.scene = host.root; this.camera = host.camera; } else { this.scene = new THREE.Scene(); this.scene.background = new THREE.Color(0x02040a); this.camera = new THREE.PerspectiveCamera(64, 2, 3, 130000); this.scene.add(this.camera); }
    const sc = this.scene;
    this.sunV = new V3(-0.55, 0.3, -0.75).normalize(); this.t = 0; this.W = 1; this.H = 1; this.B = null; this.me = null;
    if (!host) { this.sun = new THREE.DirectionalLight(0xffffff, 2.8); sc.add(this.sun); sc.add(this.sun.target); this.hemi = new THREE.HemisphereLight(0xbfd4ff, 0x30384c, 1.1); sc.add(this.hemi); }
    this.mats = {
      hull: holeMat(shipHull()),
      glow: holeMat(new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true, fog: false }), true),
      guts: new THREE.MeshStandardMaterial({ color: 0x1c1917, metalness: 0.4, roughness: 0.8 }),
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
  // ── 부위 파괴 ──
  _len(s) { return FW.CL[s.k].len * (this.host ? this.host.sz || 1 : 1); }
  _rot(s) { return _q2.setFromEuler(_e.set(-(s.pit + (s.lp || 0)), s.yaw, (s.rol || 0) + (s.lr || 0), "YXZ")); }
  _at(s, x, y, z, o) { return o.set(x, y, z).multiplyScalar(this._len(s)).applyQuaternion(this._rot(s)).add(_v3.set(s.x, s.y, s.z)); }
  // 맞은 자리(선체 좌표)에 구멍을 낸다. 가까운 구멍이 있으면 넓힌다
  hole(s, x, y, z, r, heat = 1) {
    const D = s.dmg || (s.dmg = []); let h = null; for (const q of D) if (Math.hypot(q.x - x, q.y - y, q.z - z) < q.r + r * 0.4) { h = q; break; }
    if (h) { h.r = Math.min(0.1, h.r + r * 0.35); h.hot = Math.max(h.hot, heat); } else { if (D.length >= HN) return null; h = { x, y, z, r, hot: heat, i: D.length }; D.push(h); }
    setHole(s.id, h.i, h.x, h.y, h.z, h.r, h.hot); return h;
  }
  // 부위가 부서졌다: 구멍 · 떨어져 나가는 부품 · 불꽃 · 배가 그쪽으로 기운다
  partBreak(s, kind, x, y, z) {
    const L = this._len(s), R = { tur: 0.034, eng: 0.05, gen: 0.05, brg: 0.056, pl: 0.03, mod: 0.06 }[kind] || 0.03, small = s.k === "des" || s.k === "cru" ? 0.85 : 1; this.hole(s, x, y, z, R * small, 1);
    this._at(s, x, y, z, _v); const px = _v.x, py = _v.y, pz = _v.z, ck = kind === "mod" ? "brg" : kind, n = new V3(x * 2.2, kind === "eng" ? 0.1 : 0.5, kind === "eng" ? -1 : 0).normalize().applyQuaternion(this._rot(s)), v = L * 0.075;
    this.boom(px, py, pz, L * (kind === "brg" || kind === "gen" ? 0.13 : 0.09), 0.8); this.debris(px, py, pz, kind === "pl" ? 5 : 11, L * 0.012, L * 0.16);
    if (kind !== "pl" && !(kind === "gen" && Math.random() < 0.3)) this.chks.push({ k: ck + s.side, x: px, y: py, z: pz, vx: n.x * v + (Math.random() - 0.5) * v * 0.6, vy: n.y * v + (Math.random() - 0.5) * v * 0.5, vz: n.z * v + (Math.random() - 0.5) * v * 0.6, r: [-(s.pit || 0), s.yaw, s.rol || 0], w: [(Math.random() - 0.5) * 1.6, (Math.random() - 0.5) * 1.2, (Math.random() - 0.5) * 1.8], L: L * 0.75, t: 0, T: 15 });
    for (let i = 0; i < (kind === "pl" ? 1 : 3); i++) this.chks.push({ k: "pl" + s.side, x: px, y: py, z: pz, vx: n.x * v * 1.4 + (Math.random() - 0.5) * v * 1.6, vy: n.y * v * 1.2 + (Math.random() - 0.5) * v * 1.4, vz: n.z * v * 1.4 + (Math.random() - 0.5) * v * 1.6, r: [Math.random() * 6, Math.random() * 6, 0], w: [Math.random() * 3 - 1.5, Math.random() * 3 - 1.5, Math.random() * 2 - 1], L: L * (0.35 + Math.random() * 0.45), t: 0, T: 11 });
    while (this.chks.length > 70) this.chks.shift();
    if (kind !== "tur" && kind !== "pl") for (let i = 0; i < 3; i++) this.later.push({ t: 0.5 + i * 0.55, x: px + (Math.random() - 0.5) * L * 0.08, y: py + (Math.random() - 0.5) * L * 0.03, z: pz + (Math.random() - 0.5) * L * 0.1, size: L * (0.05 + Math.random() * 0.04) });   // 안에서 이어지는 폭발
    const sg = x > 0.008 ? 1 : x < -0.008 ? -1 : (s.id & 1 ? 1 : -1), big = s.k === "des" ? 1.6 : s.k === "cru" ? 1.25 : 1; s.lm = s.lm || { r: 0, p: 0, vr: 0, vp: 0 };
    if (kind === "eng") { s.lm.r = clamp(s.lm.r - sg * 0.11 * big, -0.42, 0.42); s.lm.vp -= 0.05 * big; } else if (kind === "brg") { s.lm.p -= 0.09; s.lm.vr += sg * 0.12; } else if (kind === "gen") { s.lm.vr += sg * 0.2 * big; s.lm.vp += 0.05; } else s.lm.vr += sg * (kind === "tur" ? 0.13 : 0.05) * big;
  }
  // 역할 장비: 갑판 위에 얹는다. 부서지면 사라진다
  modSpot(s) { if (s.modP) return s.modP; const k = this._key(s) + s.side, C = this.modC || (this.modC = {}); const nt = s.side ? this.nat || "" : ""; if (!C[k]) C[k] = hullGeo(this._key(s), s.side, 1, nt).hull; const p = HULLMOD[s.rl] ? [0, 0, MODZ[s.rl]] : shipSpot("m" + k + nt, C[k], "tur", [0, 0.05, MODZ[s.rl]]); return (s.modP = [HULLMOD[s.rl] ? 0 : p[0] * 0.2, p[1], p[2]]); }
  _mod(s, x, y, z, L) {
    if (!s.rl || !s.wp || s.wp.mod <= 0) return; const p = this.modSpot(s);
    for (const r of ["", "r"]) {
      const M = this.mdl[r + s.rl + s.side]; if (!M) continue; const n = M[0].count; if (n >= 10) continue;
      _v2.set(p[0], p[1], p[2]).multiplyScalar(L).applyQuaternion(_q).add(_v3.set(x, y, z)); _q3.copy(_q); if (r) _q3.multiply(_q4.setFromAxisAngle(_v3.set(0, 1, 0), this.t * 0.7 + s.id));
      _m2.compose(_v2, _q3, _s2.setScalar(L)); for (const im of M) if (im) { im.count = n + 1; im.setMatrixAt(n, _m2); im.setColorAt(n, im === M[0] ? (s.side ? _c.setScalar(0.95) : _c.setRGB(0.98, 1.16, 1.34)) : _c.setScalar(0.8)); }
    }
  }
  // 역할의 손길: 방패함 → 감싼 배, 수리함 → 고치는 배로 옅은 줄 (천천히 켜지고 꺼진다)
  _links(dt, nb, cp) {
    const S = this.B.S, F = this.lnk || (this.lnk = new Map()), now = new Set();
    for (const s of S) { if (s.dead || s.warp > 0) continue; if (s.covBy >= 0) now.add(s.covBy + "," + s.id); if (s.rl === "rep" && s.fixT >= 0 && s.wp.mod > 0) now.add(s.id + "," + s.fixT + ",f"); }
    for (const k of now) if (!F.has(k) && F.size < 24) F.set(k, 0);
    for (const [k, v0] of F) {
      const v = clamp(v0 + (now.has(k) ? dt : -dt) / 0.9, 0, 1), [a, b, f] = k.split(","), A = S[a], C = S[b]; if (v <= 0 || !A || !C || C.dead && v < 0.05) { F.delete(k); continue; } F.set(k, v); if (nb >= 78) continue;
      this._at(A, 0, 0.05, 0, _v); const p = _v.clone(); this._at(C, 0, 0.04, 0, _v); const q = _v.clone(), d = _v3.copy(p).add(q).multiplyScalar(0.5).distanceTo(cp), w = Math.max(6, d * 0.0022);
      this._seg(this.beamO, nb, p, q, w * 2.2, f ? 0xffd080 : SIDE[A.side], v * 0.1); this._seg(this.beamI, nb, p, q, w * 0.35, f ? 0xffe0a8 : SIDE[A.side], v * 0.3); nb++;
      if (f && Math.random() < dt * 4) this.spr(0, q.x + (Math.random() - 0.5) * A.r * 0.5, q.y + (Math.random() - 0.5) * 20, q.z + (Math.random() - 0.5) * A.r * 0.5, 0, 0, 0, 0.9, 6, 20, 0xffc060, 0.5);
    }
    return nb;
  }
  // 다친 배의 자세: 용수철처럼 휘청이다가 기운 채로 남는다
  _limp(s, dt) { const m = s.lm; if (!m) return; m.vr += ((m.r - (s.lr || 0)) * 1.6 - m.vr * 1.1) * dt; m.vp += ((m.p - (s.lp || 0)) * 1.6 - m.vp * 1.1) * dt; s.lr = (s.lr || 0) + m.vr * dt; s.lp = (s.lp || 0) + m.vp * dt; }
  _scars(s, x, y, z, L, dt, cd) {
    for (const h of s.dmg) {
      if (h.hot > 0) { const o = h.hot; h.hot = Math.max(0, h.hot - dt / 14); if (((o * 40) | 0) !== ((h.hot * 40) | 0)) setHole(s.id, h.i, h.x, h.y, h.z, h.r, h.hot); }
      if (cd > 9) continue; const g = this.guts, n = g.count, nx = clamp(h.x * 9, -1, 1);
      _v2.set(h.x - nx * h.r * 0.25, h.y - h.r * 0.3, h.z).multiplyScalar(L).applyQuaternion(_q).add(_v3.set(x, y, z)); const wx = _v2.x, wy = _v2.y, wz = _v2.z;
      if (n < 160) { g.count = n + 1; const r = h.r * L * 0.94; _m2.compose(_v2, _q, _s2.set(r, r * 0.8, r)); g.setMatrixAt(n, _m2); g.setColorAt(n, _c.setRGB(1 + h.hot * 3.2, 1 + h.hot * 0.6, 1)); }
      if (!s.dead && (this.sN = (this.sN || 0) + 1) % 26 === 0) { this.spr(1, wx, wy, wz, 0, 12, 0, 2.8, L * h.r * 0.8, L * h.r * 3.4, 0x25211d, 0.4, 0.6); if (h.hot > 0.25 || Math.random() < 0.25) this.spr(0, wx, wy, wz, 0, 6, 0, 1.1, L * h.r * 0.4, L * h.r * 1.1, 0xff8038, 0.4, 0.8); }
    }
  }
  _chunks(dt) {
    for (const k in this.chk) this.chk[k].count = 0;
    for (let i = this.chks.length - 1; i >= 0; i--) {
      const c = this.chks[i]; if ((c.t += dt) > c.T) { this.chks.splice(i, 1); continue; } c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt; for (let j = 0; j < 3; j++) c.r[j] += c.w[j] * dt;
      const im = this.chk[c.k], n = im.count; if (n >= 24) continue; const u = c.t > c.T - 2 ? (c.T - c.t) / 2 : 1; im.count = n + 1; _q.setFromEuler(_e.set(c.r[0], c.r[1], c.r[2], "YXZ")); _m.compose(_v.set(c.x, c.y, c.z), _q, _s.setScalar(c.L * u)); im.setMatrixAt(n, _m); im.setColorAt(n, _c.setScalar(0.62));
      if (c.t < 5 && c.k[0] !== "p" && ((this.t * 60 | 0) + i * 5) % 7 === 0) this.spr(1, c.x, c.y, c.z, 0, 0, 0, 2, c.L * 0.02, c.L * 0.07, 0x2a2622, 0.4, 0.6);
    }
    for (const k in this.chk) { const im = this.chk[k]; if (im.count) { im.instanceMatrix.needsUpdate = true; im.instanceColor.needsUpdate = true; } }
  }
  // 보호막이 막은 자리: 함선을 감싼 보이지 않는 타원 겉면에 육각 조각이 뜬다. x·y·z = 맞은 곳, fx·fy·fz = 쏜 곳. true = 보호막이 막았다
  shieldAt(s, x, y, z, fx, fy, fz, big = 1) {
    if (!s || s.dead || s.warp > 0 || s.k === "sta" && !s.shM || !(s.sh > 0)) return false; if (!this.near(x, y, z, 5200)) return true;
    const L = this._len(s), qi = _q3.copy(this._rot(s)).invert(), A = SHE[s.k] || SHE.cru, p = _sa.set(x - s.x, y - s.y, z - s.z).applyQuaternion(qi).multiplyScalar(1 / L), d = _sb.set(fx - s.x, fy - s.y, fz - s.z).applyQuaternion(qi).multiplyScalar(1 / L).sub(p).normalize();
    if (!(d.lengthSq() > 0.5)) d.set(0, 1, 0); p.set(p.x / A[0], p.y / A[1], p.z / A[2]); const l = p.length(); if (l > 0.8) p.multiplyScalar(0.8 / l); const e = _sc.set(d.x / A[0], d.y / A[1], d.z / A[2]), a = e.dot(e), b = p.dot(e), t = (-b + Math.sqrt(Math.max(0, b * b - a * (p.dot(p) - 1)))) / a; p.addScaledVector(e, t);
    const n = _sb.set(p.x / A[0], p.y / A[1], p.z / A[2]).normalize(); p.set(p.x * A[0], p.y * A[1], p.z * A[2]);
    const H = this.hex || (this.hex = new HexHits(this.scene, 72)), n0 = H.L.length, r = Math.min(L * 0.17, 95 + L * 0.05) * big;
    H.hit(s, p, n, r, s.side ? 0xffa878 : 0x7fd4ff, { wear: 1 - s.sh / s.shM, cells: 3.6, own: 5, a: 0.85, bow: 0.2, near: r / L });
    if (H.L.length > n0) { this._at(s, p.x, p.y, p.z, _sa); H.shards(_sa, n.applyQuaternion(this._rot(s)), r * 0.5, s.side ? 0xffa878 : 0x7fd4ff, 2, 0.24, 0.6); } return true;
  }
  _shields(dt) {
    for (const s of this.B.S) { if (s.dead || !s.shM) continue; if (s.shUp && s.sh <= 0) { s.shUp = 0; if (this.near(s.x, s.y, s.z, 4200)) (this.hex || (this.hex = new HexHits(this.scene, 72))).shards(_sa.set(s.x, s.y, s.z), null, this._len(s) * 0.3, s.side ? 0xffa878 : 0x7fd4ff, 10, 0.13, 0.85); } else if (s.sh > s.shM * 0.12) s.shUp = 1; }
    if (this.hex) this.hex.step(dt, (s, p, n, op, on) => { this._at(s, p.x, p.y, p.z, op); on.copy(n).applyQuaternion(this._rot(s)); });
  }
  // 두 동강 난 선체: 앞쪽 · 뒤쪽 절반 (처음 필요할 때 만든다)
  _key(s) { if (s.lookK === undefined) { const C = this.lookC || (this.lookC = {}), q = s.k + s.side, v = lookOf(s, (C[q] = (C[q] || 0) + 1) - 1); s.lookK = v ? s.k + "|" + v : s.k; } return s.lookK; }
  _half(k, e) {
    const H = this.halves || (this.halves = {}), q = k + e; if (H[q]) return H[q];
    const g = hullGeo(k, e, this.q === "low" ? 0 : 1, e ? this.nat : "").hull; H[q] = [1, -1].map((sd) => { const im = new THREE.InstancedMesh(cutZ(g, sd, CUTZ), this.mats.hull, 6); im.userData.dm = holeAttr(im, 6); im.count = 0; im.frustumCulled = false; this.scene.add(im); return im; }); g.dispose(); return H[q];
  }
  _split(s, wr) {   // 조각의 자리 · 속도: 가까운 함선이 있으면 그쪽으로 흘러가 부딪힌다
    const L = FW.CL[s.k].len * (this.host ? this.host.sz || 1 : 1), f = [Math.sin(wr.yaw) * Math.cos(wr.pit), Math.sin(wr.pit), Math.cos(wr.yaw) * Math.cos(wr.pit)];
    let nb = null, bd = L * 3.2; for (const o of this.B.S) { if (o.dead || o === s || o.warp > 0 || o.k === "sta") continue; const d = Math.hypot(o.x - wr.x, o.y - wr.y, o.z - wr.z); if (d < bd) { bd = d; nb = o; } }
    const near = nb ? ((nb.x - wr.x) * f[0] + (nb.z - wr.z) * f[2] > 0 ? 0 : 1) : -1;
    wr.h = [1, -1].map((sd, i) => { const zc = sd > 0 ? 0.21 : -0.23, v = L * 0.05 * sd, o = { zc, x: wr.x + f[0] * zc * L, y: wr.y + f[1] * zc * L, z: wr.z + f[2] * zc * L, vx: wr.fx * wr.sp * 0.5 + f[0] * v, vy: wr.fy * wr.sp * 0.5 + sd * L * 0.02, vz: wr.fz * wr.sp * 0.5 + f[2] * v, yaw: wr.yaw, pit: wr.pit, rol: wr.rol, ry: sd * (0.05 + hsh(s.id, 21) * 0.07), rp: sd * (0.06 + hsh(s.id, 22) * 0.07), rr: (hsh(s.id, 23 + i) - 0.5) * 0.24 };
      if (i === near) { const dx = nb.x - o.x, dy = nb.y - o.y, dz = nb.z - o.z, d = Math.hypot(dx, dy, dz) || 1, q = Math.min(95, 30 + d / 12); o.vx = dx / d * q; o.vy = dy / d * q; o.vz = dz / d * q; } return o; });
    const x = wr.x, y = wr.y, z = wr.z; this.boom(x, y, z, L * 0.42); this.debris(x, y, z, 34, L * 0.03, L * 0.35);
    for (let i = 0; i < 9; i++) this.later.push({ t: 0.6 + i * 0.7, x: x + (hsh(i, s.id) - 0.5) * L * 0.6, y: y + (hsh(i, 4) - 0.5) * L * 0.12, z: z + (hsh(i, 5) - 0.5) * L * 0.6, size: L * (0.07 + 0.08 * hsh(i, 6)) });
  }
  _pieces(s, wr, L, dt, kt) {
    const H = this._half(this._key(s), s.side), X = XSEC[s.k] || XSEC.cru, hot = clamp(1 - (wr.t - 2) / 16, 0, 1);
    wr.h.forEach((h, i) => {
      h.x += h.vx * dt; h.y += h.vy * dt; h.z += h.vz * dt; h.yaw += h.ry * dt; h.pit += h.rp * dt; h.rol += h.rr * dt;
      const im = H[i], n = im.count; if (n >= 6) return; im.count = n + 1;
      _q.setFromEuler(_e.set(-h.pit, h.yaw, h.rol, "YXZ")); _v2.set(0, 0, -h.zc * L * kt).applyQuaternion(_q); _m.compose(_v.set(h.x + _v2.x, h.y + _v2.y, h.z + _v2.z), _q, _s.set(L * kt, L * kt, L * kt)); im.setMatrixAt(n, _m); im.userData.dm.setX(n, s.dmg ? holeRow(s.id) : 0); im.userData.dm.needsUpdate = true; im.setColorAt(n, _c.setScalar(s.side ? 0.72 : 0.85));
      // 찢긴 단면: 안쪽에서 천천히 식어 가는 불빛
      const em = this.ember, j = em.count; if (j >= 40) return; em.count = j + 1; _v2.set(0, 0, (CUTZ - h.zc) * L * kt).applyQuaternion(_q); _m.compose(_v.set(h.x + _v2.x, h.y + _v2.y, h.z + _v2.z), _q, _s.set(X[0] * L * kt, X[1] * L * kt, L * 0.03 * kt)); em.setMatrixAt(j, _m); em.setColorAt(j, _c.setRGB(0.06 + 0.8 * hot, 0.045 + 0.3 * hot * hot, 0.04 + 0.07 * hot * hot));
      if (wr.t < 24 && ((this.t * 60 | 0) + s.id * 7 + i * 5) % 10 === 0) { const x = _v.x, y = _v.y, z = _v.z; this.spr(1, x, y, z, (Math.random() - 0.5) * 40, 10, (Math.random() - 0.5) * 40, 3.4, L * 0.05, L * 0.2, 0x2a2622, 0.42, 0.6); if (hot > 0.35) this.spr(0, x, y, z, 0, 6, 0, 1.6, L * 0.03, L * 0.09, 0xff7a30, 0.35 * hot, 0.6); }
    });
  }
  _ships() {
    const M = this.mats, sc = this.scene, cap = { flag: 3, bat: 40, cru: 90, des: 110, car: 40, sta: 2, fi: this.Q.fi };
    this.ember = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0xffffff }), 40); this.ember.count = 0; this.ember.frustumCulled = false; sc.add(this.ember);
    this.hl = [0, 1].map((e) => {
      const o = {};
      for (const kk of HKA[e]) {
        const k = kk.replace("_", ""), g = hullGeo(k, e, this.q === "low" || kk !== k ? 0 : 1), n = cap[k.split("|")[0]], im = new THREE.InstancedMesh(g.hull, M.hull, n); im.count = 0; im.frustumCulled = false; sc.add(im);
        const hm = { im, gm: null, n: 0, cap: n, dm: holeAttr(im, n) }; if (g.glow) g.glow.setAttribute("aDmg", hm.dm);
        if (g.glow) { const gm = new THREE.InstancedMesh(g.glow, M.glow, n); gm.count = 0; gm.frustumCulled = false; gm.renderOrder = 1; sc.add(gm); hm.gm = gm; }
        o[kk] = hm;
      }
      return o;
    });
    // 부서진 자리: 구멍 안쪽 뼈대 · 떨어져 나가 날아가는 부품 (포탑 · 엔진 · 발생기 · 함교)
    this.guts = new THREE.InstancedMesh(gutsGeo(), M.guts, 160); this.guts.count = 0; this.guts.frustumCulled = false; sc.add(this.guts);
    this.chk = {}; this.chks = [];
    for (const e of [0, 1]) for (const [k, fn] of Object.entries({ tur: (S, P) => turret(S, P, 0, 0, 0, 1.3), eng: (S, P) => engines(S, P, [0], 0, 0.026, e, 0), gen: (S, P) => S.ball(0.03, 0, 0, 0, 1, 0.7, 1, P.hull).box(0.07, 0.008, 0.05, 0, -0.014, 0, P.dark), brg: (S, P) => tower(S, P, 0, -0.02, 0, 0.06, 0.08, 3, 0.016), pl: (S, P) => S.box(0.07, 0.007, 0.1, 0, 0, 0, P.hull, false, [0.1, 0, 0.2]).box(0.012, 0.014, 0.09, 0.012, -0.008, 0, P.dark, false, [0, 0.3, 0]) })) {
      const S = new Parts(1); fn(S, PAL[e]); const im = new THREE.InstancedMesh(S.done().hull, M.hull, 24); im.count = 0; im.frustumCulled = false; sc.add(im); this.chk[k + e] = im;
    }
    this.mdl = {}; for (const e of [0, 1]) for (const [T, p] of [[MODG, ""], [MODR, "r"]]) for (const k in T) { const S = new Parts(1); T[k](S, PAL[e]); const g = S.done(), mk2 = (geo, mat) => { if (!geo) return null; const im = new THREE.InstancedMesh(geo, mat, 10); im.count = 0; im.frustumCulled = false; im.setColorAt(0, _c.set(0xffffff)); sc.add(im); return im; }; this.mdl[p + k + e] = [mk2(g.hull, M.hull), mk2(g.glow, M.glow)]; }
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
    { const n = natOf(B); if ((this.nat || "") !== n) { this.nat = n; natSwap(this.hl[1], n, (kk) => (this.q === "low" || kk.endsWith("_") ? 0 : 1)); this.modC = null; for (const k in this.halves || {}) if (k.endsWith("1")) { for (const im of this.halves[k]) { this.scene.remove(im); im.geometry.dispose(); im.dispose(); } delete this.halves[k]; } } }
    if (!this.host) { this._look(B.p, B.seed); this._planet(B.p); this._setDecor(B.p, B.seed); }
    this.clearFx(); this.shakeT = 0; this.php = 1; this.debM.count = 0;
  }
  clearFx() { clearHoles(); if (this.hex) this.hex.clear(); if (this.chks) this.chks.length = 0; this.lookC = null; this.bolts.length = 0; this.pt[0].length = this.pt[1].length = 0; this.deb.length = 0; this.later.length = 0; this.wrecks.clear(); }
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
  // 사방으로 뻗어 나가는 불똥 줄기
  burst(x, y, z, r, n) {
    n = Math.round(n * this.Q.fxm); const k = (this.t * 53) | 0;
    for (let i = 0; i < n; i++) { const a = hsh(i, k) * PI * 2, u = hsh(i + 5, k) * 2 - 1, q = Math.sqrt(1 - u * u), v = r * (3 + hsh(i + 9, k) * 4); for (let j = 0; j < 3; j++) { const w = v * (1 - j * 0.13); this.spr(0, x, y, z, Math.cos(a) * q * w, u * w, Math.sin(a) * q * w, 1.3 + hsh(i, 7) * 0.8, r * (0.16 - j * 0.03), r * 0.05, j ? 0xff8a3a : 0xffd9a0, 0.85 - j * 0.2, 1.5); } }
  }
  // 큰 폭발: 하얀 속불 → 여러 갈래 불덩이 → 퍼지는 물결 고리 → 검은 연기. 밝기는 0.3초에 걸쳐 오른다
  blast(x, y, z, r, big = 0) {
    const q = this.Q.fxm, k = (this.t * 91) | 0, H = (i, j) => hsh(i + j * 31, k) - 0.5;
    this.spr(0, x, y, z, 0, 0, 0, 2.8, r * 1.6, r * 5.2, 0xffe6bc, 1); this.spr(0, x, y, z, 0, 0, 0, 4.2, r * 2.2, r * 8.5, 0xe0602a, 0.6);
    for (let i = 0, n = Math.round((big ? 9 : 5) * q) + 1; i < n; i++) { const a = H(i, 1) * 2, b = H(i, 2) * 1.2, c = H(i, 3) * 2; this.spr(0, x + a * r * 0.7, y + b * r * 0.7, z + c * r * 0.7, a * r * 1.3, b * r * 1.3, c * r * 1.3, 2.8 + hsh(i, 5), r * 1.3, r * 3.8, i % 3 ? 0xff8a36 : 0xffc070, 0.85, 1); }
    const n = Math.round((big ? 40 : 18) * q), tx = H(1, 9), tz = H(2, 9); for (let i = 0; i < n; i++) { const a = (i / n) * PI * 2, c = Math.cos(a), s = Math.sin(a), v = r * 5.2; this.spr(0, x, y, z, c * v, (c * tx + s * tz) * v * 0.8, s * v, 2.3, r * 0.42, r * 0.16, 0xffcf96, 0.95, 0.9); }
    for (let i = 0, m = Math.round((big ? 10 : 4) * q); i < m; i++) { const a = H(i, 6) * 2, b = H(i, 7), c = H(i, 8) * 2; this.spr(1, x, y, z, a * r * 1.6, b * r * 1.6, c * r * 1.6, 6, r * 1.1, r * 4.4, 0x26221e, 0.38, 1); }
    this.burst(x, y, z, r * (big ? 1.4 : 1.2), big ? 22 : 8);
  }
  // 전투기 격추: 불덩이가 부풀고 불똥과 조각이 튄다. 바로 코앞이면 눈을 가리지 않게 줄인다
  fboom(x, y, z, k = 1) {
    const c = this.host ? this.host.camLocal : this.cam.v, d = Math.hypot(x - c.x, y - c.y, z - c.z); if (this.host && d > 4200) { this.spr(0, x, y, z, 0, 0, 0, 0.9, 14, 60, 0xff8a50, 0.8); return; }
    const S = Math.min(130 * k, d * 0.3); if (!this.host) { this.boom(x, y, z, S * 0.6); this.debris(x, y, z, 4, 4, 80); return; }
    this.blast(x, y, z, S * 0.55); this.debris(x, y, z, 9, S * 0.07, S * 1.6); this.later.push({ t: 0.28, x: x + (Math.random() - 0.5) * S * 0.5, y: y - S * 0.12, z: z + (Math.random() - 0.5) * S * 0.5, size: S * 0.6 });
  }
  // 큰 함선이 터질 때 옆으로 퍼지는 파편 구름 고리
  ring(x, y, z, r) {
    const n = Math.round(18 * this.Q.fxm);
    for (let i = 0; i < n; i++) { const a = (i / n) * PI * 2, c = Math.cos(a), s = Math.sin(a), v = r * 2.6; this.spr(1, x + c * r * 0.4, y, z + s * r * 0.4, c * v, (i % 3 - 1) * r * 0.1, s * v, 2.6, r * 0.18, r * 0.6, 0x4a3a2e, 0.4, 1.3); if (i % 2) this.spr(0, x + c * r * 0.4, y, z + s * r * 0.4, c * v * 1.15, 0, s * v * 1.15, 1.6, r * 0.12, r * 0.3, 0xff8a40, 0.4, 1.3); }
  }
  near(x, y, z, r) { const c = this.host ? this.host.camLocal : this.cam.v, dx = x - c.x, dy = y - c.y, dz = z - c.z; return dx * dx + dy * dy + dz * dz < r * r; }
  bolt(a, b, col, w, T, len, hit, wait = 0, tg = -1) { if (this.bolts.length >= this.Q.shots) return; this.bolts.push({ a: a.clone(), b: b.clone(), col, w, T, t: -wait, len, hit, tg }); }
  _ev() {
    const B = this.B, L = B.ev, S = B.S; if (!L.length) return;
    for (const e of L) {
      if (e.t === "tr") {
        const a = S[e.a]; if (!a || a.dead) continue; const r = a.r, k = (this.t * 9) | 0;
        _v.set(a.x + (hsh(e.a, k) - 0.5) * r * 0.8, a.y + r * 0.08, a.z + (hsh(e.a + 3, k) - 0.5) * r * 0.8); _v2.set(e.x + (Math.random() - 0.5) * 30, e.y + (Math.random() - 0.5) * 30, e.z + (Math.random() - 0.5) * 30);
        this.bolt(_v, _v2, SIDE[e.side], 4.5, clamp(_v.distanceTo(_v2) / 2600, 0.12, 0.7), 110, 1, 0, e.b ?? -1);
        const cap = e.b !== undefined && S[e.b];
        if (cap && a.k !== "des" && this.bolts.length < this.Q.shots * 0.6) for (let q = 1; q < (this.Q.fxm > 0.8 ? 4 : 3); q++) {   // 일제 사격: 포탑마다 조금씩 늦게, 표적 선체 여기저기에
          _v.set(a.x + (Math.random() - 0.5) * r * 1.3, a.y + r * 0.1, a.z + (Math.random() - 0.5) * r * 1.3); _v2.set(e.x + (Math.random() - 0.5) * cap.r * 1.5, e.y + (Math.random() - 0.5) * cap.r * 0.35, e.z + (Math.random() - 0.5) * cap.r * 1.5);
          this.bolt(_v, _v2, SIDE[e.side], 5.5, clamp(_v.distanceTo(_v2) / 2400, 0.14, 0.7), 130, 2, q * 0.11, e.b);
        }
        if (e.f !== undefined && Math.random() < 0.3) { const fx = e.x + (Math.random() - 0.5) * 160, fy = e.y + (Math.random() - 0.5) * 110, fz = e.z + (Math.random() - 0.5) * 160; if (!this.near(fx, fy, fz, 130)) { this.spr(0, fx, fy, fz, 0, 0, 0, 0.8, 10, 40, 0xffa050, 0.4); this.spr(1, fx, fy, fz, 0, 0, 0, 2.6, 16, 62, 0x2a2826, 0.45, 1); } }   // 대공 포화: 검은 연기 송이 (내 바로 앞은 비운다)
      } else if (e.t === "fg") {
        const f = B.FI[e.a]; if (!f || f.dead) continue; _v.set(f.x, f.y, f.z); _v2.set(e.x + (Math.random() - 0.5) * 60, e.y + (Math.random() - 0.5) * 40, e.z + (Math.random() - 0.5) * 60);
        this.bolt(_v, _v2, SIDE[e.side], 2.6, clamp(_v.distanceTo(_v2) / 2400, 0.1, 0.4), 70, 1);
      } else if (e.t === "mhit") { const t = S[e.id]; if (t && t.sh > 0) this.shieldAt(t, e.x, e.y, e.z, e.x * 2 - t.x, e.y * 2 - t.y, e.z * 2 - t.z, 1.25); this.boom(e.x, e.y, e.z, 95, 0.75); this.debris(e.x, e.y, e.z, 4, 5, 90); }
      else if (e.t === "mboom") this.boom(e.x, e.y, e.z, 34, 0.55);
      else if (e.t === "fkill") this.fboom(e.x, e.y, e.z);
      else if (e.t === "msl") { const a = S[e.a]; if (a) this.spr(0, a.x, a.y, a.z, 0, 0, 0, 0.6, a.r * 0.15, a.r * 0.5, 0xffe0a0, 0.55); }
      else if (e.t === "kill") {
        const s = S[e.id], r = s.r * (this.host ? (this.host.sz || 1) / 2.5 : 1); if (this.host) this.blast(s.x, s.y, s.z, r * 1.5, 1); else this.boom(s.x, s.y, s.z, r * 2.2); this.ring(s.x, s.y, s.z, r * (this.host ? 1.6 : 1));
        if (this.host && this.near(s.x, s.y, s.z, 5200)) { this.debris(s.x, s.y, s.z, e.k === "des" ? 10 : 22, r * 0.13, r * 0.8); this.later.push({ t: 0.5, x: s.x + s.r * 0.3, y: s.y + s.r * 0.1, z: s.z, size: r * 3 }, { t: 1.1, x: s.x - s.r * 0.35, y: s.y, z: s.z, size: r * 3.6 }); }
        this.wrecks.set(e.id, { t: 0, rx: (hsh(e.id, 1) - 0.5) * 0.25, ry: (hsh(e.id, 2) - 0.5) * 0.25, rz: (hsh(e.id, 3) - 0.5) * 0.3, sp: s.sp, x: s.x, y: s.y, z: s.z, yaw: s.yaw, pit: s.pit, rol: s.rol, fx: Math.sin(s.yaw) * Math.cos(s.pit), fy: Math.sin(s.pit), fz: Math.cos(s.yaw) * Math.cos(s.pit) });
        const n = e.k === "sta" ? 14 : e.k === "des" ? 4 : e.k === "cru" ? 7 : 11;
        for (let i = 0; i < n; i++) this.later.push({ t: 0.25 + i * (e.k === "sta" ? 0.35 : 0.22), x: s.x + (hsh(e.id + i, 1) - 0.5) * r * 1.3, y: s.y + (hsh(e.id + i, 2) - 0.5) * r * 0.4, z: s.z + (hsh(e.id + i, 3) - 0.5) * r * 1.3, size: r * (0.5 + 0.5 * hsh(i, e.id)) });
        if (s.dmg) s.dmg.forEach((h, i) => { this._at(s, h.x, h.y, h.z, _v); this.later.push({ t: 0.05 + i * 0.16, x: _v.x, y: _v.y, z: _v.z, size: r * 0.55 }); });   // 부서졌던 자리부터 차례로 터진다
        this.debris(s.x, s.y, s.z, e.k === "des" ? 14 : 30, r * 0.09, r * 1.3);
      } else if (e.t === "rock") {   // 바위에 부딪힘: 먼지가 일고 선체가 파인다
        const s = S[e.id], n = Math.round((e.brk ? 14 : 8) * this.Q.fxm); for (let i = 0; i < n; i++) { const a = hsh(i, e.rk) * PI * 2, c = (hsh(i + 4, e.rk) - 0.5) * 2, v = e.r * (0.25 + hsh(i + 8, 3) * 0.6); this.spr(1, e.x, e.y, e.z, Math.cos(a) * v, c * v, Math.sin(a) * v, 3.4, e.r * 0.25, e.r * 1.1, 0x6a6158, 0.5, 1.1); }
        this.debris(e.x, e.y, e.z, e.brk ? 22 : 9, e.r * (e.brk ? 0.22 : 0.07), e.r * 0.9);
        if (s && !s.dead) { const L = this._len(s), q = _v.set(e.x - s.x, e.y - s.y, e.z - s.z).applyQuaternion(_q3.copy(this._rot(s)).invert()).multiplyScalar(1 / L); if (Math.abs(q.z) < 0.48 && this.near(e.x, e.y, e.z, 3200)) this.partBreak(s, "pl", clamp(q.x, -0.1, 0.1), clamp(q.y, -0.06, 0.06), q.z); s.lm = s.lm || { r: 0, p: 0, vr: 0, vp: 0 }; s.lm.vr += Math.sign(q.x || 1) * 0.12 * e.k; }
        if (this.onRock) this.onRock(e);
      } else if (e.t === "mod") { const s = S[e.id]; if (s && !s.dead) { const p = this.modSpot(s); this.partBreak(s, "mod", p[0], p[1], p[2]); }
      } else if (e.t === "warp") { const s = S[e.id]; if (s && s.gone) for (let q = 0; q < 12; q++) this.spr(0, s.x + Math.sin(s.yaw) * q * s.r * 0.5, s.y, s.z + Math.cos(s.yaw) * q * s.r * 0.5, 0, 0, 0, 1 + q * 0.06, s.r * 0.35, s.r * 0.12, e.side ? 0xff8a60 : 0x7fd8ff, 0.55); if (s && !e.in) this.spr(0, s.x, s.y, s.z, 0, 0, 0, 2.6, s.r * 0.4, s.r * 2.6, e.side ? 0xff8a60 : 0x7fd8ff, 0.7, 0); }
    }
    L.length = 0;
  }
  // ── 한 프레임 ──
  frame(dt, W, H) {
    const B = this.B; if (!B) return; if (!this.host && (W !== this.W || H !== this.H)) this.resize(W, H); dt = Math.min(dt, 0.1); this.t += dt;
    this._ev();
    for (let i = this.later.length - 1; i >= 0; i--) { const l = this.later[i]; if ((l.t -= dt) <= 0) { this.boom(l.x, l.y, l.z, l.size, 0.8); this.later.splice(i, 1); } }
    const S = B.S, me = B.me, E = this._eng, CV = this.host ? this.host.camLocal : this.cam.v;
    for (const e of [0, 1]) for (const k of HKA[e]) this.hl[e][k].n = 0;
    let ne = 0; for (const k in this.mdl) for (const im of this.mdl[k]) if (im) im.count = 0; this.ember.count = 0; this.guts.count = 0; for (const q in this.halves || {}) for (const im of this.halves[q]) im.count = 0;
    for (const s of S) {
      const C = FW.CL[s.k], L = C.len * (this.host ? this.host.sz || 1 : 1), cd = Math.hypot(s.x - CV.x, s.y - CV.y, s.z - CV.z) / L; s.lodF = cd > (s.lodF ? this.lodD : this.lodD + 1);
      const hm = this.hl[s.side][this._key(s) + (s.lodF ? "_" : "")];
      let wr = null, kt = 1;
      if (s.dead) { wr = this.wrecks.get(s.id); if (!wr) continue; wr.t += dt; const big = this.host && XSEC[s.k], T1 = big ? 30 : 14; if (wr.t > T1 + 8) continue; kt = wr.t > T1 ? 1 - (wr.t - T1) / 8 : 1; if (kt <= 0.02) continue;
        if (big && wr.t > 1.5) { if (!wr.h) this._split(s, wr); this._pieces(s, wr, L, dt, kt); continue; } }
      if (hm.n >= hm.cap || (!this.host && s.me && !s.dead)) continue;
      let x = s.x, y = s.y, z = s.z, yaw = s.yaw, pit = s.pit, rol = s.rol;
      if (wr) { wr.x += wr.fx * wr.sp * dt; wr.y += wr.fy * wr.sp * dt; wr.z += wr.fz * wr.sp * dt; wr.sp *= Math.exp(-dt * 0.15); wr.yaw += wr.ry * dt; wr.pit += wr.rx * dt; wr.rol += wr.rz * dt; x = wr.x; y = wr.y; z = wr.z; yaw = wr.yaw; pit = wr.pit; rol = wr.rol; }
      if (s.k === "sta") rol = this.t * 0.05; else if (!wr) { this._limp(s, dt); rol += s.lr || 0; pit += s.lp || 0; }
      _q.setFromEuler(_e.set(-pit, yaw, rol, "YXZ")); let sx = L * kt, sz = L * kt;
      if (s.warp > 0) {
        if (!s.wt) s.wt = s.fwarp || Math.max(2.6, s.warp); const u = clamp(s.warp / s.wt, 0, 1), fx = Math.sin(yaw), fz = Math.cos(yaw), IN = 0.9, col = s.side ? 0xff9a70 : 0x9fe4ff;
        if (s.warp > IN) {   // 도착할 자리의 공간이 먼저 갈라지고, 둘레의 먼지가 빨려 든다
          const g0 = 1 - (s.warp - IN) / Math.max(0.3, s.wt - IN); if (this.tmp.length < 240) for (let q = -3; q <= 3; q++) { const o = q * L * 0.17 * (0.3 + 0.7 * g0); this.tmp.push([x - fx * o, y, z - fz * o, L * (0.05 + 0.13 * g0) * (1 - Math.abs(q) * 0.16), s.side, 0.5 * g0 * (1 - Math.abs(q) * 0.18), col]); }
          if (this.near(x, y, z, 6500) && ((this.t * 30 | 0) + s.id) % 4 === 0) { const a = Math.random() * PI * 2, R = L * (0.7 + Math.random() * 0.5), cx = Math.cos(a) * R, cy = Math.sin(a) * R; this.spr(0, x + cx * fz, y + cy, z - cx * fx, -cx * fz * 1.1, -cy * 1.1, cx * fx * 1.1, 0.85, L * 0.03, L * 0.012, col, 0.7, 0.2); }
          continue;
        }
        const w = s.warp / IN, D = L * 0.6 + 3000 * w * w * w; x -= fx * (D - L * 0.6); z -= fz * (D - L * 0.6); sx = L * (1 - w * 0.6); sz = L * (1 + w * 3.4);   // 뒤에서 길게 늘어진 채 튀어나와 멈춘다
        if (this.tmp.length < 230) for (let q = 1; q <= 9; q++) { const o = L * 0.5 + q * (L * 0.16 + 230 * (1 - Math.abs(w - 0.5))); this.tmp.push([x - fx * o, y, z - fz * o, L * 0.2 * (1 - q * 0.075), s.side, 0.6 * (1 - q / 10) * Math.min(1, (1 - w) * 4), col]); }
        s.wIn = 1;
      } else if (s.wIn) {   // 도착: 잔광이 꼬리로 남고, 앞쪽으로 물결이 퍼진다
        s.wIn = 0; const fx = Math.sin(yaw), fz = Math.cos(yaw), col = s.side ? 0xff9a70 : 0x9fe4ff, n = Math.round(16 * this.Q.fxm);
        for (let q = 0; q < n; q++) { const a = (q / n) * PI * 2, cx = Math.cos(a), cy = Math.sin(a), v = L * 1.3; this.spr(0, x + cx * fz * L * 0.12, y + cy * L * 0.12, z - cx * fx * L * 0.12, cx * fz * v, cy * v, -cx * fx * v, 1.5, L * 0.07, L * 0.03, col, 0.6, 1.6); }
        for (let q = 1; q < 9; q++) this.spr(0, x - fx * (L * 0.4 + q * L * 0.22), y, z - fz * (L * 0.4 + q * L * 0.22), 0, 0, 0, 1.9 - q * 0.1, L * 0.16, L * 0.05, col, 0.5 * (1 - q / 10));
      }
      _m.compose(_v.set(x, y, z), _q, _s.set(sx, sx, sz)); const i = hm.n++; hm.im.setMatrixAt(i, _m); hm.dm.setX(i, s.dmg ? holeRow(s.id) : 0); if (s.dmg && s.warp <= 0) this._scars(s, x, y, z, L * kt, dt, cd); if (!wr && s.rl && s.warp <= 0) this._mod(s, x, y, z, L);
      if (wr) _c.setScalar(0.28); else if (s.side) _c.setScalar(0.95); else _c.setRGB(0.98, 1.16, 1.34); hm.im.setColorAt(i, _c);   // 아군은 푸른 강철빛, 적은 녹슨 빛
      if (hm.gm) { hm.gm.setMatrixAt(i, _m); const th = wr ? (wr.t < 3 ? 0.4 * (1 - wr.t / 3) : 0) : s.k === "sta" ? 1 : clamp(0.55 + Math.max(0, s.thr || 0.6) * 0.6, 0.4, 1.2); hm.gm.setColorAt(i, _c.setScalar(th)); }
      if (!wr && s.k !== "sta" && ne < 240 && s.warp <= 0) { const bk = L * 0.46; E[ne++] = [x - Math.sin(yaw) * Math.cos(pit) * bk, y + Math.sin(pit) * bk, z - Math.cos(yaw) * Math.cos(pit) * bk, L * (0.22 + 0.12 * (s.thr || 0.5)) * (this.host ? 0.42 : 1), s.side, s.k === "des" ? 0.45 : 0.62]; }
      if (wr && wr.t < 12 && ((this.t * 60 | 0) + s.id) % 9 === 0) { this.spr(1, x + (Math.random() - 0.5) * L * 0.3, y, z + (Math.random() - 0.5) * L * 0.3, 0, 8, 0, 3.2, L * 0.12, L * 0.5, 0x2a2622, 0.5, 0.6); if (wr.t < 6 && Math.random() < 0.5) this.spr(0, x + (Math.random() - 0.5) * L * 0.3, y, z + (Math.random() - 0.5) * L * 0.2, 0, 0, 0, 0.8, L * 0.1, L * 0.3, 0xff7a30, 0.7); }
      else if (!wr && s.hp < s.hpM * 0.4 && s.k !== "sta" && ((this.t * 60 | 0) + s.id) % 14 === 0) this.spr(1, x, y, z, 0, 6, 0, 2.4, L * 0.1, L * 0.35, 0x34302a, 0.4, 0.6);
    }
    for (const k in this.mdl) for (const im of this.mdl[k]) if (im && im.count) { im.instanceMatrix.needsUpdate = true; im.instanceColor.needsUpdate = true; }
    if (this.ember.count) { this.ember.instanceMatrix.needsUpdate = this.ember.instanceColor.needsUpdate = true; } for (const q in this.halves || {}) for (const im of this.halves[q]) if (im.count) im.instanceMatrix.needsUpdate = im.instanceColor.needsUpdate = true;
    let nf = 0;
    for (const f of B.FI) {
      if (f.dead) continue; const hm = this.hl[f.side].fi; if (hm.n >= hm.cap) continue;
      _q.setFromEuler(_e.set(-f.pit, f.yaw, f.rol || 0, "YXZ")); _m.compose(_v.set(f.x, f.y, f.z), _q, _s.set(34, 34, 34)); const i = hm.n++; hm.im.setMatrixAt(i, _m); hm.im.setColorAt(i, _c.setScalar(1)); if (hm.gm) { hm.gm.setMatrixAt(i, _m); hm.gm.setColorAt(i, _c.setScalar(1)); } nf++;
    }
    for (const e of [0, 1]) for (const k of HKA[e]) { const h = this.hl[e][k]; h.im.count = h.n; h.im.instanceMatrix.needsUpdate = true; if (h.dm) h.dm.needsUpdate = true; if (h.im.instanceColor) h.im.instanceColor.needsUpdate = true; if (h.gm) { h.gm.count = h.n; h.gm.instanceMatrix.needsUpdate = true; if (h.gm.instanceColor) h.gm.instanceColor.needsUpdate = true; } }
    if (this.host) { this.cam.v.copy(this.host.camLocal); } else { this._camera(dt, me); this.camera.updateMatrixWorld(true); this.camera.matrixWorldInverse.copy(this.camera.matrixWorld).invert(); }
    const cp = this.cam.v;
    // 주포 빛줄기: 서서히 켜지고 꺼진다
    let nb = 0;
    for (const s of S) {
      if (s.dead || !(s.bT > 0) || nb >= 80) continue; const C = FW.CL[s.k], dur = C.bm ? C.bm.dur : 1.5, el = dur - s.bT, env = clamp(Math.min(el / 0.3, s.bT / 0.4), 0, 1) * (0.55 + 0.45 * (s.bdmg || 1));
      const dx = s.bdx || 0, dy = s.bdy || 0, dz = s.bdz || 1, k = s.me ? s.r * 0.95 + 260 : s.r * 0.95, a = new V3(s.x + dx * k, s.y + dy * k, s.z + dz * k), b = new V3(s.bx, s.by, s.bz);
      const w = Math.max(10 + s.r * 0.06, _v3.copy(a).add(b).multiplyScalar(0.5).distanceTo(cp) * 0.0045) * (s.me ? 0.45 : s.k === "flag" || s.k === "sta" ? 1.4 : 1) * (s.big || 1);
      if (hdActive()) { this._seg(this.beamO, nb, a, b, w * 4.2, SIDE[s.side], env * 0.1); this._seg(this.beamI, nb, a, b, w * 0.55, s.side ? 0xfff0e4 : 0xf4fcff, env); }   // 실사: 가는 백열 심 + 옅은 번짐
      else { this._seg(this.beamO, nb, a, b, w * 3.2, SIDE[s.side], env * 0.22); this._seg(this.beamI, nb, a, b, w, s.side ? 0xffe0d0 : 0xe8fcff, env * 0.9); }
      nb++; const bt = s.bt >= 0 ? S[s.bt] : null, blk = bt && Math.hypot(b.x - bt.x, b.y - bt.y, b.z - bt.z) < bt.r * 1.6 && this.shieldAt(bt, b.x, b.y, b.z, s.x, s.y, s.z, 1.5);
      if (((this.t * 30) | 0) % 2 === 0 && !blk) { this.spr(0, b.x, b.y, b.z, 0, 0, 0, 0.5, w * 3, w * 7, s.side ? 0xff8040 : 0x80e0ff, 0.6 * env); this.spr(0, a.x, a.y, a.z, 0, 0, 0, 0.4, w * 3, w * 6, SIDE[s.side], 0.5 * env); if (Math.random() < 0.3) { this.debris(b.x, b.y, b.z, 2, 4, 110); this.spr(1, b.x, b.y, b.z, (Math.random() - 0.5) * 40, 14, (Math.random() - 0.5) * 40, 2.6, w * 3, w * 10, 0x2a2622, 0.42, 0.8); } }
    }
    nb = this._links(dt, nb, cp); nb = this._cannon(dt, nb, cp);
    this.beamO.count = this.beamI.count = nb; this.beamO.instanceMatrix.needsUpdate = this.beamI.instanceMatrix.needsUpdate = true; if (nb) this.beamO.instanceColor.needsUpdate = this.beamI.instanceColor.needsUpdate = true;
    // 예광탄
    for (let i = this.bolts.length - 1; i >= 0; i--) { const b = this.bolts[i]; b.t += dt; if (b.t >= b.T) { if (b.tg >= 0 && this.shieldAt(S[b.tg], b.b.x, b.b.y, b.b.z, b.a.x, b.a.y, b.a.z)) { this.bolts.splice(i, 1); continue; } if (b.hit) this.spr(0, b.b.x, b.b.y, b.b.z, 0, 0, 0, 0.45, 8, 38, b.col, 0.7); if (b.hit === 2 && Math.random() < 0.4) { this.spr(0, b.b.x, b.b.y, b.b.z, 0, 0, 0, 0.9, 16, 58, 0xff9a48, 0.55); this.spr(1, b.b.x, b.b.y, b.b.z, 0, 10, 0, 2.2, 16, 64, 0x2a2622, 0.4, 0.8); if (Math.random() < 0.4) this.debris(b.b.x, b.b.y, b.b.z, 2, 3.5, 80); } this.bolts.splice(i, 1); } }
    let nt = 0;
    for (const b of this.bolts) { if (b.t < 0) continue; const u = b.t / b.T, d = Math.max(1, b.a.distanceTo(b.b)), t0 = Math.max(0, u * d - b.len) / d; const A = new V3().lerpVectors(b.a, b.b, t0), Z = new V3().lerpVectors(b.a, b.b, u); this._seg(this.boltM, nt, A, Z, Math.max(b.w, Z.distanceTo(cp) * 0.0018), b.col, 1); nt++; }
    this.boltM.count = nt; this.boltM.instanceMatrix.needsUpdate = true; if (nt) this.boltM.instanceColor.needsUpdate = true;
    // 미사일
    let nm = 0;
    for (const m of B.M) {
      if (m.dead || nm >= this.Q.msl) continue; const a = new V3(m.x - m.vx * 0.07, m.y - m.vy * 0.07, m.z - m.vz * 0.07), b = new V3(m.x, m.y, m.z); this._seg(this.mslM, nm, a, b, 8, m.side ? 0xffa060 : 0xa0ecff, 1); nm++;
      if (((this.t * 60 | 0) + (m.id | 0)) % 3 === 0) this.spr(1, m.x, m.y, m.z, 0, 0, 0, 1.4, 8, 34, m.side ? 0x7a4a30 : 0x5a7a88, 0.35, 1);
    }
    this.mslM.count = nm; this.mslM.instanceMatrix.needsUpdate = true; if (nm) this.mslM.instanceColor.needsUpdate = true;
    this._shields(dt); this._chunks(dt); this.guts.instanceMatrix.needsUpdate = true; if (this.guts.instanceColor) this.guts.instanceColor.needsUpdate = true;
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

// ── 배치 판: 전장을 줄 셋 × 열 셋의 홀로그램 판으로 내려다본다 ── 출격 전에는 전대를 칸에 놓고, 지휘만 할 때는 이 판에서 전투가 그대로 이어진다
const BK = 1 / 500, BSH = 3.3, BPT = 700, BBOLT = 170, BSEG = 1100, BFI = 760, BBOOM = 40, BKS = ["flag", "bat", "cru", "des", "car", "sta"];
const HSHIP_VS = `varying vec3 vN; varying vec3 vV; varying vec3 vC; varying vec3 vT; varying float vY;
  void main(){ mat4 im = modelMatrix * instanceMatrix; vec4 w = im * vec4(position, 1.0); vN = normalize(mat3(im) * normal); vV = normalize(cameraPosition - w.xyz); vC = color; vT = instanceColor; vY = w.y; gl_Position = projectionMatrix * viewMatrix * w; }`;
const HSHIP_FS = `varying vec3 vN; varying vec3 vV; varying vec3 vC; varying vec3 vT; varying float vY;
  void main(){ vec3 n = normalize(vN); float f = 1.0 - abs(dot(n, vV)), l = 0.35 + 0.65 * max(0.0, dot(n, normalize(vec3(-0.3, 0.85, 0.45)))); float s = 0.94 + 0.06 * sin(vY * 90.0);
    gl_FragColor = vec4((vC * l * 1.7 + vT * (0.2 + 0.8 * f * f)) * s, 1.0); }`;
// ── 전장의 땅 ── 행성마다 다른 3D 지형 조각 위에 육각 구역 91칸을 덧그린다. 높이 · 색은 여기서 한 번만 셈하고(같은 전장이면 다시 만들지 않는다) 구역의 빛깔만 매 프레임 바꾼다
const HGS = FW.FF.HEXS * BK, HN_ = FW.FF.HEXN, HXY = FW.FF.HX.map((h) => [h.x * BK, h.z * BK]);
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, lp = (a, b, t) => a + (b - a) * t;
const vn2 = (x, y, s) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), h = (p, q) => hsh(p + s * 57, q - s * 31); return lp(lp(h(i, j), h(i + 1, j), a), lp(h(i, j + 1), h(i + 1, j + 1), a), b); };
const fb2 = (x, y, s, o = 4) => { let a = 0.5, r = 0; for (let i = 0; i < o; i++) { r += a * vn2(x, y, s + i); x = x * 2.03 + 3.1; y = y * 2.03 + 1.7; a *= 0.5; } return r / (1 - a * 2 + 1e-9) * 1; };
const rg2 = (x, y, s, o = 4) => { let a = 0.5, r = 0; for (let i = 0; i < o; i++) { const n = 1 - Math.abs(vn2(x, y, s + i) * 2 - 1); r += a * n * n; x = x * 2.1 + 5.3; y = y * 2.1 + 2.9; a *= 0.5; } return r; };
// ══════════════════════════════════════════════════════════════════════════
//  OrbitView — 행성 작전 지도(홀로그램). 24~36곳의 땅을 주인의 색으로 칠하고 함대들이 그 위를 오간다. 끌어서 옮기고 두 손가락으로 당겨 본다
//  나라마다 함대 5~8개가 함선 수만큼의 배로 따로 움직인다. 땅의 색은 싸움이 끝난 뒤에만 바뀐다. play() 가 지난 차례의 이동과 교전(O.rep)을 이어서 보여 준다
// ══════════════════════════════════════════════════════════════════════════
const WZ = 36, WW = FW.MAPW, WH = FW.MAPH, WCAP = 90, WARN = 16, WCX = 128, WCY = 72;
const OWN3 = (o) => (o === 1 ? 0x35b8f0 : o === -1 ? 0xf04a34 : o ? parseInt(FW.natBy(o).c.slice(1), 16) : 0x6f6a5e), GOLD = 0xffd060;
const WMAP_VS = `varying vec3 vP; varying float vH; void main(){ vP=position; vH=position.y; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`;
const WMAP_FS = `uniform vec4 z[${WZ}]; uniform vec3 c[${WZ}]; uniform float g[${WZ}]; uniform float sel; uniform float t; uniform sampler2D map; uniform sampler2D cd; varying vec3 vP; varying float vH;
float h2(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); } float ns(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
void main(){
  vec2 p=vP.xz, q=p+vec2(ns(p*1.1)-.5,ns(p*1.1+9.)-.5)*1.05; vec4 k4=texture2D(cd,vec2(q.x/${WW.toFixed(1)}+.5,q.y/${WH.toFixed(1)}+.5)); float d1=1e9,d2=1e9; int a=0,b=0;
  for(int i=0;i<4;i++){ int n=int((i==0?k4.x:i==1?k4.y:i==2?k4.z:k4.w)*255.+.5); float d=distance(q,z[n].xy); if(d<d1){ d2=d1; b=a; d1=d; a=n; } else if(d<d2){ d2=d; b=n; } }
  vec3 ca=c[a]; float fg=z[a].w, e=(d2*d2-d1*d1)/max(.5,distance(z[a].xy,z[b].xy)), w=fwidth(e)*1.4, line=1.-smoothstep(.03,.05+w,e), glow=exp(-e*3.2), front=abs(z[a].z-z[b].z)>.5?1.:0.;
  float ct=abs(fract(vH*7.)-.5), cl=1.-smoothstep(0.,fwidth(vH*7.)*1.3,ct); vec2 uvp=vec2(p.x/${WW.toFixed(1)}+.5,.5-p.y/${WH.toFixed(1)}); vec3 tx=texture2D(map,uvp).rgb; vec2 gd=abs(fract(uvp*vec2(24.,12.)+.5)-.5)*vec2(1.45,1.6); float gr=1.-smoothstep(0.,.03,min(gd.x,gd.y));
  float dt=ns(p*5.3)*.55+ns(p*12.7)*.3+ns(p*27.)*.15; tx*=.78+.46*dt; float lm=dot(tx,vec3(.3,.55,.15)), nt=z[a].z>.1||z[a].z<-.1?1.:.45;
  tx=mix(tx,vec3(lm),.55*nt); vec3 k=mix(tx*.95,ca*(.3+min(lm,.62)),.74*nt)*(.42+vH*.5); k+=ca*cl*.12*nt+vec3(.6,.8,1.)*gr*.06; float hz=ns(p*1.7+t*.08)*.6+ns(p*3.6-t*.06)*.4; k=mix(k,k*.45+vec3(.03,.045,.07)*(.7+hz*.9),fg*(.75+.25*hz));
  k+=mix(ca*.2,mix(ca,vec3(1.),.35)*1.05,front)*line; k+=ca*glow*front*.3; k+=vec3(1.,.95,.8)*g[a]*(.1+.32*smoothstep(.55,.0,e)); if(abs(float(a)-sel)<.5) k+=ca*(.12+.05*sin(t*1.6))+vec3(.9)*line*.6;
  float ed=max(abs(p.x)/${(WW / 2 - 0.25).toFixed(2)},abs(p.y)/${(WH / 2 - 0.25).toFixed(2)}), f=1.-smoothstep(.96,1.,ed); k+=ca*.4*smoothstep(.95,.975,ed)*f; gl_FragColor=vec4(k*f,f); }`;
const _pl = {}, PALE = (o) => _pl[o] ?? (_pl[o] = new THREE.Color(OWN3(o)).lerp(new THREE.Color(0xffffff), 0.5).getHex());   // 배는 땅 색에 묻히지 않게 밝은 빛깔로
const SLOT = [[-0.7, 0.6], [0.9, 0.6], [0.1, 1.35], [-1.2, -0.45], [1.3, -0.45], [1.6, 1.3]];   // 한 땅에 모인 함대들의 자리
export class OrbitView {
  constructor() {
    const sc = (this.scene = new THREE.Scene()); sc.background = new THREE.Color(0x02060d); this.camera = new THREE.PerspectiveCamera(38, 2, 0.1, 160); this.W = this.H = 1; this.t = 0; this.p = -1; this.sel = -1; this.fsel = -1; this.O = null; this.arr = []; this.fp = {}; this.pl = null; this.bolts = []; this.shl = [];
    this.zf = this.zfT = 0.62; this.cx = this.cxT = this.cz = this.czT = 0; const arr = (f) => Array.from({ length: WZ }, f);
    this.mat = new THREE.ShaderMaterial({ transparent: true, side: THREE.DoubleSide, vertexShader: WMAP_VS, fragmentShader: WMAP_FS, uniforms: { z: { value: arr(() => new THREE.Vector4()) }, c: { value: arr(() => new THREE.Color()) }, g: { value: arr(() => 0) }, sel: { value: -1 }, t: { value: 0 }, map: { value: null }, cd: { value: null } } });
    this.hm = new THREE.ShaderMaterial({ vertexColors: true, side: THREE.DoubleSide, vertexShader: HSHIP_VS, fragmentShader: HSHIP_FS }); this.cls = {};
    const mk = (g, n, ro, o) => { const m = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial(add({ color: 0xffffff, ...o })), n); m.setColorAt(0, _c.set(0)); m.count = 0; m.frustumCulled = false; m.renderOrder = ro; sc.add(m); return m; };
    const rg = new THREE.RingGeometry(0.88, 1, 56); rg.rotateX(-PI / 2); this.ringM = mk(rg, 130, 3, { depthTest: false }); this.boltM = mk(new THREE.BoxGeometry(1, 1, 1), 160, 5); this.barM = mk(new THREE.PlaneGeometry(1, 1), 60, 7, { depthTest: false });
    this.fx = new BoardFx(); sc.add(this.fx.m); this.arrT = { value: 0 }; this.v2 = new THREE.Vector2(); this.hit = new THREE.Raycaster();
  }
  // 편마다 배의 모양: 우리와 기계제국은 제 배, 다섯 나라는 나라의 배. 이 행성에 있는 편만 만든다
  _cls(k, own) { const id = k + own; if (this.cls[id]) return this.cls[id]; const N = own > 1 ? FW.natBy(own).look : "", im = new THREE.InstancedMesh(hullGeo(k, own === -1 ? 1 : 0, 0, N).hull, this.hm, own === 1 || own === -1 ? WCAP : 70); im.setColorAt(0, _c.set(0)); im.count = 0; im.frustumCulled = false; this.scene.add(im); return (this.cls[id] = { im, n: 0, cap: own === 1 || own === -1 ? WCAP : 70 }); }
  _ship(k, own, x, y, z, yaw, s, col, b) { const q = this._cls(k, own); if (q.n >= q.cap || s < 0.02) return; _m.compose(_v.set(x, y, z), _q.setFromEuler(_e.set(0, yaw, 0)), _s.setScalar(s)); q.im.setMatrixAt(q.n, _m); q.im.setColorAt(q.n++, _c.set(col).multiplyScalar(b)); }
  _hRaw(x, z) { const s = this.p * 17 + 3, f = (a, b) => { const i = Math.floor(a), j = Math.floor(b), u = a - i, v = b - j, q = u * u * (3 - 2 * u), w = v * v * (3 - 2 * v); return lp(lp(hsh(i * 31 + j, s), hsh((i + 1) * 31 + j, s), q), lp(hsh(i * 31 + j + 1, s), hsh((i + 1) * 31 + j + 1, s), q), w); }; let y = f(x * 0.55 + 40, z * 0.55 + 40) * 0.6 + f(x * 1.3 + 80, z * 1.3 + 80) * 0.28 + f(x * 2.9 + 160, z * 2.9 + 160) * 0.12; y = Math.pow(y, 1.7) * 1.9; let m = 1; for (const P of this.P) { const dx = x - P[0], dz = z - P[1], d = dx * dx + dz * dz; if (d < 2.9) m = Math.min(m, ss(0.5, 1.7, Math.sqrt(d))); } return 0.12 + y * (0.12 + 0.88 * m); }
  hAt(x, z) { const G = this.G; if (!G) return 0.2; const u = clamp((x / WW + 0.5) * G.nx, 0, G.nx - 0.001), v = clamp((z / WH + 0.5) * G.nz, 0, G.nz - 0.001), i = u | 0, j = v | 0, a = u - i, b = v - j, w = G.nx + 1, q = j * w + i, H = G.H; return (H[q] * (1 - a) + H[q + 1] * a) * (1 - b) + (H[q + w] * (1 - a) + H[q + w + 1] * a) * b; }
  set(p, O) {
    const Zd = FW.zonesOf(p), U = this.mat.uniforms; if (this.O !== O) { this.fp = {}; this.fog = null; this.col = null; this.pl = null; this.ow = null; } this.O = O;
    if (this.p !== p) {
      this.p = p; this.P = Zd.map((d) => d.pos); if (this.tex) this.tex.dispose(); this.tex = U.map.value = planetTexture(p, 1024); if (this.gm) { this.scene.remove(this.gm); this.gm.geometry.dispose(); }
      const nx = phoneLite() ? 170 : 236, nz = Math.round(nx * 0.552), g = new THREE.PlaneGeometry(WW, WH, nx, nz); g.rotateX(-PI / 2); const q = g.attributes.position, H = new Float32Array(q.count); for (let i = 0; i < q.count; i++) q.setY(i, (H[i] = this._hRaw(q.getX(i), q.getZ(i)))); this.G = { nx, nz, H }; this.gm = new THREE.Mesh(g, this.mat); this.gm.frustumCulled = false; this.gm.renderOrder = -1; this.scene.add(this.gm);
      // 칸마다 가까운 땅 넷의 번호 (땅의 경계는 셰이더가 이 넷 가운데서 찾는다)
      const D = new Uint8Array(WCX * WCY * 4); for (let j = 0; j < WCY; j++) for (let i = 0; i < WCX; i++) { const x = ((i + 0.5) / WCX - 0.5) * WW, y = ((j + 0.5) / WCY - 0.5) * WH, L = this.P.map((P, k) => [(P[0] - x) ** 2 + (P[1] - y) ** 2, k]).sort((a, b) => a[0] - b[0]); for (let k = 0; k < 4; k++) D[(j * WCX + i) * 4 + k] = L[k][1]; }
      if (this.cd) this.cd.dispose(); this.cd = U.cd.value = new THREE.DataTexture(D, WCX, WCY, THREE.RGBAFormat); this.cd.needsUpdate = true; this.P.forEach((P, i) => U.z.value[i].set(P[0], P[1], 0, 0));
    }
    if (!this.ow) { this.ow = O.Z.map((z) => z.own); const f = O.F.find((q) => q.own === 1), P = this.P[f ? f.at : 0]; this.zf = this.zfT = 0.4; this.cxT = P[0]; this.czT = P[1]; this.init = 1; } this.aKey = "";
  }
  // ── 보는 자리 ──
  _dist(z) { const c = this.camera, tn = Math.tan(c.fov * PI / 360), r = this.rect || { w: this.W, h: this.H }; return Math.max(WW / 2 * this.H / (r.w * tn), WH / 2 * 0.86 * this.H / (r.h * tn)) * z + 0.6; }
  _clamp() { const c = this.camera, r = this.rect || { w: this.W, h: this.H }, k = Math.tan(c.fov * PI / 360) * this._dist(this.zfT) / this.H, X = Math.max(0, WW / 2 + 0.6 - k * r.w * 0.9), Z = Math.max(0, WH / 2 + 0.6 - k * r.h * 1.1); this.cxT = clamp(this.cxT, -X, X); this.czT = clamp(this.czT, -Z, Z); }
  drag(dx, dy) { const k = 2 * Math.tan(this.camera.fov * PI / 360) * this._dist(this.zf) / this.H; this.cxT -= dx * k; this.czT -= dy * k * 1.25; this._clamp(); this.cx = this.cxT; this.cz = this.czT; }
  zoomBy(k) { this.zfT = clamp(this.zfT * k, 0.26, 1.1); this._clamp(); }
  focus(i, z) { const P = this.P[i]; this.cxT = P[0]; this.czT = P[1] + 0.4; if (z) this.zfT = z; this._clamp(); }
  wide() { this.zfT = this.zfT > 0.9 ? 0.4 : 1.1; if (this.zfT < 0.9) { const f = this.O.F.find((q) => q.own === 1); if (f) this.focus(f.at); } this._clamp(); }
  _scr(x, y, z, o) { _v.set(x, y, z).project(this.camera); o.x = (_v.x * 0.5 + 0.5) * this.W; o.y = (0.5 - _v.y * 0.5) * this.H; o.on = _v.z < 1; return o; }
  project(i, o) { const P = this.P[i]; return this._scr(P[0], this.hAt(P[0], P[1]) + 0.35, P[1] - 0.55, o); }
  flScr(f, o) { const q = this.fp[f.id]; if (!q || q.s < 0.5) { o.on = false; return o; } return this._scr(q.x, this.hAt(q.x, q.z) + 0.5, q.z, o); }
  pick(px, py) { this.v2.set(px / this.W * 2 - 1, 1 - py / this.H * 2); this.hit.setFromCamera(this.v2, this.camera); const Y = this.hit.ray, k = (0.3 - Y.origin.y) / Y.direction.y; if (!(k > 0)) return -1; const x = Y.origin.x + Y.direction.x * k, z = Y.origin.z + Y.direction.z * k; if (Math.abs(x) > WW / 2 || Math.abs(z) > WH / 2) return -1; let b = -1, bd = 1e9; this.P.forEach((P, i) => { const d = Math.hypot(P[0] - x, P[1] - z); if (d < bd) { bd = d; b = i; } }); return b; }
  // 누른 곳의 우리 함대
  pickFl(px, py) { const o = {}; let b = null, bd = 40; for (const f of [FW.myF(this.O)]) { if (!f) break; this.flScr(f, o); const d = o.on ? Math.hypot(o.x - px, o.y - py) : 99; if (d < bd) { bd = d; b = f; } } return b; }
  // ── 화살 ── 함대가 갈 길. 끝이 뾰족하고 무늬가 가는 쪽으로 천천히 흐른다
  _arrows() {
    const O = this.O, L = this.pl ? [] : [...O.F.filter((f) => f.to >= 0 && f.path && (f.own === 1 || FW.vis(O, f.at) && f.k === "at")).map((f) => ({ path: f.path, c: f.own === 1 ? (f.auto ? 0x58c8ff : GOLD) : f.k === "at" && O.Z[f.to].own === 1 ? 0xff5a3c : OWN3(f.own), w: f.own === 1 ? 1 : O.Z[f.to].own === 1 ? 1 : 0.6 })), ...O.F.filter((f) => f.act === "bom" && f.tg >= 0).map((f) => ({ path: [f.at, f.tg], c: 0xff9a4a, w: 0.8 }))], key = L.map((f) => f.path.join("-") + f.c).join() + (this.pl ? "p" : ""); if (key === this.aKey) return; this.aKey = key;
    for (const m of this.arr) { this.scene.remove(m); m.geometry.dispose(); m.material.dispose(); } this.arr = [];
    for (const f of L.slice(0, WARN)) {
      const V = f.path.map((i) => new THREE.Vector3(this.P[i][0], 0, this.P[i][1])), C = V.length > 2 ? new THREE.CatmullRomCurve3(V, false, "centripetal") : new THREE.LineCurve3(V[0], V[1]), l = C.getLength(), N = 24 * (V.length - 1), ps = [], uv = [], ix = [], hd = Math.min(0.4, 0.95 / l), a = new THREE.Vector3(), b = new THREE.Vector3();
      for (let i = 0; i <= N; i++) { const u = i / N, k = lp(0.55 / l, 1 - 0.55 / l, u); C.getPointAt(k, a); C.getTangentAt(k, b); const h = u > 1 - hd, w = (h ? 0.4 * (1 - u) / hd : 0.15) * (0.6 + 0.4 * f.w), y = this.hAt(a.x, a.z) + 0.3 + Math.sin(u * PI) * 0.55, nx = -b.z, nz = b.x; ps.push(a.x + nx * w, y, a.z + nz * w, a.x - nx * w, y, a.z - nz * w); uv.push(u * l, 0, u * l, 1); if (i < N) { const q = i * 2; ix.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } }
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(ps, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix);
      const m = new THREE.Mesh(g, new THREE.ShaderMaterial(add({ side: THREE.DoubleSide, depthTest: false, uniforms: { t: this.arrT, col: { value: new THREE.Color(f.c) }, a: { value: 0 } }, vertexShader: "varying vec2 u; void main(){ u=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }", fragmentShader: "uniform float t; uniform vec3 col; uniform float a; varying vec2 u; void main(){ float s=fract(u.x*1.6-abs(u.y-.5)*.9-t*.5); float k=.55+.45*smoothstep(0.,.35,s)*(1.-smoothstep(.65,1.,s)); gl_FragColor=vec4(col*k*a,1.); }" }))); m.userData.w = 0.55 + 0.4 * f.w; m.renderOrder = 6; m.frustumCulled = false; this.scene.add(m); this.arr.push(m);
    }
  }
  // 함대의 자리: 같은 땅에 여럿이면 나란히
  _slot(f, i = f.at) { const L = this.O.F.filter((q) => q.at === i && !q.fix), k = Math.max(0, L.indexOf(f)), P = this.P[i], q = SLOT[k % 6]; return [P[0] + q[0] * 1.35, P[1] + q[1] * 1.3]; }
  // ── 지난 차례 보여 주기 ── 1) 함대가 길을 따라 간다 2) 맞붙은 곳마다 포화가 오간다 3) 이긴 편의 색이 번진다
  play(rep) {
    const O = this.O, bt = rep.bt.filter((b) => b.see), S = { t: 0, mv: {}, bt, n0: rep.n0, z0: rep.z0, bm: rep.bm || [] }; for (const m of rep.mv) { const f = O.F.find((q) => q.id === m.f), q = this.fp[m.f]; if (!f || !q || !m.path) continue; const at = rep.bt.find((b) => b.f.includes(m.f)), V = m.path.map((i) => new THREE.Vector3(this.P[i][0], 0, this.P[i][1])); V[0].set(q.x, 0, q.z); if (at) { const e = V[V.length - 1], a = V[V.length - 2], g = Math.atan2(a.z - e.z, a.x - e.x) + (at.f.indexOf(m.f) - (at.f.length - 1) / 2) * 0.95; e.x += Math.cos(g) * 2.15; e.z += Math.sin(g) * 2.05; } S.mv[m.f] = V.length > 2 ? new THREE.CatmullRomCurve3(V, false, "centripetal") : new THREE.LineCurve3(V[0], V[1]); }
    const me = FW.myF(O), id = me ? me.id : -1, mine = bt.find((b) => b.f.includes(id) || (b.df || []).includes(id)) || bt.find((b) => b.own === 1 || b.d === 1); S.T0 = S.bm.length ? 2.6 : 0; S.T1 = S.T0 + (Object.keys(S.mv).length ? 1.8 : 0.2); S.T2 = S.T1 + (mine ? 7 : bt.length ? 3.2 : 0); this.pl = S; this.mark = null; this.aKey = "";
    if (!bt.length && !S.bm.length && !Object.keys(S.mv).length) return this.skip(); const m = S.bm[0]; if (m) this.focus(m.i, 0.32); S.cam = mine ? mine.i : bt[0] ? bt[0].i : S.mv[id] ? me.at : -1; if (!m && S.cam >= 0) this.focus(S.cam, mine ? 0.3 : 0.42);
  }
  // 보여 주는 동안의 병력: 싸움이 이어지는 만큼 줄어든다
  _nOf(f) { const S = this.pl; if (!S) return f.n; const a = S.n0[f.id]; if (a === undefined) return f.n; return a + (Math.min(a, f.n) - a) * clamp((S.t - S.T1) / Math.max(0.1, S.T2 - S.T1), 0, 1); }
  skip() { if (this.pl) { this.pl = null; this.ow = this.O.Z.map((z) => z.own); this.aKey = ""; } }
  _battle(dt) {
    const S = this.pl; if (!S) return; S.t += dt; if (S.T0 && S.t > S.T0 && !S.cm) { S.cm = 1; if (S.cam >= 0) this.focus(S.cam, 0.3); }
    // 폭격: 포탄이 포물선을 그리며 날아가 터진다
    for (const m of S.bm) if (S.t < S.T0 - 0.7 && (m.bT = (m.bT || 0) - dt) <= 0) { m.bT = 0.17; const q = this.fp[m.f], P = this.P[m.i]; if (q) this.shl.push({ a: [q.x, this.hAt(q.x, q.z) + 0.5, q.z], b: [P[0] + (Math.random() - 0.5) * 1.5, this.hAt(P[0], P[1]) + 0.2, P[1] + (Math.random() - 0.5) * 1.3], u: 0, h: 1.6, c: 0xffa04a, s: 0.34 }); }
    if (S.t > S.T1 && S.t < S.T2) for (const b of S.bt) {
      // 포화는 실제 함대가 있는 곳에서 나간다. 지키는 쪽은 함대와 땅의 수비대가 함께 쏜다
      const P = this.P[b.i], u = (S.t - S.T1) / (S.T2 - S.T1), R = Math.random, y0 = this.hAt(P[0], P[1]) + 0.45, big = b.i === S.cam, at = (L, i) => { const q = L.length ? this.fp[L[(R() * L.length) | 0]] : null; return q && q.s > 0.3 ? [q.x + (R() - 0.5) * 1.1, this.hAt(q.x, q.z) + 0.45, q.z + (R() - 0.5) * 0.9] : [P[0] + (R() - 0.5) * 0.8, y0, P[1] - 0.3 + (R() - 0.5) * 0.6]; }, A = () => at(b.f), D = () => at(R() < 0.75 ? b.df || [] : []);
      if ((b.bT = (b.bT || 0) - dt) <= 0) { b.bT = big ? 0.018 + R() * 0.02 : 0.08; const sd = R() < (b.win ? 0.62 : 0.42), p = sd ? A() : D(), q = sd ? D() : A(); this.bolts.push([...p, ...q, 0, OWN3(sd ? b.own : b.d)]); if (R() < 0.45) this.fx.boom(q[0], q[1], q[2], 0.13, 3); }
      if ((b.mT = (b.mT ?? 0.5) - dt) <= 0) { b.mT = big ? 0.32 + R() * 0.3 : 0.8; const m = R() < (b.win ? 0.6 : 0.45), p = m ? A() : D(), n = big ? 3 + (R() * 3 | 0) : 2; for (let j = 0; j < n; j++) this.shl.push({ a: [p[0] + (R() - 0.5) * 0.3, p[1], p[2] + (R() - 0.5) * 0.3], b: m ? D() : A(), u: -j * 0.1, h: 0.5 + R() * 0.6, c: OWN3(m ? b.own : b.d), s: 0.26 }); }
      if ((b.fT = (b.fT ?? 0.35) - dt) <= 0) { b.fT = big ? 0.26 + R() * 0.22 : 0.5; const q = R() < (b.win ? 0.7 : 0.4) ? D() : A(); this.fx.boom(q[0], q[1], q[2], 0.3 + u * 0.16, 9); }
    }
    if (S.t >= S.T2) { for (const b of S.bt) { const P = this.P[b.i], fr = this.P[b.from[0]], a = Math.atan2(fr[1] - P[1], fr[0] - P[0]), k = b.win ? 0 : 1.1; this.fx.boom(P[0] + Math.cos(a) * k, this.hAt(P[0], P[1]) + 0.4, P[1] + Math.sin(a) * k, 0.5, 16); } this.skip(); }
  }
  // 포탄과 미사일: 연기를 끌며 날아간다
  _shells(dt) { for (let i = this.shl.length - 1; i >= 0; i--) { const s = this.shl[i]; s.u += dt / 0.95; if (s.u < 0) continue; const k = Math.min(1, s.u), x = lp(s.a[0], s.b[0], k), y = lp(s.a[1], s.b[1], k) + Math.sin(k * PI) * s.h, z = lp(s.a[2], s.b[2], k); this.fx.put(x, y, z, 0, 0.05, 0, 0.75, 0.1, 0.2, 0x9aa4ac, 0.4, 1); this.fx.put(x, y, z, 0, 0, 0, 0.34, 0.14, 0.05, s.c, 0.9); if (s.u >= 1) { this.fx.boom(s.b[0], s.b[1], s.b[2], s.s, 9); this.shl.splice(i, 1); } } }
  _bolts(dt) { let n = 0; for (let i = this.bolts.length - 1; i >= 0; i--) { const b = this.bolts[i]; b[6] += dt / 0.42; if (b[6] >= 1) { this.bolts.splice(i, 1); continue; } if (n >= 160) continue; const u = b[6], v = Math.max(0, u - 0.3); _v.set(lp(b[0], b[3], (u + v) / 2), lp(b[1], b[4], (u + v) / 2), lp(b[2], b[5], (u + v) / 2)); _v2.set(b[3], b[4], b[5]); _m.lookAt(_v, _v2, _up); _q.setFromRotationMatrix(_m); _m.compose(_v, _q, _s.set(0.055, 0.055, Math.max(0.05, Math.hypot(b[3] - b[0], b[5] - b[2]) * (u - v)))); this.boltM.setMatrixAt(n, _m); this.boltM.setColorAt(n++, _c.set(b[7]).multiplyScalar(1.5 * Math.sin(u * PI))); } this.boltM.count = n; this.boltM.instanceMatrix.needsUpdate = this.boltM.instanceColor.needsUpdate = true; }
  update(dt, rect, W, H) {
    this.W = W; this.H = H; this.rect = rect; this.t += dt; if (!this.O || !this.P) return; const O = this.O, c = this.camera, U = this.mat.uniforms; this.arrT.value = U.t.value = this.t;
    if (this.init) { this.init = 0; this._clamp(); this.cx = this.cxT; this.cz = this.czT; } const e = Math.min(1, dt * 7); this.zf += (this.zfT - this.zf) * e; this.cx += (this.cxT - this.cx) * e; this.cz += (this.czT - this.cz) * e;
    c.aspect = W / H; const d = this._dist(this.zf), up = lp(0.78, 0.98, this.zf); c.position.set(this.cx, Math.sin(up) * d, this.cz + Math.cos(up) * d); c.lookAt(this.cx, 0.1, this.cz); c.setViewOffset(W, H, W / 2 - (rect.x + rect.w / 2), H / 2 - (rect.y + rect.h / 2), W, H); c.updateProjectionMatrix(); c.updateMatrixWorld();
    this._battle(dt); this._shells(dt); this._bolts(dt); this.fx.update(dt, H); const S = this.pl; if (!S) for (const z of O.Z) this.ow[z.i] = z.own;
    // 땅의 색: 주인이 바뀌면 1초쯤 걸려 물든다
    if (!this.col) this.col = this.ow.map((o) => new THREE.Color(OWN3(o))); const F = this.fog || (this.fog = O.Z.map((_, j) => (FW.vis(O, j) ? 0 : 1))), mk = S ? null : this.mark;
    O.Z.forEach((z, i) => { this.col[i].lerp(_c.set(OWN3(this.ow[i])), Math.min(1, dt * 2.2)); U.c.value[i].copy(this.col[i]); U.z.value[i].z = this.ow[i]; F[i] += ((FW.vis(O, i) ? 0 : 1) - F[i]) * Math.min(1, dt * 2); U.z.value[i].w = F[i]; const g = mk && mk.has(i) ? 1 : 0; U.g.value[i] += (g - U.g.value[i]) * Math.min(1, dt * 5); }); U.sel.value = this.sel; this._arrows(); for (const m of this.arr) m.material.uniforms.a.value = Math.min(m.userData.w, m.material.uniforms.a.value + dt * 1.4);
    for (const k in this.cls) this.cls[k].n = 0; let nr = 0, nb = 0; const ring = (x, z, r, col, k) => { if (nr >= 130) return; _q.identity(); _m.compose(_v.set(x, this.hAt(x, z) + 0.05, z), _q, _s.set(r, 1, r)); this.ringM.setMatrixAt(nr, _m); this.ringM.setColorAt(nr++, _c.set(col).multiplyScalar(k)); };
    const bar = (x, y, z, w, col, k) => { if (nb >= 60) return; _m.compose(_v.set(x, y, z), c.quaternion, _s.set(w, 0.07, 1)); this.barM.setMatrixAt(nb, _m); this.barM.setColorAt(nb++, _c.set(col).multiplyScalar(k)); };
    // 수비대: 땅마다 작은 배 몇 척. 병력이 많을수록 늘어난다
    O.Z.forEach((z, i) => {
      const P = this.P[i], y = this.hAt(P[0], P[1]) + 0.24, w = this.ow[i], v = FW.vis(O, i), cap = FW.zonesOf(this.p)[i]; if (cap.home || cap.core || O.cap[w] === i) ring(P[0], P[1], 0.95, OWN3(w), 0.55); if (i === this.sel && !S) ring(P[0], P[1], 1.08, 0xffffff, 0.75); if (!S && w === 1 && FW.attacks(O, i).length) ring(P[0], P[1], 1.22, 0xff6a48, 0.65);
      const bt = S && S.bt.find((b) => b.i === i); if ((!w || !v) && !bt) return; const zn = bt && S.z0 ? lp(S.z0[i], bt.win ? 0 : Math.min(S.z0[i], z.n), clamp((S.t - S.T1) / (S.T2 - S.T1), 0, 1)) : z.n; if (zn < 0.4) return; const n = clamp(Math.round(zn * 0.45), 1, w > 1 && !bt ? 3 : 6), yw = w === 1 ? PI / 2 : w === -1 ? -PI / 2 : PI / 2 + ((i * 1.7) % 1) * 2; for (let j = 0; j < n; j++) { const k = j === 0 && zn > 7 ? "bat" : j < 2 && zn > 4 ? "cru" : "des", rw = Math.ceil(j / 2), sg = j % 2 ? 1 : -1; this._ship(k, w, P[0] - Math.sin(yw) * rw * 0.3 + Math.cos(yw) * sg * rw * 0.3, y + Math.sin(this.t * 0.7 + i + j) * 0.02, P[1] - 0.3 - Math.cos(yw) * rw * 0.3 - Math.sin(yw) * sg * rw * 0.3, yw, { bat: 0.72, cru: 0.54, des: 0.4 }[k] * (bt ? 1.35 : 1), PALE(w), 0.95); }
    });
    // 함대: 기함과 호위. 옮기면 길을 따라 미끄러져 간다
    for (const f of O.F) {
      const [sx, sz] = this._slot(f), q = this.fp[f.id] || (this.fp[f.id] = { x: sx, z: sz, yw: f.own === 1 ? PI / 2 : -PI / 2, s: 0 }), C = S && S.mv[f.id]; let tx = sx, tz = sz, fast = 3.4;
      if (C && S.t < S.T2) { const u = clamp((S.t - S.T0) / (S.T1 - S.T0), 0, 1); C.getPointAt(u * u * (3 - 2 * u), _v2); const dx = _v2.x - q.x, dz = _v2.z - q.z; if (Math.hypot(dx, dz) > 0.004) q.yT = Math.atan2(dx, dz); q.x = _v2.x; q.z = _v2.z; if (S.t > S.T1) { const b = S.bt.find((k) => k.f.includes(f.id)); if (b) q.yT = Math.atan2(this.P[b.i][0] - q.x, this.P[b.i][1] - q.z); } }
      else if (!S || S.t < S.T1 * 0.5 ? !S : false) { const dx = tx - q.x, dz = tz - q.z, l = Math.hypot(dx, dz), v = Math.min(l, dt * fast * Math.max(1, l * 0.6)); if (l > 0.02) { q.x += dx / l * v; q.z += dz / l * v; if (l > 0.3) q.yT = Math.atan2(dx, dz); } }
      let da = (q.yT ?? q.yw) - q.yw; da = Math.atan2(Math.sin(da), Math.cos(da)); q.yw += da * Math.min(1, dt * 5); const inb = S && S.bt.find((b) => b.f.includes(f.id) || (b.df || []).includes(f.id)), see = inb || !f.fix && (f.own === 1 || FW.vis(O, f.at)); q.s += ((see ? 1 : 0) - q.s) * Math.min(1, dt * 3.5); if (q.s < 0.03) continue;
      const y = this.hAt(q.x, q.z) + 0.42, sn = Math.sin(q.yw), cs = Math.cos(q.yw), k = this._nOf(f) / f.m, mine = f.own === 1 && !f.auto, war = inb && S.t > S.T1 ? Math.min(1, (S.t - S.T1) * 1.2) : 0, sx2 = war * Math.sin(this.t * 1.15 + f.id * 2.3) * 0.34, qx = q.x + cs * sx2 + sn * war * Math.sin(this.t * 0.8 + f.id) * 0.16, qz = q.z - sn * sx2 + cs * war * Math.sin(this.t * 0.8 + f.id) * 0.16, col = mine ? GOLD : OWN3(f.own), N = f.sh ? Math.max(1, Math.round(k * f.sh)) : 1 + Math.round(k * 5), kz = f.sh ? 0.68 : 1, on = f.id === this.fsel;
      if (S && q.N > N) for (let j = N; j < q.N; j++) { const rw = Math.ceil(j / 2), sg = j % 2 ? 1 : -1; this.fx.boom(qx - sn * rw * 0.42 * kz + cs * sg * rw * 0.36 * kz, y, qz - cs * rw * 0.42 * kz - sn * sg * rw * 0.36 * kz, 0.34, 14); } q.N = N;
      for (let j = 0; j < N; j++) { const kd = j === 0 ? (f.r === "air" ? "car" : f.sh && f.r !== "main" ? "bat" : "flag") : j < 3 ? (f.r === "fast" ? "des" : "cru") : "des", rw = Math.ceil(j / 2), sg = j % 2 ? 1 : -1, u = (-rw * 0.42 + (j > 4 ? 1.1 : 0)) * kz, w = sg * (rw * 0.36 + (j > 4 ? -0.5 : 0)) * kz; this._ship(kd, f.own, qx + sn * u + cs * w, y + Math.sin(this.t * 0.8 + f.id + j) * 0.025, qz + cs * u - sn * w, q.yw, { flag: 1.5, bat: 1.35, car: 1.4, cru: 0.78, des: 0.56 }[kd] * q.s * kz, mine ? col : PALE(f.own), mine ? 1.25 : 1.05); }
      ring(q.x, q.z, 0.8 * q.s * kz, col, on ? 1 : 0.4); if (on) ring(q.x, q.z, 0.93 * q.s, 0xffffff, 0.6); if (this.zf < 0.8 && q.s > 0.7 && (mine || k < 0.95)) { bar(q.x, y + 0.55, q.z, 1, 0x0c1a28, 1); bar(q.x - 0.5 * (1 - k), y + 0.551, q.z + 0.002, k, col, 0.7); }
    }
    for (const id in this.fp) if (!O.F.some((f) => f.id === +id)) delete this.fp[id];
    for (const k in this.cls) { const q = this.cls[k]; q.im.count = q.n; q.im.instanceMatrix.needsUpdate = true; if (q.n) q.im.instanceColor.needsUpdate = true; } for (const [m, n] of [[this.ringM, nr], [this.barM, nb]]) { m.count = n; m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true; }
  }
  dispose() { if (this.tex) this.tex.dispose(); if (this.cd) this.cd.dispose(); this.scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); if (o.isInstancedMesh) o.dispose(); }); }
}
const _up = new THREE.Vector3(0, 1, 0);
// 행성의 색: 낮은 곳 · 중간 · 높은 곳 · 빛나는 틈
const GCOL = [[0x3a342f, 0x7d736a, 0xc9bfb2, 0xffb060], [0x4a1d0a, 0xa8622a, 0xe8b468, 0xff5a18], [0x0d3a66, 0x3f6b35, 0xe6ecee, 0xffd890], [0x4a1a10, 0xa84a26, 0xe0a070, 0xff9a50], [0x6a3a24, 0xc08a5c, 0xf0dcc0, 0xff8a50], [0x5a4a34, 0xb89c6c, 0xf2e6c8, 0xbfe8ff], [0x0c2358, 0x2f6cb8, 0xd4f0ff, 0x58d8ff]].map((a) => a.map((c) => new THREE.Color(c)));
class Ground {
  constructor(p, terr, seed) {
    this.p = p; this.terr = terr; this.seed = seed & 255; this.group = new THREE.Group(); const T = FW.FF.TERR[p]; this.look = terr.map((k) => (k ? T[k - 1].look : ""));
    this.cr = []; for (let i = 0; i < (p === 0 ? 90 : p === 3 ? 24 : 0); i++) this.cr.push([hsh(i, seed) * 21 - 10.5, hsh(i, seed + 7) * 13.6 - 6.8, 0.12 + hsh(i, seed + 3) ** 3 * 0.75]);
    // 높이는 격자에 한 번만 셈해 두고 그 사이는 이어서 읽는다
    this.gw = 232; this.gd = 150; this.gx = -10.6; this.gz = -6.85; this.gs = 0.0918; this.H = new Float32Array(this.gw * this.gd); this.E = new Float32Array(this.gw * this.gd); for (let j = 0; j < this.gd; j++) for (let i = 0; i < this.gw; i++) { const x = this.gx + i * this.gs, z = this.gz + j * this.gs, y = this._h(x, z), m = 0.45 + 0.9 * fb2(x * 0.24 + 9, z * 0.24 + 4, this.seed + 40, 2); this.H[j * this.gw + i] = y > 0 ? y * [1.65, 1.5, 1.55, 1.55, 1.55, 1.6, 1.3][p] * (0.35 + m * 0.75) : y * 1.6; this.E[j * this.gw + i] = this.e; }
    this._shade();
    this._mesh(); this._props();
  }
  h(x, z) { const w = this.gw, u = clamp((x - this.gx) / this.gs, 0, w - 1.001), v = clamp((z - this.gz) / this.gs, 0, this.gd - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, q = j * w + i, L = (A) => (A[q] * (1 - a) + A[q + 1] * a) * (1 - b) + (A[q + w] * (1 - a) + A[q + w + 1] * a) * b; this.e = L(this.E); return L(this.H); }
  // 그늘: 낮게 뜬 해 쪽으로 더듬어 가려지는 만큼 어둡게 하고, 둘레보다 낮은 골은 조금 더 어둡게 한다. T 는 함선이 넘어갈 높이(둘레에서 가장 높은 곳)
  _shade() {
    const w = this.gw, d = this.gd, H = this.H, S = (this.S = new Float32Array(w * d)), at = (i, j) => H[clamp(j, 0, d - 1) * w + clamp(i, 0, w - 1)]; const sx = -0.83, sz = 0.56, sl = 0.62 * this.gs;
    for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) { const y = H[j * w + i]; let k = 1; for (let n = 1.5; n < 34; n *= 1.16) { const g = (y + n * sl - at(Math.round(i + sx * n), Math.round(j + sz * n))) / (n * this.gs * 0.16) + 1; if (g < k) { k = g; if (k <= 0) { k = 0; break; } } } const m = (at(i - 5, j) + at(i + 5, j) + at(i, j - 5) + at(i, j + 5) + at(i - 9, j - 9) + at(i + 9, j + 9) + at(i - 9, j + 9) + at(i + 9, j - 9)) / 8; S[j * w + i] = (0.3 + 0.7 * k) * clamp(1 - (m - y) * 0.75, 0.45, 1.1); }
    const q = 4, tw = (this.tw = Math.ceil(w / q)), td = (this.td = Math.ceil(d / q)), A = new Float32Array(tw * td); for (let j = 0; j < d; j++) for (let i = 0; i < w; i++) { const n = ((j / q) | 0) * tw + ((i / q) | 0); if (H[j * w + i] > A[n]) A[n] = H[j * w + i]; }
    const T = (this.T = new Float32Array(tw * td)); for (let j = 0; j < td; j++) for (let i = 0; i < tw; i++) { let a = 0, n = 0; for (let v = -1; v < 2; v++) for (let u = -1; u < 2; u++) { const I = i + u, J = j + v; if (I < 0 || J < 0 || I >= tw || J >= td) continue; a += A[J * tw + I]; n++; } T[j * tw + i] = a / n; }
  }
  top(x, z) { const w = this.tw, u = clamp((x - this.gx) / this.gs / 4 - 0.5, 0, w - 1.001), v = clamp((z - this.gz) / this.gs / 4 - 0.5, 0, this.td - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, q = j * w + i, T = this.T; return (T[q] * (1 - a) + T[q + 1] * a) * (1 - b) + (T[q + w] * (1 - a) + T[q + w + 1] * a) * b; }
  sh(x, z) { return this.S[clamp(Math.round((z - this.gz) / this.gs), 0, this.gd - 1) * this.gw + clamp(Math.round((x - this.gx) / this.gs), 0, this.gw - 1)]; }
  // 높이 (판의 위치 x, z → 높이). e 에는 빛나는 틈의 세기를 담는다
  _h(x, z) {
    const p = this.p, s = this.seed; let hi = 0, pit = 0, dh = 9, ci = 0; for (let i = 0; i < HN_; i++) { const L = this.look[i]; if (L !== "high" && L !== "pit") continue; const d = Math.hypot(x - HXY[i][0], z - HXY[i][1]); if (d > 1.35) continue; const w = 1 - ss(0.15, 1.3, d); if (L === "high") { if (w > hi) { hi = w; dh = d; ci = i; } } else pit = Math.max(pit, w); }
    let y; this.e = 0;
    if (p === 0) { y = fb2(x * 0.7, z * 0.7, s) * 0.35; for (const [a, b, r] of this.cr) { const d = Math.hypot(x - a, z - b) / r; if (d < 1.5) y += r * (d < 1 ? -0.34 * (1 - d * d) + 0.12 * d ** 6 : 0.12 * (1 - ss(1, 1.5, d))); } y += hi * (0.25 + 0.75 * ss(0.35, 0.5, fb2(x * 1.1, z * 1.1, s + 4))) - pit * 0.55; }
    else if (p === 1) { const r = rg2(x * 0.55, z * 0.55, s, 4); y = fb2(x * 0.6, z * 0.6, s) * 0.45; this.e = ss(0.62, 0.8, r) * (0.25 + pit); y -= ss(0.55, 0.85, r) * 0.12 + pit * 0.35; }
    else if (p === 2) { y = (fb2(x * 0.42, z * 0.42, s, 5) - 0.47) * 1.5 + hi * (0.3 + 0.9 * rg2(x * 1.3, z * 1.3, s)) - pit * 0.6; if (y < 0) y = Math.max(-0.02, y * 0.04); }
    else if (p === 3) { y = fb2(x * 0.5, z * 0.5, s) * 0.8; const c = rg2(x * 0.32 + 2, z * 0.5, s + 9, 3); y -= ss(0.58, 0.74, c) * 0.4 + pit * 0.75 * ss(0.3, 0.6, rg2(x * 0.7, z * 0.7, s + 2) + pit * 0.4); y = lp(y, Math.round(y * 9) / 9, 0.72); for (const [a, b, r] of this.cr) { const d = Math.hypot(x - a, z - b) / (r * 0.7); if (d < 1) y -= r * 0.2 * (1 - d * d); } }
    else if (p === 4) { const w = fb2(x * 0.35, z * 0.8, s, 4); y = (Math.sin(z * 2.3 + w * 5) * 0.5 + 0.5) * 0.18 + fb2(x * 1.1, z * 2.2, s + 3) * 0.28 + hi * (0.35 + 0.8 * fb2(x * 1.7, z * 1.7, s + 5)) - pit * 0.5; }
    else if (p === 5) { const d = Math.hypot(x + 3, z + 17); y = (vn2(d * 6.5, 0.5, s) * 0.16 + vn2(d * 17, 3.5, s) * 0.07) + fb2(x * 0.7, z * 0.7, s) * 0.12 + hi * (0.35 + 0.7 * fb2(x * 1.5, z * 1.5, s + 5)) - pit * 0.5 - (vn2(d * 1.7, 9.5, s) > 0.74 ? 0.16 : 0); }
    else { const r = rg2(x * 0.9, z * 0.9, s); y = r * 0.42 + hi * (0.2 + 1.15 * r * r + 0.3 * vn2(x * 5, z * 5, s)) - pit * 0.6; this.e = ss(0.12, 0.02, r) * 0.4; }
    if ((p === 1 || p === 3) && hi > 0) { const k = clamp(1 - dh / 1.05, 0, 1); y += k ** 1.5 * 1.15 * (0.85 + 0.3 * vn2(x * 4, z * 4, s + ci)); if (dh < 0.24) { y -= (0.24 - dh) * 2.4; this.e = p === 1 ? ss(0.22, 0.08, dh) : 0; } }
    return y;
  }
  col(x, z, y, sl, o) {
    const p = this.p, C = GCOL[p], s = this.seed, n = vn2(x * 6, z * 6, s + 8) * 0.18; let t = clamp(y * 0.75 + 0.18 + n, 0, 1), k = 1;
    if (p === 2) { if (y <= 0.001) { o.copy(C[0]).multiplyScalar(0.75 + vn2(x * 1.5, z * 1.5, s) * 0.6); return o; } t = clamp(0.42 + y * 0.55 + n * 0.6, 0.42, 1); if (sl > 0.5 && y > 0.25) k = 0.75; }
    else if (p === 4 || p === 5) { const d = p === 5 ? Math.hypot(x + 3, z + 17) * 3.1 : z * 1.9 + fb2(x * 0.35, z * 0.8, s, 4) * 5; t = clamp(vn2(d, 1.5, s) * 0.8 + vn2(d * 3.1, 4.5, s) * 0.3 + y * 0.25 - 0.05, 0, 1); }
    else if (p === 3) t = clamp(t + (vn2(0.5, y * 14, s) - 0.5) * 0.3, 0, 1);
    return o.copy(t < 0.5 ? C[0] : C[1]).lerp(t < 0.5 ? C[1] : C[2], t < 0.5 ? t * 2 : t * 2 - 1).multiplyScalar(k * (0.86 + n));
  }
  _mesh() {
    const N = 9, P = [], NM = [], CO = [], HD = [], IX = [], c = new THREE.Color(), G = GCOL[this.p][3], e = 0.09, A = HGS * Math.sqrt(3) / 2;
    const cn = Array.from({ length: 6 }, (_, i) => [Math.cos(i * PI / 3) * HGS, Math.sin(i * PI / 3) * HGS]);
    let SHV = 1; const SH = [], put = (x, z, id, ed, down) => { SHV = 0.6;
      const y = down ? -1.9 : this.h(x, z), g = down ? 0 : this.e; let nx = 0, ny = 1, nz = 0; if (!down) { nx = (this.h(x - e, z) - this.h(x + e, z)) / (2 * e); nz = (this.h(x, z - e) - this.h(x, z + e)) / (2 * e); const l = Math.hypot(nx, 1, nz); nx /= l; ny = 1 / l; nz /= l; this.col(x, z, y * 0.6, 1 - ny, c); SHV = this.sh(x, z); if (this.p === 2 && y > 0.01 && y < 0.3 && vn2(x * 1.3, z * 1.3, this.seed + 21) > 0.62 && hsh((x * 90) | 0, (z * 90) | 0) > 0.8) c.lerp(G, 0.7).multiplyScalar(1.25); c.r += G.r * g * 1.3; c.g += G.g * g * 1.3; c.b += G.b * g * 1.3; } else c.setRGB(0.01, 0.02, 0.035);
      P.push(x, y, z); SH.push(SHV); NM.push(nx, ny, nz); CO.push(c.r, c.g, c.b); HD.push(id, ed); return P.length / 3 - 1;
    };
    for (let i = 0; i < HN_; i++) {
      const [cx, cz] = HXY[i];
      for (let q = 0; q < 6; q++) {
        const a = cn[q], b = cn[(q + 1) % 6], id = []; for (let r = 0; r <= N; r++) for (let k = 0; k <= r; k++) { const u = r / N, v = r ? k / r : 0; id.push(put(cx + (a[0] + (b[0] - a[0]) * v) * u, cz + (a[1] + (b[1] - a[1]) * v) * u, i, A * (1 - u))); }
        const at = (r, k) => id[r * (r + 1) / 2 + k]; for (let r = 0; r < N; r++) for (let k = 0; k <= r; k++) { IX.push(at(r, k), at(r + 1, k + 1), at(r + 1, k)); if (k < r) IX.push(at(r, k), at(r, k + 1), at(r + 1, k + 1)); }
        const mx = cx + (a[0] + b[0]), mz = cz + (a[1] + b[1]); if (HXY.some((h) => Math.hypot(h[0] - mx, h[1] - mz) < 0.2)) continue;   // 이웃이 없는 변: 흙벽을 세운다
        let l0 = -1, d0 = -1; for (let k = 0; k <= N; k++) { const x = cx + a[0] + (b[0] - a[0]) * k / N, z = cz + a[1] + (b[1] - a[1]) * k / N, t = put(x, z, i, 9), d = put(x, z, i, 9, 1); const L = Math.hypot(mx - cx, mz - cz); for (const w of [t, d]) { NM[w * 3] = (mx - cx) / L; NM[w * 3 + 1] = 0; NM[w * 3 + 2] = (mz - cz) / L; } for (let j = 0; j < 3; j++) CO[t * 3 + j] *= 0.55; if (k) IX.push(l0, t, d0, t, d, d0); l0 = t; d0 = d; }
      }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(NM, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(CO, 3)); g.setAttribute("sh", new THREE.Float32BufferAttribute(SH, 1)); g.setAttribute("hd", new THREE.Float32BufferAttribute(HD, 2)); g.setIndex(IX);
    this.hx = Array.from({ length: HN_ }, () => new THREE.Vector4(0.6, 0.8, 0.9, 0.2));
    const m = (this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { hx: { value: this.hx }, sc: { value: (this.sc = Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, 0, 0))) }, rg: { value: (this.rg = Array.from({ length: 3 }, () => new THREE.Vector4(0, 0, 0, 0))) }, ti: { value: 0 } }, vertexShader: "attribute vec3 color; attribute vec2 hd; attribute float sh; varying float vS; varying vec3 vC; varying vec3 vN; varying vec2 vH; varying vec3 vP; void main(){ vS = sh; vC = color; vN = normal; vH = hd; vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: `#define BUMP ${[1.1, 1, 0.5, 1, 0.35, 0.5, 0.7][this.p].toFixed(2)}\n uniform vec4 hx[${HN_}]; uniform vec4 sc[6]; uniform vec4 rg[3]; varying float vS; varying vec3 vC; varying vec3 vN; varying vec2 vH; varying vec3 vP; float hs(vec2 p){ p = fract(p * vec2(0.1031, 0.1127)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.13); } float ns(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hs(i), hs(i + vec2(1, 0)), f.x), mix(hs(i + vec2(0, 1)), hs(i + vec2(1, 1)), f.x), f.y); } void main(){ vec3 n = normalize(vN); vec2 bp = vP.xz + vP.y * vec2(0.7, 0.4); float b0 = ns(bp * 9.0) + 0.5 * ns(bp * 23.0), bk = BUMP * (1.0 - smoothstep(0.02, 0.07, fwidth(bp.x) + fwidth(bp.y))); if (vH.y > 5.0) b0 = ns(vec2(bp.x * 2.0, vP.y * 14.0)) * 1.4; n = normalize(n - vec3(ns(bp * 9.0 + vec2(0.35, 0.0)) + 0.5 * ns(bp * 23.0 + vec2(0.35, 0.0)) - b0, 0.0, ns(bp * 9.0 + vec2(0.0, 0.35)) + 0.5 * ns(bp * 23.0 + vec2(0.0, 0.35)) - b0) * bk * step(vH.y, 5.0)); float d = max(0.0, dot(n, normalize(vec3(-0.62, 0.55, 0.42)))) * vS, r = max(0.0, dot(n, normalize(vec3(0.8, 0.25, -0.5)))); vec3 c = vC * (0.13 * vS + 0.03 + d * 1.18) * (0.8 + 0.27 * b0) + vec3(0.10, 0.2, 0.3) * r * 0.35; vec4 h = hx[int(vH.x + 0.5)]; float w = fwidth(vH.y), l = 1.0 - smoothstep(0.018, 0.024 + w * 1.5, vH.y), g = exp(-vH.y * 5.5) * step(vH.y, 5.0); c = mix(c, h.rgb, clamp(l * (0.25 + h.a * 0.7) + (g * 0.5 + 0.1 * step(vH.y, 5.0)) * max(0.0, h.a - 0.22), 0.0, 0.92)); for (int i = 0; i < 6; i++) { float q = length(vP.xz - sc[i].xy) / max(0.01, sc[i].z), b = (1.0 - smoothstep(0.35, 1.0, q + 0.12 * sin(vP.x * 9.0 + vP.z * 7.0))) * step(0.01, sc[i].z); c = mix(c, vec3(0.02, 0.018, 0.016), b * 0.75) + vec3(1.0, 0.3, 0.06) * b * b * b * sc[i].w * sc[i].w * 0.4; } for (int i = 0; i < 3; i++) { float q = length(vP.xz - rg[i].xy), e = 1.0 - smoothstep(0.0, 0.09, abs(q - rg[i].z)), b = 1.0 - smoothstep(rg[i].z - 0.02, rg[i].z, q); c += (i == 0 ? vec3(1.0, 0.56, 0.16) : vec3(1.0, 0.6, 0.3)) * rg[i].w * smoothstep(-0.32, -0.12, vP.y) * (e * 0.8 + (i == 0 ? b * 0.2 : 0.0)); } gl_FragColor = vec4(c, 1.0); }` })));
    this.group.add(m);
  }
  // 땅에 붙은 것들: 바위 · 숲 · 얼음 기둥. 해를 받는 쪽만 밝고 산그늘에 들면 어두워진다
  _scatter() {
    const p = this.p, K = [340, 260, 620, 340, 130, 200, 330][p] * (phoneLite() ? 0.6 : 1) | 0, L = []; for (let i = 0; L.length < K && i < K * 4; i++) { const h = (hsh(i, this.seed + 61) * HN_) | 0, a = hsh(i, this.seed + 62) * PI * 2, d = Math.sqrt(hsh(i, this.seed + 63)) * 0.86, x = HXY[h][0] + Math.cos(a) * d, z = HXY[h][1] + Math.sin(a) * d, y = this.h(x, z), q = hsh(i, this.seed + 64); if (p === 2 && (y < 0.06 || y > 0.55 || vn2(x * 1.1, z * 1.1, this.seed + 71) < 0.42)) continue; if (p !== 2 && vn2(x * 0.9, z * 0.9, this.seed + 71) < 0.4) continue; L.push([x, y, z, q, a]); } if (!L.length) return;
    const tree = p === 2, ice = p === 6 || p === 5, g = tree ? new THREE.ConeGeometry(0.5, 1.5, 5) : ice ? new THREE.ConeGeometry(0.42, 1.7, 5) : new THREE.DodecahedronGeometry(0.6, 0); if (tree || ice) g.translate(0, 0.65, 0);
    const im = new THREE.InstancedMesh(g, new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true }), L.length), c = new THREE.Color(), b = tree ? new THREE.Color(0x2f5a2a) : ice ? new THREE.Color(p === 6 ? 0xa8dcff : 0xf0ead8) : GCOL[p][1].clone().lerp(GCOL[p][0], 0.25);
    L.forEach(([x, y, z, q, a], i) => { const l = tree ? 0.05 + q * 0.06 : 0.045 + q ** 4 * 0.2; _m.compose(_v.set(x, y - l * 0.1, z), _q.setFromEuler(_e.set(tree ? 0 : (q - 0.5) * 0.7, a, tree ? 0 : (((q * 13) % 1) - 0.5) * 0.7)), _s.set(l, l * (tree ? 1.1 : ice ? 1.2 : 0.8), l)); im.setMatrixAt(i, _m); im.setColorAt(i, c.copy(b).multiplyScalar((0.35 + 0.65 * this.sh(x, z)) * (0.8 + 0.4 * ((q * 7) % 1)))); }); im.frustumCulled = false; this.group.add(im);
  }
  _props() {
    this._scatter(); const R = [], W = [], V = [], s = this.seed; this.look.forEach((L, i) => { const [cx, cz] = HXY[i], n = L === "rock" ? 11 : L === "wreck" ? 4 : L === "veil" ? 20 : 0; for (let j = 0; j < n; j++) { const a = hsh(i * 31 + j, s) * PI * 2, d = Math.sqrt(hsh(i * 17 + j, s + 5)) * 0.8, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d, q = hsh(i * 7 + j, s + 9); (L === "rock" ? R : L === "wreck" ? W : V).push([x, z, q, a]); } });
    const add_ = (im, f, L) => { L.forEach((q, i) => { f(q, i); im.setMatrixAt(i, _m); }); im.frustumCulled = false; this.group.add(im); return im; };
    if (R.length) { const g = new THREE.IcosahedronGeometry(1, 1), A = g.attributes.position; for (let i = 0; i < A.count; i++) { const k = 0.72 + 0.5 * vn2(A.getX(i) * 1.7 + 5, A.getY(i) * 1.7 + A.getZ(i) * 2.3 + 5, 3); A.setXYZ(i, A.getX(i) * k * 1.2, A.getY(i) * k * 0.8, A.getZ(i) * k); } g.computeVertexNormals(); const c = GCOL[this.p][1].clone().lerp(new THREE.Color(this.p > 4 ? 0xe4f4ff : 0x9a9088), 0.55); this.rk = R; this.rkM = add_(new THREE.InstancedMesh(g, new THREE.MeshLambertMaterial({ color: c, flatShading: true }), R.length), () => _m.identity(), R); }
    if (W.length) add_(new THREE.InstancedMesh(hullGeo("cru", 0, 0).hull, new THREE.MeshLambertMaterial({ color: 0x9c8672, side: THREE.DoubleSide, flatShading: true }), W.length), ([x, z, q, a]) => { const l = 0.7 + q * 0.6; _m.compose(_v.set(x, this.h(x, z) + 0.1, z), _q.setFromEuler(_e.set(0.3 + q, a, 0.5 - q * 1.4)), _s.set(l, l, l)); }, W);
    if (V.length) {
      const g = new THREE.InstancedBufferGeometry(), b = new THREE.PlaneGeometry(1, 1); g.index = b.index; g.setAttribute("position", b.attributes.position); g.setAttribute("uv", b.attributes.uv); const O = new Float32Array(V.length * 4); V.forEach(([x, z, q], i) => O.set([x, this.h(x, z) + 0.1 + q * 0.3, z, 0.55 + q * 0.75], i * 4)); g.setAttribute("o", new THREE.InstancedBufferAttribute(O, 4)); g.instanceCount = V.length;
      const c = [0xffd8a0, 0xd8b43c, 0xf4f8fc, 0xc87848, 0xf4dcc0, 0xe4f2ff, 0x7cc4ff][this.p]; this.vl = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: { value: 0 }, c: { value: new THREE.Color(c) } }, vertexShader: "attribute vec4 o; uniform float t; varying vec2 vU; varying float vS; void main(){ vU = uv; vS = fract(o.w * 7.3) * 6.28; vec4 p = modelViewMatrix * vec4(o.xyz + vec3(sin(t * 0.13 + vS), 0.0, cos(t * 0.11 + vS)) * 0.12, 1.0); p.xy += position.xy * o.w * vec2(1.25, 0.7); gl_Position = projectionMatrix * p; }", fragmentShader: "uniform vec3 c; varying vec2 vU; varying float vS; void main(){ vec2 q = vU * 2.0 - 1.0; float a = atan(q.y, q.x), r = length(q) * (1.0 + 0.16 * sin(a * 3.0 + vS) + 0.1 * sin(a * 7.0 - vS * 2.0)); float k = 1.0 - smoothstep(0.15, 1.0, r); gl_FragColor = vec4(c * (0.62 + 0.38 * vU.y), k * k * 0.34); }" })); this.vl.frustumCulled = false; this.vl.renderOrder = 2; this.group.add(this.vl);
    }
  }
  update(t) {
    if (this.vl) this.vl.material.uniforms.t.value = t;
    if (this.rkM) { this.rk.forEach(([x, z, q, a], i) => { const l = 0.05 + q * q * 0.17; _m.compose(_v.set(x, this.top(x, z) + 0.2 + ((q * 7.7) % 1) * 0.5 + Math.sin(t * 0.4 + a * 3) * 0.03, z), _q.setFromEuler(_e.set(t * 0.07 * (q - 0.5) + a, t * 0.09 + a, 0)), _s.set(l, l, l)); this.rkM.setMatrixAt(i, _m); }); this.rkM.instanceMatrix.needsUpdate = true; }
  }
  dispose() { this.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); if (o.isInstancedMesh) o.dispose(); }); }
}
// ── 판 위의 알갱이: 불꽃 · 연기 · 눈 · 재 · 모래 ── a 가 0 이면 빛(더하기), 1 이면 연기(덮기). 밝기는 0.3초 넘게 걸려 오르내린다
const PTN = 1500;
class BoardFx {
  constructor() {
    this.L = []; this.lite = phoneLite() ? 0.55 : 1; const g = new THREE.BufferGeometry(), at = (n, k) => g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(PTN * k), k).setUsage(THREE.DynamicDrawUsage)); at("position", 3); at("c", 4); at("z", 1);
    this.m = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { h: { value: 400 } }, vertexShader: "attribute vec4 c; attribute float z; uniform float h; varying vec4 vC; void main(){ vC = c; vec4 p = modelViewMatrix * vec4(position, 1.0); gl_PointSize = clamp(z * h * projectionMatrix[1][1] / -p.z, 1.0, 180.0); gl_Position = projectionMatrix * p; }", fragmentShader: "varying vec4 vC; void main(){ float r = length(gl_PointCoord - 0.5) * 2.0, k = 1.0 - smoothstep(0.0, 1.0, r); k *= k; gl_FragColor = vec4(vC.rgb * k, vC.a * k); }" })); this.m.frustumCulled = false; this.m.renderOrder = 7;
  }
  put(x, y, z, vx, vy, vz, life, s0, s1, col, k, a = 0, g = 0) { if (this.L.length < PTN) this.L.push({ x, y, z, vx, vy, vz, t: 0, life, s0, s1, r: ((col >> 16) & 255) / 255, g: ((col >> 8) & 255) / 255, b: (col & 255) / 255, k, a, gr: g }); }
  update(dt, H) {
    const P = this.m.geometry.attributes, p = P.position.array, c = P.c.array, z = P.z.array; let n = 0; this.m.material.uniforms.h.value = H * 0.5 * Math.min(2, devicePixelRatio || 1);
    for (let i = this.L.length - 1; i >= 0; i--) { const q = this.L[i]; q.t += dt; if (q.t >= q.life) { this.L[i] = this.L[this.L.length - 1]; this.L.pop(); continue; } q.vy -= q.gr * dt; const f = Math.exp(-dt * 0.8); q.vx *= f; q.vz *= f; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; }
    for (const q of this.L) { const u = q.t / q.life, k = Math.min(1, q.t / 0.32) * (1 - u) ** 1.2 * q.k, o = q.a ? k : 1; p[n * 3] = q.x; p[n * 3 + 1] = q.y; p[n * 3 + 2] = q.z; c[n * 4] = q.r * k; c[n * 4 + 1] = q.g * k; c[n * 4 + 2] = q.b * k; c[n * 4 + 3] = q.a * o; z[n++] = q.s0 + (q.s1 - q.s0) * u; }
    this.m.geometry.setDrawRange(0, n); P.position.needsUpdate = P.c.needsUpdate = P.z.needsUpdate = true;
  }
  // 폭발: 불덩이 + 연기 + 튀는 불똥. s 는 크기
  boom(x, y, z, s, n) { n = Math.ceil(n * this.lite); const R = Math.random; for (let i = 0; i < n; i++) { const a = R() * 6.283, v = s * (0.3 + R() * 0.9), u = R(); this.put(x + (R() - 0.5) * s * 0.4, y, z + (R() - 0.5) * s * 0.4, Math.cos(a) * v, s * (0.2 + u * 0.9), Math.sin(a) * v, 0.8 + R() * 0.7, s * 0.35, s * 1.1, i % 3 ? 0xff8a3a : 0xffc878, 0.6); if (i % 2) this.put(x + (R() - 0.5) * s * 0.6, y, z + (R() - 0.5) * s * 0.6, Math.cos(a) * v * 0.5, s * (0.25 + u * 0.4), Math.sin(a) * v * 0.5, 1.8 + R() * 1.6, s * 0.5, s * 1.7, 0x2a2624, 0.5, 1); if (i % 3 === 0) this.put(x, y, z, Math.cos(a) * v * 2.4, s * (0.8 + R() * 1.4), Math.sin(a) * v * 2.4, 0.8 + R() * 0.8, 0.06, 0.03, 0xffd08a, 0.9, 0, 1.6); } }
}
const _bA = new THREE.Vector3(), _bB = new THREE.Vector3();
export class BoardView {
  constructor() {
    const sc = (this.scene = new THREE.Scene()); sc.background = new THREE.Color(0x02060d); this.camera = new THREE.PerspectiveCamera(40, 2, 0.1, 120); this.W = this.H = 1; this.t = 0; this.yaw = 0; this.yawT = 0; this.zoom = 1; this.B = null; this.bolts = []; this.booms = []; this.vis = [];
    this.lift = 0.95; this.gr = null; this.px = this.pz = this.pxT = this.pzT = 0; const sun = new THREE.DirectionalLight(0xfff0dc, 2.4); sun.position.set(-6, 5.5, 4); sc.add(sun, new THREE.AmbientLight(0x6a86a0, 0.9));
    const hm = (this.mat = new THREE.ShaderMaterial({ vertexColors: true, side: THREE.DoubleSide, vertexShader: HSHIP_VS, fragmentShader: HSHIP_FS })); this.cls = {};
    for (const k of BKS) for (const e of [0, 1]) { const g = hullGeo(k, e, 0), n = k === "sta" ? 1 : 60, im = new THREE.InstancedMesh(g.hull, hm, n); im.setColorAt(0, _c.set(0)); im.count = 0; im.frustumCulled = false; sc.add(im); if (g.glow) g.glow.dispose(); this.cls[k + e] = { im, n: 0, cap: n }; }
    const bx = new THREE.BoxGeometry(1, 1, 1), mk = (g, n, ro) => { const m = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial(add({ color: 0xffffff })), n); m.count = 0; m.frustumCulled = false; m.renderOrder = ro; m.setColorAt(0, _c.set(0)); sc.add(m); return m; };
    { const cg = new THREE.CylinderGeometry(0.5, 0.5, 1, 8, 1, true); cg.rotateX(PI / 2); this.beamM = mk(cg, BSEG, 5); this.beamM.material.dispose(); this.beamM.material = new THREE.ShaderMaterial(add({ vertexShader: "varying vec3 vN; varying vec3 vV; varying vec3 vC; varying float vZ; void main(){ mat4 im = modelViewMatrix * instanceMatrix; vec4 p = im * vec4(position, 1.0); vec3 ax = normalize((im * vec4(0.0, 0.0, 1.0, 0.0)).xyz); vN = normalize(mat3(im) * vec3(normal.xy, 0.0)); vec3 v = normalize(-p.xyz); vV = normalize(v - ax * dot(v, ax)); vC = instanceColor; vZ = position.z; gl_Position = projectionMatrix * p; }", fragmentShader: "varying vec3 vN; varying vec3 vV; varying vec3 vC; varying float vZ; void main(){ float f = max(0.0, dot(normalize(vN), normalize(vV))); float e = smoothstep(0.5, 0.36, abs(vZ)) * 0.8 + 0.2; gl_FragColor = vec4(vC * f * f * e * 1.25, 1.0); }" })); } this.boomM = mk(new THREE.IcosahedronGeometry(1, 1), BBOOM, 6);
    const rg = new THREE.RingGeometry(0.86, 1, 40); rg.rotateX(-PI / 2); this.ringM = mk(rg, 40, 3); const ag = new THREE.RingGeometry(1.02, 1.2, 26, 1, -PI / 2 - 1.15, 2.3); ag.rotateX(-PI / 2); this.arcM = mk(ag, 40, 3); this.arcM.material.depthTest = false; this.porM = mk(new THREE.RingGeometry(0.8, 1, 44), 30, 6); this.porM.material.side = THREE.DoubleSide;
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 20, 0, PI * 2, 0, PI / 2), new THREE.ShaderMaterial(add({ side: THREE.DoubleSide, uniforms: { k: { value: 0 } }, vertexShader: "varying vec3 vN; varying vec3 vV; void main(){ vec4 p = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-p.xyz); gl_Position = projectionMatrix * p; }", fragmentShader: "uniform float k; varying vec3 vN; varying vec3 vV; void main(){ float f = 1.0 - abs(dot(normalize(vN), normalize(vV))); gl_FragColor = vec4(mix(vec3(1.0, 0.38, 0.1), vec3(1.0, 0.76, 0.45), f) * (f * f * 0.85 + 0.1) * k, 1.0); }" }))); this.dome.visible = false; this.dome.renderOrder = 6; sc.add(this.dome); this.fx = new BoardFx(); sc.add(this.fx.m); this.blasts = []; this.fall = []; this.scn = 0; this.stem = mk(bx, 40, 3);
    const pg = new THREE.BufferGeometry(); pg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(BPT * 3), 3)); pg.setAttribute("color", new THREE.BufferAttribute(new Float32Array(BPT * 3), 3));
    this.pts = new THREE.Points(pg, new THREE.PointsMaterial(add({ size: 2.4, sizeAttenuation: false, vertexColors: true }))); this.pts.frustumCulled = false; sc.add(this.pts); { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 1, -0.75, 0, -0.7, 0, 0.22, -0.45, 0, 0, 1, 0, 0.22, -0.45, 0.75, 0, -0.7, 0, 0, 1, 0.75, 0, -0.7, 0, -0.12, -0.45, 0, 0, 1, 0, -0.12, -0.45, -0.75, 0, -0.7], 3)); const m = (this.fiM = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }), BFI)); m.count = 0; m.frustumCulled = false; m.setColorAt(0, _c.set(0)); sc.add(m); } this.rate = 1; this.ex = 0; this.tiltT = this.tilt = 0; this.cnk = 0; this.hit = new THREE.Raycaster(); this.v2 = new THREE.Vector2();
  }
  _nat(n) { if ((this.nat || "") === n) return; this.nat = n; natSwap(Object.fromEntries(Object.entries(this.cls).filter(([k]) => k.endsWith("1")).map(([k, q]) => [k.slice(0, -1), q])), n, () => 0); }
  set(B) { this.B = B; this._nat(natOf(B)); const k = `${B.p}|${B.spec.seed}`; if (this.grK !== k) { this.grK = k; if (this.gr) { this.scene.remove(this.gr.group); this.gr.dispose(); } this.gr = new Ground(B.p, B.terr, B.spec.seed); this.scene.add(this.gr.group); } this.bolts.length = 0; this.booms.length = 0; this.vis = []; this.blasts.length = 0; this.fall = []; this.fx.L.length = 0; if (this.gr) for (const q of [...this.gr.sc, ...this.gr.rg]) q.set(0, 0, 0, 0); }
  _p(x, y, z, o) { const X = x * BK, Z = z * BK; return o.set(X, y * BK * 0.5 + this.lift + (this.gr ? this.gr.top(X, Z) * 0.85 : 0), Z); }
  // 한 손가락(왼쪽 끌기): 옆으로 돌리고 위아래로 기울인다 · 두 손가락(오른쪽 끌기): 옮기고 당겨 본다
  drag(dx, dy) { this.yawT -= dx * 0.0055; this.tiltT = clamp(this.tiltT + dy * 0.0032, -0.62, 0.3); }
  pan(dx, dy) { const k = 19 * this.zoom / Math.max(200, this.H), c = Math.cos(this.yaw), s = Math.sin(this.yaw), a = -dx * k, b = -dy * k * 1.3; this.pxT = clamp(this.pxT + a * c + b * s, -9.5, 9.5); this.pzT = clamp(this.pzT - a * s + b * c, -6.2, 6.2); }
  turn(a) { this.yawT += a; }
  // at: 멀리서 당기기 시작할 때 가운데로 둘 곳 (고른 전대나 싸움이 붙은 곳)
  zoomBy(k, at) { if (k < 1 && this.zoom > 0.8 && at && !this.pxT && !this.pzT) { this.pxT = clamp(at.x * BK, -9.5, 9.5); this.pzT = clamp(at.z * BK, -6.2, 6.2); } this.zoom = clamp(this.zoom * k, 0.1, 1.1); if (this.zoom > 0.95) this.pxT = this.pzT = 0; }
  home() { this.yaw -= Math.round(this.yaw / (2 * PI)) * 2 * PI; this.yawT = this.tiltT = this.pxT = this.pzT = 0; this.zoom = 1; }
  moved() { return this.zoom < 0.92 || Math.abs(this.yawT) > 0.05 || Math.abs(this.tiltT) > 0.04; }
  _scr(v, o) { v.project(this.camera); o.x = (v.x * 0.5 + 0.5) * this.W; o.y = (0.5 - v.y * 0.5) * this.H; o.on = v.z < 1; return o; }
  // 전대의 화면 자리 (이름표용)
  at(f, o) { const p = FW.fleetPos(this.B, f, this._fp || (this._fp = { x: 0, y: 0, z: 0 })); if (!p.n) { o.on = false; return o; } const L = FW.fleetLead(this.B, f); if (!L || L.warp > 0) { o.on = false; return o; } this._p(p.x, p.y, p.z, _v); _v.y += 0.5; return this._scr(_v, o); }
  shipAt(s, o) { this._p(s.x, s.y, s.z, _v); _v.y += 0.35; return this._scr(_v, o); }
  // 눌린 곳: { s: 함선, f: 전대, c: 구역 }
  pick(px, py) {
    const o = { x: 0, y: 0 }, B = this.B, R = Math.max(22, this.H * 0.045); let s = null, bd = R * R;
    for (const e of B.S) { if (e.dead || e.warp > 0 || e.k === "sta") continue; this._p(e.x, e.y, e.z, _v); this._scr(_v, o); const d = (o.x - px) ** 2 + (o.y - py) ** 2; if (d < bd) { bd = d; s = e; } }
this.v2.set(px / this.W * 2 - 1, 1 - py / this.H * 2); this.hit.setFromCamera(this.v2, this.camera); const Y = this.hit.ray, G = this.gr; let k = Y.origin.y > 2.6 ? (2.6 - Y.origin.y) / Y.direction.y : 0.1; for (let i = 0; i < 140 && k > 0 && k < 70; i++) { const y = Y.origin.y + Y.direction.y * k, g = G.h(Y.origin.x + Y.direction.x * k, Y.origin.z + Y.direction.z * k); if (y - g < 0.02 || y < -0.3) break; k += Math.max(0.015, (y - g) * 0.45); } const x = (Y.origin.x + Y.direction.x * k) / BK, z = (Y.origin.z + Y.direction.z * k) / BK, c = FW.FF.hexAt(x, z);
    return { s, f: s && s.fl >= 0 ? B.F[s.fl] : null, c: k > 0 && Math.hypot(FW.FF.HX[c].x - x, FW.FF.HX[c].z - z) < 560 ? c : -1 };
  }
  // 방패가 막은 자리: 육각 조각 대신 쓰는 푸른 불똥
  _shard(p, n, col) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, v = 0.4 + Math.random() * 0.6; this.fx.put(p.x, p.y, p.z, Math.cos(a) * v, Math.random() * 0.5, Math.sin(a) * v, 0.8, 0.09, 0.03, col, 0.85); } this.fx.put(p.x, p.y, p.z, 0, 0, 0, 0.8, 0.18, 0.42, col, 0.32); }
  _seg(a, b, w, col, k) { const n = this.nb; if (n >= BSEG) return; this.nb = n + 1; _v3.subVectors(b, a); const l = Math.max(0.01, _v3.length()); _q.setFromUnitVectors(ZAX, _v3.divideScalar(l)); _m.compose(_v2.lerpVectors(a, b, 0.5), _q, _s.set(w, w, l)); this.beamM.setMatrixAt(n, _m); this.beamM.setColorAt(n, _c.set(col).multiplyScalar(k)); }
  // 구역의 가운데가 화면 어디인가
  hexScr(c, o) { return this._scr(_v.set(HXY[c][0], this.gr.h(HXY[c][0], HXY[c][1]), HXY[c][1]), o); }
  // o: { sel 고른 전대 번호, fit 구역마다 맞는 정도(고른 전대가 있을 때), max 갈 수 있는 구역 수, hx 살펴보는 구역, tag 목표 함선 번호 }
  update(dt, rect, W, H, o = {}) {
    this.W = W; this.H = H; this.t += dt; const c = this.camera, tn = Math.tan(c.fov * PI / 360), B = this.B; c.aspect = W / H; if (!B) return;
    this.yaw += (this.yawT - this.yaw) * Math.min(1, dt * 5); this.px += (this.pxT - this.px) * Math.min(1, dt * 6); this.pz += (this.pzT - this.pz) * Math.min(1, dt * 6); const d = Math.max((6.7 * H) / (rect.h * tn), (10.2 * H) / (rect.w * tn)) * (this.zs = (this.zs || this.zoom) + (this.zoom - (this.zs || this.zoom)) * Math.min(1, dt * 8)); this.tilt += (this.tiltT - this.tilt) * Math.min(1, dt * 6);
    // 세로로 긴 화면에서는 더 위에서 내려다본다
    c.setViewOffset(W, H, W / 2 - (rect.x + rect.w / 2), H / 2 - (rect.y + rect.h / 2), W, H); const up = clamp(this.tilt - 0.2 * ss(0.3, 0.85, 1 - this.zs) + lp(0.77, 0.84, clamp((rect.h / rect.w - 0.65) / 0.45, 0, 1)), 0.14, 0.985), bk = Math.sqrt(1 - up * up); c.position.set(this.px + Math.sin(this.yaw) * d * bk, d * up, this.pz + Math.cos(this.yaw) * d * bk); { const ty = this.gr ? this.gr.top(this.px, this.pz) * (1 - this.zs) + 0.1 + 0.5 * (1 - this.zs) : 0.1; c.position.y += ty; if (this.gr) c.position.y = Math.max(c.position.y, this.gr.top(c.position.x, c.position.z) + 0.5); c.lookAt(this.px, ty, this.pz + 0.35 * this.zs * Math.cos(this.yaw)); } c.updateMatrixWorld(true);
    const e = Math.min(1, dt * 4), my = o.sel >= 0 && B.F[o.sel] && !B.F[o.sel].side ? B.F[o.sel] : null, G = this.gr; G.update(this.t);
    // 구역의 빛깔: 평소에는 주인 없는 옅은 금, 전대가 서 있으면 그 편의 색, 전대를 고르면 갈 만한 곳
    const own = this._own || (this._own = new Uint8Array(HN_)); own.fill(0); for (const f of B.F) { const L = FW.fleetAlive(B, f) && FW.fleetLead(B, f); if (L && !(L.warp > 0)) own[FW.FF.hexAt(L.x, L.z)] |= f.side ? 2 : 1; }
    for (let i = 0; i < HN_; i++) { const q = G.hx[i], w = own[i], can = my && i < (o.max || HN_), ft = can && o.fit ? o.fit[i] : 1; let a = w ? 0.62 : 0.2, col = w === 3 ? 0xffa040 : w ? SIDE[w - 1] : 0x9cc4d4; if (can && !(w & 2)) { col = ft >= 1.08 ? 0x62e8a0 : ft >= 0.93 ? 0x58c8f0 : 0xd89a50; a = ft >= 1.08 ? 0.75 : 0.45; } if (my && my.cell === i || o.hx === i) { col = 0xffffff; a = 1; } _c.set(col); q.x += (_c.r - q.x) * e; q.y += (_c.g - q.y) * e; q.z += (_c.b - q.z) * e; q.w += (a - q.w) * e; }
    for (const k in this.cls) this.cls[k].n = 0;
    let nr = 0, np = 0, na = 0; const ring = (x, z, r, col, k) => { if (nr >= 40) return; _q.identity(); _m.compose(_v2.set(x * BK, G.h(x * BK, z * BK) + 0.05, z * BK), _q, _s.set(r, 1, r)); this.ringM.setMatrixAt(nr, _m); this.ringM.setColorAt(nr, _c.set(col).multiplyScalar(k)); this.stem.setMatrixAt(nr, ZERO); return nr++; };
    for (const s of B.S) {
      const killed = s.dead && !s.gone; if (killed && s.k !== "sta") { if (!this.fall[s.id] && this.vis[s.id] > 0) this.fall[s.id] = { t: 0, sg: hsh(s.id, 3) < 0.5 ? -1 : 1 }; }
      const F0 = this.fall[s.id]; if (F0 && F0.done) continue;
      const v = F0 ? 1 : this.vis[s.id] === undefined ? (this.vis[s.id] = s.warp > 0 ? 0 : 1) : (this.vis[s.id] = clamp(this.vis[s.id] + (s.dead || s.warp > 0 ? -dt / 0.9 : dt / 0.9), 0, 1));
      const ph = s.warp > 0 && s.warp < 0.9 * this.rate ? 1 - s.warp / (0.9 * this.rate) : v < 1 && !s.warp ? Math.min(1, v < 0.5 && s.gone ? v * 2 : (1 - v) * 1.6) : 0; if (ph > 0 && !F0 && np < 30 && s.k !== "sta") { const l = FW.CL[s.k].len * BK * BSH * (0.35 + 0.35 * ph); this._p(s.x - Math.sin(s.yaw) * (s.gone ? -200 : 160), s.y, s.z - Math.cos(s.yaw) * (s.gone ? -200 : 160), _v); _m.compose(_v, _q.setFromEuler(_e.set(0, s.yaw, 0)), _s.set(l, l, l)); this.porM.setMatrixAt(np, _m); this.porM.setColorAt(np++, _c.set(s.side ? 0xff8a60 : 0x8fdcff).multiplyScalar(ph * 0.7)); }
      if (v <= 0) continue;
      const q = this.cls[s.k + s.side]; if (!q || q.n >= q.cap) continue; let L = FW.CL[s.k].len * BK * (s.k === "sta" ? 1.6 : BSH), Lz = L; const exx = s.dead || s.k === "sta" ? 0 : this.ex * (s.sp || 0), fsx = Math.sin(s.yaw), fsz = Math.cos(s.yaw); this._p(s.k === "sta" ? clamp(s.x, -5250, 5250) : s.x + fsx * exx, s.y, s.z + fsz * exx, _v); let px = -s.pit, pr = (s.rol || 0) * 1.7;
      if (!s.dead && s.k !== "sta") {   // 싸우는 몸짓: 작은 배는 이리저리 몸을 틀고, 주포를 쏜 배는 뒤로 밀리며, 맞은 배는 잠깐 기운다
        const eg = s.fc && s.fc.length && s.fc[0].d < 1900 ? 1 : 0; s._eg = (s._eg || 0) + (eg - (s._eg || 0)) * Math.min(1, dt * 1.5); const w = s._eg * (s.k === "des" ? 1 : s.k === "cru" ? 0.55 : 0.16), a = this.t * (s.k === "des" ? 1.5 : 0.9) + s.id * 1.7; const sw = Math.sin(a) * 0.17 * w; _v.x += fsz * sw; _v.z -= fsx * sw; _v.y += Math.sin(a * 0.7 + 1) * 0.06 * w; pr += Math.cos(a) * 0.6 * w;
        s._rc = Math.max(0, (s._rc || 0) - dt * 1.1); if (s.bT > 0 && !(s._bw > 0)) s._rc = 1; s._bw = s.bT > 0 ? 1 : 0; const rc = s._rc * s._rc * Math.min(1, (1 - s._rc) * 5) * L * 0.55; _v.x -= fsx * rc; _v.z -= fsz * rc; px -= rc * 0.5;
        if (s._hp !== undefined && s.hp + s.sh < s._hp - (s.hpM + s.shM) * 0.012) s._ht = Math.max(s._ht || 0, 0.01); s._hp = s.hp + s.sh; if (s._ht > 0) { s._ht += dt / 0.9; if (s._ht >= 1) s._ht = 0; pr += Math.sin(s._ht * PI) * 0.22 * (s.id & 1 ? 1 : -1); }
      }
      if (F0) { F0.t += dt; const g0 = G.h(_v.x, _v.z) + 0.03, y = _v.y - F0.t * F0.t * 0.16; px += F0.t * 0.28; pr += F0.t * 0.5 * F0.sg; _v.x += Math.sin(s.yaw) * F0.t * 0.1; _v.z += Math.cos(s.yaw) * F0.t * 0.1; if (Math.random() < dt * 9 * this.fx.lite) this.fx.put(_v.x, Math.max(g0, y), _v.z, 0, 0.12, 0, 1.6, L * 0.35, L, Math.random() < 0.4 ? 0xff8038 : 0x2c2826, 0.5, Math.random() < 0.4 ? 0 : 1); if (y <= g0) { F0.done = 1; this.fx.boom(_v.x, g0 + 0.05, _v.z, L * 0.8, 9); const q = G.sc[this.scn++ % 6]; q.set(_v.x, _v.z, L * 0.9, 1); continue; } _v.y = y; }
      else if (v < 1) { const k = (1 - v) ** 2, w = s.gone ? 1 : -1; _v.x += Math.sin(s.yaw) * w * k * 3.4; _v.z += Math.cos(s.yaw) * w * k * 3.4; L *= Math.max(0.05, v); Lz *= 1 + k * 3.5; }   // 워프: 길게 늘어나며 들어오고 나간다
      _m.compose(_v, _q.setFromEuler(_e.set(px, s.yaw, pr, "YXZ")), _s.set(L, L, Lz)); q.im.setMatrixAt(q.n, _m);
      if (!s.dead && s.hp < s.hpM * 0.45 && s.k !== "sta" && Math.random() < dt * 4 * this.fx.lite) this.fx.put(_v.x, _v.y, _v.z, -Math.sin(s.yaw) * 0.1, 0.12, -Math.cos(s.yaw) * 0.1, 1.7, 0.12, 0.4, 0x2c2826, 0.45, 1);
      const hp = 0.45 + 0.55 * clamp(s.hp / s.hpM, 0, 1), foc = B.cmd && B.focus === s.id, sel = o.sel >= 0 && s.fl === o.sel; q.im.setColorAt(q.n++, _c.set(foc ? 0xffc040 : SIDE[s.side]).multiplyScalar((sel ? 1.5 : 1) * hp * (F0 ? Math.max(0.25, 1 - F0.t * 0.5) : 1)));
      if (foc) ring(s.x, s.z, 0.62, 0xffc040, 0.9); else if (o.tag === s.id && !s.dead) ring(s.x, s.z, 0.62, 0xffffff, 0.6);
    }
    // 바닥의 활: 바라보는 쪽(정면). 뚫린 쪽이 옆과 뒤다. 빈틈을 내준 전대는 노랗게, 돌격 중이면 하얗게
    for (const f of B.F) { const L = FW.fleetLead(B, f); if (!L || L.warp > 0) continue; if (na < 40) { const r = f.id === o.sel ? 0.62 : 0.46; _m.compose(_v2.set(L.x * BK, G.h(L.x * BK, L.z * BK) + 0.07, L.z * BK), _q.setFromEuler(_e.set(0, L.yaw, 0)), _s.set(r, 1, r)); this.arcM.setMatrixAt(na, _m); this.arcM.setColorAt(na++, _c.set(B.t < (f.chg || 0) ? 0xffffff : f.exp ? 0xffd040 : SIDE[f.side]).multiplyScalar(f.exp || f.id === o.sel ? 0.95 : 0.6)); } const i = ring(L.x, L.z, f.id === o.sel ? 0.5 : 0.34, SIDE[f.side], f.id === o.sel ? 1 : 0.4); if (i === undefined) continue; const y = this._p(L.x, L.y, L.z, _v).y; const g0 = G.h(_v.x, _v.z), hh = Math.max(0.05, y - g0); _m.compose(_v2.set(_v.x, g0 + hh / 2, _v.z), _q.identity(), _s.set(0.014, hh, 0.014)); this.stem.setMatrixAt(i, _m); this.stem.setColorAt(i, _c.set(SIDE[f.side]).multiplyScalar(0.35)); }
    this.ringM.count = nr; this.stem.count = nr; this.arcM.count = na; this.porM.count = np; for (const m of [this.arcM, this.porM]) { m.instanceMatrix.needsUpdate = true; if (m.count) m.instanceColor.needsUpdate = true; }
    for (const k in this.cls) { const q = this.cls[k]; q.im.count = q.n; q.im.instanceMatrix.needsUpdate = true; if (q.n) q.im.instanceColor.needsUpdate = true; }
    // 전투기 · 미사일
    // 전투기 · 미사일: 작은 화살 모양이 날아가는 쪽을 보고, 뒤로 꼬리를 끈다
    this.nb = 0; { const M = this.fiM, X = this.ex; let n = 0; const z = clamp(0.5 + this.zs * 0.7, 0.55, 1), put = (o, x, y, zz, yw, pt, l, col) => { if (n >= BFI) return; this._p(x, y, zz, _v); _m.compose(_v, _q.setFromEuler(_e.set(-pt, yw, o.rol || 0, "YXZ")), _s.set(l, l, l)); M.setMatrixAt(n, _m); M.setColorAt(n++, _c.set(col)); };
      for (const f of B.FI) if (!f.dead) { const e = (f.sp || 0) * X, cp = Math.cos(f.pit || 0); put(f, f.x + Math.sin(f.yaw) * cp * e, f.y, f.z + Math.cos(f.yaw) * cp * e, f.yaw, f.pit || 0, 0.055 * z, f.side ? 0xff8468 : 0x9ce8ff); if (this.nb < 420 && (f.id & 1 || this.zs < 0.5)) { const t = 0.13 + 0.12 * this.zs; this._seg(new V3(_v.x - Math.sin(f.yaw) * t, _v.y - Math.sin(f.pit || 0) * t, _v.z - Math.cos(f.yaw) * t), _v.clone(), 0.013 * z, SIDE[f.side], 0.45); } }
      for (const m of B.M) if (!m.dead) { const v = Math.hypot(m.vx, m.vy, m.vz) || 1, yw = Math.atan2(m.vx, m.vz); put(m, m.x + m.vx * X, m.y + m.vy * X, m.z + m.vz * X, yw, Math.asin(clamp(m.vy / v, -1, 1)), 0.06 * z, 0xffe0b0); const t = Math.min(0.55, 0.12 + m.t * 0.5), a = new V3(_v.x - m.vx / v * t, _v.y - m.vy / v * t * 0.5, _v.z - m.vz / v * t); this._seg(a, _v.clone(), 0.024 * z, 0xff9a48, 0.75); if (Math.random() < dt * 14 * this.fx.lite) this.fx.put(a.x, a.y, a.z, 0, 0.02, 0, 0.9, 0.05, 0.17, 0x8a8078, 0.34, 0.8); }
      M.count = n; M.instanceMatrix.needsUpdate = true; if (n) M.instanceColor.needsUpdate = true; this.pts.visible = false;
      // 추진 불꽃: 빠를수록 길다
      for (const s of B.S) if (!s.dead && s.k !== "sta" && !(s.warp > 0) && s.sp > 8) { const l = FW.CL[s.k].len * BK * BSH, k = Math.min(1, s.sp / FW.CL[s.k].v), sx = Math.sin(s.yaw), sz = Math.cos(s.yaw); this._p(s.x + sx * s.sp * X, s.y, s.z + sz * s.sp * X, _v); const a = new V3(_v.x - sx * l * 0.46, _v.y, _v.z - sz * l * 0.46); this._seg(new V3(a.x - sx * l * (0.25 + 0.75 * k), a.y, a.z - sz * l * (0.25 + 0.75 * k)), a, l * 0.05, s.side ? 0xff8a50 : 0x7ad8ff, 0.3 + 0.4 * k); }
    }
    for (const ev of B.ev) {
      if (ev.t === "tr" && ev.b !== undefined && this.bolts.length < BBOLT && Math.random() < 1.7 / Math.max(2, this.rate)) { const a = B.S[ev.a]; if (a) {   // 함포: 몇 줄기가 잇달아 날아가 꽂힌다
        const n = a.k === "des" ? 1 : a.k === "cru" ? 2 : 3, l = FW.CL[a.k].len * BK * BSH * 0.3, A = this._p(a.x, a.y, a.z, new V3()), D = this._p(ev.x, ev.y, ev.z, new V3()), R = Math.random; for (let i = 0; i < n; i++) { const o = (i - (n - 1) / 2) * l * 0.7; this.bolts.push({ a: new V3(A.x + Math.sin(a.yaw) * l + Math.cos(a.yaw) * o, A.y, A.z + Math.cos(a.yaw) * l - Math.sin(a.yaw) * o), b: new V3(D.x + (R() - 0.5) * 0.16, D.y + (R() - 0.5) * 0.08, D.z + (R() - 0.5) * 0.16), t: -i * 0.22, c: SIDE[ev.side], w: a.k === "des" ? 0.012 : a.k === "cru" ? 0.016 : 0.021 }); } } }
      else if (ev.t === "kill") { this._p(ev.x, ev.y, ev.z, _v); this.fx.boom(_v.x, _v.y, _v.z, FW.CL[ev.k].len * BK * 1.9, ev.k === "des" ? 5 : 11); }
      else if (ev.t === "blast") { const x = ev.x * BK, z = ev.z * BK, y = G.h(x, z); this.blasts.push({ x, y, z, r: ev.r * BK, t: 0 }); for (let i = 0; i < 9; i++) { const a = i * 0.7, d = ev.r * BK * (i ? 0.25 + 0.6 * hsh(i, 5) : 0); this.fx.boom(x + Math.cos(a) * d, G.h(x + Math.cos(a) * d, z + Math.sin(a) * d) + 0.15, z + Math.sin(a) * d, i ? 0.7 : 1.3, i ? 8 : 16); } G.sc[this.scn++ % 6].set(x, z, ev.r * BK * 0.75, 1); } else if (ev.t === "mhit") { this._p(ev.x, ev.y, ev.z, _v); const q = B.S[ev.id]; if (q && q.sh > 0) this._shard(_v, 5, SIDE[q.side]); else this.fx.boom(_v.x, _v.y, _v.z, 0.24, 4); } else if (ev.t === "fkill" && Math.random() < 0.6) { this._p(ev.x, ev.y, ev.z, _v); this.fx.boom(_v.x, _v.y, _v.z, 0.11, 2); } else if (ev.t === "msl") { const a = B.S[ev.a]; if (a) { this._p(a.x, a.y, a.z, _v); for (let i = 0; i < 5; i++) this.fx.put(_v.x + (Math.random() - 0.5) * 0.2, _v.y + 0.05, _v.z + (Math.random() - 0.5) * 0.2, (Math.random() - 0.5) * 0.3, 0.25, (Math.random() - 0.5) * 0.3, 1.2, 0.08, 0.32, 0x9a948c, 0.4, 0.8); } }
    } B.ev.length = 0;
    // 옮겨 가는 전대: 갈 곳까지 점선
    for (const f of B.F) { if (!(f.cell >= 0) || f.ret || !FW.fleetAlive(B, f)) continue; const L = FW.fleetLead(B, f), H = FW.FF.HX[f.cell]; if (L.warp > 0 || Math.hypot(L.x - H.x, L.z - H.z) < 420) continue; const a = this._p(L.x, L.y, L.z, new V3()), b = new V3(H.x * BK, 0.35, H.z * BK), n = Math.min(10, Math.ceil(a.distanceTo(b) / 0.32)); for (let i = 0; i < n; i++) this._seg(new V3().lerpVectors(a, b, (i + 0.25) / n), new V3().lerpVectors(a, b, (i + 0.75) / n), 0.02, SIDE[f.side], f.side ? 0.4 : 0.8); }
    // 적의 작전: 노리는 전대까지 붉은 점선. 우리 전대가 잡은 표적은 금빛 점선
    { const ln = (f, t, col, k) => { const L = FW.fleetLead(B, f), M = FW.fleetLead(B, t); if (!L || !M || L.warp > 0 || M.warp > 0) return; const a = this._p(L.x, L.y, L.z, new V3()), b = this._p(M.x, M.y, M.z, new V3()), n = Math.min(14, Math.ceil(a.distanceTo(b) / 0.3)); for (let i = 0; i < n; i++) this._seg(new V3().lerpVectors(a, b, i / n), new V3().lerpVectors(a, b, (i + 0.55) / n), 0.055, col, k); };
      if (B.fp && B.F[B.fp.f] && B.F[B.fp.t]) ln(B.F[B.fp.f], B.F[B.fp.t], 0xff6a4a, 0.85 * clamp((B.t - B.fp.t0) / 2, 0, 1)); if (B.cmd) for (const f of B.F) if (!f.side && f.tf >= 0 && (f.od === "atk" || f.od === "flk") && FW.fleetAlive(B, f) && FW.fleetAlive(B, B.F[f.tf])) ln(f, B.F[f.tf], 0xffd070, 0.6); }
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i]; b.t += dt / 0.5; if (b.t < 0) continue; if (b.t >= 1) { this.bolts.splice(i, 1); if (Math.random() < 0.45) for (let q = 0; q < 2; q++) this.fx.put(b.b.x, b.b.y, b.b.z, (Math.random() - 0.5) * 0.9, Math.random() * 0.6, (Math.random() - 0.5) * 0.9, 0.7, 0.07, 0.02, b.c === SIDE[0] ? 0xbfeeff : 0xffc090, 0.8, 0, 0.9); continue; }
      const p = _bA.lerpVectors(b.a, b.b, Math.max(0, b.t - 0.17)), q = _bB.lerpVectors(b.a, b.b, b.t), k = Math.min(1, b.t * 4); this._seg(p, q, b.w * 2.6, b.c, 0.34 * k); this._seg(p, q, b.w, 0xffffff, 0.7 * k);
    }
    // 주포 빛줄기: 뱃머리에서 뻗는 심과 둘레의 빛, 맞은 곳에서 튀는 불똥. 0.3초 넘게 걸려 밝아지고 스러진다
    for (const s of B.S) if (!s.dead) {
      s._bv = clamp((s._bv || 0) + (s.bT > 0 ? dt : -dt) / 0.32, 0, 1); if (!(s._bv > 0) || s.bx === undefined) continue; const l = FW.CL[s.k].len * BK * (s.k === "sta" ? 0.6 : BSH * 0.5), k = s._bv, a = this._p(s.x, s.y, s.z, new V3()), b = this._p(s.bx, s.by, s.bz, new V3()); a.x += Math.sin(s.yaw) * l; a.z += Math.cos(s.yaw) * l; const w = 0.012 + FW.CL[s.k].len * 0.00016;
      this._seg(a, b, w * 3.4 * k, SIDE[s.side], 0.26 * k); this._seg(a, b, w * 1.7 * k, SIDE[s.side], 0.6 * k); this._seg(a, b, w * 0.6, 0xffffff, 0.75 * k);
      if (Math.random() < dt * 22 * this.fx.lite) { this.fx.put(b.x, b.y, b.z, (Math.random() - 0.5) * 1.1, 0.2 + Math.random() * 0.7, (Math.random() - 0.5) * 1.1, 0.8, 0.09, 0.02, s.side ? 0xffa070 : 0xa8e8ff, 0.8, 0, 1); this.fx.put(b.x, b.y, b.z, 0, 0.05, 0, 0.7, 0.2, 0.34, SIDE[s.side], 0.3); }
    }
    const cn = B.cn, cf = cn && cn.st === "fire" && cn.dx !== undefined; if (cf) { const a = B.S[cn.from]; if (a) { this.cnA = this._p(a.x, a.y, a.z, this.cnA || new V3()); this.cnB = this._p(a.x + cn.dx * cn.len, a.y + cn.dy * cn.len, a.z + cn.dz * cn.len, this.cnB || new V3()); if (cn.pt) this.cnB.y = G.h(this.cnB.x, this.cnB.z); } }
    this.cnk = clamp(this.cnk + (cf ? dt : -dt) / 0.4, 0, 1); if (this.cnk > 0 && this.cnA && this.cnB) { const k = this.cnk; this._seg(this.cnA, this.cnB, 0.34 * k, 0x3f9cff, 0.22 * k); this._seg(this.cnA, this.cnB, 0.17 * k, 0x8ce0ff, 0.5 * k); this._seg(this.cnA, this.cnB, 0.06 * k, 0xffffff, 0.9 * k); }
    this.beamM.count = this.nb; this.beamM.instanceMatrix.needsUpdate = true; if (this.nb) this.beamM.instanceColor.needsUpdate = true;
    let nm = 0; for (let i = this.booms.length - 1; i >= 0; i--) { const b = this.booms[i]; b.t += dt / 1.4; if (b.t >= 1) { this.booms.splice(i, 1); continue; } const k = Math.min(1, b.t / 0.25) * (1 - b.t) ** 1.5; _m.compose(b.p, _q.identity(), _s.setScalar(b.s * (0.4 + 1.1 * Math.sqrt(b.t)))); this.boomM.setMatrixAt(nm, _m); this.boomM.setColorAt(nm++, _c.set(0xff9450).multiplyScalar(k * 0.8)); }
    // 주포가 떨어진 자리: 솟는 불덩이와 땅을 훑는 고리. 겨누는 동안에는 범위를 땅에 그린다
    { const cn = B.cn, A = G.rg[0], on = cn && cn.pt && (cn.st === "charge" || !cn.hit); if (on) { A.x = cn.pt.x * BK; A.y = cn.pt.z * BK; A.z = FW.BLASTR * BK; } A.w += ((on ? 0.45 + 0.4 * (cn.st === "charge" ? cn.t / cn.dur : 1) : 0) - A.w) * Math.min(1, dt * 3); let q = null;
      for (let i = this.blasts.length - 1; i >= 0; i--) { const b = this.blasts[i]; b.t += dt; if (b.t > 2.4) this.blasts.splice(i, 1); else q = b; } const D = this.dome, u = q ? q.t / 2.4 : 1, k = q ? Math.min(1, q.t / 0.35) * (1 - u) ** 1.4 : 0; D.visible = !!q; if (q) { const e = 1 - (1 - Math.min(1, q.t / 1.5)) ** 3; D.position.set(q.x, q.y - 0.05, q.z); D.scale.set(q.r * e, q.r * e * 0.8, q.r * e); G.rg[1].set(q.x, q.z, q.r * (0.2 + 1.5 * e), k); G.rg[2].set(q.x, q.z, q.r * (0.1 + 0.95 * e), k * 0.7); } else { G.rg[1].w = G.rg[2].w = 0; } D.material.uniforms.k.value = k * 0.9;
      for (const q of G.sc) q.w = Math.max(0, q.w - dt / 7); }
    this._air(dt, B, G); this.fx.update(dt, H);
    this.boomM.count = nm; this.boomM.instanceMatrix.needsUpdate = true; if (nm) this.boomM.instanceColor.needsUpdate = true;
    this.ringM.instanceMatrix.needsUpdate = this.stem.instanceMatrix.needsUpdate = true; if (nr) this.ringM.instanceColor.needsUpdate = this.stem.instanceColor.needsUpdate = true;
  }
  // 땅과 하늘의 기운: 화산재 · 눈 · 모래 · 수리 불빛, 그리고 이 행성의 이변(산성비 · 모래 폭풍 …)이 올 때의 바람
  _air(dt, B, G) {
    const X = this.fx, R = Math.random, n = (r) => { r *= dt * X.lite; return (r | 0) + (R() < r % 1 ? 1 : 0); }, any = (k) => { const L = G["_" + k] || (G["_" + k] = G.look.map((q, i) => (q === k ? i : -1)).filter((i) => i >= 0)); return L.length ? HXY[L[(R() * L.length) | 0]] : null; }, p = B.p, w = B.wx ? B.wx.k : 0, rx = () => R() * 21 - 10.5, rz = () => R() * 13 - 6.5;
    if (p === 1 || p === 3) for (let i = n(p === 1 ? 10 : 4); i--;) { const h = any("high"); if (h) { const y = G.h(h[0], h[1]); X.put(h[0], y + 0.1, h[1], (R() - 0.5) * 0.12, 0.25 + R() * 0.2, (R() - 0.5) * 0.12, 3, 0.14, 0.7, 0x3a302a, 0.4, 1); if (p === 1) X.put(h[0], y, h[1], (R() - 0.5) * 0.3, 0.5 + R() * 0.4, (R() - 0.5) * 0.3, 1.5, 0.06, 0.03, 0xff8a30, 0.9, 0, 0.35); } }
    if (p === 6) for (let i = n(12); i--;) X.put(rx(), 1.7, rz(), 0.35, -0.3, 0.1, 5, 0.05, 0.05, 0xd8f0ff, 0.6);
    if (p === 5) for (let i = n(7); i--;) X.put(rx(), 0.4 + R(), rz(), 0.3, 0, 0.05, 5, 0.04, 0.04, 0xfff0d0, 0.7);
    if (p === 4 || p === 6) for (let i = n(9); i--;) { const h = any("pit"); if (h) { const a = R() * 6.283, d = 0.75; X.put(h[0] + Math.cos(a) * d, G.h(h[0], h[1]) + 0.5, h[1] + Math.sin(a) * d, -Math.sin(a) * 0.7 - Math.cos(a) * 0.25, -0.08, Math.cos(a) * 0.7 - Math.sin(a) * 0.25, 2, 0.12, 0.3, p === 4 ? 0xffdcb0 : 0x7cc4ff, 0.35, 0.6); } }
    if ((B.repT = (B.repT || 0) - dt) < 0) { B.repT = 0.35; for (const f of B.F) { const L = FW.fleetAlive(B, f) && FW.fleetLead(B, f), T = L && !(L.warp > 0) && FW.terrAt(B, L.x, L.z); if (T && T.h > 0) X.put(L.x * BK + (R() - 0.5) * 0.7, 0.4, L.z * BK + (R() - 0.5) * 0.7, 0, 0.35, 0, 1.6, 0.09, 0.05, 0x6fe6a4, 0.9); } }
    if (w > 0.02) for (let i = n([26, 60, 0, 46, 34, 40, 60][p] * w); i--;) {
      if (p === 0) X.put(-10.5 + R() * 6, 0.5 + R() * 1.2, rz(), 3.4, 0, 0.2, 3, 0.1, 0.22, 0xffb050, 0.55); else if (p === 1) X.put(rx(), 2.4, rz(), 0, -2.6, 0, 0.95, 0.05, 0.04, 0xd8e840, 0.8);
      else if (p === 3) X.put(-10 + R() * 14, 0.2 + R() * 0.7, rz(), 2.6, 0.05, 0.3, 3.2, 0.6, 1.5, 0xa86038, 0.2, 0.9); else if (p === 4) X.put(rx(), 1.7, rz(), 0, -0.9, 0, 1.6, 0.07, 0.03, 0xffe0b0, 0.7);
      else if (p === 5) X.put(rx() - 2, 2.6, rz(), 1.4, -1.6, 0.3, 1.5, 0.08, 0.07, 0xf0e4cc, 0.85, 0.8); else X.put(-10.5 + R() * 9, 0.4 + R() * 1.1, rz(), 5, 0, 0.4, 2.2, 0.09, 0.05, 0xa8dcff, 0.6);
    }
  }
  dispose() { this.scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); if (o.isInstancedMesh) o.dispose(); }); }
}
// ── 함대 소개 홀로그램: 이름난 함대가 고유 대형으로 선 모습 (전투에 나가는 배와 자리 그대로) ── 고유 대형의 덕을 크게 보는 배는 더 밝고, 훈련이 덜 된 함대는 줄이 흔들린다
export class FleetView extends BoardView {
  constructor() {
    super(); this.lift = 0.6; this.camera.fov = 36; this.yaw = this.yawT = -0.6; this.fid = "";
    const pts = [], R = 5.2; for (let r = 1; r <= 4; r++) for (let i = 0; i < 72; i++) for (const k of [i, i + 1]) { const a = k / 72 * PI * 2; pts.push(Math.cos(a) * R * r / 4, 0, Math.sin(a) * R * r / 4); }
    for (let i = 0; i < 12; i++) { const a = i / 12 * PI * 2; pts.push(Math.cos(a) * R / 4, 0, Math.sin(a) * R / 4, Math.cos(a) * R, 0, Math.sin(a) * R); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3)); this.grid = new THREE.LineSegments(g, new THREE.LineBasicMaterial(add({ color: 0x4fd8ff, opacity: 0.16 }))); this.scene.add(this.grid);
  }
  // S: 능력치(statOf) · F: 함대
  show(F, S) {
    if (this.fid !== F.id) { this.fid = F.id; this.t0 = this.t; this.B = FW.makeBattle({ p: 0, zi: 0, seed: 7, diff: "mid", scen: "ambush", a: 4, e: 4, k: "open", up: {}, flt: S, dep: { form: "sig" } }); this.L = this.B.S.filter((s) => !s.side && s.k !== "sta"); let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (const s of this.L) { a = Math.min(a, s.x); b = Math.max(b, s.x); c = Math.min(c, s.z); d = Math.max(d, s.z); } this.cx = (a + b) / 2; this.cz = (c + d) / 2; }
    this.F = F; this.q = FW.FF.drillOf(S.t);
  }
  update(dt, rect, W, H) {
    this.W = W; this.H = H; this.t += dt; const c = this.camera, tn = Math.tan(c.fov * PI / 360), F = this.F; c.aspect = W / H; if (!F) return;
    this.yawT += dt * 0.08; this.yaw += (this.yawT - this.yaw) * Math.min(1, dt * 5); const d = Math.max((3.3 * H) / (rect.h * tn), (3.9 * H) / (rect.w * tn)) * this.zoom;
    c.setViewOffset(W, H, W / 2 - (rect.x + rect.w / 2), H / 2 - (rect.y + rect.h / 2), W, H); c.position.set(Math.sin(this.yaw) * d * 0.84, d * 0.55, Math.cos(this.yaw) * d * 0.84); c.lookAt(0, 0.95, 0); c.updateMatrixWorld(true);
    for (const k in this.cls) this.cls[k].n = 0; let n = 0; const P = this.pts.geometry.attributes.position, C = this.pts.geometry.attributes.color, sh = F.sig.sh || {}, u = Math.min(1, (this.t - this.t0) / 0.9), e = u * u * (3 - 2 * u), wb = (1 - this.q) * 320, hg = F.hang || 1; _c.set(F.c); const r = _c.r, g = _c.g, b = _c.b;
    this.L.forEach((s, i) => {
      const q = this.cls[s.k + "0"], lead = this.B.F[s.fl].lead === s.id ? 0.2 : 1, x = s.x - this.cx + Math.sin(this.t * 0.6 + s.id * 2.1) * wb * lead, z = s.z - this.cz + Math.cos(this.t * 0.5 + s.id * 3.7) * wb * lead, L = FW.CL[s.k].len * BK * 3.2 * (0.35 + 0.65 * e), hot = (sh[s.rl] || sh[s.k] || 1) > 1.1;
      this._p(x * e, s.y * e + Math.sin(this.t * 0.7 + s.id) * 20, z * e, _v); _m.compose(_v, _q.setFromEuler(_e.set(0, s.yaw + Math.sin(this.t * 0.4 + s.id * 1.9) * (1 - this.q) * 0.35, 0, "YXZ")), _s.set(L, L, L)); if (q.n < q.cap) { q.im.setMatrixAt(q.n, _m); q.im.setColorAt(q.n++, _c.setRGB(r, g, b).multiplyScalar(hot ? 0.75 : 0.22)); }
      if (i < 40) { const y = _v.y; _m.compose(_v2.set(_v.x, 0.02, _v.z), _q.identity(), _s.set(L * 0.35, 1, L * 0.35)); this.ringM.setMatrixAt(i, _m); this.ringM.setColorAt(i, _c.setRGB(r, g, b).multiplyScalar(hot ? 0.5 : 0.22)); _m.compose(_v2.set(_v.x, y / 2, _v.z), _q, _s.set(0.01, y, 0.01)); this.stem.setMatrixAt(i, _m); this.stem.setColorAt(i, _c.setRGB(r, g, b).multiplyScalar(0.22)); }
      const nf = s.k === "car" ? Math.round(16 * hg * hg) : s.k === "flag" ? 8 : 0; for (let j = 0; j < nf && n < BPT; j++) { const a = this.t * (0.5 + hsh(j, 3) * 0.3) + hsh(j, s.id) * PI * 2, R = 0.5 + hsh(j, 5) * 0.7; P.setXYZ(n, _v.x + Math.cos(a) * R * e, _v.y + (hsh(j, 7) - 0.3) * 0.7, _v.z + Math.sin(a) * R * e); C.setXYZ(n++, 0.5 + r * 0.5, 0.5 + g * 0.5, 0.5 + b * 0.5); }
    });
    { const q = this.cls.flag0; _m.compose(_v.set(0, 2.5 + Math.sin(this.t * 0.6) * 0.05, 0), _q.setFromEuler(_e.set(0, 0.9 + this.t * 0.12, 0)), _s.setScalar(4.6 * (0.4 + 0.6 * e))); if (q.n < q.cap) { q.im.setMatrixAt(q.n, _m); q.im.setColorAt(q.n++, _c.setRGB(r, g, b).multiplyScalar(0.16)); } }   // 기함을 크게
    const nr = Math.min(40, this.L.length); for (const m of [this.ringM, this.stem]) { m.count = nr; m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true; }
    for (const k in this.cls) { const q = this.cls[k]; q.im.count = q.n; q.im.instanceMatrix.needsUpdate = true; if (q.n) q.im.instanceColor.needsUpdate = true; }
    this.pts.geometry.setDrawRange(0, n); P.needsUpdate = C.needsUpdate = true;
  }
  drag(dx) { this.yawT -= dx * 0.008; }
  pan() {}
  zoomBy(k) { this.zoom = clamp(this.zoom * k, 0.36, 1.1); }
}
// ── 전장 지도 홀로그램: 멈춘 전투를 그대로 줄여 보여 준다. 함선 높이는 바닥 고리와 기둥으로, 나는 금빛 화살표로 ──
export class WarView extends BoardView {
  constructor() {
    super(); this.lift = 2.4; const w = FW.ARENA.x * BK, d = FW.ARENA.z * BK, P = [];
    for (let x = -10; x <= 10; x += 2) P.push(x, 0, -d, x, 0, d); for (let z = -6; z <= 6; z += 2) P.push(-w, 0, z, w, 0, z);
    const ln = (p, o) => { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); const m = new THREE.LineSegments(g, new THREE.LineBasicMaterial(add({ color: 0x4fd8ff, opacity: o }))); this.scene.add(m); return m; };
    ln(P, 0.13); ln([-w, 0, -d, w, 0, -d, w, 0, -d, w, 0, d, w, 0, d, -w, 0, d, -w, 0, d, -w, 0, -d], 0.5);
    this.rkM = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshLambertMaterial({ color: 0x4a6072, flatShading: true, transparent: true, opacity: 0.5 }), 160); this.rkM.frustumCulled = false; this.scene.add(this.rkM);
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 1, -0.7, 0, -0.75, 0, 0.3, -0.4, 0, 0, 1, 0, 0.3, -0.4, 0.7, 0, -0.75, 0, 0, 1, 0.7, 0, -0.75, 0, 0, -0.4, 0, 0, 1, 0, 0, -0.4, -0.7, 0, -0.75], 3)); this.meM = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xffd25a, side: THREE.DoubleSide, depthTest: false, transparent: true })); this.meM.renderOrder = 9; this.scene.add(this.meM);
    this.pts.visible = true; this.dome.visible = false;
  }
  show(m) { this.m = m; this.B = m.B; this.home(); this.zs = 1; this.yaw = this.tilt = this.px = this.pz = 0; this.K = m.host.K; this.y0 = m.root.position.y; }
  _p(x, y, z, o) { return o.set(x * BK, Math.max(0.15, y * BK * 0.9 + this.lift), z * BK); }
  meP() { const p = this.m.s.player.body.pos; return { x: p.x / this.K, y: (p.y - this.y0) / this.K, z: p.z / this.K }; }
  scrMe(o) { const q = this.meP(); this._p(q.x, q.y, q.z, _v); _v.y += 0.45; return this._scr(_v, o); }
  tgt() { const B = this.B, P = B.pl && B.pl[B.ph.i]; if (!P) return null; let t = P.ref ? B.S[B.ref[P.ref]] : B.tg; if (P.k === "gen" || P.k === "eng" || P.k === "tur") t = B.tg; return t && !t.dead && !(t.warp > 0) ? t : null; }
  scrTg(o) { const t = this.tgt(); if (!t) { o.on = false; return o; } this._p(t.x, t.y, t.z, _v); _v.y += 0.8; return this._scr(_v, o); }
  update(dt, rect, W, H) {
    this.W = W; this.H = H; this.t += dt; const c = this.camera, tn = Math.tan(c.fov * PI / 360), B = this.B; c.aspect = W / H; if (!B) return; const q5 = Math.min(1, dt * 6);
    this.yaw += (this.yawT - this.yaw) * q5; this.tilt += (this.tiltT - this.tilt) * q5; this.px += (this.pxT - this.px) * q5; this.pz += (this.pzT - this.pz) * q5; this.zs += (this.zoom - this.zs) * Math.min(1, dt * 8);
    const d = Math.max((7.6 * H) / (rect.h * tn), (11.8 * H) / (rect.w * tn)) * this.zs, up = clamp(this.tilt + 0.66, 0.12, 0.985), bk = Math.sqrt(1 - up * up);
    c.setViewOffset(W, H, W / 2 - (rect.x + rect.w / 2), H / 2 - (rect.y + rect.h / 2), W, H); c.position.set(this.px + Math.sin(this.yaw) * d * bk, 1.4 + d * up, this.pz + Math.cos(this.yaw) * d * bk); c.lookAt(this.px, 1.4, this.pz); c.updateMatrixWorld(true);
    for (const k in this.cls) this.cls[k].n = 0; let nr = 0, n = 0; this.nb = 0; const z = clamp(this.zs * 1.1, 0.45, 1);
    const foot = (x, y, zz, r, col, k) => { if (nr >= 40) return; _m.compose(_v2.set(x, 0.02, zz), _q.identity(), _s.set(r, 1, r)); this.ringM.setMatrixAt(nr, _m); this.ringM.setColorAt(nr, _c.set(col).multiplyScalar(k)); _m.compose(_v2.set(x, y / 2, zz), _q, _s.set(0.012, y, 0.012)); this.stem.setMatrixAt(nr, _m); this.stem.setColorAt(nr++, _c.set(col).multiplyScalar(k)); };
    const me = this.meP(), T = this.tgt(); this._p(me.x, me.y, me.z, _v); this.meM.position.copy(_v); const fd = this.m.s.player.aimDir; this.meM.rotation.set(-Math.asin(clamp(fd.y, -1, 1)), Math.atan2(fd.x, fd.z), 0, "YXZ"); this.meM.scale.setScalar(0.42 * z); foot(_v.x, _v.y, _v.z, 0.5 * z, 0xffd25a, 1);
    this._seg(_v, _v3b.copy(_v).addScaledVector(fd, 2.2 * z), 0.03, 0xffd25a, 0.7);
    for (const s of B.S) {
      if (s.dead || s.warp > 0) continue; const q = this.cls[s.k + s.side]; if (!q || q.n >= q.cap) continue; const L = FW.CL[s.k].len * BK * (s.k === "sta" ? 1.9 : 3.4) * lp(0.6, 1, z); this._p(s.x, s.y, s.z, _v);
      _m.compose(_v, _q.setFromEuler(_e.set(-(s.pit || 0), s.yaw, s.rol || 0, "YXZ")), _s.set(L, L, L)); q.im.setMatrixAt(q.n, _m); q.im.setColorAt(q.n++, _c.set(SIDE[s.side]).multiplyScalar(s === T ? 1.5 : 0.95)); foot(_v.x, _v.y, _v.z, s === T ? 0.75 : L * 0.4, s === T ? 0xffffff : SIDE[s.side], s === T ? 0.9 : 0.4);
      if (s.bT > 0 && s.bx !== undefined) { const b = this._p(s.bx, s.by, s.bz, new V3()); this._seg(_v, b, 0.09, SIDE[s.side], 0.35); this._seg(_v, b, 0.03, 0xffffff, 0.7); }
    }
    let k = 0; for (const r of B.R || []) { if (r.dead || k >= 160) continue; const R = r.r * BK; _m.compose(this._p(r.x, r.y, r.z, _v), _q.setFromEuler(_e.set(r.id, r.id * 2.1, 0)), _s.set(R, R * 0.8, R * 0.9)); this.rkM.setMatrixAt(k++, _m); } this.rkM.count = k; this.rkM.instanceMatrix.needsUpdate = true;
    const P = this.pts.geometry.attributes.position, C = this.pts.geometry.attributes.color; for (const f of B.FI) { if (f.dead || n >= BPT) continue; this._p(f.x, f.y, f.z, _v); P.setXYZ(n, _v.x, _v.y, _v.z); if (f.side) C.setXYZ(n++, 1, 0.42, 0.3); else C.setXYZ(n++, 0.4, 0.85, 1); } this.pts.geometry.setDrawRange(0, n); P.needsUpdate = C.needsUpdate = true;
    for (const m of [this.ringM, this.stem]) { m.count = nr; m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true; } this.beamM.count = this.nb; this.beamM.instanceMatrix.needsUpdate = true; if (this.nb) this.beamM.instanceColor.needsUpdate = true;
    for (const k in this.cls) { const q = this.cls[k]; q.im.count = q.n; q.im.instanceMatrix.needsUpdate = true; if (q.n) q.im.instanceColor.needsUpdate = true; }
  }
}
const _v3b = new V3();
const _v4 = new V3();
