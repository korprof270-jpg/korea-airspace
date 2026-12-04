// 네온 시티 외곽(city_r1) — 채움과 바깥: 구역 사이 동네(창고·차고지·주택가·공장·창고형 마트), 돌파 작전 반경(520)까지의 바깥 띠(비닐하우스 들판·아파트 단지·물류 창고 줄),
//  맵 밖 원경(북동쪽 네온 시티 스카이라인과 하늘탑, 나머지 방향 산 능선), 움직이는 것(고가 위 차량)과 경고등
//  · 북동쪽 바깥(요새 자리, 중심 약 241,-380)은 비워 둔다 — 돌파 작전의 적 본진이 선다
import * as THREE from "../../../vendor/three.module.min.js";
import { TRS, G, Geo, Rail, roundRect, fleet, aim, litMat, glowMat, ring, bar, gable, hip, tree } from "../city-kit.js";
import { DEG, MAG, CYA, YEL, GRN, ORG, RED, WARM, WHT, NEON, glow, P, conc, lit, dim, pick, pave, truck, bldg, shed, COOL, MID, BOXC, CARS, PAD } from "./city-r1-kit.js";
import { A_Z, A_Y, B_X, B_Y, B_S0, B_S1, bY, ROADS, RAIL_Z, CX0, CX1 } from "./city-r1-roads.js";

const _v = new THREE.Vector3();
export const FORT = [241, -380, 150];                     // 비워 둘 요새 자리 [x, z, 반경]
const inFort = (x, z, r = 0) => Math.hypot(x - FORT[0], z - FORT[1]) < FORT[2] + r;
const HOUSE = [0xb9ad9a, 0xa89a88, 0xc4b8a6, 0x9c8f80, 0x8a8f9a, 0xd0c4b0], ROOF = [0x7a3a2e, 0x3a4a5a, 0x5a3a2e, 0x2f5a4a, 0x6a4a3a];

// 작은 집(박공 지붕, 창 불빛 두 개)
function house(w, x, z, ry, s = 1) {
  const sx = 9 * s, sz = 7 * s, h = 5.6 * s, c = pick(w, HOUSE);
  w.box(x, 0, z, sx, h, sz, c, { ry, mat: "std:brick", tile: 3 });
  gable(w, x, h, z, sz + 0.8, 2.6 * s, sx + 0.8, pick(w, ROOF), { ry: ry + 90 });
  const k = Math.cos(ry * DEG), sn = Math.sin(ry * DEG);
  for (const e of [-2.2, 2.2]) glow(w, x + sn * (sz / 2 + 0.05) + k * e * s, 1.6 * s, z + k * (sz / 2 + 0.05) - sn * e * s, 1.4 * s, 1.2 * s, 0.06, dim(WARM, 0.42), { ry });
}

