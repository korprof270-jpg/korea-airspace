// 드론 태그 전용 맵: 옥상 구역 — 해질녘 도심. 세 옥상(남북 일렬)이 점령 링 자리, 사이사이 건물 골목 (점대칭)
//  · 링 자리 A·B·C = 큰 옥상 위 높이 9 m 공중. 가운데 링은 양옆 옥상(±52)으로 옮겨 갈 수 있다
//  · 건물 블록이 엄폐·매복을 만들고, 골목(폭 14 m)과 옥상 위·고가 통로(높이 20)가 세 겹 길을 이룬다
//  · 양 끝(±112) 대로가 팀 출격 구역
import { arenaTerrain, sym, glow, stripe, pad, cap, pool, BLUE, RED, TEAMC } from "./arenakit.js";

export const S = 130;
const CONC = 0x8a8f9a, DK = 0x3a3f4c;
const FAC = [0x9aa3b2, 0xb2a490, 0x8a9aa8, 0xa89a9a, 0x94a498];

const zone = (x, h, z) => [x, h + 9, z];
export const ARENA = {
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

export default {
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
