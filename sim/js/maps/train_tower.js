// 비행훈련 전용 훈련장 ③ 트릭 타워 — 곡예 과정·트릭 연습(롤·플립·루프·배면·다이브)을 위한 높은 공중
//  · 훈련 구역(좌우 ±30 m · 앞 0~50 m · 높이 55 m)은 완전히 비워 둔다 — 높이가 곧 안전
//  · 그 앞(f 70 이상)에 트릭 타워: 철골 탑, 수직 루프 고리, 철골 아치, 탑 사이 다리, 높이가 다른 기둥들, 프리스타일 발판
import * as THREE from "../../vendor/three.module.min.js";
import { arenaTerrain, glow, line, ring, hoverPad, post, homePad, pool, trainSeg, X, Z, SITE, DEG } from "./trainkit.js";
import { beam } from "./racekit.js";
import { fbm } from "./racekit.js";

const S = 130;
const STEEL = 0x707a8c, RED = 0xd8503a, CYAN = 0x3ad8ff, WH = 0xf0f0f2;
const at = (r, f) => [X(r), Z(f)];

// 철골 탑: 네 기둥 + X 가새, 꼭대기 발광 테 (높이 H, 한 변 B)
function lattice(w, r, f, B, Hh, c = STEEL) {
  const [cx, cz] = at(r, f), h = B / 2;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) w.box(cx + sx * h, 0, cz + sz * h, 1.4, Hh, 1.4, c, { mat: "std:metal" });
  const lv = Math.round(Hh / 12);
  for (let k = 0; k <= lv; k++) {
    const y = (Hh / lv) * k;
    for (const s of [-1, 1]) { w.box(cx, y, cz + s * h, B, 0.6, 0.6, c, { mat: "std:metal" }); w.box(cx + s * h, y, cz, 0.6, 0.6, B, c, { mat: "std:metal" }); }
    if (k < lv) { const y2 = (Hh / lv) * (k + 1); for (const s of [-1, 1]) { beam(w, [cx - h, y + 0.3, cz + s * h], [cx + h, y2 + 0.3, cz + s * h], 0.4, 0.4, c, { col: false }); beam(w, [cx + s * h, y + 0.3, cz - h], [cx + s * h, y2 + 0.3, cz + h], 0.4, 0.4, c, { col: false }); } }
  }
  glow(w, cx, Hh + 0.3, cz, B + 1.4, 0.4, B + 1.4, RED);
}
// 철골 수직 고리 (면이 앞뒤를 향하는 큰 루프): 중심 높이 y, 반지름 R — 기체가 가운데로 빠져 나간다
function loopRing(w, r, f, y, R, c = RED) {
  const [cx, cz] = at(r, f), N = 20;
  for (let i = 0; i < N; i++) {
    const a0 = (i / N) * Math.PI * 2, a1 = ((i + 1) / N) * Math.PI * 2;
    beam(w, [cx + Math.cos(a0) * R, y + Math.sin(a0) * R + 0.5, cz], [cx + Math.cos(a1) * R, y + Math.sin(a1) * R + 0.5, cz], 1.0, 1.0, c, { mat: "std:metal" });
  }
  glow(w, cx, y - R + 0.05, cz, 0.5, 0.2, 2, CYAN);
  w.box(cx, 0, cz, 1.6, y - R + 0.6, 1.6, STEEL, { mat: "std:metal" });   // 받침 기둥
  w.gap("고리", cx, y, cz, 0, R * 1.5, R * 1.5, 300);
}
// 철골 아치 (면이 앞뒤를 향함): 폭 span, 높이 rise
function portal(w, r, f, span, rise, c = STEEL) {
  const [cx, cz] = at(r, f), N = 12;
  for (let i = 0; i < N; i++) {
    const a0 = (i / N) * Math.PI, a1 = ((i + 1) / N) * Math.PI;
    beam(w, [cx + Math.cos(a0) * span / 2, rise * 0.45 + Math.sin(a0) * rise * 0.55 + 0.4, cz], [cx + Math.cos(a1) * span / 2, rise * 0.45 + Math.sin(a1) * rise * 0.55 + 0.4, cz], 1.4, 0.9, c, { mat: "std:metal" });
  }
  for (const s of [-1, 1]) w.box(cx + s * span / 2, 0, cz, 1.4, rise * 0.45 + 0.4, 1.4, c, { mat: "std:metal" });
  glow(w, cx, rise + 0.9, cz, 1.4, 0.3, 1.4, CYAN);
  w.gap("아치", cx, rise * 0.45, cz, 0, span - 4, rise * 0.8, 220);
}

