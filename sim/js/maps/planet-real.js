// 하늘 모듈 공용 반실사 조각('높음' 품질 · world.real 일 때만 쓴다) — 행성·위성이 툰 밴드 대신 부드러운 명암경계선(터미네이터)과
// 대기 산란 테를 갖게 한다. 시간에 따라 변하는 값은 없다(깜박임 없음).
import * as THREE from "../../vendor/three.module.min.js";

// 해를 받는 정도(l = dot(법선, 해 방향)) → 밝기. 경계가 넓고 부드럽다. 밤 쪽엔 아주 약한 주변광
export const SOFT_BAND = `float band(float l){ float t = smoothstep(-0.16, 0.6, l); return 0.05 + 0.95 * (t * 0.6 + t * t * 0.4); }`;

// 터미네이터 둘레의 따뜻한 산란색(대기가 있는 천체의 해 지는 경계)과 가장자리 어두워짐(림 다크닝)
//  l: 해 받는 정도 · nv: dot(법선, 시선) · tint: 산란색
export const PLANET_GLSL = `
  vec3 terminator(float l, vec3 tint){ return tint * smoothstep(-0.25, 0.0, l) * smoothstep(0.42, 0.04, l); }
  float limbDark(float nv, float k){ return mix(1.0 - k, 1.0, pow(clamp(nv, 0.0, 1.0), 0.45)); }
  // 대기 테: 시선과 비스듬할수록 짙고, 해 쪽에서 더 밝다 (레일리 산란 느낌의 푸른/호박 빛)
  vec3 atmoRim(float nv, float l, vec3 col, float pw){ float f = pow(1.0 - clamp(nv, 0.0, 1.0), pw); return col * f * smoothstep(-0.35, 0.5, l); }
`;

// 부드러운 둥근 점 텍스처(별·먼 빛): 사각형 점 대신 가장자리가 스러지는 원
let _dot = null;
export function dotTexture() {
  if (_dot) return _dot;
  const S = 32, cv = document.createElement("canvas"); cv.width = cv.height = S;
  const g = cv.getContext("2d"), gr = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.25, "rgba(255,255,255,0.7)"); gr.addColorStop(0.6, "rgba(255,255,255,0.14)"); gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr; g.fillRect(0, 0, S, S);
  _dot = new THREE.CanvasTexture(cv); _dot.colorSpace = THREE.SRGBColorSpace;
  return _dot;
}