// ── 구역 사이 동네 ──
export function infill(w, K, keep) {
  const r = w.rand;
  // 남쪽 창고(인입선 끝 남쪽): 하역문이 철길 쪽
  pave(w, 35, 92, 76, 50, PAD);
  shed(w, 35, 80, 60, 30, 12, 0x6c7480, { face: 0, doors: 6, band: dim(MAG, 0.8) });
  K.signs.add("post", 35, 9.4, 95.08, 12, { height: 2.6 });
  // 트럭 차고지(운하 동쪽): 사무동 + 트레일러 줄
  pave(w, -55, 79, 48, 36, 0x4a4e58);
  w.box(-70, 0.18, 70, 12, 5, 9, 0x80796e, { mat: "lit:facadelit", tile: 10, ao: false }); glow(w, -70, 4.7, 74.56, 12, 0.2, 0.1, YEL);
  for (let i = 0; i < 4; i++) truck(w, -56 + i * 7, 86, 180, pick(w, BOXC), { len: 11, lights: false });
  // 외곽 주택가(요금소 서쪽, 남쪽 길 아래): 집 열넷 + 빌라 + 편의점
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    const x = -66 + i * 26 + (r() - 0.5) * 3, z = 176 + j * 26 + (r() - 0.5) * 3;
    if (i === 3 && j === 0) continue;
    if (!keep.free(x, z, 7)) continue;
    house(w, x, z, j % 2 ? 0 : 180, 0.95 + r() * 0.2);
    if (r() < 0.6) tree(w, x + 7, 0, z + 5, 0.8 + r() * 0.3, { hue: 0.28 });
  }
  bldg(w, K, 12, 176, 18, 12, 12, 0xa89a88, { neon: MAG });
  w.box(30, 0.18, 260, 14, 4.4, 10, 0x7a8496, { mat: "lit:facadelit", tile: 10, ao: false }); glow(w, 30, 0.5, 254.94, 10, 2.4, 0.1, dim(WARM, 0.5)); glow(w, 30, 4.2, 254.92, 14, 0.3, 0.1, GRN);
  K.signs.add("store", 30, 3.3, 254.86, 6, { ry: 180, height: 1.3 });
  // 서쪽 공장(모텔 북쪽): 굴뚝(빛 띠)이 멀리서 보인다
  pave(w, -200, -60, 52, 44, PAD);
  shed(w, -200, -62, 42, 30, 10, 0x5d6678, { face: 0, doors: 3, band: dim(ORG, 0.8) });
  w.cyl(-182, 0.18, -74, 1.8, 32, 0x8a8f9a, { mat: "std:concrete", tile: 4, rt: 1.3 });
  for (const y of [24, 29]) ring(w, -182, y, -74, 1.55, 0.2, y > 26 ? RED : WHT, { col: false, seg: 16, sides: 4 });
  K.beacons.push([-182, 32.8, -74, 0.45]);
  // 창고형 마트(남동): 큰 상자와 간판
  pave(w, 215, 248, 70, 56, PAD);
  w.box(215, 0.18, 258, 50, 11, 34, 0x5d6678, { mat: "std:panel", tile: 5 });
  P(w, 215, 11.18, 258, 50.6, 0.6, 34.6, 0x2c3138); glow(w, 215, 10.9, 240.94, 50, 0.25, 0.1, YEL);
  K.signs.add("mega", 215, 8, 240.88, 18, { ry: 180, height: 4.2 });
  glow(w, 215, 0.6, 240.94, 20, 3, 0.1, dim(WARM, 0.45)); w.pool(215, 0.22, 236, 12, WARM, 0.3);
  for (let i = 0; i < 10; i++) { if (r() < 0.35) continue; const x = 195 + i * 4.4; w.box(x, 0.2, 226, 1.8, 0.8, 4.3, CARS[(r() * 6) | 0], { mat: "paint" }); P(w, x, 1.0, 226.2, 1.6, 0.55, 2.2, 0x1c2430); }
  // 북동 대기 마당(요새로 가는 길목): 포장과 트레일러 한 줄
  pave(w, 205, -200, 150, 150, 0x42464f, "concrete");
  for (let i = 0; i < 5; i++) truck(w, 186 + i * 11, -134, 90, pick(w, BOXC), { len: 9, lights: false });
}

// 길가 가로등과 가로수: 구조물·비행로·구역을 피해서
export function streetside(w, K, keep) {
  const r = w.rand, clear = (x, z, rr) => keep.free(x, z, rr) && !w.col.blocked(_v.set(x, 3, z), rr) && !(x > CX0 - 3 && x < CX1 + 3);
  for (const [x0, z0, x1, z1, wd] of ROADS) {
    const ax = x0 === x1, a = Math.min(ax ? z0 : x0, ax ? z1 : x1), b = Math.max(ax ? z0 : x0, ax ? z1 : x1);
    for (let t = Math.max(a, -276) + 8; t < Math.min(b, 276); t += 34) for (const s of [-1, 1]) {
      const off = wd / 2 + 1.6, x = ax ? x0 + s * off : t, z = ax ? t : z0 + s * off;
      if (!clear(x, z, 1.5)) continue;
      w.lamp(x, z, 8, WARM, ax ? (s < 0 ? 90 : -90) : (s < 0 ? 0 : 180), 2.2);
    }
    for (let t = Math.max(a, -276) + 25; t < Math.min(b, 276); t += 17) for (const s of [-1, 1]) {
      if (r() < 0.45) continue;
      const off = wd / 2 + 5 + r() * 2, x = ax ? x0 + s * off : t, z = ax ? t : z0 + s * off;
      if (!clear(x, z, 4)) continue;
      tree(w, x, 0, z, 0.85 + r() * 0.35, { hue: 0.27 + r() * 0.06, lum: 0.17 });
    }
  }
}

