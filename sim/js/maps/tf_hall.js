// 맵: 레이저 홀 (팀 파이트 전용) — 레이저 태그장을 닮은 실내 창고 (160 x 88 x 40 m), 좌우 완전 대칭
//  · 서쪽 끝: 청팀 기지(격납 칸) / 동쪽 끝: 홍팀 기지 — 각 기지 앞에 낮은 엄폐벽과 출입문 틀
//  · 가운데: 아트리움(천장까지 뚫린 중앙 공간) — 바닥에 비콘 원, 둘레에 떠 있는 판 넷(낮은 층 · 높은 층)
//  · 1층(높이 12 m): 아트리움을 두른 네모 캣워크 고리 / 3층(24 m): 양끝 네 곳의 높은 발판(과충전 아이템)
//  · 바닥: 컨테이너 더미(엄폐 섬) · 천장까지 닿는 기둥 · 양쪽 가장자리의 터널(폭 8 m, 안에 실드 아이템)
//  · 네 모서리는 비스듬한 벽으로 깎아 막다른 구석이 없다. 비행로 폭은 늘 8 m 이상
import * as THREE from "../../vendor/three.module.min.js";
import { tfKit, mirrorList, BLU, RED, CYA, AMB } from "./tf-kit.js";
import { ring } from "./city-kit.js";

const HX = 80, HZ = 44, HH = 40;
const WALL = 0x232a40, PANEL = 0x2f3858, STEEL = 0x4a5578, DARK = 0x161b2c, CONT_A = 0xb8862b, CONT_B = 0x3a7f86;
const TEAM = [BLU, RED];

