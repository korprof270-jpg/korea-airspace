// 테마 보스 모델: 원형(archetype) 4종 + 실내 원형 3종 + 맵 테마 장식 (돌파 작전 보스)
//  strider 네 다리 보행 포대 · crawler 중장갑 궤도 기지(도구: 크레인·드릴·용광로·주포) · warden 떠 있는 요새 원반 · raptor 날개 비행체
//  실내(좁은 지하·내부 맵): spider 여덟 다리 천장 거미 · borer 앞이 거대한 드릴인 굴착기 · hive 드론을 품은 소형 모함
//  · 같은 재질 + 같이 움직이는 부품끼리 합친다 (mergeStatic). 떨어져 나갈 장갑판·약점은 따로 둔다 (userData.keep)
//  · 돌려주는 M: { root, body, plates[], weak[{obj, ph}], unfold[{obj, key, from, to, ph}], legs[], wings[], spin[{obj, sp}], turret, muzzle, glowM, weakM, R, H, boxes }
//  · 앞쪽은 -Z (게임 규칙과 같다)
import * as THREE from "../../vendor/three.module.min.js";
import { toonMat } from "../toon.js";
import { mergeStatic } from "../mergemodel.js";

const G = new Map();
const geo = (key, make) => { let g = G.get(key); if (!g) G.set(key, (g = make())); return g; };
const boxG = (w, h, d) => geo(`b${w}|${h}|${d}`, () => new THREE.BoxGeometry(w, h, d));
const cylG = (a, b, h, s = 10) => geo(`c${a}|${b}|${h}|${s}`, () => new THREE.CylinderGeometry(a, b, h, s));
const sphG = (r, s = 12) => geo(`s${r}|${s}`, () => new THREE.SphereGeometry(r, s, Math.max(6, (s * 3) >> 2)));
const conG = (r, h, s = 8) => geo(`k${r}|${h}|${s}`, () => new THREE.ConeGeometry(r, h, s));
const octG = (r) => geo(`o${r}`, () => new THREE.OctahedronGeometry(r, 0));
const torG = (r, t) => geo(`t${r}|${t}`, () => new THREE.TorusGeometry(r, t, 6, 28));
const dodG = (r) => geo(`d${r}`, () => new THREE.DodecahedronGeometry(r, 0));

function put(p, g, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) { const me = new THREE.Mesh(g, m); me.position.set(x, y, z); me.rotation.set(rx, ry, rz); me.castShadow = true; p.add(me); return me; }
const box = (p, w, h, d, m, x, y, z, rx, ry, rz) => put(p, boxG(w, h, d), m, x, y, z, rx, ry, rz);
const cyl = (p, a, b, h, m, x, y, z, rx, ry, rz, s) => put(p, cylG(a, b, h, s), m, x, y, z, rx, ry, rz);
const sph = (p, r, m, x, y, z) => put(p, sphG(r), m, x, y, z);
const cone = (p, r, h, m, x, y, z, rx, ry, rz) => put(p, conG(r, h), m, x, y, z, rx, ry, rz);
const grp = (p, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); p.add(g); return g; };

