// 반실사 그래픽('높음' 품질 전용 · 모든 맵) 공용 모듈 — 맵 정의의 real: true | "<생물군계>" (BIOME)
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

// ── 생물군계 프리셋 (맵 정의 real: "<이름>") ──
//  도시("city" · real: true)는 아래 realEnv 의 도시 전용 값(색까지 새로 정함)을 쓰고, 그 밖의 맵은 맵이 정한 하늘·안개 색을 그대로 둔 채
//  '그리는 방식'만 바꾼다: 햇빛과 그늘의 대비(툰 밴드 대신 매끈한 음영이므로 채움광을 줄인다), 먼 곳의 대기, 블룸, 발광체 밝기, 화면 공간 음영
//   sun·fill: 낮의 해·채움광 배율(world.js env.toon) · hemi: 반구광 배율 · fogK: 안개 끝 거리 배율 · glow: 발광체 밝기 상한
//   sky: 반실사 하늘 셰이더를 쓸지(우주·실내는 맵 하늘 그대로) · look: 후처리(post.js) 값
export const BIOME = {
  urban:    { lift: { hemi: 1.25, exp: 1.3, sun: 1.15, fill: 0.9, ground: 0x6a76a8, ao: 0.32 }, sun: 0.8, fill: 0.2, hemi: 0.85, fogK: 0.9, glow: 1.1, sky: true, look: { contrast: 0.22, vignette: 0.2, scatter: 0.45, ao: 0.6, shafts: 0.3 } },   // 교외·옛 시가지(맵 색 그대로 · 외벽 1층 상가)
  day:      { sun: 0.8, fill: 0.2, hemi: 0.85, fogK: 0.9, glow: 1.1, sky: true, look: { contrast: 0.22, vignette: 0.18, scatter: 0.45, ao: 0.6, shafts: 0.3 } },
  desert:   { sun: 0.86, fill: 0.2, hemi: 0.8, fogK: 0.8, glow: 1.0, sky: true, look: { contrast: 0.2, vignette: 0.16, scatter: 0.6, ao: 0.55, shafts: 0.25 } },
  snow:     { sun: 0.62, fill: 0.3, hemi: 0.95, fogK: 0.8, glow: 1.1, sky: true, look: { contrast: 0.14, vignette: 0.14, scatter: 0.5, ao: 0.5 } },
  coast:    { sun: 0.8, fill: 0.2, hemi: 0.85, fogK: 0.9, glow: 1.1, sky: true, look: { contrast: 0.22, vignette: 0.18, scatter: 0.5, ao: 0.55, shafts: 0.35 } },
  forest:   { sun: 0.78, fill: 0.2, hemi: 0.8, fogK: 0.8, glow: 1.0, sky: true, look: { contrast: 0.22, vignette: 0.2, scatter: 0.5, ao: 0.65, shafts: 0.5 } },
  volcanic: { sun: 0.8, fill: 0.2, hemi: 0.75, fogK: 0.8, glow: 1.5, sky: true, look: { contrast: 0.26, vignette: 0.24, scatter: 0.4, ao: 0.65 } },
  alien:    { sun: 0.78, fill: 0.22, hemi: 0.85, fogK: 0.9, glow: 1.4, sky: true, look: { contrast: 0.22, vignette: 0.2, scatter: 0.45, ao: 0.6 } },
  indoor:   { sun: 0.7, fill: 0.2, hemi: 0.6, fogK: 0.85, glow: 1.25, sky: false, look: { contrast: 0.24, vignette: 0.3, scatter: 0.15, ao: 0.75 } },
  space:    { sun: 1.0, fill: 0.12, hemi: 0.6, fogK: 1, glow: 1.5, sky: false, space: true, look: { contrast: 0.28, vignette: 0.22, scatter: 0, ao: 0.7 } },
};
function biomeEnv(e, name) {
  const B = BIOME[name] || BIOME.day, night = !!e.night && !B.space, fog = e.fog || {};   // 우주: 낮·밤 없이 늘 강한 직사광과 짙은 그늘
  const o = Object.assign({}, e);
  if (B.sky) o.realSky = true;
  // 조명: 맵이 정한 해·반구광 값은 그대로 두고 배율만 — 밤은 달빛(방향광)을 낮추고 채움을 줄여 불빛이 대비로 살아나게
  const t0 = e.toon || {};
  o.toon = night ? Object.assign({ sun: 0.75, fill: B.space ? 0.2 : 0.56, hemi: 1 }, t0) : Object.assign({ sun: B.sun, fill: B.fill, hemi: 1 }, t0);
  o.hemi = (e.hemi ?? 0.45) * (night ? (B.lift ? B.lift.hemi : 0.72) : B.hemi);
  if (night && B.lift) {
    // 밤 교외·옛 시가지: 지면이 새까맣게 가라앉지 않게 — 달빛·하늘빛 채움을 올리고 바닥 반구색을 푸르게 들어올려 길·들판·지붕의 윤곽이 읽히게 한다(깜박임 없는 고정값)
    o.toon = Object.assign({ sun: B.lift.sun, fill: B.lift.fill, hemi: 1 }, t0);
    o.exposure = (e.exposure ?? 1) * B.lift.exp;
    o.hemiGround = new THREE.Color(e.hemiGround ?? 0x3a3048).lerp(new THREE.Color(B.lift.ground), 0.5).getHex();
    o.lift = true;
  }
  if (!B.space) {
    // 대기: 먼 곳이 안개색 속으로 물러난다 (우주는 대기 없음 — 맵 값 그대로)
    if (e.fog) o.fog = Object.assign({}, fog, { far: (fog.far ?? 900) * B.fogK, near: Math.min(fog.near ?? 120, (fog.far ?? 900) * B.fogK * 0.2) });
    if (B.sky && !night) o.cloud = Math.min(e.cloud ?? 0.5, name === "snow" ? 0.8 : 0.62);
  }
  o.glow = Math.min(e.glow ?? 2.4, night ? Math.max(B.glow, 1.5) : B.glow);                    // 발광 상자: 햇빛·실내등 아래 화면 밝기 정도로 (만화풍 발광 블록 없음)
  o.windowGlow = e.windowGlow ?? (night ? 1.15 : 0.4);
  o.bloom = Object.assign(night ? { strength: 0.78, radius: 0.82, threshold: 0.7 } : { strength: 0.26, radius: 0.6, threshold: 0.92 }, e.bloom || {});
  o.look = Object.assign({}, B.look, night ? { scatter: Math.min(B.look.scatter, 0.2), shafts: 0 } : null, e.look || {});
  if (night && B.lift && !(e.look && e.look.ao != null)) o.look.ao = B.lift.ao;   // 밤 교외: 화면 공간 음영을 줄여 지면이 숯처럼 가라앉지 않게
  return o;
}

