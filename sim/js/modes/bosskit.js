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
  let S = secs.map((q) => ({ z: q[0], w: q[1], t: q[2], b: q[3] ?? q[2], y: q[4] || 0, n: q[5] || n0, x: q[6] || 0, r: q[7] }));
  if (o.sm) S = smooth(S, o.sm);
  const R = S.length, pos = [], uv = [], idx = [];
  const ring = (s) => {
    if (s.r !== undefined) {   // 모서리만 둥근 네모 단면 (r 모서리 반지름): 모서리마다 seg/4 점 — 넓은 면은 평평하게 남는다
      const hw = s.w * 0.5, r = Math.max(0, Math.min(s.r, hw, s.t, s.b)), q = Math.max(2, seg >> 2), o2 = [];
      const C = [[hw - r, s.t - r], [-(hw - r), s.t - r], [-(hw - r), -(s.b - r)], [hw - r, -(s.b - r)]];
      for (let c = 0; c < 4; c++) for (let k = 0; k < q; k++) { const a = (c + k / (q - 1)) * Math.PI * 0.5; o2.push([s.x + C[c][0] + Math.cos(a) * r, s.y + C[c][1] + Math.sin(a) * r]); }
      while (o2.length < seg) o2.push(o2[o2.length - 1]);
      o2.push(o2[0]);
      return o2;
    }
    const out = [], e = 2 / s.n;
    for (let j = 0; j <= seg; j++) { const a = (j / seg) * Math.PI * 2 + (flat ? Math.PI / seg : 0), c = Math.cos(a), sn = Math.sin(a); out.push([s.x + sgnPow(c, e) * s.w * 0.5, s.y + (sn >= 0 ? Math.pow(sn, e) * s.t : -Math.pow(-sn, e) * s.b)]); }
    return out;
  };
  for (let i = 0; i < R; i++) {
    const s = S[i], rg = ring(s); let u = 0;
    for (let j = 0; j <= seg; j++) { if (j) u += Math.hypot(rg[j][0] - rg[j - 1][0], rg[j][1] - rg[j - 1][1]); pos.push(rg[j][0], rg[j][1], s.z); uv.push(u, s.z); }
  }
  const W = seg + 1;
  for (let i = 0; i < R - 1; i++) for (let j = 0; j < seg; j++) { const a = i * W + j, b = a + 1, c = a + W, d = c + 1; idx.push(a, b, c, b, d, c); }   // 바깥을 보는 면 (단면이 z 가 커지는 쪽으로 이어질 때)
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
    for (let j = 1; j <= seg; j++) front ? I.push(0, j + 1, j) : I.push(0, j, j + 1);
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
    for (let j = 0; j < k; j++) { const t = j / k, q = {}; for (const f of ["z", "w", "t", "b", "y", "n", "x"].concat(p1.r !== undefined && p2.r !== undefined ? ["r"] : [])) q[f] = f === "z" ? p1.z + (p2.z - p1.z) * t : cr(p0[f], p1[f], p2[f], p3[f], t); q.w = Math.max(0, q.w); q.t = Math.max(0, q.t); q.b = Math.max(0, q.b); q.n = Math.max(1, q.n); out.push(q); }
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
  const quad = (a, b, c, d) => idx.push(a, c, b, a, d, c);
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
  for (let i = 0; i < st; i++) for (let j = 0; j < seg; j++) { const a = i * W + j, b = a + 1, c = a + W, d = c + 1; if (dir > 0) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d); }
  // 끝 막기
  const tip = pos.length / 3, i0 = st * W; let cx = 0, cy = 0, cz = 0; for (let j = 0; j < seg; j++) { cx += pos[(i0 + j) * 3]; cy += pos[(i0 + j) * 3 + 1]; cz += pos[(i0 + j) * 3 + 2]; }
  pos.push(cx / seg, cy / seg, cz / seg); uv.push(0, 0);
  for (let j = 0; j < seg; j++) dir > 0 ? idx.push(tip, i0 + j, i0 + j + 1) : idx.push(tip, i0 + j + 1, i0 + j);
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
      for (let j = 1; j <= seg; j++) fl ? I.push(0, j, j + 1) : I.push(0, j + 1, j);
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

