// 돌파 작전 단계별 변형 맵 · 공용 도구 (작성법: docs/map-redesign.md "단계별 변형 작성법")
//  · TOD: 기본맵 env 를 시간대로 바꾸는 프리셋 (base·day·overcast·dawn·dusk·night·storm·siege·inferno·mist)
//  · 날씨: 카메라 둘레 상자 안에서 셰이더만으로 도는 입자 (비·폭풍·눈·눈보라·재·불씨·모래폭풍·먼지·포자·안개·잔해). 프레임마다 버퍼를 고치지 않는다
//  · 연기 기둥(느리게 피어오름) · 탐조등(느리게 하늘을 훑음) · 부드러운 번개(반구광을 1.6초에 걸쳐 살짝 밝혔다 되돌림 — 번쩍임 없음)
//  · 전황 구조물 빌더 H: 바리케이드·철조망·방공 진지·감시탑·성벽·벙커·깃발·문장·잔해·폭탄 구덩이·전차 잔해·불·물·얼음…
//    모두 w.box/cyl/cone 배치 API(월드가 재질별로 합친다)로 만들고, 단단한 것만 충돌체(태그 "sv")를 단다
import * as THREE from "../../vendor/three.module.min.js";
import { softBeamMat } from "./planet-real.js";

export const TAG = "sv";   // 변형 구조물 충돌체 태그 (검사 스크립트가 이것만 골라 막힘을 본다)

// ── 색 묶음: 맵 표가 K 로 덮어쓴다 ──
export const DEF_K = {
  conc: 0x8c8a84, wall: 0x4c505a, wallTop: 0x34373e, metal: 0x3a3f48, sand: 0xa8976c, olive: 0x55603f,
  enemy: 0x9a1c26, enemyGlow: 0xff3a3a, emblem: 0xff4a3a, accent: 0xd9a21c, burnt: 0x2a2624, wreck: 0x3c3632,
  fire: 0xff7a2a, fire2: 0xffc24a, rubble: [0x8a8580, 0x6e6a66, 0x5a5654, 0x9a8f80], ice: 0xd4ecf8, water: 0x2a5a6a, beam: 0xcfe2ff, wood: 0x6a4a30,
};
export const pal = (o) => Object.assign({}, DEF_K, o || {});

// ── 시간대 프리셋: 기본 env e 를 받아 덮어쓸 값을 돌려준다. null 값은 기본 env 에서 그 키를 지운다 ──
const col = (a) => new THREE.Color(a ?? 0x888888);
export const mixC = (a, b, t) => col(a).lerp(col(b), t).getHex();
const azim = (d0, y, rot = 0) => { const d = d0 || [0.45, 0.8, 0.35], a = Math.atan2(d[2], d[0]) + rot, k = Math.sqrt(1 - y * y); return [Math.cos(a) * k, y, Math.sin(a) * k]; };
const fogOf = (e) => e.fog || {};
const NIGHT_DROP = { look: null, toon: null, outline: null, bloom: null, exposure: 1 };
const night = (e) => e.space ? { sunColor: mixC(e.sunColor ?? 0xfff3d6, 0x9ab0ff, 0.55), sun: (e.sun ?? 3.2) * 0.6, hemi: (e.hemi ?? 0.45) * 0.8, hemiSky: mixC(e.hemiSky ?? 0xcfe3ff, 0x6a78c0, 0.5) }
  : e.night ? {} : {
    ...NIGHT_DROP, night: true, stars: true, sky: { top: 0x050816, horizon: mixC(e.sky && e.sky.horizon, 0x1c2848, 0.82), bottom: 0x070910 },
    sunDir: azim(e.sunDir, 0.55, 2.2), sunColor: 0xa8baff, sun: 1.0, sunDisc: null, hemi: 1.05, hemiSky: 0x5a68a8, hemiGround: 0x2a2a38,
    fog: { color: mixC(fogOf(e).color, 0x141a2c, 0.86), near: 150, far: Math.max(720, Math.min(1000, (fogOf(e).far || 900) * 0.6)) },
    cloud: 0.4, cloudLit: 0x5f6cc0, cloudDark: 0x272b62, horizonGlow: 0x1a1438,
  };