// 맵 env 를 반실사용으로 덮어쓴다 (낮·밤 구분은 그대로). 돌려주는 값은 새 객체. biome: 맵 정의 real 값(true·"city" = 도시)
export function realEnv(e, biome = "city") {
  if (biome !== "city" && biome !== true) return biomeEnv(e, biome);
  const night = !!e.night, fog = e.fog || {};
  const o = Object.assign({}, e, { realSky: true });
  if (night) {
    // 밤: 비 갠 직후의 낮게 깔린 구름과 젖은 공기 — 보라 기운을 빼고 짙은 청회색, 지평선엔 옅은 나트륨빛 번짐(별 없음)
    o.fog = Object.assign({}, fog, { color: 0x151a25, near: Math.min(fog.near ?? 110, 45), far: Math.min(fog.far ?? 860, 560) });
    o.sky = Object.assign({}, e.sky, { top: 0x04060b, horizon: 0x1d2230, bottom: 0x0a0c12 });
    o.horizonGlow = 0x2e2a2c; o.stars = false;
    o.cloud = 0.8; o.cloudLit = 0x2c303c; o.cloudDark = 0x0a0c13;
    // 빛 둘레의 습한 번짐(블룸 반경을 넓게, 문턱을 조금 낮게) — 값은 고정
    o.bloom = Object.assign({ strength: 0.9, radius: 0.86, threshold: 0.66 }, e.bloom || {});
    o.look = Object.assign({ contrast: 0.22, vignette: 0.28, ao: 0.55, aoTint: 0x1a2030 }, e.look || {});
    o.windowGlow = (e.windowGlow ?? 1.15) * 1.05;
    // 주변광을 낮추고 색을 뺀다: 외벽은 어둡게 가라앉고 창·간판·가로등 불빛이 대비로 살아난다
    o.hemi = 0.42; o.hemiSky = 0x44506a; o.hemiGround = 0x28282e; o.sunColor = 0x8e9cc0;
    o.toon = Object.assign({ sun: 0.6, fill: 0.3, hemi: 1 }, e.toon || {});
    o.wet = e.wet ?? 0.8; o.reflK = e.reflK ?? 1.3;   // 젖은 길: 웅덩이와 세로 빛 줄기 반사 (gfx.js · post.js)
  } else if ((e.sunDir && e.sunDir[1] < 0.4) || (e.cloud ?? 0.5) >= 0.8) {
    // 해 질 녘·새벽·흐린 날(작전 단계 변형): 시간대 색은 그대로 두고 대기만 짙게
    o.fog = Object.assign({}, fog, { color: fog.color ?? 0xaebccb, near: Math.min(fog.near ?? 260, 110), far: Math.min(fog.far ?? 1500, 980) });
    o.look = Object.assign({ contrast: 0.18, vignette: 0.2, scatter: 0.38 }, e.look || {});
  } else {
    // 낮: 남서쪽에서 낮게 드는 따뜻한 햇빛(대로를 비스듬히 가로지르는 긴 그림자), 짙푸른 하늘과 또렷한 뭉게구름, 먼 빌딩은 푸른 대기 속으로 물러난다
    const sd = new THREE.Vector3(-0.72, 0.36, 0.58).normalize();
    o.sunDir = [sd.x, sd.y, sd.z]; o.sunColor = 0xffd29a; o.sun = 3.6;
    o.hemi = 0.34; o.hemiSky = 0x8eaee6; o.hemiGround = 0x6a5a48;
    o.toon = Object.assign({ sun: 0.8, fill: 0.18, hemi: 1 }, e.toon || {});   // 해 받는 면과 그늘 면의 대비 약 3:1
    o.fog = Object.assign({}, fog, { color: 0xb2c4da, near: Math.min(fog.near ?? 260, 120), far: Math.min(fog.far ?? 1500, 1250) });
    o.sky = Object.assign({}, e.sky, { top: 0x2860c0, horizon: 0xc4d6ea, bottom: 0x98a6b4 });
    o.horizonGlow = 0x1c1810;
    o.cloud = 0.55; o.cloudLit = 0xfff7ec; o.cloudDark = 0x8a96aa;
    o.bloom = Object.assign({ strength: 0.24, radius: 0.6, threshold: 0.93 }, e.bloom || {});
    o.look = Object.assign({ contrast: 0.26, vignette: 0.18, scatter: 0.5, ao: 0.6, aoTint: 0x3a4a6c, shafts: 0.35 }, e.look || {});
    o.exposure = e.exposure ?? 1.04;
    o.glow = Math.min(e.glow ?? 2.4, 1.0);   // 낮: 네온·발광체는 햇빛 아래 화면 밝기 정도로
    o.windowGlow = 0.4; o.reflK = e.reflK ?? 0.42;   // 낮의 젖은 길 반사는 은은하게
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
