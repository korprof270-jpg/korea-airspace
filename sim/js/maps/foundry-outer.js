// 거신 공창 · 바깥 고리(V1.71 확장, 반경 235 → 320)의 새 구역 5곳과 주 비행로 유도등
//  북동 광석 터미널 — 화물 철도가 동쪽 둔덕 터널을 지나 닿는 종점. 산속 갱도에서 올린 광석을 권양탑·컨베이어·적재 벙커로 열차에 싣는다
//  동   슬래그 처리장 — 고로 셋이 뱉은 슬래그를 다리 위 슬래그 차로 실어다 세 단 더미 꼭대기에서 쏟는다. 북쪽 발치에 식히는 못과 파쇄동
//  서   빙하 취수장 — 서쪽 산골에서 내려온 빙하 혀 앞, 녹은 물 못을 둑으로 막고 굵은 관 둘로 냉각호에 물을 댄다
//  남서 시험 사격장 — 야적장에서 조립한 거신의 팔 포를 시험대에 걸고, 흙둑 앞 표적 잔해를 쏘아 본다
//  남   고갯길 관문 — 공창으로 들어오는 단 하나의 찻길. 산허리를 깎은 고개를 방폭문과 망루, 눈사태 방지책이 막고 있다
// 구조물은 모두 배치 API(w.box 등)로 만들고, 구역 가운데(지름 60 m)는 비워 둔다. 임무 장치는 모양만 있다(로직은 돌파 작전 개편 때)
// 불빛은 모두 붙박이(깜빡이지 않는다). 기존 무작위 배치가 흔들리지 않게 detail 뒤에 부른다
import {
  beam, ring, ball, lattice, BLK, BLK2, IRON, STEEL, GUN, RUST, RED, DRED, ORG, EMB, HAZ,
  SNOW, ICE, ICE2, CONC, CONC2, RAIL, GLAC, POND, HEAP, BUTT, glacier, slag, snowCap,
} from "./foundry-kit.js";
import { lane } from "./lanes.js";

const pn = { mat: "std:panel", tile: 5 }, co = { mat: "std:concrete", tile: 6 }, pt = { mat: "paint" }, nc = { mat: "paint", col: false }, gl = { mat: "glow", col: false }, ns = { col: false, ao: false };
const COLD = 0xbfe8ff, WARM = 0xffc890, ASPH = 0x2c2f36, FROST = 0xd6eef8;

// 구역 중심(작전 구역 목록 strikezones.js 와 같은 좌표) — 가운데는 열린 터
export const ZONE = {
  terminal: [258, -258],        // 터미널 마당
  slag: [262, -62],             // 슬래그 처리장 마당
  intake: [POND.x, POND.z],     // 얼어붙은 취수 못 한가운데 (-254, -95)
  range: [-190, 280],           // 사선 한가운데
  pass: [0, 262],               // 관문 앞마당
};

// ── 주 비행로 [x, z] 꺾은선 (폭 22 m) ──
export const LANES = [
  [[128, -152], [150, -205], [196, -240], [236, -256]],                    // 동쪽 작업로 북쪽 끝 → 철길 건너 → 광석 터미널
  [[266, -232], [268, -150], [265, -104], [262, -78]],                     // 터미널 → 동쪽 띠(둔덕 터널과 벙커 사이) → 슬래그 처리장
  [[128, -83], [176, -83], [222, -74], [248, -66]],                        // 고로 사이 → 슬래그 처리장
  [[256, -42], [236, -8], [233, 60], [232, 104], [226, 130]],              // 슬래그 처리장 → 더미 서쪽(슬래그 다리 밑) → 주둔지 동쪽
  [[-150, -60], [-205, -64], [-232, -78], [-248, -90]],                    // 냉각호 얼음 위 → 취수 못
  [[-262, -62], [-266, 0], [-262, 80], [-250, 150], [-236, 205], [-216, 250]],   // 취수장 → 서쪽 눈밭 → 시험 사격장
  [[0, 214], [0, 240], [0, 266]],                                          // 검문 아치 → 관문 앞마당
  [[-14, 258], [-60, 238], [-112, 236], [-150, 250], [-176, 268]],         // 관문 앞마당 → 흙둑 북쪽을 돌아 → 시험 사격장
];
export function lanes(w) { for (const pts of LANES) lane(w, pts, { color: 0xff8a2a }); }

