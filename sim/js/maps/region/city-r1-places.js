// 네온 시티 외곽(city_r1) — 구역과 랜드마크: 물류센터·컨테이너 야적장·물류 관제탑·주유소와 모텔 거리·변전소와 송전탑·운하 펌프장·휴게소(출발 기지)
//  · 좌표는 city-r1.js 의 작전 구역(ZONE)·비행로(LANES) 와 맞춰 두었다. 구역 원 안은 비우고 구조물은 가장자리에
//  · 작전 장치(strikezones.js DEVS)가 붙는 구조물: 물류센터 하역 갠트리 · 미사일 컨테이너 넷 · 관제탑 레이더·중계함·위성 접시 · 탱크로리 셋 · 변전 제어동·주변압기 · 송전탑 애자 · 요금소(roads) · 분기점 갠트리(roads) · 탈선 화차(roads)
import * as THREE from "../../../vendor/three.module.min.js";
import { TRS, G, ring, bar, truss, gable, hip, tree, people } from "../city-kit.js";
import { CX0, CX1, CW_Y, RAIL_Z } from "./city-r1-roads.js";
import { DEG, MAG, CYA, YEL, GRN, ORG, RED, WARM, WHT, NEON, glow, P, conc, lit, dim, pick, pave, truck, tanker, pylon, wire, bldg, shed, COOL, MID, BOXC, CARS, PAD } from "./city-r1-kit.js";

