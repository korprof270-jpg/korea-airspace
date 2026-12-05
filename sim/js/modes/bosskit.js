// 보스 모양 도구(곡면 부품): 상자 대신 쓸 둥근·휘어진·가늘어지는 덩어리 — 보스(bossmodels·bossbodies)·함대(fleetmodels)·거대로봇(titan)·전투함(enemies)이 함께 쓴다
//  · 모두 지오메트리만 돌려준다 (재질·칠은 부르는 쪽이 정한다). UV 는 월드 단위(m)라 패널 무늬 크기가 고르다
//  · loftGeo      단면을 이어 만든 선체(앞뒤로 가늘어지는 몸·동체·팔다리): 단면은 초타원 — 둥근 정도(n)와 위/아래 높이를 단면마다 정한다
//  · shellGeo     모서리가 크게 둥근 장갑 덩어리(초타원체)
//  · archGeo      휘어진 장갑판(원통 조각에 두께): 어깨 장갑·치마 장갑·덮개·흙받이
//  · foilGeo      뒤로 젖힌 날개(익형 단면, 끝으로 갈수록 얇고 좁다)
//  · taperTubeGeo 휘어지며 가늘어지는 관(뿔·발톱·꼬리·촉수·갈비·굵은 배선)
//  · crystalGeo   각진 수정 기둥(에일) · domeGeo 반구 덮개 · bellGeo 종 모양 노즐 · bladeGeo 얇은 칼날 지느러미
//  · 진영 모양: FAC[fac] — earth 둥근 모서리(도장한 군용 기계) · machine 각진 면(검은 금속) · ail 매끈한 생체 곡면
import * as THREE from "../../vendor/three.module.min.js";

const V3 = THREE.Vector3;
const sgnPow = (v, e) => Math.sign(v) * Math.pow(Math.abs(v), e);

// 진영별 선체 꼴: seg 둘레 분할 · n 초타원 지수(2 = 타원, 클수록 네모) · flat 면마다 각진 음영
export const FAC = {
  earth: { seg: 16, n: 3.4, flat: false },
  machine: { seg: 8, n: 1.7, flat: true },
  ail: { seg: 14, n: 2.0, flat: false },
};
export const facOf = (skin) => (skin && skin.fac) || (skin && skin.org ? "ail" : "machine");

