// 화산섬 지형: 높이 함수·색 함수와 지형에 새겨 넣은 지물 좌표
// (three.js 에 의존하지 않는다 — 지형 메시, 충돌, 트랙 높이 계산이 모두 같은 함수를 쓴다)

function hash(x, y) { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; }
function vnoise(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  const a = hash(ix, iy), b = hash(ix + 1, iy), c = hash(ix, iy + 1), d = hash(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a + (a - b - c + d) * ux) * uy;
}
export function fbm(x, y, o = 4) { let s = 0, a = 0.5, t = 0; for (let i = 0; i < o; i++) { s += a * vnoise(x, y); t += a; x = x * 2.03 + 17; y = y * 2.03 + 9; a *= 0.5; } return s / t; }
export const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const gauss = (x, c, w) => Math.exp(-((x - c) * (x - c)) / (w * w));
const angDiff = (a, b) => { let d = a - b; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; };

// ── 기준 높이 ──
export const WY = -1.5;          // 해수면
const SEA = -4.2, PLAIN = 0.25;  // 바다 바닥, 해안 평지

// ── 지형에 새긴 지물 ──────────────────────────────────────
// 화산: 중심, 분화구 테두리 반경·높이, 분화구 바닥, 용암이 넘치는 터진 곳의 방향
export const VOLCANO = { x: -10, z: -50, rim: 34, top: 114, floor: 85, lake: 87.5, breach: Math.atan2(-30, 24) };
// 용암 강: 분화구 → 북동 해안
export const LAVA = [[2, -66], [14, -80], [34, -102], [60, -120], [84, -148], [110, -170], [134, -194], [152, -214]];
// 남동 사면의 측면 분출구에서 흘러내리는 작은 용암 줄기 (리조트에서 올려다보인다)
export const VENT = { x: 28, z: -18, a: 0.69 };
export const LAVA2 = [[28, -18], [44, -6], [58, 2], [70, 14], [80, 27]];
// 용암 동굴(식은 용암 둔덕 속의 굴): 북서 사면
export const TUBE = [[-66, -132], [-90, -137], [-112, -127], [-128, -112], [-146, -103]];
// 정글 강: 폭포 용소 → 서쪽 하구
export const RIVER = [[-62, 22], [-90, 40], [-120, 48], [-150, 70], [-185, 78], [-226, 98]];
// 남쪽 라군(타원)과 모래톱
export const LAGOON = { x: 5, z: 208, rx: 78, rz: 46, open: 0.5 };
// 활주로·계류장 (동쪽 해안)
export const STRIP = { x: 186, z: 10, hx: 11, hz: 96 }, APRON = { x: 158, z: 2, hx: 20, hz: 58 };
// 해안 도로(호송 경로): 리조트 서쪽 → 리조트 → 활주로 → 용암 전망대
export const ROAD = [[-104, 172], [-74, 150], [-30, 131], [22, 127], [72, 134], [118, 140], [150, 114], [162, 62], [163, -8], [160, -70], [148, -116], [140, -142]];
// 바다 위의 바위 기둥(시스택) [x, z, 반경, 높이]
export const STACKS = [[-250, -152, 10, 34], [-270, -180, 8.5, 27], [-222, -172, 10, 44], [-296, -116, 7, 17], [-262, -214, 7, 21], [10, -272, 8, 25], [268, 142, 7, 19]];
// 등대 바위섬, 난파선 암초
export const LIGHT = { x: 252, z: 210, r: 17, h: 4.2 };
export const REEF = { x: -262, z: 174, r: 42 };
// 평평하게 다진 터 [x, z, 반경, 이름, 높이(없으면 원래 높이)]
export const FLATS = [
  [-150, 128, 34, "blue", 0.35], [-55, -197, 34, "red", 0.35], [20, 142, 22, "spawn", 0.35], [-100, -14, 24, "obs"], [-120, 102, 15, "temple"], [-205, 44, 19, "village", 0.35],
  [112, -126, 14, "lavacamp"], [96, 72, 15, "idols"], [-30, 114, 9, "dep0", 0.35], [-196, -32, 10, "dep2", 0.35], [40, -192, 10, "dep3", 0.35], [98, 152, 9, "tur0", 0.35], [-172, -82, 9, "tur1", 0.35],
  [-4, -14, 9, "deck"],
];
export const flat = (name) => FLATS.find((f) => f[3] === name);

