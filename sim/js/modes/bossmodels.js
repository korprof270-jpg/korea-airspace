// 테마 보스 모델: 원형(archetype) 4종 + 실내 원형 3종 + 맵 테마 장식 (돌파 작전 보스)
//  strider 네 다리 보행 포대 · crawler 중장갑 궤도 기지(도구: 크레인·드릴·용광로·주포) · warden 떠 있는 요새 원반 · raptor 날개 비행체
//  실내(좁은 지하·내부 맵): spider 여덟 다리 천장 거미 · borer 앞이 거대한 드릴인 굴착기 · hive 드론을 품은 소형 모함
//  · 같은 재질 + 같이 움직이는 부품끼리 합친다 (mergeStatic). 떨어져 나갈 장갑판·약점은 따로 둔다 (userData.keep)
//  · 외피는 테마마다 정점 색 재질 하나(금속 음영 + 패널 무늬): 몸체·기계부·테두리·강철·궤도 색을 부품에 칠해 한 덩어리로 합친다
//    → 세부(경사 장갑·관절·유압 실린더·포신 제퇴기·환기구·센서)를 많이 넣어도 움직이는 마디마다 "외피 1 + 발광 1" 회만 그린다
//  · 움직이지 않는 묶음(다리 아랫마디 등)은 st() 로 표시 → 가까운 움직이는 마디에 합쳐진다
//  · 돌려주는 M: { root, body, plates[], weak[{obj, ph}], unfold[{obj, key, from, to, ph}], legs[], wings[], spin[{obj, sp}], turret, muzzle, glowM, weakM, R, H, boxes }
//  · 앞쪽은 -Z (게임 규칙과 같다)
import * as THREE from "../../vendor/three.module.min.js";
import { toonMat, rustify } from "../toon.js";
import { mergeStatic } from "../mergemodel.js";
import { roundBoxGeo, roundTaperGeo, profileLoft, planLoft, facTex, loftGeo, shellGeo, archGeo, foilGeo, taperTubeGeo, crystalGeo, domeGeo, bellGeo, bladeGeo, arcGeo, FAC } from "./bosskit.js";
import { chamferBox, cylGeo, sphGeo, latheGeo, skinTex, modelKit, trackRun as track, putMesh as put, grpAt as grp } from "../unitskin.js";

const G = new Map();
const geo = (key, make) => { let g = G.get(key); if (!g) G.set(key, (g = make())); return g; };
const boxG = (w, h, d) => chamferBox(w, h, d);
const cylG = (a, b, h, s = 10) => cylGeo(a, b, h, s);
const sphG = (r, s = 12) => sphGeo(r, s, Math.max(6, (s * 3) >> 2));
const conG = (r, h, s = 8) => geo(`k${r}|${h}|${s}`, () => new THREE.ConeGeometry(r, h, s));
const octG = (r) => geo(`o${r}`, () => new THREE.OctahedronGeometry(r, 0));
const torG = (r, t) => geo(`t${r}|${t}`, () => new THREE.TorusGeometry(r, t, 6, 28));
const dodG = (r) => geo(`d${r}`, () => new THREE.DodecahedronGeometry(r, 0));

const box = (p, w, h, d, m, x, y, z, rx, ry, rz) => put(p, boxG(w, h, d), m, x, y, z, rx, ry, rz);
const cyl = (p, a, b, h, m, x, y, z, rx, ry, rz, s) => put(p, cylG(a, b, h, s), m, x, y, z, rx, ry, rz);
const sph = (p, r, m, x, y, z) => put(p, sphG(r), m, x, y, z);
const cone = (p, r, h, m, x, y, z, rx, ry, rz) => put(p, conG(r, h), m, x, y, z, rx, ry, rz);
const st = (g) => { g.userData.st = true; return g; };   // 움직이지 않는 묶음: 합칠 때 가까운 움직이는 마디로 들어간다
const HP = Math.PI / 2, kit = modelKit;
// 높음 품질 조립 도구: 같은 자리·같은 크기의 상자·쐐기·옆모습 선체·날개를 진영 꼴의 곡면 덩어리로 바꿔 놓는다 (bosskit.js)
//  → 원형 코드는 그대로 두고도 지구는 모서리가 둥근 도장 철판, 기계제국은 크게 모를 깎은 각진 판, 에일은 매끈한 유선형이 된다
//  보통·낮음은 예전 도구 그대로 (삼각형·그리기 호출 동일). 발광·열기 재질 부품과 얇은 띠·잔부품은 건드리지 않는다
function kitQ(M, s) {
  const k = kit(s);
  if (M.q !== "high") return k;
  const fac = M.fac, paint = (m) => m && !m.isMaterial, S = (pts) => pts.map(([a, b]) => [a * s, b * s]);
  const B0 = k.B, T0 = k.T, P0 = k.P, W0 = k.W;
  k.B = (p, w, h, d, m, x = 0, y = 0, z = 0, rx, ry, rz, ord) => (!paint(m) || Math.min(w, h, d) < 0.42 ? B0(p, w, h, d, m, x, y, z, rx, ry, rz, ord) : put(p, roundBoxGeo(w * s, h * s, d * s, fac), m, x * s, y * s, z * s, rx, ry, rz, ord));
  k.T = (p, w0, d0, w1, d1, h, m, x = 0, y = 0, z = 0, rx, ry, rz, zo = 0) => (!paint(m) || fac === "machine" || Math.min(Math.max(w0, w1), Math.max(d0, d1), h) < (fac === "ail" ? 0.12 : 0.4) ? T0(p, w0, d0, w1, d1, h, m, x, y, z, rx, ry, rz, zo) : put(p, roundTaperGeo(w0 * s, d0 * s, w1 * s, d1 * s, h * s, zo * s, fac), m, x * s, y * s, z * s, rx, ry, rz));
  k.P = (p, pts, w, m, x = 0, y = 0, z = 0, rx, ry, rz, bev) => (!paint(m) || w < 1.0 ? P0(p, pts, w, m, x, y, z, rx, ry, rz, bev) : put(p, profileLoft(S(pts), w * s, fac), m, x * s, y * s, z * s, rx, ry, rz));
  k.W = (p, pts, h, m, x = 0, y = 0, z = 0, rx, ry, rz, bev) => (!paint(m) || h < 0.2 ? W0(p, pts, h, m, x, y, z, rx, ry, rz, bev) : put(p, planLoft(S(pts), h * s, fac), m, x * s, y * s, z * s, rx, ry, rz));
  return k;
}

// ── 곡면 덧옷 도구 (높음 품질 전용): 진영마다 다른 곡면 장갑·볏·지느러미를 원형 위에 덧입힌다. 숫자는 크기 1 기준 ──
//  guard 휘어진 덧장갑 (earth 도장 철판 + 테두리 띠 · machine 검은 곡면 장갑 + 붉은 능선 · ail 껍질 잎 + 빛줄)
//  crest 등 볏 (earth 낮은 보호대 · machine 붉은 날 선 칼날 볏 · ail 지느러미 + 빛줄)   · horn 뿔·촉수
//  모두 정점 색 외피라 움직이는 마디의 외피 덩어리에 합쳐진다 → 그리기 호출이 늘지 않는다
function curv(M, s) {
  const m = M.m, fac = M.fac, F = FAC[fac] || FAC.machine, gl = M.glowM;
  const at = (p, g, pm, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, ord) => put(p, g, pm, x * s, y * s, z * s, rx, ry, rz, ord);
  const D = {
    fac, m, s,
    loft: (p, secs, pm, x, y, z, rx, ry, rz, o = {}) => at(p, loftGeo(secs.map((q) => [q[0] * s, q[1] * s, q[2] * s, (q[3] ?? q[2]) * s, (q[4] || 0) * s, q[5], (q[6] || 0) * s, q[7] === undefined ? undefined : q[7] * s]), { seg: F.seg, n: F.n, flat: F.flat, ...o }), pm, x, y, z, rx, ry, rz),
    // 둥근 덩어리(초타원체): 극(무늬가 모이는 점)이 가장 긴 축의 양 끝에 오게 돌려 만든다
    shell: (p, w, h, d, pm, x, y, z, rx, ry, rz, n = 2.6) => { let g; if (w >= h && w >= d) { g = shellGeo(d * s, h * s, w * s, n, 12, 6); g.rotateY(HP); } else if (h >= d) { g = shellGeo(w * s, d * s, h * s, n, 12, 6); g.rotateX(HP); } else g = shellGeo(w * s, h * s, d * s, n, 12, 6); return at(p, g, pm, x, y, z, rx, ry, rz); },
    arch: (p, r, th, a0, a1, len, pm, x, y, z, rx, ry, rz, r1 = r, seg = 8) => at(p, archGeo(r * s, th * s, a0, a1, len * s, seg, r1 * s), pm, x, y, z, rx, ry, rz),
    tube: (p, pts, r0, r1, pm, o = {}, seg = 6) => put(p, taperTubeGeo(pts.map((q) => [q[0] * s, q[1] * s, q[2] * s]), r0 * s, r1 * s, seg, 0, o), pm),
    blade: (p, pts, th, pm, x, y, z, rx, ry, rz) => at(p, bladeGeo(pts.map((q) => [q[0] * s, q[1] * s]), th * s), pm, x, y, z, rx, ry, rz),
    dome: (p, r, k, pm, x, y, z, rx, ry, rz, seg = 14) => at(p, domeGeo(r * s, k, seg, false), pm, x, y, z, rx, ry, rz),
    bell: (p, r0, r1, len, pm, x, y, z, rx, ry, rz) => at(p, bellGeo(r0 * s, r1 * s, len * s, 12), pm, x, y, z, rx, ry, rz),
    foil: (p, span, c0, c1, sweep, t0, t1, dih, dir, pm, x, y, z, rx, ry, rz, o) => at(p, foilGeo(span * s, c0 * s, c1 * s, sweep * s, t0 * s, t1 * s, dih * s, dir, o), pm, x, y, z, rx, ry, rz),
    crystal: (p, r, h, pm, x, y, z, rx, ry, rz) => at(p, crystalGeo(r * s, h * s), pm, x, y, z, rx, ry, rz),
    arc: (p, R, r, a, pm, x, y, z, rx, ry, rz) => at(p, arcGeo(R * s, r * s, a, 14, 6), pm, x, y, z, rx, ry, rz),
    // 휘어진 덧장갑: 축이 z(길이 len), 각도 a0..a1 (0 = +X, π/2 = 위). r1: 뒤쪽 반지름(나팔꼴)
    guard(p, r, a0, a1, len, x, y, z, rx, ry, rz, pm, r1 = r) {
      const th = Math.max(0.1, r * 0.11), am = (a0 + a1) / 2, w = (a1 - a0);
      D.arch(p, r, th, a0, a1, len, pm || (fac === "machine" ? m.dark : fac === "ail" ? m.trim : m.body), x, y, z, rx, ry, rz, r1, 9);
      if (fac === "machine") D.arch(p, r * 1.025, th * 0.5, am - w * 0.07, am + w * 0.07, len * 0.94, m.acc, x, y, z, rx, ry, rz, r1 * 1.025, 2);               // 붉은 능선
      else if (fac === "ail") D.arch(p, r * 1.02, th * 0.4, am - w * 0.035, am + w * 0.035, len * 0.8, gl, x, y, z, rx, ry, rz, r1 * 1.02, 2);                 // 빛줄
      else { for (const e of [-1, 1]) D.arch(p, r * 1.02, th * 0.6, a0, a1, len * 0.07, m.steel, x, y, z, rx, ry, rz, r1 * 1.02, 9).translateZ(e * len * 0.45 * s); }   // 테두리 띠
    },
    // 등 볏: 옆모습 길이 len(z), 높이 h. 뿌리가 y=0
    crest(p, len, h, x, y, z, rx, ry, rz, k = 1) {
      if (fac === "machine") { D.blade(p, [[-len * 0.5, 0], [len * 0.5, 0], [len * 0.62, h], [len * 0.2, h * 0.42], [-len * 0.3, h * 0.2]], 0.2 * k, m.dark, x, y, z, rx, ry, rz); D.blade(p, [[len * 0.3, h * 0.5], [len * 0.62, h], [len * 0.5, h * 0.2]], 0.24 * k, m.acc, x, y, z, rx, ry, rz); }
      else if (fac === "ail") { D.blade(p, [[-len * 0.5, 0], [len * 0.45, 0], [len * 0.7, h * 0.7], [len * 0.35, h], [-len * 0.05, h * 0.7]], 0.16 * k, m.trim, x, y, z, rx, ry, rz); D.blade(p, [[-len * 0.3, h * 0.08], [len * 0.3, h * 0.1], [len * 0.5, h * 0.62]], 0.2 * k, gl, x, y, z, rx, ry, rz); }
      else { D.blade(p, [[-len * 0.5, 0], [len * 0.5, 0], [len * 0.42, h * 0.5], [-len * 0.3, h * 0.5]], 0.18 * k, m.body, x, y, z, rx, ry, rz); }
    },
  };
  return D;
}

// 테마 재질 (테마마다 공유). 빛나는 재질·약점 재질은 보스마다 따로 (단계별 밝기)
//  skin: 정점 색 외피 하나 — 기계 진영은 패널 무늬 + 금속 음영(하늘 반사·넓은 광택), 에일(org)은 매끈한 생체 껍질 + 테두리 빛
const MATS = new Map();
// 진영 재질 감각 (툰 셰이더의 광택·하늘 반사·넓은 광택으로 흉내 낸 거칠기·금속성)
//  earth  무광 도장: 반사가 약하고 넓게 퍼진 둔한 광택   · machine 연마한 흑철: 반사가 세고 광택이 또렷하다   · ail 진주 껍질: 테두리 빛 + 부드러운 광택
const FMAT = {
  earth: { spec: 0.45, shine: 36, metal: true, env: 0.85, soft: 0.62, sheen: 0.2, envEdge: 0.14, ns: 0.95 },
  machine: { spec: 0.78, shine: 72, metal: true, env: 1.3, soft: 0.6, sheen: 0.34, envEdge: 0.09, ns: 0.85 },
  ail: { spec: 0.62, shine: 84, metal: false, env: 0.5, soft: 0.5, sheen: 0.3, envEdge: 0.16, ns: 0.6 },
};
// q: high 색·굴곡·빛줄(에일의 결 / 기계제국의 붉은 틈빛) · med 색·굴곡 · low 색만
function mats(skin, q = "med") {
  const fac = skin.fac || (skin.org ? "ail" : "machine"), tier = q === "high" ? 2 : q === "low" ? 0 : 1;
  const key = `${skin.body}|${skin.dark}|${skin.trim}|${skin.glow}|${skin.rim || 0}|${fac}|${tier}`;
  let M = MATS.get(key);
  if (M) return M;
  const rim = skin.rim ? { rim: 0.78, rimColor: skin.rim } : fac === "earth" ? { rim: 0.26, rimColor: 0xe8ecf4 } : { rim: 0.4, rimColor: 0xd0d8f0 };
  const org = !!skin.org, C = (c) => new THREE.Color(c), F = FMAT[fac] || FMAT.machine;
  const FT = facTex(fac, org ? 0.1 : 0.13), tex = {};
  if (FT.map) { tex.map = FT.map; if (tier > 0 && FT.normalMap) { tex.normalMap = FT.normalMap; tex.normalScale = new THREE.Vector2(F.ns, F.ns); } }
  else Object.assign(tex, org ? {} : skinTex(0.13));
  if (tier === 2 && FT.emissiveMap) { tex.emissiveMap = FT.emissiveMap; tex.emissive = org ? C(skin.glow).multiplyScalar(0.7) : C(0xff2a1c).lerp(C(skin.glow), 0.3).multiplyScalar(0.85); }
  const tm = { spec: F.spec, shine: F.shine, metal: F.metal, env: F.env, soft: F.soft, sheen: F.sheen, envEdge: F.envEdge };
  const sk = toonMat({ color: 0xffffff, vertexColors: true, ...tm, ...tex, ...rim });
  const P = (c) => ({ mat: sk, vc: C(c) });
  const body = C(skin.body), dark = C(skin.dark), trim = C(skin.trim);
  M = {
    skin: sk, fac, body: P(body), dark: P(dark), trim: P(trim),
    // 강철(관절·실린더·포신 고리): 테마 색을 살짝 띤 중간 회색. 궤도·고무: 거의 검정. 에일은 껍질 색 계열로
    steel: P(org ? trim.clone().lerp(body, 0.4) : C(0x7d8794).lerp(trim, 0.25)),
    rub: P(org ? dark.clone().multiplyScalar(0.7) : C(0x14161b).lerp(dark, 0.3)),
    lite: P(body.clone().lerp(C(0xffffff), 0.22)),
    hz: P(org ? trim : 0xe8b81c),
    soot: P(org ? dark.clone().multiplyScalar(0.4) : C(0x0e0d0c)),
    // 기계제국의 붉은 포인트(도색): 테마 색과 상관없이 검붉은 띠·볏
    acc: P(org ? C(skin.glow).multiplyScalar(0.55) : fac === "machine" ? C(0xa81820) : body.clone().lerp(dark, 0.5)),
    // 장갑판: 정점 색(판 바탕·테두리·리벳·경고 띠를 구워 넣는다)
    plate: toonMat({ color: 0xffffff, vertexColors: true, ...tm, flat: !(tier === 2 && fac !== "machine"), ...tex, ...rim }),
    plateC: { main: body.clone().lerp(dark, 0.35), lite: body.clone().lerp(dark, 0.18).lerp(C(0xffffff), 0.06), rim: org ? trim.clone() : C(0x7d8794).lerp(trim, 0.25), hz: org ? trim.clone().lerp(C(0xffffff), 0.2) : C(0xe8b81c), blk: C(0x16171b), org, round: tier === 2 ? fac : null },
  };
  MATS.set(key, M);
  return M;
}

