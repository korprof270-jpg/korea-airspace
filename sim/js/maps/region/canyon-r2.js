// 지역 맵: 붉은 협곡 폐광 — 광산 갱도·동굴망 (돌파 작전 6~7단계, 실내·지하형 좁은 맵)
//  협곡 메사 밑으로 백 년 동안 판 옛 광산. 2m 격자 위에 방을 겹쳐 짓는다(city-r2-cave.js 의 Cave) — 방 배치의 뼈대는 네온 시티 지하(city_r2)와 같은 자리
//  (출발 남서 · 결전장 가운데 · 요새 북동 · 지상 출구 수직구가 결전장 남동 끝) 라서 돌파 작전 요새·결전장·길 안내가 같은 규칙으로 맞는다
//  · 남서: 광부 대피소(아군 출발, 나무 버팀목·간이 침상·등불)   · 서: 종유 동굴(천연 석회 동굴, 종유석·석순·광맥 시추기 둘)
//  · 북서: 지하 호수(물에 잠긴 옛 채굴장, 나무 보도·양수 펌프 셋)   · 북: 수직갱 권양장(하늘빛이 떨어지는 수직갱 셋, 권양 드럼 셋)
//  · 가운데: 선광장(광석 분쇄기·컨베이어·광석 통, 결전장)   · 북동: 적 굴착 공동(요새 자리, 굴착기 머리)   · 동: 화약고(폭약 상자·발전기) + 화약고 갱도 방화문
//  · 남동: 수정 동굴(빛나는 수정 무리)   · 남: 광석 적재장(광차 선로·나무 적재탑)   · 남서쪽 사이: 옛 광부 숙소(나무 막사)
//  지상 출구(def.surface): 선광장 남동 끝 비상 수직갱으로 오르면 해 질 녘 협곡 분지 — 작전 7 최종전 2단계(요새 공성·최종 보스)는 그 위에서
//  천장: 큰 방 22~38m, 갱도 16~20m. 바닥 0 (선광장 -1, 지하 호수 -3.6, 수면 -1.5). 빛은 모두 고정(깜빡임 없음)
//  구역·장치: strikezones.js canyon_r2 · 비행로: strikelanes.js canyon_r2 (이 파일의 LANES 와 같은 값)
import * as THREE from "../../../vendor/three.module.min.js";
import { Cave, TOP } from "./city-r2-cave.js";
import { beam, boulder, fallSheet } from "../canyon-kit.js";
import { glow, P, dim, mix, lanes, wallLights, ribs, exitWay, surfFloor, surfEdge, surfSolid, shaftRim, indoorApi, rails, wire, DEG } from "./rkit.js";
import { rng } from "../../config.js";

export const WATER_Y = -1.5, HALL_F = -1;
const TH = { adit: 0, camp: 1, cavern: 2, lake: 3, hall: 4, yard: 5, crystal: 6, dig: 7, powder: 8, bunk: 9, hoist: 10, walk: 11, chan: 12 };
const THEMES = [
  { floor: [0x5a4636, "std:dirt", 6], wall: [0x7a4e36, "std:rock", 8], ceil: [0x5e4030, "shell:rock", 8], skirt: 0x3a2a1e },      // 갱도
  { floor: [0x6a5a48, "std:wood", 3], wall: [0x8a6a4a, "std:wood", 3], ceil: [0x4e3a2a, "shell:wood", 4], skirt: 0x2f5a3e },       // 광부 대피소
  { floor: [0x6a4a36, "std:rock", 10], wall: [0x9a5a3a, "std:rock", 10], ceil: [0x7a4a32, "shell:rock", 12] },                       // 종유 동굴
  { floor: [0x3a3028, "std:rock", 6], wall: [0x6a4a3a, "std:rock", 6], ceil: [0x5a3e30, "shell:rock", 8] },                          // 지하 호수
  { floor: [0x55504a, "std:concrete", 8], wall: [0x7a6a58, "std:corrug", 4], ceil: [0x4a4440, "shell:panel", 8], skirt: 0x8a7a2a }, // 선광장
  { floor: [0x4e463e, "std:dirt", 6], wall: [0x6e5a48, "std:rock", 6], ceil: [0x4e4038, "shell:rock", 8], skirt: 0x8a6a2a },       // 광석 적재장
  { floor: [0x3a3448, "std:rock", 6], wall: [0x4a3a5a, "std:rock", 6], ceil: [0x2e2a3e, "shell:rock", 8] },                          // 수정 동굴
  { floor: [0x5a4636, "std:dirt", 8], wall: [0x6e5444, "std:rock", 8], ceil: [0x5e4636, "shell:rock", 9], skirt: 0x3a2a1e },       // 굴착 공동
  { floor: [0x5c5a54, "std:concrete", 4], wall: [0x6a6458, "std:concrete", 6], ceil: [0x4a4842, "shell:concrete", 8], skirt: 0x8a2a1a }, // 화약고
  { floor: [0x6a5440, "std:wood", 2], wall: [0x8a6a48, "std:wood", 2], ceil: [0x4a3a2c, "shell:wood", 4], skirt: 0x4a3a2a },       // 옛 광부 숙소
  { floor: [0x4c4844, "std:concrete", 6], wall: [0x7a5a44, "std:rock", 8], ceil: [0x5a4a40, "shell:rock", 8] },                      // 수직갱 권양장
  { floor: [0x6a5038, "std:wood", 2], wall: [0x6a4a3a, "std:rock", 6], ceil: [0x5a3e30, "shell:rock", 8] },                          // 호수 나무 보도
  { floor: [0x2a2622, "std:rock", 6], wall: [0x6a4a3a, "std:rock", 6], ceil: [0x5a3e30, "shell:rock", 8] },                          // 물길 바닥
];

// ── 지상 출구 분지 (선광장 남동 끝 수직갱 위) — 좌표 뼈대는 city_r2 지상 광장과 같다 ──
export const SURF = [-4, 220, -40, 220], INNER = [-2, 218, -38, 218], SHAFT = [26, 44, 76, 94];
export const SURF_FIN = [122, 44], SURF_GATE = [112, 54], SURF_SP = [54, 98], SURF_K = 0.8;
// 분지 안 바위 덩어리·광산 건물 [x0, x1, z0, z1, 높이, 종류 r 바위 | b 건물] — 요새(반지름 약 68m)·수직갱·다시 나오는 자리는 비운다
const BLOCKS = [
  [0, 28, 130, 156, 18, "r"], [46, 78, 130, 156, 26, "r"], [96, 126, 132, 154, 14, "r"], [144, 172, 130, 156, 22, "r"], [190, 216, 130, 156, 30, "r"],
  [0, 28, 174, 216, 40, "r"], [46, 78, 174, 216, 32, "r"], [96, 126, 174, 216, 46, "r"], [144, 172, 174, 216, 36, "r"], [190, 216, 174, 216, 52, "r"],
  [196, 216, -36, -8, 44, "r"], [196, 216, 10, 36, 34, "r"], [196, 216, 54, 84, 42, "r"], [196, 216, 100, 114, 26, "r"],
  [-2, 24, -38, -24, 36, "r"], [42, 70, -38, -24, 28, "r"], [88, 108, -38, -28, 24, "r"], [136, 150, -38, -28, 32, "r"], [158, 184, -38, -24, 40, "r"],
  [-2, 16, -6, 22, 14, "b"], [-2, 16, 40, 64, 12, "b"], [-2, 16, 76, 94, 18, "b"], [-2, 16, 104, 116, 10, "b"],
  [66, 84, 112, 122, 7, "b"], [20, 34, 24, 40, 9, "b"],
];
const onBlock = (x, z, m = 0) => BLOCKS.some((b) => x >= b[0] - m && x <= b[1] + m && z >= b[2] - m && z <= b[3] + m);

