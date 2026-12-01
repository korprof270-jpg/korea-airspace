// 설국 산장 · 바깥 고리(확장, 반경 300 → 400)의 새 구역 4곳과 주 비행로 유도등
//  북동 상류 댐 — 얼음 골짜기의 개울이 시작되는 꼭대기를 막은 댐과 얼어붙은 저수지. 마을 전기는 여기서 송전탑을 타고 내려온다
//  남   산악 철도역 — 마을로 들어오는 단 하나의 철길. 남쪽 산허리 터널을 나온 열차가 마을 어귀 종착역에 선다
//  동   바이애슬론 경기장 — 분지 동쪽 끝의 완만한 눈밭. 뒤쪽 산비탈이 사격장 방벽이 된다
//  서   빙하 연구 기지 — 서봉 빙하 위쪽의 평평한 빙원. 얼음 시추탑으로 빙하 코어를 뽑는다
// 구조물은 모두 배치 API(w.box 등)로 만들고, 구역 가운데(지름 60m)는 비워 둔다. 임무 장치는 모양만 있다(로직은 돌파 작전 개편 때)
// 기존 식생 배치가 흔들리지 않게 w.rand 는 쓰지 않는다
import * as THREE from "../../vendor/three.module.min.js";
import { RES, RAIL, pad } from "./snow-terrain.js";
import { M, frame, beam } from "./canyon-kit.js";
import { SNOW, ICE, ICE_D, STONE, TIMBER, TIMBER_D, WARM, PRISM, PYR, place, roof, win } from "./snow-kit.js";
import { lane } from "./lanes.js";

const CONC = 0xc3c8d0, CONC_D = 0x9aa1ac, STEEL = 0x59606a, DARK = 0x23262e, WHITE = 0xf2f0ea, RED = 0xd9432f, BLUE = 0x2f6fb0, YEL = 0xffc23a, ORANGE = 0xff7a1a, GREEN = 0x35b06a, GLASS = 0x1d2733, CREAM = 0xe9dcc3;
const co = { mat: "std:concrete", tile: 6 }, pt = { mat: "paint" }, nc = { mat: "paint", col: false }, ns = { col: false, ao: false };

// 구역 중심(작전 구역 목록 strikezones.js 와 같은 좌표) — 가운데는 열린 터
const ST = pad("station"), BI = pad("biathlon"), GL = pad("glacier");
export const ZONE = {
  dam: [RES.x + 6, RES.z],                       // 저수지 얼음판 한가운데 (208, -362)
  station: [ST[0], ST[1]],                       // 역 앞마당 (40, 300)
  biathlon: [BI[0], BI[1]],                      // 사격장 한가운데 (330, 150)
  glacier: [GL[0], GL[1]],                       // 빙원 기지 마당 (-345, -8)
};

// ── 주 비행로 [x, z] 꺾은선 (폭 22m) ──
export const LANES = [
  // 트레슬 다리 동쪽 벼랑 → 붉은 기지 → 송전탑 길 → 댐 마루 → 저수지
  { pts: [[186, -96], [214, -130], [230, -172], [234, -222], [226, -258], [216, -296], [206, -330], [206, -354]] },
  // 파란 기지 → 경기장 출발 아치
  { pts: [[204, 170], [244, 164], [280, 157], [306, 151]] },
  // 파란 기지 → 마을 남쪽 눈길 → 역 앞마당
  { pts: [[172, 206], [140, 238], [104, 252], [72, 252], [52, 274], [42, 292]] },
  // 호수 동쪽 기슭 → 역 앞마당
  { pts: [[-70, 214], [-40, 250], [-6, 278], [22, 294]] },
  // 통나무 캠프 → 빙원 기지
  { pts: [[-240, 26], [-264, 20], [-290, 12], [-318, 0]] },
  // 호수 서쪽·얼음 폭포 앞 → 빙원 기지
  { pts: [[-176, 142], [-214, 112], [-258, 74], [-298, 40], [-322, 14]] },
];
export function lanes(w) { for (const l of LANES) lane(w, l.pts, { color: 0x5ff0ff, minY: l.minY }); }

// 붙박이 표지등(깜빡이지 않는다)
const beacon = (w, x, y, z, r = 0.45, c = 0xff3030) => w.sph(x, y, z, r, c, { mat: "glow", col: false });
// 철 구조 탑: 네 다리가 위로 모인다. 반환값은 꼭대기 높이
function lattice(w, x, z, y, hgt, base, top, color = STEEL, rings = 3) {
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) beam(w, [x + sx * base, y - 0.6, z + sz * base], [x + sx * top, y + hgt, z + sz * top], 0.36, color);
  for (let k = 1; k <= rings; k++) {
    const t = k / (rings + 1), hw = base + (top - base) * t, yy = y + hgt * t;
    for (const [ax, az, bx, bz] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]]) beam(w, [x + ax * hw, yy, z + az * hw], [x + bx * hw, yy, z + bz * hw], 0.2, color, { col: false });
  }
  return y + hgt;
}
// 기둥 + 투광등(낮이라 은은한 빛만)
function floodMast(w, x, z, hgt, tx, tz) {
  const y = w.h(x, z) - 0.4, ry = (Math.atan2(tx - x, tz - z) * 180) / Math.PI;
  w.pipe(x, y, z, x, y + hgt, z, 0.3, STEEL);
  w.box(x, y + hgt - 0.4, z, 4.2, 2, 0.5, DARK, { ...nc, ry });
  w.box(x + Math.sin((ry * Math.PI) / 180) * 0.3, y + hgt - 0.1, z + Math.cos((ry * Math.PI) / 180) * 0.3, 3.6, 1.4, 0.1, 0xffe9c0, { mat: "glow", col: false, ry });
}