// 바깥 고리에서 나무·눈 더미를 두면 안 되는 자리
const KEEPO = [
  [258, -258, 42], [296, -180, 28], [298, -288, 24], [268, -298, 15], [224, -292, 19], [246, -302, 15], [206, -284, 16], [228.5, -180, 32], [-228.5, -180, 32],
  [262, -62, 42], [296, -100, 28], [294, -30, 18], [235, -110, 18],
  [POND.x, POND.z, 40], [-222, -106, 26], [-206, -117, 14], [-206, -92, 22],
  [-190, 280, 42], [-280, 280, 36], [-268, 306, 13], [-108, 280, 26],
  [0, 262, 42], [0, 306, 48],
];
function segD(x, z, a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t);
}
// 주 비행로에서 d 안쪽인가(안쪽 골짜기의 무작위 배치도 이 띠를 피한다)
export function laneNear(x, z, d) {
  for (const L of LANES) for (let i = 0; i < L.length - 1; i++) if (segD(x, z, L[i], L[i + 1]) < d) return true;
  return false;
}
export function outerBlocked(x, z, m = 0) {
  for (const [cx, cz, r] of KEEPO) if (Math.hypot(x - cx, z - cz) < r + m) return true;
  if (laneNear(x, z, 13 + m)) return true;
  if (glacier(x, z) > 0 || slag(x, z) > 0) return true;
  if (Math.abs(x) < 16 + m && z > 220) return true;                                     // 고갯길
  if (Math.abs(z - 280) < 22 + m && x > -300 && x < BUTT.x + 14) return true;           // 사선
  return false;
}

// 투광 기둥(붙박이 불빛)
function mast(w, x, z, h, tx, tz, c = WARM) {
  const y = w.h(x, z) - 0.3, a = Math.atan2(tx - x, tz - z), ry = (a * 180) / Math.PI;
  w.box(x, y, z, 0.7, h, 0.7, STEEL, pt);
  w.box(x, y + h - 0.6, z, 4, 1.8, 0.5, BLK, { ...nc, ry });
  w.box(x + Math.sin(a) * 0.3, y + h - 0.4, z + Math.cos(a) * 0.3, 3.4, 1.3, 0.12, c, { ...gl, ry });
  snowCap(w, x, y + h + 1.2, z, 4.2, 0.9, ry, 0.3);
}

