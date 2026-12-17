// 함대전 지도(3D) — 전역 지도(TheaterMap) · 지역 전투 맵(RegionMap). 둘 다 평면 위의 3D 지형이다 (fleetwarui.js 가 쓴다)
//  · 전역 지도: 행성 하나의 영토 22~30곳을 평면(fleetwarcore.js 의 WORLD)에 펼쳐 놓은 지형. 영토는 경계선 · 주인 빛깔 · 안개로 구분하고(영토마다 지형 종류의 빛깔 · 바위), 진입 불가 영토는 줄무늬 · 험한 지형으로 막혀 있다
//    영토 번호 한 장(가장 가까운 자리)과 경계까지의 거리 한 장을 구워 두고, 영토별 상태(주인 · 안개 · 고름 · 진입 불가)는 작은 표 한 장으로 셰이더에 넘긴다 → 영토가 몇 개든 그리는 호출은 그대로. 상태가 바뀔 때는 0.6초에 걸쳐 서서히 바뀐다 — 번쩍임 없음
//    시점: 끌기 = 옮기기(손가락을 따라 붙는다 · 놓으면 짧은 관성) · 휠/핀치 = 손가락(커서) 쪽으로 확대 · 프리셋(전체 · 근접) · 영토 더블 탭 = 그 영토로 맞추기. 돌리기 없음
//    진입(dive): 고른 영토로 빠르게 파고든다(약 0.9초) · 복귀(riseFrom): 그 영토에서 물러나며 넓어진다
//  · 지역 전투 맵(RegionMap): 영토 하나를 아주 넓은 평면 + 3D 지형으로 보여 준다(fleetwarcore.js 의 T.rb). 시점은 함장의 지휘 시점(끌기 · 휠/핀치 · 프리셋 · 오른쪽 끌기로 돌리기)
//    지형: 영토 시드 · 지형 종류로 모양이 정해진 높이 지도(산 · 계곡 · 고원) 한 장 위에 V2.11 식 육각 타일 모자이크를 깐다(타일마다 고도 · 종류 빛깔, 모서리는 세 타일 평균, 그림자 · 골짜기 어둠 · 잔 질감 · 타일 가장자리선, 윤곽 밖은 비고 가장자리는 아래로 흐려진다). 품질에 따라 타일 크기가 달라 정점 수에 상한이 있다
//  · 함대: 주력함(기함은 거대한 전함) · 순양함 · 항모 · 구축함 + 호위정 + 드론 편대. 지형 위 일정 고도를 떠서 난다 — 방향 · 기울기 · 대형이 서서히 바뀐다. 함선은 우주함선(진영마다 색 · 실루엣이 다르다: 아군 흰 은빛 + 청록 · 적 흑철 + 붉은빛)
//    움직임: 교전 중에는 좌우로 선회·회피하며 움직이고 · 돌격하면 분사가 길어지며 가속한다. 맞으면 함체가 잠깐 흔들리고 · 격침되면 불붙은 채 비틀거리며 떨어지다 연쇄 폭발 · 파편이 흩어진다
//  · 포화: 같은 곳에 양쪽이 있으면 주포 레이저(굵은 빛줄기가 표적을 따라 훑는다 · 서로 엇갈린다) · 속사 예광탄 · 표적을 따라가는 미사일 · 폭발(빛 덩이 + 불티 + 연기 + 번지는 고리)이 오간다. 모두 한 번 그리고 사그라진다 — 화면 전체 섬광·점멸·반복 · 화면 흔들림 없음
//    교전 지점에는 국소적인 연기 · 불꽃이 피어오르고, 증원은 함대 전이(둘레의 광점이 모여들어 길게 늘어난 함선이 나타난다)로 들어온다
//  · 카메라: 큰 폭발 쪽으로 아주 천천히(0.6초 넘게 서서히) 시선이 조금 기울었다 돌아온다 · 숨쉬듯 아주 느린 떠돎. 진동 · 화면 전체 흔들림은 없다
//  · 배경: 성운(셰이더로 한 번 구워 둔 무늬) · 별 · 먼 행성
//  · 품질(낮음 · 보통 · 높음): 드론 수 · 격자 · 별 · 불티 수 · 포화 빈도 · 파편 수가 달라진다. 따로 캔버스를 만들지 않는다: 게임 렌더러로 이 장면을 그린다 (main.js → ui.fwFrame)
import * as THREE from "../vendor/three.module.min.js";
import * as FW from "./fleetwarcore.js";
import { planetTexture } from "./fleetwarholo.js";
import { toonMat } from "./toon.js";

const V3 = THREE.Vector3, PI = Math.PI;
const QN = {
  low: { fxm: 0.5, drones: 8, stars: 900, spr: 640, neb: 1024, shots: 280, fire: 2.0, dec: 0.45, esc: 2, tg: [128, 82], rg: [112, 84], hx: [7, 14], det: 0, rock: 380, deb: 36, trail: 0.4, idw: [320, 206] },
  med: { fxm: 0.8, drones: 16, stars: 1900, spr: 1100, neb: 2048, shots: 440, fire: 1.2, dec: 0.8, esc: 3, tg: [196, 126], rg: [188, 140], hx: [5.6, 10.5], det: 1, rock: 800, deb: 70, trail: 0.75, idw: [512, 330] },
  high: { fxm: 1, drones: 26, stars: 3400, spr: 1700, neb: 2048, shots: 620, fire: 0.9, dec: 1, esc: 4, tg: [260, 168], rg: [256, 190], hx: [4.8, 8.4], det: 1, rock: 1300, deb: 110, trail: 1, idw: [640, 412] },
};
const SIDE = [0x4fd8ff, 0xff5a40], THR = [0x66ccff, 0xff8040], OWNC = [0xff5a40, 0xffc860, 0x4fd8ff];
const NS = 32, MAXF = 20, NSQ = 32, NESC = 4, NSHIP = MAXF * 2 * (1 + NESC);
// 함급: flag 기함(거대 전함) · cap 순양함 · car 항모 · des 구축함 — len 길이(월드) · turn 선회(rad/초) · bank 기울기 · w 사격 비중 [레이저, 속사, 미사일, 드론] · alt 비행 고도
const CLK = ["cap", "car", "des"];
const CLS = { flag: { len: 15, turn: 0.7, bank: 0.5, alt: 7.2, w: [0.34, 0.2, 0.36, 0.1] }, cap: { len: 7.4, turn: 1.1, bank: 0.7, alt: 5.8, w: [0.34, 0.26, 0.24, 0.16] },
  car: { len: 10, turn: 0.75, bank: 0.35, alt: 6.2, w: [0.1, 0.18, 0.14, 0.58] }, des: { len: 5.2, turn: 2.0, bank: 1.5, alt: 5.2, w: [0.12, 0.46, 0.3, 0.12] } };
const ESCL = 2.9;
// 호위정 대형(함선 기준 로컬: x 옆 · y 높이 · z 앞): 정지 = 뒤로 늘어선 쐐기 · 이동 = 한 줄 종대 · 교전 = 넓게 벌어진 산개. 대형이 바뀔 때는 서서히 옮겨 간다
const FORM = [
  [[-10, 0.8, -7], [10, 0.8, -7], [-17, 0.3, -13], [17, 0.3, -13]],
  [[-5, 0.4, -12], [5, 0.4, -12], [-5, 0.4, -22], [5, 0.4, -22]],
  [[-19, 1.2, 4], [19, 1.2, 4], [-12, -0.4, 14], [12, -0.4, 14]],
];
const _q2 = new THREE.Quaternion(), _v = new V3(), _v2 = new V3(), _v3 = new V3(), _v4 = new V3(), _v5 = new V3(), _v6 = new V3(), _q = new THREE.Quaternion(), _s = new V3(), _m = new THREE.Matrix4(), _c = new THREE.Color(), _e = new THREE.Euler(0, 0, 0, "YXZ");
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0), _sph = new THREE.Sphere(), YAX = new V3(0, 1, 0), ZAX = new V3(0, 0, 1);
const ease = (k) => (k < 0 ? 0 : k > 1 ? 1 : k * k * (3 - 2 * k));
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const wrapPI = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const hsh = (a, b) => { let n = Math.imul(a, 374761393) ^ Math.imul(b, 668265263); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
const add = (o) => Object.assign(o, { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
// 행성마다 다른 모습: sunC 햇빛 · sky·gnd 하늘·바닥 둘레 빛 · haze 안개 빛 · n1·n2 성운 · atm 먼 행성의 대기 빛[r, g, b, 세기]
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
const SPR_VS = `attribute vec3 iPos; attribute vec4 iCol; attribute float iSz; varying vec2 vU; varying vec4 vC;
  void main(){ vU = position.xy * 2.0; vC = iCol; vec4 mv = viewMatrix * vec4(iPos, 1.0); mv.xy += position.xy * iSz; gl_Position = projectionMatrix * mv; }`;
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
// ── 지형(육각 타일) 빛깔: V2.11 의 모습 ── lo·hi 낮은 곳 → 높은 곳 바탕색 · rock 바위 · hz 골안개 · fog 먼 안개 · tsun 지형 해(낮고 비스듬해서 그림자가 길다)
const TL = [
  { lo: 0x3d3833, hi: 0xa89d8c, rock: 0x6a6259, hz: 0x6a5a4c, fog: 0x0c0a10, tsun: [-0.62, 0.42, -0.45] },
  { lo: 0x8a4a14, hi: 0xf0cf84, rock: 0x8a7350, hz: 0xd89a40, fog: 0x1a1006, tsun: [-0.6, 0.45, -0.4] },
  { lo: 0x143f86, hi: 0xd4e6fa, rock: 0x8f959c, hz: 0x5a94e0, fog: 0x050a18, tsun: [-0.58, 0.46, -0.42] },
  { lo: 0x5e2410, hi: 0xdc8a56, rock: 0x7a3c24, hz: 0xc8703c, fog: 0x140806, tsun: [-0.62, 0.4, -0.42] },
  { lo: 0x7a4426, hi: 0xf0dcb6, rock: 0x8a8378, hz: 0xd0a070, fog: 0x100a08, tsun: [-0.6, 0.44, -0.4] },
  { lo: 0x6a5a3c, hi: 0xf2e4ba, rock: 0xcfd6dc, hz: 0xc8b480, fog: 0x0c0a08, tsun: [-0.6, 0.42, -0.42] },
  { lo: 0x0e2278, hi: 0x86b8ff, rock: 0xa8d4ea, hz: 0x3a68e0, fog: 0x04061a, tsun: [-0.58, 0.44, -0.44] },
];
const rgbOf = (h) => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
TL.forEach((t, i) => { Object.assign(LOOKS[i], t); t.loC = rgbOf(t.lo); t.hiC = rgbOf(t.hi); t.rockC = rgbOf(t.rock); LOOKS[i].loC = t.loC; LOOKS[i].hiC = t.hiC; LOOKS[i].rockC = t.rockC; LOOKS[i].tsunV = new V3(...t.tsun).normalize(); });
// 타일 지형 종류: [빛깔, 섞는 양, 빛나는 빛깔, 빛나는 세기, 거칠기]
const TC = {
  open: [0, 0, 0, 0, 0.14], lane: [0x1f86b0, 0.5, 0x2fc0ff, 0.2, 0.03], glare: [0xf6e8b4, 0.62, 0xffe6a0, 0.12, 0.1], heat: [0x3a130c, 0.78, 0xff5a14, 1.0, 0.2],
  shade: [0x10152c, 0.72, 0, 0, 0.12], acid: [0x8a9c20, 0.66, 0xa8e020, 0.34, 0.1], cloud: [0xe6e9f2, 0.6, 0, 0, 0.26], relay: [0x2aa58a, 0.5, 0x40ffc8, 0.16, 0.06],
  dust: [0xdca468, 0.55, 0, 0, 0.24], storm: [0x80452a, 0.58, 0, 0, 0.3], magnet: [0x6248c8, 0.5, 0x8060ff, 0.2, 0.1], debris: [0xa59c88, 0.5, 0, 0, 0.34],
  mine: [0x5c1c2a, 0.5, 0xff3030, 0.14, 0.1], ice: [0xd4f0ff, 0.72, 0x80d0ff, 0.08, 0.42], well: [0x0e0824, 0.84, 0x7040ff, 0.5, 0.08], dock: [0x2a9a56, 0.6, 0x40ff80, 0.35, 0], rock: [-1, 0.92, 0, 0, 0.7],
};
for (const T of Object.values(TC)) { T._c = rgbOf(Math.max(0, T[0])); const e = rgbOf(T[2]); T._e = e.map((v) => v * T[3] * 2.2); }
// 진입 불가 영토 · 이름 없는 종류 → 타일 종류
const TKMAP = { ice: "ice", crater: "rock", rad: "acid", storm: "storm", lava: "heat", hq: "dock", "": "open" };
// ── 질감: 이어 붙는 잡음 한 장 (R 밝기 · G,B 법선 기울기 · A 가는 결) ──
let DET = null;
function detailTex() {
  if (DET) return DET;
  const S = 256, d = new Uint8Array(S * S * 4), H = new Float32Array(S * S), F = new Float32Array(S * S);
  const vnp = (x, y, per, s) => { const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy), w = (i) => ((i % per) + per) % per, a = hsh(w(xi) + s * 131, w(yi)), b = hsh(w(xi + 1) + s * 131, w(yi)), c = hsh(w(xi) + s * 131, w(yi + 1)), e = hsh(w(xi + 1) + s * 131, w(yi + 1)); return a + (b - a) * ux + (c - a) * uy + (a - b - c + e) * ux * uy; };
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    let a = 0, amp = 0.5, per = 4, r = 0, ra = 0;
    for (let o = 0; o < 6; o++) { const n = vnp((x / S) * per, (y / S) * per, per, o + 1); a += amp * n; if (o > 0 && o < 4) { r += amp * Math.abs(n * 2 - 1); ra += amp; } amp *= 0.5; per *= 2; }
    H[y * S + x] = a; F[y * S + x] = Math.min(1, (r / ra) * 2.2);   // F: 0 = 금(갈라진 틈) · 1 = 판
  }
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const o = (y * S + x) * 4, hL = H[y * S + ((x + S - 1) % S)], hR = H[y * S + ((x + 1) % S)], hU = H[((y + S - 1) % S) * S + x], hD = H[((y + 1) % S) * S + x];
    d[o] = Math.max(0, Math.min(255, H[y * S + x] * 255)); d[o + 1] = Math.max(0, Math.min(255, 128 + (hL - hR) * 1100)); d[o + 2] = Math.max(0, Math.min(255, 128 + (hU - hD) * 1100)); d[o + 3] = F[y * S + x] * 255;
  }
  const t = new THREE.DataTexture(d, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return (DET = t);
}
const dispose = (root) => root.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) { for (const u of Object.values(o.material.uniforms || {})) if (u.value && u.value.isTexture && u.value !== DET) u.value.dispose(); o.material.dispose(); } });