// ── 테마 장식: 몸체(p) 위·옆 자리에 붙인다. s 크기 기준, top 윗면 높이 ──
const DECO = {
  ice(p, m, s, top) { for (let i = 0; i < 6; i++) { const a = i * 1.05; cone(p, 0.45 * s, (1.6 + (i % 3) * 0.7) * s, m.ice, Math.cos(a) * 1.8 * s, top + 0.6 * s, Math.sin(a) * 2.2 * s, Math.cos(a) * 0.35, 0, Math.sin(a) * 0.35); } },
  lava(p, m, s, top) { for (const x of [-1, 1]) for (let i = 0; i < 3; i++) box(p, 0.12 * s, 0.25 * s, 1.6 * s, m.glow, x * 2.0 * s, top - 0.9 * s - i * 0.45 * s, (i - 1) * 1.2 * s, 0, 0, 0.3); for (let i = 0; i < 4; i++) put(p, dodG(0.7 * s), m.dark, (i - 1.5) * 1.1 * s, top + 0.3 * s, (i % 2 ? 1 : -1) * 1.1 * s); },
  neon(p, m, s, top) { for (const x of [-1, 1]) { box(p, 0.12 * s, 0.12 * s, 4.4 * s, m.glow, x * 2.1 * s, top, 0); box(p, 0.12 * s, 1.4 * s, 0.12 * s, m.glow, x * 2.1 * s, top - 0.7 * s, -2.2 * s); } box(p, 2.6 * s, 0.1 * s, 0.1 * s, m.glow, 0, top + 0.05, -2.3 * s); },
  crane(p, m, s, top) { const g = grp(p, 0, top, 0.6 * s); box(g, 0.5 * s, 0.5 * s, 7 * s, m.trim, 0, 1.6 * s, -2 * s, -0.35); for (let i = 0; i < 6; i++) box(g, 0.56 * s, 0.1 * s, 0.56 * s, m.dark, 0, 1.6 * s + (i - 2.5) * 0.4 * s, -2 * s + (i - 2.5) * 1.1 * s, -0.35); cyl(g, 0.05 * s, 0.05 * s, 3 * s, m.dark, 0, 1.4 * s, -5.1 * s); box(g, 0.8 * s, 0.6 * s, 0.8 * s, m.glow, 0, -0.2 * s, -5.1 * s); box(p, 1.4 * s, 0.25 * s, 0.6 * s, m.hz, 0, top - 0.2 * s, 2.4 * s); },
  drill(p, m, s, top) { cone(p, 1.1 * s, 3.2 * s, m.trim, 0, top - 1.2 * s, -3.6 * s, -Math.PI / 2); for (let i = 0; i < 3; i++) cyl(p, (1 - i * 0.25) * s, (1 - i * 0.25) * s, 0.15 * s, m.dark, 0, top - 1.2 * s, -2.6 * s - i * 0.8 * s, Math.PI / 2); },
  antenna(p, m, s, top) { cyl(p, 0.1 * s, 0.14 * s, 3.4 * s, m.dark, 1.2 * s, top + 1.7 * s, 1.2 * s); const d = cyl(p, 1.3 * s, 0.3 * s, 0.4 * s, m.trim, -1.0 * s, top + 1.1 * s, 1.0 * s, 0.7); void d; sph(p, 0.25 * s, m.glow, 1.2 * s, top + 3.5 * s, 1.2 * s); },
  gold(p, m, s, top, D) { for (const x of [-1, 1]) { if (D) D.blade(p, [[-0.8, 0], [0.8, 0], [1.5, 2.8], [0.5, 1.7], [-0.5, 0.9]], 0.18, m.trim, x * 1.4, top / s - 0.2, 1.2, 0, 0, x * -0.25); else box(p, 0.15 * s, 2.4 * s, 1.6 * s, m.trim, x * 1.4 * s, top + 0.9 * s, 1.2 * s, 0.25, 0, x * -0.25); } cone(p, 0.5 * s, 1.2 * s, m.trim, 0, top + 0.6 * s, -1.6 * s); box(p, 3.2 * s, 0.14 * s, 0.14 * s, m.glow, 0, top, -2.4 * s); },
  furnace(p, m, s, top) { for (const x of [-1, 1]) { cyl(p, 0.6 * s, 0.75 * s, 3.2 * s, m.dark, x * 1.3 * s, top + 1.4 * s, 1.6 * s); cyl(p, 0.5 * s, 0.5 * s, 0.25 * s, m.glow, x * 1.3 * s, top + 3.05 * s, 1.6 * s); } box(p, 2.4 * s, 0.6 * s, 0.2 * s, m.glow, 0, top - 0.8 * s, -2.5 * s); },
  data(p, m, s, top) { for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.4; box(p, 0.7 * s, 0.7 * s, 0.7 * s, m.glow, Math.cos(a) * 2.6 * s, top + 1.2 * s + (i % 2) * 0.6 * s, Math.sin(a) * 2.6 * s, 0.6, a, 0.6); } box(p, 1.4 * s, 0.2 * s, 1.4 * s, m.trim, 0, top + 0.1 * s, 0); },
  rocket(p, m, s, top) { for (const x of [-1, 1]) { cyl(p, 0.55 * s, 0.55 * s, 4 * s, m.trim, x * 2.4 * s, top - 0.8 * s, 0.4 * s, Math.PI / 2); cone(p, 0.55 * s, 1.0 * s, m.dark, x * 2.4 * s, top - 0.8 * s, -2.1 * s, -Math.PI / 2); cyl(p, 0.42 * s, 0.42 * s, 0.2 * s, m.glow, x * 2.4 * s, top - 0.8 * s, 2.45 * s, Math.PI / 2); } },
  ring(p, m, s, top) { put(p, torG(3.2 * s, 0.14 * s), m.glow, 0, top + 0.6 * s, 0, Math.PI / 2); for (let i = 0; i < 4; i++) { const a = i * 1.57; box(p, 0.3 * s, 0.3 * s, 0.3 * s, m.trim, Math.cos(a) * 3.2 * s, top + 0.6 * s, Math.sin(a) * 3.2 * s); } },
  choir(p, m, s, top) { for (let i = 0; i < 5; i++) { const h = (1.4 + Math.abs(2 - i) * -0.25 + 1.2) * s; cyl(p, 0.28 * s, 0.34 * s, h, m.trim, (i - 2) * 0.7 * s, top + h / 2, 1.0 * s); cyl(p, 0.22 * s, 0.22 * s, 0.1 * s, m.glow, (i - 2) * 0.7 * s, top + h, 1.0 * s); } for (const x of [-1, 1]) sph(p, 0.7 * s, m.glow, x * 1.9 * s, top - 0.3 * s, -1.2 * s); },
  glass(p, m, s, top) { for (let i = 0; i < 7; i++) { const a = i * 0.9; put(p, octG((0.5 + (i % 3) * 0.25) * s), m.ice, Math.cos(a) * 1.6 * s, top + (0.4 + (i % 2) * 0.6) * s, Math.sin(a) * 1.8 * s, 0, a, 0.3).scale.set(0.6, 1.8, 0.6); } },
  sea(p, m, s, top, D) { if (D) { D.blade(p, [[-1.4, 0], [1.3, 0], [2.3, 1.7], [1.5, 2.6], [0.2, 1.5]], 0.22, m.trim, 0, top / s - 0.1, 1.0); D.blade(p, [[-0.8, 0.15], [0.9, 0.2], [1.6, 1.8]], 0.26, m.glow, 0, top / s - 0.1, 1.0); } else box(p, 0.25 * s, 2.2 * s, 2.6 * s, m.trim, 0, top + 1.0 * s, 1.0 * s, -0.4); for (const x of [-1, 1]) box(p, 2.2 * s, 0.18 * s, 1.4 * s, m.trim, x * 2.6 * s, top - 1.0 * s, 0.6 * s, 0, 0, x * -0.3); for (let i = 0; i < 4; i++) sph(p, 0.22 * s, m.glow, (i % 2 ? 1 : -1) * 1.5 * s, top - 0.2 * s, -1.8 * s + i * 0.9 * s); },
  spore(p, m, s, top) { for (let i = 0; i < 6; i++) { const a = i * 1.05 + 0.3; sph(p, (0.5 + (i % 3) * 0.2) * s, m.glow, Math.cos(a) * 1.7 * s, top + 0.2 * s + (i % 2) * 0.4 * s, Math.sin(a) * 1.9 * s); cyl(p, 0.1 * s, 0.14 * s, 0.8 * s, m.trim, Math.cos(a) * 1.7 * s, top - 0.3 * s, Math.sin(a) * 1.9 * s); } },
  storm(p, m, s, top) { for (const [x, z] of [[-1.4, 1.2], [1.4, 1.2], [0, -1.4]]) { cyl(p, 0.12 * s, 0.18 * s, 3.0 * s, m.trim, x * s, top + 1.5 * s, z * s); for (let k = 0; k < 3; k++) put(p, torG(0.35 * s, 0.07 * s), m.dark, x * s, top + (0.7 + k * 0.7) * s, z * s, Math.PI / 2); sph(p, 0.32 * s, m.glow, x * s, top + 3.1 * s, z * s); } },
  moon(p, m, s, top) { for (const x of [-1, 1]) { cyl(p, 0.08 * s, 0.08 * s, 1.4 * s, m.dark, x * 2.1 * s, top + 0.3 * s, 0, 0, 0, Math.PI / 2); box(p, 2.4 * s, 0.08 * s, 1.4 * s, m.glow, x * 3.6 * s, top + 0.3 * s, 0); } cyl(p, 1.0 * s, 0.2 * s, 0.35 * s, m.trim, 0, top + 0.8 * s, 1.3 * s, 0.5); },
  military(p, m, s, top) { for (const x of [-1, 1]) { box(p, 1.1 * s, 0.8 * s, 2.2 * s, m.dark, x * 1.5 * s, top + 0.4 * s, 0.6 * s); for (let i = 0; i < 3; i++) cyl(p, 0.16 * s, 0.16 * s, 0.1 * s, m.glow, x * 1.5 * s + (i - 1) * 0.32 * s, top + 0.45 * s, -0.52 * s, Math.PI / 2); } box(p, 2.6 * s, 0.1 * s, 0.3 * s, m.hz, 0, top + 0.02, 2.2 * s); },
  metro(p, m, s, top) { for (const x of [-1, 1]) { box(p, 0.14 * s, 0.5 * s, 3.6 * s, m.hz, x * 1.7 * s, top - 0.1 * s, 0); box(p, 0.1 * s, 0.12 * s, 3.4 * s, m.glow, x * 1.78 * s, top + 0.25 * s, 0); } cyl(p, 0.35 * s, 0.35 * s, 0.4 * s, m.dark, 0, top + 0.2 * s, 1.4 * s); sph(p, 0.28 * s, m.glow, 0, top + 0.55 * s, 1.4 * s); },
  rust(p, m, s, top) { for (let i = 0; i < 5; i++) cone(p, 0.3 * s, 1.4 * s, m.trim, (i - 2) * 0.8 * s, top + 0.6 * s, 1.6 * s, 0.5); for (const x of [-1, 1]) box(p, 0.2 * s, 1.2 * s, 3.4 * s, m.dark, x * 2.2 * s, top - 0.6 * s, 0, 0, 0, x * 0.15); },
};

// 약점: 빛나는 구 (처음엔 숨김, ph 단계에서 열린다) + 구를 물고 있는 받침 고리(구와 함께 나타난다)
function weakPt(M, p, r, x, y, z, ph) {
  const me = put(p, sphG(r, 14), M.weakM, x, y, z); me.userData.keep = true; me.visible = false; M.weak.push({ obj: me, ph, r });
  // 받침(고리·집게) + 은은한 빛무리(가산, 고정 밝기) — 열린 약점이 멀리서도 읽힌다
  const ring = new THREE.Mesh(cradleG(r, M.m.steel.vc, M.m.hz.vc), M.m.skin); ring.userData.keep = true; me.add(ring);
  const halo = new THREE.Mesh(sphG(r * 1.38, 14), M.haloM); halo.userData.keep = true; halo.renderOrder = 4; me.add(halo); M.fxMesh.push(halo);
  return me;
}
// 장갑판: 2단계에서 떨어져 나간다
//  판 하나 = 덩어리 하나(그리기 1회): 바탕 + 도드라진 안쪽 판 + 긴 변 테두리 + 모서리 리벳 + 한쪽 끝 경고 띠 (얇은 축의 바깥쪽 면에)
function plate(M, p, w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) {
  const me = new THREE.Mesh(plateG(M.m.plateC, w, h, d, x, y, z), M.m.plate); me.position.set(x, y, z); me.rotation.set(rx, ry, rz); me.castShadow = true;
  p.add(me); me.userData.keep = true; M.plates.push(me); return me;
}
function plateG(PC, w, h, d, x, y, z) {
  const dims = [w, h, d], ax = dims.indexOf(Math.min(w, h, d)), pos = [x, y, z], sg = ax === 1 ? (y < -0.01 ? -1 : 1) : pos[ax] < 0 ? -1 : 1;
  const ua = ax === 0 ? 2 : 0, va = ax === 1 ? 2 : 1, T = dims[ax], U = dims[ua], V = dims[va];
  const P = [[PC.round ? roundBoxGeo(w, h, d, PC.round) : chamferBox(w, h, d), [0, 0, 0], [0, 0, 0], PC.main]];
  const at = (u, v, n) => { const q = [0, 0, 0]; q[ua] = u; q[va] = v; q[ax] = n * sg; return q; };
  const bx = (eu, ev, en) => { const q = [0, 0, 0]; q[ua] = eu; q[va] = ev; q[ax] = en; return PC.round === "ail" ? shellGeo(q[0], q[1], q[2], 3, 10, 5) : chamferBox(q[0], q[1], q[2]); };
  P.push([bx(U * 0.74, V * 0.7, T * 0.3), at(0, 0, T * 0.55), [0, 0, 0], PC.lite]);                                   // 도드라진 안쪽 판
  if (!PC.org) {
    const long = U >= V, L = long ? U : V, rr = Math.min(0.11, T * 0.18);
    for (const e of [-1, 1]) P.push([long ? bx(U * 0.96, T * 0.32, T * 0.24) : bx(T * 0.32, V * 0.96, T * 0.24), long ? at(0, e * V * 0.43, T * 0.56) : at(e * U * 0.43, 0, T * 0.56), [0, 0, 0], PC.rim]);
    const rv = [[-0.44, -0.4], [0.44, -0.4], [-0.44, 0.4], [0.44, 0.4], [0, -0.4], [0, 0.4]];
    const rg = rivG(rr), rrot = ax === 0 ? [0, 0, -HP * sg] : ax === 2 ? [HP * sg, 0, 0] : [sg < 0 ? Math.PI : 0, 0, 0];
    for (const [a, b] of rv) P.push([rg, at(long ? a * U : b * U * 1.05, long ? b * V * 1.05 : a * V, T * 0.72), rrot, PC.rim]);
    // 경고 띠: 한쪽 끝에 노랑 바탕 + 검은 빗금
    const bw = Math.min(L * 0.2, 1.1), e0 = L * 0.5 - bw * 0.5 - L * 0.05, sh = (long ? V : U) * 0.62;
    P.push([long ? bx(bw, sh, T * 0.2) : bx(sh, bw, T * 0.2), long ? at(e0, 0, T * 0.62) : at(0, e0, T * 0.62), [0, 0, 0], PC.hz]);
    const nn = 4; for (let i = 0; i < nn; i++) { const o = -bw * 0.36 + i * bw * 0.24; P.push([long ? bx(bw * 0.09, sh * 0.9, T * 0.22) : bx(sh * 0.9, bw * 0.09, T * 0.22), long ? at(e0 + o, 0, T * 0.66) : at(0, e0 + o, T * 0.66), ax === 1 ? [0, 0.6, 0] : ax === 0 ? [0.6, 0, 0] : [0, 0, 0.6], PC.blk]); }
  }
  return bake(P);
}
// ── 원형 1: 네 다리 보행 포대 ──
function strider(M, s) {
  const m = M.m, root = M.root, k = kitQ(M, s), { B, C, T, P, L, Sp, R, Pi, V } = k, gl = M.glowM;
  const body = (M.body = grp(root, 0, 6.2 * s, 0));
  if (M.org) { put(body, sphG(1, 16), m.body, 0, 0, 0).scale.set(3.6 * s, 1.7 * s, 4.6 * s); put(body, sphG(1, 12), m.dark, 0, -0.5 * s, 0.2 * s).scale.set(3.0 * s, 1.5 * s, 4.0 * s); }
  else {
    // 차체: 앞이 쐐기로 깎인 장갑 선체 + 아랫단 + 배 밑 반응로
    P(body, [[-4.5, -0.5], [-3.5, 1.3], [3.5, 1.3], [4.5, 0.5], [4.5, -0.9], [3.9, -1.3], [-3.9, -1.3]], 7, m.body, 0, 0, 0, 0, 0, 0, 0.14);
    B(body, 5.8, 0.9, 7.4, m.dark, 0, -1.65, 0);
    B(body, 6.4, 0.22, 8.2, m.steel, 0, -1.22, 0.1);
    for (const x of [-1, 1]) {
      B(body, 0.12, 0.2, 5.4, gl, x * 3.56, 0.25, 0.6);                                         // 옆 발광선 (장갑판 밑에 있다가 2단계에 드러난다)
      V(body, 1.5, 0.8, 4, m.dark, m.steel, x * 3.52, -0.55, 2.6, x * HP);                      // 옆 냉각 슬랫
      L(body, [[0.36, 0], [0.42, 0.9], [0.5, 1.0], [0.5, 1.25], [0.3, 1.25]], m.steel, x * 1.9, 0.15, 4.2, 0, Math.PI, 0, 10);   // 뒤 배기구
      C(body, 0.3, 0.3, 0.08, gl, x * 1.9, 0.15, 5.36, HP, 0, 0, 10);
      B(body, 1.0, 0.5, 0.6, m.dark, x * 2.4, 1.1, -3.2); B(body, 0.5, 0.2, 0.1, gl, x * 2.4, 1.12, -3.52);   // 앞 조명
    }
    V(body, 3.4, 1.0, 4, m.dark, m.steel, 0, -0.2, 4.56);
    B(body, 3.6, 0.22, 0.16, m.hz, 0, 0.72, 4.6);
    R(body, [2.6, 1.3, 3.4], [2.9, 4.2, 3.9], 0.06, m.rub, 5); B(body, 0.16, 0.16, 0.16, gl, 2.9, 4.25, 3.9);   // 안테나
  }
  C(body, 1.5, 1.25, 0.8, m.steel, 0, -2.3, 0.4, 0, 0, 0, 14); C(body, 0.95, 0.95, 0.12, gl, 0, -2.72, 0.4, 0, 0, 0, 14);   // 배 밑 반응로 (은은히 빛난다)
  C(body, 1.5, 1.5, 0.3, m.steel, 0, 1.3, 0.6, 0, 0, 0, 16);                                   // 등 약점 받침
  C(body, 1.15, 1.3, 0.7, m.steel, 0, 0.1, -4.25, 0, 0, 0, 12);                                // 목 관절
  // 머리 포탑: 쐐기 덮개 + 턱 + 눈(발광 띠) + 볼 센서 + 쌍포(제퇴기)
  const head = (M.turret = grp(body, 0, 0.6 * s, -4.2 * s));
  T(head, 3.3, 2.6, 2.4, 1.6, 1.0, m.trim, 0, 0.47, -0.4, 0, 0, 0, 0.35);
  B(head, 3.3, 0.95, 2.6, m.trim, 0, -0.5, -0.4);
  B(head, 3.0, 0.22, 0.5, m.dark, 0, 0.02, -1.52);
  B(head, 2.6, 0.3, 0.1, gl, 0, 0.2 - 0.42, -1.72);
  B(head, 2.2, 0.5, 0.5, m.dark, 0, -1.05, -1.2);
  for (const x of [-1, 1]) {
    B(head, 0.45, 1.2, 1.7, m.dark, x * 1.8, -0.4, -0.1);
    C(head, 0.24, 0.24, 0.5, m.steel, x * 1.8, -0.15, -1.1, HP, 0, 0, 8); C(head, 0.15, 0.15, 0.06, gl, x * 1.8, -0.15, -1.37, HP, 0, 0, 8);
    k.gun(head, 0.24, 2.7, m.rub, x * 0.9, -0.5, -1.2);
    C(head, 0.4, 0.4, 0.5, m.steel, x * 0.9, -0.5, -1.45, HP, 0, 0, 10);
  }
  R(head, [-1.1, 0.9, 0.5], [-1.4, 2.5, 1.0], 0.045, m.rub, 5);
  M.muzzle = grp(head, 0, -0.5 * s, -3.8 * s);
  // 등 포대: 접혀 있다가 2단계에 선다 — 받침 + 곡사포 두 문(포구에 빛)
  const back = grp(body, 0, 1.3 * s, 2.2 * s); back.rotation.x = 1.25;
  B(back, 2.9, 0.9, 2.6, m.dark, 0, 0.5, 0); B(back, 3.1, 0.25, 2.8, m.steel, 0, 0.05, 0);
  for (const x of [-0.7, 0.7]) {
    const tb = st(grp(back, x * s, 1.9 * s, -0.4 * s)); tb.rotation.x = 0.25;
    L(tb, [[0.44, -1.8], [0.44, -1.0], [0.34, -0.95], [0.32, 1.1], [0.46, 1.15], [0.46, 1.75], [0.26, 1.75], [0.26, 1.3]], m.trim, 0, 0, 0, 0, 0, 0, 10, true);
    C(tb, 0.25, 0.25, 0.06, gl, 0, 1.45, 0, 0, 0, 0, 8);
    B(tb, 0.3, 0.9, 0.5, m.steel, 0, -0.9, 0.5);
  }
  M.unfold.push({ obj: back, key: "rotation", axis: "x", from: 1.25, to: 0, ph: 2 });
  // 옆 기관포 포드: 3단계에 밖으로 벌어진다
  for (const x of [-1, 1]) {
    const pod = grp(body, x * 3.0 * s, -0.2 * s, -1.0 * s);
    T(pod, 1.4, 2.6, 1.0, 2.0, 1.2, m.trim, x * 0.4, 0, 0); B(pod, 1.5, 0.25, 1.4, m.dark, x * 0.4, -0.6, 0.2);
    for (let i = 0; i < 3; i++) { const a = i * 2.094; C(pod, 0.1, 0.1, 1.5, m.rub, x * 0.4 + Math.cos(a) * 0.2, Math.sin(a) * 0.2, -1.8, HP, 0, 0, 6); }
    C(pod, 0.34, 0.34, 0.3, m.steel, x * 0.4, 0, -1.4, HP, 0, 0, 10); C(pod, 0.3, 0.3, 0.1, gl, x * 0.4, 0, -1.32, HP, 0, 0, 10);
    M.unfold.push({ obj: pod, key: "position", axis: "x", from: x * 3.0 * s, to: x * 4.6 * s, ph: 3 });
  }
  // 다리: 엉덩 관절 → 허벅지(겉 장갑·유압 실린더) → 무릎 축(빛나는 축 캡) → 정강이 → 발(발가락 셋)
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const hip = grp(body, x * 3.4 * s, -0.6 * s, z * 3.4 * s);
    C(hip, 0.8, 0.8, 1.5, m.steel, 0, 0, 0, HP, 0, 0, 12); B(hip, 1.3, 1.0, 1.1, m.dark, -x * 0.2, 0, 0);
    const up = st(grp(hip, x * 0.6 * s, 0, 0)); up.rotation.z = x * 0.7;
    T(up, 0.9, 1.0, 1.15, 1.25, 3.4, m.body, 0, -1.6, 0);
    B(up, 0.26, 2.5, 1.4, m.trim, x * 0.62, -1.5, 0); B(up, 0.3, 0.3, 1.46, m.steel, x * 0.62, -0.5, 0);
    Pi(up, [-x * 0.5, -0.4, 0], [-x * 0.45, -3.0, 0], 0.17, m.steel, m.lite);
    C(up, 0.62, 0.62, 1.3, m.steel, 0, -3.3, 0, HP, 0, 0, 12); C(up, 0.3, 0.3, 1.38, gl, 0, -3.3, 0, HP, 0, 0, 8);
    const lo = grp(up, 0, -3.3 * s, 0); lo.rotation.z = -x * 0.95;   // 무릎: 걸을 때 굽혔다 편다 (lifeTick)
    T(lo, 0.55, 0.6, 0.9, 0.95, 3.6, m.trim, 0, -1.9, 0);
    B(lo, 0.22, 2.2, 1.1, m.body, -x * 0.5, -1.5, 0);
    Pi(lo, [x * 0.45, -0.5, 0], [x * 0.3, -3.2, 0], 0.12, m.steel, m.lite);
    Sp(lo, 0.45, m.steel, 0, -3.72, 0, 10);
    const ft = st(grp(lo, 0, -3.9 * s, 0)); ft.rotation.z = x * 0.25;
    T(ft, 1.9, 2.3, 1.2, 1.5, 0.55, m.dark, 0, 0, 0);
    for (const tz of [-0.75, 0, 0.75]) B(ft, 0.9, 0.34, 0.5, m.steel, x * 0.9, -0.12, tz);
    B(ft, 0.7, 0.3, 0.9, m.steel, -x * 0.85, -0.12, 0);
    M.legs.push({ hip, ph: (x * z > 0 ? 0 : Math.PI), up, lo, x, lz0: lo.rotation.z });
    if (M.hi && !M.org) {   // 엉덩이 둥근 덮개 · 허벅지·정강이를 감싼 곡면 장갑 · 선체 모서리 곡면 장갑
      const D = curv(M, s), o = x > 0 ? 0 : Math.PI;
      D.shell(hip, 2.1, 1.9, 2.2, m.dark, x * 0.3, 0.15, 0, 0, 0, 0, 2.5);
      D.guard(up, 1.0, o - 1.15, o + 1.15, 2.7, x * 0.05, -1.65, 0, HP, 0, 0, null, 0.82);
      D.guard(lo, 0.78, o + Math.PI - 1.0, o + Math.PI + 1.0, 2.6, -x * 0.05, -1.9, 0, HP, 0, 0, m.trim, 0.6);
      const a = Math.atan2(z, x);
      D.guard(body, 1.7, a - 0.72, a + 0.72, 1.9, x * 2.35, 0.1, z * 3.15, HP, 0, 0);
    }
  }
  if (M.hi) { const D = curv(M, s); if (M.org) { D.crest(body, 5, 2.2, 0, 1.4, 1.2); for (const x of [-1, 1]) D.tube(body, [[x * 2.6, 0.6, 2.6], [x * 3.4, 1.4, 5.0], [x * 2.6, 0.4, 7.4]], 0.3, 0.05, m.trim); } else { D.shell(head, 3.5, 1.3, 2.9, m.trim, 0, 1.05, -0.2, 0, 0, 0, 2.6); D.crest(head, 2.0, 0.9, 0, 1.5, 0.5); } }
  plate(M, body, 7.4 * s, 0.6 * s, 3.4 * s, 0, 1.6 * s, -1.6 * s); plate(M, body, 0.6 * s, 2.4 * s, 6 * s, -3.8 * s, 0, 0.6 * s); plate(M, body, 0.6 * s, 2.4 * s, 6 * s, 3.8 * s, 0, 0.6 * s); plate(M, body, 5 * s, 0.5 * s, 2.6 * s, 0, 1.6 * s, 2.6 * s - 0 * s);
  weakPt(M, body, 1.15 * s, 0, 1.5 * s, 0.6 * s, 2);
  weakPt(M, head, 0.8 * s, 0, 1.2 * s, 0.2 * s, 3);
  M.top = 1.3 * s; M.R = 7 * s; M.H = 10 * s; M.cy = 6 * s;
  M.boxes = [[0, 6.2 * s, 0, 3.6 * s, 1.6 * s, 4.6 * s]];
}