// ── 북동: 광석 터미널 ─────────────────────────────────────────
function terminal(w, K) {
  const RZ = RAIL.z, bx = 296;
  // 임무 장치: 적재 벙커 — 복선을 걸터앉은 벽기둥 넷 위의 호퍼(열차는 12 m 밑을 지난다)
  for (const sv of [-1, 1]) for (const sx of [-1, 1]) w.box(bx + sx * 6.5, 0, RZ + sv * 11.5, 3, 12, 3, CONC, co);
  w.box(bx, 12, RZ, 18, 2, 27, IRON, pn);
  w.box(bx, 14, RZ, 16, 12, 22, BLK2, pn);
  w.box(bx, 20, RZ, 16.2, 1.4, 22.2, HAZ, { mat: "std:hazard", tile: 3, col: false });
  snowCap(w, bx, 26, RZ, 17, 23, 0, 0.7);
  for (const tz of [RAIL.zA, RAIL.zB]) { w.box(bx, 9.4, tz, 4.4, 2.6, 4.4, RUST, nc); w.box(bx, 9.2, tz, 3, 0.2, 3, ORG, gl); }
  for (const sv of [-1, 1]) w.box(bx, 16.4, RZ + sv * 11.06, 12, 0.8, 0.14, EMB, gl);
  w.pool(bx, 0.2, RZ, 18, ORG, 0.3);
  // 남쪽 선로에 서 있는 광석 화차 둘(벙커 밑과 동쪽)
  for (const x of [291, 304]) {
    w.box(x, 0.8, RAIL.zB, 11, 0.9, 3.2, BLK, pt); w.box(x, 1.7, RAIL.zB, 10.4, 2.6, 3.3, IRON, pn);
    w.box(x, 4.3, RAIL.zB, 9.6, 0.9, 2.6, RUST, { ...nc, mat: "std:rock" });
  }
  // 권양탑(갱도 머리): 격자탑과 도르래 바퀴 둘, 뒤로 뻗은 버팀 다리, 붉은 붙박이 등 — 멀리서 보이는 표지
  const hx = 298, hz = -288, hy = w.h(hx, hz) - 0.5, H = 44;
  lattice(w, hx, hy, hz, 5, H, 5, GUN, { t: 0.6, color2: STEEL });
  w.box(hx, hy + H, hz, 12, 1, 12, IRON, pt);
  for (const s of [-2.2, 2.2]) ring(w, hx + s, hy + H + 5, hz, 4, 0.45, STEEL, { yaw: 90, seg: 20, col: false });
  w.box(hx, hy + H + 1, hz, 6, 4.4, 1, BLK2, nc);
  for (const s of [-4, 4]) beam(w, [hx + s, hy + H, hz + 3], [274 + s * 0.5, w.h(274, -298), -298], 0.8, GUN);
  ball(w, hx, hy + H + 10.4, hz, 0.9, RED); w.box(hx, hy + H + 5.4, hz, 0.3, 4.6, 0.3, STEEL, nc);
  w.box(hx, hy, hz, 7, 5, 7, BLK2, pn); w.box(hx, hy + 2, hz - 3.6, 4.4, 1, 0.14, ORG, gl);
  // 권양기실과 도르래로 가는 밧줄
  { const x = 268, z = -298, y = w.h(x, z) - 0.3;
    w.box(x, y, z, 13, 8, 9, BLK2, pn); snowCap(w, x, y + 8, z, 13.6, 9.6, 0, 0.6);
    w.box(x, y + 3.6, z + 4.56, 9, 1.1, 0.12, WARM, gl); w.box(x + 6.56, y + 2, z, 0.12, 3, 3, HAZ, nc);
    for (const s of [-2.2, 2.2]) beam(w, [x + 5, y + 7.4, z + s * 0.6], [hx + s, hy + H + 8.6, hz], 0.14, 0x14161a, { col: false });
  }
  // 컨베이어 회랑: 갱도 머리 → 벙커 지붕(동쪽 가장자리를 따라 내려온다)
  { const a = [297.5, hy + 30, -278], b = [bx, 26.6, RZ - 9];
    beam(w, a, b, 3, IRON, { tw: 4.2, mat: "std:panel" });
    for (const s of [-2.14, 2.14]) beam(w, [a[0] + s, a[1], a[2]], [b[0] + s, b[1], b[2]], 0.3, EMB, { mat: "glow", col: false });
    for (const f of [0.26, 0.56, 0.84]) {
      const x = a[0] + (b[0] - a[0]) * f, y = a[1] + (b[1] - a[1]) * f - 1.4, z = a[2] + (b[2] - a[2]) * f, y0 = w.h(x, z) - 0.4;
      for (const s of [-1, 1]) beam(w, [x + s * 5, y0, z], [x + s * 1.2, y, z], 0.7, GUN);
      beam(w, [x - 3, y0 + (y - y0) * 0.5, z], [x + 3, y0 + (y - y0) * 0.5, z], 0.4, STEEL, { col: false });
    }
  }
  // 광석 더미(서·북 가장자리 엄폐물): 녹빛 원뿔에 눈이 얹혔다
  for (const [x, z, r, h] of [[224, -292, 14, 10], [246, -302, 10, 7.5], [206, -284, 11, 8.5]]) {
    const y = w.h(x, z) - 0.4;
    w.cone(x, y, z, r, h, 0x5a3a2c, { mat: "std:rock" });
    w.cone(x, y + h * 0.62, z, r * 0.42, h * 0.42, SNOW, { col: false, mat: "leaf", grad: [0.86, 1.05] });
  }
  // 광석 운반차 둘(마당 가장자리)과 투광 기둥
  for (const [x, z, ry] of [[238, -226, 24], [290, -236, -70]]) {
    w.box(x, 0.9, z, 4.6, 2.6, 9.4, HAZ, { ...pt, ry }); w.box(x, 3.5, z, 4.8, 1.6, 6.2, IRON, { ...nc, ry }); w.box(x, 0, z, 5, 1.6, 8, BLK, { ...nc, ry });
    snowCap(w, x, 5.1, z, 4.6, 6, ry, 0.3);
  }
  mast(w, 214, -270, 20, 258, -258, COLD); mast(w, 262, -298, 20, 258, -258, COLD); mast(w, 274, -206, 18, 290, -190);
}

