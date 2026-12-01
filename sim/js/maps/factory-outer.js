// 석양의 항만 — V1.68 확장 구역 (맵 반경 260 → 360)
//  서쪽 끝  건선거: 물을 채운 도크에 뜬 호위함, 도크 수문, 지브 크레인. 조선소에서 지은 배를 마무리하고 바다로 내보내는 곳
//  북쪽 바다 해상 플랫폼: 잭업 바지 위의 시추탑·거주구·헬기 갑판·플레어 붐. 해저 송유관으로 정유 단지에 원유를 보낸다
//  남쪽     세관 정문: 조차장 건널목 남쪽의 검문 차양과 컨테이너 검색대, 통신탑, 고가도로. 항만으로 드나드는 육로의 목
//  남동쪽   변전소: 주 변압기와 문형 철구, 송전 철탑. 송전선이 여기서 남동쪽으로 뻗는다(원경 철탑 줄의 첫 기)
//  등대 옆 선착장(기존 '등대 방파제' 구역의 발 디딜 곳), 외곽 담장과 고가도로, 구역을 잇는 주 비행로 유도등
//  w.rand 를 쓰지 않는다(기존 무작위 소품 배치가 달라지지 않게). 구조·좌표만 만들고 임무 로직은 없다.
import { beam } from "./canyon-kit.js";
import { lane } from "./lanes.js";
import { QUAY, CH0, CH1, DOCK, SGATE, SEA } from "./factory-zones.js";

const CONC = 0xa9a9a4, STEEL = 0x4a525c, DARK = 0x2c3138, RED = 0xd9432f, WHITE = 0xf2f0ea, YEL = 0xe0a52a, NAVY = 0x7f8b99, WARM = 0xfff0c8;
const CC = [0xb5452f, 0x2f6fb0, 0x3d8b5a, 0xd9a441, 0x8a8f99, 0xc96a2b];

// 바다 위 갑판 [x0, x1, z0, z1, 윗면 높이]: 지형 높이로 넣어 지상 유닛·거점이 설 수 있게 한다
export const PLAT = [60, 156, -344, -262, 3], PIER = [-94, -38, -298, -246, 1.4];
export const PYLON = [344, 302];   // 변전소 송전 철탑(원경 철탑 줄이 여기서 이어진다)
const inside = (b, x, z) => x > b[0] && x < b[1] && z > b[2] && z < b[3];
export const outerH = (x, z) => (inside(PLAT, x, z) ? PLAT[4] : inside(PIER, x, z) ? PIER[4] : -3.2);

// 주 비행로 중심선 (폭 22m). 외곽 순환(청록)과 안쪽 연결로(연두)
export const LANES = {
  ring: [[-372, -150], [-372, -24], [-346, 10], [-326, 40], [-326, 300], [-17.5, 300], [214, 300], [288, 302], [326, 272], [326, -118], [332, -150], [322, -200], [240, -262], [170, -296], [46, -296], [-30, -268], [-66, -270], [-100, -236], [-150, -222], [-250, -176], [-300, -150], [-372, -150]],
  gate: [[-17.5, 300], [-17.5, 32]],                                    // 세관 정문 → 건널목 → 중앙 광장
  west: [[-326, 32], [-190, 32], [12, 32]],                             // 건선거 → 조선소 남쪽 야드 → 창고 앞
  mid: [[12, 32], [12, -94]],                                           // 중앙 작업 차로 → 부두
  east: [[12, -8], [128, -8], [160, -25], [214, -25]],                  // 탱크 앞 마당 → 컨베이어 아래 → 수로
  canal: [[214, 300], [214, -128], [204, -200], [170, -296]],           // 수로(다리 아래) → 해상 플랫폼
  quay: [[12, -94], [-78, -94], [-88, -128], [-92, -190], [-100, -236]],   // 부두 에이프런 → 어시장 앞바다 → 등대 선착장
};

// ── 작은 도구 ──
const flat = (w, x, z, sx, sz, color, o = {}) => w.box(x, o.y ?? 0.035, z, sx, 0.02, sz, color, { col: false, ao: false, ...o });
const deco = (w, x, y, z, sx, sy, sz, color, o = {}) => w.box(x, y, z, sx, sy, sz, color, { col: false, ...o });
const bar = (w, a, b, t, color, o = {}) => beam(w, a, b, t, color, { col: false, ...o });
const dot = (w, x, y, z, color = WARM, s = 0.4) => w.box(x, y, z, s, s, s, color, { mat: "glow", col: false });
const SX = [-1, 1, 1, -1], SZ = [-1, -1, 1, 1];
// 네 다리가 위로 모이는 철골 탑: 층마다 색을 번갈아 칠한다. 다리만 충돌, 가로대·사재는 장식
function lattice(w, x, z, y0, y1, r0, r1, n, colors, t = 0.5) {
  for (let k = 0; k < n; k++) {
    const ya = y0 + ((y1 - y0) * k) / n, yb = y0 + ((y1 - y0) * (k + 1)) / n, ra = r0 + ((r1 - r0) * k) / n, rb = r0 + ((r1 - r0) * (k + 1)) / n, c = colors[k % colors.length];
    const P = (r, y, i) => [x + SX[i % 4] * r, y, z + SZ[i % 4] * r];
    for (let i = 0; i < 4; i++) {
      beam(w, P(ra, ya, i), P(rb, yb, i), t, c);
      bar(w, P(rb, yb, i), P(rb, yb, i + 1), t * 0.6, c);
      bar(w, P(ra, ya, i), P(rb, yb, i + 1), t * 0.45, c);
    }
  }
}

