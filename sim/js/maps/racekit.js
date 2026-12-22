// 레이싱 전용 맵 공용 도구 (race_*.js)
//  · 코스를 먼저 정하고 맵이 그 둘레에 지어지도록: 경로 점(course) → 게이트(진행 방향·기울기 자동), 경로 근처 비우기(corridor)
//  · 바위 기둥·자연 아치·현수교·스카이브리지·탑 같은 구조물은 모두 w.box/cyl/pipe (충돌체 포함, 불빛은 발광 소재 — 깜박임 없음)
import * as THREE from "../../vendor/three.module.min.js";
import { modelHigh } from "../modeltier.js";

export const DEG = Math.PI / 180;

// ── 잡음 ──
function hash(x, y) { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; }
export function vnoise(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  const a = hash(ix, iy), b = hash(ix + 1, iy), c = hash(ix, iy + 1), d = hash(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a + (a - b - c + d) * ux) * uy;
}
export function fbm(x, y, o = 4) { let s = 0, a = 0.5, t = 0; for (let i = 0; i < o; i++) { s += a * vnoise(x, y); t += a; x = x * 2.03 + 17; y = y * 2.03 + 9; a *= 0.5; } return s / t; }
export const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const mix = (a, b, t) => a + (b - a) * t;
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// 회전 좌표계: u 는 +x, v 는 +z 를 ry(도)만큼 돌린 축 (w.box 의 ry 와 같은 방향)
export function frame(cx, cz, ry = 0) {
  const c = Math.cos(ry * DEG), s = Math.sin(ry * DEG);
  return { X: (u, v) => cx + u * c + v * s, Z: (u, v) => cz - u * s + v * c };
}

export const glow = (w, x, y, z, sx, sy, sz, c, o = {}) => w.box(x, y, z, sx, sy, sz, c, { mat: "glow", col: false, ao: false, ...o });

// ── 코스 ──
//  pts: [x, y, z] 또는 { p:[x,y,z], t, w, h, r, pole }  (t: ring|square|arch|flag|zone, 크기는 예전 기준 — 게이트가 GATE_SCALE 배로 키운다. zone 은 race.js 가 크기를 맞춘다)
//  진행 방향(yaw)과 기울기(pitch)는 앞뒤 점의 차이로 자동. 받침 기둥은 pole:true 일 때만 (기울기 0 이면 world.js 가 바닥까지 기둥을 세우므로 아주 작은 값을 준다)
export function course(def, pts, { loop = true, start = null } = {}) {
  const P = pts.map((q) => (Array.isArray(q) ? { p: q } : q));
  const n = P.length;
  const gates = P.map((q, i) => {
    const a = P[loop ? (i - 1 + n) % n : Math.max(0, i - 1)].p, b = P[loop ? (i + 1) % n : Math.min(n - 1, i + 1)].p;
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
    const yaw = q.yaw ?? Math.atan2(-dx, -dz) / DEG;
    let pitch = q.pitch ?? clamp(Math.atan2(dy, Math.hypot(dx, dz)) / DEG, -55, 55);
    if (!q.pole && Math.abs(pitch) < 0.01) pitch = 0.01;
    const g = { t: q.t || "ring", p: q.p.map((v) => +v.toFixed(1)), yaw: +yaw.toFixed(1), pitch: +pitch.toFixed(1) };
    if (g.t === "ring") g.r = q.r ?? 2.0; else if (g.t === "square") { g.w = q.w ?? 3.6; g.h = q.h ?? 3.2; } else if (g.t === "arch") g.r = q.r ?? 3.2; else if (g.t === "flag") { g.w = q.w ?? 5; g.h = q.h ?? 6; if (q.cy) g.cy = q.cy; }
    if (q.fx) g.fx = q.fx;   // 맵이 이 게이트 둘레에 세울 구조물 표시 (Gate 는 무시한다)
    return g;
  });
  const out = { id: def.id, name: def.name, level: def.level || 2, desc: def.desc, gates, race: true, ...(def.laps ? { laps: def.laps } : null) };
  if (!loop) out.loop = false;
  if (start) out.start = start;
  return out;
}

// 경로 근처인지 (장식·나무를 코스 둘레에서 치울 때): 수평 거리 기준. 점 목록은 [x, z]
export function corridor(tracks, extra = []) {
  const L = [];
  for (const t of tracks) {
    const pts = t.gates.map((g) => g.p);
    if (t.start) pts.unshift(t.start.pos);
    const n = pts.length, m = t.loop === false ? n - 1 : n;
    for (let i = 0; i < m; i++) { const a = pts[i], b = pts[(i + 1) % n]; L.push([a[0], a[2], b[0], b[2], Math.min(a[1], b[1]), Math.max(a[1], b[1])]); }
  }
  for (const e of extra) L.push(e);
  // (x, z, 여유 m, 높이 y 가 주어지면 경로 고도가 그 높이 이하일 때만) → 비어 있어야 하면 false
  return (x, z, m = 14, y = null) => {
    for (const [ax, az, bx, bz, ylo, yhi] of L) {
      const dx = bx - ax, dz = bz - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz + 1e-9), 0, 1);
      if (Math.hypot(x - ax - dx * t, z - az - dz * t) < m && (y === null || ylo < y + 30)) return false;
    }
    return true;
  };
}

