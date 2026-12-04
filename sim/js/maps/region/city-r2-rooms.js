// 네온 시티 지하(city_r2) 방별 장식: 벽 조명·터널 갈비뼈·선로, 그리고 방마다의 랜드마크와 임무 장치 구조물
//  좌표는 city-r2.js 의 layout() 방 배치를 따른다. 비행로(LANES) 양옆 11m 안에는 충돌체를 두지 않는다(바닥 가까운 낮은 것·8m 넘게 높은 것 제외)
import * as THREE from "../../../vendor/three.module.min.js";
import { DEG, MAG, CYA, YEL, GRN, ORG, VIO, RED, WARM, ring, bar, Geo, G, TRS } from "../city-kit.js";

const glow = (w, x, y, z, sx, sy, sz, c, o) => w.box(x, y, z, sx, sy, sz, c, { mat: "glow", col: false, ...o });
const dim = (c, k) => new THREE.Color(c).multiplyScalar(k).getHex();
const BLU = 0x2f8cff, SODIUM = 0xffb050, TUBE = 0xe8f0ff, DAY = 0xd6e8ff;

// 비행로 중심선까지 거리
function laneDist(LANES, x, z) {
  let d = 1e9;
  for (const L of LANES) for (let i = 1; i < L.pts.length; i++) {
    const [ax, az] = L.pts[i - 1], [bx, bz] = L.pts[i], dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2));
    d = Math.min(d, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return d;
}

// ── 공통: 벽 조명(비상등 — 깜빡이지 않는 고정 빛)과 바닥 불빛 ──
function wallLights(w, cv, T, WY) {
  const COL = { [T.tunnel]: [dim(CYA, 0.85), WARM], [T.metro]: [TUBE], [T.sewer]: [SODIUM], [T.chan]: [SODIUM], [T.cistern]: [0xffc070], [T.depot]: [WARM], [T.power]: [0x9fe8ff],
    [T.dig]: [0xff9a50], [T.shelter]: [0xd8ffe0], [T.old]: [dim(WARM, 0.6)], [T.vent]: [TUBE], [T.bed]: [TUBE] };
  for (const r of cv.runs) {
    const cols = COL[r.th]; if (!cols || r.len < 6) continue;
    const n = Math.max(1, Math.floor(r.len / 14)), H = r.c - r.f, y = r.f + Math.min(Math.max(H - 3.2, 2.4), r.th === T.dig ? 9 : 5.2);
    for (let k = 0; k < n; k++) {
      const t = ((k + 0.5) / n) * r.len, c = cols[k % cols.length];
      const x = r.z0 === r.z1 ? r.x0 + t : r.x0 + r.nx * 0.45, z = r.z0 === r.z1 ? r.z0 + r.nz * 0.45 : r.z0 + t, along = r.z0 === r.z1;
      w.box(x, y - 0.12, z, along ? 1.7 : 0.35, 0.55, along ? 0.35 : 1.7, 0x22252c, { col: false });
      glow(w, x + r.nx * 0.1, y - 0.02, z + r.nz * 0.1, along ? 1.4 : 0.3, 0.32, along ? 0.3 : 1.4, c);
      const px = x + r.nx * 3, pz = z + r.nz * 3, fy = Math.max(cv.floorAt(px, pz), WY);
      w.pool(px, fy + 0.04, pz, 5.5, c, 0.3);
    }
  }
}

// ── 터널: 갈비뼈 테·선로·천장 등·케이블 선반·제트 팬 ──
function tunnels(w, cv, T) {
  for (const r of cv.rooms) {
    if (!r.axis) continue;
    const AX = r.axis === "x", a0 = AX ? r.x0 : r.z0, a1 = AX ? r.x1 : r.z1, b0 = AX ? r.z0 : r.x0, b1 = AX ? r.z1 : r.x1, W = b1 - b0, bc = (b0 + b1) / 2, f = r.floor, c = r.ceil;
    const at = (a, b) => (AX ? [a, b] : [b, a]);
    const sewer = r.th === T.sewer, ribC = sewer ? 0x5a4a3c : 0x4a4e56;
    for (let a = a0 + 6; a <= a1 - 5; a += 12) {
      for (const s of [-1, 1]) { const [x, z] = at(a, bc + s * (W / 2 - 0.7)), [ox, oz] = at(a, bc + s * (W / 2 + 1)); if (cv.open(ox, oz)) continue; w.box(x, f, z, AX ? 1.2 : 1.4, c - f, AX ? 1.4 : 1.2, ribC, { mat: sewer ? "std:brick" : "std:concrete", tile: 3, ao: false }); }
      const [x, z] = at(a, bc);
      w.box(x, c - 1.1, z, AX ? 1.2 : W, 1.1, AX ? W : 1.2, ribC, { mat: sewer ? "std:brick" : "std:concrete", tile: 3, col: false, ao: false });
      const [lx, lz] = at(a + 6, bc);   // 갈비뼈 사이 천장 형광등
      glow(w, lx, c - 0.25, lz, AX ? 3.2 : 0.35, 0.14, AX ? 0.35 : 3.2, dim(TUBE, 0.85));
    }
    // 케이블 선반(한쪽 벽, 천장 아래)
    const [kx, kz] = at((a0 + a1) / 2, b0 + 1.2);
    w.box(kx, c - 3.6, kz, AX ? a1 - a0 : 0.8, 0.3, AX ? 0.8 : a1 - a0, 0x30343c, { col: false });
    glow(w, kx, c - 3.3, kz, AX ? a1 - a0 : 0.12, 0.08, AX ? 0.12 : a1 - a0, r.name === "tunE" ? YEL : dim(ORG, 0.6));
    if (r.name === "tunE") for (const [k, cc] of [[2.2, MAG], [3.2, CYA]]) { const [qx, qz] = at((a0 + a1) / 2, b1 - k + 0.4); w.box(qx, c - 4.2 - k, qz, AX ? a1 - a0 : 0.7, 0.25, AX ? 0.7 : a1 - a0, 0x2a2e36, { col: false }); glow(w, qx, c - 3.95 - k, qz, AX ? a1 - a0 : 0.1, 0.06, AX ? 0.1 : a1 - a0, dim(cc, 0.7)); }
    // 선로(지하철 본선만): 복선
    if (!sewer && W >= 24 && (r.name === "tunS" || r.name === "tunW")) {
      for (const s of [-1, 1]) {
        const tb = bc + s * W * 0.24, [x, z] = at((a0 + a1) / 2, tb);
        w.box(x, f, z, AX ? a1 - a0 : 3.4, 0.06, AX ? 3.4 : a1 - a0, 0x2c2a28, { col: false, ao: false, mat: "std:dirt", tile: 2 });
        for (const g of [-0.75, 0.75]) { const [rx, rz] = at((a0 + a1) / 2, tb + g); w.box(rx, f + 0.06, rz, AX ? a1 - a0 : 0.12, 0.16, AX ? 0.12 : a1 - a0, 0x8a8e96, { col: false, mat: "metal" }); }
      }
      // 제트 팬(천장 양옆, 40m 마다)
      for (let a = a0 + 20; a < a1 - 10; a += 40) for (const s of [-1, 1]) {
        const [x0, z0] = at(a - 3, bc + s * (W / 2 - 3.6)), [x1, z1] = at(a + 3, bc + s * (W / 2 - 3.6));
        w.pipe(x0, c - 2.4, z0, x1, c - 2.4, z1, 1.0, 0x6a6e76, { mat: "metal" });
        const [hx, hz] = at(a, bc + s * (W / 2 - 3.6)); bar(w, hx, c - 1.4, hz, hx, c, hz, 0.08, 0x30343c);
      }
    }
    // 하수 관거: 물길 양옆 난간
    if (sewer) for (const s of [-1, 1]) { const [x, z] = at((a0 + a1) / 2, bc + s * 6.3); w.box(x, f + 0.9, z, AX ? a1 - a0 : 0.1, 0.1, AX ? 0.1 : a1 - a0, 0x8a7a50, { col: false, mat: "metal" }); glow(w, x, f + 0.02, z, AX ? a1 - a0 : 0.2, 0.04, AX ? 0.2 : a1 - a0, dim(YEL, 0.6)); }
  }
}

