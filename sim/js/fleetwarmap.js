// 함대전 전역 맵(3D) — 넓은 육각 지형과 그 위에서 싸우는 양쪽 함대들, 뒤에 떠 있는 거대한 행성을 그린다 (fleetwarui.js 가 쓴다)
//  · 지형: 타일 60 × 64칸을 고도가 있는 입체 면으로 잇는다(타일 가운데 = 그 타일 고도, 모서리 = 맞닿은 세 타일의 평균 → 끊김 없는 면). 10줄씩 묶은 조각(시야 밖 조각은 그리지 않는다)
//    빛깔은 정점 색(행성 바탕 두 색 + 지형 종류), 질감은 캔버스에 그린 잡음 한 장(밝기 + 법선), 해 그림자·골짜기 그늘은 만들 때 정점에 구워 둔다. 림라이트 · 골안개 · 먼 안개는 셰이더
//    시야 밖 전장은 어둡게(안개 무늬 한 장), 전장의 주인은 타일 테두리 빛깔로(표시 무늬 한 장: 주인 · 경계 · 고른 전장)
//  · 장식: 바위·잔해 / 얼음 기둥 / 기뢰 / 수리 정거장 / 중계 위성 / 구름 덩이 — 종류마다 InstancedMesh 하나
//  · 함대: 기함(megaShip, 편마다 한 척) · 주력함 · 호위함을 InstancedMesh 로(선체마다 4회: 금속 · 무광 · 발광 · 분사 불꽃/항해등). 등불은 늘 같은 밝기
//    함대 하나 = 주력함(본진 함대는 기함) + 호위함 셋 + 드론 편대(품질에 따라 10 · 18 · 30기). 전력이 줄면 호위함과 드론 수가 준다
//    드론은 양쪽 모두 InstancedMesh 둘(몸체 · 분사 빛). 평소엔 주력함 곁 대형, 교전하면 떼 지어 표적으로 날아가 돈다
//  · 포화: 같은 전장에 양쪽이 있으면 빔 · 예광탄 · 굽어 날아가는 미사일(연기 꼬리) · 폭발(빛 덩이 + 불티 + 연기 + 번지는 고리)이 오간다. 모두 한 번 그리고 사그라진다 — 화면 전체 섬광·점멸·반복 없음
//  · 배경: 성운(셰이더로 한 번 구워 둔 무늬) · 별 · 먼 해 · 대기 테두리가 빛나는 행성(Saturn 은 고리와 고리에 드리운 그림자)
//  · 시점: 맵 위 한 점을 바라보며 자유롭게 돈다 — 옮기기(pan) · 돌리기/기울이기(rotate: 수직 탑뷰부터 수평선 아래에서 올려다보기까지) · 확대(zoomBy) · 프리셋(preset) · 처음으로(resetView)
//    출격(dive): 고른 전장의 함대 사이로 파고든다 · 복귀(riseFrom): 그 전장에서 물러나며 넓어진다
//  · 품질(낮음 · 보통 · 높음): 드론 수 · 지형 분할 · 질감 · 별 · 구름 덩이 · 불티 수 · 포화 빈도가 달라진다. 따로 캔버스를 만들지 않는다: 게임 렌더러로 이 장면을 그린다 (main.js → ui.fwFrame)
import * as THREE from "../vendor/three.module.min.js";
import * as FW from "./fleetwarcore.js";
import { planetTexture, ringTexture, ringGeo } from "./fleetwarholo.js";
import { allyShip, eiaShip, megaShip } from "./fleetmodels.js";
import { toonMat } from "./toon.js";

const DMAX = Math.round(340 * FW.SR), V3 = THREE.Vector3, PI = Math.PI, NT = FW.NT, MW = FW.MW, MH = FW.MH, XM = FW.XM, ZM = FW.ZM;
const QN = {
  low: { fxm: 0.5, drones: 8, sub: 1, det: 0, stars: 900, mist: 0, spr: 520, neb: 1024, ptex: 512, shots: 220, fire: 2.0, dec: 0.45, dr: 70 },
  med: { fxm: 0.8, drones: 16, sub: 1, det: 1, stars: 1900, mist: 380, spr: 900, neb: 2048, ptex: 1024, shots: 360, fire: 1.2, dec: 0.8, dr: 105 },
  high: { fxm: 1, drones: 26, sub: 2, det: 1, stars: 3400, mist: 800, spr: 1500, neb: 2048, ptex: 1024, shots: 520, fire: 0.9, dec: 1, dr: 140 },
};
const SIDE = [0x4fd8ff, 0xff5a40], THR = [0x66ccff, 0xff8040], OWNC = [0xff5a40, 0xffc860, 0x4fd8ff];
const MAXF = 18, NSQ = 32, NESC = 4, NSHIP = MAXF * 2 * (1 + NESC), CAPL = 3.5, ESCL = 1.9, FLAGL = 7.2, HMAX = 9;
// 함급: 주력함(기함) · 순양함 · 항모 · 구축함 — 모델은 같은 진영의 것을 비율만 달리해 실루엣이 갈린다. len 길이 · sc 가로·세로 배율 · turn 선회 · bank 기울기 · w 사격 비중 [레이저, 속사, 미사일, 드론]
const CLK = ["cap", "car", "des"];
const CLS = { flag: { len: FLAGL, sc: [1, 1], turn: 0.9, bank: 0.6, w: [0.3, 0.22, 0.38, 0.1] }, cap: { len: CAPL, sc: [1, 1], turn: 1.4, bank: 0.7, w: [0.3, 0.3, 0.24, 0.16] },
  car: { len: CAPL * 1.32, sc: [1.22, 0.72], turn: 0.9, bank: 0.35, w: [0.08, 0.2, 0.14, 0.58] }, des: { len: CAPL * 0.8, sc: [0.66, 0.9], turn: 2.6, bank: 1.7, w: [0.1, 0.5, 0.28, 0.12] } };
const ESC = [[-1.55, 1.1, -0.25], [1.55, 1.1, -0.25], [0, -2.0, 0.3], [0, 2.6, 0.35]];   // 호위함 자리(주력함 기준: 옆 · 앞(−) 뒤(+) · 높이)
const _v = new V3(), _v2 = new V3(), _v3 = new V3(), _v4 = new V3(), _q = new THREE.Quaternion(), _s = new V3(), _m = new THREE.Matrix4(), _c = new THREE.Color(), _e = new THREE.Euler(0, 0, 0, "YXZ"), ZAX = new V3(0, 0, 1);
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0), _sph = new THREE.Sphere();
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
function hspan(M) { let m = 0.5; for (let i = 0; i < NT; i++) if (M.in[i] && FW.TK[M.t[i]] !== "rock" && M.h[i] > m) m = M.h[i]; return m; }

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
    vec4 mk = texture2D(uMark, vT); float oc = floor(mk.r * 3.0 + 0.5);
    if (oc > 0.5) { vec3 m = oc < 1.5 ? vec3(0.16, 0.7, 1.0) : oc < 2.5 ? vec3(1.0, 0.27, 0.12) : vec3(1.0, 0.74, 0.26); float e = smoothstep(0.8, 0.96, vD.x); col = mix(col, m, (0.04 + 0.045 * e) * (1.0 + mk.b * 1.4) + mk.g * (0.07 + 0.5 * e)); }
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

