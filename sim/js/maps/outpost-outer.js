// 붉은 협곡 전초기지 · 바깥 고리(V1.71 확장, 반경 230 → 310)의 새 구역 4곳과 주 비행로 유도등
//  서  호송대 무덤 — 봉쇄 첫날 서쪽 어귀에서 끊긴 연합 보급 호송대. 넓어진 협곡 바닥에 불탄 트럭 줄과 추락한 수송기, 그 뒤를 막은 제국 봉쇄벽
//  동  수문 댐 — 제국이 협곡 상류를 막아 요새 냉각수와 시추 메사 용수를 댄다. 댐 앞 분지, 수문 셋, 북쪽 어깨의 제어탑, 댐 뒤 저수지
//  남  청음 초소 — 남쪽 곁협곡 끝의 숨은 분지. 연합 정찰대가 위장망 아래 감청 접시와 안테나를 세우고 요새 통신을 엿듣는다
//  북  채석장 — 요새의 사암 블록을 잘라 낸 계단식 구덩이(운반로는 요새 뒤 터로 오른다). 동쪽 메사 위에는 연합 고원을 겨눈 레일건 포대
// 구조물은 모두 배치 API(w.box 등)로 만들고, 구역 가운데(지름 60 m)는 비워 둔다. 임무 장치는 모양만 있다(로직은 돌파 작전 개편 때)
import { V3, frame, beam, boulder, hoodoo, octa, post, mast, hedgehog, shuttle, turret, fuelTank, slab, yawOf, DEG, BLK, BLK2, IRON, STEEL, GUN, RUST, RED, DRED, ORG, HAZ, WH, WH2, NAVY, SKY, OLIVE } from "./outpost-kit.js";
import { height, canyonPoint, canyonHW, canyonYaw, canyonZ, sideSX, sideSHW, WRECK_X, BASIN_X, DAM_X, RES_Y, POST_Z, QUARRY, RAILGUN, N_TOP } from "./outpost-terrain.js";
import { lane } from "./lanes.js";

const CONC = 0xa89a8e, CONC_D = 0x7c7068, STONE = 0xe6c098, STONE_D = 0xcf9f76, BURNT = 0x2e2a28, BURNT2 = 0x47403a, WATER = 0x3d8a94, CAMO = 0x6a6a48, CAMO2 = 0x8a7a54;
const NC = { col: false }, PANEL = { mat: "std:panel", tile: 6 }, CO = { mat: "std:concrete", tile: 7 }, GLOW = { mat: "glow", col: false };
const C = (x, off = 0) => canyonPoint(x, off);
const SC = (z, dx = 0) => [sideSX(z) + dx, z];

// 구역 중심(작전 구역 목록 strikezones.js 와 같은 좌표) — 가운데는 열린 터
const rnd = (p) => [Math.round(p[0]), Math.round(p[1])];
export const ZONE = {
  wreck: rnd(C(WRECK_X)),                      // 호송대 무덤: 넓어진 협곡 바닥 (-264, 20)
  dam: rnd(C(BASIN_X)),                        // 수문 댐 앞 분지 (250, -43)
  post: rnd(SC(POST_Z)),                       // 청음 초소 분지 (98, 272)
  quarry: [QUARRY.x, QUARRY.z],                // 채석장 구덩이 바닥 (-30, -270)
};

// ── 주 비행로 [x, z] 꺾은선 (폭 22 m). minY: 저수지에서는 수면에 띄운다 ──
const SIDE_LANE = Array.from({ length: 19 }, (_, i) => { const z = 14 + i * 15.6; return SC(z, z > 150 && z < 205 ? -3 : 0); });   // 시추 메사 턱이 내려온 구간은 서쪽으로 조금 비킨다
export const LANES = [
  // 주 협곡 서쪽: 서쪽 착륙장 밑 → 좁은 목(넓힌 검문소 문) → 호송대 무덤 → 서쪽 봉쇄벽 앞
  { pts: [C(-202), C(-214), C(-226), C(-238, -5), C(-250), C(WRECK_X), C(-278), C(-292)] },
  // 주 협곡 동쪽: 동쪽 봉쇄 다리 → 검문소 문 → 삭도 밑 → 댐 앞 분지
  { pts: [C(150, 3), C(165, 6), C(182, 6), C(198), C(214), C(232), C(BASIN_X), C(268)] },
  // 댐 뒤 저수지
  { pts: [C(296, -5), C(307, -5)], minY: RES_Y + 0.3 },
  // 남쪽 곁협곡: 주 협곡 갈림목 → 암석 아치 밑 → 청음 초소 분지
  { pts: SIDE_LANE },
  // 요새 뒤 터 → 운반로 → 채석장 바닥
  { pts: [[0, -196], [QUARRY.ramp[0], QUARRY.ramp[1]], [-17, -242], [QUARRY.x, QUARRY.z]] },
  // 요새 뒤 터 → 메사 위 레일건 포대
  { pts: [[8, -206], [30, -236], [RAILGUN[0] + 4, RAILGUN[1] + 24]] },
  // 포대 메사 → 바늘 협곡 위(빛 다리) → 채석장 서쪽 테두리
  { pts: [[-160, -226], [-146, -254], [-114, -276], [-84, -276]], minY: N_TOP - 0.8 },
  // 연합 고원 → 남쪽 고원 → 청음 초소(서쪽 벼랑 너머로 내려선다)
  { pts: [[-64, 200], [-36, 234], [0, 258], [40, 270], [72, 272]] },
  // 시추 메사 → 청음 초소(동쪽 벼랑 너머)
  { pts: [[170, 208], [156, 246], [124, 268]] },
  // 시추 메사 → 삭도 남쪽 정거장 옆 → 댐 앞 분지(남쪽 벼랑 너머)
  { pts: [[200, 126], [232, 86], [244, 40], [244, -2]] },
  // 감시 뷰트 → 북쪽 메사 → 댐 북쪽 어깨
  { pts: [[222, -104], [244, -108], [262, -102]] },
  // 연합 고원 서쪽 진지 → 호송대 무덤(남쪽 벼랑 너머)
  { pts: [[-205, 100], [-240, 90], [-262, 70]] },
];
export function lanes(w) { for (const l of LANES) lane(w, l.pts, { color: 0x5ff0ff, minY: l.minY }); }