// ── 돌파 작전 바깥 띠(280..520): 서 비닐하우스 들판 · 남 아파트 단지 · 북 물류 창고 줄 · 동 트럭 휴게소 ──
function greenhouses(w, x, z, n, len, alongZ = true) {
  for (let i = 0; i < n; i++) {
    const gx = alongZ ? x + i * 8 : x, gz = alongZ ? z : z + i * 8;
    w.mesh(G.cyl(10), TRS(gx, 0, gz, alongZ ? 0 : 90, 3.4, len, 3.4, 90), 0xc8d2da, "paint");
    glow(w, gx, 3.42, gz, alongZ ? 0.18 : len, 0.06, alongZ ? len : 0.18, dim(i % 2 ? 0xffc8f0 : 0xd8f0ff, 0.45));
    w.col.addBox(new THREE.Vector3(gx, 1.5, gz), alongZ ? new THREE.Vector3(3.2, 1.6, len / 2) : new THREE.Vector3(len / 2, 1.6, 3.2));
  }
}
export function beyond(w, K) {
  const r = w.rand;
  const ok = (x, z, rr) => Math.max(Math.abs(x), Math.abs(z)) > 284 + rr && !inFort(x, z, rr) && Math.abs(z - A_Z) > 18 + rr && Math.abs(x - B_X) > 16 + rr && Math.abs(z - RAIL_Z) > 8 + rr && !(x > CX0 - 6 - rr && x < CX1 + 6 + rr) && Math.abs(z - 40) > 10 + rr;
  // 서: 비닐하우스 들판(밭 바탕 + 하우스 묶음 + 농가)
  for (let gx = -500; gx <= -300; gx += 64) for (let gz = -460; gz <= 460; gz += 58) {
    const x = gx + (r() - 0.5) * 8, z = gz + (r() - 0.5) * 8;
    if (!ok(x + 20, z, 26)) continue;
    P(w, x + 20, 0.01, z, 54, 0.06, 50, r() < 0.5 ? 0x3a3428 : 0x2f3a2a, { mat: "std:dirt", tile: 6, ao: false });
    if (r() < 0.72) greenhouses(w, x, z, 6, 40, true); else { house(w, x + 12, z, r() < 0.5 ? 0 : 90, 1.1); tree(w, x + 26, 0, z + 8, 1.1, { hue: 0.29 }); }
  }
  // 남: 아파트 단지(25~32층, 창 불빛) + 상가
  const APT = [[-180, 360], [-140, 360], [-100, 360], [-180, 420], [-140, 420], [-100, 420], [-40, 400], [0, 400], [-40, 460], [0, 460], [160, 380], [200, 380], [160, 440], [200, 440]];
  APT.forEach(([x, z], i) => {
    const h = 62 + ((i * 37) % 30);
    bldg(w, K, x, z, 22, 14, h, pick(w, [0xa8a39a, 0x9a9da4, 0xb0a898]), { neon: [CYA, MAG, GRN, YEL][i % 4] });
    K.signs.add("a" + (101 + (i % 4)), x, h - 3, z + 7.08, 6, { height: 3 });
  });
  for (const [x, z] of [[-140, 320], [-20, 330], [180, 330]]) bldg(w, K, x, z, 40, 18, 9, 0x80796e, { neon: pick(w, NEON) });
  // 북(B 서쪽): 큰 물류 창고 줄
  for (const x of [-440, -330, -220, -30]) for (let j = 0; j < 2; j++) {
    const z = -340 - j * 90;
    if (inFort(x, z, 45) || Math.abs(x - B_X) < 60) continue;
    pave(w, x, z, 100, 70, PAD);
    shed(w, x, z, 84, 40, 13 + r() * 5, pick(w, [0x5d6678, 0x6c7480, 0x66758a]), { face: 0, doors: 7, band: dim(pick(w, [CYA, ORG, MAG]), 0.8) });
    for (let k = 0; k < 3; k++) if (r() < 0.7) truck(w, x - 30 + k * 26, z + 30, 180, pick(w, BOXC), { len: 11, lights: false });
  }
  // 동: 트럭 휴게소와 낮은 공장들
  for (const [x, z, sx, sz, h] of [[360, 60, 50, 30, 10], [440, 120, 60, 36, 12], [380, 220, 44, 28, 9], [460, 300, 50, 34, 11], [350, 380, 40, 30, 8], [440, -40, 56, 34, 12], [370, -60, 36, 26, 8]]) {
    if (!ok(x, z, Math.max(sx, sz) / 2)) continue;
    pave(w, x, z, sx + 20, sz + 20, PAD);
    shed(w, x, z, sx, sz, h, pick(w, [0x5d6678, 0x6c7480, 0x7a7384]), { face: 2, doors: 3, band: dim(pick(w, NEON), 0.75) });
  }
  // 바깥 띠 가로등 몇 줄(국도·B 남쪽)
  for (let t = 300; t <= 500; t += 40) { for (const s of [-1, 1]) w.lamp(s * t, 40 + 10.5, 8, WARM, 180, 2.2); w.lamp(B_X + 14, t, 8, WARM, -90, 2.2); }
  // 북동 요새 자리: 넓은 포장(적이 차지한 화물 공터)
  pave(w, FORT[0], FORT[1], 240, 240, 0x3e424c, "concrete");
  for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283; w.pool(FORT[0] + Math.cos(a) * 100, 0.22, FORT[1] + Math.sin(a) * 100, 14, WARM, 0.22); }
}

