// 맵: 변경 지대 (서바이벌 전용 · 단일 맵) — 400 x 260 m, 팀 파이트 전용 맵(180 x 116 m)의 약 5배 넓이
//  · 서쪽 끝: 청팀 출격장 / 동쪽 끝: 홍팀 출격장
//  · 가운데를 남북으로 가르는 마른 강바닥(깊이 5 m)과 그 위의 큰 다리
//  · 서쪽 가운데: 폐허 마을(건물군 · 안뜰 · 급수탑) / 남동: 암반 협곡(높이 22~34 m 암반 사이 좁은 길 · 막다른 골)
//  · 북쪽: 언덕 둘(분화구 꼭대기 · 소나무 숲 비탈) · 통신소(58 m 철탑) / 동쪽: 유류 탱크 단지 · 격납고 둘 / 남쪽: 채석장 구덩이
//  · 숨은 적 기지 후보 자리 9곳(tf.sites) — 모드(modes/svhunt.js)가 판마다 3곳을 골라 위장 덮개를 놓는다. 모두 청팀 출격장에서 140 m 이상
//  바닥은 지형(언덕·강바닥·구덩이)이고 건물·암반·구조물은 재질별로 한 덩어리에 합쳐진다(그리기 호출은 작은 맵과 같은 수준)
import * as THREE from "../../vendor/three.module.min.js";
import { tfKit, BLU, RED, CYA, AMB } from "./tf-kit.js";

export const HX = 200, HZ = 130;
const STONE = 0x8d897c, DARKST = 0x5c5a54, METAL = 0x4c535c, RUST = 0x8a5a3c, ROCK = 0x9a8468, ROCK2 = 0x7c6a54, ROCKL = 0xb09a7a, WOOD = 0x6a5236, PANEL = 0x6c7684;

const G = (x, z, cx, cz, s) => Math.exp(-((x - cx) * (x - cx) + (z - cz) * (z - cz)) / (2 * s * s));
const sm = (t) => { t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); };
export const riverX = (z) => 22 + 12 * Math.sin(z * 0.028);
// 지형 높이: 가운데 평지(0) + 언덕 · 분화구 · 채석장 구덩이 · 마른 강바닥. 경기 구역 밖은 둔덕으로 솟는다
export function height(x, z) {
  let h = 26 * G(x, z, -60, 95, 30) - 8 * G(x, z, -60, 95, 9);     // 북서 언덕 + 꼭대기 분화구
  h += 20 * G(x, z, 34, 108, 26);                                    // 북쪽 언덕 (남쪽 비탈에 소나무 숲)
  h += 18 * G(x, z, -128, -92, 30) + 8 * G(x, z, -118, 62, 24);      // 서쪽 둔덕 둘 (청팀 쪽 엄폐)
  h += 12 * G(x, z, 150, 40, 20);                                    // 동쪽 둔덕
  h -= 9 * G(x, z, -15, -98, 15);                                    // 채석장
  const rz = sm(1 - (Math.abs(z) - 72) / 30);
  if (rz > 0) h -= 5 * rz * sm(1 - (Math.abs(x - riverX(z)) - 6) / 10);   // 강바닥: 바닥 폭 12 m, 둑 10 m
  const e = Math.max(Math.abs(x) - HX, Math.abs(z) - HZ) - 8;
  if (e > 0) h += Math.min(64, Math.pow(e, 1.16) * 0.3 * (0.6 + 0.4 * Math.sin(x * 0.021 + 1.3) * Math.sin(z * 0.017 + 0.4)));
  return h;
}

// 숨은 기지 후보 자리: [x, z, 포탑이 서는 축(도)]
export const SITES = [
  [-34, -37, 90],    // 마을 안뜰
  [130, -104, 90],   // 협곡 막다른 골
  [22, 0, 90],       // 다리 밑 강바닥
  [95, 15, 90],      // 유류 탱크 사이
  [158, 97, 0],      // 격납고 안
  [-15, -98, 45],    // 채석장 바닥
  [70, 62, 0],       // 소나무 숲 빈터
  [-60, 95, 0],      // 언덕 분화구
  [0, 58, 0],        // 통신소 뒤뜰
];

