// 네온 시티 외곽(확장분): 옛 격자(±203) 바깥을 한 바퀴 도는 순환대로와 그 바깥 띠
//  · 북: 방송탑 광장(150m 송신탑·방송국·접시 안테나 마당)   · 동: 강나루 부두(하류로 넓어진 강, 부두 크레인·화물선·컨테이너)
//  · 남: 종합운동장(관중석·조명탑·전광판)                    · 서: 상류 수문(수문 셋·취수탑·펌프장)
//  · 그 사이는 낮은 앞 건물과 높은 뒤 건물로 메우고, 맵 경계 밖은 충돌 없는 원경으로 채운다
//  · 주 비행로 유도등: 순환대로 한 바퀴 · 천변 물길(동서) · 북대로(x=-30) · 남대로(x=30)
//  · 도심 안쪽에서 건물을 덜어 내고 비운 광장 셋(역 광장·단지 공원·자재 야적장)도 여기서 짓는다
// 여기서 쓰는 난수는 따로 둔 씨앗에서 나온다(기존 구역의 난수 순서를 건드리지 않게)
import * as THREE from "../../vendor/three.module.min.js";
import { rng } from "../config.js";
import { lane } from "./lanes.js";
import { DEG, MAG, CYA, YEL, GRN, ORG, VIO, RED, WARM, WHT, NEON, TRS, G, ring, bar, truss, gable, hip, tree, people } from "./city-kit.js";

export const BLVD = 220;                 // 순환대로 중심선(±). 폭 34m: 203..237
export const BASIN = 240;                // |x| 가 이보다 크면 천변이 강으로 넓어진다
export const BZ0 = 22, BZ1 = 98;         // 넓어진 강의 z 범위
const B0 = 203, B1 = 237, OUT = 323;     // 순환대로 안쪽·바깥쪽 가장자리, 바깥 띠 끝
const GATE_X = -304;                     // 수문이 강을 가로지르는 자리

// 주 비행로가 지나는 옛 도로 구간: 북대로 x=-30 (z -205..47), 남대로 x=30 (z 73..205)
export const onLaneRoad = (x, z, m = 10.5) => (Math.abs(x + 30) < m && z > -205 && z < 47) || (Math.abs(x - 30) < m && z > 73 && z < 205);

const COOL = [0x6f7a8c, 0x5d6678, 0x66758a, 0x566a7a, 0x4f5a70, 0x7a8496], MID = [0x7a7384, 0x80796e, 0x6c7480, 0x77706a];
const BOXC = [0xb5452f, 0x2f6fa0, 0x3d8a5a, 0xd9d9d9, 0xc9a23a, 0x7a4a9a, 0x2b6f6a];
const glow = (w, x, y, z, sx, sy, sz, c, o) => w.box(x, y, z, sx, sy, sz, c, { mat: "glow", col: false, ...o });
const P = (w, x, y, z, sx, sy, sz, c, o) => w.box(x, y, z, sx, sy, sz, c, { col: false, ...o });
const conc = (w, x, y, z, sx, sy, sz, c = 0x4a4f5a, o) => w.box(x, y, z, sx, sy, sz, c, { mat: "std:concrete", tile: 6, ...o });
const dim = (c, k) => new THREE.Color(c).multiplyScalar(k).getHex();
const pick = (w, a) => a[(w.rand() * a.length) | 0];

// 바깥 띠 좌표: side 0 북 · 1 동 · 2 남 · 3 서.  t = 순환대로를 따라가는 좌표(북·남은 x, 동·서는 z), d = 중심에서 바깥으로 잰 거리
const at = (side, t, d) => (side === 0 ? [t, -d] : side === 2 ? [t, d] : side === 1 ? [d, t] : [-d, t]);
const dims = (side, wt, wd) => (side % 2 ? [wd, wt] : [wt, wd]);

// x 방향으로 긴 상자: 날 수 있는 범위(±360)는 60m 조각 충돌체, 그 밖은 장식만
function longX(w, x0, x1, y, z, sy, sz, color, o = {}) {
  const IN = 360, a = Math.min(x0, x1), b = Math.max(x0, x1);
  for (let x = a; x < b - 0.01;) {
    const out = x < -IN || x >= IN, e = out ? (x < -IN ? Math.min(b, -IN) : b) : Math.min(x + 60, b, IN);
    w.box((x + e) / 2, y, z, e - x, sy, sz, color, { ...o, col: !out });
    x = e;
  }
}

// 창문 빛 건물 한 동: 몸체 + 옥상 난간 (+ 네온 테두리·세로 간판·옥상 설비)
function bldg(w, K, x, z, sx, sz, h, c, o = {}) {
  const r = w.rand;
  w.box(x, 0, z, sx, h, sz, c, { mat: "lit:facadelit", tile: 24, ao: false, col: o.col !== false });
  P(w, x, h, z, sx + 0.6, 0.7, sz + 0.6, 0x343943);
  if (o.plain) return;
  const nc = o.neon ?? pick(w, NEON);
  if (r() < 0.5) for (const e of [-1, 1]) { glow(w, x, h + 0.5, z + e * sz * 0.485, sx * 0.97, 0.25, 0.25, nc); glow(w, x + e * sx * 0.485, h + 0.5, z, 0.25, 0.25, sz * 0.97, nc); }
  if (r() < 0.55) { const e = r() < 0.5 ? 1 : -1, sh = Math.min(h * 0.4, 14); if (r() < 0.5) glow(w, x + e * (sx / 2 + 0.25), h * 0.45, z + (r() - 0.5) * sz * 0.5, 0.4, sh, 2.2, nc); else glow(w, x + (r() - 0.5) * sx * 0.5, h * 0.45, z + e * (sz / 2 + 0.25), 2.2, sh, 0.4, nc); }
  if (r() < 0.6) P(w, x + (r() - 0.5) * (sx - 9), h + 0.7, z + (r() - 0.5) * (sz - 9), 3 + r() * 3, 1.4 + r() * 1.4, 3 + r() * 3, 0x5a616c);
  if (h > 48) K.beacons.push([x, h + 2, z, 0.7]);
}

