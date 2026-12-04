// 네온 시티 외곽(city_r1) 공용 도구: 배치 단축 함수, 곡선 램프, 트럭·탱크로리, 송전탑, 비워 둘 곳 검사
//  색·재질·간판 도구는 기본맵 키트(city-kit.js)를 그대로 쓴다 — 도심과 한 세계처럼 보이게
import * as THREE from "../../../vendor/three.module.min.js";
import { DEG, MAG, CYA, YEL, GRN, ORG, RED, WARM, WHT, NEON, TRS, G, bar } from "../city-kit.js";

export const COOL = [0x6f7a8c, 0x5d6678, 0x66758a, 0x566a7a, 0x4f5a70, 0x7a8496], MID = [0x7a7384, 0x80796e, 0x6c7480, 0x77706a];
export const BOXC = [0xb5452f, 0x2f6fa0, 0x3d8a5a, 0xd9d9d9, 0xc9a23a, 0x7a4a9a, 0x2b6f6a];
export const CARS = [0xb33a3a, 0x2f5fa0, 0xd9d9d9, 0x2b2b2b, 0xc9a23a, 0x3d8a5a];
export const ASPH = 0x34373f, ROAD = 0x3a3d46, PAD = 0x464a54;
export const glow = (w, x, y, z, sx, sy, sz, c, o) => w.box(x, y, z, sx, sy, sz, c, { mat: "glow", col: false, ...o });
export const P = (w, x, y, z, sx, sy, sz, c, o) => w.box(x, y, z, sx, sy, sz, c, { col: false, ...o });
export const conc = (w, x, y, z, sx, sy, sz, c = 0x4a4f5a, o) => w.box(x, y, z, sx, sy, sz, c, { mat: "std:concrete", tile: 6, ...o });
export const lit = (w, x, y, z, sx, sy, sz, c, o) => w.box(x, y, z, sx, sy, sz, c, { mat: "lit:facadelit", tile: 24, ao: false, ...o });
export const dim = (c, k) => new THREE.Color(c).multiplyScalar(k).getHex();
export const pick = (w, a) => a[(w.rand() * a.length) | 0];
// 바닥 포장(충돌 없음, 윗면 0.18)
export const pave = (w, x, z, sx, sz, c = PAD, tex = "concrete", y = 0) => P(w, x, y, z, sx, 0.18, sz, c, { mat: "std:" + tex, tile: 5, ao: false });

// 비워 둘 곳: 주 비행로 띠(양옆 11m)와 작전 구역 원 — 흩어 놓는 소품(나무·가로등·차)이 막지 않게
export function keeper(lanes, zones) {
  const segs = [];
  for (const L of lanes) for (let i = 1; i < L.length; i++) segs.push([L[i - 1][0], L[i - 1][1], L[i][0], L[i][1]]);
  const sd = (x, z, s) => { const dx = s[2] - s[0], dz = s[3] - s[1], L2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - s[0]) * dx + (z - s[1]) * dz) / L2)); return Math.hypot(x - s[0] - dx * t, z - s[1] - dz * t); };
  return {
    lane: (x, z, r = 0) => segs.some((s) => sd(x, z, s) < 11 + r),
    zone: (x, z, r = 0) => zones.some((q) => Math.hypot(x - q.x, z - q.z) < q.r + r),
    free(x, z, r = 0) { return !this.lane(x, z, r) && !this.zone(x, z, r); },
  };
}