// ── 물류센터(북서, 구역 중심 -195,-170): 하역장 창고 · 하역 갠트리(화물 운반 장치) · 트레일러 줄 · 자동화 창고 ──
export function logistics(w, K) {
  const r = w.rand;
  pave(w, -195, -200, 112, 150, PAD);
  // 큰 창고: 남쪽 면에 하역문 여덟과 차양
  const wx = -197, wz = -253, sx = 78, sz = 38, h = 15;
  shed(w, wx, wz, sx, sz, h, 0x5d6678, { face: 0, doors: 8, band: dim(CYA, 0.8) });
  w.box(wx, 6, wz + sz / 2 + 2.6, sx, 0.5, 5.2, 0x2c3138);
  glow(w, wx, 5.95, wz + sz / 2 + 5.15, sx, 0.15, 0.1, dim(ORG, 0.8));
  K.signs.add("hub", wx, h - 3.2, wz + sz / 2 + 0.08, 18, { height: 4.2 });
  for (let i = 0; i < 4; i++) P(w, wx - 30 + i * 20, h + 0.78, wz - 6 + (i % 2) * 8, 6, 1.6, 4, 0x5a616c, { mat: "std:panel", tile: 3 });
  // 하역 중인 트레일러(창고 앞, 구역 원 밖)
  for (const x of [-228, -214, -200, -172]) truck(w, x, -220, 180, pick(w, BOXC));
  // 하역 갠트리(동쪽 끝): 문틀 둘(z -240 · -208) + 거더 둘, 가운데 트롤리에 컨테이너가 매달려 있다 — 작전 장치(화물 운반)
  const gx = -145, Y = 16, GC = 0xe0a02a;
  for (const z of [-240, -208]) {
    for (const x of [gx - 7, gx + 7]) { w.box(x, 0.18, z, 1.1, Y, 1.1, GC, { mat: "paint" }); glow(w, x, 0.4, z, 1.3, 0.4, 1.3, dim(YEL, 0.7)); }
    w.box(gx, Y, z, 15.2, 1.3, 1.3, GC, { mat: "paint" });
  }
  for (const x of [gx - 7, gx + 7]) w.box(x, Y, -224, 1.1, 1.3, 33, GC, { mat: "paint" });
  w.box(gx, Y + 1.3, -224, 3.4, 1.6, 3.4, 0x30343c, { mat: "paint" });
  for (const [dx, dz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) bar(w, gx + dx * 1.2, Y, -224 + dz, gx + dx * 4.5, 8.6, -224 + dz * 0.9, 0.04, 0x2c3138);
  w.container(gx, 6, -224, 0, 0x2f6fa0);
  glow(w, gx, 8.62, -224, 12, 0.08, 0.3, dim(YEL, 0.7));
  P(w, gx, 0.18, -224, 13, 1.0, 2.6, 0x23262c);                                                                              // 아래 빈 평판차
  K.beacons.push([gx - 7, Y + 1.6, -240, 0.4], [gx + 7, Y + 1.6, -208, 0.4]);
  w.gap("하역 갠트리 다리 사이", gx, 3.4, -224, 90, 12, 5.4, 380);
  // 동쪽 가장자리 트레일러 줄(운하 쪽)
  for (let i = 0; i < 5; i++) { if (r() < 0.25) continue; truck(w, -152, -196 + i * 13.5, 0, pick(w, BOXC), { len: 11, lights: false }); }
  // 아군 수송 트럭(화물을 내릴 곳)과 표식
  truck(w, -232, -140, 0, 0x3d6a4a, { cab: 0x2f5f3f });
  ring(w, -228, 0.24, -148, 7, 0.14, dim(GRN, 0.8), { col: false, seg: 36, sides: 4 });
  // 높은 조명탑
  for (const [x, z] of [[-245, -128], [-148, -128], [-242, -272]]) { w.pipe(x, 0, z, x, 24, z, 0.3, 0x8a909c); glow(w, x, 23.6, z, 3.2, 0.5, 3.2, dim(WHT, 0.9)); w.pool(x, 0.22, z, 22, WHT, 0.24); K.beacons.push([x, 25, z, 0.4]); }
  // 자동화 창고(서쪽 경계 밖, 32m): 멀리서 보이는 하얀 상자와 띠
  w.box(-300, 0, -235, 34, 32, 64, 0xdfe3ea, { mat: "std:panel", tile: 6 });
  for (const y of [10, 20, 30]) glow(w, -282.9, y, -235, 0.1, 0.4, 62, dim(CYA, 0.75));
  K.signs.add("auto", -282.85, 26, -235, 20, { ry: 90, height: 5 });
  K.beacons.push([-300, 33, -205, 0.5], [-300, 33, -265, 0.5]);
}

// ── 컨테이너 야적장(북, 구역 중심 -30,-205): 북쪽 띠·동쪽 줄·서쪽 더미, 레일 갠트리 크레인, 미사일 컨테이너 넷(연쇄 폭파 장치) ──
export const MISSILE = [[-78, -228], [-45, -253], [-12, -253], [20, -218]];
export function containerYard(w, K) {
  const r = w.rand, near = (x, z, d = 8) => MISSILE.some(([a, b]) => Math.abs(a - x) < d && Math.abs(b - z) < 3.5);
  pave(w, -20, -212, 130, 146, 0x4a4e58);
  const stack = (x, z, n, ry = 0) => { for (let y = 0; y < n; y++) w.container(x, 0.18 + y * 2.6, z, ry, pick(w, BOXC)); };
  // 북쪽 띠: 8열 × 2 묶음(z -284..-271 · -262..-249)
  for (let gx = 0; gx < 8; gx++) for (const z0 of [-284, -262]) for (let k = 0; k < 6; k++) {
    const x = -78 + gx * 13.4, z = z0 + k * 2.7;
    if (near(x, z)) continue;
    stack(x, z, 1 + ((r() * 3.2) | 0));
  }
  // 동쪽 줄(남북으로 긴 컨테이너)
  for (const x of [20, 36]) for (let i = 0; i < 5; i++) { const z = -230 + i * 13.4; if (near(x, z, 3)) continue; stack(x, z, 1 + ((r() * 3) | 0), 90); }
  // 서쪽 더미
  for (let i = 0; i < 3; i++) for (let k = 0; k < 4; k++) { const x = -82 + k * 2.7, z = -236 + i * 13.4; if (near(x, z, 4)) continue; stack(x, z, 1 + ((r() * 2.5) | 0), 90); }
  // 미사일 컨테이너: 2단 위에 국방색 발사 컨테이너(붉은 띠·발사관)
  MISSILE.forEach(([x, z], i) => {
    const ry = i === 0 || i === 3 ? 90 : 0;
    stack(x, z, 2, ry);
    w.container(x, 5.38, z, ry, 0x3c4a34);
    const along = ry ? [0.1, 12.24] : [12.24, 0.1];
    glow(w, x, 6.5, z, ry ? 2.5 : 12.3, 0.25, ry ? 12.3 : 2.5, dim(RED, 0.75));
    for (const e of [-3, 0, 3]) { const [dx, dz] = ry ? [0, e] : [e, 0]; w.mesh(G.cyl(8), TRS(x + dx, 8.6, z + dz, ry, 0.45, 2.4, 0.45, 60), 0x2a3024, "paint"); }
    glow(w, x, 7.99, z, along[0] > 1 ? 1.2 : 0.8, 0.06, along[0] > 1 ? 0.8 : 1.2, dim(RED, 0.9));
    w.pool(x, 0.22, z, 6, RED, 0.25);
  });
  // 레일 갠트리 크레인(x -30, 북쪽 띠를 가로지른다): 문틀 둘, 높이 26 — 멀리서 보이는 빨강·흰 줄무늬
  const cx = -30, Y = 26, RW = [0xd8442e, 0xe8ecf2];
  for (const x of [cx - 7, cx + 7]) {
    for (const z of [-291, -244]) { w.box(x, 0.18, z, 1.6, Y, 1.6, RW[0], { mat: "paint" }); for (let k = 1; k < 5; k++) P(w, x, k * 5.2, z, 1.7, 0.7, 1.7, RW[1], { mat: "paint" }); }
    w.box(x, Y, -267.5, 1.8, 2, 52, RW[0], { mat: "paint" });
    glow(w, x, Y - 0.08, -267.5, 0.3, 0.12, 50, dim(ORG, 0.9));
  }
  for (const z of [-291, -244]) w.box(cx, Y + 2, z, 16, 1.6, 1.6, RW[1], { mat: "paint" });
  w.box(cx, Y + 2, -262, 6, 3, 6, 0x30343c, { mat: "paint" }); glow(w, cx, Y + 3, -258.95, 4, 1, 0.1, dim(WARM, 0.7));
  for (const z of [-291, -244]) P(w, -20, 0.2, z, 140, 0.15, 0.6, 0x8a909c, { mat: "metal" });                              // 레일
  K.beacons.push([cx - 7, Y + 3.8, -291, 0.5], [cx + 7, Y + 3.8, -244, 0.5]);
  w.gap("갠트리 크레인 다리 사이", cx, 12, -244, 90, 12, 22, 420);
  // 조명탑(30m)과 야적장 이름판
  for (const [x, z] of [[-86, -150], [44, -150], [-86, -280], [46, -280]]) { w.pipe(x, 0, z, x, 30, z, 0.32, 0x8a909c); glow(w, x, 29.6, z, 3.6, 0.5, 3.6, dim(WHT, 0.9)); w.pool(x + (x < 0 ? 12 : -12), 0.22, z + (z < -200 ? 12 : -12), 24, WHT, 0.22); K.beacons.push([x, 31, z, 0.45]); }
  w.box(-48, 0.18, -146.5, 0.5, 7, 0.5, 0x596273); w.box(-34, 0.18, -146.5, 0.5, 7, 0.5, 0x596273);
  w.box(-41, 7.18, -146.5, 16, 3.4, 0.4, 0x12151c); K.signs.add("yard", -41, 8.88, -146.25, 13, { height: 2.6 });
  // 스트래들 캐리어 둘(가장자리)
  for (const [x, z] of [[-86, -195], [44, -246]]) {
    for (const [dx, dz] of [[-2, -5], [2, -5], [2, 5], [-2, 5]]) w.box(x + dx, 0.18, z + dz, 0.5, 11, 0.5, 0xe0a02a, { mat: "paint" });
    w.box(x, 11, z, 5, 1.6, 11, 0xe0a02a, { mat: "paint" }); glow(w, x, 10.9, z, 4, 0.12, 0.3, dim(ORG, 0.8));
  }
}

// ── 물류 관제탑(가운데 서쪽, 구역 중심 -35,5): 70m 탑(레이더·중계함·위성 접시 = 파괴 장치) ──
export const TOWER = [-62, -28];
export function controlTower(w, K) {
  const [tx, tz] = TOWER;
  pave(w, -35, -5, 96, 84, PAD);
  // 받침 건물
  w.box(tx, 0.18, tz, 24, 6, 18, 0x66758a, { mat: "lit:facadelit", tile: 12, ao: false });
  P(w, tx, 6.18, tz, 24.6, 0.6, 18.6, 0x343943);
  glow(w, tx, 5.9, tz + 9.06, 24, 0.2, 0.1, CYA);
  K.signs.add("ctrl", tx, 4.2, tz + 9.12, 12, { height: 3 });
  // 몸통(지름 10, 6..56) + 세로 빛 줄 넷
  w.cyl(tx, 6.2, tz, 5, 50, 0xb9c0cc, { mat: "std:concrete", tile: 6 });
  for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + Math.PI / 4; glow(w, tx + Math.cos(a) * 5.02, 8, tz + Math.sin(a) * 5.02, 0.5, 46, 0.5, dim(i % 2 ? CYA : MAG, 0.6)); }
  for (const y of [20, 38]) ring(w, tx, y, tz, 5.15, 0.18, dim(WHT, 0.8), { col: false, seg: 28, sides: 4 });
  // 관제실(지름 18, 56..64): 창 띠 + 지붕
  w.cyl(tx, 56, tz, 9, 2, 0x2a3040, { mat: "paint" });
  w.cyl(tx, 58, tz, 9.2, 5, 0x1a2030, { mat: "glass", col: false }); w.cyl(tx, 58, tz, 8.6, 5, 0x30384a, { mat: "paint" });
  ring(w, tx, 58.2, tz, 9.25, 0.16, CYA, { col: false, seg: 40, sides: 4 }); ring(w, tx, 62.8, tz, 9.25, 0.16, CYA, { col: false, seg: 40, sides: 4 });
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; glow(w, tx + Math.cos(a) * 8.7, 59, tz + Math.sin(a) * 8.7, 2.4, 3, 2.4, dim(WARM, 0.32), { ry: -a / DEG + 90 }); }
  w.cyl(tx, 63, tz, 10, 1.4, 0x3a4050, { mat: "paint" });
  ring(w, tx, 64.4, tz, 10, 0.2, MAG, { col: false, seg: 40, sides: 4 });
  // 지붕 레이더(장치 1): 받침 + 고정된 안테나 막대
  w.box(tx + 6, 64.4, tz, 1.6, 1.8, 1.6, 0x30343c, { mat: "paint" });
  w.box(tx + 6, 66.2, tz, 6.4, 0.9, 0.7, 0xdfe3ea, { mat: "paint", ry: 30, col: false });
  glow(w, tx + 6, 67.1, tz, 0.4, 0.3, 0.4, RED);
  // 가운데 안테나 기둥(65..90)
  w.pipe(tx, 64.4, tz, tx, 90, tz, 0.35, 0xd8442e);
  for (const y of [72, 80]) bar(w, tx - 2.5, y, tz, tx + 2.5, y, tz, 0.08, 0xe8ecf2);
  K.beacons.push([tx, 91, tz, 1.0], [tx, 80.6, tz, 0.5]);
  // 몸통 중간 중계함(장치 2, 동쪽 면 34m)
  w.box(tx + 5.6, 32.6, tz, 1.6, 3, 2.6, 0x30343c, { mat: "paint" }); glow(w, tx + 6.42, 33.6, tz, 0.06, 0.8, 1.6, dim(GRN, 0.8));
  // 위성 접시(장치 3, 남동 마당)
  w.cyl(-44, 0.18, -36, 0.9, 2.2, 0x8a909c, { mat: "std:concrete", tile: 3 });
  w.mesh(G.cone(14, 0.18), TRS(-44, 3.5, -36, 210, 3.4, 1.3, 3.4, 50), 0xdfe3ea, "paint");
  w.col.addSphere(new THREE.Vector3(-44, 3.6, -36), 2.6);
  w.pool(-44, 0.24, -36, 5, CYA, 0.3);
  w.pool(tx, 0.22, tz + 14, 16, CYA, 0.18);
  // 서쪽 가장자리 대기 트레일러
  for (let i = 0; i < 4; i++) truck(w, -72, -12 + i * 9, 0, pick(w, BOXC), { len: 10, lights: false });
}

