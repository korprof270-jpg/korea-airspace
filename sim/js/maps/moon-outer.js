// 달 기지 · 바깥 고리(V1.69 확장, 반경 300 → 400)의 새 구역 4곳과 주 비행로 유도등
//  동   얼음 채굴 분지 — 해가 들지 않는 깊은 구덩이 바닥의 얼음을 시추해 녹인다. 북쪽 테두리 위 전초 기지(예전엔 원경)가 이곳 숙소다
//  남동 추진제 저장소 — 얼음에서 뽑은 수소·산소를 구형 탱크에 모은다. 폭발 위험 때문에 기지에서 멀리, 발사대와는 릴 하나 건너에 둔다
//  남   1세대 폐기지 — 평원에 지금 기지를 세우기 전, 남쪽 고지대 단구에 흙을 덮어 지었던 첫 기지. 버려진 원자로와 통신탑이 남아 있다
//  서   제2 착륙장 — 무거운 화물선을 받는 외딴 착륙장. 활주 끝 언덕에 처박힌 화물선 동체가 그대로 있다
// 구조물은 모두 배치 API(w.box 등)로 만들고, 구역 가운데(지름 60m)는 비워 둔다. 임무 장치는 모양만 있다(로직은 돌파 작전 개편 때)
// 달은 하늘이 검고 땅이 잿빛이라 표지가 중요하다 → 랜드마크 꼭대기와 들머리에 꺼지지 않는 표지등을 단다(깜빡이지 않는다)
import { ICE, SHELF, PASS } from "./moon-terrain.js";
import { beam, ring, dome, octa, ball, lattice, WH, WH2, ORG, DK, GREY, GOLD, CYA, AMB, GRN, RED, CONC, NAVY } from "./moon-kit.js";
import { lane as guideLane } from "./lanes.js";

const DEG = Math.PI / 180;
const ICEBLUE = 0xcfeaff, OLD = 0xb9b4a6, OLD2 = 0x8f8b80, TOWER_RED = 0xd9432f, LANE = 0x5ff0ff;
const xz = (p) => p.map((q) => [q[0], q[1]]);

// 구역 중심(작전 구역 목록 strikezones.js 와 같은 좌표) — 가운데는 열린 터
export const ZONE = { ice: [ICE.x, ICE.z], depot: [SHELF.depot[0], SHELF.depot[1]], old: [SHELF.old[0], SHELF.old[1]], field: [SHELF.field[0], SHELF.field[1]] };

// ── 주 비행로 [x, z] 꺾은선 (폭 22m). 릴을 건너는 곳은 유도등이 골짜기 바닥으로 내려갔다 올라온다 ──
export const LANES = [
  [[188, -8], ...xz(PASS.ice), [ICE.x - 6, ICE.z]],                    // 빨간 기지 → 릴 나루(용암 동굴 북쪽 입구 앞) → 얼음 분지
  xz(PASS.pipe),                                                       // 얼음 분지 → 배관 골 → 추진제 저장소
  [[150, 114], ...xz(PASS.launch)],                                    // 발사대 → 릴(자연 다리 남쪽) → 추진제 저장소
  xz(PASS.south),                                                      // 추진제 저장소 → 남쪽 고지대 골 → 1세대 폐기지
  [[26, 112], [30, 160], ...xz(PASS.old)],                             // 착륙장 → 릴 → 1세대 폐기지
  xz(PASS.ridge),                                                      // 1세대 폐기지 → 남서 능선길(채굴 크레이터 뒤) → 제2 착륙장
  [[-188, -10], ...xz(PASS.field)],                                    // 파란 기지 → 제2 착륙장
];
export function lanes(w) { for (const l of LANES) guideLane(w, l, { color: LANE }); }