// 곡선 고가 램프: 중심 (cx,cz), 반경 R, 각 a0→a1(도, 점 = (cx + R cos a, cz + R sin a)), 높이 y0→y1(상판 윗면), 폭 wd
//  cols: 기둥을 세울 각도 목록. 상판·난간·난간 불빛 띠는 조각마다 상자 하나씩(자동 병합), 충돌은 조각 상자
export function arcRamp(w, cx, cz, R, a0, a1, y0, y1, wd, o = {}) {
  const n = Math.max(6, Math.ceil(Math.abs(a1 - a0) / 6)), th = 1.3, col = o.color ?? 0x474c57, lc = o.light ?? ORG;
  const pt = (a) => [cx + Math.cos(a * DEG) * R, cz + Math.sin(a * DEG) * R];
  for (let i = 0; i < n; i++) {
    const t0 = i / n, t1 = (i + 1) / n, aa = a0 + (a1 - a0) * t0, ab = a0 + (a1 - a0) * t1;
    const [ax, az] = pt(aa), [bx, bz] = pt(ab), ya = y0 + (y1 - y0) * t0, yb = y0 + (y1 - y0) * t1;
    const dx = bx - ax, dz = bz - az, hl = Math.hypot(dx, dz), len = hl * 1.06, ry = Math.atan2(dx, dz) / DEG, rx = Math.atan2(-(yb - ya), hl) / DEG;
    const mx = (ax + bx) / 2, mz = (az + bz) / 2, my = (ya + yb) / 2;
    w.box(mx, my - th, mz, wd, th, len, col, { ry, rx, mat: "std:concrete", tile: 6 });
    P(w, mx, my - 0.02, mz, wd - 1.2, 0.05, len, 0x2e3138, { ry, rx, mat: "std:wetasphalt", tile: 9 });
    const nx = Math.cos(ry * DEG), nz = -Math.sin(ry * DEG);           // 진행 방향의 오른쪽(상판 폭 방향)
    for (const s of [-1, 1]) {
      const ex = mx + nx * s * (wd / 2 - 0.2), ez = mz + nz * s * (wd / 2 - 0.2);
      w.box(ex, my, ez, 0.4, 0.95, len, 0x6a7080, { ry, rx });
      glow(w, ex, my + 0.95, ez, 0.12, 0.08, len, dim(lc, 0.8), { ry, rx });
    }
    if (i % 2 === 0) glow(w, mx, my - th - 0.06, mz, wd * 0.5, 0.06, 0.3, dim(CYA, 0.55), { ry, rx });   // 밑면 표지 불빛
  }
  for (const a of o.cols || []) {
    const t = (a - a0) / (a1 - a0), [x, z] = pt(a), y = y0 + (y1 - y0) * t - th;
    w.pipe(x, 0, z, x, y, z, 1.1, 0x5a606c, { mat: "std" });
    w.box(x, y - 1.2, z, wd * 0.8, 1.2, 2.4, 0x5a606c, { ry: -a, mat: "std:concrete", tile: 4 });
  }
}

// 세미 트레일러 트럭: (x,z) 중심, ry 방향(0 = +z 로 머리), 트레일러 길이 len, c 트레일러 색. 충돌은 몸통 상자 둘
export function truck(w, x, z, ry, c, o = {}) {
  const len = o.len ?? 12, s = Math.sin(ry * DEG), k = Math.cos(ry * DEG), y = o.y ?? 0.18;
  const at = (d) => [x + s * d, z + k * d];
  const [tx, tz] = at(-1.5);
  w.box(tx, y + 1.1, tz, 2.5, 2.9, len, c, { ry, mat: "std:corrug", tile: 2 });
  P(w, tx, y + 0.3, tz, 2.2, 0.8, len - 1, 0x1c1f26, { ry });
  const [hx, hz] = at(len / 2 + 0.4);
  w.box(hx, y + 0.3, hz, 2.4, 3.0, 2.6, o.cab ?? 0xd9d9d9, { ry, mat: "paint" });
  P(w, hx + s * 1.33, y + 2.0, hz + k * 1.33, 2.1, 0.9, 0.06, 0x1c2430, { ry });
  if (o.lights !== false) { glow(w, hx + s * 1.34, y + 0.9, hz + k * 1.34, 2.0, 0.18, 0.05, dim(WARM, 0.9), { ry }); glow(w, tx - s * (len / 2 + 0.03), y + 1.4, tz - k * (len / 2 + 0.03), 2.2, 0.14, 0.05, dim(RED, 0.8), { ry }); }
}
// 탱크로리(연료 운반차): 원통 탱크 + 머리. 탱크 윗면 높이 ≈ 3.7
export function tanker(w, x, z, ry, o = {}) {
  const s = Math.sin(ry * DEG), k = Math.cos(ry * DEG), y = o.y ?? 0.18, len = 10.5;
  const m = TRS(x - s * 1.2, y + 2.15, z - k * 1.2, ry, 1.25, len, 1.25, 90);
  w.mesh(G.cyl(12), m, o.color ?? 0xdfe3ea, "paint");
  w.col.addCapsule(new THREE.Vector3(x - s * 6, y + 2.15, z - k * 6), new THREE.Vector3(x + s * 3.6, y + 2.15, z + k * 3.6), 1.3);
  P(w, x - s * 1.2, y + 0.5, z - k * 1.2, 1.8, 0.4, len, 0x23262c, { ry });
  glow(w, x - s * 1.2, y + 2.1, z - k * 1.2, 2.56, 0.16, len * 0.92, dim(o.band ?? ORG, 0.75), { ry });
  const hx = x + s * 5.4, hz = z + k * 5.4;
  w.box(hx, y + 0.3, hz, 2.4, 2.9, 2.4, o.cab ?? 0xb33a3a, { ry, mat: "paint" });
  glow(w, hx + s * 1.23, y + 0.9, hz + k * 1.23, 2.0, 0.18, 0.05, dim(WARM, 0.9), { ry });
  for (const e of [-1, 1]) P(w, x - s * 1.2 + k * e * 0.2, y + 3.35, z - k * 1.2 - s * e * 0.2, 0.08, 0.5, 6, 0x8a909c, { ry });
}