// ── 구조물 ──
// 바위 기둥(시스택): 울퉁불퉁한 바위 덩어리를 위로 갈수록 가늘게 쌓는다 (충돌은 덩어리마다 구)
export function stack(w, x, y, z, r, h, c = 0x8a8478, o = {}) {
  const n = Math.max(3, Math.round(h / (r * 1.5))), seed = Math.round(x * 3.1 + z * 1.7);
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), rr = r * (1.05 - 0.5 * t) * (0.9 + 0.2 * vnoise(seed + i, 3.3)), hh = (h / n) * 0.8;
    const ox = (vnoise(seed + i * 2, 1.1) - 0.5) * r * 0.35, oz = (vnoise(seed + i * 2, 7.7) - 0.5) * r * 0.35;
    w.blob(x + ox, y + (h / n) * (i + 0.5), z + oz, rr * 1.05, Math.max(hh, rr * 0.7), rr, c, { mat: "std:rock", ry: (seed * 37 + i * 61) % 360, k: i % 3, grad: [0.55, 1.1], ...o });
  }
}

// 자연 아치(바위): 위치 (x,z) 바닥 y, 방향 ry, 폭 span(안쪽), 높이 rise(안쪽 꼭대기), 두께 thick, 깊이 depth
export function rockArch(w, x, y, z, ry, span, rise, thick, depth, c = 0x8f8678, o = {}) {
  const F = frame(x, z, ry), N = 14, hs = span / 2, seed = Math.round(x * 2.3 + z * 1.3);
  for (const s of [-1, 1]) {   // 양쪽 다리
    w.box(F.X(s * (hs + thick / 2), 0), y - 6, F.Z(s * (hs + thick / 2), 0), thick, rise * 0.55 + 6, depth, c, { mat: "std:rock", tile: 9, ry, ...o });
    w.blob(F.X(s * (hs + thick * 0.9), depth * 0.15), y + 1, F.Z(s * (hs + thick * 0.9), depth * 0.15), thick * 0.9, rise * 0.4, depth * 0.55, c, { mat: "std:rock", ry: ry + 20 * s, k: 1, grad: [0.55, 1.1] });
  }
  for (let i = 0; i < N; i++) {   // 윗부분은 타원 호를 따라 기울인 상자 (두께·깊이를 조금씩 다르게)
    const a0 = (i / N) * Math.PI, a1 = ((i + 1) / N) * Math.PI, am = (a0 + a1) / 2;
    const k1 = 0.8 + 0.5 * vnoise(seed + i * 1.9, 5.5), tk = thick * k1;
    const ex = hs + thick / 2, ey = rise - rise * 0.45;
    const cu = Math.cos(am) * ex, cv = rise * 0.55 + Math.sin(am) * ey;
    const du = -Math.sin(am) * ex, dv = Math.cos(am) * ey, len = Math.hypot(du, dv) * (Math.PI / N) * 1.14;
    const tilt = Math.atan2(dv, du) / DEG, dd = depth * (0.82 + 0.3 * vnoise(seed + i, 9.1)) * (1 - 0.1 * Math.sin(am));
    w.box(F.X(-cu, (vnoise(seed + i, 2.2) - 0.5) * 2), y + cv - tk / 2, F.Z(-cu, (vnoise(seed + i, 2.2) - 0.5) * 2), len, tk, dd, c, { mat: "std:rock", tile: 9, ry, rz: -tilt, ...o });
  }
  // 꼭대기에 얹힌 덩어리
  w.blob(F.X(0, 0), y + rise + thick * 0.8, F.Z(0, 0), span * 0.28, thick * 0.9, depth * 0.45, c, { mat: "std:rock", ry: ry + 10, k: 2, grad: [0.55, 1.1] });
}

// 두 점을 잇는 상자(교량 상판·들보): a, b = [x,y,z], 윗면 중심선 기준이 아니라 상자 중심선. width = 가로, thick = 두께
export function beam(w, a, b, width, thick, c = 0x8a909a, o = {}) {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], len = Math.hypot(dx, dy, dz), hd = Math.hypot(dx, dz);
  const ry = Math.atan2(-dz, dx) / DEG, rz = Math.atan2(dy, hd) / DEG;
  return w.box((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - thick / 2, (a[2] + b[2]) / 2, len, thick, width, c, { ry, rz, ...o });
}

// 가는 선(케이블·난간): 충돌 없음
export function wire(w, a, b, r, c = 0x2a2f3a, o = {}) { w.pipe(a[0], a[1], a[2], b[0], b[1], b[2], r, c, { col: false, mat: "std:metal", ...o }); }

