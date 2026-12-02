// 설원 통신기지 · 바깥 고리(확장, 반경 250 → 340)의 새 구역 넷과 주 비행로 유도등
//  북서 오로라 관측소 — 빙붕 북쪽 끝 곶(22 m). 에이아의 신호가 전리층에 남긴 흔적을 처음 잡아낸 곳. 이오노존데 주탑(72 m)과 안테나 숲, 기둥 위 연구동
//  북동 빙하 추락지   — 산에서 흘러내린 빙하 혀 끝. 신호를 실어 나르던 연합 폭격기가 얼음 비탈에 배를 깔고 미끄러져 멈췄다. 꼬리날개가 멀리서 보이는 표지
//  남동 디젤 발전소   — 백설 시 난방과 기지 전력을 대는 발전소. 다진 단 위의 발전기 홀, 배기 굴뚝 둘(52 m), 둑을 두른 연료 주머니, 변전 갠트리
//  남서 피오르 쇄빙선 — 호수 서쪽에서 빙붕을 끊고 바다로 나가는 피오르. 보급을 싣고 들어오던 쇄빙선이 만 어귀에 갇혔다. 해협은 얼음 아치 밑으로 지난다
// 구역 가운데(지름 60 m 이상, 지상~40 m)는 비워 두고 구조물은 가장자리에. 임무 장치는 모양만 있다(로직은 돌파 작전 개편 때)
// 기존 배치가 흔들리지 않게 w.rand 는 쓰지 않는다(hash 로 흩뿌린다). 불빛은 모두 꺼지지 않는 등이다(깜빡이지 않는다)
import { lane } from "./lanes.js";
import { M, V3, beam, Rig, G, dome, octa, ball, ring, hash, SNOW, SNOW_SH, ICE, ICE_D, CONC, CONC2, STEEL, DARK, INK, HULL, HULL2, OLIVE, ORG, RED, AMB, WARM, CYA, CYA2 } from "./frost-kit.js";
import { AUR, GLA, PLANT, BAY, FJORD, glacierAt } from "./frost-terrain.js";

// 구역 중심(작전 구역 목록 strikezones.js 와 같은 좌표) — 가운데는 열린 터
export const ZONE = { aurora: [-110, -272], glacier: [266, -264], plant: [258, 248], fjord: [-236, 244] };

// ── 주 비행로 중심선 [x, z] (폭 22 m) ──
export const LANES = [
  // 바깥 순환로: 북 → 동 → 남 → 서
  [[-110, -272], [-30, -294], [80, -294], [180, -284], [266, -264]],
  [[266, -264], [302, -190], [306, -110], [302, 0], [302, 120], [292, 196], [258, 248]],
  [[258, 248], [180, 292], [40, 296], [-100, 292], [-196, 280], [-236, 244]],
  [[-236, 244], [-290, 170], [-294, 40], [-292, -100], [-262, -196], [-196, -250], [-110, -272]],
  // 안쪽에서 구역으로 가는 길: 신호탑 언덕 → 관측소, 포대 고지 → 빙하, 대피소 → 발전소, 호수 → 해협 → 만, 철교 서쪽 → 빙붕 → 만
  [[-40, -206], [-76, -240], [-110, -272]],
  [[206, -196], [236, -232], [266, -264]],
  [[205, 166], [232, 206], [258, 248]],
  [[-76, 198], [-120, 196], [-160, 211], [-206, 234], [-236, 244]],
  [[-206, 64], [-238, 140], [-250, 206], [-236, 244]],
];
const SEGS = [];
for (const L of LANES) for (let i = 0; i < L.length - 1; i++) SEGS.push([L[i], L[i + 1]]);
const segDist = (x, z, [a, b]) => { const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz))); return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t); };
// 흩뿌림 소품(나무·바위)이 피해야 하는 곳: 새 구역과 주 비행로
export function outerKeep(x, z, m = 0) {
  for (const k in ZONE) if (Math.hypot(x - ZONE[k][0], z - ZONE[k][1]) < 78 + m) return true;
  for (const s of SEGS) if (segDist(x, z, s) < 14 + m) return true;
  return false;
}