// 단면 목록 → 선체. secs: [z, w, top, bot, y?, n?, x?]  (z 앞뒤 자리 · w 폭 · top 위 높이 · bot 아래 깊이 · y 중심 높이 · n 둥근 정도 · x 옆 치우침)
//  o: { seg, n(기본 지수), flat, capA, capB(끝 막기, 기본 true), axis: "z"|"y"|"x" (y: z 값이 위로 간다), sm(단면 사이를 부드럽게 더 나눈다) }
export function loftGeo(secs, o = {}) {
  const seg = o.seg || 12, n0 = o.n || 2.4, flat = !!o.flat;
  let S = secs.map((q) => ({ z: q[0], w: q[1], t: q[2], b: q[3] ?? q[2], y: q[4] || 0, n: q[5] || n0, x: q[6] || 0 }));
  if (o.sm) S = smooth(S, o.sm);
  const R = S.length, pos = [], uv = [], idx = [];
  const ring = (s) => {
    const out = [], e = 2 / s.n;
    for (let j = 0; j <= seg; j++) { const a = (j / seg) * Math.PI * 2 + (flat ? Math.PI / seg : 0), c = Math.cos(a), sn = Math.sin(a); out.push([s.x + sgnPow(c, e) * s.w * 0.5, s.y + (sn >= 0 ? Math.pow(sn, e) * s.t : -Math.pow(-sn, e) * s.b)]); }
    return out;
  };
  for (let i = 0; i < R; i++) {
    const s = S[i], rg = ring(s); let u = 0;
    for (let j = 0; j <= seg; j++) { if (j) u += Math.hypot(rg[j][0] - rg[j - 1][0], rg[j][1] - rg[j - 1][1]); pos.push(rg[j][0], rg[j][1], s.z); uv.push(u, s.z); }
  }
  const W = seg + 1;
  for (let i = 0; i < R - 1; i++) for (let j = 0; j < seg; j++) { const a = i * W + j, b = a + 1, c = a + W, d = c + 1; idx.push(a, c, b, b, c, d); }
  let g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  if (flat) { const q = g.toNonIndexed(); g.dispose(); g = q; g.computeVertexNormals(); }
  else {
    g.computeVertexNormals();   // 이음매(첫·끝 점) 법선을 평균해 매끈하게
    const N = g.attributes.normal;
    for (let i = 0; i < R; i++) { const a = i * W, b = a + seg, x = N.getX(a) + N.getX(b), y = N.getY(a) + N.getY(b), z = N.getZ(a) + N.getZ(b), l = Math.hypot(x, y, z) || 1; N.setXYZ(a, x / l, y / l, z / l); N.setXYZ(b, x / l, y / l, z / l); }
  }
  // 끝 막기 (평평한 부채꼴)
  const caps = [];
  const cap = (s, front) => {
    if (s.w < 1e-3 || s.t + s.b < 1e-3) return;
    const rg = ring(s), p = [s.x, s.y + (s.t - s.b) * 0.5, s.z], P = [], U = [], I = [];
    P.push(...p); U.push(0, 0);
    for (let j = 0; j <= seg; j++) { P.push(rg[j][0], rg[j][1], s.z); U.push(rg[j][0] - p[0], rg[j][1] - p[1]); }
    for (let j = 1; j <= seg; j++) front ? I.push(0, j, j + 1) : I.push(0, j + 1, j);
    const c = new THREE.BufferGeometry(); c.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); c.setAttribute("uv", new THREE.Float32BufferAttribute(U, 2)); c.setIndex(I); c.computeVertexNormals();
    caps.push(flat ? c.toNonIndexed() : c);
  };
  // 면 방향: 옆면은 바깥을 본다(z 가 커지는 쪽으로 단면이 이어질 때). 앞 끝(z 작은 쪽) 뚜껑은 -z, 뒤 끝은 +z
  if (o.capA !== false) cap(S[0], true);
  if (o.capB !== false) cap(S[R - 1], false);
  if (caps.length) g = mergeGeos([g, ...caps]);
  if (o.axis === "y") g.rotateX(-Math.PI / 2);          // z → +y (단면의 y 는 -z 로)
  else if (o.axis === "x") g.rotateY(Math.PI / 2);      // z → +x
  g.computeBoundingSphere();
  return g;
}
// 단면 사이를 k 번씩 부드럽게 더 나눈다 (Catmull-Rom)
function smooth(S, k) {
  const out = [], cr = (a, b, c, d, t) => 0.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t * t * t);
  for (let i = 0; i < S.length - 1; i++) {
    const p0 = S[Math.max(0, i - 1)], p1 = S[i], p2 = S[i + 1], p3 = S[Math.min(S.length - 1, i + 2)];
    for (let j = 0; j < k; j++) { const t = j / k, q = {}; for (const f of ["z", "w", "t", "b", "y", "n", "x"]) q[f] = f === "z" ? p1.z + (p2.z - p1.z) * t : cr(p0[f], p1[f], p2[f], p3[f], t); q.w = Math.max(0, q.w); q.t = Math.max(0, q.t); q.b = Math.max(0, q.b); q.n = Math.max(1, q.n); out.push(q); }
  }
  out.push(S[S.length - 1]);
  return out;
}
// 단면 목록의 한 구간을 조금 키운 띠 (장갑 띠·도색 띠·판 이음): z0..z1 구간, k 배 (예 1.03)
export function bandSecs(secs, z0, z1, k = 1.03, steps = 3) {
  const at = (z) => { let i = 0; while (i < secs.length - 2 && secs[i + 1][0] < z) i++; const a = secs[i], b = secs[i + 1], t = Math.max(0, Math.min(1, (z - a[0]) / ((b[0] - a[0]) || 1))), L = (f, d) => (a[f] ?? d) + ((b[f] ?? d) - (a[f] ?? d)) * t; return [z, L(1, 0) * k, L(2, 0) * k, (a[3] ?? a[2]) * k + ((b[3] ?? b[2]) - (a[3] ?? a[2])) * k * t, L(4, 0), a[5] || b[5], L(6, 0)]; };
  const out = []; for (let i = 0; i <= steps; i++) out.push(at(z0 + ((z1 - z0) * i) / steps));
  return out;
}

