// 반실사 그래픽(시범: 네온 시티 · '높음' 품질 전용) 공용 모듈
//  · 맵 정의에 real: true 가 있고 품질이 '높음'일 때만 World 가 켠다(world.real). 휴대폰·보통·낮음은 예전 모습·비용 그대로
//  · 외벽: 텍스처 대신 절차적 창문 셰이더 — 움푹 들어간 창(시차로 창 둘레 벽 두께가 보임), 창틀·가로대, 층 사이 띠,
//    창 안쪽 방(실내 매핑: 뒷벽·옆벽·바닥·천장이 시점에 따라 입체로 보인다), 켜진 방·꺼진 방·블라인드가 칸마다 다르다
//  · 조명·하늘·안개 조절값(realEnv): 낮·밤 변형을 그대로 두고 대기를 짙게, 구름은 부드러운 층운으로
//  · 깜박임 없음: 시간에 따라 변하는 값이 하나도 없다. 먼 창은 칸 평균으로 흐려져 잔물결처럼 반짝이지 않는다
import * as THREE from "../vendor/three.module.min.js";

// ── 조절값 ──
export const REAL = {
  litNight: 0.4,   // 밤에 불 켜진 방 비율
  litDay: 0.22,    // 낮에 불 켜진 방 비율
  recess: 0.085,   // 창이 벽면에서 들어간 깊이(칸 크기 기준, 칸 = 3m → 약 0.26m)
  room: 1.25,      // 방 깊이(칸 크기 기준)
};

// 맵 env 를 반실사용으로 덮어쓴다 (낮·밤 구분은 그대로). 돌려주는 값은 새 객체
export function realEnv(e) {
  const night = !!e.night, fog = e.fog || {};
  const o = Object.assign({}, e, { realSky: true });
  if (night) {
    // 밤: 도시 불빛에 물든 낮은 구름과 지평선 빛 공해, 더 짙고 푸른 대기
    o.fog = Object.assign({}, fog, { color: 0x1c1d33, near: Math.min(fog.near ?? 110, 55), far: Math.min(fog.far ?? 860, 620) });
    o.sky = Object.assign({}, e.sky, { top: 0x05070f, horizon: 0x2c2440, bottom: 0x0b0c16 });
    o.horizonGlow = 0x4a2a3a;
    o.cloud = 0.62; o.cloudLit = 0x3b3554; o.cloudDark = 0x0e1020;
    o.bloom = Object.assign({ strength: 0.82, radius: 0.78, threshold: 0.72 }, e.bloom || {});
    o.look = Object.assign({ contrast: 0.2, vignette: 0.26, ao: 0.55, aoTint: 0x22243e }, e.look || {});
    o.windowGlow = (e.windowGlow ?? 1.15) * 1.05;
    // 주변광을 낮추고 색을 뺀다: 외벽은 어둡게 가라앉고 창·간판·가로등 불빛이 대비로 살아난다
    o.hemi = 0.5; o.hemiSky = 0x4c5470; o.hemiGround = 0x2c2830; o.sunColor = 0x9fb0e0;
    o.toon = Object.assign({ sun: 0.75, fill: 0.32, hemi: 1 }, e.toon || {});
  } else {
    // 낮: 옅은 스모그가 낀 도시 하늘, 먼 빌딩은 푸른 회색으로 물러난다
    o.fog = Object.assign({}, fog, { color: 0xaebccb, near: Math.min(fog.near ?? 260, 110), far: Math.min(fog.far ?? 1500, 980) });
    o.sky = Object.assign({}, e.sky, { top: 0x4f7fbf, horizon: 0xd2dce6, bottom: 0xa2adb8 });
    o.cloud = 0.5; o.cloudLit = 0xf4f6fa; o.cloudDark = 0x9aa4b4;
    o.look = Object.assign({ contrast: 0.18, vignette: 0.2, scatter: 0.38 }, e.look || {});
  }
  return o;
}

// 외벽 셰이더에 쓰는 공유 유니폼 (한 번에 월드 하나)
export const RU = { glow: { value: 1 }, lit: { value: REAL.litNight } };
export function bindReal(e) { RU.glow.value = e.windowGlow ?? (e.night ? 1.15 : 0.55); RU.lit.value = e.night ? REAL.litNight : REAL.litDay; }

const f3 = (v) => (+v).toFixed(3);