// ── 바깥 바다 고리(V1.69 확장, 반경 300 → 400)의 새 땅 ──
// 북: 초승달 섬 — 작은 칼데라의 남쪽 벽이 무너져 바다가 들어온 만. rim: 테두리 반경, top: 테두리 높이, open: 터진 방향
export const CRESCENT = { x: -68, z: -322, rim: 54, top: 40, open: Math.PI / 2, notch: -2.35 };
// 북동: 지열 곶 — 용암 삼각주 앞바다의 식은 용암 대지. u = 해안과 나란한 긴 축, v = 섬 쪽(+)·난바다 쪽(-)
export const GEO = { x: 262, z: -226, ry: -49.2, hu: 66, hv: 34, y: 4.2, knoll: 6.8 };
const GC = Math.cos((GEO.ry * Math.PI) / 180), GS = Math.sin((GEO.ry * Math.PI) / 180);
export const geoUV = (x, z) => [(x - GEO.x) * GC - (z - GEO.z) * GS, (x - GEO.x) * GS + (z - GEO.z) * GC];
// 남서: 환초 — 모래 고리(모투)와 얕은 초호. pass: 배가 드나드는 물길 방향 둘, motu: 가장 큰 모투(북쪽)
export const ATOLL = { x: -128, z: 316, r: 48, pass: [-0.45, 2.5], motu: -1.65 };
export const MOTU = [ATOLL.x + Math.cos(ATOLL.motu) * (ATOLL.r + 3), ATOLL.z + Math.sin(ATOLL.motu) * (ATOLL.r + 3)];
// 동: 외항 — 앞바다의 매립 부두(quay)와 방파제 두 줄. 정박지(x, z)는 서쪽으로 열려 있다
export const PORT = { x: 300, z: 8, y: 1.3, quay: { x: 370, z: 8, hx: 16, hz: 46 } };
export const MOLE_N = [[378, -42], [356, -64], [322, -74], [290, -66]], MOLE_S = [[378, 58], [356, 80], [324, 88], [298, 82]];

// ── 꺾은선 도구 ──
// 점에서 꺾은선까지의 거리와 진행 비율(0..1)
function polyDist(px, pz, pts, len) {
  let best = 1e9, bt = 0, acc = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const ax = pts[i][0], az = pts[i][1], dx = pts[i + 1][0] - ax, dz = pts[i + 1][1] - az, l2 = dx * dx + dz * dz;
    const t = Math.min(1, Math.max(0, ((px - ax) * dx + (pz - az) * dz) / l2)), d = Math.hypot(px - ax - dx * t, pz - az - dz * t), l = Math.sqrt(l2);
    if (d < best) { best = d; bt = acc + l * t; }
    acc += l;
  }
  return [best, bt / len];
}
// 조절점을 부드러운 곡선(캣멀-롬)으로 잘게 나눈다
function smooth(pts, sub = 5) {
  const out = [], f = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let k = 0; k < sub; k++) out.push([f(p0[0], p1[0], p2[0], p3[0], k / sub), f(p0[1], p1[1], p2[1], p3[1], k / sub)]);
  }
  out.push(pts[pts.length - 1]);
  return out;
}
const polyLen = (pts) => { let s = 0; for (let i = 0; i < pts.length - 1; i++) s += Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]); return s; };
const bbox = (pts, m) => [Math.min(...pts.map((p) => p[0])) - m, Math.max(...pts.map((p) => p[0])) + m, Math.min(...pts.map((p) => p[1])) - m, Math.max(...pts.map((p) => p[1])) + m];
const inBB = (x, z, b) => x > b[0] && x < b[1] && z > b[2] && z < b[3];
export function line(cp, margin, sub = 5) {
  const pts = smooth(cp, sub), len = polyLen(pts), bb = bbox(pts, margin);
  return {
    pts, len,
    // [거리, 진행 비율] (범위 밖이면 거리 999)
    at: (x, z) => (inBB(x, z, bb) ? polyDist(x, z, pts, len) : [999, 0]),
    // 진행 비율 t 의 점
    point(t) {
      let acc = 0; const target = Math.min(1, Math.max(0, t)) * len;
      for (let i = 0; i < pts.length - 1; i++) {
        const l = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
        if (acc + l >= target) { const k = (target - acc) / l; return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * k, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * k]; }
        acc += l;
      }
      return pts[pts.length - 1];
    },
    // 진행 방향 단위 벡터
    dir(t) { const a = this.point(t - 0.01), b = this.point(t + 0.01), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; },
  };
}
export const moleN = line(MOLE_N, 16, 4), moleS = line(MOLE_S, 16, 4);
export const lavaL = line(LAVA, 40), lava2L = line(LAVA2, 30), tubeL = line(TUBE, 34), riverL = line(RIVER, 34), roadL = line(ROAD, 16, 4);

