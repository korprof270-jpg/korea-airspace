// 수성과 지구 — 점령전 지도의 땅과 지역 맵 (짓는 틀은 mars.js landKit, 소품은 planetkit.js)
//  · 수성: 얽은 평원 · 긴 절벽 · 쇳물 광산 · 태양 발전소 · 고리 분지 요새. 공기가 없어 하늘이 검고 그늘이 짙다
//  · 지구: 서쪽 섬 · 항구 도시 · 남쪽 해안 포대 · 얼음 바다 조선소 · 사막 정유소 · 산맥 요새. 바다 높이는 0
import { fbm, sm } from "./canyon-terrain.js";
import { boulder, beam, flora } from "./canyon-kit.js";
import { trussBridge, fuelTank, gasSphere, mast, hedgehog } from "./outpost-kit.js";
import { landKit, spire, berm, bunker, crates, light } from "./mars.js";
import { P, tent, sandbags, lattice, rails, wreck, wire, DEG } from "./region/rkit.js";
import { PI, EN, IRON, STEEL, RUST, frame, polar, hall, stack, columns, rack, crane, boxes, house, lighthouse, gun, pump, palm, warship, moor, flow, pool, rampart, smoke, dome, dish, glow } from "./planetkit.js";

const hyp = Math.hypot, cl = (v, a, b) => (v < a ? a : v > b ? b : v), lerp = (a, b, k) => a + (b - a) * k;
const N = (X, Z, f, o = 0, n = 4) => fbm(X * f + 11 + o, Z * f + 7 + o, n) - 0.5, blob = (X, Z, c, r0, r1) => 1 - sm(r0, r1, hyp(X - c[0], Z - c[1]));
const crat = (X, Z, cx, cz, r, d) => { const q = hyp(X - cx, Z - cz) / r; return q >= 1.7 ? 0 : q < 1 ? -d + d * 1.45 * q * q * q : d * 0.45 * (1 - sm(1, 1.7, q)); };
const mix = (a, b, k) => { let o = 0; for (const s of [16, 8, 0]) o |= Math.round(lerp((a >> s) & 255, (b >> s) & 255, cl(k, 0, 1))) << s; return o; };
const ramp = (R, k) => { k = cl(k, 0, 0.9999) * (R.length - 1); const i = k | 0; return mix(R[i], R[i + 1], k - i); }, mul = (c, k) => { let o = 0; for (const s of [16, 8, 0]) o |= Math.min(255, Math.round(((c >> s) & 255) * k)) << s; return o; };
// 이름이 붙은 진지 하나: [x, z, 이름, 시설, 포탑 자리들, 부대, 높은 자리]
const pt = ([x, z, nm, site, tur, u, hi]) => ({ x, z, nm, site, tur, u: u.split(" "), hi });
const mech = (nm, def, hp = 1.4, scale = 1.8) => ({ unit: "mech", hp, scale, type: "ground", def, nm }), crawl = (nm, def, hp = 5.2, scale = 1.9) => ({ unit: "heavytank", hp, scale, type: "ground", def, nm }), ship = (nm, def, unit = "destroyer", hp = 2.2) => ({ unit, hp, type: "ship", def, nm }), fly = (nm, def, hp = 5) => ({ bot: "gunship", hp, type: "air", def, nm });
const lord = (nm) => ({ unit: "titan", hp: 1.05, scale: 4.6, type: "ground", def: "lord_g", nm });

// ═════════════ 수성 ═════════════
const MA = [[-1050, 640], [-560, -180], [80, 1030], [980, 520], [520, -520]];
const MC = [[-300, 420, 190, 44], [560, 1150, 130, 34], [-1350, -760, 230, 52], [1330, -180, 170, 40], [-520, 1420, 140, 30], [1250, 1250, 210, 48], [1250, -1150, 200, 46], [-1420, 340, 110, 26], [860, 960, 110, 26], [-40, -1300, 160, 38], [-820, 1130, 150, 36], [-880, -1180, 150, 36], [420, 260, 90, 20], [1480, 480, 110, 24], [-60, 620, 80, 18]];
const MP = [[-46, -34, 46, 13], [64, 128, 42, 12], [22, -122, 48, 14], [186, 34, 46, 13], [-186, 40, 38, 11], [150, -206, 46, 13], [-150, -140, 62, 18], [-14, 72, 24, 7], [108, -44, 24, 7], [236, 176, 52, 15], [-236, -60, 30, 9], [-60, 210, 44, 12], [-90, -240, 50, 14]];
const scarp = (X, Z) => X + 0.5 * Z + 130 * Math.sin(Z * 0.004) + 734;
const PITQ = (x, z) => hyp((x - 34) / 1.42, z + 6) + 14 * N(x, z, 0.012, 60, 3);
export function mercH(X, Z) {
  let y = N(X, Z, 0.0022) * 64 + N(X, Z, 0.012, 3, 3) * 11; for (const c of MC) y += crat(X, Z, ...c);
  { const x = X - MA[0][0], z = Z - MA[0][1], q = hyp(x, z); if (q < 480) { const m = 1 - sm(300, 480, q); y = lerp(y, y * 0.35 + 2, m); for (const c of MP) y += crat(x, z, ...c) * m; } }
  { const e = scarp(X, Z); y += 84 * sm(-20, 22, e + 14 * N(X, Z, 0.018, 21, 3)) * (1 - sm(260, 900, e)) * sm(980, 660, Math.abs(Z + 300)); }
  { const x = X - MA[2][0], z = Z - MA[2][1], q = PITQ(x, z); if (q < 330) { const t = cl((q - 92) / 96, 0, 1) * 2, s = (Math.floor(t) + sm(0.5, 1, t % 1)) / 2; y = q < 188 ? -46 + 50 * s : lerp(4, y, sm(188, 330, q)); } }
  { const m = blob(X, Z, MA[3], 280, 520); y = lerp(y, y * 0.16 - 1, m); }
  { const dx = X - MA[4][0], dz = Z - MA[4][1], q = hyp(dx, dz), a = Math.atan2(dz, dx); if (q < 760) { let da = Math.abs(a - 2.4); if (da > PI) da = 2 * PI - da; const gap = sm(0.4, 0.2, da), t = 0.8 + 0.2 * Math.sin(a * 11) + 0.5 * Math.abs(N(X, Z, 0.02, 5, 3)); y = lerp(-20 + 2 * N(X, Z, 0.02, 1, 2), y, sm(470, 620, q)); y += (46 * Math.exp(-(((q - 226) / 24) ** 2)) + 104 * Math.exp(-(((q - 430) / 58) ** 2))) * t * (1 - gap * 0.97); } }
  const ed = Math.max(Math.abs(X), Math.abs(Z)); return ed > 1650 ? lerp(y, 4, sm(1650, 2300, ed)) : y;
}
const MR = [0x34343a, 0x504f54, 0x6e6c70, 0x908c8c, 0xb6b0aa];
const mercCol = (X, y, Z, sl) => { const n = fbm(X * 0.02 + 5, Z * 0.02 + 3, 3); let c = mul(ramp(MR, (y + 60) / 190), 0.78 + 0.42 * n); const v = N(X, Z, 0.006, 44, 3); c = mix(c, 0xc4c0b8, sm(0.12, 0.26, v) * 0.5); if (sl > 0.14) c = mix(c, 0x4a4440, sm(0.14, 0.45, sl) * 0.7); return c; };
const MROCK = [0x6e655c, 0x857a6e, 0x59524b, 0x9a8e80];
const MD = { real: "space", grade: true, road: 0x38332e, rc: 0x38332e, rtint: "0.98, 0.96, 0.94", tint: "1.0, 0.98, 0.95", rocks: MROCK, env: { stars: true, cloud: 0, noWind: true, sky: { top: 0x020205, horizon: 0x0c0a0a, bottom: 0x040404 }, sunDir: [0.62, 0.46, 0.5], sunColor: 0xfff0d8, sun: 3.3, sunDisc: 7, hemi: 0.72, hemiSky: 0xd8c8b4, hemiGround: 0x6a5a4a, toon: { sun: 0.7, fill: 0.24 }, fog: { color: 0x0a0908, near: 520, far: 2700 }, exposure: 1.06, glow: 0.8 } };
const mk0 = landKit(mercH, mercCol, MD), CC = 0x6e6860, DM = 0x5c544c;
// 해 가림막: 기둥 위에 비스듬히 편 은빛 판. 아래에 전차를 세워 둔다
function shade(w, x, z, ry, W = 26, L = 18) { const F = frame(x, z, ry), y = w.h(x, z); for (const u of [-W * 0.46, 0, W * 0.46]) for (const v of [-L * 0.45, L * 0.45]) { const [a, b] = F(u, v), g = w.h(a, b); w.box(a, g - 1, b, 0.8, y + (v > 0 ? 7.6 : 11.6) - g + 1, 0.8, STEEL, { ry }); } for (let i = 0; i < 3; i++) { const [a, b] = F((i - 1) * W * 0.33, 0); w.box(a, y + 9.6, b, W * 0.32, 0.35, L * 1.1, i % 2 ? 0xb8b4ac : 0xd0ccc2, { ry, rx: 14, mat: "std:panel", tile: 5 }); } }
// 거울 한 장: 기둥 위에서 집열탑 쪽으로 기울인 판
function mirror(w, x, z, tx, tz, s = 1) { const y = w.h(x, z), ry = Math.atan2(tx - x, tz - z) / DEG; w.box(x, y - 1, z, 0.7 * s, 4.6 * s, 0.7 * s, 0x5a5c60, { ry }); w.box(x, y + 1.2 * s, z, 8.4 * s, 6 * s, 0.35 * s, 0xaec6d8, { ry, rx: -38, mat: "metal" }); const F = frame(x, z, ry), [a, b] = F(0, -0.35 * s); P(w, a, y + 1.1 * s, b, 7 * s, 5 * s, 0.4 * s, 0x3c4046, { ry, rx: -38 }); }