// 지하철 객차 한 줄(x 방향). dark: 불 꺼진 열차
function train(w, x0, x1, z, y, stripe, o = {}) {
  const L = 17.5, n = Math.max(1, Math.floor((x1 - x0 + 1) / (L + 1))), body = o.body ?? 0xc8ccd2, win = o.dark ? dim(WARM, 0.18) : dim(WARM, 0.55);
  for (let i = 0; i < n; i++) {
    const cx = x0 + L / 2 + i * (L + 1);
    w.box(cx, y + 0.7, z, L, 3.4, 3.0, body, { mat: "paint" });
    w.box(cx, y, z, L - 2, 0.7, 2.4, 0x22252a, { col: false });
    w.box(cx, y + 4.1, z, L - 0.4, 0.3, 2.5, 0x7a7e86, { col: false });
    for (const s of [-1, 1]) {
      glow(w, cx, y + 2.1, z + s * 1.52, L - 2.4, 0.9, 0.04, win);
      w.box(cx, y + 1.3, z + s * 1.52, L, 0.28, 0.06, stripe, { mat: "paint", col: false });
      for (const d of [-5, 0, 5]) w.box(cx + d, y + 0.8, z + s * 1.53, 1.3, 2.6, 0.05, dim(body, 0.75), { col: false });
    }
    if (i === 0 || i === n - 1) { const e = i === 0 ? -1 : 1; glow(w, cx + e * (L / 2 + 0.02), y + 1.2, z, 0.04, 0.35, 2.2, o.dark ? dim(RED, 0.3) : e < 0 ? WARM : dim(RED, 0.7)); }
  }
}

// ── 민방위 대피 기지 (출발) ──
function shelter(w, K) {
  const cx = -167, cz = 167;
  for (const [R, c, t] of [[9, BLU, 0.22], [15, BLU, 0.14], [21, dim(BLU, 0.6), 0.1]]) ring(w, cx, 0.12, cz, R, t, c, { col: false, seg: 56, sides: 4 });
  w.pool(cx, 0.06, cz, 24, BLU, 0.3);
  // 방폭문(서쪽 벽)
  w.box(-205.2, 0, cz, 1.2, 17, 20, 0x30363e, { col: false });
  ring(w, -204.5, 8.5, cz, 7.2, 0.7, 0x8a9098, { axis: "x", mat: "metal", col: false, seg: 40, sides: 8 });
  w.box(-204.6, 1.5, cz, 0.6, 14, 14, 0x6a7078, { mat: "std:panel", tile: 3, col: false });
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; w.box(-204.2, 8.5 + Math.sin(a) * 5, cz + Math.cos(a) * 5, 0.5, 1.2, 1.2, 0x9aa0a8, { col: false, mat: "metal" }); }
  glow(w, -204.2, 16.6, cz, 0.2, 0.3, 14, dim(GRN, 0.8));
  K.add("shelter", -204.5, 19.2, cz, 9, { ry: 90 });
  // 기둥 넷(초록 민방위 띠)
  for (const [x, z] of [[-190, 144], [-144, 144], [-190, 190], [-144, 190]]) { w.box(x, 0, z, 2.6, 22, 2.6, 0x7a8478, { mat: "std:concrete", tile: 4, ao: false }); w.box(x, 1.6, z, 2.8, 0.6, 2.8, 0x2f5a3e, { col: false, mat: "paint" }); glow(w, x, 6, z, 2.75, 0.2, 2.75, dim(GRN, 0.6)); }
  // 보급 상자·간이 침상(남쪽·북쪽 벽가)
  const r = w.rand;
  for (let x = -200; x <= -136; x += 6) {
    if (x > -186 && x < -154) continue;   // 서부 본선 터널 입구
    const n = 1 + ((r() * 2) | 0);
    for (let k = 0; k < n; k++) w.box(x, k * 1.6, 132.5, 2.2, 1.55, 2.2, [0x4a5a3a, 0x5a5a4a, 0x3a4a5a][Math.abs(x / 6 + k) % 3], { mat: "std:wood", tile: 2 });
  }
  for (let x = -198; x <= -138; x += 5) { w.box(x, 0, 201.5, 2, 0.7, 4.2, 0x5a6470, { col: false }); w.box(x, 0.7, 202.8, 1.9, 0.25, 1.2, 0xd0d4d8, { col: false }); }
  glow(w, -167, 21.6, 167, 30, 0.12, 0.6, dim(TUBE, 0.7)); glow(w, -167, 21.6, 167, 0.6, 0.12, 30, dim(TUBE, 0.7));
  K.add("exit", -128.6, 14, 190, 6, { ry: -90 });
}