// ── 원형 2: 중장갑 궤도 기지 (도구는 장식이 정한다) ──
function crawler(M, s) {
  const m = M.m, root = M.root, k = kitQ(M, s), { B, C, T, P, L, R, V } = k, gl = M.glowM;
  const base = (M.body = grp(root, 0, 0, 0));
  for (const x of [-1, 1]) {
    track(k, m, base, x * 4.2, 2.2, 11.4, 2.4, 0, 6, x);
    for (const zz of [-1, 1]) B(base, 2.5, 0.18, 3.6, m.body, x * 4.25, 2.62, zz * 3.9);                       // 흙받이 (가운데는 약점 자리라 비운다)
    for (let i = 0; i < 4; i++) if (i !== 1 && i !== 2) B(base, 0.24, 1.1, 2.3, m.body, x * 5.42, 2.0, -3.75 + i * 2.5); else B(base, 0.2, 0.7, 2.3, m.steel, x * 5.4, 2.2, -3.75 + i * 2.5);   // 치마 장갑
  }
  if (M.org) put(base, sphG(1, 16), m.body, 0, 2.8 * s, 0).scale.set(3.8 * s, 1.6 * s, 5.4 * s);
  else {
    // 차체: 경사 전면 장갑 + 뒤 엔진실
    P(base, [[-5.6, 1.9], [-5.0, 3.3], [-3.4, 4.2], [4.6, 4.2], [5.2, 3.6], [5.2, 2.0], [4.7, 1.6], [-5.1, 1.6]], 7, m.body, 0, 0, 0, 0, 0, 0, 0.14);
    B(base, 5.4, 0.3, 0.2, m.hz, 0, 2.3, -5.52, 0.4);
    for (const x of [-1, 1]) {
      B(base, 0.7, 0.4, 0.2, m.dark, x * 2.6, 3.0, -5.2, -0.4); B(base, 0.5, 0.24, 0.1, gl, x * 2.6, 3.0, -5.32, -0.4);   // 전조등
      L(base, [[0.34, 0], [0.4, 0.5], [0.5, 0.55], [0.5, 0.9], [0.32, 0.9]], m.steel, x * 2.3, 3.1, 5.1, 0, Math.PI, 0, 10); C(base, 0.3, 0.3, 0.08, gl, x * 2.3, 3.1, 5.9, HP, 0, 0, 10);   // 배기구
      B(base, 0.3, 0.5, 0.5, m.steel, x * 1.6, 1.9, -5.6);                                                      // 견인 고리
    }
    V(base, 3.2, 1.1, 5, m.dark, m.steel, 0, 2.9, 5.24);
    for (let i = 0; i < 5; i++) B(base, 4.6, 0.1, 0.26, m.dark, 0, 4.24, 2.9 + i * 0.44);                        // 엔진 덮개 살 (뒤 장갑판이 떨어지면 드러난다)
    B(base, 5.0, 0.16, 2.6, m.steel, 0, 4.14, 3.8);
  }
  if (M.hi && !M.org) { const D = curv(M, s); for (const x of [-1, 1]) { D.guard(base, 1.75, 0.15, 1.5, 2.5, x * 4.25, 1.15, -4.25, 0, HP, 0, m.body); D.guard(base, 1.75, Math.PI - 1.5, Math.PI - 0.15, 2.5, x * 4.25, 1.15, 4.25, 0, HP, 0, m.body); } }
  const tur = (M.turret = grp(base, 0, 4.4 * s, 0));
  if (M.hi && !M.org) { const D = curv(M, s); D.guard(tur, 3.0, -HP - 1.25, -HP + 1.25, 1.7, 0, 0.95, 0.25, HP, 0, 0, null, 2.5); for (const x of [-1, 1]) D.shell(tur, 1.4, 1.5, 3.4, m.body, x * 2.55, 0.9, 0.6, 0, 0, 0, 2.7); }
  // 포탑: 받침 고리 + 쐐기꼴 몸 + 발광 조준 띠 + 옆 적재함·연막탄 + 뒤 바구니·안테나
  C(tur, 2.9, 3.1, 0.5, m.steel, 0, -0.2, 0, 0, 0, 0, 16);
  T(tur, 5.2, 5.4, 4.2, 3.8, 2.0, m.body, 0, 0.98, 0, 0, 0, 0, 0.35);
  B(tur, 3.8, 0.26, 0.12, gl, 0, 0.62, -2.36, 0.52);
  for (const x of [-1, 1]) {
    B(tur, 0.5, 0.9, 2.6, m.dark, x * 2.72, 0.55, 0.5); B(tur, 0.54, 0.12, 2.64, m.steel, x * 2.72, 1.02, 0.5);
    for (let i = 0; i < 3; i++) C(tur, 0.13, 0.13, 0.5, m.rub, x * 2.75, 1.3, -1.6 + i * 0.3, HP - 0.5, 0, 0, 6);
  }
  B(tur, 3.8, 1.1, 1.0, m.dark, 0, 0.7, 3.05); for (let i = 0; i < 3; i++) B(tur, 3.9, 0.1, 1.06, m.steel, 0, 0.3 + i * 0.4, 3.05);
  R(tur, [1.7, 1.2, 3.2], [2.0, 4.6, 3.9], 0.06, m.rub, 5); B(tur, 0.18, 0.18, 0.18, gl, 2.0, 4.66, 3.9);
  const arm = grp(tur, 0, 1.6 * s, -1.2 * s); arm.rotation.x = 0.35;   // 주포·팔: 2단계에 위로 든다
  T(arm, 3.0, 1.2, 2.4, 1.0, 1.5, m.trim, 0, 0, -0.5, HP, 0, 0);       // 포 방순
  for (const x of [-0.8, 0.8]) { k.gun(arm, 0.42, 5.6, m.rub, x, 0, -1.0, gl); C(arm, 0.2, 0.2, 2.2, m.steel, x, 0.62, -1.9, HP, 0, 0, 8); }
  B(arm, 2.4, 0.3, 0.6, m.steel, 0, 0.62, -1.0);
  if (M.hi) curv(M, s).shell(arm, 3.3, 1.5, 2.0, m.trim, 0, 0, -0.3, 0, 0, 0, 2.6);
  M.muzzle = grp(arm, 0, 0, -6.6 * s);
  M.unfold.push({ obj: arm, key: "rotation", axis: "x", from: 0.35, to: -0.15, ph: 2 });
  for (const x of [-1, 1]) { const hatch = grp(base, x * 3.55 * s, 2.9 * s, 0); M.unfold.push({ obj: hatch, key: "position", axis: "y", from: 2.9 * s, to: 4.4 * s, ph: 3 }); B(hatch, 0.3, 1.4, 4, m.trim, 0, 0, 0); B(hatch, 0.36, 0.2, 4.1, m.steel, 0, 0.6, 0); B(hatch, 0.1, 0.16, 3.2, gl, x * 0.2, -0.3, 0); }
  plate(M, base, 0.5 * s, 2.0 * s, 5.0 * s, -3.75 * s, 2.9 * s, 0); plate(M, base, 0.5 * s, 2.0 * s, 5.0 * s, 3.75 * s, 2.9 * s, 0);
  plate(M, tur, 5.4 * s, 0.6 * s, 3 * s, 0, 2.2 * s, 0.6 * s); plate(M, base, 7.4 * s, 0.6 * s, 2.2 * s, 0, 4.3 * s, 3.8 * s);
  weakPt(M, base, 0.95 * s, -3.6 * s, 2.9 * s, 0, 2); weakPt(M, base, 0.95 * s, 3.6 * s, 2.9 * s, 0, 2);
  weakPt(M, tur, 1.0 * s, 0, 2.6 * s, 1.4 * s, 3);
  M.top = 2.0 * s; M.decoP = tur; M.R = 7 * s; M.H = 8 * s; M.cy = 3.4 * s;
  M.boxes = [[0, 2.8 * s, 0, 5.2 * s, 2.6 * s, 5.6 * s]];
}

// ── 원형 3: 떠 있는 요새 원반 ──
function warden(M, s) {
  const m = M.m, root = M.root, k = kitQ(M, s), { B, C, T, L, R } = k, gl = M.glowM;
  const body = (M.body = grp(root, 0, 0, 0));
  // 선체: 각진 원반(테두리 능선) + 윗갑판 + 아래 용골. 회전체라 면이 스무 개 남짓
  L(body, [[5.7, -1.3], [6.6, -0.8], [6.9, -0.1], [6.6, 0.6], [6.0, 1.2]], m.body, 0, 0, 0, 0, 0, 0, 20, true, true);
  L(body, [[6.0, 1.2], [5.6, 1.7], [4.3, 2.7], [3.0, 2.9]], m.trim, 0, 0, 0, 0, 0, 0, 20, true, true);
  L(body, [[0.5, -5.4], [1.5, -4.7], [2.2, -3.3], [4.6, -1.9], [5.7, -1.3]], m.dark, 0, 0, 0, 0, 0, 0, 20, true, true);
  L(body, [[3.0, 2.9], [2.5, 3.4], [1.9, 3.5], [0.01, 3.5]], m.steel, 0, 0, 0, 0, 0, 0, 16, true);                 // 위 약점 받침 (2단계까지 덮개가 가린다)
  C(body, 3.7, 3.7, 0.14, gl, 0, -2.38, 0, 0, 0, 0, 20); C(body, 3.5, 3.4, 0.3, m.dark, 0, -2.42, 0, 0, 0, 0, 20);   // 아래 발광 고리
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + 0.26, c = Math.cos(a), sn = Math.sin(a);
    B(body, 0.22, 0.3, 2.6, m.steel, c * 4.9, 2.2, sn * 4.9, 0.62, HP - a, 0, "YXZ");                              // 윗갑판 방사 늑골
    B(body, 0.5, 0.2, 0.14, gl, c * 6.93, -0.1, sn * 6.93, 0, HP - a, 0);                                           // 테두리 등
    if (i % 4 === 0) { L(body, [[0.5, 0], [0.62, 0.8], [0.8, 1.3]], m.steel, c * 4.4, -1.7, sn * 4.4, Math.PI, 0, 0, 10, true); C(body, 0.6, 0.6, 0.08, gl, c * 4.4, -2.9, sn * 4.4, 0, 0, 0, 10); }   // 부양 추진기
  }
  for (const x of [-1, 1]) { R(body, [x * 3.0, 1.8, 4.6], [x * 3.5, 4.8, 5.5], 0.06, m.rub, 5); B(body, 0.18, 0.18, 0.18, gl, x * 3.5, 4.85, 5.5); }
  const eye = (M.turret = grp(body, 0, 0.2 * s, 0));
  T(eye, 2.6, 1.5, 1.8, 1.0, 1.5, m.dark, 0, 0, -6.3, -HP, 0, 0); B(eye, 3.0, 1.0, 1.6, m.steel, 0, 0, -5.6);
  B(eye, 1.7, 0.34, 0.1, gl, 0, 0.1, -7.08);
  for (const x of [-1, 1]) { k.gun(eye, 0.17, 1.9, m.rub, x * 1.25, -0.2, -5.6); B(eye, 0.5, 0.6, 1.2, m.dark, x * 1.25, -0.2, -5.6); }
  M.muzzle = grp(eye, 0, 0, -7.2 * s);
  const ring = grp(body, 0, 0.2 * s, 0), ring2 = grp(body, 0, -1.6 * s, 0);
  put(ring, torG(8.2 * s, 0.13 * s), m.rub, 0, 0, 0, HP);
  for (let i = 0; i < 6; i++) {   // 도는 방패 고리: 방패꼴 장갑 + 발광선 + 받침
    const a = (i / 6) * Math.PI * 2, c = Math.cos(a), sn = Math.sin(a);
    T(ring, 1.0, 1.5, 1.4, 2.4, 3.3, m.trim, c * 8.3, 0, sn * 8.3, 0, -a, 0);
    B(ring, 0.5, 1.2, 1.2, m.dark, c * 7.75, 0, sn * 7.75, 0, -a, 0);
    B(ring, 0.16, 2.3, 0.2, gl, c * 9.05, 0.1, sn * 9.05, 0, -a, 0.06);
    B(ring, 0.3, 0.3, 2.5, m.steel, c * 8.6, 1.55, sn * 8.6, 0, -a, 0);
    if (M.hi) curv(M, s).guard(ring, 9.0, a - 0.2, a + 0.2, 3.5, 0, 0, 0, HP, 0, 0);   // 휘어진 방패 겉판
  }
  put(ring2, torG(7.2 * s, 0.35 * s), gl, 0, 0, 0, HP);
  M.spin.push({ obj: ring, sp: 0.5 }, { obj: ring2, sp: -0.8 });
  M.unfold.push({ obj: ring, key: "scale", from: 1, to: 1.32, ph: 2 });
  M.unfold.push({ obj: ring2, key: "position", axis: "y", from: -1.6 * s, to: -4.4 * s, ph: 3 });
  for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + 0.78; plate(M, body, 3.6 * s, 0.6 * s, 2.6 * s, Math.cos(a) * 3.6 * s, 3.0 * s, Math.sin(a) * 3.6 * s, 0, -a, 0.35 * (i % 2 ? 1 : -1)); }
  { const cap = put(body, latheGeo([[2.6 * s, 0], [2.3 * s, 0.9 * s], [1.3 * s, 1.5 * s], [0.01, 1.6 * s]], 8, true, true), m.plate, 0, 3.3 * s, 0); cap.userData.keep = true; M.plates.push(cap); }   // 약점 덮개 (2단계에 날아간다)
  weakPt(M, body, 1.3 * s, 0, 3.6 * s, 0, 2); weakPt(M, body, 1.4 * s, 0, -5.0 * s, 0, 3);
  M.top = 3.6 * s; M.R = 9 * s; M.H = 7 * s; M.cy = 0;
  M.boxes = [[0, 0, 0, 6.4 * s, 2.4 * s, 6.4 * s]];
}

