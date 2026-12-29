// 함대전 홀로그램 — 행성 무늬와 드론 참전 중의 홀로그램 안내
//  · planetTexture · ringTexture · ringGeo: 그림 파일 없이 캔버스에 그린 행성 무늬. 태양계 지도(fleetwarmap.js SolarView)와 전장의 배경 행성(fleetwarmap.js · maps/fwzones.js)이 쓴다
//  · HoloUI: 드론으로 참전했을 때의 작전 하달 · 통신 · 알림
//  · 깜빡임 없음: 주사선은 고정 무늬, 빛은 일정
import * as THREE from "../vendor/three.module.min.js";
import * as FW from "./fleetwarcore.js";
import * as FH from "./fleetform.js";

const V3 = THREE.Vector3, PI = Math.PI;

// ── 행성 무늬 (캔버스) ──
const hsh = (x, y, s) => { let n = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1274126177); n = Math.imul(n ^ (n >>> 13), 1103515245); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
function vnoise(x, y, per, s) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy), w = (i) => ((i % per) + per) % per;
  const a = hsh(w(xi), yi, s), b = hsh(w(xi + 1), yi, s), c = hsh(w(xi), yi + 1, s), d = hsh(w(xi + 1), yi + 1, s);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}
// 가로(경도)로 이어지는 무늬 잡음. u·v = 0~1
function fbm(u, v, per, s, oct = 4) { let a = 0, amp = 0.5, f = 1, n = 0; for (let o = 0; o < oct; o++) { a += amp * vnoise(u * per * f, v * per * 0.5 * f, per * f, s + o * 31); n += amp; amp *= 0.5; f *= 2; } return a / n; }
const hx = (h) => [(h >> 16) & 255, (h >> 8) & 255, h & 255];
const mix = (a, b, k) => { k = k < 0 ? 0 : k > 1 ? 1 : k; return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]; };
const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const wrapU = (d) => d - Math.round(d);
// 타원 얼룩: 가운데 1 → 가장자리 0 을 넘어 음수
const spot = (u, v, cu, cv, ru, rv) => 1 - Math.hypot(wrapU(u - cu) / ru, (v - cv) / rv);
const C = {
  me: [hx(0x4a4744), hx(0xb5aea4), hx(0xddd6ca)],
  ve: [hx(0xa9621a), hx(0xf2d283), hx(0xfff1c4)],
  ea: [hx(0x0c2f6e), hx(0x1f66b8), hx(0x3f8a3c), hx(0x9a8450), hx(0xffffff), hx(0x245c2e)],
  ma: [hx(0x8a3517), hx(0xd56d3c), hx(0x53261a), hx(0xf6f1ea)],
  sa: [hx(0xbfa167), hx(0xf0e2b6), hx(0x9d8c6c)],
  ne: [hx(0x15309a), hx(0x3d73ea), hx(0x9cc0ff), hx(0x0d1c66), hx(0xeef5ff)],
};
const JB = [[0, 0x7d6f62], [0.1, 0xa8937a], [0.19, 0xdccaa6], [0.27, 0xe3d2b0], [0.3, 0xa9683c], [0.4, 0xb9774a], [0.43, 0xe6d6b6], [0.5, 0xd9c193], [0.54, 0xe2d0ae], [0.57, 0x9c4f2e], [0.66, 0xb06a40], [0.69, 0xe0cfac], [0.76, 0xc09a70], [0.8, 0xdccaa8], [0.87, 0xa58e76], [1, 0x7a6c60]].map(([t, c]) => [t, hx(c)]);
let CRATERS = null;
const PAINT = [
  // Mercury: 회색 바탕 + 크레이터
  (u, v) => {
    if (!CRATERS) { CRATERS = []; for (let i = 0; i < 150 && CRATERS.length < 70; i++) {   // 서로 겹치지 않게 (겹친 고리는 작은 행성 둘이 붙은 것처럼 보인다)
      const u0 = hsh(i, 1, 5), v0 = 0.12 + hsh(i, 2, 5) * 0.76, r = 0.007 + hsh(i, 3, 5) ** 3 * 0.026, k = 2 * Math.cos((v0 - 0.5) * PI);
      if (CRATERS.every(([a, b, q]) => Math.hypot(wrapU(u0 - a) * k, v0 - b) > (r + q) * 1.5)) CRATERS.push([u0, v0, r]);
    } }
    let c = mix(C.me[0], C.me[1], sm(0.25, 0.75, fbm(u, v, 8, 11, 5)));
    const cl = Math.max(0.25, Math.cos((v - 0.5) * PI));
    for (const [cu, cv, r] of CRATERS) { const d = Math.hypot(wrapU(u - cu) * 2 * cl, v - cv) / r; if (d < 1) c = mix(c, C.me[0], 0.5 - 0.3 * d); else if (d < 1.25) c = mix(c, C.me[2], (1.25 - d) / 0.25 * 0.22); }
    return c;
  },
  // Venus: 주황빛 구름 띠가 소용돌이친다
  (u, v) => {
    const w = fbm(u, v, 6, 21, 4), lat = v + (w - 0.5) * 0.16 + 0.025 * Math.sin(u * PI * 6 + v * 9), b = 0.5 + 0.5 * Math.sin(lat * 30 + w * 4);
    return mix(mix(C.ve[0], C.ve[1], 0.2 + 0.6 * b + 0.25 * (fbm(u, v, 14, 23, 3) - 0.5)), C.ve[2], sm(0.58, 0.8, w) * 0.6);
  },
  // Earth: 바다 · 대륙 · 극지 얼음 · 구름
  (u, v) => {
    const n = fbm(u, v, 6, 31, 5), lat = Math.abs(v - 0.5) * 2, land = sm(0.52, 0.56, n + (0.5 - lat) * 0.06);
    let c = mix(C.ea[0], C.ea[1], sm(0.36, 0.53, n));
    c = mix(c, mix(mix(C.ea[5], C.ea[2], fbm(u, v, 16, 33, 3)), C.ea[3], sm(0.3, 0.7, fbm(u, v, 10, 35, 3)) * (1 - sm(0.1, 0.55, Math.abs(lat - 0.3)))), land);
    c = mix(c, C.ea[4], sm(0.85, 0.92, lat + (n - 0.5) * 0.25));
    const cl = fbm(u + 0.3 * fbm(u, v, 5, 37, 2), v, 12, 39, 4);
    return mix(c, C.ea[4], sm(0.57, 0.74, cl) * 0.85);
  },
  // Mars: 붉은 땅 · 어두운 지대 · 흰 극관
  (u, v) => {
    const n = fbm(u, v, 7, 41, 5), lat = Math.abs(v - 0.5) * 2;
    let c = mix(C.ma[0], C.ma[1], sm(0.25, 0.75, n));
    c = mix(c, C.ma[2], sm(0.55, 0.7, fbm(u, v, 5, 43, 4)) * 0.7 * (1 - sm(0.5, 0.8, lat)));
    return mix(c, C.ma[3], sm(0.74, 0.8, lat + (n - 0.5) * 0.12 + (v < 0.5 ? 0.03 : -0.03)));
  },
  // Jupiter: 줄무늬 + 대적점 (남반구, 화면 쪽 경도 0.25)
  (u, v) => {
    const t = fbm(u, v, 10, 51, 4), lat = Math.max(0, Math.min(0.999, v + (t - 0.5) * 0.04 + 0.006 * Math.sin(u * PI * 12 + v * 40)));
    let i = 0; while (JB[i + 1][0] < lat) i++;
    let c = mix(JB[i][1], JB[i + 1][1], sm(JB[i][0], JB[i + 1][0], lat));
    c = mix(c, [255, 250, 240], (fbm(u * 2 % 1, v, 20, 53, 3) - 0.5) * 0.3);
    const e = spot(u, v, 0.25, 0.64, 0.06, 0.06);
    if (e > -0.35) c = mix(mix(c, hx(0xf6ead6), sm(-0.35, 0, e) * 0.55), mix(hx(0xc4553a), hx(0xa83a22), 0.5 + 0.5 * Math.sin(e * 16 + t * 9)), sm(-0.1, 0.16, e) * 0.85);
    return c;
  },
  // Saturn: 옅은 금빛 띠 (고리는 따로)
  (u, v) => {
    const lat = v + (fbm(u, v, 8, 61, 3) - 0.5) * 0.02, b = 0.5 + 0.5 * Math.sin(lat * 30);
    return mix(mix(C.sa[0], C.sa[1], 0.25 + 0.6 * b), C.sa[2], sm(0.6, 1, Math.abs(v - 0.5) * 2) * 0.8);
  },
  // Neptune: 짙은 파랑 · 밝은 폭풍 띠 · 검은 점과 흰 구름
  (u, v) => {
    const n = fbm(u, v, 8, 71, 4), lat = v + (n - 0.5) * 0.04;
    let c = mix(C.ne[0], C.ne[1], 0.35 + 0.3 * Math.sin(lat * 18) + (n - 0.5) * 0.5);
    c = mix(c, C.ne[2], Math.max(0, 1 - Math.abs(lat - 0.36) / 0.045) * (0.45 + 0.5 * fbm(u, v, 20, 73, 3)));
    c = mix(c, C.ne[3], sm(0, 0.4, spot(u, v, 0.3, 0.6, 0.05, 0.055)) * 0.9);
    c = mix(c, C.ne[4], sm(0.2, 0.7, spot(u, v, 0.27, 0.675, 0.05, 0.012)) * 0.9);
    return mix(c, C.ne[4], sm(0.66, 0.8, fbm(u, v * 3, 16, 75, 3)) * Math.max(0, 1 - Math.abs(lat - 0.5) / 0.1) * 0.6);
  },
  // 달 (Earth 곁)
  (u, v) => mix(hx(0x55555a), hx(0xb9b9bd), sm(0.3, 0.7, fbm(u, v, 8, 81, 4))),
];
const CANV = {};
function planetCanvas(i, w) {
  const key = i + ":" + w; if (CANV[key]) return CANV[key];
  const h = w >> 1, cv = document.createElement("canvas"); cv.width = w; cv.height = h;
  const g = cv.getContext("2d"), im = g.createImageData(w, h), d = im.data, f = PAINT[i];
  for (let y = 0, o = 0; y < h; y++) for (let x = 0; x < w; x++, o += 4) { const c = f((x + 0.5) / w, (y + 0.5) / h); d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = 255; }
  g.putImageData(im, 0, 0);
  return (CANV[key] = cv);
}
// 행성 i (0 Mercury … 6 Neptune · 7 달)의 무늬. w = 가로 픽셀(세로는 절반). 쓰고 나면 dispose
export function planetTexture(i, w = 256) {
  const t = new THREE.CanvasTexture(planetCanvas(i, w)); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4;
  return t;
}
// Saturn 고리: 안쪽 → 바깥쪽 (C · B · 카시니 틈 · A · 엥케 틈)
export function ringTexture() {
  if (!CANV.ring) {
    const cv = (CANV.ring = document.createElement("canvas")); cv.width = 256; cv.height = 4;
    const g = cv.getContext("2d"), im = g.createImageData(256, 4), d = im.data;
    for (let x = 0; x < 256; x++) {
      const t = x / 255, n = 0.75 + 0.25 * hsh(x >> 1, 3, 9);
      let a = t < 0.02 ? 0 : t < 0.2 ? 0.28 : t < 0.6 ? 0.95 : t < 0.67 ? 0.05 : t < 0.9 ? 0.75 : t < 0.92 ? 0.1 : t < 0.985 ? 0.6 : 0;
      const c = mix(hx(0x9c8a6a), hx(0xf1e3bd), t < 0.2 ? 0.2 : t < 0.6 ? 0.9 * n : 0.6 * n);
      for (let y = 0; y < 4; y++) { const o = (y * 256 + x) * 4; d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = 255 * a * n; }
    }
    g.putImageData(im, 0, 0);
  }
  const t = new THREE.CanvasTexture(CANV.ring); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
// 고리 원반: uv.x = 안쪽 0 → 바깥쪽 1
export function ringGeo(r0, r1, seg = 72) {
  const g = new THREE.RingGeometry(r0, r1, seg, 1), P = g.attributes.position, U = g.attributes.uv;
  for (let i = 0; i < P.count; i++) U.setXY(i, (Math.hypot(P.getX(i), P.getY(i)) - r0) / (r1 - r0), 0.5);
  g.rotateX(-PI / 2);
  return g;
}

// ══════════════════════════════════════════════════════════════════════════
//  HoloUI — 구역 전투 안의 홀로그램 브리핑 (드론 시점 HUD 위에 그린다, fleetwarmode 가 쓴다)
//  · 작전 하달: 청록 반투명 패널이 주사선과 함께 부드럽게 펼쳐지고(0.5초), 돌아가는 와이어프레임(표적함) + 레이더 점 + 한두 줄 글을 보여 준 뒤
//    몇 초 뒤 HUD 구석의 작은 목표 아이콘(단계 · 목표 · 진행/시간 막대)으로 줄어든다. 깜빡임 · 흔들림 없음 (모든 변화는 부드러운 보간)
//  · 점수 도달(25/50/75/100%): 호 게이지가 차올랐다 서서히 사라지는 배지. 증원 · 표적 노출 · 단계 완료: 같은 양식의 작은 알림
//  · 주포 지원: 표적 지정 → 충전 → 발사 게이지 (아래 가운데)
//  · 패널은 보일 때만 돌린다 (줄어든 아이콘은 정지한 작은 모형)
// ══════════════════════════════════════════════════════════════════════════
const sstep = (u) => { u = u < 0 ? 0 : u > 1 ? 1 : u; return u * u * (3 - 2 * u); };
const clampH = (v, a, b) => (v < a ? a : v > b ? b : v);
// 와이어프레임 모형: 함급마다 단면(z 위치, 반폭, 반높이)을 이은 선 + 함교 · 엔진
const WPROF = {
  flag: { L: 1, st: [[-1, 0.2, 0.1], [-0.6, 0.34, 0.16], [0, 0.4, 0.2], [0.5, 0.3, 0.14], [1, 0.05, 0.04]], tw: [0.15, 0.22, 0.2], en: 3, wing: 0.3 },
  bat: { L: 1, st: [[-1, 0.24, 0.12], [-0.4, 0.4, 0.2], [0.1, 0.44, 0.22], [0.6, 0.28, 0.12], [1, 0.04, 0.03]], tw: [0.1, 0.2, 0.22], en: 4, wing: 0.15 },
  cru: { L: 1, st: [[-1, 0.14, 0.08], [-0.3, 0.22, 0.12], [0.3, 0.2, 0.1], [1, 0.03, 0.03]], tw: [0.0, 0.14, 0.16], en: 2, wing: 0.1 },
  des: { L: 1, st: [[-1, 0.1, 0.06], [-0.2, 0.15, 0.08], [0.4, 0.1, 0.05], [1, 0.02, 0.02]], tw: [0.1, 0.08, 0.1], en: 2, wing: 0 },
  car: { L: 1, st: [[-1, 0.36, 0.08], [-0.4, 0.5, 0.1], [0.4, 0.5, 0.1], [1, 0.22, 0.05]], tw: [0.3, 0.16, 0.2], en: 4, wing: 0 },
  sta: { L: 1, st: [[-1, 0.5, 0.3], [-0.3, 0.7, 0.4], [0.3, 0.7, 0.4], [1, 0.5, 0.3]], tw: [0, 0.3, 0.3], en: 0, wing: 0, ring: 1 },
};
const WCACHE = {};
function wireModel(k) {
  if (WCACHE[k]) return WCACHE[k];
  const P = WPROF[k] || WPROF.cru, V = [], E = [], N = 6, rings = [];
  for (const [z, w, h] of P.st) { const r = []; for (let i = 0; i < N; i++) { const a = (i / N) * PI * 2 + PI / N; r.push(V.length); V.push([Math.cos(a) * w, Math.sin(a) * h * 1.2, z]); } rings.push(r); }
  rings.forEach((r, i) => { for (let j = 0; j < N; j++) { E.push([r[j], r[(j + 1) % N]]); if (i) E.push([rings[i - 1][j], r[j]]); } });
  const [tz, tw, th] = P.tw; if (th) { const b = V.length, y0 = 0.18; for (const [dx, dz, dy] of [[-1, -1, 0], [1, -1, 0], [1, 1, 0], [-1, 1, 0], [-0.7, -0.7, 1], [0.7, -0.7, 1], [0.7, 0.7, 1], [-0.7, 0.7, 1]]) V.push([dx * tw * 0.5, y0 + dy * th, tz + dz * tw * 0.6]); for (let i = 0; i < 4; i++) { E.push([b + i, b + (i + 1) % 4]); E.push([b + 4 + i, b + 4 + (i + 1) % 4]); E.push([b + i, b + 4 + i]); } }
  for (let i = 0; i < P.en; i++) { const x = (i - (P.en - 1) / 2) * 0.16, b = V.length; V.push([x, 0, -1], [x, 0, -1.18]); E.push([b, b + 1]); }
  if (P.wing) { const b = V.length; V.push([-P.wing - 0.4, 0, -0.5], [P.wing + 0.4, 0, -0.5], [0, 0, 0.1]); E.push([b, b + 2], [b + 1, b + 2], [b, b + 1]); }
  if (P.ring) { const b = V.length, n = 24; for (let i = 0; i < n; i++) { const a = (i / n) * PI * 2; V.push([Math.cos(a) * 1.1, 0, Math.sin(a) * 1.1]); E.push([b + i, b + (i + 1) % n]); } }
  return (WCACHE[k] = { V, E });
}
// 홀로그램 목표 지시: 글자 대신 와이어 모형 위의 해당 부위 강조 (모형 좌표)
export function wireMarks(k, pk) {
  const P = WPROF[k] || WPROF.cru, o = [];
  if (pk === "eng") for (let i = 0; i < P.en; i++) o.push([(i - (P.en - 1) / 2) * 0.16, 0, -1.1, 0.1]);
  else if (pk === "gen") o.push([0, 0.34, -0.25, 0.14]);
  else if (pk === "tur") for (const z of [0.5, 0.15, -0.2]) for (const x of [-1, 1]) o.push([x * 0.1, 0.22, z, 0.08]);
  else if (pk === "brg") o.push([0, 0.36, P.tw[0] - 0.1, 0.14]);
  return o;
}
export function drawWire(g, model, cx, cy, size, yaw, pit, color, alpha, lw = 1.2, marks) {
  const m = model, cs = Math.cos(yaw), sn = Math.sin(yaw), cp = Math.cos(pit), sp = Math.sin(pit), pts = [];
  for (const [x, y, z] of m.V) { const X = x * cs + z * sn, Z = -x * sn + z * cs, Y = y * cp - Z * sp, Z2 = y * sp + Z * cp, k = 1 / (1 + Z2 * 0.18); pts.push([cx + X * size * k, cy - Y * size * k]); }
  g.save(); g.strokeStyle = color; g.globalAlpha *= alpha; g.lineWidth = lw; g.lineCap = "round"; g.beginPath();
  for (const [a, b] of m.E) { g.moveTo(pts[a][0], pts[a][1]); g.lineTo(pts[b][0], pts[b][1]); }
  g.stroke();
  if (marks && marks.length) {   // 부위 강조: 고리 + 점 (깜빡임 없이 은은하게 밝아진 채 유지)
    g.strokeStyle = "#ffd070"; g.fillStyle = "rgba(255,208,112,0.35)"; g.globalAlpha = Math.min(1, alpha * 1.1);
    for (const [x, y, z, r] of marks) { const X = x * cs + z * sn, Z = -x * sn + z * cs, Y = y * cp - Z * sp, Z2 = y * sp + Z * cp, k = 1 / (1 + Z2 * 0.18), px = cx + X * size * k, py = cy - Y * size * k, rr = Math.max(2.5, r * size * k); g.beginPath(); g.arc(px, py, rr, 0, PI * 2); g.fill(); g.stroke(); }
  }
  g.restore();
}
const KNAME = { des: "구축함", cru: "순양함", bat: "전함", car: "항모", flag: "기함", sta: "요새" }, josa = (n) => ((n.charCodeAt(n.length - 1) - 0xac00) % 28 ? "을" : "를");
const HCOL = "#7fe8ff", HWARN = "#ffb070", HRED = "#ff8a78";
export class HoloUI {
  constructor() { this.reset(); }
  reset() { this.pan = null; this.q = []; this.tk = null; this.tq = []; this.icon = null; this.notes = []; this.badge = null; this.t = 0; this.tg = null; }
  // 격침: 가운데 위에 배 모양이 두 동강 나며 이름이 뜬다. 내가 잡은 배는 크게, 아군이 잡은 배는 한 줄로
  kill(e) {
    const n = KNAME[e.k] || "함선"; if (e.side === 1 && e.my) { this.kq = this.kq || []; if (this.kq.length < 3) this.kq.push({ k: e.k, n, bp: e.bp, age: 0 }); return; }
    if (this.notes.length < 3) this.notes.push({ txt: e.side ? `아군이 ${n}${josa(n)} 격침` : `아군 ${n} 침몰`, sd: e.side ? 0 : 1, age: 0, dur: 2.4 });
  }
  // B.pev 의 사건 하나를 받는다. B: 전투(함선 정보 조회용)
  push(e, B) {
    if (e.t === "ph") {
      const tgS = e.ref >= 0 ? B.S[e.ref] : B.tg, k = tgS ? tgS.k : "cru";
      const P = { kind: "op", pk: e.k, title: e.op, line: e.ln, tl: e.tl, k, ref: e.ref >= 0 ? e.ref : B.tg ? B.tg.id : -1, i: e.i, N: e.N, age: 0, dur: e.i === 0 ? 7.5 : 6, shrink: 0 };
      this.icon = { title: e.op, line: e.ln, tl: e.tl, k, i: e.i, N: e.N, t0: B.t, shown: 0, ref: P.ref, prog: 0 };
      this.q.push(P); if (e.say) { const c = e.say[0] === "c", H = c ? FH.heroById(FW.whoC()) : null; this.tq = this.tq.filter((x) => x.kind !== "say"); this.tq.push({ kind: "say", h: H, title: c ? `${H.n} · 편대장` : `${FH.OPER.n} · ${FH.OPER.fl}`, line: e.say.slice(2), sd: 0, age: -0.8, dur: 6.2 }); }
    } else if (e.t === "boss") { this.tq = this.tq.filter((x) => x.kind !== "say"); this.tq.push({ kind: "say", h: null, title: `${e.re ? "다시 일어났다" : "함대 보스"} · ${e.n}`, line: e.l, sd: 1, age: 0, dur: 6 }); this.notes.length = Math.min(this.notes.length, 1); this.notes.push({ txt: e.re ? `${e.n}${josa(e.n) === "을" ? "이" : "가"} 다시 일어났다` : `함대 보스 ${e.n}`, sd: 1, age: 0, dur: 4, big: true });
    } else if (e.t === "alert") { if (this.notes.length < 4) this.notes.push({ txt: e.delay > 8 ? `${e.txt} · ${Math.round(e.delay)}초` : e.txt, sd: e.sd, age: 0, dur: 4, big: e.big }); }
    else if (e.t === "hero") { const H = FH.heroById(e.id); this.tq.push({ kind: "hero", h: H, title: e.sd ? "적 영웅 합류" : "아군 영웅 합류", line: H.n, sub: `${FH.FAC[H.fac].n} · ${H.fl}`, sk: H.sk.n, tip: H.sk.tip, sd: e.sd, k: e.k, age: 0, dur: 5.5, ref: -1, shrink: 0 }); }
    else if (e.t === "com") { if (!this.tk && !this.tq.length) this.tq.push({ kind: "say", h: e.id ? FH.heroById(e.id) : null, title: `${e.n} · ${e.fl}`, line: e.txt, sd: 0, age: 0, dur: 5.4 }); }
    else if (e.t === "arrive") this.notes.push({ txt: e.txt, sd: e.sd, age: 0, dur: 3.4, big: e.big || e.giant });
    else if (e.t === "note") this.notes.push({ txt: e.txt, sd: e.sd || 0, res: e.res, age: 0, dur: 3.2 });
    else if (e.t === "phdone") { if (this.icon) this.icon.done = e.ok ? 1 : -1; if (e.tl) this.notes.push({ txt: e.ok ? "작전 성공" : "시간 초과", sd: e.ok ? 0 : 1, age: 0, dur: 3.2, res: e.ok ? 1 : -1 }); }
    else if (e.t === "ms") this.badge = { v: e.v, age: 0, from: this.badge ? this.badge.to : (e.v - 25) / 100, to: e.v / 100 };
    else if (e.t === "cn") this.notes.push({ txt: e.st === "charge" ? "주포 충전 시작" : "주포 발사", sd: 0, age: 0, dur: 3 });
  }
  update(dt) {
    dt = Math.min(dt, 0.1); this.t += dt;
    if (!this.pan && this.q.length) { const n = this.q.shift(); this.pan = n; }
    const P = this.pan;
    if (P) { P.age += dt; if (P.age > P.dur + 0.7) { this.pan = null; if (P.kind === "op" && this.icon) this.icon.shown = 1; } }
    if (!this.tk && this.tq.length) this.tk = this.tq.shift(); if (this.tk && (this.tk.age += dt) > this.tk.dur + 0.7) this.tk = null;   // 통신은 목표와 따로 흐른다
    if (this.notes.length > 6) this.notes.splice(3, this.notes.length - 6); /* 가운데에는 한 가지씩: 격침 → 알림 둘까지 → 점수. 나머지는 차례를 기다린다 */ const kl = this.kq && this.kq.length, nb = this.notes.length; if (!kl) for (let i = Math.min(2, this.notes.length) - 1; i >= 0; i--) { this.notes[i].age += dt; if (this.notes[i].age > this.notes[i].dur) this.notes.splice(i, 1); }
    if (this.kq && this.kq.length) { const q = this.kq[0]; q.age += dt; if (q.age > (this.kq.length > 1 ? 1.5 : 2.8)) this.kq.shift(); }
    if (this.badge && !kl && !nb) { this.badge.age += dt; if (this.badge.age > 4.4) this.badge = null; }
  }
  _box(g, x, y, w, h, a, col, u) {
    g.save(); g.globalAlpha *= a; g.fillStyle = "rgba(10,60,84,0.34)"; g.fillRect(x, y, w, h);
    g.fillStyle = "rgba(127,232,255,0.07)"; for (let yy = y + 2 * u; yy < y + h; yy += 4 * u) g.fillRect(x, yy, w, 1);
    g.strokeStyle = col; g.lineWidth = 1.4 * u; const c = 9 * u;
    g.beginPath(); g.moveTo(x, y + c); g.lineTo(x, y); g.lineTo(x + c, y); g.moveTo(x + w - c, y); g.lineTo(x + w, y); g.lineTo(x + w, y + c); g.moveTo(x + w, y + h - c); g.lineTo(x + w, y + h); g.lineTo(x + w - c, y + h); g.moveTo(x + c, y + h); g.lineTo(x, y + h); g.lineTo(x, y + h - c); g.stroke();
    g.globalAlpha *= 0.4; g.strokeRect(x, y, w, h); g.restore();
  }
  // ctx: { B, dots: [{x, z, s, t}] (−1..1), arenaX, arenaZ }
  draw(h, B, ctx) {
    const g = h.g, u = h.u, L = h.L, col = HCOL;
    g.save();
    const P = this.pan;
    if (P && P.age >= 0) {
      const W0 = this._lw(h, 300 * u), H0 = 100 * u, X0 = L.l + 8 * u, Y0 = L.t + 6 * u;
      const ex = sstep(P.age / 0.5), sh = sstep((P.age - P.dur) / 0.7);
      let x = X0, y = Y0, w = W0, hh = H0 * ex, a = Math.min(1, P.age / 0.4) * 0.92;
      if (sh > 0) { const ic = this._iconRect(h), k = sh; x = X0 + (ic.x - X0) * k; y = Y0 + (ic.y - Y0) * k; w = W0 + (ic.w - W0) * k; hh = H0 + (ic.h - H0) * k; a = 0.92 * (1 - k * 0.6); }
      const tint = col;
      this._box(g, x, y, w, hh, a, tint, u);
      if (ex > 0.7 || sh > 0) {
        g.save(); g.beginPath(); g.rect(x, y, w, hh); g.clip(); g.globalAlpha *= a * (1 - sh);
        const ct = sstep((P.age - 0.3) / 0.4);
        g.globalAlpha *= ct;
        h.text(`작전 ${P.i + 1}/${P.N}`, x + 10 * u, y + 15 * u, { size: 10, color: tint, shadow: false, mono: true });
        h.text(P.title, x + 10 * u, y + 36 * u, { size: 17, color: "#eaffff", shadow: false });
        h.text(P.line, x + 10 * u, y + 57 * u, { size: 12, color: tint, shadow: false }); if (P.tl) h.text(`제한 ${Math.round(P.tl)}초`, x + 10 * u, y + 80 * u, { size: 11, color: HWARN, shadow: false, mono: true });
        // 와이어프레임 모형 (패널이 보이는 동안만 돈다)
        const wx = x + w - 46 * u, wy = y + 50 * u, sz = 36 * u;
        drawWire(g, wireModel(P.k), wx, wy, sz, this.t * 0.7, 0.42, tint, 0.9, 1.1 * u, wireMarks(P.k, P.pk));
        g.restore();
      }
      // 주사선: 펼쳐지는 동안 위에서 아래로 한 번 훑는다
      if (P.age < 0.7) { const sy = y + hh * sstep(P.age / 0.6); g.save(); g.globalAlpha *= 0.6 * (1 - P.age / 0.7); g.fillStyle = col; g.fillRect(x, sy, w, 1.5 * u); g.restore(); }
    }
    // 작은 목표 아이콘
    if (this.icon && !P) this._icon(h, B, u);
    this._talk(h, u, P ? 116 : this.icon && this.icon.tl ? 114 : 106);
    // 알림
    let ny = L.t + 8 * u + this._boss(h, B, u);
    const kl = this.kq && this.kq.length, fk = this._fork(h, B, u, ny + 34 * u); if (!kl && !fk) for (const n of this.notes.slice(0, 2)) {
      const k = sstep(n.age / 0.5) * sstep((n.dur - n.age) / 0.6), w = 250 * u, x = L.cx - w / 2, y = ny + 36 * u;
      g.save(); g.globalAlpha *= k * 0.95; this._box(g, x, y, w, 26 * u, 1, n.sd ? HRED : n.res ? (n.res > 0 ? "#9fffb0" : HWARN) : col, u);
      h.text(n.txt, L.cx, y + 14 * u, { size: n.big ? 15 : 13, color: n.sd ? "#ffd0c8" : "#eaffff", shadow: false, align: "center", base: "middle" }); g.restore(); ny += 32 * u;
    }
    if (kl && !fk) this._kill(h, this.kq[0], u, ny + 36 * u);
    if (this.badge && !kl && !fk && !this.notes.length) this._badge(h, u);
    if (B.cn) this._cannon(h, B, u);
    g.restore();
  }
  // 통신 · 영웅 합류: 목표판 바로 아래에 따로 뜬다. 목표판이 커지면 같이 내려간다
  _talk(h, u, top) {
    const P = this.tk, g = h.g; this.tkY = this.tkY === undefined ? top : this.tkY + (top - this.tkY) * 0.12; if (!P || P.age < 0) return;
    const hr = P.kind === "hero", w = this._lw(h, (hr ? 340 : 296) * u), x = h.L.l + 8 * u, y = h.L.t + this.tkY * u, tint = P.sd ? HRED : HCOL, a = sstep(P.age / 0.4) * (1 - sstep((P.age - P.dur) / 0.7)) * 0.92; if (a <= 0.01) return;
    if (!hr && !P.ls) { g.font = `600 ${12.5 * u}px sans-serif`; const mw = w - (P.h ? 72 : 18) * u; P.ls = []; let s = ""; for (const k of P.line.split(" ")) { const n = s ? s + " " + k : k; if (s && g.measureText(n).width > mw * 0.97) { P.ls.push(s); s = k; } else s = n; } P.ls.push(s); }
    const hh = (hr ? 92 : Math.max(P.h ? 62 : 0, 30 + Math.min(3, P.ls.length) * 17)) * u * sstep(P.age / 0.45); this._box(g, x, y, w, hh, a, tint, u);
    g.save(); g.beginPath(); g.rect(x, y, w, hh); g.clip(); g.globalAlpha *= a * sstep((P.age - 0.2) / 0.4);
    if (hr) {
      const fs = 76 * u; if (FH.drawFace(g, P.h, x + 8 * u, y + 8 * u, fs)) { g.strokeStyle = tint; g.lineWidth = u; g.strokeRect(x + 8 * u, y + 8 * u, fs, fs); }
      const tx = x + 94 * u; h.text(P.title, tx, y + 17 * u, { size: 11, color: tint, shadow: false }); h.text(P.line, tx, y + 37 * u, { size: 17, color: "#eaffff", shadow: false }); h.text(P.sub, tx, y + 53 * u, { size: 11, color: "#bfe9f5", shadow: false }); h.text(P.sk, tx, y + 69 * u, { size: 12, color: "#ffe08a", shadow: false }); h.text(P.tip, tx, y + 84 * u, { size: 10.5, color: "#d5eef6", shadow: false });
    } else {
      const face = P.h && FH.drawFace(g, P.h, x + 6 * u, y + 6 * u, 50 * u), tx = x + (P.h ? 64 : 10) * u; void face; h.text(P.title, tx, y + 17 * u, { size: 11, color: "#ffe2a8", shadow: false });
      P.ls.slice(0, 3).forEach((s, i) => h.text(s, tx, y + (34 + i * 17) * u, { size: 12.5, color: "#eaffff", shadow: false }));
    }
    g.restore();
  }
  // 갈림길: 카드 둘 가운데 하나를 누른다 (자판 1 · 2). 아래 줄이 남은 시간
  _fork(h, B, u, y) {
    const F = B.fork, g = h.g; this.fkR = null; if (!F || B.over) return false; const D = FW.FORK[F.k], a = sstep((B.t - F.t0) / 0.45) * sstep((F.end - B.t) / 0.5), w = Math.max(124, Math.min(168 * u, (h.L.r - h.L.l) * 0.23)), hh = 54 * u, gp = 8 * u, x0 = h.L.cx - w - gp / 2;
    g.save(); g.globalAlpha *= a; h.text(D.t(F), h.L.cx, y + 11 * u, { size: 14, color: "#ffe2a8", align: "center" }); const yy = y + 20 * u, R = [];
    [D.a, D.b].forEach((o, i) => { const x = x0 + i * (w + gp); R.push({ x, y: yy, w, h: hh }); this._box(g, x, yy, w, hh, 0.95, HCOL, u); h.text(h.L.touch ? o[0] : `${i + 1}  ${o[0]}`, x + w / 2, yy + 22 * u, { size: 16, color: "#eaffff", align: "center", shadow: false }); let s = 11; g.font = `600 ${s * u}px sans-serif`; const m = g.measureText(o[1]).width; if (m > w - 14 * u) s *= (w - 14 * u) / m; h.text(o[1], x + w / 2, yy + 41 * u, { size: s, color: "#bfe9f5", align: "center", shadow: false }); });
    g.fillStyle = "rgba(127,232,255,0.25)"; g.fillRect(x0, yy + hh + 5 * u, w * 2 + gp, 2.5 * u); g.fillStyle = "#ffe2a8"; g.fillRect(x0, yy + hh + 5 * u, (w * 2 + gp) * clampH((F.end - B.t) / FW.FORKT, 0, 1), 2.5 * u); g.restore(); this.fkR = R; return true;
  }
  // 적 주함: 이름 · 체력 · 지금 부리는 재주와 끊는 법. 반환 = 알림을 내려 놓을 높이
  _boss(h, B, u) {
    const bs = B.bs, s = bs && bs.id >= 0 ? B.S[bs.id] : null; if (!s || s.dead || s.warp > 0) return 0;
    const g = h.g, w = Math.min(280 * u, (h.L.r - h.L.l) * 0.34), x = h.L.cx - w / 2, y = h.L.t + 46 * u, wx = B.wx && B.wx.on ? B.wx : null, c = bs.cur || (wx && { t: wx.t, T: FW.WX[B.p].D }), G = bs.cur ? FW.GMK[bs.cur.k] : wx && FW.WX[B.p]; this.bK = this.bK === undefined ? bs.hp : this.bK + (bs.hp - this.bK) * 0.12; this.gK = (this.gK || 0) + ((G ? 1 : 0) - (this.gK || 0)) * 0.08;
    g.save(); g.globalAlpha *= 0.92; h.text(bs.name, h.L.cx, y - 6 * u, { size: 11, color: "#ffc4b4", align: "center" });
    g.fillStyle = "rgba(20,6,8,0.6)"; g.fillRect(x, y, w, 7 * u); g.fillStyle = "#e0523c"; g.fillRect(x, y, w * clampH(this.bK, 0, 1), 7 * u); g.fillStyle = "rgba(8,3,4,0.9)"; for (const q of [1 / 3, 2 / 3]) g.fillRect(x + w * q - u, y, 2 * u, 7 * u);
    for (let i = 0; i < (bs.life || 0); i++) { g.fillStyle = "#ff9a6a"; g.beginPath(); g.moveTo(x + w + 9 * u + i * 11 * u, y - 1 * u); g.lineTo(x + w + 13 * u + i * 11 * u, y + 3.5 * u); g.lineTo(x + w + 9 * u + i * 11 * u, y + 8 * u); g.lineTo(x + w + 5 * u + i * 11 * u, y + 3.5 * u); g.fill(); }   /* 남은 부활 */
    if (G) this.gL = `${G.n} · ${G.tip}`; if (this.gK > 0.03 && this.gL) { g.globalAlpha *= this.gK; h.text(this.gL, h.L.cx, y + 21 * u, { size: 12, color: "#ffe2a8", align: "center" }); if (c) { g.fillStyle = "rgba(255,226,168,0.75)"; g.fillRect(h.L.cx - w * 0.3 * (1 - c.t / c.T), y + 27 * u, w * 0.6 * (1 - c.t / c.T), 2 * u); } }
    g.restore(); return (this.gK > 0.03 ? 46 : 22) * u;
  }
  _kill(h, q, u, y) {
    const g = h.g, a = sstep(q.age / 0.3) * sstep((2.8 - q.age) / 0.7), w = 268 * u, hh = 58 * u, x = h.L.cx - w / 2, sp = sstep((q.age - 0.25) / 1.3), M = wireModel(q.k), cx = x + 52 * u, cy = y + hh / 2, sz = 26 * u;
    g.save(); g.globalAlpha *= a; this._box(g, x, y, w, hh, 0.95, "#ffd88a", u);
    for (const s of [-1, 1]) { g.save(); g.beginPath(); g.rect(s < 0 ? x : cx + sp * 9 * u, y, s < 0 ? cx - x - sp * 9 * u : w, hh); g.clip(); g.translate(s * sp * 9 * u, sp * 5 * u * (s < 0 ? 1 : -0.4)); g.translate(cx, cy); g.rotate(s * sp * 0.22); g.translate(-cx, -cy); drawWire(g, M, cx, cy, sz, PI / 2, 0.35, "#ff8a78", 1 - sp * 0.55, 1.3 * u); g.restore(); }
    h.text(`${q.n} 격침`, x + 104 * u, y + 24 * u, { size: 20, color: "#fff2d6", shadow: false }); h.text(`전투 포인트 +${Math.round(q.bp * 10) / 10}`, x + 104 * u, y + 44 * u, { size: 12, color: "#ffd88a", shadow: false }); g.restore();
  }
  _lw(h, w) { return Math.min(w, h.L.cx - h.L.l - 154 * h.u); }   // 왼쪽 상자는 가운데 체력 막대에 닿지 않게
  _iconRect(h) { const u = h.u; return { x: h.L.l + 8 * u, y: h.L.t + 6 * u, w: this._lw(h, Math.max(176, 226 * u)), h: 92 * u }; }
  _icon(h, B, u) {
    const I = this.icon, r = this._iconRect(h), g = h.g;
    const k = I.shown ? 1 : 0.7, PL = B.pl || []; g.save(); g.globalAlpha *= k;
    // 홀로그램 임무판: 위로 퍼지는 빛 받침 위에 지금 임무, 그 아래로 다음 임무들
    const gr = g.createLinearGradient(0, r.y + r.h, 0, r.y); gr.addColorStop(0, "rgba(127,232,255,0.2)"); gr.addColorStop(1, "rgba(127,232,255,0.02)"); g.fillStyle = gr; g.beginPath(); g.moveTo(r.x + 22 * u, r.y + r.h); g.lineTo(r.x + r.w - 22 * u, r.y + r.h); g.lineTo(r.x + r.w, r.y); g.lineTo(r.x, r.y); g.fill();
    this._box(g, r.x, r.y, r.w, r.h, 0.7, I.done < 0 ? HWARN : HCOL, u);
    drawWire(g, wireModel(I.k), r.x + 28 * u, r.y + 28 * u, 18 * u, this.t * 0.5, 0.42, HCOL, 0.85, 1.1 * u);
    h.text(I.title, r.x + 58 * u, r.y + 18 * u, { size: 14, color: "#eaffff", shadow: false });
    h.text(I.line, r.x + 58 * u, r.y + 33 * u, { size: 11, color: "#9fdcec", shadow: false });
    const prog = this.icProg = (this.icProg === undefined || this.icI !== I.i ? 0 : this.icProg) + ((PL[I.i] ? clampH(PL[I.i].v / Math.max(1, PL[I.i].n), 0, 1) : 0) - (this.icProg || 0)) * 0.1; this.icI = I.i;
    g.fillStyle = "rgba(127,232,255,0.18)"; g.fillRect(r.x + 58 * u, r.y + 41 * u, r.w - 70 * u, 4 * u); g.fillStyle = HCOL; g.fillRect(r.x + 58 * u, r.y + 41 * u, (r.w - 70 * u) * prog, 4 * u);
    for (let q = 0; q < I.N; q++) { g.fillStyle = q < I.i ? (PL[q] && PL[q].res === false ? HWARN : HCOL) : q === I.i ? "#eaffff" : "rgba(127,232,255,0.25)"; g.fillRect(r.x + 10 * u + q * 7 * u, r.y + 50 * u, 5 * u, 3 * u); }
    for (let q = 1; q < 3; q++) { const N = PL[I.i + q]; if (N) h.text(`${I.i + q + 1}. ${N.op || (this.pht && this.pht[N.k] ? this.pht[N.k][0] : "")}`, r.x + 12 * u, r.y + (52 + q * 15) * u, { size: 11, color: q === 1 ? "#a9d8e6" : "#7fa9b8", shadow: false }); }
    { const c = PL[I.i] && (PL[I.i].k === "grd" || PL[I.i].k === "esc") && B.S[B.esc]; if (c && !c.dead) { const k = clampH((c.hp + c.sh) / (c.hpM + c.shM), 0, 1); this.gdK = this.gdI === I.i ? this.gdK + (k - this.gdK) * 0.12 : k; this.gdI = I.i; g.fillStyle = "rgba(159,255,176,0.16)"; g.fillRect(r.x + 58 * u, r.y + 48 * u, r.w - 70 * u, 4 * u); g.fillStyle = k > 0.35 ? "#9fffb0" : HWARN; g.fillRect(r.x + 58 * u, r.y + 48 * u, (r.w - 70 * u) * this.gdK, 4 * u); } }   // 지키는 배의 체력
    if (this.bp >= 0) { h.text("포인트", r.x + r.w - 40 * u, r.y + 84 * u, { size: 10, color: "#d9c08a", align: "right", shadow: false }); h.text(`${Math.floor(this.bp)}`, r.x + r.w - 10 * u, r.y + 84 * u, { size: 15, color: "#ffd88a", align: "right", shadow: false, mono: true }); }
    if (I.tl && B.ph) {
      const left = clampH(1 - (B.t - B.pl[I.i].t0) / I.tl, 0, 1), sm = this.tlS === undefined || this.tlI !== I.i ? 1 : this.tlS; this.tlS = sm + (left - sm) * 0.15; this.tlI = I.i;
      const y = r.y + r.h + 4 * u, w = r.w; g.fillStyle = "rgba(255,176,112,0.16)"; g.fillRect(r.x, y, w, 4 * u); g.fillStyle = left > 0.3 ? HCOL : HWARN; g.fillRect(r.x, y, w * this.tlS, 4 * u);
      h.text(`${Math.ceil(left * I.tl)}`, r.x + w + 5 * u, y + 2 * u, { size: 10, color: left > 0.3 ? "#bfe9f5" : HWARN, shadow: false, mono: true, base: "middle" });
    }
    g.restore();
  }
  _radar(g, cx, cy, R, ctx, ref, u) {
    g.save(); g.strokeStyle = "rgba(127,232,255,0.5)"; g.lineWidth = u; g.beginPath(); g.arc(cx, cy, R, 0, PI * 2); g.stroke(); g.globalAlpha *= 0.5; g.beginPath(); g.arc(cx, cy, R * 0.5, 0, PI * 2); g.stroke(); g.globalAlpha *= 2;
    for (const d of ctx.dots || []) { const x = cx + d.x * R * 0.95, y = cy + d.z * R * 0.95; g.fillStyle = d.s ? HRED : HCOL; g.globalAlpha = d.id === ref ? 1 : 0.8; g.fillRect(x - 1.2 * u, y - 1.2 * u, 2.4 * u, 2.4 * u); if (d.id === ref) { g.strokeStyle = "#fff"; g.beginPath(); g.arc(x, y, 4.5 * u, 0, PI * 2); g.stroke(); } }
    g.restore();
  }
  _badge(h, u) {
    const b = this.badge, g = h.g, a = sstep(b.age / 0.6) * sstep((4.4 - b.age) / 1.2), v = b.from + (b.to - b.from) * sstep(b.age / 1.1), cx = h.L.cx, cy = h.L.t + 150 * u, R = 26 * u;
    g.save(); g.globalAlpha *= a * 0.95; g.fillStyle = "rgba(10,60,84,0.34)"; g.beginPath(); g.arc(cx, cy, R + 6 * u, 0, PI * 2); g.fill();
    g.strokeStyle = "rgba(127,232,255,0.22)"; g.lineWidth = 4 * u; g.beginPath(); g.arc(cx, cy, R, 0, PI * 2); g.stroke();
    g.strokeStyle = HCOL; g.lineCap = "round"; g.beginPath(); g.arc(cx, cy, R, -PI / 2, -PI / 2 + PI * 2 * v); g.stroke();
    h.text(`${Math.round(v * 100)}%`, cx, cy, { size: 14, color: "#eaffff", shadow: false, align: "center", base: "middle", mono: true });
    h.text("임무 점수", cx, cy + R + 14 * u, { size: 11, color: HCOL, shadow: false, align: "center", base: "middle" }); g.restore();
  }
  _cannon(h, B, u) {
    const mp = B.pl && B.pl[B.ph.i], mk = mp && mp.k === "mark" ? mp : null, c = B.cn; if (!mk && (!c || c.cred <= 0 && c.st === "idle" && c.cd <= 0)) return;
    const g = h.g, w = 190 * u, x = h.L.cx - w / 2, y = h.L.b - 70 * u;
    let lab, k, col = HCOL;
    if (mk) { lab = "포격 유도"; k = mk.m / mk.n; col = mk.on1 ? "#ffe08a" : HCOL; } else if (c.st === "charge") { lab = "주포 충전"; k = c.t / c.dur; } else if (c.st === "fire") { lab = "주포 발사"; k = 1 - c.t / c.dur; col = "#eaffff"; }
    else if (c.cd > 0) { lab = "재충전"; k = 1 - c.cd / 45; col = "#7a98a8"; } else if (c.lock) { lab = "주포 잠김"; k = 0; col = "#7a98a8"; }
    else if (c.mark > 0.05) { lab = "표적 지정"; k = c.mark / 2.2; } else { lab = `주포 지원 ×${c.cred}`; k = 1; }
    this.cK = this.cK === undefined ? k : this.cK + (k - this.cK) * 0.2;
    g.save(); this._box(g, x, y, w, 24 * u, 0.85, col, u);
    h.text(lab, x + 8 * u, y + 12 * u, { size: 11, color: "#eaffff", shadow: false, base: "middle" });
    g.fillStyle = "rgba(127,232,255,0.18)"; g.fillRect(x + 78 * u, y + 9 * u, w - 88 * u, 6 * u); g.fillStyle = col; g.fillRect(x + 78 * u, y + 9 * u, (w - 88 * u) * clampH(this.cK, 0, 1), 6 * u); g.restore();
  }
}