// 구역 중심에서 방위 az(도, +x 가 0°, +z 가 90°)·거리 r 인 점
const pol = (c, az, r) => [c[0] + Math.cos(az * DEG) * r, c[1] + Math.sin(az * DEG) * r];
// 꺼지지 않는 표지등: 가는 기둥 + 빛나는 구
function beacon(w, x, y, z, h, color, r = 0.9) { w.pipe(x, y, z, x, y + h, z, 0.14, WH2, { col: false }); ball(w, x, y + h + r * 0.6, z, r, color); }
// 투광등: 기둥 + 가운데를 보는 등판 + 바닥의 빛 웅덩이
function flood(w, c, az, r, color = 0xdfeaff, h = 13) {
  const [x, z] = pol(c, az, r), y = w.h(x, z), [px, pz] = pol(c, az, r * 0.5);
  w.pipe(x, y - 0.3, z, x, y + h, z, 0.2, DK);
  w.box(x, y + h, z, 2.6, 0.9, 0.5, color, { mat: "glow", col: false, ry: 90 - az });
  w.pool(px, w.h(px, pz) + 0.1, pz, 15, color, 0.26);
}
// 눕힌 원통(양 끝이 둥글다): 가운데 x,y,z · 길이 L · 수평 방위 ry(도)
function tube(w, x, y, z, L, R, ry, color, o = {}) {
  const dx = Math.cos(ry * DEG) * L / 2, dz = Math.sin(ry * DEG) * L / 2;
  w.pipe(x - dx, y, z - dz, x + dx, y, z + dz, R, color, { mat: "paint", ...o });
}

// ── 동: 얼음 채굴 분지 ───────────────────────────────────────
function iceBasin(w) {
  const c = ZONE.ice, H = (x, z) => w.h(x, z);
  // 랜드마크: 시추탑(북쪽 벽 아래). 격자탑 + 가운데 시추관 + 꼭대기 청록 표지등
  {
    const [x, z] = pol(c, -90, 39), y = H(x, z);
    w.box(x, y - 3, z, 13, 4, 13, CONC, { mat: "std:concrete", tile: 5 });
    lattice(w, x, y + 1, z, 4, 50, 8, ORG, { color2: WH, t: 0.6, open: "x" });
    w.pipe(x, y + 1, z, x, y + 51, z, 0.55, DK);
    w.box(x, y + 51, z, 10, 1, 10, DK, { mat: "paint" });
    w.box(x, y + 52, z, 4.5, 3.2, 4.5, WH, { mat: "paint", col: false });
    w.box(x, y + 20, z + 4.2, 6, 1.1, 0.2, CYA, { mat: "glow", col: false }); w.box(x, y + 36, z + 4.2, 6, 1.1, 0.2, CYA, { mat: "glow", col: false });
    beacon(w, x, y + 55, z, 7, CYA, 1.5);
    // 시추탑 옆 권양기실과 시추관 더미
    w.box(x - 12, y - 2, z + 2, 7, 6, 8, WH2, { mat: "std:panel", tile: 3 }); w.box(x - 8.45, y + 1, z + 2, 0.1, 1.4, 4, CYA, { mat: "glow", col: false });
    for (let i = 0; i < 4; i++) tube(w, x + 12, y - 0.4 + (i >> 1) * 1.1, z + 3 + (i & 1) * 1.2, 11, 0.5, 0, GREY, { col: i === 3 });
  }
  // 임무 장치: 얼음 용융로(남동 구석) — 굵은 가마 + 주황 띠 + 굴뚝 둘. 여기서 나온 물이 배관을 타고 저장소로 간다
  {
    const [x, z] = pol(c, 38, 37), y = H(x, z) - 1.5;
    w.cyl(x, y, z, 6.2, 11, DK, { mat: "paint" });
    w.cyl(x, y + 3.4, z, 6.35, 1.3, AMB, { mat: "glow", col: false });
    dome(w, x, y + 11, z, 6.2, WH2, { sy: 0.55, col: false });
    for (const s of [-1, 1]) { w.cyl(x + s * 3, y + 11, z - 2, 0.8, 9, GREY, { mat: "paint" }); w.cyl(x + s * 3, y + 20, z - 2, 1.0, 0.8, ORG, { mat: "paint", col: false }); }
    w.cyl(x - 9.5, y, z + 1, 3, 7.5, WH, { mat: "paint" }); w.cyl(x - 9.5, y + 7.5, z + 1, 3, 1.4, WH, { mat: "paint", rt: 1.2, col: false });
    w.pipe(x - 6.5, y + 5, z + 1, x - 3, y + 7, z, 0.5, ORG, { col: false });
    // 얼음을 퍼 넣는 경사 컨베이어
    beam(w, [x - 4, y + 12, z - 9], [x - 16, H(x - 16, z - 22) + 0.6, z - 22], 1.4, GREY, { tw: 2.2 });
    beacon(w, x, y + 14.4, z, 5, AMB, 1.0);
  }
  // 잘라 낸 얼음 블록 더미(북서·남서 가장자리, 엄폐물)
  for (const [az, r, n] of [[-140, 35, 4], [-122, 38, 3], [128, 36, 4], [146, 34, 2]]) {
    const [x, z] = pol(c, az, r), y = H(x, z) - 0.4;
    for (let i = 0; i < n; i++) w.box(x + (i % 2) * 4.3 - 2, y + (i >> 1) * 3.1, z + ((i >> 1) ? 0.6 : 0), 4, 3, 4, i % 3 ? ICEBLUE : 0xa9d6f5, { mat: "paint", ry: az + i * 7 });
  }
  // 얼음 운반 차량(동쪽 벽 아래)
  {
    const [x, z] = pol(c, -15, 35), y = H(x, z);
    w.box(x, y + 1, z, 5, 2.2, 9, ORG, { mat: "paint" }); w.box(x, y + 3.2, z - 2.8, 4, 1.8, 3, WH, { mat: "paint", col: false }); w.box(x, y + 3.2, z + 1.8, 4.4, 1.6, 5, ICEBLUE, { mat: "paint", col: false });
    for (const s of [-1, 1]) w.box(x + s * 2.7, y, z, 1, 1.6, 8.4, DK, { mat: "paint", col: false });
  }
  for (const az of [-48, 75, 112, 158]) flood(w, c, az, az > 150 ? 43 : 40, 0xcfe6ff, 14);
  // 서쪽 들머리 양쪽 테두리 위의 문 표지등(평원에서 분지 입구가 보이게)
  for (const s of [-1, 1]) { const [x, z] = pol(c, ICE.notch / DEG + s * 33, ICE.R + 2); beacon(w, x, H(x, z), z, 12, CYA, 1.3); }
}

