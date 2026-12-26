// 비행훈련 전용 훈련장 셋 (한 파일로 묶었다)
import * as THREE from "../../vendor/three.module.min.js";
import { DEG, SITE, X, Y0, Z, arenaTerrain, chevron, cone, glow, homePad, hoop, hoverPad, line, pool, post, ramp, ring, trainSeg } from "./trainkit.js";
import { beam, fbm } from "./racekit.js";
import { stripe } from "./arenakit.js";

export const trainField = (() => {
// 비행훈련 전용 훈련장 ① 연습 들판 — 기초 과정(이륙·호버링·고도·요 / 전진·정지 따위)을 위한 탁 트인 풀밭
//  · 앞으로 곧게 뻗은 직선 레인(10 m 눈금)과 선회 연습용 원·8자 표시, 호버링 연습 패드를 바닥에 그렸다
//  · 훈련 구역(좌우 ±30 m · 앞 0~50 m · 높이 45 m)에는 충돌체가 없다. 둘레에 낮은 헛간·풍향기·나무

const S = 120;
function build(w) {
  arenaTerrain(w, S, { c0: 0x78ae58, c1: 0x5c8c48, flat: "grass", flatTint: "1.0, 1.05, 0.95", rockTint: "0.9, 0.9, 0.85", hill: 0.9, seg: trainSeg() });
  const WH = 0xf0f0f2, CY = 0x3ad8ff, OR = 0xffa040;
  homePad(w);
  // 직선 레인: 가운데 선 + 10 m 눈금 + 화살표
  line(w, 0, 6, 0, 56, 0.45, WH);
  for (let f = 10; f <= 50; f += 10) { line(w, -2.5, f, 2.5, f, 0.35, WH); cone(w, -6, f); cone(w, 6, f); }
  for (const f of [18, 34]) chevron(w, 0, f, 1.8, 0xffe070);
  // 호버링 패드 (과목의 정지 지점과 같은 자리)
  for (const [r, f, R] of [[0, 8, 3.5], [0, 14, 3.5], [-11, 14, 3.5], [11, 14, 3.5], [0, 30, 5], [0, 42, 4]]) hoverPad(w, r, f, R, 0x35ff7a);
  // 선회·8자 표시
  ring(w, 0, 28, 16, 28, 0.4, CY);
  ring(w, -13, 26, 13, 22, 0.4, OR); ring(w, 13, 26, 13, 22, 0.4, OR);
  // 오른쪽 줄: 높이가 다른 링 넷 · 왼쪽 줄: 도약 램프 둘과 허들
  [[48, 8, 6, 4.2], [54, 30, 9, 4.2], [48, 52, 7, 4.2], [54, 74, 12, 5]].forEach(([r, f, y, R], i) => hoop(w, r, f, y, R, i % 2 ? 0x3ad8ff : 0xff7a2a));
  ramp(w, -48, 16, 9, 12, 3.4); ramp(w, -48, 46, 9, 14, 5);
  for (const s of [-1, 1]) w.cyl(X(-48 + s * 6), 0, Z(74), 0.35, 5, 0xffd23a, { rt: 0.35, mat: "paint" });
  w.box(X(-48), 4.6, Z(74), 13, 0.35, 0.35, 0xffd23a, {});
  w.gap("허들", X(-48), 2.4, Z(74), 0, 11, 4, 150);
  // 둘레: 낮은 헛간, 풍향기, 나무, 바위
  w.box(X(-62), 0, Z(22), 16, 7, 26, 0xd8d0c0, { mat: "std:concrete", tile: 6 });
  w.box(X(-62), 7, Z(22), 17, 0.8, 27, 0x7a4a3a, {});
  w.box(X(-62), 0, Z(-6), 12, 4.5, 10, 0xc8c0b0, { mat: "std:concrete", tile: 6 });
  post(w, 44, 18, 9, 0xe8e8ea, 0xff8a30); w.box(X(44), 8.2, Z(18) - 1.6, 0.2, 1.1, 3.2, 0xff6a2a, { col: false });
  post(w, -44, 46, 9, 0xe8e8ea, 0xff8a30);
  for (let i = 0; i < 110; i++) {
    const a = fbm(i * 3.1, 1.7, 2) * 6.28, d = 56 + fbm(i * 5.3, 9.1, 2) * 70, x = X(0) + Math.cos(a) * d * 1.3, z = Z(25) + Math.sin(a) * d;
    if (Math.abs(x) < 66 && z > Z(86) && z < Z(-18)) continue;
    w.tree(x, z, 0.9 + fbm(i, 4.4, 2) * 0.7, i % 4 ? "round" : "pine");
  }
  for (let i = 0; i < 40; i++) { const x = (fbm(i * 7.7, 2.2, 2) - 0.5) * 220, z = (fbm(i * 4.1, 8.8, 2) - 0.5) * 220; if (Math.abs(x) > 66 || z < Z(86) || z > Z(-18)) w.rock(x, z, 0.8 + fbm(i, 3, 2) * 2, 0x8a8a80); }
}

return {
  id: "train_field", real: "day",
  name: "연습 들판", desc: "비행훈련 기초 과정 전용 — 직선 레인·선회 표시·호버링 패드가 있는 탁 트인 풀밭",
  size: 260, ceiling: 140, seed: 9101,
  env: {
    sky: { top: 0x4a86d0, horizon: 0xdceaf4, bottom: 0xb8c8d8 }, sunDir: [-0.45, 0.62, -0.5], sunColor: 0xfff2dc, sun: 2.6,
    hemi: 0.85, hemiSky: 0xbcd4f0, hemiGround: 0x7a9a6a, cloud: 0.5, cloudLit: 0xffffff, cloudDark: 0x9ab0c8,
    fog: { color: 0xcfe0ee, near: 300, far: 1800 }, exposure: 1.0, glow: 1.4,
  },
  spawn: SITE,
  thumb: { pos: [-70, 40, 100], look: [0, 6, 20] },
  build,
  nameOnly: true,
  tracks: [], tracking: [],
};
})();

