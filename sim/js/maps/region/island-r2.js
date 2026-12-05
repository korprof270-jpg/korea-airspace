// 지역 맵: 화산섬 해식동굴 — 바다 동굴과 잠수함 기지 (돌파 작전 6~7단계, 실내·지하형 좁은 맵)
//  화산섬 해안 절벽 밑 용암 동굴·해식동굴을 적이 잠수함 기지로 바꿨다. 2m 격자 방 뼈대는 rkit r2Skeleton(city_r2 와 같은 자리 — 출발 남서 · 결전장 가운데 · 요새 북동 · 지상 출구 수직구)
//  · 남서: 해안 동굴 은신처(아군 출발)   · 서: 음파 탐지 동굴(현무암 기둥·용암 종유석, 바위 턱 위 음파 탐지기 둘)
//  · 북서: 잠수함 독(바닷물이 들어찬 동굴 — 떠 있는 잠수함·잔교, 어뢰 적재 크레인 셋)   · 북: 분기공 수직동(하늘이 보이는 분기공 셋, 권양기)
//  · 가운데: 해식 대동굴(조수 웅덩이·주상절리 벽, 결전장)   · 북동: 적 드론 조립 공동(요새 자리)   · 동: 어뢰 저장고 + 방폭문 갱도
//  · 남동: 발광 산호 동굴(푸른 산호·음파 교란기 셋)   · 남: 부두 궤도 갱도(어뢰 궤도차)   · 남서쪽 사이: 어부 피난굴
//  지상 출구(def.surface): 해식 대동굴 남동 끝 분기공으로 오르면 해 질 녘 숨은 만(바다 바위기둥에 둘러싸인 모래 만) — 작전 7 최종전 2단계
//  빛은 모두 고정(등불·발광 산호, 깜빡임 없음)
//  구역·장치: strikezones.js island_r2 · 비행로: strikelanes.js island_r2 (rkit R2.LANES)
import * as THREE from "../../../vendor/three.module.min.js";
import { Cave, TOP, solid } from "./city-r2-cave.js";
import { beam } from "../canyon-kit.js";
import { M } from "../canyon-kit.js";
import { palmKit, hut, boatParts } from "../island-kit.js";
import { glow, P, dim, mix, lanes, wallLights, ribs, exitWay, surfFloor, surfEdge, surfSolid, shaftRim, indoorApi, rails, wire, DEG, R2, r2Skeleton } from "./rkit.js";
import { rng } from "../../config.js";

export const WATER_Y = -1.5, HALL_F = 0;
const TH = { adit: 0, camp: 1, cavern: 2, chan: 3, hall: 4, yard: 5, crystal: 6, dig: 7, powder: 8, bunk: 9, hoist: 10, walk: 11 };
const THEMES = [
  { floor: [0x3e3a38, "std:rock", 6], wall: [0x4e4a48, "std:rock", 8], ceil: [0x3a3634, "shell:rock", 8], skirt: 0x2a2826 },          // 연결 동굴(현무암)
  { floor: [0x8a7a5a, "std:dirt", 4], wall: [0x5a5048, "std:rock", 6], ceil: [0x3e3832, "shell:rock", 6], skirt: 0x2f5a3e },          // 해안 동굴 은신처
  { floor: [0x4a4644, "std:rock", 10], wall: [0x55504c, "std:rock", 10], ceil: [0x3e3a38, "shell:rock", 12] },                          // 음파 탐지 동굴
  { floor: [0x2a3a3c, "std:rock", 6], wall: [0x4a5250, "std:rock", 6], ceil: [0x3a4040, "shell:rock", 8] },                             // 잠수함 독 물길
  { floor: [0x9a8a68, "std:dirt", 8], wall: [0x4a4644, "std:rock", 8], ceil: [0x36322f, "shell:rock", 10], skirt: 0x3a3634 },          // 해식 대동굴
  { floor: [0x5a5a58, "std:concrete", 6], wall: [0x4e4a48, "std:rock", 6], ceil: [0x3e3a38, "shell:rock", 8], skirt: 0xc8a02a },       // 부두 궤도 갱도
  { floor: [0x2a3a48, "std:rock", 6], wall: [0x2a3a4e, "std:rock", 6], ceil: [0x1e2a3a, "shell:rock", 8] },                             // 발광 산호 동굴
  { floor: [0x4a4440, "std:concrete", 8], wall: [0x4e4846, "std:rock", 8], ceil: [0x3e3836, "shell:rock", 9], skirt: 0x8a2a1a },       // 적 드론 조립 공동
  { floor: [0x5c5a54, "std:concrete", 4], wall: [0x6a6458, "std:concrete", 6], ceil: [0x4a4842, "shell:concrete", 8], skirt: 0x8a2a1a }, // 어뢰 저장고
  { floor: [0x7a6a50, "std:wood", 2], wall: [0x5a5048, "std:rock", 6], ceil: [0x3e3832, "shell:rock", 6], skirt: 0x4a3a2a },          // 어부 피난굴
  { floor: [0x4a4644, "std:rock", 6], wall: [0x55504c, "std:rock", 8], ceil: [0x4a4644, "shell:rock", 8] },                             // 분기공 수직동
  { floor: [0x7a6a50, "std:wood", 2], wall: [0x4a5250, "std:rock", 6], ceil: [0x3a4040, "shell:rock", 8] },                             // 독 잔교
];
export const { SURF, INNER, SHAFT, FIN: SURF_FIN, GATE: SURF_GATE, SP: SURF_SP, K: SURF_K } = R2;
const BLOCKS = R2.BLOCKS;
const onBlock = (x, z, m = 0) => BLOCKS.some((b) => x >= b[0] - m && x <= b[1] + m && z >= b[2] - m && z <= b[3] + m);
export const LANES = R2.LANES, TRACK = R2.TRACK;