// 선분까지의 거리
const segD = (x, z, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz))); return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t); };
const laneD = (x, z) => { let d = 1e9; for (const l of LANES) for (let i = 0; i < l.pts.length - 1; i++) d = Math.min(d, segD(x, z, l.pts[i], l.pts[i + 1])); return d; };

// 불탄 연합 보급 트럭(짐칸 + 운전석 + 바퀴). 낮아서 엄폐물로 쓰인다
function truck(w, x, z, ry, k = 0) {
  const y = height(x, z), F = frame(w, x, z, ry, y), tilt = (k % 3 - 1) * 5;
  F.box(-0.8, 0.5, 0, 6.4, 2.2 + (k % 2) * 0.4, 2.7, k % 4 === 0 ? OLIVE : BURNT2, { mat: "std:corrug", tile: 3, rz: tilt });
  F.box(3.8, 0.4, 0, 2.2, 2, 2.5, BURNT, { rz: -tilt, col: false });
  for (const [u, v] of [[-2.6, 1.5], [-2.6, -1.5], [3.4, 1.5], [3.4, -1.5]]) F.cyl(u, 0, v, 0.7, 0.5, 0x1c1c1e, NC);
  if (k % 3 === 0) F.box(-5.6, 0, 1.8, 1.5, 1.2, 1.5, NAVY, { mat: "std:corrug", tile: 2, ry: 25, col: false });
  if (k % 3 === 1) F.box(-5, 0, -2.4, 1.2, 0.9, 1.8, WH2, { ry: -40, col: false });
}
// 제국 탑(지형 위): 검은 판넬 몸체 + 좁힌 위층 + 붉은 눈 띠 + 꼭대기 표시등
function tower(w, K, x, z, s, h, o = {}) {
  const y = (o.y ?? height(x, z)) - 1.5, ry = o.ry || 0, h0 = h * 0.62;
  w.box(x, y, z, s + 2, 3, s + 2, IRON, { mat: "paint", ry });
  w.box(x, y, z, s, h0 + 1.5, s, BLK, { ...PANEL, tile: 8, ry });
  w.box(x, y + h0 + 1.5, z, s * 0.64, h - h0, s * 0.64, BLK2, { ...PANEL, tile: 8, ry });
  w.box(x, y + h0 + 1.5, z, s + 0.5, 1, s + 0.5, STEEL, { mat: "paint", ry, col: false });
  w.box(x, y + h * 0.9 + 1.5, z, s * 0.64 + 0.3, 1.4, s * 0.64 + 0.3, RED, { ...GLOW, ry });
  w.box(x, y + h0 * 0.55, z, s + 0.3, 0.9, s + 0.3, DRED, { ...GLOW, ry });
  w.pipe(x, y + h + 1.5, z, x, y + h + 9, z, 0.3, STEEL, NC);
  K.blink.add(x, y + h + 9.6, z, RED, 0.7, o.group ?? 0);
}