// 초타원체: 모서리가 크게 둥근 장갑 덩어리 (w × h × d). n = 2 타원체, 3~4 둥근 상자, 1.5 마름모꼴
export function shellGeo(w, h, d, n = 3, seg = 12, rings = 7, flat = false) {
  const secs = [], e = 2 / n;
  for (let i = 0; i <= rings; i++) { const p = -Math.PI / 2 + (i / rings) * Math.PI, c = Math.pow(Math.max(0, Math.cos(p)), e), z = sgnPow(Math.sin(p), e) * d * 0.5; secs.push([z, w * c, h * 0.5 * c, h * 0.5 * c, 0, n]); }
  return loftGeo(secs, { seg, n, flat, capA: false, capB: false });
}

// 휘어진 장갑판: 반지름 r(뒤 r1), 두께 t, 각도 a0..a1 (0 = +X 쪽, π/2 = 위), 길이 len (z 가운데 정렬). 가장자리는 닫혀 있다
export function archGeo(r, t, a0, a1, len, seg = 8, r1 = r, flat = false) {
  const pos = [], uv = [], idx = [], W = seg + 1;
  // 고리 네 줄: 바깥 앞·뒤, 안쪽 앞·뒤
  const rows = [[r, -len / 2, 1], [r1, len / 2, 1], [r1 - t, len / 2, 0], [r - t, -len / 2, 0]];
  for (const [rr, z] of rows) for (let j = 0; j <= seg; j++) { const a = a0 + ((a1 - a0) * j) / seg; pos.push(Math.cos(a) * rr, Math.sin(a) * rr, z); uv.push(a * rr, z); }
  const quad = (a, b, c, d) => idx.push(a, b, c, a, c, d);
  for (let j = 0; j < seg; j++) {
    quad(j + 1, j, W + j, W + j + 1);                       // 바깥면
    quad(2 * W + j + 1, 2 * W + j, 3 * W + j, 3 * W + j + 1);     // 안쪽면
    quad(W + j + 1, W + j, 2 * W + j, 2 * W + j + 1);       // 뒤 가장자리
    quad(3 * W + j + 1, 3 * W + j, j, j + 1);               // 앞 가장자리
  }
  quad(0, 3 * W, 2 * W, W); quad(seg, W + seg, 2 * W + seg, 3 * W + seg);   // 양 끝
  let g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  g = g.toNonIndexed(); g.computeVertexNormals();
  if (!flat) g = softNormals(g, 0.5);
  g.computeBoundingSphere();
  return g;
}

// 날개: 뿌리(x=0)에서 +X(dir=-1 이면 -X)로 span. c0 뿌리 시위 · c1 끝 시위 · sweep 끝이 뒤(+Z)로 밀린 거리 · t0/t1 두께 · dih 끝이 올라간 높이 · curl 끝이 휘어 올라가는 정도
//  앞전이 -Z. 익형: 앞이 둥글고 뒤가 뾰족하다
export function foilGeo(span, c0, c1, sweep = 0, t0 = 0.4, t1 = 0.12, dih = 0, dir = 1, o = {}) {
  const seg = o.seg || 10, st = o.steps || 4, curl = o.curl || 0, flat = !!o.flat, pos = [], uv = [], idx = [], W = seg + 1;
  for (let i = 0; i <= st; i++) {
    const f = i / st, c = c0 + (c1 - c0) * f, t = t0 + (t1 - t0) * f, x = span * f * dir, y = dih * f + curl * f * f, z0 = sweep * f + (o.bow || 0) * Math.sin(f * Math.PI);
    for (let j = 0; j <= seg; j++) {
      const a = (j / seg) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
      const zz = z0 - ca * c * 0.5 + c * 0.5 - c0 * 0.5, yy = y + sa * t * 0.5 * (0.55 + 0.45 * ca);   // 앞(ca=1)이 두껍고 뒤(ca=-1)는 뾰족
      pos.push(x, yy, zz); uv.push(zz, x);
    }
  }
  for (let i = 0; i < st; i++) for (let j = 0; j < seg; j++) { const a = i * W + j, b = a + 1, c = a + W, d = c + 1; if (dir > 0) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c); }
  // 끝 막기
  const tip = pos.length / 3, i0 = st * W; let cx = 0, cy = 0, cz = 0; for (let j = 0; j < seg; j++) { cx += pos[(i0 + j) * 3]; cy += pos[(i0 + j) * 3 + 1]; cz += pos[(i0 + j) * 3 + 2]; }
  pos.push(cx / seg, cy / seg, cz / seg); uv.push(0, 0);
  for (let j = 0; j < seg; j++) dir > 0 ? idx.push(tip, i0 + j + 1, i0 + j) : idx.push(tip, i0 + j, i0 + j + 1);
  let g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  if (flat) { const q = g.toNonIndexed(); g.dispose(); g = q; }
  g.computeVertexNormals(); g.computeBoundingSphere();
  return g;
}

