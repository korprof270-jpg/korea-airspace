// 지역 맵: 비행기지 지하 — 지하 격납고·벙커 단지 (돌파 작전 6~7단계, 실내·지하형 좁은 맵)
//  활주로 밑 산을 파서 만든 적 공군기지 지하 단지. 2m 격자 방 뼈대는 rkit r2Skeleton(city_r2 와 같은 자리 — 출발 남서 · 결전장 가운데 · 요새 북동 · 지상 출구 수직구)
//  · 남서: 아군 침투 지휘소(출발)   · 서: 지하 격납고 A(줄지은 전투기·항공기 승강판·승강기 제어반 둘)   · 북서: 침수 연료 저장고(물에 잠긴 탱크·연료 펌프 셋)
//  · 북: 항공기 승강 수직구(하늘로 뚫린 수직구 셋·권양 모터)   · 가운데: 중앙 격납고(천장 크레인·대형 폭격기, 결전장)   · 북동: 적 드론 조립 공동(요새 자리)
//  · 동: 지하 탄약고 + 방폭문 갱도   · 남동: 통신 지휘실(서버 랙·상황판)   · 남: 지하 정비창(정비대 위 기체·탄약 궤도차)   · 남서쪽 사이: 조종사 숙소
//  지상 출구(def.surface): 중앙 격납고 남동 끝 비상 수직구로 오르면 밤의 계류장 — 작전 7 최종전 2단계(요새 공성·최종 보스)
//  빛은 모두 고정(형광등·나트륨등, 깜빡임 없음)
//  구역·장치: strikezones.js airbase_r2 · 비행로: strikelanes.js airbase_r2 (rkit R2.LANES)
import * as THREE from "../../../vendor/three.module.min.js";
import { Cave, TOP } from "./city-r2-cave.js";
import { beam } from "../canyon-kit.js";
import { gableRoof, YEL, RED, GREY, GREY2, DARK, OLIVE, OLIVE2, SILVER, CONC, ASPH } from "../airbase-kit.js";
import { fighter, transport, uav, tug, fuelTruck } from "../airbase-base.js";
import { glow, P, dim, mix, lanes, wallLights, ribs, exitWay, surfFloor, surfEdge, shaftRim, indoorApi, rails, R2, r2Skeleton, lattice } from "./rkit.js";
import { solid } from "./city-r2-cave.js";
import { rng } from "../../config.js";

export const WATER_Y = -1.5, HALL_F = 0;
const TH = { adit: 0, camp: 1, cavern: 2, chan: 3, hall: 4, yard: 5, crystal: 6, dig: 7, powder: 8, bunk: 9, hoist: 10, walk: 11 };
const THEMES = [
  { floor: [0x4a4e54, "std:concrete", 6], wall: [0x6a7078, "std:concrete", 6], ceil: [0x4e535c, "shell:concrete", 8], skirt: 0x8a7a2a },  // 연결 갱도
  { floor: [0x5c6470, "std:panel", 4], wall: [0x6a8070, "std:panel", 4], ceil: [0x4e5660, "shell:panel", 6], skirt: 0x2f5a3e },          // 침투 지휘소
  { floor: [0x585c62, "std:concrete", 8], wall: [0x707880, "std:corrug", 4], ceil: [0x4a5058, "shell:panel", 8], skirt: 0xc8a02a },     // 지하 격납고 A
  { floor: [0x2e3236, "std:wetasphalt", 6], wall: [0x5a6068, "std:concrete", 6], ceil: [0x4a5058, "shell:concrete", 8], skirt: 0x2a2e33 }, // 침수 연료 저장고
  { floor: [0x5a5e64, "std:concrete", 8], wall: [0x6e767e, "std:corrug", 4], ceil: [0x454b54, "shell:panel", 8], skirt: 0xc8a02a },    // 중앙 격납고
  { floor: [0x4e5258, "std:concrete", 6], wall: [0x6a7078, "std:panel", 4], ceil: [0x484e58, "shell:panel", 8], skirt: 0xc8a02a },     // 지하 정비창
  { floor: [0x3a4048, "std:panel", 3], wall: [0x2e343c, "std:panel", 3], ceil: [0x2a3038, "shell:panel", 6] },                           // 통신 지휘실
  { floor: [0x4a4440, "std:concrete", 8], wall: [0x5e5650, "std:rock", 8], ceil: [0x4e4844, "shell:rock", 9], skirt: 0x8a2a1a },        // 적 드론 조립 공동
  { floor: [0x5c5a54, "std:concrete", 4], wall: [0x6a6458, "std:concrete", 6], ceil: [0x4a4842, "shell:concrete", 8], skirt: 0x8a2a1a }, // 지하 탄약고
  { floor: [0x6a6458, "std:panel", 2], wall: [0x8a9088, "std:panel", 2], ceil: [0x575d64, "shell:panel", 4], skirt: 0x3a4a5a },        // 조종사 숙소
  { floor: [0x4c5056, "std:concrete", 6], wall: [0x5c6168, "std:concrete", 8], ceil: [0x5a6069, "shell:concrete", 8] },                  // 승강 수직구
  { floor: [0x6a6e74, "std:panel", 2], wall: [0x5a6068, "std:concrete", 6], ceil: [0x4a5058, "shell:concrete", 8] },                     // 저장고 철제 보도
];
export const { SURF, INNER, SHAFT, FIN: SURF_FIN, GATE: SURF_GATE, SP: SURF_SP, K: SURF_K } = R2;
const BLOCKS = R2.BLOCKS;
const onBlock = (x, z, m = 0) => BLOCKS.some((b) => x >= b[0] - m && x <= b[1] + m && z >= b[2] - m && z <= b[3] + m);
export const LANES = R2.LANES, TRACK = R2.TRACK;