// ── 순환대로: 차선·가로등·천변을 건너는 다리 ──
function boulevard(w, K) {
  const skipLamp = (side, t) => (side === 0 && t > -90 && t < 30) || (side === 2 && t > 10 && t < 50) || (side % 2 === 1 && t > BZ0 - 6 && t < BZ1 + 6) || Math.abs(t - 150) < 9 && side % 2 === 1;
  for (let side = 0; side < 4; side++) {
    const alongX = side % 2 === 0, ry = [0, -90, 180, 90][side];
    for (let t = -BLVD + 5; t < BLVD; t += 10) {
      if (!alongX && t > 46 && t < 74) continue;                                   // 다리 위는 따로
      for (const off of [-5.7, 5.7]) { const [x, z] = at(side, t, BLVD + off), [sx, sz] = dims(side, 4, 0.2); glow(w, x, 0.03, z, sx, 0.03, sz, 0x3c4048); }
    }
    for (const [off, c] of [[0, 0x55501e], [-16.4, 0x3c4048], [16.4, 0x3c4048]]) { const [x, z] = at(side, 0, BLVD + off), [sx, sz] = dims(side, 2 * BLVD + (off > 0 ? 33 : -33) * (off ? 1 : 0), 0.2); glow(w, x, 0.03, z, sx, 0.03, sz, c); }
    // 바깥쪽 가장자리의 가로등(팔을 길 쪽으로), 안쪽 가장자리는 바닥 불빛만
    for (let t = -225; t <= 225; t += 30) {
      const [ix, iz] = at(side, t + 15, B0 + 2.6); w.pool(ix, 0.05, iz, 8, WARM, 0.36);
      if (skipLamp(side, t)) continue;
      const [x, z] = at(side, t, B1 + 1.3); w.lamp(x, z, 9, WARM, ry, 2.6);
    }
  }
  // 천변을 건너는 다리(폭 34m): 아래로는 물길 비행로가 지난다
  for (const s of [-1, 1]) {
    const bx = s * BLVD;
    conc(w, bx, -1.2, 60, 34, 1.22, 22.2, 0x454a55);
    P(w, bx, 0.02, 60, 31, 0.035, 22.2, 0x33363e, { mat: "std:wetasphalt", tile: 9 });
    for (const e of [-1, 1]) { w.box(bx + e * 16.6, 0.02, 60, 0.4, 1.0, 22.2, 0x596273); glow(w, bx + e * 16.6, 1.02, 60, 0.12, 0.08, 22.2, WARM); }
    for (const z of [53, 60, 67]) glow(w, bx, -1.3, z, 32, 0.08, 0.4, CYA);
    w.gap("순환대로 다리 아래", bx, -3.4, 60, 90, 20.5, 4, 220);
  }
}

// ── 넓어진 강(동·서 공통): 강바닥과 안벽 ──
function basin(w, s) {
  P(w, s * 585, -7.6, 60, 690, 0.6, BZ1 - BZ0, 0x0b1820, { ao: false });
  for (const [z, c] of [[BZ0 - 0.75, CYA], [BZ1 + 0.75, MAG]]) {
    longX(w, s * BASIN, s * 930, -7.6, z, 7.6, 1.5, 0x4a4f5a, { mat: "std:concrete", tile: 6 });
    glow(w, s * 300, -1.2, z + (z < 60 ? 0.78 : -0.78), 120, 0.16, 0.06, dim(c, 0.8));
    P(w, s * 300, 0, z + (z < 60 ? -1.2 : 1.2), 120, 0.3, 0.9, 0x8a8f9a, { mat: "std:hazard", tile: 2 });      // 안벽 끝 경계 띠
  }
  for (const zc of [(BZ0 + 49) / 2, (BZ1 + 71) / 2]) conc(w, s * (BASIN - 0.75), -7.6, zc, 1.5, 7.6, 49 - BZ0, 0x4a4f5a);
}

