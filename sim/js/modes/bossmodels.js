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
import { toonMat } from "../toon.js";
import { mergeStatic } from "../mergemodel.js";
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

// 테마 재질 (테마마다 공유). 빛나는 재질·약점 재질은 보스마다 따로 (단계별 밝기)
//  skin: 정점 색 외피 하나 — 기계 진영은 패널 무늬 + 금속 음영(하늘 반사·넓은 광택), 에일(org)은 매끈한 생체 껍질 + 테두리 빛
const MATS = new Map();
function mats(skin) {
  const key = `${skin.body}|${skin.dark}|${skin.trim}|${skin.glow}|${skin.rim || 0}`;
  let M = MATS.get(key);
  if (M) return M;
  const rim = skin.rim ? { rim: 0.75, rimColor: skin.rim } : { rim: 0.34, rimColor: 0xd8e4f8 };
  const org = !!skin.org, C = (c) => new THREE.Color(c);
  const sk = org
    ? toonMat({ color: 0xffffff, vertexColors: true, spec: 0.5, shine: 50, env: 0.35, soft: 0.45, sheen: 0.2, ...rim })
    : toonMat({ color: 0xffffff, vertexColors: true, spec: 0.62, shine: 58, metal: true, env: 1.0, soft: 0.6, sheen: 0.26, envEdge: 0.11, ...skinTex(0.13), normalScale: new THREE.Vector2(0.7, 0.7), ...rim });
  const P = (c) => ({ mat: sk, vc: C(c) });
  const body = C(skin.body), dark = C(skin.dark), trim = C(skin.trim);
  M = {
    skin: sk, body: P(body), dark: P(dark), trim: P(trim),
    // 강철(관절·실린더·포신 고리): 테마 색을 살짝 띤 중간 회색. 궤도·고무: 거의 검정. 에일은 껍질 색 계열로
    steel: P(org ? trim.clone().lerp(body, 0.4) : C(0x7d8794).lerp(trim, 0.25)),
    rub: P(org ? dark.clone().multiplyScalar(0.7) : C(0x14161b).lerp(dark, 0.3)),
    lite: P(body.clone().lerp(C(0xffffff), 0.22)),
    hz: P(org ? trim : 0xe8b81c),
    plate: toonMat({ color: body.clone().lerp(dark, 0.35), spec: 0.55, shine: 60, flat: true, metal: !org, env: org ? 0.3 : 0.9, soft: 0.5, sheen: 0.22, ...(org ? {} : skinTex(0.13)), ...rim }),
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
  gold(p, m, s, top) { for (const x of [-1, 1]) { box(p, 0.15 * s, 2.4 * s, 1.6 * s, m.trim, x * 1.4 * s, top + 0.9 * s, 1.2 * s, 0.25, 0, x * -0.25); } cone(p, 0.5 * s, 1.2 * s, m.trim, 0, top + 0.6 * s, -1.6 * s); box(p, 3.2 * s, 0.14 * s, 0.14 * s, m.glow, 0, top, -2.4 * s); },
  furnace(p, m, s, top) { for (const x of [-1, 1]) { cyl(p, 0.6 * s, 0.75 * s, 3.2 * s, m.dark, x * 1.3 * s, top + 1.4 * s, 1.6 * s); cyl(p, 0.5 * s, 0.5 * s, 0.25 * s, m.glow, x * 1.3 * s, top + 3.05 * s, 1.6 * s); } box(p, 2.4 * s, 0.6 * s, 0.2 * s, m.glow, 0, top - 0.8 * s, -2.5 * s); },
  data(p, m, s, top) { for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.4; box(p, 0.7 * s, 0.7 * s, 0.7 * s, m.glow, Math.cos(a) * 2.6 * s, top + 1.2 * s + (i % 2) * 0.6 * s, Math.sin(a) * 2.6 * s, 0.6, a, 0.6); } box(p, 1.4 * s, 0.2 * s, 1.4 * s, m.trim, 0, top + 0.1 * s, 0); },
  rocket(p, m, s, top) { for (const x of [-1, 1]) { cyl(p, 0.55 * s, 0.55 * s, 4 * s, m.trim, x * 2.4 * s, top - 0.8 * s, 0.4 * s, Math.PI / 2); cone(p, 0.55 * s, 1.0 * s, m.dark, x * 2.4 * s, top - 0.8 * s, -2.1 * s, -Math.PI / 2); cyl(p, 0.42 * s, 0.42 * s, 0.2 * s, m.glow, x * 2.4 * s, top - 0.8 * s, 2.45 * s, Math.PI / 2); } },
  ring(p, m, s, top) { put(p, torG(3.2 * s, 0.14 * s), m.glow, 0, top + 0.6 * s, 0, Math.PI / 2); for (let i = 0; i < 4; i++) { const a = i * 1.57; box(p, 0.3 * s, 0.3 * s, 0.3 * s, m.trim, Math.cos(a) * 3.2 * s, top + 0.6 * s, Math.sin(a) * 3.2 * s); } },
  choir(p, m, s, top) { for (let i = 0; i < 5; i++) { const h = (1.4 + Math.abs(2 - i) * -0.25 + 1.2) * s; cyl(p, 0.28 * s, 0.34 * s, h, m.trim, (i - 2) * 0.7 * s, top + h / 2, 1.0 * s); cyl(p, 0.22 * s, 0.22 * s, 0.1 * s, m.glow, (i - 2) * 0.7 * s, top + h, 1.0 * s); } for (const x of [-1, 1]) sph(p, 0.7 * s, m.glow, x * 1.9 * s, top - 0.3 * s, -1.2 * s); },
  glass(p, m, s, top) { for (let i = 0; i < 7; i++) { const a = i * 0.9; put(p, octG((0.5 + (i % 3) * 0.25) * s), m.ice, Math.cos(a) * 1.6 * s, top + (0.4 + (i % 2) * 0.6) * s, Math.sin(a) * 1.8 * s, 0, a, 0.3).scale.set(0.6, 1.8, 0.6); } },
  sea(p, m, s, top) { box(p, 0.25 * s, 2.2 * s, 2.6 * s, m.trim, 0, top + 1.0 * s, 1.0 * s, -0.4); for (const x of [-1, 1]) box(p, 2.2 * s, 0.18 * s, 1.4 * s, m.trim, x * 2.6 * s, top - 1.0 * s, 0.6 * s, 0, 0, x * -0.3); for (let i = 0; i < 4; i++) sph(p, 0.22 * s, m.glow, (i % 2 ? 1 : -1) * 1.5 * s, top - 0.2 * s, -1.8 * s + i * 0.9 * s); },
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
  const ring = new THREE.Mesh(torG(r * 1.12, r * 0.13), M.m.skin); ring.rotation.x = HP; ring.userData.keep = true; me.add(ring);
  return me;
}
// 장갑판: 2단계에서 떨어져 나간다
function plate(M, p, w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) { const me = box(p, w, h, d, M.m.plate, x, y, z, rx, ry, rz); me.userData.keep = true; M.plates.push(me); return me; }
// ── 원형 1: 네 다리 보행 포대 ──
function strider(M, s) {
  const m = M.m, root = M.root, k = kit(s), { B, C, T, P, L, Sp, R, Pi, V } = k, gl = M.glowM;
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
    const lo = st(grp(up, 0, -3.3 * s, 0)); lo.rotation.z = -x * 0.95;
    T(lo, 0.55, 0.6, 0.9, 0.95, 3.6, m.trim, 0, -1.9, 0);
    B(lo, 0.22, 2.2, 1.1, m.body, -x * 0.5, -1.5, 0);
    Pi(lo, [x * 0.45, -0.5, 0], [x * 0.3, -3.2, 0], 0.12, m.steel, m.lite);
    Sp(lo, 0.45, m.steel, 0, -3.72, 0, 10);
    const ft = st(grp(lo, 0, -3.9 * s, 0)); ft.rotation.z = x * 0.25;
    T(ft, 1.9, 2.3, 1.2, 1.5, 0.55, m.dark, 0, 0, 0);
    for (const tz of [-0.75, 0, 0.75]) B(ft, 0.9, 0.34, 0.5, m.steel, x * 0.9, -0.12, tz);
    B(ft, 0.7, 0.3, 0.9, m.steel, -x * 0.85, -0.12, 0);
    M.legs.push({ hip, ph: (x * z > 0 ? 0 : Math.PI) });
  }
  plate(M, body, 7.4 * s, 0.6 * s, 3.4 * s, 0, 1.6 * s, -1.6 * s); plate(M, body, 0.6 * s, 2.4 * s, 6 * s, -3.8 * s, 0, 0.6 * s); plate(M, body, 0.6 * s, 2.4 * s, 6 * s, 3.8 * s, 0, 0.6 * s); plate(M, body, 5 * s, 0.5 * s, 2.6 * s, 0, 1.6 * s, 2.6 * s - 0 * s);
  weakPt(M, body, 1.15 * s, 0, 1.5 * s, 0.6 * s, 2);
  weakPt(M, head, 0.8 * s, 0, 1.2 * s, 0.2 * s, 3);
  M.top = 1.3 * s; M.R = 7 * s; M.H = 10 * s; M.cy = 6 * s;
  M.boxes = [[0, 6.2 * s, 0, 3.6 * s, 1.6 * s, 4.6 * s]];
}