const TUBE = 0xe8f0ff, SODIUM = 0xffb050, BLUE = 0x5ab0ff, ENEMY = 0x6a2a24, EGLOW = 0xff4a2a, STEEL = 0x5a6068;
const laneD = (x, z) => { let d = 1e9; for (const L of LANES) for (let i = 1; i < L.pts.length; i++) { const [ax, az] = L.pts[i - 1], [bx, bz] = L.pts[i], dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)); d = Math.min(d, Math.hypot(x - ax - dx * t, z - az - dz * t)); } return d; };
const mark = (w, x, y, z, s = 1.4) => { w.box(x, y, z, s, 0.8, s, ENEMY, { mat: "paint" }); glow(w, x, y + 0.85, z, 0.3, 0.3, 0.3, EGLOW); };
// 천장 형광등 줄(고정)
const tubes = (w, x0, x1, z, y, fy, step = 10) => { for (let x = x0; x <= x1; x += step) { glow(w, x, y - 0.3, z, 3.2, 0.14, 0.4, TUBE); w.pool(x, fy + 0.05, z, 8, TUBE, 0.18); } };

function common(w, cv) {
  const C = [];
  C[TH.adit] = [SODIUM]; C[TH.camp] = [BLUE, TUBE]; C[TH.cavern] = [TUBE]; C[TH.chan] = [SODIUM]; C[TH.walk] = [SODIUM]; C[TH.hall] = [TUBE, SODIUM];
  C[TH.yard] = [TUBE]; C[TH.crystal] = [BLUE, 0x5affe0]; C[TH.dig] = [EGLOW, SODIUM]; C[TH.powder] = [0xffe0a0, 0xff6a3a]; C[TH.bunk] = [TUBE]; C[TH.hoist] = [SODIUM];
  wallLights(w, cv, C, WATER_Y, { step: 15, housing: 0x22262c });
  ribs(w, cv, (r) => ({ col: 0x6a7078, mat: "std:concrete", step: 12, t: 1.2, beam: 1.1, lightCol: TUBE }));
  // 갱도 바닥 노란 중앙선(충돌 없음)
  for (const r of cv.rooms) if (r.axis) { const AX = r.axis === "x", L = AX ? r.x1 - r.x0 : r.z1 - r.z0; for (let a = 2; a < L - 2; a += 6) P(w, AX ? r.x0 + a : r.cx, r.floor + 0.04, AX ? r.cz : r.z0 + a, AX ? 3 : 0.3, 0.04, AX ? 0.3 : 3, YEL); }
}

