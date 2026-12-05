// 지역 맵 city_r3: 네온 시티 구시가지 경계 — 밤의 폐허 (돌파 작전 8~12단계 묶음)
//  적이 쥔 도심(기본맵 네온 시티)의 남서쪽 옛 동네. 반쯤 무너진 벽돌집·한옥, 불탄 야시장, 다리가 끊긴 운하, 적 감시 초소가 된 성당 종탑,
//  적 저지선이 된 옛 성벽과 성문, 드론 격납고로 바뀐 경기장. 비에 젖은 아스팔트에 꺼지지 않은 네온 잔해(빛은 모두 고정 — 깜빡임 없음)
//  · 아군은 남서(출발 기지 -250,250), 적 도심은 북동. 성벽(x - z = 300) 너머 북동 모서리는 돌파 작전 요새 자리라 비워 둔다
//  · 구역 10곳(strikezones.js city_r3) · 주 비행로 13줄(유도등, strikelanes.js city_r3) · 구역 중심 둘레 30m 는 전투 공간
//  · 랜드마크: city-r3-places.js, 배치 좌표·빌더: city-r3-kit.js
import * as THREE from "../../../vendor/three.module.min.js";
import { MAG, CYA, YEL, GRN, ORG, VIO, RED, Signs } from "../city-kit.js";
import { lane } from "../lanes.js";
import { pal, seedHelpers, smokeColumns, searchlights, Weather } from "../stagevar-kit.js";
import { groundH, zr, WATER_Y, LANES, Space, BLUE, RED_C, Z, wallDist, ruin, war, streetLamp, glow, dim, pick, WARM, BRICK, PLAST, SOOT } from "./city-r3-kit.js";
import { base, terminal, market, stadium, riverbanks, railBridge, stoneBridge, roadStubs, hanokVillage, cathedral, mill, fortWall, townHall, backdrop, BREACH_T } from "./city-r3-places.js";

// 네온 간판 도안 (한글 글꼴이 없으면 영문)
const S = (id, text, icn, fg, frame, kind) => ({ id, text, icon: icn, fg, frame, kind });
const SIGNS = [
  S("term", ["시외버스 터미널", "BUS TERMINAL"], "arrow", 0xffffff, CYA), S("market", ["야시장", "NIGHT MKT"], "bowl", YEL, RED), S("noodle", ["국수", "NOODLE"], "bowl", 0xffd9a0, ORG),
  S("pharm", ["약국", "PHARMACY"], "cross", GRN, GRN), S("tea", ["다방", "TEA ROOM"], "cup", 0xffd9a0, RED), S("pawn", ["전당포", "PAWN"], "star", YEL, VIO),
  S("inn", ["여관", "INN"], "moon", 0xffe9b0, VIO), S("cinema", ["극장", "CINEMA"], "star", MAG, CYA), S("stad", ["종합경기장", "STADIUM"], "star", 0xffffff, GRN),
  S("textile", ["방직 공장", "TEXTILE MILL"], "bolt", ORG, YEL), S("hall", ["시청", "CITY HALL"], "flag", 0xffffff, CYA), S("warn", ["통제구역", "RESTRICTED"], "warn", 0xff5a4a, 0xff3a3a),
  S("sing", ["노래방", "KARAOKE"], "note", MAG, VIO),
  S("t0", ["분식", "SNACK"], "bowl", YEL, ORG, "tall"), S("t1", ["만화방", "COMIC"], "star", ORG, YEL, "tall"), S("t2", ["PC방", "PC"], "bolt", CYA, VIO, "tall"),
  S("t3", ["당구", "POOL"], "bolt", GRN, GRN, "tall"), S("t4", ["여관", "INN"], "moon", 0xffe9b0, MAG, "tall"),
];
const WIDE = ["noodle", "pharm", "tea", "pawn", "inn", "cinema", "sing", "warn"], TALL = ["t0", "t1", "t2", "t3", "t4"];

