// 목성 · 토성 · 해왕성 — 점령전 지도의 땅과 지역 맵 (짓는 틀은 mars.js landKit, 소품은 planetkit.js)
//  · 목성: 땅이 없다. 구름 바다 위에 뜬 갑판을 다리로 이었다(landKit 의 deck) · 토성: 부서진 고리 얼음 위 두 곳, 뜬 갑판 세 곳
//  · 해왕성: 갈라진 얼음판. 틈 사이로 검푸른 바다가 보인다
import { fbm, sm } from "./canyon-terrain.js";
import { boulder, beam } from "./canyon-kit.js";
import { fuelTank, gasSphere, mast, hedgehog } from "./outpost-kit.js";
import { landKit, berm, bunker, crates, light } from "./mars.js";
import { P, lattice, wire, DEG } from "./region/rkit.js";
import { ring, octa } from "./moon-kit.js";
import { PI, EN, IRON, STEEL, frame, polar, hall, stack, columns, rack, crane, boxes, gun, warship, blimp, moor, decks, mist, skyRing, crystal, floater, rampart, smoke, dome, dish } from "./planetkit.js";

const hyp = Math.hypot, cl = (v, a, b) => (v < a ? a : v > b ? b : v), lerp = (a, b, k) => a + (b - a) * k;
const N = (X, Z, f, o = 0, n = 4) => fbm(X * f + 11 + o, Z * f + 7 + o, n) - 0.5, blob = (X, Z, c, r0, r1) => 1 - sm(r0, r1, hyp(X - c[0], Z - c[1]));
const mix = (a, b, k) => { let o = 0; for (const s of [16, 8, 0]) o |= Math.round(lerp((a >> s) & 255, (b >> s) & 255, cl(k, 0, 1))) << s; return o; };
const ramp = (R, k) => { k = cl(k, 0, 0.9999) * (R.length - 1); const i = k | 0; return mix(R[i], R[i + 1], k - i); }, mul = (c, k) => { let o = 0; for (const s of [16, 8, 0]) o |= Math.min(255, Math.round(((c >> s) & 255) * k)) << s; return o; };
const pt = ([x, z, nm, site, tur, u, hi]) => ({ x, z, nm, site, tur, u: u.split(" "), hi });
const mech = (nm, def, hp = 1.4, scale = 1.8) => ({ unit: "mech", hp, scale, type: "ground", def, nm }), crawl = (nm, def, hp = 5.2, scale = 1.9) => ({ unit: "heavytank", hp, scale, type: "ground", def, nm }), ship = (nm, def, unit = "destroyer", hp = 2.2) => ({ unit, hp, type: "ship", def, nm }), fly = (nm, def, hp = 5) => ({ bot: "gunship", hp, type: "air", def, nm });
const lord = (nm) => ({ unit: "titan", hp: 1.05, scale: 4.6, type: "ground", def: "lord_g", nm });
// 갑판 맵의 뼈대: P 갑판들, L 이어 줄 짝(반폭), road 는 갑판 가운데를 잇는다. 진지 자리는 갑판 가운데에서 비켜 세운다
const deckMap = (P, L, sink, amp) => ({ pads: P.map(([x, z, r]) => [x, z, r]), g: { grade: false, sink, amp, deck: { P, B: L.map(([a, b, w0 = 9]) => { const hw = w0 + 4; const p = P[a], q = P[b], d = hyp(q[0] - p[0], q[1] - p[1]), ux = (q[0] - p[0]) / d, uz = (q[1] - p[1]) / d; return [[p[0] + ux * (p[2] - 8), p[1] + uz * (p[2] - 8), p[3]], [q[0] - ux * (q[2] - 8), q[1] - uz * (q[2] - 8), q[3]], hw]; }) } } });

// ═════════════ 목성 ═════════════
const JA = [[-1080, 520], [-420, 980], [-500, -260], [560, 900], [880, -760], [620, 120]], JV = JA[5];
export function jupH(X, Z) {
  const w = 90 * N(X, Z, 0.0026, 3, 4) + 40 * Math.sin(X * 0.0045 + Z * 0.002), dx = X - JV[0], dz = (Z - JV[1]) * 1.2, q = hyp(dx, dz), a = Math.atan2(dz, dx), v = 1 - sm(330, 660, q);
  let y = 34 * Math.sin((Z + w) * 0.0145) + 12 * Math.sin((Z + w * 1.6) * 0.047) + N(X, Z, 0.009, 8, 4) * 26; const s = 12 * Math.sin(a * 2 + q * 0.034) + 6 * Math.sin(a * 3 - q * 0.05);
  y = lerp(y, 14 + s - 56 * Math.exp(-((q / 210) ** 2)), v); return y + 150 * Math.exp(-(((q - 520) / 88) ** 2));
}
const JC = [0x6a3a24, 0x9a5c38, 0xc88a5a, 0xe4bc8e, 0xf4e2c6];
const jupCol = (X, y, Z, sl) => { const w = 90 * N(X, Z, 0.0026, 3, 4) + 40 * Math.sin(X * 0.0045 + Z * 0.002), n = fbm(X * 0.012, Z * 0.012, 4); let k = 0.52 + 0.3 * Math.sin((Z + w) * 0.0145) + 0.14 * Math.sin((Z + w * 1.6) * 0.047) + (n - 0.5) * 0.5; const q = hyp(X - JV[0], (Z - JV[1]) * 1.2); let c = ramp(JC, k); const v = 1 - sm(300, 640, q); if (v > 0) c = mix(c, ramp([0x7a2a1a, 0xb24a2c, 0xd8804e, 0xeec09a], 0.5 + 0.4 * Math.sin(q * 0.04 + Math.atan2(Z - JV[1], X - JV[0]) * 2) + (n - 0.5) * 0.5), v * 0.85); return mix(c, 0x8a5438, sm(0.2, 0.6, sl) * 0.4); };
const JD = { real: "desert", road: 0x4a4c52, rtint: "1.02, 0.98, 0.94", tint: "1.05, 1.02, 0.98", rocks: [0x6a6660], env: { noWind: true, sky: { top: 0x8a5638, horizon: 0xf0cca0, bottom: 0xb07850 }, sunDir: [0.5, 0.5, 0.46], sunColor: 0xffe8c8, sun: 2.7, hemi: 0.8, hemiSky: 0xf4dcc0, hemiGround: 0xa07858, cloud: 0.6, cloudLit: 0xfceacc, cloudDark: 0xc08a60, fog: { color: 0xe4bc90, near: 260, far: 1900 }, exposure: 1.0, horizonGlow: 0xa06a3c } };
const mj = landKit(jupH, jupCol, JD), JT = { c: 0x4c4a4c, t: 0x64625f, l: 0xffb070 }, MC = 0xf0d0a8;
const lamps = (w, L, h = 11) => { for (const [x, z] of L) light(w, x, z, h); };

const J1P = [[-238, 168, 36, 0], [-124, 104, 46, 0], [18, 50, 56, 6], [152, -48, 48, 4], [28, -196, 58, 12], [-176, -36, 30, -4], [96, 176, 32, 10], [246, 60, 30, 8]];
const J1 = mj("jup_r1", JA[0], {
  name: "구름 부두", desc: "구름 위에 띄운 부두다. 순찰 함선이 여기서 기름을 채우고 나간다", seed: 7601, ceil: 230, ...deckMap(J1P, [[0, 1, 10], [1, 2, 10], [2, 3, 10], [3, 4, 10], [1, 5, 7], [2, 6, 7], [3, 7, 7]], 34, 0.5),
  say: ["여긴 땅이 없어. 구름 아래로 내려가면 바로 올라와.", "묶여 있는 배부터 치세요. 떠오르면 위를 빼앗깁니다."], road: J1P.slice(0, 5).map((p) => [p[0], p[1]]), spawn: [-238, 168],
  pts: [pt([-124, 104, "급유 갑판", "fuel", [[-28, -14], [26, 20]], "frigate aa tank"]), pt([18, 50, "하역 갑판", "dock", [[-36, 20], [36, 22], [20, -36]], "frigate tank missiletank aa"]), pt([152, -48, "관제 갑판", "radar", [[-30, 18], [28, 22], [18, -30]], "destroyer frigate sniperbot"])],
  boss: { hp: 8200, x: 28, z: -196, L: [ship("구름 위의 모함", "n_blimp", "cruiser", 1.9), fly("구름 폭격기", "n_wing")] },
  build(w, K, sp) {
    decks(w, K, { P: J1P, B: this.g.deck.B }, JT); mist(w, -22, MC, 0.5);
    for (const [x, z, h, a, L, r] of [[-176, -36, 40, 200, 84, 9.5], [96, 176, 44, 60, 78, 9], [246, 60, 42, 120, 84, 9.5]]) { const y = moor(w, K, x, z, h), F = frame(x, z, a), [u, v] = F(0, L * 0.5 + 5); blimp(w, u, y + 1, v, a, L, r, 0x9a7a5c); }
    for (const [x, z, a] of [[-52, 150, 66], [92, 104, 40], [104, -146, 128], [-56, -20, 20]]) warship(w, K, x, 0, z, a, 80, { c: 0x544840 }); for (const [x, z, a] of [[-16, 82, 200], [56, 72, 130]]) crane(w, K, x, z, a, 28, 34, 0x7a4a2c);
    { const x = 170, z = -24, y = w.h(x, z); w.box(x, y - 1, z, 12, 32, 12, 0x7a7670, { mat: "std:panel", tile: 5 }); octa(w, x, y + 31, z, 11, 6, IRON, { mat: "std:panel" }); w.cyl(x, y + 32.6, z, 10.6, 2.6, 0xffd098, { mat: "glow", col: false }); mast(w, K, x, y + 37, z, 14, { light: EN }); dish(w, 124, w.h(124, -70), -70, 9, 200, 34, { ph: 8 }); }
    for (const [x, z] of [[-146, 78], [-156, 92], [-138, 130]]) fuelTank(w, K, x, w.h(x, z) - 0.5, z, 5.4, 11, 0x8a8278); gasSphere(w, K, -98, w.h(-98, 76), 76, 6); boxes(w, 34, 14, 20, 2, 3, 3); boxes(w, 2, -176, 80, 2, 3, 2); crates(w, -8, 34, 7); crates(w, 140, -24, 6); crates(w, 54, -222, 7); hall(w, -6, -220, 60, 26, 14, 9, { c: 0x5c5a58 });
    lamps(w, [[-220, 148], [-96, 126], [-10, 62], [58, 30], [128, -58], [172, -74], [4, -166], [60, -178]]);
  },
});

