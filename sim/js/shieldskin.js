// 보호막 표현: 커다란 반투명 공 대신, 차체 장갑 위에 덧붙는 육각 강판 (사용자 요청 "쉴드도 실사 형식으로 장갑에 붙어있는 형태로")
// - 모델의 큰 부품과 같은 지오메트리를 아주 조금만 부풀려 겹치고, 육각 칸 가운데 일부에만 판을 그린다 → 몸체 윤곽·색이 그대로 보인다
// - 판 둘레 틈에만 푸른 빛이 가늘게 새어 나온다 (밝기 고정 — 깜빡임 없음). 풀리면 판이 한 장씩 떨어져 나간다
// - dir 를 주면 그 방향을 보는 면에만 붙는다 (방패 로봇의 앞면)
// 사용: const k = shieldSkin(actor); k.visible = false; k.dispose();   한 모델에 여럿이 붙여도 판은 한 겹만 그린다
import * as THREE from "../vendor/three.module.min.js";

const VERT = /* glsl */ `
uniform float uOff; uniform vec3 uScl;
varying vec3 vP, vN, vW, vV;
#include <common>
#include <fog_pars_vertex>
void main() {
  vP = position * uScl; vN = normal;
  vW = normalize( mat3( modelMatrix ) * ( normal / ( uScl * uScl ) ) );
  vec4 mvPosition = modelViewMatrix * vec4( position + normal * uOff / uScl, 1.0 );
  vV = normalize( ( vec4( -mvPosition.xyz, 0.0 ) * viewMatrix ).xyz );
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const FRAG = /* glsl */ `
uniform float uCell, uK, uCover, uDmg; uniform vec3 uDir;
varying vec3 vP, vN, vW, vV;
#include <common>
#include <fog_pars_fragment>
float h1( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
void main() {
  vec3 a = abs( vN ); vec2 q; float face;
  if ( a.x > a.y && a.x > a.z ) { q = vP.zy; face = vN.x > 0.0 ? 1.0 : 2.0; }
  else if ( a.y > a.z ) { q = vP.xz; face = vN.y > 0.0 ? 3.0 : 4.0; }
  else { q = vP.xy; face = vN.z > 0.0 ? 5.0 : 6.0; }
  q /= uCell;
  // 육각 칸: 중심까지의 벡터 g, 가장자리까지의 거리 e (0 = 이음새)
  const vec2 s = vec2( 1.0, 1.7320508 );
  vec4 c = floor( vec4( q, q - vec2( 0.5, 1.0 ) ) / s.xyxy ) + 0.5;
  vec4 h = vec4( q - c.xy * s, q - ( c.zw + 0.5 ) * s );
  bool f = dot( h.xy, h.xy ) < dot( h.zw, h.zw );
  vec2 g = f ? h.xy : h.zw, id = ( f ? c.xy : c.zw + 0.5 ) + face * 17.0;
  vec2 b = abs( g ); float e = 0.5 - max( dot( b, s * 0.5 ), b.x );
  float r = h1( id );
  bool front = dot( uDir, uDir ) > 0.5;
  if ( front ? dot( vW, uDir ) < 0.3 : r > uCover ) discard;
  float w = h1( id + 5.1 ) - uDmg;                         // 맞은 만큼 판이 떨어져 나간다. 곧 떨어질 판은 달아올라 있다
  if ( uDmg > 0.0 && w < 0.0 ) discard;
  float hot = uDmg > 0.0 ? 1.0 - smoothstep( 0.0, 0.16, w ) : 0.0;
  if ( h1( id + 3.7 ) > uK * 1.02 ) discard;              // 붙고 떨어질 때 판 단위로
  float aa = fwidth( e ) + 1e-4, plate = smoothstep( 0.035 - aa, 0.035 + aa, e );
  // 강판: 판마다 조금 다른 회청색, 비스듬히 깎인 테두리, 볼트
  vec3 n = normalize( vW ), L = normalize( vec3( 0.45, 0.8, 0.35 ) ), v = normalize( vV );
  float bev = 1.0 - smoothstep( 0.035, 0.11, e ), lit = 0.42 + 0.58 * max( dot( n, L ), 0.0 );
  vec3 col = mix( vec3( 0.030, 0.037, 0.046 ), vec3( 0.075, 0.088, 0.105 ), h1( id + 9.1 ) ) * lit;
  col += bev * vec3( 0.07, 0.085, 0.10 ) * ( 0.35 + 0.65 * clamp( g.y * 1.6 + 0.4, 0.0, 1.0 ) );
  col += pow( max( dot( n, normalize( L + v ) ), 0.0 ), 34.0 ) * 0.08;
  float bolt = length( vec2( abs( g.x ), abs( g.y ) - 0.36 ) );
  col *= mix( 0.45, 1.0, smoothstep( 0.03, 0.05, bolt ) );
  col = mix( mix( vec3( 0.03, 0.16, 0.36 ), vec3( 0.75, 0.2, 0.03 ), hot ), col * ( 1.0 - 0.45 * hot ), plate );         // 틈의 빛
  gl_FragColor = vec4( col, mix( 0.8, 0.96, plate ) );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

const _s = new THREE.Vector3(), _sz = new THREE.Vector3(), _box = new THREE.Box3(), _b = new THREE.Box3();
const ZERO = new THREE.Vector3();
const LIVE = new WeakMap();   // 모델 → 붙어 있는 판

function usable(o) {
  const m = o.material, g = o.geometry;
  return o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh && !o.userData.glowShell && m && !Array.isArray(m) && !m.transparent && m.visible !== false && !m.isMeshBasicMaterial
    && g && g.attributes.position && g.attributes.normal && g.attributes.position.count > 11;
}

// 액터가 화면에 실제로 보이는 모델
export function visualOf(a) {
  if (a.isObject3D) return a;
  const m = a.model;
  if (m && (m.isMesh || m.children.length)) return m;
  return (a.unit && a.unit.group) || m || null;
}

function mat(n, cell, cover, off, dir) {
  n.getWorldScale(_s);
  const m = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, transparent: true, fog: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2,
    uniforms: Object.assign(THREE.UniformsUtils.clone(THREE.UniformsLib.fog), { uOff: { value: off }, uScl: { value: new THREE.Vector3(Math.abs(_s.x) || 1, Math.abs(_s.y) || 1, Math.abs(_s.z) || 1) }, uCell: { value: cell }, uK: { value: 0 }, uCover: { value: cover }, uDmg: { value: 0 }, uDir: { value: dir || ZERO } }) });
  m.name = "shieldSkin";
  return m;
}

