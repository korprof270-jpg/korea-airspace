// 네온 시티 반실사 건물 외형(시범 · '높음' 품질 전용, world.real 일 때만 city.js 가 부른다)
//  · 상자 빌딩의 '보이는 모양'만 실제 건축 형태로 바꾼다. 충돌 상자는 예전 그대로(같은 자리·같은 크기) — 배치·출발점·비행 통로 불변
//  · 외피(창 셰이더 유리면)는 충돌면보다 조금 안쪽, 핀·기둥·층 슬래브·발코니·처마는 충돌면까지(밖으로는 0.3m 이하)
//  · 유형: 커튼월 타워(세로 핀·층간 띠·모서리 홈·후퇴층) / 격자 사무동(드러난 기둥·보) / 석조 중층(벽기둥·창틀·창턱) /
//          판상 아파트(층마다 발코니·유리 난간·세대 칸막이) / 원경(층 띠만 있는 간단형)
//  · 1층: 기둥 사이로 들어간 상점 유리(일부만 불 켜짐, 밝기 고정)·간판 띠·차양/캐노피. 꼭대기: 처마·난간
//  · 모든 부품은 기존 재질 덩어리(외벽·금속·도장·콘크리트·발광·유리)에 합쳐진다 → 그리기 호출이 늘지 않는다
//  · 맵 난수(w.rand)를 쓰지 않는다(건물 위치로 씨앗을 정한 난수) → 다른 구역의 모양·배치가 바뀌지 않는다
//  · 깜박임 없음: 시간에 따라 변하는 값이 없다
import * as THREE from "../../vendor/three.module.min.js";

// 경주 코스·피사체 경로가 낮게 지나는 곳인지 (city-detail.js flightLines 와 같은 식 — 코스·경로가 없는 맵도 받는다. 이 모듈이 도시 모듈에 기대지 않게 따로 둔다)
function flightLines(def) {
  const segs = [];
  const add = (pts, loop) => { for (let i = 0; i < pts.length - (loop ? 0 : 1); i++) segs.push([pts[i], pts[(i + 1) % pts.length]]); };
  for (const t of def.tracks || []) { const pts = t.gates.map((g) => g.p); if (t.start) pts.unshift(t.start.pos); add(pts, t.loop !== false); }
  for (const t of def.tracking || []) if (t.type === "drone" && t.path) add(t.path, t.closed !== false);
  return (x, z, m, yMax = 14) => segs.some(([a, b]) => {
    if (Math.min(a[1], b[1]) > yMax) return false;
    const dx = b[0] - a[0], dz = b[2] - a[2], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[2]) * dz) / Math.max(1e-6, dx * dx + dz * dz)));
    return Math.hypot(x - a[0] - dx * t, z - a[2] - dz * t) < m;
  });
}

const _p = new THREE.Vector3(), _s = new THREE.Vector3(), _q = new THREE.Vector3();
const FL = 3.6, CELL = 3, TILE = 24;
let FLB = FL;   // 지금 만드는 빌딩의 층 기준선: 지상(y=0)은 FL, 경사지·옥상 위에 선 건물은 그 바닥 높이 + FL (창 줄·층간 띠가 바닥과 어긋나지 않게)          // 층 기준선(1층 상가 높이)·창 칸(3m)·외벽 UV 배율(칸 = uv × 8)
const near0 = (a, b, e = 0.02) => Math.abs(a - b) < e;
const mul = (c, k) => { const o = new THREE.Color(c).multiplyScalar(k); return o.getHex(); };
const mix = (a, b, t) => new THREE.Color(a).lerp(new THREE.Color(b), t).getHex();