function build(w) {
  arenaTerrain(w, S, { c0: 0x7e8696, c1: 0x5e6678, flat: "concrete", flatTint: "0.85, 0.88, 1.0", rockTint: "0.8, 0.82, 0.9", hill: 0.9, seg: trainSeg() });
  homePad(w, RED);
  // 바닥 표시: 중앙 안전 구역 테두리와 높이 눈금 기둥(구역 밖)
  line(w, -31, -6, 31, -6, 0.5, WH); line(w, -31, 56, 31, 56, 0.5, WH); line(w, -31, -6, -31, 56, 0.5, WH); line(w, 31, -6, 31, 56, 0.5, WH);
  for (const [r, f] of [[-31, 0], [31, 0], [-31, 50], [31, 50]]) { post(w, r * 1.12, f, 12, 0xe8e8ea, RED); }
  for (const [r, f, R] of [[0, 8, 3.5], [0, 12, 3.5], [0, 30, 5]]) hoverPad(w, r, f, R, RED);

  // 트릭 타워 단지
  lattice(w, 0, 96, 12, 62);                              // 가운데 철골 탑
  lattice(w, -46, 84, 9, 40); lattice(w, 46, 84, 9, 40);  // 양옆 탑
  loopRing(w, -22, 74, 26, 9, RED); loopRing(w, 22, 74, 26, 9, CYAN);      // 수직 루프 고리 둘
  portal(w, -48, 36, 18, 22); portal(w, 48, 36, 18, 22); portal(w, 0, 124, 26, 30);   // 철골 아치
  // 탑 사이 다리 (아래로 지나갈 수 있다)
  for (const s of [-1, 1]) {
    w.box(X(s * 23), 20, Z(84), 28, 1.4, 6, 0x59606e, { mat: "std:metal" });
    w.gap("다리 밑", X(s * 23), 10, Z(84), 0, 22, 16, 240);
    glow(w, X(s * 23), 21.5, Z(84) + 2.8, 28, 0.15, 0.2, CYAN); glow(w, X(s * 23), 21.5, Z(84) - 2.8, 28, 0.15, 0.2, CYAN);
  }
  // 높이가 다른 기둥 (수직 구조물)
  for (let i = 0; i < 10; i++) {
    const s = i % 2 ? 1 : -1, r = s * (38 + (i >> 1) * 7), f = 56 + (i >> 1) * 12, h = 18 + ((i * 13) % 30);
    w.box(X(r), 0, Z(f), 3, h, 3, i % 3 ? 0x8a909e : 0x6a7282, { mat: "std:concrete", tile: 6 }); glow(w, X(r), h + 0.3, Z(f), 3.4, 0.3, 3.4, i % 2 ? RED : CYAN);
  }
  // 프리스타일 발판 (높이가 다른 착륙 발판)
  for (const [r, f, h] of [[-52, 14, 8], [52, 14, 14], [-70, 52, 22], [70, 52, 28]]) {
    w.cyl(X(r), 0, Z(f), 0.9, h, STEEL, { mat: "std:metal" });
    w.cyl(X(r), h, Z(f), 5.5, 0.6, 0x2a3040, { mat: "std:panel", tile: 4 });
    glow(w, X(r), h + 0.65, Z(f), 9.6, 0.12, 0.4, CYAN); glow(w, X(r), h + 0.65, Z(f), 0.4, 0.12, 9.6, CYAN);
    pool(w, X(r), h + 0.6, Z(f), 6, CYAN, 0.35);
  }
  // 먼 도시 배경
  for (let i = 0; i < 28; i++) { const a = (i / 28) * 6.28, d = 220 + fbm(i, 2, 2) * 40, x = Math.cos(a) * d, z = Z(30) + Math.sin(a) * d, hh = 40 + fbm(i + 3, 7, 2) * 90; w.box(x, 0, z, 20 + fbm(i, 5, 2) * 12, hh, 20 + fbm(i + 9, 5, 2) * 12, 0x8a909c, { mat: "std:facade", tile: 22, ao: false }); }
}

export default {
  id: "train_tower", real: "urban",
  name: "트릭 타워", desc: "비행훈련 곡예·트릭 전용 — 비워 둔 높은 공중과 철골 탑, 수직 루프 고리·아치·다리·프리스타일 발판",
  size: 280, ceiling: 160, seed: 9103,
  env: {
    sky: { top: 0x3a68b8, horizon: 0xf0d8c0, bottom: 0xa8a0a8 }, sunDir: [-0.5, 0.42, -0.55], sunColor: 0xffe2bc, sun: 2.6,
    hemi: 0.8, hemiSky: 0xb4c4e8, hemiGround: 0x6a6e7a, cloud: 0.5, cloudLit: 0xffe8cc, cloudDark: 0x8a90a8,
    fog: { color: 0xd8d0cc, near: 300, far: 1800 }, exposure: 1.0, glow: 1.6,
  },
  spawn: SITE,
  thumb: { pos: [-90, 50, 120], look: [0, 25, 40] },
  build,
  nameOnly: true,
  tracks: [], tracking: [],
};