// ── 방 배치 (x0, x1, z0, z1, 천장, 바닥, 테마). 북 = -z ──
function layout(cv) {
  const R = (n, x0, x1, z0, z1, c, f, th, o) => cv.room(n, x0, x1, z0, z1, c, f, th, o);
  R("camp", -206, -128, 128, 206, 22, 0, TH.camp);
  R("aditS", -128, -46, 148, 176, 18, 0, TH.adit, { axis: "x" });
  R("yard", -46, 114, 118, 206, 28, 0, TH.yard);
  R("aditW", -184, -156, 26, 128, 18, 0, TH.adit, { axis: "z" });
  R("cavern", -206, -96, -72, 30, 34, 0, TH.cavern);
  R("culvert", -176, -148, -114, -72, 16, 0, TH.adit, { axis: "z" });
  R("lake", -206, -108, -206, -114, 24, -3.6, TH.chan);
  R("drain", -108, -56, -178, -152, 16, 0, TH.adit, { axis: "x" });
  R("hoist", -56, 14, -206, -118, 34, 0, TH.hoist);
  R("aditVF", 14, 40, -178, -152, 18, 0, TH.adit, { axis: "x" });
  R("aditVC", -36, -10, -118, -72, 18, 0, TH.adit, { axis: "z" });
  R("hall", -80, 40, -72, 84, 38, HALL_F, TH.hall);
  R("breach", 20, 64, -64, -20, 40, 0, TH.dig);
  R("fort", 40, 204, -204, -40, 46, 0, TH.dig);
  R("aditP", -96, -80, -34, -8, 18, 0, TH.adit, { axis: "x" });
  R("aditCD", -10, 16, 84, 118, 18, 0, TH.adit, { axis: "z" });
  R("aditE", 40, 130, 0, 28, 20, 0, TH.powder, { axis: "x" });
  R("powder", 130, 206, -22, 84, 28, 0, TH.powder);
  R("aditSF", 150, 176, -40, -22, 18, 0, TH.adit, { axis: "z" });
  R("aditSM", 156, 182, 84, 112, 18, 0, TH.adit, { axis: "z" });
  R("geode", 118, 206, 112, 206, 24, 0, TH.crystal);
  R("aditDM", 110, 122, 150, 176, 20, 0, TH.yard);
  R("bunk", -150, -90, 36, 108, 20, 0, TH.bunk);
  R("aditGW", -156, -150, 56, 84, 16, 0, TH.adit);
  R("aditGC", -90, -80, 56, 84, 16, 0, TH.adit);
  // 하늘로 뚫린 옛 수직갱 셋(권양장) + 수정 동굴 천장 틈
  R("shaftA", -48, -32, -200, -184, 78, 0, TH.hoist);
  R("shaftB", -14, 2, -200, -184, 78, 0, TH.hoist);
  R("shaftC", -30, -14, -152, -136, 78, 0, TH.hoist);
  R("crack", 154, 170, 152, 168, 48, 0, TH.crystal);
  R("shaftUp", SHAFT[0], SHAFT[1], SHAFT[2], SHAFT[3], TOP, HALL_F, TH.hoist);
  // 바닥만 다른 곳: 지하 호수의 나무 보도 · 물길
  for (const r of [[-206, -108, -206, -200], [-206, -168, -120, -114], [-156, -108, -120, -114], [-206, -200, -206, -114], [-114, -108, -206, -168], [-114, -108, -162, -114], [-160, -156, -206, -114], [-206, -108, -162, -158]])
    R("walk", r[0], r[1], r[2], r[3], 0, 0, TH.walk, { sub: true });
  R("chan", -168, -156, -114, -72, 0, -3.6, TH.chan, { sub: true });
  R("chan", -108, -56, -168, -162, 0, -3.6, TH.chan, { sub: true });
}

// ── 주 비행로 — strikelanes.js canyon_r2 와 같은 값 ──
export const LANES = [
  { pts: [[-150, 162], [-128, 162], [-46, 162], [10, 162]], color: 0x5ff0ff, width: 20 },          // 남부 본갱: 대피소 ↔ 적재장
  { pts: [[-170, 140], [-170, 28], [-166, -20]], color: 0x5ff0ff, width: 20 },                     // 서부 본갱: 대피소 ↔ 종유 동굴
  { pts: [[-162, -30], [-162, -72], [-162, -114], [-158, -140]], color: 0xffb347, width: 18 },     // 수로 갱도: 동굴 ↔ 지하 호수
  { pts: [[-140, -165], [-108, -165], [-56, -165], [-30, -165]], color: 0xffb347, width: 18 },     // 북부 배수갱: 호수 ↔ 권양장
  { pts: [[-23, -140], [-23, -118], [-23, -72], [-23, -40]], color: 0x9fe8ff, width: 18 },         // 권양장 ↔ 선광장
  { pts: [[-130, -21], [-96, -21], [-80, -21], [-40, -10]], color: 0x9fe8ff, width: 18 },          // 펌프 갱도: 동굴 ↔ 선광장
  { pts: [[3, 50], [3, 84], [3, 118], [10, 150]], color: 0x9fe8ff, width: 18 },                    // 선광장 ↔ 적재장
  { pts: [[20, 14], [40, 14], [130, 14], [160, 20]], color: 0xffe14a, width: 20 },                 // 화약고 갱도: 선광장 ↔ 화약고
  { pts: [[169, 50], [169, 84], [169, 112], [160, 140]], color: 0xff7ad6, width: 18 },             // 화약고 ↔ 수정 동굴
  { pts: [[80, 163], [116, 163], [140, 160]], color: 0xff7ad6, width: 18 },                        // 적재장 ↔ 수정 동굴
  { pts: [[-170, 70], [-150, 70], [-90, 70], [-80, 70], [-50, 56]], color: 0x7dffa0, width: 18 },  // 광부 숙소: 서부 본갱 ↔ 선광장
  { pts: [[-10, -165], [14, -165], [40, -165], [50, -160]], color: 0xff5a5a, width: 18 },          // 권양장 ↔ 굴착 공동(적 요새)
  { pts: [[163, 0], [163, -22], [163, -40], [160, -50]], color: 0xff5a5a, width: 18 },             // 화약고 ↔ 굴착 공동
  { pts: [[0, -4], [20, -24], [42, -42], [50, -50]], color: 0xff5a5a, width: 22 },                 // 선광장 ↔ 굴착 돌파구 ↔ 굴착 공동
];
// 광차 선로(적재장 → 수정 동굴 → 화약고 → 굴착 공동) — strikezones.js "광석 적재장" train track 과 같은 값
export const TRACK = [[-46, 163], [116, 163], [146, 161], [169, 140], [169, -22], [164, -40], [162, -64]];

const WOOD = 0x7a5a3a, WOOD2 = 0x5a3e26, IRON = 0x4a4e56, RUST = 0x8a4a2a, LAMP = 0xffc070, SODIUM = 0xffb050, ENEMY = 0x6a2a24, EGLOW = 0xff4a2a, BLUE = 0x5ab0ff;
const lane2 = (x, z) => { let d = 1e9; for (const L of LANES) for (let i = 1; i < L.pts.length; i++) { const [ax, az] = L.pts[i - 1], [bx, bz] = L.pts[i], dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)); d = Math.min(d, Math.hypot(x - ax - dx * t, z - az - dz * t)); } return d; };