// ── 맵 밖 원경: 북동 네온 시티 스카이라인 + 하늘탑, 그 밖 방향은 어두운 능선 ──
export function skyline(w, K) {
  const r = w.rand;
  for (let i = 0; i < 74; i++) {
    const a = (-108 + (i / 74) * 118 + (r() - 0.5) * 2) * DEG, d = 600 + r() * 260, x = Math.cos(a) * d, z = Math.sin(a) * d;
    const core = 1 - Math.min(1, Math.abs(a / DEG + 50) / 60), s = 26 + r() * 26, h = 40 + core * 120 + r() * r() * 110;
    lit(w, x, 0, z, s, h, s * (0.7 + r() * 0.5), pick(w, COOL), { col: false, ry: r() * 40 });
    if (r() < 0.55) glow(w, x, h + 0.2, z, s * 0.9, 0.9, 0.9, pick(w, NEON), { ry: r() * 90 });
    if (r() < 0.3) glow(w, x, h * 0.55, z, 2, h * 0.3, 2, pick(w, NEON), { ry: r() * 90 });
    if (h > 90) K.beacons.push([x, h + 2, z, 1.6]);
  }
  // 하늘탑(도심 한가운데의 첨탑): 북동 약 760m
  const sa = -52 * DEG, sx = Math.cos(sa) * 760, sz = Math.sin(sa) * 760;
  w.cyl(sx, 0, sz, 16, 150, 0x5d6678, { col: false, mat: "lit:facadelit", tile: 24, rt: 11 });
  w.cyl(sx, 150, sz, 20, 14, 0x3a4050, { col: false, mat: "paint" });
  ring(w, sx, 157, sz, 20.4, 0.9, CYA, { col: false, seg: 40, sides: 4 }); ring(w, sx, 151, sz, 20.4, 0.7, MAG, { col: false, seg: 40, sides: 4 });
  w.cyl(sx, 164, sz, 9, 46, 0x6a7080, { col: false, mat: "lit:facadelit", tile: 24, rt: 4 });
  w.pipe(sx, 210, sz, sx, 285, sz, 1.6, 0xd8442e, { col: false });
  for (const y of [225, 250]) ring(w, sx, y, sz, 3.6, 0.5, y < 240 ? YEL : CYA, { col: false, seg: 20, sides: 4 });
  K.beacons.push([sx, 288, sz, 3.4], [sx, 212, sz, 2]);
  // 산 능선(남·서·북서 쪽)
  for (let i = 0; i < 13; i++) {
    const a = (20 + i * 22 + (r() - 0.5) * 8) * DEG, d = 950 + r() * 180, R = 220 + r() * 160, h = 70 + r() * 110;
    w.cone(Math.cos(a) * d, 0, Math.sin(a) * d, R, h, i % 2 ? 0x0d1326 : 0x121a30, { col: false, mat: "flat", grad: [0.7, 1.2] });
    if (i % 4 === 1) { const x = Math.cos(a) * d, z = Math.sin(a) * d; w.pipe(x, h - 3, z, x, h + 34, z, 1.6, 0x3a4660, { col: false }); K.beacons.push([x, h + 36, z, 2.6]); }
  }
}