const LAMP = 0xffc070, SEAGLOW = 0x4af0d0, CORAL = 0x3ad0ff, ENEMY = 0x6a2a24, EGLOW = 0xff4a2a, BASALT = 0x3e3c3c, BASALT2 = 0x55524e, WOOD = 0x7a5a3a, WOOD2 = 0x5a3e26, STEEL = 0x5a6068, YEL = 0xf3c22c;
const laneD = (x, z) => { let d = 1e9; for (const L of LANES) for (let i = 1; i < L.pts.length; i++) { const [ax, az] = L.pts[i - 1], [bx, bz] = L.pts[i], dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)); d = Math.min(d, Math.hypot(x - ax - dx * t, z - az - dz * t)); } return d; };
const mark = (w, x, y, z, s = 1.4) => { w.box(x, y, z, s, 0.8, s, ENEMY, { mat: "paint" }); glow(w, x, y + 0.85, z, 0.3, 0.3, 0.3, EGLOW); };
const place = (w, parts, x, y, z, ry = 0) => { const base = M(x, y, z, 1, 1, 1, 0, ry * DEG, 0); for (const [g, m, c] of parts) w.mesh(g, m ? base.clone().multiply(m) : base, c, "paint"); };
// 매단 등불 + 바닥 빛 웅덩이
function lamp(w, x, y, z, fy, c = LAMP) { w.pipe(x, y + 1.6, z, x, y + 0.4, z, 0.03, 0x1a1a1a, { col: false }); w.box(x, y, z, 0.5, 0.45, 0.5, 0x2a2420, { col: false }); glow(w, x, y + 0.05, z, 0.34, 0.34, 0.34, c); w.pool(x, fy + 0.04, z, 6, c, 0.32); }
// 주상절리 기둥 다발(벽가): 육각 기둥 높이 제각각
function columns(w, x0, x1, z, f, hMax, n) { const r = w.rand; for (let i = 0; i < n; i++) { const x = x0 + (x1 - x0) * (i + 0.5) / n, h = hMax * (0.5 + r() * 0.5); w.cyl(x, f, z + (r() - 0.5) * 1.6, 1.3, h, i % 2 ? BASALT : BASALT2, { mat: "std:rock", tile: 3 }); } }
// 용암 종유석(천장에서 내려온 가는 원뿔 — 짧아 충돌 없음)
function drips(w, x0, x1, z0, z1, ceil, n) { const r = w.rand; for (let i = 0; i < n; i++) { const x = x0 + r() * (x1 - x0), z = z0 + r() * (z1 - z0), h = 1.5 + r() * 3; if (laneD(x, z) < 10) continue; w.mesh(CONE_DOWN, M(x, ceil - h, z, 0.5 + r() * 0.5, h, 0.5 + r() * 0.5), r() < 0.5 ? 0x4a3a34 : 0x5a4a40, "std:rock"); } }
const CONE_DOWN = (() => { const g = new THREE.ConeGeometry(1, 1, 6); g.rotateX(Math.PI); g.translate(0, 0.5, 0); g.computeVertexNormals(); return g; })();

function common(w, cv) {
  const C = [];
  C[TH.adit] = [LAMP]; C[TH.camp] = [LAMP, 0x5ab0ff]; C[TH.cavern] = [SEAGLOW]; C[TH.chan] = [0xffb050]; C[TH.walk] = [0xffb050]; C[TH.hall] = [LAMP, SEAGLOW];
  C[TH.yard] = [0xe8f0ff]; C[TH.crystal] = [CORAL, SEAGLOW]; C[TH.dig] = [EGLOW, 0xffb050]; C[TH.powder] = [0xffe0a0, 0xff6a3a]; C[TH.bunk] = [LAMP]; C[TH.hoist] = [LAMP];
  wallLights(w, cv, C, WATER_Y, { step: 16, housing: 0x2a2826 });
  ribs(w, cv, () => ({ col: BASALT2, mat: "std:rock", step: 14, t: 1.4, beam: 1.2, lightCol: LAMP }));
}

