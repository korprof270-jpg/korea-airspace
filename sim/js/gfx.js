// 중간 단계 그래픽(반실사풍) 공용 모듈: 월드 표면 재질의 세부 묘사·반사, 땅을 덮는 옅은 대기, 젖은 바닥 표시
//  · 툰 재질(toon.js toonMat)의 extend 훅으로 덧붙인다 — 툰 API 는 그대로 (드론·적·보스 재질은 건드리지 않는다)
//  · 표면 세부: 월드 좌표로 투영한 절차적 잡티(콘크리트 구멍·아스팔트 골재·판 얼룩)로 색을 흔들고, 같은 값의 기울기로 법선을 살짝 꺾는다(범프)
//  · 반사: 작게 구운 하늘 큐브맵(밉맵)을 거칠기만큼 흐리게 읽어 프레넬로 더한다. 젖은 바닥은 장면 버퍼 알파에 반사 세기를 적어
//    후처리(post.js)가 화면 공간 반사(네온·창 불빛이 바닥에 비침)를 얹는다
//  · 대기: three.js 안개 조각을 고쳐, 선형 안개 위에 거리·높이에 따른 옅은 대기(낮을수록 짙다)를 더한다 — 모든 재질 공통
//  · 깜박임 없음: 시간에 따라 변하는 값이 없다(정적인 잡티·반사만). 먼 곳은 범프를 줄여 반짝이는 잡티가 생기지 않게 한다
import * as THREE from "../vendor/three.module.min.js";

// ── 조절값 ──
export const GFX = {
  haze: 0.17,       // 모든 높이에 깔리는 옅은 대기 (먼 곳 기준 최대)
  groundHaze: 0.3,  // 땅 가까이 더 짙어지는 대기
  hazeH: 34,        // 땅 대기가 옅어지는 높이(m)
};

// ── 안개 조각 패치 (모든 재질) ──
// vFogWY: 정점의 월드 높이 (뷰 행렬의 역변환 — 인스턴스·스키닝을 거친 mvPosition 기준이라 어떤 메시든 맞다)
{
  const C = THREE.ShaderChunk;
  if (!C.fog_vertex.includes("vFogWY")) {
    C.fog_pars_vertex = C.fog_pars_vertex.replace("varying float vFogDepth;", "varying float vFogDepth;\n varying float vFogWY;");
    C.fog_vertex = C.fog_vertex.replace("vFogDepth = - mvPosition.z;", "vFogDepth = - mvPosition.z;\n vFogWY = ( ( mvPosition.xyz - viewMatrix[ 3 ].xyz ) * mat3( viewMatrix ) ).y;");
    C.fog_pars_fragment = C.fog_pars_fragment.replace("varying float vFogDepth;", "varying float vFogDepth;\n varying float vFogWY;");
    // 선형 안개: 가까운 곳은 그대로(시야 확보), 먼 곳일수록 옅은 대기가 먼저 끼고 땅 가까이는 조금 더 짙다
    C.fog_fragment = C.fog_fragment
      .replace("float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );",
        `float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
  float gfxD = 1.0 - exp( - vFogDepth / max( fogFar, 1.0 ) * 2.8 );
  fogFactor = max( fogFactor, gfxD * ( ${GFX.haze.toFixed(3)} + ${GFX.groundHaze.toFixed(3)} * exp( - max( vFogWY, 0.0 ) / ${GFX.hazeH.toFixed(1)} ) ) );`)
      .replace("float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );",
        `float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
  float gfxD = 1.0 - exp( - fogDensity * vFogDepth * 0.9 );
  fogFactor = max( fogFactor, gfxD * ( ${GFX.haze.toFixed(3)} + ${GFX.groundHaze.toFixed(3)} * exp( - max( vFogWY, 0.0 ) / ${GFX.hazeH.toFixed(1)} ) ) );`);
  }
}

// ── 공유 유니폼 (한 번에 월드 하나) ──
export const U = {
  env: { value: null },         // 반사용 하늘 큐브맵(밉맵)
  envK: { value: 1 },           // 반사 세기(맵 envIntensity · 밤)
  noise: { value: null },
  wet: { value: 0 },            // 맵 전체 젖음(비 온 뒤·비 오는 단계): 위를 향한 모든 면에 웅덩이와 반사 (0..1)
};

