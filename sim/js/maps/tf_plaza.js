// 맵: 폐허 광장 (팀 파이트 전용) — 무너진 도시 한가운데의 광장 (180 x 116 m), 좌우 완전 대칭, 해 질 녘
//  · 서쪽 끝: 청팀 기지 안뜰 / 동쪽 끝: 홍팀 기지 안뜰 (착륙 원 · 기둥 문 · 낮은 벽)
//  · 한가운데: 움푹한 원형 광장 + 부러진 방첨탑 — 그 위 공중이 비콘 구역
//  · 네 모서리 근처: 무너진 탑 넷(층 높이 12 m, 가운데 구멍으로 위아래 통과, 꼭대기에 과충전 아이템)
//  · 탑과 탑을 잇는 높은 다리 둘(높이 22 m) · 남북 가장자리의 기둥 회랑(기둥 사이로 날 수 있다, 실드 아이템)
//  · 광장 곳곳의 부서진 벽·분수·낮은 건물 블록이 엄폐 섬. 바깥은 눈에 띄지 않는 높은 경계로 막혀 있다
import * as THREE from "../../vendor/three.module.min.js";
import { tfKit, mirrorList, BLU, RED, CYA, AMB } from "./tf-kit.js";

const HX = 90, HZ = 58;
const STONE = 0x8a8578, DARKST = 0x5e5b54, RUBBLE = 0x6f6b61, METAL = 0x4a5058, SAND = 0x9a9078;
const TEAM = [BLU, RED];