// ── 서: 호송대 무덤 ─────────────────────────────────────────
function graveyard(w, K) {
  const [cx, cz] = C(WRECK_X), ry = canyonYaw(WRECK_X), hw = canyonHW(WRECK_X), F = frame(w, cx, cz, ry, 0);   // u = 협곡 방향(동쪽 +), v = 남쪽 +
  const P = (u, v) => [F.X(u, v), F.Z(u, v)];
  // 불탄 트럭 줄: 남쪽 벽 밑으로 몰려 선 채 멈춘 호송대(가운데 길은 비어 있다)
  [[-30, 25, 8], [-20, 28, -6], [-9, 29, 12], [2, 30, 0], [13, 29, -14], [24, 27, 172], [34, 23, -10]].forEach(([u, v, a], k) => { const p = P(u, v); truck(w, p[0], p[1], ry + a, k); });
  // 길 위에서 맞은 선두와 후미(구역 가장자리)
  [[-33, 6, 38], [38, -5, 64], [44, 9, 15]].forEach(([u, v, a], k) => { const p = P(u, v); truck(w, p[0], p[1], ry + a, k + 2); });
  // 추락한 연합 수송기: 북쪽 벽 밑에 두 동강 난 동체, 하늘로 선 꼬리날개, 벽에 기댄 날개 — 멀리서 보이는 표적
  const [ax, az] = P(-6, -(hw - 7)), ay = height(ax, az), A = frame(w, ax, az, ry + 14, ay);
  A.box(-11, 0.2, 0, 17, 5.4, 6, WH2, { mat: "std:panel", tile: 5, rz: -3 });
  A.box(-11, 4.6, 0, 16, 1.4, 4.4, WH, { rz: -3, col: false });
  A.box(-11, 2.2, 3.05, 15, 0.7, 0.1, NAVY, { rz: -3, col: false });
  A.box(9, -0.3, 2, 13, 5.2, 5.8, WH2, { mat: "std:panel", tile: 5, ry: -22, rz: 5 });
  A.box(16.5, 0.2, 5, 3.4, 3.6, 4.4, BURNT2, { ry: -22, rz: 9, col: false });
  A.box(-1.2, 0, 0.6, 3.4, 4.4, 5.6, BURNT, { ry: -8, col: false });                                     // 부러진 자리(그을음)
  A.box(-19.5, 3, 0, 6.5, 13, 0.9, WH, { rz: 16 });                                                      // 꼬리날개
  A.box(-20.4, 12.5, 0, 4.4, 2.6, 1, NAVY, { rz: 16, col: false });
  A.box(-18, 4.4, 0, 3.4, 0.6, 12, WH2, NC);
  A.beam(-6, 4, -2, -3, 14, -15, 1.1, WH2, { tw: 7.5 });                                                  // 벽에 기댄 왼 날개
  A.box(-7, 0.1, 9, 15, 0.7, 6.4, WH2, { ry: 12, rz: 4 });                                                // 땅에 떨어진 오른 날개
  A.cyl(-4, 0, 11, 1.5, 3.4, BURNT, NC);
  K.smoke.push([A.X(1, 0), ay + 5, A.Z(1, 0), 3.2, 80, 9, 0x4a3a34]);
  K.blink.add(A.X(-21, 0), ay + 17.6, A.Z(-21, 0), SKY, 0.5, 1);
  // 임무 장치: 수송기에서 굴러 나온 암호 화물 컨테이너와 조난 신호기
  const [gx, gz] = P(25, -(hw - 10)), gy = height(gx, gz);
  w.box(gx, gy, gz, 6.2, 2.7, 2.6, 0xe07a2a, { mat: "std:corrug", tile: 3, ry: ry + 31 });
  w.box(gx, gy + 2.7, gz, 6.3, 0.16, 0.5, SKY, { ...GLOW, ry: ry + 31 });
  post(w, gx + 4, gy, gz + 3, 4.2, SKY, 7);
  // 흩어진 화물과 낙하산 천
  [[-26, -24, 20], [-32, -20, -30], [30, -20, 50], [33, 19, 10], [-14, 25, 70], [20, -29, -15]].forEach(([u, v, a], k) => { const p = P(u, v), y = height(p[0], p[1]); w.box(p[0], y, p[1], 1.6 + (k % 2), 1.2, 1.6, k % 2 ? NAVY : WH2, { mat: "std:corrug", tile: 2, ry: a, col: false }); });
  for (const [u, v, a] of [[-27, -29, 30], [31, -25, -40]]) { const p = P(u, v); w.box(p[0], height(p[0], p[1]) + 0.1, p[1], 7, 0.12, 5, 0xd8d2c4, { ry: a, col: false }); }
  // 제국의 흔적: 호송대를 친 포탑(북쪽 턱 위)과 길을 끊은 강철 고슴도치
  for (const [u, v] of [[-28, -(hw + 16)], [30, -(hw + 17)]]) { const p = P(u, v); turret(w, K, p[0], height(p[0], p[1]) - 0.4, p[1], ry - 90, 1.5, { elev: -0.2 }); }
  for (let k = 0; k < 7; k++) { const p = P(-27 - (k % 2) * 3, -18 + k * 6); if (Math.abs(-18 + k * 6) > 5) hedgehog(w, p[0], height(p[0], p[1]), p[1], 1.2, k * 37); }
  // 서쪽 봉쇄벽(비행 한계 바로 앞의 배경): 협곡을 막은 검은 강철 벽과 문탑 둘
  const WX = -304, [wx, wz] = C(WX), wry = canyonYaw(WX), whw = canyonHW(WX), G = frame(w, wx, wz, wry, 0);
  for (const s of [-1, 1]) {
    G.box(0, -1, s * (whw / 2 + 8), 5, 27, whw + 6, BLK, { ...PANEL, tile: 8 });
    G.box(-2.6, 17, s * (whw / 2 + 8), 0.2, 1, whw + 4, RED, GLOW);
    const t = [G.X(0, s * 10.5), G.Z(0, s * 10.5)]; tower(w, K, t[0], t[1], 8, 44, { ry: wry, y: 0, group: s > 0 ? 1 : 0 });
  }
  G.box(0, 13, 0, 4, 5, 14, BLK2, PANEL);                                                                  // 문 위 가로보(밑은 길이 지난다)
  G.box(-2.1, 14.5, 0, 0.2, 1.6, 12, HAZ, GLOW);
}