// ── 건선거 (서쪽 끝): 물길 x DOCK[0]..DOCK[1], z QUAY..DOCK[2] ──
function dryDock(w) {
  const [x0, x1, z1] = DOCK, X = (x0 + x1) / 2, len = z1 - QUAY, zc = (QUAY + z1) / 2, co = { mat: "std:concrete", tile: 6 };
  // 안벽과 가장자리 표시
  for (const [x, s] of [[x0, -1], [x1, 1]]) {
    w.box(x + s * 0.8, -4, zc, 1.6, 4.1, len + 1.6, CONC, co);
    flat(w, x + s * 3, zc, 0.5, len, 0xe0b52a);
    for (let z = QUAY + 10; z < z1; z += 16) w.cyl(x + s * 1.5, 0, z, 0.35, 0.8, DARK, { mat: "paint", col: false });
  }
  w.box(X, -4, z1 + 0.8, x1 - x0 + 3.2, 4.1, 1.6, CONC, co);
  flat(w, X, z1 + 3, x1 - x0 + 6, 0.5, 0xe0b52a);
  flat(w, X, zc + 4, x1 - x0 + 22, len + 22, 0x9a9da2, { y: 0.018, mat: "std:concrete", tile: 6 });
  // 도크 수문(구역 고유 장치): 물길 입구를 막는 부유식 문과 양쪽 권양기 집
  w.box(X, -4, QUAY - 1.6, x1 - x0 + 2, 6.6, 3.2, 0x6a3b34, { mat: "std:panel", tile: 4 });
  deco(w, X, 2.6, QUAY - 1.6, x1 - x0 + 2, 0.12, 3.2, 0xdadada, { mat: "std:hazard", tile: 4, ao: false });
  for (const s of [-1.4, 1.4]) bar(w, [x0, 3.7, QUAY - 1.6 + s], [x1, 3.7, QUAY - 1.6 + s], 0.1, YEL);
  for (const x of [x0 - 3.5, x1 + 3.5]) { w.box(x, 0, QUAY + 4, 4, 6, 5, 0xe9e7e0, { mat: "std:panel", tile: 3 }); deco(w, x, 6, QUAY + 4, 4.6, 0.4, 5.6, 0x1d3557, { mat: "paint" }); dot(w, x, 6.8, QUAY + 4, 0xff3030, 0.5); }
  // 도크 안의 호위함 (뱃머리가 바다 쪽)
  const Z = -82, L = 62, B = 12;
  w.box(X, -1.4, Z, B, 3, L, 0x8a2f26, { mat: "paint" }); w.box(X, 1.6, Z, B, 3.2, L, NAVY, { mat: "paint" });
  w.box(X, -1.4, Z - L / 2 - 0.4, 8.4, 6.2, 8.4, NAVY, { mat: "paint", ry: 45 });
  deco(w, X, 4.8, Z, B - 0.6, 0.12, L - 0.6, 0x5d6672, { mat: "std:panel", tile: 4 });
  w.box(X, 4.8, Z - 4, 9, 5, 18, 0x98a3b0, { mat: "std:panel", tile: 4 });                       // 상부 구조
  w.box(X, 9.8, Z - 9, 7, 3, 7, 0xa9b3bf, { mat: "paint" }); deco(w, X, 11.2, Z - 12.56, 6.4, 1, 0.1, 0x9fd0ff, { mat: "glass" });
  w.cyl(X, 9.8, Z + 1, 1.9, 5.2, 0x5d6672, { mat: "paint", rt: 1.5 }); deco(w, X, 14.4, Z + 1, 3.2, 0.7, 3.2, DARK);   // 연돌
  w.pipe(X, 12.8, Z - 8, X, 25, Z - 8, 0.3, 0x98a3b0); for (const y of [18, 21.5]) bar(w, [X - 3, y, Z - 8], [X + 3, y, Z - 8], 0.16, 0x98a3b0);
  deco(w, X, 23, Z - 8, 3.4, 0.5, 0.4, WHITE); dot(w, X, 25.3, Z - 8, 0xff3030, 0.5);
  w.box(X, 4.8, Z - 21, 3.6, 2, 4.4, 0x98a3b0, { mat: "paint" }); w.pipe(X, 6.1, Z - 23, X, 6.6, Z - 29, 0.22, DARK);   // 함포
  w.box(X, 4.8, Z + 12, 8.4, 4.4, 7, 0x98a3b0, { mat: "std:panel", tile: 4 });                    // 격납고
  flat(w, X, Z + 23, 9, 12, 0x4d5560, { y: 4.93 }); for (const s of [-1.6, 1.6]) flat(w, X + s, Z + 23, 0.5, 5, WHITE, { y: 4.95 }); flat(w, X, Z + 23, 3.2, 0.5, WHITE, { y: 4.95 });   // 헬기 갑판 H
  // 선체를 받치는 버팀대와 현측 비계(수리 중)
  for (let z = Z - 24; z <= Z + 24; z += 12) for (const s of [-1, 1]) bar(w, [X + s * (B / 2), 3.4, z], [X + s * (x1 - x0) / 2, 0.2, z], 0.3, YEL);
  for (const z of [Z - 14, Z + 8]) { for (const dz of [-4, 4]) w.pipe(x1 - 2.2, 0, z + dz, x1 - 2.2, 9, z + dz, 0.1, 0x9aa3ad, { col: false }); for (const y of [3, 6, 9]) deco(w, x1 - 4.4, y, z, 4.4, 0.15, 8.6, YEL); }
  w.gap("호위함 마스트 옆", X + 4.6, 17, Z - 8, 0, 7, 9, 500);
  // 지브 크레인(대표 구조물): 도크 동쪽 안벽에서 배 위로 팔을 뻗는다
  const cx = x1 + 9, cz = -56;
  for (const dx of [-4, 4]) for (const dz of [-4, 4]) w.box(cx + dx, 0, cz + dz, 1.1, 9, 1.1, YEL, { mat: "paint" });
  w.box(cx, 9, cz, 9.4, 1.2, 9.4, YEL, { mat: "paint" }); w.cyl(cx, 10.2, cz, 2.2, 16, YEL, { mat: "paint" });
  w.box(cx + 1.5, 26.2, cz + 1.5, 7, 4.6, 9, 0xe9e7e0, { mat: "std:panel", tile: 4, ry: 50 }); w.box(cx + 5, 26.2, cz + 5.6, 4, 3, 4, 0x5a616c, { mat: "paint", ry: 50 });
  const tip = [X - 3, 52, -86];
  beam(w, [cx - 1.5, 30, cz - 1.5], tip, 1.5, YEL); beam(w, [cx, 30.8, cz], [cx, 40, cz], 0.7, YEL);
  bar(w, [cx, 40, cz], tip, 0.16, DARK); bar(w, [cx, 40, cz], [cx + 5, 29.4, cz + 5.6], 0.16, DARK);
  bar(w, tip, [tip[0], 30, tip[2]], 0.1, DARK); w.box(tip[0], 28, tip[2], 1.4, 2, 1.4, YEL, { mat: "paint" });
  dot(w, tip[0], 52.9, tip[2], 0xff3030, 0.6); dot(w, cx, 40.5, cz, 0xff3030, 0.5);
  w.gap("지브 크레인 다리 사이", cx, 4.8, cz, 0, 6.6, 8.2, 450); w.gap("지브 크레인 팔 아래", (cx + tip[0]) / 2, 33, (cz + tip[2]) / 2, 48, 16, 12, 400);
  // 서쪽 안벽의 투광 조명탑
  for (const z of [-46, -116]) {
    w.pipe(x0 - 5, 0, z, x0 - 5, 27, z, 0.35, 0x59606a); deco(w, x0 - 5, 27, z, 1.8, 0.5, 4.4, 0x3a3f47);
    for (const dz of [-1.4, 0, 1.4]) deco(w, x0 - 4.5, 26.8, z + dz, 0.9, 0.2, 1, WARM, { mat: "glow", rz: -20 });
  }
  w.pool(X, 0.03, -44, 18, 0xffe2b0, 0.3);
  // 도크 머리 마당(전투 공간, 중심 -332, 14): 바닥 표시만 두고 엄폐물은 가장자리에
  flat(w, -332, 14, 70, 62, 0x8f949b, { y: 0.016, mat: "std:concrete", tile: 7 });
  for (const [x, z, sx, sz] of [[-332, -17, 60, 0.4], [-332, 45, 60, 0.4], [-362, 14, 0.4, 62], [-302, 14, 0.4, 62]]) flat(w, x, z, sx, sz, 0xe0b52a);
  flat(w, -332, 14, 12, 12, 0xdadada, { y: 0.03, mat: "std:hazard", tile: 4 });
  w.box(-378, 0, 36, 10, 7, 8, 0x9c5a3a, { mat: "std:panel", tile: 4, ry: 8 }); w.box(-377, 0, 52, 8, 5, 7, 0xb5482f, { mat: "std:panel", tile: 4, ry: -6 });   // 선체 블록
  for (let k = 0; k < 4; k++) w.box(-368, k * 0.32, -22, 9 - k * 0.5, 0.3, 4, [0x7a7f88, 0x8a6a52, 0x6f7781][k % 3], { ry: 6 + k * 3, mat: "metal" });
  // 프로펠러(설치 대기 중인 대형 스크루)
  w.cyl(-300, 0, 56, 2.4, 0.8, 0x6d7683, { mat: "paint" }); w.cyl(-300, 0.8, 56, 0.9, 3.4, 0xc9973a, { mat: "metal" });
  for (let k = 0; k < 4; k++) { const a = k * 1.571 + 0.4; deco(w, -300 + Math.cos(a) * 2.2, 1.4, 56 + Math.sin(a) * 2.2, 3.2, 2.4, 0.3, 0xc9973a, { mat: "metal", ry: -a * 57.3 + 25, rz: 12 }); }
  w.lamp(-364, 48, 10, 0xffd9a0, 90, 2); w.lamp(-300, -24, 10, 0xffd9a0, -90, 2);
}

