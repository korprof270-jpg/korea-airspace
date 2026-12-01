// 비행기지 — V1.70 확장 구역 (맵 반경 250 → 340). 담장 밖 바깥 띠에 기지가 실제로 거느리는 시설을 둘렀다
//  북쪽     방공 언덕: 북쪽 능선에서 뻗어 나온 24m 언덕 꼭대기의 장거리 레이더와 유도탄 발사대 셋. 기지 하늘을 지키는 자리라 가장 높은 곳에 있다
//  동쪽     탄약고: 흙을 덮은 탄약고(이글루) 넷과 방폭 둑, 피뢰 철탑. 터지더라도 기지가 다치지 않게 담장 밖 동쪽 끝에 떼어 놓았다
//  서쪽     비상대기 구역: 활주로 09 문턱 곁의 강화 격납고 둘(남북으로 관통 비행 가능)과 주기장, 사이렌 탑. 5분 대기 전투기가 여기서 뜬다
//  남서쪽   엔진 시운전장: 배기 편향판과 뒤쪽 방폭 둑, 방음벽, 줄무늬 굴뚝. 시끄러워서 마을 반대편 구석에 있다
//  남쪽     퇴역기 보관소: 배수로 건너 마른 터에 늘어선 퇴역 기체와 해체용 문형 크레인
//  남동쪽   마을 장터(기존 '담장 밖 마을' 구역의 열린 자리): 정자·정미소 굴뚝·버스 종점, 그 뒤 솔밭 언덕의 중계탑
//  남쪽 담장 밖 배수로(다리 둘 밑으로 지나는 선택 경로), 구역을 잇는 주 비행로 유도등
//  지형(언덕·흙더미·둑·배수로)은 airbase-kit.js 의 height 에 있다. 비행 경계는 맵 반경 - 2(= 338). w.rand 는 장터 나무 한 그루에만 쓴다(맨 뒤에 부른다)
//  구조·좌표만 만들고 임무 로직은 없다.
import { lane } from "./lanes.js";
import {
  beam, flora, ring, lattice, V3, Parts, paint, gableRoof, SAMHILL, MUN, IGLOOS, IGLOO, ALERT, SHELTER, BONE, CELL, SQUARE, DITCH, KNOLL, FENCE,
  CONC, CONC2, ASPH, WH, YEL, ORG, RED, GREY2, DARK, INK, STEEL, NAVY, OLIVE, OLIVE2, CREAM, TILE, SILVER,
} from "./airbase-kit.js";
import { fighter, uav, transport, trainer, helicopter, fuelTruck, tug } from "./airbase-base.js";

// 주 비행로 중심선 (폭 22m). 외곽 순환(청록)과 기지 안팎을 잇는 연결로(연두)
export const LANES = {
  ring: [[-277, 150], [-277, -196], [-262, -240], [-40, -240], [8, -268], [40, -292], [72, -268], [120, -240], [262, -240], [284, -205], [284, -20], [277, 60], [277, 235], [245, 285], [180, 292], [84, 262], [40, 204], [-272, 204], [-277, 150]],
  north: [[95, -190], [95, -240]],                              // 헬기장 → 북쪽 담장 → 방공 언덕 아래
  east: [[196, -104], [258, -110], [300, -110]],                // 레이더 앞 → 동쪽 담장 → 탄약고 마당
  west: [[-60, -4], [-236, -10], [-298, -10]],                  // 계류장 → 서쪽 담장 → 비상대기 주기장
  south: [[-60, -4], [0, 34], [0, 100], [0, 204]],              // 계류장 → 활주로 한가운데 → 남쪽 담장 → 논둑길
  bone: [[-180, 204], [-180, 272]],                             // 논둑길 → 퇴역기 보관소
  cell: [[-272, 204], [-298, 226]],                             // 순환로 모서리 → 시운전장
};
// 식생을 비울 곳 (airbase.js 의 free 가 쓴다)
export const CLEAR = {
  circles: [[SAMHILL.x, SAMHILL.z, 47], [KNOLL[0], KNOLL[1], 8]],
  boxes: [[262, 342, -226, 6], [-342, -262, -86, 66], [-256, -106, 216, 328], [-340, -260, 190, 294], [144, 242, 256, 328], [-345, DITCH.x1 + 4, DITCH.z - 12, DITCH.z + 12]],
};
// 비행로 표본점(6m 간격): 나무를 비울 때 쓴다
export function lanePoints() {
  const out = [];
  for (const pts of Object.values(LANES)) for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 6));
    for (let k = 0; k <= n; k++) out.push([ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n]);
  }
  return out;
}