// ── 주유소·모텔 거리(서, 구역 중심 -205,40): 주유소 지붕·가게·가격 간판, 모텔(ㄱ자 2층)과 세로 간판, 기사 식당, 탱크로리 셋(연쇄 폭파 장치) ──
export const TANKERS = [[-224, 56], [-196, 56], [-165, 58]];
export function strip(w, K) {
  // 주유소(국도 북쪽)
  pave(w, -195, 78, 44, 40, 0x50545e);
  const cx = -195, cz = 74;
  w.box(cx, 5.4, cz, 28, 0.9, 14, 0xe8ecf2, { mat: "paint" });
  glow(w, cx, 5.35, cz, 26, 0.06, 12, dim(WHT, 0.25));
  for (const s of [-1, 1]) glow(w, cx, 5.6, cz + s * 7.05, 28, 0.5, 0.1, s < 0 ? GRN : YEL);
  K.signs.add("gas", cx, 5.85, cz - 7.1, 7, { ry: 180, height: 0.9 });
  for (const x of [-8, 0, 8]) {
    w.box(cx + x, 0.18, cz, 0.6, 5.3, 0.6, 0xdfe3ea, { mat: "paint" });
    conc(w, cx + x, 0.18, cz, 1.4, 0.3, 6, 0x9a9da4);
    for (const e of [-1.6, 1.6]) { w.box(cx + x, 0.48, cz + e, 0.9, 1.8, 0.6, 0xb33a3a, { mat: "paint" }); glow(w, cx + x, 1.6, cz + e + (e > 0 ? 0.31 : -0.31), 0.6, 0.4, 0.04, dim(CYA, 0.8)); }
    w.pool(cx + x, 0.22, cz, 6, WHT, 0.22);
  }
  w.box(cx, 0.18, 93, 20, 4.6, 10, 0x7a8496, { mat: "lit:facadelit", tile: 10, ao: false });
  glow(w, cx, 0.5, 87.94, 14, 2.6, 0.1, dim(WARM, 0.45)); glow(w, cx, 4.3, 87.92, 20, 0.3, 0.1, GRN);
  K.signs.add("mart", cx, 3.4, 87.86, 6, { height: 1.2 });
  // 가격 간판 기둥
  w.box(-172, 0.18, 60, 0.8, 8, 0.8, 0x596273);
  w.box(-172, 8.18, 60, 5, 5.6, 0.7, 0x12151c); K.signs.add("price", -172, 11, 59.6, 4.6, { ry: 180, height: 5.2 }); K.signs.add("price", -172, 11, 60.4, 4.6, { height: 5.2 });
  // 기사 식당(동쪽)
  w.box(-160, 0.18, 86, 16, 4.4, 10, 0x80796e, { mat: "lit:facadelit", tile: 10, ao: false });
  gable(w, -160, 4.58, 86, 10.8, 2.2, 16.6, 0x7a3a2e, { ry: 90 });
  glow(w, -160, 0.6, 80.94, 12, 2.2, 0.1, dim(WARM, 0.5)); K.signs.add("diner", -160, 3.6, 80.88, 7, { ry: 180, height: 1.3 });
  w.pool(-160, 0.22, 78, 7, WARM, 0.35);
  // 모텔(국도 남쪽, ㄱ자 2층): 바깥 복도 불빛과 객실 문
  pave(w, -210, -12, 64, 30, 0x4a4e58);
  const MC = 0xb9ad9a;
  w.box(-210, 0.18, -8, 50, 7.2, 12, MC, { mat: "lit:facadelit", tile: 10, ao: false });
  w.box(-240, 0.18, -22, 12, 7.2, 30, MC, { mat: "lit:facadelit", tile: 10, ao: false });
  for (const [x, z, sx, sz] of [[-210, -8, 50, 12], [-240, -22, 12, 30]]) P(w, x, 7.38, z, sx + 0.6, 0.6, sz + 0.6, 0x7a3a2e);
  for (const y of [0.2, 3.6]) { P(w, -210, y + 3.3, -0.9, 50, 0.25, 2.2, 0x6a6f7a); glow(w, -210, y + 3.32, 0.24, 50, 0.1, 0.08, dim(MAG, 0.7)); }
  for (let i = 0; i < 8; i++) for (const y of [0.4, 3.8]) glow(w, -231 + i * 6, y, -1.96, 1.1, 2.1, 0.06, dim(i % 3 ? WARM : 0xffb0d0, 0.38));
  K.signs.add("motel", -210, 6.2, -1.9, 12, { height: 1.9 });
  // 모텔 세로 간판 기둥(14m)
  w.box(-180, 0.18, 8, 0.9, 6, 0.9, 0x596273);
  w.box(-180, 6, 8, 3.2, 8.4, 0.8, 0x12151c); K.signs.add("t_motel", -180, 10.2, 8.42, 3, { height: 8 }); K.signs.add("t_motel", -180, 10.2, 7.58, 3, { height: 8, ry: 180 });
  glow(w, -180, 14.4, 8, 3.4, 0.25, 1, MAG);
  // 주차된 차(모텔 앞)
  const r = w.rand;
  for (let i = 0; i < 7; i++) { if (r() < 0.3) continue; const x = -232 + i * 6.5; w.box(x, 0.2, 4.2, 1.8, 0.8, 4.3, CARS[(r() * 6) | 0], { mat: "paint" }); P(w, x, 1.0, 4.4, 1.6, 0.55, 2.2, 0x1c2430); }
  // 탱크로리 셋(국도 북쪽 갓길) — 작전 장치
  for (const [x, z] of TANKERS) tanker(w, x, z, 90, { band: ORG, cab: x > -190 ? 0x2f5fa0 : 0xb33a3a });
}