const J2P = [[-240, 150, 36, 0], [-128, 116, 46, 4], [6, 74, 52, 0], [156, 4, 48, 6], [70, -170, 60, 2], [-86, -46, 36, 10], [60, 200, 28, 6]];
const J2 = mj("jup_r2", JA[1], {
  name: "가스 채취장", desc: "긴 관으로 구름을 빨아올린다. 둥근 가스 탱크가 갑판마다 매달려 있다", seed: 7602, ceil: 230, ...deckMap(J2P, [[0, 1, 10], [1, 2, 10], [2, 3, 10], [3, 4, 10], [1, 5, 7], [5, 4, 7], [2, 6, 7]], 36, 0.5),
  say: ["흡입관 근처는 바람이 세. 너무 가까이 붙지 마.", "둥근 탱크 뒤에 포격 로봇이 숨었습니다."], road: J2P.slice(0, 5).map((p) => [p[0], p[1]]), spawn: [-240, 150],
  pts: [pt([-128, 116, "압축기 갑판", "power", [[-28, 18], [26, 22]], "tank mortarbot aa"]), pt([6, 74, "흡입관 갑판", "mine", [[-34, 18], [34, 22], [22, -34]], "heavytank mortarbot mortarbot frigate"]), pt([156, 4, "저장 갑판", "fuel", [[-30, -18], [28, 20], [14, -32]], "heavytank mortarbot missiletank aa"])],
  boss: { hp: 8800, x: 70, z: -170, L: [ship("가스 먹는 군체", "n_swarm"), crawl("채취장의 공성 기지", "b_forge", 5)] },
  build(w, K, sp) {
    decks(w, K, { P: J2P, B: this.g.deck.B }, { ...JT, t: 0x6a6258 }); mist(w, -24, MC, 0.55);
    // 흡입관: 갑판 가장자리에서 구름 속으로 내려가는 굵은 관과 나팔 주둥이
    for (const [x, z, r, y] of [[6, 132, 7, 0], [-52, 60, 6, 0], [58, 108, 6, 0], [-86, -92, 7, 10], [212, 14, 7, 6], [136, -178, 7, 2], [6, -196, 6, 2]]) { w.pipe(x, y + 14, z, x, y - 62, z, r, 0x7a5a42, { mat: "std:panel", tile: 5 }); w.cyl(x, y - 66, z, r * 2, 14, 0x5a4638, { rt: r, mat: "std:panel", tile: 5, col: false }); for (let i = 0; i < 6; i++) w.cyl(x, y + 6 - i * 10, z, r + 0.9, 1, IRON, { col: false }); w.cyl(x, y + 13, z, r + 1, 3, 0x4a4440, { mat: "std:panel", tile: 3 }); K.blink.add(x, y + 17, z, EN, 0.5, x & 1); const cx = J2P.reduce((b, p) => (hyp(p[0] - x, p[1] - z) < hyp(b[0] - x, b[1] - z) ? p : b)); const k = (cx[2] - 12) / hyp(cx[0] - x, cx[1] - z), tx = lerp(cx[0], x, k), tz = lerp(cx[1], z, k); w.pipe(x, y + 12, z, tx, y + 12, tz, r * 0.5, 0x7a5a42, { mat: "std:panel", tile: 3 }); w.pipe(tx, y + 12, tz, tx, w.h(tx, tz), tz, r * 0.5, 0x7a5a42, { mat: "std:panel", tile: 3 }); }
    // 매달린 가스 풍선
    for (const [x, y, z, r] of [[-190, 46, 60, 17], [110, 52, 92, 19], [232, 58, -70, 18], [-20, 48, -110, 17], [-60, 60, 190, 18]]) { w.sph(x, y, z, r, 0xb08a5c, { mat: "std:panel" }); for (const p of [0, 60, 120]) ring(w, x, y, z, r * 1.01, 0.4, 0x6a4a34, { yaw: p, col: false, seg: 28 }); w.cyl(x, y - r - 4, z, 3, 5, IRON, { col: false }); const q = J2P.reduce((b, p) => (hyp(p[0] - x, p[1] - z) < hyp(b[0] - x, b[1] - z) ? p : b)), k = (q[2] - 5) / hyp(q[0] - x, q[1] - z); beam(w, [x, y - r - 3, z], [lerp(q[0], x, k), q[3], lerp(q[1], z, k)], 0.35, 0x2a2826, { col: false }); }
    columns(w, K, -114, 84, 4, { h: 24 }); columns(w, K, 26, 46, 5, { h: 30 }); for (const [x, z] of [[176, 26], [186, 8], [172, -20]]) gasSphere(w, K, x, w.h(x, z), z, 6.4); for (const [x, z] of [[-104, 138], [-116, 148]]) fuelTank(w, K, x, w.h(x, z) - 0.5, z, 5, 10, 0x8a7a68); hall(w, -74, -40, 30, 28, 16, 10, { c: 0x5e564e }); hall(w, 92, -202, 100, 30, 16, 10, { c: 0x5e564e }); crates(w, -110, 96, 6); crates(w, -14, 100, 7); crates(w, 134, 24, 7); crates(w, 40, -150, 7);
    lamps(w, [[-222, 130], [-150, 128], [-26, 54], [40, 90], [130, -12], [180, 30], [40, -190], [100, -146]]);
  },
});

const J3P = [[-240, 170, 34, 0], [-140, 96, 42, 6], [-20, 60, 34, 14], [70, 10, 44, 18], [180, -56, 40, 26], [90, -180, 54, 22], [-70, -70, 32, 24], [168, 110, 30, 24], [-190, -40, 28, 16]];
const J3 = mj("jup_r3", JA[2], {
  name: "번개 띠", desc: "번개를 모으는 탑 사이에 포대를 세웠다. 갑판이 계단처럼 높아진다", seed: 7603, ceil: 250, ...deckMap(J3P, [[0, 1, 9], [1, 2, 9], [2, 3, 9], [3, 4, 9], [4, 5, 9], [2, 6, 6], [3, 7, 6], [1, 8, 6]], 38, 0.7),
  env: { sky: { top: 0x3a2c34, horizon: 0xb08a72, bottom: 0x5a4238 }, sun: 2.2, hemi: 0.95, cloud: 0.85, cloudLit: 0xc0a088, cloudDark: 0x4a3a3c, fog: { color: 0x9a7864, near: 230, far: 1600 }, horizonGlow: 0x6a4a3a, exposure: 1.12 },
  say: ["탑 꼭대기 구슬에 전기가 모여 있어. 부딪히면 큰일 나.", "포대가 위로 갈수록 높습니다. 아래에서 올려 치세요."], road: J3P.slice(0, 6).map((p) => [p[0], p[1]]), spawn: [-240, 170],
  pts: [pt([-140, 96, "아래 포대", "flak", [[-26, -16], [24, 20]], "sniperbot aa tank"]), pt([70, 10, "축전 갑판", "power", [[-28, 20], [28, 22], [18, -28]], "sniperbot sniperbot mortarbot tank"]), pt([180, -56, "꼭대기 포대", "flak", [[-26, 18], [26, 16], [-14, -28]], "sniperbot missiletank aa sniperbot"])],
  boss: { hp: 8800, x: 90, z: -180, L: [ship("번개 모으는 고리", "n_gyro"), fly("뇌운 거익", "b_manta")] },
  build(w, K, sp) {
    decks(w, K, { P: J3P, B: this.g.deck.B }, { c: 0x3e4048, t: 0x565860, l: 0x9fc8ff, H: 34 }); mist(w, -20, 0xc8a890, 0.55, { v: 1.6 });
    const T = []; const rod = (x, z, h) => { const y = w.h(x, z); lattice(w, x, y - 1, z, h * 0.62, 4.6, 0x5a5e66); for (let i = 0; i < 6; i++) w.cyl(x, y + h * (0.6 + i * 0.055), z, 3.6 - i * 0.36, 0.9, i % 2 ? 0x8a6a4a : 0x4a4e56, { col: i === 0 }); beam(w, [x, y + h * 0.6, z], [x, y + h, z], 0.9, 0x9a7a54); w.sph(x, y + h + 1.6, z, 2.4, 0xa8ccff, { mat: "glow" }); T.push([x, y + h, z]); sp.take(x, z, 7); };
    for (const [x, z, h] of [[-164, 76, 44], [-116, 122, 40], [-28, 36, 46], [-6, 82, 40], [98, 34, 52], [44, -14, 48], [204, -76, 50], [156, -34, 46], [-70, -70, 60], [168, 110, 60], [-190, -40, 58], [58, -204, 46], [124, -208, 50]]) rod(x, z, h); for (const [a, b] of [[0, 10], [1, 3], [2, 8], [4, 9], [5, 8], [6, 7], [7, 9], [3, 4], [11, 12]]) wire(w, T[a], T[b], 9, 0x3a3e48, 9);
    for (const [x, z, a] of [[-190, -58, 200], [-84, -90, 200], [186, 124, 60], [212, -48, 90], [-120, 72, 300]]) gun(w, K, x, z, a, 0.8, 0x5a5c62, 22); for (let i = 0; i < 6; i++) { const a = i * 1.05; const [x, z] = polar(a, 15); w.cyl(74 + x, w.h(74, 26) - 0.5, 26 + z * 0.6, 2.6, 9, 0x5a5e66, { mat: "std:panel", tile: 3 }); w.cyl(74 + x, w.h(74, 26) + 8.4, 26 + z * 0.6, 2.7, 0.7, 0xa8ccff, { mat: "glow", col: false }); }
    dish(w, 152, w.h(152, -80), -80, 8, 200, 34, { ph: 7 }); crates(w, -152, 116, 6); crates(w, 88, -14, 6); crates(w, 66, -160, 7); lamps(w, [[-222, 152], [-136, 70], [-30, 80], [46, 28], [160, -70], [70, -150], [118, -160]], 10);
  },
});

const J4P = [[-246, 160, 36, 0], [-130, 110, 54, 0], [24, 62, 72, 0], [176, -30, 58, 0], [44, -178, 70, 0], [-110, -60, 48, 0]];
const J4 = mj("jup_r4", JA[3], {
  name: "떠 있는 공장", desc: "함선 장갑을 찍어내는 공장이다. 넓은 갑판 위에 공장동이 빽빽하다", seed: 7604, ceil: 230, ...deckMap(J4P, [[0, 1, 11], [1, 2, 13], [2, 3, 13], [3, 4, 12], [1, 5, 10], [5, 4, 10], [2, 4, 9]], 32, 0.45),
  env: { sky: { top: 0x7a5038, horizon: 0xe0b48a, bottom: 0x9a6a4a }, fog: { color: 0xd4a87e, near: 230, far: 1700 } },
  say: ["공장동 사이 골목이 좁아. 속도 줄이고 꺾어.", "방패 로봇이 문 앞마다 서 있습니다. 지붕을 넘어 뒤로 가세요."], road: [[-246, 160], [-130, 110], [-40, 84], [24, 62], [110, 14], [176, -30], [120, -100], [44, -178]], spawn: [-246, 160],
  pts: [pt([-130, 110, "압연 공장", "armory", [[-32, 20], [30, 26]], "shieldbot tank aa"]), pt([24, 62, "조립 공장", "power", [[-44, 24], [44, 26], [26, -46]], "shieldbot shieldbot mortarbot tank"]), pt([176, -30, "도장 공장", "fuel", [[-36, 20], [34, 24], [20, -38]], "shieldbot heavytank mortarbot sniperbot"])],
  boss: { hp: 9600, x: 44, z: -178, L: [mech("공장의 방패 기사", "n_knight", 1.5, 1.9), ship("떠 있는 모함 둥지", "b_hive", "cruiser", 1.9)] },
  build(w, K, sp) {
    decks(w, K, { P: J4P, B: this.g.deck.B }, { c: 0x46423e, t: 0x5e5a54, l: 0xff9a50, H: 32 }); mist(w, -24, MC, 0.55);
    for (const [x, z, a, L, W, H] of [[-158, 88, 66, 38, 20, 13], [-108, 142, 66, 38, 18, 12], [-6, 24, 20, 48, 24, 18], [58, 100, 110, 46, 22, 16], [-14, 104, 60, 30, 18, 12], [46, 12, 20, 28, 16, 12], [202, -4, 40, 40, 20, 14], [200, -68, 40, 26, 16, 11], [6, -206, 80, 44, 22, 15], [88, -200, 120, 44, 22, 15], [-124, -76, 30, 44, 22, 14], [-92, -36, 30, 36, 18, 12]]) { hall(w, x, z, a, L, W, H, { c: 0x5c554e, g: 0xff9a50 }); sp.take(x, z, 20); }
    for (const [x, z, h] of [[-36, 62, 52], [-42, 42, 46], [84, 74, 56], [150, 2, 46], [224, -28, 50], [-138, -44, 48], [98, -162, 54]]) { stack(w, K, x, z, 3, h, 0x6a5a4e); } smoke(w, [[-36, 52, 62, 4, 70, 5, 0x5a4a42], [84, 56, 74, 4, 70, 5, 0x5a4a42], [224, 50, -28, 4, 70, 5, 0x5a4a42]]);
    // 장갑판 더미와 조립 중인 배
    for (const [x, z] of [[-128, 80], [30, 34], [196, -58], [20, -150]]) for (let i = 0; i < 8; i++) { const y = w.h(x, z) + (i >> 1) * 0.9; w.box(x + (i & 1) * 7, y, z, 6.4, 0.7, 9, i % 3 ? 0x7a7c80 : 0x6a5a4c, { ry: 4 * i, mat: "metal" }); } warship(w, K, 100, 34, -70, 128, 86, { c: 0x5a4c42 }); for (const s of [-24, 24]) { const F = frame(100, -70, 128), [x, z] = F(0, s); for (const q of [-13, 13]) { const [a, b] = F(q, s); w.box(a, -10, b, 2, 62, 2, 0x5a5650, { mat: "std:panel", tile: 3 }); } w.box(x, 50, z, 30, 2.4, 3, 0x6a645c, { ry: 128, mat: "std:panel", tile: 3 }); } crane(w, K, 126, 32, 210, 34, 46, 0x7a4a2c); rack(w, [[-96, 98], [-60, 86]], 8, 0x7a5a3a); rack(w, [[60, 62], [98, 30], [140, 0]], 8, 0x7a5a3a);
    crates(w, -146, 124, 7); crates(w, 44, 84, 7); crates(w, 186, 4, 7); lamps(w, [[-226, 140], [-104, 98], [0, 78], [48, 46], [150, -36], [186, -10], [30, -160], [66, -156]], 12);
  },
});