// ── 원형 4: 날개 비행체 ──
function raptor(M, s) {
  const m = M.m, root = M.root, k = kitQ(M, s), { B, C, T, P, W, L, R } = k, gl = M.glowM;
  const body = (M.body = grp(root, 0, 0, 0));
  if (M.org) put(body, sphG(1, 16), m.body, 0, 0, 0).scale.set(1.9 * s, 1.1 * s, 5 * s);
  else {
    // 동체: 옆모습을 깎은 몸 + 사각뿔 기수 + 흡입구 + 등뼈
    P(body, [[-4.0, -0.8], [-4.0, 0.8], [3.2, 0.8], [4.4, 0.4], [4.4, -0.5], [3.6, -0.8]], 3.2, m.body, 0, 0, 0, 0, 0, 0, 0.3);
    T(body, 3.2, 1.6, 0.5, 0.3, 3.0, m.trim, 0, 0, -5.5, -HP, 0, 0, -0.25);
    B(body, 0.16, 0.16, 0.9, gl, 0, -0.2, -7.2); R(body, [0, -0.2, -6.9], [0, -0.2, -8.0], 0.05, m.rub, 5);
    for (const x of [-1, 1]) { T(body, 0.9, 3.4, 0.5, 2.6, 1.0, m.dark, x * 1.85, -0.1, -1.4, 0, 0, x * -HP); B(body, 0.1, 0.5, 0.7, gl, x * 2.0, -0.1, -3.0); }
    B(body, 0.7, 0.3, 4.4, m.dark, 0, -0.85, 0.6);
  }
  T(body, 1.5, 2.6, 0.8, 1.2, 0.62, gl, 0, 1.08, -2.3, 0, 0, 0, 0.35);                                         // 조종석 덮개 (빛난다)
  B(body, 1.8, 0.2, 2.9, m.dark, 0, 0.8, -2.3);
  M.turret = grp(body, 0, -0.9 * s, -2.6 * s); k.Sp(M.turret, 0.5, m.steel, 0, 0, 0, 10); k.gun(M.turret, 0.2, 2.2, m.rub, 0, -0.1, 0); M.muzzle = grp(M.turret, 0, 0, -2.2 * s);
  for (const x of [-1, 1]) {
    const w = grp(body, x * 1.5 * s, 0.1 * s, 0.4 * s);
    // 날개: 뒤로 젖힌 평면 + 앞전 발광선 + 뿌리 덮개 + 무장 걸이·미사일 + 끝 포드
    W(w, [[0, -2.4], [x * 3.0, -1.5], [x * 7.6, 1.0], [x * 7.9, 2.3], [x * 5.0, 2.7], [0, 2.5]], 0.36, m.body, 0, 0, 0, 0, 0, 0, 0.1);
    W(w, [[x * 2.4, 0.6], [x * 7.0, 1.6], [x * 6.9, 2.2], [x * 2.4, 2.2]], 0.08, m.dark, 0, 0.2, 0);          // 플랩 판
    R(w, [x * 0.4, 0.22, -2.1], [x * 2.95, 0.22, -1.38], 0.09, gl, 5); R(w, [x * 3.05, 0.22, -1.33], [x * 7.5, 0.22, 1.05], 0.09, gl, 5);
    T(w, 1.6, 4.6, 0.9, 3.4, 0.5, m.trim, x * 0.5, 0.25, 0.1);
    for (const px of [2.8, 4.8]) { B(w, 0.22, 0.4, 1.4, m.steel, x * px, -0.36, 0.3 + (px - 2.8) * 0.35); L(w, [[0.12, 0], [0.2, 0.1], [0.2, 1.9], [0.01, 2.4]], m.lite, x * px, -0.72, 1.6 + (px - 2.8) * 0.35, 0, 0, 0, 8); C(w, 0.11, 0.11, 0.06, gl, x * px, -0.72, 1.63 + (px - 2.8) * 0.35, HP, 0, 0, 6); }
    L(w, [[0.3, 0], [0.48, 0.6], [0.42, 2.2], [0.01, 2.9]], m.dark, x * 7.5, -0.1, 3.0, 0, 0, 0, 8); B(w, 0.14, 0.14, 0.3, gl, x * 7.5, -0.1, 0.05);
    const blade = grp(w, x * 2.6 * s, -0.3 * s, 1.0 * s); blade.rotation.y = x * 1.3;   // 날개 밑 칼날: 2단계에 펼쳐진다
    P(blade, [[0, -0.16], [5.2, -0.12], [5.7, 0], [5.2, 0.12], [0, 0.16]], 0.3, m.trim, 0, 0, 0, 0, 0, 0, 0.05); B(blade, 0.08, 0.1, 4.4, gl, 0, 0, 2.6);
    M.unfold.push({ obj: blade, key: "rotation", axis: "y", from: x * 1.3, to: x * -0.5, ph: 2 });
    M.wings.push({ obj: w, x });
    // 꼬리 날개(바깥으로 기운 한 쌍) · 엔진 노즐(안이 빛난다)
    P(body, [[0, 0], [2.3, 0], [2.7, 1.9], [1.8, 1.9]], 0.22, m.trim, x * 1.1, 0.7, 2.0, 0, 0, x * -0.4, 0.06);
    L(body, [[0.7, 0], [0.78, 1.2], [0.6, 1.9], [0.5, 1.9], [0.5, 1.2]], m.rub, x * 0.9, 0, 3.6, 0, Math.PI, 0, 10); C(body, 0.5, 0.5, 0.1, gl, x * 0.9, 0, 4.9, HP, 0, 0, 10);
  }
  plate(M, body, 3.4 * s, 0.5 * s, 3.4 * s, 0, 1.0 * s, 1.0 * s); plate(M, body, 2.4 * s, 0.5 * s, 2.4 * s, 0, -1.0 * s, -0.8 * s);
  weakPt(M, body, 0.9 * s, 0, 0, 5.4 * s, 2); weakPt(M, body, 0.8 * s, 0, 1.3 * s, -0.6 * s, 3);
  M.top = 0.8 * s; M.R = 7.5 * s; M.H = 3 * s; M.cy = 0;
  M.boxes = [[0, 0, 0, 2 * s, 1.2 * s, 5 * s]];
}

// ── 실내 원형 1: 여덟 다리 천장 거미 (낮고 넓다 — 천장에 거꾸로 붙어 다닌다) ──
function spider(M, s) {
  const m = M.m, root = M.root, k = kitQ(M, s), { B, C, T, Sp, R, Pi } = k, gl = M.glowM;
  const body = (M.body = grp(root, 0, 2.6 * s, 0));
  put(body, sphG(1, 14), m.body, 0, 0.2 * s, 1.6 * s).scale.set(2.4 * s, 1.3 * s, 2.8 * s);   // 배
  for (let i = 0; i < 3; i++) for (const x of [-1, 1]) Sp(body, 0.2, gl, x * (2.15 - i * 0.25), 0.5, 1.0 + i * 0.95, 8);   // 배 옆 발광 마디
  C(body, 0.5, 0.3, 0.6, m.steel, 0, 0.1, 4.45, HP, 0, 0, 8); C(body, 0.24, 0.24, 0.08, gl, 0, 0.1, 4.76, HP, 0, 0, 8);   // 꽁무니 방적 돌기
  T(body, 3.5, 3.1, 2.7, 2.3, 1.4, m.dark, 0, 0, -1.2);                                        // 가슴 (각진 장갑)
  B(body, 2.6, 0.4, 2.6, m.steel, 0, -0.8, -1.0); C(body, 1.1, 1.3, 0.9, m.steel, 0, 0.1, 0.25, HP, 0, 0, 10);
  const head = (M.turret = grp(body, 0, 0.3 * s, -2.9 * s));
  T(head, 2.3, 1.5, 1.7, 1.0, 1.1, m.trim, 0, 0, 0, 0, 0, 0, 0.15);
  for (const [x, y] of [[-0.5, 0.25], [0.5, 0.25], [-0.25, -0.1], [0.25, -0.1]]) Sp(head, 0.2, gl, x, y, -0.72, 8);   // 눈 넷
  for (const x of [-1, 1]) { k.gun(head, 0.17, 1.7, m.rub, x * 0.75, -0.4, -0.4); T(head, 0.5, 1.2, 0.3, 0.6, 0.5, m.dark, x * 1.2, -0.2, -0.3, 0, 0, x * -HP); }   // 송곳니 포 · 턱 덮개
  M.muzzle = grp(head, 0, -0.4 * s, -2.0 * s);
  for (let i = 0; i < 4; i++) for (const x of [-1, 1]) {   // 다리 여덟: 위로 꺾였다가 바닥으로 — 관절 구슬 + 가늘어지는 마디 + 끝 갈고리
    const z = (-1.8 + i * 1.15) * s, hip = grp(body, x * 1.5 * s, 0.1 * s, z);
    Sp(hip, 0.4, m.dark, 0, 0, 0, 8);
    const up = st(grp(hip, 0, 0, 0)); up.rotation.z = x * -0.9; up.rotation.y = x * (i - 1.5) * -0.28;
    T(up, 0.62, 0.62, 0.42, 0.42, 2.9, m.body, 0, 1.35, 0); B(up, 0.7, 1.2, 0.5, m.dark, 0, 1.0, 0);
    Pi(up, [x * 0.3, 0.3, 0], [x * 0.24, 2.5, 0], 0.09, m.steel, m.lite);
    Sp(up, 0.33, m.dark, 0, 2.7, 0, 8);
    const lo = st(grp(up, 0, 2.7 * s, 0)); lo.rotation.z = x * -1.7;
    T(lo, 0.46, 0.46, 0.14, 0.14, 4.9, m.trim, 0, 2.5, 0); B(lo, 0.5, 1.6, 0.34, m.dark, 0, 1.0, 0);
    B(lo, 0.36, 0.3, 0.36, gl, 0, 4.2, 0);
    M.legs.push({ hip, ph: (i + (x > 0 ? 1 : 0)) % 2 ? 0 : Math.PI, up, lo, x });
  }
  if (M.hi) { const D = curv(M, s); if (M.org) D.crest(body, 3.2, 1.3, 0, 1.3, 1.8); else { for (let i = 0; i < 3; i++) D.guard(body, 2.5 - i * 0.22, 0.75, Math.PI - 0.75, 0.85, 0, -0.55 - i * 0.05, 2.9 + i * 0.75); D.shell(head, 2.2, 0.9, 1.6, m.trim, 0, 0.35, 0.15, 0, 0, 0, 2.5); D.crest(head, 1.2, 0.6, 0, 0.7, 0.3); } }
  const sac = grp(body, 0, 1.0 * s, 2.2 * s);   // 배 위 알주머니 포대: 2단계에 솟는다
  for (const x of [-0.6, 0.6]) { C(sac, 0.3, 0.36, 1.4, m.trim, x, 0.5, 0, 0.3, 0, 0, 8); C(sac, 0.4, 0.4, 0.25, m.steel, x, 1.05, 0.17, 0.3, 0, 0, 8); C(sac, 0.2, 0.2, 0.06, gl, x, 1.2, 0.22, 0.3, 0, 0, 8); }
  M.unfold.push({ obj: sac, key: "position", axis: "y", from: 1.0 * s, to: 1.9 * s, ph: 2 });
  plate(M, body, 3.4 * s, 0.4 * s, 2.6 * s, 0, 0.8 * s, -1.2 * s); plate(M, body, 3.6 * s, 0.4 * s, 2.4 * s, 0, 1.45 * s, 1.4 * s);
  weakPt(M, body, 0.85 * s, 0, 1.2 * s, 3.4 * s, 2);
  weakPt(M, head, 0.55 * s, 0, 0.75 * s, -0.2 * s, 3);
  M.top = 1.6 * s; M.R = 6.2 * s; M.H = 5.2 * s; M.cy = 2.6 * s;
  M.boxes = [[0, 2.7 * s, 0.4 * s, 2.6 * s, 1.4 * s, 3.8 * s]];
}

// ── 실내 원형 2: 굴착 드릴 (앞이 거대한 회전 드릴, 궤도, 뒤에 엔진) ──
function borer(M, s) {
  const m = M.m, root = M.root, k = kitQ(M, s), { B, C, T, P, L, R, Pi, V } = k, gl = M.glowM;
  const base = (M.body = grp(root, 0, 0, 0));
  for (const x of [-1, 1]) { track(k, m, base, x * 3.0, 1.6, 11, 2.0, 0.6, 6, x); B(base, 1.9, 0.16, 9.4, m.body, x * 3.05, 2.2, 0.8); }
  // 차체: 앞이 깎인 몸 + 운전실 창 + 옆 경고 줄 + 드릴 받침 고리·추진 실린더
  P(base, [[-4.2, 1.7], [-4.2, 4.0], [-3.3, 4.7], [5.0, 4.7], [5.8, 4.0], [5.8, 1.7]], 4.6, m.body, 0, 0, 0, 0, 0, 0, 0.12);
  B(base, 5.2, 0.5, 2.4, m.hz, 0, 4.9, -3.6);
  for (const x of [-1, 1]) { B(base, 0.5, 0.3, 0.12, gl, x * 1.9, 4.95, -4.84); B(base, 0.1, 0.3, 6.4, m.hz, x * 2.33, 2.1, 1.0); Pi(base, [x * 2.0, 3.9, -3.2], [x * 2.35, 3.3, -4.3], 0.22, m.steel, m.lite); }
  C(base, 3.05, 3.05, 0.5, m.steel, 0, 2.8, -4.1, HP, 0, 0, 16);
  C(base, 1.35, 1.35, 0.4, m.steel, 0, 3.4, 5.75, HP, 0, 0, 14);                                    // 뒤 엔진 코어 테
  for (const x of [-1, 1]) V(base, 1.2, 1.6, 5, m.dark, m.steel, x * 1.65, 3.2, 5.84);
  if (M.hi && !M.org) { const D = curv(M, s); for (const x of [-1, 1]) { D.guard(base, 1.5, 0.15, 1.5, 2.0, x * 3.05, 0.95, -3.4, 0, HP, 0, m.body); D.guard(base, 1.5, Math.PI - 1.5, Math.PI - 0.15, 2.0, x * 3.05, 0.95, 4.9, 0, HP, 0, m.body); } D.guard(base, 3.3, 0.5, Math.PI - 0.5, 1.6, 0, 2.8, -3.3, 0, 0, 0, null, 3.0); }
  const dr = grp(base, 0, 2.8 * s, -4.6 * s); M.drill = [dr];   // 드릴 머리: 축이 앞(-Z)으로, rotation.z 로 돈다
  C(dr, 2.6, 2.9, 1.0, m.dark, 0, 0, 0, HP, 0, 0, 14);
  C(dr, 2.78, 2.78, 0.16, gl, 0, 0, 0.25, HP, 0, 0, 14);
  L(dr, [[2.5, 0], [2.5, 0.5], [2.0, 0.7], [1.75, 1.9], [1.35, 2.05], [1.1, 3.3], [0.75, 3.45], [0.12, 4.9]], m.trim, 0, 0, -0.4, 0, 0, 0, 10, false, true);   // 계단꼴 드릴 뿔
  for (let i = 0; i < 16; i++) { const t = i / 16, a = i * 0.82, r = 2.35 - 1.95 * t; B(dr, 0.55, 0.3, 0.75, m.dark, Math.cos(a) * r, Math.sin(a) * r, -0.8 - 4.1 * t, 0, 0, a); }   // 나선 날
  const tur = (M.turret = grp(base, 0, 4.7 * s, 2.0 * s));
  T(tur, 2.5, 2.5, 1.9, 1.8, 1.2, m.trim, 0, 0.6, 0, 0, 0, 0, 0.2); C(tur, 1.3, 1.4, 0.3, m.steel, 0, 0.05, 0, 0, 0, 0, 12);
  B(tur, 1.9, 0.25, 0.1, gl, 0, 0.75, -1.14, 0.3);
  k.gun(tur, 0.26, 2.7, m.rub, 0, 0.5, -0.9);
  M.muzzle = grp(tur, 0, 0.6 * s, -3.6 * s);
  const ex = grp(base, 0, 3.6 * s, 6.2 * s);   // 엔진 배기구: 3단계에 열린다
  for (const x of [-1, 1]) { L(ex, [[0.5, -0.2], [0.56, 0.9], [0.68, 1.0], [0.68, 1.4], [0.42, 1.4], [0.42, 0.9]], m.dark, x * 1.3, 0, 0, 0, 0, 0, 10, true); C(ex, 0.42, 0.42, 0.08, gl, x * 1.3, 1.0, 0, 0, 0, 0, 10); }
  M.unfold.push({ obj: ex, key: "position", axis: "y", from: 3.6 * s, to: 4.6 * s, ph: 3 });
  plate(M, base, 0.5 * s, 2.4 * s, 7 * s, -2.55 * s, 3.2 * s, 0.6 * s); plate(M, base, 0.5 * s, 2.4 * s, 7 * s, 2.55 * s, 3.2 * s, 0.6 * s); plate(M, base, 4.8 * s, 0.5 * s, 4 * s, 0, 4.8 * s, 2.2 * s);
  weakPt(M, base, 1.0 * s, 0, 3.4 * s, 6.0 * s, 2);   // 뒤 엔진 코어: 뒤로 돌아가 노려라
  weakPt(M, tur, 0.7 * s, 0, 1.6 * s, 0.6 * s, 3);
  M.top = 1.6 * s; M.decoP = tur; M.R = 7.6 * s; M.H = 5.6 * s; M.cy = 2.8 * s;
  M.boxes = [[0, 2.8 * s, 0.2 * s, 3.4 * s, 2.4 * s, 6.8 * s]];
}