// 라군: 타원 정규 거리
export const lagE = (x, z) => Math.hypot((x - LAGOON.x) / LAGOON.rx, (z - LAGOON.z) / LAGOON.rz);
const rectD = (x, z, r) => Math.hypot(Math.max(0, Math.abs(x - r.x) - r.hx), Math.max(0, Math.abs(z - r.z) - r.hz));
// 용암 동굴의 깊이 분포(양 끝은 열린 도랑, 가운데는 굴)
export const tubeK = (t) => sm(0, 0.22, t) * sm(1, 0.78, t);
// 용암 지대 정도(0..1): 북동(흐르는 용암)과 북서(식은 용암 둔덕)
export function lavaZone(x, z) {
  const a = Math.atan2(z - VOLCANO.z, x - VOLCANO.x), dv = Math.hypot(x - VOLCANO.x, z - VOLCANO.z);
  const k = Math.max(gauss(angDiff(a, -0.82), 0, 0.62), 0.8 * gauss(angDiff(a, -2.55), 0, 0.5), 0.95 * gauss(angDiff(a, VENT.a), 0, 0.2) * sm(150, 118, dv));
  return Math.min(1, k * sm(10, 60, dv) + sm(92, 40, dv) * 0.9);
}

// 해안까지의 거리(안쪽이 +)
function coast(x, z, n) {
  const r = Math.hypot(x, z), th = Math.atan2(z, x);
  const R = 222 + 10 * Math.sin(2 * th + 0.9) + 8 * Math.sin(3 * th - 1.2) + 5 * Math.sin(5 * th + 0.5) + (n - 0.5) * 30;
  return Math.min(R - r, (lagE(x, z) - 1) * LAGOON.rz);
}

