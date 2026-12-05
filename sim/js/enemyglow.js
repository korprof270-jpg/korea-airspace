// 적 윤곽선 빛: 내게 적대적인 모든 전투 액터(드론·보스·지상 병기·함선·포탑·코어·목표 구조물)에 붉은 테두리를 두른다
// 방식: 뒤집힌 껍질(inverted hull). 모델의 큰 부품 몇 개만 골라, 같은 지오메트리를 뒷면만 그리며
//   화면 공간에서 일정한 픽셀 폭(가깝든 멀든 같은 굵기)만큼 바깥으로 밀어낸 빛나는 붉은 껍질을 덧붙인다
// - 껍질 깊이는 카메라 반대쪽으로 조금(모델 크기에 비례) 밀어 둔다 → 부품끼리 겹친 안쪽에는 선이 거의 생기지 않고
//   하늘·먼 배경에 닿는 실루엣에만 선이 남는다. 벽 뒤로 비쳐 보이지 않는다(보통 깊이 판정)
// - 깜빡임 없음: 색 고정, 굵기는 거리로만 정한다(먼 적은 굵게, 실내·밤 맵은 조금 굵고 밝게). 등장·격추·소멸 때만 0.3~0.5초에 걸쳐 서서히 켜지고 꺼진다
// - 비용: 드론 한 대에 그리기 호출 4회 이하(큰 병기는 크기 등급별 8~16회, 낮음 품질은 절반). 작은 부품·도는 날개·반투명 효과는 제외
//   재질은 크기 등급별 4개를 모두가 공유, 지오메트리는 원래 부품 것을 그대로 쓴다(매끈한 법선 속성 oN 만 덧붙임)
// - 아군은 표시하지 않는다. 팀전에서는 팀 색과 상관없이 '내 편이 아니면' 붉게
// - 설정: settings.hud.enemyOutline (HUD·효과 탭, 기본 꺼짐 — 사용자 요청)
import * as THREE from "../vendor/three.module.min.js";
import { settings } from "./config.js";