// ── 해상 플랫폼 (북쪽 바다): 다리 넷으로 선 잭업 바지. 북쪽 띠에 설비, 가운데·남쪽 갑판은 비운다 ──
function platform(w) {
  const [x0, x1, z0, z1, top] = PLAT, X = (x0 + x1) / 2, Zc = (z0 + z1) / 2, W = x1 - x0, D = z1 - z0;
  w.box(X, -4, Zc, W, 5.6, D, 0x20262f, { mat: "paint" }); w.box(X, 1.6, Zc, W, top - 1.6, D, YEL, { mat: "paint" });
  flat(w, X, Zc, W - 1, D - 1, 0x5d6672, { y: top + 0.01, mat: "std:panel", tile: 5 });
  for (const [x, z, sx, sz] of [[X, z0 + 1, W - 2, 0.4], [X, z1 - 1, W - 2, 0.4], [x0 + 1, Zc, 0.4, D - 2], [x1 - 1, Zc, 0.4, D - 2]]) flat(w, x, z, sx, sz, 0xe0b52a, { y: top + 0.03 });
  // 잭업 다리(멀리서 보이는 표지): 네 귀퉁이의 철골 다리와 승강 장치 집
  for (const [lx, lz] of [[x0 + 5, z0 + 5], [x1 - 5, z0 + 5], [x0 + 5, z1 - 5], [x1 - 5, z1 - 5]]) {
    lattice(w, lx, lz, -3, 51, 2.6, 2.6, 6, [0x8a8f99, 0x9aa1ab], 0.6);
    for (const s of [-1, 1]) { w.box(lx + s * 3.9, top, lz, 1.4, 5, 9.2, 0x6d7683, { mat: "std:panel", tile: 3 }); w.box(lx, top, lz + s * 3.9, 6.4, 5, 1.4, 0x6d7683, { mat: "std:panel", tile: 3 }); }
    deco(w, lx, 51, lz, 6, 0.5, 6, STEEL); dot(w, lx, 51.8, lz, 0xff3030, 0.7);
  }
  // 시추탑(구역 고유 장치): 북쪽 가운데
  const dx = X, dz = z0 + 10;
  w.box(dx, top, dz, 15, 7, 13, 0x8a8f99, { mat: "std:panel", tile: 4 });
  lattice(w, dx, dz, top + 7, top + 51, 5.6, 1.4, 6, [RED, WHITE], 0.55);
  w.box(dx, top + 51, dz, 4.4, 2.4, 4.4, RED, { mat: "paint" }); dot(w, dx, top + 54, dz, 0xff3030, 0.8);
  w.pipe(dx, top + 7, dz, dx, top + 44, dz, 0.35, 0x6b727c); w.box(dx, top + 30, dz, 2, 3, 2, YEL, { mat: "paint" });
  deco(w, dx + 9.6, top, dz + 2, 4, 3, 7, 0x3d6b8c, { mat: "std:corrug", tile: 2 });
  w.gap("시추탑 다리 사이", dx, top + 14, dz, 0, 8, 8, 600); w.gap("시추탑 다리 사이", dx, top + 14, dz, 90, 8, 8, 600);
  // 거주구와 헬기 갑판 (북서)
  w.box(x0 + 18, top, z0 + 9, 20, 13, 13, WHITE, { mat: "std:facade", tile: 24, ao: false }); deco(w, x0 + 18, top + 13, z0 + 9, 20.6, 0.6, 13.6, 0x343943);
  w.cyl(x0 + 3, top + 14, z0 + 22, 11, 0.6, 0x3d6b4f, { mat: "paint" }); w.cyl(x0 + 3, top + 14.6, z0 + 22, 8, 0.04, YEL, { col: false, ao: false, mat: "paint" }); w.cyl(x0 + 3, top + 14.62, z0 + 22, 7.4, 0.04, 0x3d6b4f, { col: false, ao: false, mat: "paint" });
  for (const s of [-1.3, 1.3]) deco(w, x0 + 3 + s, top + 14.64, z0 + 22, 0.5, 0.03, 4.4, WHITE, { ao: false }); deco(w, x0 + 3, top + 14.64, z0 + 22, 2.6, 0.03, 0.5, WHITE, { ao: false });
  for (const [ax, az] of [[x0 + 8, z0 + 16], [x0 - 4, z0 + 26], [x0 + 9, z0 + 27]]) beam(w, [ax, top + 14, az], [Math.max(ax, x0 + 2), 0, Math.min(az, z0 + 26)], 0.5, STEEL);
  w.gap("헬기 갑판 아래", x0 + 3, top + 8, z0 + 30, 0, 12, 9, 450);
  // 처리 설비와 플레어 붐 (북동)
  w.box(x1 - 24, top, z0 + 9, 20, 6.4, 12, 0x6d7683, { mat: "std:panel", tile: 4 });
  for (const [px, c] of [[x1 - 31, 0xcfd3d8], [x1 - 24, 0xd9dde2], [x1 - 17, 0xcfd3d8]]) w.cyl(px, top + 6.4, z0 + 9, 2.4, 6, c, { mat: "metal" });
  for (const [dzz, c] of [[16.5, 0xc94a3a], [18, 0x3d7fc9], [19.5, 0xd9c23a]]) w.pipe(dx + 8, top + 1.2, z0 + dzz, x1 - 12, top + 1.2, z0 + dzz, 0.4, c, { col: false });
  const ft = [x1 + 30, 40, z0 - 16];
  beam(w, [x1 - 4, top + 1, z0 + 2], ft, 1, 0x8a8f99); bar(w, [x1 - 4, top + 12, z0 + 2], [x1 + 14, 23, z0 - 8], 0.16, DARK); w.pipe(x1 - 4, top, z0 + 2, x1 - 4, top + 12, z0 + 2, 0.4, 0x8a8f99);
  w.cone(ft[0], ft[1], ft[2], 2, 6.5, 0xffa040, { mat: "glow", col: false, grad: [1, 1] }); w.cone(ft[0], ft[1] + 0.4, ft[2], 1, 3.6, 0xfff0b0, { mat: "glow", col: false, grad: [1, 1] });
  // 갑판 기중기 (남동) 와 가장자리 엄폐물
  w.cyl(x1 - 9, top, z1 - 14, 1.6, 9, YEL, { mat: "paint" }); w.box(x1 - 9, top + 9, z1 - 14, 4, 3, 4, 0xe9e7e0, { mat: "paint" });
  beam(w, [x1 - 9, top + 11, z1 - 14], [x1 + 14, top + 24, z1 + 2], 0.8, YEL); bar(w, [x1 + 14, top + 24, z1 + 2], [x1 + 14, 9, z1 + 2], 0.08, DARK);
  for (let i = 0; i < 3; i++) for (let k = 0; k < 1 + (i % 2); k++) w.container(x0 + 22 + i * 13, top + k * 2.6, z1 - 3.4, 0, CC[(i + k * 2) % 6]);
  for (let k = 0; k < 3; k++) w.cyl(x0 + 3.4 + (k % 2) * 2.2, top, Zc + 6 + k * 2.6, 1, 1.6, [0x2f6fb0, 0xc94a3a, 0xd9c23a][k], { mat: "paint" });
  // 갑판 한가운데(전투 공간 중심)의 착륙 표시
  for (const [sx, sz] of [[26, 0.5], [0.5, 26]]) flat(w, X, Zc + 5, sx, sz, WHITE, { y: top + 0.03 });
  for (const s of [-1, 1]) { flat(w, X, Zc + 5 + s * 13, 26.5, 0.5, 0xe0b52a, { y: top + 0.03 }); flat(w, X + s * 13, Zc + 5, 0.5, 26.5, 0xe0b52a, { y: top + 0.03 }); }
  // 접안 방충재와 계단, 수면의 표지등
  for (let x = x0 + 12; x < x1; x += 18) w.cyl(x, -1.6, z1 + 0.5, 0.7, 2.4, 0x16181d, { col: false, ao: false });
  for (const [bx, bz, c] of [[x0 - 14, z1 + 14, 0x35ff7a], [x1 + 14, z1 + 14, 0xff3030]]) { w.cyl(bx, -1.5, bz, 0.9, 1.7, c === 0xff3030 ? 0xb5452f : 0x3d8b5a, { mat: "paint", col: false }); w.pipe(bx, 0, bz, bx, 2.6, bz, 0.09, 0x30343a, { col: false }); dot(w, bx, 2.9, bz, c, 0.5); }
}