// ── 배관: 용융로 → 배관 골 동쪽 기슭 → 저장소 탱크 ──────────────
function pipeline(w) {
  const P = PASS.pipe, pts = [];
  let acc = 0;
  for (let i = 0; i < P.length - 1; i++) {
    const [ax, az] = P[i], [bx, bz] = P[i + 1], L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L;
    for (let d = 0; d < L; d += 15, acc += 15) if (acc > 52 && acc < 306) pts.push([ax + ux * d + uz * 17, az + uz * d - ux * 17]);   // 골의 동쪽 가장자리(비행로 밖)
  }
  const a = pol(ZONE.ice, 52, 42), b = pol(ZONE.depot, -42, 44);
  const all = [a, ...pts, b].map(([x, z]) => [x, w.h(x, z) + 2.6, z]);
  for (let i = 0; i < all.length - 1; i++) {
    const p = all[i], q = all[i + 1];
    w.pipe(p[0], p[1], p[2], q[0], q[1], q[2], 0.85, i % 4 === 2 ? ORG : WH2, { mat: "paint" });
    w.box(q[0], q[1] - 2.9, q[2], 1.2, 2.4, 1.2, GREY, { mat: "paint", col: false });
    if (i % 5 === 2) ball(w, q[0], q[1] + 1.5, q[2], 0.45, AMB);
  }
}

