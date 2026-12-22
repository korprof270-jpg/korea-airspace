// 레이싱 전용 맵: 폐공단 — 운하가 가로지르는 낡은 공단 부지. 다리 밑, 지붕 뚫린 격납고, 굴뚝·사일로·배관 선반 사이를 꿰는 좁은 코스
//  · 코스 1 '운하 다리': 운하를 따라 다리 셋 밑을 지나 동쪽 끝에서 올라와, 남쪽 부지의 격납고와 굴뚝 사이로 돌아온다
//  · 코스 2 '폐공장': 북쪽 부지를 타원으로 돌며 격납고 둘, 배관 선반, 굴뚝 쌍, 사일로 숲을 꿴다
//  · 불빛은 모두 멈춰 있다 (깜빡임 없음)
import * as THREE from "../../vendor/three.module.min.js";
import { modelHigh } from "../modeltier.js";
import { toonMat, rustMat } from "../toon.js";
import { hullGeo, shipHull } from "../fleetwarmap.js";
import { fbm, sm, mix, frame, glow, course, corridor, tower, DEG } from "./racekit.js";

export const SIZE = 280;
const WATER = -2.2;
export function H(x, z) {
  const R = Math.hypot(x, z), d = Math.abs(z);
  let h = 3 + 1.2 * fbm(x * 0.05, z * 0.05, 2);
  h = mix(h, -5.5, 1 - sm(13, 25, d));
  h += 34 * sm(185, 250, R) * (0.7 + fbm(x * 0.02, z * 0.02, 2));
  return h;
}
const BR = [{ i: 2, y: 8 }, { i: 5, y: 8 }, { i: 8, y: 8 }];
function canal() {
  const P = [];
  for (let i = 0; i < 10; i++) {
    const x = -110 + i * 25, nearBr = [2, 5, 8].some((a) => Math.abs(i - a) <= 1);
    P.push({ p: [x, 7.5, nearBr ? 0 : 7 * Math.sin(i * 1.3)], fx: nearBr && [2, 5, 8].includes(i) ? "bridge" : undefined });
  }
  P.push([136, 13, -22], [122, 17, -52]);
  const fxs = { 2: "hangar", 3: "pair", 5: "rack", 6: "pair", 7: "hangar", 8: "pair" };
  for (let i = 0; i < 9; i++) {
    const x = 98 - i * 26, flat = [2, 7].some((a) => Math.abs(i - a) <= 1);
    P.push({ p: [x, flat ? 9.5 : 13 + 3 * Math.sin(i * 1.2), -72 + (flat ? 0 : 10 * Math.sin(i * 1.4))], fx: fxs[i] });
  }
  P.push([-134, 14, -48], [-128, 10, -22]);
  return P;
}
function ruin() {
  const P = [], N = 26;
  for (let i = 0; i < N; i++) {
    const th = (i / N) * 2 * Math.PI, hz = [6, 19].some((a) => Math.abs(i - a) <= 1);
    const x = 120 * Math.cos(th), z = 108 + 52 * Math.sin(th) + (hz ? 0 : 5 * Math.sin(i * 1.9));
    const fx = i === 6 || i === 19 ? "hangar" : i === 3 || i === 16 ? "rack" : [1, 9, 12, 22].includes(i) ? "pair" : undefined;
    P.push({ p: [x, hz ? 9.5 : 12 + 4 * Math.sin(i * 0.9), z], fx });
  }
  return P;
}
const V1 = canal(), V2 = ruin();
const startOf = (p0, p1, back = 24) => {
  p0 = p0.p || p0; p1 = p1.p || p1;
  const dx = p1[0] - p0[0], dz = p1[2] - p0[2], l = Math.hypot(dx, dz), x = p0[0] - (dx / l) * back, z = p0[2] - (dz / l) * back;
  return { pos: [x, Math.max(H(x, z), WATER + 6) + 0.3, z], yaw: Math.atan2(-dx, -dz) / DEG };
};
export const TRACKS = [
  course({ id: "canal", name: "운하 다리", level: 2, laps: 2, desc: "운하를 따라 다리 셋 밑을 지나 동쪽 끝에서 올라와, 남쪽 부지의 격납고와 굴뚝 사이로 돌아오는 코스" }, V1, { start: startOf(V1[0], V1[1]) }),
  course({ id: "ruin", name: "폐공장", level: 3, laps: 2, desc: "북쪽 폐공단을 돌며 지붕 뚫린 격납고와 배관 선반, 굴뚝 쌍과 사일로 숲을 꿰는 좁은 코스" }, V2, { start: startOf(V2[0], V2[1]) }),
];
const FX = TRACKS.flatMap((t) => t.gates.filter((g) => g.fx));
const CON = 0x8a8a86, RUST = 0x8a5a3a, STEEL = 0x6a7280, YEL = 0xd0a030;