// ── 동: 강나루 부두 ── 부두 크레인(임무 장치)·정박한 화물선·컨테이너 야드·창고
function port(w, K) {
  const r = w.rand, CR = 0xe0502a;
  basin(w, 1);
  for (const [zc, dz] of [[-1.5, 43], [121, 44]]) P(w, 280, 0, zc, 86, 0.18, dz, 0x4c505a, { mat: "std:concrete", tile: 5 });     // 부두 바닥(북·남)
  // 부두 크레인: 북쪽 부두 끝에 서서 팔을 강 위로 내민다
  const cx = 292;
  for (const z of [0, 16]) {
    for (const e of [-7, 7]) { w.box(cx + e, 0.18, z, 1.3, 26, 1.3, CR, { mat: "paint" }); glow(w, cx + e, 0.4, z, 1.5, 0.5, 1.5, dim(YEL, 0.8)); }
    w.box(cx, 5.2, z, 15.3, 1.2, 1.2, CR, { mat: "paint" }); w.box(cx, 25, z, 15.3, 1.4, 1.4, CR, { mat: "paint" });
    P(w, cx, 0.18, z, 26, 0.12, 0.5, 0x8a909c, { mat: "metal" });                                                                  // 레일
  }
  for (const e of [-7, 7]) w.box(cx + e, 25, 8, 1.2, 1.4, 16, CR, { mat: "paint" });
  w.box(cx, 26.4, 3, 8, 4.4, 9, 0xdfe3ea, { mat: "paint" });                                                                        // 기계실
  w.box(cx, 26.4, 22, 2.4, 1.6, 62, CR, { mat: "paint" });                                                                          // 팔(z -9..53)
  glow(w, cx, 26.2, 22, 0.3, 0.14, 62, dim(ORG, 0.9));
  bar(w, cx, 30.8, 3, cx, 43, 9, 0.3, CR); bar(w, cx, 43, 9, cx, 28, 16, 0.3, CR);
  bar(w, cx, 43, 9, cx, 28, 52, 0.12, 0x2c3138); bar(w, cx, 43, 9, cx, 28, -8, 0.12, 0x2c3138);
  w.col.addCapsule(new THREE.Vector3(cx, 30, 4), new THREE.Vector3(cx, 43, 9), 0.6);
  K.beacons.push([cx, 43.8, 9, 0.8], [cx, 28.6, 53], [cx, 28.6, -9]);
  w.box(cx, 24.9, 36, 3, 1.5, 3, 0x30343c);                                                                                         // 트롤리
  for (const [dx, dz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) bar(w, cx + dx, 24.9, 36 + dz, cx + dx * 5, 14.2, 36 + dz, 0.04, 0x2c3138);
  w.container(cx, 11.6, 36, 0, 0x2f6fa0);
  w.gap("부두 크레인 다리 사이", cx, 13, 8, 90, 13, 18, 450); w.gap("부두 크레인 화물 아래", cx, 5.5, 36, 90, 16, 11, 500);
  w.pool(cx, 0.2, 8, 16, WARM, 0.35);
  // 화물선: 북쪽 안벽에 붙여 정박
  const sz = 30.5;
  w.box(286, -6.4, sz, 72, 4.2, 13, 0x7a2a26, { mat: "paint" }); w.box(286, -2.2, sz, 72, 1.4, 13, 0x1c2026, { mat: "paint" });
  w.box(248.5, -6.4, sz, 9.2, 5.6, 9.2, 0x1c2026, { ry: 45, mat: "paint" });                                                       // 뱃머리
  P(w, 286, -0.8, sz, 70, 0.1, 11.6, 0x5a3a34);
  for (let i = 0; i < 4; i++) for (let k = 0; k < 4; k++) { const n = 1 + ((r() * 3) | 0); for (let y = 0; y < n; y++) w.container(259 + i * 12.6, -0.7 + y * 2.6, 26.6 + k * 2.6, 0, pick(w, BOXC)); }
  w.box(314.5, -0.8, sz, 9, 10.4, 11, 0xdfe3ea, { mat: "lit:facadelit", tile: 12, ao: false });                                    // 선교
  w.box(314.5, 9.6, sz, 11, 0.5, 13, 0x3a4050, { col: false }); w.cyl(317, 10.1, sz, 1.5, 4.6, 0xb5452f, { mat: "paint" });
  w.pipe(312, 10.1, sz, 312, 17.5, sz, 0.14, 0x8a909c); K.beacons.push([312, 18, sz, 0.5]);
  glow(w, 310, 8, sz - 5.6, 0.4, 0.4, 0.2, GRN); glow(w, 310, 8, sz + 5.6, 0.4, 0.4, 0.2, RED);
  for (const x of [262, 286, 310]) { w.box(x, 0.18, 20.2, 0.7, 0.8, 0.7, 0x2c3138); bar(w, x, 0.8, 20.2, x, -0.9, 24.2, 0.05, 0x8a7a5c); }   // 계선주와 밧줄
  // 컨테이너 야드(북쪽 부두의 길가 쪽)
  for (let i = 0; i < 6; i++) for (let k = 0; k < 3; k++) {
    if (i === 3) continue;                                                                                                         // 크레인 뒤는 통로
    const n = 1 + ((r() * 3) | 0); for (let y = 0; y < n; y++) w.container(249 + i * 13.4, 0.18 + y * 2.6, -19.4 + k * 2.7, 0, pick(w, BOXC));
  }
  // 남쪽 부두: 박공 지붕 창고 둘과 하역 마당
  for (const [x, c] of [[264, 0x5d6678], [312, 0x6c7480]]) {
    w.box(x, 0.18, 128, 38, 8.4, 22, c, { mat: "std:corrug", tile: 4 });
    gable(w, x, 8.58, 128, 22.8, 3.6, 38.6, 0x2c3138, { ry: 90 });
    for (const e of [-10, 0, 10]) { glow(w, x + e, 0.4, 116.94, 6.4, 5, 0.1, dim(WARM, 0.35)); w.pool(x + e, 0.25, 113, 6, WARM, 0.35); }
    glow(w, x, 8.3, 116.9, 38, 0.2, 0.1, x < 290 ? CYA : MAG);
  }
  for (const [x, z, n] of [[288, 122, 2], [288, 124.8, 1], [336, 120, 2]]) for (let y = 0; y < n; y++) w.container(x, 0.18 + y * 2.6, z, 90, pick(w, BOXC));
  // 높은 조명 기둥(부두 네 귀퉁이)과 수면 부표
  for (const [x, z] of [[243, -20], [338, -20], [243, 140], [338, 140]]) {
    w.pipe(x, 0, z, x, 24, z, 0.3, 0x8a909c); glow(w, x, 23.6, z, 3.2, 0.5, 3.2, dim(WHT, 0.9)); w.pool(x, 0.2, z, 22, WHT, 0.3); K.beacons.push([x, 25, z, 0.4]);
  }
  for (const [x, z, c] of [[258, 44, GRN], [258, 76, RED], [320, 76, RED], [334, 50, GRN]]) { w.cyl(x, -5.7, z, 0.7, 1.5, 0xc0392b, { mat: "paint", col: false }); glow(w, x, -4.2, z, 0.4, 0.5, 0.4, c); w.pool(x, -5.4, z, 4, c, 0.3); }
  w.pool(285, -5.4, 62, 30, CYA, 0.12);
}

// ── 서: 상류 수문 ── 문 셋(가운데는 높이 들려 있어 통과 가능)·권양기 탑·취수탑·펌프장
function floodgate(w, K) {
  const X = GATE_X, STEEL = 0x3d6a8a;
  basin(w, -1);
  for (const [zc, dz] of [[-1.5, 43], [121, 44]]) P(w, -280, 0, zc, 86, 0.18, dz, 0x4c505a, { mat: "std:concrete", tile: 5 });
  const piers = [[23.5, 3], [48, 4], [72, 4], [96.5, 3]];
  for (const [zc, dz] of piers) {
    conc(w, X, -7.6, zc, 7, 26, dz, 0x5a606c);
    w.box(X, 18.4, zc, 6, 5.2, Math.max(dz, 4) + 1, 0x66758a, { mat: "lit:facadelit", tile: 12, ao: false });               // 권양기 탑
    P(w, X, 23.6, zc, 6.6, 0.5, Math.max(dz, 4) + 1.6, 0x343943); glow(w, X, 23.5, zc, 6.7, 0.14, Math.max(dz, 4) + 1.7, CYA);
    for (const e of [-1, 1]) glow(w, X + e * 3.56, -4.5, zc, 0.1, 16, 0.5, dim(CYA, 0.7));
    K.beacons.push([X, 24.8, zc, 0.5]);
  }
  conc(w, X, 14, 60, 6, 2, 76, 0x596273);                                                                                     // 관리교
  for (const e of [-1, 1]) { P(w, X + e * 2.9, 16, 60, 0.15, 1.1, 76, 0x8a909c); glow(w, X + e * 3.06, 14.3, 60, 0.08, 0.2, 76, dim(WARM, 0.8)); }
  // 수문: [가운데 z, 폭, 문 아랫변 높이]. 문 아래로 날아서 지날 수 있다
  for (const [zc, wd, y0] of [[35.5, 21, 0.5], [60, 20, 5.5], [84.5, 21, 0.5]]) {
    w.box(X, y0, zc, 1.4, 8.4, wd, STEEL, { mat: "std:panel", tile: 4 });
    P(w, X, y0, zc, 1.6, 1.0, wd, 0xdadada, { mat: "std:hazard", tile: 2 });
    for (const e of [-1, 1]) { glow(w, X + e * 0.76, y0 - 0.2, zc, 0.08, 0.2, wd, YEL); for (const k of [-0.3, 0.3]) bar(w, X + e * 0.5, y0 + 8.4, zc + k * wd, X + e * 0.5, 14, zc + k * wd, 0.1, 0x2c3138); }
    glow(w, X, -5.42, zc, 5, 0.04, wd - 1, dim(CYA, 0.5));
    w.gap(y0 > 3 ? "수문 통과" : "낮은 수문 아래", X, (y0 - 5.5) / 2, zc, 90, wd - 2, y0 + 5.5, y0 > 3 ? 500 : 750);
  }
  // 취수탑(수문 위쪽 호수)과 연결 다리
  w.cyl(-334, -7.6, 40, 4.2, 24, 0x7a8496, { mat: "std:concrete", tile: 6 }); w.cyl(-334, 16.4, 40, 5.4, 3.4, 0x66758a, { mat: "lit:facadelit", tile: 12, ao: false });
  ring(w, -334, 16.5, 40, 5.5, 0.2, CYA, { col: false, seg: 28, sides: 4 }); K.beacons.push([-334, 21, 40, 0.6]);
  w.box(-334, 14.6, 30, 2.2, 0.5, 18, 0x596273);
  // 북쪽 둑: 펌프장과 방류관 셋, 조압 수조
  w.box(-282, 0.18, -9, 28, 9.5, 16, 0x5d6678, { mat: "std:panel", tile: 4 }); P(w, -282, 9.68, -9, 28.6, 0.6, 16.6, 0x343943);
  glow(w, -282, 9.4, -0.94, 28, 0.2, 0.1, CYA); for (const e of [-9, 0, 9]) glow(w, -282 + e, 2.2, -0.94, 4.4, 3.2, 0.1, dim(WARM, 0.4));
  for (const e of [-8, 0, 8]) { w.pipe(-282 + e, 3.2, -1, -282 + e, 1.6, 14, 1.2, 0x6a7280, { mat: "metal" }); w.pipe(-282 + e, 1.6, 14, -282 + e, -5.2, 24.5, 1.2, 0x6a7280, { mat: "metal" }); ring(w, -282 + e, 1.6, 14, 1.35, 0.14, ORG, { axis: "z", col: false, seg: 14, sides: 4, mat: "paint" }); }
  w.cyl(-316, 0.18, -10, 6, 13, 0x8a93a8, { mat: "std:panel", tile: 4 }); ring(w, -316, 13.2, -10, 6.1, 0.18, GRN, { col: false, seg: 28, sides: 4 });
  // 남쪽 둑: 관리동과 변전 설비
  w.box(-262, 0.18, 126, 24, 8, 14, 0x66758a, { mat: "lit:facadelit", tile: 12, ao: false }); P(w, -262, 8.18, 126, 24.6, 0.6, 14.6, 0x343943);
  w.pipe(-254, 8.2, 126, -254, 21, 126, 0.16, 0x8a909c); K.beacons.push([-254, 21.5, 126, 0.5]);
  w.mesh(G.cone(10, 0.2), TRS(-268, 10.6, 124, 30, 2.2, 0.9, 2.2, 50), 0xdfe3ea, "paint");
  for (let i = 0; i < 3; i++) for (let k = 0; k < 2; k++) { const x = -300 - i * 8, z = 120 + k * 10; w.box(x, 0.18, z, 4, 3.4, 3, 0x5a616c, { mat: "std:panel", tile: 2 }); for (const e of [-1.2, 0, 1.2]) glow(w, x + e, 3.6, z, 0.3, 1.1, 0.3, dim(CYA, 0.6)); }
  for (const [x, z] of [[-243, -20], [-338, -20], [-243, 140], [-338, 140]]) { w.pipe(x, 0, z, x, 20, z, 0.26, 0x8a909c); glow(w, x, 19.7, z, 2.8, 0.45, 2.8, dim(WHT, 0.9)); w.pool(x, 0.2, z, 20, WHT, 0.3); }
  w.pool(-270, -5.4, 60, 30, CYA, 0.14);
}

// ── 북: 방송탑 광장 ── 150m 송신탑(임무 장치)·방송국·접시 안테나 마당
function broadcast(w, K) {
  const cx = -30, tz = -312, r = w.rand;
  P(w, cx, 0, -280, 106, 0.18, 86, 0x4f5462, { mat: "std:concrete", tile: 5 });
  for (const [R, c] of [[14, CYA], [27, MAG]]) ring(w, cx, 0.24, -268, R, 0.16, dim(c, 0.7), { col: false, seg: 56, sides: 4 });
  w.pool(cx, 0.22, -268, 30, CYA, 0.16);
  // 송신탑: 네 다리가 위로 모이는 격자탑. 다리 사이로 통과할 수 있다
  const LV = [0, 14, 28, 42, 56, 70, 84, 96], hw = (y) => 3 + 10 * Math.pow(1 - y / 96, 1.5), RW = [0xd8442e, 0xe8ecf2];
  for (let i = 0; i < LV.length - 1; i++) {
    const y0 = LV[i], y1 = LV[i + 1], a = hw(y0), b = hw(y1), c = RW[i % 2];
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      bar(w, cx + sx * a, y0, tz + sz * a, cx + sx * b, y1, tz + sz * b, 0.55, c, "paint", 6);
      w.col.addCapsule(new THREE.Vector3(cx + sx * a, y0, tz + sz * a), new THREE.Vector3(cx + sx * b, y1, tz + sz * b), 0.7);
      bar(w, cx + sx * b, y1, tz + sz * b, cx - sz * b, y1, tz + sx * b, 0.28, c, "paint", 4);                       // 가로대
      bar(w, cx + sx * a, y0, tz + sz * a, cx - sz * b, y1, tz + sx * b, 0.2, c, "paint", 4);                        // 사재
      bar(w, cx - sz * a, y0, tz + sx * a, cx + sx * b, y1, tz + sz * b, 0.2, c, "paint", 4);
    }
    glow(w, cx, y1 - 0.2, tz, b * 2 + 0.4, 0.22, 0.22, dim(i % 2 ? CYA : MAG, 0.8)); glow(w, cx, y1 - 0.2, tz, 0.22, 0.22, b * 2 + 0.4, dim(i % 2 ? CYA : MAG, 0.8));
  }
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { conc(w, cx + sx * 13, 0, tz + sz * 13, 3.4, 1.2, 3.4, 0x5a5f6a); glow(w, cx + sx * 13, 1.2, tz + sz * 13, 3.6, 0.2, 3.6, dim(RED, 0.8)); }
  w.box(cx, 56, tz, 13, 3, 13, 0x66758a, { mat: "lit:facadelit", tile: 12, ao: false });                             // 중계 덱
  ring(w, cx, 56.2, tz, 9.6, 0.25, CYA, { col: false, seg: 32, sides: 4 });
  for (let i = 0; i < 4; i++) { const a = (i / 4) * 6.283 + 0.4; w.mesh(G.cone(10, 0.2), TRS(cx + Math.cos(a) * 7.6, 61, tz + Math.sin(a) * 7.6, 90 - a / DEG, 2.6, 1.0, 2.6, 80), 0xdfe3ea, "paint"); }
  w.box(cx, 96, tz, 8, 3.4, 8, 0x3a4050); ring(w, cx, 97.6, tz, 6, 0.25, MAG, { col: false, seg: 28, sides: 4 });
  truss(w, cx, 99.4, tz, cx, 138, tz, 2.6, 0xe8ecf2, { bay: 4.4, r: 0.16 });
  w.pipe(cx, 138, tz, cx, 156, tz, 0.28, 0xd8442e);
  for (const y of [112, 126]) ring(w, cx, y, tz, 2.6, 0.16, y < 120 ? YEL : CYA, { col: false, seg: 20, sides: 4 });
  K.beacons.push([cx, 157, tz, 1.5], [cx, 138.6, tz, 0.8]);
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) K.beacons.push([cx + sx * 6.6, 59.6, tz + sz * 6.6, 0.5], [cx + sx * 4.1, 100, tz + sz * 4.1, 0.5]);
  w.gap("송신탑 다리 사이", cx, 6.5, tz, 0, 20, 12, 600); w.gap("송신탑 다리 사이", cx, 6.5, tz, 90, 20, 12, 600);
  w.pool(cx, 0.22, tz, 22, RED, 0.2);
  // 방송국(서쪽 가장자리): 옥상 접시와 생중계 간판
  w.box(-120, 0.18, -278, 36, 17, 56, 0x5d6678, { mat: "lit:facadelit", tile: 24, ao: false }); P(w, -120, 17.18, -278, 36.6, 0.7, 56.6, 0x343943);
  for (const e of [-1, 1]) glow(w, -120, 17.7, -278 + e * 27.6, 35, 0.25, 0.25, RED);
  glow(w, -101.9, 17.7, -278, 0.25, 0.25, 55, RED);
  P(w, -101.8, 6, -278, 0.4, 7, 13.6, 0x12151c); if (K.signs2) K.signs2.add("onair", -101.56, 9.5, -278, 12.5, { ry: 90 });
  for (const [x, z, s] of [[-126, -296, 3.6], [-114, -262, 2.6]]) { w.cyl(x, 17.9, z, 0.5, 2.6 * s / 3, 0x8a909c, { col: false }); w.mesh(G.cone(12, 0.2), TRS(x, 17.9 + 2.6 * s / 3 + s * 0.3, z, 100, s, s * 0.4, s, 55), 0xdfe3ea, "paint"); }
  w.pool(-96, 0.22, -278, 12, RED, 0.3);
  // 접시 안테나 마당(동쪽 가장자리)과 중계차
  P(w, 60, 0, -280, 46, 0.18, 86, 0x464a54, { mat: "std:concrete", tile: 5 });
  for (const [x, z, s, ry] of [[62, -262, 5.2, 200], [66, -290, 4.2, 240], [50, -310, 3.4, 160]]) {
    w.cyl(x, 0.18, z, 1.1, s * 1.1, 0x8a909c, { mat: "std:concrete", tile: 3 });
    w.mesh(G.cone(14, 0.18), TRS(x, 0.18 + s * 1.1 + s * 0.35, z, ry, s, s * 0.42, s, 50), 0xdfe3ea, "paint");
    w.col.addSphere(new THREE.Vector3(x, 0.18 + s * 1.3, z), s * 0.8);
    glow(w, x, 0.3, z, 2.6, 0.2, 2.6, dim(CYA, 0.6)); w.pool(x, 0.25, z, s * 1.6, CYA, 0.25);
  }
  for (const [x, z, ry] of [[44, -246, 0], [44, -252, 0], [72, -246, 90]]) { w.box(x, 0.18, z, 7.2, 3, 2.5, 0xe8ecf2, { ry, mat: "paint" }); glow(w, x, 2.4, z, 7.3, 0.2, 2.6, dim(ORG, 0.7), { ry }); }
  for (const [x, z] of [[-80, -240], [20, -240], [-80, -300], [20, -300]]) { w.lamp(x, z, 9, WARM, x < cx ? 90 : -90, 2.6); }
  for (let i = 0; i < 5; i++) tree(w, -79 + r() * 2, 0.18, -250 - i * 9, 1.0, { hue: 0.29 }), tree(w, 19 + r() * 2, 0.18, -250 - i * 9, 1.0, { hue: 0.29 });
}

