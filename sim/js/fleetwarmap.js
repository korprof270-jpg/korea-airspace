// 함대전 행성 맵(3D) — 세로로 긴 육각 지형과 그 위의 함대, 뒤에 떠 있는 거대한 행성을 그린다 (fleetwarui.js 가 쓴다)
//  · 지형: 타일 2520칸을 고도가 있는 입체 면으로 잇는다(타일 가운데 = 그 타일 고도, 모서리 = 맞닿은 세 타일의 평균 → 끊김 없는 면). 10줄씩 묶은 조각 9개(시야 밖 조각은 그리지 않는다)
//    빛깔은 정점 색(행성 바탕 두 색 + 지형 종류), 질감은 캔버스에 그린 잡음 한 장(밝기 + 법선), 해 그림자·골짜기 그늘은 만들 때 정점에 구워 둔다. 림라이트 · 골안개 · 먼 안개는 셰이더
//    안개(탐색)는 57 × 90 무늬 한 장을 부드럽게 바꿔 가며 입힌다. 표시(배치 구역 · 카드 범위 · 목적지 · 포격 예고)는 28 × 90 무늬 한 장
//  · 장식: 바위·잔해 / 얼음 기둥 / 기뢰 / 수리 정거장 / 중계 위성 / 구름 덩이 — 종류마다 InstancedMesh 하나. 못 본 타일의 장식은 그리지 않는다
//  · 함선: 주 전함 = megaShip(양쪽 한 척씩) · 기함 = 순양함 선체를 InstancedMesh 로(편마다 4회: 금속 · 무광 · 발광 · 분사 불꽃/항해등). 등불은 늘 같은 밝기
//    드론: 기함마다 편대 하나(품질에 따라 12 · 22 · 36기) — 양쪽 모두 InstancedMesh 둘(몸체 · 분사 빛)에 담는다. 평소엔 기함 곁 대형, 교전하면 떼 지어 표적으로 날아가 돈다
//    편대 전력(sq)이 줄면 드론 수도 준다
//  · 포화: 빔 · 예광탄 · 굽어 날아가는 미사일(연기 꼬리) · 폭발(빛 덩이 + 불티 + 연기 + 번지는 고리). 모두 한 번 그리고 사그라진다 — 화면 전체 섬광·점멸·반복 없음
//  · 배경: 성운(셰이더로 한 번 구워 둔 무늬) · 별 · 먼 해 · 대기 테두리가 빛나는 행성(Saturn 은 고리와 고리에 드리운 그림자)
//  · 시점: 맵 위 한 점을 바라보며 돈다 — 옮기기(pan) · 돌리기/기울이기(rotate) · 확대(zoomBy) · 처음으로(resetView)
//  · 품질(낮음 · 보통 · 높음): 드론 수 · 지형 분할 · 질감 · 별 · 구름 덩이 · 불티 수가 달라진다. 따로 캔버스를 만들지 않는다: 게임 렌더러로 이 장면을 그린다 (main.js → ui.fwFrame)
import * as THREE from "../vendor/three.module.min.js";
import * as FW from "./fleetwarcore.js";
import { planetTexture, ringTexture, ringGeo } from "./fleetwarholo.js";
import { allyShip, eiaShip, megaShip } from "./fleetmodels.js";
import { toonMat } from "./toon.js";

const V3 = THREE.Vector3, PI = Math.PI, NT = FW.NT, MW = FW.MW, MH = FW.MH, XM = FW.XM, ZM = FW.ZM;
const QN = {
  low: { drones: 12, sub: 1, det: 0, stars: 900, mist: 0, spr: 320, neb: 1024, ptex: 512, shots: 220 },
  med: { drones: 22, sub: 1, det: 1, stars: 1900, mist: 220, spr: 640, neb: 2048, ptex: 1024, shots: 320 },
  high: { drones: 36, sub: 2, det: 1, stars: 3400, mist: 560, spr: 1100, neb: 2048, ptex: 1024, shots: 420 },
};
const SIDE = [0x4fd8ff, 0xff5a40], THR = [0x66ccff, 0xff8040], NSHIP = 2 + FW.NFL * 2, BBL = 5.6, FLL = 2.6, HOV = [1.25, 0.95], HMAX = 5.5;
const _v = new V3(), _v2 = new V3(), _v3 = new V3(), _v4 = new V3(), _q = new THREE.Quaternion(), _s = new V3(), _m = new THREE.Matrix4(), _c = new THREE.Color(), _e = new THREE.Euler(0, 0, 0, "YXZ"), ZAX = new V3(0, 0, 1);
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const ease = (k) => (k < 0 ? 0 : k > 1 ? 1 : k * k * (3 - 2 * k));
const hsh = (a, b) => { let n = Math.imul(a, 374761393) ^ Math.imul(b, 668265263); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
const hx = (h) => [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255];
const lin = (c) => c.map((v) => Math.pow(v, 2.2));
const add = (o) => Object.assign(o, { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });

// 행성별 모습: lo·hi 바탕색(낮은 곳 → 높은 곳) · rock 바위 · sun 해 쪽 · sunC 햇빛 · sky·gnd 둘레 빛 · haze 골안개 · fog 먼 안개 · n1·n2 성운 빛깔
//  pl = 배경 행성 { R 반지름 · pos 맵 가운데에서 본 자리 · rot 자전축 기울기 · spin 처음 자전각 · atm 대기 테두리 빛 }
const LOOKS = [
  { lo: 0x3d3833, hi: 0xa89d8c, rock: 0x6a6259, sun: [-0.62, 0.42, -0.45], sunC: 0xfff0d8, sky: 0x4a5878, gnd: 0x241c18, haze: 0x6a5a4c, fog: 0x0c0a10, n1: 0x6a3a1c, n2: 0x283a70, pl: { R: 210, pos: [-70, -150, -330], rot: [0.2, 0.1], spin: 0.6, atm: [0.75, 0.68, 0.6, 0.22] } },
  { lo: 0x8a4a14, hi: 0xf0cf84, rock: 0x8a7350, sun: [-0.6, 0.45, -0.4], sunC: 0xffe6b8, sky: 0x7a6840, gnd: 0x3a2008, haze: 0xd89a40, fog: 0x1a1006, n1: 0x7a4a18, n2: 0x503070, pl: { R: 300, pos: [40, -230, -420], rot: [0.25, 0.12], spin: 1.2, atm: [1.0, 0.8, 0.4, 0.9] } },
  { lo: 0x143f86, hi: 0xd4e6fa, rock: 0x8f959c, sun: [-0.58, 0.46, -0.42], sunC: 0xffffff, sky: 0x5a80c0, gnd: 0x0c1c38, haze: 0x5a94e0, fog: 0x050a18, n1: 0x1c4a80, n2: 0x5a2a78, pl: { R: 300, pos: [-30, -235, -410], rot: [0.3, 0.35], spin: 2.2, atm: [0.35, 0.6, 1.0, 1.0] } },
  { lo: 0x5e2410, hi: 0xdc8a56, rock: 0x7a3c24, sun: [-0.62, 0.4, -0.42], sunC: 0xffe0c0, sky: 0x70504a, gnd: 0x2a0e06, haze: 0xc8703c, fog: 0x140806, n1: 0x80381c, n2: 0x2a3c78, pl: { R: 230, pos: [60, -170, -350], rot: [0.25, 0.3], spin: 0.8, atm: [1.0, 0.55, 0.4, 0.5] } },
  { lo: 0x7a4426, hi: 0xf0dcb6, rock: 0x8a8378, sun: [-0.6, 0.44, -0.4], sunC: 0xfff0dc, sky: 0x6a6070, gnd: 0x2a180c, haze: 0xd0a070, fog: 0x100a08, n1: 0x70401c, n2: 0x3a2a70, pl: { R: 560, pos: [0, -420, -700], rot: [0.32, 0.08], spin: 0.2, atm: [1.0, 0.85, 0.65, 0.45] } },
  { lo: 0x6a5a3c, hi: 0xf2e4ba, rock: 0xcfd6dc, sun: [-0.6, 0.42, -0.42], sunC: 0xfff2dc, sky: 0x6a6878, gnd: 0x241c10, haze: 0xc8b480, fog: 0x0c0a08, n1: 0x6a5020, n2: 0x283c78, pl: { R: 250, pos: [90, -110, -520], rot: [0.42, -0.34], spin: 0.4, atm: [1.0, 0.9, 0.65, 0.4] } },
  { lo: 0x0e2278, hi: 0x86b8ff, rock: 0xa8d4ea, sun: [-0.58, 0.44, -0.44], sunC: 0xe8f2ff, sky: 0x4a68c0, gnd: 0x060c30, haze: 0x3a68e0, fog: 0x04061a, n1: 0x1c3a90, n2: 0x40287a, pl: { R: 340, pos: [-40, -260, -460], rot: [0.5, 0.3], spin: -0.2, atm: [0.4, 0.6, 1.0, 0.9] } },
];
// 지형 종류: [빛깔, 섞는 양, 빛나는 빛깔, 빛나는 세기, 거칠기]
const TC = {
  open: [0, 0, 0, 0, 0.14], lane: [0x1f86b0, 0.5, 0x2fc0ff, 0.2, 0.03], glare: [0xf6e8b4, 0.62, 0xffe6a0, 0.12, 0.1], heat: [0x3a130c, 0.78, 0xff5a14, 1.0, 0.2],
  shade: [0x10152c, 0.72, 0, 0, 0.12], acid: [0x8a9c20, 0.66, 0xa8e020, 0.34, 0.1], cloud: [0xe6e9f2, 0.6, 0, 0, 0.26], relay: [0x2aa58a, 0.5, 0x40ffc8, 0.16, 0.06],
  dust: [0xdca468, 0.55, 0, 0, 0.24], storm: [0x80452a, 0.58, 0, 0, 0.3], magnet: [0x6248c8, 0.5, 0x8060ff, 0.2, 0.1], debris: [0xa59c88, 0.5, 0, 0, 0.34],
  mine: [0x5c1c2a, 0.5, 0xff3030, 0.14, 0.1], ice: [0xd4f0ff, 0.72, 0x80d0ff, 0.08, 0.42], well: [0x0e0824, 0.84, 0x7040ff, 0.5, 0.08], dock: [0x2a9a56, 0.6, 0x40ff80, 0.35, 0], rock: [-1, 0.92, 0, 0, 0.7],
};
// 타일 빛깔(선형 0~1). lookup = FW.map(p), out 에 rgb 를 쓴다
function tileRGB(L, M, i, out) {
  const k = FW.TK[M.t[i]], T = TC[k], h = M.h[i], e = ease((h + 0.3) / (L.hspan + 0.3)), n = 0.86 + 0.28 * hsh(i, 77);
  const a = L.loC, b = L.hiC, tc = T[0] < 0 ? L.rockC : T._c, m = T[1];
  for (let j = 0; j < 3; j++) { const base = a[j] + (b[j] - a[j]) * e; out[j] = (m ? base + (tc[j] - base) * m : base) * n * (k === "rock" ? 0.75 + 0.25 * e : 1); }
  return out;
}
for (const T of Object.values(TC)) { T._c = lin(hx(Math.max(0, T[0]))); T._e = lin(hx(T[2])).map((v) => v * T[3] * 2.2); }
for (const L of LOOKS) { L.loC = lin(hx(L.lo)); L.hiC = lin(hx(L.hi)); L.rockC = lin(hx(L.rock)); L.sunV = new V3(...L.sun).normalize(); }
// 작은 지도 빛깔: 타일마다 [r, g, b] (0~255, 지금 보일 때의 빛깔)
export function miniColors(p) {
  const M = FW.map(p), L = LOOKS[p], out = new Uint8Array(NT * 3), c = [0, 0, 0]; L.hspan = L.hspan || hspan(M);
  for (let i = 0; i < NT; i++) { tileRGB(L, M, i, c); const T = TC[FW.TK[M.t[i]]]; for (let j = 0; j < 3; j++) out[i * 3 + j] = Math.min(255, Math.pow(Math.min(1, c[j] + T._e[j] * 0.25), 0.4545) * 255); }
  return out;
}
function hspan(M) { let m = 0.5; for (let i = 0; i < NT; i++) if (FW.TK[M.t[i]] !== "rock" && M.h[i] > m) m = M.h[i]; return m; }

// ── 질감: 이어 붙는 잡음 한 장 (R 밝기 · G,B 법선 기울기 · A 가는 결) ──
let DET = null;
function detailTex() {
  if (DET) return DET;
  const S = 256, d = new Uint8Array(S * S * 4), H = new Float32Array(S * S), F = new Float32Array(S * S);
  const vn = (x, y, per, s) => { const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy), w = (i) => ((i % per) + per) % per, a = hsh(w(xi) + s * 131, w(yi)), b = hsh(w(xi + 1) + s * 131, w(yi)), c = hsh(w(xi) + s * 131, w(yi + 1)), e = hsh(w(xi + 1) + s * 131, w(yi + 1)); return a + (b - a) * ux + (c - a) * uy + (a - b - c + e) * ux * uy; };
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    let a = 0, amp = 0.5, per = 4, r = 0, ra = 0;
    for (let o = 0; o < 6; o++) { const n = vn((x / S) * per, (y / S) * per, per, o + 1); a += amp * n; if (o > 0 && o < 4) { r += amp * Math.abs(n * 2 - 1); ra += amp; } amp *= 0.5; per *= 2; }
    H[y * S + x] = a; F[y * S + x] = Math.min(1, (r / ra) * 2.2);   // F: 0 = 금(갈라진 틈) · 1 = 판
  }
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const o = (y * S + x) * 4, hL = H[y * S + ((x + S - 1) % S)], hR = H[y * S + ((x + 1) % S)], hU = H[((y + S - 1) % S) * S + x], hD = H[((y + 1) % S) * S + x];
    d[o] = Math.max(0, Math.min(255, H[y * S + x] * 255)); d[o + 1] = Math.max(0, Math.min(255, 128 + (hL - hR) * 1100)); d[o + 2] = Math.max(0, Math.min(255, 128 + (hU - hD) * 1100)); d[o + 3] = F[y * S + x] * 255;
  }
  const t = new THREE.DataTexture(d, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return (DET = t);
}