// ── 침투 지휘소(출발): 작전 지도 탁자, 통신 장비, 보급 상자, 파란 등 ──
function camp(w) {
  w.box(-186, 0, 186, 8, 1, 4, 0x3a4a5a, { mat: "metal" }); glow(w, -186, 1.02, 186, 7.4, 0.04, 3.4, dim(BLUE, 0.6));
  for (let i = 0; i < 5; i++) { w.box(-203, 0, 136 + i * 4, 2.2, 2.4, 3, 0x3a4a5a, { mat: "metal" }); glow(w, -201.85, 1.6, 136 + i * 4, 0.05, 0.6, 2, dim(i % 2 ? 0x7aff7a : BLUE, 0.8)); }
  for (const [x, z] of [[-140, 132], [-134, 132], [-137, 135], [-200, 200], [-196, 200]]) w.box(x, 0, z, 2.4, 1.6, 1.6, OLIVE2, { mat: "std:panel", tile: 1 });
  for (const [x, z] of [[-196, 138], [-140, 138], [-196, 196], [-140, 196]]) w.box(x, 0, z, 1.6, 22, 1.6, 0x5a6a5e, { mat: "std:concrete" });
  w.box(-205.4, 0, 167, 0.8, 9, 10, 0x4a5a4e, { mat: "metal" }); glow(w, -205, 9.4, 167, 0.1, 0.4, 10.4, dim(BLUE, 0.9));
  tubes(w, -196, -140, 150, 22, 0, 14); tubes(w, -196, -140, 184, 22, 0, 14);
  P(w, -167, 8, 205.6, 14, 6, 0.2, 0x1a2a3a); glow(w, -167, 9, 205.4, 12, 4, 0.05, dim(BLUE, 0.35));
}

// ── 지하 격납고 A: 서쪽 벽 전투기 줄, 항공기 승강판, 승강기 제어반 둘(사수 장치 — 높이 12 받침 위) ──
export const RIGS = [[-136, 6], [-136, -44]];
function hangarA(w) {
  for (const [z, f] of [[-58, fighter], [-34, fighter], [-10, uav], [14, fighter]]) f(0x5a6066).place(w, -194, 0, z, 90);
  for (const [x, z] of RIGS) {
    for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) w.box(x + u * 2, 0, z + v * 2, 0.6, 12, 0.6, YEL, { mat: "paint" });
    w.box(x, 12, z, 5, 0.6, 5, STEEL, { mat: "metal" }); w.box(x, 12.6, z, 2.4, 1.4, 1.4, 0x3a4a5a, { mat: "metal" }); mark(w, x, 14, z);
    glow(w, x, 12.62, z + 0.75, 2, 0.8, 0.05, dim(BLUE, 0.7));
  }
  // 승강판(바닥 판 + 노란 테두리 빛) · 천장 레일
  w.box(-120, 0, -20, 28, 0.12, 28, 0x4a4e54, { col: false, mat: "std:panel", tile: 4 }); for (const [x, z, sx, sz] of [[-120, -34, 28, 0.4], [-120, -6, 28, 0.4], [-134, -20, 0.4, 28], [-106, -20, 0.4, 28]]) glow(w, x, 0.14, z, sx, 0.05, sz, dim(YEL, 0.7));
  for (const z of [-60, 20]) w.box(-150, 30, z, 108, 1.2, 1.2, STEEL, { mat: "metal" });
  tubes(w, -200, -100, -40, 34, 0, 12); tubes(w, -200, -100, 0, 34, 0, 12);
  for (let i = 0; i < 4; i++) tug(w, -110 + i * 4, 24, 0);
}

// ── 침수 연료 저장고: 물에 잠긴 연료 탱크 다섯(물 위로 솟음), 철제 보도와 난간, 연료 펌프 셋(연쇄 장치) ──
export const PUMPS = [[-176, -203], [-111, -195], [-200, -160]];
function fuelVault(w) {
  for (const b of [[-206, -108, -206, -200], [-206, -168, -120, -114], [-156, -108, -120, -114], [-206, -200, -206, -114], [-114, -108, -206, -168], [-114, -108, -162, -114], [-160, -156, -206, -114], [-206, -108, -162, -158]]) {
    const cx = (b[0] + b[1]) / 2, cz = (b[2] + b[3]) / 2, sx = b[1] - b[0], sz = b[3] - b[2], along = sx > sz;
    for (const s of [-1, 1]) w.box(along ? cx : cx + s * (sx / 2 - 0.1), 0, along ? cz + s * (sz / 2 - 0.1) : cz, along ? sx : 0.1, 1.1, along ? 0.1 : sz, YEL, { col: false, mat: "paint" });
  }
  for (const [x, z] of [[-184, -184], [-134, -184], [-184, -138], [-130, -140], [-134, -206 + 30]]) { if (laneD(x, z) < 14) continue; w.cyl(x, -3.6, z, 7, 22, 0xd8d4c8, { mat: "paint" }); P(w, x, 10, z + 7.02, 5, 1.2, 0.1, RED); w.cyl(x, 18.4, z, 7.2, 0.6, 0xb8b4a8, { rt: 4, col: false }); }
  for (const [x, z] of PUMPS) { w.box(x, 0, z, 3.6, 3.4, 3.6, GREY2, { mat: "metal" }); mark(w, x, 3.4, z); w.pipe(x + 1.8, 1, z, x + 4.5, -2.5, z, 0.35, YEL, { col: false }); }
  for (const z of [-185, -138]) tubes(w, -200, -112, z, 24, 0, 16);
}