// 전광판 숫자(7 세그먼트): 북쪽(-z)을 보는 면 위에 빛 막대로 그린다
const SEG = { 0: "abcdef", 1: "bc", 2: "abged", 3: "abgcd", 4: "fgbc", 5: "afgcd", 6: "afgedc", 7: "abc", 8: "abcdefg", 9: "abcfgd" };
function digit(w, x, y, z, n, s, c) {
  const t = s * 0.16, on = SEG[n];
  const H = { a: [0, 2 * s], g: [0, s], d: [0, 0] }, V = { f: [s / 2, 1.5 * s], b: [-s / 2, 1.5 * s], e: [s / 2, 0.5 * s], c: [-s / 2, 0.5 * s] };   // 북쪽에서 보면 x 가 뒤집힌다
  for (const k of on) { if (H[k]) glow(w, x + H[k][0], y + H[k][1] - t / 2, z, s, t, 0.1, c); else glow(w, x + V[k][0], y + V[k][1] - s / 2, z, t, s, 0.1, c); }
}

// ── 남: 종합운동장 ── 관중석으로 둘러싸인 잔디 구장(안쪽 84×66m), 조명탑 넷, 전광판(임무 장치)
function stadium(w, K) {
  const cx = 30, cz = 288, HX = 42, HZ = 33, C = 0x4a505c;
  P(w, cx, 0, 283, 110, 0.18, 92, 0x464a54, { mat: "std:concrete", tile: 5 });
  P(w, cx, 0.18, cz, HX * 2, 0.05, HZ * 2, 0x7a3a34);                                                                   // 트랙
  P(w, cx, 0.2, cz, HX * 2 - 12, 0.05, HZ * 2 - 12, 0x2c6a3c, { mat: "std:grass", tile: 6 });
  const LN = dim(0xffffff, 0.5);
  for (const e of [-1, 1]) { glow(w, cx, 0.26, cz + e * (HZ - 7), HX * 2 - 14, 0.03, 0.25, LN); glow(w, cx + e * (HX - 7), 0.26, cz, 0.25, 0.03, HZ * 2 - 14, LN); glow(w, cx + e * (HX - 13), 0.26, cz, 0.25, 0.03, 24, LN); }
  glow(w, cx, 0.26, cz, 0.25, 0.03, HZ * 2 - 14, LN); ring(w, cx, 0.27, cz, 8, 0.12, LN, { col: false, seg: 36, sides: 4 });
  // 관중석: 3단 계단. 북쪽은 가운데 26m 를 비워 정문으로(남대로 비행로가 들어온다), 네 모서리도 트여 있다
  const SEAT = [0x2f5fa0, 0xb33a3a, 0xc9a23a];
  for (let k = 0; k < 3; k++) {
    const o = 2 + k * 4, h = 4.4 * (k + 1), tier = (x, z, sx, sz) => { conc(w, x, 0.18, z, sx, h, sz, C); P(w, x, h + 0.18, z, sx - 0.4, 0.3, sz - 0.4, SEAT[k], { mat: "paint" }); };
    tier(cx, cz + HZ + o, HX * 2, 4);
    for (const e of [-1, 1]) { tier(cx + e * 27.5, cz - HZ - o, 29, 4); tier(cx + e * (HX + o), cz, 4, HZ * 2); }
  }
  for (const [x, z, rx, rz, n] of [[cx, cz + HZ + 2, 38, 1.2, 40], [cx - HX - 2, cz, 1.2, 28, 22], [cx + HX + 2, cz, 1.2, 28, 22]]) people(w, x, 4.9, z, rx, rz, n);
  people(w, cx, 9.3, cz + HZ + 6, 38, 1.2, 36);
  // 남쪽 본부석 지붕과 뒷벽, 전광판
  const bz = cz + HZ + 12.6;
  conc(w, cx, 0.18, bz, HX * 2, 18, 1, C); w.box(cx, 18.2, bz - 6, HX * 2 + 2, 0.6, 13.5, 0xdfe3ea, { mat: "paint" });
  glow(w, cx, 18.0, bz - 12.7, HX * 2 + 2, 0.25, 0.2, GRN);
  w.box(cx, 19.4, bz + 0.4, 38, 12.5, 1.4, 0x10131a); for (const e of [-1, 1]) w.box(cx + e * 17, 18.8, bz + 0.4, 1.2, 0.6, 2.4, 0x3a4050, { col: false });
  const fz = bz - 0.36;
  glow(w, cx, 19.6, fz, 37, 0.2, 0.1, CYA); glow(w, cx, 31.5, fz, 37, 0.2, 0.1, CYA);
  glow(w, cx + 13.5, 28.6, fz, 8, 1.6, 0.1, dim(CYA, 0.9)); glow(w, cx - 13.5, 28.6, fz, 8, 1.6, 0.1, dim(MAG, 0.9));
  digit(w, cx + 13.5, 21.4, fz, 3, 3, CYA); digit(w, cx - 13.5, 21.4, fz, 2, 3, MAG);
  digit(w, cx + 3.6, 25.2, fz, 4, 1.7, YEL); digit(w, cx + 1.2, 25.2, fz, 5, 1.7, YEL); digit(w, cx - 1.8, 25.2, fz, 0, 1.7, YEL); digit(w, cx - 4.2, 25.2, fz, 0, 1.7, YEL);
  for (const y of [26.2, 27.6]) glow(w, cx - 0.3, y, fz, 0.4, 0.4, 0.1, YEL);
  K.beacons.push([cx - 18, 32.6, bz + 0.4, 0.5], [cx + 18, 32.6, bz + 0.4, 0.5]);
  // 정문(북): 이름판 아래로 지나간다
  for (const e of [-1, 1]) conc(w, cx + e * 14.2, 0.18, cz - HZ - 6.5, 2.4, 17.5, 11, 0x596273);
  w.box(cx, 12.6, cz - HZ - 11, 28, 5.2, 1.2, 0x12151c); K.signs.add("stadium", cx, 15.2, cz - HZ - 11.64, 9.2, { ry: 180 });
  for (const y of [12.6, 17.8]) glow(w, cx, y - 0.1, cz - HZ - 11.66, 28, 0.2, 0.1, GRN);
  w.gap("운동장 정문", cx, 6.3, cz - HZ - 6.5, 0, 24, 12, 350);
  // 조명탑 넷(모서리): 깜빡이지 않는 고정 조명
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = cx + sx * (HX + 9), z = cz + sz * (HZ + 9);
    w.pipe(x, 0, z, x, 40, z, 0.55, 0xdfe3ea); w.box(x, 38.5, z, 7, 5, 1, 0x2c3138, { ry: sx * sz * -45 });
    glow(w, x - sx * 0.55, 38.9, z - sz * 0.55, 6.2, 4.2, 0.2, dim(WHT, 0.85), { ry: sx * sz * -45 });
    K.beacons.push([x, 44.2, z, 0.5]); w.pool(cx + sx * 20, 0.3, cz + sz * 15, 26, WHT, 0.22);
    w.gap("관중석 모서리 통로", cx + sx * (HX + 2), 7, cz + sz * (HZ + 2), sx * sz * -45, 9, 12, 500);
  }
  // 서쪽 주차장과 동쪽 보조 구장
  P(w, -60, 0, 280, 46, 0.18, 86, 0x3e424c, { mat: "std:concrete", tile: 5 });
  const r = w.rand, CARS = [0xb33a3a, 0x2f5fa0, 0xd9d9d9, 0x2b2b2b, 0xc9a23a, 0x3d8a5a];
  for (const z of [252, 270, 288, 306]) { glow(w, -60, 0.2, z + 3.2, 40, 0.03, 0.15, 0x6a7080); for (let i = 0; i < 12; i++) { if (r() < 0.45) continue; const x = -78 + i * 3.3; w.box(x, 0.2, z, 1.8, 0.8, 4.3, CARS[(r() * 6) | 0], { mat: "paint" }); P(w, x, 1.0, z + 0.2, 1.6, 0.55, 2.2, 0x1c2430); } }
  if (K.signs2) { w.box(-60, 0.18, 240.4, 0.5, 6, 0.5, 0x596273); K.signs2.add("parking", -60, 7.2, 240.1, 4.4, { ry: 180, back: true }); }
  for (const [x, z] of [[-80, 240], [-40, 240], [-80, 320], [-40, 320]]) w.lamp(x, z, 9, WARM, z < 280 ? 0 : 180, 2.6);
  P(w, 120, 0, 280, 46, 0.18, 86, 0x464a54, { mat: "std:concrete", tile: 5 });
  P(w, 120, 0.18, 276, 38, 0.05, 60, 0x2c6a3c, { mat: "std:grass", tile: 6 });
  for (const e of [-1, 1]) { glow(w, 120, 0.25, 276 + e * 29, 36, 0.03, 0.2, LN); glow(w, 120 + e * 18, 0.25, 276, 0.2, 0.03, 58, LN); w.box(120, 0.18, 276 + e * 30.6, 40, 2.4, 0.2, 0x46c070, { mat: "glass" }); }
  w.box(120, 0.18, 314, 30, 6, 12, 0x6c7480, { mat: "lit:facadelit", tile: 12, ao: false }); P(w, 120, 6.18, 314, 30.6, 0.6, 12.6, 0x343943);
}

