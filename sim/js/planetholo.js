// 행성 홀로그램 지도 (점령전): 행성 땅을 둥근 덮개로 세우고 지역마다 영역 · 시설 모형 · 진지 길을 얹는다
//  · 땅 모양과 빛깔은 행성 자료(maps/mars.js PLANET)의 높이 함수가 정한다 → 들어가서 날게 되는 지역 맵과 같은 지형이다
//  · 끌어서 돌리고, 두 손가락(휠)으로 당기고, 지역을 누르면 onPick. 캔버스가 화면에서 빠지면 스스로 정리한다
import * as THREE from "../vendor/three.module.min.js";
import { gamePt } from "./rotate.js";
const V3 = THREE.Vector3, PI = Math.PI, EX = 2.5, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const HOLO = { v: "varying vec3 n,e;varying float y;void main(){vec4 p=modelViewMatrix*vec4(position,1.);n=normalMatrix*normal;e=-p.xyz;y=(modelMatrix*vec4(position,1.)).y;gl_Position=projectionMatrix*p;}",
  f: "uniform vec3 c;varying vec3 n,e;varying float y;void main(){vec3 N=normalize(n);float f=pow(1.-abs(dot(N,normalize(e))),1.6),l=.35+.65*max(0.,dot(N,normalize(vec3(-.4,.8,.5))));float s=.9+.1*sin(y*380.);gl_FragColor=vec4((c*(.08+.85*l*l)+mix(c,vec3(1.),.4)*f*.7)*s,.95);\n#include <colorspace_fragment>\n}" };