// ── 중앙 환승역: 승강장 둘(2호선 북·5호선 남), 선로 넷, 중2층 연결 다리, 멈춘 열차 ──
function station(w, K, LANES) {
  const X0 = -206, X1 = -96;
  for (const [pz, lc] of [[-52, GRN], [14, VIO]]) {
    // 승강장 끝 노란 점자 띠와 의자
    for (const e of [-1, 1]) w.box((X0 + X1) / 2, 0.01, pz + e * 5.6, X1 - X0 - 2, 0.03, 0.6, 0xd8b830, { col: false, ao: false, mat: "paint" });
    for (let x = -199; x <= -101; x += 14) {
      if (laneDist(LANES, x, pz) < 11.5) continue;
      w.box(x, 0, pz, 1.6, 32, 1.6, 0xd4d8dc, { mat: "std:panel", tile: 2, ao: false });
      glow(w, x, 3.2, pz, 1.7, 0.3, 1.7, lc);
      w.box(x + 4, 0, pz, 2.4, 0.5, 0.6, 0x5a6470, { col: false });
    }
    glow(w, (X0 + X1) / 2, 2.6, pz < 0 ? -71.5 : 29.5, X1 - X0, 0.35, 0.1, lc);       // 벽의 노선 색 띠
    for (let x = -196; x <= -104; x += 12) glow(w, x, 31.6, pz, 7, 0.14, 0.5, dim(TUBE, 0.9));
  }
  for (let x = -196; x <= -104; x += 12) glow(w, x, 31.6, -21, 7, 0.14, 0.5, dim(TUBE, 0.9));
  // 선로: 자갈 바닥 위 레일 둘, 양 끝 벽의 터널 입구(어두운 아치)
  for (const bz of [-62, -42, 4, 24]) {
    for (const g of [-0.75, 0.75]) w.box((X0 + X1) / 2, -1.1, bz + g, X1 - X0, 0.16, 0.12, 0x8a8e96, { col: false, mat: "metal" });
    for (const [x, s] of [[X0 + 0.5, 1], [X1 - 0.5, -1]]) {
      w.box(x, -1.1, bz, 0.3, 6.6, 7.4, 0x07080b, { col: false });
      w.box(x + s * 0.2, 5.5, bz, 0.4, 0.8, 8.6, 0x30343c, { col: false });
      for (const e of [-1, 1]) w.box(x + s * 0.2, -1.1, bz + e * 4, 0.4, 7.4, 0.6, 0x30343c, { col: false });
      glow(w, x + s * 0.4, 5.3, bz, 0.06, 0.12, 7.6, bz < -20 ? dim(GRN, 0.7) : dim(VIO, 0.7));
    }
  }
  // 멈춘 열차: 2호선 북쪽 선로, 5호선 남쪽 선로
  train(w, -148, -98, -62, -1.1, GRN);
  train(w, -150, -100, 24, -1.1, VIO, { dark: true });
  // 중2층 연결 다리(x -136..-124, 높이 12): 승강장 위 기둥으로 받친다. 아래로 지나갈 수 있다
  w.box(-130, 12, -21, 12, 0.6, 102, 0x8a8e96, { mat: "std:panel", tile: 3 });
  for (const s of [-1, 1]) { w.box(-130 + s * 5.9, 12.6, -21, 0.12, 1.1, 102, 0x9aa0a8, { col: false, mat: "metal" }); glow(w, -130 + s * 5.95, 13.7, -21, 0.08, 0.08, 102, dim(CYA, 0.8)); glow(w, -130 + s * 6.02, 11.9, -21, 0.06, 0.25, 102, dim(TUBE, 0.6)); }
  for (const pz of [-52, 14]) for (const s of [-1, 1]) w.box(-130 + s * 4, 0, pz, 1.2, 12, 1.2, 0xb8bcc2, { mat: "std:panel", tile: 2 });
  // 에스컬레이터(승강장 → 다리)
  for (const pz of [-48.4, 18.4]) { w.box(-146, 5.9, pz, 22.4, 0.5, 2.4, 0x5a5e66, { rz: 30, col: false }); glow(w, -146, 6.5, pz - 1.25, 22.4, 0.08, 0.08, dim(TUBE, 0.6), { rz: 30 }); }
  // 신호 제어반(사수 장치): 다리 위
  for (const z of [-18, -26]) { w.box(-130, 12.6, z, 1.6, 1.2, 1.4, 0x30343c); glow(w, -130 + 0.82, 13.4, z, 0.04, 0.5, 1.1, dim(GRN, 0.8)); glow(w, -130, 13.82, z, 1.4, 0.04, 1.2, dim(CYA, 0.6)); }
  // 매달린 환승 간판과 노선도
  for (const x of [-180, -112]) { K.add("xfer", x, 22, -21, 13, { ry: 90, back: "xfer" }); bar(w, x, 25.3, -25, x, 32, -25, 0.05, 0x30343c); bar(w, x, 25.3, -17, x, 32, -17, 0.05, 0x30343c); }
  K.add("line2", -170, 8, -71.5, 8); K.add("line2", -110, 8, -71.5, 8);
  K.add("line5", -175, 8, 29.5, 8, { ry: 180 }); K.add("line5", -112, 8, 29.5, 8, { ry: 180 });
  K.add("map", -205.5, 15, -21, 20, { ry: 90 });
  K.add("exit", -96.6, 10, -48, 5, { ry: -90 });
  w.pool(-150, 0.04, -21, 26, dim(TUBE, 0.8), 0.18);
  w.gap("중2층 다리 밑", -130, 5.5, -21, 90, 34, 10, 260);
}

// ── 침수된 하수 합류 교차점: 물 위 보도, 큰 배출관과 물줄기, 수문 셋(연쇄 장치), 소용돌이 낙하구 ──
function sewer(w, K, WY) {
  // 보도 가장자리 노란 띠와 난간
  const edge = (x0, x1, z0, z1) => { glow(w, (x0 + x1) / 2, 0.03, (z0 + z1) / 2, Math.max(0.2, x1 - x0), 0.04, Math.max(0.2, z1 - z0), dim(YEL, 0.5)); w.box((x0 + x1) / 2, 0.95, (z0 + z1) / 2, Math.max(0.1, x1 - x0), 0.1, Math.max(0.1, z1 - z0), 0x8a7a50, { col: false, mat: "metal" }); };
  edge(-200, -114, -200.2, -199.8); edge(-200, -168, -120.2, -119.8); edge(-156, -114, -120.2, -119.8); edge(-200.2, -199.8, -200, -120); edge(-114.2, -113.8, -200, -168); edge(-114.2, -113.8, -162, -120);
  for (const x of [-160.2, -155.8]) { edge(x - 0.1, x + 0.1, -200, -162); edge(x - 0.1, x + 0.1, -158, -120); }
  for (const z of [-162.2, -157.8]) { edge(-200, -160, z - 0.1, z + 0.1); edge(-156, -114, z - 0.1, z + 0.1); }
  // 북쪽 벽 큰 배출관 둘 + 물줄기(반투명) + 거품
  for (const [x, y] of [[-182, 9], [-135, 11]]) {
    w.box(x, y - 5.4, -205.4, 11, 10.8, 0.4, 0x0a0c0e, { col: false });
    ring(w, x, y, -205.2, 5.4, 0.8, 0x6a5a48, { axis: "z", col: false, seg: 32, sides: 6, mat: "std" });
    w.box(x, WY, -203.4, 7, y - 4.6 - WY, 0.5, 0x8ac8d8, { mat: "glass", col: false });
    w.box(x, WY + 0.02, -201, 9, 0.1, 5, 0xbfe6f0, { mat: "glass", col: false });
    w.pool(x, WY + 0.05, -200, 9, 0xbfe6f0, 0.35);
  }
  // 소용돌이 낙하구(북서 물 구역 가운데): 빛나는 고리
  ring(w, -180, WY + 0.08, -181, 7, 0.35, dim(CYA, 0.8), { col: false, seg: 48, sides: 4 });
  ring(w, -180, WY + 0.08, -181, 4, 0.25, dim(CYA, 0.6), { col: false, seg: 40, sides: 4 });
  w.box(-180, WY - 0.6, -181, 7, 0.62, 7, 0x061016, { col: false, ry: 45 });
  w.pool(-180, WY + 0.06, -181, 12, CYA, 0.3);
  // 수문 셋(연쇄 폭파 장치: 권양기 집). 수문 날개는 위로 올려 둔 상태(아래 8m 넘게 비움)
  const gate = (x, z, alongX, span, top) => {
    const h = span / 2;
    for (const s of [-1, 1]) { const px = x + (alongX ? s * h : 0), pz = z + (alongX ? 0 : s * h); w.box(px, 0, pz, 1.4, top, 1.4, 0x5a5e66, { mat: "std:concrete", tile: 3 }); }
    w.box(x, top - 1.4, z, alongX ? span + 1.4 : 1.6, 1.4, alongX ? 1.6 : span + 1.4, 0x4a4e56, { mat: "std:concrete", tile: 3 });
    w.box(x, top - 4.6, z, alongX ? span - 1.6 : 0.5, 3.2, alongX ? 0.5 : span - 1.6, 0x6a5038, { mat: "std:corrug", tile: 2 });
    w.box(x, top, z, 4, 3, 3, 0x7a6a3a, { mat: "paint" });
    glow(w, x, top + 3.02, z, 3.4, 0.08, 2.4, dim(ORG, 0.7)); glow(w, x + (alongX ? 0 : 1.52), top + 1.6, z + (alongX ? 1.52 : 0), alongX ? 1.4 : 0.05, 0.5, alongX ? 0.05 : 1.4, dim(RED, 0.7));
    bar(w, x, top + 1.5, z, x, top - 3.2, z, 0.12, 0x2c3138, "metal");
  };
  gate(-162, -117, true, 24, 11);
  gate(-111, -165, false, 12, 11);
  gate(-135, -203, true, 14, 13);
  K.add("sewer", -162, 19.5, -114.6, 9, { ry: 180 });
  K.add("danger", -108.6, 8, -190, 5, { ry: -90 });
  w.gap("하수 관거 물길 위", -162, 3, -93, 0, 11, 7, 300);
}