const J5P = [[-250, 120, 36, 0], [-150, 70, 44, 0], [-20, 40, 48, 4], [120, 14, 46, 8], [210, -110, 40, 12], [60, -170, 58, 8], [-90, -110, 38, 2]];
const J5 = mj("jup_r5", JA[4], {
  name: "폭풍 정박지", desc: "바람막이 뒤에 전함들이 줄지어 떠 있다. 줄 하나를 끊을 때마다 한 척이 덜 나온다", seed: 7605, ceil: 250, ...deckMap(J5P, [[0, 1, 10], [1, 2, 10], [2, 3, 10], [3, 4, 9], [3, 5, 10], [2, 6, 7], [6, 5, 7]], 36, 0.6),
  env: { sky: { top: 0x54404a, horizon: 0xd0a080, bottom: 0x7a5444 }, sun: 2.4, hemi: 0.9, cloud: 0.8, cloudDark: 0x6a4c48, fog: { color: 0xb88c70, near: 240, far: 1700 }, exposure: 1.06 },
  say: ["전함 배 밑으로 지나가. 포가 아래로는 안 숙여져.", "바람막이 위는 돌풍입니다. 갑판 높이로 날면 괜찮아요."], road: [[-250, 120], [-150, 70], [-20, 40], [120, 14], [92, -80], [60, -170]], spawn: [-250, 120],
  pts: [pt([-150, 70, "계류 갑판", "dock", [[-28, 16], [26, -22]], "frigate frigate aa"]), pt([-20, 40, "탄약 갑판", "armory", [[-32, 20], [32, 20], [16, -32]], "destroyer frigate tank missiletank"]), pt([120, 14, "전대 지휘소", "relay", [[-30, 18], [30, 20], [22, -30]], "destroyer destroyer sniperbot aa"])],
  boss: { hp: 10400, x: 60, z: -170, L: [ship("폭풍 속의 원반", "b_halo", "cruiser", 2.1), ship("정박지의 모함 둥지", "b_hive", "cruiser", 1.9)] },
  build(w, K, sp) {
    decks(w, K, { P: J5P, B: this.g.deck.B }, { c: 0x42444c, t: 0x5a5c62, l: 0xffb880, H: 30 }); mist(w, -22, 0xe0b898, 0.55, { v: 2 });
    for (const [x, y, z, a, L] of [[-96, 6, 142, 78, 110], [30, 12, 120, 78, 120], [156, 18, 92, 78, 116], [-170, 4, -30, 78, 96], [150, 26, -196, 60, 110], [-30, 10, -200, 78, 104], [262, 24, -20, 20, 100]]) warship(w, K, x, y, z, a, L, { c: 0x4a4644 }); for (const [x, z, h] of [[-128, 100, 30], [0, 78, 32], [138, 48, 32], [-176, 46, 28]]) { const y = moor(w, K, x, z, h, 0x5a5c62); void y; sp.take(x, z, 9); }
    // 바람막이: 북쪽을 두른 높은 판벽
    for (let i = 0; i < 17; i++) { const a = -2.62 + i * 0.128, [x, z] = polar(a, 288), ry = -a / DEG; w.box(x, -40, z, 5, 108 + 10 * Math.sin(i * 1.3), 35, i % 2 ? 0x565860 : 0x4c4e56, { ry, mat: "std:panel", tile: 8 }); const [p, q] = polar(a, 283); w.box(p, -40, q, 6, 96, 4, 0x3c3e44, { ry, col: false, mat: "std:panel", tile: 4 }); P(w, ...((e) => [e[0], 30, e[1]])(polar(a, 285)), 0.4, 1, 22, 0xffb880, { ry, mat: "glow" }); if (i % 4 === 0) K.blink.add(x, 80, z, EN, 0.6, i & 1); }
    hall(w, -30, 64, 80, 26, 14, 9, { c: 0x5a5c62 }); hall(w, 34, -198, 60, 30, 16, 11, { c: 0x5a5c62 }); dish(w, 140, w.h(140, -8), -8, 10, 180, 34, { ph: 9 }); dish(w, 206, w.h(206, -124), -124, 10, 120, 34, { ph: 9 }); gun(w, K, 222, -98, 60, 0.8, 0x5a5c62, 18); gun(w, K, -104, -128, 200, 0.8, 0x5a5c62, 18); boxes(w, 4, 16, 10, 2, 3, 3); crates(w, -132, 50, 7); crates(w, 100, 34, 7); crates(w, 88, -150, 8); lamps(w, [[-232, 104], [-170, 84], [-44, 30], [6, 56], [100, -8], [146, 22], [40, -140], [84, -190]], 11);
  },
});

const fortDeck = (g, R0 = 172, y = 0) => [[...polar(g, 292), 34, y - 6], [...polar(g, 222), 42, y - 2], [0, 0, R0, y]];
const J6 = (() => { const g = 2.5, at = polar, D3 = fortDeck(g), S = at(g, 292), A = at(g, 222), B = at(g + 1.75, 118), D = at(g - 1.75, 118);
  return mj("jup_r6", JA[5], {
    name: "붉은 눈 요새", desc: "큰 소용돌이 한가운데 떠 있는 요새다. 구름 벽이 사방을 두르고 있다", seed: 7606, ceil: 240, ...deckMap(D3, [[0, 1, 11], [1, 2, 13]], 14, 0.62),
    env: { sky: { top: 0x5a2c24, horizon: 0xe08a5c, bottom: 0x8a3c28 }, sunDir: [0.52, 0.5, 0.44], sunColor: 0xffd8b0, sun: 2.7, hemi: 0.9, hemiSky: 0xf0b490, hemiGround: 0x9a5038, cloudLit: 0xf4b48a, cloudDark: 0x8a4030, fog: { color: 0xc46c48, near: 260, far: 1800 }, exposure: 1.1, horizonGlow: 0xa04a28 },
    say: ["소용돌이 안쪽은 오히려 조용해. 여기서 끝내자.", "다리 하나로만 이어져 있습니다. 관문부터 비워야 해요."], road: [S, A, at(g, 150), at(g, 86)], spawn: S,
    pts: [pt([...A, "다리 관문", "flak", [[-26, -18], [24, 20], [-10, 26]], "tank shieldbot sniperbot frigate"]), pt([...B, "북쪽 포대", "power", [[-26, 22], [28, -20], [30, 22]], "mortarbot mortarbot missiletank frigate"]), pt([...D, "남쪽 격납고", "armory", [[-28, -22], [28, 20], [24, -28]], "heavytank sniperbot aa destroyer"])],
    boss: { hp: 14500, x: 0, z: 0, fort: 1, rot: g, L: [lord("붉은 눈의 군주"), ship("소용돌이의 모함 둥지", "b_hive", "cruiser", 2), fly("붉은 구름 거익", "b_manta", 5.5)] },
    build(w, K, sp) {
      decks(w, K, { P: D3, B: this.g.deck.B }, { c: 0x40383a, t: 0x5a5250, l: 0xff8a50, H: 46 }); mist(w, -20, 0xe89a70, 0.55, { v: 2.4 }); rampart(w, K, sp, { g, R: 158, c: 0x625a58, gl: 0xff8a50, every: 5, h: 20, gap: 0.24 });
      for (let i = 0; i < 6; i++) { const a = g + 0.7 + i * 0.93, [x, z] = at(a, 128); if (hyp(x - B[0], z - B[1]) < 44 || hyp(x - D[0], z - D[1]) < 44) continue; const y = w.h(x, z); w.cyl(x, y - 1, z, 7, 44, 0x4a4244, { rt: 4.4, mat: "std:panel", tile: 5 }); w.cyl(x, y + 43, z, 7, 3, IRON, { mat: "std:panel", tile: 3 }); w.cyl(x, y + 46, z, 3.6, 5, 0xff9a60, { mat: "glow" }); K.blink.add(x, y + 54, z, EN, 0.6, i & 1); sp.take(x, z, 9); }
      for (const a of [g + 2.35, g - 2.35]) { const [x, z] = at(a, 118); dish(w, x, w.h(x, z), z, 10, a * 57, 36, { ph: 8 }); } for (const [x, z, a] of [[...at(g + 1.2, 236), 40], [...at(g - 1.2, 236), 200], [...at(g + PI, 240), 120]]) warship(w, K, x, 10, z, a, 100, { c: 0x4c4040 }); for (const s of [-1, 1]) { const [x, z] = at(g + s * 0.11, 206); bunker(w, x, z, (g + PI / 2) * -57, 0.8, 0x5e5654, 0x4a4244); } for (let i = 0; i < 6; i++) { const [x, z] = at(g + (i % 3 - 1) * 0.07, 252 + ((i / 3) | 0) * 7); hedgehog(w, x, w.h(x, z), z, 1.5, i * 37); }
      for (const [a, r] of [[g + 0.12, 148], [g - 0.12, 148], [g + 1.4, 92], [g - 1.4, 92], [g + 2.1, 98], [g - 2.1, 98]]) light(w, ...at(a, r), 13); crates(w, ...at(g + 2.02, 100), 7); crates(w, ...at(g - 2.02, 100), 7);
    },
  }); })();
export const JUP_MAPS = [J1, J2, J3, J4, J5, J6];