// ── 항공기 승강 수직구: 하늘로 뚫린 수직구 셋, 권양 모터 셋(붕괴 장치 바로 뒤), 동쪽 점검 통로 ──
function shafts(w) {
  for (const [x0, x1, z0, z1] of [[-48, -32, -200, -184], [-14, 2, -200, -184], [-30, -14, -152, -136]]) {
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    w.shaft(cx, 79, cz, 1, 6.5, 79, 0xbfd8ff, 0.12); w.pool(cx, 0.04, cz, 9, 0xbfd8ff, 0.4);
    for (const [x, z, sx, sz] of [[cx, z0 + 0.2, x1 - x0, 0.3], [cx, z1 - 0.2, x1 - x0, 0.3]]) for (let y = 4; y < 34; y += 10) glow(w, x, y, z, sx, 0.2, sz, dim(YEL, 0.6));
  }
  for (const x of [-42, -18, 6]) {
    w.pipe(x - 3.6, 4.6, -197, x + 3.6, 4.6, -197, 3.6, 0x5a6068, { mat: "metal", col: false }); w.col.addBox(new THREE.Vector3(x, 4.6, -197), new THREE.Vector3(3.6, 3.2, 3.2));   // 가로 모터(충돌은 안 상자)
    for (const s of [-1, 1]) w.box(x + s * 4.2, 0, -197, 0.9, 6, 4, CONC, { mat: "std:concrete" });
    w.box(x, 0, -203, 5, 3, 4, 0x3a4048, { mat: "metal" }); glow(w, x, 3.05, -203, 1.2, 0.08, 0.4, SODIUM);
  }
  w.box(11, 14, -190, 6, 0.6, 32, STEEL, { mat: "metal" }); w.box(11, 14, -132, 6, 0.6, 24, STEEL, { mat: "metal" });
  for (const z of [-204, -176, -142, -122]) w.box(12.6, 0, z, 0.6, 14, 0.6, STEEL, { mat: "metal" });
}

// ── 중앙 격납고(결전장): 천장 크레인 거더 셋, 북쪽 벽 대형 폭격기, 서쪽 회랑의 크레인 제어실 둘(사수 장치), 남쪽 벽 정비 부스 ──
function hall(w) {
  const F = HALL_F;
  for (let z = -52; z <= 72; z += 31) { w.box(-20, F + 32, z, 118, 1.6, 2, YEL, { mat: "paint" }); w.box(-20 + ((z * 7) % 40), F + 29.4, z, 4, 2.6, 3, DARK, { col: false }); }
  for (const z of [-70.4, 82.4]) w.box(-20, F + 30.6, z, 118, 1.4, 1, STEEL, { mat: "metal", col: false });
  transport(0x4a5244).place(w, -56, F, -56, 90); mark(w, -56, F + 6.4, -56, 1.2);
  for (const [z0, z1] of [[-66, -34], [-8, 56]]) w.box(-76, F + 8, (z0 + z1) / 2, 8, 0.7, z1 - z0, STEEL, { mat: "metal" });
  for (const z of [-60, -40, -2, 20, 44]) w.box(-73, F, z, 0.8, 8, 0.8, STEEL, { mat: "metal" });
  for (const z of [-50, 20]) { w.box(-77, F + 8.7, z, 5, 4, 7, 0x5a6470, { mat: "std:panel", tile: 2 }); P(w, -74.45, F + 10.2, z, 0.1, 1.6, 5, 0x3a5a7a); mark(w, -77, F + 12.7, z, 2); }
  glow(w, -72.2, F + 8.75, -50, 0.1, 0.1, 30, dim(SODIUM, 0.8)); glow(w, -72.2, F + 8.75, 24, 0.1, 0.1, 62, dim(SODIUM, 0.8));
  for (const x of [-64, -44, -24, 24]) { w.box(x, F, 80, 12, 6, 7, 0x5a6470, { mat: "std:panel", tile: 2 }); glow(w, x, F + 3, 76.45, 10, 1.4, 0.1, dim(TUBE, 0.35)); }
  for (const z of [-40, -10, 20, 50]) tubes(w, -70, 30, z, 38, F, 14);
  for (let x = -76; x < 38; x += 8) P(w, x, F + 0.02, -70.6, 4, 0.04, 0.8, x % 16 ? YEL : DARK);
  for (const [x, z, ry] of [[30, -64, 0], [34, 60, 90]]) fuelTruck(w, x, z, ry);
}

