// 깃발뺏기 전용 맵: 쌍둥이 능선 — 붉은 사암 협곡 위의 두 진영 (점대칭)
//  · 남북 끝에 진영 고원(높이 10 m): 가운데 깃발 받침, 뒤는 절벽, 앞쪽은 탁 트임. 양옆 높은 곳에 가드 둥지(포탑 자리)
//  · 가운데: 큰 바위산 + 그 속을 곧장 뚫는 터널(스카우트 지름길 · 매복 길목), 양옆 협곡(낮고 빠른 우회로, 가운데에 아치 다리)
//  · 세 겹 높이: 땅(0) · 떠 있는 판(15) · 바위산 꼭대기·기둥 끝(25~30). 기둥 숲이 매복과 이탈 길을 만든다
//  · 진영 둘레 출격 자리 3 + 앞쪽 전진 패드 2 (살아날 때 지금 싸움이 있는 쪽에 가까운 곳)
import { arenaTerrain, sym, glow, stripe, pad, cap, pool, BLUE, RED, TEAMC } from "./arenakit.js";

export const S = 150, ZB = 118, TOP = 10;
const SAND = 0xd8b88a, ROCK = 0xc77c4c, ROCK2 = 0x9a5a38, ROCKL = 0xe2a470, DARK = 0x2a3040, STEEL = 0x5a6478;

// 팀 t(0: 북 z<0, 1: 남 z>0)의 배치. 모드(ctf.js)와 점검 도구가 읽는다
const lay = (t) => {
  const s = t ? 1 : -1;
  return {
    flag: [0, TOP, ZB * s], r: 12,
    spawns: [[-12, TOP + 7, (ZB + 8) * s], [0, TOP + 7, (ZB + 8) * s], [12, TOP + 7, (ZB + 8) * s]],
    fwd: [[-68, 8, 68 * s], [68, 8, 68 * s]],
    nest: [[-50, 22, 90 * s], [50, 22, 90 * s]],
    appr: [0, 17, (ZB - 34) * s],
  };
};
export const ARENA = { kind: "ctf", bases: [lay(0), lay(1)], mid: [0, 12, 0], lane: [[0, 4, 0], [-75, 5, 0], [75, 5, 0]], pick: [[-40, 18.5, 0, "repair"], [40, 18.5, 0, "repair"], [0, 3, 0, "shield"], [-75, 4, 0, "missiles"], [75, 4, 0, "missiles"]] };