// ── 운하 둑: 배수 펌프장(남서)과 갈대·둑 나무 ──
export function canalBanks(w, K, keep) {
  w.box(-160, 0.18, 175, 13, 7, 10, 0x6c7480, { mat: "std:panel", tile: 4 });
  P(w, -160, 7.18, 175, 13.6, 0.5, 10.6, 0x343943); glow(w, -160, 6.9, 180.06, 13, 0.2, 0.1, CYA);
  for (const z of [171, 179]) { w.pipe(-153.5, 2.2, z, -134, 2.2, z, 0.9, 0x6a7280, { mat: "metal" }); w.pipe(-134, 2.2, z, -131, -3.4, z, 0.9, 0x6a7280, { mat: "metal" }); ring(w, -146, 2.2, z, 1.05, 0.12, ORG, { axis: "x", col: false, seg: 14, sides: 4, mat: "paint" }); }
  K.signs.add("pump", -160, 5.2, 180.1, 7, { height: 1.4 });
  const r = w.rand;
  for (let z = -270; z <= 270; z += 13) for (const x of [CX0 - 6, CX1 + 6]) {
    if (r() < 0.35 || !keep.free(x, z, 3) || Math.abs(z - RAIL_Z) < 8 || Math.abs(z - 40) < 12 || Math.abs(z + 185) < 10 || Math.abs(z - 205) < 9 || Math.abs(z + 110) < 16) continue;
    tree(w, x + (r() - 0.5) * 2, 0, z, 0.8 + r() * 0.35, { hue: 0.27 + r() * 0.06, lum: 0.17 });
  }
  for (let z = -260; z <= 260; z += 9) if (r() < 0.5) for (const x of [CX0 + 1.5, CX1 - 1.5]) w.cone(x, CW_Y - 0.3, z + r() * 4, 0.8, 1.6, 0x3a5a3a, { col: false, mat: "foliage" });
}