// 등불(매단 등 + 바닥 빛 웅덩이)
function lamp(w, x, y, z, fy, c = LAMP, k = 1) {
  w.pipe(x, y + 1.6, z, x, y + 0.4, z, 0.03, 0x1a1a1a, { col: false });
  w.box(x, y, z, 0.5, 0.45, 0.5, 0x2a2420, { col: false }); glow(w, x, y + 0.05, z, 0.34, 0.34, 0.34, dim(c, k));
  w.pool(x, fy + 0.04, z, 6, c, 0.32);
}
// 나무 버팀목 틀(기둥 둘 + 보): 바닥 (x, f, z), 폭 W, 높이 H, ry
function setFrame(w, x, f, z, W, H, ry = 0) {
  const s = Math.sin(ry * DEG), c = Math.cos(ry * DEG);
  for (const e of [-1, 1]) w.box(x + c * e * W / 2, f, z - s * e * W / 2, 0.7, H, 0.7, WOOD2, { ry, mat: "std:wood", tile: 2 });
  w.box(x, f + H - 0.8, z, W + 1.2, 0.8, 0.9, WOOD, { ry, mat: "std:wood", tile: 2, col: false });
}
// 광차(작은 화차): (x, f, z) ry, 광석 실음
function oreCart(w, x, f, z, ry, ore = 0x8a5a3a) {
  w.box(x, f + 0.5, z, 1.7, 1.3, 2.6, RUST, { ry, mat: "paint" });
  w.box(x, f + 1.75, z, 1.4, 0.35, 2.2, ore, { ry, col: false, mat: "std:rock", tile: 1 });
  for (const u of [-0.8, 0.8]) for (const v of [-0.8, 0.8]) { const s = Math.sin(ry * DEG), c = Math.cos(ry * DEG); w.cyl(x + c * u + s * v, f + 0.05, z - s * u + c * v, 0.35, 0.18, 0x1a1a1a, { col: false }); }
}
// 매달린 종유석(천장 c 에서 길이 L) — 굵은 것은 충돌
function stalactite(w, x, c, z, L, r, col) {
  w.cone(x, c - L, z, r, L, col, { mat: "std:rock", col: false, rx: 180 });
  if (r > 0.8) w.col.addCapsule(new THREE.Vector3(x, c - L * 0.75, z), new THREE.Vector3(x, c, z), r * 0.55);
}
function stalagmite(w, x, f, z, L, r, col) {
  w.cone(x, f - 0.2, z, r, L, col, { mat: "std:rock", col: false });
  w.col.addCapsule(new THREE.Vector3(x, f, z), new THREE.Vector3(x, f + L * 0.7, z), r * 0.55);
}
// 수정 무리: 빛나는 육각 기둥 여럿 (충돌은 묶음 하나)
function crystals(w, x, f, z, n, s, c, r) {
  for (let i = 0; i < n; i++) {
    const a = r() * 6.28, d = r() * s * 0.6, h = s * (1.2 + r() * 1.6), tx = (r() - 0.5) * 40, tz = (r() - 0.5) * 40;
    w.cyl(x + Math.cos(a) * d, f - 0.3, z + Math.sin(a) * d, s * (0.18 + r() * 0.14), h, i % 3 ? dim(c, 0.75) : c, { rt: 0.02, mat: "glow", col: false, rx: tx, rz: tz });
  }
  w.col.addSphere(new THREE.Vector3(x, f + s * 0.8, z), s * 0.9);
  w.pool(x, f + 0.05, z, s * 4, c, 0.4);
}

// ── 공통: 벽 등(고정) · 갱도 버팀목 · 갱도 바닥 선로 ──
function common(w, cv) {
  const C = [];
  C[TH.adit] = [LAMP]; C[TH.camp] = [LAMP, BLUE]; C[TH.cavern] = [0xff9a5a]; C[TH.chan] = [0xffb070]; C[TH.lake] = [0xffb070]; C[TH.walk] = [0xffb070];
  C[TH.hall] = [SODIUM, 0xfff0d0]; C[TH.yard] = [SODIUM]; C[TH.crystal] = [0x9a7aff, 0x5affe0]; C[TH.dig] = [EGLOW, SODIUM]; C[TH.powder] = [0xffe0a0, 0xff6a3a]; C[TH.bunk] = [LAMP]; C[TH.hoist] = [SODIUM];
  wallLights(w, cv, C, WATER_Y, { step: 16, housing: 0x2a2018 });
  ribs(w, cv, (r) => (r.th === TH.powder ? { col: 0x6a6458, mat: "std:concrete", step: 14, lightCol: 0xffe0a0 } : { col: WOOD2, mat: "std:wood", step: 10, t: 1, beam: 1, lightCol: LAMP }));
  // 갱도 바닥 협궤 선로 (충돌 없음)
  for (const p of [[[-128, 168], [-46, 168]], [[-176, 128], [-176, 26]], [[-102, -158], [-56, -158]], [[-30, -118], [-30, -72]], [[5, 84], [5, 118]], [[-90, -14], [-80, -14]]]) rails(w, p, { y: 0, tie: 0x4a3828, bed: 0x5a4a3a });
}

// ── 광부 대피소 (출발): 나무 기둥 넷, 간이 침상·보급 상자, 의무 천막, 방폭문, 아군 파란 등 ──
function camp(w, r) {
  for (const [x, z] of [[-196, 138], [-140, 138], [-196, 196], [-140, 196]]) { w.box(x, 0, z, 1.4, 22, 1.4, WOOD2, { mat: "std:wood", tile: 2 }); w.box(x, 16, z, 3.2, 0.9, 3.2, WOOD, { col: false, mat: "std:wood" }); lamp(w, x + 1.4, 9, z, 0); }
  for (let i = 0; i < 6; i++) { const x = -202 + i * 3.2; w.box(x, 0, 200, 2, 0.6, 4.4, 0x5a6a48, { mat: "std:panel", tile: 1 }); w.box(x, 0.6, 201.6, 1.6, 0.25, 0.9, 0xd8d0c0, { col: false }); }
  for (let i = 0; i < 7; i++) { const z = 134 + i * 2.6; w.box(-203, 0, z, 2.2, 1.4 + (i % 3) * 0.7, 2.2, i % 2 ? 0x6a5a3a : 0x4a5a3a, { mat: "std:wood", tile: 1 }); }
  for (const [x, z] of [[-140, 132], [-134, 132], [-137, 135]]) w.box(x, 0, z, 2.4, 1.6, 1.6, 0x4a5a3a, { mat: "std:panel", tile: 1 });
  // 의무 천막(동쪽 벽)
  w.box(-134, 0, 190, 8, 3.4, 10, 0xd8d4c8, { mat: "std:panel", tile: 2 }); glow(w, -129.9, 2.2, 190, 0.1, 1.4, 1.4, 0xff3a3a);
  // 방폭문(서쪽 벽)
  w.box(-205.4, 0, 167, 0.8, 9, 10, 0x4a5a4e, { mat: "metal" }); glow(w, -205, 9.4, 167, 0.1, 0.4, 10.4, dim(BLUE, 0.9));
  // 탁자·무전기·지도판
  w.box(-186, 0, 186, 4, 1, 2, WOOD, { mat: "std:wood" }); P(w, -186, 1, 186, 1.2, 0.5, 0.8, 0x2a3a2a); glow(w, -185.6, 1.3, 186.4, 0.3, 0.1, 0.05, 0x7aff7a);
  P(w, -167, 7, 205.6, 10, 5, 0.2, 0x4a3a2a); P(w, -167, 7.4, 205.4, 9, 4.2, 0.1, 0xc8b890);
  glow(w, -167, 21.5, 167, 16, 0.12, 0.3, dim(BLUE, 0.7)); glow(w, -167, 21.5, 167, 0.3, 0.12, 16, dim(BLUE, 0.7));
  for (let i = 0; i < 3; i++) oreCart(w, -150 + i * 3.4, 0, 203, 90, 0x5a5048);
  void r;
}