// ── 작은 도구 ──
const AT = 0.06;
const flat = (w, x, z, sx, sz, color, o = {}) => w.box(x, (o.y ?? 0) + AT, z, sx, 0.04, sz, color, { col: false, ao: false, mat: o.mat, tile: o.tile, ry: o.ry });
const deco = (w, x, y, z, sx, sy, sz, color, o = {}) => w.box(x, y, z, sx, sy, sz, color, { col: false, ...o });
const wire = (w, a, b, t = 0.05, color = INK) => beam(w, a, b, t, color, { col: false });
const dot = (w, x, y, z, color = 0xfff0c8, s = 0.4) => w.box(x, y, z, s, s, s, color, { mat: "glow", col: false });
// 줄무늬 기둥: 아래에서 위로 색을 번갈아 쌓는다
function striped(w, x, y, z, r, H, n, c1 = RED, c2 = WH) {
  for (let k = 0; k < n; k++) w.cyl(x, y + (H * k) / n, z, r, H / n, k % 2 ? c2 : c1, { mat: "paint", col: false, ao: false });
  w.col.addCapsule(V3(x, y + r, z), V3(x, y + H - r, z), r);
}
// 투광등 기둥
function mast(w, K, x, z, H = 18, ry = 0) {
  const y = w.h(x, z);
  w.cyl(x, y, z, 0.4, H, 0xc9ced8, { mat: "paint", rt: 0.26 });
  w.box(x, y + H, z, 3.6, 1.4, 0.7, DARK, { mat: "paint", ry });
  K.blink.add(x, y + H + 1.9, z, RED, 0.3, (x | 0) & 1);
}

// ── 방공 언덕 (북): 꼭대기 한가운데는 비우고 가장자리에 레이더·발사대·통제 차량 ──
function samHill(w, K, S) {
  const { x: cx, z: cz, y: Y } = SAMHILL;
  w.cyl(cx, Y, cz, 31, AT, 0xa8997a, { mat: "std:dirt", tile: 6, col: false, ao: false });
  ring(w, cx, Y + 0.14, cz, 30, 0.22, YEL, { pitch: 90, col: false, seg: 48 });
  // 장거리 레이더(구역 고유 장치): 주황·흰 격자탑 위에서 천천히 도는 평판 안테나
  const rx = cx - 28, rz = cz - 24, H = 26;
  w.box(rx, Y, rz, 10, 1.2, 10, CONC2, { mat: "std:concrete" });
  lattice(w, rx, Y + 1.2, rz, 3.2, H, 5, WH, { color2: ORG, t: 0.5, open: "x" });
  w.box(rx, Y + 1.2 + H, rz, 8.4, 0.7, 8.4, DARK, { mat: "paint" });
  const P = new Parts();
  P.cyl(0, 0, 0, 1.1, 1.8, GREY2).box(0, 1.6, 0.2, 15, 9.5, 0.5, 0xd8dce4, { rx: -8 }).box(0, 1.9, -0.1, 14.2, 8.8, 0.12, 0x56606e, { rx: -8 });
  for (const u of [-5, 0, 5]) P.box(u, 1.4, 0.75, 0.3, 9.6, 0.5, STEEL, { rx: -8 });
  P.box(0, 10.9, 0.9, 12, 0.5, 0.5, STEEL).pipe([0, 1, 0.5], [0, 5.5, 2.6], 0.2, STEEL);
  const ant = P.group(w); ant.position.set(rx, Y + 1.9 + H, rz); w.scene.add(ant);
  w.col.addSphere(V3(rx, Y + 8 + H, rz), 6.5);
  w.updaters.push((dt) => { ant.rotation.y += dt * 0.5; });
  K.blink.add(rx, Y + H + 14.2, rz, RED, 0.4, 0);
  w.box(rx + 10, Y, rz - 6, 5, 3, 4, CREAM, { mat: "std:concrete" }); deco(w, rx + 10, Y + 3, rz - 6, 5.6, 0.35, 4.6, OLIVE2);
  // 유도탄 발사대 셋: 돌림판 + 비스듬히 세운 네모 발사관 묶음, 바깥쪽에 모래주머니 둑
  for (const [dx, dz, az] of [[32, -8, 76], [-33, -2, -86], [22, -26, 40]]) {
    const x = cx + dx, z = cz + dz, a = (az * Math.PI) / 180, ox = Math.sin(a), oz = -Math.cos(a);
    w.cyl(x, Y, z, 3, 0.7, OLIVE2, { mat: "paint" });
    w.box(x, Y + 0.7, z, 2.6, 1.6, 3.4, OLIVE, { mat: "paint", ry: -az });
    w.box(x + ox * 0.8, Y + 2.3, z + oz * 0.8, 3.4, 3.2, 8, OLIVE, { mat: "paint", ry: -az, rx: 48 });
    deco(w, x + ox * 3.55, Y + 5.3, z + oz * 3.55, 3.5, 3.3, 0.3, 0xe7e2d2, { mat: "paint", ry: -az, rx: 48 });
    for (let k = -2; k <= 2; k++) { const b = a + k * 0.42, bx = x + Math.sin(b) * 6.5, bz = z - Math.cos(b) * 6.5; w.box(bx, Y, bz, 3.3, 1.5, 1.1, 0xb9a57c, { mat: "std:dirt", tile: 2, ry: (-b * 180) / Math.PI }); }
  }
  // 통제 차량과 발전기, 안테나 기둥
  const vx = cx - 2, vz = cz - 39;
  w.box(vx, Y + 0.9, vz, 8, 2.8, 2.8, OLIVE, { mat: "std:corrug", tile: 3 }); deco(w, vx, Y, vz, 7, 0.9, 2.2, INK);
  w.box(vx + 7, Y, vz, 3, 1.8, 2.2, OLIVE2, { mat: "paint" });
  w.cyl(vx - 5.5, Y, vz, 0.14, 12, SILVER, { mat: "metal", rt: 0.08 }); K.blink.add(vx - 5.5, Y + 12.3, vz, RED, 0.3, 1);
  // 언덕 어귀 표지판 (남쪽 비탈 아래, 비행로 옆)
  for (const s of [-1, 1]) w.cyl(118 + s * 3.2, w.h(118 + s * 3.2, -226), -226, 0.14, 4.2, STEEL, { rt: 0.14 });
  const sy = w.h(118, -226) + 3.4; deco(w, 118, sy - 0.75, -226, 7.2, 1.5, 0.2, OLIVE2); S.add("sam", 118, sy, -225.88, 7, { height: 1.2 });
}