// ── 남동: 추진제 저장소 ──────────────────────────────────────
function depot(w) {
  const c = ZONE.depot, y = SHELF.depot[3];
  // 구형 탱크 넷(동~남동 가장자리): 다리 넷 + 주황 허리띠
  for (const [i, az] of [-28, 2, 32, 62].entries()) {
    const [x, z] = pol(c, az, 38), R = 7.2, cy = y + 10.2;
    w.sph(x, cy, z, R, i % 2 ? WH2 : WH, { mat: "paint" });
    ring(w, x, cy, z, R + 0.05, 0.4, ORG, { pitch: 90, col: false, seg: 24 });
    for (let k = 0; k < 4; k++) { const a = (k / 4) * Math.PI * 2 + 0.6; w.pipe(x + Math.cos(a) * 5.6, y - 0.3, z + Math.sin(a) * 5.6, x + Math.cos(a) * 5, cy - 3, z + Math.sin(a) * 5, 0.35, GREY, { col: false }); }
    w.pipe(x, cy + R, z, x, cy + R + 2.2, z, 0.12, WH2, { col: false }); ball(w, x, cy + R + 2.5, z, 0.5, i % 2 ? AMB : CYA);
    if (i) { const [px, pz] = pol(c, az - 30, 38); w.pipe(px, y + 3, pz, x, y + 3, z, 0.4, ORG, { col: false }); }
  }
  // 랜드마크: 벤트 탑(남쪽 끝). 붉고 흰 격자탑 꼭대기에 꺼지지 않는 주황 불꽃등
  {
    const [x, z] = pol(c, 96, 39);
    lattice(w, x, y - 0.5, z, 2.4, 48, 8, TOWER_RED, { color2: WH, t: 0.5 });
    w.pipe(x, y, z, x, y + 50, z, 0.5, GREY, { col: false });
    w.cyl(x, y + 50, z, 1.1, 4.5, AMB, { rt: 0.25, mat: "glow", col: false });
    ball(w, x, y + 49.6, z, 1.3, AMB);
    ball(w, x, y + 24, z + 2.6, 0.6, AMB);
  }
  // 눕힌 저장 탱크 둘(남서쪽)
  for (const [az, r] of [[113, 41], [125, 41]]) {
    const [x, z] = pol(c, az, r);
    tube(w, x, y + 3.8, z, 13, 3, az + 90, WH2);
    for (const s of [-4, 4]) w.box(x + Math.cos((az + 90) * DEG) * s, y - 0.3, z + Math.sin((az + 90) * DEG) * s, 2, 2.2, 5, CONC, { mat: "std:concrete", ry: -az - 90, col: false });
    ring(w, x, y + 3.8, z, 3.05, 0.25, NAVY, { yaw: -az, col: false, seg: 16 });
  }
  // 임무 장치: 주 밸브 매니폴드(서쪽 가장자리) — 굵은 모관 + 붉은 밸브 바퀴 셋 + 펌프실
  {
    const [x, z] = pol(c, 196, 37), ry = 196 + 90, ux = Math.cos(ry * DEG), uz = Math.sin(ry * DEG);
    tube(w, x, y + 2.4, z, 17, 1.25, ry, GOLD);
    for (const s of [-6, 0, 6]) {
      const vx = x + ux * s, vz = z + uz * s;
      w.pipe(vx, y + 2.4, vz, vx, y + 6.2, vz, 0.3, GREY, { col: false });
      ring(w, vx, y + 6.2, vz, 1.9, 0.26, RED, { yaw: -196, col: false, seg: 16 });
      w.box(vx, y - 0.3, vz, 2.2, 1.6, 2.2, 0xe0b62a, { mat: "paint", col: false, ry: -ry });
    }
    const [hx, hz] = pol(c, 196, 43.5);
    w.box(hx, y - 0.5, hz, 6, 5, 9, WH, { mat: "std:panel", tile: 3, ry: -ry + 90 }); w.box(hx, y + 4.5, hz, 6.6, 0.4, 9.6, ORG, { mat: "paint", col: false, ry: -ry + 90 });
    const [gx, gz] = pol(c, 196, 40.4); w.box(gx, y + 1.4, gz, 0.12, 1.5, 4.6, CYA, { mat: "glow", col: false, ry: -ry + 90 });
    // 발사대 쪽으로 나가는 배관(릴 쪽 골짜기 가장자리에서 땅속으로)
    const a = pol(c, 214, 40), b = pol(c, 222, 62);
    w.pipe(x - ux * 8.5, y + 2.4, z - uz * 8.5, a[0], y + 2.4, a[1], 0.7, WH2, { col: false }); w.pipe(a[0], y + 2.4, a[1], b[0], w.h(b[0], b[1]) - 0.5, b[1], 0.7, WH2);
  }
  // 탱커 로버(북쪽, 두 비행로 사이)
  {
    const [x, z] = pol(c, -97, 40);
    tube(w, x, y + 2.6, z, 7, 1.7, 8, WH); w.box(x - 5.4, y + 0.9, z - 0.8, 3, 2.6, 3.2, ORG, { mat: "paint", ry: -8 });
    for (const s of [-3, 0, 3.4]) w.box(x + s, y, z, 1.5, 1.5, 4.4, DK, { mat: "paint", col: false, ry: -8 });
  }
  flood(w, c, -52, 43, 0xffe8c4); flood(w, c, 80, 43, 0xffe8c4); flood(w, c, 176, 43, 0xffe8c4);
  // 바닥 표시: 가운데 회차 원
  ring(w, c[0], y + 0.14, c[1], 11, 0.16, AMB, { pitch: 90, col: false, mat: "glow", seg: 32 });
}