function build(w) {
  const K = tfKit(w);
  const { M, Q, glow, Mg, Qg, floorRing, cyl, cylQ } = K;
  const S = (x, y, z, sx, sy, sz, c = STONE, o) => M(x, y, z, sx, sy, sz, c, { mat: "std:concrete", tile: 4, ...o });
  const SQ = (x, y, z, sx, sy, sz, c = STONE, o) => Q(x, y, z, sx, sy, sz, c, { mat: "std:concrete", tile: 4, ...o });
  w.ground(0x77736a, "concrete", 8, { vary: 0.1 });

  // ── 보이지 않는 경계 (낮은 곳은 무너진 담이 보이고, 그 위는 눈에 안 띄는 벽) ──
  const inv = (cx, cy, cz, hx, hy, hz) => w.col.addBox(new THREE.Vector3(cx, cy, cz), new THREE.Vector3(hx, hy, hz), null, "bound");
  inv(0, 45, HZ + 1.5, HX + 4, 45, 1.5); inv(0, 45, -HZ - 1.5, HX + 4, 45, 1.5);
  inv(HX + 1.5, 45, 0, 1.5, 45, HZ + 4); inv(-HX - 1.5, 45, 0, 1.5, 45, HZ + 4);
  inv(0, 75, 0, HX + 4, 1.5, HZ + 4);
  // 무너진 담 (바깥 둘레)
  for (const [x, len, h] of [[10, 22, 12], [34, 20, 8], [58, 24, 15], [80, 14, 10]]) Q(x, 0, HZ - 0.5, len, h, 2.2, DARKST, { mat: "std:concrete", tile: 4 });
  for (const [z, len, h] of [[0, 22, 12], [28, 18, 7], [-28, 18, 9]]) M(HX - 0.5, 0, z, 2.2, h, len, DARKST, { mat: "std:concrete", tile: 4 });
  // 멀리 보이는 무너진 도시 윤곽 (충돌 없음)
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2 + 0.2, r = 140 + (i % 3) * 22, hgt = 38 + ((i * 37) % 50), sx = 14 + (i % 4) * 5;
    w.box(Math.cos(a) * r * 1.25, 0, Math.sin(a) * r, sx, hgt, sx * 0.9, i % 2 ? 0x514f58 : 0x45434c, { col: false, ao: false, ry: (a * 180) / Math.PI });
  }

  // ── 바닥: 광장 · 길 · 비콘 원 ──
  const disc = (x, z, R, c, y = 0.06) => { const g = new THREE.CircleGeometry(R, 72); g.rotateX(-Math.PI / 2); w.mesh(g, new THREE.Matrix4().makeTranslation(x, y, z), c, "paint"); g.dispose(); };
  disc(0, 0, 27, 0x5a5750, 0.05); disc(0, 0, 21, 0x6a665c, 0.07);
  floorRing(0, 0, 13, CYA, 0.3, 0.12); floorRing(0, 0, 27, AMB, 0.3, 0.1);
  M(48, 0.06, 0, 46, 0.04, 14, 0x55524a, { col: false, ao: false, mat: "paint" });   // 기지로 뻗는 포장길
  Mg(48, 0.1, 0, 46, 0.03, 0.35, [BLU, RED]);
  Mg(48, 0.1, 7, 46, 0.03, 0.2, [BLU, RED]); Mg(48, 0.1, -7, 46, 0.03, 0.2, [BLU, RED]);
  w.pool(0, 0.1, 0, 36, CYA, 0.1);

  // ── 방첨탑 (부러진 기념비) — 비콘은 그 위 공중 ──
  w.cyl(0, 0, 0, 8.5, 1.1, STONE, { mat: "std:concrete", tile: 4 });
  w.cyl(0, 1.1, 0, 6.2, 1.4, STONE, { mat: "std:concrete", tile: 4 });
  w.box(0, 2.5, 0, 4.4, 1.6, 4.4, DARKST, { mat: "std:concrete", tile: 3 });
  w.box(0, 4.1, 0, 2.6, 9, 2.6, 0x8f8a7c, { mat: "std:concrete", tile: 3 });
  w.box(0.2, 13.1, 0.1, 2.2, 3.4, 2.2, 0x8f8a7c, { mat: "std:concrete", tile: 3, ry: 12, rz: 4 });
  w.box(0.5, 16.2, 0.2, 1.4, 1.8, 1.4, 0x8f8a7c, { mat: "std:concrete", tile: 3, ry: 28, rz: 9, col: false });
  for (const [dx, dz, ry] of [[1.34, 0, 0], [-1.34, 0, 0], [0, 1.34, 90], [0, -1.34, 90]]) glow(dx, 5, dz, 0.1, 7.5, 0.14, CYA, { ry });
  for (const [x, z] of [[17, 0], [-17, 0], [0, 17], [0, -17]]) { w.cyl(x, 0, z, 1.0, 5.5, STONE, { mat: "std:concrete", tile: 3 }); w.cyl(x, 5.5, z, 1.2, 0.5, DARKST, { col: false }); glow(x, 6.0, z, 0.9, 0.12, 0.9, CYA); }

  // ── 기지 안뜰 (동쪽 기준) ──
  disc(76, 0, 10, 0x4a4742, 0.06); disc(-76, 0, 10, 0x4a4742, 0.06);
  floorRing(76, 0, 9, RED, 0.35, 0.12); floorRing(-76, 0, 9, BLU, 0.35, 0.12);
  floorRing(76, 0, 4.5, 0xffffff, 0.2, 0.13); floorRing(-76, 0, 4.5, 0xffffff, 0.2, 0.13);
  w.pool(76, 0.1, 0, 22, RED, 0.2); w.pool(-76, 0.1, 0, 22, BLU, 0.2);
  S(86.5, 0, 0, 2, 12, 36, DARKST);
  Mg(85.4, 3, 0, 0.2, 7, 26, [BLU, RED]);
  SQ(76, 0, 17.5, 22, 8, 1.8, STONE);
  Qg(76, 8.05, 17.5, 22, 0.16, 0.5, [BLU, RED]);
  cylQ(65, 0, 17.5, 1.3, 15, DARKST, { mat: "std:concrete", tile: 3 });
  Qg(65, 15.05, 17.5, 2.8, 0.2, 2.8, [BLU, RED]);
  SQ(61, 0, 9, 1.6, 6, 9, STONE);
  Qg(61, 6.05, 9, 1.65, 0.14, 9.1, [BLU, RED]);

  // ── 무너진 탑 넷: 층 높이 12 m (10 · 22 · 34), 가운데 구멍 3 m, 바깥 두 면은 벽 ──
  const TX = 36, TZ = 34;
  for (const [dx, dz] of [[-4, -4], [4, -4], [-4, 4], [4, 4]]) SQ(TX + dx, 0, TZ + dz, 1.8, 38, 1.8, 0x7a7568);
  for (const y of [10, 22, 34]) {
    SQ(TX, y, TZ - 3.15, 9.6, 0.8, 3.3, RUBBLE); SQ(TX, y, TZ + 3.15, 9.6, 0.8, 3.3, RUBBLE);
    SQ(TX - 3.15, y, TZ, 3.3, 0.8, 3.0, RUBBLE); SQ(TX + 3.15, y, TZ, 3.3, 0.8, 3.0, RUBBLE);
    Qg(TX, y + 0.8, TZ, 9.7, 0.1, 9.7, CYA);
  }
  SQ(TX + 4.4, 0, TZ, 0.8, 22, 9.6, 0x6b675c); SQ(TX, 0, TZ + 4.4, 9.6, 22, 0.8, 0x6b675c);   // 바깥 두 면
  SQ(TX + 4.4, 22.8, TZ, 0.6, 1.4, 9.6, 0x6b675c); SQ(TX, 34.8, TZ + 4.4, 9.6, 1.4, 0.6, 0x6b675c);
  SQ(TX + 4.4, 34.8, TZ, 0.6, 1.4, 9.6, 0x6b675c);
  Qg(TX, 38, TZ, 1.0, 1.2, 1.0, [BLU, RED]);   // 꼭대기 표지 (팀 색)

  // ── 높은 다리 (탑과 탑, 높이 22 m) ──
  M(TX, 22, 0, 5, 0.8, 2 * TZ - 8, RUBBLE, { mat: "std:concrete", tile: 4 });
  M(TX - 2.4, 22.8, 0, 0.3, 1.0, 2 * TZ - 8, METAL, { mat: "std:concrete", tile: 3 });
  M(TX + 2.4, 22.8, 0, 0.3, 1.0, 2 * TZ - 8, METAL, { mat: "std:concrete", tile: 3 });
  Mg(TX, 22.82, 0, 0.14, 0.08, 2 * TZ - 8, CYA);
  SQ(TX, 0, 15, 3, 22, 3, 0x7a7568);

  // ── 기둥 회랑 (남북 가장자리, x 22~72): 기둥 사이와 위로 날 수 있다 ──
  for (let x = 24; x <= 72; x += 12) { SQ(x, 0, 47, 2.4, 17, 2.4, STONE); }
  for (const x of [30, 54]) { SQ(x, 15.2, 47, 10.5, 2, 2.4, STONE); }
  SQ(66, 15.2, 47, 5, 2, 2.4, STONE);
  for (let x = 24; x <= 72; x += 12) Qg(x, 17.05, 47, 2.6, 0.14, 2.6, CYA);

  // ── 엄폐 섬: 부서진 벽 · 분수 · 낮은 건물 · 무너진 기둥 · 잔해 ──
  SQ(52, 0, 24, 12, 7, 1.6, STONE); Qg(52, 7.05, 24, 12.1, 0.14, 1.7, [BLU, RED]);
  SQ(46, 0, 6, 7, 3.2, 1.6, RUBBLE);
  SQ(14, 0, 28, 14, 9, 10, 0x726e64);   // 낮은 건물 블록 (지붕 위에서도 싸울 수 있다)
  Qg(14, 9.05, 28, 14.1, 0.16, 10.1, CYA);
  SQ(14, 9.2, 28, 5, 1.6, 1.2, RUBBLE);
  SQ(30, 0, 14, 1.6, 5, 9, STONE);
  SQ(68, 0, 30, 9, 4, 3, RUBBLE, { ry: 18 });   // 부서진 차량
  SQ(40, 0.6, 6, 8, 1.6, 2, STONE, { ry: -22, rz: 8 });   // 쓰러진 기둥
  // 분수 (x=±26, 가운데 길 가장자리)
  for (const sx of [-1, 1]) {
    w.cyl(sx * 27, 0, 0, 4.2, 1.5, STONE, { mat: "std:concrete", tile: 3 });
    w.cyl(sx * 27, 1.5, 0, 3.4, 0.2, 0x18444e, { col: false, mat: "glow", ao: false });
    w.cyl(sx * 27, 0, 0, 1.0, 5.5, STONE, { mat: "std:concrete", tile: 3 });
    w.pool(sx * 27, 0.1, 0, 12, CYA, 0.16);
  }
  // 길목 조명 웅덩이
  for (const [x, z] of [[50, 0], [14, 0], [44, 30], [44, -30], [0, 30], [0, -30]]) { w.pool(x, 0.1, z, 11, 0xffd9a0, 0.1); if (x) w.pool(-x, 0.1, z, 11, 0xffd9a0, 0.1); }
}

