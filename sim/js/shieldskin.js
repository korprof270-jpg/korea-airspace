// 보호막 표현: 평소에는 아무것도 보이지 않다가, 맞는 순간 맞은 자리에만 육각 조각들이 떠올라 막아 낸다 (사용자 요청 "맞은 부분이 육각 쉴드 형식으로 해당 위치에 보이게")
// - 조각은 맞은 점에서 바깥으로 번지며 나타나고, 그만 맞으면 하나씩 사라진다. 계속 맞는 동안은 그대로 버틴다 (깜빡임 없음)
// - 테두리만 또렷하고 속은 거의 비어 있어 적의 몸을 가리지 않는다
// - 닳은 보호막은 조각이 군데군데 빠져 있고, 깨지면 육각 파편이 흩어진다
// 쓰임: HexHits = 그리는 쪽 (fx.js 가 하나, 함대전 SpaceBattle 이 하나) · shieldSkin(actor) = 보호막이 켜져 있다는 표식과 버티는 힘 (combat.js _plateHit)
import * as THREE from "../vendor/three.module.min.js";

const HEX = /* glsl */ `
float h1( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
// 육각 칸: g = 칸 가운데서의 벡터, id = 칸 번호(가운데 좌표), e = 이음새까지 거리
void hexAt( vec2 q, out vec2 g, out vec2 id, out float e ) {
  const vec2 s = vec2( 1.0, 1.7320508 );
  vec4 c = floor( vec4( q, q - vec2( 0.5, 1.0 ) ) / s.xyxy ) + 0.5, h = vec4( q - c.xy * s, q - ( c.zw + 0.5 ) * s );
  bool f = dot( h.xy, h.xy ) < dot( h.zw, h.zw ); g = f ? h.xy : h.zw; id = q - g; vec2 b = abs( g ); e = 0.5 - max( dot( b, s * 0.5 ), b.x );
}`;
const VERT = /* glsl */ `
attribute vec4 iA; attribute vec4 iB; attribute vec3 iC;
varying vec2 vQ; varying vec4 vA, vB; varying vec3 vC;
void main() {
  vQ = position.xy; vA = iA; vB = iB; vC = iC;
  vec3 p = position; p.z -= iB.z * dot( p.xy, p.xy );
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4( p, 1.0 );
}`;
// iA = (나타난 정도 0~1, 남은 정도 0~1, 씨앗, 닳은 정도) · iB = (가로 칸 수, 진하기, 휜 정도, 1 이면 파편 한 장)
const FRAG = /* glsl */ `
varying vec2 vQ; varying vec4 vA, vB; varying vec3 vC;
${HEX}
void main() {
  float rise, r = length( vQ ), e, sd = floor( vA.z + 0.5 ); vec2 g, id;
  if ( vB.w > 0.5 ) { vec2 b = abs( vQ * 0.56 ); e = 0.5 - max( dot( b, vec2( 0.5, 0.8660254 ) ), b.x ); if ( e < 0.0 ) discard; rise = vA.y; r = 0.3; }
  else {
    hexAt( vQ * vB.x + sd * vec2( 0.31, 0.17 ), g, id, e );
    float d = length( id - sd * vec2( 0.31, 0.17 ) ) / vB.x, k = h1( floor( ( id ) * 4.0 + 0.5 ) + sd );
    if ( d + k * 0.34 > 1.0 || k * 0.9 + d * 0.1 < vA.w * 0.6 ) discard;                       // 가장자리는 들쭉날쭉 · 닳으면 군데군데 빠진다
    rise = smoothstep( 0.0, 0.45, vA.x * 1.45 - d ) * smoothstep( 0.0, 0.4, vA.y * 1.4 - k * 0.6 - d * 0.4 );   // 가운데부터 번지고, 바깥부터 하나씩 사라진다
    r = d;
  }
  float aa = fwidth( e ) + 1e-4, gap = smoothstep( 0.02, 0.02 + aa, e ), line = gap * ( 1.0 - smoothstep( 0.065, 0.065 + aa * 1.5, e ) ), glow = gap * exp( - e * 13.0 );
  float a = ( line * 0.85 + glow * 0.34 + gap * 0.08 ) * ( 1.0 - 0.5 * r ) * rise * vB.y;
  if ( a < 0.004 ) discard;
  gl_FragColor = vec4( mix( vC, vec3( 1.0 ), line * 0.3 ), a );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const V3 = THREE.Vector3, Z = new V3(0, 0, 1), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _s = new V3(), _p = new V3(), _n = new V3(), _u = new V3();
const RISE = 0.3, HOLD = 0.35, FADE = 0.7;   // 번지는 시간 · 마지막으로 맞은 뒤 버티는 시간 · 사라지는 시간

export class HexHits {
  constructor(scene, max = 48) {
    this.max = max; this.L = []; this.S = []; this.t = 0;
    const g = new THREE.PlaneGeometry(2, 2, 8, 8), at = (k, n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * n), n); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a; };
    this.A = at("iA", 4); this.B = at("iB", 4); this.C = at("iC", 3);
    this.mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    this.m = new THREE.InstancedMesh(g, this.mat, max); this.m.count = 0; this.m.visible = false; this.m.frustumCulled = false; this.m.renderOrder = 18; this.m.raycast = () => {}; this.m.userData.keep = this.m.userData.toonDone = this.m.userData.glowShell = true;
    scene.add(this.m);
  }
  // key: 누구의 보호막인가 (같은 자리에 또 맞으면 새로 그리지 않고 그 조각을 이어 간다)
  // p · n: 자리와 바깥 방향 — frame(key, p, n) 을 주면 그 물체에 붙은 좌표, 아니면 key.pos 에서의 거리
  hit(key, p, n, r, col, o = {}) {
    let near = null, own = 0, old = null;
    for (const h of this.L) { if (h.key !== key) continue; own++; if (!old || h.last < old.last) old = h; const d = h.p.distanceTo(p); if (d < (o.near || Math.max(r, h.r)) * 0.6 && (!near || d < near.p.distanceTo(p))) near = h; }
    if (near) { if (this.t - near.last > HOLD) near.out = Math.max(near.out, 0); near.last = this.t; near.wear = o.wear || 0; return near; }
    if (own >= (o.own || 4)) { old.last = Math.min(old.last, this.t - HOLD); if (own > (o.own || 4) + 1) return null; }
    if (this.L.length >= this.max - 12) return null;
    const h = { key, p: p.clone(), n: n.clone(), r, col: new THREE.Color(col), born: this.t, last: this.t, out: 1, seed: 1 + Math.floor(Math.random() * 60), wear: o.wear || 0, a: o.a || 1.1, cells: o.cells || 3.2, bow: o.bow === undefined ? 0.26 : o.bow };
    this.L.push(h); return h;
  }
  // 육각 파편이 흩어진다
  shards(p, n, r, col, k = 8, size = 0.2, a = 0.8) {
    for (let i = 0; i < k && this.S.length < 24; i++) {
      _u.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(); if (n) _u.addScaledVector(n, 0.8).normalize();
      this.S.push({ p: p.clone().addScaledVector(_u, r * (0.4 + Math.random() * 0.6)), v: _u.clone().multiplyScalar(r * (0.7 + Math.random() * 1.1)), ax: new V3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(), w: 1 + Math.random() * 2.5, q: new THREE.Quaternion().setFromUnitVectors(Z, _u), t: 0, T: 0.9 + Math.random() * 0.5, s: r * size * (0.6 + Math.random() * 0.8), col: new THREE.Color(col), a });
    }
  }
  clear() { this.L.length = this.S.length = 0; this.m.count = 0; this.m.visible = false; }
  step(dt, frame) {
    this.t += dt; if (!this.L.length && !this.S.length) { this.m.visible = false; return; }
    let i = 0; const put = (col) => { this.m.setMatrixAt(i, _m); this.C.setXYZ(i, col.r, col.g, col.b); i++; };
    for (let j = this.L.length - 1; j >= 0; j--) {
      const h = this.L[j]; if (this.t - h.last > HOLD) h.out -= dt / FADE; else h.out = Math.min(1, h.out + dt / RISE);
      if (h.out <= 0 || h.key.dead || h.key.alive === false) { this.L.splice(j, 1); continue; } if (i >= this.max) continue;
      if (frame) frame(h.key, h.p, h.n, _p, _n); else { _p.copy(h.key.pos).add(h.p); _n.copy(h.n); }
      _q.setFromUnitVectors(Z, _n); _m.compose(_p, _q, _s.setScalar(h.r));
      this.A.setXYZW(i, Math.min(1, (this.t - h.born) / RISE), h.out, h.seed, h.wear); this.B.setXYZW(i, h.cells, h.a, h.bow, 0); put(h.col);
    }
    for (let j = this.S.length - 1; j >= 0; j--) {
      const s = this.S[j]; if ((s.t += dt) >= s.T) { this.S.splice(j, 1); continue; } if (i >= this.max) continue;
      s.v.multiplyScalar(Math.exp(-1.2 * dt)); s.p.addScaledVector(s.v, dt); s.q.premultiply(_q2.setFromAxisAngle(s.ax, s.w * dt)); const u = s.t / s.T;
      _m.compose(s.p, s.q, _s.setScalar(s.s)); this.A.setXYZW(i, 1, Math.min(1, u / 0.25) * (1 - u), 0, 0); this.B.setXYZW(i, 1, s.a, 0, 1); put(s.col);
    }
    this.m.count = i; this.m.visible = i > 0; this.m.instanceMatrix.needsUpdate = this.A.needsUpdate = this.B.needsUpdate = this.C.needsUpdate = true;
  }
  dispose() { this.m.removeFromParent(); this.m.geometry.dispose(); this.mat.dispose(); this.m.dispose(); }
}

// 구역을 막는 큰 보호막 벽: 멀리서는 안 보이고, 다가간 자리에만 육각 칸이 드러난다. opacity 는 다른 재질처럼 0~1
export function hexWall(col, cell = 7, reach = 60) {
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uC: { value: new THREE.Color(col) }, uCell: { value: cell }, uReach: { value: reach }, uO: { value: 1 } },
    vertexShader: "varying vec3 vP, vN; void main() { vec4 w = modelMatrix * vec4( position, 1.0 ); vP = w.xyz; vN = position; gl_Position = projectionMatrix * viewMatrix * w; }",
    fragmentShader: `uniform vec3 uC; uniform float uCell, uReach, uO; varying vec3 vP, vN; ${HEX}