// ── 움직이는 것: 고가 위 차량(A 동서·B 남북). 인스턴스 한 묶음, 프레임마다 할당 없음 ──
const _p = new THREE.Vector3(), _d = new THREE.Vector3();
export function traffic(w) {
  const car = new Geo(), lite = new Geo();
  car.box(0, 0.3, 0, 1.9, 0.75, 4.6, 0xffffff).box(0, 1.05, 0.25, 1.7, 0.6, 2.4, 0x1e2632);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) car.box(sx * 0.86, 0, sz * 1.5, 0.3, 0.7, 0.7, 0x101114);
  lite.box(0, 0.66, -2.32, 1.5, 0.16, 0.06, 0xfff2c0).box(0, 0.68, 2.32, 1.5, 0.14, 0.06, 0xff2020);
  const Bp = (x, up) => { const zs = [-530, B_S0, B_S1, 530]; const pts = zs.map((z) => [x, bY(z) + 0.05, z]); return up ? pts.reverse() : pts; };
  const loops = [
    [roundRect(-530, 530, A_Z - 4.2, A_Z + 4.2, 3, A_Y + 0.05, 3, true), 9, 24],
    [[...Bp(B_X - 5, false), ...Bp(B_X + 5, true)], 7, 20],
  ];
  const cars = [];
  loops.forEach(([pts, n, v], li) => { const rail = new Rail(pts, true); for (let k = 0; k < n; k++) cars.push({ rail, s: ((k + li * 0.41) / n) * rail.length, v: v * (0.88 + ((k * 7 + li * 3) % 5) * 0.06) }); });
  const bm = fleet(w, car.build(), litMat(), cars.length, true), lm = fleet(w, lite.build(), glowMat(w, 0.9), cars.length);
  const col = new THREE.Color();
  cars.forEach((c, i) => { bm.setColorAt(i, col.set(CARS[i % CARS.length])); w.rider([bm, i], [[0, 0.7, 0, 1.0, 0.7, 2.35]]); });
  w.updaters.push((dt) => {
    for (let i = 0; i < cars.length; i++) { const c = cars[i]; c.s += c.v * dt; c.rail.at(c.s, _p, _d); aim(bm, i, _p, _d); aim(lm, i, _p, _d); }
    bm.instanceMatrix.needsUpdate = lm.instanceMatrix.needsUpdate = true;
  });
}

// 항공 경고등: 한 메시. 깜빡이지 않고 아주 느리게 숨쉬기(9초 주기, 70~100%)
export function beacons(w, K) {
  const g = new Geo();
  for (const [x, y, z, s = 0.42] of K.beacons) g.add(new THREE.OctahedronGeometry(1, 0), TRS(x, y, z, 0, s, s, s), 0xff2a2a);
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true }), m = new THREE.Mesh(g.build(), mat), k = (w.env.glow ?? 2.4) * 1.2;
  m.frustumCulled = false; w.scene.add(m);
  w.updaters.push((dt, t) => mat.color.setScalar(k * (0.85 + 0.15 * Math.sin(t * 0.7))));
}