// 위치로 씨앗을 정한 난수 (같은 빌딩의 층별 상자는 x·z 가 같아 같은 성격을 고른다)
function hrand(x, z, salt = 0) {
  let s = (Math.imul(Math.round(x * 10) | 0, 73856093) ^ Math.imul(Math.round(z * 10) | 0, 19349663) ^ Math.imul(salt + 1, 83492791)) >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ── 빌드 중 외벽 상자 가로채기 ──
// '불 켜진 외벽' 재질의 회전 없는 상자는 충돌체만 그대로 넣고(예전과 같은 인자) 모양은 나중에 cityArch 가 짓는다.
// 1층을 덮던 낮은 콘크리트 받침(높이 3.6)과 상가 유리 발광판은 새 상가층이 대신하므로 그리지 않는다(난수 호출은 그대로 일어난다)
// any: 낮 외벽("std:facade" — world.building 의 낮 재질)도 함께 받는다 (모든 맵 공용 — world.js)
export function archRecord(w, K, any = false) {
  const box = w.box, L = (K.arch = []);
  if (!any) w.arch = true;
  const groundAt = (x, z) => L.find((b) => b.y === 0 && near0(b.x, x) && near0(b.z, z));
  w.box = function (x, y, z, sx, sy, sz, c, o = {}) {
    if (any && this.arch) return box.apply(this, arguments);   // 맵이 직접 맡는다(네온 시티)
    if ((o.mat === "lit:facadelit" || (any && o.mat === "std:facade")) && !o.ry && !o.rx && !o.rz && sx >= 4 && sy >= 4 && sz >= 4) {
      L.push({ x, y, z, sx, sy, sz, c });
      if (o.col === false) return null;
      return this.col.addBox(_p.set(x, y + sy / 2, z), _s.set(sx / 2, sy / 2, sz / 2), null, o.tag);
    }
    if (o.col === false && !o.ry) {
      // 저층 받침: 빌딩과 중심이 같은 높이 3.6 콘크리트 띠
      if (o.mat === "std:concrete" && y === 0 && near0(sy, 3.6) && groundAt(x, z)) return null;
      // 상가 유리 발광판(높이 2.5, 두께 0.12, 벽면에서 0.32 앞)
      if (o.mat === "glow" && near0(y, 0.5) && near0(sy, 2.5) && (near0(sx, 0.12) || near0(sz, 0.12))) {
        for (let i = L.length - 1; i >= Math.max(0, L.length - 4); i--) {
          const b = L[i];
          if (b.y !== 0) continue;
          if ((near0(Math.abs(x - b.x), b.sx / 2 + 0.32) && Math.abs(z - b.z) < b.sz / 2) || (near0(Math.abs(z - b.z), b.sz / 2 + 0.32) && Math.abs(x - b.x) < b.sx / 2)) return null;
        }
      }
    }
    return box.apply(this, arguments);
  };
  return () => { w.box = box; };
}

// ── 면 좌표계: s = 면을 밖에서 볼 때 왼쪽 끝에서 오른쪽으로, d = 충돌면에서 바깥(+)/안쪽(-) ──
function faceList(b) {
  const hx = b.sx / 2, hz = b.sz / 2, x = b.x, z = b.z;
  return [
    { ox: x - hx, oz: z + hz, tx: 1, tz: 0, nx: 0, nz: 1, W: b.sx, D: b.sz, ry: 0 },
    { ox: x + hx, oz: z + hz, tx: 0, tz: -1, nx: 1, nz: 0, W: b.sz, D: b.sx, ry: 90 },
    { ox: x + hx, oz: z - hz, tx: -1, tz: 0, nx: 0, nz: -1, W: b.sx, D: b.sz, ry: 180 },
    { ox: x - hx, oz: z - hz, tx: 0, tz: 1, nx: -1, nz: 0, W: b.sz, D: b.sx, ry: -90 },
  ];
}
const LX = (F, s, d) => F.ox + F.tx * s + F.nx * d, LZ = (F, s, d) => F.oz + F.tz * s + F.nz * d;

// 외벽(창 셰이더) 사각면 모음: 빌딩 하나마다 지오메트리 하나로 외벽 덩어리에 넣는다
class Skin {
  constructor() { this.P = []; this.N = []; this.U = []; this.I = []; }
  // 수평 두 점 a→b (밖에서 볼 때 왼쪽→오른쪽), 높이 y0..y1, u0..u1 (m 단위 칸 위치)
  quad(ax, az, bx, bz, y0, y1, u0, u1) {
    if (y1 - y0 < 0.05) return;
    const l = Math.hypot(bx - ax, bz - az); if (l < 0.05) return;
    const tx = (bx - ax) / l, tz = (bz - az) / l, nx = -tz, nz = tx, i = this.P.length / 3;
    this.P.push(ax, y0, az, bx, y0, bz, bx, y1, bz, ax, y1, az);
    for (let k = 0; k < 4; k++) this.N.push(nx, 0, nz);
    const v0 = (y0 - FLB) / TILE, v1 = (y1 - FLB) / TILE;
    this.U.push(u0 / TILE, v0, u1 / TILE, v0, u1 / TILE, v1, u0 / TILE, v1);
    this.I.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  lquad(F, s0, s1, y0, y1, d, sg) { this.quad(LX(F, s0, d), LZ(F, s0, d), LX(F, s1, d), LZ(F, s1, d), y0, y1, s0 - sg, s1 - sg); }
  flush(w, color) {
    if (!this.I.length) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.P, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.N, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(this.U, 2));
    g.setIndex(this.I);
    w._add("lit:facadelit", g, new THREE.Matrix4(), color, null, null);
    g.dispose();
  }
}

// 부품 상자 모음: (재질·색·그림자) 별로 한 지오메트리. 보이지 않는 면(벽에 붙은 뒷면 등)은 만들지 않는다
class Parts {
  constructor() { this.g = new Map(); }
  box(mat, color, tile, shadow, x0, x1, y0, y1, z0, z1, m) {
    const key = mat + "|" + color + "|" + tile + "|" + (shadow ? 1 : 0);
    let e = this.g.get(key);
    if (!e) this.g.set(key, (e = { mat, color, tile, shadow, P: [], N: [], U: [], I: [] }));
    const t = tile || 1;
    const q = (ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz, nx, ny, nz, u0, v0, u1, v1) => {
      const i = e.P.length / 3;
      e.P.push(ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz);
      for (let k = 0; k < 4; k++) e.N.push(nx, ny, nz);
      e.U.push(u0 / t, v0 / t, u1 / t, v0 / t, u1 / t, v1 / t, u0 / t, v1 / t);
      e.I.push(i, i + 1, i + 2, i, i + 2, i + 3);
    };
    if (m & 1) q(x1, y0, z1, x1, y0, z0, x1, y1, z0, x1, y1, z1, 1, 0, 0, -z1, y0, -z0, y1);
    if (m & 2) q(x0, y0, z0, x0, y0, z1, x0, y1, z1, x0, y1, z0, -1, 0, 0, z0, y0, z1, y1);
    if (m & 16) q(x0, y0, z1, x1, y0, z1, x1, y1, z1, x0, y1, z1, 0, 0, 1, x0, y0, x1, y1);
    if (m & 32) q(x1, y0, z0, x0, y0, z0, x0, y1, z0, x1, y1, z0, 0, 0, -1, -x1, y0, -x0, y1);
    if (m & 4) q(x0, y1, z1, x1, y1, z1, x1, y1, z0, x0, y1, z0, 0, 1, 0, x0, -z1, x1, -z0);
    if (m & 8) q(x0, y0, z0, x1, y0, z0, x1, y0, z1, x0, y0, z1, 0, -1, 0, x0, z0, x1, z1);
  }
  flush(w) {
    const sr = w.shadowR;
    for (const e of this.g.values()) {
      if (!e.I.length) continue;
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(e.P, 3));
      g.setAttribute("normal", new THREE.Float32BufferAttribute(e.N, 3));
      g.setAttribute("uv", new THREE.Float32BufferAttribute(e.U, 2));
      g.setIndex(e.I);
      if (!e.shadow) w.shadowR = 0;
      w._add(e.mat, g, new THREE.Matrix4(), e.color, null, null);
      w.shadowR = sr;
      g.dispose();
    }
    this.g.clear();
  }
}