// ── 실내 원형 3: 소형 드론 모함 (육각 선체, 아래 발진구, 둘레를 도는 드론 고리) ──
function hive(M, s) {
  const m = M.m, root = M.root, k = kitQ(M, s), { B, C, T, L, Sp, R } = k, gl = M.glowM;
  const body = (M.body = grp(root, 0, 0, 0));
  C(body, 4.2, 4.6, 2.2, m.body, 0, 0, 0, 0, 0, 0, 6); C(body, 3.0, 4.2, 1.2, m.trim, 0, 1.6, 0, 0, 0, 0, 6);
  C(body, 4.75, 4.75, 0.3, m.steel, 0, -1.0, 0, 0, 0, 0, 6);
  Sp(body, 1.3, m.dark, 0, 2.2, 0, 12); C(body, 1.7, 1.9, 0.3, m.steel, 0, 2.3, 0, 0, 0, 0, 12);
  L(body, [[2.2, -2.2], [3.6, -1.1]], m.dark, 0, 0, 0, 0, 0, 0, 6, true, true); C(body, 2.2, 2.2, 0.12, m.rub, 0, -2.14, 0, 0, 0, 0, 6);   // 아래 깔때기 (가운데 약점 자리)
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.52, c = Math.cos(a), sn = Math.sin(a), a2 = a + 0.524, c2 = Math.cos(a2), s2 = Math.sin(a2);
    B(body, 1.2, 0.22, 0.8, gl, c * 3.0, -1.62, sn * 3.0, 0, -a, 0);                                                   // 발진구
    B(body, 0.5, 2.6, 0.5, m.steel, c2 * 4.45, 0, s2 * 4.45, 0, -a2, 0);                                               // 모서리 기둥
    B(body, 0.2, 1.2, 2.2, m.dark, c * 3.88, -0.1, sn * 3.88, 0, -a, 0); B(body, 0.12, 0.14, 1.9, gl, c * 3.96, 0.72, sn * 3.96, 0, -a, 0);   // 격납 문 + 발광선
    if (i % 2) { R(body, [c * 2.8, -1.7, sn * 2.8], [c * 3.3, -3.5, sn * 3.3], 0.07, m.rub, 5); R(body, [c2 * 2.2, 2.3, s2 * 2.2], [c2 * 2.5, 4.3, s2 * 2.5], 0.05, m.rub, 5); }
  }
  if (M.hi) { const D = curv(M, s); for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + 0.52 + 0.524; D.guard(body, 4.95, a - 0.3, a + 0.3, 2.5, 0, 0.1, 0, HP, 0, 0, null, 4.5); } D.dome(body, 1.75, 0.55, m.dark, 0, 2.45, 0); }
  const eye = (M.turret = grp(body, 0, 0.1 * s, 0));
  T(eye, 2.0, 1.1, 1.4, 0.7, 1.2, m.dark, 0, 0, -4.4, -HP, 0, 0); B(eye, 1.3, 0.28, 0.1, gl, 0, 0.1, -5.02);
  for (const x of [-1, 1]) k.gun(eye, 0.13, 1.4, m.rub, x * 0.85, -0.15, -4.0);
  M.muzzle = grp(eye, 0, 0, -5.2 * s);
  const ring = grp(body, 0, 0.2 * s, 0);
  for (let i = 0; i < 6; i++) {   // 둘레를 도는 소형 드론: 몸 + 회전익 넷 + 눈
    const a = (i / 6) * Math.PI * 2, d = st(grp(ring, Math.cos(a) * 6.0 * s, 0, Math.sin(a) * 6.0 * s)); d.rotation.y = -a;
    T(d, 0.9, 0.9, 0.6, 0.6, 0.36, m.trim, 0, 0, 0); for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { B(d, 0.12, 0.08, 0.9, m.dark, x * 0.42, 0.05, z * 0.42, 0, x * z * 0.785, 0); C(d, 0.3, 0.3, 0.05, m.rub, x * 0.72, 0.14, z * 0.72, 0, 0, 0, 8); }
    Sp(d, 0.22, gl, 0, 0.25, 0, 8);
  }
  M.spin.push({ obj: ring, sp: 0.7 });
  M.unfold.push({ obj: ring, key: "scale", from: 1, to: 1.25, ph: 2 });
  for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2 + 0.3; plate(M, body, 3.0 * s, 0.5 * s, 2.0 * s, Math.cos(a) * 2.6 * s, 2.0 * s, Math.sin(a) * 2.6 * s, 0, -a, 0.3); }
  weakPt(M, body, 1.0 * s, 0, -2.6 * s, 0, 2); weakPt(M, body, 0.9 * s, 0, 3.4 * s, 0, 3);
  M.top = 2.6 * s; M.R = 6.6 * s; M.H = 5.2 * s; M.cy = 0;
  M.boxes = [[0, 0, 0, 4.4 * s, 1.6 * s, 4.4 * s]];
}

// ════════ 2차 강화: 히어로 세부 · 생동감 · 피해 단계 ════════
//  · 세부(리벳 줄·유압 호스·배기 굴뚝·센서 묶음·경고 도장)는 대부분 외피 정점 색 재질이라 움직이는 마디에 합쳐진다 → 그리기 호출이 늘지 않는다
//  · 늘어나는 그리기: 도장(데칼 아틀라스 1장) · 열기(hotM: 드러난 내부·배기구 안) · 도는 부품(냉각 팬·레이더 접시·드릴 톱니) · 화염 묶음 · 무릎 · 피해 묶음(단계가 되어야 보인다)
//  · 움직임은 모두 느리고 부드럽다: 회전·크기 변화만 쓰고, 밝기는 천천히 오르내린다 (깜박임·번쩍임 없음)
const _m4 = new THREE.Matrix4(), _q4 = new THREE.Quaternion(), _e4 = new THREE.Euler(), _p4 = new THREE.Vector3(), _s4 = new THREE.Vector3(), _n3 = new THREE.Matrix3(), _cv = new THREE.Color();
const _a4 = new THREE.Vector3(), _b4 = new THREE.Vector3(), UPY = new THREE.Vector3(0, 1, 0);
// 부품 목록 → 정점 색을 구운 지오메트리 하나 (장갑판·약점 받침처럼 따로 떨어져야 하는 덩어리)
//  parts: [geo, [x,y,z], [rx,ry,rz], color, [sx,sy,sz]?]
function bake(parts) {
  let nv = 0, ni = 0;
  for (const [g] of parts) { nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), col = new Float32Array(nv * 3), idx = new Uint32Array(ni);
  let vo = 0, io = 0;
  for (const [g, p, r, c, sc] of parts) {
    _m4.compose(_p4.set(p[0], p[1], p[2]), _q4.setFromEuler(_e4.set(r[0], r[1], r[2])), sc ? _s4.set(sc[0], sc[1], sc[2]) : _s4.set(1, 1, 1)); _n3.getNormalMatrix(_m4);
    const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv;
    for (let i = 0; i < P.count; i++) {
      _a4.fromBufferAttribute(P, i).applyMatrix4(_m4); pos[(vo + i) * 3] = _a4.x; pos[(vo + i) * 3 + 1] = _a4.y; pos[(vo + i) * 3 + 2] = _a4.z;
      _a4.fromBufferAttribute(N, i).applyMatrix3(_n3).normalize(); nor[(vo + i) * 3] = _a4.x; nor[(vo + i) * 3 + 1] = _a4.y; nor[(vo + i) * 3 + 2] = _a4.z;
      if (U) { uv[(vo + i) * 2] = U.getX(i); uv[(vo + i) * 2 + 1] = U.getY(i); }
      col[(vo + i) * 3] = c.r; col[(vo + i) * 3 + 1] = c.g; col[(vo + i) * 3 + 2] = c.b;
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) idx[io++] = vo + g.index.getX(i);
    else for (let i = 0; i < P.count; i++) idx[io++] = vo + i;
    vo += P.count;
  }
  const mg = new THREE.BufferGeometry();
  mg.setAttribute("position", new THREE.BufferAttribute(pos, 3)); mg.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  mg.setAttribute("uv", new THREE.BufferAttribute(uv, 2)); mg.setAttribute("color", new THREE.BufferAttribute(col, 3));
  mg.setIndex(new THREE.BufferAttribute(nv > 65535 ? idx : new Uint16Array(idx), 1)); mg.computeBoundingSphere();
  return mg;
}

