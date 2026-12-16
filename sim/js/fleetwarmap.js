// 함대전 전역 맵(3D) — 행성 하나가 통째로 구(球)다. 표면을 끌어 돌려 보고(관성) 핀치/휠로 확대하며, 표면의 영토를 눌러 점령한다 (fleetwarui.js 가 쓴다)
//  · 행성: 행성마다 다른 표면 무늬(fleetwarholo.js 의 절차 생성 무늬 한 장) + 셰이더에서 얹는 잔 결·요철(Mercury · Mars 는 거칠고 가스 행성은 매끈) + 대기 테두리 빛 · 구름층(행성마다 다른 빛깔·밀도) · Saturn 고리와 그 그림자
//  · 영토: 영토 번호 한 장(가장 가까운 자리)과 경계까지의 거리 한 장을 구워 두고(fleetwarcore.js 의 같은 규칙), 영토별 상태(주인 빛깔 · 안개 · 고름 · 진입 불가)는 작은 표 한 장으로 셰이더에 넘긴다 → 영토가 몇 개든 그리는 호출은 그대로
//    안개: 못 본 영토는 어둡게 · 본 적 있는 영토는 흐리게 · 지금 보이는 영토는 그대로. 진입 불가 영토는 회색 줄무늬(종류마다 무늬가 다르다). 상태가 바뀔 때는 0.6초에 걸쳐 서서히 바뀐다 — 번쩍임 없음
//  · 시점: 행성 둘레를 도는 카메라(좌우 방위 · 위아래 기울기 · 거리). 끌면 표면이 손가락을 따라 돌고, 놓으면 관성으로 부드럽게 멈춘다. 확대 · 영토로 맞추기(focusSector) · 프리셋(preset) · 처음으로(resetView)
//    출격(dive): 고른 전장 쪽으로 내려앉는다 · 복귀(riseFrom): 그 전장에서 물러나며 넓어진다
//  · 함대: 주력함(기함은 거대한 전함) · 호위정 · 드론 편대. 표면 위 일정 고도의 궤도를 떠서 구 곡면을 따라 난다(고도에 따라 지는 그림자 점 · 궤적선). 영토 사이는 대권 곡선 항로,
//    출발·도착은 가속·감속(스프링)으로 부드럽게, 선회·기울기·대형 변환도 서서히. 함선은 우주함선으로 새로 만들었다(진영마다 색·실루엣이 다르다: 아군 흰 은빛 + 청록 · 적 흑철 + 붉은빛)
//  · 포화: 같은 전장에 양쪽이 있으면 빔 · 예광탄 · 굽어 날아가는 미사일 · 폭발(빛 덩이 + 불티 + 연기 + 번지는 고리)이 오간다. 모두 한 번 그리고 사그라진다 — 화면 전체 섬광·점멸·반복 없음
//  · 배경: 성운(셰이더로 한 번 구워 둔 무늬) · 별 · 먼 해
//  · 품질(낮음 · 보통 · 높음): 드론 수 · 구 분할 · 질감 · 별 · 불티 수 · 포화 빈도가 달라진다. 따로 캔버스를 만들지 않는다: 게임 렌더러로 이 장면을 그린다 (main.js → ui.fwFrame)
import * as THREE from "../vendor/three.module.min.js";
import * as FW from "./fleetwarcore.js";
import { planetTexture, ringTexture, ringGeo } from "./fleetwarholo.js";
import { toonMat } from "./toon.js";

const V3 = THREE.Vector3, PI = Math.PI, R = 100;   // 행성 반지름(월드 길이)
const QN = {
  low: { fxm: 0.5, drones: 8, seg: [56, 36], stars: 900, spr: 520, neb: 1024, ptex: 512, idw: 768, shots: 220, fire: 2.0, dec: 0.45, dr: 70, esc: 2, cloud: 0 },
  med: { fxm: 0.8, drones: 16, seg: [96, 64], stars: 1900, spr: 900, neb: 2048, ptex: 1024, idw: 1024, shots: 360, fire: 1.2, dec: 0.8, dr: 105, esc: 3, cloud: 1 },
  high: { fxm: 1, drones: 26, seg: [144, 96], stars: 3400, spr: 1500, neb: 2048, ptex: 1024, idw: 1024, shots: 520, fire: 0.9, dec: 1, dr: 140, esc: 4, cloud: 1 },
};
const SIDE = [0x4fd8ff, 0xff5a40], THR = [0x66ccff, 0xff8040], OWNC = [0xff5a40, 0xffc860, 0x4fd8ff];
const NS = 32, MAXF = 20, NSQ = 32, NESC = 4, NSHIP = MAXF * 2 * (1 + NESC), HMIN = R * 1.22, HMAX = R * 5.2;
// 함급: flag 기함(거대 전함) · cap 순양함 · car 항모 · des 구축함 — len 길이(월드) · turn 선회(rad/초) · bank 기울기 · w 사격 비중 [레이저, 속사, 미사일, 드론] · alt 비행 고도
const CLK = ["cap", "car", "des"];
const CLS = { flag: { len: 15, turn: 0.7, bank: 0.5, alt: 7.2, w: [0.3, 0.22, 0.38, 0.1] }, cap: { len: 7.4, turn: 1.1, bank: 0.7, alt: 5.8, w: [0.3, 0.3, 0.24, 0.16] },
  car: { len: 10, turn: 0.75, bank: 0.35, alt: 6.2, w: [0.08, 0.2, 0.14, 0.58] }, des: { len: 5.2, turn: 2.0, bank: 1.5, alt: 5.2, w: [0.1, 0.5, 0.28, 0.12] } };
