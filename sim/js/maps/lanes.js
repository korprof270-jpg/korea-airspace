// 주 비행로 유도등 (맵 공통) — 구역과 구역을 잇는 넓은 비행로를 바닥의 빛 화살과 길가 표지등으로 알려 준다
//  lane(w, pts, o): pts = [[x, z], ...] 비행로 중심선.  o.color 색 · o.step 간격(m, 기본 18) · o.width 비행로 폭(m, 기본 22) · o.up 바닥에서 띄우는 높이(기본 0.3)
//  충돌체는 만들지 않는다(col:false). 지형 높이는 w.h 로 읽으므로 지형을 만든 뒤에 부른다
export function lane(w, pts, o = {}) {
  const color = o.color ?? 0x5ff0ff, step = o.step || 18, half = (o.width || 22) / 2, up = o.up ?? 0.3;
  let carry = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1], dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz);
    if (L < 1) continue;
    const ux = dx / L, uz = dz / L, ry = (Math.atan2(ux, uz) * 180) / Math.PI;
    for (let d = carry; d < L; d += step) {
      const x = ax + ux * d, z = az + uz * d, y = Math.max(w.h(x, z), o.minY ?? -1e9) + up;
      // 가운데 화살(∧ 두 획) + 양쪽 길가 표지
      w.box(x + uz * 0.9, y, z - ux * 0.9, 0.35, 0.08, 2.6, color, { ry: ry + 28, col: false, mat: "glow" });
      w.box(x - uz * 0.9, y, z + ux * 0.9, 0.35, 0.08, 2.6, color, { ry: ry - 28, col: false, mat: "glow" });
      for (const s of [-1, 1]) w.box(x + uz * half * s, y, z - ux * half * s, 0.8, 0.8, 0.8, color, { col: false, mat: "glow" });
    }
    carry = (carry - L) % step; if (carry < 0) carry += step;
  }
}