export const TOD = {
  base: () => ({}),
  // 밤이 기본인 맵을 낮으로
  day: (e) => !e.night ? {} : {
    ...NIGHT_DROP, night: false, stars: false, sky: { top: 0x3a72c8, horizon: 0xcfe0f0, bottom: 0x9fb0c0 }, sunDir: azim(e.sunDir, 0.62), sunColor: 0xfff0d8, sun: 3.0,
    hemi: 0.55, hemiSky: 0xc8dcff, hemiGround: 0x6b6455, fog: { color: 0xc4d4e4, near: 260, far: 1500 }, horizonGlow: 0x000000, cloud: 0.45, cloudLit: 0xffffff, cloudDark: 0x9aa8bc, windowGlow: 0.55,
  },
  overcast: (e) => e.space ? {} : {
    sky: { top: mixC(e.sky && e.sky.top, 0x707a88, 0.6), horizon: mixC(e.sky && e.sky.horizon, 0xb4bac2, 0.6), bottom: mixC(e.sky && e.sky.bottom, 0x8a8f96, 0.5) },
    sun: (e.sun ?? 3.2) * 0.62, cloud: 0.86, cloudLit: 0xd8dce2, cloudDark: 0x6a7280, fog: { color: mixC(fogOf(e).color, 0xa8b0ba, 0.55), near: Math.max(220, (fogOf(e).near || 200) * 0.85), far: Math.max(1000, (fogOf(e).far || 900) * 0.7) },
  },
  dawn: (e) => e.space ? {} : {
    sky: { top: mixC(e.sky && e.sky.top, 0x5a6ab0, 0.5), horizon: 0xffc0a0, bottom: mixC(e.sky && e.sky.bottom, 0x8a7a90, 0.5) }, sunDir: azim(e.sunDir, 0.2, Math.PI), sunColor: 0xffd0b0, sun: (e.sun ?? 3.2) * 0.85,
    hemiSky: mixC(e.hemiSky ?? 0xcfe3ff, 0xffc8d8, 0.35), fog: { color: mixC(fogOf(e).color, 0xe8c0b8, 0.45), near: Math.max(220, fogOf(e).near || 200), far: Math.max(1000, (fogOf(e).far || 900) * 0.85) }, cloudLit: 0xffd8c8, cloudDark: 0x8a7a98,
  },
  dusk: (e) => e.space ? { sunColor: 0xffb070, hemiSky: mixC(e.hemiSky ?? 0xcfe3ff, 0xffb48a, 0.4) } : {
    sky: { top: mixC(e.sky && e.sky.top, 0x2a2f6a, 0.65), horizon: 0xff9a5c, bottom: mixC(e.sky && e.sky.bottom, 0x3a2838, 0.6) },
    sunDir: azim(e.sunDir, 0.13), sunColor: 0xffa468, sun: (e.sun ?? 3.2) * 0.8, hemi: (e.hemi ?? 0.45) * 0.92,
    hemiSky: mixC(e.hemiSky ?? 0xcfe3ff, 0xffb48a, 0.5), hemiGround: mixC(e.hemiGround ?? 0x6b6455, 0x3a2a2a, 0.4),
    fog: { color: mixC(fogOf(e).color, 0xc8806a, 0.55), near: Math.max(200, (fogOf(e).near || 200) * 0.9), far: Math.max(900, (fogOf(e).far || 900) * 0.75) },
    cloud: Math.max(0.45, e.cloud ?? 0.5), cloudLit: 0xffb080, cloudDark: 0x5a3848, horizonGlow: 0x5a2410,
  },
  night,
  storm: (e) => e.space ? night(e) : {
    ...night(e), stars: false, cloud: 0.95, cloudLit: 0x4a5070, cloudDark: 0x14161e, horizonGlow: 0x101820,
    fog: { color: mixC(fogOf(e).color, 0x1a2028, 0.85), near: 140, far: 700 },
  },
  siege: (e) => e.space ? { ...night(e), sunColor: 0xffb090, hemiSky: 0x8a5a6a } : {
    ...night(e), stars: true, sky: { top: 0x0a0408, horizon: 0x4a1410, bottom: 0x0a0606 }, horizonGlow: 0x6a1a08, cloud: 0.7, cloudLit: 0xff6a3a, cloudDark: 0x1a0808,
    fog: { color: 0x241216, near: 150, far: 820 }, hemiSky: 0x8a5a6a, sunColor: 0xffb090,
  },
  inferno: (e) => e.space ? { sunColor: 0xff9060, hemiSky: 0xff8a5a, hemiGround: 0x3a1a14 } : {
    night: false, stars: false, sky: { top: 0x1c0606, horizon: 0xd04a1c, bottom: 0x2a0a06 }, sunDir: azim(e.sunDir, 0.1), sunColor: 0xff7a44, sun: 2.6, sunDisc: 4,
    hemi: 0.62, hemiSky: 0xff9a6a, hemiGround: 0x3a1a14, toon: { sun: 0.6, fill: 0.32 }, fog: { color: 0x4a1c10, near: 220, far: 1000 },
    cloud: 0.75, cloudLit: 0xff7a3a, cloudDark: 0x3a1410, horizonGlow: 0x8a2408, outline: { color: 0x0a0404, mul: 0.8 }, look: { scatter: 0.35, aoTint: 0x2a0c0c }, exposure: 1.05, bloom: null,
  },
  mist: (e) => e.space ? {} : {
    sun: (e.sun ?? 3.2) * (e.night ? 1 : 0.7), cloud: 0.8,
    fog: { color: e.night ? mixC(fogOf(e).color, 0x2a3040, 0.5) : mixC(fogOf(e).color, 0xc0c8cc, 0.6), near: 160, far: 680 },
  },
};
// 밤이 기본인 맵에서 overcast·dawn·dusk 는 먼저 낮으로 바꾼 뒤 그 위에
for (const k of ["overcast", "dawn", "dusk"]) { const f = TOD[k]; TOD[k] = (e) => { if (!e.night || e.space) return f(e); const d = TOD.day(e), m = Object.assign({}, e, d); return Object.assign({}, d, f(m)); }; }
// 기본 env + 시간대 + 직접 덮어쓰기(over). 하늘·안개는 한 겹 깊이까지 합친다
export function envFor(base, tod, over, space) {
  const e = Object.assign({}, base, space ? { space: true } : null);
  const p = (TOD[tod] || TOD.base)(e);
  const out = Object.assign({}, base);
  for (const src of [p, over || {}]) for (const [k, v] of Object.entries(src)) {
    if (v === null) delete out[k];
    else if ((k === "fog" || k === "sky") && v && typeof v === "object") out[k] = Object.assign({}, out[k] || {}, v);
    else out[k] = v;
  }
  delete out.space;
  return out;
}