// 휘어지며 가늘어지는 관: pts [[x,y,z]...] 을 지나며 반지름 r0 → r1. flatK < 1 이면 납작하게(칼날·지느러미 뼈)
export function taperTubeGeo(pts, r0, r1 = r0, seg = 6, steps = 0, o = {}) {
  const cv = new THREE.CatmullRomCurve3(pts.map((p) => new V3(p[0], p[1], p[2])));
  const N = steps || Math.max(6, pts.length * 4), g = new THREE.TubeGeometry(cv, N, 1, seg, false), P = g.attributes.position, c = new V3(), v = new V3(), bulge = o.bulge || 0;
  for (let i = 0; i <= N; i++) {
    const t = i / N; cv.getPointAt(t, c);
    const r = (r0 + (r1 - r0) * (o.ease ? t * t : t)) * (1 + bulge * Math.sin(t * Math.PI));
    for (let j = 0; j <= seg; j++) { const k = i * (seg + 1) + j; v.fromBufferAttribute(P, k).sub(c).multiplyScalar(r).add(c); P.setXYZ(k, v.x, v.y, v.z); }
  }
  const uv = g.attributes.uv, L = cv.getLength(); for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * L, uv.getY(i) * 6.283 * Math.max(r0, r1));
  let out = g;
  if (o.cap !== false) {   // 양 끝 막기 (굵은 쪽만 의미가 있다)
    const caps = [];
    for (const [i, r, fl] of [[0, r0, true], [N, r1, false]]) {
      if (r < 0.02) continue;
      const Pp = [], I = []; cv.getPointAt(i / N, c); Pp.push(c.x, c.y, c.z);
      for (let j = 0; j <= seg; j++) { v.fromBufferAttribute(P, i * (seg + 1) + j); Pp.push(v.x, v.y, v.z); }
      for (let j = 1; j <= seg; j++) fl ? I.push(0, j + 1, j) : I.push(0, j, j + 1);
      const cg = new THREE.BufferGeometry(); cg.setAttribute("position", new THREE.Float32BufferAttribute(Pp, 3)); cg.setAttribute("uv", new THREE.Float32BufferAttribute(new Array((seg + 2) * 2).fill(0), 2)); cg.setIndex(I); cg.computeVertexNormals(); caps.push(cg);
    }
    g.computeVertexNormals();
    if (caps.length) out = mergeGeos([g, ...caps]);
  } else g.computeVertexNormals();
  if (o.flat) { const q = out.toNonIndexed(); out.dispose(); out = q; out.computeVertexNormals(); }
  out.computeBoundingSphere();
  return out;
}