// ── 도장 아틀라스: 256×256 캔버스 4×4 칸 (경고 줄무늬·갈매기표·경고 삼각형·번호·과녁·화살표·바코드). 모든 보스가 재질 하나를 공유 ──
let DECAL = null;
const DCELL = { haz: 0, chev: 1, warn: 2, n07: 3, n13: 4, n42: 5, red: 6, ring: 7, vent: 8, hazR: 9, up: 10, bar: 11, n88: 12, n21: 13 };
function decalMat() {
  if (DECAL) return DECAL;
  const cv = document.createElement("canvas"); cv.width = cv.height = 256;
  const g = cv.getContext("2d"), C = 64;
  const cell = (i, fn) => { const x = (i % 4) * C, y = Math.floor(i / 4) * C; g.save(); g.beginPath(); g.rect(x, y, C, C); g.clip(); g.translate(x, y); fn(); g.restore(); };
  const stripes = (a, b) => { g.fillStyle = a; g.fillRect(0, 0, C, C); g.fillStyle = b; for (let k = -4; k < 8; k++) { g.beginPath(); g.moveTo(k * 16, 0); g.lineTo(k * 16 + 8, 0); g.lineTo(k * 16 + 8 + C, C); g.lineTo(k * 16 + C, C); g.fill(); } };
  cell(DCELL.haz, () => stripes("#e8b81c", "#16171b"));
  cell(DCELL.hazR, () => stripes("#e8e4dc", "#c8281e"));
  cell(DCELL.chev, () => { g.fillStyle = "#1a1b20"; g.fillRect(0, 8, C, 48); g.fillStyle = "#e8b81c"; for (let k = 0; k < 3; k++) { const x = 6 + k * 19; g.beginPath(); g.moveTo(x, 14); g.lineTo(x + 10, 14); g.lineTo(x + 20, 32); g.lineTo(x + 10, 50); g.lineTo(x, 50); g.lineTo(x + 10, 32); g.fill(); } });
  cell(DCELL.warn, () => { g.fillStyle = "#16171b"; g.beginPath(); g.moveTo(32, 3); g.lineTo(62, 58); g.lineTo(2, 58); g.closePath(); g.fill(); g.fillStyle = "#e8b81c"; g.beginPath(); g.moveTo(32, 11); g.lineTo(55, 53); g.lineTo(9, 53); g.closePath(); g.fill(); g.fillStyle = "#16171b"; g.fillRect(29, 24, 6, 17); g.fillRect(29, 44, 6, 5); });
  const num = (i, t) => cell(i, () => { g.fillStyle = "#e6e8ec"; g.font = "bold 40px Arial, Helvetica, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(t, 32, 34); g.fillRect(6, 54, 52, 4); });
  num(DCELL.n07, "07"); num(DCELL.n13, "13"); num(DCELL.n42, "42"); num(DCELL.n88, "88"); num(DCELL.n21, "21");
  cell(DCELL.red, () => { g.fillStyle = "#c8281e"; g.fillRect(4, 18, 56, 28); g.fillStyle = "#e8e4dc"; g.fillRect(10, 29, 44, 6); g.fillRect(29, 22, 6, 20); });
  cell(DCELL.ring, () => { g.strokeStyle = "#e6e8ec"; g.lineWidth = 5; g.beginPath(); g.arc(32, 32, 24, 0, 7); g.stroke(); g.beginPath(); g.arc(32, 32, 12, 0, 7); g.stroke(); g.fillStyle = "#e6e8ec"; g.fillRect(30, 2, 4, 60); g.fillRect(2, 30, 60, 4); });
  cell(DCELL.vent, () => { g.fillStyle = "#101114"; g.fillRect(0, 0, C, C); g.fillStyle = "#3a3d44"; for (let k = 0; k < 7; k++) g.fillRect(4, 4 + k * 8.5, 56, 4); });
  cell(DCELL.up, () => { g.fillStyle = "#e6e8ec"; g.beginPath(); g.moveTo(32, 4); g.lineTo(56, 30); g.lineTo(40, 30); g.lineTo(40, 60); g.lineTo(24, 60); g.lineTo(24, 30); g.lineTo(8, 30); g.closePath(); g.fill(); });
  cell(DCELL.bar, () => { g.fillStyle = "#e6e8ec"; let x = 4; for (let k = 0; k < 18 && x < 60; k++) { const w = 1 + ((k * 7) % 4); g.fillRect(x, 10, w, 36); x += w + 1 + (k % 3); } g.fillRect(4, 50, 56, 4); });
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  DECAL = toonMat({ color: 0xffffff, map: tex, alphaTest: 0.5, spec: 0.3, shine: 40, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  DECAL.dispose = () => {};
  return DECAL;
}
// 도장 판: 칸 번호 + 크기 → UV 를 그 칸으로 옮긴 사각형 (크기별 공유). 앞(+Z)을 본다
function decalG(cell, w, h) {
  return geo(`dc${cell}|${w.toFixed(3)}|${h.toFixed(3)}`, () => {
    const g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv, u0 = (cell % 4) / 4, v0 = 1 - (Math.floor(cell / 4) + 1) / 4, k = 0.25, e = 0.004;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + e + uv.getX(i) * (k - 2 * e), v0 + e + uv.getY(i) * (k - 2 * e));
    return g;
  });
}
const rivG = (r) => geo(`rv${r.toFixed(3)}`, () => new THREE.CylinderGeometry(r, r * 1.08, r * 0.8, 6));
const ROT = { "+y": [0, 0], "-y": [Math.PI, 0], "+x": [0, -HP], "-x": [0, HP], "+z": [HP, 0], "-z": [-HP, 0] };
// 회전체 접시 (레이더): 오목한 면이 +Z
const dishG = (r) => geo(`ds${r.toFixed(3)}`, () => { const g = new THREE.LatheGeometry([[0.001, -0.06 * r], [r * 0.4, -0.03 * r], [r * 0.8, 0.08 * r], [r, 0.2 * r], [r * 1.04, 0.26 * r], [r * 0.98, 0.28 * r], [r * 0.74, 0.14 * r], [r * 0.36, 0.04 * r], [0.001, 0.02 * r]].map(([a, b]) => new THREE.Vector2(a, b)), 16); g.rotateX(HP); return g; });
// 화염: 꼭짓점이 +Y (길이 1, 크기로 늘인다) — 가산 혼합 재질
const flameG = (r) => geo(`fl${r.toFixed(3)}`, () => { const g = new THREE.ConeGeometry(r, 1, 10, 1, true); g.translate(0, -0.5, 0); g.rotateX(Math.PI); return g; });

// 보스마다 쓰는 세부 도구 (숫자는 크기 1 기준, s 를 곱한다)
function heroKit(M, s) {
  const m = M.m, k = kit(s), dm = decalMat();
  const H = {
    k, m, s,
    // 리벳 줄: a → b 사이 n 개. 머리가 nrm 쪽(+x -x +y -y +z -z)을 본다
    riv(p, a, b, n, nrm = "+y", r = 0.075, mm = m.steel) {
      if (M.org) return;
      const [rx, rz] = ROT[nrm], g = rivG(r * s);
      for (let i = 0; i < n; i++) { const t = n > 1 ? i / (n - 1) : 0.5; put(p, g, mm, (a[0] + (b[0] - a[0]) * t) * s, (a[1] + (b[1] - a[1]) * t) * s, (a[2] + (b[2] - a[2]) * t) * s, rx, 0, rz); }
    },
    // 둥근 리벳 고리 (원반·드릴 테): 가운데 c, 반지름 r, 축 ax("y"|"z")
    rivRing(p, c, r, n, ax = "y", nrm = "+y", rr = 0.075) {
      if (M.org) return;
      const [rx, rz] = ROT[nrm], g = rivG(rr * s);
      for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, u = Math.cos(a) * r, v = Math.sin(a) * r; if (ax === "y") put(p, g, m.steel, (c[0] + u) * s, c[1] * s, (c[2] + v) * s, rx, 0, rz); else put(p, g, m.steel, (c[0] + u) * s, (c[1] + v) * s, c[2] * s, rx, 0, rz); }
    },
    // 유압 호스: 점들을 잇는 굵은 관 + 양 끝 이음쇠 (에일은 껍질 색 핏줄)
    hose(p, pts, r = 0.12, mm) {
      const cv = new THREE.CatmullRomCurve3(pts.map((q) => new THREE.Vector3(q[0] * s, q[1] * s, q[2] * s)));
      put(p, new THREE.TubeGeometry(cv, Math.max(8, pts.length * 5), r * s, 6), mm || (M.org ? m.trim : m.rub));
      if (!M.org) for (const t of [0, 1]) { const q = cv.getPoint(t); put(p, cylG(r * 1.7 * s, r * 1.7 * s, r * 2.2 * s, 8), m.steel, q.x, q.y, q.z); }
    },
    // 배기 굴뚝: (x,y,z) 에서 위로 h. 테두리·열 변색 띠·안쪽 열기(hotM)·받침 + 연기 자리(exhaust)
    stack(p, x, y, z, r, h, tilt = 0) {
      const g = st(grp(p, x * s, y * s, z * s)); g.rotation.z = tilt;
      k.L(g, [[r * 1.25, 0], [r * 1.25, 0.22], [r, 0.26], [r, h * 0.7], [r * 1.12, h * 0.72], [r * 1.12, h * 0.8], [r, h * 0.82], [r * 0.96, h], [r * 1.18, h + 0.02], [r * 1.18, h + 0.16], [r * 0.82, h + 0.16], [r * 0.82, h * 0.9]], m.steel, 0, 0, 0, 0, 0, 0, 10, true);
      k.C(g, r * 1.02, r * 1.02, h * 0.12, m.dark, 0, h * 0.9, 0, 0, 0, 0, 10);                         // 그을린 끝
      k.C(g, r * 0.8, r * 0.8, 0.05, M.hotM, 0, h + 0.08, 0, 0, 0, 0, 10);                              // 안쪽 열기
      k.B(g, r * 2.6, 0.18, r * 2.6, m.dark, 0, 0.09, 0);
      const an = new THREE.Object3D(); an.position.set(0, (h + 0.3) * s, 0); g.add(an); M.smk.push({ obj: an, kind: "ex", r: r * s });
      return g;
    },
    // 냉각 팬: 테두리 + 격자 + 도는 날개 (dir: "y" 위를 본다 · "z"/"-z"/"x"/"-x")
    fan(p, x, y, z, r, dir = "y", sp = 3) {
      if (M.org) return null;
      const base = st(grp(p, x * s, y * s, z * s));
      if (dir === "z") base.rotation.x = HP; else if (dir === "-z") base.rotation.x = -HP; else if (dir === "x") base.rotation.z = -HP; else if (dir === "-x") base.rotation.z = HP;
      k.L(base, [[r * 1.18, -0.12], [r * 1.18, 0.12], [r * 1.02, 0.14], [r * 1.02, -0.1]], m.steel, 0, 0, 0, 0, 0, 0, 14, true);
      k.C(base, r * 1.02, r * 1.02, 0.04, m.rub, 0, -0.1, 0, 0, 0, 0, 14);
      for (let i = 0; i < 4; i++) k.B(base, r * 2.0, 0.04, 0.05, m.dark, 0, 0.13, 0, 0, (i / 4) * Math.PI, 0);   // 보호 격자
      const bl = grp(base, 0, 0, 0);
      k.C(bl, r * 0.24, r * 0.24, 0.14, m.dark, 0, 0, 0, 0, 0, 0, 10);
      for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; k.B(bl, r * 0.82, 0.03, r * 0.28, m.steel, Math.cos(a) * r * 0.55, 0, Math.sin(a) * r * 0.55, 0.35, -a, 0); }
      M.fans.push({ obj: bl, sp });
      return bl;
    },
    // 레이더 접시: 받침 기둥 + 도는 머리(접시·급전 혼·끝 등)
    dish(p, x, y, z, r, mast = 0.6, sp = 0.6) {
      if (M.org) return null;
      const base = st(grp(p, x * s, y * s, z * s));
      k.C(base, 0.1, 0.14, mast, m.steel, 0, mast / 2, 0, 0, 0, 0, 8); k.C(base, 0.22, 0.26, 0.14, m.dark, 0, 0.07, 0, 0, 0, 0, 10);
      const hd = grp(base, 0, mast * s, 0);
      k.C(hd, 0.16, 0.16, 0.18, m.dark, 0, 0.09, 0, 0, 0, 0, 8);
      const d = put(hd, dishG(r * s), m.steel, 0, (0.2 + r * 0.55) * s, -0.05 * s); d.rotation.x = 0.3;
      k.B(hd, 0.12, r * 0.9, 0.12, m.dark, 0, 0.2 + r * 0.3, 0.02);
      for (const sx of [-1, 1]) k.R(hd, [sx * r * 0.7, 0.2 + r * 0.55, 0.12 * r], [0, 0.2 + r * 0.72, r * 0.85], 0.022, m.dark, 4);
      k.R(hd, [0, 0.2 + r * 0.05, 0.1 * r], [0, 0.2 + r * 0.72, r * 0.85], 0.022, m.dark, 4);
      k.C(hd, 0.07, 0.05, 0.16, M.glowM, 0, 0.2 + r * 0.74, r * 0.88, HP, 0, 0, 6);
      M.dish.push({ obj: hd, sp });
      return hd;
    },
    // 센서 묶음: 상자 + 렌즈 셋(발광) + 짧은 안테나 둘. ry 로 돌린다 (앞 = -Z)
    sensor(p, x, y, z, ry = 0, sz = 1) {
      const g = st(grp(p, x * s, y * s, z * s)); g.rotation.y = ry; g.scale.setScalar(sz);
      if (M.org) { for (let i = 0; i < 3; i++) k.Sp(g, 0.16 - i * 0.03, M.glowM, (i - 1) * 0.32, 0.05 * (i % 2), -0.1, 8); return g; }
      k.B(g, 1.0, 0.5, 0.7, m.dark, 0, 0, 0); k.B(g, 1.06, 0.1, 0.76, m.steel, 0, 0.27, 0);
      for (const [lx, ly, lr] of [[-0.28, 0.02, 0.15], [0.12, 0.06, 0.11], [0.34, -0.1, 0.07]]) { k.C(g, lr * 1.3, lr * 1.3, 0.14, m.steel, lx, ly, -0.38, HP, 0, 0, 8); k.C(g, lr, lr, 0.05, M.glowM, lx, ly, -0.46, HP, 0, 0, 8); }
      k.R(g, [0.36, 0.3, 0.2], [0.42, 1.0, 0.24], 0.02, m.rub, 4); k.R(g, [-0.36, 0.3, 0.24], [-0.4, 0.75, 0.3], 0.02, m.rub, 4);
      return g;
    },
    // 도장: 칸 이름, 크기 w×h, 위치, 면 방향(nrm) 또는 회전
    decal(p, cell, w, h, x, y, z, nrm = "+z", spin = 0, ord) {
      if (M.org) return null;
      const me = new THREE.Mesh(decalG(DCELL[cell], w * s, h * s), dm); me.position.set(x * s, y * s, z * s);
      if (Array.isArray(nrm)) me.rotation.set(nrm[0], nrm[1], nrm[2], ord || "XYZ");
      else { const R = { "+z": [0, 0, 0], "-z": [0, Math.PI, 0], "+x": [0, HP, 0], "-x": [0, -HP, 0], "+y": [-HP, 0, 0], "-y": [HP, 0, 0] }[nrm]; me.rotation.set(R[0], R[1], 0); if (spin) me.rotateZ(spin); }
      p.add(me); return me;
    },
    // 화염 묶음: 같은 높이(축 값)에 놓인 분사구들 → 묶음 하나가 축 방향으로만 천천히 늘었다 줄었다 한다
    flames(p, axis, at, pts, r, len) {
      const g = grp(p, (axis === "x" ? at : 0) * s, (axis === "y" ? at : 0) * s, (axis === "z" ? at : 0) * s);
      const sgn = len < 0 ? -1 : 1, L = Math.abs(len);
      for (const q of pts) {
        for (const [kr, kl] of [[1, 1], [0.55, 1.35]]) {   // 바깥 불꽃 + 안쪽 심
          const me = new THREE.Mesh(flameG(r * kr * s), kl > 1 ? M.flameM2 : M.flameM);
          me.position.set((axis === "x" ? 0 : q[0]) * s, (axis === "y" ? 0 : axis === "x" ? q[0] : q[1]) * s, (axis === "z" ? 0 : q[1]) * s);
          me.scale.set(1, L * kl * s, 1);
          if (axis === "y") me.rotation.x = sgn > 0 ? 0 : Math.PI; else if (axis === "z") me.rotation.x = sgn > 0 ? HP : -HP; else me.rotation.z = sgn > 0 ? -HP : HP;
          me.renderOrder = 4; g.add(me);
        }
      }
      M.flames.push({ obj: g, axis, ph: M.flames.length * 1.7 });
      M.fxMesh.push(g);
      return g;
    },
    // 연기 자리 (피해): th 이 피해 정도(0~1)를 넘으면 연기가 피어오른다
    smoke(p, x, y, z, th = 0.34, r = 0.6) { const an = new THREE.Object3D(); an.position.set(x * s, y * s, z * s); p.add(an); M.smk.push({ obj: an, kind: "dmg", th, r: r * s }); return an; },
    // 피해 묶음: ph 단계가 되면 보인다 (그을음·열 균열·찢긴 판). 움직이는 마디라 단계 전에는 그리지 않는다
    dmg(p, ph) { const g = grp(p, 0, 0, 0); g.visible = false; M.dmgShow.push({ obj: g, ph }); return g; },
    // 열 균열: 지그재그 금(hotM) — nrm 면에 붙는다
    crack(p, x, y, z, size, nrm = "+y", seed = 1) {
      let sd = seed * 7919 + 13; const R = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
      const g = st(grp(p, x * s, y * s, z * s));
      const R0 = { "+y": [0, 0, 0], "-y": [Math.PI, 0, 0], "+x": [0, 0, -HP], "-x": [0, 0, HP], "+z": [HP, 0, 0], "-z": [-HP, 0, 0] }[nrm]; g.rotation.set(R0[0], R0[1], R0[2]);
      let u = 0, v = 0, a = R() * 6.28;
      for (let i = 0; i < 7; i++) {
        const L = size * (0.2 + R() * 0.22); a += (R() - 0.5) * 1.5;
        k.B(g, L, 0.06, 0.08 + R() * 0.05, M.hotM, u + Math.cos(a) * L / 2, 0.02, v + Math.sin(a) * L / 2, 0, -a, 0);
        u += Math.cos(a) * L; v += Math.sin(a) * L; if (i === 3) { u = v = 0; a += Math.PI; }
      }
      return g;
    },
    // 그을음 얼룩: 얇은 검은 판 (nrm 면 위)
    scorch(p, x, y, z, w, d, nrm = "+y") {
      const R0 = { "+y": [0, 0, 0], "-y": [Math.PI, 0, 0], "+x": [0, 0, -HP], "-x": [0, 0, HP], "+z": [HP, 0, 0], "-z": [-HP, 0, 0] }[nrm];
      k.B(p, w, 0.05, d, m.soot, x, y, z, R0[0], 0.4, R0[2]); k.B(p, w * 0.6, 0.06, d * 0.7, m.soot, x, y, z, R0[0], -0.5, R0[2]);
    },
    // 찢긴 구멍: 검은 바탕 + 안쪽 열기 + 뒤틀린 판 조각
    breach(p, x, y, z, r, nrm = "+y", seed = 2) {
      const R0 = { "+y": [0, 0, 0], "-y": [Math.PI, 0, 0], "+x": [0, 0, -HP], "-x": [0, 0, HP], "+z": [HP, 0, 0], "-z": [-HP, 0, 0] }[nrm];
      const g = st(grp(p, x * s, y * s, z * s)); g.rotation.set(R0[0], R0[1], R0[2]);
      k.C(g, r, r * 0.9, 0.08, m.soot, 0, 0.01, 0, 0, 0, 0, 9); k.C(g, r * 0.62, r * 0.5, 0.1, M.hotM, 0, 0.03, 0, 0, 0, 0, 8);
      for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2 + seed; k.B(g, r * 0.5, 0.06, r * 0.28, m.body, Math.cos(a) * r * 0.9, 0.12, Math.sin(a) * r * 0.9, Math.sin(a) * 0.7, -a, Math.cos(a) * 0.7); }
      return g;
    },
    // 드러날 내부: 장갑판 밑에 깔아 둔다 (판이 떨어지면 보인다) — 관 + 열기 코일
    guts(p, x, y, z, w, d, nrm = "+y", n = 3) {
      const R0 = { "+y": [0, 0, 0], "-y": [Math.PI, 0, 0], "+x": [0, 0, -HP], "-x": [0, 0, HP], "+z": [HP, 0, 0], "-z": [-HP, 0, 0] }[nrm];
      const g = st(grp(p, x * s, y * s, z * s)); g.rotation.set(R0[0], R0[1], R0[2]);
      k.B(g, w, 0.08, d, m.rub, 0, 0, 0);
      for (let i = 0; i < n; i++) { const u = -w / 2 + (i + 0.5) * (w / n); k.C(g, 0.13, 0.13, d * 0.9, M.hotM, u, 0.12, 0, HP, 0, 0, 6); k.C(g, 0.08, 0.08, d * 0.92, m.steel, u + w / n * 0.35, 0.14, 0, HP, 0, 0, 6); }
      for (let j = 0; j < 3; j++) k.B(g, w * 0.94, 0.1, 0.12, m.dark, 0, 0.2, -d / 2 + (j + 0.5) * (d / 3));
      return g;
    },
    // 사다리(크기 가늠): 두 기둥 + 가로대 — (x,y,z) 에서 위로 h, nrm 면에 붙는다
    ladder(p, x, y, z, h, nrm = "+z") {
      if (M.org) return;
      const ry = { "+z": 0, "-z": Math.PI, "+x": HP, "-x": -HP }[nrm], g = st(grp(p, x * s, y * s, z * s)); g.rotation.y = ry;
      for (const sx of [-1, 1]) k.B(g, 0.06, h, 0.06, m.steel, sx * 0.24, h / 2, 0.1);
      for (let i = 0; i < Math.floor(h / 0.32); i++) k.B(g, 0.48, 0.04, 0.04, m.steel, 0, 0.2 + i * 0.32, 0.1);
    },
    // 점검 해치 + 손잡이 (윗면)
    hatch(p, x, y, z, r = 0.45) {
      if (M.org) return;
      k.C(p, r, r * 1.05, 0.12, m.steel, x, y + 0.06, z, 0, 0, 0, 10); k.C(p, r * 0.8, r * 0.8, 0.14, m.dark, x, y + 0.08, z, 0, 0, 0, 10);
      k.R(p, [x - r * 0.4, y + 0.16, z], [x + r * 0.4, y + 0.16, z], 0.03, m.lite, 4);
    },
    // 생체 숨 주머니(에일): 천천히 부풀었다 줄어든다
    sac(p, x, y, z, r, mm) { const g = grp(p, x * s, y * s, z * s); k.Sp(g, r, mm || M.glowM, 0, 0, 0, 10); M.breath.push({ obj: g, amp: 0.08, rate: 1.1 + M.breath.length * 0.23 }); return g; },
  };
  return H;
}

// 동적 피스톤 막대: 통(a, 부모 기준)에서 다른 마디의 점(b, 그 마디 기준)까지 매 프레임 늘었다 줄었다 한다
function rod(M, parent, a, other, b, r) {
  const me = new THREE.Mesh(cylG(r, r, 1, 8), M.m.steel.mat); me.userData.keep = true; me.castShadow = true;
  me.geometry = rodG(r);   // 정점 색(강철) 구운 막대
  parent.add(me); M.rods.push({ me, a: new THREE.Vector3(...a), other, b: new THREE.Vector3(...b) });
  return me;
}
const gl0 = (M) => M.glowM;
const rodG = (r) => geo(`rod${r.toFixed(3)}`, () => bake([[cylGeo(r, r, 1, 8), [0, 0, 0], [0, 0, 0], ROD_C]]));
const ROD_C = new THREE.Color(0xc8ccd2);