// 타일링되는 잡티 텍스처 (256², RGBA 각 채널이 다른 크기의 값 노이즈). 밉맵으로 먼 곳은 자연히 평평해진다
function hash(x, y, s) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
function vfield(S, base, oct, seed) {
  const out = new Float32Array(S * S);
  let amp = 0.5, tot = 0;
  for (let o = 0; o < oct; o++) {
    const p = base << o;
    for (let y = 0; y < S; y++) {
      const fy = (y / S) * p, iy = Math.floor(fy), ty = fy - iy, wy = ty * ty * (3 - 2 * ty), y0 = iy % p, y1 = (iy + 1) % p;
      for (let x = 0; x < S; x++) {
        const fx = (x / S) * p, ix = Math.floor(fx), tx = fx - ix, wx = tx * tx * (3 - 2 * tx), x0 = ix % p, x1 = (ix + 1) % p;
        const a = hash(x0, y0, seed + o), b = hash(x1, y0, seed + o), c = hash(x0, y1, seed + o), d = hash(x1, y1, seed + o);
        out[y * S + x] += (a + (b - a) * wx + (c - a + (a - b - c + d) * wx) * wy) * amp;
      }
    }
    tot += amp; amp *= 0.5;
  }
  for (let i = 0; i < out.length; i++) out[i] /= tot;
  return out;
}
function noiseTex() {
  if (U.noise.value) return U.noise.value;
  const S = 256, r = vfield(S, 32, 3, 11), g = vfield(S, 8, 3, 23), b = vfield(S, 4, 3, 37), a = vfield(S, 3, 2, 51);
  const d = new Uint8Array(S * S * 4);
  for (let i = 0; i < S * S; i++) {
    // r: 잔 골재(대비를 높여 점처럼), g: 중간 얼룩, b: 큰 얼룩, a: 웅덩이 모양
    const fine = Math.min(1, Math.max(0, (r[i] - 0.5) * 2.2 + 0.5));
    d[i * 4] = fine * 255; d[i * 4 + 1] = g[i] * 255; d[i * 4 + 2] = b[i] * 255; d[i * 4 + 3] = a[i] * 255;
  }
  const t = new THREE.DataTexture(d, S, S, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true; t.anisotropy = 4;
  t.needsUpdate = true;
  return (U.noise.value = t);
}

// ── 표면 성질표 (텍스처 이름 → 성질) ──
//  rough: 거칠기(0 매끈 ~ 1 무광) · refl: 반사 세기 · metal: 금속(반사에 바탕색) · bump: 잡티 범프 · tone: 잡티 색 흔들림
//  scale: 잡티 크기(1/m) · wet: 젖은 바닥(웅덩이·화면 공간 반사) · glassMask: 외벽 텍스처의 유리(푸른 어두운 칸)만 반사
//  sheen: 툰 재질의 넓은 광택 · soft: 툰 밴드를 매끈한 음영으로 섞는 정도 (반실사)
export const SURF = {
  _: { rough: 0.8, refl: 0.12, bump: 0.6, tone: 0.17, scale: 0.9, soft: 0.6, sheen: 0.08 },
  asphalt: { rough: 0.75, refl: 0.16, bump: 0.8, tone: 0.14, scale: 1.4, soft: 0.65, sheen: 0.06 },
  wetasphalt: { rough: 0.22, refl: 0.6, bump: 0.45, tone: 0.12, scale: 1.4, soft: 0.65, sheen: 0.35, wet: 1 },
  concrete: { rough: 0.8, refl: 0.12, bump: 0.75, tone: 0.16, scale: 1.0, soft: 0.6, sheen: 0.08 },
  corrug: { rough: 0.45, refl: 0.3, bump: 0.35, tone: 0.12, scale: 0.7, soft: 0.7, sheen: 0.3, metal: 0.6 },
  facade: { rough: 0.3, refl: 0.5, bump: 0.25, tone: 0.08, scale: 0.6, soft: 0.6, sheen: 0.12, glassMask: 1 },
  facadelit: { rough: 0.3, refl: 0.5, bump: 0.25, tone: 0.08, scale: 0.6, soft: 0.6, sheen: 0.12, glassMask: 1 },
  rock: { rough: 0.9, refl: 0.06, bump: 1.0, tone: 0.18, scale: 0.55, soft: 0.55, sheen: 0.04 },
  grass: { rough: 1.0, refl: 0.03, bump: 0.6, tone: 0.2, scale: 0.7, soft: 0.55, sheen: 0.0, dry: 1 },
  dirt: { rough: 0.95, refl: 0.04, bump: 0.9, tone: 0.18, scale: 0.9, soft: 0.55, sheen: 0.02 },
  panel: { rough: 0.38, refl: 0.32, bump: 0.3, tone: 0.1, scale: 0.8, soft: 0.72, sheen: 0.35, metal: 0.6 },
  brick: { rough: 0.85, refl: 0.08, bump: 0.8, tone: 0.16, scale: 1.2, soft: 0.6, sheen: 0.04 },
  wood: { rough: 0.7, refl: 0.1, bump: 0.5, tone: 0.14, scale: 1.0, soft: 0.6, sheen: 0.08 },
  hazard: { rough: 0.45, refl: 0.22, bump: 0.35, tone: 0.1, scale: 0.9, soft: 0.6, sheen: 0.2 },
  checker: { rough: 0.3, refl: 0.3, bump: 0.15, tone: 0.06, scale: 0.9, soft: 0.6, sheen: 0.25 },
  // 재질 종류(world.js _material kind)별 기본값 — 텍스처가 없을 때
  "k:metal": { rough: 0.32, refl: 0.42, bump: 0.25, tone: 0.08, scale: 0.8, soft: 0.75, sheen: 0.4, metal: 0.8 },
  "k:paint": { rough: 0.42, refl: 0.24, bump: 0.2, tone: 0.07, scale: 0.8, soft: 0.65, sheen: 0.25 },
  "k:leaf": { rough: 0.9, refl: 0.03, bump: 0.5, tone: 0.16, scale: 0.9, soft: 0.45, sheen: 0.0, dry: 1 },
  "k:foliage": { rough: 0.9, refl: 0.03, bump: 0.5, tone: 0.16, scale: 0.9, soft: 0.45, sheen: 0.0, dry: 1 },
  "k:glass": { rough: 0.05, refl: 0.9, bump: 0.0, tone: 0.0, scale: 0.5, soft: 0.6, sheen: 0.0 },
};
export function surfOf(kind, tex) {
  return Object.assign({}, SURF._, (tex && SURF[tex]) || SURF["k:" + kind] || null);
}

// 범프용 법선 꺾기 (three.js perturbNormalArb 와 같은 식, 이름만 따로)
const PARS_F = /* glsl */ `
uniform sampler2D tGfxNoise; uniform samplerCube tGfxEnv; uniform float uGfxEnvK; uniform float uGfxWet;
varying vec3 vGfxPos; varying vec3 vGfxNrm;
// 0 길이 벡터를 정규화하면 NaN 이 나와 블룸이 화면 전체로 번진다 → 모든 정규화에 하한
vec3 gfxPerturb( vec3 surf_pos, vec3 surf_norm, vec2 dHdxy, float faceDirection ) {
  vec3 vSigmaX = dFdx( surf_pos.xyz ), vSigmaY = dFdy( surf_pos.xyz );
  vSigmaX /= max( length( vSigmaX ), 1.0e-7 ); vSigmaY /= max( length( vSigmaY ), 1.0e-7 );
  vec3 R1 = cross( vSigmaY, surf_norm ), R2 = cross( surf_norm, vSigmaX );
  float fDet = dot( vSigmaX, R1 ) * faceDirection;
  vec3 vGrad = sign( fDet ) * ( dHdxy.x * R1 + dHdxy.y * R2 );
  vec3 r = abs( fDet ) * surf_norm - vGrad;
  float l = length( r );
  return l > 1.0e-5 ? r / l : surf_norm;
}
vec3 gfxEnv( vec3 r, float lod ) {
  #if __VERSION__ >= 300
    return textureLod( tGfxEnv, r, lod ).rgb;
  #else
    return textureCube( tGfxEnv, r ).rgb;
  #endif
}`;

const f3 = (v) => (+v).toFixed(3);

// 툰 재질 셰이더에 표면 세부·반사를 덧붙인다. p = surfOf(...) 결과. opaque: 불투명(젖은 바닥 알파를 써도 됨)
export function surfaceExtend(sh, p, opaque = true) {
  noiseTex();
  sh.uniforms.tGfxNoise = U.noise; sh.uniforms.tGfxEnv = U.env; sh.uniforms.uGfxEnvK = U.envK; sh.uniforms.uGfxWet = U.wet;
  if (p.hmap) sh.uniforms.tGfxH = { value: p.hmap };   // 반실사 텍스처의 높이 맵(R)·때 마스크(G) — textures.js realize
  sh.vertexShader = sh.vertexShader
    .replace("#include <common>", "#include <common>\nvarying vec3 vGfxPos; varying vec3 vGfxNrm;")
    .replace("#include <project_vertex>", `#include <project_vertex>
      {
        vec4 gw = vec4( transformed, 1.0 ); vec3 gn = objectNormal;
        #ifdef USE_INSTANCING
          gw = instanceMatrix * gw; gn = mat3( instanceMatrix ) * gn;
        #endif
        vGfxPos = ( modelMatrix * gw ).xyz; vGfxNrm = mat3( modelMatrix ) * gn;
      }`);
  const wet = p.wet ? 1 : 0;
  sh.fragmentShader = sh.fragmentShader
    .replace("#include <common>", "#include <common>\n" + PARS_F + ( p.hmap ? "\nuniform sampler2D tGfxH;" : "" ))
    // 잡티: 법선이 가장 많이 향한 축의 평면으로 투영 (상자형 건물·바닥에 늘어짐 없음)
    .replace("#include <color_fragment>", `#include <color_fragment>
      vec3 gN = vGfxNrm / max( length( vGfxNrm ), 1.0e-6 ), gA = abs( gN );
      vec2 gUV = gA.y > max( gA.x, gA.z ) ? vGfxPos.xz : ( gA.x > gA.z ? vGfxPos.zy : vGfxPos.xy );
      vec4 gT = texture2D( tGfxNoise, gUV * ${f3(p.scale * 0.25)} );
      vec4 gC = texture2D( tGfxNoise, gUV * ${f3(p.scale * 0.031)} + 0.37 );
      float gDist = length( vViewPosition );
      diffuseColor.rgb *= 1.0 + ( gT.g - 0.5 ) * ${f3(p.tone)} + ( gC.b - 0.5 ) * ${f3(p.tone * 1.6)} - ( gT.r - 0.5 ) * ${f3(p.tone * 0.5)};
      // 벽면의 세로 물때 줄무늬(비바람 자국): 세로로 늘인 잡티로 어둡게 — 위를 향한 면에는 없다
      {
        float gVert = 1.0 - smoothstep( 0.45, 0.8, gA.y );
        vec2 sUV = vec2( ( gA.x > gA.z ? vGfxPos.z : vGfxPos.x ) * 0.11, vGfxPos.y * 0.012 );
        float gSt = texture2D( tGfxNoise, sUV ).g * 0.7 + gC.b * 0.3;
        diffuseColor.rgb *= 1.0 - gVert * smoothstep( 0.42, 0.78, gSt ) * ${f3(p.tone * 1.5)};
      }
      // 젖은 바닥: 위를 향한 면에 웅덩이(큰 얼룩) — 웅덩이는 더 어둡고 매끈하다. 젖은 재질(wet)은 늘, 그 밖의 면은 맵 젖음(uGfxWet)만큼
      float gWetK = max( ${f3(p.wet ? 1 : 0)}, uGfxWet * ${f3(p.dry ? 0 : 1)} );
      #if ${p.real ? 1 : 0}
        // 반실사(높음): 더 넓고 경계가 또렷한 웅덩이, 젖은 면 전체를 조금 더 어둡게(반사가 대비로 살아난다)
        float gWet = gWetK * smoothstep( 0.57 - gWetK * 0.14, 0.6 - gWetK * 0.14, gC.a + ( gT.g - 0.5 ) * 0.1 ) * smoothstep( 0.6, 0.9, gN.y );
        diffuseColor.rgb *= 1.0 - gWet * 0.62 - gWetK * smoothstep( 0.6, 0.9, gN.y ) * ${f3(p.wet ? 0.22 : 0.24)};
      #else
      float gWet = gWetK * smoothstep( 0.62 - gWetK * 0.12, 0.68 - gWetK * 0.12, gC.a + ( gT.g - 0.5 ) * 0.12 ) * smoothstep( 0.6, 0.9, gN.y );
      diffuseColor.rgb *= 1.0 - gWet * 0.42 - gWetK * smoothstep( 0.6, 0.9, gN.y ) * ${f3(p.wet ? 0 : 0.18)};
      #endif
      float gGlass = 0.0;
      #if ${p.glassMask ? 1 : 0}
        // 외벽 텍스처의 유리 칸(어둡고 푸른 칸)만 반사 — 창틀·벽은 무광. 반실사 외벽(realfx.js)은 셰이더가 정한 유리 칸을 그대로 쓴다
        #ifdef RF_FACADE
        gGlass = rfGlass;
        #else
        gGlass = smoothstep( 0.02, 0.1, diffuseColor.b - diffuseColor.r * 1.15 ) * ( 1.0 - smoothstep( 0.35, 0.6, max( diffuseColor.r, diffuseColor.g ) ) );
        #endif
      #endif`)
    .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
      {
        float gH = gT.r * 0.55 + gT.g * 0.35 + gC.g * 0.25;
        #if ${p.hmap ? 1 : 0}
          #ifdef USE_MAP
            gH += ( texture2D( tGfxH, vMapUv ).r - 0.5 ) * 0.9;   // 벽돌 줄눈·패널 이음매·나뭇결이 법선에 요철로 반영
          #endif
        #endif
        // (미분은 분기 밖에서 — 픽셀마다 다른 조건 안의 dFdx 는 정의되지 않는다) 화면 픽셀 크기로 나눠 월드 기울기(1/m)로 바꾼다 → 거리와 상관없이 같은 굵기의 요철 (먼 곳은 밉맵·거리 감쇠로 평평)
        float gPx = max( length( dFdx( vViewPosition ) ) + length( dFdy( vViewPosition ) ), 1.0e-4 ) * 0.5;
        float gFade = ( 1.0 - smoothstep( 30.0, 140.0, gDist ) ) * ${f3(p.bump * 0.028)} * ( 1.0 - gWet * 0.85 ) * ( 1.0 - gGlass );
        normal = gfxPerturb( - vViewPosition, normal, clamp( vec2( dFdx( gH ), dFdy( gH ) ) / gPx * gFade, -0.6, 0.6 ), faceDirection );
      }`)
    // 반사: 거칠기만큼 흐린 하늘 큐브맵 × 프레넬. 접지 음영(정점 색 밝기)이 어두운 곳은 덜 비친다
    .replace("#include <aomap_fragment>", `#include <aomap_fragment>
      {
        vec3 gV = vViewPosition / max( length( vViewPosition ), 1.0e-6 );
        float gNdV = clamp( dot( normal, gV ), 0.0, 1.0 );
        float gR = mix( ${f3(p.rough)}, 0.06, max( gWet, gGlass ) );
        float gK = ${f3(p.refl)} + gWet * 0.3 + gGlass * 0.45;
        vec3 gRw = inverseTransformDirection( reflect( - gV, normal ), viewMatrix );
        vec3 gE = gfxEnv( gRw, gR * 6.0 );
        float gF0 = mix( 0.04, 0.35, ${f3(p.metal || 0)} );
        float gF = gF0 + ( 1.0 - gF0 ) * pow( 1.0 - gNdV, 5.0 ) * ( 1.0 - gR * 0.75 );
        vec3 gTint = mix( vec3( 1.0 ), diffuseColor.rgb / max( max( diffuseColor.r, max( diffuseColor.g, diffuseColor.b ) ), 0.05 ), ${f3((p.metal || 0) * 0.7)} );
        #ifdef USE_COLOR
          float gOcc = clamp( dot( vColor.rgb, vec3( 0.333 ) ) * 2.2, 0.35, 1.0 );
        #else
          float gOcc = 1.0;
        #endif
        totalEmissiveRadiance += gE * gTint * gF * gK * gOcc * uGfxEnvK;
      }`);
  if (opaque) {
    // 장면 버퍼 알파 = 1 - 화면 공간 반사 세기 (위를 향한 젖은·매끈한 면만, 안개에 묻힌 만큼 줄인다). 후처리가 읽는다
    sh.fragmentShader = sh.fragmentShader.replace("#include <fog_fragment>", `#include <fog_fragment>
      {
        float gS = ( ${f3(p.wet ? (p.real ? 0.42 : 0.2) : p.refl >= 0.3 ? p.refl * 0.35 : 0)} + uGfxWet * ${f3(p.dry ? 0 : p.real ? 0.3 : 0.14)} + gWet * ${p.real ? "0.8" : "0.6"} ) * smoothstep( 0.8, 0.95, gN.y );
        #ifdef USE_FOG
          gS *= 1.0 - fogFactor;
        #endif
        gl_FragColor.a = 1.0 - clamp( gS, 0.0, 0.95 );
      }`);
  }
}

// 월드가 만들어질 때: 반사용 하늘 큐브맵·세기를 연결한다
export function bindWorld(envTex, k, wet = 0) { U.env.value = envTex || null; U.envK.value = k; U.wet.value = wet; noiseTex(); }
// 맵 전체 젖음 (비 오는 작전 단계 등에서 나중에 바꿀 수 있다)
export function setWet(v) { U.wet.value = Math.max(0, Math.min(1, v)); }

// ── 반실사 발광 재질(world.js 'glow'·'shaft', '높음' 품질 · world.real 일 때만) ──
//  · 네온·발광체: 면이 시선과 비스듬할수록(가장자리) 조금 어둡고, 정면 가운데는 색이 하얗게 달아오른다(뜨거운 심 + 번진 색 후광 — 블룸이 후광을 만든다).
//    평평한 단색 대신 둥근 관·유리 발광면 같은 감쇠. 정적인 값이라 깜박임 없음
//  · 빛줄기(shaft): 원뿔 가장자리가 투명하게 스러져 모서리가 보이지 않는다
function nvPatch(sh, frag) {
  sh.vertexShader = sh.vertexShader
    .replace("#include <common>", "#include <common>\nvarying vec3 vNvN; varying vec3 vNvV;")
    .replace("#include <project_vertex>", "#include <project_vertex>\nvNvN = normalMatrix * normal; vNvV = - mvPosition.xyz;");
  sh.fragmentShader = sh.fragmentShader
    .replace("#include <common>", "#include <common>\nvarying vec3 vNvN; varying vec3 vNvV;")
    .replace("#include <color_fragment>", "#include <color_fragment>\n" + frag);
}
export function neonMatReal(k, map) {
  const m = new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(k, k, k), map: map || null });
  m.onBeforeCompile = (sh) => nvPatch(sh, `
    float nvK = abs( dot( normalize( vNvN ), normalize( vNvV ) ) );
    float nvMx = max( diffuseColor.r, max( diffuseColor.g, diffuseColor.b ) );
    diffuseColor.rgb *= mix( 0.6, 1.0, smoothstep( 0.05, 0.75, nvK ) );
    diffuseColor.rgb = mix( diffuseColor.rgb, vec3( nvMx ) * 1.04, pow( nvK, 5.0 ) * 0.34 );`);
  m.customProgramCacheKey = () => "neonreal";
  return m;
}
export function shaftMatReal() {
  const m = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => nvPatch(sh, `
    float nvK = abs( dot( normalize( vNvN ), normalize( vNvV ) ) );
    diffuseColor.rgb *= pow( nvK, 1.5 );`);
  m.customProgramCacheKey = () => "shaftreal";
  return m;
}

// 반실사: 맵이 직접 만든 MeshBasic 빛기둥·빛줄기(법선 속성이 있는 원통·원뿔)의 옆면 가장자리를 투명하게 — 모서리 또렷한 막대 대신 안개 속 빛 기둥.
// 재질 하나에 셰이더 조각만 덧붙인다(드로우 콜·삼각형 수 변화 없음). 정점 법선이 있어야 한다
export function edgeFade(m, k = 1.4) {
  m.onBeforeCompile = (sh) => nvPatch(sh, `diffuseColor.rgb *= pow( abs( dot( normalize( vNvN ), normalize( vNvV ) ) ), ${k.toFixed(2)} );`);
  m.customProgramCacheKey = () => "edgefade" + k;
  m.needsUpdate = true;
  return m;
}

// ══════════════════════════════════════════════════════════════════════════
//  실사 그래픽 (설정 graphics: "hd") — 켠 사람만 img/hd 에셋을 받는다 (기본은 다운로드 0)
//  · 드론 GLB 는 base64 JSON 으로 감싸 둔 것을 한 번만 읽어 clone 으로 재사용 (지오메트리·재질 공유)
//  · 하늘 그림은 가로로 거울 이음해 이음매 없는 전천구 텍스처로 만든다 (그림 비율 그대로)
//  · 어떤 단계에서 실패해도 조용히 기본 그래픽으로 남는다 (hdActive() 가 false)
// ══════════════════════════════════════════════════════════════════════════
export const HD = { on: false, state: "idle", model: null, box: null, tex: {}, pend: {}, p: null };
const HD_DIR = new URL("../img/hd/", import.meta.url);
const hdCoarse = () => { try { return matchMedia("(pointer: coarse)").matches; } catch (_) { return false; } };
export const hdActive = () => HD.on && HD.state === "ready";
export const hdWants = () => HD.on;
// 켜기/끄기. 켜면 드론 모델을 바로 받기 시작한다 (끝나면 cb 를 부른다)
export function hdSet(on, cb) {
  HD.on = !!on;
  if (HD.on) hdLoad().then(() => { if (cb) cb(hdActive()); });
  else if (cb) cb(false);
}
const shrinkImg = (img, max) => {
  const w = img.width || img.naturalWidth, h = img.height || img.naturalHeight, k = Math.min(1, max / Math.max(w, h));
  if (k >= 1 && !(img instanceof ImageBitmap)) return img;
  const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); return c;
};
export function hdLoad() {
  if (HD.p) return HD.p;
  HD.state = "loading";
  HD.p = (async () => {
    try {
      // hd-drone.json: 정점·법선·UV(float32)·인덱스(uint16) base64 + 텍스처 data URI (tools 없이 GLB 에서 미리 풀어 둔 것)
      const j = await fetch(new URL("hd-drone.json", HD_DIR)).then((r) => { if (!r.ok) throw new Error("hd-drone"); return r.json(); });
      const raw = (s) => { const t = atob(s), u = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) u[i] = t.charCodeAt(i); return u.buffer; };
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(raw(j.pos)), 3));
      geo.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(raw(j.nor)), 3));
      geo.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(raw(j.uv)), 2));
      geo.setIndex(new THREE.BufferAttribute(new Uint16Array(raw(j.idx)), 1));
      const img = await new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = j.tex; });
      const tex = new THREE.Texture(shrinkImg(img, hdCoarse() ? 512 : 1024));   // 텍스처 크기 제한 (원본 2048²)
      tex.flipY = false; tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; tex.needsUpdate = true;
      const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex }));   // 원본도 조명 없는 구운 텍스처(emissive)
      mesh.geometry.userData.shared = true;   // 기체마다 dispose 할 때 공유 지오메트리를 지우지 않는다
      mesh.geometry.computeBoundingBox();
      HD.box = mesh.geometry.boundingBox.clone(); HD.model = mesh; HD.state = "ready";
    } catch (_) { HD.state = "fail"; HD.model = null; }
    if (HD.state === "ready") hdPreload();   // 하늘 두 장도 이어서 (함대전·도시 맵을 고르기 전에 준비)
    return HD.state === "ready";
  })();
  return HD.p;
}
// 모양 모델 한 대 (원본 외형 그룹 g 의 크기·가운데·앞쪽에 맞춰 붙인다). 준비 안 됐으면 null
const HD_YAW = Math.PI;   // GLB 의 앞쪽이 -Z 가 아니면 여기서 돌린다
export function hdDroneFor(g, tint = 0) {
  if (!hdActive()) return null;
  g.updateWorldMatrix(true, true);
  const inv = new THREE.Matrix4().copy(g.matrixWorld).invert(), pb = new THREE.Box3();
  g.traverse((o) => { if (o.isMesh && o.visible && o.geometry) { if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); pb.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld).applyMatrix4(inv)); } });
  if (pb.isEmpty()) return null;
  const ps = pb.getSize(new THREE.Vector3()), pc = pb.getCenter(new THREE.Vector3()), hs = HD.box.getSize(new THREE.Vector3()), hc = HD.box.getCenter(new THREE.Vector3());
  const k = Math.max(ps.x, ps.z) / Math.max(hs.x, hs.z);
  const m = HD.model.clone(); m.frustumCulled = true;
  if (tint) { m.material = m.material.clone(); m.material.color.set(tint).lerp(new THREE.Color(0xffffff), 0.45); }   // 계급 색을 은은하게 (텍스처는 그대로)
  const w = new THREE.Group(); w.add(m); m.position.copy(hc).multiplyScalar(-1); w.rotation.y = HD_YAW; w.scale.setScalar(k); w.position.copy(pc);
  w.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  w.userData.hd = true; return w;
}
// 이미지 → 텍스처 (있으면 바로, 없으면 null 을 주고 받기 시작한다). 받으면 cb(texture)
function hdImage(name, max) {
  return new Promise((res) => { const im = new Image(); im.decoding = "async"; im.onload = () => res(shrinkImg(im, max)); im.onerror = () => res(null); im.src = new URL(name, HD_DIR).href; });
}
// 하늘 전천구(등장방형) 만들기: 그림을 한 변 180° 로 펴고 거울로 이어 360° 를 채운다. band 위·아래는 가장자리 색으로 번지게
//  mode "space": 그림이 적도 둘레 / "sky": 그림 아래끝이 지평선 바로 아래
// 우주 사진 왼쪽 아래의 고리 행성을 오른쪽 성운을 뒤집어 덮는다 (맵에 진짜 행성이 있어 둘로 보이고, 이음매에서 고리가 꺾였다)
function noPlanet(img) {
  const w = img.width, h = img.height, mk = () => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; }, a = mk(), b = mk(), x = a.getContext("2d"), y = b.getContext("2d");
  y.translate(w, 0); y.scale(-1, 1); y.drawImage(img, w / 2, 0, w / 2, h, w / 2, 0, w / 2, h); y.setTransform(1, 0, 0, 1, 0, 0);
  const g = y.createLinearGradient(0, h * 0.36, 0, h * 0.5); g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, "#000"); y.globalCompositeOperation = "destination-in"; y.fillStyle = g; y.fillRect(0, 0, w, h);
  x.drawImage(img, 0, 0); x.drawImage(b, 0, 0); return a;
}
function skyCanvas(img, mode, W) {
  if (mode === "space") img = noPlanet(img);
  const H = W / 2, c = document.createElement("canvas"); c.width = W; c.height = H;
  const x = c.getContext("2d"), hw = W / 2, hh = hw * (img.height / img.width);
  const y0 = mode === "sky" ? H / 2 + H * 0.03 - hh : (H - hh) / 2;
  const av = (row) => { const t = document.createElement("canvas"); t.width = t.height = 1; const q = t.getContext("2d"); q.drawImage(img, 0, row, img.width, 1, 0, 0, 1, 1); const d = q.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2]]; };
  const top = av(0), bot = av(img.height - 1);
  x.fillStyle = `rgb(${top})`; x.fillRect(0, 0, W, H / 2); x.fillStyle = `rgb(${bot})`; x.fillRect(0, H / 2, W, H / 2);
  x.drawImage(img, 0, 0, img.width, 1, 0, 0, hw, Math.max(0, y0)); x.drawImage(img, 0, 0, img.width, 1, hw, 0, hw, Math.max(0, y0));   // 위 가장자리 줄 늘이기
  x.drawImage(img, 0, img.height - 1, img.width, 1, 0, y0 + hh, hw, H); x.drawImage(img, 0, img.height - 1, img.width, 1, hw, y0 + hh, hw, H);
  for (const [yy, col, up] of [[y0, top, true], [y0 + hh, bot, false]]) {   // 늘인 줄 → 평균색으로 서서히 (줄무늬 방지)
    const L = H * 0.22, g = x.createLinearGradient(0, yy, 0, up ? yy - L : yy + L);
    g.addColorStop(0, `rgba(${col},0)`); g.addColorStop(1, `rgba(${col},1)`); x.fillStyle = g; x.fillRect(0, up ? yy - L : yy, W, L);
  }
  x.drawImage(img, 0, y0, hw, hh);
  x.save(); x.translate(W, 0); x.scale(-1, 1); x.drawImage(img, 0, y0, hw, hh); x.restore();
  return c;
}
function skyRot(c, rot) {
  if (!rot) return c;
  const o = document.createElement("canvas"); o.width = c.width; o.height = c.height; const x = o.getContext("2d"), off = Math.round(((rot / (Math.PI * 2)) % 1) * c.width);
  x.drawImage(c, off, 0); x.drawImage(c, off - c.width, 0); return o;
}
const HD_SKY = { space: ["hd-space.jpg", "space", 4096, 2.07], citysky: ["hd-citysky.jpg", "sky", 4096, 0], day: ["hd-skies.jpg", "sky", 4096, 0, 0], dusk: ["hd-skies.jpg", "sky", 4096, 0, 1] };   // [파일, 모드, 가로, 돌릴 각도(rad)] — three r160 에는 backgroundRotation 이 없어 그림 자체를 돌려 둔다
export function hdSky(name) {
  if (!hdWants()) return Promise.resolve(null);
  if (HD.tex[name]) return Promise.resolve(HD.tex[name]);
  if (HD.pend[name]) return HD.pend[name];
  const [f, mode, big, rot, half] = HD_SKY[name], W = hdCoarse() ? 2048 : big;   // 모바일은 절반
  return (HD.pend[name] = hdImage(f, 2048).then((img) => {
    if (!img) return null;
    if (half !== undefined) { const h = img.height / 2, c = document.createElement("canvas"); c.width = img.width; c.height = h; c.getContext("2d").drawImage(img, 0, h * half, img.width, h, 0, 0, img.width, h); img = c; }   // 한 장에 위: 낮 · 아래: 노을
    const t = new THREE.CanvasTexture(skyRot(skyCanvas(img, mode, W), rot)); t.mapping = THREE.EquirectangularReflectionMapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    return (HD.tex[name] = t);
  }));
}
// 파일럿 등급 휘장 (레벨 1-4,5-8,9-12,13-16,17-20 → 0~4). 켜 있지 않으면 빈 문자열
export const hdEmblemIdx = (lv) => Math.max(0, Math.min(4, Math.floor((Math.max(1, lv) - 1) / 4)));
export function hdEmblem(lv, cls = "") {
  if (!hdWants()) return "";
  return `<i class="hdem ${cls}" style="--i:${hdEmblemIdx(lv)}" role="img" aria-label="파일럿 등급 ${hdEmblemIdx(lv) + 1}"></i>`;
}
// 비행 장면 하늘 바꾸기: 함대전(fw_*) = 우주, 도시(city · city_r1 · city_r3) = 노을 하늘. 이미 받아 뒀으면 장면을 만들 때 바로, 아니면 받은 뒤 0.6초에 걸쳐 밝아진다 (갑작스런 밝기 변화 없이)
const HD_BACKDROP = [[/^fw_/, "space", 1], [/^city(_r[13])?$/, "citysky", 0.85]];
// 그 밖의 야외 맵: 맵의 하늘색을 보고 고른다. 밝은 노을빛 지평선 = 노을 사진, 밝고 푸른 하늘 = 낮 사진. 밤·흐림·우주·외계 하늘은 그대로
function skyFor(def) {
  const e = def && def.env, s = e && e.sky; if (!s || def.indoor || e.night || /^(ail|race_alien|moon|orbit|empire)/.test(def.id || "")) return null;
  const f = (c) => { const n = new THREE.Color(c).getHex(); return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; }, h = f(s.horizon ?? 0), t = f(s.top ?? 0);
  if (h[0] * 0.3 + h[1] * 0.59 + h[2] * 0.11 < 0.6) return null;
  if (h[0] - h[2] > 0.2) return [null, "dusk", 0.9];
  return t[2] > 0.6 ? [null, "day", 0.9] : null;
}
export function hdBackdrop(world, mapId) {
  if (!hdWants() || !world || !world.scene) return;
  const row = HD_BACKDROP.find((r) => r[0].test(mapId || "")) || skyFor(world.def); if (!row) return;
  const [, name, k] = row, sc = world.scene, set = (t, from) => {
    sc.background = t;
    if (from >= 1) { sc.backgroundIntensity = k; return; }
    const t0 = performance.now(); sc.backgroundIntensity = k * from;
    const step = () => { const a = Math.min(1, (performance.now() - t0) / 600); sc.backgroundIntensity = k * (from + (1 - from) * a * a * (3 - 2 * a)); if (a < 1 && world.scene === sc) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  };
  if (HD.tex[name]) set(HD.tex[name], 1);
  else hdSky(name).then((t) => { if (t && world.scene === sc) set(t, 0.6); });
}
// 실사 톤: 모델 속 툰 재질(MeshToonMaterial)을 물리 기반 재질로 바꾼다 (함대전 전투기 등). 켜 있지 않으면 아무것도 안 한다
//  광택이 있던 재질(spec)은 금속 느낌, 아닌 것은 무광. 우주 배경이 선체에 비친다
export function hdPbrify(root) {
  if (!hdActive() || !root) return root;
  root.traverse((o) => {
    if (!o.isMesh || !o.material || Array.isArray(o.material) || !o.material.isMeshToonMaterial) return;
    const s = o.material, sp = s.toon && s.toon.spec ? s.toon.spec.value.x + s.toon.spec.value.y + s.toon.spec.value.z : 0;
    const m = new THREE.MeshStandardMaterial({ color: s.color, vertexColors: s.vertexColors, metalness: sp > 0.3 ? 0.8 : 0.2, roughness: sp > 0.3 ? 0.32 : 0.72, envMapIntensity: sp > 0.3 ? 1.2 : 0.5, side: s.side });
    m.userData.keepPbr = true;
    hdSky("space").then((t) => { if (t) { m.envMap = t; m.needsUpdate = true; } });
    s.dispose(); o.material = m;
  });
  return root;
}
export function hdPreload() { if (hdWants()) { hdSky("space"); hdSky("citysky"); } }