// ── 북동: 상류 댐과 얼어붙은 저수지 ─────────────────────────────
function dam(w, KEEP) {
  const F = frame(w, 176, -324, 0, 0), Y = RES.y, top = Y + 3.5;
  // 댐 몸체: 아래로 갈수록 두꺼운 세 단(상류 면은 한 줄로 맞춘다). 하류는 +v(골짜기 쪽)
  for (const [y0, hgt, wide, thick] of [[34, 16, 30, 13], [50, 14, 42, 9.5], [64, top - 64, 56, 6]]) F.box(0, y0, -3 + thick / 2, wide, hgt, thick, CONC, co);
  // 마루 길과 난간
  F.box(0, top, 0, 62, 0.6, 7, CONC_D, co);
  for (const s of [-3.3, 3.3]) F.box(0, top + 0.6, s, 62, 1, 0.3, CONC, { ...co, col: false });
  F.box(0, top + 0.6, 0, 61.6, 0.25, 6.2, SNOW, ns);
  // 임무 장치: 수문 3개 — 어두운 물길과 반쯤 올린 붉은 문짝, 그 아래로 얼어붙은 물줄기
  for (const u of [-9, 0, 9]) {
    F.box(u, 69.5, 3.02, 5.4, 6.4, 0.3, 0x15181e, nc);
    F.box(u, 72.6, 3.2, 5, 3.3, 0.35, RED, nc);
    for (const k of [-1.6, 0, 1.6]) F.box(u + k, 72.6, 3.4, 0.25, 3.3, 0.2, 0x8a2a1e, nc);
    F.box(u, 63.6, 3.5, 4.4 - Math.abs(u) * 0.06, 6.2, 0.9, ICE, nc);
    F.box(u, 49.6, 6.9, 4.8, 14.8, 0.9, u ? ICE : ICE_D, nc);
    F.box(u, 36, 10.4, 5.4, 14.2, 0.9, ICE, nc);
    F.box(u, 64, 5, 5.2, 0.5, 3.4, 0xd6eef8, nc); F.box(u, 50, 8.6, 5.8, 0.5, 3.6, 0xd6eef8, nc);
  }
  for (const u of [-13.5, -4.5, 4.5, 13.5]) F.box(u, 66, 4.1, 1.5, top - 66, 2.2, CONC_D, co);
  // 권양기실(마루 위)과 수문을 드는 문형 크레인
  F.box(0, top + 0.6, -0.4, 30, 4.2, 4.4, CREAM, pt);
  F.box(0, top + 4.8, -0.4, 31, 0.5, 5.4, RED, nc); F.box(0, top + 5.3, -0.4, 30.6, 0.4, 5, SNOW, ns);
  for (let u = -12; u <= 12; u += 4) F.box(u, top + 2.2, 1.83, 1.6, 1.4, 0.08, GLASS, nc);
  // 댐 발치의 얼음 웅덩이
  F.box(0, 44.9, 15, 17, 0.5, 9, 0xd6eef8, nc);
  // 임무 장치: 취수탑 — 저수지 얼음 위로 솟은 붉은 띠 콘크리트 탑과 마루로 건너가는 다리
  const tx = 188, tz = -344;
  w.cyl(tx, Y - 6, tz, 4.2, 34, CONC, co);
  w.cyl(tx, Y + 15, tz, 4.35, 3, RED, nc); w.cyl(tx, Y + 21, tz, 4.35, 1.2, WHITE, nc);
  w.cyl(tx, Y + 28, tz, 5.6, 4.6, CREAM, pt);
  w.cyl(tx, Y + 32.6, tz, 6, 0.7, SNOW, { col: false, ao: false });
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; w.box(tx + Math.cos(a) * 5.55, Y + 29.6, tz + Math.sin(a) * 5.55, 0.12, 1.5, 2, GLASS, { ...nc, ry: (-a * 180) / Math.PI }); }
  w.pipe(tx, Y + 33, tz, tx, Y + 38, tz, 0.14, DARK, { col: false }); beacon(w, tx, Y + 38.3, tz);
  w.box(tx, top + 0.1, (tz + 4 - 327.5) / 2, 2.6, 0.4, 327.5 + tz + 4 < 0 ? -(327.5 + tz + 4) : 12.5, CONC_D, co);
  for (const s of [-1.2, 1.2]) w.pipe(tx + s, top + 1.4, tz + 4, tx + s, top + 1.4, -327.5, 0.07, STEEL, { col: false });
  // 부유물 차단 부표 줄(주황)
  for (let i = 0; i <= 8; i++) w.sph(156 + i * 3.4, Y + 0.35, -337 - Math.sin((i / 8) * Math.PI) * 3, 0.75, ORANGE, { mat: "paint", col: false });
  // 얼음에 갇힌 작업선(서쪽 기슭, 가장자리 엄폐물)
  { const bx = 152, bz = -366; w.box(bx, Y - 0.6, bz, 5, 2, 13, 0x39424e, { ...pt, ry: 18 }); w.box(bx - 0.5, Y + 1.4, bz - 1.6, 3.6, 2.6, 4.6, YEL, { ...pt, ry: 18 }); w.box(bx - 0.5, Y + 4, bz - 1.6, 4, 0.3, 5, SNOW, { ...ns, ry: 18 }); }
  // 동쪽 어깨의 변전소와 마을로 내려가는 송전탑 줄(비행로 동쪽 가장자리)
  { const sx = 226, sz = -327, sy = w.h(sx, sz);
    w.box(sx, sy - 1, sz, 8, 5.6, 6, CONC, co); w.box(sx, sy + 4.6, sz, 8.8, 0.5, 6.8, SNOW, ns);
    for (const d of [-2.4, 2.4]) { const yy = w.h(sx + 8, sz + d); w.box(sx + 8, yy - 0.5, sz + d, 3, 3.4, 2.6, 0x6d7683, pt); for (const k of [-0.8, 0, 0.8]) w.box(sx + 8 + k, yy + 2.9, sz + d, 0.26, 1.2, 0.26, 0x7ec4c9, nc); }
    KEEP.push([sx + 3, sz, 12]);
  }
  const P = [[229, -314], [246, -282], [257, -250]], tips = [];
  for (const [px, pz] of P) {
    const y = w.h(px, pz), t = lattice(w, px, pz, y, 27, 3.2, 0.7, STEEL, 3);
    w.box(px, t - 4.2, pz, 12, 0.4, 0.5, STEEL, { ...nc, ry: 20 }); w.box(px, t - 0.2, pz, 7, 0.4, 0.5, STEEL, { ...nc, ry: 20 });
    const c = Math.cos((20 * Math.PI) / 180), s = Math.sin((20 * Math.PI) / 180);
    tips.push([[px - 5.6 * c, t - 5.4, pz + 5.6 * s], [px + 5.6 * c, t - 5.4, pz - 5.6 * s], [px, t + 0.2, pz]]);
    for (const q of tips[tips.length - 1].slice(0, 2)) w.box(q[0], q[1], q[2], 0.3, 1.2, 0.3, 0x7ec4c9, nc);
    beacon(w, px, t + 0.7, pz, 0.4);
    KEEP.push([px, pz, 7]);
  }
  for (let i = 0; i < P.length - 1; i++) for (let k = 0; k < 3; k++) { const a = tips[i][k], b = tips[i + 1][k], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 2.2, (a[2] + b[2]) / 2]; w.pipe(...a, ...m, 0.07, DARK, { col: false }); w.pipe(...m, ...b, 0.07, DARK, { col: false }); }
  { const a = tips[0], sy = w.h(226, -327) + 5; for (const k of [0, 1]) w.pipe(...a[k], 226 + (k ? 2 : -2), sy, -327, 0.07, DARK, { col: false }); }
  KEEP.push([RES.x, RES.z, 40], [RES.x - 40, RES.z, 34], [RES.x + 40, RES.z, 34], [176, -318, 26]);
}

