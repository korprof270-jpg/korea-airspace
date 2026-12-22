// 주 비행로 유도등 (맵 공통) — 구역과 구역을 잇는 넓은 비행로를 바닥의 빛 화살과 길가 표지등으로 알려 준다
//  lane(w, pts, o): pts = [[x, z], ...] 비행로 중심선.  o.color 색 · o.step 간격(m, 기본 18) · o.width 비행로 폭(m, 기본 22) · o.up 바닥에서 띄우는 높이(기본 0.3)
//  충돌체는 만들지 않는다(col:false). 지형 높이는 w.h 로 읽으므로 지형을 만든 뒤에 부른다
import * as THREE from "../../vendor/three.module.min.js";

export function lane(w, pts, o = {}) {
  if (w.noLanes) return;   // 지역 맵에 옮겨 심는 중(region/graft.js): 기본맵의 비행로 표시는 옮기지 않는다
  const color = o.color ?? 0x5ff0ff, step = o.step || 18, half = (o.width || 22) / 2, up = o.up ?? 0.3;
  let carry = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1], dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz);
    if (L < 1) continue;
    const ux = dx / L, uz = dz / L, ry = (Math.atan2(ux, uz) * 180) / Math.PI;
    for (let d = carry; d < L; d += step) {
      const x = ax + ux * d, z = az + uz * d, y = Math.max(w.h(x, z), o.minY ?? -1e9) + up;
      if (w.real) {
        // 반실사(네온 시티 '높음'): 굵은 빛 화살·발광 상자 대신 노면에 박힌 가는 표지와 작은 도로 표지등(고정 밝기)
        const dc = (k) => { const c = new THREE.Color(color); return c.multiplyScalar(k); };
        w.box(x + uz * 0.9, y - 0.06, z - ux * 0.9, 0.14, 0.03, 2.4, dc(0.55), { ry: ry + 28, col: false, mat: "glow" });
        w.box(x - uz * 0.9, y - 0.06, z + ux * 0.9, 0.14, 0.03, 2.4, dc(0.55), { ry: ry - 28, col: false, mat: "glow" });
        for (const s of [-1, 1]) { w.box(x + uz * half * s, y - 0.06, z - ux * half * s, 0.28, 0.06, 0.16, 0x23262c, { ry, col: false, mat: "metal" }); w.box(x + uz * half * s, y - 0.03, z - ux * half * s, 0.2, 0.05, 0.03, dc(0.8), { ry, col: false, mat: "glow" }); }
        continue;
      }
      // 가운데 화살(∧ 두 획) + 양쪽 길가 표지
      w.box(x + uz * 0.9, y, z - ux * 0.9, 0.35, 0.08, 2.6, color, { ry: ry + 28, col: false, mat: "glow" });
      w.box(x - uz * 0.9, y, z + ux * 0.9, 0.35, 0.08, 2.6, color, { ry: ry - 28, col: false, mat: "glow" });
      for (const s of [-1, 1]) w.box(x + uz * half * s, y, z - ux * half * s, 0.8, 0.8, 0.8, color, { col: false, mat: "glow" });
    }
    carry = (carry - L) % step; if (carry < 0) carry += step;
  }
}
