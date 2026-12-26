// 깃발뺏기 · 드론 태그 전용 경기장 넷 (한 파일로 묶었다)
import { BLUE, RED, TEAMC, arenaTerrain, cap, glow, pad, pool, stripe, sym } from "./arenakit.js";

export const ctfRidge = (() => {
// 깃발뺏기 전용 맵: 쌍둥이 능선 — 붉은 사암 협곡 위의 두 진영 (점대칭)
//  · 남북 끝에 진영 고원(높이 10 m): 가운데 깃발 받침, 뒤는 절벽, 앞쪽은 탁 트임. 양옆 높은 곳에 가드 둥지(포탑 자리)
//  · 가운데: 큰 바위산 + 그 속을 곧장 뚫는 터널(스카우트 지름길 · 매복 길목), 양옆 협곡(낮고 빠른 우회로, 가운데에 아치 다리)
//  · 세 겹 높이: 땅(0) · 떠 있는 판(15) · 바위산 꼭대기·기둥 끝(25~30). 기둥 숲이 매복과 이탈 길을 만든다
//  · 진영 둘레 출격 자리 3 + 앞쪽 전진 패드 2 (살아날 때 지금 싸움이 있는 쪽에 가까운 곳)

const S = 150, ZB = 118, TOP = 10;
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
const ARENA = { kind: "ctf", bases: [lay(0), lay(1)], mid: [0, 12, 0], lane: [[0, 4, 0], [-75, 5, 0], [75, 5, 0]], pick: [[-40, 18.5, 0, "repair"], [40, 18.5, 0, "repair"], [0, 3, 0, "shield"], [-75, 4, 0, "missiles"], [75, 4, 0, "missiles"]] };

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

return {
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
})();

export const ctfYard = (() => {
// 깃발뺏기 전용 맵: 항만 물류 기지 — 해질녘 부두. 컨테이너 골목과 크레인 사이를 누비는 점대칭 경기장
//  · 남북 끝에 하역장(지붕 덮인 창고, 앞·옆이 트임): 깃발은 지붕 밑. 지붕 위는 가드 둥지(포탑 자리)
//  · 가운데: 위가 뚫린 '세관 통로'(컨테이너 벽 두 줄 사이를 곧장 지나는 지름길) + 그 위를 가로지르는 대형 크레인(높은 매복 자리)
//  · 컨테이너 더미 골목들이 좌우 우회로를 만든다. 높이 층: 땅 · 컨테이너 위(8) · 지붕·고가(14) · 크레인 보(26)

const S = 150, ZB = 116;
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
const ARENA = { kind: "ctf", bases: [lay(0), lay(1)], mid: [0, 12, 0], lane: [[0, 4, 0], [-54, 4, 0], [54, 4, 0]], pick: [[-36, 16, 0, "repair"], [36, 16, 0, "repair"], [0, 3, 0, "shield"], [-54, 4, 0, "missiles"], [54, 4, 0, "missiles"]] };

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
  // ── 대형 크레인: 통로 위(z=0), 다리 4 + 보 ──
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

return {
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
})();

export const tagNexus = (() => {
// 드론 태그 전용 맵: 넥서스 — 밤하늘 아래 네온 경기장. 세 개의 점령 링(남북 일렬)과 그 둘레를 지키는 기둥·떠 있는 판 (점대칭)
//  · 링 자리 A(청 쪽) · B(가운데) · C(홍 쪽): 둥근 대 위 높이 18 m. 링 둘레 네 기둥 + 기둥 사이 낮은 판 = 엄폐와 매복
//  · 가운데 링은 옆 두 자리(±52)로 옮겨 갈 수 있다 (대는 셋 모두 서 있고, 지금 쓰는 곳만 불이 켜진다)
//  · 양 끝(±112)에 팀 출격 패드 5개씩. 구석마다 낮은 아치·떠 있는 판이 있어 막다른 곳이 없다

const S = 130;
const PANEL = 0x262c46, EDGE = 0x3a4268, CY = 0x3ff0ff, MG = 0xff4ad6, YE = 0xffe14a;

const zone = (x, z) => [x, 18, z];
const ARENA = {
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

return {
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
})();

export const tagRoofs = (() => {
// 드론 태그 전용 맵: 옥상 구역 — 해질녘 도심. 세 옥상(남북 일렬)이 점령 링 자리, 사이사이 건물 골목 (점대칭)
//  · 링 자리 A·B·C = 큰 옥상 위 높이 9 m 공중. 가운데 링은 양옆 옥상(±52)으로 옮겨 갈 수 있다
//  · 건물 블록이 엄폐·매복을 만들고, 골목(폭 14 m)과 옥상 위·고가 통로(높이 20)가 세 겹 길을 이룬다
//  · 양 끝(±112) 대로가 팀 출격 구역

const S = 130;
const CONC = 0x8a8f9a, DK = 0x3a3f4c;
const FAC = [0x9aa3b2, 0xb2a490, 0x8a9aa8, 0xa89a9a, 0x94a498];

const zone = (x, h, z) => [x, h + 9, z];
const ARENA = {
  kind: "tag",
  zones: [{ p: zone(0, 24, -72) }, { p: zone(0, 34, 0), alt: [zone(-56, 28, 0), zone(56, 28, 0)] }, { p: zone(0, 24, 72) }],
  spawns: [0, 1].map((t) => [-24, -12, 0, 12, 24].map((x) => [x * (t ? -1 : 1), 8, (t ? 1 : -1) * 112])),
  half: [0, 1],
};

function build(w) {
  arenaTerrain(w, S, { c0: 0x5a5e66, c1: 0x6a6a60, flat: "asphalt", flatTint: "0.85, 0.88, 1.0", rockTint: "0.8, 0.8, 0.86", hill: 0.8 });
  const bld = (x, z, sx, sz, h, i = 0, o = {}) => { w.box(x, 0, z, sx, h, sz, FAC[Math.abs(Math.round(x + z * 3 + i)) % FAC.length], { mat: "std:facade", tile: 22, ao: false }); w.box(x, h, z, sx + 0.6, 0.8, sz + 0.6, DK, { col: true }); if (o.ring) glow(w, x, h + 0.82, z, sx + 0.7, 0.12, sz + 0.7, o.ring); };
  // 대로·교차로 표시
  stripe(w, 0, 0.05, 0, 0.5, 224, 0xf2c94a, { col: false }); stripe(w, 0, 0.05, 0, 224, 0.5, 0xf2c94a, { col: false });
  for (const k of [-1, 1]) stripe(w, k * 50, 0.05, 0, 0.4, 224, 0xcfd3da, { col: false });
  // 링 옥상 건물 (A·B·C + 가운데 옆 둘)
  for (const [x, z, h, c] of [[0, -72, 24, BLUE], [0, 0, 34, 0xffd24a], [0, 72, 24, RED], [-56, 0, 28, 0xffd24a], [56, 0, 28, 0xffd24a]]) {
    bld(x, z, 38, 38, h, 1, { ring: c });
    pad(w, x, h + 0.82, z, 13.5, c, { dark: 0x2a2e38 });
    for (const dx of [-15, 15]) for (const dz of [-15, 15]) { w.box(x + dx, h + 0.8, z + dz, 1.6, 4.4, 1.6, DK); cap(w, x + dx, h + 5.3, z + dz, c, 1.2); }   // 옥상 모서리 기둥 (엄폐)
    pool(w, x, h, z, 28, c, 0.16);
  }
  // 건물 블록 (대칭): [x, z, 가로, 세로, 높이]
  const B = [[-30, -40, 22, 22, 18], [-86, -66, 26, 24, 22], [-88, -22, 24, 20, 14], [-30, -100, 20, 18, 14], [-86, 24, 22, 22, 26], [-34, 36, 20, 24, 12], [-96, 74, 22, 22, 16], [-40, 84, 20, 18, 20]];
  for (const k of [-1, 1]) sym((s) => B.forEach(([x, z, sx, sz, h], i) => bld(k * x * s, z * s, sx, sz, h, i)));
  // 고가 통로(높이 20): 양옆 블록 사이를 잇는 판
  for (const k of [-1, 1]) sym((s) => {
    w.box(k * 58 * s, 19, -34 * s, 6, 1.2, 40, 0x4a505e, { mat: "std:concrete", tile: 4 }); glow(w, k * 58 * s, 20.25, -34 * s, 6.1, 0.1, 40.1, 0xffd9a0);
    for (const z of [-50, -34, -18]) w.box(k * 58 * s, 0, z * s, 1.2, 19, 1.2, DK);
    w.gap("고가 통로", k * 58 * s, 10, -34 * s, 0, 5, 16, 400);
  });
  // 출격 대로 패드 + 낮은 방벽
  sym((s) => {
    const c = TEAMC[s < 0 ? 0 : 1];
    for (const x of [-24, -12, 0, 12, 24]) pad(w, x, 0.05, 112 * s, 5, c, { dark: 0x2a2e38 });
    w.box(0, 0, 124 * s, 70, 5, 2, DK); glow(w, 0, 5, 124 * s, 70, 0.3, 0.3, c);
    for (const k of [-1, 1]) { w.cyl(k * 48 * s, 0, 100 * s, 1.1, 20, DK, { mat: "std:metal" }); cap(w, k * 48 * s, 20.1, 100 * s, c, 1.8); }
  });
  // 가로등
  for (let z = -100; z <= 100; z += 50) for (const k of [-1, 1]) { w.cyl(k * 11, 0, z, 0.3, 9, DK, { mat: "std:metal" }); glow(w, k * 11, 9, z, 2, 0.3, 0.8, 0xffe2a8); pool(w, k * 11, 0, z, 14, 0xffd9a0, 0.22); }
  // 먼 스카이라인 (충돌 없음)
  for (let i = 0; i < 40; i++) { const a = (i / 40) * Math.PI * 2, d = S + 70 + (i * 41 % 60), h = 40 + (i * 67 % 80); w.box(Math.cos(a) * d, 0, Math.sin(a) * d, 22 + (i % 3) * 6, h, 22, FAC[i % 5], { mat: "std:facade", tile: 22, col: false }); }
}

return {
  id: "tag_roofs", real: "urban", arena: ARENA,
  name: "옥상 구역", desc: "해질녘 도심. 세 큰 옥상 위가 점령 링 자리, 건물 골목과 고가 통로가 세 겹 길을 이루는 대칭 전장",
  size: S, ceiling: 100, seed: 7744,
  env: {
    sky: { top: 0x34508a, horizon: 0xffa878, bottom: 0x8a6a78 }, sunDir: [0.7, 0.28, -0.45], sunColor: 0xffb070, sun: 2.8,
    hemi: 0.5, hemiSky: 0xb0c0ec, hemiGround: 0x5a5060, cloud: 0.5, cloudLit: 0xffc8a0, cloudDark: 0x7a6488,
    fog: { color: 0xd89a88, near: 240, far: 1300 }, exposure: 1.0, glow: 1.9, windowGlow: 1.0,
  },
  spawn: { pos: [0, 8, -112], yaw: 180 },
  thumb: { pos: [-150, 110, -170], look: [0, 18, 0] },
  build,
  tracks: [], tracking: [],
  combat: { blue: [0, -112], red: [0, 112], startOffset: 20, depots: [] },
};
})();