// ════════ 진영 꼴 변환: 상자·쐐기·옆모습 밀어내기·평면 날개를 진영에 맞는 곡면 덩어리로 (높음 품질 전용) ════════
//  earth 모서리를 둥글린 도장 철판 · machine 크게 모를 깎은 각진 판 · ail 매끈한 조약돌·유선형
const _kc = new Map();
const kc = (key, make) => { let g = _kc.get(key); if (!g) _kc.set(key, (g = make())); return g; };
const f3 = (v) => v.toFixed(3);
// 둥근 상자 (w × h × d): 가장 긴 축으로 단면을 이어 만든다. 끝은 둥글려 닫는다
export function roundBoxGeo(w, h, d, fac = "earth") {
  return kc(`rb${f3(w)}|${f3(h)}|${f3(d)}|${fac}`, () => {
    if (fac === "ail") return shellGeo(w, h, d, 2.7, 12, 6);
    const mn = Math.min(w, h, d), fl = fac === "machine", r = fl ? Math.min(0.5, mn * 0.24) : Math.min(0.42, mn * 0.17);
    const ax = d >= w && d >= h ? "z" : h >= w ? "y" : "x";
    const [A, Bh, L] = ax === "z" ? [w, h, d] : ax === "y" ? [w, d, h] : [d, h, w];   // 단면 폭 · 단면 높이 · 길이
    const sec = (z, k, rr) => [z, A - 2 * r * k, Bh * 0.5 - r * k, Bh * 0.5 - r * k, 0, 0, 0, rr];
    const secs = fl ? [sec(-L / 2, 1, r * 0.3), sec(-L / 2 + r, 0, r), sec(L / 2 - r, 0, r), sec(L / 2, 1, r * 0.3)]
      : [sec(-L / 2, 1, r * 0.35), sec(-L / 2 + r * 0.29, 0.29, r * 0.8), sec(-L / 2 + r, 0, r), sec(L / 2 - r, 0, r), sec(L / 2 - r * 0.29, 0.29, r * 0.8), sec(L / 2, 1, r * 0.35)];
    return loftGeo(secs, { seg: fl ? 8 : 12, flat: fl, axis: ax });
  });
}
// 둥근 쐐기: 아래 w0×d0 → 위 w1×d1, 높이 h, 위판을 뒤(+z)로 zo 만큼 (taperGeo 와 같은 자리). ail 은 타원 단면의 매끈한 마디
export function roundTaperGeo(w0, d0, w1, d1, h, zo = 0, fac = "earth") {
  return kc(`rt${f3(w0)}|${f3(d0)}|${f3(w1)}|${f3(d1)}|${f3(h)}|${f3(zo)}|${fac}`, () => {
    const org = fac === "ail", mn = Math.min(Math.max(w0, w1), Math.max(d0, d1), h), r = Math.min(0.42, mn * 0.18);
    const at = (t, k, rr) => { const w = w0 + (w1 - w0) * t, dd = d0 + (d1 - d0) * t, bow = org ? 1 + 0.16 * Math.sin(t * Math.PI) : 1; return [-h / 2 + h * t, Math.max(0.02, (w - 2 * r * k) * bow), Math.max(0.01, (dd * 0.5 - r * k) * bow), Math.max(0.01, (dd * 0.5 - r * k) * bow), -zo * t, org ? 2.1 : 0, 0, org ? undefined : Math.min(rr, w * 0.5, dd * 0.5)]; };
    const e = Math.min(0.3, (r / h) * 1.0);
    const secs = org ? [at(0, 1.6), at(e, 0.3), at(0.33, 0), at(0.66, 0), at(1 - e, 0.3), at(1, 1.6)] : [at(0, 1, r * 0.35), at(e * 0.29, 0.29, r * 0.8), at(e, 0, r), at(1 - e, 0, r), at(1 - e * 0.29, 0.29, r * 0.8), at(1, 1, r * 0.35)];
    return loftGeo(secs, { seg: 12, axis: "y", n: 2.1 });
  });
}
// 다각형의 한 좌표(u)에서 다른 좌표(v)의 범위 [lo, hi]
function spanAt(pts, u) {
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; if (a[0] === b[0] || (a[0] - u) * (b[0] - u) > 0) continue; const v = a[1] + ((b[1] - a[1]) * (u - a[0])) / (b[0] - a[0]); if (v < lo) lo = v; if (v > hi) hi = v; }
  return lo <= hi ? [lo, hi] : null;
}
function stations(pts) {
  const us = [...new Set(pts.map((p) => +p[0].toFixed(4)))].sort((a, b) => a - b), u0 = us[0], u1 = us[us.length - 1], eps = (u1 - u0) * 2e-3, out = [];
  for (let i = 0; i < us.length; i++) {
    const u = us[i];
    if (i === 0) { const sp = spanAt(pts, u + eps); if (sp) out.push([u, sp]); continue; }
    if (i === us.length - 1) { const sp = spanAt(pts, u - eps); if (sp) out.push([u, sp]); continue; }
    const a = spanAt(pts, u - eps), b = spanAt(pts, u + eps);
    if (a && b && Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) > (u1 - u0) * 0.02) { out.push([u - eps, a], [u + eps, b]); } else if (a || b) out.push([u, b || a]);
  }
  return out;
}
// 옆모습 [[z, y]...] 을 폭 w 로 → 둥근 단면 선체 (profileGeo 와 같은 자리). 위쪽이 더 둥글다
export function profileLoft(pts, w, fac = "earth") {
  return kc(`pl${pts.map((p) => f3(p[0]) + "," + f3(p[1])).join(";")}|${f3(w)}|${fac}`, () => {
    const st = stations(pts), fl = fac === "machine", org = fac === "ail";
    let hm = 0; for (const [, sp] of st) hm = Math.max(hm, sp[1] - sp[0]);
    const r = Math.min(w, hm) * (fl ? 0.2 : 0.2), secs = [];
    const mk = (z, sp, k) => { const hh = (sp[1] - sp[0]) * 0.5; return [z, Math.max(0.02, w - 2 * r * k), Math.max(0.01, hh - r * k * 0.8), Math.max(0.01, hh - r * k * 0.8), (sp[0] + sp[1]) * 0.5, org ? 2.3 : 0, 0, org ? undefined : Math.max(0.01, Math.min(r * (1 - k * 0.6), hh - r * k * 0.8))]; };
    for (let i = 0; i < st.length; i++) {
      const [z, sp] = st[i], hh = sp[1] - sp[0], end = i === 0 ? 1 : i === st.length - 1 ? -1 : 0;
      if (end && hh > r * 1.5) { if (end > 0) { secs.push(mk(z, sp, 1)); if (!fl) secs.push(mk(z + r * 0.29, sp, 0.29)); secs.push(mk(z + r, sp, 0)); } else { secs.push(mk(z - r, sp, 0)); if (!fl) secs.push(mk(z - r * 0.29, sp, 0.29)); secs.push(mk(z, sp, 1)); } }
      else secs.push(mk(z, sp, 0));
    }
    secs.sort((a, b) => a[0] - b[0]);
    return loftGeo(secs, { seg: fl ? 8 : 12, flat: fl, n: 2.3 });
  });
}
// 위에서 본 날개꼴 [[x, z]...] 을 두께 h 로 → 익형 단면 날개 (planGeo 와 같은 자리). machine 은 능선이 선 마름모 단면
export function planLoft(pts, h, fac = "earth") {
  return kc(`pw${pts.map((p) => f3(p[0]) + "," + f3(p[1])).join(";")}|${f3(h)}|${fac}`, () => {
    const st = stations(pts), fl = fac === "machine";
    let cm = 0, xr = 0, xm = 0; for (const [x, sp] of st) { if (sp[1] - sp[0] > cm) { cm = sp[1] - sp[0]; xr = x; } } for (const [x] of st) xm = Math.max(xm, Math.abs(x - xr));
    const secs = st.map(([x, sp]) => { const c = sp[1] - sp[0], f = xm ? Math.abs(x - xr) / xm : 0, th = h * (fl ? 1.5 - 0.7 * f : 1.7 - 0.9 * f) * 0.5 * Math.min(1, c / (cm * 0.25) + 0.25); return [x, Math.max(0.02, c), th, th * (fl ? 1 : 0.6), 0, fl ? 1.15 : 2, -(sp[0] + sp[1]) * 0.5]; });
    return loftGeo(secs, { seg: fl ? 8 : 12, flat: fl, axis: "x" });
  });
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

// ════════ 진영 외피 결(절차 텍스처): 캔버스로 한 번 그려 모든 보스가 함께 쓴다 ════════
//  · 색 지도(map): 흰 바탕에 판 이음·마모·때·그늘(이음 둘레가 어두운 가짜 주변 차폐) — 정점 색에 곱해진다
//  · 법선 지도(normal): 이음 홈·리벳·결의 굴곡   · 빛 지도(emissive): 켜진 채 그대로인 가는 빛줄(에일의 결 · 기계제국의 붉은 틈빛) — 깜박임 없음
//  earth  도장한 군용 철판: 네모 판·리벳 줄·점검 덮개·모서리 칠 벗겨짐·빗물 자국
//  machine 단조 흑철: 크고 비스듬히 잘린 판·결 방향 솔질 자국·굵은 볼트·열 변색
//  ail    자라난 껍질: 물결치는 결·얼룩무늬·비늘 테
const TN = 512;
const _ft = new Map();
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
function mkCv() { const c = document.createElement("canvas"); c.width = c.height = TN; return c; }
// 이어 붙여도 끊기지 않게: 가장자리를 넘는 그림은 아홉 번(±TN) 되풀이해 그린다
function wrap(fn) { for (const ox of [-TN, 0, TN]) for (const oy of [-TN, 0, TN]) fn(ox, oy); }
function heightToNormal(hc, k = 2.2) {
  const hd = hc.getContext("2d").getImageData(0, 0, TN, TN).data, nc = mkCv(), nx = nc.getContext("2d"), ni = nx.createImageData(TN, TN), nd = ni.data;
  const H = (x, y) => hd[(((y + TN) % TN) * TN + ((x + TN) % TN)) * 4] / 255;
  for (let y = 0; y < TN; y++) for (let x = 0; x < TN; x++) {
    const dx = (H(x + 1, y) - H(x - 1, y)) * k, dy = (H(x, y + 1) - H(x, y - 1)) * k, l = Math.hypot(dx, dy, 1), o = (y * TN + x) * 4;
    nd[o] = (-dx / l * 0.5 + 0.5) * 255; nd[o + 1] = (dy / l * 0.5 + 0.5) * 255; nd[o + 2] = (1 / l * 0.5 + 0.5) * 255; nd[o + 3] = 255;
  }
  nx.putImageData(ni, 0, 0);
  return nc;
}
function grain(g, R, amt) { const img = g.getImageData(0, 0, TN, TN), d = img.data; for (let i = 0; i < d.length; i += 4) { const n = (R() - 0.5) * amt; d[i] += n; d[i + 1] += n; d[i + 2] += n; } g.putImageData(img, 0, 0); }
function texOf(cv, srgb) { const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; }

function drawEarth(g, h, e, R) {
  g.fillStyle = "#f4f5f1"; g.fillRect(0, 0, TN, TN); h.fillStyle = "#fff"; h.fillRect(0, 0, TN, TN);
  // 위장 얼룩(아주 옅게): 넓고 부드러운 어두운 반점
  for (let i = 0; i < 9; i++) { const x = R() * TN, y = R() * TN, r = 60 + R() * 90; wrap((ox, oy) => { const gr = g.createRadialGradient(x + ox, y + oy, r * 0.3, x + ox, y + oy, r); gr.addColorStop(0, "rgba(120,126,112,0.1)"); gr.addColorStop(1, "rgba(120,126,112,0)"); g.fillStyle = gr; g.fillRect(x + ox - r, y + oy - r, r * 2, r * 2); }); }
  const panels = [];
  const split = (x, y, w, hh, d) => { if (d > 3 || (d > 1 && R() < 0.35) || w < 96 || hh < 96) { panels.push([x, y, w, hh]); return; } if (w > hh ? R() < 0.8 : R() < 0.2) { const k = Math.round(w * (0.35 + R() * 0.3)); split(x, y, k, hh, d + 1); split(x + k, y, w - k, hh, d + 1); } else { const k = Math.round(hh * (0.35 + R() * 0.3)); split(x, y, w, k, d + 1); split(x, y + k, w, hh - k, d + 1); } };
  split(0, 0, TN, TN, 0);
  for (const [x, y, w, hh] of panels) {
    const v = Math.round((R() - 0.5) * 20);
    g.fillStyle = v > 0 ? `rgba(255,255,255,${v / 90})` : `rgba(40,44,40,${-v / 90})`; g.fillRect(x + 2, y + 2, w - 4, hh - 4);
    // 이음 둘레 그늘 (넓고 옅게) → 이음 홈 (가늘고 진하게) → 빛 받는 모서리
    g.save(); g.beginPath(); g.rect(x, y, w, hh); g.clip(); g.shadowColor = "rgba(20,22,20,0.4)"; g.shadowBlur = 8; g.strokeStyle = "rgba(30,34,30,0.35)"; g.lineWidth = 3; g.strokeRect(x, y, w, hh); g.restore();
    g.strokeStyle = "rgba(24,26,24,0.75)"; g.lineWidth = 1.6; g.strokeRect(x + 0.8, y + 0.8, w - 1.6, hh - 1.6);
    g.strokeStyle = "rgba(255,255,255,0.4)"; g.lineWidth = 1.2; g.beginPath(); g.moveTo(x + 3.2, y + hh - 3.5); g.lineTo(x + 3.2, y + 3.2); g.lineTo(x + w - 3.5, y + 3.2); g.stroke();
    h.strokeStyle = "#000"; h.lineWidth = 4; h.strokeRect(x + 1, y + 1, w - 2, hh - 2);
    // 리벳 줄
    if (R() < 0.6) { const n = Math.max(2, Math.floor(w / 30)); for (let i = 0; i < n; i++) for (const yy of [y + 9, y + hh - 9]) { const xx = x + 10 + (i * (w - 20)) / Math.max(1, n - 1); g.fillStyle = "rgba(34,38,34,0.6)"; g.beginPath(); g.arc(xx + 0.6, yy + 0.8, 2.6, 0, 7); g.fill(); g.fillStyle = "rgba(236,238,232,0.95)"; g.beginPath(); g.arc(xx, yy, 2.0, 0, 7); g.fill(); h.fillStyle = "#fff"; h.beginPath(); h.arc(xx, yy, 3.2, 0, 7); h.fill(); h.fillStyle = "#bbb"; h.beginPath(); h.arc(xx, yy, 3.6, 0, 7); h.stroke(); } }
    // 점검 덮개 · 환기 슬랫 · 손잡이
    if (w > 84 && hh > 70 && R() < 0.55) {
      const hw = w * (0.3 + R() * 0.25), hh2 = hh * (0.28 + R() * 0.25), hx = x + 12 + (w - hw - 24) * R(), hy = y + 14 + (hh - hh2 - 28) * R(), kind = R();
      if (kind < 0.4) { for (let k = 0; k < 5; k++) { const yy = hy + (k + 0.5) * (hh2 / 5); g.fillStyle = "rgba(18,20,18,0.85)"; g.fillRect(hx + 3, yy - 2, hw - 6, 4); g.fillStyle = "rgba(255,255,255,0.35)"; g.fillRect(hx + 3, yy + 2, hw - 6, 1); h.fillStyle = "#111"; h.fillRect(hx + 3, yy - 2, hw - 6, 4); } }
      else { g.strokeStyle = "rgba(24,26,24,0.7)"; g.lineWidth = 1.6; rr(g, hx, hy, hw, hh2, 6); g.stroke(); g.strokeStyle = "rgba(255,255,255,0.3)"; g.lineWidth = 1; rr(g, hx + 1.6, hy + 1.6, hw, hh2, 6); g.stroke(); h.strokeStyle = "#333"; h.lineWidth = 2.6; rr(h, hx, hy, hw, hh2, 6); h.stroke(); for (const [cx, cy] of [[hx + 6, hy + 6], [hx + hw - 6, hy + 6], [hx + 6, hy + hh2 - 6], [hx + hw - 6, hy + hh2 - 6]]) { g.fillStyle = "rgba(30,32,30,0.8)"; g.beginPath(); g.arc(cx, cy, 1.8, 0, 7); g.fill(); h.fillStyle = "#666"; h.beginPath(); h.arc(cx, cy, 2, 0, 7); h.fill(); } }
    }
    // 모서리 칠 벗겨짐: 판 가장자리를 따라 밝은 쇳빛 조각 + 그 옆 어두운 녹 점
    const chips = 6 + Math.floor(R() * 10);
    for (let i = 0; i < chips; i++) { const side = Math.floor(R() * 4), tt = R(), cx = side < 2 ? x + tt * w : side === 2 ? x + 3 + R() * 5 : x + w - 3 - R() * 5, cy = side >= 2 ? y + tt * hh : side === 0 ? y + 3 + R() * 5 : y + hh - 3 - R() * 5, n = 2 + Math.floor(R() * 4); for (let k = 0; k < n; k++) { const px = cx + (R() - 0.5) * 12, py = cy + (R() - 0.5) * 6, sz = 0.8 + R() * 2.4; g.fillStyle = `rgba(250,250,246,${0.55 + R() * 0.4})`; g.fillRect(px, py, sz * 1.6, sz); g.fillStyle = "rgba(70,48,30,0.35)"; g.fillRect(px + sz, py + sz, sz, sz * 0.6); } }
  }
  // 빗물·기름 자국 (이음 아래로 흘러내린 세로 얼룩) · 긁힘
  for (let i = 0; i < 150; i++) { const x = R() * TN, y = R() * TN, l = 14 + R() * 60, wd = 1 + R() * 3; wrap((ox, oy) => { const gr = g.createLinearGradient(0, y + oy, 0, y + oy + l); gr.addColorStop(0, `rgba(52,44,34,${0.1 + R() * 0.12})`); gr.addColorStop(1, "rgba(52,44,34,0)"); g.fillStyle = gr; g.fillRect(x + ox, y + oy, wd, l); }); }
  for (let i = 0; i < 110; i++) { const x = R() * TN, y = R() * TN, a = (R() - 0.5) * 0.8, l = 6 + R() * 22; g.strokeStyle = `rgba(255,255,255,${0.18 + R() * 0.3})`; g.lineWidth = 0.8; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
  // 작은 표식 (공장 도장): 검은 눈금·화살표
  for (let i = 0; i < 5; i++) { const x = 30 + R() * (TN - 80), y = 30 + R() * (TN - 60); g.fillStyle = "rgba(20,22,20,0.6)"; for (let k = 0; k < 4; k++) g.fillRect(x + k * 6, y, 3, 9 - (k % 2) * 4); g.fillRect(x, y + 12, 22, 2); }
  grain(g, R, 12);
}
function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r); g.lineTo(x + w, y + h - r); g.quadraticCurveTo(x + w, y + h, x + w - r, y + h); g.lineTo(x + r, y + h); g.quadraticCurveTo(x, y + h, x, y + h - r); g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y); g.closePath(); }