// ═════════════ 토성 ═════════════
const SA = [[-1100, 300], [-300, 900], [-360, -240], [760, 620], [240, -820]];
const hexq = (x, z) => Math.max(Math.abs(x), Math.abs(x * 0.5 + z * 0.866), Math.abs(x * 0.5 - z * 0.866));
const SPIT = (x, z) => Math.max(Math.abs((x - 20) * 0.94 + z * 0.18) / 1.5, Math.abs(z * 0.96 - (x - 20) * 0.18)) + 10 * N(x, z, 0.014, 30, 3);
export function satH(X, Z) {
  const w = 60 * N(X, Z, 0.002, 4, 3); let y = 20 * Math.sin((Z + w) * 0.0125) + 8 * Math.sin((Z + w) * 0.041) + N(X, Z, 0.01, 2, 3) * 14; const r = Z + X * 0.42 + 160; y += 60 * Math.exp(-((r / 74) ** 2)) * (0.72 + 1.2 * Math.abs(N(X, Z, 0.03, 8, 3))) * sm(-500, 100, X);
  // 떨어진 고리 조각 둘: 얼음 땅. 금이 가고 층이 졌다
  for (const c of [SA[0], SA[1]]) { const m = 1 - sm(330, 520, hyp(X - c[0], Z - c[1])); if (m > 0) { const a = Math.abs(N(X, Z, 0.0046, 6, 4)), b = N(X, Z, 0.009, 33, 3); let t = 34 + 30 * Math.max(0, b) * 2 + (Math.floor((b + 0.5) * 7) % 2 ? 5 : 0) + N(X, Z, 0.02, 3, 3) * 8 - 46 * (1 - sm(0.006, 0.026, a)); if (c === SA[1]) { const q = SPIT(X - c[0], Z - c[1]); if (q < 150) { const k = cl((q - 62) / 62, 0, 1) * 2, s = (Math.floor(k) + sm(0.55, 1, k % 1)) / 2; t = q < 124 ? -8 + 44 * s : lerp(36, t, sm(124, 150, q)); } } y = lerp(y, t, m); } }
  const q = hexq(X - SA[4][0], Z - SA[4][1]); y = lerp(y, 10 + 6 * Math.sin(q * 0.09), 1 - sm(420, 520, q)); y += 150 * Math.exp(-(((q - 372) / 46) ** 2)) + 40 * Math.exp(-(((q - 236) / 26) ** 2)); return y;
}
const SC = [0x8a6c3c, 0xb08e54, 0xd0b27a, 0xe6d2a2, 0xf6ecd0], SI = [0x5a7084, 0x8ea6b6, 0xbcccd4, 0xdce6ea, 0xf4f8fa];
const satCol = (X, y, Z, sl) => { const w = 60 * N(X, Z, 0.002, 4, 3), n = fbm(X * 0.014, Z * 0.014, 4); let c = ramp(SC, 0.55 + 0.25 * Math.sin((Z + w) * 0.0125) + 0.12 * Math.sin((Z + w) * 0.041) + (n - 0.5) * 0.5); const m = Math.max(1 - sm(330, 500, hyp(X - SA[0][0], Z - SA[0][1])), 1 - sm(330, 500, hyp(X - SA[1][0], Z - SA[1][1]))); if (m > 0) { let i = mul(ramp(SI, (y + 16) / 84), 0.84 + 0.3 * n); if (sl > 0.16) i = mix(i, 0x7e8c9a, sm(0.16, 0.5, sl) * 0.75); c = mix(c, i, m); } return c; };
const SR = [0xb8c8d2, 0xd8e2e8, 0x94a8b6, 0xeaf0f2];
const SD = { real: "desert", grade: true, road: 0x7a7468, rc: 0x7a7468, rtint: "0.98, 1.0, 1.04", tint: "1.02, 1.01, 0.98", rocks: SR, env: { noWind: true, sky: { top: 0x6a5634, horizon: 0xf0dcac, bottom: 0xb89a62 }, sunDir: [0.52, 0.48, 0.45], sunColor: 0xfff0d0, sun: 2.7, hemi: 0.78, hemiSky: 0xf4e6c4, hemiGround: 0xa08c60, cloud: 0.35, cloudLit: 0xfcf0d0, cloudDark: 0xc0a468, fog: { color: 0xe2cc98, near: 270, far: 2000 }, exposure: 1.0, horizonGlow: 0x9a7e44 } };
const ms = landKit(satH, satCol, SD), ST = { c: 0x5a564c, t: 0x74705f, l: 0xffdc98 }, SM = 0xf6e6c0, IC = 0x9c9a92;
const drift = (w, n, y0, y1, r0, r1, R0 = 60, R1 = 300, no = () => false) => { for (let i = 0; i < n; i++) { const a = w.rand() * 6.28, d = R0 + w.rand() * (R1 - R0), x = Math.cos(a) * d, z = Math.sin(a) * d; if (no(x, z)) continue; floater(w, x, y0 + w.rand() * (y1 - y0), z, r0 + w.rand() * (r1 - r0), SR); } };

const S1 = ms("sat_r1", SA[0], {
  name: "고리 파편 지대", desc: "부서진 고리 조각이다. 떠다니는 얼음덩이마다 포가 숨어 있다", seed: 7701, few: 0.6, ceil: 220, real: "snow", flat: "concrete", rocks: SR, tint: "1.0, 1.03, 1.08", env: { hemi: 0.95, hemiSky: 0xe4ecf4, hemiGround: 0xa8b0b4, sunColor: 0xfff6e6 }, pre: (w) => skyRing(w, 24, 20),
  say: ["떠 있는 얼음 뒤에 숨으면서 가. 엄폐물이 널렸어.", "얼음 틈에 저격 로봇이 있습니다. 총구 불빛을 보세요."],
  road: [[-240, 190], [-170, 140], [-108, 100], [-44, 70], [50, 40], [110, 6], [166, -80], [110, -150], [30, -210]], pads: [[-240, 190, 34], [-108, 100, 40], [50, 40, 44], [166, -80, 42], [26, -212, 50]], spawn: [-240, 190],
  pts: [pt([-108, 100, "얼음 틈 포대", "flak", [[-28, 18], [28, 20]], "sniperbot tank aa"]), pt([50, 40, "파편 감시소", "radar", [[-34, 18], [32, 26], [26, -30]], "sniperbot sniperbot tank missiletank"]), pt([166, -80, "숨은 포대", "bunker", [[-32, 22], [30, 20], [-20, -30]], "sniperbot mortarbot tank aa"])],
  boss: { hp: 8200, x: 26, z: -212, L: [mech("파편 속 저격수", "n_sniper", 1.45, 1.8), fly("얼음 부수는 틸트로터", "n_tilt")] },
  build(w, K, sp) {
    drift(w, 26, 38, 110, 7, 20, 60, 300, (x, z) => hyp(x + 240, z - 190) < 50); for (let i = 0; i < 30; i++) { const a = w.rand() * 6.28, d = 60 + w.rand() * 230, x = Math.cos(a) * d, z = Math.sin(a) * d; if (sp.used(x, z, 9)) continue; const r = 6 + w.rand() * 9; boulder(w, x, w.h(x, z) + r * 0.35, z, r, r * 0.9, r * 0.8, SR[i & 3], { ry: w.rand() * 180 }); sp.take(x, z, r + 2); }
    for (const [x, z, a, s] of [[-60, 146, 210, 1], [116, 70, 230, 1.05], [214, -34, 250, 1], [-20, -40, 200, 1.1], [90, -120, 220, 1]]) { gun(w, K, x, z, a, s, IC, 16); sp.take(x, z, 18); } berm(w, [[-140, 70], [-108, 56], [-76, 68]], 3.4, 0xc8d6de); berm(w, [[12, 24], [20, -4], [44, -14]], 3.4, 0xc8d6de); berm(w, [[128, -60], [132, -92], [150, -116]], 3.4, 0xc8d6de); for (const [x, z, a] of [[-72, 124, 200], [92, 62, 60], [204, -104, 100], [-10, -180, 200]]) bunker(w, x, z, a, 1, IC, 0xc8d6de); dish(w, 76, w.h(76, 74), 74, 11, 60, 34, { ph: 10 }); dish(w, 18, w.h(18, 76), 76, 8, 200, 30, { ph: 8 });
    for (const [x, z] of [[-190, -20], [150, 120], [-120, -150], [250, 60]]) mast(w, K, x, w.h(x, z), z, 24, { light: EN }); crates(w, -128, 124, 7); crates(w, 70, 12, 7); crates(w, 146, -50, 6); lamps(w, [[-86, 78], [26, 56], [72, 22], [140, -96], [190, -62], [0, -190], [54, -196]], 10);
  },
});

const S2 = ms("sat_r2", SA[1], {
  name: "얼음 채굴장", desc: "고리의 얼음을 네모나게 잘라 낸다. 계단진 구덩이 바닥에서 중전차가 올라온다", seed: 7702, few: 0.55, ceil: 220, real: "snow", flat: "concrete", rocks: SR, tint: "1.0, 1.03, 1.08", env: { hemi: 0.95, hemiSky: 0xe4ecf4, hemiGround: 0xa8b0b4, sunColor: 0xfff6e6 }, pre: (w) => skyRing(w, 20, -30),
  say: ["구덩이 벽을 따라 내려가면 위에서 안 보여.", "얼음 덩이를 실은 기계 뒤에 포격 로봇이 있습니다."],
  road: [[-250, 150], [-190, 120], [-140, 96], [-108, 50, 20], [-70, 14, 3], [16, 6], [80, 10, 2], [120, 30, 7], [160, 0], [150, -80], [90, -150], [30, -212]], pads: [[-250, 150, 34], [-150, 100, 36], [16, 4, 46], [168, -4, 38], [26, -214, 48]], spawn: [-250, 150],
  pts: [pt([-150, 100, "절단기 정비소", "bunker", [[-28, 16], [24, 24]], "heavytank tank mortarbot"]), pt([16, 4, "구덩이 바닥", "mine", [[-36, -14], [36, 22], [28, -26]], "heavytank mortarbot mortarbot tank"]), pt([168, -4, "용해 공장", "fuel", [[-28, 22], [28, 18], [18, -28]], "heavytank heavytank mortarbot aa"])],
  boss: { hp: 8800, x: 26, z: -214, L: [mech("얼음 캐는 보행 요새", "n_walker", 1.6, 2), crawl("채굴장의 지네", "n_centipede", 5.4)] },
  build(w, K, sp) {
    drift(w, 12, 70, 130, 8, 20, 120, 300);
    // 얼음 절단기: 문틀에 매단 큰 톱날
    for (const [x, z, a] of [[-30, -34, 10], [62, 40, 190]]) { const F = frame(x, z, a), y = w.h(x, z); for (const u of [-14, 14]) for (const v of [-6, 6]) { const [p, q] = F(u, v); w.box(p, w.h(p, q) - 1, q, 1.8, y + 25 - w.h(p, q), 1.8, 0x8a6a34, { ry: a, mat: "std:panel", tile: 3 }); } const [p, q] = F(0, 0); w.box(p, y + 24, q, 34, 3, 15, 0x8a6a34, { ry: a, mat: "std:panel", tile: 4 }); w.box(p, y + 14, q, 5, 11, 5, IRON, { ry: a, mat: "std:panel", tile: 3 }); ring(w, p, y + 9, q, 8, 1, 0x8c9096, { yaw: a, seg: 30 }); for (let i = 0; i < 12; i++) { const b = i / 12 * 6.283, [e, f] = F(Math.cos(b) * 8.9, 0); w.box(e, y + 8.2 + Math.sin(b) * 8.9, f, 1.7, 1.7, 1, 0xb0b4b8, { ry: a, rz: b / DEG, col: false, mat: "metal" }); } K.blink.add(p, y + 28.6, q, EN, 0.5, x & 1); sp.take(x, z, 18); }
    for (const [x, z, nx, nz] of [[-10, 38, 3, 2], [52, -20, 2, 2], [-128, 128, 3, 2], [142, 30, 2, 3], [70, -180, 3, 2], [-190, 70, 2, 2]]) for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) for (let k = 0, m = 1 + ((w.rand() * 2) | 0); k < m; k++) { const a = x + i * 6.6, b = z + j * 5; w.box(a, w.h(a, b) - 0.3 + k * 4, b, 6, 4, 4.4, [0xc4dce6, 0xdcecf0, 0xa8c8d8][(w.rand() * 3) | 0], { ry: w.rand() * 5, mat: "std:rock", tile: 6 }); }
    for (const L of [[[-84, 34], [-140, 74]], [[92, 24], [150, 24]]]) { const [a, b] = L, y0 = w.h(...a) + 6, y1 = w.h(...b) + 8; beam(w, [a[0], y0, a[1]], [b[0], y1, b[1]], 3, 0x5a564c, { mat: "std:panel" }); beam(w, [a[0], y0 + 1.7, a[1]], [b[0], y1 + 1.7, b[1]], 2, 0xb8ccd4, { col: false }); for (let i = 1; i < 6; i++) { const x = lerp(a[0], b[0], i / 6), z = lerp(a[1], b[1], i / 6), g = w.h(x, z), h = lerp(y0, y1, i / 6) - g; if (h > 2) lattice(w, x, g - 1, z, h, 2, 0x6a5a40); } }
    hall(w, 206, -24, 10, 40, 22, 14, { c: 0x6a665a }); hall(w, 196, 34, 100, 30, 18, 12, { c: 0x6a665a }); hall(w, -186, 136, 60, 32, 18, 11, { c: 0x6a665a }); for (const [x, z] of [[206, -24], [196, 34], [-186, 136]]) sp.take(x, z, 22); columns(w, K, 160, -44, 4, { h: 26 }); sp.take(160, -44, 13); smoke(w, [[160, w.h(160, -44) + 28, -44, 4, 60, 5, 0xc8c4b4]]); crane(w, K, -118, 88, 160, 28, 38, 0x8a6a34); sp.take(-118, 88, 12);
    bunker(w, 120, -70, 60, 1, IC, 0xc8d6de); bunker(w, -14, -176, 200, 1.1, IC, 0xc8d6de); berm(w, [[128, -20], [134, -44], [150, -60]], 3.4, 0xc8d6de); crates(w, -168, 78, 7); crates(w, 182, -36, 6); lamps(w, [[-128, 82], [-8, 24], [40, -26], [140, -16], [172, 24], [4, -186], [58, -200]], 12);
  }, no: (x, z) => SPIT(x, z) < 134,
});