// ── 종유 동굴: 종유석·석순, 동굴 기둥 셋, 광맥(빛나는 띠), 작은 웅덩이, 광맥 시추기 둘(사수 장치) ──
export const RIGS = [[-136, 6], [-136, -44]];
function cavern(w, r) {
  const C = [0xb86a44, 0x9a5a3a, 0xc88a5a];
  for (let i = 0; i < 70; i++) {
    const x = -204 + r() * 106, z = -70 + r() * 98;
    if (RIGS.some(([a, b]) => Math.hypot(x - a, z - b) < 9)) continue;
    const L = 4 + r() * 8, rr = 0.6 + r() * 1.6;
    stalactite(w, x, 34, z, Math.min(L, lane2(x, z) < 12 ? 8 : 12), rr, C[i % 3]);
  }
  for (let i = 0; i < 40; i++) { const x = -204 + r() * 106, z = -70 + r() * 98; if (lane2(x, z) < 13 || RIGS.some(([a, b]) => Math.hypot(x - a, z - b) < 9)) continue; stalagmite(w, x, 0, z, 2 + r() * 5, 0.8 + r() * 1.2, C[(i + 1) % 3]); }
  // 동굴 기둥(바닥~천장이 이어진 석회 기둥)
  for (const [x, z, R] of [[-118, 16, 4.5], [-112, -56, 5], [-194, -52, 4]]) {
    w.cyl(x, 0, z, R, 34, 0xb07048, { rt: R * 0.55, mat: "std:rock", tile: 6, col: false }); w.cyl(x, 17, z, R * 0.6, 17, 0xb07048, { rt: R * 1.3, mat: "std:rock", tile: 6, col: false });
    w.col.addCapsule(new THREE.Vector3(x, 0, z), new THREE.Vector3(x, 34, z), R * 0.9);
  }
  // 광맥: 벽을 가르는 빛나는 주황 띠
  for (const [x, z, L, ry] of [[-205.6, -40, 30, 90], [-205.6, 10, 24, 90], [-150, -71.6, 40, 0], [-150, 29.6, 30, 0]]) glow(w, x, 10 + r() * 10, z, ry ? 0.1 : L, 0.5, ry ? L : 0.1, dim(0xff8a3a, 0.7), { rz: ry ? 0 : 8, rx: ry ? 6 : 0 });
  // 웅덩이(바닥 빛)
  glow(w, -190, 0.04, 10, 12, 0.03, 9, dim(0x3a8aa0, 0.5)); boulder(w, -184, 1, 18, 3, 1.6, 2.4, 0x9a5a3a, {});
  // 광맥 시추기 둘: 격자 탑 + 드릴 + 적 제어함 (사수 장치)
  for (const [x, z] of RIGS) {
    for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) beam(w, [x + u * 2.6, 0, z + v * 2.6], [x + u * 0.9, 13, z + v * 0.9], 0.35, 0x7a7a6a, { mat: "paint" });
    w.box(x, 13, z, 2.4, 1, 2.4, 0x5a5a4a, { col: false }); w.cyl(x, 0, z, 0.4, 13, 0x9a9a9a, { mat: "metal", col: false });
    w.box(x + 3.6, 0, z, 2.4, 2.8, 2.4, ENEMY, { mat: "paint" }); glow(w, x + 3.6, 2.85, z, 0.4, 0.4, 0.4, EGLOW);
    w.pool(x, 0.05, z, 7, 0xff9a5a, 0.35); lamp(w, x - 2.6, 9, z, 0, 0xff9a5a);
  }
  // 나무 다리(동굴 동쪽 벽 높은 턱 — 옛 갱도 입구)
  w.box(-100, 14, -30, 8, 0.6, 24, WOOD, { mat: "std:wood", tile: 2 }); for (const z of [-40, -20]) w.box(-100, 0, z, 0.8, 14, 0.8, WOOD2, { mat: "std:wood" });
}

// ── 지하 호수: 물 위 나무 보도와 난간, 양수 펌프 셋(연쇄 장치), 가라앉은 광차, 바위 틈 폭포 ──
export const PUMPS = [[-176, -203], [-111, -195], [-200, -160]];
function lake(w, r) {
  for (const b of [[-206, -108, -206, -200], [-206, -168, -120, -114], [-156, -108, -120, -114], [-206, -200, -206, -114], [-114, -108, -206, -168], [-114, -108, -162, -114], [-160, -156, -206, -114], [-206, -108, -162, -158]]) {
    const cx = (b[0] + b[1]) / 2, cz = (b[2] + b[3]) / 2, sx = b[1] - b[0], sz = b[3] - b[2];
    for (const s of [-1, 1]) { const along = sx > sz; w.box(along ? cx : cx + s * (sx / 2 - 0.1), 0, along ? cz + s * (sz / 2 - 0.1) : cz, along ? sx : 0.12, 1.0, along ? 0.12 : sz, WOOD, { col: false, mat: "std:wood" }); }
  }
  for (let i = 0; i < 18; i++) { const x = -200 + r() * 88, z = -200 + r() * 82; if (lane2(x, z) < 14) continue; stalactite(w, x, 24, z, 3 + r() * 5, 0.5 + r() * 1.2, 0x8a5a3a); }
  // 양수 펌프 셋: 보도 위 펌프 집 + 흡입관
  for (const [x, z] of PUMPS) {
    w.box(x, 0, z, 3.8, 3.6, 3.8, 0x6a6a5a, { mat: "std:corrug", tile: 2 }); w.box(x, 3.6, z, 4.2, 0.4, 4.2, RUST, { col: false });
    w.box(x, 4.0, z, 1.6, 1.0, 1.6, ENEMY, { mat: "paint" }); glow(w, x, 5.05, z, 0.35, 0.35, 0.35, EGLOW);
    w.pipe(x + 1.9, 1, z, x + 4.5, -2.5, z, 0.35, IRON, { col: false });
    lamp(w, x - 2.2, 6, z, 0, 0xffb070);
  }
  // 가라앉은 광차 셋 · 물에 잠긴 버팀목
  for (const [x, z, ry] of [[-185, -140, 20], [-130, -185, 70], [-135, -138, 140]]) oreCart(w, x, -3.0, z, ry);
  for (const [x, z] of [[-184, -180], [-130, -140], [-188, -126]]) w.box(x, -3.6, z, 0.7, 10, 0.7, WOOD2, { mat: "std:wood" });
  // 바위 틈 폭포(북쪽 벽) — 고정 물줄기
  fallSheet(w, [-150, 20, -205.7], [-142, 20, -205.7], [-150, -1.5, -204.5], [-142, -1.5, -204.5], { nv: 4, tileV: 12 });
  glow(w, -146, -1.45, -202, 10, 0.02, 5, dim(0xd8f0ff, 0.4));
}