// ── 원형별 2차 세부 ──
const HERO = {
  strider(M, s, H) {
    const { k, m } = H, body = M.body, head = M.turret, gl = M.glowM;
    if (!M.org) {
      for (const x of [-1, 1]) {
        H.riv(body, [x * 3.42, 1.33, -3.3], [x * 3.42, 1.33, 3.3], 15, "+y");
        H.riv(body, [x * 3.53, -0.95, -3.4], [x * 3.53, -0.95, 3.5], 13, x > 0 ? "+x" : "-x");
        H.riv(body, [x * 3.53, 0.95, -2.9], [x * 3.53, 0.95, 3.4], 11, x > 0 ? "+x" : "-x", 0.06);
        // 배기 굴뚝(뒤 모서리) + 받침 띠
        H.stack(body, x * 2.65, -0.3, 4.72, 0.32, 2.7, x * -0.06);
        k.B(body, 0.9, 0.24, 0.5, m.steel, x * 2.65, 1.0, 4.62); k.B(body, 0.9, 0.24, 0.5, m.steel, x * 2.65, 0.1, 4.62);
        // 다리 호스: 몸 밑 → 엉덩 관절
        for (const z of [-1, 1]) H.hose(body, [[x * 2.3, -1.25, z * 2.3], [x * 2.9, -1.75, z * 2.85], [x * 3.25, -1.15, z * 3.2]], 0.13);
        // 옆 장갑 밑 내부(2단계에 드러난다)
        H.guts(body, x * 3.52, 0.0, 0.6, 1.6, 5.4, x > 0 ? "+x" : "-x", 3);
        // 머리 옆 번호 · 배기 경고
        H.decal(head, x > 0 ? "n07" : "n13", 0.9, 0.9, x * 2.04, -0.35, -0.1, x > 0 ? "+x" : "-x");
        H.decal(body, "warn", 0.7, 0.7, x * 1.55, 0.05, 4.53, "+z");
        H.fan(body, x * 3.0, 1.36, 2.6, 0.42, "y", 4 + x);
        H.smoke(body, x * 3.5, 0.6, 1.2, 0.34 + (x > 0 ? 0 : 0.3), 0.9);
      }
      H.guts(body, 0, 1.32, -1.6, 5.6, 3.0, "+y", 4);   // 앞 윗장갑 밑
      H.decal(body, "haz", 3.2, 0.42, 0, -0.62, -4.62, [-0.45, Math.PI, 0]);
      H.decal(body, "chev", 1.6, 0.8, 0, 1.335, 4.1, "+y");
      H.decal(head, "haz", 2.4, 0.3, 0, -0.98, -1.46, "-z");
      H.riv(head, [-1.4, 0.1, -1.63], [1.4, 0.1, -1.63], 9, "-z", 0.06);
      H.dish(head, 1.05, 0.97, 0.55, 0.42, 0.55, 0.8);
      H.sensor(head, 0, 1.18, -0.55, 0, 0.7);
      H.hatch(head, -0.5, 0.98, 0.5, 0.36);
      H.hose(head, [[-1.2, -0.9, 0.6], [-1.65, -0.7, 1.0], [-1.25, 0.1, 1.15]], 0.1);
      H.hose(head, [[1.2, -0.9, 0.6], [1.65, -0.7, 1.0], [1.25, 0.1, 1.15]], 0.1);
      // 머리 겹 장갑: 이마 덮개(앞으로 튀어나온 차양) + 볼 장갑 두 겹 + 정수리 능선
      k.T(head, 3.5, 1.0, 3.1, 0.5, 0.3, m.trim, 0, 1.08, -1.25, 0.18, 0, 0);
      k.B(head, 0.3, 0.16, 2.0, m.dark, 0, 1.1, 0.2);
      for (const x of [-1, 1]) { k.T(head, 0.28, 1.6, 0.2, 1.0, 1.0, m.trim, x * 2.18, -0.3, -0.5, 0, 0, x * 0.1); k.B(head, 0.14, 0.7, 1.1, m.steel, x * 2.34, -0.25, -0.5); H.riv(head, [x * 2.33, -0.65, -1.1], [x * 2.33, -0.65, 0.1], 4, x > 0 ? "+x" : "-x", 0.05); }
      // 몸통 옆 겹 장갑(옆판 아래 치마) + 앞 견인 갈고리 + 등 도관 셋
      for (const x of [-1, 1]) {
        for (let i = 0; i < 4; i++) { k.B(body, 0.3, 0.7, 1.55, i % 2 ? m.trim : m.body, x * 3.62, -1.58, -2.6 + i * 1.65, 0, 0, x * -0.12); k.B(body, 0.34, 0.12, 1.6, m.steel, x * 3.64, -1.24, -2.6 + i * 1.65, 0, 0, x * -0.12); }
        k.B(body, 0.5, 0.4, 0.7, m.steel, x * 1.6, -1.3, -4.5); k.C(body, 0.18, 0.18, 0.8, m.dark, x * 1.6, -1.35, -4.8, 0, 0, HP, 8);
      }
      for (let i = -1; i <= 1; i++) { k.C(body, 0.12, 0.12, 2.0, m.rub, i * 0.45, 1.36, 0.6, HP, 0, 0, 6); }
      k.B(body, 1.8, 0.14, 0.3, m.steel, 0, 1.4, -0.5); k.B(body, 1.8, 0.14, 0.3, m.steel, 0, 1.4, 1.7);
    } else {
      for (const x of [-1, 1]) { H.hose(body, [[x * 2.0, 0.9, -2.8], [x * 3.2, 0.4, -0.4], [x * 3.1, 0.7, 2.4]], 0.16); for (let i = 0; i < 3; i++) H.sac(body, x * (2.2 - i * 0.3), 1.0 + i * 0.1, -1.6 + i * 1.6, 0.35); H.smoke(body, x * 2.8, 0.6, 1.0, 0.34 + (x > 0 ? 0 : 0.3), 0.9); }
    }
    // 다리: 무릎 피스톤 (허벅지 통 → 정강이 막대) + 무릎 호스
    for (const L of M.legs) {
      const x = L.x;
      // 엉덩 관절 덮개(겹판) + 발가락 발톱
      if (!M.org) { k.T(L.hip, 1.6, 1.5, 1.1, 1.2, 0.5, m.trim, x * 0.1, 0.75, 0, 0, 0, 0); }
      k.C(L.up, 0.22, 0.22, 1.4, m.steel, -x * 0.62, -2.2, 0.62, 0, 0, x * 0.1, 8); k.C(L.up, 0.28, 0.28, 0.24, m.dark, -x * 0.62, -1.5, 0.62, 0, 0, 0, 8);
      rod(M, L.up, [-x * 0.66 * s, -2.75 * s, 0.62 * s], L.lo, [-x * 0.28 * s, -1.2 * s, 0.62 * s], 0.11 * s);
      k.C(L.lo, 0.2, 0.2, 0.3, m.steel, -x * 0.28, -1.2, 0.62, 0, 0, 0, 8);
      if (!M.org) H.riv(L.lo, [0, -0.9, -0.49], [0, -3.0, -0.31], 5, "-z", 0.06);
    }
    // 피해: 2단계(그을음·열 균열) · 3단계(찢긴 구멍·안테나 꺾임)
    const d2 = H.dmg(body, 2), d3 = H.dmg(body, 3), h3 = H.dmg(head, 3);
    H.scorch(d2, 1.2, 1.33, -1.8, 1.6, 1.2); H.scorch(d2, -1.6, 1.33, 1.4, 1.2, 1.0); H.crack(d2, -1.0, 1.36, -2.2, 1.8, "+y", 3); H.crack(d2, 1.6, 1.36, 1.8, 1.6, "+y", 5);
    H.breach(d3, 3.56, 0.2, -1.2, 0.55, "+x", 1); H.breach(d3, -3.56, -0.2, 2.0, 0.6, "-x", 4); H.crack(d3, 0, -0.2, -4.4, 1.4, "-z", 7);
    H.breach(h3, -1.66, 0.4, -0.6, 0.3, "-x", 2); H.scorch(h3, 0.4, 0.98, -0.2, 1.0, 0.8);
    H.smoke(body, 0, 1.4, -0.6, 0.15, 1.1); H.smoke(body, 0.8, -1.0, 3.6, 0.6, 0.7);
  },
  crawler(M, s, H) {
    const { k, m } = H, base = M.body, tur = M.turret;
    if (!M.org) {
      for (const x of [-1, 1]) {
        H.riv(base, [x * 3.42, 4.22, -3.2], [x * 3.42, 4.22, 4.4], 16, "+y");
        H.riv(base, [x * 3.53, 2.0, -4.8], [x * 3.53, 2.0, 4.8], 15, x > 0 ? "+x" : "-x", 0.07);
        H.stack(base, x * 3.95, 2.7, 4.3, 0.34, 3.4, x * 0.04);
        k.B(base, 0.3, 1.6, 0.3, m.steel, x * 3.6, 3.6, 4.3, 0, 0, x * 0.3);
        H.hose(base, [[x * 2.7, 4.25, -2.4], [x * 3.4, 3.9, -1.4], [x * 3.62, 3.0, -0.6]], 0.13);
        H.guts(base, x * 3.52, 2.9, 0, 1.7, 4.4, x > 0 ? "+x" : "-x", 3);
        H.fan(base, x * 1.5, 4.25, 3.8, 0.78, "y", 3.2 + x * 0.6);
        H.decal(tur, x > 0 ? "n42" : "n88", 1.0, 1.0, x * 2.985, 0.55, 0.6, x > 0 ? "+x" : "-x");
        H.decal(base, "chev", 1.2, 0.6, x * 1.2, 3.35, 5.18, "+z");
        H.riv(tur, [x * 2.2, 1.99, -1.4], [x * 1.95, 1.99, 2.1], 8, "+y", 0.065);
        H.smoke(base, x * 3.4, 3.4, 1.6, 0.34 + (x > 0 ? 0.3 : 0), 1.0);
      }
      H.rivRing(tur, [0, 0.07, 0], 2.95, 18, "y", "+y");
      H.hatch(tur, 0.9, 1.98, 0.9, 0.5); H.hatch(tur, -0.4, 1.98, -0.6, 0.42);
      H.ladder(base, 2.0, 1.9, 5.22, 2.2, "+z"); H.ladder(base, -3.56, 2.0, -2.4, 2.0, "-x");
      H.decal(tur, "warn", 0.8, 0.8, 0, 0.75, 3.565, "+z");
      H.decal(base, "haz", 4.6, 0.5, 0, 3.75, -5.36, [-0.62, Math.PI, 0]);
      H.dish(tur, -1.5, 1.98, 1.5, 0.55, 0.8, 0.7);
      H.sensor(tur, 1.6, 2.15, -1.0, 0, 0.8);
      H.guts(tur, 0, 1.92, 0.6, 4.2, 2.6, "+y", 4);
    } else {
      for (const x of [-1, 1]) { H.hose(base, [[x * 2.0, 4.2, -3.0], [x * 3.4, 3.2, 0], [x * 2.2, 4.2, 3.0]], 0.2); for (let i = 0; i < 3; i++) H.sac(base, x * 3.2, 3.6, -1.8 + i * 1.8, 0.4); H.smoke(base, x * 3.0, 3.6, 1.0, 0.34 + (x > 0 ? 0.3 : 0), 1); }
    }
    const d2 = H.dmg(base, 2), d3 = H.dmg(base, 3), t3 = H.dmg(tur, 3);
    H.scorch(d2, 1.6, 4.22, -1.8, 1.8, 1.4); H.crack(d2, -1.8, 4.25, -2.4, 2.0, "+y", 3); H.crack(d2, 0, 3.4, -5.0, 1.6, "-z", 9);
    H.breach(d3, 3.55, 3.4, -2.6, 0.6, "+x", 1); H.breach(d3, -3.55, 2.6, 2.4, 0.7, "-x", 3); H.scorch(d3, -1.0, 4.22, 1.2, 1.4, 1.2);
    H.breach(t3, 1.4, 1.2, -1.8, 0.4, "-z", 5); H.crack(t3, -1.2, 1.99, -0.8, 1.6, "+y", 4);
    H.smoke(tur, 0, 2.0, 0.6, 0.15, 1.2); H.smoke(base, 0, 4.3, 3.8, 0.55, 1.0);
  },
  warden(M, s, H) {
    const { k, m } = H, body = M.body;
    if (!M.org) {
      H.rivRing(body, [0, 1.25, 0], 5.95, 40, "y", "+y", 0.08);
      H.rivRing(body, [0, -1.33, 0], 5.6, 36, "y", "-y", 0.08);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + 0.78, c = Math.cos(a), sn = Math.sin(a);
        k.V(body, 1.2, 0.5, 3, m.dark, m.steel, c * 5.25, 1.75, sn * 5.25, HP - a + Math.PI / 2);    // 경사면 환기구
        k.R(body, [c * 1.4, -4.6, sn * 1.4], [c * 4.3, -1.9, sn * 4.3], 0.11, m.rub, 6);              // 아래 도관
        if (i % 2 === 0) H.decal(body, ["n07", "n21", "n42"][i / 2], 0.8, 0.8, c * 6.92, -0.1, sn * 6.92, [0, Math.atan2(c, sn), 0]);
        else H.decal(body, "hazR", 1.3, 0.3, c * 6.88, 0.45, sn * 6.88, [-0.35, Math.atan2(c, sn), 0], "YXZ");
      }
      H.dish(body, 0, 2.85, 3.8, 0.7, 0.9, 0.5);
      H.sensor(body, 2.6, 3.0, -2.6, 0.6, 0.9); H.sensor(body, -2.6, 3.0, -2.6, -0.6, 0.9);
      for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + 0.78; H.guts(body, Math.cos(a) * 3.3, 2.72, Math.sin(a) * 3.3, 2.6, 1.8, "+y", 3).rotation.y = -a; }
    } else {
      for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + 0.5; H.sac(body, Math.cos(a) * 4.6, 1.6, Math.sin(a) * 4.6, 0.45); H.hose(body, [[Math.cos(a) * 1.2, -4.8, Math.sin(a) * 1.2], [Math.cos(a) * 3.6, -2.8, Math.sin(a) * 3.6], [Math.cos(a) * 5.8, -1.2, Math.sin(a) * 5.8]], 0.18); }
    }
    // 부양 추진 화염: 추진기 셋(아래로)
    const tp = []; for (let i = 0; i < 12; i += 4) { const a = (i / 12) * Math.PI * 2 + 0.26; tp.push([Math.cos(a) * 4.4, Math.sin(a) * 4.4]); }
    H.flames(body, "y", -2.95, tp, 0.5, -2.2);
    const d2 = H.dmg(body, 2), d3 = H.dmg(body, 3);
    H.scorch(d2, 4.4, 1.5, 1.4, 1.8, 1.2); H.crack(d2, -3.8, 1.7, 2.2, 2.0, "+y", 2); H.crack(d2, 2.0, 2.9, -2.6, 1.6, "+y", 6);
    H.breach(d3, 6.75, 0.2, -1.4, 0.6, "+x", 1); H.breach(d3, -6.7, -0.3, 1.8, 0.65, "-x", 3); H.breach(d3, 1.0, -3.2, 3.0, 0.7, "-y", 2);
    H.smoke(body, 4.5, 1.6, 1.6, 0.34, 1.1); H.smoke(body, -4.0, 1.6, -2.4, 0.5, 1.1); H.smoke(body, 0, 2.8, 4.2, 0.7, 1.0);
  },
  raptor(M, s, H) {
    const { k, m } = H, body = M.body;
    if (!M.org) {
      for (const x of [-1, 1]) {
        H.riv(body, [x * 1.5, 0.82, -3.6], [x * 1.5, 0.82, 3.0], 13, "+y", 0.06);
        H.riv(body, [x * 1.63, -0.3, -3.8], [x * 1.63, -0.3, 3.6], 13, x > 0 ? "+x" : "-x", 0.06);
        // 흡입구 압축기 면 (안쪽 날개 판)
        k.C(body, 0.62, 0.62, 0.06, m.rub, x * 1.85, -0.1, -2.75, HP, 0, 0, 12);
        for (let i = 0; i < 6; i++) k.B(body, 0.08, 1.1, 0.04, m.steel, x * 1.85, -0.1, -2.72, 0, 0, i * 0.52);
        H.decal(body, x > 0 ? "n21" : "n07", 0.8, 0.8, x * (1.1 + 0.389) + 0.921 * x * 0.135, 0.7 + 0.921 - 0.389 * 0.135, 3.45, [0, x * HP, x * -0.4], "ZYX");
        H.decal(body, "warn", 0.5, 0.5, x * 1.62, 0.25, -1.9, x > 0 ? "+x" : "-x");
        H.hose(body, [[x * 1.4, -0.8, 1.6], [x * 1.7, -0.95, 2.6], [x * 1.0, -0.8, 3.5]], 0.09);
        H.smoke(body, x * 2.2, 0.2, 0.8, 0.34 + (x > 0 ? 0.3 : 0), 0.8);
      }
      H.decal(body, "chev", 1.2, 0.6, 0, 0.815, 3.0, "+y");
      H.decal(body, "hazR", 1.4, 0.24, 0, -0.81, -1.2, "-y");
      H.sensor(body, 0, 0.6, -4.4, 0, 0.55);
      H.guts(body, 0, 0.8, 1.0, 2.6, 3.0, "+y", 3);
      H.guts(body, 0, -0.8, -0.8, 1.8, 1.8, "-y", 2);
    } else {
      for (const x of [-1, 1]) { H.hose(body, [[x * 0.6, 0.9, -4.0], [x * 1.6, 0.6, 0], [x * 0.9, 0.7, 3.8]], 0.12); H.sac(body, x * 1.4, 0.6, -1.0, 0.3); H.sac(body, x * 1.2, 0.5, 1.6, 0.26); H.smoke(body, x * 1.6, 0.3, 0.6, 0.34 + (x > 0 ? 0.3 : 0), 0.8); }
    }
    // 실루엣 겹: 앞 귀날개(카나드) · 배 밑 지느러미 · 동체 옆 능선 · 등 위 공기 흡입 혹
    for (const x of [-1, 1]) {
      k.W(body, [[0, -0.5], [x * 1.7, 0.2], [x * 1.8, 0.6], [0, 0.6]], 0.1, m.trim, x * 1.0, 0.35, -4.4, 0, 0, x * 0.1);
      k.P(body, [[0, 0], [1.6, 0], [2.0, -1.1], [1.2, -1.1]], 0.14, m.dark, x * 0.75, -0.8, 2.4, 0, 0, x * 0.35, 0.04);
      k.B(body, 0.14, 0.2, 6.6, m.steel, x * 1.62, 0.5, -0.4);
    }
    k.T(body, 1.1, 2.2, 0.7, 1.6, 0.4, m.dark, 0, 0.98, 3.0); k.B(body, 0.9, 0.08, 0.12, M.hotM, 0, 1.0, 4.08);
    H.flames(body, "z", 5.45, [[-0.9, 0], [0.9, 0]], 0.42, 2.6);
    const d2 = H.dmg(body, 2), d3 = H.dmg(body, 3);
    H.scorch(d2, 0.6, 0.83, -0.6, 1.0, 1.4); H.crack(d2, -0.5, 0.84, 2.4, 1.4, "+y", 3);
    H.breach(d3, 1.62, 0.1, 0.6, 0.45, "+x", 2); H.breach(d3, -1.62, -0.2, -1.2, 0.4, "-x", 5); H.crack(d3, 0, -0.82, 1.6, 1.4, "-y", 4);
    H.smoke(body, 0, 0.9, 2.0, 0.15, 0.9);
  },
  spider(M, s, H) {
    const { k, m } = H, body = M.body, head = M.turret;
    if (!M.org) {
      for (const x of [-1, 1]) {
        H.riv(body, [x * 1.3, 0.72, -2.2], [x * 1.3, 0.72, -0.2], 6, "+y", 0.06);
        H.hose(body, [[x * 1.2, 0.5, -0.4], [x * 1.9, 0.9, 0.5], [x * 2.1, 0.6, 1.6]], 0.11);
        H.stack(body, x * 1.0, 0.9, 3.6, 0.2, 0.9, x * 0.3);
        H.decal(body, "haz", 1.1, 0.3, x * 0.65, -0.8, -2.31, "-z");
        H.smoke(body, x * 1.6, 0.6, 0.8, 0.34 + (x > 0 ? 0.3 : 0), 0.7);
      }
      H.decal(body, "warn", 0.6, 0.6, 0, 0.1, -1.95, [0.6, Math.PI, 0], "YXZ");
      H.guts(body, 0, 0.72, -1.2, 2.4, 2.0, "+y", 3); H.guts(body, 0, 1.25, 1.4, 2.6, 1.8, "+y", 3);
      H.sensor(head, 0, 0.62, 0.1, 0, 0.55);
      for (const x of [-1, 1]) k.R(head, [x * 0.5, 0.5, -0.4], [x * 0.9, 1.4, -1.6], 0.025, m.rub, 4);   // 더듬이
    } else { for (const x of [-1, 1]) { H.sac(body, x * 1.4, 0.9, 1.0, 0.32); H.sac(body, x * 1.0, 1.1, 2.4, 0.26); H.hose(body, [[x * 0.6, 0.6, -1.6], [x * 1.4, 1.0, 0.4], [x * 0.8, 1.2, 2.6]], 0.12); H.smoke(body, x * 1.4, 0.6, 1.0, 0.34 + (x > 0 ? 0.3 : 0), 0.7); } }
    // 다리 마디 세부: 윗마디 겉 장갑(능선) · 관절 고리 · 아랫마디 경고 띠 · 끝 발톱 — 엉덩 마디에 합쳐진다
    for (const L of M.legs) {
      const x = L.x;
      k.T(L.up, 0.5, 0.75, 0.36, 0.5, 2.2, m.trim, x * 0.28, 1.4, 0, 0, 0, x * 0.08); k.B(L.up, 0.1, 2.0, 0.2, m.steel, x * 0.42, 1.4, 0);
      k.C(L.up, 0.42, 0.42, 0.62, m.steel, 0, 2.7, 0, HP, 0, 0, 10); k.C(L.up, 0.2, 0.2, 0.66, gl0(M), 0, 2.7, 0, HP, 0, 0, 8);
      k.C(L.up, 0.36, 0.36, 0.5, m.steel, 0, 0.1, 0, HP, 0, 0, 10);
      for (let j = 0; j < 3; j++) k.B(L.lo, 0.38 - j * 0.05, 0.14, 0.32 - j * 0.04, j % 2 ? m.rub : m.hz, 0, 2.9 + j * 0.16, 0);
      k.T(L.lo, 0.16, 0.16, 0.02, 0.02, 0.8, m.steel, 0, 5.3, 0);
      if (!M.org) H.riv(L.up, [x * 0.33, 0.6, -0.24], [x * 0.24, 2.3, -0.2], 5, "-z", 0.05);
    }
    const d2 = H.dmg(body, 2), d3 = H.dmg(body, 3);
    H.scorch(d2, 0.6, 0.72, -1.4, 1.0, 0.9); H.crack(d2, -0.6, 0.74, -0.8, 1.2, "+y", 3);
    H.breach(d3, 1.7, 0.5, 1.6, 0.45, "+x", 2); H.breach(d3, -1.5, 0.9, 2.4, 0.4, "-x", 6);
    H.smoke(body, 0, 1.5, 1.6, 0.15, 0.8);
  },
  borer(M, s, H) {
    const { k, m } = H, base = M.body, tur = M.turret;
    if (!M.org) {
      for (const x of [-1, 1]) {
        H.riv(base, [x * 2.22, 4.72, -3.1], [x * 2.22, 4.72, 4.8], 14, "+y", 0.065);
        H.stack(base, x * 1.75, 4.7, 4.65, 0.28, 2.3, x * 0.08);
        H.hose(base, [[x * 1.9, 3.9, -3.3], [x * 2.6, 3.4, -3.7], [x * 2.35, 2.9, -4.2]], 0.14);
        H.guts(base, x * 2.32, 3.2, 0.6, 1.8, 6.2, x > 0 ? "+x" : "-x", 3);
        H.decal(tur, x > 0 ? "n13" : "n42", 0.75, 0.75, x * 1.13, 0.4, 0.2, [0, x * HP, 0]);
        H.decal(base, "chev", 0.9, 0.5, x * 1.65, 2.4, 5.81, "+z");
        H.smoke(base, x * 2.3, 3.8, 0.0, 0.34 + (x > 0 ? 0.3 : 0), 0.9);
      }
      H.rivRing(base, [0, 2.8, -4.37], 2.7, 18, "z", "-z", 0.08);
      H.ladder(base, -1.0, 1.9, 5.82, 2.6, "+z"); H.hatch(base, 1.1, 4.72, -1.8, 0.42);
      H.decal(base, "warn", 0.7, 0.7, 0, 3.9, 5.81, "+z");
      H.dish(tur, 0.85, 1.2, 0.55, 0.38, 0.5, 1.0);
      H.guts(base, 0, 4.72, 2.2, 4.0, 3.4, "+y", 4);
      // 드릴 뿌리 톱니 고리: 머리와 반대로 돈다
      const tg = grp(base, 0, 2.8 * s, -4.45 * s);
      k.C(tg, 2.45, 2.45, 0.3, m.dark, 0, 0, 0, HP, 0, 0, 14);
      for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; k.B(tg, 0.36, 0.5, 0.42, m.steel, Math.cos(a) * 2.5, Math.sin(a) * 2.5, -0.05, 0, 0, a); }
      M.spinZ.push({ obj: tg, sp: -1.4 });
    } else { for (const x of [-1, 1]) { H.hose(base, [[x * 1.6, 4.7, -3.0], [x * 2.4, 3.6, 1.0], [x * 1.4, 4.7, 4.6]], 0.16); H.sac(base, x * 1.6, 4.9, 1.4, 0.36); H.sac(base, x * 1.4, 4.9, 3.6, 0.3); H.smoke(base, x * 2.0, 4.0, 0.4, 0.34 + (x > 0 ? 0.3 : 0), 0.9); } }
    const d2 = H.dmg(base, 2), d3 = H.dmg(base, 3);
    H.scorch(d2, 1.0, 4.72, -2.0, 1.4, 1.1); H.crack(d2, -0.8, 4.74, -1.4, 1.6, "+y", 3);
    H.breach(d3, 2.33, 3.8, -2.6, 0.5, "+x", 1); H.breach(d3, -2.33, 2.9, 3.2, 0.55, "-x", 4); H.crack(d3, 0, 2.4, 5.82, 1.4, "+z", 8);
    H.smoke(base, 0, 4.8, 2.4, 0.15, 1.0); H.smoke(base, 0, 3.4, 6.0, 0.6, 0.8);
  },
  hive(M, s, H) {
    const { k, m } = H, body = M.body;
    if (!M.org) {
      H.rivRing(body, [0, 1.12, 0], 4.05, 30, "y", "+y", 0.07);
      H.rivRing(body, [0, -0.86, 0], 4.62, 30, "y", "+y", 0.07);
      for (let i = 0; i < 6; i += 3) { const a = (i / 6) * Math.PI * 2 + 0.52; H.decal(body, i ? "n88" : "n13", 0.7, 0.7, Math.cos(a) * 4.0, -0.25, Math.sin(a) * 4.0, [0, Math.atan2(Math.cos(a), Math.sin(a)), 0]); }
      for (let i = 1; i < 6; i += 2) { const a = (i / 6) * Math.PI * 2 + 0.52; H.decal(body, "hazR", 1.2, 0.26, Math.cos(a) * 4.02, 0.55, Math.sin(a) * 4.02, [0, Math.atan2(Math.cos(a), Math.sin(a)), 0]); }
      H.dish(body, 1.6, 2.2, 1.7, 0.55, 0.6, 0.7);
      H.fan(body, Math.cos(1.35) * 2.25, 2.22, Math.sin(1.35) * 2.25, 0.5, "y", 4);
      H.fan(body, Math.cos(5.54) * 2.25, 2.22, Math.sin(5.54) * 2.25, 0.5, "y", -4);
      for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2 + 0.3; H.guts(body, Math.cos(a) * 2.5, 1.8, Math.sin(a) * 2.5, 2.4, 1.6, "+y", 3).rotation.y = -a; }
      H.sensor(body, 0, -0.1, -4.6, 0, 0.6);
    } else { for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; H.sac(body, Math.cos(a) * 3.4, 1.6, Math.sin(a) * 3.4, 0.38); } }
    const tp = []; for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2 + 1.05; tp.push([Math.cos(a) * 3.0, Math.sin(a) * 3.0]); k.L(body, [[0.42, 0], [0.5, 0.35], [0.36, 0.6]], m.steel, Math.cos(a) * 3.0, -1.05, Math.sin(a) * 3.0, Math.PI, 0, 0, 10, true); }
    H.flames(body, "y", -1.7, tp, 0.36, -1.5);
    const d2 = H.dmg(body, 2), d3 = H.dmg(body, 3);
    H.scorch(d2, 2.0, 1.15, 1.6, 1.4, 1.0); H.crack(d2, -2.4, 1.2, -0.6, 1.4, "+y", 3);
    H.breach(d3, 3.95, 0.2, 1.2, 0.5, "+x", 1); H.breach(d3, -3.6, -0.4, -1.8, 0.5, "-x", 5);
    H.smoke(body, 2.2, 1.3, 1.0, 0.34, 0.9); H.smoke(body, -2.4, 1.3, -0.8, 0.55, 0.9); H.smoke(body, 0, 2.6, 0, 0.75, 0.8);
  },
};