// ── 해안 동굴 은신처(출발): 모래 바닥, 아군 보급 상자, 고무보트, 통신 장비 ──
function camp(w) {
  w.box(-186, 0, 186, 8, 1, 4, 0x3a4a5a, { mat: "metal" }); glow(w, -186, 1.02, 186, 7.4, 0.04, 3.4, dim(0x5ab0ff, 0.6));
  for (let i = 0; i < 4; i++) { w.box(-203, 0, 138 + i * 5, 2.2, 2.4, 3, 0x3a4a5a, { mat: "metal" }); glow(w, -201.85, 1.6, 138 + i * 5, 0.05, 0.6, 2, dim(i % 2 ? 0x7aff7a : 0x5ab0ff, 0.8)); }
  for (const [x, z] of [[-140, 132], [-134, 132], [-137, 135], [-200, 200], [-196, 200]]) w.box(x, 0, z, 2.4, 1.6, 1.6, 0x4a5631, { mat: "std:panel", tile: 1 });
  for (const [x, z, ry] of [[-150, 196, 80], [-162, 200, 100]]) { w.box(x, 0, z, 2.6, 0.9, 6, 0x2a2a2a, { ry, mat: "paint" }); }
  for (const [x, z] of [[-196, 140], [-140, 140], [-196, 194], [-140, 194]]) w.cyl(x, 0, z, 1.6, 22, BASALT2, { mat: "std:rock", tile: 3 });
  for (const [x, z] of [[-180, 150], [-150, 150], [-180, 184], [-150, 184]]) lamp(w, x, 14, z, 0);
  drips(w, -204, -130, 130, 204, 22, 26);
}

// ── 음파 탐지 동굴: 현무암 기둥 숲, 바위 턱(높이 12) 위 음파 탐지기 둘(사수 장치) ──
export const RIGS = [[-136, 6], [-136, -44]];
function cavern(w) {
  const r = w.rand;
  for (const [x, z] of RIGS) {
    w.cyl(x, 0, z, 4.2, 12, BASALT, { rt: 3.4, mat: "std:rock", tile: 3 });
    w.box(x, 12, z, 2.4, 1.4, 1.4, 0x3a4a5a, { mat: "metal" }); w.cyl(x, 13.4, z, 0.2, 0.6, STEEL, { col: false });
    mark(w, x, 14, z); glow(w, x, 12.7, z + 0.75, 2, 0.6, 0.05, dim(SEAGLOW, 0.8));
  }
  // 현무암 기둥(굵은 육각 기둥이 바닥~천장)
  for (const [x, z, rr] of [[-190, -60, 2.8], [-186, -20, 3.2], [-190, 18, 2.6], [-112, -62, 2.4], [-110, 22, 2.8], [-160, -64, 2.2]]) if (laneD(x, z) > 12) w.cyl(x, 0, z, rr, 40, x % 2 ? BASALT : BASALT2, { mat: "std:rock", tile: 4 });
  // 조수 웅덩이(바닥 빛 + 낮은 바위 테)
  for (const [x, z] of [[-170, -30], [-118, -18]]) { if (laneD(x, z) < 10) continue; glow(w, x, 0.05, z, 8, 0.04, 6, dim(SEAGLOW, 0.4)); for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283; w.blob(x + Math.cos(a) * 5, 0.3, z + Math.sin(a) * 4, 1.4, 0.7, 1.2, BASALT2, { mat: "std:rock" }); } }
  for (let i = 0; i < 12; i++) { const x = -200 + r() * 96, z = -66 + r() * 92; if (laneD(x, z) < 10 || RIGS.some(([a, b]) => Math.hypot(x - a, z - b) < 8)) continue; const s = 1 + r() * 1.6; w.blob(x, s * 0.3, z, s * 1.4, s * 0.8, s * 1.2, BASALT2, { mat: "std:rock" }); }
  for (const [x, z] of [[-170, 0], [-120, -40], [-170, -50]]) lamp(w, x, 26, z, 0, SEAGLOW);
  drips(w, -204, -104, -68, 28, 36, 40);
}