// ── 수직갱 권양장: 하늘빛 떨어지는 수직갱 셋, 갱 위 도르래, 권양 드럼 셋(붕괴 장치), 동쪽 점검 통로 ──
function hoist(w, r) {
  for (const [x0, x1, z0, z1] of [[-48, -32, -200, -184], [-14, 2, -200, -184], [-30, -14, -152, -136]]) {
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    w.shaft(cx, 79, cz, 1, 6.5, 79, 0xffd8a8, 0.14); w.pool(cx, 0.04, cz, 9, 0xffd8a8, 0.45);
    for (let y = 40; y < 76; y += 12) { for (const z of [z0 + 0.4, z1 - 0.4]) w.box(cx, y, z, x1 - x0, 0.6, 0.6, WOOD2, { col: false, mat: "std:wood" }); }
    w.cyl(cx, 60, z0 + 1.2, 3, 0.6, IRON, { rx: 90, col: false, mat: "metal" });
    wire(w, [cx, 60, z0 + 1.2], [cx, 20, z0 + 1.4], 0.2);
  }
  // 권양 드럼 셋(북쪽 벽, 붕괴 장치 바로 뒤): 가로 드럼 + 받침 + 모터
  for (const x of [-42, -18, 6]) {
    w.cyl(x, 5, -197, 4, 7, 0x6a5a4a, { rx: 90, rz: 90, mat: "metal" });
    for (const s of [-1, 1]) w.box(x + s * 4.2, 0, -197, 0.9, 6, 4, 0x5a5048, { mat: "std:concrete" });
    w.box(x, 0, -203, 5, 3, 4, 0x4a4e56, { mat: "metal" }); glow(w, x, 3.05, -203, 1.2, 0.08, 0.4, SODIUM);
  }
  // 동쪽 벽 점검 통로(높이 14, 갱도 입구는 비움)
  w.box(11, 14, -190, 6, 0.6, 32, IRON, { mat: "metal" }); w.box(11, 14, -132, 6, 0.6, 24, IRON, { mat: "metal" });
  for (const z of [-204, -176, -142, -122]) w.box(12.6, 0, z, 0.6, 14, 0.6, IRON, { mat: "metal" });
  for (const z of [-190, -132]) glow(w, 8.2, 15.2, z, 0.1, 0.2, 24, dim(SODIUM, 0.8));
  for (let i = 0; i < 6; i++) oreCart(w, -54 + (i % 2) * 3.4, 0, -126 + i * 0.1 - (i >> 1) * 3.4, 0);
  void r;
}

// ── 선광장(결전장): 북쪽 조 분쇄기와 깔때기, 높은 컨베이어(높이 24), 서쪽 회랑의 분쇄기 제어실 둘(사수 장치), 남쪽 광석 통 ──
function hall(w, r) {
  const F = HALL_F;
  // 조 분쇄기(북서 모서리)
  w.box(-62, F, -66, 18, 12, 12, 0x6a6458, { mat: "std:concrete", tile: 3 });
  w.box(-62, F + 12, -64, 14, 6, 10, 0x8a6a3a, { mat: "paint" }); w.box(-62, F + 18, -64, 16, 1, 12, 0x5a4a3a, { col: false });
  for (const s of [-1, 1]) w.cyl(-62 + s * 9.6, F + 6, -62, 4, 1.2, IRON, { rz: 90, col: false, mat: "metal" });
  glow(w, -62, F + 12.1, -59.9, 10, 0.3, 0.1, dim(0xffc040, 0.7));
  // 높은 컨베이어(z -64, 분쇄기 → 동쪽) + 받침(벽가)
  w.box(-12, F + 23, -64, 56, 1.2, 3, 0x5a5048, { mat: "metal" }); P(w, -12, F + 24.2, -64, 56, 0.3, 2.2, 0x2a2420);
  for (let i = 0; i < 10; i++) P(w, -36 + i * 5.4, F + 24.6, -64, 1.6, 0.6, 1.6, 0x8a5a3a, { mat: "std:rock" });
  for (const x of [-38, 14]) w.box(x, F, -70, 1.2, 23, 1.2, IRON, { mat: "metal" });
  // 서쪽 회랑(높이 8, 갱도 입구는 비움) + 제어실 둘
  for (const [z0, z1] of [[-66, -34], [-8, 56]]) w.box(-76, F + 8, (z0 + z1) / 2, 8, 0.7, z1 - z0, IRON, { mat: "metal" });
  for (const z of [-60, -40, -2, 20, 44]) w.box(-73, F, z, 0.8, 8, 0.8, IRON, { mat: "metal" });
  for (const z of [-50, 20]) {
    w.box(-77, F + 8.7, z, 5, 4, 7, 0x6a6a5a, { mat: "std:corrug", tile: 2 }); P(w, -74.45, F + 10.2, z, 0.1, 1.6, 5, 0x3a5a7a);
    w.box(-77, F + 12.7, z, 2, 0.8, 2, ENEMY, { mat: "paint" }); glow(w, -77, F + 13.55, z, 0.3, 0.3, 0.3, EGLOW);
  }
  glow(w, -72.2, F + 8.75, -50, 0.1, 0.1, 30, dim(SODIUM, 0.8)); glow(w, -72.2, F + 8.75, 24, 0.1, 0.1, 62, dim(SODIUM, 0.8));
  // 남쪽 광석 통(깔때기 넷) — 차량 통로(x 3) 양옆
  for (const x of [-64, -44, -24, 24]) {
    w.box(x, F, 80, 12, 9, 8, 0x6a5a48, { mat: "std:corrug", tile: 2 });
    w.cone(x, F + 9, 80, 6, 4, 0x8a5a3a, { col: false, mat: "std:rock" });
    for (const s of [-1, 1]) w.box(x + s * 5.6, F, 75.6, 0.6, 9, 0.6, IRON, { col: false });
  }
  // 천장 투광등(고정) + 바닥 띠
  for (const [x, z] of [[-50, -30], [-50, 40], [20, -30], [20, 40], [-15, 5]]) { glow(w, x, 37.4, z, 4, 0.2, 1, 0xfff0d0); w.pool(x, F + 0.05, z, 14, 0xfff0d0, 0.25); }
  for (let x = -76; x < 38; x += 8) P(w, x, F + 0.02, -70.6, 4, 0.04, 0.8, x % 16 ? 0xe0b020 : 0x1a1a1a);
  // 지붕 트러스(높이 30~34, 동서로 걸침) + 매단 산업등 + 벽 높은 배관 셋
  for (let z = -52; z <= 72; z += 24) {
    w.box(-20, F + 33.6, z, 118, 1.2, 1.2, 0x5a5048, { mat: "metal" }); w.box(-20, F + 30, z, 118, 0.8, 0.8, 0x5a5048, { mat: "metal", col: false });
    for (let x = -76; x <= 36; x += 8) beam(w, [x, F + 30.4, z], [x + 4, F + 33.6, z], 0.3, 0x5a5048, { mat: "metal", col: false });
    for (const x of [-56, -20, 16]) { w.pipe(x, F + 30, z, x, F + 25, z, 0.04, 0x1a1a1a, { col: false }); w.cone(x, F + 24, z, 1.4, 1, 0x3a3a34, { col: false }); glow(w, x, F + 23.9, z, 1.6, 0.1, 1.6, 0xfff0d0); w.pool(x, F + 0.05, z, 10, 0xfff0d0, 0.18); }
  }
  for (const [y, c] of [[F + 19, 0x8a6a3a], [F + 20.4, 0x4a6a7a], [F + 21.8, 0x7a7a7a]]) { w.pipe(-79.2, y, -70, -79.2, y, 82, 0.5, c, { col: false }); w.pipe(39.2, y, -70, 39.2, y, 82, 0.5, c, { col: false }); }
  // 광석 더미(벽가)
  for (const [x, z, s] of [[-72, 70, 6], [34, -66, 5], [36, 60, 4]]) boulder(w, x, F + s * 0.3, z, s, s * 0.6, s, 0x8a5a3a, {});
  void r;
}