// ── 동: 수문 댐 ─────────────────────────────────────────────
function dam(w, K) {
  const [dx, dz] = C(DAM_X), ry = canyonYaw(DAM_X), hw = canyonHW(DAM_X), F = frame(w, dx, dz, ry, 0), HL = hw + 17, TOP = RES_Y + 7;   // u = 하류(서) −, 저수지(동) +
  // 댐 몸체(중력식 콘크리트) + 하류 쪽 계단 받침 + 부벽
  F.box(1, -2, 0, 9, TOP + 2, HL * 2, CONC, CO);
  F.box(-6.5, -2, 0, 6, 19, hw * 2 + 14, CONC_D, CO);
  F.box(-12, -2, 0, 5, 7, hw * 2 + 6, CONC, CO);
  for (let v = -32; v <= 32; v += 8) if (Math.abs(v) % 16 !== 0) F.box(-4.6, 17, v, 2.4, TOP - 19, 1.8, CONC_D, { ...CO, col: false });
  // 수문 셋: 강철 문짝 + 경고 띠 + 아래 방류구. 가운데 수문에서 물이 흘러나온다
  for (const v of [-16, 0, 16]) {
    F.box(-9.7, 6, v, 0.5, 10, 8.4, STEEL, { ...PANEL, tile: 4, col: false });
    F.box(-9.8, 15.2, v, 0.5, 0.9, 8.4, HAZ, GLOW);
    F.box(-14.6, 0.6, v, 0.4, 3.6, 6, 0x15171b, NC);
    for (const s of [-1, 1]) F.box(-9.9, 5, v + s * 4.7, 1.2, 12.4, 1, IRON, NC);
    // 임무 장치: 댐마루의 수문 권양기(문짝을 끌어 올리는 기계실 + 나사 기둥 둘)
    F.box(1, TOP, v, 5.4, 4.2, 6.4, IRON, PANEL);
    F.box(-1.75, TOP + 2.4, v, 0.12, 0.7, 4.6, RED, GLOW);
    for (const s of [-1, 1]) F.pipe(1, TOP + 4.2, v + s * 1.8, 1, TOP + 9, v + s * 1.8, 0.35, GUN, NC);
    F.box(1, TOP + 8.6, v, 1.4, 0.7, 5, HAZ, { mat: "paint", col: false });
  }
  F.box(-21, 0.05, 0, 13, 0.22, 5.4, WATER, NC);
  F.cyl(-30, 0.02, 0, 9, 0.2, WATER, NC);
  F.box(-9.4, 1, 0, 0.3, 5.4, 5, 0x8fd0d4, NC);
  // 댐마루: 난간과 붉은 등
  for (const u of [-3.3, 5.3]) F.box(u, TOP, 0, 0.3, 1.1, HL * 2 - 2, STEEL, NC);
  for (let v = -HL + 5; v <= HL - 5; v += 12.5) { const x = F.X(-2.8, v), z = F.Z(-2.8, v); post(w, x, TOP, z, 2, RED, 0); }
  // 북쪽 어깨(메사 위)의 수문 제어탑 — 멀리서 보이는 표적. 남쪽 어깨에는 낮은 변전실
  const tx = F.X(2, -(HL + 12)), tz = F.Z(2, -(HL + 12));
  tower(w, K, tx, tz, 10, 46, { ry, group: 1 });
  F.box(2, height(tx, tz) + 8, -(HL + 2), 2.4, 1, 14, STEEL, NC);                                          // 제어탑 → 댐마루 통로
  const sx = F.X(0, HL + 9), sz = F.Z(0, HL + 9), sy = height(sx, sz);
  w.box(sx, sy - 0.5, sz, 9, 5.5, 7, IRON, { ...PANEL, ry });
  w.box(sx, sy + 5, sz, 9.4, 0.5, 7.4, DRED, { ...GLOW, ry });
  mast(w, K, F.X(6, HL + 12), sy, F.Z(6, HL + 12), 20, { group: 0 });
  // 저수지의 취수탑(물속에 선 원통 탑)과 댐으로 건너는 다리
  F.cyl(15, RES_Y - 1, 24, 3.4, 15, CONC, { mat: "std:concrete", tile: 5 });
  F.cyl(15, RES_Y + 14, 24, 4.2, 1.2, CONC_D, NC);
  F.box(15, RES_Y + 15.2, 24, 3, 2.4, 3, IRON, NC);
  F.box(10, TOP - 0.6, 24, 9, 0.6, 2, STEEL, NC);
  K.blink.add(F.X(15, 24), RES_Y + 18.4, F.Z(15, 24), RED, 0.5, 0);
  // 분지 가장자리: 북벽 밑 펌프실과 요새로 가는 송수관, 남벽 밑 침전 탱크 둘
  const [px, pz] = C(DAM_X - 14, -(canyonHW(DAM_X - 14) - 4)), py = height(px, pz);
  w.box(px, py - 0.5, pz, 11, 7.5, 7, IRON, { ...PANEL, ry: canyonYaw(DAM_X - 14) });
  w.box(px, py + 7, pz, 11.6, 0.5, 7.6, CONC_D, { ry: canyonYaw(DAM_X - 14), col: false });
  w.pipe(px, py + 3, pz, F.X(-9.6, -(hw - 5)), 9, F.Z(-9.6, -(hw - 5)), 1, RUST);
  { const q = C(DAM_X - 22, -(canyonHW(DAM_X - 22) - 3)); w.pipe(px, py + 3, pz, q[0], 2.4, q[1], 1, RUST); }
  let prev = null;
  for (let x = DAM_X - 22; x >= 224; x -= 9.5) {
    const p = C(x, -(canyonHW(x) - 3)), y = 2.4;
    if (prev) w.pipe(prev[0], prev[1], prev[2], p[0], y, p[1], 1, RUST);
    w.box(p[0], -0.6, p[1], 1.6, 2.2, 2.6, CONC_D, { ry: canyonYaw(x), col: false });
    prev = [p[0], y, p[1]];
  }
  for (const [x, r, h] of [[262, 5, 8], [246, 4.2, 6.5]]) { const p = C(x, canyonHW(x) - 5); fuelTank(w, K, p[0], height(p[0], p[1]) - 0.4, p[1], r, h, CONC_D); }
  // 분지 서쪽 어귀의 수위 표지와 경고 등
  for (const s of [-1, 1]) { const p = C(BASIN_X - 30, s * (canyonHW(BASIN_X - 30) - 2)); post(w, p[0], height(p[0], p[1]), p[1], 5, ORG, 6); }
}