const TERR_VS = `attribute vec3 aEm; attribute vec4 aD; attribute vec2 aT; varying vec3 vN; varying vec3 vW; varying vec3 vC; varying vec3 vEm; varying vec4 vD; varying vec2 vT;
  void main(){ vN = normal; vC = color; vEm = aEm; vD = aD; vT = aT; vW = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`;
const TERR_FS = `varying vec3 vN; varying vec3 vW; varying vec3 vC; varying vec3 vEm; varying vec4 vD; varying vec2 vT;
  uniform sampler2D uDet; uniform sampler2D uFog; uniform sampler2D uMark; uniform vec3 uSun; uniform vec3 uSunC; uniform vec3 uSky; uniform vec3 uGnd; uniform vec4 uHaze; uniform vec4 uFogC; uniform vec3 uRock; uniform vec2 uInv;
  void main(){
    vec3 n = normalize(vN); vec3 alb = vC; float crack = 0.0;
    #ifdef DETAIL
      vec4 d1 = texture2D(uDet, vW.xz * 0.19), d2 = texture2D(uDet, vW.xz * 0.61 + 0.37);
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
    col += (uSky * 1.4 + uSunC * 0.25) * pow(fr, 3.0) * (0.25 + 0.75 * sh) * 0.5 * (0.4 + alb);                       // 림라이트
    col += uSunC * pow(max(dot(reflect(-uSun, n), v), 0.0), 18.0) * sh * 0.1 * (1.0 - steep);
    col += vEm * (0.1 + 1.5 * crack + 0.16 * smoothstep(0.7, 0.0, vD.x));                                              // 빛나는 지형(열기 · 산성 · 항로 …)
    col = mix(col, uHaze.rgb, clamp((uHaze.a - vW.y) * 0.3, 0.0, 0.42));                                                 // 골안개
    float fw = fwidth(vD.x), ln = smoothstep(0.955 - fw, 0.955 + fw, vD.x) * (1.0 - smoothstep(0.05, 0.22, fw));
    col = mix(col, col * 0.55 + uSky * 0.1, ln * 0.55);
    // 안개(탐색): 0 못 봄 · 0.5 본 적 있음 · 1 지금 보임
    float f = texture2D(uFog, vec2((vW.x * uInv.x + 1.0) / ${2 * MW + 1}.0, (vW.z * uInv.y + 0.5) / ${MH}.0)).r;
    float g = dot(col, vec3(0.3, 0.5, 0.2));
    vec3 seen = mix(vec3(g), col, 0.35) * 0.3 + uFogC.rgb * 0.5, dark = (uFogC.rgb * 1.6 + uSky * 0.07) * (0.35 + 1.1 * ndl * sh) + uSky * 0.06 * pow(fr, 2.0) + uSky * 0.035 * ln;
    col = mix(dark, mix(seen, col, smoothstep(0.5, 0.95, f)), smoothstep(0.04, 0.46, f));
    float mk = floor(texture2D(uMark, vT).r * 6.375 + 0.5);
    if (mk > 0.5) { vec3 m = mk < 1.5 ? vec3(1.0, 0.72, 0.2) : mk < 2.5 ? vec3(0.12, 0.7, 1.0) : mk < 3.5 ? vec3(1.0, 0.25, 0.08) : vec3(0.2, 0.9, 0.8); float e = smoothstep(0.8, 0.96, vD.x); col = mix(col, m, (mk > 3.5 ? 0.04 : 0.16) + (mk > 3.5 ? 0.2 : 0.6) * e); }
    float dist = length(cameraPosition - vW);
    col = mix(col, uFogC.rgb, (1.0 - exp(-dist * uFogC.a)) * 0.9);
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;
const SKIRT_FS = `varying vec3 vC; varying float vA; void main(){ gl_FragColor = vec4(vC, vA);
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
// 선체의 분사 불꽃 · 항해등 · 창문 빛: 늘 같은 밝기(시간에 따라 변하지 않는다)
const FX_VS = `attribute vec3 vcol; attribute vec4 fx; varying vec3 vC; varying float vA;
  void main(){ float a = fx.x < 0.5 ? pow(1.0 - fx.y, 1.2) * 0.95 : fx.x < 1.5 ? 0.9 : fx.x < 2.5 ? 0.86 : 0.7; vC = vcol; vA = a; vec4 p = vec4(position, 1.0);
    #ifdef USE_INSTANCING
      p = instanceMatrix * p;
    #endif
    gl_Position = projectionMatrix * modelViewMatrix * p; }`;
const PVS = "varying vec3 vN; varying vec3 vW; varying vec2 vU; void main(){ vU = uv; vN = normalize(mat3(modelMatrix) * normal); vec4 wp = modelMatrix * vec4(position, 1.0); vW = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }";
const NOISE2 = "float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1.0, 0.0)), f.x), mix(h2(i + vec2(0.0, 1.0)), h2(i + vec2(1.0, 1.0)), f.x), f.y); }";
const PFS = `varying vec3 vN; varying vec3 vW; varying vec2 vU; uniform sampler2D map; uniform vec3 sunDir; uniform vec4 atm; uniform float band;
  ${NOISE2}
  void main(){
    vec3 n = normalize(vN); vec2 q = vU * vec2(2.0, 1.0);
    float w = n2(q * 40.0) * 0.5 + n2(q * 90.0) * 0.3 + n2(q * 210.0) * 0.2;
    vec3 c = texture2D(map, vU + vec2((w - 0.5) * 0.006 * band, (n2(q * 26.0) - 0.5) * 0.004)).rgb;
    c *= 0.8 + 0.4 * w;
    float l = dot(n, sunDir), day = smoothstep(-0.1, 0.4, l);
    vec3 v = normalize(cameraPosition - vW); float f = 1.0 - max(dot(n, v), 0.0);
    vec3 col = c * (0.03 + day * (0.5 + 0.5 * max(l, 0.0)) * 1.05) + c * atm.rgb * 0.02;
    col *= 1.0 - 0.5 * pow(f, 3.0);                                                           // 가장자리 어두워짐
    col += atm.rgb * atm.a * (pow(f, 2.2) * 0.55 + pow(f, 6.0) * 0.6) * smoothstep(-0.25, 0.3, l);
    col += atm.rgb * 0.02 * pow(f, 5.0);
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;
const HALO_FS = `varying vec3 vN; varying vec3 vW; uniform vec3 sunDir; uniform vec4 atm;
  void main(){ vec3 n = normalize(vN); float f = abs(dot(n, normalize(cameraPosition - vW))), a = pow(smoothstep(0.0, 0.34, f), 2.4); float l = dot(n, sunDir); gl_FragColor = vec4(atm.rgb * atm.a * a * (0.06 + 0.7 * smoothstep(-0.35, 0.4, l)), 1.0); }`;
// 성운: 방향 → 빛깔 (한 번 구워 둔다)
const NEB_FS = `varying vec2 vU; uniform vec3 c1; uniform vec3 c2; uniform vec3 bn; uniform float seed;
  float h3(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float n3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y), mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
  float fbm(vec3 p){ float a = 0.0, k = 0.5; for (int i = 0; i < 6; i++) { a += k * n3(p); p = p * 2.03 + 11.7; k *= 0.5; } return a; }
  void main(){
    float lon = (vU.x - 0.5) * 6.2831853, lat = (vU.y - 0.5) * 3.1415927;
    vec3 d = vec3(cos(lat) * sin(lon), sin(lat), cos(lat) * cos(lon)), q = d * 1.7 + seed;
    float w = fbm(q + vec3(fbm(q * 1.6 + 3.1), fbm(q * 1.6 + 7.7), fbm(q * 1.6 + 1.3)) * 1.4);
    float band = exp(-pow(dot(d, bn) * 2.6, 2.0));
    float a = smoothstep(0.4, 0.82, w), b = smoothstep(0.46, 0.86, fbm(d * 2.6 + seed * 1.7 + w));
    float dust = smoothstep(0.5, 0.78, fbm(d * 4.2 + 5.0 + seed)) * band;
    vec3 col = vec3(0.0035, 0.005, 0.012);
    col += c1 * a * (0.22 + 0.9 * band) + c2 * b * (0.16 + 0.55 * a) + mix(c1, vec3(0.8, 0.85, 1.0), 0.6) * band * (0.05 + 0.14 * fbm(d * 7.0));
    col += vec3(1.0, 0.9, 0.8) * pow(a * b, 2.0) * 0.5;
    col *= 1.0 - 0.75 * dust;
    gl_FragColor = vec4(col, 1.0);
  }`;
const SKY_FS = `varying vec3 vD; uniform sampler2D map; uniform vec3 sunDir; uniform vec3 sunC;
  void main(){ vec3 d = normalize(vD); vec2 uv = vec2(atan(d.x, d.z) / 6.2831853 + 0.5, asin(clamp(d.y, -1.0, 1.0)) / 3.1415927 + 0.5);
    vec3 col = texture2D(map, uv).rgb;
    float s = max(dot(d, sunDir), 0.0);
    col += sunC * (smoothstep(0.99984, 0.99996, s) * 3.0 + pow(s, 900.0) * 0.9 + pow(s, 60.0) * 0.16 + pow(s, 8.0) * 0.035);   // 먼 해: 둥근 빛과 번짐
    col += fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) / 255.0 - 0.002;
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

// 정점 위치·법선만 합친다 (col 을 주면 정점 색도)
function mergeGeo(list, cols) {
  let n = 0; const L = list.map((g) => { const q = g.index ? g.toNonIndexed() : g; n += q.attributes.position.count; return q; });
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = cols ? new Float32Array(n * 3) : null; let o = 0;
  L.forEach((g, gi) => { pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); if (col) { _c.set(cols[gi]); for (let k = 0; k < g.attributes.position.count; k++) col.set([_c.r, _c.g, _c.b], (o + k) * 3); } o += g.attributes.position.count; });
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.BufferAttribute(nor, 3)); if (col) g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  return g;
}

export function mapBloom(q) { return { strength: q === "high" ? 0.52 : 0.42, radius: 0.62, threshold: 0.8, ink: false, look: { ao: 0, scatter: 0, shafts: 0, vignette: 0.34, contrast: 0.22 } }; }