// ── 굴착 돌파구와 적 굴착 공동(요새 자리): 가장자리만 채우고 가운데는 비운다 ──
function dig(w, r) {
  for (const x of [24, 60]) for (const z of [-60, -24]) w.box(x, 0, z, 1.2, 40, 1.2, 0x5a3a2a, { mat: "metal" });
  w.box(42, 38, -24, 40, 1.2, 1.2, 0x5a3a2a, { col: false }); glow(w, 42, 37.5, -24.8, 36, 0.3, 0.1, dim(EGLOW, 0.6));
  // 굴착기 머리(동쪽 벽에 박힌 지름 36m 원판)
  w.cyl(202, 23, -122, 18, 4, 0x6a5a3a, { rz: 90, mat: "metal" });
  for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.28; w.box(199.6, 23 + Math.sin(a) * 12, -122 + Math.cos(a) * 12, 1.2, 3, 3, 0x9a9aa0, { col: false, rx: a / DEG, mat: "metal" }); }
  w.cyl(199.8, 23, -122, 3, 1, ENEMY, { rz: 90, col: false, mat: "paint" }); glow(w, 199.2, 23, -122, 0.2, 2.4, 2.4, dim(EGLOW, 0.8));
  // 점보 드릴 둘(벽가) · 버력 더미 · 투광 기둥
  for (const [x, z] of [[60, -196], [190, -60]]) { w.box(x, 0, z, 6, 3, 10, 0xd0a020, { mat: "paint" }); beam(w, [x, 3, z], [x, 9, z + 8], 0.6, 0x8a8a8a, { mat: "metal" }); }
  for (const [x, z, s] of [[110, -198, 9], [150, -196, 7], [196, -168, 8], [46, -100, 6]]) boulder(w, x, s * 0.3, z, s, s * 0.6, s * 0.8, 0x7a5a42, {});
  for (const [x, z] of [[44, -200], [200, -200], [200, -44], [44, -44]]) { w.box(x, 0, z, 1, 30, 1, 0x3a3a3a, { mat: "metal" }); glow(w, x, 30, z, 2, 0.6, 2, SODIUM); w.pool(x, 0.05, z, 16, SODIUM, 0.3); }
  void r;
}

// ── 화약고 갱도·화약고: 폭약 상자 더미, 발전기 둘, 경고 띠, 방화문 틀(문짝은 임무가 내린다) ──
function powder(w, r) {
  for (const x of [118, 90, 62]) { for (const z of [0.6, 27.4]) w.box(x, 0, z, 2, 20, 1.2, 0x5a5650, { mat: "std:concrete" }); glow(w, x, 19.4, 14, 2.1, 0.2, 26, dim(0xff7a1a, 0.5)); }
  for (let i = 0; i < 14; i++) { const x = 196 + (i % 2) * 5, z = -18 + (i >> 1) * 13; for (let k = 0; k < 1 + (i % 3); k++) w.box(x, k * 1.6, z, 3.6, 1.6, 3.6, k % 2 ? 0x7a3a2a : 0x6a5a3a, { mat: "std:wood", tile: 1 }); P(w, x - 1.85, 0.6, z, 0.05, 0.4, 2.4, 0xe0b020); }
  for (const [x, z] of [[138, 52], [138, 72]]) { w.box(x, 0, z, 6, 4, 9, 0x5a6a5a, { mat: "metal" }); w.cyl(x, 4, z - 2, 0.5, 4, 0x2a2a2a, { col: false }); glow(w, x + 3.05, 2.6, z, 0.06, 0.5, 4, 0x7aff7a); }
  for (let z = -18; z < 82; z += 10) P(w, 186, 0.02, z, 0.8, 0.04, 5, (z / 10) % 2 ? 0xe0b020 : 0x1a1a1a);
  glow(w, 168, 27.5, 30, 0.4, 0.15, 90, dim(0xffe0a0, 0.8));
  void r;
}

// ── 수정 동굴: 벽을 따라 빛나는 수정 무리, 천장 틈의 빛, 공명 증폭기 셋(파괴 장치) ──
export const RESON = [[124, 190], [200, 130], [190, 200]];
function geode(w, r) {
  const C = [0x9a7aff, 0x5affe0, 0xd07aff];
  for (let i = 0; i < 26; i++) {
    const side = i % 4, t = r(), x = side === 0 ? 120 + r() * 4 : side === 1 ? 202 + r() * 2 : 120 + t * 84, z = side < 2 ? 114 + t * 90 : side === 2 ? 115 + r() * 3 : 202 + r() * 2;
    if (lane2(x, z) < 12 || RESON.some(([a, b]) => Math.hypot(x - a, z - b) < 8)) continue;
    crystals(w, x, 0, z, 4 + ((r() * 4) | 0), 1.4 + r() * 1.6, C[i % 3], r);
  }
  for (let i = 0; i < 14; i++) { const x = 122 + r() * 80, z = 116 + r() * 86; if (lane2(x, z) < 12) continue; const c = C[i % 3]; w.cone(x, 24 - 4, z, 0.8, 4, c, { mat: "glow", col: false, rx: 180 }); }
  w.shaft(162, 49, 160, 1, 6, 49, 0xd8c8ff, 0.12); w.pool(162, 0.05, 160, 10, 0xd8c8ff, 0.4);
  for (const [x, z] of RESON) { w.box(x, 0, z, 2.4, 6, 2.4, 0x3a3048, { mat: "metal" }); w.box(x, 6, z, 1.6, 1.4, 1.6, ENEMY, { mat: "paint" }); glow(w, x, 7.45, z, 0.4, 0.4, 0.4, EGLOW); crystals(w, x + 3, 0, z + 2, 3, 1.2, 0xd07aff, r); }
}

// ── 광석 적재장: 협궤 선로(광차 열차), 나무 적재탑(깔때기 셋), 광석 더미, 멈춘 소형 기관차 ──
function yard(w, r) {
  rails(w, TRACK.slice(0, 2), { y: 0, tie: 0x4a3828, bed: 0x5a4a3a });
  for (let i = 2; i < TRACK.length; i++) rails(w, [TRACK[i - 1], TRACK[i]], { y: 0, tie: 0x4a3828, bed: 0x5a4a3a });
  // 나무 적재탑(x 34..96, z 122..136): 기둥 줄 + 위 창고 + 깔때기 셋
  for (let x = 34; x <= 96; x += 10.3) for (const z of [122, 136]) w.box(x, 0, z, 1, 16, 1, WOOD2, { mat: "std:wood" });
  w.box(65, 16, 129, 64, 8, 16, WOOD, { mat: "std:wood", tile: 3 }); w.box(65, 24, 129, 66, 0.8, 18, 0x5a3a2a, { col: false });
  for (const x of [44, 65, 86]) { w.cone(x, 10, 129, 3.4, 6, 0x6a5a48, { rx: 180, col: false, mat: "std:corrug" }); glow(w, x, 15.6, 137.1, 1.6, 0.6, 0.1, dim(SODIUM, 0.8)); }
  // 광석 더미(남쪽 벽) · 멈춘 기관차와 광차
  for (const [x, z, s] of [[-30, 198, 7], [20, 200, 8], [60, 198, 6], [100, 196, 7]]) boulder(w, x, s * 0.3, z, s, s * 0.55, s * 0.8, 0x8a5a3a, {});
  w.box(-20, 0, 186, 2.6, 3.2, 7, 0x2a4a3a, { mat: "paint" }); w.box(-20, 3.2, 184.4, 2.2, 1.6, 3.4, 0x2a4a3a, { mat: "paint", col: false }); w.cyl(-20, 3.2, 188.6, 0.4, 1.6, 0x1a1a1a, { col: false });
  for (let i = 0; i < 4; i++) oreCart(w, -20, 0, 192 + i * 3.4, 0);
  for (const [x, z] of [[-40, 124], [110, 124], [-40, 200], [110, 200]]) lamp(w, x, 14, z, 0, SODIUM);
  void r;
}