const M1 = mk0("merc_r1", MA[0], {
  name: "얽은 평원", desc: "분화구가 빽빽한 들판이다. 빠른 전차가 분화구 테두리를 엄폐물로 쓴다", seed: 7001, few: 0.5,
  say: ["구덩이 테두리 뒤를 봐. 전차가 거기 숨어 있어.", "가림막 밑은 그늘이라 어둡습니다. 가까이 가면 보여요."],
  road: [[-238, 200], [-168, 150], [-112, 108], [-60, 60], [14, 26], [66, 24], [112, 6], [152, -50], [168, -104], [116, -150], [92, -190], [36, -216]], pads: [[-238, 200, 34], [-112, 108, 40], [66, 24, 38], [168, -104, 42], [30, -218, 50]], spawn: [-238, 200],
  pts: [pt([-112, 108, "전차 그늘막", "armory", [[-30, 18], [28, 22]], "lighttank lighttank tank"]), pt([66, 24, "얼음 탐지소", "radar", [[-32, 18], [30, 26], [24, -30]], "lighttank tank missiletank"]), pt([168, -104, "정비 구덩이", "bunker", [[-32, 24], [32, -26]], "tank lighttank heavytank lighttank"])],
  boss: { hp: 6000, x: 30, z: -218, L: [mech("평원의 사냥개", "n_hound", 1.3, 1.7), crawl("분화구의 지네", "n_centipede")] },
  build(w, K, sp) {
    for (const [x, z, r] of [[-142, 142, 30], [-84, 142, 100], [30, 58, 10], [198, -70, 60], [136, -136, 140], [-20, -196, 80]]) { shade(w, x, z, r); sp.take(x, z, 16); }
    // 내려앉은 옛 탐사선
    { const x = -46, z = -34, y = w.h(x, z); w.cyl(x, y + 2, z, 9, 7, 0xb8b0a0, { mat: "std:panel", tile: 4 }); dome(w, x, y + 9, z, 8, 0x8a8478, { sy: 0.7 }); for (let i = 0; i < 4; i++) { const [a, b] = polar(i * 1.57 + 0.5, 17), [c, d] = polar(i * 1.57 + 0.5, 7); beam(w, [x + a, w.h(x + a, z + b), z + b], [x + c, y + 7, z + d], 0.9, STEEL); beam(w, [x + a, w.h(x + a, z + b), z + b], [x + c, y + 2.6, z + d], 0.6, STEEL, { col: false }); w.cyl(x + a, w.h(x + a, z + b), z + b, 2.2, 0.6, STEEL, { col: false }); } dish(w, x + 5, y + 13, z, 4, 60, 40, { ph: 3 }); sp.take(x, z, 22); }
    berm(w, [[-144, 80], [-112, 66], [-80, 78]], 3.4, DM); berm(w, [[36, -2], [40, -26], [66, -38]], 3.4, DM); berm(w, [[132, -78], [140, -112], [166, -138]], 3.4, DM); bunker(w, -72, 116, 200, 1, CC, DM); bunker(w, 104, 48, 60, 1, CC, DM); bunker(w, 206, -112, 100, 1.1, CC, DM);
    dish(w, 92, w.h(92, 52), 52, 10, 40, 34, { ph: 9 }); dish(w, 44, w.h(44, 62), 62, 7, 200, 30, { ph: 7 }); for (const [x, z] of [[190, -60], [202, -52], [212, -64]]) fuelTank(w, K, x, w.h(x, z) - 1, z, 5, 9, 0x8a8278);
    for (const [x, z] of [[-190, -30], [-10, 150], [250, 60], [-60, -170], [150, -260], [-260, 90]]) mast(w, K, x, w.h(x, z), z, 20 + w.rand() * 10, { light: EN }); for (const [x, z, a] of [[16, 48, 10], [-26, 24, 60], [118, -30, 30], [130, -22, 0], [60, -176, 50], [76, -170, 10], [100, -160, 30]]) hedgehog(w, x, w.h(x, z), z, 1.5, a); crates(w, -134, 112, 7); crates(w, 84, 6, 6); crates(w, 150, -84, 8); for (const [x, z] of [[-90, 84], [84, 42], [146, -88], [188, -124], [4, -196]]) light(w, x, z);
  },
});

const sxz = (z) => { let a = -900, b = 900; const Z = MA[1][1] + z; for (let i = 0; i < 26; i++) { const m = (a + b) / 2; if (scarp(MA[1][0] + m, Z) > 0) b = m; else a = m; } return a; };
const M2 = (() => { const lo = (z, d) => [sxz(z) - d, z], A = lo(96, 92), R0 = lo(150, 46), R1 = lo(40, 40), B = [sxz(-120) + 74, -120], C = [sxz(20) + 118, 20], E = [Math.min(235, sxz(-40) + 200), -90], T = lo(200, 150);
  return mk0("merc_r2", MA[1], {
    name: "긴 절벽", desc: "수백 킬로미터를 달리는 절벽이다. 위에 앉은 포대가 아래 들판을 훤히 본다", seed: 7002, ceil: 230, few: 0.55,
    say: ["절벽 밑에 바짝 붙어. 위에서는 바로 아래가 안 보여.", "비탈길은 전차가 막고 있습니다. 우리는 그냥 날아서 넘죠."],
    road: [T, A, [sxz(150) - 74, 158], [sxz(108) - 36, 108, -30], [sxz(20) - 14, 20, -4], [sxz(-60) + 14, -60, 26], B, [B[0] + 54, -70], C, [lerp(C[0], E[0], 0.6), -30], E], pads: [[...T, 34], [...A, 40], [...B, 40], [...C, 42], [...E, 48]], spawn: T,
    pts: [pt([...A, "절벽 밑 참호", "bunker", [[-26, -24], [30, 20]], "tank sniperbot aa"]), pt([...B, "비탈 위 포대", "flak", [[-34, -26], [-34, 20], [28, 26]], "sniperbot tank sniperbot aa"]), pt([...C, "탄약 창고", "armory", [[-36, -16], [-30, 28], [32, 20]], "sniperbot mortarbot missiletank tank"])],
    boss: { hp: 7600, x: E[0], z: E[1], L: [mech("절벽의 저격수", "n_sniper", 1.4, 1.8), fly("벼랑 폭격기", "n_wing")] },
    build(w, K, sp) {
      void R0; void R1; const top = (z, d) => [sxz(z) + d, z];
      for (const [z, s] of [[-210, 1], [-30, 1.15], [92, 1.05], [190, 1]]) { const [x, q] = top(z, 34); gun(w, K, x, q, -90, s, CC, 4); sp.take(x, q, 20); }
      // 절벽 허리에 매단 승강기와 통로
      for (const z of [-160, 60, 150]) { const [x] = top(z, 24), y = w.h(x, z), x0 = sxz(z) - 30, g = w.h(x0, z); lattice(w, x0, g - 1, z, y - g + 6, 4.4, STEEL); w.box((x + x0) / 2, y + 0.6, z, x - x0 + 6, 1.2, 6, 0x4a4844, { mat: "std:panel", tile: 3 }); w.box(x0, y + 4, z, 8, 5, 8, 0x5a5854, { mat: "std:panel", tile: 3 }); K.blink.add(x0, y + 11, z, EN, 0.5, z & 1); sp.take(x0, z, 8); }
      for (let i = 0; i < 16; i++) { const z = -290 + i * 38 + w.rand() * 14, [x] = top(z, -34 - w.rand() * 22); if (!sp.used(x, z, 6) && hyp(x - A[0], z - A[1]) > 50) boulder(w, x, w.h(x, z) + 2, z, 5 + w.rand() * 6, 4 + w.rand() * 5, 5 + w.rand() * 5, MROCK[i & 3], { ry: w.rand() * 180 }); }
      berm(w, [[A[0] - 34, A[1] - 34], [A[0], A[1] - 44], [A[0] + 30, A[1] - 34]], 3.4, DM); berm(w, [[B[0] - 20, -160], [B[0] + 14, -164]], 3.4, DM); bunker(w, C[0] + 40, C[1] - 28, 80, 1, CC, DM); bunker(w, B[0] + 40, B[1] + 34, 30, 1, CC, DM); bunker(w, A[0] + 40, A[1] + 18, 240, 1, CC, DM); shade(w, C[0] - 6, C[1] + 46, 20); shade(w, E[0] - 60, E[1] - 26, 80);
      dish(w, C[0] + 44, w.h(C[0] + 44, C[1] + 30), C[1] + 30, 11, 250, 34, { ph: 9 }); for (const [x, z] of [[-190, -40], [-240, 60], [-170, -180], [E[0] - 10, 120]]) mast(w, K, x, w.h(x, z), z, 26, { light: EN }); crates(w, A[0] - 24, A[1] + 22, 7); crates(w, C[0] + 20, C[1] + 34, 8); for (const [x, z] of [[A[0] + 24, A[1] - 22], [B[0] + 26, B[1] - 26], [C[0] - 26, C[1] - 30], [E[0] - 36, E[1] + 30]]) light(w, x, z);
    }, fill: (w, x, z, y, k, r) => { if (k < 0.76 && Math.abs(x - sxz(z)) > 50) { spire(w, x, z, 7 + r() * 12, 3 + r() * 3, MROCK); return 9; } return 0; }, no: (x, z) => Math.abs(x - sxz(z)) < 40,
  }); })();