// 테마 재질 (테마마다 공유). 빛나는 재질·약점 재질은 보스마다 따로 (단계별 밝기)
const MATS = new Map();
function mats(skin) {
  const key = `${skin.body}|${skin.dark}|${skin.trim}|${skin.glow}|${skin.rim || 0}`;
  let M = MATS.get(key);
  if (M) return M;
  const rim = skin.rim ? { rim: 0.75, rimColor: skin.rim } : { rim: 0.3 };
  M = {
    body: toonMat({ color: skin.body, spec: 0.45, shine: 50, ...rim }),
    dark: toonMat({ color: skin.dark, spec: 0.25, shine: 30, ...rim }),
    trim: toonMat({ color: skin.trim, spec: 0.6, shine: 70, ...rim }),
    plate: toonMat({ color: new THREE.Color(skin.body).lerp(new THREE.Color(skin.dark), 0.35), spec: 0.5, shine: 60, flat: true, ...rim }),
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

// 약점: 빛나는 구 (처음엔 숨김, ph 단계에서 열린다)
function weakPt(M, p, r, x, y, z, ph) { const me = put(p, sphG(r, 14), M.weakM, x, y, z); me.userData.keep = true; me.visible = false; M.weak.push({ obj: me, ph, r }); return me; }
// 장갑판: 2단계에서 떨어져 나간다
function plate(M, p, w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) { const me = box(p, w, h, d, M.m.plate, x, y, z, rx, ry, rz); me.userData.keep = true; M.plates.push(me); return me; }

// ── 원형 1: 네 다리 보행 포대 ──
function strider(M, s) {
  const m = M.m, root = M.root;
  const body = (M.body = grp(root, 0, 6.2 * s, 0));
  if (M.org) { put(body, sphG(1, 16), m.body, 0, 0, 0).scale.set(3.6 * s, 1.7 * s, 4.6 * s); } else { box(body, 7 * s, 2.6 * s, 9 * s, m.body, 0, 0, 0); box(body, 6 * s, 1.0 * s, 7.6 * s, m.dark, 0, -1.6 * s, 0); }
  const head = (M.turret = grp(body, 0, 0.6 * s, -4.2 * s));
  box(head, 3.2 * s, 1.8 * s, 2.4 * s, m.trim, 0, 0, -0.4 * s); box(head, 2.6 * s, 0.3 * s, 0.1 * s, M.glowM, 0, 0.2 * s, -1.65 * s);
  for (const x of [-1, 1]) cyl(head, 0.22 * s, 0.26 * s, 2.6 * s, m.dark, x * 0.9 * s, -0.5 * s, -2.4 * s, Math.PI / 2);
  M.muzzle = grp(head, 0, -0.5 * s, -3.8 * s);
  const back = grp(body, 0, 1.3 * s, 2.2 * s); back.rotation.x = 1.25;   // 등 포대: 접혀 있다가 2단계에 선다
  box(back, 2.8 * s, 1.2 * s, 2.6 * s, m.dark, 0, 0.6 * s, 0); for (const x of [-0.7, 0.7]) cyl(back, 0.32 * s, 0.36 * s, 3.6 * s, m.trim, x * s, 1.9 * s, -0.4 * s, 0.25);
  M.unfold.push({ obj: back, key: "rotation", axis: "x", from: 1.25, to: 0, ph: 2 });
  for (const x of [-1, 1]) { const pod = grp(body, x * 3.0 * s, -0.2 * s, -1.0 * s); box(pod, 1.4 * s, 1.2 * s, 2.6 * s, m.trim, x * 0.4 * s, 0, 0); cyl(pod, 0.3 * s, 0.3 * s, 1.2 * s, M.glowM, x * 0.4 * s, 0, -1.6 * s, Math.PI / 2); M.unfold.push({ obj: pod, key: "position", axis: "x", from: x * 3.0 * s, to: x * 4.6 * s, ph: 3 }); }
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const hip = grp(body, x * 3.4 * s, -0.6 * s, z * 3.4 * s);
    box(hip, 1.2 * s, 1.2 * s, 1.2 * s, m.dark, 0, 0, 0);
    const up = grp(hip, x * 0.6 * s, 0, 0); up.rotation.z = x * 0.7;
    box(up, 1.0 * s, 3.6 * s, 1.0 * s, m.body, 0, -1.6 * s, 0);
    const lo = grp(up, 0, -3.3 * s, 0); lo.rotation.z = -x * 0.95;
    box(lo, 0.8 * s, 4.0 * s, 0.8 * s, m.trim, 0, -1.9 * s, 0); box(lo, 1.6 * s, 0.5 * s, 1.8 * s, m.dark, 0, -3.9 * s, 0);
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
  const m = M.m, root = M.root;
  const base = (M.body = grp(root, 0, 0, 0));
  for (const x of [-1, 1]) { box(base, 2.2 * s, 2.4 * s, 11 * s, m.dark, x * 4.2 * s, 1.2 * s, 0); for (let i = 0; i < 6; i++) cyl(base, 0.9 * s, 0.9 * s, 2.3 * s, m.trim, x * 4.2 * s, 1.0 * s, -4.4 * s + i * 1.76 * s, 0, 0, Math.PI / 2); }
  if (M.org) put(base, sphG(1, 16), m.body, 0, 2.8 * s, 0).scale.set(3.8 * s, 1.6 * s, 5.4 * s); else box(base, 7 * s, 2.6 * s, 10 * s, m.body, 0, 2.9 * s, 0);
  const tur = (M.turret = grp(base, 0, 4.4 * s, 0));
  box(tur, 5 * s, 2.4 * s, 5.2 * s, m.body, 0, 0.8 * s, 0); box(tur, 3.8 * s, 0.3 * s, 0.1 * s, M.glowM, 0, 1.2 * s, -2.65 * s);
  const arm = grp(tur, 0, 1.6 * s, -1.2 * s); arm.rotation.x = 0.35;   // 주포·팔: 2단계에 위로 든다
  for (const x of [-0.8, 0.8]) cyl(arm, 0.42 * s, 0.5 * s, 6.5 * s, m.dark, x * s, 0, -3.2 * s, Math.PI / 2);
  box(arm, 2.6 * s, 1.0 * s, 1.4 * s, m.trim, 0, 0, -0.4 * s);
  M.muzzle = grp(arm, 0, 0, -6.6 * s);
  M.unfold.push({ obj: arm, key: "rotation", axis: "x", from: 0.35, to: -0.15, ph: 2 });
  for (const x of [-1, 1]) { const hatch = grp(base, x * 3.55 * s, 2.9 * s, 0); M.unfold.push({ obj: hatch, key: "position", axis: "y", from: 2.9 * s, to: 4.4 * s, ph: 3 }); box(hatch, 0.3 * s, 1.4 * s, 4 * s, m.trim, 0, 0, 0); }
  plate(M, base, 0.5 * s, 2.0 * s, 5.0 * s, -3.75 * s, 2.9 * s, 0); plate(M, base, 0.5 * s, 2.0 * s, 5.0 * s, 3.75 * s, 2.9 * s, 0);
  plate(M, tur, 5.4 * s, 0.6 * s, 3 * s, 0, 2.2 * s, 0.6 * s); plate(M, base, 7.4 * s, 0.6 * s, 2.2 * s, 0, 4.3 * s, 3.8 * s);
  weakPt(M, base, 0.95 * s, -3.6 * s, 2.9 * s, 0, 2); weakPt(M, base, 0.95 * s, 3.6 * s, 2.9 * s, 0, 2);
  weakPt(M, tur, 1.0 * s, 0, 2.6 * s, 1.4 * s, 3);
  M.top = 2.0 * s; M.decoP = tur; M.R = 7 * s; M.H = 8 * s; M.cy = 3.4 * s;
  M.boxes = [[0, 2.8 * s, 0, 5.2 * s, 2.6 * s, 5.6 * s]];
}

// ── 원형 3: 떠 있는 요새 원반 ──
function warden(M, s) {
  const m = M.m, root = M.root;
  const body = (M.body = grp(root, 0, 0, 0));
  cyl(body, 6 * s, 6.6 * s, 2.4 * s, m.body, 0, 0, 0, 0, 0, 0, 20); cyl(body, 4.2 * s, 6 * s, 1.6 * s, m.trim, 0, 2.0 * s, 0, 0, 0, 0, 20);
  cone(body, 5.6 * s, 4.2 * s, m.dark, 0, -3.3 * s, 0, Math.PI); sph(body, 2.2 * s, m.dark, 0, 2.8 * s, 0);
  const eye = (M.turret = grp(body, 0, 0.2 * s, 0));
  box(eye, 2.4 * s, 1.4 * s, 1.2 * s, m.dark, 0, 0, -6.2 * s); box(eye, 1.8 * s, 0.35 * s, 0.1 * s, M.glowM, 0, 0.1 * s, -6.85 * s);
  M.muzzle = grp(eye, 0, 0, -7.2 * s);
  const ring = grp(body, 0, 0.2 * s, 0), ring2 = grp(body, 0, -1.6 * s, 0);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; box(ring, 1.4 * s, 3.2 * s, 2.2 * s, m.trim, Math.cos(a) * 8.2 * s, 0, Math.sin(a) * 8.2 * s, 0, -a, 0); box(ring, 0.2 * s, 2.4 * s, 0.2 * s, M.glowM, Math.cos(a) * 8.95 * s, 0, Math.sin(a) * 8.95 * s, 0, -a, 0); }
  put(ring2, torG(7.2 * s, 0.35 * s), M.glowM, 0, 0, 0, Math.PI / 2);
  M.spin.push({ obj: ring, sp: 0.5 }, { obj: ring2, sp: -0.8 });
  M.unfold.push({ obj: ring, key: "scale", from: 1, to: 1.32, ph: 2 });
  M.unfold.push({ obj: ring2, key: "position", axis: "y", from: -1.6 * s, to: -4.4 * s, ph: 3 });
  for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + 0.78; plate(M, body, 3.6 * s, 0.6 * s, 2.6 * s, Math.cos(a) * 3.6 * s, 3.0 * s, Math.sin(a) * 3.6 * s, 0, -a, 0.35 * (i % 2 ? 1 : -1)); }
  weakPt(M, body, 1.3 * s, 0, 3.6 * s, 0, 2); weakPt(M, body, 1.4 * s, 0, -5.0 * s, 0, 3);
  M.top = 3.6 * s; M.R = 9 * s; M.H = 7 * s; M.cy = 0;
  M.boxes = [[0, 0, 0, 6.4 * s, 2.4 * s, 6.4 * s]];
}