const GL = { mat: "glow", col: false }, NC = { mat: "paint", col: false }, NS = { col: false, ao: false }, CO = { mat: "std:concrete", tile: 4 }, PN = { mat: "std:panel", tile: 4 };
const LAMP = 0xdcecff;
// 붙박이 표지등
const beacon = (w, x, y, z, r = 0.5, c = RED) => ball(w, x, y, z, r, c);
// 작업등 기둥: 꺼지지 않는 등 하나와 바닥의 빛 웅덩이
function mast(w, x, z, h = 10, color = LAMP, k = 0.34) {
  const y = w.h(x, z);
  w.box(x, y - 0.3, z, 0.3, h + 0.3, 0.3, DARK, { mat: "paint", col: false, ao: false });
  w.box(x, y + h, z, 1.6, 0.26, 0.7, color, GL);
  w.pool(x, y + 0.05, z, h * 1.8, color, k);
}
// 눈 더미(충돌 없음)
const heap = (w, x, z, rx, ry, rz, c = SNOW) => w.mesh(G.ico(), M(x, w.h(x, z) + ry * 0.2, z, rx, ry, rz, 0, hash(x, z) * 360, 0), c, "std");

// ── 북서: 오로라 관측소. 임무 장치 = 이오노존데 주탑(전리층 탐측 안테나) ──
function aurora(w) {
  const Y = AUR.y, [cx, cz] = ZONE.aurora;
  // 안테나 숲: 곶 북쪽에 늘어선 쌍극자 기둥(18 m) 다섯 줄 × 셋 — 기둥 사이 14 m 로 낮게 빠져나갈 수 있다
  for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) {
    if (i === 2 && j === 1) continue;                                    // 가운데는 주탑 자리
    const x = -166 + i * 26, z = -306 - j * 15, y = w.h(x, z) - 0.3;
    w.pipe(x, y, z, x, y + 18, z, 0.22, HULL2);
    beam(w, [x - 7, y + 16, z], [x + 7, y + 16, z], 0.18, HULL, { col: false });
    beam(w, [x, y + 12, z - 5], [x, y + 12, z + 5], 0.16, HULL, { col: false });
    for (const s of [-1, 1]) w.box(x + s * 7, y + 15.6, z, 0.5, 0.8, 0.5, INK, NC);
    if (j === 0) beacon(w, x, y + 18.4, z, 0.32, RED);
  }
  // 주탑: 줄로 버틴 72 m 돛대, 꼭대기에서 네 갈래로 늘어진 역V 안테나, 중간의 청록 링 — 멀리서 관측소를 알아보는 표지
  const tx = -114, tz = -321, ty = w.h(tx, tz) - 0.3;
  w.box(tx, ty - 1, tz, 5, 2.6, 5, CONC, CO);
  for (let k = 0; k < 8; k++) w.box(tx, ty + 1.6 + k * 9, tz, 1.4, 9, 1.4, k % 2 ? ORG : 0xf2f4f8, { mat: "paint" });
  for (const [ax, az] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    beam(w, [tx, ty + 73, tz], [tx + ax * 24, w.h(tx + ax * 24, tz + az * 12) + 0.5, tz + az * 12], 0.12, 0x9aa6b8, { col: false });       // 역V 안테나 줄
    w.box(tx + ax * 24, w.h(tx + ax * 24, tz + az * 12) - 0.4, tz + az * 12, 1.2, 1.4, 1.2, DARK, NC);
  }
  for (const h of [30, 56]) for (const [ax, az] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) beam(w, [tx, ty + h, tz], [tx + ax * 30, w.h(tx + ax * 30, tz + az * 30) + 0.4, tz + az * 30], 0.08, 0x6a7486, { col: false });   // 버팀줄
  ring(w, tx, ty + 46, tz, 4.2, 0.35, CYA, { pitch: 90 });
  ring(w, tx, ty + 46.6, tz, 4.6, 0.12, CYA2, { pitch: 90 });
  beacon(w, tx, ty + 74.2, tz, 0.8, RED); beacon(w, tx, ty + 38, tz, 0.5, RED);
  w.box(tx + 4, ty, tz + 4, 4.4, 2.6, 3, 0x3f4a58, PN);                   // 송신기 함
  w.box(tx + 4, ty + 2.6, tz + 4, 4.8, 0.4, 3.4, SNOW, NS);
  w.pool(tx, ty + 0.1, tz, 16, CYA, 0.26);
  // 연구동: 기둥 위에 올린 주황 2층 모듈 둘(눈이 밑으로 빠지게), 지붕의 레이돔과 전천 카메라
  const bx = -160, bz = -262, by = w.h(bx, bz);
  for (const [dz, L] of [[-10, 26], [8, 18]]) {
    for (const u of [-L / 2 + 2, 0, L / 2 - 2]) for (const s of [-3.5, 3.5]) w.box(bx + s, by - 0.4, bz + dz + u, 0.5, 3.4, 0.5, STEEL, { mat: "paint" });
    w.box(bx, by + 3, bz + dz, 9, 6.4, L, ORG, { mat: "std:panel", tile: 3 });
    w.box(bx, by + 9.4, bz + dz, 9.6, 0.6, L + 0.6, SNOW, NS);
    for (const yy of [4.6, 7.6]) for (let u = -L / 2 + 3; u < L / 2 - 1; u += 3.4) w.box(bx + 4.55, by + yy, bz + dz + u, 0.1, 1.1, 1.8, WARM, GL);
  }
  dome(w, bx, by + 10, bz - 14, 3.4, 0xf2f4f8);
  w.box(bx, by + 10, bz + 6, 1.2, 1.2, 1.2, DARK, NC); w.sph(bx, by + 11.4, bz + 6, 0.9, 0x8fd8ff, { mat: "glow", col: false });
  w.box(bx + 6.4, by, bz - 1, 3.6, 3, 2, STEEL, { mat: "paint" });       // 계단 탑
  mast(w, bx + 12, bz + 18, 9); mast(w, bx + 12, bz - 22, 9);
  // 연료 탱크와 설상차(가장자리 엄폐물)
  for (const [x, z] of [[-152, -238], [-142, -236]]) { w.cyl(x, w.h(x, z), z, 2.2, 4.6, 0xd8dde4, { mat: "paint" }); w.cyl(x, w.h(x, z) + 4.6, z, 2.3, 0.3, SNOW, NS); }
  const sx = -70, sz = -248, sy = w.h(sx, sz);
  w.box(sx, sy + 0.8, sz, 3.4, 2.4, 6, ORG, { mat: "paint", ry: 30 }); w.box(sx, sy, sz, 3.8, 1, 6.6, INK, { ry: 30 });
  w.box(sx, sy + 3.2, sz, 3.5, 0.3, 4.4, SNOW, { ...NS, ry: 30 });
  for (const [x, z, r] of [[-82, -244, 4], [-140, -300, 3.5], [-64, -300, 4.2], [-172, -290, 3]]) heap(w, x, z, r, 1.3, r * 0.7, SNOW_SH);
  void cx; void cz; void Y;
}