// ── 적 드론 조립 공동(요새 자리) + 돌파구: 벽가 조립 라인, 매달린 드론 골격, 투광 기둥 ──
function dig(w) {
  for (const x of [24, 60]) for (const z of [-60, -24]) w.box(x, 0, z, 1.2, 40, 1.2, 0x5a3a2a, { mat: "metal" });
  w.box(42, 38, -24, 40, 1.2, 1.2, 0x5a3a2a, { col: false }); glow(w, 42, 37.5, -24.8, 36, 0.3, 0.1, dim(EGLOW, 0.6));
  for (const [x0, x1, z] of [[50, 194, -198], [50, 120, -46]]) { w.box((x0 + x1) / 2, 0, z, x1 - x0, 1.2, 4, 0x3a3e44, { mat: "metal" }); for (let x = x0 + 6; x < x1; x += 12) { uav(0x6a3a34).place(w, x, 1.2, z, 90); } }
  for (let z = -186; z < -56; z += 18) { w.box(198, 0, z, 6, 8, 10, 0x4a4e56, { mat: "metal" }); glow(w, 194.9, 5, z, 0.1, 1.2, 8, dim(EGLOW, 0.6)); }
  for (const [x, z] of [[44, -200], [200, -200], [200, -44], [44, -44]]) { w.box(x, 0, z, 1, 30, 1, 0x3a3a3a, { mat: "metal" }); glow(w, x, 30, z, 2, 0.6, 2, SODIUM); w.pool(x, 0.05, z, 16, SODIUM, 0.3); }
}

// ── 지하 탄약고 + 방폭문 갱도(문 틀만 — 문짝은 임무가 내린다) ──
function ammo(w) {
  for (const x of [118, 90, 62]) { for (const z of [0.6, 27.4]) w.box(x, 0, z, 2, 20, 1.2, 0x5a5650, { mat: "std:concrete" }); glow(w, x, 19.4, 14, 2.1, 0.2, 26, dim(0xff7a1a, 0.5)); }
  for (let i = 0; i < 14; i++) { const x = 196 + (i % 2) * 5, z = -18 + (i >> 1) * 13; for (let k = 0; k < 1 + (i % 3); k++) w.box(x, k * 1.4, z, 3.6, 1.4, 2.4, k % 2 ? OLIVE : OLIVE2, { mat: "std:panel", tile: 1 }); }
  for (const [x, z] of [[138, 52], [138, 72]]) { w.box(x, 0, z, 6, 2, 9, YEL, { mat: "paint" }); for (let k = 0; k < 3; k++) w.pipe(x - 2.5, 2.9, z - 3 + k * 3, x + 2.5, 2.9, z - 3 + k * 3, 0.9, 0x6a7058, { col: false, mat: "paint" }); }
  for (let z = -18; z < 82; z += 10) P(w, 186, 0.02, z, 0.8, 0.04, 5, (z / 10) % 2 ? YEL : DARK);
  tubes(w, 136, 200, 30, 28, 0, 16);
}