// ── 날씨 입자 ──
//  상자(box) 안 위치를 셰이더가 시간·속도로 옮기고 카메라 둘레로 감싼다(mod). 상자 가장자리와 카메라 바로 앞은 투명하게 → 감쌀 때 튀지 않는다
const WX = {
  rain: { n: 2200, box: [70, 44, 70], vy: -26, wind: 3.5, lines: true, len: 1.1, color: 0xaebfd6, alpha: 0.34 },
  storm: { n: 3000, box: [70, 44, 70], vy: -30, wind: 9, lines: true, len: 1.4, color: 0xb4c4da, alpha: 0.36, lightning: true },
  snow: { n: 1600, box: [70, 40, 70], vy: -2.0, wind: 1.2, sway: 0.9, size: 0.16, color: 0xffffff, alpha: 0.85 },
  blizzard: { n: 2600, box: [64, 36, 64], vy: -3.2, wind: 10, sway: 1.4, size: 0.15, color: 0xf4f8ff, alpha: 0.8 },
  ash: { n: 1100, box: [70, 40, 70], vy: -0.9, wind: 1.5, sway: 0.7, size: 0.13, color: 0x4a4440, alpha: 0.75, color2: 0xff8a3a, mix: 0.1, glow2: true },
  embers: { n: 800, box: [70, 44, 70], vy: 1.6, wind: 2, sway: 1.2, size: 0.13, color: 0xff7a2a, color2: 0xffc24a, mix: 0.4, alpha: 0.85, glow: true },
  sand: { n: 1800, box: [70, 30, 70], vy: -0.6, wind: 13, sway: 0.6, size: 0.1, color: 0xd6ae78, alpha: 0.5 },
  sandstorm: { n: 2600, box: [64, 30, 64], vy: -0.4, wind: 20, sway: 0.9, size: 0.11, color: 0xd0a070, alpha: 0.55 },
  dust: { n: 450, box: [60, 30, 60], vy: -0.25, wind: 0.8, sway: 0.5, size: 0.09, color: 0xd8d4cc, alpha: 0.55 },
  spores: { n: 700, box: [70, 36, 70], vy: 0.5, wind: 0.6, sway: 1.4, size: 0.12, color: 0x8affc8, color2: 0xffa0f0, mix: 0.3, alpha: 0.8, glow: true },
  mist: { n: 70, box: [110, 22, 110], vy: 0, wind: 1.2, sway: 2, size: 16, color: 0xc8d0d8, alpha: 0.07 },
  debris: { n: 300, box: [80, 50, 80], vy: 0, wind: 0.5, sway: 0.4, size: 0.2, color: 0x8a8f9a, alpha: 0.7 },
};
export const WEATHER_KINDS = Object.keys(WX);
// 반실사('높음' 품질 · w.real): 비는 길고 옅은 가는 빗줄기(꼬리 쪽으로 사라진다), 눈은 크기가 제각각인 부드러운 송이, 먼지·모래·재는 작고 옅은 티끌
const WX_REAL = {
  rain: { len: 2.0, alpha: 0.2, color: 0xc6d0de }, storm: { len: 2.5, alpha: 0.22, color: 0xc6d0de },
  snow: { size: 0.2, alpha: 0.5 }, blizzard: { size: 0.18, alpha: 0.46 },
  ash: { size: 0.1, alpha: 0.5 }, sand: { size: 0.07, alpha: 0.3 }, sandstorm: { size: 0.08, alpha: 0.34 }, dust: { size: 0.055, alpha: 0.32 }, debris: { size: 0.14, alpha: 0.5 },
};
const QN = { low: 0.45, med: 0.75, high: 1 };
const VS = `attribute vec3 aOff; attribute float aRnd; attribute float aEnd;
  uniform float uT, uSway, uSize, uScale, uLen; uniform vec3 uBox, uVel; uniform float uMix;
  varying float vA; varying float vAlt; varying float vE;
  void main(){
    vE = aEnd;
    vec3 p = aOff * uBox + uVel * uT * (0.75 + 0.5 * aRnd);
    p.x += sin(uT * 0.7 + aRnd * 40.0) * uSway; p.z += cos(uT * 0.55 + aRnd * 30.0) * uSway;
    vec3 c = cameraPosition - uBox * 0.5;
    p = c + mod(p - c, uBox);
    p -= normalize(uVel + vec3(0.0, -0.001, 0.0)) * uLen * aEnd;
    vec3 d = p - cameraPosition; float r = length(d), R = min(uBox.x, uBox.z) * 0.5;
    vA = (1.0 - smoothstep(R * 0.55, R * 0.97, r)) * smoothstep(0.9, 2.6, r) * (1.0 - smoothstep(uBox.y * 0.32, uBox.y * 0.49, abs(d.y)));
    vAlt = step(1.0 - uMix, fract(aRnd * 7.31));
    vec4 mv = viewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = clamp(uSize * uScale / max(0.5, -mv.z), 0.0, 96.0);
    #ifdef WX_REAL
      gl_PointSize *= 0.6 + 0.8 * fract(aRnd * 13.7);   // 송이·티끌 크기가 제각각
    #endif
  }`;
const FS = (lines, real) => `uniform vec3 uColor, uColor2; uniform float uAlpha; varying float vA; varying float vAlt; varying float vE;
  void main(){
    ${lines ? (real ? "float m = 1.0 - vE;" : "float m = 1.0;") : real ? "float m = 1.0 - smoothstep(0.0, 0.5, length(gl_PointCoord - 0.5)); m *= m;" : "float m = 1.0 - smoothstep(0.15, 0.5, length(gl_PointCoord - 0.5));"}
    float a = uAlpha * vA * m; if (a < 0.004) discard;
    gl_FragColor = vec4(mix(uColor, uColor2, vAlt), a);
  }`;
const _sz = new THREE.Vector2();
// 점 크기(픽셀) 배율: 지금 그리는 대상의 높이와 카메라 화각으로
const pxScale = (renderer, camera) => { const rt = renderer.getRenderTarget(); const h = rt ? rt.height : renderer.getDrawingBufferSize(_sz).y; return h / (2 * Math.tan(((camera.fov || 60) * Math.PI) / 360)); };