// ── 등대 옆 선착장: 등대 바위섬 동쪽에 붙은 콘크리트 부두(등대 방파제 구역의 열린 자리) ──
function lightPier(w) {
  const [x0, x1, z0, z1, top] = PIER, X = (x0 + x1) / 2, Zc = (z0 + z1) / 2;
  w.box(X, -4, Zc, x1 - x0, 4 + top, z1 - z0, CONC, { mat: "std:concrete", tile: 6 });
  for (const [x, z, sx, sz] of [[X, z0 + 0.8, x1 - x0 - 1, 0.4], [X, z1 - 0.8, x1 - x0 - 1, 0.4], [x1 - 0.8, Zc, 0.4, z1 - z0 - 1]]) flat(w, x, z, sx, sz, 0xe0b52a, { y: top + 0.02 });
  for (let x = x0 + 6; x < x1; x += 11) for (const z of [z0 + 1.4, z1 - 1.4]) w.cyl(x, top, z, 0.35, 0.8, DARK, { mat: "paint", col: false });
  flat(w, X, Zc, 14, 14, 0xdadada, { y: top + 0.02, mat: "std:hazard", tile: 4 });
  // 항로 관제 초소와 신호 마스트(서쪽 가장자리)
  w.box(x0 + 7, top, z0 + 8, 8, 4, 6, 0xe9e7e0, { mat: "paint" }); deco(w, x0 + 7, top + 4, z0 + 8, 8.8, 0.3, 6.8, 0x1d3557, { mat: "paint" }); deco(w, x0 + 11.05, top + 1.6, z0 + 8, 0.08, 1.4, 4, 0xffe2a8, { mat: "glow" });
  w.pipe(x0 + 4, top, z1 - 5, x0 + 4, top + 13, z1 - 5, 0.18, 0xdadada); for (const y of [9, 11.5]) bar(w, [x0 + 2.6, top + y, z1 - 5], [x0 + 5.4, top + y, z1 - 5], 0.08, 0xdadada); dot(w, x0 + 4, top + 13.3, z1 - 5, 0x35ff7a, 0.5);
  for (let k = 0; k < 3; k++) w.box(x0 + 5 + k * 2.4, top, Zc + 2, 2, 1.2 + (k % 2) * 0.8, 1.6, [WHITE, 0x2f6fb0, 0xffc23a][k], { mat: "paint" });
  for (let x = x0 + 12; x < x1; x += 14) w.cyl(x, -1.6, z1 + 0.5, 0.6, 2.2, 0x16181d, { col: false, ao: false });
}