// ── 잠수함 독: 바닷물 물길(바닥 -3.6, 수면 -1.5), 나무 잔교(보도), 떠 있는 잠수함 둘, 어뢰 적재 크레인 셋(연쇄 장치) ──
export const CRANES = [[-176, -203], [-111, -195], [-200, -160]];
function dock(w) {
  // 큰 잠수함(북동 물길): 선체 캡슐 + 함교 + 잠망경
  { const z = -181, y = -1.4; w.pipe(-150, y, z, -120, y, z, 3.2, 0x2a2e34, { mat: "metal" }); w.box(-140, y + 2, z, 6, 4.6, 2.6, 0x2a2e34, { mat: "metal" }); w.box(-140, y + 6.6, z, 3.4, 0.4, 2, 0x22262c, { mat: "metal" }); w.cyl(-139, y + 6.6, z, 0.18, 2.6, 0x22262c, { col: false }); P(w, -128, y + 2.2, z - 3.05, 8, 0.5, 0.1, 0xf2f0ea); }
  // 작은 잠항정(남서 물길)
  { const z = -138, y = -1.3; w.pipe(-192, y, z, -172, y, z, 2.2, 0x3a3e44, { mat: "metal" }); w.box(-184, y + 1.4, z, 3.6, 2.6, 1.8, 0x3a3e44, { mat: "metal" }); }
  // 크레인: 기둥 + 팔 + 매단 어뢰 + 적 표식
  for (const [x, z] of CRANES) {
    w.box(x, 0, z, 3.4, 3.4, 3.4, 0x4a4e56, { mat: "metal" }); mark(w, x, 3.4, z);
    w.box(x + 3.4, 0, z, 1.6, 1, 1.6, 0x4a4e56, { mat: "metal" }); beam(w, [x + 3.4, 1, z], [x + 3.4, 12, z], 0.8, YEL, { mat: "paint" }); beam(w, [x + 3.4, 12, z], [x + 11, 12.6, z], 0.6, YEL, { mat: "paint" });
    wire(w, [x + 10.6, 12.4, z], [x + 10.6, 6.4, z], 0.05); w.pipe(x + 8.6, 6, z, x + 12.6, 6, z, 0.35, 0x6a7058, { col: false });
  }
  // 잔교 난간 · 계류 기둥 · 부표
  for (const b of [[-206, -108, -206, -200], [-206, -108, -162, -158], [-160, -156, -206, -114]]) { const cx = (b[0] + b[1]) / 2, cz = (b[2] + b[3]) / 2, sx = b[1] - b[0], sz = b[3] - b[2], along = sx > sz; for (const s of [-1, 1]) w.box(along ? cx : cx + s * (sx / 2 - 0.1), 0, along ? cz + s * (sz / 2 - 0.1) : cz, along ? sx : 0.1, 1.1, along ? 0.1 : sz, WOOD2, { col: false, mat: "std:wood" }); }
  for (let x = -200; x < -110; x += 12) for (const z of [-157, -163]) w.cyl(x, -3.6, z, 0.4, 5, WOOD2, { mat: "std" });
  for (const [x, z] of [[-130, -130], [-176, -184]]) { w.cyl(x, -2, z, 1, 2, 0xe0392b, { mat: "paint" }); }
  for (const z of [-185, -138]) for (const x of [-190, -140, -116]) lamp(w, x, 18, z, WATER_Y, 0xffb050);
  drips(w, -204, -110, -204, -116, 28, 30);
}

// ── 분기공 수직동: 하늘로 뚫린 분기공 셋, 권양기 셋(붕괴 장치 바로 뒤), 바위 턱 ──
function blowholes(w) {
  for (const [x0, x1, z0, z1] of [[-48, -32, -200, -184], [-14, 2, -200, -184], [-30, -14, -152, -136]]) {
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    w.shaft(cx, 79, cz, 1, 6.5, 79, 0xffd8b0, 0.12); w.pool(cx, 0.04, cz, 9, 0xffd8b0, 0.4);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283; w.blob(cx + Math.cos(a) * 7, 0.4, cz + Math.sin(a) * 7, 1.6, 0.8, 1.4, BASALT2, { mat: "std:rock" }); }
  }
  for (const x of [-42, -18, 6]) {
    w.pipe(x - 3.6, 4.6, -197, x + 3.6, 4.6, -197, 3.6, 0x4a4e56, { mat: "metal", col: false }); w.col.addBox(new THREE.Vector3(x, 4.6, -197), new THREE.Vector3(3.6, 3.2, 3.2));
    for (const s of [-1, 1]) w.box(x + s * 4.2, 0, -197, 0.9, 6, 4, BASALT2, { mat: "std:rock" });
    w.box(x, 0, -203, 5, 3, 4, 0x3a4048, { mat: "metal" }); glow(w, x, 3.05, -203, 1.2, 0.08, 0.4, 0xffb050);
    wire(w, [x, 8.2, -197], [x, 40, -194], 0.1);
  }
}

