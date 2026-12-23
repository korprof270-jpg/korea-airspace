// 적 본진 방어기지 (돌파 작전 공성전): 땅 높낮이를 따라 놓인 콘크리트 방벽 · 흙 둑 · 관문 3곳 · 감시탑 6기
//  안쪽은 관문 길 세 갈래로 나뉜 세 구역(막사 · 보급 · 지휘)과 가운데 넓은 마당. 자리는 모두 citadelPlan 한 곳에서 정한다
//  벽·흙 둑 색은 그 맵의 땅 색을 섞어 쓰고, 진영 도장색은 장갑판과 띠에만 얇게 넣는다. 충돌 상자는 보이는 벽과 같은 자리·같은 방향
import * as THREE from "../../vendor/three.module.min.js";
import { mergeStatic } from "../mergemodel.js";
import { modelKit, glowMat, skinMesh } from "../unitskin.js";
import { texSet } from "../textures.js";
import { foePaint } from "../foepaint.js";

const V3 = THREE.Vector3, UP = new V3(0, 1, 0), HP = Math.PI / 2, TAU = Math.PI * 2;
const MATS = {};
function mat(tex) {   // 정점 색 재질 하나씩 (콘크리트 · 철판 · 흙): 맵이 바뀌어도 함께 쓴다
  if (MATS[tex]) return MATS[tex];
  const map = texSet(tex).map.clone(); map.repeat.set(0.16, 0.16); map.needsUpdate = true;
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, map, roughness: tex === "panel" ? 0.55 : 0.95, metalness: tex === "panel" ? 0.35 : 0 });
  if (tex !== "panel") m.userData.toon = { soft: 0.5 };
  m.dispose = () => {}; m.userData.shared = true; return (MATS[tex] = m);
}
const MERLON = 3.6;
export const CITADEL_R = 58;   // k = 1 일 때 방벽 반지름(m)

// 요새 자리표 (중심 기준 [x, z]). rot: 0번 관문이 보는 방향 — 공격해 오는 쪽
export function citadelPlan(k = 1, rot = 0) {
  const R = CITADEL_R * k, at = (a, r) => [Math.cos(a) * r, Math.sin(a) * r], G = [0, 1, 2].map((i) => rot + (i / 3) * TAU), S = G.map((a) => a + TAU / 6);
  const rad = (a) => R * (1 + 0.07 * Math.cos(6 * (a - rot - TAU / 12)));   // 여섯 모가 튀어나온 성채 윤곽, 관문은 안으로 들어가 양옆 탑이 지킨다
  const towers = Array.from({ length: 6 }, (_, i) => { const a = rot + TAU / 12 + (i / 6) * TAU; return at(a, rad(a) + 2); });
  const bats = S.map((a) => at(a, R * 0.84)).concat(G.map((a) => at(a + 0.42, R * 0.46)), [at(rot + 0.33, R * 0.8), at(rot - 0.33, R * 0.8)]);
  return { R, G, S, at, rad, hw: k >= 1.4 ? 13 : 10, towers, bats, gens: S.map((a) => at(a, Math.max(24, R * 0.34))) };
}