// ── 탄약고 (동): 흙더미는 지형, 여기서는 콘크리트 앞벽·철문·환기구와 마당, 방폭 둑 어귀, 피뢰 철탑 ──
function munitions(w, K, S) {
  const [mx, mz] = MUN;
  IGLOOS.forEach(([ix, iz, dx, dz], i) => {
    const fx = ix + dx * IGLOO.front, fz = iz + dz * IGLOO.front, T = 6, W = 2 * IGLOO.hw + 2, H = IGLOO.h + 1.2, sx = dx ? T : W, sz = dx ? W : T;
    w.box(fx, 0, fz, sx, H, sz, CONC, { mat: "std:concrete", tile: 5 });
    const ox = fx + dx * (T / 2 + 0.04), oz = fz + dz * (T / 2 + 0.04), ry = dx ? -90 : dz > 0 ? 0 : 180;
    deco(w, ox, 0, oz, dx ? 0.1 : 8, 5.2, dx ? 8 : 0.1, 0x4f5d4a, { mat: "std:panel", tile: 2 });                      // 철문
    deco(w, ox, 2.4, oz, dx ? 0.14 : 0.25, 0.3, dx ? 0.25 : 0.14, DARK);
    deco(w, ox, H - 0.9, oz, dx ? 0.1 : W, 0.5, dx ? W : 0.1, YEL, { mat: "std:hazard", tile: 2, ao: false });
    S.add(`H${i + 1}`, ox + dx * 0.06, 6.2, oz + dz * 0.06, 2.6, { ry });
    w.cyl(ix - dx * 4, IGLOO.h - 0.2, iz - dz * 4, 0.45, 1.8, SILVER, { mat: "metal" }); deco(w, ix - dx * 4, IGLOO.h + 1.6, iz - dz * 4, 1.5, 0.25, 1.5, DARK);   // 환기구
    flat(w, fx + dx * 9, fz + dz * 9, dx ? 12 : 16, dx ? 16 : 12, CONC2, { mat: "std:concrete", tile: 6 });                // 문 앞 하역장
    dot(w, ox, 5.8, oz, 0xffd9a0, 0.45);
  });
  // 마당을 남북으로 꿰는 길(순환 비행로 밑)과 가운데 하역 마당
  flat(w, 284, -110, 11, 220, 0x8f8b80, { mat: "std:concrete", tile: 6 });
  flat(w, mx + 2, mz, 26, 44, CONC2, { mat: "std:concrete", tile: 6, y: 0.02 });
  for (const s of [-1, 1]) paint(w, 284 + s * 5.2, -110, 0.25, 220, YEL, 0.11);
  // 방폭 둑 어귀: 기둥과 들어 올린 차단기, 경고판
  for (const z of [-122, -98]) { w.box(266, 0, z, 2, 4.6, 2, CONC, { mat: "std:concrete" }); dot(w, 266, 4.9, z, 0xff5030, 0.5); }
  w.pipe(266, 3.4, -122, 266, 9.5, -117, 0.12, WH, { col: false });
  deco(w, 264.9, 5.2, -143.5, 0.2, 2.2, 13, RED); S.add("ammo", 264.78, 6.3, -143.5, 12.4, { height: 1.8, ry: -90 });
  deco(w, 265.9, 5.2, -143.5, 0.2, 2.2, 13, RED); S.add("ammo", 266.02, 6.3, -143.5, 12.4, { height: 1.8, ry: 90 });
  for (const z of [-149, -138]) w.cyl(265.4, 0, z, 0.2, 7.5, STEEL, { rt: 0.2 });
  // 피뢰 철탑 넷과 가공 지선(구역 고유 장치): 탄약고 위에 친 낙뢰 보호선
  const M4 = [[265, -150], [334, -150], [265, -70], [334, -70]];
  for (const [x, z] of M4) { lattice(w, x, 0, z, 1.1, 30, 6, WH, { color2: RED, t: 0.28, open: "z" }); w.cyl(x, 30, z, 0.08, 4, SILVER, { col: false, rt: 0.03 }); K.blink.add(x, 34.3, z, RED, 0.34, z < -100 ? 0 : 1); }
  for (const [a, b] of [[0, 1], [2, 3], [0, 2], [1, 3]]) wire(w, [M4[a][0], 30, M4[a][1]], [M4[b][0], 30, M4[b][1]], 0.07, 0x6a7078);
  // 조립 차양(동쪽 가장자리)과 폭탄 운반 수레
  const ax = 332.4, az = mz;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) w.cyl(ax + sx * 3.4, 0, az + sz * 9, 0.22, 5, STEEL, { rt: 0.22 });
  w.box(ax, 5, az, 8, 0.4, 20, 0x6d7a5e, { mat: "std:corrug", tile: 3 });
  for (let k = 0; k < 3; k++) {
    const z = az - 6 + k * 6;
    deco(w, ax, 0.5, z, 4.6, 0.3, 1.9, YEL, { mat: "paint" });
    for (const u of [-1.6, 1.6]) for (const v of [-0.8, 0.8]) deco(w, ax + u, 0, z + v, 0.5, 0.6, 0.3, INK);
    for (const v of [-0.45, 0.45]) { w.pipe(ax - 1.8, 1.05, z + v, ax + 1.5, 1.05, z + v, 0.34, OLIVE2, { col: false }); deco(w, ax + 1.5, 0.82, z + v - 0.03, 0.5, 0.5, 0.06, YEL); }
  }
  tug(w, 326, mz + 22, 250, 0x6d7a5e);
  for (const z of [-144, -76]) { w.box(331, 0, z, 6, 2.6, 2.4, 0x5d6b3c, { mat: "std:corrug", tile: 2 }); }                 // 빈 탄약 상자 컨테이너
}