const M3 = mk0("merc_r3", MA[2], {
  name: "쇳물 광산", desc: "낮의 열로 쇠를 녹이는 구덩이다. 쇳물 도랑 사이로 중전차가 다닌다", seed: 7003, few: 0.55, ceil: 220,
  env: { hemiGround: 0x8a5a3a, exposure: 1.1 }, say: ["쇳물 도랑 위로 날면 뜨거워. 낮게 붙지 마.", "용광로 뒤에 포격 로봇이 있습니다. 위에서 내려다보고 찾으세요."],
  road: [[-262, 116], [-206, 92], [-150, 70], [-104, 48, 12], [-60, 30], [6, 22], [66, 20], [112, 6, 2], [150, -26], [128, -84, 12], [96, -150], [70, -212]], pads: [[-262, 116, 34], [-176, 74, 34], [6, 22, 48, 0], [158, -30, 36], [66, -218, 48]], spawn: [-262, 116],
  pts: [pt([-176, 74, "선별장", "mine", [[-20, -28], [26, 24]], "heavytank tank mortarbot"]), pt([6, 22, "용광로 바닥", "fuel", [[-40, -14], [36, 30], [30, -30]], "heavytank mortarbot mortarbot tank"]), pt([158, -30, "주괴 창고", "armory", [[-28, 22], [28, 18], [20, -28]], "heavytank heavytank mortarbot aa"])],
  boss: { hp: 8200, x: 66, z: -218, L: [crawl("쇳물 먹는 전갈", "n_scorpion", 5.4), mech("용광로의 거신", "b_colossus", 1.4, 1.8)] },
  build(w, K, sp) {
    // 용광로 셋: 불룩한 몸통 · 배관 · 아가리에서 나오는 쇳물
    for (const [x, z, s] of [[-52, -36, 1], [0, -52, 1.2], [58, -34, 1]]) { const y = w.h(x, z); w.cyl(x, y - 1, z, 9 * s, 12 * s, 0x5a4a40, { rt: 11 * s, mat: "std:panel", tile: 5 }); w.cyl(x, y + 11 * s, z, 11 * s, 18 * s, 0x66564a, { rt: 6 * s, mat: "std:panel", tile: 5 }); w.cyl(x, y + 29 * s, z, 6.6 * s, 4 * s, IRON, { mat: "std:panel", tile: 3 }); for (let i = 0; i < 4; i++) w.cyl(x, y + (4 + i * 7) * s, z, (11.6 - Math.max(0, i - 1) * 2) * s, 0.8, IRON, { col: false }); for (const q of [-1, 1]) { w.pipe(x + q * 7 * s, y + 30 * s, z, x + q * 17 * s, y + 20 * s, z - 6, 1.8 * s, 0x4a4440, { mat: "std:panel" }); w.pipe(x + q * 17 * s, y + 20 * s, z - 6, x + q * 17 * s, y, z - 6, 1.8 * s, 0x4a4440, { mat: "std:panel" }); } P(w, x, y + 3, z + 10.2 * s, 4.6 * s, 3.4 * s, 1.6, 0x201c1a); P(w, x, y + 3.4, z + 11 * s, 3 * s, 2 * s, 0.4, 0xffa050, { mat: "glow" }); K.blink.add(x, y + 34 * s, z, EN, 0.6, x & 1); sp.take(x, z, 14 * s); }
    flow(w, [[-52, -24], [-50, -2], [-78, 14], [-96, 2], [-90, -30], [-70, -62]], 3.6); flow(w, [[0, -38], [2, -18], [34, -8], [58, -20]], 3.6); flow(w, [[58, -22], [74, -4], [104, -14], [98, -46], [60, -70]], 3.6);
    for (const [a, b] of [[[-64, 26], [-64, -4]], [[84, 22], [84, -20]]]) trussBridge(w, K, a, b, w.h(...a) + 1.4, { width: 9, height: 5, drop: 6 });
    // 국자 크레인 · 컨베이어 · 주괴 더미
    crane(w, K, -20, 60, 180, 30, 40, 0x7a4a2c); crane(w, K, 196, -58, 250, 32, 38, 0x7a4a2c); for (const L of [[[-150, 100], [-60, 66]], [[150, 6], [84, 40]]]) { const [a, b] = L, y0 = w.h(...a) + 9, y1 = w.h(...b) + 7; beam(w, [a[0], y0, a[1]], [b[0], y1, b[1]], 3, 0x4a4440, { mat: "std:panel" }); beam(w, [a[0], y0 + 1.8, a[1]], [b[0], y1 + 1.8, b[1]], 2, 0x7a5a40, { col: false }); for (let i = 1; i < 6; i++) { const x = lerp(a[0], b[0], i / 6), z = lerp(a[1], b[1], i / 6), g = w.h(x, z); lattice(w, x, g - 1, z, lerp(y0, y1, i / 6) - g, 2.2, RUST); } }
    for (const [x, z, n] of [[130, -6, 12], [186, 0, 12], [-190, 48, 9], [28, 58, 9]]) for (let i = 0; i < n; i++) { const a = x + (i % 3) * 5.4, b = z + (((i / 3) | 0) % 2) * 3.2, y = w.h(a, b) + ((i / 6) | 0) * 1.5; w.box(a, y, b, 4.8, 1.4, 2.4, i % 2 ? 0x8a8c90 : 0x74767a, { mat: "metal" }); }
    hall(w, 214, 26, 20, 40, 24, 14, { c: 0x5c5650 }); hall(w, -214, 34, 100, 34, 20, 12, { c: 0x5c5650 }); stack(w, K, -84, 66, 3.4, 42); stack(w, K, 92, 60, 3.4, 46); smoke(w, [[-84, w.h(-84, 66) + 42, 66, 4, 70, 5, 0x3a3432], [92, w.h(92, 60) + 46, 60, 4, 70, 5, 0x3a3432]]); sp.take(214, 26, 26); sp.take(-214, 34, 22); sp.take(-84, 66, 7); sp.take(92, 60, 7);
    berm(w, [[-204, 100], [-190, 118], [-164, 118]], 3.4, DM); bunker(w, 122, -52, 120, 1, CC, DM); bunker(w, 24, -178, 200, 1.1, CC, DM); rails(w, [[-150, 64], [-60, 44], [40, 48]]); for (const [x, z] of [[-150, 100], [-34, 50], [50, 0], [130, -50], [100, -190], [40, -190]]) light(w, x, z, 12); crates(w, -160, 50, 7); crates(w, 180, -52, 6);
  }, no: (x, z) => PITQ(x, z) < 200,
});

const M4 = mk0("merc_r4", MA[3], {
  name: "태양 발전소", desc: "거울 수백 장이 탑 하나에 햇빛을 모은다. 방패 로봇이 거울 줄 사이를 지킨다", seed: 7004, few: 0.65, ceil: 230,
  say: ["탑 꼭대기는 보지 마. 눈 나빠져.", "거울 뒤는 사각입니다. 방패 든 놈들이 거기 붙어 있어요."],
  road: [[-256, 186], [-180, 142], [-120, 106], [-62, 70], [10, 54], [48, 8], [84, -30], [156, -76], [150, -140], [96, -190], [16, -218]], pads: [[-256, 186, 34], [-120, 106, 38], [36, 4, 46], [160, -80, 40], [14, -220, 48]], spawn: [-256, 186],
  pts: [pt([-120, 106, "거울 정비소", "bunker", [[-28, 18], [26, 24]], "shieldbot tank aa"]), pt([36, 4, "집열탑", "power", [[-38, 20], [38, 26], [34, -34]], "shieldbot shieldbot sniperbot mortarbot"]), pt([160, -80, "축열 탱크", "fuel", [[-32, 20], [32, 22], [-24, -30]], "shieldbot tank mortarbot aa"])],
  boss: { hp: 8800, x: 14, z: -220, L: [ship("거울 위의 고리", "n_gyro"), mech("발전소의 방패 기사", "n_knight", 1.4, 1.8)] },
  build(w, K, sp) {
    // 집열탑
    { const x = 36, z = -22, y = w.h(x, z); w.cyl(x, y - 2, z, 13, 9, 0x8a8074, { mat: "std:concrete", tile: 5 }); w.cyl(x, y + 7, z, 7, 74, 0xa89c8c, { rt: 4.6, mat: "std:concrete", tile: 6 }); for (let i = 1; i < 6; i++) w.cyl(x, y + 7 + i * 12, z, 7.2 - i * 0.44, 1, 0x6a6258, { col: false }); w.cyl(x, y + 81, z, 7.4, 3, IRON, { mat: "std:panel", tile: 3 }); w.cyl(x, y + 84, z, 5.6, 12, 0xffe2b0, { mat: "glow" }); for (let i = 0; i < 8; i++) { const [a, b] = polar(i * 0.785, 6.4); P(w, x + a, y + 84, z + b, 0.5, 12, 0.5, IRON); } w.cyl(x, y + 96, z, 7.4, 2.4, IRON, { mat: "std:panel", tile: 3 }); K.blink.add(x, y + 100, z, EN, 0.6, 0); sp.take(x, z, 20);
      const near = (a, b) => hyp(a + 256, b - 186) < 44 || hyp(a + 120, b - 106) < 38 || hyp(a - 36, b - 4) < 48 || hyp(a - 160, b + 80) < 44 || hyp(a - 14, b + 220) < 52; for (let k = 0; k < 9; k++) { const r = 64 + k * 23, n = Math.round(r * 6.283 / 15); for (let i = 0; i < n; i++) { const a = i / n * 6.283 + k * 0.4, [u, v] = polar(a, r), px = x + u, pz = z + v; if (near(px, pz) || pd(M4R, px, pz) < 13 || Math.abs(Math.sin(a * 3 + 0.4)) < 0.16) continue; mirror(w, px, pz, x, z, 1.05 + k * 0.03); sp.take(px, pz, 4); } } }
    for (const [x, z] of [[176, -52], [194, -62], [188, -104], [134, -112]]) fuelTank(w, K, x, w.h(x, z) - 1, z, 7, 14, 0x9a9184); gasSphere(w, K, 206, w.h(206, -84), -84, 7); hall(w, -150, 136, 60, 30, 18, 10, { c: 0x7a746a }); sp.take(-150, 136, 18); rack(w, [[44, -40], [90, -66], [150, -96]], 7); shade(w, -92, 134, 30); shade(w, 70, 34, 120);
    bunker(w, -86, 84, 220, 1, CC, DM); bunker(w, 0, 30, 220, 0.9, CC, DM); bunker(w, 122, -60, 60, 1, CC, DM); berm(w, [[-10, -194], [16, -182], [44, -192]], 3.4, DM); for (const [x, z] of [[-140, 82], [6, -20], [70, -20], [130, -92], [-20, -200], [50, -204]]) light(w, x, z, 11); crates(w, -108, 74, 7); crates(w, 66, 20, 6); for (const [x, z] of [[-250, -60], [250, 60], [-120, -230], [110, 230]]) mast(w, K, x, w.h(x, z), z, 24, { light: EN });
  },
});
const M4R = [[-256, 186], [-180, 142], [-120, 106], [-62, 70], [10, 54], [48, 8], [84, -30], [156, -76], [150, -140], [96, -190], [16, -218]];
function pd(L, x, z) { let b = 1e9; for (let i = 1; i < L.length; i++) { const [ax, az] = L[i - 1], dx = L[i][0] - ax, dz = L[i][1] - az, t = cl(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1); b = Math.min(b, hyp(x - ax - dx * t, z - az - dz * t)); } return b; }