function build(w) {
  const K = tfKit(w);
  const { M, Q, glow, Mg, Qg, floorRing, cyl, cylQ } = K;
  const P = (x, y, z, sx, sy, sz, c = PANEL, o) => M(x, y, z, sx, sy, sz, c, { mat: "std:panel", tile: 4, ...o });
  const PQ = (x, y, z, sx, sy, sz, c = PANEL, o) => Q(x, y, z, sx, sy, sz, c, { mat: "std:panel", tile: 4, ...o });
  w.ground(0x262e48, "panel", 6, { vary: 0.05, env: 1.5 });

  // ── 껍데기: 벽 · 지붕 · 비스듬한 모서리 ──
  const SH = { mat: "shell:panel", tile: 8, ao: false };
  for (const s of [-1, 1]) {
    w.box(0, 0, s * (HZ + 1), HX * 2 + 4, HH, 2, WALL, SH);
    w.box(s * (HX + 1), 0, 0, 2, HH, HZ * 2, WALL, SH);
  }
  w.box(0, HH, 0, HX * 2 + 4, 2, HZ * 2 + 4, 0x12162a, SH);
  Q(HX - 6, 0, HZ - 6, 16, HH, 2.6, WALL, { ry: 45, ...SH });   // 모서리 깎기: 드론이 끼는 구석이 없다
  Qg(HX - 6.4, 4, HZ - 6.4, 12, 0.3, 0.2, [BLU, RED].map((c) => c)[1], { ry: 45 });
  // 벽 띠 조명 (서쪽 절반 청, 동쪽 절반 홍) — 높이 6 m · 33 m
  for (const y of [6, 33]) {
    for (const s of [-1, 1]) {
      Mg(HX / 2 - 1, y, s * (HZ - 0.15), HX - 4, 0.28, 0.18, [BLU, RED]);
    }
    Mg(HX - 0.15, y, 0, 0.18, 0.28, HZ * 2 - 14, [BLU, RED]);
  }
  for (const x of [20, 40, 60]) Q(x, 0, HZ - 0.7, 2.4, HH, 1.4, DARK, { mat: "std:panel", tile: 4, ao: false });

  // ── 바닥: 구역 색 · 선 · 비콘 원 ──
  const zone = (x, z, sx, sz, c) => M(x, 0, z, sx, 0.06, sz, c, { col: false, ao: false, mat: "paint" });
  zone(70, 0, 22, 30, [0x12285a, 0x5a1220]);
  zone(34, 0, 52, 88, 0x1a2036);
  for (const [R, c] of [[12, CYA], [24, 0x7ab8ff]]) floorRing(0, 0, R, c, 0.35);
  w.box(0, 0.07, 0, 24, 0.04, 24, 0x3a4466, { col: false, ao: false, mat: "paint" });
  // 기지에서 가운데로 뻗는 팀 색 길 표시
  Mg(38, 0.08, 0, 56, 0.03, 0.4, [BLU, RED]);
  Mg(38, 0.08, 16, 56, 0.03, 0.22, [BLU, RED]); Mg(38, 0.08, -16, 56, 0.03, 0.22, [BLU, RED]);
  w.pool(0, 0.1, 0, 34, CYA, 0.12);
  for (const s of [-1, 1]) w.pool(s * 70, 0.1, 0, 26, TEAM[s < 0 ? 0 : 1], 0.2);

  // ── 기지 (동쪽 기준, 서쪽은 거울): 양옆 벽 + 뒷벽 화면 + 출입문 틀 ──
  floorRing(70, 0, 8, [0x2f8cff, 0xff2d3d][1], 0.4); floorRing(-70, 0, 8, BLU, 0.4);
  floorRing(70, 0, 4, 0xffffff, 0.2); floorRing(-70, 0, 4, 0xffffff, 0.2);
  Q(67, 0, 15.5, 26, 9, 1.5, 0x2a3250, { mat: "std:concrete", tile: 4 });
  Qg(67, 9.05, 15.5, 26, 0.18, 0.4, [BLU, RED]);
  M(79, 2, 0, 0.8, 16, 24, DARK, { mat: "std:panel", tile: 4, ao: false });
  Mg(78.5, 3, 0, 0.3, 14, 22, [BLU, RED]);
  // 뒷벽 큰 갈매기 문양
  for (const k of [0, 1, 2]) { Mg(78.2, 20 + k * 3, -7 + 0, 0.3, 0.5, 14, [BLU, RED], { ry: 0 }); }
  cylQ(56, 0, 15.5, 1.1, 20, 0x3a4466, { mat: "std:panel", tile: 3 });
  M(56, 19.2, 0, 1.4, 1.1, 31.5, 0x2a3250, { mat: "std:panel", tile: 3 });
  Mg(56, 19.1, 0, 1.45, 0.14, 31.6, [BLU, RED]);
  // 기지 앞 엄폐벽
  Q(52, 0, 10, 1.6, 6, 10, 0x39425f, { mat: "std:concrete", tile: 4 });
  Qg(52, 6.05, 10, 1.65, 0.14, 10.1, [BLU, RED]);

  // ── 컨테이너 더미 (바닥 엄폐 섬) ──
  const cont = (x, y, z, ry, c) => Q(x, y, z, 12.2, 2.6, 2.44, c, { mat: "std:corrug", tile: 2, ry });
  cont(47, 0, 24, 0, CONT_A); cont(47, 2.6, 24, 0, CONT_B);
  cont(30, 0, 14, 90, CONT_B);
  cont(58, 0, 29, 90, CONT_A); cont(58, 2.6, 29, 90, CONT_B);
  cont(14, 0, 33, 0, CONT_A);
  cont(18, 0, 6, 90, CONT_A);
  // 낮은 벽 · 기둥
  Q(34, 0, 10, 1.5, 5, 8, 0x39425f, { mat: "std:concrete", tile: 4 });
  for (const [x, z] of [[40, 16], [24, 22], [60, 20]]) {
    cylQ(x, 0, z, 1.7, HH, 0x3a4060, { mat: "std:panel", tile: 4, ao: false });
    for (const y of [3, 12, 24]) { ring(w, x, y, z, 1.85, 0.12, [CYA, CYA][0], { col: false, sides: 5, seg: 24 }); ring(w, -x, y, z, 1.85, 0.12, CYA, { col: false, sides: 5, seg: 24 }); if (z) { ring(w, x, y, -z, 1.85, 0.12, CYA, { col: false, sides: 5, seg: 24 }); ring(w, -x, y, -z, 1.85, 0.12, CYA, { col: false, sides: 5, seg: 24 }); } }
  }

  // ── 터널 (양쪽 가장자리, x 22~46): 안쪽 폭 8 m · 높이 6 m ──
  for (const x of [34]) {
    Q(x, 6, 34, 26, 1.2, 10.6, 0x2f3858, { mat: "std:panel", tile: 4 });
    Q(x, 0, 29.4, 26, 6, 1, 0x2a3250, { mat: "std:concrete", tile: 4 });
    Q(x, 0, 38.6, 26, 6, 1, 0x2a3250, { mat: "std:concrete", tile: 4 });
    Qg(x, 5.85, 34, 24, 0.12, 0.5, CYA);
    Qg(x, 6.2, 29.3, 26.2, 0.14, 0.14, [BLU, RED]); Qg(x, 6.2, 38.7, 26.2, 0.14, 0.14, [BLU, RED]);
    w.pool(x, 0.1, 34, 14, CYA, 0.14); w.pool(-x, 0.1, 34, 14, CYA, 0.14); w.pool(x, 0.1, -34, 14, CYA, 0.14); w.pool(-x, 0.1, -34, 14, CYA, 0.14);
  }

  // ── 1층 캣워크 고리 (높이 12): 아트리움을 두른다 ──
  const deck = (x, z, sx, sz) => w.box(x, 12, z, sx, 0.6, sz, 0x333c5c, { mat: "std:panel", tile: 4 });
  for (const s of [-1, 1]) { deck(0, s * 24, 72, 5); deck(s * 36, 0, 5, 43); deck(s * 36, s * 24, 5, 5); deck(s * 36, -s * 24, 5, 5); }
  for (const s of [-1, 1]) for (const t of [-1, 1]) {   // 난간(낮은 벽): 바깥·안쪽
    w.box(0, 12.6, s * 26.4, 76.8, 1.2, 0.25, 0x4a5578, { mat: "std:panel", tile: 3 });
    w.box(0, 12.6, s * 21.6, 62, 1.2, 0.25, 0x4a5578, { mat: "std:panel", tile: 3 });
    w.box(s * 38.4, 12.6, 0, 0.25, 1.2, 48, 0x4a5578, { mat: "std:panel", tile: 3 });
    w.box(s * 33.6, 12.6, 0, 0.25, 1.2, 38, 0x4a5578, { mat: "std:panel", tile: 3 });
    void t;
  }
  for (const s of [-1, 1]) { glow(0, 13.82, s * 26.4, 76.8, 0.1, 0.12, CYA); glow(s * 38.4, 13.82, 0, 0.12, 0.1, 48, CYA); }
  for (const [x, z] of [[36, 12], [36, -12], [36, 24], [36, -24], [12, 24], [12, -24]]) {
    w.cyl(x, 0, z, 0.9, 12, STEEL, { mat: "metal" }); w.cyl(-x, 0, z, 0.9, 12, STEEL, { mat: "metal" });
  }

  // ── 아트리움: 비콘 받침과 떠 있는 판 (낮은 층 · 높은 층) ──
  w.cyl(0, 0, 0, 2.6, 2.2, 0x2a3250, { mat: "std:panel", tile: 3 });
  w.cyl(0, 2.2, 0, 1.6, 0.5, 0x3a4466, { mat: "std:panel", tile: 3, col: false });
  ring(w, 0, 2.9, 0, 2.7, 0.12, CYA, { col: false, seg: 40 });
  Q(14, 7, 10, 7, 0.8, 7, 0x333c5c, { mat: "std:panel", tile: 3 });
  Qg(14, 7.85, 10, 7.1, 0.1, 7.1, CYA, { mat: "glow" });
  Q(9, 19, 15, 7, 0.8, 7, 0x333c5c, { mat: "std:panel", tile: 3 });
  Qg(9, 19.85, 15, 7.1, 0.1, 7.1, [BLU, RED]);
  ring(w, 0, 28, 0, 10, 0.2, CYA, { col: false, seg: 64 });
  for (const [x, z] of [[10, 10], [-10, 10], [10, -10], [-10, -10]]) w.pipe(x, 28, z, x, HH, z, 0.12, STEEL, { col: false });

  // ── 3층: 양끝 높은 발판 (높이 24) ──
  PQ(48, 24, 22, 14, 0.8, 14, 0x333c5c);
  Qg(48, 24.85, 22, 14.1, 0.1, 14.1, [BLU, RED]);
  PQ(48, 24.8, 27.6, 14, 1.4, 0.4, 0x4a5578);   // 바깥쪽 가장자리 낮은 벽
  PQ(53, 24.8, 22, 0.4, 1.4, 14, 0x4a5578);
  PQ(46, 24.8, 22, 4, 2.2, 1.2, 0x4a5578);       // 발판 위 엄폐
  for (const [x, z] of [[42, 16], [54, 16], [42, 28], [54, 28]]) { w.pipe(x, 20, z, x, HH, z, 0.14, STEEL, { col: false }); w.pipe(-x, 20, z, -x, HH, z, 0.14, STEEL, { col: false }); w.pipe(x, 20, -z, x, HH, -z, 0.14, STEEL, { col: false }); w.pipe(-x, 20, -z, -x, HH, -z, 0.14, STEEL, { col: false }); }

  // ── 천장 가로보와 조명 ──
  M(0, 33.5, 0, 160, 1.2, 1.6, 0x2a3250, { mat: "std:panel", tile: 4, ao: false });
  for (const x of [0, 22, 46]) M(x, 33.8, 0, 1.2, 1.4, 84, 0x2a3250, { mat: "std:panel", tile: 4, ao: false });
  for (const z of [-30, -12, 12, 30]) glow(0, HH - 0.4, z, 156, 0.2, 0.6, 0xcfe0ff);
  for (const x of [-60, -30, 0, 30, 60]) glow(x, HH - 0.4, 0, 0.6, 0.2, 80, 0xcfe0ff);
  // 드나드는 길목 바닥 조명
  for (const [x, z] of [[50, 0], [18, 0], [0, 22], [0, -22], [30, 22], [30, -22]]) { w.pool(x, 0.1, z, 12, 0xa8c8ff, 0.1); w.pool(-x, 0.1, z, 12, 0xa8c8ff, 0.1); }
}

