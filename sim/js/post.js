// 후처리 파이프라인: 장면(HDR + 깊이) → 블룸(절반 해상도 이하) → 최종 패스(외곽선 + 블룸 합성 + 톤매핑) → FXAA
// 전체 해상도 패스는 최종 패스와 FXAA 두 번뿐이다. 외곽선은 깊이 버퍼만으로 실루엣과 꺾인 모서리를 찾는다
// 접지 음영(AO)·대기 산란은 절반 해상도 패스에서 계산하고, 최종 패스가 깊이를 비교하며(양방향) 올려 합친다 → 경계에 번짐 없음
import * as THREE from "../vendor/three.module.min.js";
import { FullScreenQuad } from "../vendor/pp/postprocessing/Pass.js";
import { UnrealBloomPass } from "../vendor/pp/postprocessing/UnrealBloomPass.js";
import { FXAAShader } from "../vendor/pp/shaders/FXAAShader.js";
import { TONEMAP_GLSL } from "./toon.js";

// ── 외곽선 조절값 (실행 중에 바꿔도 다음 프레임부터 반영) ──
export const OUTLINE = {
  enabled: true,
  thickness: 1.0,     // 선 굵기: 화면 높이 1080px 기준 샘플 간격(px). 실제 선 폭은 약 2배
  strength: 0.62,     // 선 진하기 (0..1) — 중간 단계 그래픽(반실사): 잉크 선을 옅게 (예전 0.9)
  lo: 0.9, hi: 1.35,  // 검출 문턱: 낮추면 완만한 모서리·작은 단차에도 선이 생긴다
  color: 0x0b0f24,    // 잉크 색: 선 = 아래 색 × mul + color
  mul: 0.1,
  fadeNear: 160,      // 이 거리(m)부터 선이 옅어져
  fadeFar: 900,       // 여기서 farStrength 배가 된다
  farStrength: 0.2,
};

// ── 화면 공간 음영·대기·색 보정 조절값 ──
export const LOOK = {
  ao: 0.55,          // 구석·접지 음영 세기 (0 = 끔)
  aoRadius: 0.85,    // 음영을 찾는 반경(m)
  scatter: 0.3,      // 해 쪽 먼 풍경에 번지는 빛
  vignette: 0.2,     // 화면 가장자리 어둡게
  contrast: 0.16,    // 톤매핑 뒤 S 곡선 세기
  shafts: 0.5,       // 해 쪽으로 새어 나오는 빛줄기 세기 (0 = 끔)
};
const _sv = new THREE.Vector3();