const M5 = (() => { const g = 2.4, at = (a, r) => polar(a, r), S = at(g, 288), A = at(g, 192), B = at(g + 1.75, 124), D = at(g - 1.75, 124);
  return mk0("merc_r5", MA[4], {
    name: "고리 분지 요새", desc: "산줄기 두 겹이 둘러싼 분지다. 틈 하나로만 들어갈 수 있다", seed: 7005, ceil: 230, env: { hemi: 0.8, sunDir: [0.55, 0.5, 0.45] },
    say: ["틈으로 들어가면 바로 관문이야. 양옆부터 정리해.", "산줄기 위에 포가 있습니다. 벽에 붙어 돌면 못 쏴요."],
    road: [S, at(g, 240), A, at(g, 130), at(g, 86)], pads: [[...S, 32], [...A, 36], [...B, 36, 0], [...D, 36, 0], [0, 0, 92, 0]], spawn: S,
    pts: [pt([...A, "고리 관문", "flak", [[-32, -28], [30, 32], [-12, 30]], "heavytank shieldbot sniperbot tank"]), pt([...B, "북쪽 거울 포대", "power", [[-26, 22], [28, -20], [30, 22]], "mortarbot mortarbot missiletank frigate"]), pt([...D, "남쪽 병영", "armory", [[-28, -22], [28, 20], [24, -28]], "heavytank sniperbot aa destroyer"])],
    boss: { hp: 13000, x: 0, z: 0, fort: 1, rot: g, L: [lord("고리 분지의 군주"), ship("분지의 모함 둥지", "b_hive", "cruiser", 2), fly("햇빛 거익", "b_manta", 5.5)] },
    build(w, K, sp) {
      rampart(w, K, sp, { g, R: 156, c: 0x6e665c, gl: 0xffc070, every: 6, top: (x, y, z, a, i) => { if (i % 12 === 6) mirrorTop(w, x, y, z); } });
      for (const s of [-1, 1]) { berm(w, [at(g + s * 0.1, 240), at(g + s * 0.2, 230), at(g + s * 0.28, 216)], 5, DM); const [x, z] = at(g + s * 0.2, 204); bunker(w, x, z, (g + PI / 2) * -57, 1.05, CC, DM); } for (let i = 0; i < 9; i++) { const [x, z] = at(g + (i % 3 - 1) * 0.09, 252 + ((i / 3) | 0) * 9); hedgehog(w, x, w.h(x, z), z, 1.9, i * 37); }
      for (let i = 0; i < 5; i++) { const a = g + 0.95 + i * 1.1, [x, z] = at(a, 226); gun(w, K, x, z, 90 - a / DEG, 0.95, CC, 16); sp.take(x, z, 18); } for (const a of [g + 2.7, g - 2.7]) { const [x, z] = at(a, 116); shade(w, x, z, a * 57); } for (const a of [g + 1.1, g - 1.1, g + PI]) { const [x, z] = at(a, 112); lattice(w, x, w.h(x, z) - 1, z, 34, 4.6, 0x6a6258); K.blink.add(x, w.h(x, z) + 35, z, EN, 0.5, a > 3 ? 1 : 0); sp.take(x, z, 8); }
      for (const [a, r] of [[g + 0.16, 152], [g - 0.16, 152], [g + 1.4, 98], [g - 1.4, 98], [g + 2.2, 110], [g - 2.2, 110]]) light(w, ...at(a, r), 13); crates(w, ...at(g + 2.05, 106), 7); crates(w, ...at(g - 2.05, 106), 7);
    }, no: (x, z) => hyp(x, z) < 192,
  }); })();
function mirrorTop(w, x, y, z) { const ry = Math.atan2(-x, -z) / DEG; w.cyl(x, y - 1, z, 1, 6, STEEL); w.box(x, y + 4, z, 13, 9, 0.6, 0xaec6d8, { ry, rx: -24, mat: "metal" }); }
export const MERC_MAPS = [M1, M2, M3, M4, M5];

// ═════════════ 지구 ═════════════
const EA = [[-980, 620], [-330, 160], [420, 860], [-420, -900], [960, 60], [420, -480]];
// 바닷가에서 안쪽으로 들어온 거리(m, 음수는 바다)
export function shoreE(X, Z) {
  const n = N(X, Z, 0.0042, 20, 4) * 260 + N(X, Z, 0.016, 8, 3) * 34; let l = 880 - hyp((X - 330) * 0.85, Z + 130) + n;
  { const x = X - EA[1][0], z = Z - EA[1][1], m = 1 - sm(250, 420, hyp(x, z)); if (m > 0) l = lerp(l, x + 152 + 5 * N(X, Z, 0.02, 3, 2), m); }
  l = Math.max(l, 258 - hyp(X - EA[0][0], (Z - EA[0][1]) * 1.04) + n * 0.42, 285 - hyp((X - EA[2][0]) * 0.94, Z - EA[2][1]) + n * 0.4, 340 - hyp((X - EA[3][0]) * 0.72, Z - EA[3][1] + 226) + n * 0.4);
  return l;
}
export function earthH(X, Z) {
  const l = shoreE(X, Z), sea = -16 + 3 * N(X, Z, 0.02, 5, 2); if (l < -30) return sea;
  const hill = Math.max(0, 1 - Math.abs(N(X, Z, 0.0034, 40, 4)) * 5.2) * sm(80, 320, l); let y = 3 + 5 * sm(10, 120, l) + hill * hill * 92 + N(X, Z, 0.01, 9, 3) * 12 * sm(20, 140, l);
  { const m = blob(X, Z, EA[0], 200, 330); if (m > 0) y = lerp(y, 3.4 + 4 * sm(14, 90, l) + 34 * Math.exp(-((hyp(X - EA[0][0] - 130, (Z - EA[0][1] + 128) * 1.1) / 74) ** 2)) + N(X, Z, 0.02, 4, 3) * 5, m); }
  { const m = blob(X, Z, EA[1], 280, 430); y = lerp(y, 4.4 + 30 * sm(210, 420, X - EA[1][0]), m); }
  { const m = blob(X, Z, EA[2], 300, 420); if (m > 0) y = lerp(y, 31 * sm(4, 30, l) + 3 + 14 * Math.max(0, N(X, Z, 0.008, 15, 3)) * 2 + N(X, Z, 0.02, 6, 3) * 6, m); }
  { const m = blob(X, Z, EA[3], 330, 560); if (m > 0) y = lerp(y, 4 + 22 * sm(110, 210, l) + (60 + 70 * Math.abs(N(X, Z, 0.008, 33, 4)) * 2) * sm(230, 420, l) + N(X, Z, 0.014, 4, 3) * 6 * sm(30, 120, l), m); }
  { const m = blob(X, Z, EA[4], 340, 620); if (m > 0) { const u = (X * 0.8 + Z * 0.6 + 34 * Math.sin(Z * 0.012 - X * 0.005)) / 104, f = u - Math.floor(u), d = f < 0.7 ? sm(0, 0.7, f) : 1 - sm(0.7, 1, f); y = lerp(y, 7 + d * (9 + 8 * fbm(X * 0.007, Z * 0.007, 2)) * sm(60, 200, l), m * sm(10, 80, l)); } }
  { const dx = X - EA[5][0], dz = Z - EA[5][1], q = hyp(dx, dz), a = Math.atan2(dz, dx); if (q < 860) { const teeth = Math.abs(Math.sin(a * 7 + q * 0.011)) * 44 + Math.abs(fbm(X * 0.011 + 3, Z * 0.011, 4) - 0.5) * 150, up = 150 * Math.pow(cl(1 - (q - 190) / 640, 0, 1), 1.2), rid = teeth * sm(172, 246, q) * sm(600, 370, q); let da = Math.abs(a - 1.9); if (da > PI) da = 2 * PI - da; const gap = sm(0.36, 0.18, da) * (1 - sm(520, 760, q)), top = 124 + 3 * N(X, Z, 0.02, 1, 2), out = Math.max(y * sm(400, 840, q), up + rid + y * 0.2), path = 124 - 100 * sm(190, 640, q) + N(X, Z, 0.02, 2, 2) * 5; y = lerp(top, lerp(out, Math.min(out, path), gap), sm(168, 208, q)); } }
  if (l < 26) y = lerp(sea, Math.max(1.4, y), sm(-26, 12, l) * 0.78 + 0.22 * sm(8, 26, l));
  const ed = Math.max(Math.abs(X), Math.abs(Z)); return ed > 1650 ? lerp(y, sea, sm(1650, 2000, ed)) : y;
}
export const snowE = (X, Z) => sm(-560, -760, Z + 200 * N(X, Z, 0.004, 3, 3)) * sm(-60, 20, 300 - X * 0.2);
const desertE = (X, Z) => blob(X, Z, EA[4], 260, 560);
const ER = [0x3e6a34, 0x54803e, 0x72924c, 0x8c9a62, 0x9a9684];
const earthCol = (X, y, Z, sl) => {
  if (y < -2) return mix(0x2a5560, 0xa89a70, sm(-14, -2, y)); const n = fbm(X * 0.02 + 5, Z * 0.02 + 3, 3); let c = mul(ramp(ER, (y - 2) / 150), 0.76 + 0.46 * n);
  c = mix(c, 0xd8c494, sm(5.4, 2.6, y + n * 2)); if (y < 10 && hyp(X - EA[0][0], Z - EA[0][1]) < 330) c = mix(c, 0xdcc898, sm(58, 34, shoreE(X, Z) + n * 14)); { const m = blob(X, Z, EA[1], 215, 285); if (m > 0) c = mix(c, mul(0x86847e, 0.82 + 0.34 * n), m * (n > 0.62 ? 0.7 : 0.96)); } const d = desertE(X, Z); if (d > 0) c = mix(c, mul(0xd8b27a, 0.84 + 0.3 * n), sm(0.3, 0.7, d + (n - 0.5) * 0.3)); if (sl > 0.14) c = mix(c, d > 0.5 ? 0xa87a4a : 0x6e675c, sm(0.14, 0.42, sl) * 0.85);
  const s = Math.max(snowE(X, Z), sm(150, 196, y + n * 30)); return s > 0 ? mix(c, sl > 0.4 ? 0x8a949c : 0xe8eff4, s * (sl > 0.4 ? 0.6 : 0.95)) : c;
};
const EROCK = [0x7e776a, 0x968c7c, 0x686258, 0xa89c88];
const ED = { real: "coast", grade: true, flat: "grass", sea: 0, seaC: 0x1c5a78, road: 0x6a5a44, rc: 0x6a5a44, rtint: "0.98, 0.96, 0.92", tint: "1.0, 1.0, 0.98", rocks: EROCK, env: { sky: { top: 0x3a74b8, horizon: 0xd8dcd4, bottom: 0x9ab0b8 }, sunDir: [0.5, 0.52, 0.45], sunColor: 0xffeccc, sun: 3.0, hemi: 0.7, hemiSky: 0xc8dcf0, hemiGround: 0x7a8060, cloud: 0.42, fog: { color: 0xc4ced0, near: 280, far: 2300 }, exposure: 1.0 } };
const mk2 = landKit(earthH, earthCol, ED), EC = 0x8a8478, GR = 0x6a7046;
const trees = (w, sp, n, R, kind, ok = () => true) => { const F = flora(w); for (let i = 0; i < n; i++) { const a = w.rand() * 6.28, d = 60 + w.rand() * R, x = Math.cos(a) * d, z = Math.sin(a) * d, y = w.h(x, z); if (y < w.waterY + 2.2 || sp.used(x, z, 5) || !ok(x, z, y) || Math.abs(w.h(x + 3, z) - w.h(x - 3, z)) > 5) continue; const s = 0.9 + w.rand() * 0.6; if (kind === "palm") palm(w, x, z, s); else F[kind](x, z, s); sp.take(x, z, 3.5); } };

