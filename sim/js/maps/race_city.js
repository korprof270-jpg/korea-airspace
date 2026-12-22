// 레이싱 전용 맵: 마천루 협곡 — 해질녘 고층 도심. 바둑판 대로(폭 36 m) 사이의 빌딩 숲, 대로 위를 건너는 스카이브리지
//  · 코스 1 '중앙 대로' = 대로를 따라 도는 트랙(스카이브리지 밑 · 교차로 U턴), 코스 2 '고층 터널' = 빌딩을 곧장 꿰뚫는 터널 줄(건물 20 채)
//  · 터널은 코스 곡선을 따라 건물을 깎아 만든다: 건물 칸이 코스 점들을 품으면 그 둘레만 뚫는다(코스 ↔ 맵이 어긋날 수 없다)
import * as THREE from "../../vendor/three.module.min.js";
import { featherG } from "../world.js";
import { fbm, vnoise, glow, course, curveOf, skybridge, beacon, tower } from "./racekit.js";
import { arenaTerrain } from "./arenakit.js";

export const SIZE = 300;
const PITCH = 116, CELLW = 38, OFF = 21;    // 블록 간격 · 건물 칸 폭 · 블록 중심에서 칸 중심까지
const FAC = [0x9aa3b2, 0xb2a490, 0x8a9aa8, 0xa89a9a, 0x94a498, 0x6f7f96, 0xc4c9d2, 0x7a8696];
const RUN_Z = [-95, 21];                        // 코스 2 가 건물을 꿰는 두 줄(칸 중심 높이)

// ── 코스 ──
// 코스 1: 두 대로(x = ±58)를 달리는 긴 트랙. 남북 끝 교차로에서 U턴
const C1 = [
  [-58, 26, 138], [-52, 34, 96], [-64, 42, 52], [-58, 30, 18], [-52, 24, -26], [-62, 36, -72], [-58, 46, -118], [-46, 54, -158],
  [-4, 42, -176], [40, 52, -162], [58, 44, -126], [64, 34, -82], [54, 24, -40], [60, 24, 12], [56, 34, 58], [62, 46, 100], [58, 52, 142],
  [40, 46, 170], [-2, 36, 177], [-38, 30, 166],
];
// 코스 2: z = -95 줄을 동쪽으로, 오른쪽 대로(x=174)를 돌아 z = 21 줄을 서쪽으로, 왼쪽 대로(x=-174)로 올라온다
const C2 = [
  [-166, 30, -95], [-124, 32, -95], [-84, 36, -95], [-44, 40, -95], [-8, 38, -92], [30, 34, -98], [70, 30, -95], [112, 34, -95], [150, 38, -95],
  [178, 40, -74], [176, 32, -38], [168, 30, 4],
  [134, 32, 21], [92, 28, 21], [52, 30, 24], [12, 36, 21], [-26, 42, 18], [-68, 44, 21], [-108, 38, 21], [-148, 34, 21],
  [-176, 34, 6], [-172, 30, -34], [-170, 28, -66],
];
const TRACKS = [
  course({ id: "avenue", name: "중앙 대로", level: 2, laps: 3, desc: "빌딩 사이 대로를 달려 스카이브리지 밑을 지나고, 교차로를 크게 돌아 되돌아오는 도심 트랙" }, C1,
    { start: { pos: [-58, 0.3, 172], yaw: 0 } }),
  course({ id: "tunnel", name: "고층 터널", level: 3, laps: 2, desc: "빌딩을 곧장 꿰뚫는 터널 열두 곳을 지나고 대로를 돌아 다시 들어가는 직선 위주의 고속 코스" }, C2,
    { start: { pos: [-170, 0.3, -30], yaw: 0 } }),
];
export { TRACKS };

function samples(track, step = 2) {
  const cv = curveOf(track), L = cv.getLength(), out = [];
  for (let d = 0; d <= L; d += step) { const p = cv.getPointAt(Math.min(1, d / L)); out.push([p.x, p.y, p.z]); }
  return out;
}