// ── 변전소(동, 구역 중심 205,35): 울타리 마당 · 주변압기 넷 · 철골 모선 갠트리 · 제어동(사수 장치) ──
export function substation(w, K) {
  const x0 = 182, x1 = 262, z0 = 72, z1 = 140, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  P(w, cx, 0, cz, x1 - x0, 0.16, z1 - z0, 0x5a5650, { mat: "std:dirt", tile: 5 });
  // 울타리(2.4m, 위에 빛 줄)
  for (const [ax, az, bx, bz] of [[x0, z0, x1, z0], [x1, z0, x1, z1], [x1, z1, x0, z1], [x0, z1, x0, z0]]) {
    const len = Math.hypot(bx - ax, bz - az), mx = (ax + bx) / 2, mz = (az + bz) / 2, alongX = az === bz;
    w.box(mx, 0.16, mz, alongX ? len : 0.15, 2.4, alongX ? 0.15 : len, 0x6a7080, { mat: "glass", ao: false });
    glow(w, mx, 2.56, mz, alongX ? len : 0.12, 0.08, alongX ? 0.12 : len, dim(YEL, 0.6));
  }
  K.signs.add("danger", 222, 1.6, z0 - 0.15, 3.6, { ry: 180, height: 1.8 }); K.signs.add("power", 200, 1.6, z0 - 0.15, 6, { ry: 180, height: 1.5 });
  // 제어동(장치 1)
  w.box(192, 0.16, 82, 14, 6, 10, 0x66758a, { mat: "lit:facadelit", tile: 10, ao: false });
  P(w, 192, 6.16, 82, 14.6, 0.5, 10.6, 0x343943); glow(w, 192, 5.9, 76.94, 14, 0.2, 0.1, CYA);
  w.pipe(196, 6.2, 85, 196, 13, 85, 0.1, 0x8a909c); K.beacons.push([196, 13.3, 85, 0.35]);
  // 주변압기 넷(장치 2 = 가운데 큰 것): 몸통 + 방열판 + 부싱
  for (const [x, z, s] of [[215, 92, 1.2], [234, 92, 1], [250, 92, 1], [215, 122, 1]]) {
    w.box(x, 0.16, z, 6 * s, 4.6 * s, 4.4 * s, 0x6a7a6a, { mat: "paint" });
    for (const e of [-1, 1]) P(w, x + e * (3.4 * s), 0.6, z, 0.8, 3.4 * s, 3.6 * s, 0x5a6a5a, { mat: "std:panel", tile: 1 });
    for (const e of [-1.6, 0, 1.6]) { w.mesh(G.cyl(6), TRS(x + e * s, 0.16 + 4.6 * s + 0.9, z, 0, 0.22, 1.8, 0.22), 0xc7d4e0, "paint"); glow(w, x + e * s, 0.16 + 4.6 * s + 1.85, z, 0.3, 0.2, 0.3, dim(CYA, 0.7)); }
    w.pool(x, 0.2, z, 5, CYA, 0.2);
  }
  // 모선 갠트리(철골 문틀 셋, 높이 14)와 모선
  for (const z of [108, 132]) {
    for (const x of [196, 228, 256]) truss(w, x, 0.16, z, x, 14, z, 1.0, 0x9aa3b2, { col: true });
    truss(w, 196, 14, z, 256, 14, z, 0.9, 0x9aa3b2, { col: false });
    for (const e of [-2, 0, 2]) bar(w, 196, 12.6, z + e, 256, 12.6, z + e, 0.06, 0xb8c0cc, "metal", 4);
  }
  for (const x of [205, 240]) for (const e of [-2, 0, 2]) bar(w, x + e, 12.6, 108, x + e, 12.6, 132, 0.06, 0xb8c0cc, "metal", 4);
  for (const [x, z] of [[x0 - 4, z0 - 4], [x1 + 4, z1 + 4]]) { w.pipe(x, 0, z, x, 18, z, 0.25, 0x8a909c); glow(w, x, 17.6, z, 2.6, 0.4, 2.6, dim(WHT, 0.85)); w.pool(x + (x < 220 ? 8 : -8), 0.2, z + (z < 100 ? 8 : -8), 16, WHT, 0.22); }
}