const E1 = mk2("earth_r1", EA[0], {
  name: "서쪽 섬", desc: "빼앗긴 바닷가다. 모래밭에 발을 붙이고 마을을 지나 언덕까지 올라간다", seed: 7201, few: 0.6,
  say: ["모래밭에서 오래 머물지 마. 언덕에서 다 보여.", "마을 집들은 비었습니다. 마음 놓고 쏘셔도 됩니다."],
  road: [[-214, 60], [-150, 66], [-92, 74], [-34, 52], [34, 28], [88, 0], [112, -48], [122, -104], [62, -138], [-16, -164]], rc: 0xa08c64, pads: [[-214, 60, 30, -2.6], [-92, 74, 38], [36, 28, 44], [122, -104, 38], [-20, -166, 46]], spawn: [-214, 60],
  pts: [pt([-92, 74, "해안 참호", "flak", [[-28, -22], [-26, 24]], "tank lighttank aa"]), pt([36, 28, "섬 마을", "relay", [[-34, 24], [32, -28], [34, 26]], "tank shieldbot lighttank tank"]), pt([122, -104, "언덕 초소", "radar", [[-28, 22], [26, 24], [-20, -28]], "tank sniperbot missiletank tank"])],
  boss: { hp: 6200, x: -20, z: -166, L: [mech("해변의 싸움꾼", "n_brawler", 1.3, 1.7), fly("섬 지키는 헬기", "n_heli")] },
  build(w, K, sp) {
    for (let i = 0; i < 26; i++) { const a = 2.3 + i * 0.075, [x, z] = polar(a, 206 - (i % 3) * 11); if (w.h(x, z) > w.waterY - 1 && hyp(x + 214, z - 60) > 32) hedgehog(w, x, w.h(x, z), z, 1.4, i * 41); }
    // 모래밭에 올라앉은 상륙정들
    for (const [x, z, r] of [[-232, -10, 80], [-196, 132, 120], [-206, -70, 60]]) { const F = frame(x, z, r), y = Math.max(w.h(x, z), w.waterY - 0.6); w.box(x, y - 1, z, 7, 2.6, 17, 0x5a6470, { ry: r, rz: 4, mat: "std:panel", tile: 3 }); for (const q of [-3.4, 3.4]) { const [a, b] = F(q, 0); w.box(a, y + 1, b, 0.5, 2.4, 17, 0x4c5660, { ry: r, rz: 4, mat: "std:panel", tile: 3 }); } const [a, b] = F(0, -6.6); w.box(a, y + 1, b, 4.4, 4.6, 3.4, 0x4c5660, { ry: r, mat: "std:panel", tile: 2 }); const [c, d] = F(0, 10.4); w.box(c, y - 0.6, d, 6.2, 0.5, 5.4, 0x434c56, { ry: r, rx: 12, mat: "std:panel", tile: 2 }); sp.take(x, z, 14); }
    berm(w, [[-134, 34], [-126, 66], [-130, 104]], 3, 0xc4ae7c); berm(w, [[-120, 118], [-92, 124], [-64, 112]], 3, 0xc4ae7c); bunker(w, -66, 40, 260, 1, EC, 0xb4a274); bunker(w, -72, 106, 280, 1, EC, 0xb4a274);
    for (const [x, z, r] of [[8, 52, 10], [28, 66, 100], [66, 56, 60], [78, 26, 170], [12, 2, 40], [40, -14, 90], [2, 82, 0], [-26, 20, 130], [100, 48, 20], [62, 86, 80], [-34, -18, 60], [70, -36, 10]]) { house(w, x, z, r, 1 + w.rand() * 0.25, [0xc8bca4, 0xb4a890, 0xd0c8b8][(w.rand() * 3) | 0]); sp.take(x, z, 10); } { const x = 48, z = 62, y = w.h(x, z); w.box(x, y - 1, z, 8, 19, 8, 0xc4baa6, { mat: "std:brick", tile: 4 }); w.cone(x, y + 18, z, 7, 9, 0x7a4634, { mat: "paint" }); sp.take(x, z, 8); }
    lighthouse(w, K, 196, 88, 34); sp.take(196, 88, 12); dish(w, 146, w.h(146, -126), -126, 9, 120, 34, { ph: 8 }); bunker(w, 92, -78, 220, 1, EC, GR); bunker(w, 152, -84, 100, 1, EC, GR); gun(w, K, 170, -150, 40, 0.9, EC); sp.take(170, -150, 18); tent(w, -48, -186, 12, 7, 4, 20, 0x6a6a48); tent(w, 12, -196, 12, 7, 4, 80, 0x6a6a48); berm(w, [[-50, -132], [-20, -122], [10, -130]], 3.4, GR);
    trees(w, sp, 90, 170, "palm"); trees(w, sp, 90, 170, "bush"); crates(w, -110, 96, 7); crates(w, 54, 6, 6); crates(w, 108, -128, 6); for (const [x, z] of [[-70, 60], [20, 34], [60, 14], [110, -80], [-6, -140]]) light(w, x, z, 9);
  },
});