// ── 남: 청음 초소 ───────────────────────────────────────────
function listeningPost(w, K) {
  const [cx, cz] = ZONE.post, H = (x, z) => height(x, z), R = sideSHW(POST_Z) - 5;   // 분지 바닥 가장자리까지의 거리
  const at = (a, r = R) => [cx + Math.cos(a * DEG) * r, cz + Math.sin(a * DEG) * r];
  // 임무 장치: 감청 접시 트레일러(요새 쪽 = 북쪽 하늘을 본다) — 서쪽 벽 밑, 위장망 아래
  const [tx, tz] = at(170), ty = H(tx, tz);
  w.box(tx, ty + 0.9, tz, 7, 2.4, 3, OLIVE, { mat: "std:corrug", tile: 3, ry: 80 });
  for (const s of [-1, 1]) w.cyl(tx + 0.6 * s, ty, tz + 2.4 * s, 0.8, 0.9, 0x1c1c1e, NC);
  w.cyl(tx, ty + 3.3, tz, 0.5, 3, WH2, NC);
  w.cyl(tx, ty + 6, tz - 0.6, 0.7, 1.6, WH, { rt: 4.6, mat: "paint", col: false });
  for (let i = 0; i < 3; i++) { const a = i * 2.1 + 0.4; beam(w, [tx + Math.cos(a) * 4, ty + 7.6, tz - 0.6 + Math.sin(a) * 4], [tx, ty + 10.4, tz - 0.6], 0.12, STEEL, NC); }
  w.box(tx, ty + 10.2, tz - 0.6, 0.5, 0.5, 0.5, SKY, GLOW);
  w.col.addSphere(V3(tx, ty + 7, tz - 0.6), 3.6);
  // 위장망: 기둥 넷 위의 얼룩 천(지휘 천막과 발전기를 덮는다)
  const net = (x, z, sx, sz, ry, hgt) => {
    const y = H(x, z), F = frame(w, x, z, ry, y);
    F.box(0, hgt, 0, sx, 0.25, sz, CAMO, { mat: "std:corrug", tile: 3 });
    F.box(sx * 0.2, hgt + 0.2, -sz * 0.15, sx * 0.4, 0.12, sz * 0.5, CAMO2, NC);
    for (const u of [-1, 1]) for (const v of [-1, 1]) F.beam(u * (sx / 2 - 0.4), 0, v * (sz / 2 - 0.4), u * (sx / 2 - 0.4), hgt, v * (sz / 2 - 0.4), 0.22, 0x3a3c30, NC);
    return F;
  };
  const [nx, nz] = at(118), N1 = net(nx, nz, 15, 11, 30, 5.4);
  N1.box(-2.5, 0, 0, 7, 3.2, 5, OLIVE, { mat: "std:corrug", tile: 3 });                                    // 지휘 천막
  N1.box(-2.5, 3.2, 0, 7.4, 0.9, 2.2, 0x4a5040, NC);
  N1.box(4.2, 0, 1.5, 2.6, 2, 2, NAVY, { mat: "std:corrug", tile: 2 });                                    // 암호 장비 상자
  N1.box(4.2, 2, 1.5, 1.6, 0.14, 0.3, SKY, GLOW);
  const [mx, mz] = at(62), N2 = net(mx, mz, 12, 10, -24, 4.6);
  N2.box(0, 0, 0, 4.4, 2.2, 2.4, 0x4a5040, { mat: "std:corrug", tile: 2 });                               // 발전기
  N2.box(-3.8, 0, 1.6, 1.4, 1.5, 1.4, RUST, NC); N2.box(3.6, 0, -2, 1.6, 1.1, 2.4, WH2, NC);
  // 접이식 통신 철탑(벼랑 위로 머리만 내민다 — 멀리서 보이는 표적)과 채찍 안테나 숲
  const [ax, az] = at(14, R + 1), ay = H(ax, az);
  mast(w, K, ax, ay, az, 42, { color: 0x6a7078, light: SKY, group: 1, t: 0.36 });
  w.box(ax, ay + 39, az, 2.6, 0.5, 2.6, WH2, NC);
  for (const [a, h] of [[-12, 17], [-34, 21], [36, 15], [208, 19], [228, 14]]) {
    const [x, z] = at(a, R - 1), y = H(x, z);
    w.box(x, y, z, 0.9, 0.6, 0.9, 0x4a5040, NC);
    beam(w, [x, y + 0.6, z], [x + 0.6, y + h, z + 0.3], 0.14, 0x9aa0a8, NC);
    w.box(x + 0.6, y + h, z + 0.3, 0.3, 0.3, 0.3, SKY, GLOW);
    w.col.addCapsule(V3(x, y, z), V3(x + 0.6, y + h, z + 0.3), 0.3);
  }
  // 숨겨 둔 연합 정찰정(남쪽 벽 밑)과 보급 상자, 모래주머니 방벽
  const [vx, vz] = at(88, R - 3);
  shuttle(w, vx, H(vx, vz), vz, 250, 0.9, { color: WH2, color2: NAVY, glow: SKY, engine: SKY });
  [[140, 3, WH2], [146, 6, NAVY], [152, 2, OLIVE], [40, 4, OLIVE], [30, 2, WH2], [196, 3, NAVY]].forEach(([a, d, c], k) => { const [x, z] = at(a, R - d); w.box(x, H(x, z), z, 1.8, 1.3 + (k % 2) * 0.6, 1.8, c, { mat: "std:corrug", tile: 2, ry: a + k * 20 }); });
  for (let k = -4; k <= 4; k++) if (Math.abs(k) > 1) { const [x, z] = at(-90 + k * 9, R + 2); w.box(x, H(x, z) - 0.2, z, 4.4, 1.9, 1.5, k % 2 ? 0xb89468 : 0xa8845c, { mat: "std:concrete", tile: 2, ry: 90 - (-90 + k * 9) + 90 }); }
  // 분지 둘레의 낮은 하늘빛 표지등(가운데 터는 비어 있다)
  for (let k = 0; k < 6; k++) { const [x, z] = at(k * 60 + 30, 31); post(w, x, H(x, z), z, 1.4, SKY, 5); }
  // 벼랑 위 관측호: 북쪽 테두리에 흙자루로 두른 감시 초소
  const [ox, oz] = [cx - 46, cz - 34], oy = H(ox, oz);
  w.box(ox, oy - 0.3, oz, 5, 1.5, 5, 0xb89468, { mat: "std:concrete", tile: 2, ry: 20 });
  w.box(ox, oy + 1.2, oz, 3.4, 0.2, 3.4, CAMO, { ry: 20, col: false });
  w.cyl(ox, oy + 1.2, oz, 0.25, 1.6, WH2, NC); w.box(ox, oy + 2.8, oz, 1.8, 0.5, 0.5, 0x2c3138, { ry: 60, col: false });
}