// 대기 광환(가산, 안쪽 면): 행성보다 조금 큰 구 껍질의 가장자리에서 바깥으로 부드럽게 스러지는 빛. 한 단 고리 없이 연속적인 감쇠
export function glowShell(R, Rs, color, strength, sun) {
  const edge = Math.sqrt(1 - (R / Rs) * (R / Rs));
  return new THREE.ShaderMaterial({
    uniforms: { sunDir: { value: sun }, col: { value: new THREE.Color(color) }, edge: { value: edge }, k: { value: strength } },
    side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    vertexShader: "varying vec3 vN; varying vec3 vW; void main(){ vN = normalize(mat3(modelMatrix) * normal); vec4 wp = modelMatrix * vec4(position, 1.0); vW = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }",
    fragmentShader: `varying vec3 vN; varying vec3 vW; uniform vec3 sunDir, col; uniform float edge, k;
      void main(){
        vec3 n = normalize(vN), v = normalize(cameraPosition - vW);
        float t = clamp(-dot(n, v) / edge, 0.0, 1.0);
        float f = pow(smoothstep(0.0, 1.0, t), 1.6) * exp(-(1.0 - t) * 1.2);
        float lit = smoothstep(-0.4, 0.4, dot(n, sunDir));
        gl_FragColor = vec4(col * f * (0.12 + lit) * k, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

// ── 납작한 구름 덩어리(정점 색 · 아이코구 합친 메시)용 부드러운 재질 ──
// MeshBasic 단색 반투명 덩어리 대신: 가장자리(시선과 비스듬한 면)로 갈수록 투명해지고, 잡음으로 윤곽이 풀리며, 아래쪽은 불빛(under)을 받아 밝다.
// 안개 연동. 시간에 따라 변하는 값 없음. opacity: 가운데 불투명도 · under: 아래에서 받는 빛(색) · k: 빛 세기
export function softCloudMat(opacity = 0.8, under = 0x000000, k = 0.5) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: true, vertexColors: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { op: { value: opacity }, under: { value: new THREE.Color(under) }, uk: { value: k } }]),
    vertexShader: `varying vec3 vN; varying vec3 vW; varying vec3 vC; varying vec3 vL;
      #include <fog_pars_vertex>
      void main(){ vC = color; vL = position; vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz;
        vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `varying vec3 vN; varying vec3 vW; varying vec3 vC; varying vec3 vL; uniform float op, uk; uniform vec3 under;
      #include <fog_pars_fragment>
      float hh(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      float nn(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(hh(i), hh(i + vec3(1,0,0)), f.x), mix(hh(i + vec3(0,1,0)), hh(i + vec3(1,1,0)), f.x), f.y),
                   mix(mix(hh(i + vec3(0,0,1)), hh(i + vec3(1,0,1)), f.x), mix(hh(i + vec3(0,1,1)), hh(i + vec3(1,1,1)), f.x), f.y), f.z); }
      void main(){
        vec3 n = normalize(vN), v = normalize(cameraPosition - vW);
        float nv = abs(dot(n, v));
        float cn = nn(vL * 0.045) * 0.6 + nn(vL * 0.13 + 4.0) * 0.4;
        float a = pow(nv, 1.25) * (0.35 + 0.9 * cn);
        a = smoothstep(0.08, 0.7, a) * op;
        float dn = smoothstep(0.7, -0.5, n.y);     // 아래를 향한 면이 아래 불빛을 받는다
        vec3 c = vC * (0.8 + 0.4 * cn) + under * uk * dn * (0.5 + 0.5 * cn);
        gl_FragColor = vec4(c, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
}

// ── 빛줄기 원뿔(탐조등·빛기둥)용 부드러운 재질 ──
// 속이 빈 원뿔의 옆면을 시선과 수직인 가장자리에서 0, 가운데 쪽이 가장 짙게 — 모서리가 또렷한 원뿔 대신 안개 속 빛줄기. 길이 방향으로도 스러진다
// 원뿔 지오메트리는 translate(0,-0.5,0) 로 위쪽 꼭지(y=0)에서 아래(y=-1)로 퍼진다고 가정(uv.y: 0 아래 ~ 1 위)
export function softBeamMat(color, opacity = 0.1, along = 1.0) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
    uniforms: { col: { value: new THREE.Color(color) }, op: { value: opacity }, al: { value: along } },
    vertexShader: "varying vec3 vN; varying vec3 vW; varying float vY; void main(){ vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vY = position.y; gl_Position = projectionMatrix * viewMatrix * w; }",
    fragmentShader: `varying vec3 vN; varying vec3 vW; varying float vY; uniform vec3 col; uniform float op, al;
      void main(){
        vec3 n = normalize(vN), v = normalize(cameraPosition - vW);
        float e = pow(abs(dot(n, v)), 1.4);                       // 가장자리 0 → 가운데 1
        float f = mix(1.0, smoothstep(-1.0, -0.05, vY) * 0.85 + 0.15, al);
        gl_FragColor = vec4(col * e * f * op * 2.2, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

// 사각형 점(PointsMaterial) → 부드러운 둥근 점. 같은 재질에 알파 텍스처만 얹는다(드로우 콜·점 수 변화 없음)
export function roundPoints(mat) {
  mat.map = dotTexture(); mat.alphaTest = 0.02; mat.transparent = true; mat.needsUpdate = true;
  return mat;
}

// ── 반실사 행성 재질 공장 (aildune·orbit 의 하늘) ──
const NOISE3 = `
  float h3(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float n3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
  float fb3(vec3 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++){ s += a * n3(p); p = p * 2.03 + 1.7; a *= 0.5; } return s; }`;
const TAIL = "#include <tonemapping_fragment>\n  #include <colorspace_fragment>";
const VERT = `varying vec3 vN; varying vec3 vW; varying vec3 vL;
  void main(){ vL = position; vN = normalize(mat3(modelMatrix) * normal); vec4 wp = modelMatrix * vec4(position, 1.0); vW = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }`;
const v3 = (a) => `vec3(${a.map((x) => (+x).toFixed(3)).join(", ")})`;

// 가스 행성. o.pal: 띠 색 5개([r,g,b]) · o.bands: 띠 수 · o.eyes: [{at:[x,y,z], sq:[1,2.3,1], r, c:[안,중,밖]}] · o.term: 명암경계 산란색 · o.atmo: 대기 테 색 · o.haze: [r,g,b,섞는 비율] · o.dim: 전체 밝기
export function gasGiantMat(sun, o) {
  const P = o.pal;
  const eyes = (o.eyes || []).map((e) => `{
          float e = length((q - normalize(${v3(e.at)})) * ${v3(e.sq || [1, 2.3, 1])});
          vec3 ey = mix(${v3(e.c[0])}, mix(${v3(e.c[1])}, ${v3(e.c[2])}, smoothstep(${(e.r * 0.45).toFixed(3)}, ${(e.r * 0.85).toFixed(3)}, e)), smoothstep(0.0, ${(e.r * 0.5).toFixed(3)}, e));
          c = mix(c, ey, 1.0 - smoothstep(${(e.r * 0.6).toFixed(3)}, ${e.r.toFixed(3)}, e));
        }`).join("\n");
  return new THREE.ShaderMaterial({
    uniforms: { sunDir: { value: sun }, t: { value: 0 } }, fog: false, vertexShader: VERT,
    fragmentShader: `varying vec3 vN; varying vec3 vW; varying vec3 vL; uniform vec3 sunDir; uniform float t;
      ${NOISE3} ${SOFT_BAND} ${PLANET_GLSL}
      vec3 pal(float m){ return m < 0.2 ? ${v3(P[0])} : m < 0.4 ? ${v3(P[1])} : m < 0.6 ? ${v3(P[2])} : m < 0.8 ? ${v3(P[3])} : ${v3(P[4])}; }
      void main(){
        vec3 n = normalize(vN), q = normalize(vL), v = normalize(cameraPosition - vW);
        float y = q.y + 0.07 * fb3(q * 3.4 + vec3(t * 0.002, 0.0, 0.0)) + 0.025 * sin(q.x * 9.0 + q.z * 7.0 + t * 0.01);
        float u = (y * 0.5 + 0.5) * ${(o.bands || 11).toFixed(1)} + fb3(q * 1.5) * 1.3 + 0.5 * fb3(q * vec3(5.0, 34.0, 5.0));
        float b = floor(u), f = fract(u);
        vec3 c = mix(pal(fract(b * 0.618)), pal(fract((b + 1.0) * 0.618)), smoothstep(0.1, 0.9, f));
        c *= 0.9 + 0.2 * fb3(q * vec3(9.0, 70.0, 9.0) + 3.0);
        ${eyes}
        float l = dot(n, sunDir), nv = max(dot(n, v), 0.0);
        vec3 col = c * band(l) * limbDark(nv, 0.4) + c * terminator(l, ${v3(o.term || [0.9, 0.4, 0.4])}) * 0.35;
        col += atmoRim(nv, l, ${v3(o.atmo || [0.8, 0.6, 0.5])}, 2.6) * 0.5;
        col = mix(col, ${v3(o.haze || [0.55, 0.45, 0.7]).replace(/, ([^,]*)\)$/, ")")}, ${((o.haze || [0, 0, 0, 0.12])[3] ?? 0.12).toFixed(3)}) * ${(o.dim ?? 1).toFixed(3)};
        gl_FragColor = vec4(col, 1.0);
        ${TAIL}
      }`,
  });
}

// 고리: o.r0·r1 안·바깥 반지름(행성 반지름 배수) · o.c0·c1 색 · o.gap 틈 위치(0..1) · o.a 불투명도 배율
export function ringMatReal(sun, center, R, o) {
  return new THREE.ShaderMaterial({
    uniforms: { sunDir: { value: sun }, ctr: { value: center }, R: { value: R } }, fog: false, side: THREE.DoubleSide, transparent: true, depthWrite: false, vertexShader: VERT,
    fragmentShader: `varying vec3 vN; varying vec3 vW; varying vec3 vL; uniform vec3 sunDir, ctr; uniform float R;
      float r1(float x){ float i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(fract(sin(i * 12.9898) * 43758.5453), fract(sin((i + 1.0) * 12.9898) * 43758.5453), f); }
      void main(){
        float r = length(vL.xy), t = (r - ${o.r0.toFixed(3)}) / ${(o.r1 - o.r0).toFixed(3)}, fw = fwidth(t);
        float k1 = 1.0 - smoothstep(0.15, 0.6, fw * 60.0), k2 = 1.0 - smoothstep(0.15, 0.6, fw * 190.0);
        float m = r1(t * 14.0) * 0.5 + r1(t * 60.0 + 3.0) * 0.3 * k1 + 0.15 * (1.0 - k1) + r1(t * 190.0 + 9.0) * 0.2 * k2 + 0.1 * (1.0 - k2);
        float g0 = ${o.gap.toFixed(3)}, gap = smoothstep(g0 - 0.015, g0, t) * (1.0 - smoothstep(g0 + 0.05, g0 + 0.07, t));
        float a = (0.2 + 0.7 * m) * smoothstep(0.0, 0.05, t) * (1.0 - smoothstep(0.93, 1.0, t)) * (1.0 - 0.9 * gap) * ${(o.a ?? 0.8).toFixed(3)};
        vec3 c = mix(${v3(o.c0)}, ${v3(o.c1)}, m);
        vec3 p = vW - ctr; float s = dot(p, sunDir);
        float sh = s < 0.0 ? mix(0.2, 1.0, smoothstep(R * 0.97, R * 1.07, length(p - sunDir * s))) : 1.0;
        gl_FragColor = vec4(c * sh, a);
        ${TAIL}
      }`,
  });
}

// 위성: 해 받는 면만 밝고 경계는 부드럽다, 크레이터(테두리 밝고 안쪽 어두움), 림 다크닝
export function moonMatReal(sun, c1, c2, o = {}) {
  return new THREE.ShaderMaterial({
    uniforms: { sunDir: { value: sun }, c1: { value: new THREE.Color(c1) }, c2: { value: new THREE.Color(c2) } }, fog: false, vertexShader: VERT,
    fragmentShader: `varying vec3 vN; varying vec3 vW; varying vec3 vL; uniform vec3 sunDir, c1, c2;
      ${NOISE3} ${SOFT_BAND} ${PLANET_GLSL}
      void main(){
        vec3 n = normalize(vN), q = normalize(vL), v = normalize(cameraPosition - vW);
        float s = fb3(q * ${(o.sea ?? 3.2).toFixed(2)} + 5.0), cr = n3(q * 14.0);
        vec3 c = mix(c1, c2, smoothstep(0.42, 0.6, s));
        c *= 1.0 - 0.22 * smoothstep(0.7, 0.85, cr) + 0.1 * smoothstep(0.62, 0.7, cr) * (1.0 - smoothstep(0.7, 0.78, cr));
        c *= 0.9 + 0.2 * fb3(q * 40.0);
        float l = dot(n, sunDir), nv = max(dot(n, v), 0.0);
        gl_FragColor = vec4(c * band(l) * limbDark(nv, 0.3) + c * 0.05, 1.0);
        ${TAIL}
      }`,
  });
}

// 반실사 지구: 바다 깊이가 연속으로 변하고(얕은 바다 → 짙은 바다), 대륙은 숲·사막·설원이 번지며, 구름은 가장자리가 풀린 얇은 층.
// 햇빛 반사(바다 하이라이트), 밤 쪽 도시 불빛, 푸른 대기 산란 테 + 명암경계의 붉은 띠
export function earthMatReal(sun, R) {
  return new THREE.ShaderMaterial({
    uniforms: { sunDir: { value: sun }, spin: { value: 0 }, R: { value: R } }, fog: false,
    vertexShader: VERT,
    fragmentShader: `varying vec3 vN; varying vec3 vW; varying vec3 vL; uniform vec3 sunDir; uniform float spin, R;
      ${NOISE3} ${SOFT_BAND} ${PLANET_GLSL}
      void main(){
        vec3 n = normalize(vN), q = normalize(vL), v = normalize(cameraPosition - vW);
        float lat = abs(q.y);
        float land = fb3(q * 4.3 + 4.0) + 0.07 * n3(q * 30.0) - lat * lat * 0.05;
        float shelf = smoothstep(0.38, 0.58, land);
        vec3 ocean = mix(vec3(0.02, 0.1, 0.32), vec3(0.06, 0.42, 0.62), shelf * shelf);
        float lm = smoothstep(0.55, 0.585, land);
        float dry = smoothstep(0.42, 0.62, fb3(q * 9.0 + 9.0)), rockK = smoothstep(0.55, 0.7, fb3(q * 16.0 + 2.0));
        vec3 ground = mix(vec3(0.16, 0.34, 0.15), vec3(0.62, 0.5, 0.32), dry);
        ground = mix(ground, vec3(0.34, 0.31, 0.27), rockK * smoothstep(0.6, 0.7, land));
        ground *= 0.85 + 0.3 * fb3(q * 50.0);
        vec3 c = mix(ocean, ground, lm);
        c = mix(c, vec3(0.88, 0.92, 0.96), smoothstep(0.84 + (land - 0.5) * 0.4, 0.92 + (land - 0.5) * 0.4, lat));
        float l = dot(n, sunDir), nv = max(dot(n, v), 0.0);
        // 바다 햇빛 반사(넓은 하이라이트)
        vec3 hv = normalize(sunDir + v);
        float spec = pow(max(dot(n, hv), 0.0), 60.0) * (1.0 - lm) * smoothstep(0.0, 0.3, l);
        // 구름: 천천히 도는 얇은 층 — 가장자리가 부드럽게 풀리고 짙은 곳은 하얗다
        float a = spin; mat2 rot = mat2(cos(a), -sin(a), sin(a), cos(a));
        vec3 cq = q; cq.xz = rot * cq.xz;
        float cl = fb3(cq * vec3(6.0, 10.0, 6.0) + vec3(11.0, 3.0, 5.0)) + 0.08 * sin(cq.y * 26.0 + fb3(cq * 5.0) * 6.0) + 0.1 * (fb3(cq * 22.0) - 0.5);
        float ck = smoothstep(0.5, 0.68, cl);
        vec3 cc = vec3(0.9, 0.93, 0.96);
        vec3 col = mix(c * band(l), cc * (0.1 + 0.9 * band(l)), ck * 0.9) + vec3(1.0, 0.95, 0.85) * spec * 0.5;
        // 명암경계의 붉은 산란과 밤 쪽 도시 불빛
        col += mix(c, cc, ck) * terminator(l, vec3(1.0, 0.45, 0.2)) * 0.25;
        float city = smoothstep(0.8, 0.9, n3(q * 90.0)) * smoothstep(0.55, 0.585, land) * (1.0 - ck) * smoothstep(0.0, -0.2, l);
        col += vec3(1.0, 0.72, 0.36) * city * 0.55;
        col *= limbDark(nv, 0.25);
        // 대기 산란 테(푸른 빛이 가장자리에서 짙다)
        col += atmoRim(nv, l, vec3(0.28, 0.55, 1.0), 3.0) * 0.9;
        col = mix(col, vec3(0.3, 0.55, 0.95) * (0.25 + 0.7 * smoothstep(-0.25, 0.4, l)), smoothstep(0.78, 0.99, 1.0 - nv) * 0.55);
        gl_FragColor = vec4(col, 1.0);
        ${TAIL}
      }`,
  });
}