// 현수 케이블: 두 탑 꼭대기를 잇는 처진 곡선 + 갑판까지 내려오는 드리운 선
export function cableSpan(w, A, B, sag, deckY, n = 14, r = 0.35, c = 0xd0d4da, hang = true) {
  let prev = null;
  for (let i = 0; i <= n; i++) {
    const t = i / n, x = mix(A[0], B[0], t), z = mix(A[2], B[2], t), y = mix(A[1], B[1], t) - sag * 4 * t * (1 - t);
    const p = [x, y, z];
    if (prev) wire(w, prev, p, r, c);
    if (hang && i > 0 && i < n) wire(w, p, [x, deckY + 0.6, z], 0.1, c);
    prev = p;
  }
}

// 건물: 외벽 소재 + 지붕 테두리 (+ 옥상 발광 테두리)
export function tower(w, x, y, z, sx, sz, h, c = 0x9aa3b2, o = {}) {
  w.box(x, y, z, sx, h, sz, c, { mat: o.mat || "std:facade", tile: o.tile || 22, ao: false, ry: o.ry || 0 });
  w.box(x, y + h, z, sx + 0.8, 0.9, sz + 0.8, o.cap || 0x2c313c, { ry: o.ry || 0 });
  if (o.rim) {
    const F = frame(x, z, o.ry || 0);
    glow(w, x, y + h + 0.95, z, sx + 1, 0.16, 0.2, o.rim, { ry: o.ry || 0 });
    glow(w, F.X(0, sz / 2 + 0.5), y + h + 0.95, F.Z(0, sz / 2 + 0.5), sx + 1, 0.16, 0.2, o.rim, { ry: o.ry || 0 });
  }
  if (modelHigh()) {   // 높음에서만: 옥상 설비함·안테나 (충돌 없음)
    const F = frame(x, z, o.ry || 0), k = Math.round(x * 1.3 + z * 0.7);
    w.box(F.X(sx * 0.18, -sz * 0.15), y + h + 0.9, F.Z(sx * 0.18, -sz * 0.15), sx * 0.3, 2.2, sz * 0.26, 0x4a505c, { ry: o.ry || 0, col: false });
    w.box(F.X(-sx * 0.25, sz * 0.2), y + h + 0.9, F.Z(-sx * 0.25, sz * 0.2), sx * 0.16, 1.4, sz * 0.16, 0x5a606c, { ry: o.ry || 0, col: false });
    if (k % 3 === 0) w.cyl(F.X(-sx * 0.3, -sz * 0.3), y + h + 0.9, F.Z(-sx * 0.3, -sz * 0.3), 0.18, 9, 0x2c313c, { col: false });
  }
}

// 스카이브리지: 두 건물 사이를 잇는 유리 복도 (a, b = 복도 아래 중심선 양 끝). 아랫면은 y, 윗면은 y + hgt
export function skybridge(w, a, b, wd = 7, hgt = 4.6, c = 0x39404e, rim = 0xffd9a0) {
  const dx = b[0] - a[0], dz = b[2] - a[2], len = Math.hypot(dx, dz), ry = Math.atan2(-dz, dx) / DEG, mx = (a[0] + b[0]) / 2, mz = (a[2] + b[2]) / 2, y = a[1];
  w.box(mx, y, mz, len, hgt, wd, c, { mat: "std:panel", tile: 5, ry });
  w.box(mx, y - 1.3, mz, len, 1.3, wd * 0.5, 0x2a2f38, { ry });
  const F = frame(mx, mz, ry);
  for (const s of [-1, 1]) glow(w, F.X(0, s * (wd / 2 + 0.05)), y + hgt * 0.55, F.Z(0, s * (wd / 2 + 0.05)), len - 4, hgt * 0.38, 0.12, rim, { ry });
  glow(w, mx, y + hgt + 0.06, mz, len, 0.1, 0.4, rim, { ry });
}

// 발광 표지 기둥(경로 표시·분위기): 얇은 기둥 + 꼭대기 불빛
export function beacon(w, x, y, z, h, c, r = 0.35) {
  w.cyl(x, y, z, r, h, 0x2c313c, { mat: "std:metal", rt: r * 0.7 });
  glow(w, x, y + h, z, r * 3.2, r * 2.2, r * 3.2, c);
}

// 위에서 내려다보면 코스가 읽히게: 점선 표시 (평면 발광 띠) — 필요한 곳에서만
export const dash = (w, x, y, z, len, ry, c = 0xffffff) => glow(w, x, y, z, len, 0.1, 0.6, c, { ry });

// ── 코스 검사용 곡선 (race.js 와 같은 방식: 게이트 중심을 지나는 centripetal Catmull-Rom) ──
export function curveOf(track, startPos = null) {
  const pts = track.gates.map((g) => new THREE.Vector3(...g.p));
  const loop = track.loop !== false;
  if (!loop && startPos) pts.unshift(new THREE.Vector3(...startPos).add(new THREE.Vector3(0, 1.5, 0)));
  return new THREE.CatmullRomCurve3(pts, loop, "centripetal");
}