// ── 바깥 띠의 일반 블록: 순환대로 쪽은 낮게, 뒤쪽은 높게 ──
function lot(w, K, side, t) {
  const r = w.rand, [px, pz] = at(side, t, 280), [psx, psz] = dims(side, 46, 86);
  P(w, px, 0, pz, psx, 0.18, psz, 0x464a54, { mat: "std:concrete", tile: 5 });
  const two = r() < 0.4;
  for (let k = 0; k < (two ? 2 : 1); k++) {                                           // 앞 건물
    const wt = two ? 18 : 34 + r() * 6, tt = t + (two ? (k ? 11.5 : -11.5) : 0), wd = 26 + r() * 6, h = 9 + r() * 15;
    const [x, z] = at(side, tt, 243 + wd / 2), [sx, sz] = dims(side, wt, wd);
    bldg(w, K, x, z, sx, sz, h, pick(w, MID));
    const [gx, gz] = at(side, tt, 242.7), [gsx, gsz] = dims(side, wt * 0.7, 0.12); glow(w, gx, 0.5, gz, gsx, 2.4, gsz, dim(pick(w, [WARM, ORG, WARM, CYA]), 0.4));
  }
  { const wt = 36 + r() * 6, wd = 30 + r() * 8, h = 26 + r() * r() * 46; const [x, z] = at(side, t, 320 - wd / 2), [sx, sz] = dims(side, wt, wd); bldg(w, K, x, z, sx, sz, h, pick(w, COOL)); }
  const [lx, lz] = at(side, t + (r() - 0.5) * 30, 240); w.pool(lx, 0.2, lz, 9, r() < 0.6 ? WARM : pick(w, NEON), 0.3);
}
function cornerLot(w, K, sx, sz) {
  const r = w.rand;
  P(w, sx * 280, 0, sz * 280, 86, 0.18, 86, 0x464a54, { mat: "std:concrete", tile: 5 });
  for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
    const far = a + b, s = 32 + r() * 5, h = far === 2 ? 58 + r() * 26 : far ? 24 + r() * 22 : 10 + r() * 10;
    bldg(w, K, sx * (260 + a * 41), sz * (260 + b * 41), s, s, h, pick(w, far ? COOL : MID));
  }
  w.pool(sx * 244, 0.2, sz * 244, 12, pick(w, NEON), 0.3);
}

