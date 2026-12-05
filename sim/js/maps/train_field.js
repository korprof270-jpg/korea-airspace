// 비행훈련 전용 훈련장 ① 연습 들판 — 기초 과정(이륙·호버링·고도·요 / 전진·정지 따위)을 위한 탁 트인 풀밭
//  · 앞으로 곧게 뻗은 직선 레인(10 m 눈금)과 선회 연습용 원·8자 표시, 호버링 연습 패드를 바닥에 그렸다
//  · 훈련 구역(좌우 ±30 m · 앞 0~50 m · 높이 45 m)에는 충돌체가 없다. 둘레에 낮은 헛간·풍향기·나무
import { arenaTerrain, glow, line, ring, hoverPad, chevron, cone, post, homePad, hoop, ramp, trainSeg, X, Z, SITE, Y0 } from "./trainkit.js";
import { fbm } from "./racekit.js";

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

export default {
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