// ── 해식 대동굴(결전장): 모래 바닥·조수 웅덩이, 주상절리 벽, 서쪽 바위 회랑의 조수 수문 제어실 둘(사수 장치), 난파선 잔해 ──
function hall(w) {
  const F = HALL_F, r = w.rand;
  for (const [z0, z1] of [[-66, -34], [-8, 56]]) w.box(-76, F + 8, (z0 + z1) / 2, 8, 0.7, z1 - z0, WOOD, { mat: "std:wood", tile: 2 });
  for (const z of [-60, -40, -2, 20, 44]) w.cyl(-73, F, z, 0.5, 8, WOOD2, { mat: "std" });
  for (const z of [-50, 20]) { w.box(-77, F + 8.7, z, 5, 4, 7, 0x5a5048, { mat: "std:wood", tile: 2 }); P(w, -74.45, F + 10.2, z, 0.1, 1.6, 5, 0x3a5a7a); mark(w, -77, F + 12.7, z, 2); lamp(w, -74, F + 14, z + 4, F + 8.7); }
  columns(w, -78, 36, -70, F, 34, 24); columns(w, -78, 36, 82, F, 30, 24);
  // 난파 어선(모래에 반쯤 묻힘) · 조수 웅덩이
  w.box(-40, F - 0.4, 64, 6, 3, 18, 0x6a4a30, { ry: 20, mat: "std:wood", tile: 2 }); w.box(-41, F + 2.6, 62, 0.4, 8, 0.4, 0x4a3a28, { ry: 20, col: false }); w.box(-37, F + 1, 70, 5, 0.3, 4, 0x6a4a30, { ry: 35, col: false });
  for (const [x, z] of [[10, -40], [-20, 10], [22, 40]]) { if (laneD(x, z) < 8) continue; glow(w, x, F + 0.05, z, 10, 0.04, 7, dim(SEAGLOW, 0.35)); }
  for (let i = 0; i < 18; i++) { const x = -70 + r() * 104, z = -64 + r() * 140; if (laneD(x, z) < 12) continue; const s = 1 + r() * 2; w.blob(x, F + s * 0.3, z, s * 1.4, s * 0.8, s * 1.2, BASALT2, { mat: "std:rock" }); }
  for (const [x, z] of [[-40, -40], [0, -10], [-40, 30], [20, 60], [10, 20]]) lamp(w, x, 30, z, F, x < 0 ? LAMP : SEAGLOW);
  drips(w, -76, 36, -68, 80, 40, 60);
}

// ── 적 드론 조립 공동(요새 자리): 조립대 줄, 매단 드론 골격, 투광 기둥 ──
function dig(w) {
  for (const x of [24, 60]) for (const z of [-60, -24]) w.box(x, 0, z, 1.2, 40, 1.2, 0x5a3a2a, { mat: "metal" });
  for (const [x0, x1, z] of [[50, 194, -198], [50, 120, -46]]) { w.box((x0 + x1) / 2, 0, z, x1 - x0, 1.2, 4, 0x3a3e44, { mat: "metal" }); for (let x = x0 + 6; x < x1; x += 12) { w.box(x, 1.2, z, 3, 0.8, 3, 0x6a3a34, { mat: "paint" }); for (const s of [-1, 1]) w.box(x + s * 2.2, 1.6, z, 1.6, 0.12, 1.6, 0x2a2a2a, { col: false }); } }
  for (let z = -186; z < -56; z += 18) { w.box(198, 0, z, 6, 8, 10, 0x4a4e56, { mat: "metal" }); glow(w, 194.9, 5, z, 0.1, 1.2, 8, dim(EGLOW, 0.6)); }
  for (const [x, z] of [[44, -200], [200, -200], [200, -44], [44, -44]]) { w.box(x, 0, z, 1, 30, 1, 0x3a3a3a, { mat: "metal" }); glow(w, x, 30, z, 2, 0.6, 2, 0xffb050); w.pool(x, 0.05, z, 16, 0xffb050, 0.3); }
  drips(w, 30, 200, -200, -40, 46, 40);
}

// ── 어뢰 저장고 + 방폭문 갱도(문 틀만 — 문짝은 임무가 내린다) ──
function torpedo(w) {
  for (const x of [118, 90, 62]) { for (const z of [0.6, 27.4]) w.box(x, 0, z, 2, 20, 1.2, 0x5a5650, { mat: "std:concrete" }); glow(w, x, 19.4, 14, 2.1, 0.2, 26, dim(0xff7a1a, 0.5)); }
  for (let i = 0; i < 10; i++) { const z = -16 + i * 9; w.box(198, 0, z, 6, 1, 4, YEL, { mat: "paint" }); for (let k = 0; k < 2; k++) w.pipe(195.2, 1.5 + k * 1.2, z - 0.8 + k * 1.6, 200.8, 1.5 + k * 1.2, z - 0.8 + k * 1.6, 0.55, 0x5a6458, { col: false }); }
  for (let z = -18; z < 82; z += 10) P(w, 186, 0.02, z, 0.8, 0.04, 5, (z / 10) % 2 ? YEL : 0x2c3038);
  for (const [x, z] of [[150, 40], [150, 70]]) lamp(w, x, 22, z, 0, 0xffe0a0);
}