// 고압 송전탑(격자): (x,z), 높이 h, 팔(높이·반 길이) 목록 arms. 충돌은 몸통 캡슐 넷 + 팔 캡슐. 반환: 팔 끝 점 [[x,y,z], ...]
export function pylon(w, K, x, z, h, arms, o = {}) {
  const ry = o.ry || 0, c = o.color ?? 0x8a93a3, s = Math.sin(ry * DEG), k = Math.cos(ry * DEG);
  const hw = (y) => 5 * Math.pow(1 - y / h, 1.25) + 0.8, LV = [0, h * 0.22, h * 0.42, h * 0.6, h * 0.76, h * 0.9, h];
  for (let i = 0; i < LV.length - 1; i++) {
    const y0 = LV[i], y1 = LV[i + 1], a = hw(y0), b = hw(y1);
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      bar(w, x + sx * a, y0, z + sz * a, x + sx * b, y1, z + sz * b, 0.22, c, "paint", 4);
      bar(w, x + sx * a, y0, z + sz * a, x - sz * b, y1, z + sx * b, 0.08, c, "paint", 3);
      if (i < 3) w.col.addCapsule(new THREE.Vector3(x + sx * a, y0, z + sz * a), new THREE.Vector3(x + sx * b, y1, z + sz * b), 0.5);
    }
  }
  w.col.addCapsule(new THREE.Vector3(x, h * 0.42, z), new THREE.Vector3(x, h, z), hw(h * 0.42) * 0.9);
  const tips = [];
  for (const [y, L] of arms) {
    const ax = k * L, az = -s * L;   // 팔은 ry 에 수직(전선 방향이 ry)
    bar(w, x - ax, y, z - az, x + ax, y, z + az, 0.32, c, "paint", 4);
    bar(w, x - ax, y, z - az, x, y + 2.6, z, 0.1, c, "paint", 3); bar(w, x + ax, y, z + az, x, y + 2.6, z, 0.1, c, "paint", 3);
    w.col.addCapsule(new THREE.Vector3(x - ax, y, z - az), new THREE.Vector3(x + ax, y, z + az), 0.45);
    for (const e of [-1, 1]) {
      const tx = x + ax * e * 0.96, tz = z + az * e * 0.96;
      w.mesh(G.cyl(6), TRS(tx, y - 1.6, tz, 0, 0.22, 3.0, 0.22), 0xc7d4e0, "paint");                  // 애자
      glow(w, tx, y - 3.3, tz, 0.36, 0.36, 0.36, dim(CYA, 0.7));
      tips.push([tx, y - 3.2, tz]);
    }
  }
  K.beacons.push([x, h + 0.8, z, 0.55]);
  return tips;
}
// 두 점 사이 늘어진 전선(장식): 꺾은선 n 조각
export function wire(w, a, b, sag, color = 0x1a1d24, n = 8) {
  let px = a[0], py = a[1], pz = a[2];
  for (let i = 1; i <= n; i++) {
    const t = i / n, x = a[0] + (b[0] - a[0]) * t, z = a[2] + (b[2] - a[2]) * t, y = a[1] + (b[1] - a[1]) * t - Math.sin(t * Math.PI) * sag;
    bar(w, px, py, pz, x, y, z, 0.06, color, "paint", 3);
    px = x; py = y; pz = z;
  }
}