// ── 비상대기 구역 (서): 강화 격납고 둘(여섯 장 콘크리트 판 아치, 앞뒤가 트여 남북으로 관통), 주기장, 사이렌 탑 ──
function alertPad(w, K, S) {
  const [ax, az] = ALERT, { x: sx, zs, R, L } = SHELTER, t = 1.4, chord = 2 * R * Math.tan(Math.PI / 12) + 0.5;
  flat(w, ax - 3, az, 70, 62, CONC, { mat: "std:concrete", tile: 6 });
  flat(w, -252, az, 34, 14, CONC, { mat: "std:concrete", tile: 6 });                      // 계류장으로 이어지는 유도로(담장 트인 곳)
  paint(w, -262, az, 54, 0.3, YEL, 0.11);
  ring(w, ax, 0.12, az, 30, 0.2, YEL, { pitch: 90, col: false, seg: 48 });
  zs.forEach((z, i) => {
    for (let k = 0; k < 6; k++) {
      const a = ((15 + 30 * k) * Math.PI) / 180, px = sx + Math.cos(a) * R, py = Math.sin(a) * R;
      w.box(px, py - t / 2, z, chord, t, L, k % 2 ? 0x8d927a : 0x9c9886, { rz: 15 + 30 * k + 90, mat: "std:concrete", tile: 5 });
    }
    flat(w, sx, z, 2 * R - 2, L + 8, CONC2, { mat: "std:concrete", tile: 6, y: 0.02 });
    paint(w, sx, z, 0.3, L + 8, YEL, 0.12);
    for (const s of [-1, 1]) {
      w.box(sx + s * (R + 0.2), 0, z + (i ? -1 : 1) * (L / 2 + 0.4), 2.2, 4.4, 0.8, CONC2, { mat: "std:concrete" });   // 문턱 날개벽(주기장 쪽)
      deco(w, sx + s * 9.6, 7.3, z + (i ? -1 : 1) * (L / 2 + 0.1), 0.5, 0.5, 0.2, 0xfff0c8, { mat: "glow" });
    }
    deco(w, sx, 10.6, z + (i ? -1 : 1) * (L / 2 + 0.1), 4, 2.4, 0.3, 0x8d927a); S.add(`A${i + 1}`, sx, 11.8, z + (i ? -1 : 1) * (L / 2 + 0.27), 3.4, { ry: i ? 180 : 0 });
    w.gap("강화 격납고 관통", sx, 5, z, 0, 18, 9, 300);
  });
  // 5분 대기 전투기 둘(주기장 서쪽 가장자리)과 전원 수레, 급유차
  fighter(0x8d96a3).place(w, ax - 35, 0, az - 13, 0);
  fighter(0x7f8996).place(w, ax - 35, 0, az + 13, 0);
  w.box(ax - 31.5, 0, az, 1.4, 1.1, 2.2, YEL, { mat: "paint" });
  fuelTruck(w, ax - 34, az + 27, 20);
  // 사이렌 탑(구역 고유 장치): 빨강·흰 바둑무늬 감시실을 얹은 격자탑
  const tx = ax - 31, tz = az - 31, H = 17;
  lattice(w, tx, 0, tz, 2, H, 4, WH, { color2: RED, t: 0.36, open: "x" });
  w.box(tx, H, tz, 5.4, 0.4, 5.4, DARK, { mat: "paint" });
  w.box(tx, H + 0.4, tz, 4.4, 3.2, 4.4, WH, { mat: "paint" });
  for (let k = 0; k < 4; k++) for (let j = 0; j < 2; j++) if ((k + j) % 2 === 0) { deco(w, tx - 1.65 + k * 1.1, H + 0.4 + j * 1.6, tz + 2.22, 1.1, 1.6, 0.06, RED); deco(w, tx + 2.22, H + 0.4 + j * 1.6, tz - 1.65 + k * 1.1, 0.06, 1.6, 1.1, RED); }
  deco(w, tx, H + 3.6, tz, 5, 0.3, 5, RED);
  for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) deco(w, tx + u * 1.3, H + 3.9, tz + v * 1.3, 1.1, 0.9, 1.1, YEL, { mat: "paint" });
  K.blink.add(tx, H + 5.3, tz, RED, 0.36, 1);
  // 대기실
  const hx = ax - 25, hz = az + 37;
  w.box(hx, 0, hz, 9, 3.4, 6, CREAM, { mat: "std:concrete" }); gableRoof(w, hx, 3.4, hz, 9.8, 7, 1.3, 0x4f7a5a, { mat: "std:corrug" });
  S.add("alert", hx + 4.56, 2.5, hz, 5, { height: 0.85, ry: 90 });
  mast(w, K, ax - 38, az, 18, 90);
}