// ── 북동: 빙하 추락지. 임무 장치 = 폭탄창에서 끌어낸 신호 기록 화물과 인양 삼각대 ──
// 빙하 좌표: u = 북동쪽(산 쪽) 축, v = 옆(남동 +). 월드 [x, z]
const GP = (u, v) => [GLA[0] + (u + v) * Math.SQRT1_2, GLA[1] + (v - u) * Math.SQRT1_2];
// 1.35 배로 키운 조립대(폭격기 크기 — 몸통 지름 8.6 m, 꼬리날개 높이 20 m 남짓)
function big(r, k = 1.35) {
  const S = (a) => a.map((q) => q * k);
  return {
    box(u, y, v, su, sy, sv, c, o) { r.box(u * k, y * k, v * k, su * k, sy * k, sv * k, c, o); return this; },
    pipe(a, b, rr, c, o) { r.pipe(S(a), S(b), rr * k, c, o); return this; },
    P: (u, y, v) => r.P(u * k, y * k, v * k),
  };
}
function glacier(w) {
  // 폭격기: 몸통은 비탈을 가로질러(v 방향) 누웠다. 날개 뒤에서 부러졌고, 아래쪽 날개는 떨어져 나가 옆에 박혔다
  const [bx, bz] = GP(58, 4), by = w.h(bx, bz);
  const g = big(new Rig(w, bx, by + 2, bz, 0, 45, 17));                   // 로컬 x = u(오르막), z = v
  const WH = 0xdfe5ec, BAND = 0x2f5fa8;
  g.pipe([0, 1.8, -24], [0, 1.8, 2], 3.2, WH).pipe([0, 1.8, 2], [0, 1.4, 6], 2.8, HULL);
  g.pipe([0, 2.2, -24], [0, 1.6, -29], 2.6, WH, { col: false }).box(0, 2.6, -28.8, 3.6, 2, 2.4, 0x26303c, { col: false });   // 기수와 조종석 창
  g.box(0, 1.8, -12, 6.6, 0.9, 1.4, BAND, { col: false }).box(0, 1.8, -2, 6.6, 0.9, 1.4, BAND, { col: false });
  // 부러진 뒷몸통(조금 비틀려 떨어져 있다)과 꼬리날개 — 멀리서 보이는 표지, 꼭대기에 꺼지지 않는 붉은 등
  const t = big(new Rig(w, ...((p) => [p[0], w.h(p[0], p[1]) + 1.8, p[1]])(GP(54, 27)), 0, 62, 15));
  t.pipe([0, 1.6, -6], [0, 2.4, 10], 2.6, WH).box(0, 8.4, 9, 0.8, 12, 5.6, WH).box(0, 13.4, 10.6, 0.9, 1.8, 3.2, BAND, { col: false });
  t.box(0, 3, 10, 14, 0.5, 3.6, WH);
  const tp = t.P(0, 14.6, 10.8); beacon(w, tp.x, tp.y, tp.z, 0.6, RED);
  // 위쪽 날개(그대로 붙어 얼음에 기댔다)와 엔진 둘
  g.box(14, 0.4, -8, 26, 0.8, 7, WH).box(25, 0.6, -8, 4, 0.6, 7.6, BAND, { col: false });
  for (const u of [9, 19]) g.pipe([u, -0.4, -12.6], [u, -0.4, -4], 1.2, HULL2).box(u, -0.4, -12.8, 0.4, 1.6, 1.6, INK, { col: false });
  // 떨어져 나간 아래쪽 날개: 빙하 옆구리에 비스듬히 박혔다
  const [wx, wz] = GP(30, -44), wy = w.h(wx, wz);
  big(new Rig(w, wx, wy + 1.2, wz, -24, 20, 8)).box(0, 0, 0, 24, 0.8, 7, WH).box(-8, -1, -2, 3.2, 2.4, 6, HULL2).box(10, 0.1, 0, 3, 0.6, 7.4, BAND, { col: false });
  // 미끄러진 자국: 오르막 쪽으로 이어지는 검은 홈 줄과 흩어진 파편
  for (let k = 0; k < 9; k++) { const [x, z] = GP(84 + k * 12, 2 + Math.sin(k) * 3); w.box(x, w.h(x, z) - 0.15, z, 5.5, 0.3, 11, 0x41526a, { ...NS, ry: 45 }); }
  for (let k = 0; k < 10; k++) {
    const u = 30 + hash(k, 3) * 90, v = (hash(k, 7) - 0.5) * 70, [x, z] = GP(u, v);
    if (Math.hypot(x - ZONE.glacier[0], z - ZONE.glacier[1]) < 36) continue;
    w.box(x, w.h(x, z) - 0.4, z, 2 + hash(k, 1) * 3, 1 + hash(k, 2) * 1.4, 1.5 + hash(k, 4) * 2, k % 3 ? HULL : WH, { ry: hash(k, 5) * 180, rx: 14, mat: "paint" });
  }
  // 임무 장치: 뜯긴 폭탄창 아래로 끌어낸 신호 기록 화물(청록으로 빛나는 통)과 인양 삼각대·윈치 썰매
  const [cx, cz] = GP(40, 10), cy = w.h(cx, cz);
  octa(w, cx, cy - 0.2, cz, 1.9, 4.2, 0x2a3442, { mat: "metal" });
  octa(w, cx, cy + 1.4, cz, 2, 0.8, CYA, { mat: "glow", col: false });
  for (let k = 0; k < 3; k++) { const a = (k * 120 + 15) * Math.PI / 180; beam(w, [cx + Math.cos(a) * 6, w.h(cx + Math.cos(a) * 6, cz + Math.sin(a) * 6) - 0.2, cz + Math.sin(a) * 6], [cx, cy + 9.4, cz], 0.36, ORG); }
  w.pipe(cx, cy + 9.4, cz, cx, cy + 4, cz, 0.06, INK, { col: false });
  beacon(w, cx, cy + 9.9, cz, 0.45, AMB);
  w.pool(cx, cy + 0.1, cz, 13, CYA, 0.3);
  const [kx, kz] = GP(30, 18), ky = w.h(kx, kz);
  w.box(kx, ky, kz, 3, 1.6, 5, OLIVE, { ry: 30, mat: "paint" }); w.box(kx, ky + 1.6, kz, 3.2, 0.3, 5.2, SNOW, { ...NS, ry: 30 });
  // 구조대 천막 둘과 작업등(구역 가장자리)
  for (const [u, v] of [[-26, -34], [-14, -40]]) { const [x, z] = GP(u, v), y = w.h(x, z); w.box(x, y, z, 4, 2.2, 6, 0xc23a2a, { ry: 45, mat: "paint" }); w.box(x, y + 2.2, z, 2.4, 0.9, 6.2, 0xa8301f, { ry: 45, col: false }); w.box(x + 0.4, y + 0.6, z - 2.6, 1, 1.2, 0.1, WARM, { ...GL, ry: 45 }); }
  for (const [u, v] of [[-30, 30], [24, -32], [34, 32]]) { const [x, z] = GP(u, v); mast(w, x, z, 10); }
  for (const [u, v, r] of [[-40, 0, 4], [10, 40, 5], [-8, -44, 3.6]]) { const [x, z] = GP(u, v); heap(w, x, z, r, 1.4, r * 0.8); }
  // 빙하 가장자리의 얼음 덩어리(측퇴석)
  for (let k = 0; k < 14; k++) {
    const s = k % 2 ? 1 : -1, u = -30 + k * 11, hw = 62 + u * 0.12, [x, z] = GP(u, s * (hw - 6 + hash(k, 9) * 8)), y = w.h(x, z), r = 2.4 + hash(k, 11) * 2.6;
    w.mesh(G.ico0(), M(x, y + r * 0.3, z, r * 1.2, r * 0.9, r, hash(k, 2) * 30, hash(k, 4) * 360, 0), k % 3 ? ICE : ICE_D, "paint");
    w.col.addSphere(V3(x, y + r * 0.3, z), r * 0.8);
  }
  void glacierAt;
}