// 수정 기둥: 아래 반지름 r, 높이 h, 여섯 모(sides). 위는 뾰족하고(tip 비율), 아래도 조금 좁다. 축 +Y, 바닥이 y=0. 면마다 각진 음영
export function crystalGeo(r, h, sides = 6, tip = 0.32, waist = 0.72) {
  const secs = [[0, r * 2 * waist, r * waist, r * waist], [h * 0.18, r * 2, r, r], [h * (1 - tip), r * 1.7, r * 0.85, r * 0.85], [h, 0.001, 0.0005, 0.0005]];
  return loftGeo(secs, { seg: sides, n: 2, flat: true, capA: true, capB: false, axis: "y" });
}
// 반구 덮개: 반지름 r, 높이 비율 k(1 = 반구), 축 +Y, 바닥 y=0
export function domeGeo(r, k = 1, seg = 14, flat = false) {
  const g = new THREE.SphereGeometry(r, seg, Math.max(4, seg >> 1), 0, Math.PI * 2, 0, Math.PI / 2); g.scale(1, k, 1);
  const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 6.283 * r, uv.getY(i) * 1.57 * r);
  if (flat) { const q = g.toNonIndexed(); q.computeVertexNormals(); return q; }
  return g;
}
// 종 모양 노즐: 목 r0 → 끝 r1, 길이 len, 축 +Z(뒤로), 목이 z=0. 안쪽 면도 있다
export function bellGeo(r0, r1, len, seg = 12, flat = false) {
  const p = []; for (let i = 0; i <= 5; i++) { const t = i / 5; p.push(new THREE.Vector2(r0 + (r1 - r0) * Math.sin(t * Math.PI * 0.5), len * t)); }
  p.push(new THREE.Vector2(r1 * 0.88, len)); p.push(new THREE.Vector2(r0 * 0.8 + (r1 - r0) * 0.3, len * 0.35));
  let g = new THREE.LatheGeometry(p, seg); g.rotateX(Math.PI / 2);
  const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 6.283 * r1, uv.getY(i) * len);
  if (flat) { const q = g.toNonIndexed(); q.computeVertexNormals(); g = q; }
  return g;
}
// 얇은 칼날 지느러미: 옆모습 다각형 pts [[z, y]...] 을 얇게(두께 t), 가장자리를 날카롭게 깎는다 (x=0 가운데)
export function bladeGeo(pts, t = 0.16) {
  const s = new THREE.Shape(); pts.forEach(([z, y], i) => (i ? s.lineTo(-z, y) : s.moveTo(-z, y))); s.closePath();
  const b = t * 0.42, depth = Math.max(0.001, t - 2 * b);
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: b, bevelSize: b * 1.6, bevelOffset: -b * 1.6, bevelSegments: 1, curveSegments: 1 });
  g.translate(0, 0, -depth / 2); g.rotateY(Math.PI / 2);
  return g;
}
// 고리 조각(갈비·테): 반지름 R, 굵기 r, 호 arc (라디안). XY 평면, +X 에서 시작
export function arcGeo(R, r, arc = Math.PI, seg = 12, rs = 6) {
  const g = new THREE.TorusGeometry(R, r, rs, seg, arc), uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * arc * R, uv.getY(i) * 6.283 * r);
  return g;
}

// ── 내부 도구 ──
export function mergeGeos(list) {
  let nv = 0, ni = 0;
  for (const g of list) { nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
  let vo = 0, io = 0;
  for (const g of list) {
    if (!g.attributes.normal) g.computeVertexNormals();
    const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv;
    pos.set(P.array, vo * 3); nor.set(N.array, vo * 3); if (U) uv.set(U.array, vo * 2);
    if (g.index) for (let i = 0; i < g.index.count; i++) idx[io++] = vo + g.index.getX(i); else for (let i = 0; i < P.count; i++) idx[io++] = vo + i;
    vo += P.count; g.dispose();
  }
  const m = new THREE.BufferGeometry();
  m.setAttribute("position", new THREE.BufferAttribute(pos, 3)); m.setAttribute("normal", new THREE.BufferAttribute(nor, 3)); m.setAttribute("uv", new THREE.BufferAttribute(uv, 2)); m.setIndex(new THREE.BufferAttribute(idx, 1));
  return m;
}
// 같은 자리의 꼭짓점 법선을, 서로 각이 작을 때만 평균한다 (cosMin 보다 비슷한 면끼리) → 곡면은 매끈, 모서리는 또렷
function softNormals(g, cosMin = 0.5) {
  const P = g.attributes.position, N = g.attributes.normal, map = new Map();
  for (let i = 0; i < P.count; i++) { const k = `${Math.round(P.getX(i) * 500)}|${Math.round(P.getY(i) * 500)}|${Math.round(P.getZ(i) * 500)}`; let L = map.get(k); if (!L) map.set(k, (L = [])); L.push(i); }
  const out = new Float32Array(N.array.length), a = new V3(), b = new V3(), s = new V3();
  for (const L of map.values()) for (const i of L) {
    a.fromBufferAttribute(N, i); s.set(0, 0, 0);
    for (const j of L) { b.fromBufferAttribute(N, j); if (a.dot(b) >= cosMin) s.add(b); }
    s.normalize(); out[i * 3] = s.x; out[i * 3 + 1] = s.y; out[i * 3 + 2] = s.z;
  }
  N.array.set(out); N.needsUpdate = true;
  return g;
}