// ── 맵 경계 밖: 이어지는 블록(충돌 있음. 돌파 작전은 반경을 넓혀 여기까지 쓴다)과 그 뒤의 실루엣 ──
//  경계에 붙은 한 겹(360)은 빈틈없이, 그 바깥 두 겹은 한 칸 건너 하나씩 비워 본진·결전장이 들어설 빈 터를 남긴다
function beyond(w, K) {
  const r = w.rand;
  for (let i = -8; i <= 8; i++) for (let j = -8; j <= 8; j++) {
    const ring6 = Math.max(Math.abs(i), Math.abs(j));
    if (ring6 < 6 || j === 1) continue;
    if (ring6 > 6 && (i + j) % 2) continue;
    if (i >= 5 && j <= -5 && i - j <= 12) { P(w, i * 60, 0, j * 60, 46, 0.18, 46, 0x464a54, { mat: "std:concrete", tile: 5 }); w.pool(i * 60, 0.2, j * 60, 16, WARM, 0.25); continue; }   // 북동 모서리 밖 공터: 돌파 작전의 적 본진이 서는 자리(출발 기지의 대각선 맞은편)
    const cx = i * 60, cz = j * 60, near = ring6 === 6, n = r() < 0.4 ? 2 : 1, ns = r() < 0.5;
    for (let k = 0; k < n; k++) {
      const s = n === 2 ? (k ? 1 : -1) : 0, wd = n === 2 ? (ns ? 17 : 38) : 30 + r() * 8, dp = n === 2 ? (ns ? 38 : 17) : 30 + r() * 8, h = 18 + r() * r() * (near ? 60 : 90) + (near ? 10 : 0);
      bldg(w, K, cx + (ns ? s * 11 : 0), cz + (ns ? 0 : s * 11), wd, dp, h, pick(w, r() < 0.5 ? COOL : MID), { plain: !near && r() < 0.5 });
    }
  }
  // 먼 스카이라인(안개에 잠긴 실루엣)
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * 6.283 + r() * 0.07, d = 620 + r() * 190, x = Math.cos(a) * d, z = Math.sin(a) * d, s = 32 + r() * 30, h = 40 + r() * r() * 150;
    if (Math.abs(z - 60) < 60 || Math.abs(z - 150) < 26) continue;
    w.box(x, 0, z, s, h, s * (0.7 + r() * 0.5), pick(w, COOL), { mat: "lit:facadelit", tile: 24, ao: false, col: false, ry: r() * 40 });
    if (h > 80) K.beacons.push([x, h + 2, z, 1.6]);
    if (r() < 0.35) glow(w, x, h + 0.2, z, s * 0.9, 0.8, 0.8, pick(w, NEON), { ry: r() * 90 });
  }
  // 능선: 겹쳐진 어두운 산
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * 6.283 + 0.35 + r() * 0.25, d = 900 + r() * 160, R = 210 + r() * 170, h = 60 + r() * 110;
    w.cone(Math.cos(a) * d, 0, Math.sin(a) * d, R, h, i % 2 ? 0x0d1326 : 0x121a30, { col: false, mat: "flat", grad: [0.7, 1.2] });
    if (i % 5 === 2) { const x = Math.cos(a) * d, z = Math.sin(a) * d; w.pipe(x, h - 3, z, x, h + 34, z, 1.6, 0x3a4660, { col: false }); K.beacons.push([x, h + 36, z, 2.6]); }
  }
  // 강 위의 사장교(동쪽 하류·서쪽 상류, 경계 밖)
  for (const bx of [420, -430]) {
    P(w, bx, 3, 60, 16, 1.4, 150, 0x474c57); for (const s of [-1, 1]) glow(w, bx + s * 8, 4.6, 60, 0.3, 0.3, 150, dim(WARM, 0.8));
    for (const s of [-1, 1]) { P(w, bx, -7, 60 + s * 20, 5, 90, 4, 0x8a93a8, { ao: false }); K.beacons.push([bx, 85, 60 + s * 20, 1.2]); }
    for (const s of [-1, 1]) for (const e of [-1, 1]) for (let k = 1; k <= 5; k++) bar(w, bx + e * 3, 83 - k * 9, 60 + s * 20, bx + e * 6, 4.6, 60 + s * (20 + k * 10), 0.18, dim(bx > 0 ? CYA : MAG, 0.6), "glow", 4);
  }
}