// ── 동: 슬래그 처리장 ─────────────────────────────────────────
function slagyard(w, K) {
  // 임무 장치: 슬래그 다리 — 셋째 고로 옆 받침탑에서 더미 꼭대기까지 오르는 궤도 다리와 슬래그 차(비행로는 그 밑 16 m 를 지난다)
  const A = [210, 17, 74.5], B = [288, 27, 34], P = (f, dy = 0) => [A[0] + (B[0] - A[0]) * f, A[1] + (B[1] - A[1]) * f + dy, A[2] + (B[2] - A[2]) * f];
  w.box(211, 0, 74.5, 6, 16.4, 7, CONC2, co);
  beam(w, A, B, 1.2, IRON, { tw: 5, mat: "std:panel" });
  for (const s of [-1, 1]) beam(w, [A[0], A[1] + 1.4, A[2] + s * 2.4], [B[0], B[1] + 1.4, B[2] + s * 2.4], 0.22, HAZ, { col: false });
  for (const f of [0.08, 0.54, 0.78]) {
    const [x, y, z] = P(f, -0.6), y0 = w.h(x, z) - 0.5;
    for (const s of [-1, 1]) beam(w, [x + s * 1.2, y0, z + s * 4.2], [x + s * 0.4, y, z + s * 1.6], 0.8, GUN);
    beam(w, [x - 0.6, y0 + (y - y0) * 0.55, z - 2.6], [x + 0.6, y0 + (y - y0) * 0.55, z + 2.6], 0.4, STEEL, { col: false });
  }
  const pot = (x, y, z, hot) => {
    w.box(x, y, z, 5.6, 0.9, 4.2, BLK, nc);
    w.cyl(x, y + 0.9, z, 2.9, 4, BLK2, { mat: "std:panel", rt: 2.2 });
    w.cyl(x, y + 4.7, z, 2.5, 0.25, hot ? ORG : 0x8a3a14, { mat: "glow", col: false });
  };
  pot(...P(0.3, 0.6), true); pot(...P(0.62, 0.6), false);
  // 꼭대기에서 기울어 쏟는 슬래그 차와 버팀틀
  { const [x, y, z] = P(1, 0.6);
    w.box(x, y - 0.6, z, 8, 1, 8, IRON, pt);
    w.pipe(x + 1, y + 2.6, z - 2, x + 3.4, y + 1.2, z - 6.2, 2.9, BLK2, { mat: "std:panel" });
    w.pipe(x + 3.3, y + 1.3, z - 6, x + 3.5, y + 1.15, z - 6.4, 2.4, ORG, gl);
    for (const s of [-3.4, 3.4]) w.box(x + s, y, z, 0.7, 6.4, 0.7, STEEL, pt);
    w.box(x, y + 6.4, z, 7.6, 0.7, 0.9, STEEL, nc); ball(w, x, y + 7.8, z, 0.7, RED);
  }
  // 쏟아져 내리는 슬래그: 더미 북쪽 비탈을 타고 발치의 못까지(쇳물 면 한 메시에 함께 담는다)
  { const x = HEAP.x; let pz = 25, py = w.h(x, pz) + 0.5;
    for (let z = 23; z >= -27; z -= 2) { const y = w.h(x, z) + 0.5; K.lava.quad([x - 2.6, py, pz], [x + 2.6, py, pz], [x + 2.6, y, z], [x - 2.6, y, z]); pz = z; py = y; }
    K.lava.strip(x - 9, -33, x + 9, -33, 13, 0.3);
    for (const [dx, dz, sx, sz] of [[0, -6.9, 19.4, 1.2], [0, 6.9, 19.4, 1.2], [-9.6, 0, 1.2, 15], [9.6, 0, 1.2, 15]]) if (dz !== 6.9) w.box(x + dx, -0.2, -33 + dz, sx, 1.2, sz, BLK2, pt);
    for (const s of [-1, 1]) w.box(x + s * 6.2, -0.2, -26.1, 7, 1.2, 1.2, BLK2, pt);
    w.pool(x, 0.4, -33, 26, ORG, 0.6); w.pool(x, w.h(x, 0) + 0.6, 0, 16, ORG, 0.35);
    K.steam.add(x, 2, -33, 5, 30, 4, 0.1);
  }
  // 슬래그 파쇄동(마당 북동 가장자리): 굴뚝과 컨베이어, 부순 슬래그 더미
  { const x = 296, z = -94;
    w.box(x, 0, z, 20, 14, 16, BLK2, pn); snowCap(w, x, 14, z, 20.6, 16.6, 0, 0.7);
    w.box(x - 10.06, 5, z, 0.12, 1.2, 11, ORG, gl); w.box(x, 9.6, z + 8.06, 14, 1, 0.12, EMB, gl);
    w.cyl(x + 5, 14, z - 3, 2.2, 22, IRON, { mat: "std:panel", rt: 1.7 }); w.cyl(x + 5, 31, z - 3, 1.95, 2, DRED, { mat: "paint", col: false });
    ball(w, x + 5, 37, z - 3, 0.8, RED); K.smoke.add(x + 5, 38, z - 3, 6, 70, 4, 0.3);
    beam(w, [x - 4, 11, z - 8], [x - 5, 7, z - 22], 1.6, IRON, { tw: 2.6 });
    w.cone(x - 5, -0.4, z - 24, 8, 6.4, 0x35302d, { mat: "std:rock" });
  }
  // 식히는 슬래그 단지 셋(마당 북서 가장자리 엄폐물)
  for (const [x, z, hot] of [[226, -104, 1], [235, -111, 0], [244, -116, 0]]) { w.cyl(x, 0, z, 3.4, 4.6, BLK2, { mat: "std:panel", rt: 2.6 }); w.cyl(x, 4.5, z, 2.9, 0.25, hot ? 0xc8501a : 0x5a2a14, { mat: "glow", col: false }); }
  mast(w, 229, -34, 20, 262, -62); mast(w, 300, -58, 20, 262, -62);
}