function build(w) {
  const near = corridor(TRACKS);
  const R = (n) => fbm(n * 7.7, n * 3.1, 2);
  w.terrain(H, (x, y, z) => {
    if (y < WATER + 1) return 0x3a403e;
    return fbm(x * 0.06, z * 0.06, 3) > 0.55 ? 0x6a6a64 : 0x7a7a74;
  }, { seg: modelHigh() ? 250 : 190, flat: "dirt", flatTint: "0.85, 0.85, 0.85", rockTint: "0.7, 0.7, 0.7", rockLo: 0.5, rockHi: 0.75 });
  w.water(WATER, 0x3a5a62);
  const placed = [];
  const stk = (x, z, r, h) => { if (!near(x, z, r + 10)) return; const g = Math.max(H(x, z), WATER); w.cyl(x, g - 1, z, r, h + 1, RUST, { mat: "std:concrete", tile: 8, rt: r * 0.75 }); glow(w, x, g + h + 0.4, z, r * 1.2, 0.5, r * 1.2, 0xff5a38); placed.push([x, z, r]); };
  const silo = (x, z) => { if (!near(x, z, 14)) return; const g = H(x, z); for (let k = 0; k < 3; k++) { const a = k * 2.1, sx = x + Math.cos(a) * 6.5, sz = z + Math.sin(a) * 6.5; w.cyl(sx, g - 0.5, sz, 5, 26 + k * 3, k % 2 ? 0x9a9a94 : 0x8a8a86, { mat: "std:concrete", tile: 8 }); w.cyl(sx, g + 26 + k * 3, sz, 5, 2, 0x5a6068, { rt: 1.5 }); } placed.push([x, z, 12]); };
  for (const q of FX) {
    const [x, y, z] = q.p, F = frame(x, z, q.yaw), g0 = Math.max(H(x, z), 3);
    if (q.fx === "bridge") {     // 운하를 가로지르는 다리: 상판은 비행 방향의 수직
      const dy = y + 8.5, L = 92;
      w.box(x, dy, z, L, 2.2, 14, CON, { mat: "std:concrete", tile: 6, ry: q.yaw });
      for (const s of [-1, 1]) { w.box(F.X(0, s * 7.2), dy + 2.2, F.Z(0, s * 7.2), L, 1.4, 0.6, STEEL, { ry: q.yaw }); glow(w, F.X(0, s * 6.9), dy - 0.1, F.Z(0, s * 6.9), L - 4, 0.2, 0.3, 0xffd9a0, { ry: q.yaw }); }
      for (const s of [-1, 1]) for (const t of [-1, 1]) { const px = F.X(s * 30, t * 4), pz = F.Z(s * 30, t * 4); w.box(px, H(px, pz) - 1, pz, 2.6, dy - H(px, pz) + 1, 2.6, CON, { mat: "std:concrete", tile: 5, ry: q.yaw }); }
      w.box(F.X(0, 0), dy - 1.4, F.Z(0, 0), L * 0.9, 1.4, 4, 0x5a5f66, { ry: q.yaw });
    } else if (q.fx === "hangar") {
      for (const s of [-1, 1]) w.box(F.X(s * 10, 0), g0 - 1, F.Z(s * 10, 0), 2, 15, 36, 0x7a7a76, { mat: "std:concrete", tile: 5, ry: q.yaw });
      for (let k = -1; k <= 1; k++) w.box(F.X(0, k * 12.5), g0 + 13.5, F.Z(0, k * 12.5), 22, 1.6, 8.5, 0x6a6a68, { mat: "std:metal", tile: 4, ry: q.yaw });   // 지붕은 군데군데 뚫려 있다
      for (const k of [-0.5, 0.5]) w.box(F.X(0, k * 12.5 * 2 * 0.5), g0 + 13.5, F.Z(0, k * 12.5), 0.5, 0.5, 8, 0x5a5f66, { ry: q.yaw, col: false });
      glow(w, F.X(0, 0), g0 + 12.5, F.Z(0, 0), 0.4, 0.2, 30, 0xffe0b0, { ry: q.yaw });
      w.box(F.X(11.5, 6), g0 + 4, F.Z(11.5, 6), 6, 1.4, 7, RUST, { ry: q.yaw + 18, rz: 22, col: false });   // 무너진 벽 조각
    } else if (q.fx === "rack") {   // 배관 선반: 양쪽 기둥 + 위 들보 + 지나가는 굵은 배관
      const top = y + 9;
      for (const s of [-1, 1]) { const px = F.X(s * 15, 0), pz = F.Z(s * 15, 0); w.box(px, H(px, pz) - 1, pz, 1.6, top - H(px, pz) + 1, 1.6, YEL, { mat: "std:metal", ry: q.yaw }); }
      w.box(x, top, z, 32, 1.4, 1.6, YEL, { mat: "std:metal", ry: q.yaw });
      for (const u of [-5, 0, 5]) { const a = [F.X(u, -30), top + 1.8, F.Z(u, -30)], b = [F.X(u, 30), top + 1.8, F.Z(u, 30)]; w.pipe(a[0], a[1], a[2], b[0], b[1], b[2], 1.0, u ? 0x7a8088 : 0x9a5a3a, { mat: "std:metal" }); }
    } else if (q.fx === "pair") {
      stk(F.X(-17, 3), F.Z(-17, 3), 3.4, 52); stk(F.X(18, -4), F.Z(18, -4), 3, 44);
    }
  }
  // 사일로 · 굴뚝 · 컨테이너 더미
  let n = 0;
  for (let i = 0; i < 500 && n < 14; i++) {
    const x = (R(i + 1) - 0.5) * 300, z = (R(i + 60) - 0.5) * 300;
    if (Math.abs(z) < 40 || Math.hypot(x, z) > 190 || placed.some(([px, pz, pr]) => Math.hypot(px - x, pz - z) < pr + 24)) continue;
    if (i % 2) silo(x, z); else stk(x, z, 3 + R(i) * 1.5, 34 + R(i + 9) * 24); n++;
  }
  for (let i = 0; i < 90; i++) {
    const x = (R(i * 3 + 5) - 0.5) * 320, z = (R(i * 3 + 9) - 0.5) * 320;
    if (Math.abs(z) < 28 || Math.hypot(x, z) > 200 || !near(x, z, 16)) continue;
    w.container(x, H(x, z) + 1.3 + (i % 3 === 0 ? 2.6 : 0), z, (i * 47) % 180, [0xb5452f, 0x3a6a8a, 0x8a8a40, 0x6a5a4a][i % 4]);
  }
  for (let i = 0; i < 100; i++) { const x = (R(i * 7 + 3) - 0.5) * 340, z = (R(i * 7 + 8) - 0.5) * 340; if (near(x, z, 16) && H(x, z) > 0) w.rock(x, z, 0.8 + R(i) * 2, 0x6a6a66); }
  for (let i = 0; i < 26; i++) { const a = i / 26 * 6.28 + 0.1, d = 238 + R(i) * 30, x = d * Math.cos(a), z = d * Math.sin(a); tower(w, x, H(x, z) - 2, z, 22 + R(i + 5) * 14, 22 + R(i + 9) * 14, 50 + R(i + 3) * 70, 0x8a8f98, { rim: 0xffd9a0 }); }
  for (const t of TRACKS) {
    const [x, y, z] = t.start.pos;
    if (y - H(x, z) > 1) w.cyl(x, H(x, z) - 1, z, 5.5, y - H(x, z) + 0.7, 0x6a6a66, { mat: "std:concrete", tile: 4 });   // 운하 위 출발대는 기둥 위에
    w.cyl(x, y - 0.65, z, 7, 0.4, 0x25272c, { mat: "std:panel", tile: 4, col: false });
  }
}