function build(w) {
  const K = tfKit(w), { M, Mg, floorRing } = K;
  const c0 = new THREE.Color(0x7c8a52), c1 = new THREE.Color(0x9a8a62), c2 = new THREE.Color(0xb8a880), c3 = new THREE.Color(0x8a867c), c = new THREE.Color();
  w.terrain(height, (x, y, z, slope) => {
    c.copy(c0).lerp(c1, sm(y / 24));
    if (y < -0.6) c.lerp(Math.hypot(x + 15, z + 98) < 34 ? c3 : c2, sm(-y / 3));
    const n = Math.sin(x * 0.043 + 0.7) * Math.sin(z * 0.037 + 1.9);
    c.multiplyScalar(1 + n * 0.07 - slope * 0.2);
    return c.getHex();
  }, { seg: w.quality === "low" ? 120 : w.quality === "high" ? 200 : 160, flat: "grass", flatTint: "1.06, 1.0, 0.86", rockTint: "1.05, 0.92, 0.76", rockLo: 0.3, rockHi: 0.55 });
  const H = (x, z) => w.h(x, z);
  const con = (x, y, z, sx, sy, sz, col = STONE, o) => w.box(x, y, z, sx, sy, sz, col, { mat: "std:concrete", tile: 4, ...o });
  const rock = (x, y, z, sx, sy, sz, col = ROCK, o) => w.box(x, y, z, sx, sy, sz, col, { mat: "std:rock", tile: 9, ...o });
  const pan = (x, y, z, sx, sy, sz, col = PANEL, o) => w.box(x, y, z, sx, sy, sz, col, { mat: "std:panel", tile: 4, ...o });
  const glow = (x, y, z, sx, sy, sz, col, o) => w.box(x, y, z, sx, sy, sz, col, { mat: "glow", col: false, ao: false, ...o });

  // ── 보이지 않는 경계 ──
  const inv = (cx, cy, cz, hx, hy, hz) => w.col.addBox(new THREE.Vector3(cx, cy, cz), new THREE.Vector3(hx, hy, hz), null, "bound");
  inv(0, 40, HZ + 1.5, HX + 4, 50, 1.5); inv(0, 40, -HZ - 1.5, HX + 4, 50, 1.5);
  inv(HX + 1.5, 40, 0, 1.5, 50, HZ + 4); inv(-HX - 1.5, 40, 0, 1.5, 50, HZ + 4);
  inv(0, 80, 0, HX + 4, 1.5, HZ + 4);

  // ── 출격장 (서: 청 · 동: 홍) ──
  M(178, 0, 0, 30, 0.3, 36, 0x4a4c50, { mat: "std:concrete", tile: 6, col: false });
  floorRing(178, 0, 9, RED, 0.35, 0.42); floorRing(-178, 0, 9, BLU, 0.35, 0.42);
  floorRing(178, 0, 4.5, 0xffffff, 0.2, 0.43); floorRing(-178, 0, 4.5, 0xffffff, 0.2, 0.43);
  M(194, 0, 0, 2, 11, 40, DARKST, { mat: "std:concrete", tile: 4 });
  Mg(192.9, 3, 0, 0.2, 6, 28, [BLU, RED]);
  for (const z of [-19, 19]) { M(180, 0, z, 26, 6, 1.8, STONE, { mat: "std:concrete", tile: 4 }); Mg(180, 6.05, z, 26, 0.16, 0.5, [BLU, RED]); }
  for (const z of [-14, 14]) { K.cyl(163, 0, z, 1.2, 13, DARKST, { mat: "std:concrete", tile: 3 }); Mg(163, 13.05, z, 2.6, 0.2, 2.6, [BLU, RED]); }
  for (const s of [-1, 1]) for (const [dx, dz, ry] of [[-22, 30, 20], [-30, -32, -35], [-12, -40, 80]]) w.container(s * (178 + dx), 0.2, dz, ry * s, s < 0 ? 0x3c5a80 : 0x804038);

  // ── 큰 다리 (z = 0, 강바닥 위 7 m) ──
  const bx = riverX(0);
  con(bx, 7, 0, 60, 1.1, 11, STONE);
  for (const dz of [-5.2, 5.2]) con(bx, 8.1, dz, 60, 1.1, 0.5, DARKST);
  for (const dx of [-16, 16]) con(bx + dx, H(bx + dx, 0), 0, 3, 7 - H(bx + dx, 0), 9, DARKST);
  for (const s of [-1, 1]) con(bx + s * 36, 0, 0, 14, 4, 11, STONE, { rz: -s * 24 });   // 진입 경사
  for (const dx of [-24, 0, 24]) for (const dz of [-5.2, 5.2]) { w.cyl(bx + dx, 8.1, dz, 0.2, 5, METAL, { col: false, mat: "paint" }); glow(bx + dx, 13.1, dz, 0.7, 0.2, 0.7, AMB); }
  glow(bx, 6.9, 0, 56, 0.1, 0.3, CYA);

  // ── 폐허 마을 (x -92..-12, z -76..6): 3 x 4 칸, 길 폭 10~12 m ──
  const TXS = [-82, -58, -34, -10], TZS = [-62, -35, -8];
  const TH = [[18, 30, 14, 22], [26, 12, 0, 34], [14, 0, 24, 16]], TC = [0x9a968a, 0x8a8f98, 0xa39480, 0x7f8790];
  TZS.forEach((z, r) => TXS.forEach((x, q) => {
    const hgt = TH[r][q];
    if (hgt) w.building(x, z, 14, 16, hgt, TC[(r + q) % 4], { roof: (r + q) % 2 === 0 });
  }));
  // 안뜰 (-34, -35): 세 면 벽 + 모서리 기둥, 남쪽이 열려 있다
  con(-34, 0, -26.4, 17, 9, 1.2, STONE); con(-42.4, 0, -35, 1.2, 9, 16, STONE); con(-25.6, 0, -35, 1.2, 7, 16, STONE);
  con(-42.4, 0, -44.4, 4, 5, 1.2, DARKST); con(-25.6, 0, -44.4, 4, 3.5, 1.2, DARKST);
  // 광장 (-58, -8): 분수 · 급수탑
  w.cyl(-58, 0, -8, 4.2, 1.2, STONE, { mat: "std:concrete", tile: 3 }); w.cyl(-58, 0, -8, 0.9, 4.6, STONE, { mat: "std:concrete", tile: 3 });
  for (const [dx, dz] of [[-2.4, -2.4], [2.4, -2.4], [-2.4, 2.4], [2.4, 2.4]]) w.cyl(-10 + dx, 22.7, -62 + dz, 0.35, 8, METAL, { mat: "paint" });
  w.cyl(-10, 30.7, -62, 4.4, 6, RUST, { mat: "std:corrug", tile: 3 }); w.cone(-10, 36.7, -62, 4.8, 2.4, 0x6a4a34, { mat: "std", col: false });
  // 무너진 담 · 잔해 (길가 엄폐)
  for (const [x, z, len, hh, ry] of [[-70, -48, 9, 3, 0], [-46, -21, 7, 2.4, 90], [-22, -49, 8, 3.4, 0], [-94, -22, 10, 4, 90], [-70, 4, 12, 3, 8], [-22, 4, 9, 2.6, -6]]) con(x, 0, z, len, hh, 1.2, DARKST, { ry });
  for (const [x, z] of [[-70, -62], [-46, -62], [-70, -35], [-46, -8], [-22, -22]]) w.lamp(x, z, 7, 0xffe2a8, 0);

  // ── 암반 협곡 (남동 x 44..166, z -124..-44): 암반 사이 좁은 길, 동쪽 끝은 막다른 골 ──
  const MESA = [[62, -104, 36, 30, 30, ROCK], [103, -108, 34, 24, 26, ROCK2], [152, -104, 26, 34, 30, ROCK], [70, -64, 42, 22, 24, ROCK2], [120, -66, 40, 26, 28, ROCK], [162, -62, 20, 20, 24, ROCK2]];
  for (const [x, z, sx, sy, sz, col] of MESA) {
    rock(x, 0, z, sx, sy, sz, col);
    rock(x - sx * 0.12, sy, z + sz * 0.1, sx * 0.62, 5 + (sx % 5), sz * 0.6, ROCKL);
    rock(x + sx * 0.5, 0, z - sz * 0.2, 5, sy * 0.5, sz * 0.5, col, { ry: 12 });
  }
  rock(130, 0, -123, 44, 28, 8, ROCK2);                 // 막다른 골의 뒷벽
  rock(130, 22, -112, 18, 3, 14, ROCKL);                // 골 위 처마 (위에서 잘 안 보인다)
  rock(91, 16, -86, 6, 3, 22, ROCKL);                   // 자연 아치 둘
  rock(140, 18, -84, 5, 3, 20, ROCKL);
  for (const [x, z, r, hh] of [[48, -84, 2.6, 16], [84, -46, 2.2, 12], [144, -46, 3, 20], [170, -84, 2.4, 14], [98, -84, 1.8, 9]]) w.cyl(x, 0, z, r, hh, ROCK, { rt: r * 0.6, mat: "std:rock", tile: 8 });

  // ── 유류 탱크 단지 (동쪽 x 70..120, z -8..60) ──
  for (const x of [82, 108]) for (const z of [4, 26, 48]) {
    w.cyl(x, 0, z, 7, 11, (x + z) % 3 ? 0xb8bcc0 : 0xa8a49a, { mat: "std:panel", tile: 5 });
    w.cyl(x, 11, z, 7.2, 0.5, METAL, { col: false, mat: "paint" });
    w.cyl(x, 11.5, z, 2, 0.8, METAL, { col: false, mat: "paint" });
  }
  w.pipe(82, 9, 4, 82, 9, 48, 0.5, RUST); w.pipe(108, 9, 4, 108, 9, 48, 0.5, RUST);
  w.pipe(82, 9, 37, 108, 9, 37, 0.5, RUST);
  pan(120, 0, 26, 6, 5, 10, 0x59616c); pan(70, 0, 40, 8, 4, 6, 0x59616c);
  for (const [x, z] of [[70, 4], [120, 4], [70, 56], [120, 56]]) w.lamp(x, z, 9, 0xffe2a8, 45);

  // ── 격납고 둘 (북동 x 116..170, z 86..108): 남쪽이 열린 창고 ──
  for (const x of [128, 158]) {
    pan(x, 0, 107, 24, 14, 1, 0x5d6672); pan(x - 12, 0, 97, 1, 14, 20, 0x5d6672); pan(x + 12, 0, 97, 1, 14, 20, 0x5d6672);
    w.box(x, 14, 97, 25.4, 1, 21.4, 0x4a525c, { mat: "std:corrug", tile: 4 });
    glow(x, 13.7, 87.2, 22, 0.25, 0.25, AMB);
    con(x, 0, 80, 26, 0.25, 12, 0x53565a, { col: false });
  }
  w.container(134, 0, 100, 90, 0x6a7a52); w.container(122, 0, 78, 12, 0x7a5a3a); w.container(166, 0, 76, -20, 0x55606c);

  // ── 통신소 (x -22..14, z 38..68): 담장 · 철탑 · 막사 ──
  for (const [ax, az, bx2, bz2] of [[-22, 38, 14, 38], [-22, 38, -22, 68], [14, 38, 14, 54], [-22, 68, 4, 68]]) w.wall(ax, az, bx2, bz2, 3, 0.6, DARKST, { mat: "std:concrete", tile: 3, y: 0 });
  w.box(-12, 0, 48, 2.4, 58, 2.4, METAL, { mat: "paint" });
  for (const y of [14, 28, 42, 54]) w.box(-12, y, 48, 7 - y * 0.06, 0.4, 7 - y * 0.06, METAL, { mat: "paint", col: false });
  glow(-12, 58, 48, 0.9, 0.9, 0.9, RED);
  w.cyl(-12, 44, 48, 2.6, 0.5, 0xd8dce0, { col: false, mat: "paint" });
  pan(0, 0, 46, 10, 5, 7, 0x6a7078); w.box(0, 5, 46, 10.6, 0.5, 7.6, 0x3c4048, { col: false });
  pan(6, 0, 62, 4, 3, 4, 0x59616c);

  // ── 채석장 (-15, -98): 계단식 둘레 암반 · 기중기 ──
  for (const [a, d, sx, sy] of [[0.3, 27, 14, 5], [1.5, 28, 12, 7], [2.7, 26, 16, 4], [4.0, 29, 12, 6], [5.2, 27, 10, 4]]) rock(-15 + Math.cos(a) * d, H(-15 + Math.cos(a) * d, -98 + Math.sin(a) * d) - 1, -98 + Math.sin(a) * d, sx, sy, 7, ROCK2, { ry: (-a * 180) / Math.PI + 90 });
  w.box(6, H(6, -84), -84, 1.6, 20, 1.6, 0xb8902a, { mat: "paint" }); w.box(-2, H(6, -84) + 19, -88, 20, 1.2, 1.2, 0xb8902a, { mat: "paint", ry: 26 });

  // ── 언덕 분화구 둘레 바위 · 소나무 숲 · 곳곳의 나무와 바위 ──
  for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2 + 0.3, d = 11 + (i % 3); if (i === 4) continue; w.rock(-60 + Math.cos(a) * d, 95 + Math.sin(a) * d, 2.6 + (i % 3) * 0.8, ROCK2); }
  const r = w.rand;
  for (let i = 0; i < 30; i++) {   // 소나무 숲: 가운데 빈터(반경 8 m)를 둘러싼다
    const a = (i / 30) * Math.PI * 2 + r() * 0.3, d = 10 + r() * 20;
    w.tree(70 + Math.cos(a) * d, 62 + Math.sin(a) * d * 0.8, 0.9 + r() * 0.5, "pine");
  }
  const clearOf = (x, z) => {
    if (Math.abs(x) > 160 && Math.abs(z) < 44) return false;
    if (x > -96 && x < -4 && z > -78 && z < 12) return false;
    if (x > 40 && z < -40) return false;
    if (x > 64 && x < 126 && z > -12 && z < 62) return false;
    if (x > 112 && z > 70) return false;
    if (x > -26 && x < 18 && z > 34 && z < 72) return false;
    if (Math.abs(x - riverX(z)) < 20 && Math.abs(z) < 104) return false;
    if (Math.abs(z) < 9) return false;   // 다리로 이어지는 가운데 길
    for (const s of SITES) if (Math.hypot(x - s[0], z - s[1]) < 16) return false;
    return true;
  };
  for (let i = 0; i < 150; i++) {
    const x = (r() * 2 - 1) * (HX - 8), z = (r() * 2 - 1) * (HZ - 8), k = r();
    if (!clearOf(x, z)) continue;
    if (k < 0.42) w.tree(x, z, 0.9 + r() * 0.6, r() < 0.5 ? "pine" : "round");
    else if (k < 0.72) w.rock(x, z, 1.6 + r() * 2.6, r() < 0.5 ? ROCK : ROCK2);
    else if (k < 0.86) w.tree(x, z, 0.8 + r() * 0.5, "bush");
    else con(x, H(x, z) - 0.3, z, 6 + r() * 6, 2.4 + r() * 2.4, 1.1, DARKST, { ry: r() * 180 });   // 무너진 담
  }
  // 가운데 길 표시 (다리로 이어지는 흙길)
  for (const s of [-1, 1]) w.box(bx + s * 95, 0.05, 0, 104, 0.05, 6, 0x8a7c62, { col: false, ao: false, mat: "paint" });
  // 먼 산 윤곽 (충돌 없음)
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2 + 0.15, d = 330 + (i % 3) * 40;
    w.cone(Math.cos(a) * d * 1.3, 20, Math.sin(a) * d, 60 + (i % 4) * 18, 70 + ((i * 37) % 60), i % 2 ? 0x6f7a6a : 0x7c8474, { col: false, mat: "std" });
  }
  void WOOD;
}