// ── 세관 정문 (남쪽): 가운데 길은 하늘이 열린 주 비행로, 양옆 검문 차양은 낮게 꿰는 선택 경로 ──
function customs(w) {
  const GX = -17.5;
  flat(w, GX, 312, 15, 122, 0x5d616b, { y: 0.022, mat: "std:asphalt", tile: 6 });
  flat(w, GX, 318, 150, 76, 0x8a8f96, { y: 0.014, mat: "std:concrete", tile: 7 });
  for (const s of [-7.2, 7.2]) flat(w, GX + s, 312, 0.16, 122, 0xdcdcd6, { y: 0.04 });
  for (const s of [-1, 1]) for (const z of [SGATE[0], SGATE[1]].map(() => 262)) void s, void z;
  for (const x of SGATE) { w.box(x, 0, 262, 1.6, 5, 1.6, CONC, { mat: "std:concrete", tile: 3 }); dot(w, x, 5.3, 262, WARM, 0.7); }
  // 검문 차양 두 채 (서쪽 입항 · 동쪽 출항). 가운데 x -32..-3 은 비운다
  for (const [cx, c] of [[-48, 0x1d3557], [13, 0x1d3557]]) {
    w.box(cx, 8, 278, 30, 1, 13, 0xe9e7e0, { mat: "std:panel", tile: 4 }); deco(w, cx, 7.6, 278, 30.6, 0.5, 13.6, c, { mat: "paint" });
    for (const dx of [-14, 14]) for (const dz of [-5, 5]) w.box(cx + dx, 0, 278 + dz, 0.8, 8, 0.8, 0xdadada, { mat: "paint" });
    for (const dx of [-5, 5]) { w.box(cx + dx, 0, 278, 2.2, 3, 3.4, 0xe9e7e0, { mat: "paint" }); deco(w, cx + dx, 1.3, 276.26, 1.6, 1.1, 0.08, 0x9fd0ff, { mat: "glass" }); deco(w, cx + dx, 3, 278, 2.6, 0.2, 3.8, c, { mat: "paint" }); }
    for (const dx of [-10, 0, 10]) { deco(w, cx + dx, 7.3, 271.6, 2.4, 0.5, 0.2, dx ? 0x35ff7a : 0xff5040, { mat: "glow" }); flat(w, cx + dx, 278, 0.2, 12, 0xe0b52a, { y: 0.045 }); }
    deco(w, cx, 7.5, 278, 26, 0.12, 0.5, WARM, { mat: "glow" });
    w.gap("검문 차양 아래", cx - 10, 4, 278, 0, 8, 6.4, 400); w.gap("검문 차양 아래", cx + 10, 4, 278, 0, 8, 6.4, 400);
  }
  // 컨테이너 검색대(구역 고유 장치): 흰 문형 틀과 검사 중인 트레일러
  const sx = 44, sz = 300;
  for (const dz of [-6, 6]) { for (const s of [-1, 1]) w.box(sx + s * 5, 0, sz + dz, 1.2, 7.4, 1.6, WHITE, { mat: "paint" }); w.box(sx, 7.4, sz + dz, 11.2, 1.3, 1.6, WHITE, { mat: "paint" }); }
  for (const s of [-1, 1]) { w.box(sx + s * 5, 0.2, sz, 0.9, 7, 10.4, 0xe0a52a, { mat: "std:panel", tile: 3 }); deco(w, sx + s * 5.5 * 1, 5.6, sz, 0.1, 1, 6, 0xffb020, { mat: "glow" }); }
  w.box(sx, 0.4, sz + 1, 2.5, 1, 13, DARK, { mat: "paint" }); w.container(sx, 1.4, sz + 1, 90, 0x2f6fb0); w.box(sx, 0.5, sz - 8.4, 2.5, 2.9, 2.6, 0xe9e7e0, { mat: "paint" });
  w.box(sx + 12, 0, sz, 7, 4, 9, 0x6d7683, { mat: "std:corrug", tile: 3 });
  w.gap("컨테이너 검색대", sx, 5.4, sz - 6, 0, 8, 2.6, 550);
  // 통신탑(대표 구조물): 적백 철골 탑과 접시 안테나
  const tx = 52, tz = 338;
  lattice(w, tx, tz, 0, 64, 5.5, 1.1, 8, [RED, WHITE], 0.6);
  w.pipe(tx, 64, tz, tx, 74, tz, 0.2, 0xdadada); dot(w, tx, 74.4, tz, 0xff3030, 0.8);
  for (const y of [40, 56]) { w.cyl(tx, y, tz, y < 50 ? 4 : 3, 0.3, STEEL, { ao: false }); for (let k = 0; k < 3; k++) { const a = k * 2.094 + y; w.cyl(tx + Math.cos(a) * 3.4, y + 0.6, tz + Math.sin(a) * 3.4, 1.3, 0.5, WHITE, { col: false, mat: "paint" }); } }
  for (const y of [24, 48]) dot(w, tx, y, tz, 0xff3030, 0.6);
  w.box(tx + 9, 0, tz + 2, 6, 3.4, 5, 0x8a8f99, { mat: "std:panel", tile: 3 });
  w.gap("통신탑 다리 사이", tx, 5, tz, 0, 9, 8, 450); w.gap("통신탑 다리 사이", tx, 5, tz, 90, 9, 8, 450);
  // 세관 청사와 화물차 대기장(서쪽 가장자리)
  w.building(-92, 284, 22, 12, 11, 0xb9b3a8, { roof: false }); w.box(-92, 11.7, 284, 4, 1.6, 3, 0x5a616c, { mat: "std:panel", tile: 3 });
  for (let i = 0; i < 4; i++) {
    const x = -96 + i * 8.4, z = 322 + (i % 2) * 3;
    w.box(x, 0.4, z, 2.5, 1, 13, DARK, { mat: "paint" }); w.container(x, 1.4, z, 90, CC[(i * 2 + 1) % 6]); w.box(x, 0.5, z - 8.4, 2.5, 2.9, 2.6, [0xb33a3a, 0xe9e7e0, 0x2f5fa0, 0xe0a52a][i], { mat: "paint" });
  }
  for (let i = 0; i < 5; i++) flat(w, -100.2 + i * 8.4, 322, 0.16, 26, 0xdcdcd6, { y: 0.04 });
  // 마당 한가운데(전투 공간 중심 -17.5, 320)는 비우고 바닥 표시만
  flat(w, GX, 320, 12, 12, 0xdadada, { y: 0.03, mat: "std:hazard", tile: 4 });
  for (const [x, z, ry, arm] of [[-58, 300, 90, 2], [-58, 344, 90, 2], [24, 344, -90, 2], [-36, 262.8, 0, 2], [-2, 262.8, 0, 2]]) void arm, ry, w.lamp(x, z, 10, 0xffd9a0, ry, 2);
}