export class TheaterMap {
  // renderer = 게임 렌더러(성운을 한 번 굽는 데 쓴다) · q = "low" | "med" | "high"
  constructor(renderer, q = "med") {
    this.r = renderer; this.q = QN[q] ? q : "med"; const Q = (this.Q = QN[this.q]);
    const sc = (this.scene = new THREE.Scene());
    sc.background = new THREE.Color(0x02040a);
    this.camera = new THREE.PerspectiveCamera(38, 2, 0.5, 6000);
    this.tx = XM / 2; this.tz = ZM * 0.56; this.ty = 0; this.yaw = 0; this.el = 0.85; this.d = 175 * FW.SR; this.g = { x: this.tx, z: this.tz, yaw: 0, el: 0.85, d: 175 * FW.SR }; this.fru = new THREE.Frustum(); this._hiT = 0;
    this.intro = 0; this.t = 0; this.sel = -1; this.follow = -1; this.slowT = 0; this.diveT = -1; this.diveK = 0;
    this.rect = { x: 0, y: 0, w: 1, h: 1 }; this.W = 1; this.H = 1; this.p = -1; this.fr = new Map(); this.back = null; this.M = null; this.terr = null; this.T = null;
    this.vis = new Uint8Array(NT).fill(255); this.markKey = ""; this.visKey = ""; this.visT = 0; this.decKey = null; this.lanes = null; this.mistTiles = 0;
    this.sun = new THREE.DirectionalLight(0xffffff, 2.8); sc.add(this.sun); this.hemi = new THREE.HemisphereLight(0xbfd4ff, 0x30384c, 1.2); sc.add(this.hemi);
    sc.fog = new THREE.FogExp2(0x05070c, 0.0022);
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
    this.rock = inst(rg, toonMat({ color: 0xffffff, flat: true, rim: 0.35, rimEdge: 0.5, soft: 0.5 }), 6000);
    const cg = new THREE.ConeGeometry(0.34, 1, 5); cg.translate(0, 0.5, 0);
    this.spire = inst(cg, toonMat({ color: 0xffffff, flat: true, spec: 0.6, shine: 60, rim: 0.7, rimEdge: 0.45, soft: 0.5, emissive: 0x16324a }), 3200);
    const sp = []; for (let k = 0; k < 6; k++) { const s = new THREE.ConeGeometry(0.035, 0.2, 4); s.translate(0, 0.2, 0); s.applyMatrix4(_m.makeRotationFromEuler(_e.set([0, PI, PI / 2, -PI / 2, 0, 0][k], 0, [0, 0, 0, 0, PI / 2, -PI / 2][k]))); sp.push(s); }
    this.mineM = inst(mergeGeo([new THREE.IcosahedronGeometry(0.13, 1), ...sp]), toonMat({ color: 0x4a2a30, emissive: 0x7a1a20, spec: 0.5, rim: 0.5 }), 520);
    const d1 = new THREE.TorusGeometry(0.62, 0.07, 8, 28); d1.rotateX(PI / 2); const d2 = new THREE.CylinderGeometry(0.16, 0.16, 0.7, 10), d3 = new THREE.BoxGeometry(1.24, 0.05, 0.1), d4 = new THREE.BoxGeometry(0.1, 0.05, 1.24), d5 = new THREE.TorusGeometry(0.3, 0.035, 6, 20); d5.rotateX(PI / 2); d5.translate(0, 0.3, 0);
    const d6 = new THREE.BoxGeometry(0.5, 0.02, 0.9); d6.translate(1.0, 0, 0); const d7 = d6.clone(); d7.translate(-2.0, 0, 0);
    this.dockM = inst(mergeGeo([d1, d2, d3, d4, d5, d6, d7], [0xc8d8d0, 0x9fb8b0, 0x8fa8a0, 0x8fa8a0, 0x60ffa0, 0x2a4a8a, 0x2a4a8a]), toonMat({ color: 0xffffff, vertexColors: true, emissive: 0x0c2a18, spec: 0.6, rim: 0.5, soft: 0.5 }), 4);
    const s1 = new THREE.BoxGeometry(0.2, 0.2, 0.3), s2 = new THREE.BoxGeometry(0.9, 0.02, 0.22), s3 = new THREE.ConeGeometry(0.16, 0.14, 12, 1, true); s3.rotateX(PI); s3.translate(0, 0.2, 0); const s4 = new THREE.CylinderGeometry(0.012, 0.012, 0.3, 4); s4.translate(0, 0.28, 0);
    this.relayM = inst(mergeGeo([s1, s2, s3, s4], [0xc8ccd4, 0x2a4a9a, 0xe8ecf0, 0x9098a0]), toonMat({ color: 0xffffff, vertexColors: true, emissive: 0x08241c, spec: 0.7, rim: 0.5, soft: 0.5, side: THREE.DoubleSide }), 520);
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
    // 선체 묶음: 재질마다 InstancedMesh 하나. k = 길이 1 로 맞추는 배율
    const mk = (g, n) => {
      const ms = g.userData.meshes, list = [];
      for (const k of ["metal", "matte", "glow", "fx"]) { if (!ms[k]) continue; if (ms[k].material !== M[k] && ms[k].material.dispose && !Object.values(M).includes(ms[k].material)) ms[k].material.dispose(); const im = new THREE.InstancedMesh(ms[k].geometry, M[k], n); im.count = 0; im.frustumCulled = false; if (k === "fx") im.renderOrder = 4; sc.add(im); list.push(im); }
      g.userData.coneGeo && g.userData.coneGeo.dispose(); g.userData.coneMat && g.userData.coneMat.dispose();
      return { list, k: 1 / (g.userData.L || 62), n: 0 };
    };
    this.hull = [0, 1].map((s) => { const st = s ? "eia" : "ally", f = s ? eiaShip : allyShip; return { flag: mk(megaShip(st, M, 3), 1), cap: mk(f(true, M, 5), MAXF), car: mk(f(true, M, 11), MAXF), des: mk(f(false, M, 13), MAXF), esc: mk(f(false, M, 7), MAXF * NESC) }; });
    // 함선 아래 지형에 지는 그림자(둥근 얼룩)
    const sg = new THREE.PlaneGeometry(1, 1); sg.rotateX(-PI / 2);
    this.shadow = new THREE.InstancedMesh(sg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
      vertexShader: "varying vec2 vU; void main(){ vU = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }", fragmentShader: "varying vec2 vU; void main(){ float a = smoothstep(1.0, 0.2, length(vU)); gl_FragColor = vec4(0.0, 0.0, 0.02, a * 0.5); }" }), MAXF * 2);
    this.shadow.count = 0; this.shadow.frustumCulled = false; this.shadow.renderOrder = 1; sc.add(this.shadow);
    // 고리 묶음: 전장 표지(주인 색) · 고른 전장 · 카드 효과
    const rgm = new THREE.RingGeometry(0.93, 1, 64); rgm.rotateX(-PI / 2);
    this.ringN = 240; this.ring = new THREE.InstancedMesh(rgm, new THREE.MeshBasicMaterial(add({ color: 0xffffff, side: THREE.DoubleSide })), this.ringN); this.ring.count = 0; this.ring.frustumCulled = false; this.ring.renderOrder = 3; sc.add(this.ring);
    this.fxRings = [];
    // 함대 전력 막대(주력함 위)
    const hg = new THREE.InstancedBufferGeometry(); hg.setAttribute("position", new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3)); hg.setIndex([0, 1, 2, 0, 2, 3]);
    this.hpP = new THREE.InstancedBufferAttribute(new Float32Array(MAXF * 2 * 3), 3); this.hpV = new THREE.InstancedBufferAttribute(new Float32Array(MAXF * 2 * 4), 4); hg.setAttribute("iPos", this.hpP); hg.setAttribute("iVal", this.hpV); hg.instanceCount = 0;
    this.hp = new THREE.Mesh(hg, new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, fog: false, uniforms: { uAsp: { value: 1 } },
      vertexShader: "attribute vec3 iPos; attribute vec4 iVal; uniform float uAsp; varying vec2 vU; varying vec4 vV; void main(){ vU = position.xy + 0.5; vV = iVal; vec4 c = projectionMatrix * viewMatrix * vec4(iPos, 1.0); c.xy += position.xy * vec2(iVal.z / uAsp, 0.011) * 2.0 * c.w; gl_Position = c; }",
      fragmentShader: "varying vec2 vU; varying vec4 vV; void main(){ vec3 col = vV.y < 0.5 ? vec3(0.31, 0.88, 1.0) : vec3(1.0, 0.38, 0.26); float edge = step(0.14, vU.y) * step(vU.y, 0.86) * step(0.012, vU.x) * step(vU.x, 0.988); vec3 c = vU.x < vV.x ? col : vec3(0.08, 0.1, 0.14); gl_FragColor = vec4(mix(vec3(0.0), c, edge), 0.9 * vV.w); }" }));
    this.hp.frustumCulled = false; this.hp.renderOrder = 9; sc.add(this.hp);
    // 선: 항로 · 함선에서 지형으로 내린 줄
    const NL = (this.lineN = 900), lg = new THREE.BufferGeometry(); lg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(NL * 6), 3)); lg.setAttribute("color", new THREE.BufferAttribute(new Float32Array(NL * 6), 3)); lg.setDrawRange(0, 0);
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

  // ── 행성 p 의 지형과 배경을 만든다 ──
  setPlanet(p) {
    if (this.p === p) return;
    this.p = p; const M = (this.M = FW.map(p)), L = (this.L = LOOKS[p]); L.hspan = L.hspan || hspan(M);
    this.fr.clear(); this.clearFx(); this.vis.fill(255); this.fogCur.fill(0); this.markKey = ""; this.visKey = ""; this.decKey = null; this.lanes = null; this.mistTiles = 0; this.sel = -1; this.follow = -1;
    const U = this.tmat.uniforms, sun = L.sunV;
    U.uSun.value.copy(sun); U.uSunC.value.set(L.sunC); U.uSky.value.set(L.sky); U.uGnd.value.set(L.gnd); _c.set(L.haze); U.uHaze.value.set(_c.r, _c.g, _c.b, 0.6); _c.set(L.fog); U.uFogC.value.set(_c.r, _c.g, _c.b, 0.0021); U.uRock.value.set(L.rock);
    this.sun.position.copy(sun).multiplyScalar(60); this.sun.color.set(L.sunC); this.hemi.color.set(L.sky).lerp(_c.set(0xffffff), 0.35); this.hemi.groundColor.set(L.gnd).lerp(_c.set(L.haze), 0.35);
    this.scene.fog.color.set(L.fog);
    this._terrain(); this._back();
    this.resetView(true); this._rv = 1;   // 전역이 들어오면 아군 전장 쪽으로 한 번 더 맞춘다
  }
  // 부드러운 지형 높이(가까운 타일들의 평균 — 봉우리는 조금 더 따른다)
  hAt(x, z) { const H = this.M.h, a = H[FW.tileAt(x, z)], b = H[FW.tileAt(x + 0.7, z + 0.4)], c = H[FW.tileAt(x - 0.7, z + 0.4)], d = H[FW.tileAt(x, z - 0.8)]; return Math.max((a * 2 + b + c + d) / 5, Math.max(a, b, c, d) - 0.5); }
  _terrain() {
    const M = this.M, L = this.L, H = M.h, sun = L.sunV, sh = Math.hypot(sun.x, sun.z), sx = sun.x / sh, sz = sun.z / sh, slope = sun.y / sh;
    if (this.terr) { for (const m of this.terr) { this.scene.remove(m); m.geometry.dispose(); } }
    this.terr = []; this.chunks = [];
    const TX = (i) => FW.tileX(i), TZ = (i) => FW.tileZ(i), col = new Float32Array(NT * 3), c3 = [0, 0, 0], rough = new Float32Array(NT), nbAvg = new Float32Array(NT);
    for (let i = 0; i < NT; i++) { tileRGB(L, M, i, c3); col.set(c3, i * 3); rough[i] = TC[FW.TK[M.t[i]]][4]; }
    const valid = (x, z) => { if (x < -0.5 || z < -0.5 || x > XM + 0.5 || z > ZM + 0.5) return -1; const i = FW.tileAt(x, z); return M.in[i] && Math.abs(TX(i) - x) < 0.2 && Math.abs(TZ(i) - z) < 0.2 ? i : -1; };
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
    const K = Array.from({ length: 6 }, () => ({})), Mi = Array.from({ length: 12 }, () => ({})), C = {};
    // 조각 하나(행 r0..r1 · 칸 c0..c1)의 지형 면. 둘레 한 칸은 법선을 고르게 하려고만 쓰고 내보내지 않는다 (조각 이음매에 줄이 서지 않게)
    this._buildChunk = (r0, r1, c0, c1, sub) => {
      const tiles = []; for (let r = r0; r < r1; r++) for (let c = c0; c < c1; c++) if (M.in[r * MW + c]) tiles.push(r * MW + c);
      const nIn = tiles.length; for (let r = Math.max(0, r0 - 1); r < Math.min(MH, r1 + 1); r++) for (let c = Math.max(0, c0 - 1); c < Math.min(MW, c1 + 1); c++) if ((r < r0 || r >= r1 || c < c0 || c >= c1) && M.in[r * MW + c]) tiles.push(r * MW + c);
      const nv = tiles.length * 18 * (sub === 2 ? 4 : 1), P = new Float32Array(nv * 3), Nn = new Float32Array(nv * 3), Cc = new Float32Array(nv * 3), Em = new Float32Array(nv * 3), D = new Float32Array(nv * 4), Tt = new Float32Array(nv * 2);
      let o = 0, nvIn = -1; const acc = new Map();
      const put = (v, tu, tv) => { P[o * 3] = v.x; P[o * 3 + 1] = v.y; P[o * 3 + 2] = v.z; Cc[o * 3] = v.r; Cc[o * 3 + 1] = v.g; Cc[o * 3 + 2] = v.b; Em[o * 3] = v.er; Em[o * 3 + 1] = v.eg; Em[o * 3 + 2] = v.eb; D[o * 4] = v.e; D[o * 4 + 3] = v.ro; Tt[o * 2] = tu; Tt[o * 2 + 1] = tv; D[o * 4 + 2] = Math.max(0.5, Math.min(1.15, 1 - 0.34 * (v.av - v.y))); o++; };
      const tri = (a, b, c, tu, tv) => { put(a, tu, tv); put(b, tu, tv); put(c, tu, tv); };
      for (let ti = 0; ti < tiles.length; ti++) {
        if (ti === nIn) nvIn = o;
        const i = tiles[ti], E = TC[FW.TK[M.t[i]]]._e, tu = (FW.tcol(i) + 0.5) / MW, tv = (FW.trow(i) + 0.5) / MH;
        Object.assign(C, { x: TX(i), y: H[i], z: TZ(i), r: col[i * 3], g: col[i * 3 + 1], b: col[i * 3 + 2], er: E[0], eg: E[1], eb: E[2], ro: rough[i], av: nbAvg[i], e: 0 });
        for (let k = 0; k < 6; k++) { corner(i, k, K[k]); K[k].e = 1; }
        for (let k = 0; k < 6; k++) {
          const A = K[k], B = K[(k + 1) % 6];
          if (sub === 2) { const ma = mid(C, A, Mi[k * 2], 0.5), mb = mid(C, B, Mi[((k + 1) % 6) * 2], 0.5), ab = mid(A, B, Mi[k * 2 + 1], 1); tri(C, ma, mb, tu, tv); tri(ma, A, ab, tu, tv); tri(ma, ab, mb, tu, tv); tri(mb, ab, B, tu, tv); }
          else tri(C, A, B, tu, tv);
        }
      }
      if (nvIn < 0) nvIn = o;
      // 법선: 면 법선을 같은 자리끼리 모아 고르게 하고, 면 법선을 조금 섞어 각을 살린다
      const fn = new Float32Array(o * 3);
      for (let t = 0; t < o; t += 3) {
        const ax = P[t * 3], ay = P[t * 3 + 1], az = P[t * 3 + 2], ux = P[t * 3 + 3] - ax, uy = P[t * 3 + 4] - ay, uz = P[t * 3 + 5] - az, vx = P[t * 3 + 6] - ax, vy = P[t * 3 + 7] - ay, vz = P[t * 3 + 8] - az;
        let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; }
        const l = Math.hypot(nx, ny, nz) || 1;
        for (let k = 0; k < 3; k++) { const q = t + k, key = Math.round(P[q * 3] * 300) * 100003 + Math.round(P[q * 3 + 2] * 300); let a = acc.get(key); if (!a) acc.set(key, (a = [0, 0, 0])); a[0] += nx; a[1] += ny; a[2] += nz; fn[q * 3] = nx / l; fn[q * 3 + 1] = ny / l; fn[q * 3 + 2] = nz / l; }
      }
      for (let q = 0; q < nvIn; q++) {
        const a = acc.get(Math.round(P[q * 3] * 300) * 100003 + Math.round(P[q * 3 + 2] * 300)), l = Math.hypot(a[0], a[1], a[2]) || 1;
        let nx = a[0] / l * 0.62 + fn[q * 3] * 0.38, ny = a[1] / l * 0.62 + fn[q * 3 + 1] * 0.38, nz = a[2] / l * 0.62 + fn[q * 3 + 2] * 0.38; const m = Math.hypot(nx, ny, nz) || 1;
        Nn[q * 3] = nx / m; Nn[q * 3 + 1] = ny / m; Nn[q * 3 + 2] = nz / m;
        D[q * 4 + 1] = shade(P[q * 3], P[q * 3 + 1], P[q * 3 + 2]);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(P.slice(0, nvIn * 3), 3)); g.setAttribute("normal", new THREE.BufferAttribute(Nn.slice(0, nvIn * 3), 3)); g.setAttribute("color", new THREE.BufferAttribute(Cc.slice(0, nvIn * 3), 3)); g.setAttribute("aEm", new THREE.BufferAttribute(Em.slice(0, nvIn * 3), 3));
      g.setAttribute("aD", new THREE.BufferAttribute(D.slice(0, nvIn * 4), 4)); g.setAttribute("aT", new THREE.BufferAttribute(Tt.slice(0, nvIn * 2), 2));
      g.computeBoundingSphere();
      return g;
    };
    // 조각: 멀리서는 성근 면(낮음 · 보통은 늘 이것) · 높음 품질은 가까이 다가온 조각만 촘촘한 면으로 바꾼다 (_lod)
    const CR = 33, CC = 32;
    for (let r0 = 0; r0 < MH; r0 += CR) for (let c0 = 0; c0 < MW; c0 += CC) {
      const r1 = Math.min(MH, r0 + CR), c1 = Math.min(MW, c0 + CC); let any = false; for (let r = r0; r < r1 && !any; r++) for (let c = c0; c < c1; c++) if (M.in[r * MW + c]) { any = true; break; }
      if (!any) continue;   // 빈 우주
      const m = new THREE.Mesh(this._buildChunk(r0, r1, c0, c1, 1), this.tmat); this.scene.add(m); this.terr.push(m);
      this.chunks.push({ lo: m, hi: null, r0, r1, c0, c1, cx: ((c0 + c1) / 2) * FW.SX, cz: ((r0 + r1) / 2) * FW.SZ });
    }
    // 맵 가장자리: 아래로 흐려지는 옆면
    const skP = [], skC = [], fc = _c.set(L.fog).clone(), hz = new THREE.Color(L.haze);
    for (let i = 0; i < NT; i++) {
      if (!M.in[i] || M.dep[i] > 1) continue;   // 윤곽 가장자리 한 겹
      for (let k = 0; k < 6; k++) corner(i, k, K[k]);
      for (let k = 0; k < 6; k++) {
        const A = K[k], B = K[(k + 1) % 6];
        if (A.edge && B.edge && valid(TX(i) + Math.sin(k * PI / 3 + PI / 6) * FW.SX, TZ(i) + Math.cos(k * PI / 3 + PI / 6) * FW.SX) < 0) {
          const top = [hz.r * 0.35 + fc.r, hz.g * 0.35 + fc.g, hz.b * 0.35 + fc.b, 0.85], bot = [hz.r * 0.3, hz.g * 0.3, hz.b * 0.3, 0];
          skP.push(A.x, A.y, A.z, B.x, B.y, B.z, B.x, B.y - 7, B.z, A.x, A.y, A.z, B.x, B.y - 7, B.z, A.x, A.y - 7, A.z); skC.push(...top, ...top, ...bot, ...top, ...bot, ...bot);
        }
      }
    }
    const sg = new THREE.BufferGeometry(); sg.setAttribute("position", new THREE.Float32BufferAttribute(skP, 3)); sg.setAttribute("aC", new THREE.Float32BufferAttribute(skC, 4));
    const sm = new THREE.Mesh(sg, this.smat); sm.frustumCulled = false; sm.renderOrder = 1; this.scene.add(sm); this.terr.push(sm);
  }
  // 거리별 지형 면: 높음 품질에서 카메라가 가까운 조각만 촘촘한 면(한 프레임에 한 조각씩 만든다)
  _lod() {
    if (this.Q.sub < 2 || !this.chunks) return;
    const c = this.camera.position; let built = 0;
    for (const k of this.chunks) {
      const near = Math.hypot(c.x - k.cx, c.y, c.z - k.cz) < 105;
      if (near && !k.hi && !built && this.diveT < 0) { built++; k.hi = new THREE.Mesh(this._buildChunk(k.r0, k.r1, k.c0, k.c1, 2), this.tmat); this.scene.add(k.hi); this.terr.push(k.hi); }
      k.lo.visible = !(near && k.hi); if (k.hi) k.hi.visible = near;
    }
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
    this.shots.forEach((s, i) => { s.on = false; this.shotM.setMatrixAt(i, ZERO); }); this.wq = {}; this.sk.clear(); this.later.length = 0;
    this.shotM.instanceMatrix.needsUpdate = true; this.fxRings.length = 0; this.parts[0].length = this.parts[1].length = 0; this.later.length = 0;
    this.dOn.fill(0); this.dCnt.fill(0); this.dSide.fill(-1); for (let i = 0; i < this.dT; i++) this.drone.setMatrixAt(i, ZERO);
  }
  reset() { this.selF = 0; this.fr.clear(); this.clearFx(); this.decKey = null; this.lanes = null; this.markKey = ""; this.visKey = ""; this.sel = -1; this.follow = -1; this.diveT = -1; this.diveK = 0; }
  startIntro() { this.intro = 1; }
  dispose() {
    this.scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) { for (const u of Object.values(o.material.uniforms || {})) if (u.value && u.value.isTexture && u.value !== DET) u.value.dispose(); o.material.dispose(); } });
    for (const m of Object.values(this.mats)) m.dispose();
    this.nebRT.dispose(); this.nebMat.dispose(); this.fogTex.dispose(); this.markTex.dispose();
  }

  // ── 시야 · 전장 표시 · 장식 ──
  _sync(T, dt) {
    const ST = FW.sectorTiles(T), t = this.M.t, H = this.M.h, vis = this.vis, ch = this.decKey !== T.sid;
    // 전장 시야 → 타일 안개 (보이는 전장 2 · 나머지 1)
    if ((this.visT -= dt) <= 0 || ch) { this.visT = 0.4; let key = ""; for (const s of T.S) key += FW.visible(T, s.i) ? 1 : 0; if (key !== this.visKey || ch) { this.visKey = key; for (let i = 0; i < NT; i++) vis[i] = key[ST.sec[i]] === "1" ? 2 : 1; } }
    const fc = this.fogCur, fd = this.fogTex.image.data, W2 = 2 * MW + 1, k = Math.min(1, dt * 3); let moved = ch;
    for (let i = 0; i < NT; i++) { const to = vis[i] * 0.5, d = to - fc[i]; if (d > 0.004 || d < -0.004) { fc[i] += d * k; moved = true; } else if (d) { fc[i] = to; moved = true; } }
    if (moved) { for (let r = 0, i = 0; r < MH; r++) { const row = r * W2 * 4; for (let j = 0; j < W2; j++) fd[row + j * 4] = 0; for (let c = 0; c < MW; c++, i++) { const v = fc[i] * 255, j = 2 * c + (r & 1); fd[row + j * 4] = Math.max(fd[row + j * 4], v); fd[row + (j + 1) * 4] = v; if (c === MW - 1 && j + 2 < W2) fd[row + (j + 2) * 4] = v; if (c === 0 && j > 0) fd[row] = v; } } this.fogTex.needsUpdate = true; }
    // 표시: 전장의 주인(타일 테두리 빛깔) · 전장 경계 · 고른 전장
    let key = this.sel + "|"; for (const s of T.S) key += s.kn ? s.own + 1 : "x";
    if (key !== this.markKey || ch) { this.markKey = key; const md = this.markTex.image.data; for (let i = 0; i < NT; i++) { const s = ST.sec[i], own = T.S[s].own; md[i * 4] = !T.S[s].kn ? 0 : own === 1 ? 85 : own === -1 ? 170 : 255; md[i * 4 + 1] = ST.edge[i] ? 255 : 0; md[i * 4 + 2] = s === this.sel ? 255 : 0; } this.markTex.needsUpdate = true; }
    if (!ch) return;
    this.decKey = T.sid;
    let nr = 0, ni = 0, nm = 0, nd = 0, ns = 0, nc = 0; const rc = this.L.rock, MS = this.mist ? this.mist.userData : null; let mi = 0;
    if (MS && !this.mistTiles) { let n = 0; for (let i = 0; i < NT; i++) { if (!this.M.in[i]) continue; const kk = FW.TK[t[i]]; if (kk === "cloud" || kk === "dust" || kk === "storm" || kk === "ice") n++; } this.mistTiles = n || 1; }
    const step = MS ? Math.max(1, Math.ceil(this.mistTiles / MS.n)) : 1;
    for (let i = 0; i < NT; i++) {
      if (!this.M.in[i]) continue;
      const kk = FW.TK[t[i]], x = FW.tileX(i), z = FW.tileZ(i), y = H[i];
      if (kk === "rock" || kk === "debris") {
        const big = kk === "rock";
        if (hsh(i, 99) >= this.Q.dec) continue;
        for (let j = 0; j < (this.Q.dec < 1 ? 1 : 2) && nr < 6000; j++) {
          const a = hsh(i, j * 3 + 1) * PI * 2, rr = (big ? 0.5 : 0.7) * Math.sqrt(hsh(i, j * 3 + 2)), s = big ? 0.32 + hsh(i, j * 3 + 3) * 0.4 : 0.07 + hsh(i, j * 3 + 3) * 0.13;
          _m.compose(_v.set(x + Math.cos(a) * rr, big ? y - 0.25 + s * 0.4 - rr * 0.8 : y + 0.3 + hsh(i, j + 40) * 0.55, z + Math.sin(a) * rr), _q.setFromEuler(_e.set(a * 3, a * 5, a * 7)), big ? _s.set(s, s * (1.2 + hsh(i, j + 60) * 1.4), s) : _s.setScalar(s)); this.rock.setMatrixAt(nr, _m);
          this.rock.setColorAt(nr++, _c.set(rc).multiplyScalar(0.8 + hsh(i, j + 9) * 0.5));
        }
      } else if (kk === "ice") { for (let j = 0; j < (this.Q.dec < 1 ? 1 : 2) && ni < 3200; j++) { const a = hsh(i, j + 71) * PI * 2, rr = 0.55 * hsh(i, j + 72), s = 0.5 + hsh(i, j + 73) * 0.9; _m.compose(_v.set(x + Math.cos(a) * rr, y - 0.15, z + Math.sin(a) * rr), _q.setFromEuler(_e.set((hsh(i, j + 74) - 0.5) * 0.5, a, (hsh(i, j + 75) - 0.5) * 0.5)), _s.set(0.6 + hsh(i, j + 76) * 0.5, s, 0.6 + hsh(i, j + 77) * 0.5)); this.spire.setMatrixAt(ni, _m); this.spire.setColorAt(ni++, _c.set(0xbfe8ff)); } }
      else if (kk === "mine" && nm < 520 && hsh(i, 20) < 0.7) { const a = hsh(i, 21) * PI * 2; _m.compose(_v.set(x + Math.cos(a) * 0.45, y + 0.45 + hsh(i, 22) * 0.3, z + Math.sin(a) * 0.45), _q.setFromEuler(_e.set(a, a * 2, 0)), _s.setScalar(1.15)); this.mineM.setMatrixAt(nm++, _m); }
      else if (kk === "relay" && ns < 520 && hsh(i, 4) < 0.5) { _m.compose(_v.set(x, y + 0.7 + hsh(i, 6) * 0.3, z), _q.setFromEuler(_e.set(0.3, hsh(i, 5) * 6, 0.2)), _s.setScalar(1.1)); this.relayM.setMatrixAt(ns++, _m); }
      if (MS && (kk === "cloud" || kk === "dust" || kk === "storm" || kk === "ice") && mi++ % step === 0 && nc < MS.n) {
        const tc = TC[kk]._c, s = 2.2 + hsh(i, 91) * 1.6; MS.P.setXYZ(nc, x + (hsh(i, 92) - 0.5) * 1.2, y + 0.45 + hsh(i, 93) * 0.5, z + (hsh(i, 94) - 0.5) * 1.2); MS.S.setX(nc, s * step ** 0.5);
        MS.C.setXYZW(nc, tc[0] * 0.6 + 0.2, tc[1] * 0.6 + 0.2, tc[2] * 0.6 + 0.2, kk === "ice" ? 0.1 : 0.2); nc++;
      }
    }
    // 양쪽 본진: 정거장
    for (const s of T.S) if (s.hq && nd < 4) { _m.compose(_v.set(s.x, this.hAt(s.x, s.z) + 1.0, s.z), _q.setFromEuler(_e.set(0.12, 0.4 + s.hq, 0.08)), _s.setScalar(2.4)); this.dockM.setMatrixAt(nd++, _m); }
    for (const [im, n] of [[this.rock, nr], [this.spire, ni], [this.mineM, nm], [this.dockM, nd], [this.relayM, ns]]) { im.count = n; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; }
    if (MS) { this.mist.geometry.instanceCount = nc; MS.P.needsUpdate = MS.C.needsUpdate = MS.S.needsUpdate = true; }
    // 항로: 전장과 전장을 잇는 선(지형을 따라 굽는다)
    const L = []; for (const a of T.S) for (const j of a.nb) if (j > a.i) { const b = T.S[j], n = 14; for (let q = 0; q < n; q++) { if (q % 2) continue; const k0 = 0.08 + 0.84 * q / n, k1 = 0.08 + 0.84 * (q + 1) / n, x0 = a.x + (b.x - a.x) * k0, z0 = a.z + (b.z - a.z) * k0, x1 = a.x + (b.x - a.x) * k1, z1 = a.z + (b.z - a.z) * k1; L.push(a.i, j, x0, this.hAt(x0, z0) + 0.35, z0, x1, this.hAt(x1, z1) + 0.35, z1); } }
    this.lanes = L;
  }

  // ── 포화 · 폭발 ──
  _pos(f, out) { const r = this.fr.get(f.id); return r ? out.set(r.x, r.h, r.z) : out.set(f.x, this.hAt(f.x, f.z) + 1.9, f.z); }
  _shot(m, a, b, col, T, w, len = 0.3, delay = 0, boom = 0) { const s = this.shots[this.shotI]; this.shotI = (this.shotI + 1) % this.shotN; s.on = true; s.t = -delay; s.T = T; s.m = m; s.a.copy(a); s.b.copy(b); s.col = col; s.w = w * (m === 1 ? this.zs : Math.sqrt(this.zs)); s.len = len; s.boom = boom; s.trail = 0; return s; }
  // 알갱이: kind 0 빛(가산) · 1 연기. 크기 s0 → s1, 수명 T, 처음 0.09초 동안 서서히 밝아진다(번쩍이지 않는다)
  _spr(kind, p, vx, vy, vz, T, s0, s1, col, a = 1, delay = 0, drag = 1.5) { const L = this.parts[kind], max = kind ? this.Q.spr >> 1 : this.Q.spr - NSHIP - 20; if (L.length >= max) return; _c.set(col); const zz = Math.pow(this.zs, 0.75); L.push({ x: p.x, y: p.y, z: p.z, vx, vy, vz, t: -delay, T, s0: s0 * zz, s1: s1 * zz, r: _c.r, g: _c.g, b: _c.b, a, drag }); }
  _ringFx(x, z, r, col, T, grow = 1, y = null) { this.fxRings.push({ x, z, y: y === null ? this.hAt(x, z) + 0.25 : y, r, col, t: 0, T, grow }); if (this.fxRings.length > 16) this.fxRings.shift(); }
  // 명중 불꽃: 작은 빛(0.3초에 걸쳐 밝아진다) + 튀는 불티
  _hit(p, col, s = 1, sparks = 3) {
    this._spr(0, p, 0, 0, 0, 0.6, 0.25 * s, 1.1 * s, col, 0.85);
    sparks = Math.max(1, Math.round(sparks * this.Q.fxm));
    for (let i = 0; i < sparks; i++) { const a = hsh(i, this.shotI + (p.x * 31 | 0)) * PI * 2, e = hsh(i + 5, this.shotI) * 1.2, v = (1.5 + hsh(i + 9, this.shotI) * 2.5) * s; this._spr(0, p, Math.cos(a) * Math.cos(e) * v, Math.sin(e) * v, Math.sin(a) * Math.cos(e) * v, 0.55 + hsh(i, 3) * 0.3, 0.16 * s, 0.03, 0xffd9a0, 0.8, 0, 2.5); }
  }
  // 폭발(다단): ① 구형 불꽃 세 겹이 차례로 부풀며 식는다 ② 불티·파편이 사방으로 ③ 연기 ④ 충격파 고리 둘 ⑤ 큰 함선은 곳곳에서 이어 터진다(연쇄). 모두 국소적이고 천천히 밝아졌다 사그라든다
  //  mag 크기 배율(기함 · 항모는 크다) · 품질(fxm)이 낮으면 알갱이 수를 줄인다
  _explode(p, big, col = 0xff9a40, mag = 1) {
    const m = this.Q.fxm, s = (big ? 2.4 : 1) * mag, n = Math.round((big ? 18 : 8) * m), seed = (p.x * 13 + p.z * 7) | 0, d = big ? 1.25 : 1;
    this._spr(0, p, 0, 0.15, 0, 1.2 * d, 0.4 * s, 2.4 * s, 0xfff0c8, 0.95);
    this._spr(0, p, 0, 0.25, 0, 1.8 * d, 0.6 * s, 3.8 * s, col, 0.85, 0.15);
    if (big || m > 0.6) this._spr(0, p, 0, 0.35, 0, 2.4 * d, 0.9 * s, 5.2 * s, 0xb83c18, 0.6, 0.35);
    for (let i = 0; i < n; i++) { const a = hsh(i, seed) * PI * 2, e = (hsh(i + 20, seed) - 0.3) * 1.4, v = (2 + hsh(i + 40, seed) * 4) * (big ? 1.4 : 1); this._spr(0, p, Math.cos(a) * Math.cos(e) * v, Math.sin(e) * v, Math.sin(a) * Math.cos(e) * v, 0.8 + hsh(i, 61) * 0.8, 0.22 * s ** 0.5, 0.04, i % 3 ? 0xffb060 : 0xfff0c0, 0.8, hsh(i, 5) * 0.2, 1.8); }
    for (let i = 0; i < Math.round((big ? 8 : 4) * m); i++) { const a = hsh(i + 70, seed) * PI * 2, rr = hsh(i + 80, seed) * 0.6 * s; _v4.set(p.x + Math.cos(a) * rr, p.y + hsh(i, 9) * 0.3 * s, p.z + Math.sin(a) * rr); this._spr(1, _v4, Math.cos(a) * 0.3, 0.35 + hsh(i, 8) * 0.3, Math.sin(a) * 0.3, 2.4 + hsh(i, 7) * 1.2, 0.7 * s, 2.4 * s, 0x2a2420, 0.45, 0.2 + i * 0.06, 0.6); }
    this._ringFx(p.x, p.z, 2.4 * s, col, 1.0 * d, 1, p.y - 0.3);
    this.later.push({ t: 0.35, f: () => this._ringFx(p.x, p.z, 4.4 * s, 0xffd9a0, 1.6 * d, 1, p.y - 0.3) });
    if (big && this.later.length < 50) for (let i = 0, nn = Math.round(6 * m); i < nn; i++) { const q = new V3(p.x + (hsh(i, 3) - 0.5) * 4.6 * mag, p.y + (hsh(i, 4) - 0.5) * 0.9, p.z + (hsh(i, 5) - 0.5) * 4.6 * mag); this.later.push({ t: 0.5 + i * 0.4, f: () => { this._spr(0, q, 0, 0.2, 0, 1.0, 0.4, 2.2, i % 2 ? 0xff8a3a : 0xffd9a0, 0.8); this._hit(q, 0xffb060, 1.3, 4); this._spr(1, q, 0, 0.5, 0, 2.4, 0.6, 2.4, 0x2a2420, 0.4, 0.1, 0.6); if (i % 2) this._ringFx(q.x, q.z, 2.2, 0xffb060, 0.9, 1, q.y - 0.3); } }); }
  }
  // 주포 레이저: 포구에 빛이 모여 커지고(약 1초) 굵은 빛줄기가 서서히 밝아졌다 사그라든다. 맞은 곳에 불꽃 · 고리
  _laser(f, a, b, big) {
    const col = f.side ? 0xff4a30 : 0x40c0ff, core = f.side ? 0xffd0a0 : 0xe8fbff, A = a.clone(), B = b.clone();
    this._spr(0, A, 0, 0, 0, 1.0, 0.15 * big, 1.3 * big, col, 0.8);
    this._spr(0, A, 0, 0, 0, 0.9, 0.08 * big, 0.7 * big, core, 0.7, 0.15);
    this._shot(1, A, B, col, 1.6, 0.2 * big).t = -0.9; this._shot(1, A, B, core, 1.4, 0.065 * big).t = -0.95;
    this.later.push({ t: 1.3, f: () => { this._hit(B, col, 1.5 * big, 5); this._ringFx(B.x, B.z, 2.4 * big, col, 1.2, 1, B.y - 0.3); this._spr(1, B, 0, 0.4, 0, 1.8, 0.4, 1.6, 0x2a2420, 0.35, 0.2, 0.6); } });
  }
  // 함대 전이(워프 도착): 둘레의 광점이 한곳으로 모이고(약 1.2초) 고리가 번진 뒤, 함대가 천천히 나타난다
  _warp(f) {
    const r = this.fr.get(f.id), n = Math.round(12 * this.Q.fxm), y = this.hAt(f.x, f.z) + 1.9, col = SIDE[f.side], R = 6 + (f.flag ? 2 : 0), T = 1.3;
    if (r) { r.wp = 1.9; r.k = 0; r.x = f.x; r.z = f.z; } else this.wq[f.id] = 1.9;
    for (let i = 0; i < n; i++) { const a = (i / n) * PI * 2 + hsh(i, f.id) * 0.4, e = (hsh(i, 7) - 0.3) * 0.9, dx = Math.cos(a) * Math.cos(e), dy = Math.sin(e), dz = Math.sin(a) * Math.cos(e); _v4.set(f.x + dx * R, y + dy * R, f.z + dz * R); this._spr(0, _v4, -dx * R / T, -dy * R / T, -dz * R / T, T, 0.3, 0.1, col, 0.85, i * 0.03, 0); }
    this.later.push({ t: T, f: () => { _v4.set(f.x, y, f.z); this._spr(0, _v4, 0, 0, 0, 1.2, 0.6, 3.0, col, 0.5); this._ringFx(f.x, f.z, 4.4, col, 1.5, 1, y); } });
    this._ringFx(f.x, f.z, 2.0, col, 1.0, 0, y);
  }
  // 교전 중인 전장: 멀리서도 작은 불꽃 · 빛줄기가 이따금 보인다 (전장마다 느린 간격 · 품질이 낮으면 생략)
  _skirmish(dt, T) {
    if (this.Q.fxm < 0.6 && this.d < 90) return;
    let n = 0; for (const S of T.S) {
      if (!S.eg || !FW.visible(T, S.i) || n >= 5) continue; let k = this.sk.get(S.i); if (k === undefined) k = Math.random() * 1.5; k -= dt; n++;
      if (k <= 0) {
        k = 1.6 + Math.random() * 1.6; const y = this.hAt(S.x, S.z) + 1.5;
        if (this.fru.intersectsSphere(_sph.set(_v.set(S.x, y, S.z), 9))) {
          const a = Math.random() * PI * 2, rr = 1 + Math.random() * 3.5; _v2.set(S.x + Math.cos(a) * rr, y + Math.random() * 0.6, S.z + Math.sin(a) * rr); _v3.set(S.x - Math.cos(a) * rr * 0.6, y, S.z - Math.sin(a) * rr * 0.6);
          this._shot(1, _v3, _v2, Math.random() < 0.5 ? 0x7fd8ff : 0xff8a60, 0.9, 0.09); const q = _v2.clone(); this.later.push({ t: 0.6, f: () => { this._hit(q, 0xffb060, 0.9, 3); this._spr(1, q, 0, 0.4, 0, 1.6, 0.3, 1.1, 0x2a2420, 0.3, 0.1, 0.6); } });
        }
      }
      this.sk.set(S.i, k);
    }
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
  // 전역 사건(FW.step 이 쌓아 둔 T.ev)을 화면 효과로 바꾼다
  events(T) {
    for (const e of T.ev) {
      if (e.t === "die") { if (e.side === 0 || this._seenAt(T, e.x, e.z)) { const r = this.fr.get(e.f); _v.set(e.x, r ? r.h : this.hAt(e.x, e.z) + 1.8, e.z); const fl = T.F[e.f], cm = fl ? (fl.flag ? 1.5 : CLK[fl.id % 3] === "car" ? 1.2 : CLK[fl.id % 3] === "des" ? 0.85 : 1) : 1; this._explode(_v, true, e.side ? 0xff7a3a : 0xff9a40, cm); } }
      else if (e.t === "own") { const s = T.S[e.s]; this._ringFx(s.x, s.z, 8.5, OWNC[e.own + 1], 1.6, 1); this._ringFx(s.x, s.z, 5.5, OWNC[e.own + 1], 1.1, 1); }
      else if (e.t === "warp") { const f = T.F[e.f]; if (f.side === 0 || FW.visible(T, f.at)) this._warp(f); }
      else if (e.t === "tac") {
        const s = e.s >= 0 ? T.S[e.s] : null, col = e.side ? 0xff6a48 : e.k === "repair" ? 0x6fe08a : 0x7fe6ff;
        if (e.k === "strike" && s && (e.side === 0 || FW.visible(T, e.s))) {
          const y = this.hAt(s.x, s.z);
          for (let i = 0; i < 7; i++) { const a = i * 0.9, rr = i ? 4.4 : 0; _v2.set(s.x + Math.cos(a) * rr, y + 1.2, s.z + Math.sin(a) * rr); _v.set(_v2.x + 4, y + 46, _v2.z - 11); this._shot(1, _v, _v2, e.side ? 0xff6030 : 0xffc860, 0.75, 0.34).t = -i * 0.09; const q = _v2.clone(); this.later.push({ t: 0.1 + i * 0.09, f: () => { this._spr(0, q, 0, 0.3, 0, 1.0, 0.7, 3.4, e.side ? 0xff7040 : 0xffb050, 0.6); this._hit(q, 0xffd9a0, 1.8, 5); this._spr(1, q, 0, 0.5, 0, 2.2, 0.9, 3.0, 0x2a2420, 0.4, 0.2, 0.6); } }); }
          this._ringFx(s.x, s.z, 7, e.side ? 0xff7040 : 0xffd070, 1.1, 1);
        } else if (s && e.side === 0) {
          // 카드 효과가 내려앉는다: 위에서 내려오는 빛줄기 하나 + 한 번 퍼지는 고리 (버프 = 푸른빛 · 디버프 = 보랏빛)
          const C = FW.CARDS[e.k], c2 = C && C.buff ? 0x6fe6c8 : 0xb08cff, y = this.hAt(s.x, s.z);
          _v2.set(s.x, y + 0.6, s.z); _v.set(s.x, y + 40, s.z); this._shot(1, _v, _v2, c2, 0.7, 0.5);
          this._ringFx(s.x, s.z, 7.4, c2, 1.3, 1); this._ringFx(s.x, s.z, 4.2, c2, 0.9, 1);
        } else if (s) this._ringFx(s.x, s.z, 7, col, 1.3, 1);
      }
    }
    T.ev.length = 0;
  }
  _seenAt(T, x, z) { return FW.visible(T, FW.sectorTiles(T).sec[FW.tileAt(x, z)]); }
  _seen(T, f) { return FW.visible(T, f.at) || (f.to >= 0 && FW.visible(T, f.to)); }
  // 함대 f 가 같은 전장의 적 함대 하나에 쏜다: 빔 · 예광탄 · 미사일 · 드론 편대 가운데 하나
  _volley(T, f, r) {
    const L = T.F.filter((e) => !e.dead && e.side !== f.side && e.at === f.at && e.to < 0); if (!L.length) return;
    const e = L[(Math.random() * L.length) | 0], er = this.fr.get(e.id); if (!er || er.k < 0.3) return;
    r.tgt = e.id; r.atk = 3.6;
    const big = f.flag ? 1.6 : 1, len = CLS[f.flag ? "flag" : CLK[f.id % 3]].len * 0.44, k = Math.random(), sn = Math.sin(r.a), cs = Math.cos(r.a);
    _v.set(r.x, r.h, r.z); _v2.set(er.x + (Math.random() - 0.5) * 1.4, er.h + (Math.random() - 0.5) * 0.4, er.z + (Math.random() - 0.5) * 1.4);
    // 함급마다 사격이 다르다: 레이저(충전 → 발사) · 속사(호위함 포탑) · 미사일 일제 사격 · 드론 편대
    const cl = f.flag ? "flag" : CLK[f.id % 3], W = CLS[cl].w; let ch = k < W[0] ? 0 : k < W[0] + W[1] ? 1 : k < W[0] + W[1] + W[2] ? 2 : 3;
    if (ch === 3 && (this.d > this.Q.dr * 2.6 || f.id >= NSQ)) ch = 1;
    if (ch === 0) {
      _v.x -= sn * len; _v.z -= cs * len; _v.y -= 0.12 * big;
      this._laser(f, _v, _v2, big * (cl === "des" ? 0.7 : cl === "car" ? 0.8 : 1));
    } else if (ch === 1) {
      const n = r.ne ? (Math.random() * r.ne) | 0 : -1; if (n >= 0) { const o = ESC[n]; _v.set(r.x + o[0] * cs + o[1] * sn, r.h + o[2], r.z - o[0] * sn + o[1] * cs); }
      for (let i = 0, nn = cl === "des" ? 6 : 4; i < nn; i++) this._shot(0, _v, _v3.set(_v2.x + (Math.random() - 0.5) * 0.5, _v2.y, _v2.z + (Math.random() - 0.5) * 0.5), f.side ? 0xffa060 : 0x9ff0ff, 0.34, 0.045, 0.35, i * 0.08, i % 3 === 2 ? 0.4 : 0);
      this._spr(0, _v, 0, 0, 0, 0.5, 0.2, 0.6, f.side ? 0xffb080 : 0xbff4ff, 0.5);
    } else if (ch === 2) this._missiles(_v, _v2, f.flag ? 7 : cl === "car" ? 3 : cl === "des" ? 5 : 4, f.side ? 0xffa060 : 0xffe9b0);
    else this._wingFire(f, r, _v2);
  }
  // 드론 편대 사격: 표적 가까이의 드론 몇 기가 예광탄을 쏜다
  _wingFire(f, r, tgt) {
    const N = this.dN, o = f.id * N, col = f.side ? 0xffa070 : 0x9fe8ff; let n = 0;
    if (f.id >= NSQ) return;
    for (let j = 0; j < N && n < 6; j += 1 + ((N / 7) | 0)) { const i = o + ((j + this.shotI) % N); if (!this.dOn[i]) continue; _v3.set(this.dp[i * 3], this.dp[i * 3 + 1], this.dp[i * 3 + 2]); _v4.set(tgt.x + (hsh(i, 1) - 0.5) * 0.8, tgt.y + (hsh(i, 2) - 0.5) * 0.3, tgt.z + (hsh(i, 3) - 0.5) * 0.8); this._shot(0, _v3, _v4, col, 0.22 + n * 0.02, 0.035, 0.45, n * 0.07, n % 2 ? 0 : 0.25); n++; }
  }
  // 드론 떼: 평소엔 주력함 뒤 쐐기 대형으로 따라가고, 교전하면 표적 둘레를 떼 지어 돈다. 함대 전력이 줄면 수가 준다
  _swarm(dt, T) {
    const N = this.dN, P = this.dp, Vv = this.dv, On = this.dOn, DM = this.drone, t = this.t, far = this.d > this.Q.dr * 2.6; let top = 0, colCh = false;   // 멀리서 · 화면 밖의 편대는 드론을 그리지 않는다 (조용히 접어 둔다)
    for (const u of T.F) {
      const s = u.id; if (s >= NSQ) continue;
      const r = this.fr.get(u.id), o = s * N, show = !!r && r.k > 0.05 && !far && this.fru.intersectsSphere(_sph.set(_v.set(r.x, r.h, r.z), 10)), cnt = !u.dead && show ? Math.max(1, Math.ceil(N * u.str)) : 0, prev = this.dCnt[s]; this.dCnt[s] = cnt;
      if (!show && !prev) continue;
      if (this.dSide[s] !== u.side) { this.dSide[s] = u.side; _c.set(u.side ? 0xff9478 : 0xa8dcff); for (let j = 0; j < N; j++) DM.setColorAt(o + j, _c); colCh = true; }
      const er = r && r.atk > 0 && r.tgt >= 0 ? this.fr.get(r.tgt) : null, e = er ? T.F[r.tgt] : null, atk = !!(er && er.k > 0.3 && e && !e.dead);
      const ca = r ? r.a : 0, cs = Math.sin(ca), cc = Math.cos(ca); let ax = 0, ay = 0, az = 0, n = 0;
      if (atk) for (let j = 0; j < cnt; j++) { const i = o + j; if (On[i]) { ax += Vv[i * 3]; ay += Vv[i * 3 + 1]; az += Vv[i * 3 + 2]; n++; } }
      if (n) { ax /= n; ay /= n; az /= n; }
      for (let j = 0; j < N; j++) {
        const i = o + j, i3 = i * 3;
        if (j >= cnt) { if (On[i]) { On[i] = 0; DM.setMatrixAt(i, ZERO); if (show && !u.dead && j % 3 === 0) { _v.set(P[i3], P[i3 + 1], P[i3 + 2]); this._spr(0, _v, 0, 0, 0, 0.45, 0.12, 0.7, u.side ? 0xff9a60 : 0xffc080, 0.7); } } continue; }
        if (!On[i]) { On[i] = 1; P[i3] = r.x + (hsh(i, 1) - 0.5) * 0.4; P[i3 + 1] = r.h - 0.1; P[i3 + 2] = r.z + (hsh(i, 2) - 0.5) * 0.4; Vv[i3] = Vv[i3 + 1] = Vv[i3 + 2] = 0; }
        let gx, gy, gz, kp, kd, vmax;
        if (atk) {
          // 표적 둘레를 저마다의 반지름·높이로 돈다 (절반은 반대로)
          const dir = j & 1 ? 1 : -1, w = (0.9 + hsh(i, 3) * 0.7) * dir, ph = t * w + hsh(i, 4) * PI * 2, rad = (e.flag ? 2.6 : 1.3) + hsh(i, 5) * 1.8;
          gx = er.x + Math.cos(ph) * rad; gz = er.z + Math.sin(ph) * rad; gy = er.h + 0.15 + Math.sin(ph * 1.7 + j) * 0.6 + hsh(i, 6) * 0.5; kp = 5; kd = 1.6; vmax = 7.5;
        } else {
          // 쐐기 대형 자리: 주력함 뒤 양옆으로 줄지어
          const row = (j >> 1) % 6, lay = (j / 12) | 0, sd = j & 1 ? 1 : -1, lx = sd * (0.6 + row * 0.22 + lay * 0.07) + (hsh(i, 7) - 0.5) * 0.1, lz = 0.6 + row * 0.26 + lay * 0.34 + (hsh(i, 8) - 0.5) * 0.12, ly = 0.3 + lay * 0.22 + (hsh(i, 9) - 0.5) * 0.14;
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
        if (P[i3] > 0 && P[i3 + 2] > 0 && P[i3] < XM && P[i3 + 2] < ZM) { const floor = this.M.h[FW.tileAt(P[i3], P[i3 + 2])] + 0.3; if (P[i3 + 1] < floor) { P[i3 + 1] = floor; if (Vv[i3 + 1] < 0) Vv[i3 + 1] = 0; } }
        // 기수: 빠르면 가는 쪽, 느리면 주력함과 같은 쪽
        const yaw = sp > 0.6 ? Math.atan2(-Vv[i3], -Vv[i3 + 2]) : ca, pit = sp > 0.6 ? Math.asin(Math.max(-0.7, Math.min(0.7, Vv[i3 + 1] / sp))) : 0;
        _m.compose(_v.set(P[i3], P[i3 + 1], P[i3 + 2]), _q.setFromEuler(_e.set(pit, yaw, 0)), _s.setScalar(r.k * 0.6 * (this.zs || 1))); DM.setMatrixAt(i, _m);
      }
      top = Math.max(top, o + N);
    }
    DM.count = this.droneG.count = top; DM.instanceMatrix.needsUpdate = true; if (colCh && DM.instanceColor) DM.instanceColor.needsUpdate = true;
  }

  // ── 시점 ──
  _k() { return (2 * this.d * Math.tan((this.camera.fov * PI) / 360)) / this.H; }
  // 화면에서 끈 만큼 바라보는 곳을 옮긴다
  pan(dx, dy) { if (this.diveT >= 0) return; this.follow = -1; const k = this._k(), g = this.g, c = Math.cos(this.yaw), s = Math.sin(this.yaw), se = Math.sin(this.el), f = (dy * k) / (se < 0 ? Math.min(-0.35, se) : Math.max(0.35, se)); g.x = this._cx(g.x - c * dx * k - s * f); g.z = this._cz(g.z + s * dx * k - c * f); this.tx = g.x; this.tz = g.z; }
  // 시점 이동 한계: 윤곽 상자 + 여유
  _cx(x) { const B = this.M.bb; return Math.max(B.x0 - 10, Math.min(B.x1 + 10, x)); }
  _cz(z) { const B = this.M.bb; return Math.max(B.z0 - 10, Math.min(B.z1 + 10, z)); }
  // 월드 길이만큼 옮긴다(키보드): dx 오른쪽 · dz 앞(화면 위)
  move(dx, dz) { if (this.diveT >= 0) return; this.follow = -1; const g = this.g, c = Math.cos(this.yaw), s = Math.sin(this.yaw); g.x = this._cx(g.x + c * dx - s * dz); g.z = this._cz(g.z - s * dx - c * dz); }
  // 돌리기 · 기울이기: 기울기는 거의 수직(1.54)부터 수평선 아래(−0.6, 아래에서 올려다본다)까지
  rotate(da, de) { if (this.diveT >= 0) return; const g = this.g; g.yaw += da; g.el = Math.max(-0.6, Math.min(1.54, g.el + de)); }
  zoomBy(k) { if (this.diveT >= 0) return; this.g.d = Math.max(5, Math.min(DMAX, this.g.d * k)); }
  focus(x, z, snap) { const g = this.g; this.follow = -1; g.x = Math.max(0, Math.min(XM, x)); g.z = Math.max(0, Math.min(ZM, z)); if (snap) { this.tx = g.x; this.tz = g.z; this.ty = this.hAt(g.x, g.z); } }
  // 시점 프리셋: top 수직 · obl 사선 · low 저각 · chase 함대 추적(고른 전장의 아군 함대, 없으면 가장 센 아군 함대)
  preset(k) {
    const g = this.g, T = this.T; if (this.diveT >= 0) return;
    this.follow = -1; this.slowT = 0.9;
    if (k === "top") { g.el = 1.54; g.d = Math.max(g.d, DMAX * 0.94); g.x = this.M.bb.cx; g.z = this.M.bb.cz; g.yaw = Math.round(g.yaw / (2 * PI)) * 2 * PI; }
    else if (k === "obl") { g.el = 0.8; g.d = 110 * FW.SR; }
    else if (k === "low") { g.el = 0.1; g.d = Math.min(g.d, 60); }
    else if (k === "chase" && T) { const L = T.F.filter((f) => f.side === 0 && !f.dead).sort((a, b) => (b.at === this.sel) - (a.at === this.sel) || (b.eng > 0) - (a.eng > 0) || b.flag - a.flag || b.str - a.str); if (L.length) { this.follow = L[0].id; g.el = 0.24; g.d = 15; } }
  }
  // 윤곽 크기에 맞춘 처음 거리 배율 (윤곽이 작으면 가까이)
  _ext() { const B = this.M.bb; return Math.max(0.62, Math.min(1.08, Math.max((B.x1 - B.x0) / (XM * 0.94), (B.z1 - B.z0) / (ZM * 0.94)) * 1.0)); }
  // 시점을 처음 모습으로(자리 · 방향 · 기울기 · 거리)
  resetView(snap) { const g = this.g, B = this.M.bb, ex = this._ext(); this.follow = -1; g.x = B.cx; g.z = B.cz + (B.z1 - B.z0) * 0.1; { const T = this.T, O = T ? T.S.filter((S) => S.own === 1) : []; if (O.length) { const ox = O.reduce((q, S) => q + S.x, 0) / O.length, oz = O.reduce((q, S) => q + S.z, 0) / O.length; g.x = ox * 0.6 + B.cx * 0.4; g.z = oz * 0.6 + B.cz * 0.4; } } g.yaw = Math.round(this.yaw / (2 * PI)) * 2 * PI; g.el = 0.85; g.d = 190 * FW.SR * ex; if (snap) { this.yaw = g.yaw = 0; this.el = g.el; this.d = g.d; this.tx = g.x; this.tz = g.z; this.ty = this.hAt(g.x, g.z); } else this.slowT = 0.8; }
  // 출격: 전장 s 의 함대 사이로 파고든다 (T 초). diveK 0 → 1
  dive(s, T = 1.5) { const S = this.T.S[s], g = this.g; let fx = S.x, fz = S.z + 3; for (const f of this.T.F) if (!f.dead && f.side === 0 && f.at === s && f.to < 0) { fx = f.x; fz = f.z; break; } this.follow = -1; g.x = (fx + S.x) / 2; g.z = (fz + S.z) / 2; g.d = 4.2; g.el = 0.16; g.yaw = Math.round(this.yaw / (2 * PI)) * 2 * PI; this.diveT = 0; this.diveDur = T; this.diveK = 0; }
  skipDive() { if (this.diveT >= 0) this.diveT = this.diveDur; }
  // 복귀: 전장 s 가까이에서 물러나며 넓어진다
  riseFrom(s) { const S = this.T && this.T.S[s], g = this.g; this.diveT = -1; this.diveK = 0; this.follow = -1; if (!S) return; this.tx = S.x; this.tz = S.z + 2; this.ty = this.hAt(S.x, S.z); this.d = 9; this.el = 0.22; this.yaw = g.yaw = 0; g.x = S.x; g.z = Math.min(ZM * 0.9, S.z + 8); g.d = 80; g.el = 0.8; this.slowT = 1.6; }
  _cam(dt) {
    const r = this.rect, c = this.camera, g = this.g;
    if (this.slowT > 0) this.slowT -= dt;
    if (this.diveT >= 0) { this.diveT = Math.min(this.diveDur, this.diveT + dt); this.diveK = this.diveT / this.diveDur; }
    const rate = this.diveT >= 0 ? 2.6 / this.diveDur * 1.5 : this.slowT > 0 ? 2.6 : 8, k = Math.min(1, dt * rate);
    c.aspect = this.W / this.H;
    this.d += (g.d - this.d) * k; this.yaw += (g.yaw - this.yaw) * k; this.el += (g.el - this.el) * k;
    this.tx += (g.x - this.tx) * Math.min(1, dt * rate * 0.9); this.tz += (g.z - this.tz) * Math.min(1, dt * rate * 0.9); this.ty += (this.hAt(this.tx, this.tz) + (this.d < 24 ? 1.4 * (1 - this.d / 24) : 0) - this.ty) * Math.min(1, dt * 3);
    { const fk = Math.min(1, 140 / Math.max(1, this.d)); this.tmat.uniforms.uFogC.value.w = 0.0021 * fk; this.scene.fog.density = 0.0022 * fk; }   // 멀리서 넓게 볼 때는 안개를 옅게
    const i = ease(this.intro), d = this.d * (1 + i * 1.2), el = Math.min(1.54, this.el + i * 0.4), ce = Math.cos(el), yaw = this.yaw + i * 0.5;
    c.position.set(this.tx + Math.sin(yaw) * ce * d, this.ty + Math.sin(el) * d, this.tz + Math.cos(yaw) * ce * d);
    if (el > 0.03) { const floor = this.hAt(c.position.x, c.position.z) + 0.9; if (c.position.y < floor) c.position.y = floor; }   // 수평선 아래로 내려가면 지형 밑에서 올려다본다
    c.lookAt(this.tx, this.ty, this.tz);
    c.setViewOffset(this.W, this.H, this.W / 2 - (r.x + r.w / 2), this.H / 2 - (r.y + r.h / 2), this.W, this.H);
    c.updateMatrixWorld(); c.updateProjectionMatrix(); this.fru.setFromProjectionMatrix(_m.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse));
    this.sky.position.copy(c.position); this.stars.position.copy(c.position);
  }
  // 월드 (x, z, 높이) → 화면 { x, y }
  toScreen(x, z, h = 0, out = {}) { _v.set(x, h, z).project(this.camera); out.x = (_v.x * 0.5 + 0.5) * this.W; out.y = (-_v.y * 0.5 + 0.5) * this.H; out.z = _v.z; return out; }
  // 전장 s 의 표지 자리(화면)
  // 내 함대(기함)의 화면 자리 · 안 보이면 null
  fleetScreen(out = {}) { const r = this.fr.get(0), f = this.T && this.T.F[0]; if (!r || !f || f.dead || r.k < 0.3) return null; return this.toScreen(r.x, r.z, r.h + 3, out); }
  secScreen(s, out = {}) { const S = this.T.S[s]; return this.toScreen(S.x, S.z, this.hAt(S.x, S.z) + 3.6, out); }
  _ray(sx, sy) { const c = this.camera; _v.set((sx / this.W) * 2 - 1, -(sy / this.H) * 2 + 1, 0.5).unproject(c); return _v.sub(c.position).normalize(); }
  // 화면 좌표 → 타일 번호 (맵 밖이면 -1): 시선을 따라가며 지형과 만나는 곳을 찾는다
  pickTile(sx, sy) {
    const c = this.camera, d = this._ray(sx, sy); if (d.y > -0.02) return -1;
    let k = Math.max(0, (c.position.y - HMAX) / -d.y), x = 0, z = 0;
    for (let n = 0; n < 900; n++, k += 0.25) { x = c.position.x + d.x * k; z = c.position.z + d.z * k; const y = c.position.y + d.y * k; if (y < -4) break; if (x < -1 || z < -1 || x > XM + 1 || z > ZM + 1) continue; if (y <= this.M.h[FW.tileAt(x, z)] + 0.05) { const i = FW.tileAt(x, z); return Math.hypot(FW.tileX(i) - x, FW.tileZ(i) - z) < 1.1 ? i : -1; } }
    return -1;
  }
  // 화면 좌표 → 전장 번호 (없으면 -1): 표지 가까이를 눌렀으면 그 전장, 아니면 눌린 타일이 속한 전장
  pickSector(sx, sy) {
    const T = this.T; if (!T) return -1; const o = {}; let best = -1, bd = 52;
    for (const s of T.S) { this.toScreen(s.x, s.z, this.hAt(s.x, s.z) + 1.5, o); if (o.z > 1) continue; const d = Math.hypot(o.x - sx, o.y - sy); if (d < bd) { bd = d; best = s.i; } }
    if (best >= 0) return best;
    const t = this.pickTile(sx, sy); return t < 0 ? -1 : FW.sectorTiles(T).sec[t];
  }

  // 한 프레임. T = 전역(FW.step 이 굴린다)
  frame(dt, rect, W, H, T) {
    this.rect = rect; this.W = W; this.H = H; this.t += dt; this.T = T;
    if (this._rv && T && T.p === this.p) { this._rv = 0; this.resetView(true); }
    if (this.intro > 0) this.intro = Math.max(0, this.intro - dt / 1.6);
    if (this.follow >= 0) { const f = T.F[this.follow], r = this.fr.get(this.follow); if (!f || f.dead || !r) this.follow = -1; else { this.g.x = r.x; this.g.z = r.z; let da = r.a - this.g.yaw; da = Math.atan2(Math.sin(da), Math.cos(da)); this.g.yaw += da * Math.min(1, dt * 0.8); } }
    this._cam(dt);
    if ((this._hiT -= dt) <= 0) { this._hiT = 0.3; this._lod(); }
    this.stars.material.uniforms.uPx.value = Math.max(1, this.r.getPixelRatio()) * (H / 520 + 0.45);
    if (this.planet) this.planet.rotation.y += dt * 0.0025;
    this._sync(T, dt);
    for (let i = this.later.length - 1; i >= 0; i--) if ((this.later[i].t -= dt) <= 0) { const f = this.later[i].f; this.later.splice(i, 1); f(); }
    const k1 = Math.min(1, dt * 6), HL = this.hull, escOn = this.d < this.Q.dr * 2.4, hs = Math.min(2.4, Math.max(1, this.d / 85)), rs = Math.min(2.2, Math.max(1, this.d / 100)); let nh = 0, nr = 0, nl = 0, nsd = 0;
    for (const h of HL) h.flag.n = h.cap.n = h.car.n = h.des.n = h.esc.n = 0;
    const zs = (this.zs = hs);
    const R = this.ring, ring = (x, y, z, r, col) => { if (nr >= this.ringN) return; _m.compose(_v.set(x, y, z), _q.identity(), _s.setScalar(r)); R.setMatrixAt(nr, _m); R.setColorAt(nr++, col); };
    const lp = this.line.geometry.attributes.position, lc = this.line.geometry.attributes.color, seg = (ax, ay, az, bx, by, bz, r, g, b) => { if (nl >= this.lineN) return; lp.setXYZ(nl * 2, ax, ay, az); lp.setXYZ(nl * 2 + 1, bx, by, bz); lc.setXYZ(nl * 2, r, g, b); lc.setXYZ(nl * 2 + 1, r, g, b); nl++; };
    const A = this.sprA.userData; let na = 0;
    const glow = (x, y, z, s, col, a) => { if (na >= A.n) return; _c.set(col); A.P.setXYZ(na, x, y, z); A.S.setX(na, s); A.C.setXYZW(na, _c.r, _c.g, _c.b, a); na++; };
    // 항로 · 전장 표지
    const LN = this.lanes || [];
    for (let i = 0; i < LN.length; i += 8) { if (!T.S[LN[i]].kn || !T.S[LN[i + 1]].kn) continue; const oa = T.S[LN[i]].own, ob = T.S[LN[i + 1]].own, c = oa === 1 && ob === 1 ? [0.1, 0.3, 0.4] : oa === -1 && ob === -1 ? [0.4, 0.12, 0.08] : [0.3, 0.26, 0.16]; seg(LN[i + 2], LN[i + 3], LN[i + 4], LN[i + 5], LN[i + 6], LN[i + 7], c[0], c[1], c[2]); }
    for (const s of T.S) {
      if (!s.kn) continue;   // 아직 못 본 전장은 표지가 없다
      const y = this.hAt(s.x, s.z) + 0.35, on = s.i === this.sel;
      ring(s.x, y, s.z, 7.2 * rs, _c.set(OWNC[s.own + 1]).multiplyScalar(on ? 0.9 : 0.42));
      ring(s.x, y, s.z, 7.2 * rs * Math.max(0.12, Math.abs(s.c) / 100) * 0.86, _c.set(s.c >= 0 ? OWNC[2] : OWNC[0]).multiplyScalar(0.3));   // 안쪽 고리: 우세도
      if (on) ring(s.x, y + 0.02, s.z, 8 * rs, _c.set(0xe8f6ff).multiplyScalar(0.8));
      if (s.hq) ring(s.x, y + 0.05, s.z, 8.8 * rs, _c.set(OWNC[s.own + 1]).multiplyScalar(0.3));
      { let nb = 0, nd = 0; for (const k in s.fx) if (s.fx[k] > T.t && FW.CARDS[k]) { if (FW.CARDS[k].buff) nb++; else nd++; }   // 걸린 효과: 버프 고리(푸른빛) · 디버프 고리(보랏빛)
        if (nb) ring(s.x, y + 0.1, s.z, 6 * rs, _c.set(0x6fe6c8).multiplyScalar(0.3 + 0.12 * Math.min(nb, 3)));
        if (nd) ring(s.x, y + 0.1, s.z, 5.3 * rs, _c.set(0xb08cff).multiplyScalar(0.3 + 0.12 * Math.min(nd, 3))); }
      if (this.drop && this.drop[s.i]) ring(s.x, y + 0.14, s.z, 8.4 * rs, _c.set(0xffe9a8).multiplyScalar(s.i === this.hov ? 1 : 0.4));   // 카드를 끄는 동안: 놓을 수 있는 전장 (가리킨 곳은 밝게)
    }
    // 마지막으로 본 적 함대의 행선지(보이지 않는 전장): 흐린 점선 고리 · 정찰하면 사라진다
    if (T.br) for (const gh of T.br.ghost) { const S = T.S[gh.s], k = 1 - (T.t - gh.t) / 28; if (k > 0 && !FW.visible(T, gh.s)) { const y = this.hAt(S.x, S.z) + 0.5; for (let q = 0; q < 12; q++) { const a0 = q * PI / 6, a1 = a0 + PI / 12, rr = 5.4 * rs; seg(S.x + Math.cos(a0) * rr, y, S.z + Math.sin(a0) * rr, S.x + Math.cos(a1) * rr, y, S.z + Math.sin(a1) * rr, 0.55 * k, 0.16 * k, 0.1 * k); } } }
    // 함대
    for (const f of T.F) {
      let r = this.fr.get(f.id); const hov = (f.flag ? 2.7 : 1.9), cl = f.flag ? "flag" : CLK[f.id % 3], CS = CLS[cl];
      if (!r) { if (f.dead) continue; r = { x: f.x, z: f.z, a: Math.atan2(-f.hx, -f.hz), k: 0, h: this.hAt(f.x, f.z) + hov, g: 0, sp: 0, fire: Math.random() * 1.5, tgt: -1, atk: 0, ne: -1, alt: (hsh(f.id, 3) - 0.5) * 0.9 }; this.fr.set(f.id, r); if (this.wq && this.wq[f.id]) { r.wp = this.wq[f.id]; r.k = 0; delete this.wq[f.id]; } }
      const show = !f.dead && (f.side === 0 || this._seen(T, f));
      if (r.wp > 0) r.wp -= dt;   // 함대 전이로 들어온 함대는 광점이 모인 뒤 천천히 나타난다
      r.k += ((show ? 1 : 0) - r.k) * Math.min(1, dt * (r.wp > 0 ? (r.wp > 1.1 ? 0.05 : 1.6) : 4));
      if (Math.hypot(f.x - r.x, f.z - r.z) > 14 || r.k < 0.02) { r.x = f.x; r.z = f.z; } else { r.x += (f.x - r.x) * k1; r.z += (f.z - r.z) * k1; }
      r.g = this.hAt(r.x, r.z); r.h += (r.g + hov + r.alt - r.h) * Math.min(1, dt * 3);
      if (r.atk > 0) r.atk -= dt;
      const NE = f.flag ? 4 : 3, ne = f.dead ? 0 : Math.max(0, Math.min(NE, Math.ceil((NE * (f.str - 0.1)) / 0.9)));
      if (r.k < 0.02) { r.ne = ne; continue; }
      // 뱃머리: 가는 쪽, 싸우는 중이면 겨눈 쪽
      const er = f.to < 0 && r.atk > 0 && r.tgt >= 0 ? this.fr.get(r.tgt) : null;
      let da = (er ? Math.atan2(-(er.x - r.x), -(er.z - r.z)) : Math.atan2(-f.hx, -f.hz)) - r.a; da = Math.atan2(Math.sin(da), Math.cos(da)); r.a += da * Math.min(1, dt * CS.turn);
      const sn = Math.sin(r.a), cs = Math.cos(r.a), moving = f.to >= 0, bank = Math.max(-0.4, Math.min(0.4, -da * CS.bank));
      r.sp += ((moving ? 1 : 0.45) - r.sp) * Math.min(1, dt * 2);
      if (!this.fru.intersectsSphere(_sph.set(_v.set(r.x, r.h, r.z), 11 * hs))) { r.ne = ne; continue; }   // 화면 밖의 함대는 그리지 않는다 (컬링)
      const B = HL[f.side][cl], len = CS.len;
      if (B.n < (f.flag ? 1 : MAXF)) { _m.compose(_v.set(r.x, r.h, r.z), _q.setFromEuler(_e.set(0, r.a, bank)), _s.set(r.k * len * B.k * hs * CS.sc[0], r.k * len * B.k * hs * CS.sc[1], r.k * len * B.k * hs)); for (const im of B.list) im.setMatrixAt(B.n, _m); B.n++; }
      glow(r.x + sn * len * 0.47 * hs, r.h, r.z + cs * len * 0.47 * hs, (f.flag ? 2.0 : 1.05) * hs * (0.75 + 0.35 * r.sp) * r.k, THR[f.side], 0.55);
      // 호위함: 전력이 줄면 하나씩 터져 사라진다
      if (r.ne > ne && r.ne >= 0 && show) { const o = ESC[r.ne - 1]; _v4.set(r.x + o[0] * cs + o[1] * sn, r.h + o[2], r.z - o[0] * sn + o[1] * cs); this._explode(_v4, false, f.side ? 0xff7a3a : 0xff9a40); }
      r.ne = ne;
      const E = HL[f.side].esc;
      for (let e = 0; e < ne && E.n < MAXF * NESC && escOn; e++) { const o = ESC[e], ex = r.x + (o[0] * cs + o[1] * sn) * hs, ez = r.z + (-o[0] * sn + o[1] * cs) * hs, ey = r.h + o[2] + Math.sin(this.t * 0.5 + f.id + e * 2) * 0.05; _m.compose(_v.set(ex, ey, ez), _q.setFromEuler(_e.set(0, r.a, bank)), _s.setScalar(r.k * ESCL * E.k * hs)); for (const im of E.list) im.setMatrixAt(E.n, _m); E.n++; glow(ex + sn * ESCL * 0.47 * hs, ey, ez + cs * ESCL * 0.47 * hs, 0.6 * hs * (0.75 + 0.35 * r.sp) * r.k, THR[f.side], 0.5); }
      // 지형에 지는 그림자 · 발밑 고리 · 지형까지 내린 줄 · 전력 막대
      if (nsd < MAXF * 2) { _m.compose(_v.set(r.x - this.L.sunV.x * 1.2, r.g + 0.12, r.z - this.L.sunV.z * 1.2), _q.setFromEuler(_e.set(0, r.a, 0)), _s.set((f.flag ? 3.4 : 2.6) * r.k, 1, (f.flag ? 7.6 : 4.4) * r.k)); this.shadow.setMatrixAt(nsd++, _m); }
      const sc = _c.set(SIDE[f.side]), ry = r.g + 0.3;
      ring(r.x, ry, r.z, (f.flag ? 3.0 : 2.2) * r.k, sc.multiplyScalar(0.3));
      seg(r.x, r.h - 0.4, r.z, r.x, ry, r.z, sc.r * 0.6, sc.g * 0.6, sc.b * 0.6);
      // 이동 표시: 가는 전장까지 선 + 화살촉 (아군은 늘 · 적은 행선지를 정찰한 경우만 — 아니면 위치와 규모만)
      if (f.to >= 0 && show && (f.side === 0 || FW.scanned(T, f))) { const D = T.S[f.to], y = this.hAt(D.x, D.z) + 0.6, dx = D.x - r.x, dz = D.z - r.z, dl = Math.hypot(dx, dz) || 1, ux = dx / dl, uz = dz / dl, cr = f.side ? [0.7, 0.2, 0.12] : [0.15, 0.55, 0.7], ex = D.x - ux * 7 * rs, ez = D.z - uz * 7 * rs;
        seg(r.x, r.h - 0.2, r.z, ex, y, ez, cr[0], cr[1], cr[2]); seg(ex, y, ez, ex - ux * 2.2 * rs - uz * 1.3 * rs, y, ez - uz * 2.2 * rs + ux * 1.3 * rs, cr[0], cr[1], cr[2]); seg(ex, y, ez, ex - ux * 2.2 * rs + uz * 1.3 * rs, y, ez - uz * 2.2 * rs - ux * 1.3 * rs, cr[0], cr[1], cr[2]); }
      if (show && nh < MAXF * 2) { this.hpP.setXYZ(nh, r.x, r.h + (f.flag ? 2.1 : 1.3), r.z); this.hpV.setXYZW(nh, Math.max(0, f.str), f.side, f.flag ? 0.06 : 0.04, r.k); nh++; }
      // 포화
      if (f.eng > 0 && show && f.to < 0 && (r.fire -= dt) <= 0) { r.fire = this.Q.fire * (0.5 + Math.random()) * (f.flag ? 0.7 : 1); this._volley(T, f, r); }
    }
    // 내 함대: 고르면 발밑에 흰 고리 · 정한 임무의 경로(금빛 점선 + 화살촉)와 목표 전장 고리
    { const r0 = this.fr.get(0), f0 = T.F[0];
      if (r0 && f0 && !f0.dead && r0.k > 0.05) {
        const gy = r0.g + 0.45; if (this.selF) { ring(r0.x, gy, r0.z, 4.4 * r0.k, _c.set(0xe8f6ff).multiplyScalar(0.85)); ring(r0.x, gy + 0.02, r0.z, 5.2 * r0.k, _c.set(0xffe9a8).multiplyScalar(0.6)); }
        if (T.ord) {
          const path = FW.ordPath(T); let px = r0.x, pz = r0.z;
          for (let q = 0; q < path.length; q++) {
            const D = T.S[path[q]], dx = D.x - px, dz = D.z - pz, dl = Math.hypot(dx, dz) || 1, ux = dx / dl, uz = dz / dl, ex = D.x - ux * 6.5 * rs, ez = D.z - uz * 6.5 * rs, L = Math.hypot(ex - px, ez - pz);
            for (let k = 0; k < L - 2.2; k += 4.2) { const x0 = px + ux * k, z0 = pz + uz * k, x1 = px + ux * (k + 2.4), z1 = pz + uz * (k + 2.4); seg(x0, this.hAt(x0, z0) + 0.7, z0, x1, this.hAt(x1, z1) + 0.7, z1, 1, 0.82, 0.3); }
            const y = this.hAt(ex, ez) + 0.8; seg(ex, y, ez, ex - ux * 2.6 * rs - uz * 1.6 * rs, y, ez - uz * 2.6 * rs + ux * 1.6 * rs, 1, 0.82, 0.3); seg(ex, y, ez, ex - ux * 2.6 * rs + uz * 1.6 * rs, y, ez - uz * 2.6 * rs - ux * 1.6 * rs, 1, 0.82, 0.3);
            px = D.x - ux * 0.01; pz = D.z - uz * 0.01; px = D.x; pz = D.z;
          }
          const G = T.S[T.ord.goal]; ring(G.x, this.hAt(G.x, G.z) + 0.5, G.z, 9.4 * rs, _c.set(0xffd25a).multiplyScalar(0.9)); ring(G.x, this.hAt(G.x, G.z) + 0.52, G.z, 8.6 * rs, _c.set(0xffd25a).multiplyScalar(0.35));
        }
      } }
    // 번지는 고리(점령 · 카드 효과 — 한 번 번지고 사라진다)
    for (let i = this.fxRings.length - 1; i >= 0; i--) { const f = this.fxRings[i]; if ((f.t += dt) >= f.T) { this.fxRings.splice(i, 1); continue; } const k = f.t / f.T; ring(f.x, f.y, f.z, f.r * (f.grow ? 0.2 + 0.8 * Math.sqrt(k) : 1), _c.set(f.col).multiplyScalar((1 - k) * (1 - k) * Math.min(1, k * 8))); }
    R.count = nr; R.instanceMatrix.needsUpdate = true; if (R.instanceColor) R.instanceColor.needsUpdate = true;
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
        const k = p.t / p.T, a = p.a * Math.min(1, p.t / Math.min(0.3, p.T * 0.6)) * (1 - k) * (kind ? 1 : 1 - k);
        D.P.setXYZ(n, p.x, p.y, p.z); D.S.setX(n, p.s0 + (p.s1 - p.s0) * (1 - (1 - k) * (1 - k))); D.C.setXYZW(n, p.r, p.g, p.b, a); n++;
      }
      (kind ? this.sprS : this.sprA).geometry.instanceCount = n; D.P.needsUpdate = D.C.needsUpdate = D.S.needsUpdate = true;
    }
  }
}
