// 깃발뺏기 전용 맵: 항만 물류 기지 — 해질녘 부두. 컨테이너 골목과 크레인 사이를 누비는 점대칭 경기장
//  · 남북 끝에 하역장(지붕 덮인 창고, 앞·옆이 트임): 깃발은 지붕 밑. 지붕 위는 가드 둥지(포탑 자리)
//  · 가운데: 위가 뚫린 '세관 통로'(컨테이너 벽 두 줄 사이를 곧장 지나는 지름길) + 그 위를 가로지르는 갠트리 크레인(높은 매복 자리)
//  · 컨테이너 더미 골목들이 좌우 우회로를 만든다. 높이 층: 땅 · 컨테이너 위(8) · 지붕·고가(14) · 크레인 보(26)
import { arenaTerrain, sym, glow, stripe, pad, cap, pool, BLUE, RED, TEAMC } from "./arenakit.js";

export const S = 150, ZB = 116;
const CONC = 0xb4b8bc, DARKC = 0x30363f, STEEL = 0x6a7484, YEL = 0xf2b82a;
const BOX = [0xc4452f, 0x2f6fb4, 0xe0a52a, 0x3f8f5a, 0x8a4a9a, 0xcf6a2a, 0x4a6a8a, 0xb0332f];

const lay = (t) => {
  const s = t ? 1 : -1;
  return {
    flag: [0, 0.45, ZB * s], r: 12,
    spawns: [[-14, 9, (ZB + 12) * s], [0, 9, (ZB + 12) * s], [14, 9, (ZB + 12) * s]],
    fwd: [[-80, 6, 70 * s], [80, 6, 70 * s]],
    nest: [[-26, 14.6, ZB * s], [26, 14.6, ZB * s]],
    appr: [0, 6, (ZB - 36) * s],
  };
};
export const ARENA = { kind: "ctf", bases: [lay(0), lay(1)], mid: [0, 12, 0], lane: [[0, 4, 0], [-54, 4, 0], [54, 4, 0]], pick: [[-36, 16, 0, "repair"], [36, 16, 0, "repair"], [0, 3, 0, "shield"], [-54, 4, 0, "missiles"], [54, 4, 0, "missiles"]] };