// ── 발광 산호 동굴: 푸른 산호 무리(충돌 있는 덩어리), 음파 교란기 셋(파괴 장치), 천장 틈 빛 ──
export const JAMMERS = [[124, 190], [200, 130], [190, 200]];
function coral(w) {
  const r = w.rand;
  for (let i = 0; i < 26; i++) {
    const x = 124 + r() * 80, z = 118 + r() * 86;
    if (laneD(x, z) < 11 || JAMMERS.some(([a, b]) => Math.hypot(x - a, z - b) < 8)) continue;
    const s = 1.2 + r() * 2, c = r() < 0.5 ? CORAL : r() < 0.5 ? SEAGLOW : 0xc06aff;
    w.blob(x, s * 0.4, z, s, s * 0.9, s, mix(c, 0x1a2a3a, 0.55), { mat: "std:rock" });
    for (let k = 0; k < 3; k++) { const a = r() * 6.283, h = s * (1 + r()); w.cyl(x + Math.cos(a) * s * 0.5, s * 0.6, z + Math.sin(a) * s * 0.5, 0.25, h, dim(c, 0.9), { rt: 0.08, mat: "glow", col: false }); }
  }
  for (const [x, z] of JAMMERS) { w.box(x, 0, z, 3, 6, 3, 0x2a2e36, { mat: "metal" }); mark(w, x, 6, z, 1.6); glow(w, x + 1.55, 3, z, 0.05, 4, 2, dim(EGLOW, 0.5)); }
  w.shaft(162, 49, 160, 1, 6, 49, 0xbfd8ff, 0.1); w.pool(162, 0.05, 160, 10, 0xbfd8ff, 0.35);
  drips(w, 124, 204, 118, 204, 24, 30);
}

// ── 부두 궤도 갱도: 어뢰 궤도차 선로, 정비대 위 소형 잠항정, 크레인 ──
function yard(w) {
  for (let i = 1; i < TRACK.length; i++) rails(w, [TRACK[i - 1], TRACK[i]], { y: 0, tie: 0x3a3e44, bed: 0x4a4e54 });
  for (const [x, z] of [[-20, 130], [30, 128], [80, 130], [-10, 196], [50, 196], [96, 196]]) { w.box(x, 0, z, 12, 1.4, 4, YEL, { mat: "paint" }); w.pipe(x - 5, 3.2, z, x + 5, 3.2, z, 1.8, (x % 20) ? 0x3a3e44 : 0x4a4e56, { mat: "metal" }); w.box(x, 4.6, z, 2, 1.6, 1.2, 0x3a3e44, { mat: "metal" }); }
  w.box(40, 24, 163, 1.6, 1.6, 86, YEL, { mat: "paint" }); for (const z of [121, 205]) w.box(40, 0, z, 1.4, 24, 1.4, YEL, { mat: "paint" });
  for (let x = -40; x < 112; x += 24) for (const z of [145, 181]) lamp(w, x, 22, z, 0, 0xe8f0ff);
}

// ── 어부 피난굴: 그물 더미, 해먹, 나무 상자, 잠입조 폭약 자리 ──
function bunk(w) {
  for (let i = 0; i < 6; i++) { const x = -146 + i * 7; w.cyl(x - 2.6, 0, 104, 0.15, 3, WOOD2, { col: false }); w.cyl(x + 2.6, 0, 104, 0.15, 3, WOOD2, { col: false }); P(w, x, 1.8, 104, 5, 0.3, 1.4, 0x8a6a4a); }
  for (const x of [-140, -126]) w.box(x, 0, 88, 8, 0.9, 2, WOOD, { mat: "std:wood" });
  for (let i = 0; i < 5; i++) w.blob(-100 + (i % 2) * 4, 0.6, 60 + i * 5, 2, 0.9, 1.6, 0x5a6a4a, { mat: "std" });
  w.box(-104, 0, 50, 2, 1, 2, 0x5a5a5a, { mat: "metal" });
  for (const [x, z] of [[-140, 93.5], [-118, 93.5], [-104, 50]]) mark(w, x, z === 50 ? 1 : 0, z, 1.2);
  for (const [x, z] of [[-130, 96], [-112, 60], [-140, 50]]) lamp(w, x, 12, z, 0);
}