// ── 원형 4: 날개 비행체 ──
function raptor(M, s) {
  const m = M.m, root = M.root;
  const body = (M.body = grp(root, 0, 0, 0));
  if (M.org) put(body, sphG(1, 16), m.body, 0, 0, 0).scale.set(1.9 * s, 1.1 * s, 5 * s); else { box(body, 3.2 * s, 1.6 * s, 8 * s, m.body, 0, 0, 0); cone(body, 1.6 * s, 3 * s, m.trim, 0, 0, -5.4 * s, -Math.PI / 2); }
  box(body, 1.6 * s, 0.7 * s, 2.2 * s, M.glowM, 0, 0.9 * s, -2.2 * s);
  M.turret = grp(body, 0, -0.9 * s, -2.6 * s); cyl(M.turret, 0.3 * s, 0.3 * s, 2.2 * s, m.dark, 0, 0, -1.0 * s, Math.PI / 2); M.muzzle = grp(M.turret, 0, 0, -2.2 * s);
  for (const x of [-1, 1]) {
    const w = grp(body, x * 1.5 * s, 0.1 * s, 0.4 * s);
    box(w, 7.5 * s, 0.35 * s, 4.2 * s, m.body, x * 3.8 * s, 0, 0.4 * s, 0, x * 0.22, 0); box(w, 6.5 * s, 0.12 * s, 0.35 * s, M.glowM, x * 3.6 * s, 0.2 * s, -1.4 * s, 0, x * 0.22, 0);
    box(w, 1.0 * s, 1.2 * s, 2.0 * s, m.dark, x * 7.2 * s, -0.2 * s, 1.6 * s);
    const blade = grp(w, x * 2.6 * s, -0.3 * s, 1.0 * s); blade.rotation.y = x * 1.3;   // 날개 밑 칼날: 2단계에 펼쳐진다
    box(blade, 0.3 * s, 0.3 * s, 5.5 * s, m.trim, 0, 0, 2.6 * s);
    M.unfold.push({ obj: blade, key: "rotation", axis: "y", from: x * 1.3, to: x * -0.5, ph: 2 });
    M.wings.push({ obj: w, x });
  }
  box(body, 0.3 * s, 2.0 * s, 2.2 * s, m.trim, 0, 1.2 * s, 3.4 * s, -0.4);
  for (const x of [-0.9, 0.9]) { cyl(body, 0.6 * s, 0.7 * s, 1.8 * s, m.dark, x * s, 0, 4.4 * s, Math.PI / 2); }
  plate(M, body, 3.4 * s, 0.5 * s, 3.4 * s, 0, 1.0 * s, 1.0 * s); plate(M, body, 2.4 * s, 0.5 * s, 2.4 * s, 0, -1.0 * s, -0.8 * s);
  weakPt(M, body, 0.9 * s, 0, 0, 5.4 * s, 2); weakPt(M, body, 0.8 * s, 0, 1.3 * s, -0.6 * s, 3);
  M.top = 0.8 * s; M.R = 7.5 * s; M.H = 3 * s; M.cy = 0;
  M.boxes = [[0, 0, 0, 2 * s, 1.2 * s, 5 * s]];
}

