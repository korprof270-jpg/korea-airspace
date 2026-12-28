// 시각 효과 (반실사): 불덩이→연기로 식는 부피 파티클(잡음 텍스처·회전·햇빛 음영·안개), 빛 파티클, 중력으로 떨어지는 불똥 줄기,
// 심+후광 예광탄, 부드러운 섬광 구·충격파 고리, 지면 그을음·불빛 자국, 잔해 — 모두 풀링, 종류마다 드로우 콜 한 번
//  · 깜박임 없음: 섬광·불덩이·화면 번쩍임은 모두 몇 프레임에 걸쳐 차올랐다가 천천히 사그라진다. 한 프레임만 번쩍이는 것은 없다
//  · 화면 덮기 없음: 카메라 가까운 입자·화면에서 너무 커진 입자·카메라를 감싸는 섬광 구는 옅어진다
//  · 품질: this.density (낮음 0.45 · 보통 0.75 · 높음 1) 가 입자 수·연기 수명을 줄인다. 풀 크기는 고정(재할당 없음)
import * as THREE from "../vendor/three.module.min.js";
import { HexHits } from "./shieldskin.js";

const MAXP = 1600;   // 빛나는(가산 혼합) 파티클 — 불씨·화염 뭉치·보스 연출
const MAXS = 960;    // 부피 파티클 — 불덩이·연기·먼지 (미리 곱한 알파: 뜨거울 때는 빛, 식으면 연기)
const MAXK = 1024;   // 불똥 줄기 (GPU 가 궤적 계산 — 매 프레임 CPU 비용 없음)
const MAXB = 640;    // 예광탄
const NFLASH = 14;
const MAXD = 120;    // 격파 잔해 조각 (인스턴스 상자)
const NRING = 10;
const NDECAL = 20;   // 지면 그을음·불빛 자국
const MAXW = 48;     // 격추 잔해 덩어리 (땅에 떨어져 튀고 연기 내며 남는 큰 조각, 인스턴스 하나)
const MAXH = 10;     // 격추된 기체 몸통 (연기 뿜으며 회전해 떨어지는 그을린 동체, 인스턴스 하나)
const _hitW = { depth: 0, normal: new THREE.Vector3(), collider: null };

// 여러 지오메트리를 하나로 (위치·법선만, 인덱스 없이) — 몸통 잔해 모양을 한 번의 드로우 콜로
function mergeGeos(list) {
  const parts = list.map((g) => (g.index ? g.toNonIndexed() : g));
  let n = 0; for (const g of parts) n += g.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3);
  let o = 0;
  for (const g of parts) { pos.set(g.attributes.position.array, o); nor.set(g.attributes.normal.array, o); o += g.attributes.position.count * 3; g.dispose(); }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.BufferAttribute(pos, 3)); out.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  return out;
}
// 부서진 드론 몸통: 납작한 동체 + 한쪽이 꺾인 X 자 팔 + 모터 셋 (지름 약 2, 크기는 인스턴스에서)
function hullGeo() {
  const L = [], add = (g, x, y, z, ry = 0, rz = 0) => { g.rotateZ(rz); g.rotateY(ry); g.translate(x, y, z); L.push(g); };
  add(new THREE.BoxGeometry(0.75, 0.28, 1.05), 0, 0, 0);
  add(new THREE.BoxGeometry(0.5, 0.18, 0.5), 0, 0.2, -0.1);
  add(new THREE.BoxGeometry(2.0, 0.1, 0.14), 0, 0, 0, Math.PI / 4);
  add(new THREE.BoxGeometry(1.0, 0.1, 0.14), -0.36, -0.08, -0.36, -Math.PI / 4, 0.35);   // 꺾여 늘어진 팔
  add(new THREE.BoxGeometry(0.5, 0.1, 0.14), 0.18, 0, 0.18, -Math.PI / 4);              // 부러진 팔 토막
  for (const [x, z] of [[0.7, 0.7], [-0.7, -0.7], [-0.62, 0.66]]) add(new THREE.CylinderGeometry(0.17, 0.2, 0.22, 7), x, x < 0 && z > 0 ? -0.22 : 0.06, z);
  return mergeGeos(L);
}
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
const _c = new THREE.Color(), _cw = new THREE.Color(0xffffff);
const _u = new THREE.Vector3(), _w = new THREE.Vector3(), _n = new THREE.Vector3(), _p = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
const PREMULT = { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation };

// 잡음 뭉치 텍스처 (2×2 칸, 칸마다 다른 모양). R = 밀도(가운데가 짙고 가장자리가 흩어진 덩어리) · G = 잔 얼룩(명암·열 얼룩)
let _puffTex = null;
function puffTex() {
  if (_puffTex) return _puffTex;
  const N = 128, cv = document.createElement("canvas"); cv.width = cv.height = N * 2;
  const g = cv.getContext("2d");
  let sd = 7; const R = () => ((sd = (sd * 1664525 + 1013904223) >>> 0) / 4294967296);
  g.fillStyle = "#000"; g.fillRect(0, 0, N * 2, N * 2);
  for (let c = 0; c < 4; c++) {
    const ox = (c % 2) * N, oy = ((c / 2) | 0) * N;
    g.save(); g.beginPath(); g.rect(ox, oy, N, N); g.clip(); g.globalCompositeOperation = "lighter";
    const blob = (x, y, r, col, a) => { const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(${col},${a})`); gr.addColorStop(0.55, `rgba(${col},${a * 0.45})`); gr.addColorStop(1, `rgba(${col},0)`); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); };
    blob(ox + N / 2, oy + N / 2, N * 0.36, "255,0,0", 0.5);
    for (let i = 0; i < 46; i++) { const a = R() * 6.283, d = Math.sqrt(R()) * N * 0.3, r = N * (0.07 + R() * 0.15); blob(ox + N / 2 + Math.cos(a) * d, oy + N / 2 + Math.sin(a) * d, r, "255,0,0", 0.2 + R() * 0.16); }
    for (let i = 0; i < 70; i++) { const r = N * (0.035 + R() * 0.09); blob(ox + R() * N, oy + R() * N, r, "0,255,0", 0.16 + R() * 0.22); }
    g.restore();
  }
  _puffTex = new THREE.CanvasTexture(cv);
  _puffTex.generateMipmaps = false; _puffTex.minFilter = _puffTex.magFilter = THREE.LinearFilter;
  return _puffTex;
}

// 고정 크기 파티클 풀 (Points 한 개 = 드로우 콜 한 번)
//  vol = false: 빛 파티클(가산 혼합, 둥근 빛 뭉치)
//  vol = true : 부피 파티클 — 잡음 텍스처·회전·햇빛 음영·안개. heat(열) 이 높으면 불빛(거의 가산), 식으면 어두운 연기(보통 혼합)
class Particles {
  constructor(scene, max, vol, order) {
    this.max = max; this.vol = vol;
    this.pos = new Float32Array(max * 3);
    this.col = new Float32Array(max * 4);
    this.size = new Float32Array(max);
    this.vel = new Float32Array(max * 3);
    this.base = new Float32Array(max * 4);     // r g b · 최대 알파
    this.life = new Float32Array(max);
    this.maxLife = new Float32Array(max);
    this.grav = new Float32Array(max);
    this.size0 = new Float32Array(max);
    this.grow = new Float32Array(max);
    this.fin = new Float32Array(max);          // 나타나는 데 걸리는 시간(초) — 큰 입자가 한 프레임에 번쩍 나타나지 않게
    this.cool = new Float32Array(max);         // 빛 파티클: 식으며 붉어지는 정도 0..1 · 부피: 열이 식는 빠르기(1/초)
    this.cursor = 0;
    this.live = 0;
    const g = (this.geo = new THREE.BufferGeometry());
    g.setAttribute("position", new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute("pcolor", new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute("psize", new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    const uniforms = { scale: { value: 600 }, viewH: { value: 720 } };
    if (vol) {
      this.misc = new Float32Array(max * 4);   // 회전각 · 텍스처 칸 · 열 · 회전 속도
      g.setAttribute("pmisc", new THREE.BufferAttribute(this.misc, 4).setUsage(THREE.DynamicDrawUsage));
      Object.assign(uniforms, { uSoft: { value: 0 }, map: { value: puffTex() }, lightV: { value: new THREE.Vector3(0.3, 0.8, 0.5) }, fogColor: { value: new THREE.Color(0x808890) }, fogNear: { value: 1e5 }, fogFar: { value: 2e5 }, lightK: { value: 1 } });
    }
    this.mat = new THREE.ShaderMaterial(vol ? {
      transparent: true, depthWrite: false, ...PREMULT, uniforms,
      vertexShader: `attribute vec4 pcolor; attribute float psize; attribute vec4 pmisc; varying vec4 vC; varying vec4 vM; varying float vFog;
        uniform float scale; uniform float viewH; uniform float fogNear; uniform float fogFar; uniform float uSoft;
        void main(){ vC = pcolor; vec4 mv = modelViewMatrix * vec4(position,1.0);
          float ps = psize * scale / max(0.1, -mv.z);
          // 높음: 입자 반지름 안으로 카메라가 파고들수록 서서히 옅어진다(깊이 읽기 없는 부드러운 입자 근사) — 큰 연기 속을 지날 때 덩어리가 툭 튀지 않는다
          vC.a *= mix(1.0, smoothstep(0.1 * psize, 0.75 * psize + 0.4, -mv.z), uSoft);
          // 카메라 코앞(0.5~2.4m)·화면 절반보다 커진 입자는 옅게: 연기 속을 지나가도 화면이 덮이지 않는다
          vC.a *= smoothstep(0.5, 2.4, -mv.z) * (1.0 - 0.85 * smoothstep(0.3, 0.85, ps / viewH));
          vM = vec4(cos(pmisc.x), sin(pmisc.x), pmisc.y, pmisc.z);
          vFog = smoothstep(fogNear, fogFar, -mv.z);
          gl_PointSize = ps; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying vec4 vC; varying vec4 vM; varying float vFog; uniform sampler2D map; uniform vec3 lightV; uniform vec3 fogColor; uniform float lightK;
        void main(){ vec2 q = gl_PointCoord - 0.5; float r2 = min(1.0, dot(q, q) * 4.0);
          vec2 p = vec2(vM.x * q.x - vM.y * q.y, vM.y * q.x + vM.x * q.y);
          vec2 cell = vec2(mod(vM.z, 2.0), floor(vM.z * 0.5));
          vec4 t = texture2D(map, (clamp(p + 0.5, 0.03, 0.97) + cell) * 0.5);
          float a = min(1.0, t.r * 1.15) * (1.0 - r2 * r2) * vC.a;
          vec3 n = vec3(q.x * 2.0, -q.y * 2.0, sqrt(1.0 - r2));
          float lit = dot(n, lightV) * 0.5 + 0.5;                         // 햇빛 쪽이 밝고 반대쪽·아래가 어두운 덩어리
          vec3 sm = vC.rgb * (0.5 + 0.95 * lit) * (0.72 + 0.56 * t.g) * lightK;
          float h = vM.w * (0.5 + 1.0 * t.g) * (1.25 - 0.5 * r2);            // 열: 얼룩지고 가운데가 더 뜨겁다
          float hot = smoothstep(0.04, 0.42, h);
          vec3 fire = mix(vec3(0.75, 0.13, 0.02), vec3(1.0, 0.46, 0.09), smoothstep(0.15, 0.55, h));
          fire = mix(fire, vec3(1.0, 0.8, 0.46), smoothstep(0.55, 1.05, h)) * (0.45 + 0.5 * min(1.0, h));
          vec3 rgb = mix(sm * a, fire * a, hot);
          float al = a * mix(1.0, 0.62, hot);                             // 뜨거운 동안은 절반쯤 빛(겹쳐도 불꽃 색에서 멈춘다 — 하얗게 타지 않는다), 식으면 뒤를 가리는 연기
          gl_FragColor = vec4(mix(rgb, fogColor * al, vFog), al); }`,
    } : {
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms,
      vertexShader: `attribute vec4 pcolor; attribute float psize; varying vec4 vC; uniform float scale; uniform float viewH;
        void main(){ vC = pcolor; vec4 mv = modelViewMatrix * vec4(position,1.0);
          float ps = psize * scale / max(0.1, -mv.z);
          vC.a *= 1.0 - 0.8 * smoothstep(0.3, 0.9, ps / viewH);            // 화면에서 너무 커진 빛은 옅게 (하얗게 덮지 않는다)
          gl_PointSize = ps; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying vec4 vC; void main(){ float d = length(gl_PointCoord - 0.5) * 2.0;
          float a = max(0.0, 1.0 - d); a = a * a * (0.55 + 0.45 * a);      // 부드러운 후광 + 조금 밝은 심
          gl_FragColor = vec4(vC.rgb * a * vC.a * 1.5, a * vC.a); }`,
    });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = order;
    this.points.visible = false;
    scene.add(this.points);
  }

  // 빛 파티클: fin = 나타나는 시간(초), cool = 식으며 붉어지는 정도
  spawn(x, y, z, vx, vy, vz, r, g, b, life, size, grav = 0, grow = 0, fin = 0, cool = 0, alpha = 1) {
    const i = this.cursor, j = i * 3, k = i * 4;
    this.cursor = (i + 1) % this.max;
    this.pos[j] = x; this.pos[j + 1] = y; this.pos[j + 2] = z;
    this.vel[j] = vx; this.vel[j + 1] = vy; this.vel[j + 2] = vz;
    this.base[k] = r; this.base[k + 1] = g; this.base[k + 2] = b; this.base[k + 3] = alpha;
    this.life[i] = this.maxLife[i] = life;
    this.size0[i] = size; this.grav[i] = grav; this.grow[i] = grow; this.fin[i] = fin; this.cool[i] = cool;
    this.live++;
    return i;
  }
  // 부피 파티클: heat 열(0 = 연기, 1 = 불덩이), hk = 열이 식는 빠르기(1/초)
  spawnVol(x, y, z, vx, vy, vz, r, g, b, life, size, grav, grow, heat = 0, hk = 2, fin = 0.12, alpha = 0.8) {
    const i = this.spawn(x, y, z, vx, vy, vz, r, g, b, life, size, grav, grow, fin, hk, alpha), k = i * 4;
    this.misc[k] = Math.random() * 6.283; this.misc[k + 1] = (Math.random() * 4) | 0; this.misc[k + 2] = heat; this.misc[k + 3] = (Math.random() - 0.5) * 1.1;
  }

  update(dt, scale, viewH, wind, gfn) {
    const U = this.mat.uniforms;
    U.scale.value = scale; U.viewH.value = viewH;
    if (U.uSoft) U.uSoft.value = gfn ? 1 : 0;
    if (this.live <= 0) { this.points.visible = false; return; }   // 살아 있는 파티클이 없으면 그리지도, 버퍼를 갱신하지도 않는다
    const P = this.pos, C = this.col, S = this.size, V = this.vel, L = this.life, B = this.base, M = this.misc, vol = this.vol;
    const drag = 1 - (vol ? 1.5 : 1.8) * dt, wk = vol && wind ? Math.min(1, 0.5 * dt) : 0, wx = wk ? wind.x : 0, wz = wk ? wind.z : 0;
    let alive = 0;
    for (let i = 0, n = this.max; i < n; i++) {
      if (L[i] <= 0) { if (S[i] !== 0) S[i] = 0; continue; }
      L[i] -= dt;
      const ml = this.maxLife[i], k = L[i] > 0 ? L[i] / ml : 0, j = i * 3, c = i * 4, age = ml - L[i], f = this.fin[i];
      V[j + 1] -= this.grav[i] * dt;
      V[j] *= drag; V[j + 1] *= drag; V[j + 2] *= drag;
      if (wk) { V[j] += (wx - V[j]) * wk; V[j + 2] += (wz - V[j + 2]) * wk; }   // 연기는 바람에 실려 흘러간다
      P[j] += V[j] * dt; P[j + 1] += V[j + 1] * dt; P[j + 2] += V[j + 2] * dt;
      const rise = f > 0 && age < f ? age / f : 1, e = 1 - k;
      if (vol) {
        const o = k < 0.55 ? k / 0.55 : 1;                                    // 수명 끝 55% 동안 천천히 사라진다
        C[c] = B[c]; C[c + 1] = B[c + 1]; C[c + 2] = B[c + 2]; C[c + 3] = B[c + 3] * rise * rise * (3 - 2 * rise) * o * o * (3 - 2 * o);
        if (gfn) {   // 높음: 지면에 파묻힌 부분이 딱딱하게 잘리지 않게 — 지면 가까운 연기는 높이에 따라 서서히 나타난다 (뜨거운 불덩이는 그대로)
          const hh = P[j + 1] - gfn(P[j], P[j + 2]), gk = hh <= -0.3 ? 0 : Math.min(1, (hh + 0.3) / (S[i] * 0.3 + 0.5));
          C[c + 3] *= (gk * gk * (3 - 2 * gk)) * (1 - Math.min(1, M[c + 2] * 2)) + Math.min(1, M[c + 2] * 2);
        }
        S[i] = this.size0[i] * (1 + this.grow[i] * e * (2 - e));               // 처음에 빨리 부풀고 차츰 느려진다
        const h = M[c + 2] * (1 - this.cool[i] * dt); M[c + 2] = h > 0.003 ? h : 0;
        M[c] += M[c + 3] * dt;
      } else {
        const cl = this.cool[i] * e;                                           // 식는 불티: 흰빛 → 주황 → 붉은빛
        C[c] = B[c]; C[c + 1] = B[c + 1] * (1 - 0.5 * cl); C[c + 2] = B[c + 2] * (1 - 0.8 * cl); C[c + 3] = B[c + 3] * k * rise;
        S[i] = this.size0[i] * (1 + this.grow[i] * e);
      }
      alive++;
    }
    this.live = alive;
    this.points.visible = true;
    const a = this.geo.attributes;
    a.position.needsUpdate = true; a.pcolor.needsUpdate = true; a.psize.needsUpdate = true;
    if (vol) a.pmisc.needsUpdate = true;
  }

  dispose() { this.geo.dispose(); this.mat.dispose(); }
}

// 불똥 줄기·예광탄이 함께 쓰는 띠 모양: 꼬리(a)→머리(b) 선분을 화면에서 폭 w 로 펼친 캡슐 (끝에서 보면 둥근 점)
const CAPSULE_VS = `
  vec4 capsule(vec3 a, vec3 b, float w, vec2 corner, out vec2 q, out float L) {
    vec2 d = b.xy / max(0.05, -b.z) - a.xy / max(0.05, -a.z);
    float dl = length(d); d = dl > 1e-5 ? d / dl : vec2(1.0, 0.0);
    vec2 nn = vec2(-d.y, d.x);
    float hw = w * 0.5; L = length(b - a) / hw;
    vec3 p = mix(a, b, corner.y);
    p.xy += nn * corner.x * w + d * (corner.y * 2.0 - 1.0) * hw;
    q = vec2(corner.x * 2.0, corner.y * (L + 2.0) - 1.0);
    return projectionMatrix * vec4(p, 1.0);
  }`;

// 불똥 줄기: 속도 방향으로 늘어난 가는 빛줄기가 중력으로 휘어 떨어진다. 궤적은 정점 셰이더가 계산 (CPU 는 태어날 때 한 번만 쓴다)
class Streaks {
  constructor(scene, max, order) {
    this.max = max; this.cursor = 0; this.until = 0; this.time = 0; this.dirty = false;
    const g = (this.geo = new THREE.InstancedBufferGeometry());
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array([-0.5, 0, 0, 0.5, 0, 0, -0.5, 1, 0, 0.5, 1, 0]), 3));
    g.setIndex([0, 1, 2, 2, 1, 3]);
    this.a0 = new Float32Array(max * 3); this.a1 = new Float32Array(max * 3); this.a2 = new Float32Array(max * 4); this.a3 = new Float32Array(max * 4);
    for (let i = 0; i < max; i++) this.a3[i * 4] = -1e9;
    g.setAttribute("iPos", (this.b0 = new THREE.InstancedBufferAttribute(this.a0, 3).setUsage(THREE.DynamicDrawUsage)));
    g.setAttribute("iVel", (this.b1 = new THREE.InstancedBufferAttribute(this.a1, 3).setUsage(THREE.DynamicDrawUsage)));
    g.setAttribute("iCol", (this.b2 = new THREE.InstancedBufferAttribute(this.a2, 4).setUsage(THREE.DynamicDrawUsage)));
    g.setAttribute("iT", (this.b3 = new THREE.InstancedBufferAttribute(this.a3, 4).setUsage(THREE.DynamicDrawUsage)));
    g.instanceCount = max;
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { uTime: { value: 0 }, pix: { value: 0.002 } },
      vertexShader: `attribute vec3 iPos; attribute vec3 iVel; attribute vec4 iCol; attribute vec4 iT; uniform float uTime; uniform float pix;
        varying vec3 vC; varying vec2 vQ; varying float vL; ${CAPSULE_VS}
        void main(){ float age = uTime - iT.x, k = age / iT.y;
          if (k < 0.0 || k >= 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
          const float D = 1.8; float e = exp(-D * age), g = iCol.w;
          vec3 v = iVel * e; v.y = (iVel.y + g / D) * e - g / D;                                 // 공기 저항 + 중력의 닫힌 해
          vec3 p = iPos + iVel * (1.0 - e) / D; p.y = iPos.y + (iVel.y + g / D) * (1.0 - e) / D - g * age / D;
          vec3 hb = (viewMatrix * vec4(p, 1.0)).xyz, ha = hb - (viewMatrix * vec4(v, 0.0)).xyz * min(iT.w, age);
          float w = max(iT.z * (1.0 - 0.6 * k), pix * -hb.z);                                   // 멀어도 1픽셀 남짓은 보이게
          float fade = 1.0 - k; float cl = k * 1.2;
          vC = iCol.rgb * vec3(1.0, 1.0 - 0.5 * cl, 1.0 - 0.8 * cl) * fade * fade * 1.6 * min(1.0, iT.z / max(1e-4, pix * -hb.z) + 0.35);
          gl_Position = capsule(ha, hb, w, position.xy, vQ, vL); }`,
      fragmentShader: `varying vec3 vC; varying vec2 vQ; varying float vL;
        void main(){ float d = length(vec2(vQ.x, vQ.y - clamp(vQ.y, 0.0, vL)));
          float a = max(0.0, 1.0 - d); a *= a * (0.4 + 0.6 * clamp(vQ.y / max(vL, 0.001), 0.0, 1.0));   // 머리가 밝고 꼬리가 옅다
          gl_FragColor = vec4(vC * a, a); }`,
    });
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = order; this.mesh.visible = false;
    scene.add(this.mesh);
  }
  // width 굵기(m) · grav 중력 · stretch 늘어나는 시간(초, 속도 × 이만큼이 줄기 길이)
  spawn(x, y, z, vx, vy, vz, r, g, b, life, width, grav = 12, stretch = 0.04) {
    const i = this.cursor, j = i * 3, k = i * 4;
    this.cursor = (i + 1) % this.max;
    this.a0[j] = x; this.a0[j + 1] = y; this.a0[j + 2] = z;
    this.a1[j] = vx; this.a1[j + 1] = vy; this.a1[j + 2] = vz;
    this.a2[k] = r; this.a2[k + 1] = g; this.a2[k + 2] = b; this.a2[k + 3] = grav;
    this.a3[k] = this.time; this.a3[k + 1] = life; this.a3[k + 2] = width; this.a3[k + 3] = stretch;
    if (this.time + life > this.until) this.until = this.time + life;
    this.dirty = true;
  }
  get live() { return this.time < this.until ? 1 : 0; }
  update(dt, scale) {
    this.time += dt;
    const U = this.mat.uniforms; U.uTime.value = this.time; U.pix.value = 1.3 / scale;
    if (this.dirty) { this.dirty = false; this.b0.needsUpdate = this.b1.needsUpdate = this.b2.needsUpdate = this.b3.needsUpdate = true; }
    this.mesh.visible = this.time < this.until;
  }
  dispose() { this.geo.dispose(); this.mat.dispose(); }
}

// 인스턴스 메시용 간단한 셰이더 재질 (인스턴스 색 = 색 × 세기)
function instMat(o) {
  return new THREE.ShaderMaterial(Object.assign({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }, o));
}

const _shD = new THREE.Vector3(), _shP = new THREE.Vector3(), _shN = new THREE.Vector3(), _shB = new THREE.Box3();
export class FX {
  constructor(scene) {
    this.scene = scene;
    this.vol = new Particles(scene, MAXS, true, 19);
    this.smokeP = this.vol;           // 이전 이름 호환
    this.glow = new Particles(scene, MAXP, false, 20);
    this.streak = new Streaks(scene, MAXK, 20);
    this.points = this.glow.points;   // 이전 이름 호환
    this.pmat = this.glow.mat;
    this.wind = new THREE.Vector3(0.9, 0, 0.5);   // 연기가 흘러가는 바람 (m/s)
    this.time = 0;

    // 예광탄 (인스턴스 띠): 밝은 심 + 색 후광. 심은 뒤를 가려 밝은 하늘 앞에서도 묻히지 않고, 후광은 빛으로 더해진다
    {
      const g = (this.boltGeo = new THREE.InstancedBufferGeometry());
      g.setAttribute("position", new THREE.BufferAttribute(new Float32Array([-0.5, 0, 0, 0.5, 0, 0, -0.5, 1, 0, 0.5, 1, 0]), 3));
      g.setIndex([0, 1, 2, 2, 1, 3]);
      this.bA = new Float32Array(MAXB * 3); this.bB = new Float32Array(MAXB * 3); this.bC = new Float32Array(MAXB * 4);
      g.setAttribute("iA", (this.bAa = new THREE.InstancedBufferAttribute(this.bA, 3).setUsage(THREE.DynamicDrawUsage)));
      g.setAttribute("iB", (this.bBa = new THREE.InstancedBufferAttribute(this.bB, 3).setUsage(THREE.DynamicDrawUsage)));
      g.setAttribute("iCol", (this.bCa = new THREE.InstancedBufferAttribute(this.bC, 4).setUsage(THREE.DynamicDrawUsage)));
      g.instanceCount = 0;
      this.boltMat = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, side: THREE.DoubleSide, ...PREMULT,
        vertexShader: `attribute vec3 iA; attribute vec3 iB; attribute vec4 iCol; varying vec3 vC; varying vec2 vQ; varying float vL; varying float vF; ${CAPSULE_VS}
          void main(){ vC = iCol.rgb; vec3 a = (viewMatrix * vec4(iA, 1.0)).xyz, b = (viewMatrix * vec4(iB, 1.0)).xyz;
            vF = smoothstep(3.0, 16.0, -mix(a.z, b.z, position.y));   // 카메라 바로 앞(총구 근처)은 투명하게 — 화면 가운데를 덮지 않는다
            gl_Position = capsule(a, b, iCol.w, position.xy, vQ, vL); }`,
        fragmentShader: `varying vec3 vC; varying vec2 vQ; varying float vL; varying float vF;
          void main(){ float along = clamp(vQ.y / max(vL, 0.001), 0.0, 1.0);
            float d = length(vec2(vQ.x, vQ.y - clamp(vQ.y, 0.0, vL)));
            float taper = 0.45 + 0.55 * along;                                   // 꼬리 쪽이 가늘고 옅다
            float core = 1.0 - smoothstep(0.2 * taper, 0.4 * taper, d);
            float halo = max(0.0, 1.0 - d); halo = halo * halo * (0.3 + 0.7 * along);
            vec3 hot = mix(vC, vec3(1.0), 0.18);                                 // 하얗게 타지 않게: 채도 있는 중간 밝기 색
            gl_FragColor = vec4((hot * core * 0.8 + vC * halo * 0.32 * (1.0 - core)) * vF, core * 0.6 * vF); }`,
      });
      this.bolts = new THREE.Mesh(g, this.boltMat);
      this.bolts.frustumCulled = false; this.bolts.visible = false; this.bolts.renderOrder = 20;
      scene.add(this.bolts);
    }

    // 섬광 구 (인스턴스 하나): 가운데가 밝고 가장자리가 스러지는 부드러운 빛 덩어리. 서서히 차올랐다 사그라진다
    this.flashGeo = new THREE.SphereGeometry(1, 16, 10);
    this.flashMat = instMat({
      vertexShader: `varying vec3 vN; varying vec3 vV; varying vec3 vI;
        void main(){ vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0); vN = normal; vV = cameraPosition - wp.xyz; vI = instanceColor; gl_Position = projectionMatrix * viewMatrix * wp; }`,
      fragmentShader: `varying vec3 vN; varying vec3 vV; varying vec3 vI;
        void main(){ float f = max(0.0, dot(normalize(vN), normalize(vV))); f = f * f * f; gl_FragColor = vec4(vI * f, f); }`,
    });
    this.flashM = new THREE.InstancedMesh(this.flashGeo, this.flashMat, NFLASH);
    // 충격파 고리 (인스턴스 하나): 카메라를 보는 얇고 옅은 고리
    this.ringGeo = new THREE.PlaneGeometry(2, 2);
    this.ringMat = instMat({
      vertexShader: `varying vec2 vUv; varying vec3 vI; void main(){ vUv = uv * 2.0 - 1.0; vI = instanceColor; gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0); }`,
      fragmentShader: `varying vec2 vUv; varying vec3 vI;
        void main(){ float r = length(vUv); float band = smoothstep(0.62, 0.9, r) * (1.0 - smoothstep(0.9, 1.0, r));           // 안팎으로 부드럽게 스러지는 띠
          float a = band + 0.07 * smoothstep(0.25, 0.9, r) * (1.0 - smoothstep(0.9, 1.0, r)); gl_FragColor = vec4(vI * a, a); }`,
      side: THREE.DoubleSide,
    });
    this.ringM = new THREE.InstancedMesh(this.ringGeo, this.ringMat, NRING);
    // 지면 자국 (인스턴스 하나): 그을음(오래 남는다) + 폭발 불빛이 땅에 비친 빛(금방 사그라진다). 인스턴스 색 = (그을음, 불빛, 텍스처 칸)
    this.decalGeo = new THREE.PlaneGeometry(2, 2); this.decalGeo.rotateX(-Math.PI / 2);
    this.decalMat = instMat({
      ...PREMULT, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
      uniforms: { map: { value: puffTex() }, fogColor: { value: new THREE.Color(0x808890) }, fogNear: { value: 1e5 }, fogFar: { value: 2e5 } },
      vertexShader: `varying vec2 vUv; varying vec3 vI; varying float vFog; uniform float fogNear; uniform float fogFar;
        void main(){ vUv = uv; vI = instanceColor; vec4 mv = viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0); vFog = 1.0 - smoothstep(fogNear, fogFar, -mv.z); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `varying vec2 vUv; varying vec3 vI; varying float vFog; uniform sampler2D map;
        void main(){ vec2 p = vUv * 2.0 - 1.0; float r = length(p);
          vec2 cell = vec2(mod(vI.z, 2.0), floor(vI.z * 0.5));
          vec4 t = texture2D(map, (clamp(vUv, 0.03, 0.97) + cell) * 0.5);
          float sc = min(0.82, vI.x * (1.0 - smoothstep(0.08, 0.5, r)) * (0.3 + 1.1 * t.r) * (0.7 + 0.6 * t.g)) * vFog;
          float gl = max(0.0, 1.0 - r); gl = vI.y * gl * gl * vFog;
          gl_FragColor = vec4(vec3(0.03, 0.026, 0.022) * sc + vec3(1.0, 0.5, 0.17) * gl, sc); }`,
    });
    this.decalM = new THREE.InstancedMesh(this.decalGeo, this.decalMat, NDECAL);
    this.flashes = []; this.rings = []; this.decals = [];
    for (const [me, list, n, order] of [[this.flashM, this.flashes, NFLASH, 21], [this.ringM, this.rings, NRING, 21], [this.decalM, this.decals, NDECAL, 2]]) {
      me.instanceMatrix.setUsage(THREE.DynamicDrawUsage); me.frustumCulled = false; me.count = 0; me.visible = false; me.renderOrder = order;
      me.setColorAt(0, _c.set(0x000000));
      scene.add(me);
      for (let i = 0; i < n; i++) list.push({ on: false, t: 0, life: 1, radius: 1, op: 1, pos: new THREE.Vector3(), col: new THREE.Color(), q: new THREE.Quaternion(), glow: 0, glowLife: 1, cell: 0 });
    }

    // 격파 잔해: 회전하며 떨어지는 작은 조각 (인스턴스 하나 = 드로우 콜 한 번). 햇빛 음영을 받는다
    this.wMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    this.debGeo = new THREE.BoxGeometry(1, 0.45, 0.8);
    this.deb = new THREE.InstancedMesh(this.debGeo, this.wMat, MAXD);
    this.deb.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.deb.frustumCulled = false;
    this.deb.count = 0; this.deb.visible = false;
    this.deb.setColorAt(0, _c.set(0x222222));
    scene.add(this.deb);
    this.debris = [];
    for (let i = 0; i < MAXD; i++) this.debris.push({ on: false, p: new THREE.Vector3(), v: new THREE.Vector3(), q: new THREE.Quaternion(), ax: new THREE.Vector3(1, 0, 0), spin: 0, life: 0, max: 1, size: 0.3, hot: false, col: new THREE.Color() });
    this._dc = 0;
    // 격추 잔해 덩어리: 음영 있는 찌그러진 조각. 중력으로 떨어져 지형·건물에 튀고, 멈추면 연기를 내다 가라앉는다 (인스턴스 하나 = 드로우 콜 한 번, 없으면 그리지 않음)
    this.wGeo = new THREE.IcosahedronGeometry(0.5, 0);
    this.wchunk = new THREE.InstancedMesh(this.wGeo, this.wMat, MAXW);
    this.wchunk.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.wchunk.frustumCulled = false; this.wchunk.count = 0; this.wchunk.visible = false;
    this.wchunk.setColorAt(0, _c.set(0x222222));
    scene.add(this.wchunk);
    this.wrecks = [];
    for (let i = 0; i < MAXW; i++) this.wrecks.push({ on: false, p: new THREE.Vector3(), v: new THREE.Vector3(), q: new THREE.Quaternion(), ax: new THREE.Vector3(1, 0, 0), sc: new THREE.Vector3(1, 1, 1), spin: 0, life: 0, max: 1, size: 0.5, rest: false, bounce: 0, smokeT: 0, hot: 0, col: new THREE.Color() });
    this._wc = 0;
    // 격추된 몸통: 자기 속도를 이어받아 회전하며 떨어지고, 땅에 처박히며 2차 폭발, 멈춘 뒤 연기 기둥, 끝에 가라앉는다
    this.hGeo = hullGeo();
    this.hull = new THREE.InstancedMesh(this.hGeo, this.wMat, MAXH);
    this.hull.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.hull.frustumCulled = false; this.hull.count = 0; this.hull.visible = false;
    this.hull.setColorAt(0, _c.set(0x222222));
    scene.add(this.hull);
    this.hulls = [];
    for (let i = 0; i < MAXH; i++) this.hulls.push({ on: false, p: new THREE.Vector3(), v: new THREE.Vector3(), q: new THREE.Quaternion(), ax: new THREE.Vector3(1, 0, 0), spin: 0, t: 0, life: 1, size: 1, rest: false, hits: 0, smokeT: 0, col: new THREE.Color() });
    this._hc = 0;
    this.later = [];          // 조금 뒤에 이어지는 효과 (2차 폭발·연기 기둥)
    this.onWreckHit = null;   // 몸통이 처음 땅에 부딪힐 때 (pos, size) — combat.js 가 폭발음을 낸다
    this.col = null;    // 충돌 월드 (combat.js 가 넣어 준다): 잔해가 지형·건물에 부딪히고, 지면 자국의 높이를 여기서 읽는다. 없으면 y=0 바닥
    this.waterY = null; // 물 높이 (있으면 그 아래 땅에는 그을음을 남기지 않는다)
    this.density = 1;   // 파티클 개수 배율 (그래픽 품질·자동 조절이 정한다)
  }

  // 잔해 조각: color = 기체 색(0xRRGGBB), n 조각, speed m/s, size m
  debrisBurst(pos, color, n = 10, speed = 12, size = 0.35) {
    n = Math.max(2, Math.round(n * this.density));
    for (let i = 0; i < n; i++) {
      const d = this.debris[this._dc]; this._dc = (this._dc + 1) % MAXD;
      const a = Math.random() * Math.PI * 2, u = Math.random() * 1.6 - 0.6, sv = speed * (0.4 + Math.random() * 0.8);
      d.on = true; d.p.copy(pos);
      d.v.set(Math.cos(a) * Math.sqrt(1 - Math.min(1, u * u)) * sv, u * sv + speed * 0.35, Math.sin(a) * Math.sqrt(1 - Math.min(1, u * u)) * sv);
      d.q.random(); d.ax.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
      d.spin = 6 + Math.random() * 14; d.life = d.max = 1.1 + Math.random() * 0.9; d.size = size * (0.5 + Math.random());
      d.hot = Math.random() < 0.35;
      d.col.set(d.hot ? 0xffa040 : color).multiplyScalar(d.hot ? 1.6 : 0.55 + Math.random() * 0.3);
    }
  }

  // 격추 잔해 덩어리: n 개가 사방으로 튀어 떨어진다. color = 기체 색, size = 조각 크기(m), vel = 기체 속도(이어받음)
  wreckBurst(pos, color, n = 4, speed = 10, size = 0.6, vel = null) {
    n = Math.max(1, Math.round(n * Math.max(0.5, this.density)));
    for (let i = 0; i < n; i++) {
      const d = this.wrecks[this._wc]; this._wc = (this._wc + 1) % MAXW;
      const a = Math.random() * Math.PI * 2, sv = speed * (0.45 + Math.random() * 0.7);
      d.on = true; d.rest = false; d.bounce = 0; d.p.copy(pos);
      d.v.set(Math.cos(a) * sv, speed * (0.3 + Math.random() * 0.6), Math.sin(a) * sv);
      if (vel) d.v.addScaledVector(vel, 0.5);
      d.q.random(); d.ax.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
      d.spin = 3 + Math.random() * 9; d.life = d.max = 4.5 + Math.random() * 2.5;
      d.size = size * (0.6 + Math.random() * 0.8);
      d.sc.set(1 + Math.random() * 0.8, 0.35 + Math.random() * 0.5, 0.7 + Math.random() * 0.6);   // 납작하고 길쭉한 판·덩어리
      d.hot = Math.random() < 0.6 ? 1 : 0; d.smokeT = Math.random() * 0.2;
      d.col.set(Math.random() < 0.35 ? color : 0x3a3d44).multiplyScalar(0.35 + Math.random() * 0.35);
    }
  }

  // 격추된 몸통 하나: pos 에서 vel 을 이어받아 떨어진다. size = 기체 반경(m), quat = 처음 자세, color = 기체 색
  wreckHull(pos, vel, size = 1, quat = null, color = 0x8a93a6) {
    let d = this.hulls.find((h) => !h.on);
    if (!d) { d = this.hulls[this._hc]; this._hc = (this._hc + 1) % MAXH; }
    d.on = true; d.rest = false; d.hits = 0; d.t = 0; d.life = 3.6 + Math.random() * 1.2; d.smokeT = 0;
    d.p.copy(pos); d.v.copy(vel || _u.set(0, 0, 0)).multiplyScalar(0.75); d.v.y += 3 + Math.random() * 4;
    if (quat) d.q.copy(quat); else d.q.identity();
    d.ax.set(Math.random() - 0.5, (Math.random() - 0.5) * 0.5, Math.random() - 0.5).normalize();
    d.spin = 3 + Math.random() * 4; d.size = size;
    d.col.set(color).lerp(_c.set(0x3a3d44), 0.65);   // 그을린 기체 색 (원래 색이 조금 남는다)
  }

  // 따뜻한 색(불·불똥)인지: 식으면서 붉어지게 할 때 쓴다 (푸른 실드·EMP 빛은 색을 바꾸지 않는다)
  _warm(c) { return c.r >= c.g && c.g >= c.b && c.r - c.b > 0.2 ? 0.85 : 0; }

  // 사방으로 퍼지는 파티클. 작고 중력을 받는 것(불똥)은 줄기로, 나머지는 빛 뭉치로
  burst(pos, color, count = 20, speed = 8, life = 0.6, size = 0.3, grav = 6) {
    _c.set(color);
    if (this.density < 1) count = Math.max(1, Math.round(count * this.density));
    const str = grav >= 5 && size <= 0.45, cool = str ? 0 : this._warm(_c), big = size > 0.6;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2, u = Math.random() * 2 - 1, s = Math.sqrt(1 - u * u), v = speed * (0.3 + Math.random() * 0.7);
      if (str) this.streak.spawn(pos.x, pos.y, pos.z, Math.cos(a) * s * v, u * v, Math.sin(a) * s * v, _c.r, _c.g, _c.b, life * (0.5 + Math.random() * 0.6), Math.max(0.03, size * 0.2) * (0.7 + Math.random() * 0.6), grav * 1.3, 0.045);
      else this.glow.spawn(pos.x, pos.y, pos.z, Math.cos(a) * s * v, u * v, Math.sin(a) * s * v, _c.r, _c.g, _c.b,
        life * (0.5 + Math.random() * 0.5), size * (0.6 + Math.random() * 0.8), grav, 0, big ? 0.08 : 0, cool, big ? 1 / (1 + (size - 0.6) * 0.5) : 1);
    }
  }

  // dir 방향 원뿔로 튀는 파티클 (명중 불꽃·총구 화염)
  cone(pos, dir, color, count, speed, spread, life, size, grav = 0) {
    _c.set(color);
    if (this.density < 1 && count > 2) count = Math.max(2, Math.round(count * this.density));
    const str = grav >= 5 && size <= 0.3, cool = str ? 0 : this._warm(_c);
    // dir 에 수직인 두 축
    _u.set(dir.y, dir.z, dir.x).cross(dir).normalize();
    _w.crossVectors(dir, _u);
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2, r = Math.random() * spread, v = speed * (0.35 + Math.random() * 0.65);
      const cx = Math.cos(a) * r, cy = Math.sin(a) * r;
      const vx = (dir.x + _u.x * cx + _w.x * cy) * v, vy = (dir.y + _u.y * cx + _w.y * cy) * v, vz = (dir.z + _u.z * cx + _w.z * cy) * v;
      if (str) this.streak.spawn(pos.x, pos.y, pos.z, vx, vy, vz, _c.r, _c.g, _c.b, life * (0.6 + Math.random() * 0.7), Math.max(0.025, size * 0.22) * (0.7 + Math.random() * 0.6), grav * 1.3, 0.04);
      else this.glow.spawn(pos.x, pos.y, pos.z, vx, vy, vz, _c.r, _c.g, _c.b, life * (0.5 + Math.random() * 0.5), size * (0.6 + Math.random() * 0.8), grav, 0, 0, cool);
    }
  }

  // 한 점에서 천천히 퍼지는 빛 꼬리 (엔진 불꽃·미사일 분사)
  puff(pos, color, size = 0.25, life = 0.7, jitter = 0.4) {
    _c.set(color);
    this.glow.spawn(pos.x, pos.y, pos.z, (Math.random() - 0.5) * jitter, (Math.random() - 0.5) * jitter + 0.2, (Math.random() - 0.5) * jitter,
      _c.r, _c.g, _c.b, life, size, -0.3, 1.2, 0, this._warm(_c), 0.85);
  }

  // 어두운 연기 한 덩이 (손상된 기체·폭발 잔해). tone: 밝기 0..1. 바람에 실려 흘러가며 부풀다 흩어진다
  smoke(pos, size = 0.6, life = 1.3, tone = 0.12, spread = 0.6) {
    const t = tone * (0.75 + Math.random() * 0.5);
    this.vol.spawnVol(pos.x + (Math.random() - 0.5) * spread * 0.5, pos.y + (Math.random() - 0.5) * spread * 0.5, pos.z + (Math.random() - 0.5) * spread * 0.5,
      (Math.random() - 0.5) * spread, 0.5 + Math.random() * 0.9, (Math.random() - 0.5) * spread,
      t, t, t * 1.06, life * (0.7 + Math.random() * 0.6) * (0.8 + 0.45 * this.density), size * (0.7 + Math.random() * 0.6), -0.7, 1.5, 0, 0, 0.1, 0.74);
  }

  // 불길 한 덩이 (불붙은 기체·잔해): 밝게 타오르다 어두운 연기로 식는다
  flame(pos, size = 0.5, life = 0.6, spread = 0.3) {
    this.vol.spawnVol(pos.x + (Math.random() - 0.5) * spread, pos.y + (Math.random() - 0.5) * spread, pos.z + (Math.random() - 0.5) * spread,
      (Math.random() - 0.5) * spread * 2, 0.6 + Math.random() * 0.8, (Math.random() - 0.5) * spread * 2,
      0.08, 0.075, 0.075, life * (0.8 + Math.random() * 0.4), size * (0.7 + Math.random() * 0.6), -1.6, 1.3, 1 + Math.random() * 0.2, 2.2 / life, 0.05, 0.8);
  }

  // 미사일·로켓 분사 연기 한 덩이: 분사구에서는 뜨겁게 빛나고 곧 희뿌연 연기 띠로 남는다. (vx,vy,vz) = 연기가 이어받는 속도
  exhaust(pos, vx = 0, vy = 0, vz = 0, size = 0.5, life = 1.8, tone = 0.6) {
    const t = tone * (0.85 + Math.random() * 0.3);
    this.vol.spawnVol(pos.x, pos.y, pos.z, vx + (Math.random() - 0.5) * 0.5, vy + (Math.random() - 0.5) * 0.5 + 0.25, vz + (Math.random() - 0.5) * 0.5,
      t, t, t * 1.03, life * (0.8 + Math.random() * 0.4) * (0.7 + 0.5 * this.density), size * (0.8 + Math.random() * 0.4), -0.25, 1.5, 0.8, 16, 0.03, 0.5);
  }

  // 먼지 뭉치 (탄이 땅·벽에 박힐 때, 폭풍이 지면을 쓸 때). color = 먼지 색
  dust(pos, n = 2, size = 0.4, speed = 1.2, color = 0x5a5348, life = 0.9) {
    _c.set(color);
    n = Math.max(1, Math.round(n * this.density));
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283, v = speed * (0.4 + Math.random() * 0.8);
      this.vol.spawnVol(pos.x, pos.y, pos.z, Math.cos(a) * v, 0.3 + Math.random() * 0.8, Math.sin(a) * v, _c.r, _c.g, _c.b, life * (0.7 + Math.random() * 0.6), size * (0.7 + Math.random() * 0.6), -0.2, 2.2, 0, 0, 0.06, 0.42);
    }
  }

  // 손상 연기 꼬리 한 덩이 (내 기체용 — 카메라 가까운 입자는 부피 풀이 알아서 옅게 그린다). tone: 밝기
  trail(x, y, z, vx, vy, vz, tone, life, size) {
    this.vol.spawnVol(x, y, z, vx, vy, vz, tone, tone, tone * 1.06, life, size, 0.4, 1.4, 0, 0, 0.08, 0.62);
  }

  // 지면 높이 (충돌 월드의 지형). 지형이 없으면 0
  _groundY(x, z) { const c = this.col; return c && c.heightFn ? c.height(x, z) : 0; }

  // 지면 자국: 폭발이 땅 가까이서 터지면 그을음이 남고, 조금 떠 있어도 불빛이 땅에 비친다
  scorch(pos, scale = 1) {
    const gy = this._groundY(pos.x, pos.z), h = pos.y - gy, reach = 3 + 9 * scale;
    if (!(h > -3 && h < reach)) return;
    if (this.waterY != null && gy < this.waterY + 0.05) return;
    const near = 1 - Math.max(0, h) / reach, burn = h < 1.5 + 2.5 * scale ? 0.8 * near : 0;
    let d = null;
    for (const o of this.decals) {   // 같은 자리에 겹치면 새로 만들지 않고 불빛만 다시 (그을음이 새카맣게 쌓이지 않게)
      if (o.on && o.t < o.life - 5 && Math.abs(o.pos.x - pos.x) + Math.abs(o.pos.z - pos.z) < 1.2 + o.radius * 0.3) { d = o; break; }
    }
    if (d) { d.glow = Math.max(d.glow * 0.5, 0.34 * near * near); d.glowT = 0; d.glowLife = 0.7 + 0.5 * scale; d.burn = Math.max(d.burn, burn); return; }
    d = this.decals[0];
    for (const o of this.decals) { if (!o.on) { d = o; break; } if (o.life - o.t < d.life - d.t) d = o; }
    const e = 0.9;
    _n.set(this._groundY(pos.x - e, pos.z) - this._groundY(pos.x + e, pos.z), 2 * e, this._groundY(pos.x, pos.z - e) - this._groundY(pos.x, pos.z + e)).normalize();
    if (_n.y < 0.55) return;                                   // 가파른 벼랑에는 남기지 않는다
    d.on = true; d.t = 0; d.life = 16 + Math.random() * 8; d.radius = (3.4 + 4.4 * scale) * (0.65 + 0.35 * near);
    d.pos.set(pos.x, gy + 0.1, pos.z); d.q.setFromUnitVectors(UP, _n).multiply(_q.setFromAxisAngle(UP, Math.random() * 6.283));
    d.burn = burn; d.glow = 0.34 * near * near; d.glowT = 0; d.glowLife = 0.7 + 0.5 * scale; d.cell = (Math.random() * 4) | 0;
  }

  // 폭발: 불덩이(뜨거운 심 → 주황 → 검은 연기로 식는다) + 중력으로 떨어지는 불똥 줄기 + 남아서 흘러가는 연기 + 지면 먼지·그을음
  explosion(pos, scale = 1) {
    const q = Math.max(0.4, this.density), s = scale, sm = Math.min(s, 3), x = pos.x, y = pos.y, z = pos.z, V = this.vol;
    const nf = Math.max(2, Math.round((5 + 4 * sm) * q));
    for (let i = 0; i < nf; i++) {      // 불덩이
      const a = Math.random() * 6.283, u = Math.random() * 1.5 - 0.5, c = Math.sqrt(1 - Math.min(1, u * u)), v = (1.2 + Math.random() * 3.4) * s;
      V.spawnVol(x + Math.cos(a) * c * 0.35 * s, y + u * 0.35 * s, z + Math.sin(a) * c * 0.35 * s, Math.cos(a) * c * v, u * v + 0.6 * s, Math.sin(a) * c * v,
        0.085, 0.08, 0.078, (1.5 + Math.random() * 1.1) * (0.8 + 0.25 * sm) * (0.7 + 0.3 * this.density), (0.85 + Math.random() * 0.75) * s, -1.5, 1.7, 1.05 + Math.random() * 0.3, 2.9 / (0.7 + 0.3 * sm), 0.08 + 0.04 * sm, 0.86);
    }
    const ns = Math.round(Math.min(9, 3 + 2 * s) * q);
    for (let i = 0; i < ns; i++) {      // 오래 남는 검은 연기
      const a = Math.random() * 6.283, v = (0.4 + Math.random() * 1.4) * s, t = 0.085 + Math.random() * 0.06;
      V.spawnVol(x + Math.cos(a) * 0.6 * s, y + (Math.random() - 0.3) * 0.8 * s, z + Math.sin(a) * 0.6 * s, Math.cos(a) * v, 0.7 + Math.random() * 1.2, Math.sin(a) * v,
        t, t, t * 1.05, (2.8 + Math.random() * 1.8) * (0.55 + 0.45 * this.density), (1.1 + Math.random() * 0.6) * s, -0.6, 2.2, 0.22, 1.6, 0.25, 0.78);
    }
    if (this.density >= 1) {            // 높음: 회갈색 중간 톤 연기 덩이를 한 겹 더 — 검은 덩어리만 있을 때보다 부피와 층(밝은 윗면·어두운 밑면)이 생긴다. 천천히 나타나고 천천히 스러진다
      for (let i = 0, n = Math.round(Math.min(6, 2 + 1.5 * s)); i < n; i++) {
        const a = Math.random() * 6.283, v = (0.3 + Math.random() * 0.9) * s, t = 0.27 + Math.random() * 0.12;
        V.spawnVol(x + Math.cos(a) * 0.9 * s, y + (Math.random() - 0.2) * s, z + Math.sin(a) * 0.9 * s, Math.cos(a) * v, 0.5 + Math.random() * 0.9, Math.sin(a) * v,
          t * 1.08, t * 0.98, t * 0.86, 3.2 + Math.random() * 1.6, (1.5 + Math.random() * 0.8) * s, -0.45, 2.3, 0.1, 1.6, 0.4, 0.58);
      }
    }
    const nk = Math.round((14 + 10 * sm) * q), ks = 0.6 + 0.4 * s;
    for (let i = 0; i < nk; i++) {      // 불똥 줄기
      const a = Math.random() * 6.283, u = Math.random() * 1.7 - 0.7, c = Math.sqrt(1 - Math.min(1, u * u)), v = (6 + Math.random() * 17) * ks, w = Math.random();
      this.streak.spawn(x, y, z, Math.cos(a) * c * v, u * v, Math.sin(a) * c * v, 1, 0.62 + 0.3 * w, 0.24 + 0.4 * w, 0.45 + Math.random() * 0.75, (0.035 + Math.random() * 0.03) * (0.7 + 0.3 * sm), 13, 0.05);
    }
    const ne = Math.round(6 * q);
    for (let i = 0; i < ne; i++) {      // 천천히 떨어지는 불씨
      const a = Math.random() * 6.283, v = (2 + Math.random() * 6) * ks;
      this.glow.spawn(x, y, z, Math.cos(a) * v, (Math.random() * 1.4 - 0.3) * v, Math.sin(a) * v, 1, 0.6, 0.24, 1.1 + Math.random() * 0.8, (0.1 + Math.random() * 0.08) * (0.7 + 0.3 * sm), 5, 0, 0, 0.9);
    }
    this.flash(pos, 0xffc890, 3.0 * s, 0.36);
    this.ring(pos, 0xffd2a0, 6 * s, 0.5);
    const h = y - this._groundY(x, z);
    if (h < 2.5 * s + 1 && h > -2) { _p.set(x, y - Math.max(0, h) + 0.3, z); this.dust(_p, 5, 0.9 * s, 5 * s, 0x4c463e, 1.9); }   // 폭풍이 지면을 쓸어 먼지가 퍼진다
    if (s >= 0.9) {                      // 불붙은 파편: 포물선으로 날아가며 연기 꼬리를 남긴다
      const nt = Math.round(Math.min(7, 2 + 2 * sm) * q);
      for (let i = 0; i < nt; i++) this._trail(pos, s);
    }
    this.scorch(pos, s);
  }
  _trail(pos, s) {
    const T = this.trails || (this.trails = []); if (T.length > 26) return;
    const a = Math.random() * 6.283, v = (7 + Math.random() * 9) * (0.6 + 0.4 * Math.min(3, s));
    T.push({ p: pos.clone(), x: Math.cos(a) * v, y: (0.45 + Math.random() * 0.8) * v, z: Math.sin(a) * v, t: 0, life: 0.8 + Math.random() * 0.7, n: 0, s: (0.22 + Math.random() * 0.16) * (0.7 + 0.3 * Math.min(3, s)) });
  }
  _trailUpdate(dt) {
    const T = this.trails; if (!T) return;
    for (let i = T.length - 1; i >= 0; i--) {
      const d = T[i]; d.t += dt; if (d.t >= d.life) { T.splice(i, 1); continue; }
      d.y -= 13 * dt; d.p.x += d.x * dt; d.p.y += d.y * dt; d.p.z += d.z * dt;
      if (d.p.y < this._groundY(d.p.x, d.p.z)) { this.dust(d.p, 1, 0.4, 1, 0x4c463e, 0.8); T.splice(i, 1); continue; }
      if ((d.n -= dt) > 0) continue; d.n = 0.045;
      const k = 1 - d.t / d.life, g = 0.1 + Math.random() * 0.05;
      this.vol.spawnVol(d.p.x, d.p.y, d.p.z, d.x * 0.08, 0.3, d.z * 0.08, g, g, g, 0.7 + 0.5 * k, d.s * (0.6 + 0.5 * k), -0.3, 2.1, 0.95 * k, 3.4, 0.05, 0.5 + 0.2 * k);
    }
  }

  // 격파 폭발: 여러 겹으로 터진다 — 솟아오르는 큰 불덩이 → 2차 폭발 연쇄 → 옅은 이중 충격파 → 오래 남아 흘러가는 검은 연기 기둥과 불씨
  // 섬광은 따뜻한 색으로 서서히 차올랐다 사그라진다 (눈부신 흰 번쩍임 없음). lastBlast 는 조종석 효과(열기·흔들림)가 읽는다
  destroy(pos, scale = 1) {
    const k = Math.max(0.6, scale), q = Math.max(0.4, this.density), V = this.vol, km = Math.min(k, 3);
    this.explosion(pos, k * 1.25);
    this.flash(pos, 0xffe2b8, 4.5 * k, 0.32);                                 // 밝은 중심 (부드럽게)
    this.flash(pos, 0xff9a48, 8 * k, 1.0);                                    // 남는 불빛
    this.ring(pos, 0xffe6cc, 10 * k, 0.45);
    const nf = Math.round((5 + 3 * km) * q);
    for (let i = 0; i < nf; i++) {      // 솟아오르는 큰 불덩이 (버섯 모양으로 말려 오른다)
      const a = Math.random() * 6.283, v = (0.6 + Math.random() * 2.2) * k;
      V.spawnVol(pos.x + Math.cos(a) * 0.7 * k, pos.y + (Math.random() - 0.2) * 1.2 * k, pos.z + Math.sin(a) * 0.7 * k, Math.cos(a) * v, (1.6 + Math.random() * 2.6) * k, Math.sin(a) * v,
        0.07, 0.066, 0.066, (2.3 + Math.random() * 1.3) * (0.7 + 0.3 * this.density), (1.5 + Math.random() * 1.1) * k, -2.2, 1.6, 1.25 + Math.random() * 0.3, 1.9, 0.12 + 0.04 * km, 0.88);
    }
    const nk = Math.round(22 * km * q);
    for (let i = 0; i < nk; i++) {      // 멀리 튀는 불티
      const a = Math.random() * 6.283, u = Math.random() * 1.6 - 0.5, c = Math.sqrt(1 - Math.min(1, u * u)), v = (14 + Math.random() * 22) * (0.6 + 0.4 * k);
      this.streak.spawn(pos.x, pos.y, pos.z, Math.cos(a) * c * v, u * v, Math.sin(a) * c * v, 1, 0.82, 0.55, 0.5 + Math.random() * 0.7, 0.04 + Math.random() * 0.035, 11, 0.055);
    }
    this.debrisBurst(pos, 0x3a3f4a, Math.round((5 + 3 * k) * q), 10 + 3 * k, 0.2 + 0.1 * k);
    const L = this.later, at = pos.clone();
    const n2 = Math.min(5, 1 + Math.round(k * 1.2));
    for (let i = 0; i < n2; i++) L.push({ t: 0.12 + i * 0.14 + Math.random() * 0.08, f: () => {    // 2차 폭발 연쇄 (작은 불덩이와 불똥)
      _s.set((Math.random() - 0.5) * 3.2 * k, (Math.random() - 0.2) * 2.4 * k, (Math.random() - 0.5) * 3.2 * k).add(at);
      for (let j = 0, n = Math.max(1, Math.round(3 * q)); j < n; j++) this.flame(_s, 1.3 * k, 1.5, 0.8 * k);
      this.burst(_s, 0xffc070, Math.round(9 * q), 11 * k, 0.6, 0.22, 10);
      this.flash(_s, 0xffcf98, 3.2 * k, 0.34);
    } });
    L.push({ t: 0.2, f: () => this.ring(at, 0xffd9b0, 16 * k, 0.8) });                  // 늦게 퍼지는 둘째 충격파
    for (let i = 0; i < 7; i++) L.push({ t: 0.3 + i * 0.28, f: () => {                  // 2초쯤 이어지는 연기 기둥 (밑동은 아직 불빛이 남아 있다)
      _s.set(at.x, at.y + i * 0.7 * k, at.z);
      for (let j = 0; j < Math.max(1, Math.round(3 * q)); j++) {
        const t = 0.055 + Math.random() * 0.04;
        V.spawnVol(_s.x + (Math.random() - 0.5) * 1.4 * k, _s.y + (Math.random() - 0.5) * k, _s.z + (Math.random() - 0.5) * 1.4 * k, (Math.random() - 0.5) * 1.2 * k, 1.1 + Math.random() * 1.4, (Math.random() - 0.5) * 1.2 * k,
          t, t, t * 1.05, (3.4 + Math.random() * 2) * (0.5 + 0.5 * this.density), (1.5 + i * 0.2) * k, -0.8, 2.1, i < 3 ? 0.5 : 0.12, 1.4, 0.3, 0.8);
      }
    } });
    this.lastBlast = { pos: at, scale: k, t: 0 };
  }

  spark(pos, color = 0xffd27a, n = 8) { this.burst(pos, color, n, 6, 0.36, 0.16, 12); }

  // 명중 불꽃: 탄이 날아온 반대쪽으로 불똥 줄기가 튄다 (dir = 탄 진행 방향)
  hitSpark(pos, dir, color = 0xffd27a, n = 7, big = false, flash = true) {
    _s.copy(dir).multiplyScalar(-1);
    this.cone(pos, _s, color, Math.ceil(n * 0.6), big ? 9 : 7, 0.9, 0.26, big ? 0.14 : 0.1, 9);   // 작고 적게 — 적 몸체를 가리지 않게
    if (!flash) return;
    this.flash(pos, color, big ? 0.7 : 0.45, 0.18);
  }

  // 탄이 땅·벽에 박힘: 불똥 몇 줄기 + 먼지 뭉치 (dir = 탄 진행 방향). 땅 가까이면 흙먼지, 아니면 회색 콘크리트 가루
  impact(pos, dir, n = 4) {
    _s.copy(dir).multiplyScalar(-1);
    this.cone(pos, _s, 0xffd27a, n, 8, 0.9, 0.26, 0.15, 9);
    const ground = pos.y - this._groundY(pos.x, pos.z) < 0.9;
    _p.copy(pos).addScaledVector(_s, 0.25);
    this.dust(_p, 2, 0.34, 1.1, ground ? 0x5e5546 : 0x5c5c60, 0.8);
  }

  // 총구 섬광 (dir = 발사 방향): 작고 짧게, 총구 앞에만. scale 로 기체 크기에 맞춘다
  muzzle(pos, dir, color, scale = 1) {
    this.cone(pos, dir, color, 2, 6 * scale, 0.25, 0.08, 0.09 * scale, 0);
    _c.set(color).lerp(_cw, 0.15).multiplyScalar(0.7);   // 작고 어둡게, 하얗게 타지 않는 색
    this.glow.spawn(pos.x, pos.y, pos.z, dir.x * 2 * scale, dir.y * 2 * scale, dir.z * 2 * scale, _c.r, _c.g, _c.b, 0.08, 0.11 * scale, 0, 0, 0, 0, 0.45);
  }

  _slot(list) {
    let best = list[0];
    for (const f of list) { if (!f.on) return f; if (f.t / f.life > best.t / best.life) best = f; }
    return best;   // 빈 자리가 없으면 가장 오래된 것을 재사용
  }

  // 섬광 구: 0.06~0.15초에 걸쳐 차올랐다 사그라진다. 클수록 옅다 (큰 섬광이 화면을 하얗게 덮지 않게)
  flash(pos, color, radius, life) {
    const f = this._slot(this.flashes);
    f.on = true; f.t = 0; f.life = Math.max(0.1, life); f.radius = radius; f.op = 0.42 / (1 + radius * 0.06);
    f.pos.copy(pos); f.col.set(color);
  }

  // 카메라를 향해 퍼지는 옅은 충격파 고리
  // 보호막이 막은 자리에 육각 조각을 띄운다. a: 맞은 쪽 · point: 맞은 점(없으면 겉면) · from: 쏜 쪽
  shield(a, point, from, col = 0x46b4ff, o = {}) {
    const R0 = Math.max(0.3, a.bodyR || a.radius || 1), H = this.hex || (this.hex = new HexHits(this.scene)), big = (R0 > 1.6 || a.static) && !a.isPlayer;
    if (big && !a.shBox) {   // 겉모습의 실제 크기 (한 번만 잰다): 조각이 몸체 안에 묻히지 않게
      const m = (a.model && (a.model.isMesh || a.model.children.length) && a.model) || (a.unit && a.unit.group), M = R0 * 3; let h = R0, y0 = -R0, y1 = R0;
      if (m) { _shB.setFromObject(m); if (!_shB.isEmpty()) { h = Math.min(M, Math.max(R0, (_shB.max.x - _shB.min.x) / 2, (_shB.max.z - _shB.min.z) / 2) * 0.92); y0 = Math.max(-M, _shB.min.y - a.pos.y); y1 = Math.min(M, _shB.max.y - a.pos.y); } } a.shBox = [h, Math.min(y0, -0.5), Math.max(y1, 0.5)];
    }
    const p = _shP, n = _shN, d = _shD, Q = a.shBox, R = big ? Q[0] : R0;
    if (big) {   // 맞은 점에서 쏜 쪽으로 나가 겉면(원통)과 만나는 자리
      if (point) p.copy(point).sub(a.pos); else p.set(0, (Q[1] + Q[2]) / 2, 0); d.copy(from || a.pos).sub(a.pos).sub(p); if (d.lengthSq() < 1e-4) d.set(0, 1, 0); d.normalize();
      const l = Math.hypot(p.x, p.z), k = d.x * d.x + d.z * d.z, m = p.x * d.x + p.z * d.z; let t = l < R && k > 1e-4 ? (-m + Math.sqrt(Math.max(0, m * m - k * (l * l - R * R)))) / k : 0; if (Math.abs(d.y) > 1e-3) { const ty = ((d.y > 0 ? Q[2] : Q[1]) - p.y) / d.y; if (ty >= 0) t = Math.min(t, ty); }
      p.addScaledVector(d, t + 0.3 + R * 0.04); n.set(p.x, 0, p.z).normalize().addScaledVector(d, 1.3).normalize();
    } else { d.copy(from || point || a.pos).sub(a.pos); if (d.lengthSq() < 1e-4) d.set(0, 1, 0); d.normalize(); n.copy(d); p.copy(d).multiplyScalar(R * 1.25 + 0.2); }
    const r = o.r || (big ? Math.min(9, Math.max(1.8, R * 0.5)) : R * 1.15), t0 = H.L.length; H.hit(a, p, n, r, col, o);
    if (H.L.length > t0 && !o.quiet) H.shards(p.add(a.pos), n, r * 0.6, col, 2, 0.22, 0.6);
  }
  shieldBreak(pos, r, col = 0x46b4ff) { (this.hex || (this.hex = new HexHits(this.scene))).shards(pos, null, r, col, 14, 0.2, 0.85); }
  ring(pos, color, radius, life = 0.45) {
    const f = this._slot(this.rings);
    f.on = true; f.t = 0; f.life = life; f.radius = radius; f.op = 0.11;   /* 옅게: 겹겹이 원으로 보이지 않게 */
    f.pos.copy(pos); f.col.set(color);
  }

  // 예광탄 그리기: 매 프레임 beginBolts → bolt()* → endBolts
  beginBolts() { this._bi = 0; }
  // pos = 가운데, dir = 진행 방향, len = 길이, width = 심의 굵기 (후광은 그 바깥으로 번진다)
  bolt(pos, dir, len, color, width = 0.3) {
    const i = this._bi;
    if (i >= MAXB) return;
    const j = i * 3, k = i * 4, h = len * 0.5, A = this.bA, B = this.bB, C = this.bC;
    A[j] = pos.x - dir.x * h; A[j + 1] = pos.y - dir.y * h; A[j + 2] = pos.z - dir.z * h;
    B[j] = pos.x + dir.x * h; B[j + 1] = pos.y + dir.y * h; B[j + 2] = pos.z + dir.z * h;
    _c.set(color);
    C[k] = _c.r; C[k + 1] = _c.g; C[k + 2] = _c.b; C[k + 3] = width * 2.3;
    this._bi = i + 1;
  }
  endBolts() {
    const n = this._bi | 0;
    this.boltGeo.instanceCount = n;
    this.bolts.visible = n > 0;   // 날아가는 탄이 없으면 드로우 콜을 아낀다
    if (n > 0) {
      for (const a of [this.bAa, this.bBa, this.bCa]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; }
    }
  }

  update(dt, camera, viewH) {
    const scale = viewH / (2 * Math.tan((camera.fov * Math.PI) / 360));
    this.time += dt;
    // 안개·햇빛 방향 (연기가 장면의 안개에 묻히고 해 쪽이 밝게)
    const fog = this.scene.fog, VU = this.vol.mat.uniforms, DU = this.decalMat.uniforms;
    if (fog && fog.isFog) { const fc = fog.color; VU.lightK.value = Math.min(1, 0.52 + 1.1 * (0.3 * fc.r + 0.59 * fc.g + 0.11 * fc.b));   // 밤·어두운 맵에서는 연기도 어둡게
      VU.fogColor.value.copy(fog.color); VU.fogNear.value = fog.near; VU.fogFar.value = fog.far; DU.fogNear.value = fog.near; DU.fogFar.value = fog.far; }
    if (!this._sun && !(this._sunT > 0)) { this._sunT = 120; for (const o of this.scene.children) if (o.isDirectionalLight) { this._sun = o; break; } }
    if (this._sunT > 0) this._sunT--;
    if (this._sun) VU.lightV.value.copy(this._sun.position).sub(this._sun.target.position).normalize().transformDirection(camera.matrixWorldInverse);
    this.glow.update(dt, scale, viewH);
    this.vol.update(dt, scale, viewH, this.wind, this.density >= 1 && this.col && this.col.heightFn ? (this._gfn || (this._gfn = (x, z) => this.col.height(x, z))) : null);
    this.streak.update(dt, scale);
    if (this.hex) this.hex.step(dt);
    this._trailUpdate(dt);
    if (this.lastBlast) this.lastBlast.t += dt;
    const L = this.later;
    for (let i = L.length - 1; i >= 0; i--) if ((L[i].t -= dt) <= 0) { const e = L[i]; L.splice(i, 1); e.f(); }

    // 섬광 구: 부드럽게 차올랐다 사그라진다. 카메라가 구 안으로 들어가기 전에 미리 옅어진다 (툭 사라지거나 화면을 덮지 않게)
    let n = 0;
    for (const f of this.flashes) {
      if (!f.on) continue;
      f.t += dt;
      const k = f.t / f.life;
      if (k >= 1) { f.on = false; continue; }
      const kr = Math.min(0.4, Math.max(0.12, (0.06 + 0.012 * Math.min(8, f.radius)) / f.life));   // 큰 섬광일수록 더 천천히 차오른다
      const up = k < kr ? k / kr : 1, dn = k < kr ? 1 : (1 - k) / (1 - kr);
      const R = f.radius * (0.45 + k * 0.75), dR = f.pos.distanceTo(camera.position) / R, nearK = dR < 1.15 ? 0 : dR > 2.4 ? 1 : (dR - 1.15) / 1.25;
      const o = f.op * up * up * (3 - 2 * up) * dn * dn * nearK;
      this.flashM.setMatrixAt(n, _m.compose(f.pos, _q.identity(), _s.setScalar(R)));
      this.flashM.setColorAt(n, _c.copy(f.col).multiplyScalar(o));
      n++;
    }
    this._inst(this.flashM, n);
    n = 0;
    for (const f of this.rings) {
      if (!f.on) continue;
      f.t += dt;
      const k = f.t / f.life;
      if (k >= 1) { f.on = false; continue; }
      const e = 1 - (1 - k) * (1 - k), up = k < 0.14 ? k / 0.14 : 1;        // 빠르게 퍼졌다가 느려짐
      this.ringM.setMatrixAt(n, _m.compose(f.pos, camera.quaternion, _s.setScalar(f.radius * (0.12 + 0.88 * e))));
      this.ringM.setColorAt(n, _c.copy(f.col).multiplyScalar(f.op * up * (1 - k) * (1 - k)));
      n++;
    }
    this._inst(this.ringM, n);
    n = 0;
    for (const d of this.decals) {
      if (!d.on) continue;
      d.t += dt; d.glowT += dt;
      if (d.t >= d.life) { d.on = false; continue; }
      const up = Math.min(1, d.t / 0.35), out = Math.min(1, (d.life - d.t) / 4), gk = d.glowT / d.glowLife, gu = Math.min(1, d.glowT / 0.14);
      this.decalM.setMatrixAt(n, _m.compose(d.pos, d.q, _s.setScalar(d.radius)));
      this.decalM.setColorAt(n, _c.setRGB(d.burn * up * out, gk < 1 ? d.glow * gu * (1 - gk) * (1 - gk) : 0, d.cell));
      n++;
    }
    this._inst(this.decalM, n);
    // 잔해
    n = 0;
    for (const d of this.debris) {
      if (!d.on) continue;
      d.life -= dt;
      if (d.life <= 0) { d.on = false; continue; }
      d.v.y -= 18 * dt; d.v.multiplyScalar(1 - 0.6 * dt);
      d.p.addScaledVector(d.v, dt);
      d.q.multiply(_q.setFromAxisAngle(d.ax, d.spin * dt));
      const k = Math.min(1, d.life / 0.35);
      _m.compose(d.p, d.q, _s.setScalar(d.size * k));
      this.deb.setMatrixAt(n, _m);
      this.deb.setColorAt(n, d.col);
      if (d.hot && Math.random() < dt * 22) this.glow.spawn(d.p.x, d.p.y, d.p.z, 0, 0.4, 0, 1, 0.55, 0.2, 0.35, d.size * 1.2, -0.2, 0.8, 0, 0.9);   // 불붙은 조각의 불씨 꼬리
      n++;
    }
    this._inst(this.deb, n);
    this._wreckUpdate(dt);
  }

  // 인스턴스 메시 마무리: 개수·버퍼 갱신, 없으면 숨겨 드로우 콜을 쓰지 않는다
  _inst(me, n) {
    if (n || me.count) {
      me.count = n;
      me.instanceMatrix.needsUpdate = true;
      if (me.instanceColor) me.instanceColor.needsUpdate = true;
    }
    me.visible = n > 0;
  }

  // 잔해 덩어리: 중력 · 지형/건물 튕김 · 멈춘 뒤 연기 · 끝에 가라앉으며 작아진다
  _wreckUpdate(dt) {
    let n = 0;
    const col = this.col;
    for (const d of this.wrecks) {
      if (!d.on) continue;
      d.life -= dt;
      if (d.life <= 0) { d.on = false; continue; }
      const r = d.size * 0.4;
      if (!d.rest) {
        d.v.y -= 20 * dt; d.v.multiplyScalar(1 - 0.25 * dt);
        d.p.addScaledVector(d.v, dt);
        d.q.multiply(_q.setFromAxisAngle(d.ax, d.spin * dt));
        let hit = false;
        if (col) { if (col.querySphere(d.p, r, _hitW)) { hit = true; d.p.addScaledVector(_hitW.normal, _hitW.depth); } }
        else if (d.p.y < r) { hit = true; d.p.y = r; _hitW.normal.set(0, 1, 0); }
        if (hit) {
          const vn = d.v.dot(_hitW.normal);
          if (vn < 0) d.v.addScaledVector(_hitW.normal, -1.45 * vn);     // 튕김 (반발 0.45)
          d.v.multiplyScalar(0.55); d.spin *= 0.5; d.bounce++;
          if (d.bounce === 1 && d.hot) this.burst(d.p, 0xffa040, 4, 4, 0.35, 0.14, 10);   // 첫 충돌 불똥
          if (d.v.lengthSq() < 2.5 || d.bounce > 4) { d.rest = true; d.v.set(0, 0, 0); }
        }
      }
      // 연기: 불붙은 조각은 진하게, 오래. 날아가는 동안은 짧은 꼬리
      if ((d.smokeT -= dt) <= 0) {
        const left = d.life / d.max;
        d.smokeT = d.rest ? 0.28 + (1 - left) * 0.5 : 0.07;
        if (d.hot || !d.rest) this.smoke(d.p, d.rest ? 0.9 + d.size : 0.45 + d.size * 0.5, d.rest ? 2.2 : 0.8, d.hot ? 0.07 : 0.16, 0.3);
        if (d.hot && !d.rest && Math.random() < 0.6) this.glow.spawn(d.p.x, d.p.y, d.p.z, 0, 0.3, 0, 1, 0.5, 0.18, 0.3, d.size * 0.9, -0.2, 0.8);
      }
      const k = Math.min(1, d.life / 0.8);   // 끝 0.8초: 가라앉으며 작아진다
      _s.copy(d.sc).multiplyScalar(d.size * k);
      if (d.rest && k < 1) d.p.y -= dt * 0.25;
      _m.compose(d.p, d.q, _s);
      this.wchunk.setMatrixAt(n, _m);
      this.wchunk.setColorAt(n, d.col);
      n++;
    }
    if (n || this.wchunk.count) {
      this.wchunk.count = n;
      this.wchunk.instanceMatrix.needsUpdate = true;
      if (this.wchunk.instanceColor) this.wchunk.instanceColor.needsUpdate = true;
    }
    this.wchunk.visible = n > 0;
    this._hullUpdate(dt);
  }

  _hullUpdate(dt) {
    let n = 0;
    const col = this.col;
    for (const d of this.hulls) {
      if (!d.on) continue;
      d.t += dt;
      if (d.t >= d.life) { d.on = false; continue; }
      const R = d.size * 0.7;
      if (!d.rest) {
        d.v.y -= 22 * dt; d.v.multiplyScalar(1 - 0.3 * dt);
        d.p.addScaledVector(d.v, dt);
        d.q.premultiply(_q.setFromAxisAngle(d.ax, d.spin * dt));
        let hit = false;
        if (col) { if (col.querySphere(d.p, R, _hitW)) { hit = true; d.p.addScaledVector(_hitW.normal, _hitW.depth); } }
        else if (d.p.y < R) { hit = true; d.p.y = R; _hitW.normal.set(0, 1, 0); }
        if (hit) {
          const vn = d.v.dot(_hitW.normal); if (vn < 0) d.v.addScaledVector(_hitW.normal, -1.35 * vn);
          d.v.multiplyScalar(0.45); d.spin *= 0.45; d.hits++;
          if (d.hits === 1) {   // 땅에 처박힘: 작은 2차 폭발과 덩어리 몇 개
            this.explosion(d.p, 0.45 + d.size * 0.12);
            this.wreckBurst(d.p, d.col.getHex(), 2, 6, 0.3 + d.size * 0.25);
            if (this.onWreckHit) this.onWreckHit(d.p, d.size);
          }
          if (d.v.lengthSq() < 4 || d.hits > 3) { d.rest = true; d.v.set(0, 0, 0); }
        }
      }
      if ((d.smokeT -= dt) <= 0) {   // 떨어지는 동안은 진한 꼬리와 불, 멈춘 뒤에는 피어오르는 연기 기둥
        d.smokeT = d.rest ? 0.16 : 0.045;
        this.smoke(d.p, (d.rest ? 1.3 : 0.9) * d.size, d.rest ? 2.2 : 1.5, 0.07, d.size * 0.6);
        if (!d.rest) { if ((d.fl = !d.fl)) this.flame(d.p, 0.6 * d.size, 0.5, 0.25 * d.size); }                     // 떨어지는 동안: 불길이 붙어 끌린다
        else if (Math.random() < 0.45) this.flame(d.p, 0.4 * d.size, 0.6, 0.3 * d.size);                         // 멈춘 뒤에도 잔불이 남아 어두운 곳에서 보인다
      }
      const end = d.life - d.t;
      let k = 1;
      if (end < 0.9) { k = Math.max(0.02, end / 0.9); d.p.y -= dt * R * 0.8; }   // 끝: 가라앉으며 작아진다
      _m.compose(d.p, d.q, _s.setScalar(d.size * k));
      this.hull.setMatrixAt(n, _m);
      this.hull.setColorAt(n, d.col);
      n++;
    }
    if (n || this.hull.count) {
      this.hull.count = n;
      this.hull.instanceMatrix.needsUpdate = true;
      if (this.hull.instanceColor) this.hull.instanceColor.needsUpdate = true;
    }
    this.hull.visible = n > 0;
  }

  dispose() {
    const sc = this.scene;
    if (this.hex) this.hex.dispose();
    this.glow.dispose(); this.vol.dispose(); this.streak.dispose();
    sc.remove(this.glow.points, this.vol.points, this.streak.mesh, this.bolts, this.flashM, this.ringM, this.decalM, this.deb, this.wchunk, this.hull);
    this.boltGeo.dispose(); this.boltMat.dispose();
    for (const m of [this.flashM, this.ringM, this.decalM, this.deb, this.wchunk, this.hull]) m.dispose();
    for (const o of [this.flashGeo, this.flashMat, this.ringGeo, this.ringMat, this.decalGeo, this.decalMat, this.debGeo, this.wGeo, this.hGeo, this.wMat]) o.dispose();
    this.later.length = 0;
  }
}