// ── 엔진 시운전장 (남서): 묶어 둔 전투기, 배기 편향판(뒤는 지형 둑), 방음벽, 줄무늬 굴뚝, 통제 벙커 ──
function testCell(w, K, S) {
  const [cx, cz] = CELL;
  flat(w, cx, cz + 12, 62, 84, 0xb1ada2, { mat: "std:concrete", tile: 6 });
  ring(w, cx, 0.12, cz, 30, 0.2, YEL, { pitch: 90, col: false, seg: 48 });
  fighter(0x9aa2ad).place(w, cx, 0, cz + 40, 0);
  for (const s of [-1, 1]) { wire(w, [cx + s * 1.6, 1.2, cz + 41], [cx + s * 6, 0.1, cz + 44], 0.06, YEL); deco(w, cx + s * 6, 0, cz + 44, 0.8, 0.3, 0.8, DARK); }
  for (const s of [-1, 1]) for (const v of [-1, 1]) deco(w, cx + s * 1.6, 0, cz + 41.2 + v * 0.75, 0.8, 0.5, 0.4, YEL, { mat: "paint" });   // 바퀴 고임목
  // 배기 편향판(구역 고유 장치): 뒤로 젖힌 강판 아홉 장 + 받침대
  const dz = cz + 52;
  for (let k = -4; k <= 4; k++) {
    w.box(cx + k * 2.9, 0.2, dz + 1.6, 2.7, 8.2, 0.4, k % 2 ? 0x6f7884 : 0x59616c, { mat: "std:panel", tile: 3, rx: 32 });
    deco(w, cx + k * 2.9, 0, dz + 4.4, 0.3, 5.6, 0.3, STEEL);
  }
  w.col.addBox(V3(cx, 3.4, dz + 2.6), V3(13.2, 3.4, 2.6));
  deco(w, cx, 0, dz - 0.6, 26.6, 0.5, 0.5, YEL, { mat: "std:hazard", tile: 2 });
  deco(w, cx, 6.6, dz + 4.4, 26.4, 0.3, 0.3, STEEL);
  // 서쪽 방음벽과 줄무늬 굴뚝
  w.box(cx - 34.5, 0, cz + 12, 1, 9, 80, 0x9d998d, { mat: "std:concrete", tile: 6 });
  deco(w, cx - 33.96, 6.4, cz + 12, 0.06, 1.2, 80, OLIVE2);
  striped(w, cx - 30, 0, cz + 56, 1.5, 24, 6); K.blink.add(cx - 30, 24.6, cz + 56, RED, 0.36, 0);
  // 통제 벙커: 좁은 관측창이 주기장 쪽을 본다
  const bx = cx + 28, bz = cz + 44;
  w.box(bx, 0, bz, 8, 4.2, 9, 0x9d998d, { mat: "std:concrete", tile: 5 }); deco(w, bx, 4.2, bz, 8.8, 0.5, 9.8, 0x7d7a70);
  deco(w, bx - 4.04, 2.2, bz, 0.08, 0.9, 6, 0x2d4152, { mat: "paint" });
  S.add("cell", bx - 4.06, 3.5, bz, 6.4, { height: 0.9, ry: -90 });
  mast(w, K, cx + 30, cz + 6, 18, 90); mast(w, K, cx - 31, cz - 24, 18, 90);
  fuelTruck(w, cx + 27, cz + 28, 0);
}