// 지역 시설 모형 (크기 1 = 반너비)
function mark(k, m) {
  const g = new THREE.Group(), add = (geo, x, y, z, rx = 0, ry = 0, rz = 0) => { const a = new THREE.Mesh(geo, m); a.position.set(x, y, z); a.rotation.set(rx, ry, rz); g.add(a); return a; }, B = (x, y, z, a, b, c, ry) => add(new THREE.BoxGeometry(a, b, c), x, y, z, 0, ry), C = (x, y, z, r0, r1, h, n = 10) => add(new THREE.CylinderGeometry(r0, r1, h, n), x, y, z);
  if (k === "tank") for (const [x, z, r] of [[0, 0, 0.4], [-0.085, 0.045, 0.2], [0.075, 0.065, 0.7]]) { B(x, 0.012, z, 0.05, 0.018, 0.075, r); B(x, 0.03, z, 0.03, 0.018, 0.036, r); const b = add(new THREE.CylinderGeometry(0.004, 0.004, 0.06, 6), x + Math.sin(r) * 0.045, 0.033, z + Math.cos(r) * 0.045, PI / 2, 0, 0); b.rotation.set(PI / 2, 0, -r); }
  else if (k === "gun") for (const [x, z] of [[-0.07, -0.05], [0.07, -0.03], [0, 0.07]]) { C(x, 0.025, z, 0.018, 0.026, 0.05); B(x, 0.062, z, 0.036, 0.026, 0.036); for (const s of [-1, 1]) add(new THREE.CylinderGeometry(0.0035, 0.0035, 0.06, 6), x + s * 0.01, 0.078, z + 0.028, PI / 2 - 0.5); }
  else if (k === "city") { for (const [x, z, r] of [[0, 0, 0.05], [0.085, 0.02, 0.036], [-0.075, 0.045, 0.034], [0.02, -0.085, 0.03]]) add(new THREE.SphereGeometry(r, 16, 8, 0, PI * 2, 0, PI / 2), x, 0, z); for (const [x, z, h] of [[0.045, 0.06, 0.11], [-0.05, -0.04, 0.09], [0.11, -0.035, 0.075]]) B(x, h / 2, z, 0.02, h, 0.02); }
  else if (k === "mine") { B(-0.03, 0.045, 0, 0.05, 0.05, 0.06); B(0.045, 0.05, 0, 0.12, 0.012, 0.014).rotation.z = -0.25; add(new THREE.TorusGeometry(0.036, 0.009, 6, 18), 0.115, 0.035, 0); for (let i = 0; i < 6; i++) B(0.115 + Math.cos(i * 1.05) * 0.04, 0.035 + Math.sin(i * 1.05) * 0.04, 0, 0.014, 0.014, 0.022); B(-0.03, 0.01, 0.025, 0.07, 0.02, 0.018); B(-0.03, 0.01, -0.025, 0.07, 0.02, 0.018); }
  else if (k === "ship") { for (const [x, y, z, s] of [[0, 0.1, 0, 1], [0.09, 0.075, 0.05, 0.55]]) { const c = add(new THREE.ConeGeometry(0.026 * s, 0.13 * s, 6), x, y, z + 0.05 * s, PI / 2); c.scale.z = 0.6; B(x, y, z - 0.045 * s, 0.05 * s, 0.028 * s, 0.075 * s); B(x, y + 0.022 * s, z - 0.05 * s, 0.018 * s, 0.022 * s, 0.03 * s); B(x, y, z - 0.07 * s, 0.1 * s, 0.006, 0.03 * s); } for (const s of [-1, 1]) B(s * 0.05, 0.03, 0, 0.008, 0.06, 0.09); }
  else { add(new THREE.TorusGeometry(0.062, 0.009, 5, 6), 0, 0.012, 0, PI / 2); C(0, 0.06, 0, 0.012, 0.026, 0.12, 6); C(0, 0.13, 0, 0.0, 0.015, 0.05, 6); for (let i = 0; i < 6; i++) { const a = i * PI / 3; C(Math.cos(a) * 0.062, 0.03, Math.sin(a) * 0.062, 0.008, 0.012, 0.06, 6); } }
  return g;
}
export function mountPlanet(canvas, o) {
  const P = o.pl, H = P.half, U = 1 / H, R = P.R, NR = R.length; let r; try { r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }); } catch (_) { return null; }
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(32, 2, 0.05, 30), root = new THREE.Group(); scene.add(root);
  const bend = (x, z) => -0.2 * (x * x + z * z), hAt = (x, z) => P.h(x * H, z * H) * U * EX + bend(x, z);
  // 땅: 가운데서 바깥으로 도는 둥근 격자. 가장자리는 아래로 말려 내려가며 옅어진다
  const NA = o.lite ? 200 : 300, NQ = o.lite ? 96 : 140, pos = [], ex = [], idx = [];
  for (let j = 0; j <= NQ + 6; j++) for (let i = 0; i <= NA; i++) { const a = i / NA * PI * 2, q = Math.min(j / NQ, 1), x = Math.cos(a) * q, z = Math.sin(a) * q, k = Math.max(0, j - NQ) / 6; pos.push(x * (1 + 0.035 * Math.sin(k * PI / 2)), hAt(x, z) - k * k * 0.3, z * (1 + 0.035 * Math.sin(k * PI / 2))); ex.push(k ? 0 : P.ice ? P.ice(x * H, z * H) : 0, P.dark ? P.dark(x * H, z * H) : 0, k); }
  for (let j = 0; j < NQ + 6; j++) for (let i = 0; i < NA; i++) { const a = j * (NA + 1) + i, b = a + NA + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute("x", new THREE.Float32BufferAttribute(ex, 3)); geo.setIndex(idx); geo.computeVertexNormals();
  const cs = R.map((q) => new THREE.Vector2(q.at[0] * U, q.at[1] * U)), un = { c0: { value: new V3(...P.ramp[0]) }, c1: { value: new V3(...P.ramp[1]) }, c2: { value: new V3(...P.ramp[2]) }, ln: { value: new V3(...P.line) }, C: { value: cs }, S: { value: R.map(() => new V3(0, 0, 0)) }, sel: { value: 0 }, sk: { value: 0 } };
  root.add(new THREE.Mesh(geo, new THREE.ShaderMaterial({ transparent: true, side: THREE.DoubleSide, uniforms: un, vertexShader: "attribute vec3 x;varying vec3 vP,vN,vX;void main(){vP=position;vN=normal;vX=x;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
    fragmentShader: `varying vec3 vP,vN,vX;uniform vec3 c0,c1,c2,ln;uniform vec2 C[${NR}];uniform vec3 S[${NR}];uniform float sel,sk;
      float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);} float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
      void main(){float yy=vP.y+.2*dot(vP.xz,vP.xz),q=clamp((yy+.13)/.42,0.,1.);vec3 N=normalize(vN);if(!gl_FrontFacing)N=-N;float l=.34+.85*max(0.,dot(N,normalize(vec3(-.55,.6,-.45))))+.1*N.y;
      vec3 c=mix(c0,c1,smoothstep(0.,.42,q));c=mix(c,c2,smoothstep(.4,1.,q));c*=.8+.4*n(vP.xz*46.);c=mix(c,c*vec3(.36,.3,.32),vX.y*.75);c=mix(c,vec3(.55,.75,.86)*(.75+.35*n(vP.xz*30.)),vX.x);c*=l*l*1.7;
      float k=yy*62.,w=fwidth(k);c+=ln*(1.-smoothstep(0.,1.4,abs(fract(k-.5)-.5)/max(w,.0001)))*.17*(1.-smoothstep(.35,.9,w));
      vec2 wp=vP.xz+(vec2(n(vP.xz*7.),n(vP.xz*7.+31.))-.5)*.11;float a=9.,b=9.;int id=0;for(int i=0;i<${NR};i++){float d=distance(wp,C[i]);if(d<a){b=a;a=d;id=i;}else if(d<b)b=d;}
      vec3 T=vec3(0.);for(int i=0;i<${NR};i++)if(i==id)T=S[i];float e=b-a,on=float(id)==sel?1.:0.;float bd=1.-smoothstep(.0,.012,e),gl=1.-smoothstep(.0,.09,e);
      c=mix(c,c*.55+T*.16,.5);c+=T*(bd*.75+gl*.1)+T*on*(gl*.22+.05)*(.75+.25*sk);float dm=T.r+T.g+T.b<.7?.55:1.;c*=dm;
      gl_FragColor=vec4(mix(c,ln*.22,vX.z),1.-vX.z*vX.z);
      #include <colorspace_fragment>
      }` })));
  for (const [a, b, al] of [[1.17, 1.178, 0.5], [1.26, 1.263, 0.3]]) { const g = new THREE.Mesh(new THREE.RingGeometry(a, b, 128), new THREE.MeshBasicMaterial({ color: new THREE.Color(...P.line).lerp(new THREE.Color(1, 1, 1), 0.3), transparent: true, opacity: al, side: THREE.DoubleSide })); g.rotation.x = -PI / 2; g.position.y = -0.44; root.add(g); }
  // 지역: 시설 모형 · 이름표
  const COL = { mine: [0.2, 0.72, 1.0], open: [1.0, 0.5, 0.2], lock: [0.2, 0.17, 0.16] }, mats = R.map(() => new THREE.ShaderMaterial({ transparent: true, uniforms: { c: { value: new THREE.Color() } }, vertexShader: HOLO.v, fragmentShader: HOLO.f }));
  const M = R.map((q, i) => { const g = mark(q.k, mats[i]), x = q.at[0] * U, z = q.at[1] * U; g.position.set(x, hAt(x, z) + 0.012, z); g.scale.setScalar(1.25); root.add(g); return { g, v: new V3(x, hAt(x, z) + 0.24, z) }; });
  const tags = R.map((q, i) => { const e = document.createElement("button"); e.className = "pzl"; e.innerHTML = `<b>${i + 1}</b><span></span>`; e.querySelector("span").textContent = q.nm; e.addEventListener("click", (ev) => { ev.stopPropagation(); o.onPick(i); }); o.labels.appendChild(e); return e; });
  // 고른 지역의 진지 길: 상륙 → 진지 셋 → 대장
  let path = null, curve = null; const bead = []; const dot = new THREE.SphereGeometry(0.012, 10, 8), pm = new THREE.MeshBasicMaterial({ color: 0xfff0c8 });
  const route = (i) => {
    if (path) { root.remove(path); path.traverse((m) => m.geometry && m.geometry !== dot && m.geometry.dispose()); } path = new THREE.Group(); bead.length = 0; const q = R[i], [X, Z] = q.at, W = (p, y = 0.02) => { const x = (X + p[0]) * U, z = (Z + p[1]) * U; return new V3(x, hAt(x, z) + y, z); }, L = [W(q.from || [q.pts[0].x * 2.1, q.pts[0].z * 1.8]), ...q.pts.map((p) => W([p.x, p.z])), W([q.boss.x, q.boss.z])];
    curve = new THREE.CatmullRomCurve3(L, false, "catmullrom", 0.3); const g = new THREE.TubeGeometry(curve, 60, 0.0045, 5), at = g.attributes.position; for (let k = 0; k < at.count; k++) at.setY(k, Math.max(at.getY(k), hAt(at.getX(k), at.getZ(k)) + 0.01)); path.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xffd89a })));
    L.slice(1).forEach((v, k) => { const d = new THREE.Mesh(dot, pm); d.position.copy(v); d.scale.setScalar(k === 3 ? 1.7 : 1); path.add(d); }); for (let k = 0; k < 3; k++) { const d = new THREE.Mesh(dot, new THREE.MeshBasicMaterial({ color: 0xffffff })); d.scale.setScalar(0.7); bead.push(d); path.add(d); } root.add(path);
  };
  let sel = 0, got = [], fx = 0, fz = 0, tx = 0, tz = 0; const api = {
    set(s) { got = s.got; const st = R.map((q, i) => (got.includes(i) ? "mine" : s.open(i) ? "open" : "lock")); st.forEach((k, i) => { un.S.value[i].set(...COL[k]); mats[i].uniforms.c.value.setRGB(...COL[k]).multiplyScalar(k === "lock" ? 1.6 : 1); tags[i].className = `pzl ${k}${i === s.sel ? " on" : ""}`; }); if (s.sel !== sel || !path) { sel = s.sel; route(sel); } un.sel.value = sel; tx = R[sel].at[0] * U * 0.42; tz = R[sel].at[1] * U * 0.42; },
  };
  let yaw = 0.35, pit = 0.72, zoom = 1, still = 0, pinch = 0, moved = 0; const pt = new Map(), P2 = (e) => { const q = gamePt(e); return [q.x, q.y]; }, ray = new THREE.Raycaster(), nd = new THREE.Vector2();
  canvas.addEventListener("pointerdown", (e) => { if (!pt.size) moved = 0; pt.set(e.pointerId, P2(e)); try { canvas.setPointerCapture(e.pointerId); } catch (_) { /* 잡지 못해도 돌릴 수 있다 */ } });
  canvas.addEventListener("pointermove", (e) => { const a = pt.get(e.pointerId); if (!a) return; still = 5; const c = P2(e); moved += Math.abs(c[0] - a[0]) + Math.abs(c[1] - a[1]); if (pt.size === 1) { yaw -= (c[0] - a[0]) * 0.007; pit = clamp(pit + (c[1] - a[1]) * 0.005, 0.25, 1.4); } a[0] = c[0]; a[1] = c[1]; if (pt.size === 2) { const [p, w] = [...pt.values()], d = Math.hypot(p[0] - w[0], p[1] - w[1]); if (pinch) zoom = clamp(zoom * pinch / Math.max(1, d), 0.42, 1.35); pinch = d; } });
  const up = (e) => { const a = pt.get(e.pointerId); pt.delete(e.pointerId); pinch = 0; if (a && e.type === "pointerup" && moved < 9 && !pt.size) { const b = canvas.getBoundingClientRect(), q = gamePt({ clientX: b.left, clientY: b.top }), q2 = gamePt({ clientX: b.right, clientY: b.bottom }), x0 = Math.min(q.x, q2.x), y0 = Math.min(q.y, q2.y); nd.set((a[0] - x0) / canvas.clientWidth * 2 - 1, 1 - (a[1] - y0) / canvas.clientHeight * 2); ray.setFromCamera(nd, cam); let best = -1, bd = 0.32; const O = ray.ray.origin, D = ray.ray.direction, t = (-0.02 - O.y) / D.y, x = O.x + D.x * t, z = O.z + D.z * t; cs.forEach((c, i) => { const d = Math.hypot(c.x - x, c.y - z); if (d < bd) { bd = d; best = i; } }); if (best >= 0) o.onPick(best); } };
  canvas.addEventListener("pointerup", up); canvas.addEventListener("pointercancel", up); canvas.addEventListener("wheel", (e) => { e.preventDefault(); zoom = clamp(zoom * (1 + e.deltaY * 0.001), 0.42, 1.35); }, { passive: false });
  let last = 0, w0 = 0, h0 = 0, t = 0; const v = new V3();
  const frame = (now) => {
    if (!canvas.isConnected) { scene.traverse((m) => { if (m.geometry) m.geometry.dispose(); if (m.material) m.material.dispose(); }); r.dispose(); r.forceContextLoss(); api.dead = true; return; }
    requestAnimationFrame(frame); if (now - last < 30) return; const dt = Math.min(0.1, (now - last) / 1000); last = now; t += dt; const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return;
    if (w !== w0 || h !== h0) { w0 = w; h0 = h; r.setPixelRatio(Math.min(o.lite ? 1.5 : 2, window.devicePixelRatio || 1)); r.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }
    if (!pt.size && (still -= dt) < 0) yaw += Math.cos(t * 0.2) * 0.035 * dt; const kk = 1 - Math.exp(-dt * 3); fx += (tx - fx) * kk; fz += (tz - fz) * kk; un.sk.value = 0.5 + 0.5 * Math.sin(t * 1.4);
    const D = 3.7 * zoom * Math.max(1, 1.25 / cam.aspect), kz = clamp(1.35 - zoom, 0, 1) * 1.6; cam.position.set(fx * kz + Math.sin(yaw) * Math.cos(pit) * D, Math.sin(pit) * D, fz * kz + Math.cos(yaw) * Math.cos(pit) * D); cam.lookAt(fx * kz, -0.14, fz * kz);
    bead.forEach((b, i) => { curve.getPointAt((t * 0.09 + i / 3) % 1, b.position); b.position.y = Math.max(b.position.y, hAt(b.position.x, b.position.z) + 0.018); });
    M.forEach((m, i) => { if (R[i].k === "ship") m.g.position.y = m.v.y - 0.228 + Math.sin(t * 1.1) * 0.006; const s = 1.25 * (i === sel ? 1.22 : 1); m.g.scale.x += (s - m.g.scale.x) * kk; m.g.scale.y = m.g.scale.z = m.g.scale.x; });
    r.render(scene, cam); const box = []; M.map((m, i) => { v.copy(m.v).project(cam); return [i, (v.x + 1) / 2 * w, (1 - v.y) / 2 * h]; }).sort((a, b) => (b[0] === sel) - (a[0] === sel)).forEach(([i, x, y]) => { const e = tags[i], tw = e._w || (e._w = e.offsetWidth), X = clamp(x - tw / 2, 4, w - tw - 4); let Y = clamp(y - 30, 4, h - 34); for (let k = 0; k < 6 && box.some((b) => X < b[0] + b[2] && X + tw > b[0] && Math.abs(Y - b[1]) < 31); k++) Y -= 32; Y = Math.max(2, Y); box.push([X, Y, tw]); e.style.transform = `translate(${X.toFixed(1)}px,${Y.toFixed(1)}px)`; });
  };
  requestAnimationFrame(frame); return api;
}