// ── 환기 수직구: 하늘빛이 떨어지는 사각 수직구 셋, 철망과 구멍, 천천히 도는 팬, 바닥의 대형 환기 팬 셋(파괴 장치) ──
function vent(w, K) {
  const fans = [];
  for (const [x0, z0] of [[-48, -200], [-14, -200], [-30, -152]]) {
    const x = x0 + 8, z = z0 + 8, gy = 34, hx = x + 3.5, hz = z + 3.5;   // 철망 구멍(7m)은 수직구 남동쪽
    // 철망 충돌판(구멍을 뺀 네 조각)과 철망 살
    const hole = [hx - 3.5, hx + 3.5, hz - 3.5, hz + 3.5];
    for (const [ax, bx, az, bz] of [[x0, x0 + 16, z0, hole[2]], [x0, x0 + 16, hole[3], z0 + 16], [x0, hole[0], hole[2], hole[3]], [hole[1], x0 + 16, hole[2], hole[3]]]) {
      if (bx - ax < 0.2 || bz - az < 0.2) continue;
      w.box((ax + bx) / 2, gy - 0.15, (az + bz) / 2, bx - ax, 0.1, bz - az, 0x1a1c20, { col: true, ao: false });
    }
    for (let k = 1; k < 10; k++) {
      const t = x0 + k * 1.6, u = z0 + k * 1.6;
      w.box(t, gy - 0.5, z, 0.16, 0.5, 16, 0x6a6e76, { col: false, mat: "metal" });
      w.box(x, gy - 0.5, u, 16, 0.5, 0.16, 0x6a6e76, { col: false, mat: "metal" });
    }
    w.box(hx, gy - 0.6, hz, 7.4, 0.6, 0.3, dim(YEL, 0.8), { col: false, mat: "glow" });
    for (const e of [-1, 1]) w.box(hx + e * 3.65, gy - 0.6, hz, 0.3, 0.6, 7.4, dim(YEL, 0.8), { col: false, mat: "glow" });
    w.gap("수직구 철망 구멍", hx, gy - 0.2, hz, 0, 6.6, 6.6, 650, -90);
    // 꼭대기 하늘빛(지상 환기탑 창살)과 내려오는 빛줄기
    glow(w, x, 77.2, z, 15.6, 0.3, 15.6, DAY);
    for (let k = -3; k <= 3; k++) { w.box(x + k * 2.2, 76.6, z, 0.3, 0.5, 15.8, 0x2a2e34, { col: false }); }
    w.shaft(x, 77, z, 1, 8.5, 77, DAY, 0.07);
    w.pool(x, 0.05, z, 12, DAY, 0.6);
    w.box(x, 0.01, z, 15, 0.03, 15, 0xdadada, { col: false, ao: false, mat: "std:hazard", tile: 2 });
    // 수직구 속 팬(천천히 돈다, 충돌은 가운데 축만)
    w.cyl(x, 50, z, 1.2, 2.4, 0x3a3e46, { mat: "metal" });
    for (const s of [-1, 1]) w.box(x, 51, z + s * 4.5, 0.5, 0.5, 7, 0x3a3e46, { col: false }), w.box(x + s * 4.5, 51, z, 7, 0.5, 0.5, 0x3a3e46, { col: false });
    fans.push([x, 51.3, z]);
  }
  const fg = new Geo();
  for (let i = 0; i < 5; i++) fg.box(0, -0.15, 3.6, 1.4, 0.3, 6.4, 0x7a7e86, i * 72, 0, 12);
  const fanGeo = fg.build(), fanMat = new THREE.MeshLambertMaterial({ vertexColors: true }), fm = [];
  for (const [x, y, z] of fans) { const m = new THREE.Mesh(fanGeo, fanMat); m.position.set(x, y, z); w.scene.add(m); fm.push(m); }
  w.disposables.push(fanGeo);
  w.updaters.push((dt) => { for (let i = 0; i < fm.length; i++) fm[i].rotation.y += dt * (0.55 + i * 0.12); });
  // 대형 환기 팬 셋(북쪽 벽, 파괴 장치): 원통 팬 + 앞 보호망 + 모터
  for (const x of [-42, -18, 6]) {
    w.box(x, 0, -200, 7, 2.4, 9, 0x4a4e56, { mat: "std:concrete", tile: 3 });
    w.pipe(x, 7, -205, x, 7, -195.5, 4.4, 0x5a6068, { mat: "metal" });
    ring(w, x, 7, -195.2, 4.5, 0.35, dim(CYA, 0.8), { axis: "z", col: false, seg: 36, sides: 4 });
    for (let k = -3; k <= 3; k++) w.box(x + k * 1.2, 7 - Math.sqrt(Math.max(0, 16 - (k * 1.2) ** 2)), -194.9, 0.12, 2 * Math.sqrt(Math.max(0, 16 - (k * 1.2) ** 2)), 0.12, 0x8a8e96, { col: false, mat: "metal" });
    w.cyl(x, 5.6, -194.8, 1.1, 2.8, 0x30343c, { col: false });
    glow(w, x, 7, -194.6, 0.8, 0.8, 0.1, dim(RED, 0.8));
    w.pool(x, 0.05, -191, 7, CYA, 0.3);
  }
  // 동쪽 벽 점검 통로(높이 14, 터널 입구는 비움)
  for (const [z0, z1] of [[-204, -182], [-148, -120]]) {
    w.box(11.5, 14, (z0 + z1) / 2, 3, 0.4, z1 - z0, 0x5a5e66, { mat: "metal" });
    glow(w, 10, 15.1, (z0 + z1) / 2, 0.08, 0.08, z1 - z0, dim(YEL, 0.7));
    for (let z = z0 + 3; z < z1; z += 8) bar(w, 10.2, 14, z, 10.2, 34, z, 0.06, 0x30343c);
  }
  K.add("vent", -40, 12, -118.6, 9, { ry: 180 }); K.add("vent", -2, 12, -118.6, 9, { ry: 180 });
  K.add("danger", -55.6, 10, -132, 5, { ry: 90 });
}

