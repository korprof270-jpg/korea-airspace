// 함대전 출격 전장 — 전역 맵의 전장 하나를 드론으로 치르는 우주 공간. 행성(7) × 지형 틀(5) × 변형(3) 을 한 파일에서 만들어 낸다
//  · fwMapId(p, k, i): 행성 p · 전장 지형 k(fleetwarcore 의 전장 종류) · 전장 번호 i → 맵 id. 처음 부를 때 MAPS 에 올린다 (메뉴 맵 목록에는 나오지 않는다)
//  · 틀: field 암석·얼음·잔해 지대(큰 덩이 사이로 숨는다) · cloud 구름·먼지·폭풍(빛깔 짙은 안개와 구름 뭉치) · open 열린 궤도(난파선 조각) · lane 항로(표지 부표 줄) · post 거점(정거장 뼈대)
//  · 배경: 그 행성이 제 무늬로 크게 걸린다(전장마다 방향·크기가 다르다) · 위성 · 고리 · 별(고정된 점)
//  · 바닥은 보이지 않는다 (낮게 내려가면 모드가 밀어 올린다). 가운데 고도 = FW_MID
import { buildInner } from "./fwinner.js";
import * as THREE from "../../vendor/three.module.min.js";
import { MAPS } from "./index.js";
import { modelHigh, phoneLite } from "../modeltier.js";
import { planetTexture, ringTexture, ringGeo } from "../fleetwarholo.js";
import { PLANETS } from "../fleetwarcore.js";
import { hullGeo, cutZ } from "../fleetwarmap.js";
import { shipBoxes } from "../shipwreck.js";
import { toonMat, rustMat } from "../toon.js";

const V3 = THREE.Vector3, PI = Math.PI;
export const FW_MID = 320, FW_SIZE = 1150, FW_TOP = 700, FW_LOW = -900, FW_K = 0.2;   // 함대전 구역 전장: 한 변 ±1150 (전투 sim 의 ±5600 을 FW_K 배로 줄여 얹는다)
const SC = 1.7;   // 지형 틀은 ±700 기준으로 짜 두었다 — 위치 · 크기를 SC 배로 키워 큰 전장에 깐다
// R·D: 배경 행성의 반지름·거리 · sunI·disc: 햇빛 세기·해 크기(태양에서 멀수록 작고 어둡다) · atm: 대기 테두리 빛 · rock: 떠다니는 바위 빛깔 · tint: 구름·안개 빛깔
const VIS = [
  { R: 900, D: 2700, sunC: 0xfff0d2, sunI: 4.6, disc: 8, hemi: 0.8, hs: 0xffe6c0, hg: 0x70604c, atm: [0.5, 0.45, 0.4, 0.12], rock: [0x6f675c, 0x5a5560, 0x7a6e60], tint: 0x6a5238, exp: 1.0 },
  { R: 1500, D: 2900, sunC: 0xfff2d8, sunI: 4.0, disc: 4.2, hemi: 0.95, hs: 0xffe2a8, hg: 0x8a6a3a, atm: [1.0, 0.8, 0.4, 0.75], rock: [0x8a7650, 0x6f5f48, 0x9a8458], tint: 0x8a6a2c, exp: 1.0 },
  { R: 1500, D: 2900, sunC: 0xfff4e4, sunI: 3.5, disc: 2.6, hemi: 0.85, hs: 0xbccff6, hg: 0x6c7a92, atm: [0.35, 0.6, 1.0, 0.8], rock: [0x6f675c, 0x5a5560, 0x7a6e60], tint: 0x3a5a86, exp: 1.0 },
  { R: 1150, D: 2800, sunC: 0xffeedd, sunI: 3.1, disc: 1.9, hemi: 0.8, hs: 0xffc8a8, hg: 0x7a4a36, atm: [1.0, 0.55, 0.4, 0.35], rock: [0x8a5038, 0x6c4030, 0x9a5c40], tint: 0x8a4630, exp: 1.02 },
  { R: 1900, D: 3200, sunC: 0xfff0e0, sunI: 2.7, disc: 1.1, hemi: 0.9, hs: 0xffe0b8, hg: 0x8a6a4a, atm: [1.0, 0.85, 0.65, 0.3], rock: [0x7a6a58, 0x5e5248, 0x8a7460], tint: 0x8a6444, exp: 1.06 },
  { R: 580, D: 2450, sunC: 0xfff0dc, sunI: 2.5, disc: 0.9, hemi: 0.9, hs: 0xf0e0b8, hg: 0x7a6c4c, atm: [1.0, 0.9, 0.65, 0.3], rock: [0xc8d2dc, 0xa8b4c2, 0xdfe6ee], tint: 0x8a7c58, exp: 1.08 },
  { R: 1300, D: 2900, sunC: 0xe8f0ff, sunI: 2.2, disc: 0.6, hemi: 1.0, hs: 0xb6c6ec, hg: 0x5c6884, atm: [0.4, 0.6, 1.0, 0.7], rock: [0x949ca8, 0x747c88, 0xb0b8c4], tint: 0x3a56a0, exp: 1.12 },
];
// 전장 지형 → 틀
const TPL = { rock: "field", debris: "field", ice: "field", shade: "field", mine: "field", cloud: "cloud", dust: "cloud", storm: "cloud", acid: "cloud", heat: "cloud", glare: "cloud",
  open: "open", lane: "lane", dock: "post", hq: "post", relay: "post", well: "post", magnet: "post" };