// ── 원형 2: 중장갑 궤도 기지 (도구는 장식이 정한다) ──
function crawler(M, s) {
  const m = M.m, root = M.root, k = kit(s), { B, C, T, P, L, R, V } = k, gl = M.glowM;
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
  const tur = (M.turret = grp(base, 0, 4.4 * s, 0));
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
  const m = M.m, root = M.root, k = kit(s), { B, C, T, L, R } = k, gl = M.glowM;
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
  const m = M.m, root = M.root, k = kit(s), { B, C, T, P, W, L, R } = k, gl = M.glowM;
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
  const m = M.m, root = M.root, k = kit(s), { B, C, T, Sp, R, Pi } = k, gl = M.glowM;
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
    Sp(hip, 0.5, m.steel, 0, 0, 0, 8);
    const up = st(grp(hip, 0, 0, 0)); up.rotation.z = x * -0.9; up.rotation.y = x * (i - 1.5) * -0.28;
    T(up, 0.62, 0.62, 0.42, 0.42, 2.9, m.body, 0, 1.35, 0); B(up, 0.7, 1.2, 0.5, m.dark, 0, 1.0, 0);
    Pi(up, [x * 0.3, 0.3, 0], [x * 0.24, 2.5, 0], 0.09, m.steel, m.lite);
    Sp(up, 0.42, m.steel, 0, 2.7, 0, 8);
    const lo = st(grp(up, 0, 2.7 * s, 0)); lo.rotation.z = x * -1.7;
    T(lo, 0.46, 0.46, 0.14, 0.14, 4.9, m.trim, 0, 2.5, 0); B(lo, 0.5, 1.6, 0.34, m.dark, 0, 1.0, 0);
    B(lo, 0.36, 0.3, 0.36, gl, 0, 4.2, 0);
    M.legs.push({ hip, ph: (i + (x > 0 ? 1 : 0)) % 2 ? 0 : Math.PI });
  }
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
  const m = M.m, root = M.root, k = kit(s), { B, C, T, P, L, R, Pi, V } = k, gl = M.glowM;
  const base = (M.body = grp(root, 0, 0, 0));
  for (const x of [-1, 1]) { track(k, m, base, x * 3.0, 1.6, 11, 2.0, 0.6, 6, x); B(base, 1.9, 0.16, 9.4, m.body, x * 3.05, 2.2, 0.8); }
  // 차체: 앞이 깎인 몸 + 운전실 창 + 옆 경고 줄 + 드릴 받침 고리·추진 실린더
  P(base, [[-4.2, 1.7], [-4.2, 4.0], [-3.3, 4.7], [5.0, 4.7], [5.8, 4.0], [5.8, 1.7]], 4.6, m.body, 0, 0, 0, 0, 0, 0, 0.12);
  B(base, 5.2, 0.5, 2.4, m.hz, 0, 4.9, -3.6);
  for (const x of [-1, 1]) { B(base, 0.5, 0.3, 0.12, gl, x * 1.9, 4.95, -4.84); B(base, 0.1, 0.3, 6.4, m.hz, x * 2.33, 2.1, 1.0); Pi(base, [x * 2.0, 3.9, -3.2], [x * 2.35, 3.3, -4.3], 0.22, m.steel, m.lite); }
  C(base, 3.05, 3.05, 0.5, m.steel, 0, 2.8, -4.1, HP, 0, 0, 16);
  C(base, 1.35, 1.35, 0.4, m.steel, 0, 3.4, 5.75, HP, 0, 0, 14);                                    // 뒤 엔진 코어 테
  for (const x of [-1, 1]) V(base, 1.2, 1.6, 5, m.dark, m.steel, x * 1.65, 3.2, 5.84);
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
  const m = M.m, root = M.root, k = kit(s), { B, C, T, L, Sp, R } = k, gl = M.glowM;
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