// 창문 빛 건물(옥상 난간·네온 테두리·세로 간판) — 기본맵 city-outer.js 의 bldg 와 같은 모양
export function bldg(w, K, x, z, sx, sz, h, c, o = {}) {
  const r = w.rand;
  lit(w, x, o.y || 0, z, sx, h, sz, c, { col: o.col !== false });
  P(w, x, (o.y || 0) + h, z, sx + 0.6, 0.7, sz + 0.6, 0x343943);
  if (o.plain) return;
  const nc = o.neon ?? pick(w, NEON), y0 = o.y || 0;
  if (r() < 0.5) for (const e of [-1, 1]) { glow(w, x, y0 + h + 0.5, z + e * sz * 0.485, sx * 0.97, 0.25, 0.25, nc); glow(w, x + e * sx * 0.485, y0 + h + 0.5, z, 0.25, 0.25, sz * 0.97, nc); }
  if (r() < 0.45) { const e = r() < 0.5 ? 1 : -1, sh = Math.min(h * 0.4, 14); if (r() < 0.5) glow(w, x + e * (sx / 2 + 0.25), y0 + h * 0.45, z, 0.4, sh, 2.2, nc); else glow(w, x, y0 + h * 0.45, z + e * (sz / 2 + 0.25), 2.2, sh, 0.4, nc); }
  if (r() < 0.6) P(w, x + (r() - 0.5) * Math.max(0, sx - 9), y0 + h + 0.7, z + (r() - 0.5) * Math.max(0, sz - 9), 3 + r() * 3, 1.4 + r() * 1.4, 3 + r() * 3, 0x5a616c);
  if (h > 46 && K) K.beacons.push([x, y0 + h + 2, z, 0.7]);
}
// 골함석 창고(박공 없이 평지붕 + 지붕 띠): 하역문 불빛을 한 면(face: 0 +z · 1 +x · 2 -z · 3 -x)에
export function shed(w, x, z, sx, sz, h, c, o = {}) {
  w.box(x, 0.18, z, sx, h, sz, c, { mat: "std:corrug", tile: 4, col: o.col !== false });
  P(w, x, 0.18 + h, z, sx + 0.6, 0.6, sz + 0.6, 0x2c3138);
  if (o.band) glow(w, x, h - 0.4, z + sz / 2 + 0.06, sx * 0.96, 0.22, 0.1, o.band), glow(w, x, h - 0.4, z - sz / 2 - 0.06, sx * 0.96, 0.22, 0.1, o.band);
  const f = o.face ?? -1, doors = o.doors ?? 0;
  if (f < 0 || !doors) return;
  const along = f % 2 === 0 ? sx : sz, step = along / doors;
  for (let i = 0; i < doors; i++) {
    const t = -along / 2 + step * (i + 0.5);
    const [dx, dz] = f === 0 ? [t, sz / 2 + 0.06] : f === 2 ? [t, -sz / 2 - 0.06] : f === 1 ? [sx / 2 + 0.06, t] : [-sx / 2 - 0.06, t];
    const [wx, wz] = f % 2 === 0 ? [Math.min(4.2, step * 0.7), 0.1] : [0.1, Math.min(4.2, step * 0.7)];
    glow(w, x + dx, 1.2, z + dz, wx, 3.6, wz, dim(o.door ?? WARM, 0.42));
    const px = f === 1 ? 4 : f === 3 ? -4 : 0, pz = f === 0 ? 4 : f === 2 ? -4 : 0;
    w.pool(x + dx + px, 0.22, z + dz + pz, 4.5, o.door ?? WARM, 0.3);
  }
}

export { DEG, MAG, CYA, YEL, GRN, ORG, RED, WARM, WHT, NEON };