const VERT = "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }";
// 음영 세기(x)와 산란 세기(y): 깊이 dc·거리 zc 인 화면 점 uv 에서. texel 은 언제나 전체 해상도 기준이라 반경이 해상도와 무관하다
const LOOK_GLSL = /* glsl */ `
vec2 lookAt( vec2 uv, float dc, float zc ) {
  // 접지·구석 음영: 마주 보는 두 점보다 가운데가 움푹하면(깊이의 2차 차분) 어둡게. 평면에서는 0 이라 바닥에 얼룩이 생기지 않는다
  float rad = clamp( aoP.x / zc, 2.0, 48.0 ), occ = 0.0;
  #ifndef LOOK_NOAO
  for ( int i = 0; i < 4; i++ ) {
    float a = 0.3927 + float( i ) * 0.7854;
    vec2 dir = vec2( cos( a ), sin( a ) ) * texel;
    for ( int k = 1; k <= 2; k++ ) {
      vec2 o = dir * rad * float( k ) * 0.5;
      float da = texture2D( tDepth, uv + o ).x, db = texture2D( tDepth, uv - o ).x;
      float za = cam.x / ( 1.0 - da + cam.w ), zb = cam.x / ( 1.0 - db + cam.w );
      float conc = ( 2.0 * dc - da - db ) * zc * zc / cam.x * 0.5;       // 움푹한 정도(m)
      float keep = step( abs( zc - za ), aoP.y * 3.0 ) * step( abs( zc - zb ), aoP.y * 3.0 );
      occ += clamp( conc / ( aoP.y * 0.22 * float( k ) ), 0.0, 1.0 ) * keep;
    }
  }
  #endif
  occ = min( occ / 8.0 * 2.2, 1.0 ) * look.x * ( 1.0 - smoothstep( 90.0, 260.0, zc ) );
  #ifdef LOOK_NOAO
    occ = 0.0;
  #endif
  // 대기 산란: 해 쪽으로 볼수록, 멀수록 햇빛이 번진다
  vec3 vd = normalize( camRot * vec3( ( uv * 2.0 - 1.0 ) * tanXY, -1.0 ) );
  float sd = max( dot( vd, sunDir ), 0.0 );
  return vec2( occ, ( pow( sd, 5.0 ) * 0.6 + pow( sd, 32.0 ) * 0.8 ) * ( 1.0 - exp( -zc / sunCol.a ) ) * look.y );
}`;
const UNI = /* glsl */ `
uniform highp sampler2D tDepth; uniform vec2 texel; uniform vec4 cam; uniform vec4 look; uniform vec3 aoP; uniform mat3 camRot; uniform vec2 tanXY; uniform vec3 sunDir; uniform vec4 sunCol; uniform vec3 sunUV;
varying vec2 vUv;`;
// 절반 해상도 패스: (음영, 산란, 이 점의 거리) — 하늘은 음영·산란 0
// 절반 해상도 픽셀 i 는 전체 해상도 픽셀 2i 의 중심을 정확히 읽는다 (텍셀 경계를 읽으면 깊이가 엇갈려 줄무늬가 생긴다)
const HALF_FRAG = /* glsl */ `
${UNI}
${LOOK_GLSL}
void main() {
  vec2 uv = ( floor( gl_FragCoord.xy ) * 2.0 + 0.5 ) * texel;
  float dc = texture2D( tDepth, uv ).x;
  float zc = cam.x / ( 1.0 - dc + cam.w );
  // 빛줄기(크레퍼스큘러): 이 점에서 화면 속 해 쪽으로 깊이 버퍼를 몇 번 읽어, 하늘이 보이는 비율만큼 빛이 샌다. 시간 변화 없음
  float sh = 0.0;
  if ( sunUV.z > 0.0 ) {
    vec2 dl = sunUV.xy - uv;
    for ( int i = 0; i < 10; i++ ) sh += step( 0.99999, texture2D( tDepth, uv + dl * ( ( float( i ) + 0.5 ) / 10.0 ) ).x );
    sh = sh / 10.0 * sunUV.z * ( 1.0 - smoothstep( 0.05, 0.75, length( dl * vec2( tanXY.x / tanXY.y, 1.0 ) ) ) );
  }
  // 하늘 픽셀에는 얹지 않는다(넓은 하늘이 통째로 밝아지지 않게). 물체 앞 공기가 두꺼울수록(멀수록) 빛줄기가 짙다
  gl_FragColor = dc < 0.99999 ? vec4( lookAt( uv, dc, zc ), zc, sh * ( 1.0 - exp( - zc / 180.0 ) ) ) : vec4( 0.0, 0.0, 6.0e4, 0.0 );
}`;
// 절반 해상도 화면 공간 반사(젖은 바닥): 장면 버퍼 알파 < 1 인 픽셀(gfx.js 가 적은 반사 세기)에서 위로 꺾인 시선을 깊이 버퍼 위로 걸어
// 처음 부딪힌 화면 색(네온·창 불빛·건물)을 가져온다. 세로로 살짝 번지게 읽어 젖은 길의 길쭉한 반사를 흉내 낸다.
// 시간에 따라 변하는 값(떨림·무작위)이 없어 깜박이지 않는다
const REFL_FRAG = /* glsl */ `
uniform highp sampler2D tDepth; uniform sampler2D tColor; uniform vec2 texel; uniform vec4 cam; uniform mat3 camRot; uniform vec2 tanXY; uniform vec3 camPos;
varying vec2 vUv;
float rhash( vec2 p ){ p = fract( p * vec2( 123.34, 456.21 ) ); p += dot( p, p + 45.32 ); return fract( p.x * p.y ); }
float rnoise( vec2 p ){ vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( rhash( i ), rhash( i + vec2( 1, 0 ) ), f.x ), mix( rhash( i + vec2( 0, 1 ) ), rhash( i + vec2( 1, 1 ) ), f.x ), f.y ); }
vec3 viewPos( vec2 uv, float d ) { float z = cam.x / ( 1.0 - d + cam.w ); return vec3( ( uv * 2.0 - 1.0 ) * tanXY * z, - z ); }
void main() {
  vec2 uv = ( floor( gl_FragCoord.xy ) * 2.0 + 0.5 ) * texel;
  vec4 c0 = texture2D( tColor, uv );
  float s = 1.0 - c0.a;
  float d = texture2D( tDepth, uv ).x;
  if ( s < 0.02 || d >= 0.99999 ) { gl_FragColor = vec4( 0.0 ); return; }
  vec3 P = viewPos( uv, d );
  vec3 W = camRot * P + camPos;
  // 위를 향한 면으로 본다(젖은 바닥). 월드에 고정된 잔물결로 법선을 살짝 흔든다(움직이지 않음)
  vec2 rp = W.xz * 0.9;
  #ifdef REFL_HQ
    // 높음(반실사): 웅덩이(s 큼)는 거의 거울, 젖은 아스팔트는 아주 잔잔한 결 — 월드에 고정된 값이라 움직이지 않는다
    float rip = mix( 0.035, 0.008, smoothstep( 0.45, 0.85, s ) );
  #else
    float rip = 0.06;
  #endif
  vec3 nw = normalize( vec3( ( rnoise( rp ) - 0.5 ) * rip, 1.0, ( rnoise( rp + 7.3 ) - 0.5 ) * rip ) );
  vec3 N = nw * camRot;
  vec3 V = normalize( P ), R = reflect( V, N );
  #ifdef REFL_HQ
    float fr = 0.3 + 0.7 * pow( 1.0 - clamp( dot( - V, N ), 0.0, 1.0 ), 2.5 );
    const int RSTEPS = 30; const float RGROW = 1.17;
  #else
    float fr = 0.18 + 0.82 * pow( 1.0 - clamp( dot( - V, N ), 0.0, 1.0 ), 3.0 );
    const int RSTEPS = 16; const float RGROW = 1.33;
  #endif
  float t = 0.35, pt = 0.0, hit = 0.0; vec2 huv = vec2( 0.0 );
  for ( int i = 0; i < RSTEPS; i++ ) {
    t = t * RGROW + 0.2;
    vec3 Q = P + R * t;
    if ( - Q.z < 0.1 ) break;
    vec2 q = ( Q.xy / - Q.z ) / tanXY * 0.5 + 0.5;
    if ( q.x < 0.0 || q.x > 1.0 || q.y < 0.0 || q.y > 1.0 ) break;
    float sd = texture2D( tDepth, q ).x;
    float dz = - Q.z - cam.x / ( 1.0 - sd + cam.w );
    if ( dz > 0.0 && dz < max( 0.8, t * 0.4 ) ) {
      // 이분 탐색으로 맞닿은 곳을 좁힌다
      float a = pt, b = t;
      #ifdef REFL_HQ
      for ( int k = 0; k < 6; k++ ) {
      #else
      for ( int k = 0; k < 4; k++ ) {
      #endif
        float m = ( a + b ) * 0.5; vec3 M = P + R * m;
        vec2 mq = ( M.xy / - M.z ) / tanXY * 0.5 + 0.5;
        float md = - M.z - cam.x / ( 1.0 - texture2D( tDepth, mq ).x + cam.w );
        if ( md > 0.0 ) b = m; else a = m;
      }
      vec3 B = P + R * b; huv = ( B.xy / - B.z ) / tanXY * 0.5 + 0.5; hit = 1.0; t = b;
      break;
    }
    pt = t;
  }
  if ( hit < 0.5 ) { gl_FragColor = vec4( 0.0 ); return; }
  float edge = smoothstep( 0.0, 0.07, huv.x ) * smoothstep( 1.0, 0.93, huv.x ) * smoothstep( 1.0, 0.88, huv.y ) * smoothstep( 0.0, 0.04, huv.y );
  #ifndef REFL_HQ
  float far = 1.0 - smoothstep( 40.0, 160.0, t );
  #endif
  float back = 1.0 - smoothstep( 0.35, 0.9, R.z );   // 카메라 쪽으로 꺾인 시선은 화면에 없는 것을 비추므로 줄인다
  #ifdef REFL_HQ
  // 높음: 젖은 아스팔트는 세로로 길고 또렷한 빛 줄기(간판·가로등이 길 위로 늘어진다), 웅덩이는 짧게(거울에 가깝게).
  // 아홉 점 가우스 가중 — 가로 방향은 번지지 않아 줄기의 색 경계가 선명하다
  float far = 1.0 - smoothstep( 70.0, 240.0, t );
  float sl = mix( 2.6 + min( t, 60.0 ) * 0.5, 0.8 + min( t, 60.0 ) * 0.06, smoothstep( 0.45, 0.85, s ) );
  vec2 sy = vec2( 0.0, texel.y * sl );
  vec3 col = texture2D( tColor, huv ).rgb * 0.2;
  col += ( texture2D( tColor, huv + sy ).rgb + texture2D( tColor, huv - sy ).rgb ) * 0.16;
  col += ( texture2D( tColor, huv + sy * 2.0 ).rgb + texture2D( tColor, huv - sy * 2.0 ).rgb ) * 0.12;
  col += ( texture2D( tColor, huv + sy * 3.2 ).rgb + texture2D( tColor, huv - sy * 3.2 ).rgb ) * 0.07;
  col += ( texture2D( tColor, huv + sy * 4.6 ).rgb + texture2D( tColor, huv - sy * 4.6 ).rgb ) * 0.05;
  col = min( col, vec3( 8.0 ) );
  gl_FragColor = vec4( col * s * fr * edge * far * back, 1.0 );
  #else
  // 세로로 길게 번진 반사(젖은 길): 위아래 다섯 점, 멀리 비친 것일수록 더 길게
  vec2 sy = vec2( 0.0, texel.y * ( 3.0 + min( t, 40.0 ) * 0.35 ) );
  vec3 col = texture2D( tColor, huv ).rgb * 0.28 + ( texture2D( tColor, huv + sy ).rgb + texture2D( tColor, huv - sy ).rgb ) * 0.22
           + ( texture2D( tColor, huv + sy * 2.2 ).rgb + texture2D( tColor, huv - sy * 2.2 ).rgb ) * 0.14;
  col = min( col, vec3( 6.0 ) );
  gl_FragColor = vec4( col * s * fr * edge * far * back, 1.0 );
  #endif
}`;
const FRAG = /* glsl */ `
${UNI}
uniform sampler2D tColor; uniform sampler2D tBloom; uniform highp sampler2D tLook; uniform vec4 lookRes;
uniform vec4 line; uniform vec3 fade; uniform vec3 ink; uniform float exposure, inkMul; uniform vec3 aoTint; uniform sampler2D tRefl; uniform float reflK;
${TONEMAP_GLSL}
${LOOK_GLSL}
vec3 toSRGB( vec3 c ) { return mix( c * 12.92, 1.055 * pow( max( c, 0.0 ), vec3( 0.41666 ) ) - 0.055, step( 0.0031308, c ) ); }
#ifdef LOOK_HALF
// 깊이 인식 업샘플: 쌍선형 한 번으로 읽고, 섞인 거리가 이 픽셀과 맞으면 그대로 쓴다(대부분의 픽셀).
// 안 맞으면(물체 경계) 둘레 2×2 중 거리가 가장 가까운 값 → 음영이 경계 너머로 번지지 않는다
vec2 lookUp( float zc ) {
  vec2 p = ( gl_FragCoord.xy - 0.5 ) * 0.5;   // 절반 해상도 텍셀 좌표 (짝수 픽셀은 절반 해상도 값과 정확히 일치)
  vec4 s = texture2D( tLook, ( p + 0.5 ) * lookRes.zw );
  if ( abs( s.z - zc ) < 0.03 * zc + 0.05 ) return s.xy;
  ivec2 b = ivec2( floor( p ) ), m = ivec2( lookRes.xy ) - 1;
  vec2 best = vec2( 0.0 ); float bd = 1.0e9;
  for ( int i = 0; i < 4; i++ ) {
    vec4 t = texelFetch( tLook, clamp( b + ivec2( i - ( i / 2 ) * 2, i / 2 ), ivec2( 0 ), m ), 0 );
    float dz = abs( t.z - zc );
    if ( dz < bd ) { bd = dz; best = t.xy; }
  }
  return best;
}
#endif
void main() {
  vec3 c = texture2D( tColor, vUv ).rgb;
  #ifdef LOOKFX
  {
    float dc = texture2D( tDepth, vUv ).x;
    if ( dc < 0.99999 ) {
      float zc = cam.x / ( 1.0 - dc + cam.w );
      #ifdef LOOK_HALF
        vec2 lk = lookUp( zc );
      #else
        vec2 lk = lookAt( vUv, dc, zc );
      #endif
      c = mix( c, c * aoTint, lk.x );
      c += sunCol.rgb * lk.y;
    }
    #ifdef LOOK_HALF
      c += sunCol.rgb * texture2D( tLook, vUv ).w * 0.6;   // 빛줄기 (부드러운 저주파라 쌍선형으로 그대로 올린다)
    #endif
  }
  #endif
  #ifdef REFL
  {
    // 젖은 바닥 반사: 절반 해상도 결과를 네 점 평균으로 부드럽게 올린다. 반사 면이 아닌 픽셀(장면 알파 1)에는 번지지 않게
    float ra = texture2D( tColor, vUv ).a;
    if ( ra < 0.995 ) {
      #ifdef REFL_HQ
      // 높음: 가로로는 번지지 않게 세로 세 점만 (줄기 가장자리가 또렷하게)
      vec2 ro = vec2( 0.0, texel.y * 1.5 );
      vec3 rc = texture2D( tRefl, vUv ).rgb * 2.0 + texture2D( tRefl, vUv + ro ).rgb + texture2D( tRefl, vUv - ro ).rgb;
      c += rc * ( 0.25 * reflK );
      #else
      vec2 ro = texel * vec2( 2.0, 1.2 );
      vec3 rc = texture2D( tRefl, vUv + vec2( ro.x, ro.y ) ).rgb + texture2D( tRefl, vUv + vec2( - ro.x, ro.y ) ).rgb
              + texture2D( tRefl, vUv + vec2( ro.x, - ro.y ) ).rgb + texture2D( tRefl, vUv - ro ).rgb;
      c += rc * ( 0.25 * reflK );
      #endif
    }
  }
  #endif
  #ifdef OUTLINE
    // 원근 깊이 값은 평면 위에서 화면 좌표에 대해 선형이므로 2차 차분이 0 이다 → 비스듬한 바닥에 가짜 선이 생기지 않는다.
    // 2차 차분(꺾임·단차)을 픽셀 각도와 1차 차분(기울기)으로 정규화해 실루엣과 꺾인 모서리를 함께 잡는다
    vec2 o = texel * line.w;
    float d0 = texture2D( tDepth, vUv ).x;
    float dl = texture2D( tDepth, vUv - vec2( o.x, 0.0 ) ).x, dr = texture2D( tDepth, vUv + vec2( o.x, 0.0 ) ).x;
    float dd = texture2D( tDepth, vUv - vec2( 0.0, o.y ) ).x, du = texture2D( tDepth, vUv + vec2( 0.0, o.y ) ).x;
    float base = cam.z * ( 1.0 - d0 + cam.w ) + 1.0e-6;       // 픽셀 각도 × (near/거리) + 깊이 양자화 여유
    float mx = abs( dl + dr - 2.0 * d0 ) / ( base + 0.5 * abs( dr - dl ) );
    float my = abs( dd + du - 2.0 * d0 ) / ( base + 0.5 * abs( du - dd ) );
    float e = smoothstep( line.y, line.z, max( mx, my ) );
    float z = cam.x / ( 1.0 - min( d0, min( min( dl, dr ), min( dd, du ) ) ) + cam.w );
    e *= line.x * mix( 1.0, fade.z, smoothstep( fade.x, fade.y, z ) );
    e *= 1.0 - 0.85 * smoothstep( 1.1, 2.2, max( c.r, max( c.g, c.b ) ) );   // 네온·발광체의 밝은 심은 선으로 덮지 않는다
    c = mix( c, c * inkMul + ink, e );
  #endif
  // 안전망: 어떤 재질이 NaN·무한대를 내도 화면이 하얗게 번쩍이지 않게 (비교가 거짓이면 버린다)
  vec3 bl = texture2D( tBloom, vUv ).rgb;
  if ( !( bl.r + bl.g + bl.b < 1.0e5 ) ) bl = vec3( 0.0 );
  if ( !( c.r + c.g + c.b < 1.0e5 ) ) c = vec3( 0.0 );
  c += bl;
  c = toonToneMap( c * exposure );
  #ifdef LOOKFX
    c = mix( c, c * c * ( 3.0 - 2.0 * c ), look.w );
    vec2 vq = ( vUv - 0.5 ) * vec2( 1.0, 0.82 );
    c *= 1.0 - look.z * smoothstep( 0.32, 0.86, length( vq ) );
  #endif
  gl_FragColor = vec4( toSRGB( c ), 1.0 );
}`;