// 변형마다 행성이 걸리는 방향 · 해 방향
const DIRS = [[[0.62, -0.3, -0.72], [-0.55, 0.4, -0.73]], [[-0.5, -0.42, -0.76], [0.6, 0.5, -0.62]], [[0.2, -0.58, -0.79], [-0.62, 0.36, 0.7]]];
const NOISE = `float h31(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
  float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(h31(i), h31(i + vec3(1,0,0)), f.x), mix(h31(i + vec3(0,1,0)), h31(i + vec3(1,1,0)), f.x), f.y), mix(mix(h31(i + vec3(0,0,1)), h31(i + vec3(1,0,1)), f.x), mix(h31(i + vec3(0,1,1)), h31(i + vec3(1,1,1)), f.x), f.y), f.z); }
  float fbm3(vec3 p){ return n3(p) * 0.54 + n3(p * 2.07 + 7.1) * 0.29 + n3(p * 4.3 + 3.7) * 0.17; }
`;
const hsh = (n) => { n = Math.imul(n ^ (n >>> 15), 0x2c1b3c6d); n = Math.imul(n ^ (n >>> 12), 0x297a2d39); return ((n ^ (n >>> 15)) >>> 0) / 4294967296; };

// 배경: 행성(무늬 + 햇빛 받는 쪽/그늘 + 대기 테두리) · 고리 · 위성 · 사방의 별
function backdrop(w, i, v, near) {
  const V = VIS[i], sun = w.sunDir.clone(), list = [], tex = [], hi = modelHigh(), _a = new V3();
  const ball = (R, pi, atm, seg) => {
    const t = planetTexture(pi, pi === 7 ? 128 : w.quality === "low" ? 512 : 1024); tex.push(t);
    return new THREE.Mesh(new THREE.SphereGeometry(R, seg, Math.round(seg * 0.6)), new THREE.ShaderMaterial({
      fog: false, uniforms: { map: { value: t }, sunDir: { value: sun }, atm: { value: new THREE.Vector4(...atm) }, gas: { value: [1, 4, 5, 6].includes(pi) ? 1 : 0 }, earth: { value: pi === 2 ? 1 : 0 } },
      vertexShader: `varying vec3 vN; varying vec3 vW; varying vec3 vP; varying vec2 vU; void main(){ vU = uv; vP = normalize(position); vN = normalize(mat3(modelMatrix) * normal); vec4 wp = modelMatrix * vec4(position, 1.0); vW = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }`,
      fragmentShader: NOISE + `varying vec3 vN; varying vec3 vW; varying vec3 vP; varying vec2 vU; uniform float gas, earth; uniform sampler2D map; uniform vec3 sunDir; uniform vec4 atm;
        void main(){
          vec3 n = normalize(vN), wq = vP * 14.0; vec2 wv = vec2(fbm3(wq), fbm3(wq + 19.7)) - 0.5;   // 해안선·띠 가장자리를 잘게 흔들어 그림이 늘어져 보이지 않게
          vec3 c = pow(texture2D(map, vU + wv * mix(vec2(0.022, 0.03), vec2(0.012, 0.008), gas)).rgb, vec3(1.3));
          vec3 np = vP * mix(vec3(26.0), vec3(9.0, 60.0, 9.0), gas); float dn = fbm3(np + fbm3(np * 0.4) * 1.6); c *= mix(0.62 + 0.76 * dn, 0.8 + 0.4 * dn, gas);
          if (earth > 0.5) { float cd = fbm3(vP * vec3(7.0, 13.0, 7.0) + wv.xyx * 2.4) * 0.6 + fbm3(vP * 31.0 + wv.yxy * 3.0) * 0.4; c = mix(c, vec3(0.86, 0.89, 0.94), smoothstep(0.5, 0.68, cd) * 0.85); }   // 가까이 걸린 행성이 뿌옇지 않게 잔무늬
          float l = dot(n, sunDir), k = (0.05 + 0.95 * smoothstep(-0.12, 0.42, l)) * 0.6;
          float f = 1.0 - max(dot(n, normalize(cameraPosition - vW)), 0.0);
          vec3 col = c * k + atm.rgb * atm.a * (pow(f, 2.6) * 0.9 + pow(f, 7.0) * 0.6) * smoothstep(-0.25, 0.3, l);
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
  };
  const dir = new V3(...DIRS[v][0]).normalize(), C = new V3(0, FW_MID, 0);
  const planet = ball(V.R, i, V.atm, hi ? 96 : 64);
  planet.position.copy(C).addScaledVector(dir, V.D * near); planet.lookAt(C); planet.rotateX(i === 5 ? 0.42 : i === 3 ? 0.5 : i === 4 || i === 6 ? -0.1 : 0.12); planet.rotateZ([0.03, 0.05, 0.41, 0.44, 0.05, -0.2, 0.3][i]);
  list.push(planet);
  if (i === 5) {
    const rt = ringTexture(); tex.push(rt);
    const ring = new THREE.Mesh(ringGeo(V.R * 1.28, V.R * 2.3, 128), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, uniforms: { map: { value: rt } },
      vertexShader: "varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: "uniform sampler2D map; varying vec2 vU; void main(){ vec4 c = texture2D(map, vU); gl_FragColor = vec4(c.rgb * 0.9, c.a);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}" }));
    ring.renderOrder = -3; planet.add(ring);
  }
  const moons = { 2: [[170, [-0.55, 0.3, -0.78], 3300]], 3: [[70, [0.1, 0.16, -0.98], 2500, 1.25], [42, [-0.3, 0.4, -0.86], 3200, 1.1]], 4: [[60, [-0.5, 0.12, -0.86], 3300], [44, [-0.2, 0.35, -0.9], 3500]], 6: [[110, [-0.45, 0.25, -0.86], 3200]] }[i] || [];
  for (const [r, d, D, sq] of moons) { const m = ball(r, 7, [0.5, 0.5, 0.5, 0.05], 20); _a.set(...d); if (v === 1) _a.x *= -1; if (v === 2) _a.z *= -1; m.position.copy(C).addScaledVector(_a.normalize(), D); if (sq) m.scale.set(sq, 0.85, 1); list.push(m); }
  const N = 1500, pos = new Float32Array(N * 3), col = new Float32Array(N * 3), c = new THREE.Color();
  let sd = 9781 + i * 7 + v; const r = () => ((sd = (sd * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (let k = 0; k < N; k++) {
    const uu = r() * 2 - 1, a = r() * PI * 2, q = Math.sqrt(1 - uu * uu), RR = 3700;
    pos[k * 3] = Math.cos(a) * q * RR; pos[k * 3 + 1] = uu * RR; pos[k * 3 + 2] = Math.sin(a) * q * RR;
    c.setHSL(r() < 0.2 ? 0.08 : r() < 0.4 ? 0.75 : 0.6, 0.5, 0.25 + r() * r() * 0.6); col.set([c.r, c.g, c.b], k * 3);
  }
  const sg = new THREE.BufferGeometry(); sg.setAttribute("position", new THREE.BufferAttribute(pos, 3)); sg.setAttribute("color", new THREE.BufferAttribute(col, 3));
  const stars = new THREE.Points(sg, new THREE.PointsMaterial({ size: 2, sizeAttenuation: false, vertexColors: true, fog: false, depthWrite: false }));
  stars.renderOrder = -5; list.push(stars);
  for (const m of list) { m.frustumCulled = false; w.scene.add(m); } w.fwSky = list.map((m) => ({ m, p: m.position.clone() }));
  planet.renderOrder = -4;
  w.disposables.push({ dispose() { for (const t of tex) t.dispose(); } });
}

// 소행성: 분화구와 능선이 있는 바윗덩이. 함선과 같은 물리 기반 빛을 받아 질감이 함께 간다 (모양 셋 × 인스턴스)
function rockGeo(seed, det) {
  const g = new THREE.IcosahedronGeometry(1, det), P = g.attributes.position, v = new V3(), C = [], R = (i) => hsh(seed * 97 + i);
  for (let i = 0; i < 11; i++) C.push([new V3(R(i) - 0.5, R(i + 20) - 0.5, R(i + 40) - 0.5).normalize(), 0.16 + 0.34 * R(i + 60) ** 2]);
  const A = Array.from({ length: 7 }, (_, i) => [new V3(R(i + 80) - 0.5, R(i + 100) - 0.5, R(i + 120) - 0.5).normalize().multiplyScalar(1.6 + i * 1.1), R(i + 140) * 6.3, 0.13 / (1 + i * 0.7)]);
  for (let i = 0; i < P.count; i++) {
    v.fromBufferAttribute(P, i).normalize(); let h = 1; for (const [k, p, a] of A) h += a * (1 - 2 * Math.sqrt(Math.sin(v.dot(k) + p) ** 2 + 0.02));
    for (const [c, r] of C) { const d = v.distanceTo(c) / r; if (d < 1.35) h += d < 1 ? -0.34 * r * (1 - d * d) : 0.1 * r * (1.35 - d) / 0.35; }
    P.setXYZ(i, v.x * h, v.y * h, v.z * h);
  }
  // 이어진 면은 매끈하게: 같은 자리의 법선을 모은다
  g.computeVertexNormals(); const N = g.attributes.normal, M = new Map(), key = (i) => `${P.getX(i).toFixed(3)},${P.getY(i).toFixed(3)},${P.getZ(i).toFixed(3)}`;
  for (let i = 0; i < P.count; i++) { const k = key(i), q = M.get(k) || M.set(k, new V3()).get(k); q.x += N.getX(i); q.y += N.getY(i); q.z += N.getZ(i); }
  for (let i = 0; i < P.count; i++) { const q = M.get(key(i)), l = q.length() || 1; N.setXYZ(i, q.x / l, q.y / l, q.z / l); } g.deleteAttribute("uv"); return g;
}
function rockMesh(w, list, lo) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, metalness: 0.04 }); m.userData.keepPbr = true;
  const lite = phoneLite();
  if (lite) m.onBeforeCompile = (sh) => {   // 휴대폰: 잡음 계산을 화소당 스무 번에서 네 번으로 (굴곡은 도형이 맡고, 얼룩과 틈 그늘만 그린다)
    sh.vertexShader = "varying vec3 vRk; varying float vRs;\n" + sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n  vRs = length( instanceMatrix[0].xyz ); vRk = position + instanceMatrix[3].xyz * 0.013;");
    sh.fragmentShader = "varying vec3 vRk; varying float vRs;\n" + NOISE + sh.fragmentShader.replace("#include <color_fragment>", `#include <color_fragment>
        float rd = length( vViewPosition ), rn = n3( vRk * 2.6 ) * 0.62 + n3( vRk * 5.6 + 7.1 ) * 0.38, rm = mix( 0.5, n3( vRk * 6.0 ) * 0.6 + n3( vRk * 14.0 + 5.3 ) * 0.4, smoothstep( 0.08, 0.3, vRs / rd ) ), rh = rn * 0.55 + rm * 0.45; float rg = dot( diffuseColor.rgb, vec3( 0.333 ) );
        diffuseColor.rgb = mix( diffuseColor.rgb, vec3( rg ), 0.45 ) * ( 0.4 + 1.06 * rh ) * mix( 1.0, 0.8, smoothstep( 0.55, 0.42, rn ) );`);
  }; else m.onBeforeCompile = (sh) => {
    sh.vertexShader = "varying vec3 vRk; varying float vRs;\n" + sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n  vRs = length( instanceMatrix[0].xyz ); vRk = position + instanceMatrix[3].xyz * 0.013;");
    sh.fragmentShader = "varying vec3 vRk; varying float vRs;\n" + NOISE + "float rkH( vec3 p ){ return n3( p * 6.0 ) * 0.62 + n3( p * 14.0 + 5.3 ) * 0.38; }\n" + sh.fragmentShader
      .replace("#include <color_fragment>", `#include <color_fragment>
        float rd = length( vViewPosition ), fd = clamp( 70.0 / rd, 0.0, 1.0 ), rn = fbm3( vRk * 2.6 ), rf = mix( 0.5, fbm3( vRk * vRs * 0.16 ), fd ), fm = smoothstep( 0.08, 0.3, vRs / rd ), rm = mix( 0.5, rkH( vRk ), fm ), rh = rn * 0.45 + rf * 0.2 + rm * 0.35; float rg = dot( diffuseColor.rgb, vec3( 0.33 ) );
        diffuseColor.rgb = mix( diffuseColor.rgb, vec3( rg ), 0.45 ) * ( 0.4 + 1.06 * rh ) * mix( 1.0, 0.8, smoothstep( 0.55, 0.42, rn ) );`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
        { vec3 q0 = dFdx( - vViewPosition ), q1 = dFdy( - vViewPosition ), r1 = cross( q1, normal ), r2 = cross( normal, q0 ); float dt = dot( q0, r1 ); vec3 kx = dFdx( vRk ), ky = dFdy( vRk ); float fr = vRs * 0.16;   // 옆 화소 자리의 높이를 직접 구한다: 네모난 얼룩과 자글거림이 없다
          vec2 dh = vec2( rkH( vRk + kx ), rkH( vRk + ky ) ) - rkH( vRk ); dh *= 0.1 * vRs * fm;
          dh += ( vec2( n3( ( vRk + kx ) * fr ), n3( ( vRk + ky ) * fr ) ) - n3( vRk * fr ) ) * 1.1 * fd;
          vec3 gr = sign( dt ) * ( dh.x * r1 + dh.y * r2 ); normal = normalize( abs( dt ) * normal - gr ); }`);
  };
  m.customProgramCacheKey = () => (lite ? "fwrockL" : "fwrock4");
  const o = new THREE.Object3D(), c = new THREE.Color();
  for (let k = 0; k < 6; k++) {   // 큰 덩이만 촘촘하게, 작은 것은 가볍게
    const big = k > 2, L = list.filter((q, i) => i % 3 === k % 3 && (q[3] > 48) === big); if (!L.length) continue; const g = rockGeo(k % 3 + 3, big ? (lo ? 9 : 16) : (lo ? 4 : 6)), im = new THREE.InstancedMesh(g, m, L.length);
    L.forEach(([x, y, z, a, b, d, col, e], i) => { o.position.set(x, y, z); o.rotation.set(e * 6.3, e * 17.1, e * 9.7); o.scale.set(a, b, d); o.updateMatrix(); im.setMatrixAt(i, o.matrix); im.setColorAt(i, c.set(col)); L[i].im = im; L[i].ix = i; });
    im.frustumCulled = false; im.userData.toonDone = true; w.scene.add(im); w.disposables.push(g, im);
  }
  w.disposables.push(m);
}

// 구름 뭉치: 카메라를 보는 부드러운 판 여러 장 (인스턴스 한 묶음 = 그리기 한 번). 가까이 가면 옅어진다. 움직이지 않는다
function puffs(w, list, color, alpha) {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const o = new Float32Array(list.length * 4), sh = new Float32Array(list.length);
  list.forEach((p, i) => { o.set([p[0] * SC, FW_MID + (p[1] - FW_MID) * SC, p[2] * SC, p[3] * SC], i * 4); sh[i] = 0.55 + hsh(i * 31 + 7) * 0.45; });
  g.setAttribute("off", new THREE.InstancedBufferAttribute(o, 4)); g.setAttribute("shade", new THREE.InstancedBufferAttribute(sh, 1));
  g.instanceCount = list.length;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, uniforms: { col: { value: new THREE.Color(color) }, al: { value: alpha } },
    vertexShader: `attribute vec4 off; attribute float shade; varying vec2 vU; varying float vK; varying float vS; varying vec2 vO;
      void main(){ vU = position.xy; vO = off.xz * 0.013 + off.y * 0.007; vec4 mv = viewMatrix * vec4(off.xyz, 1.0); float d = -mv.z; vK = smoothstep(off.w * 0.5, off.w * 2.2, d) * (1.0 - smoothstep(1800.0, 3000.0, d)); vS = shade; mv.xy += position.xy * off.w; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform vec3 col; uniform float al; varying vec2 vU; varying float vK; varying float vS; varying vec2 vO;
      float h2(vec2 p){ p = fract(p * vec2(0.1031, 0.1130)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
      float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
      void main(){ float r = length(vU); if (r > 1.0) discard; vec2 q = vU * vec2(1.7, 2.6) + vO + 40.0; float n = n2(q) * 0.62 + n2(q * 2.7 + 9.0) * 0.38;
      float a = smoothstep(0.0, 0.75, (1.0 - r) * 1.15 - (1.0 - n) * 0.62 + 0.06) * (1.0 - smoothstep(0.7, 1.0, r)); gl_FragColor = vec4(col * vS * (0.5 + 0.35 * (vU.y * 0.5 + 0.5) + 0.4 * n), a * al * vK);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }` }));
  m.frustumCulled = false; m.renderOrder = 2; w.scene.add(m); (w.fwPuff || (w.fwPuff = [])).push({ u: m.material.uniforms.al, a: alpha });
  w.disposables.push({ dispose() { g.dispose(); m.material.dispose(); } });
}