// ── 서: 빙하 취수장 ─────────────────────────────────────────
function intake(w, K) {
  const wx = -222;
  // 임무 장치(1): 취수 둑과 수문 셋 — 못 동쪽을 막은 콘크리트 둑, 반쯤 올린 붉은 문짝, 문틀 권양기
  w.box(wx, -1.5, -106, 4.4, 7.5, 36, CONC, co);
  w.box(wx + 0.6, -1.5, -106, 7, 3, 37, CONC2, co);
  snowCap(w, wx, 6, -106, 4.6, 36.2, 0, 0.35);
  for (const z of [-117, -106, -95]) {
    w.box(wx + 2.26, 0.4, z, 0.2, 4.4, 5.4, 0x15181e, nc);
    w.box(wx + 2.4, 2.4, z, 0.36, 2.6, 5, DRED, nc);
    for (const k of [-1.6, 0, 1.6]) w.box(wx + 2.6, 2.4, z + k, 0.2, 2.6, 0.24, RED, nc);
    w.box(wx + 3.2, -0.4, z, 3.4, 1.6, 4.4, FROST, nc);
    for (const s of [-2.9, 2.9]) w.box(wx, 6, z + s, 0.6, 4.4, 0.6, STEEL, nc);
    w.box(wx, 10.2, z, 1.6, 1.2, 6.6, IRON, nc); w.box(wx + 0.86, 10.5, z, 0.12, 0.5, 4, COLD, gl);
  }
  // 임무 장치(2): 취수탑 — 못 얼음 위로 솟은 붉은 띠 탑과 둑으로 건너가는 다리
  const tx = -236, tz = -119;
  w.cyl(tx, -1.6, tz, 3.6, 27, CONC, co);
  w.cyl(tx, 13, tz, 3.76, 2.6, DRED, nc); w.cyl(tx, 18, tz, 3.76, 1, SNOW, nc);
  w.cyl(tx, 25.4, tz, 5.2, 4.4, BLK2, pn);
  w.cyl(tx, 27, tz, 5.3, 0.8, COLD, gl);
  w.cyl(tx, 29.8, tz, 5.6, 0.6, SNOW, ns);
  w.box(tx, 30.4, tz, 0.3, 5, 0.3, STEEL, nc); ball(w, tx, 35.8, tz, 0.8, RED);
  w.box((tx + wx) / 2, 6, tz, wx - tx, 0.4, 2.4, IRON, pt);
  for (const s of [-1.1, 1.1]) w.box((tx + wx) / 2, 6.9, tz + s, wx - tx, 0.12, 0.12, HAZ, nc);
  // 냉각호로 가는 굵은 관 둘과 받침, 펌프동
  for (const [a, b] of [[[-219, 1.7, -112], [-190.5, 1.7, -86]], [[-219, 1.7, -101], [-189, 1.7, -78]]]) {
    w.pipe(...a, ...b, 1.3, GUN, { mat: "metal" });
    for (const f of [0.2, 0.5, 0.8]) { const x = a[0] + (b[0] - a[0]) * f, z = a[2] + (b[2] - a[2]) * f; w.box(x, -0.2, z, 3.2, 1.2, 1.4, CONC2, { ...ns, ry: 48 }); w.box(x, 2.86, z, 2.2, 0.2, 1.2, SNOW, { ...ns, ry: 48 }); }
    w.pipe(a[0] + (b[0] - a[0]) * 0.5, 1.7, a[2] + (b[2] - a[2]) * 0.5, a[0] + (b[0] - a[0]) * 0.53, 1.7, a[2] + (b[2] - a[2]) * 0.53, 1.55, HAZ, { mat: "paint", col: false });
  }
  { const x = -206, z = -118;
    w.box(x, 0, z, 12, 7, 9, BLK2, pn); snowCap(w, x, 7, z, 12.6, 9.6, 0, 0.6);
    w.box(x, 3.4, z + 4.56, 8, 0.9, 0.12, COLD, gl); w.cyl(x + 3, 7, z - 2, 0.7, 4, IRON, { col: false }); K.steam.add(x + 3, 11.5, z - 2, 2.4, 22, 3, 0.2);
  }
  // 빙하 앞머리: 얼음 굴 입구와 쪼개진 얼음 기둥(세락)
  w.box(GLAC.x0 - 2.2, 0, GLAC.z, 1.4, 4.6, 8, 0x16324a, nc);
  w.box(GLAC.x0 - 1.4, 4.4, GLAC.z, 1.6, 0.9, 9.4, FROST, nc);
  for (let i = 0; i < 8; i++) {
    const dz = (i - 3.5) * 9.4, q = dz / GLAC.hw, x = GLAC.x0 - 16 * q * q + 2.4 + (i % 2) * 2.2, z = GLAC.z + dz, h = 4 + ((i * 7) % 5) * 1.3;
    if (Math.abs(dz) < 8) continue;
    w.box(x, -0.6, z, 3.4 + (i % 3), h, 3.2, i % 2 ? ICE : FROST, { ry: i * 37, rz: (i % 3 - 1) * 9, mat: "paint", col: i % 2 === 0 });
    if (i % 2) w.box(x + 3.4, -0.4, z + 2.2, 2.2, 1.6, 2.6, ICE2, { ...nc, ry: i * 21, rz: 14 });
  }
  // 빙하 위 측량 깃대(붉은 깃발)와 못 가장자리의 얼음덩이(엄폐물)
  for (const [x, z] of [[-296, -108], [-304, -84], [-312, -100], [-300, -70]]) { const y = w.h(x, z); w.box(x, y - 0.3, z, 0.14, 4, 0.14, 0x2c3138, nc); w.box(x + 0.6, y + 2.9, z, 1.2, 0.7, 0.06, RED, nc); }
  for (const [x, z, s, ry] of [[-272, -66, 4.4, 20], [-266, -127, 5, 62], [-284, -72, 3.4, 44]]) w.box(x, -1, z, s * 1.3, s, s, ICE, { ry, rz: 8, mat: "paint" });
  mast(w, -224, -84, 16, POND.x, POND.z, COLD); mast(w, -220, -128, 16, POND.x, POND.z, COLD);
}