// ── 옛 광부 숙소: 나무 막사 앞면, 긴 식탁, 난로, 사물함, 잠입조 폭약 자리 ──
function bunk(w, r) {
  for (const [x0, x1, z] of [[-148, -104, 104], [-148, -112, 40]]) {
    const L = x1 - x0, cx = (x0 + x1) / 2, n = z > 70 ? -1 : 1;
    w.box(cx, 0, z, L, 7, 6, 0x8a6a48, { mat: "std:wood", tile: 2 });
    w.box(cx, 7, z + n * 0.6, L + 1, 0.4, 7.4, 0x5a3a2a, { col: false });
    for (let x = x0 + 3; x < x1 - 2; x += 5) { P(w, x, 2.4, z + n * 3.05, 1.4, 1.6, 0.1, r() < 0.5 ? dim(LAMP, 0.6) : 0x2a2018, { mat: r() < 0.5 ? "glow" : "std" }); }
    P(w, cx, 0, z + n * 3.05, 1.6, 2.6, 0.1, 0x3a2818);
  }
  for (const x of [-140, -126]) { w.box(x, 0, 88, 8, 0.9, 2, WOOD, { mat: "std:wood" }); for (const s of [-1, 1]) w.box(x, 0, 88 + s * 1.8, 8, 0.5, 0.6, WOOD2, { col: false }); }
  w.cyl(-104, 0, 50, 1.2, 2, 0x2a2a2a, { mat: "metal" }); w.cyl(-104, 2, 50, 0.3, 18, 0x2a2a2a, { col: false }); glow(w, -104, 0.6, 51.25, 0.8, 0.5, 0.05, 0xff7a2a);
  for (let i = 0; i < 6; i++) w.box(-94, 0, 96 + i * 1.6, 1, 2.6, 1.4, 0x5a6a5a, { mat: "metal" });
  for (const [x, z] of [[-130, 96], [-112, 60], [-140, 50]]) lamp(w, x, 12, z, 0);
}

// ── 지상 출구 분지 (해 질 녘 협곡 바닥) ──
const STRATA = [0xc9703f, 0xd98a58, 0xe9b98a, 0xb85f38, 0xe6a878];
// 팔각 메사: 정사각 상자 + 45° 돌린 상자 두 개를 겹쳐 팔각 기둥처럼 (충돌도 그 두 상자 — 보이는 모양과 같다). 층마다 좁아지는 지층 띠
function mesaBlock(w, x0, x1, z0, z1, h, i, col = true) {
  const n = h > 24 ? 3 : 2, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, r = w.rand;
  let y = 0, sx = x1 - x0, sz = z1 - z0, ox = 0, oz = 0;
  for (let k = 0; k < n; k++) {
    const hh = k < n - 1 ? h * (0.36 + r() * 0.12) : h - y, c = STRATA[(i + k) % 5], d = 0.68 * (sx + sz) / 2, X = cx + ox, Z = cz + oz;
    w.box(X, TOP + y - (k ? 0 : 2), Z, sx, hh + (k ? 0 : 2), sz, c, { mat: "std:rock", tile: 10, ao: false, col });
    w.box(X, TOP + y - (k ? 0 : 2), Z, d, hh + (k ? 0 : 2) - 0.3, d, mix(c, 0x8a4a2a, 0.15), { ry: 45, mat: "std:rock", tile: 10, ao: false, col });
    y += hh; sx *= 0.76 + r() * 0.08; sz *= 0.76 + r() * 0.08; ox += (r() - 0.5) * sx * 0.12; oz += (r() - 0.5) * sz * 0.12;
  }
}
function minehouse(w, x0, x1, z0, z1, h, i) {
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, sx = x1 - x0, sz = z1 - z0;
  w.box(cx, TOP, cz, sx, h, sz, i % 2 ? 0x8a6a4a : 0x7a7a6a, { mat: i % 2 ? "std:wood" : "std:corrug", tile: 3, col: false, ao: false });
  surfSolid(w, x0, x1, z0, z1, -2, h);
  w.box(cx, TOP + h, cz, sx + 1.4, 0.6, sz + 1.4, RUST, { col: false });
  for (let k = 0; k < Math.floor(sz / 6); k++) glow(w, x1 + 0.06, TOP + h * 0.55, z0 + 3 + k * 6, 0.1, 1.4, 1.8, dim(LAMP, 0.55));
}
function surface(w) {
  const r = w.rand, Y = TOP, [hx0, hx1, hz0, hz1] = SHAFT, cx = (hx0 + hx1) / 2, cz = (hz0 + hz1) / 2;
  surfFloor(w, SURF, SHAFT, 0xb88a5a, "std:dirt", 8);
  surfEdge(w, SURF);
  BLOCKS.forEach(([x0, x1, z0, z1, h, k], i) => (k === "r" ? mesaBlock(w, x0, x1, z0, z1, h, i) : minehouse(w, x0, x1, z0, z1, h, i)));
  // 둘레 절벽(보이지 않는 벽 바로 바깥 — 충돌 없음, 열린 하늘에 벽이 드러나지 않게)
  const [S0, S1, S2, S3] = SURF;
  for (let x = S0 - 14, i = 0; x < S1 + 14; x += 22, i++) {
    const d1 = 6 + r() * 14, d2 = 6 + r() * 14, w1 = 24 + r() * 14, w2 = 24 + r() * 14;
    mesaBlock(w, x, x + w1, S2 - 4 - d1 - 22, S2 - 4 - d1 + 4, 50 + r() * 40, i, false);
    mesaBlock(w, x, x + w2, S3 + 4 + d2 - 4, S3 + 4 + d2 + 22, 46 + r() * 40, i + 2, false);
  }
  for (let z = S2 - 14, i = 0; z < S3 + 14; z += 22, i++) {
    const d1 = 6 + r() * 14, d2 = 6 + r() * 14, w1 = 24 + r() * 14, w2 = 24 + r() * 14;
    mesaBlock(w, S0 - 4 - d1 - 22, S0 - 4 - d1 + 4, z, z + w1, 48 + r() * 40, i + 1, false);
    mesaBlock(w, S1 + 4 + d2 - 4, S1 + 4 + d2 + 22, z, z + w2, 52 + r() * 40, i + 3, false);
  }
  // 먼 메사(충돌 없음)와 바깥 바닥
  for (const [x, z, sx, sz] of [[108, -330, 900, 520], [108, 550, 900, 620], [-330, 90, 600, 440], [550, 90, 640, 440]]) w.box(x, Y - 0.6, z, sx, 0.4, sz, 0xa8784a, { col: false, ao: false, mat: "std:dirt", tile: 30 });
  for (let i = 0; i < 18; i++) { const a = (i / 18) * 6.28, d = 420 + r() * 220, x = 108 + Math.cos(a) * d, z = 90 + Math.sin(a) * d, rr = 50 + r() * 70, h = 60 + r() * 90; w.cyl(x, Y - 1, z, rr, h, STRATA[i % 5], { rt: rr * 0.78, col: false, mat: "std:rock", tile: 30 }); }
  // 권양탑(수직갱 위): 네 다리 + 위 틀 + 도르래 둘(옆으로 비켜 — 수직갱 위는 비운다)
  for (const [x, z] of [[hx0 - 2, hz0 - 2], [hx1 + 2, hz0 - 2], [hx0 - 2, hz1 + 2], [hx1 + 2, hz1 + 2]]) beam(w, [x, Y, z], [x + Math.sign(cx - x) * 3, Y + 30, z + Math.sign(cz - z) * 3], 0.6, 0x6a4a2a, { mat: "std:wood" });
  for (const z of [hz0 + 1, hz1 - 1]) w.box(cx, Y + 30, z, hx1 - hx0 - 2, 1, 1, 0x6a4a2a, { col: false, mat: "std:wood" });
  for (const x of [hx0 + 1, hx1 - 1]) { w.box(x, Y + 30, cz, 1, 1, hz1 - hz0 - 2, 0x6a4a2a, { col: false, mat: "std:wood" }); w.cyl(x, Y + 33, cz, 3, 0.5, IRON, { rz: 90, col: false, mat: "metal" }); }
  shaftRim(w, SHAFT, 0x6a5a4a);
  // 광산 소품: 광석 통 탑, 광차 선로, 물탱크, 등불
  rails(w, [[18, 85], [18, 120], [40, 128], [90, 128]], { y: Y, tie: 0x4a3828, bed: 0x8a6a48 });
  for (let i = 0; i < 3; i++) oreCart(w, 18, Y, 104 + i * 3.4, 0);
  for (const [x, z] of [[24, 60], [60, 70], [22, 110], [60, 112], [90, 92], [150, 110], [180, 92], [180, 0], [150, -16], [80, -16], [30, 0]]) { w.cyl(x, Y, z, 0.18, 7, WOOD2, { col: false }); glow(w, x, Y + 7, z, 0.6, 0.6, 0.6, LAMP); w.pool(x, Y + 0.1, z, 7, LAMP, 0.3); }
  for (const [x, z] of [[60, 14], [180, 120]]) { for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) beam(w, [x + u * 2.2, Y, z + v * 2.2], [x + u * 1.6, Y + 9, z + v * 1.6], 0.3, WOOD2, { mat: "std:wood" }); w.cyl(x, Y + 9, z, 3, 4, 0x8a6a48, { mat: "std:wood" }); }
  for (let i = 0; i < 26; i++) { const x = r() * 214, z = -36 + r() * 252; if (onBlock(x, z, 4) || Math.hypot(x - SURF_FIN[0], z - SURF_FIN[1]) < 74 || Math.hypot(x - cx, z - cz) < 16 || Math.hypot(x - SURF_SP[0], z - SURF_SP[1]) < 12) continue; const s = 0.8 + r() * 1.6; w.blob(x, Y + s * 0.3, z, s, s * 0.6, s, 0xa86a42, { mat: "std:rock", col: false }); }
  // 수직갱 밑: 지상 출구 안내 (간판 · 벽 초록 띠 · 바닥 유도등)
  const sg = [["▲", cx - 2, 16, hz0 - 0.2, 16, 180], ["▲", hx0 - 0.2, 16, 80, 12, -90], ["▶", 3, 12, 85.5, 10, 0], ["◀", 41.5, 12, 14, 10, 90], ["▶", -81.5, 11, -21, 9, -90], ["◀", -23, 12, -73.5, 10, 180], ["▲", -81.5, 10, 70, 8, -90], ["◀", 41.5, 18, -42, 12, 90]];
  exitWay(w, SHAFT, HALL_F, sg, [[[3, 76], [18, 80], [30, 80]], [[36, 20], [32, 50], [32, 74]], [[-40, -6], [0, 40], [20, 72]]], { minY: HALL_F + 0.25, sky: 0xffd8a8 });
}