// ── 실내 원형 1: 여덟 다리 천장 거미 (낮고 넓다 — 천장에 거꾸로 붙어 다닌다) ──
function spider(M, s) {
  const m = M.m, root = M.root;
  const body = (M.body = grp(root, 0, 2.6 * s, 0));
  put(body, sphG(1, 14), m.body, 0, 0.2 * s, 1.6 * s).scale.set(2.4 * s, 1.3 * s, 2.8 * s);   // 배
  box(body, 3.2 * s, 1.4 * s, 3.0 * s, m.dark, 0, 0, -1.2 * s);                                 // 가슴
  const head = (M.turret = grp(body, 0, 0.3 * s, -2.9 * s));
  box(head, 2.2 * s, 1.1 * s, 1.4 * s, m.trim, 0, 0, 0);
  for (const [x, y] of [[-0.5, 0.25], [0.5, 0.25], [-0.25, -0.1], [0.25, -0.1]]) sph(head, 0.2 * s, M.glowM, x * s, y * s, -0.72 * s);   // 눈 넷
  for (const x of [-1, 1]) cyl(head, 0.16 * s, 0.2 * s, 1.6 * s, m.dark, x * 0.75 * s, -0.4 * s, -1.2 * s, Math.PI / 2);   // 송곳니 포
  M.muzzle = grp(head, 0, -0.4 * s, -2.0 * s);
  for (let i = 0; i < 4; i++) for (const x of [-1, 1]) {   // 다리 여덟: 위로 꺾였다가 바닥으로
    const z = (-1.8 + i * 1.15) * s, hip = grp(body, x * 1.5 * s, 0.1 * s, z);
    box(hip, 0.7 * s, 0.7 * s, 0.7 * s, m.dark, 0, 0, 0);
    const up = grp(hip, 0, 0, 0); up.rotation.z = x * -0.9; up.rotation.y = x * (i - 1.5) * -0.28;
    box(up, 0.45 * s, 3.0 * s, 0.45 * s, m.body, 0, 1.3 * s, 0);
    const lo = grp(up, 0, 2.7 * s, 0); lo.rotation.z = x * -1.7;
    box(lo, 0.35 * s, 5.0 * s, 0.35 * s, m.trim, 0, 2.4 * s, 0); box(lo, 0.5 * s, 0.4 * s, 0.5 * s, M.glowM, 0, 4.85 * s, 0);
    M.legs.push({ hip, ph: (i + (x > 0 ? 1 : 0)) % 2 ? 0 : Math.PI });
  }
  const sac = grp(body, 0, 1.0 * s, 2.2 * s);   // 배 위 알주머니 포대: 2단계에 솟는다
  for (const x of [-0.6, 0.6]) cyl(sac, 0.3 * s, 0.35 * s, 1.4 * s, m.trim, x * s, 0.5 * s, 0, 0.3);
  M.unfold.push({ obj: sac, key: "position", axis: "y", from: 1.0 * s, to: 1.9 * s, ph: 2 });
  plate(M, body, 3.4 * s, 0.4 * s, 2.6 * s, 0, 0.8 * s, -1.2 * s); plate(M, body, 3.6 * s, 0.4 * s, 2.4 * s, 0, 1.45 * s, 1.4 * s);
  weakPt(M, body, 0.85 * s, 0, 1.2 * s, 3.4 * s, 2);
  weakPt(M, head, 0.55 * s, 0, 0.75 * s, -0.2 * s, 3);
  M.top = 1.6 * s; M.R = 6.2 * s; M.H = 5.2 * s; M.cy = 2.6 * s;
  M.boxes = [[0, 2.7 * s, 0.4 * s, 2.6 * s, 1.4 * s, 3.8 * s]];
}