// ── 남쪽 고가도로와 외곽 담장: 넓어진 맵의 가장자리 ──
function edges(w) {
  const VZ = 374, DY = 13;
  for (const [x0, x1] of [[-400, CH0 - 6], [CH1 + 6, 400]]) {
    w.box((x0 + x1) / 2, DY, VZ, x1 - x0, 1.4, 12, 0x6a707a, { mat: "std:concrete", tile: 6 });
    for (const s of [-5.8, 5.8]) w.box((x0 + x1) / 2, DY + 1.4, VZ + s, x1 - x0, 1, 0.3, 0xcfd3d8, { col: false });
    for (let x = x0 + 16; x < x1 - 4; x += 36) { w.box(x, 0, VZ, 2.6, DY, 5, CONC, { mat: "std:concrete", tile: 4 }); w.box(x, DY - 1.4, VZ, 3, 1.4, 11, CONC, { mat: "std:concrete", tile: 4 }); dot(w, x, DY + 2.7, VZ - 5.8, WARM, 0.5); }
  }
  w.box((CH0 + CH1) / 2, DY, VZ, CH1 - CH0 + 12, 1.4, 12, 0x6a707a, { mat: "std:concrete", tile: 6 });
  for (const s of [-5.8, 5.8]) w.box((CH0 + CH1) / 2, DY + 1.4, VZ + s, CH1 - CH0 + 12, 1, 0.3, 0xcfd3d8, { col: false });
  for (const x of [-250, -120, 110, 300]) w.gap("고가도로 아래", x + 2, 6, VZ, 0, 28, 11, 300);
  w.gap("고가도로 아래 수로", (CH0 + CH1) / 2, 5.6, VZ, 0, 28, 11.5, 400);
  // 서·동 담장 (보이지 않는 경계 벽 바로 안쪽)
  for (const x of [-399, 399]) w.box(x, 0, 120, 0.6, 3.4, 496, 0x8d9197, { mat: "std:concrete", tile: 6 });
}