function build(w) {
  const conc = (x, y, z, sx, sy, sz, c = CONC, o = {}) => w.box(x, y, z, sx, sy, sz, c, { mat: "std:concrete", tile: 6, ...o });
  const cont = (x, y, z, ry = 0, i = 0, len = 12) => w.box(x, y, z, len, 2.6, 2.5, BOX[(Math.abs(Math.round(x * 3 + z * 5)) + i) % BOX.length], { mat: "std:corrug", tile: 3, ry });
  arenaTerrain(w, S, { c0: 0x8a8f94, c1: 0x5a6a60, flat: "asphalt", flatTint: "0.9, 0.95, 1.0", rockTint: "0.8, 0.82, 0.86", hill: 0.55 });

  // 바닥 표시: 중앙 통로·기지 앞 노랑 줄
  stripe(w, 0, 0.05, 0, 11, 130, 0x3a4048, { col: false });
  for (const k of [-1, 1]) stripe(w, k * 5.2, 0.07, 0, 0.35, 130, YEL, { col: false });

  // ── 하역장 (지붕 창고) ──
  sym((s) => {
    const z0 = ZB * s, c = TEAMC[s < 0 ? 0 : 1];
    conc(0, 0, z0, 62, 0.4, 40, 0x4a5058);               // 바닥 단
    stripe(w, 0, 0.45, z0, 56, 34, 0x3a4048, { col: false });
    pad(w, 0, 0.45, z0, 10.5, c);
    // 지붕: 기둥 8개 + 두꺼운 지붕판 (높이 13~14.5)
    for (const x of [-27, -9, 9, 27]) for (const q of [-1, 1]) w.cyl(x, 0, z0 + q * 16, 1.2, 13, STEEL, { mat: "std:metal" });
    w.box(0, 13, z0, 64, 1.5, 38, 0x3a4048, { mat: "std:corrug", tile: 4 });
    glow(w, 0, 12.9, z0 - s * 19.2, 64, 0.25, 0.3, c); glow(w, 0, 14.55, z0 - s * 19.1, 64, 0.1, 0.4, c);
    // 뒤 벽 + 양쪽 끝 벽 (가운데 깃발 쪽만 트임)
    conc(0, 0, z0 + s * 21, 66, 22, 3, 0x7a8088); conc(-33, 0, z0, 3, 13, 40, 0x7a8088); conc(33, 0, z0, 3, 13, 40, 0x7a8088);
    glow(w, 0, 16, z0 + s * 19.4, 40, 3, 0.4, c);
    // 옆 창: 양끝 벽에 높은 틈 (위쪽 비워 둠: 벽 높이 13 → 6 로 낮춤 구간)
    // 지붕 위 가드 둥지: 낮은 방벽
    for (const k of [-1, 1]) { w.box(k * 26, 14.5, z0 - s * 14, 16, 2.2, 0.7, STEEL, { mat: "std:panel", tile: 3 }); w.box(k * 26, 14.5, z0 + s * 6, 16, 2.2, 0.7, STEEL, { mat: "std:panel", tile: 3 }); pool(w, k * 26, 14.5, z0, 10, c, 0.12); }
    // 앞마당 컨테이너 방벽 (엄폐)
    for (const k of [-1, 1]) { cont(k * 24, 0, z0 - s * 30, 0, 1); cont(k * 24, 2.6, z0 - s * 30, 0, 2); cont(k * 40, 0, z0 - s * 24, 90, 3); }
    // 기지 표지 기둥 + 큰 깃대(색)
    for (const k of [-1, 1]) { w.cyl(k * 36, 0, z0 - s * 16, 0.9, 24, DARKC, { mat: "std:metal" }); cap(w, k * 36, 24.2, z0 - s * 16, c, 1.4); }
    // 전진 패드
    for (const k of [-1, 1]) { pad(w, k * 80, 0.02, 70 * s, 7, c); pool(w, k * 80, 0, 70 * s, 12, c, 0.2); }
  });

  // ── 세관 통로 양쪽 컨테이너 벽 (높이 2단 = 5.2, 가운데 구간은 3단 = 7.8) ──
  for (const k of [-1, 1]) for (let z = -36; z <= 36; z += 12) {
    cont(k * 8.2, 0, z, 90, 0); cont(k * 8.2, 2.6, z, 90, 1); if (Math.abs(z) < 20) cont(k * 8.2, 5.2, z, 90, 2);
  }
  // ── 갠트리 크레인: 통로 위(z=0), 다리 4 + 보 ──
  for (const x of [-16, 16]) for (const z of [-10, 10]) w.box(x, 0, z, 1.6, 26, 1.6, YEL, { mat: "std:metal" });
  w.box(0, 26, -10, 36, 2.2, 1.8, YEL, { mat: "std:metal" }); w.box(0, 26, 10, 36, 2.2, 1.8, YEL, { mat: "std:metal" });
  for (const x of [-16, 16]) w.box(x, 26, 0, 1.8, 2.2, 22, YEL, { mat: "std:metal" });
  w.box(0, 22, 0, 6, 4, 8, 0x4a5a6a, { mat: "std:metal" });   // 크레인 운전실 (높은 매복 자리)
  glow(w, 0, 26.1, 0, 6, 0.3, 0.3, 0xffd27a);

  // ── 좌우 컨테이너 더미 골목 ──
  const stack = (cx, cz, ry, n = 3, len = 5, h = 3) => {
    for (let i = 0; i < n; i++) for (let j = 0; j < len; j++) {
      const lx = ry ? 0 : (i - (n - 1) / 2) * 2.7, lz = ry ? (i - (n - 1) / 2) * 2.7 : 0, gx = (j - (len - 1) / 2) * 12;
      const x = cx + (ry ? lx : gx), z = cz + (ry ? gx : lz);
      for (let k = 0; k < Math.min(h, 1 + ((i * 2 + j) % h)); k++) cont(x, k * 2.6, z, ry ? 90 : 0, i + j + k);
    }
  };
  for (const k of [-1, 1]) sym((s) => {
    stack(k * 48 * s, -20 * s, 0, 2, 3, 3);
    stack(k * 70 * s, 30 * s, 90, 2, 3, 3);
    stack(k * 100 * s, -50 * s, 90, 2, 3, 2);
    stack(k * 22 * s, 56 * s, 0, 2, 2, 2);
    stack(k * 60 * s, -62 * s, 0, 2, 2, 3);
  });
  // ── 고가 컨베이어(14 m, 좌우 가운데): 밑으로도 위로도 지나감 ──
  for (const k of [-1, 1]) {
    for (const z of [-14, 0, 14]) w.cyl(k * 36, 0, z, 0.9, 13.4, STEEL, { mat: "std:metal" });
    w.box(k * 36, 13.4, 0, 5, 1.2, 40, 0x3a4048, { mat: "std:corrug", tile: 3 }); glow(w, k * 36, 14.65, 0, 4.8, 0.1, 40, YEL);
    w.gap("고가 컨베이어", k * 36, 7, 0, 0, 5, 12, 450);
  }
  // 가로등 기둥 (분위기, 충돌 있음)
  for (let z = -90; z <= 90; z += 45) for (const k of [-1, 1]) { w.cyl(k * 112, 0, z, 0.35, 15, STEEL, { mat: "std:metal" }); glow(w, k * 112, 15, z, 2.4, 0.3, 0.8, 0xffe2a8); pool(w, k * 112, 0, z, 16, 0xffd9a0, 0.25); }
  // 먼 컨테이너선·크레인 실루엣 (충돌 없음)
  for (let i = 0; i < 9; i++) { const x = -170 + i * 42; w.box(x, 0, -178, 30, 16, 20, BOX[i % BOX.length], { mat: "std:corrug", tile: 3, col: false }); w.box(x, 0, 178, 30, 16, 20, BOX[(i + 3) % BOX.length], { mat: "std:corrug", tile: 3, col: false }); }
}

export default {
  id: "ctf_yard", real: "coast", arena: ARENA,
  name: "항만 물류 기지", desc: "해질녘 부두. 지붕 덮인 하역장 두 곳 사이로 위가 뚫린 세관 통로와 크레인, 컨테이너 골목이 이어진다",
  size: S, ceiling: 95, seed: 5522,
  env: {
    sky: { top: 0x37548e, horizon: 0xffb27a, bottom: 0x9a7a78 }, sunDir: [0.7, 0.3, -0.4], sunColor: 0xffb070, sun: 3.0,
    hemi: 0.5, hemiSky: 0xb4c4ec, hemiGround: 0x6a5a5a, cloud: 0.5, cloudLit: 0xffd4b0, cloudDark: 0x8a7088,
    fog: { color: 0xd8a888, near: 240, far: 1400 }, exposure: 1.0, glow: 1.9,
  },
  spawn: { pos: [0, 9, -128], yaw: 180 },
  thumb: { pos: [-170, 100, -190], look: [0, 4, 0] },
  build,
  tracks: [], tracking: [],
  combat: { blue: [0, -ZB], red: [0, ZB], startOffset: 20, depots: [] },
};