function build(w) {
  const S = SIZE;
  arenaTerrain(w, S, { c0: 0x54585f, c1: 0x6a6a62, flat: "asphalt", flatTint: "0.85, 0.88, 1.0", rockTint: "0.8, 0.8, 0.86", hill: 0.7 });
  const smp = TRACKS.flatMap((t) => samples(t));
  const rnd = (i, j, k) => vnoise(i * 7.3 + k, j * 5.1 + k * 2.7);

  // ── 건물 칸 ──
  const cells = [];
  for (let bi = -2; bi <= 2; bi++) for (let bj = -2; bj <= 2; bj++) {
    if (bi === 0 && bj === 0) continue;                               // 가운데는 큰 탑
    if (Math.abs(bi) === 2 && Math.abs(bj) === 2) continue;           // 네 모서리는 공원
    for (const ci of [-1, 1]) for (const cj of [-1, 1]) {
      const cx = bi * PITCH + ci * OFF, cz = bj * PITCH + cj * OFF, r = Math.hypot(cx, cz);
      let h = 46 + 104 * Math.pow(rnd(cx, cz, 3), 1.4);
      h *= 1.18 - 0.38 * Math.min(1, r / 330);
      if (RUN_Z.some((z) => Math.abs(cz - z) < 2)) h = Math.max(h, 66);
      cells.push({ cx, cz, sx: CELLW, sz: CELLW, h: Math.round(h), c: FAC[Math.floor(rnd(cx, cz, 9) * FAC.length)] });
    }
  }
  cells.push({ cx: 0, cz: 0, sx: 52, sz: 52, h: 118, c: 0xa9b2c2, plain: true });   // 가운데 큰 탑의 아랫단 (코스가 지나면 터널)
  const nearSamples = (c, pad = 3) => smp.filter((p) => Math.abs(p[0] - c.cx) < c.sx / 2 + pad && Math.abs(p[2] - c.cz) < c.sz / 2 + pad && p[1] < c.h + 8);
  const holes = [];
  for (const c of cells) {
    const pts = nearSamples(c);
    if (pts.length < 2) { solid(c); continue; }
    const xs = pts.map((p) => p[0]), zs = pts.map((p) => p[2]), ys = pts.map((p) => p[1]);
    const ex = Math.max(...xs) - Math.min(...xs), ez = Math.max(...zs) - Math.min(...zs);
    const ax = ex >= ez ? "x" : "z", lat = ax === "x" ? zs : xs;
    let l0 = Math.min(...lat) - 7, l1 = Math.max(...lat) + 7;
    if (l1 - l0 < 22) { const m = (l0 + l1) / 2; l0 = m - 11; l1 = m + 11; }
    let y0 = Math.min(...ys) - 6.5, y1 = Math.max(...ys) + 7;
    if (y0 < 3) y0 = 0;
    if (y1 - y0 < 17) y1 = y0 + 17;
    if (y1 > c.h - 5) { solid(c); continue; }                          // 코스가 건물 위를 지난다
    carve(c, ax, l0, l1, y0, y1);
    holes.push({ c, ax, l0, l1, y0, y1 });
  }
  function solid(c) {
    const { cx, cz, sx, sz, h } = c;
    if (h > 98 && !c.plain) {   // 위층은 한 칸 물러선 두 단 (옥상 장식 포함)
      const hb = Math.round(h * 0.62);
      tower(w, cx, 0, cz, sx, sz, hb, c.c);
      tower(w, cx, hb + 0.9, cz, sx - 8, sz - 8, h - hb - 0.9, c.c, { rim: 0xffd9a0 });
    } else tower(w, cx, 0, cz, sx, sz, h, c.c, h > 70 && !c.plain ? { rim: 0xffd9a0 } : {});
    if (h > 90 && !c.plain) beacon(w, cx, h + 1, cz, 9, 0xff4a3a, 0.28);
  }
  function carve(c, ax, l0, l1, y0, y1) {
    const { cx, cz, sx, sz, h } = c, F = { x: sx, z: sz };
    const mat = { mat: "std:facade", tile: 22, ao: false };
    // 축 방향(통과 방향)으로 길이 len, 가로 방향으로 [lo, hi] 만큼 뚫린 칸 → 조각 상자들
    const bx = (lo, hi, ya, yb) => {   // 가로 구간 lo..hi · 높이 ya..yb 의 상자
      if (hi - lo < 0.2 || yb - ya < 0.2) return;
      const mid = (lo + hi) / 2, wd = hi - lo;
      if (ax === "x") w.box(cx, ya, mid, sx, yb - ya, wd, c.c, mat); else w.box(mid, ya, cz, wd, yb - ya, sz, c.c, mat);
    };
    const lat0 = ax === "x" ? cz - sz / 2 : cx - sx / 2, lat1 = ax === "x" ? cz + sz / 2 : cx + sx / 2;
    if (y0 > 0.3) bx(lat0, lat1, 0, y0);
    bx(lat0, Math.max(lat0, l0), y0, y1); bx(Math.min(lat1, l1), lat1, y0, y1);
    bx(lat0, lat1, y1, h);
    w.box(cx, h, cz, sx + 0.8, 0.9, sz + 0.8, 0x2c313c);
    // 터널 안 불빛(천장 띠 · 바닥 띠)과 입구 테두리 — 늘 같은 밝기
    const lm = (l0 + l1) / 2, len = ax === "x" ? sx : sz;
    const gl = (a, b, ya, sx2, sy2, sz2, col) => ax === "x" ? glow(w, cx, ya, a, sx2, sy2, sz2, col) : glow(w, a, ya, cz, sz2, sy2, sx2, col);
    gl(lm - (l1 - l0) * 0.28, 0, y1 - 0.18, len - 0.4, 0.14, 0.5, 0xffe2b0); gl(lm + (l1 - l0) * 0.28, 0, y1 - 0.18, len - 0.4, 0.14, 0.5, 0xffe2b0);
    gl(lm - (l1 - l0) * 0.4, 0, y0 + 0.1, len - 0.4, 0.1, 0.4, 0x5ab4ff); gl(lm + (l1 - l0) * 0.4, 0, y0 + 0.1, len - 0.4, 0.1, 0.4, 0x5ab4ff);
    for (const e of [-1, 1]) {
      const ed = (ax === "x" ? cx : cz) + e * (len / 2 + 0.06);
      const fr = (a, ya, wd, ht) => ax === "x" ? glow(w, ed, ya, a, 0.14, ht, wd, 0xffc27a) : glow(w, a, ya, ed, wd, ht, 0.14, 0xffc27a);
      fr(lm, y1 - 0.1, l1 - l0, 0.3); fr(lm, y0, l1 - l0, 0.3);
      fr(l0, y0, 0.3, y1 - y0); fr(l1, y0, 0.3, y1 - y0);
    }
    void F;
  }

  // ── 큰 탑(가운데 블록) ──
  tower(w, 0, 118.9, 0, 38, 38, 56, 0x8a96aa);
  tower(w, 0, 175.7, 0, 24, 24, 30, 0xc4cdda, { rim: 0xffd9a0 });
  w.cyl(0, 206.5, 0, 1.1, 22, 0x3a404c, { mat: "std:metal", rt: 0.3 });
  glow(w, 0, 228, 0, 1.8, 1.8, 1.8, 0xff4a3a);
  for (const y of [60, 118]) for (const s of [-1, 1]) { glow(w, s * 26.1, y, 0, 0.2, 0.3, 52, 0xffd9a0); glow(w, 0, y, s * 26.1, 52, 0.3, 0.2, 0xffd9a0); }

  // ── 스카이브리지: 대로 건너편 두 칸 사이 (코스 둘레는 비운다) ──
  const streetX = [-174, -58, 58, 174], streetZ = [-174, -58, 58, 174];
  const cellAt = (x, z) => cells.find((c) => Math.abs(c.cx - x) < c.sx / 2 + 0.5 && Math.abs(c.cz - z) < c.sz / 2 + 0.5);
  const bridges = [];
  const tryBridge = (a, b, y, fixed = false) => {
    if (!a || !b) return;
    if (Math.min(a.h, b.h) < y + 12) return;
    const A = [a.cx, y, a.cz], B = [b.cx, y, b.cz];
    const dx = Math.abs(b.cx - a.cx) > Math.abs(b.cz - a.cz);
    // 두 칸의 마주보는 면 사이만 잇는다
    const x0 = dx ? (a.cx < b.cx ? a.cx + a.sx / 2 : a.cx - a.sx / 2) : a.cx, x1 = dx ? (a.cx < b.cx ? b.cx - b.sx / 2 : b.cx + b.sx / 2) : b.cx;
    const z0 = dx ? a.cz : (a.cz < b.cz ? a.cz + a.sz / 2 : a.cz - a.sz / 2), z1 = dx ? b.cz : (a.cz < b.cz ? b.cz - b.sz / 2 : b.cz + b.sz / 2);
    void A; void B;
    const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
    const hit = smp.some((p) => Math.abs(p[0] - mx) < (dx ? (Math.abs(x1 - x0) / 2 + 4) : 9) && Math.abs(p[2] - mz) < (dx ? 9 : (Math.abs(z1 - z0) / 2 + 4)) && p[1] > y - 9 && p[1] < y + 8);
    if (hit) return;
    // 이미 터널을 낸 칸이면 그 칸 면에 붙지 못하니 건너뛴다
    if (holes.some((hh) => hh.c === a || hh.c === b)) return;
    if (bridges.some((q) => Math.hypot(q[0] - mx, q[1] - y, q[2] - mz) < 24)) return;
    bridges.push([mx, y, mz]);
    skybridge(w, [x0, y, z0], [x1, y, z1], 7, 4.6);
  };
  for (const sx of streetX) for (const bz of [-2, -1, 0, 1, 2]) for (const cj of [-1, 1]) {
    const z = bz * PITCH + cj * OFF, y = 44 + Math.floor(rnd(sx, z, 5) * 5) * 8;
    tryBridge(cellAt(sx - 18 - 19, z), cellAt(sx + 18 + 19, z), y);
  }
  for (const sz of streetZ) for (const bx of [-2, -1, 0, 1, 2]) for (const ci of [-1, 1]) {
    const x = bx * PITCH + ci * OFF, y = 44 + Math.floor(rnd(x, sz, 6) * 5) * 8;
    tryBridge(cellAt(x, sz - 18 - 19), cellAt(x, sz + 18 + 19), y);
  }

  // ── 길 표시 · 가로등 ──
  const asph = 0x3a3e46, YEL = 0xf2c94a;
  for (const sx of streetX) { w.box(sx, 0.04, 0, 0.5, 0.08, 600, YEL, { mat: "paint", col: false, ao: false }); }
  for (const sz of streetZ) { w.box(0, 0.04, sz, 600, 0.08, 0.5, YEL, { mat: "paint", col: false, ao: false }); }
  for (const sx of streetX.slice(1, 3)) for (let z = -160; z <= 160; z += 40) for (const s of [-1, 1]) {
    const lx = sx + s * 16.2, lz = z + 20;
    if (Math.abs(sx) < 100 && Math.abs(lz) < 30) continue;
    w.cyl(lx, 0, lz, 0.28, 9, 0x2c313c, { mat: "std:metal", rt: 0.2 });
    glow(w, lx - s * 0.9, 9, lz, 2.2, 0.25, 0.7, 0xffe2a8);
    w.pool(lx - s * 2, 0, lz, 13, 0xffd9a0, 0.22);
  }
  // 공원: 네 모서리
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const px = sx * 2 * PITCH, pz = sz * 2 * PITCH;
    w.box(px, 0.03, pz, 84, 0.1, 84, 0x4f7a3e, { mat: "paint", col: false, ao: false });
    for (let i = 0; i < 16; i++) { const tx = px + (rnd(i, sx, 1) - 0.5) * 70, tz = pz + (rnd(i, sz, 2) - 0.5) * 70; w.tree(tx, tz, 1.1 + rnd(i, 3, 3) * 0.8, i % 4 ? "round" : "pine"); }
    w.box(px, 0, pz, 20, 0.6, 20, 0x59606c, { mat: "std:concrete", tile: 5 });
  }
  // 먼 스카이라인 (충돌 없음)
  for (let i = 0; i < 44; i++) {
    const a = (i / 44) * Math.PI * 2, d = S + 90 + ((i * 41) % 70), h = 50 + ((i * 67) % 110);
    w.box(Math.cos(a) * d, 0, Math.sin(a) * d, 26 + (i % 3) * 8, h, 26 + ((i * 3) % 3) * 8, FAC[i % FAC.length], { mat: "std:facade", tile: 22, col: false, ao: false });
  }
}