function raw(x, z) {
  const n = fbm(x * 0.008 + 3, z * 0.008 + 7), n2 = fbm(x * 0.03 + 11, z * 0.03 + 5, 3), n3 = vnoise(x * 0.12, z * 0.12);
  const d = coast(x, z, n);
  // 해변 → 평지 → 정글 언덕
  let h = SEA + (PLAIN - SEA) * sm(-22, 6, d);
  h += sm(6, 34, d) * (0.3 + n2 * 1.5);
  const V = VOLCANO, dv = Math.hypot(x - V.x, z - V.z), ang = Math.atan2(z - V.z, x - V.x);
  h += sm(40, 88, d) * sm(55, 125, dv) * (1 - 0.92 * gauss(angDiff(ang, -0.82), 0, 0.55)) * (1 - 0.85 * gauss(angDiff(ang, VENT.a), 0, 0.3)) * (5 + 30 * sm(0.3, 0.72, n) + 7 * n2 + (1 - Math.abs(vnoise(x * 0.045 + 5, z * 0.045 + 1) * 2 - 1)) * 5);
  // 화산체와 분화구
  if (dv < 172) {
    const rimH = V.top + 4 * Math.sin(3 * ang + 1) + 3 * Math.sin(7 * ang) - 24 * gauss(angDiff(ang, V.breach), 0, 0.3);
    let c;
    if (dv >= V.rim) {
      c = 160 * Math.pow(Math.max(0, 1 - dv / 170), 1.5);
      c *= 1 + (rimH / 114.5 - 1) * sm(100, V.rim, dv);
      const gully = 1 - Math.abs(Math.sin(ang * 8 + n * 7));
      c *= 1 + (gully - 0.5) * 0.16 * sm(40, 74, dv) * sm(170, 120, dv);
      c += (n3 - 0.5) * 1.6 * sm(150, 90, dv);
    } else c = V.floor + (rimH - V.floor) * Math.pow(sm(13, V.rim, dv + (n3 - 0.5) * 3), 1.2);
    h += c * sm(-6, 34, d);
  }
  // 용암 삼각주(바다로 뻗은 검은 혀)와 용암이 흐르는 고랑
  const [dl, tl] = lavaL.at(x, z);
  if (dl < 40) {
    if (tl > 0.78) h = Math.max(h, 2.3 * sm(30 + n2 * 6, 13, dl) * sm(0.78, 0.86, tl) * sm(1.0, 0.92, tl));
    const k = sm(12, 6, dl) * sm(0.02, 0.1, tl);
    if (k > 0) h = Math.max(h - 3.2 * k, Math.min(h, 0.7));
  }
  // 측면 분출구: 작은 분석구와 용암 고랑
  const [d2, t2] = lava2L.at(x, z);
  if (d2 < 30) {
    const dvn = Math.hypot(x - VENT.x, z - VENT.z);
    if (dvn < 17) h += 6.5 * sm(17, 9, dvn) - 7 * sm(7.5, 3, dvn);
    h -= 2.6 * sm(11, 5.5, d2) * sm(0.04, 0.16, t2);
  }
  // 용암 동굴: 둔덕을 올리고 그 속을 판다
  const [dt, tt] = tubeL.at(x, z);
  if (dt < 30) {
    const s = tubeK(tt);
    h += 7.5 * s * sm(27, 11, dt);
    h -= 10 * s * sm(10.5, 7, dt);
  }
  // 정글 강(바다와 이어진 깊은 골짜기)과 폭포 용소
  const [dr] = riverL.at(x, z);
  if (dr < 30) h += (WY - 2.3 - h) * sm(19, 9, dr + (n3 - 0.5) * 4);
  const dp = Math.hypot(x - RIVER[0][0], z - RIVER[0][1]);
  if (dp < 26) h += (WY - 2.6 - h) * sm(24, 15, dp + (n3 - 0.5) * 3);
  // 라군: 얕은 바닥과 남쪽 모래톱
  const e = lagE(x, z);
  if (e < 1.5) {
    if (e < 1) h = Math.max(Math.min(h, -2.96 + 3.2 * sm(0.82, 1, e)), -2.96);
    const a = Math.atan2(z - LAGOON.z, x - LAGOON.x), south = sm(0.12, 0.45, Math.sin(a));
    const bar = SEA + 4.9 * gauss(e + (n2 - 0.5) * 0.08, 1.08, 0.085) * south * (1 - gauss(angDiff(a, LAGOON.open), 0, 0.2));
    h = Math.max(h, bar);
  }
  // 활주로·계류장·해안 도로
  for (const r of [STRIP, APRON]) { const k = sm(14, 1, rectD(x, z, r)); if (k > 0) h += (0.3 - h) * k; }
  const [dd] = roadL.at(x, z);
  if (dd < 13) h += (PLAIN - h) * sm(12, 5.5, dd);
  // 시스택·등대 바위섬·암초
  for (const [sx, sz, r, sh] of STACKS) { const ds = Math.hypot(x - sx, z - sz); if (ds < r * 1.5) h = Math.max(h, SEA + (sh - SEA) * sm(r * 1.35, r * 0.55, ds + (n3 - 0.5) * 2.5)); }
  const dli = Math.hypot(x - LIGHT.x, z - LIGHT.z);
  if (dli < LIGHT.r * 1.6) h = Math.max(h, SEA + (LIGHT.h - SEA) * sm(LIGHT.r * 1.5, LIGHT.r * 0.6, dli + (n3 - 0.5) * 3));
  const dre = Math.hypot(x - REEF.x, z - REEF.z);
  if (dre < REEF.r) h = Math.max(h, SEA + 2.1 * sm(REEF.r, REEF.r * 0.4, dre) + (n3 - 0.5) * 0.5);
  return outerLand(x, z, h, n2, n3);
}
// 바깥 바다 고리의 땅(모두 바다 바닥에서 솟는다 — 본섬 지형은 건드리지 않는다)
function outerLand(x, z, h, n2, n3) {
  if (x * x + z * z < 236 * 236) return h;
  // 초승달 섬: 고리 모양 테두리(안쪽은 가파른 벽, 바깥은 완만한 비탈), 남쪽은 터져서 만이 된다
  { const C = CRESCENT, dc = Math.hypot(x - C.x, z - C.z);
    if (dc < C.rim + 26) {
      const a = Math.atan2(z - C.z, x - C.x), d = dc + (n3 - 0.5) * 3;
      const m = 1 - gauss(angDiff(a, C.open), 0, 0.5);
      const top = C.top * (0.86 + 0.14 * Math.sin(3 * a + 0.6) + (n2 - 0.5) * 0.18) * (1 - 0.62 * gauss(angDiff(a, C.notch), 0, 0.16));
      const prof = d >= C.rim ? Math.pow(sm(C.rim + 20, C.rim, d), 1.35) : sm(C.rim - 17, C.rim - 2, d);
      h = Math.max(h, SEA + (top - SEA) * prof * sm(0.12, 0.6, m));
    } }
  // 지열 곶: 낮은 현무암 대지 + 북서 끝의 시추 둔덕
  { const [u, v] = geoUV(x, z);
    if (Math.abs(u) < GEO.hu + 14 && Math.abs(v) < GEO.hv + 14) {
      const e = Math.hypot(u / GEO.hu, v / GEO.hv) + (n2 - 0.5) * 0.14;
      h = Math.max(h, SEA + (GEO.y - SEA) * sm(1.14, 0.93, e) + GEO.knoll * sm(-30, -40, u) * sm(1.0, 0.82, e));
    } }
  // 환초: 모래 고리(물길 두 곳은 끊긴다), 얕은 초호, 북쪽의 큰 모투
  { const A = ATOLL, da = Math.hypot(x - A.x, z - A.z);
    if (da < A.r + 26) {
      const a = Math.atan2(z - A.z, x - A.x);
      const mm = Math.max(0, 1 - gauss(angDiff(a, A.pass[0]), 0, 0.26) - gauss(angDiff(a, A.pass[1]), 0, 0.22)) * (0.84 + 0.16 * Math.sin(3 * a + 1));
      h = Math.max(h, SEA + 5.7 * gauss(da + (n2 - 0.5) * 7, A.r, 8.5) * mm);
      if (da < A.r) h = Math.max(h, -3.05 + n2 * 0.35);
      h = Math.max(h, SEA + 6.0 * sm(19, 8, Math.hypot(x - MOTU[0], z - MOTU[1]) + (n3 - 0.5) * 2));
    } }
  // 외항: 매립 부두(평평한 콘크리트 터)와 돌 방파제
  { const k = sm(7, 0, rectD(x, z, PORT.quay)); if (k > 0) h = Math.max(h, SEA + (PORT.y - SEA) * sm(0, 0.55, k));
    for (const L of [moleN, moleS]) { const dm = L.at(x, z)[0]; if (dm < 13) h = Math.max(h, SEA + (6.4 + n3 * 1.2) * sm(12, 2.5, dm)); } }
  return h;
}
// 바깥 고리의 새 땅 위인가 — 본섬 식생 뿌리기가 이 자리를 건너뛰어, 확장 전과 같은 난수 순서를 지킨다
export function onOuter(x, z) {
  if (x * x + z * z < 236 * 236) return false;
  return outerLand(x, z, SEA, fbm(x * 0.03 + 11, z * 0.03 + 5, 3), vnoise(x * 0.12, z * 0.12)) > SEA + 0.01;
}
const FLAT_H = FLATS.map(([x, z, , , fh]) => fh ?? raw(x, z));
export function height(x, z) {
  let h = raw(x, z);
  for (let i = 0; i < FLATS.length; i++) {
    const [fx, fz, r] = FLATS[i], d = Math.hypot(x - fx, z - fz);
    if (d < r * 1.6) h += (FLAT_H[i] - h) * sm(r * 1.6, r, d);
  }
  return h;
}