// ── 남동: 디젤 발전소. 임무 장치 = 변전 갠트리(애자 끝이 청록으로 빛나는 철골 문) ──
function plant(w) {
  const Y = PLANT.y;
  // 발전기 홀: 남동 가장자리, 지붕의 환기 탑과 출입문 빛
  w.box(300, Y - 0.5, 302, 46, 13, 16, 0x6c7684, { mat: "std:corrug", tile: 3 });
  w.box(300, Y + 12.5, 302, 47, 0.7, 17, SNOW, NS);
  for (const u of [-14, 0, 14]) { w.box(300 + u, Y + 13, 302, 4, 3, 4, STEEL, PN); w.box(300 + u, Y + 16, 302, 4.4, 0.4, 4.4, SNOW, NS); }
  for (const u of [-16, -4, 8]) w.box(300 + u, Y + 0.3, 293.9, 6, 6, 0.2, 0x2a3038, NC);
  for (const u of [-16, -4, 8]) w.box(300 + u, Y + 6.6, 293.8, 6.4, 0.3, 0.1, WARM, GL);
  w.pool(292, Y + 0.1, 290, 18, WARM, 0.34);
  // 배기 굴뚝 둘(52 m): 그을린 꼭대기 띠와 꺼지지 않는 붉은 등 — 멀리서 보이는 표지
  for (const [x, z] of [[318, 282], [326, 266]]) {
    w.cyl(x, Y - 0.5, z, 3.4, 4, CONC2, CO);
    w.cyl(x, Y + 3.5, z, 2, 48.5, 0xc9ced6, { mat: "paint", rt: 1.6 });
    for (const h of [18, 38]) w.cyl(x, Y + h, z, 1.9, 2.2, 0xd2452e, { mat: "paint", col: false, rt: 1.8 });
    w.cyl(x, Y + 48, z, 1.7, 4, 0x24262c, { mat: "paint", col: false });
    for (const s of [-1, 1]) { beacon(w, x + s * 1.8, Y + 52.4, z, 0.45); beacon(w, x + s * 2.1, Y + 30, z, 0.4); }
    w.pipe(x - 2, Y + 8, z + 2, 304, Y + 9, 296, 0.8, STEEL);              // 홀에서 굴뚝으로 가는 배기관
  }
  // 연료 주머니 넷: 흙 둑을 두른 고무 주머니(서쪽 가장자리)
  for (let i = 0; i < 4; i++) {
    const x = 214 + (i % 2) * 22, z = 282 + Math.floor(i / 2) * 16;
    for (const [dx, dz, sx, sz] of [[0, -6.6, 20, 1.6], [0, 6.6, 20, 1.6], [-10, 0, 1.6, 14.8], [10, 0, 1.6, 14.8]]) w.box(x + dx, Y - 0.5, z + dz, sx, 2.1, sz, 0xb8c2d2, { mat: "std" });
    w.mesh(G.hemi(), M(x, Y - 0.2, z, 8, 2.4, 5), 0x262b26, "paint");
    w.col.addBox(V3(x, Y + 0.8, z), V3(7, 1.2, 4.4));
    w.mesh(G.hemi(), M(x + 1, Y + 1.9, z, 5, 0.5, 3, 0, 20, 0), SNOW, "std");
    w.box(x, Y + 0.4, z - 5.6, 0.4, 0.4, 0.4, ORG, GL);
  }
  // 주황 연료관: 주머니에서 홀로
  w.pipe(214, Y + 1.4, 296, 270, Y + 1.4, 296, 0.35, ORG, { col: false });
  w.pipe(270, Y + 1.4, 296, 277, Y + 1.4, 300, 0.35, ORG, { col: false });
  // 변전 갠트리(임무 장치): 변압기 둘 위에 선 철골 문, 애자 끝의 청록 빛
  const gx = 318, gz = 232;
  for (const dz of [-6, 6]) { w.box(gx - 3, Y, gz + dz, 6, 5, 5, 0x5c6a54, { mat: "paint" }); for (let k = 0; k < 5; k++) w.box(gx - 6.2, Y + 0.6, gz + dz - 2 + k, 0.4, 3.8, 0.3, 0x3c4a38, NC); w.box(gx - 3, Y + 5, gz + dz, 6.4, 0.4, 5.4, SNOW, NS); }
  for (const dz of [-12, 12]) for (const dx of [-8, 4]) w.box(gx + dx, Y, gz + dz, 1, 16, 1, HULL2, { mat: "paint" });
  for (const dx of [-8, 4]) { beam(w, [gx + dx, Y + 16, gz - 12.5], [gx + dx, Y + 16, gz + 12.5], 0.9, HULL2); }
  for (const dz of [-8, 0, 8]) for (const dx of [-8, 4]) { w.box(gx + dx, Y + 16.4, gz + dz, 0.5, 2, 0.5, 0x9aa6b8, NC); beacon(w, gx + dx, Y + 18.6, gz + dz, 0.35, CYA2); }
  for (const dz of [-8, 0, 8]) beam(w, [gx - 8, Y + 18.4, gz + dz], [gx + 4, Y + 18.4, gz + dz], 0.08, INK, { col: false });
  for (const dz of [-8, 0, 8]) beam(w, [gx - 8, Y + 18.4, gz + dz], [gx - 60, Y + 14, gz - 40 + dz], 0.07, INK, { col: false });   // 백설 시로 가는 송전선
  w.pool(gx - 2, Y + 0.1, gz, 14, CYA, 0.24);
  // 냉각기 줄(동쪽 가장자리)
  for (let k = 0; k < 4; k++) { const z = 196 + k * 9; w.box(326, Y, z, 7, 3.4, 7, 0x7d8693, PN); w.cyl(326, Y + 3.4, z, 2.6, 0.5, INK, { col: false }); w.box(326, Y + 3.9, z, 7.2, 0.3, 7.2, SNOW_SH, NS); }
  // 유조 트럭 둘(구역 북서 가장자리)
  for (const [x, z, ry] of [[228, 222, 30], [218, 238, 40]]) {
    const r = new Rig(w, x, w.h(x, z), z, 0, ry, 0);
    r.box(0, 1.6, -4.6, 2.6, 2.4, 2.6, OLIVE).pipe([0, 2, -2.6], [0, 2, 5], 1.3, 0xc8ccd2).box(0, 0.6, 1, 2.4, 0.8, 11, INK, { col: false }).box(0, 3.2, 1, 2.2, 0.3, 7, SNOW, { col: false });
  }
  // 백설 시로 가는 난방 온수관: 낮은 받침 위(비행로 옆 14 m)
  for (let k = 0; k <= 8; k++) {
    const t = k / 8, x = 244 + (219 - 244) * t, z = 236 + (172 - 236) * t, y = w.h(x, z);
    w.box(x, y - 0.3, z, 0.4, 2.3, 0.4, STEEL, { mat: "paint", col: false });
    if (k < 8) { const x2 = 244 + (219 - 244) * (k + 1) / 8, z2 = 236 + (172 - 236) * (k + 1) / 8; w.pipe(x, y + 2.2, z, x2, w.h(x2, z2) + 2.2, z2, 0.45, 0x8f9aa8, { col: false }); w.box((x + x2) / 2, y + 2.6, (z + z2) / 2, 0.9, 0.25, 4, SNOW, { ...NS, ry: 21 }); }
  }
  mast(w, 236, 270, 11, WARM); mast(w, 288, 222, 11); mast(w, 300, 270, 11);
  for (const [x, z, r] of [[230, 262, 3.6], [292, 210, 3], [250, 286, 4]]) heap(w, x, z, r, 1.2, r * 0.7, SNOW_SH);
}