const S3P = [[-246, 150, 36, 0], [-130, 104, 46, 0], [20, 30, 64, 4], [168, -50, 48, 0], [40, -186, 58, -4], [-120, -70, 36, 8], [140, 120, 34, 8]];
const S3 = ms("sat_r3", SA[2], {
  name: "고리 정거장", desc: "고리에 매달려 있던 낡은 정거장이다. 큰 바퀴 둘레 골목마다 방패 로봇이 있다", seed: 7703, ceil: 240, ...deckMap(S3P, [[0, 1, 10], [1, 2, 11], [2, 3, 11], [3, 4, 10], [2, 5, 7], [2, 6, 7]], 34, 0.7), pre: (w) => skyRing(w, 16, 60),
  say: ["큰 바퀴 안쪽으로 지나가 봐. 지름길이야.", "정거장 창문에 불이 켜져 있어요. 안에 저격 로봇이 있을지도 몰라요."], road: S3P.slice(0, 5).map((p) => [p[0], p[1]]), spawn: [-246, 150],
  pts: [pt([-130, 104, "도킹 갑판", "dock", [[-28, 16], [28, 20]], "shieldbot aa frigate"]), pt([20, 30, "중앙 바퀴", "relay", [[-40, 24], [42, 20], [20, -42]], "shieldbot shieldbot sniperbot tank"]), pt([168, -50, "생활 구역", "bunker", [[-30, 20], [30, 18], [16, -32]], "shieldbot mortarbot sniperbot tank"])],
  boss: { hp: 9200, x: 40, z: -186, L: [ship("정거장의 고리", "n_gyro"), mech("바퀴 지키는 기사", "n_knight", 1.4, 1.8)] },
  build(w, K, sp) {
    decks(w, K, { P: S3P, B: this.g.deck.B }, ST); mist(w, -22, SM, 0.45); drift(w, 14, 60, 130, 6, 16, 130, 300);
    // 큰 바퀴: 살과 축이 있는 거주 고리
    { const x = 20, y = 66, z = 2, R = 56; ring(w, x, y, z, R, 5.6, 0xa8a496, { yaw: 24, seg: 56 }); ring(w, x, y, z, R + 5.4, 0.7, 0xffdc98, { yaw: 24, seg: 56, col: false, mat: "glow" }); ring(w, x, y, z, R * 0.42, 1.6, 0x7a766a, { yaw: 24, seg: 40, col: false }); const ux = Math.cos(24 * DEG), uz = -Math.sin(24 * DEG); for (let i = 0; i < 8; i++) { const a = i * PI / 4, c = Math.cos(a), s = Math.sin(a); beam(w, [x + ux * c * 8, y + s * 8, z + uz * c * 8], [x + ux * c * (R - 4), y + s * (R - 4), z + uz * c * (R - 4)], 1.8, i % 2 ? 0x8a8678 : 0x747064, { mat: "std:panel" }); const q = a + PI / 8, F = [x + ux * Math.cos(q) * R, y + Math.sin(q) * R, z + uz * Math.cos(q) * R]; w.box(F[0], F[1] - 4.5, F[2], 14, 9, 15, 0x8e8a7c, { ry: 24, rz: q / DEG + 90, mat: "std:panel", tile: 4 }); } w.sph(x, y, z, 10, 0x9a9688, { mat: "std:panel" }); const F = frame(x, z, 24); for (const u of [-17, 17]) for (const v of [-13, 13]) { const [p, q] = F(u, v); beam(w, [p, w.h(p, q), q], [x + (p - x) * 0.3, y - 3, z + (q - z) * 0.3], 2.2, 0x6a665a, { mat: "std:panel" }); } K.blink.add(x, y + R + 8, z, EN, 0.7, 0); }
    // 태양판 날개 · 생활 구역 · 부서진 조각
    for (const [x, z, a] of [[-120, -70, 30], [140, 120, 120]]) { const y = w.h(x, z); lattice(w, x, y - 1, z, 34, 4, 0x7a766a); const F = frame(x, z, a); for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const [p, q] = F(s * (10 + i * 11), 0); w.box(p, y + 32, q, 10, 0.4, 22, i % 2 ? 0x2c3a5a : 0x34446a, { ry: a, rx: 26, mat: "metal" }); } const L = F(-48, 0), M = F(48, 0); beam(w, [L[0], y + 31.6, L[1]], [M[0], y + 31.6, M[1]], 0.9, STEEL); K.blink.add(x, y + 36, z, EN, 0.5, x & 1); }
    for (const [x, z, a] of [[194, -28, 20], [150, -78, 110], [198, -72, 60], [146, -18, 0], [-158, 86, 60], [-108, 134, 20]]) { const y = w.h(x, z); w.box(x, y - 0.5, z, 13, 8, 18, 0x8e8a7c, { ry: a, mat: "std:panel", tile: 4 }); w.box(x, y + 7.5, z, 10, 5, 14, 0x7c786c, { ry: a, mat: "std:panel", tile: 3 }); const F = frame(x, z, a); for (const s of [-1, 1]) for (let i = -1; i <= 1; i++) { const [p, q] = F(s * 6.6, i * 5); P(w, p, y + 3.4, q, 0.2, 1.6, 2.6, i ? 0xffdc98 : 0x2a2e34, { ry: a, ...(i ? { mat: "glow" } : {}) }); } sp.take(x, z, 12); }
    warship(w, K, -78, 4, 170, 70, 84, { c: 0x5a5648 }); for (const [x, y, z, a] of [[-40, 30, -150, 30], [250, 40, 40, 100]]) { ring(w, x, y, z, 26, 4, 0x7a766a, { yaw: a, arc: 1.9, seg: 24 }); } hall(w, 16, -214, 80, 34, 18, 11, { c: 0x6a665a }); crates(w, -112, 82, 7); crates(w, 48, 54, 7); crates(w, 72, -170, 7); lamps(w, [[-226, 136], [-150, 124], [-20, 50], [60, 8], [140, -44], [186, -42], [14, -160], [70, -208]], 11);
  },
});

const S4P = [[-244, 140, 36, 0], [-134, 74, 46, 4], [6, 74, 46, 8], [76, -46, 48, 12], [200, -46, 44, 14], [6, -186, 58, 10], [-64, -46, 40, 6]];
const S4 = ms("sat_r4", SA[3], {
  name: "방패함 정박지", desc: "방패함들이 벌집처럼 줄을 맞춰 떠 있다. 앞판이 두꺼워 정면으로는 뚫리지 않는다", seed: 7704, ceil: 250, ...deckMap(S4P, [[0, 1, 10], [1, 2, 10], [2, 3, 10], [3, 4, 9], [3, 5, 10], [1, 6, 8], [6, 5, 8]], 36, 0.6), pre: (w) => skyRing(w, 28, 110),
  say: ["앞판은 두꺼우니까 옆이나 뒤로 돌아.", "여섯 갑판이 서로 엄호합니다. 하나씩 떼어 내죠."], road: [[-244, 140], [-134, 74], [6, 74], [76, -46], [30, -130], [6, -186]], spawn: [-244, 140],
  pts: [pt([-134, 74, "바깥 갑판", "dock", [[-28, 16], [26, 22]], "frigate shieldbot aa"]), pt([6, 74, "정비 갑판", "armory", [[-30, 18], [30, 20], [14, -30]], "destroyer frigate shieldbot tank"]), pt([76, -46, "지휘 갑판", "relay", [[-32, 18], [30, 22], [22, -30]], "destroyer destroyer shieldbot missiletank"])],
  boss: { hp: 10400, x: 6, z: -186, L: [ship("방패 두른 원반", "b_halo", "cruiser", 2.2), mech("정박지의 거신", "b_colossus", 1.4, 1.8)] },
  build(w, K, sp) {
    decks(w, K, { P: S4P, B: this.g.deck.B }, ST); mist(w, -22, SM, 0.5); drift(w, 10, 80, 140, 6, 14, 150, 300);
    const sh = (x, y, z, a, L) => { warship(w, K, x, y, z, a, L, { c: 0x5c584c, g: 0xffdc98 }); const F = frame(x, z, a), s = L / 90; for (const [u, v, h, q] of [[0, 58, 0, 0], [-15, 52, 0, -22], [15, 52, 0, 22], [-7.6, 55, 13, -11], [7.6, 55, 13, 11], [-7.6, 55, -13, -11], [7.6, 55, -13, 11]]) { const [p, e] = F(u * s, v * s); const g = [p, y + h * s, e]; ring(w, g[0], g[1], g[2], 8 * s, 0.9 * s, 0x8c8672, { yaw: a + q, seg: 6, col: false }); w.box(g[0], g[1] - 6.6 * s, g[2], 13.4 * s, 13.2 * s, 1.5 * s, 0x76705e, { ry: a + q, mat: "std:panel", tile: 5 }); } };
    for (const [x, y, z, a, L] of [[-64, 16, 150, 200, 92], [96, 20, 138, 210, 96], [190, 26, 50, 230, 96], [-170, 14, -40, 160, 88], [-90, 22, -160, 170, 92], [140, 30, -170, 250, 100]]) sh(x, y, z, a, L); for (const [x, z, h] of [[-112, 100, 26], [30, 100, 28], [98, -20, 30], [214, -30, 34], [-76, -64, 30]]) { moor(w, K, x, z, h, 0x7a766a); sp.take(x, z, 9); }
    hall(w, -14, 96, 70, 26, 15, 10, { c: 0x6a665a }); hall(w, 34, -212, 110, 32, 17, 11, { c: 0x6a665a }); hall(w, -62, -32, 30, 28, 15, 10, { c: 0x6a665a }); dish(w, 56, w.h(56, -68), -68, 9, 200, 34, { ph: 8 }); gun(w, K, 212, -66, 80, 0.8, IC, 18); boxes(w, 24, 52, 100, 2, 3, 2); crates(w, -152, 54, 7); crates(w, 96, -70, 7); crates(w, -20, -160, 7); lamps(w, [[-226, 126], [-150, 92], [-14, 52], [34, 84], [54, -30], [100, -54], [-20, -204], [34, -160]], 11);
  },
});

const S5 = (() => { const g = 2.6, at = polar, D3 = fortDeck(g, 176), S = at(g, 292), A = at(g, 222), B = at(g + 1.75, 118), D = at(g - 1.75, 118);
  return ms("sat_r5", SA[4], {
    name: "육각 폭풍 요새", desc: "여섯 모로 도는 폭풍 한가운데의 요새다. 성벽도 여섯 모로 쌓았다", seed: 7705, ceil: 240, ...deckMap(D3, [[0, 1, 11], [1, 2, 13]], 22, 0.7), pre: (w) => skyRing(w, 34, 200),
    env: { sky: { top: 0x54452c, horizon: 0xe8c884, bottom: 0x8e7440 }, fog: { color: 0xcfb278, near: 260, far: 1900 }, exposure: 1.06 },
    say: ["모서리마다 탑이 있어. 탑 사이 벽을 넘는 게 제일 빨라.", "토성은 여기만 남았습니다. 조심해서 가요."], road: [S, A, at(g, 150), at(g, 86)], spawn: S,
    pts: [pt([...A, "다리 관문", "flak", [[-26, -18], [24, 20], [-10, 26]], "tank shieldbot sniperbot frigate"]), pt([...B, "동쪽 방패 발전소", "power", [[-26, 22], [28, -20], [30, 22]], "mortarbot shieldbot missiletank frigate"]), pt([...D, "서쪽 병기고", "armory", [[-28, -22], [28, 20], [24, -28]], "heavytank sniperbot aa destroyer"])],
    boss: { hp: 15000, x: 0, z: 0, fort: 1, rot: g, L: [lord("육각 폭풍의 군주"), ship("폭풍의 모함 둥지", "b_hive", "cruiser", 2), fly("금빛 변신 기갑", "n_morph", 5.5)] },
    build(w, K, sp) {
      decks(w, K, { P: D3, B: this.g.deck.B }, { ...ST, H: 46 }); mist(w, -20, SM, 0.5, { v: 2 }); rampart(w, K, sp, { g, R: 158, hex: true, n: 43, gap: 0.24, c: 0x7c7666, gl: 0xffdc98, every: 7, h: 22 });
      for (let i = 0; i < 6; i++) { const a = g + PI / 6 + i * PI / 3, [x, z] = at(a, 138); if (hyp(x - B[0], z - B[1]) < 40 || hyp(x - D[0], z - D[1]) < 40) continue; const y = w.h(x, z); octa(w, x, y - 1, z, 9, 40, 0x6a6454, { mat: "std:panel" }); octa(w, x, y + 39, z, 11.5, 3, IRON, { mat: "std:panel" }); w.cone(x, y + 42, z, 8, 16, 0x5a5444, { mat: "std:panel" }); K.blink.add(x, y + 60, z, EN, 0.6, i & 1); sp.take(x, z, 11); }
      for (const a of [g + 2.3, g - 2.3]) { const [x, z] = at(a, 108); dish(w, x, w.h(x, z), z, 10, a * 57, 36, { ph: 8 }); } drift(w, 14, 70, 130, 7, 18, 200, 300); for (const s of [-1, 1]) { const [x, z] = at(g + s * 0.11, 206); bunker(w, x, z, (g + PI / 2) * -57, 0.8, IC, 0x74705f); } for (const [x, z, a] of [[...at(g + 1.2, 240), 40], [...at(g - 1.2, 240), 200]]) warship(w, K, x, 12, z, a, 100, { c: 0x5c584c });
      for (const [a, r] of [[g + 0.12, 148], [g - 0.12, 148], [g + 1.4, 92], [g - 1.4, 92], [g + 2.1, 92], [g - 2.1, 92]]) light(w, ...at(a, r), 13); crates(w, ...at(g + 2.7, 104), 7); crates(w, ...at(g - 2.7, 104), 7);
    },
  }); })();