let api = null;   // indoorApi — DEF 를 만든 뒤 채운다 (맨 아래)
function build(w) {
  const saved = w.rand;
  w.rand = rng(DEF.seed);
  try {
    const cv = new Cave();
    layout(cv);
    cv.surf = SURF;
    cv.build(w, THEMES);
    api.heights(w, cv);
    w.water(WATER_Y, 0x1e3a3a);
    const r = w.rand;
    common(w, cv);
    camp(w, r); cavern(w, r); lake(w, r); hoist(w, r); hall(w, r); dig(w, r); powder(w, r); geode(w, r); yard(w, r); bunk(w, r);
    surface(w);
    lanes(w, LANES, { minY: WATER_Y + 0.25 });
    DEF._cave = cv;
  } finally { w.rand = saved; }
}

const DEF = {
  id: "canyon_r2",
  name: "붉은 협곡 폐광",
  desc: "협곡 메사 밑 옛 광산. 종유 동굴과 지하 호수, 수직갱 권양장, 광석 분쇄기가 선 선광장을 지나 적이 판 굴착 공동까지 — 선광장 끝 수직갱은 해 질 녘 협곡 분지로 이어진다",
  size: 220,
  bounds: [206, 206, 44],
  ceiling: 170,
  indoor: true,
  surface: { y: TOP, rect: SURF, inner: INNER, fin: SURF_FIN, gate: SURF_GATE, sp: SURF_SP, shaft: { x: (SHAFT[0] + SHAFT[1]) / 2, z: (SHAFT[2] + SHAFT[3]) / 2, y0: HALL_F, via: "선광장", door: [18, 80] }, siegeK: SURF_K },
  seed: 5207,
  region: { base: "canyon", ops: [6, 7] },
  land(x, z) { return api.land.call(this, x, z); },
  space(x, z) { return api.space.call(this, x, z); },
  hudHint(h, s) { return api.hudHint(h, s); },
  env: {
    noStars: true, noWind: true, noShadow: true, cloud: 0.25, cloudLit: 0xffb080, cloudDark: 0x6a4a5a,
    sky: { top: 0x1e2a50, horizon: 0xe07a4a, bottom: 0x3a2418 }, sunDir: [-0.62, 0.16, 0.5], sunColor: 0xff9a5a, sun: 1.3, sunDisc: 0.7,
    hemi: 1.3, hemiSky: 0xd8b8a0, hemiGround: 0x6a4a3a, fog: { color: 0x2c201a, near: 120, far: 540 }, envIntensity: 0.7,
    glow: 1.7, bloom: { strength: 0.4, radius: 0.5, threshold: 0.92 }, exposure: 1.15, horizonGlow: 0x8a3a20,
  },
  spawn: { pos: [-167, 0.4, 167], yaw: -90 },
  build,
  tracks: [],
  tracking: [],
  combat: { blue: [-167, 167], red: [110, -110], startOffset: 18, depots: [[-150, -19], [-38, 44], [34, 160], [166, 30]] },
  strike: { turrets: [[-150, -40], [-157, -160], [-21, -160], [166, 40], [34, 150]], core: [-38, 44] },
  supply: { depot: [-167, 167], camps: [[-150, -19], [-38, 44], [34, 160]] },
  convoy: { speed: 6.5, path: [[-170, 0, 120], [-170, 0, 40], [-120, 0, 70], [-80, 0, 70], [-40, 0, 50], [3, 0, 60], [3, 0, 118], [40, 0, 162], [90, 0, 163]] },
  boss: { pos: [-20, 22, 10] },
};
api = indoorApi(DEF, { SURF, INNER, SHAFT, onBlock });

export default DEF;