// ── 퇴역기 보관소 (남): 가운데는 비우고 가장자리에 퇴역 기체, 남쪽 가장자리에 해체용 문형 크레인 ──
function boneyard(w, K, S) {
  const [cx, cz] = BONE, F1 = 0xa9a598, F2 = 0x97988c, F3 = 0xb4ad9a;
  ring(w, cx, 0.12, cz, 30, 0.2, 0xe7dfc8, { pitch: 90, col: false, seg: 48 });
  transport(0x8f9486).place(w, cx - 46, 0, cz - 22, 25);
  fighter(F1).place(w, cx - 58, 0, cz + 14, 80); fighter(F2).place(w, cx - 56, 0, cz + 32, 100);
  fighter(F3).place(w, cx + 53, 0, cz - 24, -95); fighter(F1).place(w, cx + 55, 0, cz - 6, -80);
  helicopter(0x7d8468).place(w, cx + 52, 0, cz + 22, 200);
  uav(0xc4c6c2).place(w, cx - 30, 0, cz - 46, 12); trainer(0xd9d5c8).place(w, cx + 26, 0, cz - 40, 200);
  // 뜯어 낸 날개 더미와 엔진 덮개, 폐타이어
  for (let k = 0; k < 4; k++) deco(w, cx + 60 + (k % 2) * 0.8, k * 0.5, cz + 44, 3.2, 0.4, 13 - k * 1.5, [F1, F2, F3, F2][k], { mat: "paint", ry: k * 4 });
  w.col.addBox(V3(cx + 60, 1, cz + 44), V3(1.8, 1, 6.5));
  for (const [u, v] of [[-64, 46], [-60, 49], [-66, 50]]) w.pipe(cx + u, 1.1, cz + v - 2.2, cx + u, 1.1, cz + v + 2.2, 1.1, F2);
  for (const [u, v] of [[40, -47], [43, -46], [41.5, -44]]) w.cyl(cx + u, 0, cz + v, 0.6, 1.2, INK, { mat: "paint", col: false });
  w.container(cx - 62, 0, cz - 46, 0, 0x6d7a5e); w.container(cx - 62, 2.6, cz - 46, 0, 0x8a8f99); w.container(cx + 62, 0, cz - 46, 90, 0x3f6f8a);
  // 문형 크레인(구역 고유 장치): 동체 토막을 매달고 선 노란 해체 크레인
  const gz = cz + 44, H = 21, x0 = cx - 22, x1 = cx + 22;
  for (const x of [x0, x1]) for (const s of [-1, 1]) beam(w, [x, 0, gz + s * 6], [x, H, gz + s * 0.8], 0.9, YEL);
  for (const x of [x0, x1]) deco(w, x, 9, gz, 0.6, 0.6, 6.6, YEL);
  w.box(cx, H, gz, x1 - x0 + 6, 2, 1.8, YEL, { mat: "paint" });
  deco(w, cx, H + 2, gz, x1 - x0 + 6, 0.2, 2.2, DARK);
  w.box(cx + 5, H - 1.4, gz, 3, 1.4, 2.6, DARK, { mat: "paint" });
  for (const s of [-1, 1]) wire(w, [cx + 5 + s * 0.6, H - 1.4, gz], [cx + 5 + s * 4.6, 8.2, gz], 0.09, INK);
  w.pipe(cx - 1, 6.2, gz, cx + 11, 6.2, gz, 2.1, F1);                                         // 매달린 동체 토막
  deco(w, cx + 11.1, 4.2, gz, 0.2, 4, 4, 0x3a3f48);
  w.pipe(cx - 17, 2.3, gz, cx - 5, 2.3, gz, 2.1, F2); for (const u of [-15, -7]) deco(w, cx + u, 0, gz, 0.6, 0.5, 4.6, STEEL);   // 받침대 위의 다음 토막
  K.blink.add(x0, H + 2.5, gz, RED, 0.34, 0); K.blink.add(x1, H + 2.5, gz, RED, 0.34, 1);
  // 어귀 표지판
  for (const s of [-1, 1]) w.cyl(cx - 20 + s * 4.6, 0, cz - 50, 0.16, 5, STEEL, { rt: 0.16 });
  deco(w, cx - 20, 3.4, cz - 50, 10, 1.6, 0.2, NAVY); S.add("bone", cx - 20, 4.2, cz - 50.12, 9.6, { height: 1.3, ry: 180 });
}

