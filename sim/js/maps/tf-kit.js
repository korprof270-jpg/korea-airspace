// 팀 파이트 전용 맵 공용 도구: 좌우(x) 대칭 배치 · 팀 색 고르기 · 바닥 고리
//  팀 0(청) = 서쪽(x < 0), 팀 1(홍) = 동쪽(x > 0). 모든 구조물은 x=0 면을 기준으로 거울 대칭이라 두 팀이 같은 조건이다
import * as THREE from "../../vendor/three.module.min.js";

export const BLU = 0x2f8cff, RED = 0xff2d3d, CYA = 0x21d4fd, AMB = 0xffb02e, WHT = 0xdfe8ff;

export function tfKit(w) {
  // 색이 [서쪽색, 동쪽색] 배열이면 놓는 쪽에 따라 고른다
  const side = (x, c) => (Array.isArray(c) ? (x < 0 ? c[0] : c[1]) : c);
  const put = (x, y, z, sx, sy, sz, c, o = {}) => w.box(x, y, z, sx, sy, sz, side(x, c), o);
  const flip = (o) => (o.ry ? { ...o, ry: -o.ry } : o);
  // M: x 거울 (x=0 이면 한 번만) · Q: x 와 z 모두 거울 (네 벌)
  const M = (x, y, z, sx, sy, sz, c, o = {}) => { put(x, y, z, sx, sy, sz, c, o); if (Math.abs(x) > 0.01) put(-x, y, z, sx, sy, sz, c, flip(o)); };
  const Q = (x, y, z, sx, sy, sz, c, o = {}) => {
    M(x, y, z, sx, sy, sz, c, o);
    if (Math.abs(z) > 0.01) M(x, y, -z, sx, sy, sz, c, flip(o));
  };
  const glow = (x, y, z, sx, sy, sz, c, o = {}) => put(x, y, z, sx, sy, sz, c, { mat: "glow", col: false, ao: false, ...o });
  const Mg = (x, y, z, sx, sy, sz, c, o) => { glow(x, y, z, sx, sy, sz, c, o); if (Math.abs(x) > 0.01) glow(-x, y, z, sx, sy, sz, c, o && o.ry ? flip(o) : o); };
  const Qg = (x, y, z, sx, sy, sz, c, o) => { Mg(x, y, z, sx, sy, sz, c, o); if (Math.abs(z) > 0.01) Mg(x, y, -z, sx, sy, sz, c, o && o.ry ? flip(o) : o); };
  // 바닥에 깐 빛나는 고리 (R 안쪽 반경, 폭 t)
  const floorRing = (x, z, R, c, t = 0.5, y = 0.1) => {
    const g = new THREE.RingGeometry(R - t, R + t, 96); g.rotateX(-Math.PI / 2);
    w.mesh(g, new THREE.Matrix4().makeTranslation(x, y, z), c, "glow"); g.dispose();
  };
  const cyl = (x, y, z, r, h, c, o = {}) => { w.cyl(x, y, z, r, h, side(x, c), o); if (Math.abs(x) > 0.01) w.cyl(-x, y, z, r, h, side(-x, c), o); };
  const cylQ = (x, y, z, r, h, c, o = {}) => { cyl(x, y, z, r, h, c, o); if (Math.abs(z) > 0.01) cyl(x, y, -z, r, h, c, o); };
  return { side, put, M, Q, glow, Mg, Qg, floorRing, cyl, cylQ };
}

// 맵 정의의 tf.pads 같은 목록을 x 거울로 늘린다 (x=0 은 한 번만)
export const mirrorList = (list, z2 = false) => {
  const out = [];
  for (const it of list) {
    const [x, y, z] = it.p;
    const zs = z2 && Math.abs(z) > 0.01 ? [z, -z] : [z];
    for (const zz of zs) {
      out.push({ ...it, p: [x, y, zz] });
      if (Math.abs(x) > 0.01) out.push({ ...it, p: [-x, y, zz] });
    }
  }
  return out;
};