function build(w) {
  const rock = (x, y, z, sx, sy, sz, c = ROCK, o = {}) => w.box(x, y, z, sx, sy, sz, c, { mat: "std:rock", tile: 9, ...o });
  const rpil = (x, y, z, r, h, c = ROCK) => w.cyl(x, y, z, r, h, c, { rt: r * 0.62, mat: "std:rock", tile: 8 });
  arenaTerrain(w, S, { c0: 0xd2ad7c, c1: 0x9a6a46 });

  // ── 진영 고원 ──
  sym((s) => {
    const z0 = ZB * s, c = TEAMC[s < 0 ? 0 : 1];
    rock(0, 0, z0, 46, TOP, 36, ROCK); rock(0, 0, z0 - s * 20, 30, 5, 6, ROCKL); rock(0, 0, z0 - s * 24, 18, 2.5, 4, ROCKL);
    stripe(w, 0, TOP + 0.02, z0, 40, 30, ROCKL, { col: false });
    for (const k of [-1, 1]) { glow(w, k * 19, TOP + 0.05, z0, 1.2, 0.1, 30, c); glow(w, 0, TOP + 0.05, z0 - s * 14.5, 38, 0.1, 1.2, c); }
    pad(w, 0, TOP + 0.02, z0, 10.5, c);
    // 뒤 절벽과 양옆 절벽 (뒤쪽은 막혀 있다: 위·앞에서만 들어온다)
    rock(0, 0, z0 + s * 26, 96, 34, 10, ROCK2); rock(0, 34, z0 + s * 26, 70, 10, 8, ROCK2);
    for (const k of [-1, 1]) { rock(k * 42, 0, z0 + s * 6, 14, 26, 36, ROCK2); rock(k * 42, 26, z0 + s * 6, 9, 9, 24, ROCK); }
    glow(w, 0, 17, z0 + s * 20.8, 54, 2.4, 0.4, c);
    // 네 기둥
    for (const k of [-1, 1]) for (const q of [-1, 1]) { const px = k * 16, pz = z0 + s * q * 11; rpil(px, TOP, pz, 1.9, 17, STEEL); cap(w, px, TOP + 17.2, pz, c, 1.3); }
    // 가드 둥지: 높은 판 + 앞·옆 낮은 벽 (포탑 자리)
    for (const k of [-1, 1]) {
      const nx = k * 50, nz = (ZB - 28) * s;
      for (const dx of [-7, 7]) for (const dz of [-6, 6]) rpil(nx + dx, 0, nz + dz, 1.1, 21, STEEL);
      w.box(nx, 20.5, nz, 18, 1.5, 16, 0x3a4256, { mat: "std:panel", tile: 4 });
      glow(w, nx, 22.05, nz - s * 8, 18, 0.1, 0.3, c); glow(w, nx - k * 9, 22.05, nz, 0.3, 0.1, 16, c);
      w.box(nx, 22, nz - s * 8, 18, 2.4, 0.7, STEEL, { mat: "std:panel", tile: 3 }); w.box(nx + k * 9, 22, nz, 0.7, 2.4, 16, STEEL, { mat: "std:panel", tile: 3 });
      pool(w, nx, 0, nz, 12, c, 0.18);
    }
    // 전진 패드
    for (const k of [-1, 1]) { pad(w, k * 68, 0.02, 68 * s, 7, c); pool(w, k * 68, 0, 68 * s, 12, c, 0.2); }
  });

  // ── 가운데 바위산 + 터널 ──
  rock(-13.5, 0, 0, 9, 8, 30, ROCK2); rock(13.5, 0, 0, 9, 8, 30, ROCK2); rock(0, 8, 0, 36, 14, 30, ROCK);
  rock(0, 22, 0, 26, 8, 20, ROCKL); rock(0, 30, 0, 14, 5, 10, ROCK);
  stripe(w, 0, 0.05, 0, 3, 30, 0xffd27a, { col: false });
  for (const z of [-15.3, 15.3]) for (const k of [-1, 1]) { glow(w, k * 8.9, 0.2, z, 0.3, 7, 0.3, 0xffd27a); }
  glow(w, 0, 8.0, -15.3, 18, 0.3, 0.3, 0xffd27a); glow(w, 0, 8.0, 15.3, 18, 0.3, 0.3, 0xffd27a);
  w.gap("바위산 터널", 0, 4, 0, 0, 16, 7, 500);

  // ── 기둥 숲 (좌우·앞뒤 대칭) ──
  for (const [px, pz, r, h] of [[30, 50, 3, 18], [44, 28, 2.6, 28], [22, 70, 2.4, 14], [58, 60, 3.4, 22], [34, 12, 2.2, 12], [26, 34, 2, 20]]) {
    for (const k of [-1, 1]) sym((s) => rpil(k * px * s, 0, pz * s, r, h, h > 20 ? ROCKL : ROCK));
  }

  // ── 양옆 협곡: 낮고 빠른 우회로, 한가운데에 아치 다리 ──
  for (const k of [-1, 1]) {
    rock(k * 61, 0, 0, 10, 18, 70, ROCK2); rock(k * 89, 0, 0, 10, 26, 70, ROCK2);
    rock(k * 75, 15, 0, 16, 3, 12, ROCKL);
    stripe(w, k * 75, 0.05, 0, 3, 70, 0xffd27a, { col: false });
    w.gap("협곡 아치", k * 75, 7, 0, 90, 14, 14, 420);
  }

  // ── 떠 있는 판(가운데 높이 층) ──
  for (const k of [-1, 1]) { w.box(k * 40, 15, 0, 18, 1.5, 10, 0x3a4256, { mat: "std:panel", tile: 4 }); glow(w, k * 40, 16.55, 0, 18.1, 0.1, 0.3, 0xffd27a); glow(w, k * 40, 15, -5.1, 18.1, 0.2, 0.3, 0xffd27a); }

  // ── 먼 바위 장식 (충돌 없음) ──
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2, d = S + 26 + (i % 3) * 18, x = Math.cos(a) * d, z = Math.sin(a) * d;
    w.cyl(x, 0, z, 7 + (i % 4) * 2, 14 + (i % 5) * 7, i % 2 ? ROCK : ROCK2, { rt: 3, mat: "std:rock", tile: 8, col: false });
  }
}

export default {
  id: "ctf_ridge", real: "desert", arena: ARENA,
  name: "쌍둥이 능선", desc: "붉은 사암 협곡. 남북 고원의 두 진영 사이로 바위산 터널과 양옆 협곡이 뚫려 있다",
  size: S, ceiling: 95, seed: 4411,
  env: {
    sky: { top: 0x3a66b0, horizon: 0xffd2a0, bottom: 0xc79a78 }, sunDir: [0.62, 0.5, -0.55], sunColor: 0xffc890, sun: 3.4,
    hemi: 0.55, hemiSky: 0xbcd0ff, hemiGround: 0x8a5a3a, cloud: 0.4, cloudLit: 0xfff0dc, cloudDark: 0xb08a90,
    fog: { color: 0xeccaa2, near: 260, far: 1500 }, exposure: 1.0,
  },
  spawn: { pos: [0, 17, -126], yaw: 180 },
  thumb: { pos: [150, 90, -200], look: [0, 6, 0] },
  build,
  tracks: [], tracking: [],
  combat: { blue: [0, -ZB], red: [0, ZB], startOffset: 20, depots: [] },
};
