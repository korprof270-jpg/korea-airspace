// 환경 셰이더(만화풍): 뭉게구름·별·초승달이 있는 하늘, 반짝임과 물거품 선이 있는 수면, 지층 띠가 보이는 지형 재질, 높이 격자
import * as THREE from "../vendor/three.module.min.js";
import { texSet } from "./textures.js";
import { toonMat } from "./toon.js";
import { surfOf, surfaceExtend } from "./gfx.js";

const NOISE = `
float hash21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(hash21(i), hash21(i+vec2(1,0)), f.x), mix(hash21(i+vec2(0,1)), hash21(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float a = 0.5, s = 0.0; for(int i=0;i<5;i++){ s += a*vnoise(p); p = p*2.03 + vec2(17.0, 9.0); a *= 0.5; } return s; }
`;

// 하늘 돔(한 번만 구워 쓰므로 노이즈를 넉넉히 쓴다). e: 맵 env 설정
export function makeSky(e) {
  const sky = e.sky || {};
  const uniforms = {
    top: { value: new THREE.Color(sky.top ?? 0x2f6fd0) }, hor: { value: new THREE.Color(sky.horizon ?? 0xbfe0f7) }, bot: { value: new THREE.Color(sky.bottom ?? 0x9fb7c9) },
    sunDir: { value: new THREE.Vector3(...(e.sunDir || [0.45, 0.8, 0.35])).normalize() }, sunCol: { value: new THREE.Color(e.sunColor ?? 0xfff3d6) },
    sunSize: { value: e.night ? 0.99915 : 0.9983 }, sunPow: { value: e.sunDisc ?? (e.night ? 2.5 : 7) },
    cloud: { value: e.cloud ?? 0.5 }, cloudLit: { value: new THREE.Color(e.cloudLit ?? (e.night ? 0x5f6cc0 : 0xffffff)) }, cloudDark: { value: new THREE.Color(e.cloudDark ?? (e.night ? 0x272b62 : 0x8f9db3)) },
    night: { value: e.stars ? 1 : 0 }, moon: { value: e.night ? 1 : 0 }, glow: { value: new THREE.Color(e.horizonGlow ?? 0x000000) },
  };
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms,
    vertexShader: "varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: e.realSky ? REAL_SKY : `varying vec3 vDir;
      uniform vec3 top, hor, bot, sunDir, sunCol, cloudLit, cloudDark, glow; uniform float sunSize, sunPow, cloud, night, moon;
      ${NOISE}
      vec2 hash22(vec2 p){ return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }
      // 둥근 뭉치: 가장 가까운 씨앗까지의 거리를 뒤집은 값
      float puff(vec2 p){ vec2 i = floor(p), f = fract(p); float d = 1.0;
        for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(float(x), float(y)); d = min(d, length(g + hash22(i + g) - f)); }
        return 1.0 - min(d, 1.0); }
      float cloudShape(vec2 uv){ return fbm(uv) * 0.72 + puff(uv * 2.6 + 3.0) * 0.3 + puff(uv * 5.9) * 0.08; }
      void main(){
        vec3 d = normalize(vDir); float h = d.y;
        // 그라디언트를 몇 단으로 살짝 끊어 포스터 같은 하늘을 만든다
        float t = pow(clamp(h, 0.0, 1.0), 0.5), tq = (floor(t * 6.0) + smoothstep(0.3, 0.7, fract(t * 6.0))) / 6.0;
        vec3 c = mix(hor, top, mix(t, tq, 0.6));
        c = mix(c, bot, smoothstep(0.0, -0.2, h));
        c += glow * exp(-abs(h) * 9.0);
        float s = max(dot(d, sunDir), 0.0);
        // 해·달 주변 후광: 부드러운 빛 + 두 겹 고리
        c += sunCol * (pow(s, 6.0) * 0.08 + 0.06 * smoothstep(0.958, 0.962, s) + 0.09 * smoothstep(0.988, 0.9905, s));
        if (night > 0.0 && h > 0.0) {
          vec2 g = d.xz / (h + 0.35) * 90.0; vec2 id = floor(g); float r = hash21(id);
          vec2 q = fract(g) - 0.5 - (vec2(hash21(id + 3.1), hash21(id + 7.7)) - 0.5) * 0.6;
          float st = step(0.955, r) * (1.0 - smoothstep(0.09, 0.13, length(q)));
          // 큰 별은 십자 모양으로 반짝인다
          st = max(st, step(0.992, r) * (1.0 - smoothstep(0.0, 0.04, min(abs(q.x), abs(q.y)))) * (1.0 - smoothstep(0.12, 0.4, length(q))));
          c += vec3(0.85, 0.92, 1.0) * st * (0.6 + 0.9 * hash21(id + 1.7)) * smoothstep(0.0, 0.25, h) * 1.5;
        }
        if (cloud > 0.0 && h > 0.005) {
          vec2 uv = d.xz / (h + 0.14) * 1.1;
          float n = cloudShape(uv), th = mix(0.86, 0.5, cloud);
          float m = smoothstep(th, th + 0.014, n) * smoothstep(0.005, 0.12, h);
          // 해 쪽 면이 밝다: 밝은 면·중간·그늘 3톤
          float k = (n - th) * 3.0 + (n - cloudShape(uv + sunDir.xz * 0.16)) * 2.6 + 0.45;
          vec3 cc = mix(cloudDark, cloudLit, smoothstep(0.3, 0.34, k) * 0.55 + smoothstep(0.62, 0.66, k) * 0.45);
          cc += sunCol * pow(s, 10.0) * 0.3;
          c = mix(c, cc, m * 0.96);
        }
        float disc = smoothstep(sunSize, sunSize + 0.00012, s);
        // 밤에는 초승달
        if (moon > 0.0) disc *= 1.0 - smoothstep(sunSize + 0.0002, sunSize + 0.00032, dot(d, normalize(sunDir + vec3(0.02, 0.012, 0.008))));
        c += sunCol * disc * sunPow;
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1900, 32, 20), mat);
  mesh.renderOrder = -10;
  mesh.frustumCulled = false;
  return mesh;
}