// ── 송전탑 줄: 변전소에서 북쪽으로(x 250), 북쪽 끝에서 동쪽으로 꺾여 도심으로. 남쪽으로도 한 줄 ──
export const PYL = [[250, 230, 0], [250, 5, 0], [250, -60, 0], [250, -150, 45], [340, -150, 90], [430, -150, 90], [520, -150, 90], [250, 320, 0], [250, 410, 0], [250, 500, 0]];
export const PYL_ARMS = [[30, 11], [37, 9], [43, 6.5]];
export function pylons(w, K) {
  const tips = PYL.map(([x, z, ry]) => pylon(w, K, x, z, 48, PYL_ARMS, { ry }));
  const link = (i, j) => { for (let k = 0; k < tips[i].length; k++) wire(w, tips[i][k], tips[j][k], 3.5); };
  link(1, 2); link(2, 3); link(3, 4); link(4, 5); link(5, 6); link(0, 7); link(7, 8); link(8, 9);
  // 변전소 갠트리로 내려오는 선
  for (const k of [0, 1]) { wire(w, tips[1][k], [256, 12.6, 108], 1.5); wire(w, tips[0][k], [256, 12.6, 132], 1.5); }
  for (const [x, z] of PYL) w.pool(x, 0.2, z, 7, RED, 0.12);
}