// 약점 받침: 고리 + 집게 넷 + 아래 받침 (정점 색 하나로 구워 덩어리 하나)
const _cradle = new Map();
function cradleG(r, steel, hz) {
  const key = `${r.toFixed(3)}|${steel.getHex()}|${hz.getHex()}`;
  let g = _cradle.get(key); if (g) return g;
  const P = [[torG(r * 1.12, r * 0.13), [0, 0, 0], [HP, 0, 0], steel], [torG(r * 1.3, r * 0.07), [0, -r * 0.18, 0], [HP, 0, 0], hz]];
  for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + 0.785, c = Math.cos(a), sn = Math.sin(a); P.push([chamferBox(r * 0.28, r * 0.7, r * 0.34), [c * r * 1.1, r * 0.05, sn * r * 1.1], [0, -a, sn * 0 + 0.35 * 0], steel]); P.push([chamferBox(r * 0.2, r * 0.14, r * 0.5), [c * r * 0.92, r * 0.42, sn * r * 0.92], [0, -a, 0], steel]); }
  _cradle.set(key, (g = bake(P)));
  return g;
}

// 다 지은 외피에 결 입히기: 아래로 향한 면은 어둡게(그늘), 위는 살짝 밝게 + 테마 날씨(눈 덮임·먼지·그을음·물때)
const WX = { ice: "frost", glass: "dust", rust: "dust", drill: "dust", crane: "grime", lava: "soot", furnace: "soot", sea: "wet", spore: "wet", neon: "grime", metro: "grime", data: "grime", military: "dust" };
const WXC = { frost: new THREE.Color(0xf4f8ff), dust: new THREE.Color(0xb89a70), soot: new THREE.Color(0x1a1512), wet: new THREE.Color(0x2a5a50), grime: new THREE.Color(0x2a2620) };
function weather(M, deco) {
  const wx = WX[deco] || (M.org ? null : "grime"), wc = wx && WXC[wx], H = M.H || 6;
  M.root.updateMatrixWorld(true);
  M.root.traverse((o) => {
    if (!o.isMesh || o.userData.keep || o.material !== M.m.skin || !o.geometry.attributes.color || o.geometry.userData.wx) return;
    const g = o.geometry, P = g.attributes.position, N = g.attributes.normal, C = g.attributes.color; g.userData.wx = true;
    _n3.getNormalMatrix(o.matrixWorld);
    for (let i = 0; i < P.count; i++) {
      _a4.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld); _b4.fromBufferAttribute(N, i).applyMatrix3(_n3).normalize();
      _cv.setRGB(C.getX(i), C.getY(i), C.getZ(i));
      const ny = _b4.y, yy = (_a4.y - (M.cy - H * 0.5)) / H;   // 0 아래 ~ 1 위
      _cv.multiplyScalar(ny < -0.35 ? 0.68 : ny > 0.6 ? 1.05 : 1);
      if (wc) {
        let f = 0;
        if (wx === "frost") f = ny > 0.55 ? 0.55 * (ny - 0.55) / 0.45 + 0.12 : 0;
        else if (wx === "dust") f = Math.max(0, 0.42 - yy * 0.6) + (ny > 0.7 ? 0.1 : 0);
        else if (wx === "soot") f = Math.max(0, 0.3 - yy * 0.4) + (ny > 0.7 ? 0.12 : 0);
        else if (wx === "wet") f = Math.max(0, 0.38 - yy * 0.7);
        else f = Math.max(0, 0.22 - yy * 0.35);
        if (f > 0) _cv.lerp(wc, Math.min(0.6, f));
      }
      C.setXYZ(i, _cv.r, _cv.g, _cv.b);
    }
    C.needsUpdate = true;
  });
}

const ARCH = { strider, crawler, warden, raptor, spider, borer, hive };
// 원형 추가 등록 (bossbodies.js — 3차 보스 원형 16종). hero: 2차 세부(선택)
export function registerArch(name, fn, hero) { ARCH[name] = fn; if (hero) HERO[name] = hero; }
export const hasArch = (name) => !!ARCH[name];

// 최종 보스 옷(FinalDress, bossdefs.js)용: 테마 장갑판(세부를 구운 덩어리) · 약점 받침 · 빛무리 재질
export function dressKit(skin) {
  const m = mats(skin);
  return {
    plate: (w, h, d, x, y, z) => { const me = new THREE.Mesh(plateG(m.plateC, w, h, d, x, y, z), m.plate); me.position.set(x, y, z); me.castShadow = true; return me; },
    cradle: (r) => { const me = new THREE.Mesh(cradleG(r, m.steel.vc, m.hz.vc), m.skin); return me; },
    halo: (r, c = 0xffe066) => { const me = new THREE.Mesh(sphG(r * 1.38, 14), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); me.renderOrder = 4; return me; },
  };
}

// arch: 원형 이름, skin: { body, dark, trim, glow, rim?, org? }, deco: 장식 이름, s: 크기
export function buildBossModel(arch, skin, deco, s = 1, q = "med") {
  const m0 = mats(skin, q);
  const glowC = new THREE.Color(skin.glow);
  const org = !!skin.org, hotC = new THREE.Color(skin.hot || (org ? skin.rim || skin.glow : 0xff6a20));
  const add = (c, op) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const M = {
    root: new THREE.Group(), plates: [], weak: [], unfold: [], legs: [], wings: [], spin: [], org,
    glowM: new THREE.MeshBasicMaterial({ color: glowC.clone().multiplyScalar(1.4) }), weakM: new THREE.MeshBasicMaterial({ color: new THREE.Color(skin.weak || 0xffe066).multiplyScalar(1.8) }),
    // 2차: 열기(드러난 내부·배기구 안 — 피해가 쌓일수록 천천히 밝아진다) · 약점 빛무리 · 분사 화염(겉·심) · 큰 공격 충전 구
    hotM: new THREE.MeshBasicMaterial({ color: hotC.clone().multiplyScalar(0.8) }), haloM: add(new THREE.Color(skin.weak || 0xffe066), 0.22),
    flameM: add(org ? glowC.clone() : new THREE.Color(0xff8a3a).lerp(glowC, 0.35), 0.5), flameM2: add(new THREE.Color(0xfff0d0).lerp(glowC, 0.25), 0.7), chgM: add(glowC.clone().multiplyScalar(1.3), 0),
    fans: [], dish: [], flames: [], smk: [], dmgShow: [], rods: [], breath: [], spinZ: [], fxMesh: [], hotBase: hotC,
    // 3차: q 품질(low·med·high) · parts 부술 수 있는 부위 · actWeak 공격 중에만 열리는 약점 · tick 원형 전용 매 프레임 움직임 · segs 마디(열차·지네)
    q, parts: [], actWeak: [], tick: null, segs: null, fac: m0.fac, hi: q === "high",
  };
  M.glowBase = glowC;
  M.m = Object.assign({}, m0, { glow: M.glowM, ice: m0.trim });
  if (deco === "ice" || deco === "glass") M.m.ice = iceMat(skin.trim);
  (ARCH[arch] || strider)(M, s);
  if (HERO[arch]) HERO[arch](M, s, heroKit(M, s));
  // 큰 공격 충전 구: 포구에 붙어 예고 동안 서서히 커지고 밝아진다 (lifeTick)
  { const cg = new THREE.Mesh(sphG(0.9 * s, 14), M.chgM); cg.visible = false; cg.userData.keep = true; cg.renderOrder = 4; M.muzzle.add(cg); M.chg = cg; M.fxMesh.push(cg); }
  const host = M.decoP || M.body;
  if (DECO[deco] && !M.plain) DECO[deco](host, M.m, s, M.top, M.hi ? curv(M, s) : null);
  // 움직이는 노드 = st() 표시가 없는 모든 그룹. 나머지(정적 부품)는 재질별로 합친다
  const anim = []; M.root.traverse((o) => { if (!o.isMesh && !o.userData.st) anim.push(o); });
  M.root.userData.anim = anim;
  mergeStatic(M.root);
  delete M.root.userData.anim;   // 복제(분신)할 때 userData 를 JSON 으로 복사하므로 순환 참조를 남기지 않는다
  weather(M, deco);
  rustify(M.root, { size: Math.max(M.H, M.R * 2), dark: org ? 0.66 : 0.6 });   // 모든 보스: 어둡고 녹슨 외피 (toon.js)
  M.dmgPh = 1;
  return M;
}
const _ice = new Map();
function iceMat(c) { let m = _ice.get(c); if (!m) _ice.set(c, (m = toonMat({ color: c, spec: 0.9, shine: 90, rim: 0.9, rimColor: 0xffffff, transparent: true, opacity: 0.85 }))); return m; }

// 단계별 빛 세기 (빛나는 재질·약점 재질): 느린 맥동(주기 2.6초) — 깜박임 없음
//  hp: 남은 체력 비율(낮을수록 약점·열기가 서서히 세진다) · charge: 큰 공격 예고 0~1 (빛이 차오른다 — 깜박임 없음)
export function glowTick(M, ph, time, hp = 1, charge = 0) {
  const dm = 1 - Math.max(0, Math.min(1, hp));
  const k = (ph === 3 ? 1.9 : ph === 2 ? 1.5 : 1.15) + 0.18 * Math.sin(time * 2.4) + 0.9 * charge;
  M.glowM.color.copy(M.glowBase).multiplyScalar(k);
  const w = 1.45 + 0.75 * dm + 0.3 * Math.sin(time * 2.4 + 1);
  M.weakM.color.setRGB(1, 0.87, 0.35).multiplyScalar(w);
  if (M.haloM) M.haloM.opacity = 0.16 + 0.14 * dm + 0.05 * Math.sin(time * 2.4 + 1);
  if (M.hotM) M.hotM.color.copy(M.hotBase).multiplyScalar(0.7 + 1.5 * dm + 0.12 * Math.sin(time * 1.3));
}

// ── 생동감·피해 단계 (보스 조종기가 매 프레임 부른다) ──
//  o: { t, ph, hp(0~1), gait, charge(0~1), fx(연기·불꽃), moving }
//  · 냉각 팬·레이더 접시·드릴 톱니가 돌고(단계가 오를수록 조금 빨라진다), 화염은 길이만 천천히 바뀐다
//  · 무릎이 걸음에 맞춰 굽고 피스톤 막대가 따라 늘었다 줄었다 한다. 에일 생체 주머니는 숨 쉬듯 부푼다
//  · 피해: 66%·33% 아래에서 그을음·균열·찢긴 구멍 묶음이 나타나고, 연기 기둥이 하나둘 늘며, 가끔 작은 불티가 튄다
const _wp = new THREE.Vector3();
export function lifeTick(M, dt, o) {
  const t = o.t, ph = o.ph || 1, hp = o.hp ?? 1, dm = 1 - Math.max(0, Math.min(1, hp)), k = ph === 3 ? 1.5 : ph === 2 ? 1.25 : 1;
  for (const f of M.fans) f.obj.rotation.y += f.sp * k * dt;
  for (const d of M.dish) d.obj.rotation.y += d.sp * dt;
  for (const z of M.spinZ) z.obj.rotation.z += z.sp * (o.drill || 1) * dt;
  for (const b of M.breath) b.obj.scale.setScalar(1 + b.amp * Math.sin(t * b.rate));
  for (const f of M.flames) {   // 길이만 천천히 (밝기는 그대로)
    const q = 1 + 0.07 * Math.sin(t * 2.3 + f.ph) + 0.04 * Math.sin(t * 3.7 + f.ph * 2) + 0.12 * (o.charge || 0);
    if (f.axis === "y") f.obj.scale.set(1, q, 1); else if (f.axis === "z") f.obj.scale.set(1, 1, q); else f.obj.scale.set(q, 1, 1);
  }
  // 무릎 굽힘 + 피스톤 막대
  for (const L of M.legs) {
    if (!L.lo || L.lz0 === undefined) continue;
    const g = Math.sin((o.gait || 0) + L.ph + 0.7);
    L.lo.rotation.z = L.lz0 - L.x * (0.16 * Math.max(0, g) + 0.03 * Math.sin(t * 1.1 + L.ph));
  }
  for (const r of M.rods) {
    r.other.updateMatrix(); _wp.copy(r.b).applyMatrix4(r.other.matrix);   // 다른 마디의 점 → 같은 부모 기준
    if (r.other.parent !== r.me.parent) { r.other.parent.updateMatrix(); _wp.applyMatrix4(r.other.parent.matrix); }
    const L = _wp.distanceTo(r.a);
    r.me.position.copy(r.a).add(_wp).multiplyScalar(0.5);
    r.me.quaternion.setFromUnitVectors(UPY, _a4.subVectors(_wp, r.a).normalize());
    r.me.scale.set(1, Math.max(0.01, L), 1);
  }
  // 충전 구: 예고 동안 서서히 커지고 밝아진다
  const c = o.charge || 0;
  if (M.chg) { M.chg.visible = c > 0.02; if (M.chg.visible) { M.chg.scale.setScalar(0.25 + 0.75 * c); M.chgM.opacity = 0.55 * c; } }
  // 피해 묶음
  if (ph !== M.dmgPh) { M.dmgPh = ph; for (const d of M.dmgShow) d.obj.visible = d.ph <= ph; }
  // 연기·불티
  const fx = o.fx; if (!fx) return;
  for (const s of M.smk) {
    let rate = 0, tone = 0.12, sz = s.r, life = 2.2;
    if (s.kind === "ex") { rate = 2.4 + dm * 4; tone = M.org ? 0.5 : 0.24 + 0.2 * (1 - dm); sz = s.r * (1.4 + dm); life = 1.8; }
    else if (dm > s.th) { const over = Math.min(1, (dm - s.th) / 0.3); rate = 5 + 9 * over; tone = 0.2 - 0.06 * over; sz = s.r * (1.5 + 1.2 * over); life = 3 + 1.2 * over; }
    if (rate <= 0 || Math.random() > rate * dt) continue;
    s.obj.getWorldPosition(_wp); if (s.kind !== "ex") _wp.y += sz * 0.4;   // 면 위에서 피어오른다 (몸 안에 묻히지 않게)
    if (M.org && s.kind !== "ex") fx.puff(_wp, M.glowBase, sz * 0.6, 1.6, 0.6);
    else fx.smoke(_wp, sz, life, tone, sz * 0.8);
    if (s.kind === "dmg" && dm > s.th + 0.15 && Math.random() < 0.06) fx.burst(_wp, 0xffc070, 4, 4, 0.45, 0.12, 9);   // 작은 불티 몇 개
  }
}

// 3차 원형(bossbodies.js)이 쓰는 도구 묶음 — 같은 재질·장갑판·약점·합치기 규칙을 그대로 쓴다
export const BMK = { plate, weakPt, st, heroKit, bake, put, grp, kit, kitQ, curv, track, latheGeo, sphG, torG, cylG, boxG, conG, octG, dodG, HP };