// ── 북: 채석장과 레일건 포대 ────────────────────────────────
function quarry(w, K) {
  const { x: qx, z: qz, r: qr, y: qy } = QUARRY, H = (x, z) => height(x, z);
  // 잘라 낸 사암 블록 더미: 바닥 네 귀와 턱 위(가운데 60 m 는 비어 있다)
  const stack = (x, z, n, ry, s = 1) => { const y = H(x, z) - 0.2; for (let k = 0; k < n; k++) { const lv = k < 3 ? 0 : k < 5 ? 1 : 2, u = (lv === 0 ? k - 1 : lv === 1 ? k - 3.5 : 0) * 4.4 * s, c = Math.cos(ry * DEG), sn = Math.sin(ry * DEG); w.box(x + u * c, y + lv * 2.6 * s, z - u * sn, 4 * s, 2.6 * s, 3 * s, k % 2 ? STONE : STONE_D, { mat: "std:concrete", tile: 3, ry: ry + (k % 3 - 1) * 3 }); } };
  stack(qx - 26, qz - 26, 6, 20); stack(qx + 26, qz - 26, 5, -30); stack(qx - 27, qz + 25, 6, 80); stack(qx - 6, qz + 31, 3, 0, 0.9); stack(qx - 30, qz - 4, 3, 90, 0.9);
  // 임무 장치: 블록 절단기(와이어 톱) — 서쪽 벽 밑. 두 기둥 사이의 톱 틀과 반쯤 잘린 큰 돌
  const sx = qx - 29, sz = qz + 12, sy = H(sx, sz);
  for (const s of [-1, 1]) { w.box(sx, sy - 0.3, sz + s * 5.5, 1.8, 11, 1.8, IRON, PANEL); w.box(sx + 1, sy + 4, sz + s * 5.5, 0.12, 5, 0.9, RED, GLOW); }
  w.box(sx, sy + 10.4, sz, 2.4, 1.6, 13, BLK2, PANEL);
  w.box(sx, sy - 0.3, sz, 5, 6, 7, STONE, { mat: "std:concrete", tile: 3 });
  w.box(sx, sy + 5.7, sz, 0.14, 4.8, 0.14, 0xc8ccd4, NC); w.box(sx, sy + 5.7, sz, 5.2, 0.12, 0.3, 0x3a2c24, NC);
  w.cyl(sx + 2.4, sy + 10.4, sz - 5.5, 1.5, 1.2, HAZ, { mat: "paint", col: false });
  // 대형 데릭 기중기: 북쪽 테두리(메사 위)에 서서 팔을 구덩이 위로 뻗고 블록을 매달고 있다 — 멀리서 보이는 표적
  const cxx = qx + 6, czz = qz - (QUARRY.rim + 9), cy = H(cxx, czz), MH = 40, tip = [qx + 2, cy + 33, qz - 29];
  octa(w, cxx, cy - 0.5, czz, 5, 2.4, IRON, { mat: "std:panel" });
  beam(w, [cxx, cy + 1.8, czz], [cxx, cy + MH, czz], 2.4, BLK2);
  w.box(cxx, cy + 7, czz, 5, 4.4, 5, BLK, PANEL);
  w.box(cxx, cy + 9, czz + 2.56, 3.4, 1.2, 0.12, RED, GLOW);
  beam(w, [cxx, cy + 10, czz + 1], tip, 1.9, HAZ);                                                         // 팔(붐)
  beam(w, [cxx, cy + MH, czz], tip, 0.22, 0x15171b, NC);
  for (const [bx, bz] of [[-20, -8], [20, -8], [0, -22]]) beam(w, [cxx, cy + MH, czz], [cxx + bx, H(cxx + bx, czz + bz), czz + bz], 0.2, 0x15171b, NC);   // 버팀줄
  w.box(tip[0], qy + 13, tip[2], 0.14, tip[1] - qy - 13, 0.14, 0x15171b, NC);
  w.box(tip[0], qy + 8.6, tip[2], 5, 4.4, 4, STONE, { mat: "std:concrete", tile: 3, ry: 12 });             // 매달린 블록
  K.blink.add(cxx, cy + MH + 0.9, czz, RED, 0.6, 0); K.blink.add(tip[0], tip[1] + 0.9, tip[2], ORG, 0.45, 1);
  // 광석 운반차 둘(동쪽 벽 밑)과 운반로 어귀의 표지등, 테두리의 경고 등
  for (const [dx, dz, ry] of [[25, 15, 84], [26, -9, 96]]) { const x = qx + dx, z = qz + dz, F = frame(w, x, z, ry, H(x, z)); F.box(0, 1, 0, 8.4, 3, 4.4, BLK2, PANEL); F.box(-1, 4, 0, 5.6, 1.6, 4, STONE_D, NC); F.box(4.9, 1.2, 0, 1.6, 3.6, 3.6, IRON, NC); F.box(5.75, 3.4, 0, 0.12, 0.8, 3, RED, GLOW); for (const u of [-2.6, 2.6]) for (const v of [-2.2, 2.2]) F.cyl(u, 0, v, 1.1, 0.9, 0x1c1c1e, NC); }
  for (const a of [45, 135, 225, 315]) { const x = qx + Math.cos(a * DEG) * (QUARRY.rim + 8) * 1.2, z = qz + Math.sin(a * DEG) * (QUARRY.rim + 8) * 1.2; post(w, x, H(x, z), z, 3.2, ORG, 7); }
  for (const s of [-1, 1]) { const x = QUARRY.ramp[0] + s * 13, z = QUARRY.ramp[1] + s * 6; post(w, x, H(x, z), z, 3.2, ORG, 6); }

  // 레일건 포대(채석장 동쪽 메사 위): 팔각 포좌 + 포탑 + 연합 고원을 겨눈 46 m 쌍궤 포신 + 축전기 열
  const [rx, rz] = RAILGUN, ry0 = H(rx, rz), yaw = yawOf(-112 - rx, 128 - rz), R = frame(w, rx, rz, yaw, ry0), el = 0.42;
  octa(w, rx, ry0 - 0.6, rz, 11, 3.2, IRON, { mat: "std:panel" });
  w.cyl(rx, ry0 + 2.6, rz, 7, 2.2, BLK2, { mat: "paint", rt: 6 });
  R.box(-1, 4.8, 0, 13, 6.4, 9, BLK, { ...PANEL, tile: 5 });
  R.box(-6.5, 5.4, 0, 3, 8.6, 7, BLK2, PANEL);
  R.box(5.56, 7.6, 0, 0.12, 1.4, 7.4, RED, GLOW);
  const b0 = 8, L = 46, y0 = 8.4;
  for (const v of [-1.5, 1.5]) R.beam(2, y0 - 1, v, b0 + L * Math.cos(el), y0 + L * Math.sin(el), v, 1.5, GUN, { tw: 0.9 });
  for (let k = 0; k < 6; k++) { const d = 6 + k * 7.6, u = b0 + d * Math.cos(el) - 6, y = y0 + d * Math.sin(el) - 2.4; R.beam(u, y - 0.2, -2.6, u, y - 0.2, 2.6, 1.1, k % 2 ? DRED : IRON, NC); }
  R.beam(2, y0 - 0.6, 0, b0 + (L - 3) * Math.cos(el) - 6, y0 + (L - 3) * Math.sin(el) - 3.2, 0, 0.5, RED, { mat: "glow", col: false });
  K.blink.add(R.X(b0 + L * Math.cos(el) - 5, 0), ry0 + y0 + L * Math.sin(el) - 0.4, R.Z(b0 + L * Math.cos(el) - 5, 0), RED, 0.6, 1);
  // 축전기 열과 굵은 전선(포좌 뒤)
  for (let k = 0; k < 4; k++) {
    const u = -19 - (k >> 1) * 7, v = (k % 2 ? 1 : -1) * 6, x = R.X(u, v), z = R.Z(u, v), y = H(x, z) - 0.4;
    w.cyl(x, y, z, 2.3, 7.5, IRON, { mat: "std:panel", tile: 4 });
    w.cyl(x, y + 7.5, z, 1.5, 1.2, DRED, { ...GLOW });
    w.pipe(x, y + 1, z, R.X(-8, v * 0.4), ry0 + 1.2, R.Z(-8, v * 0.4), 0.4, 0x15171b, NC);
  }
  mast(w, K, R.X(-22, -15), H(R.X(-22, -15), R.Z(-22, -15)), R.Z(-22, -15), 22, { group: 0 });
  for (const a of [40, 140, 220, 320]) { const x = rx + Math.cos((a - yaw) * DEG) * 17, z = rz + Math.sin((a - yaw) * DEG) * 17; post(w, x, H(x, z), z, 2.2, RED, 5); }
}