// 지형 틀의 좌표 · 크기를 SC 배로 (바닥이 없는 우주라 고도는 FW_MID 기준)
function scaled(w) {
  const M = FW_MID, Y = (y) => M + (y - M) * SC, W = Object.create(w);
  W.blob = (x, y, z, a, b, c, col, o) => w.blob(x * SC, Y(y), z * SC, a * SC, b * SC, c * SC, col, o);
  W.sph = (x, y, z, r, col, o) => w.sph(x * SC, Y(y), z * SC, r * SC, col, o);
  W.box = (x, y, z, a, b, c, col, o) => w.box(x * SC, Y(y), z * SC, a * SC, b * SC, c * SC, col, o);
  W.cyl = (x, y, z, r, h, col, o) => w.cyl(x * SC, Y(y), z * SC, r * SC, h * SC, col, o);
  W.pipe = (x1, y1, z1, x2, y2, z2, r, col, o) => w.pipe(x1 * SC, Y(y1), z1 * SC, x2 * SC, Y(y2), z2 * SC, r * SC, col, o);
  return W;
}
// 난파선: 실제 함선 모형을 두 동강 내어 어둡게 식은 채로 띄운다. L 은 길이(지형 틀 단위)
function hulk(w, k, e, x, y, z, L, r, rot) {
  const key = k + e, C = w._hulk || (w._hulk = {}); if (!C.m) { C.m = rustMat(toonMat({ color: 0x8b8780, vertexColors: true, spec: 0.4, shine: 40, rim: 0.35, rimEdge: 0.5, metal: true, env: 0.5, soft: 0.7, sheen: 0.2, side: THREE.DoubleSide }), 1.2, 1, 0.5); w.disposables.push(C.m); }
  if (!C[key]) { const g = hullGeo(k, e, w.quality === "low" ? 0 : 1).hull; C[key] = k === "sta" ? [g] : [cutZ(g, 1, 0), cutZ(g, -1, 0)]; w.disposables.push(...C[key], g); }
  const S = L * SC, q0 = new THREE.Quaternion().setFromEuler(new THREE.Euler(...(rot || [(r() - 0.5) * 0.9, r() * 6.3, (r() - 0.5) * 1.6]))), M = FW_MID;
  C[key].forEach((g, i) => {
    const m = new THREE.Mesh(g, C.m), q = q0.clone(); if (k !== "sta") q.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler((i ? -1 : 1) * (0.12 + r() * 0.2), (r() - 0.5) * 0.5, (r() - 0.5) * 0.7)));
    m.position.set(x * SC, M + (y - M) * SC, z * SC).add(new V3(0, (i ? -1 : 1) * 0.05 * S, (k === "sta" ? 0 : i ? -0.16 : 0.16) * S).applyQuaternion(q0)); m.quaternion.copy(q); m.scale.setScalar(S); m.userData.toonDone = true; w.scene.add(m);
    for (const b of shipBoxes(`hk${key}${i}`, g)) { const c = new V3(b[0], b[1], b[2]).multiplyScalar(S).applyQuaternion(q).add(m.position); w.col.addBox(c, new V3(b[3], b[4], b[5]).multiplyScalar(S), q); }
  });
}
function build(w0, p, k, v) {
  const w = scaled(w0), V = VIS[p], T = TPL[k] || "open", r = w.rand, lo = w.quality === "low" || phoneLite(), M = FW_MID;
  const RK = [], _p = new V3(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
  const rock = (x, y, z, s, c) => { const a = s * (0.8 + r() * 0.5) * SC, b = s * (0.65 + r() * 0.4) * SC, d = s * (0.8 + r() * 0.5) * SC, X = x * SC, Y = M + (y - M) * SC, Z = z * SC; const q = [X, Y, Z, a, b, d, c ?? V.rock[(r() * 3) | 0], r()]; RK.push(q); _q.setFromEuler(_e.set(q[7] * 6.3, q[7] * 17.1, q[7] * 9.7)); q.col = w0.col.addEllipsoid(_p.set(X, Y, Z), new V3(a, b, d).multiplyScalar(0.9), _q); };
  // 가운데 띠(양쪽 함대 사이)에 덩이를 뿌린다. 함대가 서는 자리(x ±240 언저리)는 비운다
  const scatter = (n, s0, s1, xr, yr, c) => { for (let i = 0; i < n; i++) { const x = (r() * 2 - 1) * xr, z = (r() * 2 - 1) * 520, y = M + (r() * 2 - 1) * yr; if (Math.abs(Math.abs(x) - 250) < 70 && Math.abs(z) < 200) continue; rock(x, y, z, s0 + r() * r() * (s1 - s0), c); } };
  w.col.setTerrain(() => FW_LOW);   // 우주라 바닥이 없다: 훨씬 아래로 내려 둔다
  if (T === "field") {
    const ice = k === "ice" || p === 5 || p === 6, dark = k === "shade";
    const c = dark ? [0x62636a, 0x505158, 0x74757c] : ice ? [0xc8d6e6, 0xa4b6cc, 0xe2ecf6] : V.rock;
    scatter(lo ? 26 : 44, 6, 26, 170, 190, undefined);
    for (let i = 0; i < 5; i++) rock((i - 2) * 62 + (r() - 0.5) * 40, M + (r() * 2 - 1) * 150, (r() * 2 - 1) * 420, 46 + r() * 34, c[i % 3]);   // 숨을 만한 큰 덩이
    for (let i = 0; i < (lo ? 16 : 30); i++) rock((r() * 2 - 1) * 620, M + (r() * 2 - 1) * 260, (r() < 0.5 ? -1 : 1) * (540 + r() * 160), 10 + r() * 30, c[i % 3]);   // 가장자리 띠
    if (k === "mine") for (let i = 0; i < 14; i++) { const x = (r() * 2 - 1) * 150, y = M + (r() * 2 - 1) * 150, z = (r() * 2 - 1) * 460; w.sph(x, y, z, 3.2, 0x2a2e36, { mat: "std:panel" }); w.sph(x, y, z, 3.5, 0xff5a3a, { mat: "glow", col: false, sy: 0.16 }); for (const d of [[1, 0, 0], [0, 1, 0], [0, 0, 1]]) w.pipe(x - d[0] * 5, y - d[1] * 5, z - d[2] * 5, x + d[0] * 5, y + d[1] * 5, z + d[2] * 5, 0.35, 0x3a3f4a, { col: false }); }
    if (k === "debris") for (let i = 0; i < (lo ? 4 : 7); i++) hulk(w0, ["cru", "bat", "des", "car"][i % 4], i % 2, (r() * 2 - 1) * 330, M + (i % 2 ? 1 : -1) * (110 + r() * 60), (i - 3) * 130, 80 + r() * 60, r);
    puffs(w, Array.from({ length: lo ? 10 : 18 }, () => [(r() * 2 - 1) * 500, M + (r() * 2 - 1) * 200, (r() * 2 - 1) * 600, 90 + r() * 120]), dark ? 0x1a1c26 : ice ? 0x9fb6d0 : V.tint, 0.16);
  } else if (T === "cloud") {
    const c = { acid: 0x8f8550, heat: 0xa0644a, storm: 0x565f78, glare: 0xb8ac92, dust: 0x96755a }[k] ?? V.tint;
    const L = [];
    for (let i = 0; i < (lo ? 34 : 64); i++) { const band = i % 3; L.push([(r() * 2 - 1) * 620, M + [-150, 20, 170][band] + (r() * 2 - 1) * 46, (r() * 2 - 1) * 680, 80 + r() * 150]); }   // 세 층으로 깔린 구름
    for (let i = 0; i < (lo ? 8 : 14); i++) L.push([(r() * 2 - 1) * 200, M + (r() * 2 - 1) * 170, (r() * 2 - 1) * 480, 40 + r() * 50]);
    puffs(w, L, c, 0.42);
    scatter(lo ? 8 : 14, 8, 30, 160, 170, undefined);
    if (k === "storm" || k === "dust") for (let i = 0; i < 6; i++) { const x = (r() * 2 - 1) * 150, z = (r() * 2 - 1) * 440, y0 = M - 190 + r() * 60, h = 180 + r() * 160; for (let j = 0; j < 5; j++) rock(x + (r() - 0.5) * 16, y0 + (j + 0.5) * h / 5, z + (r() - 0.5) * 16, 13 + r() * 9); }   // 구름을 뚫고 선 기둥
  } else if (T === "open" || T === "lane") {
    scatter(lo ? 8 : 14, 6, 22, 170, 180, undefined);
    // 오래된 난파선: 전열에서 벗어난 위아래 · 옆에 떠 있다
    const n = lo ? 3 : 5; for (let i = 0; i < n; i++) { const up = i % 2 ? 1 : -1; hulk(w0, ["bat", "cru", "car", "des", "cru"][(i + v) % 5], i % 2, (i - (n - 1) / 2) * 120 + (r() - 0.5) * 50, M + up * (120 + r() * 50), (i % 3 - 1) * 300 + (r() - 0.5) * 120, 95 + r() * 60, r); }
    if (T === "lane") for (let i = -5; i <= 5; i++) for (const sx of [-1, 1]) { const x = sx * 300, y = M - 120 + Math.sin(i * 0.5) * 12, z = i * 90; w.cyl(x, y, z, 1.6, 11, 0x3a4250, { mat: "std:panel", tile: 2 }); w.cyl(x, y + 5, z, 3.4, 1.2, 0x4a5464, { mat: "std:panel" }); w.sph(x, y + 8.6, z, 1.3, sx < 0 ? 0x6fe0ff : 0xffc860, { mat: "glow", col: false }); }   // 항로 표지 (늘 켜진 등)
    puffs(w, Array.from({ length: lo ? 8 : 14 }, () => [(r() * 2 - 1) * 600, M + (r() * 2 - 1) * 240, (r() * 2 - 1) * 640, 150 + r() * 180]), V.tint, 0.13);
  } else {
    // 거점: 전열 아래에 버려진 정거장이 가로누워 있다. 떨어져 나간 조각과 계류하던 배가 둘레에 흩어진다
    const sd = v % 2 ? 1 : -1; hulk(w0, "sta", 0, sd * 40, M - 185, sd * 60, 330, r, [0.12, 0.7 + v, 0.1]);
    hulk(w0, "cru", 0, sd * 190, M - 150, -sd * 250, 100, r); hulk(w0, "des", 1, -sd * 170, M - 130, sd * 330, 80, r); if (!lo) hulk(w0, "car", 0, -sd * 260, M + 170, -sd * 380, 130, r);
    scatter(lo ? 8 : 14, 6, 24, 190, 190, undefined);
    puffs(w, Array.from({ length: lo ? 8 : 12 }, () => [(r() * 2 - 1) * 600, M + (r() * 2 - 1) * 240, (r() * 2 - 1) * 640, 120 + r() * 160]), V.tint, 0.12);
  }
  if (RK.length) rockMesh(w0, RK, lo); w0.fwRocks = RK; w0.fwPuff = w.fwPuff || [];   // 함선이 부딪히면 움직인다 (modes/fleetwar.js)
  w0.bloom.ink = false;   // 검은 외곽선을 끄고 빛과 그늘로만 구분한다
  backdrop(w0, p, v, T === "cloud" ? 0.8 : T === "post" ? 1.1 : 1);
}

function def(p, k, v) {
  const V = VIS[p], T = TPL[k] || "open", cloud = T === "cloud", tint = new THREE.Color(V.tint);
  const fc = cloud ? tint.clone().multiplyScalar(0.075).getHex() : 0x04060c;
  return {
    id: `fw_${p}_${k}_${v}`, name: PLANETS[p].name, desc: "", size: FW_SIZE, ceiling: FW_TOP, seed: 733 + p * 97 + v * 13 + k.length * 7 + k.charCodeAt(0), fwPlanet: p,
    env: {
      stars: true, cloud: 0, noWind: true, softSun: true, noShadow: true,
      sky: cloud ? { top: 0x000004, horizon: tint.clone().multiplyScalar(0.045).getHex(), bottom: tint.clone().multiplyScalar(0.018).getHex() } : { top: 0x000004, horizon: 0x03040c, bottom: 0x000000 },
      sunDir: DIRS[v][1], sunColor: V.sunC, sun: V.sunI * (k === "shade" ? 0.55 : k === "glare" ? 1.25 : 1), sunDisc: V.disc,
      hemi: V.hemi * (k === "shade" ? 0.6 : 1), hemiSky: V.hs, hemiGround: V.hg, toon: { sun: 0.66, fill: 0.3 },
      fog: cloud ? { color: fc, near: 500, far: 3400 } : { color: fc, near: 1000, far: 3800 }, exposure: V.exp, glow: 2.0, bloom: { strength: 0.34, radius: 0.5, threshold: 0.92 }, look: { scatter: 0.06, shafts: 0.08 },
    },
    spawn: { pos: [-300, FW_MID, 0], yaw: -90 },
    thumb: { pos: [-260, FW_MID + 60, 240], look: [200, FW_MID - 60, -200] },
    combat: { blue: [-300, 0], red: [300, 0] },
    build(w) { build(w, p, k, v); buildInner(w); },
  };
}
export function fwMapId(p, k, i = 0) {
  if (!TPL[k]) k = "open";
  const v = ((i % 3) + 3) % 3, id = `fw_${p}_${k}_${v}`;
  if (!MAPS[id]) MAPS[id] = def(p, k, v);
  return id;
}