// ── 남서: 시험 사격장 ───────────────────────────────────────
function range(w, K) {
  const sx = -280, z = 280;
  // 시험대: 콘크리트 받침과 뒤쪽 방폭벽, 문형 틀(격자탑 둘 + 가로보) — 멀리서 보이는 표지
  w.box(sx, 0, z, 30, 1.2, 22, CONC2, co);
  w.box(sx - 16.5, 0, z, 3, 19, 30, BLK2, pn); snowCap(w, sx - 16.5, 19, z, 3.4, 30.4, 0, 0.5);
  w.box(sx - 14.9, 13, z, 0.2, 1.6, 30, HAZ, { mat: "std:hazard", tile: 3, col: false });
  for (const s of [-1, 1]) { lattice(w, sx - 3, 1.2, z + s * 12.5, 2.4, 31, 4, GUN, { t: 0.5, color2: STEEL, open: "x" }); ball(w, sx - 3, 35.6, z + s * 12.5, 0.7, RED); }
  w.box(sx - 3, 32.2, z, 5, 2.6, 30, IRON, pn); snowCap(w, sx - 3, 34.8, z, 5.4, 30.4, 0, 0.4);
  // 임무 장치: 거신의 팔 포 — 받침대 둘에 얹은 팔꿈치·아래팔·손목 고리·포신(동쪽 표적을 겨눈다)
  w.box(sx - 4, 1.2, z, 7, 10.8, 9, CONC, co); w.box(sx + 10, 1.2, z, 5, 11.2, 8, CONC, co);
  w.box(sx - 3, 12, z, 16, 8.4, 8.4, BLK2, pn);
  w.box(sx + 14, 12.6, z, 20, 7, 7, IRON, pn);
  w.box(sx + 12, 19.6, z, 24, 1, 9, BLK, pt);
  for (const s of [-1, 1]) { w.box(sx + 14, 15.8, z + s * 3.56, 18, 0.5, 0.14, RED, gl); w.box(sx - 3, 16, z + s * 4.26, 5, 5, 0.14, DRED, nc); }
  ring(w, sx + 24.4, 16.1, z, 4.3, 0.8, HAZ, { yaw: 90, seg: 20, col: false });
  w.pipe(sx + 24, 16.1, z, sx + 44, 16.1, z, 2.2, GUN, { mat: "metal" });
  w.pipe(sx + 42, 16.1, z, sx + 46.4, 16.1, z, 2.9, BLK, { mat: "paint" });
  w.pipe(sx + 46.3, 16.1, z, sx + 46.6, 16.1, z, 1.6, ORG, gl);
  for (const [dx, dz] of [[2, -3], [2, 3], [-8, -3], [-8, 3]]) beam(w, [sx - 3, 32.4, z + dz * 2], [sx + dx, 20.4, z + dz], 0.2, 0x14161a, { col: false });
  w.pool(sx + 40, 1.4, z, 16, ORG, 0.3);
  // 관제 벙커(남쪽 가장자리)와 전선 드럼
  { const x = -266, bz = 306, y = w.h(x, bz) - 0.4;
    w.box(x, y, bz, 13, 5, 8, CONC2, co); snowCap(w, x, y + 5, bz, 13.6, 8.6, 0, 0.6);
    w.box(x, y + 2.9, bz - 4.06, 9, 0.8, 0.12, COLD, gl); w.box(x + 4, y + 5, bz + 2, 0.24, 6, 0.24, STEEL, nc); ball(w, x + 4, y + 11.4, bz + 2, 0.45, RED);
    for (const k of [0, 1]) w.pipe(-252 + k * 4, 1.5, 298, -252 + k * 4, 1.5, 300.4, 1.5, 0x4a3524, { mat: "std:wood" });
  }
  // 표적 잔해 셋(흙둑 앞): 구멍 뚫린 장갑판 · 쓰러진 다리 토막 · 반쯤 녹은 몸통. 그을린 눈과 잔불
  const tx = BUTT.x - 24;
  w.box(tx, -0.6, z - 14, 3, 13, 10, BLK2, { ...pn, rz: -7, ry: 8 }); w.box(tx - 1.56, 5, z - 14.4, 0.14, 2.6, 2.6, 0x8a3010, { ...gl, rz: -7, ry: 8 });
  w.pipe(tx - 5, 2.6, z - 3, tx + 6, 6.4, z + 3, 3.2, IRON, { mat: "std:panel" }); w.cyl(tx + 7.5, 0, z + 3.6, 3.6, 5.4, BLK2, { mat: "std:panel", rt: 2.8 });
  w.box(tx, -0.4, z + 15, 6, 9.4, 8, 0x30343c, { ...pn, rz: 5 }); w.box(tx - 3.06, 4, z + 15, 0.14, 2, 3.4, 0x8a3010, { ...gl, rz: 5 }); w.box(tx + 0.5, 9, z + 15, 4, 2.6, 5, BLK, { ...nc, rz: 16 });
  for (const [dx, dz, r] of [[-9, -8, 5], [-12, 6, 6.5], [-6, 20, 4.4], [-16, -18, 4]]) w.sph(tx + dx, 0.1, z + dz, r, 0x35302d, { sy: 0.06, col: false });
  w.pool(tx - 4, 0.3, z, 20, ORG, 0.22);
  // 거리 표지(사선 양옆, 50 m 마다)와 사선 끝 경고 띠
  for (const x of [-226, -176, -126]) for (const s of [-1, 1]) {
    w.box(x, 0, z + s * 24, 0.3, 4.2, 0.3, 0x2c3138, nc); w.box(x, 3, z + s * 24, 0.2, 1.6, 3.2, HAZ, { mat: "std:hazard", tile: 1, col: false });
  }
  w.box(-232, 0.05, z, 0.8, 0.06, 40, HAZ, ns);
  mast(w, -250, 256, 18, -280, 280);
}