export const SAT_MAPS = [S1, S2, S3, S4, S5];

// ═════════════ 해왕성 ═════════════
const NA = [[-1080, 760], [-460, 120], [160, 980], [-620, -900], [900, 420], [540, -560]];
export function nepH(X, Z) {
  const a = Math.abs(N(X, Z, 0.0036, 6, 4)), b = N(X, Z, 0.0062, 30, 3), rg = Math.max(0, 1 - Math.abs(N(X, Z, 0.0027, 71, 4)) * 5); let far = 1; for (const c of NA) far = Math.min(far, sm(250, 480, hyp(X - c[0], Z - c[1])));
  let y = 15 + 9 * sm(0.0, 0.07, b) + N(X, Z, 0.016, 9, 3) * 6 + rg * rg * 66 * far;
  { const m = blob(X, Z, NA[1], 260, 520); y += m * Math.max(0, N(X, Z, 0.0085, 50, 3)) * 78; }
  { const x = X - NA[3][0], z = Z - NA[3][1], m = blob(X, Z, NA[3], 330, 560); if (m > 0) { const q = z + 0.35 * x + 26 * N(X, Z, 0.012, 14, 3) + 190; y += m * 74 * sm(14, -20, q) * sm(-360, -120, q); } }
  y -= 42 * (1 - sm(0.008, 0.026, a)) * (1 - 0.65 * blob(X, Z, NA[5], 380, 560));
  { const dx = X - NA[4][0], dz = Z - NA[4][1], q = hyp(dx, dz), t = Math.atan2(dz, dx), v = 1 - sm(260, 460, q); y = lerp(y, 12 + 7 * Math.sin(t * 3 + q * 0.036) * sm(40, 130, q), v) + 64 * Math.exp(-(((q - 372) / 56) ** 2)); }
  { const dx = X - NA[5][0], dz = Z - NA[5][1], q = hyp(dx, dz), t = Math.atan2(dz, dx); if (q < 780) { let da = Math.abs(t - 2.2); if (da > PI) da = 2 * PI - da; const gap = sm(0.38, 0.19, da) * (1 - sm(520, 740, q)), star = 0.55 + 0.45 * Math.cos(t * 6 + 0.6), top = 116 + 2.4 * N(X, Z, 0.02, 1, 2), up = 112 * Math.pow(cl(1 - (q - 190) / 560, 0, 1), 1.15) + (30 + 92 * star) * sm(170, 238, q) * sm(560, 300, q) * (0.75 + 1.1 * Math.abs(N(X, Z, 0.013, 4, 3))), out = Math.max(y * sm(380, 760, q), up + y * 0.2), path = 116 - 90 * sm(190, 600, q) + N(X, Z, 0.02, 2, 2) * 4; y = lerp(top, lerp(out, Math.min(out, path), gap), sm(168, 208, q)); } }
  const ed = Math.max(Math.abs(X), Math.abs(Z)); return ed > 1650 ? lerp(y, 4, sm(1650, 2200, ed)) : y;
}
const NR = [0x2a4a72, 0x4a7ca8, 0x86b4d2, 0xb8d8ea, 0xe2f0f8];
const nepCol = (X, y, Z, sl) => { const n = fbm(X * 0.02 + 5, Z * 0.02 + 3, 3); let c = mul(ramp(NR, 0.36 + (y + 10) / 190 + (n - 0.5) * 0.4), 0.88 + 0.2 * n); if (y < 6) c = mix(c, 0x1c3a62, sm(8, -14, y)); if (sl > 0.16) c = mix(c, 0x3e74a4, sm(0.16, 0.5, sl) * 0.7); const d = blob(X, Z, NA[4], 220, 460); return d > 0 ? mix(c, mul(c, 0.62), d) : c; };
const NK = [0x7eaccc, 0xa8cce2, 0x5a88ae, 0xcfe4f0];
const ND = { real: "snow", grade: true, flat: "concrete", sea: -6, seaC: 0x0c2a4c, road: 0x54687c, rc: 0x54687c, rtint: "0.9, 1.02, 1.16", tint: "0.96, 1.02, 1.1", rocks: NK, env: { noWind: true, sky: { top: 0x10264e, horizon: 0x6aa4d4, bottom: 0x2c5680 }, sunDir: [0.5, 0.5, 0.44], sunColor: 0xe4f0ff, sun: 2.4, hemi: 0.86, hemiSky: 0xb4d4f4, hemiGround: 0x4a7098, cloud: 0.4, cloudLit: 0xb8dcf4, cloudDark: 0x3a6490, fog: { color: 0x5c92be, near: 260, far: 1900 }, exposure: 1.1, horizonGlow: 0x34689c } };
const mn = landKit(nepH, nepCol, ND), NC = 0x78848e, NG = 0xa8cce2;
const ices = (w, sp, n, R, h0 = 6, h1 = 20) => { for (let i = 0; i < n; i++) { const a = w.rand() * 6.28, d = 70 + w.rand() * R, x = Math.cos(a) * d, z = Math.sin(a) * d; if (sp.used(x, z, 7) || w.h(x, z) < 6) continue; crystal(w, x, z, h0 + w.rand() * (h1 - h0), 1.6 + w.rand() * 2, [0xb4dcf0, 0xe0f2fc, 0x86bede], { n: 3 }); sp.take(x, z, 6); } };

const N1 = mn("nep_r1", NA[0], {
  name: "갈라진 얼음판", desc: "얼음판 사이로 검푸른 바다가 보인다. 전차가 얼음 둑을 타고 건너온다", seed: 7801, few: 0.5,
  say: ["틈 아래는 바다야. 쫓기면 틈으로 내려가서 따돌려.", "둑이 좁아서 전차가 한 줄로 옵니다. 앞차부터 세우세요."],
  road: [[-240, 200], [-170, 150], [-106, 104], [-30, 70], [56, 48], [120, 0], [160, -90], [100, -160], [30, -214]], pads: [[-240, 200, 34], [-106, 104, 40], [56, 48, 44], [162, -90, 44], [28, -216, 50]], spawn: [-240, 200],
  pts: [pt([-106, 104, "둑 검문소", "bunker", [[-28, 18], [28, 22]], "lighttank tank tank"]), pt([56, 48, "쇄빙 기지", "fuel", [[-34, 18], [32, 26], [26, -30]], "tank tank missiletank sniperbot"]), pt([162, -90, "전차 정박장", "armory", [[-32, 24], [30, 20], [-22, -30]], "heavytank tank lighttank aa"])],
  boss: { hp: 8600, x: 28, z: -216, L: [crawl("얼음 바다 지네", "n_centipede", 5.4), mech("빙판의 사냥개", "n_hound", 1.4, 1.8)] },
  build(w, K, sp) {
    // 얼음에 갇힌 쇄빙선
    { const x = -30, z = -60, F = frame(x, z, 50), y = w.h(x, z); w.box(x, y - 3, z, 20, 13, 58, 0x5a4a44, { ry: 50, rz: 9, mat: "std:panel", tile: 6 }); const a = F(0, 34); w.box(a[0], y - 3, a[1], 13, 13, 14, 0x524440, { ry: 50, rz: 9, mat: "std:panel", tile: 5 }); const b = F(-1, -16); w.box(b[0], y + 9, b[1], 17, 12, 15, 0xa8a49a, { ry: 50, rz: 9, mat: "std:panel", tile: 4 }); w.box(b[0], y + 20, b[1], 12, 5, 9, 0x8e8a80, { ry: 50, rz: 9, mat: "std:panel", tile: 3 }); const c = F(3, -22); w.cyl(c[0], y + 18, c[1], 2.6, 10, 0x6a3a30, { mat: "std:panel" }); sp.take(x, z, 40); }
    for (const [x, z, a] of [[-150, 70, 20], [106, 78, 60], [200, -40, 110]]) { hall(w, x, z, a, 30, 17, 10, { c: 0x5e6a74, g: 0xbfe0ff }); sp.take(x, z, 20); } for (const [x, z] of [[30, 84], [42, 92], [28, 98]]) fuelTank(w, K, x, w.h(x, z) - 1, z, 5.4, 11, 0x8d9aa4); sp.take(34, 90, 14); ices(w, sp, 40, 240); berm(w, [[-140, 74], [-108, 62], [-78, 74]], 3.4, NG); berm(w, [[16, 34], [20, 4], [42, -6]], 3.4, NG); berm(w, [[124, -70], [130, -104], [154, -126]], 3.4, NG); for (const [x, z, a] of [[-72, 122, 200], [92, 20, 60], [202, -104, 100], [-8, -186, 200]]) bunker(w, x, z, a, 1, NC, NG);
    for (const [x, z, a] of [[-60, 84, 10], [-52, 92, 60], [96, 14, 30], [106, 22, 0], [70, -174, 50], [84, -168, 10]]) hedgehog(w, x, w.h(x, z), z, 1.6, a); for (const [x, z] of [[-200, 20], [150, 150], [250, 20], [-140, -140]]) mast(w, K, x, w.h(x, z), z, 24, { light: EN }); crates(w, -126, 126, 7); crates(w, 74, 20, 7); crates(w, 146, -58, 8); lamps(w, [[-84, 84], [30, 62], [80, 62], [138, -100], [186, -72], [2, -196], [56, -198]], 10);
  }, no: (x, z, y) => y < 6,
});