const ARCH = { strider, crawler, warden, raptor, spider, borer, hive };

// arch: 원형 이름, skin: { body, dark, trim, glow, rim?, org? }, deco: 장식 이름, s: 크기
export function buildBossModel(arch, skin, deco, s = 1) {
  const m0 = mats(skin);
  const glowC = new THREE.Color(skin.glow);
  const M = {
    root: new THREE.Group(), plates: [], weak: [], unfold: [], legs: [], wings: [], spin: [], org: !!skin.org,
    glowM: new THREE.MeshBasicMaterial({ color: glowC.clone().multiplyScalar(1.4) }), weakM: new THREE.MeshBasicMaterial({ color: new THREE.Color(skin.weak || 0xffe066).multiplyScalar(1.8) }),
  };
  M.glowBase = glowC;
  M.m = Object.assign({}, m0, { glow: M.glowM, ice: m0.trim });
  if (deco === "ice" || deco === "glass") M.m.ice = iceMat(skin.trim);
  (ARCH[arch] || strider)(M, s);
  const host = M.decoP || M.body;
  if (DECO[deco]) DECO[deco](host, M.m, s, M.top);
  // 움직이는 노드 = st() 표시가 없는 모든 그룹. 나머지(정적 부품)는 재질별로 합친다
  const anim = []; M.root.traverse((o) => { if (!o.isMesh && !o.userData.st) anim.push(o); });
  M.root.userData.anim = anim;
  mergeStatic(M.root);
  delete M.root.userData.anim;   // 복제(분신)할 때 userData 를 JSON 으로 복사하므로 순환 참조를 남기지 않는다
  return M;
}
const _ice = new Map();
function iceMat(c) { let m = _ice.get(c); if (!m) _ice.set(c, (m = toonMat({ color: c, spec: 0.9, shine: 90, rim: 0.9, rimColor: 0xffffff, transparent: true, opacity: 0.85 }))); return m; }

// 단계별 빛 세기 (빛나는 재질·약점 재질): 느린 맥동(주기 2.6초) — 깜박임 없음
export function glowTick(M, ph, time) {
  const k = (ph === 3 ? 1.9 : ph === 2 ? 1.5 : 1.15) + 0.18 * Math.sin(time * 2.4);
  M.glowM.color.copy(M.glowBase).multiplyScalar(k);
  const w = 1.5 + 0.35 * Math.sin(time * 2.4 + 1);
  M.weakM.color.setRGB(1, 0.87, 0.35).multiplyScalar(w);
}