export class HexMap {
  // renderer = 게임 렌더러(성운을 한 번 굽는 데 쓴다) · q = "low" | "med" | "high"
  constructor(renderer, q = "med") {
    this.r = renderer; this.q = QN[q] ? q : "med"; const Q = (this.Q = QN[this.q]);
    const sc = (this.scene = new THREE.Scene());
    sc.background = new THREE.Color(0x02040a);
    this.camera = new THREE.PerspectiveCamera(38, 2, 0.5, 6000);
    this.tx = XM / 2; this.tz = ZM - 12; this.ty = 0; this.yaw = 0; this.el = 0.8; this.d = 34; this.g = { x: this.tx, z: this.tz, yaw: 0, el: 0.8, d: 34 };
    this.intro = 0; this.t = 0; this.hover = -1;
    this.rect = { x: 0, y: 0, w: 1, h: 1 }; this.W = 1; this.H = 1; this.p = -1; this.rs = new Map(); this.back = null; this.M = null; this.terr = null;
    this.vis = new Uint8Array(NT).fill(255); this.mk = new Uint8Array(NT); this.mineN = -1; this.markKey = ""; this.decKey = -1;
    this.sun = new THREE.DirectionalLight(0xffffff, 2.8); sc.add(this.sun); this.hemi = new THREE.HemisphereLight(0xbfd4ff, 0x30384c, 1.2); sc.add(this.hemi);
    sc.fog = new THREE.FogExp2(0x05070c, 0.0035);
    // 선체 재질: 금속(가짜 하늘 반사 · 매끈한 음영 · 림) · 무광 · 발광 · 불꽃/등
    this.mats = {
      metal: toonMat({ color: 0xffffff, vertexColors: true, spec: 0.7, shine: 70, rim: 0.55, rimEdge: 0.5, metal: true, env: 0.85, soft: 0.7, sheen: 0.35 }),
      matte: toonMat({ color: 0xffffff, vertexColors: true, rim: 0.3, rimEdge: 0.55, soft: 0.6 }),
      glow: new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true, fog: false }),
      fx: new THREE.ShaderMaterial(add({ side: THREE.DoubleSide, vertexShader: FX_VS, fragmentShader: "varying vec3 vC; varying float vA; void main(){ gl_FragColor = vec4(vC * vA, vA); }" })),
    };
    this.fogCur = new Float32Array(NT);
    this.fogTex = new THREE.DataTexture(new Uint8Array((2 * MW + 1) * MH * 4), 2 * MW + 1, MH); this.fogTex.magFilter = this.fogTex.minFilter = THREE.LinearFilter;
    this.markTex = new THREE.DataTexture(new Uint8Array(NT * 4), MW, MH);
    this.tmat = new THREE.ShaderMaterial({ vertexColors: true, fog: false, extensions: { derivatives: true }, defines: Q.det ? { DETAIL: "" } : {}, vertexShader: TERR_VS, fragmentShader: TERR_FS,
      uniforms: { uDet: { value: Q.det ? detailTex() : null }, uFog: { value: this.fogTex }, uMark: { value: this.markTex }, uSun: { value: new V3(0, 1, 0) }, uSunC: { value: new THREE.Color() }, uSky: { value: new THREE.Color() }, uGnd: { value: new THREE.Color() },
        uHaze: { value: new THREE.Vector4() }, uFogC: { value: new THREE.Vector4() }, uRock: { value: new THREE.Color() }, uInv: { value: new THREE.Vector2(2 / FW.SX, 1 / FW.SZ) } } });
    this.smat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, vertexShader: "attribute vec4 aC; varying vec3 vC; varying float vA; void main(){ vC = aC.rgb; vA = aC.a; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }", fragmentShader: SKIRT_FS });
    this._sky(); this._decor(); this._ships(); this._drones(); this._fx();
  }
  // ── 배경: 성운 · 별 · 해 ──
  _sky() {
    const Q = this.Q, sc = this.scene;
    this.nebRT = new THREE.WebGLRenderTarget(Q.neb, Q.neb / 2, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping });
    this.nebMat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { c1: { value: new THREE.Color() }, c2: { value: new THREE.Color() }, bn: { value: new V3(0.25, 0.9, 0.36).normalize() }, seed: { value: 1 } }, vertexShader: "varying vec2 vU; void main(){ vU = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }", fragmentShader: NEB_FS });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(3000, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { map: { value: this.nebRT.texture }, sunDir: { value: new V3(0, 1, 0) }, sunC: { value: new THREE.Color() } },
      vertexShader: "varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }", fragmentShader: SKY_FS }));
    this.sky.frustumCulled = false; this.sky.renderOrder = -10; sc.add(this.sky);
    // 별: 은하수 띠 쪽에 더 많다. 크기·빛깔은 저마다 (늘 같은 밝기)
    const n = Q.stars, pos = new Float32Array(n * 3), col = new Float32Array(n * 3), sz = new Float32Array(n), bn = this.nebMat.uniforms.bn.value;
    for (let i = 0; i < n; i++) {
      let a = hsh(i, 1) * PI * 2, y = hsh(i, 2) * 2 - 1, r = Math.sqrt(1 - y * y); _v.set(r * Math.cos(a), y, r * Math.sin(a));
      if (i % 5 < 3) { _v.addScaledVector(bn, -_v.dot(bn) * (0.55 + 0.4 * hsh(i, 9))).normalize(); }
      const m = Math.pow(hsh(i, 3), 5), k = 0.35 + 0.65 * m + 0.25 * hsh(i, 6), tc = hsh(i, 4);
      pos.set([_v.x * 2800, _v.y * 2800, _v.z * 2800], i * 3); col.set([k * (tc > 0.7 ? 1 : 0.8 + tc * 0.25), k * (0.86 + 0.1 * tc), k * (tc < 0.35 ? 1 : 0.72 + 0.3 * (1 - tc))], i * 3); sz[i] = 1.3 + m * 4.2 + hsh(i, 5) * 0.9;
    }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.BufferAttribute(col, 3)); g.setAttribute("aS", new THREE.BufferAttribute(sz, 1));
    this.stars = new THREE.Points(g, new THREE.ShaderMaterial(add({ vertexColors: true, uniforms: { uPx: { value: 1 } }, vertexShader: "attribute float aS; uniform float uPx; varying vec3 vC; void main(){ vC = color; gl_PointSize = aS * uPx; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: "varying vec3 vC; void main(){ float r = length(gl_PointCoord - 0.5) * 2.0, a = max(0.0, 1.0 - r); gl_FragColor = vec4(vC * (a * a + pow(a, 6.0)), 1.0); }" })));
    this.stars.frustumCulled = false; this.stars.renderOrder = -9; sc.add(this.stars);
  }
  _decor() {
    const sc = this.scene, inst = (geo, mat, n, ro = 0) => { const im = new THREE.InstancedMesh(geo, mat, n); im.count = 0; im.frustumCulled = false; im.renderOrder = ro; sc.add(im); return im; };
    const rg = new THREE.IcosahedronGeometry(1, 0); rg.scale(1, 0.8, 0.88);
    this.rock = inst(rg, toonMat({ color: 0xffffff, flat: true, rim: 0.35, rimEdge: 0.5, soft: 0.5 }), 2800);
    const cg = new THREE.ConeGeometry(0.34, 1, 5); cg.translate(0, 0.5, 0);
    this.spire = inst(cg, toonMat({ color: 0xffffff, flat: true, spec: 0.6, shine: 60, rim: 0.7, rimEdge: 0.45, soft: 0.5, emissive: 0x16324a }), 1500);
    const sp = []; for (let k = 0; k < 6; k++) { const s = new THREE.ConeGeometry(0.035, 0.2, 4); s.translate(0, 0.2, 0); s.applyMatrix4(_m.makeRotationFromEuler(_e.set([0, PI, PI / 2, -PI / 2, 0, 0][k], 0, [0, 0, 0, 0, PI / 2, -PI / 2][k]))); sp.push(s); }
    this.mineM = inst(mergeGeo([new THREE.IcosahedronGeometry(0.13, 1), ...sp]), toonMat({ color: 0x4a2a30, emissive: 0x7a1a20, spec: 0.5, rim: 0.5 }), 200);
    const d1 = new THREE.TorusGeometry(0.62, 0.07, 8, 28); d1.rotateX(PI / 2); const d2 = new THREE.CylinderGeometry(0.16, 0.16, 0.7, 10), d3 = new THREE.BoxGeometry(1.24, 0.05, 0.1), d4 = new THREE.BoxGeometry(0.1, 0.05, 1.24), d5 = new THREE.TorusGeometry(0.3, 0.035, 6, 20); d5.rotateX(PI / 2); d5.translate(0, 0.3, 0);
    const d6 = new THREE.BoxGeometry(0.5, 0.02, 0.9); d6.translate(1.0, 0, 0); const d7 = d6.clone(); d7.translate(-2.0, 0, 0);
    this.dockM = inst(mergeGeo([d1, d2, d3, d4, d5, d6, d7], [0xc8d8d0, 0x9fb8b0, 0x8fa8a0, 0x8fa8a0, 0x60ffa0, 0x2a4a8a, 0x2a4a8a]), toonMat({ color: 0xffffff, vertexColors: true, emissive: 0x0c2a18, spec: 0.6, rim: 0.5, soft: 0.5 }), 4);
    const s1 = new THREE.BoxGeometry(0.2, 0.2, 0.3), s2 = new THREE.BoxGeometry(0.9, 0.02, 0.22), s3 = new THREE.ConeGeometry(0.16, 0.14, 12, 1, true); s3.rotateX(PI); s3.translate(0, 0.2, 0); const s4 = new THREE.CylinderGeometry(0.012, 0.012, 0.3, 4); s4.translate(0, 0.28, 0);
    this.relayM = inst(mergeGeo([s1, s2, s3, s4], [0xc8ccd4, 0x2a4a9a, 0xe8ecf0, 0x9098a0]), toonMat({ color: 0xffffff, vertexColors: true, emissive: 0x08241c, spec: 0.7, rim: 0.5, soft: 0.5, side: THREE.DoubleSide }), 200);
    // 구름 덩이(짙은 구름 · 먼지 · 폭풍 · 얼음 위에 떠 있다)
    if (this.Q.mist) { this.mist = this._sprMesh(this.Q.mist, SPR_SMK, false); this.mist.renderOrder = 2; }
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
    this.big = ["ally", "eia"].map((style) => { const g = megaShip(style, M, 3), w = new THREE.Group(); g.scale.setScalar(BBL / 440); g.position.set(0, 0, 0.1); w.add(g); w.visible = false; sc.add(w); return w; });
    this.car = [allyShip, eiaShip].map((f) => {
      const g = f(true, M, 5), ms = g.userData.meshes, list = []; this.flK = FLL / (g.userData.L || 62);
      for (const k of ["metal", "matte", "glow", "fx"]) { if (!ms[k]) continue; const im = new THREE.InstancedMesh(ms[k].geometry, M[k], FW.NFL); im.count = 0; im.frustumCulled = false; if (k === "fx") im.renderOrder = 4; sc.add(im); list.push(im); }
      g.userData.coneGeo && g.userData.coneGeo.dispose(); g.userData.coneMat && g.userData.coneMat.dispose();
      return list;
    });
    // 함선 아래 지형에 지는 그림자(둥근 얼룩)
    const sg = new THREE.PlaneGeometry(1, 1); sg.rotateX(-PI / 2);
    this.shadow = new THREE.InstancedMesh(sg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
      vertexShader: "varying vec2 vU; void main(){ vU = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }", fragmentShader: "varying vec2 vU; void main(){ float a = smoothstep(1.0, 0.2, length(vU)); gl_FragColor = vec4(0.0, 0.0, 0.02, a * 0.5); }" }), NSHIP);
    this.shadow.count = 0; this.shadow.frustumCulled = false; this.shadow.renderOrder = 1; sc.add(this.shadow);
    // 고리 묶음: 발밑(편 색) · 고른 함선 · 목적지 · 카드 범위
    const rgm = new THREE.RingGeometry(0.9, 1, 48); rgm.rotateX(-PI / 2);
    this.ringN = 96; this.ring = new THREE.InstancedMesh(rgm, new THREE.MeshBasicMaterial(add({ color: 0xffffff, side: THREE.DoubleSide })), this.ringN); this.ring.count = 0; this.ring.frustumCulled = false; this.ring.renderOrder = 3; sc.add(this.ring);
    this.fxRings = [];
    // 내구 막대(위) · 드론 편대 막대(아래, 호박색)
    const hg = new THREE.InstancedBufferGeometry(); hg.setAttribute("position", new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3)); hg.setIndex([0, 1, 2, 0, 2, 3]);
    this.hpP = new THREE.InstancedBufferAttribute(new Float32Array(NSHIP * 2 * 3), 3); this.hpV = new THREE.InstancedBufferAttribute(new Float32Array(NSHIP * 2 * 4), 4); hg.setAttribute("iPos", this.hpP); hg.setAttribute("iVal", this.hpV); hg.instanceCount = 0;
    this.hp = new THREE.Mesh(hg, new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, fog: false, uniforms: { uAsp: { value: 1 } },
      vertexShader: "attribute vec3 iPos; attribute vec4 iVal; uniform float uAsp; varying vec2 vU; varying vec4 vV; void main(){ vU = position.xy + 0.5; vV = iVal; vec4 c = projectionMatrix * viewMatrix * vec4(iPos, 1.0); float h = iVal.y > 1.5 ? 0.008 : 0.014; c.xy += (position.xy * vec2(iVal.z / uAsp, h) * 2.0 - vec2(0.0, iVal.y > 1.5 ? 0.024 : 0.0)) * c.w; gl_Position = c; }",
      fragmentShader: "varying vec2 vU; varying vec4 vV; void main(){ vec3 col = vV.y < 0.5 ? vec3(0.31, 0.88, 1.0) : vV.y < 1.5 ? vec3(1.0, 0.38, 0.26) : vec3(1.0, 0.76, 0.3); float edge = step(0.14, vU.y) * step(vU.y, 0.86) * step(0.012, vU.x) * step(vU.x, 0.988); vec3 c = vU.x < vV.x ? col : vec3(0.08, 0.1, 0.14); if (vV.w > 0.5 && vU.x < vV.x) c = mix(c, vec3(1.0), 0.55); gl_FragColor = vec4(mix(vec3(0.0), c, edge), 0.9); }" }));
    this.hp.frustumCulled = false; this.hp.renderOrder = 9; sc.add(this.hp);
    // 선: 길 · 공격선 · 함선에서 지형으로 내린 줄
    const NL = (this.lineN = 900), lg = new THREE.BufferGeometry(); lg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(NL * 6), 3)); lg.setAttribute("color", new THREE.BufferAttribute(new Float32Array(NL * 6), 3)); lg.setDrawRange(0, 0);
    this.line = new THREE.LineSegments(lg, new THREE.LineBasicMaterial(add({ color: 0xffffff, vertexColors: true }))); this.line.frustumCulled = false; this.line.renderOrder = 3; sc.add(this.line);
  }
  _drones() {
    const N = (this.dN = this.Q.drones), NS = FW.NFL * 2, T = (this.dT = N * NS), sc = this.scene;
    // 드론: 뾰족한 동체 + 뒤로 젖힌 날개 + 꼬리날개. 분사 빛은 같은 행렬을 쓰는 둘째 묶음
    const b = new THREE.ConeGeometry(0.045, 0.3, 5); b.rotateX(-PI / 2); const w = new THREE.BufferGeometry();
    w.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, -0.06, 0.17, -0.01, 0.13, 0, 0, 0.09, 0, 0, -0.06, 0, 0, 0.09, -0.17, -0.01, 0.13, 0, 0.005, -0.06, 0, 0.005, 0.09, 0.17, -0.005, 0.13, 0, 0.005, -0.06, -0.17, -0.005, 0.13, 0, 0.005, 0.09], 3)); w.computeVertexNormals();
    const f = new THREE.BoxGeometry(0.008, 0.07, 0.07); f.translate(0, 0.04, 0.1);
    this.drone = new THREE.InstancedMesh(mergeGeo([b, w, f]), toonMat({ color: 0x8a94a4, spec: 0.6, shine: 50, rim: 0.6, rimEdge: 0.45, soft: 0.5, side: THREE.DoubleSide }), T); this.drone.frustumCulled = false; sc.add(this.drone);
    const eg = new THREE.OctahedronGeometry(0.05, 0); eg.scale(0.8, 0.8, 2.2); eg.translate(0, 0, 0.2);
    this.droneG = new THREE.InstancedMesh(eg, new THREE.MeshBasicMaterial(add({ color: 0xffffff })), T); this.droneG.frustumCulled = false; this.droneG.renderOrder = 4; sc.add(this.droneG);
    this.droneG.instanceMatrix = this.drone.instanceMatrix;
    this.dp = new Float32Array(T * 3); this.dv = new Float32Array(T * 3); this.dOn = new Uint8Array(T); this.dCnt = new Uint8Array(NS); this.dFire = new Float32Array(NS);
    for (let i = 0; i < T; i++) { this.drone.setMatrixAt(i, ZERO); const s = (i / N) | 0; _c.set(s < FW.NFL ? 0xa8dcff : 0xff9478); this.drone.setColorAt(i, _c); }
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
    this.parts = [[], []]; this.later = [];
  }

  // ── 행성 p 의 지형과 배경을 만든다 ──
  setPlanet(p) {
    if (this.p === p) return;
    this.p = p; const M = (this.M = FW.map(p)), L = (this.L = LOOKS[p]); L.hspan = L.hspan || hspan(M);
    this.rs.clear(); this.clearFx(); this.vis.fill(255); this.fogCur.fill(0); this.mineN = -1; this.markKey = ""; this.decKey = -1;
    const U = this.tmat.uniforms, sun = L.sunV;
    U.uSun.value.copy(sun); U.uSunC.value.set(L.sunC); U.uSky.value.set(L.sky); U.uGnd.value.set(L.gnd); _c.set(L.haze); U.uHaze.value.set(_c.r, _c.g, _c.b, 0.9); _c.set(L.fog); U.uFogC.value.set(_c.r, _c.g, _c.b, 0.0042); U.uRock.value.set(L.rock);
    this.sun.position.copy(sun).multiplyScalar(60); this.sun.color.set(L.sunC); this.hemi.color.set(L.sky).lerp(_c.set(0xffffff), 0.35); this.hemi.groundColor.set(L.gnd).lerp(_c.set(L.haze), 0.35);
    this.scene.fog.color.set(L.fog);
    this._terrain(); this._back();
    this.g.x = this.tx = FW.tileX(M.start); this.g.z = this.tz = FW.tileZ(M.start) - 8; this.resetView(true);
  }
  // 부드러운 지형 높이(가까운 타일들의 평균 — 봉우리는 조금 더 따른다)
  hAt(x, z) { const H = this.M.h, a = H[FW.tileAt(x, z)], b = H[FW.tileAt(x + 0.7, z + 0.4)], c = H[FW.tileAt(x - 0.7, z + 0.4)], d = H[FW.tileAt(x, z - 0.8)]; return Math.max((a * 2 + b + c + d) / 5, Math.max(a, b, c, d) - 0.5); }
  _terrain() {
    const M = this.M, L = this.L, H = M.h, sub = this.Q.sub, sun = L.sunV, sh = Math.hypot(sun.x, sun.z), sx = sun.x / sh, sz = sun.z / sh, slope = sun.y / sh;
    if (this.terr) { for (const m of this.terr) { this.scene.remove(m); m.geometry.dispose(); } }
    this.terr = [];
    const TX = (i) => FW.tileX(i), TZ = (i) => FW.tileZ(i), col = new Float32Array(NT * 3), c3 = [0, 0, 0], rough = new Float32Array(NT), nbAvg = new Float32Array(NT);
    for (let i = 0; i < NT; i++) { tileRGB(L, M, i, c3); col.set(c3, i * 3); rough[i] = TC[FW.TK[M.t[i]]][4]; }
    const valid = (x, z) => { if (x < -0.5 || z < -0.5 || x > XM + 0.5 || z > ZM + 0.5) return -1; const i = FW.tileAt(x, z); return Math.abs(TX(i) - x) < 0.2 && Math.abs(TZ(i) - z) < 0.2 ? i : -1; };
    for (let i = 0; i < NT; i++) { let s = H[i], n = 1; for (let k = 0; k < 6; k++) { const a = k * PI / 3 + PI / 6, j = valid(TX(i) + Math.sin(a) * FW.SX, TZ(i) + Math.cos(a) * FW.SX); if (j >= 0) { s += H[j]; n++; } } nbAvg[i] = s / n; }
    // 모서리: 맞닿은 세 타일의 평균(고도 · 빛깔 · 빛 · 거칠기 · 골짜기 그늘)
    const corner = (i, k, o) => {
      const a = k * PI / 3, px = TX(i) + Math.sin(a), pz = TZ(i) + Math.cos(a), ids = [i];
      for (const b of [a + PI / 3, a - PI / 3]) { const j = valid(px + Math.sin(b), pz + Math.cos(b)); if (j >= 0) ids.push(j); }
      o.x = px; o.z = pz; o.y = 0; o.r = 0; o.g = 0; o.b = 0; o.er = 0; o.eg = 0; o.eb = 0; o.ro = 0; o.av = 0; o.edge = ids.length < 3 ? 1 : 0;
      for (const j of ids) { const E = TC[FW.TK[M.t[j]]]._e, w = 1 / ids.length; o.y += H[j] * w; o.r += col[j * 3] * w; o.g += col[j * 3 + 1] * w; o.b += col[j * 3 + 2] * w; o.er += E[0] * w; o.eg += E[1] * w; o.eb += E[2] * w; o.ro += rough[j] * w; o.av += nbAvg[j] * w; }
      return o;
    };
    const mid = (a, b, o, e) => { for (const k of ["x", "y", "z", "r", "g", "b", "er", "eg", "eb", "ro", "av"]) o[k] = (a[k] + b[k]) / 2; o.e = e; o.y += (hsh(Math.round(o.x * 97), Math.round(o.z * 89)) - 0.5) * o.ro * 1.1; return o; };
    const shade = (x, y, z) => { let s = 0; for (let t = 0.7; t < 12; t += 0.75) { const qx = x + sx * t, qz = z + sz * t; if (qx < 0 || qz < 0 || qx > XM || qz > ZM) break; const d = (H[FW.tileAt(qx, qz)] - (y + slope * t + 0.12)) / (0.5 + 0.1 * t); if (d > s) s = d; } return 1 - 0.78 * Math.min(1, s); };
    const CH = 10, K = Array.from({ length: 6 }, () => ({})), Mi = Array.from({ length: 12 }, () => ({})), C = {};
    const skP = [], skC = [], fc = _c.set(L.fog).clone(), hz = new THREE.Color(L.haze);
    for (let r0 = 0; r0 < MH; r0 += CH) {
      const nt = MW * Math.min(CH, MH - r0), nv = nt * 18 * (sub === 2 ? 4 : 1), P = new Float32Array(nv * 3), Nn = new Float32Array(nv * 3), Cc = new Float32Array(nv * 3), Em = new Float32Array(nv * 3), D = new Float32Array(nv * 4), Tt = new Float32Array(nv * 2);
      let o = 0; const acc = new Map();
      const put = (v, tu, tv) => { P[o * 3] = v.x; P[o * 3 + 1] = v.y; P[o * 3 + 2] = v.z; Cc[o * 3] = v.r; Cc[o * 3 + 1] = v.g; Cc[o * 3 + 2] = v.b; Em[o * 3] = v.er; Em[o * 3 + 1] = v.eg; Em[o * 3 + 2] = v.eb; D[o * 4] = v.e; D[o * 4 + 3] = v.ro; Tt[o * 2] = tu; Tt[o * 2 + 1] = tv; D[o * 4 + 2] = Math.max(0.5, Math.min(1.15, 1 - 0.34 * (v.av - v.y))); o++; };
      const tri = (a, b, c, tu, tv) => { put(a, tu, tv); put(b, tu, tv); put(c, tu, tv); };
      for (let i = r0 * MW; i < r0 * MW + nt; i++) {
        const E = TC[FW.TK[M.t[i]]]._e, tu = (FW.tcol(i) + 0.5) / MW, tv = (FW.trow(i) + 0.5) / MH;
        Object.assign(C, { x: TX(i), y: H[i], z: TZ(i), r: col[i * 3], g: col[i * 3 + 1], b: col[i * 3 + 2], er: E[0], eg: E[1], eb: E[2], ro: rough[i], av: nbAvg[i], e: 0 });
        for (let k = 0; k < 6; k++) { corner(i, k, K[k]); K[k].e = 1; }
        for (let k = 0; k < 6; k++) {
          const A = K[k], B = K[(k + 1) % 6];
          if (sub === 2) { const ma = mid(C, A, Mi[k * 2], 0.5), mb = mid(C, B, Mi[((k + 1) % 6) * 2], 0.5), ab = mid(A, B, Mi[k * 2 + 1], 1); tri(C, ma, mb, tu, tv); tri(ma, A, ab, tu, tv); tri(ma, ab, mb, tu, tv); tri(mb, ab, B, tu, tv); }
          else tri(C, A, B, tu, tv);
          // 맵 가장자리: 아래로 흐려지는 옆면
          if (A.edge && B.edge && valid(TX(i) + Math.sin(k * PI / 3 + PI / 6) * FW.SX, TZ(i) + Math.cos(k * PI / 3 + PI / 6) * FW.SX) < 0) {
            const top = [hz.r * 0.35 + fc.r, hz.g * 0.35 + fc.g, hz.b * 0.35 + fc.b, 0.85], bot = [hz.r * 0.3, hz.g * 0.3, hz.b * 0.3, 0];
            skP.push(A.x, A.y, A.z, B.x, B.y, B.z, B.x, B.y - 7, B.z, A.x, A.y, A.z, B.x, B.y - 7, B.z, A.x, A.y - 7, A.z); skC.push(...top, ...top, ...bot, ...top, ...bot, ...bot);
          }
        }
      }
      // 법선: 면 법선을 같은 자리끼리 모아 고르게 하고, 면 법선을 조금 섞어 각을 살린다
      const fn = new Float32Array(nv * 3);
      for (let t = 0; t < nv; t += 3) {
        const ax = P[t * 3], ay = P[t * 3 + 1], az = P[t * 3 + 2], ux = P[t * 3 + 3] - ax, uy = P[t * 3 + 4] - ay, uz = P[t * 3 + 5] - az, vx = P[t * 3 + 6] - ax, vy = P[t * 3 + 7] - ay, vz = P[t * 3 + 8] - az;
        let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; }
        const l = Math.hypot(nx, ny, nz) || 1;
        for (let k = 0; k < 3; k++) { const q = t + k, key = Math.round(P[q * 3] * 300) * 100003 + Math.round(P[q * 3 + 2] * 300); let a = acc.get(key); if (!a) acc.set(key, (a = [0, 0, 0])); a[0] += nx; a[1] += ny; a[2] += nz; fn[q * 3] = nx / l; fn[q * 3 + 1] = ny / l; fn[q * 3 + 2] = nz / l; }
      }
      for (let q = 0; q < nv; q++) {
        const a = acc.get(Math.round(P[q * 3] * 300) * 100003 + Math.round(P[q * 3 + 2] * 300)), l = Math.hypot(a[0], a[1], a[2]) || 1;
        let nx = a[0] / l * 0.62 + fn[q * 3] * 0.38, ny = a[1] / l * 0.62 + fn[q * 3 + 1] * 0.38, nz = a[2] / l * 0.62 + fn[q * 3 + 2] * 0.38; const m = Math.hypot(nx, ny, nz) || 1;
        Nn[q * 3] = nx / m; Nn[q * 3 + 1] = ny / m; Nn[q * 3 + 2] = nz / m;
        D[q * 4 + 1] = shade(P[q * 3], P[q * 3 + 1], P[q * 3 + 2]);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(P, 3)); g.setAttribute("normal", new THREE.BufferAttribute(Nn, 3)); g.setAttribute("color", new THREE.BufferAttribute(Cc, 3)); g.setAttribute("aEm", new THREE.BufferAttribute(Em, 3)); g.setAttribute("aD", new THREE.BufferAttribute(D, 4)); g.setAttribute("aT", new THREE.BufferAttribute(Tt, 2));
      g.computeBoundingSphere(); g.computeBoundingBox();
      const m = new THREE.Mesh(g, this.tmat); this.scene.add(m); this.terr.push(m);
    }
    const sg = new THREE.BufferGeometry(); sg.setAttribute("position", new THREE.Float32BufferAttribute(skP, 3)); sg.setAttribute("aC", new THREE.Float32BufferAttribute(skC, 4));
    const sm = new THREE.Mesh(sg, this.smat); sm.frustumCulled = false; sm.renderOrder = 1; this.scene.add(sm); this.terr.push(sm);
  }
  _back() {
    const L = this.L, V = L.pl, sun = L.sunV, p = this.p;
    if (this.back) { this.scene.remove(this.back); this.back.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) { for (const u of Object.values(o.material.uniforms || {})) if (u.value && u.value.isTexture) u.value.dispose(); o.material.dispose(); } }); }
    // 성운을 이 행성 빛깔로 굽는다
    const NU = this.nebMat.uniforms; NU.c1.value.set(L.n1); NU.c2.value.set(L.n2); NU.seed.value = 3.7 + p * 5.3;
    const r = this.r, old = r.getRenderTarget(), qs = new THREE.Scene(), qm = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.nebMat); qm.frustumCulled = false; qs.add(qm);
    r.setRenderTarget(this.nebRT); r.render(qs, this.camera); r.setRenderTarget(old); qm.geometry.dispose();
    this.sky.material.uniforms.sunDir.value.copy(sun); this.sky.material.uniforms.sunC.value.set(L.sunC);
    const G = (this.back = new THREE.Group()); G.position.set(XM / 2, 0, ZM / 2); this.scene.add(G);
    const atm = new THREE.Vector4(...V.atm), ctr = new V3(...V.pos).add(G.position);
    const psun = new V3(sun.x * 1.1, sun.y + 0.25, 0.42).normalize();                // 행성은 이쪽 면이 보이도록 빛을 조금 돌려 준다
    const ball = (R, pi, a, seg, w, band) => new THREE.Mesh(new THREE.SphereGeometry(R, seg, Math.round(seg * 0.6)), new THREE.ShaderMaterial({ fog: false, uniforms: { map: { value: planetTexture(pi, w) }, sunDir: { value: psun }, atm: { value: a }, band: { value: band } }, vertexShader: PVS, fragmentShader: PFS }));
    const tilt = new THREE.Group(); tilt.position.set(...V.pos); tilt.rotation.set(V.rot[0], 0, V.rot[1]); G.add(tilt);
    this.planet = ball(V.R, p, atm, 96, this.Q.ptex, p === 4 || p === 5 || p === 6 || p === 1 ? 1 : 0.15); tilt.add(this.planet); this.planet.rotation.y = V.spin;
    const halo = new THREE.Mesh(new THREE.SphereGeometry(V.R * 1.05, 64, 40), new THREE.ShaderMaterial(add({ side: THREE.BackSide, uniforms: { sunDir: { value: psun }, atm: { value: atm } }, vertexShader: PVS, fragmentShader: HALO_FS })));
    halo.position.set(...V.pos); G.add(halo);
    if (p === 5) {
      const ring = new THREE.Mesh(ringGeo(V.R * 1.3, V.R * 2.4, 128), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, uniforms: { map: { value: ringTexture() }, sunDir: { value: psun }, ctr: { value: new THREE.Vector4(ctr.x, ctr.y, ctr.z, V.R) } },
        vertexShader: "varying vec2 vU; varying vec3 vW; void main(){ vU = uv; vec4 wp = modelMatrix * vec4(position, 1.0); vW = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }",
        fragmentShader: `uniform sampler2D map; uniform vec3 sunDir; uniform vec4 ctr; varying vec2 vU; varying vec3 vW; ${NOISE2}
          void main(){ vec4 c = texture2D(map, vU); float fine = 0.72 + 0.28 * n2(vec2(vU.x * 420.0, 0.5)) * (0.6 + 0.4 * n2(vec2(vU.x * 1500.0, 0.5)));
            vec3 oc = vW - ctr.xyz; float b = dot(oc, sunDir), d2 = dot(oc, oc) - b * b, shd = b < 0.0 ? smoothstep(ctr.w * ctr.w * 0.9, ctr.w * ctr.w * 1.06, d2) : 1.0;
            gl_FragColor = vec4(c.rgb * fine * (0.05 + 0.75 * shd), c.a * (0.55 + 0.45 * fine));
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }` }));
      ring.renderOrder = -5; tilt.add(ring);
    }
    if (p === 2) { const moon = ball(34, 7, new THREE.Vector4(0.5, 0.5, 0.5, 0.05), 32, 256, 0.1); moon.position.set(-250, 40, -330); G.add(moon); }
    if (p === 3) for (const [x, y, z, rr] of [[-200, 30, -300, 12], [170, 60, -360, 8]]) { const mo = ball(rr, 7, new THREE.Vector4(0.5, 0.45, 0.4, 0.05), 16, 128, 0.1); mo.position.set(x, y, z); mo.scale.set(1.3, 0.9, 1); G.add(mo); }
    for (const o of G.children) o.renderOrder = o.renderOrder || -6;
    tilt.traverse((o) => { if (!o.renderOrder) o.renderOrder = -6; });
  }
  clearFx() {
    this.shots.forEach((s, i) => { s.on = false; this.shotM.setMatrixAt(i, ZERO); });
    this.shotM.instanceMatrix.needsUpdate = true; this.fxRings.length = 0; this.parts[0].length = this.parts[1].length = 0; this.later.length = 0;
    this.dOn.fill(0); this.dCnt.fill(0); this.dFire.fill(0);
  }
  reset() { this.rs.clear(); this.clearFx(); }
  startIntro() { this.intro = 1; }
  dispose() {
    this.scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) { for (const u of Object.values(o.material.uniforms || {})) if (u.value && u.value.isTexture && u.value !== DET) u.value.dispose(); o.material.dispose(); } });
    for (const m of Object.values(this.mats)) m.dispose();
    this.nebRT.dispose(); this.nebMat.dispose(); this.fogTex.dispose(); this.markTex.dispose();
  }

  // ── 안개 · 장식 · 표시 ──
  _sync(B, sel, dt) {
    const vis = B.vis, t = this.M.t, H = this.M.h; let ch = false, mines = 0;
    for (let i = 0; i < NT; i++) { if (B.mine[i]) mines++; if (vis[i] !== this.vis[i]) { this.vis[i] = vis[i]; ch = true; } }
    if (mines !== this.mineN) { this.mineN = mines; ch = true; }
    // 안개 무늬: 보이는 정도를 부드럽게 따라간다
    const fc = this.fogCur, fd = this.fogTex.image.data, W2 = 2 * MW + 1, k = Math.min(1, dt * 4); let moved = this.fogDirty;
    for (let i = 0; i < NT; i++) { const to = vis[i] * 0.5, d = to - fc[i]; if (d > 0.004 || d < -0.004) { fc[i] += d * k; moved = true; } else if (d) { fc[i] = to; moved = true; } }
    if (moved) { this.fogDirty = false; for (let r = 0, i = 0; r < MH; r++) { const row = r * W2 * 4; for (let j = 0; j < W2; j++) fd[row + j * 4] = 0; for (let c = 0; c < MW; c++, i++) { const v = fc[i] * 255, j = 2 * c + (r & 1); fd[row + j * 4] = Math.max(fd[row + j * 4], v); fd[row + (j + 1) * 4] = v; if (c === MW - 1 && j + 2 < W2) fd[row + (j + 2) * 4] = v; if (c === 0 && j > 0) fd[row] = v; } } this.fogTex.needsUpdate = true; }
    // 표시: 배치 구역 · 카드 범위(가리킨 타일 둘레) · 포격 예고 · 고른 함선의 목적지
    let key = B.phase + "|" + this.hover + "|"; for (const q of B.pend) key += q.x.toFixed(1) + "," + q.z.toFixed(1) + ";"; for (const id of sel) { const u = B.units[id]; if (u && u.alive && u.path.length) key += "d" + u.dest; }
    if (key !== this.markKey) {
      this.markKey = key; const mk = this.mk, md = this.markTex.image.data; mk.fill(0);
      if (B.phase === "deploy") for (let i = (MH - FW.DEPLOY_ROWS) * MW; i < NT; i++) if (FW.inDeploy(this.M, i)) mk[i] = 4;
      for (const id of sel) { const u = B.units[id]; if (u && u.alive && u.path.length) mk[u.dest] = 2; }
      const area = (x, z, v) => { for (let i = 0; i < NT; i++) if (Math.hypot(FW.tileX(i) - x, FW.tileZ(i) - z) <= FW.AREA) mk[i] = v; };
      if (this.hover >= 0) { if (B.phase === "deploy") mk[this.hover] = 2; else area(FW.tileX(this.hover), FW.tileZ(this.hover), 1); }
      for (const q of B.pend) area(q.x, q.z, 3);
      for (let i = 0; i < NT; i++) md[i * 4] = mk[i] * 40; this.markTex.needsUpdate = true;
    }
    if (!ch) return;
    let nr = 0, ni = 0, nm = 0, nd = 0, ns = 0, nc = 0; const rc = this.L.rock, MS = this.mist ? this.mist.userData : null, step = MS ? Math.max(1, Math.ceil(this.mistTiles / MS.n)) : 1; let mi = 0;
    if (MS && !this.mistTiles) { let n = 0; for (let i = 0; i < NT; i++) { const kk = FW.TK[t[i]]; if (kk === "cloud" || kk === "dust" || kk === "storm" || kk === "ice") n++; } this.mistTiles = n || 1; }
    for (let i = 0; i < NT; i++) {
      const v = vis[i]; if (!v) continue;
      const kk = FW.TK[t[i]], x = FW.tileX(i), z = FW.tileZ(i), dim = v === 2 ? 1 : 0.32, y = H[i];
      if (kk === "rock" || kk === "debris") {
        const big = kk === "rock", n = big ? 2 : 2;
        for (let j = 0; j < n && nr < 2800; j++) {
          const a = hsh(i, j * 3 + 1) * PI * 2, rr = (big ? 0.5 : 0.7) * Math.sqrt(hsh(i, j * 3 + 2)), s = big ? 0.32 + hsh(i, j * 3 + 3) * 0.4 : 0.07 + hsh(i, j * 3 + 3) * 0.13;
          _m.compose(_v.set(x + Math.cos(a) * rr, big ? y - 0.25 + s * 0.4 - rr * 0.8 : y + 0.3 + hsh(i, j + 40) * 0.55, z + Math.sin(a) * rr), _q.setFromEuler(_e.set(a * 3, a * 5, a * 7)), big ? _s.set(s, s * (1.2 + hsh(i, j + 60) * 1.4), s) : _s.setScalar(s)); this.rock.setMatrixAt(nr, _m);
          this.rock.setColorAt(nr++, _c.set(rc).multiplyScalar(dim * (0.8 + hsh(i, j + 9) * 0.5)));
        }
      } else if (kk === "ice") { for (let j = 0; j < 2 && ni < 1500; j++) { const a = hsh(i, j + 71) * PI * 2, rr = 0.55 * hsh(i, j + 72), s = 0.5 + hsh(i, j + 73) * 0.9; _m.compose(_v.set(x + Math.cos(a) * rr, y - 0.15, z + Math.sin(a) * rr), _q.setFromEuler(_e.set((hsh(i, j + 74) - 0.5) * 0.5, a, (hsh(i, j + 75) - 0.5) * 0.5)), _s.set(0.6 + hsh(i, j + 76) * 0.5, s, 0.6 + hsh(i, j + 77) * 0.5)); this.spire.setMatrixAt(ni, _m); this.spire.setColorAt(ni++, _c.set(0xbfe8ff).multiplyScalar(dim)); } }
      else if (kk === "mine" && B.mine[i]) { for (let j = 0; j < 2 && nm < 200; j++) { const a = hsh(i, j + 21) * PI * 2; _m.compose(_v.set(x + Math.cos(a) * 0.45, y + 0.45 + hsh(i, j + 22) * 0.3, z + Math.sin(a) * 0.45), _q.setFromEuler(_e.set(a, a * 2, 0)), _s.setScalar(dim < 1 ? 0.8 : 1.15)); this.mineM.setMatrixAt(nm++, _m); } }
      else if (kk === "dock" && nd < 4) { _m.compose(_v.set(x, y + 0.75, z), _q.setFromEuler(_e.set(0.12, 0.4, 0.08)), _s.setScalar(1.25)); this.dockM.setMatrixAt(nd++, _m); }
      else if (kk === "relay" && ns < 200) { _m.compose(_v.set(x, y + 0.7 + hsh(i, 6) * 0.3, z), _q.setFromEuler(_e.set(0.3, hsh(i, 5) * 6, 0.2)), _s.setScalar(1.1)); this.relayM.setMatrixAt(ns++, _m); }
      if (MS && (kk === "cloud" || kk === "dust" || kk === "storm" || kk === "ice") && mi++ % step === 0 && nc < MS.n) {
        const tc = TC[kk]._c, s = 2.2 + hsh(i, 91) * 1.6; MS.P.setXYZ(nc, x + (hsh(i, 92) - 0.5) * 1.2, y + 0.45 + hsh(i, 93) * 0.5, z + (hsh(i, 94) - 0.5) * 1.2); MS.S.setX(nc, s * step ** 0.5);
        MS.C.setXYZW(nc, (tc[0] * 0.6 + 0.2) * dim, (tc[1] * 0.6 + 0.2) * dim, (tc[2] * 0.6 + 0.2) * dim, (kk === "ice" ? 0.1 : 0.2) * (v === 2 ? 1 : 0.5)); nc++;
      }
    }
    for (const [im, n] of [[this.rock, nr], [this.spire, ni], [this.mineM, nm], [this.dockM, nd], [this.relayM, ns]]) { im.count = n; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; }
    if (MS) { this.mist.geometry.instanceCount = nc; MS.P.needsUpdate = MS.C.needsUpdate = MS.S.needsUpdate = true; }
  }

  // ── 포화 · 폭발 ──
  _pos(u, out) { const r = this.rs.get(u.id); return r ? out.set(r.x, r.h, r.z) : out.set(u.x, this.hAt(u.x, u.z) + HOV[u.k === "bb" ? 0 : 1], u.z); }
  _shot(m, a, b, col, T, w, len = 0.3, delay = 0, boom = 0) { const s = this.shots[this.shotI]; this.shotI = (this.shotI + 1) % this.shotN; s.on = true; s.t = -delay; s.T = T; s.m = m; s.a.copy(a); s.b.copy(b); s.col = col; s.w = w; s.len = len; s.boom = boom; s.trail = 0; return s; }
  // 알갱이: kind 0 빛(가산) · 1 연기. 크기 s0 → s1, 수명 T, 처음 0.09초 동안 서서히 밝아진다(번쩍이지 않는다)
  _spr(kind, p, vx, vy, vz, T, s0, s1, col, a = 1, delay = 0, drag = 1.5) { const L = this.parts[kind], max = kind ? this.Q.spr >> 1 : this.Q.spr; if (L.length >= max - NSHIP * 3) return; _c.set(col); L.push({ x: p.x, y: p.y, z: p.z, vx, vy, vz, t: -delay, T, s0, s1, r: _c.r, g: _c.g, b: _c.b, a, drag }); }
  _ringFx(x, z, r, col, T, grow = 1, y = null) { this.fxRings.push({ x, z, y: y === null ? this.hAt(x, z) + 0.25 : y, r, col, t: 0, T, grow }); if (this.fxRings.length > 16) this.fxRings.shift(); }
  // 명중 불꽃: 작은 빛 + 튀는 불티
  _hit(p, col, s = 1, sparks = 3) {
    this._spr(0, p, 0, 0, 0, 0.42, 0.25 * s, 1.1 * s, col, 0.8);
    for (let i = 0; i < sparks; i++) { const a = hsh(i, this.shotI + (p.x * 31 | 0)) * PI * 2, e = hsh(i + 5, this.shotI) * 1.2, v = (1.5 + hsh(i + 9, this.shotI) * 2.5) * s; this._spr(0, p, Math.cos(a) * Math.cos(e) * v, Math.sin(e) * v, Math.sin(a) * Math.cos(e) * v, 0.5 + hsh(i, 3) * 0.3, 0.16 * s, 0.03, 0xffd9a0, 0.9, 0, 2.5); }
  }
  // 폭발: 빛 덩이(천천히 부풀며 사그라진다) + 불티 + 연기 + 번지는 고리. big = 주 전함(잇달아 여러 번)
  _explode(p, big, col = 0xff9a40) {
    const s = big ? 2.6 : 1, n = big ? 22 : 10, seed = (p.x * 13 + p.z * 7) | 0;
    this._spr(0, p, 0, 0.2, 0, 0.9 * (big ? 1.5 : 1), 0.5 * s, 2.8 * s, 0xfff0c8, 0.75);
    this._spr(0, p, 0, 0.3, 0, 1.3 * (big ? 1.4 : 1), 0.8 * s, 4.0 * s, col, 0.6);
    for (let i = 0; i < n; i++) { const a = hsh(i, seed) * PI * 2, e = (hsh(i + 20, seed) - 0.3) * 1.4, v = (2 + hsh(i + 40, seed) * 4) * (big ? 1.5 : 1); this._spr(0, p, Math.cos(a) * Math.cos(e) * v, Math.sin(e) * v, Math.sin(a) * Math.cos(e) * v, 0.8 + hsh(i, 61) * 0.8, 0.22 * s ** 0.5, 0.04, i % 3 ? 0xffb060 : 0xfff0c0, 0.95, hsh(i, 5) * 0.1, 1.8); }
    for (let i = 0; i < (big ? 9 : 4); i++) { const a = hsh(i + 70, seed) * PI * 2, rr = hsh(i + 80, seed) * 0.6 * s; _v4.set(p.x + Math.cos(a) * rr, p.y + hsh(i, 9) * 0.3 * s, p.z + Math.sin(a) * rr); this._spr(1, _v4, Math.cos(a) * 0.3, 0.35 + hsh(i, 8) * 0.3, Math.sin(a) * 0.3, 2.2 + hsh(i, 7) * 1.2, 0.7 * s, 2.3 * s, 0x2a2420, 0.5, 0.15 + i * 0.05, 0.6); }
    this._ringFx(p.x, p.z, 2.2 * s, col, 0.9 * (big ? 1.4 : 1), 1, p.y - 0.3);
    if (big) for (let i = 0; i < 7; i++) { const q = new V3(p.x + (hsh(i, 3) - 0.5) * 4.2, p.y + (hsh(i, 4) - 0.5) * 0.9, p.z + (hsh(i, 5) - 0.5) * 4.2); this.later.push({ t: 0.25 + i * 0.26, f: () => { this._spr(0, q, 0, 0.2, 0, 0.8, 0.4, 2.2, i % 2 ? 0xff8a3a : 0xffd9a0, 0.7); this._hit(q, 0xffb060, 1.4, 5); this._spr(1, q, 0, 0.5, 0, 2.4, 0.6, 2.4, 0x2a2420, 0.45, 0.1, 0.6); } }); }
  }
  // 굽어 날아가는 미사일 n 발 (연기 꼬리)
  _missiles(a, b, n, col) {
    for (let i = 0; i < n; i++) {
      const sgn = i % 2 ? 1 : -1, k = 0.9 + ((i >> 1) % 3) * 0.8;
      _v3.subVectors(b, a); const len = _v3.length() || 1, px = -_v3.z / len, pz = _v3.x / len;
      const s = this._shot(2, a, _v3.set(b.x + (hsh(i, this.shotI) - 0.5) * 0.9, b.y + (hsh(i + 3, this.shotI) - 0.5) * 0.3, b.z + (hsh(i + 7, this.shotI) - 0.5) * 0.9), col, 0.9 + len * 0.045, 0.09, 0.1, i * 0.09, 0.6);
      s.c.set((a.x + b.x) / 2 + px * sgn * k * (1 + len * 0.1), Math.max(a.y, b.y) + 1.4 + k * 0.7, (a.z + b.z) / 2 + pz * sgn * k * (1 + len * 0.1)); s.trail = 1;
    }
  }
  events(B) {
    const U = B.units;
    for (const e of B.ev) {
      if (e.t === "shot") {
        const a = U[e.a], b = U[e.b]; if (!(a.side === 0 || a.seen) && !(b.side === 0 || b.seen)) continue;
        this._pos(a, _v); this._pos(b, _v2);
        _v2.x += (hsh(e.a, this.shotI) - 0.5) * (b.k === "bb" ? 1.6 : 0.6); _v2.z += (hsh(e.b, this.shotI + 3) - 0.5) * (b.k === "bb" ? 1.6 : 0.6);
        if (e.k === "beam") {
          _v3.subVectors(_v2, _v).normalize(); _v.addScaledVector(_v3, BBL * 0.42); _v.y -= 0.25;
          this._shot(1, _v, _v2, a.side ? 0xff5a28 : 0x3fb8ff, 0.7, 0.26); this._shot(1, _v, _v2, a.side ? 0xffd0a0 : 0xe8fbff, 0.5, 0.08);
          this._spr(0, _v, 0, 0, 0, 0.6, 0.5, 1.8, a.side ? 0xff7a40 : 0x6fd0ff, 0.7); this._hit(_v2, a.side ? 0xff9050 : 0x9fe8ff, 1.5, 6); this._spr(1, _v2, 0, 0.4, 0, 1.6, 0.4, 1.5, 0x2a2420, 0.35, 0.2, 0.6);
        } else if (e.k === "gun") {
          for (let i = 0; i < 3; i++) this._shot(0, _v, _v3.set(_v2.x + (hsh(i, e.a) - 0.5) * 0.3, _v2.y, _v2.z + (hsh(i, e.b) - 0.5) * 0.3), a.side ? 0xffa060 : 0x9ff0ff, 0.3, 0.05, 0.35, i * 0.08, i === 2 ? 0.35 : 0);
          this._spr(0, _v, 0, 0, 0, 0.25, 0.2, 0.6, a.side ? 0xffb080 : 0xbff4ff, 0.6);
        } else if (e.k === "msl") this._missiles(_v, _v2, e.n, a.side ? 0xffa060 : 0xffe9b0);
        else if (e.k === "wing") this._wingFire(e.a, a, _v2);
      } else if (e.t === "die") { const u = U[e.id]; this._pos(u, _v); this._explode(_v, u.k === "bb", u.side ? 0xff7a3a : 0xff9a40); }
      else if (e.t === "missile") { const b = U[e.b]; this._pos(b, _v2); const own = B.bb[e.side]; if (own.alive && (e.side === 0 || own.seen)) this._pos(own, _v); else _v.set(_v2.x + (e.side ? 4 : -4), _v2.y + 7, _v2.z + (e.side ? -6 : 6)); this._missiles(_v, _v2, 3, e.side ? 0xff9a60 : 0xffe08a); }
      else if (e.t === "strike") {
        const y = this.hAt(e.x, e.z);
        for (let i = 0; i < 7; i++) { const a = i * 0.9, rr = i ? FW.AREA * 0.62 : 0; _v2.set(e.x + Math.cos(a) * rr, y + 0.4, e.z + Math.sin(a) * rr); _v.set(_v2.x + 3, y + 40, _v2.z - 9); this._shot(1, _v, _v2, e.side ? 0xff6030 : 0xffc860, 0.75, 0.3).t = -i * 0.09; const q = _v2.clone(); this.later.push({ t: 0.1 + i * 0.09, f: () => { this._spr(0, q, 0, 0.3, 0, 1.0, 0.6, 3.0, e.side ? 0xff7040 : 0xffb050, 0.6); this._hit(q, 0xffd9a0, 1.6, 5); this._spr(1, q, 0, 0.5, 0, 2.2, 0.8, 2.6, 0x2a2420, 0.4, 0.2, 0.6); } }); }
        this._ringFx(e.x, e.z, FW.AREA, e.side ? 0xff7040 : 0xffd070, 1.1, 1);
      } else if (e.t === "mine") { const u = U[e.id]; if (u.side === 0 || u.seen) { this._pos(u, _v); _v.y -= 0.4; this._spr(0, _v, 0, 0.2, 0, 0.7, 0.4, 2.0, 0xff6a70, 0.65); this._hit(_v, 0xffa0a0, 1.2, 6); this._spr(1, _v, 0, 0.4, 0, 1.8, 0.5, 1.8, 0x2a2024, 0.4, 0.1, 0.6); } }
      else if (e.t === "card") {
        const C = FW.CARDS[e.k], col = e.side ? 0xff6a48 : e.k === "repair" ? 0x6fe08a : 0x7fe6ff;
        if (C.pt) { if (e.side === 0 || B.vis[FW.tileAt(e.x, e.z)] === 2) this._ringFx(e.x, e.z, e.k === "ping" ? 9.5 : FW.AREA, e.side ? 0xff6a48 : e.k === "emp" ? 0x7f9cff : 0xffd070, 1.2); }
        else for (const u of U) if (u.alive && u.side === e.side && (u.side === 0 || u.seen) && (e.k !== "wall" || u.k === "bb")) { this._pos(u, _v); this._ringFx(u.x, u.z, u.k === "bb" ? 3.2 : 1.7, col, 1.0, 1, _v.y - 0.3); }
      }
    }
    B.ev.length = 0;
  }
  // 드론 편대 사격: 표적 가까이의 드론 몇 기가 예광탄을 쏜다
  _wingFire(id, a, tgt) {
    const s = this._sq(id); if (s < 0) return; const N = this.dN, o = s * N, col = a.side ? 0xffa070 : 0x9fe8ff; let n = 0;
    this.dFire[s] = 2.6;
    for (let j = 0; j < N && n < 6; j += 1 + ((N / 7) | 0)) { const i = o + ((j + this.shotI) % N); if (!this.dOn[i]) continue; _v3.set(this.dp[i * 3], this.dp[i * 3 + 1], this.dp[i * 3 + 2]); _v4.set(tgt.x + (hsh(i, 1) - 0.5) * 0.8, tgt.y + (hsh(i, 2) - 0.5) * 0.3, tgt.z + (hsh(i, 3) - 0.5) * 0.8); this._shot(0, _v3, _v4, col, 0.22 + n * 0.02, 0.035, 0.45, n * 0.07, n % 2 ? 0 : 0.25); n++; }
    if (!n) { this._pos(a, _v3); this._shot(0, _v3, tgt, col, 0.3, 0.04, 0.3, 0, 0.3); }
  }
  // 유닛 id → 편대 번호 (기함만. 한 편에 주 전함 1 + 기함 NFL 이 차례로 놓여 있다)
  _sq(id) { const k = id % (FW.NFL + 1); return k === 0 ? -1 : ((id / (FW.NFL + 1)) | 0) * FW.NFL + k - 1; }
  // 드론 떼: 평소엔 기함 뒤 쐐기 대형으로 따라가고, 교전하면 표적 둘레를 떼 지어 돈다. 편대 전력이 줄면 수가 준다
  _swarm(dt, B) {
    const N = this.dN, U = B.units, P = this.dp, Vv = this.dv, On = this.dOn, DM = this.drone, t = this.t; let top = 0;
    for (const u of U) {
      const s = this._sq(u.id); if (s < 0) continue;
      const r = this.rs.get(u.id), o = s * N, show = !!r && r.k > 0.05, cnt = u.alive && show ? Math.max(1, Math.ceil(N * u.sq)) : 0, prev = this.dCnt[s]; this.dCnt[s] = cnt;
      if (!show && !prev) continue;
      if (this.dFire[s] > 0) this.dFire[s] -= dt;
      const e = u.alive && u.tgt >= 0 ? U[u.tgt] : null, er = e && this.rs.get(e.id), atk = !!(er && er.k > 0.3 && e.alive && (this.dFire[s] > 0 || Math.hypot(e.x - u.x, e.z - u.z) < 8.2));
      const ca = r ? r.a : 0, cs = Math.sin(ca), cc = Math.cos(ca); let ax = 0, ay = 0, az = 0, n = 0;
      if (atk) for (let j = 0; j < cnt; j++) { const i = o + j; if (On[i]) { ax += Vv[i * 3]; ay += Vv[i * 3 + 1]; az += Vv[i * 3 + 2]; n++; } }
      if (n) { ax /= n; ay /= n; az /= n; }
      for (let j = 0; j < N; j++) {
        const i = o + j, i3 = i * 3;
        if (j >= cnt) { if (On[i]) { On[i] = 0; DM.setMatrixAt(i, ZERO); if (show && u.alive) { _v.set(P[i3], P[i3 + 1], P[i3 + 2]); this._spr(0, _v, 0, 0, 0, 0.45, 0.12, 0.7, u.side ? 0xff9a60 : 0xffc080, 0.7); } } continue; }
        if (!On[i]) { On[i] = 1; P[i3] = r.x + (hsh(i, 1) - 0.5) * 0.4; P[i3 + 1] = r.h - 0.1; P[i3 + 2] = r.z + (hsh(i, 2) - 0.5) * 0.4; Vv[i3] = Vv[i3 + 1] = Vv[i3 + 2] = 0; }
        let gx, gy, gz, kp, kd, vmax;
        if (atk) {
          // 표적 둘레를 저마다의 반지름·높이로 돈다 (절반은 반대로)
          const dir = j & 1 ? 1 : -1, w = (0.9 + hsh(i, 3) * 0.7) * dir, ph = t * w + hsh(i, 4) * PI * 2, rad = (e.k === "bb" ? 2.0 : 1.0) + hsh(i, 5) * 1.6;
          gx = er.x + Math.cos(ph) * rad; gz = er.z + Math.sin(ph) * rad; gy = er.h + 0.15 + Math.sin(ph * 1.7 + j) * 0.5 + hsh(i, 6) * 0.5; kp = 5; kd = 1.6; vmax = 7.5;
        } else {
          // 쐐기 대형 자리: 기함 뒤 양옆으로 줄지어
          const row = (j >> 1) % 6, lay = (j / 12) | 0, sd = j & 1 ? 1 : -1, lx = sd * (0.5 + row * 0.2 + lay * 0.07) + (hsh(i, 7) - 0.5) * 0.1, lz = 0.2 + row * 0.24 + lay * 0.34 + (hsh(i, 8) - 0.5) * 0.12, ly = 0.12 + lay * 0.2 + (hsh(i, 9) - 0.5) * 0.14;
          gx = r.x + lx * cc + lz * cs; gz = r.z - lx * cs + lz * cc; gy = r.h + ly; kp = 9; kd = 5; vmax = 9;
        }
        let fx = (gx - P[i3]) * kp - Vv[i3] * kd, fy = (gy - P[i3 + 1]) * kp - Vv[i3 + 1] * kd, fz = (gz - P[i3 + 2]) * kp - Vv[i3 + 2] * kd;
        if (atk) {
          // 떼: 가까운 드론과는 벌어지고(분리), 무리의 평균 속도를 조금 따른다(정렬)
          for (let q = 1; q <= 3; q++) { const m = o + ((j + q * 5) % cnt), m3 = m * 3; if (m === i || !On[m]) continue; const dx = P[i3] - P[m3], dy = P[i3 + 1] - P[m3 + 1], dz = P[i3 + 2] - P[m3 + 2], d2 = dx * dx + dy * dy + dz * dz; if (d2 < 0.2 && d2 > 1e-5) { const f = (0.45 - Math.sqrt(d2)) * 14 / Math.sqrt(d2); fx += dx * f; fy += dy * f; fz += dz * f; } }
          fx += (ax - Vv[i3]) * 0.6; fy += (ay - Vv[i3 + 1]) * 0.6; fz += (az - Vv[i3 + 2]) * 0.6;
          const fl = Math.hypot(fx, fy, fz); if (fl > 16) { fx *= 16 / fl; fy *= 16 / fl; fz *= 16 / fl; }
        }
        Vv[i3] += fx * dt; Vv[i3 + 1] += fy * dt; Vv[i3 + 2] += fz * dt;
        const sp = Math.hypot(Vv[i3], Vv[i3 + 1], Vv[i3 + 2]); if (sp > vmax) { const k = vmax / sp; Vv[i3] *= k; Vv[i3 + 1] *= k; Vv[i3 + 2] *= k; }
        P[i3] += Vv[i3] * dt; P[i3 + 1] += Vv[i3 + 1] * dt; P[i3 + 2] += Vv[i3 + 2] * dt;
        const floor = this.M.h[FW.tileAt(P[i3], P[i3 + 2])] + 0.3; if (P[i3 + 1] < floor) { P[i3 + 1] = floor; if (Vv[i3 + 1] < 0) Vv[i3 + 1] = 0; }
        // 기수: 빠르면 가는 쪽, 느리면 기함과 같은 쪽
        const yaw = sp > 0.6 ? Math.atan2(-Vv[i3], -Vv[i3 + 2]) : ca, pit = sp > 0.6 ? Math.asin(Math.max(-0.7, Math.min(0.7, Vv[i3 + 1] / sp))) : 0;
        _m.compose(_v.set(P[i3], P[i3 + 1], P[i3 + 2]), _q.setFromEuler(_e.set(pit, yaw, 0)), _s.setScalar(r.k * 0.62)); DM.setMatrixAt(i, _m);
      }
      top = Math.max(top, o + N);
    }
    DM.count = this.droneG.count = top; DM.instanceMatrix.needsUpdate = true;
  }

  // ── 시점 ──
  _k() { return (2 * this.d * Math.tan((this.camera.fov * PI) / 360)) / this.H; }
  // 화면에서 끈 만큼 바라보는 곳을 옮긴다
  pan(dx, dy) { const k = this._k(), g = this.g, c = Math.cos(this.yaw), s = Math.sin(this.yaw), f = (dy * k) / Math.max(0.35, Math.sin(this.el)); g.x = Math.max(-2, Math.min(XM + 2, g.x - c * dx * k - s * f)); g.z = Math.max(-2, Math.min(ZM + 2, g.z + s * dx * k - c * f)); this.tx = g.x; this.tz = g.z; }
  // 월드 길이만큼 옮긴다(키보드): dx 오른쪽 · dz 앞(화면 위)
  move(dx, dz) { const g = this.g, c = Math.cos(this.yaw), s = Math.sin(this.yaw); g.x = Math.max(-2, Math.min(XM + 2, g.x + c * dx - s * dz)); g.z = Math.max(-2, Math.min(ZM + 2, g.z - s * dx - c * dz)); }
  rotate(da, de) { const g = this.g; g.yaw += da; g.el = Math.max(0.2, Math.min(1.5, g.el + de)); }
  zoomBy(k) { this.g.d = Math.max(7, Math.min(150, this.g.d * k)); }
  focus(x, z, snap) { const g = this.g; g.x = Math.max(0, Math.min(XM, x)); g.z = Math.max(0, Math.min(ZM, z)); if (snap) { this.tx = g.x; this.tz = g.z; this.ty = this.hAt(g.x, g.z); } }
  // 시점을 처음 모습으로(방향 · 기울기 · 거리)
  resetView(snap) { const g = this.g; g.yaw = Math.round(this.yaw / (2 * PI)) * 2 * PI; g.el = 0.8; g.d = 34; if (snap) { this.yaw = g.yaw = 0; this.el = g.el; this.d = g.d; this.tx = g.x; this.tz = g.z; this.ty = this.hAt(g.x, g.z); } }
  _cam(dt) {
    const r = this.rect, c = this.camera, g = this.g, k = Math.min(1, dt * 8);
    c.aspect = this.W / this.H;
    this.d += (g.d - this.d) * k; this.yaw += (g.yaw - this.yaw) * k; this.el += (g.el - this.el) * k;
    this.tx += (g.x - this.tx) * Math.min(1, dt * 7); this.tz += (g.z - this.tz) * Math.min(1, dt * 7); this.ty += (this.hAt(this.tx, this.tz) - this.ty) * Math.min(1, dt * 3);
    const i = ease(this.intro), d = this.d * (1 + i * 1.6), el = Math.min(1.5, this.el + i * 0.5), ce = Math.cos(el), yaw = this.yaw + i * 0.5;
    c.position.set(this.tx + Math.sin(yaw) * ce * d, this.ty + Math.sin(el) * d, this.tz + Math.cos(yaw) * ce * d);
    const floor = this.hAt(c.position.x, c.position.z) + 1.2; if (c.position.y < floor) c.position.y = floor;
    c.lookAt(this.tx, this.ty, this.tz);
    c.setViewOffset(this.W, this.H, this.W / 2 - (r.x + r.w / 2), this.H / 2 - (r.y + r.h / 2), this.W, this.H);
    c.updateMatrixWorld(); c.updateProjectionMatrix();
    this.sky.position.copy(c.position); this.stars.position.copy(c.position);
  }
  // 월드 (x, z, 높이) → 화면 { x, y }
  toScreen(x, z, h = 0, out = {}) { _v.set(x, h, z).project(this.camera); out.x = (_v.x * 0.5 + 0.5) * this.W; out.y = (-_v.y * 0.5 + 0.5) * this.H; out.z = _v.z; return out; }
  _ray(sx, sy) { const c = this.camera; _v.set((sx / this.W) * 2 - 1, -(sy / this.H) * 2 + 1, 0.5).unproject(c); return _v.sub(c.position).normalize(); }
  // 화면 좌표 → 타일 번호 (맵 밖이면 -1): 시선을 따라가며 지형과 만나는 곳을 찾는다
  pickTile(sx, sy) {
    const c = this.camera, d = this._ray(sx, sy); if (d.y > -0.02) return -1;
    let k = Math.max(0, (c.position.y - HMAX) / -d.y), x = 0, z = 0;
    for (let n = 0; n < 500; n++, k += 0.25) { x = c.position.x + d.x * k; z = c.position.z + d.z * k; const y = c.position.y + d.y * k; if (y < -2) break; if (x < -1 || z < -1 || x > XM + 1 || z > ZM + 1) continue; if (y <= this.M.h[FW.tileAt(x, z)] + 0.05) { const i = FW.tileAt(x, z); return Math.hypot(FW.tileX(i) - x, FW.tileZ(i) - z) < 1.1 ? i : -1; } }
    return -1;
  }
  // 화면 좌표에 가장 가까운 함선의 id (없으면 -1). side 0 = 내 함선 · 1 = 보이는 적. out.d = 그 거리(px)
  pickShip(sx, sy, units, side, out) { let best = -1, bd = 38; const o = {}; for (const u of units) { if (!u.alive || u.side !== side || (side === 1 && !u.seen)) continue; const r = this.rs.get(u.id); this.toScreen(r ? r.x : u.x, r ? r.z : u.z, r ? r.h : 1, o); if (o.z > 1) continue; const d = Math.hypot(o.x - sx, o.y - sy) - (u.k === "bb" ? 14 : 0); if (d < bd) { bd = d; best = u.id; } } if (out) out.d = bd; return best; }
  // 지금 화면에 들어오는 맵 범위(네 귀퉁이의 월드 x·z) — 작은 지도용
  viewPoly() {
    const r = this.rect, c = this.camera, out = [];
    for (const [fx, fy] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { const d = this._ray(r.x + r.w * fx, r.y + r.h * fy), k = d.y < -0.03 ? Math.min(160, c.position.y / -d.y) : 160; out.push(c.position.x + d.x * k, c.position.z + d.z * k); }
    return out;
  }

  // 한 프레임. B = 전투 · sel = 고른 함선 id 들 · live = 실행 단계(포화·이동이 흐른다)
  frame(dt, rect, W, H, B, sel) {
    this.rect = rect; this.W = W; this.H = H; this.t += dt;
    if (this.intro > 0) this.intro = Math.max(0, this.intro - dt / 1.6);
    this._cam(dt);
    this.stars.material.uniforms.uPx.value = Math.max(1, this.r.getPixelRatio()) * (H / 520 + 0.45);
    if (this.planet) this.planet.rotation.y += dt * 0.0025;
    this._sync(B, sel, dt);
    for (let i = this.later.length - 1; i >= 0; i--) if ((this.later[i].t -= dt) <= 0) { const f = this.later[i].f; this.later.splice(i, 1); f(); }
    const U = B.units, car = [0, 0], k1 = Math.min(1, dt * 12), fk = this.flK, cmd = B.phase !== "run"; let nh = 0, nr = 0, nl = 0, nsd = 0;
    this.big[0].visible = this.big[1].visible = false;
    const R = this.ring, ring = (x, y, z, r, col) => { if (nr >= this.ringN) return; _m.compose(_v.set(x, y, z), _q.identity(), _s.setScalar(r)); R.setMatrixAt(nr, _m); R.setColorAt(nr++, col); };
    const lp = this.line.geometry.attributes.position, lc = this.line.geometry.attributes.color, seg = (ax, ay, az, bx, by, bz, r, g, b) => { if (nl >= this.lineN) return; lp.setXYZ(nl * 2, ax, ay, az); lp.setXYZ(nl * 2 + 1, bx, by, bz); lc.setXYZ(nl * 2, r, g, b); lc.setXYZ(nl * 2 + 1, r, g, b); nl++; };
    const A = this.sprA.userData; let na = 0;
    const glow = (x, y, z, s, col, a) => { if (na >= A.n) return; _c.set(col); A.P.setXYZ(na, x, y, z); A.S.setX(na, s); A.C.setXYZW(na, _c.r, _c.g, _c.b, a); na++; };
    const Hh = this.M.h;
    for (const u of U) {
      let r = this.rs.get(u.id); const bb = u.k === "bb", hov = HOV[bb ? 0 : 1];
      if (!r) { r = { x: u.x, z: u.z, a: Math.atan2(-u.hx, -u.hz), k: 0, h: this.hAt(u.x, u.z) + hov, g: 0 }; this.rs.set(u.id, r); }
      const show = u.alive && (u.side === 0 || u.seen);
      r.k += ((show ? 1 : 0) - r.k) * Math.min(1, dt * 5);
      r.x += (u.x - r.x) * k1; r.z += (u.z - r.z) * k1;
      r.g = this.hAt(r.x, r.z); r.h += (r.g + hov - r.h) * Math.min(1, dt * 4);
      if (r.k < 0.02) continue;
      // 뱃머리: 가는 쪽, 서 있으면 겨눈 쪽
      const mv = u.path.length || u.tgt < 0 || u.fx === undefined, hx_ = mv ? u.hx : u.fx, hz_ = mv ? u.hz : u.fz;
      let da = Math.atan2(-hx_, -hz_) - r.a; da = Math.atan2(Math.sin(da), Math.cos(da)); r.a += da * Math.min(1, dt * (bb ? 1.5 : 3));
      const sn = Math.sin(r.a), cs = Math.cos(r.a), moving = !cmd && u.path.length > 0;
      r.sp = (r.sp || 0) + ((moving ? 1 : 0.45) - (r.sp || 0)) * Math.min(1, dt * 2);
      _q.setFromEuler(_e.set(0, r.a, 0));
      if (bb) { const g = this.big[u.side]; g.visible = true; g.position.set(r.x, r.h, r.z); g.quaternion.copy(_q); g.scale.setScalar(r.k); }
      else { const n = car[u.side]++; _m.compose(_v.set(r.x, r.h, r.z), _q, _s.setScalar(r.k * fk)); for (const im of this.car[u.side]) im.setMatrixAt(n, _m); }
      // 엔진 빛(늘 같은 밝기 — 움직일 때 조금 커진다)
      const el = bb ? BBL * 0.49 : FLL * 0.46, es = (bb ? 1.9 : 0.85) * (0.75 + 0.35 * r.sp) * r.k;
      glow(r.x + sn * el, r.h, r.z + cs * el, es, THR[u.side], 0.55); if (bb) for (const sx of [-0.34, 0.34]) glow(r.x + sn * el + cs * sx, r.h, r.z + cs * el - sn * sx, es * 0.7, THR[u.side], 0.5);
      // 지형에 지는 그림자 · 발밑 고리 · 지형까지 내린 줄
      _m.compose(_v.set(r.x - this.L.sunV.x * 0.8, r.g + 0.12, r.z - this.L.sunV.z * 0.8), _q, _s.set((bb ? 2.6 : 1.3) * r.k, 1, (bb ? 6.4 : 3) * r.k)); this.shadow.setMatrixAt(nsd++, _m);
      const sc = _c.set(SIDE[u.side]), ry = r.h - (bb ? 0.75 : 0.42);
      ring(r.x, ry, r.z, (bb ? 2.5 : 1.25) * r.k, sc.multiplyScalar(u.stun > 0 ? 0.15 : 0.42));
      seg(r.x, ry, r.z, r.x, r.g, r.z, sc.r * 0.5, sc.g * 0.5, sc.b * 0.5);
      if (u.side === 0 && sel.has(u.id)) ring(r.x, ry + 0.02, r.z, bb ? 2.85 : 1.5, _c.set(0xd8f2ff).multiplyScalar(0.75));
      // 내 함선의 길(명령 단계엔 모두, 실행 중엔 고른 함선만) · 공격선
      if (u.side === 0 && u.alive && u.path.length && (cmd || sel.has(u.id))) {
        const on = sel.has(u.id), kk = on ? 0.9 : 0.34; let px = r.x, py = r.g + 0.2, pz = r.z;
        for (const j of u.path) { const qx = FW.tileX(j), qz = FW.tileZ(j), qy = Hh[j] + 0.2; seg(px, py, pz, qx, qy, qz, 0.31 * kk, 0.85 * kk, kk); px = qx; py = qy; pz = qz; }
        ring(px, py, pz, 0.55, _c.set(0x4fd8ff).multiplyScalar(on ? 1 : 0.45));
        if (u.atk >= 0) { const e = U[u.atk], er = this.rs.get(u.atk); if (e.alive && er) { seg(r.x, r.h, r.z, er.x, er.h, er.z, 0.9 * kk, 0.3 * kk, 0.2 * kk); ring(er.x, er.h - 0.4, er.z, e.k === "bb" ? 3.1 : 1.6, _c.set(0xff5a40).multiplyScalar(kk)); } }
      }
      if (u.alive) {
        const top = r.h + (bb ? 1.5 : 0.8);
        this.hpP.setXYZ(nh, r.x, top, r.z); this.hpV.setXYZW(nh, Math.max(0, u.hp / u.max), u.side, bb ? 0.075 : 0.042, u.shield > 0 ? 1 : 0); nh++;
        if (!bb) { this.hpP.setXYZ(nh, r.x, top, r.z); this.hpV.setXYZW(nh, u.sq, 2, 0.042, 0); nh++; }
      }
    }
    // 카드 효과 고리(한 번 번지고 사라진다) · 집중 포화 범위 · 포격 예고
    for (let i = this.fxRings.length - 1; i >= 0; i--) { const f = this.fxRings[i]; if ((f.t += dt) >= f.T) { this.fxRings.splice(i, 1); continue; } const k = f.t / f.T; ring(f.x, f.y, f.z, f.r * (f.grow ? 0.2 + 0.8 * Math.sqrt(k) : 1), _c.set(f.col).multiplyScalar((1 - k) * (1 - k) * Math.min(1, k * 8))); }
    for (let s = 0; s < 2; s++) { const fc = B.buf[s].focus; if (fc && fc.until > B.t) ring(fc.x, this.hAt(fc.x, fc.z) + 0.3, fc.z, FW.AREA, _c.set(s ? 0xff5a40 : 0xffd070).multiplyScalar(0.55)); }
    for (const q of B.pend) ring(q.x, this.hAt(q.x, q.z) + 0.3, q.z, FW.AREA, _c.set(q.side ? 0xff5a40 : 0xffb050).multiplyScalar(0.8));
    R.count = nr; R.instanceMatrix.needsUpdate = true; if (R.instanceColor) R.instanceColor.needsUpdate = true;
    lp.needsUpdate = true; lc.needsUpdate = true; this.line.geometry.setDrawRange(0, nl * 2);
    for (let s = 0; s < 2; s++) for (const im of this.car[s]) { im.count = car[s]; im.instanceMatrix.needsUpdate = true; }
    this.shadow.count = nsd; this.shadow.instanceMatrix.needsUpdate = true;
    this.hp.geometry.instanceCount = nh; this.hpP.needsUpdate = true; this.hpV.needsUpdate = true; this.hp.material.uniforms.uAsp.value = W / H;
    this._swarm(dt, B);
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
      if (s.m === 1) { _v.copy(s.a); _v2.copy(s.b); f = (1 - k) * (1 - k) * Math.min(1, k * 7); }
      else if (s.m === 2) {
        bez(s, Math.max(0, k - s.len), _v); bez(s, k, _v2); f = Math.min(1, k * 6);
        // 연기 꼬리 · 분사 빛
        if ((s.trail += dt) > 0.045) { s.trail = 0.001; this._spr(1, _v, 0, 0.05, 0, 0.9, 0.12, 0.5, 0x8a8480, 0.3, 0, 0.5); this._spr(0, _v2, 0, 0, 0, 0.16, 0.3, 0.12, s.col, 0.7); }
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
        const k = p.t / p.T, a = p.a * Math.min(1, p.t / 0.09) * (1 - k) * (kind ? 1 : 1 - k);
        D.P.setXYZ(n, p.x, p.y, p.z); D.S.setX(n, p.s0 + (p.s1 - p.s0) * (1 - (1 - k) * (1 - k))); D.C.setXYZW(n, p.r, p.g, p.b, a); n++;
      }
      (kind ? this.sprS : this.sprA).geometry.instanceCount = n; D.P.needsUpdate = D.C.needsUpdate = D.S.needsUpdate = true;
    }
  }
}
