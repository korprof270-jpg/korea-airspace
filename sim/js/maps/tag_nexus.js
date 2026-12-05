// 드론 태그 전용 맵: 넥서스 — 밤하늘 아래 네온 경기장. 세 개의 점령 링(남북 일렬)과 그 둘레를 지키는 기둥·떠 있는 판 (점대칭)
//  · 링 자리 A(청 쪽) · B(가운데) · C(홍 쪽): 둥근 대 위 높이 18 m. 링 둘레 네 기둥 + 기둥 사이 낮은 판 = 엄폐와 매복
//  · 가운데 링은 옆 두 자리(±52)로 옮겨 갈 수 있다 (대는 셋 모두 서 있고, 지금 쓰는 곳만 불이 켜진다)
//  · 양 끝(±112)에 팀 출격 패드 5개씩. 구석마다 낮은 아치·떠 있는 판이 있어 막다른 곳이 없다
import { arenaTerrain, sym, glow, stripe, pad, cap, pool, BLUE, RED, TEAMC } from "./arenakit.js";

export const S = 130;
const PANEL = 0x262c46, EDGE = 0x3a4268, CY = 0x3ff0ff, MG = 0xff4ad6, YE = 0xffe14a;

const zone = (x, z) => [x, 18, z];
export const ARENA = {
  kind: "tag",
  zones: [{ p: zone(0, -70) }, { p: zone(0, 0), alt: [zone(-52, 0), zone(52, 0)] }, { p: zone(0, 70) }],
  spawns: [0, 1].map((t) => [-24, -12, 0, 12, 24].map((x) => [x * (t ? -1 : 1), 8, (t ? 1 : -1) * 112])),
  half: [0, 1],
};