void main() { vec2 g, id; float e, R = length( vN.xz ); hexAt( vec2( atan( vN.z, vN.x ) * R, vP.y ) / uCell, g, id, e );
  float d = distance( vP, cameraPosition ), k = 1.0 - smoothstep( uReach * 0.3, uReach, d + h1( floor( id * 4.0 + 0.5 ) ) * uReach * 0.25 ), aa = fwidth( e ) + 1e-4;
  float line = smoothstep( 0.015, 0.015 + aa, e ) * ( 1.0 - smoothstep( 0.04, 0.04 + aa * 1.5, e ) ), a = ( line * 0.55 + exp( - e * 12.0 ) * 0.16 + 0.03 ) * k * uO; if ( a < 0.004 ) discard; gl_FragColor = vec4( uC, a );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}` });
  m.onBeforeRender = () => { m.uniforms.uO.value = Math.min(1, m.opacity); }; return m;
}

// 켜져 있는 보호막 하나. 겉모습은 없고, 맞을 때 combat.js 가 육각 조각을 띄운다
// 버티는 힘: hp 가 있으면 0 이 될 때 깨진다(brk). 없으면 튕겨 내기만 한다. dir 를 주면 그 방향에서 온 것만 막는다
export function shieldSkin(a, o = {}) {
  let v = true, dead = false;
  const H = { get visible() { return v; }, set visible(x) { if (!dead) v = !!x; }, dir: o.dir || null, front: o.dir || null, hp: o.hp || 0, max: o.hp || 0, brk: o.brk || null, worn: 0, wear(k) { H.worn = k; }, dispose() { v = false; dead = true; } };
  if (!a.isObject3D) (a.plates || (a.plates = [])).push(H);
  return H;
}