export const trainTrack = (() => {
// 비행훈련 전용 훈련장 ② 트랙 코스 — 기동 과정(전진·좌우 이동·선회·8자·물결·급정지)을 위한 포장 트랙과 장애물 레인
//  · 가운데 포장 활주로(앞 0~56 m)는 비워 두고, 왼쪽은 슬라럼 폴·낮은 허들·터널 레인, 오른쪽은 게이트 줄과 선회 오벌
//  · 훈련 구역(좌우 ±30 m · 앞 0~50 m · 높이 45 m)에는 충돌체가 없다. 레인은 그 바깥(±38 m 밖)에 있다

const S = 130;
const YEL = 0xffd23a, WH = 0xf0f0f2, STEEL = 0x70798a;
function build(w) {
  arenaTerrain(w, S, { c0: 0x7a8088, c1: 0x5a6068, flat: "asphalt", flatTint: "0.9, 0.92, 1.0", rockTint: "0.8, 0.82, 0.88", hill: 0.8, seg: trainSeg() });
  homePad(w, 0x3ad8ff);
  // 포장 활주로
  stripe(w, X(0), 0.03, Z(25), 20, 66, 0x30343c, {});
  for (const s of [-1, 1]) line(w, s * 9.4, -6, s * 9.4, 60, 0.5, WH);
  for (let f = 4; f < 54; f += 8) line(w, 0, f, 0, f + 4, 0.4, YEL);
  line(w, -9, 54, 9, 54, 1.1, WH);
  for (let f = 10; f <= 50; f += 10) cone(w, -11, f), cone(w, 11, f);
  for (const [r, f, R] of [[0, 14, 3.5], [-11, 14, 3.5], [11, 14, 3.5], [0, 30, 5], [0, 42, 4], [0, 8, 3.5]]) hoverPad(w, r, f, R, 0x3ad8ff);
  ring(w, 0, 28, 16, 28, 0.4, YEL); ring(w, -13, 26, 13, 22, 0.4, 0xff8a30); ring(w, 13, 26, 13, 22, 0.4, 0xff8a30);
  for (const f of [20, 36]) chevron(w, 0, f, 1.8, YEL);

  // 왼쪽 레인(r -72 ~ -40): 슬라럼 폴 · 허들 · 터널
  line(w, -42, 0, -42, 92, 0.4, WH); line(w, -72, 0, -72, 92, 0.4, WH);
  for (let i = 0; i < 9; i++) { const f = 8 + i * 7, r = -51 - (i % 2 ? 9 : 0); w.cyl(X(r), 0, Z(f), 0.4, 8, i % 2 ? 0xff7a2a : 0xf0f0f0, { rt: 0.4, mat: "paint" }); glow(w, X(r), 8.2, Z(f), 0.9, 0.5, 0.9, i % 2 ? 0xff7a2a : 0x3ad8ff); }
  for (const f of [74, 84]) { for (const s of [-1, 1]) w.cyl(X(-57 + s * 6.5), 0, Z(f), 0.35, 4, YEL, { rt: 0.35, mat: "paint" }); w.box(X(-57), 3.6, Z(f), 14, 0.35, 0.35, YEL, {}); }   // 낮은 허들
  // 터널 (안폭 10 m · 높이 7 m · 길이 24 m)
  const tf = 100;
  for (const s of [-1, 1]) w.box(X(-57 + s * 6), 0, Z(tf), 2, 8, 24, 0x8a909a, { mat: "std:concrete", tile: 5 });
  w.box(X(-57), 7.2, Z(tf), 14, 1.4, 24, 0x7a808a, { mat: "std:concrete", tile: 5 });
  glow(w, X(-57), 6.9, Z(tf), 0.3, 0.2, 22, 0xfff0c0);
  w.gap("터널", X(-57), 3.6, Z(tf), 0, 9, 6, 260);
  for (const f of [74, 84]) w.gap("허들", X(-57), 1.9, Z(f), 0, 11, 3, 180);

  // 오른쪽 레인(r 40 ~ 72): 게이트 줄 (문 모양 포털) + 선회 오벌
  line(w, 42, 0, 42, 92, 0.4, WH); line(w, 72, 0, 72, 92, 0.4, WH);
  for (let i = 0; i < 6; i++) {
    const f = 10 + i * 14, r = 57 + (i % 2 ? 5 : -5), W = 10;
    for (const s of [-1, 1]) w.cyl(X(r + s * W / 2), 0, Z(f), 0.45, 8, 0xe8e8ea, { rt: 0.45, mat: "paint" });
    w.box(X(r), 8, Z(f), W + 1, 0.7, 0.7, 0x3ad8ff, { mat: "glow", col: false });
    w.box(X(r), 7.6, Z(f), W + 1.4, 0.4, 0.5, 0x2a3040, {});
    w.gap("게이트", X(r), 3.9, Z(f), 0, W - 1.2, 6.6, 160);
  }
  ring(w, 57, 108, 12, 24, 0.5, 0x3ad8ff);
  // 둘레: 관제탑 · 대기 장비 · 나무 몇 그루
  w.box(X(-96), 0, Z(10), 8, 18, 8, 0xc8ccd4, { mat: "std:concrete", tile: 6 }); w.box(X(-96), 18, Z(10), 11, 4, 11, 0x40566a, { mat: "glass", col: false }); glow(w, X(-96), 22.3, Z(10), 12, 0.3, 12, 0xffd9a0);
  for (let i = 0; i < 6; i++) w.container(X(96 + (i % 2) * 3), 1.3 + (i > 3 ? 2.6 : 0), Z(10 + i * 8), 90, [0xb5452f, 0x3a6a8a, 0x8a8a40][i % 3]);
  for (let i = 0; i < 70; i++) { const a = fbm(i * 3.1, 1.7, 2) * 6.28, d = 100 + fbm(i * 5.3, 9.1, 2) * 70, x = Math.cos(a) * d * 1.2, z = Z(40) + Math.sin(a) * d; if (Math.abs(x) < 120 && z > Z(130) && z < Z(-20)) continue; w.tree(x, z, 1 + fbm(i, 4, 2) * 0.6, "round"); }
}

return {
  id: "train_track", real: "day",
  name: "트랙 코스", desc: "비행훈련 기동 과정 전용 — 포장 트랙, 슬라럼 폴·허들·터널 레인, 게이트 줄",
  size: 280, ceiling: 140, seed: 9102,
  env: {
    sky: { top: 0x4a7ec8, horizon: 0xe4e8ee, bottom: 0xb8c0cc }, sunDir: [-0.4, 0.55, -0.6], sunColor: 0xfff0d8, sun: 2.6,
    hemi: 0.85, hemiSky: 0xbcccec, hemiGround: 0x7a808a, cloud: 0.45, cloudLit: 0xffffff, cloudDark: 0x9ab0c8,
    fog: { color: 0xd4dce8, near: 300, far: 1800 }, exposure: 1.0, glow: 1.4,
  },
  spawn: SITE,
  thumb: { pos: [-80, 45, 110], look: [0, 6, 10] },
  build,
  nameOnly: true,
  tracks: [], tracking: [],
};
})();

export const trainTower = (() => {
// 비행훈련 전용 훈련장 ③ 트릭 타워 — 곡예 과정·트릭 연습(롤·플립·루프·배면·다이브)을 위한 높은 공중
//  · 훈련 구역(좌우 ±30 m · 앞 0~50 m · 높이 55 m)은 완전히 비워 둔다 — 높이가 곧 안전
//  · 그 앞(f 70 이상)에 트릭 타워: 철골 탑, 수직 루프 고리, 철골 아치, 탑 사이 다리, 높이가 다른 기둥들, 프리스타일 발판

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

return {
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
})();