const E2 = mk2("earth_r2", EA[1], {
  name: "항구 도시", desc: "사람들이 아직 남아 있는 도시다. 부두에서 시청까지 거리마다 방패 로봇이 섰다", seed: 7202, few: 0.8, real: "urban", flat: "concrete",
  say: ["건물엔 사람이 있을지 몰라. 거리에 있는 놈들만 노려.", "큰길로 전차가 돕니다. 골목으로 꺾어서 따돌리세요."],
  road: [[-112, 232], [-108, 160], [-100, 96], [-40, 84], [30, 80], [66, 56], [120, 40], [148, -20], [152, -92], [90, -112], [0, -120], [-60, -150], [-92, -196]], rc: 0x3c3e42, pads: [[-112, 232, 32], [-100, 96, 40], [66, 56, 44], [152, -92, 42], [-92, -198, 46], [20, -20, 200, 0], [40, 150, 100, 0]], spawn: [-112, 232],
  pts: [pt([-100, 96, "컨테이너 부두", "dock", [[-22, -30], [30, 22]], "shieldbot tank aa"]), pt([66, 56, "시청 광장", "relay", [[-34, 24], [32, 28], [30, -30]], "shieldbot shieldbot sniperbot tank"]), pt([152, -92, "중앙역", "power", [[-34, 20], [28, 26], [-28, -28]], "shieldbot mortarbot sniperbot tank"])],
  boss: { hp: 7400, x: -92, z: -198, L: [crawl("부두의 사슬 열차", "n_serpent", 5.2, 1.8), ship("항구 위의 원반", "b_halo")] },
  build(w, K, sp) {
    // 안벽과 잔교 · 배
    for (let z = -290; z < 292; z += 20) { w.box(-148, w.waterY - 6, z, 8, 9.6, 20.2, 0x7a766e, { mat: "std:concrete", tile: 5 }); if ((z / 20 | 0) % 2) w.cyl(-147, w.waterY + 3.6, z, 0.8, 1.4, 0x2c2e32); } for (const z of [-250, -92, 20, 172]) { w.box(-196, w.waterY - 5, z, 92, 7.6, 15, 0x847e74, { mat: "std:concrete", tile: 5 }); for (let i = 0; i < 4; i++) w.cyl(-230 + i * 22, w.waterY + 2.4, z + 6, 0.7, 1.3, 0x2c2e32); }
    { const cargo = (x, z, L, c) => { const y = w.waterY; w.box(x, y - 4, z, 18, 11, L, c, { mat: "std:panel", tile: 6 }); w.box(x, y - 4, z + L / 2 + 5, 11, 11.6, 11, c, { mat: "std:panel", tile: 6 }); w.box(x, y - 4.4, z, 18.4, 4, L + 0.4, 0x5a2c24, { col: false }); w.box(x, y + 7, z - L * 0.4, 16, 13, 12, 0xc0bcb2, { mat: "std:facade", tile: 12 }); w.box(x, y + 20, z - L * 0.4, 20, 3, 8, 0x4a5058, { mat: "std:panel", tile: 3 }); w.cyl(x, y + 20, z - L * 0.46, 2, 8, 0x8a3a28); for (let i = 0; i < 4; i++) for (let j = 0; j < 5; j++) for (let k = 0, n = 1 + ((w.rand() * 3) | 0); k < n; k++) w.container(x + (j - 2) * 2.7, y + 7 + k * 2.62, z - L * 0.2 + i * 13.4, 90, [0x7a3b2c, 0x35506a, 0x6a6e74, 0x7c6a34, 0x3e5a44][(w.rand() * 5) | 0]); }; cargo(-172, 96, 84, 0x2c3a48); cargo(-222, -36, 78, 0x4a2e2a); warship(w, K, -186, w.waterY + 3.4, -170, 0, 104); }
    for (const [z, h] of [[128, 36], [66, 38], [-16, 36], [-128, 38]]) { crane(w, K, -132, z, -90, h, 44, 0x7a4a2c); sp.take(-132, z, 13); } for (const [x, z, a, n, m] of [[-70, 128, 90, 3, 3], [-72, 64, 90, 3, 2], [-116, 32, 90, 2, 4], [-84, 26, 90, 2, 4], [-60, -96, 0, 2, 4]]) { boxes(w, x, z, a, n, m, 3); sp.take(x, z, 20); }
    // 도심: 격자로 선 건물 (큰길과 광장은 비운다)
    const R = [[-112, 232], [-108, 160], [-100, 96], [-40, 84], [30, 80], [66, 56], [120, 40], [148, -20], [152, -92], [90, -112], [0, -120], [-60, -150], [-92, -196]]; for (let gx = -30; gx <= 270; gx += 40) for (let gz = -250; gz <= 250; gz += 42) { const x = gx + (w.rand() - 0.5) * 7, z = gz + (w.rand() - 0.5) * 7, b = 20 + w.rand() * 8, d = 20 + w.rand() * 8, far = hyp(x - 70, z) / 260, h = lerp(46, 14, far) * (0.6 + w.rand() * 0.8); if (pd(R, x, z) < 25 || sp.used(x, z, 15) || hyp(x - 66, z - 56) < 58 || hyp(x - 152, z + 92) < 58) continue; w.building(x, z, b, d, Math.max(9, h), [0x9a948a, 0x8a8e96, 0xa89c8c, 0x7c828a, 0xb0a698][(w.rand() * 5) | 0], {}); sp.take(x, z, 17); if (h > 34) K.blink.add(x, w.h(x, z) + h + 4, z, EN, 0.4, gx & 1); }
    { const x = 66, z = 14, y = w.h(x, z); w.box(x, y - 1, z, 34, 13, 14, 0xbab09c, { mat: "std:facade", tile: 12 }); for (let i = 0; i < 7; i++) w.cyl(x - 14 + i * 4.7, y, z + 8.6, 0.9, 11, 0xc8c0b0, { mat: "std:concrete" }); w.box(x, y + 11, z + 8, 35, 1.8, 5, 0xa89e8c, { mat: "std:concrete", tile: 4 }); w.box(x, y + 12, z, 9, 17, 9, 0xb4aa96, { mat: "std:concrete", tile: 4 }); w.cone(x, y + 29, z, 7.6, 9, 0x4a5a54, { mat: "paint" }); for (const s of [-1, 1]) P(w, x, y + 22, z + s * 4.6, 5, 5, 0.2, 0xe8dcc0); sp.take(x, z, 20); }
    { const x = 184, z = -66, y = w.h(x, z); w.box(x, y - 1, z, 22, 13, 70, 0x8a7a68, { mat: "std:brick", tile: 4 }); for (let i = 0; i < 7; i++) w.pipe(x - 11, y + 12, z - 33 + i * 11, x + 11, y + 12, z - 33 + i * 11, 5.6, i % 2 ? 0x4a565c : 0x5a666c, { mat: "std:panel", tile: 4 }); rails(w, [[206, 120], [206, -240]]); rails(w, [[213, 120], [213, -240]]); for (let i = 0; i < 4; i++) w.box(206, w.h(206, -110 + i * 21) + 0.8, -110 + i * 21, 3.2, 4, 19.4, i ? 0x4c6470 : 0x8a4a30, { mat: "std:corrug", tile: 2 }); sp.take(x, z, 30); sp.take(208, -80, 24); }
    for (let i = 0; i < 14; i++) { const k = 1 + ((w.rand() * (R.length - 2)) | 0), t = w.rand(), x = lerp(R[k][0], R[k + 1][0], t) + (i % 2 ? 9 : -9), z = lerp(R[k][1], R[k + 1][1], t) + 5; if (!sp.used(x, z, 2)) wreck(w, x, z, w.rand() * 180, [0x6a3a34, 0x4a5a6a, 0x8a8478, 0x3c4048][i & 3]); } for (const [x, z, a] of [[36, 92, 0], [96, 74, 90], [92, 30, 30], [124, -64, 0], [124, -120, 90], [-60, 100, 20]]) { const s = Math.sin(a * DEG) * 7, c = Math.cos(a * DEG) * 7; sandbags(w, x - s, z - c, x + s, z + c); } for (let i = 2; i < R.length; i++) for (const s of [-1, 1]) { const x = (R[i][0] + R[i - 1][0]) / 2 + s * 10, z = (R[i][1] + R[i - 1][1]) / 2 + s * 8; if (!sp.used(x, z, 1)) w.lamp(x, z, 8, 0xffdca0, s > 0 ? 200 : 20); } crates(w, -120, 62, 7); crates(w, 120, -110, 6); hall(w, -100, -248, 90, 44, 22, 14, { c: 0x6a625a }); sp.take(-100, -248, 24); stack(w, K, 36, -170, 4, 48); smoke(w, [[36, w.h(36, -170) + 48, -170, 4, 60, 5, 0x5a5450]]);
  },
});

const E3 = mk2("earth_r3", EA[2], {
  name: "남쪽 해안 포대", desc: "절벽 위에 거대한 해안포가 줄지어 있다. 바다를 건너는 배를 모두 쏜다", seed: 7203, few: 0.6, ceil: 200,
  say: ["큰 포는 바다만 봐. 뒤로 돌아가면 아무것도 못 해.", "절벽 아래에서 솟아오르면 레이더가 늦게 잡습니다."],
  road: [[-190, -140], [-140, -84], [-96, -30], [-50, 30], [6, 80], [66, 84], [120, 50], [152, 0], [140, -70], [88, -150]], pads: [[-190, -140, 32], [-96, -30, 40], [6, 84, 42], [152, 4, 40], [84, -154, 46]], spawn: [-190, -140],
  pts: [pt([-96, -30, "레이더 언덕", "radar", [[-30, 18], [22, 28]], "sniperbot aa tank"]), pt([6, 84, "제1 포대", "flak", [[-38, 10], [36, 14], [-20, -32]], "sniperbot tank aa sniperbot"]), pt([152, 4, "탄약고", "armory", [[-34, -18], [28, 24], [30, -24]], "missiletank sniperbot mortarbot tank"])],
  boss: { hp: 7800, x: 84, z: -154, L: [crawl("해안의 세발 포격기", "n_tripod", 5.2, 1.8), fly("바닷바람 틸트로터", "n_tilt")] },
  build(w, K, sp) {
    const O = []; for (const a of [2.5, 2.02, 1.56, 1.1, 0.62, 0.12]) { let r = 292; while (r > 120 && w.h(...polar(a, r)) < w.waterY + 26) r -= 4; r -= 16; const [x, z] = polar(a, r); if (hyp(x - 6, z - 84) < 40 || hyp(x - 152, z - 4) < 38) r -= 0; gun(w, K, x, z, 90 - a / DEG, 1.45, EC, 12); sp.take(x, z, 26); O.push([x, z]); }
    for (let i = 1; i < O.length; i++) { const [ax, az] = O[i - 1], [bx, bz] = O[i], k = 0.24; berm(w, [[lerp(ax, bx, k), lerp(az, bz, k)], [lerp(ax, bx, 0.5) * 0.97, lerp(az, bz, 0.5) * 0.97], [lerp(ax, bx, 1 - k), lerp(az, bz, 1 - k)]], 3.2, GR); }
    dish(w, -122, w.h(-122, -58), -58, 14, 150, 30, { ph: 12 }); dish(w, -72, w.h(-72, -66), -66, 9, 210, 34, { ph: 8 }); dish(w, -130, w.h(-130, -10), -10, 9, 100, 34, { ph: 8 }); lighthouse(w, K, -226, 40, 30); for (const [x, z, r, s] of [[-60, -8, 220, 1], [-30, 104, 160, 1.1], [44, 60, 30, 1], [120, 30, 60, 1.1], [178, -26, 100, 1], [184, 34, 100, 1], [44, -128, 40, 1], [122, -132, 300, 1]]) { bunker(w, x, z, r, s, EC, GR); sp.take(x, z, 11); }
    { const F = frame(-20, -80, 30); hall(w, -20, -80, 30, 44, 18, 9, { c: 0x5a6250 }); hall(w, 20, -56, 30, 44, 18, 9, { c: 0x5a6250 }); sp.take(-20, -80, 24); sp.take(20, -56, 24); void F; } for (const [x, z] of [[-150, 60], [60, 10], [200, -90], [0, -190], [-90, 130]]) mast(w, K, x, w.h(x, z), z, 26, { light: EN }); wire(w, [-150, w.h(-150, 60) + 24, 60], [-90, w.h(-90, 130) + 24, 130], 5); trees(w, sp, 60, 200, "pine"); trees(w, sp, 80, 210, "bush"); crates(w, 130, -18, 9); crates(w, -14, 62, 7); crates(w, -110, 8, 6); for (const [x, z] of [[-70, -40], [-24, 60], [40, 92], [126, -6], [110, -120], [60, -180]]) light(w, x, z, 10); for (const [x, z, a] of [[-60, 50, 10], [-66, 60, 40], [100, 70, 20], [92, 78, 70], [150, -56, 10], [140, -48, 50]]) hedgehog(w, x, w.h(x, z), z, 1.5, a);
  },
});