const ESCL = 2.9;
// 호위정 대형(함선 기준 로컬: x 옆 · y 높이 · z 앞): 정지 = 뒤로 늘어선 쐐기 · 이동 = 한 줄 종대 · 교전 = 넓게 벌어진 산개. 대형이 바뀔 때는 서서히 옮겨 간다
const FORM = [
  [[-10, 0.8, -7], [10, 0.8, -7], [-17, 0.3, -13], [17, 0.3, -13]],
  [[-5, 0.4, -12], [5, 0.4, -12], [-5, 0.4, -22], [5, 0.4, -22]],
  [[-19, 1.2, 4], [19, 1.2, 4], [-12, -0.4, 14], [12, -0.4, 14]],
];
const _q2 = new THREE.Quaternion(), _v = new V3(), _v2 = new V3(), _v3 = new V3(), _v4 = new V3(), _v5 = new V3(), _q = new THREE.Quaternion(), _s = new V3(), _m = new THREE.Matrix4(), _c = new THREE.Color(), _e = new THREE.Euler(0, 0, 0, "YXZ");
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0), _sph = new THREE.Sphere(), YAX = new V3(0, 1, 0), ZAX = new V3(0, 0, 1);
const ease = (k) => (k < 0 ? 0 : k > 1 ? 1 : k * k * (3 - 2 * k));
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const wrapPI = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const hsh = (a, b) => { let n = Math.imul(a, 374761393) ^ Math.imul(b, 668265263); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
const add = (o) => Object.assign(o, { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
const lerpTo = (a, b, k) => a + (b - a) * k;
// 구 위 두 방향 사이의 대권 보간 (a, b 단위 벡터)
function slerpV(a, b, k, out) {
  const d = clamp(a.dot(b), -1, 1), w = Math.acos(d), s = Math.sin(w);
  if (s < 1e-5) return out.copy(a);
  return out.set(0, 0, 0).addScaledVector(a, Math.sin((1 - k) * w) / s).addScaledVector(b, Math.sin(k * w) / s);
}
// 행성마다 다른 모습: atm 대기 빛[r, g, b, 세기] · bump 요철 · spec 바다 반짝임 · det 잔 결 · cl 구름층 { col 빛깔 · cover 덮는 정도 · sc 크기 · st 늘어짐(가스 행성은 가로 줄무늬) · a 투명도 } · sky·gnd 함선에 닿는 둘레 빛 · n1·n2 성운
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

const NOISE3 = `float h3(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float n3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y), mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
  float fbm3(vec3 p){ float a = 0.0, k = 0.5; for (int i = 0; i < 3; i++) { a += k * n3(p); p = p * 2.03 + 11.7; k *= 0.5; } return a; }`;
const PL_VS = `varying vec3 vN; varying vec3 vW; varying vec3 vO; varying vec2 vU;
  void main(){ vU = uv; vO = position; vW = position; vN = normal; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`;
// 행성 표면: 무늬 + 잔 결/요철 + 햇빛 + 영토 상태(안개 · 주인 · 진입 불가) + 경계선 + 대기 테두리
const PL_FS = `varying vec3 vN; varying vec3 vW; varying vec3 vO; varying vec2 vU;
  uniform sampler2D uMap; uniform sampler2D uId; uniform sampler2D uEdge; uniform sampler2D uSt;
  uniform vec3 uSun; uniform vec3 uSunC; uniform vec4 uAtm; uniform vec3 uHaze; uniform vec4 uRing; uniform vec3 uRingN; uniform vec4 uK;   // uK: x 요철 · y 반짝임 · z 잔 결 · w 영토 수
  ${NOISE3}
  void main(){
    vec3 n0 = normalize(vN), o = normalize(vO), v = normalize(cameraPosition - vW);
    vec3 alb = texture2D(uMap, vU).rgb;
    float lum = dot(alb, vec3(0.3, 0.5, 0.2)), dn = 0.0;
    #ifdef DETAIL
      dn = fbm3(o * 34.0) * 0.6 + fbm3(o * 105.0 + 4.0) * 0.4;
      alb *= 1.0 + (dn - 0.5) * uK.z;
    #endif
    float hgt = (lum + dn * 0.45 * uK.z) * uK.x * 2.2;
    vec3 dpx = dFdx(vW), dpy = dFdy(vW), r1 = cross(dpy, n0), r2 = cross(n0, dpx); float det = dot(dpx, r1);
    vec3 n = normalize(abs(det) * n0 - sign(det) * (dFdx(hgt) * r1 + dFdy(hgt) * r2));
    float l0 = dot(n0, uSun), ndl = dot(n, uSun), lit = smoothstep(-0.12, 0.3, l0), d = clamp(ndl, 0.0, 1.0) * lit;
    vec3 amb = mix(vec3(0.07, 0.08, 0.1), uAtm.rgb * 0.42, 0.5) + 0.08;
    vec3 col = alb * (amb + uSunC * (1.25 * d + 0.12 * lit));
    float wat = clamp((alb.b - alb.r - 0.04) * 4.0, 0.0, 1.0);
    col += uSunC * uK.y * wat * pow(max(dot(reflect(-uSun, n0), v), 0.0), 55.0) * lit * 0.9;
    if (uRing.y > 0.0) { float t = -dot(vW, uRingN) / dot(uSun, uRingN); vec3 q = vW + uSun * t; float rq = length(q); if (t > 0.0 && rq > uRing.x && rq < uRing.y) col *= 0.55; }
    // 영토
    vec2 ii = floor(texture2D(uId, vU).rg * 255.0 + 0.5); float eg = texture2D(uEdge, vU).r, id = (eg * (ii.x < ii.y ? 1.0 : -1.0) >= 0.0) ? ii.x : ii.y, cu = (id + 0.5) / uK.w;
    vec4 s0 = texture2D(uSt, vec2(cu, 0.125)), s1 = texture2D(uSt, vec2(cu, 0.375)), s2 = texture2D(uSt, vec2(cu, 0.625));
    float g = dot(col, vec3(0.3, 0.5, 0.2)), vis = s1.x, bk = s1.z, e = abs(eg), fw = fwidth(e) + 1e-4;
    vec3 known = mix(vec3(g), col, 0.5) * 0.6 + uHaze * 0.05, dark = vec3(g) * 0.16 + uHaze * 0.1 + vec3(0.008, 0.016, 0.032);
    vec3 own = mix(vec3(0.62, 0.74, 0.92) * 0.55, s0.rgb, s0.a);
    float ln = 1.0 - smoothstep(fw * 0.5, fw * 1.6, e), gl = 1.0 - smoothstep(fw * 1.2, fw * 4.6, e);
    float kv = smoothstep(0.0, 0.5, vis); ln *= bk > 0.5 ? 1.0 : 0.35 + 0.65 * kv; gl *= bk > 0.5 ? 1.0 : kv;
    if (bk < 0.5) {
      col = mix(dark, mix(known, col, smoothstep(0.55, 1.0, vis)), smoothstep(0.0, 0.5, vis));
      col = mix(col, col * 0.78 + s0.rgb * (0.22 + g * 0.5), s0.a * 0.55 * smoothstep(0.2, 0.7, vis));
      col *= 1.0 + 0.24 * s1.y; col += vec3(0.04, 0.09, 0.13) * s1.y;
      float hi = s1.w; col += (hi > 0.0 ? vec3(0.5, 0.38, 0.1) : vec3(0.5, 0.1, 0.06)) * abs(hi) * (0.35 + 0.65 * smoothstep(0.7, 0.0, acos(clamp(dot(o, s2.xyz), -1.0, 1.0))));
      col = mix(col, own * 1.15, ln * (0.42 + 0.4 * s1.y + 0.25 * s0.a));
      col += own * gl * (0.05 + 0.1 * s1.y + 0.07 * s0.a);
    } else {
      float dc = acos(clamp(dot(o, s2.xyz), -1.0, 1.0)), st = dot(o, vec3(0.8, 0.5, 0.33)) * 96.0, hat = smoothstep(0.32, 0.5, abs(fract(st) - 0.5)), nz = n3(o * 46.0);
      vec3 base = vec3(g) * 0.55 + 0.05;
      if (bk < 1.5) { base = vec3(g) * 0.8 + 0.16 + vec3(0.02, 0.03, 0.05) * nz; }
      else if (bk < 2.5) { base *= (0.55 + 0.5 * smoothstep(0.1, 0.26, dc)) * (0.75 + 0.55 * smoothstep(0.07, 0.0, abs(dc - 0.27))); }
      else if (bk < 3.5) { base += vec3(0.1, 0.09, 0.0) * smoothstep(0.5, 0.74, n3(o * 22.0)); }
      else if (bk < 4.5) { base *= 0.8 + 0.45 * n3(vec3(o.x * 6.0, o.y * 22.0, o.z * 6.0)); }
      else { base += vec3(0.2, 0.05, 0.0) * smoothstep(0.55, 0.64, nz) * 0.6; }
      col = base * (0.55 + 0.9 * (amb.r + d)) * (0.78 + 0.34 * hat);
      col = mix(col, vec3(0.72, 0.74, 0.8) * 0.5, ln * 0.5); col += vec3(0.5, 0.5, 0.55) * gl * 0.04;
      float hi = s1.w; col += vec3(0.55, 0.1, 0.07) * max(0.0, -hi) * (0.4 + 0.6 * smoothstep(0.7, 0.0, dc));
    }
    float fr = 1.0 - max(dot(n0, v), 0.0), dk = smoothstep(-0.3, 0.45, l0);
    col *= 1.0 - 0.3 * pow(fr, 3.0);
    col += uAtm.rgb * uAtm.a * (pow(fr, 2.6) * 0.5 + pow(fr, 6.0) * 0.7) * (0.28 + 0.72 * dk);
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;
// 구름층: 행성 위에 얇게 뜬 껍질. 값 잡음으로 덩이를 만들고 햇빛을 받는 쪽이 밝다 (아주 느리게 흐른다)
const CL_FS = `varying vec3 vN; varying vec3 vW; varying vec3 vO; uniform vec3 uSun; uniform vec3 uCol; uniform vec4 uP; uniform float uT;
  ${NOISE3}
  void main(){
    vec3 n = normalize(vN), o = normalize(vO); float c = cos(uT), s = sin(uT);
    vec3 q = vec3(c * o.x + s * o.z, o.y, -s * o.x + c * o.z), p = q * uP.y * vec3(1.0, uP.z, 1.0);
    #ifdef CWARP
      float w = fbm3(p + 3.1 * fbm3(p * 0.7 + 2.0));
    #else
      float w = fbm3(p);
    #endif
    float dn = smoothstep(1.0 - uP.x - 0.12, 1.0 - uP.x + 0.16, w), l = dot(n, uSun), day = smoothstep(-0.25, 0.55, l);
    vec3 v = normalize(cameraPosition - vW); float fr = 1.0 - max(dot(n, v), 0.0);
    gl_FragColor = vec4(uCol * (0.2 + 0.95 * day), dn * uP.w * (0.8 + 0.4 * fr));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;
const HALO_FS = `varying vec3 vN; varying vec3 vW; uniform vec3 uSun; uniform vec4 uAtm;
  void main(){ vec3 n = normalize(vN); float f = abs(dot(n, normalize(cameraPosition - vW))), a = pow(smoothstep(0.0, 0.34, f), 2.4); float l = dot(n, uSun); gl_FragColor = vec4(uAtm.rgb * uAtm.a * a * (0.06 + 0.7 * smoothstep(-0.35, 0.4, l)), 1.0); }`;
const RING_FS = `uniform sampler2D map; uniform vec3 sunDir; uniform float uR; varying vec2 vU; varying vec3 vW;
  float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1.0, 0.0)), f.x), mix(h2(i + vec2(0.0, 1.0)), h2(i + vec2(1.0, 1.0)), f.x), f.y); }
  void main(){ vec4 c = texture2D(map, vU); float fine = 0.72 + 0.28 * n2(vec2(vU.x * 420.0, 0.5)) * (0.6 + 0.4 * n2(vec2(vU.x * 1500.0, 0.5)));
    float b = dot(vW, sunDir), d2 = dot(vW, vW) - b * b, shd = b < 0.0 ? smoothstep(uR * uR * 0.9, uR * uR * 1.06, d2) : 1.0;
    gl_FragColor = vec4(c.rgb * fine * (0.06 + 0.8 * shd), c.a * (0.5 + 0.4 * fine));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;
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
const SPR_VS = `attribute vec3 iPos; attribute vec4 iCol; attribute float iSz; varying vec2 vU; varying vec4 vC;
  void main(){ vU = position.xy * 2.0; vC = iCol; vec4 mv = viewMatrix * vec4(iPos, 1.0); mv.xy += position.xy * iSz; gl_Position = projectionMatrix * mv; }`;
const SPR_ADD = `varying vec2 vU; varying vec4 vC; void main(){ float r = length(vU), a = max(0.0, 1.0 - r); a = a * a * 0.8 + pow(a, 7.0) * 0.7; gl_FragColor = vec4(vC.rgb * a * vC.a, 1.0); }`;
const SPR_SMK = `varying vec2 vU; varying vec4 vC; void main(){ float r = length(vU), a = smoothstep(1.0, 0.15, r); gl_FragColor = vec4(vC.rgb * (0.75 + 0.25 * (0.5 - vU.y * 0.5)), a * vC.a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;
const RING_VS = "varying vec2 vU; varying vec3 vW; void main(){ vU = uv; vec4 wp = modelMatrix * vec4(position, 1.0); vW = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }";
// 선체의 불빛은 늘 같은 밝기(시간에 따라 변하지 않는다)
const FXC = "varying vec3 vC; void main(){ gl_FragColor = vec4(vC, 1.0); }";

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
const FN = new V3(), F1 = new V3(), F2 = new V3();

export function mapBloom(q) { return { strength: q === "high" ? 0.5 : 0.4, radius: 0.62, threshold: 0.82, ink: false, look: { ao: 0, scatter: 0, shafts: 0, vignette: 0.3, contrast: 0.2 } }; }

// 같은 전역에서는 한 번만 굽는다 (영토 번호 · 경계 거리)
const BAKE = new Map();
function bake(D, W) {
  const key = D.ws + ":" + D.n + ":" + W + ":" + D.S[3].toFixed(3) + D.S[4].toFixed(3); let o = BAKE.get(key); if (o) return o;
  const H = W >> 1, ids = new Uint8Array(W * H * 2), eg = new Uint16Array(W * H), out = { id: 0, d1: 0, d2: 0 };
  for (let iy = 0; iy < H; iy++) {
    const th = (1 - (iy + 0.5) / H) * PI, st = Math.sin(th), ct = Math.cos(th);
    for (let ix = 0; ix < W; ix++) {
      const ph = ((ix + 0.5) / W) * 2 * PI, x = -Math.cos(ph) * st, z = Math.sin(ph) * st, i = iy * W + ix;
      FW.cellAt(D, x, ct, z, out); const S = D.S;
      // 둘째로 가까운 자리 번호
      let b2 = -2, i2 = 0; const px = x, py = ct, pz = z;
      for (let j = 0; j < D.n; j++) { if (j === out.id) continue; const d = px * S[j * 3] + py * S[j * 3 + 1] + pz * S[j * 3 + 2]; if (d > b2) { b2 = d; i2 = j; } }
      ids[i * 2] = out.id; ids[i * 2 + 1] = i2;
      eg[i] = THREE.DataUtils.toHalfFloat((out.id < i2 ? 1 : -1) * Math.max(0, out.d1 - out.d2));
    }
  }
  if (BAKE.size > 3) { for (const k of BAKE.keys()) { BAKE.delete(k); break; } }
  BAKE.set(key, (o = { W, H, ids, eg })); return o;
}
const dispose = (root) => root.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) { for (const u of Object.values(o.material.uniforms || {})) if (u.value && u.value.isTexture) u.value.dispose(); o.material.dispose(); } });
// 단위 벡터 n 에 접하는 두 축
function tang(n, e1, e2) { if (Math.abs(n.y) > 0.97) e1.set(1, 0, 0); else e1.crossVectors(n, YAX); e1.normalize(); e2.crossVectors(n, e1); return e1; }

export class TheaterMap {
  // renderer = 게임 렌더러(성운을 한 번 굽는 데 쓴다) · q = "low" | "med" | "high"
  constructor(renderer, q = "med") {
    this.r = renderer; this.q = QN[q] ? q : "med"; const Q = (this.Q = QN[this.q]);
    const sc = (this.scene = new THREE.Scene());
    sc.background = new THREE.Color(0x02040a);
    this.camera = new THREE.PerspectiveCamera(38, 2, 2, 9000);
    // 시점: 행성 중심을 보며 도는 카메라(방위 yaw · 기울기 pitch · 거리 d). g = 가려는 곳
    this.yaw = 0.3; this.pitch = 0.35; this.d = 340; this.g = { yaw: 0.3, pitch: 0.35, d: 340 }; this.vy = 0; this.vp = 0; this.auto = 0; this.fru = new THREE.Frustum(); this._hiT = 0; this._ls = 0; this.dragT = 0;
    this.intro = 0; this.t = 0; this.sel = -1; this.selF = 0; this.follow = -1; this.slowT = 0; this.diveT = -1; this.diveK = 0; this.diveDur = 2.6; this.rise = 0;
    this.rect = { x: 0, y: 0, w: 1, h: 1 }; this.W = 1; this.H = 1; this.p = -1; this.sid = null; this.fr = new Map(); this.T = null; this.drop = null; this.hov = -1; this.rej = null; this.sv = []; this.nP = 0; this.nAll = 0;
    this.sunV = new V3(0.5, 0.3, 0.8).normalize(); this.sunLive = new V3(0.5, 0.3, 0.8).normalize(); this.decKey = null; this.lanes = []; this.planetG = null;
    this.sun = new THREE.DirectionalLight(0xffffff, 2.8); sc.add(this.sun); sc.add(this.sun.target); this.hemi = new THREE.HemisphereLight(0xbfd4ff, 0x30384c, 1.2); sc.add(this.hemi);
    // 선체 재질: 금속(가짜 하늘 반사 · 매끈한 음영 · 림) · 발광(늘 같은 밝기)
    this.mats = {
      hull: toonMat({ color: 0xffffff, vertexColors: true, spec: 0.7, shine: 70, rim: 0.55, rimEdge: 0.5, metal: true, env: 0.85, soft: 0.7, sheen: 0.35, side: THREE.DoubleSide }),
      glow: new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true, fog: false }),
    };
    this._sky(); this._decor(); this._ships(); this._drones(); this._fx();
  }
  // ── 배경: 성운 · 별 · 해 ──
  _sky() {
    const Q = this.Q, sc = this.scene;
    this.nebRT = new THREE.WebGLRenderTarget(Q.neb, Q.neb / 2, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping });
    this.nebMat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { c1: { value: new THREE.Color() }, c2: { value: new THREE.Color() }, bn: { value: new V3(0.25, 0.9, 0.36).normalize() }, seed: { value: 1 } }, vertexShader: "varying vec2 vU; void main(){ vU = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }", fragmentShader: NEB_FS });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(5000, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { map: { value: this.nebRT.texture }, sunDir: { value: new V3(0, 1, 0) }, sunC: { value: new THREE.Color() } },
      vertexShader: "varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }", fragmentShader: SKY_FS }));
    this.sky.frustumCulled = false; this.sky.renderOrder = -10; sc.add(this.sky);
    const n = Q.stars, pos = new Float32Array(n * 3), col = new Float32Array(n * 3), sz = new Float32Array(n), bn = this.nebMat.uniforms.bn.value;
    for (let i = 0; i < n; i++) {
      const a = hsh(i, 1) * PI * 2, y = hsh(i, 2) * 2 - 1, r = Math.sqrt(1 - y * y); _v.set(r * Math.cos(a), y, r * Math.sin(a));
      if (i % 5 < 3) { _v.addScaledVector(bn, -_v.dot(bn) * (0.55 + 0.4 * hsh(i, 9))).normalize(); }
      const m = Math.pow(hsh(i, 3), 5), k = 0.35 + 0.65 * m + 0.25 * hsh(i, 6), tc = hsh(i, 4);
      pos.set([_v.x * 4600, _v.y * 4600, _v.z * 4600], i * 3); col.set([k * (tc > 0.7 ? 1 : 0.8 + tc * 0.25), k * (0.86 + 0.1 * tc), k * (tc < 0.35 ? 1 : 0.72 + 0.3 * (1 - tc))], i * 3); sz[i] = 1.3 + m * 4.2 + hsh(i, 5) * 0.9;
    }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.BufferAttribute(col, 3)); g.setAttribute("aS", new THREE.BufferAttribute(sz, 1));
    this.stars = new THREE.Points(g, new THREE.ShaderMaterial(add({ vertexColors: true, uniforms: { uPx: { value: 1 } }, vertexShader: "attribute float aS; uniform float uPx; varying vec3 vC; void main(){ vC = color; gl_PointSize = aS * uPx; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: "varying vec3 vC; void main(){ float r = length(gl_PointCoord - 0.5) * 2.0, a = max(0.0, 1.0 - r); gl_FragColor = vec4(vC * (a * a + pow(a, 6.0)), 1.0); }" })));
    this.stars.frustumCulled = false; this.stars.renderOrder = -9; sc.add(this.stars);
  }
  // 표면 장식: 바위 · 얼음 기둥 · 기뢰 · 정거장 · 중계 위성 (영토마다 흩뿌려 두고, 본 영토만 보인다)
  _decor() {
    const sc = this.scene, inst = (geo, mat, n, ro = 0) => { const im = new THREE.InstancedMesh(geo, mat, n); im.count = 0; im.frustumCulled = false; im.renderOrder = ro; sc.add(im); return im; };
    const rg = new THREE.IcosahedronGeometry(1, 0); rg.scale(1, 0.8, 0.88);
    this.rock = inst(rg, toonMat({ color: 0xffffff, flat: true, rim: 0.35, rimEdge: 0.5, soft: 0.5 }), 900);
    const cg = new THREE.ConeGeometry(0.34, 1, 5); cg.translate(0, 0.5, 0);
    this.spire = inst(cg, toonMat({ color: 0xffffff, flat: true, spec: 0.6, shine: 60, rim: 0.7, rimEdge: 0.45, soft: 0.5, emissive: 0x16324a }), 400);
    const sp = []; for (let k = 0; k < 6; k++) { const s = new THREE.ConeGeometry(0.035, 0.2, 4); s.translate(0, 0.2, 0); s.applyMatrix4(_m.makeRotationFromEuler(_e.set([0, PI, PI / 2, -PI / 2, 0, 0][k], 0, [0, 0, 0, 0, PI / 2, -PI / 2][k]))); sp.push(s); }
    this.mineM = inst(mergeGeo([new THREE.IcosahedronGeometry(0.13, 1), ...sp]), toonMat({ color: 0x4a2a30, emissive: 0x7a1a20, spec: 0.5, rim: 0.5 }), 200);
    const d1 = new THREE.TorusGeometry(0.62, 0.07, 8, 28); d1.rotateX(PI / 2); const d2 = new THREE.CylinderGeometry(0.16, 0.16, 0.7, 10), d3 = new THREE.BoxGeometry(1.24, 0.05, 0.1), d4 = new THREE.BoxGeometry(0.1, 0.05, 1.24), d5 = new THREE.TorusGeometry(0.3, 0.035, 6, 20); d5.rotateX(PI / 2); d5.translate(0, 0.3, 0);
    const d6 = new THREE.BoxGeometry(0.5, 0.02, 0.9); d6.translate(1.0, 0, 0); const d7 = d6.clone(); d7.translate(-2.0, 0, 0);
    this.dockM = inst(mergeGeo([d1, d2, d3, d4, d5, d6, d7], [0xc8d8d0, 0x9fb8b0, 0x8fa8a0, 0x8fa8a0, 0x60ffa0, 0x2a4a8a, 0x2a4a8a]), toonMat({ color: 0xffffff, vertexColors: true, emissive: 0x0c2a18, spec: 0.6, rim: 0.5, soft: 0.5 }), 4);
    const s1 = new THREE.BoxGeometry(0.2, 0.2, 0.3), s2 = new THREE.BoxGeometry(0.9, 0.02, 0.22), s3 = new THREE.ConeGeometry(0.16, 0.14, 12, 1, true); s3.rotateX(PI); s3.translate(0, 0.2, 0); const s4 = new THREE.CylinderGeometry(0.012, 0.012, 0.3, 4); s4.translate(0, 0.28, 0);
    this.relayM = inst(mergeGeo([s1, s2, s3, s4], [0xc8ccd4, 0x2a4a9a, 0xe8ecf0, 0x9098a0]), toonMat({ color: 0xffffff, vertexColors: true, emissive: 0x08241c, spec: 0.7, rim: 0.5, soft: 0.5, side: THREE.DoubleSide }), 200);
  }
  _sprMesh(n, fs, additive) {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const P = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3), C = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4), S = new THREE.InstancedBufferAttribute(new Float32Array(n), 1);
    P.setUsage(THREE.DynamicDrawUsage); C.setUsage(THREE.DynamicDrawUsage); S.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute("iPos", P); g.setAttribute("iCol", C); g.setAttribute("iSz", S); g.instanceCount = 0;
    const o = { vertexShader: SPR_VS, fragmentShader: fs, transparent: true, depthWrite: false, fog: false };
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial(additive ? add(o) : o)); m.frustumCulled = false; m.userData = { P, C, S, n }; this.scene.add(m); return m;
  }
  _ships() {
    const M = this.mats, sc = this.scene;
    // 선체: 진영 × 함급마다 InstancedMesh 둘(선체 · 불빛). 길이 1 짜리를 함급 길이로 키워 쓴다
    const mk = (cl, e, n) => {
      const g = shipGeo(cl, e), list = [];
      const im = new THREE.InstancedMesh(g.hull, M.hull, n); im.count = 0; im.frustumCulled = false; sc.add(im); list.push(im);
      if (g.glow) { const gm = new THREE.InstancedMesh(g.glow, M.glow, n); gm.count = 0; gm.frustumCulled = false; gm.renderOrder = 1; sc.add(gm); list.push(gm); }
      return { list, n: 0 };
    };
    this.hull = [0, 1].map((s) => ({ flag: mk("flag", s, 1), cap: mk("cap", s, MAXF), car: mk("car", s, MAXF), des: mk("des", s, MAXF), esc: mk("esc", s, MAXF * NESC) }));
    // 함선 아래 표면에 지는 그림자 점(고도를 보여 준다)
    const sg = new THREE.PlaneGeometry(1, 1); sg.rotateX(-PI / 2);
    this.shadow = new THREE.InstancedMesh(sg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false,
      vertexShader: "varying vec2 vU; void main(){ vU = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }", fragmentShader: "varying vec2 vU; void main(){ float a = smoothstep(1.0, 0.2, length(vU)); gl_FragColor = vec4(0.0, 0.0, 0.02, a * 0.5); }" }), MAXF * 2);
    this.shadow.count = 0; this.shadow.frustumCulled = false; this.shadow.renderOrder = 1; sc.add(this.shadow);
    // 고리 묶음: 영토 표지(주인 색) · 고른 영토 · 카드 효과
    const rgm = new THREE.RingGeometry(0.93, 1, 64); rgm.rotateX(-PI / 2);
    this.ringN = 260; this.ring = new THREE.InstancedMesh(rgm, new THREE.MeshBasicMaterial(add({ color: 0xffffff, side: THREE.DoubleSide })), this.ringN); this.ring.count = 0; this.ring.frustumCulled = false; this.ring.renderOrder = 3; sc.add(this.ring);
    this.fxRings = [];
    // 함대 전력 막대
    const hg = new THREE.InstancedBufferGeometry(); hg.setAttribute("position", new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3)); hg.setIndex([0, 1, 2, 0, 2, 3]);
    this.hpP = new THREE.InstancedBufferAttribute(new Float32Array(MAXF * 2 * 3), 3); this.hpV = new THREE.InstancedBufferAttribute(new Float32Array(MAXF * 2 * 4), 4); hg.setAttribute("iPos", this.hpP); hg.setAttribute("iVal", this.hpV); hg.instanceCount = 0;
    this.hp = new THREE.Mesh(hg, new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, fog: false, uniforms: { uAsp: { value: 1 } },
      vertexShader: "attribute vec3 iPos; attribute vec4 iVal; uniform float uAsp; varying vec2 vU; varying vec4 vV; void main(){ vU = position.xy + 0.5; vV = iVal; vec4 c = projectionMatrix * viewMatrix * vec4(iPos, 1.0); c.xy += position.xy * vec2(iVal.z / uAsp, 0.011) * 2.0 * c.w; gl_Position = c; }",
      fragmentShader: "varying vec2 vU; varying vec4 vV; void main(){ vec3 col = vV.y < 0.5 ? vec3(0.31, 0.88, 1.0) : vec3(1.0, 0.38, 0.26); float edge = step(0.14, vU.y) * step(vU.y, 0.86) * step(0.012, vU.x) * step(vU.x, 0.988); vec3 c = vU.x < vV.x ? col : vec3(0.08, 0.1, 0.14); gl_FragColor = vec4(mix(vec3(0.0), c, edge), 0.9 * vV.w); }" }));
    this.hp.frustumCulled = false; this.hp.renderOrder = 9; sc.add(this.hp);
    // 선: 항로 · 궤적 · 함선에서 표면으로 내린 줄
    const NL = (this.lineN = 2600), lg = new THREE.BufferGeometry(); lg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(NL * 6), 3)); lg.setAttribute("color", new THREE.BufferAttribute(new Float32Array(NL * 6), 3)); lg.setDrawRange(0, 0);
    this.line = new THREE.LineSegments(lg, new THREE.LineBasicMaterial(add({ color: 0xffffff, vertexColors: true }))); this.line.frustumCulled = false; this.line.renderOrder = 3; sc.add(this.line);
  }
  _drones() {
    const N = (this.dN = this.Q.drones), T = (this.dT = N * NSQ), sc = this.scene;
    // 드론: 뾰족한 동체 + 뒤로 젖힌 날개 + 꼬리날개. 분사 빛은 같은 행렬을 쓰는 둘째 묶음
    const b = new THREE.ConeGeometry(0.045, 0.3, 5); b.rotateX(-PI / 2); const w = new THREE.BufferGeometry();
    w.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, -0.06, 0.17, -0.01, 0.13, 0, 0, 0.09, 0, 0, -0.06, 0, 0, 0.09, -0.17, -0.01, 0.13, 0, 0.005, -0.06, 0, 0.005, 0.09, 0.17, -0.005, 0.13, 0, 0.005, -0.06, -0.17, -0.005, 0.13, 0, 0.005, 0.09], 3)); w.computeVertexNormals();
    const f = new THREE.BoxGeometry(0.008, 0.07, 0.07); f.translate(0, 0.04, 0.1);
    this.drone = new THREE.InstancedMesh(mergeGeo([b, w, f]), toonMat({ color: 0x8a94a4, spec: 0.6, shine: 50, rim: 0.6, rimEdge: 0.45, soft: 0.5, side: THREE.DoubleSide }), T); this.drone.frustumCulled = false; sc.add(this.drone);
    const eg = new THREE.OctahedronGeometry(0.05, 0); eg.scale(0.8, 0.8, 2.2); eg.translate(0, 0, 0.2);
    this.droneG = new THREE.InstancedMesh(eg, new THREE.MeshBasicMaterial(add({ color: 0xffffff })), T); this.droneG.frustumCulled = false; this.droneG.renderOrder = 4; sc.add(this.droneG);
    this.droneG.instanceMatrix = this.drone.instanceMatrix;
    this.dp = new Float32Array(T * 3); this.dv = new Float32Array(T * 3); this.dOn = new Uint8Array(T); this.dCnt = new Uint8Array(NSQ); this.dSide = new Int8Array(NSQ).fill(-1);
    for (let i = 0; i < T; i++) { this.drone.setMatrixAt(i, ZERO); this.drone.setColorAt(i, _c.set(0xa8dcff)); }
    this.droneG.instanceColor = this.drone.instanceColor; this.drone.count = this.droneG.count = 0;
  }
  _fx() {
    const NS = (this.shotN = this.Q.shots);
    this.shotM = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(add({ color: 0xffffff })), NS); this.shotM.frustumCulled = false; this.shotM.renderOrder = 5; this.scene.add(this.shotM);
    this.shots = Array.from({ length: NS }, () => ({ on: false, t: 0, T: 1, m: 0, a: new V3(), b: new V3(), c: new V3(), col: 0, len: 0.3, w: 0.05, boom: 0, trail: 0 })); this.shotI = 0;
    for (let i = 0; i < NS; i++) { this.shotM.setMatrixAt(i, ZERO); this.shotM.setColorAt(i, _c.set(0)); }
    // 빛 덩이 · 연기: 알갱이 { 자리 · 속도 · 수명 · 크기(처음 → 끝) · 빛깔 }
    this.sprA = this._sprMesh(this.Q.spr, SPR_ADD, true); this.sprA.renderOrder = 6;
    this.sprS = this._sprMesh(this.Q.spr >> 1, SPR_SMK, false); this.sprS.renderOrder = 5;
    this.parts = [[], []]; this.later = []; this.zs = 1; this.wq = {}; this.sk = new Map();
  }

  // ── 행성 p 와 전역 T 의 표면 · 배경을 만든다 ──
  setPlanet(p) { if (this.p === p) return; this.p = p; this.sid = null; this._unbind(); this.fr.clear(); this.clearFx(); }
  _unbind() { if (this.planetG) { this.scene.remove(this.planetG); dispose(this.planetG); this.planetG = null; } }
  _bind(T) {
    const p = T.p, Q = this.Q, L = (this.L = LOOKS[p]), U = this.uni = {};
    this.p = p; this.sid = T.sid; this._unbind(); this.fr.clear(); this.clearFx(); this.sel = -1; this.selF = 0; this.follow = -1; this.rej = null; this.decKey = null; this.stInit = 1; this.lanes = null;
    const D = (this.D = FW.siteData(T)), n = (this.nAll = D.n), nP = (this.nP = T.S.length);
    this.sv = D.all.map((s) => new V3(s.v[0], s.v[1], s.v[2]).normalize());
    const B = bake(D, Q.idw), tex = (d, w, h, fmt, ty, lin) => { const t = new THREE.DataTexture(d, w, h, fmt, ty); t.magFilter = t.minFilter = lin ? THREE.LinearFilter : THREE.NearestFilter; t.wrapS = THREE.RepeatWrapping; t.generateMipmaps = false; t.needsUpdate = true; return t; };
    this.stD = new Float32Array(n * 16);
    const sd = this.stD;
    for (let i = 0; i < n; i++) { const v = this.sv[i]; sd[(2 * n + i) * 4] = v.x; sd[(2 * n + i) * 4 + 1] = v.y; sd[(2 * n + i) * 4 + 2] = v.z; sd[(n + i) * 4 + 2] = i < nP ? 0 : FW.BK.indexOf(D.all[i].k) + 1; sd[(n + i) * 4] = i < nP ? 0 : 1; }
    this.stT = tex(sd, n, 4, THREE.RGBAFormat, THREE.FloatType, false);
    _c.set(L.haze);
    Object.assign(U, {
      uMap: { value: planetTexture(p, Q.ptex) }, uId: { value: tex(B.ids, B.W, B.H, THREE.RGFormat, THREE.UnsignedByteType, false) }, uEdge: { value: tex(B.eg, B.W, B.H, THREE.RedFormat, THREE.HalfFloatType, true) }, uSt: { value: this.stT },
      uSun: { value: this.sunLive }, uSunC: { value: new THREE.Color(L.sunC) }, uAtm: { value: new THREE.Vector4(...L.atm) }, uHaze: { value: new V3(_c.r, _c.g, _c.b) },
      uRing: { value: new THREE.Vector4(R * 1.3, L.ring ? R * 2.4 : 0, 0, 0) }, uRingN: { value: new V3(0, 1, 0) }, uK: { value: new THREE.Vector4(L.bump, L.spec, L.det, n) },
    });
    U.uMap.value.anisotropy = 4;
    const G = (this.planetG = new THREE.Group()); this.scene.add(G);
    this.planet = new THREE.Mesh(new THREE.SphereGeometry(R, Q.seg[0], Q.seg[1]), new THREE.ShaderMaterial({ uniforms: U, vertexShader: PL_VS, fragmentShader: PL_FS, defines: Q.cloud ? { DETAIL: "" } : {}, fog: false }));
    this.planet.frustumCulled = false; G.add(this.planet);
    this.halo = new THREE.Mesh(new THREE.SphereGeometry(R * 1.12, 48, 32), new THREE.ShaderMaterial(add({ side: THREE.BackSide, uniforms: { uSun: U.uSun, uAtm: U.uAtm }, vertexShader: PL_VS, fragmentShader: HALO_FS })));
    this.halo.frustumCulled = false; this.halo.renderOrder = 1; G.add(this.halo);
    this.cloud = null;
    if (L.cl && Q.cloud) {
      _c.set(L.cl.col);
      this.cloud = new THREE.Mesh(new THREE.SphereGeometry(R * 1.014, Math.round(Q.seg[0] * 0.7), Math.round(Q.seg[1] * 0.7)), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, defines: p === 2 ? {} : { CWARP: "" },
        uniforms: { uSun: U.uSun, uCol: { value: new THREE.Color(L.cl.col) }, uP: { value: new THREE.Vector4(L.cl.cover, L.cl.sc, L.cl.st, L.cl.a) }, uT: { value: 0 } }, vertexShader: PL_VS, fragmentShader: CL_FS }));
      this.cloud.frustumCulled = false; this.cloud.renderOrder = 2; G.add(this.cloud);
    }
    if (L.ring) {
      const tilt = new THREE.Group(); tilt.rotation.set(0.14, 0, 0.42); G.add(tilt);
      const rg = new THREE.Mesh(ringGeo(R * 1.3, R * 2.4, 128), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, uniforms: { map: { value: ringTexture() }, sunDir: { value: this.sunLive }, uR: { value: R } }, vertexShader: RING_VS, fragmentShader: RING_FS }));
      rg.frustumCulled = false; rg.renderOrder = 2; tilt.add(rg); tilt.updateMatrixWorld(true); U.uRingN.value.set(0, 1, 0).applyQuaternion(tilt.quaternion);
    }
    // 성운을 이 행성 빛깔로 굽는다
    const NU = this.nebMat.uniforms; NU.c1.value.set(L.n1); NU.c2.value.set(L.n2); NU.seed.value = 3.7 + p * 5.3;
    const r = this.r, old = r.getRenderTarget(), qs = new THREE.Scene(), qm = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.nebMat); qm.frustumCulled = false; qs.add(qm);
    r.setRenderTarget(this.nebRT); r.render(qs, this.camera); r.setRenderTarget(old); qm.geometry.dispose();
    this.sky.material.uniforms.sunDir.value.copy(this.sunLive); this.sky.material.uniforms.sunC.value.set(L.sunC);
    this.sun.color.set(L.sunC); this.hemi.color.set(L.sky).lerp(_c.set(0xffffff), 0.35); this.hemi.groundColor.set(L.gnd).lerp(_c.set(L.haze), 0.35);
    this._scatter(T); this._laneBuild(T);
    this.resetView(true);
  }
  // 영토마다 장식을 흩뿌려 둔다 (영토 안에 드는 방향만)
  _scatter(T) {
    const D = this.D, out = { id: 0, d1: 0, d2: 0 }, dec = (this.dec = []), nP = this.nP, e1 = new V3(), e2 = new V3(), q = new V3();
    const put = (i, kind, cnt, rad) => { const c = this.sv[i]; tang(c, e1, e2); let ok = 0; for (let t = 0; t < cnt * 6 && ok < cnt; t++) { const a = hsh(i * 31 + t, 5) * PI * 2, rr = Math.sqrt(hsh(i * 31 + t, 6)) * rad; q.copy(c).addScaledVector(e1, Math.cos(a) * rr).addScaledVector(e2, Math.sin(a) * rr).normalize(); FW.cellAt(D, q.x, q.y, q.z, out); if (out.id !== i) continue; dec.push({ s: i, kind, d: q.clone(), sc: 0.5 + hsh(i * 31 + t, 7), sd: hsh(i * 31 + t, 8) }); ok++; } };
    const dn = this.Q.dec;
    for (let i = 0; i < nP; i++) {
      const k = T.S[i].k;
      if (k === "rock") put(i, "rock", Math.round(14 * dn), 0.3); else if (k === "debris") put(i, "deb", Math.round(16 * dn), 0.32); else if (k === "mine") put(i, "mine", Math.round(5 * dn), 0.26); else if (k === "relay") put(i, "relay", Math.round(3 * dn), 0.24); else if (k === "ice") put(i, "spire", Math.round(8 * dn), 0.26);
      if (T.S[i].hq) dec.push({ s: i, kind: "dock", d: this.sv[i].clone(), sc: 1, sd: i });
    }
    for (let j = nP; j < this.nAll; j++) if (D.all[j].k === "ice" || D.all[j].k === "crater") put(j, D.all[j].k === "ice" ? "spire" : "rock", Math.round(10 * dn), 0.3);
  }
  _laneBuild(T) {
    const L = (this.lanes = []);
    for (const a of T.S) for (const j of a.nb) if (j > a.i) {
      const A = this.sv[a.i], Bv = this.sv[j], ang = A.angleTo(Bv), k0 = Math.min(0.3, 0.11 / ang), n = Math.max(4, Math.round((ang * R) / 5.5));
      for (let q = 0; q < n; q += 2) { const t0 = k0 + (1 - 2 * k0) * (q / n), t1 = k0 + (1 - 2 * k0) * ((q + 1) / n); slerpV(A, Bv, t0, _v).multiplyScalar(R + 1.7); slerpV(A, Bv, t1, _v2).multiplyScalar(R + 1.7); L.push(a.i, j, _v.x, _v.y, _v.z, _v2.x, _v2.y, _v2.z); }
    }
  }
  clearFx() {
    this.shots.forEach((s, i) => { s.on = false; this.shotM.setMatrixAt(i, ZERO); }); this.wq = {}; this.sk.clear(); this.later.length = 0;
    this.shotM.instanceMatrix.needsUpdate = true; this.fxRings.length = 0; this.parts[0].length = this.parts[1].length = 0;
    this.dOn.fill(0); this.dCnt.fill(0); this.dSide.fill(-1); for (let i = 0; i < this.dT; i++) this.drone.setMatrixAt(i, ZERO);
  }
  reset() { this.selF = 0; this.fr.clear(); this.clearFx(); this.decKey = null; this.sel = -1; this.follow = -1; this.diveT = -1; this.diveK = 0; this.rise = 0; this.rej = null; this.stInit = 1; }
  startIntro() { this.intro = 1; }
  dispose() {
    this._unbind();
    this.scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) { for (const u of Object.values(o.material.uniforms || {})) if (u.value && u.value.isTexture && u.value !== this.nebRT.texture) u.value.dispose(); o.material.dispose(); } });
    for (const m of Object.values(this.mats)) m.dispose();
    this.nebRT.dispose(); this.nebMat.dispose();
  }
  // 진입 불가 영토를 눌렀다: 잠깐 붉게 (0.3초에 걸쳐 올라오고 천천히 가라앉는다)
  reject(s) { this.rej = { s, t: 0 }; }

  // ── 영토 상태 → 셰이더 표 · 장식 ──
  _sync(T, dt) {
    const n = this.nAll, nP = this.nP, init = this.stInit; let key = "";
    if (this.rej && (this.rej.t += dt) > 1.6) this.rej = null;
    const hov = this.drop || null, G = T.ord ? T.ord.goal : -1;
    for (let i = 0; i < nP; i++) {
      const S = T.S[i], kn = !!S.kn; key += kn ? 1 : 0;
      const vt = FW.visible(T, i) ? 1 : kn ? 0.5 : 0; _c.set(OWNC[S.own + 1]);
      const o0 = i * 4, o1 = (n + i) * 4, at = kn && S.own !== 0 ? 0.9 : 0;
      this._lin(o0, _c.r, 1 / 0.6, dt, init); this._lin(o0 + 1, _c.g, 1 / 0.6, dt, init); this._lin(o0 + 2, _c.b, 1 / 0.6, dt, init); this._lin(o0 + 3, at, 1 / 0.6, dt, init);
      this._lin(o1, vt, 1 / 0.6, dt, init);
      const sl = i === this.sel ? 1 : hov && hov[i] ? (i === this.hov ? 0.9 : 0.35) : 0;
      this._lin(o1 + 1, sl, 1 / 0.3, dt, init);
      this._lin(o1 + 3, this.rej && this.rej.s === i ? -0.8 : hov && hov[i] ? 0.5 * (i === this.hov ? 1 : 0.5) : i === G ? 0.4 : 0, 1 / 0.35, dt, init);
    }
    for (let j = nP; j < n; j++) this._lin((n + j) * 4 + 3, this.rej && this.rej.s === j ? -0.9 : 0, 1 / 0.35, dt, init);
    this.stInit = 0; this.stT.needsUpdate = true;
    // 장식: 본 영토만
    if (this.decKey !== key) {
      this.decKey = key; const c = { rock: 0, spire: 0, mine: 0, relay: 0, dock: 0 }, IM = { rock: this.rock, deb: this.rock, spire: this.spire, mine: this.mineM, relay: this.relayM, dock: this.dockM }, CAP = { rock: 900, deb: 900, spire: 400, mine: 200, relay: 200, dock: 4 };
      const rc = new THREE.Color(this.L.haze).multiplyScalar(0.55);
      for (const o of this.dec) {
        if (o.s < nP && !T.S[o.s].kn) continue; const nm = o.kind === "deb" ? "rock" : o.kind; if (c[nm] >= CAP[o.kind]) continue;
        _q.setFromUnitVectors(YAX, o.d); _q.multiply(new THREE.Quaternion().setFromAxisAngle(YAX, o.sd * 6.28));
        let h = 0.3, sc = 1;
        if (o.kind === "rock") { sc = 0.9 + o.sc * 1.5; h = sc * 0.2; _s.set(sc, sc * (1.1 + o.sd), sc); }
        else if (o.kind === "deb") { sc = 0.25 + o.sc * 0.5; h = 1.2 + o.sd * 1.8; _s.setScalar(sc); }
        else if (o.kind === "spire") { h = -0.3; _s.set(0.8 + o.sc, 1.6 + o.sd * 3.2, 0.8 + o.sc); }
        else if (o.kind === "mine") { h = 3 + o.sd * 1.4; _s.setScalar(1.6); }
        else if (o.kind === "relay") { h = 4.5 + o.sd; _s.setScalar(1.7); }
        else { h = 6; _s.setScalar(2.8); }
        _m.compose(_v.copy(o.d).multiplyScalar(R + h), _q, _s); const im = IM[o.kind]; im.setMatrixAt(c[nm], _m);
        if (o.kind === "rock" || o.kind === "deb") im.setColorAt(c[nm], _c.copy(rc).multiplyScalar(0.8 + o.sd * 0.5)); else if (o.kind === "spire") im.setColorAt(c[nm], _c.set(0xbfe8ff));
        c[nm]++;
      }
      for (const [k, im] of [["rock", this.rock], ["spire", this.spire], ["mine", this.mineM], ["relay", this.relayM], ["dock", this.dockM]]) { im.count = c[k]; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; }
    }
  }
  _lin(o, to, rate, dt, init) { const sd = this.stD, d = to - sd[o]; if (init || Math.abs(d) < 1e-4) sd[o] = to; else { const st = rate * dt * (d > 0 || o % 4 !== 3 ? 1 : 0.6); sd[o] += Math.abs(d) < st ? d : Math.sign(d) * st; } }

  // ── 포화 · 폭발 (표면 위 한 점의 국소 축: n 위 · F1 · F2) ──
  _lf(p) { FN.copy(p).normalize(); tang(FN, F1, F2); return FN; }
  _loc(p, lx, ly, lz, out) { this._lf(p); return out.set(p.x + F1.x * lx + FN.x * ly + F2.x * lz, p.y + F1.y * lx + FN.y * ly + F2.y * lz, p.z + F1.z * lx + FN.z * ly + F2.z * lz); }
  _shot(m, a, b, col, T, w, len = 0.3, delay = 0, boom = 0) { const s = this.shots[this.shotI]; this.shotI = (this.shotI + 1) % this.shotN; s.on = true; s.t = -delay; s.T = T; s.m = m; s.a.copy(a); s.b.copy(b); s.col = col; s.w = w * (m === 1 ? this.zs : Math.sqrt(this.zs)); s.len = len; s.boom = boom; s.trail = 0; return s; }
  // 알갱이: kind 0 빛(가산) · 1 연기. 속도 (lx, ly, lz) 는 국소 축(옆 · 위 · 옆). 크기 s0 → s1, 수명 T, 처음엔 서서히 밝아진다(번쩍이지 않는다)
  _spr(kind, p, lx, ly, lz, T, s0, s1, col, a = 1, delay = 0, drag = 1.5) {
    const L = this.parts[kind], max = kind ? this.Q.spr >> 1 : this.Q.spr - NSHIP - 40; if (L.length >= max) return; _c.set(col); const zz = Math.pow(this.zs, 0.75), n = this._lf(p);
    L.push({ x: p.x, y: p.y, z: p.z, vx: F1.x * lx + n.x * ly + F2.x * lz, vy: F1.y * lx + n.y * ly + F2.y * lz, vz: F1.z * lx + n.z * ly + F2.z * lz, t: -delay, T, s0: s0 * zz, s1: s1 * zz, r: _c.r, g: _c.g, b: _c.b, a, drag });
  }
  // 표면에 번지는 고리 (rad: 놓이는 반지름 — 따로 안 주면 점 p 의 높이)
  _ringFx(p, r, col, T, grow = 1, rad = 0) { this.fxRings.push({ n: p.clone().normalize(), rad: rad || p.length() - 0.3, r, col, t: 0, T, grow }); if (this.fxRings.length > 18) this.fxRings.shift(); }
  // 명중 불꽃: 작은 빛 + 튀는 불티
  _hit(p, col, s = 1, sparks = 3) {
    this._spr(0, p, 0, 0, 0, 0.6, 0.25 * s, 1.1 * s, col, 0.85);
    sparks = Math.max(1, Math.round(sparks * this.Q.fxm));
    for (let i = 0; i < sparks; i++) { const a = hsh(i, this.shotI + (p.x * 31 | 0)) * PI * 2, e = hsh(i + 5, this.shotI) * 1.2, v = (1.5 + hsh(i + 9, this.shotI) * 2.5) * s; this._spr(0, p, Math.cos(a) * Math.cos(e) * v, Math.sin(e) * v, Math.sin(a) * Math.cos(e) * v, 0.55 + hsh(i, 3) * 0.3, 0.16 * s, 0.03, 0xffd9a0, 0.8, 0, 2.5); }
  }
  // 폭발(다단): ① 구형 불꽃 세 겹 ② 불티·파편 ③ 연기 ④ 충격파 고리 ⑤ 큰 함선은 곳곳에서 이어 터진다. 모두 국소적이고 천천히 밝아졌다 사그라든다
  _explode(p, big, col = 0xff9a40, mag = 1) {
    const m = this.Q.fxm, s = (big ? 2.4 : 1) * mag, n = Math.round((big ? 18 : 8) * m), seed = (p.x * 13 + p.z * 7) | 0, d = big ? 1.25 : 1, P = p.clone(), q = new V3();
    this._spr(0, P, 0, 0.15, 0, 1.2 * d, 0.4 * s, 2.4 * s, 0xfff0c8, 0.95);
    this._spr(0, P, 0, 0.25, 0, 1.8 * d, 0.6 * s, 3.8 * s, col, 0.85, 0.15);
    if (big || m > 0.6) this._spr(0, P, 0, 0.35, 0, 2.4 * d, 0.9 * s, 5.2 * s, 0xb83c18, 0.6, 0.35);
    for (let i = 0; i < n; i++) { const a = hsh(i, seed) * PI * 2, e = (hsh(i + 20, seed) - 0.3) * 1.4, v = (2 + hsh(i + 40, seed) * 4) * (big ? 1.4 : 1); this._spr(0, P, Math.cos(a) * Math.cos(e) * v, Math.sin(e) * v, Math.sin(a) * Math.cos(e) * v, 0.8 + hsh(i, 61) * 0.8, 0.22 * s ** 0.5, 0.04, i % 3 ? 0xffb060 : 0xfff0c0, 0.8, hsh(i, 5) * 0.2, 1.8); }
    for (let i = 0; i < Math.round((big ? 8 : 4) * m); i++) { const a = hsh(i + 70, seed) * PI * 2, rr = hsh(i + 80, seed) * 0.6 * s; this._loc(P, Math.cos(a) * rr, hsh(i, 9) * 0.3 * s, Math.sin(a) * rr, _v4); this._spr(1, _v4, Math.cos(a) * 0.3, 0.35 + hsh(i, 8) * 0.3, Math.sin(a) * 0.3, 2.4 + hsh(i, 7) * 1.2, 0.7 * s, 2.4 * s, 0x2a2420, 0.45, 0.2 + i * 0.06, 0.6); }
    this._ringFx(P, 2.4 * s, col, 1.0 * d, 1);
    this.later.push({ t: 0.35, f: () => this._ringFx(P, 4.4 * s, 0xffd9a0, 1.6 * d, 1) });
    if (big && this.later.length < 50) for (let i = 0, nn = Math.round(6 * m); i < nn; i++) { this._loc(P, (hsh(i, 3) - 0.5) * 4.6 * mag, (hsh(i, 4) - 0.5) * 0.9, (hsh(i, 5) - 0.5) * 4.6 * mag, q); const Q2 = q.clone(); this.later.push({ t: 0.5 + i * 0.4, f: () => { this._spr(0, Q2, 0, 0.2, 0, 1.0, 0.4, 2.2, i % 2 ? 0xff8a3a : 0xffd9a0, 0.8); this._hit(Q2, 0xffb060, 1.3, 4); this._spr(1, Q2, 0, 0.5, 0, 2.4, 0.6, 2.4, 0x2a2420, 0.4, 0.1, 0.6); if (i % 2) this._ringFx(Q2, 2.2, 0xffb060, 0.9, 1); } }); }
  }
  // 주포 레이저: 포구에 빛이 모여 커지고(약 1초) 굵은 빛줄기가 서서히 밝아졌다 사그라든다. 맞은 곳에 불꽃 · 고리
  _laser(f, a, b, big) {
    const col = f.side ? 0xff4a30 : 0x40c0ff, core = f.side ? 0xffd0a0 : 0xe8fbff, A = a.clone(), B = b.clone();
    this._spr(0, A, 0, 0, 0, 1.0, 0.15 * big, 1.3 * big, col, 0.8);
    this._spr(0, A, 0, 0, 0, 0.9, 0.08 * big, 0.7 * big, core, 0.7, 0.15);
    this._shot(1, A, B, col, 1.6, 0.2 * big).t = -0.9; this._shot(1, A, B, core, 1.4, 0.065 * big).t = -0.95;
    this.later.push({ t: 1.3, f: () => { this._hit(B, col, 1.5 * big, 5); this._ringFx(B, 2.4 * big, col, 1.2, 1); this._spr(1, B, 0, 0.4, 0, 1.8, 0.4, 1.6, 0x2a2420, 0.35, 0.2, 0.6); } });
  }
  // 함대 전이(워프 도착): 둘레의 광점이 한곳으로 모이고(약 1.2초) 고리가 번진 뒤, 함대가 천천히 나타난다
  _warp(f, T) {
    const r = this.fr.get(f.id), n = Math.round(12 * this.Q.fxm), col = SIDE[f.side], RR = 8 + (f.flag ? 3 : 0), TT = 1.3, alt = CLS[f.flag ? "flag" : CLK[f.id % 3]].alt, P = this.sv[f.at].clone().multiplyScalar(R + alt);
    if (r) { r.wp = 1.9; r.k = 0; r.n.copy(this.sv[f.at]); r.v.set(0, 0, 0); r.snap = 1; } else this.wq[f.id] = 1.9;
    for (let i = 0; i < n; i++) { const a = (i / n) * PI * 2 + hsh(i, f.id) * 0.4, e = (hsh(i, 7) - 0.3) * 0.9, dx = Math.cos(a) * Math.cos(e), dy = Math.sin(e), dz = Math.sin(a) * Math.cos(e); this._loc(P, dx * RR, dy * RR, dz * RR, _v4); this._spr(0, _v4, -dx * RR / TT, -dy * RR / TT, -dz * RR / TT, TT, 0.3, 0.1, col, 0.85, i * 0.03, 0); }
    this.later.push({ t: TT, f: () => { this._spr(0, P, 0, 0, 0, 1.2, 0.6, 3.0, col, 0.5); this._ringFx(P, 4.4, col, 1.5, 1); } });
    this._ringFx(P, 2.0, col, 1.0, 0);
  }
  // 교전 중인 영토: 멀리서도 작은 불꽃 · 빛줄기가 이따금 보인다 (영토마다 느린 간격 · 품질이 낮으면 생략)
  _skirmish(dt, T) {
    if (this.Q.fxm < 0.6 && this.d < R * 2.2) return;
    let n = 0; for (const S of T.S) {
      if (!S.eg || !FW.visible(T, S.i) || n >= 5) continue; let k = this.sk.get(S.i); if (k === undefined) k = Math.random() * 1.5; k -= dt; n++;
      if (k <= 0) {
        k = 1.6 + Math.random() * 1.6; const P = _v5.copy(this.sv[S.i]).multiplyScalar(R + 6);
        if (this.fru.intersectsSphere(_sph.set(P, 12)) && P.dot(this.camera.position) > R * R) {
          const a = Math.random() * PI * 2, rr = 5 + Math.random() * 12, B = this._loc(P, Math.cos(a) * rr, Math.random() * 2, Math.sin(a) * rr, new V3()), A = this._loc(P, -Math.cos(a) * rr * 0.6, 0, -Math.sin(a) * rr * 0.6, new V3());
          this._shot(1, A, B, Math.random() < 0.5 ? 0x7fd8ff : 0xff8a60, 0.9, 0.12); this.later.push({ t: 0.6, f: () => { this._hit(B, 0xffb060, 0.9, 3); this._spr(1, B, 0, 0.4, 0, 1.6, 0.3, 1.1, 0x2a2420, 0.3, 0.1, 0.6); } });
        }
      }
      this.sk.set(S.i, k);
    }
  }
  // 굽어 날아가는 미사일 n 발 (연기 꼬리): 두 점 사이를 위로 휘어 나간다
  _missiles(a, b, n, col) {
    for (let i = 0; i < n; i++) {
      const sgn = i % 2 ? 1 : -1, k = 0.9 + ((i >> 1) % 3) * 0.8;
      _v3.subVectors(b, a); const len = _v3.length() || 1; _v2.copy(a).add(b).multiplyScalar(0.5); const up = _v2.clone().normalize(), side = new V3().crossVectors(_v3, up).normalize();
      const s = this._shot(2, a, new V3(b.x + (hsh(i, this.shotI) - 0.5) * 0.9, b.y + (hsh(i + 3, this.shotI) - 0.5) * 0.3, b.z + (hsh(i + 7, this.shotI) - 0.5) * 0.9), col, 0.9 + len * 0.045, 0.09, 0.1, i * 0.09, 0.6);
      s.c.copy(_v2).addScaledVector(side, sgn * k * (1 + len * 0.1)).addScaledVector(up, 1.4 + k * 0.7 + len * 0.05); s.trail = 1;
    }
  }
  // 전역 사건(FW.step 이 쌓아 둔 T.ev)을 화면 효과로 바꾼다
  events(T) {
    if (!this.sv.length) { T.ev.length = 0; return; }
    for (const e of T.ev) {
      if (e.t === "die") {
        if (e.side === 0 || FW.visible(T, e.at)) { const r = this.fr.get(e.f), fl = T.F[e.f], cm = fl ? (fl.flag ? 1.5 : CLK[fl.id % 3] === "car" ? 1.2 : CLK[fl.id % 3] === "des" ? 0.85 : 1) : 1; _v.copy(r ? r.P : this.sv[e.at]).multiplyScalar(r ? 1 : R + 6); this._explode(_v, true, e.side ? 0xff7a3a : 0xff9a40, cm); }
      } else if (e.t === "own") { const P = _v.copy(this.sv[e.s]).multiplyScalar(R + 1.3); this._ringFx(P, 13, OWNC[e.own + 1], 1.6, 1, R + 1.3); this._ringFx(P, 8.5, OWNC[e.own + 1], 1.1, 1, R + 1.3); }
      else if (e.t === "warp") { const f = T.F[e.f]; if (f && (f.side === 0 || FW.visible(T, f.at))) this._warp(f, T); }
      else if (e.t === "tac") {
        const s = e.s >= 0 ? T.S[e.s] : null, col = e.side ? 0xff6a48 : e.k === "repair" ? 0x6fe08a : 0x7fe6ff;
        if (e.k === "strike" && s && (e.side === 0 || FW.visible(T, e.s))) {
          const C = this.sv[e.s], G0 = C.clone().multiplyScalar(R + 2.2);
          for (let i = 0; i < 7; i++) { const a = i * 0.9, rr = i ? 11 : 0; const B = this._loc(G0, Math.cos(a) * rr, 0, Math.sin(a) * rr, new V3()), A = this._loc(B, 4, 46, -11, new V3()); this._shot(1, A, B, e.side ? 0xff6030 : 0xffc860, 0.75, 0.34).t = -i * 0.09; this.later.push({ t: 0.1 + i * 0.09, f: () => { this._spr(0, B, 0, 0.3, 0, 1.0, 0.7, 3.4, e.side ? 0xff7040 : 0xffb050, 0.6); this._hit(B, 0xffd9a0, 1.8, 5); this._spr(1, B, 0, 0.5, 0, 2.2, 0.9, 3.0, 0x2a2420, 0.4, 0.2, 0.6); } }); }
          this._ringFx(G0, 16, e.side ? 0xff7040 : 0xffd070, 1.1, 1, R + 1.3);
        } else if (s && e.side === 0) {
          // 카드 효과가 내려앉는다: 위에서 내려오는 빛줄기 하나 + 한 번 퍼지는 고리 (버프 = 푸른빛 · 디버프 = 보랏빛)
          const Cd = FW.CARDS[e.k], c2 = Cd && Cd.buff ? 0x6fe6c8 : 0xb08cff, G0 = this.sv[e.s].clone().multiplyScalar(R + 1.5), A = this.sv[e.s].clone().multiplyScalar(R + 44);
          this._shot(1, A, G0, c2, 0.7, 0.6); this._ringFx(G0, 17, c2, 1.3, 1, R + 1.3); this._ringFx(G0, 10, c2, 0.9, 1, R + 1.3);
        } else if (s) this._ringFx(_v.copy(this.sv[e.s]).multiplyScalar(R + 1.3), 16, col, 1.3, 1, R + 1.3);
      }
    }
    T.ev.length = 0;
  }
  _seen(T, f) { return FW.visible(T, f.at) || (f.to >= 0 && FW.visible(T, f.to)); }
  // 함대 f 가 같은 영토의 적 함대 하나에 쏜다: 빔 · 예광탄 · 미사일 · 드론 편대 가운데 하나
  _volley(T, f, r) {
    const L = T.F.filter((e) => !e.dead && e.side !== f.side && e.at === f.at && e.to < 0); if (!L.length) return;
    const e = L[(Math.random() * L.length) | 0], er = this.fr.get(e.id); if (!er || er.k < 0.3) return;
    r.tgt = e.id; r.atk = 3.6;
    const cl = f.flag ? "flag" : CLK[f.id % 3], CS = CLS[cl], hs = this.zs, big = f.flag ? 1.6 : 1, len = CS.len * hs, k = Math.random();
    const A = new V3().copy(r.P).addScaledVector(r.h, len * 0.42).addScaledVector(r.n, len * 0.04);
    const B = this._loc(er.P, (Math.random() - 0.5) * 2.4, (Math.random() - 0.5) * 0.8, (Math.random() - 0.5) * 2.4, new V3());
    const W = CS.w; let ch = k < W[0] ? 0 : k < W[0] + W[1] ? 1 : k < W[0] + W[1] + W[2] ? 2 : 3;
    if (ch === 3 && (this.d > this.Q.dr * 2.6 * (R / 100) || f.id >= NSQ)) ch = 1;
    if (ch === 0) this._laser(f, A, B, big * (cl === "des" ? 0.7 : cl === "car" ? 0.8 : 1));
    else if (ch === 1) {
      const n = r.ne > 0 ? (Math.random() * r.ne) | 0 : -1; if (n >= 0 && r.es[n]) A.copy(r.es[n].p);
      for (let i = 0, nn = cl === "des" ? 6 : 4; i < nn; i++) this._shot(0, A, _v3.copy(B).add(_v2.set((Math.random() - 0.5) * 0.7, (Math.random() - 0.5) * 0.7, (Math.random() - 0.5) * 0.7)), f.side ? 0xffa060 : 0x9ff0ff, 0.34, 0.07, 0.35, i * 0.08, i % 3 === 2 ? 0.4 : 0);
      this._spr(0, A, 0, 0, 0, 0.5, 0.3, 0.9, f.side ? 0xffb080 : 0xbff4ff, 0.5);
    } else if (ch === 2) this._missiles(A, B, f.flag ? 7 : cl === "car" ? 3 : cl === "des" ? 5 : 4, f.side ? 0xffa060 : 0xffe9b0);
    else this._wingFire(f, r, B);
  }
  // 드론 편대 사격: 표적 가까이의 드론 몇 기가 예광탄을 쏜다
  _wingFire(f, r, tgt) {
    const N = this.dN, o = f.id * N, col = f.side ? 0xffa070 : 0x9fe8ff; let n = 0;
    if (f.id >= NSQ) return;
    for (let j = 0; j < N && n < 6; j += 1 + ((N / 7) | 0)) { const i = o + ((j + this.shotI) % N); if (!this.dOn[i]) continue; _v3.set(this.dp[i * 3], this.dp[i * 3 + 1], this.dp[i * 3 + 2]); _v4.set(tgt.x + (hsh(i, 1) - 0.5) * 1.2, tgt.y + (hsh(i, 2) - 0.5) * 1.2, tgt.z + (hsh(i, 3) - 0.5) * 1.2); this._shot(0, _v3, _v4, col, 0.22 + n * 0.02, 0.06, 0.45, n * 0.07, n % 2 ? 0 : 0.25); n++; }
  }
  // 드론 떼: 평소엔 주력함 뒤 쐐기 대형으로 따라가고(항모는 비행갑판에서 발진), 교전하면 표적 둘레를 떼 지어 돈다. 함대 전력이 줄면 수가 준다
  _swarm(dt, T) {
    const N = this.dN, P = this.dp, Vv = this.dv, On = this.dOn, DM = this.drone, t = this.t, far = this.d > this.Q.dr * 2.6 * (R / 100); let top = 0, colCh = false;
    const hs = this.zs, up = new V3(), fw = new V3(), rr = new V3();
    for (const u of T.F) {
      const s = u.id; if (s >= NSQ) continue;
      const r = this.fr.get(u.id), o = s * N, show = !!r && r.k > 0.05 && !far && this.fru.intersectsSphere(_sph.set(r.P, 16 * hs)), cnt = !u.dead && show ? Math.max(1, Math.ceil(N * u.str)) : 0, prev = this.dCnt[s]; this.dCnt[s] = cnt;
      if (!show && !prev) continue;
      if (this.dSide[s] !== u.side) { this.dSide[s] = u.side; _c.set(u.side ? 0xff9478 : 0xa8dcff); for (let j = 0; j < N; j++) DM.setColorAt(o + j, _c); colCh = true; }
      const er = r && r.atk > 0 && r.tgt >= 0 ? this.fr.get(r.tgt) : null, e = er ? T.F[r.tgt] : null, atk = !!(er && er.k > 0.3 && e && !e.dead), cl = u.flag ? "flag" : CLK[u.id % 3], sc = (CLS[cl].len / 3.6) * hs * 0.8;
      let ax = 0, ay = 0, az = 0, n = 0;
      if (atk) for (let j = 0; j < cnt; j++) { const i = o + j; if (On[i]) { ax += Vv[i * 3]; ay += Vv[i * 3 + 1]; az += Vv[i * 3 + 2]; n++; } }
      if (n) { ax /= n; ay /= n; az /= n; }
      for (let j = 0; j < N; j++) {
        const i = o + j, i3 = i * 3;
        if (j >= cnt) { if (On[i]) { On[i] = 0; DM.setMatrixAt(i, ZERO); if (show && !u.dead && j % 3 === 0) { _v.set(P[i3], P[i3 + 1], P[i3 + 2]); this._spr(0, _v, 0, 0, 0, 0.45, 0.2, 1.0, u.side ? 0xff9a60 : 0xffc080, 0.7); } } continue; }
        if (!On[i]) { On[i] = 1; const dk = cl === "car" ? 0.04 * CLS.car.len * hs : 0; P[i3] = r.P.x + r.n.x * dk + (hsh(i, 1) - 0.5) * 0.6; P[i3 + 1] = r.P.y + r.n.y * dk + (hsh(i, 2) - 0.5) * 0.6; P[i3 + 2] = r.P.z + r.n.z * dk + (hsh(i, 12) - 0.5) * 0.6; Vv[i3] = Vv[i3 + 1] = Vv[i3 + 2] = 0; }
        let gx, gy, gz, kp, kd, vmax;
        if (atk) {
          // 표적 둘레를 저마다의 반지름·높이로 돈다 (절반은 반대로)
          const dir = j & 1 ? 1 : -1, w = (0.9 + hsh(i, 3) * 0.7) * dir, ph = t * w + hsh(i, 4) * PI * 2, rad = ((e.flag ? 2.6 : 1.3) + hsh(i, 5) * 1.8) * 2 * hs, hh = (0.15 + Math.sin(ph * 1.7 + j) * 0.6 + hsh(i, 6) * 0.5) * 2 * hs;
          gx = er.P.x + er.rt.x * Math.cos(ph) * rad + er.h.x * Math.sin(ph) * rad + er.n.x * hh; gy = er.P.y + er.rt.y * Math.cos(ph) * rad + er.h.y * Math.sin(ph) * rad + er.n.y * hh; gz = er.P.z + er.rt.z * Math.cos(ph) * rad + er.h.z * Math.sin(ph) * rad + er.n.z * hh; kp = 5; kd = 1.6; vmax = 16;
        } else {
          // 쐐기 대형 자리: 주력함 뒤 양옆으로 줄지어
          const row = (j >> 1) % 6, lay = (j / 12) | 0, sd = j & 1 ? 1 : -1, lx = (sd * (0.6 + row * 0.22 + lay * 0.07) + (hsh(i, 7) - 0.5) * 0.1) * sc * 1.3, lz = (0.6 + row * 0.26 + lay * 0.34 + (hsh(i, 8) - 0.5) * 0.12) * sc * 1.3, ly = (0.3 + lay * 0.22 + (hsh(i, 9) - 0.5) * 0.14) * sc * 1.3;
          gx = r.P.x + r.rt.x * lx - r.h.x * lz + r.n.x * ly; gy = r.P.y + r.rt.y * lx - r.h.y * lz + r.n.y * ly; gz = r.P.z + r.rt.z * lx - r.h.z * lz + r.n.z * ly; kp = 9; kd = 5; vmax = 18;
        }
        let fx = (gx - P[i3]) * kp - Vv[i3] * kd, fy = (gy - P[i3 + 1]) * kp - Vv[i3 + 1] * kd, fz = (gz - P[i3 + 2]) * kp - Vv[i3 + 2] * kd;
        if (atk) {
          for (let q = 1; q <= 3; q++) { const m = o + ((j + q * 5) % cnt), m3 = m * 3; if (m === i || !On[m]) continue; const dx = P[i3] - P[m3], dy = P[i3 + 1] - P[m3 + 1], dz = P[i3 + 2] - P[m3 + 2], d2 = dx * dx + dy * dy + dz * dz; if (d2 < 0.8 && d2 > 1e-5) { const f = (0.9 - Math.sqrt(d2)) * 14 / Math.sqrt(d2); fx += dx * f; fy += dy * f; fz += dz * f; } }
          fx += (ax - Vv[i3]) * 0.6; fy += (ay - Vv[i3 + 1]) * 0.6; fz += (az - Vv[i3 + 2]) * 0.6;
          const fl = Math.hypot(fx, fy, fz); if (fl > 32) { fx *= 32 / fl; fy *= 32 / fl; fz *= 32 / fl; }
        }
        Vv[i3] += fx * dt; Vv[i3 + 1] += fy * dt; Vv[i3 + 2] += fz * dt;
        const sp = Math.hypot(Vv[i3], Vv[i3 + 1], Vv[i3 + 2]); if (sp > vmax) { const k = vmax / sp; Vv[i3] *= k; Vv[i3 + 1] *= k; Vv[i3 + 2] *= k; }
        P[i3] += Vv[i3] * dt; P[i3 + 1] += Vv[i3 + 1] * dt; P[i3 + 2] += Vv[i3 + 2] * dt;
        // 표면 아래로는 내려가지 않는다
        const rad = Math.hypot(P[i3], P[i3 + 1], P[i3 + 2]); up.set(P[i3] / rad, P[i3 + 1] / rad, P[i3 + 2] / rad);
        if (rad < R + 1.6) { P[i3] = up.x * (R + 1.6); P[i3 + 1] = up.y * (R + 1.6); P[i3 + 2] = up.z * (R + 1.6); const vr = Vv[i3] * up.x + Vv[i3 + 1] * up.y + Vv[i3 + 2] * up.z; if (vr < 0) { Vv[i3] -= vr * up.x; Vv[i3 + 1] -= vr * up.y; Vv[i3 + 2] -= vr * up.z; } }
        // 기수: 빠르면 가는 쪽, 느리면 주력함과 같은 쪽
        if (sp > 1.2) fw.set(Vv[i3], Vv[i3 + 1], Vv[i3 + 2]); else fw.copy(r.h);
        fw.addScaledVector(up, -fw.dot(up)); if (fw.lengthSq() < 1e-6) fw.copy(r.h); fw.normalize(); rr.crossVectors(up, fw);
        _m.makeBasis(rr, up, fw); _q.setFromRotationMatrix(_m);
        _m.compose(_v.set(P[i3], P[i3 + 1], P[i3 + 2]), _q, _s.setScalar(r.k * 1.9 * hs)); DM.setMatrixAt(i, _m);
      }
      top = Math.max(top, o + N);
    }
    DM.count = this.droneG.count = top; DM.instanceMatrix.needsUpdate = true; if (colCh && DM.instanceColor) DM.instanceColor.needsUpdate = true;
  }

  // ── 시점 ──
  _fit() { const c = this.camera, t = Math.tan((c.fov * PI) / 360), r = this.rect, x = Math.min((t * r.h) / this.H, (t * c.aspect * r.w) / this.W) * 0.9; return (R * Math.sqrt(1 + x * x)) / x; }
  _dmax() { return Math.max(this._fit() * 1.25, R * 4.4); }
  _rpp() { return (2 * Math.max(20, this.d - R) * Math.tan((this.camera.fov * PI) / 360)) / (this.H * R); }   // 한 픽셀 = 몇 라디안(표면이 손가락을 따라오도록)
  _free() { this.auto = 0; this.follow = -1; }
  // 끌면 표면이 손가락을 따라 돈다. 놓으면(release) 관성으로 부드럽게 멈춘다
  drag(dx, dy) {
    if (this.diveT >= 0) return; this._free(); const k = this._rpp(), now = performance.now(), dtm = Math.max(0.008, Math.min(0.1, (now - this._ls) / 1000 || 0.016));
    this.yaw -= dx * k; this.pitch = clamp(this.pitch + dy * k, -1.45, 1.45); this.g.yaw = this.yaw; this.g.pitch = this.pitch;
    this.vy = this.vy * 0.45 + ((-dx * k) / dtm) * 0.55; this.vp = this.vp * 0.45 + ((dy * k) / dtm) * 0.55; this._ls = now; this.dragging = true;
  }
  pan(dx, dy) { this.drag(dx, dy); }
  release() { const now = performance.now(); this.dragging = false; if (now - this._ls > 140) this.vy = this.vp = 0; const m = Math.hypot(this.vy, this.vp); if (m > 3.2) { this.vy *= 3.2 / m; this.vp *= 3.2 / m; } }
  // 방위 · 기울기를 직접 (라디안)
  rotate(da, de) { if (this.diveT >= 0) return; this._free(); this.yaw += da; this.pitch = clamp(this.pitch + de, -1.45, 1.45); this.g.yaw = this.yaw; this.g.pitch = this.pitch; }
  // 키보드: dx 오른쪽 · dz 위로 (라디안)
  move(dx, dz) { if (this.diveT >= 0) return; this._free(); this.yaw += dx; this.pitch = clamp(this.pitch + dz, -1.45, 1.45); this.g.yaw = this.yaw; this.g.pitch = this.pitch; }
  zoomBy(k) { if (this.diveT >= 0) return; this.g.d = clamp(this.g.d * k, R * 1.18, this._dmax()); }
  _aim(v) { this.g.pitch = clamp(Math.asin(clamp(v.y, -1, 1)), -1.45, 1.45); this.g.yaw = this.yaw + wrapPI(Math.atan2(v.x, v.z) - this.yaw); }
  // 영토 s 가 화면 가운데 오도록
  focusSector(s, snap, d) {
    const v = this.sv[s]; if (!v) return; this.follow = -1; this._aim(v); this.g.d = clamp(d || Math.min(this.g.d, R * 2.2), R * 1.18, this._dmax());
    if (snap) { this.yaw = this.g.yaw; this.pitch = this.g.pitch; this.d = this.g.d; this.auto = 0; this.vy = this.vp = 0; } else this.auto = 1;
  }
  // 시점 프리셋: top 행성 전체 · obl 아군 영토 중심 · low 가까이 · chase 내 함대 추적
  preset(k) {
    const T = this.T; if (this.diveT >= 0 || !this.planetG) return;
    this.follow = -1; this.slowT = 0.9; this.auto = 1; this.vy = this.vp = 0;
    if (k === "top") { this.g.d = this._fit() * 0.97; }
    else if (k === "obl") { this._aim(this._home()); this.g.d = R * 2.3; }
    else if (k === "low") { this.g.yaw = this.yaw; this.g.pitch = this.pitch; this.g.d = R * 1.4; }
    else if (k === "chase" && T) { const L = T.F.filter((f) => f.side === 0 && !f.dead).sort((a, b) => (b.at === this.sel) - (a.at === this.sel) || (b.eng > 0) - (a.eng > 0) || b.flag - a.flag || b.str - a.str); if (L.length) { this.follow = L[0].id; this.g.d = R * 1.5; } }
  }
  _home() { const T = this.T, o = new V3(); if (T) for (const S of T.S) if (S.own === 1) o.add(this.sv[S.i]); if (o.lengthSq() < 1e-6) o.set(0, 0.2, 1); return o.normalize(); }
  // 시점을 처음 모습으로 (아군 영토 쪽 · 알맞은 거리)
  resetView(snap) {
    this.follow = -1; this._aim(this._home()); this.g.d = this._fit() * 0.92; this.vy = this.vp = 0;
    if (snap) { this.yaw = this.g.yaw; this.pitch = this.g.pitch; this.d = this.g.d; this.auto = 0; } else { this.auto = 1; this.slowT = 0.8; }
  }
  // 출격: 영토 s 로 파고든다 (T 초). diveK 0 → 1
  //   대기권으로 내려앉는 느낌: 표면 바로 위까지 서서히 다가간다 (취소하면 cancelDive 로 처음 시점으로 되돌아간다)
  dive(s, T = 2.6) { this._pre = { yaw: this.yaw, pitch: this.pitch, d: this.d }; this.follow = -1; this._aim(this.sv[s]); this.g.d = R * 1.06; this.auto = 1; this.diveT = 0; this.diveDur = T; this.diveK = 0; this.vy = this.vp = 0; this.rise = 0; }
  // 진입 취소: 파고들던 시점이 처음 자리로 부드럽게 물러난다
  cancelDive() { if (this.diveT < 0) return; const p = this._pre; this.diveT = -1; this.diveK = 0; if (p) { this.g.yaw = p.yaw; this.g.pitch = p.pitch; this.g.d = p.d; } this.auto = 1; this.slowT = 1.4; this.rise = 1; this.vy = this.vp = 0; }
  skipDive() { if (this.diveT >= 0) this.diveT = this.diveDur; }
  // 복귀: 영토 s 가까이에서 물러나며 넓어진다
  riseFrom(s) { this.diveT = -1; this.diveK = 0; this.follow = -1; const v = this.sv[s]; if (!v) return; this._aim(v); this.yaw = this.g.yaw; this.pitch = this.g.pitch; this.d = R * 1.06; this.g.d = this._fit() * 0.92; this.auto = 1; this.slowT = 2.4; this.rise = 1; this.vy = this.vp = 0; }
  _cam(dt) {
    const r = this.rect, c = this.camera, g = this.g;
    if (this.slowT > 0) { this.slowT -= dt; if (this.slowT <= 0) this.rise = 0; }
    if (this.diveT >= 0) { this.diveT = Math.min(this.diveDur, this.diveT + dt); this.diveK = this.diveT / this.diveDur; }
    c.aspect = this.W / this.H;
    if (this.follow >= 0) { const rc = this.fr.get(this.follow), f = this.T && this.T.F[this.follow]; if (!f || f.dead || !rc) this.follow = -1; else { this._aim(rc.n); this.auto = 1; } }
    if (this.dragging && performance.now() - this._ls > 120) this.vy = this.vp = 0;
    if (this.auto > 0) {
      const rate = this.diveT >= 0 ? (2.6 / this.diveDur) * 1.5 : this.slowT > 0 ? (this.rise ? 1.4 : 2.2) : 3.4, k = 1 - Math.exp(-dt * rate);
      this.yaw += wrapPI(g.yaw - this.yaw) * k; this.pitch += (g.pitch - this.pitch) * k; this.d += (g.d - this.d) * k;
      if (this.follow < 0 && this.diveT < 0 && Math.abs(wrapPI(g.yaw - this.yaw)) + Math.abs(g.pitch - this.pitch) + Math.abs(g.d - this.d) / R < 0.004) this.auto = 0;
    } else {
      if (!this.dragging && (this.vy || this.vp)) { this.yaw += this.vy * dt; this.pitch = clamp(this.pitch + this.vp * dt, -1.45, 1.45); const f = Math.exp(-dt / 0.45); this.vy *= f; this.vp *= f; if (Math.abs(this.vy) + Math.abs(this.vp) < 0.004) this.vy = this.vp = 0; g.yaw = this.yaw; g.pitch = this.pitch; }
      this.d += (g.d - this.d) * (1 - Math.exp(-dt * 9));
    }
    this.d = clamp(this.d, this.diveT >= 0 || this.rise ? R * 1.03 : R * 1.12, this._dmax() * 1.05);
    const i = ease(this.intro), d = this.d * (1 + i * 0.9), pit = this.pitch, yaw = this.yaw + i * 0.6, cp = Math.cos(pit);
    c.position.set(Math.sin(yaw) * cp * d, Math.sin(pit) * d, Math.cos(yaw) * cp * d); c.lookAt(0, 0, 0);
    c.setViewOffset(this.W, this.H, this.W / 2 - (r.x + r.w / 2), this.H / 2 - (r.y + r.h / 2), this.W, this.H);
    c.updateMatrixWorld(); c.updateProjectionMatrix(); this.fru.setFromProjectionMatrix(_m.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse));
    this.sky.position.copy(c.position); this.stars.position.copy(c.position);
    // 해는 카메라 쪽에서 비스듬히 (보는 면이 늘 밝다 · 천천히 따라온다)
    const E = c.matrixWorld.elements; _v.set(E[0], E[1], E[2]).multiplyScalar(0.62).addScaledVector(_v2.set(E[4], E[5], E[6]), 0.3).addScaledVector(_v3.set(E[8], E[9], E[10]), 0.75).normalize();
    if (!this._sunInit) { this.sunLive.copy(_v); this._sunInit = 1; } else this.sunLive.lerp(_v, 1 - Math.exp(-dt * 0.9)).normalize();
    this.sun.position.copy(this.sunLive).multiplyScalar(300); this.sun.target.position.set(0, 0, 0);
  }
  // 월드 점 → 화면 { x, y, z } (행성 뒤쪽이면 hide, z = 2)
  toScreen(p, out = {}) { _v.copy(p).project(this.camera); out.x = (_v.x * 0.5 + 0.5) * this.W; out.y = (-_v.y * 0.5 + 0.5) * this.H; out.z = _v.z; out.hide = false; return out; }
  _front(p, m = 1.02) { return p.dot(this.camera.position) > R * R * m; }
  // 영토 s (진입 불가 포함)의 표지 자리(화면). 행성 뒤쪽이면 hide = true
  secScreen(s, out = {}) { const v = this.sv[s]; if (!v) { out.hide = true; out.z = 2; out.x = out.y = 0; return out; } _v4.copy(v).multiplyScalar(R + 3); this.toScreen(_v4, out); if (!this._front(_v4.copy(v).multiplyScalar(R), 1.03)) { out.hide = true; out.z = 2; } return out; }
  // 내 함대(기함)의 화면 자리 · 안 보이면 null
  fleetScreen(out = {}, id = 0) { const r = this.fr.get(id), f = this.T && this.T.F[id]; if (!r || !f || f.dead || r.k < 0.3 || !this._front(r.P, 1.0)) return null; _v4.copy(r.P).addScaledVector(r.n, (f.flag ? 5 : 3.4) * this.zs); return this.toScreen(_v4, out); }
  // 화면 좌표 → 함대 번호 (side 쪽 함대 가운데 가까운 것 · 없으면 -1)
  pickFleet(sx, sy, side = 0) {
    const T = this.T; if (!T) return -1; let best = -1, bd = 44; const o = {};
    for (const f of T.F) { if (f.dead || f.side !== side) continue; const r = this.fr.get(f.id); if (!r || r.k < 0.4 || !this._front(r.P, 1.0)) continue; this.toScreen(r.P, o); const d = Math.hypot(o.x - sx, o.y - sy) - (f.flag ? 8 : 0); if (d < bd) { bd = d; best = f.id; } }
    return best;
  }
  // 화면 좌표 → 영토 번호 (없으면 -1). 진입 불가 영토는 T.S.length 이상의 번호
  pickSector(sx, sy) {
    const T = this.T; if (!T || !this.planetG) return -1; const c = this.camera, o = c.position;
    _v.set((sx / this.W) * 2 - 1, -(sy / this.H) * 2 + 1, 0.5).unproject(c).sub(o).normalize();
    const b = o.dot(_v), cc = o.lengthSq() - R * R, disc = b * b - cc;
    if (disc > 0) { const t = -b - Math.sqrt(disc); if (t > 0) { _v2.copy(o).addScaledVector(_v, t).normalize(); const out = { id: 0, d1: 0, d2: 0 }; FW.cellAt(this.D, _v2.x, _v2.y, _v2.z, out); return out.id; } }
    let best = -1, bd = 36; const q = {};
    for (const s of T.S) { this.secScreen(s.i, q); if (q.hide) continue; const d = Math.hypot(q.x - sx, q.y - sy); if (d < bd) { bd = d; best = s.i; } }
    return best;
  }

  _mkRec(f) {
    const cl = f.flag ? "flag" : CLK[f.id % 3], n = this.sv[f.at].clone(), h = new V3(), e2 = new V3(), a = hsh(f.id, 21) * PI * 2;
    tang(n, h, e2); h.multiplyScalar(Math.cos(a)).addScaledVector(e2, Math.sin(a));
    return { n, v: new V3(), h, rt: new V3(), P: new V3(), k: 0, alt: CLS[cl].alt, off: 1, sp: 0, bank: 0, dar: 0, fire: Math.random() * 1.5, tgt: -1, atk: 0, ne: -1, wp: 0, snap: 1,
      es: Array.from({ length: NESC }, () => ({ p: new V3(), v: new V3(), on: 0 })), fw: [1, 0, 0], tr: [], trT: 0 };
  }
  // 한 프레임. T = 전역(FW.step 이 굴린다)
  frame(dt, rect, W, H, T) {
    this.rect = rect; this.W = W; this.H = H; this.t += dt; this.T = T;
    if (T && T.sid !== this.sid) this._bind(T);
    if (!this.planetG) return;
    if (this.intro > 0) this.intro = Math.max(0, this.intro - dt / 1.6);
    this._cam(dt);
    this.stars.material.uniforms.uPx.value = Math.max(1, this.r.getPixelRatio()) * (H / 520 + 0.45);
    if (this.cloud) { const u = this.cloud.material.uniforms; u.uT.value = this.t * 0.006; u.uP.value.w = this.L.cl.a * (0.3 + 0.7 * ease((this.d - R * 1.3) / (R * 1.1))); }
    this._sync(T, dt);
    for (let i = this.later.length - 1; i >= 0; i--) if ((this.later[i].t -= dt) <= 0) { const f = this.later[i].f; this.later.splice(i, 1); f(); }
    const HL = this.hull, escOn = this.d < this.Q.dr * 2.4 * (R / 100), hs = (this.zs = clamp(this.d / (R * 1.9), 1, 2.2)), rs = clamp(this.d / (R * 2.2), 1, 1.9), cam = this.camera.position; let nr = 0, nl = 0, nsd = 0, nh = 0;
    for (const h of HL) h.flag.n = h.cap.n = h.car.n = h.des.n = h.esc.n = 0;
    const RG = this.ring, ring = (n, rad, r, col) => { if (nr >= this.ringN) return; _q.setFromUnitVectors(YAX, n); _m.compose(_v.copy(n).multiplyScalar(rad), _q, _s.setScalar(r)); RG.setMatrixAt(nr, _m); RG.setColorAt(nr++, col); };
    const lp = this.line.geometry.attributes.position, lc = this.line.geometry.attributes.color, seg = (a, b, r, g, bl) => { if (nl >= this.lineN) return; lp.setXYZ(nl * 2, a.x, a.y, a.z); lp.setXYZ(nl * 2 + 1, b.x, b.y, b.z); lc.setXYZ(nl * 2, r, g, bl); lc.setXYZ(nl * 2 + 1, r, g, bl); nl++; };
    const A = this.sprA.userData; let na = 0;
    const glow = (p, s, col, a) => { if (na >= A.n) return; _c.set(col); A.P.setXYZ(na, p.x, p.y, p.z); A.S.setX(na, s); A.C.setXYZW(na, _c.r, _c.g, _c.b, a); na++; };
    const SA = new V3(), SB = new V3(), E = new V3(), U = new V3(), Sd = new V3(), TG = new V3(), E1 = new V3(), E2 = new V3();
    // 대권 점선 (단위벡터 a → b, 끝 여백 m0 · m1 라디안)
    const dots = (a, b, h, c, m0, m1, dash = 3.2, gap = 3.2) => { const ang = a.angleTo(b), L = ang * R; if (ang < 1e-3) return; for (let s = m0 * R; s < L - m1 * R - 0.4; s += dash + gap) { slerpV(a, b, s / L, SA).multiplyScalar(R + h); slerpV(a, b, Math.min((s + dash) / L, 1 - (m1 * R) / L), SB).multiplyScalar(R + h); seg(SA, SB, c[0], c[1], c[2]); } };
    const arrow = (a, b, h, c, m1, sz) => { const ang = a.angleTo(b); if (ang < 1e-3) return; slerpV(a, b, Math.max(0, 1 - m1 / ang), E); U.copy(b).addScaledVector(E, -b.dot(E)); if (U.lengthSq() < 1e-8) return; U.normalize(); Sd.crossVectors(E, U); SA.copy(E).multiplyScalar(R + h);
      for (const sg of [-1, 1]) { SB.copy(SA).addScaledVector(U, -2.8 * sz).addScaledVector(Sd, sg * 1.7 * sz); seg(SA, SB, c[0], c[1], c[2]); } };
    // 항로 · 영토 표지
    const LN = this.lanes || [];
    for (let i = 0; i < LN.length; i += 8) { if (!T.S[LN[i]].kn || !T.S[LN[i + 1]].kn) continue; const oa = T.S[LN[i]].own, ob = T.S[LN[i + 1]].own, c = oa === 1 && ob === 1 ? [0.1, 0.34, 0.46] : oa === -1 && ob === -1 ? [0.44, 0.14, 0.09] : [0.32, 0.28, 0.17]; SA.set(LN[i + 2], LN[i + 3], LN[i + 4]); SB.set(LN[i + 5], LN[i + 6], LN[i + 7]); seg(SA, SB, c[0], c[1], c[2]); }
    for (const s of T.S) {
      if (!s.kn) continue;   // 아직 못 본 영토는 표지가 없다
      const n = this.sv[s.i], rad = R + 1.4, on = s.i === this.sel; if (!this._front(_v5.copy(n).multiplyScalar(R), 0.9)) continue;
      ring(n, rad, 11 * rs, _c.set(OWNC[s.own + 1]).multiplyScalar(on ? 0.9 : 0.42));
      ring(n, rad, 11 * rs * Math.max(0.12, Math.abs(s.c) / 100) * 0.86, _c.set(s.c >= 0 ? OWNC[2] : OWNC[0]).multiplyScalar(0.3));   // 안쪽 고리: 우세도
      if (on) ring(n, rad + 0.04, 12.4 * rs, _c.set(0xe8f6ff).multiplyScalar(0.8));
      if (s.hq) ring(n, rad + 0.08, 13.6 * rs, _c.set(OWNC[s.own + 1]).multiplyScalar(0.3));
      { let nb = 0, nd = 0; for (const k in s.fx) if (s.fx[k] > T.t && FW.CARDS[k]) { if (FW.CARDS[k].buff) nb++; else nd++; }   // 걸린 효과: 버프 고리(푸른빛) · 디버프 고리(보랏빛)
        if (nb) ring(n, rad + 0.12, 9.2 * rs, _c.set(0x6fe6c8).multiplyScalar(0.3 + 0.12 * Math.min(nb, 3)));
        if (nd) ring(n, rad + 0.12, 8.2 * rs, _c.set(0xb08cff).multiplyScalar(0.3 + 0.12 * Math.min(nd, 3))); }
      if (this.drop && this.drop[s.i]) ring(n, rad + 0.16, 13 * rs, _c.set(0xffe9a8).multiplyScalar(s.i === this.hov ? 1 : 0.4));   // 카드를 끄는 동안: 놓을 수 있는 영토 (가리킨 곳은 밝게)
    }
    // 마지막으로 본 적 함대의 행선지(보이지 않는 영토): 흐린 점선 고리 · 정찰하면 사라진다
    if (T.br) for (const gh of T.br.ghost) { const k = 1 - (T.t - gh.t) / 28; if (k > 0 && !FW.visible(T, gh.s)) { const C = this.sv[gh.s]; if (!this._front(_v5.copy(C).multiplyScalar(R), 0.9)) continue; tang(C, E1, E2); for (let q = 0; q < 12; q++) { const a0 = (q * PI) / 6, a1 = a0 + PI / 12, rr = 8.4 * rs; SA.copy(C).multiplyScalar(R + 1.5).addScaledVector(E1, Math.cos(a0) * rr).addScaledVector(E2, Math.sin(a0) * rr); SB.copy(C).multiplyScalar(R + 1.5).addScaledVector(E1, Math.cos(a1) * rr).addScaledVector(E2, Math.sin(a1) * rr); seg(SA, SB, 0.55 * k, 0.16 * k, 0.1 * k); } } }
    // 함대
    for (const f of T.F) {
      const cl = f.flag ? "flag" : CLK[f.id % 3], CS = CLS[cl]; let r = this.fr.get(f.id);
      if (!r) { if (f.dead) continue; r = this._mkRec(f); this.fr.set(f.id, r); if (this.wq[f.id]) { r.wp = this.wq[f.id]; r.k = 0; delete this.wq[f.id]; } }
      const show = !f.dead && (f.side === 0 || this._seen(T, f));
      if (r.wp > 0) r.wp -= dt;   // 함대 전이로 들어온 함대는 광점이 모인 뒤 천천히 나타난다
      r.k += ((show ? 1 : 0) - r.k) * Math.min(1, dt * (r.wp > 0 ? (r.wp > 1.1 ? 0.05 : 1.6) : 4));
      // 가려는 자리: 영토 사이는 대권 곡선(부드러운 가감속) · 머무를 때는 자기 자리로 살짝 벌어진다
      const B0 = this.sv[f.at]; if (f.to >= 0) slerpV(B0, this.sv[f.to], ease(f.pg), TG); else TG.copy(B0);
      r.off += ((f.to < 0 ? 1 : 0) - r.off) * Math.min(1, dt * 2);
      if (r.off > 0.001) { tang(TG, E1, E2); const a = (f.side ? 0 : PI) + (hsh(f.id, 7) - 0.5) * 1.4, rd = ((f.flag ? 0.05 : 0.075) + 0.04 * hsh(f.id, 8)) * r.off; TG.addScaledVector(E1, Math.cos(a) * rd).addScaledVector(E2, Math.sin(a) * rd).normalize(); }
      // 스프링으로 따라간다 (너무 멀면 한 번에 옮기고 서서히 나타난다)
      if (r.snap || r.k < 0.02 || r.n.angleTo(TG) > 0.7) { r.n.copy(TG); r.v.set(0, 0, 0); r.snap = 0; }
      else { _v.copy(TG).addScaledVector(r.n, -TG.dot(r.n)); r.v.addScaledVector(_v, 7 * dt).multiplyScalar(Math.max(0, 1 - 5.3 * dt)); const s0 = r.v.length(); if (s0 > 0.9) r.v.multiplyScalar(0.9 / s0); r.n.addScaledVector(r.v, dt).normalize(); r.v.addScaledVector(r.n, -r.v.dot(r.n)); }
      r.sp += (Math.min(1, r.v.length() / 0.07) - r.sp) * Math.min(1, dt * 3);
      if (r.atk > 0) r.atk -= dt;
      // 기수: 가는 쪽, 싸우는 중이면 겨눈 쪽 (회전 속도에 한계가 있다) · 선회하면 기울어진다
      r.h.addScaledVector(r.n, -r.h.dot(r.n)); if (r.h.lengthSq() < 1e-8) tang(r.n, r.h, _v); r.h.normalize();
      const er = f.to < 0 && r.atk > 0 && r.tgt >= 0 ? this.fr.get(r.tgt) : null; let des = null;
      if (f.to >= 0) des = _v.copy(this.sv[f.to]); else if (er) des = _v.copy(er.n);
      if (des) { des.addScaledVector(r.n, -des.dot(r.n)); if (des.lengthSq() > 1e-8) { des.normalize(); const ang = Math.atan2(_v2.crossVectors(r.h, des).dot(r.n), r.h.dot(des)), st = clamp(ang, -CS.turn * dt, CS.turn * dt); _v3.crossVectors(r.n, r.h); r.h.multiplyScalar(Math.cos(st)).addScaledVector(_v3, Math.sin(st)); r.dar += (st / dt - r.dar) * Math.min(1, dt * 4); } } else r.dar += (0 - r.dar) * Math.min(1, dt * 4);
      r.bank += (clamp(-r.dar * CS.bank * 0.7, -0.5, 0.5) - r.bank) * Math.min(1, dt * 3.5);
      r.alt += (CS.alt + 1.8 * r.sp + Math.sin(this.t * 0.5 + f.id * 1.7) * 0.25 - r.alt) * Math.min(1, dt * 2.5);
      r.P.copy(r.n).multiplyScalar(R + r.alt); r.rt.crossVectors(r.h, r.n);
      const NE = f.flag ? 4 : 3, ne = f.dead ? 0 : Math.max(0, Math.min(NE, Math.ceil((NE * (f.str - 0.1)) / 0.9)));
      if (r.k < 0.02) { r.ne = ne; continue; }
      if (r.ne > ne && r.ne >= 0 && show && r.es[ne].on) this._explode(r.es[ne].p, false, f.side ? 0xff7a3a : 0xff9a40);
      r.ne = ne;
      if (!this.fru.intersectsSphere(_sph.set(r.P, 16 * hs)) || r.P.dot(cam) < R * R * 0.9) { for (const e of r.es) e.on = 0; continue; }   // 화면 밖 · 행성 뒤의 함대는 그리지 않는다 (컬링)
      const Bc = HL[f.side][cl], len = CS.len * hs;
      if (Bc.n < (f.flag ? 1 : MAXF)) { _v.copy(r.rt).negate(); _m.makeBasis(_v, r.n, r.h); _q.setFromRotationMatrix(_m); _q.multiply(_q2.setFromAxisAngle(ZAX, r.bank)); _m.compose(r.P, _q, _s.setScalar(r.k * len)); for (const im of Bc.list) im.setMatrixAt(Bc.n, _m); Bc.n++; }
      glow(_v4.copy(r.P).addScaledVector(r.h, -len * 0.5), (f.flag ? 4.2 : 2.2) * hs * (0.75 + 0.35 * r.sp) * r.k, THR[f.side], 0.55);
      // 호위정: 대형(정지 · 이동 · 교전)이 서서히 바뀌고 스프링으로 자리를 따라간다. 전력이 줄면 하나씩 터져 사라진다
      const stt = r.atk > 0 ? 2 : f.to >= 0 ? 1 : 0, ew = r.fw; for (let i = 0; i < 3; i++) ew[i] += ((i === stt ? 1 : 0) - ew[i]) * Math.min(1, dt * 0.9);
      const Eb = HL[f.side].esc, es = (0.45 + CS.len * 0.035) * hs;
      for (let e = 0; e < NESC; e++) {
        const S = r.es[e]; if (e >= ne || !escOn) { S.on = 0; continue; }
        const lx = (FORM[0][e][0] * ew[0] + FORM[1][e][0] * ew[1] + FORM[2][e][0] * ew[2]) * es, ly = (FORM[0][e][1] * ew[0] + FORM[1][e][1] * ew[1] + FORM[2][e][1] * ew[2]) * es + Math.sin(this.t * 0.5 + f.id + e * 2) * 0.2, lz = (FORM[0][e][2] * ew[0] + FORM[1][e][2] * ew[1] + FORM[2][e][2] * ew[2]) * es;
        _v.copy(r.P).addScaledVector(r.rt, lx).addScaledVector(r.n, ly).addScaledVector(r.h, lz);
        if (!S.on) { S.p.copy(_v); S.v.set(0, 0, 0); S.on = 1; } else { _v2.subVectors(_v, S.p).multiplyScalar(10 * dt); S.v.add(_v2).multiplyScalar(Math.max(0, 1 - 6.3 * dt)); S.p.addScaledVector(S.v, dt); }
        if (Eb.n < MAXF * NESC) { _v3.copy(S.p).normalize(); _v2.copy(r.h).addScaledVector(_v3, -r.h.dot(_v3)).normalize(); _v4.crossVectors(_v3, _v2); _m.makeBasis(_v4, _v3, _v2); _q.setFromRotationMatrix(_m); _q.multiply(_q2.setFromAxisAngle(ZAX, r.bank)); _m.compose(S.p, _q, _s.setScalar(r.k * ESCL * hs)); for (const im of Eb.list) im.setMatrixAt(Eb.n, _m); Eb.n++; glow(_v4.copy(S.p).addScaledVector(_v2, -ESCL * hs * 0.5), 1.3 * hs * (0.75 + 0.35 * r.sp) * r.k, THR[f.side], 0.5); }
      }
      // 표면의 그림자 점 · 발밑 고리 · 표면까지 내린 줄(고도) · 궤적
      const sc = _c.set(SIDE[f.side]), gp = _v4.copy(r.n).multiplyScalar(R + 0.5);
      if (nsd < MAXF * 2) { _q.setFromUnitVectors(YAX, r.n); _m.compose(gp, _q, _s.set(CS.len * 0.5 * hs * r.k * (1 + r.alt * 0.02), 1, CS.len * 0.5 * hs * r.k * (1 + r.alt * 0.02))); this.shadow.setMatrixAt(nsd++, _m); }
      ring(r.n, R + 0.7, (f.flag ? 6 : 4.2) * hs * r.k, sc.multiplyScalar(0.34));
      seg(_v5.copy(r.P).addScaledVector(r.n, -1.2), gp, sc.r * 1.6, sc.g * 1.6, sc.b * 1.6);
      r.trT -= dt; if (r.trT <= 0) { r.trT = 0.14; if (r.sp > 0.25) { r.tr.unshift(r.P.clone()); if (r.tr.length > 12) r.tr.pop(); } else if (r.tr.length) r.tr.pop(); }
      { _c.set(SIDE[f.side]); let pv = r.P; for (let q = 0; q < r.tr.length; q++) { const fd = (1 - q / 12) * 0.5 * r.k; seg(pv, r.tr[q], _c.r * fd, _c.g * fd, _c.b * fd); pv = r.tr[q]; } }
      // 이동 표시: 가는 영토까지 점선 + 화살촉 (아군은 늘 · 적은 행선지를 정찰한 경우만 — 아니면 위치와 규모만). 내 함대는 아래의 금빛 경로
      if (f.to >= 0 && f.id !== 0 && show && (f.side === 0 || FW.scanned(T, f))) { const cr = f.side ? [0.7, 0.2, 0.12] : [0.15, 0.55, 0.7]; dots(r.n, this.sv[f.to], 2.0, cr, 0.03, 0.13); arrow(r.n, this.sv[f.to], 2.0, cr, 0.13, rs); }
      if (show && nh < MAXF * 2) { this.hpP.setXYZ(nh, r.P.x + r.n.x * (CS.len * 0.4 * hs + 2.5), r.P.y + r.n.y * (CS.len * 0.4 * hs + 2.5), r.P.z + r.n.z * (CS.len * 0.4 * hs + 2.5)); this.hpV.setXYZW(nh, Math.max(0, f.str), f.side, f.flag ? 0.06 : 0.04, r.k); nh++; }
      // 포화
      if (f.eng > 0 && show && f.to < 0 && (r.fire -= dt) <= 0) { r.fire = this.Q.fire * (0.5 + Math.random()) * (f.flag ? 0.7 : 1); this._volley(T, f, r); }
    }
    // 내 함대: 고르면 발밑에 흰 고리 · 정한 임무의 경로(금빛 점선 + 화살촉)와 목표 영토 고리
    { const r0 = this.fr.get(0), f0 = T.F[0];
      if (r0 && f0 && !f0.dead && r0.k > 0.05) {
        if (this.selF) { ring(r0.n, R + 0.9, 8.4 * hs * r0.k, _c.set(0xe8f6ff).multiplyScalar(0.85)); ring(r0.n, R + 0.92, 10 * hs * r0.k, _c.set(0xffe9a8).multiplyScalar(0.6)); }
        if (T.ord) {
          const path = FW.ordPath(T), gold = [1, 0.82, 0.3]; let pv = r0.n;
          for (let q = 0; q < path.length; q++) { const D = this.sv[path[q]]; dots(pv, D, 2.4, gold, q ? 0.11 : 0.03, 0.13, 3.6, 3.2); if (q === path.length - 1) arrow(pv, D, 2.4, gold, 0.13, 1.25 * rs); pv = D; }
          const G = this.sv[T.ord.goal]; if (this._front(_v5.copy(G).multiplyScalar(R), 0.9)) { ring(G, R + 1.6, 15 * rs, _c.set(0xffd25a).multiplyScalar(0.9)); ring(G, R + 1.62, 13.4 * rs, _c.set(0xffd25a).multiplyScalar(0.35)); }
        }
      } }
    // 번지는 고리(점령 · 카드 효과 — 한 번 번지고 사라진다)
    for (let i = this.fxRings.length - 1; i >= 0; i--) { const f = this.fxRings[i]; if ((f.t += dt) >= f.T) { this.fxRings.splice(i, 1); continue; } const k = f.t / f.T; ring(f.n, f.rad, f.r * (f.grow ? 0.2 + 0.8 * Math.sqrt(k) : 1), _c.set(f.col).multiplyScalar((1 - k) * (1 - k) * Math.min(1, k * 8))); }
    RG.count = nr; RG.instanceMatrix.needsUpdate = true; if (RG.instanceColor) RG.instanceColor.needsUpdate = true;
    lp.needsUpdate = true; lc.needsUpdate = true; this.line.geometry.setDrawRange(0, nl * 2);
    for (const h of HL) for (const B of [h.flag, h.cap, h.car, h.des, h.esc]) for (const im of B.list) { im.count = B.n; im.instanceMatrix.needsUpdate = true; }
    this.shadow.count = nsd; this.shadow.instanceMatrix.needsUpdate = true;
    this.hp.geometry.instanceCount = nh; this.hpP.needsUpdate = true; this.hpV.needsUpdate = true; this.hp.material.uniforms.uAsp.value = W / H;
    this._swarm(dt, T); this._skirmish(dt, T);
    this._drawFx(dt, na);
  }
  _drawFx(dt, na) {
    const SM = this.shotM, bez = (s, k, out) => { const j = 1 - k; return out.set(j * j * s.a.x + 2 * j * k * s.c.x + k * k * s.b.x, j * j * s.a.y + 2 * j * k * s.c.y + k * k * s.b.y, j * j * s.a.z + 2 * j * k * s.c.z + k * k * s.b.z); };
    this.shots.forEach((s, i) => {
      if (!s.on) return;
      s.t += dt;
      if (s.t >= s.T) { s.on = false; SM.setMatrixAt(i, ZERO); if (s.boom) { this._hit(s.b, s.col, s.boom * 2, s.trail ? 4 : 2); if (s.trail) this._spr(1, s.b, 0, 0.4, 0, 1.4, 0.4, 1.4, 0x2a2420, 0.3, 0.1, 0.6); } return; }
      if (s.t < 0) { SM.setMatrixAt(i, ZERO); return; }
      const k = s.t / s.T; let f = 1;
      if (s.m === 1) { _v.copy(s.a); _v2.copy(s.b); f = (1 - k) * (1 - k) * Math.min(1, s.t / Math.min(0.3, s.T * 0.5)); }
      else if (s.m === 2) {
        bez(s, Math.max(0, k - s.len), _v); bez(s, k, _v2); f = Math.min(1, k * 6);
        // 연기 꼬리 · 분사 빛
        if ((s.trail += dt) > 0.045) { s.trail = 0.001; this._spr(1, _v, 0, 0.05, 0, 0.9, 0.2, 0.9, 0x8a8480, 0.3, 0, 0.5); this._spr(0, _v2, 0, 0, 0, 0.16, 0.5, 0.2, s.col, 0.7); }
      } else { const k0 = Math.max(0, k * (1 + s.len) - s.len), k2 = Math.min(1, k * (1 + s.len)); _v.lerpVectors(s.a, s.b, k0); _v2.lerpVectors(s.a, s.b, k2); }
      _v3.subVectors(_v2, _v); const len = _v3.length(); if (len < 0.001) { SM.setMatrixAt(i, ZERO); return; }
      _q.setFromUnitVectors(ZAX, _v3.multiplyScalar(1 / len)); _m.compose(_v.add(_v2).multiplyScalar(0.5), _q, _s.set(s.w, s.w, len)); SM.setMatrixAt(i, _m); SM.setColorAt(i, _c.set(s.col).multiplyScalar(f));
    });
    SM.instanceMatrix.needsUpdate = true; if (SM.instanceColor) SM.instanceColor.needsUpdate = true;
    // 알갱이
    for (let kind = 0; kind < 2; kind++) {
      const L = this.parts[kind], D = (kind ? this.sprS : this.sprA).userData; let n = kind ? 0 : na;
      for (let i = L.length - 1; i >= 0; i--) {
        const p = L[i]; p.t += dt; if (p.t >= p.T) { L[i] = L[L.length - 1]; L.pop(); continue; } if (p.t < 0 || n >= D.n) continue;
        const dr = Math.max(0, 1 - p.drag * dt); p.vx *= dr; p.vy *= dr; p.vz *= dr; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        const k = p.t / p.T, a = p.a * Math.min(1, p.t / Math.min(0.3, p.T * 0.6)) * (1 - k) * (kind ? 1 : 1 - k);
        D.P.setXYZ(n, p.x, p.y, p.z); D.S.setX(n, p.s0 + (p.s1 - p.s0) * (1 - (1 - k) * (1 - k))); D.C.setXYZW(n, p.r, p.g, p.b, a); n++;
      }
      (kind ? this.sprS : this.sprA).geometry.instanceCount = n; D.P.needsUpdate = D.C.needsUpdate = D.S.needsUpdate = true;
    }
  }
}

