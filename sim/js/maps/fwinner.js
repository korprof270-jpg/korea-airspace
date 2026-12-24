// 적함 내부 (함대전 돌입): 격납고 → 통로 셋 → 동력실 → 무너지는 탈출 터널. 전장 밖 먼 곳에 맵과 함께 지어 두고, 돌입할 때 기체를 옮긴다 (modes/fwevents.js)
import * as THREE from "../../vendor/three.module.min.js";
const V3 = THREE.Vector3;
export const INNER = { x: 0, y: 320, z: 2700 };
const at = (x, y, z) => new V3(INNER.x + x, INNER.y + y, INNER.z + z);
export const IN = {
  start: at(0, 6, 30), yaw: 0, core: at(-84, 8, -178), exit: at(-84, 5.5, -322),
  guide: [at(0, 5, 0), at(0, 5, -77), at(-84, 5, -77), at(-84, 5, -150), at(-84, 8, -178)], out: [at(-84, 5.5, -206), at(-84, 5.5, -322)],
  mobs: [at(0, 6, -58), at(-40, 6, -77), at(-84, 6, -120), at(-100, 12, -190), at(-66, 4, -192)],
  tunnel: [at(-84, 5.5, -206), at(-84, 5.5, -322)],
};
export function buildInner(w) {
  const X = INNER.x, Y = INNER.y, Z = INNER.z, W1 = 0x5b6069, W2 = 0x4a4f58, FL = 0x3a3e46, RIB = 0x2b2d33, HOT = 0xff8a3a, o = { mat: "std:corrug", tile: 7 }, fl = { mat: "std:metal", tile: 6 }, g = { mat: "glow", col: false };
  const box = (x0, x1, y0, y1, z0, z1, c, q = o) => w.box(X + (x0 + x1) / 2, Y + y0, Z + (z0 + z1) / 2, x1 - x0, y1 - y0, z1 - z0, c, q);
  // 방: 바닥 · 천장 · 네 벽. op = { n|s|e|w: [가운데, 반폭, 높이] } 뚫린 자리
  const room = (x0, x1, y0, y1, z0, z1, op = {}, c = W1) => {
    box(x0 - 2, x1 + 2, y0 - 2, y0, z0 - 2, z1 + 2, FL, fl); box(x0 - 2, x1 + 2, y1, y1 + 2, z0 - 2, z1 + 2, W2, fl);
    const wall = (sd, a0, a1, mk) => { const p = op[sd]; if (!p) return mk(a0, a1, y0, y1); const [m, h, t] = p; if (m - h > a0) mk(a0, m - h, y0, y1); if (m + h < a1) mk(m + h, a1, y0, y1); if (t < y1) mk(m - h, m + h, t, y1); if (y0 < 0) mk(m - h, m + h, y0, 0); };
    wall("n", x0, x1, (a, b, u, v) => box(a, b, u, v, z0 - 2, z0, c)); wall("s", x0, x1, (a, b, u, v) => box(a, b, u, v, z1, z1 + 2, c));
    wall("w", z0, z1, (a, b, u, v) => box(x0 - 2, x0, u, v, a, b, c)); wall("e", z0, z1, (a, b, u, v) => box(x1, x1 + 2, u, v, a, b, c));
  };
  const D = 7, H = 11;
  room(-15, 15, 0, 16, 0, 38, { n: [0, D, H] });                                  // 격납고
  room(-D, D, 0, H, -70, -2, { n: [0, D, H], s: [0, D, H] });                      // 통로 1
  room(-D, D, 0, H, -84, -72, { s: [0, D, H], w: [-78, 6, H] }, W2);               // 모퉁이
  room(-75, -D - 2, 0, H, -84, -72, { e: [-78, 6, H], w: [-78, 6, H] });           // 통로 2
  room(-91, -77, 0, H, -84, -72, { e: [-78, 6, H], n: [-84, D, H] }, W2);          // 모퉁이
  room(-91, -77, 0, H, -148, -86, { s: [-84, D, H], n: [-84, D, H] });             // 통로 3
  room(-112, -56, -10, 28, -206, -150, { s: [-84, D, H], n: [-84, D, H] }, W2);    // 동력실
  room(-91, -77, 0, H, -330, -208, { s: [-84, D, H] });                            // 탈출 터널
  // 갈비뼈 기둥 · 천장 등 · 바닥의 길 띠
  const ribs = (x, z0, z1) => { for (let z = z0; z > z1; z -= 11) { for (const s of [-1, 1]) box(x + s * D - (s > 0 ? 0.8 : 0), x + s * D + (s > 0 ? 0 : 0.8), 0, H, z - 0.6, z + 0.6, RIB); box(x - D, x + D, H - 0.8, H, z - 0.6, z + 0.6, RIB); box(x - 1.6, x + 1.6, H - 1, H - 0.82, z - 5.5, z - 2, HOT, g); } box(x - 0.14, x + 0.14, 0.02, 0.08, z1, z0, HOT, g); };
  ribs(0, -8, -70); ribs(-84, -92, -148); ribs(-84, -214, -330);
  for (let x = -14; x > -75; x -= 11) { for (const z of [-84, -72.8]) box(x - 0.6, x + 0.6, 0, H, z, z + 0.8, RIB); box(x - 5.5, x - 2, H - 0.3, H - 0.1, -79.4, -76.8, HOT, g); } box(-84, 0, 0.02, 0.08, -78.1, -77.8, HOT, g); box(-0.14, 0.14, 0.02, 0.08, -78, 30, HOT, g);
  // 장애물: 반쯤 닫힌 격벽 · 배관 · 쓰러진 들보
  box(-D, 1.2, 0, H, -24, -22.4, 0x6a5238); box(-1.2, D, 0, H, -46, -44.4, 0x6a5238); box(-D, D, 5.6, H, -63, -61.6, 0x6a5238);
  for (const [x, y] of [[-26, 2.4], [-44, 7.6], [-62, 2.4]]) w.pipe(X + x, Y + y, Z - 84, X + x, Y + y, Z - 72, 1.5, 0x4c4a48, { mat: "std:panel" });
  box(-91, -84.6, 0, H, -104, -102.6, 0x6a5238); box(-83.4, -77, 0, H, -124, -122.6, 0x6a5238); box(-91, -77, 0, 5, -140, -138.8, 0x6a5238);
  for (const [z, s, r] of [[-232, 1, 34], [-254, -1, -30], [-276, 1, 38], [-298, -1, -36]]) w.box(X - 84 + s * 4.4, Y - 1, Z + z, 2.2, 13, 2.2, 0x4a3c30, { ...o, rz: r });
  // 격납고 소품 · 동력실 난간과 기둥
  for (const s of [-1, 1]) for (const z of [8, 20]) { box(s * 12 - 2, s * 12 + 2, 0, 3, z - 2.4, z + 2.4, 0x5c4a34); box(s * 14.7 - 0.2, s * 14.7 + 0.2, 6, 6.5, z - 5, z + 5, HOT, g); }
  for (const [x, z] of [[-106, -156], [-62, -156], [-106, -200], [-62, -200]]) { w.cyl(X + x, Y - 10, Z + z, 2.4, 38, RIB, o); w.cyl(X + x, Y + 6, Z + z, 2.55, 0.8, HOT, g); }
  w.cyl(X - 84, Y - 10, Z - 178, 6.5, 9, 0x3a3432, { ...o, rt: 5 }); w.cyl(X - 84, Y + 18, Z - 178, 5, 10, 0x3a3432, { ...o, rt: 6.5 });
  for (const s of [-1, 1]) box(-84 + s * 20 - 5, -84 + s * 20 + 5, -1, 0, -200, -156, RIB);
  w.box(X - 84, Y + 0.6, Z - 329, 12, 9.6, 0.5, 0xbfe4ff, g);   // 바깥으로 트인 끝
}