const E4 = mk2("earth_r4", EA[3], {
  name: "얼음 바다 조선소", desc: "빼앗긴 조선소다. 도크에서 갓 나온 적함이 얼음 바다로 나간다", seed: 7204, few: 0.6, real: "snow", ceil: 220, rocks: [0x9aa4ac, 0xc4ced6, 0x7e8890, 0xdce6ec], rc: 0x7a7e84, flat: "concrete", tint: "1.0, 1.02, 1.06",
  env: { sky: { top: 0x5a7690, horizon: 0xdce4e8, bottom: 0xb4c4cc }, sunColor: 0xffeedc, sun: 2.5, hemi: 0.72, hemiSky: 0xd4e4f4, hemiGround: 0x9aa8b4, cloud: 0.6, fog: { color: 0xccd6dc, near: 230, far: 1800 } },
  say: ["배가 도크를 떠나기 전에 잡자. 물에 뜨면 두 배로 귀찮아져.", "크레인 팔을 조심하세요. 눈 때문에 잘 안 보입니다."],
  road: [[-228, -56], [-170, -40], [-116, -24], [-60, -8], [8, 6], [70, -4], [138, -40], [128, -110], [70, -156], [16, -196]], pads: [[-228, -56, 34], [-116, -24, 38, 0], [8, 6, 46, 0], [138, -40, 42, 0], [10, -200, 48]], spawn: [-228, -56],
  pts: [pt([-116, -24, "자재 하치장", "armory", [[-28, -20], [26, -26]], "frigate tank aa"]), pt([8, 6, "제1 도크", "dock", [[-42, -18], [40, -22], [36, 20]], "frigate destroyer missiletank tank"]), pt([138, -40, "크레인 구역", "power", [[-32, -26], [32, -22], [30, 24]], "destroyer frigate sniperbot tank"])],
  boss: { hp: 8600, x: 10, z: -200, L: [ship("얼음 바다의 모함", "n_blimp", "cruiser", 2), ship("조선소의 원반", "b_halo")] },
  build(w, K, sp) {
    const Y = w.waterY; const edge = (x) => { let z = 30; while (z < 260 && w.h(x, z) > Y + 0.5) z += 3; return z; };
    // 도크 셋: 콘크리트 벽 사이 물 위에 짓다 만 배
    for (const [x, L, k] of [[-70, 96, 0], [8, 112, 1], [92, 104, 2]]) { const z0 = edge(x) - 8, zc = z0 + L * 0.42; for (const s of [-1, 1]) { w.box(x + s * 19, Y - 8, zc, 6, 13, L, 0x8a8e92, { mat: "std:concrete", tile: 5 }); w.box(x + s * 19, Y + 5, zc, 7, 0.7, L, 0xdfe7ec, { col: false }); for (let i = 0; i < 4; i++) w.box(x + s * 14.6, Y - 6, z0 + 8 + i * L * 0.22, 3, 11, 3, 0x6a6e72, { col: false, mat: "std:concrete", tile: 3 }); } w.box(x, Y - 8, z0 - 6, 44, 13, 8, 0x8a8e92, { mat: "std:concrete", tile: 5 }); warship(w, K, x, Y + 7, zc + 2, 0, L * 0.86, { c: k === 1 ? 0x54504c : 0x4a4c52 }); crane(w, K, x + 30 * (k === 0 ? -1 : 1), z0 - 14, 0, 40, 46, k % 2 ? 0x8a4a2a : 0x9a7a2c); sp.take(x + 30 * (k === 0 ? -1 : 1), z0 - 14, 13); }
    // 바다 얼음판과 빙산
    for (let i = 0; i < 70; i++) { const x = (w.rand() - 0.5) * 700, z = 90 + w.rand() * 330; if (w.h(x, z) > Y - 3 || [-70, 8, 92].some((q) => Math.abs(x - q) < 30 && z < 260)) continue; const r = 6 + w.rand() * 16; w.blob(x, Y - 0.6, z, r, 1.5, r * (0.6 + w.rand() * 0.5), 0xe4eef4, { mat: "std:rock", col: false }); if (i % 6 === 0) { boulder(w, x, Y + 3, z, r * 0.7, 9 + w.rand() * 12, r * 0.55, 0xc4dcea, { ry: w.rand() * 180 }); w.blob(x + r * 0.4, Y + 2, z, r * 0.4, 7, r * 0.4, 0xe8f2f8, { mat: "std:rock", col: false }); } }
    hall(w, -164, -92, 70, 60, 30, 18, { c: 0x5e6a72 }); hall(w, 74, -76, 90, 54, 28, 20, { c: 0x5e6a72 }); hall(w, 200, -80, 10, 60, 30, 18, { c: 0x66625c }); for (const [x, z] of [[-164, -92], [74, -76], [200, -80]]) sp.take(x, z, 32); stack(w, K, 40, -100, 4, 44); smoke(w, [[40, w.h(40, -100) + 44, -100, 4, 60, 5, 0x8a8e92]]); boxes(w, -134, 16, 0, 2, 4, 3); boxes(w, -90, -52, 90, 2, 3, 3); sp.take(-134, 16, 16); sp.take(-90, -52, 14); for (const [x, z] of [[176, 6], [190, 16], [178, 24]]) fuelTank(w, K, x, w.h(x, z) - 1, z, 6, 12, 0x8d9aa4);
    for (let i = 0; i < 10; i++) { const x = -30 + (i % 5) * 7, z = -44 - ((i / 5) | 0) * 5; w.box(x, w.h(x, z), z, 6, 0.8, 4, 0x6a5a4c, { ry: 4 * i, mat: "metal" }); } bunker(w, -146, -58, 160, 1, 0x9aa4ac, 0xdce6ec); bunker(w, 108, -12, 210, 1, 0x9aa4ac, 0xdce6ec); bunker(w, -30, -172, 30, 1, 0x9aa4ac, 0xdce6ec); trees(w, sp, 90, 240, "pine", (x, z) => z < 40); for (const [x, z] of [[-140, -6], [-40, -20], [44, -24], [112, -60], [160, -70], [-20, -170], [50, -176]]) light(w, x, z, 12); crates(w, -98, 4, 7); crates(w, 160, -14, 6); for (const [x, z] of [[-220, -160], [230, -170], [-60, -240]]) mast(w, K, x, w.h(x, z), z, 26, { light: EN });
  }, no: (x, z) => z > 20 && z < 200,
});