// ── 실내 원형 2: 굴착 드릴 (앞이 거대한 회전 드릴, 궤도, 뒤에 엔진) ──
function borer(M, s) {
  const m = M.m, root = M.root;
  const base = (M.body = grp(root, 0, 0, 0));
  for (const x of [-1, 1]) { box(base, 1.6 * s, 2.0 * s, 11 * s, m.dark, x * 3.0 * s, 1.0 * s, 0.6 * s); for (let i = 0; i < 6; i++) cyl(base, 0.75 * s, 0.75 * s, 1.7 * s, m.trim, x * 3.0 * s, 0.9 * s, -4 * s + i * 1.85 * s, 0, 0, Math.PI / 2); }
  box(base, 4.6 * s, 3.0 * s, 10 * s, m.body, 0, 3.2 * s, 0.8 * s);
  box(base, 5.2 * s, 0.5 * s, 2.4 * s, m.hz, 0, 4.9 * s, -3.6 * s);
  const dr = grp(base, 0, 2.8 * s, -4.6 * s); M.drill = [dr];   // 드릴 머리: 축이 앞(-Z)으로, rotation.z 로 돈다
  cyl(dr, 2.6 * s, 2.9 * s, 1.0 * s, m.dark, 0, 0, 0, Math.PI / 2, 0, 0, 14);
  cone(dr, 2.5 * s, 4.6 * s, m.trim, 0, 0, -2.8 * s, -Math.PI / 2);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; box(dr, 0.35 * s, 0.6 * s, 3.2 * s, m.dark, Math.cos(a) * 1.5 * s, Math.sin(a) * 1.5 * s, -2.2 * s, 0, 0, a); }
  const tur = (M.turret = grp(base, 0, 4.7 * s, 2.0 * s));
  box(tur, 2.4 * s, 1.2 * s, 2.4 * s, m.trim, 0, 0.6 * s, 0); box(tur, 2.0 * s, 0.25 * s, 0.1 * s, M.glowM, 0, 0.9 * s, -1.25 * s);
  cyl(tur, 0.28 * s, 0.32 * s, 2.6 * s, m.dark, 0, 0.6 * s, -2.2 * s, Math.PI / 2);
  M.muzzle = grp(tur, 0, 0.6 * s, -3.6 * s);
  const ex = grp(base, 0, 3.6 * s, 6.2 * s);   // 엔진 배기구: 3단계에 열린다
  for (const x of [-1, 1]) cyl(ex, 0.55 * s, 0.6 * s, 1.6 * s, m.dark, x * 1.3 * s, 0.6 * s, 0);
  M.unfold.push({ obj: ex, key: "position", axis: "y", from: 3.6 * s, to: 4.6 * s, ph: 3 });
  plate(M, base, 0.5 * s, 2.4 * s, 7 * s, -2.55 * s, 3.2 * s, 0.6 * s); plate(M, base, 0.5 * s, 2.4 * s, 7 * s, 2.55 * s, 3.2 * s, 0.6 * s); plate(M, base, 4.8 * s, 0.5 * s, 4 * s, 0, 4.8 * s, 2.2 * s);
  weakPt(M, base, 1.0 * s, 0, 3.4 * s, 6.0 * s, 2);   // 뒤 엔진 코어: 뒤로 돌아가 노려라
  weakPt(M, tur, 0.7 * s, 0, 1.6 * s, 0.6 * s, 3);
  M.top = 1.6 * s; M.decoP = tur; M.R = 7.6 * s; M.H = 5.6 * s; M.cy = 2.8 * s;
  M.boxes = [[0, 2.8 * s, 0.2 * s, 3.4 * s, 2.4 * s, 6.8 * s]];
}