// 반실사 하늘(realfx.js 시범 맵 · 높음 품질): 끊김 없는 그라디언트, 지평선 쪽 대기·빛 공해, 부드럽게 번진 층운(뭉게구름 외곽 없음),
// 작고 희미한 별(반짝이는 십자 없음). 한 번만 구워 쓰는 정적인 하늘이라 시간에 따라 변하는 값이 없다
const REAL_SKY = `varying vec3 vDir;
  uniform vec3 top, hor, bot, sunDir, sunCol, cloudLit, cloudDark, glow; uniform float sunSize, sunPow, cloud, night, moon;
  ${NOISE}
  float wfbm(vec2 p){ vec2 q = vec2(fbm(p), fbm(p + vec2(5.2, 1.3))); return fbm(p + q * 1.6); }
  void main(){
    vec3 d = normalize(vDir); float h = d.y;
    float t = pow(clamp(h, 0.0, 1.0), 0.42);
    vec3 c = mix(hor, top, t);
    c = mix(c, bot, smoothstep(0.0, -0.15, h));
    c += glow * exp(-max(h, 0.0) * 7.0) * 0.9;                 // 지평선의 도시 빛·스모그
    float s = max(dot(d, sunDir), 0.0);
    c += sunCol * (pow(s, 8.0) * 0.12 + pow(s, 90.0) * 0.25) * (moon > 0.0 ? 0.35 : 1.0);
    float cov = 0.0;
    if (cloud > 0.0 && h > -0.02 && night > 0.0 || cloud > 0.0 && h > -0.02 && moon > 0.0) {
      vec2 uv = d.xz / (max(h, 0.0) + 0.1) * 0.55;
      float n = wfbm(uv) * 0.75 + fbm(uv * 3.1 + 7.0) * 0.25;
      float th = mix(0.72, 0.38, cloud);
      cov = smoothstep(th, th + 0.32, n) * smoothstep(-0.02, 0.18, h);
      // 밑면은 어둡고 도시 불빛(밤, 아래쪽일수록) 쪽이 밝다
      float lit = clamp((n - th) * 1.4 + 0.35, 0.0, 1.0);
      vec3 cc = mix(cloudDark, cloudLit, mix(lit * 0.6, 1.0, exp(-max(h, 0.0) * 4.0)));
      cc += sunCol * pow(s, 6.0) * 0.04;
      c = mix(c, cc, cov * 0.92);
    } else if (cloud > 0.0 && h > -0.02) {
      // 낮: 또렷한 뭉게구름(가장자리는 부드럽고 속은 짙다). 해 쪽으로 밀도가 줄어드는 면이 밝고(햇빛을 받는 윗면), 두꺼운 속·밑면은 푸른 회색.
      // 높은 하늘엔 옅은 새털구름 한 겹. 한 번 굽는 정적인 하늘
      vec2 uv = d.xz / (max(h, 0.0) + 0.12) * 0.62;
      float n = wfbm(uv) * 0.68 + fbm(uv * 3.4 + 7.0) * 0.24 + fbm(uv * 9.0 + 3.0) * 0.08;
      float th = mix(0.74, 0.42, cloud);
      float m = smoothstep(th, th + 0.12, n) * smoothstep(-0.02, 0.12, h);
      vec2 so = normalize(sunDir.xz + 1.0e-4) * 0.05;
      float n2 = wfbm(uv + so) * 0.68 + fbm((uv + so) * 3.4 + 7.0) * 0.24 + fbm((uv + so) * 9.0 + 3.0) * 0.08;
      float lit = clamp(0.62 + (n - n2) * 7.0 - smoothstep(th, th + 0.35, n) * 0.45, 0.0, 1.0);
      vec3 cc = mix(cloudDark, cloudLit, lit);
      cc += sunCol * pow(s, 5.0) * 0.35 * (1.0 - smoothstep(th, th + 0.25, n));     // 해 둘레 구름 가장자리의 은빛
      cc = mix(cc, hor, 1.0 - smoothstep(0.0, 0.25, h));                            // 먼 구름은 대기 속으로
      vec2 cu = d.xz / (max(h, 0.0) + 0.3) * vec2(2.4, 0.5);
      float ci = smoothstep(0.55, 0.85, fbm(cu + 11.0)) * smoothstep(0.1, 0.4, h) * 0.35;
      c = mix(c, mix(c, cloudLit, 0.8), ci * (1.0 - m));
      cov = m;
      c = mix(c, cc, m * 0.95);
    }
    if (night > 0.0 && h > 0.0) {
      vec2 g = d.xz / (h + 0.35) * 120.0; vec2 id = floor(g); float r = hash21(id);
      vec2 q = fract(g) - 0.5 - (vec2(hash21(id + 3.1), hash21(id + 7.7)) - 0.5) * 0.6;
      float st = step(0.975, r) * (1.0 - smoothstep(0.05, 0.12, length(q)));
      c += vec3(0.8, 0.86, 1.0) * st * (0.25 + 0.5 * hash21(id + 1.7)) * smoothstep(0.08, 0.4, h) * (1.0 - cov);
    }
    float disc = smoothstep(sunSize, sunSize + 0.00025, s) * (1.0 - cov * 0.85);
    // 달: 납작한 원판 대신 가장자리가 살짝 어둡고(둥근 느낌) 바다 무늬가 옅게 얼룩진 면
    if (moon > 0.0) disc *= ( 0.5 + 0.5 * smoothstep(sunSize, sunSize + 0.0006, s) ) * ( 0.62 + 0.38 * fbm(d.xy * 70.0 + d.z * 31.0) );
    c += sunCol * disc * sunPow * (moon > 0.0 ? 0.6 : 1.0);
    gl_FragColor = vec4(c, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

// 하늘을 큐브맵으로 한 번 구워 배경으로 쓴다 (매 프레임 구름 계산을 하지 않는다)
// mips: 밉맵을 만든다 (표면 반사용 작은 큐브맵 — 거칠기만큼 흐린 단계를 읽는다)
export function bakeSky(renderer, sky, size = 1024, mips = false) {
  const sc = new THREE.Scene();
  sc.add(sky);
  const cube = new THREE.WebGLCubeRenderTarget(size, mips ? { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter } : { type: THREE.HalfFloatType, generateMipmaps: false });
  const cam = new THREE.CubeCamera(1, 4000, cube);
  cam.update(renderer, sc);
  sc.remove(sky);
  return { cube };
}

// 만화풍 수면: 2단 색 + 수평선 쪽 하늘빛 띠, 움직이는 물결 선, 햇빛 반짝임, (지형이 있으면) 물가 거품 선
export function makeWater(size, y, e, color = 0x1f5f7a, real = false) {
  const sky = e.sky || {};
  // 색은 보통 반투명 섞기, 장면 버퍼 알파는 0 으로 적는다 → 후처리 화면 공간 반사가 수면에 물가·건물·불빛을 비춘다 (gfx.js · post.js)
  const mat = new THREE.ShaderMaterial({
    transparent: true, fog: true,
    blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.ZeroFactor,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      time: { value: 0 }, deep: { value: new THREE.Color(color) }, top: { value: new THREE.Color(sky.top ?? 0x2f6fd0) }, hor: { value: new THREE.Color(sky.horizon ?? 0xbfe0f7) },
      sunDir: { value: new THREE.Vector3(...(e.sunDir || [0.45, 0.8, 0.35])).normalize() }, sunCol: { value: new THREE.Color(e.sunColor ?? 0xfff3d6) },
      tShore: { value: null }, shore: { value: new THREE.Vector4(0, 1, 0, 0) }, lightK: { value: e.night ? 0.45 : 1 },
    }]),
    vertexShader: `varying vec3 vW;
      #include <fog_pars_vertex>
      void main(){
        vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz;
        vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: real ? REAL_WATER : `varying vec3 vW; uniform float time, lightK; uniform vec3 deep, top, hor, sunDir, sunCol; uniform sampler2D tShore; uniform vec4 shore;
      #include <fog_pars_fragment>
      ${NOISE}
      void main(){
        vec2 p = vW.xz;
        vec3 V = normalize(cameraPosition - vW);
        float n1 = vnoise(p * 0.21 + vec2(time * 0.3, time * 0.11)), n2 = vnoise(p * 0.47 - vec2(time * 0.21, -time * 0.33));
        float wv = n1 * 0.6 + n2 * 0.4;
        // 내려다볼수록 물빛, 수평선 쪽은 하늘빛: 프레넬을 두 단으로 끊는다
        float fr = 1.0 - max(V.y, 0.0); fr = fr * fr + (wv - 0.5) * 0.16;
        float sk = smoothstep(0.5, 0.53, fr) * 0.45 + smoothstep(0.8, 0.83, fr) * 0.4;
        vec3 c = mix(deep * (0.82 + 0.36 * smoothstep(0.5, 0.52, wv)), mix(hor, top, 0.35) * lightK, sk);
        float a = 0.88;
        // 물결 선: 두 노이즈가 같아지는 등고선. 선이 픽셀보다 가늘어지는 먼 곳에서는 사라진다
        float g = abs(n1 - n2), aa = fwidth(g) + 1.0e-4;
        float ln = (1.0 - smoothstep(0.016, 0.016 + aa * 1.5, g)) * clamp(0.02 / aa - 0.4, 0.0, 1.0);
        // 햇빛 반짝임: 반사 방향이 해와 맞는 띠 안에서만 점점이 빛난다
        vec3 R = vec3(-V.x, V.y, -V.z);
        float glint = smoothstep(0.93, 0.985, dot(R, sunDir)) * step(0.78, vnoise(p * 1.9 + vec2(time * 0.9, -time * 0.6)) + (wv - 0.5) * 0.5);
        float foam = 0.0;
        if (shore.w > 0.5) {
          // 물가: 얕은 곳은 밝은 물빛, 가장자리에는 거품 띠와 바깥으로 숨 쉬듯 움직이는 가는 고리
          float dep = shore.z - texture2D(tShore, (p + shore.x) * shore.y).r * 8.0 + (wv - 0.5) * 0.3;
          float sh = 1.0 - smoothstep(1.5, 1.62, dep);
          c = mix(c, c * 1.25 + vec3(0.03, 0.1, 0.09) * lightK, sh * 0.75);
          a = mix(a, 0.66, sh);
          float ring = dep - 0.95 - sin(time * 0.9) * 0.22;
          foam = max(1.0 - smoothstep(0.3, 0.36, dep), (1.0 - smoothstep(0.05, 0.1, abs(ring))) * 0.8);
        }
        c = mix(c, vec3(1.0, 1.0, 0.97) * lightK, max(foam, ln * 0.55));
        c += sunCol * glint * 1.3;
        gl_FragColor = vec4(c, max(a, max(foam, glint)));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  const g = new THREE.PlaneGeometry(size, size);
  g.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(g, mat);
  mesh.position.y = y;
  mesh.renderOrder = 3;
  return mesh;
}

// 반실사 수면('높음' 품질 · world.real): 잔물결 법선으로 프레넬을 구해 내려다보면 물빛, 비스듬히 보면 하늘빛(반사 방향의 하늘 그라디언트).
//  만화풍 물결 선·점점이 반짝이는 햇빛·숨 쉬는 거품 고리는 없다. 해 반사는 넓고 부드러운 띠 하나. 먼 곳은 법선을 눕혀 잔물결이 자글거리지 않게 한다.
//  물가(지형이 있을 때)는 얕은 물빛과 가만히 있는 옅은 거품 띠. 후처리의 화면 공간 반사는 그대로 받는다(장면 알파 0)
const REAL_WATER = `varying vec3 vW; uniform float time, lightK; uniform vec3 deep, top, hor, sunDir, sunCol; uniform sampler2D tShore; uniform vec4 shore;
  #include <fog_pars_fragment>
  ${NOISE}
  float wh(vec2 p){ return vnoise(p * 0.13 + vec2(time * 0.05, time * 0.021)) * 0.6 + vnoise(p * 0.31 - vec2(time * 0.036, -time * 0.052)) * 0.4; }
  void main(){
    vec2 p = vW.xz;
    vec3 Vv = cameraPosition - vW; float dist = length(Vv); vec3 V = Vv / max(dist, 1.0e-4);
    float h0 = wh(p), e = 0.5;
    vec2 gr = vec2(wh(p + vec2(e, 0.0)) - h0, wh(p + vec2(0.0, e)) - h0) / e;
    float nk = 1.6 * (1.0 - smoothstep(30.0, 240.0, dist));
    vec3 N = normalize(vec3(-gr.x * nk, 1.0, -gr.y * nk));
    float ndv = max(dot(N, V), 0.0);
    float fr = 0.03 + 0.97 * pow(1.0 - ndv, 5.0);
    vec3 R = reflect(-V, N); R.y = abs(R.y);
    vec3 skyc = mix(hor, top, pow(clamp(R.y, 0.0, 1.0), 0.45)) * lightK;
    vec3 c = mix(deep * (0.5 + 0.35 * ndv), skyc, fr);
    c += sunCol * lightK * (pow(max(dot(R, sunDir), 0.0), 48.0) * 0.22);
    float a = mix(0.84, 0.97, fr);
    if (shore.w > 0.5) {
      float dep = shore.z - texture2D(tShore, (p + shore.x) * shore.y).r * 8.0 + (h0 - 0.5) * 0.25;
      float sh = 1.0 - smoothstep(0.4, 2.4, dep);
      c = mix(c, c * 1.18 + vec3(0.03, 0.09, 0.08) * lightK, sh * 0.7);
      a = mix(a, 0.6, sh * 0.8);
      float foam = (1.0 - smoothstep(0.12, 0.42, dep)) * (0.45 + 0.35 * vnoise(p * 1.3));
      c = mix(c, vec3(0.9, 0.93, 0.92) * lightK, foam * 0.55);
      a = max(a, foam * 0.8);
    }
    gl_FragColor = vec4(c, a);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }`;

// 수면 셰이더에 지형 높이(수면 기준 -6..+2m 를 8비트로)를 넘겨 물가 거품을 그리게 한다
export function linkWaterShore(water, hf, waterY) {
  const n = hf.seg + 1, data = new Uint8Array(n * n);
  for (let i = 0; i < data.length; i++) data[i] = Math.max(0, Math.min(255, Math.round(((hf.data[i] - waterY + 6) / 8) * 255)));
  const tex = new THREE.DataTexture(data, n, n, THREE.RedFormat, THREE.UnsignedByteType);
  tex.magFilter = tex.minFilter = THREE.LinearFilter;
  tex.unpackAlignment = 1;
  tex.needsUpdate = true;
  const u = water.material.uniforms;
  u.tShore.value = tex;
  // uv = (p + half + step/2) / (step * n),  깊이 = 6 - r * 8
  u.shore.value.set(hf.half + hf.step / 2, 1 / (hf.step * n), 6, 1);
  return tex;
}

// 지형 재질: 경사에 따라 풀/흙 ↔ 암석을 또렷하게 나누고, 절벽은 옆면 투영으로 지층이 수평으로 이어지게 한다
export function makeTerrainMaterial(o = {}) {
  const rock = texSet("rock"), flat = texSet(o.flat || "grass");
  // 반실사 표면(gfx.js): 평지 텍스처의 성질에 바위 범프를 조금 더 — 매끈한 음영을 섞는다
  const sp = Object.assign(surfOf("std", o.flat || "grass"), { bump: 0.85, scale: 0.6 });
  // 반실사(o.real = 생물군계 이름): 매끈한 음영 + 생물군계별 평지 묘사(모래 물결·고운 눈·풀 얼룩), 절벽은 얇은 지층과 세로 균열
  const real = o.real || "", RB = real === "desert" ? "sand" : real === "snow" ? "snow" : real === "space" ? "dust" : real === "volcanic" || real === "indoor" ? "rock" : real === "alien" ? "alien" : "grass";
  if (real) Object.assign(sp, { soft: 1, real: 1 }, RB === "snow" ? { bump: 0.22, tone: 0.05, sheen: 0.1, rough: 0.9, dry: 1 } : RB === "sand" ? { bump: 0.45, tone: 0.09, sheen: 0.03, dry: 1 } : RB === "dust" ? { bump: 0.7, tone: 0.1, dry: 1 } : null);
  const lo = o.rockLo ?? 0.22, hi = o.rockHi ?? 0.42, mid = (lo + hi) / 2;
  const key = ["terrain", o.flat || "grass", o.flatTint || "", o.rockTint || "", lo, hi, real].join("|");
  return toonMat({
    vertexColors: true, key: key + "|surf", soft: sp.soft, sheen: sp.sheen, spec: sp.sheen > 0.05 ? 0.12 : 0, shine: 14,
    extend(sh) {
      sh.uniforms.tRock = { value: rock.map }; sh.uniforms.tFlat = { value: flat.map };
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vWPos; varying vec3 vWNrm;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvWPos = (modelMatrix * vec4(position, 1.0)).xyz; vWNrm = normalize(mat3(modelMatrix) * normal);");
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vWPos; varying vec3 vWNrm; uniform sampler2D tRock, tFlat;\nfloat thash(float n){ return fract(sin(n * 12.9898) * 43758.5453); }")
        .replace("#include <map_fragment>", real ? `
          vec3 wn = normalize(vWNrm);
          vec2 bw = pow(abs(wn.xz), vec2(4.0)) + 1.0e-4; bw /= (bw.x + bw.y);
          vec3 rk = texture2D(tRock, vWPos.zy * 0.055).rgb * bw.x + texture2D(tRock, vWPos.xy * 0.055).rgb * bw.y;
          vec2 fuv = vWPos.xz * 0.16;
          vec3 fl = texture2D(tFlat, fuv).rgb;
          float rd = length(vViewPosition), nearK = 1.0 - smoothstep(70.0, 240.0, rd);
          vec4 nA = texture2D(tGfxNoise, vWPos.xz * 0.0043), nB = texture2D(tGfxNoise, vWPos.xz * 0.023 + 0.31);
          // 지층: 두께가 제각각인 넓은 띠(경계는 부드럽게 번진다) + 가까이서만 보이는 얇은 켜. 큰 잡티로 띠가 물결친다
          float sy = vWPos.y * 0.085 + ( nA.b - 0.5 ) * 2.4 + sin(vWPos.x * 0.013 + vWPos.z * 0.011) * 0.55, sb = floor(sy);
          float st = mix(thash(sb - 1.0), thash(sb), smoothstep(0.0, 0.4, sy - sb));
          float sy2 = vWPos.y * 0.7 + ( nB.g - 0.5 ) * 1.6, sb2 = floor(sy2);
          float st2 = mix(thash(sb2 + 31.0), thash(sb2 + 32.0), smoothstep(0.0, 0.5, sy2 - sb2));
          rk *= 0.8 + st * 0.3 + ( st2 - 0.5 ) * 0.16 * nearK;
          // 세로 균열·물길 자국: 옆면 투영을 세로로 늘인 잡티의 골(넓고 부드러운 어두운 띠 — 가는 선이 아니라서 먼 곳에서 자글거리지 않는다)
          vec2 cs = vec2(0.075, 0.017);
          float cn = texture2D(tGfxNoise, vWPos.zy * cs).g * bw.x + texture2D(tGfxNoise, vWPos.xy * cs).g * bw.y;
          rk *= 1.0 - ( 1.0 - smoothstep(0.0, 0.1, abs(cn - 0.5)) ) * 0.24;
          ${RB === "alien" ? `
          // 외계 지면: 넓은 얼룩(보랏빛·청록 기운) + 갈라진 결정질 지각의 어두운 균열선(가까이서만 — 멀면 자글거리지 않게 사라진다), 균열 둘레는 살짝 밝게 말라 있다
          fl = mix(fl, texture2D(tFlat, fuv, 4.0).rgb, 0.5);
          fl *= 1.0 + ( nB.g - 0.5 ) * 0.36 + ( nA.b - 0.5 ) * 0.34;
          fl.r *= 1.0 + ( nA.g - 0.5 ) * 0.14; fl.b *= 1.0 + ( nB.b - 0.5 ) * 0.18;
          float vwd = fwidth( nB.g ) + 1.0e-4, brk = smoothstep( 0.42, 0.62, nA.g + ( nB.r - 0.5 ) * 0.5 );   // 균열이 닫힌 고리가 되지 않게 큰 잡티로 끊어 군데군데만 남긴다
          float vein = ( 1.0 - smoothstep( 0.0, 0.022 + vwd * 2.0, abs( nB.g - 0.5 ) ) ) * brk * nearK * ( 1.0 - smoothstep( 0.006, 0.03, vwd ) );
          float rim = ( 1.0 - smoothstep( 0.022, 0.07, abs( nB.g - 0.5 ) ) ) * brk * nearK;
          fl = fl * ( 1.0 - vein * 0.4 ) + fl * rim * 0.07;` : RB === "sand" ? `
          // 모래: 텍스처 잡티를 고르게 누르고 바람결 물결(파장 약 3m, 큰 잡티로 휘어진다). 줄이 픽셀에 가까워지면 사라진다
          fl = mix(fl, texture2D(tFlat, fuv, 6.0).rgb, 0.65);
          float rp = dot(vWPos.xz, vec2(0.83, 0.56)) * 2.0 + ( nB.g - 0.5 ) * 5.0 + ( nA.b - 0.5 ) * 7.0, rw = fwidth(rp);
          fl *= 1.0 + sin(rp) * ( 1.0 - smoothstep(0.5, 1.9, rw) ) * 0.06 + ( nA.g - 0.5 ) * 0.1;` : RB === "snow" ? `
          // 눈: 잔 무늬 없이 고운 면(반짝이 없음) — 큰 바람결 얼룩만 은은하게
          fl = mix(fl, texture2D(tFlat, fuv, 7.0).rgb, 0.88) * ( 0.965 + nB.b * 0.05 + ( nA.g - 0.5 ) * 0.04 );` : RB === "dust" ? `
          fl = mix(fl, texture2D(tFlat, fuv, 6.0).rgb, 0.5) * ( 0.95 + nB.g * 0.1 );` : RB === "rock" ? `
          fl *= 0.92 + nB.g * 0.16;` : `
          // 풀밭·흙: 큰 얼룩(짙은 곳·마른 곳)과 중간 얼룩으로 색을 흔든다
          fl *= 1.0 + ( nB.g - 0.5 ) * 0.22 + ( nA.b - 0.5 ) * 0.2;
          fl.r *= 1.0 + ( nB.b - 0.5 ) * 0.2; fl.b *= 1.0 - ( nA.g - 0.5 ) * 0.12;`}
          float tk = smoothstep(${(mid - 0.07).toFixed(3)}, ${(mid + 0.07).toFixed(3)}, 1.0 - wn.y + (rk.g - 0.75) * 0.14 + ( nB.g - 0.5 ) * 0.1);
          diffuseColor.rgb *= mix(fl * vec3(${o.flatTint || "1.0, 1.0, 1.0"}), rk * vec3(${o.rockTint || "1.0, 1.0, 1.0"}), tk);
        ` : `
          vec3 wn = normalize(vWNrm);
          vec2 bw = pow(abs(wn.xz), vec2(4.0)) + 1.0e-4; bw /= (bw.x + bw.y);
          vec3 rk = texture2D(tRock, vWPos.zy * 0.055).rgb * bw.x + texture2D(tRock, vWPos.xy * 0.055).rgb * bw.y;
          vec3 fl = texture2D(tFlat, vWPos.xz * 0.16).rgb;
          // 큰 지층 띠: 높이에 따라 3톤이 번갈아 나와 멀리서도 절벽의 결이 읽힌다
          float sy = vWPos.y * 0.085 + sin(vWPos.x * 0.013 + vWPos.z * 0.011) * 0.55, sb = floor(sy);
          float st = mix(floor(thash(sb - 1.0) * 3.0), floor(thash(sb) * 3.0), smoothstep(0.0, 0.07, sy - sb));
          rk *= 0.84 + st * 0.13;
          float tk = smoothstep(${(mid - 0.035).toFixed(3)}, ${(mid + 0.035).toFixed(3)}, 1.0 - wn.y + (rk.g - 0.75) * 0.14);
          diffuseColor.rgb *= mix(fl * vec3(${o.flatTint || "1.0, 1.0, 1.0"}), rk * vec3(${o.rockTint || "1.0, 1.0, 1.0"}), tk);
        `);
      // 반실사: 만화풍 원색(형광 초록·새파란 눈 그늘)을 뺀다 — 정점 색(맵이 칠한 큰 얼룩)이 곱해진 뒤에. 평지를 더 많이, 절벽은 조금만
      if (real) sh.fragmentShader = sh.fragmentShader.replace("#include <color_fragment>", `#include <color_fragment>
        diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15))), diffuseColor.rgb, mix(${RB === "grass" ? "0.66" : "0.84"}, 0.9, tk)) * mix(vec3(${RB === "grass" ? "0.98, 0.9, 0.9" : "1.0"}), vec3(1.0), tk);`);
      surfaceExtend(sh, sp, true);
    },
  });
}

// 지형 높이 격자: 메시와 충돌이 같은 값을 쓰도록 쌍선형 보간
export class HeightField {
  constructor(fn, half, seg) {
    this.half = half; this.seg = seg; this.step = (half * 2) / seg;
    const n = seg + 1, d = (this.data = new Float32Array(n * n));
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) d[j * n + i] = fn(-half + i * this.step, -half + j * this.step);
    this.fn = fn;
  }
  at(x, z) {
    const n = this.seg + 1, fx = (x + this.half) / this.step, fz = (z + this.half) / this.step;
    if (fx < 0 || fz < 0 || fx >= this.seg || fz >= this.seg) return this.fn(x, z);
    const i = fx | 0, j = fz | 0, tx = fx - i, tz = fz - j, d = this.data, k = j * n + i;
    // 삼각형 분할(PlaneGeometry 와 동일한 대각선)에 맞춘 보간
    const a = d[k], b = d[k + 1], c = d[k + n], e = d[k + n + 1];
    return tx + tz <= 1 ? a + (b - a) * tx + (c - a) * tz : e + (c - e) * (1 - tx) + (b - e) * (1 - tz);
  }
}