// ── 남: 산악 철도역 ─────────────────────────────────────────
function station(w, KEEP) {
  const [cx, cz, , py] = ST, rx = RAIL.x, ry = RAIL.y;
  // 철길: 자갈 노반·침목·레일. 역 구간은 평평하고, 남쪽은 터널까지 오르막
  const cuts = [RAIL.z0, 306, 316, 326, 335, 342.5];
  for (let i = 0; i < cuts.length - 1; i++) {
    const a = cuts[i], b = cuts[i + 1];
    beam(w, [rx, ry(a) - 0.1, a], [rx, ry(b) - 0.1, b], 0.7, 0x8f96a3, { tw: 4, mat: "std", col: false });
    for (const s of [-0.72, 0.72]) beam(w, [rx + s, ry(a) + 0.36, a], [rx + s, ry(b) + 0.36, b], 0.16, STEEL, { col: false });
  }
  for (let z = RAIL.z0 + 1; z < 342; z += 2.6) w.box(rx, ry(z) + 0.2, z, 2.6, 0.14, 0.34, TIMBER_D, ns);
  w.box(rx, py + 0.3, RAIL.z0 + 0.4, 2.6, 1.5, 0.7, RED, pt); w.box(rx, py + 1.1, RAIL.z0 + 0.02, 2.6, 0.4, 0.1, WHITE, nc);     // 차막이
  // 터널 입구(남쪽 산허리): 콘크리트 문틀과 날개벽, 눈 덮인 차양
  { const z = 341.5, y = ry(342) - 0.6;
    for (const s of [-1, 1]) { w.box(rx + s * 5.7, y, z, 3, 12.4, 3.6, CONC, co); w.box(rx + s * 10.6, y, z - 1.2, 7.4, 9.5, 2, CONC_D, { ...co, ry: s * 22 }); w.box(rx + s * 10.6, y + 9.5, z - 1.2, 7.8, 0.5, 2.6, SNOW, { ...ns, ry: s * 22 }); }
    w.box(rx, y + 9.2, z, 14.4, 3.4, 3.6, CONC, co);
    w.box(rx, y + 0.4, z + 1.3, 8.4, 9, 1.2, 0x0c0e12, pt);
    w.box(rx, y + 12.6, z + 0.6, 16, 0.9, 6, SNOW, ns);
    w.box(rx, y + 9.9, z - 1.86, 5, 1.5, 0.12, BLUE, nc); w.box(rx, y + 10.3, z - 1.94, 3.6, 0.5, 0.1, WHITE, nc);
    for (const s of [-1, 1]) w.box(rx + s * 4.1, y + 7.6, z - 1.86, 0.5, 0.5, 0.1, 0xffd9a0, { mat: "glow", col: false });
  }
  // 임무 장치: 회전식 제설 기관차와 객차·화차(승강장에 서 있다, 머리는 터널 쪽)
  { const y = py + 0.5;
    w.box(rx, y + 0.9, 297, 3, 3.1, 11, RED, pt); w.box(rx, y + 0.1, 297, 2.5, 0.8, 10.2, DARK, nc);
    w.box(rx, y + 2.6, 299.6, 3.06, 0.9, 4.4, GLASS, nc); w.box(rx, y + 4, 297, 3.2, 0.3, 11.3, SNOW, ns); w.box(rx, y + 1.5, 297, 3.06, 0.35, 11.04, WHITE, nc);
    w.box(rx, y + 0.1, 303.5, 3.8, 3.9, 1.8, YEL, pt);
    w.pipe(rx, y + 2, 304.3, rx, y + 2, 304.9, 1.7, RED, { col: false }); w.pipe(rx, y + 2, 304.8, rx, y + 2, 305.1, 0.5, DARK, { col: false });
    for (let i = 0; i < 4; i++) w.box(rx, y + 2 - 0.12, 305, 3.2, 0.24, 0.12, 0x2c3138, { ...nc, rz: i * 45 });
    w.box(rx + 1.2, y + 4, 303.3, 1, 2.2, 1, YEL, { ...nc, rz: -24 });
    // 객차
    w.box(rx, y + 0.9, 283.6, 2.9, 2.9, 13.4, CREAM, pt); w.box(rx, y + 0.1, 283.6, 2.5, 0.8, 12.6, DARK, nc); w.box(rx, y + 0.9, 283.6, 2.96, 0.9, 13.44, GREEN, nc);
    w.box(rx, y + 2.3, 283.6, 2.96, 0.9, 12, GLASS, nc); w.box(rx, y + 3.8, 283.6, 3.1, 0.3, 13.7, SNOW, ns);
    // 화차: 평판 위 컨테이너 둘
    w.box(rx, y + 0.5, 269.4, 2.8, 0.5, 12, 0x4a4f58, pt); w.box(rx, y + 0.1, 269.4, 2.4, 0.5, 11.2, DARK, nc);
    w.container(rx, y + 1, 266.6, 90, BLUE, 5.4); w.container(rx, y + 1, 272.4, 90, ORANGE, 5.4);
    for (const z of [266.6, 272.4]) w.box(rx, y + 3.6, z, 2.5, 0.25, 5.5, SNOW, ns);
  }
  // 승강장과 지붕
  w.box(rx - 4.5, py - 1.2, 286, 3.6, 2.5, 46, CONC, co); w.box(rx - 3, py + 1.3, 286, 0.5, 0.05, 46, YEL, nc);
  for (let z = 273; z <= 301; z += 7) w.pipe(rx - 5.6, py + 1.3, z, rx - 5.6, py + 5.5, z, 0.16, TIMBER_D);
  w.box(rx - 4.4, py + 5.5, 287, 5.4, 0.3, 31, TIMBER_D, { mat: "std:wood", tile: 2 }); w.box(rx - 4.4, py + 5.8, 287, 5.6, 0.4, 31.4, SNOW, ns);
  for (let z = 276.5; z <= 298; z += 7) w.box(rx - 4.4, py + 5.2, z, 0.5, 0.26, 0.5, WARM, { mat: "glow", col: false });
  // 역사(앞면은 서쪽 마당)와 시계탑 — 멀리서 보이는 표지
  { const F = frame(w, rx - 12.6, 284, 0, py);
    F.box(0, -1.2, 0, 8.6, 2.2, 20.4, STONE, { mat: "std:brick", tile: 3 });
    F.box(0, 1, 0, 8, 6, 20, CREAM, pt);
    F.box(0, 4, 0, 8.06, 0.3, 20.06, TIMBER_D, { col: false });
    roof(w, F, 7, 4, 20, 36, { gable: TIMBER });
    for (let v = -7.5; v <= 7.6; v += 3) { if (Math.abs(v) > 1) win(F, -4, 2.3, v, 1.3, 1.6, 2, { shutter: GREEN }); win(F, -4, 5.2, v, 1.2, 1.2, 2, { shutter: GREEN }); win(F, 4, 2.3, v, 1.3, 1.6, 3); }
    F.box(-4.06, 1, 0, 0.12, 2.6, 2, GREEN, nc); F.box(-4.8, 0.2, 0, 1.6, 0.3, 3.4, STONE, { col: false });
    F.box(-4.1, 4.1, 0, 0.14, 0.9, 6, BLUE, nc); F.box(-4.2, 4.38, 0, 0.1, 0.34, 4.4, WHITE, nc);
    const T = frame(w, rx - 12.6, 298.6, 0, py);
    T.box(0, -1.2, 0, 5.4, 2.2, 5.4, STONE, { mat: "std:brick", tile: 3 });
    T.box(0, 1, 0, 4.8, 18, 4.8, CREAM, pt);
    T.box(0, 15.2, 0, 5.3, 0.5, 5.3, TIMBER_D, { col: false }); T.box(0, 19, 0, 5.6, 0.6, 5.6, TIMBER_D, { col: false });
    for (const [u, v, sx, sz] of [[-2.44, 0, 0.1, 3], [2.44, 0, 0.1, 3], [0, -2.44, 3, 0.1], [0, 2.44, 3, 0.1]]) {
      T.box(u, 15.9, v, sx, 3, sz, WHITE, nc);
      T.box(u * 1.02, 17.3, v * 1.02, sx > 1 ? 0.2 : 0.1, 1.2, sz > 1 ? 0.2 : 0.1, DARK, nc); T.box(u * 1.02 + (sx > 1 ? 0.45 : 0), 17.25, v * 1.02 + (sz > 1 ? 0.45 : 0), sx > 1 ? 1 : 0.1, 0.2, sz > 1 ? 1 : 0.1, DARK, nc);
    }
    place(w, T, PYR, 0, 19.6, 0, 4.1, 8, 4.1, 0x8a2a1e, "paint"); place(w, T, PYR, 0, 22.6, 0, 2.6, 5.2, 2.6, SNOW, "std");
    w.col.addCapsule(new THREE.Vector3(T.X(0, 0), py + 20, T.Z(0, 0)), new THREE.Vector3(T.X(0, 0), py + 26, T.Z(0, 0)), 1.6);
  }
  // 신호기 문형 틀(철길 위)과 진입 신호등(깜빡이지 않는다)
  { const z = 312, y = ry(z);
    for (const s of [-1, 1]) w.pipe(rx + s * 4.6, y - 0.5, z, rx + s * 4.6, y + 8, z, 0.2, STEEL);
    w.box(rx, y + 8, z, 9.8, 0.5, 0.5, STEEL, nc); w.box(rx, y + 6.5, z, 0.9, 1.6, 0.5, DARK, nc); w.box(rx, y + 7.4, z - 0.28, 0.44, 0.44, 0.06, GREEN, { mat: "glow", col: false });
  }
  // 마당 가장자리: 컨테이너 더미·셔틀버스·통나무·가로등 (가운데 지름 60m 는 비운다)
  w.container(6, py, 318, 24, 0x3d7a4f, 6.1); w.container(11.4, py, 325, 24, RED, 6.1); w.container(7, py + 2.6, 319, 30, 0x4a78b0, 6.1);
  w.box(9, py + 5.2, 320, 7.2, 0.3, 3.4, SNOW, { ...ns, ry: 28 });
  { const bx = 61, bz = 317; w.box(bx, py + 0.5, bz, 2.6, 2.7, 9.4, YEL, { ...pt, ry: 74 }); w.box(bx, py + 1.7, bz, 2.66, 0.9, 8.4, GLASS, { ...nc, ry: 74 }); w.box(bx, py + 3.2, bz, 2.7, 0.25, 9.5, SNOW, { ...ns, ry: 74 }); w.box(bx, py, bz, 2.3, 0.6, 8, DARK, { ...nc, ry: 74 }); }
  for (let i = 0; i < 3; i++) for (let k = 0; k < 3 - i; k++) w.pipe(14 - 3.4, py + 0.45 + i * 0.8, 269 + k * 0.9 + i * 0.45, 14 + 3.4, py + 0.45 + i * 0.8, 269 + k * 0.9 + i * 0.45, 0.42, TIMBER, { mat: "std", col: i === 0 && k === 1 });
  for (const a of [20, 65, 118, 160, 232, 255]) {
    const x = cx + Math.cos((a * Math.PI) / 180) * 33.5, z = cz + Math.sin((a * Math.PI) / 180) * 33.5, y = w.h(x, z);
    w.pipe(x, y - 0.3, z, x, y + 6, z, 0.11, DARK); w.box(x, y + 6, z, 0.5, 0.55, 0.5, WARM, { mat: "glow", col: false }); w.box(x, y + 6.55, z, 0.8, 0.2, 0.8, SNOW, ns);
  }
  KEEP.push([cx, cz, 50], [rx, 280, 24], [rx, 310, 22], [rx, 336, 22]);
}