// w: world, p: 중심, k: 크기 배율(좁은 지상 광장은 작게), cfg: 진영 색
export function buildCitadel(w, p, k, cfg, rot = 0) {
  const g = new THREE.Group(), cols = [], K = modelKit(1), { B, C, T, R: Rod } = K;
  g.position.copy(p);
  const PL = citadelPlan(k, rot), { R, towers: TOWERS, G: GATE } = PL, H = (x, z) => w.h(p.x + x, p.z + z) - p.y;
  const gc = new THREE.Color(0x6a6660); if (w.groundAt) gc.copy(w.groundAt(p.x, p.z));
  const c = (tex, hex, t = 0) => ({ mat: mat(tex), vc: new THREE.Color(hex).lerp(gc, t) }), tone = foePaint(cfg || {});
  const wall = c("concrete", 0x9a9ea4, 0.28), wall2 = c("concrete", 0x74797f, 0.3), base = c("concrete", 0x565b61, 0.4), slab = c("concrete", 0x80848a, 0.35);
  const steel = c("panel", 0x6d757f), dark = c("panel", 0x2c3138), paintM = c("panel", tone, 0.12), tarp = c("panel", 0x6d7352, 0.35), hz = c("panel", 0xd9a21c);
  const soil = c("dirt", 0x6a6660, 1), bag = c("dirt", 0xa8987a, 0.45), crate = c("panel", 0x8a6a44, 0.15);
  const win = glowMat(0xffd9a0, 1.3), warn = glowMat(0xff3a3a, 1.6);
  const col = (x, y, z, hx, hy, hz2, ry = 0) => cols.push(w.col.addBox(new V3(p.x + x, p.y + y, p.z + z), new V3(hx, hy, hz2), new THREE.Quaternion().setFromAxisAngle(UP, ry)));
  const at = (a, r) => [Math.cos(a) * r, Math.sin(a) * r];
  // 어떤 물체의 네 귀퉁이 중 가장 낮은 땅 · 가장 높은 땅
  const span = (x, z, r) => { let lo = 1e9, hi = -1e9; for (const [dx, dz] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) { const h = H(x + dx, z + dz); lo = Math.min(lo, h); hi = Math.max(hi, h); } return [lo, hi]; };
  // 포대·발생기·핵심 자리와 관문 길은 비워 둔다
  const keep = [[0, 0, 17], ...PL.bats.map(([x, z]) => [x, z, 9]), ...PL.gens.map(([x, z]) => [x, z, 9]), ...TOWERS.map(([x, z]) => [x, z, 9])];
  const free = (x, z, r) => keep.every(([a, b, q]) => Math.hypot(a - x, b - z) > q + r) && GATE.every((a) => { const u = x * Math.cos(a) + z * Math.sin(a), v = Math.abs(-x * Math.sin(a) + z * Math.cos(a)); return u < 12 || v > 8 + r; });
  // 지을 수 있는 땅: 맵 안쪽이고 물·절벽 밖·기존 건물 속이 아닌 곳
  const ground = (x, z) => { const X = p.x + x, Z = p.z + z, h = w.h(X, Z); const I = k !== 1 && w.def.surface && w.def.surface.inner; return (I ? X > I[0] && X < I[1] && Z > I[2] && Z < I[3] : !(w.def.land && !w.def.land(X, Z))) && !(w.waterY !== undefined && h < w.waterY + 0.4) && !w.col.solidAt(new V3(X, h + 2.5, Z), 1.6); };

  // ── 방벽: 관문과 관문 사이를 11m 안팎 토막으로 나눠 땅 높이마다 계단처럼 이어 놓는다 ──
  const segs = [], WH = 9.5, ga = (PL.hw + 3) / PL.rad(GATE[0]);
  for (const a0 of GATE) {
    const n = Math.round(((TAU / 3 - 2 * ga) * R) / 11);
    for (let i = 0; i < n; i++) { const f = (t) => { const q = a0 + ga + (TAU / 3 - 2 * ga) * t; return PL.at(q, PL.rad(q)); }, A = f(i / n), D = f((i + 1) / n), x = (A[0] + D[0]) / 2, z = (A[1] + D[1]) / 2, dx = D[0] - A[0], dz = D[1] - A[1]; if (ground(x, z)) segs.push([x, z, Math.atan2(-dx, dz), Math.hypot(dx, dz) + 0.6]); }
  }
  for (let i = 0; i < segs.length; i++) {
    const [x, z, a, L] = segs[i], ry = -a + HP, [lo, hi] = span(x, z, L / 2), top = Math.round((lo * 0.4 + hi * 0.6) * 2) / 2 + WH, bot = lo - 3, h = top - bot;
    const o = (u, v) => [x + Math.cos(a) * v - Math.sin(a) * u, z + Math.sin(a) * v + Math.cos(a) * u];   // u: 벽을 따라, v: 바깥쪽
    T(g, L, 5.6, L, 3.6, h, wall, x, bot + h / 2, z, 0, ry);
    { const [qx, qz] = o(0, 0.2); T(g, L + 0.1, 7.6, L, 6.0, 5.2, base, qx, lo + 0.2, qz, 0, ry); }
    B(g, L + 0.1, 0.5, 4.6, wall2, x, top + 0.2, z, 0, ry);
    for (const s of [-1, 1]) { const [qx, qz] = o(s * L * 0.25, 1.75); B(g, Math.min(MERLON, L * 0.4), 1.5, 0.7, wall, qx, top + 1.15, qz, 0, ry); }   // 흉벽
    { const [qx, qz] = o(0, 1.75); B(g, L, 0.5, 0.6, wall, qx, top + 0.65, qz, 0, ry); const [ix, iz] = o(0, -1.9); B(g, L, 0.12, 0.12, steel, ix, top + 1.4, iz, 0, ry); }
    { const [qx, qz] = o(L / 2, 0.9); T(g, 1.5, 6.4, 1.1, 4.4, h - 0.6, wall2, qx, bot + (h - 0.6) / 2, qz, 0, ry); }   // 버팀기둥
    if (i % 3 === 1) { const [qx, qz] = o(0, 2.45); B(g, L * 0.72, 2.6, 0.3, paintM, qx, top - 3, qz, -0.1, ry, 0, "YXZ"); B(g, L * 0.5, 0.18, 0.36, warn, qx, top - 1.35, qz, 0, ry); }
    else { const [qx, qz] = o(0, 2.35); B(g, L * 0.6, 0.5, 0.5, dark, qx, top - 2.6, qz, 0, ry); }
    // 바깥 흙 둑과 바위: 벽이 땅에서 솟은 것처럼 발치를 덮는다
    { const [qx, qz] = o(0, 5), gy = H(qx, qz); T(g, L + 2.5, 11, L + 1, 3.2, 4.6, soil, qx, gy + 0.3, qz, 0, ry, 0, 2.2 * -1); }
    { const [qx, qz] = o(0, -4), gy = H(qx, qz); T(g, L + 1.5, 5, L, 1.4, 2.2, soil, qx, gy + 0.1, qz, 0, ry); }
    if (i % 2) { const [qx, qz] = o((i % 5) - 2, 9.5 + (i % 3)), s = 1.3 + (i % 4) * 0.45, m = skinMesh(new THREE.DodecahedronGeometry(s, 0), soil); m.position.set(qx, H(qx, qz) + s * 0.25, qz); m.rotation.set(i, i * 2, 0); m.castShadow = true; g.add(m); }
    col(x, bot + (h + 1.5) / 2, z, L / 2, (h + 1.5) / 2, 2.4, ry);
  }

  // ── 관문: 기둥 둘 + 위를 가로지르는 통로 + 반쯤 열린 강철문, 안팎으로 포장길 ──
  for (const a of GATE) {
    const RG = PL.rad(a); if (!ground(...at(a, RG)) && !ground(...at(a, RG + 8))) continue;
    const ry = -a + HP, hw = PL.hw, o = (u, v) => { const [x, z] = at(a, RG); return [x + Math.cos(a) * v - Math.sin(a) * u, z + Math.sin(a) * v + Math.cos(a) * u]; };
    const [lo, hi] = span(...o(0, 0), hw), top = hi + 15;
    for (const s of [-1, 1]) {
      const [x, z] = o(s * hw, 0), b = lo - 3, h = top - b;
      T(g, 7, 9.5, 5.4, 7, h, wall, x, b + h / 2, z, 0, ry); T(g, 8.2, 11, 7, 9.6, 5, base, x, lo + 0.4, z, 0, ry); B(g, 6.2, 0.8, 7.8, wall2, x, top + 0.2, z, 0, ry);
      { const [qx, qz] = o(s * (hw - 1.2), 4.6); B(g, 2.2, 6, 0.4, paintM, qx, hi + 7.5, qz, 0, ry); B(g, 1.6, 0.3, 0.5, win, qx, hi + 11.4, qz, 0, ry); }
      { const [qx, qz] = o(s * (hw * 0.62), 0); B(g, hw * 0.42, 9, 0.9, steel, qx, hi + 4.4, qz, 0, ry); B(g, hw * 0.42, 0.7, 1.1, hz, qx, hi + 2, qz, 0, ry); for (const y of [4.4, 7]) B(g, hw * 0.42, 0.35, 1.2, dark, qx, hi + y, qz, 0, ry); col(qx, hi + 4.4, qz, hw * 0.21, 4.5, 0.6, ry); }
      col(x, b + h / 2, z, 3.1, h / 2, 4.2, ry);
      for (let q = 0; q < 3; q++) {   // 길가 모래주머니와 쇠말뚝
        const [qx, qz] = o(s * 7.2, 10 + q * 5), y = H(qx, qz); if (!keep.every(([kx, kz, r]) => Math.hypot(kx - qx, kz - qz) > r)) continue;
        for (let n = 0; n < 3; n++) B(g, 3.6 - n * 0.6, 0.62, 1.5 - n * 0.25, bag, qx, y + 0.3 + n * 0.58, qz, 0, ry + HP);
        const [hx, hz3] = o(s * 11.5, 12 + q * 5), y2 = H(hx, hz3) + 1; if (keep.every(([kx, kz, r]) => Math.hypot(kx - hx, kz - hz3) > r)) for (const e of [[1.3, 1.1, 0], [-1.3, 1.1, 0.5], [0, 1.1, -1.5]]) Rod(g, [hx - e[0], y2 - e[1], hz3 - e[2]], [hx + e[0], y2 + e[1], hz3 + e[2]], 0.17, dark, 5);
      }
    }
    const [bx, bz] = o(0, 0); B(g, hw * 2 - 4, 2.2, 5, wall2, bx, top - 2.4, bz, 0, ry); B(g, hw * 2 - 4, 0.5, 5.4, hz, bx, top - 3.6, bz, 0, ry); B(g, hw * 1.2, 1.6, 0.3, dark, ...[o(0, 2.7)].flatMap(([x, z]) => [x, top - 1.6, z]), 0, ry); col(bx, top - 2.4, bz, hw, 1.3, 2.5, ry);
    { const [qx, qz] = o(0, 2.9); B(g, hw * 0.9, 0.25, 0.3, warn, qx, top - 1.6, qz, 0, ry); }
    for (let v = 16 - RG; v < 30; v += 5) { const [x, z] = o(0, v), y = H(x, z), y1 = H(...o(0, v + 5)), y0 = H(...o(0, v - 5)); B(g, 11, 0.5, 5.3, slab, x, y - 0.02, z, Math.atan2(y1 - y0, 10) * -1, ry, 0, "YXZ"); }
  }

  // ── 감시탑: 여덟 모 콘크리트 기둥 + 내민 관측실(창에 불) + 지붕 안테나 ──
  TOWERS.forEach(([x0, z0], i) => {
    if (!ground(x0, z0)) return;
    const x = x0, z = z0, a = Math.atan2(z, x), [lo] = span(x, z, 6), y = H(x, z), h = y + 23 - (lo - 4);
    C(g, 4.3, 5.8, h, wall, x, lo - 4 + h / 2, z, 0, -a, 0, 8); C(g, 6.6, 7.4, 5, base, x, lo + 0.6, z, 0, -a, 0, 8);
    for (const q of [9, 16]) C(g, 5.2 - q * 0.02, 5.4 - q * 0.02, 0.7, wall2, x, y + q, z, 0, -a, 0, 8);
    C(g, 6.6, 4.3, 2.6, wall2, x, y + 24, z, 0, -a, 0, 8); C(g, 6.6, 6.6, 1.5, paintM, x, y + 26, z, 0, -a, 0, 8); C(g, 6.15, 6.15, 1.5, win, x, y + 27.4, z, 0, -a, 0, 8);
    for (let q = 0; q < 8; q++) { const b = -a + (q / 8) * TAU + 0; B(g, 0.45, 1.6, 0.45, dark, x + Math.cos(b) * 6.35, y + 27.4, z + Math.sin(b) * 6.35, 0, -b); }
    C(g, 5.4, 7.2, 1.3, wall2, x, y + 28.8, z, 0, -a, 0, 8); C(g, 2, 2.4, 1.6, dark, x, y + 30.2, z, 0, 0, 0, 8);
    Rod(g, [x, y + 30, z], [x, y + 37, z], 0.14, steel); Rod(g, [x - 1.4, y + 34, z], [x + 1.4, y + 34, z], 0.09, steel); K.Sp(g, 0.42, warn, x, y + 37.2, z, 8);
    const s = i % 2 ? 1 : -1; Rod(g, [x + 2.6 * s, y + 29, z], [x + 2.6 * s, y + 31, z], 0.2, dark); C(g, 0.9, 0.7, 1.2, steel, x + 2.6 * s, y + 31.4, z, HP - 0.3, 0, 0, 10);
    const [lx, lz] = [x + Math.cos(a + Math.PI) * 5.3, z + Math.sin(a + Math.PI) * 5.3]; for (let q = 0; q < 14; q++) B(g, 1, 0.12, 0.3, dark, lx, y + 1 + q * 1.5, lz, 0, -a + HP);   // 안쪽 사다리
    col(x, lo - 4 + (h + 7) / 2, z, 4.6, (h + 7) / 2, 4.6);
  });

  // ── 핵심 자리: 두 단 받침 + 네 귀 실드 기둥 ──
  C(g, 10.5, 12, 3, base, 0, -0.9, 0, 0, 0, 0, 12); C(g, 9, 9.4, 1.4, slab, 0, 0.7, 0, 0, 0, 0, 12); C(g, 9.1, 9.1, 0.18, paintM, 0, 1.42, 0, 0, 0, 0, 12);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + 0.785, [x, z] = at(a, 15), y = H(x, z);
    T(g, 4.4, 4.4, 3.2, 3.2, 3.4, base, x, y + 0.6, z, 0, -a); T(g, 2.6, 2.6, 1.5, 1.5, 13, steel, x, y + 8.4, z, 0, -a);
    for (const q of [5, 8.5, 12]) B(g, 3 - q * 0.08, 0.5, 3 - q * 0.08, dark, x, y + q, z, 0, -a);
    C(g, 0.55, 0.55, 2, glowMat(0x7ac8ff, 1.3), x, y + 16, z, 0, 0, 0, 8); C(g, 1.5, 1.1, 0.5, dark, x, y + 17.2, z, 0, 0, 0, 8);
    col(x, y + 8, z, 1.1, 8, 1.1, -a);
  }

  // ── 기지 안팎 시설 (자리가 비어 있을 때만) ──
  const put = (x, z, rad, ry, f) => { if (!free(x, z, rad) || !ground(x, z)) return; const [lo, hi] = span(x, z, rad * 0.8); if (hi - lo > 5) return; keep.push([x, z, rad]); f(x, lo, z, ry); };
  const S = k >= 1.4 ? 1.15 : 1;
  const barrack = (x, y, z, ry) => { const m = skinMesh(new THREE.CylinderGeometry(3.6 * S, 3.6 * S, 12 * S, 12, 1, false, 0, Math.PI), tarp); m.rotation.set(0, ry, HP, "YXZ"); m.position.set(x, y - 0.1, z); m.castShadow = true; g.add(m); const cx = Math.cos(ry), sx = -Math.sin(ry); B(g, 12.6 * S, 1.2, 8 * S, base, x, y - 0.2, z, 0, ry); for (const s of [-1, 1]) { B(g, 0.3, 2.5 * S, 2.2 * S, dark, x + cx * s * 6.05 * S, y + 1.3 * S, z + sx * s * 6.05 * S, 0, ry); B(g, 0.35, 0.3, 1.6 * S, win, x + cx * s * 6.05 * S, y + 2.9 * S, z + sx * s * 6.05 * S, 0, ry); } for (const s of [-4, 0, 4]) { const r = skinMesh(new THREE.TorusGeometry(3.66 * S, 0.14, 5, 12, Math.PI), steel); r.position.set(x + cx * s * S, y - 0.1, z + sx * s * S); r.rotation.y = ry + HP; g.add(r); } col(x, y + 1.6 * S, z, 6 * S, 1.7 * S, 3 * S, ry); };
  const boxes = (x, y, z, ry) => { const M3 = [paintM, steel, crate], cx = Math.cos(ry), sx = -Math.sin(ry); [[-1.4, 0, 0], [1.4, 0, 1], [0, 1, 2]].forEach(([u, v, m]) => { const qx = x + sx * u * 1 * S, qz = z - cx * u * S; B(g, 6 * S, 2.5 * S, 2.5 * S, M3[m], qx, y + (1.25 + v * 2.5) * S, qz, 0, ry); for (const e of [-2.9, 2.9]) B(g, 0.2, 2.55 * S, 2.6 * S, dark, qx + cx * e * S, y + (1.25 + v * 2.5) * S, qz + sx * e * S, 0, ry); }); col(x, y + 2.5 * S, z, 3 * S, 2.5 * S, 2.7 * S, ry); };
  const tank = (x, y, z, ry) => { const cx = Math.cos(ry), sx = -Math.sin(ry); for (const s of [-1, 1]) { const qx = x + cx * s * 3.4 * S, qz = z + sx * s * 3.4 * S; C(g, 2.9 * S, 2.9 * S, 5.4 * S, steel, qx, y + 2.6 * S, qz, 0, 0, 0, 14); C(g, 0.8 * S, 2.9 * S, 1 * S, dark, qx, y + 5.8 * S, qz, 0, 0, 0, 14); C(g, 2.96 * S, 2.96 * S, 0.7, paintM, qx, y + 3.6 * S, qz, 0, 0, 0, 14); } B(g, 14 * S, 0.8, 7.4 * S, base, x, y, z, 0, ry); col(x, y + 3 * S, z, 6 * S, 3 * S, 2.7 * S, ry); };
  const bunker = (x, y, z, ry) => { T(g, 10 * S, 8 * S, 8 * S, 6 * S, 4.4 * S, wall, x, y + 1.6 * S, z, 0, ry); B(g, 9 * S, 0.7, 7 * S, wall2, x, y + 4 * S, z, 0, ry); const a = HP - ry, f = (v) => [x + Math.cos(a) * v, z + Math.sin(a) * v]; { const [qx, qz] = f(3.5 * S); B(g, 6 * S, 0.7 * S, 0.8, dark, qx, y + 2.7 * S, qz, 0, ry); } { const [qx, qz] = f(5.8 * S); T(g, 12 * S, 5 * S, 9 * S, 1.6, 2.4 * S, soil, qx, y + 0.5, qz, 0, ry); } col(x, y + 2.2 * S, z, 4.6 * S, 2.3 * S, 3.6 * S, ry); };
  // 관문 길로 나뉜 세 구역: 막사 줄 · 보급 창고와 연료 · 지휘 벙커. 구역마다 건물을 안쪽을 보게 줄 맞춰, 사이를 넉넉히 띄운다
  const KIND = [[barrack, barrack, barrack, barrack, barrack], [boxes, tank, boxes, tank, boxes], [bunker, boxes, bunker, barrack, bunker]], q = R / 116;
  const ROW = k >= 1.4 ? [[66, -34], [66, 34], [88, -52], [88, 52], [62, 0]] : [[70, -26], [70, 26]];
  PL.S.forEach((a, n) => ROW.forEach(([u0, v0], i) => { const u = u0 * q, v = v0 * q; put(Math.cos(a) * u - Math.sin(a) * v, Math.sin(a) * u + Math.cos(a) * v, 7 * S, -a + HP, KIND[n][i]); }));
  // 관문 밖 길목 벙커 · 관문 길가 등
  for (const a of GATE) {
    for (const s of [-1, 1]) { const [x, z] = at(a, R + 26); put(x - Math.sin(a) * s * 26, z + Math.cos(a) * s * 26, 6 * S, -a + HP, bunker); }
    for (let u = 28; u < R - 10; u += 22) for (const s of [-1, 1]) {
      const x = Math.cos(a) * u - Math.sin(a) * s * 7.5, z = Math.sin(a) * u + Math.cos(a) * s * 7.5; if (!ground(x, z)) continue; const y = H(x, z);
      C(g, 0.16, 0.24, 6, steel, x, y + 3, z); B(g, 0.4, 0.3, 2.2, dark, x + Math.sin(a) * s * 0.9, y + 6, z - Math.cos(a) * s * 0.9, 0, -a + HP + HP); B(g, 0.3, 0.12, 1.6, win, x + Math.sin(a) * s * 1.1, y + 5.8, z - Math.cos(a) * s * 1.1, 0, -a + HP + HP);
    }
  }
  g.userData.anim = []; mergeStatic(g); w.scene.add(g);
  return () => { w.scene.remove(g); for (const c0 of cols) if (c0 && w.col.remove) w.col.remove(c0); };
}