// ── 통신 지휘실: 서버 랙 줄(파란 빛), 상황판 벽, 암호 통신 서버 셋(파괴 장치) ──
export const SERVERS = [[124, 190], [200, 130], [190, 200]];
function comms(w) {
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) { const x = 130 + i * 12, z = s > 0 ? 202 : 118; if (laneD(x, z) < 12 || SERVERS.some(([a, b]) => Math.hypot(x - a, z - b) < 8)) continue; w.box(x, 0, z, 8, 5, 2, 0x22262e, { mat: "metal" }); for (let k = 0; k < 4; k++) glow(w, x - 3 + k * 2, 2.5, z - s * 1.02, 0.3, 3.6, 0.05, dim(k % 2 ? BLUE : 0x5affe0, 0.7)); }
  P(w, 205.6, 6, 160, 0.2, 9, 30, 0x0e1622); glow(w, 205.4, 7, 160, 0.05, 7, 27, dim(0x3a8aff, 0.35));
  for (const [x, z] of SERVERS) { w.box(x, 0, z, 3, 6, 3, 0x2a2e36, { mat: "metal" }); mark(w, x, 6, z, 1.6); glow(w, x + 1.55, 3, z, 0.05, 4, 2, dim(EGLOW, 0.5)); }
  w.shaft(162, 49, 160, 1, 6, 49, 0xbfd8ff, 0.1); w.pool(162, 0.05, 160, 10, 0xbfd8ff, 0.35);
  tubes(w, 126, 200, 140, 24, 0, 14); tubes(w, 126, 200, 180, 24, 0, 14);
}

// ── 지하 정비창: 탄약 궤도차 선로, 정비대 위 기체(북·남 벽가), 천장 크레인, 공구 상자 ──
function depot(w) {
  rails(w, TRACK.slice(0, 2), { y: 0, tie: 0x3a3e44, bed: 0x4a4e54 });
  for (let i = 2; i < TRACK.length; i++) rails(w, [TRACK[i - 1], TRACK[i]], { y: 0, tie: 0x3a3e44, bed: 0x4a4e54 });
  for (const [x, z, ry] of [[-20, 130, 90], [20, 128, 90], [60, 130, 90], [100, 130, 90], [-20, 196, 90], [40, 196, 90], [90, 196, 90]]) {
    w.box(x, 0, z, 10, 1.2, 4, YEL, { mat: "paint" }); fighter(x % 40 ? 0x6a7078 : 0x5a6a5e).place(w, x, 1.2, z, ry);
  }
  w.box(40, 24, 163, 1.6, 1.6, 86, YEL, { mat: "paint" }); for (const z of [121, 205]) w.box(40, 0, z, 1.4, 24, 1.4, YEL, { mat: "paint" });
  for (let x = -40; x < 112; x += 24) tubes(w, x, x, 145, 28, 0, 10), tubes(w, x, x, 181, 28, 0, 10);
}

// ── 조종사 숙소: 2층 침상, 사물함, 브리핑실 화면 ──
function quarters(w) {
  for (let i = 0; i < 8; i++) { const x = -146 + i * 5; w.box(x, 0, 104, 2.2, 0.6, 4.6, STEEL, { mat: "metal" }); w.box(x, 2, 104, 2.2, 0.3, 4.6, STEEL, { mat: "metal", col: false }); P(w, x, 0.6, 104, 2, 0.2, 4.2, 0x3a5a7a); }
  for (let i = 0; i < 8; i++) w.box(-146 + i * 4, 0, 40, 1.4, 2.6, 1, 0x5a6a6a, { mat: "metal" });
  for (const x of [-140, -126]) w.box(x, 0, 88, 8, 0.9, 2, 0x8a7a6a, { mat: "std:wood" });
  P(w, -91, 5, 60, 0.2, 4, 10, 0x0e1622); glow(w, -91.15, 5.5, 60, 0.05, 3, 9, dim(BLUE, 0.4));
  w.box(-104, 0, 50, 2, 1, 2, 0x5a5a5a, { mat: "metal" });
  for (const [x, z] of [[-140, 93.5], [-118, 93.5], [-104, 50]]) mark(w, x, z === 50 ? 1 : 0, z, 1.2);   // 잠입조 폭약 자리
  tubes(w, -146, -96, 72, 20, 0, 12);
}