// ── 빗물 저류조: 기둥의 대성당(사각 기둥 줄), 물에 잠긴 바닥, 서쪽 벽 회랑과 배수 펌프 둘(사수 장치), 높은 유입구의 물줄기 ──
function cistern(w, K, LANES, WY) {
  const F = -2.6, C = 38, open = [[-38, 44, 22], [6, -20, 22], [-12, -62, 18]];   // 구역 가운데·결전장(작전 6: 저류조 북동쪽 · 작전 7: 북쪽)은 비운다
  for (let i = 0; i < 7; i++) for (let j = 0; j < 9; j++) {
    const x = -68 + i * 16, z = -60 + j * 17;
    if (open.some(([ox, oz, r]) => Math.hypot(x - ox, z - oz) < r)) continue;
    if (laneDist(LANES, x, z) < 12.5) continue;
    if (x > 18 && z < -18) continue;   // 굴착 돌파구 턱
    w.box(x, F, z, 2.4, C - F, 6, 0x767a80, { mat: "std:concrete", tile: 6, ao: false });
    w.box(x, F, z, 2.7, 3.1, 6.3, 0x3c4044, { col: false, ao: false });                          // 물때
    w.box(x, C - 2.2, z, 4.2, 2.2, 8, 0x6a6e74, { col: false, mat: "std:concrete", tile: 4 });      // 기둥머리
    const lit = (i + j) % 2 === 0;
    if (lit) for (const s of [-1, 1]) { glow(w, x + s * 1.26, 14, z, 0.1, 0.6, 1.4, 0xffc070); w.pool(x + s * 5, WY + 0.04, z, 6, 0xffc070, 0.3); }
    glow(w, x, 4.6, z, 2.5, 0.12, 6.1, dim(CYA, 0.55));
  }
  // 수위 눈금 기둥(물가)
  for (const [x, z] of [[-76, -66], [36, 80], [-76, 80]]) { w.box(x, F, z, 0.5, 9, 0.5, 0xdadada, { col: false, mat: "std:hazard", tile: 1 }); }
  // 서쪽 벽 회랑(높이 8, 터널 입구는 비움)과 배수 펌프 둘
  for (const [z0, z1] of [[-70, -36], [-6, 54]]) {
    w.box(-77, 8, (z0 + z1) / 2, 6, 0.5, z1 - z0, 0x5a5e66, { mat: "metal" });
    glow(w, -74.1, 9.6, (z0 + z1) / 2, 0.08, 0.08, z1 - z0, dim(YEL, 0.7));
    for (let z = z0 + 4; z < z1; z += 10) w.box(-74.4, F, z, 0.5, 8 - F, 0.5, 0x4a4e56, { col: false });
  }
  for (const z of [-50, 20]) {
    w.cyl(-74, F, z, 2.6, 10.6, 0x3a5a6a, { mat: "paint" });
    w.cyl(-74, 8, z, 1.4, 2.6, 0x5a6068, { mat: "metal" });
    w.pipe(-74, 9.5, z, -79.6, 9.5, z, 1.0, 0x3a5a6a, { mat: "paint" });
    ring(w, -74, 4, z, 2.75, 0.18, dim(CYA, 0.8), { col: false, seg: 28, sides: 4 });
    glow(w, -72.6, 8.6, z, 0.06, 0.4, 1.4, dim(GRN, 0.8));
    w.pool(-70, WY + 0.04, z, 8, CYA, 0.35);
  }
  // 높은 유입구(북·동·남 벽)와 물줄기
  for (const [x, z, ax] of [[-58, -71.6, "z"], [8, -71.6, "z"], [39.6, 56, "x"], [-34, 83.6, "z"]]) {
    const y = 24, inX = ax === "x";
    w.box(x, y - 4.8, z, inX ? 0.4 : 9.6, 9.6, inX ? 9.6 : 0.4, 0x0a0c0e, { col: false });
    ring(w, x, y, z, 4.8, 0.7, 0x5a5e66, { axis: ax, col: false, seg: 32, sides: 6, mat: "std" });
    const sx = inX ? -1 : 0, sz = inX ? 0 : z < 0 ? 1 : -1;
    w.box(x + sx * 1.2, WY, z + sz * 1.2, inX ? 0.5 : 6, y - 4.3 - WY, inX ? 6 : 0.5, 0x8ac8d8, { mat: "glass", col: false });
    w.pool(x + sx * 5, WY + 0.05, z + sz * 5, 10, 0xbfe6f0, 0.4);
  }
  // 굴착 돌파구 턱의 무너진 콘크리트
  for (const [x, z, s] of [[22, -66, 3], [36, -66, 2.4], [62, -24, 2.2]]) w.blob(x, 0.6, z, s * 1.6, s, s * 1.4, 0x6a645c, { mat: "std:rock" });
  K.add("cistern", -79.4, 16, 8, 10, { ry: 90 }); K.add("cistern", 0, 16, 83.4, 10, { ry: 180 });
  w.pool(-38, WY + 0.04, 44, 22, dim(CYA, 0.7), 0.12);
}

// ── 굴착 돌파구와 거대 굴착 공동(적 요새 자리): 가장자리만 채우고 가운데는 비운다 ──
function dig(w, K) {
  const r = w.rand;
  // 돌파구: H빔 버팀 틀, 붉은 경고등
  for (const [x, z] of [[32, -32], [44, -44], [54, -54]]) {
    for (const s of [-1, 1]) w.box(x + s * 9.5, 0, z + s * 9.5, 1, 30, 1, 0x6a5a3a, { mat: "metal", ry: 45 });
    w.box(x, 30, z, 28, 1.2, 1.2, 0x6a5a3a, { mat: "metal", ry: -45, col: false });
    glow(w, x, 29.5, z, 0.6, 0.6, 0.6, dim(RED, 0.8));
  }
  for (let i = 0; i < 8; i++) { const a = r() * 6.28; w.blob(42 + Math.cos(a) * 18, 0.4, -42 + Math.sin(a) * 18, 1.8 + r() * 1.6, 1 + r(), 1.8 + r() * 1.4, 0x6a6058, { mat: "std:rock" }); }
  // TBM 커터 머리(동쪽 벽에 박힌 지름 40m 원판)
  const tx = 202.6, tz = -128, ty = 22;
  w.mesh(G.cyl(28), TRS(tx + 0.9, ty, tz, 0, 21, 1.2, 21, 0, 90), 0x14120f, "std");   // 둥근 굴착 구멍
  ring(w, tx, ty, tz, 19.5, 1.4, 0x8a7a3a, { axis: "x", mat: "metal", col: false, seg: 56, sides: 8 });
  ring(w, tx - 0.4, ty, tz, 12, 0.8, 0x8a7a3a, { axis: "x", mat: "metal", col: false, seg: 44, sides: 6 });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    w.box(tx - 0.6, ty - 0.9, tz, 1.4, 1.8, 38, 0x6a5e34, { mat: "metal", rx: (a / DEG), col: false });
    for (let k = 0; k < 4; k++) { const d = 5 + k * 4.2; w.cyl(tx - 1.6, ty + Math.sin(a + 0.2) * d - 0.6, tz + Math.cos(a + 0.2) * d, 0.7, 1.2, 0x9aa0a8, { col: false }); }
  }
  w.cyl(tx - 1.2, ty - 3, tz, 3.2, 6, 0x4a4e56, { col: false });
  glow(w, tx - 1.4, ty - 0.5, tz, 0.2, 1, 1, dim(RED, 0.9));
  w.pool(tx - 14, 0.05, tz, 26, 0xff9a50, 0.22);
  // 적 굴착 장비(점보 드릴 둘): 벽가에 세워 둔다
  for (const [x, z, ry] of [[186, -176, 200], [62, -186, 160]]) {
    const c = Math.cos(ry * DEG), sn = Math.sin(ry * DEG);
    w.box(x, 0, z, 9, 2.6, 4, 0x8a6a2a, { mat: "paint", ry });
    w.box(x - c * 3, 2.6, z + sn * 3, 3, 2.4, 3.4, 0x30343c, { ry });
    glow(w, x - c * 3 - sn * 1.72, 4, z + sn * 3 - c * 1.72, 2, 0.8, 0.05, dim(WARM, 0.5), { ry });
    for (const e of [-1, 1]) w.pipe(x + c * 3 + sn * e, 3, z - sn * 3 + c * e, x + c * 11 + sn * e * 1.5, 7.5, z - sn * 11 + c * e * 1.5, 0.35, 0x8a6a2a, { mat: "paint", col: false });
    glow(w, x, 2.7, z, 1, 0.3, 1, dim(RED, 0.8));
  }
  // 북쪽 벽 운반대와 버력 더미
  w.box(120, 3.2, -199, 140, 0.8, 3, 0x3a3e46, { mat: "metal" });
  glow(w, 120, 4.05, -197.4, 140, 0.08, 0.1, dim(YEL, 0.6));
  for (let x = 54; x <= 186; x += 12) { w.box(x, 0, -199, 0.6, 3.2, 2.6, 0x30343c, { col: false }); w.blob(x + 5, 4.4, -199, 2.2, 0.9, 1.2, 0x5a5046, { mat: "std:dirt", col: false }); }
  for (const [x, z, s] of [[196, -196, 8], [180, -60, 6], [198, -80, 5], [60, -196, 6]]) w.blob(x, s * 0.4, z, s * 1.4, s * 0.8, s * 1.2, 0x5a5046, { mat: "std:dirt" });
  // 투광 기둥 셋(모서리)과 천장 아래 환기 덕트
  for (const [x, z] of [[50, -194], [194, -194], [194, -50]]) {
    w.pipe(x, 0, z, x, 24, z, 0.5, 0x5a5e66, { mat: "metal" });
    w.box(x, 24, z, 3.6, 1.4, 1.6, 0x30343c, { col: false });
    glow(w, x - Math.sign(x - 122) * 0.9, 24.3, z - Math.sign(z + 122) * 0.9, 2.6, 0.9, 0.3, 0xfff0d8);
    w.pool(x - Math.sign(x - 122) * 16, 0.05, z - Math.sign(z + 122) * 16, 24, 0xffd8a8, 0.28);
  }
  w.pipe(46, 41, -190, 198, 41, -190, 1.6, 0xb89a2a, { col: false, mat: "paint" });
  w.pipe(196, 41, -190, 196, 41, -50, 1.6, 0xb89a2a, { col: false, mat: "paint" });
  K.add("danger", 14.6, 10, -165, 5, { ry: -90 }); K.add("danger", 163, 10, -21.6, 5, { ry: 180 });
}