function drawMachine(g, h, e, R) {
  g.fillStyle = "#ececf0"; g.fillRect(0, 0, TN, TN); h.fillStyle = "#fff"; h.fillRect(0, 0, TN, TN);
  // 솔질 자국: 가로로 긴 아주 가는 줄 (단조 뒤 연마한 쇠)
  for (let i = 0; i < 900; i++) { const y = R() * TN, x = R() * TN, l = 30 + R() * 160, v = R() < 0.5 ? 255 : 0; g.strokeStyle = `rgba(${v},${v},${v},${0.03 + R() * 0.05})`; g.lineWidth = 0.7; wrap((ox, oy) => { g.beginPath(); g.moveTo(x + ox, y + oy); g.lineTo(x + ox + l, y + oy); g.stroke(); }); }
  // 큰 판: 4×3 어긋난 격자 + 모서리를 비스듬히 자른 판 (어두운 판·밝은 판이 번갈아)
  const cols = 3, rows = 4, cw = TN / cols, rh = TN / rows, cut = 26;
  const poly = (c, x, y, w, hh, cs) => { c.beginPath(); c.moveTo(x + (cs[0] ? cut : 0), y); c.lineTo(x + w - (cs[1] ? cut : 0), y); if (cs[1]) c.lineTo(x + w, y + cut); c.lineTo(x + w, y + hh - (cs[2] ? cut : 0)); if (cs[2]) c.lineTo(x + w - cut, y + hh); c.lineTo(x + (cs[3] ? cut : 0), y + hh); if (cs[3]) c.lineTo(x, y + hh - cut); c.lineTo(x, y + (cs[0] ? cut : 0)); c.closePath(); };
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const x0 = c * cw + (r % 2 ? cw * 0.5 : 0), y0 = r * rh, cs = [R() < 0.4, R() < 0.4, R() < 0.4, R() < 0.4], tone = (r + c) % 2 ? -1 : 1, v = tone * (10 + R() * 14);
    wrap((ox, oy) => {
      const x = x0 + ox, y = y0 + oy; if (x > TN || x + cw < 0 || y > TN || y + rh < 0) return;
      poly(g, x + 2, y + 2, cw - 4, rh - 4, cs); g.fillStyle = v > 0 ? `rgba(255,255,255,${v / 110})` : `rgba(10,10,16,${-v / 110})`; g.fill();
      g.save(); poly(g, x + 2, y + 2, cw - 4, rh - 4, cs); g.clip(); g.shadowColor = "rgba(0,0,0,0.7)"; g.shadowBlur = 14; g.strokeStyle = "rgba(0,0,0,0.55)"; g.lineWidth = 4; poly(g, x + 2, y + 2, cw - 4, rh - 4, cs); g.stroke(); g.restore();
      g.strokeStyle = "rgba(8,8,12,0.85)"; g.lineWidth = 2.4; poly(g, x + 2, y + 2, cw - 4, rh - 4, cs); g.stroke();
      g.strokeStyle = "rgba(255,255,255,0.5)"; g.lineWidth = 1.1; poly(g, x + 5, y + 5, cw - 10, rh - 10, cs); g.stroke();   // 깎은 모서리 반사
      h.strokeStyle = "#000"; h.lineWidth = 5; poly(h, x + 2, y + 2, cw - 4, rh - 4, cs); h.stroke();
      h.strokeStyle = "#999"; h.lineWidth = 2; poly(h, x + 6, y + 6, cw - 12, rh - 12, cs); h.stroke();
    });
  }
  // 굵은 육각 볼트 (판 모서리 안쪽)
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const x0 = c * cw + (r % 2 ? cw * 0.5 : 0), y0 = r * rh; for (const [bx, by] of [[cut + 14, 16], [cw - cut - 14, 16], [cut + 14, rh - 16], [cw - cut - 14, rh - 16]]) wrap((ox, oy) => { const x = x0 + bx + ox, y = y0 + by + oy; if (x < -8 || x > TN + 8 || y < -8 || y > TN + 8) return; g.fillStyle = "rgba(0,0,0,0.6)"; g.beginPath(); g.arc(x + 1, y + 1.2, 5, 0, 7); g.fill(); g.fillStyle = "rgba(236,236,242,0.95)"; g.beginPath(); for (let k = 0; k < 6; k++) { const a = k * 1.047; k ? g.lineTo(x + Math.cos(a) * 4, y + Math.sin(a) * 4) : g.moveTo(x + 4, y); } g.fill(); g.fillStyle = "rgba(20,20,26,0.7)"; g.beginPath(); g.arc(x, y, 1.5, 0, 7); g.fill(); h.fillStyle = "#fff"; h.beginPath(); h.arc(x, y, 5, 0, 7); h.fill(); h.fillStyle = "#777"; h.beginPath(); h.arc(x, y, 1.6, 0, 7); h.fill(); }); }
  // 열 변색 (푸르고 붉은 기운이 도는 넓은 얼룩) · 깊은 긁힘
  for (let i = 0; i < 10; i++) { const x = R() * TN, y = R() * TN, r = 40 + R() * 80, col = R() < 0.5 ? "90,70,150" : "150,80,50"; wrap((ox, oy) => { const gr = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r); gr.addColorStop(0, `rgba(${col},0.13)`); gr.addColorStop(1, `rgba(${col},0)`); g.fillStyle = gr; g.fillRect(x + ox - r, y + oy - r, r * 2, r * 2); }); }
  for (let i = 0; i < 46; i++) { const x = R() * TN, y = R() * TN, a = R() * 6.28, l = 10 + R() * 40; g.strokeStyle = `rgba(255,255,255,${0.2 + R() * 0.3})`; g.lineWidth = 0.9; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); g.strokeStyle = "rgba(0,0,0,0.3)"; g.beginPath(); g.moveTo(x + 1, y + 1); g.lineTo(x + 1 + Math.cos(a) * l, y + 1 + Math.sin(a) * l); g.stroke(); }
  grain(g, R, 9);
  // 붉은 틈빛: 판마다 하나쯤, 짧고 가는 빛 홈 + 작은 표시등 (켜진 채 그대로)
  e.fillStyle = "#000"; e.fillRect(0, 0, TN, TN);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    if (R() < 0.35) continue;
    const x0 = c * cw + (r % 2 ? cw * 0.5 : 0), y0 = r * rh, hz = R() < 0.6, len = 30 + R() * 50, px = x0 + cut + 20 + R() * (cw - 2 * cut - 60 - len * (hz ? 1 : 0)), py = y0 + 30 + R() * (rh - 60 - len * (hz ? 0 : 1));
    wrap((ox, oy) => {
      const x = px + ox, y = py + oy; if (x < -90 || x > TN + 10 || y < -90 || y > TN + 10) return;
      e.shadowColor = "#ff3020"; e.shadowBlur = 7; e.fillStyle = "#ff5a40"; e.fillRect(x, y, hz ? len : 3, hz ? 3 : len); e.shadowBlur = 0;
      e.fillStyle = "#ffd0b0"; e.fillRect(x + 1, y + 1, hz ? len - 2 : 1, hz ? 1 : len - 2);
      g.fillStyle = "rgba(0,0,0,0.75)"; g.fillRect(x - 2, y - 2, (hz ? len : 3) + 4, (hz ? 3 : len) + 4);
      h.fillStyle = "#000"; h.fillRect(x - 2, y - 2, (hz ? len : 3) + 4, (hz ? 3 : len) + 4);
    });
  }
}