export default {
  id: "race_industrial", real: "urban",
  name: "폐공단", desc: "운하가 가로지르는 낡은 공단. 다리 밑, 지붕 뚫린 격납고, 굴뚝과 사일로, 배관 선반 사이로 좁게 꿴다",
  size: SIZE, ceiling: 180, seed: 8306,
  env: {
    sky: { top: 0x6a86a8, horizon: 0xe0c8a8, bottom: 0xa89a88 }, sunDir: [-0.5, 0.3, -0.6], sunColor: 0xffd8a8, sun: 2.5, sunDisc: 3,
    horizonGlow: 0xc8946a, hemi: 0.85, hemiSky: 0xb8c4d8, hemiGround: 0x6a6258, cloud: 0.55, cloudLit: 0xffe0b8, cloudDark: 0x7a7a88,
    fog: { color: 0xc4b8a8, near: 240, far: 1700 }, exposure: 1.02, glow: 1.8, bloom: { strength: 0.3, radius: 0.5, threshold: 0.92 },
  },
  spawn: TRACKS[0].start,
  thumb: { pos: [-150, 90, -140], look: [20, 10, 0] },
  build,
  nameOnly: true,
  tracks: TRACKS, tracking: [],
};

// ═══════════════════════════════════════════════════════════════════════════════════════════
// 레이싱 전용 맵: 적 기함 침투 — 우주에서 격납고로 뛰어들어 정비 통로와 동력로를 지나, 부서진 선체 틈으로 빠져나온다
//  · 배는 x 축을 따라 누워 있다: 함수 격납고 입구(-190) → 격납고 → 통로 → 구형 동력로실(중심 110) → 찢어진 탈출로 → 밖(+255)
//  · 코스 1 '침투' 는 한 번에 완주, 코스 2 '침투 순환' 은 밖으로 나와 갑판 위를 날아 다시 돌입한다. 안쪽 길은 두 코스가 같다
//  · 움직이는 것: 환풍기(테두리에서 안쪽으로 뻗은 날개) · 여닫는 문 · 노심 고리. 가운데 길은 늘 열려 있어 욕심내서 바짝 붙을 때만 부딪힌다. 빛은 모두 멈춰 있다
//  · 배포 파일 수 제한 때문에 따로 떼지 않고 이 파일에 함께 둔다
const WY = 118, CO = [110, WY, 0], CR = 62;   // 동력로실 중심 · 반지름
const IRON = 0xa39a92, IRD = 0x7e7771, OXD = 0x8f6552, AMB = 0xff9a4a, LAMP = 0xffc890, COOL = 0x6fc4d8;
const loopAt = (deg, r, y) => [CO[0] + r * Math.cos(deg * DEG), y, r * Math.sin(deg * DEG)];
const HANGAR = [{ p: [-190, 122, 0], t: "square", w: 6, h: 4.6 }, [-160, 119, -9], [-130, 125, 9], [-100, 118, -6], { p: [-70, 118, 0], t: "square", w: 4.4, h: 4 }];
const DUCT = [[-42, 118, 2], [-14, 115, -8], [14, 109, -22], [40, 106, -31]];
const CORE = [-128, -88, -46, -4, 38, 80, 122, 164, 206, 248, 284].map((a, i) => loopAt(a, 43, 106 + i * 3.3));
const OUT = [[166, 141.5, -20], [194, 143.5, -6], [224, 147, 3], { p: [256, 150, 7], r: 2.4 }];
const INNER = [...HANGAR, ...DUCT, ...CORE, ...OUT];
const DIVE = [[-270, 157, 60], [-246, 146, 36], [-221, 132, 13]];
const BACK = [[284, 163, 26], [276, 184, 58], [240, 203, 62], [198, 208, 34], [150, 207, -4], [104, 209, -36], [54, 207, -30], [8, 206, 6], [-40, 207, 34], [-88, 206, 22], [-136, 200, 4], [-184, 188, 12], [-232, 170, 38], [-266, 150, 50], [-262, 136, 24], [-230, 126, 4]];
const S1 = { pos: [-292, 157.4, 82], yaw: -135 };
const WTRACKS = [
  course({ id: "breach", name: "침투", level: 3, desc: "격납고로 돌입해 통로와 동력로를 지나, 무너지는 선체를 빠져나온다" }, [...DIVE, ...INNER, { p: [288, 154, 9], r: 2.6 }], { loop: false, start: S1 }),
  course({ id: "breachloop", name: "침투 순환", level: 3, laps: 2, desc: "빠져나온 뒤 갑판 위를 날아 다시 돌입하는 순환 코스" }, [...INNER, ...BACK], { start: { pos: [-222, 121.4, 3], yaw: -90 } }),
];
// 경로를 따라 통을 두른다: P 점 목록(부드럽게 이은 곡선), r 안쪽 반지름, step 간격. each(i, n, 중심, 방향) 으로 마디마다 덧붙인다
const V = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
function plateAt(w, c, yaw, pitch, a, r, sx, sy, sz, col, o = {}) {   // 축(yaw, pitch) 둘레 각도 a 의 판: 안쪽 면이 r 에 온다
  const cy = Math.cos(yaw), syw = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), R = r + sy / 2, u = Math.cos(a) * R, v = Math.sin(a) * R;
  const x = c[0] + cy * u + syw * sp * v, y = c[1] + cp * v, z = c[2] - syw * u + cy * sp * v;
  return w.box(x, y - sy / 2, z, sx, sy, sz, col, { ry: yaw / DEG, rx: pitch / DEG + (o.tx || 0), rz: a / DEG + 90 + (o.tz || 0), ...o });
}
// 철판 셰이더: 판 이음새 · 볼트 · 판마다 다른 밝기 (면 UV 가 m 단위) + 내부 조명 몇 개를 계산으로 비춘다 (실제 광원 없음 · 밝기 고정)
const LITES = [[-162, 138, 0, 46, 0xffd2a0, 1], [-112, 138, 0, 46, 0xffd2a0, 1], [-78, 122, 0, 26, 0xffc890, 0.6], [-28, 122, -3, 30, 0xffd2a0, 0.9], [26, 112, -27, 30, 0xffd2a0, 0.9], [110, 118, 0, 78, 0xff8a3c, 1.5], [196, 143, -5, 34, 0xff6a2c, 1.0]];
function hullTune(m, key) {
  if (!key.startsWith("plate") && !key.startsWith("iron")) return;
  const plate = key.startsWith("plate"), prev = m.onBeforeCompile, key0 = m.customProgramCacheKey ? m.customProgramCacheKey.call(m) : "";
  const lp = LITES.map((l) => new THREE.Vector4(l[0], l[1], l[2], l[3])), lc = LITES.map((l) => new THREE.Color(l[4]).multiplyScalar(l[5]));
  m.onBeforeCompile = function (sh, r) {
    if (prev) prev.call(this, sh, r);
    sh.uniforms.uLp = { value: lp }; sh.uniforms.uLc = { value: lc };
    sh.vertexShader = "varying vec3 vHp; varying vec3 vHn; varying vec2 vHu;\n" + sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n  vHp = position; vHn = normal; vHu = uv;");
    sh.fragmentShader = `varying vec3 vHp; varying vec3 vHn; varying vec2 vHu; uniform vec4 uLp[${lp.length}]; uniform vec3 uLc[${lp.length}];\n` + sh.fragmentShader
      .replace("#include <color_fragment>", "#include <color_fragment>\n" + (plate ? `  { vec2 u = vHu; float row = floor( u.y / 6.6 ), rr = fract( sin( row * 91.7 ) * 4371.3 ), wd = 8.0 + 9.0 * rr; vec2 c = vec2( ( u.x + rr * 9.0 ) / wd, u.y / 6.6 ), f = fract( c );
    float v = fract( sin( dot( floor( c ), vec2( 12.98, 78.23 ) ) ) * 43758.5 ), px = max( fwidth( u.x ), fwidth( u.y ) ), far = clamp( 0.16 / px, 0.0, 1.0 ); vec2 e = min( f, 1.0 - f ) * vec2( wd, 6.6 );
    float d = min( e.x, e.y ), seam = 1.0 - smoothstep( 0.03, 0.03 + max( 0.05, px * 1.5 ), d ); vec2 b = abs( fract( e / 0.62 ) - 0.5 ) * 0.62; float bolt = ( 1.0 - smoothstep( 0.05, 0.05 + max( 0.03, px ), length( b ) ) ) * step( d, 0.62 ) * clamp( 0.03 / px, 0.0, 1.0 );
    diffuseColor.rgb *= mix( 1.0, 0.88 + 0.24 * v, 0.4 + 0.6 * far ) * ( 1.0 - 0.5 * seam * far ) * ( 1.0 + 0.3 * smoothstep( 0.08, 0.16, d ) * ( 1.0 - smoothstep( 0.16, 0.34, d ) ) * far ) * ( 1.0 - 0.3 * bolt ); }` : ""))
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
  { vec3 n = normalize( vHn ), a = vec3( 0.0 ); for ( int i = 0; i < ${lp.length}; i ++ ) { vec3 q = uLp[ i ].xyz - vHp; if ( i == 5 ) q.y *= 0.25; float l = length( q ), k = max( 0.0, 1.0 - l / uLp[ i ].w ); a += uLc[ i ] * k * k * ( 0.25 + 0.75 * max( 0.0, dot( n, q / l ) ) ); } totalEmissiveRadiance += diffuseColor.rgb * a * 1.6; }`);
  };
  m.customProgramCacheKey = () => key0 + "|hulltune" + (plate ? 1 : 0);
  rustMat(m, 34, 0.55, 1.1);
}
function buildShip(w) {
  const R = (n) => { const s = Math.sin(n * 127.1 + 3.7) * 43758.5453; return s - Math.floor(s); };
  const P = { mat: "plate", tile: 1 }, M = { mat: "iron", tile: 1 }, C = { mat: "plate:", tile: 1 }, F = { col: false };
  const PARK = [];
  // ── 격납고: x -190..-70, z ±34, y 98..146 ──
  for (let i = 0; i < 8; i++) {
    const x = -182.5 + i * 15;
    w.box(x, 95, 0, 15.2, 3, 72, i % 2 ? IRD : 0x5a514a, P); w.box(x, 146, 0, 15.2, 3, 72, IRD, P);
    for (const s of [-1, 1]) {
      w.box(x, 97, s * 36, 15.2, 50, 3, i % 3 ? IRON : OXD, C);
      w.box(x - 7.5, 97, s * 33.4, 2.2, 50, 3, IRD, M);                          // 갈비뼈
      w.box(x, 112, s * 32.6, 13, 0.7, 5, IRD, { ...M }); glow(w, x, 111.6, s * 30.4, 9, 0.3, 0.3, LAMP);
      if (i > 0 && i < 7) for (const y of [98, 112.8]) {   // 거치대에 세워 둔 적 전투기
        w.box(x, y - 0.4, s * 30, 2.2, 1.4, 6, IRD, M); w.col.addBox(new THREE.Vector3(x, y + 2.4, s * 29.4), new THREE.Vector3(3.2, 1.2, 4)); PARK.push([x, y + 2.6, s * 29.4, s]);
      }
    }
    w.box(x - 7.5, 143.4, 0, 2.4, 2.8, 70, IRON, M); if (i % 2) glow(w, x, 145.6, 0, 1.2, 0.4, 26, LAMP);
  }
  for (const s of [-1, 1]) {
    w.box(-130, 139.5, s * 15, 116, 1.4, 1.6, OXD, M);                            // 천장 기중기 궤도
    for (const [x, l] of [[-168, 10], [-146, 7], [-114, 12], [-90, 8]]) { w.box(x, 137.6, s * 15, 4, 2.2, 4, IRD, M); wireV(w, x, 137.6 - l, s * 15, l); w.box(x, 134.4 - l, s * 15, 3.4, 3.2, 3.4, s > 0 ? IRON : OXD, C); }
    w.cyl(-116, 142, s * 24, 3, 2.6, IRD, M); w.box(-119.5, 140.6, s * 24, 7, 1.2, 1.2, IRON, { ...M, rz: -14, ...F });   // 천장 포탑 (꺼져 있다)
  }
  {   // 전투기는 함대전과 같은 모델 (한 번에 그린다)
    const g = hullGeo("fi", 1), bb = new THREE.Box3().setFromBufferAttribute(g.hull.attributes.position).getSize(new THREE.Vector3()), k = 13 / Math.max(bb.x, bb.y, bb.z), D = new THREE.Object3D();
    for (const [q, m] of [[g.hull, (w._shipM ||= shipHull())], [g.glow, (w._shipG ||= new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }))]]) { const im = new THREE.InstancedMesh(q, m, PARK.length); PARK.forEach(([x, y, z, s], i) => { D.position.set(x, y, z); D.rotation.set(0, s > 0 ? Math.PI : 0, 0); D.scale.setScalar(k); D.updateMatrix(); im.setMatrixAt(i, D.matrix); }); im.frustumCulled = false; w.scene.add(im); w.disposables.push(q); }
  }
  // 함수 입구: 두꺼운 문틀 + 갈라진 턱
  for (const s of [-1, 1]) { w.box(-192, 97, s * 27, 8, 50, 20, IRON, P); glow(w, -196.2, 108, s * 16.6, 0.4, 28, 0.5, AMB); }
  w.box(-192, 134, 0, 8, 14, 34, IRON, P); w.box(-192, 96, 0, 8, 13, 34, IRON, P); glow(w, -196.2, 134.2, 0, 0.4, 0.5, 33, AMB); w.box(-196.6, 135.5, 0, 0.8, 5, 30, 0xffffff, { mat: "std:hazard", tile: 5, ...F });
  // 격납고 안쪽 벽: 반쯤 열린 방폭문 (구멍 24 x 17)
  for (const s of [-1, 1]) { w.box(-70, 97, s * 24, 5, 50, 24, OXD, P); w.box(-73, 109, s * 13.4, 1.2, 18, 1.6, 0xffffff, { mat: "std:hazard", tile: 3 }); }
  w.box(-70, 127, 0, 5, 20, 24, OXD, P); w.box(-70, 96, 0, 5, 13, 24, OXD, P);
  // ── 정비 통로 · 탈출로 ──
  const curve = (pts) => { const at = (i) => pts[Math.max(0, Math.min(pts.length - 1, i))]; return (t) => { const n = pts.length - 1, f = Math.min(n - 1e-6, Math.max(0, t * n)), i = Math.floor(f), u = f - i, a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2); return b.map((_, k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * u + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * u * u + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * u * u * u)); }; };
  const tube = (pts, n, r, sides, fn) => { const f = curve(pts); for (let i = 0; i < n; i++) { const a = f(i / n), b = f((i + 1) / n), c = V(a, b, 0.5), d = b.map((v, k) => v - a[k]), L = Math.hypot(...d); fn(i, c, Math.atan2(d[0], d[2]), -Math.asin(d[1] / L), L, r, (2 * Math.PI) / sides, 2 * r * Math.tan(Math.PI / sides)); } };
  const D0 = [[-69, 118, 0], ...DUCT.map((p) => p.slice()), [62, 106, -31]];
  tube(D0, 26, 12.5, 8, (i, c, yw, pt, L, r, da, wd) => {
    if (c[0] > 59) return;
    for (let k = 0; k < 8; k++) plateAt(w, c, yw, pt, k * da + da / 2, r, wd + 0.9, 1.2, L + 0.8, [IRON, IRD, IRON, OXD][(k + (i >> 1)) % 4], k % 2 ? C : P);
    if (i % 3 === 0) for (let k = 0; k < 8; k++) plateAt(w, c, yw, pt, k * da + da / 2, r - 1.1, wd - 0.4, 1.3, 1.3, IRD, M);
    for (const a of [0.42, 2.75, 3.6, 5.85]) plateAt(w, c, yw, pt, a, r - 1.5, 0.9, 0.9, L + 0.6, a > 3 ? OXD : 0x6a625a, { ...M, ...F });   // 배관
    if (i % 3 === 1) for (const a of [0.02, Math.PI - 0.02]) plateAt(w, c, yw, pt, a, r - 0.35, 0.5, 0.3, 3, LAMP, { mat: "glow", ao: false, ...F });
  });
  // ── 동력로실: 안쪽을 보는 판으로 두른 구 (드나드는 구멍은 비운다) ──
  const HOLE = [[57, 106, -31, 17], [163, 141.3, -21.6, 22]];
  for (let j = 0; j < 11; j++) {
    const la = (-75 + j * 15) * DEG, n = Math.max(6, Math.round(26 * Math.cos(la))), cr = Math.cos(la);
    for (let i = 0; i < n; i++) {
      const a = ((i + (j % 2) * 0.5) / n) * Math.PI * 2, x = CO[0] + Math.cos(a) * cr * (CR + 1.5), y = WY + Math.sin(la) * (CR + 1.5), z = Math.sin(a) * cr * (CR + 1.5);
      if (HOLE.some((h) => Math.hypot(x - h[0], y - h[1], z - h[2]) < h[3])) continue;
      w.box(x, y - 1.5, z, (2 * Math.PI * CR * cr) / n + 1.6, 3, 17.4, [IRD, 0x5a5049, IRD, OXD][(i * 3 + j) % 4], { ...P, ry: Math.atan2(-Math.cos(a), -Math.sin(a)) / DEG, rx: 90 + la / DEG });
    }
  }
  w.cyl(CO[0], 54, 0, 42, 4, IRD, P); w.cyl(CO[0], 176, 0, 40, 4, IRD, P);
  // 구멍 둘레 목: 통로와 구 사이의 틈을 두꺼운 고리로 막는다
  for (const [c, yw, pt] of [[[57, 106, -31], Math.PI / 2, 0], [[163, 141.3, -21.6], 1.06, -0.05]]) for (let k = 0; k < 12; k++) plateAt(w, c, yw, pt, (k / 12) * 2 * Math.PI, 12.4, 7.4, 7.5, 7, k % 3 ? IRON : OXD, P);
  for (const y of [88, 118, 148]) { const r = Math.sqrt(CR * CR - (y - WY) ** 2) - 3; for (let i = 0; i < 28; i++) { const a = (i / 28) * 2 * Math.PI, x = CO[0] + Math.cos(a) * r, z = Math.sin(a) * r; if (HOLE.some((h) => Math.hypot(x - h[0], y - h[1], z - h[2]) < h[3])) continue; w.box(x, y, z, 4, 0.7, (2 * Math.PI * r) / 28 + 0.6, IRON, { ...M, ry: -a / DEG }); if (i % 4 === 0) glow(w, x, y + 5, z, 0.4, 0.5, 2.6, LAMP, { ry: -a / DEG }); } }
  w.cyl(CO[0], 58, 0, 4.4, 120, 0xe06a24, { mat: "glow", col: false }); w.col.addCapsule(new THREE.Vector3(CO[0], 60, 0), new THREE.Vector3(CO[0], 176, 0), 8.5);
  for (let i = 0; i < 9; i++) for (let k = 0; k < 8; k++) { const a = (k / 8) * 2 * Math.PI + (i % 2) * 0.39, y = 62 + i * 12.6; w.box(CO[0] + Math.cos(a) * 7.4, y, Math.sin(a) * 7.4, 2, 10, 1.7, IRD, { ...M, ry: -a / DEG, ...F }); w.box(CO[0] + Math.cos(a) * 7.8, y + 10, Math.sin(a) * 7.8, 2.4, 2.6, 6.6, i % 2 ? OXD : IRON, { ...M, ry: -a / DEG, ...F }); }
  for (let j = 0; j < 4; j++) {   // 냉각 기둥
    const a = (j * 90 + 45) * DEG, x = CO[0] + Math.cos(a) * 23, z = Math.sin(a) * 23;
    w.cyl(x, 74, z, 3.8, 88, IRON, { ...M, rt: 3 }); for (const [y, c] of [[84, OXD], [100, IRD], [124, OXD], [142, IRD]]) w.cyl(x, y, z, 4.8, 2.2, c, { ...M, ...F }); w.cyl(x, 114, z, 4.3, 2.6, COOL, { mat: "glow", ...F });
    for (const y of [92, 134]) w.pipe(x, y, z, CO[0] + Math.cos(a) * 7, y, Math.sin(a) * 7, 1.1, OXD, { mat: "iron" });
  }
  // ── 탈출로: 갈수록 판이 떨어져 나가 별이 보인다 ──
  tube([[163, 141.3, -21.6], [194, 143.5, -6], [224, 147, 3], [252, 149.5, 7]], 15, 13, 9, (i, c, yw, pt, L, r, da, wd) => {
    const b = i / 15;
    for (let k = 0; k < 9; k++) { const q = R(i * 17 + k * 5); if (q < b * 0.5) continue; const o = R(i * 7 + k * 31) < b * 0.8 ? R(i + k * 3) * 4 : 0; plateAt(w, c, yw, pt, k * da, r + o, wd + 0.9, 1.4, L + 0.6, [IRON, IRD, OXD, IRD][(k * 3 + i) % 4], { ...P, tx: (R(i + k) - 0.5) * o * 5, tz: (R(i * 2 + k) - 0.5) * o * 5 }); }
    if (i % 2 === 0) for (let k = 0; k < 9; k++) if (R(i * 3 + k * 11) > b * 0.55) plateAt(w, c, yw, pt, k * da, r - 0.9, wd - 0.2, 1.8, 1.5, IRD, M);
    if (i % 3 === 1) for (const a of [1.1, 3.9]) plateAt(w, c, yw, pt, a + i, r - 0.4, 4, 0.4, 2.6, 0xd85a20, { mat: "glow", ao: false, ...F });   // 달아오른 틈
  });
  for (let i = 0; i < 46; i++) { const a = R(i) * 6.28, d = 17 + R(i + 50) * 26, x = 206 + R(i + 90) * 90, q = 0.6 + R(i + 7) * 2.6; w.box(x, 146 + Math.sin(a) * d, 4 + Math.cos(a) * d, q * 1.7, q * 0.35, q, [IRON, IRD, OXD][i % 3], { ...M, rx: R(i + 3) * 180, ry: R(i + 4) * 360, ...F }); }
  // ── 바깥 선체: 층층이 겹친 장갑. 안쪽 공간을 감싸고 갑판(y 186~194)이 순환 코스의 바닥이 된다 ──
  const deck = (x) => (x < -70 ? 168 + (x + 190) * 0.12 : x < 40 ? 184 : x < 185 ? 188 : 176);
  for (let i = 0; i < 28; i++) {
    const x = -184 + i * 15.6, y = deck(x), hz = x < -70 ? 54 + (x + 190) * 0.16 : x < 185 ? 76 : 60 - (x - 185) * 0.25, k = R(i + 11);
    if (x > 244) continue;
    const top = i % 3 ? 5 : 7, torn = x > 185;
    w.box(x, y - 5, 0, 15.8, top, hz * 1.5, IRD, P);
    for (const s of [-1, 1]) {
      w.box(x, y - 13, s * hz * 0.86, 15.8, 5, hz * 0.42, i % 5 ? IRD : OXD, { ...P, rx: s * 28 });
      if (!torn || k > 0.35) w.box(x, 116, s * hz, 15.8, y - 130, 4, i % 5 === 2 ? OXD : IRON, C);
      w.box(x, 74, s * (hz - 3), 15.8, 44, 4, IRD, { ...P, rx: s * -8 });
      if (i % 2) glow(w, x, 128 + (i % 3) * 7, s * (hz + 2.1), 8, 0.6, 0.3, LAMP);
    }
    w.box(x, x < -70 ? 74 : 48, 0, 15.8, 6, hz * 1.7, IRD, P);
  }
  for (const [x, z, s] of [[-150, -34, 1], [-104, -30, 1], [-62, -26, 1.2], [-14, -34, 1.3], [30, 34, 1.3], [76, 22, 1.4], [122, 34, 1.4], [170, -26, 1.3], [-20, 58, 1], [92, -62, 1]]) {   // 갑판 포탑
    const y = deck(x) + 1; w.cyl(x, y, z, 8 * s, 4 * s, IRD, M); w.box(x, y + 4 * s, z, 13 * s, 5 * s, 11 * s, OXD, P); for (const o of [-2.6, 2.6]) w.pipe(x - 6 * s, y + 6.6 * s, z + o * s, x - 22 * s, y + 8 * s, z + o * s, 0.9 * s, 0x5a514a, { mat: "iron" });
  }
  for (const [x, z, h] of [[-118, 32, 26], [-60, 6, 30], [28, 12, 34], [76, -12, 30], [128, 16, 38], [174, 42, 30]]) { const y = deck(x); w.box(x, y, z, 7, h, 5, IRON, P); w.box(x, y + h, z, 11, 3, 8, IRD, M); glow(w, x - 3.7, y + h * 0.7, z, 0.3, 0.8, 3.6, LAMP); w.cyl(x, y + h + 3, z, 0.4, 12, IRD, { ...M, ...F }); }   // 감시탑 사이를 꿴다
  for (const s of [-1, 1]) { w.box(-214, 82, s * 34, 52, 26, 16, OXD, { ...P, ry: s * -9 }); w.box(-244, 87, s * 29, 24, 14, 9, IRD, { ...P, ry: s * -16 }); }   // 아래턱 충각
  // ── 출발대 · 멀리 아군함 · 행성 ──
  w.box(S1.pos[0], S1.pos[1] - 1.7, S1.pos[2], 11, 1.4, 11, 0x6d757d, { ...P, ry: 45 }); glow(w, S1.pos[0], S1.pos[1] - 0.28, S1.pos[2], 0.4, 0.06, 9, 0x8fc8d8, { ry: 45 });
  const L2 = WTRACKS[1].start.pos; w.box(L2[0], L2[1] - 1.7, L2[2], 12, 1.4, 12, 0x5a514a, P); w.box(L2[0], L2[1] - 24, L2[2], 4, 22.4, 4, IRD, M);
  for (const [k, x, y, z, s, a] of [["bat", -520, 190, 330, 190, 2.2], ["cru", -380, 110, 480, 120, 1.9], ["flag", 560, 210, 330, 240, -1.8], ["des", 470, 120, -330, 90, -1.2], ["car", 120, 60, 620, 200, 1.7]]) {
    const g = hullGeo(k, 0, 0), G = new THREE.Group(); G.add(new THREE.Mesh(g.hull, (w._shipM ||= shipHull())), new THREE.Mesh(g.glow, (w._shipG ||= new THREE.MeshBasicMaterial({ vertexColors: true, fog: false })))); G.scale.setScalar(s); G.position.set(x, y, z); G.rotation.y = a; w.scene.add(G); w.disposables.push(g.hull, g.glow);
  }
  w.disposables.push(w._shipM, w._shipG);
  const pl = new THREE.Mesh(new THREE.SphereGeometry(900, 40, 28), new THREE.MeshLambertMaterial({ color: 0x9a5a34, fog: false })); pl.position.set(900, -900, -1700); w.scene.add(pl); w.disposables.push(pl.geometry, pl.material);
  {   // 배 아래쪽 하늘의 별 (하늘 재질은 지평선 위에만 별이 있다)
    const n = 900, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const u = -R(i + 0.3) * 0.98, t = R(i + 700.7) * 6.283, c = Math.sqrt(1 - u * u); a.set([Math.cos(t) * c * 3000, u * 3000, Math.sin(t) * c * 3000], i * 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(a, 3)); const m = new THREE.PointsMaterial({ color: 0xa8a49c, size: 1.4, sizeAttenuation: false, fog: false, depthWrite: false }), p = new THREE.Points(g, m); p.frustumCulled = false; p.renderOrder = -5; w.scene.add(p); w.disposables.push(g, m);
  }
  // ── 움직이는 것 ──
  const mat = rustMat(toonMat({ color: 0x7d7068, spec: 0.4 }), 14, 0.8, 0.9), hz = toonMat({ color: 0xc89a3a }), mv = [], f = curve(D0); w.disposables.push(mat, hz);
  const dirAt = (t) => { const a = f(t - 0.01), b = f(t + 0.01), d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(); const g = new THREE.Group(); g.position.set(...f(t)); g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), d); w.scene.add(g); return g; };
  const blade = new THREE.BoxGeometry(2.6, 4.6, 0.4); w.disposables.push(blade);
  for (const [t, v] of [[0.36, 0.7], [0.72, -0.9]]) {   // 환풍기: 날개 끝은 가운데에서 7m 떨어져 있다
    const g = dirAt(t); for (let k = 0; k < 6; k++) { const h = new THREE.Group(), b = new THREE.Mesh(blade, mat); h.rotation.z = (k / 6) * Math.PI * 2; b.position.y = 9.4; b.rotation.y = 0.5; h.add(b); g.add(h); w.rider(b, [[0, 0, 0, 1.3, 2.3, 0.3]]); }
    mv.push((dt) => { g.rotateZ(v * dt); });
  }
  const door = new THREE.BoxGeometry(7, 24, 1.4), lip = new THREE.BoxGeometry(0.7, 24, 1.6); w.disposables.push(door, lip);
  for (const [t, ph] of [[0.55, 0], [0.88, 2]]) {   // 여닫는 문: 가장 닫혔을 때도 가운데 10m 가 열려 있다
    const g = dirAt(t), L = [-1, 1].map((s) => { const d = new THREE.Mesh(door, mat), e = new THREE.Mesh(lip, hz); e.position.x = -s * 3.3; d.add(e); g.add(d); w.rider(d, [[0, 0, 0, 3.5, 12, 0.7]]); return [d, s]; });
    mv.push((dt, time) => { for (const [d, s] of L) d.position.x = s * (10.3 + 1.7 * Math.sin(time * 0.8 + ph)); });
  }
  const tor = new THREE.TorusGeometry(13.5, 1, 8, 36), arm = new THREE.BoxGeometry(2.2, 1.4, 6); w.disposables.push(tor, arm);
  for (const [y, v] of [[104, 0.35], [130, -0.28], [150, 0.22]]) { const g = new THREE.Group(), q = new THREE.Mesh(tor, mat); q.rotation.x = Math.PI / 2; g.add(q); for (let k = 0; k < 4; k++) { const h = new THREE.Group(), b = new THREE.Mesh(arm, mat); h.rotation.y = (k / 4) * Math.PI * 2; b.position.z = 10.6; h.add(b); g.add(h); } g.position.set(CO[0], y, 0); w.scene.add(g); mv.push((dt) => { g.rotation.y += v * dt; }); }
  w.updaters.push((dt, time) => { for (const m of mv) m(dt, time); }); for (const m of mv) m(0, 0);
}
const wireV = (w, x, y, z, l) => w.pipe(x, y, z, x, y + l, z, 0.18, 0x2a2622, { col: false, mat: "iron" });

export const warship = {
  id: "race_warship", tune: hullTune,
  name: "적 기함 침투", desc: "격납고로 뛰어들어 통로와 동력로를 지나, 무너지는 선체를 빠져나온다",
  size: 340, ceiling: 300, seed: 8307,
  env: {
    stars: true, cloud: 0, noWind: true, noShadow: true, sky: { top: 0x000004, horizon: 0x05060e, bottom: 0x000000 },
    sunDir: [-0.6, 0.55, 0.45], sunColor: 0xffe8cc, sun: 1.7, sunDisc: 2, hemi: 1.15, hemiSky: 0xc4c2c8, hemiGround: 0x8a6a54, toon: { sun: 0.75, fill: 0.5 },
    fog: { color: 0x140d0a, near: 130, far: 1500 }, exposure: 1.05, glow: 1.5, bloom: { strength: 0.28, radius: 0.5, threshold: 0.92 }, look: { scatter: 0.04, shafts: 0 },
  },
  spawn: WTRACKS[0].start,
  thumb: { pos: [-330, 185, 120], look: [-150, 118, 0] },
  build: buildShip,
  nameOnly: true,
  tracks: WTRACKS, tracking: [],
};