// ── 동: 바이애슬론 경기장 ───────────────────────────────────
function biathlon(w, KEEP) {
  const [cx, cz, , y] = BI;
  // 사격장: 사로 12개(서쪽 사선 → 동쪽 표적). 낮은 깔개와 표적뿐이라 구역 한가운데가 그대로 열린 싸움터다
  for (let i = 0; i < 12; i++) {
    const z = cz - 22 + i * 4;
    w.box(cx - 16, y + 0.02, z, 2.4, 0.08, 1.3, i % 2 ? BLUE : RED, ns);
    w.box(cx - 14.4, y, z + 1.4, 0.16, 0.7, 0.16, DARK, ns); w.box(cx - 14.4, y + 0.7, z + 1.4, 0.5, 0.5, 0.08, YEL, nc);
    w.box(cx + 30, y + 0.5, z, 0.3, 1.1, 2.5, WHITE, nc);
    for (let k = -2; k <= 2; k++) w.box(cx + 29.82, y + 0.92, z + k * 0.46, 0.06, 0.3, 0.3, i === 3 && k < 1 ? WHITE : 0x111418, nc);
    w.box(cx + 30, y + 1.9, z, 0.2, 0.6, 1, YEL, nc);
  }
  // 임무 장치(1): 표적 줄 — 지붕 달린 표적대와 통나무 방벽(뒤는 산비탈)
  for (let z = cz - 24; z <= cz + 24.1; z += 8) w.pipe(cx + 31.4, y - 0.3, z, cx + 31.4, y + 3, z, 0.14, TIMBER_D, { mat: "std", col: false });
  w.box(cx + 30.8, y + 3, cz, 3.4, 0.25, 51, TIMBER_D, { mat: "std:wood", tile: 2 }); w.box(cx + 30.8, y + 3.25, cz, 3.6, 0.35, 51.4, SNOW, ns);
  w.box(cx + 34, y - 1, cz, 0.9, 6.4, 53, TIMBER, { mat: "std:wood", tile: 2.4 }); w.box(cx + 34, y + 5.4, cz, 1.3, 0.4, 53.2, SNOW, ns);
  // 관중석(남쪽 가장자리, 북쪽을 본다)과 지붕
  { const F = frame(w, cx, cz + 39, 0, y);
    for (let i = 0; i < 6; i++) { F.box(0, -0.6, -5 + i * 2, 46, 1.5 + i * 1.1, 2, CONC, co); F.box(0, 0.9 + i * 1.1, -5 + i * 2, 45, 0.28, 1.1, [BLUE, RED, YEL][i % 3], nc); }
    F.box(0, -0.6, 6.6, 46, 11.6, 0.5, 0xd9dde4, pt);
    for (const u of [-22.6, -7.5, 7.5, 22.6]) F.beam(u, 6.4, 6.3, u, 11, -5.6, 0.34, STEEL);
    F.box(0, 11, 0.4, 48, 0.4, 13.4, 0x39424e, pt); F.box(0, 11.4, 0.4, 48.2, 0.4, 13.6, SNOW, ns);
    for (let u = -20; u <= 20; u += 8) { F.pipe(u, 11.8, -6, u, 15.4, -6, 0.07, DARK, { col: false }); F.box(u + 0.9, 14.2, -6, 1.8, 1.1, 0.06, [RED, BLUE, YEL, GREEN, WHITE, ORANGE][((u + 20) / 8) | 0], nc); }
  }
  // 임무 장치(2): 전광판 탑(북서 모서리, 경기장 쪽을 본다) — 기록 막대는 켜진 채 가만히 있다
  { const F = frame(w, cx - 33, cz - 31, 45, w.h(cx - 33, cz - 31) - 0.5);
    for (const u of [-5, 5]) F.box(u, 0, 0, 1.3, 17, 1.3, STEEL, pt);
    F.box(0, 2.6, 0, 8.6, 3, 3.2, WHITE, pt); F.box(0, 3.5, 1.62, 7.6, 1.2, 0.08, GLASS, nc); F.box(0, 5.6, 0, 9, 0.35, 3.6, SNOW, ns);
    F.box(0, 8, 0, 14, 8.6, 1, 0x15181e, pt); F.box(0, 16.6, 0, 14.4, 0.5, 1.4, SNOW, ns);
    const bars = [[9, 0x3fb6ff], [7.5, 0xffc23a], [10.5, 0x3fb6ff], [6, 0xff7a5a], [8.4, 0xffc23a], [4.6, 0x3fb6ff]];
    bars.forEach(([len, c], i) => { F.box(-5.6 + len / 2, 9 + i * 1.16, 0.53, len, 0.62, 0.06, c, { mat: "glow", col: false }); F.box(-6.2, 9 + i * 1.16, 0.53, 0.6, 0.62, 0.06, 0xdfe6ee, { mat: "glow", col: false }); });
    F.box(0, 15.9, 0.53, 6, 0.5, 0.06, 0xdfe6ee, { mat: "glow", col: false });
    F.pipe(0, 17, 0, 0, 21, 0, 0.1, DARK, { col: false }); beacon(w, F.X(0, 0), F.y0 + 21.3, F.Z(0, 0), 0.4);
    KEEP.push([cx - 33, cz - 31, 10]);
  }
  // 출발·결승 아치(서쪽 들머리, 비행로가 그 밑을 지난다 — 아래 9m 를 비웠다)
  { const x = cx - 26;
    for (const s of [-1, 1]) w.box(x, y - 0.5, cz + s * 13.6, 0.9, 12, 0.9, STEEL, pt);
    w.box(x, y + 9.4, cz, 0.6, 2, 28.2, RED, pt);
    for (let k = -5; k <= 5; k++) w.box(x, y + 9.9, cz + k * 2.3, 0.66, 1, 1.15, WHITE, nc);
    w.box(x, y + 11.4, cz, 0.9, 0.35, 28.4, SNOW, ns);
  }
  // 벌칙 주로(북쪽 가장자리의 작은 타원)와 왁스 오두막 줄
  for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2, x = cx + 4 + Math.cos(a) * 15, z = cz - 31 + Math.sin(a) * 4.6; w.box(x, y, z, 2.6, 0.5, 0.12, i % 2 ? ORANGE : WHITE, { ...nc, ry: (Math.atan2(Math.sin(a) * 15, Math.cos(a) * 4.6) * 180) / Math.PI }); }
  for (let i = 0; i < 5; i++) {
    const x = cx - 10 + i * 8, z = cz - 43.5, F = frame(w, x, z, 0, w.h(x, z) - 0.3);
    F.box(0, 0, 0, 5.4, 3.1, 4.4, [0xb5452f, 0x3d6b8c, 0x3d7a4f, 0xd9a441, 0x7a5a8c][i], { mat: "std:wood", tile: 2 });
    place(w, F, PRISM, 0, 3.1, 0, 3.1, 1.5, 5, SNOW, "std"); F.box(0, 0.3, 2.24, 1.1, 2, 0.08, DARK, nc);
  }
  // 투광등 기둥 4개(모서리)
  for (const [dx, dz] of [[-37, 36], [-40, -20], [37, -40], [39, 42]]) floodMast(w, cx + dx, cz + dz, 24, cx, cz);
  KEEP.push([cx, cz, 54]);
}