class Skin {
  constructor(vis, o) {
    this.vis = vis; this.k = 0; this.t = 0; this.on = new Set(); this.sh = []; this.dir = o.dir || null;
    vis.updateWorldMatrix(true, true);
    const L = []; _box.makeEmpty();
    const walk = (n) => {
      if (n.userData.noGlow || n.visible === false) return;
      if (usable(n)) {
        if (!n.geometry.boundingBox) n.geometry.computeBoundingBox();
        _b.copy(n.geometry.boundingBox).applyMatrix4(n.matrixWorld); _box.union(_b);
        L.push([n, _b.getSize(_sz).lengthSq()]);
      }
      for (const c of n.children) walk(c);
    };
    walk(vis);
    if (!L.length) {   // 빛나는 약점(코어)처럼 강판을 댈 차체가 없으면: 약점만 감싸는 닫힌 장갑 덮개
      const s = new THREE.Mesh(new THREE.IcosahedronGeometry(o.r || 2.6, 3), mat(vis, 0.95, 0.85, 0, this.dir));
      this.own = s.geometry; this.add(vis, s); return;
    }
    const R = _box.getSize(_sz).length() * 0.5;
    L.sort((p, q) => q[1] - p[1]);
    const cell = o.cell || Math.min(4, Math.max(0.34, R * 0.13));
    for (const [n, d] of L.slice(0, o.max || 14)) {
      if (d < L[0][1] * 0.02) break;
      this.add(n, new THREE.Mesh(n.geometry, mat(n, cell, o.cover || 0.42, Math.min(0.22, 0.012 + R * 0.007), this.dir)));
    }
  }
  add(n, s) {
    s.userData.glowShell = s.userData.keep = true; s.raycast = () => {}; s.matrixAutoUpdate = false; s.renderOrder = 1;
    s.onBeforeRender = () => this.tick();
    n.add(s); this.sh.push(s);
  }
  // 그려질 때만 진행한다 (0.6초에 걸쳐 붙고 떨어진다)
  tick() {
    const t = performance.now(); if (t === this.t) return;
    const dt = this.t ? Math.min(0.05, (t - this.t) / 1000) : 0; this.t = t;
    const g = this.on.size ? 1 : 0; if (this.k === g) return;
    this.k = g > this.k ? Math.min(1, this.k + dt / 0.6) : Math.max(0, this.k - dt / 0.6);
    for (const s of this.sh) { s.material.uniforms.uK.value = this.k; }
    if (!g && this.k === 0) this.drop();
  }
  drop() { for (const s of this.sh) { s.visible = false; } this.off = true; }
  wake() { this.t = 0; if (this.off) { this.off = false; for (const s of this.sh) s.visible = true; } }
  free() { for (const s of this.sh) { s.removeFromParent(); s.material.dispose(); } if (this.own) this.own.dispose(); this.sh.length = 0; LIVE.delete(this.vis); }
}

export function shieldSkin(a, o = {}) {
  const vis = o.root || visualOf(a); if (!o.r && a.radius) o.r = Math.min(4, a.radius);
  let S = vis && LIVE.get(vis);
  if (vis && !S) { S = new Skin(vis, o); LIVE.set(vis, S); }
  if (S) S.users = (S.users || 0) + 1;
  const id = {};
  let v = false, dead = false;
  const H = {
    get visible() { return v; },
    set visible(x) { x = !!x; if (x === v || dead) return; v = x; if (!S) return; if (x) { S.on.add(id); S.wake(); } else S.on.delete(id); },
    get dir() { return S && S.dir; },
    // 버티는 힘: hp 가 있으면 맞을수록 판이 떨어지고 0 이 되면 깨진다(brk). 없으면 튕겨 내기만 한다 (combat.js _plateHit)
    hp: o.hp || 0, max: o.hp || 0, brk: o.brk || null, front: o.dir || null,
    wear(k) { if (S) for (const s of S.sh) s.material.uniforms.uDmg.value = k; },
    dispose() { if (dead) return; H.visible = false; dead = true; if (S && !--S.users) S.free(); },
  };
  H.visible = true;
  if (!a.isObject3D) (a.plates || (a.plates = [])).push(H);
  return H;
}