export class Weather {
  // spec: { kind, density(0~2, 기본 1), wind(m/s 덮어쓰기), dir(바람 방향, 도), color, alpha, lightning }
  constructor(w, spec) {
    const base = WX[spec.kind];
    this.w = w; this.objs = []; this.mats = [];
    if (!base) return;
    const real = !!w.real;
    const P = Object.assign({}, base, real ? WX_REAL[spec.kind] : null, spec.over || {});
    const night = !!w.night, k = (QN[w.quality] || 0.75) * (spec.density ?? 1);
    const n = Math.max(20, Math.round(P.n * k)), lines = !!P.lines, dir = ((spec.dir ?? 35) * Math.PI) / 180, wind = spec.wind ?? P.wind;
    const vel = new THREE.Vector3(Math.cos(dir) * wind, P.vy, Math.sin(dir) * wind);
    const box = new THREE.Vector3(...P.box);
    const per = lines ? 2 : 1, off = new Float32Array(n * per * 3), rnd = new Float32Array(n * per), end = new Float32Array(n * per), pos = new Float32Array(n * per * 3);
    let s = 1234567 + n;
    const R = () => ((s = (Math.imul(s, 1103515245) + 12345) >>> 0) / 4294967296);
    for (let i = 0; i < n; i++) {
      const x = R(), y = R(), z = R(), r = R();
      for (let j = 0; j < per; j++) { const q = i * per + j; off[q * 3] = x; off[q * 3 + 1] = y; off[q * 3 + 2] = z; rnd[q] = r; end[q] = j; }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("aOff", new THREE.BufferAttribute(off, 3)); g.setAttribute("aRnd", new THREE.BufferAttribute(rnd, 1)); g.setAttribute("aEnd", new THREE.BufferAttribute(end, 1));
    const lightK = P.glow ? (night ? 1.3 : 1.1) : night ? 0.42 : 1;
    const c1 = new THREE.Color((real && lines ? null : spec.color) ?? P.color).multiplyScalar(lightK), c2 = new THREE.Color(P.color2 ?? spec.color ?? P.color).multiplyScalar(P.glow2 ? 1.4 : lightK);
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: false,
      uniforms: { uT: { value: 0 }, uSway: { value: P.sway || 0 }, uSize: { value: P.size || 0 }, uScale: { value: 600 }, uLen: { value: P.len || 0 }, uBox: { value: box }, uVel: { value: vel },
        uMix: { value: P.mix || 0 }, uColor: { value: c1 }, uColor2: { value: c2 }, uAlpha: { value: spec.alpha != null && real && WX_REAL[spec.kind] ? spec.alpha * (P.alpha / base.alpha) : spec.alpha ?? P.alpha } },
      vertexShader: VS, fragmentShader: FS(lines, real),
    });
    if (real) m.defines = { WX_REAL: "" };
    const o = lines ? new THREE.LineSegments(g, m) : new THREE.Points(g, m);
    o.frustumCulled = false; o.renderOrder = 19; o.userData.toonDone = true; o.userData.lod = false;
    if (!lines) o.onBeforeRender = (r, sc, cam) => { m.uniforms.uScale.value = pxScale(r, cam); };
    w.scene.add(o); this.objs.push(o); this.mats.push(m);
    w.disposables.push(g, m);
    w.updaters.push((dt, t) => { m.uniforms.uT.value = t; });
    if (spec.lightning ?? P.lightning) new SoftLightning(w, spec.lightningK);
  }
}

// ── 부드러운 번개: 18~40초에 한 번, 1.6초에 걸쳐 반구광만 살짝 밝혔다 되돌린다 (번쩍임·화면 섬광 없음) ──
export class SoftLightning {
  constructor(w, amp = 0.45) {
    const hemi = w.scene.children.find((o) => o.isHemisphereLight);
    if (!hemi) return;
    const i0 = hemi.intensity, D = 1.6;
    let next = 14, n = 0;
    w.updaters.push((dt, t) => {
      if (t < next) { if (hemi.intensity !== i0 && t > next - 100) hemi.intensity = i0; return; }
      const u = (t - next) / D;
      if (u >= 1) { hemi.intensity = i0; n++; next = t + 18 + ((Math.sin(n * 12.9898) * 43758.5453) % 1 + 1) % 1 * 22; return; }
      const k = Math.sin(Math.PI * u); hemi.intensity = i0 * (1 + amp * k * k);
    });
  }
}

// ── 연기 기둥: 정적 속성 + 시간 유니폼 (ambience.js 와 같은 방식). cols: [{x,y,z,h,r,dark}] ──
export function smokeColumns(w, cols) {
  if (!cols.length) return null;
  const per = w.quality === "low" ? 12 : 18, N = cols.length * per;
  const pos = new Float32Array(N * 3), aP = new Float32Array(N * 4), aB = new Float32Array(N);
  let s = 99991;
  const R = () => ((s = (Math.imul(s, 1103515245) + 12345) >>> 0) / 4294967296);
  cols.forEach((c, j) => {
    for (let i = 0; i < per; i++) {
      const q = j * per + i;
      pos[q * 3] = c.x + (R() - 0.5) * c.r * 0.6; pos[q * 3 + 1] = c.y; pos[q * 3 + 2] = c.z + (R() - 0.5) * c.r * 0.6;
      aP[q * 4] = i / per + R() * 0.05; aP[q * 4 + 1] = c.period || 26 + R() * 6; aP[q * 4 + 2] = c.h; aP[q * 4 + 3] = c.r;
      aB[q] = c.dark ?? 1;
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("aP", new THREE.BufferAttribute(aP, 4)); g.setAttribute("aB", new THREE.BufferAttribute(aB, 1));
  const fog = w.scene.fog, tint = new THREE.Color(w.night ? 0x18191e : 0x3a3a3e);
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uT: { value: 0 }, scale: { value: 600 }, fogC: { value: fog ? fog.color : new THREE.Color(0x888888) }, fogN: { value: fog ? fog.near : 300 }, fogF: { value: fog ? fog.far : 1200 }, tint: { value: tint } },
    vertexShader: `attribute vec4 aP; attribute float aB; uniform float uT, scale, fogN, fogF; varying float vA; varying float vF; varying float vH; varying float vD;
      void main(){
        float age = fract(uT / aP.y + aP.x);
        vec3 p = position; float h = aP.z * age;
        p.y += h; p.x += h * 0.22 + sin(uT * 0.21 + aP.x * 40.0) * aP.w * 0.3 * age; p.z += cos(uT * 0.17 + aP.x * 23.0) * aP.w * 0.3 * age;
        vec4 mv = modelViewMatrix * vec4(p, 1.0); float d = max(0.1, -mv.z);
        gl_PointSize = max(1.0, aP.w * (0.5 + 1.8 * age) * scale / d);
        gl_Position = projectionMatrix * mv;
        vA = smoothstep(0.0, 0.12, age) * (1.0 - age * age); vF = smoothstep(fogN, fogF, d); vH = age; vD = aB;
      }`,
    fragmentShader: `varying float vA; varying float vF; varying float vH; varying float vD; uniform vec3 fogC, tint;
      void main(){ float r = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.12, r) * vA * 0.7; if (a < 0.004) discard;
        vec3 c = mix(tint * (0.7 + vH * 0.7) * vD + tint * (1.0 - vD) * 2.2, fogC, vF * 0.8);
        gl_FragColor = vec4(c, a * (1.0 - vF * 0.5)); }`,
  });
  const o = new THREE.Points(g, m);
  o.frustumCulled = false; o.renderOrder = 18; o.userData.toonDone = true;
  o.onBeforeRender = (r, sc, cam) => { m.uniforms.scale.value = pxScale(r, cam); };
  w.scene.add(o); w.disposables.push(g, m);
  w.updaters.push((dt, t) => { m.uniforms.uT.value = t; });
  return o;
}