export class PostFX {
  constructor(renderer, w, h, opt = {}) {
    this.renderer = renderer;
    // 절반 해상도 음영 버퍼는 반정밀도 부동소수 렌더 타깃이 필요하다. 없으면 예전처럼 최종 패스에서 전체 해상도로 계산
    const ex = renderer.extensions;
    this.half = !!(ex && (ex.has("EXT_color_buffer_half_float") || ex.has("EXT_color_buffer_float")));
    if (this.half) {
      this.lookRT = new THREE.WebGLRenderTarget(Math.ceil(w / 2), Math.ceil(h / 2), { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
    }
    // opt.samples: 다중 샘플 안티에일리어싱(MSAA). 타일 방식 모바일 GPU 에서는 거의 공짜로 계단 현상을 없앤다
    this.sceneRT = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthTexture: new THREE.DepthTexture(w, h), samples: opt.samples || 0 });
    this.ldrRT = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false });
    // 젖은 바닥 반사(절반 해상도). 반사 면이 있는 맵(bloom.refl)에서만 그린다
    if (this.half) this.reflRT = new THREE.WebGLRenderTarget(Math.ceil(w / 2), Math.ceil(h / 2), { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
    this.bloom = new UnrealBloomPass(new THREE.Vector2(w, h), 0.5, 0.6, 0.9);
    this.bloom.blendToInput = false;
    this.final = new THREE.ShaderMaterial({
      defines: this.half ? { OUTLINE: "", LOOKFX: "", LOOK_HALF: "" } : { OUTLINE: "", LOOKFX: "" }, toneMapped: false, depthTest: false, depthWrite: false, vertexShader: VERT, fragmentShader: FRAG,
      uniforms: {
        tColor: { value: this.sceneRT.texture }, tDepth: { value: this.sceneRT.depthTexture }, tBloom: { value: this.bloom.bloomTexture },
        tLook: { value: this.lookRT ? this.lookRT.texture : null }, lookRes: { value: new THREE.Vector4() },
        texel: { value: new THREE.Vector2(1 / w, 1 / h) }, cam: { value: new THREE.Vector4() }, line: { value: new THREE.Vector4() },
        look: { value: new THREE.Vector4() }, aoP: { value: new THREE.Vector3() }, aoTint: { value: new THREE.Color(0x4a4f78) }, camRot: { value: new THREE.Matrix3() }, tanXY: { value: new THREE.Vector2(1, 1) },
        sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunCol: { value: new THREE.Vector4(0, 0, 0, 300) },
        tRefl: { value: this.reflRT ? this.reflRT.texture : null }, camPos: { value: new THREE.Vector3() }, sunUV: { value: new THREE.Vector3() }, reflK: { value: 1 },
        fade: { value: new THREE.Vector3() }, ink: { value: new THREE.Color() }, inkMul: { value: 0.1 }, exposure: { value: 1 },
      },
    });
    this.fxaa = new THREE.ShaderMaterial({
      toneMapped: false, depthTest: false, depthWrite: false, vertexShader: VERT, fragmentShader: FXAAShader.fragmentShader,
      uniforms: { tDiffuse: { value: this.ldrRT.texture }, resolution: { value: new THREE.Vector2(1 / w, 1 / h) } },
    });
    // 절반 해상도 음영 패스: 최종 패스와 같은 유니폼 객체를 나눠 쓴다
    if (this.half) this.halfMat = new THREE.ShaderMaterial({ toneMapped: false, depthTest: false, depthWrite: false, vertexShader: VERT, fragmentShader: HALF_FRAG, uniforms: this.final.uniforms });
    if (this.half) this.reflMat = new THREE.ShaderMaterial({ toneMapped: false, depthTest: false, depthWrite: false, vertexShader: VERT, fragmentShader: REFL_FRAG, uniforms: this.final.uniforms });
    this._lookRes(w, h);
    this.quad = new FullScreenQuad(this.final);
    this.h = h;
    this.outline = true;
  }

  // 가벼운 후처리: 가장 무거운 화면 공간 음영(AO)만 뺀다. 대기 산란·색 보정·반사는 모든 기기에 그대로 (새 그래픽 기본값)
  setLite(on) {
    const f = this.final, has = "LOOK_NOAO" in f.defines;
    if (on === has) return;
    for (const m of [f, this.halfMat]) { if (!m) continue; if (on) m.defines.LOOK_NOAO = ""; else delete m.defines.LOOK_NOAO; m.needsUpdate = true; }
  }

  _lookRes(w, h) {
    if (!this.half) return;
    const lw = Math.ceil(w / 2), lh = Math.ceil(h / 2);
    this.lookRT.setSize(lw, lh);
    if (this.reflRT) this.reflRT.setSize(lw, lh);
    this.final.uniforms.lookRes.value.set(lw, lh, 1 / lw, 1 / lh);
  }

  setSize(w, h) {
    this._lookRes(w, h);
    this.sceneRT.setSize(w, h); this.ldrRT.setSize(w, h); this.bloom.setSize(w, h);
    this.final.uniforms.texel.value.set(1 / w, 1 / h);
    this.fxaa.uniforms.resolution.value.set(1 / w, 1 / h);
    this.h = h;
  }

  render(scene, camera, bloom, exposure) {
    const r = this.renderer, b = this.bloom, f = this.final, u = f.uniforms;
    r.setRenderTarget(this.sceneRT);
    r.render(scene, camera);
    b.strength = bloom.strength; b.radius = bloom.radius; b.threshold = bloom.threshold;
    b.render(r, null, this.sceneRT, 0, false);

    const on = OUTLINE.enabled && camera.isPerspectiveCamera === true && bloom.ink !== false;   // bloom.ink = false: 장면이 잉크 외곽선을 끈다(반실사 월드)
    if (on !== this.outline) { this.outline = on; if (on) f.defines.OUTLINE = ""; else delete f.defines.OUTLINE; f.needsUpdate = true; }
    const n = camera.near, far = camera.far, px = Math.max(1, Math.round((OUTLINE.thickness * this.h) / 1080));
    u.cam.value.set((far * n) / (far - n), 0, (2 / (camera.projectionMatrix.elements[5] * this.h)) * px, n / (far - n));
    u.line.value.set(OUTLINE.strength, OUTLINE.lo, OUTLINE.hi, px);
    u.fade.value.set(OUTLINE.fadeNear, OUTLINE.fadeFar, OUTLINE.farStrength);
    // bloom.outline = { color, mul }: 장면별 잉크(밤 맵은 어두운 면 위에서 밝게 보이는 선)
    const ol = bloom.outline;
    u.ink.value.set(ol ? ol.color : OUTLINE.color);
    u.inkMul.value = ol ? ol.mul : OUTLINE.mul;
    u.exposure.value = exposure;
    // 음영·대기·색 보정 (bloom.look 으로 맵별 덮어쓰기: { ao, aoTint, scatter, sunDir, sunColor, haze, vignette, contrast })
    const lk = bloom.look || {}, pe = camera.projectionMatrix.elements;
    const persp = camera.isPerspectiveCamera === true;
    u.look.value.set(persp ? lk.ao ?? LOOK.ao : 0, lk.sunDir ? lk.scatter ?? LOOK.scatter : 0, lk.vignette ?? LOOK.vignette, lk.contrast ?? LOOK.contrast);
    u.aoP.value.set(LOOK.aoRadius * pe[5] * this.h * 0.5, LOOK.aoRadius, 0);
    u.aoTint.value.set(lk.aoTint ?? 0x4a4f78);
    u.camRot.value.setFromMatrix4(camera.matrixWorld);
    u.tanXY.value.set(1 / pe[0], 1 / pe[5]);
    if (lk.sunDir) { u.sunDir.value.copy(lk.sunDir); const sc = lk.sunColor; u.sunCol.value.set(sc.r, sc.g, sc.b, lk.haze ?? 320); }
    // 빛줄기: 해가 화면 앞쪽(조금 밖까지)에 있을 때만. 세기 = bloom.look.shafts (기본 LOOK.shafts)
    u.sunUV.value.set(0, 0, 0);
    const shK = lk.shafts ?? LOOK.shafts;
    if (lk.sunDir && persp && shK > 0) {
      _sv.copy(lk.sunDir).transformDirection(camera.matrixWorldInverse);
      if (_sv.z < -0.05) {
        const sx = (_sv.x / -_sv.z) * pe[0] * 0.5 + 0.5, sy = (_sv.y / -_sv.z) * pe[5] * 0.5 + 0.5;
        const off = Math.max(Math.abs(sx - 0.5), Math.abs(sy - 0.5));
        u.sunUV.value.set(sx, sy, shK * (1 - Math.min(1, Math.max(0, (off - 0.5) / 0.6))) * Math.min(1, -_sv.z * 3));
      }
    }

    u.camPos.value.setFromMatrixPosition(camera.matrixWorld);
    // 젖은 바닥 반사: 반사 면이 있는 맵(bloom.refl)·원근 카메라에서만
    const refl = !!(this.reflRT && bloom.refl && persp);
    if (refl !== ("REFL" in f.defines)) { if (refl) f.defines.REFL = ""; else delete f.defines.REFL; f.needsUpdate = true; }
    // 높음(반실사 월드 bloom.reflHQ): 더 촘촘한 광선·또렷한 세로 줄기 반사
    const hq = refl && !!bloom.reflHQ;
    if (this.reflMat && hq !== ("REFL_HQ" in this.reflMat.defines)) { for (const m of [this.reflMat, f]) { if (hq) m.defines.REFL_HQ = ""; else delete m.defines.REFL_HQ; m.needsUpdate = true; } }
    if (refl) {
      u.reflK.value = bloom.reflK ?? 1;
      this.quad.material = this.reflMat;
      r.setRenderTarget(this.reflRT);
      this.quad.render(r);
    }
    if (this.half && "LOOKFX" in f.defines) {
      this.quad.material = this.halfMat;
      r.setRenderTarget(this.lookRT);
      this.quad.render(r);
    }
    this.quad.material = f;
    r.setRenderTarget(this.ldrRT);
    this.quad.render(r);
    this.quad.material = this.fxaa;
    r.setRenderTarget(null);
    this.quad.render(r);
  }

  dispose() {
    this.sceneRT.depthTexture.dispose(); this.sceneRT.dispose(); this.ldrRT.dispose();
    if (this.half) { this.lookRT.dispose(); this.halfMat.dispose(); this.reflRT.dispose(); this.reflMat.dispose(); }
    this.bloom.dispose(); this.final.dispose(); this.fxaa.dispose();
  }
}