// 바닥 색(정점 색): 젖은 아스팔트 얼룩, 강바닥은 어둡게
const _c = new THREE.Color(), _d = new THREE.Color();
function groundColor(x, y, z) {
  if (y < -2.5) return 0x22262a;
  const n = Math.sin(x * 0.031 + 1.7) * Math.sin(z * 0.027 + 0.3) + 0.5 * Math.sin(x * 0.083 - z * 0.061);
  return _c.set(0x3a3c44).lerp(_d.set(0x2c2a2e), Math.max(0, Math.min(1, 0.5 + n * 0.4))).getHex();
}

// ── 채움: 비행로·구역·랜드마크를 피해 반쯤 무너진 옛 건물로 빈자리를 메운다 (높이를 섞어 멀리서도 윤곽이 다양하게) ──
function fill(w, K, space) {
  const r = w.rand;
  let n = 0;
  for (let gx = -284; gx <= 284; gx += 23) for (let gz = -284; gz <= 284; gz += 23) {
    const x = gx + (r() - 0.5) * 8, z = gz + (r() - 0.5) * 8, ry = (r() < 0.5 ? 0 : 90) + (r() - 0.5) * 16;
    let wd = 12 + r() * 13, dp = 10 + r() * 10, rad = Math.hypot(wd, dp) / 2, k = 0;
    while (!space.free(x, z, rad, { gap: 2 }) && k < 2) { wd *= 0.66; dp *= 0.68; rad = Math.hypot(wd, dp) / 2; k++; }
    if (!space.free(x, z, rad, { gap: 2 })) continue;
    const tall = r() < 0.12, h = tall ? 32 + r() * 24 : 6 + r() * r() * 26;
    ruin(w, x, z, wd, dp, h, ry, { K, sign: r() < 0.3 ? pick(w, WIDE) : null, tallSign: r() < 0.2 ? pick(w, TALL) : null, lit: wallDist(x, z) < 90 ? 0.3 : 0.1 });
    space.take(x, z, rad); n++;
  }
  return n;
}
// 맵 가장자리 바깥 띠(306~430): 단순한 폐허 덩어리. 돌파 작전 반경 안이라 충돌 있음. 북동 요새 쪽 부채꼴은 비운다
function outerRing(w, space) {
  const r = w.rand;
  for (let gx = -430; gx <= 430; gx += 32) for (let gz = -430; gz <= 430; gz += 32) {
    if (Math.max(Math.abs(gx), Math.abs(gz)) < 306) continue;
    const x = gx + (r() - 0.5) * 8, z = gz + (r() - 0.5) * 8, wd = 14 + r() * 14, dp = 12 + r() * 12, rad = Math.hypot(wd, dp) / 2;
    if (Math.max(Math.abs(x), Math.abs(z)) - rad < 300 || !space.free(x, z, rad, { out: true })) continue;
    const h = 8 + r() * r() * 40, brick = r() < 0.5, ry = (r() - 0.5) * 20;
    w.box(x, -0.3, z, wd, h, dp, brick ? pick(w, BRICK) : pick(w, PLAST), { ry, mat: brick ? "std:brick" : "std:facade", tile: brick ? 4 : 24, ao: false });
    if (r() < 0.6) w.box(x + (r() - 0.5) * wd * 0.4, h - 0.3, z, wd * 0.4, 2 + r() * 5, dp * 0.7, SOOT, { ry, col: false });
    if (r() < 0.15) glow(w, x, 3 + r() * (h - 6), z + dp / 2 + 0.1, 1.4, 1.2, 0.08, dim(WARM, 0.5), { ry });
    space.take(x, z, rad);
  }
}

