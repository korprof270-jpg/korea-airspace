// 비행훈련 전용 훈련장 ② 트랙 코스 — 기동 과정(전진·좌우 이동·선회·8자·물결·급정지)을 위한 포장 트랙과 장애물 레인
//  · 가운데 포장 활주로(앞 0~56 m)는 비워 두고, 왼쪽은 슬라럼 폴·낮은 허들·터널 레인, 오른쪽은 게이트 줄과 선회 오벌
//  · 훈련 구역(좌우 ±30 m · 앞 0~50 m · 높이 45 m)에는 충돌체가 없다. 레인은 그 바깥(±38 m 밖)에 있다
import { arenaTerrain, glow, line, ring, hoverPad, chevron, cone, post, homePad, trainSeg, X, Z, SITE, Y0 } from "./trainkit.js";
import { stripe } from "./arenakit.js";
import { fbm } from "./racekit.js";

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

export default {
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