// ── 지상 출구: 밤의 계류장 — 격납고 줄·방폭벽·주기한 기체, 둘레 바깥의 관제탑·격납고 실루엣 ──
function hangar(w, x0, x1, z0, z1, h, i) {
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, sx = x1 - x0, sz = z1 - z0, low = h < 15;
  if (low) {   // 낮은 것: 방폭벽 상자
    w.box(cx, TOP, cz, sx, h, sz, 0x8a8a84, { mat: "std:concrete", tile: 3, col: false, ao: false }); solid(w, x0, x1, TOP - 2, TOP + h, z0, z1);
    for (let k = 0; k < sx / 4; k++) P(w, x0 + 2 + k * 4, TOP + h - 0.6, z1 + 0.06, 1.6, 0.4, 0.08, k % 2 ? YEL : DARK);
    return;
  }
  w.box(cx, TOP, cz, sx, h * 0.72, sz, i % 2 ? 0x6a7480 : 0x7a8088, { mat: "std:corrug", tile: 4, col: false, ao: false });
  solid(w, x0, x1, TOP - 2, TOP + h * 0.72, z0, z1);
  gableRoof(w, cx, TOP + h * 0.72, cz, sx + 0.6, sz + 0.6, h * 0.28, 0x4a5462, { ry: sx > sz ? 0 : 90, col: false });
  solid(w, x0 + sx * 0.2, x1 - sx * 0.2, TOP + h * 0.72, TOP + h * 0.9, z0 + sz * 0.2, z1 - sz * 0.2);
  for (const [nx, nz] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) { const along = nz !== 0, L = (along ? sx : sz) - 4; for (let k = 0; k < Math.floor(L / 5); k++) { const o = -L / 2 + 2.5 + k * 5; glow(w, cx + (along ? o : nx * (sx / 2 + 0.06)), TOP + 4, cz + (along ? nz * (sz / 2 + 0.06) : o), along ? 2.6 : 0.1, 1.2, along ? 0.1 : 2.6, dim((k + i) % 3 ? 0xffd9a0 : TUBE, 0.35)); } }
  glow(w, cx, TOP + h * 0.72, cz + sz / 2 + 0.1, sx - 2, 0.3, 0.1, dim(SODIUM, 0.6));
}
function surface(w) {
  const Y = TOP, r = w.rand, [hx0, hx1, hz0, hz1] = SHAFT, cx = (hx0 + hx1) / 2, cz = (hz0 + hz1) / 2;
  surfFloor(w, SURF, SHAFT, 0x6a6a68, "std:concrete", 10);
  surfEdge(w, SURF);
  BLOCKS.forEach(([x0, x1, z0, z1, h], i) => hangar(w, x0, x1, z0, z1, h, i));
  // 계류장 표시선 · 유도등 · 투광 기둥
  for (let x = 4; x < 214; x += 12) P(w, x, Y + 0.08, 165, 6, 0.04, 0.4, YEL);
  for (const x of [37, 87, 135, 181]) for (let z = 118; z < 214; z += 12) if (z < 158 || z > 172) P(w, x, Y + 0.08, z, 0.4, 0.04, 6, YEL);
  for (let z = -30; z < 126; z += 12) { P(w, 189, Y + 0.08, z, 0.4, 0.04, 6, YEL); glow(w, 186, Y + 0.3, z, 0.3, 0.3, 0.3, 0x5a9aff); }
  for (const [x, z] of [[37, 120], [87, 165], [135, 165], [181, 165], [189, 0], [189, 92], [34, -16], [80, -16], [152, -16], [22, 110], [60, 64]]) { w.cyl(x, Y, z, 0.3, 16, GREY2, { mat: "metal" }); glow(w, x, Y + 16, z, 2, 0.4, 0.8, 0xfff0d0); w.pool(x, Y + 0.12, z, 12, 0xfff0d0, 0.3); }
  // 주기한 기체(충돌 있음)
  for (const [x, z, ry] of [[52, 18, 90], [70, 108, 0], [150, 110, 180], [170, 4, 270], [100, -14, 0]]) fighter(0x5a6066).place(w, x, Y, z, ry);
  // 둘레 바깥(보이지 않는 벽 너머 — 충돌 없음): 격납고 실루엣과 관제탑, 활주로 등 줄
  for (const [x, z, sx, sz] of [[108, -330, 900, 560], [108, 560, 900, 640], [-330, 90, 600, 460], [560, 90, 660, 460]]) w.box(x, Y - 0.6, z, sx, 0.4, sz, 0x2a2c30, { col: false, ao: false, mat: "std:asphalt", tile: 30 });
  let n = 0;
  const sil = (x, z, sx, sz, h) => { w.box(x, Y - 1, z, sx, h * 0.7, sz, n % 2 ? 0x4a5058 : 0x565c64, { col: false, ao: false, mat: "std:corrug", tile: 6 }); gableRoof(w, x, Y - 1 + h * 0.7, z, sx + 1, sz + 1, h * 0.3, 0x3a4048, { col: false, ry: sx > sz ? 0 : 90 }); glow(w, x, Y + 3, z + (z < 0 ? sz / 2 : -sz / 2) * 1.01, sx * 0.7, 1, 0.1, dim(SODIUM, 0.35)); n++; };
  for (let x = -20; x < 240; x += 46) { sil(x, -70 - (n % 2) * 10, 38, 26, 26 + (n % 3) * 6); sil(x + 20, 248 + (n % 2) * 10, 38, 26, 24 + (n % 3) * 6); }
  for (let z = -40; z < 240; z += 46) { sil(-40 - (n % 2) * 8, z, 26, 38, 24 + (n % 3) * 6); sil(252 + (n % 2) * 8, z + 20, 26, 38, 28 + (n % 3) * 6); }
  w.box(300, Y - 1, -60, 8, 46, 8, 0xd8d0c0, { col: false, mat: "std:concrete" }); w.box(300, Y + 45, -60, 14, 5, 14, 0x3a5a7a, { col: false, mat: "glass" }); glow(w, 300, Y + 50.2, -60, 1, 1, 1, 0xff4a3a);
  for (let x = -200; x < 440; x += 16) glow(w, x, Y - 0.3, -150, 0.4, 0.3, 0.4, 0xfff0d0);
  shaftRim(w, SHAFT);
  exitWay(w, SHAFT, HALL_F, R2.SIGNS, R2.FLOOR, { minY: HALL_F + 0.25, sky: 0xbfd8ff });
  void r; void cx; void cz; void ASPH; void lattice; void beam; void OLIVE; void SILVER; void GREY; void mix; void THREE;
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
    w.water(WATER_Y, 0x1a2e36);
    common(w, cv);
    camp(w); hangarA(w); fuelVault(w); shafts(w); hall(w); dig(w); ammo(w); comms(w); depot(w); quarters(w);
    surface(w);
    lanes(w, LANES, { minY: WATER_Y + 0.25 });
    DEF._cave = cv;
  } finally { w.rand = saved; }
}