// 툰 재질(world.js std)의 extend 안에서 surfaceExtend 보다 먼저 부른다.
// UV 는 상자 면마다 '미터 / tile' 이고 예전 외벽 텍스처는 tile 하나에 8칸이었다 → 칸 = uv × 8 (tile 24 이면 3m 칸)
export function facadeExtend(sh) {
  sh.uniforms.uRfGlow = RU.glow; sh.uniforms.uRfLit = RU.lit;
  sh.vertexShader = sh.vertexShader
    .replace("#include <common>", "#include <common>\nvarying vec2 vRfUv;")
    .replace("#include <begin_vertex>", "#include <begin_vertex>\nvRfUv = uv;");
  sh.fragmentShader = "#define RF_FACADE\n" + sh.fragmentShader
    .replace("#include <common>", `#include <common>
varying vec2 vRfUv; uniform float uRfGlow, uRfLit;
float rfH( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * 0.1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
// 경계가 부드러운 사각형 안쪽 판정 (w: 화면 픽셀 크기만큼 흐리게 → 계단·반짝임 없음)
float rfBox( vec2 p, vec2 lo, vec2 hi, float w ) { vec2 a = smoothstep( lo - w, lo + w, p ) * ( 1.0 - smoothstep( hi - w, hi + w, p ) ); return a.x * a.y; }`)
    .replace("#include <map_fragment>", `
  float rfGlass = 0.0; vec3 rfEmit = vec3( 0.0 );
  {
    vec3 rP = - vViewPosition;
    vec3 rN = cross( dFdx( rP ), dFdy( rP ) ); rN /= max( length( rN ), 1.0e-8 );
    vec3 rNw = inverseTransformDirection( rN, viewMatrix );
    vec2 rC = vRfUv * 8.0;
    float rFw = max( max( fwidth( rC.x ), fwidth( rC.y ) ), 1.0e-4 );
    // (미분은 분기 밖에서 — 픽셀마다 다른 조건 안의 dFdx 는 정의되지 않는다)
    vec3 dp1 = dFdx( rP ), dp2 = dFdy( rP ); vec2 du1 = dFdx( vRfUv ), du2 = dFdy( vRfUv );
    if ( abs( rNw.y ) > 0.6 ) {
      // 지붕·처마 밑: 창 없이 콘크리트
      diffuseColor.rgb *= 0.82 + 0.1 * rfH( floor( rC * 0.5 ) );
    } else {
      // 접선 공간: 화면 미분으로 uv 방향을 구한다 (상자·원통 모두)
      vec3 dp2p = cross( dp2, rN ), dp1p = cross( rN, dp1 );
      vec3 rT = dp2p * du1.x + dp1p * du2.x, rB = dp2p * du1.y + dp1p * du2.y;
      rT /= max( length( rT ), 1.0e-8 ); rB /= max( length( rB ), 1.0e-8 );
      vec3 rV = normalize( vViewPosition );
      vec3 Vt = vec3( dot( rV, rT ), dot( rV, rB ), max( dot( rV, rN ), 0.08 ) );
      vec2 id = floor( rC ), f = fract( rC );
      float h1 = rfH( id ), h2 = rfH( id + 17.3 ), h3 = rfH( id + 41.9 ), hf = rfH( vec2( id.y, 3.0 ) );
      // 창 개구부(칸 안 좌표). 층마다 아래 띠(창턱 벽)와 위 띠(층 사이 슬래브)
      vec2 lo = vec2( 0.13, 0.24 ), hi = vec2( 0.87, 0.86 );
      float aw = rFw * 0.9;
      float open = rfBox( f, lo, hi, aw );
      // 시차: 창유리 면은 벽보다 recess 만큼 안쪽 → 시선이 그 면에 닿는 곳
      vec2 g = f - Vt.xy / Vt.z * ${f3(REAL.recess)};
      float onGlass = rfBox( g, lo, hi, aw );
      // ① 벽(패널): 층 사이 띠는 살짝 밝고, 칸 경계에 패널 줄눈
      float band = 1.0 - smoothstep( 0.86, 0.9, f.y ) * ( 1.0 - smoothstep( 0.97, 1.0, f.y ) );
      float joint = 1.0 - ( 1.0 - smoothstep( 0.0, aw + 0.012, f.x ) ) * 0.35 - ( 1.0 - smoothstep( 0.0, aw + 0.01, abs( f.y - 0.93 ) ) ) * 0.3;
      vec3 wallC = vec3( ( 0.9 + ( hf - 0.5 ) * 0.06 ) * joint * mix( 1.08, 1.0, band ) );
      // ② 창 둘레 벽 두께(헛창 면): 아래(창턱 윗면)는 밝고 위(인방 밑면)는 어둡다
      float sill = 1.0 - smoothstep( lo.y - aw, lo.y + aw, g.y ), head = smoothstep( hi.y - aw, hi.y + aw, g.y );
      vec3 revC = vec3( mix( 0.5, mix( 0.25, 1.02, sill ), max( sill, head ) ) );
      // ③ 유리 + 안쪽 방
      vec2 q = ( g - lo ) / ( hi - lo );                      // 개구부 안 0..1
      float frame = max( 1.0 - smoothstep( 0.0, aw * 2.0 + 0.012, abs( q.x - 0.5 ) * ( hi.x - lo.x ) ),
                         1.0 - smoothstep( 0.0, aw * 2.0 + 0.01, abs( q.y - 0.74 ) * ( hi.y - lo.y ) ) );   // 세로 창살·가로대
      frame = max( frame, 1.0 - rfBox( q, vec2( 0.025 ), vec2( 0.975 ), aw * 1.5 ) );                     // 창틀
      // 실내 매핑: 방 = 칸 폭 × 층 높이 × 깊이, 시선이 처음 닿는 면
      vec3 o = vec3( g.x, g.y - 0.02, 0.0 ), d = - Vt;
      vec2 tw = vec2( d.x > 0.0 ? ( 1.0 - o.x ) / max( d.x, 1.0e-4 ) : o.x / max( - d.x, 1.0e-4 ),
                      d.y > 0.0 ? ( 1.0 - o.y ) / max( d.y, 1.0e-4 ) : max( o.y, 0.0 ) / max( - d.y, 1.0e-4 ) );
      float tb = ${f3(REAL.room)} / max( - d.z, 0.05 );
      float t = min( tb, min( tw.x, tw.y ) );
      vec3 hp = o + d * t;
      float dep = clamp( - hp.z / ${f3(REAL.room)}, 0.0, 1.0 );
      float shade = t == tb ? 0.55 : t == tw.y ? ( d.y > 0.0 ? 0.95 : 0.2 ) : 0.36;
      // 뒷벽의 가구 실루엣(책상·선반)과 천장 조명 줄
      if ( t == tb ) shade *= 1.0 - 0.45 * step( hp.y, 0.28 + h3 * 0.12 ) * step( abs( hp.x - 0.3 - h2 * 0.4 ), 0.22 + h1 * 0.1 );
      float lamp = t == tw.y && d.y > 0.0 ? smoothstep( 0.08, 0.0, abs( hp.x - 0.5 ) ) * smoothstep( 0.0, 0.2, dep ) : 0.0;
      shade *= 1.0 - dep * 0.45;
      // 켜진 방: 전구색·형광등·드물게 색 조명. 꺼진 방: 아주 어둡게(유리 반사가 대신 보인다)
      float isLit = step( h1, uRfLit );
      vec3 lc = h2 < 0.55 ? vec3( 1.0, 0.7, 0.4 ) : h2 < 0.88 ? vec3( 0.72, 0.84, 1.0 ) : h2 < 0.94 ? vec3( 0.4, 0.95, 0.9 ) : vec3( 1.0, 0.45, 0.75 );
      vec3 room = isLit * lc * ( shade + lamp * 1.4 ) * ( 0.4 + h3 * 0.6 );
      // 블라인드: 켜진 방의 일부는 위에서부터 내려와 있다 (빛이 비쳐 은은하게)
      float bl = step( h3, 0.4 ) * step( 1.0 - ( 0.2 + h2 * 0.7 ), q.y );
      float slat = 0.75 + 0.25 * smoothstep( 0.3, 0.7, abs( fract( q.y * 22.0 ) - 0.5 ) * 2.0 ) ;
      room = mix( room, isLit * lc * 0.42 * slat + ( 1.0 - isLit ) * vec3( 0.02 ), bl );
      // 먼 창: 칸마다 다른 값이 픽셀보다 작아지면 평균으로 (반짝임 방지)
      float far = smoothstep( 0.35, 0.9, rFw );
      room = mix( room, vec3( 0.86, 0.74, 0.58 ) * uRfLit * 0.4, far );
      frame = mix( frame, 0.12, far );
      vec3 glassC = mix( vec3( 0.06, 0.075, 0.1 ), vec3( 0.2 ), frame );
      // 합성: 벽 / 헛창 면 / 유리
      float mGlass = open * onGlass, mRev = open * ( 1.0 - onGlass );
      diffuseColor.rgb *= wallC * ( 1.0 - open ) + revC * mRev + glassC * mGlass;
      rfGlass = mGlass * ( 1.0 - frame );
      rfEmit = room * rfGlass * uRfGlow;
    }
  }`)
    .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n  totalEmissiveRadiance += rfEmit;");
}