export default {
  id: "race_city", real: "urban",
  name: "마천루 협곡", desc: "해질녘 고층 도심. 빌딩 사이 대로와 스카이브리지, 건물을 곧장 꿰뚫는 터널",
  size: SIZE, ceiling: 190, seed: 8202,
  env: {
    sky: { top: 0x2c4a8c, horizon: 0xffae78, bottom: 0x8a6a78 }, sunDir: [0.7, 0.26, -0.45], sunColor: 0xffb070, sun: 2.9,
    hemi: 0.5, hemiSky: 0xb0c0ec, hemiGround: 0x5a5060, cloud: 0.5, cloudLit: 0xffc8a0, cloudDark: 0x7a6488,
    fog: { color: 0xd89a88, near: 260, far: 1500 }, exposure: 1.0, glow: 1.9, windowGlow: 1.0,
  },
  spawn: { pos: [-58, 0.3, 172], yaw: 0 },
  thumb: { pos: [-190, 120, 260], look: [0, 50, 0] },
  build,
  nameOnly: true,
  tracks: TRACKS, tracking: [],
};

// ── 레이싱 서킷: 깃발과 게이트를 세운 전용 경기장 ──
//  · 바깥 '스피드웨이'는 포장 트랙을 크게 도는 고속 코스, 안쪽 '테크니컬'은 깃발 슬라럼과 높낮이가 이어지는 기술 코스 (서로 겹치지 않는다)
//  · 깃발(flag)은 p 가 바닥이고 cy 가 지나갈 높이. 구간(zone)은 틀 없이 넓은 범위를 지나가면 된다
const SQ = (x, y, z, o) => ({ p: [x, y, z], t: "square", pitch: 0, w: 4, h: 3.4, pole: true, ...o });
const FL = (x, z, cy = 4.6) => ({ p: [x, 0, z], t: "flag", pitch: 0, w: 5.4, h: 5.2, cy });
const RI = (x, y, z) => ({ p: [x, y, z], t: "ring", pitch: 0, r: 2.3, pole: true });
const ZO = (x, y, z) => ({ p: [x, y, z], t: "zone", pitch: 0 });
const SPD = [
  SQ(-60, 6, 112), FL(-12, 113), ZO(40, 6, 110), SQ(92, 6, 102), RI(136, 8, 76), ZO(152, 9, 32), FL(142, -8, 6), SQ(112, 6, -32), RI(128, 8, -68), SQ(104, 10, -102),
  SQ(60, 14, -114), SQ(16, 7, -108), FL(-22, -94), FL(-52, -112), FL(-84, -96), RI(-118, 8, -106), ZO(-150, 9, -72), SQ(-152, 8, -32), FL(-126, 0), SQ(-140, 7, 38), RI(-152, 9, 76), ZO(-122, 8, 106),
];
const TEC = [
  SQ(-50, 5, 72), FL(-18, 74), FL(12, 60), FL(42, 74), SQ(74, 6, 64), RI(88, 9, 36), SQ(68, 14, 12), SQ(38, 9, 24), FL(6, 32), SQ(-26, 7, 22),
  RI(-52, 7, 38), FL(-80, 26, 6), ZO(-90, 7, -2), FL(-70, -26), FL(-42, -12), FL(-14, -32), FL(14, -14), SQ(42, 7, -28), RI(70, 9, -22), SQ(84, 10, -50),
  ZO(56, 9, -74), SQ(16, 7, -66), FL(-18, -58, 5), SQ(-46, 9, -66), RI(-74, 14, -52), SQ(-72, 18, -10), SQ(-76, 17, 34), RI(-78, 9, 66),
];
const startAt = (a, b, back = 22) => { const dx = b.p[0] - a.p[0], dz = b.p[2] - a.p[2], l = Math.hypot(dx, dz); return { pos: [a.p[0] - dx / l * back, 0.3, a.p[2] - dz / l * back], yaw: Math.atan2(-dx, -dz) * 180 / Math.PI }; };
const KTRACKS = [
  course({ id: "speedway", name: "스피드웨이", level: 2, laps: 2, desc: "깃발과 게이트를 지나 포장 트랙을 크게 도는 고속 코스" }, SPD, { start: startAt(SPD[0], SPD[1]) }),
  course({ id: "technical", name: "테크니컬", level: 3, laps: 2, desc: "깃발 슬라럼과 높은 게이트를 잇달아 넘는 기술 코스" }, TEC, { start: startAt(TEC[0], TEC[1]) }),
];
for (const t of KTRACKS) t.fixed = true;