// ── 바깥 고리의 바위: 메사 위 후두, 넓어진 협곡 벽 밑 낙석(비행로·구역은 피한다) ──
function rocks(w) {
  const r = w.rand, COL = [0xc9703f, 0xe0a070, 0xb85a36];
  const CLEAR = [[...ZONE.wreck, 60], [...ZONE.dam, 56], [DAM_X + 4, canyonZ(DAM_X), 62], [...ZONE.post, 52], [QUARRY.x, QUARRY.z, 74], [RAILGUN[0], RAILGUN[1], 34], [-304, canyonZ(-304), 40]];
  const ok = (x, z, m) => { for (const [cx, cz, cr] of CLEAR) if (Math.hypot(x - cx, z - cz) < cr + m) return false; return laneD(x, z) > 15 + m; };
  let n = 0;
  for (let t = 0; t < 900 && n < 30; t++) {
    const x = (r() * 2 - 1) * 304, z = (r() * 2 - 1) * 304, h = 7 + r() * 12, rad = 1.5 + r() * 1.7;
    if (Math.max(Math.abs(x), Math.abs(z)) < 232) continue;
    const y = height(x, z);
    if (y < 24 || y > 60 || Math.abs(height(x + 6, z) - y) + Math.abs(height(x, z + 6) - y) > 1.5 || !ok(x, z, rad + 3)) continue;
    hoodoo(w, x, z, h, rad, [COL[n % 3], COL[(n + 1) % 3], 0xf0c79a]); n++;
  }
  for (const [x0, x1] of [[-300, -228], [228, 276]]) for (let x = x0; x <= x1; x += 9) for (const sd of [-1, 1]) {
    if (r() < 0.4) continue;
    const p = canyonPoint(x + r() * 6, sd * (canyonHW(x) + 1 + r() * 4)), s = 1.4 + r() * 2.4;
    if (Math.hypot(p[0] - C(WRECK_X)[0], p[1] - C(WRECK_X)[1]) < 62 && sd < 0 && Math.abs(x - WRECK_X) < 30) continue;   // 수송기 자리
    if (x > 228 && sd < 0) continue;                                                                           // 송수관 자리
    boulder(w, p[0], height(p[0], p[1]) + s * 0.25, p[1], s * (1 + r() * 0.5), s * 0.8, s, COL[((x | 0) & 255) % 3], { ry: r() * 180 });
  }
  for (let k = 0; k < 14; k++) {
    const z = 236 + r() * 62, sd = k % 2 ? 1 : -1, x = sideSX(z) + sd * (sideSHW(z) + 1 + r() * 3), s = 1.3 + r() * 2;
    if (Math.abs(z - POST_Z) < 30) continue;
    boulder(w, x, height(x, z) + s * 0.25, z, s * (1 + r() * 0.5), s * 0.8, s, COL[k % 3], { ry: r() * 180 });
  }
}

export function outer(w, K) {
  graveyard(w, K); dam(w, K); listeningPost(w, K); quarry(w, K);
  rocks(w);
  lanes(w);
}