// ── 지하 변전소: 동쪽 벽 변압기 넷(파괴 장치), 북쪽 벽 배전반, 머리 위 모선 철골 ──
function power(w, K) {
  for (const z of [-8, 18, 44, 70]) {
    const x = 197;
    w.box(x, 0, z, 8, 0.6, 11, 0x3a3e46);
    w.box(x, 0.6, z, 7, 6.4, 9, 0x4a5a52, { mat: "paint" });
    for (let k = -3; k <= 3; k++) w.box(x - 3.9, 1.2, z + k * 1.2, 0.8, 4.8, 0.14, 0x3a4a42, { col: false });
    for (const d of [-2.6, 0, 2.6]) { w.pipe(x + 1.5, 7, z + d, x + 1.5, 10.2, z + d, 0.35, 0xd8d4c8, { mat: "paint" }); glow(w, x + 1.5, 10.2, z + d, 0.5, 0.3, 0.5, dim(CYA, 0.8)); }
    glow(w, x - 3.55, 4, z, 0.05, 0.8, 1.4, dim(GRN, 0.8));
    w.box(x, 0.02, z - 7, 9, 0.03, 1, 0xdadada, { col: false, mat: "std:hazard", tile: 2, ao: false });
    w.pool(x - 7, 0.05, z, 8, 0x9fe8ff, 0.3);
  }
  // 배전반(북쪽 벽, 터널 입구는 비움)
  for (const [x0, x1] of [[132, 148], [178, 204]]) for (let x = x0 + 1.2; x < x1; x += 2.4) {
    w.box(x, 0, -20.6, 2.2, 3.2, 1.6, 0x5a6470, { mat: "std:panel", tile: 2 });
    glow(w, x - 0.5, 2.4, -19.78, 0.2, 0.2, 0.04, [GRN, RED, YEL][Math.round(x) % 3]);
  }
  // 머리 위 모선 철골(높이 19) — 비행로 위로 지나간다
  for (const z of [6, 34, 60]) {
    w.box(168, 19, z, 74, 1.2, 1.2, 0x5a5e66, { mat: "metal" });
    for (let x = 140; x <= 196; x += 14) { w.pipe(x, 19, z, x, 21.5, z, 0.12, 0xd8d4c8, { col: false }); glow(w, x, 21.5, z, 0.4, 0.2, 0.4, dim(CYA, 0.7)); }
    for (const s of [-1, 1]) bar(w, 168 + s * 30, 20.2, z, 168 + s * 30, 28, z, 0.1, 0x30343c);
  }
  bar(w, 140, 21.6, 6, 140, 21.6, 60, 0.06, 0xb87a3a, "metal"); bar(w, 196, 21.6, 6, 196, 21.6, 60, 0.06, 0xb87a3a, "metal");
  K.add("power", 130.6, 10, 56, 10, { ry: 90 }); K.add("danger", 205.4, 12, 31, 5, { ry: -90 });
}

// ── 지하상가: 벽을 따라 네온 가게, 천창 아래 분수 광장, 매달린 구호 물자(운반 장치) ──
function mall(w, K, cv, T) {
  const WIDE = ["cafe", "mart"], TALL = ["t0", "t1", "t2", "t3", "t4", "t5", "t6", "t7"];
  let n = 0;
  for (const r of cv.runs) {
    if (r.th !== T.mall || r.len < 10) continue;
    const along = r.z0 === r.z1, cnt = Math.floor(r.len / 11), ry = Math.atan2(r.nx, r.nz) / DEG;
    for (let k = 0; k < cnt; k++) {
      const t = ((k + 0.5) / cnt) * r.len, x = along ? r.x0 + t : r.x0 + r.nx * 0.5, z = along ? r.z0 + r.nz * 0.5 : r.z0 + t, wd = 8.6;
      glow(w, x, 0.4, z, along ? wd : 0.06, 3.4, along ? 0.06 : wd, dim([WARM, 0xbfe6ff, 0xffc8e8][n % 3], 0.5));
      w.box(x + r.nx * 0.1, 3.8, z + r.nz * 0.1, along ? wd + 1 : 0.4, 0.5, along ? 0.4 : wd + 1, 0x14161c, { col: false });
      if (n % 2 === 1) K.add(TALL[n % 8], x + r.nx * 0.3 + (along ? wd / 2 + 0.6 : 0), 6.2, z + r.nz * 0.3 + (along ? 0 : wd / 2 + 0.6), 2.2, { ry });
      K.add(WIDE[n % 2], x + r.nx * 0.32, 5.4, z + r.nz * 0.32, 6, { ry });
      w.pool(x + r.nx * 4, 0.05, z + r.nz * 4, 6, [MAG, CYA, YEL][n % 3], 0.22);
      n++;
    }
  }
  // 천창 분수 광장
  const fx = 162, fz = 160;
  w.cyl(fx, 0, fz, 7, 0.9, 0x8a8e96, { mat: "std:panel", tile: 2, col: false });
  w.box(fx, 0.9, fz, 12.4, 0.05, 12.4, 0x3a8aa0, { mat: "glass", col: false, ry: 45 });
  ring(w, fx, 0.95, fz, 7, 0.18, dim(CYA, 0.8), { col: false, seg: 48, sides: 4 });
  w.cyl(fx, 0.9, fz, 0.8, 3.2, 0xb8bcc2, { col: false });
  w.pool(fx, 0.06, fz, 14, CYA, 0.3);
  glow(w, fx, 47.6, fz, 15.6, 0.3, 15.6, DAY);
  for (let k = -3; k <= 3; k++) w.box(fx + k * 2.2, 47, fz, 0.3, 0.5, 15.8, 0x2a2e34, { col: false });
  w.shaft(fx, 47.5, fz, 1, 7.5, 47.5, DAY, 0.06);
  bar(w, fx, 47, fz, fx, 15.5, fz, 0.07, 0x30343c);       // 구호 물자를 매단 밧줄 (운반 장치 갈고리는 높이 13)
  // 천장 등 판(12m 격자)과 매달린 색 등
  for (let x = 126; x <= 200; x += 12) for (let z = 120; z <= 200; z += 12) {
    if (Math.abs(x - fx) < 10 && Math.abs(z - fz) < 10) continue;
    glow(w, x, 21.7, z, 2.4, 0.12, 2.4, dim(0xfff4e0, 0.75));
  }
  for (let i = 0; i < 9; i++) glow(w, 128 + i * 9, 18.5, 124, 0.7, 0.7, 0.7, [MAG, CYA, YEL, GRN][i % 4]);
  K.add("ad", 205.5, 12, 160, 16, { ry: -90 });
  K.add("mall", 169, 13, 112.6, 8, { ry: 0 }); K.add("mall", 118.6, 13, 140, 8, { ry: 90 });
}