const N2 = mn("nep_r2", NA[1], {
  name: "다이아몬드 숲", desc: "보석 기둥이 나무처럼 솟았다. 기둥 사이에 저격 로봇이 숨어 있다", seed: 7802, few: 0.75, ceil: 220,
  say: ["기둥에 비친 건 그림자야. 진짜는 그 뒤에 있어.", "기둥 사이가 좁습니다. 빠르게 붙어서 끝내는 게 좋아요."],
  road: [[-240, 176], [-180, 128], [-120, 92], [-50, 66], [30, 46], [96, 20], [158, -60], [120, -140], [40, -206]], pads: [[-240, 176, 34], [-120, 92, 58, 2], [34, 44, 46], [160, -64, 42], [36, -210, 50]], spawn: [-240, 176],
  pts: [pt([-120, 92, "수정 채집소", "mine", [[-28, 18], [28, 22]], "sniperbot tank sniperbot"]), pt([34, 44, "빛 모으는 집", "power", [[-36, 18], [34, 26], [26, -32]], "sniperbot sniperbot shieldbot tank"]), pt([160, -64, "숲속 포대", "flak", [[-30, 22], [30, 18], [-20, -30]], "sniperbot mortarbot aa missiletank"])],
  boss: { hp: 9000, x: 36, z: -210, L: [mech("숲의 저격수", "n_sniper", 1.5, 1.9), ship("보석 두른 군체", "n_swarm")] },
  build(w, K, sp) {
    const C = [[0x9fd8f0, 0xd8f2ff, 0x6fb4dc], [0xb8c8f8, 0xe4ecff, 0x8aa0e0], [0xa8f0e8, 0xdcfff8, 0x6cc8c0]]; let big = 0; for (let i = 0; i < 260 && big < 105; i++) { const a = w.rand() * 6.28, d = 40 + Math.sqrt(w.rand()) * 250, x = Math.cos(a) * d, z = Math.sin(a) * d; let r0 = 9; for (let k = 1; k < this.road.length; k++) { const [ax, az] = this.road[k - 1], [bx, bz] = this.road[k], L2 = (bx - ax) ** 2 + (bz - az) ** 2, t = cl(((x - ax) * (bx - ax) + (z - az) * (bz - az)) / L2, 0, 1); if (hyp(x - ax - (bx - ax) * t, z - az - (bz - az) * t) < 15) r0 = 0; } if (!r0 || sp.used(x, z, r0) || w.h(x, z) < 6) continue; const h = 14 + w.rand() * 32; crystal(w, x, z, h, 2.4 + h * 0.09, C[(w.rand() * 3) | 0], { n: 4 }); sp.take(x, z, 9); big++; }
    for (const [x, z, h] of [[-40, -30, 78], [100, 96, 70], [-150, -40, 66]]) crystal(w, x, z, h, 10, C[0], { n: 6 });
    { const x = 34, z = 74, y = w.h(x, z); octa(w, x, y - 1, z, 13, 8, 0x5e6a74, { mat: "std:panel" }); dome(w, x, y + 7, z, 11, 0xa8d8ee, { mat: "glass", sy: 0.8 }); w.cyl(x, y + 7, z, 3, 9, 0xc8e8ff, { mat: "glow", col: false }); for (let i = 0; i < 6; i++) { const [a, b] = polar(i * 1.047, 11.4); beam(w, [x + a, y + 7, z + b], [x, y + 17, z], 0.5, STEEL, { col: false }); } } hall(w, -150, 112, 60, 28, 16, 10, { c: 0x5e6a74, g: 0xbfe0ff }); for (const [x, z, a] of [[-84, 112, 200], [70, 62, 60], [196, -84, 100], [0, -182, 200]]) bunker(w, x, z, a, 1, NC, NG); berm(w, [[2, 20], [10, -6], [34, -14]], 3.4, NG); gun(w, K, 184, -36, 60, 0.9, NC, 18); crates(w, -108, 66, 7); crates(w, 56, 20, 6); crates(w, 144, -88, 7); lamps(w, [[-98, 76], [10, 58], [60, 34], [138, -48], [176, -82], [12, -192], [64, -196]], 10);
  }, no: (x, z, y) => y < 6,
});

const N3 = mn("nep_r3", NA[2], {
  name: "메탄 시추 기지", desc: "얼음 밑에서 연료를 뽑아 올린다. 시추탑 다리 사이로 중전차가 돈다", seed: 7803, few: 0.6, ceil: 220,
  say: ["저장 탱크가 줄지어 있어. 하나 터지면 옆도 터질 거야.", "시추탑 다리를 끼고 돌면 포격이 안 닿습니다."],
  road: [[-248, 160], [-184, 126], [-120, 98], [-54, 70], [22, 50], [90, 22], [154, -40], [150, -110], [96, -164], [30, -212]], pads: [[-248, 160, 34], [-120, 98, 42], [22, 46, 48], [156, -44, 42], [28, -214, 50]], spawn: [-248, 160],
  pts: [pt([-120, 98, "제1 시추탑", "mine", [[-30, 18], [28, 24]], "heavytank tank mortarbot"]), pt([22, 46, "정제 구역", "power", [[-38, 18], [36, 26], [28, -34]], "heavytank mortarbot mortarbot aa"]), pt([156, -44, "연료 부두", "fuel", [[-32, 20], [30, 22], [-18, -30]], "heavytank heavytank missiletank mortarbot"])],
  boss: { hp: 9400, x: 28, z: -214, L: [crawl("얼음 뚫는 전갈", "n_scorpion", 5.4), mech("시추탑의 거신", "b_colossus", 1.5, 1.9)] },
  build(w, K, sp) {
    const rig = (x, z, h) => { const y = w.h(x, z); for (const u of [-13, 13]) for (const v of [-13, 13]) { const g = w.h(x + u, z + v); w.box(x + u, g - 2, z + v, 3, y + 15 - g, 3, 0x6a5a40, { mat: "std:panel", tile: 3 }); } w.box(x, y + 12, z, 34, 2.4, 34, 0x5a5c60, { mat: "std:panel", tile: 5 }); lattice(w, x, y + 14, z, h, 8, 0x9a7a3a); w.box(x + 11, y + 14.4, z, 9, 7, 14, 0x6a7078, { mat: "std:panel", tile: 3 }); w.box(x - 11, y + 14.4, z + 6, 8, 5, 10, 0x6a5a48, { mat: "std:corrug", tile: 2 }); w.cyl(x, y - 6, z, 1.6, 20, 0x3a3c40); beam(w, [x + 14, y + 17, z - 14], [x + 34, y + 34, z - 30], 0.9, 0x9a7a3a, { col: false }); K.blink.add(x, y + 14 + h, z, EN, 0.6, x & 1); sp.take(x, z, 22); }; rig(-142, 134, 44); rig(-70, 128, 38); rig(-60, 6, 46); rig(96, 82, 42); rig(220, -10, 40);
    columns(w, K, -2, 22, 5, { h: 30, c: 0x7c868e }); columns(w, K, 48, 78, 4, { h: 34, c: 0x7c868e }); sp.take(-2, 22, 13); sp.take(48, 78, 13); for (let i = 0; i < 6; i++) { const x = 176 + (i % 3) * 23, z = -96 + ((i / 3) | 0) * 24; fuelTank(w, K, x, w.h(x, z) - 1.4, z, 9, 14, 0x8d9aa4); sp.take(x, z, 11); } for (const [x, z] of [[118, -72], [128, -16]]) { gasSphere(w, K, x, w.h(x, z), z, 7); sp.take(x, z, 9); } rack(w, [[-124, 74], [-80, 50], [-22, 36]], 7, 0x7a8a96); rack(w, [[54, 44], [104, 10], [140, -20]], 7, 0x7a8a96); rack(w, [[-60, -8], [-20, -70], [60, -110], [150, -130]], 6, 0x7a8a96); smoke(w, [[-2, w.h(-2, 22) + 32, 22, 4, 60, 5, 0x9ab4c8], [48, w.h(48, 78) + 36, 78, 4, 60, 5, 0x9ab4c8]]);
    hall(w, 70, -76, 60, 34, 20, 12, { c: 0x5e6a74, g: 0xbfe0ff }); sp.take(70, -76, 22); ices(w, sp, 26, 240); berm(w, [[-156, 70], [-122, 56], [-90, 66]], 3.4, NG); berm(w, [[116, -44], [118, -72], [134, -92]], 3.4, NG); for (const [x, z, a] of [[-84, 84, 200], [-10, 78, 220], [-6, -184, 200]]) bunker(w, x, z, a, 1, NC, NG); crates(w, -108, 124, 7); crates(w, 40, 14, 7); crates(w, 140, -66, 8); lamps(w, [[-96, 80], [-8, 56], [52, 60], [132, -30], [178, -66], [4, -192], [58, -194]], 11);
  }, no: (x, z, y) => y < 6,
});

const N4 = mn("nep_r4", NA[3], {
  name: "북쪽 함대 기지", desc: "얼음 절벽을 파서 만든 격납고다. 본거지를 지키는 배들이 여기 묶여 있다", seed: 7804, few: 0.6, ceil: 240,
  say: ["절벽 안쪽이 다 격납고야. 문 앞에서 버티지 마.", "정예 함선입니다. 포탑부터 줄이고 붙으세요."],
  road: [[-240, 180], [-176, 134], [-116, 96], [-44, 76], [36, 60], [104, 40], [168, -12], [140, -76], [84, -104], [20, -100]], pads: [[-240, 180, 34], [-116, 96, 42], [36, 58, 48], [170, -14, 44], [10, -86, 50]], spawn: [-240, 180],
  pts: [pt([-116, 96, "유도탑", "radar", [[-30, 18], [28, 24]], "frigate aa tank"]), pt([36, 58, "출격장", "dock", [[-40, 20], [38, 26], [28, -34]], "destroyer frigate missiletank tank"]), pt([170, -14, "탄약 동굴", "armory", [[-32, 22], [30, 20], [-22, -30]], "destroyer destroyer sniperbot aa"])],
  boss: { hp: 11000, x: 10, z: -86, L: [ship("북쪽 바다의 모함", "n_blimp", "cruiser", 2.1), ship("얼음 두른 원반", "b_halo", "cruiser", 2)] },
  build(w, K, sp) {
    // 절벽에 박힌 격납고 문 넷
    for (const x of [-190, -106, 96, 180]) { let z = 0; while (z > -330 && w.h(x, z) < w.h(x, z + 30) + 24) z -= 4; z += 14; const y = Math.min(w.h(x, z + 14), 40), a = -19; const F = frame(x, z, a); w.box(x, y - 6, z, 62, 44, 26, 0x5e6a74, { ry: a, mat: "std:concrete", tile: 7 }); w.box(x, y + 38, z, 66, 3, 30, IRON, { ry: a, mat: "std:panel", tile: 5 }); const [p, q] = F(0, 13.3); P(w, p, y, q, 46, 30, 0.6, 0x141c26, { ry: a }); P(w, p, y + 30.6, q, 48, 0.8, 1.2, 0xbfe0ff, { ry: a, mat: "glow" }); for (const s of [-1, 1]) { const [e, f] = F(s * 27, 16); w.box(e, y - 4, f, 5, 38, 8, 0x4e5a64, { ry: a, mat: "std:concrete", tile: 4 }); K.blink.add(e, y + 36, f, EN, 0.5, s > 0 ? 1 : 0); } const n = F(0, 26); if (x < 0) warship(w, K, n[0], y + 13, n[1], a, 78, { c: 0x4a525c, g: 0xbfe0ff }); sp.take(x, z, 44); }
    for (const [x, y, z, a, L] of [[-30, 34, 150, 74, 110], [104, 38, 130, 74, 112], [236, 40, 70, 40, 104], [-190, 32, 30, 30, 96]]) { const g = w.h(x, z); warship(w, K, x, g + y - 10, z, a, L, { c: 0x4a525c, g: 0xbfe0ff }); const F = frame(x, z, a); for (const v of [-0.28, 0.24]) for (const u of [-9, 9]) { const [p, q] = F(u, v * L); w.box(p, w.h(p, q) - 1, q, 2, g + y - 14 - w.h(p, q), 2, 0x5a626a, { ry: a, mat: "std:panel", tile: 3 }); } sp.take(x, z, 30); }
    for (const [x, z, h] of [[-138, 72, 40], [6, 84, 34]]) { moor(w, K, x, z, h, 0x6a747e); sp.take(x, z, 10); } crane(w, K, 72, 88, 60, 34, 42, 0x7a6a3a); sp.take(72, 88, 13); dish(w, -92, w.h(-92, 122), 122, 11, 120, 32, { ph: 10 }); dish(w, -146, w.h(-146, 118), 118, 8, 210, 34, { ph: 8 }); ices(w, sp, 34, 240); for (const [x, z, a] of [[-76, 70, 230], [80, 30, 60], [204, -40, 100], [-46, -60, 220]]) bunker(w, x, z, a, 1, NC, NG); berm(w, [[-6, 34], [-2, 6], [20, -4]], 3.4, NG); berm(w, [[132, 6], [130, -20], [146, -46]], 3.4, NG); crates(w, -98, 70, 7); crates(w, 56, 30, 8); crates(w, 186, 18, 7); boxes(w, 14, 26, 20, 2, 3, 3); lamps(w, [[-94, 110], [12, 44], [60, 76], [146, -4], [190, -34], [-18, -108], [40, -66]], 12);
  }, no: (x, z, y) => y < 6,
});