// ── 남: 1세대 폐기지 ─────────────────────────────────────────
function oldBase(w) {
  const c = ZONE.old, y = SHELF.old[3];
  // 흙에 반쯤 묻힌 원통 거주 모듈 셋(남쪽 벼랑 밑)
  for (const [i, az] of [48, 90, 132].entries()) {
    const [x, z] = pol(c, az, 38), ry = az + 90;
    tube(w, x, y + 1.3, z, 13, 3.6, ry, i === 1 ? OLD : OLD2);
    const [bx, bz] = pol(c, az, 42.5); w.box(bx, y - 1, bz, 17, 3.4, 6, 0x8a8d97, { mat: "std:rock", tile: 5, ry: -ry, rz: 0 });     // 덮은 흙 둔덕
    const [dx, dz] = pol(c, az, 34.3); w.box(dx, y, dz, 2.2, 2.8, 0.5, DK, { mat: "paint", col: false, ry: -ry });                 // 에어록 문
    if (i === 1) { w.box(dx, y + 3.1, dz, 1.2, 0.35, 0.3, AMB, { mat: "glow", col: false, ry: -ry }); w.pool(dx, y + 0.1, dz - 3, 7, AMB, 0.22); }
  }
  // 임무 장치: 구형 원자로(북동 구석) — 반쯤 묻힌 노심 통 + 방사형 방열판 넷 + 초록 표시 고리
  {
    const [x, z] = pol(c, -42, 37);
    w.cyl(x, y - 2, z, 3.6, 8.5, DK, { mat: "paint" });
    dome(w, x, y + 6.5, z, 3.6, OLD, { sy: 0.6, col: false });
    ring(w, x, y + 4.6, z, 3.75, 0.22, GRN, { pitch: 90, col: false, mat: "glow", seg: 20 });
    for (let k = 0; k < 4; k++) { const a = k * 90 + 45, [fx, fz] = pol([x, z], a, 7.6); w.box(fx, y + 0.4, fz, 7.4, 8, 0.35, 0x3a3f4a, { mat: "paint", ry: -a }); w.box(fx, y + 8.4, fz, 7.4, 0.3, 0.4, AMB, { mat: "paint", col: false, ry: -a }); }
    w.box(x, y - 0.6, z, 11, 0.8, 11, CONC, { mat: "std:concrete", tile: 5, col: false, ry: 45 });
  }
  // 랜드마크: 옛 통신탑(북서 구석) — 빛바랜 격자탑, 중턱에 처진 태양 전지 날개 둘, 꼭대기에 아직 켜져 있는 호박색 등
  {
    const [x, z] = pol(c, -137, 38);
    lattice(w, x, y - 0.5, z, 2.6, 44, 7, OLD, { color2: OLD2, t: 0.5 });
    for (const s of [-1, 1]) { w.box(x + s * 8.6, y + 25.5 - 1.6, z, 12, 0.25, 5.4, NAVY, { mat: "paint", rz: s * -14 }); beam(w, [x + s * 2.6, y + 27, z], [x + s * 13.6, y + 23.4, z], 0.3, OLD2, { col: false }); }
    w.pipe(x, y + 43.5, z, x, y + 52, z, 0.2, OLD2, { col: false });
    beam(w, [x - 4, y + 47, z], [x + 4, y + 47.8, z], 0.3, OLD2, { col: false });
    ball(w, x, y + 52.6, z, 1.3, AMB); ball(w, x, y + 22, z + 2.8, 0.5, AMB);
    w.box(x + 8, y - 0.4, z + 6, 6, 3.4, 5, OLD2, { mat: "std:panel", tile: 3 });
  }
  // 쓰러진 옛 태양광 판(북동쪽)과 버려진 로버(서쪽), 빈 연료통
  for (const [i, [az, r]] of [[-66, 42], [-22, 43], [-15, 38]].entries()) { const [x, z] = pol(c, az, r); w.box(x, y + 0.2 + i * 0.3, z, 7, 0.2, 3.6, NAVY, { mat: "paint", ry: az + i * 30, rz: i === 1 ? 24 : 6, col: i === 1 }); w.pipe(x, y - 0.2, z, x, y + 1.4, z, 0.14, OLD2, { col: false }); }
  {
    const [x, z] = pol(c, 156, 35);
    w.box(x, y + 0.9, z, 3.4, 1.3, 5.2, OLD, { mat: "paint", ry: 24 }); w.box(x + 0.3, y + 2.2, z - 0.6, 2.4, 1.2, 2, OLD2, { mat: "paint", col: false, ry: 24 });
    for (const [sx, sz] of [[-1.9, -1.8], [1.9, -1.8], [-1.9, 1.8], [1.9, 1.8]]) { const a = 24 * DEG, px = x + sx * Math.cos(a) + sz * Math.sin(a), pz = z - sx * Math.sin(a) + sz * Math.cos(a); w.sph(px, y + 0.8, pz, 0.9, DK, { mat: "paint", col: false }); }
    w.pipe(x, y + 2.2, z + 1.6, x + 0.6, y + 5.4, z + 2, 0.08, OLD2, { col: false });
  }
  for (const [az, r] of [[18, 38], [24, 41], [-160, 40]]) { const [x, z] = pol(c, az, r); w.cyl(x, y - 0.2, z, 1.3, 2.6, az > 0 ? OLD2 : ORG, { mat: "paint" }); }
  // 바닥 표시: 닳아 버린 옛 착륙 원
  ring(w, c[0], y + 0.14, c[1], 12, 0.14, 0xa3a6ad, { pitch: 90, col: false, seg: 32 });
  w.box(c[0], y + 0.1, c[1], 7, 0.05, 0.8, 0xa3a6ad, { col: false, ao: false }); w.box(c[0], y + 0.1, c[1], 0.8, 0.05, 7, 0xa3a6ad, { col: false, ao: false });
  flood(w, c, 68, 40, 0xffd9a0, 10); flood(w, c, -112, 41, 0xffd9a0, 10);
}