const DEF = {
  id: "airbase_r2",
  real: "indoor",   // 반실사 그래픽('높음' 품질만 · realfx.js BIOME · maps/real-kit.js) — 보통·낮음은 예전 그대로
  name: "비행기지 지하",
  desc: "활주로 밑 산을 판 적 지하 격납고·벙커 단지. 줄지은 전투기와 침수된 연료 저장고, 항공기 승강 수직구, 중앙 격납고를 지나 적 드론 조립 공동까지 — 중앙 격납고 끝 수직구는 밤의 계류장으로 이어진다",
  size: 220,
  bounds: [206, 206, 44],
  ceiling: 170,
  indoor: true,
  surface: { y: TOP, rect: SURF, inner: INNER, fin: SURF_FIN, gate: SURF_GATE, sp: SURF_SP, shaft: { x: (SHAFT[0] + SHAFT[1]) / 2, z: (SHAFT[2] + SHAFT[3]) / 2, y0: HALL_F, via: "중앙 격납고", door: [18, 80] }, siegeK: SURF_K },
  seed: 6207,
  region: { base: "airbase", ops: [6, 7] },
  land(x, z) { return api.land.call(this, x, z); },
  space(x, z) { return api.space.call(this, x, z); },
  hudHint(h, s) { return api.hudHint(h, s); },
  env: {
    night: true, noStars: false, noWind: true, noShadow: true, cloud: 0.2, sky: { top: 0x0a1428, horizon: 0x2a3a5a, bottom: 0x0a0c12 }, sunDir: [0.3, 1, 0.22], sunColor: 0xd8e4ff, sun: 1.1, sunDisc: 0,
    hemi: 1.3, hemiSky: 0xb8c8e0, hemiGround: 0x5a5a5a, fog: { color: 0x141a22, near: 120, far: 520 }, envIntensity: 0.7,
    glow: 1.7, windowGlow: 1.0, bloom: { strength: 0.4, radius: 0.5, threshold: 0.92 }, exposure: 1.15,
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