function drawAil(g, h, e, R) {
  g.fillStyle = "#dfe2e6"; g.fillRect(0, 0, TN, TN); h.fillStyle = "#b0b0b0"; h.fillRect(0, 0, TN, TN); e.fillStyle = "#000"; e.fillRect(0, 0, TN, TN);
  // 얼룩무늬: 부드러운 밝고 어두운 반점
  for (let i = 0; i < 46; i++) { const x = R() * TN, y = R() * TN, r = 24 + R() * 70, lt = R() < 0.45; wrap((ox, oy) => { const gr = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r); gr.addColorStop(0, lt ? "rgba(255,255,255,0.22)" : "rgba(30,34,60,0.2)"); gr.addColorStop(1, lt ? "rgba(255,255,255,0)" : "rgba(30,34,60,0)"); g.fillStyle = gr; g.fillRect(x + ox - r, y + oy - r, r * 2, r * 2); }); }
  // 물결 결: 가로로 흐르는 물결선 묶음 (주기가 캔버스에 딱 맞아 이어 붙여도 끊기지 않는다)
  const lines = 22;
  const path = (c, y0, A, k, ph, A2, k2, dy = 0) => { c.beginPath(); for (let x = -8; x <= TN + 8; x += 6) { const y = y0 + dy + A * Math.sin((x / TN) * 6.2832 * k + ph) + A2 * Math.sin((x / TN) * 6.2832 * k2 + ph * 1.7); x === -8 ? c.moveTo(x, y) : c.lineTo(x, y); } };
  for (let i = 0; i < lines; i++) {
    const y0 = (i + 0.5) * (TN / lines) + (R() - 0.5) * 8, A = 7 + R() * 9, k = 1 + Math.floor(R() * 2), ph = R() * 6.28, A2 = 2 + R() * 4, k2 = 3 + Math.floor(R() * 3), lit = i % 4 === 1;
    for (const oy of [-TN, 0, TN]) {
      g.strokeStyle = "rgba(20,24,44,0.42)"; g.lineWidth = 2.2; path(g, y0 + oy, A, k, ph, A2, k2); g.stroke();
      g.strokeStyle = "rgba(255,255,255,0.4)"; g.lineWidth = 1.2; path(g, y0 + oy, A, k, ph, A2, k2, 2.4); g.stroke();
      h.strokeStyle = "#202020"; h.lineWidth = 4; path(h, y0 + oy, A, k, ph, A2, k2); h.stroke();
      h.strokeStyle = "#f4f4f4"; h.lineWidth = 5; path(h, y0 + oy, A, k, ph, A2, k2, TN / lines * 0.5); h.stroke();   // 결 사이가 볼록하다
      if (lit) { e.shadowColor = "#fff"; e.shadowBlur = 8; e.strokeStyle = "rgba(255,255,255,0.85)"; e.lineWidth = 1.8; e.setLineDash([60 + R() * 80, 30 + R() * 70]); e.lineDashOffset = R() * 200; path(e, y0 + oy, A, k, ph, A2, k2); e.stroke(); e.setLineDash([]); e.shadowBlur = 0; g.strokeStyle = "rgba(255,255,255,0.35)"; g.lineWidth = 3; path(g, y0 + oy, A, k, ph, A2, k2); g.stroke(); }
    }
  }
  // 비늘 테: 작은 반달 무늬가 드문드문 (결 사이)
  for (let i = 0; i < 130; i++) { const x = R() * TN, y = R() * TN, r = 5 + R() * 9; g.strokeStyle = "rgba(20,24,44,0.26)"; g.lineWidth = 1.3; g.beginPath(); g.arc(x, y, r, 0.2, 2.9); g.stroke(); g.strokeStyle = "rgba(255,255,255,0.28)"; g.beginPath(); g.arc(x, y + 1.6, r, 0.3, 2.8); g.stroke(); h.strokeStyle = "#555"; h.lineWidth = 2; h.beginPath(); h.arc(x, y, r, 0.2, 2.9); h.stroke(); }
  // 빛 점: 결을 따라 드문드문 박힌 작은 발광 세포
  for (let i = 0; i < 26; i++) { const x = R() * TN, y = R() * TN, r = 1.6 + R() * 2.2; wrap((ox, oy) => { e.shadowColor = "#fff"; e.shadowBlur = 6; e.fillStyle = "#fff"; e.beginPath(); e.arc(x + ox, y + oy, r, 0, 7); e.fill(); e.shadowBlur = 0; }); }
  grain(g, R, 7);
}
// 진영 외피 결: { map, normalMap, emissiveMap(earth 는 없음) } — rep 무늬 반복 밀도(1m 당)
export function facTex(fac, rep = 0.13) {
  const key = fac + "|" + rep; let T = _ft.get(key); if (T) return T;
  let B = _ft.get(fac);
  if (!B) {
    B = {};
    try {
      const cc = mkCv(), hc = mkCv(), ec = mkCv(), g = cc.getContext("2d"), h = hc.getContext("2d"), e = ec.getContext("2d");
      (fac === "earth" ? drawEarth : fac === "ail" ? drawAil : drawMachine)(g, h, e, rng(fac === "earth" ? 11 : fac === "ail" ? 23 : 37));
      B = { map: texOf(cc, true), normalMap: texOf(heightToNormal(hc, fac === "ail" ? 1.4 : 2.4), false), emissiveMap: fac === "earth" ? null : texOf(ec, true) };
    } catch (err) { console.warn("보스 외피 결 실패", err); }
    _ft.set(fac, B);
  }
  T = {};
  for (const k of ["map", "normalMap", "emissiveMap"]) if (B[k]) { const t = B[k].clone(); t.repeat.set(rep, rep); t.needsUpdate = true; T[k] = t; }
  _ft.set(key, T);
  return T;
}