// 색
const FIN = 0x1f242c, SPAN = 0x151a22, STONE = 0x8c867c, DARK = 0x1c1f26, LEDGE = 0x5a5f69;
const AWN = [0x7a2a2e, 0x285a3c, 0x24385e, 0x8a6a2a, 0x3c3c48, 0x6a2a5a];
const SHOP = [0xffd9a0, 0xffd9a0, 0xffe6c4, 0xcfe4ff, 0xffc890, 0xffb0d8, 0xa8f0ff];

// opt.store: 1층 상가(기본 켬 — 도시 밖 맵은 끈다) · opt.far: 이보다 먼 건물은 간단형
export function cityArch(w, K, def, opt = {}) {
  const L = K.arch || [];
  if (!L.length) return;
  const STORE = opt.store !== false, FAR = opt.far ?? 335;
  const near = flightLines(def);
  const towers = K.towers || [], apts = K.apts || [];
  const box = (x, y, z, sx, sy, sz, c, mat, o) => w.box(x, y, z, sx, sy, sz, c, Object.assign({ col: false, ao: false, mat }, o));
  // 면 좌표 상자 (s0..s1, y0..y1, d0..d1). o.f: 그릴 면 — F 앞, B 뒤, L·R 좌우 끝, T 위, D 아래 (기본: 뒤 빼고 전부)
  const lbox = (F, s0, s1, y0, y1, d0, d1, c, mat = "std", o) => {
    if (s1 - s0 < 0.02 || y1 - y0 < 0.02) return;
    const xa = LX(F, s0, d0), xb = LX(F, s1, d1), za = LZ(F, s0, d0), zb = LZ(F, s1, d1), f = (o && o.f) || "FLRTD";
    let m = 0;
    const bit = (vx, vz) => (vx > 0.5 ? 1 : vx < -0.5 ? 2 : vz > 0.5 ? 16 : 32);
    if (f.includes("F")) m |= bit(F.nx, F.nz);
    if (f.includes("B")) m |= bit(-F.nx, -F.nz);
    if (f.includes("R")) m |= bit(F.tx, F.tz);
    if (f.includes("L")) m |= bit(-F.tx, -F.tz);
    if (f.includes("T")) m |= 4;
    if (f.includes("D")) m |= 8;
    parts.box(mat, c, (o && o.tile) || 0, !fineOn, Math.min(xa, xb), Math.max(xa, xb), y0, y1, Math.min(za, zb), Math.max(za, zb), m);
  };
  let fineOn = false, parts = null;
  const fine = (on) => { fineOn = on; };   // 잔 부품은 그림자 전용 덩어리에 넣지 않는다(그림자 패스 비용)
  const over = (a, b) => Math.abs(a.x - b.x) < (a.sx + b.sx) / 2 - 0.5 && Math.abs(a.z - b.z) < (a.sz + b.sz) / 2 - 0.5;
  const _b = new THREE.Vector3();

  for (const b of L) {
    const top = b.y + b.sy, ground = b.y === 0;
    FLB = ground ? FL : FL + b.y;
    const above = L.some((o) => o !== b && Math.abs(o.y - top) < 1 && over(o, b));
    const below = !ground && L.some((o) => o !== b && Math.abs(o.y + o.sy - b.y) < 1 && over(o, b));
    const isT = towers.find((t) => near0(t.x, b.x) && near0(t.z, b.z) && near0(t.y0, b.y) && near0(t.wd, b.sx) && near0(t.dp, b.sz));
    const isA = ground && apts.find((a) => near0(a.x, b.x) && near0(a.z, b.z) && near0(a.wd, b.sx) && near0(a.dp, b.sz));
    const R = hrand(b.x, b.z), far = Math.max(Math.abs(b.x), Math.abs(b.z)) > FAR;
    const col = new THREE.Color(b.c), cool = col.b > col.r + 0.02, small = Math.min(b.sx, b.sz) < 8;
    // 유형 고르기
    let kind;
    if (isA) kind = "apt";
    else if (far) kind = "lite";
    else if (small) kind = "grid";
    else if (cool) kind = R() < 0.62 ? "curtain" : "grid";
    else kind = R() < 0.25 ? "grid" : "masonry";
    const r2 = R(), r3 = R(), r4 = R(), r5 = R();
    const F4 = faceList(b);
    // 면마다 앞이 트였는지(옆 건물과 맞붙은 면은 잔 부품 생략)
    for (const F of F4) {
      const ym = Math.min(top - 1, b.y + Math.min(b.sy * 0.5, 6));
      F.open = !w.col.blocked(_b.set(LX(F, F.W / 2, 1.6), ym, LZ(F, F.W / 2, 1.6)), 1.0);
    }
    const sk = new Skin();
    parts = new Parts();
    const fc = mix(b.c, 0xffffff, 0.18);                     // 밝은 틀 색(석조·격자)
    const inset = { curtain: 0.55, grid: 0.5, masonry: 0.28, apt: 0, lite: 0.12 }[kind];
    // 1층 상가(지상, 아파트·원경 제외)
    const store = STORE && ground && kind !== "apt" && kind !== "lite" && b.sy > 6;
    // 저층 포디엄(큰 타워): 3층까지 석조, 그 위 타워 외피
    const podium = ground && (kind === "curtain" || kind === "grid") && b.sy >= 30 && Math.min(b.sx, b.sz) >= 18 && !above ? FL + 6 : 0;
    // 모서리 홈: 상가·포디엄 위 구간의 네 모서리를 1.5~2.1m 들인다
    const nP = { curtain: [18, 0.6], grid: [18, 0.4], masonry: [16, 0.3] }[kind];
    const notch = nP && Math.min(b.sx, b.sz) >= nP[0] && b.sy >= 15 && r2 < nP[1] ? 1.5 + ((r2 * 1000) % 1) * 0.6 : 0;
    // 후퇴층: 높은 커튼월·격자동(홈 없는 것)의 위쪽 1/4~1/3
    let step = 0;
    if ((kind === "curtain" || kind === "grid") && !notch && b.sy >= 40 && Math.min(b.sx, b.sz) >= 20 && r3 < 0.7) step = FLB + CELL * Math.round((b.y + b.sy * (0.62 + r3 * 0.15) - FLB) / CELL);
    // 구간 목록: [y0, y1, 유형, 안쪽 깊이, 모서리 홈]
    const secs = [];
    let y = b.y;
    if (store) { secs.push([0, FL, "store", 0.7, 0]); y = FL; }
    if (podium) { secs.push([y, podium, "stone", 0.3, 0]); y = podium; }
    // 왕관층: 높은 빌딩 맨 위 한 층을 더 들여 테라스와 난간을 둔다
    const crown = !step && !above && kind !== "apt" && kind !== "lite" && b.sy >= 28 && r4 < 0.6 ? FLB + CELL * Math.floor((top - 3.4 - FLB) / CELL) : 0;
    if (step && step > y + 6 && step < top - 6) { secs.push([y, step, kind, inset, notch]); secs.push([step, top, kind, inset + 1.6, notch]); }
    else if (crown && crown > y + 6) { secs.push([y, crown, kind, inset, notch]); secs.push([crown, top, kind, inset + 1.2, notch]); }
    else secs.push([y, top, kind, inset, notch]);
    const finC = mix(b.c, 0x8a94a4, 0.45), spanC = mul(b.c, 0.5);

    for (let si = 0; si < secs.length; si++) {
      const [y0, y1, k, ins, nt] = secs[si];
      const lines = [];
      for (let j = Math.ceil((y0 + 0.25 - FLB) / CELL); FLB + j * CELL < y1 - 0.25; j++) if (FLB + j * CELL > b.y + 2) lines.push(FLB + j * CELL);
      for (const F of F4) {
        const longF = F.W >= F.D;
        const kk = k === "apt" ? (longF ? "apt" : "aptend") : k;
        const ii = kk === "apt" ? 1.1 : kk === "aptend" ? 0.15 : ins;
        const sA = nt, sB = F.W - nt, Wp = sB - sA;
        const nc = Math.max(0, Math.floor(Wp / CELL)), sg = sA + (Wp - nc * CELL) / 2, sE = sg + nc * CELL;
        const det = F.open;
        if (kk === "store") { storefront(F, y0, y1, sA, sB, sg, nc, det); continue; }
        // 외피
        sk.lquad(F, sA, sB, y0, y1, -ii, sg);
        // 모서리 홈의 꺾인 벽 (홈 깊이 nt, 외피 깊이 ii) — 칸 가운데만 보이게 u 를 맞춘다
        if (nt > ii + 0.1) {
          const wv = nt - ii, u0 = 1.5 - wv / 2;
          sk.quad(LX(F, sB, -ii), LZ(F, sB, -ii), LX(F, sB, -nt), LZ(F, sB, -nt), y0, y1, u0, u0 + wv);
          sk.quad(LX(F, sA, -nt), LZ(F, sA, -nt), LX(F, sA, -ii), LZ(F, sA, -ii), y0, y1, u0, u0 + wv);
          fine(true);
          lbox(F, sA - 0.12, sA + 0.12, y0, y1, -nt - 0.12, -nt + 0.12, FIN, "metal", { f: "FBLR" });   // 꺾인 모서리 멀리언
          fine(false);
        }
        // 모서리 기둥(칸이 남는 가장자리를 덮는다)
        const pc = kk === "curtain" ? mix(b.c, 0x9aa4b4, 0.35) : kk === "grid" ? fc : kk === "stone" ? STONE : kk === "lite" ? mul(b.c, 0.8) : mix(b.c, 0xffffff, 0.08);
        const pd = kk === "masonry" || kk === "stone" ? 0.05 : 0;
        const cw = Math.max(0.3, ii + 0.02);
        lbox(F, sA, Math.max(sg + 0.3, sA + cw), y0, y1, -ii - 0.02, pd, pc, kk === "curtain" ? "metal" : "std", { f: "FLR" });
        lbox(F, Math.min(sE - 0.3, sB - cw), sB, y0, y1, -ii - 0.02, pd, pc, kk === "curtain" ? "metal" : "std", { f: "FLR" });
        if (y0 === 0) lbox(F, -0.06, F.W + 0.06, 0, 0.9, -ii - 0.04, 0.06, mul(STONE, 0.55), "std:concrete", { tile: 4, f: "FTLR" });   // 걸레받이 돌띠
        if (!det && kk !== "apt") continue;
        fine(true);
        if (kk === "curtain") {
          for (let c = 1; c < nc; c++) lbox(F, sg + c * CELL - 0.09, sg + c * CELL + 0.09, y0, y1, -ii, 0.04, finC, "metal", { f: "FLR" });                  // 세로 핀
          for (const yl of lines) lbox(F, sA, sB, yl - 0.42, yl + 0.05, -ii, -ii + 0.2, spanC, "metal", { f: "FTD" });                                           // 층간 띠(스팬드럴)
        } else if (kk === "grid") {
          for (let c = 1; c < nc; c++) lbox(F, sg + c * CELL - 0.26, sg + c * CELL + 0.26, y0, y1, -ii, 0, fc, "std", { f: "FLR" });                         // 기둥
          for (const yl of lines) lbox(F, sA, sB, yl - 0.36, yl + 0.14, -ii, 0, fc, "std", { f: "FTD" });                                                     // 보
        } else if (kk === "masonry" || kk === "aptend") {
          const deep = kk === "masonry";
          if (deep) for (let c = 2; c < nc - 1; c += 2) lbox(F, sg + c * CELL - 0.34, sg + c * CELL + 0.34, y0, y1, -ii, 0.05, pc, "std", { f: "FLR" });   // 벽기둥
          if (kk === "masonry" || nc <= 4) for (let c = 0; c < nc; c++) for (const e of [0.37, 2.63]) lbox(F, sg + c * CELL + e - 0.06, sg + c * CELL + e + 0.06, y0, y1, -ii, -ii + 0.1, LEDGE, "std", { f: "FLR" });   // 창 옆 틀
          for (const yl of lines) {
            lbox(F, sA, sB, yl + 0.56, yl + 0.72, -ii, -ii + 0.17, mix(fc, STONE, 0.4), "std", { f: "FTD" });                                                    // 창턱
            lbox(F, sA, sB, yl + 2.58, yl + 2.7, -ii, -ii + 0.1, LEDGE, "std", { f: "FTD" });                                                                    // 인방
          }
        } else if (kk === "stone") {
          for (let c = 0; c <= nc; c += 2) if (c > 0 && c < nc) lbox(F, sg + c * CELL - 0.45, sg + c * CELL + 0.45, y0, y1, -ii, 0.05, STONE, "std:concrete", { tile: 4, f: "FLR" });
          for (const yl of lines) lbox(F, sA, sB, yl - 0.32, yl + 0.1, -ii, 0, mul(STONE, 0.85), "std:concrete", { tile: 4, f: "FTD" });
        } else if (kk === "apt") {
          // 발코니: 슬래브 + 유리 난간 + 손잡이, 2칸마다 세대 칸막이
          for (const yl of lines) {
            lbox(F, sA, sB, yl - 0.2, yl + 0.02, -ii, 0.2, 0xb8b2a6, "std", { f: "FTD" });
            if (det) { lbox(F, sA + 0.1, sB - 0.1, yl + 0.02, yl + 1.0, 0.12, 0.17, 0x9fc6d8, "glass", { f: "F" }); lbox(F, sA, sB, yl + 1.0, yl + 1.06, 0.09, 0.2, 0x8a9098, "metal", { f: "FT" }); }
          }
          for (let c = 0; c <= nc; c += 2) lbox(F, sg + c * CELL - 0.1, sg + c * CELL + 0.1, y0, y1, -ii, 0.2, 0xa8a296, "std", { f: "FLR" });
        } else if (kk === "lite") {
          for (const yl of lines) lbox(F, sA, sB, yl - 0.3, yl + 0.06, -ii, 0.1, mul(b.c, 0.7), "std", { f: "FTD" });
        }
        fine(false);
      }
      // 구간 경계: 아래 구간 지붕(안쪽 덮개) + 띠(처마)
      if (si > 0) {
        const prev = secs[si - 1];
        box(b.x, y0 - 0.12, b.z, b.sx - 0.1, 0.12, b.sz - 0.1, 0x4a4f58, "std:concrete", { tile: 4 });
        for (const F of F4) lbox(F, -0.22, F.W + 0.22, y0 - 0.38, y0 + 0.14, -prev[3] - 0.05, prev[2] === "store" ? 0.08 : 0.22, prev[2] === "store" ? DARK : prev[2] === "stone" ? mul(STONE, 0.9) : LEDGE, "std");
        // 후퇴층 테라스 난간
        if (k === secs[si - 1][2] && ins > prev[3]) { fine(true); for (const F of F4) if (F.open) lbox(F, 0.2, F.W - 0.2, y0 + 0.14, y0 + 1.1, 0.02, 0.08, 0x9fc6d8, "glass", { f: "F" }); fine(false); }
      }
    }
    // 바닥 덮개(공중에 뜬 상자)·지붕 덮개
    if (!ground && !below) box(b.x, b.y, b.z, b.sx - 0.1, 0.12, b.sz - 0.1, 0x3a3f48, "std:concrete", { tile: 4 });
    box(b.x, top - 0.12, b.z, b.sx - 0.1, 0.12, b.sz - 0.1, 0x4a4f58, "std:concrete", { tile: 4 });
    // 꼭대기: 처마(커튼월은 어두운 금속 왕관 띠, 석조는 돌림띠)
    const last = secs[secs.length - 1], li = last[2] === "apt" ? 0.15 : last[3];
    for (const F of F4) {
      const kk = last[2];
      if (kk === "curtain") lbox(F, last[4], F.W - last[4], top - 1.1, top, -li - 0.02, 0.06, FIN, "metal", { f: "FDLR" });
      else if (kk === "masonry") { lbox(F, -0.12, F.W + 0.12, top - 0.9, top - 0.55, -li, 0.12, mix(fc, STONE, 0.4), "std", { f: "FDLR" }); lbox(F, -0.26, F.W + 0.26, top - 0.55, top, -li, 0.26, mix(fc, STONE, 0.25), "std", { f: "FDLR" }); }
      else if (kk === "lite") lbox(F, -0.12, F.W + 0.12, top - 0.7, top, -li, 0.12, mul(b.c, 0.7), "std", { f: "FDLR" });
      else lbox(F, -0.15, F.W + 0.15, top - 0.7, top, -li - 0.02, 0.15, kk === "grid" ? fc : 0xb8b2a6, "std", { f: "FDLR" });
    }
    // 커튼월 꼭대기: 세로 핀이 지붕 위로 이어지는 가림막 왕관 (비행선 근처는 생략)
    if (kind === "curtain" && !above && r5 < 0.65 && !near(b.x, b.z, Math.max(b.sx, b.sz) / 2 + 3, top + 4)) {
      fine(true);
      for (const F of F4) {
        const nt = last[4], Wp = F.W - 2 * nt, nc = Math.floor(Wp / CELL), sg = nt + (Wp - nc * CELL) / 2;
        for (let c = 0; c <= nc; c++) lbox(F, sg + c * CELL - 0.1, sg + c * CELL + 0.1, top, top + 2.6, -0.3, 0.02, finC, "metal", { f: "FBLRT" });
        lbox(F, nt - 0.3, F.W - nt + 0.3, top + 2.6, top + 2.85, -0.3, 0.04, finC, "metal");
      }
      fine(false);
    }
    // 지붕 난간·승강기 기계실: 원래 난간이 없는 빌딩(일반 타워·아파트는 디테일 보강이 이미 놓는다)
    if (!above && !isT && !isA && !far && b.sx >= 8 && b.sz >= 8 && !near(b.x, b.z, Math.max(b.sx, b.sz) / 2 + 2, top + 3)) {
      fine(true);
      for (const F of F4) lbox(F, 0, F.W, top + 0.7, top + 1.6, -0.3, 0, 0x3d4350, "std", { f: "FBT" });
      fine(false);
      if (ground && b.sx >= 16 && b.sz >= 16 && r4 < 0.7 && !near(b.x, b.z, Math.max(b.sx, b.sz) / 2 + 6, top + 8)) {
        const px = b.x + (R() - 0.5) * (b.sx - 9), pz = b.z + (R() - 0.5) * (b.sz - 9), pw = 3.4 + R() * 2, pd = 4 + R() * 2.5, ph = 3 + R() * 1.2;
        box(px, top + 0.7, pz, pw, ph, pd, 0x5a606a, "std:concrete", { tile: 4 });
        box(px, top + 0.7 + ph, pz, pw + 0.3, 0.25, pd + 0.3, 0x2c3138, "std");
        fine(true); box(px, top + 0.7 + ph * 0.55, pz, pw + 0.06, ph * 0.3, pd + 0.06, 0x3a4048, "metal"); fine(false);   // 환기 루버 띠
      }
    }
    sk.flush(w, b.c);
    parts.flush(w);

    // 1층 상가: 기둥 사이로 들어간 상점 유리, 간판 띠, 차양·캐노피
    function storefront(F, y0, y1, sA, sB, sg, nc, det) {
      const ii = 0.7, pc = mix(DARK, b.c, 0.25);
      // 기둥 위치: 2칸(6m)마다, 좁으면 칸마다
      const piers = [sA];
      const stepc = nc >= 4 ? 2 : 1;
      for (let c = stepc; c < nc; c += stepc) piers.push(sg + c * CELL);
      piers.push(sB);
      const Rf = hrand(LX(F, F.W / 2, 0), LZ(F, F.W / 2, 0), 7);
      if (!det) { sk.lquad(F, sA, sB, 0, y1, -0.1, sg); lbox(F, sA, sB, 0, 0.9, -0.12, 0.05, DARK, "std"); return; }
      for (let i = 0; i < piers.length; i++) {
        const s = piers[i], e = i === 0 || i === piers.length - 1;
        const s0 = e ? (i === 0 ? s : s - 0.7) : s - 0.32, s1 = e ? (i === 0 ? s + 0.7 : s) : s + 0.32;
        lbox(F, s0, s1, 0, 2.86, -ii - 0.02, 0.04, pc, "std", { f: "FLR" });
      }
      for (let i = 0; i + 1 < piers.length; i++) {
        const a = piers[i] + (i === 0 ? 0.7 : 0.32), z = piers[i + 1] - (i + 2 === piers.length ? 0.7 : 0.32);
        if (z - a < 0.6) continue;
        const lit = Rf() < 0.68;
        if (lit) lbox(F, a, z, 0.12, 2.8, -ii - 0.04, -ii + 0.02, mul(SHOP[(Rf() * SHOP.length) | 0], 0.3 + Rf() * 0.12), "glow", { f: "F" });
        else lbox(F, a, z, 0.12, 2.8, -ii - 0.04, -ii + 0.02, 0x10141a, "paint", { f: "F" });
        fine(true);
        lbox(F, a, z, 0, 0.32, -ii, -ii + 0.12, DARK, "std", { f: "FT" });                                      // 걸레받이
        lbox(F, a, z, 2.2, 2.29, -ii, -ii + 0.07, FIN, "metal", { f: "FTD" });                                   // 가로 창살
        if (z - a > 2.4) lbox(F, (a + z) / 2 - 0.04, (a + z) / 2 + 0.04, 0.32, 2.8, -ii, -ii + 0.07, FIN, "metal", { f: "FLR" });   // 문틀
        const t = Rf();
        if (t < 0.4) {
          // 기울어진 차양 (앞끝이 충돌면 밖 0.3m 이내)
          const sc = (a + z) / 2, cx = LX(F, sc, -0.22), cz = LZ(F, sc, -0.22);
          w.box(cx, 2.62, cz, z - a - 0.1, 0.06, 1.0, AWN[(Rf() * AWN.length) | 0], { col: false, ao: false, mat: "paint", ry: F.ry, rx: 20 });
        } else if (t < 0.62) {
          lbox(F, a - 0.1, z + 0.1, 2.78, 2.86, -ii, 0.28, 0x3a4048, "metal");                     // 얇은 캐노피
          lbox(F, a + 0.3, z - 0.3, 2.74, 2.78, 0.1, 0.24, mul(0xffe2b0, 0.5), "glow", { f: "D" });            // 캐노피 밑 조명줄
        }
        fine(false);
      }
      // 간판 띠(1층 위) + 상가 천장
      lbox(F, sA, sB, 2.86, y1, -ii - 0.02, 0.08, DARK, "paint");
    }
  }
}