// 숲 밀도 (색과 식생 배치가 함께 쓴다)
export const forest = (x, z) => fbm(x * 0.014 + 40, z * 0.014 + 11, 2);

// 색 섞기 (0xRRGGBB)
function mix(a, b, t) {
  t = Math.min(1, Math.max(0, t));
  const r = (a >> 16) + (((b >> 16) - (a >> 16)) * t), g = ((a >> 8) & 255) + ((((b >> 8) & 255) - ((a >> 8) & 255)) * t), bl = (a & 255) + (((b & 255) - (a & 255)) * t);
  return (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(bl);
}
export function colorFn(x, y, z, slope) {
  const n = fbm(x * 0.02 + 3, z * 0.02 + 5, 3), n2 = fbm(x * 0.07 + 9, z * 0.07 + 2, 2);
  const lz = lavaZone(x, z), V = VOLCANO, dv = Math.hypot(x - V.x, z - V.z);
  const basalt = mix(0x2c2a30, 0x4a4248, n2);
  // 지열 곶: 물가까지 검은 현무암(풀빛이 비치지 않게)
  if (x > 190 && z < -150 && y > -4.1) { const [gu, gv] = geoUV(x, z); if (Math.hypot(gu / GEO.hu, gv / GEO.hv) < 1.3) return mix(mix(basalt, 0x26242a, sm(0.45, 0.7, n)), 0x1c1a20, sm(1.2, -1.0, y) * 0.6); }
  // 외항의 방파제(잿빛 사석)와 부두 안벽
  if (x > 270 && Math.abs(z - 8) < 110) {
    if (Math.min(moleN.at(x, z)[0], moleS.at(x, z)[0]) < 12.5 && y > -3.6) return mix(mix(0x8d8a84, 0x6c6a68, n2), 0x4c5a5c, sm(-0.6, -2.4, y));
    if (rectD(x, z, PORT.quay) < 7 && y > -3.9) return mix(0x9c988e, 0x5a6466, sm(0.2, -2.6, y));
  }
  // 용암 고랑 가장자리: 달아오른 검붉은 돌
  const [dl, tl] = lavaL.at(x, z);
  if (dl < 16 && tl > 0.03) return mix(mix(0x7a2410, 0x2a2024, sm(5, 12, dl)), basalt, sm(11, 16, dl));
  const d2 = lava2L.at(x, z)[0];
  if (d2 < 14) return mix(mix(0x7a2410, 0x2a2024, sm(4.5, 10, d2)), basalt, sm(10, 14, d2));
  // 분화구 안쪽: 유황 얼룩
  if (dv < V.rim + 4) return mix(mix(0x4a3630, 0x6a4034, n), 0xc9b24a, sm(0.56, 0.7, n2) * sm(V.rim, 18, dv) * 0.8);
  // 모래: 남·서는 흰 모래, 용암 지대는 검은 모래
  const sandC = mix(mix(0xfff4d6, 0xf3e2b4, n), 0x3c3a3c, sm(0.25, 0.6, lz));
  if (y < 0.05) {
    let c = mix(mix(0xd9cfa0, 0x35343a, sm(0.25, 0.6, lz)), sandC, sm(-2.2, -0.6, y));
    // 물가의 젖은 모래 띠
    c = mix(c, mix(0xc4ac74, 0x262428, sm(0.25, 0.6, lz)), 0.6 * sm(-2.5, -1.4, y) * sm(0.05, -0.8, y));
    // 라군 바닥의 해초밭과 산호 얼룩, 바깥 얕은 바다의 암초 얼룩
    if (y < -2.2 && lagE(x, z) < 1) { c = mix(c, 0x3f9f8a, sm(0.55, 0.62, n2) * 0.85); c = mix(c, 0xf2a488, sm(0.4, 0.33, n2) * 0.6); }
    else if (y < -1.9 && y > -4.1) c = mix(c, 0x3f8f86, sm(0.58, 0.66, n2) * 0.6);
    return c;
  }
  const [dt, tt] = tubeL.at(x, z);
  const [dd] = roadL.at(x, z);
  // 화산 사면: 높을수록 붉은 화산재, 용암 지대는 현무암, 나머지는 풀
  const scoria = mix(mix(0x5a3a30, 0x7a4632, n), 0x3a3034, sm(0.4, 0.7, n2));
  const fo = forest(x, z), fl = fbm(x * 0.045 + 31, z * 0.045 + 17, 2);
  let grassC = mix(mix(0x86cc4c, 0x5fae3e, n), 0x3e9440, sm(0.42, 0.6, fo) * sm(6, 20, y));
  // 풀밭의 변화: 볕 드는 마른 풀밭, 깊은 숲 그늘, 노랑·분홍 꽃밭
  grassC = mix(grassC, 0xb4d058, sm(0.56, 0.7, n2) * sm(0.5, 0.36, fo) * 0.75);
  grassC = mix(grassC, 0x2c7a3c, sm(0.6, 0.72, fo) * sm(8, 24, y) * 0.65);
  grassC = mix(grassC, fl > 0.5 ? 0xe9cc4e : 0xdf7fae, sm(0.2, 0.27, Math.abs(fl - 0.5)) * sm(0.52, 0.4, fo) * sm(44, 30, y) * 0.6);
  let c = mix(grassC, mix(0x74a844, scoria, sm(46, 76, y)), sm(34, 62, y));
  // 화산 사면의 골: 식은 용암이 흘러내린 어두운 줄기와 밝은 화산재 능선, 정상부의 유황빛
  if (dv < 172 && y > 40) {
    const gu = 1 - Math.abs(Math.sin(Math.atan2(z - V.z, x - V.x) * 8 + fbm(x * 0.008 + 3, z * 0.008 + 7) * 7)), gk = sm(44, 70, y);
    c = mix(c, 0x2a2428, sm(0.6, 0.9, gu) * 0.5 * gk);
    c = mix(c, 0x9a6248, sm(0.34, 0.06, gu) * 0.34 * gk);
    c = mix(c, 0xa8985a, sm(102, 113, y) * sm(0.4, 0.62, n2) * 0.5);
  }
  c = mix(c, basalt, Math.max(sm(0.3, 0.7, lz) * sm(1.0, 2.5, y), sm(86, 104, y) * 0.6));
  if (dt < 30) c = mix(c, mix(0x38343a, 0x1c1a20, sm(13, 8, dt)), sm(30, 16, dt) * sm(0.0, 0.12, tubeK(tt) + 0.02));
  if (slope > 0.34) c = mix(c, mix(mix(0x6a6258, 0x4c4850, n2), basalt, Math.max(lz, sm(60, 90, y))), sm(0.34, 0.46, slope));
  // 모래밭의 물결 무늬
  if (y < 2.2) c = mix(mix(sandC, mix(0xe2c98e, 0x2e2c30, sm(0.25, 0.6, lz)), sm(0.25, 0.8, 0.5 + 0.5 * Math.sin(x * 0.52 + z * 0.3 + n * 12)) * 0.42), c, sm(0.9, 2.2, y) * (dd < 9 ? 0 : 1));
  if (dd < 9) c = mix(mix(0xe9d8a8, 0x4a4648, sm(0.3, 0.6, lz)), c, sm(4.5, 9, dd));
  return c;
}