// ── 변전소 (남동쪽, 수로 동쪽): 마당(중심 288, 302)은 비우고 설비는 동·남쪽에 ──
function substation(w) {
  const [px, pz] = PYLON, GY = 0x6a7080;
  flat(w, 300, 306, 130, 84, 0x8f8f8a, { y: 0.016, mat: "std:concrete", tile: 7 });
  flat(w, 344, 304, 44, 80, 0x77736c, { y: 0.024, mat: "std:dirt", tile: 4 });
  // 송전 철탑(대표 구조물)
  lattice(w, px, pz, 0, 46, 6, 1, 5, [GY, 0x7a8090], 0.55);
  for (const y of [30, 37, 43]) { const e = 10 - (y - 30) * 0.3; beam(w, [px, y, pz - e], [px, y, pz + e], 0.5, GY); for (const s of [-1, 1]) w.cyl(px, y - 1.6, pz + s * (e - 0.6), 0.25, 1.6, 0xb9b3a8, { col: false, ao: false }); }
  dot(w, px, 46.8, pz, 0xff3030, 0.8);
  w.gap("송전 철탑 다리 사이", px, 6, pz, 0, 10, 9, 450); w.gap("송전 철탑 다리 사이", px, 6, pz, 90, 10, 9, 450);
  // 문형 철구 네 틀과 모선
  for (const x of [326, 362]) for (const z of [278, 326]) {
    for (const s of [-1, 1]) beam(w, [x, 0, z + s * 10], [x, 13, z + s * 10], 0.7, GY);
    beam(w, [x, 13, z - 10.4], [x, 13, z + 10.4], 0.8, GY);
    for (const dz of [-6, 0, 6]) { w.cyl(x, 10.6, z + dz, 0.28, 2.4, 0xb9b3a8, { col: false, ao: false }); bar(w, [x, 10.6, z + dz], [x === 326 ? 362 : 326, 10.6, z + dz], 0.09, 0x3a3f4a); }
    w.gap("문형 철구 아래", x, 6, z, 90, 18, 11, 350);
  }
  for (const z of [278, 326]) for (const dz of [-6, 0, 6]) bar(w, [344, 10.6, z + dz], [px, 30, pz + Math.sign(z - pz) * 9], 0.07, 0x3a3f4a);
  // 주 변압기 3기(구역 고유 장치)와 방화벽
  for (let i = 0; i < 3; i++) {
    const x = 330 + i * 14, z = 346;
    w.box(x, 0, z, 8, 5.4, 5.6, 0x6d7683, { mat: "std:panel", tile: 3 }); w.box(x, 5.4, z, 5, 1.2, 3, 0x5a616c, { mat: "paint" });
    for (const dx of [-2.4, 0, 2.4]) { w.cyl(x + dx, 6.6, z, 0.3, 2.6, 0xb9b3a8, { col: false, ao: false }); dot(w, x + dx, 9.3, z, 0xdadada, 0.3); }
    for (let k = 0; k < 5; k++) deco(w, x - 3 + k * 1.5, 0.6, z + 3.4, 0.9, 3.8, 0.8, 0x565d68);
    w.pipe(x - 3, 7.4, z - 1.6, x + 3, 7.4, z - 1.6, 0.6, 0x8a8f99, { col: false });
    if (i < 2) w.box(x + 7, 0, z, 0.6, 8, 9, CONC, { mat: "std:concrete", tile: 4 });
    deco(w, x, 0.02, z, 11, 0.3, 9, 0x4a4f58);
  }
  // 제어동(남쪽)과 가장자리 엄폐물
  w.building(290, 352, 30, 9, 8, 0xb9b3a8, { roof: false }); deco(w, 290, 3.2, 347.4, 5, 0.3, 2, 0x1d3557, { mat: "paint" });
  for (const [x, z] of [[248, 284], [248, 290]]) { w.pipe(x - 1.4, 1.5, z, x + 1.4, 1.5, z, 1.5, 0x9b6b3d, { mat: "std:wood" }); w.cyl(x, 0, z, 0.3, 0.2, DARK, { col: false }); }   // 전선 드럼
  w.box(250, 0, 324, 3, 2.4, 6, 0xe0a52a, { mat: "paint" }); w.box(250, 0, 328.4, 2.8, 2, 2.4, 0xe9e7e0, { mat: "paint" });
  flat(w, 288, 302, 12, 12, 0xdadada, { y: 0.03, mat: "std:hazard", tile: 4 });
  for (const [x, z, sx, sz] of [[288, 270, 62, 0.4], [288, 334, 62, 0.4], [257, 302, 0.4, 64], [319, 302, 0.4, 64]]) flat(w, x, z, sx, sz, 0xe0b52a);
  w.lamp(256, 268, 10, 0xffd9a0, 0, 2); w.lamp(256, 338, 10, 0xffd9a0, 180, 2); w.lamp(320, 268, 10, 0xffd9a0, 0, 2);
}

// ── 정유 단지 동쪽 대로(탱크 열 앞, x 300~355): 소방 집결지 표시 ──
function eastAvenue(w) {
  flat(w, 328, 30, 54, 300, 0x8a8f96, { y: 0.014, mat: "std:concrete", tile: 7 });
  for (const x of [302, 354]) flat(w, x, 30, 0.4, 300, 0xe0b52a);
  flat(w, 326, -30, 12, 12, 0xdadada, { y: 0.03, mat: "std:hazard", tile: 4 });
  for (const z of [-30, 30, 90]) for (const s of [-1, 1]) w.box(354.6, 0, z + s * 3, 1.6, 1.3, 1.2, RED, { mat: "paint" });   // 소화전 함
}

export function outer(w) {
  dryDock(w);
  platform(w);
  lightPier(w);
  customs(w);
  edges(w);
  substation(w);
  eastAvenue(w);
  // 주 비행로 유도등: 물 위에서는 수면에 띄운다
  const o = { step: 20, minY: SEA };
  lane(w, LANES.ring, { ...o, color: 0x5ff0ff });
  for (const k of ["gate", "west", "mid", "east", "canal", "quay"]) lane(w, LANES[k], { ...o, color: 0x9dffb0 });
}