const COLOR = new THREE.Vector3(2.3, 0.1, 0.06);   // HDR 붉은색 (톤매핑 뒤에도 채도 높은 빨강)
const PUSH = [0.45, 1.1, 2.6, 6];                    // 껍질 깊이를 미는 거리(m) — 모델 크기 등급별
const uRes = { value: new THREE.Vector2(1920, 1080) };
const uPx = { value: 2.0 };                          // 선 폭(px, 화면 높이 1080 기준으로 맞춘다)
// 먼 적·어두운 맵(사용자 피드백 "적이 잘 안보이고"): 선 폭이 25m→65m 에서 uFar 배(3px → 약 5px)로 굵어지고,
//  실내·밤 맵은 가까이도 조금 굵게(uK)·밝게(uBr). 거리로만 정해지는 값이라 깜빡이지 않는다
const uFar = { value: 5 / 3 }, uK = { value: 1 }, uBr = { value: 1 };
const VERT = /* glsl */ `
attribute vec3 oN;
uniform vec2 uRes; uniform float uPx; uniform float uPush; uniform float uFar; uniform float uK;
void main() {
  vec4 mv = modelViewMatrix * vec4( position, 1.0 );
  vec3 n = normalize( normalMatrix * oN );
  float d = length( mv.xyz );
  float px = uPx * uK * mix( 1.0, uFar, smoothstep( 25.0, 65.0, d ) );
  // 깊이 밀기: 모델 크기 등급 값과 '선 폭이 그 거리에서 덮는 실제 너비의 2.5배' 중 큰 쪽.
  //  멀리서는 선 폭(px)이 부품 하나만큼 넓어져, 고정 깊이로는 앞 부품(포신·다리)의 껍질이 뒤 부품 위로 번져 적 전체가 붉은 덩어리가 된다 → 거리에 맞춰 더 민다
  float wpx = px * 2.0 * d / ( projectionMatrix[ 1 ][ 1 ] * uRes.y );
  float push = max( uPush, 2.5 * wpx );
  mv.xyz *= ( d + push ) / max( d, 1e-3 );           // 화면 위치는 그대로, 깊이만 뒤로 (안쪽 겹침 선 억제)
  vec4 c = projectionMatrix * mv;
  vec2 dir = ( projectionMatrix * vec4( n, 0.0 ) ).xy * uRes;
  float L = length( dir );
  dir = L > 1e-6 ? dir / L : vec2( 0.0 );
  c.xy += dir * ( px * 2.0 ) / uRes * c.w;            // 픽셀 단위로 일정한 폭 (멀면 굵게)
  gl_Position = c;
}`;
const FRAG = /* glsl */ `
uniform vec3 uCol; uniform float uAlpha; uniform float uBr;
void main() {
  gl_FragColor = vec4( uCol * uBr, uAlpha );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

function makeMat(push, fade) {
  const m = new THREE.ShaderMaterial({
    uniforms: { uRes, uPx, uFar, uK, uBr, uPush: { value: push }, uCol: { value: COLOR }, uAlpha: { value: 1 } },
    vertexShader: VERT, fragmentShader: FRAG, side: THREE.BackSide, fog: false,
    transparent: fade, depthWrite: !fade,
  });
  m.name = "enemyGlow";
  return m;
}
// 공유 재질: 모델 정리 코드가 재질을 통째로 dispose 해도 셰이더를 다시 컴파일하지 않게 dispose 를 막는다
const SHARED = PUSH.map((p) => { const m = makeMat(p, false); m.dispose = () => {}; return m; });

// 정점 위치가 같은 점들의 법선 평균(oN) — 각진 모델도 모서리에서 껍질이 갈라지지 않는다
const DONE = new WeakSet();
function smoothNormals(g) {
  if (DONE.has(g) || g.attributes.oN) { DONE.add(g); return; }
  const P = g.attributes.position, N = g.attributes.normal, n = P.count;
  const out = new Float32Array(n * 3), map = new Map(), slot = new Int32Array(n);
  let acc = [];
  for (let i = 0; i < n; i++) {
    const k = Math.round(P.getX(i) * 500) + "," + Math.round(P.getY(i) * 500) + "," + Math.round(P.getZ(i) * 500);
    let s = map.get(k);
    if (s === undefined) { s = acc.length / 3; map.set(k, s); acc.push(0, 0, 0); }
    slot[i] = s;
    acc[s * 3] += N.getX(i); acc[s * 3 + 1] += N.getY(i); acc[s * 3 + 2] += N.getZ(i);
  }
  for (let i = 0; i < n; i++) {
    const s = slot[i] * 3; let x = acc[s], y = acc[s + 1], z = acc[s + 2];
    let l = Math.hypot(x, y, z);
    if (l < 1e-5) { x = N.getX(i); y = N.getY(i); z = N.getZ(i); l = Math.hypot(x, y, z) || 1; }
    out[i * 3] = x / l; out[i * 3 + 1] = y / l; out[i * 3 + 2] = z / l;
  }
  acc = null;
  g.setAttribute("oN", new THREE.BufferAttribute(out, 3));
  DONE.add(g);
}

// 지오메트리 겉넓이(대략) — 큰 부품만 고르는 기준. 작은 불빛·렌즈는 합쳐져 넓게 퍼져 있어도 넓이가 작다
const AREA = new WeakMap();
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _s = new THREE.Vector3(), _box = new THREE.Box3(), _v = new THREE.Vector3();
function area(g) {
  let A = AREA.get(g);
  if (A !== undefined) return A;
  const P = g.attributes.position, I = g.index, nt = I ? I.count / 3 : P.count / 3, step = Math.max(1, Math.floor(nt / 3000));
  A = 0;
  for (let t = 0; t < nt; t += step) {
    const i0 = I ? I.getX(t * 3) : t * 3, i1 = I ? I.getX(t * 3 + 1) : t * 3 + 1, i2 = I ? I.getX(t * 3 + 2) : t * 3 + 2;
    _a.fromBufferAttribute(P, i0); _b.fromBufferAttribute(P, i1).sub(_a); _c.fromBufferAttribute(P, i2).sub(_a);
    A += _b.cross(_c).length() * 0.5;
  }
  A *= step;
  AREA.set(g, A);
  return A;
}

function usable(o) {
  if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || o.userData.glowShell) return false;
  const m = o.material, g = o.geometry;
  if (!m || Array.isArray(m) || m.transparent || m.depthWrite === false || m.visible === false || m.side === THREE.BackSide) return false;
  if (!g || !g.attributes.position || !g.attributes.normal || g.morphAttributes.position || g.attributes.position.count < 4) return false;
  return true;
}

export class EnemyGlow {
  constructor(combat) {
    this.c = combat;
    this.recs = new Map();     // 보이는 모델(Object3D) → { shells, mat, k(0..1), want, seen }
    this.low = false;          // 낮음 품질: 껍질 수를 절반으로
    this.crowd = false;        // 적이 30대를 넘는 대규모 전투(함대전 등): 새로 만드는 껍질 수를 절반으로
    this._tmp = new Map();
  }

  get enabled() { return !!(settings.hud && settings.hud.enemyOutline === true); }   // 사용자 요청으로 기본 꺼짐 (옛 enemyGlow 저장값은 무시)

  // 액터의 실제 외형: 드론·포탑·코어는 model, 지상 병기·함선은 unit.group (부위 액터는 빈 Object3D 를 model 로 갖는다)
  visual(a) {
    const m = a.model;
    if (m && (m.isMesh || m.children.length)) return m;
    if (a.unit && a.unit.group) return a.unit.group;
    return null;
  }

  hostileToMe(a) {
    const c = this.c, p = c.player;
    if (a === p || a.isPlayer || a.kind === "player") return false;
    if (!p) return a.team !== 0;
    return c.ffa ? !(a.squad && a.squad === p.squad) : a.team !== p.team;
  }

  _build(vis) {
    // 복제된 모델(보스 분신 등)에 딸려 온 옛 껍질은 지운다
    const old = [];
    vis.traverse((o) => { if (o.userData.glowShell) old.push(o); });
    for (const o of old) o.removeFromParent();
    vis.updateMatrixWorld(true);
    _box.setFromObject(vis);
    const size = _box.isEmpty() ? 2 : _box.getSize(_v).length() * 0.5;
    const tier = size < 2.5 ? 0 : size < 7 ? 1 : size < 18 ? 2 : 3;
    // 후보: 불투명한 큰 부품. noGlow 표시가 붙은 하위(빠르게 도는 프로펠러·회전날개)는 통째로 건너뛴다
    const cand = [];
    const walk = (o) => {
      if (o.userData.noGlow || o.visible === false) return;
      if (usable(o)) {
        o.getWorldScale(_s);
        cand.push({ o, A: area(o.geometry) * Math.abs(_s.x * _s.y + _s.y * _s.z + _s.x * _s.z) / 3 });
      }
      for (const ch of o.children) walk(ch);
    };
    walk(vis);
    if (!cand.length) return { shells: [], tier, size };
    cand.sort((p, q) => q.A - p.A);
    // 부품 수: 드론은 4개면 실루엣이 거의 다 덮이고, 부품이 많은 큰 병기(거대로봇·함선)는 더 많이 (그래도 한 대에 16회 이하)
    const maxN = [4, 8, 12, 16][tier] >> (this.low || this.crowd ? 1 : 0), minA = cand[0].A * (tier ? 0.03 : 0.08), shells = [];
    for (const { o, A } of cand) {
      if (shells.length >= maxN || A < minA) break;
      smoothNormals(o.geometry);
      const sh = new THREE.Mesh(o.geometry, SHARED[tier]);
      sh.userData.glowShell = true; sh.userData.keep = true;
      sh.castShadow = false; sh.receiveShadow = false;
      sh.raycast = () => {};
      sh.matrixAutoUpdate = false;   // 부모(부품)와 같은 자리 그대로
      o.add(sh);
      shells.push(sh);
    }
    return { shells, tier, size };
  }

  _setMat(r, m) { if (r.mat === m) return; r.mat = m; for (const sh of r.shells) sh.material = m; }

  update(dt) {
    const c = this.c, on = this.enabled;
    const game = c.s.game, rd = game && game.renderer;
    if (rd) { rd.getDrawingBufferSize(uRes.value); uPx.value = Math.max(2.2, 3 * uRes.value.y / 1080); }
    { const def = c.s.world && c.s.world.def, dark = !!(def && (def.indoor || (def.env && def.env.night))); uK.value = dark ? 1.15 : 1; uBr.value = dark ? 1.35 : 1; }
    this.low = !!(game && game.q === "low");
    // 이번 프레임 각 외형의 '켜져야 함' 여부 (부위 여러 개가 한 외형을 공유하면 하나라도 살아 있으면 켬)
    const want = this._tmp; want.clear();
    let n = 0;
    for (const a of c.actors) {
      const vis = this.visual(a);
      if (!vis) continue;
      const w = on && a.alive && a.targetable !== false && !a.cloaked && !a.hidden && this.hostileToMe(a);
      if (w) n++;
      want.set(vis, (want.get(vis) || false) || w);
    }
    this.crowd = n > 30;
    let builds = 0;
    for (const [vis, w] of want) {
      let r = this.recs.get(vis);
      if (!r) {
        if (!w || builds >= 3) continue;   // 한 프레임에 너무 많이 만들지 않는다(대량 등장 때 끊김 방지)
        builds++;
        r = Object.assign(this._build(vis), { k: 0, mat: null, fadeMat: null });
        this.recs.set(vis, r);
        this._setMat(r, this._fade(r));
      }
      r.want = w; r.seen = true;
    }
    for (const [vis, r] of this.recs) {
      if (!r.seen) { this._drop(vis, r); continue; }   // 목록에서 사라진 액터
      r.seen = false;
      const tgt = r.want ? 1 : 0;
      if (r.k === tgt) continue;
      r.k = tgt > r.k ? Math.min(1, r.k + dt / 0.3) : Math.max(0, r.k - dt / 0.5);
      if (r.k >= 1) this._setMat(r, SHARED[r.tier]);
      else { const m = this._fade(r); m.uniforms.uAlpha.value = r.k; this._setMat(r, m); }
      const vis2 = r.k > 0;
      for (const sh of r.shells) sh.visible = vis2;
    }
  }

  // 켜지고 꺼지는 동안만 쓰는 반투명 재질 (외형마다 하나, 같은 셰이더라 다시 컴파일하지 않는다)
  _fade(r) {
    if (!r.fadeMat) { r.fadeMat = makeMat(PUSH[r.tier], true); r.fadeMat.uniforms.uAlpha.value = 0; }
    return r.fadeMat;
  }

  _drop(vis, r) {
    for (const sh of r.shells) sh.removeFromParent();
    if (r.fadeMat) r.fadeMat.dispose();
    this.recs.delete(vis);
  }

  // 액터를 지우기 직전 (모델 정리 코드가 공유 재질을 건드리지 않게 껍질부터 뗀다)
  drop(a) {
    const vis = a.model;   // 지상 병기의 부위 액터는 빈 model 이라 외형(unit.group)을 건드리지 않는다
    const r = vis && this.recs.get(vis);
    if (r) this._drop(vis, r);
  }

  dispose() { for (const [vis, r] of this.recs) this._drop(vis, r); }
}