// ── 지상 출구: 해 질 녘 숨은 만 — 모래 바닥, 바다 바위기둥(덩어리 자리), 어부 오두막(작은 자리), 둘레를 두른 바위기둥 벽 ──
function stack(w, x0, x1, z0, z1, h, i) {
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, sx = x1 - x0, sz = z1 - z0, d = 0.7 * (sx + sz) / 2, r = w.rand;
  // 주상절리 바위기둥: 정사각 + 45° 상자(둘 다 충돌), 위에 풀 덮개와 야자 한 그루
  w.box(cx, TOP - 2, cz, sx, h + 2, sz, i % 2 ? 0x5a5652 : 0x6a645c, { mat: "std:rock", tile: 6, ao: false });
  w.box(cx, TOP - 2, cz, d, h + 1.7, d, i % 2 ? 0x6a645c : 0x5a5652, { ry: 45, mat: "std:rock", tile: 6, ao: false });
  for (const [u, v] of [[-0.5, -0.5], [0.5, 0.5], [-0.5, 0.5], [0.5, -0.5]]) if (r() < 0.6) w.blob(cx + u * sx * 1.05, TOP + 0.8, cz + v * sz * 1.05, 2.4, 1.6, 2.2, 0x4a4844, { mat: "std:rock", col: false });
  w.box(cx, TOP + h, cz, sx * 0.9, 0.8, sz * 0.9, 0x5a8a3a, { mat: "std:grass", col: false });
  for (let k = 0; k < 3; k++) { const y = TOP + h * (0.25 + k * 0.25); P(w, cx, y, cz + sz / 2 + 0.05, sx * 0.9, 0.3, 0.1, 0x2a2826); }
  void r;
}
function fishHut(w, x0, x1, z0, z1, h, i) {
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, sx = x1 - x0, sz = z1 - z0;
  w.box(cx, TOP, cz, sx, h * 0.7, sz, i % 2 ? 0xd9b878 : 0xc8a868, { mat: "std:wood", tile: 2, col: false, ao: false });
  surfSolid(w, x0, x1, z0, z1, -2, h * 0.7);
  w.box(cx, TOP + h * 0.7, cz, sx + 1.6, h * 0.3, sz + 1.6, 0xb8964a, { mat: "std", col: false }); surfSolid(w, x0 - 0.8, x1 + 0.8, z0 - 0.8, z1 + 0.8, h * 0.7, h);
  for (let k = 0; k < Math.floor(sz / 6); k++) glow(w, x1 + 0.06, TOP + h * 0.4, z0 + 3 + k * 6, 0.1, 1.2, 1.6, dim(LAMP, 0.6));
}
function surface(w) {
  const r = w.rand, Y = TOP, [hx0, hx1, hz0, hz1] = SHAFT, cx = (hx0 + hx1) / 2, cz = (hz0 + hz1) / 2, [S0, S1, S2, S3] = SURF;
  surfFloor(w, SURF, SHAFT, 0xd8c89a, "std:dirt", 8);
  surfEdge(w, SURF);
  BLOCKS.forEach(([x0, x1, z0, z1, h], i) => (i >= 19 ? fishHut(w, x0, x1, z0, z1, Math.min(h, 10), i) : stack(w, x0, x1, z0, z1, h, i)));
  // 둘레: 엇갈린 바다 바위기둥(충돌 없음 — 보이지 않는 벽을 가린다)
  const pillar = (x, z, rr, h, i) => { w.cyl(x, Y - 3, z, rr, h, i % 2 ? 0x5a5652 : 0x6a645c, { rt: rr * 0.8, col: false, mat: "std:rock", tile: 10 }); w.cyl(x, Y - 3 + h, z, rr * 0.82, 1.2, 0x5a8a3a, { col: false, mat: "std:grass" }); };
  for (let x = S0 - 20, i = 0; x < S1 + 20; x += 18, i++) { pillar(x, S2 - 16 - r() * 18, 14 + r() * 8, 22 + r() * 34, i); pillar(x + 9, S3 + 16 + r() * 18, 14 + r() * 8, 20 + r() * 30, i + 1); }
  for (let z = S2 - 20, i = 0; z < S3 + 20; z += 18, i++) { pillar(S0 - 16 - r() * 18, z, 14 + r() * 8, 22 + r() * 34, i); pillar(S1 + 16 + r() * 18, z + 9, 14 + r() * 8, 26 + r() * 34, i + 1); }
  // 바깥 바다(바위기둥 너머로 보이는 수면 — 충돌 없음)와 먼 섬
  for (const [x, z, sx, sz] of [[108, -330, 1200, 560], [108, 560, 1200, 640], [-330, 90, 600, 460], [560, 90, 660, 460]]) w.box(x, Y - 1.2, z, sx, 0.4, sz, 0x1a6a86, { col: false, ao: false, mat: "std" });
  for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.28, d = 460 + r() * 260, x = 108 + Math.cos(a) * d, z = 90 + Math.sin(a) * d, rr = 40 + r() * 80, h = 30 + r() * 80; w.cyl(x, Y - 2, z, rr, h, mix(0x3a5a3a, 0x4a4a44, r()), { rt: rr * 0.4, col: false, mat: "std:rock", tile: 30 }); }
  // 만 안: 얕은 물웅덩이(모래 위 — 걸어 다닌다), 야자, 끌어 올린 배, 그물 말리는 대, 등불 기둥
  for (const [x, z, sx, sz] of [[120, 198, 70, 24], [10, 40, 12, 44], [200, 60, 20, 40]]) { glow(w, x, Y + 0.04, z, sx, 0.04, sz, 0x2a8aa0, { mat: "std" }); glow(w, x, Y + 0.03, z, sx + 3, 0.03, sz + 3, 0xe8dcb0, { mat: "std" }); }
  const palm = palmKit(w);
  const freeAt = (x, z, m) => !onBlock(x, z, m) && Math.hypot(x - SURF_FIN[0], z - SURF_FIN[1]) > 74 && Math.hypot(x - cx, z - cz) > 16 && Math.hypot(x - SURF_SP[0], z - SURF_SP[1]) > 12 && x > S0 + 4 && x < S1 - 4 && z > S2 + 4 && z < S3 - 4;
  const oldH = w.h; w.h = () => Y;   // 지상 사각형 위 소품은 광장 높이에 (palmKit · boat 는 w.h 를 쓴다)
  try {
    for (let i = 0; i < 110; i++) { const x = S0 + r() * (S1 - S0), z = S2 + r() * (S3 - S2); if (!freeAt(x, z, 4)) continue; palm(x, z, 7 + r() * 6); }
    for (const [x, z, ry, c] of [[30, 200, 20, 0x2a9d8f], [70, 206, 160, 0xd9772f], [190, 40, 90, 0x3a7bd0]]) if (freeAt(x, z, 4)) { place(w, boatParts("fish", c), x, Y + 0.7, z, ry); surfSolid(w, x - 2.6, x + 2.6, z - 2.6, z + 2.6, -1, 2.6); }
  } finally { w.h = oldH; }
  for (const [x, z] of [[24, 60], [60, 70], [22, 110], [60, 112], [90, 92], [150, 110], [180, 92], [180, 0], [150, -16], [80, -16], [30, 0]]) { w.cyl(x, Y, z, 0.18, 7, WOOD2, { col: false }); glow(w, x, Y + 7, z, 0.6, 0.6, 0.6, LAMP); w.pool(x, Y + 0.1, z, 7, LAMP, 0.3); }
  for (let i = 0; i < 30; i++) { const x = r() * 214, z = -36 + r() * 252; if (!freeAt(x, z, 4)) continue; const s = 0.7 + r() * 1.4; w.blob(x, Y + s * 0.3, z, s, s * 0.6, s, BASALT2, { mat: "std:rock", col: false }); }
  // 분기공 꼭대기: 바위 테두리(옆으로 비켜) + 난간
  for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.283, x = cx + Math.cos(a) * 15, z = cz + Math.sin(a) * 15; if (onBlock(x, z, 1)) continue; w.blob(x, Y + 0.6, z, 2.2, 1.2, 2, BASALT2, { mat: "std:rock", col: false }); }
  shaftRim(w, SHAFT, 0x4a4644);
  exitWay(w, SHAFT, HALL_F, R2.SIGNS, R2.FLOOR, { minY: HALL_F + 0.25, sky: 0xffd8b0 });
  void hut; void solid; void beam;
}