const E5 = mk2("earth_r5", EA[4], {
  name: "사막 정유소", desc: "적의 연료가 여기서 나간다. 기름 탱크와 배관 사이로 중전차가 오간다", seed: 7205, few: 0.45, real: "desert", flat: "dirt", rocks: [0xb88a58, 0xa07040, 0xc89e6c, 0x8a6038], rc: 0x9a7a4e, rtint: "1.04, 0.96, 0.86",
  env: { sky: { top: 0x4a86c0, horizon: 0xf0dcb4, bottom: 0xc8a878 }, sunColor: 0xffe6bc, sun: 3.3, hemiSky: 0xf0e0c4, hemiGround: 0xa8845a, cloud: 0.12, fog: { color: 0xe4cca0, near: 260, far: 2100 } },
  say: ["탱크를 터뜨리면 옆에 있는 놈들도 같이 날아가.", "모래 언덕 뒤에서 대열이 옵니다. 길을 끊어 두면 편해요."],
  road: [[-248, 176], [-180, 138], [-116, 104], [-50, 66], [22, 48], [84, 30], [140, -20], [158, -84], [110, -150], [40, -206]], pads: [[-248, 176, 34], [-116, 104, 42], [24, 40, 54], [160, -84, 44], [34, -210, 50]], spawn: [-248, 176],
  pts: [pt([-116, 104, "유정", "mine", [[-32, 18], [28, 24]], "heavytank tank mortarbot"]), pt([24, 40, "증류탑", "power", [[-44, 18], [42, 26], [32, -38]], "heavytank tank mortarbot aa"]), pt([160, -84, "저유소", "fuel", [[-36, 22], [30, 26], [28, -30]], "heavytank heavytank missiletank mortarbot"])],
  boss: { hp: 8600, x: 34, z: -210, L: [mech("걸어 다니는 정유탑", "n_walker", 1.6, 2), crawl("모래 속 공성 기지", "b_forge", 5)] },
  build(w, K, sp) {
    for (const [x, z, r] of [[-146, 130, 20], [-94, 138, 80], [-140, 80, 150], [-78, 82, 40], [-186, 92, 100], [-60, 130, 10], [-200, 40, 60]]) { pump(w, x, z, r, 1.2); sp.take(x, z, 10); } columns(w, K, 0, 16, 5, { h: 36 }); columns(w, K, 52, 16, 5, { h: 44 }); columns(w, K, 28, 74, 4, { h: 28 }); for (const [x, z] of [[0, 16], [52, 16], [28, 74]]) sp.take(x, z, 14);
    for (let i = 0; i < 9; i++) { const x = 180 + (i % 3) * 26, z = -128 + ((i / 3) | 0) * 28; fuelTank(w, K, x, w.h(x, z) - 1.5, z, 10, 13, 0xb8b0a0); sp.take(x, z, 12); } for (const [x, z] of [[120, -66], [118, -106]]) { gasSphere(w, K, x, w.h(x, z), z, 8); sp.take(x, z, 10); }
    rack(w, [[-128, 74], [-70, 40], [-12, 34]], 7, 0xa08a4a); rack(w, [[60, 34], [104, 0], [150, -44]], 7, 0xa08a4a); rack(w, [[28, 0], [40, -60], [120, -120], [176, -140]], 7, 0x8a6a42); rack(w, [[170, -160], [150, -230], [60, -290]], 5, 0x8a6a42);
    stack(w, K, -36, 4, 2.6, 58, 0x7a7468); stack(w, K, 88, 66, 2.6, 62, 0x7a7468); for (const [x, z, h] of [[-36, 4, 58], [88, 66, 62]]) { const y = w.h(x, z) + h; w.sph(x, y + 1.4, z, 2.4, 0xff9a40, { mat: "glow", col: false }); sp.take(x, z, 6); } smoke(w, [[-36, w.h(-36, 4) + 60, 4, 4, 90, 7, 0x3a322c], [88, w.h(88, 66) + 64, 66, 4, 90, 7, 0x3a322c]]); hall(w, -20, 108, 60, 40, 22, 11, { c: 0xa89472, d: 0x8a7656 }); sp.take(-20, 108, 24);
    berm(w, [[-150, 60], [-118, 50], [-86, 58]], 3.4, 0xc09a64); berm(w, [[-16, -20], [20, -26], [56, -22]], 3.4, 0xc09a64); berm(w, [[124, -58], [118, -88], [128, -116]], 3.4, 0xc09a64); bunker(w, -78, 116, 200, 1, 0xa8946e, 0xc09a64); bunker(w, 88, 4, 60, 1, 0xa8946e, 0xc09a64); bunker(w, 0, -172, 200, 1.1, 0xa8946e, 0xc09a64); pool(w, -170, w.h(-170, -120) + 0.6, -120, 20, 0x2a6a70); trees(w, sp, 26, 60, "palm", (x, z) => hyp(x + 170, z + 120) > 22); for (let i = 0; i < 16; i++) { const [a, b] = polar(i * 0.39, 24 + w.rand() * 14); palm(w, -170 + a, -120 + b, 1 + w.rand() * 0.4); } sp.take(-170, -120, 40);
    for (const [x, z, y] of [[-128, 146, 0], [186, -54, 70], [70, -190, 30]]) tent(w, x, z, 12, 7, 4, y, 0xa88a5a); crates(w, -96, 120, 7); crates(w, 48, 52, 7); crates(w, 140, -60, 8); for (const [x, z] of [[-90, 84], [-14, 60], [58, 56], [130, -90], [182, -70], [10, -180], [64, -190]]) light(w, x, z, 10); for (const [x, z, a] of [[-30, 40, 10], [-22, 48, 60], [116, -8, 30], [124, 0, 0], [70, -168, 50], [84, -164, 10]]) hedgehog(w, x, w.h(x, z), z, 1.6, a);
  },
});

const E6 = (() => { const g = 1.9, at = polar, S = at(g, 288), A = at(g, 192), B = at(g + 1.75, 126), D = at(g - 1.75, 126);
  return mk2("earth_r6", EA[5], {
    name: "산맥 요새", desc: "눈 덮인 산줄기 한가운데 박힌 요새다. 골짜기 하나로만 올라갈 수 있다", seed: 7206, ceil: 230, few: 0.8, real: "day", flat: "concrete", rc: 0x5a5248, env: { sky: { top: 0x34649c, horizon: 0xd0dae0, bottom: 0x8a9ca8 }, sunDir: [0.55, 0.44, 0.42], fog: { color: 0xbcc8d0, near: 260, far: 2200 } },
    say: ["지구에서 제일 단단한 곳이야. 골짜기로 올라가서 문부터 열자.", "여기만 되찾으면 집에 갈 수 있습니다. 끝까지 가죠."],
    road: [S, at(g, 240), A, at(g, 130), at(g, 86)], pads: [[...S, 32], [...A, 36], [...B, 36, 0], [...D, 36, 0], [0, 0, 92, 0]], spawn: S,
    pts: [pt([...A, "골짜기 관문", "flak", [[-32, -28], [30, 32], [-12, 30]], "heavytank shieldbot sniperbot tank"]), pt([...B, "동쪽 포대", "power", [[-26, 22], [28, -20], [30, 22]], "mortarbot mortarbot missiletank frigate"]), pt([...D, "서쪽 격납고", "armory", [[-28, -22], [28, 20], [24, -28]], "heavytank sniperbot aa destroyer"])],
    boss: { hp: 13500, x: 0, z: 0, fort: 1, rot: g, L: [lord("산맥의 군주"), ship("산맥의 모함 둥지", "b_hive", "cruiser", 2), fly("눈보라 거익", "b_manta", 5.5)] },
    build(w, K, sp) {
      rampart(w, K, sp, { g, R: 158, c: 0x7a7a78, gl: 0xffc890, every: 5, h: 23 });
      // 뒤쪽 산허리에 파고든 격납고 문
      for (const a of [g + PI - 0.5, g + PI, g + PI + 0.5]) { const [x, z] = at(a, 128), ry = Math.atan2(-x, -z) / DEG, y = w.h(x, z), F = frame(x, z, ry); w.box(x, y - 4, z, 40, 27, 16, 0x6a6c6e, { ry, mat: "std:concrete", tile: 6 }); w.box(x, y + 23, z, 43, 2.4, 19, IRON, { ry, mat: "std:panel", tile: 4 }); const [p, q] = F(0, 8.3); P(w, p, y, q, 28, 16, 0.6, 0x24282e, { ry, mat: "std:panel", tile: 4 }); P(w, p, y + 16.6, q, 30, 0.6, 1, 0xffc890, { ry, mat: "glow" }); for (const s of [-1, 1]) { const [m, n] = F(s * 17, 10); w.box(m, y - 2, n, 3.4, 20, 5, 0x5c5e60, { ry, mat: "std:concrete", tile: 4 }); } sp.take(x, z, 20); }
      for (const s of [-1, 1]) { berm(w, [at(g + s * 0.1, 240), at(g + s * 0.2, 230), at(g + s * 0.28, 216)], 5, 0x6e7060); const [x, z] = at(g + s * 0.2, 204); bunker(w, x, z, (g + PI / 2) * -57, 1.05, EC, 0x6e7060); } for (let i = 0; i < 9; i++) { const [x, z] = at(g + (i % 3 - 1) * 0.09, 252 + ((i / 3) | 0) * 9); hedgehog(w, x, w.h(x, z), z, 1.9, i * 37); }
      for (const a of [g + 1.15, g - 1.15]) { const [x, z] = at(a, 112); moor(w, K, x, z, 40, 0x6a6c70); sp.take(x, z, 10); } for (const a of [g + 2.35, g - 2.35]) { const [x, z] = at(a, 116); dish(w, x, w.h(x, z), z, 10, a * 57, 36, { ph: 8 }); } for (const [a, r] of [[g + 0.16, 154], [g - 0.16, 154], [g + 1.4, 98], [g - 1.4, 98], [g + 2.1, 104], [g - 2.1, 104]]) light(w, ...at(a, r), 13); crates(w, ...at(g + 2.02, 108), 7); crates(w, ...at(g - 2.02, 108), 7); trees(w, sp, 90, 300, "pine", (x, z, y) => hyp(x, z) > 215 && y < 60);
    }, no: (x, z) => hyp(x, z) < 192,
  }); })();
export const EARTH_MAPS = [E1, E2, E3, E4, E5, E6];

// ── 점령전 행성 자료 ──
const R = (L, A, X) => X.map(([k, need, force, d], i) => ({ k, nm: L[i].name, need, force, d, map: L[i].id, at: A[i] }));
export const MERCURY = { p: 0, half: 1600, h: mercH, base: [-1330, 330], ramp: [[0.045, 0.036, 0.03], [0.3, 0.24, 0.19], [0.96, 0.84, 0.66]], line: [0.95, 0.74, 0.42], ice: (X, Z) => 0.55 * blob(X, Z, MA[3], 40, 230), dark: () => 0, hot: (X, Z) => { const x = X - MA[2][0], z = Z - MA[2][1]; return sm(80, 30, PITQ(x, z)) * 0.8; }, R: R(MERC_MAPS, MA, [
  ["tank", [], "쾌속 전차", "분화구 사이로 가벼운 전차가 빠르게 돈다"], ["gun", [0], "절벽 포대", "땅이 식으며 솟은 절벽이다. 위에서 내려다보며 쏜다"], ["mine", [0], "광산 수비대", "낮의 열로 쇠를 녹이는 구덩이다"], ["city", [2], "방패 로봇", "거울 수백 장이 요새에 힘을 보낸다"], ["fort", [1, 3], "모든 부대", "산줄기 두 겹이 둘러싼 분지다. 이곳을 무너뜨리면 수성을 얻는다"]]) };
export const EARTH = { p: 2, half: 1600, h: earthH, base: [-1370, 240], ramp: [[0.008, 0.05, 0.13], [0.07, 0.26, 0.2], [0.72, 0.86, 0.66]], line: [0.35, 0.85, 0.95], ice: snowE, dark: (X, Z) => (shoreE(X, Z) < 0 ? 0.35 : 0), R: R(EARTH_MAPS, EA, [
  ["tank", [], "상륙 저지대", "빼앗긴 바닷가다. 여기에 먼저 발을 붙인다"], ["city", [0], "방패 로봇", "사람들이 아직 남아 있는 도시다"], ["gun", [0], "해안 포대", "바다를 건너는 배를 모두 쏜다"], ["ship", [1], "함선 전대", "빼앗긴 조선소에서 적함이 나온다"], ["mine", [2], "중전차", "적의 연료가 여기서 나간다"], ["fort", [3, 4, 1], "모든 부대", "산줄기 한가운데 박힌 요새다. 이곳을 무너뜨리면 지구를 되찾는다"]]) };
void glow;