// ── 탐조등: 하늘로 뻗은 빛줄기가 12~20초 주기로 천천히 좌우를 훑는다. beams: [{x,y,z,color,len,yaw}] ──
export function searchlights(w, beams) {
  if (!beams.length) return;
  const geo = new THREE.CylinderGeometry(5.5, 0.5, 1, 14, 1, true); geo.translate(0, 0.5, 0);
  const mats = new Map();
  const list = beams.slice(0, 10).map((b, i) => {
    const key = b.color ?? 0xcfe2ff;
    if (!mats.has(key)) mats.set(key, w.real ? softBeamMat(key, w.night ? 0.12 : 0.07, 0) : new THREE.MeshBasicMaterial({ color: new THREE.Color(key), transparent: true, opacity: w.night ? 0.075 : 0.045, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    const piv = new THREE.Group(); piv.position.set(b.x, b.y, b.z); piv.rotation.order = "YXZ";
    const m = new THREE.Mesh(geo, mats.get(key)); m.scale.set(1, b.len || 110, 1); m.userData.lod = false; m.renderOrder = 7;
    piv.add(m); piv.userData.toonDone = true; w.scene.add(piv);
    return { piv, yaw: ((b.yaw ?? i * 70) * Math.PI) / 180, ph: i * 1.7, per: 12 + (i % 4) * 2.5, tilt: 0.5 + (i % 3) * 0.12 };
  });
  w.disposables.push(geo, ...mats.values());
  w.updaters.push((dt, t) => { for (const L of list) { L.piv.rotation.y = L.yaw + Math.sin((t / L.per) * Math.PI * 2 + L.ph) * 0.8; L.piv.rotation.x = L.tilt; } });
}

// ── 전황 구조물 빌더 ──
//  모든 빌더: (w, x, z, o, K, cx) — x,z 지면 위치, o 매개변수(ang 도, len·r·h 등), K 색 묶음, cx 변형 문맥(연기·탐조등 등록용)
//  ang 은 길이 방향(로컬 x 축)이 향하는 각도(도, y 축 회전)
const DEG = Math.PI / 180;
const S = (w, x, y, z, sx, sy, sz, c, o = {}) => w.box(x, y, z, sx, sy, sz, c, { tag: TAG, ...o });
const P = (w, x, y, z, sx, sy, sz, c, o = {}) => w.box(x, y, z, sx, sy, sz, c, { col: false, ...o });
const G = (w, x, y, z, sx, sy, sz, c, o = {}) => w.box(x, y, z, sx, sy, sz, c, { col: false, mat: "glow", ...o });
const _q = new THREE.Quaternion(), _Y = new THREE.Vector3(0, 1, 0);
const C0 = (w, x, y, z, sx, sy, sz, ang = 0) => w.col.addBox(new THREE.Vector3(x, y + sy / 2, z), new THREE.Vector3(sx / 2, sy / 2, sz / 2), _q.setFromAxisAngle(_Y, ang * DEG), TAG);   // 보이지 않는 충돌 상자
const loc = (x, z, ang, lx, lz) => { const a = ang * DEG, c = Math.cos(a), s = Math.sin(a); return [x + c * lx + s * lz, z - s * lx + c * lz]; };   // w.box 의 ry 와 같은 회전
const pick = (L, r) => L[Math.floor(r * L.length) % L.length];
let _hs = 1;
const hr = () => ((_hs = (Math.imul(_hs, 1664525) + 1013904223) >>> 0) / 4294967296);
export const seedHelpers = (s) => { _hs = (s >>> 0) || 1; };   // 빌더 안의 작은 흔들림(크기·기울기) 난수 — 변형마다 같은 씨앗

export const H = {
  // 콘크리트 방벽 + 모래주머니 줄 (높이 ~1.6m)
  barricade(w, x, z, o, K) {
    const len = o.len || 14, ang = o.ang || 0, n = Math.max(2, Math.round(len / 2.3));
    for (let i = 0; i < n; i++) {
      const t = (i - (n - 1) / 2) * 2.3, [px, pz] = loc(x, z, ang, t, 0), y = w.h(px, pz) - 0.2;
      S(w, px, y, pz, 2.1, 1.35, 0.9, K.conc, { ry: ang + (hr() - 0.5) * 8 });
      P(w, px, y + 1.35, pz, 2.1, 0.12, 0.92, i % 2 ? K.accent : K.conc, { ry: ang });
      const [bx, bz] = loc(x, z, ang, t, 1.3);
      P(w, bx, w.h(bx, bz) - 0.1, bz, 2.0, 0.55, 0.8, K.sand, { ry: ang });
    }
  },
  // 철조망 (말뚝 + 철선 두 줄, 낮은 충돌 띠 하나)
  barbed(w, x, z, o, K) {
    const len = o.len || 18, ang = o.ang || 0, n = Math.max(2, Math.round(len / 3));
    for (let i = 0; i <= n; i++) { const [px, pz] = loc(x, z, ang, -len / 2 + (i * len) / n, 0); P(w, px, w.h(px, pz) - 0.2, pz, 0.14, 1.6, 0.14, K.wood, { ry: ang + 10 }); }
    const y = w.h(x, z);
    for (const hh of [0.55, 1.15]) P(w, x, y + hh, z, len, 0.06, 0.06, 0x8a8a8a, { ry: ang, ao: false });
    for (let i = 0; i < n; i++) { const [px, pz] = loc(x, z, ang, -len / 2 + ((i + 0.5) * len) / n, 0); P(w, px, w.h(px, pz) + 0.85, pz, 2.6, 0.05, 0.05, 0x7a7a7a, { ry: ang, rz: 25, ao: false }); }
    C0(w, x, y - 0.2, z, len, 1.5, 0.4, ang);
  },
  // 방공 진지: 모래주머니 고리 + 쌍열 대공포 + 붉은 표시등
  flak(w, x, z, o, K) {
    const y = w.h(x, z) - 0.2, R = o.r || 4.6, ang = o.ang || hr() * 360;
    for (let i = 0; i < 10; i++) { if (i === 2) continue; const a = (i / 10) * 360, [px, pz] = loc(x, z, a, R, 0); S(w, px, w.h(px, pz) - 0.2, pz, 1.0, 1.2, 2.8, K.sand, { ry: a }); }
    w.cyl(x, y, z, 1.3, 1.3, K.metal, { tag: TAG });
    P(w, x, y + 1.3, z, 1.8, 1.0, 2.2, K.olive, { ry: ang });
    for (const s of [-0.45, 0.45]) { const [bx, bz] = loc(x, z, ang, s, -1.2); P(w, bx, y + 2.6, bz, 0.18, 0.18, 4.2, K.metal, { ry: ang, rx: -42 }); }
    G(w, x, y + 2.4, z, 0.35, 0.35, 0.35, K.enemyGlow);
  },
  // 감시탑: 다리 넷 · 발판 · 지붕 · 등. o.light 면 탐조등
  tower(w, x, z, o, K, cx) {
    const y = w.h(x, z) - 0.3, h = o.h || 11, ang = o.ang || 0;
    for (const [dx, dz] of [[-1.8, -1.8], [1.8, -1.8], [-1.8, 1.8], [1.8, 1.8]]) { const [px, pz] = loc(x, z, ang, dx, dz); S(w, px, y, pz, 0.4, h + 0.3, 0.4, K.metal, { ry: ang }); }
    P(w, x, y + h * 0.5, z, 3.8, 0.18, 0.18, K.metal, { ry: ang, ao: false }); P(w, x, y + h * 0.5, z, 0.18, 0.18, 3.8, K.metal, { ry: ang, ao: false });
    S(w, x, y + h, z, 4.8, 0.4, 4.8, K.wall, { ry: ang });
    for (const s of [-1, 1]) { P(w, x + s * 2.3 * Math.cos(ang * DEG), y + h + 0.4, z - s * 2.3 * Math.sin(ang * DEG), 0.12, 1.0, 4.8, K.metal, { ry: ang }); }
    for (const [dx, dz] of [[-2.2, -2.2], [2.2, -2.2], [-2.2, 2.2], [2.2, 2.2]]) { const [px, pz] = loc(x, z, ang, dx, dz); P(w, px, y + h + 0.4, pz, 0.16, 2.4, 0.16, K.metal); }
    P(w, x, y + h + 2.8, z, 5.4, 0.3, 5.4, K.wallTop, { ry: ang });
    G(w, x, y + h + 1.2, z, 0.6, 0.5, 0.6, o.lampCol ?? K.enemyGlow);
    if (o.light !== false && cx) cx.beams.push({ x, y: y + h + 1.6, z, color: o.beamCol ?? K.beam, yaw: o.yaw ?? hr() * 360 });
  },
  // 성벽 한 줄: a→b, 높이 h, 위에 총안. o.gapAt: [t0,t1] (0~1) 구간은 비운다
  wall(w, ax, az, o, K) {
    const bx = o.b[0], bz = o.b[1], h = o.h || 7, th = o.t || 2.4, L = Math.hypot(bx - ax, bz - az), ang = Math.atan2(-(bz - az), bx - ax) / DEG;
    const n = Math.max(1, Math.ceil(L / 12)), seg = L / n;
    for (let i = 0; i < n; i++) {
      const t0 = i / n, t1 = (i + 1) / n;
      if (o.gaps && o.gaps.some(([g0, g1]) => t1 > g0 && t0 < g1)) continue;
      const tm = (t0 + t1) / 2, x = ax + (bx - ax) * tm, z = az + (bz - az) * tm;
      let y = Infinity; for (const k of [t0, tm, t1]) y = Math.min(y, w.h(ax + (bx - ax) * k, az + (bz - az) * k));
      S(w, x, y - 2, z, seg + 0.05, h + 2, th, K.wall, { ry: ang, mat: "std:concrete", tile: 6 });
      for (let c = 0; c < 3; c++) { const [px, pz] = loc(x, z, ang, (c - 1) * seg / 3, 0); P(w, px, y + h, pz, seg / 3 * 0.55, 1.2, th + 0.2, K.wallTop, { ry: ang }); }
      if (i % 2 === 0) { const [px, pz] = loc(x, z, ang, -seg / 2, 0); S(w, px, y - 2, pz, 3.2, h + 3.4, th + 1.4, K.wallTop, { ry: ang }); }
      if (o.glow !== false) G(w, x, y + h - 1.6, z, seg * 0.8, 0.22, th + 0.06, K.enemyGlow, { ry: ang });
    }
  },
  // 작은 토치카(벙커): 낮은 콘크리트 덩어리 + 사격구
  bunker(w, x, z, o, K) {
    const y = w.h(x, z) - 0.4, ang = o.ang || 0;
    S(w, x, y, z, 7, 2.8, 5, K.conc, { ry: ang, mat: "std:concrete", tile: 5 });
    P(w, x, y + 2.8, z, 7.4, 0.4, 5.4, K.wallTop, { ry: ang });
    const [sx, sz] = loc(x, z, ang, 0, 2.52); P(w, sx, y + 1.5, sz, 4, 0.4, 0.1, 0x101010, { ry: ang });
    G(w, x, y + 3.25, z, 0.3, 0.3, 0.3, K.enemyGlow);
  },
  // 적 깃발: 장대 + 세로 깃발 + 빛나는 문장
  banner(w, x, z, o, K) {
    const y = w.h(x, z) - 0.3, h = o.h || 12, ang = o.ang || 0;
    S(w, x, y, z, 0.35, h, 0.35, K.metal);
    const [fx, fz] = loc(x, z, ang, 1.7, 0);
    P(w, fx, y + h - 6.6, fz, 3.0, 6.2, 0.08, K.enemy, { ry: ang, ao: false });
    const [ex, ez] = loc(x, z, ang, 1.7, 0.08);
    G(w, ex, y + h - 4.2, ez, 1.1, 1.1, 0.06, K.emblem, { ry: ang, rz: 45 });
    P(w, x, y + h, z, 3.6, 0.2, 0.2, K.metal, { ry: ang });
  },
  // 바닥이나 벽에 박는 큰 적 문장 (마름모 테두리 + 가운데 막대). o.y 높이(지면 기준), o.up 이면 세워서
  emblem(w, x, z, o, K) {
    const s = o.s || 8, ang = o.ang || 0, y = w.h(x, z) + (o.y ?? 0.08), up = !!o.up;
    for (let i = 0; i < 4; i++) {
      const a = 45 + i * 90, r = s * 0.35, dx = Math.cos(a * DEG) * r, dy = Math.sin(a * DEG) * r;
      if (up) { const [px, pz] = loc(x, z, ang, dx, 0); G(w, px, y + s * 0.5 + dy - 0.2, pz, s * 0.72, 0.4, 0.12, K.emblem, { ry: ang, rz: a + 90 }); }
      else { const [px, pz] = loc(x, z, ang, dx, dy); G(w, px, y, pz, s * 0.72, 0.06, 0.4, K.emblem, { ry: ang + a + 90 }); }
    }
    if (up) G(w, x, y + s * 0.3, z, 0.5, s * 0.4, 0.14, K.emblem, { ry: ang }); else G(w, x, y, z, s * 0.4, 0.06, 0.5, K.emblem, { ry: ang });
  },
  // 잔해 더미: 기울어진 콘크리트 덩이 n 개 (큰 것만 충돌)
  rubble(w, x, z, o, K) {
    const r = o.r || 8, n = o.n || 10;
    for (let i = 0; i < n; i++) {
      const a = hr() * 360, d = Math.sqrt(hr()) * r, [px, pz] = loc(x, z, a, d, 0), s = 0.8 + hr() * (o.big || 3.2) * (1 - d / r * 0.5);
      const big = s > 2.4;
      w.box(px, w.h(px, pz) - s * 0.25, pz, s * (0.8 + hr() * 0.8), s * 0.6, s * (0.6 + hr() * 0.7), pick(o.cols || K.rubble, hr()), { tag: TAG, col: big, ry: hr() * 180, rx: (hr() - 0.5) * 40, rz: (hr() - 0.5) * 40 });
      if (hr() < 0.25) P(w, px, w.h(px, pz) + s * 0.2, pz, 0.12, 0.12, s * 2.2, 0x5a5a5a, { ry: hr() * 180, rx: (hr() - 0.5) * 50, ao: false });   // 철근
    }
  },
  // 폭탄 구덩이: 그을린 원판 + 둘레 흙덩이 (평평한 곳에만 — 배치기가 경사를 거른다)
  crater(w, x, z, o, K) {
    const r = o.r || 6, y = w.h(x, z);
    w.cyl(x, y - 0.02, z, r, 0.1, K.burnt, { col: false, ao: false });
    w.cyl(x, y - 0.01, z, r * 0.55, 0.13, 0x161412, { col: false, ao: false });
    const n = Math.round(6 + r);
    for (let i = 0; i < n; i++) { const a = (i / n) * 360 + hr() * 20, [px, pz] = loc(x, z, a, r * (0.95 + hr() * 0.2), 0); P(w, px, w.h(px, pz) - 0.3, pz, 1.2 + hr() * 1.4, 0.7 + hr() * 0.5, 1.0 + hr(), pick(K.rubble, hr()), { ry: a, rz: 15 }); }
  },
  // 전차·차량 잔해: 기울어진 차체 + 포탑 + 궤도. o.fire 면 작은 불과 연기
  wreck(w, x, z, o, K, cx) {
    const ang = o.ang ?? hr() * 360, y = w.h(x, z) - 0.3, tilt = (hr() - 0.5) * 14;
    S(w, x, y, z, 6.2, 1.7, 3.4, K.wreck, { ry: ang, rz: tilt, mat: "metal" });
    for (const s of [-1, 1]) { const [px, pz] = loc(x, z, ang, 0, s * 1.85); P(w, px, y - 0.1, pz, 6.6, 1.0, 0.7, K.burnt, { ry: ang, rz: tilt }); }
    const ta = ang + 20 + hr() * 50, [tx, tz] = loc(x, z, ang, -0.4, 0.3);
    P(w, tx, y + 1.6, tz, 3.0, 1.0, 2.4, K.burnt, { ry: ta, rz: tilt + 8 });
    const [gx, gz] = loc(tx, tz, ta, 2.6, 0); P(w, gx, y + 2.0, gz, 3.6, 0.25, 0.25, K.burnt, { ry: ta, rz: -12 + tilt });
    if (o.fire !== false) { G(w, x, y + 1.8, z, 1.2, 0.5, 0.9, K.fire, { ry: ang }); if (cx) cx.smoke.push({ x, y: y + 2, z, h: 30 + hr() * 16, r: 3.5 }); }
  },
  // 무너진 다리·고가 조각: 기울어진 큰 판 (끝을 땅에 묻는다)
  slab(w, x, z, o, K) {
    const y = (o.y ?? w.h(x, z)) - 0.5;
    S(w, x, y, z, o.len || 18, o.th || 1.6, o.wid || 9, o.c ?? K.conc, { ry: o.ang || 0, rz: o.tilt ?? 14, mat: "std:concrete", tile: 6 });
    if (o.rebar !== false) for (let i = 0; i < 5; i++) P(w, x + (hr() - 0.5) * 6, y + 1.5, z + (hr() - 0.5) * 6, 0.12, 0.12, 4, 0x5a5a5a, { ry: hr() * 180, rx: (hr() - 0.5) * 70, ao: false });
  },
  // 불: 숯 더미 + 빛나는 불꽃 원뿔(움직이지 않음) + 바닥 불빛 + 느린 연기
  fire(w, x, z, o, K, cx) {
    const s = o.s || 1, y = w.h(x, z);
    for (let i = 0; i < 3; i++) P(w, x + (hr() - 0.5) * 2 * s, y - 0.2, z + (hr() - 0.5) * 2 * s, 1.6 * s, 0.6 * s, 1.2 * s, K.burnt, { ry: hr() * 180 });
    w.cone(x, y + 0.2, z, 1.3 * s, 2.6 * s, K.fire, { mat: "glow", col: false });
    w.cone(x + 0.6 * s, y + 0.2, z - 0.4 * s, 0.8 * s, 1.8 * s, K.fire2, { mat: "glow", col: false });
    w.pool(x, y + 0.02, z, 7 * s, K.fire, 0.45);
    if (cx && o.smoke !== false) cx.smoke.push({ x, y: y + 2.5 * s, z, h: (o.h || 45) * (0.8 + hr() * 0.4), r: 4.5 * s });
  },
  // 연기 기둥만 (o.h 높이, o.r 굵기, o.dark 0~1)
  smoke(w, x, z, o, K, cx) { if (cx) cx.smoke.push({ x, y: (o.y ?? w.h(x, z)) + 1, z, h: o.h || 70, r: o.r || 6, dark: o.dark ?? 1 }); },
  // 지상 탐조등 받침 + 빛줄기
  searchlight(w, x, z, o, K, cx) {
    const y = w.h(x, z) - 0.2;
    S(w, x, y, z, 2.4, 1.4, 2.4, K.metal); P(w, x, y + 1.4, z, 1.4, 1.1, 1.4, K.wallTop); G(w, x, y + 2.3, z, 0.9, 0.4, 0.9, o.lampCol ?? 0xfff2d0);
    if (cx) cx.beams.push({ x, y: y + 2.6, z, color: o.beamCol ?? K.beam, yaw: o.yaw ?? hr() * 360, len: o.len });
  },
  // 물에 잠긴 땅: 반투명 수면 판 (충돌 없음). o.sx, o.sz 크기, o.y 절대 높이(없으면 지면 + 0.14 — 물웅덩이)
  flood(w, x, z, o, K) { P(w, x, (o.y ?? w.h(x, z) + 0.14) - 0.2, z, o.sx || 40, 0.2, o.sz || 40, o.c ?? K.water, { mat: "glass", ry: o.ang || 0, ao: false }); },
  // 얼음판 + 얼음 조각
  ice(w, x, z, o, K) {
    const r = o.r || 14, y = w.h(x, z);
    for (let i = 0; i < 5; i++) { const a = hr() * 360, d = hr() * r * 0.5, [px, pz] = loc(x, z, a, d, 0); P(w, px, w.h(px, pz) - 0.05, pz, r * (0.6 + hr() * 0.5), 0.22, r * (0.5 + hr() * 0.5), K.ice, { ry: hr() * 180, mat: "paint", ao: false }); }
    for (let i = 0; i < 6; i++) { const a = hr() * 360, d = r * (0.4 + hr() * 0.5), [px, pz] = loc(x, z, a, d, 0), s = 0.8 + hr() * 1.6; P(w, px, w.h(px, pz) - 0.2, pz, s, s * 1.4, s * 0.8, mixC(K.ice, 0xffffff, 0.3), { ry: hr() * 180, rx: (hr() - 0.5) * 30, mat: "paint" }); }
    void y;
  },
  // 컨테이너·보급 상자 더미 (적 보급소)
  depot(w, x, z, o, K) {
    const ang = o.ang || 0;
    for (let i = 0; i < (o.n || 5); i++) { const [px, pz] = loc(x, z, ang, (i % 3) * 2.6 - 2.6, Math.floor(i / 3) * 2.4), y = w.h(px, pz) - 0.1; S(w, px, y, pz, 2.2, 1.6, 2.0, i % 2 ? K.olive : K.metal, { ry: ang + (hr() - 0.5) * 10 }); }
    G(w, x, w.h(x, z) + 2.0, z, 0.25, 0.25, 0.25, K.accent);
  },
  // 대전차 장애물(체코 고슴도치) 줄
  hedgehogs(w, x, z, o, K) {
    const len = o.len || 16, ang = o.ang || 0, n = Math.max(2, Math.round(len / 3.2));
    for (let i = 0; i < n; i++) { const [px, pz] = loc(x, z, ang, -len / 2 + (i + 0.5) * len / n, (hr() - 0.5) * 1.2), y = w.h(px, pz) - 0.2; for (const r of [0, 60, 120]) P(w, px, y, pz, 0.25, 2.2, 0.25, K.metal, { ry: ang + r, rx: 50 }); C0(w, px, y, pz, 1.6, 1.4, 1.6); }
  },
};
// 빌더가 차지하는 대략의 반경(m) — 배치기가 막힘·겹침을 볼 때 쓴다
export const RADIUS = { barricade: 7.5, barbed: 9.5, flak: 6, tower: 4.5, wall: 0, bunker: 5, banner: 3, emblem: 6, rubble: 8, crater: 7, wreck: 5, slab: 10, fire: 4, smoke: 3, searchlight: 2.5, flood: 0, ice: 12, depot: 5, hedgehogs: 9 };