// ── 마을 장터 (남동): 정문 길 끝의 포장 마당. 정자·버스 종점·좌판·정미소(굴뚝)·느티나무는 가장자리에 ──
function square(w, K, S) {
  const [cx, cz] = SQUARE;
  flat(w, cx, cz, 62, 62, 0xc6beac, { mat: "std:concrete", tile: 6 });
  flat(w, cx, 257, 8, 12, 0x4f5258, { mat: "std" });
  ring(w, cx, 0.12, cz, 30, 0.2, 0xf2f0ea, { pitch: 90, col: false, seg: 48 });
  // 정자 (북서 귀퉁이)
  { const x = cx - 25, z = cz - 25; w.box(x, 0, z, 6.4, 0.8, 6.4, 0xb5ada0, { mat: "std:rock", tile: 2 }); for (const sx of [-1, 1]) for (const sz of [-1, 1]) w.cyl(x + sx * 2.6, 0.8, z + sz * 2.6, 0.2, 3, 0x7a3a2c, { rt: 0.2 }); gableRoof(w, x, 3.8, z, 8, 8.4, 2, TILE, { mat: "std:corrug" }); }
  // 버스 종점 (북동 귀퉁이)
  { const x = cx + 26, z = cz - 24; w.box(x, 0.5, z, 2.6, 2.7, 10.5, 0x3d8b5a, { mat: "paint" }); deco(w, x, 2, z, 2.66, 0.9, 9.6, 0x22303c, { mat: "paint" }); for (const v of [-3.4, 3.4]) for (const u of [-1.1, 1.1]) deco(w, x + u, 0, z + v, 0.4, 0.9, 0.9, INK); deco(w, x - 5, 2.6, z, 2.4, 0.2, 8, 0x2f6fb0); for (const v of [-3.6, 3.6]) w.cyl(x - 5.8, 0, z + v, 0.1, 2.6, STEEL, { col: false }); }
  // 좌판 넷 (남쪽 가장자리)
  for (let k = 0; k < 4; k++) { const x = cx - 20 + k * 9, z = cz + 28; w.box(x, 0, z, 5, 1, 2.4, 0x8a6a40, { mat: "paint" }); for (const u of [-2.3, 2.3]) w.cyl(x + u, 0, z + 1.1, 0.07, 2.8, STEEL, { col: false }); deco(w, x, 2.7, z + 0.2, 5.6, 0.14, 3.4, [RED, 0x2f6fb0, YEL, 0x3d8b5a][k], { rx: 8 }); }
  // 정미소와 벽돌 굴뚝(멀리서 보이는 마을 표지)
  { const x = cx + 46, z = cz + 20; w.box(x, 0, z, 20, 7, 14, 0xb9b3a4, { mat: "std:corrug", tile: 3 }); gableRoof(w, x, 7, z, 21, 15.6, 3, 0x7a3a2c, { mat: "std:corrug" }); deco(w, x - 10.06, 0, z, 0.1, 4.4, 5, 0x4a3a2c); S.add("mill", x - 10.1, 5.6, z, 8, { height: 1.4, ry: -90 });
    w.cyl(x - 12, 0, z + 11, 1.5, 23, 0x9a4a36, { mat: "std:concrete", tile: 3, rt: 1.0 }); deco(w, x - 12, 21, z + 11, 2.4, 0.8, 2.4, 0xe7e2d2); }
  // 솔밭 언덕 꼭대기의 중계탑
  { const [kx, kz] = KNOLL, y = w.h(kx, kz); lattice(w, kx, y - 0.5, kz, 1.6, 22, 5, WH, { color2: RED, t: 0.3, open: "z" }); for (const s of [-1, 1]) deco(w, kx + s * 2.1, y + 18, kz, 0.5, 2.6, 1.6, 0xe7e2d2); K.blink.add(kx, y + 22.2, kz, RED, 0.36, 1); }
  flora(w).round(cx - 26, cz + 24, 2.2, 0.26, 0.5);   // 느티나무
}