const SPAWN = (s) => { const out = []; for (const x of [172, 181]) for (const z of [-8, 0, 8]) out.push([s * x, Math.max(3.4, height(s * x, z) + 3.4), z]); return out; };
const pad = (x, z, t, up = 3.6) => ({ p: [x, Math.max(0, height(x, z)) + up, z], t });

export default {
  id: "sv_frontier",
  real: "day",
  name: "변경 지대",
  desc: "언덕과 마른 강, 폐허 마을과 암반 협곡이 이어진 넓은 변경. 어딘가에 적 기지 셋이 숨어 있다",
  size: 204,
  bounds: [HX, HZ, 74],
  ceiling: 74,
  seed: 7719,
  env: {
    sky: { top: 0x3f72c0, horizon: 0xf4d6a8, bottom: 0xb0a080 }, sunDir: [-0.5, 0.42, 0.6], sunColor: 0xffdcae, sun: 3.3, sunDisc: 3,
    hemi: 0.56, hemiSky: 0xc0d4ff, hemiGround: 0x8a7c5a, cloud: 0.42, cloudLit: 0xffecd0, cloudDark: 0xa49aae,
    fog: { color: 0xeed8b4, near: 300, far: 1700 }, exposure: 1.02, glow: 1.6,
  },
  spawn: { pos: [-178, 3.4, 0], yaw: -90 },
  thumb: { pos: [-210, 110, -170], look: [10, 0, 0] },
  build,
  tracks: [],
  tracking: [],
  combat: { blue: [-178, 0], red: [178, 0], startOffset: 4, depots: [] },
  tf: {
    hunt: true,
    yaw: [-90, 90],
    spawns: [SPAWN(-1), SPAWN(1)],
    beacon: [riverX(0), 20, 0], zoneR: 13, zoneY: [0, 34],
    sites: SITES,
    pads: [
      pad(-140, 22, "repair"), pad(140, -22, "repair"), pad(-52, -22, "repair"), pad(60, 30, "repair"),
      pad(riverX(0), 0, "shield", 12.5), pad(-100, 80, "shield"), pad(106, -86, "shield"),
      pad(-10, -62, "overcharge", 43), pad(150, 62, "overcharge"),
      pad(-96, -100, "ping"), pad(40, 84, "ping"),
    ],
    nav: { step: 16, ys: [5, 16, 28, 42], lim: [192, 122] },
  },
};