const PAD_LIST = [
  { p: [74, 3.4, 12], t: "repair" },
  { p: [42, 3.4, 47], t: "shield" },
  { p: [36, 38.1, 34], t: "overcharge" },
  { p: [0, 3.4, 46], t: "ping" },
];
const SPAWN = (s) => { const out = []; for (const x of [72, 79]) for (const z of [-7, 0, 7]) out.push([s * x, 3, z]); return out; };

export default {
  id: "tf_plaza",
  real: "day",
  name: "폐허 광장",
  desc: "무너진 도시의 해 질 녘 광장. 부러진 방첨탑 위 비콘을 두고 탑·다리·회랑·엄폐 섬을 넘나드는 대칭형 팀전 전용 맵",
  size: 96,
  bounds: [HX, HZ, 70],
  ceiling: 70,
  seed: 5102,
  env: {
    lamps: true, cloud: 0.4, cloudLit: 0xffc08a, cloudDark: 0x7a5a64, horizonGlow: 0xff9a50,
    sky: { top: 0x3c4a84, horizon: 0xffb070, bottom: 0xa86a56 }, sunDir: [-0.2, 0.3, 0.95], sunColor: 0xffc088, sun: 3.0, sunDisc: 3,
    hemi: 0.62, hemiSky: 0xc4b4dc, hemiGround: 0x7a5a4a, toon: { sun: 0.7, fill: 0.36 },
    fog: { color: 0xe0a078, near: 200, far: 1100 }, exposure: 1.05, glow: 2.0, bloom: { strength: 0.4, radius: 0.5, threshold: 0.9 },
    look: { scatter: 0.3 },
  },
  spawn: { pos: [-76, 1, 0], yaw: -90 },
  thumb: { pos: [-82, 34, -50], look: [8, 8, 8] },
  build,
  tracks: [],
  tracking: [],
  combat: { blue: [-76, 0], red: [76, 0], startOffset: 4, depots: [] },
  tf: {
    yaw: [-90, 90],
    spawns: [SPAWN(-1), SPAWN(1)],
    beacon: [0, 21, 0], zoneR: 13, zoneY: [0, 34],
    pads: mirrorList(PAD_LIST, true),
    nav: { step: 12, ys: [4, 10, 17, 24, 32, 40], lim: [84, 52] },
  },
};
void TEAM;