// ── 차량기지: 선로 넷, 멈춘 열차, 탄약 화차 넷(연쇄 장치), 천장 크레인 ──
function depot(w, K) {
  const X0 = -46, X1 = 114;
  for (const z of [128, 140, 184, 196]) for (const g of [-0.75, 0.75]) w.box((X0 + X1) / 2, 0, z + g, X1 - X0, 0.16, 0.12, 0x8a8e96, { col: false, mat: "metal" });
  train(w, 30, 110, 128, 0, ORG);
  train(w, -42, 34, 196, 0, GRN, { dark: true });
  // 탈선해 비스듬히 선 객차 한 량
  w.box(72, 0.6, 141, 17.5, 3.4, 3.0, 0xc8ccd2, { mat: "paint", ry: 9, rz: 4 });
  glow(w, 72, 2.7, 142.6, 15, 0.8, 0.05, dim(WARM, 0.25), { ry: 9, rz: 4 });
  // 탄약 화차(적 탄약을 실은 평판차)
  for (const x of [38, 56, 74, 92]) {
    w.box(x, 0.5, 184, 16, 1.0, 2.8, 0x3a3e46, { mat: "metal" });
    for (const d of [-5, 0, 5]) { w.box(x + d, 1.5, 184, 3.6, 1.7, 2.4, 0x4a5a3a, { mat: "std:wood", tile: 2 }); glow(w, x + d, 2.4, 185.22, 1.2, 0.5, 0.04, dim(RED, 0.7)); }
    w.box(x, 3.2, 184, 4, 0.08, 2.6, 0x7a2a26, { col: false, mat: "paint" });
  }
  // 천장 크레인(x = -20, 높이 18): 남북으로 걸친 다리와 갈고리(높이 12까지)
  w.box(-20, 18, 162, 2.6, 1.6, 88, 0xc9a23a, { mat: "paint" });
  for (const z of [119.5, 204.5]) { w.box(-20, 16.4, z, 4, 1.6, 1, 0x30343c); w.box((X0 + X1) / 2, 16, z, X1 - X0, 0.6, 1, 0x30343c, { col: false }); }
  w.box(-20, 16.6, 166, 3.4, 1.4, 3, 0x30343c);
  bar(w, -20, 16.6, 166, -20, 12.6, 166, 0.06, 0x2c3138, "metal"); w.box(-20, 11.9, 166, 1.2, 0.7, 1.2, 0xc9a23a, { col: false, mat: "paint" });
  glow(w, -20, 17.8, 162, 0.3, 0.2, 86, dim(YEL, 0.6));
  // 점검 구덩이 표시·바닥 불빛
  for (const x of [-30, 10, 50, 90]) w.pool(x, 0.05, 162, 10, WARM, 0.24);
  K.add("depot", 30, 13, 205.5, 12, { ry: 180 }); K.add("depot", -45.6, 13, 132, 8, { ry: 90 });
  w.gap("크레인 다리 밑", -20, 8, 162, 90, 40, 9, 220);
}

// ── 유령역: 버려진 옛 역(크림색 타일), 녹슨 열차, 옛 역명판 ──
function ghost(w, K) {
  w.box(-120, 0, 44, 58, 1.1, 12, 0x6a645a, { mat: "std:panel", tile: 2 });
  w.box(-120, 1.1, 49.7, 58, 0.03, 0.6, 0xb89a30, { col: false, mat: "paint" });
  for (let x = -146; x <= -94; x += 10) { w.pipe(x, 1.1, 49, x, 20, 49, 0.55, 0x8a8070); w.box(x, 15, 49, 1.6, 0.6, 1.6, 0x5a5448, { col: false }); }
  for (const g of [-0.75, 0.75]) w.box(-120, 0, 96 + g, 58, 0.16, 0.12, 0x6a5a48, { col: false, mat: "metal" });
  train(w, -146, -110, 96, 0, 0x7a4a2a, { dark: true, body: 0x6a5a48 });
  // 무너진 천장 판과 잔해
  for (const [x, z, ry] of [[-100, 62, 20], [-138, 80, -35], [-112, 102, 70]]) w.box(x, 0, z, 6, 0.4, 3, 0x4a4640, { ry, rz: 8, col: false });
  for (const [x, z] of [[-146, 104], [-94, 40], [-94, 104]]) w.blob(x, 0.8, z, 3, 1.4, 2.6, 0x5a544a, { mat: "std:rock" });
  // 옛 매표소
  w.box(-104, 1.1, 41, 6, 3, 3, 0x7a6a50, { mat: "std:wood", tile: 2 }); glow(w, -104, 2.6, 42.52, 4, 1, 0.04, dim(WARM, 0.3));
  K.add("oldstn", -120, 6, 107.6, 9, { ry: 180 }); K.add("oldstn", -132, 6, 36.4, 7);
  // 낙서 띠(희미한 색)
  for (const [x, c] of [[-142, MAG], [-128, CYA], [-100, YEL]]) glow(w, x, 2, 107.5, 6, 1.4, 0.04, dim(c, 0.3));
}