// ── 서: 빙하 연구 기지 ──────────────────────────────────────
function glacierBase(w, KEEP) {
  const [cx, cz, , y] = GL;
  // 기둥 위에 올린 거주 모듈 3동(북쪽 가장자리) — 붉고 푸른 몸통이 흰 빙원에서 멀리서도 보인다
  const pods = [[-19.5, RED, 13, 4.2], [0, BLUE, 15, 6.4], [19.5, RED, 13, 4.2]], pz = cz - 37, py = y + 3.6;
  for (const [dx, c, sx, sy] of pods) {
    const x = cx + dx;
    w.box(x, py, pz, sx, sy, 7, c, pt);
    w.box(x, py + 0.5, pz, sx + 0.06, 0.4, 7.06, WHITE, nc);
    w.box(x, py + (sy > 5 ? 4 : 2), pz + 3.52, sx - 2.4, 1, 0.08, GLASS, nc);
    if (sy > 5) w.box(x, py + 1.6, pz + 3.52, sx - 2.4, 0.9, 0.08, GLASS, nc);
    w.box(x, py + sy, pz, sx + 0.3, 0.35, 7.3, SNOW, ns);
    for (const su of [-1, 1]) for (const sv of [-1, 1]) { const lx = x + su * (sx / 2 - 1.2), lz = pz + sv * 2.6; beam(w, [lx, py, lz], [lx + su * 0.9, w.h(lx + su * 0.9, lz + sv * 0.9) - 0.6, lz + sv * 0.9], 0.42, STEEL); }
  }
  for (const s of [-1, 1]) w.box(cx + s * 10.25, py + 0.8, pz, 5.6, 2.4, 2.6, 0xdfe6ee, pt);
  beam(w, [cx, py + 0.2, pz + 3.6], [cx, w.h(cx, pz + 9.6), pz + 9.6], 0.3, STEEL, { tw: 1.7, col: false });
  w.sph(cx - 4, py + 6.4 + 1.5, pz, 2.2, WHITE, { mat: "paint", col: false });
  w.pipe(cx + 4.5, py + 6.4, pz, cx + 4.5, py + 11, pz, 0.08, DARK, { col: false }); w.box(cx + 4.5, py + 9.6, pz, 2.2, 0.1, 0.1, DARK, nc);
  // 둥근 격납고(서쪽 가장자리)
  { const dx = cx - 33, dz = cz + 6, dy = w.h(dx, dz); w.sph(dx, dy - 0.6, dz, 8, WHITE, { mat: "paint", sy: 0.82 }); w.box(dx + 7.3, dy - 0.2, dz, 0.9, 3.6, 4.2, ORANGE, pt); w.box(dx, dy + 5.8, dz, 1.2, 0.5, 1.2, STEEL, nc); KEEP.push([dx, dz, 11]); }
  // 임무 장치: 얼음 시추탑 — 철 구조 탑과 시추관, 권양기실, 뽑아 낸 빙하 코어 받침대
  { const dx = cx + 27, dz = cz + 23, dy = w.h(dx, dz);
    const t = lattice(w, dx, dz, dy, 24, 3.4, 0.8, 0xc9772f, 4);
    w.box(dx, t, dz, 2.4, 1.1, 2.4, YEL, pt); w.pipe(dx, dy, dz, dx, t, dz, 0.2, 0xd8dde4, { col: false });
    w.box(dx, dy + 0.6, dz, 7.4, 0.4, 7.4, 0x39424e, pt); w.cyl(dx, dy + 1, dz, 0.9, 1.4, RED, { ...pt, col: false });
    w.box(dx + 6.6, dy - 0.3, dz - 1, 3.2, 3, 4.4, RED, pt); w.box(dx + 6.6, dy + 2.7, dz - 1, 3.5, 0.3, 4.7, SNOW, ns);
    for (let i = 0; i < 6; i++) w.pipe(dx - 9.5, dy + 1.1, dz - 2.6 + i * 0.62, dx - 4.6, dy + 1.1, dz - 2.6 + i * 0.62, 0.24, i % 2 ? ICE : ICE_D, { col: false });
    for (const u of [-9, -5.1]) w.box(dx + u, dy - 0.2, dz - 1.05, 0.25, 1.1, 4.2, TIMBER_D, { col: false });
    place(w, frame(w, dx - 2, dz + 9, 20, w.h(dx - 2, dz + 9) - 0.2), PRISM, 0, 0, 0, 2.3, 2.5, 5.4, ORANGE, "paint");
    beacon(w, dx, t + 1.5, dz, 0.42);
    KEEP.push([dx, dz, 13]);
  }
  // 무선 돛대(모듈 뒤 북쪽 둔덕): 붉고 흰 띠, 당김줄 셋
  { const mx = cx - 8, mz = cz - 56, my = w.h(mx, mz) - 0.5, H = 36;
    for (let i = 0; i < 6; i++) w.pipe(mx, my + (i * H) / 6, mz, mx, my + ((i + 1) * H) / 6, mz, 0.3, i % 2 ? WHITE : RED, { col: i === 0 });
    w.col.addCapsule(new THREE.Vector3(mx, my + 6, mz), new THREE.Vector3(mx, my + H, mz), 0.35);
    for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2 + 0.5, gx = mx + Math.cos(a) * 15, gz = mz + Math.sin(a) * 15; w.pipe(mx, my + H * 0.8, mz, gx, w.h(gx, gz), gz, 0.05, DARK, { col: false }); }
    for (const k of [0.5, 0.72]) w.box(mx, my + H * k, mz, 2.6, 0.12, 0.12, DARK, nc);
    beacon(w, mx, my + H + 0.5, mz);
    KEEP.push([mx, mz, 16]);
  }
  // 연료 탱크 3기(남서 가장자리), 설상차(북동), 태양광판(남)
  { const fx = cx - 23, fz = cz + 27; for (let i = 0; i < 3; i++) { const z = fz + i * 3.6, fy = w.h(fx, z); w.pipe(fx - 3.6, fy + 1.7, z, fx + 3.6, fy + 1.7, z, 1.35, i === 1 ? ORANGE : WHITE, pt); for (const s of [-2.2, 2.2]) w.box(fx + s, fy - 0.3, z, 0.5, 1, 2.2, STEEL, nc); } }
  { const sx = cx + 31, sz = cz - 17, sy = w.h(sx, sz); w.box(sx, sy + 0.5, sz, 3, 2.1, 5.4, ORANGE, { ...pt, ry: 32 }); w.box(sx, sy + 1.7, sz, 3.06, 0.8, 3.2, GLASS, { ...nc, ry: 32 }); w.box(sx, sy + 2.6, sz, 3.1, 0.25, 5.5, SNOW, { ...ns, ry: 32 }); w.box(sx, sy - 0.1, sz, 3.6, 0.8, 5.8, DARK, { ...nc, ry: 32 }); }
  for (let i = 0; i < 3; i++) { const x = cx - 4 + i * 4.6, z = cz + 34, sy = w.h(x, z); w.box(x, sy + 1.1, z, 4.2, 0.14, 2.6, 0x1f3a5c, { ...nc, rx: -38 }); w.box(x, sy - 0.2, z + 0.3, 0.2, 1.6, 0.2, STEEL, nc); }
  // 길잡이 깃대(대나무 장대와 붉은 깃발): 기지 들머리 양쪽
  for (const [dx, dz] of [[34, -3], [36, 21], [30, 34], [10, 36]]) { const x = cx + dx, z = cz + dz, fy = w.h(x, z); w.pipe(x, fy - 0.2, z, x, fy + 3.4, z, 0.05, 0xcdb98a, { col: false }); w.box(x + 0.4, fy + 2.8, z, 0.8, 0.5, 0.05, RED, nc); }
  KEEP.push([cx, cz, 50]);
}

export function outer(w, K, KEEP) {
  dam(w, KEEP); station(w, KEEP); biathlon(w, KEEP); glacierBase(w, KEEP);
}