const PAD_LIST = [
  { p: [66, 4, 11], t: "repair" },
  { p: [66, 4, -11], t: "repair" },
  { p: [34, 4, 34], t: "shield" },
  { p: [34, 4, -34], t: "shield" },
  { p: [48, 27.5, 22], t: "overcharge" },
  { p: [48, 27.5, -22], t: "overcharge" },
  { p: [0, 4, 38], t: "ping" },
  { p: [0, 4, -38], t: "ping" },
];
const SPAWN = (s) => { const out = []; for (const x of [64, 70]) for (const z of [-7, 0, 7]) out.push([s * x, 3, z]); return out; };

export default {
  id: "tf_hall",
  real: "indoor",
  name: "레이저 홀",
  desc: "레이저 태그장 같은 실내 창고. 가운데 아트리움의 비콘을 두고 캣워크·컨테이너·터널을 넘나드는 대칭형 팀전 전용 맵",
  size: 84,
  bounds: [HX, HZ, HH],
  ceiling: 44,
  indoor: true,
  seed: 5101,
  env: {
    night: true, noStars: true, noWind: true, cloud: 0, sky: { top: 0x1a2250, horizon: 0x303a7a, bottom: 0x0c1020 }, sunDir: [0.2, 1, 0.12], sunColor: 0xd0dcff, sun: 1.5, sunDisc: 0,
    hemi: 1.2, hemiSky: 0xa4b0ff, hemiGround: 0x4a4c88, fog: { color: 0x0e1226, near: 90, far: 440 }, envIntensity: 0.8,
    glow: 1.5, bloom: { strength: 0.4, radius: 0.5, threshold: 0.95 }, exposure: 1.25,
  },
  spawn: { pos: [-68, 1, 0], yaw: -90 },
  thumb: { pos: [-70, 30, -36], look: [14, 8, 6] },
  build,
  tracks: [],
  tracking: [],
  combat: { blue: [-68, 0], red: [68, 0], startOffset: 4, depots: [] },
  tf: {
    yaw: [-90, 90],
    spawns: [SPAWN(-1), SPAWN(1)],
    beacon: [0, 13, 0], zoneR: 12, zoneY: [0, 31],
    pads: mirrorList(PAD_LIST, true),
    nav: { step: 12, ys: [4, 10, 17, 26, 34], lim: [74, 38] },
    view: { top: [0, 150, 0.1] },
  },
};
void AMB;