// ── 배수로: 바닥 물, 농로 다리 둘(밑으로 빠지는 선택 경로), 동쪽 끝 수문 ──
function ditch(w) {
  const { z, x1 } = DITCH, x0 = -420;
  w.box((x0 + x1 - 8) / 2, -DITCH.depth + 0.12, z, x1 - 8 - x0, 0.06, 7.4, 0x587f86, { col: false, ao: false });
  for (const x of [-120, 40]) {
    w.box(x, -0.25, z, 6, 0.7, 23, CONC2, { mat: "std:concrete", tile: 4 });
    for (const s of [-1, 1]) { w.box(x + s * 2.8, 0.45, z, 0.25, 1.0, 23, 0xd8d2c4, { mat: "paint", col: false }); }
    w.gap("배수로 다리 밑", x, -2.6, z, 90, 10, 4, 350);
  }
  w.box(x1 - 4, -DITCH.depth, z, 3, DITCH.depth + 1.2, 16, CONC, { mat: "std:concrete", tile: 4 });
  deco(w, x1 - 5.56, -DITCH.depth + 0.4, z, 0.1, 2.6, 3.4, 0x2a2e36);
  for (const s of [-1, 1]) w.cyl(x1 - 4, 1.2, z + s * 3, 0.16, 1.6, STEEL, { col: false }); deco(w, x1 - 4, 2.6, z, 0.5, 0.4, 7, 0x3a6f9a, { mat: "paint" });
}

export function lanes(w) {
  lane(w, LANES.ring, { color: 0x5ff0ff, minY: 0 });
  for (const k of ["north", "east", "west", "south", "bone", "cell"]) lane(w, LANES[k], { color: 0xb6ff5a, minY: 0 });
}

export function outer(w, K, S) {
  samHill(w, K, S); munitions(w, K, S); alertPad(w, K, S); testCell(w, K, S); boneyard(w, K, S); ditch(w); lanes(w); square(w, K, S);
}