let api = null;
function build(w) {
  const saved = w.rand;
  w.rand = rng(DEF.seed);
  try {
    const cv = new Cave();
    r2Skeleton(cv, TH, HALL_F);
    cv.surf = SURF;
    cv.build(w, THEMES);
    api.heights(w, cv);
    w.water(WATER_Y, 0x0e5a6a);
    common(w, cv);
    camp(w); cavern(w); dock(w); blowholes(w); hall(w); dig(w); torpedo(w); coral(w); yard(w); bunk(w);
    surface(w);
    lanes(w, LANES, { minY: WATER_Y + 0.25 });
    DEF._cave = cv;
  } finally { w.rand = saved; }
}

const DEF = {
  id: "island_r2",
  real: "indoor",   // 반실사 그래픽('높음' 품질만 · realfx.js BIOME · maps/real-kit.js) — 보통·낮음은 예전 그대로
  name: "화산섬 해식동굴",
  desc: "화산섬 절벽 밑 해식동굴을 적이 잠수함 기지로 바꿨다. 음파 탐지 동굴과 잠수함 독, 분기공 수직동, 해식 대동굴을 지나 적 드론 조립 공동까지 — 대동굴 끝 분기공은 해 질 녘 숨은 만으로 이어진다",
  size: 220,
  bounds: [206, 206, 44],
  ceiling: 170,
  indoor: true,
  surface: { y: TOP, rect: SURF, inner: INNER, fin: SURF_FIN, gate: SURF_GATE, sp: SURF_SP, shaft: { x: (SHAFT[0] + SHAFT[1]) / 2, z: (SHAFT[2] + SHAFT[3]) / 2, y0: HALL_F, via: "해식 대동굴", door: [18, 80] }, siegeK: SURF_K },
  seed: 7207,
  region: { base: "island", ops: [6, 7] },
  land(x, z) { return api.land.call(this, x, z); },
  space(x, z) { return api.space.call(this, x, z); },
  hudHint(h, s) { return api.hudHint(h, s); },
  env: {
    noStars: true, noWind: true, noShadow: true, cloud: 0.35, cloudLit: 0xffc090, cloudDark: 0x5a5a7a,
    sky: { top: 0x1e3a6a, horizon: 0xf09a5a, bottom: 0x1a4a5a }, sunDir: [-0.6, 0.14, 0.5], sunColor: 0xffa060, sun: 1.3, sunDisc: 0.7,
    hemi: 1.3, hemiSky: 0xb8d0e0, hemiGround: 0x4a5a5a, fog: { color: 0x14262c, near: 120, far: 540 }, envIntensity: 0.7,
    glow: 1.8, bloom: { strength: 0.42, radius: 0.5, threshold: 0.9 }, exposure: 1.15, horizonGlow: 0x8a4a2a,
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