function build(w) {
  const K = Object.assign(pal(), { signs: new Signs(w, SIGNS) }), cx = { smoke: [], beams: [] }, space = new Space();
  seedHelpers(0x3c17a3);
  // 바닥: 높이장(운하만 낮음) + 그 바깥은 평평한 판
  w.terrain(groundH, groundColor, { flat: "wetasphalt", rockTint: "0.8, 0.78, 0.76" });
  const E = w.size + 260, F = 1100;
  for (const b of [[-F, F, -F, -E], [-F, F, E, F], [-F, -E, -E, E], [E, F, -E, E]]) w.ground(0x34363c, "wetasphalt", 9, { vary: 0.08, bounds: b });
  w.water(WATER_Y, 0x13303e);
  riverbanks(w, K);
  // 랜드마크
  base(w, K);
  terminal(w, K, cx); market(w, K, cx); stadium(w, K, cx);
  railBridge(w, K, cx); stoneBridge(w, K); roadStubs(w, K);
  hanokVillage(w, K, cx, space); cathedral(w, K, cx); mill(w, K, cx); townHall(w, K, cx);
  const { wp } = fortWall(w, K, cx);
  for (const [x, z, rr] of [[-243, 139, 27], [-243, 154, 26], [-167.5, 242, 30], [-88, 138, 18], [-24, 138, 18], [-85, 230, 22], [-55, 230, 22], [-25, 230, 22],
    [180, 175, 70], [-195, -10, 16], [-195, 85, 18], [40, 105, 9], [40, 44, 10], [40, 96, 10], [-110, -128, 14], [-110, -166, 34], [-110, -197, 12],
    [158, -36, 42], [144, -90, 22], [154, -110, 20], [60, -80, 8], [-60, -270, 44]]) space.take(x, z, rr);
  // 성벽 안쪽 방어선: 대전차 장애물·철조망·바리케이드 (성문 앞·무너진 틈·비행로·구역은 비움)
  for (let t = -200, i = 0; t <= 200; t += 24, i++) {
    if (Math.abs(t) < 34 || Math.abs(t - BREACH_T) < 26) continue;
    const [x, z] = wp(t, 21);
    if (!space.free(x, z, 9, { wall: 3, gap: 1 })) continue;
    war(w, ["hedgehogs", "barbed", "barricade"][i % 3], x, z, { len: 14, ang: -45 }, K, cx); space.take(x, z, 9);
  }
  for (const s of [-1, 1]) { const [x, z] = wp(s * 30, 14); war(w, "bunker", x, z, { ang: -45 }, K); space.take(x, z, 6); }
  // 채움 건물 + 바깥 띠 + 먼 원경
  fill(w, K, space);
  outerRing(w, space);
  backdrop(w);
  // 전황 소품: 폭탄 구덩이(바닥 자국) · 바리케이드 · 불탄 차 · 불 · 잔해
  const r = w.rand, R = 280;
  const flatOK = (x, z, rr) => Math.abs(z - zr(x)) > 24 + rr && wallDist(x, z) > 12 + rr && !Object.values(Z).some(([zx, zz]) => Math.hypot(x - zx, z - zz) < 30 + rr) && !space.occ.some(([ox, oz, or]) => Math.hypot(x - ox, z - oz) < or + rr);
  for (let i = 0, k = 0; i < 60 && k < 22; i++) { const x = (r() - 0.5) * 2 * R, z = (r() - 0.5) * 2 * R, rr = 4 + r() * 4; if (!flatOK(x, z, rr)) continue; war(w, "crater", x, z, { r: rr }, K); k++; }
  const put = (k, n, rr, o, tries = 80) => { for (let i = 0, c = 0; i < tries && c < n; i++) { const x = (r() - 0.5) * 2 * R, z = (r() - 0.5) * 2 * R; if (!space.free(x, z, rr, { gap: 1, zone: 0 })) continue; war(w, k, x, z, typeof o === "function" ? o() : o, K, cx); space.take(x, z, rr); c++; } };
  put("barricade", 12, 7.5, () => ({ len: 10 + r() * 8, ang: r() * 180 }));
  put("wreck", 12, 5, () => ({ ang: r() * 360, fire: r() < 0.25 }));
  put("rubble", 14, 7, () => ({ r: 6, n: 9, big: 2.6 }));
  put("fire", 5, 4, () => ({ s: 0.8 + r() * 0.5, h: 50 }));
  put("hedgehogs", 5, 9, () => ({ len: 12, ang: r() * 180 }));
  // 비행로 가장자리 가로등(빛은 고정, 몇 개는 꺼진 채 기울어짐)
  for (const l of LANES) for (let i = 0; i < l.pts.length - 1; i++) {
    const [ax, az] = l.pts[i], [bx, bz] = l.pts[i + 1], L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L;
    for (let d = 20; d < L - 10; d += 46) for (const s of [-1, 1]) {
      const x = ax + ux * d + uz * 15 * s, z = az + uz * d - ux * 15 * s;
      if (Math.abs(z - zr(x)) < 23 || space.occ.some(([ox, oz, or]) => Math.hypot(x - ox, z - oz) < or)) continue;
      streetLamp(w, x, z, Math.atan2(-uz * s, -ux * s) * 57.3 + 90, r() < 0.65);
    }
  }
  // 대로 가운데 흐린 차선
  for (const l of LANES) if (!l.river) for (let i = 0; i < l.pts.length - 1; i++) {
    const [ax, az] = l.pts[i], [bx, bz] = l.pts[i + 1], L = Math.hypot(bx - ax, bz - az), ry = Math.atan2(bx - ax, bz - az) * 57.2958;
    for (let d = 8; d < L - 4; d += 9) { const x = ax + ((bx - ax) * d) / L, z = az + ((bz - az) * d) / L; if (Math.abs(z - zr(x)) < 21) continue; w.box(x, w.h(x, z) + 0.02, z, 0.25, 0.04, 3, 0x7a7048, { ry, col: false, ao: false }); }
  }
  // 주 비행로 유도등
  for (const l of LANES) lane(w, l.pts, { color: l.color, minY: WATER_Y + 0.25 });
  // 북동 너머 적 도심의 큰 연기(느리게)
  cx.smoke.push({ x: 430, y: 2, z: -390, h: 130, r: 13, dark: 1 }, { x: 370, y: 2, z: -470, h: 120, r: 12, dark: 1 }, { x: 250, y: 2, z: -330, h: 90, r: 9, dark: 1 });
  smokeColumns(w, cx.smoke);
  searchlights(w, cx.beams);
  K.signs.finish(0);            // 간판 밝기 고정(깜빡임 없음)
  // 프리스타일 등 일반 모드에서만 가는 비 (돌파 작전은 단계별 변형이 날씨를 정한다)
  if (w.def === DEF) new Weather(w, { kind: "rain", density: 0.6, dir: 60 });
}