const N5 = mn("nep_r5", NA[4], {
  name: "검은 폭풍 관측소", desc: "폭풍이 신호를 가려 준다. 적의 귀가 되는 큰 접시들이 여기 모여 있다", seed: 7805, few: 0.6, ceil: 230,
  env: { sky: { top: 0x0a1428, horizon: 0x3a6490, bottom: 0x182c48 }, sun: 2.1, hemi: 1.0, hemiSky: 0x8cb4e0, cloud: 0.75, cloudLit: 0x5a84ac, cloudDark: 0x1c3250, fog: { color: 0x2e5278, near: 230, far: 1500 }, exposure: 1.2 },
  say: ["여기 접시를 부수면 저쪽 귀가 먹어. 하나도 남기지 말자.", "어두우니까 불빛을 보세요. 불이 움직이면 적입니다."],
  road: [[-244, 150], [-180, 130], [-120, 106], [-60, 60], [10, 30], [80, 20], [150, -30], [160, -100], [100, -160], [20, -200]], pads: [[-244, 150, 34], [-120, 106, 40], [14, 28, 50], [158, -50, 42], [16, -204, 50]], spawn: [-244, 150],
  pts: [pt([-120, 106, "바깥 안테나", "relay", [[-28, 18], [28, 22]], "shieldbot sniperbot aa"]), pt([14, 28, "주 관측 접시", "radar", [[-40, 20], [38, 26], [30, -36]], "shieldbot shieldbot sniperbot mortarbot"]), pt([158, -50, "암호 해독실", "bunker", [[-32, 20], [30, 22], [-18, -30]], "shieldbot sniperbot mortarbot tank"])],
  boss: { hp: 10600, x: 16, z: -204, L: [fly("폭풍 속 변신 기갑", "n_morph", 5.4), ship("귀 기울이는 고리", "n_gyro", "destroyer", 2.4)] },
  build(w, K, sp) {
    mist(w, 58, 0x5a80a8, 0.24, { v: 3, n: 2, gap: 16 }); mist(w, -2, 0x4a709a, 0.4, { v: 2, n: 1 });
    dish(w, 14, w.h(14, -6), -6, 34, 160, 24, { ph: 26 }); sp.take(14, -6, 26); for (let i = 0; i < 11; i++) { const [x, z] = polar(0.5 + i * 0.56, 150 + (i % 2) * 34); if (sp.used(x, z, 12)) continue; dish(w, x, w.h(x, z), z, 13 + (i % 3) * 2, 160, 28, { ph: 11 }); sp.take(x, z, 15); } for (const [x, z, h] of [[-142, 84, 54], [-96, 132, 48], [134, -78, 56], [186, -26, 50], [-40, -120, 60], [60, 130, 58]]) { lattice(w, x, w.h(x, z) - 1, z, h, 5, 0x5e6a76); for (let i = 0; i < 4; i++) ring(w, x, w.h(x, z) + h * (0.5 + i * 0.14), z, 5 - i * 0.9, 0.35, 0x8a98a6, { pitch: 90, col: false, seg: 20 }); K.blink.add(x, w.h(x, z) + h + 1, z, EN, 0.6, x & 1); sp.take(x, z, 9); }
    for (const [x, z, a] of [[190, -76, 30], [126, -20, 120], [-150, 128, 60], [46, 62, 100], [-26, 60, 40]]) { const y = w.h(x, z); w.box(x, y - 1, z, 15, 9, 24, 0x54606c, { ry: a, mat: "std:panel", tile: 5 }); w.box(x, y + 8, z, 11, 4, 18, 0x46525e, { ry: a, mat: "std:panel", tile: 4 }); const F = frame(x, z, a); for (const s of [-1, 1]) { const [p, q] = F(s * 7.6, 0); P(w, p, y + 4, q, 0.2, 1.3, 20, 0xbfe0ff, { ry: a, mat: "glow" }); } sp.take(x, z, 15); } ices(w, sp, 30, 240); berm(w, [[-154, 80], [-120, 66], [-90, 78]], 3.4, NG); berm(w, [[-24, 0], [-26, 26], [-14, 50]], 3.4, NG); for (const [x, z, a] of [[-84, 122, 200], [104, 34, 60], [-18, -176, 200]]) bunker(w, x, z, a, 1, NC, NG); crates(w, -108, 78, 7); crates(w, 38, 44, 7); crates(w, 146, -76, 7); lamps(w, [[-98, 90], [-12, 40], [48, 14], [134, -40], [180, -60], [-10, -190], [46, -186], [-190, 126]], 12);
  }, no: (x, z, y) => y < 2,
});

const N6 = (() => { const g = 2.2, at = polar, S = at(g, 288), A = at(g, 192), B = at(g + 1.75, 126), D = at(g - 1.75, 126);
  return mn("nep_r6", NA[5], {
    name: "얼음 왕좌", desc: "얼음 고원 위의 요새다. 별처럼 뻗은 얼음 능선이 둘레를 막는다", seed: 7806, ceil: 240, few: 0.8, env: { sky: { top: 0x142a58, horizon: 0x86b8e0, bottom: 0x34608c }, fog: { color: 0x6ea2cc, near: 260, far: 2000 } },
    say: ["여기가 전쟁의 끝이야. 끝까지 같이 가자.", "능선 사이 길이 하나 있습니다. 거기로 들어가면 바로 관문이에요."],
    road: [S, at(g, 240), A, at(g, 130), at(g, 86)], pads: [[...S, 32], [...A, 36], [...B, 36, 0], [...D, 36, 0], [0, 0, 92, 0]], spawn: S,
    pts: [pt([...A, "얼음 관문", "flak", [[-32, -28], [30, 32], [-12, 30]], "heavytank shieldbot sniperbot tank"]), pt([...B, "동쪽 첨탑", "power", [[-26, 22], [28, -20], [30, 22]], "mortarbot shieldbot missiletank frigate"]), pt([...D, "서쪽 첨탑", "armory", [[-28, -22], [28, 20], [24, -28]], "heavytank sniperbot aa destroyer"])],
    boss: { hp: 16000, x: 0, z: 0, fort: 1, rot: g, L: [lord("얼음 왕좌의 군주"), ship("왕좌의 모함 둥지", "b_hive", "cruiser", 2.1), fly("서리 거익", "b_manta", 5.8)] },
    build(w, K, sp) {
      rampart(w, K, sp, { g, R: 158, c: 0x6a7c8c, gl: 0xbfe4ff, every: 4, h: 22, top: (x, y, z, a, i) => crystal(w, x, z, 22 + (i % 8 ? 0 : 12), 4, [0xb8e0f4, 0xe8f6ff, 0x8ac4e4], { n: 3, y: y - 1 }) });
      // 왕좌 뒤의 거대한 얼음 가시
      for (let i = 0; i < 11; i++) { const a = g + PI + (i - 5) * 0.17, [x, z] = at(a, 126 + (i % 2) * 6), h = 84 - Math.abs(i - 5) * 9; if (hyp(x - B[0], z - B[1]) < 44 || hyp(x - D[0], z - D[1]) < 44) continue; crystal(w, x, z, h, 7.4, [0x9fd0ec, 0xdcf0fc, 0x74b4da], { n: 3 }); sp.take(x, z, 10); }
      for (const s of [-1, 1]) { berm(w, [at(g + s * 0.1, 240), at(g + s * 0.2, 230), at(g + s * 0.28, 216)], 5, NG); const [x, z] = at(g + s * 0.2, 204); bunker(w, x, z, (g + PI / 2) * -57, 1.05, NC, NG); crystal(w, ...at(g + s * 0.27, 236), 34, 5, [0xa8d8f0, 0xe0f4ff, 0x7abce0], { n: 5 }); } for (let i = 0; i < 9; i++) { const [x, z] = at(g + (i % 3 - 1) * 0.09, 252 + ((i / 3) | 0) * 9); hedgehog(w, x, w.h(x, z), z, 1.9, i * 37); } for (let i = 0; i < 40; i++) { const [x, z] = at(g + 0.55 + w.rand() * 5.2, 196 + w.rand() * 90); if (!sp.used(x, z, 6)) { crystal(w, x, z, 12 + w.rand() * 26, 3 + w.rand() * 2, [0xa8d8f0, 0xe0f4ff, 0x7abce0], { n: 3 }); sp.take(x, z, 8); } }
      for (const [a, r] of [[g + 0.16, 154], [g - 0.16, 154], [g + 1.4, 98], [g - 1.4, 98], [g + 2.1, 104], [g - 2.1, 104]]) light(w, ...at(a, r), 13); crates(w, ...at(g + 2.02, 108), 7); crates(w, ...at(g - 2.02, 108), 7);
    }, no: (x, z) => hyp(x, z) < 192,
  }); })();
export const NEP_MAPS = [N1, N2, N3, N4, N5, N6];

// ── 점령전 행성 자료 ──
const R = (L, A, X) => X.map(([k, need, force, d], i) => ({ k, nm: L[i].name, need, force, d, map: L[i].id, at: A[i] }));
export const JUPITER = { p: 4, half: 1600, h: jupH, base: [-1330, -120], ramp: [[0.1, 0.035, 0.016], [0.52, 0.25, 0.12], [1.0, 0.82, 0.6]], line: [1.0, 0.72, 0.42], ice: () => 0, dark: (X, Z) => 0.5 * blob(X, Z, JV, 60, 420), R: R(JUP_MAPS, JA, [
  ["ship", [], "순찰 함선", "구름 위에 띄운 부두다. 배가 여기서 쉬어 간다"], ["mine", [0], "채취선과 포격 로봇", "긴 관으로 구름을 빨아올린다"], ["gun", [0], "번개 포대", "번개를 모으는 탑 사이에 포대를 세웠다"], ["city", [1], "방패 로봇", "함선 장갑을 찍어내는 공장이다"], ["ship", [2], "전함 전대", "바람을 등지고 전함들이 줄지어 떠 있다"], ["fort", [3, 4], "모든 부대", "큰 소용돌이 한가운데 떠 있는 요새다. 이곳을 무너뜨리면 목성을 얻는다"]]) };
export const SATURN = { p: 5, half: 1600, h: satH, base: [-1370, -180], ramp: [[0.07, 0.05, 0.022], [0.44, 0.33, 0.16], [1.0, 0.92, 0.7]], line: [1.0, 0.88, 0.55], ice: (X, Z) => 0.75 * Math.max(blob(X, Z, SA[0], 300, 500), blob(X, Z, SA[1], 300, 500), 0.8 * Math.exp(-(((Z + X * 0.42 + 160) / 80) ** 2)) * sm(-500, 100, X)), dark: () => 0, R: R(SAT_MAPS, SA, [
  ["gun", [], "숨은 포대", "부서진 고리의 얼음덩이마다 포가 숨어 있다"], ["mine", [0], "중전차와 포격 로봇", "고리의 얼음을 캐서 연료를 만든다"], ["city", [0], "방패 로봇", "고리에 매달렸던 낡은 정거장이다"], ["ship", [1], "방패함 전대", "방패함들이 전열을 갖추고 있다"], ["fort", [2, 3], "모든 부대", "여섯 모로 도는 폭풍 안의 요새다. 이곳을 무너뜨리면 토성을 얻는다"]]) };
export const NEPTUNE = { p: 6, half: 1600, h: nepH, base: [-1390, 260], ramp: [[0.008, 0.02, 0.1], [0.04, 0.2, 0.5], [0.6, 0.9, 1.0]], line: [0.35, 0.7, 1.0], ice: (X, Z) => 0.5 * sm(0.03, 0.1, Math.abs(N(X, Z, 0.0036, 6, 4))) * (1 - blob(X, Z, NA[4], 260, 430)), dark: (X, Z) => blob(X, Z, NA[4], 200, 420), R: R(NEP_MAPS, NA, [
  ["tank", [], "얼음 전차", "얼음판이 깨지며 떠다닌다. 전차가 판 사이를 건너온다"], ["gun", [0], "저격 로봇", "보석 기둥 사이에 저격 로봇이 숨었다"], ["mine", [0], "중전차와 포격 로봇", "얼음 밑에서 연료를 뽑아 올린다"], ["ship", [1], "정예 함선", "본거지를 지키는 배들이 여기 묶여 있다"], ["city", [2], "특수부대", "폭풍이 신호를 가려 준다. 적의 귀가 여기 있다"], ["fort", [3, 4], "모든 부대", "얼음 고원 위의 요새다. 이곳을 무너뜨리면 해왕성을 얻는다"]]) };