// ── 디테일: 벽 배관, 큰 방 천장 보, 하수 교차점 위 배관 다리, 지하상가 매대, 차량기지 공구 선반 ──
function details(w, cv, T, LANES) {
  // 터널·하수·역·차량기지 벽을 따라 가는 배관 두세 줄 (충돌 없음)
  const PIPE = { [T.tunnel]: [0x6a6e76, 0x8a6a3a], [T.sewer]: [0x5a4a3c, 0x6a6e76], [T.chan]: [0x5a4a3c, 0x6a6e76], [T.depot]: [0x6a6e76, 0xb89a2a], [T.power]: [0x6a6e76, 0xb87a3a], [T.vent]: [0x6a6e76, 0x5a6a7a], [T.dig]: [0xb89a2a, 0x6a6e76] };
  for (const r of cv.runs) {
    const pc = PIPE[r.th]; if (!pc || r.len < 16) continue;
    const along = r.z0 === r.z1, base = Math.max(r.f, 0);
    pc.forEach((c, i) => {
      const y = base + 2.4 + i * 0.75, off = 0.55 + i * 0.1, rad = 0.16 + (i ? 0 : 0.08);
      const x0 = along ? r.x0 + 1 : r.x0 + r.nx * off, x1 = along ? r.x1 - 1 : r.x0 + r.nx * off, z0 = along ? r.z0 + r.nz * off : r.z0 + 1, z1 = along ? r.z0 + r.nz * off : r.z1 - 1;
      w.pipe(x0, y, z0, x1, y, z1, rad, c, { col: false, mat: "metal" });
    });
    for (let t = 6; t < r.len - 3; t += 8) { const x = along ? r.x0 + t : r.x0 + r.nx * 0.35, z = along ? r.z0 + r.nz * 0.35 : r.z0 + t; w.box(x, base + 2.1, z, along ? 0.2 : 0.7, 1.9, along ? 0.7 : 0.2, 0x30343c, { col: false }); }
  }
  // 큰 방 천장 보 (12~16m 마다, 천장 바로 아래)
  for (const [n, step, alongX, c] of [["station", 14, false, 0x8a8e96], ["depot", 16, false, 0x5a5e66], ["power", 14, true, 0x5a5e66], ["shelter", 13, false, 0x6a7078], ["vent", 14, true, 0x6a6e76], ["ghost", 12, false, 0x6a6050]]) {
    const r = cv.get(n);
    if (alongX) for (let z = r.z0 + step / 2; z < r.z1; z += step) w.box(r.cx, r.ceil - 1.4, z, r.x1 - r.x0, 1.4, 0.9, c, { col: false, mat: "std:concrete", tile: 4 });
    else for (let x = r.x0 + step / 2; x < r.x1; x += step) w.box(x, r.ceil - 1.4, r.cz, 0.9, 1.4, r.z1 - r.z0, c, { col: false, mat: "std:concrete", tile: 4 });
  }
  // 하수 교차점 위를 건너는 큰 배관 다리 셋 (높이 16~18)
  for (const [z, y, c] of [[-182, 16, 0x6a5a48], [-140, 17.5, 0x5a6a6a]]) {
    w.pipe(-206, y, z, -108, y, z, 1.3, c, { mat: "metal" });
    for (let x = -196; x <= -118; x += 26) { bar(w, x, y, z, x, 24, z, 0.12, 0x30343c); ring(w, x, y, z, 1.45, 0.12, 0x30343c, { axis: "x", col: false, seg: 14, sides: 4 }); }
  }
  w.pipe(-130, 15, -206, -130, 15, -114, 1.0, 0x5a5e66, { mat: "metal" });
  // 지하상가: 벽가 매대·화분·의자 (가운데 광장은 비운다)
  const r = w.rand;
  for (const [x, z] of [[130, 124], [130, 194], [194, 124], [194, 194], [140, 160], [184, 160], [162, 124], [162, 196]]) {
    if (laneDist(LANES, x, z) < 10) continue;
    w.box(x, 0, z, 4.4, 1.1, 2.2, 0x3a3e4a, { mat: "std:panel", tile: 2 });
    glow(w, x, 1.1, z, 4.2, 0.06, 2, dim([MAG, CYA, YEL][(r() * 3) | 0], 0.6));
    w.box(x, 1.16, z, 3.6, 0.4, 1.6, [0xd94a5a, 0x2f8cff, 0xe8b23a][(r() * 3) | 0], { col: false });
  }
  for (const [x, z] of [[150, 148], [174, 148], [150, 172], [174, 172]]) { w.cyl(x, 0, z, 1.2, 0.8, 0x5a5e66, { col: false }); w.blob(x, 1.5, z, 1.3, 1.1, 1.3, 0x2f6a3a, { mat: "foliage", col: false }); }
  // 차량기지: 남북 벽가 공구 선반과 바퀴 세트
  for (let x = -40; x <= 104; x += 12) {
    if (Math.abs(x - 3) < 14) continue;   // 저류조 터널 입구
    w.box(x, 0, 119.6, 6, 3.2, 1, 0x4a4e56, { col: false });
    for (const y of [1, 2.2]) w.box(x, y, 119.9, 5.6, 0.12, 0.8, 0x7a7e86, { col: false });
  }
  for (const x of [-30, -24, 100, 106]) { w.pipe(x, 0.6, 201, x, 0.6, 203.4, 0.6, 0x30343c, { col: false }); }
}

// ── 적이 깐 임시 선로(작전 장치: 장갑 열차 추격 — strikezones.js "남부 차량기지" track 과 같은 값) ──
//  차량기지 → 지하상가 → 변전소 → 굴착 공동 입구. 바닥에 붙은 레일 둘과 침목(충돌 없음)
const TRAIN_TRACK = [[-46, 163], [116, 163], [146, 161], [169, 140], [169, -22], [164, -40], [162, -64]];
function trainRails(w) {
  for (let i = 0; i + 1 < TRAIN_TRACK.length; i++) {
    const [ax, az] = TRAIN_TRACK[i], [bx, bz] = TRAIN_TRACK[i + 1], dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz), ry = Math.atan2(dx, dz) / DEG;
    const nx = dz / L, nz = -dx / L, cx = (ax + bx) / 2, cz = (az + bz) / 2;
    w.box(cx, 0.03, cz, 2.8, 0.06, L + 1.2, 0x3a3630, { col: false, mat: "std:dirt", tile: 4, ry });
    for (const g of [-0.75, 0.75]) w.box(cx + nx * g, 0.12, cz + nz * g, 0.12, 0.14, L + 1.2, 0xa0a4ac, { col: false, mat: "metal", ry });
  }
  glow(w, TRAIN_TRACK[6][0], 1.2, TRAIN_TRACK[6][1] - 1.5, 3.4, 0.4, 0.4, dim(RED, 0.8));
}

// ── 공동구(tunE) 방화문 틀 셋(작전 장치: 방화문 돌파 — "지하 변전소" doors 와 같은 x). 문짝은 임무가 시작될 때 내려온다 ──
function fireDoorFrames(w) {
  for (const x of [118, 90, 62]) {
    for (const z of [0.6, 27.4]) w.box(x, 10, z, 1.4, 20, 1.2, 0x4a3a2a, { col: false, mat: "paint" });
    w.box(x, 19.4, 14, 1.4, 1.2, 28, 0x4a3a2a, { col: false, mat: "paint" });
    glow(w, x, 19.4, 14, 1.5, 0.2, 26, dim(ORG, 0.5));
  }
}

export function decorate(w, cv, K, { TH, LANES, WATER_Y }) {
  wallLights(w, cv, TH, WATER_Y);
  tunnels(w, cv, TH);
  shelter(w, K);
  station(w, K, LANES);
  sewer(w, K, WATER_Y);
  vent(w, K);
  cistern(w, K, LANES, WATER_Y);
  dig(w, K);
  power(w, K);
  mall(w, K, cv, TH);
  depot(w, K);
  ghost(w, K);
  trainRails(w);
  fireDoorFrames(w);
  details(w, cv, TH, LANES);
}