// ── 도심 안쪽에서 건물을 덜어 내고 비운 광장 ──
const OPEN = {
  // 하늘역 광장(-60,-120): 북역 북서쪽. 가운데는 비우고 모서리에 나무와 시계 기둥
  station(w, K, x, z) {
    P(w, x, 0.18, z, 44, 0.04, 44, 0x565c6a, { mat: "std:concrete", tile: 4 });
    for (const [R, c] of [[9, CYA], [17, YEL]]) ring(w, x, 0.25, z, R, 0.14, dim(c, 0.7), { col: false, seg: 44, sides: 4 });
    w.cyl(x, 0.2, z, 4, 0.06, dim(CYA, 0.4), { mat: "glow", col: false }); w.pool(x, 0.26, z, 22, CYA, 0.2);
    for (const [dx, dz] of [[-19, -19], [-19, 19]]) tree(w, x + dx, 0.18, z + dz, 1.05, { hue: 0.29 });      // 동쪽 가장자리는 북대로 비행로라 비운다
    w.box(x + 19, 0.18, z + 19, 1.3, 9, 1.3, 0x2c3138); for (const e of [-1, 1]) glow(w, x + 19, 6.6, z + 19 + e * 0.7, 1.0, 1.6, 0.08, dim(WARM, 0.9));
    glow(w, x + 19, 9.2, z + 19, 1.5, 0.2, 1.5, CYA); w.pool(x + 19, 0.26, z + 19, 7, WARM, 0.35);
    for (const [dx, dz] of [[-21, 0], [0, -21], [0, 21]]) { glow(w, x + dx, 0.2, z + dz, 0.3, 1, 0.3, WARM); w.pool(x + dx, 0.26, z + dz, 6, WARM, 0.35); }
  },
  // 단지 공원(-180,-120): 아파트 단지 한가운데의 잔디 마당
  aptpark(w, K, x, z) {
    const r = w.rand;
    P(w, x, 0.19, z, 44, 0.04, 44, 0x2f5a37, { mat: "std:grass", tile: 6 });
    P(w, x, 0.2, z, 44, 0.05, 2.6, 0x6a6f7a, { mat: "std:concrete", tile: 4 }); P(w, x, 0.2, z, 2.6, 0.05, 44, 0x6a6f7a, { mat: "std:concrete", tile: 4 });
    for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.283 + 0.3, d = 19.5; const tx = x + Math.cos(a) * d * 1.05, tz = z + Math.sin(a) * d * 1.05; if (Math.abs(tx - x) < 4 || Math.abs(tz - z) < 4) continue; tree(w, tx, 0.18, tz, 0.9 + r() * 0.3, { hue: 0.27 }); }
    // 놀이터(북동 모서리)와 정자(남서 모서리)
    const qx = x + 15, qz = z - 15;
    for (const e of [-1, 1]) bar(w, qx + e * 1.6, 0.2, qz - 1, qx + e * 1.6, 2.4, qz, 0.07, YEL), bar(w, qx + e * 1.6, 0.2, qz + 1, qx + e * 1.6, 2.4, qz, 0.07, YEL);
    bar(w, qx - 1.6, 2.4, qz, qx + 1.6, 2.4, qz, 0.07, RED); P(w, qx + 4.5, 0.2, qz + 2, 0.5, 1.8, 3.4, 0x2f8cff, { mat: "paint", rx: 28 });
    const px = x - 15, pz = z + 15;
    for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + (i * Math.PI) / 2; w.pipe(px + Math.cos(a) * 3, 0.2, pz + Math.sin(a) * 3, px + Math.cos(a) * 3, 3.2, pz + Math.sin(a) * 3, 0.16, 0x9a3a2e); }
    hip(w, px, 3.2, pz, 7.6, 2.2, 7.6, 0x2a3a40, { mat: "paint" }); glow(w, px, 2.9, pz, 0.5, 0.3, 0.5, WARM); w.pool(px, 0.3, pz, 7, WARM, 0.4);
    for (const [dx, dz] of [[-11, -2.4], [11, -2.4], [2.4, -11], [2.4, 11]]) { glow(w, x + dx, 0.2, z + dz, 0.25, 1, 0.25, WARM); w.pool(x + dx, 0.26, z + dz, 6, WARM, 0.35); }
    w.pool(x, 0.26, z, 20, GRN, 0.12);
  },
  // 자재 야적장(120,-180): 공사장 북쪽. 자재는 가장자리에만 쌓는다
  yard(w, K, x, z) {
    P(w, x, 0.18, z, 44, 0.04, 44, 0x5a5246, { mat: "std:dirt", tile: 6 });
    w.container(x - 12, 0.2, z - 19.5, 0, 0x2f6fa0); w.container(x + 4, 0.2, z - 19.5, 0, 0xc9a23a); w.container(x + 4, 2.8, z - 19.5, 0, 0xd9d9d9);
    for (let i = 0; i < 4; i++) w.pipe(x - 20.5 + i * 0.9, 0.65, z - 8, x - 20.5 + i * 0.9, 0.65, z + 6, 0.42, 0x7a7f88, { mat: "metal" });
    w.box(x + 19.5, 0.2, z - 4, 3, 1.6, 12, 0x8a8d92, { mat: "std:concrete", tile: 3 }); w.box(x + 19.5, 0.2, z + 12, 3, 2.6, 7, 0x8a6a4a, { mat: "std:wood", tile: 2 });
    w.blob(x - 17, 0.9, z + 17, 4.5, 1.8, 4, 0x8a7a5c, { mat: "std:dirt" });
    for (const [dx, dz] of [[-20, -20], [20, 20]]) { truss(w, x + dx, 0.2, z + dz, x + dx, 12, z + dz, 1.0, YEL); glow(w, x + dx, 11.6, z + dz, 2.2, 0.5, 2.2, dim(0xfff0c8, 0.9)); w.pool(x + dx * 0.7, 0.26, z + dz * 0.7, 14, WARM, 0.35); }
    for (const [dx, ry] of [[-8, 0], [8, 0]]) w.box(x + dx, 0.2, z + 22.4, 9, 1.1, 0.4, 0xdadada, { ry, mat: "std:hazard", tile: 2 });
    w.pool(x, 0.26, z, 20, ORG, 0.12);
  },

  // 금융 광장(-60,-60): 하늘탑 북서쪽. 시세 전광판 기둥(임무 장치)이 남서 모서리에 서서 광장을 본다(동쪽 가장자리는 북대로 비행로)
  finance(w, K, x, z) {
    P(w, x, 0.18, z, 44, 0.04, 44, 0x5a6070, { mat: "std:concrete", tile: 4 });
    for (const [R, c] of [[10, MAG], [18, CYA]]) ring(w, x, 0.25, z, R, 0.14, dim(c, 0.7), { col: false, seg: 44, sides: 4 });
    for (let i = 0; i < 4; i++) { const a = (i / 4) * 6.283; glow(w, x + Math.cos(a) * 14, 0.24, z + Math.sin(a) * 14, i % 2 ? 0.2 : 7, 0.03, i % 2 ? 7 : 0.2, dim(WARM, 0.5)); }
    w.pool(x, 0.26, z, 22, MAG, 0.16);
    const tx = x - 19.5, tz = z + 19.5;
    w.box(tx, 0.18, tz, 2.2, 16, 2.2, 0x12151c); w.box(tx, 16.18, tz, 3.2, 0.5, 3.2, 0x3a4050, { col: false });
    for (let k = 0; k < 4; k++) { const y = 3.4 + k * 3.1, c = [GRN, RED, GRN, YEL][k]; glow(w, tx + 1.13, y, tz - 0.2, 0.06, 2.3, 1.5, dim(c, 0.8)); glow(w, tx - 0.2, y, tz - 1.13, 1.5, 2.3, 0.06, dim(c, 0.8)); }
    glow(w, tx, 16.7, tz, 3.4, 0.25, 3.4, CYA); w.pool(tx + 3, 0.26, tz - 3, 8, CYA, 0.3); K.beacons.push([tx, 17.6, tz, 0.4]);
    for (const [dx, dz] of [[-19, -19], [-19, -2]]) { conc(w, x + dx, 0.18, z + dz, 4.4, 0.7, 4.4, 0x596273); tree(w, x + dx, 0.88, z + dz, 1.0, { hue: 0.3 }); }
    for (const [dx, dz] of [[-21, 0], [0, -21], [21, 0], [0, 21]]) { glow(w, x + dx, 0.2, z + dz, 0.3, 1, 0.3, WARM); w.pool(x + dx, 0.26, z + dz, 6, WARM, 0.35); }
  },
  // 축제 마당(180,120): 대관람차 동쪽. 줄무늬 천막은 남북 가장자리에만, 가운데는 비운다. 북동 모서리에 풍선 아치 기둥
  fair(w, K, x, z) {
    P(w, x, 0.18, z, 44, 0.04, 44, 0x5c5560, { mat: "std:concrete", tile: 4 });
    for (const [R, c] of [[9, YEL], [17, MAG]]) ring(w, x, 0.25, z, R, 0.14, dim(c, 0.7), { col: false, seg: 44, sides: 4 });
    w.pool(x, 0.26, z, 22, YEL, 0.16);
    const TC = [0xd94a5a, 0x2f8cff, 0xe8b23a, 0x35b06a];
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) {
      const tx = x - 15 + i * 10, tz = z + s * 19;
      w.box(tx, 0.18, tz, 6.4, 2.4, 4.4, 0x2a2e38, { col: true }); hip(w, tx, 2.58, tz, 7.4, 1.8, 5.4, TC[(i + (s > 0 ? 1 : 0)) % 4], { mat: "paint", col: false });
      glow(w, tx, 0.5, tz - s * 2.24, 5.4, 1.5, 0.08, dim(WARM, 0.55)); w.pool(tx, 0.26, tz - s * 4.5, 5, WARM, 0.35);
    }
    for (const sx of [-1, 1]) { const px = x + sx * 21.2; w.pipe(px, 0.18, z - 21.2, px, 8, z - 21.2, 0.2, 0xdfe3ea); w.pipe(px, 0.18, z + 21.2, px, 8, z + 21.2, 0.2, 0xdfe3ea); for (let k = 0; k <= 8; k++) { const zz = z - 21.2 + k * 5.3; glow(w, px, 7.6 - Math.sin((k / 8) * Math.PI) * 1.6, zz, 0.4, 0.4, 0.4, [YEL, MAG, CYA, GRN][k % 4]); } }
  },
};