// ── 실내 원형 3: 소형 드론 모함 (육각 선체, 아래 발진구, 둘레를 도는 드론 고리) ──
function hive(M, s) {
  const m = M.m, root = M.root;
  const body = (M.body = grp(root, 0, 0, 0));
  cyl(body, 4.2 * s, 4.6 * s, 2.2 * s, m.body, 0, 0, 0, 0, 0, 0, 6); cyl(body, 3.0 * s, 4.2 * s, 1.2 * s, m.trim, 0, 1.6 * s, 0, 0, 0, 0, 6);
  sph(body, 1.6 * s, m.dark, 0, 2.2 * s, 0); cone(body, 3.6 * s, 2.4 * s, m.dark, 0, -2.2 * s, 0, Math.PI);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + 0.52; box(body, 1.2 * s, 0.25 * s, 0.9 * s, M.glowM, Math.cos(a) * 2.6 * s, -1.25 * s, Math.sin(a) * 2.6 * s, 0, -a, 0); }   // 발진구
  const eye = (M.turret = grp(body, 0, 0.1 * s, 0));
  box(eye, 1.8 * s, 1.0 * s, 1.0 * s, m.dark, 0, 0, -4.3 * s); box(eye, 1.4 * s, 0.28 * s, 0.1 * s, M.glowM, 0, 0.1 * s, -4.85 * s);
  M.muzzle = grp(eye, 0, 0, -5.2 * s);
  const ring = grp(body, 0, 0.2 * s, 0);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2, d = grp(ring, Math.cos(a) * 6.0 * s, 0, Math.sin(a) * 6.0 * s); box(d, 0.9 * s, 0.35 * s, 0.9 * s, m.trim, 0, 0, 0); sph(d, 0.22 * s, M.glowM, 0, 0.25 * s, 0); }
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
  M.m = Object.assign({}, m0, { glow: M.glowM, ice: m0.trim, hz: toonHz() });
  if (deco === "ice" || deco === "glass") M.m.ice = iceMat(skin.trim);
  (ARCH[arch] || strider)(M, s);
  const host = M.decoP || M.body;
  if (DECO[deco]) DECO[deco](host, M.m, s, M.top);
  // 움직이는 노드 = 모든 그룹. 나머지(정적 부품)는 재질별로 합친다
  const anim = []; M.root.traverse((o) => { if (!o.isMesh) anim.push(o); });
  M.root.userData.anim = anim;
  mergeStatic(M.root);
  delete M.root.userData.anim;   // 복제(분신)할 때 userData 를 JSON 으로 복사하므로 순환 참조를 남기지 않는다
  return M;
}
let _hz = null; function toonHz() { return _hz || (_hz = toonMat({ color: 0xe8b81c, spec: 0.3 })); }
const _ice = new Map();
function iceMat(c) { let m = _ice.get(c); if (!m) _ice.set(c, (m = toonMat({ color: c, spec: 0.9, shine: 90, rim: 0.9, rimColor: 0xffffff, transparent: true, opacity: 0.85 }))); return m; }

// 단계별 빛 세기 (빛나는 재질·약점 재질): 느린 맥동(주기 2.6초) — 깜박임 없음
export function glowTick(M, ph, time) {
  const k = (ph === 3 ? 1.9 : ph === 2 ? 1.5 : 1.15) + 0.18 * Math.sin(time * 2.4);
  M.glowM.color.copy(M.glowBase).multiplyScalar(k);
  const w = 1.5 + 0.35 * Math.sin(time * 2.4 + 1);
  M.weakM.color.setRGB(1, 0.87, 0.35).multiplyScalar(w);
}