function build(w) {
  const P = (x, y, z, sx, sy, sz, c = PANEL, o = {}) => w.box(x, y, z, sx, sy, sz, c, { mat: "std:panel", tile: 4, ...o });
  arenaTerrain(w, S, { c0: 0x1c2038, c1: 0x2a2c50, flat: "asphalt", flatTint: "0.55, 0.6, 0.85", rockTint: "0.5, 0.55, 0.8", hill: 0.5 });
  // 바닥: 빛 길 (출격 패드 → 링) + 가운데 십자
  for (const k of [-1, 1]) stripe(w, k * 36, 0.06, 0, 0.5, 224, 0x3a4a8a, { col: false });
  stripe(w, 0, 0.06, 0, 0.7, 224, CY, { col: false }); stripe(w, 0, 0.06, 0, 200, 0.5, 0x3a4a8a, { col: false });

  // 링 대 (A, B, C + B 옆자리 둘)
  for (const [x, z, c] of [[0, -70, BLUE], [0, 0, CY], [0, 70, RED], [-52, 0, MG], [52, 0, MG]]) {
    w.cyl(x, 0, z, 17, 7, PANEL, { rt: 15, mat: "std:panel", tile: 5 });
    w.cyl(x, 7, z, 15.2, 0.4, EDGE, { rt: 15.2, mat: "std:panel", tile: 5, col: false });
    pad(w, x, 7.45, z, 12.5, c, { dark: 0x1a1e34 });
    pool(w, x, 0, z, 30, c, 0.2);
    // 네 기둥 + 기둥 위 꼭지, 기둥 사이 낮은 판(높이 11)
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2 + Math.PI / 4, px = x + Math.cos(a) * 26, pz = z + Math.sin(a) * 26;
      w.cyl(px, 0, pz, 1.9, 24, PANEL, { rt: 1.5, mat: "std:panel", tile: 4 });
      for (const y of [6, 14]) glow(w, px, y, pz, 3.6, 0.3, 3.6, c);
      cap(w, px, 24.1, pz, c, 2.2);
    }
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2, px = x + Math.cos(a) * 29, pz = z + Math.sin(a) * 29;
      P(px, 10.5, pz, i % 2 ? 4 : 14, 1, i % 2 ? 14 : 4); glow(w, px, 11.55, pz, i % 2 ? 4.1 : 14.1, 0.08, i % 2 ? 14.1 : 4.1, c);
    }
  }
  // 구석·옆구리 엄폐: 낮은 아치와 떠 있는 판 (대칭)
  for (const k of [-1, 1]) sym((s) => {
    const c = TEAMC[s < 0 ? 0 : 1];
    // 출격 패드 (5개) + 뒤쪽 낮은 방벽
    for (const x of [-24, -12, 0, 12, 24]) { pad(w, x, 0.05, 112 * s, 5, c, { dark: 0x1a1e34 }); }
    P(0, 0, 124 * s, 70, 5, 2); glow(w, 0, 5, 124 * s, 70, 0.3, 0.3, c);
    // 옆구리 판 두 층 (엄폐 + 비행 층)
    P(k * 70 * s, 12, 40 * s, 22, 1.2, 14); glow(w, k * 70 * s, 13.2, 40 * s, 22.1, 0.1, 0.3, c);
    P(k * 92 * s, 22, -20 * s, 16, 1.2, 12); glow(w, k * 92 * s, 23.2, -20 * s, 16.1, 0.1, 0.3, CY);
    // 낮은 아치 (문 모양)
    for (const d of [-5.5, 5.5]) P(k * 80 * s + d, 0, 80 * s, 1.6, 9, 1.6);
    P(k * 80 * s, 9, 80 * s, 13, 1.4, 1.6); glow(w, k * 80 * s, 9.2, 80 * s - 0.9, 13, 0.25, 0.1, c);
    w.gap("낮은 아치", k * 80 * s, 4.5, 80 * s, 0, 9, 9, 300);
    // 구석 기둥 무리
    for (const [dx, dz, h] of [[100, 100, 28], [112, 84, 16], [88, 108, 20]]) { w.cyl(k * dx * s, 0, dz * s, 2, h, PANEL, { rt: 1.5, mat: "std:panel", tile: 4 }); cap(w, k * dx * s, h + 0.1, dz * s, c, 2); }
    // 가운데 벽 조각 (링 사이 시야 가림)
    P(k * 34 * s, 0, -36 * s, 3, 14, 18); glow(w, k * 34 * s, 14, -36 * s, 3.1, 0.2, 18.1, CY);
  });
  // 먼 네온 도시 (충돌 없음)
  for (let i = 0; i < 44; i++) {
    const a = (i / 44) * Math.PI * 2, d = S + 60 + (i * 37 % 50), x = Math.cos(a) * d, z = Math.sin(a) * d, h = 30 + (i * 53 % 90);
    w.box(x, 0, z, 16 + (i % 3) * 6, h, 16 + (i % 4) * 5, 0x1a1e34, { mat: "std:panel", tile: 8, col: false });
    glow(w, x, h * 0.6, z, 14, 0.8, 14, i % 2 ? CY : MG, { });
  }
}

export default {
  id: "tag_nexus", real: "indoor", arena: ARENA,
  name: "넥서스", desc: "밤하늘 아래 네온 경기장. 남북 일렬의 세 점령 링과 기둥·떠 있는 판이 둘러싼 대칭 전장",
  size: S, ceiling: 90, seed: 6633,
  env: {
    night: true, stars: true, cloud: 0.2, cloudLit: 0x8a5aff, cloudDark: 0x120c2a, horizonGlow: 0x7a2a8a,
    sky: { top: 0x04061a, horizon: 0x3a2470, bottom: 0x120c2a }, sunDir: [0.4, 0.62, -0.5], sunColor: 0xb8c4ff, sun: 1.3, sunDisc: 0,
    hemi: 1.1, hemiSky: 0x7a84d8, hemiGround: 0x3a3060, fog: { color: 0x1c1640, near: 260, far: 1200 },
    glow: 2.0, windowGlow: 1.2, exposure: 1.12, bloom: { strength: 0.5, radius: 0.55, threshold: 0.86 }, look: { aoTint: 0x221a50 },
  },
  spawn: { pos: [0, 8, -112], yaw: 180 },
  thumb: { pos: [-150, 100, -170], look: [0, 10, 0] },
  build,
  tracks: [], tracking: [],
  combat: { blue: [0, -112], red: [0, 112], startOffset: 20, depots: [] },
};