// ── 서: 제2 착륙장과 추락 화물선 ─────────────────────────────
function field(w) {
  const c = ZONE.field, y = SHELF.field[3], [cx, cz] = c;
  // 착륙 표시(바닥 그림만): 호박색 원과 십자, 둘레 표지등 8개
  ring(w, cx, y + 0.14, cz, 14, 0.18, AMB, { pitch: 90, col: false, mat: "glow", seg: 36 });
  w.box(cx, y + 0.1, cz, 9, 0.05, 1.1, WH, { col: false, ao: false }); w.box(cx, y + 0.1, cz, 1.1, 0.05, 9, WH, { col: false, ao: false });
  for (let k = 0; k < 8; k++) { const [x, z] = pol(c, k * 45 + 22.5, 17.5); ball(w, x, y + 0.5, z, 0.32, AMB); }
  // 랜드마크: 추락 화물선 — 북서 언덕에 처박힌 앞 동체, 부러져 들린 뒤 동체, 하늘로 선 꼬리 날개
  {
    const HULL = 0x9aa0aa;
    const a = [cx - 43, y + 4.5, cz + 2], b = [cx - 30, y + 8, cz - 30];          // 앞 동체(머리는 언덕 속)
    w.pipe(a[0], a[1], a[2], b[0], b[1], b[2], 7.4, HULL, { mat: "paint" });
    const d = [cx - 26, y + 9, cz - 38], e = [cx - 12, y + 17, cz - 60];           // 뒤 동체(부러져 들렸다)
    w.pipe(d[0], d[1], d[2], e[0], e[1], e[2], 6.6, HULL, { mat: "paint" });
    // 주황 띠, 찢어진 단면의 어두운 속, 엔진
    for (const t of [0.3, 0.75]) w.pipe(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, a[0] + (b[0] - a[0]) * (t + 0.07), a[1] + (b[1] - a[1]) * (t + 0.07), a[2] + (b[2] - a[2]) * (t + 0.07), 7.6, ORG, { mat: "paint", col: false });
    w.pipe(d[0] + (e[0] - d[0]) * 0.5, d[1] + (e[1] - d[1]) * 0.5, d[2] + (e[2] - d[2]) * 0.5, d[0] + (e[0] - d[0]) * 0.58, d[1] + (e[1] - d[1]) * 0.58, d[2] + (e[2] - d[2]) * 0.58, 6.8, ORG, { mat: "paint", col: false });
    w.sph(b[0] + 1, b[1] + 0.6, b[2] - 2.6, 5.6, DK, { mat: "paint", col: false }); w.sph(d[0] - 1, d[1] - 0.4, d[2] + 2.4, 5, DK, { mat: "paint", col: false });
    w.sph(e[0] + 2.6, e[1] + 1.6, e[2] - 4, 5.4, DK, { mat: "paint" });
    // 꼬리 날개(멀리서 보이는 표지)와 꺼지지 않는 붉은 등
    const fx = cx - 15, fz = cz - 55, fy = y + 20;
    w.box(fx, fy, fz, 1.2, 25, 10, HULL, { mat: "paint", ry: 32, rz: -10 }); w.box(fx + 2.1, fy + 19, fz + 0.4, 1.3, 5, 10.2, ORG, { mat: "paint", ry: 32, rz: -10, col: false });
    ball(w, fx + 4.6, fy + 26.4, fz + 0.8, 1.4, RED);
    for (const s of [-1, 1]) w.box(fx + s * 6.5 - 1, y + 16.5, fz + s * 4 + 3, 12, 0.9, 6, HULL, { mat: "paint", ry: 32 + 90, rz: s * 12 });
  }
  // 흩어진 화물 컨테이너(북~북동 가장자리, 엄폐물)
  const CC = [ORG, NAVY, WH2, 0x3f7fb5, GOLD, 0x8c3b34];
  for (const [i, [az, r, ry, rz, up]] of [[-96, 36, 20, 0, 0], [-88, 42, -35, 0, 0], [-90, 39, 5, 0, 2.6], [-66, 38, 70, 14, 0], [-52, 43, 10, 0, 0], [-40, 37, -50, 0, 0], [-44, 40.5, 30, -8, 2.6], [-118, 33, 44, 22, 0]].entries()) {
    const [x, z] = pol(c, az, r); w.box(x, y - 0.2 + up, z, 6.2, 2.6, 2.6, CC[i % 6], { mat: "std:corrug", tile: 3, ry, rz });
  }
  // 임무 장치: 튕겨 나온 화물선 반응로 모듈(서쪽 가장자리) — 받침대 위의 흰 원통, 주황 띠, 양 끝의 초록 표시등
  {
    const [x, z] = pol(c, 172, 37), ry = 80, ux = Math.cos(ry * DEG), uz = Math.sin(ry * DEG);
    tube(w, x, y + 3.6, z, 11, 3.1, ry, WH);
    for (const s of [-3.2, 3.2]) { tube(w, x + ux * s, y + 3.6, z + uz * s, 1.2, 3.25, ry, ORG, { col: false }); w.box(x + ux * s, y - 0.3, z + uz * s, 6.6, 1.4, 1.4, DK, { mat: "paint", col: false, ry: -ry + 90 }); }
    for (const s of [-1, 1]) ball(w, x + ux * s * 8.9, y + 3.6, z + uz * s * 8.9, 0.9, GRN);
    ring(w, x, y + 3.6, z, 4.4, 0.3, 0xe0b62a, { yaw: 90 - ry, col: false, seg: 20 });
  }
  // 관제탑(남동 구석): 흰 기둥 + 어두운 관제실 + 청록 창 띠
  {
    const [x, z] = pol(c, 48, 39);
    w.cyl(x, y - 0.5, z, 2.3, 21, WH, { mat: "paint", rt: 1.8 });
    octa(w, x, y + 20.5, z, 5, 3.4, DK); w.cyl(x, y + 21.5, z, 5.1, 1.2, CYA, { mat: "glow", col: false });
    octa(w, x, y + 23.9, z, 5.4, 0.5, WH, { col: false });
    beacon(w, x, y + 24.4, z, 7, CYA, 1.1);
    w.box(x + 6, y - 0.4, z + 2, 5, 3.2, 6, WH2, { mat: "std:panel", tile: 3 });
  }
  // 인양 장비: 지게차 로더와 잘라 낸 외판 더미(남서)
  { const [x, z] = pol(c, 128, 38); for (let i = 0; i < 3; i++) w.box(x + i * 0.6, y - 0.1 + i * 0.5, z - i * 0.4, 7, 0.4, 4.4, 0x9aa0aa, { mat: "paint", ry: 20 + i * 14, col: i === 2 }); w.box(x - 8, y + 0.6, z - 2, 3, 2.4, 4.6, 0xe0b62a, { mat: "paint", ry: 40 }); }
  flood(w, c, 206, 44, 0xdfeaff); flood(w, c, -33, 44, 0xdfeaff); flood(w, c, 122, 44, 0xdfeaff);
}

export function outer(w) {
  iceBasin(w); pipeline(w); depot(w); oldBase(w); field(w);
  lanes(w);
}