// 레이싱 라인을 따라가는 띠: a~b 는 중심에서의 좌우 거리, on(d) 가 참인 곳만
function ribbon(w, pts, a, b, y, c, on) {
  const P = [], I = []; let n = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], q = pts[(i + 1) % pts.length];
    if (!on(i, p)) continue;
    for (const [o, k] of [[p, a], [p, b], [q, a], [q, b]]) P.push(o.x + o.nx * k, y, o.z + o.nz * k);
    I.push(n, n + 2, n + 1, n + 1, n + 2, n + 3); n += 4;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(P.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(new Array(n * 2).fill(0), 2)); g.setIndex(I);
  w.mesh(g, new THREE.Matrix4(), c, "paint"); g.dispose();
}
function buildCircuit(w) {
  arenaTerrain(w, 200, { c0: 0x8fb868, c1: 0x7a9460, flat: "grass", flatTint: "1.25, 1.3, 1.1", rockTint: "1.0, 1.05, 0.85", hill: 0.9 });
  const FC = [0xff5a2a, 0xffc21a, 0x2f8cff, 0xe83a5a, 0x35c98a], lines = [];
  KTRACKS.forEach((t, k) => {
    const cv = curveOf({ gates: t.gates.map((g) => ({ p: [g.p[0], g.p[1] || g.cy || 0, g.p[2]] })) }), N = Math.round(cv.getLength() / 2.5), pts = [], W = k ? 4.6 : 6.5;
    for (let i = 0; i < N; i++) { const p = cv.getPointAt(i / N), v = cv.getTangentAt(i / N), l = Math.hypot(v.x, v.z) || 1; pts.push({ x: p.x, y: p.y, z: p.z, nx: -v.z / l, nz: v.x / l, tx: v.x / l, tz: v.z / l }); }
    lines.push(...pts);
    pts.forEach((p, i) => { const q = pts[(i + 6) % N], c = p.tx * q.tz - p.tz * q.tx; p.turn = c; });
    const y = 0.05 + k * 0.02, air = (i, p) => p.y < 12.5 || !k;   // 높이 뜬 구간 아래에는 트랙을 깔지 않는다
    ribbon(w, pts, W, -W, y, k ? 0x4a4f5a : 0x363a44, air);
    for (const s of [-1, 1]) {
      ribbon(w, pts, s > 0 ? W : -W + 0.9, s > 0 ? W - 0.9 : -W, y + 0.02, 0xe8e8ea, (i, p) => air(i, p) && (Math.abs(p.turn) < 0.12 || i % 2 === 0));
      ribbon(w, pts, s > 0 ? W : -W + 0.9, s > 0 ? W - 0.9 : -W, y + 0.02, 0xd8342c, (i, p) => air(i, p) && Math.abs(p.turn) >= 0.12 && i % 2 === 1);
    }
    // 바깥쪽에 줄지어 선 깃발과 타이어 벽(급한 굽이)
    for (let i = 0; i < N; i += k ? 9 : 7) {
      const p = pts[i], s = p.turn > 0 ? 1 : -1, o = -s * (W + 3.2), x = p.x + p.nx * o, z = p.z + p.nz * o;
      if (!air(i, p) || t.gates.some((g) => Math.hypot(g.p[0] - x, g.p[2] - z) < 9)) continue;
      if (lines.some((q) => Math.hypot(q.x - x, q.z - z) < W + 1.5)) continue;
      const c = FC[(i / (k ? 9 : 7) | 0) % FC.length], ry = Math.atan2(s * p.nz, -s * p.nx);
      w.cyl(x, 0, z, 0.07, 6.2, 0x2a2f3a, { col: false });
      for (const f of [0, 1]) { const g = featherG().clone(); if (f) { g.setIndex([...g.index.array].reverse()); const N = g.attributes.normal; for (let q = 0; q < N.count; q++) N.setZ(q, -N.getZ(q)); } w.mesh(g, new THREE.Matrix4().makeRotationY(ry).scale(new THREE.Vector3(1.5, 5.1, 1)).setPosition(x, 1.1, z), c, "paint"); g.dispose(); }
      if (Math.abs(p.turn) > 0.35) for (let j = -2; j <= 2; j++) w.cyl(x + p.tx * j * 1.5 - p.nx * s * 2, 0, z + p.tz * j * 1.5 - p.nz * s * 2, 0.75, 1.3, (j + i) % 2 ? 0x24262c : 0xe4e4e6, { mat: "paint" });
    }
    // 출발선: 바둑판 무늬
    const S = t.gates[0], F = (u, v) => [S.p[0] + u * Math.sin(-S.yaw * Math.PI / 180) - v * Math.cos(S.yaw * Math.PI / 180), S.p[2] - u * Math.cos(S.yaw * Math.PI / 180) + v * Math.sin(S.yaw * Math.PI / 180)];
    for (let a = 0; a < 3; a++) for (let b = 0; b < 8; b++) { const [x, z] = F(a * 1.2 - 1.2, (b - 3.5) * 1.2); w.box(x, 0.1, z, 1.2, 0.04, 1.2, (a + b) % 2 ? 0x16181e : 0xf2f2f4, { mat: "paint", col: false, ao: false, ry: S.yaw }); }
  });
  // 출발 아치(바깥 코스 위를 가로지르는 철골)
  for (const z of [99, 127]) { for (const x of [-62, -58]) w.cyl(x, 0, z, 0.35, 15, 0x3a404c, { mat: "std:metal", rt: 0.35 }); w.box(-60, 0, z, 6, 1.2, 3, 0x8a909a, { mat: "std:concrete", tile: 4 }); }
  w.box(-60, 15, 113, 4.6, 2.6, 30, 0x20242e, { mat: "std:panel", tile: 4 });
  for (const s of [-1, 1]) for (let i = 0; i < 9; i++) for (let j = 0; j < 2; j++) w.box(-60 + s * 2.4, 15.3 + j, 113 + (i - 4) * 3, 0.1, 1, 1.5, (i + j) % 2 ? 0xf2f2f4 : 0xff5a2a, { mat: "paint", col: false, ao: false });
  // 관중석: 바깥 직선 앞과 반대편
  const stand = (cx, cz, s, L) => {
    for (let r = 0; r < 7; r++) {
      const z = cz + s * r * 2.2; w.box(cx, 0, z, L, 1.4 + r * 1.3, 2.2, r % 2 ? 0x8d939e : 0x7a808c, { mat: "std:concrete", tile: 6 });
      for (let i = 0; i < L / 1.7 - 1; i++) { const n = fbm(i * 3.7 + cx, r * 5.1, 2); if (n > 0.6) continue; w.box(cx - L / 2 + 1.4 + i * 1.7, 1.4 + r * 1.3, z, 0.7, 1.15, 0.6, [0xe85a4a, 0xf0f0f2, 0x3f78d8, 0xf0c040, 0x3a3f4c, 0x4ab080][Math.floor(n * 97) % 6], { mat: "paint", col: false, ao: false }); }
    }
    w.box(cx, 16.5, cz + s * 9, L + 4, 0.6, 16, 0xdfe3ea, { mat: "std:panel", tile: 6 });
    for (let i = 0; i <= 4; i++) w.cyl(cx - L / 2 + i * L / 4, 0, cz + s * 15.5, 0.4, 16.5, 0x50565f, { mat: "std:metal", rt: 0.4 });
  };
  stand(10, 136, 1, 74); stand(-20, -140, -1, 62);
  // 정비동 · 관제탑 · 조명탑
  for (let i = 0; i < 6; i++) { w.box(-110 + i * -11, 0, 140, 10, 6, 11, 0xb8bec8, { mat: "std:panel", tile: 5 }); w.box(-110 + i * -11, 0, 134.4, 8, 4.4, 0.2, FC[i % 5], { mat: "paint", col: false }); }
  w.box(78, 0, 146, 10, 20, 10, 0xaab0bc, { mat: "std:concrete", tile: 6 }); w.box(78, 20, 146, 14, 5, 14, 0x40566a, { mat: "glass" }); w.box(78, 25, 146, 15, 0.8, 15, 0x2c313c, {});
  for (const [x, z] of [[-178, 120], [-178, -120], [178, 120], [178, -120], [0, 168], [0, -172]]) {
    w.cyl(x, 0, z, 0.9, 34, 0x5a606c, { mat: "std:metal", rt: 0.5 });
    const ry = Math.atan2(x, z) * 180 / Math.PI; w.box(x, 33, z, 12, 5, 1, 0x2a2f3a, { ry });
    const a = ry * Math.PI / 180; for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) { const u = (i - 1.5) * 2.8; glow(w, x + u * Math.cos(a) - Math.sin(a) * 0.6, 34 + j * 2.2, z - u * Math.sin(a) - Math.cos(a) * 0.6, 1.9, 1.4, 0.2, 0xffe6bc, { ry }); }
  }
  // 둘레 나무 띠
  for (let i = 0; i < 170; i++) { const a = i / 170 * 6.283, r = 1 + fbm(i * 3.3, 4.1, 2) * 0.28, x = Math.cos(a) * 214 * r, z = Math.sin(a) * 196 * r; if (Math.abs(x) < 95 && Math.abs(z) < 178) continue; w.tree(x, z, 1.1 + fbm(i, 9, 2) * 0.9, i % 3 ? "round" : "pine"); }
}
export const circuit = {
  id: "race_circuit", real: "day",
  name: "레이싱 서킷", desc: "깃발과 게이트가 늘어선 전용 경기장. 바깥은 고속, 안쪽은 기술 코스",
  size: 300, ceiling: 160, seed: 8308,
  env: {
    sky: { top: 0x3a68b4, horizon: 0xffd6a8, bottom: 0xa8a090 }, sunDir: [0.45, 0.7, 0.55], sunColor: 0xffecd0, sun: 2.8,
    hemi: 1.05, hemiSky: 0xb8c8ec, hemiGround: 0x6a705a, cloud: 0.5, cloudLit: 0xffe8d0, cloudDark: 0x8a90ac,
    fog: { color: 0xe0ccb8, near: 300, far: 1700 }, exposure: 1.08, glow: 1.4,
  },
  spawn: KTRACKS[0].start,
  thumb: { pos: [-150, 62, 165], look: [0, 0, 20] },
  build: buildCircuit,
  nameOnly: true,
  tracks: KTRACKS, tracking: [],
};