// ── 남: 고갯길 관문 ─────────────────────────────────────────
function pass(w, K) {
  const gz = 306;
  // 진입로를 관문까지 잇는다
  w.box(0, -0.06, 276, 14, 0.18, 94, ASPH, { mat: "std:asphalt", tile: 6, col: false, ao: false });
  for (let z = 232; z < 300; z += 12) w.box(0, 0.12, z, 0.35, 0.03, 5, 0xd8dde4, ns);
  // 임무 장치: 방폭문 — 고개를 가로막은 콘크리트 벽과 닫힌 강철 문, 망루 둘
  for (const s of [-1, 1]) {
    w.box(s * 27, -1, gz, 32, 17, 5, CONC2, co); snowCap(w, s * 27, 16, gz, 32.4, 5.4, 0, 0.6);
    w.box(s * 13.5, 0, gz - 3, 5.4, 22, 5.4, BLK2, pn);
    w.box(s * 13.5, 22, gz - 3, 7, 3.4, 7, IRON, pn); snowCap(w, s * 13.5, 25.4, gz - 3, 7.4, 7.4, 0, 0.6);
    w.box(s * 13.5, 23.2, gz - 6.56, 5, 0.9, 0.12, RED, gl); ball(w, s * 13.5, 27.6, gz - 3, 0.6, RED);
    w.box(s * 10.9, 0, gz - 5.76, 0.5, 11, 0.14, HAZ, { mat: "std:hazard", tile: 2, col: false });
  }
  w.box(0, 11, gz, 22, 5, 5, CONC, co); snowCap(w, 0, 16, gz, 22, 5.4, 0, 0.6);
  w.box(0, 0, gz + 1, 22, 11, 1.2, BLK2, pn);
  for (const x of [-7.3, 0, 7.3]) w.box(x, 0.3, gz + 0.36, 0.5, 10.4, 0.14, IRON, nc);
  w.box(0, 1.2, gz + 0.36, 21.6, 1.2, 0.14, HAZ, { mat: "std:hazard", tile: 2, col: false });
  w.box(0, 11.6, gz - 2.56, 16, 0.5, 0.12, RED, gl);
  w.pool(0, 0.2, gz - 10, 16, RED, 0.25);
  // 눈사태 방지책: 양쪽 산비탈에 줄지어 박은 비스듬한 강철 울(충돌 없음 — 비탈 장식)
  for (const sd of [-1, 1]) for (let r = 0; r < 3; r++) for (let i = 0; i < 5; i++) {
    const x = sd * (46 + i * 10 + r * 3), zz = sd > 0 ? 282 + r * 9 - i * 1.5 : 318 - r * 8 - i * 4.5, y = w.h(x, zz);
    if (y < 1.2) continue;
    w.box(x, y - 0.3, zz, 8.6, 2.8, 0.24, GUN, { ...nc, rx: -22, ry: sd * 18 });
    for (const k of [-3.6, 3.6]) w.box(x + k, y - 0.4, zz + 1, 0.3, 2.6, 0.3, STEEL, { ...nc, rx: 24 });
  }
  // 앞마당 가장자리: 제설차와 초소(가운데 지름 60 m 는 비운다)
  { const x = -34, z = 290, ry = 24;
    w.box(x, 0.8, z, 3.4, 3, 8.4, HAZ, { ...pt, ry }); w.box(x, 0, z, 3.8, 1.4, 7.4, BLK, { ...nc, ry }); snowCap(w, x, 3.8, z, 3.4, 5, ry, 0.3);
    w.box(x - 2.1, 0, z - 4.6, 5.6, 2.2, 0.5, IRON, { ...nc, ry: ry + 14 });
  }
  { const x = 36, z = 286, y = w.h(x, z) - 0.3; w.box(x, y, z, 6, 4, 5, BLK2, pn); snowCap(w, x, y + 4, z, 6.6, 5.6, 0, 0.5); w.box(x - 3.06, y + 2.2, z, 0.12, 0.9, 3, WARM, gl); }
  mast(w, -36, 244, 16, 0, 262); mast(w, 36, 244, 16, 0, 262);
}

export function outer(w, K) {
  terminal(w, K); slagyard(w, K); intake(w, K); range(w, K); pass(w, K);
  lanes(w);
}