// ── 주 비행로 유도등 ──
function lanes(w) {
  const R = 34, c = BLVD, loop = [];
  for (const [qx, qz, a0] of [[1, -1, -90], [1, 1, 0], [-1, 1, 90], [-1, -1, 180]]) for (let i = 0; i <= 6; i++) { const a = (a0 + i * 15) * DEG; loop.push([qx * (c - R) + Math.cos(a) * R, qz * (c - R) + Math.sin(a) * R]); }
  loop.push(loop[0]);
  lane(w, loop, { color: 0x5ff0ff, width: 24, minY: 0, up: 0.08 });                              // 순환대로
  lane(w, [[-298, 60], [298, 60]], { color: 0xff7ad6, width: 18.5, minY: -5.5, up: 0.12 });      // 천변 물길: 수문 ↔ 부두
  lane(w, [[-30, -296], [-30, 45]], { color: 0xffe14a, width: 20, up: 0.08 });                   // 북대로: 방송탑 ↔ 천변
  lane(w, [[30, 75], [30, 262]], { color: 0x7dffa0, width: 20, up: 0.08 });                      // 남대로: 천변 ↔ 운동장
}

export function outer(w, K) {
  const saved = w.rand;
  w.rand = rng(9137);
  try {
    boulevard(w, K);
    port(w, K); floodgate(w, K); broadcast(w, K); stadium(w, K);
    for (const t of [-180, 120, 180]) lot(w, K, 0, t);
    for (const t of [-180, -120, 180]) lot(w, K, 2, t);
    for (const side of [1, 3]) for (const t of [-180, -120, -60, 180]) lot(w, K, side, t);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) cornerLot(w, K, sx, sz);
    for (const [kind, x, z] of K.open || []) OPEN[kind](w, K, x, z);
    beyond(w, K);
    lanes(w);
  } finally { w.rand = saved; }
}