// ══════════════════════════════════════════════════════════════════════════
//  지역 전투 맵(RegionMap) — 영토 하나를 넓은 평면 + 3D 지형으로 보여 준다 (fleetwarcore.js 의 T.rb 를 그린다)
//  · 지형: 영토 시드 · 지형 종류로 모양이 정해진 높이 지도(산 · 계곡 · 고원) 한 장. 행성 빛깔(고도 · 경사)로 칠하고 등고선 · 격자를 얹는다. 정점 수 상한: 낮음 3.9천 · 보통 9.5천 · 높음 17천
//  · 거점: 지형 위에 주인 색 고리(점령 정도) · 기둥빛. 시야 밖은 어둡게 가린다(안개) — 적 함대는 시야 안에서만 그려진다
//  · 함대: 전역 맵과 같은 우주함선(기함 · 순양함 · 항모 · 구축함) + 호위정 + 드론 편대. 지형 위 일정 고도로 떠서 난다 — 방향 · 기울기 · 대형이 서서히 바뀐다
//  · 명령: 아군의 이동·공격·방어·수리 목적지는 지형을 따라 가는 점선, 쌓아 둔(대기) 명령은 금빛. 적의 행선지는 그리지 않는다
//  · 연출: 레이저 · 예광탄 · 미사일 · 다단 폭발 · 함대 전이(워프) — 전역 맵과 같은 방식(한 번 밝아졌다 사그라든다 · 전체 섬광 없음)
//  · 시점: 끌기 = 옮기기 · 휠/핀치 = 확대 · 오른쪽 끌기 = 돌리기 · 프리셋(전체 · 중간 · 근접 · 추적 · 처음)
// ══════════════════════════════════════════════════════════════════════════
const RB = FW.RB;
const RG_PAL = [   // 행성별 지형 빛깔: [낮은 곳, 중간, 높은 곳, 바위]
  [0x5b5148, 0x7d7266, 0xa59a8c, 0x3c3630], [0x8a5a24, 0xb9843a, 0xd9b66a, 0x5a3a1a], [0x2c5a38, 0x5f7a48, 0xb9b08a, 0x4a4638], [0x6a2e1a, 0x9a4a2a, 0xc27a4a, 0x3e1e14],
  [0x7a5636, 0xb08a5a, 0xdcc79a, 0x4e3a28], [0x8a7a56, 0xb9a876, 0xe6dcbc, 0x544a38], [0x1e3a78, 0x3a64b0, 0xa8c8f0, 0x1c2a50],
];
const RG_TINT = { ice: [0xe6f4ff, 0.55], heat: [0xff6a30, 0.22], acid: [0xb8d048, 0.28], dust: [0xd2a468, 0.28], cloud: [0xe8eef8, 0.25], shade: [0x1a2850, 0.38], glare: [0xfff0c0, 0.22], storm: [0x5a6a98, 0.24], magnet: [0x8a6ab0, 0.2], well: [0x30284a, 0.25], mine: [0x6a4038, 0.15], debris: [0x6a645c, 0.2], relay: [0x7a8aa0, 0.15], lane: [0x4a90a8, 0.12] };
const RGQ = { low: { x: 72, z: 54, rock: 90 }, med: { x: 112, z: 84, rock: 170 }, high: { x: 152, z: 114, rock: 280 } };
const RG_VS = `varying vec3 vW; varying vec3 vN; varying vec3 vC;
  void main(){ vC = color; vN = normal; vW = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const RG_FS = `varying vec3 vW; varying vec3 vN; varying vec3 vC;
  uniform vec3 uSun; uniform vec3 uSunC; uniform vec3 uSky; uniform vec3 uGnd; uniform vec4 uPt[6]; uniform float uPc[6]; uniform vec4 uVis[16]; uniform vec4 uB;
  void main(){
    vec3 n = normalize(vN); float l = max(dot(n, uSun), 0.0);
    vec3 col = vC * (mix(uGnd, uSky, n.y * 0.5 + 0.5) * 0.95 + uSunC * (0.1 + 1.05 * l));
    // 등고선 · 격자
    float hh = vW.y / 2.4, fw = fwidth(hh) + 1e-4, dl = abs(fract(hh + 0.5) - 0.5), cl = 1.0 - smoothstep(0.0, fw * 1.5, dl);
    col *= 1.0 - 0.16 * cl * step(0.0, vW.y);
    vec2 gq = abs(fract(vW.xz / 10.0 + 0.5) - 0.5) * 10.0; vec2 gw = fwidth(vW.xz) * 1.1 + 0.02;
    float gl = max(1.0 - smoothstep(0.0, gw.x, gq.x), 1.0 - smoothstep(0.0, gw.y, gq.y)); col += vec3(0.1, 0.32, 0.44) * gl * 0.16 * step(0.0, vW.y);
    // 거점: 고리 · 안쪽 점령 정도
    for (int i = 0; i < 6; i++) {
      if (uPt[i].z <= 0.0) continue;
      float d = length(vW.xz - uPt[i].xy), r = uPt[i].z, o = uPt[i].w;
      vec3 pc = o > 0.5 ? vec3(0.3, 0.86, 1.0) : o < -0.5 ? vec3(1.0, 0.4, 0.3) : vec3(1.0, 0.78, 0.4);
      float w = fwidth(d) * 1.1 + 0.16, ring = 1.0 - smoothstep(0.0, w + 0.2, abs(d - r)), fill = 1.0 - smoothstep(r - 1.2, r, d);
      float ri = r * (0.18 + 0.7 * abs(uPc[i])), inner = 1.0 - smoothstep(0.0, w + 0.15, abs(d - ri));
      vec3 lc = uPc[i] >= 0.0 ? vec3(0.3, 0.86, 1.0) : vec3(1.0, 0.4, 0.3);
      col = mix(col, pc, fill * 0.13); col += pc * ring * 0.8 + lc * inner * 0.5 * step(0.05, abs(uPc[i]));
    }
    // 안개: 아군 시야 밖은 어둡고 흐리게
    float vis = 0.0; for (int i = 0; i < 16; i++) { if (uVis[i].z > 0.0) vis = max(vis, 1.0 - smoothstep(uVis[i].z * 0.72, uVis[i].z, length(vW.xz - uVis[i].xy))); }
    float g = dot(col, vec3(0.3, 0.5, 0.2)); col = mix(vec3(g) * 0.45 + vec3(0.004, 0.012, 0.03), col, 0.4 + 0.6 * vis);
    // 가장자리
    float e = min(uB.x - abs(vW.x), uB.y - abs(vW.z)); col += vec3(0.25, 0.6, 0.85) * (1.0 - smoothstep(0.0, 0.7, abs(e - 0.15))) * 0.55 * step(0.0, vW.y + 0.01);
    col *= mix(0.3, 1.0, smoothstep(-13.0, -0.5, vW.y));
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;
const BG_FS = `varying vec3 vN; varying vec3 vW; varying vec2 vU; uniform sampler2D uMap; uniform vec3 uSun; uniform vec4 uAtm;
  void main(){ vec3 n = normalize(vN), v = normalize(cameraPosition - vW); float l = dot(n, uSun), d = smoothstep(-0.1, 0.6, l); vec3 c = texture2D(uMap, vU).rgb * (0.07 + 1.0 * d);
    float fr = 1.0 - max(dot(n, v), 0.0); c += uAtm.rgb * uAtm.a * pow(fr, 2.6) * (0.3 + 0.7 * d); gl_FragColor = vec4(c, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

export class RegionMap extends TheaterMap {
  constructor(renderer, q = "med") {
    super(renderer, q);
    this.regional = true; this.R = null; this.rid = null; this.terrM = null; this.bgM = null; this.hg = null; this.selIds = []; this.cmd = ""; this.followU = -1; this.rrings = []; this.dockN = 0;
    this.cx = 0; this.cz = 0; this.yaw = 0.35; this.pitch = 0.82; this.d = 230; this.g = { cx: 0, cz: 0, yaw: 0.35, pitch: 0.82, d: 230 }; this.zs = 1;
    this.sunR = new V3(-0.45, 0.62, 0.64).normalize(); this.gs = { n: 0 }; this.lp = performance.now();
    this.uPt = Array.from({ length: 6 }, () => new THREE.Vector4()); this.uPc = new Float32Array(6); this.uVis = Array.from({ length: 16 }, () => new THREE.Vector4());
  }
  // ── 지형 만들기 ──
  _unterr() {
    for (const m of [this.terrM, this.bgM]) if (m) { this.scene.remove(m); m.geometry.dispose(); for (const u of Object.values(m.material.uniforms || {})) if (u.value && u.value.isTexture) u.value.dispose(); m.material.dispose(); }
    this.terrM = this.bgM = null; for (const im of [this.rock, this.spire, this.mineM, this.relayM, this.dockM]) im.count = 0;
  }
  bind(T) {
    const R = T.rb, p = T.p, L = (this.L = LOOKS[p]), Q = this.Q, rq = RGQ[this.q];
    this.R = R; this.T = T; this.rid = R.ws + ":" + R.s; this._unterr(); this.fr.clear(); this.clearFx(); this.later.length = 0; this.rrings.length = 0; this.wq = {}; this.selIds = []; this.cmd = ""; this.followU = -1; this.rpt = null;
    // 하늘: 이 행성 빛깔의 성운
    const NU = this.nebMat.uniforms; NU.c1.value.set(L.n1); NU.c2.value.set(L.n2); NU.seed.value = 3.7 + p * 5.3 + (R.ws & 7);
    const r = this.r, old = r.getRenderTarget(), qs = new THREE.Scene(), qm = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.nebMat); qm.frustumCulled = false; qs.add(qm);
    r.setRenderTarget(this.nebRT); r.render(qs, this.camera); r.setRenderTarget(old); qm.geometry.dispose();
    this.sky.material.uniforms.sunDir.value.copy(this.sunR); this.sky.material.uniforms.sunC.value.set(L.sunC);
    this.sun.color.set(L.sunC); this.sun.position.copy(this.sunR).multiplyScalar(300); this.sun.target.position.set(0, 0, 0); this.hemi.color.set(L.sky).lerp(_c.set(0xffffff), 0.35); this.hemi.groundColor.set(L.gnd).lerp(_c.set(L.haze), 0.35);
    // 멀리 보이는 행성
    const tex = planetTexture(p, 512), atm = new THREE.Vector4(...L.atm);
    this.bgM = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), new THREE.ShaderMaterial({ uniforms: { uMap: { value: tex }, uSun: { value: this.sunR.clone() }, uAtm: { value: atm } }, vertexShader: "varying vec3 vN; varying vec3 vW; varying vec2 vU; void main(){ vU = uv; vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }", fragmentShader: BG_FS, fog: false, depthWrite: false }));
    this.bgM.scale.setScalar(520); this.bgM.position.set(-620, 330 + (p % 3) * 40, -1500); this.bgM.frustumCulled = false; this.bgM.renderOrder = -8; this.scene.add(this.bgM);
    // 지형
    const W = RB.W, D = RB.D, nx = rq.x, nz = rq.z, n1 = nx + 1, n2 = nz + 1, cw = W / nx, cd = D / nz, HS = 1.55, amp = FW.rbAmp(R) * 1.2 * HS, hg = (this.hg = new Float32Array(n1 * n2));
    this.gs = { nx, nz, cw, cd, n1 };
    for (let iz = 0; iz < n2; iz++) for (let ix = 0; ix < n1; ix++) hg[iz * n1 + ix] = FW.rbHeight(R, -W / 2 + ix * cw, -D / 2 + iz * cd) * HS;
    const pal = RG_PAL[p].map((c) => new THREE.Color(c)), tint = RG_TINT[R.k] ? [new THREE.Color(RG_TINT[R.k][0]), RG_TINT[R.k][1]] : null, np = n1 * n2, ne = 2 * (n1 + n2) * 2, pos = new Float32Array((np + ne) * 3), col = new Float32Array((np + ne) * 3), cc = new THREE.Color();
    const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    for (let iz = 0; iz < n2; iz++) for (let ix = 0; ix < n1; ix++) {
      const i = iz * n1 + ix, h = hg[i], hn = h / amp, hx = (hg[iz * n1 + Math.min(nx, ix + 1)] - hg[iz * n1 + Math.max(0, ix - 1)]) / (2 * cw), hz = (hg[Math.min(nz, iz + 1) * n1 + ix] - hg[Math.max(0, iz - 1) * n1 + ix]) / (2 * cd), sl = Math.hypot(hx, hz);
      pos[i * 3] = -W / 2 + ix * cw; pos[i * 3 + 1] = h; pos[i * 3 + 2] = -D / 2 + iz * cd;
      cc.copy(pal[0]).lerp(pal[1], sm(0.04, 0.42, hn)).lerp(pal[2], sm(0.48, 0.95, hn)).lerp(pal[3], sm(0.55, 1.15, sl) * 0.85);
      if (tint) cc.lerp(tint[0], tint[1] * (R.k === "ice" || R.k === "cloud" ? 0.5 + 0.5 * sm(0.2, 0.7, hn) : 1));
      const nv = (hsh(ix * 7 + iz * 131, R.ws) - 0.5) * 0.07 + (FW.rbRaw ? 0 : 0); cc.multiplyScalar(0.94 + nv + 0.1 * Math.sin(ix * 0.21 + R.ph) * Math.cos(iz * 0.17 + R.ox));
      col[i * 3] = cc.r; col[i * 3 + 1] = cc.g; col[i * 3 + 2] = cc.b;
    }
    const idx = []; for (let iz = 0; iz < nz; iz++) for (let ix = 0; ix < nx; ix++) { const a = iz * n1 + ix, b = a + 1, c = a + n1, d = c + 1; idx.push(a, c, b, b, c, d); }
    // 옆면(치마): 가장자리를 아래로 늘어뜨린다
    let o = np; const skirt = (ids) => { const s = o; for (const i of ids) { for (let k = 0; k < 3; k++) { pos[o * 3 + k] = pos[i * 3 + k]; col[o * 3 + k] = col[i * 3 + k] * 0.55; } o++; pos[o * 3] = pos[i * 3]; pos[o * 3 + 1] = -14; pos[o * 3 + 2] = pos[i * 3 + 2]; for (let k = 0; k < 3; k++) col[o * 3 + k] = col[i * 3 + k] * 0.2; o++; } for (let j = 0; j < ids.length - 1; j++) { const a = s + j * 2; idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); } };
    const row = (z) => Array.from({ length: n1 }, (_, ix) => z * n1 + ix), cl = (x) => Array.from({ length: n2 }, (_, iz) => iz * n1 + x);
    skirt(row(0)); skirt(row(nz).reverse()); skirt(cl(0).reverse()); skirt(cl(nx));
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
    const U = { uSun: { value: this.sunR }, uSunC: { value: new THREE.Color(L.sunC) }, uSky: { value: new THREE.Color(L.sky).lerp(new THREE.Color(0xffffff), 0.3).multiplyScalar(0.62) }, uGnd: { value: new THREE.Color(L.gnd).lerp(new THREE.Color(L.haze), 0.4).multiplyScalar(0.7) }, uPt: { value: this.uPt }, uPc: { value: this.uPc }, uVis: { value: this.uVis }, uB: { value: new THREE.Vector4(W / 2, D / 2, 0, 0) } };
    U.uSunC.value.multiplyScalar(0.92);
    this.terrM = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: U, vertexShader: RG_VS, fragmentShader: RG_FS, vertexColors: true, side: THREE.DoubleSide, fog: false })); this.terrM.frustumCulled = false; this.scene.add(this.terrM);
    this._decorR(R, T);
    this.rpt = null; this.intro = 1; this.resetView(true);
  }
  hAt(x, z) {
    const { nx, nz, cw, cd, n1 } = this.gs, hg = this.hg; if (!hg) return 0;
    const fx = clamp((x + RB.W / 2) / cw, 0, nx - 1e-4), fz = clamp((z + RB.D / 2) / cd, 0, nz - 1e-4), ix = Math.floor(fx), iz = Math.floor(fz), ax = fx - ix, az = fz - iz, i = iz * n1 + ix;
    return hg[i] * (1 - ax) * (1 - az) + hg[i + 1] * ax * (1 - az) + hg[i + n1] * (1 - ax) * az + hg[i + n1 + 1] * ax * az;
  }
  // 함선 아래의 가장 높은 땅 (산에 파묻히지 않게)
  _clear(x, z, r) { let h = this.hAt(x, z); for (let k = 0; k < 4; k++) { const a = k * PI / 2 + 0.7; h = Math.max(h, this.hAt(x + Math.cos(a) * r, z + Math.sin(a) * r)); } return h; }
  _decorR(R, T) {
    const rq = RGQ[this.q], K = R.k, rc = new THREE.Color(RG_PAL[R.p][3]), W = RB.W, D = RB.D, seed = R.ws;
    const kmul = K === "rock" || K === "debris" ? 1.7 : K === "ice" || K === "shade" || K === "dust" ? 1.2 : K === "open" || K === "cloud" || K === "lane" ? 0.6 : 1;
    const farFrom = (x, z, m) => R.P.every((q) => Math.hypot(q.x - x, q.z - z) > RB.RP + m);
    let n = 0, ns = 0; const nr = Math.round(rq.rock * kmul);
    for (let i = 0; i < nr * 2 && n < nr; i++) {
      const x = (hsh(i, seed + 1) - 0.5) * (W - 10), z = (hsh(i, seed + 2) - 0.5) * (D - 10); if (!farFrom(x, z, 3)) continue;
      const sc = 0.8 + Math.pow(hsh(i, seed + 3), 2.4) * 3.4, h = this.hAt(x, z); _q.setFromAxisAngle(YAX, hsh(i, seed + 4) * 6.28); _m.compose(_v.set(x, h + sc * 0.12, z), _q, _s.set(sc * (0.8 + hsh(i, 5) * 0.5), sc * (0.55 + hsh(i, seed + 6) * 0.7), sc * (0.8 + hsh(i, 7) * 0.5)));
      if ((K === "ice" || K === "shade") && i % 3 === 0 && ns < 160) { _s.set(0.9 + hsh(i, 8), 2 + hsh(i, 9) * 4.2, 0.9 + hsh(i, 8)); _m.compose(_v.set(x, h - 0.3, z), _q, _s); this.spire.setMatrixAt(ns, _m); this.spire.setColorAt(ns++, _c.set(0xbfe8ff)); continue; }
      this.rock.setMatrixAt(n, _m); this.rock.setColorAt(n++, _c.copy(rc).multiplyScalar(0.85 + hsh(i, 10) * 0.55));
    }
    this.rock.count = n; this.rock.instanceMatrix.needsUpdate = true; if (this.rock.instanceColor) this.rock.instanceColor.needsUpdate = true;
    this.spire.count = ns; this.spire.instanceMatrix.needsUpdate = true; if (this.spire.instanceColor) this.spire.instanceColor.needsUpdate = true;
    if (K === "mine") { let m = 0; for (let i = 0; i < 40 && m < 18; i++) { const x = (hsh(i, seed + 21) - 0.5) * (W - 20), z = (hsh(i, seed + 22) - 0.5) * (D - 20); if (!farFrom(x, z, 4)) continue; _m.compose(_v.set(x, this.hAt(x, z) + 3.6 + hsh(i, 5) * 1.6, z), _q.identity(), _s.setScalar(2.4)); this.mineM.setMatrixAt(m++, _m); } this.mineM.count = m; this.mineM.instanceMatrix.needsUpdate = true; }
    if (K === "relay") { let m = 0; for (let i = 0; i < 30 && m < 5; i++) { const x = (hsh(i, seed + 31) - 0.5) * (W - 30), z = (hsh(i, seed + 32) - 0.5) * (D - 30); if (!farFrom(x, z, 6)) continue; _m.compose(_v.set(x, this.hAt(x, z) + 5.5, z), _q.setFromAxisAngle(YAX, hsh(i, 3) * 6), _s.setScalar(3)); this.relayM.setMatrixAt(m++, _m); } this.relayM.count = m; this.relayM.instanceMatrix.needsUpdate = true; }
    for (let k = 0; k < 2; k++) { const q = R.P[k]; _m.compose(_v.set(q.x, this.hAt(q.x, q.z) + 6.5, q.z), _q.identity(), _s.setScalar(4.2)); this.dockM.setMatrixAt(k, _m); } this.dockM.count = 2; this.dockM.instanceMatrix.needsUpdate = true;
  }
  dispose() { this._unterr(); super.dispose(); }
  // ── 시점 ──
  // 화면(가로 · 세로)에 전장이 다 들어오는 거리
  _fitR(pit) { const c = this.camera, t = Math.tan((c.fov * PI) / 360), r = this.rect; c.aspect = this.W / this.H; const kv = (2 * t * r.h) / this.H, kh = (2 * t * c.aspect * r.w) / this.W; return clamp(Math.max((RB.D * Math.sin(pit) + 26) / kv, (RB.W * 0.9) / kh), 120, 400); }
  resetView(snap) {
    const R = this.R; this.followU = -1; if (!R) return;
    const A = R.U.filter((u) => !u.side && !u.dead); let cx = 0, cz = 0; for (const u of A) { cx += u.x; cz += u.z; } if (A.length) { cx /= A.length; cz /= A.length; }
    Object.assign(this.g, { cx: 0, cz: 0, yaw: 0.12, pitch: 0.86, d: this._fitR(0.86) * 1.03 });
    if (snap) { Object.assign(this, { cx: this.g.cx, cz: this.g.cz, yaw: this.g.yaw, pitch: this.g.pitch, d: this.g.d }); }
  }
  preset(k) {
    const g = this.g, R = this.R; if (!R) return; this.followU = -1;
    if (k === "top") Object.assign(g, { cx: 0, cz: 0, pitch: 1.3, d: this._fitR(1.3) * 0.98, yaw: 0 });
    else if (k === "obl") Object.assign(g, { cx: this.cx * 0.4, cz: this.cz * 0.4, pitch: 0.7, d: this._fitR(0.7) * 0.62 });
    else if (k === "low") { Object.assign(g, { pitch: 0.42, d: 96 }); const u = this.selIds.length ? R.U[this.selIds[0]] : R.U.find((x) => !x.side && !x.dead); if (u) { g.cx = u.x; g.cz = u.z; } }
    else if (k === "chase") { const id = this.selIds.length ? this.selIds[0] : (R.U.find((x) => !x.side && !x.dead) || {}).id; if (id !== undefined) { this.followU = id; g.d = 90; g.pitch = 0.5; } }
    else this.resetView(false);
  }
  _clampG() { const g = this.g; g.cx = clamp(g.cx, -RB.W / 2, RB.W / 2); g.cz = clamp(g.cz, -RB.D / 2, RB.D / 2); g.pitch = clamp(g.pitch, 0.22, 1.45); g.d = clamp(g.d, 46, 420); }
  _axes() { return [Math.cos(this.yaw), -Math.sin(this.yaw), -Math.sin(this.yaw), -Math.cos(this.yaw)]; }   // 오른쪽(x, z) · 앞쪽(x, z)
  drag(dx, dy) { const g = this.g, k = (2 * this.d * Math.tan((this.camera.fov * PI) / 360)) / Math.max(200, this.H), a = this._axes(), sp = Math.max(0.45, Math.sin(this.pitch)); this.followU = -1; g.cx -= a[0] * dx * k; g.cz -= a[1] * dx * k; g.cx += a[2] * (dy * k) / sp; g.cz += a[3] * (dy * k) / sp; this._clampG(); this.cx = g.cx; this.cz = g.cz; }
  pan(dx, dy) { this.drag(dx, dy); }
  release() {}
  rotate(da, de) { const g = this.g; g.yaw += da; g.pitch += de; this._clampG(); this.yaw = g.yaw; this.pitch = g.pitch; }
  move(dx, dz) { const g = this.g, a = this._axes(); this.followU = -1; g.cx += (a[0] * dx + a[2] * dz) * this.d * 1.1; g.cz += (a[1] * dx + a[3] * dz) * this.d * 1.1; this._clampG(); this.cx = g.cx; this.cz = g.cz; }
  zoomBy(k) { this.g.d = clamp(this.g.d * k, 46, 420); }
  focusAt(x, z, d) { this.followU = -1; this.g.cx = x; this.g.cz = z; if (d) this.g.d = d; this._clampG(); }
  _camR(dt) {
    const g = this.g, c = this.camera, r = this.rect; c.aspect = this.W / this.H;
    if (this.followU >= 0 && this.R) { const u = this.R.U[this.followU]; if (u && !u.dead) { g.cx = u.x; g.cz = u.z; } else this.followU = -1; }
    if (this.intro > 0) this.intro = Math.max(0, this.intro - dt / 2.2);
    const k = 1 - Math.exp(-dt * 6.5);
    this.cx += (g.cx - this.cx) * k; this.cz += (g.cz - this.cz) * k; this.yaw += wrapPI(g.yaw - this.yaw) * k; this.pitch += (g.pitch - this.pitch) * k; this.d += (g.d - this.d) * k;
    const i = ease(this.intro), d = this.d * (1 + i * 1.2), pit = Math.min(1.45, this.pitch + i * 0.3), yaw = this.yaw + i * 0.7, cp = Math.cos(pit), gy = this.hAt(this.cx, this.cz) * 0.6;
    c.position.set(this.cx + Math.sin(yaw) * cp * d, gy + Math.sin(pit) * d, this.cz + Math.cos(yaw) * cp * d); c.lookAt(this.cx, gy, this.cz);
    const cy = this.hAt(c.position.x, c.position.z); if (c.position.y < cy + 6) { c.position.y = cy + 6; c.lookAt(this.cx, gy, this.cz); }
    c.setViewOffset(this.W, this.H, this.W / 2 - (r.x + r.w / 2), this.H / 2 - (r.y + r.h / 2), this.W, this.H);
    c.updateMatrixWorld(); c.updateProjectionMatrix(); this.fru.setFromProjectionMatrix(_m.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse));
    this.sky.position.copy(c.position); this.stars.position.copy(c.position);
    this.zs = clamp(this.d / 105, 1, 2.5);
  }
  // 화면 ↔ 지형
  toScreenP(p, out = {}) { _v.copy(p).project(this.camera); out.x = (_v.x * 0.5 + 0.5) * this.W; out.y = (-_v.y * 0.5 + 0.5) * this.H; out.z = _v.z; return out; }
  pickGround(sx, sy) {
    const c = this.camera, o = c.position, dir = _v5.set((sx / this.W) * 2 - 1, -(sy / this.H) * 2 + 1, 0.5).unproject(c).sub(o).normalize(), hx = RB.W / 2 + 4, hz = RB.D / 2 + 4;
    let t = 0, last = 0, hit = false;
    for (; t < 900; t += 2) { const x = o.x + dir.x * t, y = o.y + dir.y * t, z = o.z + dir.z * t; if (Math.abs(x) <= hx && Math.abs(z) <= hz) { if (y <= this.hAt(x, z)) { hit = true; break; } } else if (y < 0) break; last = t; }
    if (!hit) { if (dir.y >= -1e-3) return null; const tt = -o.y / dir.y; const x = o.x + dir.x * tt, z = o.z + dir.z * tt; return { x: clamp(x, -hx, hx), z: clamp(z, -hz, hz) }; }
    for (let k = 0; k < 10; k++) { const m = (t + last) / 2, x = o.x + dir.x * m, y = o.y + dir.y * m, z = o.z + dir.z * m; if (y <= this.hAt(x, z)) t = m; else last = m; }
    return { x: o.x + dir.x * t, z: o.z + dir.z * t };
  }
  // 화면 좌표 → 함대 (side 0 아군 · 1 보이는 적). 없으면 -1
  pickUnit(sx, sy, side) {
    const R = this.R; if (!R) return -1; let best = -1, bd = 46; const o = {};
    for (const u of R.U) { if (u.dead || u.side !== side || (side && !R.vis[u.id])) continue; const r = this.fr.get(u.id); if (!r || r.k < 0.4) continue; this.toScreenP(_v4.copy(r.P), o); const d = Math.hypot(o.x - sx, o.y - sy) - (u.flag ? 10 : 0); if (d < bd) { bd = d; best = u.id; } }
    return best;
  }
  pickPoint(sx, sy) {
    const R = this.R; if (!R) return -1; const g = this.pickGround(sx, sy); let best = -1, bd = RB.RP + 6;
    if (g) for (const q of R.P) { const d = Math.hypot(q.x - g.x, q.z - g.z); if (d < bd) { bd = d; best = q.i; } }
    return best;
  }
  ptScreen(i, out = {}) { const q = this.R && this.R.P[i]; if (!q) { out.z = 2; return out; } this.toScreenP(_v4.set(q.x, q.h + 10, q.z), out); return out; }
  unitScreen(id, out = {}) { const r = this.fr.get(id); if (!r) { out.z = 2; return out; } this.toScreenP(_v4.copy(r.P).addScaledVector(YAX, 6), out); return out; }
  // ── 효과 ──
  _lf() { FN.set(0, 1, 0); F1.set(1, 0, 0); F2.set(0, 0, 1); return FN; }
  _ringFx(p, r, col, T, grow = 1) { this.rrings.push({ p: p.clone(), r, col, t: 0, T, grow }); if (this.rrings.length > 24) this.rrings.shift(); }
  _warpAt(P, side, flag) {
    const n = Math.round(12 * this.Q.fxm), col = SIDE[side], RR = 8 + (flag ? 3 : 0), TT = 1.3;
    for (let i = 0; i < n; i++) { const a = (i / n) * PI * 2 + hsh(i, 3) * 0.4, e = (hsh(i, 7) - 0.3) * 0.9, dx = Math.cos(a) * Math.cos(e), dy = Math.sin(e), dz = Math.sin(a) * Math.cos(e); this._loc(P, dx * RR, dy * RR, dz * RR, _v4); this._spr(0, _v4, -dx * RR / TT, -dy * RR / TT, -dz * RR / TT, TT, 0.3, 0.1, col, 0.85, i * 0.03, 0); }
    const P2 = P.clone(); this.later.push({ t: TT, f: () => { this._spr(0, P2, 0, 0, 0, 1.2, 0.6, 3.0, col, 0.5); this._ringFx(P2, 4.4, col, 1.5, 1); } }); this._ringFx(P, 2.0, col, 1.0, 0);
  }
  _missiles(a, b, n, col) {
    for (let i = 0; i < n; i++) {
      const sgn = i % 2 ? 1 : -1, k = 0.9 + ((i >> 1) % 3) * 0.8;
      _v3.subVectors(b, a); const len = _v3.length() || 1; _v2.copy(a).add(b).multiplyScalar(0.5); const side = new V3().crossVectors(_v3, YAX).normalize();
      const s = this._shot(2, a, new V3(b.x + (hsh(i, this.shotI) - 0.5) * 0.9, b.y + (hsh(i + 3, this.shotI) - 0.5) * 0.3, b.z + (hsh(i + 7, this.shotI) - 0.5) * 0.9), col, 0.9 + len * 0.045, 0.09, 0.1, i * 0.09, 0.6);
      s.c.copy(_v2).addScaledVector(side, sgn * k * (1 + len * 0.1)).addScaledVector(YAX, 1.4 + k * 0.7 + len * 0.05); s.trail = 1;
    }
  }
  _volleyR(u, r, e, er) {
    r.tgt = e.id; r.atk = 3.6;
    const cl = u.flag ? "flag" : CLK[u.id % 3], CS = CLS[cl], hs = this.zs, big = u.flag ? 1.6 : 1, len = CS.len * hs, k = Math.random();
    const A = new V3().copy(r.P).addScaledVector(r.h, len * 0.42).addScaledVector(YAX, len * 0.04);
    const B = this._loc(er.P, (Math.random() - 0.5) * 2.4, (Math.random() - 0.5) * 0.8, (Math.random() - 0.5) * 2.4, new V3());
    const W = CS.w; let ch = k < W[0] ? 0 : k < W[0] + W[1] ? 1 : k < W[0] + W[1] + W[2] ? 2 : 3;
    if (ch === 3 && (this.d > 280 || u.id >= NSQ)) ch = 1;
    if (ch === 0) this._laser(u, A, B, big * (cl === "des" ? 0.7 : cl === "car" ? 0.8 : 1));
    else if (ch === 1) {
      const n = r.ne > 0 ? (Math.random() * r.ne) | 0 : -1; if (n >= 0 && r.es[n] && r.es[n].on) A.copy(r.es[n].p);
      for (let i = 0, nn = cl === "des" ? 6 : 4; i < nn; i++) this._shot(0, A, _v3.copy(B).add(_v2.set((Math.random() - 0.5) * 0.7, (Math.random() - 0.5) * 0.7, (Math.random() - 0.5) * 0.7)), u.side ? 0xffa060 : 0x9ff0ff, 0.34, 0.07, 0.35, i * 0.08, i % 3 === 2 ? 0.4 : 0);
      this._spr(0, A, 0, 0, 0, 0.5, 0.3, 0.9, u.side ? 0xffb080 : 0xbff4ff, 0.5);
    } else if (ch === 2) this._missiles(A, B, u.flag ? 7 : cl === "car" ? 3 : cl === "des" ? 5 : 4, u.side ? 0xffa060 : 0xffe9b0);
    else this._wingFire(u, r, B);
  }
  // 드론 떼 (평면): 평소엔 함선 뒤 쐐기, 교전하면 표적 둘레를 돈다
  _swarmR(dt, R) {
    const N = this.dN, P = this.dp, Vv = this.dv, On = this.dOn, DM = this.drone, t = this.t, far = this.d > 340; let top = 0, colCh = false; const hs = this.zs, fw = new V3(), rr = new V3();
    for (const u of R.U) {
      const s = u.id; if (s >= NSQ) continue;
      const r = this.fr.get(s), o = s * N, show = !!r && r.k > 0.05 && !far && this.fru.intersectsSphere(_sph.set(r.P, 16 * hs)), cnt = !u.dead && show ? Math.max(1, Math.ceil(N * u.hp)) : 0, prev = this.dCnt[s]; this.dCnt[s] = cnt;
      if (!show && !prev) continue;
      if (this.dSide[s] !== u.side) { this.dSide[s] = u.side; _c.set(u.side ? 0xff9478 : 0xa8dcff); for (let j = 0; j < N; j++) DM.setColorAt(o + j, _c); colCh = true; }
      const er = r && r.atk > 0 && r.tgt >= 0 ? this.fr.get(r.tgt) : null, e = er ? R.U[r.tgt] : null, atk = !!(er && er.k > 0.3 && e && !e.dead), cl = u.flag ? "flag" : CLK[u.id % 3], sc = (CLS[cl].len / 3.6) * hs * 0.8;
      let ax = 0, ay = 0, az = 0, n = 0;
      if (atk) for (let j = 0; j < cnt; j++) { const i = o + j; if (On[i]) { ax += Vv[i * 3]; ay += Vv[i * 3 + 1]; az += Vv[i * 3 + 2]; n++; } }
      if (n) { ax /= n; ay /= n; az /= n; }
      for (let j = 0; j < N; j++) {
        const i = o + j, i3 = i * 3;
        if (j >= cnt) { if (On[i]) { On[i] = 0; DM.setMatrixAt(i, ZERO); if (show && !u.dead && j % 3 === 0) { _v.set(P[i3], P[i3 + 1], P[i3 + 2]); this._spr(0, _v, 0, 0, 0, 0.45, 0.2, 1.0, u.side ? 0xff9a60 : 0xffc080, 0.7); } } continue; }
        if (!On[i]) { On[i] = 1; const dk = cl === "car" ? 0.04 * CLS.car.len * hs : 0; P[i3] = r.P.x + (hsh(i, 1) - 0.5) * 0.6; P[i3 + 1] = r.P.y + dk + (hsh(i, 2) - 0.5) * 0.6; P[i3 + 2] = r.P.z + (hsh(i, 12) - 0.5) * 0.6; Vv[i3] = Vv[i3 + 1] = Vv[i3 + 2] = 0; }
        let gx, gy, gz, kp, kd, vmax;
        if (atk) {
          const dir = j & 1 ? 1 : -1, w = (0.9 + hsh(i, 3) * 0.7) * dir, ph = t * w + hsh(i, 4) * PI * 2, rad = ((e.flag ? 2.6 : 1.3) + hsh(i, 5) * 1.8) * 2 * hs, hh = (0.15 + Math.sin(ph * 1.7 + j) * 0.6 + hsh(i, 6) * 0.5) * 2 * hs;
          gx = er.P.x + Math.cos(ph) * rad; gz = er.P.z + Math.sin(ph) * rad; gy = er.P.y + hh; kp = 5; kd = 1.6; vmax = 16;
        } else {
          const row = (j >> 1) % 6, lay = (j / 12) | 0, sd = j & 1 ? 1 : -1, lx = (sd * (0.6 + row * 0.22 + lay * 0.07) + (hsh(i, 7) - 0.5) * 0.1) * sc * 1.3, lz = (0.6 + row * 0.26 + lay * 0.34 + (hsh(i, 8) - 0.5) * 0.12) * sc * 1.3, ly = (0.3 + lay * 0.22 + (hsh(i, 9) - 0.5) * 0.14) * sc * 1.3;
          gx = r.P.x + r.rt.x * lx - r.h.x * lz; gz = r.P.z + r.rt.z * lx - r.h.z * lz; gy = r.P.y + ly; kp = 9; kd = 5; vmax = 18;
        }
        let fx = (gx - P[i3]) * kp - Vv[i3] * kd, fy = (gy - P[i3 + 1]) * kp - Vv[i3 + 1] * kd, fz = (gz - P[i3 + 2]) * kp - Vv[i3 + 2] * kd;
        if (atk) {
          for (let q = 1; q <= 3; q++) { const m = o + ((j + q * 5) % cnt), m3 = m * 3; if (m === i || !On[m]) continue; const dx = P[i3] - P[m3], dy = P[i3 + 1] - P[m3 + 1], dz = P[i3 + 2] - P[m3 + 2], d2 = dx * dx + dy * dy + dz * dz; if (d2 < 0.8 && d2 > 1e-5) { const f = (0.9 - Math.sqrt(d2)) * 14 / Math.sqrt(d2); fx += dx * f; fy += dy * f; fz += dz * f; } }
          fx += (ax - Vv[i3]) * 0.6; fy += (ay - Vv[i3 + 1]) * 0.6; fz += (az - Vv[i3 + 2]) * 0.6; const fl = Math.hypot(fx, fy, fz); if (fl > 32) { fx *= 32 / fl; fy *= 32 / fl; fz *= 32 / fl; }
        }
        Vv[i3] += fx * dt; Vv[i3 + 1] += fy * dt; Vv[i3 + 2] += fz * dt;
        const sp = Math.hypot(Vv[i3], Vv[i3 + 1], Vv[i3 + 2]); if (sp > vmax) { const k = vmax / sp; Vv[i3] *= k; Vv[i3 + 1] *= k; Vv[i3 + 2] *= k; }
        P[i3] += Vv[i3] * dt; P[i3 + 1] += Vv[i3 + 1] * dt; P[i3 + 2] += Vv[i3 + 2] * dt;
        const gh = this.hAt(P[i3], P[i3 + 2]) + 1.6; if (P[i3 + 1] < gh) { P[i3 + 1] = gh; if (Vv[i3 + 1] < 0) Vv[i3 + 1] = 0; }
        if (sp > 1.2) fw.set(Vv[i3], 0, Vv[i3 + 2]); else fw.copy(r.h); if (fw.lengthSq() < 1e-6) fw.copy(r.h); fw.normalize(); rr.crossVectors(YAX, fw);
        _m.makeBasis(rr, YAX, fw); _q.setFromRotationMatrix(_m);
        _m.compose(_v.set(P[i3], P[i3 + 1], P[i3 + 2]), _q, _s.setScalar(r.k * 1.9 * hs)); DM.setMatrixAt(i, _m);
      }
      top = Math.max(top, o + N);
    }
    DM.count = this.droneG.count = top; DM.instanceMatrix.needsUpdate = true; if (colCh && DM.instanceColor) DM.instanceColor.needsUpdate = true;
  }
  _mkRec(u) {
    const cl = u.flag ? "flag" : CLK[u.id % 3], wp = this.wq[u.id] || 0; delete this.wq[u.id];
    return { P: new V3(u.x, this.hAt(u.x, u.z) + CLS[cl].alt, u.z), h: new V3(Math.sin(u.yaw), 0, Math.cos(u.yaw)), rt: new V3(), k: 0, alt: CLS[cl].alt, sp: 0, bank: 0, fire: Math.random() * 1.5, tgt: -1, atk: 0, ne: -1, wp, snap: 1,
      es: Array.from({ length: NESC }, () => ({ p: new V3(), v: new V3(), on: 0 })), fw: [1, 0, 0], tr: [], trT: 0 };
  }
  // 전역 사건 → 효과
  eventsR(R) {
    for (const e of R.ev) {
      if (e.t === "die") { const r = this.fr.get(e.u); if (e.side === 0 || (r && r.k > 0.25)) { _v.set(e.x, (r ? r.P.y : this.hAt(e.x, e.z) + 6), e.z); this._explode(_v, true, e.side ? 0xff7a3a : 0xff9a40, e.flag ? 2.2 : 1.1); if (e.flag) { this.later.push({ t: 0.9, f: () => this._explode(_v.clone().add(_v2.set(3, 1, -2)), true, 0xffb060, 1.6) }); } } }
      else if (e.t === "warp") { const u = R.U[e.u]; if (u) { this.wq[e.u] = 1.9; this._warpAt(new V3(u.x, this.hAt(u.x, u.z) + 6, u.z), u.side, u.flag); } }
      else if (e.t === "pt") { const q = R.P[e.i], P = new V3(q.x, this.hAt(q.x, q.z) + 1.4, q.z); this._ringFx(P, 17, OWNC[e.own + 1], 1.8, 1); this._ringFx(P, 10, OWNC[e.own + 1], 1.2, 1); }
    }
    R.ev.length = 0;
  }
  // 한 프레임. T = 전역 (T.rb = 지역 전투)
  frameR(dt, rect, W, H, T) {
    this.rect = rect; this.W = W; this.H = H; this.t += dt; this.T = T; const R = T.rb; if (!R) return;
    if (this.rid !== R.ws + ":" + R.s) this.bind(T);
    this._camR(dt);
    this.stars.material.uniforms.uPx.value = Math.max(1, this.r.getPixelRatio()) * (H / 520 + 0.45);
    for (let i = this.later.length - 1; i >= 0; i--) if ((this.later[i].t -= dt) <= 0) { const f = this.later[i].f; this.later.splice(i, 1); f(); }
    this.eventsR(R);
    const HL = this.hull, hs = this.zs, rs = clamp(this.d / 120, 1, 2.2), escOn = this.d < 400; let nr = 0, nl = 0, nsd = 0, nh = 0;
    for (const h of HL) h.flag.n = h.cap.n = h.car.n = h.des.n = h.esc.n = 0;
    const RG = this.ring, ring = (x, y, z, r, col) => { if (nr >= this.ringN) return; _m.compose(_v.set(x, y, z), _q.identity(), _s.setScalar(r)); RG.setMatrixAt(nr, _m); RG.setColorAt(nr++, col); };
    const lp = this.line.geometry.attributes.position, lc = this.line.geometry.attributes.color, seg = (a, b, r, g, bl) => { if (nl >= this.lineN) return; lp.setXYZ(nl * 2, a.x, a.y, a.z); lp.setXYZ(nl * 2 + 1, b.x, b.y, b.z); lc.setXYZ(nl * 2, r, g, bl); lc.setXYZ(nl * 2 + 1, r, g, bl); nl++; };
    const A = this.sprA.userData; let na = 0; const glow = (p, s, col, a) => { if (na >= A.n) return; _c.set(col); A.P.setXYZ(na, p.x, p.y, p.z); A.S.setX(na, s); A.C.setXYZW(na, _c.r, _c.g, _c.b, a); na++; };
    const SA = new V3(), SB = new V3(), cam = this.camera.position;
    // 땅을 따라가는 점선 (a → b)
    const dots = (ax, az, bx, bz, c, dash = 3, gap = 2.6, lift = 0.9) => { const L = Math.hypot(bx - ax, bz - az); if (L < 1) return; const ux = (bx - ax) / L, uz = (bz - az) / L; for (let s = 0; s < L - 0.3; s += dash + gap) { const e = Math.min(s + dash, L); SA.set(ax + ux * s, this.hAt(ax + ux * s, az + uz * s) + lift, az + uz * s); SB.set(ax + ux * e, this.hAt(ax + ux * e, az + uz * e) + lift, az + uz * e); seg(SA, SB, c[0], c[1], c[2]); } };
    // 거점: 기둥빛 · 고리 효과는 지형 셰이더가 그린다
    R.P.forEach((q, i) => { const c = OWNC[q.own + 1], cc = _c.set(c), k = 0.55 + 0.4 * Math.abs(q.c) / 100; const qh = this.hAt(q.x, q.z); SA.set(q.x, qh + 0.3, q.z); SB.set(q.x, qh + 15, q.z); seg(SA, SB, cc.r * k, cc.g * k, cc.b * k); glow(SB, 3.4 * hs * (q.base ? 1.3 : 1), c, 0.55);
      this.uPt[i].set(q.x, q.z, RB.RP, q.own); this.uPc[i] = q.c / 100; });
    for (let i = R.P.length; i < 6; i++) this.uPt[i].set(0, 0, 0, 0);
    let nv = 0; for (const u of R.U) if (!u.dead && !u.side && nv < 11) this.uVis[nv++].set(u.x, u.z, RB.VIS, 0); for (const q of R.P) if (q.own === 1 && nv < 16) this.uVis[nv++].set(q.x, q.z, RB.RP + 20, 0); for (let i = nv; i < 16; i++) this.uVis[i].set(0, 0, 0, 0);
    if (R.scan > R.t) for (let i = 0; i < 16; i++) if (!this.uVis[i].z) { this.uVis[i].set(0, 0, 400, 0); break; }
    const sel = new Set(this.selIds), pend = R.pend || {};
    // 함대
    for (const u of R.U) {
      const cl = u.flag ? "flag" : CLK[u.id % 3], CS = CLS[cl]; let r = this.fr.get(u.id);
      if (!r) { if (u.dead) continue; r = this._mkRec(u); this.fr.set(u.id, r); }
      const show = !u.dead && (u.side === 0 || !!R.vis[u.id]);
      if (r.wp > 0) r.wp -= dt;
      r.k += ((show ? 1 : 0) - r.k) * Math.min(1, dt * (r.wp > 0 ? (r.wp > 1.1 ? 0.05 : 1.6) : 3.5));
      if (r.k < 0.02 && !show) { r.ne = -1; continue; }
      const gy = this._clear(u.x, u.z, CS.len * 0.32), spd = Math.min(1, u.sp / (RB.SPD * 0.8));
      r.alt += (CS.alt + 2.2 * spd + Math.sin(this.t * 0.5 + u.id * 1.7) * 0.3 - r.alt) * Math.min(1, dt * 2.2);
      _v.set(u.x, gy + r.alt, u.z); if (r.snap) { r.P.copy(_v); r.snap = 0; } else r.P.lerp(_v, 1 - Math.exp(-dt * 16));
      r.h.set(Math.sin(u.yaw), 0, Math.cos(u.yaw)); r.rt.set(-Math.cos(u.yaw), 0, Math.sin(u.yaw)); r.sp += (spd - r.sp) * Math.min(1, dt * 3);
      r.bank += (clamp(-(u.yr || 0) * CS.bank * 0.9, -0.5, 0.5) - r.bank) * Math.min(1, dt * 3.5);
      if (r.atk > 0) r.atk -= dt;
      const NE = u.flag ? 4 : 3, ne = u.dead ? 0 : Math.max(0, Math.min(NE, Math.ceil((NE * (u.hp - 0.1)) / 0.9)));
      if (r.ne > ne && r.ne >= 0 && show && r.es[ne].on) this._explode(r.es[ne].p, false, u.side ? 0xff7a3a : 0xff9a40);
      r.ne = ne;
      const vis = this.fru.intersectsSphere(_sph.set(r.P, 16 * hs));
      // 선택 · 명령 표시는 화면 밖이어도 그린다 (선은 짧다)
      const isSel = sel.has(u.id), gp = this.hAt(u.x, u.z) + 0.55;
      if (u.side === 0 && !u.dead) {
        const SC = _c.set(isSel ? 0xe8f6ff : SIDE[0]); if (isSel) { ring(u.x, gp + 0.1, u.z, (u.flag ? 9 : 6.6) * hs * 0.8, SC.multiplyScalar(0.9)); ring(u.x, gp + 0.14, u.z, (u.flag ? 10.4 : 7.8) * hs * 0.8, _c.set(0xffe9a8).multiplyScalar(0.55)); }
        const draw = (c, col, pendF) => {
          let dx = c.tx, dz = c.tz; if (c.mode === "atk" && c.tgt >= 0 && R.U[c.tgt] && !R.U[c.tgt].dead && R.vis[c.tgt]) { dx = R.U[c.tgt].x; dz = R.U[c.tgt].z; } else if (c.mode === "atk" && c.tp >= 0) { dx = R.P[c.tp].x; dz = R.P[c.tp].z; }
          if (c.mode === "hold" || (c.mode !== "def" && Math.hypot(dx - u.x, dz - u.z) < 4)) return;
          let fx = u.x, fz = u.z; const pa = c.path || (pendF ? null : u.path); if (pa && pa.length && !pendF) { for (const w of pa) { dots(fx, fz, w[0], w[1], col, 3, 2.6); fx = w[0]; fz = w[1]; } }
          dots(fx, fz, dx, dz, col, 3, 2.6); ring(dx, this.hAt(dx, dz) + 0.7, dz, (c.mode === "atk" ? 3.6 : 2.6) * rs, _c.set(col[0] > 0.9 ? 0xffd25a : c.mode === "atk" ? 0xff7a50 : c.mode === "rep" ? 0xffc060 : c.mode === "def" ? 0x6fe6c8 : 0x4fd8ff).multiplyScalar(pendF ? 0.9 : 0.5));
        };
        const CC = { move: [0.18, 0.62, 0.78], atk: [0.82, 0.32, 0.2], def: [0.24, 0.72, 0.58], rep: [0.82, 0.62, 0.22], hold: [0, 0, 0] };
        if (pend[u.id]) draw(pend[u.id], [1, 0.82, 0.3], true); else if (u.mode !== "hold") draw(u, CC[u.mode] || CC.move, false);
        if (u.mode === "def" || (pend[u.id] && pend[u.id].mode === "def")) ring(u.mode === "def" ? u.x : pend[u.id].tx, gp + 0.05, u.mode === "def" ? u.z : pend[u.id].tz, 5.2 * hs * 0.8, _c.set(0x6fe6c8).multiplyScalar(0.35));
      }
      if (!vis || r.k < 0.02) continue;
      const Bc = HL[u.side][cl], len = CS.len * hs;
      if (Bc.n < (u.flag ? 1 : MAXF)) { _v.copy(r.rt).negate(); _m.makeBasis(_v, YAX, r.h); _q.setFromRotationMatrix(_m); _q.multiply(_q2.setFromAxisAngle(ZAX, r.bank)); _m.compose(r.P, _q, _s.setScalar(r.k * len)); for (const im of Bc.list) im.setMatrixAt(Bc.n, _m); Bc.n++; }
      glow(_v4.copy(r.P).addScaledVector(r.h, -len * 0.5), (u.flag ? 4.2 : 2.2) * hs * (0.75 + 0.35 * r.sp) * r.k, THR[u.side], 0.55);
      // 호위정
      const stt = r.atk > 0 ? 2 : u.sp > 1 ? 1 : 0, ew = r.fw; for (let i = 0; i < 3; i++) ew[i] += ((i === stt ? 1 : 0) - ew[i]) * Math.min(1, dt * 0.9);
      const Eb = HL[u.side].esc, es = (0.45 + CS.len * 0.035) * hs;
      for (let e = 0; e < NESC; e++) {
        const S = r.es[e]; if (e >= ne || !escOn) { S.on = 0; continue; }
        const lx = (FORM[0][e][0] * ew[0] + FORM[1][e][0] * ew[1] + FORM[2][e][0] * ew[2]) * es, ly = (FORM[0][e][1] * ew[0] + FORM[1][e][1] * ew[1] + FORM[2][e][1] * ew[2]) * es + Math.sin(this.t * 0.5 + u.id + e * 2) * 0.2, lz = (FORM[0][e][2] * ew[0] + FORM[1][e][2] * ew[1] + FORM[2][e][2] * ew[2]) * es;
        _v.copy(r.P).addScaledVector(r.rt, lx).addScaledVector(YAX, ly).addScaledVector(r.h, lz);
        if (!S.on) { S.p.copy(_v); S.v.set(0, 0, 0); S.on = 1; } else { _v2.subVectors(_v, S.p).multiplyScalar(10 * dt); S.v.add(_v2).multiplyScalar(Math.max(0, 1 - 6.3 * dt)); S.p.addScaledVector(S.v, dt); }
        if (Eb.n < MAXF * NESC) { _m.makeBasis(_v4.copy(r.rt).negate(), YAX, r.h); _q.setFromRotationMatrix(_m); _q.multiply(_q2.setFromAxisAngle(ZAX, r.bank)); _m.compose(S.p, _q, _s.setScalar(r.k * ESCL * hs)); for (const im of Eb.list) im.setMatrixAt(Eb.n, _m); Eb.n++; glow(_v4.copy(S.p).addScaledVector(r.h, -ESCL * hs * 0.5), 1.3 * hs * (0.75 + 0.35 * r.sp) * r.k, THR[u.side], 0.5); }
      }
      // 그림자 · 고도선 · 궤적
      const sc = _c.set(SIDE[u.side]);
      if (nsd < MAXF * 2) { _m.compose(_v4.set(u.x, gp, u.z), _q.identity(), _s.set(CS.len * 0.55 * hs * r.k * (1 + r.alt * 0.015), 1, CS.len * 0.55 * hs * r.k * (1 + r.alt * 0.015))); this.shadow.setMatrixAt(nsd++, _m); }
      ring(u.x, gp + 0.04, u.z, (u.flag ? 5.4 : 3.8) * hs * 0.8 * r.k, sc.multiplyScalar(0.3));
      seg(_v5.copy(r.P).addScaledVector(YAX, -1.2), _v4.set(u.x, gp, u.z), sc.r * 1.6, sc.g * 1.6, sc.b * 1.6);
      r.trT -= dt; if (r.trT <= 0) { r.trT = 0.14; if (r.sp > 0.25) { r.tr.unshift(r.P.clone()); if (r.tr.length > 12) r.tr.pop(); } else if (r.tr.length) r.tr.pop(); }
      { _c.set(SIDE[u.side]); let pv = r.P; for (let q = 0; q < r.tr.length; q++) { const fd = (1 - q / 12) * 0.5 * r.k; seg(pv, r.tr[q], _c.r * fd, _c.g * fd, _c.b * fd); pv = r.tr[q]; } }
      if (nh < MAXF * 2) { this.hpP.setXYZ(nh, r.P.x, r.P.y + CS.len * 0.4 * hs + 2.5, r.P.z); this.hpV.setXYZW(nh, Math.max(0, u.hp), u.side, u.flag ? 0.06 : 0.04, r.k); nh++; }
      // 포화: 겨눈 적에게 쏜다
      if (u.fg >= 0 && u.fgT > 0.2 && show && (r.fire -= dt) <= 0) { const e = R.U[u.fg], er = e && this.fr.get(e.id); r.fire = this.Q.fire * (0.5 + Math.random()) * (u.flag ? 0.7 : 1); if (e && !e.dead && er && er.k > 0.3 && r.P.distanceToSquared(cam) < 330 * 330) this._volleyR(u, r, e, er); }
    }
    // 번지는 고리
    for (let i = this.rrings.length - 1; i >= 0; i--) { const f = this.rrings[i]; if ((f.t += dt) >= f.T) { this.rrings.splice(i, 1); continue; } const k = f.t / f.T; ring(f.p.x, f.p.y + 0.3, f.p.z, f.r * (f.grow ? 0.2 + 0.8 * Math.sqrt(k) : 1), _c.set(f.col).multiplyScalar((1 - k) * (1 - k) * Math.min(1, k * 8))); }
    RG.count = nr; RG.instanceMatrix.needsUpdate = true; if (RG.instanceColor) RG.instanceColor.needsUpdate = true;
    lp.needsUpdate = true; lc.needsUpdate = true; this.line.geometry.setDrawRange(0, nl * 2);
    for (const h of HL) for (const B of [h.flag, h.cap, h.car, h.des, h.esc]) for (const im of B.list) { im.count = B.n; im.instanceMatrix.needsUpdate = true; }
    this.shadow.count = nsd; this.shadow.instanceMatrix.needsUpdate = true;
    this.hp.geometry.instanceCount = nh; this.hpP.needsUpdate = true; this.hpV.needsUpdate = true; this.hp.material.uniforms.uAsp.value = W / H;
    this._swarmR(dt, R); this._drawFx(dt, na);
  }
}