// ── 휴게소(출발 기지, 남서 -200,200): 주차장 · 휴게소 건물 · 아군 발진 표식 ──
export function restArea(w, K, keep) {
  pave(w, -195, 215, 110, 74, 0x4a4e58);
  const bx = -200, bz = 262;
  w.box(bx, 0.18, bz, 44, 7, 16, 0x7a8496, { mat: "lit:facadelit", tile: 12, ao: false });
  w.box(bx, 7.18, bz - 3, 48, 0.6, 24, 0x2c3138);
  glow(w, bx, 7.1, bz - 15, 48, 0.25, 0.12, CYA);
  glow(w, bx, 0.5, bz - 8.06, 34, 3, 0.1, dim(WARM, 0.45));
  K.signs.add("rest", bx, 9.3, bz - 14.5, 12, { ry: 180, height: 3 });
  w.box(bx, 7.78, bz - 14.4, 13, 3.2, 0.3, 0x12151c);
  // 아군 발진 표식(파란 고리)
  for (const [R, t] of [[13, 0.2], [20.5, 0.12]]) ring(w, -200, 0.26, 200, R, t, 0x2f8cff, { col: false, seg: 56, sides: 4 });
  w.pool(-200, 0.22, 200, 22, 0x2f8cff, 0.3);
  // 주차된 차(남쪽 줄)
  const r = w.rand;
  for (let i = 0; i < 14; i++) { if (r() < 0.35) continue; const x = -240 + i * 6; if (!keep.free(x, 236, 2)) continue; w.box(x, 0.2, 236, 1.8, 0.8, 4.3, CARS[(r() * 6) | 0], { mat: "paint" }); P(w, x, 1.0, 236.2, 1.6, 0.55, 2.2, 0x1c2430); }
  // 휴게소 조명
  for (const [x, z] of [[-248, 180], [-152, 180], [-248, 246], [-152, 246]]) { w.pipe(x, 0, z, x, 14, z, 0.2, 0x8a909c); glow(w, x, 13.6, z, 2.2, 0.4, 2.2, dim(WARM, 0.9)); w.pool(x, 0.22, z, 14, WARM, 0.3); }
  for (let i = 0; i < 6; i++) tree(w, -238 + i * 15, 0.18, 278, 1.0, { hue: 0.29 });
}