// ── 남서: 피오르 쇄빙선. 임무 장치 = 앞갑판 크레인(붐이 얼음 위로 뻗어 컨테이너를 매단 채 멈췄다) ──
function fjord(w) {
  // 배는 만 어귀에서 뱃머리를 안쪽(북동)으로 둔 채 얼어붙었다. 뒷부분은 비행 경계 밖
  const [p0, p1] = [FJORD.point(0.37), FJORD.point(0.43)], yaw = Math.atan2(p0[0] - p1[0], p0[1] - p1[1]) * 180 / Math.PI;
  const sx = -306, sz = 290, s = new Rig(w, sx, 0, sz, 0, yaw, 0);   // 로컬 +z = 뱃머리 쪽
  const HR = 0xb8322a, HD = 0x8c241e, WHT = 0xeef0f2;
  // 선체: 아래로 좁아지는 세 단, 쐐기 모양 뱃머리
  s.box(0, 2.6, 0, 17, 7.6, 62, HR).box(0, -1.4, 0, 13, 3, 60, HD, { col: false }).box(0, 7, 0, 17.4, 1.2, 62.4, 0x1c2026, { col: false });
  s.box(0, 3.4, 36, 12, 9, 12, HR, { ry: 0 }).box(0, 3.8, 43, 7, 8.4, 6, HR).box(0, 7.4, 37.6, 12.4, 1, 13, 0x1c2026, { col: false });
  s.box(0, 1, 46, 3, 5, 4, HD, { rx: -20 });
  s.box(0, 5.2, 31.4, 17.6, 0.9, 0.5, WHT, { col: false });
  for (let k = 0; k < 9; k++) s.box(8.62, 5, -24 + k * 6, 0.1, 0.9, 0.9, WARM, { mat: "glow", col: false }).box(-8.62, 5, -24 + k * 6, 0.1, 0.9, 0.9, WARM, { mat: "glow", col: false });
  // 상부 구조(가운데 뒤쪽): 흰 3층 선교, 굴뚝, 돛대
  s.box(0, 11.5, -10, 14, 8, 18, WHT, { mat: "std:panel", tile: 3 }).box(0, 17.5, -6, 12, 4, 9, WHT).box(0, 17.6, -1.4, 12.2, 1.4, 0.2, 0x8fd8ff, { mat: "glow", col: false });
  s.box(0, 19.8, -6, 12.6, 0.5, 9.6, SNOW, { col: false }).box(0, 15.6, -10, 14.4, 0.5, 18.4, SNOW, { col: false });
  s.box(0, 19.5, -18, 5, 8, 6, HR).box(0, 23.6, -18, 5.2, 1.2, 6.2, INK, { col: false });
  s.pipe([0, 20, -4], [0, 32, -4], 0.35, HULL).box(0, 28, -4, 6, 0.3, 0.3, HULL, { col: false });
  const mt = s.P(0, 32.5, -4); beacon(w, mt.x, mt.y, mt.z, 0.55, RED);
  // 헬기 갑판(뒤)
  s.box(0, 7.6, -27, 16, 0.4, 12, 0x3c4450, { col: false }).box(0, 8.05, -27, 6, 0.06, 6, 0xf3c22c, { col: false, ao: false });
  // 앞갑판 크레인(임무 장치): 받침 기둥, 왼쪽 얼음 위로 뻗은 붐, 매달린 주황 컨테이너
  const C = [0, 7.6, 22];
  s.box(C[0], C[1], C[2], 3.4, 7, 3.4, 0xf3c22c).box(0, C[1] + 7, C[2], 4.4, 3, 5, 0xf3c22c);
  s.beam([0, C[1] + 9, C[2]], [-26, C[1] + 16, C[2] + 6], 1.1, 0xf3c22c);
  s.beam([-26, C[1] + 16, C[2] + 6], [-26, C[1] + 6, C[2] + 6], 0.1, INK, { col: false });
  s.box(-26, C[1] + 3.4, C[2] + 6, 2.44, 2.6, 6, 0xe0661e);
  const ck = s.P(-26, C[1] + 16.6, C[2] + 6); beacon(w, ck.x, ck.y, ck.z, 0.45, AMB);
  const cp = s.P(-26, 0, C[2] + 6); w.pool(cp.x, 0.1, cp.z, 12, WARM, 0.3);
  // 배 둘레의 깨진 얼음 판(엄폐물)과 눌려 솟은 얼음 줄
  for (let k = 0; k < 16; k++) {
    const side = k % 2 ? 1 : -1, v = -28 + (k >> 1) * 9, p = s.P(side * (10.5 + hash(k, 1) * 4), 0, v), r = 1.6 + hash(k, 2) * 1.8;
    w.mesh(G.ico0(), M(p.x, 0.2, p.z, r * 1.5, r * 0.6, r, (hash(k, 3) - 0.5) * 50, hash(k, 4) * 360, (hash(k, 5) - 0.5) * 40), k % 3 ? ICE : 0xd4ecf8, "paint");
    if (r > 2.4) w.col.addSphere(V3(p.x, 0.2, p.z), r * 0.55);
  }
  // 만 가장자리(벼랑 밑)의 얼음 덩어리
  for (let k = 0; k < 10; k++) {
    const t = 0.18 + k * 0.025, [x, z] = FJORD.point(t), [dx, dz] = FJORD.dir(t), side = k % 2 ? 1 : -1, hw = 18 + 40 * Math.exp(-((Math.hypot(x - BAY[0], z - BAY[1]) / 62) ** 2));
    const px = x - dz * side * (hw - 4), pz = z + dx * side * (hw - 4), r = 2 + hash(k, 8) * 2;
    w.mesh(G.ico0(), M(px, w.h(px, pz) + r * 0.2, pz, r * 1.3, r, r * 1.1, hash(k, 1) * 30, hash(k, 2) * 360, 0), k % 3 ? ICE_D : ICE, "paint");
    w.col.addSphere(V3(px, w.h(px, pz) + r * 0.2, pz), r * 0.75);
  }
  // 해협의 얼음 아치: 양쪽 벼랑 위를 잇는 천연 다리(밑으로 20 m 넘게 빈다 — 선택 경로가 아니라 주 비행로가 그 밑을 지난다)
  {
    const t = 0.13, [x, z] = FJORD.point(t), [dx, dz] = FJORD.dir(t), hw = 30;
    const ax = x - dz * hw, az = z + dx * hw, bx = x + dz * hw, bz = z - dx * hw;
    arch(w, ax, az, bx, bz, Math.min(w.h(ax, az), w.h(bx, bz)) - 1, 9, 2.6);
  }
  // 얼음 위 착륙 표시: 주황 깃발 고리와 꺼지지 않는 등(만 남쪽 가장자리)
  const [hx, hz] = [-232, 278];
  for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4, x = hx + Math.cos(a) * 8, z = hz + Math.sin(a) * 8; w.box(x, 0, z, 0.5, 0.5, 0.5, k % 2 ? AMB : ORG, GL); }
  mast(w, -214, 236, 10); mast(w, -268, 226, 10, WARM); mast(w, -262, 288, 10);
}
// 얼음 아치(frost-kit 의 iceArch 와 같은 모양이지만 w.rand 대신 hash 로 흔든다)
function arch(w, ax, az, bx, bz, y0, rise, thick) {
  const n = Math.max(8, Math.round((Math.hypot(bx - ax, bz - az) + rise * 2) / (thick * 1.1)));
    let prev = null;
  for (let i = 0; i <= n; i++) {
    const t = i / n, k = 0.5 - 0.5 * Math.cos(Math.PI * t), sn = Math.sin(Math.PI * t), h = hash(i, n);
    const x = ax + (bx - ax) * k, z = az + (bz - az) * k, y = y0 + sn * rise, rr = thick * (1.3 - 0.4 * sn) * (0.9 + h * 0.2);
    w.mesh(G.ico0(), M(x, y, z, rr * 1.1, rr * (0.85 + 0.3 * (1 - sn)), rr, (h - 0.5) * 30, h * 360, 0), [ICE, ICE_D, 0xc4e8f8, ICE][i % 4], "paint");
    if (sn > 0.55) w.mesh(G.ico(), M(x, y + rr * 0.55, z, rr * 1.05, rr * 0.4, rr, 0, h * 360, 0), SNOW, "std");
    const p = V3(x, y, z);
    if (prev) w.col.addCapsule(prev.p, p, Math.min(prev.r, rr) * 0.82); else w.col.addSphere(p, rr * 0.82);
    prev = { p, r: rr };
  }
}

export function outer(w) {
  aurora(w); glacier(w); plant(w); fjord(w);
  for (const L of LANES) lane(w, L, { color: 0xffb040, minY: -0.2 });
  void CONC; void DARK; void HULL; void ICE;
}