const DEF = {
  id: "city_r3",
  real: "urban",   // 반실사 그래픽('높음' 품질만 · realfx.js BIOME · maps/real-kit.js) — 보통·낮음은 예전 그대로
  name: "구시가지 경계",
  desc: "적이 쥔 도심 남서쪽의 옛 동네. 끊긴 운하 다리, 적 감시탑이 된 성당 종탑, 저지선이 된 옛 성벽, 드론 격납고가 된 경기장 사이를 밤에 뚫는다",
  region: { base: "city", ops: [8, 12] },   // 돌파 작전 8~12단계 지역 맵 (맵 목록에는 넣지 않는다)
  size: 300,
  ceiling: 170,
  seed: 83,
  env: {
    night: true, stars: false, sky: { top: 0x05060e, horizon: 0x3a1c2a, bottom: 0x0a0910 }, sunDir: [-0.42, 0.66, 0.46], sunColor: 0x9aaee8, sun: 0.95,
    hemi: 1.15, hemiSky: 0x5e68b0, hemiGround: 0x3a2c34, fog: { color: 0x1c1626, near: 250, far: 950 }, glow: 1.8, windowGlow: 0.9, horizonGlow: 0x5a1c18,
    cloud: 0.45, cloudLit: 0x5a3c4c, cloudDark: 0x161220,
  },
  spawn: { pos: [BLUE[0], 0.4, BLUE[1]], yaw: -45 },
  build,
  tracks: [],
  tracking: [],
  combat: { blue: BLUE.slice(), red: RED_C.slice(), depots: [[-205, 162], [-55, 150], [95, -2], [-60, -192]] },
};

export default DEF;
export { LANES };