// ══════════════════════════════════════════════════════════════════════════
//  FleetBase — 두 지도가 함께 쓰는 것: 배경 · 장식 · 함선 · 드론 · 포화 · 폭발 · 격침 잔해 · 파편 · 평면 카메라
//  월드는 평면(y = 위): 지면 높이는 하위 클래스의 hAt(x, z). 함선 하나 = 기록 r(this.fr) + 유닛 모양의 객체 u { id side flag x z yaw sp yr hp dead fg fgT mode eng }
// ══════════════════════════════════════════════════════════════════════════
class FleetBase {
  // renderer = 게임 렌더러(성운을 한 번 굽는 데 쓴다) · q = "low" | "med" | "high"
  constructor(renderer, q = "med") {
    this.r = renderer; this.q = QN[q] ? q : "med"; const Q = (this.Q = QN[this.q]);
    const sc = (this.scene = new THREE.Scene());
    sc.background = new THREE.Color(0x02040a);
    this.camera = new THREE.PerspectiveCamera(38, 2, 2, 9000);
    // 시점: (cx, cz) 를 보는 카메라(방위 yaw · 기울기 pitch · 거리 d). g = 가려는 곳
    this.cx = 0; this.cz = 0; this.yaw = 0; this.pitch = 0.9; this.d = 500; this.g = { cx: 0, cz: 0, yaw: 0, pitch: 0.9, d: 500 };
    this.vx = 0; this.vz = 0; this.dragging = false; this._ls = 0; this.followId = -1; this.intro = 0; this.dv = null; this.ck = null; this.ckT = 0;
    this.fru = new THREE.Frustum(); this.t = 0; this.zs = 1; this.farD = 400; this.fireD = 420; this.spRef = 8; this.hAlt = 0.6;
    this.rect = { x: 0, y: 0, w: 1, h: 1 }; this.W = 1; this.H = 1; this.fr = new Map(); this.T = null; this.WW = 420; this.WD = 270; this.cn = { r: 0, l: 0, a: 0, s: 0, h: 0 };
    this.sunV = new V3(-0.45, 0.62, 0.64).normalize(); this.pMin = 0.4; this.pMax = 1.35; this.dMin = 60; this.dMax = 500; this.hg = null; this.gs = null; this.terrM = null; this.bgM = null;
    this.sun = new THREE.DirectionalLight(0xffffff, 2.8); sc.add(this.sun); sc.add(this.sun.target); this.hemi = new THREE.HemisphereLight(0xbfd4ff, 0x30384c, 1.2); sc.add(this.hemi);
    // 선체 재질: 금속(가짜 하늘 반사 · 매끈한 음영 · 림) · 발광(늘 같은 밝기)
    this.mats = {
      hull: toonMat({ color: 0xffffff, vertexColors: true, spec: 0.7, shine: 70, rim: 0.55, rimEdge: 0.5, metal: true, env: 0.85, soft: 0.7, sheen: 0.35, side: THREE.DoubleSide }),
      glow: new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true, fog: false }),
    };
    this.wrecks = []; this.deb = []; this.later = []; this.wq = {}; this.fxRings = [];
    this._sky(); this._decor(); this._ships(); this._drones(); this._fx();
  }
  // 지면 높이 (격자 바이리니어): this.hg / this.gs 는 _terrain 이 채운다
  hAt(x, z) {
    const g = this.gs, hg = this.hg; if (!hg) return 0; const { nx, nz, cw, cd, n1 } = g;
    const fx = clamp((x + this.WW / 2) / cw, 0, nx - 1e-4), fz = clamp((z + this.WD / 2) / cd, 0, nz - 1e-4), ix = Math.floor(fx), iz = Math.floor(fz), ax = fx - ix, az = fz - iz, i = iz * n1 + ix;
    return hg[i] * (1 - ax) * (1 - az) + hg[i + 1] * ax * (1 - az) + hg[i + n1] * (1 - ax) * az + hg[i + n1 + 1] * ax * az;
  }
  // 지형 = 육각 타일 모자이크(V2.11 의 모습): 높이 지도 한 장(hAt 용)을 먼저 굽고, 그 위에 육각 타일을 깔아 면을 만든다.
  //  타일마다 높이 · 빛깔 · 빛나는 빛깔 · 거칠기가 하나씩, 모서리는 맞닿은 세 타일의 평균이라 면이 부드럽게 이어진다. 가장자리(윤곽 밖)는 아래로 흐려지는 옆면.
  //  o = { W, D, nx, nz, hf(x, z) → 높이, hex 타일 폭, mask(x, z) → 윤곽 안인가, zone(x, z) → 구역 번호(없으면 0), tile(t) → t.r g b er eg eb ro 를 채운다, uniforms, fs }
  _terrain(o) {
    const { W, D, nx, nz } = o, n1 = nx + 1, n2 = nz + 1, cw = W / nx, cd = D / nz, hg = (this.hg = new Float32Array(n1 * n2));
    this.gs = { nx, nz, cw, cd, n1 }; this.WW = W; this.WD = D;
    for (let iz = 0; iz < n2; iz++) for (let ix = 0; ix < n1; ix++) hg[iz * n1 + ix] = o.hf(-W / 2 + ix * cw, -D / 2 + iz * cd);
    const L = this.L, s = o.hex, Rr = s / Math.sqrt(3), rz = 1.5 * Rr, f = s / 1.73, cols = Math.ceil(W / s) + 2, rows = Math.ceil(D / rz) + 2, NT = cols * rows, xo = -((cols - 1) + 0.5) * s / 2, zo = -(rows - 1) * rz / 2;
    const tx = new Float32Array(NT), tz = new Float32Array(NT), H = new Float32Array(NT), ok = new Uint8Array(NT), zid = new Int16Array(NT).fill(-1), nbA = new Float32Array(NT), bd = new Int16Array(NT).fill(-1);
    const TR = new Float32Array(NT * 3), TE = new Float32Array(NT * 3), RO = new Float32Array(NT), DR = [1, 0, -1, -1, 0, 1], DCE = [0, 1, 0, -1, -1, -1], DCO = [1, 1, 1, 0, -1, 0];
    const nb = (i, k) => { const c = i % cols, r = (i / cols) | 0, C = c + ((r & 1) ? DCO[k] : DCE[k]), Rw = r + DR[k]; if (C < 0 || Rw < 0 || C >= cols || Rw >= rows) return -1; const j = Rw * cols + C; return ok[j] ? j : -1; };
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const i = r * cols + c, x = xo + (c + (r & 1) * 0.5) * s, z = zo + r * rz; tx[i] = x; tz[i] = z; if (o.mask(x, z)) { ok[i] = 1; H[i] = this.hAt(x, z); zid[i] = o.zone ? o.zone(x, z) : 0; } }
    const t = { x: 0, z: 0, h: 0, sl: 0, zone: 0, i: 0, r: 0, g: 0, b: 0, er: 0, eg: 0, eb: 0, ro: 0 }, q = [];
    for (let i = 0; i < NT; i++) {
      if (!ok[i]) continue; let sa = H[i], c = 1, border = 0;
      for (let k = 0; k < 6; k++) { const j = nb(i, k); if (j >= 0) { sa += H[j]; c++; if (zid[j] !== zid[i]) border = 1; } else border = 1; }
      nbA[i] = sa / c; if (border) { bd[i] = 0; q.push(i); }
      const hx = (this.hAt(tx[i] + s * 0.5, tz[i]) - this.hAt(tx[i] - s * 0.5, tz[i])) / s, hz2 = (this.hAt(tx[i], tz[i] + s * 0.5) - this.hAt(tx[i], tz[i] - s * 0.5)) / s;
      Object.assign(t, { x: tx[i], z: tz[i], h: H[i], sl: Math.hypot(hx, hz2), zone: zid[i], i }); o.tile(t);
      TR[i * 3] = t.r; TR[i * 3 + 1] = t.g; TR[i * 3 + 2] = t.b; TE[i * 3] = t.er; TE[i * 3 + 1] = t.eg; TE[i * 3 + 2] = t.eb; RO[i] = t.ro;
    }
    for (let h = 0; h < q.length; h++) for (let k = 0; k < 6; k++) { const j = nb(q[h], k); if (j >= 0 && bd[j] < 0) { bd[j] = Math.min(30, bd[q[h]] + 1); q.push(j); } }
    const sun = L.tsunV, sh = Math.hypot(sun.x, sun.z), sx = sun.x / sh, sz = sun.z / sh, slope = sun.y / sh, KEYS = ["y", "r", "g", "b", "er", "eg", "eb", "ro", "av"];
    const mk = () => ({ x: 0, y: 0, z: 0, r: 0, g: 0, b: 0, er: 0, eg: 0, eb: 0, ro: 0, av: 0, e: 0, sh: 1 }), K = Array.from({ length: 6 }, mk), C = mk();
    // 모서리: 맞닿은 세 타일의 평균(고도 · 빛깔 · 빛 · 거칠기 · 골짜기 그늘)
    const corner = (i, k, out) => {
      const a = k * PI / 3, ids = [i], j0 = nb(i, (k + 5) % 6), j1 = nb(i, k); if (j0 >= 0) ids.push(j0); if (j1 >= 0) ids.push(j1);
      out.x = tx[i] + Math.sin(a) * Rr; out.z = tz[i] + Math.cos(a) * Rr; for (const q2 of KEYS) out[q2] = 0; out.e = 1;
      for (const j of ids) { const w2 = 1 / ids.length; out.y += H[j] * w2; out.r += TR[j * 3] * w2; out.g += TR[j * 3 + 1] * w2; out.b += TR[j * 3 + 2] * w2; out.er += TE[j * 3] * w2; out.eg += TE[j * 3 + 1] * w2; out.eb += TE[j * 3 + 2] * w2; out.ro += RO[j] * w2; out.av += nbA[j] * w2; }
      return out;
    };
    const shade = (v) => { let m = 0; for (let tt = 0.7 * f; tt < 12 * f; tt += 0.75 * f) { const qx = v.x + sx * tt, qz = v.z + sz * tt; if (Math.abs(qx) > W / 2 || Math.abs(qz) > D / 2) break; const d = (this.hAt(qx, qz) - (v.y + slope * tt + 0.12 * f)) / (0.5 * f + 0.1 * tt); if (d > m) m = d; } return 1 - 0.78 * Math.min(1, m); };
    let nTile = 0; for (let i = 0; i < NT; i++) nTile += ok[i];
    const nv = nTile * 18, P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), Cc = new Float32Array(nv * 3), Em = new Float32Array(nv * 3), Dv = new Float32Array(nv * 4), Tv = new Float32Array(nv * 4), Zv = new Float32Array(nv * 3);
    const acc = new Map(), skP = [], skC = [], hzc = new THREE.Color(L.hz), fc = new THREE.Color(L.fog), dep = 8 * f; let w = 0;
    const put = (v, e, i, k, nj) => {
      P[w * 3] = v.x; P[w * 3 + 1] = v.y; P[w * 3 + 2] = v.z; Cc[w * 3] = v.r; Cc[w * 3 + 1] = v.g; Cc[w * 3 + 2] = v.b; Em[w * 3] = v.er; Em[w * 3 + 1] = v.eg; Em[w * 3 + 2] = v.eb;
      Dv[w * 4] = e; Dv[w * 4 + 1] = v.sh; Dv[w * 4 + 2] = Math.max(0.5, Math.min(1.15, 1 - 0.34 * (v.av - v.y) / f)); Dv[w * 4 + 3] = v.ro;
      const dx = nj >= 0 ? tx[nj] - tx[i] : s * Math.sin(k * PI / 3 + PI / 6), dz = nj >= 0 ? tz[nj] - tz[i] : s * Math.cos(k * PI / 3 + PI / 6);
      Tv[w * 4] = tx[i]; Tv[w * 4 + 1] = tz[i]; Tv[w * 4 + 2] = dx; Tv[w * 4 + 3] = dz; Zv[w * 3] = zid[i]; Zv[w * 3 + 1] = nj >= 0 ? zid[nj] : -1; Zv[w * 3 + 2] = bd[i]; w++;
    };
    for (let i = 0; i < NT; i++) {
      if (!ok[i]) continue; const E = i * 3;
      Object.assign(C, { x: tx[i], y: H[i], z: tz[i], r: TR[E], g: TR[E + 1], b: TR[E + 2], er: TE[E], eg: TE[E + 1], eb: TE[E + 2], ro: RO[i], av: nbA[i], e: 0 }); C.sh = shade(C);
      for (let k = 0; k < 6; k++) { corner(i, k, K[k]); K[k].sh = shade(K[k]); }
      for (let k = 0; k < 6; k++) {
        const A = K[k], B = K[(k + 1) % 6], nj = nb(i, k); put(C, 0, i, k, nj); put(A, 1, i, k, nj); put(B, 1, i, k, nj);
        if (nj < 0) { const top = [hzc.r * 0.35 + fc.r, hzc.g * 0.35 + fc.g, hzc.b * 0.35 + fc.b, 0.85], bot = [hzc.r * 0.3, hzc.g * 0.3, hzc.b * 0.3, 0]; skP.push(A.x, A.y, A.z, B.x, B.y, B.z, B.x, B.y - dep, B.z, A.x, A.y, A.z, B.x, B.y - dep, B.z, A.x, A.y - dep, A.z); skC.push(...top, ...top, ...bot, ...top, ...bot, ...bot); }
      }
    }
    // 법선: 면 법선을 같은 자리끼리 모아 고르게 하고, 면 법선을 조금 섞어 각을 살린다
    const fn = new Float32Array(nv * 3), key = (x, z) => Math.round(x * 40) * 100003 + Math.round(z * 40);
    for (let tI = 0; tI < nv; tI += 3) {
      const ax = P[tI * 3], ay = P[tI * 3 + 1], az = P[tI * 3 + 2], ux = P[tI * 3 + 3] - ax, uy = P[tI * 3 + 4] - ay, uz = P[tI * 3 + 5] - az, vx = P[tI * 3 + 6] - ax, vy = P[tI * 3 + 7] - ay, vz = P[tI * 3 + 8] - az;
      let nx2 = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz2 = ux * vy - uy * vx; if (ny < 0) { nx2 = -nx2; ny = -ny; nz2 = -nz2; } const l = Math.hypot(nx2, ny, nz2) || 1;
      for (let k = 0; k < 3; k++) { const qq = tI + k, kk = key(P[qq * 3], P[qq * 3 + 2]); let a2 = acc.get(kk); if (!a2) acc.set(kk, (a2 = [0, 0, 0])); a2[0] += nx2 / l; a2[1] += ny / l; a2[2] += nz2 / l; fn[qq * 3] = nx2 / l; fn[qq * 3 + 1] = ny / l; fn[qq * 3 + 2] = nz2 / l; }
    }
    for (let qq = 0; qq < nv; qq++) {
      const a2 = acc.get(key(P[qq * 3], P[qq * 3 + 2])), l = Math.hypot(a2[0], a2[1], a2[2]) || 1; const x = a2[0] / l * 0.62 + fn[qq * 3] * 0.38, y = a2[1] / l * 0.62 + fn[qq * 3 + 1] * 0.38, z = a2[2] / l * 0.62 + fn[qq * 3 + 2] * 0.38, m = Math.hypot(x, y, z) || 1;
      N[qq * 3] = x / m; N[qq * 3 + 1] = y / m; N[qq * 3 + 2] = z / m;
    }
    const g = new THREE.BufferGeometry(), B = (a2, n) => new THREE.BufferAttribute(a2, n);
    g.setAttribute("position", B(P, 3)); g.setAttribute("normal", B(N, 3)); g.setAttribute("color", B(Cc, 3)); g.setAttribute("aEm", B(Em, 3)); g.setAttribute("aD", B(Dv, 4)); g.setAttribute("aT", B(Tv, 4)); g.setAttribute("aZ", B(Zv, 3));
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: o.uniforms, vertexShader: HEX_VS, fragmentShader: o.fs, vertexColors: true, side: THREE.DoubleSide, fog: false, extensions: { derivatives: true }, defines: this.Q.det ? { DETAIL: "" } : {} }));
    m.frustumCulled = false; this.scene.add(m);
    const sg = new THREE.BufferGeometry(); sg.setAttribute("position", new THREE.Float32BufferAttribute(skP, 3)); sg.setAttribute("aC", new THREE.Float32BufferAttribute(skC, 4));
    const sm2 = new THREE.Mesh(sg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, vertexShader: SKIRT_VS, fragmentShader: SKIRT_FS })); sm2.frustumCulled = false; sm2.renderOrder = 1; this.scene.add(sm2); this.skM = sm2;
    this.hexN = nTile; this.hexS = s; return m;
  }
  // 지형 셰이더 공통 값 (행성 빛깔 · 해 · 안개). fogD = 먼 안개의 짙기
  _hexU(L, fogD, f) {
    const hz = new THREE.Color(L.hz), fg = new THREE.Color(L.fog);
    return { uDet: { value: this.Q.det ? detailTex() : null }, uSun: { value: L.tsunV }, uSunC: { value: new THREE.Color(L.sunC) }, uSky: { value: new THREE.Color(L.sky) }, uGnd: { value: new THREE.Color(L.gnd) }, uHaze: { value: new THREE.Vector4(hz.r, hz.g, hz.b, 0.6 * f) },
      uFogC: { value: new THREE.Vector4(fg.r, fg.g, fg.b, fogD) }, uRock: { value: new THREE.Color(L.rock) }, uHf: { value: f }, uDs: { value: 0.19 / f } };
  }
  // 멀리 보이는 행성
  _bgPlanet(p, x, y, z, sc) {
    const L = LOOKS[p], tex = planetTexture(p, 512), atm = new THREE.Vector4(...L.atm);
    this.bgM = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), new THREE.ShaderMaterial({ uniforms: { uMap: { value: tex }, uSun: { value: this.sunV.clone() }, uAtm: { value: atm } }, vertexShader: "varying vec3 vN; varying vec3 vW; varying vec2 vU; void main(){ vU = uv; vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }", fragmentShader: BG_FS, fog: false, depthWrite: false }));
    this.bgM.scale.setScalar(sc); this.bgM.position.set(x, y, z); this.bgM.frustumCulled = false; this.bgM.renderOrder = -8; this.scene.add(this.bgM);
  }
  _unterr() {
    for (const m of [this.terrM, this.bgM, this.skM]) if (m) { this.scene.remove(m); m.geometry.dispose(); for (const u of Object.values(m.material.uniforms || {})) if (u.value && u.value.isTexture && u.value !== DET) u.value.dispose(); m.material.dispose(); }
    this.terrM = this.bgM = this.skM = null; this.hg = null; this._decorClear();
  }
  // ── 배경: 성운 · 별 ──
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
  // 이 행성 빛깔의 성운 · 햇빛 · 둘레 빛으로 맞춘다
  _look(p, seed) {
    const L = (this.L = LOOKS[p]), NU = this.nebMat.uniforms; NU.c1.value.set(L.n1); NU.c2.value.set(L.n2); NU.seed.value = 3.7 + p * 5.3 + seed;
    const r = this.r, old = r.getRenderTarget(), qs = new THREE.Scene(), qm = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.nebMat); qm.frustumCulled = false; qs.add(qm);
    r.setRenderTarget(this.nebRT); r.render(qs, this.camera); r.setRenderTarget(old); qm.geometry.dispose();
    this.sky.material.uniforms.sunDir.value.copy(this.sunV); this.sky.material.uniforms.sunC.value.set(L.sunC);
    this.sun.color.set(L.sunC); this.sun.position.copy(this.sunV).multiplyScalar(300); this.sun.target.position.set(0, 0, 0); this.hemi.color.set(L.sky).lerp(_c.set(0xffffff), 0.35); this.hemi.groundColor.set(L.gnd).lerp(_c.set(L.haze), 0.35);
  }
  // 장식: 바위 · 얼음 기둥 · 기뢰 · 정거장 · 중계 위성
  _decor() {
    const sc = this.scene, inst = (geo, mat, n, ro = 0) => { const im = new THREE.InstancedMesh(geo, mat, n); im.count = 0; im.frustumCulled = false; im.renderOrder = ro; sc.add(im); return im; };
    const rg = new THREE.IcosahedronGeometry(1, 0); rg.scale(1, 0.8, 0.88);
    this.rock = inst(rg, toonMat({ color: 0xffffff, flat: true, rim: 0.35, rimEdge: 0.5, soft: 0.5 }), 1500);
    const cg = new THREE.ConeGeometry(0.34, 1, 5); cg.translate(0, 0.5, 0);
    this.spire = inst(cg, toonMat({ color: 0xffffff, flat: true, spec: 0.6, shine: 60, rim: 0.7, rimEdge: 0.45, soft: 0.5, emissive: 0x16324a }), 500);
    const sp = []; for (let k = 0; k < 6; k++) { const s = new THREE.ConeGeometry(0.035, 0.2, 4); s.translate(0, 0.2, 0); s.applyMatrix4(_m.makeRotationFromEuler(_e.set([0, PI, PI / 2, -PI / 2, 0, 0][k], 0, [0, 0, 0, 0, PI / 2, -PI / 2][k]))); sp.push(s); }
    this.mineM = inst(mergeGeo([new THREE.IcosahedronGeometry(0.13, 1), ...sp]), toonMat({ color: 0x4a2a30, emissive: 0x7a1a20, spec: 0.5, rim: 0.5 }), 200);
    const d1 = new THREE.TorusGeometry(0.62, 0.07, 8, 28); d1.rotateX(PI / 2); const d2 = new THREE.CylinderGeometry(0.16, 0.16, 0.7, 10), d3 = new THREE.BoxGeometry(1.24, 0.05, 0.1), d4 = new THREE.BoxGeometry(0.1, 0.05, 1.24), d5 = new THREE.TorusGeometry(0.3, 0.035, 6, 20); d5.rotateX(PI / 2); d5.translate(0, 0.3, 0);
    const d6 = new THREE.BoxGeometry(0.5, 0.02, 0.9); d6.translate(1.0, 0, 0); const d7 = d6.clone(); d7.translate(-2.0, 0, 0);
    this.dockM = inst(mergeGeo([d1, d2, d3, d4, d5, d6, d7], [0xc8d8d0, 0x9fb8b0, 0x8fa8a0, 0x8fa8a0, 0x60ffa0, 0x2a4a8a, 0x2a4a8a]), toonMat({ color: 0xffffff, vertexColors: true, emissive: 0x0c2a18, spec: 0.6, rim: 0.5, soft: 0.5 }), 4);
    const s1 = new THREE.BoxGeometry(0.2, 0.2, 0.3), s2 = new THREE.BoxGeometry(0.9, 0.02, 0.22), s3 = new THREE.ConeGeometry(0.16, 0.14, 12, 1, true); s3.rotateX(PI); s3.translate(0, 0.2, 0); const s4 = new THREE.CylinderGeometry(0.012, 0.012, 0.3, 4); s4.translate(0, 0.28, 0);
    this.relayM = inst(mergeGeo([s1, s2, s3, s4], [0xc8ccd4, 0x2a4a9a, 0xe8ecf0, 0x9098a0]), toonMat({ color: 0xffffff, vertexColors: true, emissive: 0x08241c, spec: 0.7, rim: 0.5, soft: 0.5, side: THREE.DoubleSide }), 200);
  }
  _decorClear() { for (const im of [this.rock, this.spire, this.mineM, this.relayM, this.dockM]) { im.count = 0; im.instanceMatrix.needsUpdate = true; } }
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
    this.hull = [0, 1].map((s) => ({ flag: mk("flag", s, 2), cap: mk("cap", s, MAXF + 6), car: mk("car", s, MAXF + 6), des: mk("des", s, MAXF + 6), esc: mk("esc", s, MAXF * NESC) }));
    // 함선 아래 지면에 지는 그림자 점(고도를 보여 준다)
    const sg = new THREE.PlaneGeometry(1, 1); sg.rotateX(-PI / 2);
    this.shadow = new THREE.InstancedMesh(sg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false,
      vertexShader: "varying vec2 vU; void main(){ vU = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }", fragmentShader: "varying vec2 vU; void main(){ float a = smoothstep(1.0, 0.2, length(vU)); gl_FragColor = vec4(0.0, 0.0, 0.02, a * 0.5); }" }), MAXF * 2);
    this.shadow.count = 0; this.shadow.frustumCulled = false; this.shadow.renderOrder = 1; sc.add(this.shadow);
    // 고리 묶음: 영토 표지(주인 색) · 고른 영토 · 효과
    const rgm = new THREE.RingGeometry(0.93, 1, 64); rgm.rotateX(-PI / 2);
    this.ringN = 320; this.ring_ = new THREE.InstancedMesh(rgm, new THREE.MeshBasicMaterial(add({ color: 0xffffff, side: THREE.DoubleSide })), this.ringN); this.ring_.count = 0; this.ring_.frustumCulled = false; this.ring_.renderOrder = 3; sc.add(this.ring_);
    // 육각 고리(영토 표지): 지형의 타일과 같은 방향의 육각
    const hxg = new THREE.RingGeometry(0.86, 1, 6, 1); hxg.rotateX(-PI / 2); hxg.rotateY(PI / 6);
    this.hexN2 = 200; this.hex_ = new THREE.InstancedMesh(hxg, new THREE.MeshBasicMaterial(add({ color: 0xffffff, side: THREE.DoubleSide })), this.hexN2); this.hex_.count = 0; this.hex_.frustumCulled = false; this.hex_.renderOrder = 3; sc.add(this.hex_);
    // 함대 전력 막대
    const hg = new THREE.InstancedBufferGeometry(); hg.setAttribute("position", new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3)); hg.setIndex([0, 1, 2, 0, 2, 3]);
    this.hpP = new THREE.InstancedBufferAttribute(new Float32Array(MAXF * 2 * 3), 3); this.hpV = new THREE.InstancedBufferAttribute(new Float32Array(MAXF * 2 * 4), 4); hg.setAttribute("iPos", this.hpP); hg.setAttribute("iVal", this.hpV); hg.instanceCount = 0;
    this.hp = new THREE.Mesh(hg, new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, fog: false, uniforms: { uAsp: { value: 1 } },
      vertexShader: "attribute vec3 iPos; attribute vec4 iVal; uniform float uAsp; varying vec2 vU; varying vec4 vV; void main(){ vU = position.xy + 0.5; vV = iVal; vec4 c = projectionMatrix * viewMatrix * vec4(iPos, 1.0); c.xy += position.xy * vec2(iVal.z / uAsp, 0.011) * 2.0 * c.w; gl_Position = c; }",
      fragmentShader: "varying vec2 vU; varying vec4 vV; void main(){ vec3 col = vV.y < 0.5 ? vec3(0.31, 0.88, 1.0) : vec3(1.0, 0.38, 0.26); float edge = step(0.14, vU.y) * step(vU.y, 0.86) * step(0.012, vU.x) * step(vU.x, 0.988); vec3 c = vU.x < vV.x ? col : vec3(0.08, 0.1, 0.14); gl_FragColor = vec4(mix(vec3(0.0), c, edge), 0.9 * vV.w); }" }));
    this.hp.frustumCulled = false; this.hp.renderOrder = 9; sc.add(this.hp);
    // 선: 항로 · 궤적 · 함선에서 지면으로 내린 줄
    const NL = (this.lineN = 3600), lg = new THREE.BufferGeometry(); lg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(NL * 6), 3)); lg.setAttribute("color", new THREE.BufferAttribute(new Float32Array(NL * 6), 3)); lg.setDrawRange(0, 0);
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
    this.dp = new Float32Array(T * 3); this.dvl = new Float32Array(T * 3); this.dOn = new Uint8Array(T); this.dCnt = new Uint8Array(NSQ); this.dSide = new Int8Array(NSQ).fill(-1);
    for (let i = 0; i < T; i++) { this.drone.setMatrixAt(i, ZERO); this.drone.setColorAt(i, _c.set(0xa8dcff)); }
    this.droneG.instanceColor = this.drone.instanceColor; this.drone.count = this.droneG.count = 0;
  }
  _fx() {
    const NS = (this.shotN = this.Q.shots);
    this.shotM = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(add({ color: 0xffffff })), NS); this.shotM.frustumCulled = false; this.shotM.renderOrder = 5; this.scene.add(this.shotM);
    this.shots = Array.from({ length: NS }, () => ({ on: false, t: 0, T: 1, m: 0, a: new V3(), b: new V3(), c: new V3(), col: 0, len: 0.3, w: 0.05, boom: 0, trail: 0, ra: null, rb: null, la: new V3(), lb: new V3(), lb2: new V3(), hitT: 0, imp: 0 })); this.shotI = 0;
    for (let i = 0; i < NS; i++) { this.shotM.setMatrixAt(i, ZERO); this.shotM.setColorAt(i, _c.set(0)); }
    // 빛 덩이 · 연기: 알갱이 { 자리 · 속도 · 수명 · 크기(처음 → 끝) · 빛깔 }
    this.sprA = this._sprMesh(this.Q.spr, SPR_ADD, true); this.sprA.renderOrder = 6;
    this.sprS = this._sprMesh(this.Q.spr >> 1, SPR_SMK, false); this.sprS.renderOrder = 5;
    this.parts = [[], []]; this.sk = new Map();
    // 파편: 격침 · 피격 때 흩어져 떨어지는 조각 (낮은 다면체 · 중력 · 구르다 줄어들며 사라진다)
    const dg = new THREE.TetrahedronGeometry(1, 0); dg.scale(1, 0.55, 0.8);
    this.debM = new THREE.InstancedMesh(dg, toonMat({ color: 0xffffff, flat: true, rim: 0.3, rimEdge: 0.5, soft: 0.4, emissive: 0x201008 }), this.Q.deb); this.debM.frustumCulled = false; this.debM.count = 0; this.scene.add(this.debM);
    for (let i = 0; i < this.Q.deb; i++) this.debM.setColorAt(i, _c.set(0x6a6a72));
  }
  clearFx() {
    this.shots.forEach((s, i) => { s.on = false; s.ra = s.rb = null; this.shotM.setMatrixAt(i, ZERO); }); this.wq = {}; this.sk.clear(); this.later.length = 0; this.wrecks.length = 0; this.deb.length = 0; this.debM.count = 0;
    this.shotM.instanceMatrix.needsUpdate = true; this.fxRings.length = 0; this.parts[0].length = this.parts[1].length = 0;
    this.dOn.fill(0); this.dCnt.fill(0); this.dSide.fill(-1); for (let i = 0; i < this.dT; i++) this.drone.setMatrixAt(i, ZERO);
  }
  dispose() {
    this.scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) { for (const u of Object.values(o.material.uniforms || {})) if (u.value && u.value.isTexture && u.value !== this.nebRT.texture) u.value.dispose(); o.material.dispose(); } });
    for (const m of Object.values(this.mats)) m.dispose();
    this.nebRT.dispose(); this.nebMat.dispose();
  }

  // ── 포화 · 폭발 (평면: 위는 +y) ──
  _loc(p, lx, ly, lz, out) { return out.set(p.x + lx, p.y + ly, p.z + lz); }
  _shot(m, a, b, col, T, w, len = 0.3, delay = 0, boom = 0) { const s = this.shots[this.shotI]; this.shotI = (this.shotI + 1) % this.shotN; s.on = true; s.t = -delay; s.T = T; s.m = m; s.a.copy(a); s.b.copy(b); s.col = col; s.w = w * (m === 1 ? this.zs : Math.sqrt(this.zs)); s.len = len; s.boom = boom; s.trail = 0; s.ra = s.rb = null; s.hitT = 0; s.imp = 0; return s; }
  // 알갱이: kind 0 빛(가산) · 1 연기. 속도 (lx, ly, lz). 크기 s0 → s1, 수명 T, 처음엔 서서히 밝아진다(번쩍이지 않는다)
  _spr(kind, p, lx, ly, lz, T, s0, s1, col, a = 1, delay = 0, drag = 1.5, g = 0) {
    const L = this.parts[kind], max = kind ? this.Q.spr >> 1 : this.Q.spr - NSHIP - 40; if (L.length >= max) return; _c.set(col); const zz = Math.pow(this.zs, 0.75);
    L.push({ x: p.x, y: p.y, z: p.z, vx: lx, vy: ly, vz: lz, t: -delay, T, s0: s0 * zz, s1: s1 * zz, r: _c.r, g: _c.g, b: _c.b, a, drag, gr: g });
  }
  // 지면에 번지는 고리
  _ringFx(p, r, col, T, grow = 1) { this.fxRings.push({ p: p.clone(), r, col, t: 0, T, grow }); if (this.fxRings.length > 26) this.fxRings.shift(); }
  // 명중 불꽃: 작은 빛 + 튀는 불티
  _hit(p, col, s = 1, sparks = 3) {
    this._spr(0, p, 0, 0, 0, 0.6, 0.25 * s, 1.1 * s, col, 0.85);
    sparks = Math.max(1, Math.round(sparks * this.Q.fxm));
    for (let i = 0; i < sparks; i++) { const a = hsh(i, this.shotI + (p.x * 31 | 0)) * PI * 2, e = hsh(i + 5, this.shotI) * 1.2, v = (1.5 + hsh(i + 9, this.shotI) * 2.5) * s; this._spr(0, p, Math.cos(a) * Math.cos(e) * v, Math.sin(e) * v, Math.sin(a) * Math.cos(e) * v, 0.55 + hsh(i, 3) * 0.3, 0.16 * s, 0.03, 0xffd9a0, 0.8, 0, 2.5); }
  }
  // 파편 n 개를 p 에서 흩뿌린다 (power = 튀는 세기 · hot = 달아오른 조각 비율)
  _debris(p, n, power, hot = 0.4) {
    n = Math.round(n * this.Q.fxm); const zz = Math.pow(this.zs, 0.7);
    for (let i = 0; i < n && this.deb.length < this.Q.deb; i++) {
      const a = hsh(i, this.shotI + (p.x * 17 | 0)) * PI * 2, e = 0.25 + hsh(i + 3, this.shotI) * 0.9, v = (2 + hsh(i + 7, this.shotI) * 5) * power;
      this.deb.push({ x: p.x, y: p.y, z: p.z, vx: Math.cos(a) * Math.cos(e) * v, vy: Math.sin(e) * v + 2 * power, vz: Math.sin(a) * Math.cos(e) * v, rx: hsh(i, 9) * 6, ry: hsh(i, 10) * 6, sx: (hsh(i, 11) - 0.5) * 6, sy: (hsh(i, 12) - 0.5) * 6, sc: (0.35 + hsh(i, 13) * 0.8) * zz, t: 0, T: 2.6 + hsh(i, 14) * 1.6, hot: hsh(i, 15) < hot ? 1 : 0, ct: 0 });
    }
  }
  // 폭발(다단): ① 구형 불꽃 세 겹 ② 불티·파편 ③ 연기 ④ 충격파 고리 ⑤ 큰 함선은 곳곳에서 이어 터진다. 모두 국소적이고 천천히 밝아졌다 사그라든다
  _explode(p, big, col = 0xff9a40, mag = 1) {
    const m = this.Q.fxm, s = (big ? 2.4 : 1) * mag, n = Math.round((big ? 18 : 8) * m), seed = (p.x * 13 + p.z * 7) | 0, d = big ? 1.25 : 1, P = p.clone(), q = new V3();
    this._spr(0, P, 0, 0, 0, 1.2 * d, 0.4 * s, 2.4 * s, 0xfff0c8, 0.95);
    this._spr(0, P, 0, 0.25, 0, 1.8 * d, 0.6 * s, 3.8 * s, col, 0.85, 0.15);
    if (big || m > 0.6) this._spr(0, P, 0, 0.35, 0, 2.4 * d, 0.9 * s, 5.2 * s, 0xb83c18, 0.6, 0.35);
    for (let i = 0; i < n; i++) { const a = hsh(i, seed) * PI * 2, e = (hsh(i + 20, seed) - 0.3) * 1.4, v = (2 + hsh(i + 40, seed) * 4) * (big ? 1.4 : 1) * Math.pow(this.zs, 0.5); this._spr(0, P, Math.cos(a) * Math.cos(e) * v, Math.sin(e) * v, Math.sin(a) * Math.cos(e) * v, 0.8 + hsh(i, 61) * 0.8, 0.22 * s ** 0.5, 0.04, i % 3 ? 0xffb060 : 0xfff0c0, 0.8, hsh(i, 5) * 0.2, 1.8); }
    for (let i = 0; i < Math.round((big ? 8 : 4) * m); i++) { const a = hsh(i + 70, seed) * PI * 2, rr = hsh(i + 80, seed) * 0.6 * s; _v4.set(P.x + Math.cos(a) * rr, P.y + hsh(i, 9) * 0.3 * s, P.z + Math.sin(a) * rr); this._spr(1, _v4, Math.cos(a) * 0.3, 0.35 + hsh(i, 8) * 0.3, Math.sin(a) * 0.3, 2.4 + hsh(i, 7) * 1.2, 0.7 * s, 2.4 * s, 0x2a2420, 0.45, 0.2 + i * 0.06, 0.6); }
    this._ringFx(P, 2.4 * s, col, 1.0 * d, 1);
    this.later.push({ t: 0.35, f: () => this._ringFx(P, 4.4 * s, 0xffd9a0, 1.6 * d, 1) });
    if (big && this.later.length < 60) for (let i = 0, nn = Math.round(6 * m); i < nn; i++) { _v4.set(P.x + (hsh(i, 3) - 0.5) * 4.6 * mag, P.y + (hsh(i, 4) - 0.5) * 0.9, P.z + (hsh(i, 5) - 0.5) * 4.6 * mag); const Q2 = _v4.clone(); this.later.push({ t: 0.5 + i * 0.4, f: () => { this._spr(0, Q2, 0, 0.2, 0, 1.0, 0.4, 2.2, i % 2 ? 0xff8a3a : 0xffd9a0, 0.8); this._hit(Q2, 0xffb060, 1.3, 4); this._spr(1, Q2, 0, 0.5, 0, 2.4, 0.6, 2.4, 0x2a2420, 0.4, 0.1, 0.6); if (i % 2) this._ringFx(Q2, 2.2, 0xffb060, 0.9, 1); } }); }
    if (big) { this._debris(P, 14, 1 + 0.3 * mag, 0.5); this._kick(P); }
  }
  // 큰 폭발 쪽으로 시선이 아주 천천히 기울었다 돌아온다 (3초에 한 번 · 0.7초에 걸쳐 오르고 1.8초에 걸쳐 가라앉는다)
  _kick(P) { if (this.ck && this.ck.t < this.ck.T + 2.5) return; this.ck = { x: P.x, z: P.z, t: 0, T: 2.6 }; }
  // 주포 레이저: 포구에 빛이 모여 커지고(약 0.9초) 굵은 빛줄기가 표적의 함체를 따라 훑는다 · 맞은 곳에 불꽃 · 고리 · 연기가 이어진다 (ra · rb = 함선 기록: 움직여도 따라붙는다)
  _beam(u, r, e, er, n, big, cl) {
    const col = u.side ? 0xff4a30 : 0x40c0ff, core = u.side ? 0xffd0a0 : 0xe8fbff, len = CLS[cl].len * this.zs, el = CLS[e.flag ? "flag" : CLK[e.id % 3]].len * this.zs, dur = (u.flag ? 2.8 : 2.1) * (0.85 + Math.random() * 0.3);
    for (let i = 0; i < n; i++) {
      const sd = i % 2 ? 1 : -1, z0 = len * (0.28 - i * 0.16), x0 = sd * len * 0.1;
      const s1 = this._shot(1, r.P, er.P, col, dur, (0.2 + 0.05 * (u.flag ? 1 : 0)) * big, 0.3, i * 0.22), s2 = this._shot(1, r.P, er.P, core, dur * 0.92, 0.065 * big, 0.3, i * 0.22 + 0.04);
      for (const s of [s1, s2]) {
        s.ra = r; s.rb = er; s.la.set(x0, len * 0.04, z0); s.t = -0.9 - i * 0.22 + (s === s2 ? -0.05 : 0);
        const o1 = (Math.random() - 0.5) * el * 0.8, o2 = (Math.random() - 0.5) * el * 0.8; s.lb.set((Math.random() - 0.5) * el * 0.2, 0, o1); s.lb2.set((Math.random() - 0.5) * el * 0.2, 0, o2); s.imp = s === s1 ? 1 : 0;
      }
      this._spr(0, _v4.copy(r.P).addScaledVector(r.h, z0).addScaledVector(r.rt, x0), 0, 0, 0, 1.0, 0.15 * big * this.zs, 1.3 * big * this.zs, col, 0.8, i * 0.22);
    }
  }
  // 함대 전이(워프 도착): 둘레의 광점이 한곳으로 모이고(약 1.2초) 빛기둥이 서고 고리가 번진 뒤, 길게 늘어난 함선이 천천히 나타난다
  _warpAt(P, side, flag) {
    const n = Math.round(14 * this.Q.fxm), col = SIDE[side], RR = (8 + (flag ? 3 : 0)) * Math.pow(this.zs, 0.8), TT = 1.3;
    for (let i = 0; i < n; i++) { const a = (i / n) * PI * 2 + hsh(i, 3) * 0.4, e = (hsh(i, 7) - 0.3) * 0.9, dx = Math.cos(a) * Math.cos(e), dy = Math.sin(e), dz = Math.sin(a) * Math.cos(e); _v4.set(P.x + dx * RR, P.y + dy * RR, P.z + dz * RR); this._spr(0, _v4, (-dx * RR) / TT, (-dy * RR) / TT, (-dz * RR) / TT, TT, 0.3, 0.1, col, 0.85, i * 0.03, 0); }
    const P2 = P.clone(), top = P.clone(); top.y += 36 * Math.pow(this.zs, 0.8);
    this._shot(1, top, P2, col, 2.2, 0.5, 0.3, 0.1);
    this.later.push({ t: TT, f: () => { this._spr(0, P2, 0, 0, 0, 1.2, 0.6, 3.0, col, 0.5); this._ringFx(P2, 4.4 * this.zs, col, 1.5, 1); this._ringFx(P2, 7.5 * this.zs, col, 2.0, 1); } });
    this._ringFx(P, 2.0 * this.zs, col, 1.0, 0);
  }
  // 굽어 날아가는 미사일 n 발 (연기 꼬리 · 표적 기록 rb 를 따라간다): 두 점 사이를 위로 휘어 나간다
  _missiles(a, b, n, col, rb) {
    for (let i = 0; i < n; i++) {
      const sgn = i % 2 ? 1 : -1, k = 0.9 + ((i >> 1) % 3) * 0.8;
      _v3.subVectors(b, a); const len = _v3.length() || 1; _v2.copy(a).add(b).multiplyScalar(0.5); const side = new V3().crossVectors(_v3, YAX).normalize();
      const sp = this.zs;
      const s = this._shot(2, a, new V3(b.x + (hsh(i, this.shotI) - 0.5) * 0.9 * sp, b.y + (hsh(i + 3, this.shotI) - 0.5) * 0.3, b.z + (hsh(i + 7, this.shotI) - 0.5) * 0.9 * sp), col, 0.9 + len * 0.012, 0.09, 0.1, i * 0.09, 0.6);
      s.c.copy(_v2).addScaledVector(side, sgn * k * (1 + len * 0.1) * Math.sqrt(sp)).addScaledVector(YAX, (1.4 + k * 0.7 + len * 0.05) * Math.sqrt(sp)); s.trail = 1;
      if (rb) { s.rb = rb; s.lb.copy(s.b).sub(rb.P); }
    }
  }
  // 함선 기록 r 에서 표적 e(er)로 한 번 쏜다: 주포 레이저 · 속사 예광탄 · 미사일 · 드론 편대 가운데 하나
  _volley(u, r, e, er) {
    r.tgt = e.id; r.atk = 3.6;
    const cl = u.flag ? "flag" : CLK[u.id % 3], CS = CLS[cl], hs = this.zs, big = u.flag ? 1.6 : 1, len = CS.len * hs, k = Math.random();
    const A = new V3().copy(r.P).addScaledVector(r.h, len * 0.42).addScaledVector(YAX, len * 0.04);
    const B = new V3().copy(er.P); B.x += (Math.random() - 0.5) * 2.4 * hs; B.z += (Math.random() - 0.5) * 2.4 * hs; B.y += (Math.random() - 0.5) * 0.8 * hs;
    const W = CS.w; let ch = k < W[0] ? 0 : k < W[0] + W[1] ? 1 : k < W[0] + W[1] + W[2] ? 2 : 3;
    if (ch === 3 && (this.d > this.farD * 0.8 || u.id >= NSQ)) ch = 1;
    if (ch === 0) this._beam(u, r, e, er, u.flag ? 3 : cl === "des" ? 1 : 2, big * (cl === "des" ? 0.7 : cl === "car" ? 0.8 : 1), cl);
    else if (ch === 1) {
      const n = r.ne > 0 ? (Math.random() * r.ne) | 0 : -1; if (n >= 0 && r.es[n] && r.es[n].on) A.copy(r.es[n].p);
      for (let i = 0, nn = cl === "des" ? 7 : 5; i < nn; i++) { const s = this._shot(0, A, _v3.copy(B).add(_v2.set((Math.random() - 0.5) * 0.7 * hs, (Math.random() - 0.5) * 0.7 * hs, (Math.random() - 0.5) * 0.7 * hs)), u.side ? 0xffa060 : 0x9ff0ff, 0.34, 0.07, 0.35, i * 0.08, i % 3 === 2 ? 0.4 : 0); s.rb = null; }
      this._spr(0, A, 0, 0, 0, 0.5, 0.3, 0.9, u.side ? 0xffb080 : 0xbff4ff, 0.5);
    } else if (ch === 2) this._missiles(A, B, u.flag ? 8 : cl === "car" ? 3 : cl === "des" ? 5 : 4, u.side ? 0xffa060 : 0xffe9b0, er);
    else this._wingFire(u, r, B);
  }
  // 드론 편대 사격: 표적 가까이의 드론 몇 기가 예광탄을 쏜다
  _wingFire(u, r, tgt) {
    const N = this.dN, o = u.id * N, col = u.side ? 0xffa070 : 0x9fe8ff; let n = 0;
    if (u.id >= NSQ) return;
    for (let j = 0; j < N && n < 6; j += 1 + ((N / 7) | 0)) { const i = o + ((j + this.shotI) % N); if (!this.dOn[i]) continue; _v3.set(this.dp[i * 3], this.dp[i * 3 + 1], this.dp[i * 3 + 2]); _v4.set(tgt.x + (hsh(i, 1) - 0.5) * 1.2, tgt.y + (hsh(i, 2) - 0.5) * 1.2, tgt.z + (hsh(i, 3) - 0.5) * 1.2); this._shot(0, _v3, _v4, col, 0.22 + n * 0.02, 0.06, 0.45, n * 0.07, n % 2 ? 0 : 0.25); n++; }
  }
  // ── 격침: 불붙은 함선이 비틀거리며 떨어지다 곳곳에서 이어 터지고 마지막에 크게 터진다 (잔해가 지면에 떨어져 파편 · 먼지) ──
  _wreck(r, u) {
    const cl = u.flag ? "flag" : CLK[u.id % 3], CS = CLS[cl], T = u.flag ? 3.6 : cl === "car" ? 3.0 : 2.4, hs = this.zs;
    this.wrecks.push({ P: r.P.clone(), h: r.h.clone(), rt: r.rt.clone(), v: new V3().copy(r.h).multiplyScalar(Math.min(this.spRef, Math.max(0.5, u.sp)) * 0.55), cl, side: u.side, flag: u.flag, t: 0, T, roll: r.bank, pit: 0, spin: (Math.random() - 0.5) * 1.1, tum: 0.25 + Math.random() * 0.3, len: CS.len, hs, nx: 0, kk: 0, id: u.id, hit: 0 });
    if (this.wrecks.length > 8) this.wrecks.shift();
    r.k = 0; r.ne = -1;
  }
  _wrecks(dt) {
    for (let i = this.wrecks.length - 1; i >= 0; i--) {
      const w = this.wrecks[i]; w.t += dt; const k = w.t / w.T, hs = w.hs, len = w.len * hs, gnd = this.hAt(w.P.x, w.P.z) + 0.6;
      w.v.y -= (3.2 + 4 * k) * Math.pow(hs, 0.6) * dt; w.v.multiplyScalar(Math.max(0, 1 - 0.12 * dt)); w.P.addScaledVector(w.v, dt); w.roll += w.spin * dt; w.pit += w.tum * dt;
      const lift = Math.pow(hs, 0.6);
      // 불꽃 · 연기 꼬리
      if ((w.nx -= dt) <= 0) {
        w.nx = 0.07 / Math.max(0.4, this.Q.fxm);
        _v4.copy(w.P).addScaledVector(w.h, -len * 0.3).addScaledVector(w.rt, (Math.random() - 0.5) * len * 0.3);
        this._spr(0, _v4, (Math.random() - 0.5) * 1.5, 1.0, (Math.random() - 0.5) * 1.5, 0.7, 0.7 * lift, 0.2, w.side ? 0xff7a3a : 0xffa050, 0.7, 0, 2);
        this._spr(1, _v4, (Math.random() - 0.5) * 0.8, 1.2, (Math.random() - 0.5) * 0.8, 2.6, 0.9 * lift, 3.0 * lift, 0x241e1a, 0.42, 0, 0.5);
      }
      // 연쇄 폭발
      const nk = [0.18, 0.36, 0.55, 0.74][w.kk]; if (nk !== undefined && k >= nk) { w.kk++; _v4.copy(w.P).addScaledVector(w.h, (Math.random() - 0.5) * len * 0.8).addScaledVector(w.rt, (Math.random() - 0.5) * len * 0.3); this._explode(_v4, false, w.side ? 0xff7a3a : 0xff9a40, (w.flag ? 1.8 : 1.1)); this._debris(_v4, 4, 0.8); w.hit = 1; }
      if (k >= 1 || w.P.y <= gnd) {
        _v4.copy(w.P); _v4.y = Math.max(_v4.y, gnd + 1); this._explode(_v4, true, w.side ? 0xff7a3a : 0xff9a40, w.flag ? 2.4 : w.cl === "car" ? 1.5 : 1.15);
        if (w.P.y <= gnd + 4) { this._ringFx(_v4.set(w.P.x, gnd + 0.3, w.P.z), len * 0.9, 0xffc080, 1.4, 1); for (let q = 0; q < 4; q++) this._spr(1, _v4, Math.cos(q * 1.6) * 2.4, 0.5, Math.sin(q * 1.6) * 2.4, 3.2, 1.2 * lift, 4.2 * lift, 0x4a4036, 0.4, q * 0.05, 0.8); }
        this.wrecks.splice(i, 1);
      }
    }
  }
  // 파편 한 틱: 떨어지고 지면에서 튀다 구르며 줄어들어 사라진다
  _debrisStep(dt) {
    const M = this.debM; let n = 0, ci = false;
    for (let i = this.deb.length - 1; i >= 0; i--) {
      const d = this.deb[i]; d.t += dt; if (d.t >= d.T) { this.deb[i] = this.deb[this.deb.length - 1]; this.deb.pop(); continue; }
      d.vy -= 9 * Math.pow(this.zs, 0.5) * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt; d.rx += d.sx * dt; d.ry += d.sy * dt;
      const g = this.hAt(d.x, d.z) + 0.25 * d.sc; if (d.y < g) { d.y = g; if (d.vy < 0) d.vy *= -0.28; d.vx *= 0.7; d.vz *= 0.7; d.sx *= 0.6; d.sy *= 0.6; }
      if (d.hot && (d.ct -= dt) <= 0) { d.ct = 0.12; _v4.set(d.x, d.y, d.z); this._spr(0, _v4, 0, 0.4, 0, 0.5, 0.35 * d.sc, 0.05, 0xff8a40, 0.55, 0, 2); }
    }
    for (let i = 0; i < this.deb.length && n < this.Q.deb; i++) {
      const d = this.deb[i], k = d.t / d.T, sc = d.sc * Math.min(1, (1 - k) * 4);
      _q.setFromEuler(_e.set(d.rx, d.ry, d.rx * 0.5)); _m.compose(_v.set(d.x, d.y, d.z), _q, _s.setScalar(sc)); M.setMatrixAt(n, _m); M.setColorAt(n, _c.set(d.hot ? 0x8a4a28 : 0x5c5c66)); n++;
    }
    M.count = n; M.instanceMatrix.needsUpdate = true; if (M.instanceColor) M.instanceColor.needsUpdate = true;
  }
  // 교전 중심마다 국소적인 전투 연기 · 불꽃이 피어오른다
  _battleFx(dt, C) {
    let n = 0;
    for (const c of C) {
      if (n++ >= 4) break; let k = this.sk.get("b" + c.key); if (k === undefined) k = Math.random() * 0.5; k -= dt;
      if (k <= 0) {
        k = (0.55 + Math.random() * 0.5) / Math.max(0.4, this.Q.fxm); const z = Math.pow(this.zs, 0.8), a = Math.random() * PI * 2, rr = Math.random() * 6 * z;
        _v4.set(c.x + Math.cos(a) * rr, c.y - 1.5 * z, c.z + Math.sin(a) * rr);
        this._spr(1, _v4, (Math.random() - 0.5) * 0.6, 0.8 + Math.random() * 0.5, (Math.random() - 0.5) * 0.6, 3.2 + Math.random(), 1.2 * z, 4.2 * z, 0x2a2420, 0.3, 0, 0.5);
        if (Math.random() < 0.6) { _v4.y += 1.5 * z; this._spr(0, _v4, (Math.random() - 0.5) * 2, 1.2 + Math.random() * 2, (Math.random() - 0.5) * 2, 0.9, 0.32 * z, 0.05, Math.random() < 0.5 ? 0xff9a50 : 0xffd9a0, 0.65, 0, 2.2, 0); }
      }
      this.sk.set("b" + c.key, k);
    }
  }

  // ── 시점 (평면 지도 공통) ──
  _clampG() { const g = this.g; g.cx = clamp(g.cx, -this.WW / 2, this.WW / 2); g.cz = clamp(g.cz, -this.WD / 2, this.WD / 2); g.pitch = clamp(g.pitch, this.pMin, this.pMax); g.d = clamp(g.d, this.dMin, this.dMax); }
  // 화면 가운데 (px, py) 에서 지면(y = gy)과 만나는 점
  _plane(sx, sy, gy, out) { const c = this.camera, o = c.position; _v5.set((sx / this.W) * 2 - 1, -(sy / this.H) * 2 + 1, 0.5).unproject(c).sub(o).normalize(); if (_v5.y > -1e-4) return null; const t = (gy - o.y) / _v5.y; return out.set(o.x + _v5.x * t, gy, o.z + _v5.z * t); }
  // 손가락이 dx · dy(px) 움직였다: 잡은 지면이 손가락을 따라 붙는다
  drag(dx, dy) {
    if (this.dv) return; const gy = this.hAt(this.cx, this.cz) * this.hAlt, a = this._plane(this.W / 2, this.H / 2, gy, _v6), b = this._plane(this.W / 2 - dx, this.H / 2 - dy, gy, _v3); if (!a || !b) return;
    const wx = b.x - a.x, wz = b.z - a.z, g = this.g, now = performance.now(), dtm = clamp((now - this._ls) / 1000 || 0.016, 0.008, 0.1);
    this.followId = -1; g.cx += wx; g.cz += wz; this._clampG(); this.cx = g.cx; this.cz = g.cz;
    this.vx = this.vx * 0.5 + (wx / dtm) * 0.5; this.vz = this.vz * 0.5 + (wz / dtm) * 0.5; this._ls = now; this.dragging = true;
  }
  pan(dx, dy) { this.drag(dx, dy); }
  // 놓으면 짧은 관성으로 멈춘다 (오래 머문 뒤에 놓으면 그대로 멈춘다 · 속도 상한)
  release() { const now = performance.now(); this.dragging = false; if (now - this._ls > 120) this.vx = this.vz = 0; const m = Math.hypot(this.vx, this.vz), cap = this.d * 1.1; if (m > cap) { this.vx *= cap / m; this.vz *= cap / m; } }
  // 손가락(커서) 아래의 지면이 제자리에 있도록 확대 · 축소
  zoomAt(k, sx, sy) {
    if (this.dv) return; const g = this.g, d0 = g.d, d1 = clamp(d0 * k, this.dMin, this.dMax);
    if (sx !== undefined) { const gy = this.hAt(this.cx, this.cz) * this.hAlt, p = this._plane(sx, sy, gy, _v6); if (p) { const f = 1 - d1 / d0; g.cx += (p.x - g.cx) * f * 0.85; g.cz += (p.z - g.cz) * f * 0.85; } }
    g.d = d1; this._clampG(); this.followId = -1;
  }
  zoomBy(k) { this.zoomAt(k); }
  move(dx, dz) { const g = this.g, c = Math.cos(this.yaw), s = Math.sin(this.yaw); this.followId = -1; g.cx += (c * dx - s * dz) * this.d * 1.1; g.cz += (-s * dx - c * dz) * this.d * 1.1; this._clampG(); this.cx = g.cx; this.cz = g.cz; }
  focusAt(x, z, d) { this.followId = -1; this.g.cx = x; this.g.cz = z; if (d) this.g.d = d; this._clampG(); }
  // 화면(가로 · 세로)에 맵이 다 들어오는 거리
  _fit(pit, mw = 1, mz = 20) { const c = this.camera, t = Math.tan((c.fov * PI) / 360), r = this.rect; c.aspect = this.W / this.H; const kv = (2 * t * r.h) / this.H, kh = (2 * t * c.aspect * r.w) / this.W; return Math.max(this.dMin, (this.WD * Math.sin(pit) + mz) / kv, (this.WW * mw) / kh); }
  // 매 프레임: 관성 · 부드러운 접근 · 진입 연출 · 아주 느린 떠돎 · 큰 폭발로 살짝 기울기
  _camFlat(dt, fp) {
    const g = this.g, c = this.camera, r = this.rect; c.aspect = this.W / this.H;
    if (this.followId >= 0) { const p = fp && fp(this.followId); if (p) { g.cx = p.x; g.cz = p.z; } else this.followId = -1; }
    if (!this.dragging && (this.vx || this.vz)) { g.cx += this.vx * dt; g.cz += this.vz * dt; const f = Math.exp(-dt / 0.2); this.vx *= f; this.vz *= f; if (Math.abs(this.vx) + Math.abs(this.vz) < 0.5) this.vx = this.vz = 0; this._clampG(); }
    if (this.dragging && performance.now() - this._ls > 120) this.vx = this.vz = 0;
    if (this.intro > 0) this.intro = Math.max(0, this.intro - dt / 2.2);
    let cx, cz, d, pit, yaw = this.yaw;
    if (this.dv) {   // 진입 · 복귀 연출: 시작 자리에서 끝 자리로 (부드럽게)
      const V = this.dv; V.t = Math.min(V.T, V.t + dt); const e = ease(V.t / V.T);
      cx = V.a.cx + (V.b.cx - V.a.cx) * e; cz = V.a.cz + (V.b.cz - V.a.cz) * e; d = Math.exp(Math.log(V.a.d) + (Math.log(V.b.d) - Math.log(V.a.d)) * e); pit = V.a.pitch + (V.b.pitch - V.a.pitch) * e; this.dvK = V.t / V.T;
      Object.assign(this, { cx, cz, d, pitch: pit }); if (V.t >= V.T && V.rise) { this.dv = null; Object.assign(g, { cx, cz, d, pitch: pit }); }
    } else {
      const k = 1 - Math.exp(-dt * (this.dragging ? 30 : 8)); this.cx += (g.cx - this.cx) * k; this.cz += (g.cz - this.cz) * k; this.yaw += wrapPI(g.yaw - this.yaw) * k; this.pitch += (g.pitch - this.pitch) * k; this.d += (g.d - this.d) * (1 - Math.exp(-dt * 7));
      cx = this.cx; cz = this.cz; d = this.d; pit = this.pitch; yaw = this.yaw;
    }
    // 숨쉬듯 아주 느린 떠돎 (시선 쪽으로) + 큰 폭발 쪽으로 천천히 기울기
    const i = ease(this.intro), br = this.dv ? 0 : 1; d *= 1 + i * 0.9; pit = Math.min(this.pMax + 0.1, pit + i * 0.25); yaw += i * 0.5 + Math.sin(this.t * 0.11) * 0.012 * br;
    cx += Math.sin(this.t * 0.17) * d * 0.004 * br; cz += Math.cos(this.t * 0.13) * d * 0.003 * br;
    if (this.ck) { const K = this.ck; K.t += dt; const a = K.t < 0.7 ? ease(K.t / 0.7) : K.t < K.T ? 1 - ease((K.t - 0.7) / (K.T - 0.7)) * 0.4 : Math.max(0, (1 - (K.t - K.T) / 1.8) * 0.6); if (K.t > K.T + 1.8) this.ck = null; else { cx += (K.x - cx) * 0.07 * a; cz += (K.z - cz) * 0.07 * a; } }
    this.vcx = cx; this.vcz = cz;
    const cp = Math.cos(pit), gy = this.hAt(cx, cz) * this.hAlt;
    c.position.set(cx + Math.sin(yaw) * cp * d, gy + Math.sin(pit) * d, cz + Math.cos(yaw) * cp * d); c.lookAt(cx, gy, cz);
    const cy = this.hAt(c.position.x, c.position.z); if (c.position.y < cy + 6) { c.position.y = cy + 6; c.lookAt(cx, gy, cz); }
    c.setViewOffset(this.W, this.H, this.W / 2 - (r.x + r.w / 2), this.H / 2 - (r.y + r.h / 2), this.W, this.H);
    c.updateMatrixWorld(); c.updateProjectionMatrix(); this.fru.setFromProjectionMatrix(_m.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse));
    this.sky.position.copy(c.position); this.stars.position.copy(c.position);
    this.stars.material.uniforms.uPx.value = Math.max(1, this.r.getPixelRatio()) * (this.H / 520 + 0.45);
    this.zs = this._zs(this.d);
  }
  _zs(d) { return clamp(d / 190, 0.8, 2.2); }
  // ── 화면 ↔ 지형 ──
  toScreenP(p, out = {}) { _v.copy(p).project(this.camera); out.x = (_v.x * 0.5 + 0.5) * this.W; out.y = (-_v.y * 0.5 + 0.5) * this.H; out.z = _v.z; return out; }
  pickGround(sx, sy) {
    const c = this.camera, o = c.position, dir = _v5.set((sx / this.W) * 2 - 1, -(sy / this.H) * 2 + 1, 0.5).unproject(c).sub(o).normalize(), hx = this.WW / 2 + 4, hz = this.WD / 2 + 4;
    let t = 0, last = 0, hit = false; const step = Math.max(1.5, this.d / 90);
    for (; t < 4000; t += step) { const x = o.x + dir.x * t, y = o.y + dir.y * t, z = o.z + dir.z * t; if (Math.abs(x) <= hx && Math.abs(z) <= hz) { if (y <= this.hAt(x, z)) { hit = true; break; } } else if (y < 0) break; last = t; }
    if (!hit) { if (dir.y >= -1e-3) return null; const tt = -o.y / dir.y; const x = o.x + dir.x * tt, z = o.z + dir.z * tt; return { x: clamp(x, -hx, hx), z: clamp(z, -hz, hz) }; }
    for (let k = 0; k < 10; k++) { const m = (t + last) / 2, x = o.x + dir.x * m, y = o.y + dir.y * m, z = o.z + dir.z * m; if (y <= this.hAt(x, z)) t = m; else last = m; }
    return { x: o.x + dir.x * t, z: o.z + dir.z * t };
  }
  // 함선 아래의 가장 높은 땅 (산에 파묻히지 않게)
  _clear(x, z, r) { let h = this.hAt(x, z); for (let k = 0; k < 4; k++) { const a = k * PI / 2 + 0.7; h = Math.max(h, this.hAt(x + Math.cos(a) * r, z + Math.sin(a) * r)); } return h; }

  // ── 한 프레임 그리기: 시작 · 고리 · 선 · 빛 · 함선 · 끝 ──
  _begin() {
    for (const h of this.hull) h.flag.n = h.cap.n = h.car.n = h.des.n = h.esc.n = 0;
    this.cn.r = this.cn.l = this.cn.a = this.cn.s = this.cn.h = this.cn.x = 0; this._lp = this.line.geometry.attributes.position; this._lc = this.line.geometry.attributes.color; this._A = this.sprA.userData;
  }
  ring(x, y, z, r, col) { const n = this.cn; if (n.r >= this.ringN) return; _m.compose(_v.set(x, y, z), _q.identity(), _s.setScalar(r)); this.ring_.setMatrixAt(n.r, _m); this.ring_.setColorAt(n.r++, col); }
  hexr(x, y, z, r, col) { const n = this.cn; if (n.x >= this.hexN2) return; _m.compose(_v.set(x, y, z), _q.identity(), _s.setScalar(r)); this.hex_.setMatrixAt(n.x, _m); this.hex_.setColorAt(n.x++, col); }
  seg(a, b, r, g, bl) { const n = this.cn; if (n.l >= this.lineN) return; this._lp.setXYZ(n.l * 2, a.x, a.y, a.z); this._lp.setXYZ(n.l * 2 + 1, b.x, b.y, b.z); this._lc.setXYZ(n.l * 2, r, g, bl); this._lc.setXYZ(n.l * 2 + 1, r, g, bl); n.l++; }
  glow(p, s, col, a) { const n = this.cn, A = this._A; if (n.a >= A.n) return; _c.set(col); A.P.setXYZ(n.a, p.x, p.y, p.z); A.S.setX(n.a, s); A.C.setXYZW(n.a, _c.r, _c.g, _c.b, a); n.a++; }
  // 땅을 따라가는 점선 (a → b)
  dots(ax, az, bx, bz, c, dash = 3, gap = 2.6, lift = 0.9) {
    const L = Math.hypot(bx - ax, bz - az); if (L < 1) return; const ux = (bx - ax) / L, uz = (bz - az) / L, A = _v2, B = _v3;
    for (let s = 0; s < L - 0.3; s += dash + gap) { const e = Math.min(s + dash, L); A.set(ax + ux * s, this.hAt(ax + ux * s, az + uz * s) + lift, az + uz * s); B.set(ax + ux * e, this.hAt(ax + ux * e, az + uz * e) + lift, az + uz * e); this.seg(A, B, c[0], c[1], c[2]); }
  }
  _end(dt) {
    const n = this.cn, RG = this.ring_, HL = this.hull;
    RG.count = n.r; RG.instanceMatrix.needsUpdate = true; if (RG.instanceColor) RG.instanceColor.needsUpdate = true;
    const HX = this.hex_; HX.count = n.x; HX.instanceMatrix.needsUpdate = true; if (HX.instanceColor) HX.instanceColor.needsUpdate = true;
    this._lp.needsUpdate = true; this._lc.needsUpdate = true; this.line.geometry.setDrawRange(0, n.l * 2);
    for (const h of HL) for (const B of [h.flag, h.cap, h.car, h.des, h.esc]) for (const im of B.list) { im.count = B.n; im.instanceMatrix.needsUpdate = true; }
    this.shadow.count = n.s; this.shadow.instanceMatrix.needsUpdate = true;
    this.hp.geometry.instanceCount = n.h; this.hpP.needsUpdate = true; this.hpV.needsUpdate = true; this.hp.material.uniforms.uAsp.value = this.W / this.H;
    for (let i = this.fxRings.length - 1; i >= 0; i--) { const f = this.fxRings[i]; if ((f.t += dt) >= f.T) this.fxRings.splice(i, 1); }
  }
  // 번지는 고리 (frame 이 ring() 으로 그린다)
  _fxRings() { for (const f of this.fxRings) { const k = f.t / f.T; this.ring(f.p.x, f.p.y + 0.3, f.p.z, f.r * (f.grow ? 0.2 + 0.8 * Math.sqrt(k) : 1), _c.set(f.col).multiplyScalar((1 - k) * (1 - k) * Math.min(1, k * 8))); } }
  _mkRec(u, P) {
    const cl = u.flag ? "flag" : CLK[u.id % 3], wp = this.wq[u.id] || 0; delete this.wq[u.id];
    return { P: P.clone(), h: new V3(Math.sin(u.yaw), 0, Math.cos(u.yaw)), rt: new V3(-Math.cos(u.yaw), 0, Math.sin(u.yaw)), k: 0, alt: CLS[cl].alt, sp: 0, bank: 0, fire: Math.random() * 1.5, tgt: -1, atk: 0, ne: -1, wp, snap: 1, shk: 0, boost: 0, ev: 0, ph: Math.random() * 6.28, tn: 0,
      es: Array.from({ length: NESC }, () => ({ p: new V3(), v: new V3(), on: 0 })), fw: [1, 0, 0], tr: [], trT: 0, et: 0 };
  }
  // 함선들을 그린다. U = 유닛 모양 객체의 배열(id 로 색인), o = { show(u) → 보이는가 · pos(u) → { x, z } 대신 u.x · u.z 를 쓴다 }
  _units(dt, U, o) {
    const HL = this.hull, hs = this.zs, escOn = this.d < this.farD * 1.2, cam = this.camera.position, cen = [];
    for (const u of U) {
      if (!u) continue;
      const cl = u.flag ? "flag" : CLK[u.id % 3], CS = CLS[cl]; let r = this.fr.get(u.id);
      if (!r) { if (u.dead) continue; r = this._mkRec(u, _v.set(u.x, this.hAt(u.x, u.z) + CS.alt, u.z)); this.fr.set(u.id, r); }
      if (u.dead) { if (!r.dead) { r.dead = 1; if (r.k > 0.25) this._wreck(r, u); r.k = 0; } continue; }
      if (r.dead) { r.dead = 0; r.snap = 1; r.wp = this.wq[u.id] || 0; delete this.wq[u.id]; if (r.wp) r.k = 0; r.tr.length = 0; }
      const show = o.show(u);
      if (r.wp > 0) r.wp -= dt;
      r.k += ((show ? 1 : 0) - r.k) * Math.min(1, dt * (r.wp > 0 ? (r.wp > 1.1 ? 0.05 : 1.6) : 3.5));
      if (r.k < 0.02 && !show) { r.ne = -1; continue; }
      const len = CS.len * hs, gy = this._clear(u.x, u.z, len * 0.32), spd = Math.min(1, u.sp / this.spRef), eng = (u.fgT || 0) > 0 || u.eng > 0;
      // 선회 · 회피: 교전 중 움직이면 좌우로 크게 휘어 날고(주기 4~6초), 돌격(공격 명령으로 빠르게 접근)하면 분사가 길어지며 앞으로 기운다
      r.ev += ((eng && spd > 0.12 ? 1 : 0) - r.ev) * Math.min(1, dt * 0.9); r.boost += (((u.mode === "atk" && spd > 0.7) ? 1 : 0) - r.boost) * Math.min(1, dt * 1.6);
      r.shk = Math.max(0, r.shk - dt * 1.7);
      r.alt += (Math.pow(hs, 0.55) * (CS.alt + 2.2 * spd) + Math.sin(this.t * 0.5 + u.id * 1.7) * 0.3 * hs - r.alt) * Math.min(1, dt * 2.2);
      const wv = Math.sin(this.t * (0.9 + (u.id % 3) * 0.12) + r.ph) * r.ev * len * (u.flag ? 0.12 : 0.28), sh = r.shk * len * 0.03;
      r.h.set(Math.sin(u.yaw), 0, Math.cos(u.yaw)); r.rt.set(-Math.cos(u.yaw), 0, Math.sin(u.yaw));
      _v.set(u.x + r.rt.x * wv + Math.sin(this.t * 37 + u.id) * sh, gy + r.alt + Math.sin(this.t * 29 + u.id * 2) * sh * 0.6, u.z + r.rt.z * wv + Math.cos(this.t * 31 + u.id) * sh);
      if (r.snap) { r.P.copy(_v); r.snap = 0; } else r.P.lerp(_v, 1 - Math.exp(-dt * 16));
      r.sp += (spd - r.sp) * Math.min(1, dt * 3);
      r.bank += (clamp(-(u.yr || 0) * CS.bank * 0.9 - Math.cos(this.t * (0.9 + (u.id % 3) * 0.12) + r.ph) * r.ev * 0.22 * (u.flag ? 0.5 : 1) + Math.sin(this.t * 13 + u.id) * r.shk * 0.1, -0.7, 0.7) - r.bank) * Math.min(1, dt * 3.5);
      if (r.atk > 0) r.atk -= dt;
      const NE = u.flag ? 4 : 3, ne = Math.max(0, Math.min(Math.min(NE, this.Q.esc), Math.ceil((NE * (u.hp - 0.1)) / 0.9)));
      if (r.ne > ne && r.ne >= 0 && show && r.es[ne] && r.es[ne].on) { this._explode(r.es[ne].p, false, u.side ? 0xff7a3a : 0xff9a40, hs ** 0.5); this._debris(r.es[ne].p, 3, 0.7); r.es[ne].on = 0; }
      r.ne = ne;
      const vis = this.fru.intersectsSphere(_sph.set(r.P, 16 * hs));
      if (o.mark) o.mark(u, r, vis);
      if (!vis || r.k < 0.02) continue;
      const Bc = HL[u.side][cl], ws = r.wp > 0 ? Math.min(1, r.wp / 1.1) : 0;
      if (Bc.n < (u.flag ? 2 : MAXF + 6)) { _v.copy(r.rt).negate(); _m.makeBasis(_v, YAX, r.h); _q.setFromRotationMatrix(_m); _q.multiply(_q2.setFromAxisAngle(ZAX, r.bank)); _q.multiply(_q2.setFromAxisAngle(new V3(1, 0, 0), r.boost * 0.07)); _m.compose(r.P, _q, _s.set(r.k * len * (1 - 0.35 * ws), r.k * len * (1 - 0.35 * ws), r.k * len * (1 + 1.8 * ws))); for (const im of Bc.list) im.setMatrixAt(Bc.n, _m); Bc.n++; }
      const bs = (u.flag ? 4.2 : 2.2) * hs * (0.75 + 0.35 * r.sp + 0.9 * r.boost) * r.k;
      this.glow(_v4.copy(r.P).addScaledVector(r.h, -len * 0.5), bs, THR[u.side], 0.55 + 0.2 * r.boost);
      if (r.boost > 0.3) this.glow(_v4.copy(r.P).addScaledVector(r.h, -len * (0.5 + 0.55 * r.boost)), bs * 0.7, 0xdff6ff, 0.35 * r.boost);
      // 항적: 움직이는 함선 뒤로 가늘게 흩날리는 빛 알갱이
      if (r.sp > 0.3 && (r.et -= dt) <= 0) { r.et = (0.16 - 0.06 * r.boost) / Math.max(0.3, this.Q.trail); _v4.copy(r.P).addScaledVector(r.h, -len * 0.55); this._spr(0, _v4, -r.h.x * (1 + 3 * r.boost), 0.1, -r.h.z * (1 + 3 * r.boost), 0.9 + 0.5 * r.boost, 0.55 * hs * (u.flag ? 1.5 : 1), 0.12 * hs, THR[u.side], 0.3 + 0.2 * r.boost, 0, 0.6); }
      // 호위정
      const stt = r.atk > 0 || eng ? 2 : u.sp > 0.12 * this.spRef ? 1 : 0, ew = r.fw; for (let i = 0; i < 3; i++) ew[i] += ((i === stt ? 1 : 0) - ew[i]) * Math.min(1, dt * 0.9);
      const Eb = HL[u.side].esc, es = (0.45 + CS.len * 0.035) * hs;
      for (let e = 0; e < NESC; e++) {
        const S = r.es[e]; if (e >= ne || !escOn) { S.on = 0; continue; }
        const lx = (FORM[0][e][0] * ew[0] + FORM[1][e][0] * ew[1] + FORM[2][e][0] * ew[2]) * es, ly = (FORM[0][e][1] * ew[0] + FORM[1][e][1] * ew[1] + FORM[2][e][1] * ew[2]) * es + Math.sin(this.t * 0.5 + u.id + e * 2) * 0.2, lz = (FORM[0][e][2] * ew[0] + FORM[1][e][2] * ew[1] + FORM[2][e][2] * ew[2]) * es;
        _v.copy(r.P).addScaledVector(r.rt, lx).addScaledVector(YAX, ly).addScaledVector(r.h, lz);
        if (!S.on) { S.p.copy(_v); S.v.set(0, 0, 0); S.on = 1; } else { _v2.subVectors(_v, S.p).multiplyScalar(10 * dt); S.v.add(_v2).multiplyScalar(Math.max(0, 1 - 6.3 * dt)); S.p.addScaledVector(S.v, dt); }
        if (Eb.n < MAXF * NESC) { _m.makeBasis(_v4.copy(r.rt).negate(), YAX, r.h); _q.setFromRotationMatrix(_m); _q.multiply(_q2.setFromAxisAngle(ZAX, r.bank)); _m.compose(S.p, _q, _s.setScalar(r.k * ESCL * hs)); for (const im of Eb.list) im.setMatrixAt(Eb.n, _m); Eb.n++; this.glow(_v4.copy(S.p).addScaledVector(r.h, -ESCL * hs * 0.5), 1.3 * hs * (0.75 + 0.35 * r.sp + 0.5 * r.boost) * r.k, THR[u.side], 0.5); }
      }
      // 그림자 · 고도선
      const sc = _c.set(SIDE[u.side]), gp = this.hAt(u.x, u.z) + 0.55;
      if (this.cn.s < MAXF * 2) { _m.compose(_v4.set(u.x, gp, u.z), _q.identity(), _s.set(CS.len * 0.55 * hs * r.k * (1 + r.alt * 0.015), 1, CS.len * 0.55 * hs * r.k * (1 + r.alt * 0.015))); this.shadow.setMatrixAt(this.cn.s++, _m); }
      this.ring(u.x, gp + 0.04, u.z, (u.flag ? 5.4 : 3.8) * hs * 0.8 * r.k, sc.multiplyScalar(0.3));
      this.seg(_v5.copy(r.P).addScaledVector(YAX, -1.2), _v4.set(u.x, gp, u.z), sc.r * 1.6, sc.g * 1.6, sc.b * 1.6);
      // 궤적선
      r.trT -= dt; if (r.trT <= 0) { r.trT = 0.14; if (r.sp > 0.25) { r.tr.unshift(r.P.clone()); if (r.tr.length > 12) r.tr.pop(); } else if (r.tr.length) r.tr.pop(); }
      { _c.set(SIDE[u.side]); let pv = r.P; for (let q = 0; q < r.tr.length; q++) { const fd = (1 - q / 12) * 0.5 * r.k; this.seg(pv, r.tr[q], _c.r * fd, _c.g * fd, _c.b * fd); pv = r.tr[q]; } }
      if (this.cn.h < MAXF * 2) { this.hpP.setXYZ(this.cn.h, r.P.x, r.P.y + len * 0.4 + 2.5, r.P.z); this.hpV.setXYZW(this.cn.h, Math.max(0, u.hp), u.side, u.flag ? 0.06 : 0.04, r.k); this.cn.h++; }
      // 포화: 겨눈 적에게 쏜다
      if (u.fg >= 0 && u.fgT > 0.2 && show && (r.fire -= dt) <= 0) {
        const e = U[u.fg], er = e && this.fr.get(e.id); r.fire = this.Q.fire * (0.5 + Math.random()) * (u.flag ? 0.7 : 1);
        if (e && !e.dead && er && er.k > 0.3 && r.P.distanceToSquared(cam) < this.fireD * this.fireD) this._volley(u, r, e, er);
        if (er && er.k > 0.3) { const m = cen.find((c) => Math.hypot(c.x - er.P.x, c.z - er.P.z) < 26 * hs); if (m) { m.x = (m.x + er.P.x) / 2; m.z = (m.z + er.P.z) / 2; } else cen.push({ x: er.P.x, y: er.P.y, z: er.P.z, key: Math.round(er.P.x / 30) * 1000 + Math.round(er.P.z / 30) }); }
      }
    }
    this._battleFx(dt, cen);
  }
  // 드론 떼: 평소엔 함선 뒤 쐐기, 교전하면 표적 둘레를 돈다
  _swarm(dt, U) {
    const N = this.dN, P = this.dp, Vv = this.dvl, On = this.dOn, DM = this.drone, t = this.t, far = this.d > this.farD; let top = 0, colCh = false; const hs = this.zs, fw = new V3(), rr = new V3();
    for (const u of U) {
      if (!u) continue; const s = u.id; if (s >= NSQ) continue;
      const r = this.fr.get(s), o = s * N, show = !!r && r.k > 0.05 && !far && this.fru.intersectsSphere(_sph.set(r.P, 16 * hs)), cnt = !u.dead && show ? Math.max(1, Math.ceil(N * u.hp)) : 0, prev = this.dCnt[s]; this.dCnt[s] = cnt;
      if (!show && !prev) continue;
      if (this.dSide[s] !== u.side) { this.dSide[s] = u.side; _c.set(u.side ? 0xff9478 : 0xa8dcff); for (let j = 0; j < N; j++) DM.setColorAt(o + j, _c); colCh = true; }
      const er = r && r.atk > 0 && r.tgt >= 0 ? this.fr.get(r.tgt) : null, e = er ? U[r.tgt] : null, atk = !!(er && er.k > 0.3 && e && !e.dead), cl = u.flag ? "flag" : CLK[u.id % 3], sc = (CLS[cl].len / 3.6) * hs * 0.8;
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
          gx = er.P.x + Math.cos(ph) * rad; gz = er.P.z + Math.sin(ph) * rad; gy = er.P.y + hh; kp = 5; kd = 1.6; vmax = 16 * Math.sqrt(hs);
        } else {
          const row = (j >> 1) % 6, lay = (j / 12) | 0, sd = j & 1 ? 1 : -1, lx = (sd * (0.6 + row * 0.22 + lay * 0.07) + (hsh(i, 7) - 0.5) * 0.1) * sc * 1.3, lz = (0.6 + row * 0.26 + lay * 0.34 + (hsh(i, 8) - 0.5) * 0.12) * sc * 1.3, ly = (0.3 + lay * 0.22 + (hsh(i, 9) - 0.5) * 0.14) * sc * 1.3;
          gx = r.P.x + r.rt.x * lx - r.h.x * lz; gz = r.P.z + r.rt.z * lx - r.h.z * lz; gy = r.P.y + ly; kp = 9; kd = 5; vmax = 18 * Math.sqrt(hs) + u.sp * 0.4;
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
  // 빛줄기 · 예광탄 · 미사일 · 알갱이 · 파편 · 잔해를 한 틱 진행해 그린다 (na = 이번 프레임의 빛 알갱이 수)
  _drawFx(dt) {
    const SM = this.shotM, na = this.cn.a, bez = (s, k, out) => { const j = 1 - k; return out.set(j * j * s.a.x + 2 * j * k * s.c.x + k * k * s.b.x, j * j * s.a.y + 2 * j * k * s.c.y + k * k * s.b.y, j * j * s.a.z + 2 * j * k * s.c.z + k * k * s.b.z); };
    for (let i = 0; i < this.shots.length; i++) {
      const s = this.shots[i]; if (!s.on) continue;
      s.t += dt;
      // 함선을 따라붙는 끝점 (주포 · 미사일): 시작은 포구 · 끝은 표적 함체 위(시간이 흐르면 함체를 따라 훑는다)
      if (s.ra) { const r = s.ra; s.a.copy(r.P).addScaledVector(r.rt, s.la.x).addScaledVector(YAX, s.la.y).addScaledVector(r.h, s.la.z); }
      if (s.rb) { const r = s.rb, k = clamp(s.t / s.T, 0, 1), sw = s.m === 1 ? k : 0; s.b.copy(r.P).addScaledVector(r.rt, s.lb.x + (s.lb2.x - s.lb.x) * sw).addScaledVector(YAX, s.lb.y).addScaledVector(r.h, s.lb.z + (s.lb2.z - s.lb.z) * sw); if (s.m === 2) { s.b.copy(r.P).add(s.lb); } }
      if (s.t >= s.T) { s.on = false; s.ra = null; SM.setMatrixAt(i, ZERO); if (s.boom) { this._hit(s.b, s.col, s.boom * 2, s.trail ? 4 : 2); if (s.trail) { this._spr(1, s.b, 0, 0.4, 0, 1.4, 0.4, 1.4, 0x2a2420, 0.3, 0.1, 0.6); if (s.rb) s.rb.shk = Math.min(1, s.rb.shk + 0.35); } } s.rb = null; continue; }
      if (s.t < 0) { SM.setMatrixAt(i, ZERO); continue; }
      const k = s.t / s.T; let f = 1;
      if (s.m === 1) {
        _v.copy(s.a); _v2.copy(s.b); f = (1 - k) * (1 - k) * Math.min(1, s.t / Math.min(0.3, s.T * 0.5));
        // 맞는 동안: 불꽃 · 연기 · 함체 흔들림 (표적이 흔들리며 연기를 뿜는다)
        if (s.imp && s.t > 0.1 && (s.hitT -= dt) <= 0) { s.hitT = 0.22 / Math.max(0.5, this.Q.fxm); this._hit(s.b, s.col, 1.1 * Math.sqrt(this.zs), 3); this._spr(1, s.b, 0, 0.6, 0, 1.6, 0.5, 1.8, 0x2a2420, 0.3, 0.05, 0.6); if (s.rb) s.rb.shk = Math.min(1, s.rb.shk + 0.3); if (Math.random() < 0.25) this._debris(s.b, 2, 0.6, 0.3); }
      } else if (s.m === 2) {
        bez(s, Math.max(0, k - s.len), _v); bez(s, k, _v2); f = Math.min(1, k * 6);
        // 연기 꼬리 · 분사 빛
        if ((s.trail += dt) > 0.045) { s.trail = 0.001; this._spr(1, _v, 0, 0.05, 0, 0.9, 0.2, 0.9, 0x8a8480, 0.3, 0, 0.5); this._spr(0, _v2, 0, 0, 0, 0.16, 0.5, 0.2, s.col, 0.7); }
      } else { const k0 = Math.max(0, k * (1 + s.len) - s.len), k2 = Math.min(1, k * (1 + s.len)); _v.lerpVectors(s.a, s.b, k0); _v2.lerpVectors(s.a, s.b, k2); }
      _v3.subVectors(_v2, _v); const len = _v3.length(); if (len < 0.001) { SM.setMatrixAt(i, ZERO); continue; }
      _q.setFromUnitVectors(ZAX, _v3.multiplyScalar(1 / len)); _m.compose(_v.add(_v2).multiplyScalar(0.5), _q, _s.set(s.w, s.w, len)); SM.setMatrixAt(i, _m); SM.setColorAt(i, _c.set(s.col).multiplyScalar(f));
    }
    SM.instanceMatrix.needsUpdate = true; if (SM.instanceColor) SM.instanceColor.needsUpdate = true;
    // 알갱이
    for (let kind = 0; kind < 2; kind++) {
      const L = this.parts[kind], D = (kind ? this.sprS : this.sprA).userData; let n = kind ? 0 : na;
      for (let i = L.length - 1; i >= 0; i--) {
        const p = L[i]; p.t += dt; if (p.t >= p.T) { L[i] = L[L.length - 1]; L.pop(); continue; } if (p.t < 0 || n >= D.n) continue;
        const dr = Math.max(0, 1 - p.drag * dt); p.vx *= dr; p.vy = p.vy * dr - p.gr * dt; p.vz *= dr; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        const k = p.t / p.T, a = p.a * Math.min(1, p.t / Math.min(0.3, p.T * 0.6)) * (1 - k) * (kind ? 1 : 1 - k);
        D.P.setXYZ(n, p.x, p.y, p.z); D.S.setX(n, p.s0 + (p.s1 - p.s0) * (1 - (1 - k) * (1 - k))); D.C.setXYZW(n, p.r, p.g, p.b, a); n++;
      }
      (kind ? this.sprS : this.sprA).geometry.instanceCount = n; D.P.needsUpdate = D.C.needsUpdate = D.S.needsUpdate = true;
    }
    this._wrecks(dt); this._debrisStep(dt);
  }
  _timers(dt) { for (let i = this.later.length - 1; i >= 0; i--) if ((this.later[i].t -= dt) <= 0) { const f = this.later[i].f; this.later.splice(i, 1); f(); } }
}

export function mapBloom(q) { return { strength: q === "high" ? 0.5 : 0.4, radius: 0.62, threshold: 0.82, ink: false, look: { ao: 0, scatter: 0, shafts: 0, vignette: 0.3, contrast: 0.2 } }; }

// ── 지형 빛깔 · 셰이더 ──
const RB = FW.RB;
const RG_PAL = [   // 행성별 지형 빛깔: [낮은 곳, 중간, 높은 곳, 바위]
  [0x5b5148, 0x7d7266, 0xa59a8c, 0x3c3630], [0x8a5a24, 0xb9843a, 0xd9b66a, 0x5a3a1a], [0x2c5a38, 0x5f7a48, 0xb9b08a, 0x4a4638], [0x6a2e1a, 0x9a4a2a, 0xc27a4a, 0x3e1e14],
  [0x7a5636, 0xb08a5a, 0xdcc79a, 0x4e3a28], [0x8a7a56, 0xb9a876, 0xe6dcbc, 0x544a38], [0x1e3a78, 0x3a64b0, 0xa8c8f0, 0x1c2a50],
];
const RG_TINT = { ice: [0xe6f4ff, 0.55], heat: [0xff6a30, 0.22], acid: [0xb8d048, 0.28], dust: [0xd2a468, 0.28], cloud: [0xe8eef8, 0.25], shade: [0x1a2850, 0.38], glare: [0xfff0c0, 0.22], storm: [0x5a6a98, 0.24], magnet: [0x8a6ab0, 0.2], well: [0x30284a, 0.25], mine: [0x6a4038, 0.15], debris: [0x6a645c, 0.2], relay: [0x7a8aa0, 0.15], lane: [0x4a90a8, 0.12], rad: [0xb8d048, 0.3], crater: [0x403a34, 0.3], lava: [0xff5a20, 0.4] };
// 전역 지형 종류별 높낮이: amp 진폭 · rough 거칠기(0 매끈 ~ 1 험함) · base 기준 높이(고원 +, 분지 −)
const TH_K = { open: { a: 1, r: 0.4 }, lane: { a: 0.5, r: 0.2 }, glare: { a: 0.9, r: 0.4 }, heat: { a: 0.8, r: 0.5 }, shade: { a: 0.9, r: 0.4 }, acid: { a: 0.8, r: 0.4 }, cloud: { a: 1.0, r: 0.3 }, relay: { a: 0.5, r: 0.2, b: 0.8 }, dust: { a: 1.0, r: 0.3 },
  storm: { a: 1.2, r: 0.4 }, magnet: { a: 1.0, r: 0.5 }, debris: { a: 1.4, r: 0.7 }, mine: { a: 0.9, r: 0.5 }, ice: { a: 1.6, r: 0.6 }, well: { a: 1.2, r: 0.3, b: -1.6 }, dock: { a: 0.3, r: 0.1, b: 0.4 }, hq: { a: 0.3, r: 0.1, b: 0.5 }, rock: { a: 2.4, r: 0.9 },
  "": { a: 1, r: 0.4 } };
const TH_B = { ice: { a: 2.6, r: 0.7, b: 0.4 }, crater: { a: 1.4, r: 0.6, b: -1.2 }, rad: { a: 1.6, r: 0.6 }, storm: { a: 2.0, r: 0.5 }, lava: { a: 2.4, r: 0.8, b: 0.3 } };
// 육각 타일 지형: 면마다 aD = (가장자리 0~1 · 그림자 · 골짜기 어둠 · 거칠기) · aT = (타일 중심 · 맞닿은 타일까지의 거리) · aZ = (구역 · 맞닿은 구역(−1 = 윤곽 밖) · 구역 경계까지 타일 수)
const HEX_VS = `attribute vec3 aEm; attribute vec4 aD; attribute vec4 aT; attribute vec3 aZ; varying vec3 vN; varying vec3 vW; varying vec3 vC; varying vec3 vEm; varying vec4 vD; varying vec4 vT; varying vec3 vZ;
  void main(){ vN = normal; vC = color; vEm = aEm; vD = aD; vT = aT; vZ = aZ; vW = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`;
const SKIRT_VS = "attribute vec4 aC; varying vec3 vC; varying float vA; void main(){ vC = aC.rgb; vA = aC.a; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }";
const SKIRT_FS = `varying vec3 vC; varying float vA; void main(){ gl_FragColor = vec4(vC, vA);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;
const HEX_HEAD = `varying vec3 vN; varying vec3 vW; varying vec3 vC; varying vec3 vEm; varying vec4 vD; varying vec4 vT; varying vec3 vZ;
  uniform sampler2D uDet; uniform vec3 uSun; uniform vec3 uSunC; uniform vec3 uSky; uniform vec3 uGnd; uniform vec4 uHaze; uniform vec4 uFogC; uniform vec3 uRock; uniform float uHf; uniform float uDs;`;
const HEX_BODY = `
    vec3 n = normalize(vN); vec3 alb = vC; float crack = 0.0;
    #ifdef DETAIL
      vec4 d1 = texture2D(uDet, vW.xz * uDs), d2 = texture2D(uDet, vW.xz * uDs * 3.2 + 0.37);
      float rough = 0.35 + vD.w * 1.6;
      n = normalize(n + vec3(d1.g - 0.5 + (d2.g - 0.5) * 0.6, 0.0, d1.b - 0.5 + (d2.b - 0.5) * 0.6) * rough);
      alb *= 0.74 + 0.52 * (d1.r * 0.6 + d2.r * 0.4);
      crack = smoothstep(0.3, 0.04, d1.a) * 0.8 + smoothstep(0.22, 0.03, d2.a) * 0.45;
      alb *= 1.0 - 0.3 * smoothstep(0.4, 0.1, d1.a) * rough;
    #endif
    float steep = smoothstep(0.86, 0.55, n.y);
    alb = mix(alb, uRock * (0.6 + 0.5 * alb), steep * 0.6);
    vec3 v = normalize(cameraPosition - vW);
    float ndl = max(dot(n, uSun), 0.0), sh = vD.y;
    vec3 amb = mix(uGnd, uSky, n.y * 0.5 + 0.5) * vD.z;
    vec3 col = alb * (amb + uSunC * ndl * sh * 1.5);
    float fr = 1.0 - max(dot(n, v), 0.0);
    col += (uSky * 1.4 + uSunC * 0.25) * pow(fr, 3.0) * (0.25 + 0.75 * sh) * 0.5 * (0.4 + alb);
    col += uSunC * pow(max(dot(reflect(-uSun, n), v), 0.0), 18.0) * sh * 0.1 * (1.0 - steep);
    col += vEm * (0.1 + 1.5 * crack + 0.16 * smoothstep(0.7, 0.0, vD.x));
    col = mix(col, uHaze.rgb, clamp((uHaze.a - vW.y) * 0.3 / uHf, 0.0, 0.42));
    float fw0 = fwidth(vD.x), ln = smoothstep(0.955 - fw0, 0.955 + fw0, vD.x) * (1.0 - smoothstep(0.05, 0.22, fw0));
    col = mix(col, col * 0.55 + uSky * 0.1, ln * 0.55);
    float eg = smoothstep(0.66, 0.95, vD.x), nvd = step(vZ.y, -0.5);`;
const HEX_TAIL = `
    float dist = length(cameraPosition - vW);
    col = mix(col, uFogC.rgb, (1.0 - exp(-dist * uFogC.a)) * 0.9);
    col += vec3(0.25, 0.6, 0.85) * nvd * eg * 0.45;
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;
// 지역: 거점은 타일 단위 구역(육각 경계) · 안개는 타일 단위로 걷힌다
const RG_FS = `${HEX_HEAD}
  uniform vec4 uPt[12]; uniform float uPc[12]; uniform vec4 uVis[24];
  void main(){ ${HEX_BODY}
    vec2 tc = vT.xy, tn = vT.xy + vT.zw;
    for (int i = 0; i < 12; i++) {
      if (uPt[i].z <= 0.0) continue;
      float dA = length(tc - uPt[i].xy), dN = length(tn - uPt[i].xy), r = uPt[i].z, o = uPt[i].w;
      vec3 pc = o > 0.5 ? vec3(0.3, 0.86, 1.0) : o < -0.5 ? vec3(1.0, 0.4, 0.3) : vec3(1.0, 0.78, 0.4);
      vec3 lc = uPc[i] >= 0.0 ? vec3(0.3, 0.86, 1.0) : vec3(1.0, 0.4, 0.3);
      float inA = step(dA, r), inN = step(dN, r) * (1.0 - nvd), ri = r * (0.18 + 0.7 * abs(uPc[i])), iA = step(dA, ri), iN = step(dN, ri) * (1.0 - nvd), has = step(0.05, abs(uPc[i]));
      col = mix(col, pc, inA * 0.13); col += pc * inA * (1.0 - inN) * eg * 0.8 + lc * has * (iA * 0.07 + iA * (1.0 - iN) * eg * 0.5);
    }
    float vis = 0.0; for (int i = 0; i < 24; i++) { if (uVis[i].z > 0.0) vis = max(vis, 1.0 - smoothstep(uVis[i].z * 0.72, uVis[i].z, length(tc - uVis[i].xy))); }
    float g = dot(col, vec3(0.3, 0.5, 0.2)); col = mix(vec3(g) * 0.45 + vec3(0.004, 0.012, 0.03), col, 0.4 + 0.6 * vis);
    ${HEX_TAIL}`;
// 전역: 영토 = 타일 구역(가장 가까운 영토 자리) — 경계는 타일 가장자리를 따라 · 주인 빛깔 · 안개 · 고름 · 진입 불가 줄무늬. 상태는 작은 표(uSt: 영토 수 × 2)에서 읽는다
const TH_FS = `${HEX_HEAD}
  uniform float uN; uniform sampler2D uSt;
  void main(){ ${HEX_BODY}
    float z0 = floor(vZ.x + 0.5), z1 = floor(vZ.y + 0.5);
    vec4 a = texture2D(uSt, vec2((z0 + 0.5) / uN, 0.25)), b = texture2D(uSt, vec2((z0 + 0.5) / uN, 0.75));
    float vis = b.x, sel = b.y, bk = b.z, hi = b.w, df = step(0.5, abs(z1 - z0)), line = df * (1.0 - nvd) * eg, lineS = max(df, nvd) * eg, live = 1.0 - bk;
    float inner = 1.0 - smoothstep(0.0, 2.6, vZ.z + vD.x * 0.8);
    float g = dot(col, vec3(0.3, 0.5, 0.2)); col = mix(vec3(g) * 0.45 + vec3(0.004, 0.012, 0.03), col, 0.14 + 0.86 * vis);
    col = mix(col, a.rgb, (0.08 + 0.12 * inner) * min(1.0, vis * 2.0) * live);
    col += a.rgb * line * (0.22 + 0.6 * vis) * live * 1.5;
    col += vec3(1.0, 0.95, 0.72) * lineS * sel * 0.95 + vec3(1.0, 0.9, 0.6) * inner * sel * 0.14;
    col += vec3(1.0, 0.82, 0.4) * line * max(hi, 0.0) * 0.8 + vec3(1.0, 0.85, 0.45) * inner * max(hi, 0.0) * 0.12;
    col = mix(col, vec3(1.0, 0.3, 0.24) * (0.4 + 0.6 * ndl), inner * 0.38 * max(-hi, 0.0));
    float st = step(0.5, fract((vW.x + vW.z) / 8.0));
    col = mix(col, col * 0.5 + vec3(0.3, 0.05, 0.04) * (0.5 + 0.5 * st), bk * 0.75);
    col += vec3(0.8, 0.2, 0.15) * line * bk * 0.45;
    ${HEX_TAIL}`;
const BG_FS = `varying vec3 vN; varying vec3 vW; varying vec2 vU; uniform sampler2D uMap; uniform vec3 uSun; uniform vec4 uAtm;
  void main(){ vec3 n = normalize(vN), v = normalize(cameraPosition - vW); float l = dot(n, uSun), d = smoothstep(-0.1, 0.6, l); vec3 c = texture2D(uMap, vU).rgb * (0.07 + 1.0 * d);
    float fr = 1.0 - max(dot(n, v), 0.0); c += uAtm.rgb * uAtm.a * pow(fr, 2.6) * (0.3 + 0.7 * d); gl_FragColor = vec4(c, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;
const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// 값 잡음(CPU): 시드 · 좌표 → 0~1
const vn = (x, z, s) => { const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz, u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz), h = (a, b) => hsh(a * 73856093 ^ b * 19349663, s);
  return h(ix, iz) * (1 - u) * (1 - v) + h(ix + 1, iz) * u * (1 - v) + h(ix, iz + 1) * (1 - u) * v + h(ix + 1, iz + 1) * u * v; };
const fbm2 = (x, z, s, rough) => { let a = 0.55, f = 1, r = 0, n = 0; for (let o = 0; o < 4; o++) { r += a * vn(x * f, z * f, s + o * 31); n += a; a *= 0.42 + 0.3 * rough; f *= 2.05; } return r / n; };

// ══════════════════════════════════════════════════════════════════════════
//  TheaterMap — 전역 지도: 평면 위의 3D 지형(영토 구역) + 함대
// ══════════════════════════════════════════════════════════════════════════
export class TheaterMap extends FleetBase {
  constructor(renderer, q = "med") {
    super(renderer, q);
    this.p = -1; this.sid = null; this.sel = -1; this.selF = 0; this.hov = -1; this.drop = null; this.rej = null; this.pu = {}; this.stInit = 1; this.decKey = null; this.dec = []; this.sites = [];
    this.WW = FW.WORLD.W; this.WD = FW.WORLD.D; this.dMin = 70; this.dMax = this.dMax0 = 520; this.pMin = 0.55; this.pMax = 1.3; this.farD = 360; this.fireD = 380; this.spRef = 4; this.hAlt = 0.6;
    this.g = { cx: 0, cz: 0, yaw: 0, pitch: 0.92, d: 300 }; Object.assign(this, { cx: 0, cz: 0, yaw: 0, pitch: 0.92, d: 300 });
  }
  get diveT() { return this.dv && !this.dv.rise ? this.dv.t : -1; }
  get diveK() { return this.dv && !this.dv.rise ? this.dvK || 0 : 0; }
  setPlanet(p) { if (this.p === p) return; this.p = p; this.sid = null; this._unterr(); this.fr.clear(); this.clearFx(); }
  _zs(d) { return clamp(d / 190, 0.8, 2.2); }
  // 가장 가까운 영토 자리 둘(i1 · i2)과 거리
  _near(x, z, o) {
    let d1 = 1e9, d2 = 1e9, i1 = -1, i2 = -1; const S = this.sites;
    for (let i = 0; i < S.length; i++) { const s = S[i], d = Math.hypot(x - s.x, z - s.z); if (d < d1) { d2 = d1; i2 = i1; d1 = d; i1 = i; } else if (d < d2) { d2 = d; i2 = i; } }
    o.d1 = d1; o.d2 = d2; o.i1 = i1; o.i2 = i2; return o;
  }
  _bind(T) {
    const p = T.p, Q = this.Q, L = (this.L = LOOKS[p]), nP = T.S.length, all = [...T.S, ...T.BL], n = all.length, R = FW.WORLD;
    this.p = p; this.sid = T.sid; this._unterr(); this.fr.clear(); this.clearFx(); this.sel = -1; this.selF = 0; this.rej = null; this.decKey = null; this.stInit = 1; this.pu = {}; this.nP = nP; this.n = n;
    // 영토 자리 · 가장 가까운 이웃까지의 거리로 구역 반지름
    const S = (this.sites = all.map((s) => ({ x: s.p[0], z: s.p[1], r: 40, k: s.k })));
    for (let i = 0; i < n; i++) { let m = 1e9; for (let j = 0; j < n; j++) if (j !== i) m = Math.min(m, Math.hypot(S[i].x - S[j].x, S[i].z - S[j].z)); S[i].r = Math.max(22, m * 0.8); }
    this._look(p, 0);
    // 지형: 영토 종류에 따라 높낮이 · 빛깔이 정해진다 (경계에서 부드럽게 이어진다). 윤곽 = 영토 자리 둘레 + 잡음 (원형 영토가 아니라 일렁이는 대륙 윤곽)
    const ws = T.seed & 1023, no = {}, par = (i) => (i < nP ? TH_K[S[i].k] || TH_K.open : TH_B[S[i].k] || TH_B.crater), A0 = 9;
    const sp = (x, z) => { this._near(x, z, no); const k = sm(0, 16, (no.d2 - no.d1) * 0.5), w1 = 0.5 + 0.5 * k, a = par(no.i1), b = par(no.i2); return { a: a.a * w1 + b.a * (1 - w1), r: a.r * w1 + b.r * (1 - w1), b: (a.b || 0) * w1 + (b.b || 0) * (1 - w1), v: sm(S[no.i1].r * 0.9, S[no.i1].r * 1.2, no.d1), i1: no.i1, i2: no.i2, w1 }; };
    this.hf = (x, z) => { const q = sp(x, z), e = Math.min(1, (FW.WORLD.W / 2 - Math.abs(x)) / 30, (FW.WORLD.D / 2 - Math.abs(z)) / 30); let f = fbm2(x / 62 + 7, z / 62 + 3, ws, q.r), rg = Math.abs(fbm2(x / 30 + 11, z / 30 - 5, ws + 7, 1) - 0.5) * 2; f = f * (1 - 0.5 * q.r) + (1 - rg) * 0.5 * q.r; return Math.max(-3, ((f - 0.35) * q.a * A0 * (0.8 + q.v * 0.2) + q.b * A0 * 0.45 * (1 - q.v)) * (0.6 + 0.4 * Math.max(0, e))); };
    this.amp = A0 * 2.4;
    this.maskFn = (x, z) => { const e = Math.min(R.W / 2 - Math.abs(x), R.D / 2 - Math.abs(z)) + (vn(x / 13 + 1, z / 13 + 4, ws + 3) - 0.5) * 7; if (e < 0) return false; this._near(x, z, no); const wob = (vn(x / 21 + 5, z / 21 + 2, ws + 6) - 0.5) * 0.55 + (vn(x / 7 + 3, z / 7 + 9, ws + 8) - 0.5) * 0.16; return no.d1 < S[no.i1].r * (1.0 + wob) * 1.12; };
    const tg = Q.tg, f = Q.hx[0] / 1.73;
    const U = Object.assign(this._hexU(L, 0.0013, f), { uN: { value: n }, uSt: { value: null } });
    this.stD = new Float32Array(n * 8); const sd = this.stD;
    for (let i = 0; i < n; i++) sd[(n + i) * 4 + 2] = i < nP ? 0 : 1;
    const stT = (this.stT = new THREE.DataTexture(sd, n, 2, THREE.RGBAFormat, THREE.FloatType)); stT.magFilter = stT.minFilter = THREE.NearestFilter; stT.generateMipmaps = false; stT.needsUpdate = true; U.uSt.value = stT;
    const t0 = L.loC, t1 = L.hiC, rkc = L.rockC;
    this.terrM = this._terrain({ W: R.W, D: R.D, nx: tg[0], nz: tg[1], hf: this.hf, hex: Q.hx[0], mask: this.maskFn, zone: (x, z) => this._near(x, z, no).i1, uniforms: U, fs: TH_FS,
      tile: (t) => {
        const Sz = S[t.zone], T1 = TC[TKMAP[Sz.k] || Sz.k] || TC.open, pn = sm(0.25, 0.7, vn(t.x / 16 + 2, t.z / 16 + 6, ws + 5)), e = sm(0, 1, clamp((t.h + 3) / this.amp, 0, 1)), m = T1[1] * (0.6 + 0.4 * pn), tcl = T1[0] < 0 ? rkc : T1._c, nn = (0.86 + 0.28 * hsh(t.i, 77)) * (T1[0] < 0 ? 0.75 + 0.25 * e : 1);
        t.r = (t0[0] + (t1[0] - t0[0]) * e); t.g = (t0[1] + (t1[1] - t0[1]) * e); t.b = (t0[2] + (t1[2] - t0[2]) * e);
        t.r = (t.r + (tcl[0] - t.r) * m) * nn; t.g = (t.g + (tcl[1] - t.g) * m) * nn; t.b = (t.b + (tcl[2] - t.b) * m) * nn;
        const ek = 0.4 + 0.6 * pn; t.er = T1._e[0] * ek; t.eg = T1._e[1] * ek; t.eb = T1._e[2] * ek; t.ro = T1[4] + 0.2 * sm(0.3, 0.9, t.sl);
      } });
    this._bgPlanet(p, -1250, 640 + (p % 3) * 60, -2900, 900);
    this._scatter(T); this.resetView(true);
  }
  _scatter(T) {
    const dec = (this.dec = []), nP = this.nP, no = {}, S = this.sites, dn = this.Q.dec;
    const put = (i, kind, cnt, rad) => { const s = S[i]; let ok = 0; for (let t = 0; t < cnt * 8 && ok < cnt; t++) { const a = hsh(i * 31 + t, 5) * PI * 2, rr = Math.sqrt(hsh(i * 31 + t, 6)) * rad * s.r, x = s.x + Math.cos(a) * rr, z = s.z + Math.sin(a) * rr; this._near(x, z, no); if (no.i1 !== i || Math.abs(x) > this.WW / 2 - 6 || Math.abs(z) > this.WD / 2 - 6 || !this.maskFn(x, z)) continue; dec.push({ s: i, kind, x, z, sc: 0.5 + hsh(i * 31 + t, 7), sd: hsh(i * 31 + t, 8) }); ok++; } };
    for (let i = 0; i < nP; i++) {
      const k = T.S[i].k;
      if (k === "rock") put(i, "rock", Math.round(34 * dn), 0.7); else if (k === "debris") put(i, "deb", Math.round(30 * dn), 0.7); else if (k === "mine") put(i, "mine", Math.round(10 * dn), 0.6); else if (k === "relay") put(i, "relay", Math.round(3 * dn), 0.45); else if (k === "ice") put(i, "spire", Math.round(16 * dn), 0.6);
      else if (hsh(i, 99) < 0.5) put(i, "rock", Math.round(5 * dn), 0.7);
      if (T.S[i].hq) dec.push({ s: i, kind: "dock", x: S[i].x, z: S[i].z, sc: 1, sd: i });
    }
    for (let j = nP; j < this.n; j++) { const k = S[j].k; put(j, k === "ice" ? "spire" : "rock", Math.round(24 * dn), 0.75); }
  }
  reset() { this.selF = 0; this.fr.clear(); this.clearFx(); this.decKey = null; this.sel = -1; this.rej = null; this.stInit = 1; this.pu = {}; this.dv = null; }
  startIntro() { this.intro = 1; }
  reject(s) { this.rej = { s, t: 0 }; }
  // ── 영토 상태 → 셰이더 표 · 장식 ──
  _sync(T, dt) {
    const n = this.n, nP = this.nP, init = this.stInit; let key = "";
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
    for (let j = nP; j < n; j++) { this._lin((n + j) * 4, 1, 1 / 0.6, dt, init); this._lin((n + j) * 4 + 3, this.rej && this.rej.s === j ? -0.9 : 0, 1 / 0.35, dt, init); }
    this.stInit = 0; this.stT.needsUpdate = true;
    // 장식: 본 영토만
    if (this.decKey !== key) {
      this.decKey = key; const c = { rock: 0, spire: 0, mine: 0, relay: 0, dock: 0 }, IM = { rock: this.rock, deb: this.rock, spire: this.spire, mine: this.mineM, relay: this.relayM, dock: this.dockM }, CAP = { rock: 1400, deb: 1400, spire: 480, mine: 190, relay: 190, dock: 4 };
      const rc = new THREE.Color(RG_PAL[this.p][3]);
      for (const o of this.dec) {
        if (o.s < nP && !T.S[o.s].kn) continue; const nm = o.kind === "deb" ? "rock" : o.kind; if (c[nm] >= CAP[o.kind]) continue;
        _q.setFromAxisAngle(YAX, o.sd * 6.28); const h = this.hf(o.x, o.z);
        let y = h + 0.3, sc = 1;
        if (o.kind === "rock") { sc = 1.5 + o.sc * 3.4; y = h + sc * 0.2; _s.set(sc, sc * (0.9 + o.sd), sc); }
        else if (o.kind === "deb") { sc = 0.5 + o.sc * 1.0; y = h + 2.4 + o.sd * 3; _s.setScalar(sc); }
        else if (o.kind === "spire") { y = h - 0.4; _s.set(1.6 + o.sc * 1.6, 3.4 + o.sd * 7, 1.6 + o.sc * 1.6); }
        else if (o.kind === "mine") { y = h + 4.5 + o.sd * 2; _s.setScalar(3.4); }
        else if (o.kind === "relay") { y = h + 7 + o.sd * 2; _s.setScalar(3.6); }
        else { y = h + 7; _s.setScalar(5); }
        _m.compose(_v.set(o.x, y, o.z), _q, _s); const im = IM[o.kind]; im.setMatrixAt(c[nm], _m);
        if (o.kind === "rock" || o.kind === "deb") im.setColorAt(c[nm], _c.copy(rc).multiplyScalar(0.8 + o.sd * 0.6)); else if (o.kind === "spire") im.setColorAt(c[nm], _c.set(0xbfe8ff));
        c[nm]++;
      }
      for (const [k, im] of [["rock", this.rock], ["spire", this.spire], ["mine", this.mineM], ["relay", this.relayM], ["dock", this.dockM]]) { im.count = c[k]; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; }
    }
  }
  _lin(o, to, rate, dt, init) { const sd = this.stD, d = to - sd[o]; if (init || Math.abs(d) < 1e-4) sd[o] = to; else { const st = rate * dt * (d > 0 || o % 4 !== 3 ? 1 : 0.6); sd[o] += Math.abs(d) < st ? d : Math.sign(d) * st; } }

  // ── 시점 ──
  resetView(snap) {
    this.dv = null; const ft = this._fit(0.92, 1.0, 28); this.dMax = Math.max(this.dMax0, ft * 1.1); Object.assign(this.g, { cx: 0, cz: 0, yaw: 0, pitch: 0.92, d: ft }); this._clampG(); if (snap) Object.assign(this, { cx: this.g.cx, cz: this.g.cz, yaw: 0, pitch: this.g.pitch, d: this.g.d });
  }
  // 프리셋: all 전체 · near 내 함대 가까이
  preset(k) {
    this.dv = null; const g = this.g;
    if (k === "near" || k === "fleet") { const r = this.fr.get(0), s = this.T && this.T.S[this.sel >= 0 ? this.sel : 0]; const x = r ? r.P.x : s ? s.p[0] : 0, z = r ? r.P.z : s ? s.p[1] : 0; Object.assign(g, { cx: x, cz: z, pitch: 0.72, d: 130 }); }
    else this.resetView(false); this._clampG();
  }
  focusSector(i, snap, d) { const s = this.sites[i]; if (!s) return; this.dv = null; Object.assign(this.g, { cx: s.x, cz: s.z, pitch: 0.82, d: d || 150 }); this._clampG(); if (snap) Object.assign(this, { cx: this.g.cx, cz: this.g.cz, pitch: this.g.pitch, d: this.g.d }); }
  // 진입: 고른 영토로 빠르게 파고든다 (T초) · 복귀: 그 영토에서 물러나며 전체로
  dive(s, T = 0.9) { const o = this.sites[s]; if (!o) return; this._pre = { cx: this.g.cx, cz: this.g.cz, d: this.g.d, pitch: this.g.pitch }; this.dv = { a: { cx: this.cx, cz: this.cz, d: this.d, pitch: this.pitch }, b: { cx: o.x, cz: o.z, d: this.dMin * 0.62, pitch: 0.7 }, t: 0, T, rise: false }; this.vx = this.vz = 0; this.dvK = 0; }
  skipDive() { if (this.dv && !this.dv.rise) this.dv.t = this.dv.T; }
  cancelDive() { if (!this.dv || this.dv.rise) return; this.dv = null; const p = this._pre; if (p) Object.assign(this.g, p); }
  riseFrom(s) { const o = this.sites[s]; if (!o) return; const e = this._fit(0.92, 1.0, 28); this.dMax = Math.max(this.dMax0, e * 1.1); this.g.cx = 0; this.g.cz = 0; this.g.d = e; this.g.pitch = 0.92; this.dv = { a: { cx: o.x, cz: o.z, d: this.dMin * 0.62, pitch: 0.7 }, b: { cx: 0, cz: 0, d: e, pitch: 0.92 }, t: 0, T: 1.3, rise: true }; this.vx = this.vz = 0; }
  // ── 화면 ↔ 영토 · 함대 ──
  secScreen(s, out = {}) { const o = this.sites[s]; if (!o) { out.hide = true; out.z = 2; out.x = out.y = 0; return out; } this.toScreenP(_v4.set(o.x, this.hAt(o.x, o.z) + 4, o.z), out); out.hide = out.z > 1 || out.x < -40 || out.y < -40 || out.x > this.W + 40 || out.y > this.H + 40; return out; }
  fleetScreen(out = {}, id = 0) { const r = this.fr.get(id), f = this.T && this.T.F[id]; if (!r || !f || f.dead || r.k < 0.3) return null; this.toScreenP(_v4.copy(r.P).addScaledVector(YAX, (f.flag ? 5 : 3.4) * this.zs), out); return out.z > 1 ? null : out; }
  pickFleet(sx, sy, side = 0) {
    const T = this.T; if (!T) return -1; let best = -1, bd = 44; const o = {};
    for (const f of T.F) { if (f.dead || f.side !== side) continue; const r = this.fr.get(f.id); if (!r || r.k < 0.4) continue; this.toScreenP(r.P, o); if (o.z > 1) continue; const d = Math.hypot(o.x - sx, o.y - sy) - (f.flag ? 8 : 0); if (d < bd) { bd = d; best = f.id; } }
    return best;
  }
  // 화면 좌표 → 영토 번호 (없으면 -1). 진입 불가 영토는 T.S.length 이상의 번호
  pickSector(sx, sy) {
    const g = this.pickGround(sx, sy); if (!g || !this.maskFn || !this.maskFn(g.x, g.z)) return -1; const o = this._near(g.x, g.z, {}); return o.i1;
  }
  // 전역 사건(FW.step 이 쌓아 둔 T.ev) → 화면 효과
  events(T) {
    if (!this.sites.length) { T.ev.length = 0; return; }
    for (const e of T.ev) {
      if (e.t === "own") { const S = this.sites[e.s], P = _v.set(S.x, this.hAt(S.x, S.z) + 1.4, S.z); this._ringFx(P, 24, OWNC[e.own + 1], 1.8, 1); this._ringFx(P, 14, OWNC[e.own + 1], 1.2, 1); }
      else if (e.t === "warp") { const f = T.F[e.f]; if (f && (f.side === 0 || FW.visible(T, f.at))) { const t = this._slot(T, f); this.wq[f.id] = 1.9; const g = (this.pu[f.id] = this.pu[f.id] || { id: f.id, tg: -1, tT: 0 }); g.x = t.x; g.z = t.z; g.yaw = t.yaw; g.snap = 1; this._warpAt(new V3(t.x, this.hAt(t.x, t.z) + 6, t.z), f.side, f.flag); } }
      else if (e.t === "tac") {
        const s = e.s >= 0 ? this.sites[e.s] : null, col = e.side ? 0xff6a48 : e.k === "repair" ? 0x6fe08a : 0x7fe6ff;
        if (e.k === "strike" && s && (e.side === 0 || FW.visible(T, e.s))) {
          const gy = this.hAt(s.x, s.z) + 1.5;
          for (let i = 0; i < 7; i++) { const a = i * 0.9, rr = i ? 16 : 0, B = new V3(s.x + Math.cos(a) * rr, gy, s.z + Math.sin(a) * rr), A = new V3(B.x + 6, B.y + 70, B.z - 16); this._shot(1, A, B, e.side ? 0xff6030 : 0xffc860, 0.75, 0.5).t = -i * 0.09; this.later.push({ t: 0.1 + i * 0.09, f: () => { this._spr(0, B, 0, 0.3, 0, 1.0, 1.2, 5.4, e.side ? 0xff7040 : 0xffb050, 0.6); this._hit(B, 0xffd9a0, 2.4, 5); this._spr(1, B, 0, 0.5, 0, 2.2, 1.4, 4.4, 0x2a2420, 0.4, 0.2, 0.6); } }); }
          this._ringFx(new V3(s.x, gy, s.z), 26, e.side ? 0xff7040 : 0xffd070, 1.1, 1);
        } else if (s && e.side === 0) {
          const Cd = FW.CARDS[e.k], c2 = Cd && Cd.buff ? 0x6fe6c8 : 0xb08cff, G0 = new V3(s.x, this.hAt(s.x, s.z) + 1.5, s.z), A = G0.clone(); A.y += 80;
          this._shot(1, A, G0, c2, 0.7, 0.9); this._ringFx(G0, 28, c2, 1.3, 1); this._ringFx(G0, 16, c2, 0.9, 1);
        } else if (s) this._ringFx(new V3(s.x, this.hAt(s.x, s.z) + 1.4, s.z), 26, col, 1.3, 1);
      }
    }
    T.ev.length = 0;
  }
  _seen(T, f) { return FW.visible(T, f.at) || (f.to >= 0 && FW.visible(T, f.to)); }
  // 함대가 서야 할 자리 (영토 안: 아군은 왼쪽 호 · 적은 오른쪽 호 · 이동 중에는 두 영토 사이)
  _slot(T, f) {
    const rr = (i) => Math.max(12, Math.min(this.sites[i].r * 0.5, 22)), at = this.sites[f.at];
    const pos = (i, ff) => { const S = this.sites[i], idle = T.F.filter((e) => !e.dead && e.side === ff.side && e.at === i && e.to < 0), k = Math.max(0, idle.indexOf(ff)), m = Math.max(1, idle.length), base = ff.side ? 0 : PI, ang = base + (k - (m - 1) / 2) * 0.72 * (ff.side ? 1 : -1), rd = rr(i) * (m > 1 || ff.flag ? 1 : 0.8); return { x: S.x + Math.cos(ang) * rd, z: S.z + Math.sin(ang) * rd }; };
    const a = pos(f.at, f);
    if (f.to >= 0) { const S = this.sites[f.to], b = { x: S.x + (f.side ? 1 : -1) * rr(f.to) * 0.8, z: S.z }, e = ease(f.pg); const dx = b.x - a.x, dz = b.z - a.z; return { x: a.x + dx * e, z: a.z + dz * e, yaw: Math.atan2(dx, dz), mv: 1 }; }
    return { x: a.x, z: a.z, yaw: f.side ? -PI / 2 : PI / 2, mv: 0 };
  }
  // 전역 함대 → 유닛 모양 객체 (자리는 스프링으로 따라간다 · 기수는 선회 속도 제한)
  _pseudo(dt, T) {
    const U = [];
    for (const f of T.F) {
      const t = this._slot(T, f), g = (this.pu[f.id] = this.pu[f.id] || { x: t.x, z: t.z, yaw: t.yaw, id: f.id, tg: -1, tT: 0, snap: 1 });
      const dead = !!f.dead; let tyaw = t.yaw, eng = 0;
      if (!dead && f.to < 0 && f.eng > 0) {
        eng = 1; g.tT -= dt; const E = T.F.filter((e) => !e.dead && e.side !== f.side && e.at === f.at && e.to < 0);
        if (g.tT <= 0 || !E.some((e) => e.id === g.tg)) { g.tg = E.length ? E[(Math.random() * E.length) | 0].id : -1; g.tT = 2 + Math.random() * 2; }
        const e = g.tg >= 0 && this.pu[g.tg]; if (e) tyaw = Math.atan2(e.x - g.x, e.z - g.z);
      } else g.tg = -1;
      if (g.snap) { g.x = t.x; g.z = t.z; g.yaw = tyaw; g.snap = 0; g.sp = 0; g.yr = 0; }
      const k = 1 - Math.exp(-dt * 3), px = g.x, pz = g.z; g.x += (t.x - g.x) * k; g.z += (t.z - g.z) * k;
      const CS = CLS[f.flag ? "flag" : CLK[f.id % 3]], da = wrapPI(tyaw - g.yaw), st = clamp(da, -CS.turn * dt, CS.turn * dt); g.yaw += st; g.yr += (st / Math.max(dt, 1e-3) - g.yr) * Math.min(1, dt * 4);
      g.sp = dt > 0 ? (Math.hypot(g.x - px, g.z - pz) / dt) : 0;
      Object.assign(g, { side: f.side, flag: f.flag, hp: Math.max(0, f.str), dead, mode: f.to >= 0 ? "mv" : "hold", eng, fg: eng ? g.tg : -1, fgT: eng ? 1 : 0 });
      U[f.id] = g;
    }
    return U;
  }
  // 대권 대신 직선 점선 (땅을 따라간다)
  _lanes(T) {
    for (const a of T.S) for (const j of a.nb) if (j > a.i) {
      const b = T.S[j]; if (!a.kn || !b.kn) continue; const A = this.sites[a.i], B = this.sites[j], c = a.own === 1 && b.own === 1 ? [0.12, 0.38, 0.5] : a.own === -1 && b.own === -1 ? [0.5, 0.16, 0.1] : [0.34, 0.3, 0.18], L = Math.hypot(B.x - A.x, B.z - A.z), ux = (B.x - A.x) / L, uz = (B.z - A.z) / L, m = Math.min(16, L * 0.3);
      this.dots(A.x + ux * m, A.z + uz * m, B.x - ux * m, B.z - uz * m, c, 3, 3.4, 1.0);
    }
  }
  _skirmish(dt, T) {
    if (this.Q.fxm < 0.6 && this.d > 250) return; let n = 0;
    for (const S of T.S) {
      if (!S.eg || !FW.visible(T, S.i) || n >= 4) continue; let k = this.sk.get(S.i); if (k === undefined) k = Math.random() * 1.5; k -= dt; n++;
      if (k <= 0) {
        k = 1.4 + Math.random() * 1.6; const s = this.sites[S.i], gy = this.hAt(s.x, s.z) + 6;
        if (this.fru.intersectsSphere(_sph.set(_v5.set(s.x, gy, s.z), 18))) {
          const a = Math.random() * PI * 2, rr = 8 + Math.random() * 18, B = new V3(s.x + Math.cos(a) * rr, gy, s.z + Math.sin(a) * rr), A = new V3(s.x - Math.cos(a) * rr * 0.6, gy + 1, s.z - Math.sin(a) * rr * 0.6);
          this._shot(1, A, B, Math.random() < 0.5 ? 0x7fd8ff : 0xff8a60, 0.9, 0.2); this.later.push({ t: 0.6, f: () => { this._hit(B, 0xffb060, 1.5, 3); this._spr(1, B, 0, 0.4, 0, 1.6, 0.6, 2.2, 0x2a2420, 0.3, 0.1, 0.6); } });
        }
      }
      this.sk.set(S.i, k);
    }
  }
  // 한 프레임. T = 전역(FW.step 이 굴린다)
  frame(dt, rect, W, H, T) {
    this.rect = rect; this.W = W; this.H = H; this.t += dt; this.T = T;
    if (T && T.sid !== this.sid) this._bind(T);
    if (!this.terrM) return;
    this._camFlat(dt, (id) => { const g = this.pu[id]; return g && !g.dead ? g : null; });
    this._sync(T, dt); this._timers(dt); this._begin();
    const rs = clamp(this.d / 200, 0.9, 1.7), hs = this.zs;
    this._lanes(T);
    for (const s of T.S) {
      if (!s.kn) continue; const o = this.sites[s.i], gy = this.hAt(o.x, o.z) + 0.8, on = s.i === this.sel, R0 = Math.min(o.r * 0.3, 13) * rs;
      this.hexr(o.x, gy, o.z, R0, _c.set(OWNC[s.own + 1]).multiplyScalar(on ? 0.9 : 0.42));
      this.hexr(o.x, gy, o.z, R0 * Math.max(0.12, Math.abs(s.c) / 100) * 0.86, _c.set(s.c >= 0 ? OWNC[2] : OWNC[0]).multiplyScalar(0.3));
      if (on) this.hexr(o.x, gy + 0.04, o.z, R0 * 1.14, _c.set(0xe8f6ff).multiplyScalar(0.8));
      if (s.hq) this.hexr(o.x, gy + 0.08, o.z, R0 * 1.26, _c.set(OWNC[s.own + 1]).multiplyScalar(0.3));
      { let nb = 0, nd = 0; for (const k in s.fx) if (s.fx[k] > T.t && FW.CARDS[k]) { if (FW.CARDS[k].buff) nb++; else nd++; }
        if (nb) this.hexr(o.x, gy + 0.12, o.z, R0 * 0.84, _c.set(0x6fe6c8).multiplyScalar(0.3 + 0.12 * Math.min(nb, 3)));
        if (nd) this.hexr(o.x, gy + 0.12, o.z, R0 * 0.74, _c.set(0xb08cff).multiplyScalar(0.3 + 0.12 * Math.min(nd, 3))); }
      if (this.drop && this.drop[s.i]) this.hexr(o.x, gy + 0.16, o.z, R0 * 1.2, _c.set(0xffe9a8).multiplyScalar(s.i === this.hov ? 1 : 0.4));
      if (s.hq) { _v2.set(o.x, gy, o.z); _v3.set(o.x, gy + 20, o.z); const cc = _c.set(OWNC[s.own + 1]); this.seg(_v2, _v3, cc.r * 0.7, cc.g * 0.7, cc.b * 0.7); this.glow(_v3, 4.4 * hs, OWNC[s.own + 1], 0.5); }
    }
    // 마지막으로 본 적 함대의 행선지(보이지 않는 영토): 흐린 점선 육각
    if (T.br) for (const gh of T.br.ghost) { const k = 1 - (T.t - gh.t) / 28; if (k > 0 && !FW.visible(T, gh.s)) { const o = this.sites[gh.s], rr = 15 * rs, gy = this.hAt(o.x, o.z) + 1.2; for (let q = 0; q < 6; q++) { const a0 = (q * PI) / 3, a1 = a0 + PI / 3; _v2.set(o.x + Math.sin(a0) * rr, gy, o.z + Math.cos(a0) * rr); _v3.set(o.x + Math.sin(a1) * rr, gy, o.z + Math.cos(a1) * rr); this.seg(_v2, _v3, 0.55 * k, 0.16 * k, 0.1 * k); } } }
    const U = this._pseudo(dt, T);
    this._units(dt, U, { show: (u) => u.side === 0 || this._seen(T, T.F[u.id]) });
    // 이동 표시: 가는 영토까지 점선 + 화살촉 (아군은 늘 · 적은 행선지를 정찰한 경우만 — 아니면 위치와 규모만)
    for (const f of T.F) {
      if (f.dead || f.to < 0 || f.id === 0) continue; const r = this.fr.get(f.id); if (!r || r.k < 0.3 || !(f.side === 0 || FW.scanned(T, f))) continue;
      const S = this.sites[f.to], cr = f.side ? [0.7, 0.2, 0.12] : [0.15, 0.55, 0.7]; this._arrowTo(r.P.x, r.P.z, S.x, S.z, cr, 2.2, 14, rs);
    }
    // 내 함대: 고르면 발밑에 흰 고리 · 정한 임무의 경로(금빛 점선 + 화살촉)와 목표 영토 고리
    { const r0 = this.fr.get(0), f0 = T.F[0];
      if (r0 && f0 && !f0.dead && r0.k > 0.05) {
        const gp = this.hAt(r0.P.x, r0.P.z) + 0.9;
        if (this.selF) { this.ring(r0.P.x, gp, r0.P.z, 8.4 * hs * r0.k, _c.set(0xe8f6ff).multiplyScalar(0.85)); this.ring(r0.P.x, gp + 0.04, r0.P.z, 10 * hs * r0.k, _c.set(0xffe9a8).multiplyScalar(0.6)); }
        if (T.ord) {
          const path = FW.ordPath(T), gold = [1, 0.82, 0.3]; let px = r0.P.x, pz = r0.P.z;
          for (let q = 0; q < path.length; q++) { const D = this.sites[path[q]]; if (q === path.length - 1) this._arrowTo(px, pz, D.x, D.z, gold, 2.4, 16, rs * 1.2); else this.dots(px, pz, D.x, D.z, gold, 3.6, 3.2, 2.4); px = D.x; pz = D.z; }
          const G = this.sites[T.ord.goal]; this.hexr(G.x, this.hAt(G.x, G.z) + 1.6, G.z, 26 * rs, _c.set(0xffd25a).multiplyScalar(0.9)); this.hexr(G.x, this.hAt(G.x, G.z) + 1.62, G.z, 22 * rs, _c.set(0xffd25a).multiplyScalar(0.35));
        }
      } }
    this._fxRings(); this._swarm(dt, U); this._skirmish(dt, T); this._end(dt); this._drawFx(dt);
  }
  // 점선 + 화살촉 (목표 앞 m 에서 끝난다)
  _arrowTo(ax, az, bx, bz, c, lift, m, sz) {
    const L = Math.hypot(bx - ax, bz - az); if (L < 1) return; const ux = (bx - ax) / L, uz = (bz - az) / L, ex = bx - ux * m, ez = bz - uz * m; this.dots(ax, az, ex, ez, c, 3.4, 3.2, lift);
    const y = this.hAt(ex, ez) + lift; _v2.set(ex, y, ez); for (const sg of [-1, 1]) { _v3.set(ex - ux * 5 * sz - uz * sg * 3.2 * sz, y, ez - uz * 5 * sz + ux * sg * 3.2 * sz); this.seg(_v2, _v3, c[0], c[1], c[2]); }
  }
}

// ══════════════════════════════════════════════════════════════════════════
//  RegionMap — 지역 전투 맵: 아주 넓은 평면 + 3D 지형 위의 실시간 함대전 (함장의 지휘 시점)
// ══════════════════════════════════════════════════════════════════════════
export class RegionMap extends FleetBase {
  constructor(renderer, q = "med") {
    super(renderer, q);
    this.regional = true; this.R = null; this.rid = null; this.selIds = []; this.cmd = ""; this.gs = null; this.hg = null;
    this.WW = RB.W; this.WD = RB.D; this.dMin = 52; this.dMax = this.dMax0 = 950; this.pMin = 0.24; this.pMax = 1.45; this.farD = 330; this.fireD = 950; this.spRef = RB.SPD * 0.8; this.hAlt = 0.6;
    this.cx = 0; this.cz = 0; this.yaw = 0; this.pitch = 0.55; this.d = 600; this.g = { cx: 0, cz: 0, yaw: 0, pitch: 0.55, d: 600 };
    this.sunR = this.sunV; this.uPt = Array.from({ length: 12 }, () => new THREE.Vector4()); this.uPc = new Float32Array(12); this.uVis = Array.from({ length: 24 }, () => new THREE.Vector4());
  }
  _zs(d) { return clamp(d / 96, 1, 4.6); }
  bind(T) {
    const R = T.rb, p = T.p, L = (this.L = LOOKS[p]), Q = this.Q, rg = Q.rg;
    this.R = R; this.T = T; this.rid = R.ws + ":" + R.s; this._unterr(); this.fr.clear(); this.clearFx(); this.wq = {}; this.selIds = []; this.cmd = ""; this.followId = -1; this.rpt = null;
    this._look(p, R.ws & 7);
    this._bgPlanet(p, -1250, 640 + (p % 3) * 60, -2900, 900);
    // 지형
    const W = RB.W, D = RB.D, HS = 1.5, amp = FW.rbAmp(R) * 1.2 * HS, f = Q.hx[1] / 1.73, ws = R.ws & 1023, kk = TKMAP[R.k] || R.k, T1 = TC[kk] || TC.open, t0 = L.loC, t1 = L.hiC, rkc = L.rockC;
    const U = Object.assign(this._hexU(L, 0.0006, f), { uPt: { value: this.uPt }, uPc: { value: this.uPc }, uVis: { value: this.uVis } });
    this.maskFn = (x, z) => Math.min(W / 2 - Math.abs(x), D / 2 - Math.abs(z)) + (vn(x / 34 + 2, z / 34 + 7, ws + 3) - 0.5) * 16 + (vn(x / 11, z / 11 + 3, ws + 4) - 0.5) * 6 > 2;
    this.terrM = this._terrain({ W, D, nx: rg[0], nz: rg[1], hf: (x, z) => FW.rbHeight(R, x, z) * HS, hex: Q.hx[1], mask: this.maskFn, uniforms: U, fs: RG_FS,
      tile: (t) => {
        const pn = sm(0.42, 0.62, vn(t.x / 52 + 4, t.z / 52 + 1, ws + 5)), T2 = pn > 0.5 || kk === "rock" ? T1 : TC.open, e = sm(0, 1, clamp(t.h / amp, 0, 1)), m = T2[1] * (0.7 + 0.3 * pn), tcl = T2[0] < 0 ? rkc : T2._c, nn = (0.86 + 0.28 * hsh(t.i, 77)) * (T2[0] < 0 ? 0.75 + 0.25 * e : 1);
        t.r = t0[0] + (t1[0] - t0[0]) * e; t.g = t0[1] + (t1[1] - t0[1]) * e; t.b = t0[2] + (t1[2] - t0[2]) * e;
        t.r = (t.r + (tcl[0] - t.r) * m) * nn; t.g = (t.g + (tcl[1] - t.g) * m) * nn; t.b = (t.b + (tcl[2] - t.b) * m) * nn;
        t.er = T2._e[0]; t.eg = T2._e[1]; t.eb = T2._e[2]; t.ro = T2[4] + 0.2 * sm(0.3, 0.9, t.sl);
      } });
    this._decorR(R, T);
    this.rpt = null; this.intro = 1; this.resetView(true);
  }
  _decorR(R, T) {
    const rq = this.Q, K = R.k, rc = new THREE.Color(RG_PAL[R.p][3]), W = RB.W, D = RB.D, seed = R.ws;
    const kmul = K === "rock" || K === "debris" ? 1.7 : K === "ice" || K === "shade" || K === "dust" ? 1.2 : K === "open" || K === "cloud" || K === "lane" ? 0.6 : 1;
    const farFrom = (x, z, m) => R.P.every((q) => Math.hypot(q.x - x, q.z - z) > RB.RP + m);
    let n = 0, ns = 0; const nr = Math.min(1450, Math.round(rq.rock * kmul * 1.1)), nsp = Math.round(rq.rock * 0.28 * kmul);
    for (let i = 0; i < nr * 2 && n < nr; i++) {
      const x = (hsh(i, seed + 1) - 0.5) * (W - 20), z = (hsh(i, seed + 2) - 0.5) * (D - 20); if (!farFrom(x, z, 8) || !this.maskFn(x, z)) continue;
      const sc = 2 + Math.pow(hsh(i, seed + 3), 2.4) * 8, h = this.hAt(x, z); _q.setFromAxisAngle(YAX, hsh(i, seed + 4) * 6.28); _m.compose(_v.set(x, h + sc * 0.12, z), _q, _s.set(sc * (0.8 + hsh(i, 5) * 0.5), sc * (0.55 + hsh(i, seed + 6) * 0.7), sc * (0.8 + hsh(i, 7) * 0.5)));
      if ((K === "ice" || K === "shade") && i % 3 === 0 && ns < nsp) { _s.set(2 + hsh(i, 8) * 2, 5 + hsh(i, 9) * 11, 2 + hsh(i, 8) * 2); _m.compose(_v.set(x, h - 0.6, z), _q, _s); this.spire.setMatrixAt(ns, _m); this.spire.setColorAt(ns++, _c.set(0xbfe8ff)); continue; }
      this.rock.setMatrixAt(n, _m); this.rock.setColorAt(n++, _c.copy(rc).multiplyScalar(0.85 + hsh(i, 10) * 0.55));
    }
    this.rock.count = n; this.rock.instanceMatrix.needsUpdate = true; if (this.rock.instanceColor) this.rock.instanceColor.needsUpdate = true;
    this.spire.count = ns; this.spire.instanceMatrix.needsUpdate = true; if (this.spire.instanceColor) this.spire.instanceColor.needsUpdate = true;
    if (K === "mine") { let m = 0; for (let i = 0; i < 160 && m < 60; i++) { const x = (hsh(i, seed + 21) - 0.5) * (W - 40), z = (hsh(i, seed + 22) - 0.5) * (D - 40); if (!farFrom(x, z, 10)) continue; _m.compose(_v.set(x, this.hAt(x, z) + 8 + hsh(i, 5) * 4, z), _q.identity(), _s.setScalar(6)); this.mineM.setMatrixAt(m++, _m); } this.mineM.count = m; this.mineM.instanceMatrix.needsUpdate = true; }
    if (K === "relay") { let m = 0; for (let i = 0; i < 80 && m < 10; i++) { const x = (hsh(i, seed + 31) - 0.5) * (W - 60), z = (hsh(i, seed + 32) - 0.5) * (D - 60); if (!farFrom(x, z, 14)) continue; _m.compose(_v.set(x, this.hAt(x, z) + 12, z), _q.setFromAxisAngle(YAX, hsh(i, 3) * 6), _s.setScalar(7)); this.relayM.setMatrixAt(m++, _m); } this.relayM.count = m; this.relayM.instanceMatrix.needsUpdate = true; }
    for (let k = 0; k < 2; k++) { const q = R.P[k]; _m.compose(_v.set(q.x, this.hAt(q.x, q.z) + 14, q.z), _q.identity(), _s.setScalar(9)); this.dockM.setMatrixAt(k, _m); } this.dockM.count = 2; this.dockM.instanceMatrix.needsUpdate = true;
  }
  // ── 시점 ──
  resetView(snap) {
    this.followId = -1; this.dv = null; if (!this.R) return;
    const ft = this._fit(0.55, 1.0, 10); this.dMax = Math.max(this.dMax0, ft * 1.12); Object.assign(this.g, { cx: 0, cz: 0, yaw: 0, pitch: 0.55, d: ft * 1.0 }); this._clampG();
    if (snap) Object.assign(this, { cx: this.g.cx, cz: this.g.cz, yaw: this.g.yaw, pitch: this.g.pitch, d: this.g.d });
  }
  // 프리셋: all 전체 · near 내 함대 가까이 · follow 선택한 함대 따라가기
  preset(k) {
    const g = this.g, R = this.R; if (!R) return; this.followId = -1; this.dv = null;
    const mine = () => { const s = this.selIds.length ? R.U[this.selIds[0]] : null; return s && !s.dead ? s : R.U.find((x) => !x.side && !x.dead && x.flag) || R.U.find((x) => !x.side && !x.dead); };
    if (k === "near") { const u = mine(); Object.assign(g, { pitch: 0.62, d: 130 }); if (u) { g.cx = u.x; g.cz = u.z; } }
    else if (k === "follow") { const u = mine(); if (u) { this.followId = u.id; g.d = Math.min(g.d, 150); g.pitch = 0.6; } }
    else if (k === "top") Object.assign(g, { cx: 0, cz: 0, pitch: 1.3, d: this._fit(1.3, 0.95, 26) * 0.98, yaw: 0 });
    else this.resetView(false); this._clampG();
  }
  rotate(da, de) { const g = this.g; g.yaw += da; g.pitch += de; this._clampG(); this.yaw = g.yaw; this.pitch = g.pitch; }
  // 화면 좌표 → 함대 (side 0 아군 · 1 보이는 적). 없으면 -1
  pickUnit(sx, sy, side) {
    const R = this.R; if (!R) return -1; let best = -1, bd = 46; const o = {};
    for (const u of R.U) { if (u.dead || u.side !== side || (side && !R.vis[u.id])) continue; const r = this.fr.get(u.id); if (!r || r.k < 0.4) continue; this.toScreenP(_v4.copy(r.P), o); const d = Math.hypot(o.x - sx, o.y - sy) - (u.flag ? 10 : 0); if (d < bd) { bd = d; best = u.id; } }
    return best;
  }
  pickPoint(sx, sy) {
    const R = this.R; if (!R) return -1; const g = this.pickGround(sx, sy); let best = -1, bd = RB.RP + 10;
    if (g) for (const q of R.P) { const d = Math.hypot(q.x - g.x, q.z - g.z); if (d < bd) { bd = d; best = q.i; } }
    return best;
  }
  ptScreen(i, out = {}) { const q = this.R && this.R.P[i]; if (!q) { out.z = 2; return out; } this.toScreenP(_v4.set(q.x, this.hAt(q.x, q.z) + 22, q.z), out); return out; }
  unitScreen(id, out = {}) { const r = this.fr.get(id); if (!r) { out.z = 2; return out; } this.toScreenP(_v4.copy(r.P).addScaledVector(YAX, 6 * this.zs), out); return out; }
  // 전투 사건 → 효과 (격침은 잔해 연출이 따로 맡는다)
  eventsR(R) {
    for (const e of R.ev) {
      if (e.t === "warp") { const u = R.U[e.u]; if (u) { this.wq[e.u] = 1.9; this._warpAt(new V3(u.x, this.hAt(u.x, u.z) + 6 * this.zs, u.z), u.side, u.flag); } }
      else if (e.t === "pt") { const q = R.P[e.i], P = new V3(q.x, this.hAt(q.x, q.z) + 1.4, q.z); this._ringFx(P, 40, OWNC[e.own + 1], 1.8, 1); this._ringFx(P, 24, OWNC[e.own + 1], 1.2, 1); }
    }
    R.ev.length = 0;
  }
  // 한 프레임. T = 전역 (T.rb = 지역 전투)
  frameR(dt, rect, W, H, T) {
    this.rect = rect; this.W = W; this.H = H; this.t += dt; this.T = T; const R = T.rb; if (!R) return;
    if (this.rid !== R.ws + ":" + R.s) this.bind(T);
    this._camFlat(dt, (id) => { const u = R.U[id]; return u && !u.dead ? u : null; });
    this._timers(dt); this.eventsR(R); this._begin();
    const hs = this.zs, rs = clamp(this.d / 120, 1, 4.2), SA = _v2, SB = _v3;
    // 거점: 기둥빛 · 고리 효과는 지형 셰이더가 그린다
    R.P.forEach((q, i) => { const c = OWNC[q.own + 1], cc = _c.set(c), k = 0.55 + 0.4 * Math.abs(q.c) / 100, qh = this.hAt(q.x, q.z); SA.set(q.x, qh + 0.3, q.z); SB.set(q.x, qh + 34 * Math.sqrt(hs), q.z); this.seg(SA, SB, cc.r * k, cc.g * k, cc.b * k); this.glow(SB, 3.4 * hs * (q.base ? 1.3 : 1), c, 0.55);
      this.uPt[i].set(q.x, q.z, RB.RP, q.own); this.uPc[i] = q.c / 100; });
    for (let i = R.P.length; i < 12; i++) this.uPt[i].set(0, 0, 0, 0);
    let nv = 0; for (const u of R.U) if (!u.dead && !u.side && nv < 11) this.uVis[nv++].set(u.x, u.z, RB.VIS, 0); for (const q of R.P) if (q.own === 1 && nv < 24) this.uVis[nv++].set(q.x, q.z, RB.RP + 34, 0); for (let i = nv; i < 24; i++) this.uVis[i].set(0, 0, 0, 0);
    if (R.scan > R.t) for (let i = 0; i < 24; i++) if (!this.uVis[i].z) { this.uVis[i].set(0, 0, 900, 0); break; }
    this._orders(R, rs, hs);
    this._units(dt, R.U, { show: (u) => !u.dead && (u.side === 0 || !!R.vis[u.id]) });
    this._fxRings(); this._swarm(dt, R.U); this._end(dt); this._drawFx(dt);
  }
  // 내 함대의 선택 · 명령 표시 (화면 밖이어도 그린다)
  _orders(R, rs, hs) {
    const sel = new Set(this.selIds), pend = R.pend || {};
    for (const u of R.U) {
      if (u.side !== 0 || u.dead) continue;
      const isSel = sel.has(u.id), gp = this.hAt(u.x, u.z) + 0.55;
      const SC = _c.set(isSel ? 0xe8f6ff : SIDE[0]); if (isSel) { this.ring(u.x, gp + 0.1, u.z, (u.flag ? 9 : 6.6) * hs * 0.8, SC.multiplyScalar(0.9)); this.ring(u.x, gp + 0.14, u.z, (u.flag ? 10.4 : 7.8) * hs * 0.8, _c.set(0xffe9a8).multiplyScalar(0.55)); }
      const draw = (c, col, pendF) => {
        let dx = c.tx, dz = c.tz; if (c.mode === "atk" && c.tgt >= 0 && R.U[c.tgt] && !R.U[c.tgt].dead && R.vis[c.tgt]) { dx = R.U[c.tgt].x; dz = R.U[c.tgt].z; } else if (c.mode === "atk" && c.tp >= 0) { dx = R.P[c.tp].x; dz = R.P[c.tp].z; }
        if (c.mode === "hold" || (c.mode !== "def" && Math.hypot(dx - u.x, dz - u.z) < 8)) return;
        let fx = u.x, fz = u.z; const pa = c.path || (pendF ? null : u.path); if (pa && pa.length && !pendF) { for (const w of pa) { this.dots(fx, fz, w[0], w[1], col, 6, 5, 1.2); fx = w[0]; fz = w[1]; } }
        this.dots(fx, fz, dx, dz, col, 6, 5, 1.2); this.ring(dx, this.hAt(dx, dz) + 0.7, dz, (c.mode === "atk" ? 7 : 5.2) * rs, _c.set(col[0] > 0.9 ? 0xffd25a : c.mode === "atk" ? 0xff7a50 : c.mode === "rep" ? 0xffc060 : c.mode === "def" ? 0x6fe6c8 : 0x4fd8ff).multiplyScalar(pendF ? 0.9 : 0.5));
      };
      const CC = { move: [0.18, 0.62, 0.78], atk: [0.82, 0.32, 0.2], def: [0.24, 0.72, 0.58], rep: [0.82, 0.62, 0.22], hold: [0, 0, 0] };
      if (pend[u.id]) draw(pend[u.id], [1, 0.82, 0.3], true); else if (u.mode !== "hold") draw(u, CC[u.mode] || CC.move, false);
      if (u.mode === "def" || (pend[u.id] && pend[u.id].mode === "def")) this.ring(u.mode === "def" ? u.x : pend[u.id].tx, gp + 0.05, u.mode === "def" ? u.z : pend[u.id].tz, 10 * hs * 0.8, _c.set(0x6fe6c8).multiplyScalar(0.35));
    }
  }
}
